// ============================================================================
// [MERGED EXTENSION CONTAINER_FILLER_V2] 10款容器规范化装载引擎 + 垃圾桶真实物理碰撞推倒测试
// ----------------------------------------------------------------------------
// 工程规范（与用户讨论确认的终版方案）：
//   1. 严格限定每款容器允许装载的品类，杜绝不合理混搭（啤酒筐踢出易拉罐、水桶仅清扫件、
//      垃圾桶踢出完整报纸仅留废纸团与强制压瘪空罐、木箱/纸箱采用互斥模式切换）；
//   2. 蔬果篮严格「一篮一品」，少量靠边聚拢、适中铺满底面+半叠、满载底面全满+实心凹槽满叠；
//   3. 混合容器（购物篮/购物车/水桶）严格单层贴底+左右分区排布，物理上 0 悬空；
//   4. 垃圾桶 (trashBin/polyBin) 从真实底板 y=0.018m 装起，最高严格低于盖底 9cm（闭盖 0 穿模），
//      并内置真实刚体冲量+重力+地面反弹+球体排斥碰撞推倒测试（非预设动画），推倒后实时同步
//      root.userData.colliders（按 B 键可验证横倒桶身与滚落桶盖的显式碰撞盒）。
// ============================================================================
(function installHKContainerFillerV2() {
  'use strict';
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP || typeof HKP.buildById !== 'function') return;

  function _rng(seed) {
    let s = (Math.floor(seed || 101) >>> 0) || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  const VARIANT_META = {
    // produceItems
    mikan:        { label: '蜜柑',     pose: 'round',   group: 'produce' },
    cabbage:      { label: '卷心菜',   pose: 'round',   group: 'produce' },
    apple:        { label: '苹果',     pose: 'round',   group: 'produce' },
    daikon:       { label: '白萝卜',   pose: 'layFlat', group: 'produce' },
    watermelon:   { label: '西瓜',     pose: 'round',   group: 'produce' },
    carrot:       { label: '胡萝卜',   pose: 'layFlat', group: 'produce' },
    eggplant:     { label: '紫长茄',   pose: 'layFlat', group: 'produce' },
    kabocha:      { label: '栗南瓜',   pose: 'round',   group: 'produce' },
    // bottlesAndCans
    sakeBottle:   { label: '清酒瓶',   pose: 'drink',   group: 'drinks' },
    ramuneBottle: { label: '波子汽水', pose: 'drink',   group: 'drinks' },
    sodaCan:      { label: '汽水罐',   pose: 'drink',   group: 'drinks' },
    coffeeCan:    { label: '咖啡罐',   pose: 'drink',   group: 'drinks' },
    milkBottle:   { label: '牛乳瓶',   pose: 'drink',   group: 'drinks' },
    // cleaningAndPaper
    soapNet:      { label: '网兜肥皂', pose: 'layFlat', group: 'cleaning' },
    scrubBrush:   { label: '毛刷抹布', pose: 'layFlat', group: 'cleaning' },
    newspaper:    { label: '旧报纸',   pose: 'layFlat', group: 'paper' },
    paperWad:     { label: '废纸团',   pose: 'round',   group: 'trash' },
    cardboardPile:{ label: '纸板捆',   pose: 'layFlat', group: 'paper' },
  };

  let _itemIndex = null;
  function getItemIndex() {
    if (_itemIndex) return _itemIndex;
    _itemIndex = Object.create(null);
    const packs = (HKP && typeof HKP.listPacks === 'function') ? HKP.listPacks() : [];
    for (const p of packs) {
      for (const it of (p.items || [])) {
        for (const v of (it.variants || [])) {
          const vm = VARIANT_META[v];
          if (!vm) continue;
          const key = `${it.id}:${v}`;
          if (!_itemIndex[key]) {
            _itemIndex[key] = {
              key, packId: p.id, propId: it.id, variant: v,
              label: vm.label, pose: vm.pose, group: vm.group,
            };
          }
        }
      }
    }
    return _itemIndex;
  }

  const ALL_PRODUCE = [
    'produceItems:mikan', 'produceItems:apple', 'produceItems:cabbage', 'produceItems:kabocha',
    'produceItems:watermelon', 'produceItems:daikon', 'produceItems:carrot', 'produceItems:eggplant',
  ];

  // 10 款容器终版规范配置
  const CONTAINER_SPECS = {
    'cratesAndBoxes:produceCrate': {
      title: '蔬果篮装载配置',
      allowed: ALL_PRODUCE,
      singleSelect: true,
      defaults: ['produceItems:mikan'],
      box: { minX: -0.242, maxX: 0.242, minY: 0.022, maxY: 0.242, minZ: -0.162, maxZ: 0.162 },
      replacePart: 'contents',
      mode: 'produceCrate',
    },
    'cratesAndBoxes:woodCrate': {
      title: '木箱装载配置',
      subModes: [
        {
          id: 'bottles', label: '饮品瓶箱',
          allowed: ['bottlesAndCans:sakeBottle', 'bottlesAndCans:ramuneBottle', 'bottlesAndCans:milkBottle'],
          maxSelect: 2,
          defaults: ['bottlesAndCans:sakeBottle', 'bottlesAndCans:ramuneBottle'],
          mode: 'bottleGrid',
        },
        {
          id: 'produce', label: '蔬果周转箱',
          allowed: ALL_PRODUCE,
          singleSelect: true,
          defaults: ['produceItems:mikan'],
          mode: 'produceCrate',
        },
      ],
      box: { minX: -0.228, maxX: 0.228, minY: 0.035, maxY: 0.335, minZ: -0.152, maxZ: 0.152 },
      replacePart: 'contents',
    },
    'cratesAndBoxes:beerCrate': {
      title: '红啤酒筐装载配置',
      allowed: ['bottlesAndCans:sakeBottle', 'bottlesAndCans:ramuneBottle'],
      maxSelect: 2,
      defaults: ['bottlesAndCans:sakeBottle', 'bottlesAndCans:ramuneBottle'],
      slots: [
        [-0.128, 0.025, -0.068], [0, 0.025, -0.068], [0.128, 0.025, -0.068],
        [-0.128, 0.025,  0.068], [0, 0.025,  0.068], [0.128, 0.025,  0.068],
      ],
      slotMaxR: 0.048,
      counts: { low: [1, 2], mid: [3, 4], full: [5, 6] },
      replacePart: 'contents',
      mode: 'slots',
    },
    'cratesAndBoxes:milkBox': {
      title: '牛乳箱装载配置',
      allowed: ['bottlesAndCans:milkBottle'],
      singleSelect: true,
      defaults: ['bottlesAndCans:milkBottle'],
      slots: [[-0.048, -0.128, 0.105], [0.048, -0.128, 0.105]],
      slotMaxR: 0.036,
      counts: { low: [1, 1], mid: [1, 2], full: [2, 2] },
      replacePart: 'contents',
      mode: 'slots',
    },
    'cratesAndBoxes:cardboardBox': {
      title: '货运纸箱装载配置',
      subModes: [
        {
          id: 'cans', label: '罐装饮料箱',
          allowed: ['bottlesAndCans:sodaCan', 'bottlesAndCans:coffeeCan'],
          maxSelect: 2,
          defaults: ['bottlesAndCans:sodaCan', 'bottlesAndCans:coffeeCan'],
          mode: 'canStackGrid',
        },
        {
          id: 'paper', label: '废纸回收箱',
          allowed: ['cleaningAndPaper:newspaper', 'cleaningAndPaper:cardboardPile'],
          maxSelect: 2,
          defaults: ['cleaningAndPaper:newspaper'],
          mode: 'paperStack',
        },
      ],
      box: { minX: -0.192, maxX: 0.192, minY: 0.018, maxY: 0.305, minZ: -0.144, maxZ: 0.144 },
      replacePart: 'contents',
    },
    'shoppingCart:handBasket': {
      title: '手提购物篮装载配置',
      allowed: [
        'produceItems:mikan', 'produceItems:apple', 'produceItems:carrot', 'produceItems:eggplant',
        'bottlesAndCans:ramuneBottle', 'bottlesAndCans:sodaCan', 'bottlesAndCans:coffeeCan', 'bottlesAndCans:milkBottle',
      ],
      maxSelect: 3,
      defaults: ['produceItems:apple', 'bottlesAndCans:milkBottle', 'bottlesAndCans:sodaCan'],
      box: { minX: -0.168, maxX: 0.168, minY: 0.024, maxY: 0.21, minZ: -0.108, maxZ: 0.108 },
      counts: { low: [2, 3], mid: [4, 5], full: [6, 8] },
      replacePart: null,
      mode: 'singleLayerMix',
    },

    'utilityBins:hollowBucket': {
      title: '水桶装载配置',
      allowed: ['cleaningAndPaper:soapNet', 'cleaningAndPaper:scrubBrush'],
      maxSelect: 2,
      defaults: ['cleaningAndPaper:soapNet', 'cleaningAndPaper:scrubBrush'],
      box: { minX: -0.100, maxX: 0.100, minY: 0.022, maxY: 0.24, minZ: -0.100, maxZ: 0.100 },
      radialMax: 0.106,
      counts: { low: [1, 1], mid: [2, 2], full: [3, 3] },
      replacePart: null,
      mode: 'bucketClean',
    },
    'utilityBins:trashBin': {
      title: '铁皮垃圾桶配置',
      allowed: ['cleaningAndPaper:paperWad', 'bottlesAndCans:sodaCan', 'bottlesAndCans:coffeeCan'],
      maxSelect: 3,
      defaults: ['cleaningAndPaper:paperWad', 'bottlesAndCans:sodaCan', 'bottlesAndCans:coffeeCan'],
      // 真实中空桶腔：底板 0.018m，闭合桶盖底面 0.605m -> 顶面锁死 0.50m（留足 10cm 净空！）
      tub: { rBot: 0.172, rTop: 0.208, minY: 0.020, maxY: 0.505, height: 0.62, lidY: 0.605, outerRBot: 0.205, outerRTop: 0.248, lidR: 0.262, lidH: 0.056 },
      counts: { low: [4, 5], mid: [8, 10], full: [13, 16] },
      forceWasteDrinks: true,
      supportsKnockover: true,
      replacePart: null,
      mode: 'trashTub',
    },
    'utilityBins:polyBin': {
      title: '塑料回收桶配置',
      allowed: ['cleaningAndPaper:paperWad', 'bottlesAndCans:sodaCan', 'bottlesAndCans:coffeeCan', 'bottlesAndCans:ramuneBottle'],
      maxSelect: 3,
      defaults: ['cleaningAndPaper:paperWad', 'bottlesAndCans:sodaCan'],
      tub: { rBot: 0.172, rTop: 0.214, minY: 0.020, maxY: 0.545, height: 0.66, lidY: 0.648, outerRBot: 0.215, outerRTop: 0.268, lidR: 0.276, lidH: 0.088 },
      counts: { low: [4, 5], mid: [8, 10], full: [12, 15] },
      forceWasteDrinks: true,
      supportsKnockover: true,
      replacePart: null,
      mode: 'trashTub',
    },
  };

  // 用户配置状态持久化（切 seed 不重置勾选与模式！）
  const _userConfig = Object.create(null);
  function getContainerConfig(cKey) {
    const spec = CONTAINER_SPECS[cKey];
    if (!spec) return null;
    if (!_userConfig[cKey]) {
      const subId = spec.subModes ? spec.subModes[0].id : null;
      const activeSub = spec.subModes ? spec.subModes[0] : spec;
      const selBySub = Object.create(null);
      if (spec.subModes) {
        for (const sm of spec.subModes) selBySub[sm.id] = new Set(sm.defaults);
      }
      _userConfig[cKey] = {
        subModeId: subId,
        selected: new Set(activeSub.defaults),
        selBySub,
        fillLevel: 'mid',
        rerollNonce: 0,
      };
    }
    return _userConfig[cKey];
  }

  function getActiveRule(spec, cfg) {
    if (!spec.subModes) return { rule: spec, sel: cfg.selected };
    const sm = spec.subModes.find(s => s.id === cfg.subModeId) || spec.subModes[0];
    if (!cfg.selBySub[sm.id]) cfg.selBySub[sm.id] = new Set(sm.defaults);
    return { rule: sm, sel: cfg.selBySub[sm.id] };
  }

  function fitInsideBox(itemRoot, bx, ratioX, ratioZ) {
    const innerW = bx.maxX - bx.minX;
    const innerD = bx.maxZ - bx.minZ;
    itemRoot.updateMatrixWorld(true);
    let b = new T.Box3().setFromObject(itemRoot);
    let sz = b.getSize(new T.Vector3());
    const maxFit = Math.min(
      (innerW * (ratioX || 0.94)) / Math.max(sz.x, 0.005),
      (innerD * (ratioZ || 0.94)) / Math.max(sz.z, 0.005)
    );
    if (maxFit < 1.0) {
      itemRoot.scale.multiplyScalar(maxFit);
      itemRoot.updateMatrixWorld(true);
      b = new T.Box3().setFromObject(itemRoot);
      sz = b.getSize(new T.Vector3());
    }
    return { b, sz };
  }

  function placeClamped(itemRoot, b, cx, floorY, cz, bx) {
    const sz = b.getSize(new T.Vector3());
    const hw = sz.x * 0.5;
    const hd = sz.z * 0.5;
    const xMin = bx.minX + hw, xMax = bx.maxX - hw;
    const zMin = bx.minZ + hd, zMax = bx.maxZ - hd;
    const fx = xMin <= xMax ? Math.max(xMin, Math.min(xMax, cx)) : (bx.minX + bx.maxX) * 0.5;
    const fz = zMin <= zMax ? Math.max(zMin, Math.min(zMax, cz)) : (bx.minZ + bx.maxZ) * 0.5;
    const ctr = b.getCenter(new T.Vector3());
    itemRoot.position.set(fx - ctr.x, floorY - b.min.y, fz - ctr.z);
    return { fx, fz, sz };
  }

  // ===========================================================================
  // 垃圾桶实时冲量物理碰撞推倒引擎（真实重力+角速度+地面反弹+球体排斥，非预设动画！）
  // ===========================================================================
  function getPhysicsBridge() {
    return (window.HKRuntime && window.HKRuntime.physicsBridge) || null;
  }

  function stopPhysicsSim(ctx) {
    const c = ctx || null;
    const sim = c && c.knockSim;
    if (sim) {
      const pb = getPhysicsBridge();
      if (pb && typeof pb.unregisterKnockoverSim === 'function') pb.unregisterKnockoverSim(sim);
      if (sim.active !== undefined) sim.active = false;
    }
    if (c) c.knockSim = null;
    if (HKP.ContainerPhysics && HKP.ContainerPhysics._activeKnockSim) {
      const cur = HKP.ContainerPhysics._activeKnockSim;
      const pb = getPhysicsBridge();
      if (pb && typeof pb.unregisterKnockoverSim === 'function') pb.unregisterKnockoverSim(cur);
      HKP.ContainerPhysics._activeKnockSim = null;
    }
  }

  function getTubSpec(root, spec) {
    const cs = root && root.userData && root.userData.containerSpec;
    if (cs && cs.kind === 'trashTub') return cs;
    const t = (spec && spec.tub) || {};
    return {
      rBot: t.rBot || 0.172, rTop: t.rTop || 0.208, minY: t.minY || 0.020, maxY: t.maxY || 0.505,
      height: t.height || 0.62, lidClosedY: t.lidY || 0.605,
      outerRBot: t.outerRBot || 0.205, outerRTop: t.outerRTop || 0.248,
      lidR: t.lidR || 0.262, lidH: t.lidH || 0.056,
    };
  }

  function resetBinPose(ctx) {
    stopPhysicsSim(ctx);
    if (!ctx || !ctx.root) return;
    // 先置 false，防止调用 setOpen(0) 时触发包装回调造成无限递归报错！
    ctx.isKnocked = false;
    const { parts, root } = ctx;
    const spec = CONTAINER_SPECS[ctx.cKey];
    const tub = getTubSpec(root, spec);
    if (parts.body) { parts.body.position.set(0, 0, 0); parts.body.rotation.set(0, 0, 0); }
    if (parts.detail) { parts.detail.position.set(0, 0, 0); parts.detail.rotation.set(0, 0, 0); }
    if (parts.lid) {
      if (root.userData && typeof root.userData.setOpen === 'function') {
        root.userData.setOpen(0);
      } else {
        parts.lid.position.set(0, tub.lidClosedY, 0);
        parts.lid.rotation.set(0, 0, 0);
      }
    }
    if (ctx.origColliders) {
      root.userData.colliders = ctx.origColliders.map(c => Object.assign({}, c));
    }
    populateContainer(root, parts, ctx.cKey, ctx.seed, ctx.weathering);
    renderContainerMenu(ctx);
  }

  function triggerImpulseKnockover(ctx) {
    if (!ctx || !ctx.root) return;
    stopPhysicsSim(ctx);
    const { parts, root } = ctx;
    const spec = CONTAINER_SPECS[ctx.cKey];
    if (!spec || !spec.tub) return;
    const tub = getTubSpec(root, spec);

    // 1) 复位到精确初始物理姿态（桶盖严格位于 lidClosedY，0 穿模）
    if (parts.body) { parts.body.position.set(0, 0, 0); parts.body.rotation.set(0, 0, 0); }
    if (parts.detail) { parts.detail.position.set(0, 0, 0); parts.detail.rotation.set(0, 0, 0); }
    if (parts.lid) {
      parts.lid.position.set(0, tub.lidClosedY, 0);
      parts.lid.rotation.set(0, 0, 0);
    }
    if (ctx.origColliders) {
      root.userData.colliders = ctx.origColliders.map(c => Object.assign({}, c));
    }
    populateContainer(root, parts, ctx.cKey, ctx.seed, ctx.weathering);

    const fillG = root.getObjectByName('__hkCustomFill');
    if (!fillG) return;

    const rn = _rng(ctx.seed * 73 + (Date.now() % 997));
    const H = tub.height;
    const R = (tub.outerRBot + tub.outerRTop) * 0.5;
    const lidR = tub.lidR;
    const lidH = tub.lidH;
    const dirAng = (rn() - 0.5) * 0.45;
    const dirX = Math.cos(dirAng), dirZ = Math.sin(dirAng);
    const sideSign = rn() > 0.5 ? 1 : -1;

    // 桶身刚体状态（含原生子级 decoBed，100% 刚性绑定零穿壁）
    const binState = {
      angle: 0,
      angVel: 4.1 + rn() * 1.1,
      slideX: 0,
      slideVel: 0.42 + rn() * 0.16,
      settled: false,
    };

    // 桶盖独立刚体：受撞击向上弹起并偏向侧前方，全程与桶身做真实双向碰撞分离
    const lidAng = dirAng + sideSign * (0.48 + rn() * 0.25);
    const lidSpd = 0.92 + rn() * 0.25;
    const lidState = {
      x: 0, y: tub.lidClosedY + 0.015, z: 0,
      vx: Math.cos(lidAng) * lidSpd,
      vy: 0.78 + rn() * 0.22,
      vz: Math.sin(lidAng) * lidSpd,
      rx: 0, rz: 0,
      wx: (rn() - 0.5) * 1.6,
      wz: -sideSign * (1.2 + rn() * 0.7),
      bounces: 0,
      settled: false,
    };

    // 地面高程统一经 physicsBridge.querySurfaceY 查询（Studio 返回 0，World 返回真实地形/地板高度）
    function _queryFloorLocal(lx, lz, curLocalY) {
      const pb = getPhysicsBridge();
      if (!pb || typeof pb.querySurfaceY !== 'function') return 0;
      root.updateMatrixWorld(true);
      const m = root.matrixWorld;
      const inv = new T.Matrix4().copy(m).invert();
      const w = new T.Vector3(lx || 0, Number.isFinite(curLocalY) ? curLocalY : 0, lz || 0).applyMatrix4(m);
      const wy = pb.querySurfaceY(w.x, w.z, w.y, true);
      if (!Number.isFinite(wy)) return 0;
      w.set(w.x, wy, w.z).applyMatrix4(inv);
      return Number.isFinite(w.y) ? w.y : 0;
    }
    const baseFloorLocal = _queryFloorLocal(0, 0, 0);

    // 桶内全部垃圾（废纸团 + 关键可拾取罐/瓶）均作为真实物理刚体随重力全部倾泻滚落！
    const trashBodies = [];
    const sortedChildren = Array.from(fillG.children).sort((a, b) => b.position.y - a.position.y);
    sortedChildren.forEach((wrap, i) => {
      const p = wrap.position;
      const ud = wrap.userData || {};
      const rad = ud.physRadius || 0.042;
      const isCyl = !!ud.isCylinder;
      const cylRad = ud.cylRad || 0.034;
      // 越靠近桶口的物品越早达到倾泻临界角，依次滑出桶口
      const yNorm = Math.max(0, Math.min(1, p.y / H));
      trashBodies.push({
        obj: wrap,
        x: p.x, y: p.y, z: p.z,
        vx: 0, vy: 0, vz: 0,
        wx: (rn() - 0.5) * 5.5, wy: (rn() - 0.5) * 5.5, wz: (rn() - 0.5) * 5.5,
        rad,
        isCyl,
        cylRad,
        restY: baseFloorLocal + (isCyl ? cylRad : rad * 0.88),
        restYaw: rn() * Math.PI * 2,
        detached: false,
        detachAngle: 0.55 + (1 - yNorm) * 0.55 + rn() * 0.08,
        initLocal: p.clone(),
        settled: false,
      });
    });

    const g = -9.8;
    const subDt = 1 / 120;
    let steps = 0;
    let lastTs = performance.now();

    function getBinSegment() {
      const sinA = Math.sin(binState.angle), cosA = Math.cos(binState.angle);
      const p0x = binState.slideX * dirX, p0y = R * sinA, p0z = binState.slideX * dirZ;
      const p1x = p0x + H * sinA * dirX, p1y = p0y + H * cosA, p1z = p0z + H * sinA * dirZ;
      return { p0x, p0y, p0z, p1x, p1y, p1z, sinA, cosA };
    }

    function closestOnBin(px, py, pz, seg) {
      const abx = seg.p1x - seg.p0x, aby = seg.p1y - seg.p0y, abz = seg.p1z - seg.p0z;
      const abLen2 = abx * abx + aby * aby + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((px - seg.p0x) * abx + (py - seg.p0y) * aby + (pz - seg.p0z) * abz) / abLen2));
      return {
        qx: seg.p0x + abx * t,
        qy: seg.p0y + aby * t,
        qz: seg.p0z + abz * t,
        t,
      };
    }

    function stepOnce(dt) {
      steps++;
      // 1) 桶身刚体受重力力矩倒地并微幅弹跳
      if (!binState.settled) {
        const torqueAcc = 13.0 * Math.sin(Math.max(0.18, binState.angle));
        binState.angVel += torqueAcc * dt;
        binState.angle += binState.angVel * dt;
        binState.slideX += binState.slideVel * dt;
        binState.slideVel *= 0.93;
        if (binState.angle >= Math.PI * 0.5) {
          binState.angle = Math.PI * 0.5;
          if (Math.abs(binState.angVel) > 1.1) {
            binState.angVel = -binState.angVel * 0.20;
          } else {
            binState.angVel = 0;
            binState.settled = true;
          }
        }
        const pivotY = R * Math.sin(binState.angle);
        const px = binState.slideX * dirX, pz = binState.slideX * dirZ;
        for (const gp of [parts.body, parts.detail]) {
          if (!gp) continue;
          gp.position.set(px, pivotY, pz);
          gp.rotation.order = 'YXZ';
          gp.rotation.y = -dirAng;
          gp.rotation.z = -binState.angle;
        }
      }

      const seg = getBinSegment();

      // 2) 桶盖独立刚体抛物线运动 + 地面弹跳 + 与桶身的真实双向碰撞分离（100% 杜绝桶身压穿盖子！）
      if (parts.lid) {
        if (!lidState.settled) {
          lidState.vy += g * dt;
          lidState.x += lidState.vx * dt;
          lidState.y += lidState.vy * dt;
          lidState.z += lidState.vz * dt;
          lidState.rx += lidState.wx * dt;
          lidState.rz += lidState.wz * dt;
          if (lidState.bounces >= 1) {
            lidState.wx = 0; lidState.wz = 0;
            lidState.rx *= 0.88; lidState.rz *= 0.88;
          }
          const lidTilt = Math.min(Math.PI * 0.5, Math.hypot(lidState.rx, lidState.rz));
          const minLidY = baseFloorLocal + lidR * Math.sin(lidTilt) + 0.002;
          if (lidState.y <= minLidY) {
            lidState.y = minLidY;
            lidState.wx = 0; lidState.wz = 0;
            lidState.rx *= 0.82; lidState.rz *= 0.82;
            if (Math.abs(lidState.vy) > 0.35 && lidState.bounces < 2) {
              lidState.vy = -lidState.vy * 0.28;
              lidState.vx *= 0.68; lidState.vz *= 0.68;
              lidState.bounces++;
            } else {
              lidState.bounces = Math.max(1, lidState.bounces);
              lidState.vy = 0; lidState.vx *= 0.82; lidState.vz *= 0.82;
              if (Math.hypot(lidState.vx, lidState.vz) < 0.02 && Math.hypot(lidState.rx, lidState.rz) < 0.03) {
                lidState.vx = 0; lidState.vz = 0; lidState.rx = 0; lidState.rz = 0; lidState.y = 0.002;
                lidState.settled = true;
              }
            }
          }
        }

        // 桶身 <-> 桶盖 实时双向碰撞排斥（即便桶盖已落稳，若倒下的桶身靠近也会真实推开盖子，绝不互穿！）
        const qLid = closestOnBin(lidState.x, lidState.y + lidH * 0.5, lidState.z, seg);
        const vOverlap = (lidState.y < qLid.qy + R + 0.03) && (lidState.y + lidH > qLid.qy - R - 0.02);
        if (vOverlap && binState.angle > 0.25) {
          const dx = lidState.x - qLid.qx, dz = lidState.z - qLid.qz;
          const dXZ = Math.hypot(dx, dz);
          const minSep = R + lidR + 0.045;
          if (dXZ < minSep) {
            const nx = dXZ > 0.001 ? dx / dXZ : -dirZ * sideSign;
            const nz = dXZ > 0.001 ? dz / dXZ : dirX * sideSign;
            const pen = minSep - dXZ;
            lidState.x += nx * pen;
            lidState.z += nz * pen;
            // 给予真实碰撞推开速度，并抑制桶身继续前滑
            lidState.vx += nx * Math.min(0.8, pen * 8.0);
            lidState.vz += nz * Math.min(0.8, pen * 8.0);
            lidState.settled = false;
            binState.slideVel *= 0.65;
          }
        }
        parts.lid.position.set(lidState.x, lidState.y, lidState.z);
        parts.lid.rotation.set(lidState.rx, -dirAng, lidState.rz);
      }

      // 3) 关键可拾取物品刚体：倾泻前随 parts.body 精确运动，倾泻后从桶口滚出并做全两两碰撞分离
      for (let tbIdx = 0; tbIdx < trashBodies.length; tbIdx++) {
        const tb = trashBodies[tbIdx];
        if (!tb.detached) {
          if (parts.body) {
            parts.body.updateMatrix();
            const wp = tb.initLocal.clone().applyMatrix4(parts.body.matrix);
            tb.x = wp.x; tb.y = wp.y; tb.z = wp.z;
          }
          tb.obj.position.set(tb.x, tb.y, tb.z);

          if (binState.angle >= tb.detachAngle) {
            tb.detached = true;
            // 由桶身倾倒角速度与物品高度导出真实切向抛出初速度（非预设落点）
            const tangSpd = Math.max(0.28, binState.angVel * tb.initLocal.y * 0.22) + rn() * 0.32;
            const spread = (rn() - 0.5) * 1.15 - sideSign * 0.16;
            const sAng = dirAng + spread;
            tb.vx = Math.cos(sAng) * tangSpd;
            tb.vz = Math.sin(sAng) * tangSpd;
            tb.vy = 0.08 + rn() * 0.22;
            // 从真实桶口截面内侧滑出
            const rOff = (rn() - 0.5) * 0.14;
            tb.x = seg.p1x + Math.cos(sAng) * (tb.rad + 0.03) - dirZ * rOff;
            tb.y = Math.max(tb.restY + 0.03, seg.p1y + (rn() - 0.5) * 0.06);
            tb.z = seg.p1z + Math.sin(sAng) * (tb.rad + 0.03) + dirX * rOff;
          }
        } else if (!tb.settled) {
          tb.vy += g * dt;
          tb.x += tb.vx * dt;
          tb.y += tb.vy * dt;
          tb.z += tb.vz * dt;
          if (!tb.isCyl || tb.y > tb.restY + 0.03) {
            tb.obj.rotation.x += tb.wx * dt;
            tb.obj.rotation.y += tb.wy * dt;
            tb.obj.rotation.z += tb.wz * dt;
          }

          // 地面真实碰撞 + 圆柱易拉罐触地自然横躺滚停（绝不斜角立在半空！）
          if (tb.y <= tb.restY) {
            tb.y = tb.restY;
            if (tb.isCyl) {
              // 圆柱侧躺回正力矩：主轴自然贴平地面（rx -> PI/2, rz -> 0）
              tb.obj.rotation.order = 'YXZ';
              tb.obj.rotation.x += (Math.PI * 0.5 - tb.obj.rotation.x) * 0.32;
              tb.obj.rotation.z *= 0.65;
              tb.obj.rotation.y += Math.hypot(tb.vx, tb.vz) * dt * 2.5;
              // 同步清除内部子节点的随机倾斜，确保罐身完全水平侧躺
              const inner = tb.obj.children[0];
              if (inner) {
                inner.rotation.x *= 0.65;
                inner.rotation.z *= 0.65;
              }
            }
            if (Math.abs(tb.vy) > 0.26) {
              tb.vy = -tb.vy * (tb.isCyl ? 0.24 : 0.18);
              tb.vx *= 0.72; tb.vz *= 0.72;
            } else {
              tb.vy = 0; tb.vx *= 0.84; tb.vz *= 0.84;
              tb.wx *= 0.68; tb.wy *= 0.68; tb.wz *= 0.68;
              if (Math.hypot(tb.vx, tb.vz) < 0.015) {
                tb.vx = 0; tb.vz = 0;
                if (tb.isCyl) {
                  tb.obj.rotation.x = Math.PI * 0.5;
                  tb.obj.rotation.z = 0;
                  const inner = tb.obj.children[0];
                  if (inner) { inner.rotation.x = 0; inner.rotation.z = 0; }
                }
                tb.settled = true;
              }
            }
          }
          tb.obj.position.set(tb.x, tb.y, tb.z);
        }
      }

      // 4) 全两两真实刚体分离：关键物品 <-> 桶身外壁 / 桶盖圆盘 / 彼此之间
      const detItems = trashBodies.filter(t => t.detached);
      for (const a of detItems) {
        // (a) 关键物品 <-> 桶身外壁圆柱
        const qA = closestOnBin(a.x, a.y, a.z, seg);
        const dxB = a.x - qA.qx, dzB = a.z - qA.qz;
        const dB = Math.hypot(dxB, dzB);
        const minDB = R + a.rad + 0.025;
        if (dB < minDB && a.y < qA.qy + R + a.rad) {
          const nx = dB > 0.001 ? dxB / dB : dirX;
          const nz = dB > 0.001 ? dzB / dB : dirZ;
          a.x = qA.qx + nx * minDB;
          a.z = qA.qz + nz * minDB;
          a.vx += nx * 0.25; a.vz += nz * 0.25;
        }
        // 确保位于桶口前方外侧，永不穿回桶身或桶底
        const along = (a.x - seg.p0x) * dirX + (a.z - seg.p0z) * dirZ;
        if (along < H + a.rad + 0.025) {
          const push = (H + a.rad + 0.025) - along;
          a.x += dirX * push;
          a.z += dirZ * push;
        }
        // (b) 关键物品 <-> 桶盖圆盘
        if (parts.lid) {
          const ldx = a.x - lidState.x, ldz = a.z - lidState.z;
          const ld = Math.hypot(ldx, ldz);
          const minLd = lidR + a.rad + 0.030;
          if (ld < minLd && a.y - a.rad < lidState.y + lidH + 0.02) {
            const nx = ld > 0.001 ? ldx / ld : -dirZ;
            const nz = ld > 0.001 ? ldz / ld : dirX;
            a.x = lidState.x + nx * minLd;
            a.z = lidState.z + nz * minLd;
          }
        }
        a.obj.position.set(a.x, a.y, a.z);
      }
      // (c) 关键物品 <-> 关键物品
      for (let i = 0; i < detItems.length; i++) {
        for (let j = i + 1; j < detItems.length; j++) {
          const a = detItems[i], b = detItems[j];
          const dx = b.x - a.x, dz = b.z - a.z;
          const d = Math.hypot(dx, dz);
          const minD = a.rad + b.rad + 0.015;
          if (d > 0.0001 && d < minD) {
            const push = (minD - d) * 0.5;
            const nx = dx / d, nz = dz / d;
            a.x -= nx * push; a.z -= nz * push;
            b.x += nx * push; b.z += nz * push;
            a.obj.position.set(a.x, a.y, a.z);
            b.obj.position.set(b.x, b.y, b.z);
          }
        }
      }

      return binState.settled && (!parts.lid || lidState.settled) && trashBodies.every(t => t.settled);
    }

    const sim = {
      ctx,
      active: true,
      lastFrameId: null,
      step(dt) {
        if (!sim.active) return;
        const fid = (typeof window !== 'undefined' && window.__HIKARI_FRAME_ID) || 0;
        if (fid && sim.lastFrameId === fid) return;
        if (fid) sim.lastFrameId = fid;
        const elapsed = Math.min(0.08, Math.max(0.008, Number.isFinite(dt) ? dt : 0.016));
        const nSub = Math.max(1, Math.round(elapsed / subDt));
        let allDone = false;
        for (let s = 0; s < nSub; s++) {
          allDone = stepOnce(subDt);
          if (allDone || steps > 460) break;
        }
        if (allDone || steps > 460) {
          // 最终贴地微调统一经 physicsBridge.querySurfaceY（Studio=0 / World=真实地面高度）
          if (parts.lid) {
            lidState.rx = 0; lidState.rz = 0;
            lidState.y = _queryFloorLocal(lidState.x, lidState.z, lidState.y) + 0.002;
            parts.lid.position.set(lidState.x, lidState.y, lidState.z);
            parts.lid.rotation.set(0, -dirAng, 0);
          }
          const pbFloor = getPhysicsBridge();
          for (const tb of trashBodies) {
            if (tb.detached) {
              if (tb.isCyl) {
                tb.obj.rotation.order = 'YXZ';
                tb.obj.rotation.x = Math.PI * 0.5;
                tb.obj.rotation.z = 0;
                const inner = tb.obj.children[0];
                if (inner) { inner.rotation.x = 0; inner.rotation.z = 0; }
              }
              tb.obj.updateMatrixWorld(true);
              const bb = new T.Box3().setFromObject(tb.obj);
              const wp = new T.Vector3();
              tb.obj.getWorldPosition(wp);
              const floorW = (pbFloor && typeof pbFloor.querySurfaceY === 'function')
                ? pbFloor.querySurfaceY(wp.x, wp.z, wp.y, true)
                : 0;
              const targetFloorW = Number.isFinite(floorW) ? floorW : 0;
              tb.obj.position.y += (targetFloorW - bb.min.y);
            }
          }
          sim.active = false;
          ctx.knockSim = null;
          if (pbFloor && typeof pbFloor.unregisterKnockoverSim === 'function') pbFloor.unregisterKnockoverSim(sim);
          if (HKP.ContainerPhysics && HKP.ContainerPhysics._activeKnockSim === sim) HKP.ContainerPhysics._activeKnockSim = null;
        }
      },
    };

    ctx.isKnocked = true;
    ctx.knockSim = sim;
    const pbK = getPhysicsBridge();
    if (pbK && typeof pbK.registerKnockoverSim === 'function') pbK.registerKnockoverSim(sim);
    if (HKP.ContainerPhysics) HKP.ContainerPhysics._activeKnockSim = sim;
    renderContainerMenu(ctx);
  }

  // ===========================================================================
  // 统一注册全部静态/中空容器的装卸白名单表到 HKProps.CONTAINER_LOAD_WHITELIST
  (function registerStaticContainerWhitelists() {
    if (!window.HKProps) return;
    const HKP = window.HKProps;
    HKP.CONTAINER_LOAD_WHITELIST = HKP.CONTAINER_LOAD_WHITELIST || {};
    for (const [fullKey, spec] of Object.entries(CONTAINER_SPECS)) {
      const shortKey = fullKey.includes(':') ? fullKey.split(':').pop() : fullKey;
      const rawAllowed = [];
      if (Array.isArray(spec.allowed)) rawAllowed.push(...spec.allowed);
      if (Array.isArray(spec.subModes)) {
        for (const sm of spec.subModes) {
          if (Array.isArray(sm.allowed)) rawAllowed.push(...sm.allowed);
        }
      }
      const normAllowed = Array.from(new Set(rawAllowed.map((k) => (String(k).includes(':') ? String(k).split(':').pop() : String(k)))));
      const entry = {
        id: shortKey,
        fullKey,
        label: spec.title || shortKey,
        securedCargo: false,
        allowedItems: normAllowed,
      };
      if (!HKP.CONTAINER_LOAD_WHITELIST[fullKey]) HKP.CONTAINER_LOAD_WHITELIST[fullKey] = entry;
      if (!HKP.CONTAINER_LOAD_WHITELIST[shortKey]) HKP.CONTAINER_LOAD_WHITELIST[shortKey] = entry;
    }
    if (typeof HKP.getContainerWhitelist !== 'function') {
      HKP.getContainerWhitelist = function(key) {
        return (HKP.CONTAINER_LOAD_WHITELIST && HKP.CONTAINER_LOAD_WHITELIST[key]) || null;
      };
    }
  })();

  // 10 款容器核心装载算法
  // ===========================================================================
  function areContainerItemsAvailable(cKey) {
    const spec = CONTAINER_SPECS[cKey];
    if (!spec) return false;
    const idx = getItemIndex();
    const keys = new Set();
    const addKeys = (arr) => { if (Array.isArray(arr)) for (const k of arr) keys.add(String(k)); };
    addKeys(spec.allowed);
    addKeys(spec.defaults);
    if (Array.isArray(spec.subModes)) {
      for (const sm of spec.subModes) {
        addKeys(sm.allowed);
        addKeys(sm.defaults);
      }
    }
    for (const k of keys) {
      const variant = k.includes(':') ? k.split(':').pop() : k;
      if (!VARIANT_META[variant]) continue;
      if (!idx[k]) return false;
    }
    return true;
  }

  function populateContainer(root, parts, cKey, seed, weathering) {
    if (!areContainerItemsAvailable(cKey)) return;
    const spec = CONTAINER_SPECS[cKey];
    const cfg = getContainerConfig(cKey);
    if (!spec || !cfg || !root) return;

    const { rule, sel } = getActiveRule(spec, cfg);
    const mode = rule.mode || spec.mode;

    // 确定挂载节点并清空旧内容
    let mountParent = root;
    if (spec.replacePart && parts && parts[spec.replacePart]) {
      const legacyPart = parts[spec.replacePart];
      while (legacyPart.children.length > 0) {
        const ch = legacyPart.children[legacyPart.children.length - 1];
        ch.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
        legacyPart.remove(ch);
      }
      mountParent = legacyPart;
    }
    // 彻底移除旧版写死的 ub_contents / ub_poly_contents 与旧垃圾底床
    for (const oldName of ['ub_contents', 'ub_poly_contents', '__hkTrashDecoBed']) {
      const oldNode = root.getObjectByName(oldName);
      if (oldNode) {
        oldNode.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
        if (oldNode.parent) oldNode.parent.remove(oldNode);
      }
    }
    const oldFill = mountParent.getObjectByName('__hkCustomFill') || root.getObjectByName('__hkCustomFill');
    if (oldFill) {
      oldFill.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      if (oldFill.parent) oldFill.parent.remove(oldFill);
    }

    const idxMap = getItemIndex();
    const pool = [];
    for (const k of (rule.allowed || [])) {
      if (sel.has(k) && idxMap[k]) pool.push(idxMap[k]);
    }
    if (!pool.length) return;

    const fillG = new T.Group();
    fillG.name = '__hkCustomFill';
    fillG.userData = { isDecorativeFill: (mode === 'produceCrate'), pickupable: false };
    mountParent.add(fillG);

    const rn = _rng(seed * 31 + cfg.rerollNonce * 137 + 17);
    const lv = cfg.fillLevel; // 'low' | 'mid' | 'full'

    // -------------------------------------------------------------------------
    // 模式 1：固定格位容器（红啤酒筐 6 格 / 牛乳箱 2 格）
    // -------------------------------------------------------------------------
    if (mode === 'slots' && Array.isArray(spec.slots)) {
      const [cMin, cMax] = spec.counts[lv] || spec.counts.mid;
      const targetN = Math.min(spec.slots.length, cMin + Math.floor(rn() * (cMax - cMin + 1)));
      const idxs = spec.slots.map((_, i) => i);
      for (let i = idxs.length - 1; i > 0; i--) {
        const j = Math.floor(rn() * (i + 1));
        [idxs[i], idxs[j]] = [idxs[j], idxs[i]];
      }
      for (let k = 0; k < targetN; k++) {
        const slot = spec.slots[idxs[k]];
        const item = pool[Math.floor(rn() * pool.length)];
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant, seed: Math.floor(seed + k * 29 + cfg.rerollNonce * 53), weathering,
        });
        if (!res || !res.root) continue;
        res.root.rotation.y = rn() * Math.PI * 2;
        res.root.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(res.root);
        const sz = b.getSize(new T.Vector3());
        const maxFoot = Math.max(sz.x, sz.z) * 0.5;
        if (spec.slotMaxR && maxFoot > spec.slotMaxR) {
          res.root.scale.multiplyScalar((spec.slotMaxR / maxFoot) * 0.94);
          res.root.updateMatrixWorld(true);
        }
        const b2 = new T.Box3().setFromObject(res.root);
        const ctr = b2.getCenter(new T.Vector3());
        res.root.position.set(slot[0] - ctr.x, slot[1] - b2.min.y, slot[2] - ctr.z);
        fillG.add(wrap);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 2：蔬果篮 / 木箱蔬果模式（Base v4.0：一篮一品同色系 + 真实满载 HCP / V型槽密排）
    // -------------------------------------------------------------------------
    if (mode === 'produceCrate') {
      const cs = root.userData && root.userData.containerSpec && root.userData.containerSpec.kind === 'produceCrate'
        ? root.userData.containerSpec : spec.box;
      const bx = cs;
      const innerW = bx.maxX - bx.minX;
      const innerD = bx.maxZ - bx.minZ;
      const item = pool[0];
      // 单篮锁定唯一品种色系（彻底消除苹果“底层红、上层青”分层异色！）
      const crateCultivar = Math.abs(Math.floor(seed + cfg.rerollNonce * 11)) % 3;

      const probeG = new T.Group();
      const probeRes = HKP.buildById(item.packId, item.propId, probeG, {
        variant: item.variant, seed: Math.floor(seed + 7), weathering, cultivar: crateCultivar,
      });
      if (!probeRes || !probeRes.root) return;
      if (item.pose === 'layFlat') {
        probeRes.root.rotation.order = 'YXZ';
        probeRes.root.rotation.z = Math.PI * 0.5;
      }
      const { sz: baseSz } = fitInsideBox(probeRes.root, bx, 0.96, 0.96);
      let bodySz = baseSz.clone();
      if (probeRes.parts && probeRes.parts.body) {
        probeRes.parts.body.updateMatrixWorld(true);
        const bb = new T.Box3().setFromObject(probeRes.parts.body);
        if (!bb.isEmpty()) bodySz = bb.getSize(new T.Vector3());
      }
      probeG.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });

      const spawnProduceAt = (cx, y, cz, idx, sc, poseMode, flipSign) => {
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant,
          seed: Math.floor(seed + idx * 37 + cfg.rerollNonce * 71),
          weathering,
          cultivar: crateCultivar,
        });
        if (!res || !res.root) return;
        const ir = res.root;
        ir.rotation.order = 'YXZ';
        if (poseMode === 'layFlat') {
          ir.rotation.z = flipSign * (Math.PI * 0.5 - 0.015 - rn() * 0.025);
          ir.rotation.y = (rn() - 0.5) * 0.06;
          ir.rotation.x = (rn() - 0.5) * 0.04;
        } else {
          ir.rotation.set((rn() - 0.5) * 0.24, rn() * Math.PI * 2, (rn() - 0.5) * 0.24);
        }
        if (sc && sc !== 1) ir.scale.multiplyScalar(sc);
        const { b } = fitInsideBox(ir, bx, 0.96, 0.96);
        placeClamped(ir, b, cx, y, cz, bx);
        fillG.add(wrap);
      };

      if (item.pose === 'layFlat') {
        // A) 长条根茎（白萝卜 / 胡萝卜 / 茄子）：沿长轴 X 贴壁铺底 + 上层精确落入下两根的 V 型槽（侧面 0 悬空！）
        const itemLen = Math.min(baseSz.x, innerW * 0.95);
        const itemThick = Math.max(0.046, Math.min(bodySz.z, bodySz.y));
        const rows = Math.max(3, Math.min(6, Math.floor((innerD + 0.008) / (itemThick * 0.96))));
        const colsX = (item.variant === 'carrot' || item.variant === 'eggplant' || itemLen < innerW * 0.56) ? 2 : 1;
        const maxLayers = lv === 'low' ? 1 : (lv === 'mid' ? 2 : 3);
        const flipBase = rn() > 0.5 ? 1 : -1;
        let idx = 0;

        // 底层每排 Z 坐标（紧贴前后内壁）
        const zMargin = itemThick * 0.50;
        const zSpan = Math.max(0, innerD - zMargin * 2);
        let prevZs = [];
        for (let r = 0; r < rows; r++) {
          const frac = rows === 1 ? 0.5 : (r / (rows - 1));
          prevZs.push(bx.minZ + zMargin + frac * zSpan);
        }

        for (let ly = 0; ly < maxLayers; ly++) {
          const curZs = ly === 0
            ? prevZs
            : prevZs.slice(0, -1).map((z, i) => (z + prevZs[i + 1]) * 0.5);
          if (!curZs.length) break;
          // 精确六角堆叠高度：dy = thick * 0.80（严丝合缝卡在 V 型槽里，绝不悬空！）
          const y = bx.minY + ly * (itemThick * 0.80);
          if (ly > 0 && y + itemThick * 0.45 > bx.maxY + (lv === 'full' ? 0.03 : 0.005)) break;

          const keepRows = lv === 'low' ? Math.max(2, Math.ceil(curZs.length * 0.6)) : curZs.length;
          for (let r = 0; r < keepRows; r++) {
            const cz = curZs[r];
            for (let c = 0; c < colsX; c++) {
              const cx = colsX === 1
                ? (bx.minX + bx.maxX) * 0.5 + (rn() - 0.5) * Math.max(0, (innerW - itemLen) * 0.18)
                : bx.minX + innerW * (c === 0 ? 0.25 : 0.75) + (rn() - 0.5) * 0.01;
              const dir = ((r + ly + c) % 2 === 0 ? flipBase : -flipBase);
              spawnProduceAt(cx, y, cz, idx++, 1.0, 'layFlat', dir);
            }
          }
          prevZs = curZs;
        }
      } else if (item.variant === 'watermelon' || item.variant === 'cabbage' || item.variant === 'pumpkin') {
        // B) 大型球果（西瓜 / 卷心菜 / 栗南瓜）：严格球面几何非重叠密排（0 穿模 + 0 悬空！）
        // 按内腔真实净宽精确算出 3x2 不重叠最大直径 D <= min(innerW/3, innerD/2) * 0.93
        const maxDiam = Math.min((innerW - 0.012) / 3, (innerD - 0.012) / 2) * 0.93;
        const rawDiam = Math.max(0.08, Math.max(bodySz.x, bodySz.z));
        const sc = Math.min(0.95, maxDiam / rawDiam);
        const effDiam = rawDiam * sc;
        const effH = Math.max(0.08, bodySz.y * sc);
        const stepX = (innerW - effDiam - 0.010) / 2; // 3 列中心: -stepX, 0, +stepX
        const halfZ = (innerD - effDiam - 0.010) / 2; // 2 行中心: -halfZ, +halfZ
        const botSlots = [
          [-stepX, -halfZ], [0, -halfZ], [stepX, -halfZ],
          [-stepX,  halfZ], [0,  halfZ], [stepX,  halfZ],
        ];
        // 上层 2 颗坐落在 4 颗底层围成的精确几何凹槽中：中心 x = ±stepX * 0.5, z = 0
        const topDx = stepX * 0.5;
        const topDz = halfZ;
        // 精确 3D 球面相切高度：dy = sqrt(D^2 - dx^2 - dz^2)，保证绝对零穿模且紧贴接触！
        const horiz2 = topDx * topDx + topDz * topDz;
        const touchDy = Math.sqrt(Math.max(effH * effH * 0.36, effDiam * effDiam * 1.02 - horiz2));
        const topY = bx.minY + Math.min(effH * 0.88, Math.max(effH * 0.62, touchDy * (effH / effDiam)));
        const topSlots = [[-topDx, 0], [topDx, 0]];

        let idx = 0;
        const useBot = lv === 'low' ? [botSlots[0], botSlots[3], botSlots[1]] : botSlots;
        for (const [cx, cz] of useBot) {
          spawnProduceAt(cx, bx.minY, cz, idx++, sc, 'upright', 1);
        }
        if (lv === 'mid') {
          spawnProduceAt(topSlots[0][0], topY, 0, idx++, sc, 'upright', 1);
        } else if (lv === 'full') {
          for (const [cx, cz] of topSlots) {
            spawnProduceAt(cx, topY, cz, idx++, sc, 'upright', 1);
          }
        }
      } else {
        // C) 中小球形果（蜜柑 / 苹果）：四壁贴边全铺 + 六角交错凹槽满堆（HCP），满载真正堆满至篮口！
        const diam = Math.max(0.056, Math.max(bodySz.x, bodySz.z));
        const hItem = Math.max(0.044, bodySz.y);
        const cols = Math.max(3, Math.floor((innerW + 0.006) / (diam * 0.94)));
        const rows = Math.max(2, Math.floor((innerD + 0.006) / (diam * 0.94)));
        const stepX = cols > 1 ? (innerW - diam) / (cols - 1) : 0;
        const stepZ = rows > 1 ? (innerD - diam) / (rows - 1) : 0;

        const layer0 = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            layer0.push([
              bx.minX + diam * 0.5 + c * stepX + (rn() - 0.5) * 0.004,
              bx.minZ + diam * 0.5 + r * stepZ + (rn() - 0.5) * 0.004,
            ]);
          }
        }

        // 第 2 层：精确落在底层每 4 颗果子的凹槽中心
        const layer1 = [];
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            layer1.push([
              bx.minX + diam * 0.5 + (c + 0.5) * stepX + (rn() - 0.5) * 0.004,
              bx.minZ + diam * 0.5 + (r + 0.5) * stepZ + (rn() - 0.5) * 0.004,
            ]);
          }
        }

        // 第 3 层：满载堆满至篮口
        const layer2 = [];
        for (let r = 0; r < rows - 2; r++) {
          for (let c = 0; c < cols - 2; c++) {
            layer2.push([
              bx.minX + diam * 0.5 + (c + 1.0) * stepX + (rn() - 0.5) * 0.004,
              bx.minZ + diam * 0.5 + (r + 1.0) * stepZ + (rn() - 0.5) * 0.004,
            ]);
          }
        }
        // 蜜柑这类矮扁果在满载时额外加满第 4 层微鼓果脊
        const layer3 = [];
        if (hItem < 0.062 && rows >= 3 && cols >= 5) {
          for (let c = 0; c < cols - 3; c++) {
            layer3.push([
              bx.minX + diam * 0.5 + (c + 1.5) * stepX,
              (bx.minZ + bx.maxZ) * 0.5 + (rn() - 0.5) * 0.010,
            ]);
          }
        }

        let idx = 0;
        if (lv === 'low') {
          const keep0 = layer0.filter(([x]) => x < 0.04);
          for (const [cx, cz] of keep0) spawnProduceAt(cx, bx.minY, cz, idx++, 1.0, 'upright', 1);
          const keep1 = layer1.filter(([x]) => x < -0.02);
          for (const [cx, cz] of keep1) spawnProduceAt(cx, bx.minY + hItem * 0.72, cz, idx++, 1.0, 'upright', 1);
        } else if (lv === 'mid') {
          for (const [cx, cz] of layer0) spawnProduceAt(cx, bx.minY, cz, idx++, 1.0, 'upright', 1);
          for (let i = 0; i < Math.ceil(layer1.length * 0.7); i++) {
            spawnProduceAt(layer1[i][0], bx.minY + hItem * 0.72, layer1[i][1], idx++, 1.0, 'upright', 1);
          }
        } else {
          // 满载：四层满铺堆鼓，绝无空边与悬空！
          for (const [cx, cz] of layer0) spawnProduceAt(cx, bx.minY, cz, idx++, 1.0, 'upright', 1);
          for (const [cx, cz] of layer1) spawnProduceAt(cx, bx.minY + hItem * 0.72, cz, idx++, 1.0, 'upright', 1);
          for (const [cx, cz] of layer2) spawnProduceAt(cx, bx.minY + hItem * 1.42, cz, idx++, 1.0, 'upright', 1);
          for (const [cx, cz] of layer3) spawnProduceAt(cx, bx.minY + hItem * 2.10, cz, idx++, 1.0, 'upright', 1);
        }
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 3：木箱饮品瓶箱（靠边行列网格直立贴底，绝不散在正中、绝不叠瓶盖！）
    // -------------------------------------------------------------------------
    if (mode === 'bottleGrid') {
      const bx = spec.box;
      const innerW = bx.maxX - bx.minX;
      const innerD = bx.maxZ - bx.minZ;
      // 探测所选最大瓶径
      let maxD = 0.075;
      for (const it of pool) {
        const pg = new T.Group();
        const pr = HKP.buildById(it.packId, it.propId, pg, { variant: it.variant, seed: 101, weathering });
        if (pr && pr.root) {
          pr.root.updateMatrixWorld(true);
          const s = new T.Box3().setFromObject(pr.root).getSize(new T.Vector3());
          maxD = Math.max(maxD, s.x, s.z);
        }
        pg.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      }
      const cell = maxD + 0.012;
      const cols = Math.max(2, Math.floor(innerW / cell));
      const rows = Math.max(2, Math.floor(innerD / cell));
      const stepX = (innerW - maxD) / Math.max(1, cols - 1);
      const stepZ = (innerD - maxD) / Math.max(1, rows - 1);
      const cells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          cells.push({
            cx: bx.minX + maxD * 0.5 + c * stepX,
            cz: bx.minZ + maxD * 0.5 + r * stepZ,
            r, c,
          });
        }
      }
      // 按角落优先排序（少量/适中时整齐靠一侧角落立放，绝不散在正中！）
      const cornerX = rn() > 0.5 ? 0 : (cols - 1);
      const cornerZ = rn() > 0.5 ? 0 : (rows - 1);
      cells.sort((a, b) => (Math.abs(a.c - cornerX) + Math.abs(a.r - cornerZ)) - (Math.abs(b.c - cornerX) + Math.abs(b.r - cornerZ)));

      const totalCap = cells.length;
      let keepN = totalCap;
      if (lv === 'low') keepN = Math.max(2, Math.min(totalCap, Math.round(totalCap * (0.28 + rn() * 0.14))));
      else if (lv === 'mid') keepN = Math.max(4, Math.min(totalCap, Math.round(totalCap * (0.58 + rn() * 0.16))));
      else keepN = Math.max(6, Math.min(totalCap, totalCap - (rn() > 0.65 ? 1 : 0)));

      for (let k = 0; k < keepN; k++) {
        const cl = cells[k];
        const item = pool[Math.floor(rn() * pool.length)];
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant, seed: Math.floor(seed + k * 31 + cfg.rerollNonce * 59), weathering,
        });
        if (!res || !res.root) continue;
        res.root.rotation.set((rn() - 0.5) * 0.025, rn() * Math.PI * 2, (rn() - 0.5) * 0.025);
        res.root.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(res.root);
        placeClamped(res.root, b, cl.cx + (rn() - 0.5) * 0.005, bx.minY, cl.cz + (rn() - 0.5) * 0.005, bx);
        fillG.add(wrap);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 4：货运纸箱罐装饮料（底面 3×4 整齐直立，满载精准对准罐顶叠第二层！）
    // -------------------------------------------------------------------------
    if (mode === 'canStackGrid') {
      const bx = spec.box;
      const innerW = bx.maxX - bx.minX;
      const innerD = bx.maxZ - bx.minZ;
      const canD = 0.070;
      const cols = Math.max(2, Math.floor(innerW / (canD + 0.006)));
      const rows = Math.max(2, Math.floor(innerD / (canD + 0.006)));
      const stepX = (innerW - canD) / Math.max(1, cols - 1);
      const stepZ = (innerD - canD) / Math.max(1, rows - 1);

      const cells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          cells.push({ cx: bx.minX + canD * 0.5 + c * stepX, cz: bx.minZ + canD * 0.5 + r * stepZ, r, c });
        }
      }
      // 添加底部瓦楞缓冲衬垫与纵横隔离隔板（真实日本饮料纸箱结构）
      const padMat = new T.MeshToonMaterial({ color: 0xcab082 });
      const foamMat = new T.MeshToonMaterial({ color: 0xebe6da });
      const botPad = new T.Mesh(new T.BoxGeometry(innerW - 0.004, 0.006, innerD - 0.004), foamMat);
      botPad.position.set(0, bx.minY + 0.003, 0);
      fillG.add(botPad);
      const divH = 0.115;
      for (let c = 1; c < cols; c++) {
        const xDiv = bx.minX + canD * 0.5 + (c - 0.5) * stepX;
        const dMesh = new T.Mesh(new T.BoxGeometry(0.004, divH, innerD - 0.008), padMat);
        dMesh.position.set(xDiv, bx.minY + 0.006 + divH * 0.5, 0);
        fillG.add(dMesh);
      }
      for (let r = 1; r < rows; r++) {
        const zDiv = bx.minZ + canD * 0.5 + (r - 0.5) * stepZ;
        const dMesh = new T.Mesh(new T.BoxGeometry(innerW - 0.008, divH, 0.004), padMat);
        dMesh.position.set(0, bx.minY + 0.006 + divH * 0.5, zDiv);
        fillG.add(dMesh);
      }
      const l0Keep = lv === 'low' ? Math.max(3, Math.ceil(cells.length * 0.45)) : cells.length;
      const l0Placed = [];
      let idx = 0;
      for (let k = 0; k < l0Keep; k++) {
        const cl = cells[k];
        const item = pool[Math.floor(rn() * pool.length)];
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant, seed: Math.floor(seed + idx * 29 + cfg.rerollNonce * 47), weathering,
        });
        if (!res || !res.root) continue;
        res.root.rotation.y = rn() * Math.PI * 2;
        res.root.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(res.root);
        const { fx, fz, sz } = placeClamped(res.root, b, cl.cx, bx.minY + 0.006, cl.cz, bx);
        fillG.add(wrap);
        l0Placed.push({ fx, fz, topY: bx.minY + 0.006 + sz.y });
        idx++;
      }

      // 满载时先铺一层瓦楞隔离垫板，再精准在垫板上叠放第二层（绝不悬空压拉环）
      if (lv === 'full' && l0Placed.length >= 6) {
        const l0MaxTop = Math.max(...l0Placed.map(p => p.topY));
        const midPad = new T.Mesh(new T.BoxGeometry(innerW - 0.006, 0.006, innerD - 0.006), foamMat);
        midPad.position.set(0, l0MaxTop + 0.003, 0);
        fillG.add(midPad);
        const l1Floor = l0MaxTop + 0.006;
        const l1Keep = Math.ceil(l0Placed.length * (0.60 + rn() * 0.30));
        for (let k = 0; k < l1Keep; k++) {
          const base = l0Placed[k];
          if (base.topY + 0.125 > bx.maxY) continue;
          const item = pool[Math.floor(rn() * pool.length)];
          const wrap = new T.Group();
          const res = HKP.buildById(item.packId, item.propId, wrap, {
            variant: item.variant, seed: Math.floor(seed + idx * 29 + cfg.rerollNonce * 47), weathering,
          });
          if (!res || !res.root) continue;
          res.root.rotation.y = rn() * Math.PI * 2;
          res.root.updateMatrixWorld(true);
          const b = new T.Box3().setFromObject(res.root);
          placeClamped(res.root, b, base.fx + (rn() - 0.5) * 0.003, l1Floor, base.fz + (rn() - 0.5) * 0.003, bx);
          fillG.add(wrap);
          idx++;
        }
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 5：货运纸箱废纸回收（旧报纸/纸板捆整齐平叠贴底）
    // -------------------------------------------------------------------------
    if (mode === 'paperStack') {
      const bx = spec.box;
      const n = lv === 'low' ? 2 : (lv === 'mid' ? 4 : 7);
      let curY = bx.minY;
      for (let k = 0; k < n; k++) {
        if (curY > bx.maxY - 0.03) break;
        const item = pool[k % pool.length];
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant, seed: Math.floor(seed + k * 33 + cfg.rerollNonce * 61), weathering,
        });
        if (!res || !res.root) continue;
        res.root.rotation.y = (rn() - 0.5) * 0.25;
        const { b, sz } = fitInsideBox(res.root, bx, 0.90, 0.90);
        placeClamped(res.root, b, (rn() - 0.5) * 0.02, curY, (rn() - 0.5) * 0.02, bx);
        fillG.add(wrap);
        curY += Math.max(0.024, sz.y * 0.94);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 6：购物篮 / 购物车（严格单层贴底 + 左右分区，物理上 0 悬空！）
    // -------------------------------------------------------------------------
    if (mode === 'singleLayerMix') {
      const bx = spec.box;
      const [cMin, cMax] = spec.counts[lv] || spec.counts.mid;
      const targetN = cMin + Math.floor(rn() * (cMax - cMin + 1));
      const queue = [];
      for (let k = 0; k < targetN; k++) queue.push(pool[k % pool.length]);
      // 瓶罐排前面优先靠左侧直立，果蔬排后面靠右侧平放
      queue.sort((a, b) => (a.pose === 'drink' ? 0 : 1) - (b.pose === 'drink' ? 0 : 1));
      const hasDrinks = queue.some(q => q.pose === 'drink');
      const hasProduce = queue.some(q => q.pose !== 'drink');
      const midX = (bx.minX + bx.maxX) * 0.5;
      const placed = [];

      for (let k = 0; k < queue.length; k++) {
        const item = queue[k];
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant, seed: Math.floor(seed + k * 41 + cfg.rerollNonce * 73), weathering,
        });
        if (!res || !res.root) continue;
        const ir = res.root;
        if (item.pose === 'drink') {
          ir.rotation.set((rn() - 0.5) * 0.025, rn() * Math.PI * 2, (rn() - 0.5) * 0.025);
        } else if (item.pose === 'layFlat') {
          ir.rotation.order = 'YXZ';
          ir.rotation.z = (rn() > 0.5 ? 1 : -1) * (Math.PI * 0.5 - 0.03);
          ir.rotation.y = (rn() - 0.5) * 0.22;
        } else {
          ir.rotation.set((rn() - 0.5) * 0.25, rn() * Math.PI * 2, (rn() - 0.5) * 0.25);
        }
        const { b, sz } = fitInsideBox(ir, bx, 0.85, 0.88);
        const hw = sz.x * 0.5, hd = sz.z * 0.5;
        let xLo = bx.minX + hw + 0.004, xHi = bx.maxX - hw - 0.004;
        // 分区引导（有混搭时瓶罐优先左半区、果蔬优先右半区，实在放不下再放全区）
        const prefLo = (hasDrinks && hasProduce && item.pose !== 'drink') ? Math.max(xLo, midX - 0.02) : xLo;
        const prefHi = (hasDrinks && hasProduce && item.pose === 'drink') ? Math.min(xHi, midX + 0.02) : xHi;
        const zLo = bx.minZ + hd + 0.004, zHi = bx.maxZ - hd - 0.004;

        let spot = null;
        for (let tr = 0; tr < 60; tr++) {
          const usePref = tr < 36 && prefLo < prefHi;
          const lo = usePref ? prefLo : xLo;
          const hi = usePref ? prefHi : xHi;
          const cx = lo < hi ? (lo + rn() * (hi - lo)) : (bx.minX + bx.maxX) * 0.5;
          const cz = zLo < zHi ? (zLo + rn() * (zHi - zLo)) : (bx.minZ + bx.maxZ) * 0.5;
          let hit = false;
          for (const pl of placed) {
            if (Math.abs(cx - pl.x) < (hw + pl.hw) * 0.96 && Math.abs(cz - pl.z) < (hd + pl.hd) * 0.96) {
              hit = true; break;
            }
          }
          if (!hit) { spot = { cx, cz }; break; }
        }
        if (!spot) {
          wrap.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
          continue;
        }
        const { fx, fz } = placeClamped(ir, b, spot.cx, bx.minY, spot.cz, bx);
        fillG.add(wrap);
        placed.push({ x: fx, z: fz, hw, hd });
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 7：打水桶（仅清扫小件：网兜肥皂 / 毛刷抹布，贴底不冒口）
    // -------------------------------------------------------------------------
    if (mode === 'bucketClean') {
      const bx = spec.box;
      const [cMin, cMax] = spec.counts[lv] || spec.counts.mid;
      const targetN = cMin + Math.floor(rn() * (cMax - cMin + 1));
      for (let k = 0; k < targetN; k++) {
        const item = pool[k % pool.length];
        const wrap = new T.Group();
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant, seed: Math.floor(seed + k * 43 + cfg.rerollNonce * 67), weathering,
        });
        if (!res || !res.root) continue;
        const ir = res.root;
        ir.rotation.set((rn() - 0.5) * 0.25, rn() * Math.PI * 2, (rn() - 0.5) * 0.25);
        const { b, sz } = fitInsideBox(ir, bx, 0.85, 0.85);
        const ang = (k / Math.max(1, targetN)) * Math.PI * 2 + rn() * 0.6;
        const dist = targetN === 1 ? 0 : Math.min(0.042, spec.radialMax - Math.max(sz.x, sz.z) * 0.5);
        placeClamped(ir, b, Math.cos(ang) * dist, bx.minY + (k >= 2 ? 0.032 : 0), Math.sin(ang) * dist, bx);
        fillG.add(wrap);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 模式 8：垃圾桶 / 回收桶（全实体物理垃圾：废纸团 + 1~3 关键可拾取件，倾倒时全部滚落！）
    // -------------------------------------------------------------------------
    if (mode === 'trashTub' && spec.tub) {
      const tub = getTubSpec(root, spec);
      const totalCount = lv === 'low' ? 6 : (lv === 'mid' ? 10 : 14);
      const keyPool = pool.filter(p => p.group === 'drinks');
      const wadDef = idxMap['cleaningAndPaper:paperWad'] || pool[0];
      const keyCount = keyPool.length ? (lv === 'low' ? 1 : (lv === 'mid' ? 2 : 3)) : 0;

      // 构造待装填列表：底层与中层为不可拾取废纸团，上层点缀 1~3 件关键可拾取空罐/瓶
      const queue = [];
      for (let i = 0; i < totalCount - keyCount; i++) {
        queue.push({ item: wadDef, isKey: false });
      }
      for (let k = 0; k < keyCount; k++) {
        queue.push({ item: keyPool[k % keyPool.length], isKey: true });
      }

      const placed = [];
      const keyCols = [];
      let keyIdx = 0;
      for (let idx = 0; idx < queue.length; idx++) {
        const entry = queue[idx];
        const item = entry.item;
        if (!item) continue;
        const isCyl = (item.group === 'drinks');
        const wrap = new T.Group();
        const itemWeathering = (spec.forceWasteDrinks && isCyl) ? 0.94 : Math.max(0.75, weathering);
        const res = HKP.buildById(item.packId, item.propId, wrap, {
          variant: item.variant,
          seed: Math.floor(seed + idx * 47 + cfg.rerollNonce * 89),
          weathering: itemWeathering,
        });
        if (!res || !res.root) continue;
        const ir = res.root;
        if (isCyl) {
          ir.rotation.set(0, rn() * Math.PI * 2, 0);
        } else {
          ir.rotation.set(rn() * 6, rn() * 6, rn() * 6);
        }
        ir.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(ir);
        const sz = b.getSize(new T.Vector3());
        const rad = Math.max(0.036, Math.max(sz.x, sz.y, sz.z) * 0.45);
        const cylRad = isCyl ? Math.max(0.028, Math.min(sz.x, sz.z) * 0.50) : rad;
        const ctr = b.getCenter(new T.Vector3());
        ir.position.set(-ctr.x, -ctr.y, -ctr.z);

        // 在中空锥形桶腔内按重力自底向上寻找无重叠落位（严格低于桶盖底面 7cm！）
        let best = null;
        for (let tries = 0; tries < 28; tries++) {
          const fracY = (idx / Math.max(1, queue.length - 1)) * 0.72;
          const tryY = Math.min(tub.maxY - rad - 0.02, tub.minY + rad + fracY * (tub.maxY - tub.minY - rad * 2));
          const rAtY = tub.rBot + (tub.rTop - tub.rBot) * (tryY / tub.height) - rad - 0.016;
          const ang = rn() * Math.PI * 2;
          const rr = Math.sqrt(rn()) * Math.max(0.01, rAtY);
          const cx = Math.cos(ang) * rr, cz = Math.sin(ang) * rr;
          // 按下方已放置物体的最高支撑面决定实际落位 Y
          let supportY = tub.minY + rad;
          for (const pl of placed) {
            const dXZ = Math.hypot(cx - pl.x, cz - pl.z);
            const sumR = rad + pl.rad;
            if (dXZ < sumR * 0.96) {
              const dy = Math.sqrt(Math.max(0, sumR * sumR - dXZ * dXZ));
              supportY = Math.max(supportY, pl.y + dy * 0.88);
            }
          }
          if (supportY <= tub.maxY - rad) {
            if (!best || supportY < best.y) best = { x: cx, y: supportY, z: cz };
          }
        }
        if (!best) {
          wrap.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
          continue;
        }
        wrap.position.set(best.x, best.y, best.z);
        if (isCyl) wrap.rotation.set(Math.PI * 0.5 + (rn() - 0.5) * 0.35, rn() * Math.PI * 2, 0);
        wrap.userData = {
          physRadius: rad,
          isCylinder: isCyl,
          cylRad,
          isKeyItem: entry.isKey,
          pickupable: entry.isKey,
          interactive: entry.isKey,
          label: item.label,
        };
        fillG.add(wrap);
        placed.push({ x: best.x, y: best.y, z: best.z, rad });
        if (entry.isKey) {
          keyCols.push(HKP.colliderSphere(`bin_key_item_${keyIdx++}`, [0, 0, 0], rad + 0.008, { node: wrap }));
        }
      }

      if (Array.isArray(root.userData.colliders)) {
        const baseCols = root.userData.colliders.filter(c => !(c && c.id && c.id.startsWith('bin_key_item_')));
        root.userData.colliders = [...baseCols, ...keyCols];
      }
    }
  }

  // ===========================================================================
  // 钩挂 HKProps.buildById 与右侧容器配置菜单
  // ===========================================================================
  function resolveDefaultVariant(packId, propId) {
    if (!HKP || typeof HKP.listPacks !== 'function') return '';
    const packs = HKP.listPacks();
    const pk = packs.find((p) => p && p.id === packId);
    const item = (pk && Array.isArray(pk.items)) ? pk.items.find((x) => x && x.id === propId) : null;
    if (item && Array.isArray(item.variants) && item.variants.length) return String(item.variants[0]);
    return '';
  }

  function getRootContainerCtx(root) {
    return (root && root.userData && root.userData.__hkContainerCtx) || null;
  }

  function ensureContainerTickHook(root) {
    if (!root || !root.userData || root.userData.__hkContainerTickHooked) return;
    root.userData.__hkContainerTickHooked = true;
    const prevUp = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevUp === 'function') prevUp(dt, t, ctx);
      const cctx = getRootContainerCtx(root);
      if (cctx && cctx.knockSim) cctx.knockSim.step(dt);
    };
    if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.registerProp === 'function') {
      window.HKRuntime.lifecycle.registerProp(root, { propSource: root.userData.propSource });
    }
  }

  const origBuildById = HKP.buildById.bind(HKP);
  HKP.buildById = function containerAwareBuildById(packId, propId, parent, opts) {
    const res = origBuildById(packId, propId, parent, opts);
    if (res && res.root && parent) {
      let vStr = (opts && opts.variant) ? String(opts.variant) : '';
      if (!vStr && res.root.userData && res.root.userData.variant) vStr = String(res.root.userData.variant);
      if (!vStr) vStr = resolveDefaultVariant(packId, propId);
      const cKey = `${propId}:${vStr}`;
      if (CONTAINER_SPECS[cKey]) {
        const root = res.root;
        const prevCtx = getRootContainerCtx(root);
        if (prevCtx) stopPhysicsSim(prevCtx);
        const seed = (opts && opts.seed != null) ? Number(opts.seed) : 101;
        const weathering = (opts && opts.weathering != null) ? Number(opts.weathering) : 0.38;
        const origCols = Array.isArray(root.userData.colliders)
          ? root.userData.colliders.map(c => Object.assign({}, c))
          : null;
        const ctx = {
          cKey, root, parts: res.parts || {}, seed, weathering,
          origColliders: origCols, isKnocked: false, knockSim: null,
          populate() { populateContainer(this.root, this.parts, this.cKey, this.seed, this.weathering); },
        };
        root.userData.__hkContainerCtx = ctx;
        window.__hkContainerCtx = ctx;
        _studioMenuCtx = ctx;
        if (CONTAINER_SPECS[cKey].supportsKnockover && Array.isArray(root.userData.interactables)) {
          root.userData.interactables.forEach(it => {
            if (it && it.id === 'lid' && typeof it.setValue === 'function' && !it._hkWrapped) {
              const origSet = it.setValue.bind(it);
              it.setValue = function(v) {
                if (ctx.isKnocked) resetBinPose(ctx);
                origSet(v);
              };
              it._hkWrapped = true;
            }
          });
        }
        populateContainer(root, res.parts || {}, cKey, seed, weathering);
        ensureContainerTickHook(root);
        (typeof queueMicrotask === 'function' ? queueMicrotask(() => renderContainerMenu(ctx)) : Promise.resolve().then(() => renderContainerMenu(ctx)));
      }
    }
    return res;
  };
  if (typeof HKP.populateContainer !== 'function') HKP.populateContainer = populateContainer;
  if (typeof HKP.getContainerContext !== 'function') {
    HKP.getContainerContext = function (root) { return getRootContainerCtx(root) || (window.__hkContainerCtx || null); };
  }

  let _studioMenuCtx = null;

  function removeContainerMenu() {
    const old = document.getElementById('hkContainerFillCard');
    if (old) old.remove();
  }

  function renderContainerMenu(ctxArg) {
    const ctx = ctxArg || _studioMenuCtx;
    const insBody = document.getElementById('insBody');
    if (!insBody || !ctx) return;
    const { cKey } = ctx;
    const spec = CONTAINER_SPECS[cKey];
    const cfg = getContainerConfig(cKey);
    if (!spec || !cfg) return;

    removeContainerMenu();
    const { rule, sel } = getActiveRule(spec, cfg);
    const idxMap = getItemIndex();

    const card = document.createElement('div');
    card.id = 'hkContainerFillCard';
    card.style.cssText = 'padding:7px 8px;border-radius:8px;background:rgba(47,108,90,0.08);border:1px solid rgba(47,108,90,0.28);display:flex;flex-direction:column;gap:6px;';

    // 1) 标题 + 随机摆放
    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px;';
    topRow.innerHTML = `<span style="font-size:10.5px;font-weight:800;color:#245748;white-space:nowrap;">📦 ${spec.title}</span>`;
    const rerollBtn = document.createElement('button');
    rerollBtn.type = 'button';
    rerollBtn.className = 'btn';
    rerollBtn.style.cssText = 'padding:2px 6px;font-size:9.5px;white-space:nowrap;';
    rerollBtn.textContent = '🎲 随机摆放';
    rerollBtn.onclick = () => {
      if (ctx.isKnocked) resetBinPose(ctx);
      cfg.rerollNonce++;
      populateContainer(ctx.root, ctx.parts, ctx.cKey, ctx.seed, ctx.weathering);
    };
    topRow.appendChild(rerollBtn);
    card.appendChild(topRow);

    // 2) 互斥品类模式切换（如木箱：[饮品瓶箱 | 蔬果周转箱]，纸箱：[罐装饮料箱 | 废纸回收箱]）
    if (spec.subModes) {
      const modeRow = document.createElement('div');
      modeRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px;';
      modeRow.innerHTML = '<span style="font-size:10px;font-weight:700;opacity:.85;white-space:nowrap;">用途模式</span>';
      const mBtns = document.createElement('div');
      mBtns.style.cssText = 'display:flex;gap:3px;';
      for (const sm of spec.subModes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (cfg.subModeId === sm.id ? ' active' : '');
        b.style.cssText = 'white-space:nowrap;padding:2px 7px;font-size:10px;';
        b.textContent = sm.label;
        b.onclick = () => {
          cfg.subModeId = sm.id;
          populateContainer(ctx.root, ctx.parts, ctx.cKey, ctx.seed, ctx.weathering);
          renderContainerMenu(ctx);
        };
        mBtns.appendChild(b);
      }
      modeRow.appendChild(mBtns);
      card.appendChild(modeRow);
    }

    // 3) 3 态装载量（少量 / 适中 / 满载）
    const lvlRow = document.createElement('div');
    lvlRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px;';
    lvlRow.innerHTML = '<span style="font-size:10px;font-weight:700;opacity:.85;white-space:nowrap;">装载量</span>';
    const lvlBtns = document.createElement('div');
    lvlBtns.style.cssText = 'display:flex;gap:3px;';
    for (const lv of [{ id: 'low', label: '少量' }, { id: 'mid', label: '适中' }, { id: 'full', label: '满载' }]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (cfg.fillLevel === lv.id ? ' active' : '');
      b.style.cssText = 'white-space:nowrap;padding:2px 7px;font-size:10px;';
      b.textContent = lv.label;
      b.onclick = () => {
        if (ctx.isKnocked) resetBinPose(ctx);
        cfg.fillLevel = lv.id;
        cfg.rerollNonce++;
        populateContainer(ctx.root, ctx.parts, ctx.cKey, ctx.seed, ctx.weathering);
        renderContainerMenu(ctx);
      };
      lvlBtns.appendChild(b);
    }
    lvlRow.appendChild(lvlBtns);
    card.appendChild(lvlRow);

    // 4) 品类选择提示行
    const hdr2 = document.createElement('div');
    hdr2.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-size:9.5px;opacity:.85;gap:4px;';
    const ruleText = rule.singleSelect
      ? '单选（一篮一品·不随随机重置）'
      : (rule.maxSelect ? `限选 1~${rule.maxSelect} 种（不随随机重置）` : '多选（不随随机重置）');
    hdr2.innerHTML = `<span style="white-space:nowrap;">${ruleText}</span>`;
    card.appendChild(hdr2);

    // 5) 品类按钮网格
    const grid = document.createElement('div');
    grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;';
    const radioName = `hk_fill_r_${cKey.replace(/[^a-zA-Z0-9]/g, '_')}`;
    for (const k of (rule.allowed || [])) {
      const it = idxMap[k];
      if (!it) continue;
      const checked = sel.has(k);
      const lbl = document.createElement('label');
      lbl.style.cssText = `display:inline-flex;align-items:center;gap:3px;padding:2px 5px;border-radius:5px;font-size:10px;cursor:pointer;user-select:none;border:1px solid ${checked ? 'rgba(47,108,90,0.65)' : 'rgba(52,72,66,0.20)'};background:${checked ? 'rgba(47,108,90,0.16)' : 'rgba(255,255,255,0.62)'};`;
      const inp = document.createElement('input');
      inp.type = rule.singleSelect ? 'radio' : 'checkbox';
      if (rule.singleSelect) inp.name = radioName;
      inp.checked = checked;
      inp.style.margin = '0';
      inp.onchange = () => {
        if (ctx.isKnocked) resetBinPose(ctx);
        if (rule.singleSelect) {
          sel.clear();
          sel.add(k);
          populateContainer(ctx.root, ctx.parts, ctx.cKey, ctx.seed, ctx.weathering);
          renderContainerMenu(ctx);
        } else {
          if (inp.checked) {
            if (rule.maxSelect && sel.size >= rule.maxSelect) {
              // 超过上限时自动替换最早勾选的一项，保持顺手交互
              const oldest = sel.values().next().value;
              if (oldest) sel.delete(oldest);
            }
            sel.add(k);
          } else {
            if (sel.size > 1) sel.delete(k); // 至少保留 1 项避免空篮困惑
          }
          populateContainer(ctx.root, ctx.parts, ctx.cKey, ctx.seed, ctx.weathering);
          renderContainerMenu(ctx);
        }
      };
      lbl.appendChild(inp);
      lbl.appendChild(document.createTextNode(it.label));
      grid.appendChild(lbl);
    }
    card.appendChild(grid);

    // 6) 垃圾桶专属：真实碰撞冲量推倒物理测试按钮（非预设动画！）
    if (spec.supportsKnockover) {
      const physRow = document.createElement('div');
      physRow.style.cssText = 'display:flex;gap:4px;margin-top:2px;padding-top:5px;border-top:1px dashed rgba(47,108,90,0.24);';
      const knockBtn = document.createElement('button');
      knockBtn.type = 'button';
      knockBtn.className = 'btn';
      knockBtn.style.cssText = 'flex:1;padding:3px 6px;font-size:10px;font-weight:700;white-space:nowrap;';
      knockBtn.textContent = '💥 模拟撞击推倒';
      knockBtn.onclick = () => triggerImpulseKnockover(ctx);

      const rstBtn = document.createElement('button');
      rstBtn.type = 'button';
      rstBtn.className = 'btn';
      rstBtn.style.cssText = 'padding:3px 7px;font-size:10px;white-space:nowrap;';
      rstBtn.textContent = '↺ 复位';
      rstBtn.onclick = () => resetBinPose(ctx);

      physRow.appendChild(knockBtn);
      physRow.appendChild(rstBtn);
      card.appendChild(physRow);
    }

    const varBar = document.getElementById('varBar');
    if (varBar && varBar.parentElement && varBar.parentElement.nextSibling) {
      insBody.insertBefore(card, varBar.parentElement.nextSibling);
    } else {
      insBody.prepend(card);
    }
  }

  function watchInspector() {
    const insBody = document.getElementById('insBody');
    if (!insBody) return;
    let timer = null;
    const obs = new MutationObserver(() => {
      if (!_studioMenuCtx) return;
      if (document.getElementById('hkContainerFillCard')) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => renderContainerMenu(_studioMenuCtx), 25);
    });
    obs.observe(insBody, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchInspector);
  else watchInspector();
})();


// =============================================================================
// HKProps.ContainerPhysics v2.0
// 精确 3D 胶囊线段碰撞（零假圆盘悬空）+ 逐端点斜壁/提手硬投影（零穿篮壁/提手）
// + 支撑链验证防空中休眠 + 达朗贝尔虚拟惯性力 + 库仑静/动摩擦 + 真实倾倒滚动
// 遵循 04_SPECIAL_INTERACTION_SPEC.md v2.2 §5
// =============================================================================
(function () {
  const HKP = window.HKProps;
  const T = window.THREE;
  if (!HKP || !T) return;

  const GRAVITY = new T.Vector3(0, -9.81, 0);
  const UP_AXIS = new T.Vector3(0, 1, 0);

  // 精确计算两条 3D 线段 P(s)=a1+s*(b1-a1) 与 Q(t)=a2+t*(b2-a2) 的最近点
  function _closestSegSeg(a1, b1, a2, b2, outP, outQ) {
    const d1x = b1.x - a1.x, d1y = b1.y - a1.y, d1z = b1.z - a1.z;
    const d2x = b2.x - a2.x, d2y = b2.y - a2.y, d2z = b2.z - a2.z;
    const rx = a1.x - a2.x,  ry = a1.y - a2.y,  rz = a1.z - a2.z;
    const a = d1x * d1x + d1y * d1y + d1z * d1z;
    const e = d2x * d2x + d2y * d2y + d2z * d2z;
    const f = d2x * rx + d2y * ry + d2z * rz;
    let s = 0, t = 0;

    if (a <= 1e-8 && e <= 1e-8) {
      outP.copy(a1); outQ.copy(a2);
      return outP.distanceToSquared(outQ);
    }
    if (a <= 1e-8) {
      s = 0;
      t = Math.max(0, Math.min(1, f / e));
    } else {
      const c = d1x * rx + d1y * ry + d1z * rz;
      if (e <= 1e-8) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else {
        const b = d1x * d2x + d1y * d2y + d1z * d2z;
        const denom = a * e - b * b;
        if (denom !== 0) {
          s = Math.max(0, Math.min(1, (b * f - c * e) / denom));
        } else {
          s = 0;
        }
        t = (b * s + f) / e;
        if (t < 0) {
          t = 0;
          s = Math.max(0, Math.min(1, -c / a));
        } else if (t > 1) {
          t = 1;
          s = Math.max(0, Math.min(1, (b - c) / a));
        }
      }
    }
    outP.set(a1.x + d1x * s, a1.y + d1y * s, a1.z + d1z * s);
    outQ.set(a2.x + d2x * t, a2.y + d2y * t, a2.z + d2z * t);
    return outP.distanceToSquared(outQ);
  }

  // 精确容器内腔规格（严格贴合实测栅格/钢丝内表面，绝不越界！）
  const PHYS_CONTAINERS = {
    'shoppingCart:handBasket': {
      // 绿篮实测：底板顶面 y=0.021，内侧栅格内面 X∈[-0.200,+0.200], Z∈[-0.130,+0.130]
      minY: 0.021,
      maxY: 0.210,
      floorYAtX() { return 0.021; },
      boundsAtY(y) {
        return { minX: -0.196, maxX: 0.196, minZ: -0.126, maxZ: 0.126 };
      },
      // 两根完整白色折弯提手（每根拆为 3 段精确胶囊障碍体，完全覆盖提手实体！）
      obstacles: [
        // 后侧白提手 (z < 0)
        { a: new T.Vector3(-0.14, 0.220, -0.144), b: new T.Vector3(-0.12, 0.240, -0.094), r: 0.015 },
        { a: new T.Vector3(-0.12, 0.240, -0.094), b: new T.Vector3( 0.12, 0.240, -0.094), r: 0.015 },
        { a: new T.Vector3( 0.12, 0.240, -0.094), b: new T.Vector3( 0.14, 0.220, -0.144), r: 0.015 },
        // 前侧白提手 (z > 0)
        { a: new T.Vector3(-0.14, 0.220,  0.144), b: new T.Vector3(-0.12, 0.240,  0.094), r: 0.015 },
        { a: new T.Vector3(-0.12, 0.240,  0.094), b: new T.Vector3( 0.12, 0.240,  0.094), r: 0.015 },
        { a: new T.Vector3( 0.12, 0.240,  0.094), b: new T.Vector3( 0.14, 0.220,  0.144), r: 0.015 },
      ],
      // 手提篮高度受限于 0.21m，投落高度设为 0.23m 避免压在提手上
      dropY: 0.22,
      shakeMode: 'basket',
    },
    'shoppingCart:cartStandard': {
      // 购物车钢丝网篮内腔：底面从后到前微斜上升（x=-0.16 时 y=0.512，x=+0.34 时 y=0.542）
      minY: 0.506,
      maxY: 0.855,
      floorYAtX(x) {
        const u = Math.max(0, Math.min(1, (x + 0.16) / 0.50));
        return 0.506 + u * 0.030;
      },
      boundsAtY(y) {
        const t = Math.max(0, Math.min(1, (y - 0.512) / 0.340));
        // 严格内缩于铁丝网篮内壁与红色儿童座椅前侧（x >= -0.155）
        return {
          minX: -0.155 - t * 0.008,
          maxX:  0.315 + t * 0.032,
          minZ: -0.175 - t * 0.022,
          maxZ:  0.175 + t * 0.022,
        };
      },
      obstacles: [],
      dropY: 0.86,
      shakeMode: 'cart',
    },
  };

  function _classifyItem(meshGroup, itemKey) {
    meshGroup.updateMatrixWorld(true);
    const invRoot = new T.Matrix4().copy(meshGroup.matrixWorld).invert();
    const mLocal = new T.Matrix4();
    const v = new T.Vector3();

    // 第一遍：精确顶点级遍历，求真实局部包围盒中心（彻底消除子物体 Y 旋转导致的 AABB 半径虚胖 41%！）
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    const verts = [];
    meshGroup.traverse((o) => {
      if (o.isMesh && o.visible && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
        const pos = o.geometry.attributes.position;
        mLocal.multiplyMatrices(invRoot, o.matrixWorld);
        for (let k = 0; k < pos.count; k++) {
          v.fromBufferAttribute(pos, k).applyMatrix4(mLocal);
          if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
          if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
          if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
          verts.push(v.x, v.y, v.z);
        }
      }
    });

    if (verts.length === 0) {
      return {
        kind: 'sphere', radius: 0.04, height: 0.08, halfH: 0.04, segHalf: 0,
        centerOffset: new T.Vector3(), capsules: [{ y0: 0, y1: 0, r: 0.04 }],
        muS: 0.12, muK: 0.06, restitution: 0.14, tipRatio: 0.6,
      };
    }

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const h = Math.max(0.05, maxY - minY);
    const halfH = h * 0.5;

    // 第二遍：按高度分层精确计算真实旋转不变半径（柱身最大半径 + 上 35% 瓶颈半径 + 3D 球体半径）
    const neckCutY = minY + h * 0.66;
    let trueMaxR = 0, neckMaxR = 0, sphereR = 0;
    for (let i = 0; i < verts.length; i += 3) {
      const dx = verts[i] - cx;
      const dy = verts[i + 1] - cy;
      const dz = verts[i + 2] - cz;
      const rXZ = Math.hypot(dx, dz);
      if (rXZ > trueMaxR) trueMaxR = rXZ;
      if (verts[i + 1] > neckCutY && rXZ > neckMaxR) neckMaxR = rXZ;
      const r3 = Math.hypot(dx, dy, dz);
      if (r3 > sphereR) sphereR = r3;
    }

    const ctr = new T.Vector3(cx, cy, cz);
    const diam = Math.max(0.04, trueMaxR * 2.0);
    const isBottle = /Bottle|Can|thermos/i.test(itemKey || '') || (h > diam * 1.25);
    const isLong = /daikon|carrot|eggplant/i.test(itemKey || '');

    if (isBottle) {
      const r = Math.max(0.020, trueMaxR);
      const isTapered = neckMaxR > 0.008 && neckMaxR < r * 0.72 && h > 0.15;
      let capsules;
      if (isTapered) {
        // 真实双段瓶身+瓶颈胶囊：消除瓶肩/瓶颈处 3~4cm 隐形空气缝！
        const neckR = Math.max(0.012, neckMaxR);
        const bodyTopY = -halfH + h * 0.64;
        const bodyY0 = -halfH + Math.min(r, h * 0.25);
        const bodyY1 = Math.max(bodyY0 + 0.002, bodyTopY - r * 0.55);
        const neckY0 = Math.max(bodyY1, bodyTopY - neckR * 0.3);
        const neckY1 = Math.max(neckY0 + 0.002, halfH - neckR);
        capsules = [
          { y0: bodyY0, y1: bodyY1, r },
          { y0: neckY0, y1: neckY1, r: neckR },
        ];
      } else {
        const segHalf = Math.max(0.002, halfH - r);
        capsules = [{ y0: -segHalf, y1: segHalf, r }];
      }
      return {
        kind: 'cylinder',
        radius: r,
        height: h,
        halfH,
        segHalf: Math.max(0.002, halfH - r),
        centerOffset: ctr,
        capsules,
        muS: 0.24,
        muK: 0.14,
        restitution: 0.14,
        tipRatio: (r * 0.78) / halfH,
      };
    }

    if (isLong) {
      const r = Math.max(0.020, trueMaxR * 0.92);
      const segHalf = Math.max(0.004, halfH - r);
      return {
        kind: 'capsule',
        radius: r,
        height: h,
        halfH,
        segHalf,
        centerOffset: ctr,
        capsules: [{ y0: -segHalf, y1: segHalf, r }],
        muS: 0.28,
        muK: 0.16,
        restitution: 0.10,
        tipRatio: 0.42,
      };
    }

    // 苹果/蜜柑/卷心菜等近似球体：使用平均外包半径，贴地与相邻接触零悬空
    const r = Math.max(0.026, Math.min(sphereR, (trueMaxR + halfH) * 0.51));
    return {
      kind: 'sphere',
      radius: r,
      height: r * 2,
      halfH: r,
      segHalf: 0,
      centerOffset: ctr,
      capsules: [{ y0: 0, y1: 0, r }],
      muS: 0.12,
      muK: 0.06,
      restitution: 0.14,
      tipRatio: 0.65,
    };
  }

  class ContainerPhysicsSystem {
    constructor(mountNode, fillGroup, spec) {
      this.mountNode = mountNode;
      this.fillGroup = fillGroup;
      this.spec = spec;
      this.bodies = [];
      this.sleeping = false;
      this.sleepTimer = 0;

      this._hasPrev = false;
      this._prevPos = new T.Vector3();
      this._prevVel = new T.Vector3();
      this._curPos = new T.Vector3();
      this._curVel = new T.Vector3();
      this._accWorld = new T.Vector3();
      this._smoothAcc = new T.Vector3();
      this._worldQuat = new T.Quaternion();
      this._invQuat = new T.Quaternion();
      this._localEffG = new T.Vector3(0, -9.81, 0);

      // 复用临时向量避免 GC
      this._tmpAxis = new T.Vector3();
      this._tmpP = new T.Vector3();
      this._tmpQ = new T.Vector3();
      this._a1 = new T.Vector3();
      this._b1 = new T.Vector3();
      this._a2 = new T.Vector3();
      this._b2 = new T.Vector3();
      this._qYaw = new T.Quaternion();
      this._qTip = new T.Quaternion();

      this.demoAnim = null;
      this.impactCount = 0;
    }

    buildBodies() {
      this.bodies = [];
      const children = this.fillGroup.children.slice();
      const bFloor = this.spec.boundsAtY(this.spec.minY + 0.05);

      for (let i = 0; i < children.length; i++) {
        const obj = children[i];
        const origPos = obj.position.clone();
        const origRotY = obj.rotation.y;
        obj.position.set(0, 0, 0);
        obj.rotation.set(0, 0, 0);
        const keyHint = (obj.userData && obj.userData._itemKey) || obj.name || '';
        const meta = _classifyItem(obj, keyHint);

        // 三轴严格居中到 pivot 原点（彻底消除局部 X/Z 偏心导致的穿墙！）
        const pivot = new T.Group();
        pivot.name = `physBody_${i}`;
        this.fillGroup.remove(obj);
        obj.position.set(-meta.centerOffset.x, -meta.centerOffset.y, -meta.centerOffset.z);
        pivot.add(obj);
        this.fillGroup.add(pivot);

        const body = {
          pivot,
          mesh: obj,
          meta,
          pos: new T.Vector3(),
          vel: new T.Vector3(),
          quat: new T.Quaternion(),
          tipped: false,
          tipAxis: new T.Vector3(0, 0, 1),
          tipAngle: 0,
          tipVel: 0,
          yaw: origRotY,
          rollQuat: new T.Quaternion(),
          supported: false,
          onFloor: false,
        };

        // 如果长条蔬菜或高瓶高于手提篮提手净空，初始自然平放
        if (meta.kind === 'capsule' && meta.height > (this.spec.maxY - this.spec.minY) * 0.85) {
          body.tipped = true;
          body.tipAngle = Math.PI * 0.5;
        }

        const rSafe = meta.radius + 0.008;
        const fx = Math.max(bFloor.minX + rSafe, Math.min(bFloor.maxX - rSafe, origPos.x));
        const fz = Math.max(bFloor.minZ + rSafe, Math.min(bFloor.maxZ - rSafe, origPos.z));
        const fy = this.spec.floorYAtX(fx) + (body.tipped ? meta.radius : meta.halfH) + 0.015 + (i % 3) * 0.012;
        body.pos.set(fx, fy, fz);

        this._updateBodyQuat(body);
        this._syncBodyTransform(body);
        this.bodies.push(body);
      }
      this.wake();
    }

    wake() {
      this.sleeping = false;
      this.sleepTimer = 0;
    }

    prewarm(steps) {
      const n = steps || 75;
      for (let s = 0; s < n; s++) {
        this._stepSub(1 / 60, new T.Vector3(0, -9.81, 0));
      }
      for (const b of this.bodies) {
        b.vel.set(0, 0, 0);
        b.tipVel = 0;
        this._syncBodyTransform(b);
      }
      this.sleepTimer = 0;
    }

    dropAll() {
      const bMid = this.spec.boundsAtY(this.spec.minY + 0.08);
      const spanX = (bMid.maxX - bMid.minX) * 0.65;
      const spanZ = (bMid.maxZ - bMid.minZ) * 0.55;
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        const m = b.meta;
        const col = i % 3;
        const row = Math.floor(i / 3);
        const gx = (col - 1) * (spanX * 0.36) + (Math.random() - 0.5) * 0.025;
        const gz = ((row % 2) - 0.5) * (spanZ * 0.45) + (Math.random() - 0.5) * 0.025;
        const rSafe = m.radius + 0.012;
        const hasHandles = !!(this.spec.obstacles && this.spec.obstacles.length);
        const zLo = hasHandles ? -0.040 : (bMid.minZ + rSafe);
        const zHi = hasHandles ?  0.040 : (bMid.maxZ - rSafe);
        b.pos.set(
          Math.max(bMid.minX + rSafe, Math.min(bMid.maxX - rSafe, gx)),
          this.spec.dropY + i * 0.048,
          Math.max(zLo, Math.min(zHi, gz))
        );
        b.vel.set((Math.random() - 0.5) * 0.12, -0.35, (Math.random() - 0.5) * 0.12);
        b.tipped = (m.kind === 'capsule' && m.height > (this.spec.maxY - this.spec.minY) * 0.85);
        b.tipAngle = b.tipped ? Math.PI * 0.5 : 0;
        b.tipVel = 0;
        b.rollQuat.identity();
        b.supported = false;
        b.onFloor = false;
        this._updateBodyQuat(b);
        this._syncBodyTransform(b);
      }
      this.wake();
    }

    _updateBodyQuat(b) {
      if (b.meta.kind === 'sphere') {
        b.quat.copy(b.rollQuat);
      } else {
        this._qYaw.setFromAxisAngle(UP_AXIS, b.yaw);
        this._qTip.setFromAxisAngle(b.tipAxis, b.tipAngle);
        b.quat.copy(this._qTip).multiply(this._qYaw);
      }
    }

    _syncBodyTransform(b) {
      b.pivot.position.copy(b.pos);
      b.pivot.quaternion.copy(b.quat);
    }

    _getCapsuleEndpoints(b, outA, outB) {
      if (b.meta.segHalf <= 1e-5) {
        outA.copy(b.pos);
        outB.copy(b.pos);
        return;
      }
      this._tmpAxis.set(0, 1, 0).applyQuaternion(b.quat);
      outA.copy(b.pos).addScaledVector(this._tmpAxis, -b.meta.segHalf);
      outB.copy(b.pos).addScaledVector(this._tmpAxis,  b.meta.segHalf);
    }

    // 将刚体严格投影回容器内腔（先避开白色提手，再精确平底圆柱/胶囊底板与四壁硬限位，彻底 0 穿墙、0 穿底、0 穿提手！）
    _projectBodyToContainer(b, dt, effG, horizAcc, applyFriction) {
      const wallPad = 0.005;
      const r = b.meta.radius;
      const halfH = b.meta.halfH;

      let hitFloor = false;
      let hitWallX = 0, hitWallZ = 0;

      // 1) 优先避让所有白色折叠提手胶囊（在壁面/底板钳位之前执行，防止被提手推出壁外！）
      const obstacles = this.spec.obstacles;
      if (obstacles && obstacles.length) {
        const ax = this._tmpAxis.set(0, 1, 0).applyQuaternion(b.quat);
        // 对平顶圆柱使用完整半高线段（±(halfH - r*0.35)）检测提手，杜绝罐顶/瓶肩擦穿白提手
        const obsSeg = b.meta.kind === 'cylinder' ? Math.max(0.002, halfH - r * 0.35) : b.meta.segHalf;
        const oa = this._a2.copy(b.pos).addScaledVector(ax, -obsSeg);
        const oc = this._b2.copy(b.pos).addScaledVector(ax,  obsSeg);
        for (const obs of obstacles) {
          const distSq = _closestSegSeg(oa, oc, obs.a, obs.b, this._tmpP, this._tmpQ);
          const minDist = r + obs.r + 0.004;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 1e-4;
            const pen = minDist - dist;
            let nx = (this._tmpP.x - this._tmpQ.x) / dist;
            let ny = (this._tmpP.y - this._tmpQ.y) / dist;
            let nz = (this._tmpP.z - this._tmpQ.z) / dist;
            if (dist < 1e-3) { nx = 0; ny = -0.45; nz = obs.a.z > 0 ? -0.89 : 0.89; }
            // 始终优先向篮心内部/下方退让，绝不把物品卡在提手上方
            if (ny > 0.15 && b.pos.y < obs.a.y + 0.03) {
              ny = -0.35;
              nz = obs.a.z > 0 ? -Math.abs(nz || 0.7) : Math.abs(nz || 0.7);
            }
            const nLen = Math.hypot(nx, ny, nz) || 1;
            nx /= nLen; ny /= nLen; nz /= nLen;

            b.pos.x += nx * pen; b.pos.y += ny * pen; b.pos.z += nz * pen;
            oa.x += nx * pen; oa.y += ny * pen; oa.z += nz * pen;
            oc.x += nx * pen; oc.y += ny * pen; oc.z += nz * pen;

            if (applyFriction) {
              const vn = b.vel.x * nx + b.vel.y * ny + b.vel.z * nz;
              if (vn < 0) {
                const imp = -(1 + b.meta.restitution) * vn;
                b.vel.x += nx * imp; b.vel.y += ny * imp; b.vel.z += nz * imp;
              }
            }
          }
        }
      }

      // 2) 计算刚体在当前姿态下的精确 X / Y / Z 轴半包络（平底圆柱用解析支撑函数 ex=|ux|*H + sqrt(1-ux^2)*R，0 棱角穿模！）
      let ex, ey, ez;
      if (b.meta.kind === 'cylinder') {
        const ax = this._tmpAxis.set(0, 1, 0).applyQuaternion(b.quat);
        const ux = Math.min(1, Math.abs(ax.x));
        const uy = Math.min(1, Math.abs(ax.y));
        const uz = Math.min(1, Math.abs(ax.z));
        ex = ux * halfH + Math.sqrt(Math.max(0, 1 - ux * ux)) * r;
        ey = uy * halfH + Math.sqrt(Math.max(0, 1 - uy * uy)) * r;
        ez = uz * halfH + Math.sqrt(Math.max(0, 1 - uz * uz)) * r;
      } else if (b.meta.kind === 'capsule') {
        const ax = this._tmpAxis.set(0, 1, 0).applyQuaternion(b.quat);
        ex = Math.abs(ax.x) * b.meta.segHalf + r;
        ey = Math.abs(ax.y) * b.meta.segHalf + r;
        ez = Math.abs(ax.z) * b.meta.segHalf + r;
      } else {
        ex = r; ey = r; ez = r;
      }

      // 3) 底板精确限位（支持购物车前高后低斜底板：同时校验左/中/右三个 X 采样点！）
      const fyL = this.spec.floorYAtX(b.pos.x - ex * 0.7);
      const fyC = this.spec.floorYAtX(b.pos.x);
      const fyR = this.spec.floorYAtX(b.pos.x + ex * 0.7);
      const minCenterY = Math.max(fyL, fyC, fyR) + ey;
      if (b.pos.y < minCenterY) {
        b.pos.y = minCenterY;
        hitFloor = true;
      }

      // 4) 四面壁面精确硬限位（取刚体底部与顶部较窄一侧的壁界，确保 100% 落在栅格/铁丝内腔！）
      const bBot = this.spec.boundsAtY(Math.max(this.spec.minY, b.pos.y - ey));
      const bTop = this.spec.boundsAtY(Math.max(this.spec.minY, b.pos.y + ey));
      const minX = Math.max(bBot.minX, bTop.minX) + ex + wallPad;
      const maxX = Math.min(bBot.maxX, bTop.maxX) - ex - wallPad;
      const minZ = Math.max(bBot.minZ, bTop.minZ) + ez + wallPad;
      const maxZ = Math.min(bBot.maxZ, bTop.maxZ) - ez - wallPad;

      if (minX <= maxX) {
        if (b.pos.x < minX) { b.pos.x = minX; hitWallX = -1; }
        else if (b.pos.x > maxX) { b.pos.x = maxX; hitWallX = 1; }
      } else {
        b.pos.x = (bBot.minX + bBot.maxX) * 0.5;
      }
      if (minZ <= maxZ) {
        if (b.pos.z < minZ) { b.pos.z = minZ; hitWallZ = -1; }
        else if (b.pos.z > maxZ) { b.pos.z = maxZ; hitWallZ = 1; }
      } else {
        b.pos.z = (bBot.minZ + bBot.maxZ) * 0.5;
      }

      if (hitFloor) {
        b.onFloor = true;
        b.supported = true;
      }

      if (!applyFriction) return;

      // 底板速度响应 + 库仑静/动摩擦 + 球体真实滚动
      if (hitFloor) {
        const vn = b.vel.y;
        const jn = vn < 0 ? Math.abs(vn) : Math.max(0, -effG.y * dt);
        if (vn < -0.20) {
          b.vel.y = -vn * b.meta.restitution;
          this.impactCount++;
        } else if (vn < 0) {
          b.vel.y = 0;
        }

        const vt = Math.hypot(b.vel.x, b.vel.z);
        if (vt > 1e-5) {
          const maxStatic = b.meta.muS * Math.max(jn, 9.81 * dt);
          if (vt <= maxStatic && horizAcc < b.meta.muS * 9.81) {
            b.vel.x = 0;
            b.vel.z = 0;
          } else {
            const decel = Math.min(vt, b.meta.muK * Math.max(jn, 9.81 * dt));
            const sc = Math.max(0, (vt - decel) / vt);
            b.vel.x *= sc;
            b.vel.z *= sc;
          }
        }

        if (b.meta.kind === 'sphere') {
          const spdH = Math.hypot(b.vel.x, b.vel.z);
          if (spdH > 0.002) {
            const axis = new T.Vector3(b.vel.z, 0, -b.vel.x).normalize();
            const dTheta = (spdH * dt) / Math.max(0.025, r);
            b.rollQuat.premultiply(new T.Quaternion().setFromAxisAngle(axis, dTheta)).normalize();
          }
        }
      }

      // 壁面反弹 + 撞壁倾倒 + 切向壁面摩擦
      if (hitWallX !== 0) {
        if ((hitWallX < 0 && b.vel.x < 0) || (hitWallX > 0 && b.vel.x > 0)) {
          if (Math.abs(b.vel.x) > 0.16 && b.meta.kind === 'cylinder' && !b.tipped) {
            b.tipAxis.set(0, 0, -hitWallX);
            b.tipVel += Math.abs(b.vel.x) * 6.5;
          }
          b.vel.x = -b.vel.x * b.meta.restitution;
          b.vel.z *= (1 - b.meta.muK * 0.45);
        }
      }
      if (hitWallZ !== 0) {
        if ((hitWallZ < 0 && b.vel.z < 0) || (hitWallZ > 0 && b.vel.z > 0)) {
          if (Math.abs(b.vel.z) > 0.16 && b.meta.kind === 'cylinder' && !b.tipped) {
            b.tipAxis.set(hitWallZ, 0, 0);
            b.tipVel += Math.abs(b.vel.z) * 6.5;
          }
          b.vel.z = -b.vel.z * b.meta.restitution;
          b.vel.x *= (1 - b.meta.muK * 0.45);
        }
      }
    }

    _stepSub(dt, effG) {
      const bodies = this.bodies;
      const horizAcc = Math.hypot(effG.x, effG.z);

      // 1) 重力 + 惯性力积分 + 倾倒动力学
      for (const b of bodies) {
        b.onFloor = false;
        b.supported = false;
        b.vel.addScaledVector(effG, dt);
        b.vel.multiplyScalar(1 - Math.min(0.10, dt * 0.35));
        b.pos.addScaledVector(b.vel, dt);

        if (b.meta.kind === 'cylinder' && !b.tipped) {
          const hCm = Math.max(0.055, b.meta.halfH);
          const aTip = Math.max(1.85, b.meta.tipRatio * 9.81);
          const invInertia = 1.45 / hCm;
          if (b.tipAngle < 0.025) {
            if (horizAcc > aTip) {
              b.tipAxis.set(-effG.z, 0, effG.x).normalize();
              b.tipVel += (horizAcc - aTip) * invInertia * dt;
            } else if (b.tipVel > 0) {
              b.tipVel -= aTip * invInertia * 0.65 * dt;
              if (b.tipVel < 0) b.tipVel = 0;
            }
          } else {
            // 当前倾倒方向 fallDir = tipAxis x UP = (tipAxis.z, 0, -tipAxis.x)
            const fx = b.tipAxis.z, fz = -b.tipAxis.x;
            const projAcc = effG.x * fx + effG.z * fz;
            const cosT = Math.cos(b.tipAngle);
            const sinT = Math.sin(b.tipAngle);
            // 精确刚体绕底缘倾倒角加速度：惯性力矩 + 重力力矩（越过临界角后重力自动拉倒！）
            const netAcc = projAcc * cosT - aTip * cosT + 9.81 * sinT;
            b.tipVel += netAcc * invInertia * dt;
          }
          b.tipVel *= Math.pow(0.45, dt);
          b.tipAngle += b.tipVel * dt;
          if (b.tipAngle < 0) { b.tipAngle = 0; b.tipVel = 0; }
          if (b.tipAngle >= Math.PI * 0.5) {
            b.tipAngle = Math.PI * 0.5;
            b.tipVel = 0;
            b.tipped = true;
          }
        }
        this._updateBodyQuat(b);
      }

      // 2) 精确多段 3D 胶囊-胶囊碰撞（瓶身+瓶颈双段贴合，彻底消除瓶肩/罐间隐形空气缝！）
      const contactPairs = [];
      const axA = new T.Vector3(), axB = new T.Vector3();
      for (let i = 0; i < bodies.length; i++) {
        const A = bodies[i];
        axA.set(0, 1, 0).applyQuaternion(A.quat);
        const capsA = A.meta.capsules;
        for (let j = i + 1; j < bodies.length; j++) {
          const B = bodies[j];
          axB.set(0, 1, 0).applyQuaternion(B.quat);
          const capsB = B.meta.capsules;

          // 找出所有子胶囊对中穿透最深的一对接触
          let bestPen = 0;
          let bNx = 0, bNy = 0, bNz = 0;
          for (let ca = 0; ca < capsA.length; ca++) {
            const cA = capsA[ca];
            this._a1.copy(A.pos).addScaledVector(axA, cA.y0);
            this._b1.copy(A.pos).addScaledVector(axA, cA.y1);
            for (let cb = 0; cb < capsB.length; cb++) {
              const cB = capsB[cb];
              this._a2.copy(B.pos).addScaledVector(axB, cB.y0);
              this._b2.copy(B.pos).addScaledVector(axB, cB.y1);
              const distSq = _closestSegSeg(this._a1, this._b1, this._a2, this._b2, this._tmpP, this._tmpQ);
              const minDist = cA.r + cB.r;
              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 1e-4;
                const pen = minDist - dist;
                if (pen > bestPen) {
                  bestPen = pen;
                  if (dist < 1e-3) {
                    const ang = (i * 2.1 + j * 3.7);
                    bNx = Math.cos(ang); bNy = 0.05; bNz = Math.sin(ang);
                  } else {
                    bNx = (this._tmpQ.x - this._tmpP.x) / dist;
                    bNy = (this._tmpQ.y - this._tmpP.y) / dist;
                    bNz = (this._tmpQ.z - this._tmpP.z) / dist;
                  }
                }
              }
            }
          }

          if (bestPen > 0) {
            const nx = bNx, ny = bNy, nz = bNz;
            const pen = bestPen;
            const wA = A.onFloor ? 0.35 : 0.50;
            const wB = B.onFloor ? 0.35 : 0.50;
            const wSum = wA + wB;
            A.pos.x -= nx * pen * (wA / wSum); A.pos.y -= ny * pen * (wA / wSum); A.pos.z -= nz * pen * (wA / wSum);
            B.pos.x += nx * pen * (wB / wSum); B.pos.y += ny * pen * (wB / wSum); B.pos.z += nz * pen * (wB / wSum);

            if (ny > 0.50) contactPairs.push([A, B]);
            else if (ny < -0.50) contactPairs.push([B, A]);

            const rvx = B.vel.x - A.vel.x;
            const rvy = B.vel.y - A.vel.y;
            const rvz = B.vel.z - A.vel.z;
            const vn = rvx * nx + rvy * ny + rvz * nz;
            if (vn < 0) {
              const e = Math.min(A.meta.restitution, B.meta.restitution);
              const imp = -(1 + e) * vn * 0.5;
              A.vel.x -= nx * imp; A.vel.y -= ny * imp; A.vel.z -= nz * imp;
              B.vel.x += nx * imp; B.vel.y += ny * imp; B.vel.z += nz * imp;

              if (Math.abs(ny) < 0.45 && imp > 0.14) {
                if (A.meta.kind === 'cylinder' && !A.tipped) { A.tipAxis.set(nz, 0, -nx).normalize(); A.tipVel += imp * 7.2; }
                if (B.meta.kind === 'cylinder' && !B.tipped) { B.tipAxis.set(-nz, 0, nx).normalize(); B.tipVel += imp * 7.2; }
                this.impactCount++;
              }

              const tx = rvx - vn * nx, ty = rvy - vn * ny, tz = rvz - vn * nz;
              const tLen = Math.hypot(tx, ty, tz);
              if (tLen > 1e-4) {
                const fImp = Math.min(tLen * 0.35, imp * 0.32);
                A.vel.x += (tx / tLen) * fImp; A.vel.y += (ty / tLen) * fImp; A.vel.z += (tz / tLen) * fImp;
                B.vel.x -= (tx / tLen) * fImp; B.vel.y -= (ty / tLen) * fImp; B.vel.z -= (tz / tLen) * fImp;
              }
            }
          }
        }
      }

      // 3) 容器底板/斜壁/白提手硬投影 + 摩擦（第一轮带摩擦与速度更新）
      for (const b of bodies) {
        this._projectBodyToContainer(b, dt, effG, horizAcc, true);
      }

      // 4) 传递真实支撑链（只有贴底或压在已支撑物体上的物体才算 supported，严禁空中休眠！）
      for (let pass = 0; pass < 3; pass++) {
        for (const [lower, upper] of contactPairs) {
          if (lower.supported) upper.supported = true;
        }
      }

      // 5) 最终纯几何硬投影收口（确保 100% 在内腔里、0 穿墙、0 穿提手！）
      for (const b of bodies) {
        this._projectBodyToContainer(b, dt, effG, horizAcc, false);
      }
    }

    update(dt) {
      const clampedDt = Math.min(Math.max(dt || 0.016, 0.004), 0.033);

      if (this.demoAnim) {
        this.demoAnim.t += clampedDt;
        const t = this.demoAnim.t;
        const dur = this.demoAnim.dur;
        const target = this.demoAnim.target;
        if (this.demoAnim.kind === 'cart') {
          let xOff = 0;
          if (t < 0.42) {
            // 快速起步加速（a ≈ +7.9 m/s²）
            const u = t / 0.42;
            xOff = 0.70 * (u * u);
          } else if (t < 0.52) {
            // 猛烈急刹车（a ≈ -30 m/s²，真实驱动高瓶前倾倒伏与罐体滑撞！）
            const u = (t - 0.42) / 0.10;
            xOff = 0.70 + 0.16 * (1 - (1 - u) * (1 - u));
          } else if (t < 1.45) {
            // 刹停保持，观察瓶罐倾倒、碰撞与摩擦停稳
            xOff = 0.86;
          } else if (t < 2.25) {
            // 平缓退回原位（余弦缓动，不产生二次瞬移）
            const u = (t - 1.45) / 0.80;
            xOff = 0.86 * 0.5 * (1 + Math.cos(Math.PI * u));
          } else {
            xOff = 0;
          }
          target.position.x = xOff;
          const wheelsG = target.getObjectByName('sc_wheels');
          if (wheelsG) {
            for (const ch of wheelsG.children) {
              if (ch.isGroup) ch.rotation.z = -xOff / 0.052;
            }
          }
        } else if (this.demoAnim.kind === 'basket') {
          const env = t < 0.25 ? (t / 0.25) : (t > dur - 0.30 ? Math.max(0, (dur - t) / 0.30) : 1);
          target.position.y = env * 0.16;
          target.position.x = env * Math.sin(t * 11.5) * 0.14;
          target.position.z = env * Math.cos(t * 8.2) * 0.07;
          target.rotation.z = env * Math.sin(t * 11.5) * 0.18;
          target.rotation.x = env * Math.cos(t * 8.2) * 0.10;
        }
        if (t >= dur) {
          if (this.demoAnim.kind === 'basket') {
            target.position.set(0, 0, 0);
            target.rotation.set(0, 0, 0);
          } else {
            target.position.x = 0;
          }
          this.demoAnim = null;
        }
        this.wake();
      }

      this.mountNode.updateMatrixWorld(true);
      this.mountNode.getWorldPosition(this._curPos);
      this.mountNode.getWorldQuaternion(this._worldQuat);
      this._invQuat.copy(this._worldQuat).invert();

      if (!this._hasPrev) {
        this._prevPos.copy(this._curPos);
        this._prevVel.set(0, 0, 0);
        this._hasPrev = true;
      } else {
        this._curVel.subVectors(this._curPos, this._prevPos).divideScalar(clampedDt);
        this._accWorld.subVectors(this._curVel, this._prevVel).divideScalar(clampedDt);
        const aLen = this._accWorld.length();
        if (aLen > 45.0) this._accWorld.multiplyScalar(45.0 / aLen);
        this._smoothAcc.lerp(this._accWorld, 0.72);
        if (this._curVel.lengthSq() > 1e-5 || this._smoothAcc.lengthSq() > 0.02) {
          this.wake();
        }
        this._prevPos.copy(this._curPos);
        this._prevVel.copy(this._curVel);
      }

      if (this.sleeping) return;

      this._localEffG.copy(GRAVITY).sub(this._smoothAcc).applyQuaternion(this._invQuat);

      const subSteps = 6;
      const subDt = clampedDt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        this._stepSub(subDt, this._localEffG);
      }

      let maxSpdSq = 0;
      let allSupported = true;
      for (const b of this.bodies) {
        this._syncBodyTransform(b);
        const s2 = b.vel.lengthSq() + b.tipVel * b.tipVel * 0.01;
        if (s2 > maxSpdSq) maxSpdSq = s2;
        if (!b.supported) allSupported = false;
      }

      // 只有全部物体均已获得真实底层支撑且静止才允许休眠（彻底杜绝半空悬停！）
      if (!this.demoAnim && allSupported && maxSpdSq < 0.00002 && this._smoothAcc.lengthSq() < 0.01) {
        this.sleepTimer += clampedDt;
        if (this.sleepTimer > 0.50) this.sleeping = true;
      } else {
        this.sleepTimer = 0;
      }
    }

    startDemo(kind, target) {
      this.demoAnim = { kind, target, t: 0, dur: kind === 'cart' ? 2.35 : 1.9 };
      this.wake();
    }
  }

  HKP.ContainerPhysics = {
    SPECS: PHYS_CONTAINERS,
    attach(root, parts, cKey) {
      const spec = PHYS_CONTAINERS[cKey];
      if (!spec || !root) return null;
      const rollNode = root.getObjectByName('sc_roll') || (parts && parts.basket && parts.basket.parent) || root;
      const mountNode = (parts && parts.basket) || rollNode;
      const fillG = root.getObjectByName('__hkCustomFill');
      if (!fillG || fillG.children.length === 0) return null;

      if (fillG.parent !== mountNode) {
        mountNode.add(fillG);
      }

      const sim = new ContainerPhysicsSystem(mountNode, fillG, spec);
      sim.buildBodies();
      sim.prewarm(80);

      root.userData.__containerPhysics = sim;
        HKP.ContainerPhysics._activeSim = sim;
      root.userData.__containerRollNode = rollNode;

      if (!root.userData.__cpUpdateHooked) {
        const prevUp = root.userData.update;
        root.userData.update = (dt) => {
          if (typeof prevUp === 'function') prevUp(dt);
          if (root.userData.__containerPhysics) {
            root.userData.__containerPhysics.update(dt);
          }
        };
        root.userData.__cpUpdateHooked = true;
      }
      return sim;
    },
  };

  if (typeof HKP.buildById === 'function') {
    const _prevBuild = HKP.buildById;
    HKP.buildById = function containerPhysicsBuildById(packId, propId, parent, opts) {
      const res = _prevBuild.call(this, packId, propId, parent, opts);
      if (res && res.root && propId === 'shoppingCart') {
        const v = (opts && opts.variant) || 'cartStandard';
        if (v === 'cartStandard') return res; // cartStandard uses unified VehiclePhysics + TabletopPhysics (04 v6.1)
        const cKey = `shoppingCart:${v}`;
        if (PHYS_CONTAINERS[cKey]) {
          HKP.ContainerPhysics.attach(res.root, res.parts, cKey);

          const isCart = (v === 'cartStandard');
          const elObj = {
            title: isCart ? '🛒 购物车物理随动与碰撞' : '🧺 手提篮物理摩擦与避障',
            statusText: '已启用精确 3D 胶囊碰撞、全提手避让、支撑链防悬空与库仑静/动摩擦',
            audioHint: 'cart_rattle',
            quickButtons: isCart
              ? [
                  { label: '🛒 推动急停测试', tag: 'cp_demo' },
                  { label: '📦 投落补货', tag: 'cp_drop' },
                ]
              : [
                  { label: '🧺 提起晃动测试', tag: 'cp_demo' },
                  { label: '📦 投落补货', tag: 'cp_drop' },
                ],
            trigger(hitCtx) {
              let sim = res.root.userData.__containerPhysics;
              const curFill = res.root.getObjectByName('__hkCustomFill');
              if (!sim || (curFill && sim.fillGroup !== curFill)) {
                sim = HKP.ContainerPhysics.attach(res.root, res.parts, cKey);
              }
              if (!sim) return;
              const tag = (hitCtx && hitCtx.tag) || 'cp_demo';
              if (tag === 'cp_drop') {
                sim.dropAll();
                elObj.statusText = '货物从篮口上方自由落体投落，真实碰撞弹跳并摩擦停稳...';
              } else {
                const target = res.root.userData.__containerRollNode || res.root;
                sim.startDemo(isCart ? 'cart' : 'basket', target);
                elObj.statusText = isCart
                  ? '推车加速急停中：达朗贝尔惯性力驱动瓶罐滑移倾倒与果蔬滚动...'
                  : '手提篮提起晃动中：篮内物品真实摩擦撞壁并避让白色提手...';
              }
            },
            reset() {
              const target = res.root.userData.__containerRollNode || res.root;
              if (target) { target.position.set(0, 0, 0); target.rotation.set(0, 0, 0); }
              const sim = HKP.ContainerPhysics.attach(res.root, res.parts, cKey);
              if (sim) sim.demoAnim = null;
              elObj.statusText = '已复位并重新沉降落稳';
            },
            update() {
              const curFill = res.root.getObjectByName('__hkCustomFill');
              const sim = res.root.userData.__containerPhysics;
              if (curFill && (!sim || sim.fillGroup !== curFill)) {
                HKP.ContainerPhysics.attach(res.root, res.parts, cKey);
              }
            },
          };
          if (typeof HKP.attachElectronicFX === 'function') {
            HKP.attachElectronicFX(res.root, {
              title: elObj.title,
              statusText: elObj.statusText,
              audioHint: elObj.audioHint,
              quickButtons: elObj.quickButtons,
              onTrigger: (_api, hitCtx) => { elObj.trigger(hitCtx); _api.statusText = elObj.statusText; },
              onReset: (_api) => { elObj.reset(); _api.statusText = elObj.statusText; },
              onUpdate: (dt) => elObj.update(dt),
            });
          } else {
            res.root.userData.electronic = elObj;
          }
        }
      }
      return res;
    };
  }
})();
