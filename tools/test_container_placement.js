#!/usr/bin/env node
/**
 * tools/test_container_placement.js — 柜架与储物系统几何防穿模硬门禁 (SSOT)
 * =========================================================================
 * 1. PLACEABLE_ITEM_TABLE 全部条目可无错构建，均为真单件（非多件簇），原点居中。
 * 2. 全部 8 类储物/柜架容器（workBench, shopCounter, bookshelf, libraryBookshelf,
 *    cabinet, steelRack, lockerUnit, displayShelf）在关闭/开启/抽屉拉出状态下：
 *    scale===1.0、|minY-supportTopY|<=2mm、maxY<=clearH、AABB 穿透<=1mm。
 * 3. 便携可携容器（04_SPECIAL_INTERACTION_SPEC §5.16）：
 *    - standalone toolBox 倾倒 90° 后内置工具刚性跟随 3D 位置与四元数，碰撞体 disabled=true；
 *    - 车载便携 toolBox 落地丢弃 120 步零自撞乱飞、内置工具不脱槽不穿壁；
 *    - 显式取出后工具立刻恢复重力与地面碰撞。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const ROOT = path.resolve(__dirname, '..');
const sb = createHKThreeSandbox();
const bundleFiles = [
  'core/hk_physics_kernel.js',
  'core/shared_props.js',
  'core/props/runtime/hk_bridge_water.js',
  'core/props/runtime/container_physics.js',
  'core/runtime/tabletop_physics.js',
  'core/props/atomic_food_drink.js',
  'core/props/containers_debris.js',
  'core/props/interior_furnishings.js',
  'core/props/industrial_infra.js',
  'core/props/vehicles_mobility.js',
  'core/props/runtime/fp_street_vehicles.js',
  'core/props/runtime/fp_interiors_ext.js',
];
runBundleInSandbox(sb, bundleFiles.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));

const T = sb.window.THREE;
const HKP = sb.window.HKProps;

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error(`  [FAIL] ${msg}`);
    failures++;
  }
}

// 1. PLACEABLE_ITEM_TABLE single-item integrity check
const table = HKP.PLACEABLE_ITEM_TABLE || [];
assert(table.length >= 12, `PLACEABLE_ITEM_TABLE too small: ${table.length}`);
for (const it of table) {
  const g = new T.Group();
  let res = null;
  try {
    res = HKP.buildById(it.packId, it.propId, g, { variant: it.variant, seed: 701, weathering: 0.08 });
  } catch (e) {
    assert(false, `PLACEABLE_ITEM_TABLE build error for ${it.key}: ${e.message}`);
    continue;
  }
  assert(res && res.root, `PLACEABLE_ITEM_TABLE returned null root for ${it.key}`);
  const r = res.root;
  r.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(r);
  const sz = bb.getSize(new T.Vector3());
  const ctr = bb.getCenter(new T.Vector3());
  assert(Math.abs(ctr.x) <= 0.03 && Math.abs(ctr.z) <= 0.03, `${it.key} origin offset (${ctr.x.toFixed(3)}, ${ctr.z.toFixed(3)})`);
  assert((it.variant === 'cardboardPile' ? (sz.x <= 0.55 && sz.z <= 0.42) : (sz.x <= 0.34 && sz.z <= 0.25)), `${it.key} too wide (cluster?): ${sz.x.toFixed(3)}x${sz.z.toFixed(3)}`);
  assert(sz.y <= it.maxH + 0.015, `${it.key} height ${sz.y.toFixed(3)} exceeds table maxH ${it.maxH}`);
}

// 2. All 8 containers in closed & open/pulled-out states
const containers = [
  { propId: 'tablesAndDesks', variant: 'workBench' },
  { propId: 'shelvingAndStorage', variant: 'shopCounter' },
  { propId: 'shelvingAndStorage', variant: 'bookshelf' },
  { propId: 'shelvingAndStorage', variant: 'libraryBookshelf' },
  { propId: 'shelvingAndStorage', variant: 'cabinet' },
  { propId: 'shelvingAndStorage', variant: 'steelRack' },
  { propId: 'shelvingAndStorage', variant: 'lockerUnit' },
  { propId: 'shelvingAndStorage', variant: 'displayShelf' },
];

let totalBodiesChecked = 0;

for (const c of containers) {
  const g = new T.Group();
  const res = HKP.buildById('interior_furnishings', c.propId, g, {
    variant: c.variant,
    seed: 101,
    weathering: 0.12,
    hasKeyBook: true,
  });
  const root = res && res.root;
  assert(!!root, `${c.variant} failed to build`);
  if (!root) continue;

  const sim = root.userData.__tabletopPhysics;
  const slots = root.userData.fixedSlots || [];
  const bodies = (sim && sim.bodies) || [];
  assert(slots.length > 0, `${c.variant} has 0 fixedSlots`);
  assert(bodies.length > 0, `${c.variant} has 0 tabletop bodies`);

  if (c.variant === 'bookshelf') {
    const hasSliderKB = (root.userData.interactables || []).some((it) => it.id === 'keyBook');
    assert(!hasSliderKB, 'bookshelf must NOT have slider keyBook interactable (A3)');
    const kbBody = bodies.find((b) => b.id === 'slot_item_keyBook');
    assert(!!kbBody && kbBody.canPickup === true, 'bookshelf must have pickable static keyBook body');
  }

  if (c.variant === 'libraryBookshelf') {
    const lad = root.getObjectByName('lbs_ladder');
    assert(!!lad, 'libraryBookshelf missing lbs_ladder');
    if (lad) {
      root.updateMatrixWorld(true);
      const lbb = new T.Box3().setFromObject(lad);
      assert(Math.abs(lbb.min.y) <= 0.002, `libraryBookshelf ladder minY=${(lbb.min.y * 1000).toFixed(2)}mm (>2mm)`);
    }
  }

  for (const stateName of ['closed', 'open']) {
    const targetVal = stateName === 'open' ? 1 : 0;
    for (const it of (root.userData.interactables || [])) {
      if (typeof it.setValue === 'function') it.setValue(targetVal);
    }
    if (sim && typeof sim.update === 'function') {
      sim.update(1 / 60);
      sim.update(1 / 60);
    }
    root.updateMatrixWorld(true);

    const bodyMeshes = new Set();
    for (const b of bodies) {
      if (b.pivot) b.pivot.traverse((o) => bodyMeshes.add(o));
    }
    const containerMeshes = [];
    root.traverse((o) => {
      if (o.isMesh && !bodyMeshes.has(o)) {
        const bb = new T.Box3().setFromObject(o);
        if (!bb.isEmpty()) containerMeshes.push({ name: o.name || '', bb });
      }
    });

    for (const b of bodies) {
      totalBodiesChecked++;
      const slot = b.shelvedIn && b.shelvedIn.slotRef;
      assert(!!slot, `${c.variant}[${stateName}] body ${b.id} missing shelvedIn.slotRef`);
      if (!slot) continue;

      const innerMesh = b.mesh && b.mesh.children && b.mesh.children[0] ? b.mesh.children[0] : b.mesh;
      if (innerMesh) {
        assert(Math.abs(innerMesh.scale.x - 1.0) < 0.01 && Math.abs(innerMesh.scale.y - 1.0) < 0.01,
          `${c.variant}[${stateName}] ${b.id} shrunk scale=(${innerMesh.scale.x.toFixed(2)},${innerMesh.scale.y.toFixed(2)})`);
      }

      const surfW = slot.getWorldPos(new T.Vector3());
      const supportTopY = surfW.y;

      b.pivot.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(b.pivot);
      const gap = Math.abs(bb.min.y - supportTopY);
      assert(gap <= 0.002,
        `${c.variant}[${stateName}] ${b.id} minY=${bb.min.y.toFixed(4)} vs supportTopY=${supportTopY.toFixed(4)} (gap=${(gap * 1000).toFixed(2)}mm > 2mm)`);

      const headroomTop = supportTopY + slot.clearH;
      assert(bb.max.y <= headroomTop + 0.002,
        `${c.variant}[${stateName}] ${b.id} maxY=${bb.max.y.toFixed(4)} exceeds headroom ${headroomTop.toFixed(4)} (clearH=${slot.clearH.toFixed(3)})`);

      let maxPen = 0;
      for (const cm of containerMeshes) {
        const b2 = cm.bb;
        const ox = Math.min(bb.max.x, b2.max.x) - Math.max(bb.min.x, b2.min.x);
        const oy = Math.min(bb.max.y, b2.max.y) - Math.max(bb.min.y, b2.min.y);
        const oz = Math.min(bb.max.z, b2.max.z) - Math.max(bb.min.z, b2.min.z);
        if (ox > 0.001 && oy > 0.001 && oz > 0.001) {
          const pen = Math.min(ox, oy, oz);
          if (pen > maxPen) maxPen = pen;
        }
      }
      assert(maxPen <= 0.001,
        `${c.variant}[${stateName}] ${b.id} AABB penetration ${(maxPen * 1000).toFixed(2)}mm > 1mm`);
    }
  }
}

// 3. Portable Container Docked-Item Zero-Collision & Full-Pose Sync Gate (04_SPECIAL_INTERACTION_SPEC §5.16)
{
  const gTB = new T.Group();
  const resTB = HKP.buildById('industrial_infra', 'railAndWorkYard', gTB, { variant: 'toolBox', seed: 101, weathering: 0.12 });
  const rootTB = resTB && resTB.root;
  assert(!!rootTB, 'railAndWorkYard:toolBox failed to build');
  if (rootTB) {
    const vSim = rootTB.userData.__vehiclePhysics;
    const tSim = rootTB.userData.__tabletopPhysics;
    const rig = rootTB.getObjectByName('toolBox_rig');
    assert(!!vSim && !!tSim && !!rig, 'toolBox missing __vehiclePhysics / __tabletopPhysics / toolBox_rig');
    if (vSim && tSim && rig) {
      vSim.tilt = 1.48; vSim.tipped = true; vSim.yaw = 0.65;
      for (let k = 0; k < 30; k++) rootTB.userData.update(1 / 60, k / 60, {});
      rootTB.updateMatrixWorld(true);
      const rigQ = new T.Quaternion();
      rig.getWorldQuaternion(rigQ);
      assert(tSim.bodies.length === 3, `standalone toolBox expected 3 tools, got ${tSim.bodies.length}`);
      for (const b of tSim.bodies) {
        assert(!!(b.shelvedIn && b.shelvedIn.isPortableDocked), `toolBox ${b.id} missing isPortableDocked=true`);
        assert(!!(b._colliderRef && b._colliderRef.disabled === true), `toolBox ${b.id} collider must be disabled while docked`);
        const bQ = new T.Quaternion();
        b.pivot.getWorldQuaternion(bQ);
        const ang = bQ.angleTo(rigQ);
        assert(ang <= 0.015, `toolBox ${b.id} did not follow tipped toolbox 3D rotation (angle=${ang.toFixed(3)} rad)`);
      }
    }
  }

  const gCart = new T.Group();
  const resCart = HKP.buildById('vehicles_mobility', 'handTruck', gCart, { variant: 'flatCart', seed: 101, weathering: 0.12 });
  const rootCart = resCart && resCart.root;
  const vCart = rootCart && rootCart.userData && rootCart.userData.__vehiclePhysics;
  const cSim = vCart && vCart.cargoSim;
  const tbBody = cSim && cSim.bodies.find((b) => b.variant === 'toolBox' || b.variant === 'toolBoxCompact');
  assert(!!tbBody, 'handCart cargoSim missing portable toolBox body');
  if (tbBody && cSim) {
    const nested = cSim.bodies.filter((b) => b.shelvedIn && b.shelvedIn.parentBoxBody === tbBody);
    assert(nested.length >= 2, `portable cargo toolBox expected nested tools, got ${nested.length}`);
    tbBody.mountedOn = null;
    tbBody.mountLocalPos = null;
    tbBody.mountLocalQuat = null;
    tbBody.pos.set(0.85, 0.28, 0.85);
    tbBody.vel.set(0.25, 0, 0.15);
    tbBody.tilt = 0.42;
    tbBody.yaw = 0.7;
    tbBody.onSurface = false;
    for (let k = 0; k < 120; k++) cSim.update(1 / 60);
    const disp = Math.hypot(tbBody.pos.x - 0.85, tbBody.pos.z - 0.85);
    const spd = Math.hypot(tbBody.vel.x, tbBody.vel.z);
    assert(disp < 0.65, `dropped portable toolBox flew away! disp=${disp.toFixed(3)}m`);
    assert(spd < 0.08, `dropped portable toolBox kept sliding/jittering! spd=${spd.toFixed(3)}m/s`);
    tbBody.pivot.updateMatrixWorld(true);
    for (const nt of nested) {
      assert(!!(nt.shelvedIn && nt.shelvedIn.isPortableDocked), `nested ${nt.id} lost isPortableDocked after drop`);
      const pNode = nt.shelvedIn.parentNode;
      pNode.updateMatrixWorld(true);
      const expW = nt.shelvedIn.localPos.clone().applyMatrix4(pNode.matrixWorld);
      const gotW = new T.Vector3();
      nt.pivot.getWorldPosition(gotW);
      assert(expW.distanceTo(gotW) <= 0.003, `nested ${nt.id} drifted from toolbox by ${(expW.distanceTo(gotW) * 1000).toFixed(2)}mm`);
    }
    const taken = nested[0];
    taken.shelvedIn = null;
    if (taken._colliderRef) taken._colliderRef.disabled = false;
    taken.pos.set(1.6, 0.35, 1.6);
    taken.vel.set(0, 0, 0);
    taken.onSurface = false;
    for (let k = 0; k < 60; k++) cSim.update(1 / 60);
    assert(taken.pos.y < 0.12 && taken.onSurface, `removed tool ${taken.id} failed to fall & collide with floor (y=${taken.pos.y.toFixed(3)})`);
  }
}

// 3. Fixed-Asset Throw Auto-Docking (upright & tipped-over) + Anti-Overlap + Drawer-Follow + Pushable Furniture Free-Physics
{
  // 3a. workBench: pull left drawer open, throw coffeeCan right onto existing mikan/coffeeCan -> must auto-dock, 0 overlap, follow drawer close!
  const gWB = new T.Group();
  const resWB = HKP.buildById('interior_furnishings', 'tablesAndDesks', gWB, { variant: 'workBench', seed: 101, weathering: 0.12 });
  const wb = resWB.root;
  const wbSim = wb.userData.__tabletopPhysics;
  assert(wbSim && wbSim._isFixedAsset() === true, 'workBench must be classified as Fixed Asset (_isFixedAsset===true)');

  const drLeft = wb.userData.interactables.find((x) => x.id === 'drawerLeft');
  drLeft.setValue(1.0);
  wbSim.update(1 / 60);

  // Pick up left coffeeCan and throw it right onto the mikan inside the same drawer!
  const canBody = wbSim.bodies.find((b) => b.id === 'slot_item_wb_drawerLeft_slot0');
  const mikanBody = wbSim.bodies.find((b) => b.id === 'slot_item_wb_drawerLeft_slot1');
  assert(!!canBody && !!mikanBody, 'workBench left drawer missing initial coffeeCan/mikan');

  // Detach canBody and throw it with tipping velocity straight into the drawer near mikanBody
  if (canBody.shelvedIn && canBody.shelvedIn.slotRef) canBody.shelvedIn.slotRef.occupant = null;
  canBody.shelvedIn = null;
  // Drop into the exposed pulled-out front cavity of left drawer (z=0.45 > bench_top z=0.36) aimed back toward mikan
  const dropWorld = new T.Vector3(mikanBody.pos.x + 0.01, 0.82, 0.46);
  wbSim.addThrownBody(canBody, dropWorld, new T.Vector3(0.08, -0.45, -0.55), true);

  for (let k = 0; k < 120; k++) wbSim.update(1 / 60);

  assert(!!(canBody.shelvedIn && canBody.shelvedIn.isAutoDocked === true),
    'Thrown coffeeCan into workBench drawer MUST auto-dock (shelvedIn.isAutoDocked===true)');
  assert(!!(canBody.shelvedIn && canBody.shelvedIn.parentNode === drLeft.node),
    'Auto-docked coffeeCan in workBench drawer MUST attach to drLeft.node');
  assert(!!mikanBody.shelvedIn, 'Already-docked mikan must NOT be knocked loose by thrown coffeeCan');

  // Check zero overlap between auto-docked coffeeCan and mikanBody
  const distCM = Math.hypot(canBody.pos.x - mikanBody.pos.x, canBody.pos.z - mikanBody.pos.z);
  const nxCM = distCM > 1e-5 ? (canBody.pos.x - mikanBody.pos.x) / distCM : 1;
  const nzCM = distCM > 1e-5 ? (canBody.pos.z - mikanBody.pos.z) / distCM : 0;
  const minSepCM = wbSim._supportXZ(canBody, nxCM, nzCM) + wbSim._supportXZ(mikanBody, nxCM, nzCM);
  assert(distCM >= minSepCM - 0.002,
    `Auto-docked coffeeCan overlapped mikan: dist=${(distCM*1000).toFixed(1)}mm < minSep=${(minSepCM*1000).toFixed(1)}mm`);

  // Check drawer floor grounding (whether upright or tipped over!)
  const drFloorW = wb.userData.fixedSlots.find((s) => s.id === 'wb_drawerLeft_slot1').getWorldPos(new T.Vector3()).y;
  canBody.pivot.updateMatrixWorld(true);
  const canBB = new T.Box3().setFromObject(canBody.pivot);
  assert(Math.abs(canBB.min.y - drFloorW) <= 0.003,
    `Auto-docked coffeeCan minY=${canBB.min.y.toFixed(4)} vs drawerFloor=${drFloorW.toFixed(4)} (>3mm)`);

  // Close drawer -> verify auto-docked coffeeCan moves rigidly WITH drawer (~ -0.34m in Z)!
  const zBeforeClose = canBody.pos.z;
  drLeft.setValue(0.0);
  wbSim.update(1 / 60);
  const dzClose = canBody.pos.z - zBeforeClose;
  assert(Math.abs(dzClose + 0.34) <= 0.015,
    `Auto-docked coffeeCan did NOT move rigidly with closing drawer: dz=${dzClose.toFixed(4)} (expected -0.34)`);

  // 3b. Pushable furniture (schoolDesk, kotatsuLow) MUST keep traditional free-body collision (_isFixedAsset===false)
  for (const pv of ['schoolDesk', 'kotatsuLow']) {
    const gP = new T.Group();
    const resP = HKP.buildById('interior_furnishings', 'tablesAndDesks', gP, { variant: pv, seed: 101, weathering: 0.12 });
    const simP = new sb.window.HK.TabletopPhysics(resP.root, { tableTopY: 0.72, tableHalfX: 0.35, tableHalfZ: 0.25 });
    assert(simP._isFixedAsset() === false, `Pushable furniture ${pv} must keep traditional free-body collision (_isFixedAsset===false)`);
  }
}


// 3. Regression: workBench right drawer newspaper strictly centered (>= 10cm clearance from side walls!)
{
  const g = new T.Group();
  const res = HKP.buildById('interior_furnishings', 'tablesAndDesks', g, { variant: 'workBench', seed: 101, weathering: 0.12 });
  const root = res.root;
  for (const it of root.userData.interactables) it.setValue(1);
  const sim = root.userData.__tabletopPhysics;
  sim.update(1 / 60);
  root.updateMatrixWorld(true);
  const drR = root.getObjectByName('wb_drawerRight');
  const drBB = new T.Box3().setFromObject(drR);
  const paper = sim.bodies.find((b) => b.variant === 'newspaper');
  assert(!!paper, 'workBench missing newspaper body');
  if (paper) {
    paper.pivot.updateMatrixWorld(true);
    const pBB = new T.Box3().setFromObject(paper.pivot);
    const marginL = pBB.min.x - drBB.min.x;
    const marginR = drBB.max.x - pBB.max.x;
    assert(marginL >= 0.10 && marginR >= 0.10, `WORKBENCH NEWSPAPER CENTER fail: marginL=${(marginL*100).toFixed(1)}cm, marginR=${(marginR*100).toFixed(1)}cm`);

    // 4. Regression: [Q] pushBody on open-drawer shelvedIn item detaches & moves it cleanly!
    sim.pushBody(paper, 1, 0, 1.8);
    assert(paper.shelvedIn === null, 'pushBody on open-drawer item must detach shelvedIn');
    assert(Math.hypot(paper.vel.x, paper.vel.z) > 0.25, 'pushBody must impart real velocity');
  }

  // 5. Regression: collidePlayer on exposed shelvedIn item (open shelf) detaches & pushes it!
  const g2 = new T.Group();
  const res2 = HKP.buildById('interior_furnishings', 'shelvingAndStorage', g2, { variant: 'steelRack', seed: 101, weathering: 0.12 });
  const sim2 = res2.root.userData.__tabletopPhysics;
  const b2 = sim2.bodies[0];
  assert(!!b2 && !!b2.shelvedIn, 'steelRack item should start shelvedIn');
  sim2.collidePlayer(b2.pos.x + 0.05, b2.pos.y - 0.10, b2.pos.z + 0.05, 0.30, 0.016, 2.4, -1, 0);
  assert(b2.shelvedIn === null, 'collidePlayer walking into exposed shelvedIn item must detach it for physical collision');
}

  // 6. Regression: items pushed past table edge MUST fall straight off to floor (y≈halfH), NEVER teleport back!
  {
    // 6a. Fixed-asset collider tabletop (workBench top)
    const gEdge = new T.Group();
    const resEdge = HKP.buildById('interior_furnishings', 'tablesAndDesks', gEdge, { variant: 'workBench', seed: 101, weathering: 0.12 });
    const simEdge = resEdge.root.userData.__tabletopPhysics;
    const topCol = (resEdge.root.userData.colliders || []).find((c) => c && c.id === 'bench_top');
    assert(!!topCol && Array.isArray(topCol.size), 'workBench missing bench_top collider');
    const topMaxX = (topCol.center ? topCol.center[0] : 0) + topCol.size[0] * 0.5;
    const topMaxY = (topCol.center ? topCol.center[1] : 0) + topCol.size[1] * 0.5;
    const testBody = simEdge.bodies.find((b) => b && b.canPickup && b.fragileKind === 'none');
    assert(!!testBody, 'workBench missing non-fragile pickup body for edge-fall test');
    if (testBody) {
      simEdge._detachFromShelfForMotion(testBody, 0.45);
      testBody._dockCooldown = 0;
      testBody._dockRestT = 0;
      const effH = simEdge._effectiveHalfH(testBody);
      testBody.pos.set(topMaxX - 0.04, topMaxY + effH, 0.0);
      testBody.vel.set(1.25, 0, 0);
      testBody.onSurface = true;
      testBody.tilt = 0;
      testBody.tiltVel = 0;
      let crossedEdge = false;
      let teleportedBack = false;
      for (let k = 0; k < 100; k++) {
        simEdge.update(1 / 60);
        if (testBody.pos.x > topMaxX + 0.005) crossedEdge = true;
        if (crossedEdge && testBody.pos.x < topMaxX - 0.005) teleportedBack = true;
      }
      assert(crossedEdge, `workBench edge-fall: item failed to cross topMaxX=${topMaxX.toFixed(3)} (final x=${testBody.pos.x.toFixed(3)})`);
      assert(!teleportedBack, `workBench edge-fall: item TELEPORTED BACK onto table (final x=${testBody.pos.x.toFixed(3)}, topMaxX=${topMaxX.toFixed(3)})`);
      assert(!testBody.shelvedIn, 'workBench edge-fall: fallen item must NOT be auto-docked onto table');
      assert(testBody.pos.y <= 0.22 && !Number.isNaN(testBody.pos.y),
        `workBench edge-fall: item did not fall to floor (final y=${testBody.pos.y.toFixed(3)}, tableTopY=${topMaxY.toFixed(3)})`);
    }

    // 6b. TabletopPhysics spec table (bottlesAndCans)
    const gDemo = new T.Group();
    const resDemo = HKP.buildById('atomic_food_drink', 'bottlesAndCans', gDemo, { variant: 'demoTable', seed: 101, weathering: 0.12 });
    const simDemo = resDemo.root.userData.__tabletopPhysics;
    const canDemo = simDemo && simDemo.bodies.find((b) => b && b.canPickup && b.fragileKind === 'none');
    if (simDemo && canDemo) {
      const sMaxX = simDemo.spec.maxX;
      const effH2 = simDemo._effectiveHalfH(canDemo);
      canDemo.pos.set(sMaxX - 0.03, simDemo.spec.tableTopY + effH2, 0.0);
      canDemo.vel.set(0.55, 0, 0);
      canDemo.onSurface = true;
      let crossed2 = false;
      let teleported2 = false;
      for (let k = 0; k < 100; k++) {
        simDemo.update(1 / 60);
        if (canDemo.pos.x > sMaxX + 0.005) crossed2 = true;
        if (crossed2 && canDemo.pos.x < sMaxX - 0.005) teleported2 = true;
      }
      assert(crossed2, `bottlesAndCans edge-fall: item failed to cross maxX=${sMaxX.toFixed(3)} (final x=${canDemo.pos.x.toFixed(3)})`);
      assert(!teleported2, `bottlesAndCans edge-fall: item TELEPORTED BACK onto table`);
      assert(canDemo.pos.y <= 0.22 && !Number.isNaN(canDemo.pos.y),
        `bottlesAndCans edge-fall: item did not fall to floor (final y=${canDemo.pos.y.toFixed(3)})`);
    }
  }


  // =========================================================================
  // 7) 100-Round Cross-Size Mixed Placement + Full-Capacity Rejection +
  //    Full-Capacity [G] Throw Bounce Hard Gate (SurfaceOccupancySolver v1.3.0)
  // =========================================================================
  {
    const { performance } = require('perf_hooks');
    const K = sb.window.HKPhysicsKernel;
    assert(!!(K && K.SurfaceOccupancySolver), 'HKPhysicsKernel.SurfaceOccupancySolver must be exported');

    // Measure real 1.0x runtime Box3 of 5 mixed-size items directly from HKProps.buildById
    const MIX_KEY_NAMES = [
      'cleaningAndPaper:newspaper',
      'cafeDessertSet:toast',
      'bottlesAndCans:coffeeCan',
      'produceItems:mikan',
      'bottlesAndCans:milkBottle',
    ];
    const measuredItems = [];
    for (const keyName of MIX_KEY_NAMES) {
      const mk = table.find((x) => x.key === keyName);
      assert(!!mk, `PLACEABLE_ITEM_TABLE missing ${keyName}`);
      const h = new T.Group();
      const built = HKP.buildById(mk.packId, mk.propId, h, { variant: mk.variant, seed: 707, weathering: 0.1 });
      assert(!!(built && built.root), `Failed to build ${mk.key}`);
      assert(
        Math.abs(built.root.scale.x - 1.0) < 1e-6 &&
        Math.abs(built.root.scale.y - 1.0) < 1e-6 &&
        Math.abs(built.root.scale.z - 1.0) < 1e-6,
        `${mk.key} scale must be strictly 1.0`
      );
      built.root.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(built.root);
      const sz = bb.getSize(new T.Vector3());
      measuredItems.push({ key: mk.key, w: sz.x, d: sz.z, h: sz.y });
    }

    // Build real workBench & extract its authored surfaceRegions (drawerLeft + bench_top w/ vise obstacles)
    const gWB = new T.Group();
    const resWB = HKP.buildById('interior_furnishings', 'tablesAndDesks', gWB, { variant: 'workBench', seed: 501, weathering: 0.12 });
    const wbRegions = HKP.getSurfaceRegions(resWB.root);
    const wbDrawerReg = wbRegions.find((r) => r.id === 'workBench_drawerLeft');
    const wbTopReg = wbRegions.find((r) => r.id === 'workBench_top');
    assert(!!wbDrawerReg, 'workBench must export workBench_drawerLeft surfaceRegion');
    assert(!!wbTopReg && wbTopReg.obstacles.length >= 2, 'workBench must export workBench_top with vise obstacles');

    let prng = 20261214;
    const rand = () => { prng = (Math.imul(prng, 1664525) + 1013904223) >>> 0; return prng / 4294967296; };

    let maxPenMM = 0;
    let totalSolves = 0;
    let totalSolveUs = 0;
    let fullRejectAttempts = 0;
    let fullRejectCorrect = 0;

    // 100 rounds of cross-size mixed placement in workBench drawer + workBench tabletop (with vise obstacle)
    const drawerPool = measuredItems.filter((it) => it.h <= wbDrawerReg.clearH - 0.002); // newspaper, toast, coffeeCan, mikan
    for (let round = 0; round < 100; round++) {
      const reg = (round % 3 === 0) ? wbTopReg : wbDrawerReg;
      const pool = (reg === wbTopReg) ? measuredItems : drawerPool;
      const placed = [];
      let consecFails = 0;
      let stepIdx = 0;
      while (consecFails < 6 && placed.length < 32) {
        const item = stepIdx === 0 ? drawerPool[0] : pool[Math.floor(rand() * pool.length)]; // Always include newspaper first!
        stepIdx++;
        const aimX = reg.minX + rand() * (reg.maxX - reg.minX);
        const aimZ = reg.minZ + rand() * (reg.maxZ - reg.minZ);
        const t0 = performance.now();
        const sol = K.SurfaceOccupancySolver.solvePlacement(
          reg,
          { w: item.w, d: item.d, h: item.h, preferYaw: 0 },
          { x: aimX, z: aimZ },
          placed
        );
        const t1 = performance.now();
        totalSolves++;
        totalSolveUs += (t1 - t0) * 1000;
        if (sol.ok) {
          placed.push({ x: sol.x, z: sol.z, hx: sol.hx, hz: sol.hz, effHX: sol.effHX, effHZ: sol.effHZ, yaw: sol.yaw, h: item.h });
          consecFails = 0;
        } else {
          consecFails++;
        }
      }

      // 3D AABB penetration check against inner walls, fixed obstacles (vise), and every neighbor
      for (let i = 0; i < placed.length; i++) {
        const a = placed[i];
        maxPenMM = Math.max(
          maxPenMM,
          (reg.minX - (a.x - a.effHX)) * 1000,
          ((a.x + a.effHX) - reg.maxX) * 1000,
          (reg.minZ - (a.z - a.effHZ)) * 1000,
          ((a.z + a.effHZ) - reg.maxZ) * 1000,
          (a.h - reg.clearH) * 1000
        );
        for (const ob of (reg.obstacles || [])) {
          const ox = (a.effHX + ob.hx) - Math.abs(a.x - ob.cx);
          const oz = (a.effHZ + ob.hz) - Math.abs(a.z - ob.cz);
          if (ox > 0 && oz > 0) maxPenMM = Math.max(maxPenMM, Math.min(ox, oz) * 1000);
        }
        for (let j = i + 1; j < placed.length; j++) {
          const b = placed[j];
          const ox = (a.effHX + b.effHX) - Math.abs(a.x - b.x);
          const oz = (a.effHZ + b.effHZ) - Math.abs(a.z - b.z);
          if (ox > 0 && oz > 0) maxPenMM = Math.max(maxPenMM, Math.min(ox, oz) * 1000);
        }
      }

      // Full-capacity rejection verification: try placing a newspaper & a toast into a full drawer
      if (reg === wbDrawerReg) {
        const smallest = drawerPool.reduce((a, b) => (Math.max(a.w, a.d) <= Math.max(b.w, b.d) ? a : b));
        const stillFitsMikan = K.SurfaceOccupancySolver.solvePlacement(reg, smallest, { x: 0, z: 0 }, placed).ok;
        if (!stillFitsMikan) {
          for (const testIt of drawerPool) {
            fullRejectAttempts++;
            const reTry = K.SurfaceOccupancySolver.solvePlacement(reg, testIt, { x: 0, z: 0 }, placed);
            if (!reTry.ok) fullRejectCorrect++;
          }
        }
      }
      totalBodiesChecked += placed.length;
    }

    const avgSolveUs = totalSolveUs / Math.max(1, totalSolves);
    assert(maxPenMM <= 0.5, `100-round mixed placement max 3D AABB penetration=${maxPenMM.toFixed(3)}mm > 0.5mm`);
    assert(avgSolveUs < 200.0, `SurfaceOccupancySolver avg latency=${avgSolveUs.toFixed(1)}µs >= 200µs (0.2ms)`);
    assert(fullRejectAttempts > 0 && fullRejectCorrect === fullRejectAttempts,
      `Full-capacity rejection must be 100% (got ${fullRejectCorrect}/${fullRejectAttempts})`);

    // Full-capacity [G] throw bounce stress test (100 trials @ 4..8 m/s via real sweepSphereOBB3D)
    const D_CY = 0.6255, D_CZ = 0.42, D_W = 0.592, D_D = 0.528, D_H = 0.123, WT = 0.016;
    const fullDrawerOBBs = [
      { c: { x: 0, y: D_CY - 0.008, z: D_CZ }, h: { x: D_W * 0.5 + WT, y: 0.008, z: D_D * 0.5 + WT }, yaw: 0 },
      { c: { x: -(D_W * 0.5 + WT * 0.5), y: D_CY + D_H * 0.5, z: D_CZ }, h: { x: WT * 0.5, y: D_H * 0.5, z: D_D * 0.5 + WT }, yaw: 0 },
      { c: { x: +(D_W * 0.5 + WT * 0.5), y: D_CY + D_H * 0.5, z: D_CZ }, h: { x: WT * 0.5, y: D_H * 0.5, z: D_D * 0.5 + WT }, yaw: 0 },
      { c: { x: 0, y: D_CY + D_H * 0.5, z: D_CZ - (D_D * 0.5 + WT * 0.5) }, h: { x: D_W * 0.5 + WT, y: D_H * 0.5, z: WT * 0.5 }, yaw: 0 },
      { c: { x: 0, y: D_CY + D_H * 0.5, z: D_CZ + (D_D * 0.5 + WT * 0.5) }, h: { x: D_W * 0.5 + WT, y: D_H * 0.5, z: WT * 0.5 }, yaw: 0 },
      { c: { x: -0.145, y: D_CY + 0.017, z: D_CZ - 0.12 }, h: { x: 0.1485, y: 0.017, z: 0.1125 }, yaw: 0 },
      { c: { x: +0.145, y: D_CY + 0.017, z: D_CZ - 0.12 }, h: { x: 0.1485, y: 0.017, z: 0.1125 }, yaw: 0 },
      { c: { x: -0.145, y: D_CY + 0.026, z: D_CZ + 0.13 }, h: { x: 0.092,  y: 0.026, z: 0.092  }, yaw: 0 },
      { c: { x: +0.145, y: D_CY + 0.026, z: D_CZ + 0.13 }, h: { x: 0.092,  y: 0.026, z: 0.092  }, yaw: 0 },
    ];
    let throwSuction = 0, throwTunnel = 0, throwStuck = 0;
    for (let tr = 0; tr < 100; tr++) {
      const spd = 4.0 + (tr % 5) * 1.0;
      const rad = (tr % 2 === 0) ? 0.039 : 0.055;
      let px = (rand() - 0.5) * 0.40, py = 1.15 + rand() * 0.25, pz = D_CZ + 0.95 + rand() * 0.30;
      const tx = (rand() - 0.5) * 0.45, ty = D_CY + 0.04, tz = D_CZ + (rand() - 0.5) * 0.35;
      const l0 = Math.hypot(tx - px, ty - py, tz - pz);
      let vx = ((tx - px) / l0) * spd, vy = ((ty - py) / l0) * spd, vz = ((tz - pz) / l0) * spd;
      let prevAbove = false, tun = false;
      for (let st = 0; st < 180; st++) {
        vy += -9.81 * (1 / 60);
        const ml = Math.hypot(vx, vy, vz) * (1 / 60);
        const subs = Math.max(1, Math.min(8, Math.ceil(ml / (rad * 0.45))));
        const sdt = (1 / 60) / subs;
        for (let s = 0; s < subs; s++) {
          const p0 = { x: px, y: py, z: pz };
          const p1 = { x: px + vx * sdt, y: py + vy * sdt, z: pz + vz * sdt };
          let bestH = null, bestT = 1.01;
          for (let oi = 0; oi < fullDrawerOBBs.length; oi++) {
            const o = fullDrawerOBBs[oi];
            const hit = K.sweepSphereOBB3D(p0, p1, rad, o.c, o.h, o.yaw);
            if (hit && hit.t < bestT) { bestT = hit.t; bestH = hit; }
          }
          if (bestH) {
            const n = bestH.normal || { x: bestH.nx || 0, y: bestH.ny || 1, z: bestH.nz || 0 };
            const safeT = Math.max(0, bestH.t - 0.002);
            px = p0.x + (p1.x - p0.x) * safeT + n.x * 0.0015;
            py = p0.y + (p1.y - p0.y) * safeT + n.y * 0.0015;
            pz = p0.z + (p1.z - p0.z) * safeT + n.z * 0.0015;
            const vn = vx * n.x + vy * n.y + vz * n.z;
            if (vn < 0) {
              vx -= 1.35 * vn * n.x; vy -= 1.35 * vn * n.y; vz -= 1.35 * vn * n.z;
              vx *= 0.84; vy *= 0.86; vz *= 0.84;
            }
          } else {
            px = p1.x; py = p1.y; pz = p1.z;
          }
          if (py <= rad) {
            py = rad;
            if (vy < 0) vy = Math.abs(vy) < 0.25 ? 0 : -vy * 0.28;
            const damp = Math.pow(0.22, sdt);
            vx *= damp; vz *= damp;
            if (Math.hypot(vx, vz) < 0.04) { vx = 0; vz = 0; }
          }
          const inXZ = (Math.abs(px) < D_W * 0.5 && Math.abs(pz - D_CZ) < D_D * 0.5);
          if (inXZ && py < D_CY - 0.015 && prevAbove) tun = true;
          prevAbove = (inXZ && py >= D_CY - 0.015);
        }
      }
      if (Math.abs(px) < D_W * 0.48 && Math.abs(pz - D_CZ) < D_D * 0.48 && py < D_CY + 0.02) throwSuction++;
      if (tun) throwTunnel++;
      if (Math.abs(px) < D_W * 0.5 && Math.abs(pz - D_CZ) < D_D * 0.5 && py > D_CY && Math.hypot(vx, vy, vz) > 0.15) throwStuck++;
    }
    assert(throwSuction === 0, `Full-capacity [G] throw suction=${throwSuction} (must be 0)`);
    assert(throwTunnel === 0, `Full-capacity [G] throw wall/floor tunneling=${throwTunnel} (must be 0)`);
    assert(throwStuck === 0, `Full-capacity [G] throw stuck=${throwStuck} (must be 0)`);
    console.log(
      `[STRESS GATE PASS] 100-round mixed placement: maxPen=${maxPenMM.toFixed(3)}mm (<=0.5mm) | ` +
      `avgSolve=${avgSolveUs.toFixed(1)}µs (<200µs) | fullReject=${fullRejectCorrect}/${fullRejectAttempts} (100%) | ` +
      `[G] throw 4-8m/s: suction=0 tunnel=0 stuck=0`
    );
  }

  // 8) Regression Gate: Bound Collider Preview + CafeTable Non-Drawer & Plate Avoidance + Bookshelf Static-Book Edge Guard
  {
    const scene8 = new T.Group();
    const cafeRes = HKP.buildById('atomic_food_drink', 'cafeDessertSet', scene8, { variant: 'comboScene', seed: 101, weathering: 0.16 });
    const cafeRoot = (cafeRes && cafeRes.root) || cafeRes;
    const cafeSim = cafeRoot.userData.__tabletopPhysics;
    assert(!!cafeSim && Array.isArray(cafeSim.bodies) && cafeSim.bodies.length === 4, 'cafeDessertSet:comboScene should spawn 4 tabletop bodies');
    const thermosBody = cafeSim.bodies.find((b) => b.variant === 'thermos');
    const shortcakeBody = cafeSim.bodies.find((b) => b.variant === 'shortcake');
    assert(!!thermosBody && !!shortcakeBody, 'thermos & shortcake bodies must exist in cafeDessertSet:comboScene');

    // 8a) Bound collider preview for thermos MUST use CylinderGeometry (not a generic BoxGeometry)
    const fillM = new T.MeshBasicMaterial({ color: 0x38f294 });
    const edgeM = new T.LineBasicMaterial({ color: 0x38f294 });
    const prevGrp = HKP.buildBodyColliderPreviewGroup(thermosBody, fillM, edgeM);
    const geomTypes = [];
    prevGrp.traverse((o) => { if (o.isMesh && o.geometry) geomTypes.push(o.geometry.type); });
    assert(geomTypes.includes('CylinderGeometry'), `Thermos bound-collider preview must include CylinderGeometry, got [${geomTypes.join(',')}]`);
    assert(prevGrp.userData.primitiveCount >= 1, 'Thermos bound-collider preview must have >=1 primitive');

    // 8b) cafeDessertSet:comboScene raycast onto tabletop near shortcake -> label MUST NOT be 「抽屉内」, and MUST avoid shortcake plate!
    const cafeRay = new T.Raycaster(
      new T.Vector3(shortcakeBody.pos.x, 1.35, shortcakeBody.pos.z + 0.01),
      new T.Vector3(0, -1, 0)
    );
    const cafePlan = HKP.resolveHeldPlacement({
      raycaster: cafeRay,
      root: cafeRoot,
      body: thermosBody,
      preferYaw: 0,
      maxDist: 2.2,
    });
    assert(cafePlan.kind === 'surfacePlace', `cafeTable hit should resolve to surfacePlace, got ${cafePlan.kind}`);
    assert(!cafePlan.isDrawerSurface && cafePlan.label !== '抽屉内', `cafeTable must NOT be labeled 「抽屉内」 (got label=${cafePlan.label}, isDrawerSurface=${cafePlan.isDrawerSurface})`);
    if (cafePlan.allowed && cafePlan.solvedWorldPos) {
      const thDims = HKP.getBodyFootprintDims(thermosBody);
      const scDims = HKP.getBodyFootprintDims(shortcakeBody);
      const distXZ = Math.hypot(cafePlan.solvedWorldPos.x - shortcakeBody.pos.x, cafePlan.solvedWorldPos.z - shortcakeBody.pos.z);
      const minSep = Math.min(thDims.hx, thDims.hz) + Math.min(scDims.hx, scDims.hz) - 0.002;
      assert(distXZ >= minSep, `Thermos placement overlapped shortcake plate! dist=${(distXZ * 1000).toFixed(1)}mm < ${(minSep * 1000).toFixed(1)}mm`);
    }

    // 8c) Bookshelf static-book shelves: narrow front lip in front of packed books MUST reject (0 overhang, 0 book clip)
    const bsScene = new T.Group();
    const bsRes = HKP.buildById('interior_furnishings', 'shelvingAndStorage', bsScene, { variant: 'bookshelf', seed: 101, weathering: 0.16 });
    const bsRoot = (bsRes && bsRes.root) || bsRes;
    bsRoot.updateMatrixWorld(true);
    const bsSim = bsRoot.userData.__tabletopPhysics;
    const coffeeCanBody = (bsSim && bsSim.bodies.find((b) => /coffee|can|drink/i.test((b.variant || '') + (b.id || '')))) || thermosBody;

    // Shelf r=3 (sy=1.30, shelfTop=1.312, front lip z=0.125): fully packed with static books
    const lipRayR3 = new T.Raycaster(
      new T.Vector3(-0.34, 1.48, 0.122),
      new T.Vector3(0, -1, 0)
    );
    const planR3 = HKP.resolveHeldPlacement({
      raycaster: lipRayR3,
      root: bsRoot,
      body: coffeeCanBody,
      preferYaw: 0,
      maxDist: 2.2,
    });
    assert(planR3.kind === 'surfacePlace' && planR3.allowed === false,
      `Bookshelf r=3 narrow front lip in front of static books MUST reject (got kind=${planR3.kind}, allowed=${planR3.allowed})`);

    // Shelf r=1 (sy=0.66, shelfTop=0.672): left side has static books, right side [0.0..0.40] is clear; aiming at front edge z=0.128 must clamp inside shelfMaxZ (0.135) - wallPad!
    const clearRayR1 = new T.Raycaster(
      new T.Vector3(0.24, 0.85, 0.126),
      new T.Vector3(0, -1, 0)
    );
    const planR1 = HKP.resolveHeldPlacement({
      raycaster: clearRayR1,
      root: bsRoot,
      body: coffeeCanBody,
      preferYaw: 0,
      maxDist: 2.2,
    });
    assert(planR1.kind === 'surfacePlace' && planR1.allowed === true && planR1.solvedWorldPos,
      `Bookshelf r=1 clear right bay should allow placement (got kind=${planR1.kind}, allowed=${planR1.allowed})`);
    if (planR1.allowed && planR1.solvedWorldPos) {
      const cDims = HKP.getBodyFootprintDims(coffeeCanBody);
      const maxEdgeZ = planR1.solvedWorldPos.z + cDims.hz;
      assert(maxEdgeZ <= 0.135 + 0.001, `Bookshelf r=1 placed item overhung front shelf edge! maxEdgeZ=${maxEdgeZ.toFixed(4)} > 0.135`);
    }
    totalBodiesChecked += 6;
    console.log(`[BOUND PREVIEW & EDGE GATE PASS] thermos preview=${geomTypes[0]} | cafeTable label="${cafePlan.label}" | bookshelf r=3 lip rejected=${!planR3.allowed} | r=1 clear bay maxEdgeZ=${planR1.solvedWorldPos ? (planR1.solvedWorldPos.z + HKP.getBodyFootprintDims(coffeeCanBody).hz).toFixed(4) : 'N/A'}<=0.135`);
  }


  // ==================== 6. Sprite-Safe Raycaster & Showcase Put-Back Regression Gate ====================
  {
    const fpSrc = fs.readFileSync(path.resolve(__dirname, '../core/props/runtime/fp_studio_mode.js'), 'utf8');
    const rayCtorMatches = [...fpSrc.matchAll(/const\s+(\w+)\s*=\s*new\s+T\.Raycaster\([^\n]+\);/g)].filter(m => !m[0].includes('Raycaster()'));
    assert(rayCtorMatches.length >= 3, `Expected >=3 parameterized T.Raycaster instantiations in fp_studio_mode.js, got ${rayCtorMatches.length}`);
    for (const m of rayCtorMatches) {
      const varName = m[1];
      const windowAfter = fpSrc.slice(m.index, m.index + 240);
      assert(windowAfter.includes(`${varName}.camera = fpCamera`),
        `fp_studio_mode.js ${varName} = new T.Raycaster(origin,dir,...) MUST assign ${varName}.camera = fpCamera to prevent THREE.Sprite null matrixWorld crash!`);
    }
    // Verify resolveHeldPlacement skips THREE.Sprite glow halos when raycasting cafeShowcase-style shelves
    const scGroup = new T.Group();
    const shelfMesh = new T.Mesh(new T.BoxGeometry(0.60, 0.016, 0.24), new T.MeshBasicMaterial());
    shelfMesh.position.set(0, 0.273, 0);
    scGroup.add(shelfMesh);
    const glowSprite = new T.Sprite(new T.SpriteMaterial({ transparent: true, opacity: 0.4 }));
    glowSprite.position.set(0, 0.42, 0);
    glowSprite.scale.set(0.30, 0.30, 1);
    scGroup.add(glowSprite);
    scGroup.updateMatrixWorld(true);
    const dummyCam = new T.PerspectiveCamera(60, 1, 0.05, 50);
    dummyCam.position.set(0, 0.55, -0.65);
    dummyCam.lookAt(0, 0.281, 0);
    dummyCam.updateMatrixWorld(true);
    const spRay = new T.Raycaster(new T.Vector3(0, 0.55, 0), new T.Vector3(0, -1, 0));
    spRay.camera = dummyCam;
    const cupBody = { id: 'test_cup', label: '哈密瓜奶油苏打', meta: { shape: 'cyl', radius: 0.045, halfH: 0.075 } };
    const spPlan = HKP.resolveHeldPlacement({ raycaster: spRay, root: scGroup, body: cupBody, preferYaw: 0, maxDist: 2.2 });
    assert(spPlan.kind === 'surfacePlace' && spPlan.allowed === true && spPlan.hitObject === shelfMesh,
      `resolveHeldPlacement MUST ignore THREE.Sprite glow halos and hit shelfMesh (got kind=${spPlan.kind}, allowed=${spPlan.allowed}, hitSprite=${!!(spPlan.hitObject && spPlan.hitObject.isSprite)})`);
    totalBodiesChecked += 2;
    console.log(`[SPRITE RAYCASTER GATE PASS] ${rayCtorMatches.length} parameterized Raycasters camera-bound | Sprite glow bypassed cleanly`);
  }

if (failures > 0) {
  console.error(`[CONTAINER PLACEMENT GATE FAIL] ${failures} violations across ${totalBodiesChecked} body-state checks.`);
  process.exit(1);
}
console.log(`[CONTAINER PLACEMENT GATE PASS] 8 containers × (closed+open) + portable toolBox zero-collision gate | ${table.length} placeable single-items | ${totalBodiesChecked} body-state checks | 0 violations.`);
process.exit(0);
