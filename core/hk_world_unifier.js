/**
 * core/hk_world_unifier.js — 光坂町主世界 × 公共资产库 v3.1 三统一桥接层
 * ---------------------------------------------------------------------------
 * 1. HKWorldBroadphaseBridge : 双层 SpatialHash2D 宽相 + 184 处 HKProps 自动碰撞同步
 *                              + 中空旧粗盒防误杀抑制 + B 键分色碰撞调试视图
 * 2. HKPropInteractionBridge : 统一 Affordance 交互桥接层 + E/Q/G/U 零冲突上下文路由
 * 3. HKLightBudgetGovernor   : 05 规范受控物理灯光 6 盏动态灯预算 + 滞回带 (18m/22m)
 *                              + 指数平滑淡入淡出 (零 GC、无边界闪烁、手电永久置顶)
 */
(function initHKWorldUnifier() {
  'use strict';

  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const K = window.HKPhysicsKernel;
  if (!T || !K) return;

  const _v3A = new T.Vector3();
  const _v3B = new T.Vector3();
  const _box3 = new T.Box3();
  const _queryBuf = [];
  const _ray = new T.Raycaster();
  const _subRay = new T.Raycaster();
  const _ndcCenter = new T.Vector2(0, 0);
  let _grabbedVehicle = null;

  function _activeHeldRecord() {
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    return hc && typeof hc.getActiveRecord === 'function' ? hc.getActiveRecord() : null;
  }

  function _findAimedSubBodyFor(cam, root, maxDist) {
    if (!T || !cam || !root) return null;
    const router = window.HKRuntime && window.HKRuntime.interactionRouter;
    if (!router || typeof router.findAimedSubBody !== 'function') return null;
    try {
      _subRay.camera = cam;
      _subRay.setFromCamera(_ndcCenter, cam);
      return router.findAimedSubBody(_subRay, root, maxDist || 2.85);
    } catch (_) {
      return null;
    }
  }

  function _placementLabel(active, plan) {
    if (!plan) return `轻放「${(active && active.label) || '道具'}」`;
    const k = plan.kind;
    if (k === 'fixedSlot' && plan.slotInfo && plan.slotInfo.slot) {
      return plan.allowed ? `放入「${plan.slotInfo.slot.label}」` : `无法放入「${plan.slotInfo.slot.label}」`;
    }
    if (k === 'shelfHome') {
      const homeLbl = plan.label || (active && active.body && active.body.initShelvedIn && active.body.initShelvedIn.containerLabel) || '原位';
      return `放回「${homeLbl}」`;
    }
    if (k === 'vehicleMount') {
      const v = plan.vehicleMount && plan.vehicleMount.vSim;
      return plan.allowed ? `装上「${(v && v.label) || '载具'}」` : `无法装上「${(v && v.label) || '载具'}」`;
    }
    if (k === 'surfacePlace') {
      return plan.allowed ? `放置在「${plan.label || '台面'}」` : `无法放置在「${plan.label || '此处'}」`;
    }
    return `轻放「${(active && active.label) || '道具'}」`;
  }

  function _useActionSuffix(active) {
    const b = active && active.body;
    if (b && b.useAction && b.useKind && b.useKind !== 'none' && b.useKind !== 'knock') return `  ·  [U] ${b.useAction}`;
    return '';
  }

  function _placeHeldBodyActive(active, plan, fp, cam, ctx) {
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (!active || !proto) return false;
    const wr = _getWR();
    let res = null;
    if ((active.kind === 'containerBody' || active.cSim) && typeof proto.placeHeldContainerBody === 'function') {
      res = proto.placeHeldContainerBody(active, plan || {}, Object.assign({
        fp, camera: cam, hc: window.HKRuntime.heldController,
        heldSlot: wr && wr.heldSlot,
      }, ctx || {}));
    } else if (typeof proto.placeHeldTabletopBody === 'function') {
      res = proto.placeHeldTabletopBody(active, plan || {}, Object.assign({
        fp, camera: cam, hc: window.HKRuntime.heldController,
        heldSlot: wr && wr.heldSlot,
      }, ctx || {}));
    }
    if (res && res.feedback) _toast(res.feedback, 1600);
    return !!(res && res.handled);
  }

  function _findAimRoot(cam, maxDist) {
    const wr = _getWR();
    const router = window.HKRuntime && window.HKRuntime.interactionRouter;
    if (!cam || !wr || !wr.scene || !router || typeof router.raycastFirstHit !== 'function') return null;
    const hit = router.raycastFirstHit(cam, wr.scene.children, { maxDist: maxDist || 2.85 });
    if (!hit) return null;
    const root = _findOwningHKRoot(hit.object);
    return root ? { hit, root } : null;
  }

  function _makeSubBodyAction(root, sub, fp, ctx) {
    if (!sub || !sub.body) return null;
    const b = sub.body;
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    const label = b.label || (b.mesh && b.mesh.name) || (root && root.name) || '物品';
    const useSuffix = (b.useAction && b.useKind && b.useKind !== 'none' && b.useKind !== 'knock') ? `  ·  [U] ${b.useAction}` : '';
    const runPickup = (kind) => {
      if (!proto) return;
      const c = Object.assign({
        fp,
        camera: ctx && ctx.camera,
        heldSlot: window.__hkWorldRuntime && window.__hkWorldRuntime.heldSlot,
        raycaster: _subRay,
        tSim: sub.kind === 'tabletop' ? sub.sim : null,
        cSim: sub.kind === 'container' ? sub.sim : null,
        sim: sub.sim,
        simKind: sub.kind,
      }, ctx || {});
      const res = kind === 'container'
        ? (typeof proto.pickupContainerBody === 'function' ? proto.pickupContainerBody(root, sub.sim, b, c) : null)
        : (typeof proto.pickupTabletopBody === 'function' ? proto.pickupTabletopBody(root, b, c) : null);
      if (res && res.feedback) _toast(res.feedback, 1400);
    };
    if (sub.kind === 'container') {
      return {
        label: `[E] 拾取「${label}」  ·  [Q] 推晃`,
        run: () => runPickup('container'),
      };
    }
    if (b.canPickup === false && typeof b.onInteractE === 'function') {
      return {
        label: `[E] 互动「${label}」${useSuffix}`,
        run: () => {
          const msg = b.onInteractE(b);
          if (msg) _toast(msg, 1600);
        },
      };
    }
    if (b.canPickup === false) {
      const clsNP = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
        ? window.HKProps.classifyTipPushAction(b.mesh || b.pivot, b)
        : { qVerb: '踢推' };
      return {
        label: `[Q] ${clsNP.qVerb || '踢推'}「${label}」${useSuffix}`,
        run: () => {},
      };
    }
    const cls = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
      ? window.HKProps.classifyTipPushAction(b.mesh || b.pivot, b)
      : null;
    const labelText = cls && typeof cls.formatPickupLabel === 'function'
      ? cls.formatPickupLabel(label, useSuffix)
      : `[E] 拾取「${label}」${useSuffix}  ·  [Q] 踢推`;
    return {
      label: labelText,
      run: () => runPickup('tabletop'),
    };
  }

  function _toggleVehicleGrabMain(root, vSim, fp, ctx) {
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (!proto || typeof proto.toggleVehicleGrab !== 'function') return false;
    const res = proto.toggleVehicleGrab(root, vSim, Object.assign({ fp, state: fp }, ctx || {}));
    if (res && res.handled) {
      if (res.action === 'grab') _grabbedVehicle = { root, vSim };
      else if (res.action === 'release' || res.action === 'rightUp') {
        if (_grabbedVehicle && _grabbedVehicle.vSim === vSim) _grabbedVehicle = null;
      }
      if (res.feedback) _toast(res.feedback, 1500);
      return true;
    }
    return false;
  }

  // 主世界 [U] 统一处理：手持使用（heldController -> protocols.dispatchUseHeld）+ 未手持折叠椅原地折叠/展开
  function useUnifiedKeyU(cam) {
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    if (hc && hc.getState()) {
      const res = hc.useHeld({ camera: cam });
      if (res && res.used) {
        _toast(res.feedback || `使用了「${hc.getState().label || '道具'}」`);
        return true;
      }
    }
    const wr = _getWR();
    const camU = cam || (wr && wr.fpCamera) || (wr && wr.camera);
    const aim = _findAimRoot(camU, 2.85);
    if (!aim) return false;
    const rootU = aim.root;
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (!proto || typeof proto.toggleFoldingChair !== 'function') return false;
    let fcBody = rootU.userData && rootU.userData.foldingChairBody;
    if (!fcBody) {
      const sub = _findAimedSubBodyFor(camU, rootU, 2.85);
      if (sub && sub.body && (sub.body.variant === 'foldingChair' || sub.body.id === 'folding_chair_body')) fcBody = sub.body;
    }
    if (!fcBody) return false;
    const res = proto.toggleFoldingChair(rootU, { body: fcBody, isHeld: false, camera: camU });
    if (res && res.used) {
      _toast(res.feedback, 1600);
      return true;
    }
    return false;
  }

  const stats = {
    initialized: false,
    propRoots: 0,
    staticLegacy: 0,
    hkPropExact: 0,
    hkPropDynamic: 0,
    suppressedLegacy: 0,
    totalLocalLights: 0,
    activeLocalLights: 0,
    maxActiveBudget: 6,
    flashlightPinned: false,
    maxLightDelta: 0,
    spatialBuckets: 0,
    rectAreaLights: 0,
    lowDecayLights: 0,
    mode: 'world',
  };

  let _spatialHash = null;
  const _propRoots = [];
  const _dynamicPropEntries = []; // { id, root, ir, entries, vSim, cSim, tSim }
  const _doorEntries = [];        // { id, root, ir, irIdx, box, lastSig }
  const _contactSolver = (K && typeof K.UnifiedContactSolver === 'function') ? new K.UnifiedContactSolver({ iterations: 4 }) : null;
  const _localLights = [];        // { light, baseIntensity, curWeight, active, isFlashlight, pos }

  function _fillBoxFromIR(ir, idx, outBox) {
    const wb = ir.worldBounds;
    const woff = idx * 6;
    const x0 = wb[woff], x1 = wb[woff + 1];
    const y0 = wb[woff + 2], y1 = wb[woff + 3];
    const z0 = wb[woff + 4], z1 = wb[woff + 5];
    if (!Number.isFinite(x0) || !Number.isFinite(x1)) return false;
    outBox.minX = outBox.x0 = x0;
    outBox.maxX = outBox.x1 = x1;
    outBox.minY = outBox.y0 = y0;
    outBox.maxY = outBox.y1 = y1;
    outBox.minZ = outBox.z0 = z0;
    outBox.maxZ = outBox.z1 = z1;
    const sh = ir.meta[idx * 4];
    const kd = ir.meta[idx * 4 + 1];
    outBox._isHollowWall = (kd === K.COLLIDER_KIND.HOLLOW_WALL);
    outBox.climbable = (kd === K.COLLIDER_KIND.CLIMBABLE);
    outBox._obb2d = null;
    if (sh === K.COLLIDER_SHAPE.OBB) {
      const node = ir.attachNodes[idx];
      if (node && node.matrixWorld && node.matrixWorld.elements) {
        const e = node.matrixWorld.elements;
        const off = idx * 9;
        const lx = ir.data[off], ly = ir.data[off + 1], lz = ir.data[off + 2];
        const hx = ir.data[off + 3], hz = ir.data[off + 5];
        const rx = ir.data[off + 6], ry = ir.data[off + 7], rz = ir.data[off + 8];
        let m00 = e[0], m01 = e[4], m02 = e[8];
        let m10 = e[1], m11 = e[5], m12 = e[9];
        let m20 = e[2], m21 = e[6], m22 = e[10];
        if (rx !== 0 || ry !== 0 || rz !== 0) {
          const cx = Math.cos(rx), sx = Math.sin(rx);
          const cy = Math.cos(ry), sy = Math.sin(ry);
          const cz = Math.cos(rz), sz = Math.sin(rz);
          const r00 = cy * cz, r01 = -cy * sz, r02 = sy;
          const r10 = sx * sy * cz + cx * sz, r11 = -sx * sy * sz + cx * cz, r12 = -sx * cy;
          const r20 = -cx * sy * cz + sx * sz, r21 = cx * sy * sz + sx * cz, r22 = cx * cy;
          const n00 = m00 * r00 + m01 * r10 + m02 * r20;
          const n01 = m00 * r01 + m01 * r11 + m02 * r21;
          const n02 = m00 * r02 + m01 * r12 + m02 * r22;
          const n10 = m10 * r00 + m11 * r10 + m12 * r20;
          const n11 = m10 * r01 + m11 * r11 + m12 * r21;
          const n12 = m10 * r02 + m11 * r12 + m12 * r22;
          const n20 = m20 * r00 + m21 * r10 + m22 * r20;
          const n21 = m20 * r01 + m21 * r11 + m22 * r21;
          const n22 = m20 * r02 + m21 * r12 + m22 * r22;
          m00 = n00; m01 = n01; m02 = n02;
          m10 = n10; m11 = n11; m12 = n12;
          m20 = n20; m21 = n21; m22 = n22;
        }
        const syLen = Math.hypot(m01, m11, m21) || 1;
        // Only emit 2D OBB narrowphase for upright OBBs that are actually rotated in XZ
        if (Math.abs(m11) / syLen > 0.96) {
          const sxLen = Math.hypot(m00, m10, m20) || 1;
          const szLen = Math.hypot(m02, m12, m22) || 1;
          const cosY = m00 / sxLen;
          const sinY = m20 / sxLen;
          if (Math.abs(sinY) > 1e-3 && Math.abs(cosY) > 1e-3) {
            outBox._obb2d = {
              cx: e[0] * lx + e[4] * ly + e[8] * lz + e[12],
              cz: e[2] * lx + e[6] * ly + e[10] * lz + e[14],
              hx: hx * sxLen,
              hz: hz * szLen,
              cosY,
              sinY,
            };
          }
        }
      }
    }
    return true;
  }

  function _refreshRootDoors(root) {
    if (!_spatialHash || !root) return;
    root.updateMatrixWorld(true);
    let refreshedIR = null;
    for (let i = 0; i < _doorEntries.length; i++) {
      const de = _doorEntries[i];
      if (de.root !== root) continue;
      if (de.ir !== refreshedIR) {
        K.refreshColliderIRWorldBounds(de.ir);
        refreshedIR = de.ir;
      }
      if (_fillBoxFromIR(de.ir, de.irIdx, de.box)) {
        _spatialHash.upsertDynamic(de.id, de.box);
      }
    }
  }
  let _debugGroup = null;
  let _debugVisible = false;

  // =========================================================================
  // 1. 双层 SpatialHash2D 宽相 + HKProps 自动碰撞同步 + B 键分色调试
  // =========================================================================
  let _activeScene = null;
  function syncBroadphaseAndColliders(targetScene, focusRoot) {
    const sc = targetScene || _activeScene || window.scene || (window.__hkStudio && window.__hkStudio.scene) || (typeof scene !== 'undefined' ? scene : null);
    const P3D = window.Physics3D || (typeof Physics3D !== 'undefined' ? Physics3D : null);
    const HKP = window.HKProps;
    if (!sc) return;
    _activeScene = sc;
    stats.mode = P3D ? 'world' : 'studio';
    const pbSync = window.HKRuntime && window.HKRuntime.physicsBridge;
    if (pbSync) {
      if (P3D) window.HKRuntime.physicsBridge.registerHost('world3d', P3D);
      if (typeof pbSync.clearDynamicHosts === 'function') pbSync.clearDynamicHosts();
    }

    for (let i = 0; i < _propRoots.length; i++) {
      if (_propRoots[i] && _propRoots[i].userData) delete _propRoots[i].userData.__hkUnifiedRegistered;
    }

    _spatialHash = new K.SpatialHash2D(4.0);
    const legacyBoxes = (P3D && Array.isArray(P3D.staticBoxes)) ? P3D.staticBoxes : [];
    stats.staticLegacy = legacyBoxes.length;
    stats.hkPropExact = 0;
    stats.hkPropDynamic = 0;
    stats.suppressedLegacy = 0;
    _propRoots.length = 0;
    _dynamicPropEntries.length = 0;
    _doorEntries.length = 0;

    // 1a. 扫描场景中全部 HKProps 实例（工坊模式支持直接传入 focusRoot）
    const scanRoot = focusRoot || sc;
    scanRoot.traverse((o) => {
      if (o && o.userData && o.userData.propSource && !o.userData.__hkUnifiedRegistered) {
        if (o.parent && o.parent.userData && o.parent.userData.propSource) return;
        o.userData.__hkUnifiedRegistered = true;
        _propRoots.push(o);
      }
    });
    stats.propRoots = _propRoots.length;

    // 1b. 提取 HKProps 统一 Collider IR（含旋转 OBB 狭相、实时门同步与中空动态细粒度碰撞体）
    const hkExactBoxes = [];
    for (let i = 0; i < _propRoots.length; i++) {
      const root = _propRoots[i];
      root.updateMatrixWorld(true);
      const ir = (K && typeof K.compileColliderIR === 'function') ? K.compileColliderIR(root) : null;
      if (ir && ir.count > 0) K.refreshColliderIRWorldBounds(ir);
      let hasHollowOrDoor = false;
      if (ir && ir.count > 0) {
        for (let ci = 0; ci < ir.count; ci++) {
          const kd = ir.meta[ci * 4 + 1];
          if (kd === K.COLLIDER_KIND.HOLLOW_WALL || kd === K.COLLIDER_KIND.DOOR) { hasHollowOrDoor = true; break; }
        }
      }
      const isDynamicProp = !!(root.userData.__vehiclePhysics || root.userData.__containerPhysics || root.userData.__tabletopPhysics || root.userData.__swingPhysics || root.userData.__hkPhysBody || root.userData.__hkDynamicBody || root.userData.spillableContainer || root.userData.hkTippable || isPortableHKProp(root));
      if (pbSync && typeof pbSync.registerDynamicProp === 'function') {
        if (isDynamicProp || root.userData.__foliagePhysics) {
          pbSync.registerDynamicProp(root, { managedBy: 'world_unifier' });
        }
      }

      if (hasHollowOrDoor && ir && ir.count > 0) {
        _box3.setFromObject(root);
        const env = {
          minX: _box3.min.x, maxX: _box3.max.x,
          minY: _box3.min.y, maxY: _box3.max.y,
          minZ: _box3.min.z, maxZ: _box3.max.z,
        };
        for (let j = 0; j < legacyBoxes.length; j++) {
          const lb = legacyBoxes[j];
          if (!lb || lb._suppressed) continue;
          if (K.shouldSuppressLegacyCoarseBox(lb, env)) {
            lb._suppressed = true;
            stats.suppressedLegacy++;
          }
        }
      }

      if (isDynamicProp) {
        root.userData.__hkDynamicBody = true;
        // Keep fine-grained Collider IR entries (never collapse hollow containers/furniture into one solid brick!)
        const dynParts = [];
        if (ir && ir.count > 0) {
          for (let ci = 0; ci < ir.count; ci++) {
            const kd = ir.meta[ci * 4 + 1];
            if (kd === K.COLLIDER_KIND.TRIGGER) continue;
            const partId = `hkdyn_${i}_${ci}`;
            const partBox = { id: partId, isDynamic: true, _hkSource: 'hkprop_dynamic', _root: root };
            if (_fillBoxFromIR(ir, ci, partBox)) {
              _spatialHash.upsertDynamic(partId, partBox);
              dynParts.push({ id: partId, irIdx: ci, box: partBox });
              if (kd === K.COLLIDER_KIND.DOOR) {
                _doorEntries.push({ id: partId, root, ir, irIdx: ci, box: partBox, lastSig: '' });
              }
              stats.hkPropDynamic++;
            }
          }
        }
        if (dynParts.length === 0) {
          _box3.setFromObject(root);
          const dynBox = {
            id: `hkdyn_${i}`,
            minX: _box3.min.x, maxX: _box3.max.x, x0: _box3.min.x, x1: _box3.max.x,
            minY: _box3.min.y, maxY: _box3.max.y, y0: _box3.min.y, y1: _box3.max.y,
            minZ: _box3.min.z, maxZ: _box3.max.z, z0: _box3.min.z, z1: _box3.max.z,
            isDynamic: true, _hkSource: 'hkprop_dynamic', _root: root,
          };
          _spatialHash.upsertDynamic(dynBox.id, dynBox);
          dynParts.push({ id: dynBox.id, irIdx: -1, box: dynBox });
          stats.hkPropDynamic++;
        }
        const _rollNode = root.getObjectByName ? (root.getObjectByName('bk_roll') || root.getObjectByName('ht_roll') || root.getObjectByName('sc_roll') || null) : null;
        _dynamicPropEntries.push({
          id: `hkdyn_${i}`,
          root,
          rollNode: _rollNode,
          ir,
          parts: dynParts,
          vSim: root.userData.__vehiclePhysics || null,
          cSim: root.userData.__containerPhysics || null,
          tSim: root.userData.__tabletopPhysics || null,
          lastPoseSig: '',
          wasHeld: false,
        });
      } else if (ir && ir.count > 0) {
        for (let ci = 0; ci < ir.count; ci++) {
          const kd = ir.meta[ci * 4 + 1];
          if (kd === K.COLLIDER_KIND.TRIGGER) continue;
          const isDoor = (kd === K.COLLIDER_KIND.DOOR);
          const b = { _hkSource: isDoor ? 'hkprop_dynamic' : 'hkprop_exact', _root: root };
          if (!_fillBoxFromIR(ir, ci, b)) continue;
          if (isDoor) {
            const did = `hkdoor_${i}_${ci}`;
            b.id = did;
            b.isDynamic = true;
            _spatialHash.upsertDynamic(did, b);
            _doorEntries.push({ id: did, root, ir, irIdx: ci, box: b, lastSig: '' });
            stats.hkPropDynamic++;
          } else {
            b._isStaticHKProp = true;
            hkExactBoxes.push(b);
            stats.hkPropExact++;
          }
        }
      }
    }

    // 1c. 构建静态只读宽相网格（未抑制旧静态盒 + HKProps 精确静态/中空盒）
    _spatialHash.clearStatic();
    for (let i = 0; i < legacyBoxes.length; i++) {
      const lb = legacyBoxes[i];
      if (lb && !lb._suppressed) {
        lb._hkSource = lb._hkSource || 'legacy_static';
        _spatialHash.insertStatic(lb);
      }
    }
    for (let i = 0; i < hkExactBoxes.length; i++) {
      _spatialHash.insertStatic(hkExactBoxes[i]);
    }

    // 1c-2. 注册统一碰撞快照源（KCC 与 [B] 可视化共用同一空间哈希真源）
    if (pbSync && typeof pbSync.setCollisionSnapshotSource === 'function') {
      pbSync.setCollisionSnapshotSource({ spatialHash: _spatialHash, getStaticBoxes: () => legacyBoxes });
    }

    // 1d. 挂载宽相查询到 Physics3D.moveAndSlideKCC（零 GC 加速）
    stats.spatialBuckets = (_spatialHash.staticBuckets ? _spatialHash.staticBuckets.size : 0) + (_spatialHash.dynamicBuckets ? _spatialHash.dynamicBuckets.size : 0);
    if (P3D && typeof P3D.moveAndSlideKCC === 'function' && !P3D._hkSpatialHashPatched) {
      P3D._hkSpatialHashPatched = true;
      P3D.spatialHash = _spatialHash;
      const origMove = P3D.moveAndSlideKCC.bind(P3D);
      P3D.moveAndSlideKCC = function (state, moveDX, moveDZ, rOrOpts, ...rest) {
        const rad = (typeof rOrOpts === 'number' && Number.isFinite(rOrOpts)) ? rOrOpts : ((rOrOpts && rOrOpts.radius) || 0.30);
        const reach = Math.hypot(moveDX, moveDZ) + rad + 0.65;
        const nearby = _spatialHash.queryCircle(state.x, state.z, reach, _queryBuf, true);
        const origBoxes = P3D.staticBoxes;
        P3D.staticBoxes = nearby;
        try {
          return origMove(state, moveDX, moveDZ, rOrOpts, ...rest);
        } finally {
          P3D.staticBoxes = origBoxes;
        }
      };
    }
  }

  function disposeDebugOverlay() {
    if (!_debugGroup) return;
    if (_debugGroup.parent) _debugGroup.parent.remove(_debugGroup);
    _debugGroup.traverse((o) => {
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
      if (o.material && o.material.dispose) o.material.dispose();
    });
    _debugGroup = null;
  }

  function toggleDebugOverlay(forceVisible, targetScene) {
    const sc = targetScene || _activeScene || window.scene || (window.__hkStudio && window.__hkStudio.scene) || (typeof scene !== 'undefined' ? scene : null);
    if (!sc || !_spatialHash) return;
    _debugVisible = (typeof forceVisible === 'boolean') ? forceVisible : !_debugVisible;
    if (!_debugVisible) {
      if (_debugGroup) _debugGroup.visible = false;
      return;
    }
    if (_debugGroup) {
      _debugGroup.visible = true;
      return;
    }
    _debugGroup = new T.Group();
    _debugGroup.name = '__hkUnifiedColliderDebug';
    const matLegacy = new T.LineBasicMaterial({ color: 0x4ea8ff, transparent: true, opacity: 0.55 });
    const matExact  = new T.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85 });
    const matDyn    = new T.LineBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.90 });

    const addWire = (b, mat) => {
      if (!b) return;
      const minX = b.minX ?? b.x0;
      const maxX = b.maxX ?? b.x1;
      const minY = b.minY ?? b.y0;
      const maxY = b.maxY ?? b.y1;
      const minZ = b.minZ ?? b.z0;
      const maxZ = b.maxZ ?? b.z1;
      if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) return;
      const w = Math.max(0.02, maxX - minX);
      const h = Math.max(0.02, maxY - minY);
      const d = Math.max(0.02, maxZ - minZ);
      const geo = new T.EdgesGeometry(new T.BoxGeometry(w, h, d));
      const ls = new T.LineSegments(geo, mat);
      ls.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
      _debugGroup.add(ls);
    };
    const seen = new Set();
    _spatialHash.staticBuckets.forEach(arr => {
      for (const b of arr) {
        if (seen.has(b)) continue;
        seen.add(b);
        addWire(b, b._hkSource === 'hkprop_exact' ? matExact : matLegacy);
      }
    });
    _spatialHash.dynamicEntries.forEach(ent => {
      if (ent && ent.item) addWire(ent.item, matDyn);
    });
    _debugGroup.visible = _debugVisible;
    sc.add(_debugGroup);
  }

  // =========================================================================
  // 2. 统一 Affordance 交互桥接层（座椅入座 / 双筒望远镜 / 拾取轻放抛掷 / 电子与机械交互）
  // =========================================================================
  let _seated = null;      // { root, seatPos, standPos, baseYaw, seatName, seatEyeH }
  let _seatAnim = null;    // { phase: 'sit'|'stand', t, dur, fromX..toPitch, nextSeated }

  function _getWR() { return window.__hkWorldRuntime || null; }
  function _toast(msg, ms = 1800) {
    const IS = (window.__hkWorldRuntime && window.__hkWorldRuntime.InteractionSystem)
      || window.InteractionSystem
      || (typeof InteractionSystem !== 'undefined' ? InteractionSystem : null);
    if (IS && typeof IS.showToast === 'function') IS.showToast(msg, ms);
  }
  function _getElec(ud) {
    if (!ud) return null;
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (proto && typeof proto.getCanonicalElectronic === 'function') {
      return proto.getCanonicalElectronic(ud);
    }
    return ud.electronic || ud.electronicInteract || null;
  }

  function _querySurfaceY(x, z, curY, forProp = false) {
    const pb = window.HKRuntime && window.HKRuntime.physicsBridge;
    const sy = pb && typeof pb.querySurfaceY === 'function' ? pb.querySurfaceY(x, z, curY, forProp) : NaN;
    return Number.isFinite(sy) ? sy : curY;
  }

  function _isStandSpotClear(x, y, z, ignoreRoot) {
    const r = 0.34;
    const py0 = y + 0.12, py1 = y + 1.65;
    const wr = _getWR();
    const phys = (wr && wr.Physics3D) || window.Physics3D;
    if (phys && Array.isArray(phys.staticBoxes)) {
      for (let i = 0; i < phys.staticBoxes.length; i++) {
        const b = phys.staticBoxes[i];
        if (!b || b._suppressed) continue;
        if (py1 <= b.y0 || py0 >= b.y1) continue;
        if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return false;
      }
    }
    const pbClr = window.HKRuntime && window.HKRuntime.physicsBridge;
    if (pbClr && typeof pbClr.resolveCircleCollisions === 'function') {
      const res = pbClr.resolveCircleCollisions({ x, z }, r, py0, py1, { ignoreRoot, nearX: x, nearZ: z, maxDist: 4.0 });
      if (res && res.hit) return false;
    }
    return true;
  }

  function _findSafeStandPos(seatNode, seatX, frontSign, seatPos, preSitPos, ignoreRoot) {
    const candsLocal = [
      [seatX, 0, frontSign * 0.94],
      [seatX, 0, frontSign * 1.18],
      [seatX - 0.85, 0, frontSign * 0.78],
      [seatX + 0.85, 0, frontSign * 0.78],
    ];
    for (const [lx, ly, lz] of candsLocal) {
      const w = new T.Vector3(lx, ly, lz).applyMatrix4(seatNode.matrixWorld);
      w.y = _querySurfaceY(w.x, w.z, seatPos.y + 0.35, false);
      if (Math.abs(w.y - seatPos.y) <= 0.85 && _isStandSpotClear(w.x, w.y, w.z, ignoreRoot)) {
        return w;
      }
    }
    if (preSitPos) {
      const fb = preSitPos.clone();
      fb.y = _querySurfaceY(fb.x, fb.z, fb.y + 0.35, false);
      return fb;
    }
    const def = new T.Vector3(seatX, 0, frontSign * 0.96).applyMatrix4(seatNode.matrixWorld);
    def.y = _querySurfaceY(def.x, def.z, seatPos.y + 0.35, false);
    return def;
  }

  function _findOwningHKRoot(obj) {
    if (!obj) return null;
    const ir = window.HKRuntime && window.HKRuntime.interactionRouter;
    if (ir && typeof ir.findPropRoot === 'function') {
      const r = ir.findPropRoot(obj);
      return (r && r.userData && (r !== obj || r.userData.propSource || r.userData.hkPortable || r.userData.seatSpec || _getElec(r.userData) || r.userData.interactables || typeof r.userData.enterBinocularView === 'function')) ? r : null;
    }
    return null;
  }

  function isSittableProp(root) {
    if (!root || !root.userData) return false;
    const ud = root.userData;
    if (ud.__fcFolded) return false;
    if (ud.seatSpec) return true;
    const ps = String(ud.propSource || '');
    return /parkBench|foldingChair|cafeStool|woodenChair|stool|bench/i.test(ps);
  }

  function isPortableHKProp(root) {
    if (!root || !root.userData || root.userData.__hkHeld) return false;
    const ud = root.userData;
    if (ud.hkPortable) return true;
    const ps = String(ud.propSource || '');
    if (ps.startsWith('atomic_food_drink/')) return true;
    return false;
  }

  function sitOnProp(root, hitPoint) {
    const wr = _getWR();
    const fp = wr && wr.FPController && (wr.FPController.state || wr.FPController);
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (!root || !fp || !fp.active || _seatAnim || !proto) return false;
    if (root.userData && root.userData.__fcFolded) {
      _toast('🪑 折叠椅处于收拢状态，按 [U] 展开后再入座', 1600);
      return true;
    }
    const seatedObj = proto.computeSeatPlan(root, hitPoint, fp, { findSafeStandPos: _findSafeStandPos });
    if (!seatedObj) return false;
    fp.crouch = false;
    fp.vy = 0;
    fp.onGround = true;
    _seatAnim = proto.createSeatAnim(fp, seatedObj, { dur: 0.45 });
    if (window.HKRuntime && window.HKRuntime.inputArbiter) {
      window.HKRuntime.inputArbiter.pushMode('seated', { allowRmbDrag: true, allowPointerLock: true, allowWasd: false });
    }
    _toast(`🪑 正在坐上「${seatedObj.seatName}」（拖动鼠标环顾 · 按 E / Space / WASD 起身）`, 2200);
    return true;
  }

  function standUp(silent) {
    const wr = _getWR();
    const fp = wr && wr.FPController && (wr.FPController.state || wr.FPController);
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (!_seated && !(_seatAnim && _seatAnim.phase === 'sit')) return false;
    const s = _seated || (_seatAnim && _seatAnim.nextSeated);
    _seated = null;
    if (window.HKRuntime && window.HKRuntime.inputArbiter) {
      window.HKRuntime.inputArbiter.popMode('seated');
    }
    if (!fp || silent || !s || !proto) {
      _seatAnim = null;
      if (fp && s) {
        fp.x = s.standPos.x; fp.y = s.standPos.y; fp.z = s.standPos.z;
        fp.eyeH = 1.48; fp.vy = 0; fp.onGround = true;
      }
      return true;
    }
    _seatAnim = proto.createStandAnim(fp, s, { dur: 0.38, standEyeH: 1.48 });
    _toast(`正在起身离开「${s.seatName || '座椅'}」…`, 1200);
    return true;
  }

  function isSeated() {
    return !!(_seated || _seatAnim);
  }

  function pickupHKProp(root, subItem) {
    const wr = _getWR();
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    if (!root || !wr || !wr.heldSlot || !hc || hc.getState()) return false;
    const targetObj = (subItem && subItem.mesh) ? subItem.mesh : root;
    const label = (subItem && subItem.label) || root.name || '便携物品';
    targetObj.userData = targetObj.userData || {};
    targetObj.userData.__hkDynamicBody = true;
    if (root.userData) root.userData.__hkDynamicBody = true;
    const existBody = targetObj.userData.__hkPhysBody;
    if (existBody) {
      existBody.held = true;
      existBody.sleeping = true;
      existBody.vel.set(0, 0, 0);
      existBody.angVel.set(0, 0, 0);
    }
    targetObj.updateMatrixWorld(true);
    const lb = new T.Box3().setFromObject(targetObj);
    if (!targetObj.userData.__hkOrigSize && !lb.isEmpty()) {
      const sz = lb.getSize(new T.Vector3());
      targetObj.userData.__hkOrigSize = { x: sz.x, y: sz.y, z: sz.z };
    }
    const wPos = new T.Vector3();
    targetObj.getWorldPosition(wPos);
    const baseOffsetY = Math.max(0, Math.min(0.45, Number.isFinite(lb.min.y) ? (wPos.y - lb.min.y) : 0));

    const ok = hc.pickup({
      kind: 'hk_portable',
      root,
      mesh: targetObj,
      heldSlot: wr.heldSlot,
      label,
      holdOffset: { x: 0, y: -0.05, z: 0 },
      holdRotation: { x: 0.08, y: -0.35, z: 0 },
      baseOffsetY,
      subItem: subItem || null,
    });
    if (ok) _toast(`✋ 拾取了「${label}」（[E] 轻放此处 · [G] 抛掷丢弃）`, 2200);
    return ok;
  }

  function placeHeldHKProp(cam) {
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    const h = hc && typeof hc.getActiveRecord === 'function' ? hc.getActiveRecord() : null;
    if (!h || h.kind !== 'hk_portable') return false;
    const wr = _getWR();
    const activeCam = cam || (wr && wr.fpCamera);
    const parent = (wr && (wr.dynProps || wr.scene)) || _activeScene || h.origParent;
    const fp = wr && wr.FPController && (wr.FPController.state || wr.FPController);

    let plan = null;
    if (typeof hc.solveWorldPlacement === 'function' && activeCam && wr && wr.scene) {
      plan = hc.solveWorldPlacement({
        scene: wr.scene,
        camera: activeCam,
        heldObj: h.obj,
        heldSlot: wr.heldSlot,
        fp,
        maxDist: 2.75,
      });
      if (plan && !plan.allowed) {
        _toast(`🚫 ${plan.reason || '此处无法平稳放置'}`, 1600);
        return true;
      }
    }
    if (typeof hc.hidePlacementPreview === 'function') hc.hidePlacementPreview();

    let placeW = (plan && plan.worldPos) ? plan.worldPos.clone() : null;
    if (!placeW) {
      const fx = fp ? fp.x : 0, fy = fp ? fp.y : 0, fz = fp ? fp.z : 0;
      const yaw = fp ? fp.yaw : 0;
      const px = fx - Math.sin(yaw) * 1.05;
      const pz = fz - Math.cos(yaw) * 1.05;
      placeW = new T.Vector3(px, _querySurfaceY(px, pz, fy, true), pz);
    }

    let localPos = null;
    if (parent) {
      parent.updateMatrixWorld(true);
      const lp = parent.worldToLocal(placeW.clone());
      const yOff = (plan && Number.isFinite(plan.localMinY)) ? (-plan.localMinY) : h.baseOffsetY;
      localPos = { x: lp.x, y: lp.y + yOff + 0.004, z: lp.z };
    }
    hc.detachToWorld(parent, localPos);
    h.obj.rotation.set(0, (plan && Number.isFinite(plan.yaw)) ? plan.yaw : (fp ? fp.yaw : 0), 0);
    if (h.origScale) h.obj.scale.copy(h.origScale);
    h.obj.userData.__hkDynamicBody = true;
    if (h.root && h.root.userData) h.root.userData.__hkDynamicBody = true;
    const pBody = _ensurePortablePhysicsBody(h, wr);
    if (pBody) {
      pBody.held = false;
      pBody.tipped = false;
      pBody.tipAngle = 0;
      pBody.sleeping = true;
      pBody.vel.set(0, 0, 0);
      pBody.angVel.set(0, 0, 0);
    }
    _toast(`✅ 已轻放「${h.label}」`, 1500);
    return true;
  }

  function _ensurePortablePhysicsBody(h, wr) {
    const phys = wr && wr.Physics3D;
    if (!phys || typeof phys.addBody !== 'function' || !h || !h.obj) return null;
    if (h.obj.userData && h.obj.userData.__hkPhysBody) return h.obj.userData.__hkPhysBody;
    h.obj.userData = h.obj.userData || {};
    if (!h.obj.userData.__hkOrigSize) {
      h.obj.updateMatrixWorld(true);
      const lb = new T.Box3().setFromObject(h.obj);
      if (!lb.isEmpty()) {
        const szV = lb.getSize(new T.Vector3());
        h.obj.userData.__hkOrigSize = { x: szV.x, y: szV.y, z: szV.z };
      }
    }
    const orig = h.obj.userData.__hkOrigSize || { x: 0.16, y: 0.24, z: 0.16 };
    const sx = Math.max(0.06, orig.x || 0.16);
    const sy = Math.max(0.06, orig.y || 0.24);
    const sz = Math.max(0.06, orig.z || 0.16);
    const cls = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
      ? window.HKProps.classifyTipPushAction(h.obj, null)
      : { tippable: sy > Math.max(sx, sz) * 1.15 };
    const restEuler = cls.tippable ? [Math.PI * 0.5, 0] : [0, 0];
    const restHy = cls.tippable ? Math.max(0.04, Math.min(sx, sz) * 0.5) : Math.max(0.03, sy * 0.5);
    const udObj = h.obj.userData || {};
    const volMass = Math.max(0.45, Math.min(8.5, sx * sy * sz * 85));
    const realMass = udObj.spillableContainer ? Math.max(3.2, volMass) : (cls.tippable && sy > 0.45 ? Math.max(1.8, volMass) : volMass);
    const body = phys.addBody(h.obj, {
      name: h.label || '便携物品',
      hx: sx * 0.5,
      hy: sy * 0.5,
      hz: sz * 0.5,
      cy: 0,
      r: Math.max(0.14, Math.max(sx, sz) * 0.55),
      mass: realMass,
      restitution: 0.20,
      friction: 0.88,
      matType: 'can',
      mode: 'tumble',
      restEuler,
      restHy,
      pivotOffsetY: 0,
    });
    if (body) {
      h.obj.userData = h.obj.userData || {};
      h.obj.userData.__hkPhysBody = body;
    }
    return body;
  }

  function throwHeldHKProp(cam) {
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    const h = hc && typeof hc.getActiveRecord === 'function' ? hc.getActiveRecord() : null;
    if (!h || h.kind !== 'hk_portable') return false;
    const wr = _getWR();
    if (typeof hc.hidePlacementPreview === 'function') hc.hidePlacementPreview();
    const activeCam = cam || (wr && wr.fpCamera);
    const parent = (wr && (wr.dynProps || wr.scene)) || _activeScene || h.origParent;
    const spawnW = new T.Vector3();
    const dir = new T.Vector3(0, 0, -1);
    if (wr && wr.heldSlot) wr.heldSlot.getWorldPosition(spawnW);
    else if (activeCam) activeCam.getWorldPosition(spawnW);
    if (activeCam) activeCam.getWorldDirection(dir);
    spawnW.addScaledVector(dir, 0.35);

    let localP = null;
    if (parent) {
      parent.updateMatrixWorld(true);
      localP = parent.worldToLocal(spawnW.clone());
    }
    hc.detachToWorld(parent, localP);
    if (h.origScale) h.obj.scale.copy(h.origScale);
    h.obj.userData.__hkDynamicBody = true;
    if (h.root && h.root.userData) h.root.userData.__hkDynamicBody = true;
    const body = _ensurePortablePhysicsBody(h, wr);
    if (body && wr && wr.Physics3D) {
      body.held = false;
      body.vel.set(dir.x * 5.2, dir.y * 4.2 + 1.85, dir.z * 5.2);
      body.angVel.set((Math.random() - 0.5) * 7.5, (Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 7.5);
      wr.Physics3D.wake(body);
    }
    _toast(`💨 抛出了「${h.label}」`, 1600);
    return true;
  }

  function findAimedHKProp(cam, maxDist = 3.2) {
    if (!cam || _propRoots.length === 0) return null;
    cam.getWorldPosition(_v3A);
    cam.getWorldDirection(_v3B);
    let best = null, bestScore = Infinity;
    for (let i = 0; i < _propRoots.length; i++) {
      const r = _propRoots[i];
      if (!r || !r.visible || (r.userData && r.userData.__hkHeld)) continue;
      const ud = r.userData;
      const elecAim = _getElec(ud);
      const hasAction = !!(
        typeof ud.enterBinocularView === 'function' ||
        isSittableProp(r) ||
        isPortableHKProp(r) ||
        !!ud.containerSpec ||
        !!ud.spillableContainer ||
        !!ud.hkTippable ||
        (elecAim && !elecAim.studioOnly) ||
        (Array.isArray(ud.interactables) && ud.interactables.length) ||
        (Array.isArray(ud.fpPickables) && ud.fpPickables.length) ||
        ud.__vehiclePhysics || ud.__containerPhysics || ud.__tabletopPhysics
      );
      if (!hasAction) continue;
      r.getWorldPosition(_box3.min);
      const dx = _box3.min.x - _v3A.x, dy = (_box3.min.y + 0.5) - _v3A.y, dz = _box3.min.z - _v3A.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist || dist < 0.05) continue;
      const dot = (dx * _v3B.x + dy * _v3B.y + dz * _v3B.z) / dist;
      if (dot < 0.72) continue;
      const score = dist * (1.25 - dot);
      if (score < bestScore) { bestScore = score; best = r; }
    }
    return best;
  }

  function findAction(fp, firstHit) {
    if (window.__hkBinocularActive) {
      return {
        label: '[Z] / [ESC] 退出双筒望远镜镜头',
        run: () => { if (window.HKProps && window.HKProps.exitBinocularView) window.HKProps.exitBinocularView(); },
      };
    }
    if (_seated) {
      return {
        label: `[E] / [Space] / [WASD] 起身离开「${_seated.seatName || '座椅'}」`,
        run: () => standUp(false),
      };
    }
    const heldSt = window.HKRuntime && window.HKRuntime.heldController && window.HKRuntime.heldController.getState();
    if (heldSt && heldSt.kind === 'hk_portable') {
      const wr = _getWR();
      return {
        label: `[E] / [Q] 轻放「${heldSt.label}」  ·  [G] 抛掷丢弃`,
        run: () => placeHeldHKProp(wr && wr.fpCamera),
      };
    }
    if (heldSt && (heldSt.kind === 'tabletopBody' || heldSt.kind === 'containerBody')) {
      const active = _activeHeldRecord();
      if (active) {
        const wr = _getWR();
        const camH = wr && wr.fpCamera;
        const fpState = wr && wr.FPController && (wr.FPController.state || wr.FPController) || fp;
        const plan = (camH && wr && wr.scene && typeof HKRuntime.heldController.solveWorldPlacement === 'function')
          ? HKRuntime.heldController.solveWorldPlacement({
            scene: wr.scene,
            camera: camH,
            heldObj: active.mesh,
            body: active.body,
            tSim: active.tSim,
            cSim: active.cSim,
            heldSlot: wr.heldSlot,
            fp: fpState,
            maxDist: 2.85,
          })
          : null;
        return {
          label: `[E] ${_placementLabel(active, plan)}${_useActionSuffix(active)}  ·  [G] 抛掷`,
          run: () => _placeHeldBodyActive(active, plan, fpState, camH, {}),
        };
      }
    }
    if (heldSt) return null;
    if (!firstHit || !firstHit.object || firstHit.distance > 2.85) return null;
    const root = _findOwningHKRoot(firstHit.object);
    if (!root || !root.visible || (root.userData && root.userData.__hkHeld)) return null;
    const ud = root.userData;
    const name = root.name || '道具';

    // [Stage 3] 子刚体精准指向（TabletopPhysics / ContainerPhysics 独立小件）：优先于外层整体电子/机械交互
    const wrAim = _getWR();
    const camAim = wrAim && wrAim.fpCamera;
    if (!(window.HKRuntime && window.HKRuntime.fpGovernor) && camAim && (ud.__tabletopPhysics || ud.__containerPhysics || ud.foldingChairBody)) {
      const subAim = _findAimedSubBodyFor(camAim, root, 2.85);
      if (subAim && subAim.body && subAim.distance <= firstHit.distance + 0.12) {
        const subAct = _makeSubBodyAction(root, subAim, fp, { camera: camAim });
        if (subAct) return subAct;
      }
    }

    if (typeof ud.enterBinocularView === 'function') {
      return {
        label: `[E] 投币扫视「${name}」  ·  [Z] 切换望远镜镜头`,
        run: () => {
          const elecB = _getElec(ud);
          if (elecB && typeof elecB.trigger === 'function') {
            elecB.trigger();
            if (elecB.statusText) _toast(elecB.statusText + '（按 [Z] 切换目镜镜头）', 2200);
          } else {
            _toast('🔭 按 [Z] 键手动切换双筒望远镜目镜镜头', 2000);
          }
        },
      };
    }
    // [Slice 2] Unified single-engine governor resolution (direct HKProps hits only; providers run after no prop action)
    {
      const gov = window.HKRuntime && window.HKRuntime.fpGovernor;
      const wrGov = _getWR();
      const camGov = wrGov && wrGov.fpCamera;
      if (gov && typeof gov.resolveAction === 'function') {
        const ctxGov = {
          root,
          hitObject: firstHit.object,
          hit: firstHit,
          distance: firstHit.distance,
          hitPoint: firstHit.point || null,
          camera: camGov || null,
          roots: wrGov && wrGov.scene ? wrGov.scene.children : (root ? [root] : []),
          maxDist: 2.85,
          hostKind: 'world',
          fp,
          state: fp,
          holder: fp,
          heldSlot: wrGov && wrGov.heldSlot || null,
          onSeat: (act, cc) => {
            sitOnProp(act.root, (cc && cc.hitPoint) || firstHit.point || null);
            return { handled: true, kind: 'seat' };
          },
          onPickupPortable: (act) => {
            const ok = pickupHKProp(act.root, null);
            return { handled: !!ok, kind: 'portable', feedback: ok ? `拾取了「${act.label || '便携物品'}」` : '' };
          },
        };
        const govAct = gov.resolveAction(ctxGov);
        if (govAct && govAct.kind !== 'provider') {
          return {
            label: govAct.prompt || (window.HKRuntime.interactionRouter && typeof window.HKRuntime.interactionRouter.formatPrompt === 'function'
              ? window.HKRuntime.interactionRouter.formatPrompt(govAct)
              : `[E] ${govAct.label || name}`),
            run: () => {
              const res = gov.executeAction(govAct, ctxGov);
              if (res && res.feedback) _toast(res.feedback, 1700);
              return res;
            },
            _governorAction: govAct,
          };
        }
      }
    }
    const router = window.HKRuntime && window.HKRuntime.interactionRouter;
    const cls = router ? router.classifyTarget(root, firstHit.object) : null;
    // [Class 69] 父级交互绝不遮蔽子物体拾取：若命中 detachables 子件（如手水舍柄杓），交还 systems_core 独立子件管线
    if (cls && cls.kind === 'detachable') return null;

    // 可攀爬木梯（libraryBookshelf 等）：[E] 攀爬/离开 · [Q] 滑移梯子
    if (ud.climbableLadder && (!ud.climbableLadder.node || !router || typeof router.isDescendant !== 'function' || router.isDescendant(firstHit.object, ud.climbableLadder.node))) {
      const lad = ud.climbableLadder;
      const fpL = (wrAim && wrAim.FPController && (wrAim.FPController.state || wrAim.FPController)) || fp;
      const ladLabel = lad.label || name || '木梯';
      const onLad = !!(fpL && fpL.onLadder);
      return {
        label: router && typeof router.formatPrompt === 'function'
          ? router.formatPrompt({ kind: 'ladder', root, target: lad, label: ladLabel })
          : `[E] 攀爬「${ladLabel}」  ·  [Q] 滑移梯子`,
        run: () => {
          const proto = window.HKRuntime && window.HKRuntime.protocols;
          if (!proto) return;
          if (onLad) {
            if (typeof proto.exitLadder === 'function') proto.exitLadder({ fp: fpL, arbiter: window.HKRuntime.inputArbiter });
            _toast('🪜 已离开木梯', 1200);
          } else if (typeof proto.enterLadder === 'function' && proto.enterLadder(root, lad, { fp: fpL, arbiter: window.HKRuntime.inputArbiter })) {
            _toast(`🪜 已上梯：攀爬「${ladLabel}」（W/S 上下 · Space 跳下 · Q 滑移）`, 2200);
          }
        },
      };
    }
    if (isPortableHKProp(root) || (cls && cls.kind === 'portable')) {
      const pCls = (cls && cls.kind === 'portable') ? cls : { kind: 'portable', label: name, tipPush: window.HKProps && window.HKProps.classifyTipPushAction ? window.HKProps.classifyTipPushAction(root, ud.__hkPhysBody) : null };
      return {
        label: router ? router.formatPrompt(pCls) : `[E] 拾取「${name}」  ·  [Q] 推倒`,
        run: () => pickupHKProp(root, null),
      };
    }
    if ((cls && cls.kind === 'container') || ud.containerSpec || ud.__hkContainerCtx) {
      const cTarget = ud.containerSpec || ud.__hkContainerCtx;
      const cCls = (cls && cls.kind === 'container')
        ? cls
        : { kind: 'container', root, target: cTarget, label: (cTarget && cTarget.label) || ud.label || name };
      return {
        label: router ? router.formatPrompt(cCls) : `[E] 交互「${cCls.label}」  ·  [Q] 倾倒/推倒`,
        run: () => {
          const proto = window.HKRuntime && window.HKRuntime.protocols;
          if (!proto || typeof proto.dispatchProtocol !== 'function') return;
          const camC = (wrAim && wrAim.fpCamera) || null;
          if (camC) {
            _subRay.camera = camC;
            _subRay.setFromCamera(_ndcCenter, camC);
          }
          const res = proto.dispatchProtocol('INTERACT', root, {
            camera: camC,
            fp,
            hitObject: firstHit.object,
            raycaster: _subRay,
            maxDist: 2.85,
          });
          if (res && res.feedback) _toast(res.feedback, 1600);
        },
      };
    }
    if ((cls && cls.kind === 'tippable') || ud.spillableContainer || ud.hkTippable) {
      const tCls = (cls && cls.kind === 'tippable') ? cls : { kind: 'tippable', label: name, tipPush: window.HKProps && window.HKProps.classifyTipPushAction ? window.HKProps.classifyTipPushAction(root, ud.__hkPhysBody) : null };
      return {
        label: router ? router.formatPrompt(tCls) : `[Q] 推倒「${name}」`,
        run: () => {},
      };
    }
    // [Class 94 / Stage 3] 载具物理（自行车/推车等）完整第一人称交互：翻倒态 [E] 扶正，直立把手车 [E] 握把推拉/松开，[Q] 踢推
    if (ud.__vehiclePhysics) {
      const vSim = ud.__vehiclePhysics;
      const vName = vSim.label || name;
      const fpV = (wrAim && wrAim.FPController && (wrAim.FPController.state || wrAim.FPController)) || fp;
      const camV = (wrAim && wrAim.fpCamera) || null;
      const grabbedNow = !!(vSim.grabbed || (_grabbedVehicle && _grabbedVehicle.vSim === vSim));
      if (vSim.tipped || Math.abs(vSim.tilt || 0) > 0.45) {
        return {
          label: `[E] 扶正「${vName}」`,
          run: () => {
            const proto = window.HKRuntime && window.HKRuntime.protocols;
            if (!(proto && typeof proto.toggleVehicleGrab === 'function' && _toggleVehicleGrabMain(root, vSim, fpV, { camera: camV }))) {
              if (typeof vSim.rightUp === 'function') vSim.rightUp();
              else if (typeof vSim.right === 'function') vSim.right();
              _toast(`已扶正「${vName}」`, 1400);
            }
          },
        };
      }
      if (!isSittableProp(root) && (vSim.canGrabHandle || vSim.isHandheldCarrier || grabbedNow)) {
        return {
          label: grabbedNow
            ? `[E] 松开「${vName}」  ·  [Q] 踢推`
            : `[E] 推拉「${vName}」  ·  [Q] 踢推`,
          run: () => _toggleVehicleGrabMain(root, vSim, fpV, { camera: camV }),
        };
      }
      if (!isSittableProp(root)) {
        return {
          label: vSim.canTip === false
            ? `[Q] 推动「${vName}」（步行可推滑）`
            : `[Q] 推动 / 侧推翻倒「${vName}」（步行可撞动）`,
          run: () => {},
        };
      }
    }
    if ((cls && cls.kind === 'seat') || isSittableProp(root)) {
      return {
        label: `[E] 坐上「${name}」`,
        run: () => sitOnProp(root, firstHit.point),
      };
    }
    if (cls && cls.kind === 'electronicPart' && cls.target && !cls.target.studioOnly && typeof cls.target.trigger === 'function') {
      const pElec = cls.target;
      const pTag = cls.tag;
      return {
        label: router ? router.formatPrompt(cls) : `[E] ${cls.label}`,
        run: () => {
          pElec.trigger({ tag: pTag, hitObject: firstHit.object });
          if (pElec.statusText) _toast(pElec.statusText, 1800);
        },
      };
    }
    const elec = (cls && cls.kind === 'electronic') ? cls.target : _getElec(ud);
    const hasSubTags = !!(router && typeof router.rootHasInteractTags === 'function' && router.rootHasInteractTags(root));
    if (elec && !elec.studioOnly && typeof elec.trigger === 'function' && !elec.requireDirectTag && !hasSubTags) {
      const hitTag = (elec.id === 'chozubachi') ? 'bambooPipe' : undefined;
      return {
        label: elec.id === 'chozubachi' ? `[E] 切换水流 / 舀水：${name}` : `[E] 互动：${name}`,
        run: () => {
          elec.trigger(hitTag ? { tag: hitTag, hitObject: firstHit.object } : { hitObject: firstHit.object });
          if (elec.statusText) _toast(elec.statusText, 1800);
        },
      };
    }
    return null;
  }

  function handleClick(hitObj, pt) {
    if (!hitObj) return false;
    const root = _findOwningHKRoot(hitObj);
    if (!root || !root.visible || (root.userData && root.userData.__hkHeld)) return false;
    const ud = root.userData;
    const elecClk = _getElec(ud);
    if (typeof ud.enterBinocularView === 'function') {
      if (elecClk && typeof elecClk.trigger === 'function') {
        elecClk.trigger();
        _toast((elecClk.statusText || '望远镜已解锁扫视') + '（按 [Z] 键手动切换望远镜镜头）', 2400);
      } else {
        _toast('🔭 按 [Z] 键手动切换双筒望远镜目镜镜头', 2000);
      }
      return true;
    }
    if (elecClk && !elecClk.studioOnly && typeof elecClk.trigger === 'function') {
      const irClk = window.HKRuntime && window.HKRuntime.interactionRouter;
      const clkTag = (irClk && typeof irClk.findInteractTag === 'function') ? irClk.findInteractTag(hitObj, root) : null;
      const wrClk = _getWR();
      const inFPClk = !!(wrClk && wrClk.FPController && wrClk.FPController.active);
      // [Class 92] 第一人称下含 interactTag 的复合设施必须精准命中子件；全景/沙盘 Orbit 模式下点击整机才触发全局总控
      if (clkTag) {
        elecClk.trigger({ tag: clkTag, hitObject: hitObj });
        if (elecClk.statusText) _toast(elecClk.statusText, 1800);
        return true;
      }
      const hasTagsClk = !!(irClk && typeof irClk.rootHasInteractTags === 'function' && irClk.rootHasInteractTags(root));
      if (!inFPClk || (!hasTagsClk && !elecClk.requireDirectTag)) {
        elecClk.trigger({ hitObject: hitObj });
        if (elecClk.statusText) _toast(elecClk.statusText, 1800);
        return true;
      }
    }
    if (isSittableProp(root)) {
      const wr = _getWR();
      if (wr && wr.FPController && wr.FPController.active) {
        return sitOnProp(root, pt);
      }
      _toast(`🪑 按 [V] 进入第一人称后对准「${root.name || '长椅'}」按 [E] 即可入座`, 2200);
      return true;
    }
    return false;
  }

  function handleHKPropKey(code, cam) {
    const arbiter = window.HKRuntime && window.HKRuntime.inputArbiter;
    const action = arbiter ? arbiter.resolveAction(code) : null;
    if (action === 'RETURN_OR_BINOCULAR' || code === 'KeyZ') {
      if (window.__hkBinocularActive) {
        if (window.HKProps && window.HKProps.exitBinocularView) window.HKProps.exitBinocularView();
        return true;
      }
      const hcZ = window.HKRuntime && window.HKRuntime.heldController;
      if (hcZ && hcZ.getState()) {
        const stZ = hcZ.getState();
        hcZ.returnToOrigin();
        _toast(`已将「${stZ.label || '道具'}」归位放回`, 1600);
        return true;
      }
      const wr = _getWR();
      const fpSt = wr && wr.FPController && (wr.FPController.state || wr.FPController);
      const isFP = !!(fpSt && fpSt.active);
      let binoTarget = null;
      if (isFP && cam) {
        // 第一人称模式：查找 4.5m 内双筒望远镜（以目镜高度 y+1.15m 为判定中心）
        cam.getWorldPosition(_v3A);
        cam.getWorldDirection(_v3B);
        let bestDist = 4.5;
        for (let i = 0; i < _propRoots.length; i++) {
          const r = _propRoots[i];
          if (!r || !r.visible || !r.userData || typeof r.userData.enterBinocularView !== 'function') continue;
          r.getWorldPosition(_box3.min);
          const dx = _box3.min.x - _v3A.x, dy = (_box3.min.y + 1.15) - _v3A.y, dz = _box3.min.z - _v3A.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < bestDist) {
            const dot = dist > 0.05 ? (dx * _v3B.x + dy * _v3B.y + dz * _v3B.z) / dist : 1;
            if (dot > 0.25 || dist < 2.6) { bestDist = dist; binoTarget = r; }
          }
        }
      } else {
        // 沙盘 Orbit 模式：自动定位距当前 controls.target 最近的可见望远镜
        const refPos = (wr && wr.controls && wr.controls.target) ? wr.controls.target : (cam ? cam.getWorldPosition(_v3A) : _v3A.set(0, 0, 0));
        let bestDist = Infinity;
        for (let i = 0; i < _propRoots.length; i++) {
          const r = _propRoots[i];
          if (!r || !r.visible || !r.userData || typeof r.userData.enterBinocularView !== 'function') continue;
          r.getWorldPosition(_box3.min);
          const dist = _box3.min.distanceTo(refPos);
          if (dist < bestDist) { bestDist = dist; binoTarget = r; }
        }
      }
      if (binoTarget) {
        const ok = binoTarget.userData.enterBinocularView();
        if (ok === false) _toast('镜片碎裂且光学系统锈死，无法切换望远镜镜头', 1800);
        return true;
      }
      if (isFP) {
        _toast('请靠近展望台双筒望远镜后再按 [Z] 切换目镜镜头', 1800);
        return true;
      }
      return false;
    }
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    if (action === 'USE_HELD' || code === 'KeyU') {
      if (useUnifiedKeyU(cam)) return true;
      return false;
    }

    if (action === 'THROW' || code === 'KeyG') {
      const st = hc && hc.getState();
      if (st) {
        if (st.kind === 'hk_portable') return throwHeldHKProp(cam);
        const wrG = _getWR();
        const origin = new T.Vector3();
        const dir = new T.Vector3(0, 0.25, -1);
        if (cam) { cam.getWorldPosition(origin); cam.getWorldDirection(dir); }
        const activeG = _activeHeldRecord();
        hc.throwHeld({
          origin,
          originPos: origin,
          direction: dir,
          heldSlot: wrG && wrG.heldSlot,
          held: activeG,
          preferCCD: true,
          worldParent: (wrG && (wrG.dynProps || wrG.scene)) || _activeScene,
        });
        if (typeof hc.hidePlacementPreview === 'function') hc.hidePlacementPreview();
        _toast(`💨 抛出了「${st.label || '道具'}」`);
        return true;
      }
      return false;
    }

    if (action === 'GENTLE_PLACE_OR_TIP' || code === 'KeyQ') {
      // 未手持：[Q] 路由木梯滑移 / 容器倾倒 / 子刚体推踢 / 载具冲击与 Physics3D.bodies 动态刚体统一踢推
      const st = hc && hc.getState();
      if (st) {
        if (st.kind === 'hk_portable') return placeHeldHKProp(cam);
        const activeQ = _activeHeldRecord();
        if (activeQ) {
          const wrP = _getWR();
          const fpP = wrP && wrP.FPController && (wrP.FPController.state || wrP.FPController);
          const camP = cam || (wrP && wrP.fpCamera);
          const planQ = (camP && wrP && wrP.scene && typeof hc.solveWorldPlacement === 'function')
            ? hc.solveWorldPlacement({
              scene: wrP.scene,
              camera: camP,
              heldObj: activeQ.mesh,
              body: activeQ.body,
              tSim: activeQ.tSim,
              cSim: activeQ.cSim,
              heldSlot: wrP.heldSlot,
              fp: fpP,
              maxDist: 2.85,
            })
            : null;
          if (_placeHeldBodyActive(activeQ, planQ, fpP, camP, {})) return true;
        }
        return false;
      }
      // [Slice 2] 未手持 [Q] 统一委托 HKRuntime.fpGovernor（容器倾倒 / 木梯滑移 / 载具推击 / 子刚体推晃）
      {
        const wrQ0 = _getWR();
        const camQ0 = cam || (wrQ0 && wrQ0.fpCamera);
        const govQ = window.HKRuntime && window.HKRuntime.fpGovernor;
        if (govQ && camQ0 && wrQ0 && wrQ0.scene) {
          const aimQ0 = _findAimRoot(camQ0, 2.85);
          if (aimQ0 && aimQ0.root) {
            const fpQ0 = wrQ0.FPController && (wrQ0.FPController.state || wrQ0.FPController) || null;
            camQ0.getWorldDirection(_v3B);
            _subRay.camera = camQ0;
            _subRay.setFromCamera(_ndcCenter, camQ0);
            const ctxQ0 = {
              root: aimQ0.root,
              hitObject: aimQ0.hit.object,
              hit: aimQ0.hit,
              distance: aimQ0.hit.distance,
              hitPoint: aimQ0.hit.point || null,
              camera: camQ0,
              raycaster: _subRay,
              maxDist: 2.85,
              hostKind: 'world',
              fp: fpQ0,
              state: fpQ0,
              holder: fpQ0,
              heldSlot: wrQ0.heldSlot || null,
              dirX: _v3B.x,
              dirZ: _v3B.z,
              strength: 1.85,
            };
            const actQ0 = govQ.resolveAction(ctxQ0);
            if (actQ0 && actQ0.kind !== 'provider') {
              const resQ0 = govQ.executeSecondary(actQ0, ctxQ0);
              if (resQ0 && resQ0.handled) {
                if (resQ0.feedback) _toast(resQ0.feedback, 1400);
                return true;
              }
            }
          }
        }
      }
      // 未手持：若准星指向可攀爬木梯，[Q] 沿滑轨横移木梯
      {
        const wrLq = _getWR();
        const camLq = cam || (wrLq && wrLq.fpCamera);
        const routerLq = window.HKRuntime && window.HKRuntime.interactionRouter;
        const aimL = (camLq && wrLq && wrLq.scene && routerLq) ? _findAimRoot(camLq, 2.85) : null;
        if (aimL && aimL.root && aimL.root.userData && aimL.root.userData.climbableLadder) {
          const ladLq = aimL.root.userData.climbableLadder;
          if (!ladLq.node || (routerLq && routerLq.isDescendant(aimL.hit.object, ladLq.node))) {
            const protoL = window.HKRuntime && window.HKRuntime.protocols;
            if (protoL && typeof protoL.slideLadder === 'function') {
              camLq.getWorldDirection(_v3B);
              protoL.slideLadder(aimL.root, ladLq, _v3B.x >= 0 ? 1 : -1, { camera: camLq });
              _toast('🪜 沿顶部滑轨推动了书架木梯', 1300);
              return true;
            }
          }
        }
      }
      const wrQ = _getWR();
      const phys = wrQ && wrQ.Physics3D;
      const _applyTipOrKick = (body, labelStr) => {
        if (!body || !phys) return false;
        const hLen = Math.hypot(_v3B.x, _v3B.z) || 1;
        const kx = _v3B.x / hLen, kz = _v3B.z / hLen;
        const cls = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
          ? window.HKProps.classifyTipPushAction(body.obj, body)
          : { tippable: false, isTipped: false, qVerb: '踢推' };
        const dispName = labelStr || body.name || (body.obj && body.obj.name) || '物品';
        if (body.mode === 'tippable') {
          if (!cls.isTipped) {
            body.tipped = true;
            body.tipAxisX = kz;
            body.tipAxisZ = -kx;
            phys.applyImpulse(body, kx * 1.45, 0.25, kz * 1.45, 0, 0.4, 0);
            _toast(`💥 推倒了「${dispName}」`, 1400);
          } else {
            phys.applyImpulse(body, kx * 2.15, 0.25, kz * 2.15, 0, 0.55, 0);
            _toast(`🦶 踢推了「${dispName}」`, 1400);
          }
          return true;
        }
        const _capKickVel = () => {
          const hs = Math.hypot(body.vel.x, body.vel.z);
          if (hs > 2.2) { body.vel.x *= 2.2 / hs; body.vel.z *= 2.2 / hs; }
          if (body.vel.y > 0.65) body.vel.y = 0.65;
        };
        if (cls.tippable && !cls.isTipped) {
          if (!body.restEuler || Math.abs(body.restEuler[0]) < 0.5) {
            body.restEuler = [Math.PI * 0.5, 0];
          }
          if (body.obj && body.restHy) {
            body.obj.position.y += Math.max(0.02, body.restHy * 0.25);
          }
          const kScale = Math.max(1.0, Math.min(2.6, (body.mass || 1.0) * 0.85));
          phys.applyImpulse(body, kx * 1.45 * kScale, 0.45 * kScale, kz * 1.45 * kScale, kz * 5.2, 0.35, -kx * 5.2);
          _capKickVel();
          _toast(`💥 推倒了「${dispName}」`, 1400);
          return true;
        }
        const kScale2 = Math.max(1.0, Math.min(2.6, (body.mass || 1.0) * 0.85));
        phys.applyImpulse(body, kx * 1.85 * kScale2, 0.40 * kScale2, kz * 1.85 * kScale2, kz * 4.2, 0.7, -kx * 4.2);
        _capKickVel();
        _toast(`🦶 踢推了「${dispName}」`, 1400);
        return true;
      };
      const _activateLazyPropBody = (root) => {
        if (!root || !phys || !wrQ) return null;
        if (root.userData && root.userData.__hkPhysBody) return root.userData.__hkPhysBody;
        root.userData = root.userData || {};
        root.updateMatrixWorld(true);
        if (!root.userData.__hkOrigSize) {
          const lb = new T.Box3().setFromObject(root);
          if (!lb.isEmpty()) {
            const szV = lb.getSize(new T.Vector3());
            root.userData.__hkOrigSize = { x: szV.x, y: szV.y, z: szV.z };
          }
        }
        const parent = wrQ.dynProps || wrQ.scene || _activeScene;
        if (parent && root.parent !== parent) {
          parent.updateMatrixWorld(true);
          if (typeof parent.attach === 'function') {
            parent.attach(root);
          } else {
            const wp = new T.Vector3(), wq = new T.Quaternion(), ws = new T.Vector3();
            root.matrixWorld.decompose(wp, wq, ws);
            parent.add(root);
            root.position.copy(parent.worldToLocal(wp));
            root.quaternion.copy(wq);
            root.scale.copy(ws);
          }
        }
        root.userData.__hkDynamicBody = true;
        if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') {
          window.HKProps.invalidateColliderCache(root);
        }
        return _ensurePortablePhysicsBody({ obj: root, root, label: root.name || '道具' }, wrQ);
      };

      // 优先做一次准星精确射线检测（与 HUD 提示 100% 对齐，避免矮物体视角锥漏检）
      let rayHKRoot = null;
      let rayPhysBody = null;
      if (cam && wrQ && wrQ.scene) {
        cam.getWorldPosition(_v3A);
        cam.getWorldDirection(_v3B);
        const routerQ = window.HKRuntime && window.HKRuntime.interactionRouter;
        const rHits = routerQ ? routerQ.raycastHits(cam, wrQ.scene.children, { maxDist: 2.95 }) : [];
        for (let hi = 0; hi < rHits.length; hi++) {
          const o = rHits[hi].object;
          if (!o || !o.visible) continue;
          // 检查是否命中现有 Physics3D 物体
          if (phys && Array.isArray(phys.bodies)) {
            let cur = o;
            while (cur && !rayPhysBody) {
              if (cur.userData && cur.userData.__hkPhysBody && !cur.userData.__hkPhysBody.held) {
                rayPhysBody = cur.userData.__hkPhysBody;
                break;
              }
              for (let bi = 0; bi < phys.bodies.length; bi++) {
                if (phys.bodies[bi] && !phys.bodies[bi].held && phys.bodies[bi].obj === cur) {
                  rayPhysBody = phys.bodies[bi];
                  break;
                }
              }
              cur = cur.parent;
            }
            if (rayPhysBody) break;
          }
          const candRoot = _findOwningHKRoot(o);
          if (candRoot && candRoot.visible && !(candRoot.userData && candRoot.userData.__hkHeld)) {
            const cud = candRoot.userData || {};
            if (isPortableHKProp(candRoot) || cud.spillableContainer || cud.hkTippable || cud.containerSpec || cud.__vehiclePhysics || cud.__tabletopPhysics || cud.__containerPhysics) {
              rayHKRoot = candRoot;
              break;
            }
          }
          break;
        }
      }
      if (rayPhysBody) {
        return _applyTipOrKick(rayPhysBody, rayPhysBody.name);
      }
      // [Stage 3] 子刚体 Q 踢推（TabletopPhysics 独立甜品/工具/瓶罐）
      if (rayHKRoot && cam && (rayHKRoot.userData.__tabletopPhysics || rayHKRoot.userData.__containerPhysics)) {
        const subQ = _findAimedSubBodyFor(cam, rayHKRoot, 2.95);
        if (subQ && subQ.body) {
          const aimQ = _findAimRoot(cam, 2.95);
          if (!aimQ || aimQ.hit.distance + 0.35 >= subQ.distance) {
            if (subQ.kind === 'tabletop' && subQ.sim && typeof subQ.sim.pushBody === 'function') {
              cam.getWorldDirection(_v3B);
              subQ.sim.pushBody(subQ.body, _v3B.x, _v3B.z, 1.95);
              const clsSubQ = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
                ? window.HKProps.classifyTipPushAction(subQ.body.mesh || subQ.body.pivot, subQ.body)
                : { qVerb: '踢推' };
              _toast(`💥 ${clsSubQ.qVerb === '推倒' ? '推倒了' : '踢推了'}「${subQ.body.label || '物品'}」！`, 1300);
              return true;
            }
          }
        }
      }
      // 未手持时精确瞄准可攀爬木梯：Q 滑移
      if (rayHKRoot && rayHKRoot.userData && rayHKRoot.userData.climbableLadder && cam) {
        const ladQ = rayHKRoot.userData.climbableLadder;
        const aimLad = _findAimRoot(cam, 2.95);
        if (aimLad && aimLad.hit && (!ladQ.node || (window.HKRuntime.interactionRouter && window.HKRuntime.interactionRouter.isDescendant(aimLad.hit.object, ladQ.node)))) {
          const protoQ = window.HKRuntime && window.HKRuntime.protocols;
          if (protoQ && typeof protoQ.slideLadder === 'function') {
            cam.getWorldDirection(_v3B);
            protoQ.slideLadder(rayHKRoot, ladQ, _v3B.x >= 0 ? 1 : -1, { camera: cam });
            _toast('🪜 沿顶部滑轨推动了书架木梯', 1300);
            return true;
          }
        }
      }

      if (rayHKRoot && !(rayHKRoot.userData && (rayHKRoot.userData.__vehiclePhysics || rayHKRoot.userData.__tabletopPhysics || rayHKRoot.userData.__containerPhysics)) && (isPortableHKProp(rayHKRoot) || rayHKRoot.userData.spillableContainer || rayHKRoot.userData.hkTippable)) {
        const lazyB = _activateLazyPropBody(rayHKRoot);
        if (lazyB) return _applyTipOrKick(lazyB, rayHKRoot.name);
      }

      if (cam && phys && Array.isArray(phys.bodies)) {
        cam.getWorldPosition(_v3A);
        cam.getWorldDirection(_v3B);
        let bestB = null, bestD = 2.6;
        for (let i = 0; i < phys.bodies.length; i++) {
          const b = phys.bodies[i];
          if (!b || b.held || !b.obj) continue;
          const dx = b.obj.position.x - _v3A.x, dy = (b.obj.position.y + (b.cy || 0)) - _v3A.y, dz = b.obj.position.z - _v3A.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < bestD && dist > 0.05) {
            const dot = (dx * _v3B.x + dy * _v3B.y + dz * _v3B.z) / dist;
            if (dot > 0.55) { bestD = dist; bestB = b; }
          }
        }
        if (bestB) {
          return _applyTipOrKick(bestB, bestB.name);
        }
      }
      const targetQ = rayHKRoot || findAimedHKProp(cam, 3.2);
      if (targetQ && window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.wakeProp === 'function') window.HKRuntime.lifecycle.wakeProp(targetQ, 5.0);
      if (targetQ && !(targetQ.userData && (targetQ.userData.__vehiclePhysics || targetQ.userData.__tabletopPhysics || targetQ.userData.__containerPhysics)) && (isPortableHKProp(targetQ) || (targetQ.userData && (targetQ.userData.spillableContainer || targetQ.userData.hkTippable)))) {
        cam.getWorldDirection(_v3B);
        const lazyB = _activateLazyPropBody(targetQ);
        if (lazyB) return _applyTipOrKick(lazyB, targetQ.name);
      }
      if (!targetQ) return false;
      const ud = targetQ.userData;
      if (ud.__vehiclePhysics) {
        cam.getWorldDirection(_v3B);
        const ryQ = targetQ.rotation ? (targetQ.rotation.y || 0) : 0;
        const cQ = Math.cos(ryQ), sQ = Math.sin(ryQ);
        const lDxQ = _v3B.x * cQ - _v3B.z * sQ;
        const lDzQ = _v3B.x * sQ + _v3B.z * cQ;
        if (typeof ud.__vehiclePhysics.applyImpulse === 'function') {
          ud.__vehiclePhysics.applyImpulse(lDxQ, lDzQ, 1.65, null, true);
          _toast(ud.__vehiclePhysics.isFurniture ? `推动了「${ud.__vehiclePhysics.label || '家具'}」` : '轻推了载具');
          return true;
        }
        if (typeof ud.__vehiclePhysics.kick === 'function') {
          ud.__vehiclePhysics.kick(lDxQ, lDzQ, 2.2);
          _toast('轻推了载具');
          return true;
        }
      }
      if (ud.__tabletopPhysics && Array.isArray(ud.__tabletopPhysics.bodies) && ud.__tabletopPhysics.bodies.length > 0 && typeof ud.__tabletopPhysics.pushBody === 'function') {
        cam.getWorldDirection(_v3B);
        const _subBest = _findAimedSubBodyFor(cam, targetQ, 2.95);
        const _pushTarget = (_subBest && _subBest.kind === 'tabletop' && _subBest.body) ? _subBest.body : ud.__tabletopPhysics.bodies[0];
        ud.__tabletopPhysics.pushBody(_pushTarget, _v3B.x, _v3B.z, 1.95);
        _toast(_pushTarget && _pushTarget.label ? `推晃了「${_pushTarget.label}」` : '推晃了物件');
        return true;
      }
      if ((ud.containerSpec || ud.__hkContainerCtx) && window.HKRuntime && window.HKRuntime.protocols) {
        if (cam) cam.getWorldDirection(_v3B);
        const dp = window.HKRuntime.protocols.dispatchProtocol('GENTLE_PLACE_OR_TIP', targetQ, {
          camera: cam, dirX: _v3B.x, dirZ: _v3B.z, strength: 1.85, fp: wrQ && wrQ.FPController && (wrQ.FPController.state || wrQ.FPController),
        });
        if (dp && dp.handled) {
          _toast(dp.feedback || `倾倒了「${targetQ.name || '容器'}」`, 1600);
          return true;
        }
      }
      if (ud.__containerPhysics && typeof ud.__containerPhysics.nudge === 'function') {
        cam.getWorldDirection(_v3B);
        ud.__containerPhysics.nudge(_v3B.x * 1.4, _v3B.z * 1.4);
        _toast('推晃了容器');
        return true;
      }
      return false;
    }

    const target = findAimedHKProp(cam, 3.2);
    if (!target) return false;
    const ud = target.userData;

    if (action === 'INTERACT' || code === 'KeyE') {
      const activeE = _activeHeldRecord();
      if (activeE && (activeE.kind === 'tabletopBody' || activeE.kind === 'containerBody')) {
        const wrE = _getWR();
        const fpE = wrE && wrE.FPController && (wrE.FPController.state || wrE.FPController);
        const camE = cam || (wrE && wrE.fpCamera) || (wrE && wrE.camera);
        const planE = (camE && wrE && wrE.scene && typeof hc.solveWorldPlacement === 'function')
          ? hc.solveWorldPlacement({
            scene: wrE.scene, camera: camE, heldObj: activeE.mesh, body: activeE.body,
            tSim: activeE.tSim, cSim: activeE.cSim, heldSlot: wrE.heldSlot, fp: fpE, maxDist: 2.85,
          })
          : null;
        if (_placeHeldBodyActive(activeE, planE, fpE, camE, {})) return true;
      }
      if (hc && hc.isAnyHeld && hc.isAnyHeld({ fp: _getWR() && _getWR().FPController && (_getWR().FPController.state || _getWR().FPController) })) {
        return false;
      }
      // [Slice 2] 第一人称 [E] 统一委托 HKRuntime.fpGovernor 解析并执行直接 HKProps 动作
      {
        const wrEGov = _getWR();
        const camEGov = cam || (wrEGov && wrEGov.fpCamera) || (wrEGov && wrEGov.camera);
        const fpEGov = (wrEGov && wrEGov.FPController && (wrEGov.FPController.state || wrEGov.FPController)) || null;
        const govE = window.HKRuntime && window.HKRuntime.fpGovernor;
        if (govE && camEGov && wrEGov && wrEGov.scene) {
          const aimEGov = _findAimRoot(camEGov, 2.85);
          if (aimEGov && aimEGov.root) {
            _subRay.camera = camEGov;
            _subRay.setFromCamera(_ndcCenter, camEGov);
            const ctxEGov = {
              root: aimEGov.root,
              hitObject: aimEGov.hit.object,
              hit: aimEGov.hit,
              distance: aimEGov.hit.distance,
              hitPoint: aimEGov.hit.point || null,
              camera: camEGov,
              raycaster: _subRay,
              maxDist: 2.85,
              hostKind: 'world',
              fp: fpEGov,
              state: fpEGov,
              holder: fpEGov,
              heldSlot: wrEGov.heldSlot || null,
              onSeat: (act, cc) => {
                sitOnProp(act.root, (cc && cc.hitPoint) || aimEGov.hit.point || null);
                return { handled: true, kind: 'seat' };
              },
              onPickupPortable: (act) => {
                const ok = pickupHKProp(act.root, null);
                return { handled: !!ok, kind: 'portable', feedback: ok ? `拾取了「${act.label || '便携物品'}」` : '' };
              },
            };
            const actEGov = govE.resolveAction(ctxEGov);
            if (actEGov && actEGov.kind !== 'provider') {
              const resEGov = govE.executeAction(actEGov, ctxEGov);
              if (resEGov && resEGov.feedback) _toast(resEGov.feedback, 1600);
              if (!resEGov || resEGov.handled !== false) return true;
            }
          }
        }
      }
      // [Stage 3] 精准准星射线统一路由：木梯 / 容器盖 / 子刚体 / 载具握把
      {
        const wrE = _getWR();
        const camE = cam || (wrE && wrE.fpCamera) || (wrE && wrE.camera);
        const fpE = (wrE && wrE.FPController && (wrE.FPController.state || wrE.FPController)) || null;
        const aimE = _findAimRoot(camE, 2.85);
        if (aimE && aimE.root) {
          const rootE = aimE.root;
          const udE = rootE.userData || {};
          const routerE = window.HKRuntime && window.HKRuntime.interactionRouter;
          const protoE = window.HKRuntime && window.HKRuntime.protocols;
          if (udE.climbableLadder && (!udE.climbableLadder.node || (routerE && routerE.isDescendant(aimE.hit.object, udE.climbableLadder.node)))) {
            if (protoE) {
              if (fpE && fpE.onLadder) {
                protoE.exitLadder({ fp: fpE, arbiter: window.HKRuntime.inputArbiter });
                _toast('🪜 已离开木梯', 1200);
              } else if (protoE.enterLadder(rootE, udE.climbableLadder, { fp: fpE, arbiter: window.HKRuntime.inputArbiter })) {
                _toast('🪜 已上梯：按 W/S 上下攀爬 · Q 滑移梯子', 1800);
              }
              return true;
            }
          }
          if (udE.__vehiclePhysics) {
            const vE = udE.__vehiclePhysics;
            if (vE.tipped || Math.abs(vE.tilt || 0) > 0.45 || vE.canGrabHandle || vE.isHandheldCarrier || vE.grabbed) {
              if (_toggleVehicleGrabMain(rootE, vE, fpE, { camera: camE })) return true;
            }
          }
          if ((udE.containerSpec || udE.__hkContainerCtx) && protoE && typeof protoE.dispatchProtocol === 'function') {
            if (routerE && typeof routerE.classifyTarget === 'function') {
              const clsE = routerE.classifyTarget(rootE, aimE.hit.object);
              if (clsE && clsE.kind === 'detachable') {
                // 交由下方通用 detachables 处理
              } else {
                _subRay.camera = camE;
                _subRay.setFromCamera(_ndcCenter, camE);
                const dpE = protoE.dispatchProtocol('INTERACT', rootE, {
                  camera: camE, fp: fpE, hitObject: aimE.hit.object, raycaster: _subRay, maxDist: 2.85,
                });
                if (dpE && dpE.handled) {
                  _toast(dpE.feedback || `已交互「${rootE.name || '容器'}」`, 1600);
                  return true;
                }
              }
            }
          }
          if (udE.__tabletopPhysics || udE.__containerPhysics) {
            _subRay.camera = camE;
            _subRay.setFromCamera(_ndcCenter, camE);
            const subE = (routerE && typeof routerE.findAimedSubBody === 'function') ? routerE.findAimedSubBody(_subRay, rootE, 2.85) : null;
            if (subE && subE.body && subE.distance <= aimE.hit.distance + 0.12) {
              const subAct = _makeSubBodyAction(rootE, subE, fpE, { camera: camE });
              if (subAct && typeof subAct.run === 'function') { subAct.run(); return true; }
            }
          }
        }
      }
      if (isPortableHKProp(target)) {
        return pickupHKProp(target, null);
      }
      if (isSittableProp(target)) {
        return sitOnProp(target, null);
      }
      if (ud.__vehiclePhysics && (ud.__vehiclePhysics.tipped || Math.abs(ud.__vehiclePhysics.tilt || 0) > 0.45)) {
        if (typeof ud.__vehiclePhysics.rightUp === 'function') ud.__vehiclePhysics.rightUp();
        else if (typeof ud.__vehiclePhysics.right === 'function') ud.__vehiclePhysics.right();
        _toast(`已扶正「${ud.__vehiclePhysics.label || target.name || '载具'}」`, 1400);
        return true;
      }
      if (Array.isArray(ud.interactables) && ud.interactables.length > 0) {
        const ctrl = ud.interactables[0];
        if (ctrl && typeof ctrl.setValue === 'function') {
          const nextV = (ctrl.value || 0) > 0.5 ? 0 : 1;
          ctrl.setValue(nextV);
          _refreshRootDoors(target);
          _toast(`${nextV > 0.5 ? '打开' : '关闭'}了「${ctrl.label || '开关'}」`);
          return true;
        }
      }
      if (Array.isArray(ud.fpPickables) && ud.fpPickables.length > 0) {
        const pick = ud.fpPickables[0];
        const wrPick = _getWR();
        const pickMesh = pick && (pick.node || pick.mesh || pick.obj);
        if (hc && pickMesh && wrPick && wrPick.heldSlot) {
          const ok = hc.pickup({
            kind: 'fpPickable',
            root: target,
            mesh: pickMesh,
            heldSlot: wrPick.heldSlot,
            label: pick.label || target.name || '小件道具',
            onUse: pick.use || pick.onUse || null,
          });
          if (ok) {
            _toast(`拾取了「${pick.label || target.name || '小件道具'}」（[U] 使用 / [Q] 轻放 / [G] 抛出）`);
            return true;
          }
        }
        return false;
      }
      const elecE = _getElec(ud);
      const irKeyE = window.HKRuntime && window.HKRuntime.interactionRouter;
      const hasTagsE = !!(irKeyE && typeof irKeyE.rootHasInteractTags === 'function' && irKeyE.rootHasInteractTags(target));
      if (elecE && !elecE.studioOnly && typeof elecE.trigger === 'function' && !elecE.requireDirectTag && !hasTagsE) {
        elecE.trigger();
        _toast(elecE.statusText || '触发了道具交互', 1800);
        return true;
      }
    }
    return false;
  }

  // =========================================================================
  // 3. 05 受控物理灯光 6 盏动态灯滞回裁剪器（HKLightBudgetGovernor）
  // =========================================================================
  function collectLocalLights(targetScene) {
    const sc = targetScene || _activeScene || window.scene || (window.__hkStudio && window.__hkStudio.scene) || (typeof scene !== 'undefined' ? scene : null);
    if (!sc) return;
    _activeScene = sc;
    _localLights.length = 0;
    stats.rectAreaLights = 0;
    stats.lowDecayLights = 0;
    const fl = window.fpFlashlight || (typeof fpFlashlight !== 'undefined' ? fpFlashlight : null);
    sc.traverse((o) => {
      if (!o) return;
      if (o.isRectAreaLight) stats.rectAreaLights++;
      if (o.isPointLight || o.isSpotLight) {
        if (o.decay != null && o.decay < 1.5) stats.lowDecayLights++;
        const isFl = (o === fl) || (o.isSpotLight && o.distance >= 17.5 && o.angle < 0.85);
        _localLights.push({
          light: o,
          targetIntensity: o.intensity,
          lastApplied: o.intensity,
          weight: o.intensity > 0.001 ? 1.0 : 0.0,
          inBand: false,
          isFlashlight: isFl,
          distSq: 0,
          pos: new T.Vector3(),
        });
      }
    });
    stats.totalLocalLights = _localLights.length;
  }

  const _candIdx = [];
  function stepLightBudgetGovernor(dt, cam) {
    if (!cam || _localLights.length === 0) return;
    const isStudio = stats.mode === 'studio';
    if (isStudio && window.__hkStudio && window.__hkStudio.controls && window.__hkStudio.controls.target) {
      // 工坊第三人称轨道相机常距展台 20~35m，必须以展台焦点(controls.target)为测距基准，避免误关展台主灯
      _v3A.copy(window.__hkStudio.controls.target);
    } else if (isStudio) {
      _v3A.set(0, 1.0, 0);
    } else {
      cam.getWorldPosition(_v3A);
    }

    const ENTER_SQ = isStudio ? (60.0 * 60.0) : (18.0 * 18.0);
    const EXIT_SQ  = isStudio ? (70.0 * 70.0) : (22.0 * 22.0);
    const MAX_ACTIVE = stats.maxActiveBudget; // 6
    const tau = 0.25;
    const blend = Math.min(1, 1 - Math.exp(-Math.max(0.001, dt) / tau));

    _candIdx.length = 0;
    let pinnedCount = 0;
    stats.flashlightPinned = false;

    for (let i = 0; i < _localLights.length; i++) {
      const rec = _localLights[i];
      const L = rec.light;
      // 捕获外部昼夜/交互脚本刚刚写入的新目标强度
      if (Math.abs(L.intensity - rec.lastApplied) > 1e-4) {
        rec.targetIntensity = L.intensity;
      }
      if (rec.isFlashlight) {
        if (rec.targetIntensity > 0.001) {
          pinnedCount++;
          stats.flashlightPinned = true;
        }
        rec.lastApplied = rec.targetIntensity;
        L.intensity = rec.targetIntensity;
        continue;
      }
      L.getWorldPosition(rec.pos);
      const dx = rec.pos.x - _v3A.x, dy = rec.pos.y - _v3A.y, dz = rec.pos.z - _v3A.z;
      rec.distSq = dx * dx + dy * dy + dz * dz;
      // 滞回带（18m 入场，22m 退场）防边界抖动
      if (!rec.inBand && rec.distSq <= ENTER_SQ) rec.inBand = true;
      else if (rec.inBand && rec.distSq > EXIT_SQ) rec.inBand = false;

      if (rec.inBand && rec.targetIntensity > 0.001) {
        _candIdx.push(i);
      }
    }

    // 按距相机距离升序选出剩余配额内的最近光源
    _candIdx.sort((a, b) => _localLights[a].distSq - _localLights[b].distSq);
    const remainSlots = Math.max(0, MAX_ACTIVE - pinnedCount);
    const chosenSet = new Set();
    for (let k = 0; k < Math.min(remainSlots, _candIdx.length); k++) {
      chosenSet.add(_candIdx[k]);
    }

    let activeCount = pinnedCount;
    for (let i = 0; i < _localLights.length; i++) {
      const rec = _localLights[i];
      if (rec.isFlashlight) continue;
      const wantOn = chosenSet.has(i);
      const targetW = wantOn ? 1.0 : 0.0;
      let nextW = isStudio ? targetW : (rec.weight + (targetW - rec.weight) * blend);
      if (!isStudio && Math.abs(nextW - rec.weight) > 0.12) {
        nextW = rec.weight + Math.sign(nextW - rec.weight) * 0.12;
      }
      let nextI = rec.targetIntensity * nextW;
      if (!isStudio) {
        // 物理高光强灯（decay=2.0 时强度可达 10~20）按比例限幅，普通灯按 0.12 限幅，防止跨越边界瞬闪或爬升过慢
        const maxStep = Math.max(0.12, Math.abs(rec.targetIntensity) * 0.12);
        const prevI = rec.lastApplied;
        if (Math.abs(nextI - prevI) > maxStep) {
          nextI = prevI + Math.sign(nextI - prevI) * maxStep;
        }
      }
      if (nextI < 0.002 && !wantOn) nextI = 0;
      const deltaW = Math.abs(nextW - rec.weight);
      if (deltaW > stats.maxLightDelta && !rec.isFlashlight) stats.maxLightDelta = deltaW;

      rec.weight = nextW;
      rec.light.intensity = nextI;
      rec.lastApplied = nextI;
      if (nextI > 0.001) activeCount++;
    }

    // 硬性保证活跃局部灯总数不超过预算上限
    if (activeCount > MAX_ACTIVE) {
      let excess = activeCount - MAX_ACTIVE;
      for (let i = _localLights.length - 1; i >= 0 && excess > 0; i--) {
        const rec = _localLights[i];
        if (!rec.isFlashlight && !chosenSet.has(i) && rec.light.intensity > 0.001) {
          rec.light.intensity = 0;
          rec.lastApplied = 0;
          rec.weight = 0;
          excess--;
          activeCount--;
        }
      }
    }
    stats.activeLocalLights = activeCount;
  }

  // =========================================================================
  // 4. 生命周期初始化与主循环 tick
  // =========================================================================
  function syncScene(targetScene, focusRoot) {
    stats.initialized = true;
    stats.maxLightDelta = 0;
    disposeDebugOverlay();
    syncBroadphaseAndColliders(targetScene, focusRoot);
    collectLocalLights(targetScene);
    if (_debugVisible) toggleDebugOverlay(true, targetScene);
  }

  function init() {
    if (stats.initialized) return;
    stats.initialized = true;
    syncBroadphaseAndColliders();
    collectLocalLights();

    if (!window.__hkStudio) {
      window.addEventListener('keydown', (e) => {
        const act = window.HKRuntime && window.HKRuntime.inputArbiter ? window.HKRuntime.inputArbiter.resolveAction(e.code) : null;
        if ((act === 'COLLIDER_OR_OPTICS_TOGGLE' || e.code === 'KeyB') && !e.repeat) {
          if (window.__COLLIDER_VIS__) return;
          toggleDebugOverlay();
        }
      });
    }
  }

  function tick(dt, activeCam, inFP) {
    if (!stats.initialized) init();

    // [Stage 3] 主世界手持载具握把推拉/提起步进 + 扫掠 CCD 抛掷物刚体步进
    const wrGrab = _getWR();
    const fpGrab = wrGrab && wrGrab.FPController && (wrGrab.FPController.state || wrGrab.FPController);
    if (_grabbedVehicle) {
      if (!fpGrab || !fpGrab.active || !_grabbedVehicle.vSim || !_grabbedVehicle.vSim.grabbed) {
        if (_grabbedVehicle.vSim) _grabbedVehicle.vSim.grabbed = false;
        _grabbedVehicle = null;
      } else {
        const protoGrab = window.HKRuntime && window.HKRuntime.protocols;
        const keepGrab = (protoGrab && typeof protoGrab.stepVehicleGrab === 'function')
          ? protoGrab.stepVehicleGrab(dt, { state: fpGrab, fp: fpGrab, grabbed: _grabbedVehicle })
          : false;
        if (!keepGrab) {
          _grabbedVehicle.vSim.grabbed = false;
          _toast(`推车受阻已松开「${_grabbedVehicle.vSim.label || '载具'}」`, 1400);
          _grabbedVehicle = null;
        }
      }
    }
    if (window.HKRuntime && window.HKRuntime.heldController && typeof window.HKRuntime.heldController.stepThrownBodies === 'function') {
      window.HKRuntime.heldController.stepThrownBodies(dt);
    }

    // 更新 15m 内活跃动态 HKProps（载具/容器/桌台），仅在位姿发生真实变化时增量更新 SpatialHash2D 脏桶（零空转）
    if (activeCam && _dynamicPropEntries.length > 0) {
      activeCam.getWorldPosition(_v3A);
      for (let i = 0; i < _dynamicPropEntries.length; i++) {
        const ent = _dynamicPropEntries[i];
        const poseNode = ent.rollNode || ent.root;
        poseNode.getWorldPosition(_v3B);
        if (_v3A.distanceToSquared(_v3B) > 225) continue; // > 15m 休眠
        const isHeldNow = !!(ent.root.userData && ent.root.userData.__hkHeld);
        if (isHeldNow) {
          if (!ent.wasHeld && _spatialHash && ent.parts) {
            ent.wasHeld = true;
            for (let pi = 0; pi < ent.parts.length; pi++) {
              if (typeof _spatialHash.removeDynamic === 'function') _spatialHash.removeDynamic(ent.parts[pi].id);
            }
          }
          continue;
        }
        const justReleased = ent.wasHeld;
        if (justReleased) ent.wasHeld = false;
        const vMoved = !!(ent.vSim && (Math.abs(ent.vSim.vx) > 1e-4 || Math.abs(ent.vSim.vz) > 1e-4 || Math.abs(ent.vSim.vy || 0) > 1e-4 || Math.abs(ent.vSim.tiltVel) > 1e-4 || ent.vSim.rightingAnim || ent.vSim.grabbed || !ent.vSim._worldGrounded));
        const cMoved = !!(ent.cSim && ent.cSim.awake);
        const tMoved = !!(ent.tSim && ent.tSim.awake);
        // [Class 94] 第一人称步行撞推载具（自行车/推车）：仅在玩家真实朝载具步行逼近时施力，严禁静止站立每帧幽灵推射！
        if (ent._pushCD > 0) ent._pushCD = Math.max(0, ent._pushCD - (dt || 0.016));
        if (inFP && ent.vSim && !ent.vSim.grabbed && typeof ent.vSim.applyImpulse === 'function') {
          const wrV = _getWR();
          const fpV = wrV && wrV.FPController && (wrV.FPController.state || wrV.FPController);
          if (fpV && fpV.active && Math.abs((fpV.y || 0) - _v3B.y) < 1.15) {
            const safeDt = Math.max(0.008, dt || 0.016);
            const fpVx = Number.isFinite(ent._lastFpX) ? (fpV.x - ent._lastFpX) / safeDt : 0;
            const fpVz = Number.isFinite(ent._lastFpZ) ? (fpV.z - ent._lastFpZ) / safeDt : 0;
            ent._lastFpX = fpV.x;
            ent._lastFpZ = fpV.z;
            const dxV = _v3B.x - fpV.x, dzV = _v3B.z - fpV.z;
            const distV = Math.hypot(dxV, dzV);
            const minDV = (fpV.radius || 0.30) + Math.max(ent.vSim.halfW || 0.28, 0.34) + 0.08;
            if (distV < minDV && distV > 1e-4) {
              const pnx = dxV / distV, pnz = dzV / distV;
              const approachV = fpVx * pnx + fpVz * pnz;
              if (approachV > 0.14 && !(ent._pushCD > 0)) {
                const ryV = ent.root.rotation ? (ent.root.rotation.y || 0) : 0;
                const cV = Math.cos(ryV), sV = Math.sin(ryV);
                ent.vSim.applyImpulse(pnx * cV - pnz * sV, pnx * sV + pnz * cV, Math.min(0.85, approachV * 0.34), null, false);
                ent._pushCD = 0.14;
              }
            }
          }
        }
        const _curFid = window.__HIKARI_FRAME_ID || 0;
        if (ent.vSim && typeof ent.vSim.update === 'function' && (!_curFid || ent.vSim.__hkLastTickFrame !== _curFid)) {
          ent.vSim.update(dt);
          if (_curFid) ent.vSim.__hkLastTickFrame = _curFid;
        }
        if (ent.cSim && typeof ent.cSim.update === 'function' && (!_curFid || ent.cSim.__hkLastTickFrame !== _curFid)) {
          ent.cSim.update(dt);
          if (_curFid) ent.cSim.__hkLastTickFrame = _curFid;
        }
        if (ent.tSim && typeof ent.tSim.update === 'function' && (!_curFid || ent.tSim.__hkLastTickFrame !== _curFid)) {
          ent.tSim.update(dt);
          if (_curFid) ent.tSim.__hkLastTickFrame = _curFid;
        }
        ent.root.updateMatrixWorld(true);
        const pe = poseNode.matrixWorld && poseNode.matrixWorld.elements;
        const poseSig = pe
          ? `${pe[0].toFixed(3)},${pe[5].toFixed(3)},${pe[10].toFixed(3)},${pe[12].toFixed(3)},${pe[13].toFixed(3)},${pe[14].toFixed(3)}`
          : '';
        const poseChanged = justReleased || (poseSig !== ent.lastPoseSig);
        if (_spatialHash && (vMoved || cMoved || tMoved || poseChanged)) {
          ent.lastPoseSig = poseSig;
          if (ent.ir && ent.ir.count > 0) {
            K.refreshColliderIRWorldBounds(ent.ir);
            for (let pi = 0; pi < ent.parts.length; pi++) {
              const part = ent.parts[pi];
              if (part.irIdx >= 0 && _fillBoxFromIR(ent.ir, part.irIdx, part.box)) {
                _spatialHash.upsertDynamic(part.id, part.box);
              }
            }
          } else if (ent.parts && ent.parts[0]) {
            _box3.setFromObject(ent.root);
            const db = ent.parts[0].box;
            db.minX = db.x0 = _box3.min.x; db.maxX = db.x1 = _box3.max.x;
            db.minY = db.y0 = _box3.min.y; db.maxY = db.y1 = _box3.max.y;
            db.minZ = db.z0 = _box3.min.z; db.maxZ = db.z1 = _box3.max.z;
            _spatialHash.upsertDynamic(ent.parts[0].id, db);
          }
        }
      }
      // 15m 活跃簇跨载具/静态墙接触求解（仅在有真实运动或周边静态墙时触发，零空转）
      if (_contactSolver) {
        const activeBodies = [];
        const _wcTmp = { x: 0, z: 0 };
        for (let i = 0; i < _dynamicPropEntries.length; i++) {
          const ent = _dynamicPropEntries[i];
          if (!ent.vSim) continue;
          ent.root.getWorldPosition(_v3B);
          if (_v3A.distanceToSquared(_v3B) > 225) continue;
          const v = ent.vSim;
          if (Math.abs(v.vx) > 1e-4 || Math.abs(v.vz) > 1e-4 || v.grabbed) {
            let cx = _v3B.x, cz = _v3B.z;
            if (typeof v.getWorldCenterXZ === 'function') {
              const wc = v.getWorldCenterXZ(_wcTmp) || _wcTmp;
              cx = wc.x; cz = wc.z;
            }
            activeBodies.push({
              x: cx, z: cz,
              hx: (v.halfW || 0.35), hz: (v.halfL || 0.55),
              yaw: (v.yaw != null ? v.yaw : (ent.root.rotation.y || 0)),
              vx: v.vx || 0, vz: v.vz || 0, mass: v.mass || 18,
              layer: K.COLLISION_LAYER.VEHICLE, mask: K.COLLISION_MASK.VEHICLE, _ref: ent,
              _startX: cx, _startZ: cz, _prevVx: v.vx || 0, _prevVz: v.vz || 0, _worldY: _v3B.y,
            });
          }
        }
        // Gather nearby static wall boxes from the SpatialHash2D broadphase
        const staticWalls = [];
        if (_spatialHash && activeBodies.length > 0) {
          const seenWall = new Set();
          for (let i = 0; i < activeBodies.length; i++) {
            const ab = activeBodies[i];
            const reach = Math.max(ab.hx, ab.hz) + 1.2;
            const q = _spatialHash.queryCircle(ab.x, ab.z, reach, [], false);
            for (let qi = 0; qi < q.length; qi++) {
              const sb = q[qi];
              if (!sb || sb._suppressed || sb.isDynamic || seenWall.has(sb)) continue;
              const bx0 = sb.minX != null ? sb.minX : sb.x0;
              const bx1 = sb.maxX != null ? sb.maxX : sb.x1;
              const bz0 = sb.minZ != null ? sb.minZ : sb.z0;
              const bz1 = sb.maxZ != null ? sb.maxZ : sb.z1;
              const by0 = sb.minY != null ? sb.minY : (sb.y0 != null ? sb.y0 : -1);
              const by1 = sb.maxY != null ? sb.maxY : (sb.y1 != null ? sb.y1 : 4);
              if (![bx0, bx1, bz0, bz1].every(Number.isFinite)) continue;
              if (by1 < ab._worldY - 0.15 || by0 > ab._worldY + 1.45) continue;
              seenWall.add(sb);
              if (sb._obb2d && Number.isFinite(sb._obb2d.cx)) {
                staticWalls.push({
                  x: sb._obb2d.cx, z: sb._obb2d.cz,
                  hx: sb._obb2d.hx, hz: sb._obb2d.hz,
                  yaw: Math.atan2(sb._obb2d.sinY, sb._obb2d.cosY),
                });
              } else {
                if (bx1 - bx0 < 1e-3 || bz1 - bz0 < 1e-3) continue;
                staticWalls.push({
                  x: (bx0 + bx1) * 0.5, z: (bz0 + bz1) * 0.5,
                  hx: (bx1 - bx0) * 0.5, hz: (bz1 - bz0) * 0.5, yaw: 0,
                });
              }
            }
          }
        }
        if (activeBodies.length >= 2 || (activeBodies.length >= 1 && staticWalls.length > 0)) {
          const simDt = Math.min(dt || 0.016, 0.033);
          _contactSolver.step(activeBodies, staticWalls.length ? staticWalls : null, simDt);
          for (let i = 0; i < activeBodies.length; i++) {
            const ab = activeBodies[i];
            const v = ab._ref.vSim;
            // Solver already integrated prevVx * dt internally; apply only positional collision correction to rollG
            const corrX = ab.x - (ab._startX + ab._prevVx * simDt);
            const corrZ = ab.z - (ab._startZ + ab._prevVz * simDt);
            if (typeof v.applyWorldCorrection === 'function') {
              if (Math.abs(corrX) > 1e-6 || Math.abs(corrZ) > 1e-6) v.applyWorldCorrection(corrX, corrZ);
            } else {
              ab._ref.root.position.x += corrX;
              ab._ref.root.position.z += corrZ;
            }
            v.vx = ab.vx;
            v.vz = ab.vz;
          }
        }
      }
    }
    // 实时同步 15m 内发生旋转/平移的门体碰撞盒（彻底消除主世界开门后残留隐形墙）
    if (activeCam && _spatialHash && _doorEntries.length > 0) {
      activeCam.getWorldPosition(_v3A);
      for (let i = 0; i < _doorEntries.length; i++) {
        const de = _doorEntries[i];
        de.root.getWorldPosition(_v3B);
        if (_v3A.distanceToSquared(_v3B) > 225) continue;
        const node = de.ir.attachNodes[de.irIdx];
        if (!node || !node.matrixWorld || !node.matrixWorld.elements) continue;
        const e = node.matrixWorld.elements;
        const sig = `${e[0].toFixed(3)},${e[8].toFixed(3)},${e[12].toFixed(3)},${e[14].toFixed(3)}`;
        if (sig !== de.lastSig) {
          de.lastSig = sig;
          K.refreshColliderIRWorldBounds(de.ir);
          if (_fillBoxFromIR(de.ir, de.irIdx, de.box)) {
            _spatialHash.upsertDynamic(de.id, de.box);
          }
        }
      }
    }

    // 步进统一座椅平滑入座/起身动画（零瞬移，与工坊坐姿曲线一致）
    const wrTick = _getWR();
    const fpSt = wrTick && wrTick.FPController && (wrTick.FPController.state || wrTick.FPController);
    const fpCam = wrTick && wrTick.fpCamera;
    // [Slice 3] Main-world active ladder sync: when systems_core FPController has not stepped this frame,
    // invoke shared HKRuntime.protocols.stepLadder so climbing stays identical across world hosts & Studio.
    if (inFP && fpSt && fpSt.onLadder && window.HKRuntime && window.HKRuntime.protocols &&
        typeof window.HKRuntime.protocols.stepLadder === 'function' &&
        fpSt._ladderStepFrame !== (window.__HIKARI_FRAME_ID || 0)) {
      window.HKRuntime.protocols.stepLadder({}, 0, { fp: fpSt, state: fpSt, arbiter: window.HKRuntime.inputArbiter });
      fpSt._ladderStepFrame = window.__HIKARI_FRAME_ID || 0;
    }
    if (inFP && fpSt && fpCam && !window.__hkBinocularActive) {
      const protoTick = window.HKRuntime && window.HKRuntime.protocols;
      if (_seatAnim && protoTick) {
        const res = protoTick.stepSeatAnim(_seatAnim, dt, fpSt, fpCam);
        if (res.done) {
          _seated = res.nextSeated;
          _seatAnim = null;
        }
      } else if (_seated && protoTick) {
        protoTick.stepSeatedHold(_seated, dt, fpSt, fpCam, 12.0);
      }
    }
    // 便携 HKProps 抛掷物已全面并入 Physics3D.bodies (mode: 'tumble') 统一模拟

    stepLightBudgetGovernor(dt, activeCam);
  }

  // 宿主无关 [B] 碰撞可视化/宽相刷新入口（Studio fp_studio_mode 会链式包装本函数以同步工坊只读叠加层）
  function refreshColliders(sceneArg) {
    if (_debugVisible) {
      const sc = sceneArg || _activeScene || window.scene || (typeof scene !== 'undefined' ? scene : null);
      if (sc) {
        if (_debugGroup && _debugGroup.parent) _debugGroup.parent.remove(_debugGroup);
        _debugGroup = null;
        toggleDebugOverlay(true, sc);
      }
    }
  }
  if (window.HKRuntime) {
    window.HKRuntime = window.HKRuntime || {};
    if (typeof window.HKRuntime.refreshColliders !== 'function') {
      window.HKRuntime.refreshColliders = refreshColliders;
    }
  }

  function triggerGovernorAction(action, ctx) {
    const gov = window.HKRuntime && window.HKRuntime.fpGovernor;
    if (!gov || !action) return { handled: false };
    return gov.executeAction(action, ctx || {});
  }

  window.HKWorldUnifier = {
    VERSION: '3.2.0',
    init,
    refreshColliders,
    syncScene,
    tick,
    findAction,
    trigger: triggerGovernorAction,
    refreshRootDoors: _refreshRootDoors,
    handleClick,
    handleKey: handleHKPropKey,
    sitOnProp,
    standUp,
    isSeated,
    hasHeldProp: () => !!(window.HKRuntime && window.HKRuntime.heldController && window.HKRuntime.heldController.getState()),
    getHeldProp: () => (window.HKRuntime && window.HKRuntime.heldController && window.HKRuntime.heldController.getState()) || null,
    pickupHKProp,
    placeHeldHKProp,
    throwHeldHKProp,
    toggleDebugOverlay,
    getSpatialHash: () => _spatialHash,
    getStats: () => ({ ...stats }),
  };
  window.HKLightBudgetGovernor = {
    getStats: () => ({
      totalLocalLights: stats.totalLocalLights,
      activeCount: stats.activeLocalLights,
      maxActive: stats.maxActiveBudget,
      flashlightPinned: stats.flashlightPinned,
      maxDeltaObserved: +stats.maxLightDelta.toFixed(4),
      rectAreaLights: stats.rectAreaLights,
      lowDecayLights: stats.lowDecayLights,
    }),
  };
})();
