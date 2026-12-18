/**
 * core/runtime/fp_governor.js — Single-Engine FP Interaction Governor (Slice 2)
 * =============================================================================
 * 双宿主（Prop Studio / Main World）唯一第一人称交互仲裁与执行内核：
 *   1) 单一 SSOT 直接交互距离 INTERACT_REACH = 2.15；
 *   2) 严格且完全一致的首瞄直击优先级（子刚体 > 可分离件 > fpPickable > pickupable >
 *      连线手柄 > 木梯 > electronicPart > 直击机械 > 容器/便携/可倾倒/座椅 >
 *      整机电子 > 兜底机械 > 载具 > 注册世界叙事 Provider）；
 *   3) 所有可交互 HKProps 动作均在此统一执行；区域/世界叙事 Provider 仅在
 *      未解析到任何直接 HKProps 动作时运行，绝不劫持直接 HKProps 命中；
 *   4) 统一 [E]/[Q]/[G]/[Z]/[U] 键位语义分发，消除双宿主分类与执行分叉。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  const INTERACT_REACH = 2.15;

  const _providers = [];
  let _subRaycaster = null;

  function _T() { return global.THREE || global.T || null; }
  function _router() { return HKRuntime.interactionRouter || null; }
  function _protocols() { return HKRuntime.protocols || null; }
  function _heldController() { return HKRuntime.heldController || null; }

  function _holder(ctx) {
    const c = ctx || {};
    return c.fp || c.state || c.holder || (c.ctx && (c.ctx.fp || c.ctx.state)) || null;
  }

  function _isDescendant(node, ancestor) {
    if (!node || !ancestor) return false;
    let cur = node;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  function _nodeHidden(node) {
    if (!node) return true;
    if (node.visible === false) return true;
    let cur = node;
    while (cur) {
      if (cur.visible === false) return true;
      if (cur.userData && (cur.userData.__hkHeld || cur.userData.hidden)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function _findInteractTag(hitObject, root) {
    if (!hitObject) return null;
    let cur = hitObject;
    while (cur) {
      if (cur.userData && cur.userData.interactTag) return cur.userData.interactTag;
      if (cur === root) break;
      cur = cur.parent;
    }
    return null;
  }

  function _rootHasInteractTags(root) {
    if (!root || !root.userData) return false;
    const router = _router();
    if (router && typeof router.rootHasInteractTags === 'function') {
      try { return !!router.rootHasInteractTags(root); } catch (_) {}
    }
    if (typeof root.userData.__hkHasInteractTags === 'boolean') return root.userData.__hkHasInteractTags;
    let found = false;
    if (typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (!found && o && o.userData && o.userData.interactTag) found = true;
      });
    } else {
      const stack = [root];
      while (stack.length && !found) {
        const n = stack.pop();
        if (!n) continue;
        if (n.userData && n.userData.interactTag) { found = true; break; }
        const ch = n.children || [];
        for (let i = 0; i < ch.length; i++) stack.push(ch[i]);
      }
    }
    try { root.userData.__hkHasInteractTags = found; } catch (_) {}
    return found;
  }

  function _canonicalElectronic(ud) {
    if (!ud) return null;
    const proto = _protocols();
    if (proto && typeof proto.getCanonicalElectronic === 'function') {
      const e = proto.getCanonicalElectronic(ud);
      if (e) return e;
    }
    return ud.electronic || ud.electronicInteract || ud.electronicFX || null;
  }

  function _labelOf(body, root) {
    if (body && body.label) return body.label;
    if (body && body.mesh && body.mesh.name) return body.mesh.name;
    if (body && body.mesh && body.mesh.userData && body.mesh.userData.label) return body.mesh.userData.label;
    if (root && root.userData && root.userData.label) return root.userData.label;
    if (root && root.name) return root.name;
    return '物品';
  }

  function _formatPrompt(action) {
    if (!action) return '';
    if (action.kind === 'provider') return action.prompt || action.label || '';
    const router = _router();
    if (router && typeof router.formatPrompt === 'function') {
      try {
        const p = router.formatPrompt(action);
        if (p) return p;
      } catch (_) {}
    }
    const label = action.label || '互动道具';
    switch (action.kind) {
      case 'detachable':
      case 'fpPickable':
      case 'pickupable':
      case 'subBody':
        return `[E] 拾取「${label}」`;
      case 'portable':
        return `[E] 拾取「${label}」  ·  [Q] 推倒`;
      case 'tippable':
        return `[Q] 推倒「${label}」`;
      case 'handsetTether':
        return `[E] 拿起「${label}」  ·  [U] 使用`;
      case 'seat':
        return `[E] 入座「${label}」`;
      case 'ladder':
        return `[E] 攀爬「${label || '木梯'}」  ·  [Q] 滑移梯子`;
      case 'container':
        return `[E] 交互「${label}」  ·  [Q] 倾倒/推倒`;
      case 'electronicPart':
        return `[E] ${label}`;
      case 'electronic':
      case 'mechanical':
        return `[E] 操作「${label}」`;
      case 'vehicle':
        return `[E] 推拉「${label}」  ·  [Q] 踢推`;
      default:
        return `[E] ${label}`;
    }
  }

  function _finish(action) {
    if (!action) return action;
    if (!action.prompt) action.prompt = _formatPrompt(action);
    return action;
  }

  function _notify(ctx, res) {
    if (!res || !res.feedback) return;
    const c = ctx || {};
    if (typeof c.onFeedback === 'function') {
      try { c.onFeedback(res.feedback, res); return; } catch (_) {}
    }
    if (typeof c.feedback === 'function') {
      try { c.feedback(res.feedback, res); return; } catch (_) {}
    }
    if (typeof c.showToast === 'function') {
      try { c.showToast(res.feedback, 1600); } catch (_) {}
    }
  }

  // =========================================================================
  // Provider registry — 仅在无任何直接 HKProps 动作时按注册顺序运行
  // =========================================================================
  function registerProvider(id, provider) {
    if (!id || !provider || typeof provider.resolve !== 'function') return null;
    unregisterProvider(id);
    const entry = { id: String(id), provider };
    try {
      if (provider.id == null) provider.id = entry.id;
    } catch (_) {}
    _providers.push(entry);
    return provider;
  }

  function unregisterProvider(id) {
    if (!id) return false;
    const key = String(id);
    for (let i = _providers.length - 1; i >= 0; i--) {
      if (_providers[i].id === key) {
        _providers.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function getProviders() {
    return _providers.map((e) => e.provider);
  }

  function _resolveProviders(ctx, root, hitObject, distance, hit) {
    if (!_providers.length) return null;
    const pctx = Object.assign({}, ctx || {}, {
      root: root || (ctx && ctx.root) || null,
      hitObject: hitObject || (ctx && ctx.hitObject) || null,
      distance: Number.isFinite(distance) ? distance : (ctx && ctx.distance),
      hit: hit || (ctx && ctx.hit) || null,
    });
    for (let i = 0; i < _providers.length; i++) {
      const entry = _providers[i];
      let res = null;
      try {
        res = entry.provider.resolve(pctx);
      } catch (_) {
        res = null;
      }
      if (!res) continue;
      try {
        res.kind = 'provider';
        if (res.root == null && pctx.root) res.root = pctx.root;
        if (!res.prompt) res.prompt = res.label || '';
      } catch (_) {
        const copy = Object.assign({}, res, {
          kind: 'provider',
          root: res.root != null ? res.root : (pctx.root || null),
        });
        if (!copy.prompt) copy.prompt = copy.label || '';
        return copy;
      }
      return res;
    }
    return null;
  }

  // =========================================================================
  // Sub-body helpers (TabletopPhysics / ContainerPhysics)
  // =========================================================================
  function _makeSubAction(root, sub) {
    const body = sub.body;
    const ud = (root && root.userData) || {};
    const sim = sub.sim || sub.tSim || sub.cSim ||
      (ud.__tabletopPhysics || ud.__containerPhysics) || null;
    let simKind = sub.kind || sub.simKind || null;
    if (!simKind) simKind = (sim && sim === ud.__containerPhysics) ? 'container' : 'tabletop';
    if (simKind === 'tSim') simKind = 'tabletop';
    if (simKind === 'cSim') simKind = 'container';
    const label = _labelOf(body, root);
    const action = {
      kind: 'subBody',
      root,
      body,
      sim,
      simKind,
      label,
      prompt: `[E] 拾取「${label}」`,
    };
    if (sub.hit) action.hit = sub.hit;
    if (Number.isFinite(sub.distance)) action.distance = sub.distance;
    return action;
  }

  function _matchSubBodyFromHit(root, hitObject) {
    if (!root || !root.userData || !hitObject) return null;
    const ud = root.userData;
    const sources = [
      { sim: ud.__tabletopPhysics, kind: 'tabletop' },
      { sim: ud.__containerPhysics, kind: 'container' },
    ];
    for (let s = 0; s < sources.length; s++) {
      const sim = sources[s].sim;
      if (!sim || !Array.isArray(sim.bodies)) continue;
      for (let i = 0; i < sim.bodies.length; i++) {
        const body = sim.bodies[i];
        if (!body || body.shattered) continue;
        const pivot = body.pivot || null;
        const mesh = body.mesh || null;
        let matched = false;
        if (pivot && _isDescendant(hitObject, pivot)) matched = true;
        if (!matched && mesh && _isDescendant(hitObject, mesh)) matched = true;
        if (!matched) continue;
        return {
          kind: sources[s].kind,
          body,
          sim,
          tSim: sources[s].kind === 'tabletop' ? sim : null,
          cSim: sources[s].kind === 'container' ? sim : null,
        };
      }
    }
    return null;
  }

  function _getSubRaycaster(ctx) {
    const c = ctx || {};
    if (c.raycaster) return c.raycaster;
    const T = _T();
    if (!T || !c.camera) return null;
    try {
      if (!_subRaycaster) _subRaycaster = new T.Raycaster();
      const rc = _subRaycaster;
      rc.camera = c.camera;
      if (typeof rc.setFromCamera === 'function' && typeof T.Vector2 === 'function') {
        rc.setFromCamera(new T.Vector2(0, 0), c.camera);
      }
      if (Number.isFinite(c.maxDist)) rc.far = c.maxDist;
      return rc;
    } catch (_) {
      return null;
    }
  }

  // =========================================================================
  // resolveAction(ctx)
  // =========================================================================
  function resolveAction(ctxRaw) {
    const ctx = ctxRaw || {};
    let root = ctx.root || (ctx.aimedSubBody && ctx.aimedSubBody.root) || null;
    let hitObject = ctx.hitObject || null;
    let distance = Number.isFinite(ctx.distance) ? ctx.distance : Infinity;
    let hit = ctx.hit || null;

    // 支持直接传入相机 + 检索根集合，自动复用统一射线路由器
    if ((!root || !hitObject) && ctx.camera && (ctx.roots || ctx.scene || ctx.raycaster)) {
      const router = _router();
      if (router && typeof router.raycastFirstHit === 'function') {
        let roots = ctx.roots || (ctx.scene && ctx.scene.children) || null;
        if (roots && !Array.isArray(roots) && roots.children) roots = roots.children;
        if (Array.isArray(roots) && roots.length) {
          const maxDist = Number.isFinite(ctx.maxDist) ? ctx.maxDist : INTERACT_REACH;
          let rayRes = null;
          try {
            rayRes = router.raycastFirstHit(ctx.camera, roots, { maxDist, meshOnly: ctx.meshOnly !== false });
          } catch (_) {
            rayRes = null;
          }
          if (rayRes) {
            hit = rayRes.hit || rayRes;
            hitObject = rayRes.object || (hit && hit.object) || null;
            distance = Number.isFinite(rayRes.distance) ? rayRes.distance : (hit && hit.distance);
            root = rayRes.root || root || (router.findPropRoot && hitObject ? router.findPropRoot(hitObject) : null);
          }
        }
      }
    } else if (!hitObject && ctx.camera && root) {
      // 已给定单个 root 但未给 hitObject：在 root 上做一次中心准星首命中
      const router = _router();
      if (router && typeof router.raycastFirstHit === 'function') {
        try {
          const rayRes = router.raycastFirstHit(ctx.camera, [root], {
            maxDist: Number.isFinite(ctx.maxDist) ? ctx.maxDist : INTERACT_REACH,
            meshOnly: ctx.meshOnly !== false,
          });
          if (rayRes) {
            hit = rayRes.hit || rayRes;
            hitObject = rayRes.object || hitObject;
            distance = Number.isFinite(rayRes.distance) ? rayRes.distance : distance;
          }
        } catch (_) {}
      }
    }

    if (!root || !root.userData) {
      return _resolveProviders(ctx, root, hitObject, distance, hit);
    }
    if (root.visible === false) {
      return _resolveProviders(ctx, root, hitObject, distance, hit);
    }

    const ud = root.userData;
    const elec = _canonicalElectronic(ud);
    const baseLabel = (elec && elec.label) || ud.label || root.name || '互动道具';

    // 1) 子件子刚体（TabletopPhysics / ContainerPhysics）独占最高优先级
    {
      const aimed = ctx.aimedSubBody && ctx.aimedSubBody.body
        ? ctx.aimedSubBody
        : (ctx.subBody && ctx.subBody.body ? ctx.subBody : null);
      let sub = aimed;
      if (!sub && hitObject) sub = _matchSubBodyFromHit(root, hitObject);
      if (!sub && (ud.__tabletopPhysics || ud.__containerPhysics || ud.foldingChairBody)) {
        const router = _router();
        const rc = _getSubRaycaster(ctx);
        if (router && typeof router.findAimedSubBody === 'function' && rc) {
          try {
            sub = router.findAimedSubBody(rc, root, Number.isFinite(ctx.maxDist) ? ctx.maxDist : INTERACT_REACH);
          } catch (_) {
            sub = null;
          }
        }
      }
      if (sub && sub.body) return _finish(_makeSubAction(root, sub));
    }

    // 2) 可分离子件（仅在直接命中对应子节点且未 detached/hidden 时）
    if (Array.isArray(ud.detachables) && ud.detachables.length) {
      for (let i = 0; i < ud.detachables.length; i++) {
        const d = ud.detachables[i];
        if (!d || d.detached || d.hidden) continue;
        const node = d.node || d.mesh || d;
        if (!node) continue;
        if (node.visible === false) continue;
        if (hitObject && _isDescendant(hitObject, node)) {
          return _finish({
            kind: 'detachable',
            root,
            target: d,
            label: d.label || baseLabel,
            prompt: `[E] 拾取「${d.label || baseLabel}」`,
          });
        }
      }
    }

    // 3) fpPickables（仅当命中其 node/mesh；无 node 引用时才回退 root）
    if (Array.isArray(ud.fpPickables) && ud.fpPickables.length) {
      for (let i = 0; i < ud.fpPickables.length; i++) {
        const pk = ud.fpPickables[i];
        if (!pk) continue;
        const node = pk.node || pk.mesh || null;
        let matched = false;
        if (node) {
          if (node.visible === false) continue;
          matched = !!(hitObject && _isDescendant(hitObject, node));
        } else {
          matched = !hitObject || _isDescendant(hitObject, root);
        }
        if (matched) {
          const label = pk.label || baseLabel;
          return _finish({
            kind: 'fpPickable',
            root,
            target: pk,
            label,
            prompt: `[E] 拾取「${label}」`,
          });
        }
      }
    }

    // 4) pickupables（如 parkSwing 的 swing_fallen_seat；仅命中 mesh/node 且未拾取/隐藏）
    if (Array.isArray(ud.pickupables) && ud.pickupables.length) {
      for (let i = 0; i < ud.pickupables.length; i++) {
        const p = ud.pickupables[i];
        if (!p || p.pickedUp || p.picked || p.collected || p.held || p.hidden) continue;
        const node = p.mesh || p.node || null;
        if (!node || node.visible === false) continue;
        if (hitObject && _isDescendant(hitObject, node)) {
          const label = p.label || baseLabel;
          return _finish({
            kind: 'pickupable',
            root,
            target: p,
            label,
            prompt: `[E] 拾取「${label}」`,
          });
        }
      }
    }

    // 5) 有限连线听筒（仅在直接命中听筒节点/手柄，绝不劫持亭门、框架、投币口或顶灯）
    if (ud.handsetTether) {
      const ht = ud.handsetTether;
      const nodes = [ht.handsetNode, ht.handsetMesh, ht.node, ht.handleNode].filter(Boolean);
      let matched = false;
      if (hitObject) {
        for (let i = 0; i < nodes.length; i++) {
          if (_isDescendant(hitObject, nodes[i])) { matched = true; break; }
        }
        if (!matched) {
          let cur = hitObject;
          while (cur) {
            if (cur.name === 'pb_handset' || cur.name === 'phone_handset') { matched = true; break; }
            if (cur.userData && cur.userData.__isTetherHandle) { matched = true; break; }
            if (cur === root) break;
            cur = cur.parent;
          }
        }
      }
      if (matched) {
        const label = ht.label || baseLabel;
        return _finish({
          kind: 'handsetTether',
          root,
          target: ht,
          label,
          prompt: `[E] 拿起「${label}」  ·  [U] 使用`,
        });
      }
    }

    // 6) 可攀爬木梯
    if (ud.climbableLadder) {
      const lad = ud.climbableLadder;
      if (!lad.node || !hitObject || _isDescendant(hitObject, lad.node)) {
        const label = lad.label || baseLabel || '木梯';
        return _finish({
          kind: 'ladder',
          root,
          target: lad,
          label,
          prompt: `[E] 攀爬「${label}」  ·  [Q] 滑移梯子`,
        });
      }
    }

    // 7) 分部件 interactTag（在直击机械与整机电子之前）
    if (elec) {
      const partTag = _findInteractTag(hitObject, root);
      if (partTag) {
        const qb = Array.isArray(elec.quickButtons)
          ? elec.quickButtons.find((b) => b && b.tag === partTag)
          : null;
        const label = (qb && qb.label) || partTag;
        return _finish({
          kind: 'electronicPart',
          root,
          target: elec,
          tag: partTag,
          label,
          prompt: `[E] ${label}`,
        });
      }
    }

    // 8) 直击机械 interactables（跳过 'roll'，必须赢过整机 electronic）
    if (Array.isArray(ud.interactables) && ud.interactables.length) {
      for (let i = 0; i < ud.interactables.length; i++) {
        const it = ud.interactables[i];
        if (!it || it.id === 'roll') continue;
        const node = it.node || it.pivot || it.mesh;
        if (!node) continue;
        if (hitObject && _isDescendant(hitObject, node)) {
          const label = it.label || baseLabel;
          return _finish({
            kind: 'mechanical',
            root,
            target: it,
            label,
            prompt: `[E] 操作「${label}」`,
          });
        }
      }
    }

    // 9) 容器 / 便携 / 可倾倒 / 座椅（容器优先于便携桶）
    if (ud.containerSpec || (ud.__hkContainerCtx && !ud.hkPortable)) {
      const target = ud.containerSpec || ud.__hkContainerCtx;
      const label = (target && target.label) || ud.label || root.name || baseLabel || '容器';
      return _finish({
        kind: 'container',
        root,
        target,
        label,
        prompt: `[E] 交互「${label}」  ·  [Q] 倾倒/推倒`,
      });
    }
    if (ud.hkPortable) {
      const cls = (global.HKProps && typeof global.HKProps.classifyTipPushAction === 'function')
        ? global.HKProps.classifyTipPushAction(root, ud.__hkPhysBody)
        : { tippable: false, qLabel: '踢推' };
      const label = ud.label || root.name || baseLabel || '便携物品';
      const action = {
        kind: 'portable',
        root,
        target: root,
        label,
        tipPush: cls,
      };
      return _finish(action);
    }
    if (ud.spillableContainer || ud.hkTippable) {
      const cls = (global.HKProps && typeof global.HKProps.classifyTipPushAction === 'function')
        ? global.HKProps.classifyTipPushAction(root, ud.__hkPhysBody)
        : { tippable: true, qLabel: '推倒' };
      const label = ud.label || root.name || baseLabel || '可推倒物';
      return _finish({
        kind: 'tippable',
        root,
        target: root,
        label,
        tipPush: cls,
      });
    }
    if (ud.seatSpec) {
      const label = ud.seatSpec.label || baseLabel;
      return _finish({
        kind: 'seat',
        root,
        target: ud.seatSpec,
        label,
        prompt: `[E] 入座「${label}」`,
      });
    }

    // 10) 整机电子（仅在无 requireDirectTag / studioOnly 且整株无任何 interactTag 时兜底）
    if (elec && !elec.studioOnly && !elec.requireDirectTag && !_rootHasInteractTags(root)) {
      const label = elec.label || baseLabel;
      return _finish({
        kind: 'electronic',
        root,
        target: elec,
        label,
        prompt: `[E] 操作「${label}」`,
      });
    }

    // 11) 兜底机械（首个非 roll 且可 setValue 的 interactable）
    if (Array.isArray(ud.interactables) && ud.interactables.length) {
      for (let i = 0; i < ud.interactables.length; i++) {
        const it = ud.interactables[i];
        if (!it || it.id === 'roll' || typeof it.setValue !== 'function') continue;
        const label = it.label || baseLabel;
        return _finish({
          kind: 'mechanical',
          root,
          target: it,
          label,
          prompt: `[E] 操作「${label}」`,
        });
      }
    }

    // 12) 载具物理
    if (ud.__vehiclePhysics) {
      const vSim = ud.__vehiclePhysics;
      const label = vSim.label || ud.label || baseLabel;
      return _finish({
        kind: 'vehicle',
        root,
        target: vSim,
        label,
        prompt: `[E] 推拉「${label}」  ·  [Q] 踢推`,
      });
    }

    // 13) 无直接 HKProps 动作 -> 依次询问注册的区域/世界叙事 Provider
    return _resolveProviders(ctx, root, hitObject, distance, hit);
  }

  // =========================================================================
  // executeAction(action, ctx)
  // =========================================================================
  function executeAction(action, ctxRaw) {
    if (!action) return { handled: false };
    const c = Object.assign({}, ctxRaw || {});
    c.hostKind = c.hostKind || 'world';
    const root = action.root || c.root || null;
    if (root) c.root = root;
    const proto = _protocols() || {};
    const hc = _heldController() || null;
    const holder = _holder(c);
    const stateHolder = c.state || c.fp || null;
    const kind = action.kind;

    if (kind === 'provider') {
      const fn = typeof action.execute === 'function' ? action.execute : action.run;
      let res = null;
      if (typeof fn === 'function') res = fn.call(action, c);
      const out = (res && typeof res === 'object') ? res : { handled: true, feedback: typeof res === 'string' ? res : (action.label || '') };
      _notify(c, out);
      return out;
    }

    if (kind === 'subBody') {
      const body = action.body;
      if (!root || !body) return { handled: false, kind: 'subBody' };
      let res = null;
      if (typeof c.onSubBodyPickup === 'function') {
        res = c.onSubBodyPickup(action, c);
        if (res) { _notify(c, res); return res; }
      }
      const isContainer = action.simKind === 'container' ||
        (root.userData && action.sim === root.userData.__containerPhysics && action.simKind !== 'tabletop');
      if (isContainer && typeof proto.pickupContainerBody === 'function') {
        res = proto.pickupContainerBody(root, action.sim || (root.userData && root.userData.__containerPhysics), body, c);
      } else if (typeof proto.pickupTabletopBody === 'function') {
        res = proto.pickupTabletopBody(root, body, c);
      }
      if (!res || !res.handled) {
        if (typeof body.onPickup === 'function') {
          const r = body.onPickup(body, c);
          if (r) res = { handled: true, e: r };
        } else if (typeof body.pickup === 'function') {
          const r = body.pickup(c);
          if (r) res = { handled: true, e: r };
        } else if (hc && typeof hc.pickup === 'function' && (body.pivot || body.mesh)) {
          const ok = hc.pickup({
            kind: isContainer ? 'containerBody' : 'tabletopBody',
            root,
            mesh: body.pivot || body.mesh,
            heldSlot: c.heldSlot,
            body,
            tSim: action.simKind === 'tabletop' ? action.sim : null,
            cSim: action.simKind === 'container' ? action.sim : null,
            label: action.label,
            subItem: body,
          });
          res = { handled: !!ok, feedback: ok ? `已拿起「${action.label || ''}」` : '' };
        }
      }
      if (!res) res = { handled: false, kind: 'subBody' };
      _notify(c, res);
      return res;
    }

    if (kind === 'detachable' || kind === 'fpPickable' || kind === 'pickupable') {
      const target = action.target;
      if (target && typeof target.onPickup === 'function') {
        const r = target.onPickup(target, c);
        const out = (r && typeof r === 'object') ? r : { handled: true, feedback: typeof r === 'string' ? r : `已拿起「${action.label || ''}」` };
        _notify(c, out);
        return out;
      }
      if (target && typeof target.pickup === 'function') {
        const r = target.pickup(c);
        const out = (r && typeof r === 'object') ? r : { handled: true, feedback: typeof r === 'string' ? r : `已拿起「${action.label || ''}」` };
        _notify(c, out);
        return out;
      }
      if (kind === 'detachable' && typeof c.onDetachablePickup === 'function') {
        const res = c.onDetachablePickup(action, c);
        if (res) { _notify(c, res); return res; }
      }
      if (kind === 'detachable' && typeof global.__hkDetachPropPart === 'function') {
        try {
          global.__hkDetachPropPart(root, target, { toHand: true, fp: c.fp || c.state || null, state: c.state });
          const out = { handled: true, feedback: `拿起了「${action.label || '部件'}」` };
          _notify(c, out);
          return out;
        } catch (_) {}
      }
      if (hc && typeof hc.pickup === 'function') {
        const mesh = kind === 'pickupable'
          ? (target && (target.mesh || target.node)) || action.node
          : (target && (target.node || target.mesh || target.obj)) || target || action.node;
        if (mesh) {
          const ok = hc.pickup({
            kind: kind === 'fpPickable' ? 'fpPickable' : kind,
            root,
            mesh,
            heldSlot: c.heldSlot,
            label: action.label || (target && target.label) || (root && root.name) || '道具',
            onUse: target && (target.use || target.onUse) || null,
            onPickup: target && target.onPickup || null,
          });
          if (ok) {
            if (kind === 'pickupable' && target) target.pickedUp = true;
            const out = { handled: true, feedback: `已拿起「${action.label || '道具'}」` };
            _notify(c, out);
            return out;
          }
        }
      }
      if (kind === 'detachable' && target) target.detached = true;
      if (kind === 'pickupable' && target) target.pickedUp = true;
      const out = { handled: true, feedback: `已拿起「${action.label || '道具'}」` };
      _notify(c, out);
      return out;
    }

    if (kind === 'handsetTether') {
      const tether = action.target;
      if (!tether) return { handled: false, kind: 'handsetTether' };
      if (typeof tether.pickup === 'function') {
        const r = tether.pickup(c);
        const out = (r && typeof r === 'object') ? r : { handled: true, feedback: typeof r === 'string' ? r : `已拿起「${tether.label || action.label || '连线听筒'}」` };
        _notify(c, out);
        return out;
      }
      if (typeof c.onTetherPickup === 'function') {
        const res = c.onTetherPickup(tether, action, c);
        if (res) { _notify(c, res); return res; }
      }
      if (typeof tether.onPickup === 'function') {
        const r = tether.onPickup(c);
        const out = (r && typeof r === 'object') ? r : { handled: true, feedback: typeof r === 'string' ? r : `已拿起「${tether.label || action.label || '连线听筒'}」` };
        _notify(c, out);
        return out;
      }
      const tetherRec = { root, tether, node: action.node || tether.handsetNode || tether.handsetMesh || tether.node || null };
      if (stateHolder) stateHolder.heldTether = tetherRec;
      if (c.fp) c.fp.tetheredHandset = tether;
      else if (c.state) c.state.tetheredHandset = tether;
      if (typeof tether.updatePlayerHandWorld === 'function') {
        const T = _T();
        if (T && typeof T.Vector3 === 'function') {
          const wp = new T.Vector3();
          if (c.heldSlot && typeof c.heldSlot.getWorldPosition === 'function') {
            c.heldSlot.getWorldPosition(wp);
          } else if (holder) {
            wp.set(Number(holder.x) || 0, (Number(holder.y) || 0) + (Number(holder.eyeH) || 1.48), Number(holder.z) || 0);
          }
          try {
            tether.updatePlayerHandWorld(wp, holder && Number.isFinite(holder.yaw) ? holder.yaw : 0, holder && Number.isFinite(holder.pitch) ? holder.pitch : 0);
          } catch (_) {}
        }
      }
      const fb = tether.pickupToast || `已拿起「${tether.label || action.label || '连线听筒'}」`;
      const out = { handled: true, kind: 'handsetTether', feedback: fb };
      _notify(c, out);
      return out;
    }

    if (kind === 'ladder') {
      if (typeof c.onLadderAction === 'function') {
        const res = c.onLadderAction(action, c);
        if (res) { _notify(c, res); return res; }
      }
      const lad = action.target || (root && root.userData && root.userData.climbableLadder);
      if (!lad) return { handled: false, kind: 'ladder' };
      let out = null;
      if (holder && holder.onLadder) {
        if (typeof proto.exitLadder === 'function') proto.exitLadder(c);
        else holder.onLadder = null;
        out = { handled: true, kind: 'ladder', action: 'exit', feedback: '已离开木梯' };
      } else if (typeof proto.enterLadder === 'function') {
        const ok = proto.enterLadder(root, lad, c);
        if (!ok && holder) { holder.onLadder = { root, lad }; }
        out = { handled: true, kind: 'ladder', action: 'enter', feedback: `已上梯：攀爬「${lad.label || action.label || '木梯'}」` };
      } else if (holder) {
        holder.onLadder = { root, lad };
        out = { handled: true, kind: 'ladder', action: 'enter', feedback: '已上梯' };
      }
      if (!out) out = { handled: false, kind: 'ladder' };
      _notify(c, out);
      return out;
    }

    if (kind === 'seat') {
      if (typeof c.onSeat === 'function') {
        const res = c.onSeat(action, c);
        if (res) { _notify(c, res); return res; }
      }
      let out = null;
      if (typeof proto.dispatchProtocol === 'function') {
        out = proto.dispatchProtocol('INTERACT', root, c);
      }
      if (!out || !out.handled) {
        const arb = HKRuntime.inputArbiter;
        if (arb) {
          if (typeof arb.hasMode === 'function' && arb.hasMode('seated')) arb.popMode('seated');
          else if (typeof arb.pushMode === 'function') arb.pushMode('seated', { allowRmbDrag: true, allowPointerLock: true, allowWasd: false });
        }
        out = { handled: true, kind: 'seat', feedback: `入座状态已切换：${action.label || '座椅'}` };
      }
      _notify(c, out);
      return out;
    }

    if (kind === 'electronicPart' || kind === 'electronic') {
      const target = action.target || (root && root.userData && _canonicalElectronic(root.userData));
      if (!target) return { handled: false, kind };
      if (typeof c.onElectronic === 'function') {
        const res = c.onElectronic(action, target, c);
        if (res) { _notify(c, res); return res; }
      }
      let res = null;
      if (kind === 'electronicPart') {
        if (typeof target.trigger === 'function') res = target.trigger(action.tag, c);
        else if (typeof proto.triggerElectronic === 'function') res = proto.triggerElectronic(root, action.tag, c);
      } else {
        if (typeof target.toggle === 'function') res = target.toggle(c);
        else if (typeof target.trigger === 'function') res = target.trigger(action.tag, c);
        else if (typeof proto.triggerElectronic === 'function') res = proto.triggerElectronic(root, action.tag, c);
      }
      if (res == null && typeof proto.dispatchProtocol === 'function') {
        res = proto.dispatchProtocol('INTERACT', root, Object.assign({}, c, { hitTag: action.tag }));
      }
      const feedback = (typeof res === 'string')
        ? res
        : ((res && res.statusText) || target.statusText || action.label || '');
      const out = { handled: true, kind, feedback, raw: res };
      _notify(c, out);
      return out;
    }

    if (kind === 'mechanical') {
      const it = action.target || (root && root.userData && Array.isArray(root.userData.interactables)
        ? root.userData.interactables.find((x) => x && x.id !== 'roll' && typeof x.setValue === 'function')
        : null);
      if (!it) return { handled: false, kind: 'mechanical' };
      if (typeof c.onMechanical === 'function') {
        const res = c.onMechanical(action, it, c);
        if (res) { _notify(c, res); return res; }
      }
      const cur = Number.isFinite(it.value) ? it.value : (Number.isFinite(it._targetVal) ? it._targetVal : 0);
      const next = cur > 0.5 ? 0 : 1;
      if (typeof it.setValue === 'function') it.setValue(next);
      else if (typeof it.trigger === 'function') it.trigger(next);
      if (Number.isFinite(it.value)) it.value = next;
      else it.value = next;
      const uni = global.HKWorldUnifier || null;
      if (uni) {
        if (typeof uni.refreshRootDoors === 'function') { try { uni.refreshRootDoors(root); } catch (_) {} }
        else if (typeof uni._refreshRootDoors === 'function') { try { uni._refreshRootDoors(root); } catch (_) {} }
      }
      const out = {
        handled: true,
        kind: 'mechanical',
        target: it,
        value: next,
        feedback: `${next > 0.5 ? '打开/启用' : '关闭/复位'}了「${action.label || it.label || '机关'}」`,
      };
      _notify(c, out);
      return out;
    }

    if (kind === 'container') {
      let res = null;
      if (typeof proto.containerInteract === 'function') res = proto.containerInteract(root, c);
      if (!res || !res.handled) {
        if (typeof c.onContainerInteract === 'function') res = c.onContainerInteract(action, c);
      }
      if (!res) res = { handled: true, kind: 'container', feedback: `交互了「${action.label || '容器'}」` };
      _notify(c, res);
      return res;
    }

    if (kind === 'portable') {
      if (typeof c.onPickupPortable === 'function') {
        const res = c.onPickupPortable(action, c);
        if (res) {
          const out = (typeof res === 'object') ? res : { handled: true, feedback: `已拾取「${action.label || '便携物品'}」` };
          _notify(c, out);
          return out;
        }
      }
      if (hc && typeof hc.pickup === 'function' && root) {
        const ok = hc.pickup({
          kind: 'hk_portable',
          root,
          mesh: root,
          heldSlot: c.heldSlot,
          label: action.label || root.name || '便携物品',
          holdOffset: { x: 0, y: -0.05, z: 0 },
          holdRotation: { x: 0.08, y: -0.35, z: 0 },
        });
        const out = { handled: !!ok, kind: 'portable', feedback: ok ? `拾取了「${action.label || root.name || '便携物品'}」` : '' };
        _notify(c, out);
        return out;
      }
      const out = { handled: true, kind: 'portable', feedback: `拾取了「${action.label || '便携物品'}」` };
      _notify(c, out);
      return out;
    }

    if (kind === 'tippable') {
      let res = null;
      if (typeof proto.knockoverBin === 'function') res = proto.knockoverBin(root, c);
      if (!res || !res.handled) {
        if (typeof c.onTipPush === 'function') res = c.onTipPush(action, c);
        else {
          const phys = root && root.userData && root.userData.__hkPhysBody;
          if (phys) {
            phys.tipped = true;
            phys.tilt = Math.max(phys.tilt || 0, 0.9);
            res = { handled: true, kind: 'tippable', action: 'knockover', feedback: `已推倒「${action.label || '物品'}」` };
          }
        }
      }
      if (!res) res = { handled: true, kind: 'tippable', feedback: `已推倒「${action.label || '物品'}」` };
      _notify(c, res);
      return res;
    }

    if (kind === 'vehicle') {
      if (typeof c.onVehicleAction === 'function') {
        const res = c.onVehicleAction(action, c);
        if (res) { _notify(c, res); return res; }
      }
      const vSim = action.target || (root && root.userData && root.userData.__vehiclePhysics);
      if (vSim && (vSim.tipped || Math.abs(vSim.tilt || 0) > 0.45)) {
        if (typeof vSim.rightUp === 'function') vSim.rightUp();
        else if (typeof vSim.right === 'function') vSim.right();
        const out = { handled: true, kind: 'vehicle', action: 'rightUp', feedback: `正在扶正「${vSim.label || action.label || '载具'}」…` };
        _notify(c, out);
        return out;
      }
      if (vSim && (vSim.canGrabHandle || vSim.isHandheldCarrier || vSim.grabbed) && typeof proto.toggleVehicleGrab === 'function') {
        const res = proto.toggleVehicleGrab(root, vSim, c);
        if (res && res.handled) { _notify(c, res); return res; }
      }
      if (typeof proto.dispatchProtocol === 'function') {
        const res = proto.dispatchProtocol('INTERACT', root, c);
        if (res && res.handled) { _notify(c, res); return res; }
      }
      if (vSim && typeof vSim.applyImpulse === 'function') {
        const dirX = Number.isFinite(c.dirX) ? c.dirX : 0;
        const dirZ = Number.isFinite(c.dirZ) ? c.dirZ : -1;
        vSim.applyImpulse(dirX, dirZ, Number.isFinite(c.strength) ? c.strength : 1.45, c.hitPoint || null, false);
        const out = { handled: true, kind: 'vehicle', action: 'push', feedback: `推动「${vSim.label || action.label || '载具'}」` };
        _notify(c, out);
        return out;
      }
      const out = { handled: true, kind: 'vehicle', feedback: `操作了「${action.label || '载具'}」` };
      _notify(c, out);
      return out;
    }

    return { handled: false, kind };
  }

  // =========================================================================
  // executeSecondary(action, ctx) — [Q] 推倒/滑移/踢推
  // =========================================================================
  function executeSecondary(action, ctxRaw) {
    if (!action) return { handled: false };
    const c = Object.assign({}, ctxRaw || {});
    const root = action.root || c.root || null;
    if (root) c.root = root;
    const proto = _protocols() || {};
    const kind = action.kind;

    if (kind === 'container' || kind === 'tippable' || kind === 'portable') {
      let res = null;
      if (typeof proto.knockoverBin === 'function') res = proto.knockoverBin(root, c);
      if (!res || !res.handled) {
        if (typeof c.onTipPush === 'function') res = c.onTipPush(action, c);
        else {
          const phys = root && root.userData && root.userData.__hkPhysBody;
          if (phys) {
            phys.tipped = true;
            phys.tilt = Math.max(phys.tilt || 0, 0.9);
            if (Number.isFinite(c.dirX)) phys.tiltDirX = c.dirX;
            if (Number.isFinite(c.dirZ)) phys.tiltDirZ = c.dirZ;
            res = { handled: true, kind, action: 'knockover', feedback: `已推倒「${action.label || '容器'}」` };
          }
        }
      }
      if (!res) res = { handled: false, kind };
      _notify(c, res);
      return res;
    }

    if (kind === 'subBody') {
      const sim = action.sim || c.sim;
      const body = action.body;
      if (sim && typeof sim.pushBody === 'function' && body) {
        const dirX = Number.isFinite(c.dirX) ? c.dirX : 0;
        const dirZ = Number.isFinite(c.dirZ) ? c.dirZ : -1;
        sim.pushBody(body, dirX, dirZ, Number.isFinite(c.strength) ? c.strength : 1.95);
        const out = { handled: true, kind: 'subBody', action: 'push', feedback: `推晃了「${action.label || '物品'}」` };
        _notify(c, out);
        return out;
      }
      const out = { handled: false, kind: 'subBody' };
      return out;
    }

    if (kind === 'ladder') {
      const lad = action.target || (root && root.userData && root.userData.climbableLadder);
      if (!lad) return { handled: false, kind: 'ladder' };
      let dir = Number.isFinite(c.dirX) ? (c.dirX >= 0 ? 1 : -1) : 0;
      if (!dir && c.fp && Number.isFinite(c.fp.yaw)) dir = -Math.sin(c.fp.yaw) >= 0 ? 1 : -1;
      if (!dir) dir = 1;
      if (typeof proto.slideLadder === 'function') {
        proto.slideLadder(root, lad, dir, c);
        const out = { handled: true, kind: 'ladder', action: 'slide', feedback: '已沿滑轨推动木梯' };
        _notify(c, out);
        return out;
      }
      const it = lad.slideInteractable;
      if (it) {
        if (typeof it.nudgeX === 'function') it.nudgeX(dir * 0.26);
        else if (typeof it.setValue === 'function') {
          const curV = Number.isFinite(it.value) ? it.value : 0;
          it.setValue(Math.max(0, Math.min(1, curV + dir * 0.22)));
        }
        const out = { handled: true, kind: 'ladder', action: 'slide', feedback: '已沿滑轨推动木梯' };
        _notify(c, out);
        return out;
      }
      return { handled: false, kind: 'ladder' };
    }

    if (kind === 'vehicle') {
      const vSim = action.target || (root && root.userData && root.userData.__vehiclePhysics);
      if (typeof proto.dispatchProtocol === 'function') {
        const res = proto.dispatchProtocol('GENTLE_PLACE_OR_TIP', root, Object.assign({
          dirX: 0, dirZ: -1, strength: 1.65, isKickQ: true,
        }, c));
        if (res && res.handled) { _notify(c, res); return res; }
      }
      if (vSim && typeof vSim.applyImpulse === 'function') {
        const dirX = Number.isFinite(c.dirX) ? c.dirX : 0;
        const dirZ = Number.isFinite(c.dirZ) ? c.dirZ : -1;
        vSim.applyImpulse(dirX, dirZ, Number.isFinite(c.strength) ? c.strength : 1.65, c.hitPoint || null, true);
        const out = { handled: true, kind: 'vehicle', action: 'push', feedback: `推击了「${vSim.label || action.label || '载具'}」` };
        _notify(c, out);
        return out;
      }
      if (vSim && typeof vSim.kick === 'function') {
        vSim.kick(0, -1, 2.2);
        const out = { handled: true, kind: 'vehicle', action: 'kick', feedback: '轻推了载具' };
        _notify(c, out);
        return out;
      }
      return { handled: false, kind: 'vehicle' };
    }

    if (typeof c.onSecondary === 'function') {
      const res = c.onSecondary(action, c);
      if (res) { _notify(c, res); return res; }
    }
    return { handled: false, kind };
  }

  // =========================================================================
  // handleKey(code, ctx) — 统一 [E]/[Q]/[G]/[Z]/[U] 语义分发
  // =========================================================================
  function handleKey(code, ctxRaw) {
    const c = Object.assign({}, ctxRaw || {});
    const arb = HKRuntime.inputArbiter;
    const actionName = arb && typeof arb.resolveAction === 'function' ? arb.resolveAction(code) : null;
    const hc = _heldController();

    if (actionName === 'INTERACT' || code === 'KeyE') {
      const act = c.action || resolveAction(c);
      if (!act) return false;
      c.action = act;
      const res = executeAction(act, c);
      return !!(res && res.handled !== false);
    }

    if (actionName === 'GENTLE_PLACE_OR_TIP' || code === 'KeyQ') {
      const act = c.action || resolveAction(c);
      if (!act) return false;
      c.action = act;
      const res = executeSecondary(act, c);
      return !!(res && res.handled !== false);
    }

    if (actionName === 'THROW' || code === 'KeyG') {
      if (hc && typeof hc.throwHeld === 'function') {
        const res = hc.throwHeld(c);
        return !!res;
      }
      if (typeof c.onThrow === 'function') return !!c.onThrow(c);
      return false;
    }

    if (actionName === 'RETURN_OR_BINOCULAR' || code === 'KeyZ') {
      if (hc && typeof hc.returnToOrigin === 'function') {
        const res = hc.returnToOrigin(c);
        if (res) {
          if (typeof res === 'object' && !res.feedback) res.feedback = '已归位放回';
          _notify(c, res);
          return true;
        }
      }
      if (typeof c.onReturn === 'function') return !!c.onReturn(c);
      return false;
    }

    if (actionName === 'USE_HELD' || code === 'KeyU') {
      if (hc && typeof hc.useHeld === 'function') {
        const res = hc.useHeld(c);
        if (res && (res.used || res.handled)) {
          _notify(c, res);
          return true;
        }
      }
      if (typeof c.onUseHeld === 'function') return !!c.onUseHeld(c);
      return false;
    }

    return false;
  }

  HKRuntime.fpGovernor = {
    INTERACT_REACH,
    registerProvider,
    unregisterProvider,
    getProviders,
    resolveAction,
    executeAction,
    executeSecondary,
    handleKey,
    formatPrompt: _formatPrompt,
  };
})(typeof window !== 'undefined' ? window : globalThis);
