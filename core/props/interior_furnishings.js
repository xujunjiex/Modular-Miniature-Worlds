// ============================================================================
// core/props/interior_furnishings.js — 【公共资产包】室内家具与昭和旧物包 (v2.0)
// 包含：tablesAndDesks（5款）/ seating（6款）/ shelvingAndStorage（5款）/ retroAppliances（8款）
// 规范：家具 L2 四级 / 旧家电 L1 二级 · 0 随机值 · 0 PointLight · 室内防积雪 · 精确挂载
// ============================================================================
(function registerInteriorFurnishingsPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;
  const _memoTex = (window._HKPackHelpers && window._HKPackHelpers._memoTex) || null;
  if (typeof _memoTex === 'function') {
    _ifWoodTex = _memoTex('ifWood', _ifWoodTex);
    _ifVelvetTex = _memoTex('ifVelvet', _ifVelvetTex);
    _ifMetalTex = _memoTex('ifMetal', _ifMetalTex);
    _ifScoreTex = _memoTex('ifScore', _ifScoreTex);
  }

  // ==================== 1. 桌案与柜台（tablesAndDesks · 5款 · L2 四级） ====================
  function buildTablesAndDesks(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'schoolDesk'; // schoolDesk | workBench | cafeTable | kotatsuLow
    if (variant === 'shopCounter') return buildShelvingAndStorage(parent, opts);

    const root = HKP.createPropRoot(parent, opts, `prop_table_${variant}`);
    const topG = group(root, 0, 0, 0, 'td_top');
    const legsG = group(root, 0, 0, 0, 'td_legs');
    const shelfG = group(root, 0, 0, 0, 'td_underShelf');
    const colliders = [];

    const woodLight = HKP.makeWeatheredMat(0xb68d58, { seed: 801, weathering, style: 'wood', noSnow: true });
    const woodDark = HKP.makeWeatheredMat(0x6e4a2e, { seed: 802, weathering, style: 'wood', noSnow: true });
    const steelMat = HKP.makeWeatheredMat(0x5a6268, { seed: 803, weathering, style: 'metal', noSnow: true });
    const blueMat = HKP.makeWeatheredMat(0x2e5c7c, { seed: 804, weathering, style: 'paint', noSnow: true });
    const glassMat = HKP.makeWeatheredMat(0x88b4bc, { seed: 805, weathering: weathering * 0.5, style: 'glass', transparent: true, opacity: 0.34, side: T.DoubleSide, noSnow: true });
    glassMat.depthWrite = false;
    const rubberMat = HKP.makeWeatheredMat(0x242628, { seed: 806, weathering, style: 'rubber', noSnow: true });

    if (variant === 'schoolDesk') {
      const W = 0.65, D = 0.45, H = 0.72;
      rounded(topG, woodLight, 0, H, 0, W, 0.026, D, 0.008);
      // 开放式铁皮桌斗 + 右侧书包挂钩
      box(shelfG, steelMat, 0, H - 0.11, 0, W - 0.08, 0.014, D - 0.07, true);
      box(shelfG, steelMat, -(W - 0.08) * 0.5, H - 0.06, 0, 0.012, 0.10, D - 0.07, true);
      box(shelfG, steelMat, (W - 0.08) * 0.5, H - 0.06, 0, 0.012, 0.10, D - 0.07, true);
      box(shelfG, steelMat, 0, H - 0.06, -(D - 0.07) * 0.5, W - 0.08, 0.10, 0.012, true);
      // 焊固在右侧桌斗外壁（x = (W-0.08)*0.5 + 0.006）上的日式书包 J 型上翘挂钩（带安装背板，0 悬空）
      const hookBaseX = (W - 0.08) * 0.5 + 0.006;
      box(shelfG, steelMat, hookBaseX, H - 0.072, 0, 0.006, 0.040, 0.032, false);
      curve(shelfG, steelMat, [
        [hookBaseX, H - 0.072, 0],
        [hookBaseX + 0.022, H - 0.076, 0],
        [hookBaseX + 0.034, H - 0.102, 0],
        [hookBaseX + 0.042, H - 0.106, 0],
        [hookBaseX + 0.046, H - 0.086, 0]
      ], 0.0055, 10, 6);
      // 四角钢管腿 + 橡胶脚套 + 侧横撑
      for (const lx of [-W * 0.44, W * 0.44]) {
        for (const lz of [-D * 0.40, D * 0.40]) {
          cylinder(legsG, steelMat, [lx, 0.02, lz], [lx, H - 0.01, lz], 0.014, 8);
          cylinder(legsG, rubberMat, [lx, 0, lz], [lx, 0.024, lz], 0.016, 8);
        }
        cylinder(legsG, steelMat, [lx, 0.12, -D * 0.40], [lx, 0.12, D * 0.40], 0.011, 6);
      }
      cylinder(legsG, steelMat, [-W * 0.44, 0.16, -D * 0.40], [W * 0.44, 0.16, -D * 0.40], 0.011, 6);
      colliders.push({ id: 'desktop', shape: 'obb', kind: 'climbable', center: [0, H, 0], size: [W, 0.028, D] });
      const cw = (W - 0.068) * 0.5, cd = (D - 0.058) * 0.5;
      colliders.push(...HKP.colliderHollowBox('desk_cubby', -cw, cw, H - 0.117, H - 0.003, -cd, cd, { wallT: 0.014, bottomT: 0.014, openFront: true, hasTop: false, wallKind: 'hollow_wall' }));
      colliders.push(HKP.colliderCapsule('bag_hook', [hookBaseX, H - 0.072, 0], [hookBaseX + 0.046, H - 0.098, 0], 0.012));
      for (const lx of [-W * 0.44, W * 0.44]) {
        const sx = lx < 0 ? 'L' : 'R';
        for (const lz of [-D * 0.40, D * 0.40]) {
          colliders.push(HKP.colliderCylinder(`leg_${sx}_${lz < 0 ? 'B' : 'F'}`, [lx, 0, lz], [lx, H - 0.01, lz], 0.016));
        }
        colliders.push(HKP.colliderCapsule(`stretcher_${sx}`, [lx, 0.12, -D * 0.40], [lx, 0.12, D * 0.40], 0.012));
      }
      colliders.push(HKP.colliderCapsule('stretcher_back', [-W * 0.44, 0.16, -D * 0.40], [W * 0.44, 0.16, -D * 0.40], 0.012));
      root.userData.hkTippable = true;
      root.userData.tipMass = 1.8;
      root.userData.muStatic = 0.46;
      root.userData.surfaceRegions = [
        { id: 'schoolDesk_top', label: '课桌桌面', parentNode: root, surfaceY: H + 0.013, minX: -W * 0.5, maxX: W * 0.5, minZ: -D * 0.5, maxZ: D * 0.5, clearH: 1.5, wallPad: 0.008, itemGap: 0.006, isEnclosed: false, obstacles: [], requireOpenFn: () => true },
        { id: 'schoolDesk_cubby', label: '课桌桌斗', parentNode: root, surfaceY: H - 0.103, minX: -(cw - 0.014), maxX: (cw - 0.014), minZ: -(cd - 0.014), maxZ: (cd - 0.006), clearH: 0.088, wallPad: 0.004, itemGap: 0.006, isEnclosed: true, obstacles: [], requireOpenFn: () => true },
      ];

    } else if (variant === 'workBench') {
      const W = 1.48, D = 0.72, H = 0.84;
      rounded(topG, woodLight, 0, H, 0, W, 0.052, D, 0.010);
      // 左侧蓝色台虎钳
      rounded(topG, blueMat, -W * 0.38, H + 0.065, D * 0.36, 0.14, 0.09, 0.18, 0.010);
      cylinder(topG, steelMat, [-W * 0.38, H + 0.07, D * 0.46], [-W * 0.38, H + 0.07, D * 0.53], 0.012, 8);
      cylinder(topG, steelMat, [-W * 0.38 - 0.08, H + 0.07, D * 0.52], [-W * 0.38 + 0.08, H + 0.07, D * 0.52], 0.007, 6);
      // 桌下完整实木围板抽屉箱框架 + 中央立隔板 + 固定承重滑轨（紧固在四腿与桌底之间，彻底 0 悬空！）
      const bayTop = H - 0.026, bayBot = H - 0.195, bayH = bayTop - bayBot, bayMidY = (bayTop + bayBot) * 0.5;
      const apronZ = D * 0.42;
      const legX = W * 0.45;
      const apronD = apronZ * 2;
      // 左右侧围板 + 后背围板 + 中央分腔立隔板
      box(shelfG, woodDark, -legX, bayMidY, 0, 0.028, bayH, apronD, true);
      box(shelfG, woodDark,  legX, bayMidY, 0, 0.028, bayH, apronD, true);
      box(shelfG, woodDark, 0, bayMidY, -apronZ, W * 0.90, bayH, 0.024, true);
      box(shelfG, woodDark, 0, bayMidY, 0, 0.028, bayH, apronD - 0.02, true);
      // 抽屉箱底部前后横档 + 四条固定滑轨托条（每格左右各一条，托住抽屉底侧边沿）
      box(shelfG, woodDark, 0, bayBot + 0.012,  apronZ - 0.014, W * 0.90, 0.024, 0.028, true);
      box(shelfG, woodDark, 0, bayBot + 0.012, -apronZ + 0.014, W * 0.90, 0.024, 0.028, true);
      const railY = bayBot + 0.028;
      for (const rx of [-legX + 0.026, -0.026, 0.026, legX - 0.026]) {
        box(shelfG, steelMat, rx, railY, 0, 0.018, 0.016, apronD - 0.04, false);
      }

      // 两个真中空木质抽屉（严丝合缝坐落于固定轨道内，支持各自独立沿 +Z 滑轨拉出！）
      const wbDrawers = [];
      const wbSpecs = [
        { id: 'drawerLeft', label: '左抽屉', dx: -legX * 0.5 },
        { id: 'drawerRight', label: '右抽屉', dx:  legX * 0.5 },
      ];
      for (let di = 0; di < 2; di++) {
        const sp = wbSpecs[di];
        const dw = legX - 0.042, dh = bayH - 0.032, dd = apronD - 0.045, dt = 0.014;
        const drG = group(shelfG, sp.dx, bayMidY + 0.008, 0.012, `wb_${sp.id}`);
        box(drG, woodDark, 0, -dh * 0.5 + dt * 0.5, 0, dw, dt, dd, true);
        box(drG, woodLight, 0, 0,  dd * 0.5 - dt * 0.5, dw + 0.014, dh + 0.008, dt + 0.004, true); // 面板略宽盖缝
        box(drG, woodDark, 0, 0, -dd * 0.5 + dt * 0.5, dw, dh, dt, true);
        box(drG, woodDark, -dw * 0.5 + dt * 0.5, 0, 0, dt, dh, dd - dt * 2, true);
        box(drG, woodDark,  dw * 0.5 - dt * 0.5, 0, 0, dt, dh, dd - dt * 2, true);
        // 抽屉两侧固定滑槽条
        box(drG, steelMat, -dw * 0.5 - 0.004, -dh * 0.25, -0.01, 0.008, 0.014, dd - 0.04, false);
        box(drG, steelMat,  dw * 0.5 + 0.004, -dh * 0.25, -0.01, 0.008, 0.014, dd - 0.04, false);
        rounded(drG, steelMat, 0, 0, dd * 0.5 + 0.012, 0.12, 0.022, 0.018, 0.004);
        const hdw = (dw + 0.014) * 0.5, hdh = (dh + 0.008) * 0.5, hdd = (dd + 0.006) * 0.5;
        colliders.push(...HKP.colliderHollowBox(`wb_${sp.id}`, -hdw, hdw, -hdh, hdh, -hdd, hdd, { wallT: dt + 0.004, bottomT: dt + 0.004, node: drG, wallKind: 'hollow_wall' }));
        colliders.push(HKP.colliderCapsule(`wb_${sp.id}_handle`, [-0.06, 0, dd * 0.5 + 0.012], [0.06, 0, dd * 0.5 + 0.012], 0.012, { node: drG }));
        const baseZ = 0.012;
        wbDrawers.push({
          id: sp.id, label: sp.label, type: 'slide', axis: 'z', range: [0, 0.34], node: drG, value: 0,
          setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; drG.position.z = baseZ + cl * 0.34; }
        });
      }
      root.userData.interactables = wbDrawers;
      root.userData.wbDrawerMeta = wbDrawers.map((d) => ({
        id: d.id,
        label: d.label,
        node: d.node,
        interactable: d,
        innerFloorY: -(bayH - 0.032) * 0.5 + 0.014,
        innerW: legX - 0.042 - 0.032,
        innerD: apronD - 0.045 - 0.032,
        innerH: bayH - 0.046,
      }));
      root.userData.placementSlots = [];
      for (const dm of root.userData.wbDrawerMeta) {
        const isLeft = dm.id === 'drawerLeft';
        const openFn = () => dm.interactable.value > 0.35;
        if (isLeft) {
          root.userData.placementSlots.push(
            {
              id: `wb_${dm.id}_slot0`,
              label: `${dm.label}左位`,
              category: 'workbench_drawer',
              parentNode: dm.node,
              x: -0.14, surfaceTopY: dm.innerFloorY, z: 0.02,
              yaw: 0.12,
              clearH: dm.innerH,
              halfX: dm.innerW * 0.23, halfZ: dm.innerD * 0.44,
              requireOpenFn: openFn,
              initialItemKey: 'bottlesAndCans:coffeeCan',
              seed: 711,
            },
            {
              id: `wb_${dm.id}_slot1`,
              label: `${dm.label}右位`,
              category: 'workbench_drawer',
              parentNode: dm.node,
              x: 0.14, surfaceTopY: dm.innerFloorY, z: -0.02,
              yaw: -0.15,
              clearH: dm.innerH,
              halfX: dm.innerW * 0.23, halfZ: dm.innerD * 0.44,
              requireOpenFn: openFn,
              initialItemKey: 'produceItems:mikan',
              seed: 712,
            }
          );
        } else {
          // 右抽屉单居中宽槽：完整容纳光坂町旧报（0.297×0.225m），四壁留白 >14cm，绝不探出抽屉侧板！
          root.userData.placementSlots.push({
            id: `wb_${dm.id}_slot0`,
            label: `${dm.label}中位`,
            category: 'workbench_drawer',
            parentNode: dm.node,
            x: 0.0, surfaceTopY: dm.innerFloorY, z: 0.0,
            yaw: 0.0,
            clearH: dm.innerH,
            halfX: dm.innerW * 0.44, halfZ: dm.innerD * 0.44,
            requireOpenFn: openFn,
            initialItemKey: 'cleaningAndPaper:newspaper',
            seed: 721,
          });
        }
      }
      root.userData.surfaceRegions = [
        {
          id: 'workBench_top',
          label: '工作台桌面',
          parentNode: root,
          surfaceY: H + 0.026,
          minX: -W * 0.5, maxX: W * 0.5,
          minZ: -D * 0.5, maxZ: D * 0.5,
          clearH: 1.5,
          wallPad: 0.008,
          itemGap: 0.006,
          isEnclosed: false,
          obstacles: [
            { id: 'vise_body',   cx: -W * 0.38, cz: D * 0.36, hx: 0.075, hz: 0.100, yaw: 0 },
            { id: 'vise_handle', cx: -W * 0.38, cz: D * 0.52, hx: 0.094, hz: 0.018, yaw: 0 },
          ],
          requireOpenFn: () => true,
        },
        {
          id: 'workBench_lowerShelf',
          label: '工作台下层板',
          parentNode: root,
          surfaceY: 0.214,
          minX: -(W - 0.18) * 0.5, maxX: (W - 0.18) * 0.5,
          minZ: -(D - 0.20) * 0.5, maxZ: (D - 0.20) * 0.5,
          clearH: 0.42,
          wallPad: 0.008,
          itemGap: 0.006,
          isEnclosed: false,
          obstacles: [],
          requireOpenFn: () => true,
        },
        ...root.userData.wbDrawerMeta.map((dm) => ({
          id: `workBench_${dm.id}`,
          label: dm.label,
          parentNode: dm.node,
          surfaceY: dm.innerFloorY,
          minX: -dm.innerW * 0.5, maxX: dm.innerW * 0.5,
          minZ: -dm.innerD * 0.5, maxZ: dm.innerD * 0.5,
          clearH: dm.innerH,
          wallPad: 0.004,
          itemGap: 0.006,
          isEnclosed: true,
          obstacles: [],
          requireOpenFn: () => dm.interactable.value > 0.35,
        })),
      ];
      root.userData.setOpen = (t = 0) => { wbDrawers[0].setValue(t); wbDrawers[1].setValue(t * 0.65); };
      if (opts.openAmount) root.userData.setOpen(opts.openAmount);
      rounded(shelfG, woodDark, 0, 0.20, 0, W - 0.12, 0.028, D - 0.14, 0.006);
      for (const lx of [-W * 0.45, W * 0.45]) {
        for (const lz of [-D * 0.42, D * 0.42]) {
          box(legsG, woodDark, lx, H * 0.5, lz, 0.065, H, 0.065, true);
          colliders.push({ id: `leg_${lx < 0 ? 'L' : 'R'}_${lz < 0 ? 'B' : 'F'}`, shape: 'obb', kind: 'solid', center: [lx, H * 0.5, lz], size: [0.068, H, 0.068] });
        }
      }
      colliders.push(
        { id: 'bench_top', shape: 'obb', kind: 'climbable', center: [0, H, 0], size: [W, 0.054, D] },
        { id: 'vise_body', shape: 'obb', kind: 'solid', center: [-W * 0.38, H + 0.065, D * 0.36], size: [0.15, 0.095, 0.20] },
        HKP.colliderCapsule('vise_handle', [-W * 0.38 - 0.08, H + 0.07, D * 0.52], [-W * 0.38 + 0.08, H + 0.07, D * 0.52], 0.014),
        { id: 'apron_L', shape: 'obb', kind: 'hollow_wall', center: [-legX, bayMidY, 0], size: [0.032, bayH, apronD] },
        { id: 'apron_R', shape: 'obb', kind: 'hollow_wall', center: [legX, bayMidY, 0], size: [0.032, bayH, apronD] },
        { id: 'apron_back', shape: 'obb', kind: 'hollow_wall', center: [0, bayMidY, -apronZ], size: [W * 0.90, bayH, 0.028] },
        { id: 'apron_mid', shape: 'obb', kind: 'hollow_wall', center: [0, bayMidY, 0], size: [0.032, bayH, apronD - 0.02] },
        { id: 'apron_rail_F', shape: 'obb', kind: 'hollow_wall', center: [0, bayBot + 0.012, apronZ - 0.014], size: [W * 0.90, 0.026, 0.030] },
        { id: 'apron_rail_B', shape: 'obb', kind: 'hollow_wall', center: [0, bayBot + 0.012, -apronZ + 0.014], size: [W * 0.90, 0.026, 0.030] },
        { id: 'lower_shelf', shape: 'obb', kind: 'climbable', center: [0, 0.20, 0], size: [W - 0.12, 0.030, D - 0.14] }
      );

    } else if (variant === 'cafeTable') {
      const H = 0.72;
      rounded(topG, woodDark, 0, H, 0, 0.72, 0.032, 0.72, 0.014);
      cylinder(legsG, steelMat, [0, 0.05, 0], [0, H - 0.01, 0], 0.042, 12);
      rounded(legsG, steelMat, 0, 0.028, 0, 0.52, 0.056, 0.09, 0.010);
      rounded(legsG, steelMat, 0, 0.028, 0, 0.09, 0.056, 0.52, 0.010);
      colliders.push(
        { id: 'table_top', shape: 'obb', kind: 'climbable', center: [0, H, 0], size: [0.72, 0.034, 0.72] },
        HKP.colliderCylinder('pedestal', [0, 0.05, 0], [0, H - 0.01, 0], 0.044),
        { id: 'base_x', shape: 'obb', kind: 'solid', center: [0, 0.028, 0], size: [0.52, 0.058, 0.092] },
        { id: 'base_z', shape: 'obb', kind: 'solid', center: [0, 0.028, 0], size: [0.092, 0.058, 0.52] }
      );
      root.userData.surfaceRegions = [
        { id: 'cafeTable_top', label: '喫茶方桌桌面', parentNode: root, surfaceY: H + 0.016, minX: -0.36, maxX: 0.36, minZ: -0.36, maxZ: 0.36, clearH: 1.5, wallPad: 0.008, itemGap: 0.006, isEnclosed: false, obstacles: [], requireOpenFn: () => true },
      ];

    } else if (variant === 'kotatsuLow') {
      // 昭和和室折脚矮木桌
      const W = 0.92, D = 0.68, H = 0.34;
      rounded(topG, woodDark, 0, H, 0, W, 0.032, D, 0.012);
      box(shelfG, woodDark, 0, H - 0.045, 0, W - 0.14, 0.055, D - 0.14, true);
      colliders.push(
        { id: 'kotatsu_top', shape: 'obb', kind: 'climbable', center: [0, H, 0], size: [W, 0.034, D] },
        { id: 'kotatsu_apron', shape: 'obb', kind: 'solid', center: [0, H - 0.045, 0], size: [W - 0.14, 0.058, D - 0.14] }
      );
      for (const lx of [-W * 0.42, W * 0.42]) {
        for (const lz of [-D * 0.40, D * 0.40]) {
          rounded(legsG, woodDark, lx, H * 0.48, lz, 0.052, H - 0.02, 0.052, 0.008);
          colliders.push({ id: `leg_${lx < 0 ? 'L' : 'R'}_${lz < 0 ? 'B' : 'F'}`, shape: 'obb', kind: 'solid', center: [lx, H * 0.48, lz], size: [0.056, H - 0.01, 0.056] });
        }
      }
      root.userData.surfaceRegions = [
        { id: 'kotatsuLow_top', label: '和室矮桌桌面', parentNode: root, surfaceY: H + 0.016, minX: -W * 0.5, maxX: W * 0.5, minZ: -D * 0.5, maxZ: D * 0.5, clearH: 1.5, wallPad: 0.008, itemGap: 0.006, isEnclosed: false, obstacles: [], requireOpenFn: () => true },
      ];

    }
    root.userData.colliders = colliders;
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { top: topG, legs: legsG, underShelf: shelfG }, 'interior_furnishings/tablesAndDesks', seed, weathering);
  }

  // ==================== 2. 椅凳与沙发（seating · 6款 · L2 四级） ====================
  function buildSeating(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'woodChair'; // woodChair | foldingChair | cafeStool | schoolChair | retroSofa | pianoStool

    const root = HKP.createPropRoot(parent, opts, `prop_seat_${variant}`);
    const seatG = group(root, 0, 0, 0, 'st_seat');
    const backG = group(root, 0, 0, 0, 'st_backrest');
    const legsG = group(root, 0, 0, 0, 'st_legs');
    const colliders = [];

    const woodMat = HKP.makeWeatheredMat(0x8e643c, { seed: 811, weathering, style: 'wood', noSnow: true });
    const woodLight = HKP.makeWeatheredMat(0xb68d58, { seed: 812, weathering, style: 'wood', noSnow: true });
    const steelMat = HKP.makeWeatheredMat(0x646c72, { seed: 813, weathering, style: 'metal', noSnow: true });
    const blueMat = HKP.makeWeatheredMat(0x2c628a, { seed: 814, weathering, style: 'paint', noSnow: true });
    const sofaMat = HKP.makeWeatheredMat(0x7c2c2c, { seed: 815, weathering, style: 'fabric', noSnow: true });
    const plasMat = HKP.makeWeatheredMat(0xc84836, { seed: 816, weathering, style: 'plastic', noSnow: true });
    const rubberMat = HKP.makeWeatheredMat(0x242628, { seed: 817, weathering, style: 'rubber', noSnow: true });

    if (variant === 'woodChair') {
      const sh = 0.44;
      rounded(seatG, woodMat, 0, sh, 0, 0.42, 0.032, 0.42, 0.008);
      for (const lx of [-0.18, 0.18]) {
        box(legsG, woodMat, lx, sh * 0.5, 0.18, 0.036, sh, 0.036, true);
        box(legsG, woodMat, lx, 0.43, -0.18, 0.036, 0.86, 0.036, true);
        box(legsG, woodMat, lx, 0.16, 0, 0.022, 0.024, 0.34, false);
      }
      box(legsG, woodMat, 0, 0.16, -0.18, 0.34, 0.024, 0.022, false);
      rounded(backG, woodMat, 0, 0.66, -0.18, 0.34, 0.075, 0.022, 0.006);
      rounded(backG, woodMat, 0, 0.80, -0.18, 0.34, 0.085, 0.022, 0.006);
      colliders.push(
        { id: 'seat', shape: 'obb', kind: 'climbable', center: [0, sh, 0], size: [0.42, 0.034, 0.42] },
        { id: 'leg_FL', shape: 'obb', kind: 'solid', center: [-0.18, sh * 0.5, 0.18], size: [0.038, sh, 0.038] },
        { id: 'leg_FR', shape: 'obb', kind: 'solid', center: [ 0.18, sh * 0.5, 0.18], size: [0.038, sh, 0.038] },
        { id: 'post_BL', shape: 'obb', kind: 'solid', center: [-0.18, 0.43, -0.18], size: [0.038, 0.86, 0.038] },
        { id: 'post_BR', shape: 'obb', kind: 'solid', center: [ 0.18, 0.43, -0.18], size: [0.038, 0.86, 0.038] },
        { id: 'rail_L', shape: 'obb', kind: 'solid', center: [-0.18, 0.16, 0], size: [0.024, 0.026, 0.34] },
        { id: 'rail_R', shape: 'obb', kind: 'solid', center: [ 0.18, 0.16, 0], size: [0.024, 0.026, 0.34] },
        { id: 'rail_B', shape: 'obb', kind: 'solid', center: [0, 0.16, -0.18], size: [0.34, 0.026, 0.024] },
        { id: 'slat_low', shape: 'obb', kind: 'solid', center: [0, 0.66, -0.18], size: [0.34, 0.078, 0.024] },
        { id: 'slat_hi', shape: 'obb', kind: 'solid', center: [0, 0.80, -0.18], size: [0.34, 0.088, 0.024] }
      );
      root.userData.hkTippable = true;
      root.userData.tipMass = 1.0;

    } else if (variant === 'foldingChair') {
      // 日式昭和钢管折叠椅（パイプ椅子 · 高精重制版：纯同轴旋转铰链，0 悬空铆钉，软包微弧坐垫与靠背，展开/折叠态均精确接地）
      const seatW = 0.38, seatY = 0.440, frameX = 0.210;
      const innerXMag = frameX - 0.024;
      const mainSlopeZ = (y) => 0.210 + ((y - 0.018) / (0.770 - 0.018)) * (-0.178 - 0.210);
      // 精确求解主立管与后撑腿的几何交点作为同轴铰链枢轴（0.00mm 偏心，彻底杜绝折叠悬空！）
      const _mSlope = (-0.178 - 0.210) / (0.770 - 0.018);
      const _rSlope = (0.155 - (-0.188)) / ((seatY - 0.024) - 0.018);
      const hingeY = 0.018 + (-0.188 - 0.210) / (_mSlope - _rSlope);
      const hingeZ = mainSlopeZ(hingeY);
      const seatPinY = 0.432;
      const seatPinZ = mainSlopeZ(seatPinY);

      const chromeMat = HKP.makeWeatheredMat(0xc4ccd4, { seed: 822, weathering: weathering * 0.65, style: 'metal', noSnow: true });
      const darkSteelMat = HKP.makeWeatheredMat(0x3a4048, { seed: 823, weathering: weathering * 0.85, style: 'metal', noSnow: true });
      const vinylBlueMat = HKP.makeWeatheredMat(0x28567e, { seed: 824, weathering: weathering * 0.75, style: 'leather', noSnow: true });
      const vinylTrimMat = HKP.makeWeatheredMat(0x1d3e5c, { seed: 825, weathering: weathering * 0.75, style: 'leather', noSnow: true });

      const mainG = group(legsG, 0, 0, 0, 'fc_mainFrame');
      const rearPivot = group(legsG, 0, hingeY, hingeZ, 'fc_rearPivot');
      const seatPivot = group(seatG, 0, seatPinY, seatPinZ, 'fc_seatPivot');

      // 1) 外侧主立管框架（挂于 mainG）
      for (const sgn of [-1, 1]) {
        const lx = sgn * frameX;
        cylinder(mainG, steelMat, [lx, 0.018, 0.210], [lx, 0.770, -0.178], 0.0115, 12);
        cylinder(mainG, rubberMat, [lx, 0.000, 0.218], [lx, 0.028, 0.204], 0.0145, 10);
        box(mainG, darkSteelMat, lx - sgn * 0.010, hingeY, hingeZ, 0.016, 0.044, 0.028, false);
        box(mainG, darkSteelMat, lx - sgn * 0.010, seatPinY, seatPinZ, 0.016, 0.036, 0.026, false);
      }
      const topArchPts = [
        [-frameX, 0.770, -0.178],
        [-frameX + 0.022, 0.818, -0.194],
        [-frameX * 0.55, 0.836, -0.200],
        [0, 0.840, -0.202],
        [ frameX * 0.55, 0.836, -0.200],
        [ frameX - 0.022, 0.818, -0.194],
        [ frameX, 0.770, -0.178],
      ];
      curve(mainG, steelMat, topArchPts, 0.0115, 18, 10);
      const frontBarY = 0.138, frontBarZ = mainSlopeZ(frontBarY);
      cylinder(mainG, steelMat, [-frameX, frontBarY, frontBarZ], [frameX, frontBarY, frontBarZ], 0.0095, 10);
      for (const sgn of [-1, 1]) {
        cylinder(mainG, chromeMat, [sgn * (frameX - 0.014), frontBarY, frontBarZ], [sgn * (frameX + 0.002), frontBarY, frontBarZ], 0.0125, 8);
      }

      // 2) 高精微弧软包靠背（挂于 backG，严格贴合主立管前内侧，含冲压钢背板 + 软包垫 + 4 颗嵌入式铆钉）
      const bkY = 0.708, bkZ = mainSlopeZ(bkY);
      const bkPitch = Math.atan2(-0.178 - 0.210, 0.770 - 0.018);
      const backUnit = group(backG, 0, bkY, bkZ, 'fc_backUnit');
      backUnit.rotation.x = bkPitch;
      rounded(backUnit, darkSteelMat, 0, 0, -0.005, seatW + 0.016, 0.156, 0.010, 0.004);
      rounded(backUnit, vinylBlueMat, 0, 0,  0.008, seatW + 0.008, 0.148, 0.022, 0.009);
      rounded(backUnit, vinylTrimMat, 0, 0,  0.002, seatW + 0.014, 0.152, 0.010, 0.005);
      for (const rx of [-frameX + 0.012, frameX - 0.012]) {
        for (const ry of [-0.046, 0.046]) {
          cylinder(backUnit, chromeMat, [rx, ry, -0.013], [rx, ry, -0.006], 0.0055, 8);
        }
      }

      // 3) 后撑腿组件（挂于 rearPivot，纯绕 (0, hingeY, hingeZ) 旋转，0 平移漂移，同轴铆钉 0 悬空！）
      const rFootY = 0.018 - hingeY, rFootZ = -0.188 - hingeZ;
      const rTopY  = (seatY - 0.024) - hingeY, rTopZ = 0.155 - hingeZ;
      for (const sgn of [-1, 1]) {
        const ix = sgn * innerXMag;
        const lx = sgn * frameX;
        cylinder(rearPivot, steelMat, [ix, rFootY, rFootZ], [ix, rTopY, rTopZ], 0.0105, 12);
        cylinder(rearPivot, rubberMat, [ix, -hingeY, rFootZ - 0.010], [ix, 0.028 - hingeY, rFootZ + 0.006], 0.014, 10);
        cylinder(rearPivot, chromeMat, [ix - sgn * 0.012, 0, 0], [lx + sgn * 0.014, 0, 0], 0.0068, 10);
        cylinder(rearPivot, rubberMat, [ix, rTopY - 0.006, rTopZ - 0.006], [ix, rTopY + 0.010, rTopZ + 0.008], 0.0125, 8);
      }
      const rBarFrac = 0.36;
      const rbY = rFootY + (rTopY - rFootY) * rBarFrac;
      const rbZ = rFootZ + (rTopZ - rFootZ) * rBarFrac;
      cylinder(rearPivot, steelMat, [-innerXMag, rbY, rbZ], [innerXMag, rbY, rbZ], 0.009, 10);
      cylinder(rearPivot, steelMat, [-innerXMag, rTopY, rTopZ], [innerXMag, rTopY, rTopZ], 0.0095, 10);

      // 4) 高精软包座板组件（挂于 seatPivot，纯绕 (0, seatPinY, seatPinZ) 旋转，0 悬空销钉！）
      const seatCenterZ = 0.025 - seatPinZ;
      rounded(seatPivot, darkSteelMat, 0, -0.010, seatCenterZ, seatW - 0.010, 0.012, 0.352, 0.004);
      rounded(seatPivot, vinylTrimMat, 0,  0.004, seatCenterZ, seatW + 0.004, 0.020, 0.366, 0.008);
      rounded(seatPivot, vinylBlueMat, 0,  0.012, seatCenterZ, seatW - 0.004, 0.022, 0.358, 0.010);
      for (const sgn of [-1, 1]) {
        const armX = sgn * (seatW * 0.5 - 0.006);
        box(seatPivot, darkSteelMat, armX, -0.006, seatCenterZ * 0.55, 0.010, 0.016, 0.24, false);
        cylinder(seatPivot, chromeMat, [armX - sgn * 0.008, 0, 0], [sgn * (frameX + 0.013), 0, 0], 0.0068, 10);
      }

      // 纯同轴机械折叠同步函数（t=0 展开就绪，t=1 严丝合缝贴平主框，0 零件悬空！）
      root.userData.__fcRigParts = { mainG, rearPivot, seatPivot };
      const _mainAng = Math.atan2(-0.178 - 0.210, 0.770 - 0.018); // 主框与 +Y 夹角（负值）
      const _rearAng = Math.atan2(rTopZ - rFootZ, rTopY - rFootY);  // 后腿与 +Y 夹角（正值）
      const _foldRearRot = -(_rearAng - _mainAng);                  // 精确贴平主框的旋转角
      const _foldSeatRot = -(Math.PI * 0.5 - _mainAng);             // 座板 +Z 精确折平至主框方向
      root.userData.__fcHingeMeta = { hingeY, hingeZ, rFootY, rFootZ, rTopY, rTopZ, mainAng: _mainAng };
      root.userData.setFoldProgress = function (t) {
        const cl = Math.max(0, Math.min(1, t || 0));
        rearPivot.rotation.x = cl * _foldRearRot;
        seatPivot.rotation.x = cl * _foldSeatRot;
      };

      colliders.push(
        { id: 'seat', shape: 'obb', kind: 'climbable', node: seatPivot, center: [0, 0.006, seatCenterZ], size: [seatW + 0.006, 0.036, 0.368] },
        { id: 'backrest', shape: 'obb', kind: 'solid', node: backUnit, center: [0, 0, 0.004], size: [seatW + 0.016, 0.158, 0.032] },
        HKP.colliderCapsule('bar_front_low', [-frameX, frontBarY, frontBarZ], [frameX, frontBarY, frontBarZ], 0.011, { node: mainG }),
        HKP.colliderCapsule('bar_back_low', [-innerXMag, rbY, rbZ], [innerXMag, rbY, rbZ], 0.011, { node: rearPivot }),
        HKP.colliderCapsule('bar_under_seat', [-innerXMag, rTopY, rTopZ], [innerXMag, rTopY, rTopZ], 0.011, { node: rearPivot })
      );
      for (const sgn of [-1, 1]) {
        const tag = sgn < 0 ? 'L' : 'R';
        const lx = sgn * frameX, ix = sgn * innerXMag;
        colliders.push(
          HKP.colliderCapsule(`main_tube_${tag}`, [lx, 0, 0.215], [lx, 0.770, -0.178], 0.015, { node: mainG }),
          HKP.colliderCapsule(`rear_tube_${tag}`, [ix, -hingeY, rFootZ], [ix, rTopY, rTopZ], 0.015, { node: rearPivot })
        );
      }
      colliders.push(...HKP.colliderFromCurve(topArchPts, 0.013, { id: 'top_ubar', node: mainG }));

    } else if (variant === 'cafeStool') {
      cylinder(seatG, sofaMat, [0, 0.64, 0], [0, 0.70, 0], 0.17, 16);
      colliders.push(HKP.colliderCylinder('stool_seat', [0, 0.64, 0], [0, 0.70, 0], 0.172, { kind: 'climbable' }));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI * 0.25;
        cylinder(legsG, steelMat, [Math.cos(a) * 0.12, 0.64, Math.sin(a) * 0.12], [Math.cos(a) * 0.18, 0.01, Math.sin(a) * 0.18], 0.011, 8);
        colliders.push(HKP.colliderCapsule(`leg_${i}`, [Math.cos(a) * 0.12, 0.64, Math.sin(a) * 0.12], [Math.cos(a) * 0.18, 0.005, Math.sin(a) * 0.18], 0.013));
      }
      const ring = torus(legsG, steelMat, 0, 0.24, 0, 0.16, 0.010, 18);
      ring.rotation.x = Math.PI * 0.5;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * TAU, a1 = ((i + 1) / 8) * TAU;
        colliders.push(HKP.colliderCapsule(`ring_${i}`, [Math.cos(a0) * 0.16, 0.24, Math.sin(a0) * 0.16], [Math.cos(a1) * 0.16, 0.24, Math.sin(a1) * 0.16], 0.012));
      }

    } else if (variant === 'schoolChair') {
      // 与课桌成套木钢学生椅（学童椅子）：座底封闭钢管托架 + 后绕弯管靠背立柱（严格位于木靠背后方，0 穿木板！）+ 铆钉头
      const sh = 0.42;
      const underY = sh - 0.022;
      rounded(seatG, woodLight, 0, sh, 0, 0.38, 0.022, 0.36, 0.008);
      rounded(backG, woodLight, 0, 0.71, -0.174, 0.36, 0.155, 0.018, 0.008);
      // 座底封闭矩形托架 + 四腿 + H 型下横撑 + 橡胶脚套（全在木座板下方，0 穿座板！）
      for (const lx of [-0.16, 0.16]) {
        cylinder(legsG, steelMat, [lx, 0.016, 0.148], [lx, underY, 0.148], 0.012, 8);
        cylinder(legsG, steelMat, [lx, 0.016, -0.148], [lx, underY, -0.148], 0.012, 8);
        cylinder(legsG, steelMat, [lx, underY, -0.148], [lx, underY, 0.148], 0.011, 8);
        cylinder(legsG, steelMat, [lx, 0.12, -0.148], [lx, 0.12, 0.148], 0.009, 6);
        cylinder(legsG, rubberMat, [lx, 0, 0.148], [lx, 0.022, 0.148], 0.015, 8);
        cylinder(legsG, rubberMat, [lx, 0, -0.148], [lx, 0.022, -0.148], 0.015, 8);
      }
      cylinder(legsG, steelMat, [-0.16, underY, 0.148], [0.16, underY, 0.148], 0.011, 8);
      cylinder(legsG, steelMat, [-0.16, underY, -0.148], [0.16, underY, -0.148], 0.011, 8);
      cylinder(legsG, steelMat, [-0.16, 0.12, 0], [0.16, 0.12, 0], 0.009, 6);
      // 靠背双弯管立柱：从座底后横梁向后绕出木座板后缘（z=-0.194），贴合于木靠背后表面之后（0 穿模！）
      for (const bx of [-0.125, 0.125]) {
        curve(legsG, steelMat, [
          [bx, underY, -0.148],
          [bx, underY, -0.188],
          [bx, sh + 0.02, -0.194],
          [bx, 0.745, -0.194],
        ], 0.010, 14, 8);
        // 管顶黑色圆头堵盖
        cylinder(legsG, rubberMat, [bx, 0.742, -0.194], [bx, 0.756, -0.194], 0.011, 8);
        // 靠背正面 2 颗平头马车螺栓帽（真实固定细节）
        for (const ry of [0.675, 0.735]) {
          cylinder(backG, steelMat, [bx, ry, -0.167], [bx, ry, -0.162], 0.007, 8);
        }
        colliders.push(...HKP.colliderFromCurve([
          [bx, underY, -0.148], [bx, underY, -0.188], [bx, sh + 0.02, -0.194], [bx, 0.755, -0.194]
        ], 0.014, { id: `back_tube_${bx < 0 ? 'L' : 'R'}` }));
      }
      colliders.push(
        { id: 'seat', shape: 'obb', kind: 'climbable', center: [0, sh, 0], size: [0.38, 0.026, 0.36] },
        { id: 'backrest', shape: 'obb', kind: 'solid', center: [0, 0.71, -0.174], size: [0.36, 0.158, 0.022] },
        HKP.colliderCapsule('frame_F', [-0.16, underY, 0.148], [0.16, underY, 0.148], 0.012),
        HKP.colliderCapsule('frame_B', [-0.16, underY, -0.148], [0.16, underY, -0.148], 0.012),
        HKP.colliderCapsule('stretcher_mid', [-0.16, 0.12, 0], [0.16, 0.12, 0], 0.011)
      );
      for (const lx of [-0.16, 0.16]) {
        const s = lx < 0 ? 'L' : 'R';
        colliders.push(
          HKP.colliderCylinder(`leg_F_${s}`, [lx, 0, 0.148], [lx, underY, 0.148], 0.015),
          HKP.colliderCylinder(`leg_B_${s}`, [lx, 0, -0.148], [lx, underY, -0.148], 0.015),
          HKP.colliderCapsule(`under_${s}`, [lx, underY, -0.148], [lx, underY, 0.148], 0.012),
          HKP.colliderCapsule(`low_${s}`, [lx, 0.12, -0.148], [lx, 0.12, 0.148], 0.011)
        );
      }

          root.userData.hkTippable = true;
      root.userData.tipMass = 0.9;
    } else if (variant === 'pianoStool') {
      // 昭和红丝绒软包木琴凳（并入椅凳与卡座沙发 6 款：红木框架 + 丝绒微弧软垫 + 4 黄铜脚套 + 双侧升降旋钮）
      const benchWood = HKP.makeWeatheredMat(0x5c3020, { seed: 861, weathering, style: 'wood', noSnow: true });
      const benchTrim = HKP.makeWeatheredMat(0x3b1e14, { seed: 862, weathering, style: 'wood', noSnow: true });
      const velvetRed = HKP.makeWeatheredMat(0x9e2f2a, { seed: 863, weathering: weathering * 0.75, style: 'fabric', noSnow: true });
      const brassKnob = HKP.makeWeatheredMat(0xc8a44e, { seed: 864, weathering: weathering * 0.65, style: 'metal', noSnow: true });
      const darkKnob  = HKP.makeWeatheredMat(0x1e1d1c, { seed: 865, weathering: weathering * 0.65, style: 'plastic', noSnow: true });

      rounded(seatG, velvetRed, 0, 0.440, 0, 0.464, 0.074, 0.334, 0.026);
      rounded(seatG, benchTrim, 0, 0.402, 0, 0.456, 0.014, 0.326, 0.005);
      for (const bx of [-0.115, 0.115]) for (const bz of [-0.068, 0.068]) {
        cylinder(seatG, velvetRed, [bx, 0.474, bz], [bx, 0.480, bz], 0.011, 8);
      }
      box(seatG, benchTrim, 0, 0.376, 0, 0.434, 0.048, 0.304, true);
      for (const sgn of [-1, 1]) {
        cylinder(seatG, brassKnob, [sgn * 0.217, 0.376, 0], [sgn * 0.236, 0.376, 0], 0.010, 10);
        cylinder(seatG, darkKnob,  [sgn * 0.236, 0.376, 0], [sgn * 0.254, 0.376, 0], 0.024, 12);
        cylinder(seatG, brassKnob, [sgn * 0.254, 0.376, 0], [sgn * 0.258, 0.376, 0], 0.010, 8);
      }
      for (const lx of [-0.186, 0.186]) for (const lz of [-0.126, 0.126]) {
        box(legsG, benchWood, lx, 0.194, lz, 0.042, 0.344, 0.042, true);
        box(legsG, brassKnob, lx, 0.012, lz, 0.044, 0.024, 0.044, false);
        colliders.push({ id: `pstool_leg_${lx < 0 ? 'L' : 'R'}_${lz < 0 ? 'B' : 'F'}`, shape: 'obb', kind: 'solid', center: [lx, 0.185, lz], size: [0.046, 0.370, 0.046] });
      }
      box(legsG, benchTrim, 0, 0.115, -0.126, 0.356, 0.024, 0.024, true);
      box(legsG, benchTrim, 0, 0.115,  0.126, 0.356, 0.024, 0.024, true);
      box(legsG, benchTrim, -0.186, 0.115, 0, 0.024, 0.024, 0.236, true);
      box(legsG, benchTrim,  0.186, 0.115, 0, 0.024, 0.024, 0.236, true);
      colliders.push(
        { id: 'pstool_seat', shape: 'obb', kind: 'climbable', center: [0, 0.422, 0], size: [0.468, 0.116, 0.338] },
        { id: 'pstool_rails', shape: 'obb', kind: 'solid', center: [0, 0.115, 0], size: [0.40, 0.030, 0.28] }
      );

    } else if (variant === 'retroSofa') {
      // 昭和喫茶酒红皮革双人卡座沙发
      const W = 1.24, D = 0.66;
      rounded(seatG, sofaMat, 0, 0.36, 0.04, W - 0.12, 0.16, D - 0.14, 0.04);
      rounded(backG, sofaMat, 0, 0.62, -0.22, W - 0.12, 0.42, 0.16, 0.04);
      // 两侧木扶手与厚垫
      for (const ax of [-W * 0.46, W * 0.46]) {
        rounded(legsG, woodMat, ax, 0.34, 0, 0.075, 0.46, D - 0.08, 0.014);
        rounded(legsG, woodMat, ax, 0.56, 0, 0.088, 0.045, D - 0.04, 0.012);
        colliders.push({ id: `arm_${ax < 0 ? 'L' : 'R'}`, shape: 'obb', kind: 'solid', center: [ax, 0.35, 0], size: [0.090, 0.48, D - 0.04] });
      }
      box(legsG, woodMat, 0, 0.24, 0, W - 0.10, 0.10, D - 0.12, true);
      colliders.push(
        { id: 'seat_cushion', shape: 'obb', kind: 'climbable', center: [0, 0.36, 0.04], size: [W - 0.12, 0.16, D - 0.14] },
        { id: 'back_cushion', shape: 'obb', kind: 'solid', center: [0, 0.62, -0.22], size: [W - 0.12, 0.42, 0.16] },
        { id: 'sofa_base', shape: 'obb', kind: 'solid', center: [0, 0.24, 0], size: [W - 0.10, 0.10, D - 0.12] }
      );
      for (const lx of [-W * 0.44, W * 0.44]) {
        for (const lz of [-D * 0.36, D * 0.36]) {
          cylinder(legsG, woodMat, [lx, 0, lz], [lx, 0.20, lz], 0.024, 8);
          colliders.push(HKP.colliderCylinder(`leg_${lx < 0 ? 'L' : 'R'}_${lz < 0 ? 'B' : 'F'}`, [lx, 0, lz], [lx, 0.20, lz], 0.026));
        }
      }

    }

    root.userData.colliders = colliders;
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { seat: seatG, backrest: backG, legs: legsG }, 'interior_furnishings/seating', seed, weathering);
  }

  // ==================== 3. 柜架与储物（shelvingAndStorage · 5款 · L2 四级） ====================
  function buildShelvingAndStorage(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'bookshelf'; // bookshelf | libraryBookshelf | cabinet | steelRack | lockerUnit | displayShelf | shopCounter

    const root = HKP.createPropRoot(parent, opts, `prop_shelf_${variant}`);
    const frameG = group(root, 0, 0, 0, 'sh_frame');
    const shelvesG = group(root, 0, 0, 0, 'sh_shelves');
    const backG = group(root, 0, 0, 0, 'sh_backPanel');
    const doorsG = group(root, 0, 0, 0, 'sh_contentsOrDoors');
    const colliders = [];

    const woodDark = HKP.makeWeatheredMat(0x6e4c2e, { seed: 821, weathering, style: 'wood', noSnow: true });
    const woodLight = HKP.makeWeatheredMat(0xa87e4c, { seed: 822, weathering, style: 'wood', noSnow: true });
    const steelMat = HKP.makeWeatheredMat(0x7c848c, { seed: 823, weathering, style: 'metal', noSnow: true });
    const lockerMat = HKP.makeWeatheredMat(0x88928e, { seed: 824, weathering, style: 'paint', noSnow: true });
    const glassMat = HKP.makeWeatheredMat(0x84acb4, { seed: 825, weathering: weathering * 0.5, style: 'glass', transparent: true, opacity: 0.36, side: T.DoubleSide, noSnow: true });
    glassMat.depthWrite = false;
    const brassMat = HKP.makeWeatheredMat(0xc49c3e, { seed: 826, weathering, style: 'metal', noSnow: true });

    if (variant === 'bookshelf') {
      const W = 0.96, H = 1.62, D = 0.30;
      box(frameG, woodDark, -W * 0.48, H * 0.5, 0, 0.036, H, D, true);
      box(frameG, woodDark, W * 0.48, H * 0.5, 0, 0.036, H, D, true);
      rounded(frameG, woodDark, 0, H, 0, W + 0.04, 0.042, D + 0.03, 0.008);
      box(frameG, woodDark, 0, 0.04, 0, W, 0.08, D, true);
      box(backG, woodDark, 0, H * 0.5, -D * 0.46, W - 0.04, H - 0.04, 0.016, true);
      const bookCols = [0x9e3c32, 0x365c7a, 0x426c4c, 0xc29238, 0x6a4458, 0xd4cab2, 0x3c4452, 0xb86838];
      const rn = HKP.makeRng(seed * 43 + 17);
      // 物理真实摆书规则：严禁薄书孤零零竖在层板正中！
      // 所有竖书必须紧贴左壁/右壁成簇排列，簇尾自动斜靠（18~26°）；随做旧递减书量，重度废墟改为靠壁残簇 + 平叠/横倒书堆！
      const innerL = -W * 0.458, innerR = W * 0.458; // 紧贴左右侧板内壁
      const keyShelfRow = 2;
      const keySlotX = 0.22;
      // [v3.2 规范] 每区块最多仅 1 座指定书架开启特殊可拾取书本（展厅默认开启，大地图默认关闭，由区块传 hasKeyBook:true 指定）
      const hasKeyBook = opts.hasKeyBook != null ? !!opts.hasKeyBook : true;
      let keyBookG = null;
      let keySlotY = 0;

      const addFlatStack = (cx, shelfTop, count, rIdx, tag) => {
        let py = shelfTop;
        let maxW = 0.16, maxD = 0.18;
        for (let s = 0; s < count; s++) {
          const sw = 0.155 + rn() * 0.035;
          const sh = 0.022 + rn() * 0.011;
          const sd = 0.175 + rn() * 0.025;
          maxW = Math.max(maxW, sw); maxD = Math.max(maxD, sd);
          const sMat = HKP.makeWeatheredMat(bookCols[Math.floor(rn() * bookCols.length)], { seed: 830 + rIdx * 37 + tag * 11 + s, weathering: weathering * 0.7, style: 'fabric', noSnow: true });
          const sb = rounded(doorsG, sMat, cx + (rn() - 0.5) * 0.014, py + sh * 0.5, 0.008 + (rn() - 0.5) * 0.012, sw, sh, sd, 0.003);
          sb.rotation.y = (rn() - 0.5) * (0.08 + weathering * 0.26);
          py += sh + 0.0005;
        }
        const stackH = Math.max(0.024, py - shelfTop);
        colliders.push({ id: `books_flat_${rIdx}_${tag}`, shape: 'obb', kind: 'solid', center: [cx, shelfTop + stackH * 0.5, 0.008], size: [maxW + 0.024, stackH + 0.004, maxD + 0.024] });
      };

      const addWallCluster = (startX, dir, maxSpan, shelfTop, rIdx, tag) => {
        // dir = +1 从左壁向右排；dir = -1 从右壁向左排；末本自动向空位斜靠，保证 100% 符合物理重力！
        let cursor = startX;
        let placed = 0;
        const books = [];
        while (Math.abs(cursor - startX) < maxSpan - 0.045) {
          const bw = 0.025 + rn() * 0.022;
          const bh = 0.160 + rn() * 0.095;
          const bd = 0.165 + rn() * 0.030;
          if (Math.abs(cursor + dir * bw - startX) > maxSpan) break;
          books.push({ bw, bh, bd, col: bookCols[Math.floor(rn() * bookCols.length)] });
          cursor += dir * (bw + 0.002);
        }
        if (books.length < 2) return 0; // 不允许单本孤立直立
        let x = startX;
        let minX = startX, maxX = startX, maxH = 0, maxD = 0.17;
        for (let i = 0; i < books.length; i++) {
          const b = books[i];
          maxH = Math.max(maxH, b.bh); maxD = Math.max(maxD, b.bd);
          const bMat = HKP.makeWeatheredMat(b.col, { seed: 830 + rIdx * 41 + tag * 13 + i, weathering: weathering * 0.7, style: 'fabric', noSnow: true });
          const isEndLean = (i === books.length - 1) && maxSpan < 0.72;
          if (isEndLean) {
            const ang = 0.28 + rn() * 0.14; // 16~24° 靠向前一本
            const leanX = x + dir * (b.bw * 0.5 + Math.sin(ang) * b.bh * 0.42);
            const leanY = shelfTop + Math.cos(ang) * b.bh * 0.5 + Math.sin(ang) * b.bw * 0.45;
            const bk = rounded(doorsG, bMat, leanX, leanY, 0.01, b.bw - 0.002, b.bh, b.bd, 0.003);
            bk.rotation.z = dir * ang; // 底部外移，顶部靠回书簇！
            const reach = Math.abs(Math.sin(ang) * b.bh * 0.55) + b.bw * 0.6;
            minX = Math.min(minX, leanX - reach); maxX = Math.max(maxX, leanX + reach);
          } else {
            const bx = x + dir * (b.bw * 0.5);
            rounded(doorsG, bMat, bx, shelfTop + b.bh * 0.5, 0.008 + (rn() - 0.5) * 0.012, b.bw - 0.002, b.bh, b.bd, 0.003);
            minX = Math.min(minX, bx - b.bw * 0.5); maxX = Math.max(maxX, bx + b.bw * 0.5);
          }
          x += dir * (b.bw + 0.002);
          placed++;
        }
        colliders.push({
          id: `books_cluster_${rIdx}_${tag}`, shape: 'obb', kind: 'solid',
          center: [(minX + maxX) * 0.5, shelfTop + maxH * 0.5, 0.008],
          size: [Math.max(0.05, maxX - minX + 0.01), maxH, maxD + 0.02]
        });
        return placed;
      };

      colliders.push(
        { id: 'bs_side_L', shape: 'obb', kind: 'hollow_wall', center: [-W * 0.48, H * 0.5, 0], size: [0.040, H, D] },
        { id: 'bs_side_R', shape: 'obb', kind: 'hollow_wall', center: [ W * 0.48, H * 0.5, 0], size: [0.040, H, D] },
        { id: 'bs_top', shape: 'obb', kind: 'climbable', center: [0, H, 0], size: [W + 0.04, 0.044, D + 0.03] },
        { id: 'bs_base', shape: 'obb', kind: 'hollow_wall', center: [0, 0.04, 0], size: [W, 0.082, D] },
        { id: 'bs_back', shape: 'obb', kind: 'hollow_wall', center: [0, H * 0.5, -D * 0.46], size: [W - 0.04, H - 0.04, 0.020] }
      );
      for (let r = 0; r < 4; r++) {
        const sy = 0.34 + r * 0.32;
        const shelfTop = sy + 0.012;
        box(shelvesG, woodLight, 0, sy, 0, W - 0.06, 0.024, D - 0.03, true);
        colliders.push({ id: `bs_shelf_${r}`, shape: 'obb', kind: 'hollow_wall', center: [0, sy, 0], size: [W - 0.06, 0.026, D - 0.03] });
        if (r === keyShelfRow) keySlotY = shelfTop;

        const fillRatio = Math.max(0.18, 0.92 - weathering * 0.72);
        if (r === 1) {
          // 第 2 层（shelfTop=0.672）：仅左侧靠壁摆书，右侧 [-0.10..+0.42] 留作无穿模静物槽位！
          const lSpan = Math.min(0.28, Math.max(0.14, fillRatio * 0.30));
          if (weathering < 0.78) addWallCluster(innerL, 1, lSpan, shelfTop, r, 1);
          else addFlatStack(innerL + 0.11, shelfTop, 2, r, 1);
          continue;
        }
        if (r === keyShelfRow && hasKeyBook) {
          // 关键道具所在层：左侧靠壁书簇（随做旧缩减），右侧预留黄铜斜书托放置关键精装手记！
          const leftSpan = Math.min(0.46, Math.max(0.12, fillRatio * 0.52));
          if (weathering < 0.78) {
            addWallCluster(innerL, 1, leftSpan, shelfTop, r, 1);
          } else {
            addFlatStack(innerL + 0.12, shelfTop, 2, r, 1);
          }
          continue;
        }

        if (weathering < 0.36) {
          // 完好/轻旧：左右双簇靠壁 + 中间平叠书堆，充实自然
          const lSpan = 0.28 + rn() * 0.16;
          const rSpan = 0.22 + rn() * 0.14;
          addWallCluster(innerL, 1, lSpan, shelfTop, r, 1);
          addWallCluster(innerR, -1, rSpan, shelfTop, r, 2);
          if (lSpan + rSpan < 0.66) addFlatStack((innerL + lSpan + innerR - rSpan) * 0.5, shelfTop, 2 + Math.floor(rn() * 2), r, 3);
        } else if (weathering < 0.72) {
          // 中度做旧：单侧靠壁斜靠书簇 + 另一侧平叠 2~3 本
          const leftSide = (r % 2 === 0);
          const span = 0.20 + rn() * 0.14;
          if (leftSide) {
            addWallCluster(innerL, 1, span, shelfTop, r, 1);
            addFlatStack(innerR - 0.14, shelfTop, 2, r, 2);
          } else {
            addWallCluster(innerR, -1, span, shelfTop, r, 1);
            addFlatStack(innerL + 0.14, shelfTop, 2, r, 2);
          }
        } else {
          // 重度废墟：绝不孤立竖书！仅剩 1~2 处平躺/错位矮叠，偶有一层靠墙 2~3 本大幅斜倚
          if (r === 1) {
            addWallCluster(innerL, 1, 0.12, shelfTop, r, 1);
            addFlatStack(innerR - 0.16, shelfTop, 1 + Math.floor(rn() * 2), r, 2);
          } else if (r === 3) {
            addFlatStack(innerL + 0.15, shelfTop, 2, r, 1);
          } else {
            addFlatStack(0.04 + (rn() - 0.5) * 0.20, shelfTop, 1 + Math.floor(rn() * 2), r, 1);
          }
        }
      }

      // 关键道具拾取槽位（仅 hasKeyBook===true 时生成；主世界每区块最多 1 座书架启用，其余普通书架满摆普通藏书！）
      if (hasKeyBook) {
        const keyCoverMat = HKP.makeWeatheredMat(0x7c1e24, { seed: 888, weathering: weathering * 0.45, style: 'fabric', noSnow: true });
        const keyPageMat = HKP.makeWeatheredMat(0xeee5ce, { seed: 889, weathering: weathering * 0.35, style: 'paper', noSnow: true });
        // 固定在层板上的黄铜展示书托
        const standG = group(shelvesG, keySlotX, keySlotY, 0.025, 'bs_keyStand');
        box(standG, brassMat, 0, 0.004, 0, 0.15, 0.008, 0.13, false);
        box(standG, brassMat, 0, 0.014, 0.063, 0.15, 0.018, 0.008, false); // 前挡唇
        const backProp = box(standG, brassMat, 0, 0.055, -0.050, 0.12, 0.10, 0.008, false);
        backProp.rotation.x = -0.32;

        // A3 规范：彻底移除滑块悬空动画，精装红皮手记作为普通可 [E] 拿起与放回层板的静态物品！
        const kbH = 0.205, kbW = 0.145, kbT = 0.032;
        keyBookG = new T.Group();
        keyBookG.name = 'bs_keyItemSlot_book';
        rounded(keyBookG, keyCoverMat, 0, kbH * 0.5, 0, kbW, kbH, kbT, 0.004);
        box(keyBookG, keyPageMat, 0.004, kbH * 0.5, 0, kbW - 0.012, kbH - 0.014, kbT - 0.010, false);
        box(keyBookG, brassMat, 0, kbH * 0.72, kbT * 0.5 + 0.001, kbW * 0.62, 0.010, 0.003, false);
        box(keyBookG, brassMat, 0, kbH * 0.60, kbT * 0.5 + 0.001, kbW * 0.44, 0.006, 0.003, false);
        box(keyBookG, brassMat, 0.025, 0.008, kbT * 0.5 + 0.004, 0.012, 0.004, 0.012, false);

        root.userData.interactables = [];
        root.userData.keyBookSpec = {
          id: 'keyBook',
          label: opts.keyBookLabel || '精装红皮手记',
          story: opts.keyBookStory || '泛黄扉页夹着一张光坂町旧地图碎片，纸角写着昭和五十六年的日期。',
          mesh: keyBookG,
          x: keySlotX,
          surfaceTopY: keySlotY + 0.008,
          z: 0.018,
          clearH: 0.280,
          halfX: 0.09,
          halfZ: 0.05,
        };
        // Main-world static pickup slot compatibility (ZERO slider animation!)
        root.userData.keyBookSlot = {
          id: 'keyBook',
          label: opts.keyBookLabel || '精装红皮手记',
          story: opts.keyBookStory || '泛黄扉页夹着一张光坂町旧地图碎片，纸角写着昭和五十六年的日期。',
          standNode: standG,
          bookNode: keyBookG,
          bookParent: doorsG,
          restPos: [keySlotX, keySlotY + 0.008, 0.018],
          restEuler: [Math.PI * 0.5, 0],
          restHy: 0.022,
          pickupRef: null,
          inStand: true,
        };
        colliders.push(
          { id: 'key_stand', shape: 'obb', kind: 'solid', center: [keySlotX, keySlotY + 0.004, 0.025], size: [0.155, 0.008, 0.135] }
        );
      }
      root.userData.placementSlots = [
        { id: 'bs_s1_slot0', label: '书架二层中位', category: 'shelf_cabinet', x: 0.02, surfaceTopY: 0.672, z: 0.01, yaw: 0.08,  clearH: 0.296, halfX: 0.10, halfZ: 0.11, initialItemKey: 'bottlesAndCans:coffeeCan', seed: 601 },
        { id: 'bs_s1_slot1', label: '书架二层右位', category: 'shelf_cabinet', x: 0.24, surfaceTopY: 0.672, z: 0.01, yaw: -0.06, clearH: 0.296, halfX: 0.10, halfZ: 0.11, initialItemKey: 'bottlesAndCans:milkBottle', seed: 602 },
        { id: 'bs_top_L',    label: '书架柜顶左位', category: 'cabinet_top',   x: -0.20, surfaceTopY: H + 0.021, z: 0.0, yaw: 0.04, clearH: 0.65, halfX: 0.25, halfZ: 0.16, initialItemKey: 'cleaningAndPaper:cardboardPile', seed: 603 },
        { id: 'bs_top_R',    label: '书架柜顶右位', category: 'cabinet_top',   x:  0.26, surfaceTopY: H + 0.021, z: 0.0, yaw: -0.04, clearH: 0.65, halfX: 0.20, halfZ: 0.16, initialItemKey: null, seed: 604 },
      ];

    } else if (variant === 'libraryBookshelf') {
      const rn = HKP.makeRng(seed * 43 + 17);
      // 昭和古书堂滑轨梯子高书架（A1 独立新变体：5 层高柜 + 顶部黄铜滑轨 + 严丝合缝落地斜木梯 + 无穿模预留静物槽位）
      const W = 1.24, H = 2.24, D = 0.38;
      box(frameG, woodDark, -W * 0.5 + 0.02, H * 0.5, 0, 0.04, H, D, true);
      box(frameG, woodDark,  W * 0.5 - 0.02, H * 0.5, 0, 0.04, H, D, true);
      box(frameG, woodDark, 0, H - 0.024, 0, W + 0.06, 0.048, D + 0.04, true); // 顶檐冠线
      box(frameG, woodDark, 0, 0.05, 0, W, 0.10, D, true); // 踢脚底座
      box(backG, woodDark, 0, H * 0.5, -D * 0.5 + 0.01, W - 0.04, H - 0.04, 0.02, true);
      colliders.push(
        { id: 'lbs_side_L', shape: 'obb', kind: 'hollow_wall', center: [-W * 0.5 + 0.02, H * 0.5, 0], size: [0.044, H, D] },
        { id: 'lbs_side_R', shape: 'obb', kind: 'hollow_wall', center: [ W * 0.5 - 0.02, H * 0.5, 0], size: [0.044, H, D] },
        { id: 'lbs_top', shape: 'obb', kind: 'climbable', center: [0, H - 0.024, 0], size: [W + 0.06, 0.050, D + 0.04] },
        { id: 'lbs_base', shape: 'obb', kind: 'hollow_wall', center: [0, 0.05, 0], size: [W, 0.102, D] },
        { id: 'lbs_back', shape: 'obb', kind: 'hollow_wall', center: [0, H * 0.5, -D * 0.5 + 0.01], size: [W - 0.04, H - 0.04, 0.024] }
      );
      const bookCols = [0x6e2a26, 0x2a4a5e, 0x425a36, 0x8a6a38, 0x4e3852, 0x88422a, 0x3a424a, 0x765432];
      const bookMats = bookCols.map((c, idx) => HKP.makeWeatheredMat(c, { seed: 910 + idx, weathering: weathering * 0.85, style: 'paper', noSnow: true }));
      const shelfYs = [0.34, 0.72, 1.10, 1.48, 1.86];
      const innerL = -W * 0.5 + 0.048, innerR = W * 0.5 - 0.048;
      for (let r = 0; r < shelfYs.length; r++) {
        const sy = shelfYs[r];
        const shelfTop = sy + 0.012;
        box(shelvesG, woodLight, 0, sy, 0, W - 0.08, 0.024, D - 0.04, true);
        colliders.push({ id: `lbs_shelf_${r}`, shape: 'obb', kind: 'hollow_wall', center: [0, sy, 0], size: [W - 0.08, 0.026, D - 0.04] });
        // 在第 1 层 (sy=0.72) 与第 2 层 (sy=1.10) 中右区域预留干净静物槽位，其余各层错落排书
        const maxBookX = (r === 1 || r === 2) ? -0.14 : (innerR - 0.04);
        let bx = innerL + 0.02;
        let bi = 0;
        while (bx < maxBookX - 0.03) {
          const bw = 0.024 + rn() * 0.022;
          const bh = 0.19 + rn() * 0.08;
          const bd = 0.15 + rn() * 0.04;
          if (bx + bw > maxBookX) break;
          box(shelvesG, bookMats[(r * 5 + bi) % bookMats.length], bx + bw * 0.5, shelfTop + bh * 0.5, -0.02, bw - 0.002, bh, bd, false);
          bx += bw + 0.003;
          bi++;
        }
      }
      // 顶部黄铜滑轨（沿书架前缘横贯）
      const railY = 2.06, railZ = D * 0.5 + 0.036;
      cylinder(frameG, brassMat, [-W * 0.49, railY, railZ], [W * 0.49, railY, railZ], 0.011, 10);
      for (const rx of [-W * 0.46, 0, W * 0.46]) {
        box(frameG, brassMat, rx, railY, D * 0.5 + 0.018, 0.018, 0.024, 0.038, false);
      }
      // 斜靠木梯（精确三角接地：底端 y=0.000 严丝合缝着地，顶端挂钩稳扣 railY=2.06 滑轨！）
      const ladderX = -0.34; // 偏左侧靠挂，不遮挡右侧可拾取静物槽位
      const ladTilt = 0.22;  // 梯身前倾角（rad）
      const footZ = railZ + railY * Math.tan(ladTilt);
      const ladLen = railY / Math.cos(ladTilt);
      const ladW = 0.36;
      const ladG = group(doorsG, ladderX, 0, footZ, 'lbs_ladder');
      for (const lx of [-ladW * 0.5, ladW * 0.5]) {
        // 实木侧梁（自地面 [lx, 0, 0] 延伸至顶轨 [lx, railY, railZ - footZ]）
        const sTopY = railY, sTopZ = railZ - footZ;
        const railMesh = box(ladG, woodDark, lx, sTopY * 0.5 + 0.014, sTopZ * 0.5, 0.034, ladLen - 0.024, 0.052, true);
        railMesh.rotation.x = -ladTilt;
        // 底部防滑橡胶/黄铜接地脚垫（底面严格 y=0）
        box(ladG, brassMat, lx, 0.008, 0, 0.042, 0.016, 0.068, false);
        // 顶部黄铜挂钩扣环（紧套 railY 滑轨）
        box(ladG, brassMat, lx, sTopY + 0.012, sTopZ - 0.008, 0.028, 0.038, 0.044, false);
      }
      // 7 级水平防滑木踏板（随斜线均匀排布，水平面朝上不穿侧梁）
      for (let t = 1; t <= 7; t++) {
        const frac = t / 8;
        const ry = railY * frac;
        const rz = (railZ - footZ) * frac;
        box(ladG, woodLight, 0, ry, rz, ladW - 0.01, 0.024, 0.062, true);
      }
      // 梯子沿顶部黄铜滑轨左右滑动交互 + 碰撞体与梯子节点实时绑定（滑到哪撞到哪、爬到哪！）
      const ladMinX = -0.36, ladMaxX = 0.36;
      const itLadder = {
        id: 'ladderSlide',
        label: '沿滑轨移动木梯',
        type: 'slide',
        axis: 'x',
        range: [0, 1],
        node: ladG,
        requireDirectHit: true,
        value: (ladderX - ladMinX) / (ladMaxX - ladMinX),
        setValue(v) {
          const cl = Math.max(0, Math.min(1, v));
          this.value = cl;
          ladG.position.x = ladMinX + cl * (ladMaxX - ladMinX);
        },
        nudgeX(dx) {
          const nextX = Math.max(ladMinX, Math.min(ladMaxX, ladG.position.x + dx));
          this.setValue((nextX - ladMinX) / (ladMaxX - ladMinX));
        },
      };
      root.userData.interactables = [itLadder];
      root.userData.setOpen = (t = 0) => itLadder.setValue(t);
      if (opts.openAmount != null) itLadder.setValue(opts.openAmount);
      root.userData.climbableLadder = {
        id: 'lbs_ladder',
        label: '攀爬书架木梯',
        node: ladG,
        footZ,
        railZ,
        railY,
        ladW,
        topY: H,
        slideInteractable: itLadder,
      };
      colliders.push(
        { id: 'lbs_rail', shape: 'obb', kind: 'solid', center: [0, railY, railZ], size: [W, 0.032, 0.044] },
        { id: 'lbs_ladder_L', shape: 'obb', kind: 'climbable', node: ladG, center: [-ladW * 0.5, railY * 0.5, (railZ - footZ) * 0.5], size: [0.044, railY, footZ - railZ + 0.06] },
        { id: 'lbs_ladder_R', shape: 'obb', kind: 'climbable', node: ladG, center: [ ladW * 0.5, railY * 0.5, (railZ - footZ) * 0.5], size: [0.044, railY, footZ - railZ + 0.06] }
      );
      root.userData.placementSlots = [
        { id: 'lbs_s1_slot0', label: '梯架二层中右位', category: 'shelf_cabinet', x: 0.08, surfaceTopY: 0.732, z: 0.02, yaw: 0.08,  clearH: 0.356, halfX: 0.14, halfZ: 0.14, initialItemKey: 'bottlesAndCans:milkBottle', seed: 951 },
        { id: 'lbs_s1_slot1', label: '梯架二层右位',   category: 'shelf_cabinet', x: 0.36, surfaceTopY: 0.732, z: 0.02, yaw: -0.06, clearH: 0.356, halfX: 0.14, halfZ: 0.14, initialItemKey: 'bottlesAndCans:coffeeCan',  seed: 952 },
        { id: 'lbs_s2_slot0', label: '梯架三层中右位', category: 'shelf_cabinet', x: 0.14, surfaceTopY: 1.112, z: 0.02, yaw: 0.04,  clearH: 0.356, halfX: 0.16, halfZ: 0.14, initialItemKey: 'cafeDessertSet:thermos',    seed: 953 },
        // 柜顶预设放置位（含纸箱捆 + 右侧预留空位，可爬梯取放！）
        { id: 'lbs_top_L',    label: '书架柜顶左位',   category: 'cabinet_top',   x: -0.24, surfaceTopY: H, z: 0.0, yaw: 0.05, clearH: 0.65, halfX: 0.28, halfZ: 0.19, initialItemKey: 'cleaningAndPaper:cardboardPile', seed: 961 },
        { id: 'lbs_top_R',    label: '书架柜顶右位',   category: 'cabinet_top',   x:  0.34, surfaceTopY: H, z: 0.0, yaw: -0.04, clearH: 0.65, halfX: 0.24, halfZ: 0.19, initialItemKey: null, seed: 962 },
      ];

    } else if (variant === 'cabinet') {
      const W = 1.18, H = 0.86, D = 0.42;
      rounded(frameG, woodDark, 0, H, 0, W + 0.04, 0.036, D + 0.04, 0.008);
      box(frameG, woodDark, -W * 0.48, H * 0.5, 0, 0.036, H, D, true);
      box(frameG, woodDark, W * 0.48, H * 0.5, 0, 0.036, H, D, true);
      box(frameG, woodDark, 0, 0.04, 0, W, 0.08, D, true);
      box(backG, woodDark, 0, H * 0.5, -D * 0.46, W - 0.04, H - 0.04, 0.016, true);
      box(shelvesG, woodLight, 0, H * 0.5, 0, W - 0.08, 0.022, D - 0.08, true);
      colliders.push(
        { id: 'cab_top', shape: 'obb', kind: 'climbable', center: [0, H, 0], size: [W + 0.04, 0.038, D + 0.04] },
        { id: 'cab_side_L', shape: 'obb', kind: 'hollow_wall', center: [-W * 0.48, H * 0.5, 0], size: [0.040, H, D] },
        { id: 'cab_side_R', shape: 'obb', kind: 'hollow_wall', center: [ W * 0.48, H * 0.5, 0], size: [0.040, H, D] },
        { id: 'cab_base', shape: 'obb', kind: 'hollow_wall', center: [0, 0.04, 0], size: [W, 0.082, D] },
        { id: 'cab_back', shape: 'obb', kind: 'hollow_wall', center: [0, H * 0.5, -D * 0.46], size: [W - 0.04, H - 0.04, 0.020] },
        { id: 'cab_mid_shelf', shape: 'obb', kind: 'hollow_wall', center: [0, H * 0.5, 0], size: [W - 0.08, 0.024, D - 0.08] }
      );
      // 日式引き戸双轨推拉木框玻璃门：上下双道凹槽滑轨 + 左门内轨右滑 / 右门外轨左滑（绝不居中互撞！）
      const trackZ = D * 0.43;
      const innerW = W - 0.072;
      // 上下双轨滑槽档条
      box(frameG, woodDark, 0, H - 0.026, trackZ, innerW, 0.018, 0.056, false);
      box(frameG, woodDark, 0, 0.086,     trackZ, innerW, 0.018, 0.056, false);
      const doorW = innerW * 0.515;
      const doorH = H - 0.130;
      const doorMidY = (H - 0.026 + 0.086) * 0.5;
      const closedOffX = innerW * 0.242;
      const maxSlideX = innerW * 0.484; // 滑至完全与另一扇门重合，彻底敞开半边柜腔！

      const makeHikidoDoor = (id, label, side, zOff) => {
        const baseX = side * closedOffX;
        const dg = group(doorsG, baseX, doorMidY, trackZ + zOff, `cab_${id}`);
        const stW = 0.036;
        box(dg, woodLight, 0,  doorH * 0.5 - stW * 0.5, 0, doorW, stW, 0.018, false);
        box(dg, woodLight, 0, -doorH * 0.5 + stW * 0.5, 0, doorW, stW, 0.018, false);
        box(dg, woodLight, -doorW * 0.5 + stW * 0.5, 0, 0, stW, doorH - stW * 2, 0.018, false);
        box(dg, woodLight,  doorW * 0.5 - stW * 0.5, 0, 0, stW, doorH - stW * 2, 0.018, false);
        box(dg, glassMat, 0, 0, 0, doorW - stW * 2, doorH - stW * 2, 0.006, false);
        // 外侧立挺凹槽黄铜扣手（符合真实推拉门握持位置）
        rounded(dg, brassMat, side * (doorW * 0.5 - stW * 0.5), 0, 0.012, 0.016, 0.085, 0.010, 0.003);
        colliders.push({ id: `cab_${id}`, shape: 'obb', kind: 'door', node: dg, linkedInteractable: id, center: [0, 0, 0], size: [doorW, doorH, 0.024] });
        const dir = -side; // 左门(side=-1)向 +X 右滑；右门(side=+1)向 -X 左滑
        return {
          id, label, type: 'slide', axis: 'x', range: [0, dir * maxSlideX], node: dg, value: 0,
          setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; dg.position.x = baseX + dir * cl * maxSlideX; }
        };
      };
      const itCabL = makeHikidoDoor('doorLeft',  '左推拉门（内轨）', -1, -0.012);
      const itCabR = makeHikidoDoor('doorRight', '右推拉门（外轨）',  1,  0.012);
      root.userData.interactables = [itCabL, itCabR];
      root.userData.setOpen = (t = 0) => { itCabL.setValue(t); };
      if (opts.openAmount) root.userData.setOpen(opts.openAmount);
      const cabMidTopY = H * 0.5 + 0.011;
      const cabMidClearH = (H - 0.018) - cabMidTopY - 0.006;
      const cabLowTopY = 0.080;
      const cabLowClearH = (H * 0.5 - 0.011) - cabLowTopY - 0.006;
      root.userData.placementSlots = [
        { id: 'cab_mid_L', label: '边柜上层左格', category: 'shelf_cabinet', x: -0.28, surfaceTopY: cabMidTopY, z: -0.02, yaw: 0.08,  clearH: cabMidClearH, halfX: 0.22, halfZ: 0.13, requireOpenFn: () => itCabL.value > 0.35, initialItemKey: 'bottlesAndCans:sakeBottle', seed: 606 },
        { id: 'cab_mid_R', label: '边柜上层右格', category: 'shelf_cabinet', x:  0.28, surfaceTopY: cabMidTopY, z: -0.02, yaw: -0.06, clearH: cabMidClearH, halfX: 0.22, halfZ: 0.13, requireOpenFn: () => itCabR.value > 0.35, initialItemKey: 'bottlesAndCans:coffeeCan',  seed: 607 },
        { id: 'cab_low_L', label: '边柜下层左格', category: 'shelf_cabinet', x: -0.28, surfaceTopY: cabLowTopY, z: -0.02, yaw: 0.05,  clearH: cabLowClearH, halfX: 0.22, halfZ: 0.13, requireOpenFn: () => itCabL.value > 0.35, initialItemKey: null, seed: 616 },
        { id: 'cab_low_R', label: '边柜下层右格', category: 'shelf_cabinet', x:  0.28, surfaceTopY: cabLowTopY, z: -0.02, yaw: -0.05, clearH: cabLowClearH, halfX: 0.22, halfZ: 0.13, requireOpenFn: () => itCabR.value > 0.35, initialItemKey: null, seed: 617 },
        { id: 'cab_top_L', label: '矮柜顶面左位', category: 'cabinet_top',   x: -0.28, surfaceTopY: H + 0.018, z: 0.0, yaw: 0.05, clearH: 0.65, halfX: 0.26, halfZ: 0.18, initialItemKey: 'cleaningAndPaper:cardboardPile', seed: 618 },
        { id: 'cab_top_R', label: '矮柜顶面右位', category: 'cabinet_top',   x:  0.30, surfaceTopY: H + 0.018, z: 0.0, yaw: -0.04, clearH: 0.65, halfX: 0.24, halfZ: 0.18, initialItemKey: null, seed: 619 },
      ];

    } else if (variant === 'steelRack') {
      // 冲孔镀锌角钢 4 层货架
      const W = 1.12, H = 1.76, D = 0.44;
      for (const lx of [-W * 0.48, W * 0.48]) {
        for (const lz of [-D * 0.48, D * 0.48]) {
          box(frameG, steelMat, lx, H * 0.5, lz, 0.032, H, 0.032, true);
          colliders.push({ id: `post_${lx < 0 ? 'L' : 'R'}_${lz < 0 ? 'B' : 'F'}`, shape: 'obb', kind: 'solid', center: [lx, H * 0.5, lz], size: [0.036, H, 0.036] });
        }
      }
      for (const sy of [0.12, 0.64, 1.16, 1.68]) {
        rounded(shelvesG, steelMat, 0, sy, 0, W, 0.032, D, 0.004);
        colliders.push({ id: `shelf_${Math.round(sy * 100)}`, shape: 'obb', kind: 'climbable', center: [0, sy, 0], size: [W, 0.034, D] });
      }
      // 背面交叉加固拉杆（严格外置于层板后缘 z = -D*0.5 - 0.010 之外，带四角固定耳片，0 穿切层板！）
      const braceZ = -D * 0.5 - 0.010;
      cylinder(backG, steelMat, [-W * 0.48, 0.14, braceZ], [W * 0.48, 1.66, braceZ], 0.007, 6);
      cylinder(backG, steelMat, [W * 0.48, 0.14, braceZ], [-W * 0.48, 1.66, braceZ], 0.007, 6);
      colliders.push(
        HKP.colliderCapsule('xbrace_A', [-W * 0.48, 0.14, braceZ], [W * 0.48, 1.66, braceZ], 0.011),
        HKP.colliderCapsule('xbrace_B', [W * 0.48, 0.14, braceZ], [-W * 0.48, 1.66, braceZ], 0.011)
      );
      for (const bx of [-W * 0.48, W * 0.48]) {
        for (const by of [0.14, 1.66]) {
          box(backG, steelMat, bx, by, braceZ + 0.008, 0.036, 0.036, 0.018, false);
        }
      }
      root.userData.placementSlots = [
        { id: 'sr_s1_L', label: '货架二层左位', category: 'shelf_cabinet', x: -0.30, surfaceTopY: 0.656, z: 0.02, yaw: 0.08,  clearH: 0.488, halfX: 0.15, halfZ: 0.17, initialItemKey: 'bottlesAndCans:ramuneBottle', seed: 603 },
        { id: 'sr_s1_C', label: '货架二层中位', category: 'shelf_cabinet', x:  0.00, surfaceTopY: 0.656, z: 0.02, yaw: 0.00,  clearH: 0.488, halfX: 0.15, halfZ: 0.17, initialItemKey: 'bottlesAndCans:coffeeCan',    seed: 604 },
        { id: 'sr_s1_R', label: '货架二层右位', category: 'shelf_cabinet', x:  0.30, surfaceTopY: 0.656, z: 0.02, yaw: -0.06, clearH: 0.488, halfX: 0.15, halfZ: 0.17, initialItemKey: 'bottlesAndCans:sakeBottle',   seed: 605 },
        { id: 'sr_s2_C', label: '货架三层中位', category: 'shelf_cabinet', x:  0.00, surfaceTopY: 1.176, z: 0.02, yaw: 0.04,  clearH: 0.488, halfX: 0.20, halfZ: 0.17, initialItemKey: null, seed: 615 },
      ];

    } else if (variant === 'lockerUnit') {
      // 教室/更衣室三门铁皮储物柜（真中空三格独立内腔 + 顶部帽板 + 挂衣横杆 + 3 扇可交互铰链铁门！）
      const W = 0.96, H = 1.78, D = 0.44, wt = 0.018;
      // 外壳 5 面（底+顶+背+左+右）+ 2 块中间立隔板 = 真实 3 格独立中空储物腔！
      box(frameG, lockerMat, 0, 0.035, 0, W, 0.07, D, true);
      box(frameG, lockerMat, 0, H - wt * 0.5, 0, W, wt, D, true);
      box(backG, lockerMat, 0, H * 0.5, -D * 0.5 + wt * 0.5, W, H, wt, true);
      box(frameG, lockerMat, -W * 0.5 + wt * 0.5, H * 0.5, 0, wt, H, D, true);
      box(frameG, lockerMat,  W * 0.5 - wt * 0.5, H * 0.5, 0, wt, H, D, true);
      for (const px of [-0.156, 0.156]) {
        box(frameG, lockerMat, px, H * 0.5, 0, 0.014, H - 0.08, D - wt, true);
        colliders.push({ id: `locker_div_${px < 0 ? 'L' : 'R'}`, shape: 'obb', kind: 'hollow_wall', center: [px, H * 0.5, 0], size: [0.018, H - 0.08, D - wt] });
      }
      colliders.push(
        { id: 'locker_base', shape: 'obb', kind: 'hollow_wall', center: [0, 0.035, 0], size: [W, 0.072, D] },
        { id: 'locker_top', shape: 'obb', kind: 'climbable', center: [0, H - wt * 0.5, 0], size: [W, wt + 0.004, D] },
        { id: 'locker_back', shape: 'obb', kind: 'hollow_wall', center: [0, H * 0.5, -D * 0.5 + wt * 0.5], size: [W, H, wt + 0.004] },
        { id: 'locker_side_L', shape: 'obb', kind: 'hollow_wall', center: [-W * 0.5 + wt * 0.5, H * 0.5, 0], size: [wt + 0.004, H, D] },
        { id: 'locker_side_R', shape: 'obb', kind: 'hollow_wall', center: [ W * 0.5 - wt * 0.5, H * 0.5, 0], size: [wt + 0.004, H, D] }
      );
      // 每格内部帽架隔板 + 镀铬挂衣横杆 + 独立可开合铰链铁门
      const lockerDoorItems = [];
      const doorNames = ['左柜门 (1号)', '中柜门 (2号)', '右柜门 (3号)'];
      for (let i = 0; i < 3; i++) {
        const dx = (i - 1) * 0.312;
        box(shelvesG, steelMat, dx, H - 0.34, 0, 0.29, 0.014, D - 0.05, false);
        cylinder(shelvesG, steelMat, [dx - 0.135, H - 0.40, 0], [dx + 0.135, H - 0.40, 0], 0.008, 8);
        const dPiv = group(doorsG, dx - 0.145, H * 0.5 + 0.025, D * 0.5, `locker_door_${i + 1}`);
        rounded(dPiv, lockerMat, 0.145, 0, 0.010, 0.292, H - 0.09, 0.018, 0.004);
        for (let v = 0; v < 4; v++) box(dPiv, steelMat, 0.145, 0.60 + v * 0.036, 0.021, 0.16, 0.010, 0.005, false);
        rounded(dPiv, steelMat, 0.25, 0.04, 0.025, 0.020, 0.10, 0.016, 0.004);
        colliders.push(
          { id: `locker_hat_${i + 1}`, shape: 'obb', kind: 'hollow_wall', center: [dx, H - 0.34, 0], size: [0.292, 0.018, D - 0.05] },
          HKP.colliderCapsule(`locker_rod_${i + 1}`, [dx - 0.135, H - 0.40, 0], [dx + 0.135, H - 0.40, 0], 0.010),
          { id: `locker_door_${i + 1}`, shape: 'obb', kind: 'door', node: dPiv, linkedInteractable: `door${i + 1}`, center: [0.145, 0, 0.012], size: [0.296, H - 0.088, 0.028] }
        );
        lockerDoorItems.push({
          id: `door${i + 1}`, label: doorNames[i], type: 'hinge', axis: 'y', range: [0, -1.65], node: dPiv, value: 0,
          setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; dPiv.rotation.y = -cl * 1.65; }
        });
      }
      root.userData.interactables = lockerDoorItems;
      root.userData.setOpen = (t = 0) => { lockerDoorItems.forEach(item => item.setValue(t)); };
      if (opts.openAmount) root.userData.setOpen(opts.openAmount);
      const lkHatTopY = H - 0.34 + 0.007;
      const lkHatClearH = (H - wt) - lkHatTopY - 0.006;
      const lkFloorTopY = 0.070;
      const lkFloorClearH = (H - 0.40 - 0.012) - lkFloorTopY;
      root.userData.placementSlots = [
        { id: 'lk_hat_1', label: '1号柜帽架层', category: 'shelf_cabinet', x: -0.312, surfaceTopY: lkHatTopY,   z: 0.0, yaw: 0.06,  clearH: lkHatClearH,   halfX: 0.11, halfZ: 0.15, requireOpenFn: () => lockerDoorItems[0].value > 0.35, initialItemKey: 'bottlesAndCans:coffeeCan',    seed: 608 },
        { id: 'lk_hat_2', label: '2号柜帽架层', category: 'shelf_cabinet', x:  0.000, surfaceTopY: lkHatTopY,   z: 0.0, yaw: -0.04, clearH: lkHatClearH,   halfX: 0.11, halfZ: 0.15, requireOpenFn: () => lockerDoorItems[1].value > 0.35, initialItemKey: 'bottlesAndCans:ramuneBottle', seed: 609 },
        { id: 'lk_bot_3', label: '3号柜底板位', category: 'shelf_cabinet', x:  0.312, surfaceTopY: lkFloorTopY, z: 0.0, yaw: 0.05,  clearH: lkFloorClearH, halfX: 0.11, halfZ: 0.15, requireOpenFn: () => lockerDoorItems[2].value > 0.35, initialItemKey: 'bottlesAndCans:sakeBottle',   seed: 610 },
        { id: 'lk_top_C', label: '储物柜顶面位', category: 'cabinet_top',   x:  0.000, surfaceTopY: H, z: 0.0, yaw: 0.04, clearH: 0.65, halfX: 0.36, halfZ: 0.19, initialItemKey: 'cleaningAndPaper:cardboardPile', seed: 611 },
      ];

    } else if (variant === 'shopCounter') {
      const rubberMat = HKP.makeWeatheredMat(0x222428, { seed: 809, weathering, style: 'plastic', noSnow: true });
      // shopCounter（昭和杂货・喫茶店木质玻璃展示柜台 · 全面精修版：嵌框护墙板 + 360°真三维双面玻璃展柜 + 背面推拉门抽屉 + 柜内昭和杂货陈列）
      const W = 1.64, D = 0.58, H = 0.96, baseH = 0.58, caseH = H - baseH - 0.024;
      const woodTrim = HKP.makeWeatheredMat(0x52341e, { seed: 807, weathering, style: 'wood', noSnow: true });
      const woodPanel = HKP.makeWeatheredMat(0x8e6036, { seed: 808, weathering, style: 'wood', noSnow: true });
      const brassMat = HKP.makeWeatheredMat(0xc8a042, { seed: 809, weathering: weathering * 0.6, style: 'metal', noSnow: true });
      const jarRedMat = HKP.makeWeatheredMat(0xb8382c, { seed: 810, weathering: weathering * 0.5, style: 'paint', noSnow: true });
      const candyMatA = HKP.makeWeatheredMat(0xe8b848, { seed: 811, weathering: 0.1, style: 'plastic', noSnow: true });
      const candyMatB = HKP.makeWeatheredMat(0x62a868, { seed: 812, weathering: 0.1, style: 'plastic', noSnow: true });
      const creamPaper = HKP.makeWeatheredMat(0xebe2cc, { seed: 813, weathering: weathering * 0.5, style: 'paper', noSnow: true });

      // 1) 底部内缩踢脚底座（防潮收边）
      box(frameG, woodTrim, 0, 0.035, 0, W - 0.05, 0.07, D - 0.05, true);
      // 下半部实木柜体（留出背面店员储物凹槽：前板+两侧板+底板+顶板，非傻大实心块！）
      const wallT = 0.032;
      box(frameG, woodDark, 0, 0.085, 0, W, 0.032, D, true);                 // 柜底板
      box(frameG, woodDark, 0, baseH - 0.016, 0, W + 0.02, 0.034, D + 0.02, true); // 腰线收口台面
      box(frameG, woodDark, -W * 0.5 + wallT * 0.5, (0.07 + baseH) * 0.5, 0, wallT, baseH - 0.07, D, true);
      box(frameG, woodDark,  W * 0.5 - wallT * 0.5, (0.07 + baseH) * 0.5, 0, wallT, baseH - 0.07, D, true);
      box(frameG, woodDark, 0, (0.07 + baseH) * 0.5, D * 0.5 - wallT * 0.5, W - wallT * 2, baseH - 0.07, wallT, true); // 前主墙
      box(frameG, woodPanel, 0, (0.07 + baseH) * 0.5, 0.02, W - wallT * 2, baseH - 0.09, 0.02, true); // 内部隔断背板
      // 正面 3 格日式嵌框护墙板（立挺 + 上下横框 + 浅胡桃木内嵌心板 + 立体线脚）
      const panelW = (W - 0.16) / 3;
      for (let i = 0; i < 3; i++) {
        const px = -W * 0.5 + 0.08 + panelW * (i + 0.5);
        box(frameG, woodPanel, px, 0.325, D * 0.5 + 0.003, panelW - 0.05, 0.35, 0.010, true);
        // 嵌框四边凸起压条
        box(frameG, woodTrim, px, 0.505, D * 0.5 + 0.008, panelW - 0.025, 0.022, 0.014, false);
        box(frameG, woodTrim, px, 0.145, D * 0.5 + 0.008, panelW - 0.025, 0.022, 0.014, false);
        box(frameG, woodTrim, px - (panelW - 0.045) * 0.5, 0.325, D * 0.5 + 0.008, 0.022, 0.38, 0.014, false);
        box(frameG, woodTrim, px + (panelW - 0.045) * 0.5, 0.325, D * 0.5 + 0.008, 0.022, 0.38, 0.014, false);
      }
      // 左右两侧护墙嵌框
      for (const sgn of [-1, 1]) {
        const sx = sgn * (W * 0.5 + 0.005);
        box(frameG, woodPanel, sx, 0.325, 0, 0.008, 0.35, D - 0.12, true);
        box(frameG, woodTrim, sx + sgn * 0.004, 0.505, 0, 0.012, 0.022, D - 0.08, false);
        box(frameG, woodTrim, sx + sgn * 0.004, 0.145, 0, 0.012, 0.022, D - 0.08, false);
      }
      // 背面（店员侧）：上部 2 个真中空收银抽屉（沿 -Z 拉出，支持固定槽位放取）+ 下部双轨木推拉门与真中空储物格
      // 中央立隔板与抽屉托板（将背面划分为上抽屉区 + 下双格储物腔）
      const rearCabFloorY = 0.102;
      const rearDrawerTrayY = 0.415;
      const rearInnerD = D * 0.5 - 0.035; // 背面内部进深 (z: -D*0.5+0.02 .. +0.01)
      box(frameG, woodDark, 0, rearDrawerTrayY, -D * 0.24, W - wallT * 2, 0.020, D * 0.48, true); // 抽屉底部隔板
      box(frameG, woodDark, 0, (rearCabFloorY + baseH - 0.02) * 0.5, -D * 0.24, 0.024, baseH - rearCabFloorY - 0.02, D * 0.46, true); // 中央分腔立隔板
      // 背面下柜上下双轨木滑槽
      box(frameG, woodTrim, 0, rearCabFloorY + 0.006, -D * 0.5 + 0.024, W - wallT * 2, 0.014, 0.038, false);
      box(frameG, woodTrim, 0, rearDrawerTrayY - 0.014, -D * 0.5 + 0.024, W - wallT * 2, 0.014, 0.038, false);

      const scRearDrawers = [];
      const scDrawerSpecs = [
        { id: 'rearDrawerLeft',  label: '柜台左抽屉', dx: -0.39 },
        { id: 'rearDrawerRight', label: '柜台右抽屉', dx:  0.39 },
      ];
      const scDrW = 0.72, scDrH = 0.118, scDrD = 0.24, scDrT = 0.012;
      const scDrBaseZ = -D * 0.5 + scDrD * 0.5 + 0.018;
      const scDrMidY = 0.492;
      for (const dsp of scDrawerSpecs) {
        const drG = group(frameG, dsp.dx, scDrMidY, scDrBaseZ, `sc_${dsp.id}`);
        // 真中空抽屉盒（底板 + 四壁 + 背面外露面板 + 黄铜拉手）
        box(drG, woodDark, 0, -scDrH * 0.5 + scDrT * 0.5, 0, scDrW, scDrT, scDrD, true);
        box(drG, woodPanel, 0, 0, -scDrD * 0.5 + scDrT * 0.5, scDrW + 0.016, scDrH + 0.008, scDrT + 0.006, true); // 外面板（朝 -Z）
        box(drG, woodDark, 0, 0, scDrD * 0.5 - scDrT * 0.5, scDrW, scDrH, scDrT, true);
        box(drG, woodDark, -scDrW * 0.5 + scDrT * 0.5, 0, 0, scDrT, scDrH, scDrD - scDrT * 2, true);
        box(drG, woodDark,  scDrW * 0.5 - scDrT * 0.5, 0, 0, scDrT, scDrH, scDrD - scDrT * 2, true);
        // 黄铜弧形杯式拉手（朝 -Z）
        rounded(drG, brassMat, 0, 0, -scDrD * 0.5 - 0.012, 0.098, 0.020, 0.018, 0.005);
        box(drG, brassMat, -0.044, 0, -scDrD * 0.5 - 0.003, 0.012, 0.018, 0.010, false);
        box(drG, brassMat,  0.044, 0, -scDrD * 0.5 - 0.003, 0.012, 0.018, 0.010, false);
        const itDr = {
          id: dsp.id, label: dsp.label, type: 'slide', axis: 'z', range: [0, -0.26], node: drG, value: 0,
          requireDirectHit: true,
          setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; drG.position.z = scDrBaseZ - cl * 0.26; }
        };
        scRearDrawers.push({ id: dsp.id, label: dsp.label, node: drG, interactable: itDr, innerFloorY: -scDrH * 0.5 + scDrT, innerH: scDrH - scDrT, innerW: scDrW - scDrT * 2, innerD: scDrD - scDrT * 2 });
      }

      // 下部双扇可交互推拉木门（错位滑轨，沿 X 向中线对向滑开露出左右储物格！）
      const cabDoorW = 0.77, cabDoorH = 0.292, cabDoorY = 0.258;
      const scCabL = group(frameG, -0.39, cabDoorY, -D * 0.5 + 0.032, 'sc_rearCabLeft');
      box(scCabL, woodPanel, 0, 0, 0, cabDoorW, cabDoorH, 0.016, true);
      box(scCabL, woodTrim, -0.28, 0, -0.009, 0.024, 0.072, 0.012, false);
      const scCabR = group(frameG,  0.39, cabDoorY, -D * 0.5 + 0.014, 'sc_rearCabRight');
      box(scCabR, woodPanel, 0, 0, 0, cabDoorW, cabDoorH, 0.016, true);
      box(scCabR, woodTrim,  0.28, 0, -0.009, 0.024, 0.072, 0.012, false);
      const cabMaxSlide = 0.72;
      const itCabL = { id: 'rearCabLeft',  label: '底柜左推拉门', type: 'slide', axis: 'x', range: [0, cabMaxSlide],  node: scCabL, value: 0, requireDirectHit: true, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; scCabL.position.x = -0.39 + cl * cabMaxSlide; } };
      const itCabR = { id: 'rearCabRight', label: '底柜右推拉门', type: 'slide', axis: 'x', range: [0, -cabMaxSlide], node: scCabR, value: 0, requireDirectHit: true, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; scCabR.position.x =  0.39 - cl * cabMaxSlide; } };

      // 2) 上半部昭和木框玻璃展示柜（4 角立柱 + 中分竖梃 + 顶底收边线脚 + 黄铜包角）
      const caseMidY = baseH + caseH * 0.5;
      const topBarY = H - 0.024;
      const postW = 0.030;
      for (const px of [-W * 0.485, 0, W * 0.485]) {
        box(frameG, woodTrim, px, caseMidY,  D * 0.475, postW, caseH, postW, true);
        box(frameG, woodTrim, px, caseMidY, -D * 0.475, postW, caseH, postW, true);
      }
      // 展示柜顶圈精致木框（镂空顶视窗框，配实体玻璃顶板与实木柜台边沿！）
      rounded(frameG, woodDark, 0, H - 0.012,  D * 0.475, W + 0.04, 0.032, 0.062, 0.008); // 前檐
      rounded(frameG, woodDark, 0, H - 0.012, -D * 0.475, W + 0.04, 0.032, 0.062, 0.008); // 后檐
      rounded(frameG, woodDark, -W * 0.485, H - 0.012, 0, 0.062, 0.032, D + 0.04, 0.008); // 左檐
      rounded(frameG, woodDark,  W * 0.485, H - 0.012, 0, 0.062, 0.032, D + 0.04, 0.008); // 右檐
      // 中间横向木压条
      box(frameG, woodTrim, 0, H - 0.014, 0, 0.030, 0.024, D - 0.04, true);
      // 四角黄铜护角扣件
      for (const cx of [-W * 0.495, W * 0.495]) {
        for (const cz of [-D * 0.485, D * 0.485]) {
          box(frameG, brassMat, cx, H - 0.012, cz, 0.034, 0.034, 0.034, false);
          box(frameG, brassMat, cx, baseH + 0.014, cz, 0.034, 0.022, 0.034, false);
        }
      }

      // 3) 360° 全角度可见真三维实体双面玻璃（全部采用 6mm 实体 BoxGeometry + DoubleSide，任何角度绝不消失！）
      const gT = 0.006;
      const gSpanX = W - 0.06;
      const gSpanZ = D - 0.06;
      // 前玻璃、左玻璃、右玻璃、顶部玻璃视窗
      box(shelvesG, glassMat, 0, caseMidY,  D * 0.475, gSpanX, caseH - 0.016, gT, false);
      box(shelvesG, glassMat, -W * 0.485, caseMidY, 0, gT, caseH - 0.016, gSpanZ, false);
      box(shelvesG, glassMat,  W * 0.485, caseMidY, 0, gT, caseH - 0.016, gSpanZ, false);
      box(shelvesG, glassMat, 0, H - 0.014, 0, gSpanX, gT, gSpanZ, false);
      // 背面上下双轨木滑槽 + 双扇独立推拉玻璃门（各自沿固定轨道滑至另一侧，不碰撞卡死！）
      box(frameG, woodTrim, 0, baseH + 0.008, -D * 0.475, gSpanX, 0.012, 0.028, false);
      box(frameG, woodTrim, 0, H - 0.024,     -D * 0.475, gSpanX, 0.012, 0.028, false);
      const scDoorW = gSpanX * 0.505;
      const scSlideL = group(shelvesG, -W * 0.24, caseMidY, -D * 0.466, 'sc_slideLeft');
      box(scSlideL, glassMat, 0, 0, 0, scDoorW, caseH - 0.022, gT, false);
      box(scSlideL, brassMat, -scDoorW * 0.40, 0, 0, 0.016, 0.048, 0.012, false);
      const scSlideR = group(shelvesG,  W * 0.24, caseMidY, -D * 0.484, 'sc_slideRight');
      box(scSlideR, glassMat, 0, 0, 0, scDoorW, caseH - 0.022, gT, false);
      box(scSlideR, brassMat,  scDoorW * 0.40, 0, 0, 0.016, 0.048, 0.012, false);
      const scMaxSlide = W * 0.47;
      const itScL = { id: 'slideLeft',  label: '背面左玻璃门', type: 'slide', axis: 'x', range: [0, scMaxSlide],  node: scSlideL, value: 0, requireDirectHit: true, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; scSlideL.position.x = -W * 0.24 + cl * scMaxSlide; } };
      const itScR = { id: 'slideRight', label: '背面右玻璃门', type: 'slide', axis: 'x', range: [0, -scMaxSlide], node: scSlideR, value: 0, requireDirectHit: true, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; scSlideR.position.x =  W * 0.24 - cl * scMaxSlide; } };

      // 4) 柜内展示隔板 + 贯通立柱黄铜 L 型承托导轨（左右中三组直接锚固在前后木立柱上，0 悬空！）
      const midShelfY = baseH + caseH * 0.48;
      rounded(shelvesG, woodLight, 0, midShelfY, 0, W - 0.055, 0.016, D - 0.068, 0.003);
      for (const bx of [-W * 0.485, 0, W * 0.485]) {
        const insetX = bx === 0 ? 0 : bx - Math.sign(bx) * 0.020;
        box(shelvesG, brassMat, insetX, midShelfY - 0.014, 0, 0.016, 0.016, D - 0.036, false);
        for (const cz of [-D * 0.468, D * 0.468]) {
          box(shelvesG, brassMat, bx, midShelfY - 0.014, cz, 0.036, 0.022, 0.026, false);
        }
      }
      box(shelvesG, brassMat, 0, midShelfY - 0.014,  D * 0.445, W - 0.05, 0.014, 0.014, false);
      box(shelvesG, brassMat, 0, midShelfY - 0.014, -D * 0.445, W - 0.05, 0.014, 0.014, false);
      // 右侧木质点心陈列托盘底座（柜内物品由统一固定槽位系统注入，支持放取！）
      rounded(shelvesG, woodTrim, 0.40, midShelfY + 0.013, 0.02, 0.48, 0.012, 0.28, 0.004);
      // 柜台顶右侧：昭和木质零钱托盘（カルトン）
      rounded(frameG, woodTrim, 0.56, H + 0.010, 0.04, 0.20, 0.016, 0.13, 0.005);

      // 5) 高精昭和黄铜服务按铃（可按压回弹 + 钟罩微震 + Web Audio 清脆叮咚铃声！）
      const bellBaseY = H + 0.004;
      const bellG = group(frameG, 0.36, bellBaseY, 0.08, 'sc_serviceBell');
      const chromeMat = HKP.makeWeatheredMat(0xdce2e8, { seed: 814, weathering: weathering * 0.3, style: 'metal', metalness: 0.92, roughness: 0.16, noSnow: true });
      const brassBright = HKP.makeWeatheredMat(0xdcb44c, { seed: 815, weathering: weathering * 0.35, style: 'metal', metalness: 0.88, roughness: 0.22, noSnow: true });
      // 防滑黑胶底垫 + 双阶车削底座
      cylinder(bellG, rubberMat, [0, 0, 0], [0, 0.005, 0], 0.046, 20);
      cylinder(bellG, woodTrim,  [0, 0.005, 0], [0, 0.012, 0], 0.045, 22);
      cylinder(bellG, brassMat,  [0, 0.012, 0], [0, 0.017, 0], 0.042, 22);
      // 24 段高精 LatheGeometry 钟形穹顶罩（底部卷边唇口 + 弧面钟身 + 顶部收口凹环）
      const bellProfile = [
        new T.Vector2(0.041, 0.015),
        new T.Vector2(0.043, 0.018),
        new T.Vector2(0.041, 0.022),
        new T.Vector2(0.039, 0.029),
        new T.Vector2(0.035, 0.037),
        new T.Vector2(0.028, 0.045),
        new T.Vector2(0.018, 0.050),
        new T.Vector2(0.011, 0.052),
        new T.Vector2(0.009, 0.050),
      ];
      const bellDomeMesh = mesh(new T.LatheGeometry(bellProfile, 24), brassBright, bellG, true, true);
      bellDomeMesh.name = 'sc_bellDome';
      // 顶部装饰锁母环
      cylinder(bellG, chromeMat, [0, 0.050, 0], [0, 0.054, 0], 0.0115, 16);
      // 独立可按压弹簧柱 + 滚花镀铬圆帽
      const bellPlungerG = group(bellG, 0, 0, 0, 'sc_bellPlunger');
      cylinder(bellPlungerG, chromeMat, [0, 0.052, 0], [0, 0.064, 0], 0.0042, 12);
      cylinder(bellPlungerG, chromeMat, [0, 0.063, 0], [0, 0.069, 0], 0.0135, 18);
      const bellCapTop = mesh(new T.SphereGeometry(0.0135, 16, 8, 0, TAU, 0, Math.PI * 0.45), chromeMat, bellPlungerG, true, true);
      bellCapTop.scale.set(1, 0.35, 1);
      bellCapTop.position.set(0, 0.068, 0);
      root.userData.__hkDynamicParts = [bellDomeMesh, bellPlungerG];

      // 按铃回弹动画 + 真实 Web Audio 双泛音黄铜“叮——”声
      let bellPressT = 0;
      let bellRingT = 0;
      function _playServiceBellDing() {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          if (!window.__hkSharedAudioCtx) window.__hkSharedAudioCtx = new AC();
          const ctx = window.__hkSharedAudioCtx;
          if (ctx.state === 'suspended') ctx.resume();
          const now = ctx.currentTime;
          const freqs = [2637.0, 5294.0, 7912.0];
          const gains = [0.22, 0.11, 0.04];
          const decays = [1.45, 0.85, 0.42];
          for (let k = 0; k < freqs.length; k++) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freqs[k], now);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(gains[k], now + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, now + decays[k]);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + decays[k] + 0.04);
          }
        } catch (_) {}
      }
      const itBell = {
        id: 'serviceBell',
        label: '按响柜台服务铃',
        type: 'button',
        node: bellG,
        value: 0,
        requireDirectHit: true,
        ringCount: 0,
        trigger() {
          this.ringCount = (this.ringCount || 0) + 1;
          bellPressT = 1.0;
          bellRingT = 1.0;
          _playServiceBellDing();
          return '🔔 叮——！按响了昭和黄铜服务铃';
        },
        setValue(v) {
          if (v > 0.5 && bellPressT < 0.2) this.trigger();
        }
      };

      const prevScUpd = root.userData.update;
      root.userData.update = function (dt, t, ctx) {
        if (typeof prevScUpd === 'function') prevScUpd(dt, t, ctx);
        const cdt = Math.min(0.05, dt || 0.016);
        if (bellPressT > 0) {
          bellPressT = Math.max(0, bellPressT - cdt * 5.2);
          const dip = Math.sin(bellPressT * Math.PI) * 0.0085;
          bellPlungerG.position.y = -dip;
        } else if (bellPlungerG.position.y !== 0) {
          bellPlungerG.position.y = 0;
        }
        if (bellRingT > 0) {
          bellRingT = Math.max(0, bellRingT - cdt * 2.4);
          const vib = Math.sin(bellRingT * 95) * bellRingT * 0.018;
          bellDomeMesh.rotation.z = vib;
        } else if (bellDomeMesh.rotation.z !== 0) {
          bellDomeMesh.rotation.z = 0;
        }
      };

      root.userData.interactables = [
        itScL,
        itScR,
        scRearDrawers[0].interactable,
        scRearDrawers[1].interactable,
        itCabL,
        itCabR,
        itBell,
      ];
      root.userData.shopCounterParts = {
        midShelfY,
        baseH,
        rearCabFloorY,
        slideLeft: itScL,
        slideRight: itScR,
        rearDrawers: scRearDrawers,
        rearCabLeft: itCabL,
        rearCabRight: itCabR,
        serviceBell: itBell,
      };
      const glassLOpen = () => itScL.value > 0.35;
      const glassROpen = () => itScR.value > 0.35;
      const cabLOpen   = () => itCabL.value > 0.35;
      const cabROpen   = () => itCabR.value > 0.35;
      const scMidTopY  = midShelfY + 0.008;
      const scTrayTopY = midShelfY + 0.008 + 0.012;
      const scLowTopY  = baseH + 0.001;
      const scCabTopY  = 0.101;
      const scMidClearH  = (H - 0.024) - scMidTopY - 0.006;
      const scTrayClearH = (H - 0.024) - scTrayTopY - 0.006;
      const scLowClearH  = (midShelfY - 0.008) - scLowTopY - 0.006;
      const scCabClearH  = (rearDrawerTrayY - 0.010) - scCabTopY - 0.006;
      const scSlots = [
        { id: 'sc_glass_mid_L0', label: '玻璃柜中层左1', category: 'display_case', x: -0.52, surfaceTopY: scMidTopY,  z: 0.02, yaw: 0.12,  clearH: scMidClearH,  halfX: 0.12, halfZ: 0.18, requireOpenFn: glassLOpen, initialItemKey: 'bottlesAndCans:coffeeCan', seed: 801 },
        { id: 'sc_glass_mid_L1', label: '玻璃柜中层左2', category: 'display_case', x: -0.24, surfaceTopY: scMidTopY,  z: 0.02, yaw: -0.08, clearH: scMidClearH,  halfX: 0.12, halfZ: 0.18, requireOpenFn: glassLOpen, initialItemKey: 'bottlesAndCans:sodaCan',   seed: 802 },
        { id: 'sc_glass_mid_R0', label: '玻璃柜中层右1', category: 'display_case', x:  0.28, surfaceTopY: scTrayTopY, z: 0.02, yaw: 0.05,  clearH: scTrayClearH, halfX: 0.11, halfZ: 0.13, requireOpenFn: glassROpen, initialItemKey: 'cafeDessertSet:pudding',   seed: 803 },
        { id: 'sc_glass_mid_R1', label: '玻璃柜中层右2', category: 'display_case', x:  0.52, surfaceTopY: scTrayTopY, z: 0.02, yaw: -0.10, clearH: scTrayClearH, halfX: 0.11, halfZ: 0.13, requireOpenFn: glassROpen, initialItemKey: 'cafeDessertSet:shortcake', seed: 804 },
        { id: 'sc_glass_low_L0', label: '玻璃柜下层左位', category: 'display_case', x: -0.38, surfaceTopY: scLowTopY,  z: 0.02, yaw: 0.06,  clearH: scLowClearH,  halfX: 0.22, halfZ: 0.18, requireOpenFn: glassLOpen, initialItemKey: 'cafeDessertSet:toast',     seed: 805 },
        { id: 'sc_glass_low_R0', label: '玻璃柜下层右位', category: 'display_case', x:  0.38, surfaceTopY: scLowTopY,  z: 0.02, yaw: -0.06, clearH: scLowClearH,  halfX: 0.22, halfZ: 0.18, requireOpenFn: glassROpen, initialItemKey: 'frozenTreats:iceCreamCup', seed: 806 },
        { id: 'sc_cab_L0', label: '底柜左格内位', category: 'counter_cabinet', x: -0.52, surfaceTopY: scCabTopY, z: -0.14, yaw: 0.08,  clearH: scCabClearH, halfX: 0.12, halfZ: 0.11, requireOpenFn: cabLOpen, initialItemKey: 'bottlesAndCans:milkBottle',   seed: 811 },
        { id: 'sc_cab_L1', label: '底柜左格外位', category: 'counter_cabinet', x: -0.24, surfaceTopY: scCabTopY, z: -0.14, yaw: -0.05, clearH: scCabClearH, halfX: 0.12, halfZ: 0.11, requireOpenFn: cabLOpen, initialItemKey: null,                          seed: 812 },
        { id: 'sc_cab_R0', label: '底柜右格内位', category: 'counter_cabinet', x:  0.24, surfaceTopY: scCabTopY, z: -0.14, yaw: 0.10,  clearH: scCabClearH, halfX: 0.12, halfZ: 0.11, requireOpenFn: cabROpen, initialItemKey: 'bottlesAndCans:ramuneBottle', seed: 813 },
        { id: 'sc_cab_R1', label: '底柜右格外位', category: 'counter_cabinet', x:  0.52, surfaceTopY: scCabTopY, z: -0.14, yaw: -0.08, clearH: scCabClearH, halfX: 0.12, halfZ: 0.11, requireOpenFn: cabROpen, initialItemKey: null,                          seed: 814 },
      ];
      for (const rd of scRearDrawers) {
        const isL = rd.id === 'rearDrawerLeft';
        const openFn = () => rd.interactable.value > 0.35;
        scSlots.push(
          { id: `sc_${rd.id}_slot0`, label: `${rd.label}左位`, category: 'counter_drawer', parentNode: rd.node, x: -0.16, surfaceTopY: rd.innerFloorY, z: 0.0, yaw: 0.06, clearH: rd.innerH, halfX: 0.16, halfZ: 0.11, requireOpenFn: openFn, initialItemKey: isL ? 'produceItems:mikan' : 'cafeDessertSet:toast', seed: isL ? 821 : 831 },
          { id: `sc_${rd.id}_slot1`, label: `${rd.label}右位`, category: 'counter_drawer', parentNode: rd.node, x:  0.16, surfaceTopY: rd.innerFloorY, z: 0.0, yaw: -0.08, clearH: rd.innerH, halfX: 0.16, halfZ: 0.11, requireOpenFn: openFn, initialItemKey: null, seed: isL ? 822 : 832 }
        );
      }
      root.userData.placementSlots = scSlots;
      root.userData.setOpen = (t = 0) => {
        itScL.setValue(t);
        scRearDrawers[0].interactable.setValue(t * 0.85);
        itCabL.setValue(t * 0.75);
      };
      if (opts.openAmount) root.userData.setOpen(opts.openAmount);

      // shopCounter 下部真中空柜体（含背面 2 抽屉 + 2 推拉门）+ 上部真中空玻璃展柜 + 2 扇推拉玻璃门 + 服务铃
      colliders.push(
        { id: 'kick_base', shape: 'obb', kind: 'solid', center: [0, 0.035, 0], size: [W - 0.04, 0.072, D - 0.04] },
        { id: 'base_floor', shape: 'obb', kind: 'hollow_wall', center: [0, 0.085, 0], size: [W, 0.034, D] },
        { id: 'waist_deck', shape: 'obb', kind: 'climbable', center: [0, baseH - 0.016, 0], size: [W + 0.02, 0.036, D + 0.02] },
        { id: 'base_wall_L', shape: 'obb', kind: 'hollow_wall', center: [-W * 0.5 + 0.012, (0.07 + baseH) * 0.5, 0], size: [0.046, baseH - 0.07, D] },
        { id: 'base_wall_R', shape: 'obb', kind: 'hollow_wall', center: [ W * 0.5 - 0.012, (0.07 + baseH) * 0.5, 0], size: [0.046, baseH - 0.07, D] },
        { id: 'base_wall_F', shape: 'obb', kind: 'hollow_wall', center: [0, (0.07 + baseH) * 0.5, D * 0.5 - 0.008], size: [W, baseH - 0.07, 0.052] },
        { id: 'base_mid_div', shape: 'obb', kind: 'hollow_wall', center: [0, (0.07 + baseH) * 0.5, 0.02], size: [W - wallT * 2, baseH - 0.09, 0.024] },
        { id: 'base_drawer_tray', shape: 'obb', kind: 'hollow_wall', center: [0, rearDrawerTrayY, -D * 0.24], size: [W - wallT * 2, 0.022, D * 0.48] },
        { id: 'base_center_div', shape: 'obb', kind: 'hollow_wall', center: [0, (rearCabFloorY + baseH - 0.02) * 0.5, -D * 0.24], size: [0.026, baseH - rearCabFloorY - 0.02, D * 0.46] },
        { id: 'rear_cab_L', shape: 'obb', kind: 'door', node: scCabL, linkedInteractable: 'rearCabLeft', center: [0, 0, 0], size: [cabDoorW, cabDoorH, 0.018] },
        { id: 'rear_cab_R', shape: 'obb', kind: 'door', node: scCabR, linkedInteractable: 'rearCabRight', center: [0, 0, 0], size: [cabDoorW, cabDoorH, 0.018] },
        ...HKP.colliderHollowBox('rear_drawer_L', -scDrW * 0.5, scDrW * 0.5, -scDrH * 0.5, scDrH * 0.5, -scDrD * 0.5, scDrD * 0.5, { wallT: scDrT + 0.003, bottomT: scDrT + 0.003, node: scRearDrawers[0].node, wallKind: 'hollow_wall' }),
        ...HKP.colliderHollowBox('rear_drawer_R', -scDrW * 0.5, scDrW * 0.5, -scDrH * 0.5, scDrH * 0.5, -scDrD * 0.5, scDrD * 0.5, { wallT: scDrT + 0.003, bottomT: scDrT + 0.003, node: scRearDrawers[1].node, wallKind: 'hollow_wall' }),
        { id: 'case_top_deck', shape: 'obb', kind: 'climbable', center: [0, H - 0.012, 0], size: [W + 0.04, 0.036, D + 0.04] },
        { id: 'case_glass_F', shape: 'obb', kind: 'hollow_wall', center: [0, caseMidY, D * 0.475], size: [W - 0.02, caseH, 0.034] },
        { id: 'case_glass_L', shape: 'obb', kind: 'hollow_wall', center: [-W * 0.485, caseMidY, 0], size: [0.034, caseH, D - 0.02] },
        { id: 'case_glass_R', shape: 'obb', kind: 'hollow_wall', center: [ W * 0.485, caseMidY, 0], size: [0.034, caseH, D - 0.02] },
        { id: 'case_post_mid_B', shape: 'obb', kind: 'solid', center: [0, caseMidY, -D * 0.475], size: [0.034, caseH, 0.034] },
        { id: 'case_mid_shelf', shape: 'obb', kind: 'hollow_wall', center: [0, midShelfY, 0], size: [W - 0.04, 0.032, D - 0.05] },
        { id: 'case_slide_L', shape: 'obb', kind: 'door', node: scSlideL, linkedInteractable: 'slideLeft', center: [0, 0, 0], size: [scDoorW, caseH - 0.020, 0.016] },
        { id: 'case_slide_R', shape: 'obb', kind: 'door', node: scSlideR, linkedInteractable: 'slideRight', center: [0, 0, 0], size: [scDoorW, caseH - 0.020, 0.016] },
        { id: 'pastry_tray_base', shape: 'obb', kind: 'solid', center: [0.40, midShelfY + 0.013, 0.02], size: [0.48, 0.014, 0.28] },
        { id: 'cash_tray', shape: 'obb', kind: 'solid', center: [0.56, H + 0.010, 0.04], size: [0.205, 0.020, 0.135] },
        HKP.colliderCylinder('service_bell', [0.36, H + 0.004, 0.08], [0.36, H + 0.074, 0.08], 0.046)
      );
    } else {
      // displayShelf（小卖部 4 层阶梯木货架 · 水平防滑层板确保瓶罐 0 穿板贴合）
      const W = 1.16, H = 1.38, D = 0.46;
      for (const lx of [-W * 0.48, W * 0.48]) {
        box(frameG, woodLight, lx, H * 0.5, 0, 0.032, H, D, true);
        colliders.push({ id: `ds_side_${lx < 0 ? 'L' : 'R'}`, shape: 'obb', kind: 'hollow_wall', center: [lx, H * 0.5, 0], size: [0.036, H, D] });
      }
      box(backG, woodDark, 0, H * 0.5, -D * 0.46, W - 0.04, H, 0.018, true);
      colliders.push({ id: 'ds_back', shape: 'obb', kind: 'hollow_wall', center: [0, H * 0.5, -D * 0.46], size: [W - 0.04, H, 0.022] });
      const dsShelfMeta = [];
      for (let r = 0; r < 4; r++) {
        const sy = 0.14 + r * 0.34;
        const sd = D - r * 0.045;
        const cz = -D * 0.45 + sd * 0.5;
        const sh = rounded(shelvesG, woodLight, 0, sy, cz, W - 0.06, 0.024, sd, 0.004);
        // 前挡边防滑条
        box(shelvesG, woodDark, 0, sy + 0.008, -D * 0.45 + sd + 0.007, W - 0.06, 0.032, 0.014, false);
        colliders.push(
          HKP.colliderFromNode(sh, { id: `ds_shelf_${r}`, kind: 'climbable' }),
          { id: `ds_lip_${r}`, shape: 'obb', kind: 'hollow_wall', center: [0, sy + 0.008, -D * 0.45 + sd + 0.007], size: [W - 0.06, 0.034, 0.018] }
        );
        dsShelfMeta.push({ r, topY: sy + 0.012, cz, sd });
      }
      root.userData.placementSlots = [
        { id: 'ds_s1_L', label: '阶梯架二层左位', category: 'shelf_cabinet', x: -0.28, surfaceTopY: dsShelfMeta[1].topY, z: dsShelfMeta[1].cz, yaw: 0.06,  clearH: 0.312, halfX: 0.14, halfZ: 0.14, initialItemKey: 'bottlesAndCans:ramuneBottle', seed: 621 },
        { id: 'ds_s1_C', label: '阶梯架二层中位', category: 'shelf_cabinet', x:  0.00, surfaceTopY: dsShelfMeta[1].topY, z: dsShelfMeta[1].cz, yaw: 0.00,  clearH: 0.312, halfX: 0.14, halfZ: 0.14, initialItemKey: 'bottlesAndCans:coffeeCan',    seed: 622 },
        { id: 'ds_s1_R', label: '阶梯架二层右位', category: 'shelf_cabinet', x:  0.28, surfaceTopY: dsShelfMeta[1].topY, z: dsShelfMeta[1].cz, yaw: -0.05, clearH: 0.312, halfX: 0.14, halfZ: 0.14, initialItemKey: 'bottlesAndCans:milkBottle',   seed: 623 },
        { id: 'ds_s2_C', label: '阶梯架三层中位', category: 'shelf_cabinet', x:  0.00, surfaceTopY: dsShelfMeta[2].topY, z: dsShelfMeta[2].cz, yaw: 0.04,  clearH: 0.312, halfX: 0.16, halfZ: 0.12, initialItemKey: null, seed: 624 },
      ];
    }

    root.userData.colliders = colliders;
    HKP.snapToGround(root, 0);
    root.userData.__hkAllowGuardedFlatten = true;
    return HKP.finalizeProp(root, { frame: frameG, shelves: shelvesG, backPanel: backG, contentsOrDoors: doorsG }, 'interior_furnishings/shelvingAndStorage', seed, weathering);
  }

  // ==================== 4. 昭和断电旧家电与旧物（retroAppliances · 8款 · L1 二级 · 0 光源） ====================
  function buildRetroAppliances(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isDirty = weathering >= 0.5;
    const effW = isDirty ? 0.88 : 0.12;
    const variant = opts.variant || 'woodRadio'; // woodRadio | bankerLamp | wallClock | pendantLamp | crtTV | deskFan | rotaryPhone | keroseneHeater

    const root = HKP.createPropRoot(parent, opts, `prop_retro_${variant}`);
    const bodyG = group(root, 0, 0, 0, 'ra_body');
    const detailG = group(root, 0, 0, 0, 'ra_detail');
    const trimG = group(root, 0, 0, 0, 'ra_trim');
    const colliders = [];
    const raDynParts = [];

    const woodMat = HKP.makeWeatheredMat(0x6e4628, { seed: 841, weathering: effW, style: 'wood', noSnow: true });
    const woodDark = HKP.makeWeatheredMat(0x4a2e1a, { seed: 849, weathering: effW, style: 'wood', noSnow: true });
    const brassMat = HKP.makeWeatheredMat(0xc8a044, { seed: 842, weathering: effW, style: 'metal', noSnow: true });
    const greenShadeMat = HKP.makeWeatheredMat(0x1f6e4a, { seed: 843, weathering: effW, style: 'paint', side: T.DoubleSide, noSnow: true });
    const whiteEnamel = HKP.makeWeatheredMat(0xebe6d6, { seed: 850, weathering: effW * 0.4, style: 'paint', side: T.DoubleSide, noSnow: true });
    // Dark rubber/bakelite parts share the brushed-metal wear map with the brass/steel
    // pieces; their original colours survive as per-vertex tints, saving a whole map
    // batch on every retro-appliance shell.
    const darkMat = HKP.makeWeatheredMat(0x222428, { seed: 844, weathering: effW, style: 'metal', noSnow: true });
    const bakeliteMat = HKP.makeWeatheredMat(0x181a1d, { seed: 851, weathering: effW * 0.6, style: 'metal', noSnow: true });
    const steelMat = HKP.makeWeatheredMat(0x8c969e, { seed: 845, weathering: effW, style: 'metal', noSnow: true });
    const chromeMat = HKP.makeWeatheredMat(0xbcc4ca, { seed: 852, weathering: effW * 0.5, style: 'metal', noSnow: true });
    const glassMat = HKP.makeWeatheredMat(0x7ca2aa, { seed: 846, weathering: effW * 0.4, style: 'glass', transparent: true, opacity: 0.36, side: T.DoubleSide, noSnow: true });
    glassMat.depthWrite = false;
    const crtGlassMat = HKP.makeWeatheredMat(0x2c3c3a, { seed: 853, weathering: effW * 0.6, style: 'glass', noSnow: true });
    const bluePlasMat = HKP.makeWeatheredMat(0x3a82b4, { seed: 847, weathering: effW * 0.5, style: 'plastic', transparent: true, opacity: 0.84, side: T.DoubleSide, noSnow: true });
    const clothMat = HKP.makeWeatheredMat(0x887658, { seed: 854, weathering: effW, style: 'fabric', noSnow: true });
    const redMat = HKP.makeWeatheredMat(0xb8362a, { seed: 855, weathering: effW * 0.6, style: 'paint', noSnow: true });

    if (variant === 'woodRadio') {
      // 昭和胡桃木真空管收音机：底脚 + 倒角木壳 + 凹框织物喇叭格栅 + 玻璃刻度窗 + 3 滚花旋钮 + 顶部提手
      for (const fx of [-0.17, 0.17]) for (const fz of [-0.075, 0.075]) {
        cylinder(bodyG, darkMat, [fx, 0, fz], [fx, 0.016, fz], 0.018, 10);
      }
      rounded(bodyG, woodMat, 0, 0.146, 0, 0.44, 0.26, 0.21, 0.022);
      // 正面深色胡桃木嵌入式框板
      rounded(bodyG, woodDark, 0, 0.146, 0.098, 0.40, 0.22, 0.018, 0.008);
      // 左侧声学网布 + 黄铜百叶格栅 + 昭和铭牌
      box(detailG, clothMat, -0.088, 0.150, 0.106, 0.195, 0.165, 0.006, false);
      for (let i = 0; i < 6; i++) {
        box(trimG, brassMat, -0.088, 0.085 + i * 0.026, 0.111, 0.195, 0.008, 0.006, false);
      }
      box(trimG, brassMat, -0.088, 0.150, 0.111, 0.010, 0.165, 0.007, false);
      box(trimG, brassMat, -0.088, 0.056, 0.109, 0.064, 0.014, 0.005, false);
      // 右上 256px 刻度盘 + 3D 双面玻璃视窗 + 黄铜边框
      const dialMat = HKP.makePrintMat(`radio_dial_v2_${isDirty ? 1 : 0}`, 256, 96, (g, w, h) => {
        g.fillStyle = isDirty ? '#9a9076' : '#f0e6c8'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#24221e'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
        g.strokeStyle = '#2a2620'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 48); g.lineTo(w - 14, 48); g.stroke();
        for (let x = 20; x < w - 16; x += 14) {
          g.beginPath(); g.moveTo(x, x % 28 === 0 ? 32 : 38); g.lineTo(x, 60); g.stroke();
        }
        g.strokeStyle = '#c83424'; g.lineWidth = 4; g.beginPath(); g.moveTo(156, 14); g.lineTo(156, 82); g.stroke();
        g.fillStyle = '#1e1c1a'; g.font = 'bold 14px monospace';
        g.fillText('AM  550   800  1200  1600', 18, 26);
        g.fillStyle = '#5a3a22'; g.font = 'bold 12px monospace';
        g.fillText('SW  3.9   6.0   9.5  12.0', 18, 80);
      }, { noSnow: true });
      const dp = mesh(new T.PlaneGeometry(0.162, 0.064), dialMat, detailG, false, true);
      dp.position.set(0.102, 0.194, 0.108);
      box(detailG, glassMat, 0.102, 0.194, 0.113, 0.166, 0.068, 0.004, false);
      // 独立红色调频指针 + 暖黄背光板 + 可旋转电源旋钮
      const glowDialMat = new T.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.0 });
      const glowDial = mesh(new T.PlaneGeometry(0.160, 0.062), glowDialMat, detailG, false, false);
      glowDial.position.set(0.102, 0.194, 0.110);
      const needle = box(detailG, redMat, 0.102, 0.194, 0.111, 0.005, 0.054, 0.003, false);
      const knobs = [];
      for (const kx of [0.044, 0.102, 0.160]) {
        const kg = group(trimG, kx, 0.102, 0.104);
        cylinder(kg, darkMat, [0, 0, 0], [0, 0, 0.022], 0.020, 14);
        cylinder(kg, brassMat, [0, 0, 0.020], [0, 0, 0.026], 0.013, 12);
        box(kg, darkMat, 0, 0.008, 0.027, 0.004, 0.010, 0.003, false);
        knobs.push(kg);
      }
      raDynParts.push(needle);
      // The third knob is a fixed trim piece: leave it static so it merges with the shell.
      for (let ki = 0; ki < 2; ki++) raDynParts.push(knobs[ki]);
      curve(trimG, woodDark, [[-0.085, 0.276, 0], [-0.07, 0.312, 0], [0, 0.318, 0], [0.07, 0.312, 0], [0.085, 0.276, 0]], 0.009, 12, 8);
      for (const hx of [-0.085, 0.085]) rounded(trimG, brassMat, hx, 0.278, 0, 0.026, 0.014, 0.024, 0.003);
      const radioLight = HKProps.createManagedSpotLight(0xffb448, 0, 0.42, Math.PI * 0.26, 0.95, 2.0);
      radioLight.position.set(0.10, 0.165, 0.145);
      const radioTgt = new T.Object3D(); radioTgt.position.set(0.10, 0.08, 0.36); detailG.add(radioTgt);
      radioLight.target = radioTgt; detailG.add(radioLight);
      let rTimer = 0, rPhase = 0;
      HKP.attachElectronicFX(root, {
        id: 'woodRadio', label: '昭和收音机开关/调频',
        onTrigger(api) {
          if (!isDirty) {
            if (api.state === 'on') { api.state = 'idle'; api.statusText = '已关闭电源'; api.audioHint = 'radio_click_off'; }
            else { api.state = 'on'; api.statusText = '通电播放中（暖黄背光 + 调频指针扫台）'; api.audioHint = 'radio_music'; }
          } else {
            if (api.clickCount === 1) { api.state = 'flicker'; rTimer = 1.2; api.statusText = '接触不良：背光闪烁熄灭（静电沙沙声）'; api.audioHint = 'radio_static_dead'; }
            else if (api.clickCount === 2) { api.state = 'fragment'; rTimer = 3.0; api.statusText = '拍打调台：勉强收到 3 秒断续旧广播后断开'; api.audioHint = 'radio_fragment'; }
            else { api.state = 'loose'; rTimer = 0.6; api.statusText = '旋钮彻底打滑空转（无电仅机械转动）'; api.audioHint = 'radio_knob_loose'; }
          }
        },
        onReset() { glowDialMat.opacity = 0; radioLight.intensity = 0; needle.position.x = 0.102; knobs[0].rotation.z = 0; knobs[1].rotation.z = 0; rTimer = 0; },
        onUpdate(dt, api) {
          rPhase += dt;
          if (api.state === 'on') {
            glowDialMat.opacity = 0.46 + Math.sin(rPhase * 6) * 0.03; radioLight.intensity = 0.09 + Math.sin(rPhase * 6) * 0.01;
            knobs[0].rotation.z += (0.8 - knobs[0].rotation.z) * Math.min(1, dt * 8);
            needle.position.x = 0.102 + Math.sin(rPhase * 0.9) * 0.055;
            knobs[1].rotation.z = Math.sin(rPhase * 0.9) * 1.4;
          } else if (api.state === 'flicker') {
            rTimer -= dt;
            glowDialMat.opacity = rTimer > 0 ? (Math.sin(rPhase * 38) > 0.2 ? 0.35 : 0) : 0; radioLight.intensity = glowDialMat.opacity * 0.22;
            needle.position.x = 0.102 + (rTimer > 0 ? Math.sin(rPhase * 45) * 0.006 : 0);
            if (rTimer <= 0) api.state = 'dead';
          } else if (api.state === 'fragment') {
            rTimer -= dt;
            glowDialMat.opacity = rTimer > 0 ? (0.22 + Math.sin(rPhase * 22) * 0.08) : 0; radioLight.intensity = glowDialMat.opacity * 0.22;
            needle.position.x = 0.102 + Math.sin(rPhase * 3.5) * 0.04;
            if (rTimer <= 0) { glowDialMat.opacity = 0; api.state = 'dead'; }
          } else if (api.state === 'loose') {
            if (rTimer > 0) { rTimer -= dt; knobs[0].rotation.z += dt * 11; }
            glowDialMat.opacity = 0; radioLight.intensity = 0;
          } else {
            glowDialMat.opacity = 0; radioLight.intensity = 0;
            knobs[0].rotation.z *= Math.max(0, 1 - dt * 8);
          }
        }
      });
      colliders.push(
        { id: 'radio_body', shape: 'obb', kind: 'solid', center: [0, 0.142, 0.008], size: [0.445, 0.282, 0.242] },
        ...HKP.colliderFromCurve([[-0.085, 0.276, 0], [-0.07, 0.312, 0], [0, 0.318, 0], [0.07, 0.312, 0], [0.085, 0.276, 0]], 0.012, { id: 'radio_handle' })
      );
      HKP.snapToGround(root, 0);

    } else if (variant === 'bankerLamp') {
      // 经典银行家绿玻璃罩黄铜台灯（彻底推翻重做：车削台阶底座 + U型双耳支架 + 真双壁厚外绿内白玻璃灯罩 + 断电灯泡 + 垂落黄铜珠链开关 · 0 光源）
      // 1) 防滑黑绒底垫 + 车削多阶黄铜重底座
      cylinder(bodyG, darkMat, [0, 0, 0], [0, 0.005, 0], 0.102, 22);
      const basePts = [
        new T.Vector2(0.001, 0.005), new T.Vector2(0.106, 0.005), new T.Vector2(0.106, 0.018),
        new T.Vector2(0.094, 0.024), new T.Vector2(0.082, 0.036), new T.Vector2(0.044, 0.044),
        new T.Vector2(0.026, 0.056), new T.Vector2(0.015, 0.068), new T.Vector2(0.001, 0.068),
      ];
      mesh(new T.LatheGeometry(basePts, 24), brassMat, bodyG, true, true);
      // 2) 微倾后弓黄铜立柱 + 中段装饰球环 + 顶部 U 型双臂灯罩叉架（牢牢夹住灯罩两端，0 悬空！）
      curve(bodyG, brassMat, [[0, 0.064, 0], [0, 0.19, -0.028], [0, 0.295, -0.015]], 0.011, 14, 10);
      const midBead = mesh(new T.SphereGeometry(0.018, 12, 10), brassMat, bodyG, true, true);
      midBead.position.set(0, 0.175, -0.025);
      // 顶部连接套筒 + U 型双臂叉架（精确通往灯罩左右两侧轴心 ±0.118）
      cylinder(bodyG, brassMat, [0, 0.285, -0.015], [0, 0.312, -0.015], 0.016, 12);
      for (const sgn of [-1, 1]) {
        curve(bodyG, brassMat, [
          [0, 0.305, -0.015],
          [sgn * 0.065, 0.305, -0.012],
          [sgn * 0.122, 0.315, 0.008],
          [sgn * 0.122, 0.345, 0.024],
        ], 0.0065, 12, 8);
        // 两侧锁紧灯罩的滚花黄铜旋钮
        const nut = cylinder(trimG, brassMat, [sgn * 0.114, 0.345, 0.024], [sgn * 0.136, 0.345, 0.024], 0.013, 12);
        nut.rotation.z = Math.PI * 0.5;
      }
      // 3) 真双壁厚中空绿色拱形玻璃灯罩（外层翡翠绿 + 内层乳白反射面，ExtrudeGeometry 实心弧壁绝不透空！）
      const shadeG = group(detailG, 0, 0.345, 0.024, 'banker_shade');
      shadeG.rotation.x = 0.22; // 优雅微微前倾照向桌面
      const makeArchGeo = (rOut, rIn, len, a0, a1) => {
        const sh = new T.Shape();
        const segs = 18;
        for (let i = 0; i <= segs; i++) {
          const a = a0 + (a1 - a0) * (i / segs);
          const x = Math.cos(a) * rOut, y = Math.sin(a) * rOut;
          if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
        }
        for (let i = segs; i >= 0; i--) {
          const a = a0 + (a1 - a0) * (i / segs);
          sh.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        }
        sh.closePath();
        const g = new T.ExtrudeGeometry(sh, { depth: len, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 });
        g.translate(0, 0, -len * 0.5);
        g.rotateY(Math.PI * 0.5);
        return g;
      };
      mesh(makeArchGeo(0.072, 0.064, 0.224, -0.18, Math.PI + 0.18), greenShadeMat, shadeG, true, true);
      mesh(makeArchGeo(0.0635, 0.0605, 0.218, -0.14, Math.PI + 0.14), whiteEnamel, shadeG, false, true);
      // 两侧绿色拱形封闭端板（带真实厚度）
      const endShape = new T.Shape();
      endShape.absarc(0, 0, 0.072, -0.18, Math.PI + 0.18, false);
      endShape.closePath();
      const endGeo = new T.ExtrudeGeometry(endShape, { depth: 0.006, bevelEnabled: false });
      endGeo.rotateY(Math.PI * 0.5);
      for (const sgn of [-1, 1]) {
        const ep = mesh(endGeo, greenShadeMat, shadeG, true, true);
        ep.position.x = sgn * 0.112 - (sgn > 0 ? 0.003 : 0.003);
      }
      // 4) 严密固连在灯罩左侧端壁内的黄铜 E26 灯座 + 旋紧螺口灯泡（0 悬空！）+ 熏黑熔断灯丝态 + 真实柔和聚光灯
      cylinder(shadeG, brassMat, [-0.110, 0.006, 0.0], [-0.044, 0.006, 0.0], 0.017, 14);
      cylinder(shadeG, chromeMat, [-0.044, 0.006, 0.0], [-0.030, 0.006, 0.0], 0.014, 12); // E26 金属螺口
      const bulbMat = new T.MeshStandardMaterial({
        color: isDirty ? 0x625a52 : 0xf4eee0,
        emissive: 0xffd27a, emissiveIntensity: 0, roughness: 0.22,
        transparent: true, opacity: isDirty ? 0.68 : 0.80
      });
      ellipsoid(shadeG, bulbMat, 0.004, 0.006, 0.0, 0.036, 0.023, 0.023);
      // 灯泡内部可见灯丝柱（损毁熔断后可见断开的黑色钨丝）
      const filMat = new T.MeshStandardMaterial({ color: 0x1a1816, emissive: 0xff8828, emissiveIntensity: 0 });
      cylinder(shadeG, filMat, [-0.028, 0.006, 0], [-0.006, 0.012, 0], 0.0016, 6);
      if (isDirty) {
        // 熔断后歪斜断丝 + 灯泡顶部熏黑斑
        cylinder(shadeG, darkMat, [-0.004, 0.002, 0.003], [0.014, -0.005, -0.002], 0.0014, 6);
      } else {
        cylinder(shadeG, filMat, [-0.006, 0.012, 0], [0.010, 0.006, 0], 0.0016, 6);
      }
      // 珠链开关直接从灯座底部的黄铜出线孔垂下（0 悬空、0 穿支架！）
      const chainG = group(shadeG, -0.068, -0.010, 0.0, 'banker_chain');
      chainG.userData.noCollide = true;
      raDynParts.push(chainG);
      cylinder(chainG, brassMat, [0, -0.088, 0], [0, 0.004, 0], 0.0018, 6);
      for (let b = 0; b < 6; b++) {
        const bd = mesh(new T.SphereGeometry(0.0032, 6, 6), brassMat, chainG, false, true);
        bd.position.set(0, -0.074 + b * 0.012, 0);
      }
      ellipsoid(chainG, brassMat, 0, -0.092, 0, 0.0065, 0.010, 0.0065);

      const blSpark = HKP.createSparkFx(shadeG, 0.002, 0.004, 0.0);
      // 真实物理衰减(decay=2)柔和桌面聚光灯，绝不爆白地面！
      const blSpot = HKProps.createManagedSpotLight(0xffd27a, 0, 2.4, Math.PI * 0.34, 0.88, 2.0);
      blSpot.position.set(0, -0.012, 0.0);
      const blTgt = new T.Object3D(); blTgt.position.set(0, -0.55, 0.04); shadeG.add(blTgt);
      blSpot.target = blTgt; shadeG.add(blSpot);

      let pullT = 0, flkT = 0;
      HKP.attachElectronicFX(root, {
        id: 'bankerLamp', label: '黄铜拉链台灯开关',
        onTrigger(api) {
          pullT = 0.26;
          if (!isDirty) {
            if (api.state === 'on') { api.state = 'idle'; api.statusText = '拉链关灯'; api.audioHint = 'lamp_chain_off'; }
            else { api.state = 'on'; api.statusText = '拉链开灯（真实柔和暖黄聚光照亮桌面）'; api.audioHint = 'lamp_chain_on'; }
          } else {
            if (api.clickCount === 1) { api.state = 'burnout'; flkT = 0.75; blSpark.burst(0.95); api.statusText = '钨丝强闪爆出火花，灯泡玻璃熏黑彻底熔断'; api.audioHint = 'lamp_spark_burnout'; }
            else { api.state = 'dead'; api.statusText = '灯泡已熏黑熔断（可见断丝），拉链保持清脆机械回弹'; api.audioHint = 'lamp_chain_dry'; }
          }
        },
        onReset() {
          bulbMat.color.setHex(isDirty ? 0x625a52 : 0xf4eee0);
          bulbMat.emissiveIntensity = 0; filMat.emissiveIntensity = 0; blSpot.intensity = 0;
          chainG.position.y = -0.010; pullT = 0; flkT = 0;
        },
        onUpdate(dt, api) {
          blSpark.update(dt);
          if (pullT > 0) { pullT = Math.max(0, pullT - dt); chainG.position.y = -0.010 - Math.sin((pullT / 0.26) * Math.PI) * 0.026; }
          if (api.state === 'on') {
            bulbMat.emissiveIntensity = 1.65; filMat.emissiveIntensity = 2.4;
            blSpot.intensity = 1.85;
          } else if (api.state === 'burnout') {
            flkT -= dt;
            const bOn = flkT > 0 ? (Math.sin(flkT * 55) > 0 ? 1.0 : 0.1) : 0;
            bulbMat.emissiveIntensity = bOn * 2.0; filMat.emissiveIntensity = bOn * 3.0;
            blSpot.intensity = bOn * 2.4;
            if (flkT <= 0) {
              bulbMat.color.setHex(0x282422); // 熔断后玻璃彻底发黑
              bulbMat.opacity = 0.86;
              api.state = 'dead';
            }
          } else {
            bulbMat.emissiveIntensity = 0; filMat.emissiveIntensity = 0; blSpot.intensity = 0;
          }
        }
      });
      colliders.push(
        HKP.colliderCylinder('lamp_base', [0, 0, 0], [0, 0.068, 0], 0.045, { radiusBottom: 0.108 }),
        ...HKP.colliderFromCurve([[0, 0.064, 0], [0, 0.19, -0.028], [0, 0.305, -0.015]], 0.018, { id: 'lamp_stem' }),
        HKP.colliderCapsule('lamp_arm_L', [0, 0.305, -0.015], [-0.122, 0.345, 0.024], 0.012),
        HKP.colliderCapsule('lamp_arm_R', [0, 0.305, -0.015], [ 0.122, 0.345, 0.024], 0.012),
        { id: 'lamp_shade', shape: 'obb', kind: 'solid', node: shadeG, center: [0, 0.028, 0], size: [0.252, 0.102, 0.150] }
      );
      HKP.snapToGround(root, 0);

    } else if (variant === 'wallClock') {
      // 昭和胡桃木一体式大摆钟（wall 挂载 z=0）：上部八角/圆顶表头 + 下部镂空玻璃摆箱 + 内部清晰可见啮合黄铜齿轮组 + 竖琴黄铜钟摆！
      // 1) 上部加高表头箱 + 下部一体式中空摆箱（严格计算净空：檐帽底 y=0.270 > 表圈顶 y=0.246，彻底 0 穿模！）
      const cabD = 0.112;
      // 整体实心背板（从底到顶贯通 y=-0.46..+0.28）
      rounded(bodyG, woodDark, 0, -0.09, 0.010, 0.34, 0.74, 0.020, 0.006);
      // 顶部雕花檐帽（底面 y=0.270，严密坐落在表头顶上，绝不穿插表圈！）
      rounded(bodyG, woodMat, 0, 0.288, cabD * 0.5, 0.42, 0.036, cabD + 0.024, 0.008);
      rounded(bodyG, woodDark, 0, 0.320, cabD * 0.48, 0.24, 0.030, cabD, 0.008);
      // 上部表头箱体（y = -0.01..+0.27，高 0.28m 完整包裹直径 0.25m 圆形表盘！）
      rounded(bodyG, woodMat, 0, 0.130, cabD * 0.5, 0.36, 0.28, cabD, 0.010);
      // 表头与摆箱间的装饰腰线隔板（底面即摆箱顶板 y=-0.022，钟摆与机芯架牢固锚固于此！）
      box(bodyG, woodDark, 0, -0.012, cabD * 0.5, 0.35, 0.020, cabD + 0.008, true);
      // 下部中空摆箱四壁（左右侧板 + 底板 + 雕花底饰，正面留玻璃视窗）
      box(bodyG, woodMat, -0.145, -0.225, cabD * 0.5, 0.032, 0.42, cabD, true);
      box(bodyG, woodMat,  0.145, -0.225, cabD * 0.5, 0.032, 0.42, cabD, true);
      rounded(bodyG, woodMat, 0, -0.448, cabD * 0.5, 0.36, 0.036, cabD + 0.020, 0.008);
      rounded(bodyG, woodDark, 0, -0.486, cabD * 0.45, 0.18, 0.034, cabD * 0.7, 0.008);
      // 摆箱正面木窗框（四框严密围合 + 透明玻璃门）
      box(bodyG, woodDark, 0, -0.032, cabD - 0.008, 0.28, 0.022, 0.016, false);
      box(bodyG, woodDark, 0, -0.422, cabD - 0.008, 0.28, 0.022, 0.016, false);
      box(bodyG, woodDark, -0.125, -0.227, cabD - 0.008, 0.024, 0.39, 0.016, false);
      box(bodyG, woodDark,  0.125, -0.227, cabD - 0.008, 0.024, 0.39, 0.016, false);
      const winPane = mesh(new T.PlaneGeometry(0.226, 0.370), glassMat, detailG, false, false);
      winPane.position.set(0, -0.227, cabD - 0.004);

      // 2) 上部圆形表盘（中心 y=0.130，外径 0.118 -> 顶 y=0.248 < 檐帽底 0.270，底 y=0.012 > 腰线顶 -0.002，四周留白工整！）
      const dialY = 0.130;
      torus(trimG, brassMat, 0, dialY, cabD + 0.004, 0.112, 0.008, 28);
      const clockMat = HKP.makePrintMat(`wall_clock_v3_${isDirty ? 1 : 0}`, 256, 256, (g, w, h) => {
        g.fillStyle = isDirty ? '#bfb594' : '#f4eee0'; g.fillRect(0, 0, w, h);
        const cx = 128, cy = 128;
        g.strokeStyle = '#383028'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 118, 0, TAU); g.stroke();
        for (let m = 0; m < 60; m++) {
          const a = (m / 60) * TAU;
          const r0 = m % 5 === 0 ? 104 : 110;
          g.strokeStyle = '#2c2620'; g.lineWidth = m % 5 === 0 ? 3 : 1.5;
          g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116); g.stroke();
        }
        g.fillStyle = '#221e1a'; g.font = 'bold 24px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 1; i <= 12; i++) {
          const a = (i / 12) * TAU - Math.PI * 0.5;
          g.fillText(String(i), cx + Math.cos(a) * 86, cy + Math.sin(a) * 86);
        }
        g.fillStyle = '#5a4e3c'; g.font = 'bold 11px sans-serif'; g.fillText('HIKARIZAKA', cx, cy + 44);
        if (isDirty) {
          g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(58, 68); g.lineTo(148, 128); g.lineTo(208, 195); g.stroke();
        }
      }, { noSnow: true });
      const face = mesh(new T.CircleGeometry(0.109, 28), clockMat, detailG, false, true);
      face.position.set(0, dialY, cabD + 0.002);
      const hPiv = group(trimG, 0, dialY, cabD + 0.008); box(hPiv, darkMat, 0, 0.028, 0, 0.009, 0.066, 0.004, false); hPiv.rotation.z = -2.1;
      const mPiv = group(trimG, 0, dialY, cabD + 0.012); box(mPiv, darkMat, 0, 0.042, 0, 0.006, 0.094, 0.004, false); mPiv.rotation.z = -1.0;
      const sPiv = group(trimG, 0, dialY, cabD + 0.016); box(sPiv, redMat,  0, 0.044, 0, 0.0028, 0.098, 0.003, false); sPiv.rotation.z = 2.4;
      cylinder(trimG, brassMat, [0, dialY, cabD + 0.002], [0, dialY, cabD + 0.020], 0.008, 10);

      // 3) 摆箱上部清晰可见的啮合黄铜机械齿轮组（大主轮 + 小擒纵轮，实时啮合转动 / 损毁时肉眼可见反复卡齿抽搐！）
      const makeGear = (parentG, gx, gy, gz, rad, teeth, mat) => {
        const gg = group(parentG, gx, gy, gz);
        torus(gg, mat, 0, 0, 0, rad * 0.78, rad * 0.14, 16);
        cylinder(gg, mat, [0, 0, -0.005], [0, 0, 0.005], rad * 0.28, 10);
        for (let k = 0; k < 4; k++) {
          const sp = box(gg, mat, 0, 0, 0, rad * 1.5, rad * 0.14, 0.005, false);
          sp.rotation.z = (k / 4) * Math.PI;
        }
        for (let t = 0; t < teeth; t++) {
          const a = (t / teeth) * TAU;
          const tb = box(gg, mat, Math.cos(a) * rad, Math.sin(a) * rad, 0, rad * 0.24, rad * 0.18, 0.007, false);
          tb.rotation.z = a;
        }
        return gg;
      };
      // 实心黄铜机芯安装背板（牢固贴在箱体背板 z=0.020，并伸出钢轴固定两个齿轮，彻底消除齿轮悬空！）
      box(bodyG, brassMat, 0, -0.105, 0.024, 0.165, 0.120, 0.008, false);
      cylinder(bodyG, steelMat, [-0.038, -0.105, 0.024], [-0.038, -0.105, 0.046], 0.006, 8);
      cylinder(bodyG, steelMat, [ 0.036, -0.105, 0.024], [ 0.036, -0.105, 0.046], 0.006, 8);
      const gearA = makeGear(trimG, -0.038, -0.105, 0.040, 0.042, 12, brassMat);
      const gearB = makeGear(trimG,  0.036, -0.105, 0.040, 0.030, 9, isDirty ? steelMat : chromeMat);

      // 4) 摆箱内黄铜竖琴大钟摆（挂簧座牢固锚固于摆箱顶板 y=-0.022，摆杆在 z=0.074 严格位于齿轮 z=0.040 前方 34mm，0 悬空 0 穿模！）
      box(bodyG, brassMat, 0, -0.026, 0.074, 0.028, 0.014, 0.018, false);
      const pendPiv = group(trimG, 0, -0.030, 0.074, 'clock_pendulum');
      cylinder(pendPiv, brassMat, [-0.008, -0.275, 0], [-0.004, 0.004, 0], 0.0032, 6);
      cylinder(pendPiv, brassMat, [ 0.008, -0.275, 0], [ 0.004, 0.004, 0], 0.0032, 6);
      cylinder(pendPiv, brassMat, [0, -0.300, -0.009], [0, -0.300, 0.009], 0.044, 20);
      torus(pendPiv, chromeMat, 0, -0.300, 0.009, 0.040, 0.0035, 18);
      raDynParts.push(hPiv, mPiv, sPiv, gearA, gearB, pendPiv);

      let clkT = 0, secAcc = 0, dampAmp = 0, jamT = 0;
      HKP.attachElectronicFX(root, {
        id: 'wallClock', label: '大摆钟走时/齿轮卡滞',
        onTrigger(api) {
          if (!isDirty) {
            if (api.state === 'running') { api.state = 'idle'; api.statusText = '大摆钟暂停'; api.audioHint = 'clock_stop'; }
            else { api.state = 'running'; api.statusText = '正常走时（钟摆摆动 + 内部双黄铜齿轮啮合步进 + 秒针走时）'; api.audioHint = 'clock_tick_loop'; }
          } else {
            api.state = 'pushed'; dampAmp = 0.24; jamT = 2.2;
            api.statusText = `手动轻推钟摆（第 ${api.clickCount} 次）：内部齿轮反复卡齿顿挫 2 秒后彻底卡死停摆`;
            api.audioHint = 'clock_stutter_stop';
          }
        },
        onReset() { pendPiv.rotation.z = 0; sPiv.rotation.z = 2.4; gearA.rotation.z = 0; gearB.rotation.z = 0; dampAmp = 0; jamT = 0; },
        onUpdate(dt, api) {
          clkT += dt;
          if (api.state === 'running') {
            pendPiv.rotation.z = Math.sin(clkT * Math.PI * 2) * 0.22;
            gearA.rotation.z -= dt * 0.9;
            gearB.rotation.z += dt * 1.2;
            secAcc += dt;
            if (secAcc >= 1.0) { secAcc -= 1.0; sPiv.rotation.z -= TAU / 60; mPiv.rotation.z -= TAU / 3600; }
          } else if (api.state === 'pushed') {
            jamT = Math.max(0, jamT - dt);
            dampAmp *= Math.exp(-dt * 1.1);
            pendPiv.rotation.z = Math.sin(clkT * Math.PI * 2.2) * dampAmp;
            // 肉眼清晰可见的“齿轮卡齿抽搐回弹”效果！
            const stutter = Math.sin(clkT * 26) * 0.18 * (jamT / 2.2);
            gearA.rotation.z = stutter;
            gearB.rotation.z = -stutter * 1.35;
            if (jamT > 0.4) {
              secAcc += dt;
              if (secAcc >= 0.45) { secAcc = 0; sPiv.rotation.z -= (TAU / 60) * 0.4; }
            } else if (jamT <= 0) {
              pendPiv.rotation.z = 0;
              api.state = 'stalled';
            }
          }
        }
      });
      colliders.push(
        { id: 'clock_head', shape: 'obb', kind: 'solid', center: [0, 0.155, cabD * 0.54], size: [0.422, 0.365, cabD + 0.036] },
        { id: 'clock_back', shape: 'obb', kind: 'hollow_wall', center: [0, -0.23, 0.014], size: [0.345, 0.48, 0.026] },
        { id: 'clock_side_L', shape: 'obb', kind: 'hollow_wall', center: [-0.145, -0.225, cabD * 0.5], size: [0.036, 0.42, cabD] },
        { id: 'clock_side_R', shape: 'obb', kind: 'hollow_wall', center: [ 0.145, -0.225, cabD * 0.5], size: [0.036, 0.42, cabD] },
        { id: 'clock_bottom', shape: 'obb', kind: 'hollow_wall', center: [0, -0.466, cabD * 0.5], size: [0.362, 0.078, cabD + 0.022] },
        { id: 'clock_glass_front', shape: 'obb', kind: 'hollow_wall', center: [0, -0.227, cabD - 0.006], size: [0.285, 0.412, 0.018] },
        HKP.colliderCapsule('clock_pend_rod', [0, 0, 0], [0, -0.28, 0], 0.012, { node: pendPiv }),
        HKP.colliderCylinder('clock_pend_bob', [0, -0.300, -0.012], [0, -0.300, 0.012], 0.046, { node: pendPiv })
      );
      HKP.snapToWall(root, 0);

    } else if (variant === 'pendantLamp') {
      // 昭和搪瓷双壁厚伞形吊灯（ceiling 挂载 maxY=0）：无拉绳！配独立昭和胶木拨动开关盒 + 吊线与灯罩统一挂在天花板枢轴一起摆动 + decay=2 柔和聚光！
      const canopyPts = [
        new T.Vector2(0.068, 0.000), new T.Vector2(0.068, -0.010),
        new T.Vector2(0.054, -0.034), new T.Vector2(0.018, -0.044), new T.Vector2(0.008, -0.044),
      ];
      mesh(new T.LatheGeometry(canopyPts, 18), whiteEnamel, trimG, true, true);

      // 统一单摆枢轴 hangPivot 位于吸顶底座出线口 (0, -0.040, 0)：吊线 + 黄铜灯颈 + 双壁灯罩 + 灯泡 + 聚光灯全部作为子节点整体摆动！
      const hangPivot = group(bodyG, 0, -0.040, 0, 'pendant_hangPivot');
      const pCordM = cylinder(hangPivot, darkMat, [0, -0.480, 0], [0, 0.004, 0], 0.0055, 8);
      pCordM.userData.noCollide = true;
      cylinder(hangPivot, brassMat, [0, -0.545, 0], [0, -0.475, 0], 0.024, 14);
      cylinder(hangPivot, brassMat, [0, -0.555, 0], [0, -0.535, 0], 0.036, 16);
      const outerShadePts = [
        new T.Vector2(0.032, -0.554), new T.Vector2(0.070, -0.564),
        new T.Vector2(0.152, -0.598), new T.Vector2(0.222, -0.636),
        new T.Vector2(0.232, -0.634), new T.Vector2(0.228, -0.628),
        new T.Vector2(0.158, -0.590), new T.Vector2(0.075, -0.556),
        new T.Vector2(0.034, -0.545),
      ];
      mesh(new T.LatheGeometry(outerShadePts, 24), greenShadeMat, hangPivot, true, true);
      const pInnerMat = HKP.cloneToonMaterial(whiteEnamel);
      pInnerMat.emissive = new T.Color(0xffc864); pInnerMat.emissiveIntensity = 0;
      const innerReflectPts = [
        new T.Vector2(0.220, -0.635), new T.Vector2(0.152, -0.600),
        new T.Vector2(0.072, -0.566), new T.Vector2(0.034, -0.556),
      ];
      mesh(new T.LatheGeometry(innerReflectPts, 22), pInnerMat, hangPivot, false, true);
      cylinder(hangPivot, whiteEnamel, [0, -0.598, 0], [0, -0.554, 0], 0.021, 12);
      const pBulbMat = new T.MeshStandardMaterial({
        color: isDirty ? 0x58524a : 0xf4eee0, emissive: 0xffcc6e, emissiveIntensity: 0,
        roughness: 0.25, transparent: true, opacity: 0.82
      });
      ellipsoid(hangPivot, pBulbMat, 0, -0.632, 0, 0.034, 0.044, 0.034);

      const plSpot = HKProps.createManagedSpotLight(0xffcf78, 0, 3.4, Math.PI * 0.30, 0.88, 2.0);
      plSpot.position.set(0, -0.64, 0);
      plSpot.userData.lightPriority = 2;
      const plTgt = new T.Object3D(); plTgt.position.set(0, -3.5, 0); hangPivot.add(plTgt);
      plSpot.target = plTgt; hangPivot.add(plSpot);

      // 配套独立昭和胶木墙壁拨动开关盒（绑定控制吊灯通断；大场景居中吊装可传 noWallSwitch:true 隐藏独立墙盒避免空中悬空！）
      const swBoxG = group(detailG, 0.38, -0.46, -0.18, 'pendant_wallSwitch');
      rounded(swBoxG, bakeliteMat, 0, 0, 0, 0.078, 0.118, 0.024, 0.006);
      rounded(swBoxG, whiteEnamel, 0, 0, 0.013, 0.056, 0.092, 0.008, 0.003);
      const swLever = group(swBoxG, 0, 0, 0.019, 'pendant_switchLever');
      rounded(swLever, bakeliteMat, 0, 0.008, 0.010, 0.018, 0.030, 0.018, 0.004);
      swLever.rotation.x = 0.42; // 默认拨下（关）
      raDynParts.push(hangPivot, swLever);
      // 吸顶走线到开关盒的细明装护套线（柔性电线不做刚体碰撞）
      const swWire1 = cylinder(trimG, darkMat, [0.04, -0.02, -0.02], [0.38, -0.02, -0.18], 0.0038, 6);
      const swWire2 = cylinder(trimG, darkMat, [0.38, -0.02, -0.18], [0.38, -0.40, -0.18], 0.0038, 6);
      swWire1.userData.noCollide = true; swWire2.userData.noCollide = true;
      if (opts.noWallSwitch) { swBoxG.visible = false; swWire1.visible = false; swWire2.visible = false; }

      let swayAmp = 0, swayT = 0, pFlash = 0, swTargetX = 0.42;
      HKP.attachElectronicFX(root, {
        id: 'pendantLamp', label: '吊灯独立胶木墙壁开关',
        onTrigger(api) {
          swayAmp = Math.min(0.18, swayAmp + 0.09);
          if (!isDirty) {
            if (api.state === 'on') { api.state = 'idle'; swTargetX = 0.42; api.statusText = '拨下墙壁开关：关灯'; api.audioHint = 'wall_switch_off'; }
            else { api.state = 'on'; swTargetX = -0.42; api.statusText = '拨上墙壁开关：暖黄聚光亮起（吊线连同灯罩整体微摆）'; api.audioHint = 'wall_switch_on'; }
          } else {
            swTargetX = -swTargetX;
            if (api.clickCount === 1) { api.state = 'flash'; pFlash = 0.35; api.statusText = '拨动开关：钨丝微弱红光一闪即灭（灯泡已烧黑熔断）'; api.audioHint = 'pendant_filament_pop'; }
            else { api.state = 'dead'; api.statusText = `开关机械咔哒拨动（第 ${api.clickCount} 次），吊线连同灯罩整体摆动`; api.audioHint = 'wall_switch_dry'; }
          }
        },
        onReset() {
          pBulbMat.color.setHex(isDirty ? 0x58524a : 0xf4eee0);
          pBulbMat.emissiveIntensity = 0; plSpot.intensity = 0; pInnerMat.emissiveIntensity = 0;
          hangPivot.rotation.set(0, 0, 0); swLever.rotation.x = 0.42; swTargetX = 0.42; swayAmp = 0; pFlash = 0;
        },
        onUpdate(dt, api) {
          swayT += dt;
          swLever.rotation.x += (swTargetX - swLever.rotation.x) * Math.min(1, dt * 16);
          if (swayAmp > 0.002) {
            swayAmp *= Math.exp(-dt * 1.15);
            hangPivot.rotation.z = Math.sin(swayT * 4.2) * swayAmp;
          } else {
            hangPivot.rotation.z *= Math.max(0, 1 - dt * 6);
          }
          if (api.state === 'on') {
            pBulbMat.emissive.setHex(0xffcc6e); pBulbMat.emissiveIntensity = 1.85;
            plSpot.color.setHex(0xffcf78); plSpot.intensity = 5.8; pInnerMat.emissiveIntensity = 0.45;
          } else if (api.state === 'flash') {
            pFlash -= dt;
            const f = pFlash > 0 ? (pFlash / 0.35) : 0;
            pBulbMat.emissive.setHex(0xff5a2a); pBulbMat.emissiveIntensity = 1.4 * f;
            plSpot.color.setHex(0xff6830); plSpot.intensity = 2.6 * f; pInnerMat.emissiveIntensity = 0.35 * f;
            if (pFlash <= 0) { pBulbMat.color.setHex(0x282422); api.state = 'dead'; }
          } else {
            pBulbMat.emissiveIntensity = 0; plSpot.intensity = 0; pInnerMat.emissiveIntensity = 0;
          }
        }
      });
      colliders.push(
        HKP.colliderCylinder('pendant_canopy', [0, -0.044, 0], [0, 0, 0], 0.068, { radiusBottom: 0.024 }),
        HKP.colliderCylinder('pendant_neck', [0, -0.555, 0], [0, -0.475, 0], 0.032, { node: hangPivot }),
        HKP.colliderCylinder('pendant_shade', [0, -0.642, 0], [0, -0.545, 0], 0.046, { radiusBottom: 0.234, node: hangPivot }),
        HKP.colliderSphere('pendant_bulb', [0, -0.632, 0], 0.045, { node: hangPivot })
      );
      if (!opts.noWallSwitch) {
        colliders.push({ id: 'wall_switch_box', shape: 'obb', kind: 'solid', node: swBoxG, center: [0, 0, 0.010], size: [0.082, 0.122, 0.048] });
      }
      HKP.snapToCeiling(root, 0);

    } else if (variant === 'crtTV') {
      // 昭和胡桃木壳显像管电视（彻底重做：统一 tvRig 整机联动摇晃 + 真 4:3 微凸曲面高精 CRT 显像管 1:1 严密嵌框 + 256×192 动态扫描线贴图！）
      const tvRig = group(bodyG, 0, 0, 0, 'crt_wholeRig');
      for (const fx of [-0.22, 0.22]) for (const fz of [-0.14, 0.14]) {
        cylinder(tvRig, woodDark, [fx * 1.08, 0, fz * 1.08], [fx, 0.055, fz], 0.017, 10);
        cylinder(tvRig, brassMat, [fx * 1.08, 0, fz * 1.08], [fx * 1.05, 0.018, fz * 1.05], 0.018, 10);
      }
      rounded(tvRig, woodMat, 0, 0.265, 0, 0.56, 0.43, 0.36, 0.020);
      rounded(tvRig, darkMat, -0.04, 0.265, -0.205, 0.32, 0.26, 0.09, 0.028);

      // 左侧内凹深黑电视外框（四边独立厚框条严密围合 4:3 屏幕窗口，0 漏缝、0 歪斜！）
      const scX = -0.068, scY = 0.265, scW = 0.336, scH = 0.256, scZ = 0.178;
      box(tvRig, darkMat, scX, scY, scZ - 0.006, scW + 0.044, scH + 0.044, 0.012, false); // 深黑底衬
      box(tvRig, darkMat, scX, scY + scH * 0.5 + 0.014, scZ + 0.008, scW + 0.048, 0.028, 0.024, true); // 上框
      box(tvRig, darkMat, scX, scY - scH * 0.5 - 0.014, scZ + 0.008, scW + 0.048, 0.028, 0.024, true); // 下框
      box(tvRig, darkMat, scX - scW * 0.5 - 0.014, scY, scZ + 0.008, 0.028, scH + 0.004, 0.024, true); // 左框
      box(tvRig, darkMat, scX + scW * 0.5 + 0.014, scY, scZ + 0.008, 0.028, scH + 0.004, 0.024, true); // 右框
      // 内沿银色装饰细框
      box(tvRig, chromeMat, scX, scY + scH * 0.5 + 0.002, scZ + 0.020, scW + 0.008, 0.005, 0.004, false);
      box(tvRig, chromeMat, scX, scY - scH * 0.5 - 0.002, scZ + 0.020, scW + 0.008, 0.005, 0.004, false);

      // 真 4:3 枕形微凸曲面 CRT 显像管玻璃（16×12 平滑网格顶点微凸，与动态 CanvasTexture 1:1 严密贴合，彻底告别丑陋椭圆球与错位贴片！）
      const crtGeo = new T.PlaneGeometry(scW, scH, 16, 12);
      const posAttr = crtGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const nx = posAttr.getX(i) / (scW * 0.5);
        const ny = posAttr.getY(i) / (scH * 0.5);
        const bulge = Math.max(0, Math.cos(nx * Math.PI * 0.48) * Math.cos(ny * Math.PI * 0.48)) * 0.022;
        posAttr.setZ(i, bulge);
      }
      crtGeo.computeVertexNormals();

      const tvCvs = document.createElement('canvas'); tvCvs.width = 256; tvCvs.height = 192;
      const tvCtx = tvCvs.getContext('2d');
      const tvTex = new T.CanvasTexture(tvCvs);
      const tvScreenMat = new T.MeshStandardMaterial({
        map: tvTex, emissiveMap: tvTex, emissive: 0xffffff, emissiveIntensity: 0.0,
        roughness: 0.16, metalness: 0.08
      });
      const tvScreen = mesh(crtGeo, tvScreenMat, tvRig, false, true);
      tvScreen.position.set(scX, scY, scZ + 0.001);

      const drawTvFrame = (mode) => {
        if (mode === 'off') {
          const gr = tvCtx.createRadialGradient(110, 76, 12, 128, 96, 150);
          gr.addColorStop(0, isDirty ? '#343c38' : '#2c3d3c');
          gr.addColorStop(1, '#121818');
          tvCtx.fillStyle = gr; tvCtx.fillRect(0, 0, 256, 192);
          // 柔和玻璃斜反光高光
          tvCtx.fillStyle = 'rgba(220,240,245,0.08)';
          tvCtx.beginPath(); tvCtx.ellipse(84, 58, 52, 22, -0.35, 0, TAU); tvCtx.fill();
        } else if (mode === 'line') {
          tvCtx.fillStyle = '#080c0e'; tvCtx.fillRect(0, 0, 256, 192);
          tvCtx.fillStyle = 'rgba(180,245,255,0.35)'; tvCtx.fillRect(8, 90, 240, 12);
          tvCtx.fillStyle = '#ffffff'; tvCtx.fillRect(10, 94, 236, 4);
        } else if (mode === 'snow') {
          tvCtx.fillStyle = '#12181c'; tvCtx.fillRect(0, 0, 256, 192);
          for (let y = 0; y < 192; y += 4) {
            for (let x = 0; x < 256; x += 6) {
              const v = 35 + Math.floor(Math.random() * 200);
              tvCtx.fillStyle = `rgb(${v},${v + 6},${v + 12})`;
              tvCtx.fillRect(x, y, 6, 3);
            }
          }
        } else if (mode === 'testcard') {
          const bars = ['#e6e6e6', '#e8d840', '#40d8e0', '#44c854', '#d848c8', '#d84038', '#3858d8'];
          const bw = 256 / bars.length;
          bars.forEach((col, i) => { tvCtx.fillStyle = col; tvCtx.fillRect(i * bw, 0, bw + 1, 134); });
          tvCtx.fillStyle = '#18222a'; tvCtx.fillRect(0, 134, 256, 58);
          tvCtx.strokeStyle = 'rgba(255,255,255,0.85)'; tvCtx.lineWidth = 3;
          tvCtx.beginPath(); tvCtx.arc(128, 92, 46, 0, TAU); tvCtx.stroke();
          tvCtx.fillStyle = 'rgba(16,24,30,0.86)'; tvCtx.fillRect(58, 78, 140, 28);
          tvCtx.fillStyle = '#f2f8ff'; tvCtx.font = 'bold 18px monospace'; tvCtx.textAlign = 'center';
          tvCtx.fillText('HIKARI CH-4', 128, 98);
          // 细腻 CRT 横向扫描线
          tvCtx.fillStyle = 'rgba(0,0,0,0.18)';
          for (let y = 0; y < 192; y += 4) tvCtx.fillRect(0, y, 256, 1);
        }
        tvTex.needsUpdate = true;
      };
      drawTvFrame('off');

      // 右侧拉丝铝控制面板 + 旋钮 + 指示灯 + 喇叭格栅 + 兔耳天线全部归属 tvRig（拍打时 100% 同步整机晃动！）
      rounded(tvRig, steelMat, 0.198, 0.265, 0.178, 0.112, 0.32, 0.014, 0.004);
      const chKnobs = [];
      for (const ky of [0.355, 0.275]) {
        const kg = group(tvRig, 0.198, ky, 0.184);
        cylinder(kg, darkMat, [0, 0, 0], [0, 0, 0.014], 0.028, 14);
        cylinder(kg, chromeMat, [0, 0, 0.012], [0, 0, 0.030], 0.019, 12);
        box(kg, darkMat, 0, 0, 0.031, 0.006, 0.028, 0.004, false);
        chKnobs.push(kg);
      }
      raDynParts.push(tvRig);
      // Only the upper channel knob actually rotates; the lower one is fixed trim and
      // can merge with the tvRig shell instead of holding its own guard context.
      raDynParts.push(chKnobs[0]);
      cylinder(tvRig, chromeMat, [0.180, 0.215, 0.184], [0.180, 0.215, 0.204], 0.011, 10);
      const ledMat = new T.MeshStandardMaterial({ color: 0x701818, emissive: 0xff2820, emissiveIntensity: 0 });
      cylinder(tvRig, ledMat, [0.222, 0.215, 0.184], [0.222, 0.215, 0.194], 0.006, 8);
      for (let i = 0; i < 6; i++) box(tvRig, darkMat, 0.198, 0.122 + i * 0.014, 0.186, 0.088, 0.005, 0.004, false);
      rounded(tvRig, darkMat, 0, 0.488, -0.02, 0.075, 0.024, 0.055, 0.006);
      for (const sgn of [-1, 1]) {
        cylinder(tvRig, chromeMat, [sgn * 0.015, 0.495, -0.02], [sgn * 0.22, 0.77, -0.05], 0.0045, 8);
        const tip = mesh(new T.SphereGeometry(0.008, 8, 8), chromeMat, tvRig, false, true);
        tip.position.set(sgn * 0.22, 0.77, -0.05);
      }
      // 正面定向 SpotLight（仅从 CRT 屏幕向前方投射柔和荧光，背面机壳严格零漏光！）
      const tvLightTarget = new T.Object3D();
      tvLightTarget.position.set(-0.06, 0.08, 1.55);
      tvRig.add(tvLightTarget);
      const tvLight = HKProps.createManagedSpotLight(0x88c8ff, 0, 3.0, Math.PI * 0.42, 0.90, 2.0);
      tvLight.position.set(-0.06, 0.26, 0.24);
      tvLight.target = tvLightTarget;
      tvRig.add(tvLight);

      let tvT = 0, tvSlap = 0, tvTick = 0, tvKnobTarget = 0;
      HKP.attachElectronicFX(root, {
        id: 'crtTV', label: 'CRT 电视电源/拍打修屏',
        onTrigger(api) {
          tvKnobTarget += 0.55;
          if (!isDirty) {
            if (api.state === 'on') { api.state = 'idle'; drawTvFrame('off'); api.statusText = '关闭电视'; api.audioHint = 'tv_power_off'; }
            else { api.state = 'on'; drawTvFrame('testcard'); api.statusText = '开机播放（4:3 曲面彩条测试卡 + 柔和屏光）'; api.audioHint = 'tv_hum_on'; }
          } else {
            if (api.clickCount === 1) { api.state = 'collapse'; tvT = 0.75; drawTvFrame('line'); api.statusText = '高压故障：白亮线闪现 0.75 秒后塌缩黑屏'; api.audioHint = 'tv_collapse_zap'; }
            else if (api.clickCount === 2) { api.state = 'slapfix'; tvT = 2.5; tvSlap = 0.30; drawTvFrame('snow'); api.statusText = '昭和拍打修电视：整机震动，雪花屏强行亮起 2.5 秒后熄灭'; api.audioHint = 'tv_slap_snow'; }
            else { api.state = 'dead'; tvSlap = 0.24; drawTvFrame('off'); api.statusText = '显像管彻底报废，拍打仅引发整机发闷震动'; api.audioHint = 'tv_dead_thud'; }
          }
        },
        onReset() { drawTvFrame('off'); tvScreenMat.emissiveIntensity = 0; ledMat.emissiveIntensity = 0; tvLight.intensity = 0; tvRig.rotation.z = 0; tvT = 0; tvSlap = 0; tvKnobTarget = 0; chKnobs[0].rotation.z = 0; },
        onUpdate(dt, api) {
          tvTick += dt;
          chKnobs[0].rotation.z += (tvKnobTarget - chKnobs[0].rotation.z) * Math.min(1, dt * 12);
          if (tvSlap > 0) { tvSlap = Math.max(0, tvSlap - dt); tvRig.rotation.z = Math.sin(tvSlap * 44) * 0.042 * (tvSlap / 0.30); }
          else { tvRig.rotation.z = 0; }
          if (api.state === 'on') {
            tvScreenMat.emissiveIntensity = 0.92; ledMat.emissiveIntensity = 1.6; tvLight.color.setHex(0x88c8ff); tvLight.intensity = 2.2;
          } else if (api.state === 'collapse') {
            tvT -= dt;
            const k = tvT > 0 ? (tvT / 0.75) : 0;
            tvScreenMat.emissiveIntensity = 1.15 * k; ledMat.emissiveIntensity = 1.4 * k;
            tvLight.color.setHex(0xd8f4ff); tvLight.intensity = 2.8 * k;
            if (tvT <= 0) { drawTvFrame('off'); tvScreenMat.emissiveIntensity = 0; ledMat.emissiveIntensity = 0; tvLight.intensity = 0; api.state = 'dead'; }
          } else if (api.state === 'slapfix') {
            tvT -= dt;
            tvScreenMat.emissiveIntensity = tvT > 0 ? (0.72 + Math.random() * 0.25) : 0; ledMat.emissiveIntensity = tvT > 0 ? 1.2 : 0;
            tvLight.color.setHex(0xb8dcff); tvLight.intensity = tvT > 0 ? (0.85 + Math.random() * 0.45) : 0;
            if (tvTick > 0.07) { tvTick = 0; drawTvFrame('snow'); }
            if (tvT <= 0) { drawTvFrame('off'); tvScreenMat.emissiveIntensity = 0; ledMat.emissiveIntensity = 0; tvLight.intensity = 0; api.state = 'dead'; }
          } else {
            tvScreenMat.emissiveIntensity = 0; ledMat.emissiveIntensity = 0; tvLight.intensity = 0;
          }
        }
      });
      colliders.push(
        { id: 'tv_cabinet', shape: 'obb', kind: 'solid', node: tvRig, center: [0, 0.265, 0.010], size: [0.568, 0.436, 0.400] },
        { id: 'tv_neck', shape: 'obb', kind: 'solid', node: tvRig, center: [-0.04, 0.265, -0.205], size: [0.325, 0.265, 0.095] },
        { id: 'tv_ant_base', shape: 'obb', kind: 'solid', node: tvRig, center: [0, 0.488, -0.02], size: [0.078, 0.028, 0.058] },
        HKP.colliderCapsule('tv_ant_L', [-0.015, 0.495, -0.02], [-0.22, 0.77, -0.05], 0.010, { node: tvRig }),
        HKP.colliderCapsule('tv_ant_R', [ 0.015, 0.495, -0.02], [ 0.22, 0.77, -0.05], 0.010, { node: tvRig })
      );
      for (const fx of [-0.22, 0.22]) for (const fz of [-0.14, 0.14]) {
        colliders.push(HKP.colliderCapsule(`tv_foot_${fx < 0 ? 'L' : 'R'}_${fz < 0 ? 'B' : 'F'}`, [fx * 1.08, 0, fz * 1.08], [fx, 0.055, fz], 0.020, { node: tvRig }));
      }
      HKP.snapToGround(root, 0);

    } else if (variant === 'deskFan') {
      // 昭和铸铁蓝色扇叶铁网台扇（阶梯底座 + 4色钢琴键 + 子弹头电机壳 + 4片扭转透明蓝叶 + 前后双层密集防糊雪保护网罩）
      const fanBodyMat = HKP.makeWeatheredMat(0x88a4a8, { seed: 856, weathering: effW, style: 'paint', noSnow: true });
      rounded(bodyG, fanBodyMat, 0, 0.024, 0, 0.22, 0.048, 0.26, 0.016);
      rounded(bodyG, fanBodyMat, 0, 0.052, -0.02, 0.17, 0.028, 0.18, 0.012);
      // 4 档可按下钢琴键式开关（灰停/1/2/3档）：one InstancedMesh with per-key colour +
      // matrix, so the four moving keys cost a single draw call.
      const keyCols = [0xd8d4c8, 0x84b8d4, 0x4c8eb8, 0x265e8c];
      const fanKeyMat = HKP.makeWeatheredMat(0xffffff, { seed: 860, weathering: effW * 0.4, style: 'plastic', noSnow: true });
      const fanKeyIM = new T.InstancedMesh(new T.BoxGeometry(0.026, 0.018, 0.032), fanKeyMat, 4);
      fanKeyIM.name = 'fan_keys';
      fanKeyIM.frustumCulled = false;
      fanKeyIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
      trimG.add(fanKeyIM);
      const _fanKeyX = [-0.054, -0.018, 0.018, 0.054];
      const _fkM = new T.Matrix4(), _fkQ = new T.Quaternion(), _fkP = new T.Vector3(), _fkS = new T.Vector3(1, 1, 1), _fkColor = new T.Color();
      for (let i = 0; i < 4; i++) {
        _fkP.set(_fanKeyX[i], 0.054, 0.088); _fkM.compose(_fkP, _fkQ, _fkS);
        fanKeyIM.setMatrixAt(i, _fkM);
        fanKeyIM.setColorAt(i, _fkColor.setHex(keyCols[i]));
      }
      fanKeyIM.instanceMatrix.needsUpdate = true;
      if (fanKeyIM.instanceColor) fanKeyIM.instanceColor.needsUpdate = true;
      cylinder(bodyG, fanBodyMat, [0, 0.062, -0.035], [0, 0.275, -0.048], 0.018, 12);
      cylinder(trimG, chromeMat, [-0.026, 0.285, -0.045], [0.026, 0.285, -0.045], 0.014, 10);
      // 可左右摇头的机头总成 headG（电机壳 + 扇叶 + 双层护网整体同步摇头！）
      const headG = group(detailG, 0, 0.345, -0.045, 'fan_oscHead');
      const motorPts = [
        new T.Vector2(0.001, -0.105), new T.Vector2(0.034, -0.098),
        new T.Vector2(0.054, -0.065), new T.Vector2(0.058, 0.005),
        new T.Vector2(0.048, 0.038), new T.Vector2(0.012, 0.038),
      ];
      const motorGeo = new T.LatheGeometry(motorPts, 18); motorGeo.rotateX(Math.PI * 0.5);
      const mMesh = mesh(motorGeo, fanBodyMat, headG, true, true); mMesh.position.set(0, 0, 0.025);
      cylinder(headG, darkMat, [0, 0.053, -0.010], [0, 0.083, -0.010], 0.008, 8);
      const fg = group(headG, 0, 0, 0.097, 'fan_blades');
      ellipsoid(headG, chromeMat, 0, 0, 0.111, 0.026, 0.026, 0.022);
      for (let i = 0; i < 4; i++) {
        const bl = group(fg, 0, 0, 0); bl.rotation.z = (i / 4) * TAU + 0.35;
        const bMesh = rounded(bl, bluePlasMat, 0.080, 0.012, 0, 0.132, 0.078, 0.007, 0.018);
        bMesh.rotation.x = 0.36;
      }
      torus(headG, chromeMat, 0, 0, 0.097, 0.178, 0.0065, 28);
      torus(headG, chromeMat, 0, 0, 0.125, 0.125, 0.0040, 24);
      torus(headG, chromeMat, 0, 0, 0.133, 0.068, 0.0035, 20);
      torus(headG, chromeMat, 0, 0, 0.067, 0.128, 0.0040, 24);
      cylinder(headG, chromeMat, [0, 0, 0.131], [0, 0, 0.139], 0.028, 16);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const px = Math.cos(a) * 0.178, py = Math.sin(a) * 0.178;
        curve(headG, chromeMat, [[0, 0, 0.135], [px * 0.65, Math.sin(a) * 0.118, 0.127], [px, py, 0.097], [px * 0.65, Math.sin(a) * 0.118, 0.067], [Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.061]], 0.0024, 10, 5);
      }
      const fanSpark = HKP.createSparkFx(headG, 0, 0.02, 0.03);
      raDynParts.push(headG, fg);
      raDynParts.push(fanKeyIM);
      let fanSpd = 0, oscT = 0, jamT = 0, activeKey = 0;
      const setKeyDown = (k) => {
        activeKey = k;
        for (let i = 0; i < 4; i++) {
          _fkP.set(_fanKeyX[i], i === k ? 0.047 : 0.054, 0.088);
          _fkM.compose(_fkP, _fkQ, _fkS);
          fanKeyIM.setMatrixAt(i, _fkM);
        }
        fanKeyIM.instanceMatrix.needsUpdate = true;
      };
      HKP.attachElectronicFX(root, {
        id: 'deskFan', label: '电风扇档位开关/摇头',
        onTrigger(api) {
          if (!isDirty) {
            const nextK = (activeKey + 1) % 4;
            setKeyDown(nextK);
            if (nextK === 0) { api.state = 'idle'; api.statusText = '按下停止键（扇叶惯性停转）'; api.audioHint = 'fan_key_off'; }
            else { api.state = 'on'; api.statusText = `运行中（${nextK} 档风速 + ±35° 左右摇头）`; api.audioHint = 'fan_whir_loop'; }
          } else {
            const nextK = 1 + ((api.clickCount - 1) % 3);
            setKeyDown(nextK);
            if (api.clickCount === 1) { api.state = 'jam1'; jamT = 0.85; fanSpark.burst(0.8); api.statusText = '电机堵转：扇叶吃力转半圈卡死并冒火花'; api.audioHint = 'fan_motor_burn'; }
            else { api.state = 'twitch'; jamT = 0.35; api.statusText = `切换 ${nextK} 档键：扇叶堵转抽动 10° 即卡停`; api.audioHint = 'fan_key_stall'; }
          }
        },
        onReset() { setKeyDown(0); fanSpd = 0; headG.rotation.y = 0; jamT = 0; },
        onUpdate(dt, api) {
          fanSpark.update(dt);
          if (api.state === 'on') {
            const target = 8 + activeKey * 5.5;
            fanSpd += (target - fanSpd) * Math.min(1, dt * 3.5);
            fg.rotation.z -= fanSpd * dt;
            oscT += dt * (0.65 + activeKey * 0.15);
            headG.rotation.y = Math.sin(oscT) * 0.60;
          } else if (api.state === 'jam1') {
            jamT -= dt;
            if (jamT > 0.35) fg.rotation.z -= dt * 4.5;
            else if (jamT > 0) fg.rotation.z += Math.sin(jamT * 60) * 0.03;
            else api.state = 'stalled';
          } else if (api.state === 'twitch') {
            jamT -= dt;
            if (jamT > 0) fg.rotation.z -= Math.sin((jamT / 0.35) * Math.PI) * dt * 2.2;
            else api.state = 'stalled';
          } else {
            fanSpd *= Math.exp(-dt * 2.2);
            fg.rotation.z -= fanSpd * dt;
          }
        }
      });
      colliders.push(
        { id: 'fan_base', shape: 'obb', kind: 'solid', center: [0, 0.036, 0.005], size: [0.225, 0.072, 0.265] },
        HKP.colliderCapsule('fan_stem', [0, 0.062, -0.035], [0, 0.285, -0.048], 0.022),
        HKP.colliderCylinder('fan_motor', [0, 0, -0.082], [0, 0, 0.065], 0.058, { radiusBottom: 0.040, node: headG }),
        HKP.colliderCylinder('fan_osc_knob', [0, 0.053, -0.010], [0, 0.085, -0.010], 0.010, { node: headG }),
        HKP.colliderCylinder('fan_cage', [0, 0, 0.058], [0, 0, 0.142], 0.182, { node: headG })
      );
      HKP.snapToGround(root, 0);

    } else if (variant === 'rotaryPhone') {
      // 昭和 600 型经典拨盘座机（彻底高精重做：严密贴座不悬空听筒 + 实时动态螺旋线 + 联动双叉簧按钮 + 完整拿起/拨号/放回交互 + 完好/废土双态重设！）
      const phonePalette = [0x1e2024, 0xd8cfb8, 0x3e6e5c, 0x9e342c, 0x487294];
      const pRn = HKP.makeRng(seed * 37 + 13);
      const phoneHex = phonePalette[Math.floor(pRn() * phonePalette.length)];
      const phoneMat = HKP.makeWeatheredMat(phoneHex, { seed: 870 + (seed % 31), weathering: effW * 0.6, style: 'metal', noSnow: true });

      // 1) 四脚垫 + 精致阶梯梯形胶木机身 + 顶部 U 型双听筒承托马鞍座 + 可上下弹起双镀铬叉簧
      for (const fx of [-0.078, 0.078]) for (const fz of [-0.088, 0.088]) cylinder(bodyG, darkMat, [fx, 0, fz], [fx, 0.008, fz], 0.012, 10);
      rounded(bodyG, phoneMat, 0, 0.030, 0, 0.195, 0.046, 0.215, 0.014);
      const slopeBody = rounded(bodyG, phoneMat, 0, 0.074, -0.024, 0.168, 0.068, 0.148, 0.016);
      slopeBody.rotation.x = 0.30;
      // 后部双 U 型听筒托叉（听筒正好严密嵌在两对耳片之间，0 悬空！）
      const plungers = [];
      for (const cx of [-0.056, 0.056]) {
        rounded(bodyG, phoneMat, cx, 0.112, -0.044, 0.022, 0.024, 0.056, 0.005);
        for (const cz of [-0.068, -0.020]) {
          rounded(bodyG, phoneMat, cx, 0.126, cz, 0.022, 0.022, 0.010, 0.003);
        }
        const pl = cylinder(trimG, chromeMat, [cx, 0.114, -0.044], [cx, 0.132, -0.044], 0.0065, 10);
        plungers.push(pl);
      }

      // 2) 高精倾斜机械拨号盘（透明指孔转盘 + 镀铬指挡 + 清晰号码盘）
      const dialMat = HKP.makePrintMat(`phone_dial_v4_${isDirty ? 1 : 0}`, 256, 256, (g, w, h) => {
        g.fillStyle = isDirty ? '#bfb8a0' : '#f4efe2'; g.fillRect(0, 0, w, h);
        const cx = 128, cy = 128;
        g.strokeStyle = '#181a1c'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, 118, 0, TAU); g.stroke();
        g.fillStyle = '#e8e2cc'; g.beginPath(); g.arc(cx, cy, 46, 0, TAU); g.fill();
        g.strokeStyle = '#242424'; g.lineWidth = 3; g.stroke();
        g.fillStyle = '#1a1c1e'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const nums = ['1','2','3','4','5','6','7','8','9','0'];
        for (let i = 0; i < 10; i++) {
          const a = -0.35 - i * 0.44;
          const x = cx + Math.cos(a) * 82, y = cy + Math.sin(a) * 82;
          g.fillStyle = '#1a1c1e'; g.beginPath(); g.arc(x, y, 17, 0, TAU); g.fill();
          g.fillStyle = '#f4efe2'; g.fillText(nums[i], x, y + 1);
        }
      }, { noSnow: true });
      const dialG = group(detailG, 0, 0.088, 0.068);
      dialG.rotation.x = -0.60;
      cylinder(dialG, chromeMat, [0, 0, -0.012], [0, 0, 0.003], 0.056, 24);
      const dPlate = mesh(new T.CircleGeometry(0.052, 24), dialMat, dialG, false, true);
      dPlate.position.z = 0.004;
      const fingerWheel = group(dialG, 0, 0, 0.009, 'phone_fingerWheel');
      torus(fingerWheel, glassMat, 0, 0, 0, 0.039, 0.013, 24);
      box(fingerWheel, chromeMat, 0, 0.039, 0.008, 0.008, 0.012, 0.006, false);
      curve(dialG, chromeMat, [[0.046, -0.020, 0.004], [0.044, -0.018, 0.017], [0.024, -0.009, 0.017]], 0.0035, 8, 6);

      // 3) 雕塑感昭和 600 型听筒（居中枢轴在听筒中心，挂机时严密坐落于双 U 型马鞍座上 0 悬空！）
      const handsetG = group(trimG, 0, 0.132, -0.044, 'phone_handset'); handsetG.userData.__isTetherHandle = true;
      // 优雅弧形握柄
      curve(handsetG, phoneMat, [
        [-0.088, -0.008, 0],
        [-0.046,  0.014, 0],
        [ 0.000,  0.019, 0],
        [ 0.046,  0.014, 0],
        [ 0.088, -0.008, 0]
      ], 0.0145, 18, 12);
      // 左右圆润车削喇叭耳罩/话筒杯（带微倾角与深色蜂窝听音盖）
      for (const sgn of [-1, 1]) {
        const cupG = group(handsetG, sgn * 0.098, -0.016, 0);
        cupG.rotation.z = -sgn * 0.28;
        // 严格遵循 LatheGeometry 底->顶 (minY -> maxY) 逆时针点序，保证外表面法线 100% 朝外、绝不发生背面剔除透视穿帮！
        const cupPts = [
          new T.Vector2(0.001, -0.018), new T.Vector2(0.026, -0.018),
          new T.Vector2(0.030, -0.012), new T.Vector2(0.028,  0.004),
          new T.Vector2(0.018,  0.015), new T.Vector2(0.001,  0.016),
        ];
        mesh(new T.LatheGeometry(cupPts, 18), phoneMat, cupG, true, true);
        cylinder(cupG, darkMat, [0, -0.020, 0], [0, -0.016, 0], 0.022, 16);
      }
      // 左侧话筒端金属护线套（动态螺旋电话线精确锚点！）
      cylinder(handsetG, darkMat, [-0.118, -0.024, 0], [-0.104, -0.018, 0], 0.006, 8);
      const rpTipLocal = new T.Vector3(-0.118, -0.024, 0);

      // 4) 实时动态螺旋卷曲电话线（无论挂机、拿起还是废土歪放桌面，两端 100% 接牢绝不断开！）
      const grom = cylinder(trimG, darkMat, [-0.104, 0.034, 0.012], [-0.090, 0.034, 0.012], 0.008, 8);
      grom.rotation.z = Math.PI * 0.5;
      const rpAnchor = new T.Vector3(-0.104, 0.034, 0.012);
      const rpCordMesh = new T.Mesh(new T.BufferGeometry(), phoneMat);
      rpCordMesh.name = 'rp_dynamicCord';
      rpCordMesh.userData.noCollide = true; // 柔性螺旋电话线不做刚体碰撞
      trimG.add(rpCordMesh);
      raDynParts.push(handsetG, rpCordMesh, fingerWheel);
      for (const pl of plungers) raDynParts.push(pl);
      const rpTmp = new T.Vector3();
      let _lastRpCordKey = '';
      const updateRotaryCord = (force = false) => {
        handsetG.updateMatrix();
        rpTmp.copy(rpTipLocal).applyMatrix4(handsetG.matrix);
        const key = `${Math.round(rpTmp.x * 2000)},${Math.round(rpTmp.y * 2000)},${Math.round(rpTmp.z * 2000)}`;
        if (!force && key === _lastRpCordKey) return;
        _lastRpCordKey = key;
        const pts = [rpTmp.clone()];
        const turns = 5.0;
        const steps = 24;
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const env = Math.sin(t * Math.PI);
          const ang = t * TAU * turns;
          const bx = rpTmp.x * (1 - t) + rpAnchor.x * t - env * 0.028;
          const by = Math.max(0.014, rpTmp.y * (1 - t) + rpAnchor.y * t - env * 0.020);
          const bz = rpTmp.z * (1 - t) + rpAnchor.z * t + env * 0.016;
          pts.push(new T.Vector3(bx + Math.cos(ang) * 0.007 * env, by + Math.sin(ang) * 0.005 * env, bz + Math.sin(ang) * 0.007 * env));
        }
        pts.push(rpAnchor.clone());
        const newGeo = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, 0.0036, 6, false);
        rpCordMesh.geometry.dispose();
        rpCordMesh.geometry = newGeo;
      };

      // 5) 完好/废土双态 + 完整连线手持/放回/超距落桌面交互（统一 handsetTether 协议！）
      const poseCradled = { pos: new T.Vector3(0, 0.132, -0.044), rot: new T.Euler(0, 0, 0) };
      const poseLifted  = { pos: new T.Vector3(-0.045, 0.215, 0.055), rot: new T.Euler(0.32, 0.35, -0.18) };
      const poseOffHook = { pos: new T.Vector3(-0.155, 0.032, 0.065), rot: new T.Euler(0.0, 0.72, 0.08) }; // 废土/脱手歪落在机身旁桌面

      let rpLifted = false;
      let rpOffHookDefault = isDirty;
      let rpPlayerHeld = false;
      let rpManualT = null; // 滑块连续插值权重（null 表示由点击/手持驱动）
      let dialT = 0;
      const rpPlayerLocal = new T.Vector3();
      const rpPlayerEuler = new T.Euler();

      const applyPhonePose = (dt) => {
        if (rpPlayerHeld) {
          handsetG.position.copy(rpPlayerLocal);
          handsetG.rotation.copy(rpPlayerEuler);
          for (const pl of plungers) pl.position.y = 0.005;
          updateRotaryCord();
          return;
        }
        if (rpManualT != null) {
          const base = rpOffHookDefault ? poseOffHook : poseCradled;
          const t = rpManualT;
          handsetG.position.lerpVectors(base.pos, poseLifted.pos, t);
          handsetG.rotation.set(
            base.rot.x + (poseLifted.rot.x - base.rot.x) * t,
            base.rot.y + (poseLifted.rot.y - base.rot.y) * t,
            base.rot.z + (poseLifted.rot.z - base.rot.z) * t
          );
          const plY = (!rpOffHookDefault && t < 0.08) ? -0.008 : 0.005;
          for (const pl of plungers) pl.position.y = plY;
          updateRotaryCord();
          return;
        }
        const tgt = rpLifted ? poseLifted : (rpOffHookDefault ? poseOffHook : poseCradled);
        const k = dt > 0 ? Math.min(1, dt * 10) : 1;
        const posDist = handsetG.position.distanceTo(tgt.pos);
        const rotDist = Math.abs(tgt.rot.x - handsetG.rotation.x) + Math.abs(tgt.rot.y - handsetG.rotation.y) + Math.abs(tgt.rot.z - handsetG.rotation.z);
        if (dt > 0 && posDist < 0.0008 && rotDist < 0.002) return; // 静止后零开销休眠！
        handsetG.position.lerp(tgt.pos, k);
        handsetG.rotation.x += (tgt.rot.x - handsetG.rotation.x) * k;
        handsetG.rotation.y += (tgt.rot.y - handsetG.rotation.y) * k;
        handsetG.rotation.z += (tgt.rot.z - handsetG.rotation.z) * k;
        // 双镀铬叉簧联动：听筒离开底座则自动弹起，放回底座则被压下！
        const plY = (!rpLifted && !rpOffHookDefault) ? -0.008 : 0.005;
        for (const pl of plungers) pl.position.y += (plY - pl.position.y) * k;
        updateRotaryCord();
      };
      applyPhonePose(0);

      // 统一连线听筒协议（与 phoneBooth 完全一致：连线拿在手里 -> 再按放回 -> 超距自动落到机身旁桌面拖着线！）
      const _rpTmpLocal = new T.Vector3();
      root.userData.handsetTether = {
        kind: 'deskPhone',
        label: '昭和拨盘电话听筒',
        maxCordLength: HKP.INTERACT_REACH,
        getMode() { return rpPlayerHeld ? 'playerHeld' : (rpOffHookDefault ? 'offHook' : 'cradled'); },
        getAnchorWorldPos(out = new T.Vector3()) {
          trimG.updateMatrixWorld(true);
          return out.copy(rpAnchor).applyMatrix4(trimG.matrixWorld);
        },
        updatePlayerHandWorld(worldPos, handYaw = 0) {
          trimG.updateMatrixWorld(true);
          _rpTmpLocal.copy(worldPos);
          trimG.worldToLocal(_rpTmpLocal);
          rpPlayerLocal.copy(_rpTmpLocal);
          rpPlayerEuler.set(0.28, handYaw * 0.25, -0.22);
          rpPlayerHeld = true;
          rpManualT = null;
          rpLifted = true;
          handsetG.userData.__hkSkipCollide = true; // 手持态禁止与玩家自身胶囊碰撞推回！
          applyPhonePose(0);
        },
        detachToDangle() {
          // 桌面座机超距/松手后：听筒自动落在底座旁桌面，仍拖着螺旋电话线！
          rpPlayerHeld = false;
          rpManualT = null;
          rpLifted = false;
          rpOffHookDefault = true;
          itRpHandset.value = 0;
          handsetG.userData.__hkSkipCollide = false;
          applyPhonePose(0);
        },
        hangUp() {
          rpPlayerHeld = false;
          rpManualT = null;
          rpLifted = false;
          rpOffHookDefault = false;
          itRpHandset.value = 0;
          handsetG.userData.__hkSkipCollide = false;
          applyPhonePose(0);
        },
      };

      const itRpHandset = {
        id: 'handset', label: '听筒拿起/放回', type: 'pickup', axis: 'y', range: [0, 1],
        node: handsetG, value: 0,
        setValue(v) {
          const cl = Math.max(0, Math.min(1, v));
          this.value = cl;
          rpManualT = cl;
          rpLifted = cl > 0.35;
          if (cl <= 0.02) rpOffHookDefault = false;
          applyPhonePose(0);
        }
      };
      root.userData.interactables = [itRpHandset];

      HKP.attachElectronicFX(root, {
        id: 'rotaryPhone', label: '拨盘座机拿起/拨号/放回',
        initialState: isDirty ? 'offHook' : 'idle',
        initialStatus: isDirty ? '废土默认：听筒连线歪落在底座旁（点击拿起并试拨 → 再点放回）' : '听筒整齐在座（点击拿起并拨号 → 再点放回挂机）',
        onTrigger(api) {
          rpManualT = null;
          if (!isDirty) {
            if (!rpLifted) {
              rpLifted = true; itRpHandset.value = 1; dialT = 1.3; api.state = 'lifted';
              api.statusText = '拿起听筒：双叉簧弹起、螺旋线拉伸、拨号盘流畅旋转回弹';
              api.audioHint = 'phone_rotary_dial';
            } else {
              rpLifted = false; itRpHandset.value = 0; dialT = 0; api.state = 'idle';
              api.statusText = '将听筒整齐放回底座马鞍（双叉簧压下挂机）';
              api.audioHint = 'phone_hangup';
            }
          } else {
            if (!rpLifted) {
              rpLifted = true; rpOffHookDefault = false; itRpHandset.value = 1; dialT = 1.1; api.state = 'jammed';
              api.statusText = '捡起听筒试拨：断线忙音，锈蚀拨盘转至半途卡顿咔哒回弹';
              api.audioHint = 'phone_busy_dead';
            } else {
              rpLifted = false; rpOffHookDefault = false; itRpHandset.value = 0; dialT = 0; api.state = 'cradled';
              api.statusText = '已将听筒放回底座（再次点击可重新拿起试拨）';
              api.audioHint = 'phone_hangup';
            }
          }
        },
        onReset() {
          rpManualT = null;
          rpLifted = false; rpOffHookDefault = isDirty; itRpHandset.value = 0; dialT = 0;
          fingerWheel.rotation.z = 0; applyPhonePose(0);
        },
        onUpdate(dt, api) {
          applyPhonePose(dt);
          if (dialT > 0) {
            dialT = Math.max(0, dialT - dt);
            const p = 1 - dialT / (isDirty ? 1.1 : 1.3);
            const maxAng = isDirty ? 1.35 : 3.2;
            fingerWheel.rotation.z = p < 0.45 ? -(p / 0.45) * maxAng : -((1 - p) / 0.55) * maxAng;
          } else {
            fingerWheel.rotation.z *= Math.max(0, 1 - dt * 10);
          }
        }
      });
      colliders.push(
        { id: 'phone_body', shape: 'obb', kind: 'solid', center: [0, 0.064, -0.004], size: [0.202, 0.134, 0.222] },
        HKP.colliderCylinder('phone_dial', [0, 0, -0.012], [0, 0, 0.022], 0.058, { node: dialG }),
        HKP.colliderCapsule('handset_grip_L', [-0.090, -0.006, 0], [0, 0.019, 0], 0.019, { node: handsetG }),
        HKP.colliderCapsule('handset_grip_R', [0, 0.019, 0], [ 0.090, -0.006, 0], 0.019, { node: handsetG }),
        HKP.colliderSphere('handset_cup_L', [-0.100, -0.016, 0], 0.031, { node: handsetG }),
        HKP.colliderSphere('handset_cup_R', [ 0.100, -0.016, 0], 0.031, { node: handsetG })
      );
      HKP.snapToGround(root, 0);

    } else {
      // keroseneHeater（昭和圆筒煤油取暖炉 · 0 光源 · 油箱细节/油量表/加油盖 + 双壁厚透明玻璃燃烧筒 + 多孔火芯网 + 密集防烫护笼 + 铸铁烧水盖）
      const creamMat = HKP.makeWeatheredMat(0xe2dcc8, { seed: 848, weathering: effW, style: 'paint', noSnow: true });
      // 宽边防溢油底盘 + 圆柱油箱
      cylinder(bodyG, darkMat, [0, 0, 0], [0, 0.022, 0], 0.228, 24);
      const trayRim = torus(bodyG, darkMat, 0, 0.022, 0, 0.225, 0.008, 24); trayRim.rotation.x = Math.PI * 0.5;
      cylinder(bodyG, creamMat, [0, 0.022, 0], [0, 0.195, 0], 0.178, 24);
      cylinder(bodyG, darkMat, [0, 0.195, 0], [0, 0.212, 0], 0.182, 24);
      // 加油口黑盖 + 前置火力调节大旋钮 + 红色紧急熄火杆 + 圆形油量表
      cylinder(trimG, darkMat, [-0.11, 0.205, 0.08], [-0.11, 0.232, 0.08], 0.024, 12);
      const wickKnob = cylinder(trimG, darkMat, [0, 0.125, 0.175], [0, 0.125, 0.212], 0.026, 14);
      wickKnob.rotation.x = Math.PI * 0.5;
      const knobCap = cylinder(trimG, chromeMat, [0, 0.125, 0.210], [0, 0.125, 0.216], 0.015, 12);
      knobCap.rotation.x = Math.PI * 0.5;
      rounded(trimG, redMat, 0.072, 0.125, 0.186, 0.018, 0.044, 0.022, 0.004);
      const gauge = cylinder(trimG, whiteEnamel, [0.11, 0.205, 0.08], [0.11, 0.220, 0.08], 0.020, 12);
      box(trimG, redMat, 0.11, 0.222, 0.08, 0.024, 0.003, 0.004, false);
      // 内部多孔燃烧芯筒（支持通火橘红自发光，0 PointLight！）+ 电子点火电弧火花
      const coreMat = new T.MeshStandardMaterial({ color: 0x26282c, emissive: 0xff5a18, emissiveIntensity: 0, roughness: 0.7 });
      cylinder(detailG, coreMat, [0, 0.212, 0], [0, 0.455, 0], 0.068, 16);
      const khSpark = HKP.createSparkFx(detailG, 0, 0.26, 0.085);
      const khLight = HKProps.createManagedPointLight(0xff5e1a, 0, 3.2, 2.0); khLight.position.set(0, 0.34, 0); detailG.add(khLight);
      let khT = 0, khPhase = 0;
      HKP.attachElectronicFX(root, {
        id: 'keroseneHeater', label: '煤油炉点火旋钮',
        onTrigger(api) {
          if (!isDirty) {
            if (api.state === 'burning') { api.state = 'idle'; api.statusText = '熄火关闭'; api.audioHint = 'heater_extinguish'; }
            else { api.state = 'burning'; api.statusText = '点火燃烧中（炉芯暖橘自发光脉动）'; api.audioHint = 'heater_ignite_burn'; }
          } else {
            if (api.clickCount <= 2) { api.state = 'arc'; khT = 0.5; khSpark.burst(0.85, 0x8ce8ff); api.statusText = `缺油打火（第 ${api.clickCount} 次）：炉底闪蓝白点火电弧但点不着`; api.audioHint = 'heater_piezo_arc'; }
            else { api.state = 'dry'; khT = 0.3; api.statusText = '打火电池耗尽：仅剩旋钮空转机械棘轮声'; api.audioHint = 'heater_dry_click'; }
          }
        },
        onReset() { coreMat.emissiveIntensity = 0; khLight.intensity = 0; khT = 0; },
        onUpdate(dt, api) {
          khSpark.update(dt); khPhase += dt;
          if (api.state === 'burning') {
            const p = 1.45 + Math.sin(khPhase * 6.5) * 0.22;
            coreMat.emissiveIntensity = p; khLight.color.setHex(0xff5e1a); khLight.intensity = p * 1.5;
          } else if (api.state === 'arc') {
            khT -= dt;
            const aOn = khT > 0 && Math.sin(khT * 50) > 0.2;
            coreMat.emissiveIntensity = aOn ? 0.55 : 0; khLight.color.setHex(0x8ce8ff); khLight.intensity = aOn ? 3.8 : 0;
            if (khT <= 0) { khLight.intensity = 0; api.state = 'dead'; }
          } else { coreMat.emissiveIntensity = 0; khLight.intensity = 0; }
        }
      });
      for (const ry of [0.26, 0.32, 0.38, 0.43]) {
        const br = torus(detailG, brassMat, 0, ry, 0, 0.070, 0.0035, 16); br.rotation.x = Math.PI * 0.5;
      }
      const glassChimneyPts = [
        new T.Vector2(0.106, 0.212), new T.Vector2(0.112, 0.212),
        new T.Vector2(0.112, 0.468), new T.Vector2(0.106, 0.468),
        new T.Vector2(0.106, 0.212),
      ];
      mesh(new T.LatheGeometry(glassChimneyPts, 20), glassMat, detailG, false, false);
      // 密集镀铬防烫保护笼（4 圈横环 + 12 根竖丝）
      for (const gy of [0.25, 0.32, 0.39, 0.46]) {
        const gr = torus(trimG, chromeMat, 0, gy, 0, 0.164, 0.0048, 24); gr.rotation.x = Math.PI * 0.5;
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        cylinder(trimG, chromeMat, [Math.cos(a) * 0.164, 0.210, Math.sin(a) * 0.164], [Math.cos(a) * 0.164, 0.482, Math.sin(a) * 0.164], 0.004, 6);
      }
      // 顶部铸铁多孔烧水顶盖 + 双侧提手
      cylinder(bodyG, darkMat, [0, 0.478, 0], [0, 0.514, 0], 0.172, 22);
      const topVent = torus(trimG, steelMat, 0, 0.516, 0, 0.115, 0.006, 20); topVent.rotation.x = Math.PI * 0.5;
      const topVent2 = torus(trimG, steelMat, 0, 0.516, 0, 0.062, 0.006, 18); topVent2.rotation.x = Math.PI * 0.5;
      for (const sgn of [-1, 1]) {
        curve(trimG, chromeMat, [[sgn * 0.178, 0.16, -0.055], [sgn * 0.212, 0.15, -0.035], [sgn * 0.212, 0.15, 0.035], [sgn * 0.178, 0.16, 0.055]], 0.0055, 10, 6);
        colliders.push(HKP.colliderCapsule(`heater_handle_${sgn < 0 ? 'L' : 'R'}`, [sgn * 0.205, 0.155, -0.050], [sgn * 0.205, 0.155, 0.050], 0.012));
      }
      colliders.push(
        HKP.colliderCylinder('heater_tray', [0, 0, 0], [0, 0.030, 0], 0.234),
        HKP.colliderCylinder('heater_tank', [0, 0.022, 0], [0, 0.228, 0], 0.186),
        HKP.colliderCylinder('heater_knob', [0, 0.125, 0.172], [0, 0.125, 0.218], 0.028),
        HKP.colliderCylinder('heater_cage_top', [0, 0.210, 0], [0, 0.520, 0], 0.174, { kind: 'climbable' })
      );
      HKP.snapToGround(root, 0);
    }

    root.userData.colliders = colliders;
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = raDynParts;
    return HKP.finalizeProp(root, { body: bodyG, detail: detailG, trim: trimG }, 'interior_furnishings/retroAppliances', seed, weathering);
  }



  // ==================== interior_furnishings v3.0 程序化材质与精准碰撞工具 ====================
  function _ifRng(seed) {
    let s = (seed * 9301 + 49297) % 233280;
    return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  }
  function _ifWoodTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d'), rnd = _ifRng(seed + tier * 71);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    // 随风化褪色发哑，同时保留清晰可读的红木/胡桃木层次
    col.setHSL(hsl.h, Math.max(0.10, hsl.s - tier * 0.095), Math.max(0.14, hsl.l - tier * 0.025));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);

    // 细腻木纹纤维
    for (let i = 0; i < 64; i++) {
      const y = rnd() * 256;
      ctx.strokeStyle = rnd() > 0.45 ? 'rgba(24,12,6,0.16)' : 'rgba(205,160,115,0.11)';
      ctx.lineWidth = 0.8 + rnd() * 2.0;
      ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + (rnd() - 0.5) * 9, 170, y + (rnd() - 0.5) * 9, 256, y + (rnd() - 0.5) * 5);
      ctx.stroke();
    }

    // 顶部积灰与潮湿水痕渐变
    if (tier >= 1) {
      const dustG = ctx.createLinearGradient(0, 0, 0, 95 + tier * 36);
      dustG.addColorStop(0, `rgba(216,208,192,${0.09 + tier * 0.085})`);
      dustG.addColorStop(0.55, `rgba(182,174,158,${0.03 + tier * 0.035})`);
      dustG.addColorStop(1, 'rgba(182,174,158,0)');
      ctx.fillStyle = dustG; ctx.fillRect(0, 0, 256, 256);
    }

    // T2/T3: 真实漆面剥落露原木底（锯齿不规则剥片 + 翘边暗影 + 裸木纤维）
    if (tier >= 2) {
      const peelCount = tier === 2 ? 4 : 11;
      for (let p = 0; p < peelCount; p++) {
        const cx = 18 + rnd() * 220, cy = 18 + rnd() * 220;
        const rx = (tier >= 3 ? 16 : 9) + rnd() * (tier >= 3 ? 28 : 14);
        const ry = (tier >= 3 ? 10 : 6) + rnd() * (tier >= 3 ? 18 : 10);
        const pts = [];
        const segs = 9;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const rj = 0.55 + rnd() * 0.65;
          pts.push([cx + Math.cos(a) * rx * rj, cy + Math.sin(a) * ry * rj]);
        }
        // 外圈翘起漆皮深色边缘
        ctx.fillStyle = 'rgba(26,14,8,0.52)';
        ctx.beginPath();
        pts.forEach(([px, py], idx) => idx === 0 ? ctx.moveTo(px + 1.5, py + 1.5) : ctx.lineTo(px + 1.5, py + 1.5));
        ctx.closePath(); ctx.fill();
        // 内部裸露的浅灰褐干裂老木茬
        ctx.fillStyle = tier >= 3 ? `rgba(164,136,104,${0.62 + rnd() * 0.25})` : `rgba(154,122,88,${0.40 + rnd() * 0.20})`;
        ctx.beginPath();
        pts.forEach(([px, py], idx) => idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py));
        ctx.closePath(); ctx.fill();
        // 漆皮断裂亮边
        ctx.strokeStyle = 'rgba(232,208,176,0.38)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
      // 垂直受潮泛白水渍条带
      for (let w = 0; w < (tier >= 3 ? 12 : 5); w++) {
        const wx = rnd() * 256, wy = rnd() * 140, wh = 45 + rnd() * 110;
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, `rgba(210,202,184,${tier >= 3 ? 0.26 : 0.14})`);
        wg.addColorStop(1, 'rgba(210,202,184,0)');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, 4 + rnd() * 10, wh);
      }
      // 干裂深木缝（非直线，折线裂隙）
      const crackN = tier === 2 ? 5 : 14;
      for (let k = 0; k < crackN; k++) {
        let kx = rnd() * 220 + 18, ky = rnd() * 220 + 18;
        ctx.strokeStyle = 'rgba(22,12,6,0.62)';
        ctx.lineWidth = 1.0 + rnd() * 1.1;
        ctx.beginPath(); ctx.moveTo(kx, ky);
        for (let s = 0; s < 4; s++) {
          kx += 10 + rnd() * 14;
          ky += (rnd() - 0.5) * 9;
          ctx.lineTo(kx, ky);
        }
        ctx.stroke();
      }
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
  }
  function _ifVelvetTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d'), rnd = _ifRng(seed + tier * 37);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0.18, hsl.s - tier * 0.08), Math.max(0.22, hsl.l - tier * 0.02));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 128, 128);
    // 丝绒细腻织纹与中央磨白光泽
    const sheen = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    sheen.addColorStop(0, `rgba(235,205,195,${0.08 + tier * 0.05})`);
    sheen.addColorStop(1, 'rgba(35,12,12,0.18)');
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,240,235,0.05)' : 'rgba(25,8,8,0.06)';
      ctx.fillRect(rnd() * 128, rnd() * 128, 2, 1.5);
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
  }
  function _ifMetalTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d'), rnd = _ifRng(seed + tier * 53);
    const col = new T.Color(baseHex);
    if (tier >= 2) col.offsetHSL(0, -0.05 * (tier - 1), -0.05 * (tier - 1));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);
    // 微妙金属拉丝 / 漆面颗粒
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,25,30,0.06)';
      ctx.fillRect(0, rnd() * 256, 256, 1 + rnd() * 2);
    }
    if (tier >= 1) {
      // 柔和底边/顶缝泛黄与水垢渐变（自然过渡，绝无大圆点豹纹）
      const botG = ctx.createLinearGradient(0, 256, 0, 170 - tier * 18);
      botG.addColorStop(0, `rgba(116,66,36,${0.16 + tier * 0.14})`);
      botG.addColorStop(0.5, `rgba(136,88,52,${0.06 + tier * 0.06})`);
      botG.addColorStop(1, 'rgba(136,88,52,0)');
      ctx.fillStyle = botG; ctx.fillRect(0, 0, 256, 256);

      const topG = ctx.createLinearGradient(0, 0, 0, 22 + tier * 14);
      topG.addColorStop(0, `rgba(104,58,32,${0.12 + tier * 0.10})`);
      topG.addColorStop(1, 'rgba(104,58,32,0)');
      ctx.fillStyle = topG; ctx.fillRect(0, 0, 256, 256);

      // 细碎点蚀微斑（主要聚集在边缘与局部锈簇，避免均匀铺满大圆点）
      const clusters = tier === 1 ? 3 : tier === 2 ? 7 : 12;
      for (let c0 = 0; c0 < clusters; c0++) {
        const cx = rnd() * 256;
        const cy = rnd() > 0.35 ? (185 + rnd() * 68) : (rnd() * 64);
        const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 10 + rnd() * (tier * 8));
        cg.addColorStop(0, `rgba(112,56,28,${0.22 + tier * 0.12})`);
        cg.addColorStop(0.6, `rgba(138,78,42,${0.10 + tier * 0.05})`);
        cg.addColorStop(1, 'rgba(138,78,42,0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(cx, cy, 10 + tier * 8, 0, Math.PI * 2); ctx.fill();
        for (let k = 0; k < 4 + tier * 3; k++) {
          ctx.fillStyle = `rgba(92,46,22,${0.25 + rnd() * 0.35})`;
          ctx.fillRect(cx + (rnd() - 0.5) * 26, cy + (rnd() - 0.5) * 18, 1.5 + rnd() * 2.5, 1.2 + rnd() * 2.0);
        }
      }
    }
    if (tier >= 2) {
      // 纵向冷凝锈渍细流痕
      for (let i = 0; i < tier * 5; i++) {
        const sx = rnd() * 256, sy = rnd() * 48, h = 28 + rnd() * 88;
        const g = ctx.createLinearGradient(sx, sy, sx, sy + h);
        g.addColorStop(0, `rgba(124,68,36,${0.18 + tier * 0.08})`);
        g.addColorStop(1, 'rgba(124,68,36,0)');
        ctx.fillStyle = g; ctx.fillRect(sx, sy, 1.5 + rnd() * 2.5, h);
      }
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
  }
  function _ifScoreTex(tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = tier === 0 ? '#f6f0de' : tier === 1 ? '#ece2c4' : tier === 2 ? '#dfd0a8' : '#cfb98c';
    ctx.fillRect(0, 0, 256, 256);
    // 纸张泛黄暗角与霉点
    if (tier >= 2) {
      const rg = ctx.createRadialGradient(128, 128, 55, 128, 128, 165);
      rg.addColorStop(0, 'rgba(140,105,58,0)');
      rg.addColorStop(1, `rgba(126,88,44,${tier >= 3 ? 0.42 : 0.24})`);
      ctx.fillStyle = rg; ctx.fillRect(0, 0, 256, 256);
    }
    // 标题「故 郷」
    ctx.fillStyle = tier >= 3 ? '#5c4b39' : '#2e2720';
    ctx.font = 'bold 24px serif'; ctx.textAlign = 'center';
    ctx.fillText('故  郷', 128, 38);
    // 4 组五线谱与音符
    for (let g = 0; g < 4; g++) {
      const y0 = 64 + g * 46;
      ctx.strokeStyle = 'rgba(46,38,30,0.62)'; ctx.lineWidth = 1.2;
      for (let l = 0; l < 5; l++) {
        ctx.beginPath(); ctx.moveTo(22, y0 + l * 6); ctx.lineTo(234, y0 + l * 6); ctx.stroke();
      }
      ctx.fillStyle = tier >= 3 ? '#4c3e30' : '#221d18';
      for (let n = 0; n < 7; n++) {
        const nx = 38 + n * 29;
        const ny = y0 + ((g * 3 + n * 2) % 5) * 6;
        ctx.beginPath(); ctx.ellipse(nx, ny, 4.2, 3.0, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(nx + 3.2, ny - 16, 1.5, 16);
      }
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
  }
  function _ifBindColliders(root, colliders) {
    HKP.bindColliders(root, colliders);
  }
  function _ifTag(root, partsMap) {
    Object.entries(partsMap).forEach(([k, g]) => {
      if (!g) return;
      g.userData.partKey = k;
      g.traverse(o => { if (o.isMesh) o.userData.partKey = k; });
    });
  }

  // ==================== 5. 昭和立式旧钢琴（oldPiano · v3.0 精修版：修复白模红木程序纹理 / 独立琴凳与乐谱 / 6 部件 / 琴键波浪弹奏与琴盖开合 / 6 精准碰撞体） ====================
  function buildOldPiano(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'upright';
    const rnd = _ifRng(seed + 509);
    const tier = weathering < 0.18 ? 0 : weathering < 0.48 ? 1 : weathering < 0.76 ? 2 : 3;
    const root = HKP.createPropRoot(parent, opts, `prop_piano_${variant}`);

    const bodyG  = group(root, 0, 0, 0, 'body');
    const lidG   = group(root, 0, 0, 0, 'lid');
    const keysG  = group(root, 0, 0, 0, 'keys');
    const pedG   = group(root, 0, 0, 0, 'pedals');
    const scoreG = group(root, 0, 0, 0, 'score');
    const stoolG = group(root, 0, 0, 0, 'stool');

    // [DC] One shared wood grain map + one shared metal map; every part keeps its
    // authored base colour through the material tint (baked into vertex colours by
    // finalizeProp), so the entire shell collapses to two draw calls.
    const woodTex = _ifWoodTex(seed + 11, tier, 0xffffff);
    const metalTex = _ifMetalTex(seed + 41, tier, 0xffffff);
    const bodyWoodMat  = HKP.makeToonMat({ map: woodTex, color: 0x5c3020 });
    const trimWoodMat  = HKP.makeToonMat({ map: woodTex, color: 0x3b1e14 });
    const panelWoodMat = HKP.makeToonMat({ map: woodTex, color: 0x6e3b26 });
    const rawWoodMat   = HKP.makeToonMat({ map: woodTex, color: 0x9a7e5c });
    const brassMat     = HKP.makeToonMat({ map: metalTex, color: tier >= 3 ? 0x7a6034 : 0xc8a44e });
    const harpGoldMat  = HKP.makeToonMat({ map: metalTex, color: tier >= 3 ? 0x8f7438 : 0xd4b054 });
    const darkIntMat   = HKP.makeToonMat({ map: woodTex, color: 0x1f1916 });
    const ivoryMat     = toon(tier === 0 ? 0xf8f4e8 : tier === 1 ? 0xeee5ca : tier === 2 ? 0xdcc99c : 0xc2ab74);
    const dirtyIvory   = toon(0x9c885c);
    const ebonyMat     = HKP.makeToonMat({ map: woodTex, color: tier >= 3 ? 0x342f2b : 0x1e1d1c });
    const feltMat      = HKP.makeToonMat({ map: woodTex, color: 0x9b2824 });
    const hammerFelt   = toon(tier >= 3 ? 0xc2b69e : 0xf0eadc);
    const velvetMat    = HKP.makeToonMat({ map: woodTex, color: 0x9e2f2a });
    const scoreMat     = HKP.makeToonMat({ map: _ifScoreTex(tier), color: 0xffffff, side: T.DoubleSide });
    const lidHingeMat  = HKP.makeToonMat({ map: woodTex, color: 0xc8a44e });

    // 1) bodyG: 主立柜（上半部做真内凹弦室，T3 前板垮塌直接露出金色铸铁响板、断弦与击弦槌！）
    // 下半部实心立柜 (y=0..0.78)
    rounded(bodyG, bodyWoodMat, 0, 0.39, -0.17, 1.38, 0.78, 0.49, 0.020);
    // 上半部中空箱框：背板 + 左右侧壁（让前上嵌板内部真正中空！）
    box(bodyG, bodyWoodMat, 0, 0.98, -0.37, 1.38, 0.40, 0.09, true);
    for (const sx of [-0.645, 0.645]) {
      box(bodyG, bodyWoodMat, sx, 0.98, -0.17, 0.09, 0.40, 0.49, true);
    }
    // 内部真实机械结构：深暗腔室 + 金色铸铁弦架横梁 + 斜拉黄铜琴弦 + 羊毛毡击弦槌
    box(bodyG, darkIntMat, 0, 0.96, -0.29, 1.20, 0.36, 0.04);
    box(bodyG, harpGoldMat, 0, 1.08, -0.22, 1.18, 0.055, 0.05);
    box(bodyG, harpGoldMat, -0.24, 0.95, -0.22, 0.045, 0.28, 0.04);
    box(bodyG, harpGoldMat,  0.24, 0.95, -0.22, 0.045, 0.28, 0.04);
    for (let s = 0; s < 18; s++) {
      const sx = -0.54 + s * 0.063;
      const isSnapped = tier >= 3 && (s === 10 || s === 13);
      if (isSnapped) {
        // T3 绷断弹出的卷曲铜弦
        cylinder(bodyG, brassMat, [sx, 0.79, -0.18], [sx + 0.04, 0.94, 0.02], 0.004, 5);
        cylinder(bodyG, brassMat, [sx + 0.03, 1.14, -0.18], [sx - 0.05, 1.03, -0.01], 0.004, 5);
      } else {
        cylinder(bodyG, brassMat, [sx, 0.79, -0.19], [sx + 0.04, 1.15, -0.19], 0.0038, 4);
      }
    }
    // 16 枚羊毛毡击弦槌：single instanced lathe (rod + felt bulb) so the whole
    // hammer rack costs ONE draw call while still individually kicking in `play`.
    const hammerMeshes = [];
    for (let h = 0; h < 16; h++) {
      const jammed = tier >= 3 && (h === 9 || h === 12 || h === 14);
      const baseRx = jammed ? 0.36 : -0.05;
      hammerMeshes.push({ idx: h, x: -0.50 + h * 0.066, y: 0.81, z: -0.11, baseRx, curX: baseRx });
    }
    const hammerGeo = new T.LatheGeometry([
      new T.Vector2(0.0044, 0.000), new T.Vector2(0.0050, 0.030), new T.Vector2(0.0050, 0.104),
      new T.Vector2(0.0065, 0.116), new T.Vector2(0.0145, 0.124), new T.Vector2(0.0185, 0.134),
      new T.Vector2(0.0160, 0.148), new T.Vector2(0.0080, 0.156), new T.Vector2(0.0000, 0.158),
    ], 8);
    hammerGeo.translate(0, 0, -0.004);
    hammerGeo.scale(1, 1, 0.92);
    {
      const hPos = hammerGeo.attributes.position;
      const hCol = new Float32Array(hPos.count * 3);
      const rawCol = new T.Color(0x9a7e5c);
      const feltCol = new T.Color(tier >= 3 ? 0xc2b69e : 0xf0eadc);
      for (let vi = 0; vi < hPos.count; vi++) {
        const c = hPos.getY(vi) < 0.112 ? rawCol : feltCol;
        hCol[vi * 3] = c.r; hCol[vi * 3 + 1] = c.g; hCol[vi * 3 + 2] = c.b;
      }
      hammerGeo.setAttribute('color', new T.Float32BufferAttribute(hCol, 3));
    }
    const hammerIM = new T.InstancedMesh(hammerGeo, toon(0xffffff, { vertices: true }), hammerMeshes.length);
    hammerIM.name = 'piano_hammers';
    hammerIM.frustumCulled = false;
    hammerIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    bodyG.add(hammerIM);
    const _hmM = new T.Matrix4(), _hmQ = new T.Quaternion(), _hmE = new T.Euler(), _hmP = new T.Vector3(), _hmS = new T.Vector3(1, 1, 1);
    const _syncHammer = (hm) => {
      _hmP.set(hm.x, hm.y, hm.z); _hmE.set(hm.curX, 0, 0); _hmQ.setFromEuler(_hmE);
      _hmM.compose(_hmP, _hmQ, _hmS); hammerIM.setMatrixAt(hm.idx, _hmM);
    };
    hammerMeshes.forEach((hm) => _syncHammer(hm));
    hammerIM.instanceMatrix.needsUpdate = true;
    // 顶部横弦（掀顶盖可见）
    for (let s = 0; s < 14; s++) {
      const sx = -0.52 + s * 0.08;
      cylinder(bodyG, brassMat, [sx, 1.168, -0.34], [sx + (tier >= 3 && s === 5 ? 0.05 : 0), 1.168, -0.04], 0.004, 4);
    }

    // 前上装饰嵌板（T0/T1 完整闭合；T2 松脱微翘；T3 断裂成两截：左半斜挂、右半脱落靠地，露出内部铜弦与击弦槌！）
    if (tier < 3) {
      const fp = box(bodyG, panelWoodMat, 0, 0.99, 0.068, 1.24, 0.38, 0.028, true);
      if (tier === 2) { fp.rotation.x = 0.05; fp.rotation.z = -0.018; fp.position.z = 0.078; }
    } else {
      // T3 左半块歪斜挂在框架上，右侧锯齿断茬露出浅木芯
      const leftPanel = group(bodyG, -0.30, 0.94, 0.082);
      leftPanel.rotation.set(0.08, 0.04, -0.11);
      box(leftPanel, panelWoodMat, 0, 0, 0, 0.60, 0.31, 0.028, true);
      box(leftPanel, rawWoodMat, 0.305, 0, 0, 0.014, 0.30, 0.026);
      // T3 右半块脱落斜靠在琴体右侧地面上（实时 Box3 精准贴地 y=0，彻底杜绝负 Y 抬升琴体悬空！）
      const fallenPanel = group(bodyG, 0.82, 0.32, 0.12);
      var _opFallenPanel = fallenPanel;
      fallenPanel.rotation.set(0.10, -0.35, -1.24);
      box(fallenPanel, panelWoodMat, 0, 0, 0, 0.56, 0.31, 0.028, true);
      box(fallenPanel, rawWoodMat, -0.285, 0, 0, 0.014, 0.30, 0.026);
      fallenPanel.updateMatrixWorld(true);
      const _fpBox = new T.Box3().setFromObject(fallenPanel);
      if (isFinite(_fpBox.min.y)) fallenPanel.position.y -= _fpBox.min.y;
    }

    // 乐谱托条 + 键根红呢毡 + 键盘托台 + 左右护耳
    const rail = box(bodyG, trimWoodMat, 0, 0.805, 0.092, 1.26, 0.024, 0.042);
    if (tier >= 3) rail.rotation.z = -0.022;
    box(bodyG, feltMat, 0, 0.692, 0.122, 1.17, 0.012, 0.016);
    box(bodyG, bodyWoodMat, 0, 0.598, 0.16, 1.42, 0.146, 0.32, true);
    for (const sx of [-0.665, 0.665]) {
      box(bodyG, trimWoodMat, sx, 0.705, 0.20, 0.068, 0.085, 0.24, true);
    }
    // 双前承重柱 + 铜脚套（严密贴地 y=0）
    for (const lx of [-0.614, 0.614]) {
      box(bodyG, bodyWoodMat, lx, 0.295, 0.275, 0.076, 0.54, 0.068, true);
      box(bodyG, brassMat, lx, 0.018, 0.275, 0.082, 0.036, 0.074);
    }
    // 底部前踢脚板与踏板黑底凹框
    box(bodyG, trimWoodMat, 0, 0.07, 0.075, 1.32, 0.14, 0.035);
    box(bodyG, darkIntMat, 0, 0.088, 0.094, 0.32, 0.09, 0.018);

    // T3 底部角落散落干叶与枯灰细节
    if (tier >= 3) {
      const lfMat = toon(0x7c5a34);
      for (const [lx, lz, rot] of [[-0.52, 0.42, 0.5], [0.58, 0.38, -0.8], [0.72, 0.28, 1.2], [-0.46, 0.50, -0.3]]) {
        const lf = new T.Mesh(new T.CylinderGeometry(0.032, 0.018, 0.004, 6), lfMat);
        lf.scale.set(1.3, 1, 0.7);
        lf.position.set(lx, 0.004, lz);
        lf.rotation.y = rot;
        bodyG.add(lf);
      }
    }

    // 2) lidG: 后铰链可掀顶盖（T3 一侧铰链脱扣、大角度斜掀歪斜卡住）
    const lidPivot = group(lidG, 0, 1.182, -0.415, 'lidPivot');
    rounded(lidPivot, trimWoodMat, 0, 0.026, 0.252, 1.44, 0.056, 0.54, 0.014);
    for (const hx of [-0.46, 0.46]) box(lidPivot, lidHingeMat, hx, 0.002, 0.005, 0.06, 0.012, 0.025);
    if (tier === 2) {
      // Static prop stick stays untagged so it merges into the shell instead of
      // adding its own guard-context draw call at wear tier 2.
      cylinder(lidG, trimWoodMat, [0.58, 1.175, 0.02], [0.58, 1.245, 0.02], 0.009, 6);
    }
    const baseLidAngle = tier === 2 ? -0.15 : tier >= 3 ? -0.34 : 0.0;
    lidPivot.rotation.x = baseLidAngle;
    if (tier >= 3) {
      lidPivot.rotation.z = 0.065;
      lidPivot.rotation.y = -0.04;
    }

    // 3) keysG: 25 white + 17 black keys = ONE InstancedMesh (unit box, per-instance
    // colour + transform). Wave playback only refreshes instance matrices, so all 42
    // keys cost 1 DC while staying individually animated.
    const whiteKeys = [];
    const blackKeySpecs = [];
    const sunkSet = tier === 2 ? new Set([7, 16]) : tier >= 3 ? new Set([3, 8, 12, 19, 22]) : new Set();
    const missSet = tier >= 3 ? new Set([6, 14, 15]) : new Set();
    for (let i = 0; i < 25; i++) {
      const x = -0.554 + i * 0.046;
      if (!missSet.has(i)) {
        const isSunk = sunkSet.has(i);
        const baseRotX = isSunk ? 0.11 : (tier >= 3 ? (rnd() - 0.5) * 0.03 : 0);
        const baseRotZ = (tier >= 3 && (i === 10 || i === 18)) ? (i === 10 ? 0.06 : -0.07) : 0;
        const kMat = (tier >= 3 && (i % 5 === 2)) ? dirtyIvory : ivoryMat;
        whiteKeys.push({ idx: i, x, baseRotX, baseRotZ, curX: baseRotX, color: kMat.color.getHex() });
      } else {
        // 缺键处露出下方深棕裸木键杆（静态，并入共享木纹批次）
        box(keysG, rawWoodMat, x, 0.665, 0.195, 0.024, 0.012, 0.16);
      }
      if (i % 7 !== 2 && i % 7 !== 6 && i < 24) {
        if (tier >= 3 && i === 14) continue; // T3 缺失一枚黑键
        blackKeySpecs.push({
          x: x + 0.025, y: 0.701, z: 0.194,
          rx: (tier >= 3 && i === 5) ? 0.14 : 0,
          ry: (tier >= 3 && i === 13) ? 0.12 : 0,
          rz: (tier >= 3 && i === 13) ? 0.22 : 0,
          sx: 0.023, sy: 0.026, sz: 0.142,
          color: ebonyMat.color.getHex(),
        });
      }
    }
    const keyIM = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), toon(0xffffff), whiteKeys.length + blackKeySpecs.length);
    keyIM.name = 'piano_keys';
    keyIM.frustumCulled = false;
    keyIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    keysG.add(keyIM);
    const _pkM = new T.Matrix4(), _pkQ = new T.Quaternion(), _pkE = new T.Euler(), _pkP = new T.Vector3(), _pkS = new T.Vector3(1, 1, 1);
    const _pkOff = new T.Matrix4().makeTranslation(0, 0, 0.111).multiply(new T.Matrix4().makeScale(0.043, 0.022, 0.222));
    const _pkColor = new T.Color();
    const _syncWhiteKey = (k) => {
      _pkP.set(k.x, 0.680, 0.128);
      _pkE.set(k.curX, 0, k.baseRotZ || 0);
      _pkQ.setFromEuler(_pkE);
      _pkM.compose(_pkP, _pkQ, _pkS);
      _pkM.multiply(_pkOff);
      keyIM.setMatrixAt(k.instance, _pkM);
    };
    let _ki = 0;
    whiteKeys.forEach((k) => {
      k.instance = _ki;
      _syncWhiteKey(k);
      keyIM.setColorAt(_ki, _pkColor.setHex(k.color));
      _ki++;
    });
    for (const bk of blackKeySpecs) {
      _pkP.set(bk.x, bk.y, bk.z); _pkE.set(bk.rx, bk.ry, bk.rz); _pkQ.setFromEuler(_pkE); _pkS.set(bk.sx, bk.sy, bk.sz);
      _pkM.compose(_pkP, _pkQ, _pkS);
      keyIM.setMatrixAt(_ki, _pkM);
      keyIM.setColorAt(_ki, _pkColor.setHex(bk.color));
      _ki++;
    }
    if (keyIM.instanceColor) keyIM.instanceColor.needsUpdate = true;
    keyIM.instanceMatrix.needsUpdate = true;
    keyIM.userData.interactTag = 'play'; // keys are the play target; missing-key rails stay static/mergeable

    // 4) pedG: 3 brass pedals — one InstancedMesh for combined visuals and
    // lightweight Object3D pivots for the per-pedal colliders + playable animation.
    const pedalMeshes = [];
    for (let i = 0; i < 3; i++) {
      const pn = new T.Object3D();
      pn.name = `pedal_${i}`;
      pn.position.set(-0.088 + i * 0.088, 0.085, 0.148);
      if (tier >= 3 && i === 0) pn.rotation.x = 0.24;
      pedG.add(pn);
      pedalMeshes.push(pn);
    }
    const pedalIM = new T.InstancedMesh(new T.BoxGeometry(0.034, 0.020, 0.112), brassMat, pedalMeshes.length);
    pedalIM.name = 'piano_pedals';
    pedalIM.frustumCulled = false;
    pedalIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    pedG.add(pedalIM);
    const _pdM = new T.Matrix4(), _pdOne = new T.Vector3(1, 1, 1);
    const _syncPedal = (i) => {
      const pn = pedalMeshes[i];
      _pdM.compose(pn.position, pn.quaternion, _pdOne);
      pedalIM.setMatrixAt(i, _pdM);
    };
    for (let i = 0; i < 3; i++) _syncPedal(i);
    pedalIM.instanceMatrix.needsUpdate = true;

    // 5) scoreG: 乐谱架上泛黄乐谱（T3 多张散落地面与键盘旁）
    const scoreStand = group(scoreG, -0.22, 0.935, 0.106, 'scoreStand');
    scoreStand.rotation.x = -0.22;
    if (tier < 3) {
      box(scoreStand, scoreMat, 0.10, 0, 0, 0.188, 0.235, 0.008);
      box(scoreStand, scoreMat, 0.296, 0, -0.005, 0.188, 0.235, 0.008);
    } else {
      // T3 一张歪斜卡在左半板上，两张散落地面
      const tilted = box(scoreStand, scoreMat, -0.06, -0.02, 0.01, 0.185, 0.23, 0.007);
      tilted.rotation.z = -0.28;
      const p1 = box(scoreG, scoreMat, 0.34, 0.005, 0.56, 0.19, 0.005, 0.24);
      p1.rotation.y = 0.52;
      const p2 = box(scoreG, scoreMat, 0.16, 0.008, 0.68, 0.185, 0.005, 0.23);
      p2.rotation.y = -0.38;
      var _opTiltedScore = tilted, _opFloorP1 = p1, _opFloorP2 = p2;
    }

    // 6) stoolG: 独立可推动昭和红丝绒软垫木琴凳（与 seating/pianoStool 同源高精造型：黄铜脚套 + 双侧升降旋钮 + 独立物理 rig！）
    const stoolX = tier >= 3 ? -0.38 : -0.20 + (rnd() - 0.5) * 0.08;
    const stoolZ = tier >= 3 ? 0.78 : 0.64;
    const stoolYaw = tier >= 3 ? 0.62 : 0.26 + (rnd() - 0.5) * 0.16;
    const stoolRoot = group(stoolG, stoolX, 0, stoolZ, 'stoolRoot');
    stoolRoot.rotation.order = 'YXZ';
    stoolRoot.rotation.y = stoolYaw;
    const stoolTilt = group(stoolRoot, 0, 0, 0, 'stoolTilt');
    rounded(stoolTilt, velvetMat, 0, 0.440, 0, 0.464, 0.074, 0.334, 0.026);
    box(stoolTilt, trimWoodMat, 0, 0.376, 0, 0.434, 0.048, 0.304, true);
    for (const sgn of [-1, 1]) {
      cylinder(stoolTilt, lidHingeMat, [sgn * 0.217, 0.376, 0], [sgn * 0.236, 0.376, 0], 0.010, 10);
      cylinder(stoolTilt, ebonyMat, [sgn * 0.236, 0.376, 0], [sgn * 0.254, 0.376, 0], 0.024, 12);
    }
    for (const lx of [-0.186, 0.186]) for (const lz of [-0.126, 0.126]) {
      box(stoolTilt, bodyWoodMat, lx, 0.194, lz, 0.042, 0.344, 0.042, true);
      box(stoolTilt, lidHingeMat,    lx, 0.012, lz, 0.044, 0.024, 0.044, false);
    }
    box(stoolTilt, trimWoodMat, 0, 0.115, -0.126, 0.356, 0.024, 0.024);
    box(stoolTilt, trimWoodMat, 0, 0.115,  0.126, 0.356, 0.024, 0.024);
    box(stoolTilt, trimWoodMat, -0.186, 0.115, 0, 0.024, 0.024, 0.236);
    box(stoolTilt, trimWoodMat,  0.186, 0.115, 0, 0.024, 0.024, 0.236);
    if (tier >= 3) {
      stoolTilt.rotation.x = Math.PI * 0.5;
      stoolTilt.position.set(0, 0.167, -0.22);
    }
    root.userData.pianoStoolSpec = {
      stoolRoot,
      stoolTilt,
      initX: stoolX,
      initZ: stoolZ,
      initYaw: stoolYaw,
      initTipped: tier >= 3,
    };

    // 弹奏音符/灰尘微粒池
    const moteMat = new T.MeshBasicMaterial({ color: tier >= 3 ? 0xc8bfa8 : 0xffe49a, transparent: true, opacity: 0.82 });
    const moteGeo = new T.SphereGeometry(0.014, 6, 5);
    const motes = [];
    for (let i = 0; i < 10; i++) {
      const m = new T.Mesh(moteGeo, moteMat);
      m.visible = false;
      keysG.add(m);
      motes.push({ mesh: m, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
    }

    HKP.snapToGround(root, 0);

    // 精准碰撞体（含 T3 倾倒琴凳与脱落前板）
    const colliders = [
      { type: 'box', tag: 'trunk', center: [0, 0.60, -0.16], size: [1.44, 1.20, 0.52] },
      { type: 'box', tag: 'bough', center: [0, 0.026, 0.252], size: [1.44, 0.06, 0.54], bindTo: lidPivot },
      { type: 'box', tag: 'bough', center: [0, 0.598, 0.16], size: [1.42, 0.15, 0.32] },
      { type: 'box', tag: 'bough', center: [0, 0.695, 0.19], size: [1.34, 0.11, 0.32] },
      { type: 'box', tag: 'bough', center: [-0.614, 0.34, 0.20], size: [0.12, 0.68, 0.24] },
      { type: 'box', tag: 'bough', center: [ 0.614, 0.34, 0.20], size: [0.12, 0.68, 0.24] },
      // 3 根黄铜踏板（跟随动态踩踏）
      ...pedalMeshes.map(pm => ({ type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.036, 0.024, 0.115], bindTo: pm })),
      // 乐谱架可拾取乐谱（T3 仅左页残存斜挂，精准绑定 _opTiltedScore；T0-T2 绑定双页展开）
      ...(tier >= 3 && typeof _opTiltedScore !== 'undefined'
        ? [{ type: 'box', tag: 'pickup', center: [0, 0, 0], size: [0.19, 0.235, 0.016], bindTo: _opTiltedScore }]
        : [{ type: 'box', tag: 'pickup', center: [0.198, 0, 0], size: [0.40, 0.24, 0.024], bindTo: scoreStand }]),
      // 独立琴凳（跟随正放/翻倒）
      { type: 'box', tag: 'branch', center: [0, 0.435, 0], size: [0.46, 0.075, 0.33], bindTo: stoolTilt },
      { type: 'box', tag: 'branch', center: [0, 0.19, 0], size: [0.42, 0.38, 0.30], bindTo: stoolTilt },
    ];
    root.userData.pickupables = [
      { id: 'piano_sheet_music', label: '泛黄钢琴乐谱', mesh: (tier >= 3 && typeof _opTiltedScore !== 'undefined') ? _opTiltedScore : scoreStand, partKey: 'score', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
    ];
    if (tier >= 3) {
      colliders.push(
        { type: 'box', tag: 'bough', center: [0, 1.00, -0.18], size: [1.22, 0.40, 0.18] }
      );
      if (typeof _opFallenPanel !== 'undefined' && _opFallenPanel) {
        colliders.push({ type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.58, 0.31, 0.036], bindTo: _opFallenPanel });
      }
      if (typeof _opFloorP1 !== 'undefined' && _opFloorP1) {
        colliders.push({ type: 'box', tag: 'pickup', center: [0, 0, 0], size: [0.195, 0.016, 0.245], bindTo: _opFloorP1 });
        root.userData.pickupables.push({ id: 'piano_floor_sheet_1', label: '散落乐谱残页（左）', mesh: _opFloorP1, partKey: 'score', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
      }
      if (typeof _opFloorP2 !== 'undefined' && _opFloorP2) {
        colliders.push({ type: 'box', tag: 'pickup', center: [0, 0, 0], size: [0.19, 0.016, 0.235], bindTo: _opFloorP2 });
        root.userData.pickupables.push({ id: 'piano_floor_sheet_2', label: '散落乐谱残页（右）', mesh: _opFloorP2, partKey: 'score', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
      }
      colliders.push(
        { type: 'box', tag: 'branch', center: [-0.52, 0.01, 0.42], size: [0.10, 0.02, 0.09] },
        { type: 'box', tag: 'branch', center: [ 0.58, 0.01, 0.38], size: [0.10, 0.02, 0.09] },
        { type: 'box', tag: 'branch', center: [-0.46, 0.01, 0.50], size: [0.10, 0.02, 0.08] }
      );
    }
    _ifBindColliders(root, colliders);
    _ifTag(root, { body: bodyG, lid: lidG, keys: keysG, pedals: pedG, score: scoreG, stool: stoolG });
    lidPivot.userData.interactTag = 'lid'; // only the moving lid is the click target

    let playTimer = 0;
    let lidOpen = false;
    let targetLidAngle = baseLidAngle;
    let localT = 0;
    let moteAcc = 0;

    function spawnMote(kx) {
      const mt = motes.find(it => it.life <= 0);
      if (!mt) return;
      mt.life = 1.0; mt.maxLife = 1.0 + Math.random() * 0.4;
      mt.mesh.position.set(kx, 0.72, 0.24);
      mt.vx = (Math.random() - 0.5) * 0.12;
      mt.vy = 0.22 + Math.random() * 0.14;
      mt.vz = (Math.random() - 0.5) * 0.08;
      mt.mesh.visible = true;
    }

    HKP.attachElectronicFX(root, {
      id: 'oldPiano',
      label: '昭和立式旧钢琴',
      initialStatus: tier >= 3 ? '前板垮塌、琴弦绷断，点击可试奏走音残音并掀动顶盖' : '点击触发琴键波浪弹奏残音，或开合顶盖查看内部琴弦',
      quickButtons: [
        { label: '🎹 弹奏残音', tag: 'play' },
        { label: '🎵 开合顶盖', tag: 'lid' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'play';
        if (tag === 'lid') {
          lidOpen = !lidOpen;
          targetLidAngle = lidOpen ? -0.52 : baseLidAngle;
          api.statusText = lidOpen ? '顶盖已掀开，露出内部黄铜琴弦与铸铁弦框' : '顶盖已合回原位';
        } else {
          playTimer = 2.6;
          api.statusText = tier >= 3 ? '残键起落走音，击弦槌卡顿并扬起陈年积灰…' : '琴键波浪起伏，奏响一段温暖的昭和残音…';
        }
      },
      onReset(api) {
        playTimer = 0;
        lidOpen = false;
        targetLidAngle = baseLidAngle;
        lidPivot.rotation.x = baseLidAngle;
        whiteKeys.forEach(k => { k.curX = k.baseRotX; _syncWhiteKey(k); });
        hammerMeshes.forEach(hm => { hm.curX = hm.baseRx; _syncHammer(hm); });
        keyIM.instanceMatrix.needsUpdate = true;
        hammerIM.instanceMatrix.needsUpdate = true;
        pedalMeshes[2].rotation.x = 0;
        _syncPedal(2);
        pedalIM.instanceMatrix.needsUpdate = true;
        motes.forEach(m => { m.life = 0; m.mesh.visible = false; });
        api.statusText = '已复位至初始状态';
      },
      onUpdate(dt) {
        const cdt = Math.min(dt, 0.05);
        localT += cdt;
        lidPivot.rotation.x += (targetLidAngle - lidPivot.rotation.x) * Math.min(1, cdt * 5.5);

        if (playTimer > 0) {
          playTimer = Math.max(0, playTimer - cdt);
          const wavePos = (2.6 - playTimer) * 9.5;
          whiteKeys.forEach(k => {
            const dist = Math.abs(k.idx - (wavePos % 25));
            const press = dist < 1.3 ? Math.cos(dist * Math.PI * 0.38) * 0.075 : 0;
            k.curX = k.baseRotX + press;
            _syncWhiteKey(k);
          });
          hammerMeshes.forEach((hm, idx) => {
            const dist = Math.abs(idx * 1.5 - (wavePos % 25));
            const kick = dist < 1.6 ? -0.22 * Math.cos(dist * Math.PI * 0.3) : 0;
            hm.curX = hm.baseRx + kick;
            _syncHammer(hm);
          });
          keyIM.instanceMatrix.needsUpdate = true;
          hammerIM.instanceMatrix.needsUpdate = true;
          pedalMeshes[2].rotation.x = 0.14 * Math.min(1, playTimer);
          _syncPedal(2);
          pedalIM.instanceMatrix.needsUpdate = true;
          moteAcc += cdt;
          if (moteAcc > 0.18) {
            moteAcc = 0;
            const curKey = whiteKeys[Math.floor(wavePos) % whiteKeys.length];
            if (curKey) spawnMote(curKey.x);
          }
        } else {
          whiteKeys.forEach(k => {
            k.curX += (k.baseRotX - k.curX) * Math.min(1, cdt * 8);
            _syncWhiteKey(k);
          });
          hammerMeshes.forEach(hm => {
            hm.curX += (hm.baseRx - hm.curX) * Math.min(1, cdt * 8);
            _syncHammer(hm);
          });
          keyIM.instanceMatrix.needsUpdate = true;
          hammerIM.instanceMatrix.needsUpdate = true;
          pedalMeshes[2].rotation.x += (0 - pedalMeshes[2].rotation.x) * Math.min(1, cdt * 8);
          _syncPedal(2);
          pedalIM.instanceMatrix.needsUpdate = true;
        }

        for (const mt of motes) {
          if (mt.life <= 0) continue;
          mt.life -= cdt;
          if (mt.life <= 0) {
            mt.mesh.visible = false;
          } else {
            mt.mesh.position.x += mt.vx * cdt;
            mt.mesh.position.y += mt.vy * cdt;
            mt.mesh.position.z += mt.vz * cdt;
            const s = Math.sin((mt.life / mt.maxLife) * Math.PI);
            mt.mesh.scale.setScalar(0.5 + s * 0.8);
          }
        }
      },
    });

    root.userData.__hkAllowGuardedFlatten = true;
    {
      const dynParts = [lidPivot, keyIM, hammerIM, pedalIM];
      for (let i = 0; i < pedalMeshes.length; i++) dynParts.push(pedalMeshes[i]);
      for (let i = 0; i < motes.length; i++) dynParts.push(motes[i].mesh);
      root.userData.__hkDynamicParts = dynParts;
    }
    return HKP.finalizeProp(root, { body: bodyG, lid: lidG, keys: keysG, pedals: pedG, score: scoreG, stool: stoolG }, 'interior_furnishings/oldPiano', seed, weathering);
  }

  // ==================== 6. 商店卧式冷菓冰柜（chestFreezer · v3.0 精修版：真中空霜冻内胆+提篮 / 双错轨玻璃推拉盖 / 冷气雾交互 / 5 部件 / 5 精准碰撞体） ====================
  // ==================== 5B. 单一组件：昭和冷饮冰品（frozenTreats · 冰棍/纸杯冰淇淋/甜筒，seed 随机口味） ====================
  function buildFrozenTreats(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.25;
    const variant = opts.variant || 'popsicle'; // popsicle | iceCreamCup | iceCreamCone
    const rnd = _ifRng(seed * 37 + variant.length * 13);
    const tier = weathering < 0.18 ? 0 : weathering < 0.48 ? 1 : weathering < 0.76 ? 2 : 3;
    const root = HKP.createPropRoot(parent, opts, `prop_frozentreat_${variant}_t${tier}`);
    const bodyG = group(root, 0, 0, 0, 'treat');

    const flavors = [
      { name: '苏打蓝', outer: 0x6ec6e8, inner: 0xe6f7fc, accent: 0x2d7ea8, label: 'ソーダ' },
      { name: '草莓牛奶', outer: 0xf08ea2, inner: 0xfce9ee, accent: 0xc23e5a, label: 'イチゴ' },
      { name: '宇治抹茶', outer: 0x76b86a, inner: 0xdfefd8, accent: 0x3b6e35, label: 'まっちゃ' },
      { name: '蜜柑橙', outer: 0xf4a84c, inner: 0xfff0d4, accent: 0xc46818, label: 'みかん' },
      { name: '香草牛奶', outer: 0xf6ebd2, inner: 0xfff9ea, accent: 0xb08448, label: 'バニラ' },
      { name: '红豆羊羹', outer: 0x8f4c4c, inner: 0xc99c8e, accent: 0x5c2626, label: 'あずき' },
    ];
    const fl = flavors[Math.floor(rnd() * flavors.length)];
    const woodStickMat = toon(0xd9b982);
    const outerMat = toon(fl.outer);
    const innerMat = toon(fl.inner);
    const wrapMat = new T.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.34, side: T.DoubleSide, depthWrite: false });

    let colSpec;
    if (variant === 'iceCreamCup') {
      // 昭和复古纸杯冰淇淋：锥形印花纸杯 + 白色卷边 + 拱形雪糕球 + 扁平小木勺
      const cupC = document.createElement('canvas'); cupC.width = 128; cupC.height = 64;
      const cx = cupC.getContext('2d');
      cx.fillStyle = '#f8f2e4'; cx.fillRect(0, 0, 128, 64);
      cx.fillStyle = '#' + fl.outer.toString(16).padStart(6, '0');
      cx.fillRect(0, 12, 128, 12); cx.fillRect(0, 48, 128, 8);
      cx.fillStyle = '#' + fl.accent.toString(16).padStart(6, '0');
      cx.font = 'bold 18px sans-serif'; cx.textAlign = 'center'; cx.fillText(fl.label, 64, 42);
      const cupTex = new T.CanvasTexture(cupC); cupTex.colorSpace = T.SRGBColorSpace;
      const cupMat = HKP.makeToonMat({ map: cupTex, color: 0xffffff });
      const cupMesh = new T.Mesh(new T.CylinderGeometry(0.036, 0.027, 0.056, 16), cupMat);
      cupMesh.position.y = 0.028; bodyG.add(cupMesh);
      const rim = new T.Mesh(new T.TorusGeometry(0.0365, 0.0026, 8, 18), toon(0xffffff));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.056; bodyG.add(rim);
      const scoop = new T.Mesh(new T.SphereGeometry(0.033, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), outerMat);
      scoop.position.y = 0.052; bodyG.add(scoop);
      // 扁平小木勺斜插边缘
      const spoon = box(bodyG, woodStickMat, 0.018, 0.068, 0.008, 0.011, 0.042, 0.0025, false);
      spoon.rotation.set(0.25, 0.3, -0.45);
      colSpec = { type: 'cylinder', tag: 'pickup', a: [0, 0, 0], b: [0, 0.082, 0], radius: 0.038, radialSegs: 12, bindTo: bodyG };
    } else if (variant === 'iceCreamCone') {
      // 昭和甜筒脆皮雪糕：菱格华夫筒 + 纸托 + 三层旋转软冰淇淋
      const cone = new T.Mesh(new T.ConeGeometry(0.028, 0.092, 14), toon(0xc9924c));
      cone.rotation.x = Math.PI; cone.position.y = 0.046; bodyG.add(cone);
      const sleeve = new T.Mesh(new T.CylinderGeometry(0.027, 0.015, 0.048, 14, 1, true), toon(fl.inner));
      sleeve.position.y = 0.046; bodyG.add(sleeve);
      for (const [sy, sr] of [[0.096, 0.027], [0.114, 0.021], [0.129, 0.013]]) {
        const swirl = new T.Mesh(new T.SphereGeometry(sr, 12, 9), outerMat);
        swirl.scale.set(1.0, 0.78, 1.0); swirl.position.y = sy; bodyG.add(swirl);
      }
      colSpec = { type: 'cylinder', tag: 'pickup', a: [0, 0, 0], b: [0, 0.142, 0], radius: 0.030, radialSegs: 12, bindTo: bodyG };
    } else {
      // 昭和双色冰棍（popsicle）：圆顶冰体 + 夹心条 + 扁平圆头桦木棒 + 透明包装膜
      const barH = 0.078, barW = 0.042, barD = 0.018;
      // 扁平桦木冰棍棒（绝非细圆棍！）
      box(bodyG, woodStickMat, 0, 0.024, 0, 0.010, 0.048, 0.0032, false);
      // 冰棍主体（下段直身 + 上段圆润拱顶）
      box(bodyG, outerMat, 0, 0.048 + barH * 0.36, 0, barW, barH * 0.72, barD, false);
      const topArch = new T.Mesh(new T.CylinderGeometry(barW * 0.5, barW * 0.5, barD, 14), outerMat);
      topArch.rotation.x = Math.PI / 2; topArch.scale.set(1.0, 1.0, 0.55);
      topArch.position.set(0, 0.048 + barH * 0.72, 0); bodyG.add(topArch);
      // 双色夹心奶条
      box(bodyG, innerMat, 0, 0.048 + barH * 0.22, 0, barW * 1.02, 0.016, barD * 1.02, false);
      // 透明微霜独立包装袋（锯齿封口边）
      box(bodyG, wrapMat, 0, 0.088, 0, barW + 0.014, barH + 0.030, barD + 0.008, false);
      colSpec = { type: 'box', tag: 'pickup', center: [0, 0.072, 0], size: [0.056, 0.145, 0.028], bindTo: bodyG };
    }

    root.userData.flavorName = fl.name;
    root.userData.pickupables = [{
      id: `treat_${variant}_${seed}`,
      label: variant === 'iceCreamCup' ? `${fl.name}纸杯冰淇淋` : variant === 'iceCreamCone' ? `${fl.name}甜筒雪糕` : `${fl.name}冰棍`,
      mesh: bodyG, partKey: 'treat', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'],
    }];
    _ifBindColliders(root, [colSpec]);
    return HKP.finalizeProp(root, { treat: bodyG }, 'interior_furnishings/frozenTreats', seed, weathering);
  }

  function buildChestFreezer(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'shopFreezer';
    const rnd = _ifRng(seed + 610);
    const tier = weathering < 0.18 ? 0 : weathering < 0.48 ? 1 : weathering < 0.76 ? 2 : 3;
    const root = HKP.createPropRoot(parent, opts, `prop_freezer_${variant}`);
    root.userData.__hkAllowGuardedFlatten = true;

    const bodyG  = group(root, 0, 0, 0, 'body');
    const innerG = group(root, 0, 0, 0, 'inner');
    const lidLG  = group(root, 0, 0, 0, 'lidLeft');
    const lidRG  = group(root, 0, 0, 0, 'lidRight');
    const fxG    = group(root, 0, 0, 0, 'fx');

    // [DC] One shared metal texture for the whole shell; the authored colours live in
    // each material's tint and are baked per-vertex by finalizeProp, so body + inner +
    // rails + baskets + sliding-lid frames all merge into a single map batch.
    const metalTex = _ifMetalTex(seed + 11, tier, 0xffffff);
    const bodyMat  = HKP.makeToonMat({ map: metalTex, color: 0xd4dce0 });
    const steelMat = HKP.makeToonMat({ map: metalTex, color: 0x9aa4aa });
    const jadeMat  = HKP.makeToonMat({ map: metalTex, color: tier >= 3 ? 0x4f6d63 : 0x5d9c88 });
    const innerMat = HKP.makeToonMat({ map: metalTex, color: tier >= 3 ? 0x9da2a0 : 0xdcebf0 });
    const darkMat  = HKP.makeToonMat({ map: metalTex, color: 0x282c30 });
    const wireMat  = HKP.makeToonMat({ map: metalTex, color: tier >= 3 ? 0x6e5a4b : 0xb8c2c8 });

    // 玻璃贴图（T0 清透微雾 -> T1/T2 边缘白霜 -> T3 蛛网裂纹与灰尘）
    function makeGlassMat(gSeed) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d'), gr = _ifRng(gSeed);
      ctx.fillStyle = tier >= 3 ? 'rgba(170,182,184,0.34)' : 'rgba(195,228,238,0.26)';
      ctx.fillRect(0, 0, 256, 256);
      // 玻璃边缘冷凝白霜
      const frostAlpha = tier === 0 ? 0.14 : tier === 1 ? 0.24 : tier === 2 ? 0.34 : 0.22;
      const fg = ctx.createRadialGradient(128, 128, 60, 128, 128, 165);
      fg.addColorStop(0, 'rgba(235,248,255,0)');
      fg.addColorStop(1, `rgba(225,244,252,${frostAlpha})`);
      ctx.fillStyle = fg; ctx.fillRect(0, 0, 256, 256);
      // 斜向二次元高光条
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(75, 0); ctx.lineTo(0, 95); ctx.lineTo(0, 50); ctx.closePath(); ctx.fill();
      if (tier >= 3) {
        // 多边形折光碎裂玻璃（碎片高光差 + 双层折光裂纹 + 微碎撞击点）
        HKP.drawShatteredGlass(ctx, 256, 256, {
          seed: gSeed + 31,
          cx: 0.34 + gr() * 0.34,
          cy: 0.32 + gr() * 0.36,
          radiusScale: 0.56,
          spokes: 9,
          rings: 4,
        });
      }
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
      return new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false });
    }
    const glassMatL = makeGlassMat(seed + 71);
    const glassMatR = makeGlassMat(seed + 83);

    // 1) bodyG: 4 只橡胶地脚 + 真实中空冷柜外箱（前/后/左/右四壁+底板，绝不用实心块堵住开口！）
    for (const fx of [-0.54, 0.54]) for (const fz of [-0.26, 0.26]) {
      cylinder(bodyG, darkMat, [fx, 0, fz], [fx, 0.04, fz], 0.032, 8);
    }
    // 外壳底板（y=0.04..0.14）与四周夹层壁（y=0.14..0.72，中空开口 1.08×0.52）
    box(bodyG, bodyMat, 0, 0.09, 0, 1.22, 0.10, 0.66, true);
    box(bodyG, bodyMat, 0, 0.43,  0.295, 1.22, 0.58, 0.07, true);  // 前壁
    box(bodyG, bodyMat, 0, 0.43, -0.295, 1.22, 0.58, 0.07, true);  // 后壁
    box(bodyG, bodyMat, -0.575, 0.43, 0, 0.07, 0.58, 0.52, true);  // 左壁
    box(bodyG, bodyMat,  0.575, 0.43, 0, 0.07, 0.58, 0.52, true);  // 右壁
    // 前立面昭和装饰钢条 + 翡翠绿饰带 + 7 条压缩机散热百叶 + 电源指示灯
    box(bodyG, steelMat, 0, 0.50, 0.335, 1.12, 0.085, 0.018, true);
    box(bodyG, jadeMat,  0, 0.36, 0.336, 1.14, 0.095, 0.016);
    for (let i = 0; i < 7; i++) {
      box(bodyG, darkMat, -0.44, 0.11 + i * 0.032, 0.335, 0.18, 0.014, 0.012);
    }
    const ledMat = new T.MeshBasicMaterial({ color: tier === 0 || tier === 1 ? 0x4ef088 : tier === 2 ? 0xf5a623 : 0x3a3836 });
    const ledMesh = new T.Mesh(new T.SphereGeometry(0.012, 8, 6), ledMat);
    ledMesh.position.set(-0.52, 0.50, 0.346);
    bodyG.add(ledMesh);
    // 前立面物理电源拨动开关（带 interactTag='power'，可直接瞄准按 E 或点侧栏按钮启停冷柜灯光/冷气/指示灯！）
    const swG = group(bodyG, -0.44, 0.50, 0.348, 'cf_power_switch');
    box(swG, darkMat, 0, 0, 0, 0.048, 0.042, 0.016, false);
    const swRocker = box(swG, HKP.makeToonMat({ map: metalTex, color: 0xc83a2e }), 0, 0, 0.011, 0.028, 0.022, 0.014, false);
    swRocker.rotation.x = tier < 3 ? -0.28 : 0.28;
    swG.userData.interactTag = 'power';
    ledMesh.userData.interactTag = 'power';

    // 顶口不锈钢滑轨外框（四条独立边框，中间完全镂空）
    box(bodyG, steelMat, 0, 0.745,  0.305, 1.24, 0.052, 0.062, true); // 前轨框
    box(bodyG, steelMat, 0, 0.745, -0.305, 1.24, 0.052, 0.062, true); // 后轨框
    box(bodyG, steelMat, -0.59, 0.745, 0, 0.062, 0.052, 0.548, true); // 左轨框
    box(bodyG, steelMat,  0.59, 0.745, 0, 0.062, 0.052, 0.548, true); // 右轨框

    // 昭和复古「冷菓 / アイスクリーム」前铭牌
    const plaqueTex = vintagePrint('冷菓', 'アイスクリーム', tier >= 3 ? '#8c9689' : '#a9c1a2', tier >= 3 ? '#46544d' : '#476f63', false, 256, 128);
    plaque(bodyG, 0.46, 0.16, 0.22, 0.36, 0.346, plaqueTex);

    // 2) innerG: 真中空霜冻内胆衬壁 + 中央分隔冷管 + 左右双金属提篮
    box(innerG, innerMat, 0, 0.155, 0, 1.07, 0.03, 0.51);            // 内胆底板
    box(innerG, innerMat, 0, 0.44,  0.252, 1.07, 0.54, 0.016);       // 内前壁
    box(innerG, innerMat, 0, 0.44, -0.252, 1.07, 0.54, 0.016);       // 内后壁
    box(innerG, innerMat, -0.532, 0.44, 0, 0.016, 0.54, 0.50);       // 内左壁
    box(innerG, innerMat,  0.532, 0.44, 0, 0.016, 0.54, 0.50);       // 内右壁
    // 中央不锈钢隔梁
    box(innerG, steelMat, 0, 0.695, 0, 0.024, 0.024, 0.52);

    // 两个金属网格提篮（挂在左右内沿，T3 右侧提篮歪落内胆底部）
    function makeBasket(parentG, bx, by, bz, tiltZ) {
      const bg = group(parentG, bx, by, bz);
      bg.rotation.z = tiltZ;
      const bw = 0.44, bh = 0.24, bd = 0.42;
      // 顶部挂耳边框
      box(bg, wireMat, 0, bh * 0.5, -bd * 0.5, bw, 0.012, 0.012);
      box(bg, wireMat, 0, bh * 0.5,  bd * 0.5, bw, 0.012, 0.012);
      box(bg, wireMat, -bw * 0.5, bh * 0.5, 0, 0.012, 0.012, bd + 0.06);
      box(bg, wireMat,  bw * 0.5, bh * 0.5, 0, 0.012, 0.012, bd + 0.06);
      // 底部与四立棱线
      box(bg, wireMat, 0, -bh * 0.5, -bd * 0.5, bw, 0.010, 0.010);
      box(bg, wireMat, 0, -bh * 0.5,  bd * 0.5, bw, 0.010, 0.010);
      box(bg, wireMat, -bw * 0.5, -bh * 0.5, 0, 0.010, 0.010, bd);
      box(bg, wireMat,  bw * 0.5, -bh * 0.5, 0, 0.010, 0.010, bd);
      for (const cx of [-bw * 0.5, 0, bw * 0.5]) for (const cz of [-bd * 0.5, bd * 0.5]) {
        box(bg, wireMat, cx, 0, cz, 0.009, bh, 0.009);
      }
      for (let i = -2; i <= 2; i++) {
        box(bg, wireMat, i * 0.08, -bh * 0.5, 0, 0.007, 0.007, bd);
      }
    }
    makeBasket(innerG, -0.265, 0.57, 0, 0);
    if (tier >= 3) {
      makeBasket(innerG, 0.25, 0.30, 0.01, -0.14);
    } else {
      makeBasket(innerG, 0.265, 0.57, 0, 0);
    }

    // 3) lidLG (上轨 y=0.768) & 4) lidRG (下轨 y=0.748)：真实错轨双推拉玻璃盖，零穿模零 Z-fighting！
    function buildSlidingLid(targetG, glassMat, handleSide) {
      const lw = 0.56, ld = 0.54;
      // 铝合金四边框
      box(targetG, steelMat, 0, 0, -ld * 0.5 + 0.018, lw, 0.022, 0.036);
      box(targetG, steelMat, 0, 0,  ld * 0.5 - 0.018, lw, 0.022, 0.036);
      box(targetG, steelMat, -lw * 0.5 + 0.018, 0, 0, 0.036, 0.022, ld - 0.072);
      box(targetG, steelMat,  lw * 0.5 - 0.018, 0, 0, 0.036, 0.022, ld - 0.072);
      // 透明霜冻玻璃板
      const pane = new T.Mesh(new T.PlaneGeometry(lw - 0.068, ld - 0.068), glassMat);
      pane.rotation.x = -Math.PI / 2;
      targetG.add(pane);
      // 黑色推拉把手
      box(targetG, darkMat, handleSide * (lw * 0.5 - 0.048), 0.018, 0, 0.026, 0.020, 0.16);
    }
    buildSlidingLid(lidLG, glassMatL, -1);
    buildSlidingLid(lidRG, glassMatR,  1);

    const restLeftX  = tier === 2 ? -0.14 : tier >= 3 ? -0.10 : -0.282;
    const restRightX = tier >= 3 ? 0.24 : 0.282;
    lidLG.position.set(restLeftX, 0.766, 0);
    lidRG.position.set(restRightX, 0.744, 0);
    if (tier >= 3) {
      lidLG.rotation.y = 0.055;
      lidRG.rotation.y = -0.04;
    }

    // 5) fxG: 开盖溢出的柔和冷气白雾（T3 断电改为极淡微尘）
    const mistMat = new T.MeshBasicMaterial({
      color: tier >= 3 ? 0xc2bcb0 : 0xe4f5ff,
      transparent: true,
      opacity: tier >= 3 ? 0.24 : 0.42,
      depthWrite: false,
    });
    const mistGeo = new T.SphereGeometry(0.055, 8, 6);
    const mists = [];
    for (let i = 0; i < 12; i++) {
      const m = new T.Mesh(mistGeo, mistMat);
      m.visible = false;
      m.position.set(0, 0.68, 0); // 预置冷气初始高度，避免隐藏雾气球把整柜 snapToGround 抬离地面 5.5cm
      fxG.add(m);
      m.raycast = () => {};
      mists.push({ mesh: m, life: 0, maxLife: 1.4, vx: 0, vy: 0, vz: 0 });
    }

    HKP.snapToGround(root, 0);

    // [组合场景] 直接复用单一组件：buildFrozenTreats（冰棍/纸杯冰淇淋/甜筒）+ buildBottlesAndCans（冰镇饮料）
    // 根据 seed 随机组合种类、口味、数量与自然斜躺/层叠摆放，每件均注册可拾取 pickup 碰撞体！
    root.userData.isComposition = true;
    root.userData.composedOf = [
      'HKProps.buildFrozenTreats (昭和冰棍 / 纸杯冰淇淋 / 甜筒雪糕)',
      'HKProps.buildBottlesAndCans (波子汽水 / 易拉罐汽水 / 冰镇罐装咖啡)',
    ];
    const cfCols = [
      ...HKP.colliderHollowBox('freezer_body', -0.62, 0.62, 0.0, 0.772, -0.365, 0.365, { wallT: 0.055, bottomT: 0.14 }),
      HKP.colliderFromNode(lidLG, { id: 'freezer_lid_l', kind: 'door' }),
      HKP.colliderFromNode(lidRG, { id: 'freezer_lid_r', kind: 'door' }),
    ].filter(Boolean);
    // 彻底移除旧版 13 个静态 ghost 碰撞盒，改为由真实提篮底板导出的 placementSlots（0 幽灵碰撞盒 / 0 下沉！）
    root.userData.pickupables = [];
    _ifBindColliders(root, cfCols);

    _ifTag(root, { body: bodyG, inner: innerG, lidLeft: lidLG, lidRight: lidRG, fx: fxG });
    lidLG.userData.interactTag = 'left';
    lidRG.userData.interactTag = 'right';

    // 交互：推开左盖 / 推开右盖 / 电源总开关（控制指示灯 + 内部冷光 + 冷气白雾）
    let powerOn = tier < 3;
    let leftOpen = tier >= 2;
    let rightOpen = false;
    let localT = 0;
    let mistAcc = 0;
    // 左右玻璃盖统一走 HKOverviewInteract 平滑三次缓动队列（Class A 防瞬移）
    const _lidClosedX = -0.282;
    const _lidOpenLeftX = 0.14;
    const _lidOpenRightX = -0.14;
    const _initLeftRatio = Math.max(0, Math.min(1, (restLeftX - _lidClosedX) / (_lidOpenLeftX - _lidClosedX)));
    const itFreezerLidLeft = {
      id: 'freezerLidLeft', label: '左玻璃盖', value: _initLeftRatio,
      setValue(v) {
        const cl = Math.max(0, Math.min(1, Number(v) || 0));
        this.value = cl;
        lidLG.position.x = _lidClosedX + (_lidOpenLeftX - _lidClosedX) * cl;
      },
    };
    const itFreezerLidRight = {
      id: 'freezerLidRight', label: '右玻璃盖', value: 0,
      setValue(v) {
        const cl = Math.max(0, Math.min(1, Number(v) || 0));
        this.value = cl;
        lidRG.position.x = restRightX + (_lidOpenRightX - restRightX) * cl;
      },
    };
    itFreezerLidLeft.setValue(_initLeftRatio);
    itFreezerLidRight.setValue(0);

    function syncPowerVisuals() {
      swRocker.rotation.x = powerOn ? -0.28 : 0.28;
      if (!powerOn) {
        ledMat.color.setHex(0x3a3836);
      } else {
        ledMat.color.setHex(tier >= 2 ? 0xf5a623 : 0x4ef088);
      }
    }
    syncPowerVisuals();
    root.userData.isFreezerPowerOn = () => powerOn;

    // 真实提篮底板顶面（makeBasket: by=0.57, bh=0.24, 底线粗0.010 -> topY=0.455；T3右篮落底 by=0.30 -> topY=0.185）
    const leftBasketTopY  = 0.455;
    const rightBasketTopY = tier >= 3 ? 0.185 : 0.455;
    const rightBasketX    = tier >= 3 ? 0.25  : 0.265;
    const isLeftLidOpen   = () => lidLG.position.x > -0.18;
    const isRightLidOpen  = () => lidRG.position.x < 0.18;
    root.userData.placementSlots = [
      { id: 'cf_left_0',  label: '左篮冰棍位',   category: 'freezer_basket', x: -0.36, surfaceTopY: leftBasketTopY,  z: -0.08, yaw: 0.15,  clearH: 0.275, halfX: 0.08, halfZ: 0.08, requireOpenFn: isLeftLidOpen,  initialItemKey: 'frozenTreats:popsicle',      seed: 621 },
      { id: 'cf_left_1',  label: '左篮雪糕杯1',  category: 'freezer_basket', x: -0.36, surfaceTopY: leftBasketTopY,  z:  0.02, yaw: -0.10, clearH: 0.275, halfX: 0.08, halfZ: 0.08, requireOpenFn: isLeftLidOpen,  initialItemKey: 'frozenTreats:iceCreamCup',   seed: 622 },
      { id: 'cf_left_2',  label: '左篮雪糕杯2',  category: 'freezer_basket', x: -0.24, surfaceTopY: leftBasketTopY,  z:  0.05, yaw: 0.22,  clearH: 0.275, halfX: 0.08, halfZ: 0.08, requireOpenFn: isLeftLidOpen,  initialItemKey: 'frozenTreats:iceCreamCup',   seed: 625 },
      { id: 'cf_right_0', label: '右篮波子汽水', category: 'freezer_basket', x: rightBasketX - 0.11, surfaceTopY: rightBasketTopY, z: -0.06, yaw: 0.08,  clearH: 0.275, halfX: 0.08, halfZ: 0.08, requireOpenFn: isRightLidOpen, initialItemKey: 'bottlesAndCans:ramuneBottle', seed: 623 },
      { id: 'cf_right_1', label: '右篮罐装咖啡', category: 'freezer_basket', x: rightBasketX + 0.11, surfaceTopY: rightBasketTopY, z: -0.06, yaw: -0.08, clearH: 0.275, halfX: 0.08, halfZ: 0.08, requireOpenFn: isRightLidOpen, initialItemKey: 'bottlesAndCans:coffeeCan',    seed: 624 },
      { id: 'cf_right_2', label: '右篮汽水罐',   category: 'freezer_basket', x: rightBasketX,        surfaceTopY: rightBasketTopY, z:  0.09, yaw: 0.04,  clearH: 0.275, halfX: 0.08, halfZ: 0.08, requireOpenFn: isRightLidOpen, initialItemKey: 'bottlesAndCans:sodaCan',      seed: 626 },
    ];

    function spawnMist(cx) {
      const p = mists.find(it => it.life <= 0);
      if (!p) return;
      p.life = 1.35 + Math.random() * 0.4;
      p.maxLife = p.life;
      p.mesh.position.set(cx + (Math.random() - 0.5) * 0.26, 0.68, (Math.random() - 0.5) * 0.32);
      p.vx = (Math.random() - 0.5) * 0.06;
      p.vy = tier >= 3 ? 0.09 : 0.14 + Math.random() * 0.06;
      p.vz = (Math.random() - 0.5) * 0.06;
      p.mesh.scale.setScalar(0.5);
      p.mesh.visible = true;
    }

    HKP.attachElectronicFX(root, {
      id: 'chestFreezer',
      label: '商店卧式玻璃冰柜',
      initialStatus: powerOn ? '制冷运行中：可推拉左右玻璃盖取冷饮，或点击电源开关关闭冷柜' : '压缩机已断电，可手动推拉玻璃盖或按电源开关重新通电',
      quickButtons: [
        { label: '❄️ 推拉左盖', tag: 'left' },
        { label: '🧊 推拉右盖', tag: 'right' },
        { label: '🔌 电源开关', tag: 'power' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'left';
        if (tag === 'power') {
          powerOn = !powerOn;
          syncPowerVisuals();
          api.statusText = powerOn ? '电源已接通：指示灯点亮，柜内冷光与冷气雾气恢复' : '电源已断开：柜内灯光与制冷雾气已关闭';
        } else if (tag === 'right') {
          rightOpen = !rightOpen;
          HKP.tweenInteractable(itFreezerLidRight, rightOpen ? 1 : 0, { duration: 0.55 });
          api.statusText = rightOpen ? '右玻璃盖已滑开，露出右篮冰镇饮料' : '右玻璃盖已推合';
        } else {
          leftOpen = !leftOpen;
          HKP.tweenInteractable(itFreezerLidLeft, leftOpen ? 1 : 0, { duration: 0.55 });
          api.statusText = leftOpen ? '左玻璃盖已滑开，露出左篮昭和冷饮' : '左玻璃盖已推合';
        }
      },
      onReset() {
        powerOn = tier < 3;
        syncPowerVisuals();
        leftOpen = tier >= 2;
        rightOpen = false;
        itFreezerLidLeft.setValue(_initLeftRatio);
        itFreezerLidRight.setValue(0);
        mists.forEach(p => { p.life = 0; p.mesh.visible = false; });
      },
      onUpdate(dt) {
        const cdt = Math.min(dt, 0.05);
        localT += cdt;

        // T2 通电时琥珀灯微闪烁；断电时保持暗灭
        if (powerOn && tier === 2) {
          ledMat.color.setHex(Math.sin(localT * 7.5) > -0.2 ? 0xf5a623 : 0x5c3e12);
        }

        // 通电且有开口时释放冷气白雾
        const leftGap = lidLG.position.x > -0.20;
        const rightGap = lidRG.position.x < 0.20;
        if (powerOn && (leftGap || rightGap)) {
          mistAcc += cdt;
          const interval = tier >= 3 ? 0.55 : 0.18;
          if (mistAcc >= interval) {
            mistAcc = 0;
            if (leftGap) spawnMist(-0.32);
            if (rightGap) spawnMist(0.32);
          }
        }

        for (const p of mists) {
          if (p.life <= 0) continue;
          p.life -= cdt;
          if (p.life <= 0) {
            p.mesh.visible = false;
          } else {
            p.mesh.position.x += p.vx * cdt;
            p.mesh.position.y += p.vy * cdt;
            p.mesh.position.z += p.vz * cdt;
            const prog = 1 - p.life / p.maxLife;
            const s = (0.55 + prog * 1.15) * Math.sin((1 - prog) * Math.PI);
            p.mesh.scale.setScalar(Math.max(0.01, s));
          }
        }
      },
    });

    if (!Array.isArray(root.userData.colliders)) {
      root.userData.colliders = [
        ...HKP.colliderHollowBox('freezer_body', -0.62, 0.62, 0.0, 0.772, -0.365, 0.365, { wallT: 0.055, bottomT: 0.14 }),
        HKP.colliderFromNode(lidLG, { id: 'freezer_lid_l', kind: 'door' }),
        HKP.colliderFromNode(lidRG, { id: 'freezer_lid_r', kind: 'door' }),
      ].filter(Boolean);
    }
    root.userData.__hkDynamicParts = [lidLG, lidRG, swG, ledMesh];
    for (let mi = 0; mi < mists.length; mi++) root.userData.__hkDynamicParts.push(mists[mi].mesh);
    return HKP.finalizeProp(root, {
      body: bodyG, inner: innerG, lidLeft: lidLG, lidRight: lidRG, fx: fxG,
    }, 'interior_furnishings/chestFreezer', seed, weathering);
  }

  function buildCafeDessertSet(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'pudding'; // pudding | shortcake | toast | thermos
    const root = HKP.createPropRoot(parent, opts, `prop_cafe_${variant}`);
    const dishG = group(root, 0, 0, 0, 'cd_dish');
    const foodG = group(root, 0, 0, 0, 'cd_food');

    const silverMat = HKP.makeWeatheredMat(0xc8d0d6, { seed: 681, weathering: weathering * 0.4, style: 'metal', noSnow: true });
    const ceramicMat = HKP.makeWeatheredMat(0xf4efe4, { seed: 682, weathering: weathering * 0.35, style: 'plastic', noSnow: true });

    if (variant === 'pudding') {
      // 银脚碟昭和焦糖布丁 + 奶油 + 红樱桃
      cylinder(dishG, silverMat, [0, 0, 0], [0, 0.012, 0], 0.048, 14);
      cylinder(dishG, silverMat, [0, 0.012, 0], [0, 0.048, 0], 0.014, 10);
      cylinder(dishG, silverMat, [0, 0.048, 0], [0, 0.062, 0], 0.072, 16);
      const custMat = HKP.makeWeatheredMat(0xf0c252, { seed: 683, weathering: 0.05, style: 'plastic', noSnow: true });
      const caramMat = HKP.makeWeatheredMat(0x6c2e14, { seed: 684, weathering: 0.05, style: 'plastic', noSnow: true });
      const cherryMat = HKP.makeWeatheredMat(0xc82428, { seed: 685, weathering: 0.05, style: 'plastic', noSnow: true });
      mesh(new T.CylinderGeometry(0.036, 0.052, 0.055, 16), custMat, foodG, true, true).position.y = 0.088;
      mesh(new T.CylinderGeometry(0.037, 0.040, 0.014, 16), caramMat, foodG, false, true).position.y = 0.114;
      mesh(new T.SphereGeometry(0.014, 10, 8), ceramicMat, foodG, false, true).position.y = 0.126;
      mesh(new T.SphereGeometry(0.010, 10, 8), cherryMat, foodG, false, true).position.set(0.004, 0.138, 0);
    } else if (variant === 'shortcake') {
      cylinder(dishG, ceramicMat, [0, 0, 0], [0, 0.014, 0], 0.095, 18);
      const creamMat = HKP.makeWeatheredMat(0xfaf4e6, { seed: 686, weathering: 0.05, style: 'plastic', noSnow: true });
      const berryMat = HKP.makeWeatheredMat(0xcc262e, { seed: 687, weathering: 0.05, style: 'plastic', noSnow: true });
      const shp = new T.Shape(); shp.moveTo(-0.045, -0.045); shp.lineTo(0.065, 0); shp.lineTo(-0.045, 0.045); shp.closePath();
      const geo = new T.ExtrudeGeometry(shp, { depth: 0.068, bevelEnabled: false });
      geo.rotateX(-Math.PI * 0.5);
      mesh(geo, creamMat, foodG, true, true).position.set(0, 0.014, 0);
      mesh(new T.SphereGeometry(0.016, 10, 8), berryMat, foodG, true, true).position.set(-0.012, 0.094, 0);
    } else if (variant === 'toast') {
      cylinder(dishG, ceramicMat, [0, 0, 0], [0, 0.014, 0], 0.115, 18);
      const crustMat = HKP.makeWeatheredMat(0xb67636, { seed: 688, weathering: 0.15, style: 'fabric', noSnow: true });
      const butterMat = HKP.makeWeatheredMat(0xf4da6c, { seed: 689, weathering: 0.05, style: 'plastic', noSnow: true });
      rounded(foodG, crustMat, 0, 0.036, 0, 0.125, 0.042, 0.125, 0.008);
      rounded(foodG, butterMat, 0, 0.062, 0, 0.036, 0.012, 0.036, 0.003);
    } else {
      // thermos: 展望台复古保温杯
      const bodyMat = HKP.makeWeatheredMat(0x2e6458, { seed: 690, weathering, style: 'paint', noSnow: true });
      const capMat = HKP.makeWeatheredMat(0xd64834, { seed: 691, weathering, style: 'plastic', noSnow: true });
      cylinder(dishG, bodyMat, [0, 0, 0], [0, 0.21, 0], 0.044, 16);
      cylinder(foodG, silverMat, [0, 0.21, 0], [0, 0.23, 0], 0.036, 14);
      cylinder(foodG, capMat, [0, 0.23, 0], [0, 0.285, 0], 0.043, 16);
    }

    root.userData.colliders = [
      HKP.colliderFromNode(dishG, { id: 'dessert_dish' }),
      HKP.colliderFromNode(foodG, { id: 'dessert_food' }),
    ].filter(Boolean);
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { dish: dishG, food: foodG }, 'interior_furnishings/cafeDessertSet', seed, weathering);
  }

  if (typeof HKP.buildFrozenTreats !== 'function') HKP.buildFrozenTreats = buildFrozenTreats;
  if (typeof HKP.buildCafeDessertSet !== 'function') HKP.buildCafeDessertSet = buildCafeDessertSet;

  HKP.registerPack({
    id: 'interior_furnishings',
    label: '室内家具与昭和旧物包',
    description: '教室、喫茶店、和室与杂货店全套室内件：5 款桌案柜台、6 款椅凳沙发、5 款柜架、8 款断电昭和旧家电',
    defaultEnabled: true,
    items: [
      {
        id: 'tablesAndDesks', fnName: 'buildTablesAndDesks', label: '桌案类（4 款）',
        variants: ['schoolDesk', 'workBench', 'cafeTable', 'kotatsuLow'], approxSize: [1.48, 0.88, 0.72],
        parts: ['top', 'legs', 'underShelf'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '中学课桌、带台虎钳工作台、喫茶方桌、和室折脚矮桌，室内防积雪，L2 四级做旧。',
      },
      {
        id: 'seating', fnName: 'buildSeating', label: '椅凳与卡座沙发（6 款）',
        variants: ['woodChair', 'foldingChair', 'cafeStool', 'schoolChair', 'retroSofa', 'pianoStool'], approxSize: [1.24, 0.86, 0.66],
        parts: ['seat', 'backrest', 'legs'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '木椅、高精钢管折叠椅、吧台凳、成套学生椅、喫茶酒红皮革双人卡座、昭和红丝绒钢琴凳，L2 四级做旧。',
      },
      {
        id: 'shelvingAndStorage', fnName: 'buildShelvingAndStorage', label: '柜架与储物（7 款）',
        variants: ['bookshelf', 'libraryBookshelf', 'cabinet', 'steelRack', 'lockerUnit', 'displayShelf', 'shopCounter'], approxSize: [1.64, 2.24, 0.58],
        parts: ['frame', 'shelves', 'backPanel', 'contentsOrDoors'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '错落书架、滑轨梯子高书架、磨砂玻璃推拉矮柜、冲孔角钢货架、三门铁皮储物柜、小卖部阶梯货架、昭和玻璃展示木柜台，L2 四级做旧。',
      },
      {
        id: 'retroAppliances', fnName: 'buildRetroAppliances', label: '昭和断电旧家电（8 款）',
        variants: ['woodRadio', 'bankerLamp', 'wallClock', 'pendantLamp', 'crtTV', 'deskFan', 'rotaryPhone', 'keroseneHeater'], approxSize: [0.56, 0.74, 0.38],
        parts: ['body', 'detail', 'trim'], wearLevel: 'L1', mountType: 'surface',
        variantMountTypes: { woodRadio: 'surface', bankerLamp: 'surface', wallClock: 'wall', pendantLamp: 'ceiling', crtTV: 'surface', deskFan: 'surface', rotaryPhone: 'surface', keroseneHeater: 'ground' },
        usageNote: '收音机、银行台灯、256px 挂钟、吊灯、旋钮显像管电视、铁网台扇、黑胶拨盘电话、煤油炉；严格 0 光源，L1 二级贴图做旧。',
      },
      {
        id: 'oldPiano', fnName: 'buildOldPiano', label: '昭和立式旧钢琴',
        variants: ['upright'], approxSize: [1.46, 1.24, 0.96],
        parts: ['body', 'lid', 'keys', 'pedals', 'score', 'stool'], wearLevel: 'L3', mountType: 'ground',
        usageNote: '红木程序漆面纹理、独立红丝绒琴凳与「故郷」双页乐谱、琴键波浪弹奏与顶盖开合交互及 6 组精准碰撞体。',
      },
      {
        id: 'chestFreezer', fnName: 'buildChestFreezer', label: '商店卧式玻璃冰柜（复用冷饮/饮料小组件）',
        variants: ['shopFreezer'], approxSize: [1.24, 0.80, 0.68],
        parts: ['body', 'inner', 'lidLeft', 'lidRight', 'fx'], wearLevel: 'L3', mountType: 'ground',
        usageNote: '场景主题单体设备，内部复用小组件：① frozenTreats（冰棍/纸杯冰淇淋/甜筒）② bottlesAndCans（波子汽水/易拉罐/罐装咖啡），按 seed 随机混搭口味与摆放，全件支持拾取。',
      },
      {
        id: 'cafeShowcase', fnName: 'buildCafeShowcase', label: '纯喫茶甜品冷藏展示柜（复用甜点小组件）',
        variants: ['cafe'], approxSize: [0.90, 0.72, 0.48],
        parts: ['body', 'glass', 'shelf', 'desserts'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '场景主题单体设备，柜内下层直接复用 cafeDessertSet 甜点小组件（布丁/草莓蛋糕/厚切吐司），上层陈列原味小件甜点，带玻璃展示门与暖光照明。',
      },
    ],
  }, { buildTablesAndDesks, buildSeating, buildShelvingAndStorage, buildRetroAppliances, buildOldPiano, buildChestFreezer, buildFrozenTreats, buildCafeDessertSet, buildCafeShowcase: (p, o) => window.HKProps.buildCafeShowcase(p, o) });
})();

// Pack 06 Extension: cafeShowcase
(function extendInteriorFurnishingsPack() {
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
  function buildCafeShowcase(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'retroCafe';
    const tier = HKP.getWearTier(weathering);
    const rnd = _slRng(seed * 71 + tier * 137);
    const root = HKP.createPropRoot(parent, opts, `prop_cafeshowcase_${variant}_t${tier}`);
    root.userData.__hkAllowGuardedFlatten = true;

    const baseG     = group(root, 0, 0, 0, 'base');
    const frameG    = group(root, 0, 0, 0, 'frame');
    const shelvesG  = group(root, 0, 0, 0, 'shelves');
    const dessertsG = group(root, 0, 0, 0, 'desserts');
    const glassG    = group(root, 0, 0, 0, 'glass');

    // [DC] One wood map + one metal map; colour still comes from each material tint
    // (baked into vertex colours during finalizeProp), so base/frame/shelves merge.
    const woodTex = _slWoodTex(seed, tier, 0xffffff, false);
    const metalTex = _slMetalTex(seed + 5, tier, 0xffffff);
    const woodMat  = HKP.makeToonMat({ map: woodTex, color: 0x4b2e1e });
    const brassMat = HKP.makeToonMat({ map: metalTex, color: 0xb8964e });
    const silverM  = HKP.makeToonMat({ map: metalTex, color: 0xbec6ca });
    const chinaMat = toon(tier >= 3 ? 0xd2cbb8 : 0xf6f2e8);
    const colliders = [];

    // 1) baseG: 4 枚低矮黄铜脚垫（y=0..0.016 严密接地）+ 深胡桃木底座
    for (const fx of [-0.36, 0.36]) for (const fz of [-0.19, 0.19]) {
      cylinder(baseG, brassMat, [fx, 0, fz], [fx, 0.018, fz], 0.022, 8);
    }
    rounded(baseG, woodMat, 0, 0.064, 0, 0.84, 0.095, 0.48, 0.014);
    const BASE_TOP = 0.112;

    // 2) frameG: 四角纤细黄铜/胡桃木立柱 + 顶部四框 + 底部滑轨
    const H = 0.40, TOP_Y = BASE_TOP + H;
    for (const cx of [-0.39, 0.39]) for (const cz of [-0.21, 0.21]) {
      box(frameG, brassMat, cx, BASE_TOP + H * 0.5, cz, 0.022, H, 0.022);
    }
    box(frameG, brassMat, 0, TOP_Y,  0.21, 0.80, 0.022, 0.022);
    box(frameG, brassMat, 0, TOP_Y, -0.21, 0.80, 0.022, 0.022);
    box(frameG, brassMat, -0.39, TOP_Y, 0, 0.022, 0.022, 0.44);
    box(frameG, brassMat,  0.39, TOP_Y, 0, 0.022, 0.022, 0.44);
    // 顶部通长黄铜灯罩导轨（两端严密锁入左右铜框，杜绝悬空）+ 内嵌暖光灯管
    box(frameG, brassMat, 0, TOP_Y - 0.008, 0, 0.78, 0.014, 0.044);
    for (const lx of [-0.375, 0.375]) {
      box(frameG, brassMat, lx, TOP_Y - 0.014, 0, 0.026, 0.022, 0.048);
    }
    const lampBarMat = new T.MeshBasicMaterial({ color: tier >= 3 ? 0x4a453c : 0xffe4a8 });
    const lampBarMesh = box(frameG, lampBarMat, 0, TOP_Y - 0.018, 0, 0.70, 0.010, 0.024);
    lampBarMesh.userData.interactTag = 'light';

    // 3) shelvesG: 内部中层阶梯木框玻璃架 + 四角黄铜支腿（视觉实体清晰、绝不疑似悬空）
    const SHELF_Y = BASE_TOP + 0.165;
    for (const sx of [-0.33, 0.33]) for (const sz of [-0.16, -0.02]) {
      cylinder(shelvesG, brassMat, [sx, BASE_TOP, sz], [sx, SHELF_Y, sz], 0.008, 6);
    }
    box(shelvesG, woodMat, 0, SHELF_Y - 0.004, -0.09, 0.72, 0.016, 0.18, true);
    box(shelvesG, brassMat, 0, SHELF_Y + 0.004, -0.002, 0.72, 0.008, 0.012);

    // 4) dessertsG: 昭和纯喫茶经典甜品（焦糖布丁 / 草莓短蛋糕 / 厚切黄油吐司 / 上层咖啡冻杯）
    const mute = tier >= 3 ? 0.68 : tier === 2 ? 0.84 : 1.0;
    const tone = (hex) => toon(new T.Color(hex).multiplyScalar(mute).getHex());

    // 4a-4c) 直接复用独立小组件 HKProps.buildCafeDessertSet（焦糖布丁 / 草莓短蛋糕 / 厚切黄油吐司）
    const dessertSlots = [
      { v: 'pudding',   x: -0.24, sc: 0.86, tilt: tier >= 3 ? 0.10 : 0 },
      { v: 'shortcake', x:  0.00, sc: 0.84, tilt: 0 },
      { v: 'toast',     x:  0.24, sc: 0.84, tilt: 0 },
    ];
    const _slotMap = {};
    dessertSlots.forEach((sl, idx) => {
      const slotG = group(dessertsG, sl.x, BASE_TOP, 0.06, `reused_dessert_${sl.v}`);
      _slotMap[sl.v] = slotG;
      if (sl.tilt) { slotG.rotation.z = sl.tilt; slotG.position.y += 0.004; }
      if (typeof HKP.buildCafeDessertSet === 'function') {
        const resD = HKP.buildCafeDessertSet(slotG, { variant: sl.v, seed: seed + 31 + idx * 17, weathering });
        if (resD && resD.root) {
          resD.root.scale.setScalar(sl.sc);
          resD.root.position.set(0, 0, 0);
        }
      }
    });
    const pudG = _slotMap.pudding;
    const cakeG = _slotMap.shortcake;
    const toastG = _slotMap.toast;

    // 4d) 上层昭和纯喫茶高脚玻璃杯（特调冰咖啡浮冰 & 哈密瓜奶油苏打 · 废土态浊污干涸+翻倒残渍）
    const _cupGroups = [];
    const parfaitGlassMat = new T.MeshPhysicalMaterial({
      color: tier >= 3 ? 0xbcc4bc : 0xeef8ff,
      transparent: true,
      opacity: tier >= 3 ? 0.46 : 0.34,
      roughness: tier >= 3 ? 0.65 : 0.08,
      metalness: 0.04,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const glassPts = [
      new T.Vector2(0.000, 0.000), new T.Vector2(0.028, 0.000),
      new T.Vector2(0.026, 0.005), new T.Vector2(0.008, 0.011),
      new T.Vector2(0.007, 0.032), new T.Vector2(0.024, 0.046),
      new T.Vector2(0.034, 0.082), new T.Vector2(0.038, 0.114),
      new T.Vector2(0.035, 0.116), new T.Vector2(0.031, 0.082),
      new T.Vector2(0.021, 0.049), new T.Vector2(0.000, 0.044),
    ];
    for (const [ux, isMelon] of [[-0.18, false], [0.18, true]]) {
      const cupG = group(dessertsG, ux, SHELF_Y + 0.006, -0.09);
      _cupGroups.push(cupG);
      // 蕾丝纸垫（废土态发黄水渍）
      const coaster = mesh(new T.CylinderGeometry(0.044, 0.044, 0.002, 20), toon(tier >= 3 ? 0xa3977c : 0xf7f2e6), cupG, false, true);
      coaster.position.y = 0.001;
      const glassSub = group(cupG, 0, 0.002, 0);
      if (tier >= 3 && isMelon) {
        // 废土右杯倾倒在搁板上，杯口流出干涸暗绿糖浆渍
        glassSub.rotation.set(0.12, 0.35, 1.48);
        glassSub.position.set(0.03, 0.038, 0.01);
        const spill = mesh(new T.CylinderGeometry(0.042, 0.046, 0.002, 16), toon(0x2e4a38), cupG, false, true);
        spill.scale.set(1.35, 1, 0.78);
        spill.position.set(-0.075, 0.002, 0.015);
      }
      // 透明郁金香高脚玻璃杯体
      const gMesh = mesh(new T.LatheGeometry(glassPts, 24), parfaitGlassMat, glassSub, true, false);
      gMesh.renderOrder = 2;
      if (tier >= 3) {
        // 废土态：杯底干涸深色沉淀环 + 枯萎弯折吸管
        const dregMat = toon(isMelon ? 0x354d38 : 0x2c1b12);
        const dreg = mesh(new T.CylinderGeometry(0.024, 0.018, 0.012, 18), dregMat, glassSub, false, false);
        dreg.position.y = 0.052;
        const strawMat = toon(0x8c8472);
        cylinder(glassSub, strawMat, [0.006, 0.048, 0.002], [0.022, 0.128, -0.004], 0.0026, 8);
        cylinder(glassSub, strawMat, [0.022, 0.128, -0.004], [0.044, 0.118, -0.006], 0.0024, 8);
      } else {
        // 完好态：半透明翡翠哈密瓜苏打 / 冰咖啡液面 + 冰块 + 香草雪糕球 + 红樱桃 + 条纹吸管
        const liqMat = HKP.makeToonMat({
          color: isMelon ? 0x34b872 : 0x422212,
          transparent: true, opacity: isMelon ? 0.82 : 0.90,
        });
        const liq = mesh(new T.CylinderGeometry(0.031, 0.020, 0.056, 20), liqMat, glassSub, false, false);
        liq.position.y = 0.075;
        // 冰块 ×2
        const iceMat = HKP.makeToonMat({ color: 0xe6f8ff, transparent: true, opacity: 0.65 });
        for (const [ix, iy, iz, ry] of [[-0.008, 0.088, 0.006, 0.4], [0.010, 0.080, -0.006, 1.1]]) {
          const ic = mesh(new T.BoxGeometry(0.014, 0.014, 0.014), iceMat, glassSub, false, false);
          ic.position.set(ix, iy, iz); ic.rotation.set(0.3, ry, 0.25);
        }
        // 香草冰激凌球 + 红樱桃
        const scoop = mesh(new T.SphereGeometry(0.021, 16, 12), toon(0xfff6dc), glassSub, true, false);
        scoop.scale.set(1.0, 0.82, 1.0); scoop.position.y = 0.106;
        const ch = mesh(new T.SphereGeometry(0.0072, 12, 10), toon(0xd81c2c), glassSub, true, false);
        ch.position.set(-0.006, 0.124, 0.004);
        // 红白条纹弯吸管
        const stMat = toon(isMelon ? 0xe04848 : 0xe8d8b8);
        cylinder(glassSub, stMat, [0.008, 0.050, 0], [0.022, 0.138, 0], 0.0026, 8);
        cylinder(glassSub, stMat, [0.022, 0.138, 0], [0.042, 0.146, 0], 0.0025, 8);
      }
    }

    // 5) glassG: 512x256 高清通透二次元玻璃罩（T3 正面发丝级折光碎裂）+ 后侧带铜边推拉玻璃门
    const makePaneMat = (shattered) => {
      const pc = document.createElement('canvas'); pc.width = 512; pc.height = 256;
      const px = pc.getContext('2d');
      px.clearRect(0, 0, 512, 256);
      const bg = px.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, tier >= 3 ? 'rgba(212,228,232,0.16)' : 'rgba(226,246,255,0.15)');
      bg.addColorStop(0.55, 'rgba(220,242,250,0.05)');
      bg.addColorStop(1, tier >= 3 ? 'rgba(176,188,184,0.18)' : 'rgba(204,230,240,0.12)');
      px.fillStyle = bg; px.fillRect(0, 0, 512, 256);
      // 双层清透斜向玻璃高光带
      px.fillStyle = 'rgba(255,255,255,0.22)';
      px.beginPath(); px.moveTo(64, 0); px.lineTo(122, 0); px.lineTo(38, 256); px.lineTo(-10, 256); px.closePath(); px.fill();
      px.fillStyle = 'rgba(255,255,255,0.10)';
      px.beginPath(); px.moveTo(144, 0); px.lineTo(166, 0); px.lineTo(84, 256); px.lineTo(64, 256); px.closePath(); px.fill();
      // 玻璃内缘柔和反光细框
      px.strokeStyle = 'rgba(246,253,255,0.32)'; px.lineWidth = 3;
      px.strokeRect(2, 2, 508, 252);
      if (shattered) {
        HKP.drawShatteredGlass(px, 512, 256, { seed: seed + 93, cx: 0.34, cy: 0.44, radiusScale: 0.46, spokes: 9, rings: 4 });
      }
      const pt = new T.CanvasTexture(pc); pt.colorSpace = T.SRGBColorSpace;
      return new T.MeshBasicMaterial({ map: pt, transparent: true, depthWrite: false, side: T.DoubleSide });
    };
    const clearGlass = makePaneMat(false);
    const frontGlass = tier >= 3 ? makePaneMat(true) : clearGlass;
    const fgPlane = mesh(new T.PlaneGeometry(0.77, H - 0.02), frontGlass, glassG, false, false);
    fgPlane.position.set(0, BASE_TOP + H * 0.5, 0.21);
    const topPlane = mesh(new T.PlaneGeometry(0.77, 0.41), clearGlass, glassG, false, false);
    topPlane.rotation.x = -Math.PI / 2; topPlane.position.set(0, TOP_Y, 0);
    const leftPlane = mesh(new T.PlaneGeometry(0.41, H - 0.02), clearGlass, glassG, false, false);
    leftPlane.rotation.y = Math.PI / 2; leftPlane.position.set(-0.39, BASE_TOP + H * 0.5, 0);
    const rightPlane = mesh(new T.PlaneGeometry(0.41, H - 0.02), clearGlass, glassG, false, false);
    rightPlane.rotation.y = Math.PI / 2; rightPlane.position.set(0.39, BASE_TOP + H * 0.5, 0);

    // 后侧固定左玻璃（带完整细黄铜固定框，与右侧单片推拉门清晰区分）
    const BACK_Y = BASE_TOP + H * 0.5;
    const backLeftG = group(glassG, -0.19, BACK_Y, -0.205, 'cs_back_left');
    mesh(new T.PlaneGeometry(0.39, H - 0.03), clearGlass, backLeftG, false, false);
    box(backLeftG, brassMat, -0.195, 0, 0, 0.012, H - 0.026, 0.016); // 固定左边框
    box(backLeftG, brassMat,  0.195, 0, 0, 0.012, H - 0.026, 0.016); // 固定中梃（固定玻璃右框）
    box(backLeftG, brassMat, 0, -(H - 0.03) * 0.5, 0, 0.402, 0.012, 0.016); // 固定下框
    box(backLeftG, brassMat, 0,  (H - 0.03) * 0.5, 0, 0.402, 0.012, 0.016); // 固定上框
    // 后侧单扇推拉门（位于固定框后侧独立导轨，仅此单片玻璃沿 X 滑动）
    const slideDoor = group(glassG, 0.19, BACK_Y, -0.223, 'cs_slide_door');
    mesh(new T.PlaneGeometry(0.39, H - 0.03), clearGlass, slideDoor, false, false);
    box(slideDoor, brassMat, -0.195, 0, 0, 0.012, H - 0.026, 0.016); // 推拉门左铜梃
    box(slideDoor, brassMat,  0.195, 0, 0, 0.012, H - 0.026, 0.016); // 推拉门右铜梃
    box(slideDoor, brassMat, 0, -(H - 0.03) * 0.5, 0, 0.402, 0.012, 0.016); // 推拉门下框
    box(slideDoor, brassMat, 0,  (H - 0.03) * 0.5, 0, 0.402, 0.012, 0.016); // 推拉门上框
    box(slideDoor, brassMat, 0.172, 0, -0.010, 0.016, 0.068, 0.008); // 贴边黄铜拉手

    const { sprite: caseGlow, mat: caseGlowMat } = _slGlowSprite(0xffd68c, 0.95);
    caseGlow.position.set(0, BASE_TOP + 0.24, 0.02);
    frameG.add(caseGlow);

    colliders.push({ type: 'box', tag: 'trunk', center: [0, BASE_TOP * 0.5, 0], size: [0.84, BASE_TOP, 0.46] });
    colliders.push({ id: 'cs_base_deck', kind: 'solid', shape: 'obb', center: [0, BASE_TOP * 0.5, 0], size: [0.82, BASE_TOP, 0.46] });
    colliders.push({ id: 'cs_wall_L', kind: 'hollow_wall', shape: 'obb', center: [-0.40, BASE_TOP + H * 0.5, 0], size: [0.026, H, 0.44] });
    colliders.push({ id: 'cs_wall_R', kind: 'hollow_wall', shape: 'obb', center: [ 0.40, BASE_TOP + H * 0.5, 0], size: [0.026, H, 0.44] });
    colliders.push({ id: 'cs_top_roof', kind: 'climbable', shape: 'obb', center: [0, TOP_Y - 0.010, 0], size: [0.82, 0.030, 0.44] });
    colliders.push({ id: 'cs_mid_shelf', kind: 'hollow_wall', shape: 'obb', center: [0, SHELF_Y, -0.09], size: [0.72, 0.024, 0.18] });
    colliders.push({ id: 'cs_front_glass', kind: 'hollow_wall', shape: 'obb', center: [0, BASE_TOP + H * 0.5, 0.21], size: [0.78, H - 0.02, 0.022] });
    colliders.push(
      { id: 'cs_back_left', kind: 'hollow_wall', shape: 'obb', center: [-0.19, BACK_Y, -0.205], size: [0.402, (H - 0.03) + 0.012, 0.020] },
      { id: 'cs_slide_door', kind: 'door', shape: 'obb', center: [0, 0, 0], size: [0.40, H - 0.02, 0.028], node: slideDoor, linkedInteractable: 'slideDoor' },
      { type: 'cylinder', tag: 'pickup', a: [0, 0, 0], b: [0, 0.16, 0], radius: 0.072, radialSegs: 12, bindTo: pudG },
      { type: 'box',      tag: 'pickup', center: [0, 0.06, 0], size: [0.16, 0.12, 0.16], bindTo: cakeG },
      { type: 'box',      tag: 'pickup', center: [0, 0.045, 0], size: [0.16, 0.09, 0.16], bindTo: toastG },
      ..._cupGroups.map(cg => ({ type: 'cylinder', tag: 'pickup', a: [0, 0, 0], b: [0, 0.11, 0], radius: 0.040, radialSegs: 10, bindTo: cg }))
    );
    root.userData.pickupables = [
      { id: 'cafe_pudding', label: '焦糖布丁圣代', mesh: pudG, partKey: 'desserts', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
      { id: 'cafe_cake', label: '草莓奶油蛋糕', mesh: cakeG, partKey: 'desserts', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
      { id: 'cafe_toast', label: '厚切黄油吐司', mesh: toastG, partKey: 'desserts', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
      { id: 'cafe_cup_0', label: '特调冰咖啡', mesh: _cupGroups[0], partKey: 'desserts', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
      { id: 'cafe_cup_1', label: '哈密瓜苏打', mesh: _cupGroups[1], partKey: 'desserts', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
    ];
    // ONLY the rear sliding door is tagged 'door' (group-level tag so its brass frame and glass
    // may still merge into two DC); front/side/top glass & frame never trigger it or the light.
    slideDoor.userData.interactTag = 'door';

    let doorValue = tier >= 3 ? 1 : 0;
    let lightOn = tier <= 2;
    let localT = 0;
    const _applySlideDoorX = (cl) => { slideDoor.position.x = 0.19 - cl * 0.33; };
    const itSlideDoor = {
      id: 'slideDoor',
      label: '后侧推拉玻璃门',
      type: 'slide',
      axis: 'x',
      range: [0, -0.33],
      node: slideDoor,
      value: doorValue,
      setValue(v) {
        const cl = Math.max(0, Math.min(1, Number(v) || 0));
        this.value = cl;
        doorValue = cl;
        _applySlideDoorX(cl);
      },
    };
    _applySlideDoorX(doorValue);
    root.userData.interactables = [itSlideDoor];
    root.userData.setOpen = (t = 0) => itSlideDoor.setValue(t);
    root.userData.slideDoorNode = slideDoor;

    HKP.attachElectronicFX(root, {
      id: 'cafeShowcase',
      label: '昭和纯喫茶玻璃甜品柜',
      initialStatus: tier >= 3 ? '玻璃罩碎裂断电，后推拉门半敞，内部甜品蒙尘' : '支持推开后侧玻璃门与开关柜内暖光灯',
      quickButtons: [
        { label: '🚪 推开 / 关闭后门', tag: 'door' },
        { label: '💡 开关柜内暖灯', tag: 'light' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'door';
        if (tag === 'light') {
          if (tier >= 3) {
            api.statusText = '展示柜灯管已烧毁断电，无法点亮';
            return;
          }
          lightOn = !lightOn;
          api.lightOn = lightOn;
          api.statusText = lightOn ? '展示柜暖黄展示灯已点亮' : '展示柜暖灯已关闭';
          return;
        }
        const nextDoor = doorValue > 0.5 ? 0 : 1;
        HKP.tweenInteractable(itSlideDoor, nextDoor, { duration: 0.55 });
        api.statusText = nextDoor > 0.5 ? '后侧推拉玻璃门已滑开，可取放昭和甜品' : '后侧推拉玻璃门已合拢';
      },
      onReset(api) { itSlideDoor.setValue(tier >= 3 ? 1 : 0); lightOn = tier <= 2; api.lightOn = lightOn; api.statusText = '已复位'; },
      onUpdate(dt, api) {
        if (api) api.lightOn = (lightOn && tier < 3);
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        const targetX = 0.19 - doorValue * 0.33;
        slideDoor.position.x += (targetX - slideDoor.position.x) * Math.min(1, cdt * 7.5);
        if (Math.abs(targetX - slideDoor.position.x) < 0.0001) slideDoor.position.x = targetX;
        if (lightOn && tier < 3) {
          const flick = tier === 2 ? (Math.sin(localT * 19) > -0.6 ? 0.34 : 0.08) : 0.46;
          caseGlowMat.opacity = flick;
          lampBarMat.color.setHex(flick > 0.2 ? 0xffe4a8 : 0x7c6848);
        } else {
          caseGlowMat.opacity = 0;
          lampBarMat.color.setHex(0x4a453c);
        }
      },
    });

    root.userData.__hkDynamicParts = [slideDoor, lampBarMesh];
    HKP.bindColliders(root, colliders);
    return HKP.finalizeProp(root, {
      base: baseG, frame: frameG, shelves: shelvesG, desserts: dessertsG, glass: glassG,
    }, 'interior_furnishings/cafeShowcase', seed, weathering);
  }
  HKP.buildCafeShowcase = buildCafeShowcase;
})();
