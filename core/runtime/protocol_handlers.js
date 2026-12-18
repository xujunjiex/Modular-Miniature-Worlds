/**
 * core/runtime/protocol_handlers.js — Pipeline 5: 特殊资产协议唯一分发内核
 * =============================================================================
 * 统一全部 11 类核心资产协议字段（interactables / detachables / fpPickables /
 * electronic / handsetTether / seatSpec / containerSpec / __vehiclePhysics /
 * __tabletopPhysics / __containerPhysics / hkPortable / colliders），消除 electronicFX
 * 漂移、补齐主世界 containerSpec 与通用 handsetTether.onUse()、可攀爬木梯控制、
 * 手持使用分发（dispatchUseHeld）以及子刚体拾取/放置/归位共享执行器。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const CANONICAL_PROTOCOLS = Object.freeze([
    'interactables',
    'detachables',
    'fpPickables',
    'electronic',
    'handsetTether',
    'seatSpec',
    'containerSpec',
    '__vehiclePhysics',
    '__tabletopPhysics',
    'hkPortable',
    'colliders',
  ]);

  function _T() { return global.THREE || global.T || null; }
  function _isDescendant(node, ancestor) {
    let cur = node;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }
  function _num(v, fallback) { return Number.isFinite(v) ? v : fallback; }
  function _getHeldSlot(c) {
    const wr = global.__hkWorldRuntime || null;
    const ctx = c || {};
    return ctx.heldSlot || (ctx.holder && ctx.holder.heldSlot) || (wr && wr.heldSlot) || null;
  }
  function _syncBodyTransform(tSim, body) {
    if (!tSim || !body) return;
    if (body.shelvedIn) {
      if (typeof tSim._syncShelvedTransform === 'function') { tSim._syncShelvedTransform(body); return; }
      if (body.shelvedIn.parentNode && body.shelvedIn.localPos && body.pivot) {
        body.shelvedIn.parentNode.updateMatrixWorld(true);
        const wp = body.shelvedIn.localPos.clone().applyMatrix4(body.shelvedIn.parentNode.matrixWorld);
        const inv = new (_T().Matrix4)().copy(tSim.root.matrixWorld).invert();
        wp.applyMatrix4(inv);
        body.pos.copy(wp);
      }
    }
    if (typeof tSim._syncTransform === 'function') tSim._syncTransform(body);
    else if (body.pivot && body.pos) body.pivot.position.copy(body.pos);
  }

  function getCanonicalElectronic(ud) {
    if (!ud) return null;
    if (!ud.electronic) {
      if (ud.electronicInteract) ud.electronic = ud.electronicInteract;
      else if (ud.electronicFX) ud.electronic = ud.electronicFX;
    }
    return ud.electronic || null;
  }

  function inspectAssetProtocols(root) {
    const ud = (root && root.userData) || {};
    const elec = getCanonicalElectronic(ud);
    const active = [];
    if (Array.isArray(ud.interactables) && ud.interactables.length) active.push('interactables');
    if (Array.isArray(ud.detachables) && ud.detachables.length) active.push('detachables');
    if (Array.isArray(ud.fpPickables) && ud.fpPickables.length) active.push('fpPickables');
    if (elec) active.push('electronic');
    if (ud.handsetTether) active.push('handsetTether');
    if (ud.seatSpec) active.push('seatSpec');
    if (ud.containerSpec) active.push('containerSpec');
    if (ud.__vehiclePhysics) active.push('__vehiclePhysics');
    if (ud.__tabletopPhysics) active.push('__tabletopPhysics');
    if (ud.hkPortable) active.push('hkPortable');
    if (Array.isArray(ud.colliders) && ud.colliders.length) active.push('colliders');
    return {
      active,
      hasLegacyElectronicFXOnly: !!(ud.electronicFX && !ud.electronic),
      label: (elec && elec.label) || ud.label || (root && root.name) || '',
    };
  }

  // =========================================================================
  // 共享可攀爬木梯控制器（Orbit/FP/Seated/Ladder 显式模式栈唯一所有权）
  // =========================================================================
  // 纯数组矩阵变换（列主序 Matrix4.elements），不依赖 THREE 构造器，最小无头上下文安全
  function _applyMat4XYZ(mat, x, y, z) {
    const e = mat && mat.elements;
    if (!e || e.length < 16) return { x, y, z };
    return {
      x: e[0] * x + e[4] * y + e[8] * z + e[12],
      y: e[1] * x + e[5] * y + e[9] * z + e[13],
      z: e[2] * x + e[6] * y + e[10] * z + e[14],
    };
  }

  function enterLadder(root, lad, ctx) {
    let c = ctx || {};
    let ladder = lad || null;
    // [Slice 3] Overload enterLadder(root, ctx): resolve root.userData.climbableLadder when only ctx is passed
    if (ctx === undefined && ladder && typeof ladder === 'object' &&
        !ladder.node && !ladder.axis && !ladder.topY &&
        (ladder.fp || ladder.state || ladder.holder || ladder.ctx || ladder.arbiter)) {
      c = ladder;
      ladder = (root && root.userData && root.userData.climbableLadder) || null;
    } else if (!ladder && ctx === undefined && root && root.userData && root.userData.climbableLadder) {
      ladder = root.userData.climbableLadder;
    }
    const holder = c.fp || c.state || c.holder || (c.ctx && (c.ctx.fp || c.ctx.state)) || null;
    if (!root || !ladder || !holder) return false;
    if (holder.onLadder) return false;
    let baseY = Number.isFinite(holder.y) ? holder.y : null;
    try {
      const anchor = (ladder.node && ladder.node.parent) ? ladder.node.parent : root;
      if (anchor && typeof anchor.updateMatrixWorld === 'function') anchor.updateMatrixWorld(true);
      if (baseY === null) {
        const aw = _applyMat4XYZ(anchor && anchor.matrixWorld, 0, 0, 0);
        if (Number.isFinite(aw.y)) baseY = aw.y;
      }
    } catch (_e) {}
    if (baseY === null) baseY = 0;
    holder.onLadder = { root, lad: ladder, baseY };
    if (Number.isFinite(holder.vy)) holder.vy = 0;
    if (typeof holder.onGround === 'boolean') holder.onGround = true;
    const arb = c.arbiter || HKRuntime.inputArbiter;
    if (arb && typeof arb.pushMode === 'function') {
      try { arb.pushMode('ladder', { allowRmbDrag: true, allowPointerLock: true, allowWasd: true }); } catch (_e) {}
    }
    return { handled: true, kind: 'climbableLadder', action: 'enter', label: ladder.label || '木梯' };
  }

  function exitLadder(ctx) {
    const c = ctx || {};
    const holder = c.fp || c.state || c.holder || (c.ctx && (c.ctx.fp || c.ctx.state)) || null;
    if (holder) {
      holder.onLadder = null;
      if (c.boostJump && Number.isFinite(holder.vy)) holder.vy = 2.6;
    }
    const arb = c.arbiter || HKRuntime.inputArbiter;
    if (arb && typeof arb.popMode === 'function') {
      try { arb.popMode('ladder'); } catch (_e) {}
    }
    return true;
  }

  function slideLadder(root, lad, dir, ctx) {
    if (!lad) return false;
    const d = dir >= 0 ? 1 : -1;
    const it = lad.slideInteractable;
    if (!it) return false;
    if (typeof it.nudgeX === 'function') {
      it.nudgeX(d * 0.26);
      return true;
    }
    if (typeof it.setValue === 'function') {
      const cur = Number.isFinite(it.value) ? it.value : 0;
      it.setValue(Math.max(0, Math.min(1, cur + d * 0.22)));
      return true;
    }
    return false;
  }

  function stepLadder(keys, dt, ctx) {
    // Accept canonical (keys, dt, ctx) and legacy (dt, keys, ctx) call order safely
    let K = keys, stepDt = dt;
    if (typeof K === 'number' || (K !== undefined && K !== null && typeof K !== 'object')) {
      const legacyDt = K;
      K = stepDt;
      stepDt = legacyDt;
    }
    K = K || {};
    stepDt = Number.isFinite(stepDt) ? Math.max(0, stepDt) : 0;
    const c = ctx || {};
    const holder = c.fp || c.state || c.holder || (c.ctx && (c.ctx.fp || c.ctx.state)) || null;
    if (!holder || !holder.onLadder) return false;
    const lad = holder.onLadder.lad;
    const root = holder.onLadder.root;
    if (!root || !lad) { exitLadder(c); return false; }
    if (K['Space'] || K['Escape']) {
      exitLadder(c);
      if (typeof holder.vy === 'number') holder.vy = 2.6;
      return true;
    }
    const climbInput = ((K['KeyW'] || K['ArrowUp']) ? 1 : 0) - ((K['KeyS'] || K['ArrowDown']) ? 1 : 0);
    const slideInput = ((K['KeyD'] || K['ArrowRight']) ? 1 : 0) - ((K['KeyA'] || K['ArrowLeft']) ? 1 : 0);
    const baseY = Number.isFinite(holder.onLadder.baseY) ? holder.onLadder.baseY
      : (Number.isFinite(holder.y) ? holder.y : 0);
    let localY = Math.max(0, (Number(holder.y) || 0) - baseY);
    const isX = lad.axis === 'x';
    const topY = Number.isFinite(lad.topY) ? lad.topY : 2.2;
    const railY = Math.max(0.2, Number.isFinite(lad.railY) ? lad.railY : 2.0);
    // X-axis parkSlide ladders allow climbing all the way to topY (auto-dismount); Z-axis bookshelf ladders keep 0.55m headroom stop
    const maxClimbY = isX ? Math.max(0.5, topY) : Math.max(0.5, topY - 0.55);
    if (climbInput !== 0) {
      localY = Math.max(0, Math.min(maxClimbY, localY + climbInput * 1.45 * stepDt));
    }
    const anchor = (lad.node && lad.node.parent) ? lad.node.parent : root;
    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);
    if (anchor && anchor !== root && typeof anchor.updateMatrixWorld === 'function') anchor.updateMatrixWorld(true);
    const mat = (anchor && anchor.matrixWorld) ? anchor.matrixWorld : (root && root.matrixWorld);
    // [Slice 3] X-axis parkSlide ladder: auto-dismount onto the slide's top platform when reaching top
    if (isX && climbInput > 0 && Array.isArray(lad.topPlatformPos) && lad.topPlatformPos.length >= 3 && localY >= topY - 0.12) {
      const tp = lad.topPlatformPos;
      const wp = _applyMat4XYZ(mat, Number(tp[0]) || 0, Number(tp[1]) || 0, Number(tp[2]) || 0);
      holder.x = wp.x;
      holder.y = wp.y;
      holder.z = wp.z;
      if (Number.isFinite(holder.vy)) holder.vy = 0;
      holder.onGround = true;
      exitLadder(c);
      return true;
    }
    const exitingToGround = (localY <= 0.02 && climbInput < 0);
    if (exitingToGround) localY = 0;
    holder.vy = 0;
    holder.onGround = true;
    if (slideInput !== 0 && lad.slideInteractable && typeof lad.slideInteractable.nudgeX === 'function') {
      lad.slideInteractable.nudgeX(slideInput * 0.65 * stepDt);
    }
    const frac = Math.max(0, Math.min(1, localY / railY));
    const footZ = Number.isFinite(lad.footZ) ? lad.footZ : 0;
    const railZ = Number.isFinite(lad.railZ) ? lad.railZ : footZ;
    const nodeX = (lad.node && lad.node.position && Number.isFinite(lad.node.position.x)) ? lad.node.position.x : 0;
    const footX = Number.isFinite(lad.footX) ? lad.footX : nodeX;
    const railX = Number.isFinite(lad.railX) ? lad.railX : nodeX;
    let localX, localZ;
    if (isX) {
      // Interpolate localX footX -> railX and apply 0.30m standing clearance on the entry side (-X for parkSlide)
      const entrySide = (footX > railX) ? 1 : -1;
      localX = footX + (railX - footX) * frac + entrySide * 0.30;
      localZ = footZ + (railZ - footZ) * frac;
    } else {
      localX = nodeX;
      localZ = footZ + (railZ - footZ) * frac + 0.34;
    }
    const anchorWorld = _applyMat4XYZ(mat, 0, 0, 0);
    const wp = _applyMat4XYZ(mat, localX, localY, localZ);
    holder.x = wp.x;
    holder.z = wp.z;
    holder.y = wp.y + (baseY - anchorWorld.y);
    if (exitingToGround) {
      holder.y = baseY;
      if (Number.isFinite(holder.vy)) holder.vy = 0;
      holder.onGround = true;
      exitLadder(c);
      return true;
    }
    const cam = c.camera || c.fpCamera || null;
    if (cam && c.syncCamera === true && cam.position && typeof cam.position.set === 'function') {
      cam.position.set(holder.x, holder.y + (holder.eyeH || 1.48), holder.z);
    }
    return true;
  }

  // =========================================================================
  // 容器协议：[E] 开关盖/拾取子件/循环装填；[Q] 真实推倒容器
  // =========================================================================
  function containerInteract(root, ctx) {
    if (!root || !root.userData) return { handled: false, kind: 'container', feedback: '' };
    const ud = root.userData;
    const c = ctx || {};
    // 0) 若显式给出或准星命中 tSim/cSim 子刚体，优先拾取/使用该子件
    if (c.body) {
      const res = (c.simKind === 'container')
        ? pickupContainerBody(root, c.sim || ud.__containerPhysics, c.body, c)
        : pickupTabletopBody(root, c.body, c);
      if (res && res.handled) return res;
    }
    const ir = HKRuntime.interactionRouter;
    if (c.raycaster && ir && typeof ir.findAimedSubBody === 'function') {
      const sub = ir.findAimedSubBody(c.raycaster, root, c.maxDist || 2.4);
      if (sub && sub.body) {
        const subCtx = Object.assign({}, c, { sim: sub.sim, simKind: sub.kind, tSim: sub.kind === 'tabletop' ? sub.sim : c.tSim, cSim: sub.kind === 'container' ? sub.sim : c.cSim });
        const res = sub.kind === 'container'
          ? pickupContainerBody(root, sub.sim, sub.body, subCtx)
          : pickupTabletopBody(root, sub.body, subCtx);
        if (res && res.handled) return res;
      }
    }
    // 1) 开/合盖或门（优先准星直接命中的 interactable，其次首个盖子/门）
    const interList = Array.isArray(ud.interactables) ? ud.interactables : [];
    if (interList.length) {
      let targetIt = null;
      if (c.hitObject) {
        for (let ii = 0; ii < interList.length; ii++) {
          const it = interList[ii];
          const itNode = it && (it.node || it.pivot || it.mesh);
          if (itNode && (_isDescendant(c.hitObject, itNode) || _isDescendant(itNode, c.hitObject))) { targetIt = it; break; }
        }
      }
      if (!targetIt) {
        for (let ii = 0; ii < interList.length; ii++) {
          const it = interList[ii];
          if (!it) continue;
          if (it.id === 'lid' || /lid|cap|door|flap|盖|门/i.test(String(it.id || '') + ' ' + String(it.label || ''))) { targetIt = it; break; }
        }
      }
      if (targetIt) {
        const cur = Number.isFinite(targetIt.value) ? targetIt.value : 0;
        const next = cur > 0.5 ? 0 : 1;
        if (typeof targetIt.setValue === 'function') targetIt.setValue(next);
        else if (typeof ud.setOpen === 'function') ud.setOpen(next);
        targetIt.value = next;
        const label = targetIt.label || (ud.containerSpec && ud.containerSpec.label) || root.name || '容器盖';
        return {
          handled: true,
          kind: 'container',
          action: 'toggle',
          feedback: next > 0.5 ? `已打开「${label}」` : `已合上「${label}」`,
        };
      }
    }
    // 2) 无盖容器：循环装填 / 交互
    const cctx = ud.__hkContainerCtx;
    if (cctx && typeof cctx.populate === 'function') {
      cctx.populate();
      return { handled: true, kind: 'container', action: 'populate', feedback: `已重新整理「${cctx.cKey || (ud.containerSpec && ud.containerSpec.kind) || root.name || '容器'}」内物品` };
    }
    if (ud.containerSpec && typeof ud.containerSpec.onInteract === 'function') {
      const fb = ud.containerSpec.onInteract(c);
      return { handled: true, kind: 'container', action: 'interact', feedback: typeof fb === 'string' ? fb : '已与容器互动' };
    }
    return { handled: true, kind: 'container', action: 'touch', feedback: `轻触了「${(ud.containerSpec && ud.containerSpec.label) || root.name || '容器'}」` };
  }

  // 推倒/倾倒容器：onTip -> TabletopPhysics 桶体 -> ContainerPhysics -> Physics3D -> __hkContainerCtx 真实倾倒态
  function knockoverBin(root, ctx) {
    if (!root || !root.userData) return { handled: false, kind: 'container', feedback: '' };
    const ud = root.userData;
    const c = ctx || {};
    const cs = ud.containerSpec;
    if (cs && typeof cs.onTip === 'function') {
      cs.onTip(c);
      return { handled: true, kind: 'container', action: 'knockover', feedback: cs.tipFeedback || `已推倒「${cs.label || root.name || '容器'}」` };
    }
    const dirX = Number.isFinite(c.dirX) ? c.dirX : 0;
    const dirZ = Number.isFinite(c.dirZ) ? c.dirZ : -1;
    const strength = Number.isFinite(c.strength) ? c.strength : 1.85;
    const tSim = ud.__tabletopPhysics || c.tSim || null;
    if (tSim && Array.isArray(tSim.bodies)) {
      let body = null;
      for (let bi = 0; bi < tSim.bodies.length; bi++) {
        const b = tSim.bodies[bi];
        if (!b || b.shattered) continue;
        if (b.container && (b.id === 'bin_trashBin' || b.id === 'bin_polyBin' || /bin_|trashTub|trashBin|polyBin/i.test(String(b.id || '') + ' ' + String(b.family || '')))) { body = b; break; }
      }
      if (!body) {
        for (let bi = 0; bi < tSim.bodies.length; bi++) {
          const b = tSim.bodies[bi];
          if (b && !b.shattered && b.container) { body = b; break; }
        }
      }
      if (body) {
        if (typeof tSim.pushBody === 'function') tSim.pushBody(body, dirX, dirZ, strength);
        if (body.tipped !== true && (body.tilt || 0) < 0.35) {
          body.tilt = Math.max(body.tilt || 0, 0.5);
          body.tiltVel = (body.tiltVel || 0) + 3.2;
          body.tiltDirX = dirX; body.tiltDirZ = dirZ;
        }
        if (typeof tSim.wake === 'function') tSim.wake();
        return { handled: true, kind: 'container', action: 'knockover', feedback: `已推倒「${body.label || root.name || '容器'}」` };
      }
    }
    const cSim = ud.__containerPhysics || c.cSim || null;
    if (cSim && typeof cSim.dropAll === 'function') {
      cSim.dropAll();
      return { handled: true, kind: 'container', action: 'knockover', feedback: `已倾倒「${root.name || '容器'}」内物品` };
    }
    const phys = ud.__hkPhysBody || (c.body && c.body.mode === 'tippable' ? c.body : null);
    if (phys && typeof phys === 'object') {
      phys.tipped = true;
      phys.tilt = Math.max(phys.tilt || 0, 0.9);
      phys.tiltDirX = dirX; phys.tiltDirZ = dirZ;
      if (typeof phys.onTip === 'function') {
        try { phys.onTip(phys, phys.tiltDirX, phys.tiltDirZ); } catch (_) {}
      }
      if (global.Physics3D && typeof global.Physics3D.wake === 'function') global.Physics3D.wake(phys);
      return { handled: true, kind: 'container', action: 'knockover', feedback: `已推倒「${root.name || '容器'}」` };
    }
    const cctx = ud.__hkContainerCtx;
    if (cctx) {
      cctx.isKnocked = true;
      ud.__hkBinKnocked = true;
      const interList = Array.isArray(ud.interactables) ? ud.interactables : [];
      for (let ii = 0; ii < interList.length; ii++) {
        const it = interList[ii];
        if (!it) continue;
        if (it.id === 'lid' || /lid/i.test(String(it.id || ''))) {
          if (typeof it.setValue === 'function') {
            const cur = Number.isFinite(it.value) ? it.value : 0;
            if (cur < 0.5) it.setValue(1);
          }
        }
      }
      if (cctx.knockSim && typeof cctx.knockSim.step === 'function') cctx.knockSim.step(1 / 60);
      return { handled: true, kind: 'container', action: 'knockover', feedback: `已推倒「${(cs && cs.label) || root.name || '容器'}」` };
    }
    if (cs) {
      ud.__hkBinKnocked = true;
      return { handled: true, kind: 'container', action: 'knockover', feedback: `已倾倒「${cs.label || root.name || '容器'}」` };
    }
    return { handled: false, kind: 'container', feedback: '' };
  }

  // =========================================================================
  // 载具协议：握把推拉/提起、扶正、踢推与货物装载
  // =========================================================================
  function toggleVehicleGrab(root, vSim, ctx) {
    const c = ctx || {};
    const v = vSim || (root && root.userData && root.userData.__vehiclePhysics);
    if (!v) return { handled: false, kind: 'vehicle', feedback: '' };
    const holder = c.state || c.fp || null;
    const grabbedNow = !!(v.grabbed || (holder && holder.grabbed && holder.grabbed.vSim === v));
    if (grabbedNow) return releaseVehicleGrab(root, v, c);
    if (v.tipped || Math.abs(v.tilt || 0) > 0.45) {
      if (typeof v.rightUp === 'function') v.rightUp();
      return { handled: true, kind: 'vehicle', action: 'rightUp', feedback: `正在扶正「${v.label || '载具'}」…` };
    }
    if (!v.canGrabHandle && !v.isHandheldCarrier) {
      return { handled: false, kind: 'vehicle', feedback: '' };
    }
    v.grabbed = true;
    if (v.isHandheldCarrier) {
      v.airborne = false;
      if (v.rollNode && Number.isFinite(v.rollNode.position.y)) v.rollNode.position.y = Math.max(0, v.rollNode.position.y);
    }
    if (holder) {
      holder.grabbed = {
        kind: v.isHandheldCarrier ? 'carrier' : 'vehicle',
        vSim: v,
        root: root || null,
        node: v.rollNode || root || null,
      };
    }
    if (root && root.userData) root.userData.__hkGrabbedVehicle = true;
    return {
      handled: true,
      kind: 'vehicle',
      action: 'grab',
      feedback: v.isHandheldCarrier ? `已提起「${v.label || '提篮'}」` : `已握住「${v.label || '载具'}」推把！按 W/S 推行，[E] 松开`,
    };
  }

  function releaseVehicleGrab(root, vSim, ctx) {
    const c = ctx || {};
    const v = vSim || (root && root.userData && root.userData.__vehiclePhysics);
    const holder = c.state || c.fp || null;
    if (!v && !(holder && holder.grabbed)) return { handled: false, kind: 'vehicle', feedback: '' };
    if (v) {
      v.grabbed = false;
      if (v.isHandheldCarrier) {
        v.airborne = false;
        v.vx = 0; v.vz = 0; v.pitch = 0;
        if (v.rollNode && Number.isFinite(v.rollNode.position.y)) v.rollNode.position.y = 0;
        if (typeof v.syncMountedCargo === 'function') v.syncMountedCargo(0);
      }
      if (root && root.userData) root.userData.__hkGrabbedVehicle = false;
    }
    if (holder && holder.grabbed) holder.grabbed = null;
    return { handled: true, kind: 'vehicle', action: 'release', feedback: `已松开「${(v && v.label) || '载具'}」` };
  }

  // 轮询步进被握住的载具（主世界 tick 与 Studio update 共用同一运动学入口）
  function stepVehicleGrab(dt, ctx) {
    const c = ctx || {};
    const holder = c.state || c.fp || null;
    if (!holder) return false;
    const grabbed = c.grabbed || (holder && holder.grabbed) || null;
    if (!grabbed || !grabbed.vSim) return false;
    const v = grabbed.vSim;
    if (!v.grabbed) {
      if (holder.grabbed) holder.grabbed = null;
      return false;
    }
    const yaw = Number(holder.yaw) || 0;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    if (v.isHandheldCarrier && typeof v.updateCarried === 'function') {
      const dist = v.grabDist || 0.56;
      const tx = (Number(holder.x) || 0) + fwdX * dist;
      const ty = Math.max(0.28, (Number(holder.y) || 0) + (Number(holder.eyeH) || 1.48) - 0.68);
      const tz = (Number(holder.z) || 0) + fwdZ * dist;
      v.updateCarried(dt, tx, ty, tz, yaw, 0);
      return true;
    }
    if (typeof v.updateSpringPush === 'function') {
      const keep = v.updateSpringPush(dt, Number(holder.x) || 0, Number(holder.z) || 0, yaw);
      if (!keep) {
        v.grabbed = false;
        if (holder.grabbed) holder.grabbed = null;
        return false;
      }
      return true;
    }
    return false;
  }

  // =========================================================================
  // 统一手持 [U] 使用内核（双宿主共用：绳系 onUse / 折叠椅 / useKind 全量效果）
  // =========================================================================
  function _emitExtinguisher(tSim, body, ctx) {
    const T = _T();
    const c = ctx || {};
    const cam = c.camera || c.fpCamera || null;
    const mesh = body && body.mesh;
    if (!mesh || typeof mesh.userData.__extEmitPowder !== 'function') {
      return { handled: true, kind: 'extinguisher', feedback: '🧯 按下压把！正在向前喷射 ABC 干粉灭火剂！' };
    }
    let origW;
    let dirW;
    if (cam && cam.getWorldPosition && cam.getWorldDirection) {
      origW = new T.Vector3();
      dirW = new T.Vector3();
      cam.getWorldPosition(origW);
      cam.getWorldDirection(dirW);
    } else {
      const holder = c.fp || c.state || { x: 0, y: 0, z: 0, yaw: 0 };
      const yaw = Number(holder.yaw) || 0;
      origW = new T.Vector3(Number(holder.x) || 0, (Number(holder.y) || 0) + (Number(holder.eyeH) || 1.48), Number(holder.z) || 0);
      dirW = new T.Vector3(-Math.sin(yaw), -0.08, -Math.cos(yaw)).normalize();
    }
    try { mesh.userData.__extEmitPowder(origW, dirW, 0.083); } catch (_) {}
    if (tSim && Array.isArray(tSim.bodies)) {
      for (let bi = 0; bi < tSim.bodies.length; bi++) {
        const b = tSim.bodies[bi];
        if (!b || b === body || b.shattered || b.mountedOn || !b.pivot) continue;
        b.pivot.getWorldPosition(origW);
        const dx = origW.x - (c.fp ? c.fp.x : origW.x), dz = origW.z - (c.fp ? c.fp.z : origW.z);
        const dist = Math.hypot(dx, dz);
        if (dist > 2.4 || dist < 0.12) continue;
        if (b.mass > 8) continue;
      }
    }
    return { handled: true, kind: 'extinguisher', feedback: '🧯 按下压把！正在向前喷射 ABC 干粉灭火剂！' };
  }

  function _swingPushNearby(tSim, body, ctx) {
    const T = _T();
    const c = ctx || {};
    const holder = c.fp || c.state || null;
    if (!tSim || !Array.isArray(tSim.bodies) || !body || !body.pivot) return;
    const bodyW = new T.Vector3();
    body.pivot.getWorldPosition(bodyW);
    const yaw = holder ? (Number(holder.yaw) || 0) : 0;
    const dirX = -Math.sin(yaw), dirZ = -Math.cos(yaw);
    for (let bi = 0; bi < tSim.bodies.length; bi++) {
      const ob = tSim.bodies[bi];
      if (!ob || ob === body || ob.shattered || ob.mountedOn || !ob.pivot) continue;
      const ow = new T.Vector3();
      ob.pivot.getWorldPosition(ow);
      const dx = ow.x - bodyW.x, dz = ow.z - bodyW.z;
      if (Math.hypot(dx, dz) > 1.15) continue;
      if (dx * dirX + dz * dirZ < -0.32) continue;
      if (typeof tSim.pushBody === 'function') tSim.pushBody(ob, dirX, dirZ, 1.45);
    }
  }

  function toggleFoldingChair(root, ctx) {
    const c = ctx || {};
    const body = c.body || (root && root.userData && root.userData.foldingChairBody) || null;
    const mesh = (body && body.mesh) || (root && root.userData && root.userData.foldingChairBody && root.userData.foldingChairBody.mesh) || null;
    if (!body || !mesh || !mesh.userData || typeof mesh.userData.__syncFoldingChairState !== 'function') {
      return { used: false, handled: false, kind: 'foldingChair', feedback: '' };
    }
    mesh.userData.__fcFolded = !mesh.userData.__fcFolded;
    mesh.userData.__syncFoldingChairState(body, !!c.isHeld);
    if (root && root.userData) root.userData.__fcFolded = !!mesh.userData.__fcFolded;
    const folded = !!mesh.userData.__fcFolded;
    return {
      used: true,
      handled: true,
      kind: 'foldingChair',
      folded,
      feedback: folded ? '🪑 已折叠收拢折叠椅（轻便易携）' : '🪑 已展开折叠椅（放于地面即可入座）',
    };
  }

  function dispatchUseHeld(active, ctx) {
    const c = ctx || {};
    if (!active) return { used: false, handled: false, kind: null, feedback: '' };
    const tether = active.tether || (active.tetherCtx && active.tetherCtx.tether) || (active.root && active.root.userData && active.root.userData.handsetTether) || null;
    if (tether && typeof tether.onUse === 'function') {
      const fb = tether.onUse(c);
      return { used: true, handled: true, kind: 'handsetTether', feedback: typeof fb === 'string' ? fb : `已使用「${tether.label || active.label || '连线手柄'}」` };
    }
    const body = active.body || null;
    const tSim = active.tSim || active.sim || null;
    const mesh = active.mesh || active.pivot || active.obj || (body && body.mesh) || null;
    if (body) {
      const useKind = body.useKind || (body.variant === 'foldingChair' ? 'toggle_fold' : null);
      if (body.variant === 'foldingChair' || useKind === 'toggle_fold' || useKind === 'foldingChair') {
        return toggleFoldingChair(active.root || (tSim && tSim.root), { body, isHeld: true, tSim, scene: c.scene });
      }
      if (body.useKind === 'extinguisher') {
        return _emitExtinguisher(tSim, body, c);
      }
      if (body.useKind === 'swing') {
        _swingPushNearby(tSim, body, c);
        return { used: true, handled: true, kind: 'swing', feedback: `🧹 挥动「${body.origLabel || body.label || '工具'}」！` };
      }
      if (body.isEmptyBottle || body.isEmptyVessel || (body.useKind === 'drink' && body.usesLeft <= 0)) {
        if (body.useKind === 'umbrella') {
          // fallthrough: umbrella still toggles even if labeled emptyVessel? useBody handles state
        } else {
          return { used: false, handled: true, kind: body.useKind || 'empty', feedback: `「${body.label || body.origLabel || '物品'}」已经空了，按 G 丢弃或按 E 放回` };
        }
      }
      if (body.useKind === 'umbrella' && typeof body.mesh.userData.__syncUmbrellaState === 'function' && (!tSim || typeof tSim.useBody !== 'function')) {
        if (body.mesh.userData.__umbOpen === undefined) body.mesh.userData.__umbOpen = true;
        body.mesh.userData.__umbOpen = !body.mesh.userData.__umbOpen;
        const open = !!body.mesh.userData.__umbOpen;
        body.mesh.userData.__syncUmbrellaState(body, true);
        return { used: true, handled: true, kind: 'umbrella', open, feedback: open ? `☂️ 已撑开「${body.label}」` : `🌂 已收拢「${body.label}」` };
      }
      if (tSim && typeof tSim.useBody === 'function' && body.useKind && body.useKind !== 'none' && body.useKind !== 'knock') {
        const res = tSim.useBody(body, true) || {};
        const kind = body.useKind;
        let feedback = res.msg || `已使用「${body.label || body.origLabel || '物品'}」`;
        if (res.becameEmpty) feedback += `（已空）`;
        if (res.consumed) feedback += `（已消耗）`;
        return {
          used: true,
          handled: true,
          kind,
          feedback,
          res,
          becameEmpty: !!res.becameEmpty,
          consumed: !!res.consumed,
          autoDropEmpty: !!res.autoDropEmpty,
        };
      }
      if (body.useKind === 'spray' && mesh && typeof mesh.userData.__emitSpray === 'function') {
        try { mesh.userData.__emitSpray(c.camera || c.fpCamera || null); } catch (_) {}
        return { used: true, handled: true, kind: 'spray', feedback: `💦 喷洒「${body.label || '喷雾器'}」` };
      }
      if (body.useKind === 'read' || body.useKind === 'weigh' || body.useKind === 'sweep' || body.useKind === 'splash') {
        if (tSim && typeof tSim.useBody === 'function') {
          const res = tSim.useBody(body, true) || {};
          return { used: true, handled: true, kind: body.useKind, feedback: res.msg || `已使用「${body.label || '物品'}」`, res };
        }
      }
    }
    if (active.item && typeof active.item.onUse === 'function') {
      const msg = active.item.onUse(active.item, c);
      return { used: true, handled: true, kind: 'pickable', feedback: typeof msg === 'string' ? msg : `已使用「${active.item.label || active.label || '物品'}」` };
    }
    if (typeof active.onUse === 'function') {
      const msg = active.onUse(c);
      return { used: true, handled: true, kind: active.kind || 'onUse', feedback: typeof msg === 'string' ? msg : `已使用「${active.label || '道具'}」` };
    }
    return { used: false, handled: false, kind: null, feedback: '' };
  }

  // =========================================================================
  // 子刚体拾取/共享放置/归位（TabletopPhysics.bodies / ContainerPhysics.bodies）
  // =========================================================================
  function pickupTabletopBody(root, body, ctx) {
    if (!root || !body || !body.pivot) return { handled: false, feedback: '' };
    const c = ctx || {};
    const hc = HKRuntime.heldController;
    if (hc && typeof hc.isAnyHeld === 'function' && hc.isAnyHeld({ fp: c.fp, state: c.state })) {
      return { handled: false, feedback: '已手持物品，请先放置或抛掷' };
    }
    const tSim = c.tSim || (root.userData && root.userData.__tabletopPhysics) || null;
    if (!tSim) return { handled: false, feedback: '' };
    const heldSlot = _getHeldSlot(c);
    if (!heldSlot || typeof heldSlot.add !== 'function') return { handled: false, feedback: '' };
    const isFoldChair = body.variant === 'foldingChair' || body.id === 'folding_chair_body';
    if (body.canPickup === false && !body.allowPickup && !isFoldChair) return { handled: false, feedback: '' };
    if (!hc || typeof hc.pickup !== 'function') return { handled: false, feedback: '' };

    const origin = {
      pos: body.pos ? body.pos.clone() : null,
      yaw: body.yaw || 0,
      tilt: body.tilt || 0,
      tiltVel: body.tiltVel || 0,
      rollAng: body.rollAng || 0,
      shelvedIn: body.shelvedIn || null,
      inContainer: body.inContainer || null,
      seatedOnBin: body.seatedOnBin || null,
      mountedOn: body.mountedOn || null,
      wasInBodies: Array.isArray(tSim.bodies) && tSim.bodies.includes(body),
      pivotParent: body.pivot.parent || null,
      pivotPos: body.pivot.position.clone(),
      pivotQuat: body.pivot.quaternion.clone(),
    };
    const idx = Array.isArray(tSim.bodies) ? tSim.bodies.indexOf(body) : -1;
    if (idx >= 0) tSim.bodies.splice(idx, 1);
    if (body.shelvedIn) {
      const sl = body.shelvedIn;
      if (sl.occupant === body) sl.occupant = null;
      if (!sl.isPortableDocked) {
        const refs = Array.isArray(body._colliderRefs) ? body._colliderRefs : (body._colliderRef ? [body._colliderRef] : []);
        for (let ci = 0; ci < refs.length; ci++) if (refs[ci]) refs[ci].disabled = false;
      }
      body.shelvedIn = null;
    }
    if (body.inContainer) {
      const ct = body.inContainer;
      if (ct && ct.occupant === body) ct.occupant = null;
      body.inContainer = null;
    }
    body.seatedOnBin = null;
    body.caughtInBin = null;
    if (body.mountedOn) {
      const v = body.mountedOn;
      if (typeof v.detachCargo === 'function') { try { v.detachCargo(body); } catch (_) {} }
      else if (v.cargoSim && Array.isArray(v.cargoSim.bodies)) {
        const ci = v.cargoSim.bodies.indexOf(body);
        if (ci >= 0) v.cargoSim.bodies.splice(ci, 1);
      }
      body.mountedOn = null;
      body.mountLocalPos = null;
    }
    if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
    body.wasThrown = false;
    if (body.mesh && body.mesh.userData) {
      if (typeof body.mesh.userData.__syncUmbrellaState === 'function') body.mesh.userData.__syncUmbrellaState(body, true);
      if (typeof body.mesh.userData.__syncFoldingChairState === 'function') body.mesh.userData.__syncFoldingChairState(body, true);
    }
    heldSlot.add(body.pivot);
    body.pivot.position.set(0.02, -0.04, -0.02);
    body.pivot.quaternion.identity();
    body.pivot.scale.set(1, 1, 1);
    body.pivot.visible = true;
    const label = body.label || (body.mesh && body.mesh.name) || root.name || '物品';
    const ok = hc.pickup({
      kind: 'tabletopBody',
      root,
      mesh: body.pivot,
      heldSlot,
      body,
      tSim,
      label,
      subItem: body,
      holdOffset: { x: 0.02, y: -0.04, z: -0.02 },
      holdRotation: { x: 0, y: 0, z: 0 },
      originSnapshot: origin,
      rootHeldFlag: false,
    });
    if (!ok) {
      if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
      if (origin.pivotParent) origin.pivotParent.add(body.pivot);
      body.pivot.position.copy(origin.pivotPos);
      body.pivot.quaternion.copy(origin.pivotQuat);
      if (origin.wasInBodies) tSim.bodies.push(body);
      if (origin.pos) body.pos.copy(origin.pos);
      body.yaw = origin.yaw; body.tilt = origin.tilt; body.tiltVel = origin.tiltVel; body.rollAng = origin.rollAng;
      body.shelvedIn = origin.shelvedIn; body.inContainer = origin.inContainer; body.seatedOnBin = origin.seatedOnBin;
      _syncBodyTransform(tSim, body);
      return { handled: false, feedback: '无法拾取该物品' };
    }
    return { handled: true, kind: 'tabletopBody', body, tSim, label, feedback: `已拿起「${label}」` };
  }

  function pickupContainerBody(root, cSim, body, ctx) {
    if (!root || !cSim || !body || !body.pivot) return { handled: false, feedback: '' };
    const c = ctx || {};
    const hc = HKRuntime.heldController;
    if (hc && typeof hc.isAnyHeld === 'function' && hc.isAnyHeld({ fp: c.fp, state: c.state })) {
      return { handled: false, feedback: '已手持物品，请先放置或抛掷' };
    }
    const heldSlot = _getHeldSlot(c);
    if (!heldSlot || typeof heldSlot.add !== 'function' || !hc || typeof hc.pickup !== 'function') {
      return { handled: false, feedback: '' };
    }
    const origin = {
      pos: body.pos ? body.pos.clone() : null,
      quat: body.quat ? body.quat.clone() : null,
      yaw: body.yaw || 0,
      tipped: !!body.tipped,
      tipAngle: body.tipAngle || 0,
      tipVel: body.tipVel || 0,
      vel: body.vel ? body.vel.clone() : null,
      wasInBodies: Array.isArray(cSim.bodies) && cSim.bodies.includes(body),
      pivotParent: body.pivot.parent || null,
      pivotPos: body.pivot.position.clone(),
      pivotQuat: body.pivot.quaternion.clone(),
    };
    const idx = Array.isArray(cSim.bodies) ? cSim.bodies.indexOf(body) : -1;
    if (idx >= 0) cSim.bodies.splice(idx, 1);
    if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
    heldSlot.add(body.pivot);
    body.pivot.position.set(0.02, -0.05, -0.02);
    body.pivot.quaternion.identity();
    const label = body.label || (body.mesh && body.mesh.userData && body.mesh.userData._itemKey) || (body.mesh && body.mesh.name) || root.name || '物品';
    const ok = hc.pickup({
      kind: 'containerBody',
      root,
      mesh: body.pivot,
      heldSlot,
      body,
      cSim,
      label,
      subItem: body,
      holdOffset: { x: 0.02, y: -0.05, z: -0.02 },
      holdRotation: { x: 0, y: 0, z: 0 },
      originSnapshot: origin,
      rootHeldFlag: false,
    });
    if (!ok) {
      if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
      if (origin.pivotParent) origin.pivotParent.add(body.pivot);
      body.pivot.position.copy(origin.pivotPos);
      body.pivot.quaternion.copy(origin.pivotQuat);
      if (origin.wasInBodies) cSim.bodies.push(body);
      return { handled: false, feedback: '无法拾取该物品' };
    }
    return { handled: true, kind: 'containerBody', body, cSim, label, feedback: `已拿起「${label}」` };
  }

  function _releaseHeldBinding(active, ctx) {
    if (!active) return;
    const mesh = active.mesh || active.pivot || (active.body && active.body.pivot) || null;
    const hc = HKRuntime.heldController;
    const cur = hc && typeof hc.getActiveRecord === 'function' ? hc.getActiveRecord() : null;
    if (hc && cur && cur === active && typeof hc.consumeActive === 'function') {
      hc.consumeActive();
      return;
    }
    if (mesh && mesh.parent) mesh.parent.remove(mesh);
    if (mesh && mesh.userData) mesh.userData.__hkHeld = false;
    if (active.body && active.body.mesh && active.body.mesh.userData) active.body.mesh.userData.__hkHeld = false;
    if (active.root && active.root.userData && active.rootHeldFlag !== false && active.kind !== 'tabletopBody' && active.kind !== 'containerBody') {
      active.root.userData.__hkHeld = false;
    }
    if (global.HKProps && typeof global.HKProps.invalidateColliderCache === 'function' && mesh) {
      global.HKProps.invalidateColliderCache(mesh);
    }
  }

  function placeHeldTabletopBody(active, plan, ctx) {
    const T = _T();
    const c = ctx || {};
    const h = active || null;
    if (!T || !h || !h.body || !h.tSim) return { status: 'none', handled: false, feedback: '' };
    const b = h.body;
    const tSim = h.tSim;
    const p = plan || {};
    const raw = p.rawPlan || p;
    const holder = c.fp || c.state || { x: 0, y: 0, z: 0, yaw: 0, eyeH: 1.48 };
    const cam = c.camera || c.fpCamera || null;
    const fpYaw = Number(holder.yaw) || 0;
    const curRec = HKRuntime.heldController && HKRuntime.heldController.getActiveRecord ? HKRuntime.heldController.getActiveRecord() : null;
    const isHeldControllerActive = !!(curRec && curRec === h);
    const clearStudioHeld = () => {
      if (c.state && c.state.heldItem === h) { c.state.heldItem = null; c.state.useAnim = null; }
      if (c.hc && typeof c.hc.hidePlacementPreview === 'function') c.hc.hidePlacementPreview();
    };

    // 1) 固定槽位容器
    if (p.kind === 'fixedSlot' && p.slotInfo && p.slotInfo.slot) {
      const info = p.slotInfo;
      if (!info.allowed) {
        const allowList = (global.HKProps && typeof global.HKProps.getPlaceableList === 'function')
          ? global.HKProps.getPlaceableList(info.slot.category).slice(0, 4).map((x) => x.label).join('、')
          : '合规小件';
        return { status: 'rejected', handled: true, feedback: `🚫 「${info.slot.label}」不可放入「${b.label}」（仅限：${allowList}等）` };
      }
      const sl = info.slot;
      const itemH = (b.meta && b.meta.halfH ? b.meta.halfH * 2 : 0.14);
      if (sl.clearH != null && itemH > sl.clearH - 0.002) {
        return { status: 'rejected', handled: true, feedback: `🚫 「${b.label}」过高（${(itemH * 100).toFixed(0)}cm），无法放入净高 ${(sl.clearH * 100).toFixed(0)}cm 的「${sl.label}」` };
      }
      _releaseHeldBinding(h, c);
      tSim.itemsGroup.add(b.pivot);
      const halfH = (b.meta && b.meta.halfH) || 0.07;
      const localP = typeof sl.getRootBodyPos === 'function'
        ? sl.getRootBodyPos(halfH, new T.Vector3())
        : sl.getRootLocalPos(new T.Vector3()).add(new T.Vector3(0, halfH, 0));
      const parentBodyLocal = typeof sl.getBodyLocalPos === 'function'
        ? sl.getBodyLocalPos(halfH, new T.Vector3())
        : (sl.localPos ? sl.localPos.clone().add(new T.Vector3(0, halfH, 0)) : localP.clone());
      b.shelvedIn = {
        slotId: sl.id,
        slotRef: sl,
        parentNode: sl.parentNode || null,
        localPos: parentBodyLocal,
        homePos: localP.clone(),
        homeYaw: sl.localYaw || 0,
        containerLabel: sl.label,
        requireDoorOpen: sl.requireOpenFn,
        isPortableDocked: !!(sl.isPortableSlot || (b.initShelvedIn && b.initShelvedIn.isPortableDocked)),
        parentBoxBody: (b.initShelvedIn && b.initShelvedIn.parentBoxBody) || null,
      };
      if (b.shelvedIn.isPortableDocked) {
        const crs = Array.isArray(b._colliderRefs) ? b._colliderRefs : (b._colliderRef ? [b._colliderRef] : []);
        crs.forEach((cr) => { if (cr) cr.disabled = true; });
      }
      sl.occupant = b;
      b.pos.copy(localP);
      b.vel.set(0, 0, 0);
      b.tilt = 0; b.tiltVel = 0; b.rollAng = 0;
      b.yaw = sl.localYaw || 0;
      b.onSurface = true;
      if (!tSim.bodies.includes(b)) tSim.bodies.push(b);
      _syncBodyTransform(tSim, b);
      clearStudioHeld();
      return { status: 'slotted', handled: true, feedback: `📦 已将「${b.label}」固定放入「${sl.label}」` };
    }

    // 2) 原位回放（书架/工具箱/便携嵌套子容器）
    if (p.kind === 'shelfHome' && b.initShelvedIn) {
      _releaseHeldBinding(h, c);
      tSim.itemsGroup.add(b.pivot);
      b.shelvedIn = b.initShelvedIn;
      if (b.shelvedIn.isPortableDocked || b.shelvedIn.parentBoxBody) {
        const crs = Array.isArray(b._colliderRefs) ? b._colliderRefs : (b._colliderRef ? [b._colliderRef] : []);
        crs.forEach((cr) => { if (cr) cr.disabled = true; });
      }
      if (b.initShelvedIn.homePos) b.pos.copy(b.initShelvedIn.homePos);
      b.vel.set(0, 0, 0);
      b.tilt = 0; b.tiltVel = 0; b.rollAng = 0;
      if (b.initShelvedIn.homeYaw !== undefined) b.yaw = b.initShelvedIn.homeYaw;
      b.onSurface = true;
      if (!tSim.bodies.includes(b)) tSim.bodies.push(b);
      _syncBodyTransform(tSim, b);
      clearStudioHeld();
      return { status: 'shelved', handled: true, feedback: `📦 已将「${b.label}」放回「${p.label || b.initShelvedIn.containerLabel || '原位'}」` };
    }

    // 3) 载具甲板/货斗装载
    const vSimMount = (p.vehicleMount && p.vehicleMount.vSim)
      || (p.targetRoot && p.targetRoot.userData && p.targetRoot.userData.__vehiclePhysics)
      || (tSim.root && tSim.root.userData && tSim.root.userData.__vehiclePhysics)
      || null;
    if (p.kind === 'vehicleMount' && vSimMount) {
      if (!p.allowed) {
        const allowStr = typeof vSimMount.getAllowedLabelsSummary === 'function' ? vSimMount.getAllowedLabelsSummary(5) : '';
        return { status: 'rejected', handled: true, feedback: `🚫 「${vSimMount.label}」不可装载「${b.label}」（仅限：${allowStr}）` };
      }
      const cargoSim = vSimMount.cargoSim || ((vSimMount.rollNode && vSimMount.rollNode.parent && vSimMount.rollNode.parent.userData && vSimMount.rollNode.parent.userData.__tabletopPhysics) || tSim);
      _releaseHeldBinding(h, c);
      const oldIdx = Array.isArray(tSim.bodies) ? tSim.bodies.indexOf(b) : -1;
      if (oldIdx >= 0 && cargoSim !== tSim) tSim.bodies.splice(oldIdx, 1);
      if (cargoSim && cargoSim !== tSim) {
        if (cargoSim.itemsGroup) cargoSim.itemsGroup.add(b.pivot);
        if (Array.isArray(cargoSim.bodies) && !cargoSim.bodies.includes(b)) cargoSim.bodies.push(b);
      } else {
        tSim.itemsGroup.add(b.pivot);
        if (!tSim.bodies.includes(b)) tSim.bodies.push(b);
      }
      const mountYaw = fpYaw - (Number(vSimMount.yaw) || 0);
      const mountedOk = typeof vSimMount.mountBodyAtWorldPt === 'function'
        ? vSimMount.mountBodyAtWorldPt(b, p.hitPoint || p.worldPos || null, mountYaw)
        : (typeof vSimMount.mountBody === 'function' ? vSimMount.mountBody(b) : false);
      if (mountedOk) {
        clearStudioHeld();
        const total = typeof vSimMount.getTotalMass === 'function' ? `（总重 ${vSimMount.getTotalMass()}kg）` : '';
        return { status: 'mounted', handled: true, feedback: `📦 已将「${b.label}」固定装上「${vSimMount.label}」${total}` };
      }
      // 空间已满：轻放地面
      const placeF = _defaultDropWorldPos(new T.Vector3(holder.x, holder.y + (holder.eyeH || 1.48), holder.z), cam, fpYaw, 0.95, (b.meta && b.meta.halfH) || 0.07);
      if (typeof tSim.placeBodyAt === 'function') tSim.placeBodyAt(b, placeF);
      clearStudioHeld();
      return { status: 'dropped', handled: true, feedback: `⚠️ 「${vSimMount.label}」当前空间已满，已轻放地面` };
    }

    // 4) SurfaceOccupancySolver 精确台面放置（防重叠 / 净高 / 支撑节点）
    if (p.kind === 'surfacePlace' && p.hitPoint && tSim.root) {
      if (!p.allowed) {
        const lbl = p.label || '该区域';
        if (p.rejectReason === 'too_tall') {
          const chCm = ((p.clearH || 0) * 100).toFixed(0);
          const ihCm = ((p.itemH || 0) * 100).toFixed(0);
          return { status: 'rejected', handled: true, feedback: `🚫 「${b.label}」过高（${ihCm}cm），无法放入净高 ${chCm}cm 的「${lbl}」` };
        }
        if (p.rejectReason === 'too_large') {
          return { status: 'rejected', handled: true, feedback: `🚫 「${b.label}」尺寸超出「${lbl}」内腔净空，无法放入` };
        }
        return { status: 'rejected', handled: true, feedback: `🚫 「${lbl}」空间已满，无法继续放入「${b.label}」` };
      }
      const bHalfH = (b.meta && b.meta.halfH) || 0.07;
      const itemH = bHalfH * 2;
      // 净高校验：从命中点向上投射
      const upOrigin = p.hitPoint.clone();
      upOrigin.y += 0.012;
      const upRay = new T.Raycaster(upOrigin, new T.Vector3(0, 1, 0), 0.005, itemH + 0.05);
      if (cam) upRay.camera = cam;
      const upHits = upRay.intersectObject(tSim.root, true);
      let clearH = Infinity;
      for (let ui = 0; ui < upHits.length; ui++) {
        const uh = upHits[ui];
        if (!uh.object || uh.object.isSprite || uh.object.isLine || uh.object.isPoints) continue;
        let vis = true;
        for (let q = uh.object; q; q = q.parent) { if (!vis || q.visible === false) { vis = false; break; } }
        if (!vis) continue;
        let skip = false;
        for (let q = uh.object; q; q = q.parent) {
          if (q === b.pivot || q === tSim.itemsGroup) { skip = true; break; }
        }
        if (skip) continue;
        clearH = uh.distance + 0.012;
        break;
      }
      if (clearH < itemH - 0.003) {
        return { status: 'rejected', handled: true, feedback: `🚫 「${b.label}」过高（${(itemH * 100).toFixed(0)}cm），此处净高仅 ${(clearH * 100).toFixed(0)}cm` };
      }
      _releaseHeldBinding(h, c);
      tSim.root.updateMatrixWorld(true);
      const invR = new T.Matrix4().copy(tSim.root.matrixWorld).invert();
      const targetSurfLocalY = p.hitPoint.clone().applyMatrix4(invR).y;
      b.shelvedIn = null;
      b._dockCooldown = 0;
      b._dockRestT = 0;
      b.yaw = (p.solvedYaw != null) ? p.solvedYaw : fpYaw;
      const exactPt = p.solvedWorldPos ? p.solvedWorldPos.clone() : p.hitPoint.clone();
      if (p.solvedWorldPos) {
        if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
        tSim.itemsGroup.add(b.pivot);
        if (!tSim.bodies.includes(b)) tSim.bodies.push(b);
        const lp0 = exactPt.clone().applyMatrix4(invR);
        b.pos.set(lp0.x, lp0.y + bHalfH, lp0.z);
      } else {
        const placeP = exactPt.clone();
        placeP.y += bHalfH + 0.003;
        if (typeof tSim.placeBodyAt === 'function') tSim.placeBodyAt(b, placeP);
        else {
          if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
          tSim.itemsGroup.add(b.pivot);
          if (!tSim.bodies.includes(b)) tSim.bodies.push(b);
          const lp0 = placeP.clone().applyMatrix4(invR);
          b.pos.set(lp0.x, lp0.y, lp0.z);
        }
      }
      b.pos.y = targetSurfLocalY + (typeof tSim._effectiveHalfH === 'function' ? tSim._effectiveHalfH(b) : bHalfH);
      b.vel.set(0, 0, 0);
      b.tilt = b.spawnTilt || 0;
      b.tiltVel = 0;
      b.onSurface = true;
      b.wasThrown = false;
      _syncBodyTransform(tSim, b);
      if (b.pivot) {
        b.pivot.updateMatrixWorld(true);
        const bb = new T.Box3().setFromObject(b.pivot);
        if (!bb.isEmpty()) {
          const rootMinY = bb.min.clone().applyMatrix4(invR).y;
          const deltaY = targetSurfLocalY - rootMinY;
          if (Math.abs(deltaY) < 0.25) {
            b.pos.y += deltaY;
            _syncBodyTransform(tSim, b);
          }
        }
      }
      const supNode = p.supportNode || tSim.root;
      if (supNode && supNode.updateMatrixWorld) supNode.updateMatrixWorld(true);
      const worldCenter = b.pos.clone().applyMatrix4(tSim.root.matrixWorld);
      const invSup = new T.Matrix4().copy(supNode.matrixWorld).invert();
      const localInSup = worldCenter.applyMatrix4(invSup);
      b.shelvedIn = {
        isAutoDocked: true,
        preservePose: true,
        parentNode: supNode,
        localPos: localInSup,
        homePos: b.pos.clone(),
        homeYaw: b.yaw,
        containerLabel: p.label || '台面',
        requireDoorOpen: typeof p.requireDoorOpen === 'function' ? p.requireDoorOpen : (() => true),
      };
      _syncBodyTransform(tSim, b);
      clearStudioHeld();
      return { status: 'placed', handled: true, feedback: `📦 已将「${b.label}」精确放置在「${p.label || '台面'}」` };
    }

    // 5) 地面/桌面通用轻放（foldingChair 展平 → 射线找台面 → 防重叠分离 → placeBodyAt）
    _releaseHeldBinding(h, c);
    if (b.variant === 'foldingChair' && b.mesh && typeof b.mesh.userData.__syncFoldingChairState === 'function') {
      const dirFC = new T.Vector3(-Math.sin(fpYaw), 0, -Math.cos(fpYaw));
      const placeFC = new T.Vector3((Number(holder.x) || 0) + dirFC.x * 0.92, 0.2, (Number(holder.z) || 0) + dirFC.z * 0.92);
      if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
      tSim.itemsGroup.add(b.pivot);
      if (!tSim.bodies.includes(b)) tSim.bodies.push(b);
      const fcWorld = new T.Vector3(placeFC.x, 0, placeFC.z);
      if (tSim.root && tSim.root.matrixWorld) {
        const invFC = new T.Matrix4().copy(tSim.root.matrixWorld).invert();
        fcWorld.applyMatrix4(invFC);
      }
      b.yaw = fpYaw + Math.PI;
      b.pos.set(fcWorld.x, 0.41, fcWorld.z);
      b.vel.set(0, 0, 0);
      b.onSurface = true;
      b.mesh.userData.__syncFoldingChairState(b, false);
      clearStudioHeld();
      return {
        status: 'placed',
        handled: true,
        feedback: b.mesh.userData.__fcFolded ? '🪑 已将折叠椅平放地面（按 E 可再次拿起）' : '🪑 已将折叠椅展开立于地面（可直接按 E 入座！）',
      };
    }
    const bRad = (b.meta && b.meta.radius) || 0.06;
    const bHalfH0 = (b.meta && b.meta.halfH) || 0.07;
    let placeP = _defaultDropWorldPos(new T.Vector3(Number(holder.x) || 0, (Number(holder.y) || 0) + (Number(holder.eyeH) || 1.48), Number(holder.z) || 0), cam, fpYaw, 0.95, bHalfH0);
    if (tSim.root) {
      tSim.root.updateMatrixWorld(true);
      const dir = cam && cam.getWorldDirection
        ? cam.getWorldDirection(new T.Vector3())
        : new T.Vector3(-Math.sin(fpYaw), -0.08, -Math.cos(fpYaw)).normalize();
      const eyeP = new T.Vector3(Number(holder.x) || 0, (Number(holder.y) || 0) + (Number(holder.eyeH) || 1.48), Number(holder.z) || 0);
      const dropRay = new T.Raycaster(eyeP, dir, 0.08, 1.85);
      if (cam) dropRay.camera = cam;
      const dHits = dropRay.intersectObject(tSim.root, true);
      for (let di = 0; di < dHits.length; di++) {
        const dh = dHits[di];
        if (!dh.object || !dh.object.visible || dh.object.isSprite || dh.object.isLine || dh.object.isPoints) continue;
        let isOwn = false;
        for (let q = dh.object; q; q = q.parent) { if (q === b.pivot) { isOwn = true; break; } }
        if (isOwn) continue;
        const n = dh.face ? dh.face.normal.clone().transformDirection(dh.object.matrixWorld).normalize() : new T.Vector3(0, 1, 0);
        if (n.y > 0.55) placeP.copy(dh.point);
        else placeP.copy(dh.point).addScaledVector(n, bRad + 0.06);
        placeP.y = Math.max(0.03, placeP.y + (n.y > 0.55 ? bHalfH0 + 0.004 : 0));
        break;
      }
      // 与现有刚体防重叠分离
      const _ow = new T.Vector3();
      const invR = new T.Matrix4().copy(tSim.root.matrixWorld).invert();
      for (let pass = 0; pass < 4; pass++) {
        for (let bi = 0; bi < tSim.bodies.length; bi++) {
          const ob = tSim.bodies[bi];
          if (!ob || ob === b || ob.shattered || !ob.pivot) continue;
          ob.pivot.getWorldPosition(_ow);
          const oHalfH = (ob.meta && ob.meta.halfH) || 0.06;
          if (Math.abs(_ow.y - placeP.y) > (bHalfH0 + oHalfH + 0.03)) continue;
          const oRad = (ob.meta && ob.meta.radius) || 0.05;
          const minSep = bRad + oRad + 0.015;
          let dx = placeP.x - _ow.x, dz = placeP.z - _ow.z;
          let dist = Math.hypot(dx, dz);
          if (dist < minSep) {
            if (dist < 1e-4) { dx = 1; dz = 0; dist = 1; }
            const push = (minSep - dist) + 0.004;
            placeP.x += (dx / dist) * push;
            placeP.z += (dz / dist) * push;
          }
        }
      }
      const lp = placeP.clone().applyMatrix4(invR);
      if (lp.y < bHalfH0) lp.y = bHalfH0;
      placeP = lp.applyMatrix4(tSim.root.matrixWorld);
    }
    if (typeof tSim.placeBodyAt === 'function') tSim.placeBodyAt(b, placeP);
    clearStudioHeld();
    return { status: 'dropped', handled: true, feedback: `已将「${b.label}」轻放地面` };
  }

  function _defaultDropWorldPos(eyeP, cam, fpYaw, forwardDist, halfH) {
    const T = _T();
    const dir = cam && cam.getWorldDirection ? cam.getWorldDirection(new T.Vector3()) : new T.Vector3(-Math.sin(fpYaw), -0.08, -Math.cos(fpYaw)).normalize();
    const placeP = eyeP.clone().addScaledVector(dir, forwardDist || 0.95);
    if (dir.y < -0.08) {
      const tFloor = -eyeP.y / dir.y;
      if (tFloor > 0.25 && tFloor < 2.2) placeP.copy(eyeP).addScaledVector(dir, tFloor);
    }
    placeP.y = Math.max((halfH || 0.05) + 0.03, placeP.y);
    return placeP;
  }

  function placeHeldContainerBody(active, plan, ctx) {
    const c = ctx || {};
    const h = active || null;
    if (!h || !h.body || !h.cSim) return { status: 'none', handled: false, feedback: '' };
    const b = h.body;
    const cSim = h.cSim;
    const orig = h.originSnapshot || {};
    _releaseHeldBinding(h, c);
    if (orig.pivotParent && typeof orig.pivotParent.add === 'function') orig.pivotParent.add(b.pivot);
    else if (cSim.fillGroup && typeof cSim.fillGroup.add === 'function') cSim.fillGroup.add(b.pivot);
    b.pivot.position.copy(orig.pivotPos || new (_T().Vector3)());
    b.pivot.quaternion.copy(orig.pivotQuat || new (_T().Quaternion)());
    if (orig.pos && b.pos) b.pos.copy(orig.pos);
    if (orig.quat && b.quat) b.quat.copy(orig.quat);
    if (b.vel && orig.vel) b.vel.copy(orig.vel);
    b.yaw = orig.yaw || 0;
    b.tipped = !!orig.tipped;
    b.tipAngle = orig.tipAngle || 0;
    b.tipVel = orig.tipVel || 0;
    if (Array.isArray(cSim.bodies) && !cSim.bodies.includes(b)) cSim.bodies.push(b);
    if (typeof cSim.wake === 'function') cSim.wake();
    if (c.state && c.state.heldItem === h) { c.state.heldItem = null; c.state.useAnim = null; }
    if (c.hc && typeof c.hc.hidePlacementPreview === 'function') c.hc.hidePlacementPreview();
    return { status: 'returned', handled: true, feedback: `已将「${b.label || b.mesh && b.mesh.name || '物品'}」放回容器` };
  }

  function returnHeldBodyToOrigin(active, ctx) {
    const c = ctx || {};
    const h = active || null;
    if (!h || !h.body) return { status: 'none', handled: false, feedback: '' };
    const orig = h.originSnapshot || null;
    if (orig && (h.kind === 'containerBody' || h.cSim)) return placeHeldContainerBody(h, { kind: 'shelfHome' }, c);
    if (h.tSim) {
      const b = h.body;
      const tSim = h.tSim;
      const snap = orig || {};
      _releaseHeldBinding(h, c);
      const parent = snap.pivotParent || tSim.itemsGroup || tSim.root;
      if (parent && typeof parent.add === 'function') parent.add(b.pivot);
      if (snap.pivotPos) b.pivot.position.copy(snap.pivotPos);
      if (snap.pivotQuat) b.pivot.quaternion.copy(snap.pivotQuat);
      if (snap.pos && b.pos) b.pos.copy(snap.pos);
      b.yaw = snap.yaw || 0;
      b.tilt = snap.tilt || 0;
      b.tiltVel = snap.tiltVel || 0;
      b.rollAng = snap.rollAng || 0;
      b.shelvedIn = snap.shelvedIn || null;
      b.inContainer = snap.inContainer || null;
      b.seatedOnBin = snap.seatedOnBin || null;
      b.wasThrown = false;
      b.onSurface = true;
      if (snap.wasInBodies !== false && Array.isArray(tSim.bodies) && !tSim.bodies.includes(b)) tSim.bodies.push(b);
      if (b.mesh && b.mesh.userData) {
        if (typeof b.mesh.userData.__syncUmbrellaState === 'function') b.mesh.userData.__syncUmbrellaState(b, false);
        if (typeof b.mesh.userData.__syncFoldingChairState === 'function') b.mesh.userData.__syncFoldingChairState(b, false);
      }
      _syncBodyTransform(tSim, b);
      if (c.state && c.state.heldItem === h) { c.state.heldItem = null; c.state.useAnim = null; }
      if (c.hc && typeof c.hc.hidePlacementPreview === 'function') c.hc.hidePlacementPreview();
      return { status: 'returned', handled: true, feedback: `已将「${b.label || '物品'}」归位放回` };
    }
    return { status: 'none', handled: false, feedback: '' };
  }

  // =========================================================================
  // 统一协议分发入口
  // =========================================================================
  function dispatchProtocol(action, root, ctx) {
    if (!root || !root.userData) return { handled: false, kind: null, feedback: '' };
    const ud = root.userData;
    const c = ctx || {};

    // 1. 通用绳系使用/归位
    if (ud.handsetTether) {
      const t = ud.handsetTether;
      if (action === 'USE_HELD' && typeof t.onUse === 'function') {
        const fb = t.onUse(c);
        return { handled: true, kind: 'handsetTether', feedback: typeof fb === 'string' ? fb : '' };
      }
      if (action === 'RETURN_OR_BINOCULAR' && typeof t.hangUp === 'function') {
        t.hangUp();
        return { handled: true, kind: 'handsetTether', feedback: `已放回${t.label || '手柄'}` };
      }
    }

    // 2. 容器协议（双宿主全量默认开启）
    if (ud.containerSpec || ud.__hkContainerCtx) {
      if (action === 'INTERACT') return containerInteract(root, c);
      if (action === 'GENTLE_PLACE_OR_TIP') return knockoverBin(root, c);
    }

    // 3. 可攀爬木梯协议
    if (ud.climbableLadder) {
      const lad = ud.climbableLadder;
      if (action === 'INTERACT') {
        const holder = c.fp || c.state || c.holder || null;
        if (holder && holder.onLadder) {
          exitLadder(c);
          return { handled: true, kind: 'climbableLadder', action: 'exit', feedback: '已离开木梯' };
        }
        if (enterLadder(root, lad, c)) {
          return { handled: true, kind: 'climbableLadder', action: 'enter', feedback: `已上梯：攀爬「${lad.label || '木梯'}」（按 W/S 上下 · Q 滑移）` };
        }
      }
    }

    // 4. 入座协议
    if (ud.seatSpec && action === 'INTERACT') {
      const arbiter = HKRuntime.inputArbiter;
      if (arbiter) {
        if (arbiter.hasMode('seated')) arbiter.popMode('seated');
        else arbiter.pushMode('seated', { allowRmbDrag: true, allowPointerLock: true, allowWasd: false });
      }
      return { handled: true, kind: 'seatSpec', feedback: `入座状态已切换：${ud.seatSpec.label || root.name || '座椅'}` };
    }

    // 5. 电子件规范化触发
    const elec = getCanonicalElectronic(ud);
    if (elec && action === 'INTERACT') {
      if (typeof elec.toggle === 'function') {
        const res = elec.toggle(c);
        return { handled: true, kind: 'electronic', feedback: typeof res === 'string' ? res : (elec.label || '') };
      }
      if (typeof elec.trigger === 'function') {
        const res = elec.trigger(c.hitTag ? { tag: c.hitTag } : undefined);
        return { handled: true, kind: 'electronic', feedback: typeof res === 'string' ? res : (elec.statusText || elec.label || '') };
      }
    }

    // 6. 载具物理协议（握把推拉 / 扶正 / 踢推）
    if (ud.__vehiclePhysics) {
      const vp = ud.__vehiclePhysics;
      if (action === 'INTERACT') {
        if (vp.tipped || Math.abs(vp.tilt || 0) > 0.45) {
          if (typeof vp.rightUp === 'function') vp.rightUp();
          return { handled: true, kind: '__vehiclePhysics', action: 'rightUp', feedback: `正在扶正「${vp.label || root.name || '载具'}」…` };
        }
        if (vp.canGrabHandle || vp.isHandheldCarrier || vp.grabbed || (c.state && c.state.grabbed && c.state.grabbed.vSim === vp)) {
          return toggleVehicleGrab(root, vp, c);
        }
        if (typeof vp.applyImpulse === 'function') {
          vp.applyImpulse(Number.isFinite(c.dirX) ? c.dirX : 0, Number.isFinite(c.dirZ) ? c.dirZ : -1, Number.isFinite(c.strength) ? c.strength : 1.45, c.hitPoint || null, false);
          return { handled: true, kind: '__vehiclePhysics', action: 'push', feedback: `推动「${vp.label || root.name || '载具'}」` };
        }
      }
      if (action === 'GENTLE_PLACE_OR_TIP') {
        if (c.action === 'rightUp' || vp.tipped || Math.abs(vp.tilt || 0) > 0.45) {
          if (typeof vp.rightUp === 'function') vp.rightUp();
          return { handled: true, kind: '__vehiclePhysics', action: 'rightUp', feedback: `已扶正「${vp.label || root.name || '载具'}」` };
        }
        if (typeof vp.applyImpulse === 'function') {
          vp.applyImpulse(
            Number.isFinite(c.dirX) ? c.dirX : 0,
            Number.isFinite(c.dirZ) ? c.dirZ : -1,
            Number.isFinite(c.strength) ? c.strength : 1.65,
            c.hitPoint || null,
            c.isKickQ !== false
          );
          return { handled: true, kind: '__vehiclePhysics', action: 'push', feedback: `推击了「${vp.label || root.name || '载具'}」` };
        }
      }
    }

    return { handled: false, kind: null, feedback: '' };
  }

  // =========================================================================
  // 统一座椅规划与平滑入座/起身动画内核（双宿主 100% 共享，零瞬移）
  // =========================================================================
  function shortestAngleDiff(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function computeSeatPlan(rawRoot, hitPoint, fp, opts) {
    const T = global.THREE || global.T;
    const root = (rawRoot && !rawRoot.isObject3D && (rawRoot.root || rawRoot.group)) || rawRoot;
    if (!T || !root || !fp) return null;
    const o = opts || {};
    const seatNode = (root.userData && root.userData.foldingChairBody && root.userData.foldingChairBody.pivot)
      || (root.userData && root.userData.__vehiclePhysics && root.userData.__vehiclePhysics.rollNode)
      || root;
    if (typeof seatNode.updateMatrixWorld === 'function') seatNode.updateMatrixWorld(true);
    const spec = root.userData && root.userData.seatSpec;
    const invRoot = new T.Matrix4().copy(seatNode.matrixWorld).invert();
    const hitLocal = hitPoint ? hitPoint.clone().applyMatrix4(invRoot) : new T.Vector3(0, 0.43, 0);
    const playerLocal = new T.Vector3(fp.x, fp.y, fp.z).applyMatrix4(invRoot);
    const backG = typeof root.getObjectByName === 'function' ? root.getObjectByName('bench_backSlats') : null;
    const hasBack = spec ? !spec.isBackless : !!(backG && backG.children && backG.children.length > 0 && backG.visible);
    const frontSign = (spec && spec.frontSign != null) ? spec.frontSign : (hasBack ? 1 : (playerLocal.z >= 0 ? 1 : -1));
    const maxX = (spec && spec.maxX != null) ? spec.maxX : 0.56;
    const seatX = Math.max(-maxX, Math.min(maxX, hitLocal.x));
    const seatZ = (spec && spec.seatZ != null) ? spec.seatZ : (hasBack ? 0.05 : (frontSign * 0.04));
    const standZ = (spec && spec.standZ != null) ? spec.standZ : (frontSign * 0.72);
    const preSitPos = new T.Vector3(fp.x, fp.y, fp.z);
    const seatPos = new T.Vector3(seatX, 0.0, seatZ).applyMatrix4(seatNode.matrixWorld);
    if (o.flatFloor) seatPos.y = 0;

    let standPos;
    if (typeof o.findSafeStandPos === 'function') {
      standPos = o.findSafeStandPos(seatNode, seatX, frontSign, seatPos, preSitPos, root);
    } else {
      standPos = new T.Vector3(seatX, 0.0, standZ).applyMatrix4(seatNode.matrixWorld);
      if (o.flatFloor) standPos.y = 0;
    }

    const fwdW = new T.Vector3(0, 0, frontSign).transformDirection(seatNode.matrixWorld).normalize();
    const baseYaw = Math.atan2(-fwdW.x, -fwdW.z);
    const seatName = (spec && spec.label ? spec.label.replace(/^坐上/, '') : (root.name || '长椅'));
    return {
      root,
      seatPos,
      standPos,
      baseYaw,
      seatName,
      seatEyeH: (spec && spec.seatEyeH) || 1.06,
      isBackless: !hasBack,
    };
  }

  function createSeatAnim(fp, seatedObj, opts) {
    const o = opts || {};
    const targetPitch = fp.pitch < -0.52 ? -0.24 : Math.max(-0.52, Math.min(0.45, fp.pitch));
    return {
      phase: 'sit',
      t: 0,
      dur: Number.isFinite(o.dur) ? o.dur : 0.45,
      fromX: fp.x, fromY: fp.y, fromZ: fp.z,
      fromEye: fp.eyeH, fromYaw: fp.yaw, fromPitch: fp.pitch,
      toX: seatedObj.seatPos.x, toY: seatedObj.seatPos.y, toZ: seatedObj.seatPos.z,
      toEye: seatedObj.seatEyeH,
      toYaw: fp.yaw + shortestAngleDiff(fp.yaw, seatedObj.baseYaw),
      toPitch: targetPitch,
      nextSeated: seatedObj,
    };
  }

  function createStandAnim(fp, seatedObj, opts) {
    const o = opts || {};
    const clamp = Number.isFinite(o.floorLimit) ? o.floorLimit : null;
    const tx = clamp != null ? Math.max(-clamp, Math.min(clamp, seatedObj.standPos.x)) : seatedObj.standPos.x;
    const tz = clamp != null ? Math.max(-clamp, Math.min(clamp, seatedObj.standPos.z)) : seatedObj.standPos.z;
    const ty = o.flatFloor ? 0 : seatedObj.standPos.y;
    const keepPitch = Math.max(-0.85, Math.min(0.65, fp.pitch));
    return {
      phase: 'stand',
      t: 0,
      dur: Number.isFinite(o.dur) ? o.dur : 0.40,
      fromX: fp.x, fromY: fp.y, fromZ: fp.z,
      fromEye: fp.eyeH, fromYaw: fp.yaw, fromPitch: fp.pitch,
      toX: tx, toY: ty, toZ: tz,
      toEye: Number.isFinite(o.standEyeH) ? o.standEyeH : 1.48,
      toYaw: fp.yaw,
      toPitch: keepPitch,
      nextSeated: null,
    };
  }

  function stepSeatAnim(sa, dt, fp, cam) {
    if (!sa || !fp) return { done: true, nextSeated: null };
    sa.t = Math.min(sa.dur, sa.t + dt);
    const u = sa.dur > 1e-4 ? Math.min(1, sa.t / sa.dur) : 1;
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
    fp.x = sa.fromX + (sa.toX - sa.fromX) * e;
    fp.y = sa.fromY + (sa.toY - sa.fromY) * e;
    fp.z = sa.fromZ + (sa.toZ - sa.fromZ) * e;
    fp.eyeH = sa.fromEye + (sa.toEye - sa.fromEye) * e;
    fp.yaw = sa.fromYaw + (sa.toYaw - sa.fromYaw) * e;
    fp.pitch = sa.fromPitch + (sa.toPitch - sa.fromPitch) * e;
    fp.vy = 0;
    fp.onGround = true;
    if (cam) {
      cam.position.set(fp.x, fp.y + fp.eyeH, fp.z);
      cam.rotation.set(fp.pitch, fp.yaw, 0, 'YXZ');
    }
    const done = u >= 1;
    if (done) {
      if (typeof fp.vx === 'number') fp.vx = 0;
      if (typeof fp.vz === 'number') fp.vz = 0;
    }
    return { done, nextSeated: done ? sa.nextSeated : null };
  }

  function stepSeatedHold(seated, dt, fp, cam, stiffness) {
    if (!seated || !fp) return;
    const k = Math.min(1, dt * (stiffness || 11.0));
    fp.x += (seated.seatPos.x - fp.x) * k;
    fp.y += (seated.seatPos.y - fp.y) * k;
    fp.z += (seated.seatPos.z - fp.z) * k;
    fp.eyeH += (seated.seatEyeH - fp.eyeH) * k;
    fp.vy = 0;
    fp.onGround = true;
    if (cam) {
      cam.position.set(fp.x, fp.y + fp.eyeH, fp.z);
      cam.rotation.set(fp.pitch, fp.yaw, 0, 'YXZ');
    }
  }

  HKRuntime.protocols = {
    CANONICAL_PROTOCOLS,
    getCanonicalElectronic,
    inspectAssetProtocols,
    dispatchProtocol,
    dispatchUseHeld,
    toggleFoldingChair,
    containerInteract,
    knockoverBin,
    toggleVehicleGrab,
    releaseVehicleGrab,
    stepVehicleGrab,
    pickupTabletopBody,
    pickupContainerBody,
    placeHeldTabletopBody,
    placeHeldContainerBody,
    returnHeldBodyToOrigin,
    enterLadder,
    stepLadder,
    exitLadder,
    slideLadder,
    shortestAngleDiff,
    computeSeatPlan,
    createSeatAnim,
    createStandAnim,
    stepSeatAnim,
    stepSeatedHold,
  };
})(typeof window !== 'undefined' ? window : globalThis);
