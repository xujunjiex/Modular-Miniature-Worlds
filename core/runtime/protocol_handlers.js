/**
 * core/runtime/protocol_handlers.js — Pipeline 5: 特殊资产协议唯一分发内核
 * =============================================================================
 * 统一全部 11 类核心资产协议字段（interactables / detachables / fpPickables /
 * electronic / handsetTether / seatSpec / containerSpec / __vehiclePhysics /
 * __tabletopPhysics / hkPortable / colliders），消除 electronicFX 漂移、补齐主世界
 * containerSpec 与通用 handsetTether.onUse()，并向双宿主差分测试暴露统一能力探测接口。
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

    // 2. 容器倾倒/交互（主世界与工坊全量默认开启）
    if (ud.containerSpec && action === 'GENTLE_PLACE_OR_TIP') {
      const cs = ud.containerSpec;
      if (typeof cs.onTip === 'function') {
        cs.onTip(c);
        return { handled: true, kind: 'containerSpec', feedback: `已倾倒${cs.label || root.name || '容器'}` };
      }
    }

    // 3. 入座协议
    if (ud.seatSpec && action === 'INTERACT') {
      const arbiter = HKRuntime.inputArbiter;
      if (arbiter) {
        if (arbiter.hasMode('seated')) arbiter.popMode('seated');
        else arbiter.pushMode('seated', { allowRmbDrag: true, allowPointerLock: true, allowWasd: false });
      }
      return { handled: true, kind: 'seatSpec', feedback: `入座状态已切换：${ud.seatSpec.label || root.name || '座椅'}` };
    }

    // 4. 电子件规范化触发
    const elec = getCanonicalElectronic(ud);
    if (elec && action === 'INTERACT') {
      if (typeof elec.toggle === 'function') {
        const res = elec.toggle(c);
        return { handled: true, kind: 'electronic', feedback: typeof res === 'string' ? res : (elec.label || '') };
      }
    }

    // 5. 载具推拉协议（主世界与工坊全量默认开启）
    if (ud.__vehiclePhysics && action === 'INTERACT') {
      const vp = ud.__vehiclePhysics;
      if (typeof vp.applyPush === 'function') {
        vp.applyPush(c.dir || { x: 0, z: -1 }, c.force || 1.0);
        return { handled: true, kind: '__vehiclePhysics', feedback: `推动${root.name || '载具'}` };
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
      toEye: Number.isFinite(o.standEyeH) ? o.standEyeH : 1.62,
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
    shortestAngleDiff,
    computeSeatPlan,
    createSeatAnim,
    createStandAnim,
    stepSeatAnim,
    stepSeatedHold,
  };
})(typeof window !== 'undefined' ? window : globalThis);
