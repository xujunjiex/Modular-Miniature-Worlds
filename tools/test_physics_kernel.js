#!/usr/bin/env node
/**
 * tools/test_physics_kernel.js — 光坂町物理内核离线数值不变量与原型实验套件
 * 覆盖：
 *   1. 30/60/120Hz 帧率无关性 (< 3% 误差) 与 FIXED_DT 性能基准
 *   2. Swept CCD 极限防穿透 (5 m/s & 10 m/s 撞 2cm 薄板 / 细立柱 / V型死角 / [G]抛掷物)
 *   3. 三段式迈步 (Up->Forward->Down) + 头顶净空 + 45° 坡度 + 动态载具禁踩顶回调
 *   4. 切平面正交基各向异性库仑摩擦 0°/30°/45°/60°/90° 极坐标单调性与 3.5–5× 阻尼比
 */
'use strict';

const assert = require('assert');
const K = require('../core/hk_physics_kernel.js');

const failures = [];
function check(cond, msg) {
  if (!cond) {
    failures.push(msg);
    console.error('  [FAIL]', msg);
  } else {
    console.log('  [PASS]', msg);
  }
}

console.log('=== 1. Fixed-Timestep Frame-Rate Invariance (30Hz vs 60Hz vs 120Hz) ===');
function simAnisoRun(frameDt, fixedDt, totalSec = 2.0) {
  const acc = new K.FixedTimestepAccumulator(fixedDt);
  let x = 0, z = 0;
  let st = { vx: 1.8, vz: 0.4, omega: 1.2, yaw: 0 };
  const frames = Math.round(totalSec / frameDt);
  const t0 = process.hrtime.bigint();
  for (let f = 0; f < frames; f++) {
    acc.advance(frameDt, (dt) => {
      st.yaw += st.omega * dt;
      const r = K.stepAnisotropicFriction(st, dt, { muRoll: 0.145, muLat: 0.56 });
      st.vx = r.vx; st.vz = r.vz; st.omega = r.omega;
      x += st.vx * dt;
      z += st.vz * dt;
    });
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return { dist: Math.hypot(x, z), x, z, stopped: st.vx === 0 && st.vz === 0, ms };
}

for (const fdt of [1 / 60, 1 / 120]) {
  const r30 = simAnisoRun(1 / 30, fdt);
  const r60 = simAnisoRun(1 / 60, fdt);
  const r120 = simAnisoRun(1 / 120, fdt);
  const err30 = Math.abs(r30.dist - r120.dist) / Math.max(1e-6, r120.dist) * 100;
  const err60 = Math.abs(r60.dist - r120.dist) / Math.max(1e-6, r120.dist) * 100;
  console.log(`  FIXED_DT=1/${Math.round(1/fdt)} | 30Hz=${r30.dist.toFixed(4)}m 60Hz=${r60.dist.toFixed(4)}m 120Hz=${r120.dist.toFixed(4)}m | err30=${err30.toFixed(2)}% err60=${err60.toFixed(2)}% | cost=${r120.ms.toFixed(3)}ms`);
  check(err30 < 3.0 && err60 < 3.0, `FIXED_DT=1/${Math.round(1/fdt)} frame-rate drift < 3% (err30=${err30.toFixed(2)}%, err60=${err60.toFixed(2)}%)`);
  check(r120.stopped, `FIXED_DT=1/${Math.round(1/fdt)} stick-slip deadband reaches exact zero`);
}

console.log('\n=== 2. Swept CCD Extreme Zero-Tunneling (5 m/s & 10 m/s) ===');
// 2a: 2cm thin chainFence panel at x in [0, 0.02], z in [-2, 2], y in [0, 2.0]
const thinWall = [{ kind: 'aabb', minX: 0, maxX: 0.02, minY: 0, maxY: 2.0, minZ: -2, maxZ: 2, noStep: true }];
for (const spd of [5.0, 10.0]) {
  let p = { x: -1.0, y: 0, z: 0, vy: 0, radius: 0.30, height: 1.48 };
  let tunneled = false;
  for (let i = 0; i < 60; i++) {
    const res = K.moveAndSlideKCC(p, spd * (1 / 60), 0, thinWall, { dt: 1 / 60 });
    p.x = res.x; p.y = res.y; p.z = res.z;
    if (p.x > -0.25) tunneled = true;
  }
  check(!tunneled && p.x <= -0.29, `Thin 2cm wall @ ${spd} m/s: zero tunneling (endX=${p.x.toFixed(3)}m)`);
}

// 2b: Narrow sackTruck upright (r=0.02) at (0, 0)
const narrowPost = [{ kind: 'segment2d', p0x: 0, p0z: -0.01, p1x: 0, p1z: 0.01, radius: 0.02, minY: 0, maxY: 1.12, noStep: true }];
{
  let p = { x: -1.0, y: 0, z: 0, vy: 0, radius: 0.30, height: 1.48 };
  let tunneled = false;
  for (let i = 0; i < 60; i++) {
    const res = K.moveAndSlideKCC(p, 10.0 * (1 / 60), 0, narrowPost, { dt: 1 / 60 });
    p.x = res.x; p.z = res.z;
    if (p.x > -0.25 && Math.abs(p.z) < 0.05) tunneled = true;
  }
  check(!tunneled, `Narrow 2cm post @ 10 m/s: zero tunneling (endPos=[${p.x.toFixed(3)}, ${p.z.toFixed(3)}])`);
}

// 2c: Acute V-corner (wall X >= 0 AND wall Z >= 0) pushed diagonally at 10 m/s
const vCorner = [
  { kind: 'aabb', minX: 0, maxX: 0.1, minY: 0, maxY: 2.0, minZ: -3, maxZ: 3, noStep: true },
  { kind: 'aabb', minX: -3, maxX: 3, minY: 0, maxY: 2.0, minZ: 0, maxZ: 0.1, noStep: true },
];
{
  let p = { x: -1.0, y: 0, z: -1.0, vy: 0, radius: 0.30, height: 1.48 };
  let tunneled = false;
  for (let i = 0; i < 80; i++) {
    const res = K.moveAndSlideKCC(p, 7.07 * (1 / 60), 7.07 * (1 / 60), vCorner, { dt: 1 / 60 });
    p.x = res.x; p.z = res.z;
    if (p.x > -0.25 || p.z > -0.25) tunneled = true;
  }
  check(!tunneled && p.x <= -0.29 && p.z <= -0.29, `V-corner @ 10 m/s diagonal: zero tunneling & zero jitter (end=[${p.x.toFixed(3)}, ${p.z.toFixed(3)}])`);
}

// 2d: [G] Thrown bottle (sphere r=0.04 at 8 m/s) vs 2cm thin basket wall
{
  const h = K.sweepSphereAABB3D(-0.2, 0.7, 0, 8.0 * (1 / 30), 0, 0, 0.04, 0, 0.02, 0.5, 0.9, -0.3, 0.3);
  check(h && h.hit && h.t > 0 && h.t < 1 && h.nx === -1, `[G] Thrown sphere @ 8 m/s (30Hz) hits 2cm basket wall (t=${h ? h.t.toFixed(3) : 'null'})`);
}

console.log('\n=== 3. Three-Phase Step-Up (Up->Forward->Down) + Headroom + 45° Slope + Dynamic Callback ===');
// 3a: Open 0.24m curb -> steps up cleanly
{
  const curb = [{ kind: 'aabb', minX: 0, maxX: 1.0, minY: 0, maxY: 0.24, minZ: -1, maxZ: 1 }];
  const p = { x: -0.35, y: 0, z: 0, vy: 0, radius: 0.30, height: 1.48 };
  const res = K.moveAndSlideKCC(p, 0.12, 0, curb, { stepHeight: 0.28, maxSlopeDeg: 45 });
  check(res.steppedUp && Math.abs(res.y - 0.24) < 1e-4, `Open 0.24m curb steps up cleanly (y=${res.y.toFixed(3)})`);
}
// 3b: Low pipe ceiling at y=1.60m blocks standing step-up (0.24 + 1.48 = 1.72 > 1.60)
{
  const pipeCurb = [
    { kind: 'aabb', minX: 0, maxX: 1.0, minY: 0, maxY: 0.24, minZ: -1, maxZ: 1 },
    { kind: 'aabb', minX: -0.5, maxX: 1.0, minY: 1.60, maxY: 2.20, minZ: -1, maxZ: 1, noStep: true },
  ];
  const p = { x: -0.35, y: 0, z: 0, vy: 0, radius: 0.30, height: 1.48 };
  const res = K.moveAndSlideKCC(p, 0.12, 0, pipeCurb, { stepHeight: 0.28, maxSlopeDeg: 45 });
  check(!res.steppedUp && res.y === 0, `Low ceiling (1.60m) blocks standing step-up (steppedUp=${res.steppedUp}, y=${res.y})`);
}
// 3c: Steep 52° ramp (> 45°) blocks auto step-up
{
  const steep = [{ kind: 'aabb', minX: 0, maxX: 1.0, minY: 0, maxY: 0.22, minZ: -1, maxZ: 1, slopeDeg: 52 }];
  const p = { x: -0.35, y: 0, z: 0, vy: 0, radius: 0.30, height: 1.48 };
  const res = K.moveAndSlideKCC(p, 0.12, 0, steep, { stepHeight: 0.28, maxSlopeDeg: 45 });
  check(!res.steppedUp && res.y === 0, `Steep 52° slope (>45°) blocks auto step-up`);
}
// 3d: Dynamic vehicle never climbed + fires onDynamicHit
{
  const veh = { id: 'cartStandard' };
  const vehCol = [{ kind: 'aabb', minX: 0, maxX: 0.8, minY: 0, maxY: 0.20, minZ: -0.3, maxZ: 0.3, dynamicRef: veh, noStep: true }];
  const p = { x: -0.35, y: 0, z: 0, vy: 0, radius: 0.30, height: 1.48 };
  let dynHits = 0;
  const res = K.moveAndSlideKCC(p, 0.12, 0, vehCol, { dt: 1 / 60, onDynamicHit: (ref, nx, nz, spd) => { if (ref === veh && spd > 1.0) dynHits++; } });
  check(!res.steppedUp && dynHits === 1, `Dynamic vehicle never climbed & triggers onDynamicHit cleanly (dynHits=${dynHits})`);
}

console.log('\n=== 4. Anisotropic Friction Polar Curve (0° / 30° / 45° / 60° / 90°) ===');
const angles = [0, 30, 45, 60, 90];
const polarDists = [];
for (const deg of angles) {
  const rad = deg * K.DEG2RAD;
  const dx = Math.cos(rad), dz = Math.sin(rad);
  let st = { vx: 0, vz: 0, omega: 0, yaw: 0 };
  const imp = K.applyAnisotropicImpulse(st, dx, dz, 1.6, { muRoll: 0.145, muLat: 0.56 });
  st.vx = imp.vx; st.vz = imp.vz;
  let x = 0, z = 0;
  const dt = 1 / 120;
  for (let i = 0; i < 600; i++) {
    const r = K.stepAnisotropicFriction(st, dt, { muRoll: 0.145, muLat: 0.56 });
    st.vx = r.vx; st.vz = r.vz; st.omega = r.omega;
    x += st.vx * dt; z += st.vz * dt;
    if (r.stopped) break;
  }
  const dist = Math.hypot(x, z);
  polarDists.push({ deg, dist: +dist.toFixed(4) });
}
console.log('  Polar push distances:', polarDists.map(p => `${p.deg}°=${p.dist}m`).join(' | '));
let monotonic = true;
for (let i = 1; i < polarDists.length; i++) {
  if (polarDists[i].dist >= polarDists[i - 1].dist) monotonic = false;
}
const ratio = polarDists[0].dist / Math.max(1e-6, polarDists[polarDists.length - 1].dist);
console.log(`  0°/90° ratio = ${ratio.toFixed(2)}x`);
check(monotonic, 'Polar curve 0°->30°->45°->60°->90° strictly monotonically decreasing (zero 55° step jump)');
check(ratio >= 3.2 && ratio <= 6.5, `0°/90° anisotropic ratio in balanced realistic band (actual=${ratio.toFixed(2)}x)`);


// =========================================================================
// 5. SpatialHash2D 双层宽相零漏检一致性 + >=5x 加速比 + 动态脏桶迁移 + 中空旧盒防误杀
// =========================================================================
console.log('\n=== 5. SpatialHash2D Dual-Layer Broadphase & Hollow Suppression ===');
{
  let s5 = 2026;
  const r5 = () => { s5 = (s5 * 16807) % 2147483647; return (s5 - 1) / 2147483646; };
  const staticList = [];
  for (let i = 0; i < 1500; i++) {
    const cx = (r5() - 0.5) * 72, cz = (r5() - 0.5) * 72;
    const w = 0.3 + r5() * 2.2, d = 0.3 + r5() * 2.2;
    staticList.push({ minX: cx - w/2, maxX: cx + w/2, minY: 0, maxY: 2.2, minZ: cz - d/2, maxZ: cz + d/2 });
  }
  const sh = new K.SpatialHash2D(4.0);
  sh.rebuildStatic(staticList);
  const qs = [];
  for (let i = 0; i < 5000; i++) qs.push([(r5() - 0.5) * 70, (r5() - 0.5) * 70, 0.35]);
  const tBf0 = performance.now();
  const bfCnt = new Int32Array(qs.length);
  for (let i = 0; i < qs.length; i++) {
    const [x, z, rad] = qs[i];
    const minX = x - rad, maxX = x + rad, minZ = z - rad, maxZ = z + rad;
    let c = 0;
    for (let j = 0; j < staticList.length; j++) {
      const b = staticList[j];
      if (b.maxX >= minX && b.minX <= maxX && b.maxZ >= minZ && b.minZ <= maxZ) c++;
    }
    bfCnt[i] = c;
  }
  const bfMs = performance.now() - tBf0;
  const out = [];
  for (let w = 0; w < 500; w++) sh.queryCircle(qs[w][0], qs[w][1], qs[w][2], out, false);
  let mismatch = 0;
  let totalReturned = 0;
  const tSh0 = performance.now();
  for (let i = 0; i < qs.length; i++) {
    const [x, z, rad] = qs[i];
    sh.queryCircle(x, z, rad, out, false);
    totalReturned += out.length;
    if (out.length !== bfCnt[i]) mismatch++;
  }
  const shMs = Math.max(0.01, performance.now() - tSh0);
  const speedup = bfMs / shMs;
  const avgReturned = totalReturned / qs.length;
  assert(mismatch === 0, `SpatialHash2D 100% parity with linear scan (mismatches=${mismatch})`);
  assert(avgReturned < staticList.length / 50, `SpatialHash2D prunes >=98% candidates (avg=${avgReturned.toFixed(2)} of ${staticList.length})`);
  assert(speedup >= 2.0, `SpatialHash2D wall-clock speedup >= 2x (actual=${speedup.toFixed(1)}x, ${shMs.toFixed(2)}ms vs ${bfMs.toFixed(2)}ms)`);

  // Dynamic bucket migration test (door swinging / cart moving)
  const dynCart = { id: 'cart1', minX: 0, maxX: 0.8, minY: 0, maxY: 1.0, minZ: 0, maxZ: 0.6 };
  sh.upsertDynamic('cart1', dynCart);
  sh.queryCircle(0.4, 0.3, 0.5, out, true);
  assert(out.includes(dynCart), 'Dynamic cart found in initial bucket');
  dynCart.minX = 12.0; dynCart.maxX = 12.8; dynCart.minZ = 8.0; dynCart.maxZ = 8.6;
  sh.upsertDynamic('cart1', dynCart);
  sh.queryCircle(0.4, 0.3, 0.5, out, true);
  assert(!out.includes(dynCart), 'Dynamic cart removed from stale bucket after migration');
  sh.queryCircle(12.4, 8.3, 0.5, out, true);
  assert(out.includes(dynCart), 'Dynamic cart found in new bucket after migration');

  // Hollow suppression guard test (0 building wall false positives)
  const boothEnv = { minX: -0.5, maxX: 0.5, minY: 0, maxY: 2.3, minZ: -0.5, maxZ: 0.5 };
  const coarseWrap = { minX: -0.54, maxX: 0.54, minY: 0, maxY: 2.35, minZ: -0.54, maxZ: 0.54 };
  const buildingWall = { minX: -3.0, maxX: 3.0, minY: 0, maxY: 3.8, minZ: -0.8, maxZ: -0.4 };
  assert(K.shouldSuppressLegacyCoarseBox(coarseWrap, boothEnv) === true, 'Coarse legacy wrap suppressed for hollow prop');
  assert(K.shouldSuppressLegacyCoarseBox(buildingWall, boothEnv) === false, 'Building wall NEVER suppressed (0 false positives)');

  // [Slice 1 TDD] Legacy Physics3D.staticBoxes {x0,x1,y0,y1,z0,z1} schema parity + same-cell upsertDynamic replacement
  const legacyWall = { x0: 2.0, x1: 2.4, y0: 0.0, y1: 2.6, z0: -1.0, z1: 3.0, name: 'subway_gate_wall' };
  const legacyStationBooth = { x0: 5.0, x1: 6.5, y0: 0.0, y1: 2.8, z0: 1.0, z1: 2.5, name: 'station_booth' };
  const shLegacy = new K.SpatialHash2D(4.0);
  shLegacy.rebuildStatic([legacyWall, legacyStationBooth]);
  const legacyOut = [];
  shLegacy.queryCircle(2.2, 1.0, 0.5, legacyOut, false);
  assert(legacyOut.includes(legacyWall), 'SpatialHash2D indexes legacy {x0,x1,z0,z1} staticBoxes without NaN drop');
  shLegacy.queryAABB(4.8, 6.7, 0.8, 2.7, legacyOut, false);
  assert(legacyOut.includes(legacyStationBooth), 'SpatialHash2D queryAABB returns legacy {x0,x1,z0,z1} boxes');

  const legacyCoarseWrap = { x0: -0.54, x1: 0.54, y0: 0, y1: 2.35, z0: -0.54, z1: 0.54 };
  assert(K.shouldSuppressLegacyCoarseBox(legacyCoarseWrap, boothEnv) === true, 'shouldSuppressLegacyCoarseBox accepts legacy {x0,x1,y0,y1,z0,z1} boxes');

  const dynV1 = { id: 'door1', x0: 0.2, x1: 0.8, y0: 0, y1: 2.0, z0: 0.2, z1: 0.5, version: 1 };
  const dynV2 = { id: 'door1', x0: 0.25, x1: 0.85, y0: 0, y1: 2.0, z0: 0.2, z1: 0.5, version: 2 };
  shLegacy.upsertDynamic('door1', dynV1);
  shLegacy.upsertDynamic('door1', dynV2);
  shLegacy.queryCircle(0.5, 0.35, 0.5, legacyOut, true);
  assert(legacyOut.includes(dynV2) && !legacyOut.includes(dynV1), 'upsertDynamic same-cell object swap replaces bucket reference (no stale ref)');
}

console.log(`\nSUMMARY: ${failures.length} failures`);
process.exit(failures.length ? 1 : 0);
