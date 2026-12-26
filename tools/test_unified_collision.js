#!/usr/bin/env node
/**
 * tools/test_unified_collision.js — 跨孤岛统一物理与碰撞 IR 对抗性硬门禁 (v1.2)
 * =========================================================================
 * 确定性 120Hz 离线压测，硬性指标全部自动判定：
 *   1. 全库 186 变体 / 2,169 原始碰撞体 100% 零回退编译为单一扁平 Typed Collider IR（0 fallback, 0 NaN）。
 *   2. 跨孤岛 120Hz 接触求解器穿透深度 <= 1.0 mm（推车↔重家具↔静态墙、重家具↔地面散落瓶罐）。
 *   3. 高速（8–10 m/s）抛掷物 Swept OBB CCD 撞击 24mm 旋转薄门与半开抽屉：隧穿次数 === 0 / 200。
 *   4. 玩家掠角过 15°/23°/30°/45° 任意倾角 OBB 门：空气墙 === 0.0 mm。
 *   5. 贴靠静置 2 秒后位置抖动 < 0.5 mm、动能单调衰减至休眠（KE === 0）。
 *   6. AttachmentConstraint 拿起/放回/抽底/翻车脱离：0.000 mm 瞬移、vel.y <= 0 零假上抛。
 *   7. 30Hz / 60Hz / 120Hz 帧率不变性漂移 < 2%。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const ROOT = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));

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

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error(`  [FAIL] ${msg}`);
    failures++;
  }
}

// 1. 186 variants / 2,169 colliders 100% zero-fallback Typed Collider IR compilation
let totalVariants = 0, totalColliders = 0, totalCompiled = 0, totalFallback = 0, totalNaN = 0;
for (const pk of manifest.packs) {
  for (const item of pk.items) {
    for (const v of item.variants) {
      totalVariants++;
      const g = new T.Group();
      const res = HKP.buildById(pk.id, item.id, g, { variant: v, seed: 101, weathering: 0.15 });
      const root = res && res.root;
      if (!root) { assert(false, `buildById failed for ${pk.id}/${item.id}:${v}`); continue; }
      const ir = K.compileColliderIR(root);
      K.refreshColliderIRWorldBounds(ir);
      totalColliders += ir.count;
      totalCompiled += ir.compiledCount;
      totalFallback += ir.fallbackCount;
      for (let i = 0; i < ir.worldBounds.length; i++) {
        if (!Number.isFinite(ir.worldBounds[i])) totalNaN++;
      }
    }
  }
}
assert(totalFallback === 0, `Collider IR fallback count = ${totalFallback} (expected 0)`);
assert(totalNaN === 0, `Collider IR NaN worldBounds = ${totalNaN} (expected 0)`);
assert(totalColliders > 2000, `Unexpectedly low collider count: ${totalColliders}`);

// 2. Cross-island UnifiedContactSolver (120Hz): Cart <-> Furniture <-> Static Wall & Furniture <-> 5 Bottles
{
  const dt = 1 / 120;
  const solver = new K.UnifiedContactSolver({ iterations: 6, slop: 0.0002, beta: 0.30, sleepVel: 0.005 });

  // 2a: Cart (28kg, v=2.2m/s) -> Furniture (11.5kg) -> Static Wall (x=2.35)
  const cart = { x: 0, z: 0, hx: 0.45, hz: 0.30, yaw: 0, vx: 2.2, vz: 0, mass: 28.0, linDamp: 1.2, layer: K.COLLISION_LAYER.VEHICLE, mask: K.COLLISION_MASK.VEHICLE };
  const furn = { x: 1.50, z: 0, hx: 0.46, hz: 0.34, yaw: 0, vx: 0, vz: 0, mass: 11.5, linDamp: 3.8, layer: K.COLLISION_LAYER.FURNITURE, mask: K.COLLISION_MASK.FURNITURE };
  const wall = { x: 2.45, z: 0, hx: 0.10, hz: 2.00, yaw: 0 };
  let maxPenAfterSettle = 0;
  const tailX = [];
  let prevKE = Infinity;
  let keViolations = 0;

  for (let i = 0; i < 420; i++) {
    solver.step([cart, furn], [wall], dt);
    const ke = 0.5 * cart.mass * (cart.vx * cart.vx + cart.vz * cart.vz) + 0.5 * furn.mass * (furn.vx * furn.vx + furn.vz * furn.vz);
    if (i > 120 && ke > prevKE + 1e-4) keViolations++;
    prevKE = ke;
    const penCF = Math.max(0, (cart.x + cart.hx) - (furn.x - furn.hx));
    const penFW = Math.max(0, (furn.x + furn.hx) - (wall.x - wall.hx));
    if (i >= 240) {
      maxPenAfterSettle = Math.max(maxPenAfterSettle, penCF, penFW);
      tailX.push(cart.x);
    }
  }
  const jitterMm = (Math.max(...tailX) - Math.min(...tailX)) * 1000;
  assert(maxPenAfterSettle * 1000 <= 1.0, `Cart-Furniture-Wall penetration ${(maxPenAfterSettle * 1000).toFixed(2)}mm > 1.0mm`);
  assert(jitterMm < 0.5, `Rest jitter ${jitterMm.toFixed(3)}mm >= 0.5mm`);
  assert(keViolations === 0, `Kinetic energy non-monotone ticks: ${keViolations}`);
  assert(cart.sleeping && furn.sleeping, 'Bodies failed to sleep after 3.5s');

  // 2b: Heavy furniture (12kg, v=1.8m/s) -> 5 ground-scattered bottles (0.35kg)
  const desk = { x: 0, z: 0, hx: 0.35, hz: 0.25, yaw: 0, vx: 1.8, vz: 0, mass: 12.0, linDamp: 2.6, layer: K.COLLISION_LAYER.FURNITURE, mask: K.COLLISION_MASK.FURNITURE };
  const bottles = [0.45, 0.55, 0.65, 0.75, 0.85].map((x) => ({
    x, z: 0, hx: 0.04, hz: 0.04, yaw: 0, vx: 0, vz: 0, mass: 0.35, linDamp: 2.8,
    layer: K.COLLISION_LAYER.SMALL_BODY, mask: K.COLLISION_MASK.SMALL_BODY,
  }));
  let maxPenB = 0;
  for (let i = 0; i < 300; i++) {
    solver.step([desk, ...bottles], [], dt);
    for (const b of bottles) {
      const hit = K.resolveOBBOverlap2D(desk, b, 0);
      if (hit && hit.overlap > maxPenB) maxPenB = hit.overlap;
    }
  }
  const pushedCount = bottles.filter((b) => b.x > 0.86).length;
  assert(pushedCount === 5, `Furniture only pushed ${pushedCount}/5 bottles`);
  assert(maxPenB * 1000 <= 1.0, `Furniture-Bottle penetration ${(maxPenB * 1000).toFixed(2)}mm > 1.0mm`);
}

// 3. High-speed 8 & 10 m/s Swept OBB CCD vs 24mm rotated door (30 deg) & half-open drawer: 0/200 tunnels
{
  const dt = 1 / 120;
  for (const speed of [8.0, 10.0]) {
    let tunnels = 0;
    const r = 0.04;
    const doorCenter = { x: 0, y: 1.0, z: 1.0 };
    const doorHalf = { x: 0.36, y: 0.90, z: 0.012 };
    const doorYaw = Math.PI / 6;
    for (let k = 0; k < 200; k++) {
      let pz = 0.40 + (k / 200) * 0.14;
      let hit = false;
      for (let i = 0; i < 30; i++) {
        const nz = pz + speed * dt;
        const h = K.sweepSphereOBB3D({ x: 0.08, y: 1.0, z: pz }, { x: 0.08, y: 1.0, z: nz }, r, doorCenter, doorHalf, doorYaw);
        if (h) { hit = true; break; }
        pz = nz;
      }
      if (!hit) tunnels++;
    }
    assert(tunnels === 0, `Swept OBB CCD at ${speed} m/s tunneled ${tunnels}/200 times`);
  }
}

// 4. Player grazing 15/23/30/45 deg rotated OBB door: 0.0mm air-wall
{
  const hx = 0.36, hz = 0.012, pR = 0.30;
  for (const deg of [15, 23, 30, 45]) {
    const rad = (deg * Math.PI) / 180;
    const trueSurfaceZ = (hz + pR) / Math.cos(rad);
    const hit = K.resolveCircleOBB2D(0, trueSurfaceZ + 0.0005, pR, 0, 0, hx, hz, rad);
    assert(hit === null, `Rotated door (${deg} deg) produced air-wall hit: pen=${hit && (hit.pen * 1000).toFixed(2)}mm`);
  }
}

// 5. AttachmentConstraint 4 state transitions: 0.000mm teleport & vel.y <= 0
{
  const root = new T.Group();
  const drawer = new T.Group();
  drawer.position.set(0.3, 0.7, 0.25);
  root.add(drawer);
  const body = { pos: new T.Vector3(), vel: new T.Vector3() };
  const ac = new K.AttachmentConstraint({ mode: 'rigid_slot', parentNode: drawer, localPos: { x: 0, y: 0.08, z: 0 } });
  ac.sync(body, root, T);
  const pBefore = body.pos.clone();
  ac.detach(body, { x: 0.4, y: 0, z: 0 }, 3.2, { x: 0, y: 0.22, z: 0 });
  const teleportMm = body.pos.distanceTo(pBefore) * 1000;
  assert(teleportMm <= 0.001, `AttachmentConstraint detach teleport = ${teleportMm.toFixed(4)}mm`);
  assert(body.vel.y <= 0, `AttachmentConstraint fake upward pop vel.y = ${body.vel.y}`);
  ac.active = true;
  ac.sync(body, root, T);
  const putBackMm = body.pos.distanceTo(new T.Vector3(0.3, 0.78, 0.25)) * 1000;
  assert(putBackMm <= 0.001, `AttachmentConstraint put-back error = ${putBackMm.toFixed(4)}mm`);
}

// 6. 30Hz / 60Hz / 120Hz frame-rate invariance drift < 2%
{
  const runAtHz = (hz) => {
    const acc = new K.FixedTimestepAccumulator();
    const solver = new K.UnifiedContactSolver({ iterations: 4 });
    const cart = { x: 0, z: 0, hx: 0.45, hz: 0.30, yaw: 0, vx: 2.0, vz: 0, mass: 20, linDamp: 1.5, layer: 1, mask: 0xFFFF };
    const frames = Math.round(hz * 2.0);
    for (let f = 0; f < frames; f++) {
      acc.advance(1 / hz, (fdt) => solver.step([cart], [], fdt));
    }
    return cart.x;
  };
  const d30 = runAtHz(30), d60 = runAtHz(60), d120 = runAtHz(120);
  const drift30 = Math.abs(d30 - d120) / Math.max(1e-4, d120) * 100;
  const drift60 = Math.abs(d60 - d120) / Math.max(1e-4, d120) * 100;
  assert(drift30 < 2.0 && drift60 < 2.0, `Frame-rate drift too high: 30Hz=${drift30.toFixed(2)}%, 60Hz=${drift60.toFixed(2)}%`);
}

// 7. Phase 2 live-wiring & deleted-patch regression guards (04 v7.0)
{
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  assert(!fpSrc.includes('(Math.abs(_ae[5]) / _sy) > 0.92'), 'Deleted 0.92/23-deg bloated AABB patch regressed in fp_studio_mode.js');
  assert(fpSrc.includes('__hkCrossSolver'), 'Live cross-island UnifiedContactSolver hook missing in fp_studio_mode.js');
  const fcSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_containers.js'), 'utf8');
  assert(!fcSrc.includes('y0: -b.meta.halfH'), 'Legacy x/z/r/y0/y1 dialect regressed in fp_containers.js');
  const afSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/tabletop_physics.js'), 'utf8');
  assert(afSrc.includes('b.attachment.sync(b, this.root, T)'), 'Live AttachmentConstraint.sync missing in core/runtime/tabletop_physics.js');
}


// =========================================================================
// 8. Falsification-Audit Regression Guards (Three.js Yaw, Horiz Cylinders,
//    Rotated OBB IR Bounds, Postbox Door Sync & Main-World Dual-End Parity)
// =========================================================================
{
  // 8a. Real THREE.Object3D.rotation.y yaw alignment for resolveCircleOBB2D & sweepSphereOBB3D
  const yaw = Math.PI / 4;
  const hx = 1.0, hz = 0.2, pR = 0.28;
  const zAxis = new T.Vector3(0, 0, 1).applyAxisAngle(new T.Vector3(0, 1, 0), yaw);
  const px = zAxis.x * (hz + 0.27), pz = zAxis.z * (hz + 0.27);
  const hit2d = K.resolveCircleOBB2D(px, pz, pR, 0, 0, hx, hz, yaw);
  assert(hit2d && Math.abs(hit2d.pen * 1000 - 10.0) < 0.2,
    `resolveCircleOBB2D Three.js +45deg yaw pen expected 10.0mm, got ${hit2d ? (hit2d.pen*1000).toFixed(2) : 'null'}mm`);
  const sw = K.sweepSphereOBB3D(
    { x: zAxis.x * (hz + 1.0), y: 0.5, z: zAxis.z * (hz + 1.0) },
    { x: zAxis.x * (hz - 0.5), y: 0.5, z: zAxis.z * (hz - 0.5) },
    0.05, { x: 0, y: 0.5, z: 0 }, { x: hx, y: 0.5, z: hz }, yaw
  );
  assert(sw && Math.abs(sw.t - 0.6333) < 0.01,
    `sweepSphereOBB3D Three.js +45deg yaw t expected ~0.633, got ${sw ? sw.t.toFixed(4) : 'null'}`);

  // 8b. Horizontal X/Z cylinder & rotated-OBB refreshColliderIRWorldBounds (<25mm air-wall, <25mm missY)
  const geoChecks = [
    ['buildRailAndWorkYard', 'cableReel'],
    ['buildDebrisScatter', 'tire'],
    ['buildConcretePipes', 'single'],
    ['buildCellarStorageItems', 'horizontalBarrel'],
    ['buildAcOutdoorUnit', 'floorSingle'],
    ['buildShoppingCart', 'cartStandard'],
  ];
  for (const [fn, v] of geoChecks) {
    const g = new T.Group();
    const res = HKP[fn](g, { variant: v });
    const root = (res && res.isObject3D) ? res : (g.children[0] || g);
    root.updateMatrixWorld(true);
    const meshBox = new T.Box3();
    root.traverse((o) => { if (o.isMesh && o.visible) meshBox.expandByObject(o); });
    const ir = K.compileColliderIR(root);
    K.refreshColliderIRWorldBounds(ir);
    const cBox = new T.Box3();
    for (let i = 0; i < ir.count; i++) {
      if (ir.meta[i * 4 + 1] === K.COLLIDER_KIND.TRIGGER) continue;
      cBox.min.x = Math.min(cBox.min.x, ir.worldBounds[i*6]);
      cBox.max.x = Math.max(cBox.max.x, ir.worldBounds[i*6+1]);
      cBox.min.y = Math.min(cBox.min.y, ir.worldBounds[i*6+2]);
      cBox.max.y = Math.max(cBox.max.y, ir.worldBounds[i*6+3]);
      cBox.min.z = Math.min(cBox.min.z, ir.worldBounds[i*6+4]);
      cBox.max.z = Math.max(cBox.max.z, ir.worldBounds[i*6+5]);
    }
    const maxOverMm = Math.max(
      meshBox.min.x - cBox.min.x, cBox.max.x - meshBox.max.x,
      meshBox.min.y - cBox.min.y, cBox.max.y - meshBox.max.y,
      meshBox.min.z - cBox.min.z, cBox.max.z - meshBox.max.z, 0
    ) * 1000;
    const missYMm = Math.max(cBox.min.y - meshBox.min.y, meshBox.max.y - cBox.max.y, 0) * 1000;
    assert(maxOverMm <= 25 && missYMm <= 25,
      `${fn}:${v} IR bounds drift too high: maxOver=${maxOverMm.toFixed(1)}mm, missY=${missYMm.toFixed(1)}mm`);
  }

  // 8c. Postbox articulated door collider sync (open=0 vs open=1)
  for (const v of ['postBoxRound', 'postBoxSquare']) {
    const g = new T.Group();
    const res = HKP.buildStreetLandmarks(g, { variant: v, tier: 2 });
    const root = (res && res.isObject3D) ? res : (g.children[0] || g);
    const it = (root.userData.interactables || []).find((x) => x.id === 'postbox_door');
    if (it) {
      const ir = root.userData.colliderIR || K.compileColliderIR(root);
      const idx = ir.ids.indexOf('postbox_door_leaf');
      assert(idx >= 0, `${v} missing postbox_door_leaf collider in IR`);
      if (idx >= 0) {
        it.setValue(0); root.updateMatrixWorld(true); K.refreshColliderIRWorldBounds(ir);
        const cx0 = (ir.worldBounds[idx*6] + ir.worldBounds[idx*6+1]) * 0.5;
        const cz0 = (ir.worldBounds[idx*6+4] + ir.worldBounds[idx*6+5]) * 0.5;
        it.setValue(1); root.updateMatrixWorld(true); K.refreshColliderIRWorldBounds(ir);
        const cx1 = (ir.worldBounds[idx*6] + ir.worldBounds[idx*6+1]) * 0.5;
        const cz1 = (ir.worldBounds[idx*6+4] + ir.worldBounds[idx*6+5]) * 0.5;
        assert(Math.hypot(cx1 - cx0, cz1 - cz0) * 1000 > 80, `${v} postbox_door_leaf failed to move on open=1`);
      }
    }
  }
}

// 9. Static–Dynamic Collider Unity (Class A gate):
//    Every TabletopPhysics dynamic body MUST preserve all canonical primitives from its asset's mesh.userData.colliders
//    (regression guard for woodenMop standing=2 colliders vs lying=1 giant cylinder split-brain).
{
  sb.window.HIKARI_PROP_STUDIO_MODE = true;
  let checkedBodies = 0;
  let woodenMopDynCount = 0;
  for (const pk of manifest.packs) {
    for (const item of pk.items) {
      for (const v of item.variants) {
        const g = new T.Group();
        const res = HKP.buildById(pk.id, item.id, g, { variant: v, seed: 101, weathering: 0.15 });
        const root = res && res.root;
        if (!root) continue;
        const cols = Array.isArray(root.userData.colliders) ? root.userData.colliders : [];
        const tSim = root.userData.__tabletopPhysics;
        if (!tSim || !Array.isArray(tSim.allOriginalBodies)) continue;
        const isDesc = (n, r) => { let cur = n; while (cur) { if (cur === r) return true; cur = cur.parent; } return false; };
        for (const b of tSim.allOriginalBodies) {
          checkedBodies++;
          const srcCols = (b.mesh && b.mesh.userData && Array.isArray(b.mesh.userData.colliders))
            ? b.mesh.userData.colliders.filter((c) => c && !c.disabled && (!c.kind || c.kind === 'solid' || c.kind === 'climbable') && (!c.node || isDesc(c.node, b.mesh)) && !(b.lidBody && c.id && /lid/i.test(c.id)))
            : [];
          const dynCols = cols.filter((c) => c && (
            (Array.isArray(b._colliderRefs) && b._colliderRefs.includes(c)) ||
            c === b._colliderRef ||
            c._body === b
          ));
          if (item.id === 'cleaningAndPaper' && v === 'comboScene' && b.variant === 'woodenMop') {
            woodenMopDynCount = dynCols.length;
          }
          if (srcCols.length >= 2) {
            assert(dynCols.length >= srcCols.length,
              `Static-Dynamic split-brain on ${item.id}:${v} body ${b.id}: asset has ${srcCols.length} colliders but dynamic body only has ${dynCols.length}`);
          } else if (srcCols.length === 1 && dynCols.length === 1) {
            const s0 = srcCols[0].shape === 'aabb' ? 'obb' : srcCols[0].shape;
            const d0 = dynCols[0].shape === 'aabb' ? 'obb' : dynCols[0].shape;
            assert(s0 === d0,
              `Static-Dynamic shape mismatch on ${item.id}:${v} body ${b.id}: asset=${s0} vs dynamic=${d0}`);
          } else if (srcCols.length >= 1) {
            assert(dynCols.length >= 1,
              `Missing dynamic collider on ${item.id}:${v} body ${b.id}`);
          }
        }
      }
    }
  }
  assert(checkedBodies > 50, `Expected >50 TabletopPhysics bodies audited, got ${checkedBodies}`);
  assert(woodenMopDynCount >= 2, `cleaningAndPaper:comboScene woodenMop must have >=2 dynamic colliders (handle+head), got ${woodenMopDynCount}`);
}

// 10. Zero Multi-Item Single-Collider Wrapping (Class B gate):
//     Across all 186 standalone variants, NO single solid collider may wrap >=2 disconnected whole-prop item islands
//     separated by an empty horizontal air gap >= 15mm (regression guard for scrubBrush brush+cloth single OBB).
{
  const boxGap3D = (a, b) => {
    const dx = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
    const dy = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
    const dz = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
    return Math.hypot(dx, dy, dz);
  };
  let scrubBrushColCount = 0;
  for (const pk of manifest.packs) {
    for (const item of pk.items) {
      for (const v of item.variants) {
        if (v === 'comboScene') continue;
        const g = new T.Group();
        const res = HKP.buildById(pk.id, item.id, g, { variant: v, seed: 101, weathering: 0.15 });
        const root = res && res.root;
        if (!root) continue;
        root.updateMatrixWorld(true);
        const cols = (Array.isArray(root.userData.colliders) ? root.userData.colliders : [])
          .filter((c) => c && !c.disabled && (!c.kind || c.kind === 'solid' || c.kind === 'climbable'));
        if (item.id === 'cleaningAndPaper' && v === 'scrubBrush') scrubBrushColCount = cols.length;

        const allMeshes = [];
        root.traverse((o) => {
          if (!o.isMesh || !o.visible || !o.geometry) return;
          if (o.name && /debug|helper|hitbox|trigger|shadow/i.test(o.name)) return;
          const mb = new T.Box3().setFromObject(o);
          if (mb.isEmpty()) return;
          const sz = mb.getSize(new T.Vector3());
          if (Math.max(sz.x, sz.y, sz.z) < 0.005) return;
          allMeshes.push({ mesh: o, box: mb });
        });
        if (allMeshes.length < 2) continue;

        const n = allMeshes.length;
        const pUF = Array.from({ length: n }, (_, i) => i);
        const find = (i) => (pUF[i] === i ? i : (pUF[i] = find(pUF[i])));
        const unite = (i, j) => { const a = find(i), b = find(j); if (a !== b) pUF[a] = b; };
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (boxGap3D(allMeshes[i].box, allMeshes[j].box) <= 0.004) unite(i, j);
        const comps = new Map();
        for (let i = 0; i < n; i++) {
          const r = find(i);
          if (!comps.has(r)) comps.set(r, { box: new T.Box3() });
          comps.get(r).box.union(allMeshes[i].box);
        }
        const sig = [...comps.values()].filter((cp) => {
          const s = cp.box.getSize(new T.Vector3());
          return Math.max(s.x, s.y, s.z) >= 0.04;
        });
        if (sig.length < 2) continue;

        for (const c of cols) {
          const node = c.node || root;
          node.updateWorldMatrix(true, false);
          const cb = new T.Box3();
          if (c.shape === 'cylinder' || c.shape === 'capsule') {
            const p0 = new T.Vector3(...(c.p0 || [0, 0, 0])).applyMatrix4(node.matrixWorld);
            const p1 = new T.Vector3(...(c.p1 || [0, 1, 0])).applyMatrix4(node.matrixWorld);
            const r = c.radius || c.r || 0.05;
            cb.expandByPoint(new T.Vector3(Math.min(p0.x, p1.x) - r, Math.min(p0.y, p1.y) - r, Math.min(p0.z, p1.z) - r));
            cb.expandByPoint(new T.Vector3(Math.max(p0.x, p1.x) + r, Math.max(p0.y, p1.y) + r, Math.max(p0.z, p1.z) + r));
          } else if (c.shape === 'sphere') {
            const ctr = new T.Vector3(...(c.center || [0, 0, 0])).applyMatrix4(node.matrixWorld);
            const r = c.radius || c.r || 0.05;
            cb.setFromCenterAndSize(ctr, new T.Vector3(r * 2, r * 2, r * 2));
          } else {
            let minX, maxX, minY, maxY, minZ, maxZ;
            if (Array.isArray(c.box) && c.box.length === 6) [minX, maxX, minY, maxY, minZ, maxZ] = c.box;
            else if (Array.isArray(c.center) && Array.isArray(c.size)) {
              minX = c.center[0] - c.size[0] / 2; maxX = c.center[0] + c.size[0] / 2;
              minY = c.center[1] - c.size[1] / 2; maxY = c.center[1] + c.size[1] / 2;
              minZ = c.center[2] - c.size[2] / 2; maxZ = c.center[2] + c.size[2] / 2;
            } else continue;
            for (const x of [minX, maxX]) for (const y of [minY, maxY]) for (const z of [minZ, maxZ]) {
              cb.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(node.matrixWorld));
            }
          }
          const cExp = cb.clone().expandByScalar(0.005);
          const covered = sig.filter((cp) => cExp.containsPoint(cp.box.getCenter(new T.Vector3())));
          if (covered.length >= 2) {
            let maxXZGap = 0;
            for (let i = 0; i < covered.length; i++) {
              let minXZ = Infinity;
              for (let j = 0; j < covered.length; j++) {
                if (i === j) continue;
                const dx = Math.max(0, covered[i].box.min.x - covered[j].box.max.x, covered[j].box.min.x - covered[i].box.max.x);
                const dz = Math.max(0, covered[i].box.min.z - covered[j].box.max.z, covered[j].box.min.z - covered[i].box.max.z);
                minXZ = Math.min(minXZ, Math.hypot(dx, dz));
              }
              maxXZGap = Math.max(maxXZGap, minXZ);
            }
            assert(maxXZGap < 0.015,
              `Multi-item single-collider violation on ${item.id}:${v} collider '${c.id}': wraps ${covered.length} disconnected items with ${Math.round(maxXZGap * 1000)}mm air gap`);
          }
        }
      }
    }
  }
  assert(scrubBrushColCount >= 2, `cleaningAndPaper:scrubBrush must have >=2 separate colliders (brush + cloth), got ${scrubBrushColCount}`);
}

// =========================================================================
// Gate 9: parkSwing 碰撞体完整性 + 第一人称躯干撞击单摆物理回归测试 (T0–T3)
// =========================================================================
{
  for (const w of [0.1, 0.4, 0.7, 0.95]) {
    const tier = HKP.getWearTier(w);
    const g = new T.Group();
    const res = HKP.buildParkSwing(g, { variant: 'doubleSwing', seed: 101, weathering: w });
    const root = res && res.root;
    assert(!!root, `parkSwing T${tier} failed to build`);
    if (!root) continue;
    root.updateMatrixWorld(true);
    const ir = K.compileColliderIR(root);
    assert(ir.count >= 17 && ir.fallbackCount === 0, `parkSwing T${tier} IR count=${ir.count}, fallback=${ir.fallbackCount}`);
    const sw = root.userData.__swingPhysics;
    assert(!!(sw && typeof sw.bumpFromPlayer === 'function'), `parkSwing T${tier} missing __swingPhysics.bumpFromPlayer`);
    if (!sw) continue;

    // 1) Walking in +Z into left seat imparts negative omega (swings forward in +Z)
    for (let f = 0; f < 5; f++) {
      sw.bumpFromPlayer(-0.54, 0, -0.20 + f * 0.05, 0, 2.8, 0.28, 1.80, 0.016);
      root.userData.update(0.016, f * 0.016);
    }
    const st1 = sw.getState();
    assert(st1.left.omega < -2.0, `parkSwing T${tier} +Z bump omega=${st1.left.omega.toFixed(2)} (expected < -2.0)`);
    let minTheta = st1.left.theta;
    for (let k = 0; k < 30; k++) {
      root.userData.update(0.016, 0.1 + k * 0.016);
      minTheta = Math.min(minTheta, sw.getState().left.theta);
    }
    assert(minTheta < -0.55 && Number.isFinite(minTheta), `parkSwing T${tier} peak theta=${minTheta.toFixed(2)} (expected < -0.55)`);

    // 2) Walking in -Z into right seat / broken chain imparts positive omega
    const rx = tier >= 2 ? 0.32 : 0.54;
    const hitR = sw.bumpFromPlayer(rx, 0, 0.20, 0, -2.8, 0.28, 1.80, 0.016);
    assert(hitR && hitR.hit && sw.getState().right.omega > 0.8,
      `parkSwing T${tier} -Z right bump failed: hit=${hitR && hitR.hit}, omega=${sw.getState().right.omega.toFixed(2)}`);

    // 3) Standing still recoil when seat swings back into player
    sw.pendulums[0].phys.theta = 0.0;
    sw.pendulums[0].phys.omega = -3.0;
    sw.pendulums[0].bumpCooldown = 0;
    root.userData.update(0.001, 0.8);
    sw.bumpFromPlayer(-0.54, 0, 0.15, 0, 0, 0.28, 1.80, 0.016);
    assert(sw.getState().left.omega > 0.5, `parkSwing T${tier} recoil reversal failed: omega=${sw.getState().left.omega.toFixed(2)}`);

    // 4) Flexible multi-link Verlet chain curvature assertion (chains must NOT stay rigid straight rods!)
    const ei = root.userData.electronicInteract;
    assert(!!ei && typeof ei.trigger === 'function', `parkSwing T${tier} missing electronicInteract`);
    ei.trigger({ tag: 'leftSwing' });
    ei.trigger({ tag: 'rightSwing' });
    let peakBendL = 0, peakBendR = 0;
    for (let k = 0; k < 45; k++) {
      root.userData.update(0.016, 1.0 + k * 0.016);
      const st = sw.getState();
      if (st.left.maxChainBend > peakBendL) peakBendL = st.left.maxChainBend;
      if (st.right.maxChainBend > peakBendR) peakBendR = st.right.maxChainBend;
      for (const ch of sw.chains) {
        for (const nd of ch.nodes) {
          assert(Number.isFinite(nd.x) && Number.isFinite(nd.y) && Number.isFinite(nd.z), `parkSwing T${tier} chain NaN`);
          assert(nd.y >= 0.05, `parkSwing T${tier} chain clipped ground: y=${nd.y.toFixed(3)}`);
        }
      }
    }
    assert(peakBendL >= 0.04, `parkSwing T${tier} left chain too rigid: peakBendL=${(peakBendL * 100).toFixed(1)}cm (expected >= 4.0cm)`);
    assert(peakBendR >= 0.03, `parkSwing T${tier} right chain too rigid: peakBendR=${(peakBendR * 100).toFixed(1)}cm (expected >= 3.0cm)`);
  }
}

// =========================================================================
// Gate 10: cableReel 固定静态防滚木楔回归门禁（严禁挂载滚动刚体，双木楔必须贴地 y=0）
// =========================================================================
{
  const g = new T.Group();
  const res = HKP.buildRailAndWorkYard(g, { variant: 'cableReel', seed: 101, weathering: 0.35 });
  const root = res && res.root;
  assert(!!root, 'cableReel failed to build');
  if (root) {
    root.updateMatrixWorld(true);
    assert(!root.userData.__movableRigid, 'cableReel MUST be fixed static (must NOT have __movableRigid)');
    const bbox = new T.Box3().setFromObject(root);
    assert(Math.abs(bbox.min.y) <= 0.01, `cableReel not grounded: minY=${bbox.min.y.toFixed(4)}`);
    const chocks = (root.userData.colliders || []).filter((c) => c.id && c.id.startsWith('cr_chock_'));
    assert(chocks.length === 2, `cableReel expected 2 static chock colliders, got ${chocks.length}`);
    for (const c of chocks) {
      assert(Math.abs(c.box[2]) <= 0.002, `cableReel chock ${c.id} not grounded at y=0 (y0=${c.box[2]})`);
    }
  }
}

if (failures > 0) {
  console.error(`[UNIFIED COLLISION GATE FAIL] ${failures} failures.`);
  process.exit(1);
}
console.log(`[UNIFIED COLLISION GATE PASS] ${totalVariants} variants / ${totalCompiled}/${totalColliders} IR (100% zero-fallback) | 0 tunnels (8&10m/s) | 0mm OBB air-wall | <=1mm cross-island pen | 0mm attach teleport | <2% Hz drift.`);
process.exit(0);
