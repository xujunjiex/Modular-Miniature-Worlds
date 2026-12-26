// core/props/station_campus.js — Pack 10: 车站与校园设施单体包 (v3.1 Standalone)
(function registerStationCampusPack() {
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
  // Pack-local procedural texture memoization (same 2 canonical seed slots as shared helpers).
  if (typeof _memoTex === 'function') {
    _makePaPoleTex = _memoTex('scPaPole', _makePaPoleTex);
    _makePaHornTex = _memoTex('scPaHorn', _makePaHornTex);
    _makePaMetalTex = _memoTex('scPaMetal', _makePaMetalTex);
    _makePaNoticeTex = _memoTex('scPaNotice', _makePaNoticeTex);
    _makePaSolarTex = _memoTex('scPaSolar', _makePaSolarTex);
    _makeUwbCanvasTex = _memoTex('scUwbCanvas', _makeUwbCanvasTex);
    _makeUwbRubberTex = _memoTex('scUwbRubber', _makeUwbRubberTex);
    _makeUwbAccentTex = _memoTex('scUwbAccent', _makeUwbAccentTex);
    _makeUwbSoleTex = _memoTex('scUwbSole', _makeUwbSoleTex);
    _makeUwbInsoleTex = _memoTex('scUwbInsole', _makeUwbInsoleTex);
    _makeVolleyballTexture = _memoTex('scVolley', _makeVolleyballTexture);
    _makeBatonTexture = _memoTex('scBaton', _makeBatonTexture);
    _makeCartPaintTex = _memoTex('scCartPaint', _makeCartPaintTex);
    _makeWheelTreadTex = _memoTex('scWheelTread', _makeWheelTreadTex);
    _makeChalkPowderTex = _memoTex('scChalk', _makeChalkPowderTex);
  }
  function _makePaPoleTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    const r = _wbRng(seed * 41 + tier * 131 + 7);
    // 连续竖向镀锌钢渐变（底部略深潮气污渍，顶部稍浅，杜绝硬截断分色）
    const g = ctx.createLinearGradient(0, 512, 0, 0);
    g.addColorStop(0.00, tier >= 2 ? '#594b40' : '#737978');
    g.addColorStop(0.28, tier >= 3 ? '#6d645b' : '#8d9697');
    g.addColorStop(0.65, tier >= 3 ? '#838785' : '#9aa4a6');
    g.addColorStop(1.00, '#a3acad');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);

    // 细微镀锌金属竖向拉丝与雨痕
    for (let i = 0; i < 90; i++) {
      const x = r() * 256, y = r() * 512, h = 24 + r() * 90;
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(25,30,32,0.08)';
      ctx.fillRect(x, y, 1 + r() * 2.5, h);
    }
    // 按 tier 叠加螺栓/接缝向下重力锈流与剥漆锈岛（不整块刷成棕色）
    const rustPatches = tier === 0 ? 4 : tier === 1 ? 18 : tier === 2 ? 42 : 76;
    for (let i = 0; i < rustPatches; i++) {
      const x = r() * 256;
      // 越靠近底部/接缝越密集
      const biasY = Math.pow(r(), tier >= 2 ? 0.62 : 0.85);
      const y = 512 - biasY * 490;
      const rw = 4 + r() * (tier >= 3 ? 22 : 13);
      const rh = 6 + r() * (tier >= 3 ? 34 : 18);
      ctx.fillStyle = r() > 0.35 ? `rgba(116,60,31,${0.28 + r() * 0.42})` : `rgba(82,42,24,${0.32 + r() * 0.40})`;
      ctx.beginPath(); ctx.ellipse(x, y, rw * 0.5, rh * 0.5, (r() - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
      // 向下重力锈流拖尾
      const dripH = 12 + r() * (tier * 24 + 14);
      const dg = ctx.createLinearGradient(x, y, x, y + dripH);
      dg.addColorStop(0, `rgba(108,54,28,${0.35 + tier * 0.1})`);
      dg.addColorStop(1, 'rgba(108,54,28,0)');
      ctx.fillStyle = dg;
      ctx.fillRect(x - 1.5, y, 2.5 + r() * 2.5, dripH);
    }
    // T2/T3 底部青苔暗斑
    if (tier >= 2) {
      const mCnt = tier === 2 ? 12 : 28;
      for (let i = 0; i < mCnt; i++) {
        ctx.fillStyle = `rgba(58,82,44,${0.22 + r() * 0.32})`;
        ctx.beginPath();
        ctx.ellipse(r() * 256, 430 + r() * 82, 6 + r() * 14, 4 + r() * 10, r(), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makePaHornTex(seed, tier, isFallen) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _wbRng(seed * 53 + tier * 173 + (isFallen ? 99 : 11));
    // 昭和米白烤漆底色（随 tier 泛黄灰化）
    const baseCols = ['#e2decb', '#d7d1ba', '#c8c0a6', '#b6ad92'];
    ctx.fillStyle = baseCols[tier] || baseCols[2];
    ctx.fillRect(0, 0, 256, 256);

    // 喇叭口边缘崩漆与暗纹（UV 顶部/边缘）
    const chipCnt = tier === 0 ? 2 : tier === 1 ? 14 : tier === 2 ? 32 : 58;
    for (let i = 0; i < chipCnt; i++) {
      const x = r() * 256;
      const nearLip = r() > 0.35;
      const y = nearLip ? (175 + r() * 81) : (r() * 180);
      ctx.fillStyle = r() > 0.4 ? `rgba(112,58,30,${0.26 + r() * 0.42})` : `rgba(68,64,58,${0.24 + r() * 0.35})`;
      ctx.beginPath(); ctx.ellipse(x, y, 3 + r() * 10, 2 + r() * 8, r(), 0, Math.PI * 2); ctx.fill();
    }
    // 细微雨水流挂污痕
    if (tier >= 1) {
      for (let i = 0; i < 12 + tier * 10; i++) {
        const x = r() * 256;
        ctx.fillStyle = `rgba(74,62,48,${0.08 + tier * 0.05})`;
        ctx.fillRect(x, 0, 1.5 + r() * 3, 120 + r() * 136);
      }
    }
    // 落地残骸额外叠加泥土灰尘斑点
    if (isFallen) {
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = `rgba(92,78,56,${0.28 + r() * 0.38})`;
        ctx.beginPath(); ctx.ellipse(r() * 256, r() * 256, 5 + r() * 16, 4 + r() * 12, r(), 0, Math.PI * 2); ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makePaMetalTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const r = _wbRng(seed * 67 + tier * 83 + baseHex);
    const col = new T.Color(baseHex);
    ctx.fillStyle = '#' + col.getHexString();
    ctx.fillRect(0, 0, 128, 128);
    // 边缘磨损与零星锈斑（保持原金属底色识别，杜绝整块变大便棕）
    const n = tier === 0 ? 3 : tier === 1 ? 12 : tier === 2 ? 26 : 44;
    for (let i = 0; i < n; i++) {
      const x = r() * 128, y = r() * 128;
      ctx.fillStyle = r() > 0.3 ? `rgba(122,60,30,${0.25 + r() * 0.48})` : `rgba(54,48,44,${0.25 + r() * 0.35})`;
      ctx.beginPath(); ctx.ellipse(x, y, 2 + r() * 9, 2 + r() * 7, r(), 0, Math.PI * 2); ctx.fill();
      if (tier >= 2 && r() > 0.45) {
        ctx.fillStyle = `rgba(104,48,24,${0.22 + r() * 0.25})`;
        ctx.fillRect(x - 1, y, 2, 10 + r() * 26);
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makePaNoticeTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 192; c.height = 128;
    const ctx = c.getContext('2d');
    const r = _wbRng(seed * 29 + tier * 59);
    ctx.fillStyle = tier >= 3 ? '#c6bba0' : tier === 2 ? '#d6ccb4' : '#e8e0c8';
    ctx.fillRect(0, 0, 192, 128);
    ctx.strokeStyle = '#3b4346'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, 176, 112);
    ctx.fillStyle = tier >= 3 ? '#5a4e42' : '#263033';
    ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('防災行政無線', 96, 56);
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('光坂町 · 第04号局', 96, 92);
    // 四角铆钉向下锈流
    if (tier >= 1) {
      for (const [rx, ry] of [[16, 16], [176, 16], [16, 112], [176, 112]]) {
        ctx.fillStyle = `rgba(118,56,28,${0.25 + tier * 0.18})`;
        ctx.beginPath(); ctx.arc(rx, ry, 4 + tier * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(rx - 2, ry, 4, 8 + tier * 10);
      }
      for (let i = 0; i < tier * 10; i++) {
        ctx.fillStyle = `rgba(104,64,38,${0.14 + r() * 0.24})`;
        ctx.fillRect(r() * 192, r() * 128, 4 + r() * 18, 3 + r() * 10);
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makePaSolarTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 192;
    const ctx = c.getContext('2d');
    const r = _wbRng(seed * 73 + tier * 109);
    ctx.fillStyle = '#1b2c40'; ctx.fillRect(0, 0, 256, 192);
    // 光伏硅片电池网格 + 银色汇流条
    for (let gx = 0; gx < 6; gx++) for (let gy = 0; gy < 4; gy++) {
      ctx.fillStyle = (gx + gy) % 2 === 0 ? '#20364f' : '#1a2f46';
      ctx.fillRect(6 + gx * 41, 6 + gy * 46, 38, 42);
    }
    ctx.strokeStyle = 'rgba(185,205,220,0.45)'; ctx.lineWidth = 1.5;
    for (let gx = 1; gx < 6; gx++) { ctx.beginPath(); ctx.moveTo(4 + gx * 41, 4); ctx.lineTo(4 + gx * 41, 188); ctx.stroke(); }
    for (let gy = 1; gy < 4; gy++) { ctx.beginPath(); ctx.moveTo(4, 4 + gy * 46); ctx.lineTo(252, 4 + gy * 46); ctx.stroke(); }
    // T2/T3 边角积灰与水渍
    if (tier >= 2) {
      for (let i = 0; i < tier * 14; i++) {
        ctx.fillStyle = `rgba(138,128,104,${0.16 + r() * 0.22})`;
        ctx.beginPath(); ctx.ellipse(r() * 256, r() * 192, 8 + r() * 22, 6 + r() * 16, r(), 0, Math.PI * 2); ctx.fill();
      }
    }
    // T3 多边形折光玻璃碎裂与暗斑死区（复用 HKP.drawShatteredGlass）
    if (tier >= 3) {
      ctx.fillStyle = 'rgba(16,20,24,0.55)';
      ctx.beginPath(); ctx.arc(178, 58, 22, 0, Math.PI * 2); ctx.fill();
      HKP.drawShatteredGlass(ctx, 256, 192, { seed: seed + 177, cx: 0.69, cy: 0.30, radiusScale: 0.52, spokes: 9, rings: 4 });
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  // 1. 昭和广播号角与防灾电线杆（paHornSpeaker · v3.0 破损工艺达标版：保留原版造型，程序化锈流纹理/防穿模限位/双点接地残骸/有叶藤蔓/真凹腔控制箱）
  function buildPaHornSpeaker(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'wallHorn';
    const tier = HKP.getWearTier(weathering);
    const rnd = _wbRng(seed * 31 + tier * 97 + (variant === 'parkPole' ? 17 : 3));
    const root = HKP.createPropRoot(parent, opts, `prop_pahorn_${variant}_t${tier}`);

    const baseG       = group(root, 0, 0, 0, 'base');
    const poleG       = group(root, 0, 0, 0, 'pole');
    const controlBoxG = group(root, 0, 0, 0, 'controlBox');
    const solarGWrap  = group(root, 0, 0, 0, 'solar');
    const hornsG      = group(root, 0, 0, 0, 'horns');

    // 程序化材质（统一做旧语言，零硬截断色块）
    const poleTex     = _makePaPoleTex(seed, tier);
    const hornTex     = _makePaHornTex(seed, tier, false);
    const fallenTex   = _makePaHornTex(seed + 7, 3, true);
    const metalDarkTex= _makePaMetalTex(seed + 3, tier, 0x353c40);
    const boxTex      = _makePaMetalTex(seed + 9, tier, 0x8b9698);
    const noticeTex   = _makePaNoticeTex(seed, tier);
    const solarTex    = _makePaSolarTex(seed, tier);

    const poleMat      = HKP.makeToonMat({ map: poleTex, color: 0xffffff });
    const hornOuterMat = HKP.makeToonMat({ map: hornTex, color: 0xffffff, side: T.DoubleSide });
    const fallenHornMat= HKP.makeToonMat({ map: fallenTex, color: 0xffffff, side: T.DoubleSide });
    const hornInnerMat = toon(tier >= 2 ? 0x3e4744 : 0x46524e, { side: T.DoubleSide });
    const darkMetalMat = HKP.makeToonMat({ map: metalDarkTex, color: 0xffffff });
    const boxSteelMat  = HKP.makeToonMat({ map: boxTex, color: 0xffffff });
    const noticeMat    = HKP.makeToonMat({ map: noticeTex, color: 0xffffff });
    const solarCellMat = HKP.makeToonMat({ map: solarTex, color: 0xffffff });
    const concMat      = HKP.makeToonMat({ map: _makePaMetalTex(seed + 19, Math.min(tier, 2), 0x949288), color: 0xffffff });
    const rustBoltMat  = toon(tier >= 2 ? 0x764126 : 0x5c4738);

    const waveSources = [];
    let ledMat = null;
    let doorPivot = null;
    let doorBaseRotY = 0;
    const danglingWires = [];
    const activeHorns = [];
    let sparkOrigin = new T.Vector3(0, 1.40, 0.24);
    let sparkParent = root;
    const colliders = [];

    function tagSub(obj, tag) {
      obj.traverse(c => { if (c.isMesh) c.userData.interactTag = tag; });
    }

    if (variant === 'parkPole') {
      // ===== 单一真源锚点（底座锁死 y=0.000，上部倾角从 y=0.32 起转） =====
      const FOOT_H = 0.32;
      const tiltMag = tier === 0 ? 0 : tier === 1 ? (0.006 + rnd() * 0.006) : tier === 2 ? (0.022 + rnd() * 0.012) : (0.042 + rnd() * 0.018);
      const tiltDir = rnd() * Math.PI * 2;
      const tiltX = Math.cos(tiltDir) * tiltMag;
      const tiltZ = Math.sin(tiltDir) * tiltMag;

      // 1) baseG: 水泥基座 + 法兰 + 4 螺栓 + T3 底座边角青苔簇
      box(baseG, concMat, 0, 0.16, 0, 0.50, FOOT_H, 0.50, true);
      cylinder(baseG, darkMetalMat, [0, FOOT_H, 0], [0, FOOT_H + 0.06, 0], 0.14, 12);
      for (let b = 0; b < 4; b++) {
        const ang = b * Math.PI / 2 + Math.PI / 4;
        box(baseG, rustBoltMat, Math.cos(ang) * 0.17, FOOT_H + 0.015, Math.sin(ang) * 0.17, 0.032, 0.03, 0.032);
      }
      if (tier >= 3) {
        const mossCols = [0x3d5c32, 0x4b6d3c, 0x344e2b];
        for (let m = 0; m < 5; m++) {
          const ma = m * 1.25 + rnd() * 0.4;
          const mx = Math.cos(ma) * 0.24, mz = Math.sin(ma) * 0.24;
          const tuft = ellipsoid(baseG, toon(mossCols[m % 3]), mx, 0.028, mz, 0.06 + rnd() * 0.04, 0.028, 0.05 + rnd() * 0.04);
          tuft.rotation.y = rnd() * Math.PI;
        }
      }
      colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.16, 0], size: [0.50, FOOT_H, 0.50] });

      const mkUpper = (p) => {
        const g = group(p, 0, FOOT_H, 0);
        g.rotation.set(tiltX, 0, tiltZ);
        g.updateMatrix();
        return g;
      };
      const poleUp  = mkUpper(poleG);
      const ctrlUp  = mkUpper(controlBoxG);
      const solarUp = mkUpper(solarGWrap);
      const hornsUp = mkUpper(hornsG);
      const upMat   = poleUp.matrix;
      const toRoot  = (x, y, z) => {
        const v = new T.Vector3(x, y - FOOT_H, z).applyMatrix4(upMat);
        return [v.x, v.y, v.z];
      };

      // 2) poleG: 连续程序化做旧三段阶梯铁杆（零纯色硬截断）+ 抱箍 + 脚钉 + 天线 + T3 带茂密叶片的有机藤蔓
      cylinder(poleUp, poleMat, [0, 0.06, 0], [0, 0.73, 0], 0.082, 12);
      cylinder(poleUp, poleMat, [0, 0.73, 0], [0, 2.43, 0], 0.072, 12);
      cylinder(poleUp, poleMat, [0, 2.43, 0], [0, 3.86, 0], 0.058, 12);
      // 段间法兰环与走线管卡箍
      for (const cy of [0.73, 2.43]) cylinder(poleUp, darkMetalMat, [0, cy - 0.02, 0], [0, cy + 0.02, 0], 0.088, 12);
      for (const cy of [1.65, 2.55, 3.35]) torus(poleUp, darkMetalMat, 0, cy, 0, 0.078, 0.010, 12).rotation.x = Math.PI / 2;

      for (let s = 0; s < 5; s++) {
        if (tier >= 3 && s === 1) continue;
        const side = s % 2 === 0 ? 1 : -1;
        const pegY = 1.53 + s * 0.38;
        const droop = tier >= 2 ? (rnd() * 0.024) : 0;
        cylinder(poleUp, darkMetalMat, [side * 0.06, pegY, 0], [side * 0.18, pegY - droop, 0], 0.012, 6);
      }
      const antBend = tier >= 3 ? (0.14 + rnd() * 0.08) : tier === 2 ? 0.05 : 0;
      const antG = group(poleUp, 0, 3.86, 0);
      antG.rotation.z = antBend;
      cylinder(antG, poleMat, [0, 0, 0], [0, 0.60, 0], 0.012, 6);
      cylinder(antG, poleMat, [-0.22, 0.24, 0], [0.22, 0.24, 0], 0.008, 5);

      // T3 有机藤蔓：木质主茎 + 42 片多朝向实体叶片簇（杜绝裸绿面条！）
      if (tier >= 3) {
        const stemMat = toon(0x4b4a2f);
        const leafMats = [toon(0x3f6433, { side: T.DoubleSide }), toon(0x527a3f, { side: T.DoubleSide }), toon(0x314f28, { side: T.DoubleSide })];
        const leafShape = new T.Shape();
        leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.028, 0.028, 0, 0.072);
        leafShape.quadraticCurveTo(-0.028, 0.028, 0, 0);
        const leafGeo = new T.ShapeGeometry(leafShape, 4);
        const vPts = [];
        for (let k = 0; k <= 16; k++) {
          const t = k / 16;
          const a = t * 10.5 + rnd() * 0.12;
          const r = 0.088 - t * 0.014;
          const vy = 0.04 + t * 2.15;
          vPts.push([Math.cos(a) * r, vy, Math.sin(a) * r]);
          if (k > 0) {
            const lfCount = k < 14 ? 3 : 2;
            for (let l = 0; l < lfCount; l++) {
              const la = a + (l - 1) * 0.55;
              const lm = mesh(leafGeo, leafMats[(k + l) % 3], poleUp, true, false);
              lm.position.set(Math.cos(a) * (r + 0.008), vy + (l - 1) * 0.025, Math.sin(a) * (r + 0.008));
              lm.rotation.set(0.55 + rnd() * 0.45, -la + Math.PI / 2, (rnd() - 0.5) * 0.7);
              const sc = 0.85 + rnd() * 0.55;
              lm.scale.set(sc, sc, sc);
            }
          }
        }
        curve(poleUp, stemMat, vPts, 0.011, 22, 6);
      }
      colliders.push(
        { type: 'cylinder', tag: 'trunk',  a: [0, 0, 0], b: [0, 3.82, 0], radius: 0.076, radialSegs: 14, bindTo: poleUp },
        { type: 'cylinder', tag: 'branch', a: [0, 3.82, 0], b: [-Math.sin(antBend) * 0.60, 3.82 + Math.cos(antBend) * 0.60, 0], radius: 0.016, radialSegs: 8, bindTo: poleUp }
      );
      for (let s = 0; s < 4; s++) {
        if (tier >= 3 && s === 1) continue;
        const side = s % 2 === 0 ? 1 : -1;
        const pegY = 1.85 + s * 0.38 - FOOT_H;
        const droop = tier >= 3 ? (s === 2 ? 0.035 : 0.014) : 0;
        colliders.push({ type: 'cylinder', tag: 'bough', a: [side * 0.055, pegY, 0], b: [side * 0.185, pegY - droop, 0], radius: 0.018, radialSegs: 6, bindTo: poleUp });
      }

      // 3) controlBoxG: 真凹腔防災行政無線控制箱 + 导轨断路器 + 紧贴管卡的走线管
      const CB_Y = 1.40 - FOOT_H;
      if (tier >= 2) {
        // 真 5 壁凹腔结构（背板 + 上下左右壁），开门可见真实立体内部
        box(ctrlUp, boxSteelMat, 0, CB_Y, 0.06, 0.30, 0.44, 0.025, true);
        box(ctrlUp, boxSteelMat, -0.14, CB_Y, 0.135, 0.022, 0.44, 0.15, true);
        box(ctrlUp, boxSteelMat,  0.14, CB_Y, 0.135, 0.022, 0.44, 0.15, true);
        box(ctrlUp, boxSteelMat, 0, CB_Y + 0.21, 0.135, 0.30, 0.022, 0.15, true);
        box(ctrlUp, boxSteelMat, 0, CB_Y - 0.21, 0.135, 0.30, 0.022, 0.15, true);
        // 内部深色衬底 + 银色 DIN 导轨 + 2 枚断路器开关 + 端子排
        box(ctrlUp, toon(0x242a2d), 0, CB_Y, 0.078, 0.25, 0.39, 0.012);
        box(ctrlUp, toon(0xa6b0b2), 0, CB_Y + 0.05, 0.092, 0.22, 0.026, 0.014);
        box(ctrlUp, toon(0xd0c6ae), -0.055, CB_Y + 0.05, 0.115, 0.055, 0.095, 0.042);
        box(ctrlUp, toon(0xb83a2a), -0.055, CB_Y + 0.05, 0.140, 0.022, 0.018, 0.016);
        box(ctrlUp, toon(0x3a484c),  0.045, CB_Y + 0.05, 0.115, 0.065, 0.095, 0.042);
        box(ctrlUp, toon(0x202528),  0.045, CB_Y + 0.05, 0.140, 0.026, 0.018, 0.016);
        box(ctrlUp, toon(0x7c786a), 0, CB_Y - 0.10, 0.100, 0.18, 0.036, 0.028);
      } else {
        box(ctrlUp, boxSteelMat, 0, CB_Y, 0.125, 0.30, 0.44, 0.16, true);
      }
      box(ctrlUp, darkMetalMat, 0, CB_Y + 0.23, 0.14, 0.33, 0.03, 0.21, true);

      doorPivot = group(ctrlUp, -0.145, CB_Y, 0.21);
      doorBaseRotY = tier <= 1 ? 0 : tier === 2 ? -(0.32 + rnd() * 0.16) : -(1.12 + rnd() * 0.22);
      doorPivot.rotation.y = doorBaseRotY;
      box(doorPivot, boxSteelMat, 0.145, 0, 0.01, 0.29, 0.41, 0.02, true);
      box(doorPivot, noticeMat, 0.145, 0.075, 0.022, 0.21, 0.13, 0.008);
      const initLedHex = tier === 0 ? 0x45e87a : tier === 1 ? 0xf2b84b : tier === 2 ? 0xff7a22 : 0x382a24;
      ledMat = new T.MeshBasicMaterial({ color: initLedHex });
      const ledMesh = mesh(new T.BoxGeometry(0.030, 0.030, 0.014), ledMat, doorPivot, false, false);
      ledMesh.position.set(0.235, -0.12, 0.022);

      // 紧贴立杆与管卡的走线管（T3 在中段管卡处折断下垂，不悬空横甩！）
      if (tier >= 3) {
        curve(ctrlUp, darkMetalMat, [
          [0.05, CB_Y + 0.24, 0.10], [0.078, 1.65, 0.02], [0.078, 2.38, 0.02]
        ], 0.013, 10, 6);
        // 上段断开后沿杆身重力下垂一小段
        const brokenC = group(ctrlUp, 0.072, 3.35, 0.02);
        curve(brokenC, darkMetalMat, [[0, 0.22, 0], [0, 0, 0], [0.03, -0.35, 0.04], [0.04, -0.72, 0.05]], 0.012, 10, 6);
        danglingWires.push({ obj: brokenC, phase: 0.7 });
      } else {
        curve(ctrlUp, darkMetalMat, [
          [0.05, CB_Y + 0.24, 0.10], [0.078, 1.65, 0.02], [0.078, 2.55, 0.02], [0.070, 3.35, 0.02], [0.04, 3.55, 0.02]
        ], 0.013, 14, 6);
      }

      if (tier >= 3) {
        const wireCols = [0xc93b2b, 0xd8a82e, 0x2d68a8];
        for (let w = 0; w < 3; w++) {
          const wp = group(ctrlUp, -0.05 + w * 0.052, CB_Y - 0.08, 0.12);
          curve(wp, toon(wireCols[w]), [[0, 0, 0], [0.015, -0.08, 0.09], [0.005, -0.22 - w * 0.025, 0.11]], 0.006, 8, 5);
          danglingWires.push({ obj: wp, phase: w * 1.9 + rnd() * 2 });
        }
      }
      tagSub(controlBoxG, 'controlBox');
      sparkOrigin = new T.Vector3(0.02, CB_Y, 0.18);
      sparkParent = ctrlUp;
      colliders.push(
        { type: 'box', tag: 'bough',  center: [0, CB_Y, 0.125], size: [0.32, 0.46, 0.19], bindTo: ctrlUp },
        { type: 'box', tag: 'branch', center: [0.145, 0, 0.010], size: [0.29, 0.41, 0.024], bindTo: doorPivot }
      );
      // 柔性残损线缆不设碰撞体

      // 4) solarGWrap: 带光伏网格/T3蛛网裂纹的太阳能板（带实体支臂与接线）
      const solYaw = 0.35 + (rnd() - 0.5) * 0.14;
      const solPitch = 0.42 + (tier >= 2 ? 0.12 * (tier - 1) : 0);
      const solRoll = tier >= 3 ? (rnd() > 0.5 ? 0.18 : -0.18) : tier === 2 ? 0.06 : 0;
      const solarG = group(solarUp, 0.20, 3.32 - FOOT_H, 0.14);
      solarG.rotation.set(solPitch, solYaw, solRoll);
      cylinder(solarUp, darkMetalMat, [0.05, 3.24 - FOOT_H, 0.04], [0.19, 3.31 - FOOT_H, 0.13], 0.016, 6);
      box(solarG, boxSteelMat, 0, 0, 0, 0.42, 0.03, 0.30, true);
      box(solarG, solarCellMat, 0, 0.018, 0, 0.37, 0.01, 0.25);
      colliders.push(
        { type: 'cylinder', tag: 'bough', a: [0.05, 3.24 - FOOT_H, 0.04], b: [0.19, 3.31 - FOOT_H, 0.13], radius: 0.018, radialSegs: 8, bindTo: solarUp },
        { type: 'box',      tag: 'bough', center: [0, 0.004, 0], size: [0.42, 0.036, 0.30], bindTo: solarG }
      );

      // 5) hornsG: 3 支 LatheGeometry 指数号角（保留原版剖面 + 程序化锈渍纹理；T3 脱落号角双点稳态接地 + 切向绝对避障）
      const hornProfile = [
        new T.Vector2(0.038, 0.00), new T.Vector2(0.046, 0.07), new T.Vector2(0.068, 0.15),
        new T.Vector2(0.112, 0.23), new T.Vector2(0.178, 0.30), new T.Vector2(0.215, 0.33),
        new T.Vector2(0.222, 0.34), new T.Vector2(0.205, 0.34), new T.Vector2(0.165, 0.29),
        new T.Vector2(0.062, 0.14), new T.Vector2(0.036, 0.02),
      ];
      const hornGeo = new T.LatheGeometry(hornProfile, 16);
      cylinder(hornsUp, darkMetalMat, [0, 3.80 - FOOT_H, 0], [0, 3.92 - FOOT_H, 0], 0.088, 12);

      const hornSpecs = [
        { yaw: 0.15 + (rnd() - 0.5) * 0.20, pitch: -0.18 + (rnd() - 0.5) * 0.06, yH: 3.88 },
        { yaw: 2.25 + (rnd() - 0.5) * 0.20, pitch: -0.16 + (rnd() - 0.5) * 0.06, yH: 3.88 },
        { yaw: -1.95 + (rnd() - 0.5) * 0.20, pitch: -0.16 + (rnd() - 0.5) * 0.06, yH: 3.88 },
      ];
      const fallenIdx = tier >= 3 ? Math.floor(rnd() * 3) : -1;

      hornSpecs.forEach((hs, idx) => {
        const hg = group(hornsUp, 0, hs.yH - FOOT_H, 0);
        hg.rotation.y = hs.yaw;
        cylinder(hg, darkMetalMat, [0.06, 0, 0], [0.24, 0, 0], 0.020, 8);
        box(hg, darkMetalMat, 0.24, 0.03, 0, 0.04, 0.14, 0.16, true);

        if (idx === fallenIdx) {
          // 双点稳态接地数学解算：R_bell=0.214 @ x=0.34, R_drv=0.056 @ x=-0.105, L=0.445
          const restPitch = Math.atan2(0.214 - 0.056, 0.445); // ~0.341 rad
          const restY = 0.214 * Math.cos(restPitch) - 0.34 * Math.sin(restPitch); // ~0.088m (两端同步贴地 y=0.000!)
          // 切向绝对避障排布：距基座中心 r=0.52m（> 0.354m 半对角线 + 0.16m 净空），切向朝向杜绝任何种子下穿插底座
          const fAng = 0.65 + (rnd() - 0.5) * 0.6;
          const fx = Math.cos(fAng) * 0.52;
          const fz = Math.sin(fAng) * 0.52;
          const fgYaw = -fAng + Math.PI * 0.5 + (rnd() - 0.5) * 0.22;
          const fg = group(hornsG, fx, restY, fz);
          fg.rotation.order = 'YXZ';
          fg.rotation.set(0, fgYaw, restPitch);
          const drv = mesh(new T.CylinderGeometry(0.056, 0.052, 0.13, 12), darkMetalMat, fg, true, true);
          drv.rotation.z = Math.PI / 2; drv.position.set(-0.04, 0, 0);
          const bell = mesh(hornGeo, fallenHornMat, fg, true, true);
          bell.rotation.z = -Math.PI / 2; bell.position.set(0.01, 0, 0);
          outline(bell, lineInk, 26);
          const plug = mesh(new T.ConeGeometry(0.044, 0.16, 10), hornInnerMat, fg, false, false);
          plug.rotation.z = Math.PI / 2; plug.position.set(0.18, 0, 0);
          torus(fg, darkMetalMat, 0.34, 0, 0, 0.214, 0.012, 16).rotation.y = Math.PI / 2;
          colliders.push(
            { type: 'cylinder', tag: 'bough',  a: [0.06, 0, 0],   b: [0.24, 0, 0],  radius: 0.022, radialSegs: 8,  bindTo: hg },
            { type: 'box',      tag: 'bough',  center: [0.24, 0.03, 0], size: [0.044, 0.145, 0.165], bindTo: hg },
            { type: 'cylinder', tag: 'branch', a: [-0.105, 0, 0], b: [0.025, 0, 0], radius: 0.056, radialSegs: 12, bindTo: fg },
            { type: 'cylinder', tag: 'branch', a: [-0.08, -0.06, 0], b: [-0.08, 0.02, 0], radius: 0.022, radialSegs: 8, bindTo: fg },
            { type: 'frustum',  tag: 'branch', a: [0.01, 0, 0],   b: [0.23, 0, 0],  rA: 0.042, rB: 0.116, radialSegs: 16, bindTo: fg },
            { type: 'frustum',  tag: 'branch', a: [0.23, 0, 0],   b: [0.35, 0, 0],  rA: 0.116, rB: 0.222, radialSegs: 16, bindTo: fg }
          );
          return;
        }

        const extraDroop = (tier === 2 && idx === 1) ? -0.18 : (tier >= 3 ? -0.14 - rnd() * 0.08 : 0);
        const body = group(hg, 0.26, 0.05, 0);
        body.rotation.z = hs.pitch + extraDroop;
        const drv = mesh(new T.CylinderGeometry(0.056, 0.052, 0.13, 12), darkMetalMat, body, true, true);
        drv.rotation.z = Math.PI / 2; drv.position.set(-0.02, 0, 0);
        const bell = mesh(hornGeo, hornOuterMat, body, true, true);
        bell.rotation.z = -Math.PI / 2; bell.position.set(0.03, 0, 0);
        outline(bell, lineInk, 26);
        const plug = mesh(new T.ConeGeometry(0.044, 0.16, 10), hornInnerMat, body, false, false);
        plug.rotation.z = Math.PI / 2; plug.position.set(0.20, 0, 0);
        torus(body, darkMetalMat, 0.36, 0, 0, 0.214, 0.012, 16).rotation.y = Math.PI / 2;
        activeHorns.push({ body, basePitch: body.rotation.z });
        waveSources.push({ parent: body, localPos: new T.Vector3(0.38, 0, 0) });

        colliders.push(
          { type: 'cylinder', tag: 'bough',  a: [0.06, 0, 0],   b: [0.24, 0, 0],  radius: 0.022, radialSegs: 8,  bindTo: hg },
          { type: 'box',      tag: 'bough',  center: [0.24, 0.03, 0], size: [0.044, 0.145, 0.165], bindTo: hg },
          { type: 'cylinder', tag: 'branch', a: [-0.085, 0, 0], b: [0.045, 0, 0], radius: 0.056, radialSegs: 12, bindTo: body },
          { type: 'frustum',  tag: 'branch', a: [0.03, 0, 0],   b: [0.25, 0, 0],  rA: 0.042, rB: 0.116, radialSegs: 16, bindTo: body },
          { type: 'frustum',  tag: 'branch', a: [0.25, 0, 0],   b: [0.37, 0, 0],  rA: 0.116, rB: 0.222, radialSegs: 16, bindTo: body }
        );
      });
      tagSub(hornsG, 'horns');

    } else {
      // ===== wallHorn：昭和校舍壁挂 PA 扩音号角喇叭（v3.0 机械限位零穿模 + 安全离地高度 y>=0.14m + 程序化做旧） =====
      root.userData.mountType = 'wall';
      const MOUNT_Y = 0.50;
      const armSag = tier >= 3 ? 0.028 : tier === 2 ? 0.012 : 0;
      // 机械安全限位角：铰链前置 + 双耳 U 型叉，最大下垂 -0.48 rad，绝不扎穿支架且喇叭口离地 > 0.14m
      const droopAngle = tier === 0 ? -0.28 : tier === 1 ? -0.32 - rnd() * 0.03 : tier === 2 ? -0.39 - rnd() * 0.04 : -0.46 - rnd() * 0.05;
      const yawJitter  = (rnd() - 0.5) * (tier >= 2 ? 0.16 : 0.06);

      // 1) baseG: 墙面安装钢板 + 4 颗锈螺栓
      box(baseG, darkMetalMat, 0.015, MOUNT_Y, 0, 0.025, 0.18, 0.11, true);
      for (const by of [MOUNT_Y - 0.065, MOUNT_Y + 0.065]) for (const bz of [-0.034, 0.034]) {
        box(baseG, rustBoltMat, 0.030, by, bz, 0.012, 0.014, 0.014);
      }
      colliders.push({ type: 'box', tag: 'trunk', center: [0.015, MOUNT_Y, 0], size: [0.036, 0.19, 0.12] });

      // 2) poleG: 悬挑支臂 + 真开口双耳 U 型抱箍（左右双耳包夹转轴，绝不实心堵背穿模）
      const yokeY = MOUNT_Y - 0.03 - armSag;
      cylinder(poleG, darkMetalMat, [0.02, MOUNT_Y, 0], [0.20, yokeY, 0], 0.018, 8);
      // U 型架背板在 x=0.20，左右双耳向前伸出至 x=0.265 夹住号角转轴
      box(poleG, darkMetalMat, 0.20, yokeY, 0, 0.022, 0.075, 0.135, true);
      box(poleG, darkMetalMat, 0.238, yokeY, -0.062, 0.078, 0.055, 0.016, true);
      box(poleG, darkMetalMat, 0.238, yokeY,  0.062, 0.078, 0.055, 0.016, true);
      cylinder(poleG, rustBoltMat, [0.262, yokeY, -0.074], [0.262, yokeY, 0.074], 0.010, 8);
      colliders.push(
        { type: 'cylinder', tag: 'bough', a: [0.02, MOUNT_Y, 0], b: [0.20, yokeY, 0], radius: 0.020, radialSegs: 8 },
        { type: 'box',      tag: 'bough', center: [0.23, yokeY, 0], size: [0.09, 0.08, 0.14] }
      );

      // 3) controlBoxG: 壁面防雨接线盒 + 橡胶防水接头 + 电源软线（T3 从底口断开垂落露铜芯）
      const jbY = MOUNT_Y - 0.18;
      box(controlBoxG, boxSteelMat, 0.030, jbY, 0.015, 0.048, 0.082, 0.068, true);
      cylinder(controlBoxG, darkMetalMat, [0.032, jbY - 0.041, 0.015], [0.032, jbY - 0.056, 0.015], 0.012, 8);
      const wLedHex = tier === 0 ? 0x45e87a : tier === 1 ? 0xf2b84b : tier === 2 ? 0xff7a22 : 0x382a24;
      ledMat = new T.MeshBasicMaterial({ color: wLedHex });
      const ledMesh = mesh(new T.BoxGeometry(0.012, 0.012, 0.012), ledMat, controlBoxG, false, false);
      ledMesh.position.set(0.055, jbY + 0.020, 0.015);
      if (tier >= 3) {
        // 断开后的垂落电线 + 末端裸露铜芯（最低点约 y=0.14m，安全离地）
        const wp = group(controlBoxG, 0.032, jbY - 0.054, 0.015);
        curve(wp, darkMetalMat, [[0, 0, 0], [0.025, -0.065, 0.012], [0.018, -0.145, -0.005]], 0.007, 8, 6);
        cylinder(wp, toon(0xd68438), [0.018, -0.145, -0.005], [0.022, -0.168, -0.008], 0.003, 5);
        danglingWires.push({ obj: wp, phase: rnd() * 3 });
      } else {
        const sagY = tier === 2 ? jbY - 0.05 : jbY + 0.01;
        curve(controlBoxG, darkMetalMat, [[0.23, yokeY - 0.03, 0.02], [0.13, sagY, 0.03], [0.045, jbY, 0.018]], 0.007, 10, 6);
      }
      tagSub(controlBoxG, 'controlBox');
      sparkOrigin = new T.Vector3(0.056, jbY, 0.015);
      sparkParent = controlBoxG;
      colliders.push({ type: 'box', tag: 'bough', center: [0.030, jbY, 0.015], size: [0.054, 0.095, 0.074] });
      if (tier >= 3) {
        // 柔性垂线不设碰撞体
      } else {
        const sagY = Math.min(yokeY, jbY) - 0.055;
        // 柔性接线不设碰撞体
      }

      // 5) hornsG: 绕真实前置销轴 (0.262, yokeY, 0) 旋转，后端距背板有净空零穿模
      const hornPivot = group(hornsG, 0.262, yokeY, 0);
      hornPivot.rotation.set(0, yawJitter, droopAngle);
      const drv = mesh(new T.CylinderGeometry(0.048, 0.044, 0.095, 12), darkMetalMat, hornPivot, true, true);
      drv.rotation.z = Math.PI / 2; drv.position.set(0.005, 0, 0);
      const hornPts = [
        new T.Vector2(0.036, 0.00), new T.Vector2(0.044, 0.05), new T.Vector2(0.068, 0.11),
        new T.Vector2(0.112, 0.17), new T.Vector2(0.158, 0.22), new T.Vector2(0.166, 0.232),
        new T.Vector2(0.154, 0.232), new T.Vector2(0.104, 0.165), new T.Vector2(0.038, 0.02)
      ];
      const hornM = mesh(new T.LatheGeometry(hornPts, 16), hornOuterMat, hornPivot, true, true);
      hornM.rotation.z = -Math.PI / 2; hornM.position.set(0.045, 0, 0);
      outline(hornM, lineInk, 38);
      const plugM = mesh(new T.CylinderGeometry(0.012, 0.032, 0.11, 10), darkMetalMat, hornPivot, true, true);
      plugM.rotation.z = -Math.PI / 2; plugM.position.set(0.145, 0, 0);
      activeHorns.push({ body: hornPivot, basePitch: droopAngle });
      waveSources.push({ parent: hornPivot, localPos: new T.Vector3(0.285, 0, 0) });
      tagSub(hornsG, 'horns');

      colliders.push(
        { type: 'cylinder', tag: 'branch', a: [-0.056, 0, 0], b: [0.035, 0, 0], radius: 0.046, radialSegs: 12, bindTo: hornPivot },
        { type: 'frustum',  tag: 'branch', a: [0.030, 0, 0],  b: [0.185, 0, 0], rA: 0.036, rB: 0.096, radialSegs: 16, bindTo: hornPivot },
        { type: 'frustum',  tag: 'branch', a: [0.185, 0, 0],  b: [0.282, 0, 0], rA: 0.096, rB: 0.148, radialSegs: 16, bindTo: hornPivot }
      );
    }

    // ===== T2/T3 克制局部短路电火花池（细小短促火花丝 + 柔和箱内微闪，拒绝烟花式狂喷） =====
    const sparks = [];
    const sparkGeo = new T.BoxGeometry(0.0045, 0.0045, 0.018);
    const sparkMat = new T.MeshBasicMaterial({ color: 0xffd27a });
    let sparkLight = null;
    if (tier >= 2) {
      sparkLight = HKProps.createManagedPointLight(0xff9a44, 0, 0.85);
      sparkLight.position.copy(sparkOrigin);
      sparkParent.add(sparkLight);
    }
    function spawnSparkBurst(count) {
      for (let i = 0; i < count; i++) {
        if (sparks.length >= 7) { const old = sparks.shift(); old.mesh.parent && old.mesh.parent.remove(old.mesh); }
        const sm = new T.Mesh(sparkGeo, sparkMat);
        sm.position.copy(sparkOrigin);
        sparkParent.add(sm);
        sparks.push({
          mesh: sm,
          vx: (Math.random() - 0.5) * 0.52,
          vy: 0.18 + Math.random() * 0.48,
          vz: 0.16 + Math.random() * 0.44,
          age: 0,
          maxAge: 0.18 + Math.random() * 0.18,
        });
      }
    }

    let broadcastTimer = 0;
    let burstTimer = 0;
    let doorKnockVel = 0;
    let doorKnockOff = 0;

    const quickButtons = tier === 0
      ? [{ label: '📢 试播报时', tag: 'horns' }, { label: '🟢 检视控制箱', tag: 'controlBox' }]
      : tier === 1
      ? [{ label: '📢 老化试播', tag: 'horns' }, { label: '🟡 拍打箱门', tag: 'controlBox' }]
      : tier === 2
      ? [{ label: '📡 杂音广播', tag: 'horns' }, { label: '🔧 敲击箱门', tag: 'controlBox' }]
      : [{ label: '⚡ 短路打火', tag: 'controlBox' }, { label: '🔇 强行通电', tag: 'horns' }];

    HKP.attachElectronicFX(root, {
      id: `paHornSpeaker_${variant}`,
      label: variant === 'parkPole' ? '防灾广播电线杆' : '壁挂PA号角',
      quickButtons,
      onInteract: (hitCtx) => {
        const tag = (hitCtx && hitCtx.tag) || 'horns';
        if (tier === 0) {
          broadcastTimer = 2.4;
        } else if (tier === 1) {
          broadcastTimer = 2.0; doorKnockVel = 1.6;
        } else if (tier === 2) {
          broadcastTimer = 1.8; burstTimer = 0.42; doorKnockVel = tag === 'controlBox' ? 2.6 : 1.3;
          spawnSparkBurst(3);
        } else {
          burstTimer = 0.72; broadcastTimer = 0.9; doorKnockVel = 3.2;
          spawnSparkBurst(5);
        }
      },
      onUpdate: (dt, elapsed) => {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        const t = (typeof elapsed === 'number' ? elapsed : performance.now() * 0.001);
        if (broadcastTimer > 0) {
          broadcastTimer = Math.max(0, broadcastTimer - cdt);
          const vib = Math.sin(t * 48) * (tier >= 2 ? 0.022 : 0.010);
          for (const h of activeHorns) h.body.rotation.z = h.basePitch + vib;
        } else {
          for (const h of activeHorns) h.body.rotation.z = h.basePitch;
        }
        if (burstTimer > 0) {
          burstTimer = Math.max(0, burstTimer - cdt);
          if (Math.random() < cdt * (tier >= 3 ? 4.5 : 2.5)) spawnSparkBurst(1);
          if (sparkLight) sparkLight.intensity = Math.random() > 0.45 ? (0.30 + Math.random() * 0.50) : 0.08;
        } else if (sparkLight) { sparkLight.intensity = 0; }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.age += cdt;
          if (sp.age >= sp.maxAge) { sp.mesh.parent && sp.mesh.parent.remove(sp.mesh); sparks.splice(i, 1); continue; }
          sp.vy -= 6.8 * cdt;
          sp.mesh.position.x += sp.vx * cdt; sp.mesh.position.y += sp.vy * cdt; sp.mesh.position.z += sp.vz * cdt;
          const life = 1 - sp.age / sp.maxAge;
          sp.mesh.scale.setScalar(Math.max(0.15, life));
          sp.mesh.rotation.x += 10 * cdt; sp.mesh.rotation.y += 8 * cdt;
        }
        if (ledMat) {
          if (tier === 0) ledMat.color.setHex(broadcastTimer > 0 ? (Math.sin(t * 14) > 0 ? 0x6dff9e : 0x2ec964) : 0x45e87a);
          else if (tier === 1) ledMat.color.setHex(Math.sin(t * 4.5) > -0.3 ? 0xf2b84b : 0x7c5c22);
          else if (tier === 2) ledMat.color.setHex((Math.sin(t * 11) > 0.1 || burstTimer > 0) ? 0xff7a22 : 0x4a2510);
          else ledMat.color.setHex(burstTimer > 0 && Math.random() > 0.35 ? 0xff9a3c : 0x261d19);
        }
        if (doorPivot) {
          const breeze = tier >= 2 ? Math.sin(t * 1.9) * (tier >= 3 ? 0.055 : 0.030) : 0;
          const shake = burstTimer > 0 ? (Math.random() - 0.5) * 0.08 : 0;
          doorKnockVel += (-18 * doorKnockOff - 4.5 * doorKnockVel) * cdt;
          doorKnockOff += doorKnockVel * cdt;
          doorPivot.rotation.y = doorBaseRotY + breeze + doorKnockOff + shake;
        }
        for (const dw of danglingWires) {
          const amp = burstTimer > 0 ? 0.18 : 0.065;
          dw.obj.rotation.z = Math.sin(t * 2.6 + dw.phase) * amp;
          dw.obj.rotation.x = Math.cos(t * 2.1 + dw.phase) * amp * 0.6;
        }
      },
    });

    // ===== v50 原生贴面 3D 碰撞体注册 =====
    HKP.bindColliders(root, colliders);

    return HKP.finalizeProp(root, {
      base: baseG,
      pole: poleG,
      controlBox: controlBoxG,
      solar: solarGWrap,
      horns: hornsG,
    }, 'school_campus/paHornSpeaker', seed, weathering);
  }

  // 5. 精修版 4 龙头瓷砖户外洗手池（schoolWashbasin · v2.1 真实物理水滴 + 逐龙头独立交互 + 8独立部件 + 15精准混合碰撞体）
  function buildNoticeBoard(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'school';
    const tier = HKP.getWearTier(weathering);
    const rnd = _slRng(seed * 43 + tier * 101 + (variant === 'town' ? 19 : 3));
    const root = HKP.createPropRoot(parent, opts, `prop_noticeboard_${variant}_t${tier}`);

    const baseG    = group(root, 0, 0, 0, 'base');
    const postsG   = group(root, 0, 0, 0, 'posts');
    const boardG   = group(root, 0, 0, 0, 'board');
    const roofG    = group(root, 0, 0, 0, 'roof');
    const noticesG = group(root, 0, 0, 0, 'notices');

    const concMat  = HKP.makeToonMat({ map: _slStoneTex(seed, tier, 0x8f9088), color: 0xffffff });
    const woodMat  = HKP.makeToonMat({ map: _slWoodTex(seed + 5, tier, 0x624632, true), color: 0xffffff });
    const tinMat   = HKP.makeToonMat({ map: _slMetalTex(seed + 11, tier, 0x45695b), color: 0xffffff });
    const ridgeMat = HKP.makeToonMat({ map: _slMetalTex(seed + 17, Math.min(3, tier + 1), 0x6c4c38), color: 0xffffff });
    const colliders = [];

    const leanZ = tier <= 1 ? 0 : tier === 2 ? 0.022 : 0.052;
    const mkUp = (p) => { const g = group(p, 0, 0.16, 0); g.rotation.z = leanZ; g.updateMatrix(); return g; };
    const postUp = mkUp(postsG);
    const brdUp  = mkUp(boardG);
    const roofUp = mkUp(roofG);
    const noteUp = mkUp(noticesG);

    // 1) baseG: 双混凝土柱础（锁死 y=0）
    for (const px of [-0.66, 0.66]) {
      box(baseG, concMat, px, 0.09, 0, 0.22, 0.18, 0.22, true);
      if (tier >= 3) ellipsoid(baseG, toon(0x3f5f32), px + (px > 0 ? 0.08 : -0.08), 0.024, 0.09, 0.055, 0.024, 0.045);
      colliders.push({ type: 'box', tag: 'trunk', center: [px, 0.09, 0], size: [0.22, 0.18, 0.22] });
    }

    // 2) postsG: 双杉木立柱（下延 -0.10 深嵌混凝土础，上延至 1.91 顶入屋脊）+ 紧嵌檐底斜撑 + T3 有叶藤蔓
    for (const px of [-0.66, 0.66]) {
      box(postUp, woodMat, px, 0.905, 0, 0.10, 2.01, 0.10, true);
      cylinder(postUp, woodMat, [px, 1.44, 0], [px, 1.845,  0.21], 0.026, 6);
      cylinder(postUp, woodMat, [px, 1.44, 0], [px, 1.845, -0.21], 0.026, 6);
      colliders.push({ type: 'box', tag: 'trunk', center: [px, 0.95, 0], size: [0.11, 1.90, 0.11], bindTo: postUp });
      colliders.push(
        { type: 'cylinder', tag: 'bough', a: [px, 1.44, 0], b: [px, 1.845, -0.21], radius: 0.028, radialSegs: 8, bindTo: postUp },
        { type: 'cylinder', tag: 'bough', a: [px, 1.44, 0], b: [px, 1.845,  0.21], radius: 0.028, radialSegs: 8, bindTo: postUp }
      );
    }
    if (tier >= 3) {
      _slLeafyVine(postUp, [[-0.72, 0.04, 0.06], [-0.73, 0.44, -0.05], [-0.71, 0.92, 0.06], [-0.68, 1.38, -0.04]], rnd, 0.80);
    }

    // 3) boardG: 木框公告板 + 高清昭和海报纹理（768x480，零文字溢出、自然水渍泛黄）
    box(brdUp, woodMat, 0, 1.18, 0, 1.44, 0.92, 0.09, true);
    const posterSets = variant === 'town'
      ? [
          {
            lTitle: '光坂町 町内会', lSub: '夏祭り盆踊り大会', lLines: ['日時：八月十五日 18:00', '会場：光坂神社 境内', '雨天時は公民館にて開催'], lStamp: '町会',
            rTitle: '防火・防犯巡回', rSub: '夜九時より実施', rFoot: '光坂町役場'
          },
          {
            lTitle: 'ゴミ収集日案内', lSub: '分別にご協力ください', lLines: ['燃えるゴミ：火・金 朝八時', '不燃ゴミ：第二水曜日', '資源回収：毎月第一日曜'], lStamp: '衛生',
            rTitle: '資源回収の注意', rSub: '新聞・雑誌は紐で束ねる', rFoot: '光坂町役場'
          },
          {
            lTitle: '光坂町 掲示板', lSub: '旧国鉄支線 運休のお知らせ', lLines: ['区間：光坂〜霧ヶ峰駅間', '代行バスを一日三便運行', '復旧時期は追って掲示'], lStamp: '町役',
            rTitle: '防災無線 試験', rSub: '毎日17時チャイム放送', rFoot: '防災課'
          },
        ]
      : [
          {
            lTitle: '遠足のお知らせ', lSub: '光坂渓谷 ハイキング', lLines: ['日時：五月十五日 8:30', '集合：ひかり坂分校 校庭', '持ち物：水筒・弁当・帽子'], lStamp: '分校',
            rTitle: 'ひかり坂分校', rSub: '休校・臨時案内', rFoot: '職員室より'
          },
          {
            lTitle: '運動会プログラム', lSub: '秋季大運動会のご案内', lLines: ['一、徒競走・玉入れ', '二、紅白対抗リレー', '三、昼食・地域交流演目'], lStamp: '学校',
            rTitle: '保護者席のご案内', rSub: '東側テントをご利用下さい', rFoot: 'PTA役員会'
          },
          {
            lTitle: '夏休みの注意', lSub: '安全に楽しく過ごそう', lLines: ['川遊びは必ず大人と一緒', 'ラジオ体操：毎朝 6:30', '登校日：八月二十日 午前'], lStamp: '生活',
            rTitle: 'ラジオ体操会', rSub: '校庭にて毎朝 6:30開始', rFoot: '光坂育成会'
          },
        ];
    let posterIdx = 0;
    const boardCanvas = document.createElement('canvas'); boardCanvas.width = 768; boardCanvas.height = 480;
    const bCtx = boardCanvas.getContext('2d');
    const boardTex = new T.CanvasTexture(boardCanvas); boardTex.colorSpace = T.SRGBColorSpace;
    boardTex.anisotropy = 4;

    function _drawOrganicStains(ctx, w, h, sSeed, level) {
      if (level < 2) return;
      const sr = _slRng(sSeed);
      // 1) 柔和径向渐变水渍晕环（替代硬边矩形块）
      const ringCount = level === 2 ? 4 : 8;
      for (let i = 0; i < ringCount; i++) {
        const cx = sr() * w, cy = sr() * h;
        const rad = 24 + sr() * (level >= 3 ? 66 : 42);
        const g = ctx.createRadialGradient(cx, cy, rad * 0.12, cx, cy, rad);
        const alpha = level >= 3 ? (0.14 + sr() * 0.12) : (0.07 + sr() * 0.06);
        g.addColorStop(0, `rgba(92,70,42,${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(0.72, `rgba(76,56,34,${alpha.toFixed(3)})`);
        g.addColorStop(1, 'rgba(76,56,34,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * (0.7 + sr() * 0.45), sr() * Math.PI, 0, Math.PI * 2); ctx.fill();
      }
      // 2) 细微霉斑点（foxing speckles）
      const dotCount = level === 2 ? 24 : 58;
      for (let i = 0; i < dotCount; i++) {
        ctx.fillStyle = `rgba(82,62,38,${(0.06 + sr() * 0.12).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sr() * w, sr() * h, 1.2 + sr() * 3.0, 0, Math.PI * 2); ctx.fill();
      }
      // 3) 纸张边缘泛黄暗角
      const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.30, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      edgeGrad.addColorStop(0, 'rgba(90,68,38,0)');
      edgeGrad.addColorStop(1, `rgba(68,50,28,${level >= 3 ? 0.30 : 0.14})`);
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, w, h);
    }

    function _drawHanko(ctx, x, y, r, label) {
      ctx.save();
      ctx.strokeStyle = 'rgba(176,46,38,0.78)';
      ctx.fillStyle = 'rgba(176,46,38,0.78)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `bold ${Math.round(r * 0.72)}px serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label.slice(0, 2), x, y + 1);
      ctx.restore();
    }

    function drawPoster(idx) {
      const ps = posterSets[idx % posterSets.length];
      // 软木/老杉木底板质感
      bCtx.fillStyle = tier >= 3 ? '#4a3928' : '#634b33';
      bCtx.fillRect(0, 0, 768, 480);
      const bgRng = _slRng(seed * 17 + 7);
      for (let y = 0; y < 480; y += 6) {
        bCtx.fillStyle = y % 12 === 0 ? 'rgba(32,20,10,0.08)' : 'rgba(255,235,200,0.03)';
        bCtx.fillRect(0, y, 768, 3);
      }
      for (let i = 0; i < 420; i++) {
        bCtx.fillStyle = i % 2 ? 'rgba(28,18,10,0.10)' : 'rgba(210,180,140,0.06)';
        bCtx.fillRect(bgRng() * 768, bgRng() * 480, 4 + bgRng() * 14, 2);
      }
      // 木板内框阴影
      const frameVignette = bCtx.createLinearGradient(0, 0, 0, 480);
      frameVignette.addColorStop(0, 'rgba(18,12,6,0.34)');
      frameVignette.addColorStop(0.12, 'rgba(18,12,6,0)');
      frameVignette.addColorStop(0.90, 'rgba(18,12,6,0)');
      frameVignette.addColorStop(1, 'rgba(18,12,6,0.28)');
      bCtx.fillStyle = frameVignette; bCtx.fillRect(0, 0, 768, 480);

      // ---- 左张主通知单（x: 34..376, y: 34..438）----
      bCtx.save();
      bCtx.translate(205, 236);
      bCtx.rotate(tier >= 3 ? -0.022 : -0.008);
      // 柔和投影
      bCtx.fillStyle = 'rgba(20,14,8,0.28)'; bCtx.fillRect(-165, -196, 342, 404);
      // 纸底
      bCtx.fillStyle = tier >= 3 ? '#cfc3a2' : tier === 2 ? '#e0d6b8' : '#efe7ce';
      bCtx.fillRect(-171, -202, 342, 404);
      // 昭和双线边框
      bCtx.strokeStyle = tier >= 3 ? '#6d5e48' : '#7b684f';
      bCtx.lineWidth = 2.5; bCtx.strokeRect(-156, -184, 312, 368);
      bCtx.lineWidth = 1;   bCtx.strokeRect(-150, -178, 300, 356);
      // 标题栏（带 maxWidth 严格防溢出）
      bCtx.fillStyle = tier >= 3 ? '#3b3024' : '#261f19';
      bCtx.textAlign = 'center'; bCtx.textBaseline = 'alphabetic';
      bCtx.font = 'bold 31px serif';
      bCtx.fillText(ps.lTitle, 0, -118, 276);
      // 红色装饰分隔线
      bCtx.fillStyle = tier >= 3 ? '#864236' : '#a83c30';
      bCtx.fillRect(-132, -104, 264, 3);
      // 副标题
      bCtx.fillStyle = tier >= 3 ? '#5a4432' : '#7d3428';
      bCtx.font = 'bold 20px serif';
      bCtx.fillText(ps.lSub, 0, -72, 272);
      // 正文条目 + 细横线
      bCtx.textAlign = 'left';
      bCtx.fillStyle = tier >= 3 ? '#40362a' : '#302921';
      bCtx.font = '19px serif';
      ps.lLines.forEach((line, li) => {
        const ly = -22 + li * 48;
        bCtx.fillText(line, -132, ly, 264);
        bCtx.fillStyle = 'rgba(110,92,68,0.22)';
        bCtx.fillRect(-132, ly + 12, 264, 1.5);
        bCtx.fillStyle = tier >= 3 ? '#40362a' : '#302921';
      });
      // 右下角朱红印章
      _drawHanko(bCtx, 108, 138, 22, ps.lStamp);
      // 轻微纸张折痕
      bCtx.strokeStyle = 'rgba(92,74,50,0.16)'; bCtx.lineWidth = 1.5;
      bCtx.beginPath(); bCtx.moveTo(-171, 8); bCtx.lineTo(171, 4); bCtx.stroke();
      // 自然水渍做旧（仅裁剪在纸内）
      bCtx.beginPath(); bCtx.rect(-171, -202, 342, 404); bCtx.clip();
      _drawOrganicStains(bCtx, 342, 404, seed * 31 + idx * 13 + 1, tier);
      bCtx.restore();

      // ---- 右张副公告单（中心 564, 212，微斜）----
      bCtx.save();
      bCtx.translate(564, 212);
      bCtx.rotate(tier >= 2 ? 0.085 : 0.032);
      bCtx.fillStyle = 'rgba(20,14,8,0.26)'; bCtx.fillRect(-144, -138, 298, 286);
      bCtx.fillStyle = tier >= 3 ? '#c8bca0' : tier === 2 ? '#dad0b4' : '#e8dec4';
      bCtx.fillRect(-149, -143, 298, 286);
      // 顶部红褐色饰带
      bCtx.fillStyle = tier >= 3 ? '#7c463a' : '#9c3a2e';
      bCtx.fillRect(-149, -143, 298, 12);
      bCtx.strokeStyle = 'rgba(110,88,62,0.45)'; bCtx.lineWidth = 1.5;
      bCtx.strokeRect(-135, -118, 270, 246);
      bCtx.textAlign = 'center'; bCtx.textBaseline = 'alphabetic';
      bCtx.fillStyle = tier >= 3 ? '#6b382e' : '#8d3026';
      bCtx.font = 'bold 28px serif';
      bCtx.fillText(ps.rTitle, 0, -56, 246);
      bCtx.fillStyle = 'rgba(120,90,60,0.35)'; bCtx.fillRect(-108, -40, 216, 2);
      bCtx.fillStyle = tier >= 3 ? '#463c30' : '#352e25';
      bCtx.font = '20px serif';
      bCtx.fillText(ps.rSub, 0, 6, 246);
      bCtx.fillStyle = tier >= 3 ? '#5c5042' : '#584e40';
      bCtx.font = '17px serif';
      bCtx.fillText(ps.rFoot, 0, 74, 240);
      bCtx.beginPath(); bCtx.rect(-149, -143, 298, 286); bCtx.clip();
      _drawOrganicStains(bCtx, 298, 286, seed * 53 + idx * 19 + 5, tier);
      bCtx.restore();

      boardTex.needsUpdate = true;
    }
    drawPoster(0);
    const faceMat = HKP.makeToonMat({ map: boardTex, color: 0xffffff });
    box(brdUp, faceMat, 0, 1.18,  0.048, 1.32, 0.80, 0.008);
    box(brdUp, faceMat, 0, 1.18, -0.048, 1.32, 0.80, 0.008);
    const bc = new T.Vector3(0, 1.18, 0).applyMatrix4(postUp.matrix);
    colliders.push({ type: 'box', tag: 'bough', center: [bc.x, bc.y, bc.z], size: [1.46, 0.94, 0.12], rotation: [0, 0, leanZ] });

    // 4) roofG: 人字压型铁皮小顶棚 + 脊瓦压条
    const rfF = box(roofUp, tinMat, 0, 1.84,  0.19, 1.72, 0.045, 0.44, true); rfF.rotation.x =  0.34;
    const rfB = box(roofUp, tinMat, 0, 1.84, -0.19, 1.72, 0.045, 0.44, true); rfB.rotation.x = -0.34;
    if (tier >= 3) rfF.rotation.z = 0.018;
    box(roofUp, ridgeMat, 0, 1.93, 0, 1.76, 0.06, 0.10, true);
    const rcF = new T.Vector3(0, 1.84,  0.19).applyMatrix4(postUp.matrix);
    const rcB = new T.Vector3(0, 1.84, -0.19).applyMatrix4(postUp.matrix);
    colliders.push(
      { type: 'box', tag: 'bough', center: [rcF.x, rcF.y, rcF.z], size: [1.72, 0.055, 0.44], rotation: [ 0.34, 0, leanZ] },
      { type: 'box', tag: 'bough', center: [rcB.x, rcB.y, rcB.z], size: [1.72, 0.055, 0.44], rotation: [-0.34, 0, leanZ] }
    );
    const rgc = new T.Vector3(0, 1.93, 0).applyMatrix4(postUp.matrix);
    colliders.push({ type: 'box', tag: 'branch', center: [rgc.x, rgc.y, rgc.z], size: [1.76, 0.08, 0.12], rotation: [0, 0, leanZ] });
    // 石础已在 baseG 精准覆盖，不再重复叠加错位碰撞盒

    // 5) noticesG: 精工扁头图钉 + 带印刷字迹与微卷曲面的半垂便笺（T3 额外一张印刷传单落于地面）
    const makeThumbtack = (parentG, px, py, pz, headColor) => {
      const tg = group(parentG, px, py, pz);
      const head = mesh(new T.CylinderGeometry(0.013, 0.014, 0.005, 12), toon(headColor), tg, true, false);
      head.rotation.x = Math.PI / 2; head.position.z = 0.004;
      const cap = mesh(new T.CylinderGeometry(0.009, 0.011, 0.003, 12), toon(0xe6d4b2), tg, false, false);
      cap.rotation.x = Math.PI / 2; cap.position.z = 0.006;
      return tg;
    };
    // 精准对齐左/右海报顶端居中位置（左海报中心 x≈-0.31, 右海报中心 x≈0.31）
    makeThumbtack(noteUp, -0.31, 1.505, 0.053, 0xb8382c);
    makeThumbtack(noteUp,  0.32, 1.455, 0.053, 0x3b6e8c);

    // 独立生成带印刷字迹与泛黄纹理的 3D 便笺材质
    const makeMemoMat = (title, lines, stampTxt, mSeed) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 288;
      const ctx = c.getContext('2d');
      ctx.fillStyle = tier >= 3 ? '#cdc1a1' : tier === 2 ? '#e2d8bc' : '#f1ead3';
      ctx.fillRect(0, 0, 256, 288);
      // 横格便笺底纹
      ctx.strokeStyle = 'rgba(120,104,80,0.22)'; ctx.lineWidth = 1.5;
      for (let y = 78; y < 268; y += 28) {
        ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(238, y); ctx.stroke();
      }
      ctx.strokeStyle = tier >= 3 ? '#7c5244' : '#a83c30'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(18, 62); ctx.lineTo(238, 62); ctx.stroke();
      ctx.fillStyle = tier >= 3 ? '#3b3024' : '#2a221b';
      ctx.font = 'bold 26px serif'; ctx.textAlign = 'center';
      ctx.fillText(title, 128, 48, 212);
      ctx.textAlign = 'left'; ctx.font = '18px serif';
      lines.forEach((ln, i) => ctx.fillText(ln, 22, 98 + i * 28, 210));
      _drawHanko(ctx, 206, 244, 18, stampTxt);
      _drawOrganicStains(ctx, 256, 288, mSeed, tier);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      return HKP.makeToonMat({ map: t, color: 0xffffff, side: T.DoubleSide });
    };
    const memoMat = makeMemoMat(
      variant === 'town' ? '町内連絡メモ' : '落とし物連絡',
      variant === 'town'
        ? ['・集会所の鍵は', '  自治会長宅まで', '・回覧板は週末', '  までに次戸へ']
        : ['・赤い上履き片方', '  昇降口にて保管', '・心当たりの方は', '  職員室まで'],
      variant === 'town' ? '町内' : '保管',
      seed * 71 + 9
    );
    const tornPivot = group(noteUp, 0.42, 1.10, 0.056);
    // 顶部图钉固定点
    makeThumbtack(tornPivot, 0, -0.008, 0.002, 0xc28a2e);
    // 微卷纸页曲面（替代生硬空白方块）
    const sheetGeo = new T.PlaneGeometry(0.22, 0.25, 4, 8);
    const sPos = sheetGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sy = sPos.getY(i); // +0.125 (top) -> -0.125 (bottom)
      const tDown = (0.125 - sy) / 0.25;
      const sx = sPos.getX(i);
      const curlZ = 0.004 + tDown * tDown * (tier >= 2 ? 0.024 : 0.012) + Math.abs(sx) * tDown * 0.04;
      sPos.setZ(i, curlZ);
    }
    sheetGeo.computeVertexNormals();
    const tornSheet = mesh(sheetGeo, memoMat, tornPivot, true, true);
    tornSheet.position.set(0, -0.125, 0.002);
    tornSheet.rotation.z = tier >= 2 ? -0.14 : -0.04;
    colliders.push({ type: 'box', tag: 'pickup', center: [0, -0.125, 0.010], size: [0.22, 0.25, 0.024], bindTo: tornPivot });
    root.userData.pickupables = [{ id: 'notice_torn_sheet', label: '半垂废纸通知单', mesh: tornPivot, partKey: 'notices', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] }];
    if (tier >= 3) {
      const groundMat = makeMemoMat('分校 連絡網', ['光坂町 各家庭へ', '緊急休校の際の', '連絡手順について', '（保存版）'], '分校', seed * 89 + 3);
      const gGeo = new T.PlaneGeometry(0.24, 0.28, 6, 6);
      gGeo.rotateX(-Math.PI / 2);
      const gp = gGeo.attributes.position;
      for (let i = 0; i < gp.count; i++) {
        const gx = gp.getX(i), gz = gp.getZ(i);
        gp.setY(i, 0.004 + Math.sin(gx * 18) * 0.003 + Math.cos(gz * 14) * 0.0025 + (gx * gx + gz * gz) * 0.14);
      }
      gGeo.computeVertexNormals();
      const groundNote = mesh(gGeo, groundMat, noticesG, false, true);
      groundNote.position.set(0.24, 0.002, 0.36);
      groundNote.rotation.y = 0.48;
      colliders.push({ type: 'box', tag: 'pickup', center: [0, 0.008, 0], size: [0.25, 0.022, 0.29], bindTo: groundNote });
      root.userData.pickupables.push({ id: 'notice_ground_sheet', label: '散落旧校规传单', mesh: groundNote, partKey: 'notices', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
    }

    _slTag(boardG, 'poster');
    _slTag(noticesG, 'flutter');

    let flutterTimer = 0, localT = 0;
    HKP.attachElectronicFX(root, {
      id: `noticeBoard_${variant}`,
      label: variant === 'town' ? '町内木质公告栏' : '分校木质公告栏',
      initialStatus: '点击切换昭和公告海报或触发微风轻拂纸页',
      quickButtons: [
        { label: '📌 切换公告内容', tag: 'poster' },
        { label: '🌬️ 轻拂通知单', tag: 'flutter' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'poster';
        if (tag === 'poster') {
          posterIdx = (posterIdx + 1) % posterSets.length;
          drawPoster(posterIdx);
          flutterTimer = 1.4;
          api.statusText = `已切换公告：${posterSets[posterIdx].lTitle}`;
        } else {
          flutterTimer = 2.4;
          api.statusText = '微风拂过木框，半垂的通知单哗啦轻颤…';
        }
      },
      onReset(api) { posterIdx = 0; drawPoster(0); flutterTimer = 0; api.statusText = '已复位'; },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (flutterTimer > 0) flutterTimer = Math.max(0, flutterTimer - cdt);
        const env = flutterTimer > 0 ? Math.sin((flutterTimer / 2.4) * Math.PI) : 0;
        tornPivot.rotation.x = -(0.12 + Math.sin(localT * 2.2) * 0.05 + env * (0.42 + Math.sin(localT * 11) * 0.16));
      },
    });

    HKP.bindColliders(root, colliders);
    return HKP.finalizeProp(root, {
      base: baseG, posts: postsG, board: boardG, roof: roofG, notices: noticesG,
    }, 'scene_landmarks/noticeBoard', seed, weathering);
  }

  // ==========================================================================
  // 3. 昭和校庭双面机械时钟塔（schoolClockTower · v1.0 精修版：八角石座 / 实时 3D 指针 / T3 碎玻璃停摆）
  // ==========================================================================
  function buildSchoolClockTower(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'campusClock';
    const tier = HKP.getWearTier(weathering);
    const rnd = _slRng(seed * 59 + tier * 113);
    const root = HKP.createPropRoot(parent, opts, `prop_clocktower_${variant}_t${tier}`);

    const plinthG  = group(root, 0, 0, 0, 'plinth');
    const columnG  = group(root, 0, 0, 0, 'column');
    const housingG = group(root, 0, 0, 0, 'housing');
    const dialsG   = group(root, 0, 0, 0, 'dials');
    const glassG   = group(root, 0, 0, 0, 'glass');

    const stone1Mat = HKP.makeToonMat({ map: _slStoneTex(seed, tier, 0x8a8c84), color: 0xffffff });
    const stone2Mat = HKP.makeToonMat({ map: _slStoneTex(seed + 5, tier, 0xa2a298), color: 0xffffff });
    const woodDark  = HKP.makeToonMat({ map: _slWoodTex(seed + 11, tier, 0x523b2a, true), color: 0xffffff });
    const woodTrim  = HKP.makeToonMat({ map: _slWoodTex(seed + 17, tier, 0x7a593e, false), color: 0xffffff });
    const tinGreen  = HKP.makeToonMat({ map: _slMetalTex(seed + 23, tier, 0x456e5f), color: 0xffffff });
    const ironDark  = HKP.makeToonMat({ map: _slMetalTex(seed + 29, tier, 0x30363a), color: 0xffffff });
    const dialMat   = toon(tier >= 3 ? 0xd2cab4 : 0xf4eee0);
    const colliders = [];

    // 1) plinthG: 八角双阶渐收石砌台座（锁死 y=0）
    const p1 = mesh(new T.CylinderGeometry(0.36, 0.44, 0.24, 8), stone1Mat, plinthG, true, true);
    p1.position.y = 0.12; outline(p1, lineInk, 30);
    const p2 = mesh(new T.CylinderGeometry(0.24, 0.34, 0.16, 8), stone2Mat, plinthG, true, true);
    p2.position.y = 0.32; outline(p2, lineInk, 30);
    if (tier >= 3) {
      for (let m = 0; m < 4; m++) {
        const a = m * 1.55 + rnd() * 0.4;
        ellipsoid(plinthG, toon(0x3e5e32), Math.cos(a) * 0.42, 0.025, Math.sin(a) * 0.42, 0.06, 0.026, 0.055);
      }
    }
    colliders.push(
      { type: 'frustum', tag: 'trunk', a: [0, 0, 0], b: [0, 0.24, 0], rA: 0.44, rB: 0.36, radialSegs: 8 },
      { type: 'frustum', tag: 'trunk', a: [0, 0.24, 0], b: [0, 0.40, 0], rA: 0.34, rB: 0.24, radialSegs: 8 }
    );

    // 2) columnG: 杉木方柱 + 绿锈寄赠铜牌 + 左右斜托臂 + T3 有叶藤蔓
    box(columnG, woodDark, 0, 1.62, 0, 0.22, 2.48, 0.22, true);
    box(columnG, woodDark, 0, 2.84, 0, 0.98, 0.10, 0.36, true);
    for (const sx of [-1, 1]) cylinder(columnG, woodDark, [sx * 0.09, 2.34, 0], [sx * 0.40, 2.80, 0], 0.046, 6);
    const dnC = document.createElement('canvas'); dnC.width = 96; dnC.height = 144;
    const dnX = dnC.getContext('2d');
    dnX.fillStyle = tier >= 2 ? '#5c7569' : '#789688'; dnX.fillRect(0, 0, 96, 144);
    dnX.strokeStyle = '#2d3b35'; dnX.lineWidth = 4; dnX.strokeRect(6, 6, 84, 132);
    dnX.fillStyle = '#232e29'; dnX.font = 'bold 20px serif'; dnX.textAlign = 'center';
    dnX.fillText('寄 贈', 48, 44);
    dnX.font = 'bold 14px serif';
    dnX.fillText('昭和五十二年', 48, 86);
    dnX.fillText('卒業生一同', 48, 114);
    const dnTex = new T.CanvasTexture(dnC); dnTex.colorSpace = T.SRGBColorSpace;
    box(columnG, HKP.makeToonMat({ map: dnTex, color: 0xffffff }), 0, 1.50, 0.116, 0.18, 0.28, 0.01);
    if (tier >= 3) {
      _slLeafyVine(columnG, [[0.36, 0.04, 0.16], [0.22, 0.42, 0.14], [0.13, 1.05, 0.13], [0.12, 1.72, -0.02]], rnd, 0.85);
    }
    colliders.push(
      { type: 'box', tag: 'trunk', center: [0, 1.62, 0], size: [0.23, 2.48, 0.23] },
      { type: 'box', tag: 'bough', center: [0, 2.84, 0], size: [0.98, 0.10, 0.36] },
      { type: 'cylinder', tag: 'bough', a: [-0.09, 2.34, 0], b: [-0.40, 2.80, 0], radius: 0.050, radialSegs: 8 },
      { type: 'cylinder', tag: 'bough', a: [ 0.09, 2.34, 0], b: [ 0.40, 2.80, 0], radius: 0.050, radialSegs: 8 }
    );
    if (tier >= 3) {
      // 柔性藤蔓不设碰撞体
    }

    // 3) housingG: 立体时钟木箱体 + 上下檐口 + 完整封闭三角山花 + 铜绿雨帽与脊瓦
    box(housingG, woodDark, 0, 3.36, 0, 0.98, 0.98, 0.30, true);
    box(housingG, woodTrim, 0, 2.88, 0, 1.06, 0.07, 0.34, true);
    box(housingG, woodTrim, 0, 3.84, 0, 1.06, 0.07, 0.34, true);
    const gabSh = new T.Shape();
    gabSh.moveTo(-0.50, 3.84); gabSh.lineTo(0.50, 3.84); gabSh.lineTo(0, 4.16); gabSh.closePath();
    const gabM = mesh(new T.ExtrudeGeometry(gabSh, { depth: 0.30, bevelEnabled: false }), woodDark, housingG, true, true);
    gabM.position.z = -0.15;
    const capL = box(housingG, tinGreen, -0.34, 4.00, 0, 0.76, 0.06, 0.54, true); capL.rotation.z =  0.42;
    const capR = box(housingG, tinGreen,  0.34, 4.00, 0, 0.76, 0.06, 0.54, true); capR.rotation.z = -0.42;
    box(housingG, ironDark, 0, 4.18, 0, 0.14, 0.09, 0.58, true);
    colliders.push(
      { type: 'box', tag: 'bough',  center: [0, 3.36, 0], size: [1.02, 0.98, 0.32] },
      { type: 'box', tag: 'bough',  center: [-0.34, 4.00, 0], size: [0.76, 0.065, 0.54], rotation: [0, 0,  0.42] },
      { type: 'box', tag: 'bough',  center: [ 0.34, 4.00, 0], size: [0.76, 0.065, 0.54], rotation: [0, 0, -0.42] },
      { type: 'box', tag: 'branch', center: [0, 4.18, 0], size: [0.14, 0.09, 0.58] },
      { type: 'box', tag: 'branch', center: [0, 3.36,  0.17], size: [0.76, 0.76, 0.05] },
      { type: 'box', tag: 'branch', center: [0, 3.36, -0.17], size: [0.76, 0.76, 0.05] }
    );

    // 4) dialsG + 5) glassG: 双面 3D 机械表盘 + 真实指针 + 表蒙玻璃（T3 碎裂）
    const handPivots = [];
    const makeGlassMat = (shattered) => {
      const gc = document.createElement('canvas'); gc.width = 256; gc.height = 256;
      const gx = gc.getContext('2d');
      gx.clearRect(0, 0, 256, 256);
      gx.save();
      gx.beginPath(); gx.arc(128, 128, 124, 0, Math.PI * 2); gx.clip();
      // 柔和二次元表蒙玻璃渐变与高光反光带
      const bg = gx.createLinearGradient(0, 0, 256, 256);
      bg.addColorStop(0, shattered ? 'rgba(220,238,245,0.18)' : 'rgba(232,248,255,0.16)');
      bg.addColorStop(0.5, 'rgba(215,235,245,0.05)');
      bg.addColorStop(1, 'rgba(180,208,220,0.14)');
      gx.fillStyle = bg; gx.fillRect(0, 0, 256, 256);
      // 柔和斜向玻璃高光条
      gx.fillStyle = 'rgba(255,255,255,0.22)';
      gx.beginPath(); gx.moveTo(46, 0); gx.lineTo(94, 0); gx.lineTo(18, 256); gx.lineTo(-10, 256); gx.closePath(); gx.fill();
      gx.fillStyle = 'rgba(255,255,255,0.11)';
      gx.beginPath(); gx.moveTo(108, 0); gx.lineTo(124, 0); gx.lineTo(48, 256); gx.lineTo(34, 256); gx.closePath(); gx.fill();
      if (shattered) {
        HKP.drawShatteredGlass(gx, 256, 256, { seed: seed + 55, cx: 0.36, cy: 0.40, radiusScale: 0.52, spokes: 10, rings: 4 });
      }
      // 边缘玻璃折光细环
      gx.strokeStyle = 'rgba(245,252,255,0.34)'; gx.lineWidth = 3;
      gx.beginPath(); gx.arc(128, 128, 122, 0, Math.PI * 2); gx.stroke();
      gx.restore();
      const gt = new T.CanvasTexture(gc); gt.colorSpace = T.SRGBColorSpace;
      return new T.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, side: T.DoubleSide });
    };
    const glassFrontMat = makeGlassMat(tier >= 3);
    const glassBackMat  = makeGlassMat(false);

    const handDark = toon(0x232629);
    const handRed  = toon(tier >= 3 ? 0x8c3a32 : 0xc8382c);
    const brassMat = toon(tier >= 2 ? 0x866d3c : 0xd4b054);
    for (const side of [1, -1]) {
      const fG = group(dialsG, 0, 3.36, side * 0.155);
      if (side < 0) fG.rotation.y = Math.PI;
      const dial = mesh(new T.CylinderGeometry(0.40, 0.40, 0.02, 28), dialMat, fG, false, true);
      dial.rotation.x = Math.PI / 2;
      const bezel = mesh(new T.TorusGeometry(0.405, 0.032, 10, 28), ironDark, fG, true, true);
      bezel.position.z = 0.015;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, major = i % 3 === 0;
        const tk = box(fG, handDark, Math.sin(a) * 0.33, Math.cos(a) * 0.33, 0.016, major ? 0.026 : 0.013, major ? 0.070 : 0.044, 0.014);
        tk.rotation.z = -a;
      }
      const hPiv = group(fG, 0, 0, 0.024); box(hPiv, handDark, 0, 0.105, 0, 0.032, 0.22, 0.012);
      const mPiv = group(fG, 0, 0, 0.034); box(mPiv, handDark, 0, 0.145, 0, 0.022, 0.30, 0.010);
      const sPiv = group(fG, 0, 0, 0.043); box(sPiv, handRed,  0, 0.140, 0, 0.010, 0.32, 0.008);
      const cap = mesh(new T.CylinderGeometry(0.028, 0.028, 0.036, 12), brassMat, fG, false, false);
      cap.rotation.x = Math.PI / 2; cap.position.z = 0.038;
      handPivots.push({ hPiv, mPiv, sPiv });

      const glG = group(glassG, 0, 3.36, side * 0.208);
      if (side < 0) glG.rotation.y = Math.PI;
      mesh(new T.CircleGeometry(0.395, 24), side > 0 ? glassFrontMat : glassBackMat, glG, false, false);
    }

    colliders.push(
      { type: 'cylinder', tag: 'branch', a: [0, 3.36, 0.155], b: [0, 3.36, 0.215], radius: 0.42, radialSegs: 16 },
      { type: 'cylinder', tag: 'branch', a: [0, 3.36, -0.215], b: [0, 3.36, -0.155], radius: 0.42, radialSegs: 16 }
    );
    const { sprite: chimeGlow, mat: chimeGlowMat } = _slGlowSprite(0xffe090, 1.35);
    chimeGlow.position.set(0, 3.36, 0.24);
    housingG.add(chimeGlow);

    dialsG.userData.interactTag = 'fastForward';
    housingG.userData.interactTag = 'chime';

    let simSeconds = (17 * 3600) + (25 * 60); // 默认 17:25 夕阳放学时刻
    let fastTimer = 0, chimeTimer = 0, stutterTimer = 0, localT = 0;

    HKP.attachElectronicFX(root, {
      id: 'schoolClockTower',
      label: '校庭双面机械时钟塔',
      initialStatus: tier >= 3 ? '废土停摆：正面表蒙蛛网碎裂，机芯锈死卡滞' : '实时机械走时（一格一跳红秒针），支持拨快校时与整点报时',
      quickButtons: [
        { label: tier >= 3 ? '🔧 轻敲锈死机芯' : '⏰ 拨快校对时间', tag: 'fastForward' },
        { label: '🔔 触发整点报时', tag: 'chime' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'fastForward';
        if (tier >= 3) {
          stutterTimer = 1.1; chimeTimer = 0.7;
          api.statusText = '生锈齿轮发出沉闷咔哒声，指针轻微抖动后停住…';
          return;
        }
        if (tag === 'chime') {
          chimeTimer = 2.4;
          api.statusText = '铛——校庭整点报时钟声回荡在放学后的操场…';
        } else {
          fastTimer = 2.2;
          api.statusText = '快速拨动机械分针与时针校准时间…';
        }
      },
      onReset(api) {
        simSeconds = (17 * 3600) + (25 * 60);
        fastTimer = 0; chimeTimer = 0; stutterTimer = 0;
        api.statusText = '已复位至 17:25';
      },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (chimeTimer > 0) chimeTimer = Math.max(0, chimeTimer - cdt);
        if (stutterTimer > 0) stutterTimer = Math.max(0, stutterTimer - cdt);
        if (tier < 3) {
          if (fastTimer > 0) { fastTimer = Math.max(0, fastTimer - cdt); simSeconds += cdt * 1800; }
          else simSeconds += cdt;
        }
        const hrs = (simSeconds / 3600) % 12;
        const mins = (simSeconds / 60) % 60;
        const secs = Math.floor(simSeconds % 60);
        const jitter = stutterTimer > 0 ? Math.sin(localT * 38) * 0.08 * stutterTimer : 0;
        for (const p of handPivots) {
          p.hPiv.rotation.z = -(hrs / 12) * Math.PI * 2 + jitter * 0.3;
          p.mPiv.rotation.z = -(mins / 60) * Math.PI * 2 + jitter;
          p.sPiv.rotation.z = -(secs / 60) * Math.PI * 2 + jitter * 1.5;
        }
        chimeGlowMat.opacity = chimeTimer > 0 ? Math.sin((chimeTimer / 2.4) * Math.PI) * (tier >= 3 ? 0.25 : 0.65) : 0;
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Guard the six clock-hand pivots (and their tagged dial/housing groups); static
    // plinth, column, housing panels and dial faces batch into shared-material draws.
    {
      const _clkDyn = [dialsG, housingG];
      handPivots.forEach((p) => { _clkDyn.push(p.hPiv, p.mPiv, p.sPiv); });
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = _clkDyn;
    }
    return HKP.finalizeProp(root, {
      plinth: plinthG, column: columnG, housing: housingG, dials: dialsG, glass: glassG,
    }, 'scene_landmarks/schoolClockTower', seed, weathering);
  }

  // ==========================================================================
  // 4. 昭和地下铁改札闸机与售票机（stationGateAndTicket · v1.0 精修版：ticketGate / ticketMachine 双变体）
  // ==========================================================================
  function buildStationGateAndTicket(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'ticketGate';
    const tier = HKP.getWearTier(weathering);
    const rnd = _slRng(seed * 61 + tier * 127 + (variant === 'ticketMachine' ? 31 : 7));
    const root = HKP.createPropRoot(parent, opts, `prop_station_${variant}_t${tier}`);

    const steelMat = HKP.makeToonMat({ map: _slMetalTex(seed, tier, 0x9aa4a8), color: 0xffffff });
    const tealMat  = HKP.makeToonMat({ map: _slMetalTex(seed + 7, tier, 0x3b6c61), color: 0xffffff });
    const darkMat  = HKP.makeToonMat({ map: _slMetalTex(seed + 13, tier, 0x2d3438), color: 0xffffff });
    const flapMat  = HKP.makeToonMat({ color: tier >= 3 ? 0x823630 : 0xc8382e, transparent: true, opacity: 0.88 });
    const colliders = [];

    if (variant === 'ticketMachine') {
      const baseG      = group(root, 0, 0, 0, 'base');
      const chassisG   = group(root, 0, 0, 0, 'chassis');
      const screenG    = group(root, 0, 0, 0, 'screen');
      const controlsG  = group(root, 0, 0, 0, 'controls');
      const dispenserG = group(root, 0, 0, 0, 'dispenser');

      // 1) baseG
      box(baseG, darkMat, 0, 0.03, 0, 0.72, 0.06, 0.50, true);
      // 2) chassisG: 售票机主体 + 顶部运价表灯箱
      rounded(chassisG, steelMat, 0, 0.76, 0, 0.70, 1.40, 0.46, 0.025);
      box(chassisG, tealMat, 0, 1.38, 0.01, 0.72, 0.24, 0.48, true);
      const hdC = document.createElement('canvas'); hdC.width = 256; hdC.height = 72;
      const hdX = hdC.getContext('2d');
      hdX.fillStyle = tier >= 3 ? '#2e423d' : '#2d5c50'; hdX.fillRect(0, 0, 256, 72);
      hdX.fillStyle = tier >= 3 ? '#c2b898' : '#f4ecd0';
      hdX.font = 'bold 24px sans-serif'; hdX.textAlign = 'center';
      hdX.fillText('切 符 う り ば', 128, 34);
      hdX.font = 'bold 14px sans-serif';
      hdX.fillText('ひかり坂駅 · 180円 / 240円 / 320円', 128, 58);
      const hdTex = new T.CanvasTexture(hdC); hdTex.colorSpace = T.SRGBColorSpace;
      box(chassisG, HKP.makeToonMat({ map: hdTex, color: 0xffffff }), 0, 1.38, 0.252, 0.64, 0.18, 0.01);

      // 3) screenG: 复古 CRT 票价屏幕（T3 蛛网碎裂）
      box(screenG, darkMat, -0.04, 1.00, 0.228, 0.46, 0.34, 0.025);
      const scC = document.createElement('canvas'); scC.width = 192; scC.height = 144;
      const scX = scC.getContext('2d');
      let screenOn = tier <= 2;
      const scTex = new T.CanvasTexture(scC); scTex.colorSpace = T.SRGBColorSpace;
      function drawScreen(on) {
        scX.fillStyle = !on || tier >= 3 ? '#182220' : '#1b473e';
        scX.fillRect(0, 0, 192, 144);
        if (on && tier < 3) {
          scX.fillStyle = '#9ef2d2'; scX.font = 'bold 16px sans-serif'; scX.fillText('運賃をお選び下さい', 22, 34);
          for (let b = 0; b < 3; b++) {
            scX.fillStyle = '#2d7a68'; scX.fillRect(16 + b * 56, 56, 48, 36);
            scX.fillStyle = '#f2f8f4'; scX.font = 'bold 15px sans-serif'; scX.fillText(['180円', '240円', '320円'][b], 20 + b * 56, 80);
          }
          scX.fillStyle = '#f0d884'; scX.font = '12px sans-serif'; scX.fillText('10円 · 50円 · 100円 · 1000円', 16, 122);
        }
        if (tier >= 3) {
          HKP.drawShatteredGlass(scX, 192, 144, { seed: seed + 77, cx: 0.44, cy: 0.46, radiusScale: 0.56, spokes: 8, rings: 3 });
        }
        scTex.needsUpdate = true;
      }
      drawScreen(screenOn);
      box(screenG, new T.MeshBasicMaterial({ map: scTex }), -0.04, 1.00, 0.244, 0.41, 0.29, 0.008);

      // 4) controlsG: 投币口 + 纸币口 + 实体按钮排
      box(controlsG, darkMat, 0.25, 1.02, 0.236, 0.08, 0.14, 0.02);
      box(controlsG, toon(0xd4b054), 0.25, 1.05, 0.248, 0.022, 0.045, 0.008);
      for (let i = 0; i < 4; i++) {
        box(controlsG, i === 0 ? toon(0xc83a2e) : toon(0x528878), -0.18 + i * 0.11, 0.76, 0.238, 0.075, 0.042, 0.022);
      }

      // 5) dispenserG: 取票槽 + 动画弹出的纸质车票
      box(dispenserG, darkMat, 0, 0.54, 0.228, 0.46, 0.16, 0.03);
      const ticketMesh = box(dispenserG, toon(0xe6c89a), -0.06, 0.54, 0.22, 0.09, 0.006, 0.058);
      ticketMesh.visible = false;

      colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.65, 0], size: [0.72, 1.24, 0.48] });
      colliders.push({ type: 'box', tag: 'trunk', center: [0, 1.38, 0.01], size: [0.72, 0.24, 0.48] });
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0.03, 0], size: [0.72, 0.06, 0.50] });
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0.54, 0.23], size: [0.46, 0.16, 0.06] });
      colliders.push({ type: 'box', tag: 'branch', center: [-0.04, 1.00, 0.23], size: [0.46, 0.34, 0.04] });
      colliders.push(
        { type: 'box', tag: 'branch', center: [ 0.25, 1.02, 0.24], size: [0.09, 0.15, 0.04] },
        { type: 'box', tag: 'pickup', center: [0, 0, 0], size: [0.095, 0.016, 0.064], bindTo: ticketMesh }
      );
      root.userData.pickupables = [{ id: 'station_ticket', label: '光坂电车硬纸车票', mesh: ticketMesh, partKey: 'dispenser', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] }];
      dispenserG.userData.interactTag = 'buy'; screenG.userData.interactTag = 'power';

      let ticketTimer = 0;
      HKP.attachElectronicFX(root, {
        id: 'stationTicketMachine',
        label: '昭和切符自动售票机',
        initialStatus: tier >= 3 ? '屏幕碎裂断电，投币与出票机构彻底卡死' : '点击购买车票（动画吐票）或切换屏幕供电',
        quickButtons: [
          { label: tier >= 3 ? '🚫 出票口锈死' : '🎟️ 购买车票', tag: 'buy' },
          { label: '💡 切换屏幕供电', tag: 'power' },
        ],
        onTrigger(api, hitCtx) {
          const tag = (hitCtx && hitCtx.tag) || 'buy';
          if (tier >= 3) {
            api.statusText = '售票机屏幕碎裂断电，投币口与出票机构均已锈死';
            return;
          }
          if (tag === 'power') {
            screenOn = !screenOn; drawScreen(screenOn);
            api.statusText = screenOn ? '售票机 CRT 屏幕已点亮' : '售票机已断电待机';
            return;
          }
          if (!screenOn) { screenOn = true; drawScreen(true); }
          ticketTimer = 2.6; ticketMesh.visible = true;
          api.statusText = tier === 2 ? '咔哒卡顿两声后勉强吐出一张 180 円车票…' : '咔嚓！已打印并吐出一张「ひかり坂 180円」硬质车票';
        },
        onReset(api) { ticketTimer = 0; ticketMesh.visible = false; screenOn = tier <= 2; drawScreen(screenOn); api.statusText = '已复位'; },
        onUpdate(dt) {
          const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
          if (ticketTimer > 0) {
            ticketTimer = Math.max(0, ticketTimer - cdt);
            const p = 1 - ticketTimer / 2.6;
            const slide = p < 0.25 ? p / 0.25 : p > 0.85 ? (1 - p) / 0.15 : 1;
            ticketMesh.position.z = 0.21 + slide * 0.065;
            ticketMesh.visible = ticketTimer > 0.02;
          }
        },
      });

      HKP.bindColliders(root, colliders);
      // --- Wave-2 DC budget pass ----------------------------------------------------
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = [dispenserG, screenG, ticketMesh];
      return HKP.finalizeProp(root, {
        base: baseG, chassis: chassisG, screen: screenG, controls: controlsG, dispenser: dispenserG,
      }, 'scene_landmarks/stationGateAndTicket', seed, weathering);
    }

    // ===== 变体 A：ticketGate（双机位单通道昭和自动改札机） =====
    const baseG      = group(root, 0, 0, 0, 'base');
    const chassisG   = group(root, 0, 0, 0, 'chassis');
    const topPanelG  = group(root, 0, 0, 0, 'topPanel');
    const flapsG     = group(root, 0, 0, 0, 'flaps');
    const indicatorG = group(root, 0, 0, 0, 'indicator');

    box(baseG, darkMat, 0, 0.015, 0, 1.28, 0.03, 1.24, true);
    const readerC = document.createElement('canvas'); readerC.width = 128; readerC.height = 128;
    const rX = readerC.getContext('2d');
    rX.fillStyle = '#243034'; rX.fillRect(0, 0, 128, 128);
    rX.fillStyle = '#2e7d62'; rX.fillRect(14, 14, 100, 52);
    rX.fillStyle = '#f2f8f4'; rX.font = 'bold 20px sans-serif'; rX.textAlign = 'center'; rX.fillText('IC / 切符', 64, 48);
    rX.fillStyle = '#c8d2d6'; rX.fillRect(28, 86, 72, 16);
    const readerTex = new T.CanvasTexture(readerC); readerTex.colorSpace = T.SRGBColorSpace;
    const readerMat = HKP.makeToonMat({ map: readerTex, color: 0xffffff });

    const ledMats = [];
    // 宽通道无障碍自动改札机（双机箱内壁净宽 0.78m > 玩家胶囊直径 0.60m + 18cm 余量，开门即可丝滑通过）
    for (const side of [-1, 1]) {
      const gx = side * 0.50;
      rounded(chassisG, steelMat, gx, 0.48, 0, 0.22, 0.90, 1.20, 0.025);
      box(chassisG, tealMat, gx, 0.24, 0, 0.23, 0.16, 1.16);
      box(topPanelG, darkMat, gx, 0.94, 0, 0.20, 0.036, 1.12);
      const rPad = box(topPanelG, readerMat, gx, 0.96, 0.38, 0.14, 0.016, 0.18);
      rPad.rotation.x = 0.18;
      const lm = new T.MeshBasicMaterial({ color: tier >= 3 ? 0x52201c : tier === 2 ? 0xe0a238 : 0x3ae28c });
      box(indicatorG, lm, gx, 0.95, 0.54, 0.11, 0.04, 0.08);
      ledMats.push(lm);
      colliders.push({ type: 'box', tag: 'trunk', center: [gx, 0.48, 0], size: [0.22, 0.94, 1.20] });
      colliders.push({ type: 'box', tag: 'bough', center: [gx, 0.95, 0], size: [0.21, 0.05, 1.14] });
      colliders.push({ type: 'box', tag: 'branch', center: [gx, 0.96, 0.46], size: [0.15, 0.05, 0.28] });
    }

    // 双侧内壁凹槽闸门收纳口 + 金属转轴立柱 + 警示条纹半透亚克力红翼闸门
    const makeFlapTex = (isLeft) => {
      const fc = document.createElement('canvas'); fc.width = 256; fc.height = 256;
      const fx = fc.getContext('2d');
      const fg = fx.createLinearGradient(0, 0, 256, 256);
      fg.addColorStop(0, tier >= 3 ? '#9a433b' : '#dc4638');
      fg.addColorStop(1, tier >= 3 ? '#6d2d27' : '#a82820');
      fx.fillStyle = fg; fx.fillRect(0, 0, 256, 256);
      // 亚克力高光斜带
      fx.fillStyle = 'rgba(255,255,255,0.16)';
      fx.beginPath(); fx.moveTo(40, 0); fx.lineTo(100, 0); fx.lineTo(30, 256); fx.lineTo(-10, 256); fx.closePath(); fx.fill();
      // 前沿白色安全警示竖条与圆角亮边
      const stripeX = isLeft ? 216 : 22;
      fx.fillStyle = tier >= 3 ? 'rgba(224,218,202,0.72)' : 'rgba(255,252,246,0.92)';
      fx.fillRect(stripeX, 18, 18, 220);
      fx.strokeStyle = 'rgba(255,235,230,0.45)'; fx.lineWidth = 6;
      fx.strokeRect(3, 3, 250, 250);
      const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
      return HKP.makeToonMat({ map: ft, color: 0xffffff, transparent: true, opacity: 0.90 });
    };
    const flapTexL = makeFlapTex(true);
    const flapTexR = makeFlapTex(false);
    for (const side of [-1, 1]) {
      // 机箱内壁伸缩门垂直收纳窄槽（无外凸转轴，门扇沿 X 轴水平双节缩入机箱内腔）
      box(chassisG, darkMat,  side * 0.391, 0.46, 0, 0.024, 0.49, 0.064);
      box(chassisG, steelMat, side * 0.388, 0.46, -0.036, 0.014, 0.50, 0.012);
      box(chassisG, steelMat, side * 0.388, 0.46,  0.036, 0.014, 0.50, 0.012);
    }
    // 双节水平伸缩推拉红翼闸门（机箱宽 0.22m: |x|∈[0.39,0.61]，每侧两节嵌套伸缩，全开时完全藏入机箱且距外壁留 ≥19mm 余量，0 旋转穿模、0 外壁透出！）
    const leaf1L = group(flapsG, -0.290, 0.46, 0); // 外节滑套：闭合 [-0.385, -0.195]，全开 [-0.585, -0.395]
    box(leaf1L, darkMat,  -0.082, 0, 0, 0.026, 0.445, 0.032, true);
    box(leaf1L, flapTexL,  0.008, 0, 0, 0.168, 0.435, 0.028);
    const leaf2L = group(flapsG, -0.1055, 0.46, 0); // 内节伸缩翼：闭合 [-0.203, -0.008]，全开 [-0.591, -0.396]
    box(leaf2L, flapTexL,  0, 0, 0, 0.195, 0.405, 0.018);

    const leaf1R = group(flapsG,  0.290, 0.46, 0); // 外节滑套：闭合 [+0.195, +0.385]，全开 [+0.395, +0.585]
    box(leaf1R, darkMat,   0.082, 0, 0, 0.026, 0.445, 0.032, true);
    box(leaf1R, flapTexR, -0.008, 0, 0, 0.168, 0.435, 0.028);
    const leaf2R = group(flapsG,  0.1055, 0.46, 0); // 内节伸缩翼：闭合 [+0.008, +0.203]，全开 [+0.396, +0.591]
    box(leaf2R, flapTexR,  0, 0, 0, 0.195, 0.405, 0.018);

    if (tier >= 3) {
      // 断电锈死态：伸缩导轨卡死在半缩歪斜位置（绝不沿 Y 轴穿模旋转）
      leaf1L.position.x = -0.312; leaf2L.position.x = -0.148; leaf2L.rotation.z = -0.032;
      leaf1R.position.x =  0.306; leaf2R.position.x =  0.136; leaf2R.rotation.z =  0.024;
    }
    root.userData.__gateOpenRatio = 0;
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.015, 0], size: [1.28, 0.03, 1.24] });
    colliders.push({ id: 'gate_flap_L1', kind: 'door', type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.190, 0.445, 0.034], bindTo: leaf1L });
    colliders.push({ id: 'gate_flap_L2', kind: 'door', type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.195, 0.410, 0.022], bindTo: leaf2L });
    colliders.push({ id: 'gate_flap_R1', kind: 'door', type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.190, 0.445, 0.034], bindTo: leaf1R });
    colliders.push({ id: 'gate_flap_R2', kind: 'door', type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.195, 0.410, 0.022], bindTo: leaf2R });

    const { sprite: gateGlow, mat: gateGlowMat } = _slGlowSprite(0x42f098, 0.72);
    gateGlow.position.set(0, 0.98, 0.52);
    indicatorG.add(gateGlow);

    flapsG.userData.interactTag = 'pass'; topPanelG.userData.interactTag = 'pass'; indicatorG.userData.interactTag = 'mode';

    let openTimer = 0, gateOpen = false, blockedMode = false, localT = 0, openRatio = 0;
    HKP.attachElectronicFX(root, {
      id: 'stationTicketGate',
      label: '昭和自动检票闸机',
      initialStatus: tier >= 3 ? '断电锈死：红翼闸门歪斜卡死无法开启' : '点击刷票通行（红翼闸门开合 + 绿灯提示）',
      quickButtons: [
        { label: tier >= 3 ? '🚫 闸门断电卡死' : '🎫 刷票通行', tag: 'pass' },
        { label: '🚦 切换通行状态', tag: 'mode' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'pass';
        if (tier >= 3) {
          openTimer = 0.6;
          api.statusText = '改札机已断电，锈死闸门仅轻微颤动无法打开';
          return;
        }
        if (tag === 'mode') {
          blockedMode = !blockedMode;
          ledMats.forEach(m => m.color.setHex(blockedMode ? 0xe04438 : 0x3ae28c));
          api.statusText = blockedMode ? '通道已切换为「禁止通行（红灯）」' : '通道已恢复「可刷票通行（绿灯）」';
          return;
        }
        if (blockedMode) {
          api.statusText = '当前通道禁止通行，请先切换为通行状态';
          return;
        }
        openTimer = tier === 2 ? 3.6 : 4.8;
        gateOpen = true;
        api.statusText = tier === 2 ? '滴！残电闸门咔哒卡顿半开，请侧身快速通过…' : '滴！刷票成功，双侧红翼闸门自动打开放行…';
      },
      onReset(api) {
        openTimer = 0; gateOpen = false; blockedMode = false; openRatio = 0;
        root.userData.__gateOpenRatio = 0;
        ledMats.forEach(m => m.color.setHex(tier >= 3 ? 0x52201c : tier === 2 ? 0xe0a238 : 0x3ae28c));
        api.statusText = '已复位';
      },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (openTimer > 0) {
          openTimer = Math.max(0, openTimer - cdt);
          if (openTimer === 0) gateOpen = false;
        }
        if (tier >= 3) {
          const jx = openTimer > 0 ? Math.sin(localT * 42) * 0.007 : 0;
          leaf1L.position.x = -0.312 - jx * 0.5; leaf2L.position.x = -0.148 - jx;
          leaf1R.position.x =  0.306 + jx * 0.5; leaf2R.position.x =  0.136 + jx;
          root.userData.__gateOpenRatio = 0;
          gateGlowMat.opacity = 0;
        } else {
          const target = gateOpen ? (tier === 2 ? 0.88 : 1.0) : 0.0;
          const k = Math.min(1, cdt * 11);
          openRatio += (target - openRatio) * k;
          // 双节同步水平缩回机箱内腔：外节移 0.200m，内节移 0.388m（全开完全缩入 |x|∈[0.395,0.591]）
          leaf1L.position.x = -0.290  - openRatio * 0.200;
          leaf2L.position.x = -0.1055 - openRatio * 0.388;
          leaf1R.position.x =  0.290  + openRatio * 0.200;
          leaf2R.position.x =  0.1055 + openRatio * 0.388;
          root.userData.__gateOpenRatio = openRatio;
          gateGlowMat.opacity = gateOpen ? 0.55 : (blockedMode ? 0 : 0.18);
        }
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Four sliding flap leaves animate independently; chassis/panels/indicators batch.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [leaf1L, leaf2L, leaf1R, leaf2R, flapsG, topPanelG, indicatorG];
    return HKP.finalizeProp(root, {
      base: baseG, chassis: chassisG, topPanel: topPanelG, flaps: flapsG, indicator: indicatorG,
    }, 'scene_landmarks/stationGateAndTicket', seed, weathering);
  }

  // ==========================================================================
  // 5. 昭和纯喫茶玻璃甜品展示柜（cafeShowcase · v1.0 精修版：5 部件 / 焦糖布丁+草莓蛋糕+厚吐司 / 推拉后门）
  // ==========================================================================
  function buildTrainControlDesk(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'subwayCab';
    const tier = HKP.getWearTier(weathering);
    const rnd = _iwRng(seed * 59 + tier * 117);
    const root = HKP.createPropRoot(parent, opts, `prop_traindesk_${variant}_t${tier}`);

    const consoleG  = group(root, 0, 0, 0, 'console');
    const gaugesG   = group(root, 0, 0, 0, 'gauges');
    const throttleG = group(root, 0, 0, 0, 'throttle');
    const brakeG    = group(root, 0, 0, 0, 'brake');
    const stoolG    = group(root, 0, 0, 0, 'stool');

    const tealSteel = HKP.makeToonMat({ map: _iwMetalTex(seed, tier, 0x315652), color: 0xffffff });
    const darkSteel = HKP.makeToonMat({ map: _iwMetalTex(seed + 7, tier, 0x252c30), color: 0xffffff });
    const brassMat  = HKP.makeToonMat({ map: _iwMetalTex(seed + 13, tier, 0xc49c48), color: 0xffffff });
    const chromeMat = HKP.makeToonMat({ map: _iwMetalTex(seed + 19, tier, 0xb2bcc0), color: 0xffffff });
    const copperMat = toon(0xb46234);
    const colliders = [];

    // 1) consoleG: 阶梯式深青钢制操纵台 + 前部膝部凹槽与踏板 + 铝制车辆铭牌 + T3 弹开检修门露线束
    box(consoleG, darkSteel, 0, 0.035, -0.04, 0.98, 0.07, 0.48, true);
    rounded(consoleG, tealSteel, 0, 0.40, -0.04, 0.96, 0.66, 0.46, 0.018);
    // 前下方检修门（T0~T2 闭合带锁扣；T3 弹开露出真 5 壁内凹工业配电检修腔：DIN 导轨 + 断路器组 + 铜接线排 + 工业扎带线束！）
    if (tier >= 3) {
      const cabG = group(consoleG, 0, 0.34, 0.195, 'maintenanceCabinet');
      const cabBackMat = HKP.makeToonMat({ map: _iwMetalTex(seed + 41, tier, 0x2a3136), color: 0xffffff });
      const dinRailMat = HKP.makeToonMat({ map: _iwMetalTex(seed + 43, Math.max(0, tier - 1), 0x8e969a), color: 0xffffff });
      const breakerBodyMat = HKP.makeToonMat({ color: 0x343a40 });
      const bakeliteMat = HKP.makeToonMat({ color: 0x4e3528 });
      // 外框翻边 + 真 5 壁深凹金属箱腔（突出表面 10mm 外框 + 内部实体四壁与背板，彻底告别纯黑平贴片！）
      box(cabG, darkSteel,  0,     0.172, 0.008, 0.46, 0.018, 0.028, true); // 上边框
      box(cabG, darkSteel,  0,    -0.172, 0.008, 0.46, 0.018, 0.028, true); // 下边框
      box(cabG, darkSteel, -0.222, 0,     0.008, 0.018, 0.36, 0.028, true); // 左边框
      box(cabG, darkSteel,  0.222, 0,     0.008, 0.018, 0.36, 0.028, true); // 右边框
      box(cabG, cabBackMat, 0,     0,    -0.012, 0.43, 0.33,  0.012, false); // 深灰防锈钢背板
      // 上下两条镀锌 DIN 安装导轨 + 固定螺钉
      for (const ry of [0.075, -0.025]) {
        box(cabG, dinRailMat, 0, ry, -0.002, 0.38, 0.022, 0.010, false);
        for (const sx of [-0.175, 0.175]) {
          cylinder(cabG, chromeMat, [sx, ry, -0.005], [sx, ry, 0.006], 0.005, 6);
        }
      }
      // 上排：4 组工业空气开关模块（灰壳 + 铭牌条 + 拨动黑/红手柄 + 上下压线铜螺钉）
      for (let bi = 0; bi < 4; bi++) {
        const bx = -0.135 + bi * 0.072;
        box(cabG, breakerBodyMat, bx, 0.075, 0.012, 0.056, 0.074, 0.026, true);
        box(cabG, chromeMat, bx, 0.098, 0.026, 0.044, 0.012, 0.004, false);
        const tog = box(cabG, bi === 2 ? toon(0x9e342a) : darkSteel, bx, 0.068, 0.030, 0.030, 0.014, 0.016, false);
        tog.rotation.x = bi === 1 ? 0.45 : -0.35; // 跳闸/闭合错落态
        cylinder(cabG, brassMat, [bx - 0.012, 0.114, 0.010], [bx - 0.012, 0.114, 0.024], 0.004, 6);
        cylinder(cabG, brassMat, [bx + 0.012, 0.036, 0.010], [bx + 0.012, 0.036, 0.024], 0.004, 6);
      }
      // 右上：圆柱形昭和金属延时继电器罐
      cylinder(cabG, dinRailMat, [0.145, 0.075, -0.004], [0.145, 0.075, 0.034], 0.028, 12);
      cylinder(cabG, brassMat,   [0.145, 0.075,  0.034], [0.145, 0.075, 0.040], 0.012, 10);
      // 中排：电木绝缘接线端子排（8 颗黄铜接线柱 + 分隔挡片）
      box(cabG, bakeliteMat, -0.02, -0.025, 0.008, 0.30, 0.036, 0.018, true);
      for (let ti = 0; ti < 8; ti++) {
        const tx = -0.148 + ti * 0.036;
        cylinder(cabG, brassMat, [tx, -0.025, 0.014], [tx, -0.025, 0.024], 0.0055, 6);
        if (ti < 7) box(cabG, darkSteel, tx + 0.018, -0.025, 0.016, 0.003, 0.034, 0.012, false);
      }
      // 底部深灰穿线槽 + 橡皮过线护圈
      box(cabG, darkSteel, 0, -0.115, 0.006, 0.38, 0.028, 0.022, true);
      for (const gx of [-0.11, 0.02, 0.13]) {
        cylinder(cabG, toon(0x181b1d), [gx, -0.115, 0.016], [gx, -0.115, 0.022], 0.012, 10);
      }
      // 工业低饱和多股线束（暗炭黑/铁锈红/旧黄褐/暗蓝灰）从断路器规整走线至端子排与底槽，带黑色尼龙扎带箍与垂落断线铜芯
      const wirePalette = [0x2a2e32, 0x7c342b, 0x8f7236, 0x354d5c, 0x3b443c];
      for (let wi = 0; wi < 5; wi++) {
        const sx = -0.135 + (wi % 4) * 0.072;
        const tx = -0.148 + wi * 0.056;
        curve(cabG, toon(wirePalette[wi]), [
          [sx, 0.036, 0.018],
          [sx * 0.6 + tx * 0.4, 0.005, 0.028 + (wi % 2) * 0.006],
          [tx, -0.025, 0.020],
          [tx, -0.082, 0.024],
          [tx * 0.85, -0.115, 0.018],
        ], 0.0038, 12, 6);
      }
      // 1 根 T3 折断微垂的铜芯线（从右侧继电器垂下，端头露暗铜芯）
      curve(cabG, toon(0x7c342b), [[0.145, 0.048, 0.018], [0.165, -0.035, 0.042], [0.140, -0.105, 0.052]], 0.0042, 10, 6);
      cylinder(cabG, copperMat, [0.140, -0.105, 0.052], [0.135, -0.118, 0.054], 0.0022, 6);

      // 弹开歪斜的钢制检修门（带门框加强筋、合页与内侧昭和日文电路铭牌）
      const openDoorG = group(consoleG, -0.222, 0.34, 0.205, 'openDoorPivot');
      openDoorG.rotation.set(0.06, -1.16, -0.08);
      box(openDoorG, tealSteel, 0.22, 0, 0, 0.44, 0.34, 0.014, true);
      // 门内侧加强边框 + 电路铭牌贴图
      const schC = document.createElement('canvas'); schC.width = 160; schC.height = 110;
      const schX = schC.getContext('2d');
      schX.fillStyle = '#c8c2b0'; schX.fillRect(0, 0, 160, 110);
      schX.strokeStyle = '#343a3e'; schX.lineWidth = 3; schX.strokeRect(5, 5, 150, 100);
      schX.fillStyle = '#2a3034'; schX.font = 'bold 13px sans-serif'; schX.fillText('主制御電気回路図', 18, 24);
      schX.lineWidth = 2;
      for (let ly = 38; ly <= 88; ly += 16) {
        schX.beginPath(); schX.moveTo(16, ly); schX.lineTo(144, ly); schX.stroke();
        schX.strokeRect(42 + (ly % 3) * 18, ly - 5, 22, 10);
      }
      const schTex = new T.CanvasTexture(schC);
      const schPlaque = new T.Mesh(new T.PlaneGeometry(0.24, 0.16), HKP.makeToonMat({ map: schTex }));
      schPlaque.position.set(0.22, 0.01, -0.0085);
      schPlaque.rotation.y = Math.PI;
      openDoorG.add(schPlaque);
      var _tdOpenDoor = openDoorG;
    } else {
      box(consoleG, tealSteel, 0, 0.34, 0.195, 0.44, 0.34, 0.014, true);
      box(consoleG, chromeMat, 0.17, 0.34, 0.205, 0.022, 0.065, 0.012);
    }
    // 脚踏防滑橡胶垫 + 驾驶室脚踏死人开关踏板
    box(consoleG, darkSteel, 0, 0.012, 0.26, 0.44, 0.024, 0.16, true);
    const pedal = box(consoleG, chromeMat, -0.10, 0.045, 0.26, 0.10, 0.018, 0.12, true);
    pedal.rotation.x = 0.28;

    // 梯形倾斜仪表罩（面板朝向驾驶员上方）+ 内嵌深色防反光仪表底板
    const hoodSh = new T.Shape();
    hoodSh.moveTo(-0.26, 0.72); hoodSh.lineTo(0.04, 0.72);
    hoodSh.lineTo(-0.08, 0.98); hoodSh.lineTo(-0.26, 0.98); hoodSh.closePath();
    const hoodGeo = new T.ExtrudeGeometry(hoodSh, { depth: 0.94, bevelEnabled: false });
    hoodGeo.rotateY(-Math.PI / 2); hoodGeo.translate(0.47, 0, 0);
    const hoodM = mesh(hoodGeo, tealSteel, consoleG, true, true);
    outline(hoodM, lineInk, 34);
    const panelTilt = -Math.atan2(0.12, 0.26);
    const facePlate = box(consoleG, darkSteel, 0, 0.85, -0.018, 0.86, 0.24, 0.016);
    facePlate.rotation.x = panelTilt;
    // 下层水平操作台面板 + 铝制车辆铭牌
    box(consoleG, darkSteel, 0, 0.735, 0.14, 0.92, 0.036, 0.24, true);
    const npC = document.createElement('canvas'); npC.width = 160; npC.height = 48;
    const npX = npC.getContext('2d');
    npX.fillStyle = '#22282c'; npX.fillRect(0, 0, 160, 48);
    npX.strokeStyle = '#c8d0d4'; npX.lineWidth = 3; npX.strokeRect(4, 4, 152, 40);
    npX.fillStyle = '#e6ecee'; npX.font = 'bold 14px serif'; npX.textAlign = 'center';
    npX.fillText('昭和47年 光坂車両', 80, 29);
    const npTex = new T.CanvasTexture(npC); npTex.colorSpace = T.SRGBColorSpace;
    box(consoleG, HKP.makeToonMat({ map: npTex, color: 0xffffff }), 0, 0.755, 0.235, 0.16, 0.008, 0.044);

    // 2) gaugesG: 正向高清 CircleGeometry 双圆表盘（速度計 / 双针圧力計）+ 镀铬带铭牌指示灯
    const makeDialMat = (title, unit, ticks) => {
      const dc = document.createElement('canvas'); dc.width = 256; dc.height = 256;
      const dx = dc.getContext('2d');
      dx.fillStyle = tier >= 3 ? '#c6bea6' : '#f4edd8';
      dx.beginPath(); dx.arc(128, 128, 124, 0, Math.PI * 2); dx.fill();
      dx.strokeStyle = '#24292d'; dx.lineWidth = 4;
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
        const inner = i % 2 === 0 ? 82 : 94;
        dx.beginPath();
        dx.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
        dx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
        dx.stroke();
      }
      dx.fillStyle = '#22272b'; dx.font = 'bold 16px monospace'; dx.textAlign = 'center'; dx.textBaseline = 'middle';
      ticks.forEach((lbl, idx) => {
        const a = Math.PI * 0.78 + (idx / (ticks.length - 1)) * Math.PI * 1.44;
        dx.fillText(lbl, 128 + Math.cos(a) * 64, 128 + Math.sin(a) * 64);
      });
      dx.font = 'bold 20px sans-serif'; dx.fillText(title, 128, 96);
      dx.font = 'bold 16px monospace'; dx.fillText(unit, 128, 174);
      const dt = new T.CanvasTexture(dc); dt.colorSpace = T.SRGBColorSpace;
      return HKP.makeToonMat({ map: dt, color: 0xffffff });
    };
    const makeGaugeGlass = (shattered) => {
      const gc = document.createElement('canvas'); gc.width = 256; gc.height = 256;
      const gx = gc.getContext('2d');
      gx.clearRect(0, 0, 256, 256);
      gx.save(); gx.beginPath(); gx.arc(128, 128, 122, 0, Math.PI * 2); gx.clip();
      gx.fillStyle = 'rgba(225,244,252,0.14)'; gx.fillRect(0, 0, 256, 256);
      gx.fillStyle = 'rgba(255,255,255,0.22)';
      gx.beginPath(); gx.moveTo(46, 0); gx.lineTo(90, 0); gx.lineTo(18, 256); gx.lineTo(-10, 256); gx.closePath(); gx.fill();
      if (shattered) {
        HKP.drawShatteredGlass(gx, 256, 256, { seed: seed + 83, cx: 0.40, cy: 0.44, radiusScale: 0.54, spokes: 9, rings: 3 });
      }
      gx.restore();
      const gt = new T.CanvasTexture(gc); gt.colorSpace = T.SRGBColorSpace;
      return new T.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, side: T.DoubleSide });
    };
    const gaugeGlass = makeGaugeGlass(tier >= 3);
    const dialPivots = [];
    const dialSpecs = [
      { x: -0.21, title: '速度計', unit: 'km/h', ticks: ['0', '20', '40', '60', '80', '100'], dual: false },
      { x:  0.07, title: '圧力計', unit: 'kPa',  ticks: ['0', '200', '400', '600', '800'],      dual: true },
    ];
    for (const sp of dialSpecs) {
      const dg = group(gaugesG, sp.x, 0.855, -0.008);
      dg.rotation.x = panelTilt;
      // 直接使用正向 CircleGeometry 贴图，100% 正立无 90° 偏转！
      mesh(new T.CircleGeometry(0.088, 28), makeDialMat(sp.title, sp.unit, sp.ticks), dg, false, true).position.z = 0.008;
      mesh(new T.TorusGeometry(0.090, 0.011, 10, 28), brassMat, dg, true, false).position.z = 0.009;
      if (sp.dual) {
        const subPiv = group(dg, 0, 0, 0.012);
        box(subPiv, toon(0x22262a), 0, 0.028, 0, 0.006, 0.060, 0.004);
        subPiv.rotation.z = 0.6;
      }
      const nPiv = group(dg, 0, 0, 0.015);
      box(nPiv, toon(0xc83228), 0, 0.032, 0, 0.007, 0.068, 0.004);
      mesh(new T.SphereGeometry(0.011, 8, 6), brassMat, dg, false, false).position.z = 0.017;
      mesh(new T.CircleGeometry(0.088, 24), gaugeGlass, dg, false, false).position.z = 0.022;
      dialPivots.push(nPiv);
    }
    // 镀铬外圈指示灯 + 拨动开关组（带日文标签条）
    const lampColors = [0x3ce088, 0xeab63e, 0xdc3e32];
    const pilotMats = [];
    for (let i = 0; i < 3; i++) {
      const f = 0.24 + i * 0.26;
      const py = 0.98 - f * 0.26, pz = -0.08 + f * 0.12 + 0.010;
      const lg = group(gaugesG, 0.30, py, pz); lg.rotation.x = panelTilt;
      mesh(new T.TorusGeometry(0.017, 0.0045, 8, 16), chromeMat, lg, true, false);
      const pm = new T.MeshBasicMaterial({ color: tier >= 3 ? 0x3a3834 : (i === 0 ? lampColors[0] : 0x3a3834) });
      mesh(new T.SphereGeometry(0.014, 10, 8), pm, lg, false, false).position.z = 0.004;
      pilotMats.push(pm);
    }
    // 3 枚镀铬拨动开关 + 铜钥匙孔
    for (let i = 0; i < 3; i++) {
      const swx = -0.10 + i * 0.055;
      cylinder(gaugesG, chromeMat, [swx, 0.752, 0.12], [swx, 0.764, 0.12], 0.009, 8);
      cylinder(gaugesG, chromeMat, [swx, 0.764, 0.12], [swx, 0.790, 0.11], 0.004, 6);
    }

    // 3) throttleG: 真实昭和主控器（铸铁底座 + 弧形黄铜 5 档开槽扇形板 + 穿过槽口的电木 T 字手柄）
    box(throttleG, darkSteel, -0.32, 0.77, 0.14, 0.11, 0.045, 0.19, true);
    const quadGeo = new T.CylinderGeometry(0.072, 0.072, 0.036, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
    quadGeo.rotateZ(Math.PI / 2);
    const quadM = mesh(quadGeo, brassMat, throttleG, true, true);
    quadM.position.set(-0.32, 0.79, 0.16);
    const thPiv = group(throttleG, -0.32, 0.79, 0.16);
    thPiv.rotation.x = -0.10;
    cylinder(thPiv, chromeMat, [0, 0, 0], [0, 0.165, 0], 0.011, 8);
    cylinder(thPiv, toon(0x282220), [-0.052, 0.170, 0], [0.052, 0.170, 0], 0.016, 10);
    cylinder(thPiv, toon(0xc83228), [0, 0.184, 0], [0, 0.194, 0], 0.010, 8); // 手柄顶死人安全按钮

    // 4) brakeG: 铸铜制动阀 + 阶梯档位盘 + 垂直铜气管 + 弯曲制动柄 + 红色紧急制动蘑菇头（前移避开仪表板并向前+Z拉动，零穿模）
    cylinder(brakeG, brassMat, [0.32, 0.75, 0.165], [0.32, 0.81, 0.165], 0.044, 14);
    cylinder(brakeG, darkSteel, [0.32, 0.81, 0.165], [0.32, 0.822, 0.165], 0.038, 14);
    cylinder(brakeG, copperMat, [0.36, 0.62, 0.165], [0.36, 0.76, 0.165], 0.012, 8); // 竖向铜气压管
    const brkPiv = group(brakeG, 0.32, 0.82, 0.165);
    brkPiv.rotation.y = -0.22;
    cylinder(brkPiv, brassMat, [0, 0, 0], [0.115, 0.028, 0], 0.010, 8);
    ellipsoid(brkPiv, toon(0x262220), 0.125, 0.034, 0, 0.022, 0.026, 0.022);
    // 红色紧急制动蘑菇头（带黄黑警示护圈）
    cylinder(brakeG, toon(0xdcb432), [0.10, 0.75, 0.16], [0.10, 0.77, 0.16], 0.036, 14);
    const eBtn = mesh(new T.CylinderGeometry(0.026, 0.020, 0.026, 14), toon(0xd43228), brakeG, true, false);
    eBtn.position.set(0.10, 0.786, 0.16);

    // 5) stoolG: 四腿严密落地的昭和钢管司机圆凳
    const stG = group(stoolG, 0.02, 0, 0.58);
    if (tier >= 3) { stG.rotation.y = 0.44; stG.position.x = 0.10; }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      cylinder(stG, chromeMat, [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [Math.cos(a) * 0.12, 0.48, Math.sin(a) * 0.12], 0.014, 8);
    }
    const footRing = mesh(new T.TorusGeometry(0.165, 0.010, 8, 18), chromeMat, stG, true, false);
    footRing.rotation.x = Math.PI / 2; footRing.position.y = 0.18;
    const cushion = mesh(new T.CylinderGeometry(0.175, 0.175, 0.068, 18), toon(tier >= 3 ? 0x3b4d42 : 0x2c664e), stG, true, true);
    cushion.position.y = 0.51; if (tier >= 3) cushion.rotation.z = 0.08; outline(cushion, lineInk, 34);

    // 完整贴面碰撞体（下柜体/上梯形斜面仪表罩贴面分段/台面 + 司机圆凳精确绑定 stG/cushion + T3 弹开检修门绑定 _tdOpenDoor）
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.36, -0.04], size: [0.98, 0.72, 0.48] });
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.85, -0.17], size: [0.94, 0.26, 0.18] });
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0, 0], size: [0.94, 0.28, 0.048], bindTo: facePlate });
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.735, 0.14], size: [0.92, 0.044, 0.24] });
    colliders.push({ type: 'cylinder', tag: 'bough', a: [0, -0.035, 0], b: [0, 0.035, 0], radius: 0.178, radialSegs: 16, bindTo: cushion });
    colliders.push({ type: 'cylinder', tag: 'bough', a: [0, 0.17, 0], b: [0, 0.19, 0], radius: 0.172, radialSegs: 14, bindTo: stG });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      colliders.push({ type: 'cylinder', tag: 'bough', a: [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], b: [Math.cos(a) * 0.12, 0.48, Math.sin(a) * 0.12], radius: 0.016, radialSegs: 6, bindTo: stG });
    }
    colliders.push({ type: 'box', tag: 'bough', center: [0, 0.028, 0.26], size: [0.44, 0.056, 0.16] });
    if (tier >= 3 && typeof _tdOpenDoor !== 'undefined' && _tdOpenDoor) {
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0, 0], size: [0.44, 0.34, 0.024], bindTo: _tdOpenDoor });
    }
    colliders.push(
      { type: 'cylinder', tag: 'branch', a: [0, 0, 0], b: [0, 0.185, 0], radius: 0.024, radialSegs: 8, bindTo: thPiv },
      { type: 'cylinder', tag: 'branch', a: [-0.055, 0.17, 0], b: [0.055, 0.17, 0], radius: 0.018, radialSegs: 8, bindTo: thPiv },
      { type: 'cylinder', tag: 'branch', a: [0, 0, 0], b: [0.13, 0.032, 0], radius: 0.022, radialSegs: 8, bindTo: brkPiv },
      { type: 'cylinder', tag: 'branch', a: [0.10, 0.76, 0.16], b: [0.10, 0.79, 0.16], radius: 0.026, radialSegs: 12 }
    );
    throttleG.userData.interactTag = 'throttle'; brakeG.userData.interactTag = 'ebrake'; gaugesG.userData.interactTag = 'throttle';

    let notch = 0, speed = 0, pressure = 0.35, ebrakeTimer = 0;
    HKP.attachElectronicFX(root, {
      id: 'trainControlDesk',
      label: '昭和地下铁驾驶操纵台',
      initialStatus: tier >= 3 ? '废土锈死：双表玻璃发丝级碎裂、检修门弹开露线束、拉杆卡死' : '支持推进 5 档黄铜主控手柄提速与拍下紧急制动',
      quickButtons: [
        { label: tier >= 3 ? '🚫 拉杆锈死卡滞' : '🚂 推进牵引手柄', tag: 'throttle' },
        { label: '🛑 紧急制动按钮', tag: 'ebrake' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'throttle';
        if (tier >= 3) { ebrakeTimer = 0.6; api.statusText = '操纵台已彻底断电锈死，拉杆仅发出轻微咔哒声…'; return; }
        if (tag === 'ebrake') {
          notch = 0; ebrakeTimer = 1.6;
          pilotMats[0].color.setHex(0x3a3834); pilotMats[2].color.setHex(0xdc3e32);
          api.statusText = '嗤——！拍下紧急制动蘑菇头，气压表飙升、列车紧急制动！';
        } else {
          notch = (notch + 1) % 5;
          pilotMats[0].color.setHex(0x3ce088); pilotMats[2].color.setHex(0x3a3834);
          api.statusText = notch === 0 ? '主控手柄退回空挡（N），列车滑行减速…' : `推进至 P${notch} 牵引档位，速度表指针平稳攀升…`;
        }
      },
      onReset(api) { notch = 0; speed = 0; ebrakeTimer = 0; api.statusText = '已复位至空挡'; },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        if (ebrakeTimer > 0) ebrakeTimer = Math.max(0, ebrakeTimer - cdt);
        const targetSpd = tier >= 3 ? 0 : (notch / 4) * 0.82;
        speed += (targetSpd - speed) * Math.min(1, cdt * (ebrakeTimer > 0 ? 5.5 : 2.2));
        const targetPres = tier >= 3 ? 0 : (ebrakeTimer > 0 ? 0.92 : 0.32 + notch * 0.08);
        pressure += (targetPres - pressure) * Math.min(1, cdt * 5.0);
        const targetTh = -0.10 + (notch / 4) * 0.68;
        thPiv.rotation.x += (targetTh - thPiv.rotation.x) * Math.min(1, cdt * 8);
        const targetBrk = ebrakeTimer > 0 ? -0.95 : -0.22;
        brkPiv.rotation.y += (targetBrk - brkPiv.rotation.y) * Math.min(1, cdt * 9);
        eBtn.position.y = ebrakeTimer > 0 ? 0.774 : 0.786;
        dialPivots[0].rotation.z = 2.2 - speed * 4.4;
        dialPivots[1].rotation.z = 2.2 - pressure * 4.4;
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Closure-animated nodes: throttle/brake pivots, emergency button, dial needles.
    // Static console/stool/panel geometry batches under the tagged groups.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [thPiv, brkPiv, eBtn, _tdOpenDoor].concat(dialPivots);
    return HKP.finalizeProp(root, {
      console: consoleG, gauges: gaugesG, throttle: throttleG, brake: brakeG, stool: stoolG,
    }, 'station_campus/trainControlDesk', seed, weathering);
  }

  // =========================================================================
  // 6) buildCampusStationery — 昭和教职员室与教室便携文具餐具组 (5 款 · hkPortable)
  // =========================================================================
  function buildCampusStationery(parent, opts = {}) {
    const seed = opts.seed ?? 701;
    const weathering = opts.weathering ?? 0.45;
    const variant = opts.variant || 'teacupSaucer';
    const tier = HKP.getWearTier(weathering);
    const labelMap = {
      teacupSaucer: '陶瓷茶杯与茶托',
      penCup: '铁质笔筒与文具',
      deskCalendar: '昭和复古台历',
      lessonLedger: '教案册与钢笔',
      schoolTextbook: '昭和小学课本',
    };
    const root = HKP.createPropRoot(parent, opts, opts.name || labelMap[variant] || `prop_stationery_${variant}`);
    root.userData.hkPortable = true;
    root.userData.muStatic = 0.46;
    root.userData.muKinetic = 0.30;
    root.userData.noMerge = true;

    const bodyG = group(root, 0, 0, 0, 'body');
    const detailG = group(root, 0, 0, 0, 'detail');
    const colliders = [];

    const paperMat = toon(tier >= 2 ? 0xe4dcc4 : 0xf2ecda, { paint: 'rough', noSnow: true });
    const creamMat = toon(tier >= 2 ? 0xe0d8c2 : 0xf4eee0, { paint: 'rough', noSnow: true });
    const woodDark = HKP.makeToonMat({ map: _slWoodTex(seed + 3, tier, 0x563d28, false), color: 0xffffff });
    const woodLite = HKP.makeToonMat({ map: _slWoodTex(seed + 7, tier, 0x9c7a4c, false), color: 0xffffff });
    const ironDark = HKP.makeToonMat({ map: _slMetalTex(seed + 11, tier, 0x2f3438), color: 0xffffff });
    const brassMat = toon(0xb89642, { paint: 'rough', noSnow: true });
    const bookColors = [0x3b6382, 0xb85d3b, 0x4b7454, 0x8a6b48, 0xc8a45c];

    if (variant === 'teacupSaucer') {
      const saucerPts = [
        new T.Vector2(0.0, 0.0), new T.Vector2(0.044, 0.0), new T.Vector2(0.056, 0.005),
        new T.Vector2(0.074, 0.015), new T.Vector2(0.072, 0.018), new T.Vector2(0.050, 0.009),
        new T.Vector2(0.036, 0.007), new T.Vector2(0.0, 0.007),
      ];
      const saucerM = mesh(new T.LatheGeometry(saucerPts, 18), creamMat, bodyG, true, true);
      outline(saucerM, lineInk, 34);
      const cupMat = toon(tier >= 2 ? 0x527d6e : 0x5d8d7c, { side: T.DoubleSide, noSnow: true });
      const cupPts = [
        new T.Vector2(0.0, 0.008), new T.Vector2(0.032, 0.008), new T.Vector2(0.038, 0.028),
        new T.Vector2(0.043, 0.078), new T.Vector2(0.044, 0.082), new T.Vector2(0.039, 0.082),
        new T.Vector2(0.036, 0.030), new T.Vector2(0.028, 0.013), new T.Vector2(0.0, 0.013),
      ];
      const cupM = mesh(new T.LatheGeometry(cupPts, 18), cupMat, bodyG, true, true);
      outline(cupM, lineInk, 34);
      const teaM = mesh(new T.CylinderGeometry(0.037, 0.037, 0.004, 14), toon(0x7c5b2e, { noSnow: true }), detailG, false, false);
      teaM.position.y = 0.068;
      const handleM = torus(detailG, cupMat, 0.046, 0.048, 0, 0.020, 0.0055, 10);
      outline(handleM, lineInk, 36);
      colliders.push(
        HKP.colliderCylinder('saucer', [0, 0.0, 0], [0, 0.018, 0], 0.074),
        HKP.colliderCylinder('cup', [0, 0.014, 0], [0, 0.084, 0], 0.044)
      );
    } else if (variant === 'penCup') {
      const cupBody = mesh(new T.CylinderGeometry(0.042, 0.038, 0.105, 14, 1, true), ironDark, bodyG, true, true);
      cupBody.position.y = 0.053;
      outline(cupBody, lineInk, 34);
      const cupBase = mesh(new T.CylinderGeometry(0.038, 0.039, 0.008, 14), ironDark, bodyG, true, true);
      cupBase.position.y = 0.004;
      const rim = torus(bodyG, ironDark, 0, 0.105, 0, 0.042, 0.0035, 14);
      rim.rotation.x = Math.PI / 2;
      cylinder(detailG, toon(0xdcb448, { noSnow: true }), [-0.010, 0.020, 0.002], [-0.024, 0.162, 0.010], 0.0048, 6);
      const tipY = mesh(new T.ConeGeometry(0.0048, 0.018, 6), woodLite, detailG, false, false);
      tipY.position.set(-0.025, 0.171, 0.011); tipY.rotation.z = 0.10;
      cylinder(detailG, toon(0xb84238, { noSnow: true }), [0.011, 0.020, -0.008], [0.026, 0.155, -0.018], 0.0048, 6);
      const tipR = mesh(new T.ConeGeometry(0.0048, 0.016, 6), woodLite, detailG, false, false);
      tipR.position.set(0.027, 0.163, -0.019); tipR.rotation.z = -0.11;
      const ruler = box(detailG, woodLite, 0.005, 0.095, 0.012, 0.024, 0.165, 0.0045, true);
      ruler.rotation.z = 0.15;
      outline(ruler, lineInk, 38);
      colliders.push(HKP.colliderCylinder('pencup', [0, 0, 0], [0, 0.165, 0], 0.044));
    } else if (variant === 'deskCalendar') {
      const baseM = box(bodyG, woodDark, 0, 0.010, 0, 0.136, 0.020, 0.082, true);
      outline(baseM, lineInk, 34);
      const calTex = imageTexture(128, 128, (g, w, h) => {
        g.fillStyle = '#f2ead6'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#a83c32'; g.fillRect(0, 0, w, 28);
        g.fillStyle = '#fff9eb'; g.font = 'bold 16px serif'; g.fillText('五月', 44, 20);
        g.fillStyle = '#2d2824'; g.font = 'bold 46px serif'; g.fillText('15', 38, 86);
        g.fillStyle = '#7c7060'; g.font = '12px sans-serif'; g.fillText('日 月 火 水 木 金 土', 10, 114);
      });
      const pageMat = HKP.makeToonMat({ map: calTex, color: 0xffffff });
      const pageM = box(detailG, pageMat, 0, 0.068, -0.006, 0.118, 0.108, 0.012, true);
      pageM.rotation.x = -0.24;
      outline(pageM, lineInk, 34);
      for (const rx of [-0.036, 0.036]) {
        const ring = torus(detailG, brassMat, rx, 0.118, -0.018, 0.009, 0.0025, 10);
        ring.rotation.y = Math.PI / 2;
      }
      colliders.push({ id: 'calendar', shape: 'obb', kind: 'solid', center: [0, 0.062, 0], size: [0.138, 0.124, 0.086] });
    } else if (variant === 'lessonLedger') {
      const covA = toon(bookColors[0], { paint: 'rough', noSnow: true });
      const covB = toon(bookColors[3], { paint: 'rough', noSnow: true });
      const b1 = box(bodyG, covA, 0, 0.012, 0, 0.30, 0.024, 0.22, true); outline(b1, lineInk, 36);
      box(bodyG, paperMat, 0.005, 0.012, 0, 0.29, 0.016, 0.210, false);
      const topG = group(detailG, 0.018, 0.024, -0.008);
      topG.rotation.y = -0.18;
      const b2 = box(topG, covB, 0, 0.010, 0, 0.26, 0.019, 0.19, true); outline(b2, lineInk, 36);
      box(topG, paperMat, 0.004, 0.010, 0, 0.25, 0.012, 0.182, false);
      box(topG, creamMat, 0.01, 0.0205, -0.02, 0.10, 0.002, 0.042, false);
      cylinder(detailG, ironDark, [-0.10, 0.049, 0.048], [0.065, 0.049, 0.078], 0.0052, 8);
      cylinder(detailG, brassMat, [-0.03, 0.053, 0.061], [0.02, 0.053, 0.070], 0.002, 6);
      colliders.push({ id: 'ledger', shape: 'obb', kind: 'solid', center: [0, 0.026, 0], size: [0.30, 0.052, 0.22] });
    } else {
      const style = opts.bookStyle ?? (seed % 4);
      const colIdx = opts.colorIndex ?? (seed % bookColors.length);
      const cm = toon(bookColors[colIdx % bookColors.length], { paint: 'rough', noSnow: true });
      const cm2 = toon(bookColors[(colIdx + 2) % bookColors.length], { paint: 'rough', noSnow: true });
      if (style === 0) {
        const bot = box(bodyG, cm, 0, 0.004, 0, 0.21, 0.006, 0.155, true); outline(bot, lineInk, 36);
        box(bodyG, paperMat, 0.004, 0.017, 0, 0.198, 0.022, 0.146, false);
        const top = box(bodyG, cm, 0, 0.030, 0, 0.21, 0.006, 0.155, true); outline(top, lineInk, 36);
        box(bodyG, cm, -0.102, 0.017, 0, 0.010, 0.032, 0.155, false);
        box(detailG, creamMat, 0.015, 0.034, -0.02, 0.11, 0.003, 0.045, false);
        colliders.push({ id: 'book', shape: 'obb', kind: 'solid', center: [0, 0.018, 0], size: [0.21, 0.036, 0.155] });
      } else if (style === 1) {
        const cov = box(bodyG, cm, 0, 0.004, 0, 0.30, 0.007, 0.195, true); outline(cov, lineInk, 36);
        const pL = box(detailG, paperMat, -0.070, 0.015, 0, 0.135, 0.012, 0.184, false); pL.rotation.z = -0.08;
        const pR = box(detailG, paperMat,  0.070, 0.015, 0, 0.135, 0.012, 0.184, false); pR.rotation.z =  0.08;
        box(detailG, woodDark, 0, 0.012, 0, 0.008, 0.010, 0.186, false);
        colliders.push({ id: 'open_book', shape: 'obb', kind: 'solid', center: [0, 0.014, 0], size: [0.30, 0.028, 0.195] });
      } else if (style === 2) {
        const b1 = box(bodyG, cm, 0, 0.011, 0, 0.20, 0.020, 0.15, true); outline(b1, lineInk, 36);
        box(bodyG, paperMat, 0.004, 0.011, 0, 0.192, 0.014, 0.144, false);
        const topB = group(detailG, 0.01, 0.022, -0.005); topB.rotation.y = 0.26;
        const b2 = box(topB, cm2, 0, 0.009, 0, 0.18, 0.016, 0.135, true); outline(b2, lineInk, 36);
        box(topB, creamMat, 0, 0.018, 0, 0.08, 0.003, 0.036, false);
        colliders.push({ id: 'book_stack', shape: 'obb', kind: 'solid', center: [0, 0.021, 0], size: [0.22, 0.042, 0.17] });
      } else {
        const nb = box(bodyG, cm, 0, 0.008, 0, 0.19, 0.014, 0.14, true); outline(nb, lineInk, 36);
        box(bodyG, paperMat, 0.003, 0.008, 0, 0.182, 0.009, 0.134, false);
        box(detailG, creamMat, 0.01, 0.016, 0.02, 0.085, 0.003, 0.032, false);
        cylinder(detailG, toon(0xdcb448, { noSnow: true }), [-0.06, 0.020, -0.02], [0.08, 0.020, 0.04], 0.005, 6);
        box(detailG, creamMat, 0.075, 0.021, -0.04, 0.034, 0.012, 0.020, false);
        colliders.push({ id: 'notebook', shape: 'obb', kind: 'solid', center: [0, 0.014, 0], size: [0.20, 0.028, 0.15] });
      }
    }

    HKP.bindColliders(root, colliders);
    if (variant === 'schoolTextbook' && typeof HKP.setBuoyancy === 'function') {
      HKP.setBuoyancy(root, { seed, buoyancyClass: 'light_surface', draft: 0.018, bobAmp: 0.018, tiltAmp: 0.18, driftAmp: 0.12, freq: 1.65, maxRise: 2.35, height: 0.05, radius: 0.18 });
    }
    _slTag(root, 'campusStationery', variant, tier, { seed, weathering, portable: true });
    return HKP.finalizeProp(root, { body: bodyG, detail: detailG }, 'station_campus/campusStationery', seed, weathering);
  }

  // =========================================================================
  // 7) buildUwabakiShoes — 高精日式校园室内鞋（上履き · hkPortable）
  // =========================================================================
  function _uwbCurveSample(pts, t) {
    const tt = Math.max(0, Math.min(1, t));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (tt <= b[0] || i === pts.length - 2) {
        const span = Math.max(1e-6, b[0] - a[0]);
        const u = Math.max(0, Math.min(1, (tt - a[0]) / span));
        const s = u * u * (3 - 2 * u);
        return a[1] + (b[1] - a[1]) * s;
      }
    }
    return pts[pts.length - 1][1];
  }
  function _makeUwbCanvasTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); const r = _slRng(seed * 71 + tier * 193 + 17);
    const base = tier === 0 ? '#f4f0e5' : tier === 1 ? '#ebe5d5' : tier === 2 ? '#ddd5c0' : '#c9c1ad';
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    // 手绘帆布经纬编织纹（细密横竖织线）
    for (let y = 0; y < 256; y += 4) {
      g.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(128,116,94,0.09)';
      g.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += 4) {
      g.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(128,116,94,0.07)';
      g.fillRect(x, 0, 1, 256);
    }
    // 鞋头微旧化、鞋面折痕与手绘墨线
    const creaseN = 4 + tier * 4;
    for (let i = 0; i < creaseN; i++) {
      const y0 = 40 + r() * 176;
      g.strokeStyle = `rgba(112,101,82,${0.10 + tier * 0.035})`;
      g.lineWidth = 0.8 + r() * 1.3;
      g.beginPath();
      g.moveTo(10 + r() * 70, y0);
      g.quadraticCurveTo(128, y0 - 10 + r() * 22, 246 - r() * 60, y0 + 4);
      g.stroke();
    }
    const scuffN = 4 + tier * 8;
    for (let i = 0; i < scuffN; i++) {
      const x = r() * 256, y = r() * 256;
      const rx = 4 + r() * 12, ry = 2 + r() * 7;
      g.fillStyle = r() > 0.45 ? `rgba(126,112,88,${0.10 + tier * 0.05})` : `rgba(98,86,67,${0.10 + tier * 0.05})`;
      g.beginPath(); g.ellipse(x, y, rx, ry, r() * 2.2, 0, Math.PI * 2); g.fill();
    }
    // 鞋头折边缝线（扇贝状双排手缝线）
    for (let i = 0; i < 26; i++) {
      const x = 8 + i * 9.6;
      g.strokeStyle = 'rgba(92,84,70,0.34)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 4.5, 26); g.stroke();
    }
    g.strokeStyle = 'rgba(84,76,62,0.42)'; g.lineWidth = 1.5;
    g.strokeRect(4, 4, 248, 248);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }
  function _makeUwbRubberTex(seed, tier, accentHex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const r = _slRng(seed * 43 + tier * 137 + accentHex);
    const col = new T.Color(accentHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.05), Math.max(0.12, hsl.l - tier * 0.045));
    const grd = g.createLinearGradient(0, 128, 0, 0);
    grd.addColorStop(0, '#' + col.clone().multiplyScalar(0.72).getHexString());
    grd.addColorStop(0.55, '#' + col.getHexString());
    grd.addColorStop(1, '#' + col.clone().multiplyScalar(1.12).getHexString());
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    // 手绘高光弧面与鞋头磨损擦痕
    g.fillStyle = 'rgba(255,255,255,0.20)';
    g.beginPath(); g.ellipse(62, 34, 30, 12, 0.15, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 7 + tier * 8; i++) {
      const x = r() * 128, y = r() * 128;
      g.fillStyle = r() > 0.5 ? `rgba(244,236,220,${0.12 + tier * 0.05})` : `rgba(52,38,30,${0.10 + tier * 0.06})`;
      g.beginPath(); g.ellipse(x, y, 3 + r() * 9, 1.5 + r() * 3.5, r() * 2, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(60,44,36,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(r() * 128, r() * 128); g.lineTo(r() * 128, r() * 128); g.stroke(); }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }
  function _makeUwbAccentTex(seed, tier, accentHex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const r = _slRng(seed * 59 + tier * 151 + accentHex);
    const col = new T.Color(accentHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.04), Math.max(0.16, hsl.l - tier * 0.04));
    g.fillStyle = '#' + col.getHexString(); g.fillRect(0, 0, 128, 128);
    // 松紧带纵向罗纹
    for (let x = 0; x < 128; x += 5) {
      g.fillStyle = x % 10 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(30,16,14,0.16)';
      g.fillRect(x, 0, 1.6, 128);
    }
    // 上下包边缝线
    g.strokeStyle = 'rgba(250,240,224,0.52)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 12); g.lineTo(128, 12); g.stroke();
    g.beginPath(); g.moveTo(0, 116); g.lineTo(128, 116); g.stroke();
    for (let i = 0; i < 12 + tier * 5; i++) {
      g.fillStyle = `rgba(222,208,186,${0.12 + tier * 0.04})`;
      g.beginPath(); g.ellipse(r() * 128, r() * 128, 2 + r() * 6, 1 + r() * 3, r() * 2, 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }
  function _makeUwbSoleTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); const r = _slRng(seed * 67 + tier * 181 + 29);
    const base = tier === 0 ? '#cdc4af' : tier === 1 ? '#bdb49e' : tier === 2 ? '#a89f8a' : '#938b78';
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    // 防滑菱格纹路（斜向交叉菱形凸纹 + 细颗粒点）
    g.strokeStyle = 'rgba(58,52,42,0.48)'; g.lineWidth = 3;
    for (let k = -256; k < 512; k += 22) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 256, 256); g.stroke();
      g.beginPath(); g.moveTo(k, 256); g.lineTo(k + 256, 0); g.stroke();
    }
    g.strokeStyle = 'rgba(255,250,236,0.22)'; g.lineWidth = 1;
    for (let k = -246; k < 512; k += 22) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 250, 250); g.stroke();
    }
    for (let i = 0; i < 90 + tier * 90; i++) {
      g.fillStyle = `rgba(66,60,48,${0.10 + r() * 0.12})`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
    // 鞋底侧墙手绘细线与泥渍
    g.strokeStyle = 'rgba(70,62,50,0.36)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 10); g.lineTo(256, 10); g.stroke();
    for (let i = 0; i < 8 + tier * 10; i++) {
      g.fillStyle = `rgba(112,94,66,${0.12 + tier * 0.05})`;
      g.beginPath(); g.ellipse(r() * 256, 190 + r() * 66, 8 + r() * 18, 3 + r() * 6, r(), 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  }
  function _makeUwbInsoleTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d'); const r = _slRng(seed * 73 + tier * 167 + 41);
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, tier >= 2 ? '#b9ad92' : '#e7dfc9');
    grd.addColorStop(1, tier >= 2 ? '#93876f' : '#d3c8ae');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 256);
    // 鞋垫压痕轮廓与印刷尺码
    g.strokeStyle = 'rgba(84,70,52,0.42)'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(64, 132, 38, 96, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(62,52,38,0.62)'; g.font = 'bold 24px serif'; g.textAlign = 'center';
    g.fillText('23.5', 64, 122);
    g.font = 'bold 13px serif'; g.fillText('上履き', 64, 150);
    g.fillStyle = 'rgba(170,64,48,0.55)'; g.fillRect(38, 92, 52, 4);
    for (let i = 0; i < 12 + tier * 14; i++) {
      g.fillStyle = `rgba(88,76,56,${0.10 + r() * 0.10})`;
      g.beginPath(); g.ellipse(r() * 128, r() * 256, 4 + r() * 12, 2 + r() * 6, r(), 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  function _uwbGridGeo(nI, nJ, posFn, uvFn) {
    const positions = new Float32Array((nI + 1) * (nJ + 1) * 3);
    const uvs = new Float32Array((nI + 1) * (nJ + 1) * 2);
    let pi = 0, ui = 0;
    for (let i = 0; i <= nI; i++) {
      for (let j = 0; j <= nJ; j++) {
        const u = i / nI, v = j / nJ;
        const p = posFn(u, v);
        positions[pi++] = p[0]; positions[pi++] = p[1]; positions[pi++] = p[2];
        const uv = uvFn ? uvFn(u, v) : [u, v];
        uvs[ui++] = uv[0]; uvs[ui++] = uv[1];
      }
    }
    const indices = [];
    for (let i = 0; i < nI; i++) {
      for (let j = 0; j < nJ; j++) {
        const a = i * (nJ + 1) + j;
        const b = (i + 1) * (nJ + 1) + j;
        const c = (i + 1) * (nJ + 1) + j + 1;
        const d = i * (nJ + 1) + j + 1;
        indices.push(a, b, c, a, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  function _uwbExtrudeFoot(shape, depth, bevel) {
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: 2,
    });
    geo.rotateX(Math.PI / 2);
    geo.computeBoundingBox();
    if (geo.boundingBox) geo.translate(0, -geo.boundingBox.min.y, 0);
    return geo;
  }
  function buildUwabakiShoes(parent, opts = {}) {
    const seed = opts.seed ?? 711;
    const weathering = opts.weathering ?? 0.45;
    const variant = opts.variant || 'redToe';
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, opts.name || '日式室内鞋（上履き）');
    root.userData.hkPortable = true;
    root.userData.muStatic = 0.55;
    root.userData.muKinetic = 0.38;
    root.userData.noMerge = true;

    const soleG = group(root, 0, 0, 0, 'sole');
    const upperG = group(root, 0, 0, 0, 'upper');
    const strapG = group(root, 0, 0, 0, 'strap');

    const toeHex = variant === 'blueToe' ? 0x3b678f : 0xb83c34;
    const zBack = -0.112, zFront = 0.114, zLen = zFront - zBack;
    const baseY = 0.022;
    const wallT = 0.0036;
    const widthPts = [[0, 0.026], [0.08, 0.033], [0.25, 0.037], [0.48, 0.043], [0.68, 0.047], [0.84, 0.046], [0.94, 0.038], [1, 0.017]];
    const wallHpts = [[0, 0.050], [0.10, 0.070], [0.22, 0.080], [0.38, 0.078], [0.50, 0.062], [0.62, 0.056]];
    const vampHpts = [[0.48, 0.047], [0.62, 0.044], [0.76, 0.040], [0.88, 0.034], [0.96, 0.024], [1, 0.0025]];
    const wAt = (t) => _uwbCurveSample(widthPts, t);
    const zAt = (t) => zBack + zLen * t;

    const canvasMat = HKP.makeToonMat({ map: _makeUwbCanvasTex(seed, tier), color: 0xffffff, side: T.DoubleSide, noSnow: true });
    const canvasInMat = HKP.makeToonMat({ map: _makeUwbCanvasTex(seed + 7, tier), color: tier >= 2 ? 0xcfc6b2 : 0xd9d2c0, side: T.DoubleSide, noSnow: true });
    const rubberMat = HKP.makeToonMat({ map: _makeUwbRubberTex(seed + 13, tier, toeHex), color: 0xffffff, side: T.DoubleSide, noSnow: true });
    const accentMat = HKP.makeToonMat({ map: _makeUwbAccentTex(seed + 19, tier, toeHex), color: 0xffffff, side: T.DoubleSide, noSnow: true });
    const soleMat = HKP.makeToonMat({ map: _makeUwbSoleTex(seed + 23, tier), color: 0xffffff, noSnow: true });
    const insoleMat = HKP.makeToonMat({ map: _makeUwbInsoleTex(seed + 29, tier), color: 0xffffff, noSnow: true });
    const innerDarkMat = toon(tier >= 2 ? 0x6c6253 : 0x7a7062, { paint: 'rough', noSnow: true });
    const stitchMat = toon(0xd8ceb8, { paint: 'rough', noSnow: true });
    const inkMat = lineInk;

    const labelTex = imageTexture(128, 48, (g, w, h) => {
      g.fillStyle = tier >= 2 ? '#ddd4be' : '#f7f2e4'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#' + new T.Color(toeHex).getHexString(); g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = '#3b3832'; g.font = 'bold 26px serif'; g.textAlign = 'center';
      g.fillText('上履き', w * 0.5, 33);
    });
    labelTex.colorSpace = T.SRGBColorSpace;
    const labelMat = HKP.makeToonMat({ map: labelTex, color: 0xffffff, noSnow: true });

    const shoeMeshes = { L: [], R: [] };
    const colliders = [];
    function addTo(parentG, geo, mat, side, outlineIt) {
      const m = mesh(geo, mat, parentG, true, true);
      if (outlineIt) outline(m, inkMat, 38);
      if (side && shoeMeshes[side]) shoeMeshes[side].push(m);
      return m;
    }
    function buildFootprintShape(scale) {
      const shape = new T.Shape();
      const N = 18;
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        pts.push([wAt(t) * scale, zAt(t)]);
      }
      for (let i = N; i >= 0; i--) {
        const t = i / N;
        pts.push([-wAt(t) * scale, zAt(t)]);
      }
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
      shape.closePath();
      return shape;
    }
    function buildSingleShoe(side, px, pz, ry) {
      const soleP = group(soleG, px, 0, pz, `uwabaki_sole_${side}`); soleP.rotation.y = ry;
      const upperP = group(upperG, px, 0, pz, `uwabaki_upper_${side}`); upperP.rotation.y = ry;
      const strapP = group(strapG, px, 0, pz, `uwabaki_strap_${side}`); strapP.rotation.y = ry;

      // 1) 薄橡胶鞋底（防滑菱格纹路贴图）+ 轻质包边中底
      const outSoleGeo = _uwbExtrudeFoot(buildFootprintShape(1.0), 0.011, 0.0016);
      const outSole = addTo(soleP, outSoleGeo, soleMat, side, true);
      outSole.position.y = 0;
      const midSoleGeo = _uwbExtrudeFoot(buildFootprintShape(1.028), 0.0055, 0.0012);
      const midSole = addTo(soleP, midSoleGeo, canvasInMat, side, true);
      midSole.position.y = 0.0135;
      // 前掌橡胶防滑包边条（沿鞋底外缘手绘旧化色）
      const foxing = addTo(soleP, _uwbExtrudeFoot(buildFootprintShape(1.036), 0.0022, 0), rubberMat, side, false);
      foxing.position.y = 0.0128;

      // 2) 真开口鞋腔：鞋垫（印刷尺码）+ 内里内衬
      const insoleShape = buildFootprintShape(0.9);
      const insole = addTo(upperP, _uwbExtrudeFoot(insoleShape, 0.0022, 0), insoleMat, side, false);
      insole.position.y = baseY - 0.0022;
      const insoleSideL = addTo(upperP, _uwbExtrudeFoot(buildFootprintShape(0.9), 0.0045, 0), innerDarkMat, side, false);
      insoleSideL.position.y = baseY - 0.0065;

      // 3) 立体弧形白色帆布鞋面：前掌封闭鞋头楦 + 真实中空后帮围壁（左右墙 + 后跟弧墙）
      const tVampStart = (0.004 - zBack) / zLen;
      const vampPosOuter = (u, v) => {
        const t = tVampStart + (0.995 - tVampStart) * v;
        const w = wAt(t) * 0.985, h = _uwbCurveSample(vampHpts, t);
        const th = Math.PI * u;
        return [w * Math.cos(th), baseY + h * Math.sin(th), zAt(t)];
      };
      const vampGeo = _uwbGridGeo(11, 10, vampPosOuter, (u, v) => [u * 2.0, v * 1.4]);
      const vamp = addTo(upperP, vampGeo, canvasMat, side, true);
      // 内里衬面（真鞋腔厚壁）
      const vampPosInner = (u, v) => {
        const t = tVampStart + (0.94 - tVampStart) * v;
        const w = Math.max(0.004, wAt(t) * 0.985 - wallT), h = Math.max(0.003, _uwbCurveSample(vampHpts, t) - wallT);
        const th = Math.PI * u;
        return [w * Math.cos(th), baseY + h * Math.sin(th), zAt(t)];
      };
      addTo(upperP, _uwbGridGeo(10, 9, vampPosInner, (u, v) => [u * 2.0, v * 1.4]), canvasInMat, side, false);

      const tWallEnd = 0.58;
      const zWallEnd = zAt(tWallEnd);
      for (const sign of [-1, 1]) {
        const wallPos = (u, v) => {
          // u: 沿鞋长, v: 沿墙高
          const t = tWallEnd * u;
          const w = wAt(t), H = _uwbCurveSample(wallHpts, t);
          const xMag = w * (1 - 0.10 * v * v) + 0.0025 * Math.sin(Math.PI * v);
          return [sign * xMag, baseY + H * v, zBack + (zWallEnd - zBack) * u];
        };
        const wallOuter = addTo(upperP, _uwbGridGeo(9, 8, wallPos, (u, v) => [u * 1.6, v * 1.3]), canvasMat, side, true);
        const wallInnerPos = (u, v) => {
          const t = tWallEnd * u;
          const w = Math.max(0.004, wAt(t) * (1 - 0.10 * v * v) - wallT);
          const H = Math.max(0.006, _uwbCurveSample(wallHpts, t) - wallT);
          return [sign * w, baseY + H * v, zBack + (zWallEnd - zBack) * u];
        };
        addTo(upperP, _uwbGridGeo(9, 7, wallInnerPos, (u, v) => [u * 1.6, v * 1.3]), canvasInMat, side, false);
      }
      // 后跟弧形包覆墙（与侧墙圆滑相接，真双面壁厚）
      const w0 = wAt(0), H0 = _uwbCurveSample(wallHpts, 0);
      const backPos = (u, v) => {
        const vv = u * 2 - 1;
        const x = w0 * vv * (1 - 0.08 * v * v);
        const z = zBack - 0.011 * (1 - vv * vv);
        return [x, baseY + H0 * v * (0.94 + 0.06 * (1 - vv * vv)), z];
      };
      addTo(upperP, _uwbGridGeo(8, 7, backPos, (u, v) => [u * 1.2, v * 1.1]), canvasMat, side, true);
      const backInnerPos = (u, v) => {
        const vv = u * 2 - 1;
        const x = Math.max(-0.004, w0 - wallT) * vv * (1 - 0.08 * v * v);
        const z = zBack - 0.011 * (1 - vv * vv) + wallT;
        return [x, baseY + Math.max(0.006, H0 - wallT) * v * (0.94 + 0.06 * (1 - vv * vv)), z];
      };
      addTo(upperP, _uwbGridGeo(7, 6, backInnerPos, (u, v) => [u * 1.2, v * 1.1]), canvasInMat, side, false);

      // 4) 标志性微翘圆润彩色橡胶包头（覆盖鞋头 20%，与帆布鞋面自然错层 1.8mm）
      const toeStartT = 0.805;
      const toePos = (u, v) => {
        const t = toeStartT + (0.999 - toeStartT) * v;
        const w = wAt(t) * 0.985 + 0.0018, h = _uwbCurveSample(vampHpts, t) + 0.0016;
        const th = Math.PI * u;
        return [w * Math.cos(th), baseY + Math.max(0.003, h) * Math.sin(th), zAt(t)];
      };
      const toeCap = addTo(upperP, _uwbGridGeo(7, 9, toePos, (u, v) => [u * 1.3, v * 0.9]), rubberMat, side, true);
      // 圆润鞋尖封闭鼻头 + 微翘橡胶包头前沿
      const nose = addTo(upperP, new T.SphereGeometry(0.018, 10, 7), rubberMat, side, true);
      nose.scale.set(1.0, 0.72, 0.74);
      nose.position.set(0, baseY + 0.012, zFront - 0.001);
      // 包头弧形缝线压条（手绘帆布折痕）
      const toeSeamPts = [];
      for (let k = 0; k <= 8; k++) {
        const th = 0.10 * Math.PI + (0.80 * Math.PI) * (k / 8);
        const t = toeStartT;
        const w = wAt(t) * 0.985 + 0.0012, h = _uwbCurveSample(vampHpts, t) + 0.0010;
        toeSeamPts.push([w * Math.cos(th), baseY + h * Math.sin(th), zAt(t)]);
      }
      curve(upperP, stitchMat, toeSeamPts, 0.0018, 12, 5);

      // 5) 真开口护口滚边：左右墙沿 + 后跟顶沿 + 鞋舌前沿弧线
      const rimPtsL = [], rimPtsR = [];
      for (let k = 0; k <= 10; k++) {
        const t = tWallEnd * (k / 10);
        const w = wAt(t) * 0.90 + 0.0025 * Math.sin(Math.PI);
        const H = _uwbCurveSample(wallHpts, t) - 0.001;
        rimPtsL.push([-(wAt(t) * 0.90), baseY + H, zBack + (zWallEnd - zBack) * (k / 10)]);
        rimPtsR.push([ (wAt(t) * 0.90), baseY + H, zBack + (zWallEnd - zBack) * (k / 10)]);
      }
      curve(strapP, canvasMat, rimPtsL, 0.0032, 16, 6);
      curve(strapP, canvasMat, rimPtsR, 0.0032, 16, 6);
      const heelRimPts = [];
      for (let k = 0; k <= 8; k++) {
        const vv = -1 + 2 * (k / 8);
        heelRimPts.push([w0 * vv * 0.92, baseY + H0 * (0.94 + 0.06 * (1 - vv * vv)) - 0.001, zBack - 0.011 * (1 - vv * vv) + 0.001]);
      }
      curve(strapP, canvasMat, heelRimPts, 0.0030, 12, 6);
      const vampRimPts = [];
      for (let k = 0; k <= 8; k++) {
        const th = 0.16 * Math.PI + 0.68 * Math.PI * (k / 8);
        const t = tVampStart + 0.01;
        const w = wAt(t) * 0.985, h = _uwbCurveSample(vampHpts, t);
        vampRimPts.push([w * Math.cos(th), baseY + h * Math.sin(th) + 0.001, zAt(t) + 0.003]);
      }
      curve(strapP, stitchMat, vampRimPts, 0.0026, 12, 6);

      // 6) 标志性彩色松紧跨带（横跨脚背的弧形织带 + 中央手绘「上履き」布标）
      const zStrap = 0.031;
      const tStrap = (zStrap - zBack) / zLen;
      const wS = wAt(tStrap) * 0.985, hS = _uwbCurveSample(vampHpts, tStrap);
      const strapPos = (u, v) => {
        const th = (0.08 + 0.84 * u) * Math.PI;
        const ang = Math.PI - th; // 左右翻转保持对称
        const halfW = 0.011;
        const z = zStrap + (v - 0.5) * 2 * halfW;
        const tt = (z - zBack) / zLen;
        const w = wAt(tt) * 0.985 + 0.0042, h = _uwbCurveSample(vampHpts, tt) + 0.0038;
        const thh = Math.PI * u;
        return [w * Math.cos(thh), baseY + Math.max(0.004, h) * Math.sin(thh) + 0.0018, z];
      };
      const strapGeo = _uwbGridGeo(14, 4, strapPos, (u, v) => [u * 2, v]);
      addTo(strapP, strapGeo, accentMat, side, true);
      const label = addTo(strapP, new T.PlaneGeometry(0.034, 0.013), labelMat, side, false);
      label.position.set(0, baseY + hS + 0.0068, zStrap);
      label.rotation.x = -Math.PI / 2;
      label.rotation.z = 0.0;

      // 7) 后跟提耳拉环 + 鞋跟加固贴片
      const heelTopY = baseY + H0;
      const heelLoopPts = [
        [-0.010, heelTopY - 0.004, zBack - 0.006],
        [-0.012, heelTopY + 0.022, zBack - 0.012],
        [0.0, heelTopY + 0.031, zBack - 0.017],
        [0.012, heelTopY + 0.022, zBack - 0.012],
        [0.010, heelTopY - 0.004, zBack - 0.006],
      ];
      curve(strapP, accentMat, heelLoopPts, 0.0032, 14, 6);
      const heelTab = addTo(strapP, new T.BoxGeometry(0.026, 0.022, 0.004), accentMat, side, true);
      heelTab.position.set(0, heelTopY - 0.012, zBack - 0.009);
      const heelTab2 = addTo(upperP, new T.CylinderGeometry(0.004, 0.004, 0.001, 8), stitchMat, side, false);
      heelTab2.rotation.x = Math.PI / 2;
      heelTab2.position.set(0, heelTopY - 0.012, zBack - 0.0115);

      // 8) 鞋底缝隙压线（鞋头/后跟双针）
      for (const sx of [-0.038, 0.038]) {
        const seam = addTo(soleP, new T.BoxGeometry(0.012, 0.0018, 0.006), stitchMat, side, false);
        seam.position.set(sx, 0.0205, 0.08);
      }
    }

    buildSingleShoe('L', -0.052, 0.008, -0.13);
    buildSingleShoe('R', 0.052, -0.010, 0.155);

    // 9) 紧贴每只鞋真实几何包络的独立 OBB 碰撞体（左右鞋不共用，防穿模）
    root.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const box = new T.Box3();
      for (const m of shoeMeshes[side]) box.expandByObject(m);
      if (!box.isEmpty()) {
        colliders.push({
          id: `uwabaki_shoe_${side}`,
          shape: 'obb',
          kind: 'solid',
          box: [box.min.x, box.max.x, box.min.y, box.max.y, box.min.z, box.max.z],
        });
      }
    }
    HKP.bindColliders(root, colliders);
    // Root-level tag keeps every part clickable without pinning each mesh in the batch.
    root.userData.interactTag = 'uwabakiShoes';
    root.userData.__hkAllowGuardedFlatten = true;
    return HKP.finalizeProp(root, { sole: soleG, upper: upperG, strap: strapG }, 'station_campus/uwabakiShoes', seed, weathering);
  }

  // =========================================================================
  // 8) buildSportsEquipmentBox — 真中空可交互开合昭和小学体育用具收纳箱
  // =========================================================================
  function buildSportsEquipmentBox(parent, opts = {}) {
    const seed = opts.seed ?? 730;
    const weathering = opts.weathering ?? 0.55;
    const variant = opts.variant || 'schoolChest';
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, opts.name || '体育用具箱');
    root.userData.noMerge = true;

    const W = 0.58, D = 0.32;
    const FOOT_H = 0.035, BOT_T = 0.040, WALL_T = 0.045;
    const FLOOR_Y = FOOT_H + BOT_T;
    const TOP_Y = 0.620;
    const LID_Y = 0.615;
    const INNER_FLOOR_Y = FLOOR_Y + 0.006;

    // 真实 5 壁中空厚木箱碰撞（底板 + 前后左右 4 厚壁，顶口全开）
    const colliders = [
      ...HKP.colliderHollowBox('chest_hull', -W, W, 0.0, TOP_Y, -D, D, { wallT: WALL_T, bottomT: FLOOR_Y, openTop: true }),
    ];

    const hullG = group(root, 0, 0, 0, 'hull');
    const hardwareG = group(root, 0, 0, 0, 'hardware');
    const contentsG = group(root, 0, 0, 0, 'contents');
    const lidPivot = group(root, 0, LID_Y, -D, 'lid');
    lidPivot.userData.noMerge = true;

    const woodPlankMats = [
      HKP.makeToonMat({ map: _slWoodTex(seed + 1, tier, 0x7a5636, false), color: 0xffffff }),
      HKP.makeToonMat({ map: _slWoodTex(seed + 5, tier, 0x6c4a2e, false), color: 0xffffff }),
      HKP.makeToonMat({ map: _slWoodTex(seed + 9, tier, 0x87603d, false), color: 0xffffff }),
      HKP.makeToonMat({ map: _slWoodTex(seed + 13, tier, 0x735033, false), color: 0xffffff }),
    ];
    const woodDarkMat = HKP.makeToonMat({ map: _slWoodTex(seed + 17, tier, 0x4d3522, true), color: 0xffffff });
    const woodTrimMat = HKP.makeToonMat({ map: _slWoodTex(seed + 21, tier, 0x9a7248, true), color: 0xffffff });
    const innerWoodMat = HKP.makeToonMat({ map: _slWoodTex(seed + 25, tier, 0x5c412a, false), color: 0xffffff });
    const ironDark = HKP.makeToonMat({ map: _slMetalTex(seed + 29, tier, 0x2c3135), color: 0xffffff });
    const rustMat = HKP.makeToonMat({ map: _slMetalTex(seed + 33, Math.min(3, tier + 1), 0x8a482c), color: 0xffffff });
    const innerFloorMat = HKP.makeToonMat({ map: _slWoodTex(seed + 37, tier, 0x6a4a2f, false), color: 0xffffff });

    // 1) 底部厚木板 + 四角防潮木垫脚
    box(hullG, woodDarkMat, 0, FOOT_H * 0.5, 0, 2 * W - 0.14, FOOT_H, 2 * D - 0.14, true);
    for (const fx of [-0.46, 0.46]) for (const fz of [-0.23, 0.23]) {
      const foot = box(hullG, woodDarkMat, fx, FOOT_H * 0.5, fz, 0.13, FOOT_H, 0.12, true);
      box(hullG, rustMat, fx, 0.012, fz + 0.061, 0.085, 0.010, 0.008, false);
      void foot;
    }
    box(hullG, woodPlankMats[1], 0, FOOT_H + BOT_T * 0.5, 0, 2 * W - 0.012, BOT_T, 2 * D - 0.012, true);
    // 内底四条厚实木底板（顶面 = INNER_FLOOR_Y）
    for (let i = 0; i < 4; i++) {
      const zc = -D + WALL_T + 0.062 + i * 0.132;
      box(hullG, innerFloorMat, 0, FLOOR_Y + 0.003, zc, 2 * (W - WALL_T) - 0.01, 0.006, 0.122, true);
    }

    // 2) 四壁：水平厚木板拼缝 + 立柱框 + 上下压条
    const wallRows = 4;
    const rowH = (TOP_Y - FLOOR_Y - 0.03) / wallRows;
    for (let r = 0; r < wallRows; r++) {
      const yc = FLOOR_Y + 0.015 + rowH * (r + 0.5);
      const mat = woodPlankMats[r % woodPlankMats.length];
      const jitter = ((r * 37 + seed) % 5 - 2) * 0.002;
      box(hullG, mat, 0, yc,  D - WALL_T * 0.5, 2 * W - 0.06, rowH - 0.006, WALL_T, true); // 前壁
      box(hullG, mat, 0, yc, -D + WALL_T * 0.5, 2 * W - 0.06, rowH - 0.006, WALL_T, true); // 后壁
      box(hullG, mat, -W + WALL_T * 0.5, yc, 0, WALL_T, rowH - 0.006, 2 * D - WALL_T * 1.4 + jitter, true); // 左壁
      box(hullG, woodPlankMats[(r + 1) % woodPlankMats.length], W - WALL_T * 0.5, yc, 0, WALL_T, rowH - 0.006, 2 * D - WALL_T * 1.4 - jitter, true); // 右壁
    }
    // 四角立柱（外凸 1.5cm，木纹竖向）与上下实木压条
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(hullG, woodDarkMat, sx * (W - 0.032), (FOOT_H + TOP_Y) * 0.5, sz * (D - 0.032), 0.075, TOP_Y - FOOT_H, 0.075, true);
    }
    box(hullG, woodTrimMat, 0, TOP_Y - 0.018,  D - 0.018, 2 * W, 0.036, 0.040, true);
    box(hullG, woodTrimMat, 0, TOP_Y - 0.018, -D + 0.018, 2 * W, 0.036, 0.040, true);
    box(hullG, woodTrimMat, -W + 0.018, TOP_Y - 0.018, 0, 0.040, 0.036, 2 * D - 0.06, true);
    box(hullG, woodTrimMat,  W - 0.018, TOP_Y - 0.018, 0, 0.040, 0.036, 2 * D - 0.06, true);
    // 内壁深色实木衬板（打开箱盖可见真实内腔）
    const innerW = W - WALL_T - 0.004;
    const innerD = D - WALL_T - 0.004;
    const innerH = TOP_Y - FLOOR_Y - 0.022;
    box(hullG, innerWoodMat, 0, FLOOR_Y + innerH * 0.5 + 0.011,  innerD, 2 * innerW, innerH, 0.010, false);
    box(hullG, innerWoodMat, 0, FLOOR_Y + innerH * 0.5 + 0.011, -innerD, 2 * innerW, innerH, 0.010, false);
    box(hullG, innerWoodMat, -innerW, FLOOR_Y + innerH * 0.5 + 0.011, 0, 0.010, innerH, 2 * innerD - 0.02, false);
    box(hullG, innerWoodMat,  innerW, FLOOR_Y + innerH * 0.5 + 0.011, 0, 0.010, innerH, 2 * innerD - 0.02, false);
    // 背面两道横向加强木条
    for (const by of [0.22, 0.47]) box(hullG, woodTrimMat, 0, by, -D - 0.012, 2 * W - 0.15, 0.058, 0.024, true);

    // 3) 转角加固铁包角 + 铆钉（上下两圈，共 8 组）
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      for (const cy of [0.145, 0.525]) {
        const plateH = 0.145, plateW = 0.135, th = 0.010;
        box(hardwareG, ironDark, sx * (W - 0.060), cy, sz * (D + 0.006), plateW, plateH, th, true);
        box(hardwareG, ironDark, sx * (W + 0.006), cy, sz * (D - 0.060), th, plateH, plateW, true);
        for (const ry of [-0.042, 0.042]) {
          const rv1 = cylinder(hardwareG, rustMat, [sx * (W - 0.060 + 0.042 * sx * -1), cy + ry, sz * (D + 0.013)], [sx * (W - 0.060 + 0.042 * sx * -1), cy + ry, sz * (D + 0.018)], 0.0065, 8);
          void rv1;
          cylinder(hardwareG, rustMat, [sx * (W + 0.013), cy + ry, sz * (D - 0.060 + 0.042 * sz * -1)], [sx * (W + 0.018), cy + ry, sz * (D - 0.060 + 0.042 * sz * -1)], 0.0065, 8);
        }
      }
    }

    // 4) 双侧实木提手 + 铸铁 U 型提梁
    for (const sx of [-1, 1]) {
      const x0 = sx * (W + 0.002);
      const pts = [
        [x0, 0.425, -0.115],
        [sx * (W + 0.042), 0.418, -0.088],
        [sx * (W + 0.052), 0.405, 0.0],
        [sx * (W + 0.042), 0.418, 0.088],
        [x0, 0.425, 0.115],
      ];
      curve(hardwareG, ironDark, pts, 0.013, 16, 8);
      box(hardwareG, ironDark, sx * (W + 0.004), 0.424, -0.108, 0.014, 0.050, 0.048, true);
      box(hardwareG, ironDark, sx * (W + 0.004), 0.424, 0.108, 0.014, 0.050, 0.048, true);
      const grip = cylinder(hardwareG, woodTrimMat, [sx * (W + 0.050), 0.404, -0.066], [sx * (W + 0.050), 0.404, 0.066], 0.017, 10);
      outline(grip, lineInk, 38);
      for (const gz of [-0.052, 0.052]) {
        const band = cylinder(hardwareG, rustMat, [sx * (W + 0.050), 0.404, gz - 0.006], [sx * (W + 0.050), 0.404, gz + 0.006], 0.019, 10);
        void band;
      }
    }

    // 5) 手绘正面木铭牌「体育倉庫 / 1年」+ 四角钉 + 木框
    const plaqueMat = HKP.makePrintMat(`gym_chest_plaque_${tier}_${seed % 97}`, 320, 160, (g, w, h) => {
      g.fillStyle = tier >= 2 ? '#d8cfb8' : '#efe7d2'; g.fillRect(0, 0, w, h);
      // 手绘木纹刷痕
      for (let i = 0; i < 28; i++) {
        g.strokeStyle = `rgba(124,94,58,${0.06 + (i % 5) * 0.02})`;
        g.lineWidth = 1 + (i % 2);
        g.beginPath(); g.moveTo(0, 10 + i * 5.2); g.lineTo(w, 10 + i * 5.2 + (i % 3) * 2); g.stroke();
      }
      g.strokeStyle = '#3a2c1e'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
      g.strokeStyle = tier >= 2 ? '#8f5c34' : '#c9a24a'; g.lineWidth = 3; g.strokeRect(18, 18, w - 36, h - 36);
      g.fillStyle = '#201c16'; g.textAlign = 'center'; g.font = 'bold 66px serif';
      g.fillText('体育倉庫', w * 0.5, 92);
      g.font = 'bold 40px serif';
      g.fillStyle = tier >= 2 ? '#8a2e22' : '#b23a2a';
      g.fillText('1年', w * 0.5, 138);
      g.fillStyle = 'rgba(176,48,34,0.86)';
      g.beginPath(); g.arc(w - 48, 52, 20, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2ead8'; g.font = 'bold 18px serif'; g.fillText('体', w - 48, 59);
      if (tier >= 1) {
        for (let i = 0; i < 8 + tier * 9; i++) {
          g.fillStyle = `rgba(92,62,34,${0.10 + tier * 0.05})`;
          g.beginPath(); g.ellipse((i * 53 + seed * 7) % w, (i * 37 + seed * 3) % h, 4 + (i % 5) * 3, 2 + (i % 3) * 2, i, 0, Math.PI * 2); g.fill();
        }
      }
    }, { noSnow: true });
    box(hullG, woodDarkMat, 0, 0.365, D + 0.010, 0.44, 0.235, 0.020, true);
    box(hullG, woodTrimMat, 0, 0.365, D + 0.011, 0.46, 0.022, 0.023, true);
    box(hullG, woodTrimMat, 0, 0.250, D + 0.011, 0.46, 0.022, 0.023, true);
    box(hullG, woodTrimMat, 0, 0.480, D + 0.011, 0.46, 0.022, 0.023, true);
    box(hullG, woodTrimMat, -0.219, 0.365, D + 0.011, 0.022, 0.248, 0.023, true);
    box(hullG, woodTrimMat,  0.219, 0.365, D + 0.011, 0.022, 0.248, 0.023, true);
    const plaque = mesh(new T.PlaneGeometry(0.40, 0.20), plaqueMat, hullG, false, true);
    plaque.position.set(0, 0.365, D + 0.0212);
    for (const sx of [-0.185, 0.185]) for (const sy of [0.285, 0.445]) {
      cylinder(hardwareG, ironDark, [sx, sy, D + 0.021], [sx, sy, D + 0.026], 0.008, 8);
    }

    // 6) 背面双铸铁铰链（固定铰叶 + 铰轴碗）+ 正面箱扣
    for (const hx of [-0.34, 0.34]) {
      box(hardwareG, ironDark, hx, 0.585, -D - 0.006, 0.125, 0.075, 0.010, true);
      cylinder(hardwareG, ironDark, [hx - 0.060, LID_Y - 0.002, -D - 0.012], [hx + 0.060, LID_Y - 0.002, -D - 0.012], 0.014, 10);
      for (const sx of [-0.043, 0.043]) cylinder(hardwareG, rustMat, [hx + sx, 0.585, -D - 0.011], [hx + sx, 0.585, -D - 0.015], 0.006, 8);
    }
    box(hardwareG, ironDark, 0, 0.572, D + 0.006, 0.105, 0.065, 0.010, true);
    curve(hardwareG, rustMat, [[0, 0.560, D + 0.011], [0, 0.548, D + 0.038], [0, 0.570, D + 0.040], [0, 0.582, D + 0.012]], 0.0065, 10, 6);
    box(hardwareG, ironDark, 0, 0.590, D + 0.007, 0.060, 0.028, 0.009, true);

    // 7) 箱盖：厚木板拼接 + 框料 + 铁带 + 锁扣 + 铰链叶
    const LID_LEN = 2 * D + 0.042;
    const LID_CZ = D + 0.006; // 局部 z 中心
    for (let i = 0; i < 5; i++) {
      const lz = LID_CZ - LID_LEN * 0.5 + (i + 0.5) * (LID_LEN / 5);
      const plank = box(lidPivot, woodPlankMats[(i + 1) % woodPlankMats.length], 0, 0.026, lz, 2 * W + 0.036, 0.040, LID_LEN / 5 - 0.006, true);
      outline(plank, lineInk, 38);
    }
    box(lidPivot, woodDarkMat, 0, 0.026, -0.008, 2 * W + 0.040, 0.052, 0.042, true);
    box(lidPivot, woodDarkMat, 0, 0.026, 2 * D + 0.020, 2 * W + 0.040, 0.052, 0.042, true);
    box(lidPivot, woodDarkMat, -(W + 0.004), 0.026, LID_CZ, 0.042, 0.052, LID_LEN, true);
    box(lidPivot, woodDarkMat,  (W + 0.004), 0.026, LID_CZ, 0.042, 0.052, LID_LEN, true);
    for (const bx of [-0.33, 0.33]) {
      box(lidPivot, ironDark, bx, 0.050, LID_CZ, 0.050, 0.008, LID_LEN - 0.09, true);
      for (const bz of [-0.21, 0.0, 0.21]) cylinder(lidPivot, rustMat, [bx, 0.050, LID_CZ + bz], [bx, 0.056, LID_CZ + bz], 0.007, 8);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(lidPivot, ironDark, sx * (W - 0.005), 0.030, LID_CZ + sz * (LID_CZ - 0.030), 0.115, 0.060, 0.011, true);
      box(lidPivot, ironDark, sx * (W + 0.008), 0.030, LID_CZ + sz * (LID_CZ - 0.060), 0.011, 0.060, 0.115, true);
    }
    for (const hx of [-0.34, 0.34]) {
      box(lidPivot, ironDark, hx, 0.052, 0.048, 0.115, 0.010, 0.125, true);
      cylinder(lidPivot, ironDark, [hx - 0.045, 0.054, 0.090], [hx + 0.045, 0.054, 0.090], 0.010, 8);
    }
    box(lidPivot, ironDark, 0, 0.034, 2 * D + 0.020, 0.105, 0.075, 0.012, true);
    box(lidPivot, rustMat, 0, 0.040, 2 * D + 0.028, 0.034, 0.062, 0.010, true);
    // 盖顶提手
    curve(lidPivot, ironDark, [[-0.16, 0.054, LID_CZ], [-0.11, 0.080, LID_CZ], [0.11, 0.080, LID_CZ], [0.16, 0.054, LID_CZ]], 0.011, 14, 7);

    // 8) 箱内精细体育器材（严格位于内腔，不穿壁、不悬空）
    const coneOrange = toon(0xdc5a2a, { paint: 'rough', noSnow: true });
    const coneCream = toon(0xf0e9d8, { paint: 'rough', noSnow: true });
    const coneBase = toon(0x2c3033, { paint: 'rough', noSnow: true });
    const buildMarkerCone = (cx, cz, coneSeed) => {
      const cg = group(contentsG, cx, INNER_FLOOR_Y, cz, 'markerCone');
      box(cg, coneBase, 0, 0.010, 0, 0.142, 0.020, 0.142, true);
      const segs = [
        [0.062, 0.044, 0.095, 0.020, 0.115, coneOrange],
        [0.044, 0.034, 0.036, 0.115, 0.151, coneCream],
        [0.034, 0.013, 0.060, 0.151, 0.211, coneOrange],
      ];
      for (const [rb, rt, hh, y0, y1, mat] of segs) {
        const seg = mesh(new T.CylinderGeometry(rt, rb, hh, 18, 1, false), mat, cg, true, true);
        seg.position.y = (y0 + y1) * 0.5;
        outline(seg, lineInk, 42);
      }
      cylinder(cg, coneBase, [0, 0.211, 0], [0, 0.216, 0], 0.015, 10);
      void coneSeed;
    };
    buildMarkerCone(-0.355, -0.155, seed + 1);
    buildMarkerCone(-0.225, -0.170, seed + 2);

    // 排球（真 18 片拼皮缝线）
    _buildVolleyballMesh(contentsG, { x: 0.075, y: INNER_FLOOR_Y + 0.122, z: -0.050, radius: 0.122, seed: seed + 101, tier });
    // 跳跃绳（盘绕绳圈 + 双木柄）
    {
      const ropeMat = toon(tier >= 2 ? 0xd8c8a4 : 0xf0e6cc, { paint: 'rough', noSnow: true });
      const ropeRed = toon(tier >= 2 ? 0x9a3e32 : 0xc44b3c, { paint: 'rough', noSnow: true });
      const ropeG = group(contentsG, 0.335, INNER_FLOOR_Y, -0.125, 'jumpRope');
      for (const [ry, rx] of [[0.007, 0], [0.0155, 0]]) {
        const coil = torus(ropeG, ropeMat, 0.012 * rx, ry, 0, 0.083, 0.0062, 20);
        coil.rotation.x = Math.PI * 0.5;
        outline(coil, lineInk, 42);
        const coil2 = torus(ropeG, ropeRed, 0, ry + 0.002, 0, 0.070, 0.0042, 18);
        coil2.rotation.x = Math.PI * 0.5;
      }
      const handleMat = _slWoodTex ? HKP.makeToonMat({ map: _slWoodTex(seed + 77, tier, 0xa67646, false), color: 0xffffff }) : ropeRed;
      for (const hz of [0.098, 0.132]) {
        const handle = cylinder(ropeG, handleMat, [-0.105, 0.015, hz], [0.015, 0.015, hz], 0.0125, 12);
        outline(handle, lineInk, 38);
        const capA = mesh(new T.SphereGeometry(0.0135, 10, 8), handleMat, ropeG, true, true); capA.position.set(-0.105, 0.015, hz);
        const band = cylinder(ropeG, ropeRed, [-0.092, 0.015, hz], [-0.074, 0.015, hz], 0.0145, 10);
        void band;
      }
      curve(ropeG, ropeMat, [[0.005, 0.016, 0.098], [0.030, 0.020, 0.092], [0.038, 0.018, 0.116], [0.020, 0.016, 0.132], [0.008, 0.016, 0.132]], 0.0062, 12, 6);
    }
    // 接力棒 ×3（阳极氧化红/蓝/黄，真中空管口倒角 + 橡胶防滑环，平躺不外露）
    _buildRelayBatonMesh(contentsG, { x: 0.170, y: INNER_FLOOR_Y + 0.0215, z: 0.150, length: 0.270, radius: 0.019, colorHex: 0xc44234, seed: seed + 201, tier, ry: 0.02 });
    _buildRelayBatonMesh(contentsG, { x: 0.200, y: INNER_FLOOR_Y + 0.0215, z: 0.198, length: 0.270, radius: 0.019, colorHex: 0x3b6b92, seed: seed + 202, tier, ry: -0.03 });
    _buildRelayBatonMesh(contentsG, { x: 0.160, y: INNER_FLOOR_Y + 0.0215, z: 0.244, length: 0.270, radius: 0.019, colorHex: 0xdcb448, seed: seed + 203, tier, ry: 0.015 });
    // 标志盘叠放组（三片橡胶标志盘 + 一片倾斜靠边）
    {
      const discMats = [toon(0xdcb448, { paint: 'rough', noSnow: true }), toon(0xc84c36, { paint: 'rough', noSnow: true }), toon(0x3f7d6c, { paint: 'rough', noSnow: true })];
      for (let i = 0; i < 3; i++) {
        const disc = mesh(new T.CylinderGeometry(0.052, 0.052, 0.008, 20), discMats[i % 3], contentsG, true, true);
        disc.position.set(-0.315 + i * 0.003, INNER_FLOOR_Y + 0.004 + i * 0.0082, 0.085);
        outline(disc, lineInk, 40);
        const ring = mesh(new T.TorusGeometry(0.034, 0.0035, 6, 18), toon(0xeee7d6, { paint: 'rough', noSnow: true }), contentsG, false, true);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(-0.315 + i * 0.003, INNER_FLOOR_Y + 0.0082 + i * 0.0082, 0.085);
      }
    }

    // 9) 机械交互：平滑三次缓动开合箱盖（严禁瞬移）+ 可动 door 碰撞体
    const lidState = { value: 0, open: false };
    const CLOSED_ANGLE = 0, OPEN_ANGLE = -1.58;
    const itLid = {
      id: 'chest_lid',
      label: '体育用具箱盖',
      type: 'hinge',
      axis: 'x',
      range: [CLOSED_ANGLE, OPEN_ANGLE],
      node: lidPivot,
      value: 0,
      closedAngle: CLOSED_ANGLE,
      openAngle: OPEN_ANGLE,
      setValue(v) {
        const cl = Math.max(0, Math.min(1, Number(v) || 0));
        this.value = cl;
        lidPivot.rotation.x = CLOSED_ANGLE + (OPEN_ANGLE - CLOSED_ANGLE) * cl;
        lidPivot.updateMatrixWorld(true);
        lidState.value = cl;
        lidState.open = cl > 0.5;
      },
      toggle() {
        const next = this.value > 0.5 ? 0 : 1;
        HKP.tweenInteractable(this, next, { duration: 0.65 });
        return next > 0.5;
      },
      getPrompt: () => (lidState.open ? '[E] 合上：体育用具箱' : '[E] 打开：体育用具箱'),
    };
    root.userData.interactables = [itLid];
    root.userData.setOpen = (t = 0) => itLid.setValue(t);
    root.userData.lidState = lidState;
    itLid.setValue(0);
    const lidCol = HKP.colliderFromNode(lidPivot, { id: 'chest_lid', kind: 'door' });
    if (lidCol) {
      lidCol.linkedInteractable = 'chest_lid';
      colliders.push(lidCol);
    }
    HKP.bindColliders(root, colliders);
    // Root-level tag keeps clicks working; the hinged lid is the only moving part
    // (registered via interactables/collider as well as explicitly below).
    root.userData.interactTag = 'sportsEquipmentBox';
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [lidPivot];
    return HKP.finalizeProp(root, { hull: hullG, hardware: hardwareG, contents: contentsG, lid: lidPivot }, 'station_campus/sportsEquipmentBox', seed, weathering);
  }

  // ---- 精雕排球 18 片贴图与网格 / 阳极氧化中空接力棒（箱内与操场器材共用） ----
  function _makeVolleyballTexture(seed, tier) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d'); const r = _slRng(seed * 59 + tier * 173 + 23);
    const panelCols = ['#3f6f9e', '#efe9d8', '#e0b94e', '#3f6f9e', '#efe9d8', '#e0b94e'];
    const colW = 512 / 6;
    for (let i = 0; i < 6; i++) {
      const base = panelCols[i];
      const grad = g.createLinearGradient(i * colW, 0, (i + 1) * colW, 256);
      grad.addColorStop(0, base);
      grad.addColorStop(0.45, '#ffffff');
      grad.addColorStop(0.55, base);
      grad.addColorStop(1, base);
      g.fillStyle = base; g.fillRect(i * colW, 0, colW + 1, 256);
      // 每列 3 条横向拼皮面板（18 片 = 6 列 × 3 横条）
      for (let row = 0; row < 3; row++) {
        const y0 = row * 256 / 3;
        g.fillStyle = row === 1 ? 'rgba(255,255,255,0.16)' : 'rgba(40,34,26,0.08)';
        g.fillRect(i * colW, y0, colW, 256 / 3);
        // 横向弯曲缝线
        g.strokeStyle = 'rgba(44,40,34,0.62)'; g.lineWidth = 3;
        g.beginPath();
        for (let x = 0; x <= colW; x += 8) {
          const yy = y0 + Math.sin((x / colW) * Math.PI) * 5 + (row > 0 ? 0 : 0);
          if (x === 0) g.moveTo(i * colW + x, yy); else g.lineTo(i * colW + x, yy);
        }
        g.stroke();
        // 手绘高光弧
        g.strokeStyle = 'rgba(255,255,255,0.26)'; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(i * colW + 6, y0 + 20);
        g.quadraticCurveTo(i * colW + colW * 0.5, y0 + 8, i * colW + colW - 6, y0 + 20);
        g.stroke();
      }
      // 纵向拼皮缝线
      g.strokeStyle = 'rgba(44,40,34,0.52)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(i * colW, 0); g.lineTo(i * colW, 256); g.stroke();
    }
    // 轻微旧化污渍与擦痕
    for (let i = 0; i < 16 + tier * 22; i++) {
      const x = r() * 512, y = r() * 256;
      g.fillStyle = `rgba(98,86,66,${0.06 + tier * 0.04})`;
      g.beginPath(); g.ellipse(x, y, 4 + r() * 14, 2 + r() * 7, r() * 2, 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    return tex;
  }
  function _buildVolleyballMesh(parent, opts = {}) {
    const radius = opts.radius ?? 0.135;
    const seed = opts.seed ?? 101;
    const tier = opts.tier ?? 1;
    const x = opts.x ?? 0, y = opts.y ?? radius, z = opts.z ?? 0;
    const g = group(parent, x, y, z, 'volleyball');
    const mat = HKP.makeToonMat({ map: _makeVolleyballTexture(seed, tier), color: 0xffffff, noSnow: true });
    const ball = mesh(new T.SphereGeometry(radius, 32, 24), mat, g, true, true);
    outline(ball, lineInk, 48);
    // 气门芯小点
    const valve = mesh(new T.CylinderGeometry(radius * 0.035, radius * 0.035, 0.004, 10), toon(0x272b2e, { paint: 'rough', noSnow: true }), g, false, false);
    valve.position.set(0, -radius + 0.002, 0);
    valve.rotation.x = 0;
    return g;
  }
  function _makeBatonTexture(seed, tier, colorHex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d'); const r = _slRng(seed * 37 + tier * 149 + colorHex);
    const col = new T.Color(colorHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.min(1, hsl.s + 0.08), Math.max(0.18, hsl.l - tier * 0.035));
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#' + col.clone().multiplyScalar(0.72).getHexString());
    grad.addColorStop(0.16, '#' + col.clone().multiplyScalar(1.04).getHexString());
    grad.addColorStop(0.5, '#' + col.getHexString());
    grad.addColorStop(0.84, '#' + col.clone().multiplyScalar(1.12).getHexString());
    grad.addColorStop(1, '#' + col.clone().multiplyScalar(0.70).getHexString());
    g.fillStyle = grad; g.fillRect(0, 0, 64, 128);
    // 金属阳极氧化细拉丝与手绘高光条
    for (let i = 0; i < 28; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(20,16,14,0.10)';
      g.fillRect(r() * 64, 0, 0.8 + r() * 1.2, 128);
    }
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(10, 0, 5, 128);
    g.strokeStyle = 'rgba(30,26,22,0.35)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 126);
    for (let i = 0; i < 5 + tier * 7; i++) {
      g.fillStyle = `rgba(240,230,216,${0.08 + tier * 0.04})`;
      g.beginPath(); g.ellipse(r() * 64, r() * 128, 2 + r() * 4, 1 + r() * 2, r(), 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    return tex;
  }
  function _buildRelayBatonMesh(parent, opts = {}) {
    const x = opts.x ?? 0, y = opts.y ?? 0.019, z = opts.z ?? 0;
    const length = opts.length ?? 0.300;
    const radius = opts.radius ?? 0.019;
    const colorHex = opts.colorHex ?? 0xc44234;
    const seed = opts.seed ?? 101;
    const tier = opts.tier ?? 1;
    const g = group(parent, x, y, z, 'relayBaton');
    if (opts.ry) g.rotation.y = opts.ry;
    if (opts.rz) g.rotation.z = opts.rz;
    const mat = HKP.makeToonMat({ map: _makeBatonTexture(seed, tier, colorHex), color: 0xffffff, side: T.DoubleSide, noSnow: true });
    const innerMat = toon(0x262a2d, { paint: 'rough', noSnow: true });
    const half = length * 0.5;
    const rIn = radius * 0.62;
    const cham = 0.0022;
    // 真中空管口倒角拉丝管（LatheGeometry 闭合壁厚剖面，旋转至 X 轴）
    const profile = [
      new T.Vector2(rIn + cham, -half),
      new T.Vector2(radius - cham, -half),
      new T.Vector2(radius, -half + cham),
      new T.Vector2(radius, half - cham),
      new T.Vector2(radius - cham, half),
      new T.Vector2(rIn + cham, half),
      new T.Vector2(rIn, half - cham),
      new T.Vector2(rIn, -half + cham),
      new T.Vector2(rIn + cham, -half),
    ];
    const tubeGeo = new T.LatheGeometry(profile, 20);
    tubeGeo.rotateZ(Math.PI / 2);
    const tube = mesh(tubeGeo, mat, g, true, true);
    outline(tube, lineInk, 40);
    // 内壁深色衬套（透过管口可见真中空）
    const linerGeo = new T.CylinderGeometry(rIn * 0.96, rIn * 0.96, length - 0.004, 16, 1, true);
    linerGeo.rotateZ(Math.PI / 2);
    const liner = mesh(linerGeo, innerMat, g, false, false);
    void liner;
    // 橡胶防滑环（双端各一道 + 中部握持环）
    const rubberMat = toon(0x25292b, { paint: 'rough', noSnow: true });
    for (const off of [-half + 0.048, half - 0.048, -0.035, 0.035]) {
      const ring = mesh(new T.CylinderGeometry(radius + 0.0018, radius + 0.0018, 0.014, 20), rubberMat, g, true, true);
      ring.rotation.z = Math.PI / 2;
      ring.position.x = off;
      outline(ring, lineInk, 42);
      const groove = mesh(new T.TorusGeometry(radius + 0.0004, 0.0014, 6, 18), toon(0x141718, { paint: 'rough', noSnow: true }), g, false, false);
      groove.rotation.y = Math.PI * 0.5;
      groove.position.x = off;
    }
    // 两端金属倒角亮环
    for (const end of [-half + 0.002, half - 0.002]) {
      const lip = mesh(new T.TorusGeometry(radius - cham * 0.5, 0.0016, 6, 22), toon(0xe4ddd0, { paint: 'rough', noSnow: true }), g, false, false);
      lip.rotation.y = Math.PI * 0.5;
      lip.position.x = end;
    }
    return g;
  }

  // =========================================================================
  // 9) buildCampusSportsGear — 操场石灰划线车 / 18片排球 / 运动接力棒
  // =========================================================================
  function _makeCartPaintTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); const r = _slRng(seed * 47 + tier * 163 + 31);
    const baseCols = ['#406885', '#3a607c', '#365873', '#314f68'];
    const bc = baseCols[Math.min(3, tier)] || baseCols[2];
    const grad = g.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, tier >= 2 ? '#263a4b' : '#345a76');
    grad.addColorStop(0.55, bc);
    grad.addColorStop(1, tier >= 2 ? '#4a6d85' : '#56809d');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    // 手绘金属漆笔触与高光条
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = r() > 0.45 ? 'rgba(226,240,248,0.10)' : 'rgba(20,28,36,0.10)';
      g.lineWidth = 1 + r() * 3;
      const y = r() * 256;
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + (r() - 0.5) * 18); g.stroke();
    }
    // 掉漆锈斑与白色石灰粉残留
    const patchN = 8 + tier * 18;
    for (let i = 0; i < patchN; i++) {
      const x = r() * 256, y = r() * 256;
      const px = 2 + r() * (8 + tier * 12), py = 2 + r() * (6 + tier * 10);
      g.fillStyle = i % 5 === 0 ? `rgba(236,232,220,${0.16 + tier * 0.06})` : `rgba(116,62,34,${0.18 + tier * 0.12})`;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const rr = 0.6 + r() * 0.7;
        const xx = x + Math.cos(a) * px * rr, yy = y + Math.sin(a) * py * rr;
        if (k === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
      }
      g.closePath(); g.fill();
    }
    for (let i = 0; i < Math.max(2, tier); i++) {
      const sx = r() * 256;
      g.strokeStyle = `rgba(104,54,28,${0.18 + tier * 0.08})`;
      g.lineWidth = 1 + r() * 2;
      g.beginPath(); g.moveTo(sx, r() * 120); g.lineTo(sx + (r() - 0.5) * 12, 140 + r() * 110); g.stroke();
    }
    // 底部边角压暗与手绘墨线磨损
    const eg = g.createLinearGradient(0, 256, 0, 200);
    eg.addColorStop(0, 'rgba(30,22,18,0.28)'); eg.addColorStop(1, 'rgba(30,22,18,0)');
    g.fillStyle = eg; g.fillRect(0, 200, 256, 56);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }
  function _makeWheelTreadTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d'); const r = _slRng(seed * 53 + tier * 127 + 43);
    g.fillStyle = tier >= 2 ? '#262a29' : '#2c302e'; g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 16; i++) {
      const x = i * 8;
      g.strokeStyle = 'rgba(12,14,14,0.58)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, 64); g.stroke();
      g.strokeStyle = 'rgba(120,118,110,0.14)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x + 4, 0); g.lineTo(x + 12, 64); g.stroke();
    }
    for (let i = 0; i < 12 + tier * 14; i++) {
      g.fillStyle = `rgba(132,104,72,${0.10 + tier * 0.06})`;
      g.beginPath(); g.ellipse(r() * 128, r() * 64, 2 + r() * 7, 1 + r() * 4, r(), 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }
  function _makeChalkPowderTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const r = _slRng(seed * 61 + tier * 139 + 53);
    const grd = g.createRadialGradient(64, 58, 8, 64, 64, 74);
    grd.addColorStop(0, tier >= 3 ? '#e8e5da' : '#fbfaf4');
    grd.addColorStop(0.72, tier >= 2 ? '#d8d3c4' : '#ece8dc');
    grd.addColorStop(1, tier >= 2 ? '#b8b2a2' : '#cfc9b8');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    // 手绘细腻粉粒与浅灰结块阴影
    for (let i = 0; i < 240; i++) {
      const x = r() * 128, y = r() * 128;
      g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${0.30 + r() * 0.35})` : `rgba(142,136,122,${0.12 + r() * 0.20})`;
      g.fillRect(x, y, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    for (let i = 0; i < 10 + tier * 8; i++) {
      g.fillStyle = `rgba(158,150,134,${0.10 + tier * 0.04})`;
      g.beginPath(); g.ellipse(r() * 128, r() * 128, 3 + r() * 9, 2 + r() * 5, r() * 2, 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }
  function buildCampusSportsGear(parent, opts = {}) {
    const seed = opts.seed ?? 740;
    const weathering = opts.weathering ?? 0.50;
    const variant = opts.variant || 'chalkLineCart';
    const tier = HKP.getWearTier(weathering);
    const labelMap = {
      chalkLineCart: '操场石灰划线车',
      volleyball: '操场排球',
      relayBaton: '运动接力棒',
    };
    const root = HKP.createPropRoot(parent, opts, opts.name || labelMap[variant] || `prop_sports_${variant}`);
    root.userData.noMerge = true;

    const mainG = group(root, 0, 0, 0, 'main');
    const detailG = group(root, 0, 0, 0, 'detail');
    const colliders = [];

    if (variant === 'chalkLineCart') {
      const paintMat = HKP.makeToonMat({ map: _makeCartPaintTex(seed + 1, tier), color: 0xffffff, side: T.DoubleSide, noSnow: true });
      const paintSideMat = HKP.makeToonMat({ map: _makeCartPaintTex(seed + 3, tier), color: 0xffffff, side: T.DoubleSide, noSnow: true });
      const steelMat = HKP.makeToonMat({ map: _slMetalTex(seed + 9, tier, 0x9aa3a6), color: 0xffffff, noSnow: true });
      const ironMat = HKP.makeToonMat({ map: _slMetalTex(seed + 13, tier, 0x30363a), color: 0xffffff, noSnow: true });
      const rustMat = HKP.makeToonMat({ map: _slMetalTex(seed + 17, Math.min(3, tier + 1), 0x8a482c), color: 0xffffff, noSnow: true });
      const tireMat = HKP.makeToonMat({ map: _makeWheelTreadTex(seed + 21, tier), color: 0xffffff, noSnow: true });
      const rubberMat = toon(0x24282a, { paint: 'rough', noSnow: true });
      const chalkMat = HKP.makeToonMat({ map: _makeChalkPowderTex(seed + 25, tier), color: 0xffffff, noSnow: true });

      const WHEEL_R_OUT = 0.127;
      const WHEEL_Y = WHEEL_R_OUT;
      const HOP_Y0 = 0.240, HOP_Y1 = 0.560;
      const HOP_CX = 0.020;
      const HOP_TOP_HX = 0.170, HOP_TOP_HZ = 0.165;
      const HOP_BOT_HX = 0.085, HOP_BOT_HZ = 0.095;

      // 1) 双实心钢辐橡胶滚轮 + 轮轴 + 轮毂/辐条/轮圈
      for (const wz of [-0.195, 0.195]) {
        const wg = group(mainG, 0, WHEEL_Y, wz, 'chalk_wheel');
        const tire = torus(wg, tireMat, 0, 0, 0, 0.104, 0.023, 26);
        outline(tire, lineInk, 44);
        const rim = torus(wg, steelMat, 0, 0, 0, 0.083, 0.010, 22);
        outline(rim, lineInk, 42);
        const hub = cylinder(wg, steelMat, [0, 0, -0.030], [0, 0, 0.030], 0.032, 14);
        outline(hub, lineInk, 38);
        cylinder(wg, rustMat, [0, 0, 0.031], [0, 0, 0.040], 0.014, 10);
        // 6 根实心钢辐条（三组对穿圆柱）
        for (let sp = 0; sp < 3; sp++) {
          const a = (sp / 3) * Math.PI + 0.15;
          const spoke = cylinder(wg, steelMat, [-Math.cos(a) * 0.076, -Math.sin(a) * 0.076, 0], [Math.cos(a) * 0.076, Math.sin(a) * 0.076, 0], 0.0085, 8);
          outline(spoke, lineInk, 38);
        }
        for (let sp = 0; sp < 6; sp++) {
          const a = (sp / 6) * TAU + 0.27;
          cylinder(wg, rustMat, [Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0.032], [Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0.039], 0.006, 8);
        }
        // 轮轴夹箍
        box(mainG, ironMat, 0, WHEEL_Y, wz + Math.sign(wz) * 0.042, 0.070, 0.050, 0.020, true);
        colliders.push(HKP.colliderCylinder(`chalk_wheel_${wz < 0 ? 'L' : 'R'}`, [0, WHEEL_Y, wz - 0.024], [0, WHEEL_Y, wz + 0.024], WHEEL_R_OUT + 0.001));
      }
      // 通长钢车轴 + 轴端螺母
      cylinder(mainG, steelMat, [0, WHEEL_Y, -0.232], [0, WHEEL_Y, 0.232], 0.015, 12);
      for (const zEnd of [-0.235, 0.235]) {
        const nut = cylinder(mainG, rustMat, [0, WHEEL_Y, zEnd - 0.008], [0, WHEEL_Y, zEnd + 0.008], 0.021, 6);
        outline(nut, lineInk, 38);
      }
      colliders.push(HKP.colliderCapsule('chalk_axle', [0, WHEEL_Y, -0.230], [0, WHEEL_Y, 0.230], 0.018));

      // 2) 钢制承重底盘 + 轮轴支架 + 斜撑
      box(mainG, paintSideMat, HOP_CX, HOP_Y0 - 0.030, 0, 0.30, 0.036, 0.23, true);
      outline(box(mainG, ironMat, HOP_CX, HOP_Y0 - 0.062, 0.105, 0.26, 0.030, 0.032, true), lineInk, 38);
      outline(box(mainG, ironMat, HOP_CX, HOP_Y0 - 0.062, -0.105, 0.26, 0.030, 0.032, true), lineInk, 38);
      for (const sz of [-0.135, 0.135]) {
        for (const bx of [-0.055, 0.095]) {
          const strut = cylinder(mainG, ironMat, [bx, WHEEL_Y + 0.028, sz], [bx, HOP_Y0 - 0.038, sz * 0.82], 0.014, 8);
          outline(strut, lineInk, 38);
          colliders.push(HKP.colliderCapsule(`chalk_strut_${sz < 0 ? 'L' : 'R'}_${bx < 0 ? 'A' : 'B'}`, [bx, WHEEL_Y + 0.028, sz], [bx, HOP_Y0 - 0.038, sz * 0.82], 0.017));
        }
        box(mainG, rustMat, 0, WHEEL_Y, sz, 0.115, 0.018, 0.022, false);
      }
      colliders.push({ id: 'chalk_chassis', shape: 'obb', kind: 'solid', box: [HOP_CX - 0.16, HOP_CX + 0.16, HOP_Y0 - 0.085, HOP_Y0 - 0.010, -0.125, 0.125] });

      // 3) 真实梯形金属漏斗石灰箱（真中空四壁，内可见洁白石灰粉面）
      const funnelH = HOP_Y1 - HOP_Y0;
      const funnelGeo = new T.CylinderGeometry(1, 0.5, funnelH, 4, 1, true);
      funnelGeo.rotateY(Math.PI / 4);
      const funnel = mesh(funnelGeo, paintMat, mainG, true, true);
      funnel.position.set(HOP_CX, (HOP_Y0 + HOP_Y1) * 0.5, 0);
      funnel.scale.set(HOP_TOP_HX * Math.SQRT2, 1, HOP_TOP_HZ * Math.SQRT2);
      outline(funnel, lineInk, 34);
      // 上下口卷边钢框 + 四角斜撑角钢
      box(mainG, steelMat, HOP_CX, HOP_Y1 + 0.008,  HOP_TOP_HZ, HOP_TOP_HX * 2 + 0.024, 0.020, 0.022, true);
      box(mainG, steelMat, HOP_CX, HOP_Y1 + 0.008, -HOP_TOP_HZ, HOP_TOP_HX * 2 + 0.024, 0.020, 0.022, true);
      box(mainG, steelMat, HOP_CX - HOP_TOP_HX, HOP_Y1 + 0.008, 0, 0.022, 0.020, HOP_TOP_HZ * 2 - 0.022, true);
      box(mainG, steelMat, HOP_CX + HOP_TOP_HX, HOP_Y1 + 0.008, 0, 0.022, 0.020, HOP_TOP_HZ * 2 - 0.022, true);
      box(mainG, ironMat, HOP_CX, HOP_Y0 - 0.008,  HOP_BOT_HZ, HOP_BOT_HX * 2 + 0.020, 0.020, 0.022, true);
      box(mainG, ironMat, HOP_CX, HOP_Y0 - 0.008, -HOP_BOT_HZ, HOP_BOT_HX * 2 + 0.020, 0.020, 0.022, true);
      box(mainG, ironMat, HOP_CX - HOP_BOT_HX, HOP_Y0 - 0.008, 0, 0.022, 0.020, HOP_BOT_HZ * 2 - 0.022, true);
      box(mainG, ironMat, HOP_CX + HOP_BOT_HX, HOP_Y0 - 0.008, 0, 0.022, 0.020, HOP_BOT_HZ * 2 - 0.022, true);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const edge = cylinder(mainG, rustMat,
          [HOP_CX + sx * HOP_BOT_HX, HOP_Y0, sz * HOP_BOT_HZ],
          [HOP_CX + sx * HOP_TOP_HX, HOP_Y1, sz * HOP_TOP_HZ], 0.0075, 6);
        outline(edge, lineInk, 38);
      }
      // 漏斗四壁精确碰撞（真中空，顶部开口）
      const tX0 = HOP_CX - HOP_TOP_HX, tX1 = HOP_CX + HOP_TOP_HX;
      const bX0 = HOP_CX - HOP_BOT_HX, bX1 = HOP_CX + HOP_BOT_HX;
      colliders.push(...[
        HKP.colliderQuadObb('chalk_hop_front', [bX0, HOP_Y0, HOP_BOT_HZ], [bX1, HOP_Y0, HOP_BOT_HZ], [tX0, HOP_Y1, HOP_TOP_HZ], [tX1, HOP_Y1, HOP_TOP_HZ], 0.014, { kind: 'solid' }),
        HKP.colliderQuadObb('chalk_hop_back', [bX0, HOP_Y0, -HOP_BOT_HZ], [bX1, HOP_Y0, -HOP_BOT_HZ], [tX0, HOP_Y1, -HOP_TOP_HZ], [tX1, HOP_Y1, -HOP_TOP_HZ], 0.014, { kind: 'solid' }),
        HKP.colliderQuadObb('chalk_hop_left', [bX0, HOP_Y0, HOP_BOT_HZ], [bX0, HOP_Y0, -HOP_BOT_HZ], [tX0, HOP_Y1, HOP_TOP_HZ], [tX0, HOP_Y1, -HOP_TOP_HZ], 0.014, { kind: 'solid' }),
        HKP.colliderQuadObb('chalk_hop_right', [bX1, HOP_Y0, HOP_BOT_HZ], [bX1, HOP_Y0, -HOP_BOT_HZ], [tX1, HOP_Y1, HOP_TOP_HZ], [tX1, HOP_Y1, -HOP_TOP_HZ], 0.014, { kind: 'solid' }),
        { id: 'chalk_hop_bottom', shape: 'obb', kind: 'solid', box: [bX0, bX1, HOP_Y0 - 0.020, HOP_Y0 + 0.004, -HOP_BOT_HZ, HOP_BOT_HZ] }
      ].filter(Boolean));
      // 漏斗内部洁白石灰粉面（严格位于漏斗内壁以内，不穿壁）+ 粉块
      const powder = mesh(new T.SphereGeometry(1, 20, 12), chalkMat, detailG, false, true);
      powder.scale.set(0.132, 0.030, 0.128);
      powder.position.set(HOP_CX, 0.492, 0);
      outline(powder, lineInk, 46);
      const rChalk = _slRng(seed * 31 + 77);
      for (let i = 0; i < 9; i++) {
        const a = rChalk() * TAU, rad = 0.02 + rChalk() * 0.095;
        const clod = mesh(new T.SphereGeometry(0.010 + rChalk() * 0.011, 8, 6), toon(i % 2 ? 0xf6f4ec : 0xe4e0d4, { paint: 'rough', noSnow: true }), detailG, false, true);
        clod.position.set(HOP_CX + Math.cos(a) * rad, 0.512 + rChalk() * 0.012, Math.sin(a) * rad * 0.95);
        clod.scale.y = 0.55;
      }
      // 粉箱顶盖（后铰链揭开约 105°，露出内部石灰粉）+ 前拉扣 + 盖提手
      const lidPivot = group(detailG, HOP_CX + HOP_TOP_HX + 0.012, HOP_Y1 + 0.022, 0, 'chalk_lid');
      lidPivot.rotation.z = -1.86;
      box(lidPivot, paintMat, -HOP_TOP_HX, 0.008, 0, HOP_TOP_HX * 2 + 0.016, 0.016, HOP_TOP_HZ * 2 + 0.026, true);
      box(lidPivot, steelMat, -HOP_TOP_HX, 0.019,  HOP_TOP_HZ + 0.010, HOP_TOP_HX * 2 + 0.020, 0.018, 0.022, true);
      box(lidPivot, steelMat, -HOP_TOP_HX, 0.019, -HOP_TOP_HZ - 0.010, HOP_TOP_HX * 2 + 0.020, 0.018, 0.022, true);
      curve(lidPivot, ironMat, [[-HOP_TOP_HX * 2 + 0.03, 0.020, 0], [-HOP_TOP_HX * 2 + 0.09, 0.042, 0], [-HOP_TOP_HX * 2 + 0.15, 0.020, 0]], 0.008, 10, 6);
      box(lidPivot, rustMat, -0.004, 0.010, 0, 0.030, 0.034, 0.055, true);
      const lidCol = HKP.colliderFromNode(lidPivot, { id: 'chalk_lid', kind: 'solid' });
      if (lidCol) colliders.push(lidCol);
      // 前部可开合拉扣（挂在漏斗前壁上沿）
      box(detailG, ironMat, HOP_CX, HOP_Y1 + 0.014, HOP_TOP_HZ + 0.024, 0.060, 0.040, 0.014, true);
      curve(detailG, rustMat, [[HOP_CX, HOP_Y1 + 0.014, HOP_TOP_HZ + 0.031], [HOP_CX, HOP_Y1 - 0.012, HOP_TOP_HZ + 0.045], [HOP_CX, HOP_Y1 - 0.036, HOP_TOP_HZ + 0.032]], 0.006, 8, 6);

      // 4) 底部出粉滚刷 + 可调拉杆
      box(mainG, ironMat, HOP_CX, HOP_Y0 - 0.018, 0, 0.19, 0.020, 0.20, true);
      const brush = mesh(new T.CylinderGeometry(0.035, 0.035, 0.185, 18, 1, false), chalkMat, detailG, true, true);
      brush.rotation.x = Math.PI * 0.5;
      brush.position.set(HOP_CX, HOP_Y0 - 0.050, 0);
      outline(brush, lineInk, 42);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const bristle = box(detailG, toon(0xe8e2d2, { paint: 'rough', noSnow: true }), HOP_CX + Math.cos(a) * 0.036, HOP_Y0 - 0.050 + Math.sin(a) * 0.036, 0, 0.012, 0.012, 0.19, false);
        bristle.rotation.z = a;
      }
      colliders.push(HKP.colliderCylinder('chalk_brush', [HOP_CX, HOP_Y0 - 0.050, -0.095], [HOP_CX, HOP_Y0 - 0.050, 0.095], 0.040));
      // 出粉调节拉杆（沿右侧延伸至推把下方的球头手柄）
      const rodPts = [
        [HOP_CX + 0.10, HOP_Y0 - 0.030, 0.155],
        [-0.06, 0.34, 0.185],
        [-0.22, 0.50, 0.185],
        [-0.34, 0.64, 0.185],
      ];
      curve(detailG, steelMat, rodPts, 0.008, 16, 7);
      const rodKnob = mesh(new T.SphereGeometry(0.024, 12, 10), rubberMat, detailG, true, true);
      rodKnob.position.set(-0.345, 0.648, 0.185);
      outline(rodKnob, lineInk, 38);
      box(detailG, ironMat, -0.04, 0.315, 0.170, 0.035, 0.06, 0.035, true);
      box(detailG, ironMat, -0.205, 0.485, 0.170, 0.035, 0.06, 0.035, true);
      colliders.push(...HKP.colliderFromCurve(rodPts, 0.012, { id: 'chalk_rod', segments: 3 }));

      // 5) 弧形双管推把（带黑色橡胶握把套 + 横梁 + 防滑环纹）
      const hz = 0.135;
      for (const sz of [-hz, hz]) {
        const hPts = [
          [-0.085, 0.320, sz],
          [-0.220, 0.450, sz],
          [-0.360, 0.660, sz],
          [-0.425, 0.862, sz],
        ];
        const tube = curve(mainG, paintSideMat, hPts, 0.014, 18, 8);
        outline(tube, lineInk, 40);
        colliders.push(...HKP.colliderFromCurve(hPts, 0.017, { id: `chalk_handle_${sz < 0 ? 'L' : 'R'}`, segments: 3 }));
      }
      const topBarPts = [[-0.425, 0.868, -0.158], [-0.425, 0.868, 0.0], [-0.425, 0.868, 0.158]];
      curve(mainG, paintSideMat, topBarPts, 0.015, 14, 8);
      const grip = cylinder(detailG, rubberMat, [-0.425, 0.868, -0.118], [-0.425, 0.868, 0.118], 0.021, 14);
      outline(grip, lineInk, 40);
      for (let i = -3; i <= 3; i++) {
        const ring = torus(detailG, toon(0x16191a, { paint: 'rough', noSnow: true }), -0.425, 0.868, i * 0.032, 0.021, 0.004, 16);
        ring.rotation.x = Math.PI * 0.5;
      }
      colliders.push(HKP.colliderCapsule('chalk_topbar', [-0.425, 0.868, -0.158], [-0.425, 0.868, 0.158], 0.022));

    } else if (variant === 'volleyball') {
      root.userData.hkPortable = true;
      root.userData.muStatic = 0.22;
      root.userData.muKinetic = 0.12;
      _buildVolleyballMesh(mainG, { x: 0, y: 0.135, z: 0, radius: 0.135, seed: seed + 7, tier });
      colliders.push(HKP.colliderSphere('volleyball', [0, 0.135, 0], 0.137));
    } else {
      root.userData.hkPortable = true;
      root.userData.muStatic = 0.35;
      root.userData.muKinetic = 0.22;
      const colMap = { red: 0xc44234, blue: 0x3b6b92, yellow: 0xdcb448, green: 0x3f8a5a };
      const colHex = colMap[opts.batonColor] || colMap.red;
      const batonR = 0.019;
      _buildRelayBatonMesh(mainG, { x: 0, y: batonR + 0.002, z: 0, length: 0.300, radius: batonR, colorHex: colHex, seed: seed + 11, tier });
      colliders.push(HKP.colliderCapsule('relay_baton', [-0.150, batonR + 0.002, 0], [0.150, batonR + 0.002, 0], batonR + 0.002));
    }

    HKP.bindColliders(root, colliders);
    _slTag(root, 'campusSportsGear', variant, tier, { seed, weathering, portable: !!root.userData.hkPortable });
    return HKP.finalizeProp(root, { main: mainG, detail: detailG }, 'station_campus/campusSportsGear', seed, weathering);
  }

  HKP.registerPack({
  "id": "station_campus",
  "label": "车站与校园设施单体包",
  "description": "车站月台与分校校园专有单体设施：校园公告栏、双面时钟塔、投币闸机与售票机、广播号角、驾驶操纵台",
  "defaultEnabled": true,
  "items": [
    {
      "id": "noticeBoard",
      "fnName": "buildNoticeBoard",
      "label": "昭和木质公告栏",
      "mountType": "ground",
      "variants": [
        "school",
        "town"
      ],
      "parts": [
        "base",
        "posts",
        "board",
        "roof",
        "notices"
      ]
    },
    {
      "id": "schoolClockTower",
      "fnName": "buildSchoolClockTower",
      "label": "校庭双面机械时钟塔",
      "mountType": "ground",
      "variants": [
        "campusClock"
      ],
      "parts": [
        "plinth",
        "column",
        "housing",
        "dials",
        "glass"
      ]
    },
    {
      "id": "stationGateAndTicket",
      "fnName": "buildStationGateAndTicket",
      "label": "地下铁改札闸机与售票机",
      "mountType": "ground",
      "variants": [
        "ticketGate",
        "ticketMachine"
      ],
      "parts": [
        "base",
        "chassis",
        "topPanel",
        "flaps",
        "indicator"
      ]
    },
    {
      "id": "paHornSpeaker",
      "fnName": "buildPaHornSpeaker",
      "label": "昭和广播号角与防灾电线杆",
      "mountType": "ground",
      "variantMountTypes": { "wallHorn": "wall", "parkPole": "ground" },
      "variants": [
        "wallHorn",
        "parkPole"
      ],
      "parts": [
        "base",
        "pole",
        "controlBox",
        "solar",
        "horns"
      ]
    },
    {
      "id": "trainControlDesk",
      "fnName": "buildTrainControlDesk",
      "label": "昭和地下铁驾驶操纵台",
      "mountType": "ground",
      "variants": [
        "subwayCab"
      ],
      "parts": [
        "console",
        "gauges",
        "throttle",
        "brake",
        "stool"
      ]
    },
    {
      "id": "campusStationery",
      "fnName": "buildCampusStationery",
      "label": "教职员室与教室便携文具餐具组",
      "mountType": "surface",
      "variants": [
        "teacupSaucer",
        "penCup",
        "deskCalendar",
        "lessonLedger",
        "schoolTextbook"
      ],
      "parts": [
        "body",
        "detail"
      ]
    },
    {
      "id": "uwabakiShoes",
      "fnName": "buildUwabakiShoes",
      "label": "高精日式校园室内鞋（上履き）",
      "mountType": "ground",
      "variants": [
        "redToe",
        "blueToe"
      ],
      "parts": [
        "sole",
        "upper",
        "strap"
      ]
    },
    {
      "id": "sportsEquipmentBox",
      "fnName": "buildSportsEquipmentBox",
      "label": "真中空可开合昭和小学体育用具箱",
      "mountType": "ground",
      "variants": [
        "schoolChest"
      ],
      "parts": [
        "hull",
        "hardware",
        "contents",
        "lid"
      ]
    },
    {
      "id": "campusSportsGear",
      "fnName": "buildCampusSportsGear",
      "label": "操场体育器材组（石灰划线车 / 排球 / 接力棒）",
      "mountType": "ground",
      "variants": [
        "chalkLineCart",
        "volleyball",
        "relayBaton"
      ],
      "parts": [
        "main",
        "detail"
      ]
    }
  ]
}, {
    buildNoticeBoard, buildSchoolClockTower, buildStationGateAndTicket, buildPaHornSpeaker, buildTrainControlDesk,
    buildCampusStationery, buildUwabakiShoes, buildSportsEquipmentBox, buildCampusSportsGear
  });
})();
