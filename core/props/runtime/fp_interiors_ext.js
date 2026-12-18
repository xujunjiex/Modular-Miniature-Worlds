// ==================== PACK 06: INTERIOR FURNISHINGS UNIFIED FP, COLLIDER & LIGHTING MODULE (v5.0) ====================
// Enforces 00_GLOBAL_SPEC v4.7, 03 v2.9 §6.1, 04 v5.0 §5.12, and 05 v1.5 §3.4 across all 7 Pack 06 families (26 variants).
(function () {
  const T = window.THREE;
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function _getPhysicsBridge() {
    return (window.HKRuntime && window.HKRuntime.physicsBridge) || null;
  }
  function _getStageBoundsSafe() {
    const pb = _getPhysicsBridge();
    if (pb && typeof pb.getStageBounds === 'function') return pb.getStageBounds();
    return { kind: 'studio', radius: 2.35, furnitureRadius: 2.8, floorY: 0 };
  }
  function _localSurfaceY(root, lx, lz, curY) {
    const pb = _getPhysicsBridge();
    if (!pb || typeof pb.querySurfaceY !== 'function') return 0;
    const sb = _getStageBoundsSafe();
    if (sb && sb.kind === 'studio') return Number.isFinite(sb.floorY) ? sb.floorY : 0;
    root.updateMatrixWorld(true);
    const m = root.matrixWorld;
    const inv = new T.Matrix4().copy(m).invert();
    const w = new T.Vector3(lx || 0, Number.isFinite(curY) ? curY : 0, lz || 0).applyMatrix4(m);
    const wy = pb.querySurfaceY(w.x, w.z, w.y, true);
    if (!Number.isFinite(wy)) return 0;
    w.set(w.x, wy, w.z).applyMatrix4(inv);
    return Number.isFinite(w.y) ? w.y : 0;
  }
  function _resolvePushableRig(root, rig, radius, sim) {
    const sb = _getStageBoundsSafe();
    if (!sb || sb.kind === 'studio') {
      const maxR = sb && Number.isFinite(sb.furnitureRadius) ? sb.furnitureRadius : null;
      if (maxR) {
        const rDist = Math.hypot(rig.position.x, rig.position.z);
        if (rDist > maxR) {
          const k = maxR / rDist;
          rig.position.x *= k; rig.position.z *= k;
          if (sim) { sim.vx *= -0.15; sim.vz *= -0.15; }
        }
      }
      return;
    }
    root.updateMatrixWorld(true);
    const wP = new T.Vector3();
    rig.getWorldPosition(wP);
    const pb = _getPhysicsBridge();
    const p3d = (window.__hkWorldRuntime && window.__hkWorldRuntime.Physics3D) || window.Physics3D;
    const ent = { x: wP.x, z: wP.z };
    let hit = false, hNx = 0, hNz = 0;
    if (p3d && typeof p3d.resolveStaticCircle === 'function') {
      const r1 = p3d.resolveStaticCircle(ent, radius, wP.y, 1.05);
      if (r1 && r1.hit) { hit = true; hNx = r1.nx; hNz = r1.nz; }
    } else if (pb && typeof pb.resolveCircleCollisions === 'function') {
      const r2 = pb.resolveCircleCollisions(ent, radius, wP.y + 0.10, wP.y + 1.05, { ignoreRoot: root, nearX: wP.x, nearZ: wP.z, maxDist: 4.0 });
      if (r2 && r2.hit) { hit = true; hNx = r2.nx; hNz = r2.nz; }
    }
    if (Number.isFinite(sb.minX) && Number.isFinite(sb.maxX) && Number.isFinite(sb.minZ) && Number.isFinite(sb.maxZ)) {
      const margin = 0.35;
      if (ent.x < sb.minX + margin) { ent.x = sb.minX + margin; hit = true; hNx = 1; hNz = 0; }
      else if (ent.x > sb.maxX - margin) { ent.x = sb.maxX - margin; hit = true; hNx = -1; hNz = 0; }
      if (ent.z < sb.minZ + margin) { ent.z = sb.minZ + margin; hit = true; hNx = 0; hNz = 1; }
      else if (ent.z > sb.maxZ - margin) { ent.z = sb.maxZ - margin; hit = true; hNx = 0; hNz = -1; }
    }
    if (hit) {
      const dxW = ent.x - wP.x, dzW = ent.z - wP.z;
      const qW = new T.Quaternion();
      root.getWorldQuaternion(qW);
      qW.invert();
      const vL = new T.Vector3(dxW, 0, dzW).applyQuaternion(qW);
      rig.position.x += vL.x;
      rig.position.z += vL.z;
      if (sim) { sim.vx *= -0.15; sim.vz *= -0.15; }
    }
  }

  function _getTier(root, opts) {
    const w = (opts && opts.weathering != null) ? opts.weathering : (root && root.userData && root.userData.weathering != null ? root.userData.weathering : 0);
    if (typeof HKP.getWearTier === 'function') return HKP.getWearTier(w);
    return w < 0.25 ? 0 : (w < 0.55 ? 1 : (w < 0.83 ? 2 : 3));
  }

  // ==================== 统一不可移动容器可放置物品白名单表 (04_SPECIAL_INTERACTION_SPEC v6.4 §5.15) ====================
  const PLACEABLE_ITEM_TABLE = [
    // 饮品瓶罐单件 (Pack 01 · 100% 经 Box3 核验的真单件，严禁多瓶簇！)
    { key: 'bottlesAndCans:coffeeCan',    packId: 'atomic_food_drink', propId: 'bottlesAndCans',   variant: 'coffeeCan',    label: '罐装咖啡',     mass: 0.26, useKind: 'drink',   fragileKind: 'none',         maxH: 0.11, categories: ['display_case', 'counter_cabinet', 'workbench_drawer', 'shelf_cabinet', 'cabinet_top'] },
    { key: 'bottlesAndCans:sodaCan',      packId: 'atomic_food_drink', propId: 'bottlesAndCans',   variant: 'sodaCan',      label: '昭和汽水罐',   mass: 0.34, useKind: 'drink',   fragileKind: 'none',         maxH: 0.13, categories: ['display_case', 'counter_cabinet', 'shelf_cabinet', 'freezer_basket'] },
    { key: 'bottlesAndCans:milkBottle',   packId: 'atomic_food_drink', propId: 'bottlesAndCans',   variant: 'milkBottle',   label: '玻璃牛乳瓶',   mass: 0.35, useKind: 'drink',   fragileKind: 'glass_bottle', maxH: 0.18, categories: ['display_case', 'counter_cabinet', 'shelf_cabinet', 'cabinet_top'] },
    { key: 'bottlesAndCans:ramuneBottle', packId: 'atomic_food_drink', propId: 'bottlesAndCans',   variant: 'ramuneBottle', label: '波子汽水',     mass: 0.38, useKind: 'drink',   fragileKind: 'glass_bottle', maxH: 0.22, categories: ['counter_cabinet', 'shelf_cabinet', 'freezer_basket'] },
    { key: 'bottlesAndCans:sakeBottle',   packId: 'atomic_food_drink', propId: 'bottlesAndCans',   variant: 'sakeBottle',   label: '昭和清酒瓶',   mass: 0.92, useKind: 'drink',   fragileKind: 'glass_bottle', maxH: 0.31, categories: ['shelf_cabinet', 'cabinet_top'] },
    // 喫茶店甜品与保温杯单件 (Pack 01)
    { key: 'cafeDessertSet:pudding',      packId: 'atomic_food_drink', propId: 'cafeDessertSet',   variant: 'pudding',      label: '昭和焦糖布丁', mass: 0.28, useKind: 'eat',     fragileKind: 'glass',        maxH: 0.15, categories: ['display_case', 'shelf_cabinet'] },
    { key: 'cafeDessertSet:shortcake',    packId: 'atomic_food_drink', propId: 'cafeDessertSet',   variant: 'shortcake',    label: '草莓奶油蛋糕', mass: 0.24, useKind: 'eat',     fragileKind: 'ceramic',      maxH: 0.10, categories: ['display_case', 'shelf_cabinet'] },
    { key: 'cafeDessertSet:toast',        packId: 'atomic_food_drink', propId: 'cafeDessertSet',   variant: 'toast',        label: '厚切奶油吐司', mass: 0.26, useKind: 'eat',     fragileKind: 'ceramic',      maxH: 0.06, categories: ['display_case', 'counter_drawer', 'workbench_drawer', 'shelf_cabinet'] },
    { key: 'cafeDessertSet:thermos',      packId: 'atomic_food_drink', propId: 'cafeDessertSet',   variant: 'thermos',      label: '昭和保温杯',   mass: 0.55, useKind: 'thermos', fragileKind: 'none',         maxH: 0.22, categories: ['counter_cabinet', 'shelf_cabinet', 'cabinet_top'] },
    // 冷饮与蔬果矮单件 (Pack 01)
    { key: 'frozenTreats:popsicle',       packId: 'atomic_food_drink', propId: 'frozenTreats',     variant: 'popsicle',     label: '昭和冰棍',     mass: 0.12, useKind: 'eat',     fragileKind: 'ice_cream',    maxH: 0.14, categories: ['freezer_basket', 'display_case'] },
    { key: 'frozenTreats:iceCreamCup',    packId: 'atomic_food_drink', propId: 'frozenTreats',     variant: 'iceCreamCup',  label: '纸杯冰淇淋',   mass: 0.18, useKind: 'eat',     fragileKind: 'none',         maxH: 0.13, categories: ['display_case', 'counter_cabinet', 'shelf_cabinet', 'freezer_basket'] },
    { key: 'produceItems:mikan',          packId: 'atomic_food_drink', propId: 'produceItems',     variant: 'mikan',        label: '温州蜜柑',     mass: 0.12, useKind: 'eat',     fragileKind: 'none',         maxH: 0.095, categories: ['display_case', 'counter_drawer', 'workbench_drawer', 'counter_cabinet', 'shelf_cabinet'] },
    { key: 'produceItems:apple',          packId: 'atomic_food_drink', propId: 'produceItems',     variant: 'apple',        label: '富士苹果',     mass: 0.18, useKind: 'eat',     fragileKind: 'none',         maxH: 0.095, categories: ['display_case', 'workbench_drawer', 'counter_cabinet', 'shelf_cabinet'] },
    // 纸张与清扫单件 (Pack 02 · 正确 propId=cleaningAndPaper / debrisScatter)
    { key: 'cleaningAndPaper:newspaper',  packId: 'containers_debris', propId: 'cleaningAndPaper', variant: 'newspaper',    label: '光坂町旧报',   mass: 0.18, useKind: 'read',    fragileKind: 'none',         maxH: 0.04, categories: ['counter_drawer', 'workbench_drawer', 'counter_cabinet', 'shelf_cabinet', 'cabinet_top'] },
    { key: 'cleaningAndPaper:soapNet',    packId: 'containers_debris', propId: 'cleaningAndPaper', variant: 'soapNet',      label: '网兜肥皂',     mass: 0.14, useKind: 'weigh',   fragileKind: 'none',         maxH: 0.17, categories: ['counter_cabinet', 'shelf_cabinet', 'freezer_basket'] },
    { key: 'debrisScatter:bookStack',     packId: 'containers_debris', propId: 'debrisScatter',    variant: 'bookStack',    label: '昭和旧书叠',   mass: 0.65, useKind: 'read',    fragileKind: 'none',         maxH: 0.19, categories: ['shelf_cabinet', 'counter_cabinet', 'cabinet_top'] },
    { key: 'cleaningAndPaper:cardboardPile', packId: 'containers_debris', propId: 'cleaningAndPaper', variant: 'cardboardPile', label: '麻绳纸箱捆', mass: 0.95, useKind: 'weigh', fragileKind: 'none', maxH: 0.12, categories: ['cabinet_top'] },
  ];

  HKP.PLACEABLE_ITEM_TABLE = PLACEABLE_ITEM_TABLE;
  HKP.getPlaceableList = function (category) {
    if (!category) return PLACEABLE_ITEM_TABLE.slice();
    return PLACEABLE_ITEM_TABLE.filter((it) => it.categories.includes(category));
  };
  HKP.canPlaceInSlot = function (bodyOrMeta, category) {
    if (!bodyOrMeta) return false;
    const v = bodyOrMeta.variant || '';
    const f = bodyOrMeta.family || bodyOrMeta.propId || '';
    const entry = PLACEABLE_ITEM_TABLE.find((it) =>
      (f && v && it.propId === f && it.variant === v) ||
      (v && it.variant === v)
    );
    if (!entry) return false;
    if (!category) return true;
    return entry.categories.includes(category);
  };

  // Universal fixed-slot container builder (Option 2: geometry-exported surfaceTopY + runtime Box3 minY===surfaceTopY calibration + zero shrinking)
  function _setupFixedSlotContainer(root, slotDefs, tier) {
    if (!root || !window.HK || typeof window.HK.TabletopPhysics !== 'function') return null;
    let sim = root.userData.__tabletopPhysics;
    if (!sim) {
      sim = new window.HK.TabletopPhysics(root, { tableTopY: 0, tableHalfX: 2.4, tableHalfZ: 2.4 });
      sim.allowFallbackInteract = true;
      root.userData.__tabletopPhysics = sim;
      const prevU = root.userData.update;
      root.userData.update = function (dt, t, ctx) {
        if (typeof prevU === 'function') prevU(dt, t, ctx);
        sim.update(dt);
      };
    }
    if (!Array.isArray(root.userData.fixedSlots)) root.userData.fixedSlots = [];
    for (const def of slotDefs) {
      const surfY = (def.surfaceTopY != null) ? def.surfaceTopY : def.y;
      const clearH = (def.clearH != null) ? def.clearH : (def.maxFitH || 0.40);
      const slotObj = {
        id: def.id,
        label: def.label,
        category: def.category || 'shelf_cabinet',
        parentNode: def.parentNode || null,
        surfaceTopY: surfY,
        clearH,
        halfX: def.halfX || 0.14,
        halfZ: def.halfZ || 0.14,
        localPos: new T.Vector3(def.x, surfY, def.z),
        localYaw: def.yaw || 0,
        requireOpenFn: def.requireOpenFn || (() => true),
        occupant: null,
        hitRadius: def.hitRadius || 0.24,
        getWorldPos(outV) {
          const target = outV || new T.Vector3();
          const pNode = this.parentNode || root;
          pNode.updateMatrixWorld(true);
          target.copy(this.localPos).applyMatrix4(pNode.matrixWorld);
          return target;
        },
        getRootLocalPos(outV) {
          const target = this.getWorldPos(outV);
          root.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(root.matrixWorld).invert();
          target.applyMatrix4(invR);
          return target;
        },
        getBodyLocalPos(halfH, outV) {
          const target = outV || new T.Vector3();
          target.set(this.localPos.x, this.surfaceTopY + (halfH || 0), this.localPos.z);
          return target;
        },
        getRootBodyPos(halfH, outV) {
          const target = this.getBodyLocalPos(halfH, outV);
          const pNode = this.parentNode || root;
          pNode.updateMatrixWorld(true);
          target.applyMatrix4(pNode.matrixWorld);
          root.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(root.matrixWorld).invert();
          target.applyMatrix4(invR);
          return target;
        },
      };
      root.userData.fixedSlots.push(slotObj);

      if (def.initialItemKey && typeof HKP.buildById === 'function') {
        const entry = PLACEABLE_ITEM_TABLE.find((it) => it.key === def.initialItemKey);
        if (entry) {
          const holder = new T.Group();
          let res = null;
          try {
            res = HKP.buildById(entry.packId, entry.propId, holder, {
              variant: entry.variant,
              seed: def.seed || 701,
              weathering: tier >= 3 ? 0.90 : (tier === 2 ? 0.62 : 0.08),
            });
          } catch (_) {}
          if (res && res.root) {
            const meshRoot = res.root;
            if (meshRoot.userData) {
              delete meshRoot.userData.__tabletopPhysics;
            }
            // Option 2: True 1.0x scale (ZERO abnormal shrinking!), calibrate bottom exactly to y=0 inside holder
            meshRoot.updateMatrixWorld(true);
            const bb = new T.Box3().setFromObject(meshRoot);
            if (!bb.isEmpty()) {
              const c = bb.getCenter(new T.Vector3());
              meshRoot.position.set(-c.x, -bb.min.y, -c.z);
            }
            const sz = bb.isEmpty() ? new T.Vector3(0.08, 0.14, 0.08) : bb.getSize(new T.Vector3());
            // A2 strict headroom guard: skip spawning oversized items rather than shrinking them
            if (sz.y > clearH - 0.002) {
              if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.unregisterProp === 'function') {
                window.HKRuntime.lifecycle.unregisterProp(meshRoot);
              }
              continue;
            }
            const r = Math.max(0.028, Math.max(sz.x, sz.z) * 0.5);
            const h = Math.max(0.024, sz.y);
            const halfH = h * 0.5;
            // Unified SurfaceOccupancySolver check for initial spawn (0 wall clipping, 0 neighbor overlap, scale === 1.0)
            const _K = window.HKPhysicsKernel;
            const _solver = _K && _K.SurfaceOccupancySolver;
            if (_solver && typeof HKP.findSurfaceRegion === 'function') {
              const _slotW = slotObj.getWorldPos(new T.Vector3());
              const _reg = HKP.findSurfaceRegion(root, _slotW, slotObj.parentNode || root);
              if (_reg) {
                const _occ = typeof HKP.collectRegionOccupants === 'function'
                  ? HKP.collectRegionOccupants(sim, _reg, null, root)
                  : [];
                const _sol = _solver.solvePlacement(
                  _reg,
                  { w: sz.x, d: sz.z, h: sz.y, preferYaw: slotObj.localYaw || 0 },
                  { x: slotObj.localPos.x, z: slotObj.localPos.z },
                  _occ,
                  { allowContinuousYaw: !_reg.isEnclosed }
                );
                if (!_sol.ok) {
                  if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.unregisterProp === 'function') {
                    window.HKRuntime.lifecycle.unregisterProp(meshRoot);
                  }
                  continue;
                }
                slotObj.localPos.x = _sol.x;
                slotObj.localPos.z = _sol.z;
                slotObj.localYaw = _sol.yaw;
              }
            }
            const initLocalCenter = slotObj.getRootBodyPos(halfH, new T.Vector3());
            const bodyLocalInParent = slotObj.getBodyLocalPos(halfH, new T.Vector3());
            const shelvedSpec = {
              slotId: slotObj.id,
              slotRef: slotObj,
              parentNode: slotObj.parentNode,
              localPos: bodyLocalInParent,
              homePos: initLocalCenter.clone(),
              homeYaw: slotObj.localYaw,
              containerLabel: slotObj.label,
              requireDoorOpen: slotObj.requireOpenFn,
            };
            const body = sim.addBody(holder, {
              id: 'slot_item_' + slotObj.id,
              family: entry.propId,
              variant: entry.variant,
              label: def.itemLabel || entry.label,
              mass: entry.mass || 0.30,
              shape: (sz.y < Math.min(sz.x, sz.z) * 0.72) ? 'box' : 'cyl',
              flatBody: (sz.y < Math.min(sz.x, sz.z) * 0.72),
              radius: r,
              halfH: halfH,
              hx: sz.x * 0.5,
              hy: halfH,
              hz: sz.z * 0.5,
              x: initLocalCenter.x,
              y: initLocalCenter.y,
              z: initLocalCenter.z,
              yaw: slotObj.localYaw,
              canPickup: true,
              useKind: entry.useKind || 'drink',
              useAction: entry.useKind === 'eat' ? '品尝' : (entry.useKind === 'drink' ? '饮用' : (entry.useKind === 'read' ? '翻阅' : '使用')),
              fragileKind: entry.fragileKind || 'none',
              shelvedIn: shelvedSpec,
            });
            if (body) {
              // Option 2 post-addBody exact Box3 minY === surfaceTopY calibration (guarantees 0.00mm gap even for thin flat bodies!)
              const realHalfH = (body.meta && body.meta.halfH != null) ? body.meta.halfH : halfH;
              const exactCenterRoot = slotObj.getRootBodyPos(realHalfH, new T.Vector3());
              const exactCenterLocal = slotObj.getBodyLocalPos(realHalfH, new T.Vector3());
              body.pos.copy(exactCenterRoot);
              if (body.shelvedIn) {
                body.shelvedIn.localPos.copy(exactCenterLocal);
                if (body.shelvedIn.homePos) body.shelvedIn.homePos.copy(exactCenterRoot);
              }
              if (typeof sim._syncTransform === 'function') sim._syncTransform(body);
              if (body.pivot) {
                body.pivot.updateMatrixWorld(true);
                const surfW = slotObj.getWorldPos(new T.Vector3());
                const bbNow = new T.Box3().setFromObject(body.pivot);
                if (!bbNow.isEmpty() && Math.abs(bbNow.min.y - surfW.y) > 1e-4) {
                  meshRoot.position.y += (surfW.y - bbNow.min.y);
                }
              }
              if (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.AttachmentConstraint === 'function') {
                body.attachment = new window.HKPhysicsKernel.AttachmentConstraint({
                  mode: 'rigid_slot',
                  parentNode: slotObj.parentNode || null,
                  localPos: exactCenterLocal,
                  localYaw: slotObj.localYaw || 0,
                  requireOpenFn: slotObj.requireOpenFn,
                  slotRef: slotObj,
                });
              }
              slotObj.occupant = body;
              if (typeof HKP.inheritSubAssetColliders === 'function') {
                HKP.inheritSubAssetColliders(root, meshRoot, {
                  prefix: 'dyn_slot_' + slotObj.id,
                  isDynamicBody: true,
                  body,
                  packId: entry.packId,
                  propId: entry.propId,
                  variant: entry.variant,
                });
              }
            }
          }
        }
      }
    }
    return sim;
  }

  // A3: Register bookshelf's keyBookSpec as a standard [E] pickup/place-back static item (ZERO slider animation!)
  function _attachKeyBookStaticItem(root, sim) {
    const kb = root && root.userData && root.userData.keyBookSpec;
    if (!kb || !kb.mesh || !sim) return;
    if (!Array.isArray(root.userData.fixedSlots)) root.userData.fixedSlots = [];
    const holder = new T.Group();
    holder.add(kb.mesh);
    kb.mesh.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(kb.mesh);
    if (!bb.isEmpty()) {
      const c = bb.getCenter(new T.Vector3());
      kb.mesh.position.set(-c.x, -bb.min.y, -c.z);
    }
    const sz = bb.isEmpty() ? new T.Vector3(0.145, 0.205, 0.036) : bb.getSize(new T.Vector3());
    const halfH = sz.y * 0.5;
    const slotObj = {
      id: 'bs_keyBook_slot',
      label: '书架红皮手记位',
      category: 'shelf_cabinet',
      parentNode: null,
      surfaceTopY: kb.surfaceTopY,
      clearH: kb.clearH || 0.28,
      halfX: kb.halfX || 0.09,
      halfZ: kb.halfZ || 0.05,
      localPos: new T.Vector3(kb.x, kb.surfaceTopY, kb.z),
      localYaw: 0,
      requireOpenFn: () => true,
      occupant: null,
      hitRadius: 0.24,
      getWorldPos(outV) {
        const target = outV || new T.Vector3();
        root.updateMatrixWorld(true);
        return target.copy(this.localPos).applyMatrix4(root.matrixWorld);
      },
      getRootLocalPos(outV) { return (outV || new T.Vector3()).copy(this.localPos); },
      getBodyLocalPos(hh, outV) { return (outV || new T.Vector3()).set(this.localPos.x, this.surfaceTopY + (hh || 0), this.localPos.z); },
      getRootBodyPos(hh, outV) { return this.getBodyLocalPos(hh, outV); },
    };
    root.userData.fixedSlots.push(slotObj);
    const centerPos = slotObj.getRootBodyPos(halfH, new T.Vector3());
    const shelvedSpec = {
      slotId: slotObj.id,
      slotRef: slotObj,
      parentNode: null,
      localPos: centerPos.clone(),
      homePos: centerPos.clone(),
      homeYaw: 0,
      containerLabel: slotObj.label,
      requireDoorOpen: () => true,
    };
    const body = sim.addBody(holder, {
      id: 'slot_item_keyBook',
      family: 'debrisScatter',
      variant: 'bookStack',
      label: kb.label || '精装红皮手记',
      mass: 0.42,
      shape: 'box',
      radius: Math.max(sz.x, sz.z) * 0.5,
      halfH,
      hx: sz.x * 0.5,
      hy: halfH,
      hz: sz.z * 0.5,
      x: centerPos.x,
      y: centerPos.y,
      z: centerPos.z,
      yaw: 0,
      canPickup: true,
      useKind: 'read',
      useAction: '翻阅',
      fragileKind: 'none',
      shelvedIn: shelvedSpec,
    });
    if (body) {
      slotObj.occupant = body;
      if (body.pivot && Array.isArray(root.userData.colliders)) {
        root.userData.colliders.push({
          id: 'dyn_slot_keyBook',
          shape: 'obb', kind: 'solid',
          size: [sz.x, sz.y, sz.z],
          center: [0, 0, 0],
          node: body.pivot,
          isDynamicBody: true,
          _body: body,
        });
      }
    }
  }

  // Pushable heavy furniture controller (kotatsuLow, schoolDesk): smooth sliding, zero unwanted tip-over!
  function _attachPushableFurniture(root, opts) {
    if (!root || root.userData.__vehiclePhysics) return;
    const rig = new T.Group();
    rig.name = 'furniture_phys_rig';
    rig.rotation.order = 'YXZ';
    const origChildren = [...root.children];
    for (const ch of origChildren) rig.add(ch);
    root.add(rig);

    const cols = root.userData && root.userData.colliders;
    if (Array.isArray(cols)) {
      for (const c of cols) {
        if (!c.bindTo && !c.node) c.bindTo = rig;
      }
    }

    const mass = (opts && opts.mass) || 12.0;
    const label = (opts && opts.label) || '木桌';
    const sim = {
      label,
      mass,
      isFurniture: true,
      canTip: false,
      rollNode: rig,
      canGrabHandle: false,
      handleNode: null,
      grabbed: false,
      tipped: false,
      tilt: 0,
      tiltVel: 0,
      tiltAxisAngle: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      yawVel: 0,
      kickNoShuntT: 0,
      rightingAnim: null,
      getTotalMass() { return mass; },
      applyImpulse(dx, dz, strength, hitWorldPt, isKick) {
        const len = Math.hypot(dx, dz) || 1;
        const nx = dx / len, nz = dz / len;
        const scale = isKick ? 0.34 : 0.24;
        const cap = isKick ? 1.45 : 0.85;
        this.vx += nx * Math.min(cap, strength * scale);
        this.vz += nz * Math.min(cap, strength * scale);
        if (hitWorldPt && rig) {
          const wp = new T.Vector3();
          rig.getWorldPosition(wp);
          const rx = hitWorldPt.x - wp.x, rz = hitWorldPt.z - wp.z;
          const cross = rx * nz - rz * nx;
          this.yawVel += Math.max(-1.6, Math.min(1.6, cross * strength * 0.45));
        }
      },
      rightUp() { this.vx = 0; this.vz = 0; this.yawVel = 0; },
      resetAll() {
        this.vx = 0; this.vz = 0; this.yaw = 0; this.yawVel = 0;
        rig.position.set(0, 0, 0);
        rig.rotation.set(0, 0, 0, 'YXZ');
      },
      update(dt) {
        const _fid = (typeof window !== 'undefined' && window.__HIKARI_FRAME_ID) || 0;
        if (_fid && this.__hkLastTickFrame === _fid) return;
        if (_fid) this.__hkLastTickFrame = _fid;
        const cdt = Math.min(0.05, dt || 0.016);
        if (Math.abs(this.vx) < 1e-4 && Math.abs(this.vz) < 1e-4 && Math.abs(this.yawVel) < 1e-4) return;
        const damp = Math.exp(-5.8 * cdt);
        this.vx *= damp;
        this.vz *= damp;
        this.yawVel *= Math.exp(-7.2 * cdt);
        if (Math.hypot(this.vx, this.vz) < 0.008) { this.vx = 0; this.vz = 0; }
        if (Math.abs(this.yawVel) < 0.006) this.yawVel = 0;
        rig.position.x += this.vx * cdt;
        rig.position.z += this.vz * cdt;
        this.yaw += this.yawVel * cdt;
        _resolvePushableRig(root, rig, 0.50, this);
        rig.position.y = _localSurfaceY(root, rig.position.x, rig.position.z, rig.position.y);
        rig.rotation.set(0, this.yaw, 0, 'YXZ');
      },
    };
    root.userData.__vehiclePhysics = sim;
    const origUpd = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof origUpd === 'function') origUpd(dt, t, ctx);
      sim.update(dt);
    };
  }

  // Exact grounding snap to y = 0.000 (shifts direct children AND unbound static colliders together so [B] stays 1:1)
  function _groundRootFlush(root, skipGround) {
    if (!root || skipGround) return;
    root.updateMatrixWorld(true);
    const box = new T.Box3();
    root.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let vis = true;
      for (let p = o; p; p = p.parent) { if (!p.visible) { vis = false; break; } }
      if (!vis) return;
      box.expandByObject(o);
    });
    if (box.isEmpty()) return;
    const targetMinY = root.matrixWorld ? root.matrixWorld.elements[13] : (root.position ? root.position.y : 0);
    const dy = targetMinY - box.min.y;
    if (Math.abs(dy) <= 0.002) return;
    for (const ch of root.children) {
      if (ch.position) ch.position.y += dy;
    }
    const cols = root.userData && root.userData.colliders;
    if (Array.isArray(cols)) {
      for (const c of cols) {
        if (c.bindTo || c.node) continue; // Bound colliders follow shifted nodes automatically
        if (Array.isArray(c.center) && c.center.length >= 2) c.center[1] += dy;
        if (Array.isArray(c.a) && c.a.length >= 2) c.a[1] += dy;
        if (Array.isArray(c.b) && c.b.length >= 2) c.b[1] += dy;
        if (typeof c.yMin === 'number') c.yMin += dy;
        if (typeof c.yMax === 'number') c.yMax += dy;
      }
    }
    root.updateMatrixWorld(true);
    const prevUpdG = root.userData.update;
    let groundedOnce = false;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevUpdG === 'function') prevUpdG(dt, t, ctx);
      if (!groundedOnce) {
        groundedOnce = true;
        root.updateMatrixWorld(true);
        const vb = new T.Box3();
        root.traverse((o) => {
          if (!o.isMesh || !o.visible) return;
          let vis = true;
          for (let pp = o; pp; pp = pp.parent) { if (!pp.visible) { vis = false; break; } }
          if (!vis) return;
          vb.expandByObject(o);
        });
        if (!vb.isEmpty()) {
          const targetMinY = root.matrixWorld ? root.matrixWorld.elements[13] : (root.position ? root.position.y : 0);
          const dySnap = targetMinY - vb.min.y;
          if (Math.abs(dySnap) > 0.002) {
            root.position.y += dySnap;
            root.updateMatrixWorld(true);
          }
        }
      }
    };
  }

  // Lightweight tip-over / push controller for Pack 06 light seating (reuses v4.7 YXZ + anti-orbit + world-space tilted-OBB)
  function _attachChairPhysics(root, variant, label) {
    if (!root || root.userData.__vehiclePhysics) return;
    const rig = new T.Group();
    rig.name = 'chair_phys_rig';
    rig.rotation.order = 'YXZ';
    const origChildren = [...root.children];
    for (const ch of origChildren) rig.add(ch);
    root.add(rig);

    // Re-bind all static colliders to rig so [B] and world-space tilted-OBB follow tip-over 1:1
    const cols = root.userData && root.userData.colliders;
    if (Array.isArray(cols)) {
      for (const c of cols) {
        if (!c.bindTo && !c.node) c.bindTo = rig;
      }
    }

    const mass = variant === 'cafeStool' ? 4.2 : (variant === 'foldingChair' ? 3.8 : 5.5);
    const sideRestY = variant === 'cafeStool' ? 0.17 : 0.21;
    const sim = {
      label,
      mass,
      rollNode: rig,
      canGrabHandle: false,
      handleNode: null,
      grabbed: false,
      tipped: false,
      tilt: 0,
      tiltVel: 0,
      tiltAxisAngle: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      yawVel: 0,
      kickNoShuntT: 0,
      rightingAnim: null,
      getTotalMass() { return mass; },
      applyImpulse(dx, dz, strength, hitWorldPt, isKick) {
        if (this.rightingAnim) return;
        const len = Math.hypot(dx, dz) || 1;
        const nx = dx / len, nz = dz / len;
        if (isKick) {
          this.kickNoShuntT = 0.85;
          this.vx += nx * Math.min(1.6, strength * 0.42);
          this.vz += nz * Math.min(1.6, strength * 0.42);
          if (!this.tipped) {
            this.tiltAxisAngle = Math.atan2(nx, nz);
            this.tiltVel += 3.8;
          }
        } else {
          this.vx += nx * Math.min(0.9, strength * 0.28);
          this.vz += nz * Math.min(0.9, strength * 0.28);
        }
      },
      rightUp() {
        this.vx = 0; this.vz = 0; this.tiltVel = 0;
        this.tipped = false;
        this.rightingAnim = { t: 0, dur: 0.45, fromTilt: this.tilt, fromY: rig.position.y };
      },
      update(dt) {
        const _fid = (typeof window !== 'undefined' && window.__HIKARI_FRAME_ID) || 0;
        if (_fid && this.__hkLastTickFrame === _fid) return;
        if (_fid) this.__hkLastTickFrame = _fid;
        const cdt = Math.min(0.05, dt || 0.016);
        if (this.kickNoShuntT > 0) this.kickNoShuntT = Math.max(0, this.kickNoShuntT - cdt);
        if (this.rightingAnim) {
          const a = this.rightingAnim;
          a.t += cdt;
          const p = Math.min(1, a.t / a.dur);
          const e = 1 - Math.pow(1 - p, 3);
          this.tilt = a.fromTilt * (1 - e);
          const baseRightY = _localSurfaceY(root, rig.position.x, rig.position.z, rig.position.y);
          rig.position.y = baseRightY + a.fromY * (1 - e);
          if (p >= 1) {
            this.tilt = 0;
            rig.position.y = baseRightY;
            this.rightingAnim = null;
          }
        } else {
          if (Math.abs(this.tilt) > 0.02 || Math.abs(this.tiltVel) > 0.02) {
            const gTorque = this.tilt > 0.22 ? 9.5 * Math.sin(Math.min(1.48, this.tilt)) : -6.0 * this.tilt;
            this.tiltVel += gTorque * cdt;
            this.tiltVel *= Math.exp(-3.5 * cdt);
            this.tilt += this.tiltVel * cdt;
            if (this.tilt >= 1.48) {
              this.tilt = 1.48;
              this.tiltVel = 0;
              this.tipped = true;
            } else if (this.tilt <= 0) {
              this.tilt = 0;
              this.tiltVel = 0;
              this.tipped = false;
            }
          }
          const damp = Math.exp(-5.2 * cdt);
          this.vx *= damp;
          this.vz *= damp;
          if (Math.hypot(this.vx, this.vz) < 0.01) { this.vx = 0; this.vz = 0; }
          rig.position.x += this.vx * cdt;
          rig.position.z += this.vz * cdt;
          _resolvePushableRig(root, rig, 0.42, this);
          const tiltRatio = Math.min(1, Math.abs(this.tilt) / 1.48);
          const baseChairY = _localSurfaceY(root, rig.position.x, rig.position.z, rig.position.y);
          rig.position.y = baseChairY + tiltRatio * sideRestY;
        }
        rig.rotation.set(
          Math.cos(this.tiltAxisAngle) * this.tilt,
          this.yaw,
          -Math.sin(this.tiltAxisAngle) * this.tilt,
          'YXZ'
        );
      }
    };
    root.userData.__vehiclePhysics = sim;

    const origUpd = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof origUpd === 'function') origUpd(dt, t, ctx);
      sim.update(dt);
    };
  }

  // Helper to spawn a single-source Pack 01 item into TabletopPhysics on a shelf/cabinet
  function _addShelvedPack01Item(sim, root, itemSpec, shelfLabel, requireDoorOpenFn, tier) {
    if (!sim || typeof HKP.buildById !== 'function') return;
    const holder = new T.Group();
    let res = null;
    try {
      res = HKP.buildById('atomic_food_drink', itemSpec.propId, holder, {
        variant: itemSpec.variant,
        seed: itemSpec.seed || 101,
        weathering: tier >= 3 ? 0.92 : (tier === 2 ? 0.65 : 0.08),
      });
    } catch (e) { return; }
    if (!res || !res.root) return;
    const meshRoot = res.root;
    // Strip nested tabletop sim if Pack 01 combo builder attached one
    if (meshRoot.userData) {
      delete meshRoot.userData.__tabletopPhysics;
    }
    meshRoot.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(meshRoot);
    if (!bb.isEmpty()) {
      const c = bb.getCenter(new T.Vector3());
      meshRoot.position.set(-c.x, -bb.min.y, -c.z);
    }
    const sz = bb.isEmpty() ? new T.Vector3(0.08, 0.20, 0.08) : bb.getSize(new T.Vector3());
    const r = Math.max(0.032, Math.max(sz.x, sz.z) * 0.5);
    const h = Math.max(0.05, sz.y);

    const body = sim.addBody(holder, {
      family: itemSpec.propId,
      variant: itemSpec.variant,
      label: itemSpec.label,
      mass: itemSpec.mass || 0.45,
      shape: itemSpec.shape || 'cyl',
      radius: r,
      halfH: h * 0.5,
      hx: sz.x * 0.5,
      hy: h * 0.5,
      hz: sz.z * 0.5,
      x: itemSpec.x,
      y: itemSpec.y,
      z: itemSpec.z,
      yaw: itemSpec.yaw || 0,
      canPickup: true,
      useKind: itemSpec.useKind || 'drink',
      fragileKind: itemSpec.fragileKind || 'none',
      shelvedIn: {
        homePos: new T.Vector3(itemSpec.x, itemSpec.y, itemSpec.z),
        homeYaw: itemSpec.yaw || 0,
        containerLabel: shelfLabel,
        requireDoorOpen: requireDoorOpenFn,
      },
    });
    if (body && typeof HKP.inheritSubAssetColliders === 'function') {
      HKP.inheritSubAssetColliders(root, meshRoot, {
        prefix: 'dyn_' + itemSpec.variant + '_' + Math.round(itemSpec.x * 100),
        isDynamicBody: true,
        body,
        packId: 'atomic_food_drink',
        propId: itemSpec.propId,
        variant: itemSpec.variant,
      });
    }
  }

  // Helper to attach a downward-only interior cabinet SpotLight routed to __hkSpotPool (05 v1.5 §3.4)
  function _attachPooledCabinetSpot(root, pos, tgt, colorHex, maxInten, tier, getEnabledFn) {
    const sl = new T.SpotLight(colorHex, 0, 2.8, Math.PI * 0.40, 0.90, 2.0);
    sl.position.set(pos[0], pos[1], pos[2]);
    sl.castShadow = true;
    const tObj = new T.Object3D();
    tObj.position.set(tgt[0], tgt[1], tgt[2]);
    root.add(tObj);
    sl.target = tObj;
    sl.userData.__maxI = maxInten;
    root.add(sl);
    root.userData.__hkPoolLights = [];

    const origUpd = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof origUpd === 'function') origUpd(dt, t, ctx);
      const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
      const enabled = typeof getEnabledFn === 'function' ? !!getEnabledFn() : true;
      if (tier >= 3 || !enabled) {
        sl.intensity = 0;
      } else if (tier === 2) {
        const drop = (Math.sin((t || 0) * 0.85) > 0.94) ? 0.38 : 1.0;
        sl.intensity = maxInten * (0.25 + nm * 0.55) * drop;
      } else {
        sl.intensity = maxInten * (0.18 + nm * 0.82);
      }
    };
    return sl;
  }

  // ==================== PACK 06 POST-BUILD UPGRADE HOOK ====================
  if (typeof HKP.buildById === 'function') {
    const prevBuildById = HKP.buildById;
    HKP.buildById = function (packId, propId, parent, opts = {}) {
      const res = prevBuildById.call(this, packId, propId, parent, opts);
      if (packId !== 'interior_furnishings' || !res || !res.root) return res;

      const root = res.root;
      const variant = opts.variant || 'default';
      const tier = _getTier(root, opts);

      // 0) Lift idle hidden dust/music note motes in oldPiano from y=0 to keyboard height so Box3 grounding never lifts the piano +0.014m
      if (propId === 'oldPiano') {
        root.traverse((o) => {
          if (o.isMesh && o.visible === false && Math.abs(o.position.y) < 0.005) {
            o.position.y = 0.72;
          }
        });
      }

      // 1) Grounding flush snap (skip ceiling pendantLamp & wall wallClock)
      const skipGround = (propId === 'retroAppliances' && (variant === 'pendantLamp' || variant === 'wallClock'));
      _groundRootFlush(root, skipGround);

      // 2) Family 1: tablesAndDesks (pushable kotatsuLow/schoolDesk + fixed-slot workBench drawers + shopCounter full storage & bell)
      if (propId === 'tablesAndDesks') {
        if (Array.isArray(root.userData.interactables)) {
          for (const it of root.userData.interactables) {
            it.requireDirectHit = true;
          }
        }
        if (variant === 'kotatsuLow') {
          if (Array.isArray(root.userData.colliders)) {
            for (const c of root.userData.colliders) {
              if (c.id === 'kotatsu_top') c.climbable = true;
            }
          }
          _attachPushableFurniture(root, { mass: 11.5, label: '和室矮木桌' });
        } else if (variant === 'schoolDesk') {
          _attachPushableFurniture(root, { mass: 12.0, label: '教室课桌' });
        } else if (Array.isArray(root.userData.placementSlots) && root.userData.placementSlots.length > 0) {
          _setupFixedSlotContainer(root, root.userData.placementSlots, tier);
        }
      }

      // 3) Family 2: seating (T0/T1 smooth sit, T2/T3 block, ALL light chairs including foldingChair & pianoStool use unified _attachChairPhysics: push/bump/kick/tip-over/right-up, ZERO teleport!)
      if (propId === 'seating') {
        const specs = {
          woodChair:    { label: '坐上木椅',     seatEyeH: 1.06, maxX: 0.08, seatZ: 0.02, standZ: 0.56, isBackless: false, light: true },
          foldingChair: { label: '坐上折叠椅',   seatEyeH: 1.05, maxX: 0.08, seatZ: 0.02, standZ: 0.56, isBackless: false, light: true },
          cafeStool:    { label: '坐上吧台高凳', seatEyeH: 1.24, maxX: 0.04, seatZ: 0.00, standZ: 0.52, isBackless: true,  light: true },
          schoolChair:  { label: '坐上课桌椅',   seatEyeH: 1.04, maxX: 0.08, seatZ: 0.02, standZ: 0.56, isBackless: false, light: true },
          retroSofa:    { label: '坐上卡座沙发', seatEyeH: 1.06, maxX: 0.40, seatZ: 0.04, standZ: 0.68, isBackless: false, light: false },
          pianoStool:   { label: '坐上钢琴凳',   seatEyeH: 1.05, maxX: 0.14, seatZ: 0.00, standZ: 0.54, isBackless: true,  light: true },
        };
        const sp = specs[variant] || specs.woodChair;
        root.userData.seatSpec = sp;

        if (sp.light && variant !== 'foldingChair') {
          _attachChairPhysics(root, variant, sp.label.replace('坐上', ''));
        }

        // foldingChair 100% 复用 umbrella 同源手持折叠逻辑（TabletopPhysics + __syncFoldingChairState）：
        // 仅在拿在手里时按 [U] 折叠/展开，[E] 拿起/放回，[G] 抛掷，彻底移除独立原地折叠与「扶正」逻辑！
        if (variant === 'foldingChair' && window.HK && typeof window.HK.TabletopPhysics === 'function') {
          const setFoldFn = root.userData.setFoldProgress;
          const origChildren = [...root.children];
          const fcHolder = new T.Group();
          fcHolder.name = 'folding_chair_holder';
          for (const ch of origChildren) { ch.scale.multiplyScalar(0.76); fcHolder.add(ch); }

          const fcSim = new window.HK.TabletopPhysics(root, { tableTopY: 0, tableHalfX: 4.5, tableHalfZ: 4.5 });
          fcSim.allowFallbackInteract = false;
          root.userData.__tabletopPhysics = fcSim;

          fcHolder.updateMatrixWorld(true);
          const bb0 = new T.Box3().setFromObject(fcHolder);
          const sz0 = bb0.isEmpty() ? new T.Vector3(0.36, 0.66, 0.36) : bb0.getSize(new T.Vector3());
          const holderW = new T.Vector3().setFromMatrixPosition(fcHolder.matrixWorld);
          const c0 = bb0.isEmpty() ? new T.Vector3(holderW.x, holderW.y + sz0.y * 0.5, holderW.z) : bb0.getCenter(new T.Vector3());
          const dx0 = holderW.x - c0.x, dy0 = holderW.y - bb0.min.y, dz0 = holderW.z - c0.z;
          for (const ch of fcHolder.children) {
            ch.position.x += dx0;
            ch.position.y += dy0;
            ch.position.z += dz0;
          }

          const fcBody = fcSim.addBody(fcHolder, {
            id: 'folding_chair_body',
            family: 'seating',
            variant: 'foldingChair',
            label: '昭和折叠椅',
            mass: 2.8,
            shape: 'box',
            radius: Math.max(sz0.x, sz0.z) * 0.5,
            halfH: sz0.y * 0.5,
            hx: sz0.x * 0.5,
            hy: sz0.y * 0.5,
            hz: sz0.z * 0.5,
            x: 0,
            y: sz0.y * 0.5,
            z: 0,
            yaw: 0,
            canPickup: true,
            maxUses: 9999,
            useKind: 'toggle_fold',
            useAction: '折叠 / 展开',
            fragileKind: 'none',
          });
          if (fcBody) {
            root.userData.foldingChairBody = fcBody;
            fcBody.mesh.userData.__fcFolded = false;
            fcBody.mesh.userData.__syncFoldingChairState = function (body, isHeld) {
              const folded = !!body.mesh.userData.__fcFolded;
              root.userData.__fcFolded = folded;
              body.flatBody = folded;
              body.canStandUp = !folded;
              if (typeof setFoldFn === 'function') setFoldFn(folded ? 1 : 0);
              if (isHeld) {
                fcHolder.rotation.set(0, 0, 0);
                fcHolder.position.set(0, -sz0.y * 0.5, 0);
              } else if (folded) {
                const _ma = (root.userData.__fcHingeMeta && root.userData.__fcHingeMeta.mainAng) || -0.47634;
                const savedX = body.pos.x, savedZ = body.pos.z, savedYaw = body.yaw;
                body.pos.set(0, 0, 0); body.yaw = 0; body.tilt = 0; body.tiltVel = 0;
                if (typeof fcSim._syncTransform === 'function') fcSim._syncTransform(body);
                fcHolder.rotation.set(-(Math.PI * 0.5 + _ma), 0, 0);
                fcHolder.position.set(0, 0, 0);
                if (body.pivot) body.pivot.updateMatrixWorld(true);
                const fbb = new T.Box3().setFromObject(fcHolder);
                const fh = fbb.isEmpty() ? 0.08 : Math.max(0.04, fbb.max.y - fbb.min.y);
                body.meta.halfH = fh * 0.5;
                body.meta.halfX = fbb.isEmpty() ? 0.18 : (fbb.max.x - fbb.min.x) * 0.5;
                body.meta.halfZ = fbb.isEmpty() ? 0.34 : (fbb.max.z - fbb.min.z) * 0.5;
                const fc = fbb.isEmpty() ? new T.Vector3() : fbb.getCenter(new T.Vector3());
                fcHolder.position.set(-fc.x, -fbb.min.y - body.meta.halfH, -fc.z);
                body.pos.set(savedX, body.meta.halfH, savedZ);
                body.yaw = savedYaw;
              } else {
                fcHolder.rotation.set(0, 0, 0);
                fcHolder.position.set(0, -sz0.y * 0.5, 0);
                body.meta.halfH = sz0.y * 0.5;
                body.meta.halfX = sz0.x * 0.5;
                body.meta.halfZ = sz0.z * 0.5;
                body.pos.y = body.meta.halfH;
                body.tilt = 0; body.tiltVel = 0;
              }
              if (typeof fcSim._syncTransform === 'function') fcSim._syncTransform(body);
            };
            // 严格遵守 00_GLOBAL_SPEC / 04_SPECIAL_INTERACTION_SPEC：保留全部 13+ 组铰链分体精确碰撞体，严禁单一巨型粗盒覆盖！
            if (Array.isArray(root.userData.colliders) && root.userData.colliders.length > 0) {
              for (const c of root.userData.colliders) {
                c.isDynamicBody = true;
                c._body = fcBody;
              }
            }
            fcBody.mesh.userData.__syncFoldingChairState(fcBody, false);
          }
          const prevFCU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevFCU === 'function') prevFCU(dt, t, ctx);
            fcSim.update(dt);
          };
        }
      }

      // 4) Family 3: shelvingAndStorage (strict per-door direct hit + unified geometry-exported placementSlots + A3 keyBook pickup)
      if (propId === 'shelvingAndStorage') {
        const interList = root.userData.interactables || [];
        for (const it of interList) {
          if (variant === 'cabinet' || variant === 'lockerUnit' || variant === 'shopCounter') it.requireDirectHit = true;
        }
        let sim = null;
        if (Array.isArray(root.userData.placementSlots) && root.userData.placementSlots.length > 0) {
          sim = _setupFixedSlotContainer(root, root.userData.placementSlots, tier);
        }
        if (root.userData.keyBookSpec) {
          if (!sim && window.HK && typeof window.HK.TabletopPhysics === 'function') {
            sim = _setupFixedSlotContainer(root, [], tier);
          }
          if (sim) _attachKeyBookStaticItem(root, sim);
        }
      }

      // 5) Family 4: retroAppliances (05 v1.5 §3.4 __hkSpotPool + caps + Mode A quickButtons)
      if (propId === 'retroAppliances') {
        const ei = root.userData.electronicInteract;
        const btnMap = {
          woodRadio:      [{ label: '📻 开关 / 调频收音机', tag: 'power' }],
          bankerLamp:     [{ label: '💡 拉绳开关银行灯', tag: 'power' }],
          wallClock:      [{ label: '🕰️ 拨动钟摆 / 校时', tag: 'power' }],
          pendantLamp:    [{ label: '💡 墙壁开关 / 晃动吊灯', tag: 'power' }],
          crtTV:          [{ label: '📺 开关电源 / 拍打修屏', tag: 'power' }],
          deskFan:        [{ label: '🌀 切换风速 / 摇头', tag: 'power' }],
          rotaryPhone:    [{ label: '☎️ 拿起 / 拨号 / 挂机', tag: 'power' }],
          keroseneHeater: [{ label: '🔥 点火旋钮开关', tag: 'power' }],
        };
        if (ei && (!ei.quickButtons || ei.quickButtons.length === 0) && btnMap[variant]) {
          ei.quickButtons = btnMap[variant];
        }
        if (variant === 'rotaryPhone' && Array.isArray(root.userData.interactables)) {
          for (const it of root.userData.interactables) it.requireDirectHit = true;
        }

        // Convert keroseneHeater PointLight -> shielded SpotLight before routing to __hkSpotPool
        const lightCap = {
          bankerLamp: 2.4,
          pendantLamp: 2.4,
          keroseneHeater: 1.6,
          crtTV: 1.4,
          woodRadio: 1.2,
        }[variant] || 1.8;

        const trackedSpots = [];
        const strayPoints = [];
        root.traverse((o) => {
          if (o.isSpotLight) {
            o.castShadow = true;
            o.penumbra = Math.max(0.85, o.penumbra || 0.85);
            o.decay = Math.max(2.0, o.decay || 2.0);
            trackedSpots.push(o);
          } else if (o.isPointLight) {
            strayPoints.push(o);
          }
        });
        if (variant === 'keroseneHeater' && strayPoints.length > 0) {
          const pl = strayPoints[0];
          const sl = new T.SpotLight(pl.color ? pl.color.getHex() : 0xff7b28, 0, 2.8, Math.PI * 0.44, 0.90, 2.0);
          sl.position.set(0, 0.34, 0.08);
          sl.castShadow = true;
          const tObj = new T.Object3D();
          tObj.position.set(0, 0.0, 0.55);
          root.add(tObj);
          sl.target = tObj;
          root.add(sl);
          trackedSpots.push(sl);
          sl.userData.__mirrorPoint = pl;
        }

        root.userData.__hkPoolLights = [];

        // Enforce 05 v1.5 §3.4 intensity & emissive caps every frame
        const prevU = root.userData.update;
        root.userData.update = function (dt, t, ctx) {
          if (typeof prevU === 'function') prevU(dt, t, ctx);
          const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
          for (const sl of trackedSpots) {
            if (sl.userData.__mirrorPoint) {
              sl.intensity = sl.userData.__mirrorPoint.intensity || 0;
            }
            if (tier >= 3) {
              sl.intensity = 0;
            } else {
              const dayScale = (variant === 'bankerLamp' || variant === 'pendantLamp') ? (nm < 0.2 ? 0.16 : 1.0) : 1.0;
              sl.intensity = Math.min(lightCap * dayScale, Math.max(0, sl.intensity));
            }
          }
          if (variant === 'crtTV') {
            root.traverse((o) => {
              if (o.isMesh && o.material && o.material.emissive && o.material.emissiveIntensity > 0) {
                o.material.emissiveIntensity = tier >= 3 ? 0 : Math.min(0.65, o.material.emissiveIntensity);
              }
            });
          } else if (tier >= 3) {
            root.traverse((o) => {
              if (o.isMesh && o.material && o.material.emissive && o.material.emissiveIntensity > 0) {
                o.material.emissiveIntensity = 0;
              }
            });
          }
        };
      }

      // 6) Family 5: oldPiano (part-specific interactTag on lid vs keys)
      if (propId === 'oldPiano') {
        const lidNode = root.getObjectByName('lid') || root.getObjectByName('lidPivot');
        const keysNode = root.getObjectByName('keys');
        if (lidNode) lidNode.traverse((o) => { o.userData.interactTag = 'lid'; });
        if (keysNode) keysNode.traverse((o) => { o.userData.interactTag = 'play'; });

        // 独立可推动/可踢翻/可入座钢琴凳物理控制器（不带动钢琴本体，且与钢琴本体碰撞防穿模！）
        const ps = root.userData.pianoStoolSpec;
        if (ps && ps.stoolRoot && !root.userData.__vehiclePhysics) {
          const rig = ps.stoolRoot;
          const mass = 5.2;
          const sideRestY = 0.168;
          const sim = {
            label: '钢琴凳',
            mass,
            rollNode: rig,
            canGrabHandle: false,
            handleNode: null,
            grabbed: false,
            tipped: !!ps.initTipped,
            tilt: ps.initTipped ? 1.48 : 0,
            tiltVel: 0,
            tiltAxisAngle: 0,
            vx: 0,
            vz: 0,
            yaw: ps.initYaw || 0,
            yawVel: 0,
            kickNoShuntT: 0,
            rightingAnim: null,
            getTotalMass() { return mass; },
            applyImpulse(dx, dz, strength, hitWorldPt, isKick) {
              if (this.rightingAnim) return;
              const len = Math.hypot(dx, dz) || 1;
              const nx = dx / len, nz = dz / len;
              if (isKick) {
                this.kickNoShuntT = 0.85;
                this.vx += nx * Math.min(1.6, strength * 0.42);
                this.vz += nz * Math.min(1.6, strength * 0.42);
                if (!this.tipped) {
                  this.tiltAxisAngle = Math.atan2(nx, nz);
                  this.tiltVel += 3.6;
                }
              } else {
                this.vx += nx * Math.min(0.95, strength * 0.30);
                this.vz += nz * Math.min(0.95, strength * 0.30);
              }
            },
            rightUp() {
              this.vx = 0; this.vz = 0; this.tiltVel = 0;
              this.tipped = false;
              if (ps.stoolTilt) { ps.stoolTilt.rotation.x = 0; ps.stoolTilt.position.set(0, 0, 0); }
              this.rightingAnim = { t: 0, dur: 0.42, fromTilt: this.tilt, fromY: rig.position.y };
            },
            update(dt) {
              const cdt = Math.min(0.05, dt || 0.016);
              if (this.kickNoShuntT > 0) this.kickNoShuntT = Math.max(0, this.kickNoShuntT - cdt);
              if (this.rightingAnim) {
                const a = this.rightingAnim;
                a.t += cdt;
                const p = Math.min(1, a.t / a.dur);
                const e = 1 - Math.pow(1 - p, 3);
                this.tilt = a.fromTilt * (1 - e);
                rig.position.y = a.fromY * (1 - e);
                if (p >= 1) { this.tilt = 0; rig.position.y = 0; this.rightingAnim = null; }
              } else {
                if (Math.abs(this.tilt) > 0.02 || Math.abs(this.tiltVel) > 0.02) {
                  const gTorque = this.tilt > 0.22 ? 9.5 * Math.sin(Math.min(1.48, this.tilt)) : -6.0 * this.tilt;
                  this.tiltVel += gTorque * cdt;
                  this.tiltVel *= Math.exp(-3.5 * cdt);
                  this.tilt += this.tiltVel * cdt;
                  if (this.tilt >= 1.48) { this.tilt = 1.48; this.tiltVel = 0; this.tipped = true; }
                  else if (this.tilt <= 0) { this.tilt = 0; this.tiltVel = 0; this.tipped = false; }
                }
                const damp = Math.exp(-5.0 * cdt);
                this.vx *= damp;
                this.vz *= damp;
                this.yawVel *= damp;
                if (Math.hypot(this.vx, this.vz) < 0.004) { this.vx = 0; this.vz = 0; }
                let nx = rig.position.x + this.vx * cdt;
                let nz = rig.position.z + this.vz * cdt;
                if (nx > -0.94 && nx < 0.94 && nz > -0.62 && nz < 0.52) {
                  const pushZ = 0.52 - nz;
                  const pushXL = Math.abs(nx - (-0.94));
                  const pushXR = Math.abs(0.94 - nx);
                  if (pushZ <= pushXL && pushZ <= pushXR) { nz = 0.52; if (this.vz < 0) this.vz *= -0.25; }
                  else if (pushXL < pushXR) { nx = -0.94; if (this.vx > 0) this.vx *= -0.25; }
                  else { nx = 0.94; if (this.vx < 0) this.vx *= -0.25; }
                }
                rig.position.x = Math.max(-2.6, Math.min(2.6, nx));
                rig.position.z = Math.max(-2.6, Math.min(2.6, nz));
                this.yaw += this.yawVel * cdt;
                rig.position.y = Math.sin(this.tilt) * sideRestY;
              }
              rig.rotation.set(0, this.yaw, 0);
              if (!ps.initTipped || !this.tipped) {
                rig.rotation.z = -Math.sin(this.tiltAxisAngle - this.yaw) * this.tilt;
                rig.rotation.x =  Math.cos(this.tiltAxisAngle - this.yaw) * this.tilt;
              }
            },
          };
          root.userData.__vehiclePhysics = sim;
          root.userData.seatSpec = { label: '坐上钢琴凳', seatEyeH: 1.05, maxX: 0.14, seatZ: 0.00, standZ: 0.54, isBackless: true, light: true };
          const prevPU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevPU === 'function') prevPU(dt, t, ctx);
            sim.update(dt);
          };
        }
      }

      // 7) Family 6: chestFreezer (shelvedIn items gated by left/right sliding glass lids + pooled interior light)
      if (propId === 'chestFreezer') {
        const lidLG = root.getObjectByName('lidLeft');
        const lidRG = root.getObjectByName('lidRight');
        if (lidLG) lidLG.traverse((o) => { o.userData.interactTag = 'left'; });
        if (lidRG) lidRG.traverse((o) => { o.userData.interactTag = 'right'; });
        const cfEl = root.userData.electronic || root.userData.electronicInteract;
        if (cfEl) cfEl.requireDirectTag = true;

        _attachPooledCabinetSpot(
          root, [0, 0.72, 0], [0, 0.12, 0], 0xd8f0ff, 1.8, tier,
          () => (typeof root.userData.isFreezerPowerOn === 'function' ? root.userData.isFreezerPowerOn() : true)
        );

        if (Array.isArray(root.userData.placementSlots) && root.userData.placementSlots.length > 0) {
          _setupFixedSlotContainer(root, root.userData.placementSlots, tier);
        }
      }

      // 8) Family 7: cafeShowcase (hollow glass cabinet + canonical slideDoor interactable + ergonomic light switch + shelvedIn desserts)
      if (propId === 'cafeShowcase') {
        const slideDoorNode = root.userData.slideDoorNode || (Array.isArray(root.userData.colliders) && (root.userData.colliders.find((c) => c.id === 'cs_slide_door') || {}).node) || null;
        if (slideDoorNode) slideDoorNode.traverse((o) => { o.userData.interactTag = 'door'; });
        const csEl = root.userData.electronic || root.userData.electronicInteract;
        if (csEl) csEl.requireDirectTag = true;
        // Mount ergonomic rear brass/bakelite light toggle switch at reachable height (y=0.44, z=-0.242) with canonical collider!
        let swToggleRef = null;
        if (!root.getObjectByName('cs_light_switch')) {
          const swG = new T.Group();
          swG.name = 'cs_light_switch';
          swG.position.set(-0.34, 0.44, -0.242);
          const swPlate = new T.Mesh(new T.BoxGeometry(0.082, 0.082, 0.022), new T.MeshToonMaterial({ color: 0xb8964e }));
          const swToggle = new T.Mesh(new T.BoxGeometry(0.024, 0.036, 0.028), new T.MeshToonMaterial({ color: 0x262422 }));
          swToggle.position.set(0, 0, -0.014);
          swToggleRef = swToggle;
          swG.add(swPlate, swToggle);
          swG.traverse((o) => { o.userData.interactTag = 'light'; });
          root.add(swG);
          if (Array.isArray(root.userData.colliders)) {
            root.userData.colliders.push({ id: 'cs_light_switch', kind: 'solid', shape: 'obb', center: [0, 0, 0], size: [0.086, 0.086, 0.034], node: swG });
          }
        }

        _attachPooledCabinetSpot(root, [0, 0.50, 0], [0, 0.14, 0], 0xffe8c2, 1.8, tier, () => {
          const isOn = !!(csEl && csEl.lightOn !== false && tier < 3);
          if (swToggleRef) swToggleRef.rotation.x = isOn ? -0.38 : 0.38;
          return isOn;
        });

        if (window.HK && typeof window.HK.TabletopPhysics === 'function' && !root.userData.__tabletopPhysics) {
          // Hide lower-shelf static duplicates AND detach upper-shelf parfait cups so ALL 5 items in cafeShowcase are live pickable TabletopPhysics bodies!
          const desG = root.getObjectByName('desserts');
          const upperCups = [];
          if (desG) {
            const kids = desG.children.slice();
            for (const ch of kids) {
              const cb = new T.Box3().setFromObject(ch);
              if (cb.isEmpty()) continue;
              if (cb.min.y < 0.24) {
                ch.visible = false;
              } else {
                const ctr = cb.getCenter(new T.Vector3());
                upperCups.push({ mesh: ch, x: ctr.x, z: ctr.z, label: ctr.x > 0 ? '哈密瓜奶油苏打' : '特调冰咖啡浮冰' });
              }
            }
          }
          // Remove ALL old static pickup colliders from cafeShowcase (replaced by live TabletopPhysics dynamic colliders!)
          if (Array.isArray(root.userData.colliders)) {
            root.userData.colliders = root.userData.colliders.filter((c) => !(c && c.tag === 'pickup'));
          }
          // 强制后玻璃推拉门仅在准星直接命中移动后的门实体时才可交互，严禁对空位误触发！
          for (const it of (root.userData.interactables || [])) {
            it.requireDirectHit = true;
          }
          const isBackDoorOpen = () => {
            const dIt = (root.userData.interactables || []).find((x) => x.type === 'slide');
            if (dIt) return (dIt.value || 0) > 0.25;
            return !slideDoorNode || slideDoorNode.position.x < 0.05;
          };
          // 蛋糕展示柜下层 3 格（BASE_TOP=0.112）+ 上层 2 杯（SHELF_Y+0.004=0.281）全部接入 fixedSlots 与可拾取物理！
          const csSlots = [
            { id: 'cs_low_L', label: '甜品柜下层左位', category: 'display_case', x: -0.25, surfaceTopY: 0.112, z: 0.09, yaw: 0.04,  clearH: 0.36, halfX: 0.11, halfZ: 0.10, requireOpenFn: isBackDoorOpen, initialItemKey: 'cafeDessertSet:pudding',   seed: 631 },
            { id: 'cs_low_C', label: '甜品柜下层中位', category: 'display_case', x:  0.00, surfaceTopY: 0.112, z: 0.09, yaw: 0.00,  clearH: 0.36, halfX: 0.11, halfZ: 0.10, requireOpenFn: isBackDoorOpen, initialItemKey: 'cafeDessertSet:shortcake', seed: 632 },
            { id: 'cs_low_R', label: '甜品柜下层右位', category: 'display_case', x:  0.25, surfaceTopY: 0.112, z: 0.09, yaw: -0.04, clearH: 0.36, halfX: 0.11, halfZ: 0.10, requireOpenFn: isBackDoorOpen, initialItemKey: 'cafeDessertSet:toast',     seed: 633 },
          ];
          root.userData.placementSlots = csSlots;
          const csSim = _setupFixedSlotContainer(root, csSlots, tier);
          if (csSim && upperCups.length > 0) {
            const UP_TOP_Y = 0.281;
            upperCups.forEach((uc, idx) => {
              if (uc.mesh.parent) uc.mesh.parent.remove(uc.mesh);
              const holder = new T.Group();
              holder.add(uc.mesh);
              uc.mesh.position.set(0, 0, 0);
              uc.mesh.updateMatrixWorld(true);
              const bb = new T.Box3().setFromObject(uc.mesh);
              if (!bb.isEmpty()) {
                const c = bb.getCenter(new T.Vector3());
                uc.mesh.position.set(-c.x, -bb.min.y, -c.z);
              }
              const sz = bb.isEmpty() ? new T.Vector3(0.09, 0.13, 0.09) : bb.getSize(new T.Vector3());
              const halfH = Math.max(0.03, sz.y * 0.5);
              const slotObj = {
                id: 'cs_up_' + idx,
                label: idx === 0 ? '甜品柜上层左位' : '甜品柜上层右位',
                category: 'display_case',
                parentNode: null,
                surfaceTopY: UP_TOP_Y,
                clearH: 0.22,
                halfX: 0.11, halfZ: 0.08,
                localPos: new T.Vector3(uc.x, UP_TOP_Y, uc.z),
                localYaw: 0,
                requireOpenFn: isBackDoorOpen,
                occupant: null,
                hitRadius: 0.22,
                getWorldPos(outV) { root.updateMatrixWorld(true); return (outV || new T.Vector3()).copy(this.localPos).applyMatrix4(root.matrixWorld); },
                getRootLocalPos(outV) { return (outV || new T.Vector3()).copy(this.localPos); },
                getBodyLocalPos(hh, outV) { return (outV || new T.Vector3()).set(this.localPos.x, this.surfaceTopY + (hh || 0), this.localPos.z); },
                getRootBodyPos(hh, outV) { return this.getBodyLocalPos(hh, outV); },
              };
              root.userData.fixedSlots.push(slotObj);
              const cPos = slotObj.getRootBodyPos(halfH, new T.Vector3());
              const body = csSim.addBody(holder, {
                id: 'slot_item_cs_up_' + idx,
                family: 'cafeDessertSet',
                variant: idx === 0 ? 'icedCoffee' : 'melonSoda',
                label: uc.label,
                mass: 0.30,
                shape: 'cyl',
                radius: Math.max(0.036, Math.max(sz.x, sz.z) * 0.5),
                halfH,
                hx: sz.x * 0.5, hy: halfH, hz: sz.z * 0.5,
                x: cPos.x, y: cPos.y, z: cPos.z,
                yaw: 0,
                canPickup: true,
                useKind: 'drink',
                useAction: '饮用',
                fragileKind: 'glass',
                shelvedIn: {
                  slotId: slotObj.id,
                  slotRef: slotObj,
                  parentNode: null,
                  localPos: cPos.clone(),
                  homePos: cPos.clone(),
                  homeYaw: 0,
                  containerLabel: slotObj.label,
                  requireDoorOpen: isBackDoorOpen,
                },
              });
              if (body) {
                const realHalfH = (body.meta && body.meta.halfH != null) ? body.meta.halfH : halfH;
                const ec = slotObj.getRootBodyPos(realHalfH, new T.Vector3());
                body.pos.copy(ec);
                if (body.shelvedIn) { body.shelvedIn.localPos.copy(ec); body.shelvedIn.homePos.copy(ec); }
                if (typeof csSim._syncTransform === 'function') csSim._syncTransform(body);
                if (body.pivot) {
                  body.pivot.updateMatrixWorld(true);
                  const surfW = slotObj.getWorldPos(new T.Vector3());
                  const bbNow = new T.Box3().setFromObject(body.pivot);
                  if (!bbNow.isEmpty() && Math.abs(bbNow.min.y - surfW.y) > 1e-4) uc.mesh.position.y += (surfW.y - bbNow.min.y);
                }
                slotObj.occupant = body;
                if (body.pivot && Array.isArray(root.userData.colliders)) {
                  root.userData.colliders.push({ id: 'dyn_slot_cs_up_' + idx, kind: 'solid', shape: 'obb', size: [sz.x, sz.y, sz.z], center: [0, 0, 0], node: body.pivot, isDynamicBody: true, _body: body });
                }
              }
            });
          }
        }
      }

      return res;
    };
  }
})();

// ==================== PACKS 07–12 UNIFIED FP, COLLIDER, PHYSICS & LIGHTING MODULE (v5.0) ====================
// Covers industrial_infra (07), park_playground (08), shrine_heritage (09),
// station_campus (10), water_facilities (11), composite_assemblies (12).
(function () {
  const T = window.THREE;
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  // Global fix: HKP.attachElectronicFX originally only called spec.onTrigger and ignored spec.onInteract(hitCtx),
  // causing parkSwing / stoneLantern / emaRack / paHornSpeaker buttons & [E] interactions to do nothing!
  if (typeof HKP.attachElectronicFX === 'function' && !HKP.__attachElectronicFXPatched) {
    HKP.__attachElectronicFXPatched = true;
    const _origAttachFX = HKP.attachElectronicFX;
    HKP.attachElectronicFX = function patchedAttachElectronicFX(root, spec) {
      const api = _origAttachFX.call(this, root, spec);
      if (api && spec) {
        if (Array.isArray(spec.quickButtons) && !api.quickButtons) {
          api.quickButtons = spec.quickButtons;
        }
        const _origTrig = api.trigger;
        api.trigger = function (hitCtx) {
          const ctx = (typeof hitCtx === 'string') ? { tag: hitCtx } : (hitCtx || {});
          const prevStatus = this.statusText;
          if (_origTrig) _origTrig.call(this, ctx);
          if (typeof spec.onInteract === 'function') {
            try { spec.onInteract(ctx, this); } catch (_e) {}
            if (this.statusText === prevStatus || (this.statusText && this.statusText.includes('待机'))) {
              this.state = 'active';
              const tag = ctx.tag || '';
              if (spec.id === 'parkSwing') {
                this.statusText = tag === 'rightSwing' ? '右秋千单摆摆动中' : '左秋千单摆摆动中';
              } else if (spec.id === 'stoneLantern') {
                this.statusText = (this.clickCount % 2 === 1) ? '火袋烛火已点亮' : '火袋烛火已熄灭';
              } else if (spec.id === 'emaRack') {
                this.statusText = '穿堂风拂过 · 绘马木牌摇曳';
              } else if (spec.id && spec.id.toLowerCase().includes('horn')) {
                this.statusText = tag === 'controlBox' ? '检修箱受击振动 · 信号检测' : '防灾广播号角声波播报中';
              } else {
                const qb = (this.quickButtons || []).find((b) => b.tag === tag);
                this.statusText = qb ? `已触发：${qb.label.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '')}` : `${this.label || '交互'}已激活`;
              }
            }
          }
          return { state: this.state, statusText: this.statusText, audioHint: this.audioHint, clickCount: this.clickCount };
        };
      }
      return api;
    };
  }

  const TARGET_PACKS = new Set([
    'industrial_infra',
    'park_playground',
    'shrine_heritage',
    'station_campus',
    'water_facilities',
    'composite_assemblies',
  ]);

  function _getTier(root, opts) {
    const w = (opts && opts.weathering != null) ? opts.weathering : (root && root.userData && root.userData.weathering != null ? root.userData.weathering : 0);
    if (typeof HKP.getWearTier === 'function') return HKP.getWearTier(w);
    return w < 0.25 ? 0 : (w < 0.55 ? 1 : (w < 0.83 ? 2 : 3));
  }

  // Visible-mesh grounding snap (overrides Studio setFromObject hidden-FX lift on first update frame)
  function _groundVisibleFlush(root, skip) {
    if (!root || skip) return;
    const prevU = root.userData.update;
    let done = false;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevU === 'function') prevU(dt, t, ctx);
      if (!done) {
        done = true;
        root.updateMatrixWorld(true);
        const vb = new T.Box3();
        root.traverse((o) => {
          if (!o.isMesh || !o.visible) return;
          let vis = true;
          for (let p = o; p; p = p.parent) { if (!p.visible) { vis = false; break; } }
          if (!vis) return;
          vb.expandByObject(o);
        });
        if (!vb.isEmpty()) {
          const targetMinY = root.matrixWorld ? root.matrixWorld.elements[13] : (root.position ? root.position.y : 0);
          const dySnap = targetMinY - vb.min.y;
          if (Math.abs(dySnap) > 0.002) {
            root.position.y += dySnap;
            root.updateMatrixWorld(true);
          }
        }
      }
    };
  }

  // Helper: attach pooled SpotLight routed via __hkSpotPool (zero shader recompile, castShadow=true)
  function _attachPooledSpot(root, pos, tgt, colorHex, maxI, tier, getEnabledFn) {
    const sl = new T.SpotLight(colorHex, 0, 3.6, Math.PI * 0.42, 0.90, 2.0);
    sl.position.set(pos[0], pos[1], pos[2]);
    sl.castShadow = true;
    const tObj = new T.Object3D();
    tObj.position.set(tgt[0], tgt[1], tgt[2]);
    root.add(tObj);
    sl.target = tObj;
    root.add(sl);
    root.userData.__hkPoolLights = [];
    const prevU = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevU === 'function') prevU(dt, t, ctx);
      const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
      const on = typeof getEnabledFn === 'function' ? !!getEnabledFn() : true;
      if (tier >= 3 || !on) {
        sl.intensity = 0;
      } else if (tier === 2) {
        const drop = (Math.sin((t || 0) * 0.9) > 0.93) ? 0.35 : 1.0;
        sl.intensity = maxI * Math.max(0, (nm - 0.15) / 0.85) * 0.72 * drop;
      } else {
        const flicker = 0.94 + 0.06 * Math.sin((t || 0) * 6.5);
        sl.intensity = maxI * Math.max(0, (nm - 0.15) / 0.85) * flicker;
      }
    };
    return sl;
  }

  // Helper: attach v4.7 YXZ anti-orbit tip-over physics (used by workBarrier; cableReel is fixed static)
  function _attachMovableRigid(root, cfg) {
    if (!root || root.userData.__vehiclePhysics) return;
    const rig = new T.Group();
    rig.name = cfg.rigName || 'movable_rig';
    rig.rotation.order = 'YXZ';
    const origChildren = [...root.children];
    for (const ch of origChildren) rig.add(ch);
    root.add(rig);

    const cols = root.userData && root.userData.colliders;
    if (Array.isArray(cols)) {
      for (const c of cols) {
        if (!c.bindTo && !c.node) c.bindTo = rig;
      }
    }

    const sim = {
      label: cfg.label,
      mass: cfg.mass || 12,
      rollNode: rig,
      canGrabHandle: false,
      handleNode: null,
      grabbed: false,
      tipped: false,
      tilt: 0,
      tiltVel: 0,
      tiltAxisAngle: 0,
      rollAng: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      kickNoShuntT: 0,
      rightingAnim: null,
      getTotalMass() { return this.mass; },
      applyImpulse(dx, dz, strength, hitWorldPt, isKick) {
        if (this.rightingAnim) return;
        const len = Math.hypot(dx, dz) || 1;
        const nx = dx / len, nz = dz / len;
        if (cfg.mode === 'roll') {
          // CableReel: roll strictly along flange travel direction (local Z), zero slip!
          const fwdZ = nz >= 0 ? 1 : -1;
          const speed = Math.min(2.2, (isKick ? 0.65 : 0.35) * strength);
          this.vz += fwdZ * speed;
          if (isKick) this.kickNoShuntT = 0.65;
          return;
        }
        // Tip-over mode (workBarrier)
        if (isKick) {
          this.kickNoShuntT = 0.85;
          this.vx += nx * Math.min(1.4, strength * 0.35);
          this.vz += nz * Math.min(1.4, strength * 0.35);
          if (!this.tipped) {
            this.tiltAxisAngle = Math.atan2(nx, nz);
            this.tiltVel += 3.6;
          }
        } else {
          this.vx += nx * Math.min(0.8, strength * 0.25);
          this.vz += nz * Math.min(0.8, strength * 0.25);
        }
      },
      rightUp() {
        this.vx = 0; this.vz = 0; this.tiltVel = 0;
        this.tipped = false;
        this.rightingAnim = { t: 0, dur: 0.45, fromTilt: this.tilt, fromY: rig.position.y };
      },
      update(dt) {
        const _fid = (typeof window !== 'undefined' && window.__HIKARI_FRAME_ID) || 0;
        if (_fid && this.__hkLastTickFrame === _fid) return;
        if (_fid) this.__hkLastTickFrame = _fid;
        const cdt = Math.min(0.05, dt || 0.016);
        if (this.kickNoShuntT > 0) this.kickNoShuntT = Math.max(0, this.kickNoShuntT - cdt);
        if (cfg.mode === 'roll') {
          const damp = Math.exp(-1.8 * cdt);
          this.vz *= damp;
          if (Math.abs(this.vz) < 0.008) this.vz = 0;
          const dz = this.vz * cdt;
          rig.position.z = Math.max(-2.6, Math.min(2.6, rig.position.z + dz));
          const R = cfg.radius || 0.56;
          this.rollAng += dz / R;
          // Rotate wheel around its axle center (y = R)
          rig.position.y = R - Math.cos(this.rollAng) * 0; // keep grounded
          // Roll inner children around axle at y = R
          for (const ch of rig.children) {
            if (!ch.userData.__axleWrapped) {
              ch.userData.__axleWrapped = true;
              ch.userData.__origY = ch.position.y;
            }
          }
          // Apply pure axle roll via rig.rotation.x around pivot y=R by offsetting rig.position
          rig.rotation.set(this.rollAng, 0, 0, 'YXZ');
          rig.position.y = R * (1 - Math.cos(this.rollAng));
          return;
        }
        if (this.rightingAnim) {
          const a = this.rightingAnim;
          a.t += cdt;
          const p = Math.min(1, a.t / a.dur);
          const e = 1 - Math.pow(1 - p, 3);
          this.tilt = a.fromTilt * (1 - e);
          rig.position.y = a.fromY * (1 - e);
          if (p >= 1) { this.tilt = 0; rig.position.y = 0; this.rightingAnim = null; }
        } else {
          if (Math.abs(this.tilt) > 0.02 || Math.abs(this.tiltVel) > 0.02) {
            const gT = this.tilt > 0.22 ? 9.0 * Math.sin(Math.min(1.48, this.tilt)) : -6.0 * this.tilt;
            this.tiltVel += gT * cdt;
            this.tiltVel *= Math.exp(-3.4 * cdt);
            this.tilt += this.tiltVel * cdt;
            if (this.tilt >= 1.48) { this.tilt = 1.48; this.tiltVel = 0; this.tipped = true; }
            else if (this.tilt <= 0) { this.tilt = 0; this.tiltVel = 0; this.tipped = false; }
          }
          const damp = Math.exp(-5.0 * cdt);
          this.vx *= damp; this.vz *= damp;
          if (Math.hypot(this.vx, this.vz) < 0.01) { this.vx = 0; this.vz = 0; }
          rig.position.x = Math.max(-2.6, Math.min(2.6, rig.position.x + this.vx * cdt));
          rig.position.z = Math.max(-2.6, Math.min(2.6, rig.position.z + this.vz * cdt));
          rig.position.y = (Math.min(1, Math.abs(this.tilt) / 1.48)) * (cfg.sideRestY || 0.24);
        }
        rig.rotation.set(
          Math.cos(this.tiltAxisAngle) * this.tilt,
          this.yaw,
          -Math.sin(this.tiltAxisAngle) * this.tilt,
          'YXZ'
        );
      }
    };
    root.userData.__vehiclePhysics = sim;
    const prevU = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevU === 'function') prevU(dt, t, ctx);
      sim.update(dt);
    };
  }

  // Helper: spawn single-source Pack 01 item into TabletopPhysics (used by Pack 12 cellar & washbasin)
  function _addLoosePack01Item(sim, root, spec, tier) {
    if (!sim || typeof HKP.buildById !== 'function') return;
    const holder = new T.Group();
    let res = null;
    try {
      res = HKP.buildById('atomic_food_drink', spec.propId, holder, {
        variant: spec.variant,
        seed: spec.seed || 701,
        weathering: tier >= 3 ? 0.90 : 0.10,
      });
    } catch (e) { return; }
    if (!res || !res.root) return;
    const mr = res.root;
    if (mr.userData) { delete mr.userData.__tabletopPhysics; }
    mr.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(mr);
    if (!bb.isEmpty()) {
      const c = bb.getCenter(new T.Vector3());
      mr.position.set(-c.x, -bb.min.y, -c.z);
    }
    const sz = bb.isEmpty() ? new T.Vector3(0.08, 0.22, 0.08) : bb.getSize(new T.Vector3());
    const r = Math.max(0.032, Math.max(sz.x, sz.z) * 0.5);
    const h = Math.max(0.05, sz.y);
    const body = sim.addBody(holder, {
      label: spec.label,
      mass: spec.mass || 0.45,
      shape: spec.shape || 'cyl',
      radius: r,
      halfH: h * 0.5,
      hx: sz.x * 0.5,
      hy: h * 0.5,
      hz: sz.z * 0.5,
      x: spec.x,
      y: spec.y + h * 0.5,
      z: spec.z,
      canPickup: true,
      useKind: spec.useKind || 'drink',
      fragileKind: spec.fragileKind || 'none',
      shelvedIn: spec.shelvedIn || null,
    });
    if (body && typeof HKP.inheritSubAssetColliders === 'function') {
      HKP.inheritSubAssetColliders(root, mr, {
        prefix: 'dyn_p12_' + spec.variant + '_' + Math.round(spec.x * 100),
        isDynamicBody: true,
        body,
        packId: 'atomic_food_drink',
        propId: spec.propId,
        variant: spec.variant,
      });
    }
  }

  // ==================== PACKS 07–12 POST-BUILD UPGRADE HOOK ====================
  if (typeof HKP.buildById === 'function') {
    const prevBuildById = HKP.buildById;
    HKP.buildById = function (packId, propId, parent, opts = {}) {
      const res = prevBuildById.call(this, packId, propId, parent, opts);
      if (!TARGET_PACKS.has(packId) || !res || !res.root) return res;

      const root = res.root;
      const variant = opts.variant || 'default';
      const tier = _getTier(root, opts);

      // Global visible-mesh grounding flush (skip wall-mounted props: wallMeterBox, ac wallBracket, drainPipeSet, wallHorn)
      const isWallMount = (
        (propId === 'pipesAndValves' && variant === 'wallMeterBox') ||
        (propId === 'acOutdoorUnit' && variant === 'wallBracket') ||
        (propId === 'wallUtilities' && variant === 'drainPipeSet') ||
        (propId === 'paHornSpeaker' && variant === 'wallHorn')
      );
      _groundVisibleFlush(root, isWallMount);

      // ==================== PACK 07: industrial_infra ====================
      if (packId === 'industrial_infra') {
        if (propId === 'concretePipes') {
          root.scale.setScalar(1.44);
          root.updateMatrixWorld(true);
          // Bottom invert is walkable (climbable); trim 45-deg lower/upper diagonal chord lengths slightly so world-space AABB of tilted OBBs does not pinch the 1.06m bore narrower than player radius (0.28m).
          if (Array.isArray(root.userData.colliders)) {
            for (const c of root.userData.colliders) {
              if (!c.center) continue;
              if (c.center[1] < -0.20) {
                if (Math.abs(c.center[0]) < 0.08) {
                  c.kind = 'climbable';
                  c.climbable = true;
                } else if (c.size) {
                  c.size = [c.size[0], c.size[1] * 0.35, c.size[2]];
                }
              } else if (c.center[1] > 0.20 && Math.abs(c.center[0]) > 0.10 && c.size) {
                c.size = [c.size[0], c.size[1] * 0.35, c.size[2]];
              }
            }
          }
        }
        if (propId === 'concretePipes' && variant === 'pyramid3' && Array.isArray(root.userData.colliders)) {
          // Make lower/top pipe shoulder arcs climbable so player can climb onto pyramid3
          for (const c of root.userData.colliders) {
            if (c.id && (c.id.includes('_wall_1') || c.id.includes('_wall_2') || c.id.includes('_wall_3'))) {
              c.climbable = true;
            }
          }
        }
        if (propId === 'pipesAndValves') {
          const inter = root.userData.interactables || [];
          const doorIt = inter.find((x) => x.id === 'door');
          for (const it of inter) {
            it.requireDirectHit = true;
            if (it.id === 'mainSwitch' && doorIt) {
              it.requireParentOpen = () => (doorIt.value || 0) > 0.35;
            }
          }
          const ei = root.userData.electronicInteract;
          if (ei && (!ei.quickButtons || ei.quickButtons.length === 0)) {
            if (variant === 'breakerBox') ei.quickButtons = [{ label: '⚡ 主断路器合闸测试', tag: 'power' }];
            else if (variant === 'wallMeterBox') ei.quickButtons = [{ label: '🔧 敲击表箱 / 感应铝盘', tag: 'tap' }];
          }
        }
        if (propId === 'acOutdoorUnit') {
          const ei = root.userData.electronicInteract;
          if (ei && (!ei.quickButtons || ei.quickButtons.length === 0)) {
            ei.quickButtons = [{ label: '🌀 启停空调外机 / 拍打', tag: 'power' }];
          }
        }
        if (propId === 'wallUtilities' && !root.userData.electronicInteract) {
          if (variant === 'propaneTwin') {
            let valveOpen = false;
            let valveAnim = 0;
            root.userData.electronicInteract = {
              id: 'propaneTwin', label: '煤气钢瓶减压阀', title: '煤气钢瓶减压阀',
              clickCount: 0,
              statusText: '阀门关闭',
              quickButtons: [{ label: '🔧 开关顶部减压阀', tag: 'valve' }],
              trigger() {
                this.clickCount = (this.clickCount || 0) + 1;
                valveOpen = !valveOpen;
                this.statusText = valveOpen ? '减压阀已开启（顶部旋钮与双罐手轮已转动）' : '减压阀已安全关闭';
              },
              reset() { this.clickCount = 0; valveOpen = false; valveAnim = 0; this.statusText = '阀门关闭'; },
              onReset() { this.reset(); },
            };
            const prevLpgU = root.userData.update;
            root.userData.update = function (dt, t, ctx) {
              if (typeof prevLpgU === 'function') prevLpgU(dt, t, ctx);
              const cdt = Math.min(0.05, dt || 0.016);
              const target = valveOpen ? 1 : 0;
              valveAnim += (target - valveAnim) * Math.min(1, cdt * 9.0);
              const knob = root.getObjectByName('lpg_reg_knob');
              if (knob) knob.rotation.y = valveAnim * 0.95;
              const wL = root.getObjectByName('lpg_wheel_L');
              const wR = root.getObjectByName('lpg_wheel_R');
              if (wL) wL.rotation.y = valveAnim * 2.4;
              if (wR) wR.rotation.y = -valveAnim * 2.4;
            };
          } else if (variant === 'rooftopVent') {
            let boost = 0;
            root.userData.electronicInteract = {
              id: 'rooftopVent', label: '屋顶涡轮排烟风帽', title: '屋顶涡轮排烟风帽',
              clickCount: 0,
              statusText: '随风自然旋转中',
              quickButtons: [{ label: '🌀 拨动涡轮风帽加速', tag: 'spin' }],
              trigger() { this.clickCount = (this.clickCount || 0) + 1; boost = 6.5; this.statusText = '涡轮风帽高速空转中…'; },
              reset() { this.clickCount = 0; boost = 0; this.statusText = '随风自然旋转中'; },
              onReset() { this.reset(); },
            };
            const prevU = root.userData.update;
            root.userData.update = function (dt, t, ctx) {
              if (typeof prevU === 'function') prevU(dt, t, ctx);
              const cdt = Math.min(0.05, dt || 0.016);
              if (boost > 0) boost = Math.max(0, boost - cdt * 2.2);
              const vent = root.getObjectByName('rv_turbine');
              if (vent && vent.rotation) vent.rotation.y += (1.2 + boost) * cdt;
            };
          } else if (variant === 'drainPipeSet') {
            let rainTest = false;
            root.userData.electronicInteract = {
              id: 'drainPipeSet', label: '外墙落水管', title: '外墙落水管',
              clickCount: 0,
              statusText: '干燥待机（雨天自动排水）',
              quickButtons: [{ label: '💧 试测落水管排水', tag: 'drain' }],
              trigger() {
                this.clickCount = (this.clickCount || 0) + 1;
                rainTest = !rainTest;
                this.statusText = rainTest ? '底弯头正在连续滴水排水…' : '已停止排水测试';
              },
              reset() { this.clickCount = 0; rainTest = false; this.statusText = '干燥待机（雨天自动排水）'; },
              onReset() { this.reset(); },
            };
          }
        }
        if (propId === 'utilityPole' && !root.userData.electronicInteract) {
          const initPoleStatus = tier >= 2 ? '绝缘瓷瓶老化（偶有轻微电流嗡鸣）' : '配电线路运行平稳';
          root.userData.electronicInteract = {
            id: 'utilityPole', label: '柱上变压器 / 接地检视', title: '柱上变压器 / 接地检视',
            clickCount: 0,
            statusText: initPoleStatus,
            quickButtons: [{ label: '⚡ 检视柱上变压器状态', tag: 'inspect' }],
            trigger() {
              this.clickCount = (this.clickCount || 0) + 1;
              this.statusText = tier >= 3 ? '⚡ 废土断电：引线垂落无电压' : (tier === 2 ? '⚡ 变压器发出间歇电流嗡鸣与微火花' : '⚡ 6.6kV 配电运行正常');
            },
            reset() { this.clickCount = 0; this.statusText = initPoleStatus; },
            onReset() { this.reset(); },
          };
        }
        if (propId === 'railAndWorkYard') {
          if (variant === 'toolBox') {
            _attachMovableRigid(root, { label: '工务工具箱', mass: 5.5, mode: 'tip', sideRestY: 0.14, rigName: 'toolBox_rig' });
            const vSim = root.userData.__vehiclePhysics;
            const isUpright = () => (!vSim || (!vSim.tipped && Math.abs(vSim.tilt || 0) < 0.35));
            const inter = root.userData.interactables || [];
            const lidIt = inter.find((x) => x.id === 'lid');
            if (lidIt) {
              lidIt.requireDirectHit = true;
              lidIt.requireUpright = isUpright;
              if (lidIt.node) {
                lidIt.node.userData = lidIt.node.userData || {};
                lidIt.node.userData.fpInteractable = lidIt;
              }
              const _origSetVal = lidIt.setValue.bind(lidIt);
              lidIt.setValue = function (v) {
                if (v > 0.05 && !isUpright()) return; // 必须扶正才能开盖！
                _origSetVal(v);
              };
            }
            const tbSpec = root.userData.toolBoxSpec;
            if (tbSpec && Array.isArray(tbSpec.tools) && window.HK && typeof window.HK.TabletopPhysics === 'function') {
              let sim = root.userData.__tabletopPhysics;
              if (!sim) {
                sim = new window.HK.TabletopPhysics(root, { tableTopY: 0, tableHalfX: 2.0, tableHalfZ: 2.0 });
                sim.allowFallbackInteract = true;
                root.userData.__tabletopPhysics = sim;
                const prevTBU = root.userData.update;
                root.userData.update = function (dt, t, ctx) {
                  if (typeof prevTBU === 'function') prevTBU(dt, t, ctx);
                  sim.update(dt);
                };
              }
              const rigNode = root.getObjectByName('toolBox_rig') || root;
              if (!Array.isArray(root.userData.fixedSlots)) root.userData.fixedSlots = [];
              for (const td of tbSpec.tools) {
                if (!td.mesh) continue;
                if (td.mesh.parent) td.mesh.parent.remove(td.mesh);
                const holder = new T.Group();
                holder.add(td.mesh);
                td.mesh.position.set(0, 0, 0);
                td.mesh.rotation.set(0, 0, 0);
                td.mesh.updateMatrixWorld(true);
                const bb = new T.Box3().setFromObject(td.mesh);
                if (!bb.isEmpty()) {
                  const c = bb.getCenter(new T.Vector3());
                  td.mesh.position.set(-c.x, -bb.min.y, -c.z);
                }
                const sz = bb.isEmpty() ? new T.Vector3(0.12, 0.03, 0.06) : bb.getSize(new T.Vector3());
                const halfH = Math.max(0.015, sz.y * 0.5);
                const slotObj = {
                  id: 'tb_slot_' + td.id,
                  label: '工具箱内-' + td.label,
                  category: 'workbench_drawer',
                  isPortableSlot: true,
                  parentNode: rigNode,
                  surfaceTopY: td.surfaceTopY,
                  clearH: tbSpec.clearH || 0.16,
                  halfX: 0.12, halfZ: 0.10,
                  localPos: new T.Vector3(td.x, td.surfaceTopY, td.z),
                  localYaw: 0,
                  requireOpenFn: () => isUpright() && (!lidIt || (lidIt.value || 0) > 0.35),
                  occupant: null,
                  hitRadius: 0.22,
                  getWorldPos(outV) {
                    const target = outV || new T.Vector3();
                    rigNode.updateMatrixWorld(true);
                    return target.copy(this.localPos).applyMatrix4(rigNode.matrixWorld);
                  },
                  getRootLocalPos(outV) {
                    const target = this.getWorldPos(outV);
                    root.updateMatrixWorld(true);
                    return target.applyMatrix4(new T.Matrix4().copy(root.matrixWorld).invert());
                  },
                  getBodyLocalPos(hh, outV) { return (outV || new T.Vector3()).set(this.localPos.x, this.surfaceTopY + (hh || 0), this.localPos.z); },
                  getRootBodyPos(hh, outV) {
                    const target = this.getBodyLocalPos(hh, outV);
                    rigNode.updateMatrixWorld(true);
                    target.applyMatrix4(rigNode.matrixWorld);
                    root.updateMatrixWorld(true);
                    return target.applyMatrix4(new T.Matrix4().copy(root.matrixWorld).invert());
                  },
                };
                root.userData.fixedSlots.push(slotObj);
                const initCenter = slotObj.getRootBodyPos(halfH, new T.Vector3());
                const body = sim.addBody(holder, {
                  id: 'tb_tool_' + td.id,
                  family: 'railAndWorkYard',
                  variant: td.id,
                  label: td.label,
                  mass: td.mass || 0.40,
                  shape: 'box',
                  radius: Math.max(sz.x, sz.z) * 0.5,
                  halfH,
                  hx: sz.x * 0.5, hy: halfH, hz: sz.z * 0.5,
                  x: initCenter.x, y: initCenter.y, z: initCenter.z,
                  yaw: 0,
                  canPickup: true,
                  useKind: 'none',
                  useAction: '',
                  fragileKind: 'none',
                  shelvedIn: {
                    slotId: slotObj.id,
                    slotRef: slotObj,
                    parentNode: rigNode,
                    localPos: slotObj.getBodyLocalPos(halfH, new T.Vector3()),
                    homePos: initCenter.clone(),
                    homeYaw: 0,
                    containerLabel: '工具箱内',
                    requireDoorOpen: slotObj.requireOpenFn,
                    isPortableDocked: true,
                  },
                });
                if (body) {
                  const realHalfH = (body.meta && body.meta.halfH != null) ? body.meta.halfH : halfH;
                  body.pos.copy(slotObj.getRootBodyPos(realHalfH, new T.Vector3()));
                  if (body.shelvedIn) body.shelvedIn.localPos.copy(slotObj.getBodyLocalPos(realHalfH, new T.Vector3()));
                  if (typeof sim._syncTransform === 'function') sim._syncTransform(body);
                  if (body.pivot) {
                    body.pivot.updateMatrixWorld(true);
                    const surfW = slotObj.getWorldPos(new T.Vector3());
                    const bbNow = new T.Box3().setFromObject(body.pivot);
                    if (!bbNow.isEmpty() && Math.abs(bbNow.min.y - surfW.y) > 1e-4) {
                      td.mesh.position.y += (surfW.y - bbNow.min.y);
                    }
                  }
                  slotObj.occupant = body;
                  if (body.pivot && Array.isArray(root.userData.colliders)) {
                    root.userData.colliders = root.userData.colliders.filter((c) => c.id !== ('tool_' + td.id));
                    const tbColRef = {
                      id: 'dyn_tb_' + td.id,
                      kind: 'solid',
                      shape: 'obb',
                      size: [sz.x, sz.y, sz.z],
                      center: [0, 0, 0],
                      node: body.pivot,
                      isDynamicBody: true,
                      disabled: true,
                      _body: body,
                    };
                    body._colliderRef = tbColRef;
                    root.userData.colliders.push(tbColRef);
                  }
                }
              }
            }
          } else if (variant === 'woodSleeper' && Array.isArray(root.userData.colliders)) {
            for (const c of root.userData.colliders) c.climbable = true;
          } else if (variant === 'cableReel') {
            // 电缆木线盘底部有双侧防滚木楔固定，为纯静态不可滚动资产（不挂载滚动刚体）
          } else if (variant === 'workBarrier') {
            _attachMovableRigid(root, { label: 'A字施工围挡', mass: 9.5, mode: 'tip', sideRestY: 0.24, rigName: 'workBarrier_rig' });
          }
        }
      }

      // ==================== PACK 08: park_playground ====================
      if (packId === 'park_playground') {
        if (propId === 'parkSlide' && Array.isArray(root.userData.colliders)) {
          // [Slice 3] buildParkSlide authors exact climbable deck/chute/landing + solid guardrails/rails;
          // preserve explicit kinds and only mirror the climbable flag on authored climbable colliders.
          for (const c of root.userData.colliders) {
            if (!c) continue;
            if (c.kind === 'climbable') c.climbable = true;
            else if (!c.kind && (c.size || c.half || c.type === 'obb' || c.type === 'box')) c.climbable = true;
          }
        }
      }

      // ==================== PACK 09: shrine_heritage ====================
      if (packId === 'shrine_heritage') {
        if (propId === 'stoneLantern') {
          let lanternLit = tier <= 2;
          const ei = root.userData.electronicInteract;
          if (ei && typeof ei.trigger === 'function') {
            const origTrig = ei.trigger.bind(ei);
            ei.trigger = function (ctx) {
              if (tier <= 2) lanternLit = !lanternLit;
              return origTrig(ctx);
            };
          }
          _attachPooledSpot(root, [0, 1.30, 0], [0, 0.0, 0], 0xffcc77, 1.8, tier, () => lanternLit);
        }
      }

      // ==================== PACK 10: station_campus ====================
      if (packId === 'station_campus') {
        if (propId === 'schoolClockTower') {
          // Soft dial night backlight (<= 0.55 emissive, off in T3) per 05 v1.5 §3.4
          const dialMats = [];
          root.traverse((o) => {
            if (o.isMesh && o.material && (o.name.toLowerCase().includes('dial') || o.name.toLowerCase().includes('face') || (o.position && o.position.y > 2.8 && o.geometry && o.geometry.type === 'CylinderGeometry'))) {
              const m = o.material;
              if (m && m.color && (m.color.r + m.color.g + m.color.b) > 1.8) {
                if (!m.emissive) m.emissive = new T.Color(0xffe8b8);
                else m.emissive.setHex(0xffe8b8);
                dialMats.push(m);
              }
            }
          });
          const prevU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevU === 'function') prevU(dt, t, ctx);
            const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
            const em = tier >= 3 ? 0 : Math.min(0.55, 0.52 * nm);
            for (const m of dialMats) m.emissiveIntensity = em;
          };
        }
        if (propId === 'stationGateAndTicket' && variant === 'ticketGate') {
          // Sync telescoping gate leaf colliders with actual openRatio so closed aisle blocks & open aisle passes cleanly
          const flapCols = (root.userData.colliders || []).filter((c) => {
            return c.kind === 'door' || (c.id && String(c.id).startsWith('gate_flap_'));
          });
          const prevU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevU === 'function') prevU(dt, t, ctx);
            const isOpen = (root.userData.__gateOpenRatio || 0) > 0.60;
            for (const fc of flapCols) {
              fc.disabled = isOpen;
            }
          };
        }
        if (propId === 'trainControlDesk') {
          // Soft dashboard indicator night emissive (<= 0.65, off in T3)
          const indMats = [];
          root.traverse((o) => {
            if (o.isMesh && o.material && o.material.emissive) {
              indMats.push(o.material);
            }
          });
          const prevU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevU === 'function') prevU(dt, t, ctx);
            const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
            for (const m of indMats) {
              if (tier >= 3) m.emissiveIntensity = 0;
              else if (m.emissiveIntensity > 0.01) m.emissiveIntensity = Math.min(0.65, m.emissiveIntensity * (0.6 + 0.4 * nm));
            }
          };
        }
      }

      // ==================== PACK 11: water_facilities ====================
      if (packId === 'water_facilities') {
        if (propId === 'waterPumpWell') {
          // Fix buggy [object Object] interactTag -> clean string 'pump' / 'rock'
          root.traverse((o) => {
            if (o.userData && o.userData.interactTag && typeof o.userData.interactTag !== 'string') {
              o.userData.interactTag = 'pump';
            }
          });
        }
        if (propId === 'woodenRowboat' && Array.isArray(root.userData.colliders)) {
          // Allow stepping onto bottom floorboards & thwarts inside the hollow boat hull
          for (const c of root.userData.colliders) {
            if (c.size && c.size[1] <= 0.12) c.climbable = true;
          }
        }
      }

      // ==================== PACK 12: composite_assemblies ====================
      if (packId === 'composite_assemblies') {
        if (propId === 'cellarBarrelStack') {
          // Mark low burlap sacks climbable + add live single-source Pack 01 bottles via TabletopPhysics
          if (Array.isArray(root.userData.colliders)) {
            for (const c of root.userData.colliders) {
              if (c.size && c.size[1] <= 0.40) c.climbable = true;
            }
          }
          if (window.HK && typeof window.HK.TabletopPhysics === 'function' && !root.userData.__tabletopPhysics) {
            const sim = new window.HK.TabletopPhysics(root, { tableTopY: 0, tableHalfX: 2.6, tableHalfZ: 2.6 });
            sim.allowFallbackInteract = true;
            root.userData.__tabletopPhysics = sim;
            _addLoosePack01Item(sim, root, { propId: 'bottlesAndCans', variant: 'sakeBottle', label: '酒窖清酒瓶', x: 0.72, y: 0.0, z: 0.65, mass: 0.92, useKind: 'drink', fragileKind: 'glass_bottle', seed: 1201 }, tier);
            _addLoosePack01Item(sim, root, { propId: 'bottlesAndCans', variant: 'ramuneBottle', label: '酒窖波子汽水', x: 0.90, y: 0.0, z: 0.58, mass: 0.38, useKind: 'drink', fragileKind: 'glass_bottle', seed: 1202 }, tier);
            const prevU = root.userData.update;
            root.userData.update = function (dt, t, ctx) {
              if (typeof prevU === 'function') prevU(dt, t, ctx);
              sim.update(dt);
            };
          }
        }
        if (propId === 'schoolWashbasin') {
          // Add live single-source drink cup / bottle on the washbasin deck via TabletopPhysics
          if (window.HK && typeof window.HK.TabletopPhysics === 'function' && !root.userData.__tabletopPhysics) {
            const sim = new window.HK.TabletopPhysics(root, { tableTopY: 0, tableHalfX: 2.6, tableHalfZ: 2.6 });
            sim.allowFallbackInteract = true;
            root.userData.__tabletopPhysics = sim;
            _addLoosePack01Item(sim, root, { propId: 'bottlesAndCans', variant: 'milkBottle', label: '洗手台牛乳瓶', x: 0.22, y: 0.78, z: -0.95, mass: 0.35, useKind: 'drink', fragileKind: 'glass_bottle', seed: 1211, shelvedIn: { homePos: new T.Vector3(0.22, 0.78, -0.95), homeYaw: 0, containerLabel: '洗手台面', requireDoorOpen: () => true } }, tier);
            _addLoosePack01Item(sim, root, { propId: 'bottlesAndCans', variant: 'coffeeCan', label: '洗手台罐装咖啡', x: 0.22, y: 0.78, z: 0.95, mass: 0.26, useKind: 'drink', fragileKind: 'none', seed: 1212, shelvedIn: { homePos: new T.Vector3(0.22, 0.78, 0.95), homeYaw: 0, containerLabel: '洗手台面', requireDoorOpen: () => true } }, tier);
            const prevU = root.userData.update;
            root.userData.update = function (dt, t, ctx) {
              if (typeof prevU === 'function') prevU(dt, t, ctx);
              sim.update(dt);
            };
          }
        }
      }

      return res;
    };
  }
})();


// === [SPEC_AUDIT_FIXES v1.1] Pack 01 / 02 / 03 规范自检专项修复补丁 ===
(function () {
  const HKP = window.HKProps;
  const T = window.THREE;
  if (!HKP || !T) return;

  function _shiftCollidersY(colliders, dy) {
    if (!Array.isArray(colliders) || Math.abs(dy) < 1e-6) return;
    for (const c of colliders) {
      if (!c) continue;
      if (Array.isArray(c.center) && c.center.length >= 2) c.center[1] += dy;
      if (Array.isArray(c.p0) && c.p0.length >= 2) c.p0[1] += dy;
      if (Array.isArray(c.p1) && c.p1.length >= 2) c.p1[1] += dy;
      if (Array.isArray(c.bottom) && c.bottom.length >= 2) c.bottom[1] += dy;
      if (Array.isArray(c.top) && c.top.length >= 2) c.top[1] += dy;
      if (Array.isArray(c.min) && c.min.length >= 2) c.min[1] += dy;
      if (Array.isArray(c.max) && c.max.length >= 2) c.max[1] += dy;
    }
  }

  function snapRootExact(root, opts) {
    if (!root) return;
    const targetY = (opts && typeof opts.y === 'number') ? opts.y : 0;
    const savedX = root.position.x;
    const savedZ = root.position.z;
    const savedRot = root.rotation.clone();
    const savedScale = root.scale.clone();

    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.updateMatrixWorld(true);

    const box = new T.Box3();
    let hasMesh = false;
    root.traverse((o) => {
      if (o.isMesh && o.visible && o.geometry) {
        if (o.geometry.attributes && o.geometry.attributes.position) {
          o.geometry.computeBoundingBox();
        }
        box.expandByObject(o);
        hasMesh = true;
      }
    });

    if (hasMesh && isFinite(box.min.y)) {
      const dy = -box.min.y;
      if (Math.abs(dy) > 0.0005) {
        for (const ch of root.children) {
          ch.position.y += dy;
        }
        _shiftCollidersY(root.userData && root.userData.colliders, dy);
      }
    }

    root.position.set(savedX, targetY, savedZ);
    root.rotation.copy(savedRot);
    root.scale.copy(savedScale);
    root.updateMatrixWorld(true);
  }

  function applyPackFixes(packId, propId, res, opts) {
    if (!res || !res.root) return res;
    const root = res.root;
    const v = (opts && opts.variant) || '';

    // PACK 01: 饮食与生鲜小件包
    if (propId === 'produceItems' || propId === 'cafeDessertSet') {
      snapRootExact(root, opts);
    }

    // PACK 02: 容器与日常小件包
    if (propId === 'cleaningAndPaper') {
      snapRootExact(root, opts);
    } else if (propId === 'debrisScatter' && v === 'umbrella') {
      // Studio shell already grounds umbrella cleanly; avoid double-snap offset
    } else if (propId === 'cratesAndBoxes' && v === 'milkBox') {
      snapRootExact(root, opts);
    }

    // PACK 03: 废土生态与植被包
    if (propId === 'heroTrees') {
      const el = root.userData && root.userData.electronic;
      if (el && (!Array.isArray(el.quickButtons) || el.quickButtons.length === 0)) {
        const btnLabel = v === 'deadTree' ? '💨 阵风摇曳' : '🍃 摇晃落叶';
        el.quickButtons = [{ label: btnLabel, tag: 'shake' }];
      }
    } else if (propId === 'riverbankProps') {
      const el = root.userData && root.userData.electronic;
      if (el && (!Array.isArray(el.quickButtons) || el.quickButtons.length === 0)) {
        const btnLabel = v === 'wildRoseBush' ? '🌸 拂落花瓣' : '🌬 拨动摇曳';
        el.quickButtons = [{ label: btnLabel, tag: 'sway' }];
      }
      const cols = root.userData && root.userData.colliders;
      if (!Array.isArray(cols) || cols.length === 0) {
        const savedPos = root.position.clone();
        const savedRot = root.rotation.clone();
        root.position.set(0, 0, 0);
        root.rotation.set(0, 0, 0);
        root.updateMatrixWorld(true);
        const box = new T.Box3().setFromObject(root);
        const sz = box.getSize(new T.Vector3());
        const ctr = box.getCenter(new T.Vector3());
        root.position.copy(savedPos);
        root.rotation.copy(savedRot);
        root.updateMatrixWorld(true);

        const baseR = Math.max(0.22, Math.min(sz.x, sz.z) * 0.34);
        const foliageR = Math.max(0.26, Math.min(sz.x, sz.z) * 0.42);
        const topY = Math.max(0.35, box.max.y * 0.86);
        root.userData.colliders = [
          { type: 'cylinder', label: '土丘根基', role: 'primary', center: [ctr.x, 0.08, ctr.z], radius: Number(baseR.toFixed(3)), height: 0.16 },
          { type: 'cylinder', label: v === 'wildRoseBush' ? '蔷薇灌木冠丛' : '水岸芦荻丛', role: 'secondary', center: [ctr.x, Number((0.14 + (topY - 0.14) * 0.5).toFixed(3)), ctr.z], radius: Number(foliageR.toFixed(3)), height: Number(Math.max(0.22, topY - 0.14).toFixed(3)) }
        ];
      }
    }

    return res;
  }

  // 1. 拦截 HKP.buildById（工坊与主场景统一入口）
  if (typeof HKP.buildById === 'function') {
    const _origBuildById = HKP.buildById;
    HKP.buildById = function specAuditBuildById(packId, propId, parent, opts) {
      const res = _origBuildById.call(this, packId, propId, parent, opts);
      return applyPackFixes(packId, propId, res, opts);
    };
  }

  // 2. 同步包装直调构造函数
  const directMap = [
    ['buildProduceItems', 'atomic_food_drink', 'produceItems'],
    ['buildCafeDessertSet', 'atomic_food_drink', 'cafeDessertSet'],
    ['buildCleaningAndPaper', 'containers_debris', 'cleaningAndPaper'],
    ['buildDebrisScatter', 'containers_debris', 'debrisScatter'],
    ['buildCratesAndBoxes', 'containers_debris', 'cratesAndBoxes'],
    ['buildHeroTrees', 'foliage_erosion', 'heroTrees'],
    ['buildRiverbankProps', 'foliage_erosion', 'riverbankProps']
  ];
  for (const [fnName, packId, propId] of directMap) {
    if (typeof HKP[fnName] === 'function') {
      const _orig = HKP[fnName];
      HKP[fnName] = function (parent, opts) {
        const res = _orig.call(this, parent, opts);
        return applyPackFixes(packId, propId, res, opts);
      };
    }
  }
})();

