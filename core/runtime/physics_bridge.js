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
    world3d: null,
  };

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
  }

  function registerDynamicProp(root, opts) {
    if (!root || !root.userData) return 0;
    const ud = root.userData;
    const managedFlag = opts && opts.managedBy ? opts.managedBy : null;
    let count = 0;
    if (ud.__tabletopPhysics) {
      if (managedFlag) ud.__tabletopPhysics.__hkManagedBy = managedFlag;
      registerHost('tabletop', ud.__tabletopPhysics);
      count++;
    }
    if (ud.__containerPhysics) {
      if (managedFlag) ud.__containerPhysics.__hkManagedBy = managedFlag;
      registerHost('container', ud.__containerPhysics);
      count++;
    }
    if (ud.__vehiclePhysics) {
      if (managedFlag) ud.__vehiclePhysics.__hkManagedBy = managedFlag;
      registerHost('vehicle', ud.__vehiclePhysics);
      count++;
    }
    return count;
  }

  function unregisterDynamicProp(root) {
    if (!root || !root.userData) return;
    const ud = root.userData;
    if (ud.__tabletopPhysics) unregisterHost('tabletop', ud.__tabletopPhysics);
    if (ud.__containerPhysics) unregisterHost('container', ud.__containerPhysics);
    if (ud.__vehiclePhysics) unregisterHost('vehicle', ud.__vehiclePhysics);
  }

  function clearDynamicHosts() {
    hosts.tabletop.clear();
    hosts.container.clear();
    hosts.vehicle.clear();
  }

  function querySurfaceY(x, z, curY, forProp) {
    const refY = Number.isFinite(curY) ? curY : 0;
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
        if (excludeDynamic && ud.__hkDynamicBody) continue;
      }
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
  }

  function getStats() {
    return {
      tabletop: hosts.tabletop.size,
      container: hosts.container.size,
      vehicle: hosts.vehicle.size,
      hasWorld3D: !!(hosts.world3d || global.Physics3D),
    };
  }

  HKRuntime.physicsBridge = {
    registerHost,
    unregisterHost,
    registerDynamicProp,
    unregisterDynamicProp,
    clearDynamicHosts,
    querySurfaceY,
    querySurfaceNormal,
    collectWorldColliders,
    resolveCircleCollisions,
    stepAll,
    getStats,
  };
})(typeof window !== 'undefined' ? window : globalThis);
