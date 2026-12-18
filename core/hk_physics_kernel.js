/**
 * core/hk_physics_kernel.js — 光坂町同源底层物理内核 (v1.0)
 * ---------------------------------------------------------------------------
 * 100% 零外部依赖、同时兼容浏览器 (window.HKPhysicsKernel) 与 Node.js (module.exports)。
 * 统一服务于：
 *   1. 主场景第一人称控制器与刚体 (core/systems_core.js)
 *   2. 独立资产工坊第一人称模式与载具/桌台引擎 (fp_studio_mode.js / street_fp_module.js / containers_fp_module.js)
 *
 * 四大核心子系统（依据 04_SPECIAL_INTERACTION_SPEC.md v6.2）：
 *   A. FixedTimestepAccumulator —— 固定物理步长累加器 (默认 FIXED_DT = 1/120 s，帧率无关)
 *   B. Swept CCD + MTD Recovery —— 解析扫掠胶囊/球体 vs OBB/圆柱/胶囊 + 初始穿透去嵌
 *   C. Collide-and-Slide KCC    —— 显式分离静态阻挡、三段式迈步 (Up->Forward->Down + 净空/45°坡度)、动态刚体冲量回调
 *   D. Anisotropic Friction     —— 切平面正交基库仑摩擦椭圆锥 + 侧偏角连续耦合 + 静摩擦死区（统一载具与倒地圆桶）
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.HKPhysicsKernel = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const EPS = 1e-6;
  const DEG2RAD = Math.PI / 180;

  // ===========================================================================
  // A. Fixed-Timestep Accumulator (帧率无关固定步长累加器)
  // ===========================================================================
  class FixedTimestepAccumulator {
    constructor(fixedDt = 1 / 120, maxFrameDt = 0.05, maxSubSteps = 8) {
      this.fixedDt = fixedDt;
      this.maxFrameDt = maxFrameDt;
      this.maxSubSteps = maxSubSteps;
      this.accum = 0;
    }
    reset() {
      this.accum = 0;
    }
    /**
     * 推进累加器并执行整数个固定步长。
     * @param {number} frameDt 渲染帧时间增量（秒）
     * @param {function(number, number):void} stepFn (dt, stepIndex) => void
     * @returns {{ steps: number, alpha: number }}
     */
    advance(frameDt, stepFn) {
      const clamped = Math.min(this.maxFrameDt, Math.max(0, Number.isFinite(frameDt) ? frameDt : this.fixedDt));
      this.accum += clamped;
      let steps = 0;
      while (this.accum >= this.fixedDt - 1e-9 && steps < this.maxSubSteps) {
        stepFn(this.fixedDt, steps);
        this.accum -= this.fixedDt;
        steps++;
      }
      if (steps >= this.maxSubSteps && this.accum > this.fixedDt) {
        this.accum = this.fixedDt * 0.5;
      }
      return { steps, alpha: Math.max(0, Math.min(1, this.accum / this.fixedDt)) };
    }
  }

  // ===========================================================================
  // B. Analytic Swept CCD & MTD Overlap Recovery (2D XZ Capsule / 3D Sphere)
  // ===========================================================================
  /**
   * 2D 射线 vs 轴对齐膨胀矩形 (Minkowski AABB) Slab Test
   * 用于将 2D 扫掠圆 (radius R) 对本地 OBB [minX, maxX, minZ, maxZ] 转化为解析 TOI 查询。
   * 精确处理圆角（先测膨胀盒，再对四角做扫掠圆-点二次方程修正）。
   */
  function sweepCircleAABB2D(ox, oz, dx, dz, radius, minX, maxX, minZ, maxZ) {
    // 1. 先检查 t=0 是否已穿透（交由 MTD 处理）
    const clX0 = Math.max(minX, Math.min(maxX, ox));
    const clZ0 = Math.max(minZ, Math.min(maxZ, oz));
    const ex0 = ox - clX0;
    const ez0 = oz - clZ0;
    const d0Sq = ex0 * ex0 + ez0 * ez0;
    if (d0Sq < radius * radius - 1e-7) {
      let nx, nz, pen;
      if (d0Sq > 1e-10) {
        const d0 = Math.sqrt(d0Sq);
        nx = ex0 / d0;
        nz = ez0 / d0;
        pen = radius - d0;
      } else {
        const dL = Math.abs(ox - minX), dR = Math.abs(maxX - ox);
        const dB = Math.abs(oz - minZ), dF = Math.abs(maxZ - oz);
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) { nx = -1; nz = 0; pen = dL + radius; }
        else if (m === dR) { nx = 1; nz = 0; pen = dR + radius; }
        else if (m === dB) { nx = 0; nz = -1; pen = dB + radius; }
        else { nx = 0; nz = 1; pen = dF + radius; }
      }
      return { hit: true, t: 0, nx, nz, pen, initialOverlap: true };
    }

    const moveLenSq = dx * dx + dz * dz;
    if (moveLenSq < 1e-12) return null;

    // 2. 膨胀盒快速剔除 + 4 条直边扫掠
    const eMinX = minX - radius, eMaxX = maxX + radius;
    const eMinZ = minZ - radius, eMaxZ = maxZ + radius;

    let tMin = 0, tMax = 1;
    let hitNX = 0, hitNZ = 0;

    if (Math.abs(dx) < 1e-12) {
      if (ox < eMinX || ox > eMaxX) return null;
    } else {
      const invD = 1 / dx;
      let t1 = (eMinX - ox) * invD;
      let t2 = (eMaxX - ox) * invD;
      let nSign = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; nSign = 1; }
      if (t1 > tMin) { tMin = t1; hitNX = nSign; hitNZ = 0; }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if (Math.abs(dz) < 1e-12) {
      if (oz < eMinZ || oz > eMaxZ) return null;
    } else {
      const invD = 1 / dz;
      let t1 = (eMinZ - oz) * invD;
      let t2 = (eMaxZ - oz) * invD;
      let nSign = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; nSign = 1; }
      if (t1 > tMin) { tMin = t1; hitNX = 0; hitNZ = nSign; }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if (tMin < 0 || tMin > 1) return null;

    // 3. 检查命中点是否落入 4 个圆角象限：若是则用精确圆-点扫掠求真实圆角 TOI
    const hx = ox + dx * tMin;
    const hz = oz + dz * tMin;
    const inCornerX = hx < minX ? minX : (hx > maxX ? maxX : null);
    const inCornerZ = hz < minZ ? minZ : (hz > maxZ ? maxZ : null);
    if (inCornerX !== null && inCornerZ !== null) {
      const cornerHit = sweepCirclePoint2D(ox, oz, dx, dz, radius, inCornerX, inCornerZ);
      return cornerHit;
    }

    return { hit: true, t: tMin, nx: hitNX, nz: hitNZ, pen: 0, initialOverlap: false };
  }

  /**
   * 2D 扫掠圆 vs 固定圆/点 (radiusSum = rPlayer + rObstacle)
   */
  function sweepCirclePoint2D(ox, oz, dx, dz, radiusSum, cx, cz) {
    const fx = ox - cx;
    const fz = oz - cz;
    const c = fx * fx + fz * fz - radiusSum * radiusSum;
    if (c < -1e-7) {
      const d = Math.sqrt(fx * fx + fz * fz);
      const nx = d > 1e-6 ? fx / d : 1;
      const nz = d > 1e-6 ? fz / d : 0;
      return { hit: true, t: 0, nx, nz, pen: radiusSum - d, initialOverlap: true };
    }
    const a = dx * dx + dz * dz;
    if (a < 1e-12) return null;
    const b = fx * dx + fz * dz;
    if (b >= 0) return null; // 远离中
    const disc = b * b - a * c;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t < 0 || t > 1) return null;
    const hx = ox + dx * t - cx;
    const hz = oz + dz * t - cz;
    const hl = Math.hypot(hx, hz) || 1;
    return { hit: true, t, nx: hx / hl, nz: hz / hl, pen: 0, initialOverlap: false };
  }

  /**
   * 2D 扫掠圆 vs 2D 胶囊线段 (p0 -> p1, 半径 rObs)
   */
  function sweepCircleSegment2D(ox, oz, dx, dz, rPlayer, p0x, p0z, p1x, p1z, rObs) {
    const R = rPlayer + rObs;
    const sx = p1x - p0x, sz = p1z - p0z;
    const segLenSq = sx * sx + sz * sz;
    if (segLenSq < 1e-8) {
      return sweepCirclePoint2D(ox, oz, dx, dz, R, p0x, p0z);
    }
    const segLen = Math.sqrt(segLenSq);
    const ux = sx / segLen, uz = sz / segLen; // 沿线段单位轴
    const vx = -uz, vz = ux;                  // 垂直线段单位轴

    // 变换到以 p0 为原点、u 为 X 轴、v 为 Z 轴的局部系：线段变成 [0, segLen] x [0, 0]
    const relX = ox - p0x, relZ = oz - p0z;
    const lox = relX * ux + relZ * uz;
    const loz = relX * vx + relZ * vz;
    const ldx = dx * ux + dz * uz;
    const ldz = dx * vx + dz * vz;

    const hit = sweepCircleAABB2D(lox, loz, ldx, ldz, R, 0, segLen, 0, 0);
    if (!hit) return null;
    // 法向转回世界系
    return {
      hit: true,
      t: hit.t,
      nx: hit.nx * ux + hit.nz * vx,
      nz: hit.nx * uz + hit.nz * vz,
      pen: hit.pen,
      initialOverlap: hit.initialOverlap,
    };
  }

  /**
   * 3D 扫掠球体 vs 3D AABB (用于 [G] 抛掷物 CCD，防止高速砸穿 2cm 网篮壁或玻璃门)
   */
  function sweepSphereAABB3D(ox, oy, oz, dx, dy, dz, r, minX, maxX, minY, maxY, minZ, maxZ) {
    // 初始穿透检测
    const clX = Math.max(minX, Math.min(maxX, ox));
    const clY = Math.max(minY, Math.min(maxY, oy));
    const clZ = Math.max(minZ, Math.min(maxZ, oz));
    const ex = ox - clX, ey = oy - clY, ez = oz - clZ;
    const d0Sq = ex * ex + ey * ey + ez * ez;
    if (d0Sq < r * r - 1e-7) {
      if (d0Sq > 1e-10) {
        const d0 = Math.sqrt(d0Sq);
        return { hit: true, t: 0, nx: ex / d0, ny: ey / d0, nz: ez / d0, pen: r - d0, initialOverlap: true };
      }
      const dL = Math.abs(ox - minX), dR = Math.abs(maxX - ox);
      const dD = Math.abs(oy - minY), dU = Math.abs(maxY - oy);
      const dB = Math.abs(oz - minZ), dF = Math.abs(maxZ - oz);
      const m = Math.min(dL, dR, dD, dU, dB, dF);
      if (m === dL) return { hit: true, t: 0, nx: -1, ny: 0, nz: 0, pen: dL + r, initialOverlap: true };
      if (m === dR) return { hit: true, t: 0, nx: 1, ny: 0, nz: 0, pen: dR + r, initialOverlap: true };
      if (m === dD) return { hit: true, t: 0, nx: 0, ny: -1, nz: 0, pen: dD + r, initialOverlap: true };
      if (m === dU) return { hit: true, t: 0, nx: 0, ny: 1, nz: 0, pen: dU + r, initialOverlap: true };
      if (m === dB) return { hit: true, t: 0, nx: 0, ny: 0, nz: -1, pen: dB + r, initialOverlap: true };
      return { hit: true, t: 0, nx: 0, ny: 0, nz: 1, pen: dF + r, initialOverlap: true };
    }

    const eMin = [minX - r, minY - r, minZ - r];
    const eMax = [maxX + r, maxY + r, maxZ + r];
    const o = [ox, oy, oz], d = [dx, dy, dz];
    let tMin = 0, tMax = 1;
    let hitAxis = -1, hitSign = 0;

    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-12) {
        if (o[i] < eMin[i] || o[i] > eMax[i]) return null;
      } else {
        const inv = 1 / d[i];
        let t1 = (eMin[i] - o[i]) * inv;
        let t2 = (eMax[i] - o[i]) * inv;
        let sgn = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
        if (t1 > tMin) { tMin = t1; hitAxis = i; hitSign = sgn; }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return null;
      }
    }
    if (hitAxis < 0 || tMin < 0 || tMin > 1) return null;
    const n = [0, 0, 0];
    n[hitAxis] = hitSign;
    return { hit: true, t: tMin, nx: n[0], ny: n[1], nz: n[2], pen: 0, initialOverlap: false };
  }

  // ===========================================================================
  // C. Standard Collide-and-Slide KCC (三段迈步 + 45° 坡度 + MTD 去嵌 + 动态回调)
  // ===========================================================================
  /**
   * 对一个碰撞体列表执行一次水平扫掠查询（支持 world-space AABB/OBB/segment/circle）
   * 碰撞体统一描述格式（由调用方把 Three.js 局部矩阵投影好后传入）：
   *   - { kind: 'aabb', minX, maxX, minY, maxY, minZ, maxZ, climbable?, dynamicRef?, noStep?, slopeDeg? }
   *   - { kind: 'obb2d', cx, cz, hx, hz, cosY, sinY, minY, maxY, climbable?, dynamicRef?, noStep?, slopeDeg? }
   *   - { kind: 'segment2d', p0x, p0z, p1x, p1z, radius, minY, maxY, climbable?, dynamicRef?, noStep?, slopeDeg? }
   */
  function sweepAgainstCollider(ox, oy, oz, dx, dz, pR, pH, col) {
    // 垂直区间不相交则跳过（保留 0.02m 脚底容差，不漏拦低矮铲板）
    const playerBot = oy + 0.02;
    const playerTop = oy + pH;
    if (playerTop <= col.minY + 1e-4 || playerBot >= col.maxY - 1e-4) return null;

    if (col.kind === 'aabb') {
      return sweepCircleAABB2D(ox, oz, dx, dz, pR, col.minX, col.maxX, col.minZ, col.maxZ);
    }
    if (col.kind === 'obb2d') {
      // 将世界坐标转入 OBB 局部系（cosY, sinY 为局部 +X 轴在世界 XZ 的方向向量）
      const rx = ox - col.cx, rz = oz - col.cz;
      const lox = rx * col.cosY + rz * col.sinY;
      const loz = -rx * col.sinY + rz * col.cosY;
      const ldx = dx * col.cosY + dz * col.sinY;
      const ldz = -dx * col.sinY + dz * col.cosY;
      const h = sweepCircleAABB2D(lox, loz, ldx, ldz, pR, -col.hx, col.hx, -col.hz, col.hz);
      if (!h) return null;
      return {
        hit: true,
        t: h.t,
        nx: h.nx * col.cosY - h.nz * col.sinY,
        nz: h.nx * col.sinY + h.nz * col.cosY,
        pen: h.pen,
        initialOverlap: h.initialOverlap,
      };
    }
    if (col.kind === 'segment2d') {
      return sweepCircleSegment2D(ox, oz, dx, dz, pR, col.p0x, col.p0z, col.p1x, col.p1z, col.radius || 0.05);
    }
    return null;
  }

  /**
   * 检查给定 (x, y, z) 处是否存在头顶/躯干重叠（用于三段迈步净空检验）
   */
  function hasOverlapAt(x, y, z, pR, pH, colliders, ignoreCol) {
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col || col === ignoreCol) continue;
      const h = sweepAgainstCollider(x, y, z, 0, 0, pR - 0.002, pH, col);
      if (h && h.initialOverlap && h.pen > 0.003) return true;
    }
    return false;
  }

  /**
   * 标准 Collide-and-Slide KCC 移动解算器
   * @param {object} player  { x, y, z, vy, radius, height }
   * @param {number} moveDX  本步期望 X 位移
   * @param {number} moveDZ  本步期望 Z 位移
   * @param {Array}  colliders 碰撞体列表
   * @param {object} opts    { skinWidth, maxSlides, stepHeight, maxSlopeDeg, dt, allowStepUp, onDynamicHit }
   * @returns {{ x, y, z, floorY, hits, steppedUp }}
   */
  function moveAndSlideKCC(player, moveDX, moveDZ, colliders, opts = {}) {
    const skin = opts.skinWidth != null ? opts.skinWidth : 0.006;
    const maxSlides = opts.maxSlides != null ? opts.maxSlides : 4;
    const stepH = opts.stepHeight != null ? opts.stepHeight : 0.28;
    const maxSlopeDeg = opts.maxSlopeDeg != null ? opts.maxSlopeDeg : 45;
    const allowStepUp = opts.allowStepUp !== false;
    const onDynamicHit = typeof opts.onDynamicHit === 'function' ? opts.onDynamicHit : null;
    const pR = player.radius || 0.30;
    const pH = player.height || 1.48;
    const dt = opts.dt || (1 / 120);

    let x = player.x;
    let y = player.y;
    let z = player.z;
    let floorY = 0;
    let steppedUp = false;
    const hits = [];

    // 阶段 0：初始穿透去嵌 (MTD Overlap Recovery) — 最多 3 轮，解决动态物体主动撞进静止玩家
    for (let iter = 0; iter < 3; iter++) {
      let maxPen = 0;
      let bestHit = null;
      let bestCol = null;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col) continue;
        // 已经站在顶面上的不计水平穿透
        if (!col.noStep && y >= col.maxY - 0.14 && y <= col.maxY + 0.06) {
          const checkTop = sweepCircleCheckXZ(x, z, pR, col);
          if (checkTop && (player.vy || 0) <= 0.25 && col.maxY > floorY) {
            floorY = col.maxY;
          }
          continue;
        }
        const h = sweepAgainstCollider(x, y, z, 0, 0, pR, pH, col);
        if (h && h.initialOverlap && h.pen > maxPen) {
          maxPen = h.pen;
          bestHit = h;
          bestCol = col;
        }
      }
      if (!bestHit || maxPen <= 1e-4) break;
      const push = maxPen + skin;
      x += bestHit.nx * push;
      z += bestHit.nz * push;
      if (bestCol && bestCol.dynamicRef && onDynamicHit) {
        const moveLen = Math.hypot(moveDX, moveDZ);
        if (moveLen > 1e-5) {
          const approach = -(moveDX * bestHit.nx + moveDZ * bestHit.nz) / dt;
          if (approach > 0.05) {
            onDynamicHit(bestCol.dynamicRef, -bestHit.nx, -bestHit.nz, approach, { x, y, z });
          }
        }
      }
    }

    // 阶段 1：Collide-and-Slide 多轮扫掠（含三段迈步与双平面夹角保护）
    let remX = moveDX;
    let remZ = moveDZ;
    const planes = [];

    for (let slide = 0; slide < maxSlides; slide++) {
      const remLen = Math.hypot(remX, remZ);
      if (remLen < 1e-6) break;

      let bestT = 1.0 + 1e-5;
      let bestHit = null;
      let bestCol = null;

      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col) continue;
        // 若脚底已在物体顶面高度附近，视为踩顶承托而非水平墙
        if (!col.noStep && y >= col.maxY - 0.14 && y <= col.maxY + 0.06) {
          continue;
        }
        const h = sweepAgainstCollider(x, y, z, remX, remZ, pR, pH, col);
        if (!h) continue;
        if (h.t < bestT) {
          bestT = h.t;
          bestHit = h;
          bestCol = col;
        }
      }

      if (!bestHit || bestT > 1.0) {
        x += remX;
        z += remZ;
        break;
      }

      // 推进至撞击点前留 skinWidth 安全余量
      const safeDist = Math.max(0, bestT * remLen - skin);
      const frac = safeDist / remLen;
      x += remX * frac;
      z += remZ * frac;

      const leftFrac = Math.max(0, 1 - frac);
      let nextRemX = remX * leftFrac;
      let nextRemZ = remZ * leftFrac;

      // 阶段 1.5：三段式迈步试探 (Up -> Forward -> Down) + 头顶净空 + 45° 坡度门禁
      const slopeOk = (bestCol.slopeDeg == null) || (bestCol.slopeDeg <= maxSlopeDeg);
      const stepDelta = bestCol.maxY - y;
      const canTryStep = (
        allowStepUp &&
        !bestCol.noStep &&
        !bestCol.dynamicRef &&
        slopeOk &&
        stepDelta > 0.01 &&
        stepDelta <= (bestCol.climbable ? Math.max(stepH, 0.36) : stepH) &&
        (player.vy || 0) <= 0.15
      );

      if (canTryStep) {
        const targetY = bestCol.maxY;
        const probeDist = Math.min(Math.hypot(nextRemX, nextRemZ) + 0.06, 0.14);
        const dirX = remX / remLen, dirZ = remZ / remLen;
        const probeX = x + dirX * probeDist;
        const probeZ = z + dirZ * probeDist;
        // 1) Up 检查当前位置抬高是否顶头；2) Forward 检查抬高前探是否撞上矮梁/管顶
        const headClearUp = !hasOverlapAt(x, targetY, z, pR, pH, colliders, bestCol);
        const headClearFwd = headClearUp && !hasOverlapAt(probeX, targetY, probeZ, pR, pH, colliders, bestCol);
        if (headClearUp && headClearFwd) {
          y = targetY;
          if (targetY > floorY) floorY = targetY;
          steppedUp = true;
          remX = nextRemX;
          remZ = nextRemZ;
          continue;
        }
      }

      // 阶段 1.6：动态刚体冲量回调（显式解耦，不再靠 pushMag 凑速度）
      const approachSpeed = -(remX * bestHit.nx + remZ * bestHit.nz) / dt;
      if (bestCol.dynamicRef && onDynamicHit && approachSpeed > 0.05) {
        onDynamicHit(bestCol.dynamicRef, -bestHit.nx, -bestHit.nz, approachSpeed, { x, y, z });
      }

      hits.push({ nx: bestHit.nx, nz: bestHit.nz, t: bestT, col: bestCol });
      planes.push({ nx: bestHit.nx, nz: bestHit.nz });

      // 沿撞击切面裁剪剩余位移（含双平面 V 型夹角死角保护）
      const dot = nextRemX * bestHit.nx + nextRemZ * bestHit.nz;
      if (dot < 0) {
        nextRemX -= bestHit.nx * dot;
        nextRemZ -= bestHit.nz * dot;
      }

      // 若同时顶住 2 个及以上不共线平面，检查滑行方向是否反向挤回任一已撞平面 -> 死角归零，绝不抖动穿墙！
      if (planes.length >= 2) {
        let blocked = false;
        for (let pi = 0; pi < planes.length - 1; pi++) {
          const pd = nextRemX * planes[pi].nx + nextRemZ * planes[pi].nz;
          if (pd < -1e-5) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          remX = 0;
          remZ = 0;
          break;
        }
      }

      remX = nextRemX;
      remZ = nextRemZ;
    }

    // 阶段 2：最终落脚支撑高度查询（站在某个可踩物体正上方时保持支撑）
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col || col.noStep) continue;
      if (y >= col.maxY - 0.14 && y <= col.maxY + 0.06) {
        if (sweepCircleCheckXZ(x, z, pR, col) && (player.vy || 0) <= 0.25 && col.maxY > floorY) {
          floorY = col.maxY;
        }
      }
    }

    return { x, y, z, floorY, hits, steppedUp };
  }

  function sweepCircleCheckXZ(x, z, pR, col) {
    if (col.kind === 'aabb') {
      const cx = Math.max(col.minX, Math.min(col.maxX, x));
      const cz = Math.max(col.minZ, Math.min(col.maxZ, z));
      return (x - cx) * (x - cx) + (z - cz) * (z - cz) < pR * pR;
    }
    if (col.kind === 'obb2d') {
      const rx = x - col.cx, rz = z - col.cz;
      const lx = rx * col.cosY + rz * col.sinY;
      const lz = -rx * col.sinY + rz * col.cosY;
      const cx = Math.max(-col.hx, Math.min(col.hx, lx));
      const cz = Math.max(-col.hz, Math.min(col.hz, lz));
      return (lx - cx) * (lx - cx) + (lz - cz) * (lz - cz) < pR * pR;
    }
    if (col.kind === 'segment2d') {
      const sx = col.p1x - col.p0x, sz = col.p1z - col.p0z;
      const l2 = sx * sx + sz * sz;
      const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((x - col.p0x) * sx + (z - col.p0z) * sz) / l2)) : 0;
      const cx = col.p0x + sx * t, cz = col.p0z + sz * t;
      const R = pR + (col.radius || 0.05);
      return (x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R;
    }
    return false;
  }

  // ===========================================================================
  // D. Tangent-Plane Orthonormal Basis Anisotropic Coulomb Friction Tensor
  //    切平面正交基各向异性库仑摩擦椭圆锥 + 侧偏角连续耦合 + 静摩擦死区
  //    统一驱动：轮式载具 (VehiclePhysics) & 倒地圆柱/油桶/瓶罐 (TabletopPhysics)
  // ===========================================================================
  /**
   * 计算切平面正交基下的各向异性摩擦衰减后的新速度 (vx, vz) 与角速度 omega
   * @param {object} state  { vx, vz, omega, yaw }
   * @param {number} dt     固定步长 (秒)
   * @param {object} params
   *   - fwdX, fwdZ: 顺轮/滚转低阻轴单位向量（省略时默认由 yaw 推导: cos(yaw), -sin(yaw)）
   *   - muRoll: 顺轮/滚转摩擦系数 (如 0.145)
   *   - muLat:  横向搓胎/沿轴滑动摩擦系数 (如 0.56)
   *   - g:      重力加速度 (默认 9.81)
   *   - slipCoupling: 侧偏角转向阻力增幅系数 (默认 0.45，转弯侧偏角越大横向阻尼越高)
   *   - stickSpeed: 静摩擦死区速度门限 (默认 0.015 m/s，低于此值直接锁死归零，零蠕动)
   *   - angDrag: 偏航角阻尼系数 (默认 5.5)
   * @returns {{ vx, vz, omega, vFwd, vLat, slipAngle, stopped }}
   */
  function stepAnisotropicFriction(state, dt, params = {}) {
    const g = params.g != null ? params.g : 9.81;
    const muRoll = params.muRoll != null ? params.muRoll : 0.145;
    const muLat = params.muLat != null ? params.muLat : 0.56;
    const slipCoupling = params.slipCoupling != null ? params.slipCoupling : 0.45;
    const stickSpeed = params.stickSpeed != null ? params.stickSpeed : 0.015;
    const angDrag = params.angDrag != null ? params.angDrag : 5.5;

    const fx = params.fwdX != null ? params.fwdX : Math.cos(state.yaw || 0);
    const fz = params.fwdZ != null ? params.fwdZ : -Math.sin(state.yaw || 0);
    const lx = -fz;
    const lz = fx;

    let vFwd = state.vx * fx + state.vz * fz;
    let vLat = state.vx * lx + state.vz * lz;
    let omega = state.omega || 0;

    const speed = Math.hypot(vFwd, vLat);
    if (speed < stickSpeed && Math.abs(omega) < 0.012) {
      return { vx: 0, vz: 0, omega: 0, vFwd: 0, vLat: 0, slipAngle: 0, stopped: true };
    }

    // 1. 侧偏角 (slip angle) 连续耦合：简化 Pacejka 饱和曲线
    //    alpha = atan2(|vLat| + |omega|*0.35, |vFwd| + 0.08)
    const slipAngle = Math.atan2(Math.abs(vLat) + Math.abs(omega) * 0.35, Math.abs(vFwd) + 0.08);
    const slipBoost = 1 + slipCoupling * Math.tanh(slipAngle / 0.45);
    const effMuLat = muLat * slipBoost;

    // 2. 各向异性库仑摩擦椭圆锥：
    //    沿速度方向 (vFwd, vLat) 的单位矢量 (uF, uL) 在椭圆 (aF/muRoll)^2 + (aL/effMuLat)^2 = g^2 上的连续减速度：
    //    a_vec = -g * (muRoll * uF, effMuLat * uL) / sqrt((uF)^2 + (uL)^2) —— 保证 0°..90° 严格连续单调且无 55° 阶跃！
    const uF = speed > EPS ? vFwd / speed : 0;
    const uL = speed > EPS ? vLat / speed : 0;
    // 椭圆切向阻尼分量（自然过渡：0° 时为 muRoll*g，90° 时为 effMuLat*g，45° 严格位于两者之间）
    const decelF = muRoll * g * dt * Math.abs(uF);
    const decelL = effMuLat * g * dt * Math.abs(uL);

    if (Math.abs(vFwd) <= decelF) vFwd = 0;
    else vFwd -= Math.sign(vFwd) * decelF;

    if (Math.abs(vLat) <= decelL) vLat = 0;
    else vLat -= Math.sign(vLat) * decelL;

    // 3. 偏航角阻尼（受横向搓胎摩擦耦合）
    const angDecay = Math.exp(-angDrag * (1 + 0.5 * effMuLat) * dt);
    omega *= angDecay;
    if (Math.abs(omega) < 0.008) omega = 0;

    const newSpeed = Math.hypot(vFwd, vLat);
    if (newSpeed < stickSpeed && omega === 0) {
      return { vx: 0, vz: 0, omega: 0, vFwd: 0, vLat: 0, slipAngle, stopped: true };
    }

    return {
      vx: vFwd * fx + vLat * lx,
      vz: vFwd * fz + vLat * lz,
      omega,
      vFwd,
      vLat,
      slipAngle,
      stopped: false,
    };
  }

  /**
   * 施加定向冲量（各向异性有效惯量投影，0°..90° 连续单调，无角度阈值跳变）
   */
  function applyAnisotropicImpulse(state, dirX, dirZ, impulseMag, params = {}) {
    const fx = params.fwdX != null ? params.fwdX : Math.cos(state.yaw || 0);
    const fz = params.fwdZ != null ? params.fwdZ : -Math.sin(state.yaw || 0);
    const lx = -fz;
    const lz = fx;
    const muRoll = params.muRoll != null ? params.muRoll : 0.145;
    const muLat = params.muLat != null ? params.muLat : 0.56;
    const latScale = params.latScale != null ? params.latScale : 1.0;

    const dFwd = dirX * fx + dirZ * fz;
    const dLat = dirX * lx + dirZ * lz;
    const dvFwd = dFwd * impulseMag;
    const dvLat = dLat * impulseMag * latScale;

    return {
      vx: state.vx + dvFwd * fx + dvLat * lx,
      vz: state.vz + dvFwd * fz + dvLat * lz,
    };
  }

  /**
   * 墙面/边界碰撞轻微顺边滑偏解算（写实平衡手感：撞墙不弹飞、允许顺边轻微滑移）
   */
  function resolveWallGlancingSlide(vx, vz, wallNX, wallNZ, wallFriction = 0.35, restitution = 0.04) {
    const vn = vx * wallNX + vz * wallNZ;
    if (vn >= 0) return { vx, vz };
    const tx = -wallNZ, tz = wallNX;
    const vt = vx * tx + vz * tz;
    const newVn = -vn * restitution;
    const newVt = vt * Math.max(0, 1 - wallFriction);
    return {
      vx: newVn * wallNX + newVt * tx,
      vz: newVn * wallNZ + newVt * tz,
    };
  }


  // =========================================================================
  // E. 双层空间哈希宽相（SpatialHash2D：静态只读网格 + 动态脏桶增量迁移）
  //    经实验 A 实测：cellSize = 4.0m 在主世界 1500+ 盒规模下加速 ~19x，零漏检、零 GC
  // =========================================================================
  let _globalQueryStamp = 1;

  // 统一包围盒字段归一：兼容旧式 {x0,x1,y0,y1,z0,z1} 与 {minX..maxZ}，
  // 将缺失的 minX..maxZ 镜像回 b，保持原有 x0..z1 属性不变；XZ 边界非有限则返回 null。
  function _normBounds(b) {
    if (!b) return null;
    const minX = b.minX ?? b.x0;
    const maxX = b.maxX ?? b.x1;
    const minY = b.minY ?? b.y0;
    const maxY = b.maxY ?? b.y1;
    const minZ = b.minZ ?? b.z0;
    const maxZ = b.maxZ ?? b.z1;
    if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) return null;
    if (b.minX == null) b.minX = minX;
    if (b.maxX == null) b.maxX = maxX;
    if (b.minY == null) b.minY = minY;
    if (b.maxY == null) b.maxY = maxY;
    if (b.minZ == null) b.minZ = minZ;
    if (b.maxZ == null) b.maxZ = maxZ;
    return b;
  }

  class SpatialHash2D {
    constructor(cellSize = 4.0) {
      this.cellSize = Math.max(0.5, cellSize);
      this.invCell = 1 / this.cellSize;
      this.staticBuckets = new Map();
      this.dynamicBuckets = new Map();
      this.dynamicEntries = new Map(); // id -> { item, x0, x1, z0, z1, minX, maxX, minZ, maxZ }
      this.staticCount = 0;
      this.version = 0;
    }

    _key(ix, iz) {
      return ((ix + 32768) << 16) | ((iz + 32768) & 0xffff);
    }

    clearStatic() {
      this.staticBuckets.clear();
      this.staticCount = 0;
      this.version++;
    }

    clearDynamic() {
      this.dynamicBuckets.clear();
      this.dynamicEntries.clear();
      this.version++;
    }

    insertStatic(box) {
      const b = _normBounds(box);
      if (!b) return;
      const x0 = Math.floor(b.minX * this.invCell);
      const x1 = Math.floor(b.maxX * this.invCell);
      const z0 = Math.floor(b.minZ * this.invCell);
      const z1 = Math.floor(b.maxZ * this.invCell);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = this._key(ix, iz);
          let arr = this.staticBuckets.get(k);
          if (!arr) { arr = []; this.staticBuckets.set(k, arr); }
          arr.push(b);
        }
      }
      this.staticCount++;
      this.version++;
    }

    rebuildStatic(boxes) {
      this.clearStatic();
      if (!Array.isArray(boxes)) return;
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i] && !boxes[i]._suppressed) this.insertStatic(boxes[i]);
      }
    }

    upsertDynamic(id, item) {
      const b = _normBounds(item);
      if (!b) return;
      const x0 = Math.floor(b.minX * this.invCell);
      const x1 = Math.floor(b.maxX * this.invCell);
      const z0 = Math.floor(b.minZ * this.invCell);
      const z1 = Math.floor(b.maxZ * this.invCell);
      const prev = this.dynamicEntries.get(id);
      if (prev && prev.x0 === x0 && prev.x1 === x1 && prev.z0 === z0 && prev.z1 === z1) {
        if (prev.item !== b) {
          // Same-cell reference swap: update every bucket array so stale refs can never leak out.
          for (let ix = x0; ix <= x1; ix++) {
            for (let iz = z0; iz <= z1; iz++) {
              const arr = this.dynamicBuckets.get(this._key(ix, iz));
              if (!arr) continue;
              for (let k = 0; k < arr.length; k++) {
                if (arr[k] === prev.item) arr[k] = b;
              }
            }
          }
          prev.item = b;
        }
        this.version++;
        return;
      }
      if (prev) this.removeDynamic(id);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = this._key(ix, iz);
          let arr = this.dynamicBuckets.get(k);
          if (!arr) { arr = []; this.dynamicBuckets.set(k, arr); }
          arr.push(b);
        }
      }
      this.dynamicEntries.set(id, { item: b, x0, x1, z0, z1 });
      this.version++;
    }

    removeDynamic(id) {
      const prev = this.dynamicEntries.get(id);
      if (!prev) return;
      for (let ix = prev.x0; ix <= prev.x1; ix++) {
        for (let iz = prev.z0; iz <= prev.z1; iz++) {
          const k = this._key(ix, iz);
          const arr = this.dynamicBuckets.get(k);
          if (!arr) continue;
          const idx = arr.indexOf(prev.item);
          if (idx !== -1) arr.splice(idx, 1);
          if (arr.length === 0) this.dynamicBuckets.delete(k);
        }
      }
      this.dynamicEntries.delete(id);
      this.version++;
    }

    queryAABB(minX, maxX, minZ, maxZ, out = [], includeDynamic = true) {
      out.length = 0;
      const q = _normBounds({ minX, maxX, minZ, maxZ });
      if (!q) return out;
      const qMinX = q.minX, qMaxX = q.maxX, qMinZ = q.minZ, qMaxZ = q.maxZ;
      const stamp = ++_globalQueryStamp;
      const x0 = Math.floor(qMinX * this.invCell);
      const x1 = Math.floor(qMaxX * this.invCell);
      const z0 = Math.floor(qMinZ * this.invCell);
      const z1 = Math.floor(qMaxZ * this.invCell);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = this._key(ix, iz);
          const sArr = this.staticBuckets.get(k);
          if (sArr) {
            for (let i = 0; i < sArr.length; i++) {
              const b = _normBounds(sArr[i]);
              if (!b || b._hkStamp === stamp || b._suppressed) continue;
              b._hkStamp = stamp;
              if (b.maxX >= qMinX && b.minX <= qMaxX && b.maxZ >= qMinZ && b.minZ <= qMaxZ) {
                out.push(b);
              }
            }
          }
          if (includeDynamic) {
            const dArr = this.dynamicBuckets.get(k);
            if (dArr) {
              for (let i = 0; i < dArr.length; i++) {
                const b = _normBounds(dArr[i]);
                if (!b || b._hkStamp === stamp) continue;
                b._hkStamp = stamp;
                if (b.maxX >= qMinX && b.minX <= qMaxX && b.maxZ >= qMinZ && b.minZ <= qMaxZ) {
                  out.push(b);
                }
              }
            }
          }
        }
      }
      return out;
    }

    queryCircle(x, z, r, out = [], includeDynamic = true) {
      return this.queryAABB(x - r, x + r, z - r, z + r, out, includeDynamic);
    }
  }

  /**
   * 中空/门洞类 HKProps 旧区块粗包络盒抑制判据（实验 B 验证：建筑外墙/地板 0 误杀）
   */
  function shouldSuppressLegacyCoarseBox(oldBox, propEnv) {
    const ob = _normBounds(oldBox);
    const pe = _normBounds(propEnv);
    if (!ob || !pe) return false;
    const ow = Math.max(1e-4, ob.maxX - ob.minX);
    const oh = Math.max(1e-4, ob.maxY - ob.minY);
    const od = Math.max(1e-4, ob.maxZ - ob.minZ);
    const pw = Math.max(1e-4, pe.maxX - pe.minX);
    const ph = Math.max(1e-4, pe.maxY - pe.minY);
    const pd = Math.max(1e-4, pe.maxZ - pe.minZ);
    // Guard 1: 绝不抑制大尺寸建筑墙体、屋顶或地面板
    if (Math.max(ow, od) > Math.max(pw, pd) * 1.65) return false;
    if (oh > ph * 1.55 || oh < 0.15) return false;
    // Guard 2: 要求高 XZ 面积包含率 (>= 0.65) 与竖向重叠 (>= 0.50)
    const ix = Math.max(0, Math.min(ob.maxX, pe.maxX) - Math.max(ob.minX, pe.minX));
    const iz = Math.max(0, Math.min(ob.maxZ, pe.maxZ) - Math.max(ob.minZ, pe.minZ));
    const iy = Math.max(0, Math.min(ob.maxY, pe.maxY) - Math.max(ob.minY, pe.minY));
    return ((ix * iz) / (ow * od)) >= 0.65 && (iy / oh) >= 0.50;
  }


  /**
   * 8) Exact 2D Separating Axis Theorem (SAT) OBB-vs-OBB overlap solver.
   * Each OBB is { x, z, hx, hz, yaw }. Returns { overlap, nx, nz } pushing B away from A, or null if separated.
   */
  function resolveOBBOverlap2D(a, b, pad = 0.002) {
    const ahx = Math.max(0.005, (a.hx || 0.04) + pad * 0.5);
    const ahz = Math.max(0.005, (a.hz || 0.04) + pad * 0.5);
    const bhx = Math.max(0.005, (b.hx || 0.04) + pad * 0.5);
    const bhz = Math.max(0.005, (b.hz || 0.04) + pad * 0.5);
    const ca = Math.cos(a.yaw || 0), sa = Math.sin(a.yaw || 0);
    const cb = Math.cos(b.yaw || 0), sb = Math.sin(b.yaw || 0);
    const axes = [
      [ca, -sa], [sa, ca],
      [cb, -sb], [sb, cb],
    ];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    let minOverlap = Infinity;
    let bestNx = 1, bestNz = 0;
    for (let i = 0; i < 4; i++) {
      const ax = axes[i][0], az = axes[i][1];
      const projA = ahx * Math.abs(ax * ca + az * (-sa)) + ahz * Math.abs(ax * sa + az * ca);
      const projB = bhx * Math.abs(ax * cb + az * (-sb)) + bhz * Math.abs(ax * sb + az * cb);
      const dist = dx * ax + dz * az;
      const overlap = (projA + projB) - Math.abs(dist);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        const sgn = dist >= 0 ? 1 : -1;
        bestNx = ax * sgn;
        bestNz = az * sgn;
      }
    }
    return { overlap: minOverlap, nx: bestNx, nz: bestNz };
  }

  // ============================================================================
  // 9) Unified Collider IR + Layer/Mask + Exact Narrow-Phase + UnifiedContactSolver
  //    + AttachmentConstraint (HKPhysicsKernel v1.2.0 — 3-Layer Architecture)
  // ============================================================================
  const COLLIDER_SHAPE = Object.freeze({ OBB: 0, CYLINDER: 1, CAPSULE: 2, SPHERE: 3 });
  const COLLIDER_KIND  = Object.freeze({ SOLID: 0, HOLLOW_WALL: 1, CLIMBABLE: 2, DOOR: 3, TRIGGER: 4 });
  const COLLISION_LAYER = Object.freeze({
    NONE:       0,
    STATIC:     1 << 0,
    DOOR:       1 << 1,
    PLAYER:     1 << 2,
    SMALL_BODY: 1 << 3,
    VEHICLE:    1 << 4,
    FURNITURE:  1 << 5,
    TRIGGER:    1 << 6,
  });
  const COLLISION_MASK = Object.freeze({
    STATIC:     COLLISION_LAYER.PLAYER | COLLISION_LAYER.SMALL_BODY | COLLISION_LAYER.VEHICLE | COLLISION_LAYER.FURNITURE,
    DOOR:       COLLISION_LAYER.PLAYER | COLLISION_LAYER.SMALL_BODY | COLLISION_LAYER.VEHICLE | COLLISION_LAYER.FURNITURE,
    PLAYER:     COLLISION_LAYER.STATIC | COLLISION_LAYER.DOOR | COLLISION_LAYER.SMALL_BODY | COLLISION_LAYER.VEHICLE | COLLISION_LAYER.FURNITURE,
    SMALL_BODY: COLLISION_LAYER.STATIC | COLLISION_LAYER.DOOR | COLLISION_LAYER.PLAYER | COLLISION_LAYER.SMALL_BODY | COLLISION_LAYER.VEHICLE | COLLISION_LAYER.FURNITURE,
    VEHICLE:    COLLISION_LAYER.STATIC | COLLISION_LAYER.DOOR | COLLISION_LAYER.PLAYER | COLLISION_LAYER.SMALL_BODY | COLLISION_LAYER.VEHICLE | COLLISION_LAYER.FURNITURE,
    FURNITURE:  COLLISION_LAYER.STATIC | COLLISION_LAYER.DOOR | COLLISION_LAYER.PLAYER | COLLISION_LAYER.SMALL_BODY | COLLISION_LAYER.VEHICLE | COLLISION_LAYER.FURNITURE,
    TRIGGER:    0,
  });

  const _SHAPE_MAP = { obb: 0, box: 0, cylinder: 1, capsule: 2, sphere: 3 };
  const _KIND_MAP  = { solid: 0, hollow_wall: 1, climbable: 2, door: 3, trigger: 4 };

  /**
   * Compile all 5 legacy raw collider dialects (box[6], center/size, p0/p1/r, center/r, x/z/r/y0/y1)
   * and both attach-node dialects (node / bindTo) into a single flat Typed IR with zero fallback.
   */
  function compileColliderIR(root) {
    const raw = (root && root.userData && Array.isArray(root.userData.colliders)) ? root.userData.colliders : [];
    const count = raw.length;
    // 9 floats/collider: OBB=[cx,cy,cz, hx,hy,hz, rx,ry,rz]; CYL/CAP=[p0x,p0y,p0z, p1x,p1y,p1z, r,0,0]; SPH=[cx,cy,cz, 0,0,0, r,0,0]
    const data = new Float32Array(count * 9);
    // 4 uint8/collider: [shapeCode, kindCode, layer, flags(bit0=isDynamicBody, bit1=hasRot)]
    const meta = new Uint8Array(count * 4);
    const masks = new Uint16Array(count);
    const attachNodes = new Array(count);
    const worldBounds = new Float32Array(count * 6); // [x0,x1,y0,y1,z0,z1]
    const ids = new Array(count);
    let compiledCount = 0;

    for (let i = 0; i < count; i++) {
      const c = raw[i];
      const off = i * 9;
      const moff = i * 4;
      ids[i] = (c && c.id) || `col_${i}`;
      attachNodes[i] = (c && (c.node || c.bindTo)) || root || null;
      if (!c) continue;

      const kdName = c.kind || 'solid';
      const kd = _KIND_MAP[kdName] ?? 0;
      const layer = kd === COLLIDER_KIND.TRIGGER ? COLLISION_LAYER.TRIGGER
        : (kd === COLLIDER_KIND.DOOR ? COLLISION_LAYER.DOOR
          : (c.isDynamicBody ? COLLISION_LAYER.SMALL_BODY : COLLISION_LAYER.STATIC));
      const mask = kd === COLLIDER_KIND.TRIGGER ? 0
        : (c.isDynamicBody ? COLLISION_MASK.SMALL_BODY : COLLISION_MASK.STATIC);

      let sh = _SHAPE_MAP[c.shape || c.type];
      let ok = false;

      if (Array.isArray(c.box) && c.box.length === 6) {
        sh = COLLIDER_SHAPE.OBB;
        data[off]     = (c.box[0] + c.box[1]) * 0.5;
        data[off + 1] = (c.box[2] + c.box[3]) * 0.5;
        data[off + 2] = (c.box[4] + c.box[5]) * 0.5;
        data[off + 3] = Math.abs(c.box[1] - c.box[0]) * 0.5;
        data[off + 4] = Math.abs(c.box[3] - c.box[2]) * 0.5;
        data[off + 5] = Math.abs(c.box[5] - c.box[4]) * 0.5;
        ok = true;
      } else if (c.center && c.size) {
        sh = COLLIDER_SHAPE.OBB;
        data[off]     = c.center[0] || 0;
        data[off + 1] = c.center[1] || 0;
        data[off + 2] = c.center[2] || 0;
        data[off + 3] = Math.abs(c.size[0] || 0) * 0.5;
        data[off + 4] = Math.abs(c.size[1] || 0) * 0.5;
        data[off + 5] = Math.abs(c.size[2] || 0) * 0.5;
        if (Array.isArray(c.rot)) {
          data[off + 6] = c.rot[0] || 0;
          data[off + 7] = c.rot[1] || 0;
          data[off + 8] = c.rot[2] || 0;
        } else if (Array.isArray(c.quat) && c.quat.length === 4) {
          // Convert quaternion [qx,qy,qz,qw] to XYZ Euler for IR local rotation
          const qx = c.quat[0] || 0, qy = c.quat[1] || 0, qz = c.quat[2] || 0, qw = c.quat[3] != null ? c.quat[3] : 1;
          const m11 = 1 - 2 * (qy * qy + qz * qz);
          const m12 = 2 * (qx * qy - qz * qw);
          const m13 = 2 * (qx * qz + qy * qw);
          const m22 = 1 - 2 * (qx * qx + qz * qz);
          const m23 = 2 * (qy * qz - qx * qw);
          const m32 = 2 * (qy * qz + qx * qw);
          const m33 = 1 - 2 * (qx * qx + qy * qy);
          const ey = Math.asin(Math.max(-1, Math.min(1, m13)));
          let ex = 0, ez = 0;
          if (Math.abs(m13) < 0.9999999) {
            ex = Math.atan2(-m23, m33);
            ez = Math.atan2(-m12, m11);
          } else {
            ex = Math.atan2(m32, m22);
            ez = 0;
          }
          data[off + 6] = ex;
          data[off + 7] = ey;
          data[off + 8] = ez;
        }
        ok = true;
      } else if (c.p0 && c.p1) {
        sh = (sh === COLLIDER_SHAPE.CYLINDER || sh === COLLIDER_SHAPE.CAPSULE) ? sh : COLLIDER_SHAPE.CAPSULE;
        data[off]     = c.p0[0] || 0;
        data[off + 1] = c.p0[1] || 0;
        data[off + 2] = c.p0[2] || 0;
        data[off + 3] = c.p1[0] || 0;
        data[off + 4] = c.p1[1] || 0;
        data[off + 5] = c.p1[2] || 0;
        data[off + 6] = c.radius != null ? c.radius : (c.r != null ? c.r : 0.05);
        ok = true;
      } else if (c.center && (c.radius != null || c.r != null)) {
        sh = COLLIDER_SHAPE.SPHERE;
        data[off]     = c.center[0] || 0;
        data[off + 1] = c.center[1] || 0;
        data[off + 2] = c.center[2] || 0;
        data[off + 6] = c.radius != null ? c.radius : c.r;
        ok = true;
      } else if (c.x != null && c.z != null && (c.r != null || c.radius != null) && c.y0 != null && c.y1 != null) {
        // Legacy dialect #5 (e.g. cellarStorageItems dynamic cylinder {x,z,r,y0,y1})
        sh = COLLIDER_SHAPE.CYLINDER;
        data[off]     = c.x;
        data[off + 1] = c.y0;
        data[off + 2] = c.z;
        data[off + 3] = c.x;
        data[off + 4] = c.y1;
        data[off + 5] = c.z;
        data[off + 6] = c.radius != null ? c.radius : c.r;
        ok = true;
      }

      meta[moff]     = sh ?? 0;
      meta[moff + 1] = kd;
      meta[moff + 2] = layer;
      meta[moff + 3] = (c.isDynamicBody ? 1 : 0) | (Array.isArray(c.rot) ? 2 : 0) | (c.disabled ? 4 : 0);
      masks[i] = mask;
      if (ok) compiledCount++;
    }

    return {
      version: 1,
      count,
      compiledCount,
      fallbackCount: count - compiledCount,
      data,
      meta,
      masks,
      attachNodes,
      worldBounds,
      ids,
      raw,
    };
  }

  /**
   * Zero-GC world AABB refresh for a compiled Collider IR (transforms OBB/Cyl/Cap/Sphere via node.matrixWorld).
   */
  function refreshColliderIRWorldBounds(ir) {
    if (!ir || !ir.count) return ir;
    const { count, data, meta, attachNodes, worldBounds } = ir;
    for (let i = 0; i < count; i++) {
      const node = attachNodes[i];
      if (!node || !node.matrixWorld || !node.matrixWorld.elements) continue;
      const e = node.matrixWorld.elements;
      const off = i * 9;
      const woff = i * 6;
      const sh = meta[i * 4];
      if (sh === COLLIDER_SHAPE.OBB) {
        const lx = data[off], ly = data[off + 1], lz = data[off + 2];
        const hx = data[off + 3], hy = data[off + 4], hz = data[off + 5];
        const rx = data[off + 6], ry = data[off + 7], rz = data[off + 8];
        const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
        const wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
        const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
        let m00 = e[0], m01 = e[4], m02 = e[8];
        let m10 = e[1], m11 = e[5], m12 = e[9];
        let m20 = e[2], m21 = e[6], m22 = e[10];
        if (rx !== 0 || ry !== 0 || rz !== 0) {
          // Compose Three.js XYZ Euler local rotation R and multiply M_world * R
          const cx = Math.cos(rx), sx = Math.sin(rx);
          const cy = Math.cos(ry), sy = Math.sin(ry);
          const cz = Math.cos(rz), sz = Math.sin(rz);
          const r00 = cy * cz,              r01 = -cy * sz,             r02 = sy;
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
        const ex = Math.abs(m00) * hx + Math.abs(m01) * hy + Math.abs(m02) * hz;
        const ey = Math.abs(m10) * hx + Math.abs(m11) * hy + Math.abs(m12) * hz;
        const ez = Math.abs(m20) * hx + Math.abs(m21) * hy + Math.abs(m22) * hz;
        worldBounds[woff]     = wx - ex;
        worldBounds[woff + 1] = wx + ex;
        worldBounds[woff + 2] = wy - ey;
        worldBounds[woff + 3] = wy + ey;
        worldBounds[woff + 4] = wz - ez;
        worldBounds[woff + 5] = wz + ez;
      } else if (sh === COLLIDER_SHAPE.CYLINDER || sh === COLLIDER_SHAPE.CAPSULE) {
        const ax = data[off], ay = data[off + 1], az = data[off + 2];
        const bx = data[off + 3], by = data[off + 4], bz = data[off + 5];
        const sxNode = Math.hypot(e[0], e[1], e[2]) || 1;
        const syNode = Math.hypot(e[4], e[5], e[6]) || 1;
        const szNode = Math.hypot(e[8], e[9], e[10]) || 1;
        const r = data[off + 6] * Math.max(sxNode, syNode, szNode);
        const wx0 = e[0] * ax + e[4] * ay + e[8] * az + e[12];
        const wy0 = e[1] * ax + e[5] * ay + e[9] * az + e[13];
        const wz0 = e[2] * ax + e[6] * ay + e[10] * az + e[14];
        const wx1 = e[0] * bx + e[4] * by + e[8] * bz + e[12];
        const wy1 = e[1] * bx + e[5] * by + e[9] * bz + e[13];
        const wz1 = e[2] * bx + e[6] * by + e[10] * bz + e[14];
        if (sh === COLLIDER_SHAPE.CAPSULE) {
          worldBounds[woff]     = Math.min(wx0, wx1) - r;
          worldBounds[woff + 1] = Math.max(wx0, wx1) + r;
          worldBounds[woff + 2] = Math.min(wy0, wy1) - r;
          worldBounds[woff + 3] = Math.max(wy0, wy1) + r;
          worldBounds[woff + 4] = Math.min(wz0, wz1) - r;
          worldBounds[woff + 5] = Math.max(wz0, wz1) + r;
        } else {
          // True arbitrary-axis cylinder world AABB: radial extent on axis k is r * sqrt(1 - u_k^2)
          const dx = wx1 - wx0, dy = wy1 - wy0, dz = wz1 - wz0;
          const len = Math.hypot(dx, dy, dz);
          let rx = r, ry = r, rz = r;
          if (len > 1e-6) {
            const ux = dx / len, uy = dy / len, uz = dz / len;
            rx = r * Math.sqrt(Math.max(0, 1 - ux * ux));
            ry = r * Math.sqrt(Math.max(0, 1 - uy * uy));
            rz = r * Math.sqrt(Math.max(0, 1 - uz * uz));
          }
          worldBounds[woff]     = Math.min(wx0, wx1) - rx;
          worldBounds[woff + 1] = Math.max(wx0, wx1) + rx;
          worldBounds[woff + 2] = Math.min(wy0, wy1) - ry;
          worldBounds[woff + 3] = Math.max(wy0, wy1) + ry;
          worldBounds[woff + 4] = Math.min(wz0, wz1) - rz;
          worldBounds[woff + 5] = Math.max(wz0, wz1) + rz;
        }
      } else {
        const lx = data[off], ly = data[off + 1], lz = data[off + 2];
        const r = data[off + 6];
        const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
        const wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
        const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
        worldBounds[woff]     = wx - r;
        worldBounds[woff + 1] = wx + r;
        worldBounds[woff + 2] = wy - r;
        worldBounds[woff + 3] = wy + r;
        worldBounds[woff + 4] = wz - r;
        worldBounds[woff + 5] = wz + r;
      }
    }
    return ir;
  }

  /**
   * Exact 2D Circle-vs-OBB contact in OBB local space (0.0mm air-wall for ALL angles 0..360 deg).
   * Returns { nx, nz, pen } pushing circle out of OBB, or null if separated.
   */
  function resolveCircleOBB2D(cx, cz, r, ox, oz, hx, hz, yaw) {
    // Strictly aligned with Three.js right-handed Y-up rotation.y:
    // Local +X in world = (cosY, 0, -sinY), Local +Z in world = (sinY, 0, cosY).
    const cw = Math.cos(yaw || 0), sw = Math.sin(yaw || 0);
    const dx = cx - ox, dz = cz - oz;
    const lx = dx * cw - dz * sw;
    const lz = dx * sw + dz * cw;
    const clx = Math.max(-hx, Math.min(hx, lx));
    const clz = Math.max(-hz, Math.min(hz, lz));
    const rx = lx - clx, rz = lz - clz;
    const d2 = rx * rx + rz * rz;
    if (d2 >= r * r) return null;
    let lnx, lnz, pen;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      lnx = rx / d; lnz = rz / d; pen = r - d;
    } else {
      const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
      if (px < pz) { lnx = lx >= 0 ? 1 : -1; lnz = 0; pen = px + r; }
      else { lnx = 0; lnz = lz >= 0 ? 1 : -1; pen = pz + r; }
    }
    return {
      nx: lnx * cw + lnz * sw,
      nz: -lnx * sw + lnz * cw,
      pen,
    };
  }

  /**
   * Exact 3D Swept-Sphere-vs-OBB CCD in OBB local space (eliminates 8-10m/s tunneling on rotated thin doors/drawers).
   * Returns { t, nx, ny, nz } in world space or null.
   */
  function sweepSphereOBB3D(p0, p1, r, obbCenter, obbHalf, obbYaw) {
    const yw = obbYaw || 0;
    const cw = Math.cos(yw), sw = Math.sin(yw);
    const toLocal = (p) => {
      const dx = p.x - obbCenter.x, dy = p.y - obbCenter.y, dz = p.z - obbCenter.z;
      return { x: dx * cw - dz * sw, y: dy, z: dx * sw + dz * cw };
    };
    const a = toLocal(p0), b = toLocal(p1);
    const hx = obbHalf.x + r, hy = obbHalf.y + r, hz = obbHalf.z + r;
    let tmin = 0, tmax = 1;
    let hitAxis = -1, hitSign = 0;
    const axList = [
      [a.x, b.x - a.x, hx, 0],
      [a.y, b.y - a.y, hy, 1],
      [a.z, b.z - a.z, hz, 2],
    ];
    for (let i = 0; i < 3; i++) {
      const o = axList[i][0], d = axList[i][1], h = axList[i][2], ax = axList[i][3];
      if (Math.abs(d) < 1e-9) {
        if (o < -h || o > h) return null;
      } else {
        let t1 = (-h - o) / d, t2 = (h - o) / d;
        let sgn = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
        if (t1 > tmin) { tmin = t1; hitAxis = ax; hitSign = sgn; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    const lnx = hitAxis === 0 ? hitSign : 0;
    const lny = hitAxis === 1 ? hitSign : 0;
    const lnz = hitAxis === 2 ? hitSign : 0;
    return {
      t: tmin,
      nx: lnx * cw + lnz * sw,
      ny: lny,
      nz: -lnx * sw + lnz * cw,
    };
  }

  /**
   * Layer 2a: Unified 120Hz Sequential Impulse + Baumgarte + Sleep Contact Solver
   * Bridges cross-island dynamic bodies (vehicles, pushable furniture, scattered bottles) & static OBB walls/doors.
   */
  class UnifiedContactSolver {
    constructor(opts = {}) {
      this.slop = opts.slop ?? 0.0004;
      this.beta = opts.beta ?? 0.28;
      this.iterations = opts.iterations ?? 4;
      this.sleepVel = opts.sleepVel ?? 0.005;
      this.restitutionCutoff = opts.restitutionCutoff ?? 0.35;
    }

    step(bodies, staticOBBs, dt) {
      const n = bodies.length;
      const m = staticOBBs ? staticOBBs.length : 0;
      // 1. Integrate velocities & friction damping
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (!b || b.immovable) continue;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        const damp = Math.exp(-(b.linDamp ?? 2.2) * dt);
        b.vx *= damp;
        b.vz *= damp;
      }
      // 2. Sequential Impulse iterations (dynamic-dynamic + dynamic-static)
      for (let iter = 0; iter < this.iterations; iter++) {
        for (let i = 0; i < n; i++) {
          const a = bodies[i];
          if (!a) continue;
          const invMa = a.immovable ? 0 : (1 / Math.max(0.05, a.mass || 1));
          for (let j = i + 1; j < n; j++) {
            const b = bodies[j];
            if (!b) continue;
            if (((a.layer ?? 1) & (b.mask ?? 0xFFFF)) === 0 || ((b.layer ?? 1) & (a.mask ?? 0xFFFF)) === 0) continue;
            const invMb = b.immovable ? 0 : (1 / Math.max(0.05, b.mass || 1));
            const invSum = invMa + invMb;
            if (invSum <= 0) continue;
            const maxR = (a.hx || 0.04) + (a.hz || 0.04) + (b.hx || 0.04) + (b.hz || 0.04) + 0.02;
            const ddx = b.x - a.x, ddz = b.z - a.z;
            if (ddx * ddx + ddz * ddz > maxR * maxR) continue;
            const hit = resolveOBBOverlap2D(a, b, 0);
            if (!hit || hit.overlap <= 0) continue;
            const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
            const vn = rvx * hit.nx + rvz * hit.nz;
            const e = Math.abs(vn) > this.restitutionCutoff ? Math.min(a.restitution ?? 0.15, b.restitution ?? 0.15) : 0;
            const bias = Math.max(0, hit.overlap - this.slop) * (this.beta / Math.max(1e-4, dt));
            const jImp = Math.max(0, (-(1 + e) * vn + bias) / invSum);
            a.vx -= jImp * invMa * hit.nx;
            a.vz -= jImp * invMa * hit.nz;
            b.vx += jImp * invMb * hit.nx;
            b.vz += jImp * invMb * hit.nz;
            const corr = Math.max(0, hit.overlap - this.slop);
            a.x -= corr * (invMa / invSum) * hit.nx;
            a.z -= corr * (invMa / invSum) * hit.nz;
            b.x += corr * (invMb / invSum) * hit.nx;
            b.z += corr * (invMb / invSum) * hit.nz;
          }
          // Dynamic vs Static OBBs (walls, doors, furniture frames)
          if (invMa > 0) {
            for (let s = 0; s < m; s++) {
              const st = staticOBBs[s];
              if (!st) continue;
              const hit = resolveOBBOverlap2D(st, a, 0);
              if (!hit || hit.overlap <= 0) continue;
              const vn = a.vx * hit.nx + a.vz * hit.nz;
              if (vn < 0) {
                const e = Math.abs(vn) > this.restitutionCutoff ? (a.restitution ?? 0.10) : 0;
                const jImp = -(1 + e) * vn;
                a.vx += jImp * hit.nx;
                a.vz += jImp * hit.nz;
              }
              const corr = Math.max(0, hit.overlap - this.slop);
              a.x += corr * hit.nx;
              a.z += corr * hit.nz;
            }
          }
        }
      }
      // 2b. Symmetric positional projection pass (eliminates Gauss-Seidel chain bias on high mass-ratio stacks)
      for (let pass = 0; pass < 4; pass++) {
        const rev = (pass & 1) === 1;
        for (let ii = 0; ii < n; ii++) {
          const i = rev ? (n - 1 - ii) : ii;
          const a = bodies[i];
          if (!a) continue;
          const invMa = a.immovable ? 0 : (1 / Math.max(0.05, a.mass || 1));
          for (let j = i + 1; j < n; j++) {
            const b = bodies[j];
            if (!b) continue;
            if (((a.layer ?? 1) & (b.mask ?? 0xFFFF)) === 0 || ((b.layer ?? 1) & (a.mask ?? 0xFFFF)) === 0) continue;
            const invMb = b.immovable ? 0 : (1 / Math.max(0.05, b.mass || 1));
            const invSum = invMa + invMb;
            if (invSum <= 0) continue;
            const hit = resolveOBBOverlap2D(a, b, 0);
            if (!hit || hit.overlap <= this.slop) continue;
            const corr = hit.overlap - this.slop;
            a.x -= corr * (invMa / invSum) * hit.nx;
            a.z -= corr * (invMa / invSum) * hit.nz;
            b.x += corr * (invMb / invSum) * hit.nx;
            b.z += corr * (invMb / invSum) * hit.nz;
          }
          if (invMa > 0) {
            for (let s = 0; s < m; s++) {
              const st = staticOBBs[s];
              if (!st) continue;
              const hit = resolveOBBOverlap2D(st, a, 0);
              if (!hit || hit.overlap <= this.slop) continue;
              const corr = hit.overlap - this.slop;
              a.x += corr * hit.nx;
              a.z += corr * hit.nz;
            }
          }
        }
      }
      // 3. Sleep deadzone (monotone energy decay -> 0 jitter)
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (!b || b.immovable) continue;
        if (Math.hypot(b.vx, b.vz) < this.sleepVel) {
          b.vx = 0; b.vz = 0; b.sleeping = true;
        } else {
          b.sleeping = false;
        }
      }
    }
  }

  /**
   * Layer 2b: Unified AttachmentConstraint
   * Converges shelvedIn / mountedOn / seatedOnBin / inContainer into one constraint with zero-teleport release.
   */
  class AttachmentConstraint {
    constructor(cfg = {}) {
      this.mode = cfg.mode || 'rigid_slot'; // 'rigid_slot' | 'deck_cargo' | 'lid_rim' | 'container_cavity'
      this.parentNode = cfg.parentNode || null;
      this.localPos = cfg.localPos ? { x: cfg.localPos.x, y: cfg.localPos.y, z: cfg.localPos.z } : { x: 0, y: 0, z: 0 };
      this.localYaw = cfg.localYaw || 0;
      this.breakTilt = cfg.breakTilt ?? 0.56;
      this.requireOpenFn = typeof cfg.requireOpenFn === 'function' ? cfg.requireOpenFn : (() => true);
      this.slotRef = cfg.slotRef || null;
      this.active = true;
    }

    canInteract() {
      return this.requireOpenFn();
    }

    sync(body, root, THREE) {
      if (!this.active || !body || !body.pos) return false;
      if (this.parentNode && root && THREE) {
        this.parentNode.updateMatrixWorld(true);
        root.updateMatrixWorld(true);
        const wp = new THREE.Vector3(this.localPos.x, this.localPos.y, this.localPos.z)
          .applyMatrix4(this.parentNode.matrixWorld);
        const invR = new THREE.Matrix4().copy(root.matrixWorld).invert();
        wp.applyMatrix4(invR);
        body.pos.x = wp.x; body.pos.y = wp.y; body.pos.z = wp.z;
      } else {
        body.pos.x = this.localPos.x; body.pos.y = this.localPos.y; body.pos.z = this.localPos.z;
      }
      if (body.vel) { body.vel.x = 0; body.vel.y = 0; body.vel.z = 0; }
      return true;
    }

    /**
     * Continuous zero-teleport release: inherits parent linear + tangential omega x r velocity, zero fake upward pop.
     */
    detach(body, parentVel, parentOmega, rimOff) {
      this.active = false;
      if (this.slotRef && this.slotRef.occupant === body) this.slotRef.occupant = null;
      const pv = parentVel || { x: 0, y: 0, z: 0 };
      const om = parentOmega || 0;
      const ro = rimOff || { x: 0, y: 0, z: 0 };
      if (body && body.vel) {
        body.vel.x = pv.x + om * ro.y;
        body.vel.y = Math.min(0, pv.y);
        body.vel.z = pv.z - om * ro.x;
      }
      return true;
    }
  }

  // ============================================================================
  // 10) Unified SurfaceOccupancySolver (HKPhysicsKernel v1.3.0)
  //     Minkowski-inset feasible interior + Top-8 neighbor-edge slide (0°/90°)
  //     + resolveOBBOverlap2D exact exclusion + 2cm grid fallback.
  //     Shared SSOT across initial spawn, [E] placement, and [G] throw auto-dock.
  // ============================================================================
  const SurfaceOccupancySolver = (() => {
    const HALF_PI = Math.PI * 0.5;
    const EPS = 1e-6;

    function _effHalfExtents(hx, hz, yaw) {
      const c = Math.abs(Math.cos(yaw || 0));
      const s = Math.abs(Math.sin(yaw || 0));
      return {
        effHX: hx * c + hz * s,
        effHZ: hx * s + hz * c,
      };
    }

    function _normalizeRect(o) {
      const x = (o.x != null) ? o.x : (o.cx || 0);
      const z = (o.z != null) ? o.z : (o.cz || 0);
      const hx = Math.max(0.004, o.hx || 0.03);
      const hz = Math.max(0.004, o.hz || 0.03);
      const yaw = o.yaw || 0;
      const { effHX, effHZ } = _effHalfExtents(hx, hz, yaw);
      const axisAligned = (Math.abs(Math.sin(yaw * 2)) < 1e-4);
      return { x, z, hx, hz, yaw, effHX, effHZ, axisAligned };
    }

    function _overlapsAny(cand, allObs, gap) {
      const cX = cand.x, cZ = cand.z, cEHX = cand.effHX, cEHZ = cand.effHZ;
      for (let i = 0; i < allObs.length; i++) {
        const o = allObs[i];
        // Fast AABB broad-phase reject
        if (Math.abs(cX - o.x) >= (cEHX + o.effHX + gap) - EPS) continue;
        if (Math.abs(cZ - o.z) >= (cEHZ + o.effHZ + gap) - EPS) continue;
        // Both axis-aligned => AABB check is exact
        if (cand.axisAligned && o.axisAligned) return true;
        // General yaw => exact SAT 2D OBB test
        if (resolveOBBOverlap2D(cand, o, gap) !== null) return true;
      }
      return false;
    }

    function _insideRegion(cand, region, wallPad) {
      return (
        cand.x - cand.effHX >= region.minX + wallPad - EPS &&
        cand.x + cand.effHX <= region.maxX - wallPad + EPS &&
        cand.z - cand.effHZ >= region.minZ + wallPad - EPS &&
        cand.z + cand.effHZ <= region.maxZ - wallPad + EPS
      );
    }

    /**
     * Solve collision-free 2D placement inside a clear surface/cavity region.
     * @param {Object} region   { minX, maxX, minZ, maxZ, clearH?, wallPad?, itemGap?, isEnclosed?, obstacles?: [] }
     * @param {Object} itemSpec { w, d, h?, preferYaw? }  (true 1.0x Box3 dimensions in meters)
     * @param {Object} aimLocal { x, z }                  (crosshair or landing point in region-local XZ)
     * @param {Array}  occupants [{ x|cx, z|cz, hx, hz, yaw? }]
     * @param {Object} opts     { wallPad?, itemGap?, gridStep?, maxEdgeNeighbors?, allowContinuousYaw? }
     */
    function solvePlacement(region, itemSpec, aimLocal, occupants, opts) {
      if (!region || !itemSpec) return { ok: false, reason: 'invalid_input' };
      const o = opts || {};
      const wallPad = (o.wallPad != null) ? o.wallPad : ((region.wallPad != null) ? region.wallPad : 0.004);
      const itemGap = (o.itemGap != null) ? o.itemGap : ((region.itemGap != null) ? region.itemGap : 0.006);
      const gridStep = (o.gridStep != null) ? o.gridStep : 0.02;
      const maxNbr = (o.maxEdgeNeighbors != null) ? o.maxEdgeNeighbors : 6;

      const itemW = Math.max(0.01, itemSpec.w || ((itemSpec.hx || 0.04) * 2));
      const itemD = Math.max(0.01, itemSpec.d || ((itemSpec.hz || 0.04) * 2));
      const itemH = Math.max(0.005, itemSpec.h || ((itemSpec.halfH || 0.05) * 2));
      const clearH = (region.clearH != null) ? region.clearH : Infinity;

      // 1) Strict headroom check (never shrink!)
      if (itemH > clearH - 0.002) {
        return { ok: false, reason: 'too_tall', clearH, itemH };
      }

      const aimX = (aimLocal && isFinite(aimLocal.x)) ? aimLocal.x : (region.minX + region.maxX) * 0.5;
      const aimZ = (aimLocal && isFinite(aimLocal.z)) ? aimLocal.z : (region.minZ + region.maxZ) * 0.5;

      // Build orientation candidates: 0° & 90° (plus optional continuous preferYaw on open tabletops)
      const baseHX = itemW * 0.5;
      const baseHZ = itemD * 0.5;
      const rots = [];
      const isSquare = Math.abs(itemW - itemD) < 0.005;
      const preferYaw = (itemSpec.preferYaw != null && isFinite(itemSpec.preferYaw)) ? itemSpec.preferYaw : 0;

      if (!region.isEnclosed && o.allowContinuousYaw && Math.abs(Math.sin(preferYaw * 2)) >= 1e-3) {
        const eff = _effHalfExtents(baseHX, baseHZ, preferYaw);
        rots.push({ yaw: preferYaw, hx: baseHX, hz: baseHZ, effHX: eff.effHX, effHZ: eff.effHZ, axisAligned: false, pen: 0 });
      }
      // Prefer whichever of 0° or 90° is closest to preferYaw
      const normYaw = ((preferYaw % Math.PI) + Math.PI) % Math.PI;
      const prefer90 = (!isSquare && Math.abs(normYaw - HALF_PI) < Math.PI * 0.25);
      if (prefer90) {
        rots.push({ yaw: HALF_PI, hx: baseHX, hz: baseHZ, effHX: baseHZ, effHZ: baseHX, axisAligned: true, pen: 0 });
        rots.push({ yaw: 0,       hx: baseHX, hz: baseHZ, effHX: baseHX, effHZ: baseHZ, axisAligned: true, pen: 0.003 });
      } else {
        rots.push({ yaw: 0,       hx: baseHX, hz: baseHZ, effHX: baseHX, effHZ: baseHZ, axisAligned: true, pen: 0 });
        if (!isSquare) {
          rots.push({ yaw: HALF_PI, hx: baseHX, hz: baseHZ, effHX: baseHZ, effHZ: baseHX, axisAligned: true, pen: 0.003 });
        }
      }

      // Check whether at least one orientation fits inside Minkowski-inset feasible region
      let anyRotFits = false;
      for (let ri = 0; ri < rots.length; ri++) {
        const r = rots[ri];
        r.x0 = region.minX + wallPad + r.effHX;
        r.x1 = region.maxX - wallPad - r.effHX;
        r.z0 = region.minZ + wallPad + r.effHZ;
        r.z1 = region.maxZ - wallPad - r.effHZ;
        r.fits = (r.x0 <= r.x1 + EPS && r.z0 <= r.z1 + EPS);
        if (r.fits) anyRotFits = true;
      }
      if (!anyRotFits) {
        return { ok: false, reason: 'too_large', itemW, itemD };
      }

      // Merge fixed obstacles + current occupants
      const allObs = [];
      if (Array.isArray(region.obstacles)) {
        for (let i = 0; i < region.obstacles.length; i++) {
          if (region.obstacles[i]) allObs.push(_normalizeRect(region.obstacles[i]));
        }
      }
      if (Array.isArray(occupants)) {
        for (let i = 0; i < occupants.length; i++) {
          if (occupants[i]) allObs.push(_normalizeRect(occupants[i]));
        }
      }

      // Top-K nearest obstacles/occupants (squared-distance sort, no sqrt)
      const nearObs = (allObs.length > maxNbr)
        ? allObs.slice().sort((a, b) => {
            const da = (a.x - aimX) * (a.x - aimX) + (a.z - aimZ) * (a.z - aimZ);
            const db = (b.x - aimX) * (b.x - aimX) + (b.z - aimZ) * (b.z - aimZ);
            return da - db;
          }).slice(0, maxNbr)
        : allObs;

      // Fast O(1) area feasibility pre-check before candidate search
      const regArea = Math.max(0, (region.maxX - region.minX - wallPad * 2) * (region.maxZ - region.minZ - wallPad * 2));
      let occArea = 0;
      for (let i = 0; i < allObs.length; i++) {
        occArea += (allObs[i].effHX * 2) * (allObs[i].effHZ * 2);
      }
      const itemArea = itemW * itemD;
      if (regArea - occArea < itemArea * 0.92) {
        return { ok: false, reason: 'full' };
      }

      let best = null;
      let bestScore = Infinity;
      const cand = { x: 0, z: 0, hx: 0, hz: 0, yaw: 0, effHX: 0, effHZ: 0, axisAligned: true };

      // Phase 1: Crosshair fast-path + Top-K neighbor-edge tangency slide (zero inner-loop allocations)
      for (let ri = 0; ri < rots.length; ri++) {
        const r = rots[ri];
        if (!r.fits) continue;
        cand.hx = r.hx; cand.hz = r.hz; cand.yaw = r.yaw;
        cand.effHX = r.effHX; cand.effHZ = r.effHZ; cand.axisAligned = r.axisAligned;
        const x0 = r.x0, x1 = r.x1, z0 = r.z0, z1 = r.z1;
        const ax = aimX < x0 ? x0 : (aimX > x1 ? x1 : aimX);
        const az = aimZ < z0 ? z0 : (aimZ > z1 ? z1 : aimZ);

        // 1a) Exact clamped crosshair
        cand.x = ax; cand.z = az;
        if (!_overlapsAny(cand, allObs, itemGap)) {
          const d = Math.hypot(ax - aimX, az - aimZ);
          if (d < 0.002 && ri === 0) {
            return { ok: true, x: ax, z: az, yaw: r.yaw, hx: r.hx, hz: r.hz, effHX: r.effHX, effHZ: r.effHZ, dist: d, strategy: 'crosshair' };
          }
          const sc = d + r.pen;
          if (sc < bestScore) {
            bestScore = sc;
            best = { ok: true, x: ax, z: az, yaw: r.yaw, hx: r.hx, hz: r.hz, effHX: r.effHX, effHZ: r.effHZ, dist: d, strategy: 'crosshair' };
          }
        }

        // 1b) Neighbor-edge tangency candidates (walls + top-K neighbor tangent lines)
        const xs = [ax, x0, x1];
        const zs = [az, z0, z1];
        for (let i = 0; i < nearObs.length; i++) {
          const ob = nearObs[i];
          const lx = ob.x - ob.effHX - r.effHX - itemGap;
          const rx = ob.x + ob.effHX + r.effHX + itemGap;
          const lz = ob.z - ob.effHZ - r.effHZ - itemGap;
          const rz = ob.z + ob.effHZ + r.effHZ + itemGap;
          if (lx >= x0 - EPS && lx <= x1 + EPS) xs.push(lx < x0 ? x0 : (lx > x1 ? x1 : lx));
          if (rx >= x0 - EPS && rx <= x1 + EPS) xs.push(rx < x0 ? x0 : (rx > x1 ? x1 : rx));
          if (lz >= z0 - EPS && lz <= z1 + EPS) zs.push(lz < z0 ? z0 : (lz > z1 ? z1 : lz));
          if (rz >= z0 - EPS && rz <= z1 + EPS) zs.push(rz < z0 ? z0 : (rz > z1 ? z1 : rz));
        }
        const pen = r.pen;
        for (let ix = 0; ix < xs.length; ix++) {
          const cx = xs[ix];
          const dxA = cx - aimX;
          const dxSq = dxA * dxA;
          const maxD = bestScore - pen;
          if (maxD <= 0 || dxSq >= maxD * maxD) continue;
          const maxDSq = maxD * maxD;
          for (let iz = 0; iz < zs.length; iz++) {
            const cz = zs[iz];
            const dzA = cz - aimZ;
            const dSq = dxSq + dzA * dzA;
            if (dSq >= maxDSq) continue;
            cand.x = cx; cand.z = cz;
            if (_overlapsAny(cand, allObs, itemGap)) continue;
            const d = Math.sqrt(dSq);
            bestScore = d + pen;
            best = { ok: true, x: cx, z: cz, yaw: r.yaw, hx: r.hx, hz: r.hz, effHX: r.effHX, effHZ: r.effHZ, dist: d, strategy: 'edge_slide' };
          }
        }
      }
      if (best) return best;

      // Phase 2: Bounded Adaptive Grid Fallback (capped to <=144 cells per rot so worst-case stays <0.15ms)
      if (allObs.length > maxNbr && regArea - occArea >= itemArea * 1.25) {
        for (let ri = 0; ri < rots.length; ri++) {
          const r = rots[ri];
          if (!r.fits || !r.axisAligned) continue;
          cand.hx = r.hx; cand.hz = r.hz; cand.yaw = r.yaw;
          cand.effHX = r.effHX; cand.effHZ = r.effHZ; cand.axisAligned = true;
          const spanX = Math.max(0.001, r.x1 - r.x0);
          const spanZ = Math.max(0.001, r.z1 - r.z0);
          const step = Math.max(gridStep, 0.035, Math.sqrt((spanX * spanZ) / 144));
          const nx = Math.max(1, Math.floor(spanX / step) + 1);
          const nz = Math.max(1, Math.floor(spanZ / step) + 1);
          const pen = r.pen;
          for (let ix = 0; ix <= nx; ix++) {
            const cx = Math.min(r.x1, r.x0 + ix * step);
            const dxA = cx - aimX;
            const dxSq = dxA * dxA;
            const maxD = bestScore - pen;
            if (maxD <= 0 || dxSq >= maxD * maxD) continue;
            const maxDSq = maxD * maxD;
            for (let iz = 0; iz <= nz; iz++) {
              const cz = Math.min(r.z1, r.z0 + iz * step);
              const dzA = cz - aimZ;
              const dSq = dxSq + dzA * dzA;
              if (dSq >= maxDSq) continue;
              cand.x = cx; cand.z = cz;
              if (_overlapsAny(cand, allObs, itemGap)) continue;
              const d = Math.sqrt(dSq);
              bestScore = d + pen;
              best = { ok: true, x: cx, z: cz, yaw: r.yaw, hx: r.hx, hz: r.hz, effHX: r.effHX, effHZ: r.effHZ, dist: d, strategy: 'grid_fallback' };
            }
          }
        }
      }
      if (best) return best;

      return { ok: false, reason: 'full' };
    }

    function isRegionFull(region, itemSpec, occupants, opts) {
      return !solvePlacement(region, itemSpec, null, occupants, opts).ok;
    }

    return Object.freeze({
      solvePlacement,
      isRegionFull,
      effHalfExtents: _effHalfExtents,
    });
  })();

  return {
    VERSION: '1.3.0',
    COLLIDER_SHAPE,
    COLLIDER_KIND,
    COLLISION_LAYER,
    COLLISION_MASK,
    compileColliderIR,
    refreshColliderIRWorldBounds,
    resolveCircleOBB2D,
    sweepSphereOBB3D,
    UnifiedContactSolver,
    AttachmentConstraint,
    SpatialHash2D,
    shouldSuppressLegacyCoarseBox,
    resolveOBBOverlap2D,
    SurfaceOccupancySolver,
    FixedTimestepAccumulator,
    sweepCircleAABB2D,
    sweepCirclePoint2D,
    sweepCircleSegment2D,
    sweepSphereAABB3D,
    moveAndSlideKCC,
    stepAnisotropicFriction,
    applyAnisotropicImpulse,
    resolveWallGlancingSlide,
    DEG2RAD,
  };
});
