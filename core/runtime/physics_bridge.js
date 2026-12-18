/**
 * core/runtime/physics_bridge.js — Pipeline 4: KCC 与刚体物理统一桥接内核
 * =============================================================================
 * 统一 Prop Studio（TabletopPhysics / container_physics / __vehiclePhysics）与
 * 主世界（Physics3D / moveAndSlideKCC）的表面高度/法线查询、碰撞体收集、
 * 圆/胶囊碰撞求解与动态刚体宿主注册/步进。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const hosts = {
    tabletop: new Set(),
    container: new Set(),
    vehicle: new Set(),
    swing: new Set(),
    foliage: new Set(),
    knockover: new Set(),
    world3d: null,
  };

  let _collisionSnapshotSource = null;

  const KCC_CONSTANTS = { walkSpeed: 3.3, runSpeed: 5.0, standEyeH: 1.48, stepHeight: 0.34 };
  const DEFAULT_WORLD_BOUNDS = { kind: 'world', minX: -20, maxX: 36, minZ: -35, maxZ: 28 };

  function getKccConstants() {
    return { walkSpeed: KCC_CONSTANTS.walkSpeed, runSpeed: KCC_CONSTANTS.runSpeed, standEyeH: KCC_CONSTANTS.standEyeH, stepHeight: KCC_CONSTANTS.stepHeight };
  }

  function getStageBounds() {
    const cfg = global.HIKARI_STAGE_CONFIG;
    if ((cfg && cfg.kind === 'studio') || global.HIKARI_PROP_STUDIO_MODE) {
      return { kind: 'studio', radius: 2.35, furnitureRadius: 2.8, floorY: 0 };
    }
    const split = global.__HIKARI_SPLIT_ACTIVE_BOUNDS;
    if (split && [split.x0, split.x1, split.z0, split.z1].every(Number.isFinite)) {
      return { kind: 'world', minX: split.x0, maxX: split.x1, minZ: split.z0, maxZ: split.z1 };
    }
    let minX = DEFAULT_WORLD_BOUNDS.minX, maxX = DEFAULT_WORLD_BOUNDS.maxX;
    let minZ = DEFAULT_WORLD_BOUNDS.minZ, maxZ = DEFAULT_WORLD_BOUNDS.maxZ;
    const api = global.HikarizakaZoneAPI;
    if (api && typeof api.getExtraWalkBounds === 'function') {
      try {
        const extras = api.getExtraWalkBounds();
        if (Array.isArray(extras)) {
          for (let i = 0; i < extras.length; i++) {
            const b = extras[i];
            if (!b) continue;
            if (Number.isFinite(b.x0)) minX = Math.min(minX, b.x0);
            if (Number.isFinite(b.x1)) maxX = Math.max(maxX, b.x1);
            if (Number.isFinite(b.z0)) minZ = Math.min(minZ, b.z0);
            if (Number.isFinite(b.z1)) maxZ = Math.max(maxZ, b.z1);
          }
        }
      } catch (_) {}
    }
    return { kind: 'world', minX, maxX, minZ, maxZ };
  }

  function registerHost(kind, hostObj) {
    if (!hostObj) return false;
    if (kind === 'world3d') {
      hosts.world3d = hostObj;
      return true;
    }
    if (hosts[kind] && typeof hosts[kind].add === 'function') {
      hosts[kind].add(hostObj);
      return true;
    }
    return false;
  }

  function unregisterHost(kind, hostObj) {
    if (kind === 'world3d') {
      if (hosts.world3d === hostObj) hosts.world3d = null;
      return;
    }
    if (hosts[kind] && typeof hosts[kind].delete === 'function') {
      hosts[kind].delete(hostObj);
    }
    if (hostObj && hostObj.__hkPropRoot) {
      const stillUsed = hosts.tabletop.has(hostObj) || hosts.container.has(hostObj) || hosts.vehicle.has(hostObj) ||
        hosts.swing.has(hostObj) || hosts.foliage.has(hostObj);
      if (!stillUsed) delete hostObj.__hkPropRoot;
    }
  }

  const HOST_KIND_BY_UD = [
    ['tabletop', '__tabletopPhysics'],
    ['container', '__containerPhysics'],
    ['vehicle', '__vehiclePhysics'],
    ['swing', '__swingPhysics'],
    ['foliage', '__foliagePhysics'],
  ];

  function registerDynamicProp(root, opts) {
    if (!root || !root.userData) return 0;
    const ud = root.userData;
    const managedFlag = opts && opts.managedBy ? opts.managedBy : null;
    let count = 0;
    for (let i = 0; i < HOST_KIND_BY_UD.length; i++) {
      const kind = HOST_KIND_BY_UD[i][0];
      const field = HOST_KIND_BY_UD[i][1];
      const host = ud[field];
      if (!host) continue;
      if (managedFlag) host.__hkManagedBy = managedFlag;
      host.__hkPropRoot = root;
      registerHost(kind, host);
      count++;
    }
    return count;
  }

  function _unregisterRootPhysics(root) {
    if (!root || !root.userData) return;
    const ud = root.userData;
    if (ud.__hkContainerCtx && ud.__hkContainerCtx.knockSim) {
      unregisterKnockoverSim(ud.__hkContainerCtx.knockSim);
    }
    unregisterDynamicProp(root);
    if (typeof root.traverse === 'function') {
      root.traverse((n) => {
        if (!n || n === root || !n.userData) return;
        const nud = n.userData;
        if (nud.__foliagePhysics || nud.__swingPhysics || nud.__tabletopPhysics || nud.__vehiclePhysics || nud.__containerPhysics) {
          unregisterDynamicProp(n);
        }
      });
    }
  }

  function unregisterDynamicProp(root) {
    if (!root || !root.userData) return;
    const ud = root.userData;
    for (let i = 0; i < HOST_KIND_BY_UD.length; i++) {
      const host = ud[HOST_KIND_BY_UD[i][1]];
      if (host) unregisterHost(HOST_KIND_BY_UD[i][0], host);
    }
  }

  function clearDynamicHosts() {
    hosts.tabletop.clear();
    hosts.container.clear();
    hosts.vehicle.clear();
    hosts.swing.clear();
    hosts.foliage.clear();
  }

  function registerKnockoverSim(sim) {
    if (!sim) return false;
    hosts.knockover.add(sim);
    return true;
  }

  function unregisterKnockoverSim(sim) {
    if (!sim) return false;
    return hosts.knockover.delete(sim);
  }

  function querySurfaceY(x, z, curY, forProp) {
    const refY = Number.isFinite(curY) ? curY : 0;
    const stage = getStageBounds();
    if (stage && stage.kind === 'studio') {
      return Number.isFinite(stage.floorY) ? stage.floorY : 0;
    }
    let bestY = -Infinity;
    const wr = global.__hkWorldRuntime;
    const p3d = hosts.world3d || (wr && wr.Physics3D) || global.Physics3D;
    if (p3d && typeof p3d.getFloorHeight === 'function') {
      const wy = p3d.getFloorHeight(x, z, refY + 0.35, !!forProp);
      if (Number.isFinite(wy) && wy > -9.0 && wy > bestY) bestY = wy;
    }
    if (global.HikarizakaZoneAPI && typeof global.HikarizakaZoneAPI.queryFloorHeight === 'function') {
      const zy = global.HikarizakaZoneAPI.queryFloorHeight(x, z, refY + 0.5);
      if (zy !== null && zy !== undefined && Number.isFinite(zy) && zy > bestY) bestY = zy;
    }
    if (x < -7.25 && refY >= -2.10 && typeof global.__westTerrainY === 'function') {
      const wy = global.__westTerrainY(x, z);
      if (Number.isFinite(wy) && wy > bestY) bestY = wy;
    }
    const hkp = global.HKProps;
    if (hkp && typeof hkp.queryClimbableTopY === 'function') {
      const tmp = collectWorldColliders([], { nearX: x, nearZ: z, maxDist: 4.5, excludeDynamic: true });
      if (tmp.length > 0) {
        const topY = hkp.queryClimbableTopY(x, z, refY + 0.45, 0.65, tmp);
        if (Number.isFinite(topY) && topY > bestY) bestY = topY;
      }
    }
    return bestY > -900 ? bestY : (Number.isFinite(curY) ? curY : 0);
  }

  function querySurfaceNormal(x, z, curY) {
    const wr = global.__hkWorldRuntime;
    const p3d = hosts.world3d || (wr && wr.Physics3D) || global.Physics3D;
    if (p3d && typeof p3d.getFloorNormal === 'function') {
      const n = p3d.getFloorNormal(x, z, Number.isFinite(curY) ? curY : 0);
      if (n) return n;
    }
    // 有限差分坡面法线兜底（无显式 getFloorNormal 时仍可给出真实地面斜率）
    const eps = 0.25;
    const yL = querySurfaceY(x - eps, z, curY, false);
    const yR = querySurfaceY(x + eps, z, curY, false);
    const yD = querySurfaceY(x, z - eps, curY, false);
    const yU = querySurfaceY(x, z + eps, curY, false);
    if (Number.isFinite(yL) && Number.isFinite(yR) && Number.isFinite(yD) && Number.isFinite(yU)) {
      const dx = (yR - yL) / (2 * eps);
      const dz = (yU - yD) / (2 * eps);
      if (Math.abs(dx) < 3.0 && Math.abs(dz) < 3.0) {
        const len = Math.hypot(-dx, 1, -dz) || 1;
        return { x: -dx / len, y: 1 / len, z: -dz / len };
      }
    }
    return { x: 0, y: 1, z: 0 };
  }

  function _rootNear2D(pr, x, z, maxDist) {
    if (!pr) return false;
    const ud = pr.userData;
    let sp = ud && ud.__hkWorldColSpan;
    // [Class 39/90] 懒计算真实世界碰撞包围盒，兼容原点挂载的复合资产（石阶/观景台/拜殿等 pr.position=(0,0,0)）
    if (!sp && ud && global.HKProps && typeof global.HKProps.getWorldColliders === 'function') {
      const tmp = [];
      global.HKProps.getWorldColliders(pr, tmp);
      if (tmp.length) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = 0; i < tmp.length; i++) {
          const tc = tmp[i];
          if (tc.x0 < x0) x0 = tc.x0;
          if (tc.x1 > x1) x1 = tc.x1;
          if (tc.z0 < z0) z0 = tc.z0;
          if (tc.z1 > z1) z1 = tc.z1;
        }
        if (Number.isFinite(x0)) {
          sp = ud.__hkWorldColSpan = { x0, x1, z0, z1 };
        }
      }
    }
    if (sp) {
      if (Number.isFinite(sp.x0) && Number.isFinite(sp.x1) && Number.isFinite(sp.z0) && Number.isFinite(sp.z1)) {
        return x >= sp.x0 - maxDist && x <= sp.x1 + maxDist && z >= sp.z0 - maxDist && z <= sp.z1 + maxDist;
      }
      if (Number.isFinite(sp.cx) && Number.isFinite(sp.cz)) {
        const dx = sp.cx - x;
        const dz = sp.cz - z;
        const lim = maxDist + (sp.r || 1.5);
        return (dx * dx + dz * dz) <= lim * lim;
      }
    }
    if (pr.position) {
      const dx = pr.position.x - x;
      const dz = pr.position.z - z;
      const lim = maxDist + 6.0;
      return (dx * dx + dz * dz) <= lim * lim;
    }
    return true;
  }

  function isDynamicPropRoot(pr) {
    const ud = pr && pr.userData;
    if (!ud) return false;
    return !!(
      ud.__hkDynamicBody ||
      ud.__vehiclePhysics ||
      ud.__containerPhysics ||
      ud.__tabletopPhysics ||
      ud.__swingPhysics ||
      ud.__hkPhysBody ||
      ud.spillableContainer ||
      ud.hkTippable
    );
  }

  function setCollisionSnapshotSource(src) {
    _collisionSnapshotSource = src || null;
    return _collisionSnapshotSource;
  }

  // 将单个碰撞盒归一为同时携带 minX..maxZ 与 x0..z1 的快照记录（保持对象引用与 _obb2d 等元数据）
  function _normalizeSnapshotBox(b) {
    if (!b) return null;
    const minX = b.minX != null ? b.minX : b.x0;
    const maxX = b.maxX != null ? b.maxX : b.x1;
    const minY = b.minY != null ? b.minY : b.y0;
    const maxY = b.maxY != null ? b.maxY : b.y1;
    const minZ = b.minZ != null ? b.minZ : b.z0;
    const maxZ = b.maxZ != null ? b.maxZ : b.z1;
    if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) return null;
    b.minX = minX; b.maxX = maxX;
    b.minY = minY; b.maxY = maxY;
    b.minZ = minZ; b.maxZ = maxZ;
    b.x0 = minX; b.x1 = maxX;
    b.y0 = minY; b.y1 = maxY;
    b.z0 = minZ; b.z1 = maxZ;
    return b;
  }

  function getCollisionSnapshot() {
    const staticBoxes = [];
    const dynamicBoxes = [];
    let version = 0;
    const seenStatic = new Set();
    const pushStatic = (raw) => {
      if (!raw || raw._suppressed || seenStatic.has(raw)) return;
      seenStatic.add(raw);
      const b = _normalizeSnapshotBox(raw);
      if (b) staticBoxes.push(b);
    };
    const src = _collisionSnapshotSource;
    if (src) {
      const sh = src.spatialHash;
      if (sh) {
        version = Number.isFinite(sh.version) ? sh.version : 0;
        if (sh.staticBuckets && typeof sh.staticBuckets.forEach === 'function') {
          sh.staticBuckets.forEach((arr) => {
            if (!Array.isArray(arr)) return;
            for (let i = 0; i < arr.length; i++) pushStatic(arr[i]);
          });
        }
        if (sh.dynamicEntries && typeof sh.dynamicEntries.forEach === 'function') {
          sh.dynamicEntries.forEach((ent) => {
            const raw = ent && ent.item;
            if (!raw || raw._suppressed) return;
            const b = _normalizeSnapshotBox(raw);
            if (b) dynamicBoxes.push(b);
          });
        }
      } else {
        const list = typeof src.getStaticBoxes === 'function' ? (src.getStaticBoxes() || []) : [];
        for (let i = 0; i < list.length; i++) pushStatic(list[i]);
      }
    } else {
      const p3d = hosts.world3d
        || (global.__hkWorldRuntime && global.__hkWorldRuntime.Physics3D)
        || global.Physics3D
        || (global.Hikarizaka && global.Hikarizaka.Physics3D)
        || null;
      const list = (p3d && Array.isArray(p3d.staticBoxes)) ? p3d.staticBoxes : [];
      for (let i = 0; i < list.length; i++) {
        const raw = list[i];
        if (!raw || raw._suppressed) continue;
        pushStatic(raw);
      }
      if (p3d && p3d.spatialHash && Number.isFinite(p3d.spatialHash.version)) version = p3d.spatialHash.version;
    }
    return { version, staticBoxes, dynamicBoxes };
  }

  function collectWorldColliders(out, opts) {
    const target = Array.isArray(out) ? out : [];
    const hkp = global.HKProps;
    const roots = (HKRuntime.lifecycle && HKRuntime.lifecycle.colliderRoots) || global.__HIKARI_PROP_COLLIDER_ROOTS;
    if (!hkp || typeof hkp.getWorldColliders !== 'function' || !Array.isArray(roots)) return target;
    const o = opts || {};
    const ignoreRoot = o.ignoreRoot || null;
    const includeHeld = !!o.includeHeld;
    const excludeDynamic = !!o.excludeDynamic;
    const hasNear = Number.isFinite(o.nearX) && Number.isFinite(o.nearZ) && Number.isFinite(o.maxDist);
    const triggersOut = Array.isArray(o.triggersOut) ? o.triggersOut : null;
    const hasTriggers = !!(triggersOut && typeof hkp.getWorldTriggers === 'function');

    for (let i = 0; i < roots.length; i++) {
      const pr = roots[i];
      if (!pr || !pr.parent || !pr.visible) continue;
      if (ignoreRoot && pr === ignoreRoot) continue;
      const ud = pr.userData;
      if (ud) {
        if (!includeHeld && ud.__hkHeld) continue;
      }
      if (excludeDynamic && isDynamicPropRoot(pr)) continue;
      if (hasNear && !_rootNear2D(pr, o.nearX, o.nearZ, o.maxDist)) continue;
      hkp.getWorldColliders(pr, target);
      if (hasTriggers) hkp.getWorldTriggers(pr, triggersOut);
    }
    return target;
  }

  function resolveCircleCollisions(probe, r, py0, py1, opts) {
    const hkp = global.HKProps;
    if (!probe || !hkp || typeof hkp.resolveCircleAgainstColliders !== 'function') {
      return { hit: false };
    }
    const cols = collectWorldColliders([], opts);
    if (!cols.length) return { hit: false };
    return hkp.resolveCircleAgainstColliders(probe, r, py0, py1, cols) || { hit: false };
  }

  function _hostRoot(host) {
    if (!host) return null;
    if (host.__hkPropRoot) return host.__hkPropRoot;
    if (host.root && (host.root.isObject3D || host.root.position || host.root.matrixWorld)) return host.root;
    return null;
  }

  function _rootWorldXZ(root, out) {
    if (!root) return false;
    const m = root.matrixWorld && root.matrixWorld.elements;
    if (m && Number.isFinite(m[12]) && Number.isFinite(m[14])) {
      out.x = m[12]; out.y = Number.isFinite(m[13]) ? m[13] : 0; out.z = m[14];
      return true;
    }
    const p = root.position;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
      out.x = p.x; out.y = Number.isFinite(p.y) ? p.y : 0; out.z = p.z;
      return true;
    }
    return false;
  }

  function stepPlayerContacts(playerState, rawDt) {
    const st = playerState;
    if (!st) return { moveMult: 1, moved: false, foliageHandled: false };
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001), 0.05);
    const radius = Number.isFinite(st.radius) ? st.radius : 0.30;
    const height = Number.isFinite(st.height) ? st.height : 1.48;
    const vx = Number.isFinite(st.vx) ? st.vx : 0;
    const vz = Number.isFinite(st.vz) ? st.vz : 0;
    const speed = Math.hypot(vx, vz);
    const dirX = speed > 1e-4 ? vx / speed : 0;
    const dirZ = speed > 1e-4 ? vz / speed : 0;
    const playerSpd = speed > 0.01 ? speed : (st.isSprinting ? KCC_CONSTANTS.runSpeed : KCC_CONSTANTS.walkSpeed);
    let moved = false;
    let floorY = -Infinity;
    let moveMult = 1.0;
    let foliageHandled = false;
    let softPassIds = null;
    const swingToasts = [];
    const tmp = { x: 0, y: 0, z: 0 };

    // 1) Swings (parkSwing flexible chains): bump player & receive soft-pass flags / nudge
    hosts.swing.forEach((host) => {
      if (!host || typeof host.bumpFromPlayer !== 'function') return;
      const root = _hostRoot(host);
      if (root && _rootWorldXZ(root, tmp)) {
        const dx = st.x - tmp.x, dz = st.z - tmp.z;
        if (dx * dx + dz * dz > 36.0) return;
      }
      const res = host.bumpFromPlayer(st.x, st.y, st.z, vx, vz, radius, height, dt);
      if (!res) return;
      if (res.softPassIds) {
        if (!softPassIds) softPassIds = {};
        for (const k of Object.keys(res.softPassIds)) softPassIds[k] = res.softPassIds[k];
      }
      if (Number.isFinite(res.nudgeX) && Math.abs(res.nudgeX) > 1e-6) { st.x += res.nudgeX; moved = true; }
      if (Number.isFinite(res.nudgeZ) && Math.abs(res.nudgeZ) > 1e-6) { st.z += res.nudgeZ; moved = true; }
      if (res.statusText) swingToasts.push(res.statusText);
    });

    // 2) TabletopPhysics props: push / collide player body against tabletop items
    hosts.tabletop.forEach((sim) => {
      if (!sim || typeof sim.collidePlayer !== 'function') return;
      const root = _hostRoot(sim);
      if (root && _rootWorldXZ(root, tmp)) {
        const dx = st.x - tmp.x, dz = st.z - tmp.z;
        if (dx * dx + dz * dz > 64.0) return;
      }
      const adj = sim.collidePlayer(st.x, st.y, st.z, radius, dt, playerSpd, dirX, dirZ);
      if (!adj) return;
      if (adj.moved !== false && Number.isFinite(adj.x) && Number.isFinite(adj.z)) {
        st.x = adj.x;
        st.z = adj.z;
        moved = true;
      }
      if (typeof adj.floorY === 'number' && Number.isFinite(adj.floorY) && adj.floorY > floorY) floorY = adj.floorY;
    });

    // 3) Foliage props (closest active roots within 2.6m): combined movement damping
    hosts.foliage.forEach((host) => {
      if (!host || typeof host.update !== 'function') return;
      const root = _hostRoot(host);
      if (root && root.visible === false) return;
      if (root && _rootWorldXZ(root, tmp)) {
        const dx = st.x - tmp.x, dz = st.z - tmp.z;
        if (dx * dx + dz * dz > 2.6 * 2.6) return;
      }
      const res = host.update(dt, st.x, st.y, st.z, vx, vz, radius);
      foliageHandled = true;
      if (res && typeof res.moveMult === 'number' && Number.isFinite(res.moveMult)) {
        moveMult = Math.min(moveMult, res.moveMult);
      }
    });

    st._foliageMoveMult = moveMult;
    return {
      moveMult,
      moved,
      x: st.x,
      z: st.z,
      floorY: floorY > -900 ? floorY : undefined,
      foliageHandled,
      softPassIds,
      swingToasts,
    };
  }

  function stepAll(rawDt, ctx) {
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001), 0.05);
    const stepSet = (set) => {
      set.forEach((h) => {
        if (!h || h.__hkManagedBy) return;
        if (typeof h.step === 'function') h.step(dt, ctx);
        else if (typeof h.update === 'function') h.update(dt, ctx);
      });
    };
    stepSet(hosts.tabletop);
    stepSet(hosts.container);
    stepSet(hosts.vehicle);
    hosts.knockover.forEach((sim) => {
      if (!sim) return;
      if (typeof sim.step === 'function') sim.step(dt, ctx);
      else if (typeof sim.update === 'function') sim.update(dt, ctx);
    });
  }

  function getStats() {
    return {
      tabletop: hosts.tabletop.size,
      container: hosts.container.size,
      vehicle: hosts.vehicle.size,
      swing: hosts.swing.size,
      foliage: hosts.foliage.size,
      knockover: hosts.knockover.size,
      hasWorld3D: !!(hosts.world3d || global.Physics3D),
    };
  }

  function _installLifecycleHooks() {
    const lc = HKRuntime.lifecycle;
    if (!lc || lc.__hkPhysicsBridgeHooked) return;
    lc.__hkPhysicsBridgeHooked = true;
    if (typeof lc.registerProp === 'function') {
      const origReg = lc.registerProp;
      lc.registerProp = function (root, opts) {
        const rec = origReg.call(this, root, opts);
        if (root && root.userData) {
          const managed = (opts && opts.managedBy) || null;
          registerDynamicProp(root, managed ? { managedBy: managed } : undefined);
          const cctx = root.userData.__hkContainerCtx;
          if (cctx && cctx.knockSim) registerKnockoverSim(cctx.knockSim);
        }
        return rec;
      };
    }
    if (typeof lc.unregisterProp === 'function') {
      const origUnreg = lc.unregisterProp;
      lc.unregisterProp = function (root) {
        _unregisterRootPhysics(root);
        return origUnreg.call(this, root);
      };
    }
    if (typeof lc.disposeProp === 'function') {
      const origDispose = lc.disposeProp;
      lc.disposeProp = function (root) {
        _unregisterRootPhysics(root);
        return origDispose.call(this, root);
      };
    }
  }

  _installLifecycleHooks();

  HKRuntime.physicsBridge = {
    registerHost,
    unregisterHost,
    registerDynamicProp,
    unregisterDynamicProp,
    clearDynamicHosts,
    registerKnockoverSim,
    unregisterKnockoverSim,
    isDynamicPropRoot,
    setCollisionSnapshotSource,
    getCollisionSnapshot,
    getStageBounds,
    getKccConstants,
    querySurfaceY,
    querySurfaceNormal,
    collectWorldColliders,
    resolveCircleCollisions,
    stepPlayerContacts,
    stepAll,
    getStats,
  };
})(typeof window !== 'undefined' ? window : globalThis);
