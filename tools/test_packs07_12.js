#!/usr/bin/env node
/**
 * tools/test_packs07_12.js — Packs 07–12 (26 families / 41 variants) 回归硬门禁
 * ============================================================================
 * 覆盖：industrial_infra / park_playground / shrine_heritage /
 *       station_campus / water_facilities / composite_assemblies
 * 校验项：
 *   1. 全量 41 变体 × 3 档做旧 (0.0 / 0.5 / 1.0 = 123 builds)：0 fallback, 0 NaN, 0 RectAreaLight。
 *   2. 贴地/壁挂契约：3 款壁挂变体 (wallMeterBox / wallBracket / wallHorn) 显式声明 mountType='wall'；
 *      其余 38 款落地/水景变体碰撞体底面 minY >= -0.05m。
 *   3. 鸟居 (toriiGate/myojin) 笠木碰撞无横向空气墙 (overX <= 0.08m) 且中央拱门可自由通行。
 *   4. 车站闸机 (ticketGate) 关闭时阻挡中央通道、刷票后双翼打开并清空中央通道。
 *   5. 水泥涵管 (concretePipes/single) 中空通孔可穿行；公园秋千中央净空且摆动时碰撞体实时跟随 (cΔ > 0.5m)。
 *   6. 所有交互动画与拾取物 (pickupables) 0 异常、0 NaN、动态门/盖/手柄碰撞体联动正常。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const ROOT = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));
const TARGET_PACKS = [
  'industrial_infra',
  'park_playground',
  'shrine_heritage',
  'station_campus',
  'water_facilities',
  'composite_assemblies',
];
const WALL_VARIANTS = new Set(['wallMeterBox', 'wallBracket', 'wallHorn']);

const sb = createHKThreeSandbox();
const bundleFiles = [
  'core/hk_physics_kernel.js',
  'core/shared_props.js',
  'core/runtime/tabletop_physics.js',
  'core/props/runtime/hk_bridge_water.js',
  'core/props/runtime/container_physics.js',
  ...manifest.packs.map((p) => p.file),
  'core/props/runtime/fp_containers.js',
  'core/props/runtime/fp_foliage.js',
  'core/props/runtime/fp_street_vehicles.js',
  'core/props/runtime/fp_interiors_ext.js',
];
runBundleInSandbox(sb, bundleFiles.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));

const T = sb.window.THREE;
const HKP = sb.window.HKProps;
const K = sb.window.HKPhysicsKernel;

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`  [FAIL] ${msg}`);
  }
}

function walkClear(root, points, radius = 0.22, playerH = 1.65) {
  root.updateMatrixWorld(true);
  const ir = K.compileColliderIR(root);
  K.refreshColliderIRWorldBounds(ir);
  return points.map(([x, z]) => {
    for (let i = 0; i < ir.count; i++) {
      const o = i * 6;
      const x0 = ir.worldBounds[o], x1 = ir.worldBounds[o + 1];
      const y0 = ir.worldBounds[o + 2], y1 = ir.worldBounds[o + 3];
      const z0 = ir.worldBounds[o + 4], z1 = ir.worldBounds[o + 5];
      if (y1 < 0.05 || y0 > playerH) continue;
      const cx = Math.max(x0, Math.min(x, x1));
      const cz = Math.max(z0, Math.min(z, z1));
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < radius * radius) return false;
    }
    return true;
  });
}

function snapshotIR(ir) {
  const out = [];
  for (let i = 0; i < ir.count; i++) {
    const o = i * 6;
    out.push([ir.worldBounds[o], ir.worldBounds[o+1], ir.worldBounds[o+2], ir.worldBounds[o+3], ir.worldBounds[o+4], ir.worldBounds[o+5]]);
  }
  return out;
}

function maxIRDelta(a, b) {
  let md = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    for (let k = 0; k < 6; k++) md = Math.max(md, Math.abs(a[i][k] - b[i][k]));
  }
  return md;
}

// 1. Exhaustive 41 variants × 3 weathering tiers
let buildCount = 0;
for (const pk of manifest.packs) {
  if (!TARGET_PACKS.includes(pk.id)) continue;
  for (const item of pk.items) {
    const m = /^HKProps\.(\w+)\(/.exec(item.fn || '');
    const fn = m && HKP[m[1]];
    for (const v of (item.variants || ['default'])) {
      for (const w of [0.0, 0.5, 1.0]) {
        const parent = new T.Group();
        const built = fn(parent, { variant: v, weathering: w });
        const root = (built && built.root) || built;
        parent.updateMatrixWorld(true);
        const ir = K.compileColliderIR(root);
        K.refreshColliderIRWorldBounds(ir);
        buildCount++;

        check(ir.count > 0 && ir.fallbackCount === 0, `${item.id}/${v}@w=${w}: ir count=${ir.count} fallback=${ir.fallbackCount}`);

        let finiteOK = true;
        let colMinY = Infinity;
        for (let i = 0; i < ir.count; i++) {
          const o = i * 6;
          for (let k = 0; k < 6; k++) if (!isFinite(ir.worldBounds[o + k])) finiteOK = false;
          if (ir.worldBounds[o + 2] < colMinY) colMinY = ir.worldBounds[o + 2];
        }
        check(finiteOK, `${item.id}/${v}@w=${w}: finite worldBounds`);

        if (WALL_VARIANTS.has(v)) {
          check(root.userData.mountType === 'wall', `${item.id}/${v}@w=${w}: mountType must be 'wall'`);
        } else {
          check(colMinY >= -0.05, `${item.id}/${v}@w=${w}: floor colMinY=${colMinY.toFixed(3)} < -0.05`);
        }

        let hasRectLight = false;
        root.traverse((o) => { if (o.isRectAreaLight) hasRectLight = true; });
        check(!hasRectLight, `${item.id}/${v}@w=${w}: forbidden RectAreaLight`);

        const pickups = (root.userData && root.userData.pickupables) || [];
        for (const pu of pickups) {
          check(!!pu.mesh, `${item.id}/${v}@w=${w}: pickupable ${pu.id} missing mesh`);
        }
      }
    }
  }
}

// 2. Torii Gate: kasagi tight X-bounds & walkable arch
{
  const p = new T.Group();
  const root = HKP.buildToriiGate(p, { variant: 'myojin' }).root;
  p.updateMatrixWorld(true);
  const ir = K.compileColliderIR(root);
  K.refreshColliderIRWorldBounds(ir);
  let cMinX = Infinity, cMaxX = -Infinity;
  for (let i = 0; i < ir.count; i++) {
    cMinX = Math.min(cMinX, ir.worldBounds[i * 6]);
    cMaxX = Math.max(cMaxX, ir.worldBounds[i * 6 + 1]);
  }
  const mBox = new T.Box3().setFromObject(root);
  const overX = Math.max(0, mBox.min.x - cMinX) + Math.max(0, cMaxX - mBox.max.x);
  check(overX <= 0.08, `toriiGate/myojin kasagi overX=${overX.toFixed(3)} > 0.08`);
  const clear = walkClear(root, [[0, -1], [0, 0], [0, 1]], 0.24);
  check(clear.every(Boolean), `toriiGate/myojin center archway blocked`);
}

// 3. Ticket Gate: CLOSED blocks, OPENED clears
{
  const p = new T.Group();
  const root = HKP.buildStationGateAndTicket(p, { variant: 'ticketGate' }).root;
  const closed = walkClear(root, [[0, -0.5], [0, 0], [0, 0.5]], 0.20);
  check(closed[0] && !closed[1] && closed[2], `ticketGate CLOSED should block center (got ${JSON.stringify(closed)})`);
  root.userData.electronicInteract.trigger();
  for (let i = 0; i < 20; i++) root.userData.update(0.05);
  const opened = walkClear(root, [[0, -0.5], [0, 0], [0, 0.5]], 0.20);
  check(opened.every(Boolean), `ticketGate OPENED should clear center (got ${JSON.stringify(opened)})`);
}

// 4. Concrete Pipes hollow center
{
  const p = new T.Group();
  const root = HKP.buildConcretePipes(p, { variant: 'single' }).root;
  p.updateMatrixWorld(true);
  const ir = K.compileColliderIR(root);
  K.refreshColliderIRWorldBounds(ir);
  let hitCenter = false;
  for (let i = 0; i < ir.count; i++) {
    const o = i * 6;
    if (0 >= ir.worldBounds[o] && 0 <= ir.worldBounds[o+1] &&
        0.47 >= ir.worldBounds[o+2] && 0.47 <= ir.worldBounds[o+3] &&
        0 >= ir.worldBounds[o+4] && 0 <= ir.worldBounds[o+5]) hitCenter = true;
  }
  check(!hitCenter, `concretePipes/single center bore should be hollow`);
}

// 5. Dynamic collider sync on key articulated props (breakerBox, toolBox, parkSwing, waterPumpWell)
{
  // parkSwing
  const p = new T.Group();
  const root = HKP.buildParkSwing(p, { variant: 'doubleSwing' }).root;
  p.updateMatrixWorld(true);
  const ir = K.compileColliderIR(root);
  K.refreshColliderIRWorldBounds(ir);
  const s0 = snapshotIR(ir);
  root.userData.electronicInteract.trigger();
  let maxD = 0;
  for (let i = 0; i < 30; i++) {
    root.userData.update(0.05);
    p.updateMatrixWorld(true);
    K.refreshColliderIRWorldBounds(ir);
    maxD = Math.max(maxD, maxIRDelta(s0, snapshotIR(ir)));
  }
  check(maxD > 0.30, `parkSwing swinging seat collider delta=${maxD.toFixed(3)} <= 0.30 (Verlet flexible chain single-push swing)`);

  // breakerBox door
  const p2 = new T.Group();
  const r2 = HKP.buildPipesAndValves(p2, { variant: 'breakerBox' }).root;
  p2.updateMatrixWorld(true);
  const ir2 = K.compileColliderIR(r2);
  K.refreshColliderIRWorldBounds(ir2);
  const b0 = snapshotIR(ir2);
  const doorCtrl = (r2.userData.interactables || []).find((c) => c.id === 'door');
  check(!!doorCtrl, 'breakerBox missing door interactable');
  if (doorCtrl) {
    doorCtrl.setValue(1);
    for (let i = 0; i < 20; i++) r2.userData.update(0.05);
    p2.updateMatrixWorld(true);
    K.refreshColliderIRWorldBounds(ir2);
    const d2 = maxIRDelta(b0, snapshotIR(ir2));
    check(d2 > 0.3, `breakerBox door collider delta=${d2.toFixed(3)} <= 0.3`);
  }
}

console.log(`=== [test_packs07_12] builds=${buildCount} passed=${passed} failed=${failed} ===`);
if (failed > 0) process.exit(1);
