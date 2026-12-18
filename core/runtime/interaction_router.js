/**
 * core/runtime/interaction_router.js — Pipeline 2: 统一射线检测与交互路由内核
 * =============================================================================
 * 提供唯一的相机绑定 Sprite-safe 射线检测器、按严格优先级归类的资产协议路由器
 * （子件 detachables/fpPickables > 绳系 > 入座 > 容器 > 便携刚体 > 电子件 > 机械件 > 载具），
 * 以及双宿主 100% 一致的 HUD 提示文案格式化函数。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  let _raycaster = null;
  let _ndc = null;

  function ensureRaycaster() {
    const T = global.THREE || global.T;
    if (!T) return null;
    if (!_raycaster) _raycaster = new T.Raycaster();
    if (!_ndc) _ndc = new T.Vector2(0, 0);
    return _raycaster;
  }

  function isSkippedNode(obj, meshOnly) {
    if (!obj) return true;
    if (meshOnly && !obj.isMesh) return true;
    if (obj.isSprite || obj.isPoints || obj.isLine || obj.isLineSegments) return true;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.transparent && mat.depthWrite === false && (mat.opacity === undefined || mat.opacity < 0.25)) {
      return true;
    }
    let cur = obj;
    while (cur) {
      if (cur.visible === false) return true;
      if (cur.isSprite) return true;
      if (cur.name === 'GlobalColliderVisualizer' || cur.name === 'WORLD_CONTEXT_GHOST_BOUNDS' || cur.name === '__HK_UNIFIER_DEBUG_GROUP__') return true;
      if (cur.userData && (cur.userData.__hkHeld || cur.userData.__hkDebugWireframe || cur.userData.__hkColliderVis || cur.userData.__hkSkipRaycast || cur.userData.noRaycast || cur.userData.isTriggerHelper)) {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  }

  function findPropRoot(obj) {
    let cur = obj;
    let best = null;
    while (cur) {
      const ud = cur.userData;
      // [Class 92] 复合设施内的可拾取子资产（如洗手池旁的毛刷/抹布/拖把/水桶/网兜肥皂）
      // 必须优先归属最内层未手持的 hkPortable 根节点，绝不被外层复合设施遮蔽！
      if (ud && ud.hkPortable && !ud.__hkHeld) {
        return cur;
      }
      if (ud && (
        ud.__hkLifecycleId || ud.propSource || ud.electronic || ud.electronicFX || ud.electronicInteract ||
        (Array.isArray(ud.interactables) && ud.interactables.length) ||
        (Array.isArray(ud.pickupables) && ud.pickupables.length) ||
        (Array.isArray(ud.fpPickables) && ud.fpPickables.length) ||
        ud.hkPortable || ud.seatSpec || ud.handsetTether || ud.containerSpec ||
        ud.__vehiclePhysics || ud.__tabletopPhysics || ud.__containerPhysics ||
        typeof ud.enterBinocularView === 'function' || ud.spillableContainer || ud.hkTippable
      )) {
        best = cur;
      }
      cur = cur.parent;
    }
    return best || obj;
  }

  function findInteractTag(hitObject, root) {
    if (!hitObject) return null;
    let cur = hitObject;
    while (cur) {
      if (cur.userData && cur.userData.interactTag) {
        return cur.userData.interactTag;
      }
      if (cur === root) break;
      cur = cur.parent;
    }
    return null;
  }

  function rootHasInteractTags(root) {
    if (!root || !root.userData) return false;
    if (typeof root.userData.__hkHasInteractTags === 'boolean') {
      return root.userData.__hkHasInteractTags;
    }
    let found = false;
    if (typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (!found && o && o.userData && o.userData.interactTag) found = true;
      });
    }
    root.userData.__hkHasInteractTags = found;
    return found;
  }

  function raycastHits(camera, roots, opts) {
    const rc = ensureRaycaster();
    if (!rc || !camera || !Array.isArray(roots) || !roots.length) return [];
    const o = opts || {};
    const maxDist = Number.isFinite(o.maxDist) ? o.maxDist : 3.2;
    const meshOnly = !!o.meshOnly;
    _ndc.set(Number.isFinite(o.ndcX) ? o.ndcX : 0, Number.isFinite(o.ndcY) ? o.ndcY : 0);
    rc.camera = camera;
    rc.near = Number.isFinite(o.near) ? o.near : 0.05;
    rc.far = maxDist;
    rc.setFromCamera(_ndc, camera);

    const raw = rc.intersectObjects(roots, true);
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const h = raw[i];
      if (!h || !Number.isFinite(h.distance) || h.distance > maxDist) continue;
      if (isSkippedNode(h.object, meshOnly)) continue;
      out.push(h);
    }
    return out;
  }

  function raycastFirstHit(camera, roots, opts) {
    const hits = raycastHits(camera, roots, opts);
    if (!hits.length) return null;
    let best = hits[0];
    for (let i = 1; i < hits.length; i++) {
      if (hits[i].distance < best.distance) best = hits[i];
    }
    return {
      hit: best,
      distance: best.distance,
      object: best.object,
      point: best.point,
      root: findPropRoot(best.object),
    };
  }

  function isDescendant(child, ancestor) {
    let cur = child;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  function classifyTarget(root, hitObject) {
    if (!root || !root.userData) return null;
    const ud = root.userData;
    const label = (ud.electronic && ud.electronic.label) || ud.label || root.name || '互动道具';

    // 1. 子件可拾取优先于父级电子/机械交互（防父级遮挡，Class 69）
    if (Array.isArray(ud.detachables) && ud.detachables.length) {
      for (let i = 0; i < ud.detachables.length; i++) {
        const d = ud.detachables[i];
        if (!d || d.detached) continue;
        const node = d.node || d.mesh || d;
        if (node && node.visible === false) continue;
        if (hitObject && isDescendant(hitObject, node)) {
          return { kind: 'detachable', root, target: d, label: d.label || label };
        }
      }
    }
    if (Array.isArray(ud.fpPickables) && ud.fpPickables.length) {
      const pk = ud.fpPickables[0];
      return { kind: 'fpPickable', root, target: pk, label: (pk && pk.label) || label };
    }

    // 2. 有限绳系（handsetTether）
    if (ud.handsetTether) {
      return { kind: 'handsetTether', root, target: ud.handsetTether, label: ud.handsetTether.label || label };
    }

    // 3. 入座协议（seatSpec）
    if (ud.seatSpec) {
      return { kind: 'seat', root, target: ud.seatSpec, label: ud.seatSpec.label || label };
    }

    // 3.5 可攀爬木梯协议（climbableLadder：书架木梯 [E] 攀爬 / [Q] 沿滑轨推动）
    if (ud.climbableLadder) {
      const lad = ud.climbableLadder;
      const onLad = !lad.node || !hitObject || isDescendant(hitObject, lad.node);
      if (onLad) {
        return { kind: 'ladder', root, target: lad, label: lad.label || label || '木梯' };
      }
    }

    // 4. 容器倾倒/装填协议（containerSpec / __hkContainerCtx；便携可拿水桶优先走便携协议）
    if (ud.containerSpec || (ud.__hkContainerCtx && !ud.hkPortable)) {
      const cTarget = ud.containerSpec || ud.__hkContainerCtx;
      const cLabel = (cTarget && cTarget.label) || ud.label || root.name || label;
      return { kind: 'container', root, target: cTarget, label: cLabel };
    }

    // 5. 便携刚体（hkPortable）或可推倒/倾倒体（spillableContainer / hkTippable），复用 HKProps.classifyTipPushAction SSOT
    if (ud.hkPortable) {
      const cls = (global.HKProps && typeof global.HKProps.classifyTipPushAction === 'function')
        ? global.HKProps.classifyTipPushAction(root, ud.__hkPhysBody)
        : { tippable: false, qLabel: '踢推' };
      return { kind: 'portable', root, target: root, label, tipPush: cls };
    }
    if (ud.spillableContainer || ud.hkTippable) {
      const cls = (global.HKProps && typeof global.HKProps.classifyTipPushAction === 'function')
        ? global.HKProps.classifyTipPushAction(root, ud.__hkPhysBody)
        : { tippable: true, qLabel: '推倒' };
      return { kind: 'tippable', root, target: root, label, tipPush: cls };
    }

    // 6. 电子件（规范化 electronic）：[Class 92] 含子部件 interactTag 的资产在第一人称下严禁整机兜底！
    const elec = ud.electronic || ud.electronicInteract || ud.electronicFX;
    if (elec && (!elec.studioOnly || global.HIKARI_PROP_STUDIO_MODE)) {
      const partTag = findInteractTag(hitObject, root);
      if (partTag) {
        const qb = Array.isArray(elec.quickButtons) ? elec.quickButtons.find((b) => b && b.tag === partTag) : null;
        return { kind: 'electronicPart', root, target: elec, tag: partTag, label: (qb && qb.label) || partTag };
      }
      if (!elec.requireDirectTag && !rootHasInteractTags(root)) {
        return { kind: 'electronic', root, target: elec, label: elec.label || label };
      }
    }

    // 7. 机械件（interactables）
    if (Array.isArray(ud.interactables) && ud.interactables.length) {
      const mech = ud.interactables.find((it) => it && it.id !== 'roll' && typeof it.setValue === 'function');
      if (mech) {
        return { kind: 'mechanical', root, target: mech, label: mech.label || label };
      }
    }

    // 8. 载具物理（__vehiclePhysics）
    if (ud.__vehiclePhysics) {
      const vSim = ud.__vehiclePhysics;
      return { kind: 'vehicle', root, target: vSim, label: vSim.label || ud.label || label };
    }

    return null;
  }

  function formatPrompt(cls) {
    if (!cls) return '';
    switch (cls.kind) {
      case 'detachable':
      case 'fpPickable':
        return `[E] 拾取「${cls.label}」`;
      case 'portable': {
        if (cls.tipPush && typeof cls.tipPush.formatPickupLabel === 'function') {
          return cls.tipPush.formatPickupLabel(cls.label);
        }
        const qTxt = (cls.tipPush && cls.tipPush.qLabel) || (cls.tipPush && cls.tipPush.tippable ? '推倒' : '踢推');
        return `[E] 拾取「${cls.label}」  ·  [Q] ${qTxt}`;
      }
      case 'tippable': {
        if (cls.tipPush && typeof cls.tipPush.formatPushOnlyLabel === 'function') {
          return cls.tipPush.formatPushOnlyLabel(cls.label);
        }
        return `[Q] 推倒「${cls.label}」`;
      }
      case 'handsetTether':
        return `[E] 拿起「${cls.label}」  ·  [U] 使用`;
      case 'seat':
        return `[E] 入座「${cls.label}」`;
      case 'ladder':
        return `[E] 攀爬「${cls.label || '木梯'}」  ·  [Q] 滑移梯子`;
      case 'container':
        return `[E] 交互「${cls.label}」  ·  [Q] 倾倒/推倒`;
      case 'electronicPart':
        return `[E] ${cls.label}`;
      case 'electronic':
      case 'mechanical':
        return `[E] 操作「${cls.label}」`;
      case 'vehicle': {
        const v = cls.target || (cls.root && cls.root.userData && cls.root.userData.__vehiclePhysics) || null;
        const vLabel = (v && v.label) || cls.label || '载具';
        const grabbed = !!(v && (v.grabbed || (v.root && v.root.userData && v.root.userData.__hkGrabbedVehicle)));
        const tipped = !!(v && (v.tipped || Math.abs(v.tilt || 0) > 0.45));
        if (grabbed) return `[E] 松开「${vLabel}」`;
        if (tipped) return `[E] 扶正「${vLabel}」`;
        return `[E] 推拉「${vLabel}」  ·  [Q] 踢推`;
      }
      default:
        return `[E] ${cls.label}`;
    }
  }

  // 统一子刚体准星检测（同时支持 TabletopPhysics.bodies 与 ContainerPhysics.bodies）
  // 返回 { kind, body, sim, root, hit, distance, point, object } 或 null
  function findAimedSubBody(raycaster, root, maxDist) {
    if (!raycaster || !root || !root.userData) return null;
    const T = global.THREE || global.T;
    if (!T) return null;
    const maxD = Number.isFinite(maxDist) ? maxDist : 2.2;
    const ud = root.userData;
    const candidates = [];
    const tSim = ud.__tabletopPhysics || null;
    if (tSim && Array.isArray(tSim.bodies)) {
      for (let i = 0; i < tSim.bodies.length; i++) {
        const b = tSim.bodies[i];
        if (!b || b.shattered || !b.pivot || b.mountedOn) continue;
        candidates.push({ kind: 'tabletop', body: b, sim: tSim, node: b.pivot });
      }
    }
    const cSim = ud.__containerPhysics || null;
    if (cSim && Array.isArray(cSim.bodies)) {
      for (let i = 0; i < cSim.bodies.length; i++) {
        const b = cSim.bodies[i];
        if (!b || b.shattered || !b.pivot) continue;
        candidates.push({ kind: 'container', body: b, sim: cSim, node: b.pivot });
      }
    }
    const fcBody = ud.foldingChairBody || null;
    if (fcBody && fcBody.pivot && !candidates.some((c) => c.body === fcBody)) {
      candidates.push({ kind: 'tabletop', body: fcBody, sim: tSim, node: fcBody.pivot });
    }
    if (!candidates.length) return null;
    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);
    const nodes = [];
    for (let i = 0; i < candidates.length; i++) nodes.push(candidates[i].node);
    let hits = [];
    try {
      hits = raycaster.intersectObjects(nodes, true) || [];
    } catch (_) {
      return null;
    }
    if (!hits.length && typeof raycaster.intersectObject === 'function') {
      // Fallback when raycaster is configured as camera-bound (ray may still be valid)
      try {
        if (raycaster.ray) hits = raycaster.intersectObject(root, true) || [];
      } catch (_) {}
    }
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (!h || !Number.isFinite(h.distance) || h.distance > maxD) continue;
      const o = h.object;
      if (!o || o.isSprite || o.isPoints || o.isLine || o.isLineSegments) continue;
      if (isSkippedNode(o, false)) continue;
      let match = null;
      for (let ci = 0; ci < candidates.length; ci++) {
        const c = candidates[ci];
        const node = c.node;
        let cur = o;
        while (cur) {
          if (cur === node) { match = c; break; }
          cur = cur.parent;
        }
        if (match) break;
      }
      if (!match) {
        // Fallback identification through THREE userData.physBody tagging
        let cur = o;
        while (cur && !match) {
          const pb = cur.userData && cur.userData.physBody;
          if (pb) {
            const found = candidates.find((c) => c.body === pb);
            if (found) match = found;
          }
          cur = cur.parent;
        }
      }
      if (!match) continue;
      return {
        kind: match.kind,
        body: match.body,
        sim: match.sim,
        root,
        hit: h,
        distance: h.distance,
        point: h.point,
        object: h.object,
      };
    }
    return null;
  }

  function getRay() {
    const rc = ensureRaycaster();
    return rc ? rc.ray : null;
  }

  HKRuntime.interactionRouter = {
    raycastHits,
    raycastFirstHit,
    classifyTarget,
    formatPrompt,
    findAimedSubBody,
    findPropRoot,
    findInteractTag,
    rootHasInteractTags,
    isDescendant,
    getRay,
  };
})(typeof window !== 'undefined' ? window : globalThis);
