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

  let active = null; // { kind, root, mesh, label, origParent, origPos, origQuat, origScale, tether, onUse }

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

    setHeldFlag(root, true);
    if (mesh !== root) setHeldFlag(mesh, true);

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
      label: spec.label || (root.userData && root.userData.label) || root.name || '道具',
      origParent,
      origPos,
      origQuat,
      origScale,
      baseOffsetY: Number.isFinite(spec.baseOffsetY) ? spec.baseOffsetY : 0,
      subItem: spec.subItem || null,
      meta: spec.meta || null,
      tether: spec.tether || (root.userData && root.userData.handsetTether) || null,
      onUse: spec.onUse || (spec.tether && spec.tether.onUse) || (root.userData && root.userData.onUse) || null,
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
    setHeldFlag(cur.root, false);
    if (cur.mesh !== cur.root) setHeldFlag(cur.mesh, false);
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
    if (!active) return false;
    const o = opts || {};
    const speed = Math.min(Math.max(Number.isFinite(o.speed) ? o.speed : 5.5, 4.0), 8.0);
    const dir = o.direction || { x: 0, y: 0.25, z: -1 };
    const pos = o.origin || { x: 0, y: 1.2, z: 0 };
    const cur = detachToWorld(o.worldParent, pos);
    if (!cur) return false;
    if (global.Physics3D && typeof global.Physics3D.addBody === 'function' && !global.HIKARI_PROP_STUDIO_MODE) {
      try {
        global.Physics3D.addBody({
          obj: cur.mesh,
          mode: 'tumble',
          vel: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed },
        });
      } catch (_) {}
    }
    return true;
  }

  function returnToOrigin() {
    if (!active) return false;
    const cur = active;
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
    setHeldFlag(cur.root, false);
    if (cur.mesh !== cur.root) setHeldFlag(cur.mesh, false);
    return true;
  }

  function useHeld(ctx) {
    if (!active) return { used: false, feedback: '' };
    // 统一通用使用协议：优先调用 tether.onUse()，彻底消除主世界电话忙音硬编码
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
      obj: active.mesh,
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
    gentlePlace,
    throwHeld,
    returnToOrigin,
    useHeld,
    getState,
    getActiveRecord,
    solveWorldPlacement,
    updatePlacementPreview,
    hidePlacementPreview,
    getLastPlacementPlan,
  };
})(typeof window !== 'undefined' ? window : globalThis);
