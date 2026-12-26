// ============================================================================
// core/props/industrial_infra.js — 【公共资产包】工业基建与建筑外挂包 (v2.0)
// 包含：concretePipes / pipesAndValves / acOutdoorUnit / wallUtilities / utilityPole / railAndWorkYard
// 规范：L2 四级材质做旧 · 0 随机值 · 0 PointLight · 精确接地/贴墙
// ============================================================================
(function registerIndustrialInfraPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;

  // ==================== 1. 钟口水泥涵管（concretePipes · L2 四级） ====================
  function buildConcretePipes(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'pyramid3'; // single | pyramid3
    const root = HKP.createPropRoot(parent, opts, `prop_pipes_${variant}`);
    const concMat = HKP.makeWeatheredMat(0xa4a29a, { seed: 601, weathering, style: 'concrete' });
    const innerMat = HKP.makeWeatheredMat(0x52524e, { seed: 602, weathering, style: 'concrete', noSnow: true });
    const woodMat = HKP.makeWeatheredMat(0x7c5a38, { seed: 603, weathering, style: 'wood' });

    const makePipe = (target, name) => {
      const pg = group(target, 0, 0, 0, name);
      const R = 0.42, t = 0.068, L = 1.48;
      // 外壁厚管（使用 LatheGeometry 做出真实钟口倒角与内壁）
      const pts = [
        new T.Vector2(R - t, -L * 0.5),
        new T.Vector2(R, -L * 0.5),
        new T.Vector2(R, L * 0.34),
        new T.Vector2(R + 0.055, L * 0.37),
        new T.Vector2(R + 0.055, L * 0.5),
        new T.Vector2(R - t + 0.02, L * 0.5),
        new T.Vector2(R - t, L * 0.38),
        new T.Vector2(R - t, -L * 0.5),
      ];
      const geo = new T.LatheGeometry(pts, 24);
      geo.rotateX(Math.PI * 0.5);
      mesh(geo, concMat, pg, true, true);
      // 闭环双壁厚 LatheGeometry 已具备完整实体内腔，移除单面内衬环以彻底消除背面剔除穿帮缝！
      return pg;
    };

    // 构造真实贴合管身弧度的直角三角形木楔块（坐落于枕木顶面 y=0.055，斜面紧贴半径 R=0.42 水泥管外壁，0 悬空！）
    const makeWedge = (target, wx, wy, wz, dirX) => {
      // dirX = +1 表示在管右侧（斜面向左贴管），dirX = -1 表示在管左侧（斜面向右贴管）
      const sh = new T.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(dirX * 0.18, 0);
      sh.lineTo(dirX * 0.18, 0.13);
      sh.closePath();
      const wg = new T.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 });
      wg.translate(0, 0, -0.06);
      const wm = mesh(wg, woodMat, target, true, true);
      wm.position.set(wx, wy, wz);
    };

    const parts = {};
    // ===== v3.2 显式精雕碰撞：真中空水泥涵管 =====
    // 管身由 LatheGeometry 绕 Y 轴车削后 rotateX(90°) 平躺，轴向为局部 Z（全长 1.48m，外径 R=0.42，壁厚 t=0.068）。
    // 每根管沿圆周拆 8 段纵向 hollow_wall OBB，完整保留角色/小动物可爬行的真中空管腔；
    // 钟口加厚段（局部 z=0.548..0.740，外径 0.475）另加 8 段薄壁环，绝不包成实心圆柱。
    const cpCols = [];
    const CP_R = 0.42, CP_T = 0.068, CP_L = 1.48, CP_N = 8;
    const addHollowPipeCols = (prefix, pipeNode) => {
      const rMid = CP_R - CP_T * 0.5;
      const segW = 2 * CP_R * Math.sin(Math.PI / CP_N) + 0.008;
      const bellR = CP_R + 0.055;
      const bellMid = (CP_R + bellR) * 0.5;
      const bellW = 2 * bellR * Math.sin(Math.PI / CP_N) + 0.008;
      for (let i = 0; i < CP_N; i++) {
        const a = (i / CP_N) * TAU;
        const h = a * 0.5;
        const q = [0, 0, Math.sin(h), Math.cos(h)]; // 绕管轴 Z 旋转 a
        cpCols.push({
          id: `${prefix}_wall_${i}`, kind: 'hollow_wall', shape: 'obb',
          center: [Math.cos(a) * rMid, Math.sin(a) * rMid, 0], size: [CP_T, segW, CP_L], quat: q, node: pipeNode,
        });
        cpCols.push({
          id: `${prefix}_bell_${i}`, kind: 'hollow_wall', shape: 'obb',
          center: [Math.cos(a) * bellMid, Math.sin(a) * bellMid, 0.644], size: [0.055, bellW, 0.192], quat: q, node: pipeNode,
        });
      }
    };
    const addChockCols = (xHalf, wedgeX) => {
      // 防滚木楔为贴合管壁外圆弧的直角三角形：用沿斜面倾角（atan2(0.13,0.18)≈0.6255 rad）旋转的紧凑 OBB，
      // 严丝合缝位于水泥管外径 R=0.42 之外，彻底杜绝矩形盒内上角刺穿真中空管腔！
      const wAng = Math.atan2(0.13, 0.18);
      const qR = [0, 0, Math.sin(wAng * 0.5), Math.cos(wAng * 0.5)];
      const qL = [0, 0, Math.sin(-wAng * 0.5), Math.cos(-wAng * 0.5)];
      [-0.44, 0.18].forEach((sz, si) => {
        cpCols.push({ id: `cp_sleeper_${si}`, kind: 'solid', shape: 'obb', box: [-xHalf, xHalf, 0, 0.055, sz - 0.065, sz + 0.065] });
        cpCols.push({ id: `cp_wedge_l_${si}`, kind: 'solid', shape: 'obb', center: [-(wedgeX + 0.105), 0.088, sz], size: [0.160, 0.068, 0.120], quat: qL });
        cpCols.push({ id: `cp_wedge_r_${si}`, kind: 'solid', shape: 'obb', center: [ (wedgeX + 0.105), 0.088, sz], size: [0.160, 0.068, 0.120], quat: qR });
      });
    };

    if (variant === 'single') {
      const p = makePipe(root, 'cp_barrel');
      p.position.y = 0.475; // 管身底 y=0.055，后端钟口底 y=0.000
      addHollowPipeCols('cp_barrel', p);
      addChockCols(0.46, 0.15);
      const chockG = group(root, 0, 0, 0, 'cp_chocks');
      // 两条通长垫底枕木（高 0.055m，顶面严格托住管身底面 y=0.055，彻底告别管身悬空！）
      for (const sz of [-0.44, 0.18]) {
        rounded(chockG, woodMat, 0, 0.0275, sz, 0.92, 0.055, 0.13, 0.006);
        // 紧贴管身两侧曲面的三角防滚木楔（内尖在 ±0.16 贴紧圆弧底，外背在 ±0.34 高 0.13 顶死管壁！）
        makeWedge(chockG, -0.15, 0.055, sz, -1);
        makeWedge(chockG,  0.15, 0.055, sz,  1);
      }
      parts.barrel = p;
      parts.chocks = chockG;
    } else {
      // 真实土木工程钟口管叠放：顶管反向 180°，下两管坐落于通长垫底枕木上，外侧加三角木楔顶死，0 悬空！
      const bl = makePipe(root, 'cp_BL'); bl.position.set(-0.48, 0.475, 0);
      const br = makePipe(root, 'cp_BR'); br.position.set(0.48, 0.475, 0);
      const top = makePipe(root, 'cp_Top');
      top.rotation.y = Math.PI;
      top.position.set(0, 0.475 + 0.752, 0);
      addHollowPipeCols('cp_bl', bl);
      addHollowPipeCols('cp_br', br);
      addHollowPipeCols('cp_top', top);
      addChockCols(0.94, 0.63);
      const chockG = group(root, 0, 0, 0, 'cp_chocks');
      for (const sz of [-0.44, 0.18]) {
        rounded(chockG, woodMat, 0, 0.0275, sz, 1.88, 0.055, 0.13, 0.006);
        makeWedge(chockG, -0.63, 0.055, sz, -1);
        makeWedge(chockG,  0.63, 0.055, sz,  1);
      }
      parts.pipeBL = bl; parts.pipeBR = br; parts.pipeTop = top; parts.chocks = chockG;
    }

    root.userData.colliders = cpCols;
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, parts, 'industrial_infra/concretePipes', seed, weathering);
  }

  // ==================== 2. 工业管阀 / 配电箱 / 壁挂表箱（pipesAndValves · L2 四级） ====================
  function buildPipesAndValves(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'valveAssembly'; // valveAssembly | breakerBox | wallMeterBox
    const tier = HKP.getWearTier(weathering);
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_ind_${variant}`);
    root.userData.__hkAllowGuardedFlatten = true;
    const steelMat = HKP.makeWeatheredMat(0x6e767c, { seed: 611, weathering, style: 'metal' });
    const rustPipeMat = HKP.makeWeatheredMat(0x7c543c, { seed: 612, weathering, style: 'metal' });
    const redMat = HKP.makeWeatheredMat(0xb8362a, { seed: 613, weathering, style: 'paint' });
    const boxMat = HKP.makeWeatheredMat(0x68726a, { seed: 614, weathering, style: 'paint' });
    const darkMat = HKP.makeWeatheredMat(0x282b30, { seed: 615, weathering, style: 'metal' });
    const concMat = HKP.makeWeatheredMat(0x96958e, { seed: 616, weathering, style: 'concrete' });

    const addFlange = (target, x, y, z, axis, r) => {
      const fg = group(target, x, y, z);
      if (axis === 'x') fg.rotation.z = Math.PI * 0.5;
      else if (axis === 'z') fg.rotation.x = Math.PI * 0.5;
      cylinder(fg, steelMat, [0, -0.018, 0], [0, 0.018, 0], r, 12);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        cylinder(fg, darkMat, [Math.cos(a) * r * 0.78, -0.024, Math.sin(a) * r * 0.78], [Math.cos(a) * r * 0.78, 0.024, Math.sin(a) * r * 0.78], 0.008, 6);
      }
    };

    if (variant === 'valveAssembly') {
      const pipesG = group(root, 0, 0, 0, 'pv_pipes');
      const wheelG = group(root, 0, 0, 0, 'pv_handwheel');
      const gaugeG = group(root, 0, 0, 0, 'pv_gauge');

      // 底部混凝土基座 + 6 螺栓法兰
      rounded(pipesG, concMat, 0, 0.05, 0, 0.34, 0.10, 0.34, 0.012);
      addFlange(pipesG, 0, 0.115, 0, 'y', 0.105);
      // 垂直主立管 + 水平支管 + 法兰接口
      cylinder(pipesG, rustPipeMat, [0, 0.10, 0], [0, 1.56, 0], 0.052, 12);
      cylinder(pipesG, steelMat, [-0.52, 1.06, 0], [0.52, 1.06, 0], 0.044, 12);
      addFlange(pipesG, -0.34, 1.06, 0, 'x', 0.082);
      addFlange(pipesG, 0.34, 1.06, 0, 'x', 0.082);
      // 十字阀体加强块
      rounded(pipesG, steelMat, 0, 1.06, 0, 0.15, 0.16, 0.15, 0.018);

      // 红色六辐铸铁手轮
      const whPiv = group(wheelG, 0, 1.06, 0.14);
      cylinder(whPiv, steelMat, [0, 0, -0.08], [0, 0, 0.02], 0.018, 8);
      torus(whPiv, redMat, 0, 0, 0.02, 0.15, 0.016, 20);
      cylinder(whPiv, redMat, [0, 0, 0.005], [0, 0, 0.035], 0.032, 8);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        cylinder(whPiv, redMat, [0, 0, 0.02], [Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.02], 0.010, 6);
      }

      // 工业机械压力表（去静态死指针 -> 真实 3D 活动指针 + 玻璃表镜，与手轮旋转实时联动！）
      const brassMat = HKP.makeWeatheredMat(0xc49c3e, { seed: 617, weathering: weathering * 0.6, style: 'metal' });
      const gaugeGlass = HKP.makeWeatheredMat(0x88b4bc, { seed: 620, weathering: weathering * 0.3, style: 'glass', transparent: true, opacity: 0.28, side: T.DoubleSide, noSnow: true });
      gaugeGlass.depthWrite = false;
      cylinder(gaugeG, steelMat, [0.22, 1.09, 0], [0.22, 1.24, 0], 0.012, 8);
      cylinder(gaugeG, brassMat, [0.22, 1.19, 0], [0.22, 1.23, 0], 0.018, 6); // 六角锁紧螺母
      cylinder(gaugeG, steelMat, [0.22, 1.30, -0.026], [0.22, 1.30, 0.026], 0.072, 20);
      torus(gaugeG, darkMat, 0.22, 1.30, 0.027, 0.070, 0.006, 20); // 表盘前压圈
      const gMat = HKP.makePrintMat(`pv_gauge_dyn_${wQ}`, 192, 192, (g, w, h) => {
        g.fillStyle = '#efe9d8'; g.fillRect(0, 0, w, h);
        const cx = 96, cy = 96;
        g.strokeStyle = '#242628'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 84, 0, TAU); g.stroke();
        // 红区警戒弧
        g.strokeStyle = '#c43628'; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, 72, -Math.PI * 0.15, Math.PI * 0.25); g.stroke();
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
          g.strokeStyle = i >= 8 ? '#c03628' : '#242628'; g.lineWidth = i % 2 === 0 ? 4 : 2;
          g.beginPath(); g.moveTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58); g.lineTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76); g.stroke();
        }
        g.fillStyle = '#222'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
        g.fillText('0', cx - 40, cy + 44);
        g.fillText('0.5', cx, cy - 38);
        g.fillText('1.0', cx + 40, cy + 44);
        g.font = 'bold 16px sans-serif'; g.fillText('MPa', cx, 148);
      }, { noSnow: true });
      const gp = mesh(new T.CircleGeometry(0.064, 20), gMat, gaugeG, false, true);
      gp.position.set(0.22, 1.30, 0.027);
      // 真实 3D 可旋转红色指针 + 中心黄铜轴帽 + 透明表镜
      const needlePiv = group(gaugeG, 0.22, 1.30, 0.031, 'pv_gaugeNeedle');
      box(needlePiv, redMat, 0, 0.022, 0, 0.006, 0.052, 0.003, false);
      cylinder(needlePiv, brassMat, [0, 0, -0.002], [0, 0, 0.004], 0.008, 10);
      const gl = mesh(new T.CircleGeometry(0.066, 20), gaugeGlass, gaugeG, false, true);
      gl.position.set(0.22, 1.30, 0.035);

      // 阀门手轮与压力表联动交互（0% -> 0 MPa 左下；100% -> 手轮旋转 2 圈，码表指针顺时针扫至 1.0 MPa 红区！）
      const itValve = {
        id: 'valveWheel', label: '阀门手轮（联动压力表）', type: 'rotate', axis: 'z', range: [0, -TAU * 2],
        node: wheelG, gaugeNeedle: needlePiv, value: 0,
        setValue(v) {
          const cl = Math.max(0, Math.min(1, v));
          this.value = cl;
          whPiv.rotation.z = -cl * TAU * 2;
          needlePiv.rotation.z = Math.PI * 0.75 - cl * Math.PI * 1.5;
        }
      };
      root.userData.interactables = [itValve];
      root.userData.setOpen = (t = 0) => itValve.setValue(t);
      itValve.setValue(opts.openAmount ?? 0);

      // ===== v3.2 显式精雕碰撞：基座/法兰/主管/支管/阀体用 OBB 或 cylinder，手轮轴向 cylinder 挂 whPiv 随旋转 =====
      root.userData.colliders = [
        { id: 'pv_foundation', kind: 'solid', shape: 'obb', box: [-0.17, 0.17, 0, 0.10, -0.17, 0.17] },
        HKP.colliderCylinder('pv_base_flange', [0, 0.097, 0], [0, 0.133, 0], 0.105),
        HKP.colliderCylinder('pv_riser', [0, 0.10, 0], [0, 1.56, 0], 0.052),
        HKP.colliderCylinder('pv_branch', [-0.52, 1.06, 0], [0.52, 1.06, 0], 0.044),
        HKP.colliderCylinder('pv_flange_l', [-0.358, 1.06, 0], [-0.322, 1.06, 0], 0.082),
        HKP.colliderCylinder('pv_flange_r', [0.322, 1.06, 0], [0.358, 1.06, 0], 0.082),
        { id: 'pv_valve_body', kind: 'solid', shape: 'obb', box: [-0.075, 0.075, 0.98, 1.14, -0.075, 0.075] },
        HKP.colliderCylinder('pv_wheel_stem', [0, 0, -0.08], [0, 0, 0.02], 0.018, { node: whPiv }),
        HKP.colliderCylinder('pv_handwheel', [0, 0, 0.004], [0, 0, 0.036], 0.168, { node: whPiv }),
        HKP.colliderCylinder('pv_gauge_stem', [0.22, 1.09, 0], [0.22, 1.24, 0], 0.012),
        HKP.colliderCylinder('pv_gauge_nut', [0.22, 1.19, 0], [0.22, 1.23, 0], 0.018),
        HKP.colliderCylinder('pv_gauge_dial', [0.22, 1.30, -0.030], [0.22, 1.30, 0.042], 0.076),
      ];

      root.userData.__hkDynamicParts = [needlePiv, whPiv];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { pipes: pipesG, handwheel: wheelG, gauge: gaugeG }, 'industrial_infra/pipesAndValves', seed, weathering);

    } else if (variant === 'breakerBox') {
      // 落地立柱式工业配电箱（可开合独立门 door + 内部空开模块 + 256px 高压警示贴图）
      const boxG = group(root, 0, 0, 0, 'bb_box');
      const doorG = group(root, 0, 0, 0, 'bb_door');
      const condG = group(root, 0, 0, 0, 'bb_conduit');

      rounded(boxG, concMat, 0, 0.06, 0, 0.42, 0.12, 0.34, 0.012);
      cylinder(condG, steelMat, [0, 0.12, 0], [0, 0.92, 0], 0.036, 10);
      // 进出线镀锌钢管 + 顶部防水弯头
      cylinder(condG, steelMat, [-0.14, 1.58, -0.02], [-0.14, 2.02, -0.02], 0.018, 8);
      cylinder(condG, steelMat, [0.14, 1.58, -0.02], [0.14, 1.94, -0.02], 0.016, 8);
      // 真中空 5 面实体钢制配电箱外壳（背板+顶+底+左+右，打开门是真实深腔与空开配电盘！）
      const bW = 0.52, bH = 0.68, bD = 0.26, bT = 0.018;
      box(boxG, boxMat, 0, 1.24, -bD * 0.5 + bT * 0.5, bW, bH, bT, true); // 背板
      box(boxG, boxMat, 0, 1.24 + bH * 0.5 - bT * 0.5, 0, bW, bT, bD, true); // 顶板
      box(boxG, boxMat, 0, 1.24 - bH * 0.5 + bT * 0.5, 0, bW, bT, bD, true); // 底板
      box(boxG, boxMat, -bW * 0.5 + bT * 0.5, 1.24, 0, bT, bH - bT * 2, bD, true); // 左壁
      box(boxG, boxMat,  bW * 0.5 - bT * 0.5, 1.24, 0, bT, bH - bT * 2, bD, true); // 右壁
      rounded(boxG, boxMat, 0, 1.59, 0.015, 0.56, 0.036, 0.30, 0.008); // 防雨檐
      // 高精工业配电盘内构：浅灰钢内衬板 + 两侧理线槽 + 三相主断路器(可扳动闸刀) + 4 路分路空开 + 回路铭牌 + 铜/地汇流排 + 彩色编束导线！
      const innerPlateMat = HKP.makeWeatheredMat(0xd6d4ca, { seed: 621, weathering: weathering * 0.5, style: 'paint', noSnow: true });
      const mcbBodyMat = HKP.makeWeatheredMat(0xe2e0d8, { seed: 622, weathering: weathering * 0.4, style: 'plastic', noSnow: true });
      const copperMat = HKP.makeWeatheredMat(0xb86e38, { seed: 623, weathering: weathering * 0.5, style: 'metal', noSnow: true });
      const wireRed = HKP.makeWeatheredMat(0xc43628, { seed: 624, weathering: 0.1, style: 'plastic', noSnow: true });
      const wireBlue = HKP.makeWeatheredMat(0x2c629c, { seed: 625, weathering: 0.1, style: 'plastic', noSnow: true });
      const wireWhite = HKP.makeWeatheredMat(0xeae6da, { seed: 626, weathering: 0.1, style: 'plastic', noSnow: true });
      const wireGreen = HKP.makeWeatheredMat(0x3a8448, { seed: 627, weathering: 0.1, style: 'plastic', noSnow: true });
      const ductMat = HKP.makeWeatheredMat(0x525a62, { seed: 628, weathering: weathering * 0.5, style: 'plastic', noSnow: true });

      const backZ = -bD * 0.5 + 0.028;
      box(boxG, innerPlateMat, 0, 1.24, backZ, 0.44, 0.60, 0.012, false);
      // 左右垂直塑料理线槽
      for (const dx of [-0.195, 0.195]) box(boxG, ductMat, dx, 1.24, backZ + 0.024, 0.032, 0.54, 0.038, false);
      const _tagBreakerPower = (o) => {
        if (!o) return o;
        o.userData = o.userData || {};
        o.userData.interactTag = 'breakerPower';
        return o;
      };
      // 顶部：三相主断路器 MCCB（深灰塑壳 + 上下铜接线端子 + 独立可交互主闸刀手柄！）
      const mainBreakerBody = _tagBreakerPower(rounded(boxG, darkMat, -0.05, 1.41, backZ + 0.036, 0.145, 0.135, 0.058, 0.006));
      mainBreakerBody.name = 'bb_mainBreaker';
      const mainLbl = HKP.makePrintMat(`bb_main_${wQ}`, 128, 48, (g, w, h) => {
        g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c43628'; g.fillRect(0, 0, 14, h);
        g.fillStyle = '#1e2022'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('主幹 60A', 70, 31);
      }, { noSnow: true });
      const mainLblMesh = _tagBreakerPower(mesh(new T.PlaneGeometry(0.11, 0.036), mainLbl, boxG, false, true));
      mainLblMesh.position.set(-0.05, 1.448, backZ + 0.066);
      const mainSwPiv = _tagBreakerPower(group(boxG, -0.05, 1.395, backZ + 0.064, 'bb_mainSwitch'));
      const mainSwHandle = _tagBreakerPower(rounded(mainSwPiv, redMat, 0, 0.012, 0.016, 0.058, 0.022, 0.032, 0.004));
      mainSwHandle.name = 'bb_mainSwitchHandle';
      // 右上：小型电源指示模块（含通电绿/故障红自发光指示灯 + 短路电火花）
      const mainIndModule = _tagBreakerPower(rounded(boxG, mcbBodyMat, 0.105, 1.41, backZ + 0.032, 0.095, 0.125, 0.048, 0.005));
      mainIndModule.name = 'bb_mainIndicator';
      const bbRedLed = new T.MeshStandardMaterial({ color: 0x701818, emissive: 0xff2820, emissiveIntensity: 0 });
      const bbGrnLed = new T.MeshStandardMaterial({ color: 0x1a5028, emissive: 0x38e868, emissiveIntensity: 0 });
      box(boxG, bbRedLed, 0.105, 1.43,  backZ + 0.058, 0.024, 0.016, 0.010, false);
      box(boxG, bbGrnLed, 0.105, 1.385, backZ + 0.058, 0.024, 0.016, 0.010, false);
      const bbSpark = HKP.createSparkFx(boxG, -0.05, 1.41, backZ + 0.08);

      // 中层：拉丝铝 DIN 导轨 + 4 路分路 MCB 断路器 + 回路印刷标签条
      box(boxG, steelMat, 0, 1.21, backZ + 0.016, 0.34, 0.028, 0.012, false);
      for (let i = 0; i < 4; i++) {
        const mx = -0.115 + i * 0.076;
        _tagBreakerPower(rounded(boxG, mcbBodyMat, mx, 1.21, backZ + 0.040, 0.058, 0.112, 0.048, 0.004));
        _tagBreakerPower(box(boxG, darkMat, mx, 1.21, backZ + 0.068, 0.034, 0.018, 0.018, false)); // 拨片开关
        _tagBreakerPower(box(boxG, copperMat, mx, 1.258, backZ + 0.048, 0.016, 0.012, 0.012, false)); // 上接线端子
        _tagBreakerPower(box(boxG, copperMat, mx, 1.162, backZ + 0.048, 0.016, 0.012, 0.012, false)); // 下接线端子
      }
      const circLbl = HKP.makePrintMat(`bb_circ_${wQ}`, 256, 36, (g, w, h) => {
        g.fillStyle = '#f2eee0'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#333'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
        const names = ['1·照明', '2·動力', '3·空調', '4·予備'];
        g.fillStyle = '#1e2022'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center';
        names.forEach((n, idx) => { g.fillText(n, 32 + idx * 64, 24); if (idx > 0) { g.beginPath(); g.moveTo(idx * 64, 0); g.lineTo(idx * 64, h); g.stroke(); } });
      }, { noSnow: true });
      mesh(new T.PlaneGeometry(0.30, 0.036), circLbl, boxG, false, true).position.set(0, 1.125, backZ + 0.014);

      // 底层：零线铜汇流排 + 接地汇流排 + 彩色绝缘进出线束
      box(boxG, copperMat, -0.075, 1.03, backZ + 0.022, 0.14, 0.022, 0.020, false);
      box(boxG, wireGreen,  0.085, 1.03, backZ + 0.022, 0.14, 0.022, 0.020, false);
      const wireMats = [wireRed, wireWhite, wireBlue, wireGreen];
      for (let i = 0; i < 4; i++) {
        const wx = -0.115 + i * 0.076;
        curve(boxG, wireMats[i], [[wx, 1.26, backZ + 0.046], [wx, 1.305, backZ + 0.042], [-0.08 + i * 0.02, 1.345, backZ + 0.042]], 0.0045, 8, 5);
        curve(boxG, wireMats[i], [[wx, 1.16, backZ + 0.046], [wx, 1.08, backZ + 0.036], [i < 2 ? -0.10 + i * 0.04 : 0.05 + (i - 2) * 0.04, 1.03, backZ + 0.026]], 0.0045, 8, 5);
      }
      // 顶部进线三色主缆
      for (let i = 0; i < 3; i++) {
        curve(boxG, wireMats[i], [[-0.14 + i * 0.014, 1.56, backZ + 0.03], [-0.09 + i * 0.025, 1.50, backZ + 0.042], [-0.08 + i * 0.028, 1.475, backZ + 0.042]], 0.006, 8, 5);
      }

      // 独立铰接箱门（铰链位于左侧 x = -0.25，支持 setOpen(t) 平滑开关门！）
      const dPiv = group(doorG, -0.25, 1.24, 0.128);
      rounded(dPiv, boxMat, 0.25, 0, 0.012, 0.50, 0.64, 0.024, 0.008);
      // 左右铰链与旋转门锁
      for (const hy of [-0.20, 0.20]) cylinder(dPiv, darkMat, [0, hy - 0.03, 0.016], [0, hy + 0.03, 0.016], 0.010, 6);
      rounded(dPiv, steelMat, 0.44, -0.02, 0.028, 0.032, 0.09, 0.020, 0.004);
      // 256px 昭和高压警示贴图
      const warnMat = HKP.makePrintMat(`bb_warn_${wQ}`, 192, 128, (g, w, h) => {
        g.fillStyle = '#e0b82e'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1e2022'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
        // 闪电符号
        g.fillStyle = '#c43628';
        g.beginPath(); g.moveTo(46, 20); g.lineTo(28, 66); g.lineTo(44, 66); g.lineTo(34, 108); g.lineTo(66, 56); g.lineTo(48, 56); g.closePath(); g.fill();
        g.fillStyle = '#1e2022'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
        g.fillText('高圧危険', 128, 58);
        g.font = 'bold 18px sans-serif'; g.fillText('配電盤 B-04', 128, 94);
        if (tier >= 2) { g.fillStyle = `rgba(110,66,38,${tier === 3 ? 0.36 : 0.18})`; g.fillRect(0, 0, w, h); }
      }, { noSnow: true });
      const wp = mesh(new T.PlaneGeometry(0.28, 0.19), warnMat, dPiv, false, true);
      wp.position.set(0.25, 0.06, 0.026);

      const itBrkDoor = { id: 'door', label: '配电箱铁门', type: 'hinge', axis: 'y', range: [0, -1.85], node: doorG, value: 0, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; dPiv.rotation.y = -cl * 1.85; } };
      const itMainSw  = { id: 'mainSwitch', label: '主断路器闸刀 (ON/OFF)', type: 'hinge', axis: 'x', range: [-0.45, 0.45], node: mainSwPiv, value: 0, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; mainSwPiv.rotation.x = -0.45 + cl * 0.90; } };
      root.userData.interactables = [itBrkDoor, itMainSw];
      root.userData.setOpen = (t = 0) => itBrkDoor.setValue(t);
      itBrkDoor.setValue(opts.openAmount ?? 0);
      itMainSw.setValue(0);
      let bbT = 0, bbTripT = 0;
      HKP.attachElectronicFX(root, {
        id: 'breakerPower', label: '主断路器合闸测试',
        quickButtons: [{ label: '⚡ 主断路器合闸测试', tag: 'breakerPower' }],
        onTrigger(api) {
          if (itBrkDoor.value < 0.5) HKP.tweenInteractable(itBrkDoor, 0.85, { duration: 0.55 });
          if (tier <= 1) {
            if (api.state === 'on') { api.state = 'idle'; HKP.tweenInteractable(itMainSw, 0, { duration: 0.45 }); api.statusText = '已拉闸断电'; api.audioHint = 'breaker_off'; }
            else { api.state = 'on'; HKP.tweenInteractable(itMainSw, 1, { duration: 0.45 }); api.statusText = '合闸通电（绿色电源指示灯常亮）'; api.audioHint = 'breaker_on_ok'; }
          } else if (tier === 2) {
            if (api.state === 'flicker') { api.state = 'idle'; HKP.tweenInteractable(itMainSw, 0, { duration: 0.45 }); api.statusText = '已拉闸断电'; api.audioHint = 'breaker_off'; }
            else { api.state = 'flicker'; HKP.tweenInteractable(itMainSw, 1, { duration: 0.45 }); bbSpark.burst(0.75); api.statusText = 'T2 接触不良：红绿灯交替闪烁伴微弱火花'; api.audioHint = 'breaker_arc_flicker'; }
          } else {
            if (api.clickCount <= 3) {
              api.state = 'tripping'; bbTripT = 0.42; HKP.tweenInteractable(itMainSw, 1, { duration: 0.45 }); bbSpark.burst(1.25);
              api.statusText = `T3 线路短路（${api.clickCount}/3 次）：合闸爆火花并自动弹回跳闸！`;
              api.audioHint = 'breaker_short_trip';
            } else {
              api.state = 'blown'; HKP.tweenInteractable(itMainSw, itMainSw.value > 0.5 ? 0 : 1, { duration: 0.45 });
              api.statusText = '主保险已彻底熔断：再合闸无火花仅空扳机械动作';
              api.audioHint = 'breaker_dry_clack';
            }
          }
        },
        onReset() { itMainSw.setValue(0); bbRedLed.emissiveIntensity = 0; bbGrnLed.emissiveIntensity = 0; bbTripT = 0; },
        onUpdate(dt, api) {
          bbSpark.update(dt); bbT += dt;
          if (api.state === 'on') { bbGrnLed.emissiveIntensity = 1.8; bbRedLed.emissiveIntensity = 0; }
          else if (api.state === 'flicker') { const f = Math.sin(bbT * 24) > 0; bbGrnLed.emissiveIntensity = f ? 1.5 : 0; bbRedLed.emissiveIntensity = f ? 0 : 1.5; }
          else if (api.state === 'tripping') {
            bbTripT -= dt;
            bbRedLed.emissiveIntensity = 2.0;
            if (bbTripT <= 0) { HKP.tweenInteractable(itMainSw, 0, { duration: 0.45 }); bbRedLed.emissiveIntensity = 0; api.state = 'tripped'; }
          } else { bbGrnLed.emissiveIntensity = 0; bbRedLed.emissiveIntensity = 0; }
        }
      });
      // ===== v3.2 显式精雕碰撞：真中空前敞口机箱 + 独立导线管 + 动态门/主闸刀小 OBB =====
      root.userData.colliders = [
        { id: 'bb_foundation', kind: 'solid', shape: 'obb', box: [-0.21, 0.21, 0, 0.12, -0.17, 0.17] },
        HKP.colliderCylinder('bb_in_conduit', [0, 0.12, 0], [0, 0.92, 0], 0.036),
        ...HKP.colliderHollowBox('bb_shell', -0.26, 0.26, 0.90, 1.58, -0.13, 0.13, {
          wallT: 0.018, bottomT: 0.018, openFront: true, hasTop: true,
        }),
        { id: 'bb_rain_eave', kind: 'solid', shape: 'obb', box: [-0.28, 0.28, 1.572, 1.608, -0.135, 0.165] },
        HKP.colliderCylinder('bb_out_conduit_l', [-0.14, 1.58, -0.02], [-0.14, 2.02, -0.02], 0.018),
        HKP.colliderCylinder('bb_out_conduit_r', [0.14, 1.58, -0.02], [0.14, 1.94, -0.02], 0.016),
        // 动态门：局部铰链坐标挂在 dPiv 上，开门超过 40% 即放行
        { id: 'bb_door', kind: 'door', shape: 'obb', box: [-0.005, 0.505, -0.325, 0.325, -0.002, 0.045], node: dPiv, linkedInteractable: 'door' },
        // 内部主闸刀：挂 mainSwPiv 随扳动旋转
        { id: 'bb_main_switch', kind: 'solid', shape: 'obb', box: [-0.03, 0.03, 0.0, 0.03, 0.0, 0.035], node: mainSwPiv },
        // 腔内配电盘设备（门开时清晰可见，独立紧凑覆盖，不封死前腔）
        { id: 'bb_inner_plate', kind: 'hollow_wall', shape: 'obb', box: [-0.22, 0.22, 0.94, 1.54, -0.11, -0.055] },
        { id: 'bb_gear_upper', kind: 'solid', shape: 'obb', box: [-0.155, 0.155, 1.34, 1.47, -0.098, -0.02] },
        { id: 'bb_gear_wiring', kind: 'solid', shape: 'obb', box: [-0.17, 0.17, 1.05, 1.16, -0.095, -0.02] },
        { id: 'bb_gear_mcb', kind: 'solid', shape: 'obb', box: [-0.17, 0.17, 1.15, 1.27, -0.09, -0.02] },
        { id: 'bb_gear_bus', kind: 'solid', shape: 'obb', box: [-0.16, 0.16, 1.00, 1.05, -0.10, -0.02] },
        { id: 'bb_entry_cables', kind: 'solid', shape: 'obb', box: [-0.16, 0.16, 1.46, 1.57, -0.09, -0.04] },
      ];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { box: boxG, door: doorG, conduit: condG }, 'industrial_infra/pipesAndValves', seed, weathering);

    } else {
      // wallMeterBox（壁挂日式电表箱：背面紧贴 z = 0）
      root.userData.mountType = 'wall';
      const boxG = group(root, 0, 0, 0, 'mb_box');
      const doorG = group(boxG, 0, 0, 0, 'mb_door');
      const condG = group(root, 0, 0, 0, 'mb_conduit');
      const plasticMat = HKP.makeWeatheredMat(0xd4d0c4, { seed: 618, weathering, style: 'plastic' });
      const glassMat = HKP.makeWeatheredMat(0x7ca2aa, { seed: 619, weathering: weathering * 0.5, style: 'glass', transparent: true, opacity: 0.36, side: T.DoubleSide, noSnow: true });
      glassMat.depthWrite = false;

      // 真中空 5 面实体壁挂电表箱（打开盖可见内部电度表与接线端子排！）
      const mW = 0.32, mH = 0.42, mD = 0.16, mT = 0.014;
      box(boxG, plasticMat, 0, 0, mT * 0.5, mW, mH, mT, true);
      box(boxG, plasticMat, 0,  mH * 0.5 - mT * 0.5, mD * 0.5, mW, mT, mD, true);
      box(boxG, plasticMat, 0, -mH * 0.5 + mT * 0.5, mD * 0.5, mW, mT, mD, true);
      box(boxG, plasticMat, -mW * 0.5 + mT * 0.5, 0, mD * 0.5, mT, mH - mT * 2, mD, true);
      box(boxG, plasticMat,  mW * 0.5 - mT * 0.5, 0, mD * 0.5, mT, mH - mT * 2, mD, true);
      const _tagMeterEddy = (o) => {
        if (!o) return o;
        o.userData = o.userData || {};
        o.userData.interactTag = 'wallMeterEddy';
        return o;
      };
      // 腔内高精昭和感应式电度表（胶木底板 + 仪表主机 + 机械滚轮刻度盘 + 金属转盘槽 + 透明玻璃罩 + 4极端子排 + 4色绝缘进出线！）
      const brassMat = HKP.makeWeatheredMat(0xc49c3e, { seed: 631, weathering: weathering * 0.5, style: 'metal', noSnow: true });
      const bakeliteMat = HKP.makeWeatheredMat(0x26282c, { seed: 632, weathering: weathering * 0.5, style: 'plastic', noSnow: true });
      const innerBackMat = HKP.makeWeatheredMat(0xe4e0d4, { seed: 633, weathering: weathering * 0.4, style: 'paint', noSnow: true });
      const wRed = HKP.makeWeatheredMat(0xc43628, { seed: 634, weathering: 0.1, style: 'plastic', noSnow: true });
      const wWht = HKP.makeWeatheredMat(0xebe7dc, { seed: 635, weathering: 0.1, style: 'plastic', noSnow: true });
      const wBlk = HKP.makeWeatheredMat(0x202226, { seed: 636, weathering: 0.1, style: 'plastic', noSnow: true });
      const wGrn = HKP.makeWeatheredMat(0x3a8448, { seed: 637, weathering: 0.1, style: 'plastic', noSnow: true });

      box(boxG, innerBackMat, 0, 0, 0.018, mW - 0.045, mH - 0.045, 0.008, false);
      // 电度表底座与透明表罩
      const meterBase = _tagMeterEddy(rounded(boxG, bakeliteMat, 0, 0.055, 0.052, 0.185, 0.195, 0.056, 0.008));
      meterBase.name = 'mb_meterBase';
      const meterGlass = _tagMeterEddy(rounded(boxG, glassMat, 0, 0.062, 0.098, 0.168, 0.165, 0.042, 0.008));
      meterGlass.name = 'mb_meterGlass';
      // 内部机械滚轮数字表盘贴图 + 感应铝转盘槽
      const inMeterMat = HKP.makePrintMat(`in_meter_${wQ}`, 160, 144, (g, w, h) => {
        g.fillStyle = '#e8e4d6'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#242628'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#181a1c'; g.fillRect(20, 22, 120, 34);
        g.fillStyle = '#f4f0e4'; g.font = 'bold 24px monospace'; g.textAlign = 'center'; g.fillText('04829', 80, 47);
        g.fillStyle = '#222'; g.font = 'bold 13px sans-serif'; g.fillText('kWh  100V  30A', 80, 74);
        // 铝盘视窗缝
        g.fillStyle = '#383c40'; g.fillRect(26, 86, 108, 16);
        g.fillStyle = '#c4cbd0'; g.fillRect(32, 91, 96, 6);
        g.fillStyle = '#c43628'; g.fillRect(74, 91, 14, 6);
        g.fillStyle = '#444'; g.font = '11px sans-serif'; g.fillText('光坂電力株式會社', 80, 124);
      }, { noSnow: true });
      const inMeterMesh = _tagMeterEddy(mesh(new T.PlaneGeometry(0.152, 0.140), inMeterMat, boxG, false, true));
      inMeterMesh.name = 'mb_meterDial';
      inMeterMesh.position.set(0, 0.062, 0.082);
      // 底部铅封与 4 极接线端子排 + 4 颗黄铜接线柱
      const meterTerminalBlock = _tagMeterEddy(rounded(boxG, bakeliteMat, 0, -0.095, 0.044, 0.185, 0.056, 0.040, 0.005));
      meterTerminalBlock.name = 'mb_terminalBlock';
      const tCols = [wRed, wWht, wBlk, wGrn];
      for (let i = 0; i < 4; i++) {
        const tx = -0.060 + i * 0.040;
        cylinder(boxG, brassMat, [tx, -0.095, 0.056], [tx, -0.095, 0.070], 0.008, 8);
        // 上连电表、下穿底管口的 4 色绝缘铜线
        cylinder(boxG, tCols[i], [tx, -0.068, 0.050], [tx, -0.036, 0.050], 0.005, 6);
        const exitX = i < 2 ? -0.08 : 0.08;
        curve(boxG, tCols[i], [[tx, -0.120, 0.050], [tx * 0.9, -0.155, 0.056], [exitX, -0.195, 0.060]], 0.0055, 8, 6);
      }
      // 底部穿线管口
      cylinder(condG, steelMat, [-0.08, -0.34, 0.06], [-0.08, -0.20, 0.06], 0.014, 8);
      cylinder(condG, steelMat, [0.08, -0.34, 0.06], [0.08, -0.20, 0.06], 0.014, 8);
      // 独立铰接表盖与 3D 双面透明视窗（支持 setOpen(t) 开合！）
      const dPiv = group(doorG, -0.155, 0, 0.16);
      rounded(dPiv, plasticMat, 0.155, 0, 0.008, 0.31, 0.40, 0.016, 0.006);
      const mDial = HKP.makePrintMat(`meter_dial_${wQ}`, 128, 96, (g, w, h) => {
        g.fillStyle = '#24282c'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#e8e4d8'; g.fillRect(14, 18, 100, 26);
        g.fillStyle = '#141618'; g.font = 'bold 18px monospace'; g.textAlign = 'center'; g.fillText('04829', 64, 37);
        g.fillStyle = '#9aa2a8'; g.font = '11px sans-serif'; g.fillText('kWh · 100V', 64, 72);
      }, { noSnow: true });
      const dp = mesh(new T.PlaneGeometry(0.18, 0.13), mDial, dPiv, false, true);
      dp.position.set(0.15, 0.05, 0.018);
      box(dPiv, glassMat, 0.15, 0.05, 0.021, 0.19, 0.14, 0.004, false);

      // 真实可旋转铝转盘（透过表盘视窗可见红标周期性掠过！）
      const eddyDisc = _tagMeterEddy(group(boxG, 0, 0.045, 0.084, 'mb_eddyDisc'));
      _tagMeterEddy(cylinder(eddyDisc, steelMat, [0, -0.002, 0], [0, 0.002, 0], 0.044, 18));
      _tagMeterEddy(box(eddyDisc, redMat, 0, 0, 0.042, 0.014, 0.005, 0.006, false));

      const itMtrDoor = { id: 'door', label: '电表箱门', type: 'hinge', axis: 'y', range: [0, -1.75], node: doorG, value: 0, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; dPiv.rotation.y = -cl * 1.75; } };
      root.userData.interactables = [itMtrDoor];
      root.userData.setOpen = (t = 0) => itMtrDoor.setValue(t);
      itMtrDoor.setValue(opts.openAmount ?? 0);
      let mbBoost = 0, mbTap = 0, mbT = 0;
      HKP.attachElectronicFX(root, {
        id: 'wallMeterEddy', label: '敲击表箱/感应铝盘',
        quickButtons: [{ label: '🔧 敲击表箱 / 感应铝盘', tag: 'wallMeterEddy' }],
        initialState: tier <= 1 ? 'spinning' : (tier === 2 ? 'stutter' : 'dead'),
        initialStatus: tier <= 1 ? '正常通电计量（铝盘匀速旋转）' : (tier === 2 ? 'T2 铝盘卡滞慢转（点击敲击可加速）' : 'T3 断电停表（铝盘静止）'),
        onTrigger(api) {
          mbTap = 0.22;
          if (itMtrDoor.value < 0.4) HKP.tweenInteractable(itMtrDoor, 0.85, { duration: 0.55 });
          if (tier <= 1) { mbBoost = 2.0; api.statusText = '负载波动：铝盘短暂提速计量'; api.audioHint = 'meter_hum_tap'; }
          else if (tier === 2) { mbBoost = 2.6; api.statusText = `敲击表箱（第 ${api.clickCount} 次）：卡滞铝盘顺转数圈后再次变慢`; api.audioHint = 'meter_tap_spin'; }
          else { api.statusText = `T3 断电停表：敲击仅表箱微震，铝盘静止（第 ${api.clickCount} 次）`; api.audioHint = 'meter_dead_knock'; }
        },
        onReset() { mbBoost = 0; mbTap = 0; boxG.rotation.z = 0; },
        onUpdate(dt) {
          mbT += dt;
          if (mbBoost > 0) mbBoost = Math.max(0, mbBoost - dt);
          if (mbTap > 0) { mbTap = Math.max(0, mbTap - dt); boxG.rotation.z = Math.sin(mbTap * 60) * 0.025; }
          else boxG.rotation.z = 0;
          if (tier <= 1) eddyDisc.rotation.y += dt * (mbBoost > 0 ? 5.5 : 2.2);
          else if (tier === 2) eddyDisc.rotation.y += dt * (mbBoost > 0 ? 4.2 : (Math.sin(mbT * 1.8) > 0.2 ? 0.65 : 0.05));
        }
      });
      // ===== v3.2 显式精雕碰撞：真中空前敞口表箱 + 内部电度表/端子排 + 动态门 + 底部穿线管 =====
      root.userData.colliders = [
        ...HKP.colliderHollowBox('mb_shell', -0.16, 0.16, -0.21, 0.21, 0, 0.16, {
          wallT: 0.014, bottomT: 0.014, openFront: true, hasTop: true, node: boxG,
        }),
        { id: 'mb_inner_plate', kind: 'hollow_wall', shape: 'obb', box: [-0.14, 0.14, -0.19, 0.19, 0.012, 0.023], node: boxG },
        { id: 'mb_meter', kind: 'solid', shape: 'obb', box: [-0.10, 0.10, -0.04, 0.16, 0.02, 0.12], node: boxG },
        { id: 'mb_terminals', kind: 'solid', shape: 'obb', box: [-0.10, 0.10, -0.13, -0.055, 0.02, 0.09], node: boxG },
        { id: 'mb_wire_bundle', kind: 'solid', shape: 'obb', box: [-0.10, 0.10, -0.20, -0.12, 0.035, 0.075], node: boxG },
        { id: 'mb_door', kind: 'door', shape: 'obb', box: [-0.005, 0.315, -0.205, 0.205, -0.005, 0.03], node: dPiv, linkedInteractable: 'door' },
        HKP.colliderCylinder('mb_conduit_l', [-0.08, -0.34, 0.06], [-0.08, -0.20, 0.06], 0.014),
        HKP.colliderCylinder('mb_conduit_r', [0.08, -0.34, 0.06], [0.08, -0.20, 0.06], 0.014),
      ];
      root.userData.__hkDynamicParts = [eddyDisc, dPiv, boxG];
      HKP.snapToWall(root, 0);
      return HKP.finalizeProp(root, { box: boxG, door: doorG, conduit: condG }, 'industrial_infra/pipesAndValves', seed, weathering);
    }
  }

  // ==================== 3. 昭和空调外机（acOutdoorUnit · L2 四级 · 镂空防糊雪 · 0 随机） ====================
  function buildAcOutdoorUnit(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'floorSingle'; // floorSingle | stackedDouble | wallBracket
    const root = HKP.createPropRoot(parent, opts, `prop_ac_${variant}`);
    const frameG = group(root, 0, 0, 0, 'ac_frame');
    const bodyG = group(root, 0, 0, 0, 'ac_body');
    const grilleG = group(root, 0, 0, 0, 'ac_grille');
    const pipesG = group(root, 0, 0, 0, 'ac_pipes');

    const shellMat = HKP.makeWeatheredMat(0xdbd5c4, { seed: 631, weathering, style: 'paint' });
    const darkMat = HKP.makeWeatheredMat(0x282b30, { seed: 632, weathering, style: 'metal', noSnow: true });
    const grilleMat = HKP.makeWeatheredMat(0x4c5258, { seed: 633, weathering, style: 'metal', noSnow: true });
    const rackMat = HKP.makeWeatheredMat(0x7c848a, { seed: 634, weathering, style: 'metal' });
    const pipeTapeMat = HKP.makeWeatheredMat(0xcac4b4, { seed: 635, weathering, style: 'plastic' });
    const rubberMat = HKP.makeWeatheredMat(0x26282a, { seed: 636, weathering, style: 'rubber' });

    const acFans = [];
    const acTier = HKP.getWearTier(weathering);
    // ===== v3.2 显式精雕碰撞：机身/风扇护圈/铜管，机身与护圈分别挂 bodyG、grilleG 随抖动同步 =====
    const acCols = [];
    let acUnitSeq = 0;
    const buildOneUnit = (ty, tz) => {
      const uid = acUnitSeq++;
      const ug = group(bodyG, 0, ty, tz);
      rounded(ug, shellMat, 0, 0.27, 0, 0.76, 0.54, 0.30, 0.016);
      rounded(ug, shellMat, 0, 0.545, 0, 0.77, 0.022, 0.31, 0.006);
      rounded(ug, shellMat, 0.26, 0.28, 0.153, 0.18, 0.42, 0.010, 0.004);
      box(ug, darkMat, 0.26, 0.44, 0.159, 0.12, 0.022, 0.004, false);

      const gg = group(grilleG, -0.12, ty + 0.27, tz + 0.151);
      const hole = mesh(new T.CircleGeometry(0.19, 20), darkMat, gg, false, true);
      hole.position.z = 0.001;
      // 可独立旋转的内部 3 叶风扇轮组
      const fanRotor = group(gg, 0, 0, 0.008, 'ac_fanRotor');
      for (let i = 0; i < 3; i++) {
        const bl = group(fanRotor, 0, 0, 0);
        bl.rotation.z = (i / 3) * TAU + 0.4;
        rounded(bl, grilleMat, 0.08, 0, 0, 0.15, 0.065, 0.008, 0.003);
      }
      acFans.push(fanRotor);
      cylinder(gg, grilleMat, [0, 0, 0.002], [0, 0, 0.022], 0.032, 10);
      // 外圆护圈 + 9 根细密水平镂空保护栅条
      torus(gg, grilleMat, 0, 0, 0.016, 0.192, 0.010, 24);
      for (let i = -4; i <= 4; i++) {
        const yOff = i * 0.042;
        const halfW = Math.sqrt(Math.max(0.001, 0.19 * 0.19 - yOff * yOff));
        box(gg, grilleMat, 0, yOff, 0.018, halfW * 1.98, 0.008, 0.008, false);
      }
      box(gg, grilleMat, 0, 0, 0.019, 0.009, 0.38, 0.008, false);

      // 右侧保温铜管接口弯头
      const pg = group(pipesG, 0.38, ty + 0.14, tz - 0.02);
      curve(pg, pipeTapeMat, [[0, 0.05, 0], [0.09, 0.03, -0.02], [0.11, -0.08, -0.04]], 0.022, 8, 6);
      curve(pg, darkMat, [[0, -0.02, 0.02], [0.07, -0.04, 0.02], [0.09, -0.12, 0]], 0.012, 6, 5);

      // 紧凑机身 OBB（含顶盖/侧板/格栅深度，不向外虚胖）+ 正圆护圈薄圆柱 + 两路侧出铜管胶囊链
      acCols.push(
        { id: `ac_body_${uid}`, kind: 'solid', shape: 'obb', box: [-0.385, 0.385, ty, ty + 0.556, tz - 0.155, tz + 0.180], node: bodyG },
        HKP.colliderCylinder(`ac_grille_guard_${uid}`, [-0.12, ty + 0.27, tz + 0.151], [-0.12, ty + 0.27, tz + 0.181], 0.20, { node: grilleG }),
        ...HKP.colliderFromCurve([[0.38, ty + 0.19, tz - 0.02], [0.47, ty + 0.17, tz - 0.04], [0.49, ty + 0.06, tz - 0.06]], 0.022, { id: `ac_pipe_hot_${uid}` }),
        ...HKP.colliderFromCurve([[0.38, ty + 0.12, tz], [0.45, ty + 0.10, tz], [0.47, ty + 0.02, tz - 0.02]], 0.012, { id: `ac_pipe_drain_${uid}` })
      );
    };

    if (variant === 'floorSingle') {
      // 两条黑色橡胶/水泥减震脚墩 + 单台外机
      for (const fx of [-0.24, 0.24]) {
        rounded(frameG, rubberMat, fx, 0.035, 0, 0.08, 0.07, 0.34, 0.008);
        acCols.push({ id: `ac_foot_${fx < 0 ? 'l' : 'r'}`, kind: 'solid', shape: 'obb', box: [fx - 0.04, fx + 0.04, 0, 0.07, -0.17, 0.17] });
      }
      buildOneUnit(0.07, 0);
    } else if (variant === 'stackedDouble') {
      // 双层镀锌角钢落地架 + 上下两台外机
      const H = 0.74;
      for (const fx of [-0.36, 0.36]) {
        for (const fz of [-0.15, 0.15]) {
          box(frameG, rackMat, fx, H * 0.5, fz, 0.032, H, 0.032, true);
          acCols.push(HKP.colliderCapsule(`ac_post_${fx < 0 ? 'l' : 'r'}_${fz < 0 ? 'b' : 'f'}`, [fx, 0, fz], [fx, H, fz], 0.024));
        }
        // 沿 Z 的上下横梁，保留两根立柱之间的真实空档
        acCols.push(HKP.colliderCapsule(`ac_rail_top_z_${fx < 0 ? 'l' : 'r'}`, [fx, H, -0.17], [fx, H, 0.17], 0.024));
        acCols.push(HKP.colliderCapsule(`ac_rail_bot_z_${fx < 0 ? 'l' : 'r'}`, [fx, 0.03, -0.17], [fx, 0.03, 0.17], 0.024));
      }
      for (const fz of [-0.15, 0.15]) {
        acCols.push(HKP.colliderCapsule(`ac_rail_top_x_${fz < 0 ? 'b' : 'f'}`, [-0.375, H, fz], [0.375, H, fz], 0.024));
      }
      buildOneUnit(0.048, 0);
      buildOneUnit(H + 0.018, 0);
    } else {
      // wallBracket（外墙三角支架挂机：背贴 z = 0）
      root.userData.mountType = 'wall';
      for (const fx of [-0.25, 0.25]) {
        box(frameG, rackMat, fx, -0.08, 0.016, 0.034, 0.42, 0.032, true);
        box(frameG, rackMat, fx, 0.015, 0.20, 0.034, 0.032, 0.38, true);
        cylinder(frameG, rackMat, [fx, -0.26, 0.02], [fx, 0.01, 0.34], 0.014, 6);
        // 三角铁支架三杆全部胶囊化，严格贴合机箱/支架自身高度，绝不延伸到地面
        acCols.push(HKP.colliderCapsule(`ac_wall_vert_${fx < 0 ? 'l' : 'r'}`, [fx, -0.29, 0.016], [fx, 0.13, 0.016], 0.021));
        acCols.push(HKP.colliderCapsule(`ac_wall_horiz_${fx < 0 ? 'l' : 'r'}`, [fx, 0.015, 0.01], [fx, 0.015, 0.39], 0.021));
        acCols.push(HKP.colliderCapsule(`ac_wall_diag_${fx < 0 ? 'l' : 'r'}`, [fx, -0.26, 0.02], [fx, 0.01, 0.34], 0.016));
      }
      buildOneUnit(0.032, 0.21);
    }
    root.userData.colliders = acCols;

    if (variant === 'floorSingle') {
      HKP.snapToGround(root, 0);
    } else if (variant === 'stackedDouble') {
      HKP.snapToGround(root, 0);
    } else {
      HKP.snapToWall(root, 0);
    }

    let acSpd = 0, acT = 0, acBoost = 0, acRattle = 0;
    HKP.attachElectronicFX(root, {
      id: 'acOutdoorUnit', label: '空调外机启停/拍打',
      onTrigger(api) {
        if (acTier <= 1) {
          if (api.state === 'running') { api.state = 'idle'; api.statusText = '空调外机停机'; api.audioHint = 'ac_stop'; }
          else { api.state = 'running'; api.statusText = '压缩机运转（大风叶平稳高速旋转）'; api.audioHint = 'ac_hum_smooth'; }
        } else if (acTier === 2) {
          if (api.state === 'sputter') { acBoost = 3.0; acRattle = 0.22; api.statusText = '拍打外机：风叶短暂平稳高速转 3 秒后恢复卡顿'; api.audioHint = 'ac_slap_boost'; }
          else { api.state = 'sputter'; api.statusText = 'T2 老化运转：风叶忽快忽慢、机身偏心抖动（再点可拍打）'; api.audioHint = 'ac_sputter_rattle'; }
        } else {
          acRattle = 0.32;
          if (api.clickCount === 1) { api.state = 'seized'; api.statusText = 'T3 彻底锈死：风叶微颤一下即彻底卡住'; api.audioHint = 'ac_seized_buzz'; }
          else { api.state = 'dead'; api.statusText = `外机锈死，拍打仅锈蚀外壳咯吱微晃（第 ${api.clickCount} 次）`; api.audioHint = 'ac_casing_rattle'; }
        }
      },
      onReset() { acSpd = 0; acBoost = 0; acRattle = 0; bodyG.position.x = 0; grilleG.position.x = 0; },
      onUpdate(dt, api) {
        acT += dt;
        if (acBoost > 0) acBoost = Math.max(0, acBoost - dt);
        if (acRattle > 0) {
          acRattle = Math.max(0, acRattle - dt);
          const ox = Math.sin(acRattle * 65) * 0.008;
          bodyG.position.x = ox; grilleG.position.x = ox;
        } else if (api.state === 'sputter' && acBoost <= 0) {
          const ox = Math.sin(acT * 38) * 0.003;
          bodyG.position.x = ox; grilleG.position.x = ox;
        } else { bodyG.position.x = 0; grilleG.position.x = 0; }
        if (api.state === 'running') {
          acSpd += (14 - acSpd) * Math.min(1, dt * 3);
        } else if (api.state === 'sputter') {
          const target = acBoost > 0 ? 14 : (Math.sin(acT * 2.4) > -0.2 ? 6.5 : 0.8);
          acSpd += (target - acSpd) * Math.min(1, dt * 4);
        } else if (api.state === 'seized' && acRattle > 0.15) {
          acSpd = 1.4;
        } else {
          acSpd *= Math.exp(-dt * 2.5);
        }
        acFans.forEach(f => { f.rotation.z -= acSpd * dt; });
      }
    });
    return HKP.finalizeProp(root, { frame: frameG, body: bodyG, grille: grilleG, pipes: pipesG }, 'industrial_infra/acOutdoorUnit', seed, weathering);
  }

  // ==================== 4. 外墙煤气与水电件（wallUtilities · L2 四级 · 0 随机） ====================
  function buildWallUtilities(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'propaneTwin'; // propaneTwin | drainPipeSet | rooftopVent
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_wallutil_${variant}`);
    const bodyG = group(root, 0, 0, 0, 'wu_body');
    const pipesG = group(root, 0, 0, 0, 'wu_pipes');
    const detailG = group(root, 0, 0, 0, 'wu_detail');

    const galvMat = HKP.makeWeatheredMat(0x9ca4aa, { seed: 641, weathering, style: 'metal' });
    const tankMat = HKP.makeWeatheredMat(0xbec4c8, { seed: 642, weathering, style: 'paint' });
    const darkMat = HKP.makeWeatheredMat(0x2c3036, { seed: 643, weathering, style: 'metal' });
    const redMat = HKP.makeWeatheredMat(0xc43c2c, { seed: 644, weathering, style: 'paint' });
    const brassMat = HKP.makeWeatheredMat(0xc49c42, { seed: 645, weathering: weathering * 0.6, style: 'metal' });

    if (variant === 'propaneTwin') {
      // 日式后巷液化气双钢瓶（全实体双壁厚护阀圈 + 完整贴墙背架与U型固定栏 + 铜阀手轮/压力表/供气硬管，0 单面透空、0 悬空！）
      const bandMat = HKP.makePrintMat(`lpg_band_v2_${wQ}`, 160, 36, (g, w, h) => {
        g.fillStyle = '#c43c2c'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f4efe2'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText('LPガス', 80, 25);
      }, { noSnow: true });
      // 1) 后置落地镀锌防倾支架背架（双立柱落地 + 顶部减压阀安装板 + 中腰横梁，所有阀盒与拉杆均牢固锚固其上！）
      const backZ = -0.195;
      for (const sx of [-0.41, 0.41]) {
        box(detailG, galvMat, sx, 0.68, backZ, 0.032, 1.36, 0.032, true);
        // 落地底板
        box(detailG, darkMat, sx, 0.012, backZ + 0.02, 0.08, 0.024, 0.08, false);
      }
      box(detailG, galvMat, 0, 1.28, backZ + 0.012, 0.85, 0.14, 0.016, true); // 顶部汇流阀背板
      box(detailG, galvMat, 0, 0.56, backZ + 0.010, 0.85, 0.036, 0.016, true); // 中腰固定背梁
      // 前方防倒 U 型镀锌栏杆（左右侧臂从背架立柱伸出至前方 z=+0.185，彻底闭环 0 悬空！）
      for (const sx of [-0.41, 0.41]) {
        box(detailG, galvMat, sx, 0.56, 0, 0.022, 0.028, 0.38, true);
      }
      box(detailG, galvMat, 0, 0.56, 0.185, 0.84, 0.028, 0.022, true);
      // 中央分隔拉杆防止双瓶互撞
      box(detailG, galvMat, 0, 0.56, 0, 0.018, 0.022, 0.38, false);

      // 2) 双液化气钢瓶（带真双壁厚闭环底座裙边 + 真双壁厚闭环顶部护阀圈 + 铜阀手轮）
      const collarPts = [
        new T.Vector2(0.082, 0.000), new T.Vector2(0.096, 0.000),
        new T.Vector2(0.090, 0.125), new T.Vector2(0.080, 0.125),
        new T.Vector2(0.082, 0.000),
      ];
      const collarGeo = new T.LatheGeometry(collarPts, 20);
      const footPts = [
        new T.Vector2(0.132, 0.000), new T.Vector2(0.152, 0.000),
        new T.Vector2(0.146, 0.058), new T.Vector2(0.132, 0.058),
        new T.Vector2(0.132, 0.000),
      ];
      const footGeo = new T.LatheGeometry(footPts, 20);

      for (const tx of [-0.205, 0.205]) {
        const ft = mesh(footGeo, darkMat, bodyG, true, true); ft.position.set(tx, 0, 0);
        cylinder(bodyG, tankMat, [tx, 0.05, 0], [tx, 0.82, 0], 0.165, 22);
        const top = mesh(new T.SphereGeometry(0.165, 22, 12, 0, TAU, 0, Math.PI * 0.5), tankMat, bodyG, true, true);
        top.position.set(tx, 0.82, 0);
        // 真双壁厚护阀圈（俯视内外壁完整清晰，绝不背面剔除消失！）
        const col = mesh(collarGeo, tankMat, bodyG, true, true);
        col.position.set(tx, 0.945, 0);
        // 顶部黄铜阀体 + 三辐带轮毂手轮（绝非悬空光环！）+ 后侧独立水平出气嘴与六角铜螺母
        cylinder(pipesG, brassMat, [tx, 0.960, 0], [tx, 1.052, 0], 0.019, 10);
        cylinder(pipesG, brassMat, [tx, 1.052, 0], [tx, 1.068, 0], 0.010, 8); // 顶轴芯与螺母
        const wheelG = group(pipesG, tx, 1.058, 0, tx < 0 ? 'lpg_wheel_L' : 'lpg_wheel_R');
        const wheel = torus(wheelG, darkMat, 0, 0, 0, 0.030, 0.0065, 16); wheel.rotation.x = Math.PI * 0.5;
        for (let sp = 0; sp < 3; sp++) {
          const sa = (sp / 3) * TAU;
          cylinder(wheelG, darkMat, [0, 0, 0], [Math.cos(sa) * 0.029, 0, Math.sin(sa) * 0.029], 0.0045, 6);
        }
        // 后侧水平黄铜出气口 + 六角活接螺母（严格位于手轮下方，软管从后侧水平引出再上弯，绝不穿插手轮！）
        cylinder(pipesG, brassMat, [tx, 1.012, -0.012], [tx, 1.012, -0.052], 0.011, 8);
        cylinder(pipesG, brassMat, [tx, 1.012, -0.038], [tx, 1.012, -0.056], 0.015, 6);
        // 红色 LPガス 环带
        const band = mesh(new T.CylinderGeometry(0.167, 0.167, 0.088, 22, 1, true), bandMat, detailG, false, true);
        band.position.set(tx, 0.58, 0);
        // 高压橡胶软管：从后侧黄铜活接头平出后顺滑弧线上弯，接入减压阀两侧黄铜进气接头（0 穿模、0 悬空！）
        const regSideX = Math.sign(tx) * 0.105;
        curve(pipesG, darkMat, [
          [tx, 1.012, -0.054],
          [tx, 1.022, -0.105],
          [tx * 0.92, 1.155, backZ + 0.062],
          [regSideX + Math.sign(tx) * 0.028, 1.28, backZ + 0.062],
          [regSideX, 1.28, backZ + 0.062]
        ], 0.0095, 18, 8);
      }
      // 3) 带钢制安装托架的红色自动切换减压阀 + 左右铜活接进气口 + 正面压力指示表 + 下行镀锌入户供气管
      box(detailG, darkMat, 0, 1.28, backZ + 0.024, 0.21, 0.075, 0.022, false); // 紧贴背板的安装托架
      rounded(detailG, redMat, 0, 1.28, backZ + 0.062, 0.175, 0.105, 0.068, 0.012);
      // 左右黄铜进气活接头
      for (const sgn of [-1, 1]) {
        cylinder(pipesG, brassMat, [sgn * 0.085, 1.28, backZ + 0.062], [sgn * 0.112, 1.28, backZ + 0.062], 0.014, 6);
      }
      // 顶部红白切换旋钮（独立命名 Group 支持开关动画！）+ 正面圆压力表
      const regKnobG = group(detailG, 0, 1.332, backZ + 0.062, 'lpg_reg_knob');
      cylinder(regKnobG, darkMat, [0, 0, 0], [0, 0.020, 0], 0.016, 10);
      box(regKnobG, galvMat, 0, 0.023, 0, 0.044, 0.012, 0.010, false);
      cylinder(detailG, galvMat, [0, 1.28, backZ + 0.094], [0, 1.28, backZ + 0.108], 0.026, 16);
      const lpgGaugeMat = HKP.makePrintMat(`lpg_gauge_${wQ}`, 64, 64, (g, w, h) => {
        g.fillStyle = '#f0ece0'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#242628'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 26, 0, TAU); g.stroke();
        g.fillStyle = '#2e864c'; g.beginPath(); g.arc(32, 32, 16, Math.PI, Math.PI * 1.85); g.lineTo(32, 32); g.fill();
        g.fillStyle = '#c43628'; g.beginPath(); g.arc(32, 32, 16, -Math.PI * 0.15, Math.PI * 0.35); g.lineTo(32, 32); g.fill();
        g.strokeStyle = '#181a1c'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 32); g.lineTo(44, 18); g.stroke();
      }, { noSnow: true });
      mesh(new T.CircleGeometry(0.023, 16), lpgGaugeMat, detailG, false, true).position.set(0, 1.28, backZ + 0.110);
      // 底部铜接头 + 镀锌立管垂直落地
      cylinder(pipesG, brassMat, [0, 1.205, backZ + 0.056], [0, 1.232, backZ + 0.056], 0.017, 6);
      cylinder(pipesG, galvMat, [0, 0.012, backZ + 0.056], [0, 1.210, backZ + 0.056], 0.013, 10);
      box(detailG, darkMat, 0, 0.012, backZ + 0.056, 0.048, 0.024, 0.048, false);

      // ===== v3.2 显式精雕碰撞：两只钢瓶各 1 个真实圆柱 + 球冠/护阀圈/阀门手轮，背架/护栏/软管/减压阀逐件胶囊或紧凑 OBB =====
      const lpgCols = [
        { id: 'lpg_rack_top', kind: 'solid', shape: 'obb', box: [-0.425, 0.425, 1.21, 1.35, -0.191, -0.175] },
        { id: 'lpg_rack_mid', kind: 'solid', shape: 'obb', box: [-0.425, 0.425, 0.542, 0.578, -0.193, -0.177] },
        HKP.colliderCapsule('lpg_rack_post_l', [-0.41, 0, backZ], [-0.41, 1.36, backZ], 0.023),
        HKP.colliderCapsule('lpg_rack_post_r', [0.41, 0, backZ], [0.41, 1.36, backZ], 0.023),
        HKP.colliderCapsule('lpg_guard_arm_l', [-0.41, 0.56, -0.19], [-0.41, 0.56, 0.19], 0.016),
        HKP.colliderCapsule('lpg_guard_arm_r', [0.41, 0.56, -0.19], [0.41, 0.56, 0.19], 0.016),
        HKP.colliderCapsule('lpg_guard_front', [-0.42, 0.56, 0.185], [0.42, 0.56, 0.185], 0.016),
        HKP.colliderCapsule('lpg_guard_divider', [0, 0.56, -0.19], [0, 0.56, 0.19], 0.012),
        { id: 'lpg_base_l', kind: 'solid', shape: 'obb', box: [-0.45, -0.37, 0, 0.024, -0.215, -0.135] },
        { id: 'lpg_base_r', kind: 'solid', shape: 'obb', box: [0.37, 0.45, 0, 0.024, -0.215, -0.135] },
      ];
      for (const tx of [-0.205, 0.205]) {
        const side = tx < 0 ? 'l' : 'r';
        lpgCols.push(
          HKP.colliderCylinder(`lpg_tank_${side}`, [tx, 0.05, 0], [tx, 0.82, 0], 0.165),
          HKP.colliderSphere(`lpg_dome_${side}`, [tx, 0.82, 0], 0.165),
          HKP.colliderCylinder(`lpg_foot_${side}`, [tx, 0, 0], [tx, 0.058, 0], 0.152),
          HKP.colliderCylinder(`lpg_collar_${side}`, [tx, 0.945, 0], [tx, 1.07, 0], 0.096, { kind: 'hollow_wall' }),
          HKP.colliderCylinder(`lpg_valve_${side}`, [tx, 0.96, 0], [tx, 1.068, 0], 0.019),
          HKP.colliderCylinder(`lpg_wheel_${side}`, [tx, 1.051, 0], [tx, 1.065, 0], 0.036),
          HKP.colliderCylinder(`lpg_outlet_${side}`, [tx, 1.012, -0.012], [tx, 1.012, -0.056], 0.015)
        );
        const regSideX = Math.sign(tx) * 0.105;
        lpgCols.push(...HKP.colliderFromCurve([
          [tx, 1.012, -0.054],
          [tx, 1.022, -0.105],
          [tx * 0.92, 1.155, backZ + 0.062],
          [regSideX + Math.sign(tx) * 0.028, 1.28, backZ + 0.062],
          [regSideX, 1.28, backZ + 0.062],
        ], 0.0095, { id: `lpg_hose_${side}` }));
      }
      lpgCols.push(
        { id: 'lpg_reg_bracket', kind: 'solid', shape: 'obb', box: [-0.105, 0.105, 1.2425, 1.3175, -0.182, -0.160] },
        { id: 'lpg_reg_body', kind: 'solid', shape: 'obb', box: [-0.0875, 0.0875, 1.2275, 1.3325, -0.167, -0.099] },
        HKP.colliderCylinder('lpg_reg_inlet_l', [-0.085, 1.28, -0.133], [-0.112, 1.28, -0.133], 0.014),
        HKP.colliderCylinder('lpg_reg_inlet_r', [0.085, 1.28, -0.133], [0.112, 1.28, -0.133], 0.014),
        HKP.colliderCylinder('lpg_reg_knob', [0, 1.330, -0.133], [0, 1.352, -0.133], 0.016),
        HKP.colliderCylinder('lpg_reg_gauge', [0, 1.28, -0.101], [0, 1.28, -0.087], 0.026),
        HKP.colliderCylinder('lpg_supply', [0, 0.012, -0.139], [0, 1.21, -0.139], 0.013),
        { id: 'lpg_supply_shoe', kind: 'solid', shape: 'obb', box: [-0.024, 0.024, 0, 0.024, -0.163, -0.115] }
      );
      root.userData.colliders = lpgCols;
      HKP.snapToGround(root, 0);

    } else if (variant === 'drainPipeSet') {
      // PVC 建筑外墙落水管（wall 挂载 z = 0）：真中空方形集水漏斗 + 垂直主管道 + 4 个水平抱箍与贴墙底座 + 底部承插 45° 弯头
      const pvcMat = HKP.makeWeatheredMat(0x7c848c, { seed: 646, weathering, style: 'plastic' });
      const pvcDark = HKP.makeWeatheredMat(0x4a5056, { seed: 647, weathering, style: 'plastic' });
      // 1) 真中空方形集水斗（4 面外壁 + 底板 + 内部滤网）
      const hopY = 2.38, hopW = 0.22, hopH = 0.16, hopD = 0.16, wt = 0.014;
      box(bodyG, pvcMat, 0, hopY - hopH * 0.5 + wt * 0.5, hopD * 0.5, hopW, wt, hopD, true); // 底
      box(bodyG, pvcMat, 0, hopY, wt * 0.5, hopW, hopH, wt, true); // 后壁紧贴 z=0
      box(bodyG, pvcMat, 0, hopY, hopD - wt * 0.5, hopW, hopH, wt, true); // 前壁
      box(bodyG, pvcMat, -hopW * 0.5 + wt * 0.5, hopY, hopD * 0.5, wt, hopH, hopD, true);
      box(bodyG, pvcMat,  hopW * 0.5 - wt * 0.5, hopY, hopD * 0.5, wt, hopH, hopD, true);
      box(detailG, pvcDark, 0, hopY - 0.04, hopD * 0.5, hopW - 0.035, 0.008, hopD - 0.035, false); // 内部暗底滤网
      // 2) 主垂直 PVC 落水管 + 2 处承插管箍节 + 底部 45° 排水弯头
      const pipeZ = 0.072;
      cylinder(pipesG, pvcMat, [0, 0.24, pipeZ], [0, 2.31, pipeZ], 0.036, 14);
      for (const jy of [0.85, 1.75, 2.28]) {
        cylinder(pipesG, pvcMat, [0, jy - 0.025, pipeZ], [0, jy + 0.025, pipeZ], 0.043, 14);
      }
      curve(pipesG, pvcMat, [[0, 0.26, pipeZ], [0, 0.11, pipeZ + 0.035], [0, 0.035, pipeZ + 0.14]], 0.036, 10, 12);
      // 3) 4 个真正水平紧箍管身的墙面卡箍（torus rotation.x = PI/2！）+ 贴墙螺栓底座 + 支撑颈杆
      for (const cy of [0.46, 1.06, 1.66, 2.16]) {
        box(detailG, darkMat, 0, cy, 0.007, 0.12, 0.032, 0.014, false); // 贴墙安装板
        cylinder(detailG, darkMat, [0, cy, 0.012], [0, cy, pipeZ - 0.036], 0.007, 6); // 水平支撑颈
        const clamp = torus(detailG, darkMat, 0, cy, pipeZ, 0.041, 0.0075, 16);
        clamp.rotation.x = Math.PI * 0.5; // 严格水平箍住落水管！
      }

      // ===== v3.2 显式精雕碰撞：真中空集水斗 + 全长度落水管/管箍/45°弯头 cylinder 或 capsule，紧贴墙面不向墙外虚胖 =====
      const drainCols = [
        ...HKP.colliderHollowBox('du_hopper', -0.11, 0.11, 2.30, 2.46, 0, 0.16, { wallT: 0.014, bottomT: 0.014 }),
        { id: 'du_hopper_filter', kind: 'hollow_wall', shape: 'obb', box: [-0.0925, 0.0925, 2.336, 2.344, 0.0175, 0.1425] },
        HKP.colliderCylinder('du_pipe', [0, 0.24, pipeZ], [0, 2.31, pipeZ], 0.036),
        ...HKP.colliderFromCurve([[0, 0.26, pipeZ], [0, 0.11, pipeZ + 0.035], [0, 0.035, pipeZ + 0.14]], 0.036, { id: 'du_elbow' }),
      ];
      for (const jy of [0.85, 1.75, 2.28]) {
        drainCols.push(HKP.colliderCylinder(`du_joint_${jy}`, [0, jy - 0.025, pipeZ], [0, jy + 0.025, pipeZ], 0.043));
      }
      for (const cy of [0.46, 1.06, 1.66, 2.16]) {
        drainCols.push(
          { id: `du_clamp_plate_${cy}`, kind: 'solid', shape: 'obb', box: [-0.06, 0.06, cy - 0.016, cy + 0.016, 0, 0.014] },
          HKP.colliderCapsule(`du_clamp_neck_${cy}`, [0, cy, 0.012], [0, cy, pipeZ - 0.036], 0.007)
        );
      }
      root.userData.colliders = drainCols;
      HKP.snapToWall(root, 0);

    } else {
      // rooftopVent（屋顶镀锌蘑菇排烟风帽：带螺栓法兰底座 + 真双壁厚中空排烟筒 + 4 根垂直镀锌角铁支架直连双壁厚伞形防雨帽，0 悬空！）
      // 1) 方形斜坡屋面防雨法兰座 + 4 角地脚螺栓
      rounded(bodyG, galvMat, 0, 0.03, 0, 0.58, 0.06, 0.58, 0.008);
      rounded(bodyG, galvMat, 0, 0.12, 0, 0.46, 0.14, 0.46, 0.012);
      for (const bx of [-0.24, 0.24]) for (const bz of [-0.24, 0.24]) {
        cylinder(bodyG, darkMat, [bx, 0.058, bz], [bx, 0.078, bz], 0.012, 6);
      }
      // 2) 真双壁厚中空镀锌排烟主筒（外径 0.175，内径 0.160，顶部卷边，绝不单面透空！）
      const stackPts = [
        new T.Vector2(0.160, 0.18), new T.Vector2(0.178, 0.18),
        new T.Vector2(0.175, 0.74), new T.Vector2(0.184, 0.755),
        new T.Vector2(0.164, 0.755), new T.Vector2(0.160, 0.74),
        new T.Vector2(0.160, 0.18),
      ];
      mesh(new T.LatheGeometry(stackPts, 24), galvMat, pipesG, true, true);
      // 3) 独立命名旋转风帽头组 rv_turbine（严禁混入底座地脚螺栓！）
      const turbineG = group(detailG, 0, 0, 0, 'rv_turbine');
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI * 0.25;
        const sx = Math.cos(a) * 0.176, sz = Math.sin(a) * 0.176;
        box(turbineG, darkMat, sx, 0.695, sz, 0.018, 0.39, 0.018, true);
      }
      // 4) 3 道紧固在 4 根角铁支架上的防雨导流百叶锥环（与支架完全咬合，0 悬空漂浮！）
      for (const vy of [0.57, 0.65, 0.73]) {
        const bafflePts = [
          new T.Vector2(0.172, vy + 0.016), new T.Vector2(0.208, vy - 0.016),
          new T.Vector2(0.214, vy - 0.012), new T.Vector2(0.172, vy + 0.022),
        ];
        mesh(new T.LatheGeometry(bafflePts, 24), darkMat, turbineG, true, true);
      }
      // 5) 双壁厚镀锌伞形防雨顶帽（带外沿折边与实心内顶，牢固坐在 4 根支架顶端！）
      const capPts = [
        new T.Vector2(0.001, 0.976), new T.Vector2(0.328, 0.832),
        new T.Vector2(0.34, 0.832), new T.Vector2(0.34, 0.845),
        new T.Vector2(0.001, 0.99),
      ];
      mesh(new T.LatheGeometry(capPts, 24), galvMat, turbineG, true, true);

      // ===== v3.2 显式精雕碰撞：双层法兰座 + 排烟筒 cylinder + 4 角铁支架 capsule + 3 道百叶锥环 + 伞形圆台帽 =====
      const ventCols = [
        { id: 'rv_plinth', kind: 'solid', shape: 'obb', box: [-0.29, 0.29, 0, 0.06, -0.29, 0.29] },
        { id: 'rv_plinth_upper', kind: 'solid', shape: 'obb', box: [-0.23, 0.23, 0.05, 0.19, -0.23, 0.23] },
        HKP.colliderCylinder('rv_stack', [0, 0.18, 0], [0, 0.775, 0], 0.184),
      ];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI * 0.25;
        const sx = Math.cos(a) * 0.176, sz = Math.sin(a) * 0.176;
        ventCols.push(HKP.colliderCapsule(`rv_bracket_${i}`, [sx, 0.50, sz], [sx, 0.89, sz], 0.013));
      }
      for (const vy of [0.57, 0.65, 0.73]) {
        ventCols.push(HKP.colliderCylinder(`rv_baffle_${vy}`, [0, vy - 0.014, 0], [0, vy + 0.019, 0], 0.214, { radiusBottom: 0.214, radiusTop: 0.172 }));
      }
      ventCols.push(HKP.colliderCylinder('rv_cap', [0, 0.832, 0], [0, 0.99, 0], 0.34, { radiusBottom: 0.34, radiusTop: 0.008 }));
      root.userData.colliders = ventCols;
      HKP.snapToGround(root, 0);
    }

    // Post-finalize wall-utility polish rotates these named groups each frame.
    const wuAnimated = [];
    for (const nm of ['lpg_reg_knob', 'lpg_wheel_L', 'lpg_wheel_R', 'rv_turbine']) {
      const n = root.getObjectByName(nm);
      if (n) wuAnimated.push(n);
    }
    if (wuAnimated.length) root.userData.__hkDynamicParts = wuAnimated;
    return HKP.finalizeProp(root, { body: bodyG, pipes: pipesG, detail: detailG }, 'industrial_infra/wallUtilities', seed, weathering);
  }

  // ==================== 5. 日式电线杆与柱上变压器（utilityPole · L2 四级 · 0 随机） ====================
  function buildUtilityPole(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'concretePole'; // concretePole | woodPole
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_upole_${variant}`);
    const poleG = group(root, 0, 0, 0, 'up_pole');
    const armG = group(root, 0, 0, 0, 'up_crossarms');
    const transG = group(root, 0, 0, 0, 'up_transformer');
    const detailG = group(root, 0, 0, 0, 'up_detail');

    const isWood = variant === 'woodPole';
    const poleMat = HKP.makeWeatheredMat(isWood ? 0x523c28 : 0xa0a098, { seed: 651, weathering, style: isWood ? 'wood' : 'concrete' });
    const steelMat = HKP.makeWeatheredMat(0x7c868e, { seed: 652, weathering, style: 'metal' });
    const darkMetal = HKP.makeWeatheredMat(0x2e3238, { seed: 655, weathering, style: 'metal' });
    const porcMat = HKP.makeWeatheredMat(0xe8e4d8, { seed: 653, weathering: weathering * 0.3, style: 'plastic', noSnow: true });
    const brownPorc = HKP.makeWeatheredMat(0x6e3a28, { seed: 656, weathering: weathering * 0.3, style: 'plastic', noSnow: true });
    const trMat = HKP.makeWeatheredMat(0x667078, { seed: 654, weathering, style: 'metal' });

    const H = 5.45, rBot = 0.148, rTop = 0.088;
    const poleRAt = (y) => rBot + (rTop - rBot) * (y / H);

    // 1) 锥形电柱本体 + 镀锌防雨顶帽 + 底部防撞黄黑警示套
    const pGeo = new T.CylinderGeometry(rTop, rBot, H, 16);
    const pMesh = mesh(pGeo, poleMat, poleG, true, true);
    pMesh.position.y = H * 0.5;
    cylinder(poleG, steelMat, [0, H, 0], [0, H + 0.04, 0], rTop + 0.008, 16);
    const topCap = mesh(new T.ConeGeometry(rTop + 0.012, 0.055, 16), steelMat, poleG, true, true);
    topCap.position.y = H + 0.065;

    // ===== v3.2 显式精雕碰撞：电柱全长真圆台 cylinder（地面直通杆顶不截断）+ 高空横担/斜撑 capsule + 柱上变压器 cylinder =====
    const upCols = [
      HKP.colliderCylinder('up_pole_shaft', [0, 0, 0], [0, H, 0], rBot, { radiusBottom: rBot, radiusTop: rTop }),
      HKP.colliderCylinder('up_pole_cap_band', [0, H, 0], [0, H + 0.04, 0], rTop + 0.008),
      HKP.colliderCylinder('up_pole_cap', [0, H + 0.0375, 0], [0, H + 0.0925, 0], 0.1, { radiusBottom: 0.1, radiusTop: 0.008 }),
    ];

    const footMat = HKP.makePrintMat(`upole_warn_v2_${wQ}`, 64, 128, (g, w, h) => {
      g.fillStyle = '#e0b22a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1e2022';
      for (let y = -16; y < h + 32; y += 32) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 14); g.lineTo(w, y + 28); g.lineTo(0, y + 14); g.closePath(); g.fill();
      }
    });
    const fWrap = mesh(new T.CylinderGeometry(poleRAt(1.22) + 0.003, poleRAt(0.32) + 0.003, 0.90, 16, 1, true), footMat, detailG, false, true);
    fWrap.position.y = 0.77;
    // 警示套上下收紧镀锌抱箍
    for (const by of [0.33, 1.21]) {
      const band = torus(detailG, steelMat, 0, by, 0, poleRAt(by) + 0.006, 0.007, 18);
      band.rotation.x = Math.PI * 0.5;
    }

    // 2) 日式电柱防滑上翘爬梯脚钉（足場ボルト）
    for (let i = 0; i < 11; i++) {
      const sy = 1.65 + i * 0.32;
      const side = i % 2 === 0 ? 1 : -1;
      const pr = poleRAt(sy);
      cylinder(detailG, steelMat, [side * (pr - 0.02), sy, 0], [side * (pr + 0.145), sy, 0], 0.0085, 6);
      // 末端上翘防滑挡耳
      cylinder(detailG, steelMat, [side * (pr + 0.145), sy, 0], [side * (pr + 0.145), sy + 0.028, 0], 0.0085, 6);
    }

    // 3) 真实三层伞裙瓷瓶绝缘子生成器（LatheGeometry 立体伞裙，绝非单薄小圆柱！）
    const insPts = [
      new T.Vector2(0.014, 0.000), new T.Vector2(0.044, 0.008), new T.Vector2(0.022, 0.024),
      new T.Vector2(0.042, 0.036), new T.Vector2(0.020, 0.052), new T.Vector2(0.036, 0.064),
      new T.Vector2(0.022, 0.082), new T.Vector2(0.012, 0.088), new T.Vector2(0.001, 0.088),
    ];
    const insGeo = new T.LatheGeometry(insPts, 14);

    // 4) 镀锌角钢横担 + 抱箍 + V 形扁钢斜撑 + 瓷瓶阵列
    const armLevels = isWood ? [5.02] : [5.14, 4.46];
    const wireAnchors = [];
    for (let li = 0; li < armLevels.length; li++) {
      const ay = armLevels[li];
      const pr = poleRAt(ay);
      const armZ = pr + 0.038;
      // 抱紧电柱的镀锌 U 型抱箍带
      const armBand = torus(armG, steelMat, 0, ay, 0, pr + 0.010, 0.011, 18);
      armBand.rotation.x = Math.PI * 0.5;
      // 角钢横担本体（L 型加厚双面角钢）
      const armLen = li === 0 ? 1.56 : 1.38;
      box(armG, steelMat, 0, ay, armZ, armLen, 0.058, 0.048, true);
      box(armG, steelMat, 0, ay + 0.026, armZ + 0.018, armLen, 0.010, 0.036, false);
      // 底部抱箍 + 两侧 V 形扁钢斜撑（精确连接到横担下沿，0 穿模悬空！）
      const brY = ay - 0.44;
      const brBand = torus(armG, steelMat, 0, brY, 0, poleRAt(brY) + 0.009, 0.009, 18);
      brBand.rotation.x = Math.PI * 0.5;
      for (const sgn of [-1, 1]) {
        cylinder(armG, steelMat, [0, brY, poleRAt(brY) + 0.012], [sgn * 0.48, ay - 0.025, armZ], 0.011, 6);
        upCols.push(HKP.colliderCapsule(`up_brace_${li}_${sgn}`, [0, brY, poleRAt(brY) + 0.012], [sgn * 0.48, ay - 0.025, armZ], 0.013));
      }
      // 高空横担全长胶囊（位于 y≈4.46/5.14m，天然不挡地面通行）
      upCols.push(HKP.colliderCapsule(`up_arm_${li}`, [-armLen * 0.5, ay, armZ], [armLen * 0.5, ay, armZ], 0.034));
      // 4 枚三层伞裙瓷瓶绝缘子（高压上层用棕色瓷瓶，下层用白色瓷瓶）
      const xs = li === 0 ? [-0.66, -0.28, 0.28, 0.66] : [-0.56, -0.24, 0.24, 0.56];
      const iMat = li === 0 ? brownPorc : porcMat;
      for (let ii = 0; ii < xs.length; ii++) {
        const ix = xs[ii];
        cylinder(armG, steelMat, [ix, ay + 0.025, armZ], [ix, ay + 0.095, armZ], 0.009, 6);
        const ins = mesh(insGeo, iMat, armG, true, true);
        ins.position.set(ix, ay + 0.075, armZ);
        const anchorNode = new T.Object3D();
        anchorNode.name = `wire_anchor_${li}_${ii}`;
        anchorNode.position.set(ix, ay + 0.165, armZ);
        anchorNode.userData.localPos = [ix, ay + 0.165, armZ];
        armG.add(anchorNode);
        wireAnchors.push(anchorNode);
      }
    }

    if (!isWood) {
      // 5) 柱上油浸式配电变压器（12 片环向立式散热片 + 螺栓顶盖 + 双高压瓷套管 + 侧低压瓷瓶 + 双装柱抱箍 + 高压跌落熔断器 + 引下线！）
      const ty = 3.55;
      const prT = poleRAt(ty);
      const tX = -(prT + 0.285);
      const tPiv = group(transG, tX, ty, 0.02);
      // 主油箱圆柱 + 顶部螺栓法兰盖 + 吊耳
      cylinder(tPiv, trMat, [0, -0.34, 0], [0, 0.34, 0], 0.215, 20);
      cylinder(tPiv, trMat, [0, 0.34, 0], [0, 0.385, 0], 0.236, 20);
      cylinder(tPiv, darkMetal, [0, -0.36, 0], [0, -0.34, 0], 0.225, 20);
      // 12 片外部放射状散热片（真实柱上变压器轮廓标志！）
      for (let f = 0; f < 12; f++) {
        const a = (f / 12) * TAU;
        if (Math.cos(a) > 0.72) continue; // 避开贴靠电柱安装支架的一侧
        const fin = box(tPiv, trMat, Math.cos(a) * 0.235, 0, Math.sin(a) * 0.235, 0.055, 0.56, 0.012, true);
        fin.rotation.y = -a;
      }
      // 顶部 2 根高大伞裙高压瓷套管 + 侧面 3 枚低压接线瓷瓶
      for (const bx of [-0.085, 0.085]) {
        const bush = mesh(insGeo, brownPorc, tPiv, true, true);
        bush.scale.set(0.85, 1.85, 0.85);
        bush.position.set(bx, 0.38, 0.02);
        cylinder(tPiv, steelMat, [bx, 0.53, 0.02], [bx, 0.58, 0.02], 0.008, 6);
      }
      for (const lz of [-0.07, 0, 0.07]) {
        const lv = mesh(insGeo, porcMat, tPiv, true, true);
        lv.scale.set(0.52, 0.85, 0.52);
        lv.rotation.z = Math.PI * 0.5;
        lv.position.set(-0.215, 0.16, lz);
      }
      // 上下双装柱抱箍 + 槽钢悬臂安装架（绕电柱完整抱紧，0 悬空！）
      for (const dy of [-0.18, 0.18]) {
        const pBand = torus(transG, steelMat, 0, ty + dy, 0, poleRAt(ty + dy) + 0.010, 0.012, 18);
        pBand.rotation.x = Math.PI * 0.5;
        box(transG, steelMat, tX * 0.52, ty + dy, 0.02, Math.abs(tX) - 0.12, 0.045, 0.055, true);
        const bcx = tX * 0.52, bw = Math.abs(tX) - 0.12;
        upCols.push({ id: `up_trans_bracket_${dy}`, kind: 'solid', shape: 'obb', box: [bcx - bw * 0.5, bcx + bw * 0.5, ty + dy - 0.0225, ty + dy + 0.0225, -0.0075, 0.0475] });
      }
      // 高压熔断器横支架 + 高压绝缘引下线（从上层横担瓷瓶自然弧线接入变压器高压套管！）
      const coY = 4.18;
      box(transG, steelMat, -0.34, coY, 0.10, 0.56, 0.032, 0.032, false);
      for (const cx of [-0.48, -0.30]) {
        const co = cylinder(transG, porcMat, [cx, coY - 0.09, 0.12], [cx, coY + 0.07, 0.15], 0.018, 8);
        const wTop = curve(transG, darkMetal, [
          [cx === -0.48 ? -0.66 : -0.28, 5.29, poleRAt(5.14) + 0.038],
          [cx, 4.72, 0.16],
          [cx, coY + 0.07, 0.15],
        ], 0.006, 12, 6);
        wTop.userData.noCollide = true;
        const wBot = curve(transG, darkMetal, [
          [cx, coY - 0.09, 0.12],
          [tX + (cx === -0.48 ? -0.085 : 0.085), ty + 0.66, 0.10],
          [tX + (cx === -0.48 ? -0.085 : 0.085), ty + 0.56, 0.02],
        ], 0.006, 10, 6);
        wBot.userData.noCollide = true;
      }
      // 柱上变压器：油浸主桶 + 顶/底法兰 + 12 片散热片外包络全部用高空 cylinder，大件完整覆盖
      upCols.push(
        HKP.colliderCylinder('up_transformer_tank', [tX, ty - 0.34, 0.02], [tX, ty + 0.34, 0.02], 0.215),
        HKP.colliderCylinder('up_transformer_top', [tX, ty + 0.34, 0.02], [tX, ty + 0.385, 0.02], 0.236),
        HKP.colliderCylinder('up_transformer_bottom', [tX, ty - 0.36, 0.02], [tX, ty - 0.34, 0.02], 0.225),
        HKP.colliderCylinder('up_transformer_fins', [tX, ty - 0.28, 0.02], [tX, ty + 0.28, 0.02], 0.262),
        HKP.colliderCylinder('up_bushing_l', [tX - 0.085, ty + 0.38, 0.04], [tX - 0.085, ty + 0.543, 0.04], 0.040),
        HKP.colliderCylinder('up_bushing_r', [tX + 0.085, ty + 0.38, 0.04], [tX + 0.085, ty + 0.543, 0.04], 0.040),
        HKP.colliderCapsule('up_fuse_bracket', [-0.62, coY, 0.10], [-0.06, coY, 0.10], 0.018)
      );
      for (const lz of [-0.07, 0, 0.07]) {
        upCols.push(HKP.colliderCapsule(`up_lv_bushing_${lz}`, [tX - 0.252, ty + 0.16, 0.02 + lz], [tX - 0.178, ty + 0.16, 0.02 + lz], 0.023));
      }
      for (const cx of [-0.48, -0.30]) {
        upCols.push(HKP.colliderCylinder(`up_fuse_${cx}`, [cx, coY - 0.09, 0.12], [cx, coY + 0.07, 0.15], 0.018));
      }
    } else {
      // 昭和木电杆：木柱防裂钢箍 + 下部低压立式绝缘子支架 + 抱箍固定的复古搪瓷街角铁牌
      for (const by of [2.10, 2.75, 4.35]) {
        const rb = torus(detailG, steelMat, 0, by, 0, poleRAt(by) + 0.005, 0.006, 16);
        rb.rotation.x = Math.PI * 0.5;
      }
      // 侧面低压立式三瓷轮支架
      const rx = poleRAt(4.15) + 0.045;
      box(armG, steelMat, rx, 4.15, 0, 0.024, 0.52, 0.032, false);
      for (const ry of [3.95, 4.15, 4.35]) {
        const sp = cylinder(armG, porcMat, [rx + 0.035, ry - 0.032, 0], [rx + 0.035, ry + 0.032, 0], 0.026, 12);
        box(armG, steelMat, rx + 0.02, ry + 0.035, 0, 0.06, 0.008, 0.024, false);
        box(armG, steelMat, rx + 0.02, ry - 0.035, 0, 0.06, 0.008, 0.024, false);
        upCols.push(HKP.colliderCylinder(`up_wood_spool_${ry}`, [rx + 0.035, ry - 0.032, 0], [rx + 0.035, ry + 0.032, 0], 0.026));
      }
      upCols.push(HKP.colliderCapsule('up_wood_lv_bracket', [rx, 3.89, 0], [rx, 4.41, 0], 0.020));
      const adMat = HKP.makePrintMat(`upole_ad_v2_${wQ}`, 112, 256, (g, w, h) => {
        g.fillStyle = '#205242'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#f0e8d4'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#f0e8d4'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center';
        ['光', '坂', '商', '店', '街'].forEach((ch, idx) => g.fillText(ch, 56, 52 + idx * 42));
      }, { noSnow: true });
      const signZ = poleRAt(2.42) + 0.016;
      box(detailG, steelMat, 0, 2.42, signZ, 0.24, 0.68, 0.014, false);
      const ap = mesh(new T.PlaneGeometry(0.22, 0.64), adMat, detailG, false, true);
      ap.position.set(0, 2.42, signZ + 0.009);
      upCols.push({ id: 'up_wood_sign', kind: 'solid', shape: 'obb', box: [-0.12, 0.12, 2.08, 2.76, signZ - 0.008, signZ + 0.024] });
    }

    root.userData.colliders = upCols;
    root.userData.wireAnchors = wireAnchors;
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { pole: poleG, crossarms: armG, transformer: transG, detail: detailG }, 'industrial_infra/utilityPole', seed, weathering);
  }

  // ==================== 6. 工务与施工构件（railAndWorkYard · L2 四级 · 0 随机） ====================
  function buildRailAndWorkYard(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'toolBox'; // toolBox | woodSleeper | cableReel | workBarrier
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_yard_${variant}`);
    const woodMat = HKP.makeWeatheredMat(0x7c5c3e, { seed: 661, weathering, style: 'wood' });
    const steelMat = HKP.makeWeatheredMat(0x788088, { seed: 662, weathering, style: 'metal' });
    const darkMat = HKP.makeWeatheredMat(0x282b30, { seed: 663, weathering, style: 'metal' });
    const greenMat = HKP.makeWeatheredMat(0x2e6c54, { seed: 664, weathering, style: 'paint' });
    const rubberMat = HKP.makeWeatheredMat(0x26282a, { seed: 665, weathering, style: 'rubber' });

    if (variant === 'toolBox') {
      const bodyG = group(root, 0, 0, 0, 'tb_body');
      const lidG = group(root, 0, 0, 0, 'tb_lid');
      const toolsG = group(root, 0, 0, 0, 'tb_interiorTools');
      const greenIn = HKP.makeWeatheredMat(0x1f4c3a, { seed: 668, weathering, style: 'paint', noSnow: true });
      const W = 0.48, H = 0.18, D = 0.24, wt = 0.012;
      // 1) 真中空 5 面实体钢制下箱体（底板 + 前后左右四壁，绝非实心方块！）
      box(bodyG, greenMat, 0, wt * 0.5, 0, W, wt, D, true);
      box(bodyG, greenMat, 0, H * 0.5,  D * 0.5 - wt * 0.5, W, H, wt, true);
      box(bodyG, greenMat, 0, H * 0.5, -D * 0.5 + wt * 0.5, W, H, wt, true);
      box(bodyG, greenMat, -W * 0.5 + wt * 0.5, H * 0.5, 0, wt, H, D - wt * 2, true);
      box(bodyG, greenMat,  W * 0.5 - wt * 0.5, H * 0.5, 0, wt, H, D - wt * 2, true);
      // 内部隔仓衬板
      box(bodyG, greenIn, -0.05, H * 0.36, 0, 0.010, H * 0.65, D - wt * 2.2, false);
      // 2) 真中空可掀开顶盖（铰链在后沿 y=H, z=-D*0.5，支持 setOpen(t) 平滑掀开！）
      const lPiv = group(lidG, 0, H, -D * 0.5);
      const lH = 0.058, lW = W + 0.008, lD = D + 0.008;
      box(lPiv, greenMat, 0, lH - wt * 0.5, lD * 0.5, lW, wt, lD, true);
      box(lPiv, greenMat, 0, lH * 0.5, lD - wt * 0.5, lW, lH, wt, true);
      box(lPiv, greenMat, 0, lH * 0.5, wt * 0.5, lW, lH, wt, true);
      box(lPiv, greenMat, -lW * 0.5 + wt * 0.5, lH * 0.5, lD * 0.5, wt, lH, lD - wt * 2, true);
      box(lPiv, greenMat,  lW * 0.5 - wt * 0.5, lH * 0.5, lD * 0.5, wt, lH, lD - wt * 2, true);
      // 顶部提手 + 前方两个金属锁扣 + 后方合页
      curve(lPiv, steelMat, [[-0.08, lH, lD * 0.5], [-0.07, lH + 0.052, lD * 0.5], [0.07, lH + 0.052, lD * 0.5], [0.08, lH, lD * 0.5]], 0.0085, 8, 6);
      for (const lx of [-0.14, 0.14]) {
        rounded(lPiv, steelMat, lx, -0.004, lD + 0.004, 0.032, 0.044, 0.012, 0.003);
        cylinder(bodyG, darkMat, [lx - 0.02, H, -D * 0.5 - 0.003], [lx + 0.02, H, -D * 0.5 - 0.003], 0.006, 6);
      }
      // 3) 三件独立可拾取工具子资产（严格分区摆放在左仓/右仓内，绝不穿切中央隔板 x=-0.05！）
      const redHandleMat = HKP.makeWeatheredMat(0xb8382c, { seed: 669, weathering, style: 'plastic', noSnow: true });
      // (a) 左仓（x ∈ [-0.228, -0.055]）：独立镀锌开口梅花扳手（沿 Z 轴平放，两端留足余量）
      const wrenchG = group(toolsG, -0.142, wt + 0.007, 0.0, 'tb_item_wrench');
      rounded(wrenchG, steelMat, 0, 0, 0, 0.018, 0.009, 0.135, 0.002);
      // 前端开口 U 形钳口 + 后端梅花环
      rounded(wrenchG, steelMat, -0.011, 0,  0.074, 0.011, 0.010, 0.028, 0.002);
      rounded(wrenchG, steelMat,  0.011, 0,  0.074, 0.011, 0.010, 0.028, 0.002);
      rounded(wrenchG, steelMat,  0,     0,  0.062, 0.030, 0.010, 0.014, 0.002);
      const wRing = torus(wrenchG, steelMat, 0, 0, -0.074, 0.014, 0.005, 14); wRing.rotation.x = Math.PI * 0.5;

      // (b) 右仓前排（x ∈ [-0.045, +0.228], z = +0.046）：独立木柄羊角锤（总长 0.22m，严格在 [-0.018, +0.205] 内 0 穿模！）
      const hammerG = group(toolsG, 0.092, wt + 0.012, 0.046, 'tb_item_hammer');
      rounded(hammerG, woodMat, -0.022, 0, 0, 0.180, 0.019, 0.022, 0.005);
      rounded(hammerG, darkMat,  0.078, 0.008, 0, 0.036, 0.034, 0.076, 0.005);
      cylinder(hammerG, steelMat, [0.078, 0.008, 0.034], [0.078, 0.008, 0.044], 0.015, 10); // 锤面

      // (c) 右仓后排（x ∈ [-0.045, +0.228], z = -0.052）：独立红柄十字螺丝刀（总长 0.19m，严格在 [-0.005, +0.185] 内！）
      const driverG = group(toolsG, 0.090, wt + 0.011, -0.052, 'tb_item_screwdriver');
      rounded(driverG, redHandleMat, -0.058, 0, 0, 0.074, 0.021, 0.021, 0.006);
      cylinder(driverG, steelMat, [-0.022, 0, 0], [0.092, 0, 0], 0.0045, 8);
      box(driverG, darkMat, 0.094, 0, 0, 0.012, 0.004, 0.007, false);

      const itTbLid = { id: 'lid', label: '工具箱翻盖', type: 'hinge', axis: 'x', range: [0, -1.65], node: lPiv, value: 0, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; lPiv.rotation.x = -cl * 1.65; } };
      root.userData.interactables = [itTbLid];
      root.userData.toolBoxSpec = {
        lid: itTbLid,
        innerFloorY: wt,
        clearH: H - wt - 0.01,
        tools: [
          { id: 'wrench',      label: '镀锌开口扳手', mesh: wrenchG, x: -0.142, surfaceTopY: wt, z:  0.000, mass: 0.42 },
          { id: 'hammer',      label: '木柄羊角锤',   mesh: hammerG, x:  0.092, surfaceTopY: wt, z:  0.046, mass: 0.55 },
          { id: 'screwdriver', label: '红柄螺丝刀',   mesh: driverG, x:  0.090, surfaceTopY: wt, z: -0.052, mass: 0.24 },
        ],
      };
      root.userData.detachables = [
        {
          id: 'wrench', label: '镀锌开口扳手', story: '沉甸甸的工业开口扳手，可拿在手里、按 G 抛掷或放回工具箱。',
          node: wrenchG, parentNode: toolsG, restPos: [-0.142, wt + 0.007, 0], restRot: [0, 0, 0],
          returnNode: bodyG, returnOffsetY: 0.06, returnRadius: 0.34, requiresOpenInteractable: 'lid', detached: false,
          physOpts: { hx: 0.04, hy: 0.015, hz: 0.11, cy: 0.0, r: 0.09, mass: 0.42, matType: 'metal', buoyant: false, restEuler: [0, 0], restHy: 0.015 }
        },
        {
          id: 'hammer', label: '木柄羊角锤', story: '木柄磨得发亮的工务羊角锤，可拿在手里、按 G 抛掷或放回工具箱。',
          node: hammerG, parentNode: toolsG, restPos: [0.092, wt + 0.012, 0.046], restRot: [0, 0, 0],
          returnNode: bodyG, returnOffsetY: 0.06, returnRadius: 0.34, requiresOpenInteractable: 'lid', detached: false,
          physOpts: { hx: 0.11, hy: 0.024, hz: 0.04, cy: 0.0, r: 0.09, mass: 0.55, matType: 'wood', buoyant: false, restEuler: [0, 0], restHy: 0.024 }
        },
        {
          id: 'screwdriver', label: '红柄螺丝刀', story: '红色绝缘胶柄十字螺丝刀，可拿在手里、按 G 抛掷或放回工具箱。',
          node: driverG, parentNode: toolsG, restPos: [0.090, wt + 0.011, -0.052], restRot: [0, 0, 0],
          returnNode: bodyG, returnOffsetY: 0.06, returnRadius: 0.34, requiresOpenInteractable: 'lid', detached: false,
          physOpts: { hx: 0.10, hy: 0.016, hz: 0.016, cy: 0.0, r: 0.08, mass: 0.24, matType: 'metal', buoyant: false, restEuler: [0, 0], restHy: 0.016 }
        },
      ];
      root.userData.setOpen = (t = 0) => itTbLid.setValue(t);
      itTbLid.setValue(opts.openAmount ?? 0);

      // ===== v3.2 显式精雕碰撞：5 面真中空下箱体 + 中央隔板 + 铰链顶盖 door（>40% 放行）+ 3 件工具 colliderFromNode 挂各自 node =====
      const tbCols = [
        ...HKP.colliderHollowBox('tb_body', -W * 0.5, W * 0.5, 0, H, -D * 0.5, D * 0.5, { wallT: wt, bottomT: wt }),
        { id: 'tb_divider', kind: 'hollow_wall', shape: 'obb', box: [-0.055, -0.045, 0.006, 0.123, -0.107, 0.107] },
        { id: 'tb_lid', kind: 'door', shape: 'obb', box: [-lW * 0.5, lW * 0.5, -0.004, 0.062, 0, lD + 0.016], node: lPiv, linkedInteractable: 'lid' },
        HKP.colliderCapsule('tb_lid_handle', [-0.08, lH + 0.052, lD * 0.5], [0.08, lH + 0.052, lD * 0.5], 0.0095, { kind: 'door', node: lPiv, linkedInteractable: 'lid' }),
      ];
      for (const [toolId, toolNode] of [['tool_wrench', wrenchG], ['tool_hammer', hammerG], ['tool_screwdriver', driverG]]) {
        const tc = HKP.colliderFromNode(toolNode, { id: toolId, kind: 'solid' });
        if (tc) tbCols.push(tc);
      }
      root.userData.colliders = tbCols;
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { body: bodyG, lid: lidG, wrench: wrenchG, hammer: hammerG, screwdriver: driverG }, 'industrial_infra/railAndWorkYard', seed, weathering);

    } else if (variant === 'woodSleeper') {
      const lowG = group(root, 0, 0, 0, 'ws_lower');
      const upG = group(root, 0, 0, 0, 'ws_upper');
      // ===== v3.2 显式精雕碰撞：逐根枕木独立 climbable OBB，挂各自旋转 group 保留两层真实轮廓与层间缝隙 =====
      const wsCols = [];
      const addSleeper = (target, x, y, z, ry) => {
        const sg = group(target, x, y, z); sg.rotation.y = ry;
        rounded(sg, woodMat, 0, 0, 0, 1.56, 0.14, 0.22, 0.012);
        // 两端防裂铁箍 + 道钉孔
        for (const ex of [-0.74, 0.74]) {
          box(sg, steelMat, ex, 0, 0, 0.024, 0.146, 0.226, false);
        }
        for (const hx of [-0.46, 0.46]) {
          cylinder(sg, darkMat, [hx, 0.068, -0.04], [hx, 0.074, -0.04], 0.014, 6);
          cylinder(sg, darkMat, [hx, 0.068, 0.04], [hx, 0.074, 0.04], 0.014, 6);
        }
        wsCols.push({ id: `ws_sleeper_${wsCols.length}`, kind: 'climbable', shape: 'obb', box: [-0.78, 0.78, -0.073, 0.073, -0.113, 0.113], node: sg });
      };
      addSleeper(lowG, 0, 0.07, -0.25, 0);
      addSleeper(lowG, 0, 0.07, 0.0, 0);
      addSleeper(lowG, 0, 0.07, 0.25, 0);
      addSleeper(upG, 0, 0.21, -0.12, 0.04);
      addSleeper(upG, 0, 0.21, 0.14, -0.03);
      root.userData.colliders = wsCols;
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { lowerLayer: lowG, upperLayer: upG }, 'industrial_infra/railAndWorkYard', seed, weathering);

    } else if (variant === 'cableReel') {
      const bodyG = group(root, 0, 0, 0, 'cr_body');
      const cableG = group(root, 0, 0, 0, 'cr_cable');
      const R = 0.56, W = 0.52;
      // 两侧厚木圆盘 + 中心钢轴法兰 + 6 螺栓
      for (const sx of [-W * 0.5, W * 0.5]) {
        const disc = cylinder(bodyG, woodMat, [sx - 0.024, R, 0], [sx + 0.024, R, 0], R, 24);
        disc.rotation.z = Math.PI * 0.5;
        const hub = cylinder(bodyG, steelMat, [sx - 0.032, R, 0], [sx + 0.032, R, 0], 0.12, 12);
        hub.rotation.z = Math.PI * 0.5;
        const hole = cylinder(bodyG, darkMat, [sx - 0.035, R, 0], [sx + 0.035, R, 0], 0.045, 10);
        hole.rotation.z = Math.PI * 0.5;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          const bolt = cylinder(bodyG, darkMat, [sx - 0.036, R + Math.sin(a) * 0.088, Math.cos(a) * 0.088], [sx + 0.036, R + Math.sin(a) * 0.088, Math.cos(a) * 0.088], 0.010, 6);
          bolt.rotation.z = Math.PI * 0.5;
        }
      }
      // 缠绕多层黑色粗电缆
      for (let i = 0; i < 11; i++) {
        const cx = -W * 0.42 + (i / 10) * W * 0.84;
        const ring = torus(cableG, rubberMat, cx, R, 0, 0.39, 0.028, 22);
        ring.rotation.y = Math.PI * 0.5;
      }
      // 底部防滚木楔（固定贴地 y=0，紧卡两侧 R=0.56 圆盘底缘，纯静态防滚）
      for (const cz of [-0.30, 0.30]) {
        rounded(bodyG, woodMat, 0, 0.04, cz, W + 0.06, 0.08, 0.12, 0.008);
      }

      // ===== v3.4 显式精雕静态碰撞：两侧立式大圆盘 + 中央绕线鼓全部为轴向 X 的真实 cylinder，底座双楔木紧凑贴地 OBB =====
      root.userData.colliders = [
        HKP.colliderCylinder('cr_disc_l', [-W * 0.5 - 0.024, R, 0], [-W * 0.5 + 0.024, R, 0], R),
        HKP.colliderCylinder('cr_disc_r', [W * 0.5 - 0.024, R, 0], [W * 0.5 + 0.024, R, 0], R),
        HKP.colliderCylinder('cr_drum', [-W * 0.42, R, 0], [W * 0.42, R, 0], 0.418),
        HKP.colliderCylinder('cr_hub_l', [-W * 0.5 - 0.032, R, 0], [-W * 0.5 + 0.032, R, 0], 0.12),
        HKP.colliderCylinder('cr_hub_r', [W * 0.5 - 0.032, R, 0], [W * 0.5 + 0.032, R, 0], 0.12),
        { id: 'cr_chock_back', kind: 'solid', shape: 'obb', box: [-0.29, 0.29, 0, 0.08, -0.36, -0.24] },
        { id: 'cr_chock_front', kind: 'solid', shape: 'obb', box: [-0.29, 0.29, 0, 0.08, 0.24, 0.36] },
      ];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { body: bodyG, interiorTools: cableG }, 'industrial_infra/railAndWorkYard', seed, weathering);

    } else {
      // workBarrier（日式黄黑虎斑 A 字施工围挡）
      const bodyG = group(root, 0, 0, 0, 'wb_frame');
      const boardG = group(root, 0, 0, 0, 'wb_board');
      const stripeMat = HKP.makePrintMat(`wb_stripe_${wQ}`, 256, 64, (g, w, h) => {
        g.fillStyle = '#e0b82e'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1e2022';
        for (let x = -64; x < w + 64; x += 48) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 24, 0); g.lineTo(x + 48, h); g.lineTo(x + 24, h); g.closePath(); g.fill();
        }
      });
      // 左右两组标准 A 字铁管支架（顶部收口至 y=0.70 处并配 U 型鞍座紧卡虎斑横板，绝不刺穿横板顶缘！）
      // ===== v3.2 显式精雕碰撞：左右 A 字四腿 + 侧横撑 + 中连杆全部 capsule，横板薄 OBB，保留下方与腿间镂空 =====
      const wbCols = [];
      for (const lx of [-0.54, 0.54]) {
        cylinder(bodyG, steelMat, [lx, 0.012, -0.25], [lx, 0.71, -0.020], 0.017, 8);
        cylinder(bodyG, steelMat, [lx, 0.012,  0.25], [lx, 0.71,  0.020], 0.017, 8);
        // 底部防滑黑胶脚套
        cylinder(bodyG, rubberMat, [lx, 0, -0.25], [lx, 0.022, -0.25], 0.020, 8);
        cylinder(bodyG, rubberMat, [lx, 0,  0.25], [lx, 0.022,  0.25], 0.020, 8);
        // A 字侧横撑（精确连在两腿 y=0.26 交点 z=±0.168 之间）
        cylinder(bodyG, steelMat, [lx, 0.26, -0.168], [lx, 0.26, 0.168], 0.012, 6);
        // 顶部 U 型卡板鞍座（精确包住横板底与前后两面）
        box(bodyG, steelMat, lx, 0.71, 0, 0.044, 0.020, 0.056, false);
        box(bodyG, steelMat, lx, 0.76,  0.024, 0.044, 0.10, 0.010, false);
        box(bodyG, steelMat, lx, 0.76, -0.024, 0.044, 0.10, 0.010, false);

        const side = lx < 0 ? 'l' : 'r';
        wbCols.push(
          HKP.colliderCapsule(`wb_leg_back_${side}`, [lx, 0.012, -0.25], [lx, 0.71, -0.020], 0.017),
          HKP.colliderCapsule(`wb_leg_front_${side}`, [lx, 0.012, 0.25], [lx, 0.71, 0.020], 0.017),
          HKP.colliderCylinder(`wb_foot_back_${side}`, [lx, 0, -0.25], [lx, 0.022, -0.25], 0.020),
          HKP.colliderCylinder(`wb_foot_front_${side}`, [lx, 0, 0.25], [lx, 0.022, 0.25], 0.020),
          HKP.colliderCapsule(`wb_side_bar_${side}`, [lx, 0.26, -0.168], [lx, 0.26, 0.168], 0.012),
          { id: `wb_saddle_${side}`, kind: 'solid', shape: 'obb', box: [lx - 0.022, lx + 0.022, 0.70, 0.81, -0.03, 0.03] }
        );
      }
      // 顶部黄黑虎斑警示横板 + 精确焊接在两侧 A 字中横撑之间的连杆（0 悬空伸出！）
      rounded(boardG, stripeMat, 0, 0.79, 0, 1.44, 0.16, 0.036, 0.008);
      cylinder(bodyG, steelMat, [-0.54, 0.26, 0], [0.54, 0.26, 0], 0.014, 8);
      wbCols.push(
        { id: 'wb_board', kind: 'solid', shape: 'obb', box: [-0.72, 0.72, 0.71, 0.87, -0.018, 0.018] },
        HKP.colliderCapsule('wb_crossbar', [-0.54, 0.26, 0], [0.54, 0.26, 0], 0.014)
      );
      root.userData.colliders = wbCols;
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { body: bodyG, lid: boardG }, 'industrial_infra/railAndWorkYard', seed, weathering);
    }
  }

  HKP.registerPack({
    id: 'industrial_infra',
    label: '工业基建与建筑外挂包',
    description: '工地、铁道、后巷与建筑外立面高频构件：涵管、管阀配电箱、空调外机、煤气钢瓶/落水管、电线杆与工务围挡',
    defaultEnabled: true,
    items: [
      {
        id: 'concretePipes', fnName: 'buildConcretePipes', label: '钟口水泥涵管（单管 / 三管叠堆）',
        variants: ['single', 'pyramid3'], approxSize: [1.85, 1.72, 1.50],
        parts: ['barrel', 'pipeBL', 'pipeBR', 'pipeTop', 'chocks'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '含钟口倒角、内壁暗影与底部防滚木楔，L2 四级混凝土风化。',
      },
      {
        id: 'pipesAndValves', fnName: 'buildPipesAndValves', label: '工业管阀 / 配电箱 / 壁挂表箱',
        variants: ['valveAssembly', 'breakerBox', 'wallMeterBox'], approxSize: [1.04, 2.02, 0.34],
        parts: ['pipes', 'handwheel', 'gauge', 'box', 'door', 'conduit'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { valveAssembly: 'ground', breakerBox: 'ground', wallMeterBox: 'wall' },
        usageNote: '6 螺栓法兰、256px 压力表/高压警示贴图、可旋转开合箱门（内含空开）及壁挂电表箱，L2 四级做旧。',
      },
      {
        id: 'acOutdoorUnit', fnName: 'buildAcOutdoorUnit', label: '昭和空调外机（落地 / 双层 / 壁挂）',
        variants: ['floorSingle', 'stackedDouble', 'wallBracket'], approxSize: [0.88, 1.32, 0.38],
        parts: ['frame', 'body', 'grille', 'pipes'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { floorSingle: 'ground', stackedDouble: 'ground', wallBracket: 'wall' },
        usageNote: '日式建筑外立面最高频外挂件：真镂空圆形风扇格栅（防糊雪）+ 内部风扇 + 铜管接口，L2 四级做旧。',
      },
      {
        id: 'wallUtilities', fnName: 'buildWallUtilities', label: '外墙煤气钢瓶 / 落水管 / 屋顶排烟',
        variants: ['propaneTwin', 'drainPipeSet', 'rooftopVent'], approxSize: [0.78, 2.46, 0.36],
        parts: ['body', 'pipes', 'detail'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { propaneTwin: 'ground', drainPipeSet: 'wall', rooftopVent: 'ground' },
        usageNote: '含后巷液化气双钢瓶（LPガス）、PVC 外墙落水管组、屋顶镀锌排烟风帽，L2 四级做旧。',
      },
      {
        id: 'utilityPole', fnName: 'buildUtilityPole', label: '日式电线杆与柱上变压器',
        variants: ['concretePole', 'woodPole'], approxSize: [1.40, 5.40, 0.56],
        parts: ['pole', 'crossarms', 'transformer', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '水泥电柱+柱上油浸变压器 / 昭和木电杆+街角广告铁牌，预留 wireAnchors 挂线锚点，L2 四级做旧。',
      },
      {
        id: 'railAndWorkYard', fnName: 'buildRailAndWorkYard', label: '工务构件（工具箱 / 枕木 / 线盘 / 施工围挡）',
        variants: ['toolBox', 'woodSleeper', 'cableReel', 'workBarrier'], approxSize: [1.56, 1.12, 0.65],
        parts: ['body', 'lid', 'interiorTools', 'lowerLayer', 'upperLayer'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '工具箱可开盖露内部工具、木枕木带防裂铁箍、电缆盘带 6 螺栓钢法兰、黄黑虎斑 A 字施工围挡，L2 四级做旧。',
      },
    ],
  }, { buildConcretePipes, buildPipesAndValves, buildAcOutdoorUnit, buildWallUtilities, buildUtilityPole, buildRailAndWorkYard });
})();
