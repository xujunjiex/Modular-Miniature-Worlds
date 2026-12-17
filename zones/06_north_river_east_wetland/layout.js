// [SOURCE_SLICE L16420..L23552]
// ============================================================================
// [北侧水岸、西北里山与大跨度跨河断桥]
// 范围：x ∈ [-19.25, +19.50], z ∈ [-19.25, -7.25], 基底 y = -4.75
// 严格按融合设计图构建：
//   A) 东侧同轴跨河钢桁架桥 (railX = 16.90, y = 5.30, 笔直跨公路+跨河)
//   B) 东西向滨河公路 + T字路口 (z: -7.25 .. -12.80, y = 0.055)
//   C) 昭和阶梯堤岸 + 下层滨水栈台 + 东西流向「ひかり川」(waterY = -2.15)
//   D) 西北里山缓坡与青苔乱石河岸 (x: -19.25 .. -7.25, 无缝接 westTerrainY)
// ============================================================================
(function buildNorthWhitebox() {
  const { WP, sculptedRock, westCoreMat, westLeafMat, pineGreen, bushGreen, susukiBladeCol, susukiPlumeCol, flowerCols, unitIco } = window.__westKit;
  const northScene = group(world, 0, 0, 0, '北侧水岸、西北里山与跨河断桥_静态');
  const northDynamic = group(world, 0, 0, 0, '北侧水岸动态、水体Shader与交互');
  staticRoots.push(northScene);

  // 定制日式动漫铁桥桁架纹理（铆接焊缝 + 沿边缘/雨水流痕自然分布的红褐锈蚀，告别迷彩斑点感！）
  const trussTex = imageTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#57736a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4c675f'; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 26, w, 26);
    g.fillStyle = '#628076'; g.fillRect(0, 28, w, 16);
    g.fillStyle = '#394f49'; g.fillRect(0, 22, w, 3); g.fillRect(0, h - 28, w, 3);
    for (let rx = 14; rx < w; rx += 28) {
      g.fillStyle = '#3d544d'; g.beginPath(); g.arc(rx, 12, 3.2, 0, TAU); g.fill();
      g.fillStyle = '#79998e'; g.beginPath(); g.arc(rx - 1, 11, 1.4, 0, TAU); g.fill();
      g.fillStyle = '#3d544d'; g.beginPath(); g.arc(rx, h - 14, 3.2, 0, TAU); g.fill();
    }
    for (let i = 0; i < 22; i++) {
      const rx = (i * 47 + 13) % w;
      const len = 24 + ((i * 29) % 72);
      const rw = 3 + (i % 4) * 2;
      const grad = g.createLinearGradient(0, 20, 0, 20 + len);
      grad.addColorStop(0, 'rgba(138, 70, 44, 0.85)');
      grad.addColorStop(0.55, 'rgba(122, 62, 40, 0.45)');
      grad.addColorStop(1, 'rgba(110, 58, 38, 0.0)');
      g.fillStyle = grad;
      g.fillRect(rx, 20, rw, len);
    }
    for (let i = 0; i < 16; i++) {
      const bx = (i * 53 + 7) % w, bw = 12 + (i % 4) * 9, bh = 8 + (i % 3) * 6;
      g.fillStyle = i % 2 ? 'rgba(132, 66, 42, 0.72)' : 'rgba(104, 52, 36, 0.58)';
      g.fillRect(bx, h - 26 - (i % 5) * 3, bw, bh);
    }
  });
  trussTex.wrapS = trussTex.wrapT = T.RepeatWrapping;
  trussTex.repeat.set(2, 1);
  // 精修统一材质表
  const WB = {
    truss:       new T.MeshToonMaterial({ map: trussTex, gradientMap: toonRamp }),
    trussRust:   toon(0x884831, { paint: 'rust',   noSnow: true }),
    bikeFrame:   toon(0x588292, { paint: 'plain',  noSnow: true }),
    bikeDark:    toon(0x3a3e40, { paint: 'plain',  noSnow: true }),
    riverBed:    toon(0xffffff, { paint: 'soil',   vertices: true, noSnow: true, side: T.DoubleSide }),
    pipeInner:   toon(0x6e7370, { paint: 'cement', noSnow: true, side: T.DoubleSide }),
    floodWater:  new T.MeshBasicMaterial({ color: 0x4ca6ab, transparent: true, opacity: 0.54, side: T.DoubleSide }),
    seepStream:  new T.MeshBasicMaterial({ color: 0xa6e8e8, transparent: true, opacity: 0.52, side: T.DoubleSide }),
    lampBulb:    new T.MeshBasicMaterial({ color: 0xffe4a0 }),
    warnAmber:   new T.MeshBasicMaterial({ color: 0xffb347 }),
    busBoxGlow:  new T.MeshBasicMaterial({ color: 0xfef2cf }),
    lanternGlow: new T.MeshBasicMaterial({ color: 0xffd27a }),
    culvertGlow: new T.MeshBasicMaterial({ color: 0xbcead8 }),
    mirrorFace:  new T.MeshPhongMaterial({ color: 0xdbe8ec, shininess: 110, specular: 0xffffff }),
    duckBody:    toon(0x8e7c64, { paint: 'plain', noSnow: true }),
    duckWing:    toon(0x695a48, { paint: 'plain', noSnow: true }),
    duckBreast:  toon(0x6d4738, { paint: 'plain', noSnow: true }),
    duckHead:    toon(0x235c44, { paint: 'plain', noSnow: true }),
    duckNeckRing:toon(0xf4f2ea, { paint: 'plain', noSnow: true }),
    duckBeak:    toon(0xd9a13b, { paint: 'plain', noSnow: true }),
    duckFoot:    toon(0xd27834, { paint: 'plain', noSnow: true }),
    kingfisher:  toon(0x288bb2, { paint: 'plain', noSnow: true }),
    kfBelly:     toon(0xd97b38, { paint: 'plain', noSnow: true }),
    egretWhite:  toon(0xf4f2ea, { paint: 'plain', noSnow: true }),
    signBlue:    toon(0x3a6484, { paint: 'rust',  noSnow: true }),
    buoyWhite:   toon(0xf2efe6, { paint: 'plain', noSnow: true }),
  };

  function makeNorthSignTex(title, sub, bg, fg, accent) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = fg; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, 128, 48);
    ctx.font = 'bold 22px sans-serif'; ctx.fillStyle = accent;
    ctx.fillText(sub, 128, 90);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    return new T.MeshBasicMaterial({ map: tex });
  }
  const busBoardMat  = makeNorthSignTex('ひかり川前', '港南駅 方面  07:15', '#f6efe0', '#2a4640', '#3d7c6b');

  function smoothstep(e0, e1, v) {
    const t = clamp((v - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // ---------- 0. 统一微缩底座 & 可变河道水位 ----------
  const xMin = -19.25, xMax = 19.50, zSouth = -7.25, zNorth = -34.75;
  const fullW = xMax - xMin; // 38.75
  const fullCX = (xMin + xMax) * 0.5; // +0.125
  const fullD = zSouth - zNorth; // 27.50
  const bedY = -3.65;
  let curWaterY = -2.15;

  box(northScene, M.base, fullCX, -4.575, (zSouth + zNorth) * 0.5, fullW, 0.35, fullD, true);

  // ---------- 1. B区：精修东西向滨河公路（精准绕开紧凑圆形排水涵管 r=0.625m！） ----------
  const roadW = xMax - (-7.25); // 26.75
  const roadCX = (-7.25 + xMax) * 0.5; // +6.125
  const culX = 11.40, culR = 0.625, culFloorY = -2.95, culCenterY = culFloorY + culR, culTopY = culFloorY + culR * 2; // 1.25m 紧凑圆形管！
  const culSlotHW = culR + 0.04;

  // 路基土体（绕开圆形涵管矩形槽位，再由圆孔端墙与圆柱筒体严密包覆！）
  box(northScene, M.soil, (-7.25 + (culX - culSlotHW)) * 0.5, -2.21, -11.33, (culX - culSlotHW) - (-7.25), 4.38, 8.04, true);
  box(northScene, M.soil, ((culX + culSlotHW) + xMax) * 0.5,  -2.21, -11.33, xMax - (culX + culSlotHW),    4.38, 8.04, true);
  box(northScene, M.soil, culX, (culTopY + (-0.02)) * 0.5,    -11.33, culSlotHW * 2, (-0.02) - culTopY, 8.04, true);
  box(northScene, M.soil, culX, (-4.40 + culFloorY) * 0.5,    -11.33, culSlotHW * 2, culFloorY - (-4.40), 8.04, true);

  // [v58 精雕级全 3D 公路、日式井盖、阶梯碎石剥落坑、细节底土与零穿模昭和人行道]
  const _R57 = (() => {
    const mkRng = (seed) => {
      let s = (Math.abs(Math.floor(seed)) * 9973 + 137) % 2147483647;
      if (s <= 0) s = 137;
      return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    };
    const hash2 = (ix, iz) => {
      const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    };
    const noise2 = (x, z) => {
      const ix = Math.floor(x), iz = Math.floor(z);
      const fx = x - ix, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
      const a = hash2(ix, iz), b = hash2(ix + 1, iz);
      const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
      return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uz;
    };
    const fbm2 = (x, z) => noise2(x, z) * 0.56 + noise2(x * 2.13 + 7.3, z * 2.13 - 4.1) * 0.30 + noise2(x * 4.7 - 2.9, z * 4.7 + 9.2) * 0.14;

    const mats = {
      roadSculpt: new T.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp }),
      craterBed:  new T.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, flatShading: true }),
      asphaltLip: toon(0x616c69, { paint: 'rough' }),
      binderStep: toon(0x3c4140, { paint: 'rough' }),
      asphaltDk:  toon(0x4b5352, { paint: 'rough' }),
      aggLight:   toon(0x9a9c94, { paint: 'rough' }),
      aggEarth:   toon(0x7c7262, { paint: 'rough' }),
      mortarDust: toon(0x8c887b, { paint: 'rough' }),
      soilClod:   toon(0x5a5143, { paint: 'rough' }),
      drainWell:  toon(0x191d1c, { paint: 'rough' }),
      gutter:     toon(0xb8bdb3, { paint: 'concrete' }),
      grateBar:   toon(0x586264, { paint: 'metal' }),
      mhFrame:    toon(0x363b3c, { paint: 'metal' }),
      mhLid:      toon(0x495052, { paint: 'metal' }),
      mhRib:      toon(0x5e6668, { paint: 'metal' }),
      mhHole:     toon(0x1b1e1f, { paint: 'rough' }),
      crackCore:  toon(0x2d3230, { paint: 'rough' }),
      crackEdge:  toon(0x474f4d, { paint: 'rough' }),
      tactBase:   toon(0xc49830, { paint: 'tile' }),
      tactWear:   toon(0xa88c48, { paint: 'tile' }),
      tactCollar: toon(0x7a5c16, { paint: 'tile' }),
      tactTop:    toon(0xfbf1c8, { paint: 'tile' }),
      showa: [
        toon(0xc8cabd, { paint: 'tile' }),
        toon(0xbcc1b6, { paint: 'tile' }),
        toon(0xc5c3b4, { paint: 'tile' }),
        toon(0xb2bab0, { paint: 'tile' }),
        toon(0xcbc7b6, { paint: 'tile' }),
      ],
    };
    const rwCols = [new T.Color(0x4b7036), new T.Color(0x618742), new T.Color(0x7c944c), new T.Color(0x8e864c)];

    const distToSeg = (px, pz, ax, az, bx, bz) => {
      const vx = bx - ax, vz = bz - az;
      const l2 = vx * vx + vz * vz || 1e-9;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
      const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
      return { d: Math.hypot(dx, dz), t };
    };

    const makeCrackBranch = (x0, z0, angle, totalLen, steps, jitter, wStart, dStart, seed) => {
      const rn = mkRng(seed);
      const pts = [[x0, z0]];
      let cx = x0, cz = z0, ang = angle;
      const segLen = totalLen / steps;
      for (let i = 1; i <= steps; i++) {
        ang += (rn() - 0.5) * jitter;
        cx += Math.cos(ang) * segLen;
        cz += Math.sin(ang) * segLen;
        pts.push([cx, cz]);
      }
      const segs = [];
      for (let i = 0; i < pts.length - 1; i++) {
        segs.push({ ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1], u0: i / steps, u1: (i + 1) / steps, wStart, dStart });
      }
      return { pts, segs };
    };

    // 井盖边缘弧形贴边短裂（真实环形沉降应力裂，绝非左右对称八字胡！）
    const makeManholeArcCrack = (mx, mz, r, a0, a1, steps, wStart, seed) => {
      const rn = mkRng(seed);
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = a0 + (a1 - a0) * t;
        const rr = r + (rn() - 0.5) * 0.035;
        pts.push([mx + Math.cos(a) * rr, mz + Math.sin(a) * rr]);
      }
      const segs = [];
      for (let i = 0; i < pts.length - 1; i++) {
        segs.push({ ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1], u0: i / steps, u1: (i + 1) / steps, wStart, dStart: 0.012 });
      }
      return { pts, segs };
    };

    // 紧凑防穿模 3D 细草簇（支持指定偏向角 leanAngle，避免叶片插进邻近砖块！）
    const addWeedTuft = (wx, wy, wz, sc, seed, buf, leanAngle = null) => {
      const cnt = 3 + (seed % 3);
      for (let i = 0; i < cnt; i++) {
        const a = leanAngle !== null
          ? (leanAngle + (i - (cnt - 1) * 0.5) * 0.55)
          : ((i / cnt) * TAU + seed * 0.91);
        const r0 = 0.008 + (i % 2) * 0.010;
        const len = (0.055 + ((seed + i * 3) % 4) * 0.018) * sc;
        const orig = V(wx + Math.cos(a) * r0, wy, wz + Math.sin(a) * r0);
        const tip  = V(orig.x + Math.cos(a) * len * 0.45, wy + len * (0.85 + (i % 3) * 0.10), orig.z + Math.sin(a) * len * 0.45);
        leaf(buf, orig, tip, 0.016 * sc, rwCols[(seed + i) % 4], UP, 'point');
      }
    };

    // 精细 3D 日式昭和铸铁井盖（外承口圈 + 4 锁紧耳座 + 3 道立体防滑同心环 + 8 条径向加强肋 + 2 个暗色撬棍孔 + 菱形中心徽记）
    const buildDetailedManhole3D = (parent, mx, mz, evalY) => {
      const my = evalY(mx, mz);
      const g = group(parent, mx, my, mz, '昭和铸铁井盖');
      // 外承口铸铁圈 + 微微锈边
      cylinder(g, mats.mhFrame, [0, -0.014, 0], [0, 0.005, 0], 0.375, 24);
      torus(g, M.rust, 0, 0.0045, 0, 0.355, 0.011, 24).rotation.x = Math.PI / 2;
      // 4 颗外圈锁紧耳座
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI * 0.5) + 0.38;
        const lug = box(g, mats.mhFrame, Math.cos(a) * 0.355, 0.004, Math.sin(a) * 0.355, 0.055, 0.011, 0.036, true);
        lug.rotation.y = -a;
      }
      // 主铸铁盖板（略微内嵌 1mm 层次感）
      cylinder(g, mats.mhLid, [0, -0.008, 0], [0, 0.007, 0], 0.328, 24);
      // 3 道立体防滑同心环
      for (const rr of [0.265, 0.180, 0.095]) {
        torus(g, mats.mhRib, 0, 0.0085, 0, rr, 0.0075, 20).rotation.x = Math.PI / 2;
      }
      // 8 条径向加强肋（仅在外环与内环之间）
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rib = box(g, mats.mhRib, Math.cos(a) * 0.185, 0.0085, Math.sin(a) * 0.185, 0.175, 0.006, 0.015, true);
        rib.rotation.y = -a;
      }
      // 中央昭和菱形市徽凸台 + 2 个深色暗凹撬棍孔
      const crest = box(g, mats.mhRib, 0, 0.0095, 0, 0.072, 0.007, 0.072, true);
      crest.rotation.y = Math.PI * 0.25;
      for (const sx of [-0.225, 0.225]) {
        box(g, mats.mhHole, sx, 0.0078, 0, 0.032, 0.005, 0.020, false);
      }
    };

    // 构建高密顶点着色雕塑 3D 公路网格（保持干净昭和沥青质感，不再把坑洞画成模糊棕渐变！）
    // 计算不规则非对称破损坑洞的连续轮廓场（无同心套娃、无模糊晕染、真正下挖物理坑槽！）
    const evalPotholeShape = (lx, lz, p) => {
      if (!p._harm) {
        const rn = mkRng(p.seed * 19 + 5);
        p._harm = {
          p1: rn() * TAU, p2: rn() * TAU, p3: rn() * TAU, p4: rn() * TAU, p5: rn() * TAU,
          steepAng: (p.steepAng !== undefined) ? p.steepAng : (rn() * TAU),
        };
      }
      const h = p._harm;
      const nx = lx / p.rx, nz = lz / p.rz;
      const dist = Math.hypot(nx, nz);
      const ang = Math.atan2(nz, nx);
      // 真实沥青不规则大块崩裂轮廓（多谐波非对称折角，告别机械星芒）
      const rEdge = 0.88
        + 0.14 * Math.cos(ang * 2 + h.p1)
        + 0.11 * Math.sin(ang * 3 + h.p2)
        + 0.08 * Math.cos(ang * 5 + h.p3)
        + 0.05 * Math.sin(ang * 7 + h.p4)
        + 0.03 * Math.cos(ang * 11 + h.p5);
      const steep = 0.5 + 0.5 * Math.cos(ang - h.steepAng);
      return { dist, rEdge, steep, ang };
    };

    const buildSculptedRoadMesh = (parent, x0, x1, zN, zS, nx, nz, crackSegs, potholes = []) => {
      const zMid = (zN + zS) * 0.5;
      const halfZ = (zS - zN) * 0.5;
      const cBase = new T.Color(0x636e6b);
      const cTire = new T.Color(0x707a76);
      const cDust = new T.Color(0x827c6b);
      const cSag  = new T.Color(0x4b5250);
      const tmpC  = new T.Color();

      const evalRoad = (x, z) => {
        const zn = (z - zMid) / halfZ;
        const crown = (1 - zn * zn) * 0.012;
        const nCoarse = fbm2(x * 0.24, z * 0.32);
        const nFine   = fbm2(x * 1.15 + 11.4, z * 1.15 - 6.2);
        let y = 0.052 + crown + (nCoarse - 0.5) * 0.005 + (nFine - 0.5) * 0.0025;

        const rut1 = Math.exp(-Math.pow((z - (-12.68)) / 0.42, 2));
        const rut2 = Math.exp(-Math.pow((z - (-10.46)) / 0.42, 2));
        const rutK = Math.min(1, rut1 + rut2);
        y -= rutK * 0.0035;

        tmpC.copy(cBase);
        const shade = (nCoarse - 0.5) * 0.09 + (nFine - 0.5) * 0.05;
        tmpC.r = Math.max(0, Math.min(1, tmpC.r + shade));
        tmpC.g = Math.max(0, Math.min(1, tmpC.g + shade));
        tmpC.b = Math.max(0, Math.min(1, tmpC.b + shade * 0.9));
        if (rutK > 0.05) tmpC.lerp(cTire, rutK * 0.34);

        const edgeDist = 1 - Math.abs(zn);
        const dustK = Math.max(0, 1 - edgeDist / 0.24);
        if (dustK > 0) {
          const dk = dustK * dustK * (0.35 + nFine * 0.45);
          tmpC.lerp(cDust, Math.min(0.60, dk));
        }

        let maxSag = 0;
        for (let i = 0; i < crackSegs.length; i++) {
          const s = crackSegs[i];
          if (x < Math.min(s.ax, s.bx) - 0.22 || x > Math.max(s.ax, s.bx) + 0.22) continue;
          if (z < Math.min(s.az, s.bz) - 0.22 || z > Math.max(s.az, s.bz) + 0.22) continue;
          const res = distToSeg(x, z, s.ax, s.az, s.bx, s.bz);
          const u = s.u0 + (s.u1 - s.u0) * res.t;
          const taper = Math.max(0, 1 - u * 0.88);
          const hw = s.wStart * (0.4 + taper * 0.6);
          if (res.d < hw) {
            const k = Math.pow(1 - res.d / hw, 1.8) * taper;
            if (k > maxSag) maxSag = k;
          }
        }
        if (maxSag > 0) {
          y -= maxSag * 0.005;
          tmpC.lerp(cSag, maxSag * 0.14);
        }
        return { y, r: tmpC.r, g: tmpC.g, b: tmpC.b };
      };

      const isInsideCutout = (x, z) => {
        for (let pi = 0; pi < potholes.length; pi++) {
          const p = potholes[pi];
          const dx = x - p.cx, dz = z - p.cz;
          const maxR = Math.max(p.rx, p.rz) * 1.35;
          if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
          const cR = Math.cos(-(p.rotY || 0)), sR = Math.sin(-(p.rotY || 0));
          const sh = evalPotholeShape(dx * cR - dz * sR, dx * sR + dz * cR, p);
          if (sh.dist < sh.rEdge * 1.16) return true;
        }
        return false;
      };

      const pos = [], col = [], idx = [];
      for (let iz = 0; iz <= nz; iz++) {
        const z = zN + (zS - zN) * (iz / nz);
        for (let ix = 0; ix <= nx; ix++) {
          const x = x0 + (x1 - x0) * (ix / nx);
          const ev = evalRoad(x, z);
          pos.push(x, ev.y, z);
          col.push(ev.r, ev.g, ev.b);
        }
      }
      const stride = nx + 1;
      for (let iz = 0; iz < nz; iz++) {
        const zc = zN + (zS - zN) * ((iz + 0.5) / nz);
        for (let ix = 0; ix < nx; ix++) {
          const xc = x0 + (x1 - x0) * ((ix + 0.5) / nx);
          // 真正物理镂空坑洞内部三角面，使凹坑深处真正低于主路面且绝不穿模！
          if (isInsideCutout(xc, zc)) continue;
          const a = iz * stride + ix, b = a + 1, c = a + stride, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = mesh(geo, mats.roadSculpt, parent, false, true);
      m.userData.noMerge = true;
      return { mesh: m, evalY: (x, z) => evalRoad(x, z).y, evalFull: evalRoad };
    };

    // 纯 3D 真镂空下凹物理坑槽：与主路面同材质同顶点色无缝衔接的锐利锯齿坑口 + 非对称深暗沥青撕裂立壁 + 低饱和碎石骨料真凹坑底 + 半埋碎块
    const buildMaster3DSpallCrater = (parent, p, evalY, weedBuf, aggDk, aggLt, aggEa, evalFull) => {
      const rn = mkRng(p.seed * 31 + 11);
      const rotC = Math.cos(p.rotY || 0), rotS = Math.sin(p.rotY || 0);
      const toWorld = (lx, lz) => [p.cx + lx * rotC - lz * rotS, p.cz + lx * rotS + lz * rotC];
      const evalSurf = evalFull || ((x, z) => ({ y: evalY(x, z), r: 0.39, g: 0.43, b: 0.42 }));

      // 采样 32 个锐利不规则坑口顶点（非对称多谐波 + 局部小崩缺，彻底告别模糊晕染与同心爆炸贴纸！）
      const N = 32;
      const rimPts = [];
      const outerPts = [];
      const botPts = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU;
        const sh = evalPotholeShape(Math.cos(a) * p.rx, Math.sin(a) * p.rz, p);
        const chip = 1 + (rn() - 0.5) * 0.08;
        const rRim = sh.rEdge * chip;
        const lx = Math.cos(a) * p.rx * rRim;
        const lz = Math.sin(a) * p.rz * rRim;
        const [wx, wz] = toWorld(lx, lz);
        const sf = evalSurf(wx, wz);

        // 外接围裙圈（覆盖网格镂空锯齿，严格取主路面原顶点色与原法线，零贴边色差！）
        const rOut = Math.max(rRim + 0.38, sh.rEdge * 1.40);
        const [ox, oz] = toWorld(Math.cos(a) * p.rx * rOut, Math.sin(a) * p.rz * rOut);
        const osf = evalSurf(ox, oz);

        // 非对称内壁底缘：一侧陡峭近乎垂直(收窄8%)深达 -4.6cm，另一侧缓坡剥落(收窄24%)深 -2.6cm，完全不平行、绝非同心套娃！
        const wallDepth = 0.028 + sh.steep * 0.020;
        const botInset = 0.76 + sh.steep * 0.16 + (rn() - 0.5) * 0.05;
        const [bx, bz] = toWorld(lx * botInset, lz * botInset);
        const bY = sf.y - wallDepth;

        rimPts.push({ x: wx, y: sf.y, z: wz, r: sf.r, g: sf.g, b: sf.b, steep: sh.steep, lx, lz });
        outerPts.push({ x: ox, y: osf.y + 0.0006, z: oz, r: osf.r, g: osf.g, b: osf.b });
        botPts.push({ x: bx, y: bY, z: bz, depth: wallDepth, steep: sh.steep });
      }

      // 1) 无缝沥青坑口围裙（与主路面共享 mats.roadSculpt 材质 + 精确原顶点色，外缘 100% 隐形融入柏油，内缘形成刀切般锐利锯齿坑口！）
      const apPos = [], apCol = [], apIdx = [];
      for (let i = 0; i < N; i++) {
        const o = outerPts[i], r = rimPts[i];
        apPos.push(o.x, o.y, o.z, r.x, r.y + 0.0005, r.z);
        // 坑口极细微 2% 压暗，保持与主路面完全无缝
        apCol.push(o.r, o.g, o.b, r.r * 0.94, r.g * 0.94, r.b * 0.94);
      }
      for (let i = 0; i < N; i++) {
        const i2 = (i + 1) % N;
        const a = i * 2, b = i * 2 + 1, c = i2 * 2, d = i2 * 2 + 1;
        apIdx.push(a, c, b, b, c, d);
      }
      const apGeo = new T.BufferGeometry();
      apGeo.setAttribute('position', new T.Float32BufferAttribute(apPos, 3));
      apGeo.setAttribute('color', new T.Float32BufferAttribute(apCol, 3));
      apGeo.setIndex(apIdx);
      apGeo.computeVertexNormals();
      const apMat = mats.roadSculpt.clone(); apMat.side = T.DoubleSide;  const apM = mesh(apGeo, apMat, parent, false, true);
      apM.userData.noMerge = true;

      // 2) 真实 3D 沥青断裂内立壁（从锐利坑口向下陡降 2.8~4.8cm，flatShading 呈现真实撕裂断面受光与背阴暗面！）
      const wPos = [], wCol = [], wIdx = [];
      const cLipTop = new T.Color(0x3a403f), cLipBot = new T.Color(0x212524), cSpallSlope = new T.Color(0x4d504a);
      const tc = new T.Color();
      for (let i = 0; i < N; i++) {
        const i2 = (i + 1) % N;
        const r0 = rimPts[i], r1 = rimPts[i2], b0 = botPts[i], b1 = botPts[i2];
        const baseV = wPos.length / 3;
        wPos.push(r0.x, r0.y + 0.0005, r0.z, b0.x, b0.y, b0.z, r1.x, r1.y + 0.0005, r1.z, b1.x, b1.y, b1.z);
        const topC = tc.copy(r0.steep > 0.45 ? cLipTop : cSpallSlope);
        const botC = new T.Color().copy(r0.steep > 0.45 ? cLipBot : cLipTop);
        wCol.push(topC.r, topC.g, topC.b, botC.r, botC.g, botC.b, topC.r, topC.g, topC.b, botC.r, botC.g, botC.b);
        wIdx.push(baseV, baseV + 1, baseV + 2, baseV + 2, baseV + 1, baseV + 3);
      }
      const wGeo = new T.BufferGeometry();
      wGeo.setAttribute('position', new T.Float32BufferAttribute(wPos, 3));
      wGeo.setAttribute('color', new T.Float32BufferAttribute(wCol, 3));
      wGeo.setIndex(wIdx);
      wGeo.computeVertexNormals();
      const wM = mesh(wGeo, mats.craterBed, parent, false, true); wM.material = mats.craterBed.clone(); wM.material.side = T.DoubleSide;
      wM.userData.noMerge = true;

      // 3) 真正下凹 -4cm 的无极点网格化压实碎石基床（14×10 不规则方格网裁切并缝合到 botPts，绝无星芒中心极点，绝无扁平卡纸片！）
      const toVecs = (arr, cw) => {
        const vs = arr.map(([x, z]) => new T.Vector2(x, -z));
        if (T.ShapeUtils.isClockWise(vs) !== cw) vs.reverse();
        return vs;
      };
      const baseCenterY = evalY(p.cx, p.cz) - 0.040;
      const bedShape = new T.Shape(toVecs(botPts.map(b => [b.x - p.cx, b.z - p.cz]), false));
      const bedGeo = new T.ShapeGeometry(bedShape, 1);
      bedGeo.rotateX(-Math.PI / 2);
      // 细分碎石坑底并加入真实粗糙骨料微起伏与低饱和级配碎石顶点色
      const bPosAttr = bedGeo.attributes.position;
      const bColArr = new Float32Array(bPosAttr.count * 3);
      const cGrv1 = new T.Color(0x635f56), cGrv2 = new T.Color(0x4e4b44), cGrv3 = new T.Color(0x726d62);
      for (let i = 0; i < bPosAttr.count; i++) {
        const vx = bPosAttr.getX(i), vz = bPosAttr.getZ(i);
        const wx = p.cx + vx, wz = p.cz + vz;
        const n1 = fbm2(wx * 4.2 + p.seed, wz * 4.2 - p.seed);
        const n2 = fbm2(wx * 9.5 - p.seed, wz * 9.5 + p.seed);
        bPosAttr.setY(i, baseCenterY + (n1 - 0.5) * 0.008 + (n2 - 0.5) * 0.004);
        tc.copy(cGrv2).lerp(cGrv1, n1 * 0.8 + 0.1).lerp(cGrv3, Math.max(0, n2 - 0.45) * 0.85);
        bColArr[i * 3] = tc.r; bColArr[i * 3 + 1] = tc.g; bColArr[i * 3 + 2] = tc.b;
      }
      bedGeo.setAttribute('color', new T.BufferAttribute(bColArr, 3));
      bedGeo.computeVertexNormals();
      const bedM = mesh(bedGeo, mats.craterBed, parent, false, true);
      bedM.position.set(p.cx, 0, p.cz);
      bedM.userData.noMerge = true;

      // 4) 仅 3~4 块半埋在陡壁脚下的不规则 5~6 顶点深灰沥青崩落残块（真正处于 -4cm 坑底凹陷中，半截埋入碎石！）
      const steepAng = p._harm ? p._harm.steepAng : 0.6;
      for (let i = 0; i < 4; i++) {
        const a = steepAng + (i - 1.5) * 0.72 + (rn() - 0.5) * 0.35;
        const rr = 0.28 + rn() * 0.32;
        const lx = Math.cos(a) * p.rx * rr, lz = Math.sin(a) * p.rz * rr;
        const [wx, wz] = toWorld(lx, lz);
        const sPts = [];
        const sn = 5 + (i % 2);
        const srx = 0.085 + rn() * 0.045, srz = 0.065 + rn() * 0.035;
        for (let k = 0; k < sn; k++) {
          const ka = (k / sn) * TAU;
          const kr = 0.68 + rn() * 0.38;
          sPts.push([Math.cos(ka) * srx * kr, Math.sin(ka) * srz * kr]);
        }
        const sSh = new T.Shape(toVecs(sPts, false));
        const sGeo = new T.ExtrudeGeometry(sSh, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
        sGeo.rotateX(-Math.PI / 2);
        const sm = mesh(sGeo, i % 2 === 0 ? mats.asphaltDk : mats.binderStep, parent, true, true);
        sm.position.set(wx, baseCenterY - 0.003, wz);
        sm.rotation.set((rn() - 0.5) * 0.16, rn() * TAU, (rn() - 0.5) * 0.16);
      }

      // 5) 22 颗紧贴凹坑底面与陡壁折角的低饱和深灰/褐灰棱角碎石（告别飘浮亮白点！）
      for (let k = 0; k < 22; k++) {
        const ca = steepAng + (rn() - 0.5) * 4.2;
        const cr = 0.12 + Math.pow(rn(), 0.75) * 0.56;
        const lx = Math.cos(ca) * p.rx * cr, lz = Math.sin(ca) * p.rz * cr;
        const [wx, wz] = toWorld(lx, lz);
        const item = { x: wx, y: baseCenterY + 0.004 + rn() * 0.005, z: wz, s: 0.015 + rn() * 0.025 };
        if (k % 2 === 0) aggDk.push(item);
        else aggEa.push(item);
      }

      // 6) 坑内陡壁背阴角 1 簇紧凑细草（严格低于路面且远离碎石块）
      if (weedBuf) {
        const lx = Math.cos(steepAng + 0.35) * p.rx * 0.50;
        const lz = Math.sin(steepAng + 0.35) * p.rz * 0.50;
        const [wx, wz] = toWorld(lx, lz);
        addWeedTuft(wx, baseCenterY + 0.004, wz, 0.55, p.seed + 7, weedBuf);
      }
    };

    // 严格 Y 型分叉辅助函数：次级分支起点精确锁定在主裂纹某个折点上，数学上杜绝“X”形穿插出头！
    const branchFrom = (parentBr, ptIdx, angle, len, steps, jitter, w0, w1, seed) => {
      const idx = Math.max(1, Math.min(parentBr.pts.length - 2, ptIdx));
      const [sx, sz] = parentBr.pts[idx];
      return makeCrackBranch(sx, sz, angle, len, steps, jitter, w0, w1, seed);
    };

    // 纯 3D 锐利渐变锯齿裂沟折带（已获认可的裂纹质感，保持精致锋利！）
    const decorateCrackNetwork = (parent, branches, evalY, weedBuf, aggDk) => {
      const posCore = [], idxCore = [];
      const posRim  = [], idxRim  = [];
      const pushRibbon = (pts, halfW0, yOff, posArr, idxArr, seed) => {
        const rn = mkRng(seed);
        const sub = [];
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
          const mx = (ax + bx) * 0.5 + (rn() - 0.5) * 0.028;
          const mz = (az + bz) * 0.5 + (rn() - 0.5) * 0.028;
          sub.push([ax, az], [mx, mz]);
        }
        sub.push(pts[pts.length - 1]);
        const baseV = posArr.length / 3;
        for (let i = 0; i < sub.length; i++) {
          const t = i / (sub.length - 1);
          const p = sub[i];
          const prev = sub[Math.max(0, i - 1)], next = sub[Math.min(sub.length - 1, i + 1)];
          const dx = next[0] - prev[0], dz = next[1] - prev[1];
          const len = Math.hypot(dx, dz) || 1;
          const nx = -dz / len, nz = dx / len;
          const taper = Math.pow(Math.max(0.06, 1 - t * 0.94), 1.15);
          const hw = halfW0 * taper * (0.74 + rn() * 0.48);
          const lx = p[0] + nx * hw, lz = p[1] + nz * hw;
          const rx = p[0] - nx * hw, rz = p[1] - nz * hw;
          posArr.push(lx, evalY(lx, lz) + yOff, lz);
          posArr.push(rx, evalY(rx, rz) + yOff, rz);
          if (i < sub.length - 1) {
            const v0 = baseV + i * 2;
            idxArr.push(v0, v0 + 2, v0 + 1, v0 + 1, v0 + 2, v0 + 3);
          }
        }
      };

      for (let bi = 0; bi < branches.length; bi++) {
        const br = branches[bi];
        if (!br.pts || br.pts.length < 3) continue;
        pushRibbon(br.pts, 0.026, 0.0045, posRim,  idxRim,  bi * 31 + 7);
        pushRibbon(br.pts, 0.012, 0.0060, posCore, idxCore, bi * 31 + 19);
        if (aggDk && bi % 2 === 0) {
          const [px, pz] = br.pts[1];
          aggDk.push({ x: px + 0.025, y: evalY(px, pz) + 0.005, z: pz - 0.02, s: 0.014 });
        }
        if (weedBuf && bi % 4 === 0) {
          const [px, pz] = br.pts[1];
          addWeedTuft(px, evalY(px, pz) + 0.003, pz, 0.50, bi * 13 + 3, weedBuf);
        }
      }
      if (posRim.length) {
        const gR = new T.BufferGeometry();
        gR.setAttribute('position', new T.Float32BufferAttribute(posRim, 3));
        gR.setIndex(idxRim); gR.computeVertexNormals();
        mesh(gR, mats.crackEdge, parent, false, true);
      }
      if (posCore.length) {
        const gC = new T.BufferGeometry();
        gC.setAttribute('position', new T.Float32BufferAttribute(posCore, 3));
        gC.setIndex(idxCore); gC.computeVertexNormals();
        mesh(gC, mats.crackCore, parent, false, true);
      }
    };

    const addNatural3DDash = (parent, x0, x1, cz, w, evalY, wearMode, seed) => {
      const rn = mkRng(seed);
      const len = x1 - x0;
      const cx = (x0 + x1) * 0.5;
      const yBase = Math.max(evalY(x0, cz), evalY(cx, cz), evalY(x1, cz)) + 0.008;
      if (wearMode === 'partial_left') {
        const subLen = len * (0.58 + rn() * 0.14);
        strip(parent, M.stripe, x1 - subLen * 0.5, cz, subLen, w, (rn() - 0.5) * 0.015, yBase);
      } else if (wearMode === 'chipped') {
        const mainL = len * 0.68;
        strip(parent, M.stripe, x0 + mainL * 0.5, cz, mainL, w, 0.006, yBase);
        strip(parent, M.stripe, x1 - len * 0.10, cz + 0.008, len * 0.18, w * 0.85, -0.02, evalY(x1 - len * 0.10, cz) + 0.008);
      } else {
        strip(parent, M.stripe, cx, cz, len, w, (rn() - 0.5) * 0.012, yBase);
      }
    };

    const buildSegmentedGutterAndGrates = (parent, x0, x1, cz, isNorth, grateXs, grateBarList) => {
      const sortedG = (grateXs || []).filter(gx => gx > x0 + 0.4 && gx < x1 - 0.4).sort((a, b) => a - b);
      const spans = [];
      let curX = x0;
      for (const gx of sortedG) {
        if (gx - 0.29 > curX + 0.05) spans.push([curX, gx - 0.29]);
        curX = gx + 0.29;
      }
      if (x1 > curX + 0.05) spans.push([curX, x1]);

      for (const [sa, sb] of spans) {
        let sx = sa;
        while (sx < sb - 0.04) {
          const ex = Math.min(sb, sx + 1.186);
          const sw = ex - sx;
          if (sw > 0.04) {
            const gMesh = box(parent, mats.gutter, (sx + ex) * 0.5, 0.036, cz, sw, 0.036, 0.275, true);
            gMesh.rotation.x = isNorth ? -0.028 : 0.028;
          }
          sx = ex + 0.014;
        }
      }
      for (const gx of sortedG) {
        box(parent, mats.drainWell, gx, -0.075, cz, 0.54, 0.21, 0.24, false);
        box(parent, WP.ironDark, gx, 0.046, cz - 0.118, 0.56, 0.018, 0.024, true);
        box(parent, WP.ironDark, gx, 0.046, cz + 0.118, 0.56, 0.018, 0.024, true);
        box(parent, WP.ironDark, gx - 0.268, 0.046, cz, 0.024, 0.018, 0.26, true);
        box(parent, WP.ironDark, gx + 0.268, 0.046, cz, 0.024, 0.018, 0.26, true);
        for (let bi = -4; bi <= 4; bi++) grateBarList.push({ x: gx + bi * 0.056, y: 0.049, z: cz });
      }
    };

    // 缺失砖块处高细节底土（不平整土丘 + 残余水泥砂浆灰斑 + 密集小碎石砾，告别光秃纯棕平面！）
    const addDetailedExposedSoil = (parent, tx, tz, w, d, seed, lists) => {
      const rn = mkRng(seed * 41 + 9);
      // 1) 3 块高低错落的立体土块与旧水泥砂浆残留印（高出底土顶面 0.072，确保近景纹理清晰可读）
      const m1 = box(parent, mats.soilClod, tx - w * 0.12, 0.081, tz + d * 0.08, w * 0.52, 0.020, d * 0.48, false);
      m1.rotation.set((rn() - 0.5) * 0.07, rn() * 0.4, (rn() - 0.5) * 0.07);
      const m2 = box(parent, mats.mortarDust, tx + w * 0.14, 0.079, tz - d * 0.10, w * 0.44, 0.016, d * 0.38, false);
      m2.rotation.set(0, (rn() - 0.5) * 0.5, 0);
      const m3 = box(parent, mats.soilClod, tx + w * 0.04, 0.083, tz + d * 0.16, w * 0.28, 0.015, d * 0.24, false);
      m3.rotation.set(0.04, rn() * 0.8, -0.04);
      // 2) 12 颗多尺度砾石与水泥渣散布在泥土表面
      for (let k = 0; k < 12; k++) {
        const px = tx + (rn() - 0.5) * w * 0.78;
        const pz = tz + (rn() - 0.5) * d * 0.78;
        const item = { x: px, y: 0.087 + rn() * 0.006, z: pz, s: 0.017 + rn() * 0.025 };
        if (k % 2 === 0) lists.aggLt.push(item);
        else lists.aggEa.push(item);
      }
    };

    // 零穿模 3D 碎裂人行道石板：细节底土 + 对角两块倾斜碎石板 + 草丛严格落在纯空旷的右上角泥土缺口（绝不穿透石板！）
    const addShatteredSlab = (parent, tx, tz, w, d, seed, weedBuf, lists) => {
      addDetailedExposedSoil(parent, tx, tz, w, d, seed, lists);
      const s1 = box(parent, mats.showa[seed % 5], tx - w * 0.22, 0.104, tz - d * 0.19, w * 0.44, 0.052, d * 0.42, true);
      s1.rotation.set(0.07, 0.12, -0.08);
      const s2 = box(parent, mats.showa[(seed + 2) % 5], tx + w * 0.20, 0.098, tz + d * 0.19, w * 0.42, 0.048, d * 0.40, true);
      s2.rotation.set(-0.06, -0.14, 0.07);
      // 仅在右上角空旷泥土区长草，并向空隙外侧偏倾，彻底消除草叶穿石板！
      if (weedBuf) addWeedTuft(tx + w * 0.24, 0.084, tz - d * 0.22, 0.78, seed * 7 + 5, weedBuf, -0.78);
    };

    // 高对比双层立体嵌入式 3D 点字盲道砖（碎裂态补充细节底土 + 零穿模草芽）
    const addSculptedTactileBlock = (parent, bx, bz, isDot, inDecay, h, lists, weedBuf) => {
      if (inDecay && h < 14) {
        addDetailedExposedSoil(parent, bx, bz, 0.28, 0.28, h * 17 + 3, lists);
        const s1 = rounded(parent, mats.tactWear, bx - 0.07, 0.108, bz - 0.06, 0.13, 0.076, 0.14, 0.009);
        s1.rotation.set(0.07, 0.16, -0.08);
        const s2 = rounded(parent, mats.tactBase, bx + 0.07, 0.102, bz + 0.07, 0.12, 0.070, 0.13, 0.009);
        s2.rotation.set(-0.06, -0.14, 0.07);
        if (weedBuf) addWeedTuft(bx + 0.08, 0.084, bz - 0.08, 0.58, h * 13 + 7, weedBuf, -0.78);
        return;
      }
      const isFaded = (h % 5 === 0);
      const isTilted = inDecay && h >= 14 && h < 40;
      const th = isTilted ? 0.092 : (0.096 + (h % 3) * 0.003);
      const yCenter = 0.072 + th * 0.5 - (isTilted ? 0.009 : 0);
      const yTop = yCenter + th * 0.5;
      const blk = rounded(parent, isFaded ? mats.tactWear : mats.tactBase, bx, yCenter, bz, 0.298, th, 0.298, 0.012);
      const rxT = isTilted ? (((h % 5) - 2) * 0.022) : 0;
      const rzT = isTilted ? (((h % 7) - 3) * 0.018) : 0;
      if (isTilted) blk.rotation.set(rxT, 0, rzT);
      if (isDot) {
        for (const dx of [-0.086, 0, 0.086]) {
          for (const dz of [-0.086, 0, 0.086]) {
            const yy = yTop + dz * rxT - dx * rzT;
            lists.dotCollar.push({ x: bx + dx, y: yy + 0.005, z: bz + dz, rx: rxT, rz: rzT });
            lists.dotTop.push(   { x: bx + dx, y: yy + 0.015, z: bz + dz, rx: rxT, rz: rzT });
          }
        }
      } else {
        const dzs = [-0.088, 0, 0.088];
        for (let ri = 0; ri < 3; ri++) {
          if (isFaded && ri === (h % 3)) continue;
          const dz = dzs[ri];
          const yy = yTop + dz * rxT;
          lists.ribCollar.push({ x: bx, y: yy + 0.005, z: bz + dz, rx: rxT, rz: rzT });
          lists.ribTop.push(   { x: bx, y: yy + 0.015, z: bz + dz, rx: rxT, rz: rzT });
        }
      }
    };

    const flushInstanced = (parent, lists) => {
      const dummy = new T.Object3D();
      const emit = (arr, geo, mat, scaleFn) => {
        if (!arr.length) return;
        const uniqueMat = mat.clone();
        const im = new T.InstancedMesh(geo, uniqueMat, arr.length);
        im.castShadow = true; im.receiveShadow = true;
        im.frustumCulled = false;
        im.userData.noMerge = true;
        for (let i = 0; i < arr.length; i++) {
          const it = arr[i];
          dummy.position.set(it.x, it.y, it.z);
          if (scaleFn) {
            dummy.rotation.set((i * 1.3) % TAU, (i * 2.1) % TAU, (i * 0.7) % TAU);
            scaleFn(dummy, it);
          } else {
            dummy.rotation.set(it.rx || 0, 0, it.rz || 0);
            dummy.scale.set(1, 1, 1);
          }
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
        parent.add(im);
      };
      emit(lists.ribCollar, new T.BoxGeometry(0.258, 0.010, 0.044), mats.tactCollar);
      emit(lists.ribTop,    new T.BoxGeometry(0.242, 0.012, 0.028), mats.tactTop);
      emit(lists.dotCollar, new T.CylinderGeometry(0.028, 0.033, 0.010, 10), mats.tactCollar);
      emit(lists.dotTop,    new T.CylinderGeometry(0.018, 0.023, 0.012, 10), mats.tactTop);
      emit(lists.grates,    new T.BoxGeometry(0.020, 0.016, 0.228), mats.grateBar);
      const dGeo = new T.DodecahedronGeometry(1, 0);
      const rockScale = (d, it) => d.scale.set(it.s, it.s * 0.44, it.s * 0.86);
      emit(lists.aggDk, dGeo, mats.asphaltDk, rockScale);
      emit(lists.aggLt, dGeo, mats.aggLight,  rockScale);
      emit(lists.aggEa, dGeo, mats.aggEarth,  rockScale);
    };

    const mkLists = () => ({ ribCollar: [], ribTop: [], dotCollar: [], dotTop: [], grates: [], aggDk: [], aggLt: [], aggEa: [] });

    return {
      mats, makeCrackBranch, makeManholeArcCrack, branchFrom, addWeedTuft, buildDetailedManhole3D,
      buildSculptedRoadMesh, buildMaster3DSpallCrater, decorateCrackNetwork, addNatural3DDash,
      buildSegmentedGutterAndGrates, addDetailedExposedSoil, addShatteredSlab,
      addSculptedTactileBlock, flushInstanced, mkLists,
    };
  })();
  window.__PURE3D_ROAD__ = _R57;
  window.__showaSlabMats = _R57.mats.showa;

  // ==================== 北段滨河公路（x: -7.25 .. 19.50, z: -13.91 .. -9.23）====================
  const roadWeedBuf = foliageBuffer();
  const nLists = _R57.mkLists();
  const zRdN = -13.91, zRdS = -9.23;

  box(northScene, M.asphalt, 4.625, 0.022, -8.25, 5.25, 0.080, 1.98, true);

  // 3 处三层锐利阶梯式 3D 沥青剥落坑（均位于真实受力边缘：西坡冲刷、护岸沉降、桥头重压）
  const northPotholes = [
    { cx: -5.35, cz: -10.35, rx: 0.56, rz: 0.34, rotY:  0.18, seed: 13 }, // 小型局部车轮剥落坑
    { cx:  7.15, cz: -13.12, rx: 0.86, rz: 0.38, rotY: -0.06, seed: 29 }, // 中型狭长护岸沉降坑
  ];
  // 严格 Y 型分叉 + 坑壁直接咬合的真实土木应力裂纹（彻底消除 X 穿插出头与坑边断节！）
  const nCrGutter = _R57.makeCrackBranch(-2.60, -13.90,  1.05, 1.65, 6, 0.34, 0.09, 0.016, 113);
  const nCrPit2R  = _R57.makeCrackBranch( 7.72, -13.08,  0.14, 2.45, 8, 0.28, 0.09, 0.016, 131);
  const nCrPit2L  = _R57.makeCrackBranch( 6.56, -13.14,  2.96, 1.65, 6, 0.30, 0.08, 0.014, 139);

  const northCrackBranches = [
    // 1) 井盖 (1.25, -10.45)：1/3 贴边弧裂 + 1 条向外延展的短斜裂
    _R57.makeManholeArcCrack(1.25, -10.45, 0.40, -0.45, 1.45, 6, 0.06, 101),
    _R57.makeCrackBranch( 1.56, -10.22,  0.55, 1.15, 5, 0.36, 0.08, 0.015, 107),
    // 2) 北侧沟接缝沉降斜裂 + 严格 Y 型分叉
    nCrGutter,
    _R57.branchFrom(nCrGutter, 3, 0.38, 0.90, 4, 0.35, 0.06, 0.012, 127),
    // 3) 护岸剥落坑 (7.15, -13.12) 左右坑壁直接撕裂出的疲劳纵裂 + 严格 Y 型分叉
    nCrPit2R,
    _R57.branchFrom(nCrPit2R, 4, -0.48, 1.05, 4, 0.32, 0.06, 0.012, 137),
    nCrPit2L,

    // 5) 南侧沟接缝收缩短裂
    _R57.makeCrackBranch(11.65,  -9.24, -1.25, 1.35, 5, 0.34, 0.08, 0.014, 163),
  ];
  const northCrackSegs = northCrackBranches.flatMap(b => b.segs);

  const northRoadObj = _R57.buildSculptedRoadMesh(northScene, -7.25, xMax, zRdN, zRdS, 240, 56, northCrackSegs, northPotholes);
  for (const p of northPotholes) {
    _R57.buildMaster3DSpallCrater(northScene, p, northRoadObj.evalY, roadWeedBuf, nLists.aggDk, nLists.aggLt, nLists.aggEa, northRoadObj.evalFull);
  }
  _R57.decorateCrackNetwork(northScene, northCrackBranches, northRoadObj.evalY, roadWeedBuf, nLists.aggDk);

  for (const [dx0, dx1, mode, sd] of [
    [-6.15, -4.65, 'full',         11],
    [-3.45, -1.95, 'full',         17],
    [-0.75,  0.75, 'chipped',      23],
    [ 7.25,  8.75, 'full',         29],
    [10.00, 11.50, 'partial_left', 37],
    [12.75, 14.25, 'full',         41],
    [15.60, 17.10, 'full',         53],
  ]) {
    _R57.addNatural3DDash(northScene, dx0, dx1, -11.57, 0.145, northRoadObj.evalY, mode, sd);
  }
  _R57.addNatural3DDash(northScene, 2.35, 4.45, -9.42, 0.30, northRoadObj.evalY, 'full', 67);
  _R57.addNatural3DDash(northScene, 4.95, 6.95, -9.42, 0.30, northRoadObj.evalY, 'full', 71);
  for (let zi = 0; zi < 5; zi++) {
    if (zi === 2) continue;
    strip(northScene, M.stripe, 2.95 + zi * 0.85, -7.85 + (zi % 2) * 0.04, 0.36, zi % 2 ? 0.86 : 0.98, 0, 0.066);
  }
  // [HKProps v3.2] 北岸公路昭和铸铁井盖（真中空井圈 + 通用可拆卸铸铁盖，精确贴合沥青路面 y≈0.058）
  HKProps.buildRoadSurfaceProps(northScene, {
    variant: 'manholeRound', x: 1.25, y: 0.058, z: -10.45, ry: 0,
    seed: 611, weathering: 0.72, name: '北岸公路昭和铸铁井盖',
  });

  // 分段 L 型混凝土排水侧沟 + 真镂空 9 栅条铸铁雨水篦子
  // [HKProps v3.2] 原 x=8.8 手写篦子升级为公共资产 drainGrate（其余手写篦子保持原样）
  _R57.buildSegmentedGutterAndGrates(northScene, -7.25, xMax, -14.05, true, [-3.2, 13.8], nLists.grates);
  HKProps.buildRoadSurfaceProps(northScene, {
    variant: 'drainGrate', x: 8.80, y: 0.055, z: -14.05, ry: 0,
    seed: 613, weathering: 0.76, name: '北岸路缘钢格栅雨水篦子',
  });
  _R57.buildSegmentedGutterAndGrates(northScene, -7.25, 2.00,  -9.09, false, [], nLists.grates);
  _R57.buildSegmentedGutterAndGrates(northScene,  7.25, xMax,  -9.09, false, [], nLists.grates);

  // 实体倒角花岗岩路缘石（缺失路缘石处补充细节底土，草芽严格贴向侧沟一侧绝不穿石！）
  const inNorthDecayCluster = (tx, isN) => isN
    ? (tx < -5.3) || (tx > 6.5 && tx < 8.1) || (tx > 14.0 && tx < 15.5)
    : (tx < -5.1) || (tx > -2.1 && tx < -0.9) || (tx > 13.8 && tx < 15.2);
  const buildBeveledCurb = (x0, x1, cz, isN, seedBase) => {
    let idx = 0;
    for (let cx = x0 + 0.30; cx < x1 - 0.12; cx += 0.60, idx++) {
      const inCl = inNorthDecayCluster(cx, isN);
      const h = (idx * 37 + seedBase) % 100;
      if (inCl && h < 18 && idx > 1) {
        _R57.addDetailedExposedSoil(northScene, cx, cz, 0.52, 0.16, idx + seedBase, nLists);
        _R57.addWeedTuft(cx + 0.06, 0.078, cz, 0.72, idx + seedBase, roadWeedBuf, isN ? Math.PI * 0.5 : -Math.PI * 0.5);
        continue;
      }
      const ch = 0.155 + ((idx * 13 + seedBase) % 5) * 0.009;
      const cb = rounded(northScene, _R57.mats.showa[(idx + seedBase) % 5], cx, 0.055 + ch * 0.45, cz, 0.575, ch, 0.18, 0.022);
      if (inCl && h > 58) {
        cb.rotation.set(((h % 5) - 2) * 0.022, ((h % 3) - 1) * 0.025, ((h % 7) - 3) * 0.020);
      } else {
        cb.rotation.y = ((idx % 5) - 2) * 0.006;
      }
    }
  };
  buildBeveledCurb(-7.25, xMax, -14.28, true, 7);
  buildBeveledCurb(-7.25, 1.98,  -8.86, false, 23);
  buildBeveledCurb( 7.26, xMax,  -8.86, false, 51);

  // 双侧昭和人行道 + 南侧贯通至桥下(19.42)的嵌入式 3D 点字盲道（消除 15.1..19.5 空泥槽！）
  box(northScene, M.soil, roadCX, 0.036, -14.86, roadW, 0.072, 1.00, true);
  box(northScene, M.soil, -2.625, 0.036,  -8.01,  9.25, 0.072, 1.54, true);
  box(northScene, M.soil, 13.375, 0.036,  -8.01, 12.25, 0.072, 1.54, true);

  for (let ix = 0; ix < 45; ix++) {
    const tx = -6.92 + ix * 0.595;
    for (let r = 0; r < 2; r++) {
      const tz = -14.60 - r * 0.485;
      const inCl = inNorthDecayCluster(tx, true), h = (ix * 41 + r * 19 + 7) % 100;
      if (inCl && h < 26 && ix > 0 && ix < 44) {
        _R57.addShatteredSlab(northScene, tx, tz, 0.56, 0.46, ix * 5 + r, roadWeedBuf, nLists);
        continue;
      }
      const th = 0.092 + ((ix * 7 + r * 3) % 5) * 0.004;
      const tl = box(northScene, _R57.mats.showa[(ix * 3 + r * 2) % 5], tx, 0.072 + th * 0.5, tz, 0.565, th, 0.462, true);
      if (inCl && h > 64) tl.rotation.set(((h % 5) - 2) * 0.015, 0, ((h % 7) - 3) * 0.016);
    }
  }
  for (let ix = 0; ix < 45; ix++) {
    const tx = -6.95 + ix * 0.595;
    if (tx > xMax - 0.25 || (tx > 1.75 && tx < 7.45)) continue;
    const th = 0.094 + ((ix * 5) % 4) * 0.003;
    box(northScene, _R57.mats.showa[(ix * 3 + 1) % 5], tx, 0.072 + th * 0.5, -8.665, 0.565, th, 0.185, true);
  }
  for (const [r, tz, td] of [[0, -8.00, 0.445], [1, -7.51, 0.465]]) {
    const xOff = r * 0.295;
    for (let ix = 0; ix < 45; ix++) {
      const tx = -6.95 + ix * 0.595 + xOff;
      if (tx > xMax - 0.25 || (tx > 1.75 && tx < 7.45)) continue;
      const inCl = inNorthDecayCluster(tx, false), h = (ix * 53 + r * 29 + 13) % 100;
      if (inCl && h < 22 && ix > 1 && ix < 43) {
        _R57.addShatteredSlab(northScene, tx, tz, 0.56, td, ix * 11 + r, roadWeedBuf, nLists);
        continue;
      }
      const th = 0.092 + ((ix * 5 + r * 7) % 5) * 0.004;
      const tl = box(northScene, _R57.mats.showa[(ix * 5 + r) % 5], tx, 0.072 + th * 0.5, tz, 0.565, th, td, true);
      if (inCl && h > 66) tl.rotation.set(((h % 5) - 2) * 0.014, 0, ((h % 7) - 3) * 0.014);
    }
  }
  // 盲道贯通至 19.42（无缝衔接东延段 19.72，彻底消除图1桥下 4.4m 空裸泥槽！）
  for (let bx = -6.88; bx <= 19.42; bx += 0.32) {
    if (bx > 1.98 && bx < 7.22) continue;
    const h = Math.abs(Math.round(bx * 23)) % 100;
    const isCrossEdge = (bx > 1.25 && bx <= 1.98) || (bx >= 7.22 && bx < 7.95);
    _R57.addSculptedTactileBlock(northScene, bx, -8.40, isCrossEdge, inNorthDecayCluster(bx, false), h, nLists, roadWeedBuf);
  }
  // 仅在侧沟与路缘石的物理外缝（z=-14.17 / z=-8.97）点缀极少向侧沟偏倾的细草，彻底杜绝穿进完好砖块！
  for (const [ax, az, lean, sd] of [
    [-6.15, -14.17,  Math.PI * 0.5, 3],
    [ 7.55, -14.17,  Math.PI * 0.5, 11],
    [14.35, -14.17,  Math.PI * 0.5, 17],
    [-6.05,  -8.97, -Math.PI * 0.5, 23],
    [14.65,  -8.97, -Math.PI * 0.5, 43],
  ]) {
    _R57.addWeedTuft(ax, 0.056, az, 0.72, sd, roadWeedBuf, lean);
  }
  _R57.flushInstanced(northScene, nLists);
  flushLeaves(roadWeedBuf, leafM, northScene);

  // [v53 图1 护栏破败化] 保留连续安全轮廓，增加立柱基座锈斑、局部歪斜立柱与下凹弯曲横杆！
  function buildGuardrail(gx0, gx1, gz, gy, weathered = true) {
    const posts = [];
    for (let px = gx0 + 0.10; px < gx1 - 0.35; px += 1.45) posts.push(px);
    posts.push(gx1 - 0.10);
    for (let i = 0; i < posts.length; i++) {
      const px = posts[i];
      const tiltZ = weathered && (i === 3 || i === 6) ? (i === 3 ? 0.065 : -0.055) : 0;
      const postM = box(northScene, (i % 3 === 1 ? WP.ironDark : M.steel), px, gy + 0.40, gz, 0.07, 0.80, 0.07, true);
      postM.rotation.z = tiltZ;
      box(northScene, M.rust, px, gy + 0.06, gz, 0.088, 0.12, 0.088, false); // 立柱脚部锈蚀套环
      if (!weathered || i !== 5) box(northScene, M.red, px, gy + 0.68, gz + 0.036, 0.10, 0.045, 0.01);
      if (i < posts.length - 1) {
        const nx = posts[i + 1], segW = nx - px, midX = (px + nx) * 0.5;
        const sagY = weathered && i === 5 ? -0.055 : 0;
        const rotZ = weathered && i === 5 ? -0.045 : (weathered && i === 2 ? 0.025 : 0);
        const topBar = box(northScene, (i === 5 ? M.slab : M.cream), midX, gy + 0.68 + sagY, gz, segW + 0.02, 0.075, 0.06, true);
        topBar.rotation.z = rotZ;
        if (!weathered || i !== 5) {
          const lowBar = box(northScene, M.cream, midX, gy + 0.38 + sagY * 0.6, gz, segW + 0.02, 0.055, 0.05, true);
          lowBar.rotation.z = rotZ * 0.7;
        }
      }
    }
  }
  buildGuardrail( 1.95, 15.05, -15.28, 0.11, true);
  buildGuardrail(-7.05, -5.85, -15.28, 0.11, false);

  // [HKProps v3.2] 北岸东西道路凸面镜（各自独立 seed / 朝向；底座+全长杆+高空镜盘显式碰撞，精确落于路缘台地 y=0.11）
  HKProps.buildStreetLandmarks(northScene, {
    variant: 'convexMirror', x: 7.56, y: 0.11, z: -15.05, ry: 0.55,
    seed: 615, weathering: 0.72, name: '北岸东反射镜杆',
  });
  HKProps.buildStreetLandmarks(northScene, {
    variant: 'convexMirror', x: 1.86, y: 0.11, z: -15.00, ry: -0.45,
    seed: 616, weathering: 0.74, name: '北岸西反射镜杆',
  });

  // [HKProps v3.2] 丸型红邮筒（圆柱+球冠显式碰撞；精确落于站前人行道基准面 y=0.11）
  HKProps.buildStreetLandmarks(northScene, {
    variant: 'postBoxRound', x: -1.52, y: 0.11, z: -8.15, ry: 0.12,
    seed: 614, weathering: 0.68, name: '丸型红邮筒',
  });

  // [v62] 昭和公交站台「ひかり川前」零穿模精修：居中钢竖框分格碎玻璃 + 零穿出断板长椅 + 垃圾桶退离盲道斜靠矮墙 + 左钩承重歪垂站牌 + 去绿饼苔藓换零悬空盘柱藤！
  const busG = group(northScene, -4.55, 0.11, -7.98);
  for (const [px, pz] of [[-1.9, -0.42], [1.9, -0.42], [-1.9, 0.42], [1.9, 0.42]]) {
    const col = box(busG, WB.truss, px, 1.08, pz, 0.09, 2.16, 0.09, true);
    if (px < 0) col.rotation.z = -0.018;
    box(busG, M.rust, px, 0.18, pz, 0.096, 0.34, 0.096, false);
  }
  // 微倾下沉的锈蚀铁皮雨棚 + 两道槽钢压肋 + 一处微卷锈蚀缺角（彻底清除绿色圆饼苔藓！）
  const busRoofG = group(busG, 0, 2.20, 0);
  busRoofG.rotation.set(0.015, 0, -0.022);
  box(busRoofG, M.slab, 0, 0, 0, 4.18, 0.10, 1.18, true);
  box(busRoofG, M.rust, 0, 0.055, 0, 4.22, 0.026, 1.22);
  for (const rz of [-0.46, 0.46]) box(busRoofG, M.steel, 0, 0.075, rz, 4.18, 0.032, 0.05, true);
  const bentCorner = box(busRoofG, M.rust, -1.62, 0.085, -0.48, 0.88, 0.022, 0.22, true);
  bentCorner.rotation.set(-0.20, 0.06, 0.14);

  // 后挡风玻璃框：补齐居中钢竖框(x=0)把后窗分成左右两格，彻底消除悬空垂直玻璃切缝！
  box(busG, M.steel, 0, 1.08, 0.41, 3.82, 0.065, 0.055, true); // 横挡
  box(busG, M.steel, 0, 1.38, 0.41, 0.065, 1.62, 0.060, true); // 居中实心钢竖框
  box(busG, M.rust,  0, 0.72, 0.41, 0.070, 0.30, 0.064, false);
  shards(busG, -0.95, 1.36, 0.41, 1.78, 1.48, 301);
  shards(busG,  0.95, 1.36, 0.41, 1.78, 1.48, 307);
  box(busG, M.concrete, 0, 0.32, 0.41, 3.74, 0.56, 0.06, true);
  // 矮墙下沿散落 4 片掉落的碎玻璃渣
  for (const [gx, gz, s] of [[-1.12, 0.28, 0.11], [-0.42, 0.24, 0.09], [0.58, 0.26, 0.12], [1.18, 0.22, 0.08]]) {
    const sh = box(busG, M.glass, gx, 0.015, gz, s, 0.008, s * 0.75, false);
    sh.rotation.y = gx * 2.3;
  }

  // [HKProps v3.0] 河岸站台破旧木长椅（退离后墙 z=+0.41 与左侧垃圾桶，零穿模）
  HKProps.buildParkBench(busG, {
    x: 0.20, y: 0, z: 0.04, ry: Math.PI,
    variant: 'backless', damageMode: 'snappedCenter', seed: 602, weathering: 0.78, name: '河岸站台破旧木长椅',
  });

  // 左端完整铁挂钩扣紧顶棚横梁、右端挂钩断裂、以左钩为支点自然向右下方歪垂的「ひかり川前」站牌（前移 z=0.22 绝不穿玻璃！）
  const signPivot = group(busG, 0.90, 1.72, 0.22);
  signPivot.rotation.z = -0.15;
  box(signPivot, M.rust, 0, 0.22, 0, 0.045, 0.44, 0.045, true); // 左完整吊杆直连顶棚
  box(signPivot, M.jade, 0.38, -0.26, 0, 0.88, 0.56, 0.07, true);
  box(signPivot, busBoardMat, 0.38, -0.26, -0.038, 0.78, 0.46, 0.01);
  // 右侧已断裂弯垂的短挂钩残段
  const brokenHook = box(busG, M.rust, 1.62, 2.02, 0.22, 0.042, 0.24, 0.042, true);
  brokenHook.rotation.z = 0.28;

  const busLampMesh = box(northDynamic, WB.busBoxGlow, -4.55, 2.18, -7.98, 2.40, 0.04, 0.22);
  busLampMesh.rotation.z = -0.022;

  // [HKProps v3.0] 公交站牌杆（damageMode: headDamage，与 #1 leaning 去重）与站台垃圾桶（正放于左内侧空位）
  HKProps.buildStreetPost(busG, {
    x: -2.35, y: 0, z: -0.24, rx: 0.02, ry: Math.PI, rz: 0.04,
    variant: 'busStop', damageMode: 'headDamage', seed: 604, weathering: 0.84, name: 'ひかり川前公交站牌',
  });
  HKProps.buildUtilityBins(busG, {
    x: -1.48, y: 0, z: 0.06, rx: 0, ry: 0.12, rz: 0, scale: 0.86,
    variant: 'streetBin', seed: 606, weathering: 0.76, name: '站台垃圾桶',
  });
  cylinder(busG, M.rust, [-1.18, 0.035, -0.04], [-1.06, 0.035, 0.02], 0.030, 8);

  // 零悬空盘柱野藤（叶柄 100% 焊死在藤茎上，盘绕东侧立柱爬上顶棚边缘并垂落一缕嫩梢）
  buildGroundedWallVine(busG, [
    [1.88, 0.06, -0.40],
    [1.96, 0.56, -0.36],
    [1.84, 1.12, -0.44],
    [1.92, 1.72, -0.38],
    [1.76, 2.16, -0.46],
    [1.42, 2.18, -0.54],
  ], {
    face: V(0.25, 0.12, -1), leafSize: 0.095, leafCount: 22, flowerProb: 0.04, seed: 57,
    subBranches: [
      { t: 0.82, offsets: [[-0.08, -0.22, -0.04], [-0.14, -0.48, -0.06]], leaves: 7 },
    ],
  });

  const lampGlowMeshes = [busLampMesh];
  // [HKProps v3.2] 沿河 2 盏昭和路灯（严格去重损毁样式：西侧 headDamage 垂挂碎灯头可摇晃电弧，东侧 bentNeck 折弯死灯严禁通电！
  // 展开为显式数值坐标调用，便于 audit 逐件核验显式碰撞与贴地）
  HKProps.buildStreetPost(northScene, {
    x: -6.05, y: 0.11, z: -14.85, ry: -Math.PI * 0.5,
    variant: 'streetLamp', damageMode: 'headDamage', seed: 608, weathering: 0.85, name: '沿河西路灯_headDamage',
  });
  HKProps.buildStreetPost(northScene, {
    x: 8.35, y: 0.11, z: -14.85, ry: -Math.PI * 0.5,
    variant: 'streetLamp', damageMode: 'bentNeck', seed: 609, weathering: 0.88, name: '沿河东路灯_bentNeck',
  });
  const northStreetLight1 = new T.PointLight(0xffcb78, 0.0, 14, 1.6);
  northStreetLight1.position.set(-5.8, 4.3, -13.5); northDynamic.add(northStreetLight1);
  const northStreetLight2 = new T.PointLight(0xffc970, 0.0, 15, 1.6);
  northStreetLight2.position.set(8.35, 4.3, -13.8); northDynamic.add(northStreetLight2);

  // ---------- 2. C区：破败风化双层堤岸 + 紧凑圆形排水涵管 + 圆形破损防水门 + 三渲二自定义水体Shader ----------
  function makeWeatheredWallTex() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 256;
    const g = c.getContext('2d');
    let st = 7103;
    const rn = () => { st = (st * 16807) % 2147483647; return (st - 1) / 2147483646; };
    g.fillStyle = '#aeb3aa'; g.fillRect(0, 0, 1024, 256);
    // 混凝土板垂直伸缩缝 + 顶部压顶滴水黑褐色流挂水渍 (rain streaks)
    for (let x = 64; x < 1024; x += 128) {
      g.fillStyle = 'rgba(54,58,52,0.55)'; g.fillRect(x, 0, 3, 256);
      const sg = g.createLinearGradient(0, 0, 0, 185);
      sg.addColorStop(0, 'rgba(48,54,44,0.48)'); sg.addColorStop(1, 'rgba(48,54,44,0)');
      g.fillStyle = sg; g.fillRect(x - 10, 0, 24, 185);
    }
    for (let i = 0; i < 42; i++) {
      const sx = rn() * 1024, sw = 4 + rn() * 14, sh = 50 + rn() * 165;
      const sg = g.createLinearGradient(0, 0, 0, sh);
      sg.addColorStop(0, 'rgba(58,62,52,0.38)'); sg.addColorStop(1, 'rgba(58,62,52,0)');
      g.fillStyle = sg; g.fillRect(sx, 0, sw, sh);
    }
    // 墙脚潮湿深绿褐青苔水线与碱渍泛白
    const bg = g.createLinearGradient(0, 150, 0, 256);
    bg.addColorStop(0, 'rgba(54,74,44,0)'); bg.addColorStop(0.55, 'rgba(54,74,44,0.42)'); bg.addColorStop(1, 'rgba(40,56,34,0.78)');
    g.fillStyle = bg; g.fillRect(0, 150, 1024, 106);
    // 墙面发丝状裂纹与局部斑驳剥落色斑
    g.strokeStyle = 'rgba(44,46,42,0.52)'; g.lineWidth = 1.6;
    for (let k = 0; k < 12; k++) {
      let cx = rn() * 1024, cy = rn() * 220;
      g.beginPath(); g.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) { cx += (rn() - 0.5) * 32; cy += 10 + rn() * 24; g.lineTo(cx, cy); }
      g.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rn() < 0.5 ? 'rgba(40,44,40,0.12)' : 'rgba(220,220,208,0.12)';
      g.fillRect(rn() * 1024, rn() * 256, 2, 2);
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const weatheredWallMat = new T.MeshToonMaterial({ map: makeWeatheredWallTex(), color: 0xe2e4dc, gradientMap: toonRamp });
  box(northScene, weatheredWallMat, 8.575, -0.645, -15.50, 13.35, 1.51, 0.32, true);
  box(northScene, M.concrete, 8.575, 0.10, -15.50, 13.35, 0.08, 0.38, true);
  // 墙面两处局部水泥剥落露出暗灰骨料与微露锈蚀钢筋细节 + 下层步道碎石/裂板做旧
  for (const [spX, spY, spW, spH] of [[5.85, -0.42, 0.72, 0.38], [12.75, -0.78, 0.64, 0.32]]) {
    box(northScene, M.broken, spX, spY, -15.665, spW, spH, 0.025, false);
    cylinder(northScene, M.rust, [spX - spW * 0.35, spY + 0.05, -15.676], [spX + spW * 0.32, spY + 0.03, -15.676], 0.011, 5);
    cylinder(northScene, M.rust, [spX - spW * 0.25, spY - 0.06, -15.676], [spX + spW * 0.36, spY - 0.07, -15.676], 0.010, 5);
  }
  for (const [cx, cz, cw, cd, ry] of [
    [4.8, -16.15, 1.15, 0.62, 0.06], [7.2, -16.75, 0.95, 0.55, -0.05], [11.8, -16.35, 1.20, 0.58, 0.04], [13.9, -16.65, 0.88, 0.52, -0.07]
  ]) {
    const slb = box(northScene, M.concrete, cx, -1.296, cz, cw, 0.014, cd, false);
    slb.rotation.y = ry;
  }
  // 下层栈台基体左右挖空 (绕开圆形管道 x: culX ± culSlotHW)
  box(northScene, M.mortar, (1.90 + (culX - culSlotHW)) * 0.5, -2.50, -16.50, (culX - culSlotHW) - 1.90, 2.30, 1.70, true);
  box(northScene, M.mortar, ((culX + culSlotHW) + 15.25) * 0.5, -2.50, -16.50, 15.25 - (culX + culSlotHW), 2.30, 1.70, true);
  box(northScene, M.mortar, culX, (culTopY + (-1.35)) * 0.5, -16.50, culSlotHW * 2, (-1.35) - culTopY, 1.70, true);
  box(northScene, M.mortar, culX, (-3.65 + culFloorY) * 0.5, -16.50, culSlotHW * 2, culFloorY - (-3.65), 1.70, true);
  box(northScene, M.slab,   8.575, -1.34, -16.50, 13.35, 0.08, 1.74, true);
  box(northScene, WP.stoneMoss, (1.90 + (culX - culSlotHW - 0.1)) * 0.5, -2.08, -17.36, (culX - culSlotHW - 0.1) - 1.90, 0.36, 0.06);
  box(northScene, WP.stoneMoss, ((culX + culSlotHW + 0.1) + 15.25) * 0.5, -2.08, -17.36, 15.25 - (culX + culSlotHW + 0.1), 0.36, 0.06);

  // [真正紧凑圆形混凝土排水涵管 + 完整精修书店地下室北墙 + 掉落地面防水盖！]
  const culLen = 10.12, culCZ = -12.31;
  // 1) 河岸带圆孔混凝土挡墙
  (function buildRiverHeadwall() {
    const hw = culSlotHW + 0.05;
    const sh = new T.Shape();
    sh.moveTo(-hw, -culR - 0.04); sh.lineTo(hw, -culR - 0.04);
    sh.lineTo(hw,  culR + 0.04);  sh.lineTo(-hw, culR + 0.04); sh.closePath();
    const hole = new T.Path(); hole.absarc(0, 0, culR, 0, TAU, true); sh.holes.push(hole);
    const m = mesh(new T.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: false, curveSegments: 22 }), M.mortar, northScene, true, true);
    m.position.set(culX, culCenterY, -17.44);
    outline(m, lineInk, 26);
  })();

  // 2) [已归位至 02_east_shops] 书店地下室北墙、断裂铰链、掉落地面防水盖与3级石阶

  // 3) 贯通圆形混凝土涵管内壁 + 内环加强筋 + 河口与地下室端圆管环
  const pipeGeo = new T.CylinderGeometry(culR, culR, culLen, 22, 1, true);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeMesh = mesh(pipeGeo, WB.pipeInner, northScene, false, true);
  pipeMesh.position.set(culX, culCenterY, culCZ);
  torus(northScene, M.concrete, culX, culCenterY, -17.42, culR + 0.04, 0.075, 24);
  torus(northScene, WP.stoneMoss, culX, culCenterY - 0.02, -17.45, culR + 0.05, 0.04, 24);
  torus(northScene, M.concrete, culX, culCenterY, -7.25, culR + 0.04, 0.075, 24);
  for (let rz = -16.2; rz <= -8.4; rz += 1.95) {
    torus(northScene, M.mortar, culX, culCenterY, rz, culR - 0.015, 0.025, 20);
  }
  cylinder(northScene, WP.rustMetal, [culX - 0.42, culCenterY - 0.46, -17.42], [culX - 0.42, culCenterY + 0.46, -17.42], 0.018, 6);
  cylinder(northScene, WP.rustMetal, [culX - 0.22, culCenterY - 0.56, -17.42], [culX - 0.26, culCenterY + 0.12, -17.52], 0.018, 6);
  box(northDynamic, WB.culvertGlow, culX, culTopY - 0.09, -11.6, 0.18, 0.06, 0.26);

  // [v53 图1 彻底重构] 摒弃孤立绿环！改为从桥台阴角与阶梯墙角成片蔓延的不对称扁平三渲二爬山虎 + 整条步道墙根杂草碎石淤泥带！
  {
    const ivyBuf = foliageBuffer();
    const ivyCols = [
      new T.Color(0x2f4d2b), new T.Color(0x416434), new T.Color(0x55773d),
      new T.Color(0x6d8242), new T.Color(0x7c743e),
    ];
    const ivyStem = toon(0x4a5236, { paint: 'wood' });
    let ivS = 313;
    const ir = () => { ivS = (ivS * 16807) % 2147483647; return (ivS - 1) / 2147483646; };
    const addWallFoliagePatch = (pts, r0, r1, density) => {
      taper(northScene, ivyStem, pts, pts.map((_, i) => mix(r0, r1, i / (pts.length - 1))), { sides: 4 });
      const path = new T.CatmullRomCurve3(pts.map((p) => V(...p)));
      for (let k = 0; k < density; k++) {
        const u = 0.05 + (k / density) * 0.90;
        const p = path.getPoint(u);
        const side = (k % 2 === 0 ? 1 : -1) * (0.04 + ir() * 0.14);
        const sz = mix(0.15, 0.065, u) * (0.78 + ir() * 0.45);
        const orig = V(p.x + side * 0.45, p.y + (ir() - 0.5) * 0.06, -15.672 - ir() * 0.025);
        const tip  = V(orig.x + side * 0.95 + (ir() - 0.5) * 0.08, orig.y - sz * (0.55 + ir() * 0.55), orig.z - 0.015);
        leaf(ivyBuf, orig, tip, sz * 0.68, ivyCols[Math.floor(ir() * ivyCols.length)], V(0, 0, -1), 'round');
      }
    };
    // A) 东侧桥台阴角大面积不对称垂挂蔓延藤群 (x: 13.0..15.15)，自然爬过压顶石并向西侧墙面舒展
    addWallFoliagePatch([[15.10, 0.12, -15.55], [14.95, 0.06, -15.67], [14.65, -0.32, -15.68], [14.35, -0.82, -15.68], [14.52, -1.24, -15.69]], 0.020, 0.005, 22);
    addWallFoliagePatch([[14.85, 0.11, -15.58], [14.55, 0.02, -15.67], [14.05, -0.22, -15.68], [13.55, -0.58, -15.68], [13.15, -0.76, -15.69]], 0.016, 0.004, 18);
    addWallFoliagePatch([[15.12, -0.35, -15.68], [14.78, -0.58, -15.68], [14.18, -0.95, -15.68], [13.68, -1.26, -15.69]], 0.015, 0.004, 16);
    // B) 西侧阶梯阴角低矮攀附爬山虎 (x: 2.8..5.1)，从步道墙缝潮湿青苔根部自然向外扩散
    addWallFoliagePatch([[3.95, -1.29, -15.72], [4.10, -1.16, -15.67], [4.45, -0.82, -15.68], [4.95, -0.56, -15.68], [5.38, -0.45, -15.69]], 0.018, 0.004, 18);
    addWallFoliagePatch([[4.15, -1.28, -15.71], [3.85, -1.04, -15.68], [3.48, -0.78, -15.68], [3.15, -0.62, -15.69]], 0.014, 0.004, 13);
    // C) 整条下层步道墙根阴角连续淤泥、碎石与疏密杂草丛（彻底把墙与地面自然融合！）
    for (const [wx, sc] of [[4.2, 1.15], [4.9, 0.85], [6.4, 1.05], [7.6, 0.90], [9.1, 0.80], [11.3, 1.10], [12.4, 0.95], [13.5, 1.15], [14.7, 1.25]]) {
      const blades = 5 + Math.floor(ir() * 5);
      for (let b = 0; b < blades; b++) {
        const a = (b / blades) * Math.PI + Math.PI + (ir() - 0.5) * 0.4;
        const len = (0.14 + ir() * 0.22) * sc;
        const orig = V(wx + (ir() - 0.5) * 0.34, -1.295, -15.69 - ir() * 0.14);
        const tip  = V(orig.x + Math.cos(a) * len * 0.65, -1.295 + len, orig.z + Math.sin(a) * len * 0.55);
        leaf(ivyBuf, orig, tip, 0.032 * sc, ivyCols[Math.floor(ir() * ivyCols.length)], UP, 'point');
      }
      if (ir() < 0.65) cobble(northScene, wx + (ir() - 0.5) * 0.28, -1.28, -15.76 - ir() * 0.22, 0.065 + ir() * 0.04, pick([M.broken, M.concrete, WP.stoneMoss]), 0.45);
    }
    flushLeaves(ivyBuf, leafM, northScene);
  }
  // [v3.5 三角形金字塔拐角阶梯] 严格按参考图 4 红线设计：5 级直角三角形实心踏步逐级外扩，
  // 西边严丝合缝对齐大阶梯东缘(x=1.90)与每级踏步前缘(zFront)，南边贴合护岸墙(z=-15.50)，东北斜边成干净 45° 金字塔阶梯！
  for (let i = 0; i < 5; i++) {
    const topY = 0.04 - i * 0.30;
    const zFront = -15.71 - i * 0.36;
    const xEast = 2.28 + i * 0.42;
    const yBase = -1.34;
    const h = topY - yBase;
    const triShape = new T.Shape();
    triShape.moveTo(1.88, 15.50);
    triShape.lineTo(xEast, 15.50);
    triShape.lineTo(1.88, -zFront);
    triShape.closePath();
    const triGeo = new T.ExtrudeGeometry(triShape, { depth: h, bevelEnabled: false });
    triGeo.rotateX(-Math.PI / 2);
    const triMat = i % 3 === 0 ? M.concrete : M.slab;
    const triM = mesh(triGeo, triMat, northScene, true, true);
    triM.position.y = yBase;
    outline(triM, lineInk, 24);
  }
  // [v49] 已删除多余的亲水阶梯旁红色锈铁细栏杆
  // [HKProps 统一资产库重构 · Class 70] 滨水警示牌改由 HKProps.buildStreetPost({ variant: 'warningSign' }) 构建（自带立柱 cylinder + 牌面 obb，彻底移除旧硬编码蓝盒）
  HKProps.buildStreetPost(northScene, {
    variant: 'warningSign', x: 10.05, y: -1.30, z: -16.10, ry: -0.18,
    seed: 616, weathering: 0.68, name: '北岸滨水警示牌',
  });
  const buoyG = group(northScene, 4.10, 0.56, -15.34);
  torus(buoyG, WB.buoyWhite, 0, 0, 0, 0.26, 0.072, 16);
  for (let b = 0; b < 4; b++) {
    const ba = b * Math.PI * 0.5;
    box(buoyG, M.red, Math.cos(ba) * 0.26, Math.sin(ba) * 0.26, 0, 0.14, 0.14, 0.155).rotation.z = ba;
  }
  // [HKProps v3.2] 下层滨水步道旧木箱 + 蓝水桶：真中空箱壁/桶壁显式碰撞，底部精确落在步道顶面 y=-1.30
  HKProps.buildCratesAndBoxes(northScene, {
    variant: 'woodCrate', x: 8.20, y: -1.30, z: -16.15, ry: 0.22,
    seed: 617, weathering: 0.80, name: '北岸码头旧木箱',
  });
  const nBucket = HKProps.buildUtilityBins(northScene, {
    variant: 'hollowBucket', x: 8.75, y: -1.30, z: -16.25, ry: -0.35,
    seed: 618, weathering: 0.78, name: '北岸码头蓝水桶',
  }).root;
  // [Unified Runtime] 北岸码头蓝水桶已统一交由 HKWorldUnifier + Physics3D 驱动

  // 2B. 中段昭和亲水大阶梯
  for (let i = 0; i < 11; i++) {
    const sz = -15.52 - i * 0.36, topY = 0.04 - i * 0.30, h = topY - bedY;
    const mat = i >= 7 ? WP.stoneMoss : (i % 3 === 0 ? M.concrete : M.slab);
    box(northScene, mat, -1.975, bedY + h * 0.5, sz, 7.75, h, 0.38, true);
  }
  // [v3.5] 西侧翼墙保持完整三角翼墙，东侧翼墙裁切为下层步道以下的低翼墙，让上段 5 级完全敞开连通三角金字塔阶梯
  {
    const westWingShape = new T.Shape();
    westWingShape.moveTo(0, 0.14); westWingShape.lineTo(4.05, -3.05);
    westWingShape.lineTo(4.05, -3.65); westWingShape.lineTo(0, -3.65); westWingShape.closePath();
    const westWingM = mesh(new T.ExtrudeGeometry(westWingShape, { depth: 0.34, bevelEnabled: false }), M.concrete, northScene, true, true);
    westWingM.rotation.y = Math.PI / 2; westWingM.position.set(-5.88 - 0.17, 0, -15.35);
    outline(westWingM, lineInk, 24);

    const eastWingShape = new T.Shape();
    eastWingShape.moveTo(1.80, -1.30); eastWingShape.lineTo(4.05, -3.05);
    eastWingShape.lineTo(4.05, -3.65); eastWingShape.lineTo(1.80, -3.65); eastWingShape.closePath();
    const eastWingM = mesh(new T.ExtrudeGeometry(eastWingShape, { depth: 0.34, bevelEnabled: false }), M.concrete, northScene, true, true);
    eastWingM.rotation.y = Math.PI / 2; eastWingM.position.set(1.92 - 0.17, 0, -15.35);
    outline(eastWingM, lineInk, 24);
  }

  // 2C. 自然起伏河床与河心卵石沙洲
  function riverBedY(x, z) {
    let y = bedY + Math.sin(x * 0.32 + z * 0.28) * 0.16 + Math.cos(x * 0.55 - z * 0.42) * 0.10;
    // 中央沙洲小岛：平缓大裙边(5.4x3.8) + 柔和余弦坡，消除低水位陡坡卡动物问题
    const dShoal = Math.hypot((x + 0.8) / 5.4, (z + 29.1) / 3.8);
    const shoalK = 1 - smoothstep(0.08, 1.18, dShoal);
    y = mix(y, -2.15 + 0.18 + Math.sin(x * 1.4) * 0.06, shoalK);
    const dImpact = Math.hypot((x - 15.2) / 3.6, (z + 30.2) / 3.3);
    y += (1 - smoothstep(0.16, 1.08, dImpact)) * 0.36;
    // 保留低水位裸露浅滩(> -3.46)，深槽下挖避开沙洲缓坡脚，最低水位(-3.50)下有水河道仍有 0.45~0.80m 深
    const deepK = (1.0 - smoothstep(-3.75, -3.30, y)) * smoothstep(0.72, 1.22, dShoal);
    y -= deepK * 0.45;
    return clamp(y, -4.32, -1.91);
  }

  (function buildRiverBedMesh() {
    const x0 = -7.25, x1 = xMax, z0 = zNorth, z1 = -15.35;
    const nx = 44, nz = 36;
    const pos = [], col = [], idx = [];
    const cSilt = new T.Color(0x586660), cGravel = new T.Color(0x8c8472), cShoal = new T.Color(0xa69b82), cMossBed = new T.Color(0x617354);
    const tc = new T.Color();
    for (let iz = 0; iz <= nz; iz++) {
      const z = z0 + (z1 - z0) * (iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const x = x0 + (x1 - x0) * (ix / nx);
        const y = riverBedY(x, z);
        pos.push(x, y, z);
        const np = 0.5 + 0.5 * Math.sin(x * 0.7 + z * 0.6);
        tc.copy(cSilt).lerp(cGravel, np * 0.55 + smoothstep(-3.7, -2.8, y) * 0.45);
        if (y > -2.55) tc.lerp(cShoal, smoothstep(-2.55, -2.02, y) * 0.85);
        if (y > -2.18 && y < -2.02) tc.lerp(cMossBed, 0.35);
        col.push(tc.r, tc.g, tc.b);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(geo, WB.riverBed, northScene, false, true);

    const wPos = [], wCol = [];
    const cClay = new T.Color(0x7c6550), cBedrock = new T.Color(0x4e4c48);
    function addStrataEdge(pts) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], bot = -4.40;
        wPos.push(ax, ay, az, ax, bot, az, bx, by, bz, bx, by, bz, ax, bot, az, bx, bot, bz);
        wCol.push(cClay.r, cClay.g, cClay.b, cBedrock.r, cBedrock.g, cBedrock.b, cClay.r, cClay.g, cClay.b,
                  cClay.r, cClay.g, cClay.b, cBedrock.r, cBedrock.g, cBedrock.b, cBedrock.r, cBedrock.g, cBedrock.b);
      }
    }
    const nPts = [], ePts = [];
    for (let ix = 0; ix <= nx; ix++) { const x = x0 + (x1 - x0) * (ix / nx); nPts.push([x, riverBedY(x, z0), z0]); }
    for (let iz = 0; iz <= nz; iz++) { const z = z0 + (z1 - z0) * (iz / nz); ePts.push([x1, riverBedY(x1, z), z]); }
    addStrataEdge([...nPts].reverse());
    addStrataEdge(ePts);
    const wg = new T.BufferGeometry();
    wg.setAttribute('position', new T.Float32BufferAttribute(wPos, 3));
    wg.setAttribute('color', new T.Float32BufferAttribute(wCol, 3));
    wg.computeVertexNormals();
    const wm = mesh(wg, WP.strata.clone(), northScene, true, true);
    wm.material.side = T.DoubleSide;
  })();

  // 2D. 河道生态、搁浅联动和船、半浮水面自行车、两栖野鸭与常驻飞翔白鹭！
  const __northObs = (window.__northObstacles = []);
  const _pushObsBox = (cx, cz, rx, rz, y0, y1, label, aquaticPass = false) => {
    __northObs.push({ x0: cx - rx, x1: cx + rx, z0: cz - rz, z1: cz + rz, y0, y1, label, aquaticPass });
  };
  // [v3.5 统一共享可踩踏高度场：河石/沙洲卵石/西北岸石 + 沙洲漂流木] 角色与所有野生动物共享同一套地面采样！
  const __walkRocks = (window.__walkableRiverRocks = []);
  const __walkLogs  = (window.__walkableDriftwood  = []);
  window.__riverStoneSurfaceY = function (x, z, baseY) {
    let y = baseY;
    for (let i = 0; i < __walkRocks.length; i++) {
      const rk = __walkRocks[i];
      const dx = (x - rk.cx) / rk.rx, dz = (z - rk.cz) / rk.rz;
      const u = dx * dx + dz * dz;
      if (u < 1.0) {
        const domeY = rk.baseY + (rk.topY - rk.baseY) * Math.sqrt(1.0 - u);
        if (domeY > y) y = domeY;
      }
    }
    for (let i = 0; i < __walkLogs.length; i++) {
      const lg = __walkLogs[i];
      const dx = (x - lg.cx) / lg.rx, dz = (z - lg.cz) / lg.rz;
      const u = dx * dx + dz * dz;
      if (u < 1.0) {
        const domeY = lg.baseY + (lg.topY - lg.baseY) * Math.sqrt(1.0 - u);
        if (domeY > y) y = domeY;
      }
    }
    return y;
  };
  for (let i = 0; i < 42; i++) {
    const rx = -6.8 + ((i * 1.6180339) % 1) * 25.2;
    const rz = -18.8 - ((i * 0.7548776) % 1) * 15.2;
    const ry = riverBedY(rx, rz);
    const sc = 0.24 + (i % 5) * 0.14;
    const mat = i % 3 === 0 ? WP.stoneMoss : (i % 2 === 0 ? WP.stone : WP.rockDark);
    sculptedRock(northScene, rx, ry + sc * 0.22, rz, sc * 1.35, sc * 0.62, sc * 1.15, i * 3.7, mat, i * 0.9);
    // 真实半宽 = 0.5 * sx，顶高 = (ry + sc*0.22) + 0.5 * (sc*0.62) = ry + sc*0.53
    __walkRocks.push({ cx: rx, cz: rz, rx: sc * 0.65, rz: sc * 0.55, baseY: ry, topY: ry + sc * 0.50 });
  }
  for (const [sx, sz, sc] of [[-2.3, -28.6, 0.55], [-0.4, -29.8, 0.68], [1.2, -28.9, 0.48], [-1.5, -30.2, 0.42], [0.5, -27.9, 0.36]]) {
    const sry = riverBedY(sx, sz);
    sculptedRock(northScene, sx, sry + sc * 0.20, sz, sc * 1.3, sc * 0.55, sc * 1.1, sx * 7, sx > 0 ? WP.stoneLight : WP.stoneMoss, sx);
    // 真实半宽 = 0.5 * (sc*1.3) = sc*0.65，顶高 = sry + sc*0.475；玩家与白鹭/鸭群均可自然踩上石顶！
    __walkRocks.push({ cx: sx, cz: sz, rx: sc * 0.64, rz: sc * 0.54, baseY: sry, topY: sry + sc * 0.46 });
  }
  // [v3.5 自然风化漂流枯木] 柔和日系灰棕风化木纹 + 自然膨大根部与半埋板根 + 锐角折断枯枝 + 局部贴面青苔
  (function buildSandbarDriftwood() {
    const driftwoodTex = imageTexture(256, 256, (ctx, w, h) => {
      // 日系动画感风化灰棕基色（上浅日光晒白灰棕 → 下深湿润褐）
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.00, '#968776');
      grad.addColorStop(0.45, '#7e6e5d');
      grad.addColorStop(0.72, '#635547');
      grad.addColorStop(1.00, '#443b31');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // 柔和自然纵向纤维条纹（低对比不生硬）
      for (let i = 0; i < 42; i++) {
        const y0 = (i / 42) * h;
        const bh = 2 + (i % 4);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(72,60,48,0.16)' : 'rgba(176,162,144,0.14)';
        ctx.fillRect(0, y0, w, bh);
      }
      // 细微自然干裂木纹
      ctx.strokeStyle = 'rgba(54,44,35,0.34)';
      for (let i = 0; i < 14; i++) {
        const y0 = 10 + ((i * 21) % Math.floor(h * 0.68));
        const x0 = (i * 47) % (w - 50);
        const len = 34 + (i * 29) % 85;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + len * 0.5, y0 + ((i % 2 === 0) ? 2.2 : -2.2), x0 + len, y0 + ((i % 3) - 1) * 1.5);
        ctx.stroke();
      }
      // 底部 28% 湿润深褐与斑驳湿苔
      const wetY = Math.floor(h * 0.72);
      for (let i = 0; i < 18; i++) {
        const mx = (i * 43 + 11) % w;
        const my = wetY + 4 + ((i * 19) % (h - wetY - 6));
        ctx.fillStyle = (i % 2 === 0) ? 'rgba(84,112,68,0.52)' : 'rgba(68,92,56,0.42)';
        ctx.beginPath();
        ctx.ellipse(mx, my, 9 + (i % 10), 4 + (i % 5), ((i % 5) - 2) * 0.14, 0, TAU);
        ctx.fill();
      }
    });
    const driftwoodMat = toon(0xffffff, { paint: 'wood' });
    driftwoodMat.map = driftwoodTex;
    driftwoodMat.needsUpdate = true;
    const driftwoodMossMat = toon(0x527245, { paint: 'soil' });

    function taperDriftwood(pts, radii, sides = 12, steps = 36, rugged = 0.055, phaseSeed = 1.7) {
      const path = new T.CatmullRomCurve3(pts.map((p) => V(...p)));
      const frames = path.computeFrenetFrames(steps, false);
      const verts = [], uvs = [], idxs = [];
      for (let step = 0; step <= steps; step++) {
        const u = step / steps;
        const param = u * (radii.length - 1);
        const i = Math.min(radii.length - 2, Math.floor(param));
        const center = path.getPoint(u);
        const radius = mix(radii[i], radii[i + 1], param - i);
        for (let edge = 0; edge <= sides; edge++) {
          const angle = (edge % sides) * TAU / sides;
          const bulge = 1 + rugged * (Math.sin(angle * 3 + phaseSeed + u * 3) + 0.45 * Math.cos(angle * 5 + u * 7));
          const pos = center.clone()
            .addScaledVector(frames.normals[step], Math.cos(angle) * radius * bulge)
            .addScaledVector(frames.binormals[step], Math.sin(angle) * radius * bulge);
          verts.push(pos.x, pos.y, pos.z);
          const vNorm = clamp(0.5 + 0.5 * ((pos.y - center.y) / Math.max(0.001, radius)), 0, 1);
          uvs.push(u * 2.0, vNorm);
        }
      }
      const stride = sides + 1;
      for (let step = 1; step <= steps; step++) {
        for (let edge = 0; edge < sides; edge++) {
          const a = (step - 1) * stride + edge;
          const b = a + 1;
          const c = step * stride + edge;
          const d = c + 1;
          idxs.push(a, b, d, a, d, c);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idxs);
      geo.computeVertexNormals();
      const m = mesh(geo, driftwoodMat, northScene, true, true);
      outline(m, lineInk, 28);
      return { mesh: m, path };
    }

    // 1) 9 点 12 边自然弯曲贴地主干：根部自然收拢埋沙，梢端自然收细成风化断梢（完全不加生硬黄圆片！）
    const spineXZ = [
      [-2.18, -29.46], [-1.92, -29.34], [-1.38, -29.16], [-0.82, -28.94], [-0.24, -28.76], [0.36, -28.60]
    ];
    const spineCurveXZ = new T.CatmullRomCurve3(spineXZ.map(([x, z]) => V(x, 0, z)));
    const trunkPts = [], trunkRadii = [];
    const rProfile = [0.055, 0.128, 0.114, 0.102, 0.092, 0.080, 0.068, 0.050, 0.022];
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      const pXZ = spineCurveXZ.getPoint(u);
      const r = rProfile[i];
      const sink = (i === 0) ? 0.08 : 0.028;
      const py = riverBedY(pXZ.x, pXZ.z) + r * 0.60 - sink;
      trunkPts.push([pXZ.x, py, pXZ.z]);
      trunkRadii.push(r);
    }
    const { path: trunkPath } = taperDriftwood(trunkPts, trunkRadii, 12, 36, 0.06, 1.4);

    // 2) 2 条从主干根膨处自然分叉并斜扎入沙的板根（起点嵌入主干内部，平滑过渡无断面）
    const rootBase = trunkPath.getPoint(0.14);
    const rootSpecs = [
      [
        [rootBase.x + 0.04, rootBase.y, rootBase.z],
        [rootBase.x - 0.16, riverBedY(rootBase.x - 0.16, rootBase.z + 0.14) + 0.03, rootBase.z + 0.14],
        [rootBase.x - 0.34, riverBedY(rootBase.x - 0.34, rootBase.z + 0.24) - 0.08, rootBase.z + 0.24]
      ],
      [
        [rootBase.x + 0.02, rootBase.y - 0.01, rootBase.z],
        [rootBase.x - 0.18, riverBedY(rootBase.x - 0.18, rootBase.z - 0.16) + 0.02, rootBase.z - 0.16],
        [rootBase.x - 0.32, riverBedY(rootBase.x - 0.32, rootBase.z - 0.28) - 0.09, rootBase.z - 0.28]
      ]
    ];
    for (let ri = 0; ri < rootSpecs.length; ri++) {
      taperDriftwood(rootSpecs[ri], [0.072, 0.042, 0.014], 8, 12, 0.06, 0.8 + ri * 2.1);
    }

    // 3) 2 根锐角顺势伸展的自然枯枝（斜向前上方约 35°，自然收细至风化断尖）
    const b1Base = trunkPath.getPoint(0.42);
    taperDriftwood([
      [b1Base.x - 0.04, b1Base.y, b1Base.z],
      [b1Base.x + 0.16, b1Base.y + 0.08, b1Base.z + 0.16],
      [b1Base.x + 0.32, b1Base.y + 0.15, b1Base.z + 0.28],
    ], [0.046, 0.025, 0.008], 9, 14, 0.05, 2.7);

    const b2Base = trunkPath.getPoint(0.72);
    taperDriftwood([
      [b2Base.x - 0.03, b2Base.y, b2Base.z],
      [b2Base.x + 0.12, b2Base.y + 0.06, b2Base.z - 0.11],
      [b2Base.x + 0.24, b2Base.y + 0.11, b2Base.z - 0.19],
    ], [0.036, 0.020, 0.007], 8, 12, 0.05, 4.3);

    // 4) 局部贴面湿苔（紧贴树干背阴/向水侧）
    for (const [uMoss, rx, ry, rz] of [[0.24, 0.13, 0.024, 0.078], [0.56, 0.11, 0.020, 0.068], [0.78, 0.09, 0.018, 0.055]]) {
      const mp = trunkPath.getPoint(uMoss);
      const mr = mix(0.11, 0.045, uMoss);
      const mEl = ellipsoid(northScene, driftwoodMossMat, mp.x, mp.y + mr * 0.42, mp.z + mr * 0.52, rx, ry, rz, smoothStone);
      mEl.rotation.set(0.24, -0.32, 0.10);
    }

    // [v3.5 漂流木统一改为可踩踏高度场] 角色与水鸟均可平滑踏上木身，彻底移除阻挡碰撞盒！
    for (let di = 0; di < 12; di++) {
      const uSeg = (di + 0.5) / 12;
      const p = trunkPath.getPoint(uSeg);
      const rLog = mix(0.115, 0.048, uSeg);
      __walkLogs.push({
        cx: p.x, cz: p.z,
        rx: rLog + 0.14, rz: rLog + 0.12,
        baseY: p.y - rLog * 0.55,
        topY: p.y + rLog * 1.02,
        rLog
      });
    }
    // 导出精确枯木顶面停落点（供蜻蜓脚爪 100% 贴合落木，绝不悬空！）
    const pPerch0 = trunkPath.getPoint(0.36);
    const pPerch1 = trunkPath.getPoint(0.74);
    const rP0 = mix(0.115, 0.048, 0.36), rP1 = mix(0.115, 0.048, 0.74);
    const bTop = (typeof window.__riverStoneSurfaceY === 'function')
      ? window.__riverStoneSurfaceY(-0.4, -29.8, riverBedY(-0.4, -29.8))
      : riverBedY(-0.4, -29.8) + 0.31;
    window.__sandbarPerches = [
      { x: pPerch0.x, y: pPerch0.y + rP0 + 0.016, z: pPerch0.z },
      { x: pPerch1.x, y: pPerch1.y + rP1 + 0.016, z: pPerch1.z },
      { x: -0.40,     y: bTop + 0.018,           z: -29.80 }
    ];
  })();

  // [高精度沙洲白鹭] 完全对齐主街白鹭解剖精度（分节双腿三趾爪 + 双层折翼 + 尾羽 + S颈 + 头冠饰羽 + 零瞬移贝塞尔起降！）
  const egretPts = [V(0.85, 0, -29.1), V(-0.65, 0, -28.6), V(-1.65, 0, -29.5), V(0.15, 0, -29.8)];
  const egretAI = {
    state: 'walk', x: 0.75, y: riverBedY(0.75, -29.1) + 0.04, z: -29.1,
    yaw: -0.65, wpIdx: 1, timer: 1.8, flyT: 0, flyStart: V(0.75, -1.9, -29.1), flyEnd: V(0.75, -1.9, -29.1)
  };
  const egretG = group(northDynamic, egretAI.x, egretAI.y, egretAI.z);
  const egModel = group(egretG, 0, 0, 0); egModel.rotation.y = -Math.PI / 2;
  function buildNWEgretLeg(zOff) {
    const leg = group(egModel, 0, 0.36, zOff);
    cylinder(leg, M.dark, [0, 0, 0], [-0.03, -0.17, 0], 0.012, 6);
    cylinder(leg, M.dark, [-0.03, -0.17, 0], [0.01, -0.35, 0], 0.009, 6);
    for (const ang of [-0.45, 0, 0.45]) cylinder(leg, M.dark, [0.01, -0.35, 0], [0.01 + Math.cos(ang) * 0.065, -0.355, Math.sin(ang) * 0.065], 0.005, 4);
    cylinder(leg, M.dark, [0.01, -0.35, 0], [-0.035, -0.355, 0], 0.005, 4);
    return leg;
  }
  const egLegL = buildNWEgretLeg(-0.042);
  const egLegR = buildNWEgretLeg( 0.042);
  const egBody = group(egModel, 0, 0.38, 0);
  ellipsoid(egBody, WB.egretWhite, 0.0, 0.07, 0, 0.19, 0.10, 0.092, smoothStone);
  ellipsoid(egBody, M.cream, -0.17, 0.045, 0, 0.10, 0.032, 0.055, smoothStone);
  const egWingL = group(egBody, 0.02, 0.11, -0.075);
  ellipsoid(egWingL, WB.egretWhite, -0.04, -0.02, -0.01, 0.185, 0.074, 0.028, smoothStone);
  ellipsoid(egWingL, M.cream,       -0.11, -0.035, -0.015, 0.105, 0.046, 0.020, smoothStone);
  const egWingR = group(egBody, 0.02, 0.11,  0.075);
  ellipsoid(egWingR, WB.egretWhite, -0.04, -0.02,  0.01, 0.185, 0.074, 0.028, smoothStone);
  ellipsoid(egWingR, M.cream,       -0.11, -0.035,  0.015, 0.105, 0.046, 0.020, smoothStone);
  const egNeck = group(egBody, 0.12, 0.10, 0);
  curve(egNeck, WB.egretWhite, [[0, 0, 0], [0.08, 0.12, 0], [0.03, 0.24, 0], [0.07, 0.33, 0]], 0.026, 10, 7);
  ellipsoid(egNeck, WB.egretWhite, 0.08, 0.34, 0, 0.062, 0.044, 0.044, smoothStone);
  curve(egNeck, M.cream, [[0.03, 0.36, 0], [-0.04, 0.38, 0], [-0.11, 0.35, 0]], 0.008, 6, 4);
  for (const ez of [-0.036, 0.036]) ellipsoid(egNeck, M.dark, 0.115, 0.352, ez, 0.010, 0.010, 0.008, smoothStone);
  const egBeak = mesh(new T.ConeGeometry(0.015, 0.145, 6), M.yellow, egNeck);
  egBeak.position.set(0.195, 0.335, 0); egBeak.rotation.z = -Math.PI / 2 - 0.08;

  // [复用精致小鱼资产] 「ひかり川」9 条双鱼群（橙白锦鲤/银青溪鱼/绯红金鲤，摆尾游动 + 靠近受惊四散逃逸！）
  const riverFish = [];
  const fishPalettes = [
    [toon(0xeb7838, { noSnow: true }), toon(0xf6efe0, { noSnow: true })],
    [toon(0x7aa4b2, { noSnow: true }), toon(0xcde2e8, { noSnow: true })],
    [toon(0xd94e3c, { noSnow: true }), toon(0xf4c87a, { noSnow: true })],
  ];
  for (let fi = 0; fi < 9; fi++) {
    const [bMat, fMat] = fishPalettes[fi % 3];
    const fg = group(northDynamic, 0, curWaterY - 0.55, -24);
    fg.scale.setScalar(0.85 + (fi % 3) * 0.16);
    ellipsoid(fg, bMat, 0, 0, 0, 0.045, 0.055, 0.135, smoothStone);
    ellipsoid(fg, fMat, 0, 0.048, -0.01, 0.010, 0.035, 0.065, smoothStone);
    ellipsoid(fg, fMat, -0.045, -0.01, 0.03, 0.035, 0.010, 0.025, smoothStone);
    ellipsoid(fg, fMat,  0.045, -0.01, 0.03, 0.035, 0.010, 0.025, smoothStone);
    for (const ex of [-0.028, 0.028]) ellipsoid(fg, M.dark, ex, 0.015, 0.095, 0.010, 0.010, 0.010, smoothStone);
    const tailG = group(fg, 0, 0, -0.125);
    const tailFin = mesh(new T.ConeGeometry(0.045, 0.10, 4), fMat, tailG, false, false);
    tailFin.rotation.x = Math.PI / 2; tailFin.scale.set(0.32, 1, 1); tailFin.position.z = -0.04;
    const grp = fi < 5 ? 0 : 1;
    const cx = grp === 0 ? 5.6 : -3.8, cz = grp === 0 ? -25.0 : -26.8;
    const rx = grp === 0 ? 3.4 + (fi % 3) * 0.55 : 2.6 + (fi % 3) * 0.45;
    const rz = grp === 0 ? 2.2 + (fi % 2) * 0.45 : 2.0 + (fi % 2) * 0.35;
    const initA = fi * 1.15;
    const ix = cx + Math.cos(initA) * rx * 0.65, iz = cz + Math.sin(initA) * rz * 0.65;
    fg.position.set(ix, curWaterY - 0.35, iz);
    const poolNode = { x: ix, z: iz, y: curWaterY - 0.35, r: 0.17 };
    (window.__surfaceFishPool = window.__surfaceFishPool || []).push(poolNode);
    riverFish.push({
      g: fg, tailG, poolNode,
      cx, cz, rx, rz,
      x: ix, z: iz, y: curWaterY - 0.35, yaw: initA + Math.PI * 0.5,
      tx: ix + 0.6, tz: iz + 0.4, speed: 0.34,
      ang: initA, spd: 0.30 + (fi % 3) * 0.05,
      flee: 0, fx: 0, fz: 0, depthOff: 0.28 + (fi % 4) * 0.08,
      flopSide: (fi % 2 === 0 ? 1 : -1), flopCd: 0.3 + fi * 0.21, flopT: -1, flopDir: Math.random() * TAU, roll: 0,
      pitch: 0, jumpT: -1, jumpH: 0.26, breachCd: 4.5 + fi * 2.7 + Math.random() * 5.0, sepCd: 0
    });
  }
  function spookRiverFish(sx, sz, rad = 3.2) {
    let any = false;
    for (const f of riverFish) {
      const dx = f.g.position.x - sx, dz = f.g.position.z - sz, d = Math.hypot(dx, dz);
      if (d < rad && d > 0.01) {
        f.flee = 1.8; f.fx = (dx / d) * 3.8; f.fz = (dz / d) * 3.8; any = true;
      }
    }
    if (any) spawnShaderRipple(sx, sz, 0.72);
  }

  // 精致木质和船 + 实时悬链线软质系船绳（v3.5: 系船桩下移至大阶梯西侧翼墙外缘低台，避开整个阶梯踏步区）
  const bollardTop = V(-6.05, -1.62, -18.85);
  cylinder(northScene, WP.stone, [-6.05, bedY, -18.85], [-6.05, -1.58, -18.85], 0.16, 10);
  cylinder(northScene, WP.stoneLight, [-6.05, -1.58, -18.85], [-6.05, -1.48, -18.85], 0.21, 10);
  const boatState = { bx: -2.65, bz: -21.35, ox: 0, oz: 0, vx: 0, vz: 0, rock: 0, vRock: 0, grounded: false };
  const boatG = group(northDynamic, boatState.bx, curWaterY + 0.03, boatState.bz);
  boatG.rotation.y = 0.28;
  const hullOuter = new T.Shape();
  hullOuter.moveTo(-1.45, -0.34); hullOuter.lineTo(0.45, -0.52);
  hullOuter.quadraticCurveTo(1.18, -0.44, 1.58, 0.0);
  hullOuter.quadraticCurveTo(1.18,  0.44, 0.45, 0.52);
  hullOuter.lineTo(-1.45, 0.34); hullOuter.closePath();
  const hullGeo = new T.ExtrudeGeometry(hullOuter, { depth: 0.10, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
  hullGeo.rotateX(-Math.PI / 2);
  outline(mesh(hullGeo, WP.woodDark, boatG, true, true), lineInk, 26);

  const gunwaleShape = new T.Shape();
  gunwaleShape.moveTo(-1.45, -0.34); gunwaleShape.lineTo(0.45, -0.52);
  gunwaleShape.quadraticCurveTo(1.18, -0.44, 1.58, 0.0);
  gunwaleShape.quadraticCurveTo(1.18,  0.44, 0.45, 0.52);
  gunwaleShape.lineTo(-1.45, 0.34); gunwaleShape.closePath();
  const innerHole = new T.Path();
  innerHole.moveTo(-1.32, -0.26); innerHole.lineTo(0.42, -0.42);
  innerHole.quadraticCurveTo(1.02, -0.34, 1.38, 0.0);
  innerHole.quadraticCurveTo(1.02,  0.34, 0.42, 0.42);
  innerHole.lineTo(-1.32, 0.26); innerHole.closePath();
  gunwaleShape.holes.push(innerHole);
  const sideGeo = new T.ExtrudeGeometry(gunwaleShape, { depth: 0.34, bevelEnabled: false });
  sideGeo.rotateX(-Math.PI / 2);
  const sideMesh = mesh(sideGeo, WP.woodAged, boatG, true, true);
  sideMesh.position.y = 0.08;
  outline(sideMesh, lineInk, 26);
  box(boatG, WP.woodLight, -0.75, 0.32, 0, 0.26, 0.05, 0.68, true);
  box(boatG, WP.woodLight,  0.02, 0.33, 0, 0.28, 0.05, 0.84, true);
  box(boatG, WP.woodLight,  0.75, 0.34, 0, 0.24, 0.05, 0.66, true);
  for (const rx of [-1.05, -0.38, 0.38, 0.98]) box(boatG, WP.woodDark, rx, 0.13, 0, 0.05, 0.05, 0.56);
  for (const oz of [-0.18, 0.16]) {
    cylinder(boatG, WP.woodLight, [-0.95, 0.22, oz], [0.85, 0.38, oz + 0.08], 0.022, 6);
    box(boatG, WP.woodLight, -1.05, 0.21, oz - 0.01, 0.36, 0.02, 0.11, true);
  }
  torus(boatG, WP.rustMetal, -1.42, 0.36, 0.18, 0.055, 0.014, 8);

  const ROPE_SEGS = 14;
  const ropeSegGeo = new T.CylinderGeometry(0.023, 0.023, 1, 5);
  const ropeSegs = [];
  for (let i = 0; i < ROPE_SEGS; i++) {
    const seg = new T.Mesh(ropeSegGeo, WP.ropeStraw);
    northDynamic.add(seg);
    ropeSegs.push(seg);
  }
  const _rpA = new T.Vector3(), _rpB = new T.Vector3(), _rpDir = new T.Vector3(), _rpUp = new T.Vector3(0, 1, 0);
  function updateSoftMooringRope(t) {
    const bowWorld = V(-1.42, 0.36, 0.18).applyMatrix4(boatG.matrixWorld);
    const dist = bollardTop.distanceTo(bowWorld);
    const sagBase = boatState.grounded ? 0.52 : clamp((4.8 - dist) * 0.30 + 0.24, 0.14, 0.58);
    for (let i = 0; i < ROPE_SEGS; i++) {
      const f0 = i / ROPE_SEGS, f1 = (i + 1) / ROPE_SEGS;
      _rpA.lerpVectors(bollardTop, bowWorld, f0);
      _rpB.lerpVectors(bollardTop, bowWorld, f1);
      const droop0 = Math.sin(f0 * Math.PI) * sagBase + (boatState.grounded ? 0 : Math.sin(t * 2.1 + f0 * 5.0) * 0.025 * Math.sin(f0 * Math.PI));
      const droop1 = Math.sin(f1 * Math.PI) * sagBase + (boatState.grounded ? 0 : Math.sin(t * 2.1 + f1 * 5.0) * 0.025 * Math.sin(f1 * Math.PI));
      _rpA.y = Math.max(bedY + 0.05, _rpA.y - droop0);
      _rpB.y = Math.max(bedY + 0.05, _rpB.y - droop1);
      if (_rpA.x >= -6.05 && _rpA.x <= 2.15 && _rpA.z >= -19.45 && _rpA.z <= -15.30) {
        _rpA.y = Math.max(_rpA.y, 0.04 - clamp((-15.52 - _rpA.z) / 0.36, 0, 10) * 0.30 + 0.08);
      }
      if (_rpB.x >= -6.05 && _rpB.x <= 2.15 && _rpB.z >= -19.45 && _rpB.z <= -15.30) {
        _rpB.y = Math.max(_rpB.y, 0.04 - clamp((-15.52 - _rpB.z) / 0.36, 0, 10) * 0.30 + 0.08);
      }
      _rpDir.subVectors(_rpB, _rpA);
      const segLen = Math.max(0.001, _rpDir.length());
      const seg = ropeSegs[i];
      seg.position.copy(_rpA).addScaledVector(_rpDir, 0.5);
      seg.scale.set(1, segLen + 0.012, 1);
      seg.quaternion.setFromUnitVectors(_rpUp, _rpDir.normalize());
    }
  }

  // [半浮在水面上的雾蓝旧自行车] 使用全局公共资产工厂 HKProps.buildBicycle，归属 #6 且单区独立不缺失
  // 浮具以默认水位 (-2.15 - 0.16 = -2.31) 作为初始静浮高度；下一行按实时 curWaterY 校正，不改变原有漂浮逻辑。
  const { root: bikeG } = HKProps.buildBicycle(northDynamic, {
    variant: 'mamachari', x: 3.65, y: -2.31, z: -19.25,
    seed: 610, weathering: 0.82, name: '北岸半浮旧自行车',
  });
  bikeG.userData.__hkWaterFloating = true;
  const bikePos = { x: 3.65, z: -19.25, vx: 0, vz: 0, yawOff: 0, vYaw: 0, bobBoost: 0 };
  bikeG.position.set(bikePos.x, curWaterY - 0.16, bikePos.z);

  // 老旧木质系船桩群 + 可俯冲捕鱼翠鸟 + 半沉轮胎/路牌
  _pushObsBox(boatState.bx, boatState.bz, 1.38, 0.50, -3.70, -1.20, 'wooden_boat', false);
  _pushObsBox(5.15, -20.80, 0.42, 0.42, riverBedY(5.15, -20.80) - 0.10, riverBedY(5.15, -20.80) + 0.55, 'sunken_tire', false);
  // [v3.5 sunken_sign 改为在构造后基于真实世界坐标精确注册共享碰撞盒]
  for (const [px, pz, h, tilt] of [
    [-6.15, -20.40, 2.35, 0.00], [-5.75, -21.05, 2.05, -0.06], [-6.45, -21.85, 1.85, 0.11],
    [ 8.65, -18.25, 2.25, -0.05], [ 9.25, -18.60, 1.90, 0.09], [-5.35, -25.80, 2.45, 0.04],
  ]) {
    const pg = group(northScene, px, bedY, pz);
    pg.rotation.set(tilt, px, tilt * 0.7);
    cylinder(pg, WP.woodDark, [0, 0, 0], [0, h, 0], 0.11, 8);
    torus(pg, WP.ropeStraw, 0, h - 0.35, 0, 0.125, 0.025, 10).rotation.x = Math.PI / 2;
    _pushObsBox(px, pz, 0.16, 0.16, bedY - 0.10, bedY + h + 0.10, 'mooring_post', false);
    if (Math.abs(px - (-5.35)) < 0.05 && Math.abs(pz - (-25.80)) < 0.05) {
      pg.updateMatrixWorld(true);
      const topW = V(0, h, 0).applyMatrix4(pg.matrixWorld);
      window.__kfPostTopWorld = { x: topW.x, y: topW.y, z: topW.z };
    }
  }
  const kfHome = V(-5.35, bedY + 2.52, -25.80);
  const kfG = group(northDynamic, kfHome.x, kfHome.y, kfHome.z); kfG.visible = false;
  ellipsoid(kfG, WB.kingfisher, 0, 0.04, 0, 0.075, 0.085, 0.11, smoothStone);
  ellipsoid(kfG, WB.kfBelly,    0, 0.00, 0.02, 0.055, 0.055, 0.08, smoothStone);
  ellipsoid(kfG, WB.kingfisher, 0, 0.11, 0.07, 0.055, 0.052, 0.06, smoothStone);
  cylinder(kfG, WB.duckBeak, [0, 0.11, 0.11], [0, 0.09, 0.24], 0.012, 5);
  let kfDiveT = -1;

  // [HKProps v3.2] 河床半沉旧轮胎（轴向圆柱精确碰撞，底部落在河床 y≈-3.586，仍由水面包裹呈半沉态）
  HKProps.buildDebrisScatter(northScene, {
    variant: 'tire', x: 5.15, y: -3.586, z: -20.80, ry: 0.40,
    seed: 619, weathering: 0.88, name: '河床半沉旧轮胎',
  });
  const sunkenSign = group(northScene, 7.40, riverBedY(7.40, -24.60), -24.60);
  sunkenSign.rotation.set(0.32, -0.55, -0.28);
  cylinder(sunkenSign, WP.rustMetal, [0, 0, 0], [0, 2.35, 0], 0.04, 7);
  box(sunkenSign, WB.signBlue, 0, 2.05, 0, 0.66, 0.46, 0.04, true);
  box(sunkenSign, M.cream,     0, 2.05, 0.025, 0.50, 0.08, 0.01);
  sunkenSign.updateMatrixWorld(true);
  {
    const sb = new T.Box3().setFromObject(sunkenSign);
    const scx = (sb.min.x + sb.max.x) * 0.5, scz = (sb.min.z + sb.max.z) * 0.5;
    const shx = Math.max(0.22, (sb.max.x - sb.min.x) * 0.5), shz = Math.max(0.22, (sb.max.z - sb.min.z) * 0.5);
    _pushObsBox(scx, scz, shx, shz, sb.min.y, sb.max.y, 'sunken_sign', false);
    if (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.staticBoxes)) {
      Physics3D.staticBoxes.push({ x0: scx - shx, x1: scx + shx, y0: sb.min.y, y1: sb.max.y, z0: scz - shz, z1: scz + shz });
    }
  }

  // [两栖高精度绿头鸭群] 水深时游水，退水露滩时自动切换为河滩摇摆漫步！
  function buildDetailedDuck() {
    const g = group(northDynamic, 0, curWaterY + 0.04, 0);
    ellipsoid(g, WB.duckBody,   0, 0.08, 0, 0.13, 0.10, 0.22, smoothStone);
    ellipsoid(g, WB.duckBreast, 0, 0.09, 0.12, 0.105, 0.085, 0.10, smoothStone);
    const wingL = group(g, -0.11, 0.10, -0.02); ellipsoid(wingL, WB.duckWing, -0.02, 0, 0, 0.045, 0.075, 0.17, smoothStone);
    const wingR = group(g,  0.11, 0.10, -0.02); ellipsoid(wingR, WB.duckWing,  0.02, 0, 0, 0.045, 0.075, 0.17, smoothStone);
    const tail = mesh(new T.ConeGeometry(0.065, 0.14, 6), WB.duckWing, g, true, true);
    tail.position.set(0, 0.14, -0.23); tail.rotation.x = -0.95;
    const neckG = group(g, 0, 0.14, 0.16);
    cylinder(neckG, WB.duckHead, [0, 0, 0], [0, 0.12, 0.04], 0.042, 8);
    torus(neckG, WB.duckNeckRing, 0, 0.035, 0.012, 0.044, 0.011, 10).rotation.x = Math.PI / 2;
    ellipsoid(neckG, WB.duckHead, 0, 0.145, 0.055, 0.062, 0.058, 0.075, smoothStone);
    rounded(neckG, WB.duckBeak, 0, 0.135, 0.145, 0.048, 0.022, 0.085, 0.008);
    ellipsoid(neckG, M.dark, -0.048, 0.16, 0.075, 0.012, 0.012, 0.012, smoothStone);
    ellipsoid(neckG, M.dark,  0.048, 0.16, 0.075, 0.012, 0.012, 0.012, smoothStone);
    const footL = group(g, -0.055, 0.02, 0); box(footL, WB.duckFoot, 0, -0.02, 0.02, 0.048, 0.016, 0.08);
    const footR = group(g,  0.055, 0.02, 0); box(footR, WB.duckFoot, 0, -0.02, 0.02, 0.048, 0.016, 0.08);
    return { g, wingL, wingR, neckG, footL, footR };
  }
  const duckFleet = [
    { cx: 2.2, cz: -23.4, rx: 3.4, rz: 1.9, spd: 0.25, phase: 0.0,   boost: 0, walking: false, ...buildDetailedDuck() },
    { cx: 2.2, cz: -23.4, rx: 3.1, rz: 1.6, spd: 0.25, phase: -0.42, boost: 0, walking: false, ...buildDetailedDuck() },
    { cx: 2.2, cz: -23.4, rx: 3.7, rz: 2.2, spd: 0.23, phase: -0.88, boost: 0, walking: false, ...buildDetailedDuck() },
  ];
  window.__legacyNorthAnimals = { duckFleet, kfG, egretG, riverFish, riverBedY, getWaterY: () => curWaterY, bedY };

  // 2E. [全新升级：吉卜力/三渲二自定义流动河水 Shader + 剔透微缩水切面 Shader！]
  const ripPool = [];
  for (let i = 0; i < 12; i++) ripPool.push(new T.Vector4(0, -25, -99, 0));
  const riverUniforms = {
    uTime:     { value: 0 },
    uWaterY:   { value: curWaterY },
    uNightK:   globalNightK,
    uSunsetK:  globalSunsetK,
    uSunDir:   globalSunDir,
    uSunCol:   globalSunCol,
    uSkyRefl:  globalSkyRefl,
    uRip:      { value: ripPool },
  };
  let nextRipSlot = 0;
  function spawnShaderRipple(rx, rz, str = 1.0) {
    ripPool[nextRipSlot % 12].set(rx, rz, riverUniforms.uTime.value, str);
    nextRipSlot++;
  }

  const riverTopMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: riverUniforms,
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uWaterY, uNightK, uSunsetK;
      uniform vec3 uSunDir, uSunCol, uSkyRefl;
      uniform vec4 uRip[12];
      varying vec3 vW;

      vec2 hash2(vec2 p){
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        float a = fract(sin(dot(i, vec2(127.1,311.7)))*43758.5453);
        float b = fract(sin(dot(i+vec2(1.,0.), vec2(127.1,311.7)))*43758.5453);
        float c = fract(sin(dot(i+vec2(0.,1.), vec2(127.1,311.7)))*43758.5453);
        float d = fract(sin(dot(i+vec2(1.,1.), vec2(127.1,311.7)))*43758.5453);
        return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
      }
      float fbm(vec2 p){
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 3; i++) {
          s += a * vnoise(p);
          p = rot * p * 2.05 + vec2(9.2, 5.7);
          a *= 0.5;
        }
        return s;
      }
      float voronoiEdge(vec2 p){
        vec2 n = floor(p), f = fract(p);
        float md = 8.0, md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = 0.5 + 0.40 * sin(uTime * 0.78 + 6.2831 * hash2(n + g));
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md) { md2 = md; md = d; } else if (d < md2) { md2 = d; }
          }
        }
        return smoothstep(0.14, 0.03, sqrt(md2) - sqrt(md));
      }

      void main() {
        vec2 p = vW.xz;
        float dShoal = length(vec2((p.x + 0.8) / 3.4, (p.y + 29.1) / 2.2));
        float shoalH = -3.65 + (1.0 - smoothstep(0.25, 1.08, dShoal)) * 1.70;
        float westShallow = smoothstep(-6.5, -13.5, p.x) * smoothstep(-25.5, -18.5, p.y) * 1.65;
        float bankShallow = smoothstep(-20.2, -16.8, p.y) * 0.95;
        float approxBed = max(shoalH, -3.65 + westShallow + bankShallow);
        float depth = clamp((uWaterY - approxBed) / 1.85, 0.0, 1.0);

        // [纯正三渲二 2D 动画阶梯水色] 3 阶清晰手绘水深色块
        float wWarp = fbm(p * 0.42 + vec2(uTime * 0.20, -uTime * 0.03));
        float dStep = depth + (wWarp - 0.5) * 0.14;
        vec3 cShallow = mix(vec3(0.49, 0.84, 0.80), vec3(0.16, 0.36, 0.44), uNightK);
        vec3 cMid     = mix(vec3(0.29, 0.67, 0.69), vec3(0.10, 0.25, 0.34), uNightK);
        vec3 cDeep    = mix(vec3(0.18, 0.49, 0.58), vec3(0.06, 0.16, 0.25), uNightK);
        vec3 col = mix(cShallow, cMid, smoothstep(0.18, 0.26, dStep));
        col = mix(col, cDeep, smoothstep(0.56, 0.64, dStep));

        // 2D 动画手绘硬边焦散网
        float cNet = voronoiEdge(p * 0.56 + vec2(uTime * 0.16, wWarp * 0.55));
        float celCaustic = smoothstep(0.42, 0.56, cNet) * (1.0 - smoothstep(0.45, 0.85, depth));
        col = mix(col, mix(vec3(0.76, 0.96, 0.94), uSunCol, 0.35), celCaustic * (0.32 - uNightK * 0.20));

        // [随真实太阳/月亮方位联动的 2D 动画长条水波光斑（金波/银波）]
        vec2 sunDir2 = normalize(uSunDir.xz + vec2(0.001));
        vec2 sunPerp = vec2(-sunDir2.y, sunDir2.x);
        float along = dot(p, sunDir2);
        float across = dot(p, sunPerp);
        float waveCell = fbm(vec2(along * 0.45 + uTime * 0.28, across * 1.45 - uTime * 0.10));
        float bandMask = smoothstep(0.64 - uSunsetK * 0.14, 0.70 - uSunsetK * 0.14, waveCell);
        float sparkle = smoothstep(0.79, 0.84, fbm(p * 2.1 + vec2(uTime * 0.35, -uTime * 0.15)));
        vec3 reflTint = mix(uSkyRefl, uSunCol, 0.55 + uSunsetK * 0.42);
        col = mix(col, reflTint, bandMask * (0.26 + uSunsetK * 0.42));
        col = mix(col, mix(vec3(1.0, 0.99, 0.92), uSunCol, 0.5), sparkle * (0.58 - uNightK * 0.25));

        // 2D 动画贴边断续手绘细泡沫线（彻底消除夜晚大白块，并随昼夜自动压暗！）
        float fNoise = fbm(p * 2.15 + vec2(uTime * 0.20, -uTime * 0.05));
        float breakMask = smoothstep(0.34, 0.66, fNoise);
        float edgeLine = smoothstep(0.075, 0.020, depth + (fNoise - 0.5) * 0.045) * breakMask * 0.68;
        float dPier  = length((p - vec2(16.90, -25.55)) * vec2(0.46, 0.84));
        float dTruss = length((p - vec2(13.55, -29.85)) * vec2(0.50, 0.76));
        float dStump = length((p - vec2(16.90, -33.85)) * vec2(0.46, 0.82));
        float obsLine = (smoothstep(0.14, 0.02, abs(dPier  - 1.02 + (fNoise - 0.5) * 0.14))
                       + smoothstep(0.13, 0.02, abs(dTruss - 0.96 + (fNoise - 0.5) * 0.14))
                       + smoothstep(0.14, 0.02, abs(dStump - 1.00 + (fNoise - 0.5) * 0.14))) * breakMask * 0.62;

        // 柔和自然的 2D 手绘断续水纹细弧（取代僵硬反复的白色同心大圈！）
        float ripLines = 0.0;
        for (int i = 0; i < 12; i++) {
          vec4 rp = uRip[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 1.55 && rp.w > 0.01) {
            vec2 dv = p - rp.xy;
            float d = length(dv);
            float life = 1.0 - age / 1.55;
            float fade = life * life;
            float rad = 0.16 + age * 0.68;
            float angNoise = fbm(dv * 2.8 + vec2(rp.x * 1.7 + uTime * 0.4, rp.y * 1.3));
            float arcBreak = smoothstep(0.36, 0.68, angNoise);
            float r1 = smoothstep(0.055, 0.014, abs(d - rad + (angNoise - 0.5) * 0.09)) * arcBreak;
            float r2 = smoothstep(0.040, 0.012, abs(d - max(0.06, rad - 0.24))) * (1.0 - arcBreak * 0.5) * 0.35;
            ripLines += (r1 + r2) * fade * clamp(rp.w, 0.0, 0.85);
          }
        }
        vec3 foamDay   = mix(vec3(0.92, 0.98, 0.97), uSunCol, uSunsetK * 0.38);
        vec3 foamNight = vec3(0.24, 0.44, 0.52);
        vec3 foamCol   = mix(foamDay, foamNight, clamp(uNightK * 0.86, 0.0, 0.88));
        vec3 ripCol    = mix(cShallow * 1.28 + vec3(0.08), foamCol, 0.45);
        float foam2D   = clamp(edgeLine + obsLine, 0.0, 0.65);
        col = mix(col, foamCol, foam2D);
        col = mix(col, ripCol, clamp(ripLines * 0.34, 0.0, 0.42));

        float alpha = mix(0.46, 0.76, depth) + foam2D * 0.18 + bandMask * 0.08;
        gl_FragColor = vec4(col, clamp(alpha, 0.44, 0.90));
      }
    `
  });

  const riverSideMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: riverUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uNightK;
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vec3 topC = mix(vec3(0.40, 0.76, 0.76), vec3(0.16, 0.34, 0.42), uNightK);
        vec3 botC = mix(vec3(0.15, 0.40, 0.46), vec3(0.06, 0.15, 0.22), uNightK);
        vec3 col = mix(botC, topC, smoothstep(0.0, 1.0, vUv.y));
        // 水下斜射微弱日光束
        float ray = smoothstep(0.65, 0.95, sin((vW.x + vW.z) * 0.55 + vUv.y * 2.2 + uTime * 0.35) * 0.5 + 0.5);
        col += vec3(0.14, 0.22, 0.20) * ray * vUv.y * (1.0 - uNightK * 0.7);
        // 顶部清亮水膜高光边缘
        float meniscus = smoothstep(0.955, 0.995, vUv.y);
        col = mix(col, vec3(0.88, 0.97, 0.96), meniscus * 0.75);
        gl_FragColor = vec4(col, mix(0.54, 0.38, vUv.y) + meniscus * 0.30);
      }
    `
  });

  const waterLen = 18.55, waterCZ = -25.475;
  const fullWaterX1 = 35.50, fullWaterW = fullWaterX1 - xMin, fullWaterCX = (xMin + fullWaterX1) * 0.5;
  window.__riverShared = { riverTopMat, riverSideMat, bedY, zNorth, waterLen, waterCZ, getWaterY: () => curWaterY };
  // 统一合并为单张贯穿东西全河道的连续水面与北侧水断面，从根源消除 x=19.50 重影与接缝线！
  const wPlane = mesh(new T.PlaneGeometry(fullWaterW - 0.04, waterLen), riverTopMat, northDynamic, false, false);
  wPlane.rotation.x = -Math.PI / 2; wPlane.position.set(fullWaterCX, curWaterY, waterCZ);
  const wNorth = mesh(new T.PlaneGeometry(fullWaterW - 0.04, 1), riverSideMat, northDynamic, false, false);
  const wEast  = mesh(new T.PlaneGeometry(17.40, 1), riverSideMat, northDynamic, false, false); wEast.rotation.y = Math.PI / 2;
  const wWest  = mesh(new T.PlaneGeometry(11.40, 1), riverSideMat, northDynamic, false, false); wWest.rotation.y = -Math.PI / 2;

  // [真实物理倾泻水幕 + 动态波动暗渠水体 + 书店地下室扩散涟漪水体 Shader！]
  const floodUniforms = {
    uTime:     riverUniforms.uTime,
    uNightK:   riverUniforms.uNightK,
    uFlowStr:  { value: 0.6 },
    uImpactXZ: { value: new T.Vector2(culX, -6.42) },
  };
  const culvertWaterMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: floodUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uNightK;
      varying vec2 vUv;
      void main() {
        float flow = sin(vUv.y * 28.0 - uTime * 5.2 + sin(vUv.x * 9.0) * 1.2) * 0.5 + 0.5;
        float streak = smoothstep(0.68, 0.92, flow);
        float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        vec3 col = mix(vec3(0.24, 0.58, 0.62), vec3(0.10, 0.25, 0.32), uNightK);
        col = mix(col, vec3(0.84, 0.96, 0.95), streak * 0.34 + (1.0 - edge) * 0.28);
        gl_FragColor = vec4(col, 0.68);
      }
    `
  });
  const basementWaterMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: floodUniforms,
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uNightK, uFlowStr;
      uniform vec2 uImpactXZ;
      varying vec3 vW;
      void main() {
        vec2 p = vW.xz;
        float d = length(p - uImpactXZ);
        float wave = sin(d * 8.5 - uTime * 5.5) * 0.5 + 0.5;
        float ring = smoothstep(0.72, 0.96, wave) * exp(-d * 0.55) * uFlowStr;
        float splashCore = smoothstep(0.72, 0.12, d) * (0.55 + 0.45 * sin(uTime * 11.0 + d * 12.0)) * uFlowStr;
        float caustic = smoothstep(0.66, 0.88, sin(p.x * 2.4 + uTime * 1.1) * cos(p.y * 2.1 - uTime * 0.9) * 0.5 + 0.5);
        vec3 col = mix(vec3(0.22, 0.54, 0.58), vec3(0.09, 0.24, 0.30), uNightK);
        vec3 foamTint = mix(vec3(0.86, 0.97, 0.96), vec3(0.26, 0.48, 0.56), clamp(uNightK * 0.85, 0.0, 0.88));
        col = mix(col, foamTint, clamp(ring * 0.36 + splashCore * 0.42 + caustic * 0.14, 0.0, 0.68));
        gl_FragColor = vec4(col, clamp(0.62 + splashCore * 0.16, 0.58, 0.86));
      }
    `
  });
  const waterfallMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: floodUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uNightK;
      varying vec2 vUv;
      void main() {
        // vUv.y: 0=管口顶部出发, 1=坠落到底部水花冲击处
        float tFlow = vUv.y * 10.0 - uTime * 7.5;
        float rib1 = sin(vUv.x * 22.0 + sin(tFlow * 0.9) * 1.6) * 0.5 + 0.5;
        float rib2 = sin(tFlow * 2.2 + vUv.x * 11.0) * 0.5 + 0.5;
        float foam = smoothstep(0.55, 0.90, rib1 * 0.6 + rib2 * 0.55);
        float bottomSplash = smoothstep(0.72, 1.0, vUv.y);
        float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        vec3 baseC = mix(vec3(0.36, 0.74, 0.78), vec3(0.14, 0.34, 0.42), uNightK);
        vec3 wfFoam = mix(vec3(0.88, 0.98, 0.98), vec3(0.28, 0.52, 0.60), clamp(uNightK * 0.85, 0.0, 0.88));
        float topSmooth = smoothstep(0.0, 0.10, vUv.y);
        vec3 col = mix(baseC, wfFoam, clamp(foam * 0.45 + bottomSplash * 0.42, 0.0, 0.72));
        float alpha = sideFade * (0.64 + foam * 0.18 + bottomSplash * 0.14) * (0.72 + 0.28 * topSmooth);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `
  });

  const culvertWater = mesh(new T.PlaneGeometry(culR * 1.85, culLen), culvertWaterMat, northDynamic, false, false);
  culvertWater.rotation.x = -Math.PI / 2;
  const basementWater = mesh(new T.PlaneGeometry(5.52, 8.20), basementWaterMat, northDynamic, false, false);
  basementWater.rotation.x = -Math.PI / 2;
  basementWater.position.set(10.75, -4.21, -3.15);

  // 真实重力抛物线水流网格（贴合圆形管底弧度自然倾泻而下，随水位实时重算抛物线落点！）
  const wfSegU = 14, wfSegV = 14;
  const wfGeo = new T.BufferGeometry();
  const wfPosArr = new Float32Array((wfSegU + 1) * (wfSegV + 1) * 3);
  const wfUvArr  = new Float32Array((wfSegU + 1) * (wfSegV + 1) * 2);
  const wfIdx = [];
  for (let iv = 0; iv <= wfSegV; iv++) {
    for (let iu = 0; iu <= wfSegU; iu++) {
      const k = iv * (wfSegU + 1) + iu;
      wfUvArr[k * 2] = iu / wfSegU;
      wfUvArr[k * 2 + 1] = iv / wfSegV;
    }
  }
  for (let iv = 0; iv < wfSegV; iv++) {
    for (let iu = 0; iu < wfSegU; iu++) {
      const a = iv * (wfSegU + 1) + iu;
      wfIdx.push(a, a + wfSegU + 1, a + 1, a + 1, a + wfSegU + 1, a + wfSegU + 2);
    }
  }
  wfGeo.setAttribute('position', new T.BufferAttribute(wfPosArr, 3));
  wfGeo.setAttribute('uv', new T.BufferAttribute(wfUvArr, 2));
  wfGeo.setIndex(wfIdx);
  const waterfallMesh = mesh(wfGeo, waterfallMat, northDynamic, false, false);

  // 瀑布砸落处动态飞溅水珠（14 颗实时抛物线弹跳水滴）
  const splashDrops = [];
  const dropGeo = new T.SphereGeometry(0.015, 6, 5);
  const dropMat = new T.MeshBasicMaterial({ color: 0x9edce0, transparent: true, opacity: 0.52 });
  for (let i = 0; i < 14; i++) {
    const dm = new T.Mesh(dropGeo, dropMat);
    northDynamic.add(dm);
    splashDrops.push({ m: dm, ph: i / 14, vx: (Math.sin(i * 3.7) * 0.42), vz: 0.15 + ((i * 7) % 5) * 0.08 });
  }
  let curBaseWaterY = -3.45, curImpactZ = -6.42, curWaterfallOn = false;

  function rebuildWaterfallGeo(topY, botY) {
    const dropH = Math.max(0.12, topY - botY);
    const dy = clamp(topY - culCenterY, -culR + 0.04, culR - 0.04);
    const maxAng = Math.acos(clamp(-dy / culR, -0.95, 0.95));
    const speedZ = 0.55 + clamp((topY - culFloorY) * 0.48, 0.12, 0.75);
    curImpactZ = -7.14 + speedZ * Math.sqrt(dropH * 0.95);
    floodUniforms.uImpactXZ.value.set(culX, curImpactZ);
    for (let iv = 0; iv <= wfSegV; iv++) {
      const fv = iv / wfSegV;
      // 真实重力抛物线：y 随 fv^2 加速下坠，z 随 fv 向前抛出！
      const yDrop = fv * fv * dropH;
      // 从涵管内部 z=-7.32 顺滑探出管口圆唇，彻底消除管口断层与底部透空！
      const zOut = -7.32 + fv * (0.22 + speedZ * Math.sqrt(dropH * 0.95));
      for (let iu = 0; iu <= wfSegU; iu++) {
        const fu = (iu / wfSegU) * 2 - 1; // -1 .. +1
        const ang = fu * maxAng * 0.92;
        const arcX = culX + Math.sin(ang) * (culR - 0.03) * (1.0 + fv * 0.18);
        const arcLipY = Math.min(topY, culCenterY - Math.cos(ang) * (culR - 0.03));
        const px = arcX;
        const py = Math.max(botY - 0.04, mix(topY, arcLipY, 0.35) - yDrop);
        const pz = zOut + (1 - Math.abs(fu)) * 0.06 * fv;
        const k = (iv * (wfSegU + 1) + iu) * 3;
        wfPosArr[k] = px; wfPosArr[k + 1] = py; wfPosArr[k + 2] = pz;
      }
    }
    wfGeo.attributes.position.needsUpdate = true;
    wfGeo.computeVertexNormals();
  }

  // 将北侧河道、圆形暗渠与书店地下室倒灌水体接入全局 AssetRegistry.waterZones，实现全场景统一重力与浮力物理！
  const northRiverZone    = { name: 'ひかり川',     y: curWaterY, minY: -4.2, maxY: curWaterY + 0.35, box: { x0: -19.25, x1: 35.50, z0: -34.75, z1: -15.35 } };
  const culvertWaterZone  = { name: '排水涵管积水', y: curWaterY, minY: -3.2, maxY: -99,              box: { x0: 10.65,  x1: 12.15, z0: -17.45, z1: -7.20 } };
  const basementFloodZone = { name: '地下室倒灌水', y: -4.21,     minY: -4.4, maxY: -99,              box: { x0: 7.95,   x1: 13.55, z0: -7.25,  z1: 1.05 } };
  if (typeof AssetRegistry !== 'undefined' && AssetRegistry.waterZones) {
    AssetRegistry.waterZones.push(northRiverZone, culvertWaterZone, basementFloodZone);
  }
  // 在书店地下室补充可随涨水自然悬浮的散落旧书与木箱（绑定完整 Physics3D 密度与浮力！）
  if (typeof Physics3D !== 'undefined' && typeof AssetRegistry !== 'undefined') {
    const floatBooks = [
      [10.25, -4.20, -4.65, M.red], [10.62, -4.20, -4.22, M.jade], [11.15, -4.20, -5.05, M.yellow],
      [9.35,  -4.20, -3.45, M.coral], [12.05, -4.20, -4.40, M.steel], [10.85, -4.20, -2.85, M.red],
    ];
    for (const [bx, by, bz, bm] of floatBooks) {
      const bk = AssetRegistry.spawnBook(bx, by, bz, bm);
      bk.rotation.y = bx * 2.1;
      Physics3D.addBody(bk, { name: '地下室旧书', hx: 0.11, hy: 0.025, hz: 0.08, cy: 0.0, r: 0.12, mass: 0.28, density: 0.52, matType: 'book', buoyant: true, mode: 'tumble' });
    }
    for (const [cx, cz, ry] of [[9.15, -4.85, 0.32], [12.35, -5.15, -0.24]]) {
      const cg = group(dynProps, cx, -4.02, cz); cg.rotation.y = ry;
      box(cg, WP.woodAged, 0, 0.18, 0, 0.48, 0.36, 0.38, true);
      box(cg, WP.woodLight, 0, 0.36, 0, 0.50, 0.04, 0.40, true);
      Physics3D.addBody(cg, { name: '地下室旧木箱', hx: 0.25, hy: 0.19, hz: 0.20, cy: 0.19, r: 0.30, mass: 0.65, density: 0.58, matType: 'wood', buoyant: true });
    }
  }

  function applyWaterLevel(newY, markDirty = false) {
    curWaterY = clamp(newY, -3.55, -1.65);
    riverUniforms.uWaterY.value = curWaterY;
    const h = Math.max(0.05, curWaterY - bedY);
    const midY = (curWaterY + bedY) * 0.5;
    wPlane.position.y = curWaterY;
    wNorth.scale.y = h; wNorth.position.set(fullWaterCX, midY, zNorth + 0.01);
    wEast.visible = false;
    if (typeof window.__onEastWaterLevel === 'function') window.__onEastWaterLevel(curWaterY, bedY, h, midY);
    wWest.scale.y  = h; wWest.position.set(xMin + 0.01, midY, -29.05);

    const overCulvert = curWaterY > culFloorY + 0.04;
    culvertWater.visible = overCulvert;
    if (overCulvert) {
      const cy = Math.min(curWaterY, culTopY - 0.08);
      const dy = cy - culCenterY;
      const chordW = Math.max(0.25, 2.0 * Math.sqrt(Math.max(0.02, culR * culR - dy * dy)) - 0.04);
      culvertWater.scale.x = chordW / (culR * 1.85);
      culvertWater.position.set(culX, cy, culCZ);
    }
    const floodK = smoothstep(culFloorY, -1.70, curWaterY);
    curBaseWaterY = mix(-4.21, Math.min(curWaterY, -1.80), floodK);
    basementWater.position.y = curBaseWaterY;
    basementWater.visible = floodK > 0.01;

    curWaterfallOn = overCulvert && (curWaterY > curBaseWaterY + 0.14);
    waterfallMesh.visible = curWaterfallOn;
    floodUniforms.uFlowStr.value = curWaterfallOn ? clamp((curWaterY - culFloorY) * 1.2, 0.25, 1.0) : 0.0;
    if (curWaterfallOn) {
      rebuildWaterfallGeo(Math.min(curWaterY, culTopY - 0.08), curBaseWaterY);
    }
    for (const d of splashDrops) d.m.visible = curWaterfallOn;

    // 同步注册并更新 AssetRegistry 动态水体区，唤醒所有受淹刚体触发统一浮力/沉底物理！
    northRiverZone.y = curWaterY; northRiverZone.maxY = curWaterY + 0.35;
    culvertWaterZone.y = Math.min(curWaterY, culTopY - 0.08);
    culvertWaterZone.maxY = overCulvert ? culvertWaterZone.y + 0.30 : -99;
    basementFloodZone.y = curBaseWaterY;
    basementFloodZone.maxY = floodK > 0.01 ? curBaseWaterY + 0.35 : -99;
    if (typeof Physics3D !== 'undefined' && Physics3D.bodies) {
      for (const b of Physics3D.bodies) {
        const bp = b.obj.position;
        if (bp.z < 1.2 && bp.y < -1.0) Physics3D.wake(b);
      }
    }

    const lbl = document.getElementById('waterLevelLabel');
    if (lbl) {
      const tag = curWaterY < -2.96 ? '枯水' : (curWaterY > -1.92 ? '涨水倒灌' : '平水');
      lbl.textContent = `${tag} ${curWaterY.toFixed(2)}m`;
    }
    if (markDirty) dirty = true;
  }
  applyWaterLevel(curWaterY, false);

  const waterSlider = document.getElementById('waterLevelSlider');
  if (waterSlider) waterSlider.addEventListener('input', (e) => {
    const newWY = parseFloat(e.target.value);
    applyWaterLevel(newWY, true);
    if (typeof HKAnimalCtx !== 'undefined' && HKAnimalCtx.data) {
      const wasLow = !!HKAnimalCtx.data.lowWaterMode;
      const isLow = (newWY - bedY) <= 0.32;
      HKAnimalCtx.data.poolY = newWY;
      HKAnimalCtx.data.lowWaterMode = isLow;
      if (isLow && !wasLow && typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
        InteractionSystem.showToast('⚠️ 极低水位：河鱼与锦鲤已退入深水河床搁浅扑腾，鸭群改为河床摇摆行走！', 3400);
      } else if (!isLow && wasLow && typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
        InteractionSystem.showToast('🌊 水位回升：鱼群翻正恢复自由游动！', 2800);
      }
    }
  });

  // ---------- 3. A区：配色统一大跨度跨河钢桁架桥 + 零穿模铰链下弯断桥 ----------
  const railX = 16.90;
  box(northScene, M.concrete, railX, 4.92, -11.425, 3.24, 0.76, 8.35, true);
  box(northScene, M.slab,     railX - 1.50, 5.56, -11.425, 0.22, 0.54, 8.35, true);
  // 东侧混凝土护栏在 z ∈ [-15.20 .. -12.60] 处被第3节脱轨车厢撞出 ExtrudeGeometry 一体成型锯齿崩裂缺口（彻底杜绝小方块！）
  (function buildJaggedParapetBreach() {
    // 局部不规则多面体混凝土碎渣生成器（零立方体小方块！）
    function rubbleChunk(x, y, z, sx, sy, sz, seed, mat) {
      const g = new T.IcosahedronGeometry(0.5, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
        const n = 0.80 + 0.30 * Math.sin(vx * 6.3 + seed) * Math.cos(vy * 5.7 - seed * 0.8) + 0.14 * Math.sin(vz * 8.1 + seed);
        p.setXYZ(i, vx * sx * n, vy * sy * n, vz * sz * n);
      }
      g.computeVertexNormals();
      const m = mesh(g, mat, northScene, true, true);
      m.position.set(x, y, z);
      m.rotation.set(seed * 0.5, seed * 1.1, seed * 0.3);
      outline(m, lineInk, 34);
      return m;
    }
    // A) ExtrudeGeometry 一体成型东侧完整护栏 + 真实锯齿状崩裂缺口 + 残存参差矮茬 + 北端断口（无任何小方块拼凑！）
    // 2D Shape 坐标系：sx 映射为 world -z（范围 7.25 .. 15.60），sy 映射为 world y（范围 5.29 .. 5.83）
    const sh = new T.Shape();
    sh.moveTo(7.25, 5.29);
    sh.lineTo(15.60, 5.29); // 底缘紧贴桥面
    sh.lineTo(15.60, 5.83); // 北端完整高度
    sh.lineTo(15.32, 5.83);
    // 北端锯齿崩裂断茬
    sh.lineTo(15.22, 5.66);
    sh.lineTo(15.10, 5.54);
    sh.lineTo(15.00, 5.40);
    sh.lineTo(14.78, 5.36);
    // 缺口中部参差崩缺矮茬
    sh.lineTo(14.32, 5.33);
    sh.lineTo(13.92, 5.39);
    sh.lineTo(13.48, 5.34);
    sh.lineTo(13.06, 5.38);
    // 南端锯齿崩裂断茬
    sh.lineTo(12.88, 5.48);
    sh.lineTo(12.76, 5.58);
    sh.lineTo(12.66, 5.74);
    sh.lineTo(12.54, 5.83);
    sh.lineTo(7.25, 5.83); // 南端完整护栏顶缘
    sh.closePath();
    const parGeo = new T.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1 });
    // 将 Shape 平面 (X->-Z, Y->Y, Z_extrude->X) 精准旋转到 railX + 1.39 .. railX + 1.61
    parGeo.rotateY(Math.PI / 2);
    parGeo.translate(railX + 1.39, 0, 0);
    const parM = mesh(parGeo, M.slab, northScene, true, true);
    outline(parM, lineInk, 34);

    // B) 沿锯齿断茬内自然弯折伸出的细锈蚀钢筋笼（向东+X/下弯折）
    for (const [z0, y0, dx, dy, dz, droop] of [
      [-12.68, 5.70, 0.44, -0.12, -0.26, 0.08], [-12.78, 5.54, 0.56, -0.24, -0.20, 0.14],
      [-12.94, 5.42, 0.48, -0.32, -0.16, 0.12], [-13.55, 5.34, 0.36, -0.34, -0.18, 0.10],
      [-14.28, 5.34, 0.40, -0.36, -0.14, 0.12], [-14.98, 5.40, 0.50, -0.28,  0.14, 0.12],
      [-15.14, 5.56, 0.54, -0.20,  0.22, 0.12], [-15.26, 5.70, 0.42, -0.12,  0.24, 0.08],
    ]) {
      const p0 = [railX + 1.48, y0, z0];
      const p1 = [railX + 1.48 + dx * 0.55, y0 + dy * 0.35 + 0.04, z0 + dz * 0.55];
      const p2 = [railX + 1.48 + dx, y0 + dy - droop, z0 + dz];
      curve(northScene, M.rust, [p0, p1, p2], 0.013, 8, 5);
    }
    // 2 粒极小号多面体残渣挂在弯折钢筋上 + 桥面散落多面体碎混凝土渣（绝无正方体！）
    rubbleChunk(railX + 1.94, 5.14, -12.98, 0.14, 0.11, 0.12, 3.1, M.broken);
    rubbleChunk(railX + 1.96, 5.20, -14.92, 0.13, 0.10, 0.12, 7.4, M.broken);
    for (const [rx, ry, rz, sc, sd] of [
      [railX + 1.16, 5.37, -13.08, 0.18, 1.3], [railX + 1.28, 5.36, -13.72, 0.22, 2.7],
      [railX + 1.12, 5.36, -14.48, 0.17, 4.9], [railX + 1.36, 5.36, -14.12, 0.20, 6.2],
      [railX + 1.24, 5.36, -14.88, 0.15, 8.5],
    ]) {
      rubbleChunk(rx, ry, rz, sc * 1.25, sc * 0.58, sc * 1.05, sd, sd > 4 ? WP.stone : M.broken);
    }
    // 桥面脱轨轮缘刮擦黑痕
    for (const [sx, sz, ang] of [[railX + 0.72, -13.45, -0.42], [railX + 1.02, -14.12, -0.55]]) {
      const sk = box(northScene, M.tar, sx, 5.365, sz, 0.20, 0.010, 1.30);
      sk.rotation.y = ang;
    }
  })();
  for (const wz of [-8.85, -14.15]) {
    box(northScene, M.yellow, railX - 1.58, 4.56, wz, 0.14, 0.14, 0.36, true);
    lampGlowMeshes.push(ellipsoid(northDynamic, WB.warnAmber, railX - 1.66, 4.56, wz, 0.05, 0.06, 0.06, smoothStone));
  }
  // 统一所有北延段接触网门架高度至 10.75m（与主高架双横梁门架完全一致！）
  for (const cz of [-10.2, -15.4]) {
    for (const ox of [-1.48, 1.48]) {
      cylinder(northScene, M.rust,  [railX + ox, 5.52, cz], [railX + ox, 10.75, cz], 0.072, 8);
      cylinder(northScene, M.steel, [railX + ox, 9.15, cz], [railX + ox * 0.58, 9.95, cz], 0.032, 6);
    }
    box(northScene, M.steel, railX, 10.32, cz, 3.32, 0.11, 0.12, true);
    box(northScene, M.steel, railX,  9.92, cz, 3.22, 0.09, 0.10, true);
    for (let i = -2; i <= 2; i++) cylinder(northScene, M.rust, [railX + i * 0.62, 9.92, cz], [railX + i * 0.62, 10.32, cz], 0.022, 5);
    for (const ox of [-0.45, 0, 0.45]) cylinder(northScene, M.cream, [railX + ox, 9.52, cz], [railX + ox, 9.90, cz], 0.048, 8);
    cylinder(northScene, M.rust, [railX, 9.15, cz], [railX, 9.54, cz], 0.022, 6);
    box(northScene, M.steel, railX, 9.15, cz, 0.42, 0.035, 0.035);
  }
  // 贯穿北段高架与跨河钢桁架桥的双层接触网缆线（上承力索 9.75 + 下接触线 9.15 + 等距吊弦）
  for (const [za, zb] of [[-7.25, -10.2], [-10.2, -15.4], [-15.4, -24.30]]) {
    const zm = (za + zb) * 0.5;
    curve(northScene, M.dark,  [[railX, 9.75, za], [railX, 9.58, zm], [railX, 9.75, zb]], 0.014, 16, 5);
    curve(northScene, M.steel, [[railX, 9.15, za], [railX, 9.13, zm], [railX, 9.15, zb]], 0.016, 16, 5);
    const steps = Math.max(2, Math.floor(Math.abs(zb - za) / 1.20));
    for (let k = 1; k < steps; k++) {
      const f = k / steps, pz = mix(za, zb, f), sag = 4 * f * (1 - f);
      cylinder(northScene, M.dark, [railX, 9.14, pz], [railX, 9.75 - sag * 0.17, pz], 0.008, 4);
    }
  }

  box(northScene, M.concrete,   railX,  0.42, -15.95, 3.55, 8.20, 1.15, true);
  box(northScene, M.slab,       railX,  4.66, -15.95, 3.75, 0.34, 1.32, true);
  box(northScene, WP.stoneMoss, railX, -2.06, -15.95, 3.60, 0.42, 1.20);
  curve(northScene, WP.vine, [[railX - 1.78, 4.50, -15.65], [railX - 1.82, 2.30, -15.55], [railX - 1.80, 0.35, -15.72]], 0.045, 12, 5);

  box(northScene, M.concrete,   railX,  0.50, -25.55, 3.20, 8.30, 1.20, true);
  box(northScene, M.slab,       railX,  4.66, -25.55, 3.65, 0.36, 1.42, true);
  box(northScene, WP.stoneMoss, railX, -2.06, -25.55, 3.26, 0.45, 1.26);
  box(northScene, WP.stone,     railX, -3.22, -25.55, 4.10, 0.90, 1.95, true);

  const trussZ0 = -15.60, trussZ1 = -25.55, trussYBot = 5.18, trussYTop = 9.95;
  box(northScene, WB.truss, railX, 4.98, (trussZ0 + trussZ1) * 0.5, 3.36, 0.42, 9.95, true);
  const zBotNodes = [-15.60, -17.26, -18.92, -20.58, -22.24, -23.90, -25.55];
  const zTopNodes = [-16.85, -18.30, -19.85, -21.30, -22.85, -24.30];
  for (const sx of [railX - 1.66, railX + 1.66]) {
    cylinder(northScene, WB.truss, [sx, trussYBot, trussZ0], [sx, trussYBot, trussZ1], 0.115, 6);
    cylinder(northScene, WB.truss, [sx, trussYTop, zTopNodes[0]], [sx, trussYTop, zTopNodes[5]], 0.115, 6);
    cylinder(northScene, WB.truss, [sx, trussYBot, trussZ0], [sx, trussYTop, zTopNodes[0]], 0.125, 6);
    cylinder(northScene, WB.truss, [sx, trussYBot, trussZ1], [sx, trussYTop, zTopNodes[5]], 0.125, 6);
    for (let k = 1; k <= 5; k++) {
      cylinder(northScene, WB.truss, [sx, trussYBot, zBotNodes[k]], [sx, trussYTop, zTopNodes[k - 1]], 0.082, 6);
      cylinder(northScene, WB.truss, [sx, trussYBot, zBotNodes[k]], [sx, trussYTop, zTopNodes[k]], 0.082, 6);
      cylinder(northScene, WB.truss, [sx, trussYBot, zBotNodes[k]], [sx, trussYTop, zBotNodes[k]], 0.068, 6);
    }
  }
  for (let k = 0; k < zTopNodes.length; k++) {
    const tz = zTopNodes[k];
    cylinder(northScene, WB.truss, [railX - 1.66, trussYTop, tz], [railX + 1.66, trussYTop, tz], 0.088, 6);
    if (k < zTopNodes.length - 1) {
      const za = zTopNodes[k], zb = zTopNodes[k + 1];
      cylinder(northScene, WB.truss, [railX - 1.66, trussYTop, za], [railX + 1.66, trussYTop, zb], 0.055, 5);
      cylinder(northScene, WB.truss, [railX + 1.66, trussYTop, za], [railX - 1.66, trussYTop, zb], 0.055, 5);
    }
  }
  box(northScene, M.dust, railX, 5.32, -16.425, 2.45, 0.08, 18.35);
  for (let tz = -7.50; tz >= -25.45; tz -= 0.48) box(northScene, M.rootDark, railX, 5.36, tz, 1.74, 0.07, 0.16);
  for (const ox of [-0.58, 0.58]) box(northScene, M.rust, railX + ox, 5.42, -16.425, 0.08, 0.11, 18.35, true);

  // [优化倾角并精准架在北侧断墩顶面上] 第1屈曲段 -15° 缓降 -> 第2段 -40.4° 稳稳搭靠在 z=-33.85 断墩顶面！
  const buckle1 = group(northScene, railX, 4.98, -25.55, '钢桥缓折屈曲段1');
  buckle1.rotation.set(-0.26, -0.02, 0.04);
  box(buckle1, WB.truss, 0, 0, -1.60, 3.34, 0.38, 3.20, true);
  box(buckle1, M.dust,   0, 0.21, -1.60, 2.38, 0.06, 3.10);
  for (let bz = -0.35; bz >= -3.00; bz -= 0.50) box(buckle1, WP.woodDark, 0, 0.26, bz, 1.72, 0.07, 0.16);
  for (const ox of [-0.58, 0.58]) box(buckle1, WB.trussRust, ox, 0.32, -1.60, 0.08, 0.10, 3.25, true);
  for (const sx of [-1.64, 1.64]) {
    cylinder(buckle1, WB.truss, [sx, 0.20, 0], [sx, 0.20, -3.20], 0.105, 6);
    cylinder(buckle1, WB.truss, [sx, 0.20, 0], [sx, 4.58, -1.25], 0.11, 6);
    cylinder(buckle1, WB.truss, [sx, 4.58, -1.25], [sx * 0.96, 4.18, -3.15], 0.10, 6);
    cylinder(buckle1, WB.truss, [sx, 0.20, -1.65], [sx, 4.58, -1.25], 0.08, 6);
    cylinder(buckle1, WB.truss, [sx, 0.20, -1.65], [sx * 0.96, 4.18, -3.15], 0.08, 6);
    cylinder(buckle1, WB.truss, [sx, 0.20, -3.15], [sx * 0.96, 4.18, -3.15], 0.07, 6);
    box(buckle1, WB.trussRust, sx * 0.96, 4.18, -3.15, 0.16, 0.34, 0.36, true);
  }
  cylinder(buckle1, WB.truss, [-1.64, 4.58, -1.25], [1.64, 4.58, -1.25], 0.085, 6);
  cylinder(buckle1, WB.truss, [-1.57, 4.18, -3.15], [1.57, 4.18, -3.15], 0.08, 6);
  // 仅在北岸钢桁架桥断折处拉断垂落的双层接触网断线
  // 【图 6 纠偏】钢桁架断口顶梁补齐末级绝缘子挂件 + 两根断缆顺重力大弧度自然垂落至屈曲枕木与河面（绝不半空截断交叉！）
  cylinder(northScene, M.cream, [railX, 9.52, -24.30], [railX, 9.92, -24.30], 0.052, 8);
  cylinder(northScene, M.rust,  [railX, 9.15, -24.30], [railX, 9.54, -24.30], 0.022, 6);
  box(northScene, M.steel, railX, 9.15, -24.30, 0.42, 0.035, 0.035);
  // [v64 图1 写实重构] 两条断缆从绝缘子引出后贴近桁架顶弦自然下垂收束，彻底告别夸张外挑的“双触须”抽象造型！
  curve(northScene, M.dark, [
    [railX, 9.78, -24.30],
    [railX - 0.62, 9.64, -24.36],
    [railX - 1.24, 9.34, -24.50],
    [railX - 1.68, 8.55, -24.68],
    [railX - 1.76, 6.85, -24.84],
    [railX - 1.71, 5.35, -24.92]
  ], 0.014, 22, 5);
  curve(northScene, M.steel, [
    [railX, 9.15, -24.30],
    [railX + 0.58, 9.02, -24.38],
    [railX + 1.20, 8.72, -24.52],
    [railX + 1.66, 7.90, -24.72],
    [railX + 1.74, 6.10, -24.90],
    [railX + 1.68, 4.55, -24.98]
  ], 0.015, 22, 5);

  // [第 2 塌落段] 起点 (railX-0.08, 4.16, -28.64)，以 -0.705 rad (-40.4°) 缓角斜下，桥底正好稳稳架在北断墩顶面 (y=-0.50, z=-33.85) 上，零穿模！
  const buckle2 = group(northScene, railX - 0.08, 4.16, -28.64, '钢桥搭墩塌落段2');
  buckle2.rotation.set(-0.705, -0.03, 0.07);
  box(buckle2, WB.truss, 0, 0, -3.55, 3.26, 0.36, 7.10, true);
  box(buckle2, M.dust,   0, 0.20, -3.40, 2.30, 0.06, 6.50);
  for (let bz = -0.40; bz >= -6.70; bz -= 0.56) {
    const sl = box(buckle2, WP.woodDark, (bz % 1) * 0.06, 0.24, bz, 1.70, 0.07, 0.16);
    sl.rotation.y = Math.sin(bz * 3) * 0.08;
  }
  for (const ox of [-0.58, 0.58]) {
    box(buckle2, WB.trussRust, ox, 0.31, -3.35, 0.08, 0.10, 6.70, true);
    curve(buckle2, WB.trussRust, [[ox, 0.31, -6.65], [ox + 0.08, 0.20, -7.20], [ox - 0.06, -0.18, -7.55]], 0.045, 8, 5);
  }
  for (const sx of [-1.60, 1.60]) {
    cylinder(buckle2, WB.truss, [sx, 0.20, 0], [sx, 0.20, -7.05], 0.10, 6);
    cylinder(buckle2, WB.truss, [sx * 0.96, 3.20, -0.20], [sx * 0.88, 2.75, -5.05], 0.095, 6);
    cylinder(buckle2, WB.truss, [sx * 0.88, 2.75, -5.05], [sx * 0.78, 1.55, -6.75], 0.085, 6);
    for (let k = 0; k < 4; k++) {
      const zb0 = -k * 1.68, zb1 = -(k + 1) * 1.68, zt = -0.82 - k * 1.44;
      const topH = k === 3 ? 1.95 : 3.00 - k * 0.14;
      cylinder(buckle2, WB.truss, [sx, 0.20, zb0], [sx * 0.90, topH, zt], 0.078, 6);
      cylinder(buckle2, WB.truss, [sx, 0.20, zb1], [sx * 0.90, topH, zt], 0.075, 6);
    }
    box(buckle2, WB.trussRust, sx * 0.88, 2.75, -5.05, 0.16, 0.30, 0.34, true);
  }
  for (const [zt, th] of [[-0.82, 3.08], [-2.26, 2.92], [-3.70, 2.78]]) cylinder(buckle2, WB.truss, [-1.46, th, zt], [1.46, th, zt], 0.08, 6);

  // [掉落河道中的撕裂钢桁架残骸架构]
  const riverTruss = group(northScene, 13.55, bedY + 0.35, -29.85, '坠河撕裂钢桁架架构');
  riverTruss.rotation.set(0.22, 0.58, -1.12);
  cylinder(riverTruss, WB.truss, [-2.4, 0, -0.15], [2.5, 0, -0.15], 0.105, 6);
  cylinder(riverTruss, WB.truss, [-2.1, 2.65, 0.10], [2.2, 2.35, -0.20], 0.10, 6);
  for (let k = 0; k < 3; k++) {
    const bx = -2.1 + k * 1.45;
    cylinder(riverTruss, WB.truss, [bx, 0, -0.15], [bx + 0.72, 2.50, 0], 0.075, 6);
    cylinder(riverTruss, WB.truss, [bx + 1.45, 0, -0.15], [bx + 0.72, 2.50, 0], 0.075, 6);
  }
  box(riverTruss, WB.trussRust, -0.65, 0.12, -0.15, 0.52, 0.42, 0.08, true);
  box(riverTruss, WB.trussRust,  0.85, 2.42, -0.05, 0.48, 0.38, 0.08, true);
  riverTruss.updateMatrixWorld(true);
  {
    // [v69] 收紧坠河斜桁架碰撞体，仅包裹真实底部钢梁骨架，避免生成 3m 高立方空气墙
    const tb = new T.Box3().setFromObject(riverTruss);
    const tcx = (tb.min.x + tb.max.x) * 0.5, tcz = (tb.min.z + tb.max.z) * 0.5;
    const thx = (tb.max.x - tb.min.x) * 0.36, thz = (tb.max.z - tb.min.z) * 0.32;
    const ty1 = Math.min(tb.max.y, tb.min.y + 1.18);
    _pushObsBox(tcx, tcz, thx, thz, tb.min.y, ty1, 'fallen_truss', false);
    if (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.staticBoxes)) {
      Physics3D.staticBoxes.push({ x0: tcx - thx, x1: tcx + thx, y0: tb.min.y, y1: ty1, z0: tcz - thz, z1: tcz + thz });
    }
  }
  for (const [rx, rz, sx, sy, sz, sd, mat, rot, yOff] of [
    [14.55, -29.10, 1.15, 0.65, 0.95, 19, M.concrete, 0.4, 0.35],
    [12.60, -30.75, 0.95, 0.52, 0.85, 23, WP.rockDark, 1.2, 0.28],
  ]) {
    const cy = riverBedY(rx, rz) + yOff;
    sculptedRock(northScene, rx, cy, rz, sx, sy, sz, sd, mat, rot);
    __walkRocks.push({ cx: rx, cz: rz, rx: sx * 0.50, rz: sz * 0.50, baseY: cy - sy * 0.35, topY: cy + sy * 0.50 });
  }

  // [图2重做：高度碎裂破损的北岸断裂承重柱] 锯齿崩裂顶面 + 缺角剥落 + 裸露粗骨料内芯 + 扭曲锈蚀钢筋笼 + 散落碎块！
  box(northScene, WP.stone, railX, -3.22, -33.85, 3.90, 0.85, 1.68, true);
  const pierShape = new T.Shape();
  pierShape.moveTo(-1.62, -3.22);
  pierShape.lineTo( 1.62, -3.22);
  pierShape.lineTo( 1.62, -1.42);
  pierShape.lineTo( 1.28, -1.18);
  pierShape.lineTo( 1.05, -0.78);
  pierShape.lineTo( 0.62, -0.56);
  pierShape.lineTo( 0.15, -0.72);
  pierShape.lineTo(-0.32, -0.50);
  pierShape.lineTo(-0.88, -0.54);
  pierShape.lineTo(-1.26, -0.92);
  pierShape.lineTo(-1.62, -1.24);
  pierShape.closePath();
  const pierGeo = new T.ExtrudeGeometry(pierShape, { depth: 1.14, bevelEnabled: false });
  const pierMesh = mesh(pierGeo, M.concrete, northScene, true, true);
  pierMesh.position.set(railX, 0, -34.42);
  outline(pierMesh, lineInk, 24);
  sculptedRock(northScene, railX - 1.25, -1.05, -33.42, 0.82, 0.52, 0.65, 61, M.broken, 0.3);
  sculptedRock(northScene, railX + 1.22, -1.18, -33.48, 0.88, 0.58, 0.68, 63, WP.rockDark, -0.4);
  sculptedRock(northScene, railX + 0.15, -0.76, -33.82, 0.95, 0.36, 0.82, 67, M.broken, 0.15);
  box(northScene, WP.stoneMoss, railX, -2.10, -33.85, 3.28, 0.42, 1.20);
  for (const pts of [
    [[railX - 1.15, -0.92, -33.27], [railX - 0.85, -1.65, -33.27], [railX - 1.02, -2.35, -33.27]],
    [[railX + 0.62, -0.58, -33.27], [railX + 0.82, -1.38, -33.27], [railX + 0.45, -2.05, -33.27]],
    [[railX - 0.15, -0.72, -34.43], [railX + 0.25, -1.55, -34.43], [railX + 0.05, -2.42, -34.43]],
  ]) line(northScene, pts, lineInk);
  for (const [rx, ry, rz, dx, dy, dz] of [
    [-1.42, -1.15, -33.55, -0.22, 0.52,  0.18], [-1.18, -0.88, -34.10, -0.15, 0.48, -0.20],
    [-0.95, -0.62, -33.48, -0.18, 0.35,  0.22], [ 0.92, -0.76, -33.50,  0.24, 0.45,  0.16],
    [ 1.25, -1.12, -33.62,  0.28, 0.56,  0.12], [ 1.44, -1.32, -34.12,  0.25, 0.42, -0.18],
    [ 1.10, -0.92, -34.22,  0.16, 0.50, -0.22], [-1.35, -1.05, -34.18, -0.26, 0.38, -0.15],
  ]) {
    cylinder(northScene, WP.rustMetal, [railX + rx, ry, rz], [railX + rx + dx, ry + dy, rz + dz], 0.022, 5);
  }
  for (const [rx, cy, rz, sx, sy, sz, sd, mat, rot] of [
    [railX - 1.98, -3.15, -33.42, 0.92, 0.54, 0.78, 41, M.broken, 0.5],
    [railX + 1.82, -3.18, -33.25, 0.86, 0.48, 0.72, 43, M.concrete, 1.1],
    [railX + 0.85, -3.22, -32.85, 0.72, 0.40, 0.65, 47, WP.rockDark, -0.6],
  ]) {
    sculptedRock(northScene, rx, cy, rz, sx, sy, sz, sd, mat, rot);
    __walkRocks.push({ cx: rx, cz: rz, rx: sx * 0.50, rz: sz * 0.50, baseY: cy - sy * 0.35, topY: cy + sy * 0.50 });
  }

  // ---------- 4. D区：精修西北里山 ----------
  function nwBankY(x, z) {
    const baseEdgeY = typeof window.__westTerrainY === 'function' ? window.__westTerrainY(x, -7.25) : 0.055;
    const tNorth = clamp((-7.25 - z) / 27.5, 0, 1);
    const hillKeep = 1 - smoothstep(0.06, 0.58, tNorth);
    const riverCut = smoothstep(0.42, 0.68, tNorth);
    const undulate = Math.sin(x * 0.48 + z * 0.36) * 0.18 * (1 - riverCut) * smoothstep(0.0, 0.14, tNorth);
    const pathFlat = smoothstep(-9.6, -7.35, x);
    let y = mix(baseEdgeY, 0.06, pathFlat * smoothstep(0.0, 0.16, tNorth));
    y = y * hillKeep + undulate;
    const rBed = riverBedY(x, z);
    y = mix(y, rBed, riverCut);
    // [v49 图4精修] 紧贴亲水大阶梯西翼墙(x=-5.88)处严格匹配大阶梯真实下降坡度(0.04 -> -3.05 over z=-15.35..-19.40)，
    // 向西平滑过渡至西北石阶平台(x=-10.30, z=-19.60)，彻底消除草坡纸片悬空透视与深凹陷！
    if (z < -15.15) {
      const exactStairY = clamp(0.04 + (z + 15.35) * 0.79, rBed, 0.06);
      const nearStairX = smoothstep(-9.60, -5.82, x);
      const zActive = smoothstep(-15.15, -15.55, z);
      y = mix(y, exactStairY, nearStairX * zActive);
      const deepRiverCut = smoothstep(-20.40, -24.20, z) * smoothstep(-10.20, -7.20, x);
      y = mix(y, rBed - (x > -7.30 ? 0.008 : 0.0), deepRiverCut);
    }
    // [v53 图4 右下方拐角重构] 西北角浅滩在距模型外边界 2m 内平滑退水潜入河底，彻底消除外角平顶土块悬崖与水体折角！
    const spitCore = smoothstep(-13.8, -16.2, x) * smoothstep(-28.4, -30.4, z);
    const edgeFade = smoothstep(-19.15, -16.75, x) * smoothstep(-34.45, -31.25, z);
    const spit = spitCore * edgeFade;
    y = mix(y, -2.28, spit * 0.78);
    return y;
  }
  window.__nwBankY = nwBankY;

  // [v46 低水位裸露河滩生态装饰] 为轮胎浅滩、铁桥冲击浅滩、北缘浅滩与西北浅滩补充芦苇丛、杂草与可踩踏小河石，退水后不再光秃
  (function decorateExposedShoals() {
    const reedLeafB = foliageBuffer();
    const reedPlumeB = foliageBuffer();
    const rGreen = [new T.Color(0x5b8242), new T.Color(0x70964a), new T.Color(0x889e50), new T.Color(0x648a46)];
    const rPlume = [new T.Color(0xe4dac0), new T.Color(0xd7cab0), new T.Color(0xeee6cf)];
    let sd = 131;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const bedAt = (x, z) => (x < -5.88 ? nwBankY(x, z) : riverBedY(x, z));

    // 4处低水位裸露河滩中心与半径
    const shoalSpecs = [
      { cx:  5.15, cz: -22.25, rx: 1.35, rz: 1.25, rocks: 4, reeds: 3, grasses: 8 }, // 轮胎浅滩
      { cx: 12.60, cz: -29.60, rx: 2.10, rz: 1.65, rocks: 6, reeds: 5, grasses: 11 }, // 铁桥西侧冲击浅滩
      { cx: -3.20, cz: -33.75, rx: 1.75, rz: 0.95, rocks: 4, reeds: 4, grasses: 8 }, // 北缘浅滩
      { cx: -10.75, cz: -26.85, rx: 1.55, rz: 1.55, rocks: 5, reeds: 4, grasses: 9 }, // 西北圆形浅滩
      { cx: -15.80, cz: -30.80, rx: 1.65, rz: 1.35, rocks: 4, reeds: 3, grasses: 7 }, // 西北角沙嘴
    ];
    for (const sp of shoalSpecs) {
      // 可踩踏小河石与鹅卵石（接入 __walkRocks 高度场，鸭子/白鹭/角色可自然踩踏不穿模）
      for (let i = 0; i < sp.rocks; i++) {
        const a = (i / sp.rocks) * TAU + rnd() * 0.9;
        const rr = 0.28 + rnd() * 0.58;
        const rx = sp.cx + Math.cos(a) * sp.rx * rr;
        const rz = sp.cz + Math.sin(a) * sp.rz * rr;
        const ry = bedAt(rx, rz);
        const sx = 0.24 + rnd() * 0.28, sy = 0.14 + rnd() * 0.16, sz = 0.22 + rnd() * 0.24;
        const mat = i % 3 === 0 ? WP.stoneMoss : (i % 2 === 0 ? WP.rockDark : WP.stone);
        sculptedRock(northScene, rx, ry + sy * 0.14, rz, sx, sy, sz, Math.floor(rnd() * 97) + 11, mat, rnd() * TAU);
        __walkRocks.push({ cx: rx, cz: rz, rx: sx * 0.48, rz: sz * 0.48, baseY: ry - 0.04, topY: ry + sy * 0.72 });
      }
      // 浅滩芦苇丛（随地形锚固）
      for (let c = 0; c < sp.reeds; c++) {
        const a = (c / sp.reeds) * TAU + 0.5 + rnd() * 0.6;
        const rr = 0.18 + rnd() * 0.48;
        const cx = sp.cx + Math.cos(a) * sp.rx * rr;
        const cz = sp.cz + Math.sin(a) * sp.rz * rr;
        const stalks = 4 + Math.floor(rnd() * 4);
        for (let k = 0; k < stalks; k++) {
          const sa = rnd() * TAU, sdist = rnd() * 0.34;
          const sx = cx + Math.cos(sa) * sdist, sz = cz + Math.sin(sa) * sdist;
          const sy = bedAt(sx, sz);
          const h = 0.72 + rnd() * 0.62;
          const bendA = 0.35 + (rnd() - 0.5) * 1.1;
          const bend = 0.16 + rnd() * 0.22;
          const p0 = [sx, sy - 0.06, sz];
          const p1 = [sx + Math.cos(bendA) * bend * 0.35, sy + h * 0.55, sz + Math.sin(bendA) * bend * 0.35];
          const p2 = [sx + Math.cos(bendA) * bend, sy + h, sz + Math.sin(bendA) * bend];
          curve(northScene, WP.stoneMoss, [p0, p1, p2], 0.011, 5, 4);
          const lDir = bendA + (rnd() - 0.5) * 1.4;
          const bx = sx + Math.cos(bendA) * bend * 0.22, by = sy + h * 0.38, bz = sz + Math.sin(bendA) * bend * 0.22;
          leaf(reedLeafB, V(bx, by, bz), V(bx + Math.cos(lDir) * 0.26, by + 0.14, bz + Math.sin(lDir) * 0.26), 0.048, rGreen[k % rGreen.length], UP, 'point');
          if (k % 2 === 0) {
            leaf(reedPlumeB, V(p2[0], p2[1], p2[2]), V(p2[0] + Math.cos(bendA) * 0.10, p2[1] + 0.18, p2[2] + Math.sin(bendA) * 0.10), 0.056, rPlume[k % rPlume.length], UP, 'point');
          }
        }
      }
      // 低矮水草与杂草簇
      for (let g = 0; g < sp.grasses; g++) {
        const a = rnd() * TAU, rr = rnd() * 0.72;
        const gx = sp.cx + Math.cos(a) * sp.rx * rr;
        const gz = sp.cz + Math.sin(a) * sp.rz * rr;
        const gy = bedAt(gx, gz);
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * TAU + rnd() * 0.6;
          const bh = 0.18 + rnd() * 0.20, br = 0.14 + rnd() * 0.14;
          leaf(reedLeafB, V(gx, gy - 0.02, gz), V(gx + Math.cos(ba) * br, gy + bh, gz + Math.sin(ba) * br), 0.045, rGreen[(g + b) % rGreen.length], UP, 'point');
        }
      }
    }
    const shoalLeafMat = new T.MeshToonMaterial({ vertexColors: true, side: T.DoubleSide, gradientMap: toonRamp });
    flushLeaves(reedLeafB, shoalLeafMat, northScene);
    flushLeaves(reedPlumeB, shoalLeafMat, northScene, false);
  })();

  (function buildNWMountainFinished() {
    // [v59 零缝隙水密焊接] nx=54, x1=-5.75 使 dx 严格等于 0.25m（与 westTopGeo nx=48, x:-19.25..-7.25 逐点重合），z1 精准收口在 -7.25！
    const nx = 54, nz = 72;
    const x0 = -19.25, x1 = -5.75, z0 = zNorth, z1 = -7.25;
    const cSunGrass = new T.Color(0x90b660), cShadeMoss = new T.Color(0x557b45);
    const cCloverTint = new T.Color(0x739c4d), cSoilSpot = new T.Color(0x7f7157);
    const cGoldLeaf = new T.Color(0xc8a349), cEarthApron = new T.Color(0x8c7b61);
    const cBankGravel = new T.Color(0x857d6a), cRiverSilt = new T.Color(0x586660);
    const tmpC = new T.Color();

    const pos = [], col = [], idx = [];
    for (let iz = 0; iz <= nz; iz++) {
      const z = z0 + (z1 - z0) * (iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const x = x0 + (x1 - x0) * (ix / nx);
        const y = (iz === nz && ix <= 48 && typeof window.__westTerrainY === 'function') ? window.__westTerrainY(x, -7.25) : nwBankY(x, z);
        pos.push(x, y, z);

        const nPatch = 0.5 + 0.5 * Math.sin(x * 0.65 + z * 0.45) * Math.cos(x * 0.35 - z * 0.55);
        const nFine  = 0.5 + 0.5 * Math.sin(x * 2.15 - z * 1.85) * Math.cos(x * 1.45 + z * 2.35);
        tmpC.copy(cSunGrass).lerp(cShadeMoss, nPatch * 0.50 + smoothstep(6.0, -5.0, z) * 0.22);
        tmpC.lerp(cCloverTint, smoothstep(0.45, 0.85, nFine) * 0.34);
        // 坡面自然微土斑与石阶旁湿润土色
        const soilN = 0.5 + 0.5 * Math.sin(x * 1.35 + z * 1.65) * Math.sin(x * 2.4 - z * 1.2);
        if (soilN > 0.72) tmpC.lerp(cSoilSpot, (soilN - 0.72) * 1.35);
        const dGinkgo = Math.hypot((x + 17.45) / 2.6, (z + 4.65) / 2.6);
        tmpC.lerp(cGoldLeaf, (1 - smoothstep(0.35, 1.15, dGinkgo)) * 0.72);
        const edgeWobble = Math.sin(z * 1.1) * 0.32 + Math.cos(z * 2.3) * 0.15;
        const apronK = smoothstep(-9.05 + edgeWobble, -7.85 + edgeWobble, x) * smoothstep(-16.0, -9.0, z);
        if (apronK > 0) tmpC.lerp(cEarthApron, apronK * 0.94);
        if (y < -1.45) tmpC.lerp(cBankGravel, smoothstep(-1.45, -2.05, y) * 0.92);
        if (y < -2.02) tmpC.lerp(cRiverSilt,  smoothstep(-2.02, -2.95, y) * 0.96);
        col.push(tmpC.r, tmpC.g, tmpC.b);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // [v59 零缝隙水密焊接] z=-7.25 边界行逐点共享精确位置、顶点色与跨边界中心差分法线，彻底抹平山坡接缝黑线！
    if (typeof window.__westTerrainY === 'function') {
      const eps = 0.22;
      const nAttr = geo.attributes.normal;
      const cAttr = geo.attributes.color;
      const pAttr = geo.attributes.position;
      const rowOff = nz * (nx + 1);
      const calcSeamN = (sx) => {
        const yL = window.__westTerrainY(sx - eps, -7.25);
        const yR = window.__westTerrainY(sx + eps, -7.25);
        const yN = nwBankY(sx, -7.25 - eps);
        const yS = window.__westTerrainY(sx, -7.25 + eps);
        return V(yL - yR, 2 * eps, yN - yS).normalize();
      };
      const wGeo = window.__westTopGeo;
      const wNX = window.__westTopNX || 48;
      if (wGeo && wGeo.attributes && wGeo.attributes.normal && wGeo.attributes.color && wGeo.attributes.position) {
        const wnAttr = wGeo.attributes.normal;
        const wcAttr = wGeo.attributes.color;
        const wpAttr = wGeo.attributes.position;
        for (let ix = 0; ix <= wNX; ix++) {
          const sx = wpAttr.getX(ix);
          const sy = wpAttr.getY(ix);
          const sz = wpAttr.getZ(ix);
          pAttr.setXYZ(rowOff + ix, sx, sy, sz);
          cAttr.setXYZ(rowOff + ix, wcAttr.getX(ix), wcAttr.getY(ix), wcAttr.getZ(ix));
          const sn = calcSeamN(sx);
          nAttr.setXYZ(rowOff + ix, sn.x, sn.y, sn.z);
          wnAttr.setXYZ(ix, sn.x, sn.y, sn.z);
        }
        pAttr.needsUpdate = true;
        cAttr.needsUpdate = true;
        nAttr.needsUpdate = true;
        wnAttr.needsUpdate = true;
      }
    }
    mesh(geo, WP.terrain, northScene, true, true);

    const cTopSoil = new T.Color(0x6b5c46), cClay = new T.Color(0x88674c), cBedrock = new T.Color(0x55524d);
    const wPos = [], wCol = [];
    function pushStrataV(x, y, z, topY) {
      wPos.push(x, y, z);
      const d = topY - y;
      const c = new T.Color().copy(cTopSoil);
      if (d > 0.35) c.lerp(cClay, smoothstep(0.35, 1.45, d));
      if (d > 2.00) c.lerp(cBedrock, smoothstep(2.00, 3.60, d));
      wCol.push(c.r, c.g, c.b);
    }
    function addStrataWall(pts) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], bot = -4.40;
        const midA = Math.max(bot + 0.2, ay - 1.3), midB = Math.max(bot + 0.2, by - 1.3);
        pushStrataV(ax, ay, az, ay); pushStrataV(ax, midA, az, ay); pushStrataV(bx, by, bz, by);
        pushStrataV(bx, by, bz, by); pushStrataV(ax, midA, az, ay); pushStrataV(bx, midB, bz, by);
        pushStrataV(ax, midA, az, ay); pushStrataV(ax, bot, az, ay); pushStrataV(bx, midB, bz, by);
        pushStrataV(bx, midB, bz, by); pushStrataV(ax, bot, az, ay); pushStrataV(bx, bot, bz, by);
      }
    }
    const westPts = [], northPts = [], eastPts = [];
    for (let iz = 0; iz <= nz; iz++) {
      const z = z0 + (z1 - z0) * (iz / nz);
      westPts.push([x0, nwBankY(x0, z), z]);
      if (z <= -15.10) eastPts.push([x1, nwBankY(x1, z), z]);
    }
    for (let ix = 0; ix <= nx; ix++) { const x = x0 + (x1 - x0) * (ix / nx); northPts.push([x, nwBankY(x, z0), z0]); }
    addStrataWall(westPts);
    addStrataWall([...northPts].reverse());
    if (eastPts.length > 1) addStrataWall([...eastPts].reverse());
    const wGeo = new T.BufferGeometry();
    wGeo.setAttribute('position', new T.Float32BufferAttribute(wPos, 3));
    wGeo.setAttribute('color', new T.Float32BufferAttribute(wCol, 3));
    wGeo.computeVertexNormals();
    const wm = mesh(wGeo, WP.strata.clone(), northScene, true, true);
    wm.material.side = T.DoubleSide;
    outline(wm, lineInk, 30);
  })();

  function nwBankNormal(x, z, blend = 0.76) {
    const eps = 0.24;
    const hx = (nwBankY(x + eps, z) - nwBankY(x - eps, z)) / (2 * eps);
    const hz = (nwBankY(x, z + eps) - nwBankY(x, z - eps)) / (2 * eps);
    const n = new T.Vector3(-hx, 1, -hz).normalize();
    return new T.Vector3(0, 1, 0).lerp(n, blend).normalize();
  }

  // v50: 贴合斜坡高度场与法线的破败日式干砌石垣（底部深埋土坡无悬空 + 局部坍塌缺口与滚落碎石）
  function buildNWStoneRetainingWall(xStart, xEnd, zBase, zCurveAmp, courses, breachMin, breachMax) {
    // 暗色石垣内部夯土背衬，彻底消除石缝透光与底部悬空感
    for (let k = 0; k < 14; k++) {
      const u = (k + 0.5) / 14;
      if (u > breachMin + 0.03 && u < breachMax - 0.03) continue;
      const xm = mix(xStart + 0.25, xEnd - 0.25, u);
      const zm = zBase + Math.sin(u * Math.PI) * zCurveAmp + 0.30;
      const gy = nwBankY(xm, zm);
      const bk = box(northScene, WP.rockDark, xm, gy - 0.14, zm, (xEnd - xStart) / 13.2, 0.40, 0.28, false);
      bk.rotation.set(-0.22, Math.cos(u * Math.PI) * 0.20, 0);
    }
    for (let r = 0; r < courses; r++) {
      let xCur = xStart + (r % 2) * 0.24, idx = 0;
      while (xCur < xEnd - 0.20) {
        const sLen = 0.46 + ((r * 7 + idx * 13) % 5) * 0.085;
        const xm = Math.min(xCur + sLen * 0.5, xEnd - 0.14);
        const t = (xm - xStart) / (xEnd - xStart);
        // 坍塌缺口：上层石块崩落缺失，形成真实的破败断口
        const inBreach = (t >= breachMin && t <= breachMax);
        if (inBreach && (r >= courses - 1 || (r >= courses - 2 && t > breachMin + 0.04 && t < breachMax - 0.04))) {
          xCur += sLen * 0.94; idx++; continue;
        }
        const zm = zBase + Math.sin(t * Math.PI) * zCurveAmp + r * 0.13;
        const groundY = nwBankY(xm, zm);
        const slopeDx = (nwBankY(xm + 0.28, zm) - nwBankY(xm - 0.28, zm)) / 0.56;
        // 底层深埋入土（-0.28），逐层收分向坡内微倾（batter angle）
        const sy = groundY - 0.26 + r * 0.245 + Math.sin(r * 3.1 + idx * 1.7) * 0.025;
        const mat = (r + idx) % 4 === 0 ? WP.stoneMoss : (r + idx) % 3 === 0 ? WP.rockDark : (r + idx) % 2 === 0 ? WP.stoneLight : WP.stone;
        const stW = Math.min(sLen, xEnd - xCur) * 0.95;
        const stH = 0.27 + ((r * 3 + idx * 5) % 3) * 0.035;
        const stD = 0.46 + ((r + idx) % 2) * 0.06;
        const st = sculptedRock(northScene, xm, sy, zm, stW * 1.12, stH * 1.15, stD * 1.08, 100 + r * 31 + idx * 17, mat, Math.cos(t * Math.PI) * 0.22, false);
        st.rotation.x += -0.24 + Math.sin(r + idx) * 0.05;
        st.rotation.z += clamp(Math.atan(slopeDx), -0.35, 0.35) + Math.sin(r * 2 + idx) * 0.04;
        if (r === courses - 1 && (idx % 3 === 0)) {
          moss(xm + 0.05, sy + stH * 0.44, zm - 0.04, 0.20, northScene);
        }
        xCur += sLen * 0.92; idx++;
      }
    }
    // 坍塌断口下方散落滚落的石墙碎石块（严格贴合斜坡法线与高度）
    const bxCenter = mix(xStart, xEnd, (breachMin + breachMax) * 0.5);
    const bzCenter = zBase + Math.sin(((breachMin + breachMax) * 0.5) * Math.PI) * zCurveAmp;
    for (let k = 0; k < 5; k++) {
      const fx = bxCenter + (k - 2) * 0.36 + Math.sin(k * 4.1) * 0.14;
      const fz = bzCenter - 0.42 - (k % 3) * 0.38;
      const fy = nwBankY(fx, fz);
      const sc = 0.30 + (k % 3) * 0.09;
      const fMat = k % 2 === 0 ? WP.stoneMoss : WP.stone;
      sculptedRock(northScene, fx, fy + sc * 0.08, fz, sc * 1.35, sc * 0.72, sc * 1.05, 410 + k * 23, fMat, k * 1.2, false, nwBankNormal(fx, fz, 0.82));
    }
  }
  buildNWStoneRetainingWall(-18.30, -11.40, -13.20, -0.85, 3, 0.50, 0.68);
  buildNWStoneRetainingWall(-17.80, -11.80, -17.60, -0.65, 3, 0.26, 0.44);

  // v50: 破败古旧条石阶梯（多块拼接条石 + 沉降歪斜 + 缺角碎裂 + 缝隙青苔杂草）+ 局部损毁木栏杆
  const _nwRailPosts = [];
  const _nwStepCreviceGrass = [];
  for (let s = 0; s < 12; s++) {
    const t = s / 11;
    const sx = -8.25 - t * 1.65, sz = -13.10 - s * 0.52, sy = nwBankY(sx, sz);
    const stepYaw = 0.24 + Math.sin(s * 2.1) * 0.022;
    const cosY = Math.cos(stepYaw), sinY = Math.sin(stepYaw);
    // 底层暗色石阶基座（内收 0.12m 并下沉 0.06m，彻底杜绝与上方条石共面闪烁！）
    const riser = box(northScene, WP.rockDark, sx, sy - 0.21, sz, 1.32, 0.26, 0.40, false);
    riser.rotation.y = stepYaw;

    // 每级由 2~3 块风化手工条石拼成，带细微沉降歪斜与缺角破损
    const isBrokenRight = (s === 3 || s === 9);
    const isCrackedMid  = (s === 5 || s === 10);
    const isBrokenLeft  = (s === 7);
    const slabs = isCrackedMid
      ? [{ ox: -0.44, w: 0.62, dy: 0.005, rz: 0.032, rx: -0.02 }, { ox: 0.34, w: 0.72, dy: -0.022, rz: -0.048, rx: 0.025 }]
      : [
          { ox: -0.46, w: isBrokenLeft ? 0.44 : 0.60, dy: Math.sin(s * 1.7) * 0.014, rz: Math.sin(s * 2.3) * 0.024, rx: Math.cos(s * 1.5) * 0.018 },
          { ox:  0.14, w: 0.52, dy: Math.cos(s * 2.1) * 0.015, rz: Math.cos(s * 1.9) * 0.022, rx: -Math.sin(s * 1.3) * 0.015 },
          { ox:  0.56, w: isBrokenRight ? 0.26 : 0.42, dy: isBrokenRight ? -0.028 : Math.sin(s * 3.1) * 0.012, rz: isBrokenRight ? -0.06 : Math.sin(s * 1.1) * 0.02, rx: 0.016 }
        ];
    slabs.forEach((sl, bi) => {
      const sm = ((s + bi) % 4 === 0) ? WP.stoneMoss : ((s + bi) % 3 === 0 ? WP.rockDark : ((s + bi) % 2 === 0 ? WP.stoneLight : WP.stone));
      const wx = sx + sl.ox * cosY, wz = sz - sl.ox * sinY;
      const slab = rounded(northScene, sm, wx, sy - 0.01 + sl.dy + bi * 0.005, wz, sl.w * 0.96, 0.155, 0.47 + ((s + bi) % 2) * 0.025, 0.030);
      slab.rotation.set(sl.rx, stepYaw + Math.sin(s * 3 + bi) * 0.025, sl.rz);
      outline(slab, lineInk, 34);
    });

    // 破损缺角旁散落崩裂的条石碎块
    if (isBrokenRight || isBrokenLeft) {
      const side = isBrokenRight ? 1 : -1;
      const fx = sx + side * 0.82 * cosY, fz = sz - side * 0.82 * sinY - 0.16;
      const fy = nwBankY(fx, fz);
      sculptedRock(northScene, fx, fy + 0.05, fz, 0.34, 0.16, 0.28, 500 + s * 19, WP.stone, stepYaw + side * 0.5, false, nwBankNormal(fx, fz, 0.8));
    }
    // 阶梯接缝与边缘青苔与野草点缀
    if (s % 2 === 1 || isCrackedMid) {
      const edgeSide = (s % 4 === 1) ? -0.68 : 0.66;
      const mx = sx + edgeSide * cosY, mz = sz - edgeSide * sinY;
      moss(mx, sy + 0.075, mz, 0.17 + (s % 3) * 0.03, northScene);
      _nwStepCreviceGrass.push([mx, sy + 0.06, mz, 0.22]);
    }
    if (isCrackedMid) {
      _nwStepCreviceGrass.push([sx - 0.06, sy + 0.05, sz + 0.04, 0.24]);
    }

    if (s % 3 === 0 || s === 11) {
      const px = sx - 0.86, pz = sz, py = nwBankY(px, pz);
      _nwRailPosts.push([px, py, pz]);
    }
  }

  // 破败木栏杆：立柱歪斜、中段断裂残桩、断裂横杆斜挂与跌落草坡，同时精准写入实存段碰撞体
  const _postSpecs = [
    { h: 0.82, cap: true,  rx:  0.02, rz:  0.03 }, // p0 顶部立柱（轻微风化）
    { h: 0.82, cap: true,  rx: -0.02, rz:  0.04 }, // p1 完好带苔
    { h: 0.80, cap: false, rx: -0.09, rz:  0.16 }, // p2 明显歪斜且柱帽脱落
    { h: 0.42, cap: false, rx:  0.06, rz: -0.10 }, // p3 半截折断残桩
    { h: 0.82, cap: true,  rx: -0.04, rz: -0.07 }, // p4 底部微倾立柱
  ];
  const _postTops = [], _postMids = [];
  for (let i = 0; i < _nwRailPosts.length; i++) {
    const [px, py, pz] = _nwRailPosts[i];
    const sp = _postSpecs[i] || _postSpecs[0];
    // 石质基座深嵌入坡面
    const baseStone = rounded(northScene, WP.stoneMoss, px, py - 0.01, pz, 0.19, 0.18, 0.19, 0.03);
    outline(baseStone, lineInk, 34);
    if (i === 1 || i === 3) moss(px + 0.04, py + 0.08, pz + 0.03, 0.13, northScene);
    const postG = group(northScene, px, py + 0.04, pz);
    postG.rotation.set(sp.rx, 0.24, sp.rz);
    box(postG, WP.woodDark, 0, sp.h * 0.5, 0, 0.10, sp.h, 0.10, true);
    if (sp.cap) {
      box(postG, WP.woodAged, 0, sp.h + 0.025, 0, 0.135, 0.05, 0.135, true);
    } else {
      // 折断立柱顶部的参差木茬斜切面
      const spl = box(postG, WP.woodAged, 0.01, sp.h + 0.03, 0, 0.075, 0.08, 0.075, false);
      spl.rotation.set(0.35, 0.4, -0.45);
    }
    // 计算歪斜后立柱实际顶端与中段世界坐标
    const qP = new T.Quaternion().setFromEuler(new T.Euler(sp.rx, 0.24, sp.rz));
    const topV = new T.Vector3(0, sp.h - 0.06, 0).applyQuaternion(qP).add(new T.Vector3(px, py + 0.04, pz));
    const midV = new T.Vector3(0, Math.min(0.40, sp.h - 0.08), 0).applyQuaternion(qP).add(new T.Vector3(px, py + 0.04, pz));
    _postTops.push([topV.x, topV.y, topV.z]);
    _postMids.push([midV.x, midV.y, midV.z]);
    // 每根立柱（含残桩）均写入实体碰撞体
    if (typeof AssetRegistry !== 'undefined' && Array.isArray(AssetRegistry.solids)) {
      AssetRegistry.solids.push({ minX: px - 0.12, maxX: px + 0.12, minY: py - 0.10, maxY: py + sp.h + 0.10, minZ: pz - 0.12, maxZ: pz + 0.12, label: '西北石阶木栏杆' });
    }
    if (!Array.isArray(window.__northObstacles)) window.__northObstacles = [];
    window.__northObstacles.push({ minX: px - 0.12, maxX: px + 0.12, minZ: pz - 0.12, maxZ: pz + 0.12, minY: py - 0.10, maxY: py + sp.h + 0.10, label: '西北石阶木栏杆' });
  }

  function addRailColliders(a, b) {
    for (let k = 0; k <= 3; k++) {
      const u = k / 3;
      const cx = mix(a[0], b[0], u), cy = mix(a[1], b[1], u), cz = mix(a[2], b[2], u);
      if (typeof AssetRegistry !== 'undefined' && Array.isArray(AssetRegistry.solids)) {
        AssetRegistry.solids.push({ minX: cx - 0.10, maxX: cx + 0.10, minY: cy - 0.55, maxY: cy + 0.20, minZ: cz - 0.10, maxZ: cz + 0.10, label: '西北石阶木栏杆' });
      }
      if (!Array.isArray(window.__northObstacles)) window.__northObstacles = [];
      window.__northObstacles.push({ minX: cx - 0.10, maxX: cx + 0.10, minZ: cz - 0.10, maxZ: cz + 0.10, minY: cy - 0.55, maxY: cy + 0.20, label: '西北石阶木栏杆' });
    }
  }
  // Span 0 -> 1: 完整双层横杆
  cylinder(northScene, WP.woodAged, _postTops[0], _postTops[1], 0.036, 10);
  cylinder(northScene, WP.woodDark, _postMids[0], _postMids[1], 0.024, 8);
  addRailColliders(_postTops[0], _postTops[1]);

  // Span 1 -> 2: 上横杆跟随 p2 歪斜，下横杆腐朽断失（仅留两侧断茬）
  cylinder(northScene, WP.woodAged, _postTops[1], _postTops[2], 0.036, 10);
  cylinder(northScene, WP.woodDark, _postMids[1], [mix(_postMids[1][0], _postMids[2][0], 0.22), mix(_postMids[1][1], _postMids[2][1], 0.22) - 0.03, mix(_postMids[1][2], _postMids[2][2], 0.22)], 0.024, 8);
  cylinder(northScene, WP.woodDark, _postMids[2], [mix(_postMids[2][0], _postMids[1][0], 0.18), mix(_postMids[2][1], _postMids[1][1], 0.18) - 0.02, mix(_postMids[2][2], _postMids[1][2], 0.18)], 0.024, 8);
  addRailColliders(_postTops[1], _postTops[2]);

  // Span 2 -> 3: 上横杆从中折断，左半截斜垂至坡面，下横杆歪斜残存
  const hangEnd = [mix(_postTops[2][0], _postTops[3][0], 0.58) - 0.12, nwBankY(mix(_postTops[2][0], _postTops[3][0], 0.58) - 0.12, mix(_postTops[2][2], _postTops[3][2], 0.58)) + 0.06, mix(_postTops[2][2], _postTops[3][2], 0.58)];
  cylinder(northScene, WP.woodAged, _postTops[2], hangEnd, 0.035, 10);
  cylinder(northScene, WP.woodDark, _postMids[2], _postMids[3], 0.024, 8);
  addRailColliders(_postMids[2], _postMids[3]);

  // Span 3 -> 4: 上下横杆均已崩落，仅 p4 留有一小截断木；掉落的断栏杆横卧在西侧草坡上
  cylinder(northScene, WP.woodAged, _postTops[4], [mix(_postTops[4][0], _postTops[3][0], 0.22), _postTops[4][1] - 0.05, mix(_postTops[4][2], _postTops[3][2], 0.22)], 0.034, 10);
  const fallA = [_nwRailPosts[3][0] - 0.42, nwBankY(_nwRailPosts[3][0] - 0.42, _nwRailPosts[3][2] + 0.25) + 0.04, _nwRailPosts[3][2] + 0.25];
  const fallB = [_nwRailPosts[4][0] - 0.58, nwBankY(_nwRailPosts[4][0] - 0.58, _nwRailPosts[4][2] + 0.30) + 0.04, _nwRailPosts[4][2] + 0.30];
  cylinder(northScene, WP.woodAged, fallA, fallB, 0.034, 10);

  ellipsoid(northScene, WP.woodAged, _postTops[0][0], _postTops[0][1], _postTops[0][2], 0.038, 0.038, 0.038, smoothStone);

  // 破败风化观景石台（多块石板拼铺 + 东前角塌陷裂板 + 边缘风化护石与青苔）
  const platY = nwBankY(-10.30, -19.60);
  box(northScene, WP.rockDark, -10.30, (platY + bedY) * 0.5 - 0.02, -19.60, 2.74, Math.max(1.2, platY - bedY + 0.06), 2.22, false);
  // 侧面粗砌块石镶边
  for (let i = 0; i < 4; i++) {
    const bx = -11.35 + i * 0.70;
    const stF = rounded(northScene, i % 2 === 0 ? WP.stoneMoss : WP.stone, bx, platY - 0.16, -20.66, 0.66, 0.34, 0.24, 0.04);
    stF.rotation.z = Math.sin(i * 2.1) * 0.03; outline(stF, lineInk, 34);
  }
  for (let i = 0; i < 3; i++) {
    const bz = -18.75 - i * 0.68;
    const stE = rounded(northScene, i % 2 === 0 ? WP.stone : WP.stoneMoss, -8.92, platY - 0.16, bz, 0.24, 0.34, 0.64, 0.04);
    stE.rotation.x = Math.cos(i * 1.9) * 0.03; outline(stE, lineInk, 34);
  }
  // 6 块风化石板铺面（东前角石板微裂下沉，缝隙长出青苔与野草）
  for (const [ox, oz, pw, pd, dy, rx, rz, mat] of [
    [-0.68,  0.54, 1.32, 1.04,  0.008,  0.012,  0.014, WP.stoneLight],
    [ 0.66,  0.52, 1.34, 1.04, -0.006, -0.015, -0.012, WP.stone],
    [-0.68, -0.52, 1.32, 1.04,  0.004,  0.018,  0.010, WP.stoneMoss],
    [ 0.66, -0.52, 1.24, 0.96, -0.036,  0.042, -0.048, WP.stoneLight], // 东前角塌陷歪斜裂板
  ]) {
    const pav = rounded(northScene, mat, -10.30 + ox, platY + 0.03 + dy, -19.60 + oz, pw, 0.11, pd, 0.025);
    pav.rotation.set(rx, Math.sin(ox * 5 + oz * 3) * 0.018, rz);
    outline(pav, lineInk, 34);
  }
  moss(-9.18, platY + 0.08, -20.42, 0.24, northScene);
  moss(-11.42, platY + 0.08, -18.72, 0.22, northScene);
  _nwStepCreviceGrass.push([-9.68, platY + 0.05, -19.58, 0.20], [-9.12, platY + 0.04, -20.38, 0.22]);

  for (const [rx, rz, rsx, rsy, rsz, sd] of [
    [-6.65, -16.85, 1.28, 0.82, 1.18, 11], [-6.95, -18.25, 1.18, 0.74, 1.08, 17],
    [-8.65, -19.95, 1.12, 0.72, 1.02, 23], [-12.05, -20.15, 1.08, 0.68, 0.94, 29],
  ]) {
    const ry = nwBankY(rx, rz);
    const cy = ry - rsy * 0.20;
    sculptedRock(northScene, rx, cy, rz, rsx, rsy, rsz, sd, WP.stoneMoss, 0.4, false, nwBankNormal(rx, rz, 0.74));
    __walkRocks.push({ cx: rx, cz: rz, rx: rsx * 0.50, rz: rsz * 0.50, baseY: cy - rsy * 0.35, topY: cy + rsy * 0.48 });
  }

  // [HKProps 统一资产库重构 · Class 70] 西北亲水石灯笼改由 HKProps.buildStoneLantern({ variant: 'standing' }) 构建（自带精确石柱/笠顶碰撞与点烛交互）
  HKProps.buildStoneLantern(northScene, {
    variant: 'standing', x: -11.35, y: platY + 0.06, z: -18.85, ry: 0.08,
    seed: 615, weathering: 0.62, name: '西北亲水石灯笼',
  });

  // v51: 下段延伸至 8 级入水破败古石阶（自然没入正常河道水位，且内收核心体彻底消除共面闪烁！）
  for (let s = 0; s < 8; s++) {
    const sx = -10.55 - s * 0.13, sz = -20.55 - s * 0.44;
    const topY = Math.max(-3.18, platY - 0.06 - s * 0.25), h = Math.max(0.42, topY - bedY);
    const stepYaw = 0.22 + Math.sin(s * 1.9) * 0.022;
    const cosY = Math.cos(stepYaw), sinY = Math.sin(stepYaw);
    // 暗色石阶核心承重体（宽高均内收，顶面低于踏板 0.12m，100% 零 Z-fighting！）
    const coreH = Math.max(0.28, h - 0.16);
    const core = box(northScene, s >= 5 ? WP.rockDark : WP.stoneMoss, sx, bedY + coreH * 0.5, sz, 1.44, coreH, 0.38, false);
    core.rotation.y = stepYaw;
    // 2 块风化踏面条石（留出 0.04m 自然拼缝 + 高度微差，杜绝相互穿模闪烁）
    const chipped = (s === 2 || s === 5);
    const pieces = [
      { ox: -0.43, w: (s === 5) ? 0.56 : 0.74, dy: Math.sin(s * 2.1) * 0.015, rz: Math.sin(s * 1.7) * 0.026 },
      { ox:  0.41, w: (s === 2) ? 0.54 : 0.74, dy: (chipped ? -0.024 : Math.cos(s * 1.8) * 0.014) + 0.006, rz: chipped ? -0.048 : Math.cos(s * 2.3) * 0.022 },
    ];
    pieces.forEach((pc, pi) => {
      const pMat = (s >= 5) ? WP.rockDark : ((s + pi) % 2 === 0 ? WP.stoneMoss : WP.stoneLight);
      const wx = sx + pc.ox * cosY, wz = sz - pc.ox * sinY;
      const tread = rounded(northScene, pMat, wx, topY - 0.06 + pc.dy, wz, pc.w, 0.155, 0.45, 0.030);
      tread.rotation.set(Math.sin(s + pi) * 0.020, stepYaw + (pi - 0.5) * 0.022, pc.rz);
      outline(tread, lineInk, 36);
    });
    if (chipped) {
      const side = (s === 2) ? 1 : -1;
      const rx = sx + side * 0.96 * cosY, rz = sz - side * 0.96 * sinY;
      const ry = nwBankY(rx, rz);
      sculptedRock(northScene, rx, ry + 0.04, rz, 0.36, 0.18, 0.30, 620 + s * 17, WP.stoneMoss, stepYaw + 0.4, false, nwBankNormal(rx, rz, 0.8));
    }
    if (s <= 4) moss(sx - 0.70 * cosY, topY + 0.022, sz + 0.70 * sinY, 0.15, northScene);
  }

  const nwGroundBuf = foliageBuffer();
  // [HKProps 统一资产库重构 · Class 70] 西北里山松树 ×3 与低模灌木球 ×10 全部迁入 foliage_erosion 资产库（自带胶囊主干碰撞体 + 512 手绘叶片图集 + 坡面法线贴合）
  function nwSlopeGroundY(cx, cz, radius = 0.50, embed = 0.08) {
    let minY = nwBankY(cx, cz);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI * 0.25;
      minY = Math.min(minY, nwBankY(cx + Math.cos(a) * radius, cz + Math.sin(a) * radius));
    }
    return minY - embed;
  }
  function nwSlopeNormalArr(cx, cz, blend = 0.76) {
    const n = nwBankNormal(cx, cz, blend);
    return [n.x, n.y, n.z];
  }
  HKProps.buildHeroTrees(northScene, {
    variant: 'pine', x: -17.20, y: nwSlopeGroundY(-17.20, -10.80, 0.52, 0.08), z: -10.80,
    ry: 0.85, scale: 0.88, seed: 621, weathering: 0.55, name: '西北里山苍松甲',
  });
  HKProps.buildHeroTrees(northScene, {
    variant: 'pine', x: -13.80, y: nwSlopeGroundY(-13.80, -12.60, 0.48, 0.08), z: -12.60,
    ry: -1.25, scale: 0.80, seed: 622, weathering: 0.58, name: '西北里山苍松乙',
  });
  HKProps.buildHeroTrees(northScene, {
    variant: 'pine', x: -16.10, y: nwSlopeGroundY(-16.10, -18.20, 0.44, 0.08), z: -18.20,
    ry: 2.10, scale: 0.68, seed: 623, weathering: 0.62, name: '西北水岸小松丙',
  });

  for (let i = 0; i < 7; i++) {
    const [bx, bz, sc, kind] = [
      [-18.10, -14.80, 1.02, 'wildShrub'],
      [-15.30, -10.60, 0.90, 'wildRoseBush'],
      [-12.20, -11.40, 0.86, 'wildShrub'],
      [-14.60, -16.20, 0.95, 'wildRoseBush'],
      [-18.20, -19.20, 0.96, 'wildShrub'],
      [-12.60, -17.50, 0.84, 'wildShrub'],
      [-15.20, -19.60, 0.88, 'wildRoseBush'],
    ][i];
    const by = nwBankY(bx, bz);
    if (kind === 'wildRoseBush') {
      HKProps.buildRiverbankProps(northScene, {
        variant: 'wildRoseBush', x: bx, y: by, z: bz, ry: i * 1.45, scale: sc,
        seed: 630 + i, weathering: 0.55, slopeNormal: nwSlopeNormalArr(bx, bz, 0.72), name: '西北山坡野蔷薇' + (i + 1),
      });
    } else {
      HKProps.buildGroundFlora(northScene, {
        variant: 'wildShrub', x: bx, y: by, z: bz, ry: i * 1.35, scale: sc,
        seed: 630 + i, weathering: 0.55, slopeNormal: nwSlopeNormalArr(bx, bz, 0.72), name: '西北山坡灌木' + (i + 1),
      });
    }
  }

  // 辅助：判断坐标是否落在西北石阶或观景石台表面，确保茂密草坡细节绝不穿刺石阶踏面
  function isOnNWStonePath(x, z) {
    if (x >= -11.85 && x <= -8.75 && z >= -20.90 && z <= -18.30) return true;
    if (z >= -19.05 && z <= -12.75) {
      const t = clamp((-13.10 - z) / 5.72, 0, 1);
      const cx = -8.25 - t * 1.65;
      if (Math.abs(x - cx) < 0.96) return true;
    }
    return false;
  }

  for (const [sx, sz, isShoal] of [
    [-15.2, -21.5, false], [-13.6, -22.8, false], [-17.4, -22.4, false], [-16.1, -30.5, false],
    [-18.0, -32.2, false], [-11.8, -21.2, false],
    // 沙洲大石与浅滩四周茂密挺水芦苇丛（供蜻蜓自然停落歇脚，且严格避开漂流木主干）
    [-2.35, -29.65, true], [-1.78, -29.88, true], [-1.05, -30.08, true], [-0.15, -30.18, true],
    [ 0.38, -29.95, true], [ 0.96, -29.52, true], [ 1.48, -29.15, true], [-2.22, -28.72, true],
    [ 0.92, -28.48, true], [-2.78, -28.15, true], [ 1.72, -28.75, true],
  ]) {
    const sy = isShoal ? riverBedY(sx, sz) : nwBankY(sx, sz);
    if (sy < curWaterY - 0.52) continue;
    let bestTip = null;
    for (let k = 0; k < 8; k++) {
      const a = k * (TAU / 8) + sx, h = Math.max(0.72, curWaterY - sy + 0.72) + (k % 3) * 0.22;
      const p0 = V(sx + Math.cos(a) * 0.08, sy, sz + Math.sin(a) * 0.08);
      const pm = V(sx + Math.cos(a) * 0.20, sy + h * 0.64, sz + Math.sin(a) * 0.20);
      const p1 = V(sx + Math.cos(a) * 0.34, sy + h, sz + Math.sin(a) * 0.34);
      leaf(nwGroundBuf, p0, pm, 0.028, susukiBladeCol, UP, 'point');
      leaf(nwGroundBuf, pm, p1, 0.022, susukiBladeCol, UP, 'point');
      if (k % 2 === 0) {
        for (let pl = -1; pl <= 1; pl++) {
          const pa = a + pl * 0.26;
          const tip = p1.clone().add(V(Math.cos(pa) * 0.14, 0.21 - Math.abs(pl) * 0.04, Math.sin(pa) * 0.14));
          leaf(nwGroundBuf, p1, tip, 0.026, susukiPlumeCol, UP, 'point');
        }
        if (isShoal && k === 2) bestTip = p1.clone();
      }
    }
    if (isShoal && bestTip && Array.isArray(window.__sandbarPerches)) {
      window.__sandbarPerches.push({ x: bestTip.x, y: bestTip.y + 0.015, z: bestTip.z });
    }
    // 沙洲石边补缀矮水草团，增强河滩生态层次
    if (isShoal && sy > curWaterY - 0.26) {
      tuft(nwGroundBuf, sx + 0.16, sy, sz - 0.12, 0.30, true);
    }
  }
  for (const [fx, fz, sz] of [
    [-16.4, -9.2, 0.56], [-14.2, -9.8, 0.52], [-11.6, -10.5, 0.50], [-17.2, -13.8, 0.58],
    [-13.2, -14.8, 0.54], [-15.8, -16.8, 0.56], [-11.2, -16.2, 0.48], [-17.6, -18.0, 0.55],
    [-14.0, -19.5, 0.52], [-12.2, -19.2, 0.48], [-16.6, -20.5, 0.54], [-17.5, -30.8, 0.50],
    // v3.5 补齐大阶梯西侧至石阶之间的斜坡蕨类层次
    [-6.65, -14.40, 0.48], [-7.25, -15.65, 0.52], [-6.85, -16.70, 0.44], [-7.85, -17.30, 0.50],
    [-8.35, -18.65, 0.46], [-7.10, -13.20, 0.44], [-6.45, -15.40, 0.42],
  ]) {
    const fy = nwBankY(fx, fz);
    if (fy > curWaterY + 0.15) fern(fx, fy, fz, sz, nwGroundBuf, northScene);
  }
  // v3.5 扩充草坡覆盖全区域（x: -18.8 .. -6.02），自动避开石阶踏面与水下区，彻底消除光秃绿塑坡
  for (let i = 0; i < 220; i++) {
    const tx = -18.8 + ((i * 1.6180339) % 1) * 12.78, tz = -7.8 - ((i * 0.7548776) % 1) * 14.5;
    if (isOnNWStonePath(tx, tz)) continue;
    if (tx > -7.38 && tz > -15.45) continue;
    const ty = nwBankY(tx, tz);
    if (ty < curWaterY + 0.10) continue;
    tuft(nwGroundBuf, tx, ty, tz, 0.28 + (i % 5) * 0.075, i % 3 === 0);
    if (i % 4 === 0) {
      const fc = flowerCols[i % 3];
      for (let f = 0; f < 3; f++) {
        const fx = tx + Math.sin(f * 2.1 + i) * 0.13, fz = tz + Math.cos(f * 2.1 + i) * 0.13;
        const pBase = V(fx, ty, fz), pTop = V(fx + 0.02, ty + 0.15, fz + 0.02);
        leaf(nwGroundBuf, pBase, pTop, 0.012, susukiBladeCol, UP, 'point');
        leaf(nwGroundBuf, pTop, pTop.clone().add(V(0.028, 0.032, 0.024)), 0.032, fc, UP, 'round');
      }
    }
  }
  // v3.5 大阶梯西侧翼墙旁至弯岸草坡加密三渲二草丛、野花、低矮灌木与水岸湿卵石（使用 R2 蓝噪序列均匀自然散落，杜绝排成直线）
  for (let i = 1; i <= 72; i++) {
    const u1 = (i * 0.7548776662) % 1;
    const u2 = (i * 0.5698402910) % 1;
    const tx = -9.45 + u1 * 3.42;
    const tz = -12.40 - u2 * 7.60;
    if (isOnNWStonePath(tx, tz)) continue;
    const ty = nwBankY(tx, tz);
    if (ty < curWaterY + 0.10) continue;
    tuft(nwGroundBuf, tx, ty, tz, 0.28 + (i % 4) * 0.085, i % 2 === 0);
    if (i % 4 === 0) {
      const fc = flowerCols[i % 3];
      for (let f = 0; f < 2; f++) {
        const fx = tx + Math.cos(f * 2.5 + i) * 0.12, fz = tz + Math.sin(f * 2.5 + i) * 0.12;
        const pBase = V(fx, ty, fz), pTop = V(fx + 0.018, ty + 0.14, fz + 0.018);
        leaf(nwGroundBuf, pBase, pTop, 0.012, susukiBladeCol, UP, 'point');
        leaf(nwGroundBuf, pTop, pTop.clone().add(V(0.026, 0.030, 0.022)), 0.030, fc, UP, 'round');
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const [bx, bz, sc, kind] = [
      [-6.60, -14.10, 0.78, 'wildShrub'],
      [-7.45, -15.35, 0.74, 'wildRoseBush'],
      [-8.45, -17.55, 0.72, 'wildShrub'],
    ][i];
    const by = nwBankY(bx, bz);
    if (by > curWaterY + 0.35) {
      if (kind === 'wildRoseBush') {
        HKProps.buildRiverbankProps(northScene, {
          variant: 'wildRoseBush', x: bx, y: by, z: bz, ry: i * 1.6 + 0.4, scale: sc,
          seed: 640 + i, weathering: 0.58, slopeNormal: nwSlopeNormalArr(bx, bz, 0.76), name: '西北岸坡野蔷薇' + (i + 1),
        });
      } else {
        HKProps.buildGroundFlora(northScene, {
          variant: 'wildShrub', x: bx, y: by, z: bz, ry: i * 1.5 + 0.3, scale: sc,
          seed: 640 + i, weathering: 0.58, slopeNormal: nwSlopeNormalArr(bx, bz, 0.76), name: '西北岸坡灌木' + (i + 1),
        });
      }
    }
  }
  // 石阶与平台缝隙长出的破败野草丛
  for (const [gx, gy, gz, gsz] of _nwStepCreviceGrass) {
    tuft(nwGroundBuf, gx, gy, gz, gsz, true);
  }
  // 水岸弯弧与坡面沿线散落湿润卵石与青苔岸石：严格贴合坡面法线并半埋入土，告别浮石
  for (const [rx, rz, sc, mat] of [
    [-6.32, -16.65, 0.34, WP.stoneMoss], [-6.78, -17.15, 0.28, WP.stone],
    [-7.28, -17.65, 0.38, WP.stoneMoss], [-7.72, -18.35, 0.32, WP.rockDark],
    [-8.08, -19.05, 0.42, WP.stoneMoss], [-8.50, -19.85, 0.36, WP.stone],
    [-8.95, -20.45, 0.44, WP.stoneMoss], [-6.45, -15.65, 0.26, WP.stoneLight],
    [-7.15, -16.20, 0.24, WP.stoneMoss], [-7.75, -17.25, 0.26, WP.stoneLight],
    [-6.95, -14.85, 0.28, WP.stoneMoss],
  ]) {
    const ry = nwBankY(rx, rz);
    const cy = ry - sc * 0.04;
    sculptedRock(northScene, rx, cy, rz, sc * 1.25, sc * 0.54, sc * 1.08, rx * 5 + rz, mat, rx, false, nwBankNormal(rx, rz, 0.84));
    __walkRocks.push({ cx: rx, cz: rz, rx: sc * 0.62, rz: sc * 0.54, baseY: ry - 0.08, topY: cy + sc * 0.27 });
  }
  for (const [cx, cy, cz] of [[5.4, -1.30, -15.70], [12.4, -1.30, -15.72]]) {
    tuft(nwGroundBuf, cx, cy, cz, 0.32, true);
  }
  for (const [mx, mz, mr] of [
    [-15.2, -13.4, 0.38], [-12.8, -17.4, 0.34], [-10.8, -18.6, 0.32], [-16.5, -17.5, 0.36], [-14.2, -20.8, 0.34],
    [-6.35, -14.85, 0.34], [-6.45, -15.95, 0.30], [-7.65, -16.45, 0.32], [-8.15, -18.10, 0.34], [-7.25, -14.25, 0.28],
  ]) {
    const my = nwBankY(mx, mz);
    if (my > curWaterY + 0.08) moss(mx, my + 0.02, mz, mr, northScene);
  }
  flushLeaves(nwGroundBuf, westLeafMat, northScene);

  for (const [rx, rz, sx, sy, sz, mIdx] of [
    [-9.35,  -21.85, 1.25, 0.82, 1.15, 0], [-10.75, -22.95, 1.42, 0.96, 1.32, 1],
    [-13.10, -22.80, 1.88, 1.26, 1.68, 0], [-14.85, -23.65, 1.55, 1.04, 1.40, 2],
    [-16.45, -21.95, 1.98, 1.32, 1.78, 0], [-17.65, -23.05, 1.52, 1.05, 1.44, 1],
    [-15.90, -29.80, 1.42, 0.88, 1.28, 0], [-17.55, -31.30, 1.55, 0.96, 1.38, 2],
    [-12.10, -24.50, 1.02, 0.64, 0.94, 1], [-13.95, -25.45, 1.12, 0.70, 1.02, 0],
    [-17.85, -33.10, 1.28, 0.78, 1.16, 1], [-9.90,  -24.20, 0.88, 0.56, 0.82, 0],
  ]) {
    const ry = nwBankY(rx, rz);
    const cy = ry - sy * 0.14;
    const rMat = mIdx === 0 ? WP.stoneMoss : (mIdx === 1 ? WP.stone : WP.rockDark);
    sculptedRock(northScene, rx, cy, rz, sx, sy, sz, Math.abs(rx * 5 + rz), rMat, rx * 0.7, false, nwBankNormal(rx, rz, 0.78));
    __walkRocks.push({ cx: rx, cz: rz, rx: sx * 0.50, rz: sz * 0.50, baseY: cy - sy * 0.35, topY: cy + sy * 0.46 });
  }

  // ---------- 5. 北侧全套交互功能（漂浮/搁浅双态和船、半浮自行车、两栖野鸭、盘旋飞翔白鹭、俯冲翠鸟、圆形防水门！） ----------
  function interactBoat() {
    if (boatState.grounded) {
      boatState.vRock += 0.35;
      if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('wood', 0.4, boatG.position);
      if (typeof InteractionSystem !== 'undefined') {
        InteractionSystem.showToast('水位太低，旧和船的船底已经死死搁浅在河床泥沙上了！把左下角「河道水位」调高就能重新浮起。', 3800);
      }
      return;
    }
    boatState.vz -= 1.35; boatState.vx += 0.45; boatState.vRock += 0.85;
    spawnShaderRipple(boatG.position.x, boatG.position.z, 1.2);
    if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(boatG.position.x, curWaterY, boatG.position.z, 10);
    if (typeof AudioEngine !== 'undefined' && AudioEngine.splash) AudioEngine.splash(0.8);
    if (typeof InteractionSystem !== 'undefined') {
      InteractionSystem.showToast('你轻推了浮在水面的旧和船，船身荡开层层水波，软缆绳被微微拉直又缓缓垂回。', 3400);
    }
  }
  function interactBike(pusher) {
    bikePos.bobBoost = 1.8;
    const isFloating = curWaterY > riverBedY(bikePos.x, bikePos.z) + 0.20;
    let dx = 0.75, dz = -0.66;
    if (pusher && typeof pusher.x === 'number') {
      const rx = bikePos.x - pusher.x, rz = bikePos.z - pusher.z, rl = Math.hypot(rx, rz);
      if (rl > 0.05) { dx = rx / rl; dz = rz / rl; }
    }
    const imp = isFloating ? 1.55 : 0.72;
    bikePos.vx += dx * imp;
    bikePos.vz += dz * imp;
    bikePos.vYaw += (Math.random() < 0.5 ? 1 : -1) * (isFloating ? 1.15 : 0.45);
    if (isFloating) spawnShaderRipple(bikePos.x, bikePos.z, 1.05);
    if (typeof InteractionSystem !== 'undefined') {
      InteractionSystem.showToast(isFloating
        ? '你拨动了半浮在水面上的雾蓝旧自行车，车轮在清澈河水里轻轻打了个转。'
        : '枯水露出了河床上的雾蓝旧自行车，车筐和链条上沾满了湿润的河泥与水草。', 3200);
    }
  }
  function triggerDucks() {
    let anyWalk = false;
    for (const d of duckFleet) {
      d.boost = 2.6;
      if (d.walking) anyWalk = true;
      else {
        spawnShaderRipple(d.g.position.x, d.g.position.z, 0.9);
        if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(d.g.position.x, curWaterY, d.g.position.z, 6);
      }
    }
    if (typeof AudioEngine !== 'undefined' && AudioEngine.birdFlap) AudioEngine.birdFlap();
    if (typeof InteractionSystem !== 'undefined') {
      InteractionSystem.showToast(anyWalk
        ? '河滩上的绿头鸭「嘎嘎」叫着，扑棱着翅膀摇摇摆摆地在湿卵石滩上小跑开！'
        : '三只绿头鸭「嘎嘎」叫着拍打水面，激起水花顺着河道绕了一大圈！', 3000);
    }
  }
  function triggerEgret() {
    if (egretAI.state !== 'fly') {
      egretAI.state = 'fly'; egretAI.flyT = 0;
      egretAI.flyStart.set(egretAI.x, egretAI.y, egretAI.z);
      const endPt = egretPts[egretAI.wpIdx];
      egretAI.flyEnd.set(endPt.x, Math.max(curWaterY - 0.06, riverBedY(endPt.x, endPt.z) + 0.03), endPt.z);
      if (typeof AudioEngine !== 'undefined' && AudioEngine.birdFlap) AudioEngine.birdFlap();
      if (typeof InteractionSystem !== 'undefined') {
        InteractionSystem.showToast('沙洲上的白鹭长鸣一声，展开雪白双翼腾空而起，绕着ひかり川与断桥优雅盘旋！', 3400);
      }
    }
  }
  function triggerKingfisher() {
    if (kfDiveT < 0) kfDiveT = 0;
    if (typeof AudioEngine !== 'undefined' && AudioEngine.birdFlap) AudioEngine.birdFlap();
    if (typeof InteractionSystem !== 'undefined') {
      InteractionSystem.showToast('木桩上的翠鸟化作一道蓝橙色箭影扎入ひかり川捕鱼，溅起一朵清澈水花！', 3200);
    }
  }
  function inspectFloodDoor() {
    const msg = curWaterY > culFloorY + 0.03
      ? `河道水位(${curWaterY.toFixed(2)}m)已漫过圆形排水涵管！河水正透过这扇锈蚀歪斜的圆形防水舱门倒灌进书店地下室。`
      : `当前河道处于枯水期(${curWaterY.toFixed(2)}m)，圆形排水涵管已经完全干涸，按 C 蹲下即可钻过 10 米涵管直通ひかり川河床！`;
    if (typeof InteractionSystem !== 'undefined') InteractionSystem.showToast(msg, 4600);
  }

  window.__northInteract = {
    findFP(fp, p, face) {
      if (p.distanceTo(boatG.position) < 3.4 && face(boatG.position.x, boatG.position.y + 0.2, boatG.position.z, 0.35)) {
        return { label: boatState.grounded ? '[E] 检视搁浅的旧和船' : '[E] 轻推河岸旧和船', run: interactBoat };
      }
      if (p.distanceTo(bikeG.position) < 3.0 && face(bikeG.position.x, bikeG.position.y + 0.2, bikeG.position.z, 0.90)) {
        return { label: '[E] 推动水面旧自行车', run: () => interactBike(fp) };
      }
      const _wv3 = window.__HIKARI_WILDLIFE_V3__;
      if (_wv3 && Array.isArray(_wv3.entities)) {
        const _wpTmp = new T.Vector3();
        let bestAct = null, bestDist = 3.2;
        for (const ent of _wv3.entities) {
          if (!ent || typeof ent.interact !== 'function') continue;
          // [v3.6 准星精准瞄准规范] 仅当屏幕准星直接对准动物本体且与玩家同层时才弹出互动，杜绝仰望横梁或背身误触！
          if (Array.isArray(ent.hitMembers) && ent.hitMembers.length > 0) {
            for (const hm of ent.hitMembers) {
              if (!hm || !hm.obj) continue;
              hm.obj.getWorldPosition(_wpTmp);
              if (Math.abs(_wpTmp.y - fp.y) > 1.35) continue;
              const d = Math.hypot(_wpTmp.x - fp.x, _wpTmp.y - (fp.y + 0.85), _wpTmp.z - fp.z);
              if (d < bestDist && face(_wpTmp.x, _wpTmp.y, _wpTmp.z, 0.93)) {
                bestDist = d;
                const fn = typeof hm.onHit === 'function' ? hm.onHit : () => ent.interact();
                bestAct = { label: `[E] 互动：${ent.name || ent.id}`, run: fn };
              }
            }
          } else {
            const info = ent.getInfo ? ent.getInfo() : null;
            let tx = 0, ty = 0, tz = 0;
            if (info && Array.isArray(info.pos)) { tx = info.pos[0]; ty = info.pos[1]; tz = info.pos[2]; }
            else if (ent.root) { ent.root.getWorldPosition(_wpTmp); tx = _wpTmp.x; ty = _wpTmp.y; tz = _wpTmp.z; }
            if (Math.abs(ty - fp.y) > 1.35) continue;
            const d = Math.hypot(tx - fp.x, (ty + 0.18) - (fp.y + 0.85), tz - fp.z);
            if (d < bestDist && face(tx, ty + 0.18, tz, 0.93)) {
              bestDist = d;
              bestAct = { label: `[E] 互动：${ent.name || ent.id}`, run: () => ent.interact() };
            }
          }
        }
        if (bestAct) return bestAct;
      } else {
        for (const d of duckFleet) {
          if (d.g.visible && p.distanceTo(d.g.position) < 3.5 && face(d.g.position.x, d.g.position.y + 0.1, d.g.position.z, 0.35)) {
            return { label: d.walking ? '[E] 逗弄河滩漫步的绿头鸭' : '[E] 逗弄游水的绿头鸭', run: triggerDucks };
          }
        }
        if (egretG.visible && p.distanceTo(egretG.position) < 4.2 && face(egretG.position.x, egretG.position.y + 0.4, egretG.position.z, 0.35)) {
          return { label: '[E] 惊飞沙洲白鹭', run: triggerEgret };
        }
        if (kfG.visible && p.distanceTo(kfG.position) < 3.8 && face(kfG.position.x, kfG.position.y, kfG.position.z, 0.35)) {
          return { label: '[E] 观察木桩翠鸟捕鱼', run: triggerKingfisher };
        }
      }
      const doorPos = V(9.75, -4.05, -6.05);
      if (p.distanceTo(doorPos) < 2.6 && face(doorPos.x, doorPos.y, doorPos.z, 0.30)) {
        return { label: '[E] 检视砸落地面的圆形防水盖', run: inspectFloodDoor };
      }
      return null;
    },
    handleClick(pt) {
      if (pt.distanceTo(boatG.position) < 2.2) { interactBoat(); return true; }
      if (pt.distanceTo(bikeG.position) < 1.6) { interactBike(); return true; }
      if (!window.__HIKARI_WILDLIFE_V3__) {
        for (const d of duckFleet) { if (d.g.visible && pt.distanceTo(d.g.position) < 1.35) { triggerDucks(); return true; } }
        if (egretG.visible && pt.distanceTo(egretG.position) < 2.0) { triggerEgret(); return true; }
        if (kfG.visible && pt.distanceTo(kfG.position) < 1.3) { triggerKingfisher(); return true; }
      }
      if (pt.distanceTo(V(9.75, -4.05, -6.05)) < 1.8 || pt.distanceTo(V(culX, culCenterY, -7.25)) < 1.6 || pt.distanceTo(V(culX, culCenterY, -17.40)) < 1.6) {
        inspectFloodDoor(); return true;
      }
      return false;
    }
  };

  // ---------- 6. 实时动画循环（三渲二水体Shader、和船漂浮/搁浅、半浮自行车、两栖野鸭、踱步飞翔白鹭、昼夜灯光） ----------
  let lastNorthT = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - lastNorthT));
    lastNorthT = t;
    riverUniforms.uTime.value = t;

    // 1) 木舟漂浮 / 枯水搁浅双态 + 软质悬链线缆绳
    const boatBedY = riverBedY(boatState.bx + boatState.ox, boatState.bz + boatState.oz) + 0.04;
    boatState.grounded = curWaterY <= boatBedY + 0.14;
    if (boatState.grounded) {
      boatState.vx *= Math.exp(-8.0 * dt); boatState.vz *= Math.exp(-8.0 * dt);
      boatState.vRock += -boatState.rock * 12.0 * dt; boatState.vRock *= Math.exp(-5.0 * dt);
      boatState.rock += boatState.vRock * dt;
      boatG.position.set(boatState.bx + boatState.ox, boatBedY, boatState.bz + boatState.oz);
      boatG.rotation.z = mix(boatG.rotation.z, 0.23 + boatState.rock * 0.06, Math.min(1, dt * 6));
      boatG.rotation.x = mix(boatG.rotation.x, 0.05, Math.min(1, dt * 6));
    } else {
      boatState.vx += -boatState.ox * 2.2 * dt; boatState.vz += -boatState.oz * 2.2 * dt;
      boatState.vx *= Math.exp(-1.9 * dt); boatState.vz *= Math.exp(-1.9 * dt);
      boatState.ox = clamp(boatState.ox + boatState.vx * dt, -0.75, 0.75);
      boatState.oz = clamp(boatState.oz + boatState.vz * dt, -0.85, 0.85);
      boatState.vRock += -boatState.rock * 6.5 * dt; boatState.vRock *= Math.exp(-2.2 * dt);
      boatState.rock += boatState.vRock * dt;
      const boatY = curWaterY + 0.03 + Math.sin(t * 1.45) * 0.032;
      boatG.position.set(boatState.bx + boatState.ox, boatY, boatState.bz + boatState.oz);
      boatG.rotation.z = mix(boatG.rotation.z, Math.sin(t * 1.15 + 0.8) * 0.032 + boatState.rock * 0.16, Math.min(1, dt * 8));
      boatG.rotation.x = mix(boatG.rotation.x, Math.cos(t * 0.95) * 0.020 + boatState.rock * 0.08, Math.min(1, dt * 8));
    }
    boatG.updateMatrixWorld(true);
    updateSoftMooringRope(t);

    // 2) v51 统一水面浮体物理（雾蓝旧自行车：平滑冲量碰撞、限速推离零瞬移、入池与动物/玩家双向交互！）
    if (bikePos.bobBoost > 0) bikePos.bobBoost = Math.max(0, bikePos.bobBoost - dt * 1.4);
    const bikeBedY0 = riverBedY(bikePos.x, bikePos.z) + 0.08;
    const bikeDepth0 = curWaterY - bikeBedY0;
    const floatK = smoothstep(0.14, 0.65, bikeDepth0);
    const _w3Bk = window.__HIKARI_WILDLIFE_V3__;
    if (_w3Bk && Array.isArray(_w3Bk.dynamicAgents)) {
      let bkAg = _w3Bk.dynamicAgents.find((a) => a && a.id === 'prop_bike_float');
      if (!bkAg) {
        bkAg = {
          id: 'prop_bike_float', x: bikePos.x, y: bikeG.position.y, z: bikePos.z, r: 0.58, aquatic: true, isFloatProp: true,
          onPlayerPush: (nx, nz, pen, mvx, mvz, pdt) => {
            const fk = smoothstep(0.10, 0.55, curWaterY - (riverBedY(bikePos.x, bikePos.z) + 0.08));
            const sep = Math.min(0.055, pen * (fk > 0.2 ? 0.62 : 0.38));
            const sx = clamp(bikePos.x + nx * sep, -5.2, 13.6), sz = clamp(bikePos.z + nz * sep, -32.4, -17.7);
            if (curWaterY - riverBedY(sx, sz) >= -0.10 || fk < 0.2) { bikePos.x = sx; bikePos.z = sz; }
            const intoSpd = Math.max(0, mvx * nx + mvz * nz);
            const imp = Math.min(3.4, (pen * 6.2 + intoSpd * 1.9 + 0.45) * (fk > 0.2 ? 1.0 : 0.55)) * Math.max(pdt, 0.016);
            bikePos.vx += nx * imp;
            bikePos.vz += nz * imp;
            // 确保水中碰推立即获得可见平滑漂移速度（上限限速在后文处理，绝不瞬移）
            const curProj = bikePos.vx * nx + bikePos.vz * nz;
            const minDrift = fk > 0.2 ? Math.min(1.35, 0.55 + intoSpd * 0.45) : 0.32;
            if (curProj < minDrift) {
              bikePos.vx += nx * (minDrift - curProj) * 0.65;
              bikePos.vz += nz * (minDrift - curProj) * 0.65;
            }
            bikePos.vYaw += (nx * 0.45 - nz * 0.45) * Math.max(imp, 0.05) * 1.1;
            bikePos.bobBoost = Math.max(bikePos.bobBoost, 1.15);
            if (fk > 0.2 && Math.random() < Math.max(pdt, 0.016) * 8.0) spawnShaderRipple(bikePos.x, bikePos.z, 0.62);
          }
        };
        _w3Bk.dynamicAgents.push(bkAg);
      }
      bkAg.x = bikePos.x; bkAg.y = bikeG.position.y; bkAg.z = bikePos.z;
    }
    // 限速与水阻衰减
    const drag = Math.exp(-(floatK > 0.25 ? 1.25 : 4.5) * dt);
    bikePos.vx *= drag; bikePos.vz *= drag; bikePos.vYaw *= Math.exp(-1.7 * dt);
    let spdBk = Math.hypot(bikePos.vx, bikePos.vz);
    if (spdBk > 1.75) { bikePos.vx *= 1.75 / spdBk; bikePos.vz *= 1.75 / spdBk; spdBk = 1.75; }
    if (spdBk > 0.006) {
      const stepX = clamp(bikePos.vx * dt, -0.06, 0.06), stepZ = clamp(bikePos.vz * dt, -0.06, 0.06);
      const nbx = clamp(bikePos.x + stepX, -5.2, 13.6);
      const nbz = clamp(bikePos.z + stepZ, -32.4, -17.7);
      if (nbx <= -5.18 || nbx >= 13.58) bikePos.vx *= -0.45;
      if (nbz <= -32.38 || nbz >= -17.72) bikePos.vz *= -0.45;
      if (curWaterY - riverBedY(nbx, nbz) >= -0.06 || floatK < 0.2) {
        bikePos.x = nbx; bikePos.z = nbz;
      } else {
        bikePos.vx *= -0.42; bikePos.vz *= -0.42;
      }
      if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
        const rBk = HK.Collide.resolveCircle({ x: bikePos.x, z: bikePos.z, y: bikeG.position.y, r: 0.50, h: 0.58, aquatic: true });
        if (rBk.hit) {
          // 限幅分离（单帧最大修正 0.055m），彻底根治碰撞瞬移！
          const cdx = rBk.x - bikePos.x, cdz = rBk.z - bikePos.z, cd = Math.hypot(cdx, cdz);
          if (cd > 1e-4) {
            const cStep = Math.min(0.055, cd);
            bikePos.x += (cdx / cd) * cStep;
            bikePos.z += (cdz / cd) * cStep;
            const vn = bikePos.vx * (cdx / cd) + bikePos.vz * (cdz / cd);
            if (vn < 0) {
              bikePos.vx -= 1.45 * vn * (cdx / cd);
              bikePos.vz -= 1.45 * vn * (cdz / cd);
            }
          }
        }
      }
      if (floatK > 0.25 && spdBk > 0.24 && Math.random() < dt * 4.5) spawnShaderRipple(bikePos.x, bikePos.z, 0.52);
    }
    bikePos.yawOff += bikePos.vYaw * dt;
    const bikeBedY = riverBedY(bikePos.x, bikePos.z) + 0.08;
    const bBob = floatK * (Math.sin(t * 1.65) * 0.028 + Math.sin(t * 7.5) * bikePos.bobBoost * 0.038);
    const tgtY = mix(bikeBedY, curWaterY - 0.22, floatK) + bBob;
    const tgtRX = mix(1.42, 0.56, floatK) + floatK * Math.sin(t * 1.45) * 0.05;
    const tgtRY = 0.55 + bikePos.yawOff + floatK * Math.sin(t * 0.8) * 0.07;
    const tgtRZ = mix(0.10, -0.22, floatK) + floatK * Math.cos(t * 1.2) * 0.06;
    bikeG.position.y = mix(bikeG.position.y, tgtY, Math.min(1, dt * 6.5));
    bikeG.position.x = bikePos.x + floatK * Math.sin(t * 0.85) * 0.04;
    bikeG.position.z = bikePos.z + floatK * Math.cos(t * 0.75) * 0.04;
    bikeG.rotation.x = mix(bikeG.rotation.x, tgtRX, Math.min(1, dt * 6.5));
    bikeG.rotation.y = mix(bikeG.rotation.y, tgtRY, Math.min(1, dt * 6.5));
    bikeG.rotation.z = mix(bikeG.rotation.z, tgtRZ, Math.min(1, dt * 6.5));

    // 3) 两栖绿头鸭群（深水游泳，低水露出河滩时自动切换为河滩摇摆漫步！）
    for (const d of duckFleet) {
      if (d.boost > 0) d.boost = Math.max(0, d.boost - dt * 1.4);
      const curNx = d.cx + Math.cos(d.phase) * d.rx + Math.sin(d.phase * 2.0) * 0.45;
      const curNz = d.cz + Math.sin(d.phase) * d.rz;
      const gY = riverBedY(curNx, curNz);
      d.walking = (curWaterY - gY) <= 0.14;
      const moveSpd = (d.walking ? d.spd * 0.58 : d.spd) + d.boost * 0.42;
      d.phase += dt * moveSpd;
      const nx = d.cx + Math.cos(d.phase) * d.rx + Math.sin(d.phase * 2.0) * 0.45;
      const nz = d.cz + Math.sin(d.phase) * d.rz;
      const dx = -Math.sin(d.phase) * d.rx + Math.cos(d.phase * 2.0) * 0.90;
      const dz =  Math.cos(d.phase) * d.rz;
      const groundY = riverBedY(nx, nz);
      d.g.rotation.y = Math.atan2(dx, dz);
      if (d.walking) {
        // 河滩摇摆鸭步 + 双脚交替迈步 + 低头啄食
        const stride = t * (9.5 + d.boost * 5.0) + d.phase * 4.0;
        d.g.position.set(nx, groundY + 0.045 + Math.abs(Math.sin(stride)) * 0.015, nz);
        d.g.rotation.z = Math.sin(stride) * 0.14;
        d.footL.rotation.x = Math.sin(stride) * 0.55;
        d.footR.rotation.x = -Math.sin(stride) * 0.55;
      } else {
        // 水面巡游轻晃
        d.g.position.set(nx, curWaterY + 0.015 + Math.sin(t * 2.4 + d.phase) * 0.018, nz);
        d.g.rotation.z = Math.sin(t * 1.8 + d.phase) * 0.03;
        d.footL.rotation.x = Math.sin(t * 6.0 + d.phase) * 0.35;
        d.footR.rotation.x = -Math.sin(t * 6.0 + d.phase) * 0.35;
      }
      d.actTimer = (d.actTimer === undefined) ? (1.8 + Math.abs(d.phase) * 2.0) : (d.actTimer - dt);
      if (d.actTimer <= 0 && d.boost <= 0.05) {
        const r = Math.random();
        if (r < 0.50) { d.act = 'swim_glide'; d.actTimer = 2.6 + Math.random() * 2.5; }
        else if (r < 0.72) { d.act = 'dabble_dive'; d.actTimer = 2.0; }
        else if (r < 0.86) { d.act = 'wing_flap_shake'; d.actTimer = 1.4; }
        else { d.act = 'preen_back'; d.actTimer = 2.2; }
      }
      const isDabble = (!d.walking && d.boost <= 0.05 && d.act === 'dabble_dive');
      const isShake  = (d.boost > 0.1 || (d.boost <= 0.05 && d.act === 'wing_flap_shake'));
      const isPreen  = (!isDabble && !isShake && d.act === 'preen_back');
      d.g.rotation.x = mix(d.g.rotation.x, isDabble ? 1.18 : 0, Math.min(1, dt * 6)); // 75° 倒立翘尾扎猛子！
      d.neckG.rotation.x = mix(d.neckG.rotation.x, isDabble ? 0.35 : (isPreen ? 0.25 : 0), Math.min(1, dt * 6));
      d.neckG.rotation.y = mix(d.neckG.rotation.y, isPreen ? 1.05 + Math.sin(t * 7.0) * 0.18 : 0, Math.min(1, dt * 6));
      const flap = isShake ? Math.abs(Math.sin(t * 20)) * 0.92 : (isDabble ? 0.18 : 0);
      d.wingL.rotation.z = mix(d.wingL.rotation.z, flap, Math.min(1, dt * 12));
      d.wingR.rotation.z = mix(d.wingR.rotation.z, -flap, Math.min(1, dt * 12));
      if (isDabble) {
        d.footL.rotation.x = Math.sin(t * 14.0) * 0.72;
        d.footR.rotation.x = -Math.sin(t * 14.0) * 0.72;
      }
      // 绿头鸭游动/扎猛子/扑翅实时搅动河水物理波纹！
      if (!d.walking) {
        d.ripCD = (d.ripCD || 0) - dt;
        if (d.ripCD <= 0) {
          d.ripCD = (d.boost > 0.1 || isDabble || isShake) ? 0.45 : 1.18;
          spawnShaderRipple(nx, nz, (d.boost > 0.1 || isDabble || isShake) ? 0.56 : 0.28);
        }
      }
    }

    // 4) 高精沙洲白鹭常驻 AI + 零瞬移平滑闭环盘旋起降曲线！
    if (egretAI.state === 'fly') {
      egretAI.flyT += dt / 4.8;
      if (egretAI.flyT >= 1.0) {
        egretAI.state = 'idle'; egretAI.timer = 1.8;
        egretAI.x = egretAI.flyEnd.x; egretAI.z = egretAI.flyEnd.z;
        egretAI.y = egretAI.flyEnd.y;
      } else {
        const u = egretAI.flyT;
        const env = Math.sin(u * Math.PI);
        const ang = u * TAU;
        const loopX = Math.sin(ang) * 5.6;
        const loopZ = (1.0 - Math.cos(ang)) * 3.4;
        const baseX = mix(egretAI.flyStart.x, egretAI.flyEnd.x, u);
        const baseZ = mix(egretAI.flyStart.z, egretAI.flyEnd.z, u);
        const baseY = mix(egretAI.flyStart.y, egretAI.flyEnd.y, u);
        const tx = baseX + loopX * env;
        const tz = baseZ + loopZ * env;
        const ty = baseY + Math.pow(env, 0.85) * 4.2;
        if (Math.hypot(tx - egretAI.x, tz - egretAI.z) > 0.002) {
          egretAI.yaw = Math.atan2(tx - egretAI.x, tz - egretAI.z);
        }
        egretAI.x = tx; egretAI.y = ty; egretAI.z = tz;
        const flap = Math.sin(t * 14.0) * 0.82 + 0.22;
        egWingL.rotation.x = flap; egWingR.rotation.x = -flap;
        egNeck.rotation.z = -0.25; egLegL.rotation.z = -0.78; egLegR.rotation.z = -0.78;
      }
    } else {
      const targetPt = egretPts[egretAI.wpIdx];
      const groundH = Math.max(curWaterY - 0.06, riverBedY(egretAI.x, egretAI.z) + 0.03);
      egretAI.y = mix(egretAI.y, groundH, Math.min(1, dt * 8));
      egWingL.rotation.x = mix(egWingL.rotation.x, Math.sin(t * 1.4) * 0.04, Math.min(1, dt * 6));
      egWingR.rotation.x = mix(egWingR.rotation.x, -Math.sin(t * 1.4) * 0.04, Math.min(1, dt * 6));
      if (egretAI.state === 'walk') {
        const dx = targetPt.x - egretAI.x, dz = targetPt.z - egretAI.z, dist = Math.hypot(dx, dz);
        if (dist < 0.15) {
          egretAI.state = 'peck'; egretAI.timer = 2.2;
          egretAI.wpIdx = (egretAI.wpIdx + 1) % egretPts.length;
        } else {
          const step = Math.min(dist, dt * 0.65);
          egretAI.x += (dx / dist) * step; egretAI.z += (dz / dist) * step;
          egretAI.yaw = Math.atan2(dx, dz);
          const s = Math.sin(t * 6.5);
          egLegL.rotation.z = s * 0.40; egLegR.rotation.z = -s * 0.40;
          egNeck.rotation.z = Math.sin(t * 6.5) * 0.08;
        }
      } else {
        const oneLeg = (egretAI.state !== 'peck');
        egLegL.rotation.z = mix(egLegL.rotation.z, oneLeg ? 1.12 : 0, Math.min(1, dt * 5));
        egLegR.rotation.z = mix(egLegR.rotation.z, 0, Math.min(1, dt * 5));
        egretAI.timer -= dt;
        if (egretAI.state === 'peck') {
          const strike = Math.sin(t * 3.6) > 0.35;
          egNeck.rotation.z = mix(egNeck.rotation.z, strike ? -0.62 : 0.04, Math.min(1, dt * 12));
          egWingL.rotation.x = mix(egWingL.rotation.x, strike ? 0.16 : 0.04, Math.min(1, dt * 6));
          egWingR.rotation.x = mix(egWingR.rotation.x, strike ? -0.16 : -0.04, Math.min(1, dt * 6));
        } else {
          egNeck.rotation.z = mix(egNeck.rotation.z, 0.16 + Math.sin(t * 1.5) * 0.05, Math.min(1, dt * 5));
          egWingL.rotation.x = mix(egWingL.rotation.x, 0.28 + Math.sin(t * 2.4) * 0.06, Math.min(1, dt * 4));
        }
        if (egretAI.timer <= 0) egretAI.state = 'walk';
      }
    }

    // 4.4) [v49 人物靠近惊扰系统] 第一人称玩家走近/涉水靠近时，白鹭、鸭子、小鸭、鱼、鸟、蜻蜓自动惊起飞走或逃离！
    const _w3Scare = window.__HIKARI_WILDLIFE_V3__;
    const _pScare = (_w3Scare && Array.isArray(_w3Scare.dynamicAgents)) ? _w3Scare.dynamicAgents.find((a) => a && a.isPlayer && a.active) : null;
    if (_pScare) {
      if (!window.__fpScareCd) window.__fpScareCd = Object.create(null);
      const _scd = window.__fpScareCd;
      const _scTmp = new T.Vector3();
      // A) 惊飞/惊走所有鸟类、白鹭、鸭子、蜻蜓、鱼群 (V3 entities)
      if (Array.isArray(_w3Scare.entities)) {
        for (const ent of _w3Scare.entities) {
          if (!ent || typeof ent.interact !== 'function') continue;
          const id = ent.id || '';
          const isEgret = id.includes('egret');
          const isDuck  = id.includes('duck');
          const isBird  = id.includes('sparrow') || id.includes('kingfisher') || id.includes('swallow') || id.includes('bird');
          const isDrag  = id.includes('dragonfly');
          const isFish  = id.includes('fish_surface') || id.includes('fish_pond');
          if (!isEgret && !isDuck && !isBird && !isDrag && !isFish) continue;
          if ((_scd[id] || 0) > t) continue;
          const rad = isEgret ? 3.8 : (isBird ? 3.8 : (isDuck ? 2.7 : (isDrag ? 2.6 : 2.5)));
          let hit = false;
          if (Array.isArray(ent.hitMembers) && ent.hitMembers.length > 0) {
            for (const hm of ent.hitMembers) {
              if (!hm || !hm.obj) continue;
              hm.obj.getWorldPosition(_scTmp);
              if (Math.hypot(_scTmp.x - _pScare.x, _scTmp.z - _pScare.z) < rad && Math.abs(_scTmp.y - _pScare.y) < 2.2) {
                hit = true;
                if (typeof hm.onHit === 'function') hm.onHit(); else ent.interact();
                break;
              }
            }
          } else {
            const info = ent.getInfo ? ent.getInfo() : null;
            let ex = 0, ey = 0, ez = 0;
            if (info && Array.isArray(info.pos)) { ex = info.pos[0]; ey = info.pos[1]; ez = info.pos[2]; }
            else if (ent.root) { ent.root.getWorldPosition(_scTmp); ex = _scTmp.x; ey = _scTmp.y; ez = _scTmp.z; }
            if (Math.hypot(ex - _pScare.x, ez - _pScare.z) < rad && Math.abs(ey - _pScare.y) < 2.4) {
              hit = true;
              ent.interact();
            }
          }
          if (hit) _scd[id] = t + (isEgret || isBird ? 4.5 : 3.2);
        }
      }
      // B) 惊飞电线大麻雀
      if (window.__heroBird && window.__heroBird.isPerched && (_scd._heroBird || 0) <= t) {
        const bp = window.__heroBird.bird.position;
        if (Math.hypot(bp.x - _pScare.x, bp.z - _pScare.z) < 4.0 && Math.abs(bp.y - _pScare.y) < 3.5) {
          window.__heroBird.scare('approach');
          _scd._heroBird = t + 5.0;
        }
      }
      // C) 惊散河道 9 条小鱼（玩家涉水靠近时触发加速逃离！）
      for (const f of riverFish) {
        if (Math.hypot(f.x - _pScare.x, f.z - _pScare.z) < 2.8 && Math.abs(f.y - _pScare.y) < 1.35) {
          f.flee = Math.max(f.flee, 1.5);
          const fa = Math.atan2(f.x - _pScare.x, f.z - _pScare.z);
          f.tx = clamp(f.x + Math.sin(fa) * 3.0, -10.5, 13.2);
          f.tz = clamp(f.z + Math.cos(fa) * 3.0, -32.6, -18.2);
        }
      }
    }

    // 4.5) 「ひかり川」河道 9 条小鱼群：主动多射线避障 + 切向防颤抖分离 + 绝不主动游上岸 + 降水位被动搁浅随机拍打 + 偶发跃出水面！
    const _rfPool = window.__surfaceFishPool || [];
    const _rfBedAt = (px, pz) => {
      const rb = (px < -5.88 && typeof window.__nwBankY === 'function')
        ? window.__nwBankY(px, pz)
        : (px > 19.45 && typeof window.__eastBankY === 'function')
          ? window.__eastBankY(px, pz)
          : riverBedY(px, pz);
      return typeof window.__riverStoneSurfaceY === 'function' ? window.__riverStoneSurfaceY(px, pz, rb) : rb;
    };
    for (const f of riverFish) {
      f.g.visible = true;
      if (f.sepCd > 0) f.sepCd = Math.max(0, f.sepCd - dt);
      const bedHere = _rfBedAt(f.x, f.z);
      const localDepth = curWaterY - bedHere;
      const isStranded = localDepth <= 0.03;

      if (isStranded) {
        f.jumpT = -1;
        f.speed = mix(f.speed, 0, Math.min(1, dt * 8));
        if (f.flopT < 0) {
          f.flopCd -= dt;
          if (f.flopCd <= 0) {
            f.flopT = 0;
            f.flopCd = 0.55 + Math.random() * 0.65;
            f.flopDir = Math.random() * TAU;
            f.flopSide = Math.random() < 0.5 ? 1 : -1;
          }
        }
        let hopY = 0, burst = 0;
        if (f.flopT >= 0) {
          f.flopT += dt / 0.42;
          if (f.flopT >= 1) {
            f.flopT = -1;
          } else {
            burst = Math.sin(f.flopT * Math.PI);
            hopY = Math.pow(burst, 1.1) * 0.055;
            const flopSpd = 0.54 * burst;
            f.x = clamp(f.x + Math.sin(f.flopDir) * flopSpd * dt, -11.5, 13.8);
            f.z = clamp(f.z + Math.cos(f.flopDir) * flopSpd * dt, -33.2, -17.5);
            f.yaw = f.flopDir + f.flopSide * Math.sin(f.flopT * TAU) * 0.55;
          }
        }
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const rOut = HK.Collide.resolveCircle({ x: f.x, z: f.z, y: f.y, r: 0.20, h: 0.20, aquatic: true });
          if (rOut.hit) { f.x = rOut.x; f.z = rOut.z; }
        }
        const curB = _rfBedAt(f.x, f.z);
        f.y = mix(f.y, curB + 0.032, Math.min(1, dt * 12));
        f.roll = mix(f.roll, f.flopSide * (1.35 - burst * 0.45), Math.min(1, dt * 12));
        f.pitch = mix(f.pitch || 0, 0, Math.min(1, dt * 10));
        f.g.position.set(f.x, f.y + hopY, f.z);
        f.g.rotation.set(f.pitch, f.yaw, f.roll);
        f.tailG.rotation.y = Math.sin(t * (burst > 0.05 ? 28.0 : 6.0) + f.ang) * (burst > 0.05 ? 0.65 : 0.25);
      } else {
        f.flopT = -1;
        f.roll = mix(f.roll, 0, Math.min(1, dt * 10));
        let targetSpd = f.spd;
        if (f.flee > 0) {
          f.flee = Math.max(0, f.flee - dt);
          targetSpd = 0.88;
          f.tx = clamp(f.x + f.fx * 0.8, -11.0, 13.5);
          f.tz = clamp(f.z + f.fz * 0.8, -32.8, -18.0);
        } else {
          f.actT = (f.actT === undefined) ? (1.5 + f.ang) : (f.actT - dt);
          if (f.actT <= 0) {
            const r = Math.random();
            f.act = r < 0.62 ? 'cruise' : (r < 0.86 ? 'pause' : 'burst');
            f.actT = f.act === 'burst' ? 1.1 : (1.8 + Math.random() * 2.4);
          }
          targetSpd = f.act === 'pause' ? 0.06 : (f.act === 'burst' ? 0.68 : f.spd);
        }
        f.speed = mix(f.speed, targetSpd, Math.min(1, dt * 5.0));

        const dx = f.tx - f.x, dz = f.tz - f.z, dist = Math.hypot(dx, dz);
        if (dist < 0.40 || (curWaterY - _rfBedAt(f.tx, f.tz)) < 0.16) {
          for (let tries = 0; tries < 10; tries++) {
            const a = Math.random() * TAU, rad = 0.22 + Math.random() * 0.78;
            const cx = clamp(f.cx + Math.cos(a) * f.rx * rad, -10.5, 13.5);
            const cz = clamp(f.cz + Math.sin(a) * f.rz * rad, -32.8, -18.0);
            const okD = (curWaterY - _rfBedAt(cx, cz)) >= 0.18;
            const okO = !(typeof HK !== 'undefined' && HK.Collide && HK.Collide.built && HK.Collide.penetration({ x: cx, z: cz, y: curWaterY - 0.25, r: 0.28, h: 0.25, aquatic: true }));
            if (okD && okO) { f.tx = cx; f.tz = cz; break; }
          }
        }
        let dirX = dx / Math.max(0.001, dist), dirZ = dz / Math.max(0.001, dist);
        // 切向+径向平滑鱼间避让（迎面相遇顺滑错身，绝不顶牛颤抖！）
        for (let pi = 0; pi < _rfPool.length; pi++) {
          const o = _rfPool[pi];
          if (o === f.poolNode) continue;
          const odx = f.x - o.x, odz = f.z - o.z, od = Math.hypot(odx, odz);
          const avoidR = f.poolNode.r + o.r + 0.42;
          if (od < avoidR && od > 0.001) {
            const w = (avoidR - od) / avoidR;
            const nx = odx / od, nz = odz / od;
            dirX += (nx * 2.4 - nz * 1.4) * w;
            dirZ += (nz * 2.4 + nx * 1.4) * w;
          }
        }
        // 前方浅滩/岸坡预判（鱼绝不会自己游向岸上搁浅！）
        const pfx = f.x + Math.sin(f.yaw) * 0.70, pfz = f.z + Math.cos(f.yaw) * 0.70;
        if ((curWaterY - _rfBedAt(pfx, pfz)) < 0.14) {
          let bestA = f.yaw + Math.PI, bestD = -9;
          for (let k = 0; k < 6; k++) {
            const ta = f.yaw + (k / 6) * TAU;
            const td = curWaterY - _rfBedAt(f.x + Math.sin(ta) * 0.9, f.z + Math.cos(ta) * 0.9);
            if (td > bestD) { bestD = td; bestA = ta; }
          }
          dirX += Math.sin(bestA) * 3.8; dirZ += Math.cos(bestA) * 3.8;
        }
        // 多射线实心障碍主动避让（木桩、桥墩、路牌、桁架、船体）
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const fHit = HK.Collide.penetration({ x: f.x + Math.sin(f.yaw) * 0.58, z: f.z + Math.cos(f.yaw) * 0.58, y: f.y, r: 0.24, h: 0.24, aquatic: true });
          if (fHit) {
            const lA = f.yaw + 0.90, rA = f.yaw - 0.90;
            const lH = HK.Collide.penetration({ x: f.x + Math.sin(lA) * 0.62, z: f.z + Math.cos(lA) * 0.62, y: f.y, r: 0.24, h: 0.24, aquatic: true });
            const rH = HK.Collide.penetration({ x: f.x + Math.sin(rA) * 0.62, z: f.z + Math.cos(rA) * 0.62, y: f.y, r: 0.24, h: 0.24, aquatic: true });
            const turnA = !lH ? lA : (!rH ? rA : f.yaw + Math.PI * 0.75);
            dirX += Math.sin(turnA) * 4.5; dirZ += Math.cos(turnA) * 4.5;
          }
        }
        const wantYaw = Math.atan2(dirX, dirZ);
        let dYaw = wantYaw - f.yaw;
        while (dYaw > Math.PI) dYaw -= TAU;
        while (dYaw < -Math.PI) dYaw += TAU;
        f.yaw += clamp(dYaw, -4.2 * dt, 4.2 * dt);

        // 避让鸭子、小鸭、白鹭与涉水玩家（含垂直重叠判定，平滑右旋绕行不颤抖）
        const _w3Rf = window.__HIKARI_WILDLIFE_V3__;
        if (_w3Rf && Array.isArray(_w3Rf.dynamicAgents)) {
          for (let ai = 0; ai < _w3Rf.dynamicAgents.length; ai++) {
            const da = _w3Rf.dynamicAgents[ai];
            if (!da || (da.isPlayer && !da.active)) continue;
            const daY = (typeof da.y === 'number') ? da.y : curWaterY;
            if (Math.abs(daY - f.y) > 0.72) continue;
            const adx = f.x - da.x, adz = f.z - da.z, ad = Math.hypot(adx, adz);
            const avR = f.poolNode.r + (da.r || 0.30) + 0.45;
            if (ad < avR && ad > 1e-4) {
              const k = (avR - ad) / avR;
              const rxN = adx / ad, rzN = adz / ad;
              dirX += (rxN * 1.7 + (-rzN) * 1.35) * k;
              dirZ += (rzN * 1.7 + ( rxN) * 1.35) * k;
            }
          }
          const _newYaw = Math.atan2(dirX, dirZ);
          let _dY2 = _newYaw - f.yaw;
          while (_dY2 > Math.PI) _dY2 -= TAU;
          while (_dY2 < -Math.PI) _dY2 += TAU;
          f.yaw += clamp(_dY2, -4.6 * dt, 4.6 * dt);
        }

        const stepSpd = Math.min(0.95, Math.max(localDepth < 0.14 ? 0.42 : 0.0, f.speed));
        const nx = clamp(f.x + Math.sin(f.yaw) * stepSpd * dt, -11.5, 13.8);
        const nz = clamp(f.z + Math.cos(f.yaw) * stepSpd * dt, -33.2, -17.5);
        const nextDepth = curWaterY - _rfBedAt(nx, nz);
        if (nextDepth >= 0.09 || (localDepth < 0.14 && nextDepth >= localDepth - 0.004)) {
          f.x = nx; f.z = nz;
        } else {
          // 刚脱离搁浅处于浅水边缘或遇到浅滩：主动向 8 方向最深处游出，绝不卡死原地！
          let bestA = f.yaw + 2.2 * dt, bestD = localDepth;
          for (let k = 0; k < 8; k++) {
            const ta = (k / 8) * TAU;
            const td = curWaterY - _rfBedAt(f.x + Math.sin(ta) * 0.65, f.z + Math.cos(ta) * 0.65);
            if (td > bestD) { bestD = td; bestA = ta; }
          }
          let dBA = bestA - f.yaw;
          while (dBA > Math.PI) dBA -= TAU;
          while (dBA < -Math.PI) dBA += TAU;
          f.yaw += clamp(dBA, -5.5 * dt, 5.5 * dt);
          if (bestD > localDepth + 0.01) {
            f.x = clamp(f.x + Math.sin(bestA) * stepSpd * 0.72 * dt, -11.5, 13.8);
            f.z = clamp(f.z + Math.cos(bestA) * stepSpd * 0.72 * dt, -33.2, -17.5);
            f.tx = clamp(f.x + Math.sin(bestA) * 1.8, -10.5, 13.2);
            f.tz = clamp(f.z + Math.cos(bestA) * 1.8, -32.6, -18.2);
          }
        }

        // v51 电影级三段式鱼跃动画（蓄力下潜加速 -> 破水起跳水花+前冲抛物线+速度切线俯仰+空中翻肚甩尾 -> 顺滑头先入水大水花）
        if (!window.__computeFishBreach) {
          window.__computeFishBreach = function(u, depthGap, jumpH, dirSign) {
            const hTot = Math.max(0.14, depthGap) + jumpH;
            if (u < 0.14) {
              const p = u / 0.14;
              return { y: -Math.sin(p * Math.PI) * 0.065, pitch: -0.44 * p, roll: Math.sin(p * Math.PI * 2) * 0.10, tailMul: 2.6, spdMul: 1.75, phase: 'prep' };
            } else if (u <= 0.86) {
              const a = (u - 0.14) / 0.72;
              const arc = 4.0 * a * (1.0 - a);
              const dy = 4.0 * (1.0 - 2.0 * a) * hTot;
              return {
                y: arc * hTot,
                pitch: -Math.atan2(dy, 1.35),
                roll: Math.sin(a * Math.PI) * 0.42 * (dirSign || 1) + Math.sin(a * Math.PI * 3.0) * 0.16,
                tailMul: a < 0.28 ? 3.0 : 1.5,
                spdMul: 1.95,
                phase: 'air'
              };
            } else {
              const q = (u - 0.86) / 0.14;
              return { y: -Math.sin(q * Math.PI) * 0.11, pitch: (1.0 - q) * 0.68, roll: (1.0 - q) * 0.18 * (dirSign || 1), tailMul: 1.8, spdMul: 1.15, phase: 'plunge' };
            }
          };
        }
        let jumpY = 0, wantPitch = 0, jumpRoll = 0, jumpTailMul = 1.0;
        if (f.jumpT >= 0) {
          f.jumpT += dt / 1.05;
          if (f.jumpT >= 1) {
            f.jumpT = -1; f._tookOff = false; f._splashedDown = false;
          } else {
            const br = window.__computeFishBreach(f.jumpT, curWaterY - f.y, f.jumpH || 0.48, f.jumpDir || 1);
            jumpY = br.y; wantPitch = br.pitch; jumpRoll = br.roll; jumpTailMul = br.tailMul;
            if (br.phase === 'air' && !f._tookOff) {
              f._tookOff = true;
              spawnShaderRipple(f.x, f.z, 0.62);
              if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(f.x, curWaterY, f.z, 7);
            }
            if (br.phase === 'plunge' && !f._splashedDown) {
              f._splashedDown = true;
              spawnShaderRipple(f.x, f.z, 0.78);
              if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(f.x, curWaterY, f.z, 10);
            }
            if (br.spdMul > 1.1) {
              const jnx = clamp(f.x + Math.sin(f.yaw) * 0.55 * br.spdMul * dt, -11.4, 13.7);
              const jnz = clamp(f.z + Math.cos(f.yaw) * 0.55 * br.spdMul * dt, -33.0, -17.6);
              if ((curWaterY - _rfBedAt(jnx, jnz)) >= 0.10) { f.x = jnx; f.z = jnz; }
            }
          }
        } else {
          f.breachCd -= dt;
          if (f.breachCd <= 0) {
            f.breachCd = 7.5 + Math.random() * 9.5;
            const noObs = !(typeof HK !== 'undefined' && HK.Collide && HK.Collide.built && HK.Collide.penetration({ x: f.x, z: f.z, y: f.y, r: 0.35, h: 0.30, aquatic: true }));
            if (localDepth >= 0.28 && f.flee <= 0 && noObs) {
              f.jumpT = 0; f._tookOff = false; f._splashedDown = false;
              f.jumpH = 0.44 + Math.random() * 0.20;
              f.jumpDir = Math.random() > 0.5 ? 1 : -1;
            }
          }
        }

        // 鱼间硬防重叠分离（若触发则顺势改向远离，不回弹颤抖，且不把游动中的鱼推上干岸）
        for (let pi = 0; pi < _rfPool.length; pi++) {
          const o = _rfPool[pi];
          if (o === f.poolNode) continue;
          const odx = f.x - o.x, odz = f.z - o.z, od = Math.hypot(odx, odz);
          const minD = f.poolNode.r + o.r;
          if (od < minD && od > 1e-4) {
            const push = (minD - od) * 0.52;
            const px = f.x + (odx / od) * push, pz = f.z + (odz / od) * push;
            if ((curWaterY - _rfBedAt(px, pz)) >= 0.08) { f.x = px; f.z = pz; }
            if (f.sepCd <= 0) {
              const awayA = Math.atan2(odx, odz) + 0.35;
              f.tx = clamp(f.x + Math.sin(awayA) * 1.4, -10.5, 13.5);
              f.tz = clamp(f.z + Math.cos(awayA) * 1.4, -32.8, -18.0);
              f.sepCd = 0.55;
            }
          }
        }
        // 鱼与鸭子/小鸭/白鹭/玩家硬分离碰撞（不推上干岸 + 顺势改向不颤抖）
        if (_w3Rf && Array.isArray(_w3Rf.dynamicAgents)) {
          for (let ai = 0; ai < _w3Rf.dynamicAgents.length; ai++) {
            const da = _w3Rf.dynamicAgents[ai];
            if (!da || (da.isPlayer && !da.active)) continue;
            const daY = (typeof da.y === 'number') ? da.y : curWaterY;
            if (Math.abs(daY - f.y) > 0.72) continue;
            const adx = f.x - da.x, adz = f.z - da.z, ad = Math.hypot(adx, adz);
            const minD = f.poolNode.r + (da.r || 0.30) + 0.04;
            if (ad < minD && ad > 1e-4) {
              const push = Math.min(0.075, (minD - ad) * 0.85);
              const px = clamp(f.x + (adx / ad) * push, -11.5, 13.8);
              const pz = clamp(f.z + (adz / ad) * push, -33.2, -17.5);
              if ((curWaterY - _rfBedAt(px, pz)) >= 0.06) { f.x = px; f.z = pz; }
              if (f.sepCd <= 0) {
                const awayA = Math.atan2(adx, adz) + 0.35;
                f.tx = clamp(f.x + Math.sin(awayA) * 1.8, -10.5, 13.2);
                f.tz = clamp(f.z + Math.cos(awayA) * 1.8, -32.6, -18.2);
                f.sepCd = 0.55;
              }
            }
          }
        }
        // 实心障碍最终硬解算（必须在鱼间分离之后，杜绝被同伴挤进路牌/木桩/桥墩碰撞盒！）
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const rOut = HK.Collide.resolveCircle({ x: f.x, z: f.z, y: f.y, r: 0.22, h: 0.22, aquatic: true });
          if (rOut.hit) {
            f.x = rOut.x; f.z = rOut.z;
            const awayA = Math.atan2(rOut.x - nx, rOut.z - nz);
            f.tx = clamp(f.x + Math.sin(awayA) * 1.5, -10.5, 13.5);
            f.tz = clamp(f.z + Math.cos(awayA) * 1.5, -32.8, -18.0);
          }
        }

        const curB = _rfBedAt(f.x, f.z);
        const minY = curB + 0.05, maxY = Math.max(minY, curWaterY - 0.06);
        const wantY = clamp(curWaterY - f.depthOff, minY, maxY);
        f.y = mix(f.y, wantY, Math.min(1, dt * 6.0));
        f.pitch = mix(f.pitch || 0, wantPitch, Math.min(1, dt * 10.0));
        f.g.position.set(f.x, f.y + Math.sin(t * 3.0 + f.ang) * 0.014 + jumpY, f.z);
        f.g.rotation.set(f.pitch, f.yaw, f.roll);
        f.tailG.rotation.y = Math.sin(t * (f.flee > 0 || f.jumpT >= 0 ? 22.0 : 9.5) + f.ang) * (f.flee > 0 || f.jumpT >= 0 ? 0.55 : 0.35);
      }
      f.poolNode.x = f.x; f.poolNode.z = f.z; f.poolNode.y = f.g.position.y;
      f.poolNode.stranded = (curWaterY - _rfBedAt(f.x, f.z)) <= 0.03;
    }
    egretG.position.set(egretAI.x, egretAI.y, egretAI.z);
    egretG.rotation.y = egretAI.yaw;
    // 白鹭在浅水中踱步/啄鱼时实时荡开水波！
    if (egretAI.state !== 'fly' && curWaterY > riverBedY(egretAI.x, egretAI.z) - 0.08) {
      egretAI.ripCD = (egretAI.ripCD || 0) - dt;
      if (egretAI.ripCD <= 0) {
        egretAI.ripCD = egretAI.state === 'peck' ? 0.48 : 0.78;
        spawnShaderRipple(egretAI.x, egretAI.z, egretAI.state === 'peck' ? 0.62 : 0.38);
      }
    }

    // 5) 木桩翠鸟俯冲捕鱼动画
    if (kfDiveT >= 0) {
      kfDiveT += dt * 1.35;
      if (kfDiveT < 0.5) {
        const u = kfDiveT / 0.5;
        kfG.position.set(mix(kfHome.x, kfHome.x + 1.35, u), mix(kfHome.y, curWaterY - 0.05, u * u), mix(kfHome.z, kfHome.z + 1.1, u));
        kfG.rotation.x = 0.85;
      } else if (kfDiveT < 1.2) {
        if (kfDiveT - dt * 1.35 < 0.5) {
          spawnShaderRipple(kfHome.x + 1.35, kfHome.z + 1.1, 1.1); spookRiverFish(kfHome.x + 1.35, kfHome.z + 1.1, 3.6);
          if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(kfHome.x + 1.35, curWaterY, kfHome.z + 1.1, 8);
        }
        const u = (kfDiveT - 0.5) / 0.7;
        kfG.position.set(mix(kfHome.x + 1.35, kfHome.x, u), mix(curWaterY, kfHome.y, Math.sqrt(u)) + Math.sin(u * Math.PI) * 0.55, mix(kfHome.z + 1.1, kfHome.z, u));
        kfG.rotation.x = -0.45 * (1 - u);
      } else {
        kfDiveT = -1; kfG.position.copy(kfHome); kfG.rotation.x = 0;
      }
    } else {
      kfG.userData.autoDiveCD = (kfG.userData.autoDiveCD === undefined) ? 7.5 : (kfG.userData.autoDiveCD - dt);
      if (kfG.userData.autoDiveCD <= 0 && curWaterY > bedY + 0.4) {
        kfG.userData.autoDiveCD = 11.0 + Math.random() * 6.0;
        kfDiveT = 0;
      } else {
        const tailBob = Math.max(0, Math.sin(t * 5.2) - 0.55) * 0.32;
        kfG.position.set(kfHome.x, kfHome.y + Math.sin(t * 2.0) * 0.012, kfHome.z);
        kfG.rotation.set(-tailBob, 0.4 + Math.sin(t * 1.3) * 0.48, 0);
      }
    }

    // 5.5) 瀑布底部飞溅水珠实时抛物线弹跳动画
    if (curWaterfallOn) {
      for (const sd of splashDrops) {
        const u = (t * 1.85 + sd.ph) % 1.0;
        sd.m.position.set(
          culX + sd.vx * u * 1.15,
          curBaseWaterY + Math.sin(u * Math.PI) * 0.34,
          curImpactZ + sd.vz * u * 1.35
        );
        sd.m.scale.setScalar(1.0 - u * 0.55);
      }
    }

    // 6) 昼夜灯光与水体夜色联动
    const nightK = clamp((1.95 - sun.intensity) / 1.35, 0, 1);

    northStreetLight1.intensity = nightK * 2.6;
    northStreetLight2.intensity = nightK * 2.6;
    WB.lampBulb.color.setHex(nightK > 0.25 ? 0xffe49c : 0xdad5c6);
    WB.busBoxGlow.color.setHex(nightK > 0.25 ? 0xfff3cc : 0xd5d2c8);
    WB.lanternGlow.color.setHex(nightK > 0.2 ? 0xffd072 : 0xcbc2ab);
  });

  // 查询河道/暗渠/地下室当前水面高度（供第一人称游泳、潜伏与水下滤镜使用）
  window.__northWaterInfo = function(x, z, curY) {
    if (z <= -15.35) return { waterY: curWaterY, inRiver: true };
    if (curY < -1.35 && x >= 7.95 && x <= 13.55 && z >= -7.25 && z <= 0.95 && basementWater.visible) {
      return { waterY: curBaseWaterY, inRiver: false };
    }
    if (curY < -1.45 && x >= culX - culR && x <= culX + culR && z < -7.25 && z > -17.45 && culvertWater.visible) {
      return { waterY: Math.min(curWaterY, culTopY - 0.08), inRiver: false };
    }
    return null;
  };

  // 第一人称与木舟/半浮自行车的实体碰撞 + 角色水波尾流 + 野生动物近距惊飞物理交互！
  let fpRipCD = 0, fpDuckCD = 0, fpEgretCD = 0;
  window.__northResolveFP = function(fp, mvx, mvz, dt, t) {
    // 1) 木质和船实体船舷碰撞（不可穿模，不登船，撞击船舷推动和船晃动并激起水波！）
    const bdx = fp.x - boatG.position.x, bdz = fp.z - boatG.position.z;
    if (Math.abs(fp.y - boatG.position.y) < 1.35 && Math.hypot(bdx, bdz) < 2.2) {
      const cy = Math.cos(-boatG.rotation.y), sy = Math.sin(-boatG.rotation.y);
      const lx = bdx * cy - bdz * sy, lz = bdx * sy + bdz * cy;
      const hx = 1.62 + fp.radius, hz = 0.56 + fp.radius;
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
        let pushLX = 0, pushLZ = 0;
        if (px < pz) pushLX = Math.sign(lx || 1) * px;
        else pushLZ = Math.sign(lz || 1) * pz;
        const c2 = Math.cos(boatG.rotation.y), s2 = Math.sin(boatG.rotation.y);
        const pushWX = pushLX * c2 - pushLZ * s2, pushWZ = pushLX * s2 + pushLZ * c2;
        fp.x += pushWX; fp.z += pushWZ;
        if (!boatState.grounded) {
          boatState.vx = clamp(boatState.vx - pushWX * 2.2 + mvx * 0.25, -1.6, 1.6);
          boatState.vz = clamp(boatState.vz - pushWZ * 2.2 + mvz * 0.25, -1.6, 1.6);
          boatState.vRock += 0.32;
          spawnShaderRipple(boatG.position.x, boatG.position.z, 0.95);
        }
      }
    }

    // 2) v52: 半浮旧自行车已交由全局 dynamicAgents.isFloatProp.onPlayerPush 统一执行真实身体碰推（支持任意水深平滑推动，不再单向顶回玩家）

    // 3) 角色涉水/游泳实时发射动态水波与飞溅水花
    const spd = Math.hypot(mvx, mvz);
    fpRipCD = Math.max(0, fpRipCD - dt);
    if (fp.z <= -15.35 && fp.y <= curWaterY + 0.15 && (spd > 0.25 || fp.inSwim) && fpRipCD <= 0) {
      fpRipCD = spd > 1.8 ? 0.22 : (spd > 0.3 ? 0.38 : 0.85);
      spawnShaderRipple(fp.x, fp.z, clamp(0.42 + spd * 0.18, 0.42, 1.10));
      if (spd > 1.4 && typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(fp.x, curWaterY, fp.z, 4);
    }

    // 4) 角色游近/走近绿头鸭与沙洲白鹭自动惊动互动
    fpDuckCD = Math.max(0, fpDuckCD - dt);
    if (fpDuckCD <= 0) {
      for (const d of duckFleet) {
        if (Math.hypot(fp.x - d.g.position.x, fp.z - d.g.position.z) < 2.6 && Math.abs(fp.y - d.g.position.y) < 1.6) {
          fpDuckCD = 4.0; triggerDucks(); break;
        }
      }
    }
    if (fp.z <= -16.5 && fp.y <= curWaterY + 0.1 && spd > 0.2) spookRiverFish(fp.x, fp.z, 3.2);
    fpEgretCD = Math.max(0, fpEgretCD - dt);
    if (fpEgretCD <= 0 && egretAI.state !== 'fly' && Math.hypot(fp.x - egretAI.x, fp.z - egretAI.z) < 3.2 && Math.abs(fp.y - egretAI.y) < 1.8) {
      fpEgretCD = 6.0; triggerEgret();
    }
  };

  // [v3.5 河滩碰撞审计补全] 将北岸新建/缺失实体统一注册进 Physics3D.staticBoxes 与动物 __northObstacles
  if (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.staticBoxes)) {
    Physics3D.staticBoxes.push(
      // [v52] 完整北岸河堤下层 concrete 挡土墙碰撞（绕开圆形排水涵管洞口 x:10.71..12.09, y:-2.95..-1.70，彻底杜绝涉水穿墙！）
      { x0:  1.90, x1: 10.71, y0: -3.95, y1: -1.32, z0: -17.38, z1: -15.55 },
      { x0: 12.09, x1: 15.25, y0: -3.95, y1: -1.32, z0: -17.38, z1: -15.55 },
      { x0: 10.71, x1: 12.09, y0: -1.68, y1: -1.32, z0: -17.38, z1: -15.55 },
      { x0: 10.71, x1: 12.09, y0: -3.95, y1: -2.98, z0: -17.38, z1: -15.55 },
      // 亲水大阶梯西侧护岸挡墙
      { x0: -7.25, x1: -5.88, y0: -3.95, y1: -0.02, z0: -15.68, z1: -15.32 },
      // 大阶梯西翼墙 & 东侧低翼墙（下层步道以下）
      { x0: -6.06, x1: -5.70, y0: -3.65, y1:  0.14, z0: -19.40, z1: -15.35 },
      { x0:  1.74, x1:  2.10, y0: -3.65, y1: -1.30, z0: -19.40, z1: -17.15 },
      // 下移后的石制系船桩 (-6.05, -18.85)
      { x0: -6.28, x1: -5.82, y0: -3.65, y1: -1.45, z0: -19.08, z1: -18.62 }
      // [v3.2 公共资产接管] 半沉轮胎 (5.15, -20.80) 与下层步道木箱/蓝水桶已改由 HKProps 显式多原语碰撞，
      // 旧手写空气墙盒已删除，杜绝双层碰撞与幽灵蓝框。
      // [v3.5 原西北水岸 4 块青苔岸石已并入可踩踏高度场，此处不再添加阻挡盒]
    );
  }
  // 补齐动物碰撞表缺失的桥墩、石系船桩、旧自行车与东段护岸前沿
  _pushObsBox(-6.05, -18.85, 0.24, 0.24, -3.70, -1.45, 'stone_bollard', false);
  _pushObsBox( 3.65, -19.25, 0.65, 0.42, -3.70, -1.35, 'sunken_bike', false);
  _pushObsBox(16.90, -25.55, 1.60, 0.60, -3.65,  4.84, 'bridge_pier_mid', false);
  _pushObsBox(16.90, -15.95, 1.85, 0.65, -3.70,  4.80, 'bridge_pier_south', false);
  _pushObsBox( 8.58, -16.45, 6.70, 0.92, -3.70, -1.25, 'east_walkway_wall', false);

  // 第一人称北侧可行走地面高度查询（v3.5 审计重构：精确覆盖金字塔拐角楼梯、西北石阶/石台、消去高程断层与透明地板）
  window.__northFloorY = function(x, z, curY) {
    // 1) 圆形排水涵管内部地面
    if (curY < -1.45 && x >= culX - culR - 0.12 && x <= culX + culR + 0.12 && z >= -17.45 && z <= -7.25) {
      return culFloorY;
    }
    // 2) 西北观景石台 (-10.30, -19.60) 与下水 6 级石阶 (z: -23.0 .. -20.3)
    if (x >= -11.73 && x <= -8.87 && z >= -20.76 && z <= -18.44) {
      return platY + 0.085;
    }
    if (z >= -23.05 && z < -20.30) {
      const sEst = clamp((-20.55 - z) / 0.44, 0, 5);
      const sxCenter = -10.55 - sEst * 0.14;
      if (Math.abs(x - sxCenter) <= 0.92) {
        return Math.max(-2.65, platY - 0.06 - Math.round(sEst) * 0.26);
      }
    }
    // 3) 西北 12 级山坡石阶 (z: -18.90 .. -12.80)
    if (z >= -18.95 && z <= -12.80) {
      const sEst = clamp((-13.10 - z) / 0.52, 0, 11);
      const sxCenter = -8.25 - (sEst / 11) * 1.65;
      if (Math.abs(x - sxCenter) <= 0.86) {
        return nwBankY(sxCenter, z) + 0.11;
      }
    }
    // 4) 西北里山与河岸草坡 + 共享可踩踏岩石球冠面（角色与动物 100% 共享同一套地形高度场）
    if (x < -5.88) {
      const nwRaw = nwBankY(x, z);
      return (typeof window.__riverStoneSurfaceY === 'function') ? window.__riverStoneSurfaceY(x, z, nwRaw) : nwRaw;
    }
    // 5) 滨河公路与人行道
    if (z >= -15.35) return 0.08;
    // 6) 中段昭和亲水大阶梯 (x: -5.88 .. 1.90, z: -19.35 .. -15.35)，返回真实阶梯高度（取消水下透明地板）
    if (x >= -5.88 && x <= 1.90 && z >= -19.35) {
      const stepIdx = clamp(Math.floor((-15.35 - z) / 0.36), 0, 10);
      return 0.04 - stepIdx * 0.30;
    }
    // 7) 东侧三角形金字塔拐角楼梯 (5 级直角三角形逐级外扩，与视觉几何 100% 一致)
    if (x > 1.90 && x <= 3.98 && z <= -15.50 && z >= -17.16 && curY > -1.75) {
      for (let i = 0; i < 5; i++) {
        const xEast = 2.28 + i * 0.42;
        const zFront = -15.71 - i * 0.36;
        const dx = (x - 1.88) / (xEast - 1.88);
        const dz = (-15.50 - z) / (-15.50 - zFront);
        if (dx >= 0 && dz >= 0 && (dx + dz) <= 1.02) {
          return 0.04 - i * 0.30;
        }
      }
    }
    // 8) 东段下层亲水步道 (实测顶面 y = -1.30)
    if (x > 1.90 && x <= 15.25 && z >= -17.38 && curY > -1.75) return -1.30;
    // 9) 东西河床交界处平滑过渡 + 河石/沙洲卵石可踩踏球冠表面
    const bedRaw = riverBedY(x, z);
    const bed = (typeof window.__riverStoneSurfaceY === 'function') ? window.__riverStoneSurfaceY(x, z, bedRaw) : bedRaw;
    if (x > 18.50 && typeof window.__eastBankY === 'function') {
      const blend = smoothstep(18.50, 19.50, x);
      return mix(bed, window.__eastBankY(x, z), blend);
    }
    return bed;
  };
})();


// =========================================================================
// [PHASE 2 - ROUND 1] 高精重构：三节编组与贴地脱轨3号车、无缝同色公路、连续网格湿地地形、阶梯石砌河堤过渡与观鸟木栈道
// =========================================================================
const eastScene = group(world, 0, 0, 0, '东侧扩展区_静态');
const eastDynamic = group(world, 0, 0, 0, '东侧扩展区_动态');
staticRoots.push(eastScene);

(function buildPhase2Round1() {
  const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const EP = {
    plaster:    toon(0xe8e0cb, { paint: 'stucco' }),
    plasterDmg: toon(0xcfc5ad, { paint: 'stucco' }),
    cedar:      toon(0x96704b, { paint: 'wood' }),
    cedarDark:  toon(0x63452b, { paint: 'wood' }),
    cedarLite:  toon(0xb48e66, { paint: 'wood' }),
    tinGreen:   toon(0x749483, { paint: 'roof' }),
    tinDark:    toon(0x557062, { paint: 'roof' }),
    tinRust:    toon(0x8f5236, { paint: 'rust', noSnow: true }),
    brickRed:   toon(0x9e5340, { paint: 'stone' }),
    brickDark:  toon(0x753b2c, { paint: 'stone' }),
    dirtYard:   toon(0xc5ad82, { paint: 'earth' }),
    dirtEdge:   toon(0xa68e66, { paint: 'earth' }),
    clover:     toon(0x6e944d, { paint: 'moss' }),
    ginkgo:     toon(0xd8bf48, { paint: 'foliage' }),
    chalkboard: toon(0x234737, { paint: 'wood' }),
    tileWhite:  toon(0xcfd3cb, { paint: 'tile' }),
    fenceWire:  toon(0x5a6362, { paint: 'metal', noSnow: true }),
    flowerW:    toon(0xf8f3e2),
    flowerY:    toon(0xf0c94d),
    flowerP:    toon(0xe496a8),
    tireRed:    toon(0xa64e44, { paint: 'metal' }),
    tireYel:    toon(0xc69d46, { paint: 'metal' }),
    tireBlu:    toon(0x4d738a, { paint: 'metal' }),
  };
  const WP = {
    ironDark:  toon(0x3a4042, { paint: 'metal', noSnow: true }),
    vine:      toon(0x4f7840, { paint: 'foliage' }),
    stone:     toon(0x969388, { paint: 'stone' }),
    stoneMoss: toon(0x748662, { paint: 'stone' }),
    rockDark:  toon(0x61605a, { paint: 'stone' }),
    woodAged:  toon(0x88694c, { paint: 'wood' }),
    woodDark:  toon(0x573f2c, { paint: 'wood' }),
    woodLight: toon(0xae8d6a, { paint: 'wood' }),
    terrain:   new T.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide }),
  };
  window.__EP = EP;
  window.__WP2 = WP;

  function sculptedRock(parent, x, y, z, sx, sy, sz, seed, mat, rotY = 0, addInk = false) {
    const geo = new T.IcosahedronGeometry(0.5, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n = 0.85 + 0.25 * Math.sin(vx * 5.2 + seed) * Math.cos(vy * 4.7 - seed * 0.7) + 0.10 * Math.sin(vz * 7.1 + seed * 1.3);
      pos.setXYZ(i, vx * sx * n, vy * sy * n, vz * sz * n);
    }
    geo.computeVertexNormals();
    const m = mesh(geo, mat, parent, true, true);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    if (addInk) outline(m, lineInk, 34);
    return m;
  }
  window.__sculptedRock2 = sculptedRock;

  // 1) 连续起伏的东岸湿地与河床高度场（彻底替代圆球绿块！精准承托脱轨第3节车厢、无缝衔接公路北缘 z=-15.35）
  function eastBankY(x, z) {
    const u = clamp((x - 19.12) / 16.38, 0, 1);
    // [v63 图4 拐角封口] 西缘向西延展 38cm 嵌入混凝土河墙内部，且 shoreZ 基线放缓至 -16.85 消除 13cm 垂直漆黑断崖！
    const westCurve = smoothstep(19.12, 22.10, x);
    const eastShoreZ = -20.35 + Math.sin(u * 3.8 + 0.4) * 0.95 - (1 - smoothstep(0.12, 0.52, u)) * 1.15;
    const shoreZ = mix(-16.85, eastShoreZ, westCurve);
    const dNorth = -15.35 - z;
    const span = Math.max(0.12, -15.35 - shoreZ);
    const t = clamp(dNorth / span, 0, 1);
    let y;
    if (dNorth <= 0.05) {
      y = 0.04;
    } else if (t < 1.0) {
      const s = t * t * (3 - 2 * t);
      y = mix(0.04, -2.28, s);
      y += Math.sin(x * 0.85 + z * 0.65) * 0.08 * Math.sin(t * Math.PI);
    } else {
      const deepT = clamp((shoreZ - z) / 4.2, 0, 1);
      y = mix(-2.28, -4.08, deepT * deepT * (3 - 2 * deepT));
      y += Math.sin(x * 0.55 - z * 0.48) * 0.08;
    }
    // 【原生 64×64 地形剧烈撕裂犁地雕刻】不规则锯齿沟壁 + 凌乱翻涌土坎 + 双轮辙，彻底告别“整洁光滑坡”！
    const dxC = x - 22.15, dzC = z + 16.10;
    const tAlong = (dxC * 0.6947 - dzC * 0.7193) / 6.05;
    const dPerp  = Math.abs(dxC * 0.7193 + dzC * 0.6947);
    if (tAlong > -0.16 && tAlong < 1.30 && dPerp < 3.25 && x > 20.05) {
      const westSafe = smoothstep(20.05, 21.15, x);
      const alongK = smoothstep(-0.16, 0.08, tAlong) * smoothstep(1.24, 0.86, tAlong) * westSafe;
      const jag = Math.sin(x * 4.9 + z * 4.3) * 0.24 + Math.cos(x * 9.7 - z * 8.1) * 0.14;
      const dEff = Math.max(0, dPerp + jag * 0.35);
      const trench = smoothstep(1.24, 0.32, dEff) * alongK;
      const rut = Math.exp(-Math.pow((dPerp - 0.56) / 0.16, 2)) * alongK;
      y -= trench * 0.42 + rut * 0.10;
      // 剧烈不均匀推挤隆起的凌乱翻土堆（高差更强、带尖锐土棱起伏！）
      const bermLat = Math.exp(-Math.pow((dEff - 1.54) / 0.46, 2)) * smoothstep(-0.02, 0.18, tAlong) * smoothstep(1.20, 0.86, tAlong);
      const rough = 0.78 + 0.48 * Math.abs(Math.sin(x * 4.1 + z * 3.7)) + 0.22 * Math.cos(x * 8.6 - z * 7.5);
      y += bermLat * 0.44 * westSafe * rough;
    }
    // [v53] 东北角小芦苇生态沙洲向模型内部收拢并平滑退水，避免外边界被硬切出干土块！
    const isletD = Math.hypot((x - 32.85) / 2.15, (z + 30.25) / 2.35);
    if (isletD < 1.15) {
      const neEdgeFade = smoothstep(35.30, 33.25, x) * smoothstep(-34.00, -31.60, z);
      const ik = smoothstep(1.15, 0.15, isletD) * neEdgeFade;
      y = Math.max(y, mix(-3.65, -2.02, ik));
    }
    return y;
  }
  window.__eastBankY = eastBankY;

  // 构建 64×64 高密连续顶点着色东岸湿地地形网格（西缘微嵌 8cm 进原河墙杜绝缝隙 + 撕裂斑驳泥土着色！）
  (function buildEastBankMesh() {
    const x0 = 19.12, x1 = 35.50, z0 = -34.20, z1 = -15.35;
    const nx = 64, nz = 64;
    const pos = [], col = [], idx = [];
    const cGrass = new T.Color(0x6d934c), cMoss = new T.Color(0x5a7f42), cDeepSoil = new T.Color(0x3f2a19), cTopSoil = new T.Color(0xa67744), cGravel = new T.Color(0x8e897b), cSand = new T.Color(0x887d68), cBed = new T.Color(0x525954), tmp = new T.Color();
    for (let iz = 0; iz <= nz; iz++) {
      const vz = mix(z0, z1, iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const vx = mix(x0, x1, ix / nx);
        const vy = eastBankY(vx, vz);
        pos.push(vx, vy, vz);
        const dxC = vx - 22.15, dzC = vz + 16.10;
        const tAlong = (dxC * 0.6947 - dzC * 0.7193) / 6.05;
        const dPerp  = Math.abs(dxC * 0.7193 + dzC * 0.6947);
        const westSafe = smoothstep(20.00, 21.10, vx);
        // 强烈撕裂斑驳噪声，打破整齐直线边界，呈现冲撞飞溅的泥土痕！
        const tearNoise = Math.sin(vx * 5.2 + vz * 4.6) * 0.42 + Math.cos(vx * 11.3 - vz * 9.1) * 0.24;
        const dJagged = dPerp + tearNoise;
        const inZone = (tAlong > -0.15 && tAlong < 1.26) ? smoothstep(-0.15, 0.06, tAlong) * smoothstep(1.26, 0.86, tAlong) * westSafe : 0;
        const deepK = inZone * smoothstep(1.55, 0.65, dJagged);
        const topK  = inZone * smoothstep(2.75, 1.45, dJagged) * smoothstep(0.85, 1.55, dJagged);
        if (vy > -1.35) {
          tmp.copy(cGrass).lerp(cMoss, smoothstep(-0.3, -1.35, vy) * 0.55);
          if (topK > 0) tmp.lerp(cTopSoil, topK * 0.94);
          if (deepK > 0) tmp.lerp(cDeepSoil, deepK * 0.98);
          if (topK > 0.25 && Math.sin(vx * 7.5 + vz * 6.8) > 0.22) tmp.lerp(cGravel, 0.38);
        } else if (vy > -2.35) {
          tmp.copy(cMoss).lerp(cSand, smoothstep(-1.35, -2.35, vy));
          if (topK > 0) tmp.lerp(cTopSoil, topK * 0.78);
          if (deepK > 0) tmp.lerp(cDeepSoil, deepK * 0.92);
        } else {
          tmp.copy(cSand).lerp(cBed, smoothstep(-2.35, -3.55, vy));
        }
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(geo, WP.terrain, eastScene, true, true);

    // 东侧(x=35.50)与北侧(z=-34.20)水下剖面土层裙边（无缝封死至 y=-4.40）
    const skPos = [], skCol = [];
    const cTop = new T.Color(0x6b5c46), cClay = new T.Color(0x55473a);
    function pushSkQuad(ax, ay, az, bx, by, bz) {
      const bot = -4.40;
      const pushV = (x, y, z, top) => {
        skPos.push(x, y, z);
        tmp.copy(top ? cTop : cClay);
        skCol.push(tmp.r, tmp.g, tmp.b);
      };
      pushV(ax, ay, az, true); pushV(ax, bot, az, false); pushV(bx, by, bz, true);
      pushV(bx, by, bz, true); pushV(ax, bot, az, false); pushV(bx, bot, bz, false);
    }
    for (let iz = 0; iz < nz; iz++) {
      const za = mix(z0, z1, iz / nz), zb = mix(z0, z1, (iz + 1) / nz);
      pushSkQuad(x1, eastBankY(x1, za), za, x1, eastBankY(x1, zb), zb);
    }
    for (let ix = 0; ix < nx; ix++) {
      const xa = mix(x0, x1, ix / nx), xb = mix(x0, x1, (ix + 1) / nx);
      pushSkQuad(xb, eastBankY(xb, z0), z0, xa, eastBankY(xa, z0), z0);
    }
    // 西缘 x=19.50 水下微断面用河床灰青色自然收口（岸坡已平滑入水，不再露棕色三角切面！）
    const cBedSk = new T.Color(0x525954);
    for (let iz = 0; iz < nz; iz++) {
      const za = mix(z0, z1, iz / nz), zb = mix(z0, z1, (iz + 1) / nz);
      const ya = eastBankY(x0, za), yb = eastBankY(x0, zb);
      const bot = -4.40;
      const pv = (x, y, z) => { skPos.push(x, y, z); skCol.push(cBedSk.r, cBedSk.g, cBedSk.b); };
      pv(x0, yb, zb); pv(x0, bot, zb); pv(x0, ya, za);
      pv(x0, ya, za); pv(x0, bot, zb); pv(x0, bot, za);
    }
    const skGeo = new T.BufferGeometry();
    skGeo.setAttribute('position', new T.Float32BufferAttribute(skPos, 3));
    skGeo.setAttribute('color', new T.Float32BufferAttribute(skCol, 3));
    skGeo.computeVertexNormals();
    mesh(skGeo, WP.terrain, eastScene, true, true);
  })();

  // [v63 图3&图4] 东岸拐角护岸块石收边 + 低水位裸露土坡生态过渡带 + 水下土坡摇曳沉水水草装饰
  (function buildV63RiverbankAndUnderwaterDecor() {
    let sd = 6319;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const shoreLeafB = foliageBuffer();
    const shorePlumeB = foliageBuffer();
    const gCols = [new T.Color(0x527b3c), new T.Color(0x668e46), new T.Color(0x7c984c), new T.Color(0x466b34), new T.Color(0x8a9a50)];
    const pCols = [new T.Color(0xe4dac0), new T.Color(0xd5c8ac), new T.Color(0xefe6cf)];
    const mCobbleA = toon(0x7d8078, { paint: 'rough' });
    const mCobbleB = toon(0x686e67, { paint: 'rough' });
    const mCobbleMoss = toon(0x5b6c52, { paint: 'rough' });
    const mDrift = toon(0x65523f, { paint: 'rough' });

    const addGrassTuft = (x, y, z, blades = 7, hMin = 0.24, hMax = 0.56) => {
      for (let b = 0; b < blades; b++) {
        const a = (b / blades) * TAU + rnd() * 0.65;
        const h = hMin + rnd() * (hMax - hMin);
        const r = 0.14 + rnd() * 0.20;
        const col = gCols[Math.floor(rnd() * gCols.length)];
        leaf(shoreLeafB, V(x, y - 0.02, z), V(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r), 0.044 + rnd() * 0.022, col, UP, 'point');
      }
    };

    const addReedClump = (x, y, z, stems = 6, hBase = 0.82) => {
      for (let k = 0; k < stems; k++) {
        const a = (k / stems) * TAU + rnd() * 0.7;
        const r = 0.04 + rnd() * 0.26;
        const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
        const sy = eastBankY(sx, sz);
        const h = hBase + rnd() * 0.56;
        const bendA = a + (rnd() - 0.5) * 0.8;
        const bend = 0.16 + rnd() * 0.20;
        const p0 = [sx, sy - 0.05, sz];
        const p1 = [sx + Math.cos(bendA) * bend * 0.35, sy + h * 0.55, sz + Math.sin(bendA) * bend * 0.35];
        const p2 = [sx + Math.cos(bendA) * bend, sy + h, sz + Math.sin(bendA) * bend];
        curve(eastScene, WP.stoneMoss, [p0, p1, p2], 0.011, 5, 4);
        const lDir = bendA + (rnd() - 0.5) * 1.2;
        const bx = sx + Math.cos(bendA) * bend * 0.22, by = sy + h * 0.38, bz = sz + Math.sin(bendA) * bend * 0.22;
        leaf(shoreLeafB, V(bx, by, bz), V(bx + Math.cos(lDir) * 0.26, by + 0.14, bz + Math.sin(lDir) * 0.26), 0.048, gCols[k % gCols.length], UP, 'point');
        if (k % 2 === 0) {
          leaf(shorePlumeB, V(p2[0], p2[1], p2[2]), V(p2[0] + Math.cos(bendA) * 0.10, p2[1] + 0.18, p2[2] + Math.sin(bendA) * 0.10), 0.056, pCols[k % pCols.length], UP, 'point');
        }
      }
    };

    // 1) 图4 东岸拐角护岸块石群（无缝封边混凝土河墙与土坡交界）
    const cornerRocks = [
      [19.62, -15.88, 0.58, 0.42, 0.52, mCobbleB],
      [19.95, -16.25, 0.64, 0.38, 0.56, mCobbleMoss],
      [19.55, -16.55, 0.52, 0.36, 0.48, mCobbleA],
      [20.38, -16.65, 0.56, 0.32, 0.46, mCobbleMoss],
      [20.15, -17.15, 0.48, 0.28, 0.44, mCobbleB],
      [19.72, -17.28, 0.44, 0.26, 0.40, mCobbleA],
      [20.85, -17.35, 0.50, 0.28, 0.42, mCobbleMoss],
    ];
    for (const [rx, rz, sx, sy, sz, mat] of cornerRocks) {
      const ry = eastBankY(rx, rz);
      const rk = ellipsoid(eastScene, mat, rx, ry + sy * 0.28, rz, sx, sy, sz);
      rk.rotation.set((rnd() - 0.5) * 0.3, rnd() * TAU, (rnd() - 0.5) * 0.25);
    }
    addReedClump(20.12, eastBankY(20.12, -16.38), -16.38, 6, 0.78);
    addReedClump(20.65, eastBankY(20.65, -16.95), -16.95, 5, 0.72);
    addGrassTuft(19.85, eastBankY(19.85, -16.05), -16.05, 9, 0.28, 0.54);

    // 2) 图3 东岸低水位裸露棕色泥坡生态过渡带（避开破木栈桥 x:27.55..30.15 与脱轨电车车体）
    const isClearEastBank = (x, z) => {
      if (x > 27.55 && x < 30.15 && z > -24.5 && z < -16.8) return false;
      const dxC = x - 22.15, dzC = z + 16.10;
      const tAlong = (dxC * 0.6947 - dzC * 0.7193) / 6.05;
      const dPerp = Math.abs(dxC * 0.7193 + dzC * 0.6947);
      if (tAlong > -0.10 && tAlong < 1.15 && dPerp < 1.45) return false;
      return true;
    };

    for (let i = 0; i < 46; i++) {
      const x = 20.6 + rnd() * 14.0;
      const z = -17.2 - rnd() * 4.5;
      if (!isClearEastBank(x, z)) continue;
      const y = eastBankY(x, z);
      if (y > -0.55 || y < -2.42) continue;
      if (y > -1.75) {
        addGrassTuft(x, y, z, 6 + Math.floor(rnd() * 5), 0.22, 0.52);
      } else {
        const rk = ellipsoid(eastScene, rnd() < 0.5 ? mCobbleA : (rnd() < 0.7 ? mCobbleB : mCobbleMoss),
          x, y + 0.04, z, 0.16 + rnd() * 0.24, 0.08 + rnd() * 0.10, 0.14 + rnd() * 0.22);
        rk.rotation.y = rnd() * TAU;
        if (rnd() < 0.45) addReedClump(x + (rnd() - 0.5) * 0.3, y, z + (rnd() - 0.5) * 0.3, 4 + Math.floor(rnd() * 3), 0.72);
      }
    }
    const driftLogs = [
      [25.60, -19.85, 1.15, 0.065, 0.42],
      [23.35, -20.55, 0.92, 0.055, -0.35],
      [31.85, -19.60, 1.05, 0.060, 0.28],
      [33.40, -20.35, 0.85, 0.050, -0.62],
    ];
    for (const [lx, lz, len, rad, yaw] of driftLogs) {
      const ly = eastBankY(lx, lz);
      const dx = Math.cos(yaw) * len * 0.5, dz = Math.sin(yaw) * len * 0.5;
      cylinder(eastScene, mDrift, [lx - dx, ly + rad * 0.35, lz - dz], [lx + dx, eastBankY(lx + dx, lz + dz) + rad * 0.35, lz + dz], rad, 6);
      addGrassTuft(lx - dx * 0.4, ly, lz - dz * 0.4, 5, 0.22, 0.44);
    }
    for (const [rx, rz] of [[31.2, -19.2], [32.6, -19.9], [33.8, -19.5], [26.2, -20.4], [24.4, -20.8], [22.4, -19.9]]) {
      addReedClump(rx, eastBankY(rx, rz), rz, 6, 0.88);
    }

    const leafMatV63 = toon(0xffffff, { vertexColors: true, side: T.DoubleSide });
    flushLeaves(shoreLeafB, leafMatV63, eastScene);
    flushLeaves(shorePlumeB, leafMatV63, eastScene, false);

    // 3) 河水下方水下土坡沉水摇曳水草 + 水下青苔卵石（贴合水下斜坡 y: -3.72..-2.50，低水位下清晰可见且绝不穿出水面！）
    const underwaterMatA = toon(0x2f6a4f, { side: T.DoubleSide });
    const underwaterMatB = toon(0x3f7c58, { side: T.DoubleSide });
    const underwaterMatC = toon(0x4f8a54, { side: T.DoubleSide });
    const subWeeds = [];
    const buildUnderwaterTuft = (parent, x, y, z, scale = 1.0) => {
      const g = group(parent, x, y - 0.02, z);
      const blades = 5 + Math.floor(rnd() * 3);
      for (let b = 0; b < blades; b++) {
        const a = (b / blades) * TAU + rnd() * 0.5;
        const h = (0.34 + rnd() * 0.26) * scale;
        const w = (0.045 + rnd() * 0.025) * scale;
        const geo = new T.PlaneGeometry(w, h, 1, 3);
        const pa = geo.attributes.position;
        for (let k = 0; k < pa.count; k++) {
          const py = pa.getY(k) + h * 0.5;
          const t = py / h;
          pa.setY(k, py);
          pa.setX(k, pa.getX(k) * (1.0 - t * 0.65));
          pa.setZ(k, Math.sin(t * 2.2) * 0.06 * scale);
        }
        geo.computeVertexNormals();
        const m = mesh(geo, b % 3 === 0 ? underwaterMatA : (b % 3 === 1 ? underwaterMatB : underwaterMatC), g, false, false);
        m.rotation.y = a;
        m.rotation.x = 0.16 + rnd() * 0.18;
      }
      g.userData.noMerge = true;
      subWeeds.push({ g, ph: rnd() * TAU, sp: 1.1 + rnd() * 0.6 });
    };

    for (let i = 0; i < 40; i++) {
      const wx = 19.8 + rnd() * 14.8;
      const wz = -20.5 - rnd() * 5.8;
      const wy = eastBankY(wx, wz);
      if (wy > -2.52 || wy < -3.72) continue;
      buildUnderwaterTuft(eastScene, wx, wy, wz, 0.85 + rnd() * 0.45);
      if (rnd() < 0.42) {
        const sr = ellipsoid(eastScene, mCobbleMoss, wx + (rnd() - 0.5) * 0.35, wy + 0.03, wz + (rnd() - 0.5) * 0.35,
          0.18 + rnd() * 0.22, 0.08 + rnd() * 0.08, 0.16 + rnd() * 0.20);
        sr.rotation.y = rnd() * TAU;
      }
    }
    for (let i = 0; i < 24; i++) {
      const wx = -14.8 + rnd() * 26.0;
      const wz = -22.2 - rnd() * 5.2;
      const wy = (wx < -5.88 && typeof window.__nwBankY === 'function') ? window.__nwBankY(wx, wz) : -3.45;
      if (wy > -2.55 || wy < -3.72) continue;
      buildUnderwaterTuft(eastScene, wx, wy, wz, 0.85 + rnd() * 0.40);
    }

    if (subWeeds.length > 0 && typeof animators !== 'undefined') {
      animators.push((t) => {
        for (let i = 0; i < subWeeds.length; i++) {
          const w = subWeeds[i];
          w.g.rotation.z = Math.sin(t * w.sp + w.ph) * 0.14 + 0.08;
          w.g.rotation.x = Math.cos(t * w.sp * 0.8 + w.ph) * 0.07;
        }
      });
    }
  })();


  // 2) 【100% 复用原 1 号车 trainG 工艺与 shards() 碎玻璃】高精昭和高架客车构造器
  function buildShowaCoach(parent, x, y, z, len, opts = {}) {
    const g = group(parent, x, y, z, opts.name || '昭和电车车厢');
    const hl = len * 0.5;
    // 车底转向架、车轮、制动气缸与电池箱（完全复刻 trainG 工艺）
    for (const bz of [-hl * 0.58, hl * 0.58]) {
      rounded(g, M.dark, 0, -1.12, bz, 1.38, 0.28, 1.48, 0.03);
      for (const wz of [-0.52, 0.52]) {
        for (const wx of [-0.54, 0.54]) {
          const wh = cylinder(g, M.rust, [wx - 0.07, -1.24, bz + wz], [wx + 0.07, -1.24, bz + wz], 0.22, 14);
          wh.rotation.z = Math.PI / 2;
        }
      }
    }
    rounded(g, M.dark,  0, -0.94, 0, 1.88, 0.14, len + 0.06, 0.03);
    rounded(g, M.steel, -0.46, -1.10,  0.15, 0.52, 0.24, 1.25, 0.03);
    rounded(g, M.dark,   0.44, -1.12, -0.35, 0.48, 0.22, 0.96, 0.03);
    cylinder(g, M.rust, [0.46, -1.10, 0.35], [0.46, -1.10, 1.05], 0.11, 10);
    // 圆角浅灰车顶 + 圆角空调箱（完全复刻 trainG）
    rounded(g, M.cold,  0, 1.08, 0, 1.76, 0.22, len - 0.06, 0.08);
    // 精细车顶空调箱（带深色凹陷散热百叶与车顶高压电缆瓷瓶；脱轨坠落车支持撞歪掀盖损毁！）
    const acSpecs = len > 4.2 ? [[-hl * 0.28, 1.62, 0], [hl * 0.42, 1.35, 1]] : ((opts.closedEndZ === -1 || opts.cabEndZ === -1) ? [[0.12, 1.18, 0]] : [[-0.42, 1.22, 1]]);
    for (const [az, al, idx] of acSpecs) {
      const acG = group(g, 0, 1.28, az);
      if (opts.crashed && idx === 0) {
        // 前部空调箱因坠桥冲击发生移位倾歪与外壳翘裂
        acG.position.set(0.12, 1.25, az - 0.10);
        acG.rotation.set(0.08, 0.26, -0.15);
      }
      rounded(acG, M.steel, 0, 0, 0, 1.02, 0.22, al, 0.04);
      box(acG, M.dark, 0, 0.115, 0, 0.78, 0.02, al - 0.22);
      for (let lz = -(al - 0.34) * 0.45; lz <= (al - 0.34) * 0.45; lz += 0.14) {
        const lv = box(acG, M.steel, 0, 0.13, lz, 0.76, 0.015, 0.035);
        if (opts.crashed && idx === 0 && Math.abs(lz) < 0.22) lv.rotation.set(0.18, 0.12, 0.22);
      }
      if (opts.crashed && idx === 0) {
        // 掀开一角的百叶盖板
        const lid = box(acG, M.cold, -0.26, 0.19, 0.24, 0.42, 0.022, 0.54, true);
        lid.rotation.set(0.24, -0.18, 0.36);
      }
    }
    if (opts.crashed) {
      // 车顶高压管严格沿空调箱外侧(x=0.66)瓷瓶支架敷设，彻底零穿空调箱！
      cylinder(g, M.rust, [0.66, 1.22, -hl * 0.72], [0.66, 1.22, -0.15], 0.016, 6);
      curve(g, M.rust, [[0.66, 1.22, -0.15], [0.72, 1.32, 0.25], [0.78, 1.18, 0.58]], 0.016, 8, 5);
      cylinder(g, M.rust, [0.66, 1.22, 0.72], [0.66, 1.22, hl * 0.65], 0.016, 6);
    } else {
      cylinder(g, M.rust, [0.66, 1.22, -hl * 0.72], [0.66, 1.22, hl * 0.45], 0.016, 6);
    }
    for (const iz of [-hl * 0.55, 0.0, hl * 0.35]) cylinder(g, M.cream, [0.66, 1.18, iz], [0.66, 1.23, iz], 0.030, 8);
    if (opts.pantograph) {
      const panto = group(g, 0, 1.20, opts.pantoZ || -hl * 0.70);
      const pH = opts.pantoH || 1.28;
      box(panto, M.dark, 0, 0.04, 0, 0.72, 0.06, 0.64);
      for (const ox of [-0.28, 0.28]) {
        cylinder(panto, M.rust,  [ox, 0.06, -0.22], [ox * 0.9, pH * 0.52, -0.58], 0.022, 6);
        cylinder(panto, M.rust,  [ox, 0.06,  0.22], [ox * 0.9, pH * 0.52,  0.58], 0.022, 6);
        cylinder(panto, M.steel, [ox * 0.9, pH * 0.52, -0.58], [ox * 0.8, pH, -0.05], 0.020, 6);
        cylinder(panto, M.steel, [ox * 0.9, pH * 0.52,  0.58], [ox * 0.8, pH,  0.05], 0.020, 6);
      }
      box(panto, M.steel, 0, pH + 0.02, 0, 0.96, 0.045, 0.18, true);
    }
    // 车身外壳（直接复用 EM.trainGreen / EM.trainCream 原版手绘质感！）
    box(g, EM.trainGreen,  0.92, -0.42, 0, 0.09, 0.90, len, true);
    box(g, EM.trainGreen, -0.92, -0.42, -hl * 0.615, 0.09, 0.90, len * 0.385, true);
    box(g, EM.trainGreen, -0.92, -0.42,  hl * 0.615, 0.09, 0.90, len * 0.385, true);
    // 敞开移门门扇（坠毁车厢的移门脱轨外撇歪挂；短车头段不重复放移门）
    const doorG = group(g, -1.00, 0, Math.max(-hl + 0.45, -1.10));
    if (len > 3.2) {
      box(doorG, EM.trainGreen, 0, -0.42, 0, 0.045, 0.88, 0.70, true);
      box(doorG, EM.trainCream, 0,  0.38, 0, 0.045, 0.70, 0.70, true);
    }
    if (opts.crashed) {
      doorG.position.set(-1.12, -0.06, -1.06);
      doorG.rotation.set(0.14, 0.24, -0.22);
      // 撞击刮擦凹痕（严格限制在车体长度内，绝不伸出车尾！）与掀起的车顶铁皮折边
      for (const [sx, sy, sz, sl, rotX] of [[0.97, -0.48, -hl * 0.22, Math.min(1.6, len * 0.44), 0.08], [-0.97, -0.52, hl * 0.26, Math.min(1.3, len * 0.36), -0.06]]) {
        const scuff = box(g, M.dark, sx, sy, sz, 0.022, 0.14, sl);
        scuff.rotation.x = rotX;
      }
      // 仅在长车厢后段保留车顶轻度翘边，短车头段不放悬空灰片
    }
    for (const sx of [-0.92, 0.92]) {
      box(g, EM.trainCream, sx, 0.86, 0, 0.09, 0.28, len, true);
      const pilZs = [-3.04, -2.02, -0.82, 0.82, 2.02, 3.04].filter(z => Math.abs(z) <= hl - 0.10);
      if (pilZs.length < 2) pilZs.push(-hl + 0.12, hl - 0.12);
      for (const pz of pilZs) {
        const pil = box(g, EM.trainCream, sx, 0.375, pz, 0.09, 0.69, 0.22, true);
        if (opts.crashed && sx > 0 && (pz === -0.82 || pz === -2.02)) {
          pil.rotation.z = 0.16;
          pil.position.x -= 0.05;
        }
      }
    }
    // 直接复用原场景内置 shards() 碎玻璃函数（按车厢段长度自适应裁剪，杜绝短折弯段玻璃超出车尾！）
    for (const wz of [-2.53, -1.42, 1.42, 2.53].filter(z => Math.abs(z) <= hl - 0.45)) {
      const wg = group(g, -0.905, 0.375, wz);
      wg.rotation.y = -Math.PI / 2;
      shards(wg, 0, 0, 0, 0.82, 0.62);
    }
    for (const wz of [-2.53, -1.42, 0, 1.42, 2.53].filter(z => Math.abs(z) <= hl - 0.45)) {
      const wge = group(g, 0.905, 0.375, wz);
      wge.rotation.y = Math.PI / 2;
      shards(wge, 0, 0, 0, wz === 0 ? Math.min(1.34, len * 0.42) : 0.82, 0.62);
    }
    // 前后端墙（中央留 0.78m 真中空贯通门洞，驾驶室端面不画宽侧板，彻底杜绝遮挡车窗与Z-fighting！）
    for (const ez of [-hl, hl]) {
      const isCabEnd = !!(opts.cabEndZ && Math.sign(ez) === opts.cabEndZ);
      box(g, EM.trainGreen, -0.68, -0.42, ez, 0.58, 0.90, 0.10, true);
      box(g, EM.trainGreen,  0.68, -0.42, ez, 0.58, 0.90, 0.10, true);
      if (!isCabEnd) {
        box(g, EM.trainCream, -0.68, 0.515, ez, 0.58, 0.97, 0.10, true);
        box(g, EM.trainCream,  0.68, 0.515, ez, 0.58, 0.97, 0.10, true);
        box(g, EM.trainCream,  0,     0.88, ez, 0.80, 0.24, 0.10, true);
      }
      if (opts.closedEndZ && Math.sign(ez) === opts.closedEndZ) {
        box(g, EM.trainGreen, 0, -0.42, ez, 0.78, 0.90, 0.08, true);
        box(g, EM.trainCream, 0,  0.38, ez, 0.78, 0.72, 0.08, true);
      }
      if (isCabEnd) {
        // 【① 尾车真实昭和驾驶室车头正脸】左右窄角柱 + 中立柱 + 真中空双破窗（零遮挡、零重叠闪面！）
        const sgn = Math.sign(ez);
        box(g, EM.trainGreen, 0, -0.42, ez, 0.80, 0.90, 0.10, true);
        box(g, EM.trainCream, -0.87, 0.37, ez, 0.18, 0.68, 0.10, true);
        box(g, EM.trainCream,  0.87, 0.37, ez, 0.18, 0.68, 0.10, true);
        box(g, EM.trainCream,  0,    0.37, ez, 0.22, 0.68, 0.10, true);
        box(g, EM.trainCream,  0,    0.85, ez, 1.92, 0.30, 0.10, true);
        box(g, EM.trainCream,  0,    0.05, ez, 1.92, 0.08, 0.10, true);
        for (const wx of [-0.46, 0.46]) {
          // [v52] 橡胶窗框四边严格错位消重叠：横框略凸出车头奶油面(ez±0.050)，竖框净高 0.53 严嵌横框之间，彻底杜绝车窗角与框面 Z-fighting 闪烁！
          box(g, M.dark, wx, 0.66, ez + sgn * 0.044, 0.68, 0.05, 0.036);
          box(g, M.dark, wx, 0.08, ez + sgn * 0.044, 0.68, 0.05, 0.036);
          box(g, M.dark, wx - 0.315, 0.37, ez + sgn * 0.042, 0.05, 0.53, 0.032);
          box(g, M.dark, wx + 0.315, 0.37, ez + sgn * 0.042, 0.05, 0.53, 0.032);
          const fwg = group(g, wx, 0.37, ez + sgn * 0.004);
          if (sgn < 0) fwg.rotation.y = Math.PI;
          shards(fwg, 0, 0, 0, 0.57, 0.51);
          // 歪斜生锈雨刷（外移至窗框外侧，绝不穿模闪烁）
          cylinder(g, M.dark, [wx - 0.12, 0.10, ez + sgn * 0.074], [wx + (wx < 0 ? 0.18 : 0.05), 0.44, ez + sgn * 0.082], 0.012, 5);
        }
        // 顶部昭和方向幕牌「ひかり坂」
        box(g, M.dark, 0, 0.84, ez + sgn * 0.05, 0.78, 0.22, 0.04);
        const destPl = plaque(g, 0.70, 0.17, 0, 0.84, ez + sgn * 0.076, vintagePrint('ひかり坂', '', '#233834', '#ece4cc', false, 160, 44));
        if (sgn < 0) destPl.rotation.y = Math.PI;
        // 双大圆昭和前照灯（右侧一盏撞歪！）+ 红尾灯点
        for (const [hx, skewed] of [[-0.50, false], [0.50, true]]) {
          const hlG = group(g, hx, -0.34, ez + sgn * 0.07);
          if (skewed) hlG.rotation.set(0.22, 0.18, -0.15);
          const rim = cylinder(hlG, M.steel, [0, 0, -0.04], [0, 0, 0.06], 0.145, 14);
          rim.rotation.x = Math.PI / 2;
          const lens = cylinder(hlG, M.cream, [0, 0, 0.01], [0, 0, 0.075], 0.112, 14);
          lens.rotation.x = Math.PI / 2;
          // 下方小红尾灯
          const tl = cylinder(g, M.red, [hx * 1.38, -0.58, ez + sgn * 0.04], [hx * 1.38, -0.58, ez + sgn * 0.08], 0.042, 10);
          tl.rotation.x = Math.PI / 2;
        }
        // 车头两侧不锈钢竖扶手 + 驾驶台内部控制台
        for (const gx of [-0.84, 0.84]) cylinder(g, M.steel, [gx, -0.52, ez + sgn * 0.06], [gx, 0.42, ez + sgn * 0.06], 0.014, 5);
        box(g, M.dark, 0, -0.18, ez - sgn * 0.24, 1.36, 0.34, 0.32, true);
      }
    }
    // 车厢精细内部：拼接木条地板 + 绿绒座垫/靠背/金属扶手档板 + 竖向立柱 + 网格式行李架 + 密排吊革 + 顶灯 + 坠毁散落物
    for (let i = -3; i <= 3; i++) box(g, i % 2 ? M.oak : EM.darkWood, i * 0.22, -0.865, 0, 0.20, 0.015, len - 0.14);
    box(g, M.dust, 0, -0.855, 0, 0.56, 0.012, len - 0.80);
    // 座椅金属底座箱 + 绿绒座垫 + 靠背（两侧对称补全西侧靠背！）
    box(g, M.steel,       0.64, -0.74, 0,     0.38, 0.22, len - 1.20);
    box(g, EM.trainSeat,  0.62, -0.58, 0,     0.44, 0.14, len - 1.15, true);
    box(g, EM.trainSeat,  0.80, -0.26, 0,     0.12, 0.46, len - 1.15);
    const seatSpan = Math.min(2.00, Math.max(0.65, hl - 0.85));
    const seatZ = hl - seatSpan * 0.5 - 0.15;
    for (const wz of (len > 4.2 ? [-seatZ, seatZ] : [seatZ])) {
      box(g, M.steel,      -0.64, -0.74, wz, 0.38, 0.22, seatSpan);
      box(g, EM.trainSeat, -0.62, -0.58, wz, 0.44, 0.14, seatSpan + 0.04, true);
      box(g, EM.trainSeat, -0.80, -0.26, wz, 0.12, 0.46, seatSpan + 0.04);
    }
    // 门边不锈钢竖向扶手立柱 + 座椅端头弧形挡板
    const poleZ = Math.min(0.82, hl - 0.35);
    for (const [px, pz] of [[-0.46, -poleZ], [-0.46, poleZ], [0.46, -poleZ], [0.46, poleZ]]) {
      cylinder(g, M.steel, [px, -0.86, pz], [px, 0.94, pz], 0.022, 8);
      cylinder(g, M.steel, [px, -0.32, pz], [px * 1.72, -0.32, pz], 0.018, 6);
    }
    // 车顶双列拉手横杆 + 密集昭和吊革（脱轨倾斜车厢的吊革顺着重力自然前斜！）
    const strapTiltZ = opts.crashed ? -0.28 : 0;
    const strapLim = Math.max(0.4, hl - 0.48);
    for (const sx of [-0.40, 0.40]) {
      cylinder(g, M.steel, [sx, 0.78, -strapLim], [sx, 0.78, strapLim], 0.018, 6);
      for (const hz of [-strapLim * 0.85, 0, strapLim * 0.85]) cylinder(g, M.steel, [sx, 0.78, hz], [sx, 0.98, hz], 0.012, 5);
      for (let sz = -strapLim + 0.1; sz <= strapLim - 0.1; sz += 0.52) {
        const dz = Math.sin(strapTiltZ) * 0.20, dy = Math.cos(strapTiltZ) * 0.20;
        cylinder(g, M.cream, [sx, 0.78, sz], [sx, 0.78 - dy, sz + dz], 0.009, 4);
        const tr = torus(g, M.cream, sx, 0.78 - dy - 0.05, sz + dz * 1.2, 0.054, 0.011, 8);
        tr.rotation.y = Math.PI / 2;
      }
    }
    // 双侧不锈钢管式行李架（纵杆 + 支撑托架）
    const rackLim = Math.max(0.35, hl - 0.52);
    for (const sx of [-0.70, 0.70]) {
      for (const ox of [-0.12, 0.0, 0.12]) cylinder(g, M.steel, [sx + ox, 0.66, -rackLim], [sx + ox, 0.66, rackLim], 0.011, 5);
      for (const bz of [-rackLim * 0.8, 0, rackLim * 0.8]) cylinder(g, M.steel, [sx * 1.26, 0.56, bz], [sx * 0.84, 0.66, bz], 0.012, 5);
    }
    // 车顶内部荧光灯罩与中吊广告牌（脱轨车厢中间一盏灯管扯断斜吊！）
    for (const [lz, brokenLamp] of [[-hl * 0.48, false], [0.0, !!opts.crashed], [hl * 0.48, false]]) {
      if (Math.abs(lz) > hl - 0.45 && lz !== 0) continue;
      const lm = box(g, M.cream, 0, 0.95, lz, 0.18, 0.04, Math.min(0.86, len * 0.30));
      if (brokenLamp) {
        lm.position.set(0.08, 0.64, lz - 0.10);
        lm.rotation.set(0.46, 0.18, -0.35);
        cylinder(g, M.dark, [0, 0.96, lz + 0.28], [0.04, 0.78, lz + 0.20], 0.008, 4);
      }
    }
    // 车厢上方旧线路图/广告框
    for (const az of [-hl * 0.45, hl * 0.45]) {
      box(g, M.paper,  0.86, 0.79, az, 0.015, 0.15, 0.56);
      box(g, M.paper, -0.86, 0.79, az, 0.015, 0.15, 0.56);
    }
    if (hl > 1.4) {
      rounded(g, EM.darkWood, 0.68, 0.76, -hl * 0.42, 0.28, 0.20, 0.44, 0.025);
      cylinder(g, M.yellow, [0.22, -0.84, -0.45], [0.46, -0.28, -0.15], 0.018, 6);
    }
    if (opts.crashed) {
      // 坠毁3号车内部高密度叙事细节：震落的绿绒座垫、倾翻行李箱、散落旧报纸与低端淤泥！
      const looseSeat = box(g, EM.trainSeat, -0.05, -0.78, -0.20, 0.44, 0.13, 0.96, true);
      looseSeat.rotation.set(0.06, 0.42, 0.14);
      const bag = rounded(g, M.rust, 0.16, -0.75, Math.min(0.82, hl - 0.45), 0.36, 0.20, 0.46, 0.03);
      bag.rotation.set(0.12, -0.58, 0.18);
      for (const [px, pz, ry] of [[-0.14, 0.35, 0.5], [0.18, -0.55, 1.3], [-0.08, 0.85, -0.7]]) {
        if (Math.abs(pz) > hl - 0.25) continue;
        const np = box(g, M.paper, px, -0.848, pz, 0.24, 0.008, 0.32);
        np.rotation.y = ry;
      }
      if (opts.closedEndZ === -1) {
        // 扎水前段低端(-Z)浸水淤泥薄层
        box(g, M.soil, 0, -0.85, -hl * 0.42, 1.44, 0.025, hl * 0.95);
      } else {
        // 后段高端(+hl)扯断的贯通橡胶残片、折断车钩与垂落制动软管（与2号车断开的断裂面！）
        box(g, M.dark, -0.42, 0.02, hl + 0.08, 0.09, 1.58, 0.22, true);
        const tornB = box(g, M.dark, 0.42, -0.08, hl + 0.12, 0.09, 1.32, 0.26, true);
        tornB.rotation.set(0.16, -0.18, 0.12);
        const tornTop = box(g, M.dark, 0.02, 0.80, hl + 0.10, 0.90, 0.09, 0.24, true);
        tornTop.rotation.z = -0.14;
        cylinder(g, WP.ironDark, [0, -1.00, hl], [0.06, -1.08, hl + 0.38], 0.080, 8);
        for (const hx of [-0.28, 0.28]) {
          curve(g, M.dark, [[hx, -1.02, hl], [hx * 1.15, -1.32, hl + 0.18], [hx * 0.9, -1.52, hl + 0.06]], 0.022, 8, 5);
        }
      }
    }
    if (opts.vines) {
      const cvBuf = foliageBuffer();
      const cvCols = [new T.Color(0x527a3e), new T.Color(0x6b9248), new T.Color(0x84a454)];
      for (const [vx, vy, vz, r] of opts.vines) {
        for (let k = 0; k < 7; k++) {
          const a = k * 1.15 + vx * 4 + vz;
          const orig = V(vx + Math.cos(a) * r * 0.25, vy, vz + Math.sin(a) * r * 0.25);
          const tip  = V(orig.x + Math.cos(a) * r * 0.55, vy + 0.04 + (k % 3) * 0.025, orig.z + Math.sin(a) * r * 0.55);
          leaf(cvBuf, orig, tip, 0.068, cvCols[k % 3], UP, 'ivy');
        }
      }
      flushLeaves(cvBuf, leafM, g);
    }
    return g;
  }

  // 【第1批精修 #1~#8】基于 trainG 真实世界矩阵精确反算 1号车尾端面，让2号车左端拱起与1号车尾严丝合缝对接！
  trainG.updateMatrixWorld(true);
  const c1RearCenter = V(0, 0, -3.12).applyMatrix4(trainG.matrixWorld);
  // 2号车前端(+Z)紧接在1号车尾后方 0.56m 处，横向与高度严格对齐 c1RearCenter！
  const c2Front = new T.Vector3(c1RearCenter.x, c1RearCenter.y - 0.02, c1RearCenter.z - 0.56);
  const c2Back  = new T.Vector3(16.90, 6.52, -8.52); // 后端车轮稳落 y=5.42m 铁轨
  const c2Len   = c2Front.distanceTo(c2Back);
  const c2Mid   = c2Front.clone().add(c2Back).multiplyScalar(0.5);

  const car2 = buildShowaCoach(eastScene, c2Mid.x, c2Mid.y, c2Mid.z, c2Len, {
    name: '高架第2节左端拱起中段车厢',
    pantograph: true,
    pantoZ: -2.15,
    pantoH: 1.36,
    vines: [[0.72, 1.18, 0.35, 0.24], [-0.72, 1.18, -1.65, 0.22]],
  });
  // 让 car2 的 +Z 轴严格指向 c2Front（与 1 号车尾无缝对齐），并过渡一半侧倾角消除八字错位！
  const c2Mat = new T.Matrix4().lookAt(c2Front, c2Back, new T.Vector3(0, 1, 0)); // +Z 精准指向 c2Front (1号车尾)，彻底根除黑墙捅穿2号车！
  car2.quaternion.setFromRotationMatrix(c2Mat);
  car2.rotateZ(-0.018);
  car2.updateMatrixWorld(true);
  // 为 2 号车前端贯通门洞补齐立体金属门框包边（#8）
  const c2HalfL = c2Len * 0.5;
  box(car2, M.dark, -0.41, -0.05, c2HalfL - 0.02, 0.07, 1.66, 0.14, true);
  box(car2, M.dark,  0.41, -0.05, c2HalfL - 0.02, 0.07, 1.66, 0.14, true);
  box(car2, M.dark,  0.00,  0.77, c2HalfL - 0.02, 0.89, 0.07, 0.14, true);

  // 【连续封闭真中空波纹贯通幌（#1/#2/#3/#6）】：直接用两车端面真实世界顶点插值生成四面严密封闭的橡胶风挡蒙皮 + 外侧5道波纹折棱 + 底部车钩软管（#7）！
  (function buildSeamlessGangway() {
    const hw = 0.48, yBot = -0.89, yTop = 0.86;
    // 端点深入两车端墙各 0.08m，彻底杜绝任何角度的缝隙与漏光！
    const z1 = -3.06, z2 = c2HalfL - 0.08;
    const nSeg = 10; // 10段细密波纹折皱
    const ringPts = (f) => {
      // 在 1 号车尾与 2 号车头之间平滑插值，并叠加上下左右交替起伏的真实手风琴橡胶波纹！
      const pleat = Math.sin(f * Math.PI * nSeg) * 0.042;
      const w = hw + pleat, yt = yTop + pleat * 0.6;
      const p1 = (lx, ly) => V(lx, ly, z1).applyMatrix4(trainG.matrixWorld);
      const p2 = (lx, ly) => V(lx, ly, z2).applyMatrix4(car2.matrixWorld);
      const lerpP = (lx, ly) => p1(lx, ly).lerp(p2(lx, ly), f);
      return [
        lerpP(-w, yBot), // 0: 左下
        lerpP(-w, yt),   // 1: 左上
        lerpP( w, yt),   // 2: 右上
        lerpP( w, yBot), // 3: 右下
      ];
    };
    const pos = [], idx = [];
    const rings = [];
    for (let i = 0; i <= nSeg; i++) rings.push(ringPts(i / nSeg));
    // 构建四面连续封闭中空风挡壳体（左壁、顶棚、右壁、底托板）——双面渲染零透光！
    for (let i = 0; i <= nSeg; i++) {
      for (let k = 0; k < 4; k++) pos.push(rings[i][k].x, rings[i][k].y, rings[i][k].z);
    }
    for (let i = 0; i < nSeg; i++) {
      const a = i * 4, b = (i + 1) * 4;
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        idx.push(a + k, b + k, a + kn, a + kn, b + k, b + kn);
      }
    }
    const bwGeo = new T.BufferGeometry();
    bwGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    bwGeo.setIndex(idx);
    bwGeo.computeVertexNormals();
    const bellowsMat = new T.MeshToonMaterial({ color: 0x3b4847, gradientMap: toonRamp, side: T.DoubleSide });
    mesh(bwGeo, bellowsMat, eastScene, true, true);
    // 6 道清晰立体外凸手风琴橡胶折棱（亮灰/深炭交替，强光影层次，告别纯黑平板块！）
    const ribLiteMat = new T.MeshToonMaterial({ color: 0x566462, gradientMap: toonRamp });
    const ribDarkMat = new T.MeshToonMaterial({ color: 0x252f2e, gradientMap: toonRamp });
    for (let r = 1; r < nSeg; r++) {
      const f = r / nSeg;
      const rm = (r % 2 === 1) ? ribLiteMat : ribDarkMat;
      const p1 = (lx, ly) => V(lx, ly, z1).applyMatrix4(trainG.matrixWorld);
      const p2 = (lx, ly) => V(lx, ly, z2).applyMatrix4(car2.matrixWorld);
      const lp = (lx, ly) => p1(lx, ly).lerp(p2(lx, ly), f);
      const rw = hw + (r % 2 === 1 ? 0.055 : 0.018), ryt = yTop + (r % 2 === 1 ? 0.045 : 0.015);
      const aL = lp(-rw, yBot), bL = lp(-rw, ryt), bR = lp(rw, ryt), aR = lp(rw, yBot);
      cylinder(eastScene, rm, [aL.x, aL.y, aL.z], [bL.x, bL.y, bL.z], 0.026, 6);
      cylinder(eastScene, rm, [bL.x, bL.y, bL.z], [bR.x, bR.y, bR.z], 0.028, 6);
      cylinder(eastScene, rm, [bR.x, bR.y, bR.z], [aR.x, aR.y, aR.z], 0.026, 6);
    }
    // 贯通幌两侧跨车高压跳线电缆 + 端墙金属竖扶手
    for (const sx of [-0.66, 0.66]) {
      const j1 = V(sx, 0.28, -3.14).applyMatrix4(trainG.matrixWorld);
      const j2 = V(sx, 0.28, c2HalfL - 0.02).applyMatrix4(car2.matrixWorld);
      const jm = j1.clone().add(j2).multiplyScalar(0.5); jm.y -= 0.22;
      curve(eastScene, M.dark, [[j1.x, j1.y, j1.z], [jm.x, jm.y, jm.z], [j2.x, j2.y, j2.z]], 0.018, 10, 5);
      // 两车端墙金属竖扶手
      const g1b = V(sx * 1.12, -0.35, -3.18).applyMatrix4(trainG.matrixWorld);
      const g1t = V(sx * 1.12,  0.55, -3.18).applyMatrix4(trainG.matrixWorld);
      cylinder(eastScene, M.steel, [g1b.x, g1b.y, g1b.z], [g1t.x, g1t.y, g1t.z], 0.014, 5);
      const g2b = V(sx * 1.12, -0.35, c2HalfL + 0.02).applyMatrix4(car2.matrixWorld);
      const g2t = V(sx * 1.12,  0.55, c2HalfL + 0.02).applyMatrix4(car2.matrixWorld);
      cylinder(eastScene, M.steel, [g2b.x, g2b.y, g2b.z], [g2t.x, g2t.y, g2t.z], 0.014, 5);
    }

    // 内部无缝拼接防滑金属渡板（紧贴两车木地板 y=-0.86，零悬空漏光！）
    const fp1L = V(-0.42, -0.85, z1).applyMatrix4(trainG.matrixWorld);
    const fp1R = V( 0.42, -0.85, z1).applyMatrix4(trainG.matrixWorld);
    const fp2L = V(-0.42, -0.85, z2).applyMatrix4(car2.matrixWorld);
    const fp2R = V( 0.42, -0.85, z2).applyMatrix4(car2.matrixWorld);
    const fpGeo = new T.BufferGeometry();
    fpGeo.setAttribute('position', new T.Float32BufferAttribute([
      fp1L.x, fp1L.y, fp1L.z, fp1R.x, fp1R.y, fp1R.z, fp2R.x, fp2R.y, fp2R.z,
      fp1L.x, fp1L.y, fp1L.z, fp2R.x, fp2R.y, fp2R.z, fp2L.x, fp2L.y, fp2L.z,
    ], 3));
    fpGeo.computeVertexNormals();
    mesh(fpGeo, M.steel, eastScene, false, true);

    // 底部密连式车钩（連結器）+ 两侧下垂制动空气软管（#7）
    const cp1 = V(0, -1.02, -3.08).applyMatrix4(trainG.matrixWorld);
    const cp2 = V(0, -1.02, z2).applyMatrix4(car2.matrixWorld);
    const cpMid = cp1.clone().add(cp2).multiplyScalar(0.5);
    cylinder(eastScene, WP.ironDark, [cp1.x, cp1.y, cp1.z], [cp2.x, cp2.y, cp2.z], 0.085, 8);
    box(eastScene, M.dark, cpMid.x, cpMid.y, cpMid.z, 0.28, 0.22, 0.24, true); // 车钩钩头
    for (const sx of [-0.30, 0.30]) {
      const h1 = V(sx, -1.04, -3.10).applyMatrix4(trainG.matrixWorld);
      const h2 = V(sx, -1.04, z2).applyMatrix4(car2.matrixWorld);
      const hm = h1.clone().add(h2).multiplyScalar(0.5); hm.y -= 0.24;
      curve(eastScene, M.dark, [[h1.x, h1.y, h1.z], [hm.x, hm.y, hm.z], [h2.x, h2.y, h2.z]], 0.022, 10, 5);
    }
    window.__couplingAudit = {
      c1RearY: Number(c1RearCenter.y.toFixed(3)),
      c2FrontY: Number(c2Front.y.toFixed(3)),
      gapZ: Number(Math.abs(c1RearCenter.z - c2Front.z).toFixed(3)),
      c2Len: Number(c2Len.toFixed(3)),
      gangwaySpanM: Number(V(0, 0, z1).applyMatrix4(trainG.matrixWorld).distanceTo(V(0, 0, z2).applyMatrix4(car2.matrixWorld)).toFixed(3)),
    };
  })();

  // 第3节脱轨坠落尾车（整体东移 1.6m 至实心宽岸坡 + 零浮空纸片折弯缝 + 精细车底机械 + 带花藤蔓 + 垂落断缆 + 入水水际泡沫！）
  const pTop = new T.Vector3(22.15, eastBankY(22.15, -16.10), -16.10);
  const pBot = new T.Vector3(26.35, eastBankY(26.35, -20.45), -20.45);
  const cMid = pTop.clone().add(pBot).multiplyScalar(0.5);
  const car3 = group(eastScene, cMid.x, cMid.y + 0.96, cMid.z, '可进入折弯脱轨第3节尾车');
  const mRot = new T.Matrix4().lookAt(pTop, pBot, new T.Vector3(0, 1, 0));
  car3.quaternion.setFromRotationMatrix(mRot);
  car3.rotateZ(0.08);

  // 1) 后/中段主车体（补齐撞歪塌陷的昭和受电弓/车顶线缆架，保持第一人称敞开门可步入）
  const rearSec = buildShowaCoach(car3, 0, 0, 1.30, 3.72, {
    name: '3号车后段主车体',
    crashed: true,
    vines: [[0.72, 1.18, 0.45, 0.28]],
  });
  // 撞歪半塌陷的车顶受电弓（线缆架），与 1/2 号车工艺完全统一！
  // 后段空调箱已前移至 z=-0.42(后端 +0.19)，受电弓稳坐于 z=1.10(前端 +0.78)，保持 0.59m 清晰净空、零穿模！
  const c3Panto = group(rearSec, 0.02, 1.19, 1.10, '3号车独立车顶受电弓');
  c3Panto.rotation.set(-0.10, 0.10, 0.14);
  box(c3Panto, M.dark, 0, 0.04, 0, 0.72, 0.06, 0.64);
  for (const ix of [-0.28, 0.28]) for (const iz of [-0.22, 0.22]) {
    cylinder(c3Panto, M.cream, [ix, 0.01, iz], [ix, 0.09, iz], 0.036, 8);
  }
  const pH3 = 0.72; // 坠落冲击后压塌半折的高度
  for (const ox of [-0.28, 0.28]) {
    cylinder(c3Panto, M.rust,  [ox, 0.07, -0.20], [ox * 0.92, pH3 * 0.56, -0.52], 0.020, 6);
    cylinder(c3Panto, M.rust,  [ox, 0.07,  0.20], [ox * 0.92, pH3 * 0.52,  0.46], 0.020, 6);
    cylinder(c3Panto, M.steel, [ox * 0.92, pH3 * 0.56, -0.52], [ox * 0.80, pH3, -0.06], 0.018, 6);
    cylinder(c3Panto, M.steel, [ox * 0.92, pH3 * 0.52,  0.46], [ox * 0.80, pH3,  0.04], 0.018, 6);
  }
  const c3Shoe = box(c3Panto, M.steel, 0, pH3 + 0.02, 0, 0.94, 0.045, 0.18, true);
  c3Shoe.rotation.z = -0.16;
  // 歪挂移门补齐金属把手、密封胶条与踏板落叶/旧报纸
  box(rearSec, M.steel, -1.16, 0.06, -0.78, 0.03, 0.22, 0.04);
  box(rearSec, M.dark,  -1.12, 0.02, -0.70, 0.05, 1.56, 0.03);
  box(rearSec, M.paper, -0.86, -0.84, 0.12, 0.26, 0.008, 0.32).rotation.y = 0.6;
  // 2) 前段真实折弯车头（向下折弯 15° + 侧扭 6°）
  const bucklePivot = group(car3, 0, -0.04, -0.55, '3号车折弯前段铰点');
  bucklePivot.rotation.set(0.26, 0.10, -0.09);
  const frontSec = buildShowaCoach(bucklePivot, 0, -0.02, -1.28, 2.56, {
    name: '3号车折弯前段车头',
    cabEndZ: -1, // 完整复刻昭和电车双向编组尾车驾驶室车头正脸！
    crashed: true,
    vines: [[-0.68, 1.16, -0.45, 0.26]],
  });
  frontSec.scale.set(0.95, 0.93, 1.0);
  const bentBumper = box(frontSec, M.dark, 0.04, -0.84, -1.36, 1.74, 0.18, 0.22, true);
  bentBumper.rotation.set(0.18, -0.14, 0.12);
  // 车底外露扭曲转向架细节（螺旋减震弹簧 + 悬垂断风管，拉近可见机械质感！）
  for (const [sx, sz] of [[-0.62, 0.45], [-0.62, 1.95], [0.62, 0.45]]) {
    cylinder(rearSec, M.rust, [sx, -1.22, sz], [sx, -0.96, sz], 0.075, 8);
    torus(rearSec, WP.ironDark, sx, -1.10, sz, 0.078, 0.015, 8).rotation.x = Math.PI / 2;
  }
  curve(rearSec, M.dark, [[-0.55, -1.04, 0.25], [-0.72, -1.32, -0.05], [-0.58, -1.48, -0.25]], 0.020, 7, 5);
  // 3) 中段折弯处精修（彻底删掉浮空薄纸片！保留深色撕裂内凹槽 + 4 根弯曲钢肋 + 垂落内部电线束 + 绽放小花的常春藤蔓！）
  const tearG = group(car3, 0, 0, -0.55);
  box(tearG, M.dark, 0, 1.01, 0, 1.56, 0.15, 0.42);
  for (const [rz, ry] of [[-0.15, 0.06], [-0.04, -0.05], [0.07, 0.08], [0.17, -0.04]]) {
    curve(tearG, M.rust, [[-0.82, 0.96, rz], [0.0, 0.85 + ry, rz * 0.8], [0.82, 0.98, rz]], 0.026, 7, 5);
  }
  // 折弯裂缝垂出的细黑/红内部电线束
  curve(tearG, M.dark,  [[-0.32, 0.94, 0.05], [-0.26, 0.62, 0.14], [-0.18, 0.44, 0.06]], 0.010, 7, 4);
  curve(tearG, M.rust,  [[ 0.28, 0.94, -0.04], [ 0.36, 0.66, -0.10], [ 0.42, 0.48, -0.02]], 0.009, 7, 4);
  // 折弯处底梁与带花攀援藤蔓（严密贴合车顶与侧壁！）
  box(tearG, M.dark, 0, -0.92, 0, 1.72, 0.15, 0.48, true).rotation.x = 0.14;
  const car3IvyBuf = foliageBuffer();
  const ivyCols = [new T.Color(0x4b773a), new T.Color(0x639045), new T.Color(0x7ca250)];
  for (let k = 0; k < 18; k++) {
    const f = k / 17;
    const vx = mix(-0.84, 0.82, f);
    const vy = 1.06 + Math.sin(f * Math.PI) * 0.06;
    const vz = Math.sin(f * 7.0) * 0.16;
    const a = k * 1.4;
    leaf(car3IvyBuf, V(vx, vy, vz), V(vx + Math.cos(a) * 0.16, vy + 0.05, vz + Math.sin(a) * 0.16), 0.068, ivyCols[k % 3], UP, 'ivy');
    if (k % 5 === 2) ellipsoid(tearG, EP.flowerP, vx, vy + 0.06, vz, 0.042, 0.028, 0.042, smoothStone);
  }
  flushLeaves(car3IvyBuf, leafM, tearG);
  car3.updateMatrixWorld(true);
  window.__car3InvMat = new T.Matrix4().copy(car3.matrixWorld).invert();
  window.__car3Mat = new T.Matrix4().copy(car3.matrixWorld);

  // 4) 【图 7 纠偏】在北门架东侧横梁外端补外挂瓷瓶，断缆完全贴桥东侧外立面呈真实重力悬链线垂下（绝不横穿铁轨！），松弛搭在 3 号车受电弓滑板上！
  cylinder(eastScene, M.cream, [18.46, 9.72, -15.40], [18.46, 9.94, -15.40], 0.045, 8);
  const pantoWorld = V(0.02, 1.94, 2.40).applyMatrix4(car3.matrixWorld);
  const bankDropX = pantoWorld.x + 1.35, bankDropZ = pantoWorld.z + 0.42;
  // 真实重力悬链线：从东外挂瓷瓶(18.46, 9.72, -15.40)先向下垂直垂坠至桥外侧，再自然弧线搭上 3 号车受电弓滑板，余线滑落东岸草坡！
  curve(eastScene, M.dark, [
    [18.46, 9.72, -15.40],
    [18.78, 6.20, -15.48],
    [19.85, 3.15, -15.88],
    [pantoWorld.x - 0.75, pantoWorld.y + 0.25, pantoWorld.z + 0.12],
    [pantoWorld.x, pantoWorld.y + 0.02, pantoWorld.z],
    [bankDropX, eastBankY(bankDropX, bankDropZ) + 0.06, bankDropZ],
  ], 0.014, 24, 5);

  // 5) 【③ 重做柔和水彩动态涟漪 Shader】替代生硬椭圆白圈，随河水柔和波动扩散 + 半沉浮木与浮萍！
  const noseWaterG = group(eastDynamic, 26.35, window.__riverShared ? window.__riverShared.getWaterY() + 0.018 : -2.13, -20.45);
  const rippleUniforms = { uTime: { value: 0 } };
  const softRippleMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: rippleUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float ang = atan(p.y, p.x);
        // 有机扰动半径（绝不是僵硬规则圆环！）
        float wobble = 0.065 * sin(ang * 5.0 + uTime * 1.1) + 0.04 * cos(ang * 9.0 - uTime * 0.8);
        float r = length(p * vec2(0.86, 1.12)) + wobble;
        // 紧贴车头入水轮廓的柔和泡沫带
        float foam = smoothstep(0.32, 0.44, r) * (1.0 - smoothstep(0.46, 0.62, r));
        float fNoise = 0.55 + 0.45 * sin(ang * 13.0 + r * 18.0 - uTime * 1.4);
        // 向外轻柔扩散的细碎水彩波纹线（外缘平滑淡出至 0）
        float wave1 = smoothstep(0.76, 0.94, sin((r * 22.0) - uTime * 2.1 + sin(ang * 4.0) * 0.9));
        float mask = smoothstep(0.42, 0.56, r) * (1.0 - smoothstep(0.76, 0.98, r));
        float alpha = clamp(foam * fNoise * 0.46 + wave1 * mask * 0.28, 0.0, 0.54);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(0.89, 0.97, 0.96, alpha);
      }
    `
  });
  const rippleMesh = new T.Mesh(new T.PlaneGeometry(4.2, 4.2), softRippleMat);
  rippleMesh.rotation.x = -Math.PI / 2;
  rippleMesh.rotation.z = -0.78;
  noseWaterG.add(rippleMesh);
  animators.push((t) => { rippleUniforms.uTime.value = t; });
  // v51: 原 2 块静态半沉浮木升级至下方统一实时水面浮体碰撞系统 (window.__floatingWoodBodies)，此处保留成片绿浮萍
  const duckweedBuf = foliageBuffer();
  const dwCols = [new T.Color(0x639448), new T.Color(0x7aa852), new T.Color(0x4e7c3c)];
  for (const [cx, cz] of [[1.15, -1.15], [1.65, -0.15], [-0.95, -1.45], [0.45, -1.68]]) {
    for (let k = 0; k < 7; k++) {
      const a = k * 0.95 + cx;
      const o = V(cx + Math.cos(a) * 0.16, 0.005, cz + Math.sin(a) * 0.16);
      leaf(duckweedBuf, o, V(o.x + Math.cos(a) * 0.09, 0.012, o.z + Math.sin(a) * 0.09), 0.055, dwCols[k % 3], UP, 'ivy');
    }
  }
  flushLeaves(duckweedBuf, leafM, noseWaterG, false);
  window.__noseWaterG = noseWaterG;

  // 严格避开车体包围盒的 3 块半埋带弯折钢筋的碎护栏混凝土块（零穿模！）
  const tmpRockV = new T.Vector3();
  let clippedRockCount = 0;
  for (const [px, pz, sx, sy, sz, mat, hasRebar] of [
    [25.65, -16.85, 0.48, 0.24, 0.38, M.broken, true],
    [22.45, -19.25, 0.46, 0.22, 0.36, M.broken, true],
    [26.95, -18.45, 0.42, 0.20, 0.34, WP.stone, false],
  ]) {
    tmpRockV.set(px, eastBankY(px, pz) + 0.30, pz).applyMatrix4(window.__car3InvMat);
    if (Math.abs(tmpRockV.x) < 1.38 && Math.abs(tmpRockV.z) < 3.55) { clippedRockCount++; continue; }
    const py = eastBankY(px, pz) + sy * 0.22;
    sculptedRock(eastScene, px, py, pz, sx, sy, sz, px * 7 + pz * 5, mat, px * 0.6, py > -1.95);
    if (hasRebar) {
      curve(eastScene, M.rust, [[px, py + 0.04, pz], [px + 0.18, py + 0.14, pz - 0.08], [px + 0.34, py + 0.06, pz - 0.16]], 0.012, 6, 5);
    }
  }
  window.__batch2ClippedRocks = clippedRockCount;
  curve(eastScene, WP.vine, [[22.4, pTop.y + 1.85, -16.3], [24.3, cMid.y + 1.85, -18.2], [26.2, pBot.y + 1.15, -20.2]], 0.036, 14, 5);
  curve(eastScene, WP.vine, [[23.0, pTop.y + 1.35, -17.0], [24.8, cMid.y + 0.95, -18.8], [26.6, pBot.y + 0.35, -20.6]], 0.028, 14, 5);

  // 3) 东侧直行柏油公路（100% 对齐原北路 z_center = -11.60, 宽 5.30，零错位、零过白地砖！）
  const eX0 = 19.50, eX1 = 35.50, eW = eX1 - eX0, eCX = (eX0 + eX1) * 0.5;
  box(eastScene, M.base, eCX, -4.575, -11.33, eW, 0.35, 8.04, true);
  box(eastScene, M.soil, eCX, -2.21,  -11.33, eW, 4.38, 8.04, true);
  // [v58] 东延段公路同步升级：3D 日式井盖 + 合理应力裂纹 + 三层锐利阶梯脱轨剥落坑 + 细节底土与零穿模昭和人行道！
  const _E57 = window.__PURE3D_ROAD__;
  const eastRoadWeedBuf = foliageBuffer();
  const eLists = _E57.mkLists();
  const ezRdN = -13.91, ezRdS = -9.23;

  const eastPotholes = [
    { cx: 22.05, cz: -13.05, rx: 1.28, rz: 0.62, rotY: -0.20, seed: 71 }, // 3号车脱轨重压主视觉大型破损坑
  ];
  // 东段严格 Y 型分叉 + 坑壁直接咬合的真实土木应力裂纹
  const eCrPitR   = _E57.makeCrackBranch(22.92, -12.92,  0.10, 2.25, 7, 0.28, 0.09, 0.016, 211);
  const eCrGutter = _E57.makeCrackBranch(31.65, -13.90,  1.15, 1.65, 6, 0.32, 0.09, 0.016, 239);
  const eastCrackBranches = [
    // 1) 脱轨剥落坑 (22.05, -13.05) 坑壁直接撕裂的碾压裂纹 + 严格 Y 型分叉
    eCrPitR,
    _E57.branchFrom(eCrPitR, 4, -0.52, 0.95, 4, 0.30, 0.06, 0.012, 223),
    // 2) 东路井盖 (25.20, -10.65)：贴边 1/3 弧裂 + 1 条向外延展的短斜裂
    _E57.makeManholeArcCrack(25.20, -10.65, 0.40, 1.95, 3.85, 6, 0.06, 227),
    _E57.makeCrackBranch(24.85, -10.48,  2.45, 1.05, 5, 0.34, 0.08, 0.014, 229),
    // 3) 东段北侧沟接缝沉降斜裂 + 严格 Y 型分叉
    eCrGutter,
    _E57.branchFrom(eCrGutter, 3, 0.28, 1.05, 4, 0.30, 0.06, 0.012, 241),
  ];
  const eastCrackSegs = eastCrackBranches.flatMap(b => b.segs);

  const eastRoadObj = _E57.buildSculptedRoadMesh(eastScene, eX0, eX1, ezRdN, ezRdS, 152, 56, eastCrackSegs, eastPotholes);
  for (const p of eastPotholes) {
    _E57.buildMaster3DSpallCrater(eastScene, p, eastRoadObj.evalY, eastRoadWeedBuf, eLists.aggDk, eLists.aggLt, eLists.aggEa, eastRoadObj.evalFull);
  }
  _E57.decorateCrackNetwork(eastScene, eastCrackBranches, eastRoadObj.evalY, eastRoadWeedBuf, eLists.aggDk);

  for (const [dx0, dx1, mode, sd] of [
    [20.45, 21.95, 'full',         113],
    [23.15, 24.65, 'chipped',      127],
    [25.85, 27.35, 'full',         131],
    [28.75, 30.25, 'full',         137],
    [31.55, 33.05, 'partial_left', 139],
    [34.05, 35.15, 'full',         149],
  ]) {
    _E57.addNatural3DDash(eastScene, dx0, dx1, -11.57, 0.145, eastRoadObj.evalY, mode, sd);
  }
  // [HKProps v3.2] 东延段公路昭和铸铁井盖（同规格独立 seed，精确贴合东段沥青 y≈0.060）
  HKProps.buildRoadSurfaceProps(eastScene, {
    variant: 'manholeRound', x: 25.20, y: 0.060, z: -10.65, ry: 0,
    seed: 612, weathering: 0.78, name: '东延段公路昭和铸铁井盖',
  });

  _E57.buildSegmentedGutterAndGrates(eastScene, eX0, eX1, -14.05, true, [22.4, 28.6, 33.2], eLists.grates);
  _E57.buildSegmentedGutterAndGrates(eastScene, eX0, eX1,  -9.09, false, [], eLists.grates);

  const eMats = _E57.mats.showa;
  const inEastDecay = (tx, isN) => isN ? (tx > 20.8 && tx < 23.8) || (tx > 31.8 && tx < 33.4) : (tx > 27.0 && tx < 29.2) || (tx > 32.8);
  for (const cz of [-14.28, -8.86]) {
    const isN = cz < -11;
    let idx = 0;
    for (let cx = 19.80; cx < 35.38; cx += 0.60, idx++) {
      const inCl = inEastDecay(cx, isN), h = (idx * 31 + (isN ? 13 : 41)) % 100;
      if (inCl && h < 18 && idx > 0) {
        _E57.addDetailedExposedSoil(eastScene, cx, cz, 0.52, 0.16, idx + (isN ? 13 : 41), eLists);
        continue;
      }
      const ch = 0.155 + ((idx * 11) % 5) * 0.009;
      const cb = rounded(eastScene, eMats[idx % eMats.length], cx, 0.055 + ch * 0.45, cz, 0.575, ch, 0.18, 0.022);
      if (inCl && h > 60) cb.rotation.set(((h % 5) - 2) * 0.020, 0, ((h % 7) - 3) * 0.018);
    }
  }
  box(eastScene, M.soil, eCX, 0.036, -14.86, eW, 0.072, 1.00, true);
  box(eastScene, M.soil, eCX, 0.036,  -8.01, eW, 0.072, 1.54, true);
  for (let ix = 0; ix < 26; ix++) {
    const tx = 19.82 + ix * 0.595;
    for (let r = 0; r < 2; r++) {
      const tz = -14.60 - r * 0.485;
      const inCl = inEastDecay(tx, true), h = (ix * 43 + r * 17 + 5) % 100;
      if (inCl && h < 26 && ix > 0 && ix < 25) {
        _E57.addShatteredSlab(eastScene, tx, tz, 0.56, 0.46, ix * 7 + r, eastRoadWeedBuf, eLists);
        continue;
      }
      const th = 0.092 + ((ix * 7 + r * 3) % 5) * 0.004;
      const tl = box(eastScene, eMats[(ix * 3 + r * 2) % eMats.length], tx, 0.072 + th * 0.5, tz, 0.565, th, 0.462, true);
      if (inCl && h > 64) tl.rotation.set(((h % 5) - 2) * 0.015, 0, ((h % 7) - 3) * 0.015);
    }
  }
  for (let ix = 0; ix < 26; ix++) {
    const tx = 19.82 + ix * 0.595;
    if (tx > 35.25) continue;
    const th = 0.094 + ((ix * 3) % 4) * 0.003;
    box(eastScene, eMats[(ix * 3 + 2) % eMats.length], tx, 0.072 + th * 0.5, -8.665, 0.565, th, 0.185, true);
  }
  for (const [r, tz, td] of [[0, -8.00, 0.445], [1, -7.51, 0.465]]) {
    const xOff = r * 0.295;
    if (r === 1) {
      box(eastScene, eMats[1], 19.67, 0.072 + 0.047, tz, 0.285, 0.094, td, true);
    }
    for (let ix = 0; ix < 26; ix++) {
      const tx = 19.82 + ix * 0.595 + xOff;
      if (tx > 35.25) continue;
      const inCl = inEastDecay(tx, false), h = (ix * 59 + r * 23 + 11) % 100;
      if (inCl && h < 22 && ix > 0 && ix < 25) {
        _E57.addShatteredSlab(eastScene, tx, tz, 0.56, td, ix * 13 + r, eastRoadWeedBuf, eLists);
        continue;
      }
      const th = 0.092 + ((ix * 5 + r * 7) % 5) * 0.004;
      const tl = box(eastScene, eMats[(ix * 5 + r) % eMats.length], tx, 0.072 + th * 0.5, tz, 0.565, th, td, true);
      if (inCl && h > 66) tl.rotation.set(((h % 5) - 2) * 0.014, 0, ((h % 7) - 3) * 0.014);
    }
  }
  for (let bx = 19.72; bx <= 35.15; bx += 0.32) {
    const h = Math.abs(Math.round(bx * 19)) % 100;
    const isGate = bx > 24.4 && bx < 26.8;
    _E57.addSculptedTactileBlock(eastScene, bx, -8.40, isGate, inEastDecay(bx, false), h, eLists, eastRoadWeedBuf);
  }
  _E57.flushInstanced(eastScene, eLists);
  flushLeaves(eastRoadWeedBuf, leafM, eastScene);
  // 东侧公路剖面(x=35.50)裸露市政排水管
  cylinder(eastScene, M.concrete, [34.8, -0.85, -12.60], [35.72, -0.85, -12.60], 0.26, 12);
  cylinder(eastScene, M.dark,     [35.65, -0.85, -12.60], [35.74, -0.85, -12.60], 0.19, 10);
  cylinder(eastScene, M.rust,     [34.8, -0.78, -10.10], [35.68, -0.78, -10.10], 0.12, 10);

  // 4) 【自然湿地草坡 + 少量多样天然石块 + 3号车两侧强烈立体翻起分层土堆（深层湿暗黏土 / 表层暖黄沃土 / 翻卷草皮！）】
  const tmpEmV = new T.Vector3();
  function isNearCar3(x, z, padX = 1.32, padZ = 3.45) {
    if (!window.__car3InvMat) return false;
    tmpEmV.set(x, eastBankY(x, z) + 0.4, z).applyMatrix4(window.__car3InvMat);
    return (Math.abs(tmpEmV.x) < padX && Math.abs(tmpEmV.z) < padZ);
  }
  let clippedStoneCount = 0;

  // 4.1) 【6层电影级微观细节：撞碎翘起人行道板 + 撞弯昭和金属护栏 + 川辺注意铁牌 + 48颗分层碎土石 + 刨出树根 + 3丛多层野灌木！】
  const deepSoilMat = toon(0x4a3320, { paint: 'earth' });
  const topSoilMat  = toon(0xa87c4b, { paint: 'earth' });
  const bankDetailBuf = foliageBuffer();
  const detailCols = [new T.Color(0x4b773a), new T.Color(0x638e46), new T.Color(0x7ca250), new T.Color(0x95a858)];

  // A) 车尾冲毁的人行道碎裂翘起石板（x: 20.9..23.2, z ≈ -15.15..-15.48）
  for (const [tx, ty, tz, rx, ry, rz, mat] of [
    [21.05, 0.10, -15.58,  0.20,  0.12, -0.16, M.slab],
    [21.75, 0.11, -15.64, -0.24, -0.14,  0.20, M.concrete],
    [22.95, 0.10, -15.56,  0.22,  0.16, -0.18, M.broken],
    [23.52, 0.09, -15.62,  0.16, -0.10, -0.14, M.slab],
  ]) {
    const slab = box(eastScene, mat, tx, ty, tz, 0.68, 0.055, 0.54, true);
    slab.rotation.set(rx, ry, rz);
  }
  // B) 沿北侧人行道边的昭和白色双横杆金属护栏（在 3 号车冲破处 x∈[21.2..23.5] 被撞弯 60° 倒向河坡、横杆扭断！）
  const railPosts = [20.15, 21.35, 23.65, 25.45, 27.25, 29.05, 30.85, 32.65, 34.45];
  for (let i = 0; i < railPosts.length; i++) {
    const rx = railPosts[i];
    const isBentL = (i === 1), isBentR = (i === 2);
    if (isBentL || isBentR) {
      // 撞弯 60° 倒向河坡的护栏立柱 + 扭断悬垂的半截横杆！
      const dirX = isBentL ? -0.28 : 0.32;
      cylinder(eastScene, M.cream, [rx, 0.08, -15.36], [rx + dirX, 0.46, -15.95], 0.032, 7);
      cylinder(eastScene, M.rust,  [rx, 0.08, -15.36], [rx + dirX * 0.4, 0.24, -15.60], 0.036, 7);
      cylinder(eastScene, M.cream, [rx + dirX, 0.44, -15.92], [rx + dirX * 2.4, 0.12, -16.45], 0.024, 6);
    } else {
      cylinder(eastScene, M.cream, [rx, 0.08, -15.36], [rx, 0.86, -15.36], 0.032, 7);
      cylinder(eastScene, M.rust,  [rx, 0.08, -15.36], [rx, 0.22, -15.36], 0.038, 7);
      // 完整段之间的双层白色横杆（跳过被撞断的 i=1..2 缺口！）
      if (i >= 3 && i < railPosts.length - 1) {
        const nx = railPosts[i + 1];
        cylinder(eastScene, M.cream, [rx, 0.80, -15.36], [nx, 0.80, -15.36], 0.024, 6);
        cylinder(eastScene, M.cream, [rx, 0.48, -15.36], [nx, 0.48, -15.36], 0.020, 6);
      }
    }
  }
  // 歪斜插在冲毁边缘草丛里的昭和「川辺注意」铁皮警示牌
  const warnSign = group(eastScene, 24.48, eastBankY(24.48, -15.62), -15.62);
  warnSign.rotation.set(-0.24, -0.35, 0.28);
  cylinder(warnSign, M.rust, [0, -0.10, 0], [0, 0.96, 0], 0.022, 6);
  plaque(warnSign, 0.48, 0.30, 0, 0.82, 0.022, vintagePrint('川辺注意', '足もと注意', '#f2e4b8', '#3c2a1e', true, 180, 110));

  // C) 【剧烈冲破土壤凌乱层次】掀翻倒扣草皮块 + 大小错落凌乱翻泥堆 + 撞断坠落旧枕木 + 68颗分层碎土石 + 刨出树根 + 倒伏草束！
  const ux = 0.6947, uz = -0.7193, nx = 0.7193, nz = 0.6947;
  const sodMat = toon(0x557c3c, { paint: 'moss' });
  let clodSeed = 53;
  const clodRnd = () => { clodSeed = (clodSeed * 16807) % 2147483647; return (clodSeed - 1) / 2147483646; };
  for (const side of [1, -1]) {
    // 1) 紧贴车体边缘被硬生生掀起、歪斜翻卷的带土草皮块（底面深褐湿土 + 顶面斜翻绿草皮，极具冲破土壤张力！）
    for (let t = 0; t < 7; t++) {
      const ts = 0.10 + t * 0.135 + (clodRnd() - 0.5) * 0.04;
      const td = 1.24 + clodRnd() * 0.46;
      const tx = 22.15 + ux * (ts * 6.05) + nx * side * td;
      const tz = -16.10 + uz * (ts * 6.05) + nz * side * td;
      if (tx < 20.45 || tz > -15.48 || isNearCar3(tx, tz, 1.15, 3.30)) continue;
      const ty = eastBankY(tx, tz);
      if (ty < -1.98) continue;
      const sw = 0.34 + clodRnd() * 0.26, sd = 0.26 + clodRnd() * 0.20;
      const turfG = group(eastScene, tx, ty + 0.09, tz);
      turfG.rotation.set((clodRnd() - 0.5) * 0.45, -0.78 + (clodRnd() - 0.5) * 0.65, side * (0.42 + clodRnd() * 0.38));
      // 底层被翻开的深褐湿黏土块 + 顶部撕裂绿草皮层
      sculptedRock(turfG, 0, -0.02, 0, sw, 0.16 + clodRnd() * 0.08, sd, t * 13 + side, t % 2 === 0 ? deepSoilMat : topSoilMat, 0, false);
      sculptedRock(turfG, side * 0.04, 0.06, 0, sw * 0.88, 0.07, sd * 0.86, t * 29 + side, sodMat, 0.2, false);
    }
    // 2) 大小错落（6cm~26cm）凌乱堆叠的翻起泥土块与碎石（前段撞击区更密集厚重，彻底告别“整洁”）
    for (let k = 0; k < 34; k++) {
      const s = 0.04 + Math.pow(clodRnd(), 0.85) * 0.98;
      const band = clodRnd();
      const dLat = 1.14 + band * 1.48;
      const cx = 22.15 + ux * (s * 6.05) + nx * side * dLat;
      const cz = -16.10 + uz * (s * 6.05) + nz * side * dLat;
      if (cx < 20.25 || cz > -15.46 || isNearCar3(cx, cz, 1.14, 3.30)) continue;
      const cy = eastBankY(cx, cz);
      if (cy < -2.02) continue;
      // 靠车底内侧大块暗泥、外缘飞溅细小表土与碎石，尺寸随机错落
      const cr = (band < 0.42 ? 0.10 + clodRnd() * 0.16 : 0.055 + clodRnd() * 0.10);
      const cMat = band < 0.38 ? deepSoilMat : (band < 0.76 ? topSoilMat : (k % 2 ? M.concrete : WP.stone));
      const rk = sculptedRock(eastScene, cx, cy + cr * 0.32, cz, cr * (1.2 + clodRnd() * 0.5), cr * (0.55 + clodRnd() * 0.35), cr * (1.0 + clodRnd() * 0.4), k * 19 + side, cMat, clodRnd() * TAU, false);
      rk.rotation.x = (clodRnd() - 0.5) * 0.5;
      if (band > 0.35 && k % 2 === 0 && cy > -1.82) {
        for (let g = 0; g < 5; g++) {
          const ga = clodRnd() * 0.8 - 0.4;
          const o = V(cx + (clodRnd() - 0.5) * 0.12, cy + 0.01, cz + (clodRnd() - 0.5) * 0.12);
          leaf(bankDetailBuf, o, V(o.x + (ux * 0.20 + nx * side * 0.15) + ga * 0.10, cy + 0.14 + clodRnd() * 0.10, o.z + (uz * 0.20 + nz * side * 0.15)), 0.052, detailCols[g % 4], UP, 'point');
        }
      }
    }
    // 3) 4 根被列车从泥坡里刨出的弯曲深棕树根
    for (let r = 0; r < 4; r++) {
      const rs = 0.16 + r * 0.24;
      const rx = 22.15 + ux * (rs * 6.05) + nx * side * 1.32;
      const rz = -16.10 + uz * (rs * 6.05) + nz * side * 1.32;
      const ry = eastBankY(rx, rz);
      if (rx < 20.4 || ry < -1.88) continue;
      curve(eastScene, M.rootDark, [
        [rx, ry - 0.04, rz],
        [rx + nx * side * 0.24, ry + 0.15, rz + nz * side * 0.24],
        [rx + nx * side * 0.44 + ux * 0.20, ry + 0.05, rz + nz * side * 0.44 + uz * 0.20],
      ], 0.021, 7, 5);
    }
  }
  // 4) 2 处从桥上被撞断一起砸进泥坡里的破损旧木枕木（HKProps v3.2：逐根 climbable OBB，底部贴合东岸泥坡）
  HKProps.buildRailAndWorkYard(eastScene, {
    variant: 'woodSleeper', x: 25.15, y: -0.096, z: -16.65, ry: 0.48,
    seed: 620, weathering: 0.86, name: '3号车旁断裂旧枕木A',
  });
  HKProps.buildRailAndWorkYard(eastScene, {
    variant: 'woodSleeper', x: 21.95, y: -1.018, z: -18.45, ry: -0.62,
    seed: 621, weathering: 0.88, name: '3号车旁断裂旧枕木B',
  });

  // [HKProps v3.2] 东岸河滩 3 丛地表植被（粗粒度 trigger 碰撞，穿行摇曳但不挡路）
  HKProps.buildGroundFlora(eastScene, {
    variant: 'grassTuft', x: 21.00, y: 0.029, z: -15.62, ry: 0.40,
    seed: 622, weathering: 0.62, name: '东岸河滩野草',
  });
  HKProps.buildGroundFlora(eastScene, {
    variant: 'fern', x: 33.30, y: -0.044, z: -15.90, ry: 1.20,
    seed: 623, weathering: 0.66, name: '东岸河滩蕨类',
  });
  HKProps.buildGroundFlora(eastScene, {
    variant: 'moss', x: 33.90, y: -0.858, z: -17.60, ry: 0.80,
    seed: 624, weathering: 0.70, name: '东岸河滩青苔',
  });

  // 【② 补齐西侧混凝土墙角与草坡交界处细节（x: 19.45..21.1, z: -15.4..-18.0），彻底告别空洞暗影缝！】
  // 墙角半露老旧市政混凝土排水管口 + 顺墙垂落的常春藤蔓 + 墙脚茂密野灌木、蕨类与半埋青苔大石！
  cylinder(eastScene, M.concrete, [19.42, -0.68, -15.95], [19.95, -0.76, -15.95], 0.20, 12);
  cylinder(eastScene, M.dark,     [19.86, -0.75, -15.95], [19.97, -0.77, -15.95], 0.145, 10);
  // 顺着西侧混凝土墙角(x≈19.52)向下攀爬垂落的常春藤蔓 + 叶片簇
  for (const vz of [-15.58, -16.22]) {
    curve(eastScene, WP.vine, [[19.50, 0.10, vz], [19.62, -0.65, vz - 0.12], [19.72, -1.55, vz - 0.22]], 0.026, 10, 5);
    for (let k = 0; k < 10; k++) {
      const f = k / 9, vy = mix(0.05, -1.52, f), vx = 19.54 + f * 0.20, lz = vz - f * 0.22;
      leaf(bankDetailBuf, V(vx, vy, lz), V(vx + 0.14, vy - 0.04, lz + (k % 2 ? 0.12 : -0.12)), 0.072, detailCols[k % 3], UP, 'ivy');
    }
  }
  // [v69] 墙角交界处两丛木质分枝湿地灌木 + 蕨类 + 半埋青苔河石（彻底告别海星阔叶）
  const buildBankShrub = (bx, bz, rad, withFlowers) => {
    const by = Math.max(-1.85, eastBankY(bx, bz));
    const nStems = 6;
    for (let st = 0; st < nStems; st++) {
      const sa = st * (TAU / nStems) + bx * 1.7;
      const sLen = rad * (0.62 + (st % 3) * 0.16);
      const sH = rad * (0.58 + (st % 2) * 0.24);
      const p0 = [bx + Math.cos(sa) * 0.05, by - 0.03, bz + Math.sin(sa) * 0.05];
      const p1 = [bx + Math.cos(sa) * sLen * 0.55, by + sH * 0.58, bz + Math.sin(sa) * sLen * 0.55];
      const p2 = [bx + Math.cos(sa) * sLen, by + sH * 0.92, bz + Math.sin(sa) * sLen];
      curve(eastScene, WP.woodDark, [p0, p1, p2], 0.011, 5, 4);
      for (let lk = 0; lk < 5; lk++) {
        const tL = 0.36 + lk * 0.15;
        const lx = mix(p1[0], p2[0], tL), ly = mix(p1[1], p2[1], tL), lz = mix(p1[2], p2[2], tL);
        const la = sa + (lk % 2 ? 0.95 : -0.95) + (lk - 2) * 0.18;
        const tip = V(lx + Math.cos(la) * 0.16, ly + 0.07 + (lk % 2) * 0.04, lz + Math.sin(la) * 0.16);
        leaf(bankDetailBuf, V(lx, ly, lz), tip, 0.048 + (lk % 2) * 0.014, detailCols[lk < 2 ? 0 : (lk < 4 ? 1 : 2)], UP, 'ivy');
      }
      if (withFlowers && st % 2 === 0) {
        const fTip = [p2[0] + Math.cos(sa) * 0.06, p2[1] + 0.09, p2[2] + Math.sin(sa) * 0.06];
        cylinder(eastScene, EP.clover, p2, fTip, 0.0055, 4);
        ellipsoid(eastScene, st % 4 === 0 ? EP.flowerW : EP.flowerY, fTip[0], fTip[1] + 0.012, fTip[2], 0.026, 0.016, 0.026, smoothStone);
      }
    }
  };
  for (const [bx, bz, rad] of [[20.15, -16.08, 0.50], [20.55, -16.65, 0.52]]) {
    buildBankShrub(bx, bz, rad, false);
  }
  fern(20.22, Math.max(-1.4, eastBankY(20.22, -16.18)), -16.18, 0.42, bankDetailBuf, eastScene);
  for (const [rx, rz, sc, mat] of [[19.88, -16.42, 0.58, WP.stoneMoss], [20.32, -17.15, 0.64, WP.stone], [19.95, -17.45, 0.52, WP.stoneMoss]]) {
    const gy = eastBankY(rx, rz);
    sculptedRock(eastScene, rx, Math.max(-2.10, gy) + sc * 0.18, rz, sc * 1.25, sc * 0.58, sc * 1.10, rx * 9 + rz, mat, rx, gy > -1.95);
  }

  // D) [v69] 东岸草坡 3 丛木质分枝多层次野灌木
  for (const [bx, bz, rad] of [[25.45, -16.25, 0.58], [27.35, -16.45, 0.70], [21.15, -16.65, 0.52]]) {
    const by = eastBankY(bx, bz);
    if (by < -1.65) continue;
    buildBankShrub(bx, bz, rad, true);
  }
  // E) [v69] 草坡有茎带基叶小白花与蒲公英黄花（告别无茎浮空圆球）
  for (const [fx, fz, isY] of [
    [26.25, -16.20, true], [26.65, -16.55, false], [27.85, -16.75, true], [28.15, -16.20, false],
    [25.95, -17.15, false], [26.85, -17.65, true], [20.95, -16.05, true], [21.55, -17.25, false],
    [30.35, -16.45, true], [31.25, -16.85, false], [32.45, -16.25, true],
  ]) {
    const fy = eastBankY(fx, fz);
    if (fy > -1.65 && !isNearCar3(fx, fz)) {
      const fh = 0.14 + (Math.abs(Math.sin(fx * 7.3)) * 0.08);
      const leanX = Math.cos(fx * 5.1) * 0.035, leanZ = Math.sin(fz * 4.7) * 0.035;
      cylinder(eastScene, EP.clover, [fx, fy - 0.02, fz], [fx + leanX, fy + fh, fz + leanZ], 0.0055, 4);
      for (let bl = 0; bl < 3; bl++) {
        const ba = bl * (TAU / 3) + fx;
        leaf(bankDetailBuf, V(fx, fy + 0.01, fz), V(fx + Math.cos(ba) * 0.09, fy + 0.075, fz + Math.sin(ba) * 0.09), 0.024, detailCols[bl % 3], UP, 'point');
      }
      ellipsoid(eastScene, isY ? EP.flowerY : EP.flowerW, fx + leanX, fy + fh + 0.012, fz + leanZ, 0.028, 0.016, 0.028, smoothStone);
    }
  }
  flushLeaves(bankDetailBuf, leafM, eastScene);

  // 4.2) 少量不同样式、尺寸与倾角的半埋天然青苔河石（贴合草坡与水际）
  for (const [rx, rz, sx, sy, sz, ry, tiltX, tiltZ, mat] of [
    [26.45, -16.12, 0.72, 0.32, 0.58,  0.42,  0.14, -0.08, WP.stone],
    [27.15, -16.95, 0.52, 0.26, 0.44, -0.85,  0.10,  0.12, WP.stoneMoss],
    [27.82, -17.85, 0.82, 0.38, 0.68,  1.15,  0.18, -0.10, WP.stoneMoss],
    [25.40, -16.32, 0.46, 0.22, 0.40,  0.90,  0.08, -0.14, WP.rockDark],
    [21.25, -17.85, 0.66, 0.30, 0.56, -0.35,  0.12,  0.06, WP.stoneMoss],
    [20.45, -16.85, 0.54, 0.26, 0.46, -0.62,  0.12, -0.06, WP.stone],
  ]) {
    if (isNearCar3(rx, rz)) continue;
    const gy = eastBankY(rx, rz);
    const rk = sculptedRock(eastScene, rx, gy + sy * 0.22, rz, sx, sy, sz, rx * 7 + rz * 5, mat, ry, gy > -1.92);
    rk.rotation.x = tiltX; rk.rotation.z = tiltZ;
  }
  window.__batch2ClippedStones = clippedStoneCount;
  // B) 水际与河床天然卵石（水下石头关闭生硬黑线框 addInk=false，质感柔和自然！）
  const eastWetBuf = foliageBuffer();
  for (const [rx, rz, sc, mat] of [
    [27.6, -18.8, 0.64, WP.stoneMoss], [28.4, -19.2, 0.70, WP.stone],
    [29.8, -19.5, 0.62, WP.stoneMoss], [31.5, -19.0, 0.68, WP.stone],
    [33.4, -18.6, 0.65, WP.stoneMoss], [33.5, -29.8, 0.72, WP.stoneMoss],
    [32.2, -31.2, 0.64, WP.stone],     [26.6, -24.8, 0.78, WP.rockDark],
    [22.4, -24.2, 0.72, WP.stone],     [25.2, -27.5, 0.80, WP.rockDark],
  ]) {
    const gy = eastBankY(rx, rz);
    sculptedRock(eastScene, rx, gy + sc * 0.16, rz, sc * 1.25, sc * 0.62, sc * 1.15, rx * 7 + rz * 3, mat, rx, gy > -1.95);
  }
  // C) 东岸湿地多样野草叶片簇 + 少量点缀野花与人行道缝隙细草芽（告别重复蕨类与扁绿圆饼！）
  const wetGrassCols = [new T.Color(0x5a7f42), new T.Color(0x70944b), new T.Color(0x8aa154), new T.Color(0x4b6d38)];
  let ewSeed = 61;
  const ewRand = () => { ewSeed = (ewSeed * 16807) % 2147483647; return (ewSeed - 1) / 2147483646; };
  for (let i = 0; i < 68; i++) {
    const fx = 19.9 + ewRand() * 14.9;
    const fz = -15.95 - ewRand() * 3.95;
    if (isNearCar3(fx, fz, 1.55, 3.65)) continue;
    const fy = eastBankY(fx, fz);
    if (fy > -1.85) {
      const blades = 3 + Math.floor(ewRand() * 4);
      for (let b = 0; b < blades; b++) {
        const a = ewRand() * TAU, len = 0.18 + ewRand() * 0.28;
        const orig = V(fx + (ewRand() - 0.5) * 0.18, fy, fz + (ewRand() - 0.5) * 0.18);
        const tip  = V(orig.x + Math.cos(a) * len * 0.7, fy + 0.14 + ewRand() * 0.22, orig.z + Math.sin(a) * len * 0.7);
        leaf(eastWetBuf, orig, tip, 0.055 + ewRand() * 0.03, wetGrassCols[Math.floor(ewRand() * wetGrassCols.length)], UP, 'point');
      }
      if (i % 7 === 0) fern(fx, fy, fz, 0.34 + ewRand() * 0.14, eastWetBuf, eastScene);
    }
  }
  // [v58] 移除原先穿插进东段实体路缘石与完好砖块内部的 7 处硬编码草芽，彻底消除植物穿砖！
  flushLeaves(eastWetBuf, leafM, eastScene);
  // 【v51 图 3 精修】东岸芦苇丛改为 360° 自然辐射倾角 + 错相实时随风摇曳动画（彻底告别整齐划一静态歪斜！）
  const reedGreenCols = [new T.Color(0x5e8344), new T.Color(0x74964c), new T.Color(0x8fa354), new T.Color(0x9a9656)];
  const reedPlumeCols = [new T.Color(0xe6dcc2), new T.Color(0xd9ccb0), new T.Color(0xf0e8d2), new T.Color(0xcabca0)];
  let rdSeed = 73;
  const rdRand = () => { rdSeed = (rdSeed * 16807) % 2147483647; return (rdSeed - 1) / 2147483646; };
  const _eastReedSwayGroups = [];
  for (const [rx, rz, count] of [
    [26.3, -19.9, 9], [27.4, -20.5, 8], [29.9, -20.4, 9], [31.5, -19.7, 10], [33.1, -19.2, 8],
    [33.1, -29.7, 10], [34.2, -30.9, 9], [33.4, -32.0, 8], [25.7, -21.1, 7], [30.5, -21.1, 7],
  ]) {
    // 每簇拆分为 2 个错相子簇，风吹过时呈现自然起伏波浪感
    for (let sub = 0; sub < 2; sub++) {
      const subCnt = sub === 0 ? Math.ceil(count / 2) : Math.floor(count / 2);
      const gy0 = eastBankY(rx, rz);
      const clumpG = group(eastDynamic, rx, gy0, rz);
      const rLeafBuf = foliageBuffer(), rPlumeBuf = foliageBuffer();
      for (let k = 0; k < subCnt; k++) {
        const a = rdRand() * TAU, dist = rdRand() * 0.62;
        const lx = Math.cos(a) * dist, lz = Math.sin(a) * dist;
        const ly = eastBankY(rx + lx, rz + lz) - gy0;
        const h = 0.88 + rdRand() * 0.76;
        // 360° 自然向外散射倾角（不再全朝同一方向！）
        const bendA = a + (rdRand() - 0.5) * 1.15;
        const bend = 0.14 + rdRand() * 0.22;
        const p0 = [lx, ly - 0.08, lz];
        const p1 = [lx + Math.cos(bendA) * bend * 0.38, ly + h * 0.55, lz + Math.sin(bendA) * bend * 0.38];
        const p2 = [lx + Math.cos(bendA) * bend,        ly + h,        lz + Math.sin(bendA) * bend];
        curve(clumpG, EP.clover, [p0, p1, p2], 0.013, 6, 4);
        for (let lb = 0; lb < 3; lb++) {
          const la = a + lb * 2.1 + rdRand() * 0.7;
          const lh = ly + h * (0.14 + lb * 0.16);
          const orig = V(lx + Math.cos(bendA) * bend * 0.12, lh, lz + Math.sin(bendA) * bend * 0.12);
          const tip  = V(orig.x + Math.cos(la) * (0.32 + rdRand() * 0.22), lh + 0.15 - rdRand() * 0.24, orig.z + Math.sin(la) * (0.32 + rdRand() * 0.22));
          leaf(rLeafBuf, orig, tip, 0.034 + rdRand() * 0.014, reedGreenCols[Math.floor(rdRand() * reedGreenCols.length)], UP, 'point');
        }
        if ((k + sub) % 3 !== 2) {
          for (let pl = 0; pl < 5; pl++) {
            const pa = bendA + (pl - 2) * 0.42;
            const base = V(mix(p1[0], p2[0], 0.78 + pl * 0.05), mix(p1[1], p2[1], 0.78 + pl * 0.05), mix(p1[2], p2[2], 0.78 + pl * 0.05));
            const tip  = V(base.x + Math.cos(pa) * (0.16 + rdRand() * 0.10), base.y + 0.18 - pl * 0.03, base.z + Math.sin(pa) * (0.16 + rdRand() * 0.10));
            leaf(rPlumeBuf, base, tip, 0.026, reedPlumeCols[pl % reedPlumeCols.length], UP, 'point');
          }
        }
      }
      flushLeaves(rLeafBuf, leafM, clumpG);
      flushLeaves(rPlumeBuf, leafM, clumpG, false);
      _eastReedSwayGroups.push({ g: clumpG, ph: rx * 0.55 + rz * 0.42 + sub * 1.9, amp: 0.055 + (sub * 0.018) });
    }
  }
  animators.push((t) => {
    const windMul = (window.__HIKARI_WILDLIFE_V3__ && window.__HIKARI_WILDLIFE_V3__.EnvState && window.__HIKARI_WILDLIFE_V3__.EnvState.wind) ? window.__HIKARI_WILDLIFE_V3__.EnvState.wind : 1.0;
    for (let i = 0; i < _eastReedSwayGroups.length; i++) {
      const r = _eastReedSwayGroups[i];
      const gust = Math.sin(t * 1.45 + r.ph) * 0.65 + Math.sin(t * 2.85 + r.ph * 1.7) * 0.35;
      r.g.rotation.z = gust * r.amp * windMul;
      r.g.rotation.x = Math.cos(t * 1.15 + r.ph * 0.8) * r.amp * 0.65 * windMul;
    }
  });

  // 5) 【第2批精修】废墟风破损倾斜旧木观鸟栈道（断板、塌陷远端、折断歪斜护栏、穿缝野草与水中浮板！）
  const dockX = 28.85, dockY = -1.28;
  for (const ox of [-0.78, 0.78]) {
    cylinder(eastScene, WP.woodDark, [dockX + ox, -0.38, -17.15], [dockX + ox, dockY - 0.08, -18.85], 0.072, 6);
    cylinder(eastScene, WP.woodDark, [dockX + ox, -1.65, -17.30], [dockX + ox, -0.32, -17.30], 0.075, 6);
    cylinder(eastScene, WP.woodDark, [dockX + ox, -2.05, -18.18], [dockX + ox, -0.82, -18.18], 0.075, 6);
  }
  // 老化歪斜的4级引桥木踏步（第3级残缺半截，透出下方纵梁与杂草）
  for (let s = 0; s < 4; s++) {
    const sz = -17.30 - s * 0.44;
    const sy = mix(-0.32, dockY + 0.06, s / 3);
    if (s === 2) {
      const halfSt = box(eastScene, WP.woodAged, dockX - 0.36, sy - 0.02, sz, 1.08, 0.11, 0.38, true);
      halfSt.rotation.set(0.05, 0.04, -0.07);
    } else {
      const st = box(eastScene, s % 2 === 0 ? WP.woodAged : WP.woodLight, dockX, sy, sz, 1.84, 0.11, 0.40, true);
      st.rotation.set((s - 1) * 0.02, (s === 1 ? -0.03 : 0.02), s === 3 ? 0.04 : 0);
    }
  }
  // 纵梁（近岸平直，远端 z<-22.2 向水面塌陷下沉！）
  for (const ox of [-0.78, 0.78]) {
    box(eastScene, WP.woodDark, dockX + ox, dockY - 0.10, -20.60, 0.14, 0.16, 3.50, true);
    const sagBeam = box(eastScene, WP.woodDark, dockX + ox, dockY - 0.28, -23.65, 0.14, 0.16, 2.75, true);
    sagBeam.rotation.x = 0.13; // 远端向北(-Z)塌入水中
    if (ox > 0) sagBeam.rotation.z = -0.06;
  }
  // 破损倾斜的木桩与残缺护栏（告别全新笔直栏杆！）
  const postSpecs = [
    [-0.78, -19.0, dockY + 0.84,  0.00,  0.00],
    [-0.78, -20.9, dockY + 0.80, -0.06, -0.08],
    [-0.78, -22.8, dockY + 0.34,  0.14, -0.16], // 拦腰折断的矮桩
    [-0.78, -24.8, dockY + 0.10, -0.20, -0.22], // 远端外歪断桩
    [ 0.78, -19.0, dockY + 0.84,  0.04,  0.05],
    [ 0.78, -20.9, dockY + 0.78,  0.12,  0.16], // 向东外倾
    [ 0.78, -22.8, dockY + 0.56,  0.22,  0.24], // 严重歪斜
    [ 0.78, -24.8, dockY - 0.18,  0.30,  0.28], // 沉水残桩
  ];
  for (const [ox, pz, topY, leanX, leanZ] of postSpecs) {
    cylinder(eastScene, WP.woodDark,  [dockX + ox, -3.95, pz], [dockX + ox + leanX, topY, pz + leanZ], 0.086, 7);
    cylinder(eastScene, WP.stoneMoss, [dockX + ox, -2.35, pz], [dockX + ox + leanX * 0.35, -2.00, pz + leanZ * 0.35], 0.094, 7);
  }
  // 西侧扶手：第1跨基本完好，第2跨折断斜垂至桥面，第3跨缺失！
  cylinder(eastScene, WP.woodAged, [dockX - 0.78, dockY + 0.78, -19.0], [dockX - 0.84, dockY + 0.74, -20.98], 0.042, 5);
  cylinder(eastScene, WP.woodAged, [dockX - 0.78, dockY + 0.40, -19.0], [dockX - 0.82, dockY + 0.38, -20.95], 0.030, 5);
  cylinder(eastScene, WP.woodAged, [dockX - 0.84, dockY + 0.72, -20.98], [dockX - 0.66, dockY + 0.08, -22.45], 0.040, 5); // 断落斜挂扶手
  // 东侧扶手：第1跨微歪，第2跨断裂一半垂向芦苇水面，远端全缺！
  cylinder(eastScene, WP.woodAged, [dockX + 0.82, dockY + 0.78, -19.0], [dockX + 0.90, dockY + 0.72, -20.74], 0.042, 5);
  cylinder(eastScene, WP.woodAged, [dockX + 0.82, dockY + 0.40, -19.0], [dockX + 0.88, dockY + 0.36, -20.74], 0.030, 5);
  cylinder(eastScene, WP.woodAged, [dockX + 0.90, dockY + 0.70, -20.74], [dockX + 1.18, dockY - 0.16, -21.92], 0.038, 5);
  // 老化残缺桥面板（缺板、断裂半板、远端塌陷倾入水中！）
  const missingPlanks = new Set([5, 11, 12, 16, 19]);
  for (let i = 0; i < 21; i++) {
    if (missingPlanks.has(i)) continue;
    const pz = -18.95 - i * 0.29;
    const sag = i > 10 ? (i - 10) * 0.036 : 0;
    const isHalf = (i === 4 || i === 14 || i === 18);
    const pw = isHalf ? 0.96 : 1.82;
    const px = dockX + (isHalf ? (i % 4 === 0 ? -0.38 : 0.36) : Math.sin(i * 2.1) * 0.03);
    const pl = box(eastScene, i % 3 === 0 ? WP.woodLight : WP.woodAged, px, dockY - sag, pz, pw, 0.062, 0.23, true);
    pl.rotation.set(
      (i > 10 ? 0.11 : 0) + Math.sin(i * 1.7) * 0.035,
      Math.cos(i * 2.3) * 0.045,
      (i > 12 ? -0.05 : 0) + (isHalf ? (i === 4 ? -0.09 : 0.12) : Math.sin(i * 3.1) * 0.025)
    );
  }
  // v51: 实时水面漂浮旧木板与浮木（支持实时随水位起伏/枯水搁浅、水波摇晃、人物涉水推动、木板互碰与障碍平滑反弹，零瞬移！）
  const _floatWoods = [];
  const _floatWoodSpecs = [
    { id: 'float_plank_east', x: dockX + 1.42, z: -23.35, len: 1.24, w: 0.24, h: 0.065, yaw:  0.58, mat: WP.woodAged, ph: 0.3 },
    { id: 'float_plank_west', x: dockX - 1.38, z: -24.25, len: 1.16, w: 0.22, h: 0.060, yaw: -0.72, mat: WP.woodDark, ph: 2.1 },
    { id: 'float_log_tram1',  x: 27.65,        z: -21.25, len: 0.98, w: 0.18, h: 0.070, yaw:  0.42, mat: WP.woodDark, ph: 3.7 },
    { id: 'float_log_tram2',  x: 25.15,        z: -21.75, len: 0.92, w: 0.17, h: 0.065, yaw: -0.68, mat: WP.woodAged, ph: 5.2 },
  ];
  for (const sp of _floatWoodSpecs) {
    const wy0 = window.__riverShared ? window.__riverShared.getWaterY() : -2.15;
    const wg = group(eastDynamic, sp.x, wy0 - 0.01, sp.z, sp.id);
    const plank = rounded(wg, sp.mat, 0, 0, 0, sp.len, sp.h, sp.w, 0.015);
    outline(plank, lineInk, 32);
    // 木板端头断茬与湿水暗边细节
    box(wg, WP.woodDark, sp.len * 0.44, 0.004, 0, 0.14, sp.h * 0.92, sp.w * 0.88, false);
    const body = { id: sp.id, g: wg, x: sp.x, z: sp.z, y: wy0 - 0.01, vx: 0, vz: 0, yaw: sp.yaw, vYaw: 0, r: sp.len * 0.42, bobBoost: 0, ph: sp.ph, grounded: false };
    _floatWoods.push(body);
  }
  window.__floatingWoodBodies = _floatWoods;
  let _lastFwT = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - _lastFwT));
    _lastFwT = t;
    const wy = window.__riverShared ? window.__riverShared.getWaterY() : -2.15;
    const _w3Fw = window.__HIKARI_WILDLIFE_V3__;
    const _agents = (_w3Fw && Array.isArray(_w3Fw.dynamicAgents)) ? _w3Fw.dynamicAgents : [];
    for (let i = 0; i < _floatWoods.length; i++) {
      const b = _floatWoods[i];
      if (b.bobBoost > 0) b.bobBoost = Math.max(0, b.bobBoost - dt * 1.5);
      const bedY = eastBankY(b.x, b.z) + 0.035;
      const depth = wy - bedY;
      b.grounded = depth <= 0.07;
      const floatK = smoothstep(0.05, 0.24, depth);
      // 同步至全局动态碰撞池，让鸭子、鱼群与玩家都能实时感知并避让/推动漂浮木板
      let ag = _agents.find((a) => a && a.id === b.id);
      if (!ag && _agents) {
        ag = {
          id: b.id, x: b.x, y: b.y, z: b.z, r: Math.max(0.42, b.r * 0.92), aquatic: true, isFloatProp: true,
          onPlayerPush: (nx, nz, pen, mvx, mvz, pdt) => {
            const wyNow = window.__riverShared ? window.__riverShared.getWaterY() : -2.15;
            const sep = Math.min(0.055, pen * (b.grounded ? 0.35 : 0.65));
            const tx = clamp(b.x + nx * sep, 20.4, 34.4), tz = clamp(b.z + nz * sep, -32.8, -19.2);
            if (wyNow - eastBankY(tx, tz) >= 0.01 || b.grounded) { b.x = tx; b.z = tz; }
            const intoSpd = Math.max(0, mvx * nx + mvz * nz);
            const imp = Math.min(3.5, (pen * 6.5 + intoSpd * 2.0 + 0.5) * (b.grounded ? 0.45 : 1.0)) * Math.max(pdt, 0.016);
            b.vx += nx * imp; b.vz += nz * imp;
            const curProj = b.vx * nx + b.vz * nz;
            const minDrift = b.grounded ? 0.25 : Math.min(1.45, 0.60 + intoSpd * 0.50);
            if (curProj < minDrift) {
              b.vx += nx * (minDrift - curProj) * 0.68;
              b.vz += nz * (minDrift - curProj) * 0.68;
            }
            b.vYaw += (nx * 0.55 - nz * 0.55) * Math.max(imp, 0.06) * 1.3;
            b.bobBoost = Math.max(b.bobBoost, 1.15);
            if (!b.grounded && Math.random() < Math.max(pdt, 0.016) * 7.0 && typeof VFXSystem !== 'undefined') {
              VFXSystem.spawnSplash(b.x, wyNow, b.z, 3);
            }
          }
        };
        _agents.push(ag);
      }
      // 1) 与水生动物实时平滑冲量碰撞（玩家推动已由 ag.onPlayerPush 实时驱动，绝不瞬移！）
      for (let ai = 0; ai < _agents.length; ai++) {
        const da = _agents[ai];
        if (!da || da.id === b.id || da.isPlayer) continue;
        if (typeof da.y === 'number' && Math.abs(da.y - b.y) > 1.25) continue;
        const dx = b.x - da.x, dz = b.z - da.z, d = Math.hypot(dx, dz);
        const minD = b.r + (da.r || 0.34);
        if (d < minD && d > 1e-4) {
          const nx = dx / d, nz = dz / d, pen = minD - d;
          const sep = Math.min(0.04, pen * 0.42);
          const tx = clamp(b.x + nx * sep, 20.4, 34.4), tz = clamp(b.z + nz * sep, -32.8, -19.2);
          if (wy - eastBankY(tx, tz) >= 0.02 || b.grounded) { b.x = tx; b.z = tz; }
          const imp = Math.min(2.2, pen * 2.4) * dt;
          b.vx += nx * imp; b.vz += nz * imp;
          b.vYaw += (nx * 0.5 - nz * 0.5) * imp * 1.2;
          b.bobBoost = Math.max(b.bobBoost, 0.45);
        }
      }
      // 2) 木板之间平滑互碰
      for (let j = i + 1; j < _floatWoods.length; j++) {
        const o = _floatWoods[j];
        const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz);
        const minD = b.r + o.r;
        if (d < minD && d > 1e-4) {
          const nx = dx / d, nz = dz / d, sep = Math.min(0.035, (minD - d) * 0.35);
          b.x += nx * sep; b.z += nz * sep; o.x -= nx * sep; o.z -= nz * sep;
          b.vx += nx * 0.45 * dt; b.vz += nz * 0.45 * dt;
          o.vx -= nx * 0.45 * dt; o.vz -= nz * 0.45 * dt;
        }
      }
      // 3) 水波柔和慢漂 + 水阻阻尼 + 限速
      if (!b.grounded) {
        b.vx += Math.sin(t * 0.55 + b.ph) * 0.04 * dt;
        b.vz += Math.cos(t * 0.48 + b.ph) * 0.04 * dt;
      }
      const drag = Math.exp(-(b.grounded ? 7.0 : 1.45) * dt);
      b.vx *= drag; b.vz *= drag; b.vYaw *= Math.exp(-1.9 * dt);
      let spd = Math.hypot(b.vx, b.vz);
      if (spd > 1.6) { b.vx *= 1.6 / spd; b.vz *= 1.6 / spd; spd = 1.6; }
      if (spd > 0.004) {
        const nx = clamp(b.x + clamp(b.vx * dt, -0.05, 0.05), 20.4, 34.4);
        const nz = clamp(b.z + clamp(b.vz * dt, -0.05, 0.05), -32.8, -19.2);
        if (wy - eastBankY(nx, nz) >= 0.03 || b.grounded) {
          b.x = nx; b.z = nz;
        } else {
          b.vx *= -0.45; b.vz *= -0.45;
        }
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const rW = HK.Collide.resolveCircle({ x: b.x, z: b.z, y: b.y, r: b.r * 0.78, h: 0.25, aquatic: true });
          if (rW.hit) {
            const cdx = rW.x - b.x, cdz = rW.z - b.z, cd = Math.hypot(cdx, cdz);
            if (cd > 1e-4) {
              const cs = Math.min(0.045, cd);
              b.x += (cdx / cd) * cs; b.z += (cdz / cd) * cs;
              b.vx *= -0.42; b.vz *= -0.42;
            }
          }
        }
      }
      b.yaw += b.vYaw * dt;
      const waveBob = floatK * (Math.sin(t * 1.85 + b.ph) * 0.026 + Math.sin(t * 6.8 + b.ph) * b.bobBoost * 0.032);
      const tgtY = mix(bedY, wy - 0.008, floatK) + waveBob;
      b.y = mix(b.y, tgtY, Math.min(1, dt * 8.0));
      b.g.position.set(b.x, b.y, b.z);
      const tgtRX = floatK * (Math.sin(t * 1.55 + b.ph) * 0.055 + Math.sin(t * 5.2) * b.bobBoost * 0.07);
      const tgtRZ = floatK * (Math.cos(t * 1.35 + b.ph * 1.3) * 0.065) + (b.grounded ? 0.05 : 0);
      b.g.rotation.set(mix(b.g.rotation.x, tgtRX, Math.min(1, dt * 8)), b.yaw, mix(b.g.rotation.z, tgtRZ, Math.min(1, dt * 8)));
      if (ag) { ag.x = b.x; ag.y = b.y; ag.z = b.z; }
    }
  });
  curve(eastScene, WP.vine, [[dockX - 0.78, -1.95, -20.9], [dockX - 0.88, dockY + 0.15, -20.85], [dockX - 0.80, dockY + 0.72, -21.02]], 0.024, 8, 5);
  const dockWeedBuf = foliageBuffer();
  for (const [wx, wy, wz] of [[dockX + 0.25, dockY - 0.04, -20.40], [dockX - 0.30, dockY - 0.08, -22.14], [dockX + 0.18, -0.78, -18.18]]) {
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + wx;
      const o = V(wx, wy, wz);
      leaf(dockWeedBuf, o, V(wx + Math.cos(a) * 0.20, wy + 0.22 + (k % 2) * 0.06, wz + Math.sin(a) * 0.20), 0.052, wetGrassCols[k % 4], UP, 'point');
    }
  }
  // 栈道木板上飘落的几片秋日黄银杏叶
  const gkCols = [new T.Color(0xdcc246), new T.Color(0xe8cf56), new T.Color(0xc9a838)];
  for (const [gx, gy, gz, ga] of [
    [dockX - 0.32, dockY + 0.04, -19.25, 0.4], [dockX + 0.28, dockY + 0.04, -19.82, 1.7],
    [dockX - 0.14, dockY + 0.04, -20.68, 2.5], [dockX + 0.42, dockY + 0.02, -21.55, 0.9],
    [dockX - 0.22, -0.64, -17.74, 1.2],
  ]) {
    leaf(dockWeedBuf, V(gx, gy, gz), V(gx + Math.cos(ga) * 0.12, gy + 0.012, gz + Math.sin(ga) * 0.12), 0.085, gkCols[Math.round(ga) % 3], UP, 'ivy');
  }
  flushLeaves(dockWeedBuf, leafM, eastScene);
  // 缠绕在栈道斜桩上的旧麻绳系船缆 + 引桥边倾倒的锈铁皮旧水桶
  for (let k = 0; k < 3; k++) {
    const rp = torus(eastScene, M.oak, dockX - 0.82, dockY + 0.38 + k * 0.045, -20.92, 0.105, 0.018, 10);
    rp.rotation.set(Math.PI / 2 + 0.08, 0, 0.06);
  }
  curve(eastScene, M.oak, [[dockX - 0.88, dockY + 0.38, -20.92], [dockX - 0.96, dockY - 0.25, -20.82], [dockX - 1.12, -1.96, -20.68]], 0.016, 8, 5);
  // [HKProps 统一资产库重构 · Class 70] 废除私写水桶，改用资产库标准便携中空蓝塑料水桶（自带真双壁厚碰撞体与 [E] 拾取 / [G] 抛掷交互）
  HKProps.buildUtilityBins(eastScene, {
    variant: 'hollowBucket', x: dockX + 0.54, y: -0.10, z: -17.32,
    ry: 0.55, seed: 619, weathering: 0.78, name: '东湿地栈道旧水桶',
  });

  // [已归位] v68 高架桥墩废墟与南侧公园过渡荒地道具已分别迁回 zones/03_viaduct_rail 与 zones/04_south_park_subway


  // 6) 扩展河道东端水断面（顶面与北断面已与主河道合并为单张连续网格，零重影零接缝！）
  if (window.__riverShared) {
    const rs = window.__riverShared;
    const initY = rs.getWaterY();
    const ewEast = mesh(new T.PlaneGeometry(rs.waterLen, 1), rs.riverSideMat, eastDynamic, false, false);
    ewEast.rotation.y = Math.PI / 2;
    const syncEastWater = (wy, by, h, midY) => {
      ewEast.scale.y = h; ewEast.position.set(eX1 - 0.01, midY, rs.waterCZ);
      if (window.__noseWaterG) window.__noseWaterG.position.y = wy + 0.02;
    };
    const h0 = Math.max(0.05, initY - rs.bedY);
    syncEastWater(initY, rs.bedY, h0, (initY + rs.bedY) * 0.5);
    window.__onEastWaterLevel = syncEastWater;
  }
  // 扩展河道游动鱼群（统一平滑转向 + 鱼间切向防颤抖碰撞 + 避障 + 仅被动搁浅拍打 + 偶发跃水，彻底消除 t*surge 极速瞬移！）
  const eastFish = [];
  for (let i = 0; i < 6; i++) {
    const ix = 23.2 + i * 1.85, iz = -24.5 - (i % 3) * 2.35;
    const fg = group(eastDynamic, ix, -2.75 - (i % 2) * 0.30, iz);
    ellipsoid(fg, i % 2 ? M.coral : M.cream, 0, 0, 0, 0.16, 0.06, 0.05, smoothStone);
    const tail = box(fg, i % 2 ? M.coral : M.cream, -0.16, 0, 0, 0.08, 0.07, 0.015);
    const poolNode = { x: ix, z: iz, y: -2.75, r: 0.18, stranded: false };
    (window.__surfaceFishPool = window.__surfaceFishPool || []).push(poolNode);
    eastFish.push({
      g: fg, tail, poolNode,
      cx: 25.0 + i * 1.4, cz: -26.2 - (i % 3) * 1.6,
      rx: 2.2 + (i % 2) * 0.8, rz: 1.6 + (i % 3) * 0.5,
      x: ix, z: iz, y: -2.75, yaw: i * 1.1,
      tx: ix + 0.8, tz: iz - 0.6, speed: 0.32,
      spd: 0.30 + (i % 3) * 0.05, ph: i * 1.3, depthOff: 0.30 + (i % 3) * 0.08,
      act: 'cruise', actT: 1.8 + i * 0.7, sepCd: 0,
      flopSide: (i % 2 === 0 ? 1 : -1), flopCd: 0.4 + i * 0.25, flopT: -1, flopDir: Math.random() * TAU, roll: 0,
      pitch: 0, jumpT: -1, jumpH: 0.25, breachCd: 6.0 + i * 2.9 + Math.random() * 5.0
    });
  }
  let _efLastT = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - _efLastT)); _efLastT = t;
    const wy = window.__riverShared ? window.__riverShared.getWaterY() : -2.15;
    const _efBedAt = (px, pz) => {
      const rb = (px > 19.45 && typeof window.__eastBankY === 'function')
        ? window.__eastBankY(px, pz)
        : ((window.__legacyNorthAnimals && typeof window.__legacyNorthAnimals.riverBedY === 'function')
          ? window.__legacyNorthAnimals.riverBedY(px, pz) : -4.02);
      return typeof window.__riverStoneSurfaceY === 'function' ? window.__riverStoneSurfaceY(px, pz, rb) : rb;
    };
    const _efPool = window.__surfaceFishPool || [];
    for (const f of eastFish) {
      if (f.sepCd > 0) f.sepCd = Math.max(0, f.sepCd - dt);
      const localDepth = wy - _efBedAt(f.x, f.z);
      const isStranded = localDepth <= 0.03;
      if (isStranded) {
        f.jumpT = -1;
        f.speed = mix(f.speed, 0, Math.min(1, dt * 8));
        if (f.flopT < 0) {
          f.flopCd -= dt;
          if (f.flopCd <= 0) {
            f.flopT = 0; f.flopCd = 0.55 + Math.random() * 0.65;
            f.flopDir = Math.random() * TAU; f.flopSide = Math.random() < 0.5 ? 1 : -1;
          }
        }
        let hopY = 0, burst = 0;
        if (f.flopT >= 0) {
          f.flopT += dt / 0.42;
          if (f.flopT >= 1) f.flopT = -1;
          else {
            burst = Math.sin(f.flopT * Math.PI);
            hopY = Math.pow(burst, 1.1) * 0.055;
            const flopSpd = 0.52 * burst;
            f.x = clamp(f.x + Math.sin(f.flopDir) * flopSpd * dt, 20.5, 34.8);
            f.z = clamp(f.z + Math.cos(f.flopDir) * flopSpd * dt, -33.2, -19.0);
            f.yaw = f.flopDir + f.flopSide * Math.sin(f.flopT * TAU) * 0.5;
          }
        }
        f.y = mix(f.y, _efBedAt(f.x, f.z) + 0.034, Math.min(1, dt * 12));
        f.roll = mix(f.roll, f.flopSide * (1.35 - burst * 0.45), Math.min(1, dt * 12));
        f.pitch = mix(f.pitch, 0, Math.min(1, dt * 10));
        f.g.position.set(f.x, f.y + hopY, f.z);
        f.g.rotation.set(f.roll, f.yaw - Math.PI * 0.5, f.pitch);
        f.tail.rotation.y = Math.sin(t * (burst > 0.05 ? 26.0 : 6.0) + f.ph) * (burst > 0.05 ? 0.62 : 0.22);
      } else {
        f.flopT = -1;
        f.roll = mix(f.roll, 0, Math.min(1, dt * 10));
        f.actT -= dt;
        if (f.actT <= 0) {
          const r = Math.random();
          f.act = r < 0.65 ? 'cruise' : (r < 0.86 ? 'pause' : 'burst');
          f.actT = f.act === 'burst' ? 1.1 : (2.0 + Math.random() * 2.5);
        }
        const targetSpd = f.act === 'pause' ? 0.06 : (f.act === 'burst' ? 0.66 : f.spd);
        f.speed = mix(f.speed, targetSpd, Math.min(1, dt * 5.0));

        const dx = f.tx - f.x, dz = f.tz - f.z, dist = Math.hypot(dx, dz);
        if (dist < 0.40 || (wy - _efBedAt(f.tx, f.tz)) < 0.16) {
          for (let tries = 0; tries < 10; tries++) {
            const a = Math.random() * TAU, rad = 0.25 + Math.random() * 0.75;
            const cx = clamp(f.cx + Math.cos(a) * f.rx * rad, 20.8, 34.5);
            const cz = clamp(f.cz + Math.sin(a) * f.rz * rad, -32.8, -19.5);
            if ((wy - _efBedAt(cx, cz)) >= 0.18) { f.tx = cx; f.tz = cz; break; }
          }
        }
        let dirX = dx / Math.max(0.001, dist), dirZ = dz / Math.max(0.001, dist);
        for (let pi = 0; pi < _efPool.length; pi++) {
          const o = _efPool[pi];
          if (o === f.poolNode) continue;
          const odx = f.x - o.x, odz = f.z - o.z, od = Math.hypot(odx, odz);
          const avoidR = f.poolNode.r + o.r + 0.42;
          if (od < avoidR && od > 0.001) {
            const w = (avoidR - od) / avoidR;
            const nx = odx / od, nz = odz / od;
            dirX += (nx * 2.4 - nz * 1.4) * w;
            dirZ += (nz * 2.4 + nx * 1.4) * w;
          }
        }
        const pfx = f.x + Math.sin(f.yaw) * 0.70, pfz = f.z + Math.cos(f.yaw) * 0.70;
        if ((wy - _efBedAt(pfx, pfz)) < 0.14) {
          let bestA = f.yaw + Math.PI, bestD = -9;
          for (let k = 0; k < 6; k++) {
            const ta = f.yaw + (k / 6) * TAU;
            const td = wy - _efBedAt(f.x + Math.sin(ta) * 0.9, f.z + Math.cos(ta) * 0.9);
            if (td > bestD) { bestD = td; bestA = ta; }
          }
          dirX += Math.sin(bestA) * 3.8; dirZ += Math.cos(bestA) * 3.8;
        }
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const fHit = HK.Collide.penetration({ x: f.x + Math.sin(f.yaw) * 0.58, z: f.z + Math.cos(f.yaw) * 0.58, y: f.y, r: 0.24, h: 0.24, aquatic: true });
          if (fHit) {
            const lA = f.yaw + 0.90, rA = f.yaw - 0.90;
            const lH = HK.Collide.penetration({ x: f.x + Math.sin(lA) * 0.62, z: f.z + Math.cos(lA) * 0.62, y: f.y, r: 0.24, h: 0.24, aquatic: true });
            const turnA = !lH ? lA : rA;
            dirX += Math.sin(turnA) * 4.5; dirZ += Math.cos(turnA) * 4.5;
          }
        }
        const wantYaw = Math.atan2(dirX, dirZ);
        let dYaw = wantYaw - f.yaw;
        while (dYaw > Math.PI) dYaw -= TAU;
        while (dYaw < -Math.PI) dYaw += TAU;
        f.yaw += clamp(dYaw, -4.0 * dt, 4.0 * dt);

        const _w3Ef = window.__HIKARI_WILDLIFE_V3__;
        if (_w3Ef && Array.isArray(_w3Ef.dynamicAgents)) {
          for (let ai = 0; ai < _w3Ef.dynamicAgents.length; ai++) {
            const da = _w3Ef.dynamicAgents[ai];
            if (!da || (da.isPlayer && !da.active)) continue;
            const daY = (typeof da.y === 'number') ? da.y : wy;
            if (Math.abs(daY - f.y) > 0.72) continue;
            const adx = f.x - da.x, adz = f.z - da.z, ad = Math.hypot(adx, adz);
            const avR = f.poolNode.r + (da.r || 0.30) + 0.45;
            if (ad < avR && ad > 1e-4) {
              const k = (avR - ad) / avR;
              const rxN = adx / ad, rzN = adz / ad;
              dirX += (rxN * 1.7 + (-rzN) * 1.35) * k;
              dirZ += (rzN * 1.7 + ( rxN) * 1.35) * k;
            }
          }
          const _newYaw = Math.atan2(dirX, dirZ);
          let _dY2 = _newYaw - f.yaw;
          while (_dY2 > Math.PI) _dY2 -= TAU;
          while (_dY2 < -Math.PI) _dY2 += TAU;
          f.yaw += clamp(_dY2, -4.4 * dt, 4.4 * dt);
        }

        const stepSpd = Math.min(0.88, Math.max(localDepth < 0.14 ? 0.40 : 0.0, f.speed));
        const nx = clamp(f.x + Math.sin(f.yaw) * stepSpd * dt, 20.5, 34.8);
        const nz = clamp(f.z + Math.cos(f.yaw) * stepSpd * dt, -33.2, -19.0);
        const nextDepth = wy - _efBedAt(nx, nz);
        if (nextDepth >= 0.09 || (localDepth < 0.14 && nextDepth >= localDepth - 0.004)) {
          f.x = nx; f.z = nz;
        } else {
          let bestA = f.yaw + 2.2 * dt, bestD = localDepth;
          for (let k = 0; k < 8; k++) {
            const ta = (k / 8) * TAU;
            const td = wy - _efBedAt(f.x + Math.sin(ta) * 0.65, f.z + Math.cos(ta) * 0.65);
            if (td > bestD) { bestD = td; bestA = ta; }
          }
          let dBA = bestA - f.yaw;
          while (dBA > Math.PI) dBA -= TAU;
          while (dBA < -Math.PI) dBA += TAU;
          f.yaw += clamp(dBA, -5.2 * dt, 5.2 * dt);
          if (bestD > localDepth + 0.01) {
            f.x = clamp(f.x + Math.sin(bestA) * stepSpd * 0.72 * dt, 20.5, 34.8);
            f.z = clamp(f.z + Math.cos(bestA) * stepSpd * 0.72 * dt, -33.2, -19.0);
            f.tx = clamp(f.x + Math.sin(bestA) * 1.8, 20.8, 34.5);
            f.tz = clamp(f.z + Math.cos(bestA) * 1.8, -32.8, -19.5);
          }
        }

        let jumpY = 0, wantPitch = 0, jumpRoll = 0;
        if (f.jumpT >= 0) {
          f.jumpT += dt / 1.05;
          if (f.jumpT >= 1) {
            f.jumpT = -1; f._tookOff = false; f._splashedDown = false;
          } else if (window.__computeFishBreach) {
            const br = window.__computeFishBreach(f.jumpT, wy - f.y, f.jumpH || 0.46, f.jumpDir || 1);
            jumpY = br.y; wantPitch = -br.pitch; jumpRoll = br.roll;
            if (br.phase === 'air' && !f._tookOff) {
              f._tookOff = true;
              if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(f.x, wy, f.z, 6);
            }
            if (br.phase === 'plunge' && !f._splashedDown) {
              f._splashedDown = true;
              if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(f.x, wy, f.z, 9);
            }
            if (br.spdMul > 1.1) {
              const jnx = clamp(f.x + Math.sin(f.yaw) * 0.52 * br.spdMul * dt, 20.6, 34.7);
              const jnz = clamp(f.z + Math.cos(f.yaw) * 0.52 * br.spdMul * dt, -33.0, -19.2);
              if ((wy - _efBedAt(jnx, jnz)) >= 0.10) { f.x = jnx; f.z = jnz; }
            }
          }
        } else {
          f.breachCd -= dt;
          if (f.breachCd <= 0) {
            f.breachCd = 8.0 + Math.random() * 10.0;
            if (localDepth >= 0.28) { f.jumpT = 0; f._tookOff = false; f._splashedDown = false; f.jumpH = 0.42 + Math.random() * 0.18; f.jumpDir = Math.random() > 0.5 ? 1 : -1; }
          }
        }

        for (let pi = 0; pi < _efPool.length; pi++) {
          const o = _efPool[pi];
          if (o === f.poolNode) continue;
          const odx = f.x - o.x, odz = f.z - o.z, od = Math.hypot(odx, odz);
          const minD = f.poolNode.r + o.r;
          if (od < minD && od > 1e-4) {
            const push = (minD - od) * 0.52;
            const px = f.x + (odx / od) * push, pz = f.z + (odz / od) * push;
            if ((wy - _efBedAt(px, pz)) >= 0.08) { f.x = px; f.z = pz; }
            if (f.sepCd <= 0) {
              const awayA = Math.atan2(odx, odz) + 0.35;
              f.tx = clamp(f.x + Math.sin(awayA) * 1.4, 20.8, 34.5);
              f.tz = clamp(f.z + Math.cos(awayA) * 1.4, -32.8, -19.5);
              f.sepCd = 0.55;
            }
          }
        }
        if (_w3Ef && Array.isArray(_w3Ef.dynamicAgents)) {
          for (let ai = 0; ai < _w3Ef.dynamicAgents.length; ai++) {
            const da = _w3Ef.dynamicAgents[ai];
            if (!da || (da.isPlayer && !da.active)) continue;
            const daY = (typeof da.y === 'number') ? da.y : wy;
            if (Math.abs(daY - f.y) > 0.72) continue;
            const adx = f.x - da.x, adz = f.z - da.z, ad = Math.hypot(adx, adz);
            const minD = f.poolNode.r + (da.r || 0.30) + 0.04;
            if (ad < minD && ad > 1e-4) {
              const push = Math.min(0.075, (minD - ad) * 0.85);
              const px = clamp(f.x + (adx / ad) * push, 20.5, 34.8);
              const pz = clamp(f.z + (adz / ad) * push, -33.2, -19.0);
              if ((wy - _efBedAt(px, pz)) >= 0.06) { f.x = px; f.z = pz; }
            }
          }
        }
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const rOut = HK.Collide.resolveCircle({ x: f.x, z: f.z, y: f.y, r: 0.22, h: 0.22, aquatic: true });
          if (rOut.hit) { f.x = rOut.x; f.z = rOut.z; }
        }

        const curB = _efBedAt(f.x, f.z);
        const minY = curB + 0.05, maxY = Math.max(minY, wy - 0.06);
        f.y = mix(f.y, clamp(wy - f.depthOff, minY, maxY), Math.min(1, dt * 6.0));
        f.pitch = mix(f.pitch, wantPitch, Math.min(1, dt * 10.0));
        f.g.position.set(f.x, f.y + Math.sin(t * 2.8 + f.ph) * 0.012 + jumpY, f.z);
        // eastFish 局部头朝 +X，旋转 y = yaw - PI/2 使 +X 精准对准 (sin(yaw), cos(yaw)) 前进方向
        f.g.rotation.set(f.roll, f.yaw - Math.PI * 0.5, f.pitch);
        f.tail.rotation.y = Math.sin(t * (f.jumpT >= 0 ? 20.0 : 9.0) + f.ph) * (f.jumpT >= 0 ? 0.55 : 0.36);
      }
      f.poolNode.x = f.x; f.poolNode.z = f.z; f.poolNode.y = f.g.position.y;
      f.poolNode.stranded = (wy - _efBedAt(f.x, f.z)) <= 0.03;
    }
  });
})();


