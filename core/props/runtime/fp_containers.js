// ============================================================================
// Hikari-cho Containers & Daily Small Props First-Person Interactive Arenas
// Pack 02: containers_debris (5 families)
//   1. cratesAndBoxes[comboScene]     — 箱筐搬运、掀盖与瓶罐/果蔬实测场
//   2. utilityBins[comboScene]        — 垃圾桶掀盖投篮、桶锥碰倒与油桶推滚实测场
//   3. cellarStorageItems[comboScene] — 酒窖橡木桶推滚/敲击与珈琲豆袋实测场
//   4. cleaningAndPaper[comboScene]   — 清扫工具挥动与废纸投篮实测场
//   5. debrisScatter[comboScene]      — 红陶花盆摔碎、塑料伞开合、旧书与轮胎实测场
// ============================================================================
(function () {
  'use strict';

  function installContainersFPModule() {
    const T = window.THREE;
    const HKP = window.HKProps;
    const TabletopPhysics = window.HK && window.HK.TabletopPhysics;
    if (!T || !HKP || !TabletopPhysics) return;

    // Ensure runtime HKP.listPacks() exposes 'comboScene' as first variant for all 5 containers_debris families
    if (typeof HKP.listPacks === 'function') {
      const _packs = HKP.listPacks();
      for (const p of _packs) {
        if (p && p.id === 'containers_debris' && Array.isArray(p.items)) {
          for (const it of p.items) {
            if (Array.isArray(it.variants) && !it.variants.includes('comboScene')) {
              it.variants.unshift('comboScene');
            }
            if (it.id === 'debrisScatter' && Array.isArray(it.variants)) {
              if (!it.variants.includes('fireExtinguisher')) it.variants.push('fireExtinguisher');
              if (!it.variants.includes('mailLetter')) it.variants.push('mailLetter');
              it.label = '街角生活散件（旧书堆 / 塑料伞 / 花盆 / 轮胎 / 灭火器 / 信封）';
            }
          }
        }
      }
    }

    const origBuildById = HKP.buildById;
    const origCrates = HKP.buildCratesAndBoxes;
    const origBins = HKP.buildUtilityBins;
    const origCellar = HKP.buildCellarStorageItems;
    const origCleaning = HKP.buildCleaningAndPaper;
    const origDebris = HKP.buildDebrisScatter;

    // Helper: attach a child prop's colliders (and optional hinged interactable) onto the combo scene root
    function mountStaticProp(root, childRoot, x, y, z, rotY = 0, opts = {}) {
      if (!childRoot) return null;
      childRoot.position.set(x, y, z);
      childRoot.rotation.y = rotY;
      root.add(childRoot);
      childRoot.updateMatrixWorld(true);

      root.userData.colliders = root.userData.colliders || [];
      if (childRoot.userData && Array.isArray(childRoot.userData.colliders) && childRoot.userData.colliders.length > 0) {
        for (const c of childRoot.userData.colliders) {
          root.userData.colliders.push(Object.assign({}, c, { node: c.node || childRoot }));
        }
      } else {
        const box = new T.Box3().setFromObject(childRoot);
        const sz = box.getSize(new T.Vector3());
        root.userData.colliders.push({
          shape: 'obb',
          kind: opts.climbable ? 'climbable' : 'solid',
          box: [-sz.x * 0.5, sz.x * 0.5, 0, sz.y, -sz.z * 0.5, sz.z * 0.5],
          node: childRoot,
        });
      }

      if (opts.climbable) {
        const box = new T.Box3().setFromObject(childRoot);
        const sz = box.getSize(new T.Vector3());
        root.userData.colliders.push({
          shape: 'obb',
          kind: 'climbable',
          box: [-sz.x * 0.48, sz.x * 0.48, Math.max(0, sz.y - 0.08), sz.y, -sz.z * 0.48, sz.z * 0.48],
          node: childRoot,
        });
      }

      // Wire hinged lid / flap interactables directly for FP [E] toggle
      let primaryInter = null;
      if (childRoot.userData && Array.isArray(childRoot.userData.interactables) && childRoot.userData.interactables.length > 0) {
        primaryInter = childRoot.userData.interactables[0];
        if (opts.interLabel) primaryInter.label = opts.interLabel;
        if (typeof primaryInter.value !== 'number') primaryInter.value = 0;
        childRoot.traverse((o) => {
          if (o.isMesh) o.userData.fpInteractable = primaryInter;
        });
      }
      return primaryInter;
    }

    // Clean Mode A wiring: ONLY "🔄 重置摆放" button, zero clutter!
    function wireContainerComboElectronic(root, sim, title, resetExtras) {
      root.userData.__tabletopPhysics = sim;
      root.userData.update = (dt) => sim.update(dt);

      const el = {
        label: title,
        title,
        clickCount: 0,
        statusText: '按 V 进入第一人称：[E]拾取/掀盖 · [U]使用/敲击 · [G]抛掷(可投篮/摔碎花盆) · [Q]推倒/踢滚',
        quickButtons: [{ tag: 'reset', label: '🔄 重置摆放' }],
        getStatus: () => el.statusText,
        trigger: (arg) => {
          el.clickCount++;
          const tag = typeof arg === 'string' ? arg : (arg && arg.tag);
          if (tag === 'reset') {
            sim.resetAll();
            if (typeof resetExtras === 'function') resetExtras();
            el.statusText = '已重置所有容器与小件并清理碎屑！';
          } else if (arg && arg.hitObject) {
            let o = arg.hitObject;
            while (o && o !== root) {
              if (o.userData && o.userData.physBody) {
                sim.pushBody(o.userData.physBody, 0.75, 0.65, 1.35);
                el.statusText = `轻推了「${o.userData.physBody.label}」`;
                return;
              }
              o = o.parent;
            }
          }
        },
        reset: () => {
          sim.resetAll();
          if (typeof resetExtras === 'function') resetExtras();
          el.clickCount = 0;
          el.statusText = '已重置摆放。';
        },
      };
      root.userData.electronicInteract = el;
      root.userData.electronic = el;
      return el;
    }

    // =========================================================================
    // 1) cratesAndBoxes[comboScene] — 6款箱筐全真物理推动、连贯开箱动画与箱内可拾取/倾倒酒水果蔬实测场
    // =========================================================================
    if (typeof origCrates === 'function') {
      HKP.buildCratesAndBoxes = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene') return origCrates(parent, opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.20;
        const root = HKP.createPropRoot(parent, opts, 'prop_containersCombo_cratesAndBoxes');

        const sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
        const scratch = new T.Group();
        const lids = [];

        // Helper: spawn a real dynamic physics item seated directly inside a dynamic container!
        function spawnInContainer(contBody, family, variant, label, localX, localZ, cfg) {
          const r = origBuildById('atomic_food_drink', family, scratch, {
            variant,
            seed: seed + (cfg.seedOffset || 10),
            weathering: w * 0.5,
          });
          if (!r || !(r.root || r)) return null;
          const itemMesh = r.root || r;
          if (cfg.scale) itemMesh.scale.multiplyScalar(cfg.scale);
          const cy = Math.cos(contBody.yaw), sy = Math.sin(contBody.yaw);
          const wx = contBody.pos.x + (localX * cy + localZ * sy);
          const wz = contBody.pos.z + (-localX * sy + localZ * cy);
          const contFloorY = (contBody.pos.y - contBody.meta.halfH) + contBody.container.floorOffset;
          const tmpBox = new T.Box3().setFromObject(itemMesh);
          const itemHalfH = Math.max(0.02, (tmpBox.max.y - tmpBox.min.y) * 0.5);
          return sim.addBody(itemMesh, Object.assign({
            family,
            variant,
            label,
            x: wx,
            y: contFloorY + itemHalfH + 0.002,
            z: wz,
            inContainer: contBody,
          }, cfg));
        }

        // 1) woodCrate — real pushable/tippable hollow wood crate + 4 glass bottles + 2 coffee cans
        const woodRes = origCrates(scratch, { variant: 'woodCrate', seed: seed + 1, weathering: w, fillRate: 0 });
        const woodBody = sim.addBody(woodRes.root || woodRes, {
          id: 'crate_woodCrate', family: 'cratesAndBoxes', variant: 'woodCrate', label: '木质货箱',
          x: -0.92, z: -0.36, yaw: 0.12, mass: 2.6, shape: 'box', canPickup: false,
          useKind: 'knock', fragileKind: 'none', useAction: '敲木箱',
          knockMsg: '📦 敲了敲木质货箱，箱内酒瓶发出清脆碰撞声！',
          container: { halfX: 0.28, halfZ: 0.20, floorOffset: 0.030, wallH: 0.36, wallT: 0.028 },
        });
        [
          { v: 'sakeBottle', label: '清酒瓶', lx: -0.14, lz: -0.07, glassColor: 0x2a6b3d, fxColor: 0xe6f2d8, splatColor: 0xeee6c6, fragile: 'glass_bottle' },
          { v: 'ramuneBottle', label: '弹珠汽水', lx: 0.00, lz: -0.07, glassColor: 0x8fdcf5, fxColor: 0x9ce2ff, splatColor: 0x9ce2ff, fragile: 'glass_bottle' },
          { v: 'coffeeCan', label: '罐装咖啡', lx: 0.14, lz: -0.07, fxColor: 0x5c3a21, splatColor: 0x5c3a21, fragile: 'none' },
          { v: 'ramuneBottle', label: '弹珠汽水', lx: -0.14, lz: 0.07, glassColor: 0x8fdcf5, fxColor: 0x9ce2ff, splatColor: 0x9ce2ff, fragile: 'glass_bottle' },
          { v: 'sakeBottle', label: '清酒瓶', lx: 0.00, lz: 0.07, glassColor: 0x6b3a1c, fxColor: 0xe8d5a8, splatColor: 0xe6cf96, fragile: 'glass_bottle' },
          { v: 'coffeeCan', label: '罐装咖啡', lx: 0.14, lz: 0.07, fxColor: 0x5c3a21, splatColor: 0x5c3a21, fragile: 'none' },
        ].forEach((it, idx) => {
          spawnInContainer(woodBody, 'bottlesAndCans', it.v, it.label, it.lx, it.lz, {
            id: `wood_item_${idx}`, seedOffset: 20 + idx, mass: it.fragile === 'none' ? 0.38 : 0.60,
            shape: 'cylinder', useKind: 'drink', fragileKind: it.fragile,
            glassColor: it.glassColor, fxColor: it.fxColor, splatColor: it.splatColor,
            useAction: '喝光饮品', maxUses: 1,
          });
        });

        // 2) cardboardBox — real pushable box with SMOOTH 2-stage 4-flap opening + 2 items hidden inside!
        const boxRes = origCrates(scratch, { variant: 'cardboardBox', seed: seed + 2, weathering: w, openAmount: 0 });
        const boxRoot = boxRes.root || boxRes;
        const boxInter = (boxRoot.userData && boxRoot.userData.interactables && boxRoot.userData.interactables[0]) || null;
        if (boxInter) {
          boxInter.label = '瓦楞纸箱四片顶盖';
          boxInter.animDuration = 0.56;
          boxInter.twoStageLinear = true;
          boxInter.initVal = 0;
          lids.push(boxInter);
          const lidNode = (boxRes.parts && boxRes.parts.lid) || boxRoot;
          lidNode.traverse((o) => { if (o.isMesh) o.userData.fpInteractable = boxInter; });
        }
        const boxBody = sim.addBody(boxRoot, {
          id: 'crate_cardboardBox', family: 'cratesAndBoxes', variant: 'cardboardBox', label: '瓦楞货运纸箱',
          x: -0.18, z: -0.44, yaw: -0.06, mass: 1.45, shape: 'box', canPickup: false,
          useKind: 'knock', fragileKind: 'none', useAction: '敲纸箱',
          knockMsg: '📦 咚咚！纸箱里传来玻璃瓶与易拉罐的闷响，按 E 平滑拆箱！',
          container: { halfX: 0.24, halfZ: 0.19, floorOffset: 0.016, wallH: 0.34, wallT: 0.016, lidInter: boxInter },
        });
        spawnInContainer(boxBody, 'bottlesAndCans', 'ramuneBottle', '箱内弹珠汽水', -0.07, 0.00, {
          id: 'box_item_0', seedOffset: 40, mass: 0.55, shape: 'cylinder', useKind: 'drink',
          fragileKind: 'glass_bottle', glassColor: 0x8fdcf5, fxColor: 0x9ce2ff, splatColor: 0x9ce2ff, useAction: '喝光汽水', maxUses: 1,
        });
        spawnInContainer(boxBody, 'bottlesAndCans', 'coffeeCan', '箱内罐装咖啡', 0.08, 0.02, {
          id: 'box_item_1', seedOffset: 41, mass: 0.36, shape: 'cylinder', useKind: 'drink',
          fragileKind: 'none', fxColor: 0x5c3a21, splatColor: 0x5c3a21, useAction: '喝光咖啡', maxUses: 1,
        });

        // 3) beerCrate — real pushable/tippable red 6-slot crate + 6 real glass bottles inside!
        const beerRes = origCrates(scratch, { variant: 'beerCrate', seed: seed + 3, weathering: w, fillRate: 0 });
        const beerBody = sim.addBody(beerRes.root || beerRes, {
          id: 'crate_beerCrate', family: 'cratesAndBoxes', variant: 'beerCrate', label: '红色啤酒周转筐',
          x: 0.56, z: -0.36, yaw: 0.10, mass: 2.35, shape: 'box', canPickup: false,
          useKind: 'knock', fragileKind: 'none', useAction: '晃啤酒筐',
          knockMsg: '🍺 晃了晃啤酒筐，6 瓶玻璃酒瓶叮当作响！推倒会整筐倾倒！',
          container: { halfX: 0.22, halfZ: 0.16, floorOffset: 0.025, wallH: 0.30, wallT: 0.022 },
        });
        // 6 exact cell compartments separated by red dividers at x = ±0.072 and z = 0
        const beerSlots = [
          [-0.138, -0.074, -0.200, -0.077, -0.140, -0.005, 'sakeBottle', '昭和啤酒瓶', 0x5c3418],
          [ 0.000, -0.074, -0.067,  0.067, -0.140, -0.005, 'sakeBottle', '青玻清酒瓶', 0x2a6b3d],
          [ 0.138, -0.074,  0.077,  0.200, -0.140, -0.005, 'ramuneBottle', '弹珠汽水', 0x8fdcf5],
          [-0.138,  0.074, -0.200, -0.077,  0.005,  0.140, 'ramuneBottle', '弹珠汽水', 0x8fdcf5],
          [ 0.000,  0.074, -0.067,  0.067,  0.005,  0.140, 'sakeBottle', '昭和啤酒瓶', 0x5c3418],
          [ 0.138,  0.074,  0.077,  0.200,  0.005,  0.140, 'sakeBottle', '青玻清酒瓶', 0x2a6b3d],
        ];
        beerSlots.forEach(([lx, lz, minX, maxX, minZ, maxZ, v, lbl, gCol], idx) => {
          spawnInContainer(beerBody, 'bottlesAndCans', v, lbl, lx, lz, {
            id: `beer_bottle_${idx}`, seedOffset: 50 + idx, mass: 0.58, shape: 'cylinder',
            scale: 0.80,
            cellBounds: { minX, maxX, minZ, maxZ },
            useKind: 'drink', fragileKind: 'glass_bottle', glassColor: gCol,
            fxColor: 0xeee6c6, splatColor: 0xeee6c6, useAction: '喝光饮品', maxUses: 1,
          });
        });

        // 4) produceCrate — real pushable/tippable green produce crate + 4 real pickable/edible produce items!
        const prodRes = origCrates(scratch, { variant: 'produceCrate', seed: seed + 4, weathering: w, fillRate: 0 });
        const prodBody = sim.addBody(prodRes.root || prodRes, {
          id: 'crate_produceCrate', family: 'cratesAndBoxes', variant: 'produceCrate', label: '绿色蔬果周转筐',
          x: 1.08, z: 0.22, yaw: -0.25, mass: 1.95, shape: 'box', canPickup: false,
          useKind: 'knock', fragileKind: 'none', useAction: '拍蔬果筐',
          knockMsg: '🥬 拍了拍蔬果筐，新鲜卷心菜与水果随筐晃动！',
          container: { halfX: 0.26, halfZ: 0.18, floorOffset: 0.024, wallH: 0.24, wallT: 0.022 },
        });
        [
          { v: 'cabbage', label: '新鲜卷心菜', lx: -0.11, lz: -0.04, mass: 0.42, fx: 0x88cc66, sp: 0x74b852, fragile: 'none', scale: 0.88 },
          { v: 'cabbage', label: '新鲜卷心菜', lx:  0.11, lz: -0.04, mass: 0.42, fx: 0x88cc66, sp: 0x74b852, fragile: 'none', scale: 0.88 },
          { v: 'apple',   label: '富士苹果',   lx: -0.09, lz:  0.09, mass: 0.22, fx: 0xf76b6b, sp: 0xffe4a8, fragile: 'fruit' },
          { v: 'mikan',   label: '温州蜜柑',   lx:  0.09, lz:  0.09, mass: 0.18, fx: 0xffa438, sp: 0xff9424, fragile: 'fruit' },
        ].forEach((p, idx) => {
          spawnInContainer(prodBody, 'produceItems', p.v, p.label, p.lx, p.lz, {
            id: `prod_item_${idx}`, seedOffset: 70 + idx, mass: p.mass, shape: 'sphere',
            useKind: 'eat', fragileKind: p.fragile, fxColor: p.fx, splatColor: p.sp, useAction: '品尝果蔬', maxUses: 1,
          });
        });

        // 5) milkBox — real pushable wooden milk box with SMOOTH hinged lid + 2 real pickable milk bottles!
        const milkRes = origCrates(scratch, { variant: 'milkBox', seed: seed + 5, weathering: w, openAmount: 0 });
        const milkRoot = milkRes.root || milkRes;
        // Strip baked static milk bottles so real physics milk bottles live inside!
        if (milkRes.parts && milkRes.parts.contents) {
          while (milkRes.parts.contents.children.length > 0) {
            milkRes.parts.contents.remove(milkRes.parts.contents.children[0]);
          }
        }
        const milkInter = (milkRoot.userData && milkRoot.userData.interactables && milkRoot.userData.interactables[0]) || null;
        if (milkInter) {
          milkInter.label = '光坂送奶箱顶盖';
          milkInter.animDuration = 0.36;
          milkInter.initVal = 0;
          lids.push(milkInter);
          const lidNode = (milkRes.parts && milkRes.parts.lid) || milkRoot;
          lidNode.traverse((o) => { if (o.isMesh) o.userData.fpInteractable = milkInter; });
        }
        const milkBody = sim.addBody(milkRoot, {
          id: 'crate_milkBox', family: 'cratesAndBoxes', variant: 'milkBox', label: '光坂木质送奶箱',
          x: -0.92, z: 0.34, yaw: 0.30, mass: 1.75, shape: 'box', canPickup: false,
          useKind: 'knock', fragileKind: 'none', useAction: '敲送奶箱',
          knockMsg: '🥛 敲了敲送奶箱，里面两瓶玻璃鲜奶叮当响，按 E 掀盖取出！',
          container: { halfX: 0.13, halfZ: 0.10, floorOffset: 0.102, wallH: 0.30, wallT: 0.018, lidInter: milkInter },
        });
        [-0.048, 0.048].forEach((lx, idx) => {
          spawnInContainer(milkBody, 'bottlesAndCans', 'milkBottle', '光坂牛乳瓶', lx, 0.008, {
            id: `milk_box_bottle_${idx}`, seedOffset: 85 + idx, mass: 0.42, shape: 'cylinder',
            useKind: 'drink', fragileKind: 'glass_bottle', glassColor: 0xecf3f7,
            fxColor: 0xfffdf5, splatColor: 0xfffdf5, useAction: '喝光鲜奶', maxUses: 1,
          });
        });

        // 6) jerryCan — real pickable/pushable/tippable box-shape 18L kerosene can (zero floating!)
        const jcRes = origCrates(scratch, { variant: 'jerryCan', seed: seed + 6, weathering: w });
        sim.addBody(jcRes.root || jcRes, {
          id: 'crate_jerryCan', family: 'cratesAndBoxes', variant: 'jerryCan', label: '18L红塑料煤油桶',
          x: -0.26, z: 0.38, yaw: 0.35, mass: 2.4, shape: 'box', canPickup: true,
          useKind: 'knock', fragileKind: 'none',
          useAction: '摇晃听液位', knockMsg: '⛽ 晃了晃 18L 红煤油桶：听见半桶煤油晃荡声！',
        });

        wireContainerComboElectronic(root, sim, '📦 箱筐与储液箱全真物理实测场（6款·18件可拾取货物）', () => {
          lids.forEach((it) => {
            it._targetVal = it.initVal || 0;
            if (typeof it.setValue === 'function') it.setValue(it.initVal || 0);
            it.value = it.initVal || 0;
          });
        });
        // Single-source-of-truth live colliders bound directly from each asset's canonical userData.colliders
        const liveCols = [];
        for (let i = 0; i < sim.bodies.length; i++) {
          sim.bindBodyColliders(sim.bodies[i], liveCols);
        }
        root.userData.colliders = liveCols;
        return HKP.finalizeProp(root, { body: sim.itemsGroup }, 'containers_debris/cratesAndBoxes', seed, w);
      };
    }

    // =========================================================================
    // 2) utilityBins[comboScene] — 真实质量分级、独立盖子刚体、锚定分类箱与精准分型碰撞实测场
    // =========================================================================
    if (typeof origBins === 'function') {
      HKP.buildUtilityBins = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene') return origBins(parent, opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.20;
        const root = HKP.createPropRoot(parent, opts, 'prop_containersCombo_utilityBins');

        const sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
        const scratch = new T.Group();

        function spawnInBin(contBody, family, variant, label, lx, lz, extraCfg = {}) {
          const res = origBuildById(
            family === 'bottlesAndCans' ? 'atomic_food_drink' : 'containers_debris',
            family,
            scratch,
            { variant, seed: seed + (extraCfg.seedOffset || 50), weathering: w }
          );
          if (!res) return null;
          const c = Math.cos(contBody.yaw), s = Math.sin(contBody.yaw);
          const wx = contBody.pos.x + (lx * c + lz * s);
          const wz = contBody.pos.z + (-lx * s + lz * c);
          const floorY = (contBody.pos.y - contBody.meta.halfH) + contBody.container.floorOffset;
          return sim.addBody(res.root || res, Object.assign({
            family, variant, label, x: wx, z: wz, y: floorY, inContainer: contBody,
          }, extraCfg));
        }

        // Helper: detach lidG from bin root into its OWN independent ground-colliding flat rigid body!
        function mountBinWithIndependentLid(variant, idPrefix, binLabel, lidLabel, x, z, yaw, binMass, lidMass, lidClosedY, binRadius, wallH, knockMsg) {
          const res = origBins(scratch, { variant, seed: seed + (idPrefix === 'tb' ? 1 : 2), weathering: w });
          const binRoot = res.root || res;
          const lidG = (res.parts && res.parts.lid) || binRoot.getObjectByName('ub_lid');
          if (lidG && lidG.parent) lidG.parent.remove(lidG);

          const binBody = sim.addBody(binRoot, {
            id: `bin_${variant}`, family: 'utilityBins', variant, label: binLabel,
            x, z, yaw, mass: binMass, shape: 'cylinder', canPickup: false, rollable: true,
            massPresets: variant === 'polyBin'
              ? [{ label: '空桶', mass: 2.2 }, { label: '满桶', mass: 9.5 }]
              : [{ label: '空桶', mass: 4.5 }, { label: '满桶', mass: 14.0 }],
            muSlide: variant === 'polyBin' ? 0.48 : 0.55,
            muRoll: variant === 'polyBin' ? 0.16 : 0.18,
            colliderLabel: '圆柱', physicsNote: variant === 'polyBin' ? '塑料低阻 · E手拿盖 · Q推滚' : '铁皮沉重 · E手拿盖 · Q推滚',
            useKind: 'knock', fragileKind: 'none', useAction: `敲${binLabel.slice(-3)}`,
            knockMsg,
            container: { halfX: binRadius, halfZ: binRadius, innerBottomR: variant === 'polyBin' ? 0.152 : 0.142, floorOffset: 0.032, wallH, wallT: 0.020 },
          });

          let lidBody = null;
          if (lidG) {
            const lidWrap = new T.Group();
            lidG.position.set(0, 0, 0);
            lidG.rotation.set(0, 0, 0);
            lidWrap.add(lidG);
            const lidBox = new T.Box3().setFromObject(lidWrap);
            const lidHalfH = Math.max(0.025, (lidBox.max.y - lidBox.min.y) * 0.5);
            const seatCenterY = (binBody.pos.y - binBody.meta.halfH) + lidClosedY + lidHalfH;
            lidBody = sim.addBody(lidWrap, {
              id: `bin_${variant}_lid`, family: 'utilityBins', variant: `${variant}_lid`, label: lidLabel,
              x, z, y: seatCenterY - lidHalfH, yaw, mass: lidMass, shape: 'cylinder',
              canPickup: true, rollable: false, flatBody: true,
              muSlide: 0.55, muRoll: null, colliderLabel: '独立圆盘', physicsNote: 'E直接拿手里 · 对桶E盖回',
              seatedOnBin: binBody, isLidFor: binBody,
              lidSeatOffsetY: seatCenterY - binBody.pos.y,
              useKind: 'knock', fragileKind: 'none', useAction: '拍拍桶盖',
              knockMsg: `🔔 拍了拍「${lidLabel}」，独立实体盖子落地后可自由踢推或拾取！`,
            });
            binBody.lidBody = lidBody;
          }
          return { binBody, lidBody };
        }

        // 1) Iron trashBin (6.5 kg hefty galvanized bin) + INDEPENDENT lid rigid body (0.65 kg)
        const { binBody: tbBody } = mountBinWithIndependentLid(
          'trashBin', 'tb', '镀锌铁皮垃圾桶', '镀锌铁皮桶盖',
          -1.12, -0.46, 0.10, 4.5, 0.65, 0.605, 0.21, 0.62,
          '🗑️ 哐当！沉重的镀锌铁皮垃圾桶（6.5kg），按 E 平稳掀开独立桶盖！'
        );
        spawnInBin(tbBody, 'cleaningAndPaper', 'paperWad', '桶内揉皱废纸团', -0.04, 0.02, {
          id: 'tb_item_0', seedOffset: 71, mass: 0.06, shape: 'sphere', useKind: 'none', fragileKind: 'none', useAction: '',
        });
        spawnInBin(tbBody, 'bottlesAndCans', 'sodaCan', '桶内空汽水罐', 0.06, -0.03, {
          id: 'tb_item_1', seedOffset: 72, mass: 0.24, shape: 'cylinder', useKind: 'drink', fragileKind: 'none', useAction: '喝光汽水', maxUses: 1,
        });

        // 2) PolyBin (3.8 kg large plastic bin) + INDEPENDENT lid rigid body (0.40 kg)
        const { binBody: pbBody } = mountBinWithIndependentLid(
          'polyBin', 'pb', '蓝色塑料分类桶', '蓝色塑料桶盖',
          -0.06, -0.52, 0.0, 2.2, 0.40, 0.648, 0.22, 0.66,
          '♻️ 砰砰！大号塑料分类桶（3.8kg），按 E 平稳掀开独立桶盖即可投篮！'
        );
        spawnInBin(pbBody, 'cleaningAndPaper', 'paperWad', '分类桶废纸团', 0.03, 0.03, {
          id: 'pb_item_0', seedOffset: 73, mass: 0.06, shape: 'sphere', useKind: 'none', fragileKind: 'none', useAction: '',
        });

        // 3) StreetBin — ANCHORED IMMOVABLE municipal iron sorting bin (NEVER tips!) with exact original hollow-box + dual-slot colliders!
        const sbRes = origBins(scratch, { variant: 'streetBin', seed: seed + 3, weathering: w });
        const sbRoot = sbRes.root || sbRes;
        const sbOrigCols = Array.isArray(sbRoot.userData && sbRoot.userData.colliders) ? sbRoot.userData.colliders : [];
        const sbBody = sim.addBody(sbRoot, {
          id: 'bin_streetBin', family: 'utilityBins', variant: 'streetBin', label: '街道分类垃圾箱',
          x: 1.08, z: -0.42, yaw: -0.18, mass: 18.0, shape: 'box', canPickup: false, rollable: false,
          immovable: false,
          massPresets: [{ label: '空箱', mass: 18.0 }, { label: '满箱', mass: 42.0 }],
          muSlide: 0.65, muRoll: null, colliderLabel: '中空OBB×10', physicsNote: '重型方箱可撞推 · 双口投篮',
          useKind: 'knock', fragileKind: 'none', useAction: '敲分类箱',
          knockMsg: '♻️ 咚咚！厚重铆接铁皮分类箱可撞推，也可向正面圆/方双口投入易拉罐与废纸团！',
          container: { halfX: 0.27, halfZ: 0.17, floorOffset: 0.035, wallH: 0.90, wallT: 0.024, frontSlot: true },
        });
        spawnInBin(sbBody, 'bottlesAndCans', 'coffeeCan', '箱内回收咖啡罐', -0.11, 0.0, {
          id: 'sb_item_0', seedOffset: 74, mass: 0.26, shape: 'cylinder', useKind: 'drink', fragileKind: 'none', useAction: '喝光咖啡', maxUses: 1,
        });

        // 4) TrafficCones x2 — square-base non-rolling cone (1.4 kg, maxTipTilt=1.36 rad so square base & tip rest naturally on floor!)
        [[-1.12, 0.42], [1.22, 0.38]].forEach(([cx, cz], idx) => {
          const tc = origBins(scratch, { variant: 'trafficCone', seed: seed + 10 + idx, weathering: w });
          sim.addBody(tc.root || tc, {
            id: `bin_cone_${idx}`, family: 'utilityBins', variant: 'trafficCone', label: '安全路锥',
            x: cx, z: cz, mass: 1.4, shape: 'box', rBottom: 0.175, rTop: 0.032, baseThick: 0.044, canPickup: true, rollable: false,
            muSlide: 0.80, muRoll: null, colliderLabel: '方底OBB+圆台', physicsNote: '橡胶高阻 · 方底贴地禁滚',
            useKind: 'knock', fragileKind: 'none',
            useAction: '敲敲路锥', knockMsg: '🚧 拍了拍加重橡胶底安全路锥，方形底座稳固防乱滚！',
          });
        });

        // 5) HollowBucket — 1.6 kg galvanized water bucket (tapered frustum collider)
        const bkt = origBins(scratch, { variant: 'hollowBucket', seed: seed + 15, weathering: w });
        sim.addBody(bkt.root || bkt, {
          id: 'bin_bucket', family: 'utilityBins', variant: 'hollowBucket', label: '打水铁桶',
          x: -0.38, z: 0.40, mass: 1.2, shape: 'cylinder', rBottom: 0.125, rTop: 0.168, canPickup: true, rollable: true,
          massPresets: [{ label: '空桶', mass: 1.2 }, { label: '满水', mass: 11.0 }],
          muSlide: 0.45, muRoll: 0.16, colliderLabel: '圆台', physicsNote: 'E拾取 · U泼水 · 圆台贴地滚',
          useKind: 'splash', fragileKind: 'none',
          useAction: '晃桶泼水',
        });

        // 6) OilDrum — 26.0 kg HEAVY steel 200L oil drum (weighty inertia, true cylindrical rolling ONLY after firm push!)
        const drum = origBins(scratch, { variant: 'oilDrum', seed: seed + 18, weathering: w });
        sim.addBody(drum.root || drum, {
          id: 'bin_oilDrum', family: 'utilityBins', variant: 'oilDrum', label: '重型铁油桶',
          x: 0.62, z: 0.56, mass: 16.0, shape: 'cylinder', canPickup: false, rollable: true,
          massPresets: [{ label: '空桶', mass: 16.0 }, { label: '半油', mass: 100.0 }, { label: '满油', mass: 200.0 }],
          muSlide: 0.58, muRoll: 0.16, colliderLabel: '圆柱', physicsNote: '可切空/半/满油 · Q推倒慢滚',
          useKind: 'knock', fragileKind: 'none', useAction: '敲听余油',
          knockMsg: '🛢️ 咚咚！200L 重型铁油桶（26kg）沉重无比，需用力按 Q 才能推倒并缓慢滚转！',
        });

        // Loose throwable trash items: 3 paperWads (0.06kg sphere) + 2 flat newspapers (0.18kg flat box OBB!) + 1 sodaCan (0.26kg)
        [[-0.14, 0.14], [0.02, 0.24], [0.16, 0.16]].forEach(([px, pz], idx) => {
          const pw = origBuildById('containers_debris', 'cleaningAndPaper', scratch, { variant: 'paperWad', seed: seed + 40 + idx, weathering: w });
          if (pw && (pw.root || pw)) {
            sim.addBody(pw.root || pw, {
              id: `bin_paperWad_${idx}`, family: 'cleaningAndPaper', variant: 'paperWad', label: '揉皱废纸团',
              x: px, z: pz, mass: 0.06, shape: 'sphere', useKind: 'none', fragileKind: 'none', useAction: '',
            });
          }
        });
        [[-0.56, 0.12], [-0.04, 0.50]].forEach(([nx, nz], idx) => {
          const np = origBuildById('containers_debris', 'cleaningAndPaper', scratch, { variant: 'newspaper', seed: seed + 50 + idx, weathering: w });
          if (np && (np.root || np)) {
            sim.addBody(np.root || np, {
              id: `bin_newspaper_${idx}`, family: 'cleaningAndPaper', variant: 'newspaper', label: '昭和旧报纸',
              x: nx, z: nz, mass: 0.18, shape: 'box', flatBody: true, rollable: false,
              muSlide: 0.55, muRoll: null, colliderLabel: '扁平OBB', physicsNote: '轻质纸滑 · 贴地不立边',
              useKind: 'none', fragileKind: 'none', useAction: '',
            });
          }
        });
        const looseCan = origBuildById('atomic_food_drink', 'bottlesAndCans', scratch, { variant: 'sodaCan', seed: seed + 61, weathering: w });
        if (looseCan && (looseCan.root || looseCan)) {
          sim.addBody(looseCan.root || looseCan, {
            id: 'bin_looseSodaCan', family: 'bottlesAndCans', variant: 'sodaCan', label: '空汽水易拉罐',
            x: 0.26, z: 0.34, mass: 0.26, shape: 'cylinder', useKind: 'drink', fragileKind: 'none', useAction: '喝光汽水', maxUses: 1,
          });
        }

        wireContainerComboElectronic(root, sim, '🗑️ 桶锥 / 分类垃圾箱 / 油桶全真物理实测场（真实质量·独立桶盖·精准碰撞）');

        // Bind EXACT per-asset compound / tapered / OBB / disc colliders directly to each body.pivot!
        const liveCols = [];
        for (let i = 0; i < sim.bodies.length; i++) {
          const b = sim.bodies[i];
          if (b.variant === 'streetBin' && sbOrigCols.length > 0) {
            const offY = -b.meta.halfH;
            const sbBound = [];
            for (const oc of sbOrigCols) {
              const cloned = Object.assign({}, oc, { id: `dyn_sb_${oc.id}`, node: b.pivot, isDynamicBody: true, _body: b });
              if (Array.isArray(oc.box)) {
                cloned.box = [oc.box[0], oc.box[1], oc.box[2] + offY, oc.box[3] + offY, oc.box[4], oc.box[5]];
              }
              sbBound.push(cloned);
              liveCols.push(cloned);
            }
            b._colliderRefs = sbBound;
            b._colliderRef = sbBound[0] || null;
            b.exactColliders = sbBound;
            continue;
          }
          sim.bindBodyColliders(b, liveCols);
        }
        // Pre-settle all bodies (esp. T3 tilted bin contents) above y=0 before studio Box3 grounding
        sim.update(1 / 60);
        sim.update(1 / 60);
        root.userData.colliders = liveCols;
        return HKP.finalizeProp(root, { body: sim.itemsGroup }, 'containers_debris/utilityBins', seed, w);
      };
    }

    // =========================================================================
    // 3) cellarStorageItems[comboScene] — 酒窖橡木桶与珈琲豆袋全真物理实测场 (v3.9)
    //    严格遵循 03(v2.3) & 04(v3.5)：
    //    - 立式橡木酒桶（空 18kg / 半酒 55kg / 满酒 95kg，可推倒侧滚，铜龙头出酒联动质量）
    //    - 卧式带木托架酒桶（方箱刚体禁滚，空桶+架 22kg / 满酒+架 105kg，铜龙头出酒）
    //    - 粗麻珈琲豆袋（敞口立袋 + 平放软袋，4.5 / 12 / 28 kg，高阻禁滚 + E拍打软弹扬尘）
    //    - 全部刚体挂载真实动态碰撞体（支持 B 键线框实时核对）
    // =========================================================================
    if (typeof origCellar === 'function') {
      HKP.buildCellarStorageItems = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene') return origCellar(parent, opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.25;
        const root = HKP.createPropRoot(parent, opts, 'prop_containersCombo_cellarStorageItems');

        const sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
        const scratch = new T.Group();
        const childElecs = [];

        function wireWineTapHandler(propRoot, emptyThresh) {
          const elec = propRoot && propRoot.userData && propRoot.userData.electronic;
          if (elec) childElecs.push(elec);
          let lastFilled = true;
          return (body) => {
            const hasWine = body.mass > emptyThresh;
            if (elec && typeof elec.trigger === 'function') {
              if (hasWine !== lastFilled) {
                elec.trigger({ tag: 'toggleFill' });
                lastFilled = hasWine;
              }
              elec.trigger({ tag: 'tap' });
            }
            return hasWine
              ? `🍷 拧开「${body.label}」黄铜龙头，陈酿红酒顺流涌出！`
              : `🫗 「${body.label}」当前为空桶（${body.mass.toFixed(0)}kg），拧开龙头无酒流出`;
          };
        }

        // 1) 立式无龙头橡木酒桶（默认空桶 18kg -> 玩家可亲手推倒并侧滚，也可在右侧切至 95kg 满酒！）
        const pbRes = origCellar(scratch, { variant: 'standingBarrel', hasSpigot: false, filled: false, seed: seed + 1, weathering: w });
        const pbRoot = pbRes.root || pbRes;
        if (pbRoot.userData && pbRoot.userData.electronic) childElecs.push(pbRoot.userData.electronic);
        const plainBarrelBody = sim.addBody(pbRoot, {
          id: 'cellar_plainBarrel', family: 'cellarStorageItems', variant: 'plainBarrel', label: '立式橡木酒桶（空）',
          x: -0.82, z: -0.34, yaw: 0.25, mass: 18.0, shape: 'cylinder', canPickup: false, rollable: true,
          massPresets: [{ label: '空桶', mass: 18.0 }, { label: '半酒', mass: 55.0 }, { label: '满酒', mass: 95.0 }],
          muSlide: 0.56, muRoll: 0.18, colliderLabel: '圆桶', physicsNote: '空桶可推倒侧滚 · 满酒沉重挡路',
          useKind: 'knock', fragileKind: 'none',
        });

        // 2) 立式带铜龙头橡木酒桶（默认满酒 95kg -> 牢牢挡住玩家，按 E 拧开龙头出红酒！）
        const sbRes = origCellar(scratch, { variant: 'standingBarrel', hasSpigot: true, filled: true, seed: seed + 2, weathering: w });
        const sbRoot = sbRes.root || sbRes;
        const spigotBarrelBody = sim.addBody(sbRoot, {
          id: 'cellar_spigotBarrel', family: 'cellarStorageItems', variant: 'spigotBarrel', label: '立式铜龙头酒桶',
          x: -0.14, z: -0.44, yaw: 0.08, mass: 95.0, shape: 'cylinder', canPickup: false, rollable: true,
          massPresets: [{ label: '空桶', mass: 18.0 }, { label: '半酒', mass: 55.0 }, { label: '满酒', mass: 95.0 }],
          muSlide: 0.56, muRoll: 0.18, colliderLabel: '圆桶+龙头', physicsNote: 'E拧龙头出酒 · 切空桶可推倒滚动',
          interactELabel: '拧开铜龙头放酒',
          onInteractE: wireWineTapHandler(sbRoot, 22.0),
          useKind: 'knock', fragileKind: 'none',
        });

        // 3) 卧式带双木托架橡木酒桶（严格方箱刚体禁止滚转！默认空桶+架 22kg，可切 105kg 满酒+架）
        const hbRes = origCellar(scratch, { variant: 'horizontalBarrel', filled: true, seed: seed + 3, weathering: w });
        const hbRoot = hbRes.root || hbRes;
        const horizBarrelBody = sim.addBody(hbRoot, {
          id: 'cellar_hbarrel', family: 'cellarStorageItems', variant: 'horizontalBarrel', label: '卧式带架橡木酒桶',
          x: 0.66, z: -0.32, yaw: -0.45, mass: 22.0, shape: 'box', canPickup: false, rollable: false,
          massPresets: [{ label: '空桶+架', mass: 22.0 }, { label: '满酒+架', mass: 105.0 }],
          muSlide: 0.62, muRoll: null, colliderLabel: '卧桶+木架OBB', physicsNote: '木托架防滚 · E拧龙头（满酒出流）',
          interactELabel: '拧开铜龙头放酒',
          onInteractE: wireWineTapHandler(hbRoot, 25.0),
          useKind: 'knock', fragileKind: 'none',
        });

        // 4) 敞口立式粗麻珈琲豆袋（高阻禁滚 · 默认半袋 12kg · E 拍打软弹扬尘）
        const skOpenRes = origCellar(scratch, { variant: 'burlapSack', pose: 'standingOpen', seed: seed + 10, weathering: w });
        const skOpenRoot = skOpenRes.root || skOpenRes;
        const skOpenElec = skOpenRoot.userData && skOpenRoot.userData.electronic;
        if (skOpenElec) childElecs.push(skOpenElec);
        sim.addBody(skOpenRoot, {
          id: 'cellar_sack_open', family: 'cellarStorageItems', variant: 'standingOpen', label: '敞口粗麻珈琲豆袋',
          x: -0.48, z: 0.42, yaw: 0.18, mass: 35.0, shape: 'cylinder', canPickup: false, rollable: false,
          massPresets: [{ label: '轻袋', mass: 12.0 }, { label: '半袋', mass: 35.0 }, { label: '满袋', mass: 60.0 }],
          muSlide: 0.72, muRoll: null, colliderLabel: '立式重袋圆柱', physicsNote: '粗麻重袋高阻 · 可跳上 · E拍打',
          interactELabel: '拍打豆袋',
          onInteractE: (b, tSim) => {
            if (skOpenElec && skOpenElec.trigger) skOpenElec.trigger({ tag: 'dust' });
            tSim.fx.spawn('dust', b.pos, 0x7c5434, 8);
            return '☕ 拍了拍敞口珈琲豆袋，袋身软弹回弹并扬起烘焙咖啡豆香！';
          },
          useKind: 'knock', fragileKind: 'none',
        });

        // 5) 2 只平放粗麻珈琲豆袋（半袋 30kg vs 标准出口满袋 60kg，极难推动且可直接踩上去/跳上去！）
        [
          { id: 'cellar_sack_flat_0', label: '平放珈琲豆袋（半袋）', x: 0.16, z: 0.48, yaw: -0.15, mass: 30.0, s: 11 },
          { id: 'cellar_sack_flat_1', label: '平放珈琲豆袋（满袋）', x: 0.76, z: 0.44, yaw: 0.38, mass: 60.0, s: 12 },
        ].forEach((cfg) => {
          const skRes = origCellar(scratch, { variant: 'burlapSack', pose: 'lyingFlat', seed: seed + cfg.s, weathering: w });
          const skRoot = skRes.root || skRes;
          const skElec = skRoot.userData && skRoot.userData.electronic;
          if (skElec) childElecs.push(skElec);
          sim.addBody(skRoot, {
            id: cfg.id, family: 'cellarStorageItems', variant: 'lyingFlat', label: cfg.label,
            x: cfg.x, z: cfg.z, yaw: cfg.yaw, mass: cfg.mass, shape: 'box', flatBody: true, canPickup: false, rollable: false,
            massPresets: [{ label: '轻袋', mass: 12.0 }, { label: '半袋', mass: 30.0 }, { label: '满袋', mass: 60.0 }],
            muSlide: 0.72, muRoll: null, colliderLabel: '可踩重袋OBB', physicsNote: '重袋极难推 · 可直接踩上/跳上 · E拍打',
            interactELabel: '拍打豆袋',
            onInteractE: (b, tSim) => {
              if (skElec && skElec.trigger) skElec.trigger({ tag: 'dust' });
              tSim.fx.spawn('dust', b.pos, 0x7c5434, 8);
              return `☕ 拍了拍「${b.label}」（${b.mass.toFixed(1)}kg），扬起浓郁深烘咖啡香气！`;
            },
            useKind: 'knock', fragileKind: 'none',
          });
        });

        // 6) 2 瓶可拾取/饮用/抛掷碎裂的酒窖清酒瓶（放在地面对照轻重物理！）
        if (typeof HKP.buildBottlesAndCans === 'function') {
          [[-0.86, 0.28, 0.3], [-0.14, 0.22, -0.4]].forEach(([bx, bz, byaw], i) => {
            const bRes = HKP.buildBottlesAndCans(scratch, { variant: 'sakeBottle', seed: seed + 30 + i, weathering: w });
            sim.addBody(bRes.root || bRes, {
              id: `cellar_sake_${i}`, family: 'bottlesAndCans', variant: 'sakeBottle', label: '酒窖陈酿清酒瓶',
              x: bx, z: bz, yaw: byaw, mass: 0.72, shape: 'cylinder', canPickup: true, rollable: true,
              muSlide: 0.42, muRoll: 0.14, colliderLabel: '玻璃瓶圆柱', physicsNote: 'E拾取 · U品酒 · G抛掷碎裂',
              useKind: 'drink', fragileKind: 'glass_bottle', glassColor: 0x2f6b3c, splatColor: 0xe6d6a8, useAction: '品尝陈酿',
              fxColor: 0xe6d6a8, maxUses: 3,
            });
          });
        }

        // 7) 显式动态精准碰撞体注册（全部标记 isDynamicBody: true，支持 B 键线框随物理实时同步）
        root.userData.colliders = root.userData.colliders || [];
        for (const b of sim.allOriginalBodies) {
          sim.bindBodyColliders(b, root.userData.colliders);
        }

        wireContainerComboElectronic(root, sim, '🍷 酒窖橡木桶与珈琲豆袋实测场（空/满酒桶联动出酒 · 粗麻高阻豆袋）');
        // Forward per-frame update to child barrel wine streams & burlap sack bounce animations
        const comboElec = root.userData && root.userData.electronic;
        if (comboElec && typeof comboElec.update === 'function') {
          const origUpd = comboElec.update;
          comboElec.update = (dt, wxClock) => {
            origUpd(dt, wxClock);
            for (let i = 0; i < childElecs.length; i++) {
              if (typeof childElecs[i].update === 'function') childElecs[i].update(dt, wxClock);
            }
          };
        }
        return HKP.finalizeProp(root, { barrel: sim.itemsGroup }, 'containers_debris/cellarStorageItems', seed, w);
      };
    }

    // =========================================================================
    // 4) cleaningAndPaper[comboScene] — 清扫工具挥动、独立桶盖与废纸投篮全真物理实测场 (v3.8)
    // =========================================================================
    if (typeof origCleaning === 'function') {
      HKP.buildCleaningAndPaper = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene') return origCleaning(parent, opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.20;
        const root = HKP.createPropRoot(parent, opts, 'prop_containersCombo_cleaningAndPaper');

        // 1) Clean scene cafeTable (inherit exact 4-part authored colliders via SSOT helper!)
        const tblRes = origBuildById('interior_furnishings', 'tablesAndDesks', new T.Group(), { variant: 'cafeTable', seed: seed + 1, weathering: w });
        const tblRoot = tblRes.root || tblRes;
        tblRoot.position.set(-0.22, 0, -0.10);
        root.add(tblRoot);
        if (typeof HKP.inheritSubAssetColliders === 'function') {
          HKP.inheritSubAssetColliders(root, tblRoot, {
            prefix: 'clean_cafeTbl',
            packId: 'interior_furnishings',
            propId: 'tablesAndDesks',
            variant: 'cafeTable',
          });
        }

        const sim = new TabletopPhysics(root, {
          tableTopY: 0.736,
          minX: -0.22 - 0.34, maxX: -0.22 + 0.34,
          minZ: -0.10 - 0.34, maxZ: -0.10 + 0.34,
        });

        const scratch = new T.Group();

        // 2) Dynamic trashBin + physically detachable independent lid (v3.8 rim-follow & direct [E] pickup!)
        const tbRes = origBuildById('containers_debris', 'utilityBins', scratch, { variant: 'trashBin', seed: seed + 2, weathering: w });
        const tbRoot = tbRes.root || tbRes;
        const lidG = (tbRes.parts && tbRes.parts.lid) || tbRoot.getObjectByName('ub_lid');
        if (lidG && lidG.parent) lidG.parent.remove(lidG);
        const binBody = sim.addBody(tbRoot, {
          id: 'clean_trashBin', family: 'utilityBins', variant: 'trashBin', label: '镀锌铁皮垃圾桶',
          x: 0.64, z: -0.14, yaw: -0.15, mass: 4.5, shape: 'cylinder', canPickup: false, rollable: true,
          massPresets: [{ label: '空桶', mass: 4.5 }, { label: '满桶', mass: 14.0 }],
          muSlide: 0.55, muRoll: 0.18, colliderLabel: '圆柱',
          physicsNote: 'E手拿盖 · 开盖G投废纸 · Q推倒',
          useKind: 'knock', fragileKind: 'none', useAction: '敲垃圾桶',
          knockMsg: '🗑️ 哐当！镀锌铁皮垃圾桶，按 E 拿起桶盖后可向桶内投掷废纸团！',
          container: { halfX: 0.21, halfZ: 0.21, innerBottomR: 0.142, floorOffset: 0.032, wallH: 0.62, wallT: 0.020 },
        });
        if (lidG) {
          const lidWrap = new T.Group();
          lidG.position.set(0, 0, 0);
          lidG.rotation.set(0, 0, 0);
          lidWrap.add(lidG);
          const lidBox = new T.Box3().setFromObject(lidWrap);
          const lidHalfH = Math.max(0.025, (lidBox.max.y - lidBox.min.y) * 0.5);
          const seatCenterY = (binBody.pos.y - binBody.meta.halfH) + 0.605 + lidHalfH;
          const lidBody = sim.addBody(lidWrap, {
            id: 'clean_trashBin_lid', family: 'utilityBins', variant: 'trashBin_lid', label: '镀锌铁皮桶盖',
            x: 0.64, z: -0.14, y: seatCenterY - lidHalfH, yaw: -0.15, mass: 0.65, shape: 'cylinder',
            canPickup: true, rollable: false, flatBody: true,
            muSlide: 0.55, muRoll: null, colliderLabel: '独立圆盘',
            physicsNote: 'E直接拿手里 · 对桶E盖回 · 倒桶自然滑脱',
            seatedOnBin: binBody, isLidFor: binBody,
            lidSeatOffsetY: seatCenterY - binBody.pos.y,
            useKind: 'knock', fragileKind: 'none', useAction: '拍拍桶盖',
            knockMsg: '🔔 拍了拍铁皮桶盖，按 E 可直接拿开或盖回桶口！',
          });
          binBody.lidBody = lidBody;
        }

        // 3) All 6 cleaningAndPaper items with accurate shapes, masses, Coulomb friction & physics notes
        const items = [
          {
            v: 'soapNet', label: '肥皂网兜', x: -0.40, z: -0.22, mass: 0.14, shape: 'box', flatBody: true, rollable: false,
            muSlide: 0.55, muRoll: null, colliderLabel: '扁平OBB', physicsNote: '轻质日用 · E拾取 · G抛掷',
            useKind: 'none', fxColor: 0xe6f8ff, useAction: '',
          },
          {
            v: 'scrubBrush', label: '硬毛刷', x: -0.14, z: -0.20, mass: 0.22, shape: 'box', flatBody: true, rollable: false,
            muSlide: 0.58, muRoll: null, colliderLabel: '扁平OBB', physicsNote: '木背毛刷 · E拾取 · G抛掷',
            useKind: 'none', fxColor: 0xe8e2d0, useAction: '',
          },
          {
            v: 'newspaper', label: '昭和旧报纸', x: -0.32, z: 0.06, mass: 0.18, shape: 'box', flatBody: true, rollable: false,
            muSlide: 0.52, muRoll: null, colliderLabel: '扁平OBB', physicsNote: '折页旧报 · E拾取 · G可投桶',
            useKind: 'none', fxColor: 0xeee6d0, useAction: '',
          },
          {
            v: 'paperWad', label: '揉皱废纸团', x: -0.04, z: 0.04, mass: 0.04, shape: 'sphere', flatBody: false, rollable: true,
            muSlide: 0.45, muRoll: 0.34, colliderLabel: '轻质球体', physicsNote: '极轻纸团 · E拿 · G投篮进桶',
            useKind: 'none', fxColor: 0xf4efe2, useAction: '',
          },
          {
            v: 'paperWad', label: '揉皱废纸团', x: 0.04, z: 0.14, mass: 0.04, shape: 'sphere', flatBody: false, rollable: true,
            muSlide: 0.45, muRoll: 0.34, colliderLabel: '轻质球体', physicsNote: '极轻纸团 · E拿 · G投篮进桶',
            useKind: 'none', fxColor: 0xf4efe2, useAction: '',
          },
          {
            v: 'paperWad', label: '揉皱废纸团', x: -0.12, z: 0.16, mass: 0.04, shape: 'sphere', flatBody: false, rollable: true,
            muSlide: 0.45, muRoll: 0.34, colliderLabel: '轻质球体', physicsNote: '极轻纸团 · E拿 · G投篮进桶',
            useKind: 'none', fxColor: 0xf4efe2, useAction: '',
          },
          {
            v: 'woodenMop', label: '木柄拖把', x: -0.92, z: 0.28, mass: 0.85, shape: 'cylinder', flatBody: false, rollable: false,
            initialTilt: Math.PI * 0.5, canStandUp: false,
            muSlide: 0.52, muRoll: null, colliderLabel: '平放双点贴地圆柱', physicsNote: '双端贴地平放 · E拾取后U挥动打击 · Q踢滑',
            useKind: 'swing', fxColor: 0xc8e8f8, useAction: '挥动打击',
          },
          {
            v: 'cardboardPile', label: '捆扎旧纸板', x: 0.36, z: 0.52, mass: 4.2, shape: 'box', flatBody: true, rollable: false,
            massPresets: [{ label: '小捆', mass: 2.2 }, { label: '标准捆', mass: 4.2 }, { label: '湿重捆', mass: 8.5 }],
            muSlide: 0.64, muRoll: null, colliderLabel: '方盒OBB', physicsNote: '禁滚方捆 · E搬起 · G抛掷 · Q推滑',
            useKind: 'none', fxColor: 0xc8a472, useAction: '',
          },
        ];
        items.forEach((it, idx) => {
          const r = origCleaning(scratch, { variant: it.v, seed: seed + 10 + idx * 7, weathering: w });
          const rRoot = r && (r.root || r);
          if (!rRoot) return;
          if (it.v === 'scrubBrush') {
            // Split brush & folded cloth into 2 independent pickable/collidable bodies (NEVER 1 combined body/box!)
            const brushNode = rRoot.getObjectByName('brush_item');
            const clothNode = rRoot.getObjectByName('cloth_item');
            const srcCols = Array.isArray(rRoot.userData && rRoot.userData.colliders) ? rRoot.userData.colliders : [];
            if (brushNode && clothNode) {
              const bWrap = new T.Group(); bWrap.name = 'clean_brush_wrap';
              brushNode.position.set(0, brushNode.position.y, 0);
              brushNode.rotation.y = 0;
              bWrap.add(brushNode);
              bWrap.userData.colliders = srcCols.filter((c) => c && c.id === 'brush_wood').map((c) => Object.assign({}, c, { node: brushNode }));
              sim.addBody(bWrap, {
                id: `clean_scrubBrush_${idx}`, family: 'cleaningAndPaper', variant: 'scrubBrush', label: '硬毛刷',
                x: it.x - 0.08, z: it.z, mass: 0.16, shape: 'box', flatBody: true, rollable: false,
                muSlide: 0.58, muRoll: null, colliderLabel: '扁平OBB', physicsNote: '木背毛刷 · 独立刚体 · E拾取 · G抛掷',
                useKind: 'none', fragileKind: 'none', fxColor: it.fxColor, useAction: '', yaw: 0.16,
              });

              const cWrap = new T.Group(); cWrap.name = 'clean_cloth_wrap';
              clothNode.position.set(0, clothNode.position.y, 0);
              clothNode.rotation.y = 0;
              cWrap.add(clothNode);
              cWrap.userData.colliders = srcCols.filter((c) => c && c.id === 'cloth_rag').map((c) => Object.assign({}, c, { node: clothNode }));
              sim.addBody(cWrap, {
                id: `clean_clothRag_${idx}`, family: 'cleaningAndPaper', variant: 'clothRag', label: '折叠棉抹布',
                x: it.x + 0.11, z: it.z - 0.02, mass: 0.08, shape: 'box', flatBody: true, rollable: false,
                muSlide: 0.72, muRoll: null, colliderLabel: '扁平OBB', physicsNote: '折叠棉抹布 · 独立刚体 · E拾取 · G抛掷',
                useKind: 'none', fragileKind: 'none', fxColor: 0xe8d8c8, useAction: '', yaw: -0.22,
              });
              return;
            }
          }
          const body = sim.addBody(rRoot, {
            id: `clean_${it.v}_${idx}`, family: 'cleaningAndPaper', variant: it.v, label: it.label,
            x: it.x, z: it.z, mass: it.mass, shape: it.shape, flatBody: it.flatBody, rollable: it.rollable,
            massPresets: it.massPresets, muSlide: it.muSlide, muRoll: it.muRoll,
            colliderLabel: it.colliderLabel, physicsNote: it.physicsNote,
            initialTilt: it.initialTilt ?? 0, canStandUp: it.canStandUp !== false,
            useKind: it.useKind, fragileKind: 'none', fxColor: it.fxColor, useAction: it.useAction,
            weightKg: it.weightKg, priceYen: it.priceYen, yaw: it.v === 'woodenMop' ? Math.PI * 0.5 : idx * 0.45,
          });
          if (it.v === 'woodenMop' && body) {
            // Two-point ground rest: flat mop head + red handle cap BOTH rest flush on y=0 (zero handle float!)
            body.meta.radius = 0.036;
            body.mesh.rotation.x = 0.028;
            const restY = sim.surfaceYAt(body.pos.x, body.pos.z) + 0.036;
            body.pos.y = restY;
            body.spawnPos.y = restY;
            sim._syncTransform(body);
          }
        });

        // 4) Single-source-of-truth live-tracking dynamic colliders bound directly from each asset's canonical colliders!
        sim.bodies.forEach((b) => {
          sim.bindBodyColliders(b, root.userData.colliders);
        });

        wireContainerComboElectronic(root, sim, '🧹 清扫工具挥动与废纸投篮全真物理实测场');
        return HKP.finalizeProp(root, { body: sim.itemsGroup }, 'containers_debris/cleaningAndPaper', seed, w);
      };
    }

    // =========================================================================

  // =========================================================================
  // Shared Standardized Builders: ABC Fire Extinguisher & Showa Mail Letter
  // (Pack 02 containers_debris/debrisScatter first-class props + Pack 04 reuse)
  // =========================================================================
  function _makeExtinguisherLabelTexP2() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 320;
    const g = cv.getContext('2d');
    g.fillStyle = '#c42420'; g.fillRect(0, 0, 256, 320);
    g.fillStyle = '#f6f2e4'; g.fillRect(10, 12, 236, 296);
    g.strokeStyle = '#b4201c'; g.lineWidth = 4; g.strokeRect(14, 16, 228, 288);
    g.fillStyle = '#c42420'; g.fillRect(14, 16, 228, 56);
    g.fillStyle = '#ffffff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
    g.fillText('消 火 器', 128, 56);
    g.fillStyle = '#1f2328'; g.font = 'bold 20px sans-serif';
    g.fillText('ABC 粉末消火器', 128, 102);
    g.fillStyle = '#e8c426'; g.fillRect(28, 118, 58, 30);
    g.fillStyle = '#2072b8'; g.fillRect(98, 118, 58, 30);
    g.fillStyle = '#2c8a48'; g.fillRect(168, 118, 58, 30);
    g.fillStyle = '#111111'; g.font = 'bold 17px sans-serif';
    g.fillText('A 普通', 57, 139);
    g.fillStyle = '#ffffff';
    g.fillText('B 油', 127, 139);
    g.fillText('C 電気', 197, 139);
    g.fillStyle = '#2c3138'; g.font = '15px sans-serif'; g.textAlign = 'left';
    g.fillText('1. 安全栓を引き抜く', 26, 182);
    g.fillText('2. ホースを火元へ向ける', 26, 210);
    g.fillText('3. レバーを強く握る', 26, 238);
    g.fillStyle = '#8b2620'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    g.fillText('光坂防災工業株式会社', 128, 282);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makeMailLetterTexP2(idx) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 164;
    const g = cv.getContext('2d');
    const styles = [
      { bg: '#f6f0dc', stamp: '#c8342e', to: '光坂町二丁目 4-12 佐藤様', from: '東京・神田より' },
      { bg: '#eef3f8', stamp: '#2c68a8', to: '光坂青果店 御中', from: '長野・松本 農協' },
    ];
    const info = styles[idx % styles.length];
    g.fillStyle = info.bg; g.fillRect(0, 0, 256, 164);
    g.strokeStyle = 'rgba(80,68,52,0.35)'; g.lineWidth = 4; g.strokeRect(4, 4, 248, 156);
    g.fillStyle = info.stamp; g.fillRect(198, 14, 40, 48);
    g.fillStyle = '#fff8ec'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    g.fillText('62円', 218, 44);
    g.strokeStyle = '#c83c34'; g.lineWidth = 2;
    for (let b = 0; b < 5; b++) g.strokeRect(20 + b * 22, 16, 16, 22);
    g.fillStyle = '#262930'; g.font = 'bold 18px sans-serif'; g.textAlign = 'left';
    g.fillText(info.to, 22, 86);
    g.fillStyle = '#5a5e66'; g.font = '14px sans-serif';
    g.fillText(info.from, 22, 118);
    g.strokeStyle = 'rgba(40,40,40,0.45)'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(178, 36, 15, 0, Math.PI * 2); g.stroke();
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function buildFireExtinguisherMeshP2(w = 0.08) {
    const extG = new T.Group();
    extG.name = 'fire_extinguisher';
    const rustMix = Math.max(0, Math.min(1, (w - 0.15) * 1.15));
    const redCol = new T.Color(0xc42822).lerp(new T.Color(0x7a2c24), rustMix);
    const redMat = new T.MeshStandardMaterial({ color: redCol, roughness: 0.36 + rustMix * 0.45, metalness: 0.25 });
    const darkMat = new T.MeshStandardMaterial({ color: 0x22252a, roughness: 0.65, metalness: 0.18 });
    const brassMat = new T.MeshStandardMaterial({ color: 0xc29e44, roughness: 0.38 + rustMix * 0.35, metalness: 0.68 });
    const steelMat = new T.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.42, metalness: 0.55 });
    const yellowPinMat = new T.MeshStandardMaterial({ color: 0xf0c828, roughness: 0.4, metalness: 0.2 });

    const pts = [
      new T.Vector2(0.001, 0.000), new T.Vector2(0.052, 0.000), new T.Vector2(0.055, 0.012),
      new T.Vector2(0.055, 0.268), new T.Vector2(0.053, 0.292), new T.Vector2(0.044, 0.314),
      new T.Vector2(0.028, 0.330), new T.Vector2(0.017, 0.338), new T.Vector2(0.017, 0.354),
      new T.Vector2(0.001, 0.354),
    ];
    const tank = new T.Mesh(new T.LatheGeometry(pts, 24), redMat);
    tank.castShadow = true; tank.receiveShadow = true; extG.add(tank);

    const skirt = new T.Mesh(new T.CylinderGeometry(0.057, 0.058, 0.026, 22), darkMat);
    skirt.position.y = 0.013; extG.add(skirt);
    const weldRing = new T.Mesh(new T.TorusGeometry(0.0552, 0.0022, 8, 24), redMat);
    weldRing.rotation.x = Math.PI * 0.5; weldRing.position.y = 0.272; extG.add(weldRing);

    const lblMat = new T.MeshStandardMaterial({ map: _makeExtinguisherLabelTexP2(), roughness: 0.52 });
    const lbl = new T.Mesh(new T.CylinderGeometry(0.0562, 0.0562, 0.168, 20, 1, true, -0.78, 1.56), lblMat);
    lbl.position.y = 0.165; extG.add(lbl);

    const collar = new T.Mesh(new T.CylinderGeometry(0.021, 0.021, 0.016, 6), brassMat);
    collar.position.y = 0.358; extG.add(collar);
    const valve = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.032, 14), brassMat);
    valve.position.y = 0.378; extG.add(valve);

    const handleLower = new T.Mesh(new T.BoxGeometry(0.086, 0.012, 0.016), darkMat);
    handleLower.position.set(0.044, 0.382, 0); extG.add(handleLower);

    const leverPivot = new T.Group();
    leverPivot.position.set(0.008, 0.394, 0);
    const handleUpper = new T.Mesh(new T.BoxGeometry(0.092, 0.011, 0.014), darkMat);
    handleUpper.position.set(0.044, 0.016, 0);
    handleUpper.rotation.z = 0.28;
    leverPivot.add(handleUpper);
    extG.add(leverPivot);

    const pinRing = new T.Mesh(new T.TorusGeometry(0.012, 0.0026, 8, 14), yellowPinMat);
    pinRing.position.set(0.018, 0.392, 0.020); extG.add(pinRing);

    const gaugeRim = new T.Mesh(new T.CylinderGeometry(0.013, 0.013, 0.008, 14), steelMat);
    gaugeRim.rotation.x = Math.PI * 0.5; gaugeRim.position.set(0, 0.378, 0.019); extG.add(gaugeRim);
    const gaugeFace = new T.Mesh(new T.CircleGeometry(0.0105, 14), new T.MeshBasicMaterial({ color: 0xf4f8f0 }));
    gaugeFace.position.set(0, 0.378, 0.0235); extG.add(gaugeFace);
    const gaugeGreen = new T.Mesh(new T.CircleGeometry(0.0082, 10, 0.8, 1.5), new T.MeshBasicMaterial({ color: 0x2ea84e }));
    gaugeGreen.position.set(0, 0.378, 0.0238); extG.add(gaugeGreen);

    // Stainless tank clamp band + C-clip holding the nozzle securely against the cylinder (ZERO floating nozzle!)
    const clampBand = new T.Mesh(new T.CylinderGeometry(0.0565, 0.0565, 0.014, 24, 1, true), steelMat);
    clampBand.position.y = 0.215; extG.add(clampBand);
    const clipArm = new T.Mesh(new T.BoxGeometry(0.022, 0.014, 0.012), steelMat);
    clipArm.position.set(-0.058, 0.215, 0.020); clipArm.rotation.y = 0.35; extG.add(clipArm);
    const clipC = new T.Mesh(new T.TorusGeometry(0.0115, 0.0028, 6, 14, Math.PI * 1.45), steelMat);
    clipC.rotation.x = Math.PI * 0.5; clipC.rotation.z = Math.PI * 0.85;
    clipC.position.set(-0.066, 0.215, 0.026); extG.add(clipC);

    // Smooth curved rubber hose descending into brass crimp sleeve & coaxial flared horn nozzle
    const hoseCurve = new T.CatmullRomCurve3([
      new T.Vector3(-0.016, 0.378, 0.000),
      new T.Vector3(-0.064, 0.366, 0.008),
      new T.Vector3(-0.072, 0.305, 0.018),
      new T.Vector3(-0.068, 0.252, 0.024),
      new T.Vector3(-0.066, 0.228, 0.026),
    ]);
    const hoseMesh = new T.Mesh(new T.TubeGeometry(hoseCurve, 20, 0.0082, 8, false), darkMat);
    hoseMesh.castShadow = true; extG.add(hoseMesh);

    const crimp = new T.Mesh(new T.CylinderGeometry(0.0098, 0.0098, 0.016, 12), brassMat);
    crimp.position.set(-0.066, 0.222, 0.026); extG.add(crimp);

    const nozzleHorn = new T.Mesh(new T.CylinderGeometry(0.0092, 0.0155, 0.048, 14), darkMat);
    nozzleHorn.position.set(-0.066, 0.192, 0.026); nozzleHorn.castShadow = true; extG.add(nozzleHorn);
    const boreMat = new T.MeshBasicMaterial({ color: 0x0b0c0e });
    const nozzleBore = new T.Mesh(new T.CircleGeometry(0.0125, 12), boreMat);
    nozzleBore.rotation.x = Math.PI * 0.5; nozzleBore.position.set(-0.066, 0.1678, 0.026); extG.add(nozzleBore);

    const nozzleTip = new T.Object3D();
    nozzleTip.position.set(-0.066, 0.166, 0.026);
    extG.add(nozzleTip);

    extG.userData.__extLeverPivot = leverPivot;
    extG.userData.__extNozzleTip = nozzleTip;
    return extG;
  }

  function buildMailLetterMeshP2(idx = 0) {
    const envG = new T.Group();
    envG.name = `mail_letter_${idx}`;
    const matTop = new T.MeshStandardMaterial({ map: _makeMailLetterTexP2(idx), roughness: 0.72 });
    const matSide = new T.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.8 });
    const envMesh = new T.Mesh(
      new T.BoxGeometry(0.148, 0.007, 0.098),
      [matSide, matSide, matTop, matSide, matSide, matSide]
    );
    envMesh.position.y = 0.0035;
    envMesh.castShadow = true; envMesh.receiveShadow = true;
    envG.add(envMesh);
    return envG;
  }

  HKP.buildFireExtinguisherMesh = buildFireExtinguisherMeshP2;
  HKP.buildMailLetterMesh = buildMailLetterMeshP2;

    // 5) debrisScatter[comboScene] — 红陶花盆摔碎、塑料伞开合、旧书堆与真橡胶轮胎实测场 (v3.8)
    // =========================================================================
    if (typeof origDebris === 'function') {
      HKP.buildDebrisScatter = function (parent, opts = {}) {
        const v = opts && opts.variant;
        if (v === 'fireExtinguisher') {
          const seed = opts.seed || 101;
          const w = opts.weathering ?? 0.08;
          const root = HKP.createPropRoot(parent, opts, 'prop_debrisScatter_fireExtinguisher');
          const extG = buildFireExtinguisherMeshP2(w);
          root.add(extG);
          root.userData.colliders = root.userData.colliders || [];
          root.userData.colliders.push({ id: 'ext_body', kind: 'solid', shape: 'cylinder', p0: [0, 0, 0], p1: [0, 0.435, 0], radius: 0.058 });
          return HKP.finalizeProp(root, { main: extG }, 'containers_debris/debrisScatter', seed, w);
        }
        if (v === 'mailLetter') {
          const seed = opts.seed || 101;
          const w = opts.weathering ?? 0.08;
          const root = HKP.createPropRoot(parent, opts, 'prop_debrisScatter_mailLetter');
          const envG = buildMailLetterMeshP2(seed % 2);
          root.add(envG);
          root.userData.colliders = root.userData.colliders || [];
          root.userData.colliders.push({ id: 'letter_body', kind: 'solid', shape: 'obb', center: [0, 0.004, 0], size: [0.148, 0.008, 0.098] });
          return HKP.finalizeProp(root, { main: envG }, 'containers_debris/debrisScatter', seed, w);
        }
        if (v !== 'comboScene') {
          const out = origDebris(parent, opts);
          if (v === 'umbrella' && out && out.root) {
            out.root.updateMatrixWorld(true);
            const ub = new T.Box3().setFromObject(out.root);
            const umbBaseY = out.root.matrixWorld ? out.root.matrixWorld.elements[13] : ((opts && typeof opts.y === 'number') ? opts.y : 0);
            const umbDy = umbBaseY - ub.min.y;
            if (isFinite(ub.min.y) && Math.abs(umbDy) > 0.002) {
              for (const ch of out.root.children) ch.position.y += umbDy;
              out.root.position.y = (opts && typeof opts.y === 'number') ? opts.y : out.root.position.y;
              out.root.updateMatrixWorld(true);
            }
          }
          return out;
        }
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.20;
        const root = HKP.createPropRoot(parent, opts, 'prop_containersCombo_debrisScatter');
        root.userData.colliders = root.userData.colliders || [];

        const sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
        const scratch = new T.Group();

        // 1) 2× Fragile terracotta potted plants (E pick up / gentle place intact; G throw SHATTERS into clay shards + soil!)
        [[-0.56, -0.22], [-0.14, 0.26]].forEach(([px, pz], idx) => {
          const pp = origDebris(scratch, { variant: 'pottedPlant', seed: seed + 10 + idx * 13, weathering: w });
          sim.addBody(pp.root || pp, {
            id: `scatter_pot_${idx}`, family: 'debrisScatter', variant: 'pottedPlant', label: idx === 0 ? '红陶盆栽（标准）' : '红陶盆栽（湿土）',
            x: px, z: pz, mass: idx === 0 ? 2.4 : 3.8, shape: 'cylinder', rollable: true, canPickup: true,
            massPresets: [{ label: '干土盆', mass: 2.4 }, { label: '浇透湿土', mass: 4.2 }],
            muSlide: 0.68, muRoll: 0.24, colliderLabel: '陶盆圆柱',
            physicsNote: 'E轻拿轻放完好 · G抛出摔碎',
            useKind: 'none', fragileKind: 'terracotta_pot',
            fxColor: 0xb85a3a, splatColor: 0x4b3525, useAction: '',
          });
        });

        // 2) Transparent plastic umbrella: sculpted 8-pleat folded vinyl sheath + flat ground pose when folded + live dual-state colliders!
        const umb = origDebris(scratch, { variant: 'umbrella', seed: seed + 25, weathering: w });
        const umbRoot = umb.root || umb;
        umbRoot.userData.__umbOpen = true;
        let ugNode = null;
        umbRoot.traverse((o) => { if (!ugNode && o.isGroup && Math.abs(o.rotation.z - 0.72) < 0.05) ugNode = o; });
        let umbColShaft = null, umbColCanopy = null, umbColHandle = null;
        if (ugNode) {
          // Exact 2-point ground contact angle (54.3 deg = 0.948 rad): BOTH open canopy rim AND J-handle touch y=0 simultaneously (0mm float!)
          ugNode.rotation.set(0, 0, 1.018);
          ugNode.position.set(0, 0.292, 0);
          // Separate open canopy + 8 open ribs into __umbOpenGroup
          const openG = new T.Group();
          openG.name = 'umb_open_canopy';
          const toMove = ugNode.children.filter((ch, idx) => idx === 0 || idx >= 3);
          toMove.forEach((ch) => openG.add(ch));
          ugNode.add(openG);

          // Shared materials for realistic folded vinyl sheath & hardware
          let vinylMat = null, metalMat = null;
          openG.traverse((o) => {
            if (!vinylMat && o.isMesh && o.material && o.material.transparent) vinylMat = o.material;
            else if (!metalMat && o.isMesh && o.material && !o.material.transparent) metalMat = o.material;
          });
          const foldedVinylMat = vinylMat ? vinylMat.clone() : new T.MeshToonMaterial({ color: 0xdce6ea, transparent: true, opacity: 0.72, side: T.DoubleSide });
          foldedVinylMat.opacity = 0.72;
          foldedVinylMat.transparent = true;
          foldedVinylMat.side = T.DoubleSide;
          const steelMat = metalMat ? metalMat.clone() : new T.MeshToonMaterial({ color: 0x626b72 });
          const strapMat = new T.MeshToonMaterial({ color: 0xeef3f6, transparent: true, opacity: 0.90 });
          const snapMat = new T.MeshToonMaterial({ color: 0xbac4cc });

          // Sliding metal runner ring on shaft
          const runnerMesh = new T.Mesh(new T.CylinderGeometry(0.013, 0.015, 0.026, 10), steelMat);
          runnerMesh.position.y = 0.16;
          runnerMesh.castShadow = true;
          ugNode.add(runnerMesh);

          // Dedicated sculpted 8-pleat folded vinyl sheath (y = -0.20 .. +0.36, 0.56m length along shaft!)
          const foldedG = new T.Group();
          foldedG.name = 'umb_folded_sheath';
          const sheathGeo = new T.CylinderGeometry(1, 1, 0.56, 16, 10, false);
          const posAttr = sheathGeo.attributes.position;
          for (let vi = 0; vi < posAttr.count; vi++) {
            const vx = posAttr.getX(vi), vy = posAttr.getY(vi), vz = posAttr.getZ(vi);
            const r0 = Math.hypot(vx, vz);
            if (r0 < 1e-4) continue;
            const ang = Math.atan2(vz, vx);
            const t = Math.max(0, Math.min(1, (vy + 0.28) / 0.56)); // 0=bottom skirt (-0.20), 1=top tip (+0.36)
            // Tapered profile: wide pleated skirt at bottom -> pinched at strap waist (t~0.34) -> smooth bulge -> tight tip
            let rProf = 0.036 * (1 - t) + 0.010 * t;
            const waist = Math.exp(-Math.pow((t - 0.34) / 0.11, 2));
            rProf = Math.max(0.009, rProf - 0.0085 * waist + 0.005 * Math.sin(t * Math.PI));
            const pleat = 1.0 + 0.20 * Math.cos(ang * 8) * (1.0 - t * 0.78) * (1.0 - 0.55 * waist);
            const rFinal = rProf * pleat;
            posAttr.setXYZ(vi, Math.cos(ang) * rFinal, vy, Math.sin(ang) * rFinal);
          }
          sheathGeo.computeVertexNormals();
          const sheathMesh = new T.Mesh(sheathGeo, foldedVinylMat);
          sheathMesh.position.y = 0.08;
          sheathMesh.castShadow = true;
          sheathMesh.receiveShadow = true;
          foldedG.add(sheathMesh);

          // 8 tucked steel ribs + silver bead tips along outer pleat ridges
          for (let ri = 0; ri < 8; ri++) {
            const a = (ri / 8) * Math.PI * 2;
            const pTop = new T.Vector3(Math.cos(a) * 0.011, 0.355, Math.sin(a) * 0.011);
            const pBot = new T.Vector3(Math.cos(a) * 0.035, -0.20, Math.sin(a) * 0.035);
            const ribVec = new T.Vector3().subVectors(pBot, pTop);
            const ribLen = ribVec.length();
            const ribM = new T.Mesh(new T.CylinderGeometry(0.0020, 0.0022, ribLen, 4), steelMat);
            ribM.position.copy(pTop).addScaledVector(ribVec, 0.5);
            ribM.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), ribVec.clone().normalize());
            foldedG.add(ribM);
            const bead = new T.Mesh(new T.SphereGeometry(0.0044, 6, 5), snapMat);
            bead.position.set(Math.cos(a) * 0.036, -0.204, Math.sin(a) * 0.036);
            foldedG.add(bead);
          }

          // Wrap-around vinyl fastening strap + metallic snap button at pinch waist (y = -0.01)
          const strapBand = new T.Mesh(new T.CylinderGeometry(0.025, 0.0255, 0.024, 14), strapMat);
          strapBand.position.y = -0.01;
          foldedG.add(strapBand);
          const snapBtn = new T.Mesh(new T.CylinderGeometry(0.0052, 0.0052, 0.005, 8), snapMat);
          snapBtn.rotation.z = Math.PI * 0.5;
          snapBtn.position.set(0.026, -0.01, 0);
          foldedG.add(snapBtn);

          // Ferrule collar at tip
          const tipCap = new T.Mesh(new T.CylinderGeometry(0.0085, 0.012, 0.024, 8), steelMat);
          tipCap.position.y = 0.365;
          foldedG.add(tipCap);

          foldedG.visible = false;
          ugNode.add(foldedG);

          umbRoot.userData.__umbUgNode = ugNode;
          umbRoot.userData.__umbOpenGroup = openG;
          umbRoot.userData.__umbFoldedGroup = foldedG;
          umbRoot.userData.__umbRunner = runnerMesh;
        }

        const umbBody = sim.addBody(umbRoot, {
          id: 'scatter_umbrella', family: 'debrisScatter', variant: 'umbrella', label: '透明塑料长柄伞',
          x: 0.34, z: -0.34, mass: 0.45, shape: 'box', flatBody: true, rollable: false, canPickup: true,
          muSlide: 0.48, muRoll: null, colliderLabel: '长柄伞双态碰撞',
          physicsNote: 'E拾取 · U收拢/撑开伞面(碰撞同步切换) · Q贴地轻推',
          useKind: 'umbrella', fragileKind: 'none', useAction: '开合伞面',
        });

        // Dual-state pose + physics OBB + live [B] wireframe collider synchronizer!
        const origMeshOffsetY = umbBody.mesh.position.y;
        const origMeshOffsetX = umbBody.mesh.position.x;
        const origMeshOffsetZ = umbBody.mesh.position.z;
        const openMeta = { halfX: umbBody.meta.halfX, halfH: umbBody.meta.halfH, halfZ: umbBody.meta.halfZ, radius: umbBody.meta.radius };

        umbRoot.userData.__syncUmbrellaState = function (body, isHeld) {
          const open = body.mesh.userData.__umbOpen !== false;
          const ug = body.mesh.userData.__umbUgNode;
          const openG = body.mesh.userData.__umbOpenGroup;
          const foldedG = body.mesh.userData.__umbFoldedGroup;
          const runner = body.mesh.userData.__umbRunner;
          if (openG) openG.visible = open;
          if (foldedG) foldedG.visible = !open;
          if (runner) runner.position.y = open ? 0.16 : -0.22;

          if (ug) {
            if (isHeld) {
              // Upright handheld alignment (J-handle at bottom, shaft up)
              ug.rotation.set(0, 0, 0);
              ug.position.set(0, 0, 0);
              body.mesh.position.set(0, 0, 0);
            } else if (open) {
              // Open resting pose: exact 54.3 deg (0.948 rad) two-point contact on canopy rim + J-handle (ZERO floating!)
              ug.rotation.set(0, 0, 1.018);
              ug.position.set(0, 0.292, 0);
              body.mesh.position.set(origMeshOffsetX, origMeshOffsetY, origMeshOffsetZ);
              body.meta.halfX = openMeta.halfX;
              body.meta.halfH = openMeta.halfH;
              body.meta.halfZ = openMeta.halfZ;
              body.meta.radius = openMeta.radius;
            } else {
              // Folded resting pose: lies FLAT horizontally on ground (ZERO magic balancing on J-handle!)
              ug.rotation.set(0, 0, Math.PI * 0.5);
              ug.position.set(0, 0.002, 0);
              body.mesh.position.set(0.06, -0.045, 0);
              body.meta.halfX = 0.50;
              body.meta.halfH = 0.045;
              body.meta.halfZ = 0.065;
              body.meta.radius = 0.14;
            }
          }

          // Update live [B] colliders attached to ugNode
          if (umbColShaft && umbColCanopy) {
            umbColShaft.radius = open ? 0.020 : 0.022;
            if (open) {
              umbColCanopy.p0 = [0, 0.15, 0];
              umbColCanopy.p1 = [0, 0.37, 0];
              umbColCanopy.radius = 0.46;
              umbColCanopy.radiusTop = 0.03;
              umbColCanopy.radiusBottom = 0.46;
            } else {
              umbColCanopy.p0 = [0, -0.21, 0];
              umbColCanopy.p1 = [0, 0.36, 0];
              umbColCanopy.radius = 0.038;
              umbColCanopy.radiusTop = 0.014;
              umbColCanopy.radiusBottom = 0.038;
            }
          }
          if (!isHeld && body.onSurface) {
            const surfY = sim.surfaceYAt(body.pos.x, body.pos.z);
            body.pos.y = surfY + body.meta.halfH;
            sim._syncTransform(body);
          }
          if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
            window.__hkStudio.refreshColliders();
          }
        };

        // 3) Old book stack (STRICTLY non-rolling box OBB!)
        const bk = origDebris(scratch, { variant: 'bookStack', seed: seed + 30, weathering: w });
        sim.addBody(bk.root || bk, {
          id: 'scatter_books', family: 'debrisScatter', variant: 'bookStack', label: '昭和旧书堆',
          x: -0.82, z: 0.36, yaw: 0.28, mass: 3.8, shape: 'box', flatBody: true, rollable: false, canPickup: true,
          massPresets: [{ label: '轻叠', mass: 1.8 }, { label: '捆扎书堆', mass: 3.8 }, { label: '精装厚叠', mass: 7.5 }],
          muSlide: 0.62, muRoll: null, colliderLabel: '方盒OBB',
          physicsNote: '禁滚方叠 · E搬起 · G抛掷 · Q推滑',
          useKind: 'none', fragileKind: 'none', useAction: '',
        });

        // 4) Unified Dual-State Rubber Tire (立放可滚/可推倒 + 倒平后可直接踩上去站立 + E一键立起/放平!)
        const trRes = origDebris(scratch, { variant: 'tire', seed: seed + 40, weathering: w });
        const trWrap = new T.Group();
        const trMesh = trRes.root || trRes;
        trMesh.rotation.x = Math.PI * 0.5;
        trWrap.add(trMesh);
        sim.addBody(trWrap, {
          id: 'scatter_tire', family: 'debrisScatter', variant: 'tire', label: '废旧橡胶轮胎',
          x: 0.68, z: 0.16, yaw: 0, initialTilt: Math.PI * 0.5, mass: 12.0, shape: 'cylinder',
          canPickup: false, rollable: true, isWheel: true,
          massPresets: [{ label: '轿车单胎', mass: 12.0 }, { label: '轻卡重胎', mass: 22.0 }],
          muSlide: 0.68, muRoll: 0.28, colliderLabel: '轮胎圆柱',
          physicsNote: '立放顺胎面沉稳滚/侧面推倒 · 倒平可踩上且Q可推滑 · E平稳立起/放平',
          useKind: 'knock', fragileKind: 'none', useAction: '拍打轮胎',
          knockMsg: '🛞 弹性废旧轮胎：立放可顺胎面推滚或侧面推倒，倒平后可直接踩上或按 Q 推滑！',
          interactELabel: (b) => (b._wheelTargetStanding !== undefined ? b._wheelTargetStanding : b.tilt > 0.7) ? '放平轮胎（可踩上）' : '立起轮胎（可推滚）',
          onInteractE: (b) => {
            const curStanding = b._wheelTargetStanding !== undefined ? b._wheelTargetStanding : (b.tilt > 0.7);
            const nextStanding = !curStanding;
            b._wheelTargetStanding = nextStanding;
            sim.standUpBody(b, nextStanding ? Math.PI * 0.5 : 0);
            return nextStanding
              ? '🛞 正在平稳立起「废旧橡胶轮胎」，立起后按 Q 顺胎面推滚！'
              : '🛞 正在平稳放平「废旧橡胶轮胎」，放平后可直接踩上去或按 Q 推滑！';
          },
        });

        // 5) ABC Dry-Powder Fire Extinguisher (5.8kg medium-heavy cylinder: Q tip/roll, E pickup, held-U world-space dry-powder spray + blast, G throw!)
        const extMesh = buildFireExtinguisherMeshP2(w);
        const powderPool = [];
        const powderGeo = new T.SphereGeometry(0.034, 7, 6);
        const powderBaseMat = new T.MeshBasicMaterial({ color: 0xf4f7fa, transparent: true, opacity: 0.58, depthWrite: false });
        const powderGroup = new T.Group();
        powderGroup.name = 'ext_powder_cloud';
        root.add(powderGroup);
        for (let pi = 0; pi < 28; pi++) {
          const pm = new T.Mesh(powderGeo, powderBaseMat.clone());
          pm.position.set(0, 0.25, 0);
          pm.visible = false;
          powderGroup.add(pm);
          powderPool.push({ mesh: pm, pos: new T.Vector3(), vel: new T.Vector3(), life: 0, maxLife: 0.85 });
        }
        let powderCursor = 0, powderEmitAcc = 0;
        extMesh.userData.__extEmitPowder = function (originWorld, dirWorld, dt) {
          powderEmitAcc += dt;
          while (powderEmitAcc >= 0.026) {
            powderEmitAcc -= 0.026;
            const p = powderPool[powderCursor % powderPool.length];
            powderCursor++;
            p.pos.copy(originWorld);
            root.worldToLocal(p.pos);
            p.vel.copy(dirWorld).multiplyScalar(3.3 + Math.random() * 1.1);
            p.vel.x += (Math.random() - 0.5) * 0.55;
            p.vel.y += (Math.random() - 0.35) * 0.40;
            p.vel.z += (Math.random() - 0.5) * 0.55;
            p.life = 0.001;
            p.maxLife = 0.72 + Math.random() * 0.30;
            p.mesh.position.copy(p.pos);
            p.mesh.scale.setScalar(0.58);
            p.mesh.material.opacity = 0.60;
            p.mesh.visible = true;
          }
        };
        root.userData.__tabletopExtraTick = function (dt) {
          for (let pi = 0; pi < powderPool.length; pi++) {
            const p = powderPool[pi];
            if (p.life <= 0) continue;
            p.life += dt;
            if (p.life >= p.maxLife) { p.life = 0; p.mesh.visible = false; continue; }
            const u = p.life / p.maxLife;
            p.vel.multiplyScalar(Math.max(0.45, 1 - dt * 2.7));
            p.vel.y -= 0.32 * dt;
            p.pos.addScaledVector(p.vel, dt);
            if (p.pos.y < 0.04) p.pos.y = 0.04;
            p.mesh.position.copy(p.pos);
            p.mesh.scale.setScalar(0.58 + u * 2.9);
            p.mesh.material.opacity = 0.60 * (1 - u) * (1 - u);
          }
        };

        sim.addBody(extMesh, {
          id: 'scatter_extinguisher', family: 'debrisScatter', variant: 'fireExtinguisher', label: 'ABC 干粉灭火器',
          x: -0.26, z: -0.58, yaw: 0.15, mass: 5.8, shape: 'cylinder', rollable: true, canPickup: true,
          massPresets: [{ label: '空瓶(2.4kg)', mass: 2.4 }, { label: 'ABC干粉(5.8kg)', mass: 5.8 }, { label: '大型商用(9.2kg)', mass: 9.2 }],
          muSlide: 0.56, muRoll: 0.16, colliderLabel: '灭火器圆柱',
          physicsNote: 'E拾取 · 持握U喷射干粉(吹动前方轻物) · G抛掷侧倒滚停 · Q推倒滚转',
          useKind: 'extinguisher', fragileKind: 'none', useAction: '按压喷射干粉',
        });

        // 5b) Showa Mail Letters / Postcards (0.06kg flatBox, strictly ZERO fake [U] per 04 §5.8.1!)
        for (let li = 0; li < 2; li++) {
          const envMesh = buildMailLetterMeshP2(li);
          sim.addBody(envMesh, {
            id: `scatter_letter_${li}`, family: 'debrisScatter', variant: 'mailLetter',
            label: li === 0 ? '昭和航空信封' : '光坂町明信片',
            x: 0.08 + li * 0.20, z: 0.56 - li * 0.04, yaw: -0.22 + li * 0.48,
            mass: 0.06, shape: 'box', flatBody: true, rollable: false, canPickup: true,
            muSlide: 0.65, muRoll: null, colliderLabel: '扁平信件OBB',
            physicsNote: '零伪U交互 · E拾取/轻放 · G抛掷 · Q贴地轻推',
            useKind: 'none', fragileKind: 'none', useAction: '',
          });
        }

        // 6) Single-source-of-truth live-tracking dynamic colliders for every body!
        sim.bodies.forEach((b) => {
          if (b.id === 'scatter_umbrella' && ugNode) {
            umbColShaft = {
              id: 'dyn_scatter_umbrella_shaft', kind: 'solid', shape: 'capsule', isDynamicBody: true, _body: b, node: ugNode,
              p0: [0, -0.54, 0], p1: [0, 0.42, 0], radius: 0.020,
            };
            umbColCanopy = {
              id: 'dyn_scatter_umbrella_canopy', kind: 'solid', shape: 'cylinder', isDynamicBody: true, _body: b, node: ugNode,
              p0: [0, 0.15, 0], p1: [0, 0.37, 0], radius: 0.46, radiusTop: 0.03, radiusBottom: 0.46,
            };
            umbColHandle = {
              id: 'dyn_scatter_umbrella_handle', kind: 'solid', shape: 'capsule', isDynamicBody: true, _body: b, node: ugNode,
              p0: [0, -0.54, 0], p1: [0.10, -0.52, 0], radius: 0.020,
            };
            b.exactColliders = [umbColShaft, umbColCanopy, umbColHandle];
            b._colliderRefs = b.exactColliders;
            b._colliderRef = umbColShaft;
            root.userData.colliders.push(umbColShaft, umbColCanopy, umbColHandle);
          } else {
            sim.bindBodyColliders(b, root.userData.colliders);
          }
        });

        wireContainerComboElectronic(root, sim, '🪴 红陶花盆摔碎、塑料伞、旧书堆与轮胎全真物理实测场');
        return HKP.finalizeProp(root, { main: sim.itemsGroup }, 'containers_debris/debrisScatter', seed, w);
      };
    }

    // Dispatch containers_debris + comboScene via HKP.buildById
    if (typeof origBuildById === 'function') {
      HKP.buildById = function (packId, propId, parent, opts = {}) {
        if (packId === 'containers_debris' && propId === 'debrisScatter' && opts && (opts.variant === 'fireExtinguisher' || opts.variant === 'mailLetter' || opts.variant === 'umbrella')) {
          return HKP.buildDebrisScatter(parent, opts);
        }
        if (packId === 'containers_debris' && opts && opts.variant === 'comboScene') {
          if (propId === 'cratesAndBoxes')     return HKP.buildCratesAndBoxes(parent, opts);
          if (propId === 'utilityBins')        return HKP.buildUtilityBins(parent, opts);
          if (propId === 'cellarStorageItems') return HKP.buildCellarStorageItems(parent, opts);
          if (propId === 'cleaningAndPaper')   return HKP.buildCleaningAndPaper(parent, opts);
          if (propId === 'debrisScatter')      return HKP.buildDebrisScatter(parent, opts);
        }
        return origBuildById(packId, propId, parent, opts);
      };
    }
  }

  if (window.THREE && window.HKProps && window.HK && window.HK.TabletopPhysics) installContainersFPModule();
  else window.addEventListener('DOMContentLoaded', () => setTimeout(installContainersFPModule, 10));
})();

