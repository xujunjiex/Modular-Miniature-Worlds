/**
 * core/runtime/held_controller.js — Pipeline 3: 统一手持 / 放置预览 / 轻放 / 抛掷 / 归位 / 使用内核
 * =============================================================================
 * 消除主世界 fpPickables 桩对象与工坊完整手持状态机的分歧，统一处理
 * detachables / fpPickables / hkPortable / handsetTether 的拾取、挂载、
 * 3D 实时放置位置预览（绿/红绑定碰撞体虚影）、轻放、抛掷、归位与使用。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const _thrownBodies = [];

  function _isSubBodyKind(k) {
    return k === 'tabletopBody' || k === 'containerBody';
  }

  function isAnyHeld(ctx) {
    if (active) return true;
    const c = ctx || {};
    if (c && c.fp && (c.fp.held || c.fp.tetheredHandset)) return true;
    if (c && c.state && (c.state.heldItem || c.state.heldTether || c.state.heldPickable)) return true;
    if (global.__pierHeldProp) return true;
    return false;
  }

  let active = null; // { kind, root, mesh, label, origParent, origPos, origQuat, origScale, tether, onUse, body, tSim, cSim, originSnapshot }

  function invalidateColliders(obj) {
    if (obj && global.HKProps && typeof global.HKProps.invalidateColliderCache === 'function') {
      global.HKProps.invalidateColliderCache(obj);
    }
  }

  function setHeldFlag(obj, val) {
    if (!obj) return;
    obj.userData = obj.userData || {};
    obj.userData.__hkHeld = !!val;
    invalidateColliders(obj);
  }

  function pickup(spec) {
    if (!spec || !spec.mesh) return false;
    if (active) return false;
    const mesh = spec.mesh;
    const root = spec.root || mesh;
    const origParent = mesh.parent || null;
    const origPos = mesh.position && mesh.position.clone ? mesh.position.clone() : { x: 0, y: 0, z: 0 };
    const origQuat = mesh.quaternion && mesh.quaternion.clone ? mesh.quaternion.clone() : null;
    const origScale = mesh.scale && mesh.scale.clone ? mesh.scale.clone() : null;

    const isSubBody = _isSubBodyKind(spec.kind);
    const holdRootFlag = !isSubBody && spec.rootHeldFlag !== false;
    if (holdRootFlag) setHeldFlag(root, true);
    if (mesh !== root || !holdRootFlag) setHeldFlag(mesh, true);
    if (spec.body && spec.body.mesh && spec.body.mesh !== mesh) setHeldFlag(spec.body.mesh, true);

    if (spec.heldSlot && typeof spec.heldSlot.add === 'function') {
      spec.heldSlot.add(mesh);
      if (mesh.position && typeof mesh.position.set === 'function') {
        const off = spec.holdOffset || { x: 0.24, y: -0.22, z: -0.45 };
        mesh.position.set(off.x, off.y, off.z);
      }
      if (spec.holdRotation && mesh.rotation && typeof mesh.rotation.set === 'function') {
        mesh.rotation.set(spec.holdRotation.x || 0, spec.holdRotation.y || 0, spec.holdRotation.z || 0);
      }
    }

    active = {
      kind: spec.kind || 'portable',
      root,
      mesh,
      obj: mesh,
      label: spec.label || (spec.body && spec.body.label) || (root.userData && root.userData.label) || root.name || '道具',
      origParent,
      origPos,
      origQuat,
      origScale,
      baseOffsetY: Number.isFinite(spec.baseOffsetY) ? spec.baseOffsetY : 0,
      subItem: spec.subItem || null,
      meta: spec.meta || null,
      tether: spec.tether || (root.userData && root.userData.handsetTether) || null,
      onUse: spec.onUse || (spec.tether && spec.tether.onUse) || (root.userData && root.userData.onUse) || null,
      body: spec.body || null,
      tSim: spec.tSim || null,
      cSim: spec.cSim || null,
      vSim: spec.vSim || null,
      originSnapshot: spec.originSnapshot || null,
      rootHeldFlag: holdRootFlag,
      item: spec.item || null,
    };
    global.__hkHeldState = getState();
    return true;
  }

  function detachToWorld(worldParent, pos) {
    if (!active) return null;
    const cur = active;
    active = null;
    global.__hkHeldState = null;

    const targetParent = worldParent || cur.origParent;
    if (targetParent && typeof targetParent.add === 'function' && cur.mesh.parent !== targetParent) {
      targetParent.add(cur.mesh);
    }
    if (pos && cur.mesh.position && typeof cur.mesh.position.set === 'function') {
      cur.mesh.position.set(pos.x, pos.y, pos.z);
    }
    if (cur.rootHeldFlag !== false && cur.root && cur.root !== cur.mesh) setHeldFlag(cur.root, false);
    if (cur.mesh !== cur.root) setHeldFlag(cur.mesh, false);
    if (cur.body && cur.body.mesh && cur.body.mesh !== cur.mesh) setHeldFlag(cur.body.mesh, false);
    return cur;
  }

  // 结算并消费当前激活手持记录（供 protocols 共享放置/归位执行器调用，清理 held 标记与缓存）
  function consumeActive() {
    if (!active) return null;
    const cur = active;
    active = null;
    global.__hkHeldState = null;
    const mesh = cur.mesh || cur.pivot || (cur.body && cur.body.pivot) || null;
    if (cur.rootHeldFlag !== false && cur.root) setHeldFlag(cur.root, false);
    if (mesh) {
      if (mesh !== cur.root || cur.rootHeldFlag === false) setHeldFlag(mesh, false);
      if (cur.rootHeldFlag === false && cur.root && cur.kind && _isSubBodyKind(cur.kind)) {
        // 子刚体拾取不得长期污染所属资产 root 的 held 标记
        if (cur.root.userData) cur.root.userData.__hkHeld = false;
      }
    }
    if (cur.body && cur.body.mesh && cur.body.mesh !== mesh) setHeldFlag(cur.body.mesh, false);
    return cur;
  }

  function gentlePlace(opts) {
    if (!active) return false;
    const o = opts || {};
    const p = o.position ? { x: o.position.x, y: o.position.y, z: o.position.z } : { x: 0, y: 0, z: 0 };
    if (HKRuntime.physicsBridge && typeof HKRuntime.physicsBridge.querySurfaceY === 'function') {
      const sy = HKRuntime.physicsBridge.querySurfaceY(p.x, p.z, p.y);
      if (Number.isFinite(sy) && sy > p.y) p.y = sy;
    }
    const cur = detachToWorld(o.worldParent, p);
    return !!cur;
  }

  function throwHeld(opts) {
    const o = opts || {};
    let cur = active;
    if (o.held && (!active || o.held !== active)) cur = o.held;
    if (!cur) return false;
    const speed = Math.min(Math.max(Number.isFinite(o.speed) ? o.speed : 5.5, 4.0), 8.0);
    const dir = o.direction || { x: 0, y: 0.25, z: -1 };
    const T = global.THREE || null;
    let startW = null;
    if (T) {
      if (o.originPos && o.originPos.x != null) startW = new T.Vector3(o.originPos.x, o.originPos.y, o.originPos.z);
      else if (o.origin && o.origin.x != null && o.origin.isVector3) startW = o.origin.clone();
      else if (o.heldSlot && typeof o.heldSlot.getWorldPosition === 'function') { startW = new T.Vector3(); o.heldSlot.getWorldPosition(startW); }
      else if (o.origin && o.origin.x != null) startW = new T.Vector3(o.origin.x, o.origin.y, o.origin.z);
      else startW = new T.Vector3(0, 1.2, 0);
    }
    const vel = T ? new T.Vector3(dir.x * speed, dir.y * speed + (Number.isFinite(o.lift) ? o.lift : 1.2), dir.z * speed) : null;
    const curIsControllerActive = cur === active;
    const mesh = cur.mesh || cur.pivot || (cur.body && cur.body.pivot) || null;
    if (curIsControllerActive) {
      active = null;
      global.__hkHeldState = null;
    }
    if (cur.rootHeldFlag !== false && cur.root && cur.root !== mesh && cur.root.userData) cur.root.userData.__hkHeld = false;
    if (mesh && mesh.parent) mesh.parent.remove(mesh);
    if (mesh && mesh.userData) mesh.userData.__hkHeld = false;
    if (cur.body && cur.body.mesh && cur.body.mesh !== mesh && cur.body.mesh.userData) cur.body.mesh.userData.__hkHeld = false;

    // 1) TabletopPhysics 子刚体（扫掠 CCD / TabletopPhysics.addThrownBody 双路径，含脆弱碎裂）
    if (cur.body && cur.tSim) {
      const body = cur.body;
      const tSim = cur.tSim;
      const useCCD = !!o.preferCCD || typeof tSim.addThrownBody !== 'function';
      if (useCCD && T && global.HKPhysicsKernel) {
        if (body.pivot && tSim.itemsGroup && body.pivot.parent !== tSim.itemsGroup) tSim.itemsGroup.add(body.pivot);
        const rad = (body.meta && (body.meta.radius || Math.max(body.meta.halfX || 0, body.meta.halfZ || 0))) || 0.05;
        const entry = {
          mode: 'tabletop',
          body,
          tSim,
          mesh: body.pivot,
          worldPos: startW.clone(),
          worldVel: vel.clone(),
          radius: Math.max(0.02, rad),
          life: 0,
          bounces: 0,
        };
        _thrownBodies.push(entry);
        if (tSim.root && tSim.root.updateMatrixWorld) tSim.root.updateMatrixWorld(true);
        if (typeof tSim._syncTransform === 'function') {
          const inv0 = new T.Matrix4().copy(tSim.root.matrixWorld).invert();
          body.pos.copy(startW.clone().applyMatrix4(inv0));
          body.vel.copy(vel.clone().applyMatrix4(new T.Matrix3().setFromMatrix4(inv0)));
          body.wasThrown = true;
          body.onSurface = false;
          tSim._syncTransform(body);
        }
        return true;
      }
      if (body.pivot && tSim.itemsGroup && body.pivot.parent !== tSim.itemsGroup) tSim.itemsGroup.add(body.pivot);
      if (typeof tSim.addThrownBody === 'function' && T) {
        tSim.addThrownBody(body, startW, vel);
        return true;
      }
    }
    // 2) ContainerPhysics 子刚体（扫掠 CCD 抛掷）
    if (cur.body && cur.cSim && T && global.HKPhysicsKernel) {
      const b = cur.body;
      if (b.pivot && cur.cSim.fillGroup && b.pivot.parent !== cur.cSim.fillGroup) cur.cSim.fillGroup.add(b.pivot);
      const rad = (b.meta && (b.meta.radius || Math.max(b.meta.halfX || 0, b.meta.halfZ || 0))) || 0.05;
      _thrownBodies.push({
        mode: 'container',
        body: b,
        cSim: cur.cSim,
        mesh: b.pivot,
        worldPos: startW.clone(),
        worldVel: vel.clone(),
        radius: Math.max(0.02, rad),
        life: 0,
        bounces: 0,
      });
      return true;
    }

    // 3) 便携/旧式非桌面刚体：优先扫掠 CCD，缺失物理内核时回退 Physics3D.addBody
    if (T && global.HKPhysicsKernel && typeof global.HKPhysicsKernel.sweepSphereAABB3D === 'function' && mesh) {
      let rad = 0.09;
      const sz = mesh.userData && mesh.userData.__hkOrigSize;
      if (sz) rad = Math.max(0.03, Math.min(0.26, Math.max(sz.x || 0.12, sz.z || 0.12) * 0.5));
      _thrownBodies.push({
        mode: 'legacy',
        obj: mesh,
        mesh,
        root: cur.root || null,
        worldPos: startW.clone(),
        worldVel: vel.clone(),
        radius: rad,
        life: 0,
        bounces: 0,
        label: cur.label || '道具',
      });
      if (mesh.position) mesh.position.copy(startW);
      return true;
    }
    if (global.Physics3D && typeof global.Physics3D.addBody === 'function' && mesh) {
      try {
        const added = global.Physics3D.addBody(mesh, {
          name: cur.label || '道具',
          hx: 0.08, hy: 0.07, hz: 0.08, cy: 0.05, r: 0.12, mass: 0.32,
          matType: 'metal', mode: 'tumble', restEuler: [Math.PI / 2, 0],
        });
        if (added && added.vel && vel) {
          added.vel.set(vel.x, vel.y, vel.z);
          if (added.angVel && added.angVel.set) added.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
          if (typeof global.Physics3D.wake === 'function') global.Physics3D.wake(added);
        }
      } catch (_) {}
    }
    return true;
  }

  // 共享扫掠 CCD 抛掷物步进（sweepSphereOBB3D / sweepSphereAABB3D + TabletopPhysics 碎裂）
  function stepThrownBodies(dt) {
    if (!_thrownBodies.length) return 0;
    const T = global.THREE || null;
    if (!T) return 0;
    const K = global.HKPhysicsKernel || null;
    const pb = HKRuntime.physicsBridge || null;
    const step = Math.min(0.04, Math.max(0.001, Number.isFinite(dt) ? dt : 1 / 60));
    let stepped = 0;
    const invM = new T.Matrix4();
    for (let i = _thrownBodies.length - 1; i >= 0; i--) {
      const it = _thrownBodies[i];
      if (!it) { _thrownBodies.splice(i, 1); continue; }
      it.life += step;
      stepped++;
      const rad = it.radius || 0.05;
      const p0 = it.worldPos.clone();
      it.worldVel.y -= 9.81 * step;
      const p1 = p0.clone().addScaledVector(it.worldVel, step);
      let hitT = Infinity;
      let hitN = null;
      let floorHitY = null;
      // 1) 世界静态碰撞体扫掠（OBB 精确 / AABB 保守）
      if (pb && typeof pb.collectWorldColliders === 'function') {
        const cols = [];
        try {
          pb.collectWorldColliders(cols, {
            nearX: p1.x, nearZ: p1.z,
            maxDist: rad + Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z) + 0.85,
            excludeDynamic: true,
          });
        } catch (_) {}
        for (let ci = 0; ci < cols.length; ci++) {
          const c = cols[ci];
          if (!c || c.kind === 'trigger') continue;
          let res = null;
          if (c.shape === 'obb' && K && typeof K.sweepSphereOBB3D === 'function') {
            const ctr = c.center || new T.Vector3((c.x0 + c.x1) * 0.5, (c.y0 + c.y1) * 0.5, (c.z0 + c.z1) * 0.5);
            const half = {
              x: c.hx != null ? c.hx : Math.max(0.008, (c.x1 - c.x0) * 0.5),
              y: c.hy != null ? c.hy : Math.max(0.008, (c.y1 - c.y0) * 0.5),
              z: c.hz != null ? c.hz : Math.max(0.008, (c.z1 - c.z0) * 0.5),
            };
            let yawC = 0;
            if (c.quat && T.Euler) {
              const eul = new T.Euler().setFromQuaternion(c.quat, 'YXZ');
              yawC = eul.y;
            }
            res = K.sweepSphereOBB3D(p0, p1, rad, ctr, half, yawC);
            if (res && res.t != null && res.t >= 0 && res.t <= 1 && res.t < hitT) {
              hitT = res.t;
              hitN = new T.Vector3(res.nx || 0, res.ny || 0, res.nz || 0);
            }
          } else if (K && typeof K.sweepSphereAABB3D === 'function' && Number.isFinite(c.x0)) {
            res = K.sweepSphereAABB3D(
              p0.x, p0.y, p0.z,
              p1.x - p0.x, p1.y - p0.y, p1.z - p0.z,
              rad,
              c.x0, c.x1, c.y0, c.y1, c.z0, c.z1
            );
            if (res && res.hit && res.t <= 1 && res.t < hitT) {
              hitT = res.t;
              hitN = new T.Vector3(res.nx || 0, res.ny || 0, res.nz || 0);
            }
          }
        }
      }
      // 2) 世界地面/地形扫地
      if (pb && typeof pb.querySurfaceY === 'function') {
        const sy = pb.querySurfaceY(p1.x, p1.z, p1.y, true);
        if (Number.isFinite(sy)) floorHitY = sy;
      }
      if (floorHitY != null && p1.y - rad <= floorHitY && hitT === Infinity) {
        const denom = p0.y - p1.y;
        const tFloor = denom > 1e-5 ? Math.max(0, Math.min(1, (p0.y - (floorHitY + rad)) / denom)) : 0;
        if (tFloor < hitT) {
          hitT = tFloor;
          hitN = new T.Vector3(0, 1, 0);
        }
      }
      if (hitT <= 1 && hitN) {
        const hitPos = p0.clone().lerp(p1, Math.max(0, Math.min(1, hitT)));
        const impactSpd = Math.abs(it.worldVel.y) + Math.hypot(it.worldVel.x, it.worldVel.z) * 0.25;
        // 脆弱 TabletopPhysics 刚体高速撞击碎裂（玻璃瓶 / 蛋糕盘 / 瓷器 / 果实 / 花盆）
        if (it.mode === 'tabletop' && it.body && it.tSim && it.body.fragileKind && it.body.fragileKind !== 'none'
            && impactSpd > 2.35 && typeof it.tSim.shatterBody === 'function') {
          it.tSim.root.updateMatrixWorld(true);
          invM.copy(it.tSim.root.matrixWorld).invert();
          const hitLocal = hitPos.clone().applyMatrix4(invM);
          it.body.pos.copy(hitLocal);
          const surfLocal = floorHitY != null ? floorHitY : hitLocal.y;
          try { it.tSim.shatterBody(it.body, surfLocal); } catch (_) {}
          if (it.body && it.body.shattered) {
            _thrownBodies.splice(i, 1);
            continue;
          }
          // 若该 fragileKind 不在可碎裂类别，退回落地放置避免丢失刚体
          if (it.body && typeof it.tSim.placeBodyAt === 'function') it.tSim.placeBodyAt(it.body, it.worldPos);
          _thrownBodies.splice(i, 1);
          continue;
        }
        const vn = it.worldVel.dot(hitN);
        if (vn < 0) {
          it.worldVel.addScaledVector(hitN, -(1 + 0.26) * vn);
          it.worldVel.x *= 0.72;
          it.worldVel.z *= 0.72;
        }
        it.worldPos.copy(hitPos).addScaledVector(hitN, 0.004);
        it.bounces = (it.bounces || 0) + 1;
        if (it.mode === 'tabletop' && it.body && it.tSim) {
          it.tSim.root.updateMatrixWorld(true);
          invM.copy(it.tSim.root.matrixWorld).invert();
          it.body.pos.copy(it.worldPos.clone().applyMatrix4(invM));
          if (typeof it.tSim._syncTransform === 'function') it.tSim._syncTransform(it.body);
        } else if (it.obj && it.obj.position) {
          it.obj.position.copy(it.worldPos);
        }
        if (it.bounces > 7 || it.worldVel.lengthSq() < 0.035) {
          if (it.mode === 'tabletop' && it.body && it.tSim) {
            if (typeof it.tSim.placeBodyAt === 'function') it.tSim.placeBodyAt(it.body, it.worldPos);
            else if (Array.isArray(it.tSim.bodies) && !it.tSim.bodies.includes(it.body)) it.tSim.bodies.push(it.body);
            it.body.wasThrown = false;
          } else if (it.mode === 'container' && it.body && it.cSim) {
            if (Array.isArray(it.cSim.bodies) && !it.cSim.bodies.includes(it.body)) it.cSim.bodies.push(it.body);
            if (typeof it.cSim.wake === 'function') it.cSim.wake();
          } else if (it.obj && it.obj.position) {
            it.obj.position.copy(it.worldPos);
          }
          _thrownBodies.splice(i, 1);
        }
        continue;
      }
      // 自由飞行
      it.worldPos.copy(p1);
      if (it.mode === 'tabletop' && it.body && it.tSim) {
        it.tSim.root.updateMatrixWorld(true);
        invM.copy(it.tSim.root.matrixWorld).invert();
        it.body.pos.copy(p1.clone().applyMatrix4(invM));
        if (typeof it.tSim._syncTransform === 'function') it.tSim._syncTransform(it.body);
      } else if (it.obj && it.obj.position) {
        it.obj.position.copy(p1);
      }
      if (it.life > 8.0) {
        if (it.mode === 'tabletop' && it.body && it.tSim && typeof it.tSim.placeBodyAt === 'function') {
          it.tSim.placeBodyAt(it.body, it.worldPos);
        }
        _thrownBodies.splice(i, 1);
      }
    }
    return stepped;
  }

  function _describePlanLabel(plan, label) {
    if (!plan) return `轻放「${label || '道具'}」`;
    const k = plan.kind;
    const raw = plan.rawPlan || plan;
    if (k === 'fixedSlot' && plan.slotInfo && plan.slotInfo.slot) {
      return plan.allowed ? `放入「${plan.slotInfo.slot.label}」` : `无法放入「${plan.slotInfo.slot.label}」`;
    }
    if (k === 'shelfHome') return `放回「${plan.label || '原位'}」`;
    if (k === 'vehicleMount') {
      const v = plan.vehicleMount && plan.vehicleMount.vSim;
      return plan.allowed ? `装上「${(v && v.label) || raw.label || '载具'}」` : `无法装上「${(v && v.label) || '载具'}」`;
    }
    if (k === 'surfacePlace') {
      return plan.allowed ? `放置在「${plan.label || '台面'}」` : `无法放置在「${plan.label || '此处'}」`;
    }
    return `轻放「${label || '道具'}」`;
  }

  function returnToOrigin() {
    if (!active) return false;
    const cur = active;
    const proto = HKRuntime.protocols;
    if (cur.kind === 'tabletopBody' || cur.kind === 'containerBody') {
      if (proto && typeof proto.returnHeldBodyToOrigin === 'function') {
        const res = proto.returnHeldBodyToOrigin(cur, { heldSlot: cur.mesh && cur.mesh.parent || global.__hkWorldRuntime && global.__hkWorldRuntime.heldSlot });
        if (res && res.handled) return true;
      }
    }
    if (cur.tether && typeof cur.tether.hangUp === 'function') {
      try {
        cur.tether.hangUp();
      } catch (_) {}
    }
    active = null;
    global.__hkHeldState = null;

    if (cur.origParent && typeof cur.origParent.add === 'function' && cur.mesh.parent !== cur.origParent) {
      cur.origParent.add(cur.mesh);
    }
    if (cur.origPos && cur.mesh.position && typeof cur.mesh.position.copy === 'function') {
      cur.mesh.position.copy(cur.origPos);
    }
    if (cur.origQuat && cur.mesh.quaternion && typeof cur.mesh.quaternion.copy === 'function') {
      cur.mesh.quaternion.copy(cur.origQuat);
    }
    if (cur.origScale && cur.mesh.scale && typeof cur.mesh.scale.copy === 'function') {
      cur.mesh.scale.copy(cur.origScale);
    }
    if (cur.rootHeldFlag !== false && cur.root) setHeldFlag(cur.root, false);
    if (cur.mesh !== cur.root) setHeldFlag(cur.mesh, false);
    if (cur.body && cur.body.mesh && cur.body.mesh !== cur.mesh) setHeldFlag(cur.body.mesh, false);
    if (cur.body && cur.tSim) {
      if (Array.isArray(cur.tSim.bodies) && !cur.tSim.bodies.includes(cur.body)) cur.tSim.bodies.push(cur.body);
      if (typeof cur.tSim.placeBodyAt === 'function' && cur.origParent && cur.origParent === cur.tSim.itemsGroup) {
        const wpos = new (global.THREE.Vector3)(cur.origPos.x, cur.origPos.y, cur.origPos.z).applyMatrix4(cur.tSim.root.matrixWorld);
        // origPos was local under itemsGroup, convert via parent matrix for placeBodyAt world input
        cur.tSim.placeBodyAt(cur.body, wpos);
      }
    }
    return true;
  }

  function useHeld(ctx) {
    if (!active) return { used: false, feedback: '' };
    const proto = HKRuntime.protocols;
    if (proto && typeof proto.dispatchUseHeld === 'function') {
      const res = proto.dispatchUseHeld(active, ctx) || {};
      if (res.used) {
        if (res.consumed && active && active.kind === 'tabletopBody') {
          // 已完全消耗的便携甜点：返还后清理手持记录
          const cur = active;
          active = null;
          global.__hkHeldState = null;
          if (cur.mesh && cur.mesh.parent) cur.mesh.parent.remove(cur.mesh);
        }
        return { used: true, feedback: res.feedback || '', kind: res.kind || null, handled: !!res.handled, becameEmpty: !!res.becameEmpty, consumed: !!res.consumed };
      }
    }
    // 兜底：兼容旧式手持记录
    if (active.tether && typeof active.tether.onUse === 'function') {
      const fb = active.tether.onUse(ctx);
      return { used: true, feedback: typeof fb === 'string' ? fb : '' };
    }
    if (typeof active.onUse === 'function') {
      const fb = active.onUse(ctx);
      return { used: true, feedback: typeof fb === 'string' ? fb : '' };
    }
    return { used: false, feedback: '' };
  }

  function getState() {
    if (!active) return null;
    return {
      active: true,
      kind: active.kind,
      label: active.label,
      root: active.root,
      mesh: active.mesh,
      obj: active.obj,
      body: active.body || null,
      tSim: active.tSim || null,
      cSim: active.cSim || null,
      useAction: active.body && active.body.useAction ? active.body.useAction : '',
    };
  }

  function getActiveRecord() {
    return active;
  }

  // =========================================================================
  // 统一 3D 实时放置位置预览内核（与 Prop Studio placementPreview 100% 同源）
  // =========================================================================
  const _previewState = {
    scene: null,
    grp: null,
    fillMat: null,
    edgeMat: null,
    cachedObj: null,
    shapeNode: null,
    localMinY: 0,
    lastPlan: null,
    ray: null,
    origin: null,
    dir: null,
    normalMat: null,
    worldNormal: null,
  };

  function _noRaycast() {}

  function _ensurePreviewRig(scene) {
    const T = global.THREE;
    if (!T || !scene) return null;
    if (_previewState.grp && _previewState.scene === scene) return _previewState;
    if (_previewState.grp && _previewState.grp.parent) {
      _previewState.grp.parent.remove(_previewState.grp);
    }
    const grp = new T.Group();
    grp.name = '__hk_placement_preview';
    grp.visible = false;
    grp.raycast = _noRaycast;
    const fillMat = new T.MeshBasicMaterial({
      color: 0x38f294,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const edgeMat = new T.LineBasicMaterial({
      color: 0x38f294,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    scene.add(grp);
    _previewState.scene = scene;
    _previewState.grp = grp;
    _previewState.fillMat = fillMat;
    _previewState.edgeMat = edgeMat;
    _previewState.cachedObj = null;
    _previewState.shapeNode = null;
    _previewState.ray = new T.Raycaster();
    _previewState.origin = new T.Vector3();
    _previewState.dir = new T.Vector3();
    _previewState.normalMat = new T.Matrix3();
    _previewState.worldNormal = new T.Vector3();
    global.__hkMainPlacementPreview = grp;
    return _previewState;
  }

  function _clearPreviewShape() {
    if (_previewState.shapeNode) {
      _previewState.shapeNode.traverse((o) => {
        if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
      });
      if (_previewState.grp) _previewState.grp.remove(_previewState.shapeNode);
      _previewState.shapeNode = null;
    }
    _previewState.cachedObj = null;
  }

  function _ensurePreviewShape(obj, physBody) {
    const T = global.THREE;
    if (!T || !obj || !_previewState.grp) return;
    if (_previewState.cachedObj === obj && _previewState.shapeNode) return;
    _clearPreviewShape();
    _previewState.cachedObj = obj;

    let shapeNode = null;
    let localMinY = 0;
    const ud = obj.userData || {};
    const hasAuthoredCols = Array.isArray(ud.colliders) && ud.colliders.length > 0;

    if (hasAuthoredCols && global.HKProps && typeof global.HKProps.buildBodyColliderPreviewGroup === 'function') {
      shapeNode = global.HKProps.buildBodyColliderPreviewGroup(
        { pivot: obj, mesh: obj, _colliderRefs: ud.colliders },
        _previewState.fillMat,
        _previewState.edgeMat
      );
      if (shapeNode && shapeNode.children && shapeNode.children.length > 0) {
        localMinY = (shapeNode.userData && Number.isFinite(shapeNode.userData.localMinY))
          ? shapeNode.userData.localMinY
          : 0;
      } else {
        shapeNode = null;
      }
    }

    if (!shapeNode && physBody && (physBody.pivot || physBody.mesh) && global.HKProps && typeof global.HKProps.buildBodyColliderPreviewGroup === 'function') {
      shapeNode = global.HKProps.buildBodyColliderPreviewGroup(physBody, _previewState.fillMat, _previewState.edgeMat);
      if (shapeNode && shapeNode.children && shapeNode.children.length > 0) {
        localMinY = (shapeNode.userData && Number.isFinite(shapeNode.userData.localMinY))
          ? shapeNode.userData.localMinY
          : 0;
      } else {
        shapeNode = null;
      }
    }

    if (!shapeNode) {
      // 回退：优先依据刚体尺寸或包围盒构建贴形圆柱/紧凑盒，绝不生成过大粗方块
      let sx = 0.14, sy = 0.16, sz = 0.14;
      let isCyl = false;
      if (physBody && Number.isFinite(physBody.hx) && Number.isFinite(physBody.hy) && Number.isFinite(physBody.hz)) {
        sx = Math.max(0.05, physBody.hx * 2);
        sy = Math.max(0.04, physBody.hy * 2);
        sz = Math.max(0.05, physBody.hz * 2);
        isCyl = (physBody.matType === 'can' || physBody.shape === 'cylinder') && Math.abs(sx - sz) < 0.03;
      } else if (ud.__hkOrigSize) {
        sx = Math.max(0.05, ud.__hkOrigSize.x || 0.14);
        sy = Math.max(0.04, ud.__hkOrigSize.y || 0.16);
        sz = Math.max(0.05, ud.__hkOrigSize.z || 0.14);
      } else {
        obj.updateMatrixWorld(true);
        const lb = new T.Box3().setFromObject(obj);
        if (!lb.isEmpty()) {
          const v = lb.getSize(new T.Vector3());
          sx = Math.max(0.05, Math.min(1.2, v.x));
          sy = Math.max(0.04, Math.min(1.2, v.y));
          sz = Math.max(0.05, Math.min(1.2, v.z));
        }
      }
      const geo = isCyl
        ? new T.CylinderGeometry(sx * 0.5, sx * 0.5, sy, 18)
        : new T.BoxGeometry(sx, sy, sz);
      const m = new T.Mesh(geo, _previewState.fillMat);
      m.position.y = sy * 0.5;
      m.renderOrder = 998;
      const e = new T.LineSegments(new T.EdgesGeometry(geo), _previewState.edgeMat);
      e.renderOrder = 999;
      m.add(e);
      shapeNode = new T.Group();
      shapeNode.add(m);
      localMinY = 0;
    }

    shapeNode.traverse((o) => {
      o.raycast = _noRaycast;
    });
    _previewState.shapeNode = shapeNode;
    _previewState.localMinY = Number.isFinite(localMinY) ? localMinY : 0;
    _previewState.grp.add(shapeNode);
  }

  function _queryFallbackGroundY(px, pz, refY) {
    if (HKRuntime.physicsBridge && typeof HKRuntime.physicsBridge.querySurfaceY === 'function') {
      const sy = HKRuntime.physicsBridge.querySurfaceY(px, pz, refY);
      if (Number.isFinite(sy)) return sy;
    }
    const wr = global.__hkWorldRuntime;
    if (wr && wr.Physics3D && typeof wr.Physics3D.getFloorHeight === 'function') {
      const gy = wr.Physics3D.getFloorHeight(px, pz, refY + 0.55, true);
      if (Number.isFinite(gy)) return gy;
    }
    if (global.HikarizakaZoneAPI && typeof global.HikarizakaZoneAPI.queryFloorHeight === 'function') {
      const gy = global.HikarizakaZoneAPI.queryFloorHeight(px, pz, refY + 0.55);
      if (Number.isFinite(gy)) return gy;
    }
    return refY;
  }

  function _findPlacementTargetRoot(hitObj) {
    if (!hitObj) return null;
    let cur = hitObj;
    let best = null;
    while (cur && cur.isObject3D) {
      const ud = cur.userData;
      if (ud && (
        (Array.isArray(ud.fixedSlots) && ud.fixedSlots.length > 0) ||
        (Array.isArray(ud.placementSlots) && ud.placementSlots.length > 0) ||
        (Array.isArray(ud.surfaceRegions) && ud.surfaceRegions.length > 0) ||
        ud.__tabletopPhysics || ud.__containerPhysics || ud.__vehiclePhysics
      )) {
        best = cur;
      }
      cur = cur.parent;
    }
    return best;
  }

  function _synthesizePlacementBody(heldObj, physBody, opts) {
    if (opts && opts.body && opts.body.meta) return opts.body;
    if (physBody && physBody.meta) return physBody;
    if (!heldObj) return null;
    const T = global.THREE || null;
    let sx = 0.14, sy = 0.16, sz = 0.14;
    if (physBody && Number.isFinite(physBody.hx) && Number.isFinite(physBody.hy) && Number.isFinite(physBody.hz)) {
      sx = Math.max(0.04, physBody.hx * 2);
      sy = Math.max(0.04, physBody.hy * 2);
      sz = Math.max(0.04, physBody.hz * 2);
    } else if (heldObj.userData && heldObj.userData.__hkOrigSize) {
      const os = heldObj.userData.__hkOrigSize;
      sx = Math.max(0.04, os.x || 0.14);
      sy = Math.max(0.03, os.y || 0.16);
      sz = Math.max(0.04, os.z || 0.14);
    } else if (T) {
      try {
        const bb = new T.Box3().setFromObject(heldObj);
        if (!bb.isEmpty()) {
          const v = bb.getSize(new T.Vector3());
          sx = Math.max(0.04, Math.min(0.8, v.x));
          sy = Math.max(0.03, Math.min(0.8, v.y));
          sz = Math.max(0.04, Math.min(0.8, v.z));
        }
      } catch (_) {}
    }
    const variant = (opts && opts.variant) || (heldObj.userData && (heldObj.userData.variant || heldObj.userData.propVariant)) || '';
    return {
      meta: {
        shape: (physBody && physBody.shape) || 'box',
        halfX: sx * 0.5,
        halfZ: sz * 0.5,
        halfH: sy * 0.5,
        halfY: sy * 0.5,
        radius: Math.max(sx, sz) * 0.5,
        centerOffset: { x: 0, y: 0, z: 0 },
      },
      variant,
      label: (opts && opts.label) || (heldObj.userData && heldObj.userData.label) || heldObj.name || '道具',
      pivot: heldObj,
      mesh: heldObj,
      yaw: (opts && opts.fp && opts.fp.yaw) || 0,
      pos: new (global.THREE.Vector3)(0, 0, 0),
      synthetic: true,
    };
  }

  function _defaultFindBestFixedSlot(root, heldBody, camera, fp, maxDist) {
    const slots = root && root.userData && root.userData.fixedSlots;
    if (!Array.isArray(slots) || slots.length === 0) return null;
    const T = global.THREE;
    if (!T) return null;
    const eyeW = new T.Vector3();
    const fwdW = new T.Vector3();
    if (camera && typeof camera.getWorldPosition === 'function' && typeof camera.getWorldDirection === 'function') {
      camera.getWorldPosition(eyeW);
      camera.getWorldDirection(fwdW);
    } else if (fp) {
      eyeW.set(fp.x || 0, (fp.y || 0) + (fp.eyeH || 1.48), fp.z || 0);
      const yw = fp.yaw || 0;
      fwdW.set(-Math.sin(yw), 0, -Math.cos(yw));
    } else {
      return null;
    }
    const wp = new T.Vector3();
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      if (!sl || sl.occupant || !sl.isPortableSlot) continue;
      if (typeof sl.requireOpenFn === 'function' && !sl.requireOpenFn()) continue;
      if (typeof sl.getWorldPos !== 'function') continue;
      sl.getWorldPos(wp);
      const toSlot = wp.clone().sub(eyeW);
      const dist = toSlot.length();
      if (dist > 2.15 || dist < 0.15) continue;
      const dot = toSlot.dot(fwdW) / dist;
      if (dot < 0.78) continue;
      const perp = Math.sqrt(Math.max(0, 1 - dot * dot)) * dist;
      if (perp > (sl.hitRadius || 0.26) + 0.14) continue;
      const score = perp * 2.2 + dist * 0.35;
      if (score < bestScore) { bestScore = score; best = sl; }
    }
    if (!best) return null;
    const isOwnHomeSlot = !!(
      (heldBody && heldBody.initShelvedIn && heldBody.initShelvedIn.slotId === best.id) ||
      (best.homeBody && best.homeBody === heldBody) ||
      (best.acceptBodyId && heldBody && best.acceptBodyId === heldBody.id) ||
      (best.isPortableSlot && heldBody && heldBody.initShelvedIn && heldBody.initShelvedIn.isPortableDocked)
    );
    let allowed = isOwnHomeSlot
      ? true
      : ((global.HKProps && typeof global.HKProps.canPlaceInSlot === 'function')
        ? global.HKProps.canPlaceInSlot(heldBody, best.category)
        : true);
    if (allowed && !isOwnHomeSlot && heldBody && heldBody.meta && best.halfX && best.halfZ) {
      const bw = (heldBody.meta.halfX || heldBody.meta.radius || 0.04) * 2;
      const bd = (heldBody.meta.halfZ || heldBody.meta.radius || 0.04) * 2;
      if (bw > best.halfX * 2 + 0.002 || bd > best.halfZ * 2 + 0.002) allowed = false;
    }
    return { slot: best, allowed, isOwnHomeSlot };
  }

  function _unifyPlacementPlan(rawPlan, targetRoot, chosenHit, yaw, vSim) {
    const T = global.THREE;
    const kind = rawPlan.kind || 'surfacePlace';
    const allowed = rawPlan.allowed !== false;
    let worldPos = rawPlan.solvedWorldPos || rawPlan.hitPoint || null;
    if (worldPos && worldPos.clone) worldPos = worldPos.clone();
    else if (worldPos && T) worldPos = new T.Vector3(worldPos.x || 0, worldPos.y || 0, worldPos.z || 0);
    if (!worldPos && chosenHit && chosenHit.point && T) worldPos = chosenHit.point.clone();
    let planYaw = yaw;
    if (rawPlan.solvedYaw != null && Number.isFinite(rawPlan.solvedYaw)) planYaw = rawPlan.solvedYaw;
    else if (rawPlan.slotInfo && rawPlan.slotInfo.slot && Number.isFinite(rawPlan.slotInfo.slot.localYaw)) planYaw = rawPlan.slotInfo.slot.localYaw;
    else if (rawPlan.slot && Number.isFinite(rawPlan.slot.localYaw)) planYaw = rawPlan.slot.localYaw;
    let normalY = 1.0;
    if (rawPlan.hitNormal && Number.isFinite(rawPlan.hitNormal.y)) normalY = rawPlan.hitNormal.y;
    else if (chosenHit && chosenHit.face && chosenHit.face.normal) normalY = chosenHit.face.normal.y;
    const reason = rawPlan.reason || rawPlan.rejectReason || (allowed ? '' : '此处无法平稳放置');
    const slot = (rawPlan.slotInfo && rawPlan.slotInfo.slot) || rawPlan.slot || null;
    const targetUd = (targetRoot && targetRoot.userData) || {};
    const containerTarget = (targetUd.containerSpec || targetUd.__hkContainerCtx || targetUd.__containerPhysics) ? targetRoot : null;
    const vehicleMount = (kind === 'vehicleMount' && vSim)
      ? { vSim, allowed, hitPoint: rawPlan.hitPoint || worldPos, label: vSim.label || '' }
      : null;
    return Object.assign({}, rawPlan, {
      kind,
      allowed,
      reason,
      worldPos,
      yaw: planYaw,
      normalY,
      distance: chosenHit ? chosenHit.distance : 0,
      hitObject: chosenHit ? chosenHit.object : null,
      targetRoot,
      slot,
      vehicleMount,
      containerTarget,
      rawPlan,
    });
  }

  function solveWorldPlacement(opts) {
    const T = global.THREE;
    if (!T || !opts || !opts.scene || !opts.camera || !opts.heldObj) return null;
    const rig = _ensurePreviewRig(opts.scene);
    if (!rig) return null;
    const cam = opts.camera;
    const heldObj = opts.heldObj;
    const heldSlot = opts.heldSlot || (global.__hkWorldRuntime && global.__hkWorldRuntime.heldSlot) || null;
    const fp = opts.fp || null;
    const maxDist = Number.isFinite(opts.maxDist) ? opts.maxDist : 2.75;

    cam.getWorldPosition(rig.origin);
    cam.getWorldDirection(rig.dir);
    rig.ray.camera = cam;
    rig.ray.set(rig.origin, rig.dir);
    rig.ray.far = maxDist + 0.15;

    const hits = rig.ray.intersectObjects(opts.scene.children, true);
    let chosenHit = null;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const o = h && h.object;
      if (!o || !o.visible || o.isSprite || o.isLine || o.isLineSegments || o.isPoints) continue;
      let skip = false;
      let cur = o;
      while (cur) {
        if (
          cur === heldObj ||
          cur === heldSlot ||
          cur === rig.grp ||
          cur.name === '__COLLIDER_VIS_ROOT__' ||
          cur.name === '__hk_placement_preview' ||
          (cur.userData && (cur.userData.__hkHeld || cur.userData.__hkSkipRaycast))
        ) {
          skip = true;
          break;
        }
        cur = cur.parent;
      }
      if (skip) continue;
      if (h.distance <= maxDist) {
        chosenHit = h;
        break;
      }
    }

    const yaw = (fp && Number.isFinite(fp.yaw)) ? fp.yaw : 0;
    if (chosenHit) {
      let ny = 1.0;
      if (chosenHit.face && chosenHit.face.normal && chosenHit.object) {
        rig.normalMat.getNormalMatrix(chosenHit.object.matrixWorld);
        rig.worldNormal.copy(chosenHit.face.normal).applyMatrix3(rig.normalMat).normalize();
        ny = rig.worldNormal.y;
      }
      // 命中归属资产根（含 fixedSlots/placementSlots/surfaceRegions/__tabletopPhysics/__containerPhysics/__vehiclePhysics）
      // 时，100% 委托 HKProps.resolveHeldPlacement 统一求解（SurfaceOccupancySolver / 槽位白名单 / 关门门禁 / 载具甲板装载）
      const targetRoot = _findPlacementTargetRoot(chosenHit.object);
      const HKP = global.HKProps;
      if (targetRoot && HKP && typeof HKP.resolveHeldPlacement === 'function') {
        const body = _synthesizePlacementBody(heldObj, opts.physBody || opts.body || (active && active.body) || null, {
          body: opts.body || null,
          fp, variant: opts.variant, label: opts.label,
        });
        const targetUd = targetRoot.userData || {};
        const vSim = opts.vSim || (active && active.vSim) || targetUd.__vehiclePhysics || null;
        const tSim = opts.tSim || targetUd.__tabletopPhysics || null;
        const cSim = opts.cSim || targetUd.__containerPhysics || null;
        const bestSlotFn = typeof opts.findBestFixedSlot === 'function'
          ? opts.findBestFixedSlot
          : function (r, hb) { return _defaultFindBestFixedSlot(r, hb, cam, fp, maxDist); };
        let rawPlan = null;
        try {
          rawPlan = HKP.resolveHeldPlacement({
            raycaster: rig.ray,
            playerPos: {
              x: fp && Number.isFinite(fp.x) ? fp.x : rig.origin.x,
              y: fp && Number.isFinite(fp.y) ? fp.y : (rig.origin.y - ((fp && fp.eyeH) || 1.48)),
              z: fp && Number.isFinite(fp.z) ? fp.z : rig.origin.z,
            },
            root: targetRoot,
            body,
            vSim,
            tSim,
            cSim,
            maxDist,
            preferYaw: opts.preferYaw != null ? opts.preferYaw : yaw,
            findBestFixedSlot: bestSlotFn,
          });
        } catch (_) { rawPlan = null; }
        if (rawPlan && rawPlan.kind && rawPlan.kind !== 'none') {
          return _unifyPlacementPlan(rawPlan, targetRoot, chosenHit, yaw, vSim);
        }
      }
      const allowed = chosenHit.distance >= 0.35 && ny >= 0.62;
      return {
        kind: 'surfacePlace',
        allowed,
        reason: allowed ? '' : (chosenHit.distance < 0.35 ? '距离过近' : '此处坡度过陡，无法平稳放置'),
        worldPos: chosenHit.point.clone(),
        yaw,
        normalY: ny,
        distance: chosenHit.distance,
        hitObject: chosenHit.object,
        targetRoot: null,
        slot: null,
        vehicleMount: null,
        containerTarget: null,
        rawPlan: null,
      };
    }

    // 视线指向远方或空中时，回退投影至角色正前方 1.05m 地面
    const fx = fp && Number.isFinite(fp.x) ? fp.x : rig.origin.x;
    const fy = fp && Number.isFinite(fp.y) ? fp.y : (rig.origin.y - 1.5);
    const fz = fp && Number.isFinite(fp.z) ? fp.z : rig.origin.z;
    const px = fx - Math.sin(yaw) * 1.05;
    const pz = fz - Math.cos(yaw) * 1.05;
    const py = _queryFallbackGroundY(px, pz, fy);
    return {
      kind: 'surfacePlace',
      allowed: true,
      reason: '',
      worldPos: new T.Vector3(px, py, pz),
      yaw,
      normalY: 1.0,
      distance: 1.05,
      hitObject: null,
      targetRoot: null,
      slot: null,
      vehicleMount: null,
      containerTarget: null,
      rawPlan: null,
      fallbackGround: true,
    };
  }

  function updatePlacementPreview(opts) {
    if (!opts || !opts.scene || !opts.camera || !opts.heldObj) {
      hidePlacementPreview();
      return null;
    }
    const rig = _ensurePreviewRig(opts.scene);
    if (!rig) return null;
    _ensurePreviewShape(opts.heldObj, opts.physBody || null);
    const plan = solveWorldPlacement(opts);
    _previewState.lastPlan = plan;
    if (!plan || !plan.worldPos) {
      rig.grp.visible = false;
      return null;
    }
    const ok = !!plan.allowed;
    const col = ok ? 0x38f294 : 0xff4757;
    rig.fillMat.color.setHex(col);
    rig.fillMat.opacity = ok ? 0.24 : 0.30;
    rig.edgeMat.color.setHex(col);
    rig.grp.scale.set(1, 1, 1);
    rig.grp.position.set(
      plan.worldPos.x,
      plan.worldPos.y - _previewState.localMinY + 0.003,
      plan.worldPos.z
    );
    rig.grp.rotation.set(0, plan.yaw || 0, 0);
    rig.grp.visible = true;
    plan.localMinY = _previewState.localMinY;
    return plan;
  }

  function hidePlacementPreview() {
    if (_previewState.grp) _previewState.grp.visible = false;
    _previewState.lastPlan = null;
  }

  function getLastPlacementPlan() {
    return _previewState.lastPlan;
  }

  HKRuntime.heldController = {
    pickup,
    detachToWorld,
    consumeActive,
    gentlePlace,
    throwHeld,
    stepThrownBodies,
    returnToOrigin,
    useHeld,
    isAnyHeld,
    getState,
    getActiveRecord,
    solveWorldPlacement,
    updatePlacementPreview,
    hidePlacementPreview,
    getLastPlacementPlan,
  };
})(typeof window !== 'undefined' ? window : globalThis);
