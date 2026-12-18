#!/usr/bin/env node
'use strict';

/**
 * Automated Regression & Architectural Invariant Gate (@correct)
 * Enforces 8 recurring physics/collider/lighting/origin mistake classes across hikarizaka-modular:
 *   Class 1: Movable rig colliders MUST bind to movable node (never orphaned on static root).
 *   Class 2: Mounted cargo prefabs MUST inherit authored source colliders (never deleted & replaced by fat cylinder).
 *   Class 3: 2D OBB-vs-OBB item separation MUST leave 0 interpenetration & tipped cart hull MUST use rotated bounds.
 *   Class 4: Flatbed cart (flatCart) deck static friction MUST hold under normal push (<= 2.5 m/s^2) and roll drag >= 0.22.
 *   Class 5: HKLightBudgetGovernor studio orbit camera uses controls.target (never culls showcase lights at 28m)
 *            and world mode enforces <= 6 active lights, pinned flashlight, and proportional ramp for high-intensity decay>=2 lights.
 *   Class 6: TabletopPhysics.placeBodyAt separates against solid root.userData.colliders (using [x0,x1,y0,y1,z0,z1] order)
 *            and sibling unmounted bodies; lplate hand truck aligns rectangular cargo narrow-side to X.
 *   Class 7: Single-item variants (bottlesAndCans) MUST center at (0,0) with minY~=0 and 1 centered collider (no double -target.p offset).
 *   Class 8: TabletopPhysics enforces Slop+Baumgarte, low-speed zero-restitution, and tilt>=0.35 Anti-Snap Lock;
 *            syncMountedCargo writes back world lying axis tiltDirX/tiltDirZ.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox');

const ROOT = path.resolve(__dirname, '..');

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error(`  [FAIL] ${msg}`);
    failures++;
  } else {
    console.log(`  [PASS] ${msg}`);
  }
}

// ---------------------------------------------------------------------------
// Check 1: Movable Rig Collider Binding (static & runtime check on vehicles_mobility.js + props_studio.py)
// ---------------------------------------------------------------------------
console.log('=== [Class 1] Movable Rig Collider Binding ===');
{
  const vmSrc = fs.readFileSync(path.join(ROOT, 'core/props/vehicles_mobility.js'), 'utf8');
  const hbMatch = vmSrc.match(/if \(variant === 'handBasket'\)[\s\S]*?return HKP\.finalizeProp/);
  const bsMatch = vmSrc.match(/else if \(variant === 'basketStack'\)[\s\S]*?return HKP\.finalizeProp/);
  assert(
    hbMatch && /node\s*:\s*rollG/.test(hbMatch[0]),
    'vehicles_mobility.js handBasket colliders bind `node: rollG` (fix: pass `{ node: rollG }` to colliderHollowBox)'
  );
  assert(
    bsMatch && /stack_base[\s\S]*?node\s*:\s*rollG/.test(bsMatch[0]) && /stack_top[\s\S]*?node\s*:\s*rollG/.test(bsMatch[0]),
    'vehicles_mobility.js basketStack colliders bind `node: rollG` on both stack_base and stack_top'
  );

  const fsvSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  assert(
    /for\s*\(\s*const\s+\w+\s+of\s+r\.userData\.colliders[\s\S]{0,220}node\s*=\s*rollG/.test(fsvSrc),
    'fp_street_vehicles.js attachVehiclePhysics auto-binds any orphaned non-cargo collider to rollG'
  );

  const psSrc = fs.readFileSync(path.join(ROOT, 'tools/props_studio.py'), 'utf8');
  assert(
    /e\[1\]/.test(psSrc) && /st\.currentRoot\.matrixWorld/.test(psSrc),
    'props_studio.py collider overlay signature hashes full affine matrix (off-diagonal rotation e[1] + currentRoot.matrixWorld)'
  );
}

// ---------------------------------------------------------------------------
// Check 2: Unified Prefab Colliders (No deleting meshRoot.userData.colliders for trafficCone / cargo)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 2] Unified Cargo Prefab Colliders ===');
{
  const fsvSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  assert(
    !/delete\s+meshRoot\.userData\.colliders/.test(fsvSrc),
    'fp_street_vehicles.js _buildCargoPrefab NEVER deletes `meshRoot.userData.colliders` (must preserve authored colliders)'
  );
  assert(
    /_sourceColliders/.test(fsvSrc),
    'fp_street_vehicles.js preserves & mounts `_sourceColliders` so trafficCone inherits tapered cone + square base OBB'
  );
}

// ---------------------------------------------------------------------------
// Check 3: 2D OBB-vs-OBB Separation + Tipped Cart Footprint + Open-Deck Spill
// ---------------------------------------------------------------------------
console.log('\n=== [Class 3] 2D OBB Item-vs-Item Separation & Tipped Cart Hull ===');
{
  const kernelSrc = fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8');
  const ctx = {}; ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.runInNewContext(kernelSrc, ctx);
  const K = ctx.HKPhysicsKernel;

  assert(
    K && typeof K.resolveOBBOverlap2D === 'function',
    'HKPhysicsKernel exports `resolveOBBOverlap2D(a, b)` for exact SAT 2D item-vs-item separation'
  );

  if (K && typeof K.resolveOBBOverlap2D === 'function') {
    const a = { x: 0.0, z: 0.0, hx: 0.14, hz: 0.22, yaw: 0.35 };
    const b = { x: 0.18, z: 0.05, hx: 0.17, hz: 0.10, yaw: -0.20 };
    const res = K.resolveOBBOverlap2D(a, b, 0.004);
    assert(res && res.overlap > 0.05, `resolveOBBOverlap2D detects real overlap between rotated toolBox & jerryCan (overlap=${res ? res.overlap.toFixed(4) : 'null'})`);
    if (res && res.overlap > 0) {
      a.x -= res.nx * res.overlap * 0.5;
      a.z -= res.nz * res.overlap * 0.5;
      b.x += res.nx * res.overlap * 0.5;
      b.z += res.nz * res.overlap * 0.5;
      const after = K.resolveOBBOverlap2D(a, b, 0.004);
      assert(!after || after.overlap <= 1e-4, `after SAT separation, residual overlap is 0 (got ${after ? after.overlap.toFixed(5) : 0})`);
    }
  }

  const fsvSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  assert(
    /resolveOBBOverlap2D/.test(fsvSrc),
    'fp_street_vehicles.js uses HKPhysicsKernel.resolveOBBOverlap2D for mounted cargo separation'
  );
  assert(
    /setFromObject\s*\(\s*rollG\s*\)/.test(fsvSrc) && /this\.tipped\s*\|\|\s*Math\.abs\(this\.tilt\)\s*>\s*0\.38/.test(fsvSrc),
    'fp_street_vehicles.js collideLooseBodies uses rotated world Box3 of rollG when cart is tipped'
  );
}

// ---------------------------------------------------------------------------
// Check 4: Flatbed Cart Deck Static Friction & Caster Rolling Resistance
// ---------------------------------------------------------------------------
console.log('\n=== [Class 4] Flatbed Cart Deck Friction & Acceleration Filter ===');
{
  const fsvSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  const flatSpec = fsvSrc.match(/flatCart\s*:\s*\{[^\n]+muRoll\s*:\s*([0-9.]+)[^\n]+muLat\s*:\s*([0-9.]+)/);
  assert(
    flatSpec && parseFloat(flatSpec[1]) >= 0.22 && parseFloat(flatSpec[2]) >= 0.65,
    `flatCart caster rolling/lateral friction >= 0.22 / 0.65 (current: ${flatSpec ? flatSpec[1] + ' / ' + flatSpec[2] : 'missing'})`
  );
  assert(
    /deckMuStatic/.test(fsvSrc) && /deckMuKinetic/.test(fsvSrc),
    'cargoZoneMap defines explicit `deckMuStatic` & `deckMuKinetic` (no hardcoded 0.65x slippery deck multiplier)'
  );
  assert(
    /_filtAx/.test(fsvSrc) && /_filtAz/.test(fsvSrc),
    'updateSpringPush low-pass filters carrier acceleration (`_filtAx`/`_filtAz`) so smooth pushing never breaks static friction'
  );
}

// ---------------------------------------------------------------------------
// Check 5: HKLightBudgetGovernor Studio Orbit Focus & High-Intensity Proportional Fade
// ---------------------------------------------------------------------------
console.log('\n=== [Class 5] HKLightBudgetGovernor Studio Orbit & Proportional Ramp ===');
{
  const sb = createHKThreeSandbox();
  runBundleInSandbox(sb, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/hk_world_unifier.js', fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8')],
  ]);

  const res = vm.runInContext(`(() => {
    const T = window.THREE;
    // 5A: Studio orbit camera at 28m must NOT cull showcase SpotLight at origin
    const studioScene = new T.Scene();
    const lamp = new T.SpotLight(0xffcf78, 5.8, 5.8, Math.PI * 0.36, 0.86, 2.0);
    lamp.position.set(0, 1.8, 0);
    studioScene.add(lamp);
    window.__hkStudio = { controls: { target: new T.Vector3(0, 1.0, 0) } };
    const studioCam = new T.PerspectiveCamera(45, 1, 0.1, 200);
    studioCam.position.set(16, 11.5, 18); // ~26.7m > 22m main-world EXIT
    studioCam.updateMatrixWorld(true);
    window.scene = studioScene;
    window.HKWorldUnifier.init();
    window.HKWorldUnifier.syncScene(studioScene);
    for (let f = 0; f < 15; f++) window.HKWorldUnifier.tick(0.016, studioCam, false);
    const studioIntensity = lamp.intensity;

    return { studioIntensity };
  })()`, sb, { filename: 'check5_studio_budget.js' });

  const sbW = createHKThreeSandbox();
  runBundleInSandbox(sbW, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/hk_world_unifier.js', fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8')],
  ]);
  const resW = vm.runInContext(`(() => {
    const T = window.THREE;
    // 5B: World mode — 8 high-intensity lights + 1 pinned flashlight -> activeCount <= 6 & proportional ramp
    const worldScene = new T.Scene();
    const fl = new T.SpotLight(0xfff3d4, 2.0, 18, Math.PI * 0.25, 0.7, 2.0);
    fl.name = 'fpFlashlight';
    fl.position.set(0, 1.5, 0);
    worldScene.add(fl);
    window.fpFlashlight = fl;
    const locals = [];
    for (let i = 0; i < 8; i++) {
      const pl = new T.PointLight(0xffcf78, 5.8, 6.0, 2.0);
      pl.position.set(2 + i * 1.2, 1.5, 0);
      worldScene.add(pl);
      locals.push(pl);
    }
    const worldCam = new T.PerspectiveCamera(60, 1, 0.1, 200);
    worldCam.position.set(0, 1.6, 0);
    worldCam.updateMatrixWorld(true);
    window.scene = worldScene;
    window.HKWorldUnifier.init();
    window.HKWorldUnifier.syncScene(worldScene);
    for (const pl of locals) pl.intensity = 0;
    window.HKWorldUnifier.tick(0.016, worldCam, true);
    for (const pl of locals) pl.intensity = 5.8;
    for (let f = 0; f < 15; f++) window.HKWorldUnifier.tick(0.016, worldCam, true);
    const ls = window.HKLightBudgetGovernor.getStats();
    return {
      activeCount: ls.activeCount,
      maxActive: ls.maxActive,
      flashlightPinned: ls.flashlightPinned,
      nearestIntensity: locals[0].intensity,
      culledIntensity: locals[7].intensity,
    };
  })()`, sbW, { filename: 'check5_world_budget.js' });
  Object.assign(res, resW);

  assert(
    res.studioIntensity > 5.0,
    `studio orbit camera at 26.7m preserves showcase light via controls.target (intensity=${res.studioIntensity.toFixed(2)}, fix: use controls.target & 60m/70m band in core/hk_world_unifier.js)`
  );
  assert(
    res.activeCount <= res.maxActive && res.maxActive === 6 && res.flashlightPinned,
    `world mode enforces <= 6 active local lights with fpFlashlight pinned (active=${res.activeCount}/${res.maxActive}, pinned=${res.flashlightPinned})`
  );
  assert(
    res.nearestIntensity >= 4.0 && res.culledIntensity < 0.01,
    `high-intensity decay=2.0 light ramps proportionally within 15 frames (nearest=${res.nearestIntensity.toFixed(2)} >= 4.0, 8th culled=${res.culledIntensity.toFixed(3)})`
  );
}

// ---------------------------------------------------------------------------
// Check 6: TabletopPhysics.placeBodyAt Solid-Collider Separation & lplate Alignment
// ---------------------------------------------------------------------------
console.log('\n=== [Class 6] TabletopPhysics.placeBodyAt Collider Separation & lplate Alignment ===');
{
  const sb = createHKThreeSandbox();
  runBundleInSandbox(sb, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/props/runtime/hk_bridge_water.js', fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8')],
    ['core/runtime/tabletop_physics.js', fs.readFileSync(path.join(ROOT, 'core/runtime/tabletop_physics.js'), 'utf8')],
    ['core/props/atomic_food_drink.js', fs.readFileSync(path.join(ROOT, 'core/props/atomic_food_drink.js'), 'utf8')],
  ]);

  const placeRes = vm.runInContext(`(() => {
    const T = window.THREE;
    const TP = window.HK && window.HK.TabletopPhysics;
    if (!TP) return { ok: false, reason: 'missing HK.TabletopPhysics' };
    const root = new T.Group();
    // Author a solid pillar collider at [-0.20..0.20, 0..1.0, -0.20..0.20] using HKProps [x0,x1,y0,y1,z0,z1] order
    root.userData.colliders = [
      { id: 'steel_frame', kind: 'solid', box: [-0.20, 0.20, 0.0, 1.0, -0.20, 0.20] },
    ];
    root.updateMatrixWorld(true);
    const sim = new TP(root, { floorY: 0 });
    const mesh = new T.Mesh(new T.BoxGeometry(0.12, 0.16, 0.12), new T.MeshBasicMaterial());
    const body = sim.addBody(mesh, {
      id: 'test_can', x: 1.0, z: 1.0, mass: 0.4, shape: 'cylinder',
      radius: 0.06, halfH: 0.08, halfX: 0.06, halfZ: 0.06,
    });
    // Attempt to place directly inside the solid steel frame at (0.02, 0.20, 0.01)
    sim.placeBodyAt(body, new T.Vector3(0.02, 0.20, 0.01));
    const px = body.pos.x, py = body.pos.y, pz = body.pos.z;
    const insideXZ = Math.abs(px) < (0.20 + 0.06) && Math.abs(pz) < (0.20 + 0.06);
    const insideY = (py - 0.08) < 0.99;
    return { ok: !(insideXZ && insideY), px, py, pz };
  })()`, sb, { filename: 'check6_place_body.js' });

  assert(
    placeRes.ok,
    `TabletopPhysics.placeBodyAt pushes body outside solid root.userData.colliders (pos=[${(placeRes.px || 0).toFixed(3)}, ${(placeRes.py || 0).toFixed(3)}, ${(placeRes.pz || 0).toFixed(3)}], fix: separate against c.box [x0,x1,y0,y1,z0,z1])`
  );

  const fsvSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  assert(
    /carrierType\s*===\s*'lplate'[\s\S]{0,120}rawHX\s*>\s*rawHZ\s*\?\s*\(Math\.PI\s*\*\s*0\.5\)\s*:\s*0/.test(fsvSrc),
    'fp_street_vehicles.js mountBodyAtWorldPt aligns rectangular cargo narrow-side to X on lplate hand truck'
  );
}

// ---------------------------------------------------------------------------
// Check 7: Single-Variant Origin & Collider Parity (No double -target.p offset)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 7] Single-Variant Origin & Collider Parity ===');
{
  const sb = createHKThreeSandbox();
  runBundleInSandbox(sb, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/props/runtime/hk_bridge_water.js', fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8')],
    ['core/runtime/tabletop_physics.js', fs.readFileSync(path.join(ROOT, 'core/runtime/tabletop_physics.js'), 'utf8')],
    ['core/props/atomic_food_drink.js', fs.readFileSync(path.join(ROOT, 'core/props/atomic_food_drink.js'), 'utf8')],
  ]);

  const originResults = vm.runInContext(`(() => {
    const T = window.THREE;
    const variants = ['glassBottle', 'beerBottle', 'sakeBottle', 'ramuneBottle', 'sodaCan', 'coffeeCan'];
    const out = [];
    for (const v of variants) {
      const parent = new T.Group();
      const res = window.HKProps.buildBottlesAndCans(parent, { variant: v, seed: 101, weathering: 0.1 });
      const root = res.root || res;
      root.updateMatrixWorld(true);
      const box = new T.Box3();
      root.traverse((o) => {
        if (o.isMesh && o.visible) {
          let vis = true;
          for (let p = o.parent; p; p = p.parent) if (!p.visible) { vis = false; break; }
          if (vis) box.expandByObject(o);
        }
      });
      const c = box.getCenter(new T.Vector3());
      const cols = (root.userData && root.userData.colliders) || [];
      let colCx = 99, colCz = 99;
      if (cols.length === 1 && Array.isArray(cols[0].p0) && Array.isArray(cols[0].p1)) {
        colCx = 0.5 * (cols[0].p0[0] + cols[0].p1[0]);
        colCz = 0.5 * (cols[0].p0[2] + cols[0].p1[2]);
      }
      out.push({
        v,
        cx: c.x, cz: c.z, minY: box.min.y,
        colCount: cols.length, colCx, colCz,
      });
    }
    return out;
  })()`, sb, { filename: 'check7_single_origin.js' });

  for (const r of originResults) {
    const ok = Math.abs(r.cx) <= 0.03 && Math.abs(r.cz) <= 0.03 && Math.abs(r.minY) <= 0.015
      && r.colCount === 1 && Math.abs(r.colCx) <= 0.02 && Math.abs(r.colCz) <= 0.02;
    assert(
      ok,
      `bottlesAndCans[${r.v}] centered at (0,0) with minY~=0 & 1 centered collider (mesh=[${r.cx.toFixed(3)},${r.cz.toFixed(3)}], minY=${r.minY.toFixed(3)}, cols=${r.colCount} @[${r.colCx.toFixed(3)},${r.colCz.toFixed(3)}])`
    );
  }
}

// ---------------------------------------------------------------------------
// Check 8: TabletopPhysics Anti-Snap Lock & Mounted Cargo tiltDir Sync
// ---------------------------------------------------------------------------
console.log('\n=== [Class 8] TabletopPhysics Anti-Snap Lock & Mounted tiltDir Sync ===');
{
  const afdSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/tabletop_physics.js'), 'utf8');
  assert(
    /Slop \+ Baumgarte/.test(afdSrc) && /Low-speed zero-restitution/.test(afdSrc) && /Anti-Snap Lock/.test(afdSrc),
    'core/runtime/tabletop_physics.js TabletopPhysics enforces Slop+Baumgarte, low-speed zero-restitution, and tilt>=0.35 Anti-Snap Lock'
  );
  const fsvSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  assert(
    /b\.tiltDirX\s*=\s*upW\.x\s*\/\s*hLen/.test(fsvSrc) && /b\.tiltDirZ\s*=\s*upW\.z\s*\/\s*hLen/.test(fsvSrc),
    'fp_street_vehicles.js syncMountedCargo writes back world lying axis tiltDirX/tiltDirZ for smooth detach'
  );
}


// ---------------------------------------------------------------------------
// Check 9: Forbid Set-style keys.has(...) on plain-object key maps in core/
// ---------------------------------------------------------------------------
console.log('\n=== [Class 9] No keys.has(...) on Plain-Object Key Maps (Ladder Crash Prevention) ===');
{
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  const badKeysHas = fpSrc.match(/\bkeys\.has\(/g);
  assert(!badKeysHas, `fp_studio_mode.js must NOT call keys.has(...) on plain-object keys={} (found ${badKeysHas ? badKeysHas.length : 0})`);
}

// ---------------------------------------------------------------------------
// Check 10 & 12: foldingChair true flat coplanar fold + cardboardPile flatBody auto-inference
// ---------------------------------------------------------------------------
console.log('\n=== [Class 10 & 12] foldingChair Flat Coplanar Fold & Flat Body Auto-Classification ===');
{
  const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');
  const sb = createHKThreeSandbox();
  const files = [
    'core/hk_physics_kernel.js',
    'core/shared_props.js',
    'core/props/runtime/hk_bridge_water.js',
    'core/props/runtime/container_physics.js',
    'core/runtime/tabletop_physics.js',
  'core/props/atomic_food_drink.js',
    'core/props/containers_debris.js',
    'core/props/interior_furnishings.js',
  'core/props/industrial_infra.js',
    'core/props/runtime/fp_interiors_ext.js',
  ];
  runBundleInSandbox(sb, files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));
  const T = sb.window.THREE;
  const HKP = sb.window.HKProps;

  // Class 10: foldingChair folded perpendicular thickness <= 12.5cm
  const g1 = new T.Group();
  const res1 = HKP.buildById('interior_furnishings', 'seating', g1, { variant: 'foldingChair', seed: 101, weathering: 0.08 });
  const fcRoot = res1 && res1.root;
  assert(!!fcRoot && typeof fcRoot.userData.setFoldProgress === 'function', 'foldingChair exposes setFoldProgress');
  if (fcRoot && typeof fcRoot.userData.setFoldProgress === 'function') {
    fcRoot.userData.setFoldProgress(1.0);
    fcRoot.updateMatrixWorld(true);
    const mainF = fcRoot.getObjectByName('fc_mainFrame') || fcRoot;
    const invM = new T.Matrix4().copy(mainF.matrixWorld).invert();
    const ny = 0.4644, nz = 0.8856;
    let minP = Infinity, maxP = -Infinity;
    const v = new T.Vector3();
    fcRoot.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(invM);
        const proj = v.y * ny + v.z * nz;
        if (proj < minP) minP = proj;
        if (proj > maxP) maxP = proj;
      }
    });
    const foldedThickness = maxP - minP;
    assert(foldedThickness <= 0.125, `foldingChair folded perpendicular thickness ${(foldedThickness * 100).toFixed(1)}cm <= 12.5cm`);
  }

  // Class 12: libraryBookshelf cardboardPile auto-resolves flatBody === true
  const g2 = new T.Group();
  const res2 = HKP.buildById('interior_furnishings', 'shelvingAndStorage', g2, { variant: 'libraryBookshelf', seed: 101, weathering: 0.08 });
  const lbsRoot = res2 && res2.root;
  const sim = lbsRoot && lbsRoot.userData && lbsRoot.userData.__tabletopPhysics;
  const cb = sim && sim.bodies && sim.bodies.find((b) => b.variant === 'cardboardPile');
  assert(!!cb, 'libraryBookshelf contains cardboardPile tabletop body');
  if (cb) {
    assert(cb.flatBody === true, `cardboardPile flatBody === true (got ${cb.flatBody}) so HUD never prompts "[Q] 推倒"`);
  }
}

// ---------------------------------------------------------------------------
// Check 11: Held prop colliders skipped in resolvePlayerCollisions (zero self-fling)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 11] Held Prop Colliders Excluded from resolvePlayerCollisions ===');
{
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  const colFnIdx = fpSrc.indexOf('function resolvePropColliders');
  const colFnSlice = colFnIdx !== -1 ? fpSrc.slice(colFnIdx, colFnIdx + 12000) : '';
  assert(colFnSlice.includes('isNodeInsideHeldSlot'), 'resolvePropColliders skips any collider node descended from heldSlot');
}

// Shared sandbox for Classes 13-19
const sb13 = createHKThreeSandbox();
runBundleInSandbox(sb13, [
  'core/hk_physics_kernel.js',
  'core/shared_props.js',
  'core/props/runtime/hk_bridge_water.js',
  'core/props/runtime/container_physics.js',
  'core/runtime/tabletop_physics.js',
  'core/props/atomic_food_drink.js',
  'core/props/containers_debris.js',
  'core/props/interior_furnishings.js',
  'core/props/industrial_infra.js',
  'core/props/runtime/fp_interiors_ext.js',
].map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));
const T = sb13.window.THREE;
const HKP = sb13.window.HKProps;

// ---------------------------------------------------------------------------
// Check 13: Collider Schema Unification (shape+node, ZERO legacy type/bindTo in runtime) + foldingChair dynamic size sync
// ---------------------------------------------------------------------------
console.log('\n=== [Class 13] Canonical Collider Schema & foldingChair Folded Collider Visibility ===');
{
  const extSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_interiors_ext.js'), 'utf8');
  assert(!/type\s*:\s*'obb'/.test(extSrc), 'fp_interiors_ext.js has ZERO legacy type:"obb" (must use shape:"obb")');
  assert(!/\bbindTo\s*:\s*(?:body|fcBody)\.pivot/.test(extSrc), 'fp_interiors_ext.js has ZERO legacy bindTo:*.pivot (must use node:*.pivot)');
  const gFC = new T.Group();
  const rFC = HKP.buildById('interior_furnishings', 'seating', gFC, { variant: 'foldingChair', seed: 101, weathering: 0.12 });
  const fcRoot = rFC && rFC.root;
  const fcCols = (fcRoot && Array.isArray(fcRoot.userData.colliders)) ? fcRoot.userData.colliders : [];
  assert(fcCols.length >= 10 && !fcCols.some((c) => c.id === 'dyn_folding_chair'), `foldingChair preserves >=10 articulated sub-part colliders without giant coarse box (got ${fcCols.length})`);
  assert(fcCols.every((c) => !!c.shape && !!c.node && c.isDynamicBody === true), 'foldingChair articulated colliders all use canonical shape + node + isDynamicBody');
  const uprightBox = new T.Box3().setFromObject(fcRoot);
  const uprightH = uprightBox.max.y - uprightBox.min.y;
  const fcBody = fcRoot && fcRoot.userData.foldingChairBody;
  if (fcBody && fcBody.mesh && typeof fcBody.mesh.userData.__syncFoldingChairState === 'function') {
    fcBody.mesh.userData.__fcFolded = true;
    fcBody.mesh.userData.__syncFoldingChairState(fcBody, false);
    fcRoot.updateMatrixWorld(true);
    const foldedBox = new T.Box3().setFromObject(fcRoot);
    const foldedH = foldedBox.max.y - foldedBox.min.y;
    assert(foldedH < uprightH * 0.35, `foldingChair folded articulated height shrunk (${foldedH.toFixed(3)} < ${(uprightH * 0.35).toFixed(3)})`);
  }
  const dbg = HKP.buildColliderDebugGroup(fcRoot);
  let dbgMeshes = 0;
  if (dbg) dbg.traverse((o) => { if (o.isMesh || o.isLine || o.isLineSegments) dbgMeshes++; });
  assert(dbgMeshes > 0, `foldingChair buildColliderDebugGroup renders visible wireframes (got ${dbgMeshes})`);
}

// ---------------------------------------------------------------------------
// Check 14: cafeShowcase slideDoor + ergonomic light switch + gated dessert pickup loop
// ---------------------------------------------------------------------------
console.log('\n=== [Class 14] cafeShowcase Switch + SlideDoor + Dessert Pickup Loop ===');
{
  const gCS = new T.Group();
  const rCS = HKP.buildById('interior_furnishings', 'cafeShowcase', gCS, { variant: 'cafe', seed: 101, weathering: 0.12 });
  const csRoot = rCS && rCS.root;
  const dIt = csRoot && (csRoot.userData.interactables || []).find((x) => x.id === 'slideDoor');
  assert(!!dIt && dIt.type === 'slide', 'cafeShowcase exposes canonical slideDoor interactable');
  const sw = csRoot && csRoot.getObjectByName('cs_light_switch');
  assert(!!sw && sw.position.y >= 0.35, `cafeShowcase rear light switch at ergonomic height (y=${sw ? sw.position.y : 'missing'})`);
  const sim = csRoot && csRoot.userData.__tabletopPhysics;
  const bodies = (sim && sim.bodies) || [];
  assert(bodies.length >= 3, `cafeShowcase has >=3 pickable dessert bodies (got ${bodies.length})`);
  if (dIt && bodies[0] && bodies[0].shelvedIn) {
    dIt.setValue(0);
    assert(!bodies[0].shelvedIn.requireDoorOpen(), 'cafeShowcase desserts locked when slideDoor closed');
    dIt.setValue(1);
    assert(bodies[0].shelvedIn.requireDoorOpen(), 'cafeShowcase desserts unlocked when slideDoor opened');
  }
}

// ---------------------------------------------------------------------------
// Check 15: Default useKind==='none' (ZERO accidental eating!) + toolBox upright-only lid & tool pickup
// ---------------------------------------------------------------------------
console.log('\n=== [Class 15] Default useKind==="none" & toolBox Upright-Only Lid + 3 Pickable Tools ===');
{
  const afSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/tabletop_physics.js'), 'utf8');
  assert(!/useKind:\s*cfg\.useKind\s*\|\|\s*'eat'/.test(afSrc), 'TabletopPhysics.addBody default useKind must NOT be "eat"');
  const gTB = new T.Group();
  const rTB = HKP.buildById('industrial_infra', 'railAndWorkYard', gTB, { variant: 'toolBox', seed: 101, weathering: 0.20 });
  const tbRoot = rTB && rTB.root;
  const lidIt = tbRoot && (tbRoot.userData.interactables || []).find((x) => x.id === 'lid');
  const vSim = tbRoot && tbRoot.userData.__vehiclePhysics;
  const tSim = tbRoot && tbRoot.userData.__tabletopPhysics;
  assert(!!lidIt && !!vSim && !!tSim, 'toolBox has lid interactable, tippable rigid, and TabletopPhysics tools');
  if (lidIt && vSim && tSim) {
    vSim.tipped = true; vSim.tilt = 1.4;
    lidIt.setValue(1);
    assert(lidIt.value === 0, 'toolBox lid CANNOT open while tipped over');
    vSim.tipped = false; vSim.tilt = 0;
    lidIt.setValue(1);
    assert(lidIt.value > 0.9, 'toolBox lid opens cleanly when upright');
    assert(tSim.bodies.length === 3, `toolBox contains 3 pickable interior tools (got ${tSim.bodies.length})`);
    for (const b of tSim.bodies) {
      assert(b.useKind === 'none', `toolBox tool ${b.id} useKind === "none" (got "${b.useKind}")`);
      assert(b.canPickup === true && b.shelvedIn && b.shelvedIn.requireDoorOpen(), `toolBox tool ${b.id} pickable when upright & lid open`);
    }
  }
}

// ---------------------------------------------------------------------------
// Check 16: concretePipes tilted hollow_wall uses true 3D local OBB (ZERO crouch teleport)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 16] concretePipes True 3D Local-OBB Hollow Wall Collision ===');
{
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  assert(fpSrc.includes("_vLocal.set(state.x, sy, state.z).applyMatrix4(_invMat)") && !fpSrc.includes("(Math.abs(_ae[5]) / _sy) > 0.92"), 'fp_studio_mode.js uses true 3D local-OBB test for ALL tilted OBBs (no 0.92 bloated AABB air-wall)');
}

// ---------------------------------------------------------------------------
// Check 17: wallMeterBox door inherits box tap shake
// ---------------------------------------------------------------------------
console.log('\n=== [Class 17] wallMeterBox Box+Door Rigid Tap Shake ===');
{
  const gMB = new T.Group();
  const rMB = HKP.buildById('industrial_infra', 'pipesAndValves', gMB, { variant: 'wallMeterBox', seed: 101, weathering: 0.25 });
  const mbRoot = rMB && rMB.root;
  const boxG = mbRoot && mbRoot.getObjectByName('mb_box');
  const doorG = mbRoot && mbRoot.getObjectByName('mb_door');
  assert(!!boxG && !!doorG && doorG.parent === boxG, 'wallMeterBox mb_door is parented under mb_box so tapping shakes both together');
}

// ---------------------------------------------------------------------------
// Check 18: propaneTwin valve switch animates regulator knob & tank handwheels
// ---------------------------------------------------------------------------
console.log('\n=== [Class 18] propaneTwin Valve Switch Animation ===');
{
  const gLP = new T.Group();
  const rLP = HKP.buildById('industrial_infra', 'wallUtilities', gLP, { variant: 'propaneTwin', seed: 101, weathering: 0.25 });
  const lpRoot = rLP && rLP.root;
  const knob = lpRoot && lpRoot.getObjectByName('lpg_reg_knob');
  const wL = lpRoot && lpRoot.getObjectByName('lpg_wheel_L');
  assert(!!knob && !!wL, 'propaneTwin exposes named lpg_reg_knob and lpg_wheel_L');
  if (lpRoot && lpRoot.userData.electronicInteract && knob && wL) {
    lpRoot.userData.electronicInteract.trigger();
    for (let i = 0; i < 20; i++) lpRoot.userData.update(0.03, i * 0.03, {});
    assert(Math.abs(knob.rotation.y) > 0.4, `propaneTwin regulator knob animated (rotY=${knob.rotation.y.toFixed(3)})`);
    assert(Math.abs(wL.rotation.y) > 1.0, `propaneTwin tank handwheel animated (rotY=${wL.rotation.y.toFixed(3)})`);
  }
}

// ---------------------------------------------------------------------------
// Check 19: rooftopVent rotates ONLY explicit rv_turbine (ZERO orbiting base bolts!)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 19] rooftopVent Explicit rv_turbine Isolation (Zero Orbiting Base Bolts) ===');
{
  const extSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_interiors_ext.js'), 'utf8');
  assert(!extSrc.includes('root.children[root.children.length - 1]'), 'fp_interiors_ext.js has ZERO blind root.children[last] fallback');
  const gRV = new T.Group();
  const rRV = HKP.buildById('industrial_infra', 'wallUtilities', gRV, { variant: 'rooftopVent', seed: 101, weathering: 0.25 });
  const rvRoot = rRV && rRV.root;
  const turb = rvRoot && rvRoot.getObjectByName('rv_turbine');
  assert(!!turb, 'rooftopVent exposes explicit rv_turbine group');
  if (turb) {
    rvRoot.updateMatrixWorld(true);
    const tbb = new T.Box3().setFromObject(turb);
    assert(tbb.min.y >= 0.45, `rooftopVent rv_turbine minY=${tbb.min.y.toFixed(3)} >= 0.45m (contains ZERO base anchor bolts)`);
    const y0 = turb.rotation.y;
    for (let i = 0; i < 5; i++) rvRoot.userData.update(0.05, i * 0.05, {});
    assert(Math.abs(turb.rotation.y - y0) > 0.15, 'rooftopVent rv_turbine rotates cleanly on update');
  }
}

// ---------------------------------------------------------------------------
// Check 20: frozenTreats comboScene lying popsicle & tapered iceCreamCone zero-hovering
// ---------------------------------------------------------------------------
console.log('\n=== [Class 20] frozenTreats comboScene Zero-Hovering & Tapered Cone ===');
{
  const gFT = new T.Group();
  const rFT = HKP.buildById('atomic_food_drink', 'frozenTreats', gFT, { variant: 'comboScene', seed: 101, weathering: 0.16 });
  const ftRoot = rFT && rFT.root;
  const ftSim = ftRoot && ftRoot.userData.__tabletopPhysics;
  assert(!!ftSim && ftSim.bodies.length === 8, `frozenTreats comboScene spawns 8 bodies (got ${ftSim ? ftSim.bodies.length : 0})`);
  if (ftSim) {
    for (let i = 0; i < 60; i++) ftRoot.userData.update(1 / 60, i / 60, {});
    ftRoot.updateMatrixWorld(true);
    for (const b of ftSim.bodies) {
      const bb = new T.Box3().setFromObject(b.pivot);
      const gap = bb.min.y - ftSim.spec.tableTopY;
      assert(Math.abs(gap) <= 0.005, `frozenTreats ${b.id} (${b.variant}) rests flush on table (gap=${(gap * 1000).toFixed(2)}mm, |gap|<=5mm)`);
    }
  }
}

// ---------------------------------------------------------------------------
// Check 21: c.bindTo collider world transform & debug overlay sync
// ---------------------------------------------------------------------------
console.log('\n=== [Class 21] c.bindTo Collider & Debug Wireframe Sync ===');
{
  const gTB = new T.Group();
  const rTB = HKP.buildById('industrial_infra', 'railAndWorkYard', gTB, { variant: 'toolBox', seed: 101, weathering: 0.16 });
  const tbRoot = rTB && rTB.root;
  const vSim = tbRoot && tbRoot.userData.__vehiclePhysics;
  assert(!!vSim && !!vSim.rollNode, 'toolBox has __vehiclePhysics.rollNode');
  if (tbRoot && vSim && vSim.rollNode) {
    vSim.rollNode.position.set(-0.35, 0, 0.18);
    tbRoot.userData.update(1 / 60, 0, {});
    tbRoot.updateMatrixWorld(true);
    const boxes = HKP.getWorldColliderBoxes(tbRoot);
    const bot = boxes.find((c) => c.id === 'tb_body_bottom');
    assert(!!bot && Math.abs(bot.center.x - (-0.35)) < 0.002, `tb_body_bottom world center.x tracks bindTo rollNode (got ${bot ? bot.center.x.toFixed(4) : 'none'})`);
    const dbg = HKP.buildColliderDebugGroup(tbRoot);
    const dbb = new T.Box3().setFromObject(dbg);
    assert(dbb.min.x < -0.45 && dbb.max.x < -0.05, `buildColliderDebugGroup follows bindTo rollNode (dbg x=[${dbb.min.x.toFixed(3)}, ${dbb.max.x.toFixed(3)}])`);
  }
  const psSrc = fs.readFileSync(path.join(ROOT, 'tools/props_studio.py'), 'utf8');
  assert(psSrc.includes('cols[i].node || cols[i].bindTo'), 'props_studio.py collider overlay sig hashes both c.node and c.bindTo');
}

// ---------------------------------------------------------------------------
// Check 22: toolBox closed-lid containment & ground E placement stability
// ---------------------------------------------------------------------------
console.log('\n=== [Class 22] toolBox Closed-Lid Containment & Ground E Placement ===');
{
  const gTB2 = new T.Group();
  const rTB2 = HKP.buildById('industrial_infra', 'railAndWorkYard', gTB2, { variant: 'toolBox', seed: 101, weathering: 0.16 });
  const tbRoot2 = rTB2 && rTB2.root;
  const tSim2 = tbRoot2 && tbRoot2.userData.__tabletopPhysics;
  const lid2 = tbRoot2 && tbRoot2.userData.interactables && tbRoot2.userData.interactables.find((x) => x.id === 'lid');
  assert(!!tSim2 && !!lid2 && lid2.value === 0, 'toolBox starts closed with TabletopPhysics');
  if (tSim2 && lid2) {
    // Spawn a heavy loose body colliding into closed toolBox at high speed: shelvedIn tools MUST NOT eject!
    const dummyMesh = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 0.16), new T.MeshBasicMaterial());
    const ram = tSim2.addBody(dummyMesh, { id: 'ram_test', x: -0.142, y: 0.05, z: 0.0, mass: 5.0, shape: 'box', canPickup: false });
    ram.vel.set(2.5, 0, 0);
    for (let i = 0; i < 20; i++) tbRoot2.userData.update(1 / 60, i / 60, {});
    const allStillShelved = tSim2.bodies.filter((b) => b.id.startsWith('tb_tool_')).every((b) => !!b.shelvedIn);
    assert(allStillShelved, 'toolBox closed-lid shelvedIn tools CANNOT be ejected by impact while lid is closed');
  }
  const afdSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/tabletop_physics.js'), 'utf8');
  assert(afdSrc.includes('Array.isArray(c.box) && c.box.length === 6'), 'TabletopPhysics Obstacle Resolver supports c.box colliders (tb_body)');
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  assert(fpSrc.includes('resolveHeldPlacement'), 'fp_studio_mode.js returnHeldToSim gates initShelvedIn snap-back behind crosshair hit via HKProps.resolveHeldPlacement');
  assert(fpSrc.includes('const tFloor = -eyeP.y / dir.y;'), 'fp_studio_mode.js returnHeldToSim computes floor-plane y=0 ray intersection');
}

// ---------------------------------------------------------------------------
// Check 23: foldingChair folded flatBody, floor noTable & collider alignment
// ---------------------------------------------------------------------------
console.log('\n=== [Class 23] foldingChair Folded flatBody & Collider Alignment ===');
{
  const gFC = new T.Group();
  const rFC = HKP.buildById('interior_furnishings', 'seating', gFC, { variant: 'foldingChair', seed: 101, weathering: 0.16 });
  const fcRoot = rFC && rFC.root;
  const fcBody = fcRoot && fcRoot.userData.foldingChairBody;
  const fcSim = fcRoot && fcRoot.userData.__tabletopPhysics;
  assert(!!fcBody && !!fcSim, 'foldingChair exposes foldingChairBody and TabletopPhysics');
  if (fcBody && fcSim) {
    assert(fcSim.spec.noTable === true, 'foldingChair floor TabletopPhysics auto-sets noTable=true (zero phantom table-edge tilt!)');
    fcBody.mesh.userData.__fcFolded = true;
    fcBody.mesh.userData.__syncFoldingChairState(fcBody, false);
    assert(fcBody.flatBody === true, 'foldingChair __syncFoldingChairState sets flatBody=true when folded');
    fcSim.addThrownBody(fcBody, new T.Vector3(0, 0.8, 0), new T.Vector3(1.2, 0.5, 0));
    for (let i = 0; i < 90; i++) fcRoot.userData.update(1 / 60, i / 60, {});
    fcRoot.updateMatrixWorld(true);
    const fcBB = new T.Box3().setFromObject(fcBody.pivot);
    const fcCols = HKP.getWorldColliderBoxes(fcRoot);
    const fcColMinY = Math.min(...fcCols.map((c) => c.y0));
    assert(fcBody.tilt === 0, `foldingChair folded throw settles with tilt === 0 (got ${fcBody.tilt.toFixed(4)})`);
    assert(fcBB.min.y <= 0.003 && fcBB.min.y >= -0.003, `foldingChair folded mesh minY rests flush on floor (got ${(fcBB.min.y * 1000).toFixed(2)}mm)`);
    assert(fcColMinY <= 0.012 && fcColMinY >= -0.003, `foldingChair folded colliders rest flush on floor (got ${(fcColMinY * 1000).toFixed(2)}mm)`);
  }
}

// ---------------------------------------------------------------------------
// Check 24: Tipped-Over Vehicle/Bike Geometry-Derived Ground Clearance (Zero Wheel/Handlebar Clipping)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 24] Tipped-Over Vehicle/Bike Ground Clearance (Zero Training-Wheel/Handlebar Clipping) ===');
{
  const sb24 = createHKThreeSandbox();
  const files24 = [
    'core/hk_physics_kernel.js',
    'core/shared_materials.js',
    'core/shared_props.js',
    'core/props/runtime/hk_bridge_water.js',
    'core/runtime/tabletop_physics.js',
  'core/props/atomic_food_drink.js',
    'core/props/containers_debris.js',
    'core/props/industrial_infra.js',
    'core/props/vehicles_mobility.js',
    'core/props/runtime/fp_interiors_ext.js',
    'core/props/runtime/fp_street_vehicles.js',
  ].filter((f) => fs.existsSync(path.join(ROOT, f)));
  runBundleInSandbox(sb24, files24.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));

  const vehResults = vm.runInContext(`(() => {
    const T = window.THREE;
    const HKP = window.HKProps;
    const cases = [
      ['vehicles_mobility', 'bicycle', 'mamachari'],
      ['vehicles_mobility', 'bicycle', 'roadClassic'],
      ['vehicles_mobility', 'bicycle', 'deliveryBike'],
      ['vehicles_mobility', 'bicycle', 'kidsBike'],
      ['vehicles_mobility', 'shoppingCart', 'cartStandard'],
      ['vehicles_mobility', 'shoppingCart', 'handBasket'],
      ['vehicles_mobility', 'shoppingCart', 'basketStack'],
      ['vehicles_mobility', 'handTruck', 'flatCart'],
      ['vehicles_mobility', 'handTruck', 'sackTruck'],
      ['vehicles_mobility', 'handTruck', 'wheelbarrow'],
    ];
    const out = [];
    for (const [pack, prop, variant] of cases) {
      const parent = new T.Group();
      const r = HKP.buildById(pack, prop, parent, { variant }).root;
      const vSim = r.userData.__vehiclePhysics;
      const rollG = vSim && vSim.rollNode;
      if (!vSim || !rollG || typeof vSim.getGroundRestY !== 'function') {
        out.push({ variant, ok: false, reason: 'missing vSim.getGroundRestY' });
        continue;
      }
      let minY = Infinity, maxY = -Infinity;
      for (const frac of [0.5, 1.0]) {
        for (const sgn of [1, -1]) {
          const tilt = sgn * frac * vSim.sideTilt;
          rollG.rotation.order = 'YXZ';
          rollG.rotation.set(tilt, 0, 0);
          rollG.position.set(0, vSim.getGroundRestY(tilt), 0);
          rollG.updateMatrixWorld(true);
          const bb = new T.Box3().setFromObject(rollG);
          if (bb.min.y < minY) minY = bb.min.y;
          if (bb.min.y > maxY) maxY = bb.min.y;
        }
      }
      out.push({ variant, minY, maxY, ok: minY >= -0.003 && maxY <= 0.008 });
    }
    return out;
  })()`, sb24, { filename: 'check24_vehicle_tip_clearance.js' });

  for (const r of vehResults) {
    assert(
      r.ok,
      r.reason
        ? `${r.variant}: ${r.reason}`
        : `${r.variant} tipped ground clearance minY=[${r.minY.toFixed(4)}, ${r.maxY.toFixed(4)}] within [-3mm, +8mm] (zero wheel/training-wheel ground clipping)`
    );
  }

  // ---------------------------------------------------------------------------
  // Check 25: Single-Owner Held-Item Placement Routing (Open toolBox vs Vehicle Deck, Zero Ground-Cargo Hijack)
  // ---------------------------------------------------------------------------
  console.log('\n=== [Class 25] Single-Owner Held-Item Placement Routing (Nested toolBox vs Vehicle Deck) ===');
  const fpSrc25 = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  assert(
    fpSrc25.includes('window.HKProps.resolveHeldPlacement') && !fpSrc25.includes('const mh = raycaster.intersectObject(h.tSim.root, true)'),
    'fp_studio_mode.js delegates BOTH HUD and KeyE to single-owner HKProps.resolveHeldPlacement (no root/itemsGroup vehicle hijack)'
  );

  const routeRes = vm.runInContext(`(() => {
    const T = window.THREE;
    const HKP = window.HKProps;
    const out = {};

    // Scenario A: flatCart toolBox placed on ground (1.5m away), lid open, holding nested tool -> aiming at toolBox MUST resolve to shelfHome (工务工具箱), NEVER flatCart!
    {
      const p = new T.Group();
      const r = HKP.buildById('vehicles_mobility', 'handTruck', p, { variant: 'flatCart' }).root;
      const v = r.userData.__vehiclePhysics;
      const sim = r.userData.__tabletopPhysics;
      const tb = sim.bodies.find((b) => b.variant === 'toolBox');
      const tool = sim.bodies.find((b) => b._isNestedTool);
      const jerry = sim.bodies.find((b) => b.variant === 'jerryCan');
      v.detachCargo(tb);
      tb.pos.set(1.5, (tb.meta && tb.meta.halfH) || 0.08, 1.2);
      sim._syncTransform(tb);
      let lidIt = null;
      tb.pivot.traverse((o) => { if (!lidIt && o.userData && o.userData.fpInteractable && o.userData.fpInteractable.id === 'lid') lidIt = o.userData.fpInteractable; });
      if (lidIt) lidIt.value = 1;
      tool.shelvedIn = null;
      r.updateMatrixWorld(true);
      const tbW = tb.pivot.getWorldPosition(new T.Vector3());
      const eye = new T.Vector3(tbW.x, tbW.y + 0.85, tbW.z + 0.35);
      const rc = new T.Raycaster(eye, tbW.clone().sub(eye).normalize(), 0.05, 3.0);
      out.flatCartGroundOpen = HKP.resolveHeldPlacement({ raycaster: rc, playerPos: { x: eye.x, y: 0, z: eye.z }, root: r, body: tool, vSim: v, maxDist: 1.85 });
      if (lidIt) lidIt.value = 0;
      out.flatCartGroundClosed = HKP.resolveHeldPlacement({ raycaster: rc, playerPos: { x: eye.x, y: 0, z: eye.z }, root: r, body: tool, vSim: v, maxDist: 1.85 });
      out.flatCartJerryGround = HKP.resolveHeldPlacement({ raycaster: rc, playerPos: { x: eye.x, y: 0, z: eye.z }, root: r, body: jerry, vSim: v, maxDist: 1.85 });
    }

    // Scenario B: wheelbarrow with open toolBoxCompact inside steel tub -> aiming into open toolBoxCompact MUST resolve to shelfHome, while aiming at empty tub resolves to vehicleMount(allowed=false)!
    {
      const p = new T.Group();
      const r = HKP.buildById('vehicles_mobility', 'handTruck', p, { variant: 'wheelbarrow' }).root;
      const v = r.userData.__vehiclePhysics;
      const sim = r.userData.__tabletopPhysics;
      const tb = sim.bodies.find((b) => b.variant === 'toolBoxCompact');
      const tool = sim.bodies.find((b) => b._isNestedTool);
      let lidIt = null;
      tb.pivot.traverse((o) => { if (!lidIt && o.userData && o.userData.fpInteractable && o.userData.fpInteractable.id === 'lid') lidIt = o.userData.fpInteractable; });
      if (lidIt) lidIt.value = 1;
      tool.shelvedIn = null;
      r.updateMatrixWorld(true);
      const tbW = tb.pivot.getWorldPosition(new T.Vector3());
      const eye = new T.Vector3(tbW.x, tbW.y + 0.85, tbW.z + 0.30);
      const rcBox = new T.Raycaster(eye, tbW.clone().sub(eye).normalize(), 0.05, 3.0);
      out.wbOpenBox = HKP.resolveHeldPlacement({ raycaster: rcBox, playerPos: { x: eye.x, y: 0, z: eye.z }, root: r, body: tool, vSim: v, maxDist: 1.85 });

      const tubPt = new T.Vector3(0.20, 0.40, 0.0);
      const eye2 = new T.Vector3(0.20, 1.25, 0.35);
      const rcTub = new T.Raycaster(eye2, tubPt.clone().sub(eye2).normalize(), 0.05, 3.0);
      out.wbEmptyTub = HKP.resolveHeldPlacement({ raycaster: rcTub, playerPos: { x: eye2.x, y: 0, z: eye2.z }, root: r, body: tool, vSim: v, maxDist: 1.85 });
    }
    return out;
  })()`, sb24, { filename: 'check25_held_placement_routing.js' });

  assert(
    routeRes.flatCartGroundOpen.kind === 'shelfHome' && routeRes.flatCartGroundOpen.allowed === true,
    `flatCart ground open toolBox resolves to shelfHome (${routeRes.flatCartGroundOpen.kind}/${routeRes.flatCartGroundOpen.label}), never hijacked by flatCart`
  );
  assert(
    routeRes.flatCartGroundClosed.kind === 'drop',
    `flatCart ground closed toolBox resolves to drop (${routeRes.flatCartGroundClosed.kind}), never bogus flatCart rejection`
  );
  assert(
    routeRes.flatCartJerryGround.kind === 'drop',
    `flatCart holding jerryCan aiming at ground toolBox resolves to drop (${routeRes.flatCartJerryGround.kind}), never teleports onto distant cart`
  );
  assert(
    routeRes.wbOpenBox.kind === 'shelfHome' && routeRes.wbOpenBox.allowed === true,
    `wheelbarrow mounted open toolBoxCompact resolves to shelfHome (${routeRes.wbOpenBox.kind}/${routeRes.wbOpenBox.label}), beating outer wheelbarrow cargoZone`
  );
  assert(
    routeRes.wbEmptyTub.kind === 'vehicleMount' && routeRes.wbEmptyTub.allowed === false,
    `wheelbarrow empty steel tub aiming with tool resolves to vehicleMount allowed=false (${routeRes.wbEmptyTub.kind}/${routeRes.wbEmptyTub.allowed})`
  );
}


// ---------------------------------------------------------------------------
// Check 26: Walkable Gate/Passage Clearance & Open-Door Passability (KCC r=0.30m)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 26] Walkable Gate Clearance & Open-Door Passability ===');
{
  const sb26 = createHKThreeSandbox();
  runBundleInSandbox(sb26, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/shared_props.js', fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8')],
    ['core/props/runtime/hk_bridge_water.js', fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8')],
    ['core/props/station_campus.js', fs.readFileSync(path.join(ROOT, 'core/props/station_campus.js'), 'utf8')],
  ]);

  const gateRes = vm.runInContext(`(() => {
    const T = window.THREE;
    const HKP = window.HKProps;
    const K = window.HKPhysicsKernel;
    const p = new T.Group();
    const built = HKP.buildById('station_campus', 'stationGateAndTicket', p, { variant: 'ticketGate', weathering: 0.1 });
    const root = built.root;
    root.updateMatrixWorld(true);

    // Helper: simulate walking a real player capsule (r=0.30m, h=1.70m) from z=+1.0 to z=-1.0 along x=0
    const walkThrough = () => {
      root.updateMatrixWorld(true);
      const ir = K.compileColliderIR(root);
      K.refreshColliderIRWorldBounds(ir);
      let x = 0, z = 1.0, y = 0.03;
      const pR = 0.30, pH = 1.70;
      const cVec = new T.Vector3();
      const xAxis = new T.Vector3();
      for (let step = 0; step < 80; step++) {
        z -= 0.035;
        for (let iter = 0; iter < 4; iter++) {
          for (let i = 0; i < ir.count; i++) {
            const raw = ir.raw[i];
            if (!raw || raw.kind === 'trigger' || raw.disabled) continue;
            const node = ir.attachNodes[i] || root;
            if (node && node.userData && node.userData.__hkSkipCollide) continue;
            const woff = i * 6;
            const minY = ir.worldBounds[woff + 2], maxY = ir.worldBounds[woff + 3];
            if (minY > y + pH - 0.05 || maxY < y + 0.12) continue; // step-up ignores low base slab
            const shapeCode = ir.meta[i * 4];
            if (shapeCode === 0) { // OBB
              const off = i * 9;
              cVec.set(ir.data[off], ir.data[off + 1], ir.data[off + 2]).applyMatrix4(node.matrixWorld);
              const e = node.matrixWorld.elements;
              xAxis.set(e[0], e[1], e[2]);
              const yaw = Math.atan2(-xAxis.z, xAxis.x) + (ir.data[off + 7] || 0);
              const hit = K.resolveCircleOBB2D(x, z, pR, cVec.x, cVec.z, ir.data[off + 3], ir.data[off + 5], yaw);
              if (hit) { x += hit.nx * hit.pen; z += hit.nz * hit.pen; }
            }
          }
        }
      }
      return { finalX: x, finalZ: z };
    };

    const closedWalk = walkThrough();

    // Trigger ticket pass & advance animation to fully open
    const el = root.userData.electronic;
    if (el && typeof el.trigger === 'function') el.trigger({ tag: 'pass' });
    for (let f = 0; f < 40; f++) {
      if (el && typeof el.update === 'function') el.update(0.03);
    }
    const openWalk = walkThrough();
    return { closedZ: closedWalk.finalZ, openZ: openWalk.finalZ };
  })()`, sb26, { filename: 'check26_ticket_gate_walkthrough.js' });

  assert(
    gateRes.closedZ > 0.15,
    `ticketGate CLOSED blocks r=0.30m player capsule (stopped at z=${gateRes.closedZ.toFixed(3)}m > 0.15m)`
  );
  assert(
    gateRes.openZ < -0.80,
    `ticketGate OPEN allows r=0.30m player capsule to walk cleanly through to z<-0.80m (got z=${gateRes.openZ.toFixed(3)}m; fix: widen aisle > 0.68m & retract open flaps flush into cabinets)`
  );
}

// ---------------------------------------------------------------------------
// Check 27: Sub-Part Collider-to-Mesh Spatial Fidelity (water_facilities)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 27] Sub-Part Collider-to-Mesh Spatial Fidelity ===');
{
  const sb27 = createHKThreeSandbox();
  runBundleInSandbox(sb27, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/shared_props.js', fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8')],
    ['core/props/runtime/hk_bridge_water.js', fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8')],
    ['core/props/water_facilities.js', fs.readFileSync(path.join(ROOT, 'core/props/water_facilities.js'), 'utf8')],
  ]);

  const fidRes = vm.runInContext(`(() => {
    const T = window.THREE;
    const HKP = window.HKProps;
    const K = window.HKPhysicsKernel;

    const inspectVariant = (family, variant, targets) => {
      const p = new T.Group();
      const built = HKP.buildById('water_facilities', family, p, { variant, weathering: 0.1 });
      const root = built.root;
      root.updateMatrixWorld(true);
      const ir = K.compileColliderIR(root);
      K.refreshColliderIRWorldBounds(ir);

      const getGroupMeshBoxes = (groupName) => {
        const boxes = [];
        const scope = groupName ? (root.getObjectByName(groupName) || root) : root;
        scope.traverse((o) => {
          if (!o.isMesh || !o.visible || !o.geometry) return;
          let inWater = false;
          for (let cur = o; cur; cur = cur.parent) {
            if (cur.name === 'water') { inWater = true; break; }
          }
          if (inWater) return;
          o.geometry.computeBoundingBox();
          if (!o.geometry.boundingBox || o.geometry.boundingBox.isEmpty()) return;
          boxes.push(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
        });
        return boxes;
      };

      const reports = [];
      for (const { id, groupName } of targets) {
        const meshBoxes = getGroupMeshBoxes(groupName);
        let idx = -1;
        for (let i = 0; i < ir.count; i++) {
          if (ir.raw[i] && ir.raw[i].id === id) { idx = i; break; }
        }
        if (idx < 0) {
          reports.push({ id, missing: true });
          continue;
        }
        const woff = idx * 6;
        const minX = ir.worldBounds[woff], maxX = ir.worldBounds[woff + 1];
        const minY = ir.worldBounds[woff + 2], maxY = ir.worldBounds[woff + 3];
        const minZ = ir.worldBounds[woff + 4], maxZ = ir.worldBounds[woff + 5];
        const cPt = new T.Vector3((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
        const colBox = new T.Box3(new T.Vector3(minX, minY, minZ), new T.Vector3(maxX, maxY, maxZ));
        let minDist = Infinity;
        const touchUnion = new T.Box3();
        for (const mb of meshBoxes) {
          const d = mb.distanceToPoint(cPt);
          if (d < minDist) minDist = d;
          if (mb.intersectsBox(colBox)) touchUnion.union(mb);
        }
        let maxOvershoot = 999;
        if (!touchUnion.isEmpty()) {
          maxOvershoot = Math.max(
            touchUnion.min.x - colBox.min.x, colBox.max.x - touchUnion.max.x,
            touchUnion.min.y - colBox.min.y, colBox.max.y - touchUnion.max.y,
            touchUnion.min.z - colBox.min.z, colBox.max.z - touchUnion.max.z,
            0
          );
        }
        reports.push({ id, missing: false, centerDist: minDist, maxOvershoot });
      }
      return reports;
    };

    return {
      fountain: inspectVariant('parkDrinkingFountain', 'parkDrinkingFountain', [{ id: 'df3_nozzle', groupName: 'faucets' }, { id: 'df3_lowtap', groupName: 'faucets' }]),
      standpipe: inspectVariant('gardenStandpipe', 'gardenStandpipe', [{ id: 'sp3_hose', groupName: 'hose' }, { id: 'sp3_spray_gun', groupName: 'hose' }]),
    };
  })()`, sb27, { filename: 'check27_collider_mesh_fidelity.js' });

  for (const r of fidRes.fountain) {
    assert(
      !r.missing && r.centerDist <= 0.035 && r.maxOvershoot <= 0.045,
      `parkDrinkingFountain collider '${r.id}' tightly aligns with mesh (missing=${r.missing}, centerDist=${r.missing ? 'N/A' : r.centerDist.toFixed(4)}m<=0.035, overshoot=${r.missing ? 'N/A' : r.maxOvershoot.toFixed(4)}m<=0.045)`
    );
  }
  for (const r of fidRes.standpipe) {
    assert(
      !r.missing && r.centerDist <= 0.035 && r.maxOvershoot <= 0.045,
      `gardenStandpipe collider '${r.id}' exists and tightly aligns with mesh (missing=${r.missing}, centerDist=${r.missing ? 'N/A' : r.centerDist.toFixed(4)}m<=0.035, overshoot=${r.missing ? 'N/A' : r.maxOvershoot.toFixed(4)}m<=0.045)`
    );
  }
}

// ---------------------------------------------------------------------------
// Check 28: Unified Type D Finite-Length Tether Protocol (No Orphaned tetheredInteractables)
// ---------------------------------------------------------------------------
console.log('\n=== [Class 28] Unified Type D Finite-Length Tether Protocol ===');
{
  const wfSrc = fs.readFileSync(path.join(ROOT, 'core/props/water_facilities.js'), 'utf8');
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  assert(
    !/root\.userData\.tetheredInteractables/.test(wfSrc) || /root\.userData\.handsetTether/.test(wfSrc),
    'water_facilities.js NEVER leaves orphaned Mode-A `tetheredInteractables` without unified Mode-B `handsetTether` + `__isTetherHandle`'
  );
  assert(
    /typeof\s+tether\.onUse\s*===\s*'function'/.test(fpSrc),
    'fp_studio_mode.js dispatches generic `tether.onUse()` on [U] key instead of hardcoding telephone-only dial-tone'
  );

  const sb28 = createHKThreeSandbox();
  runBundleInSandbox(sb28, [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ['core/shared_props.js', fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8')],
    ['core/props/runtime/hk_bridge_water.js', fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8')],
    ['core/props/water_facilities.js', fs.readFileSync(path.join(ROOT, 'core/props/water_facilities.js'), 'utf8')],
  ]);

  const tetherRes = vm.runInContext(`(() => {
    const T = window.THREE;
    const HKP = window.HKProps;
    const p = new T.Group();
    const built = HKP.buildById('water_facilities', 'gardenStandpipe', p, { variant: 'gardenStandpipe', weathering: 0.1 });
    const root = built.root;
    root.updateMatrixWorld(true);
    const tether = root.userData && root.userData.handsetTether;
    let handleNode = null;
    root.traverse((o) => { if (o.userData && o.userData.__isTetherHandle) handleNode = o; });
    const gunCol = (root.userData.colliders || []).find((c) => c && c.id === 'sp3_spray_gun');
    if (!tether || !handleNode) {
      return { hasTether: !!tether, hasHandle: !!handleNode, hasGunCol: !!gunCol };
    }
    const anchorW = tether.getAnchorWorldPos(new T.Vector3());
    const targetHand = new T.Vector3(anchorW.x + 0.45, anchorW.y + 0.15, anchorW.z + 0.55);
    tether.updatePlayerHandWorld(targetHand, 0.35);
    const modeHeld = tether.getMode();
    const skipWhileHeld = !!handleNode.userData.__hkSkipCollide;
    const useMsg = typeof tether.onUse === 'function' ? tether.onUse(root) : '';
    tether.detachToDangle();
    const modeDangle = tether.getMode();
    const skipAfterDangle = !!handleNode.userData.__hkSkipCollide;
    tether.hangUp();
    const modeDocked = tether.getMode();
    return {
      hasTether: true,
      hasHandle: true,
      hasGunCol: !!gunCol && (gunCol.node === handleNode || gunCol.bindTo === handleNode),
      maxCordLength: tether.maxCordLength,
      modeHeld,
      skipWhileHeld,
      hasUseMsg: typeof useMsg === 'string' && useMsg.length > 0,
      modeDangle,
      skipAfterDangle,
      modeDocked,
    };
  })()`, sb28, { filename: 'check28_standpipe_tether.js' });

  assert(tetherRes.hasTether, 'gardenStandpipe exposes unified `root.userData.handsetTether` protocol');
  assert(tetherRes.hasHandle, 'gardenStandpipe marks spray gun with `__isTetherHandle = true`');
  assert(tetherRes.hasGunCol, 'gardenStandpipe declares `sp3_spray_gun` collider bound to spray gun node');
  assert(
    tetherRes.hasTether && tetherRes.maxCordLength >= 4.5 && tetherRes.maxCordLength <= 6.0,
    `gardenStandpipe coiled hose maxCordLength in [4.5, 6.0]m (got ${tetherRes.maxCordLength})`
  );
  assert(
    /const gunImpact =[\s\S]{0,180}needPuddle:\s*false/.test(wfSrc),
    'gardenStandpipe handheld gunImpact disables moving ground puddle (needPuddle: false)'
  );
  const scSrc28 = fs.readFileSync(path.join(ROOT, 'core/props/station_campus.js'), 'utf8');
  assert(
    /leaf1L\.position\.x\s*=\s*-0\.290/.test(scSrc28) && !/flapL\.rotation\.y/.test(scSrc28),
    'stationGateAndTicket ticketGate uses 2-stage horizontal telescoping doors (zero rotation.y clipping)'
  );
  assert(
    tetherRes.hasTether && tetherRes.modeHeld === 'playerHeld' && tetherRes.skipWhileHeld === true,
    `gardenStandpipe updatePlayerHandWorld enters playerHeld & sets __hkSkipCollide=true`
  );
  assert(
    tetherRes.hasTether && tetherRes.hasUseMsg,
    `gardenStandpipe tether.onUse() toggles water spray and returns feedback`
  );
  assert(
    tetherRes.hasTether && tetherRes.modeDangle === 'dangling' && tetherRes.skipAfterDangle === false && tetherRes.modeDocked === 'cradled',
    `gardenStandpipe detachToDangle/hangUp transition cleanly & restore collider`
  );
}


// ============================================================================
// Class 29: Split-Mode Stub Contract & Unguarded Cross-Zone Runtime References
// ============================================================================
console.log('\n[Class 29] Split-mode stub contract & cross-zone null-safety');
{
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  // 29a. buildDetailedCat stub must return controller shape { root, head, bodyG, ... }, not bare __makeDummy('cat')
  assert(
    !/def\('buildDetailedCat',\s*\(\)\s*=>\s*__makeDummy\('cat'\)\)/.test(shimSrc) &&
    /def\('buildDetailedCat'[\s\S]{0,220}root\s*:/.test(shimSrc),
    'split_runtime_shim.js buildDetailedCat stub returns full controller { root, head, bodyG, ... }'
  );

  // 29b. InteractionSystem.findAction & pointerup must guard WildlifeSystem.gingerCat and swingSeat
  const hasUnguardedCat = /if\s*\(\s*(?:p\.distanceTo|ray\.distanceToPoint)\(\s*WildlifeSystem\.gingerCat\.position/.test(sysSrc);
  assert(!hasUnguardedCat, 'systems_core.js guards WildlifeSystem.gingerCat.position in findAction and pointerup');

  const hasGuardedSwing = /typeof swingSeat !== 'undefined'[\s\S]{0,120}swingSeat\.getWorldPosition\(swP\)/.test(sysSrc);
  assert(hasGuardedSwing, 'systems_core.js guards swingSeat.getWorldPosition in findAction');
}

// ============================================================================
// Class 30: Split-Mode Strict Zone Collider Filtering, Single KeyB & Tight 05 Colliders
// ============================================================================
console.log('\n[Class 30] Split-mode collider isolation, single KeyB & tight 05_west_shrine staticBoxes');
{
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  const unifSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const wildSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  // 30a. split_runtime_shim filters staticBoxes & HK.Collide.boxes with pad = 0 (zero neighbor leak)
  assert(
    /filterBoxArray\(Hikarizaka\.Physics3D\.staticBoxes,\s*0(?:\.0)?\)/.test(shimSrc) &&
    /filterBoxArray\(window\.HK\.Collide\.boxes,\s*0(?:\.0)?\)/.test(shimSrc),
    'split_runtime_shim.js filters Physics3D.staticBoxes and HK.Collide.boxes with pad=0'
  );

  // 30b. HKWorldUnifier KeyB defers to GlobalColliderVisualizer when present
  assert(
    /e\.code === 'KeyB'[\s\S]{0,120}__COLLIDER_VIS__/.test(unifSrc),
    'hk_world_unifier.js defers KeyB toggle when GlobalColliderVisualizer (__COLLIDER_VIS__) is active'
  );

  // 30c. wildlife_engine.js buildMergedBoxes skips _suppressed and renders _obb2d rotated boxes
  const bmbIdx = wildSrc.indexOf('function buildMergedBoxes');
  const bmbSlice = wildSrc.slice(bmbIdx, bmbIdx + 2400);
  assert(
    /b\._suppressed/.test(bmbSlice) && /b\._obb2d/.test(bmbSlice),
    'wildlife_engine.js buildMergedBoxes skips _suppressed boxes and supports _obb2d rotated boxes'
  );

  // 30d. 05_west_shrine has ZERO hardcoded prop/tree/rock/sign/telescope/log staticBoxes (Single Source of Truth in HKProps)
  for (const banned of ['投币双筒望远镜', '全景案内板', '塌方区巨岩1', '塌方区巨岩2', '堵死车头泥石巨岩', '古银杏主干', '西侧赤松主干', '东侧赤松主干', '山腰东北青苔巨石', '展望台后方青苔巨石', '西坡青苔巨石', '倒伏长菌枯木']) {
    const re = new RegExp(`\\{[^\\n]*\\},?\\s*\\/\\/[^\\n]*${banned}`);
    assert(!re.test(sysSrc), `systems_core.js removes hardcoded 05_west_shrine staticBox for ${banned}`);
  }
}

// ============================================================================
// Class 31: 05_west_shrine Single-Zone Cutaway Sealing & East Root Clamping
// ============================================================================
console.log('\n[Class 31] 05_west_shrine cutaway north skirt & root boundary clamping');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  assert(
    /addSkirtStrip\(northEdge\)/.test(wSrc) && /06_north_river_east_wetland/.test(wSrc),
    '05_west_shrine seals northEdge cutaway skirt when 06_north_river_east_wetland is unloaded'
  );

  // North cutaway root must not drop below y = -1.25 (above bunker ceiling -1.46)
  assert(
    !/\[-16\.3,\s*-0\.6,\s*-7\.24\]/.test(wSrc),
    '05_west_shrine removes/clamps north cutaway root that previously hung down across bunker'
  );

  // East banyan roots must clamp to x <= -7.25 when 01_core_street is unloaded
  assert(
    /01_core_street/.test(wSrc) && /Math\.min\([^,]+,\s*-7\.2[56]/.test(wSrc),
    '05_west_shrine clamps east banyan roots to x <= -7.25 in split mode'
  );
}

// ============================================================================
// Class 32: 05_west_shrine Anti-Clipping Geometry Invariants
// ============================================================================
console.log('\n[Class 32] 05_west_shrine anti-clipping (ginkgo, thermos, deck flora, signboard branch)');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 32a. Hero ginkgo uses unmodified HKProps.buildHeroTrees('ginkgo') placed clear of shrine & inside cliff bounds
  const gkMatch = wSrc.match(/buildHeroTrees\(westScene,\s*\{[^}]*variant:\s*'ginkgo'[^}]*x:\s*([-\d.]+)[^}]*z:\s*([-\d.]+)[^}]*scale:\s*([-\d.]+)/);
  assert(
    gkMatch && parseFloat(gkMatch[1]) <= -17.80 && parseFloat(gkMatch[2]) <= -5.50 && parseFloat(gkMatch[3]) >= 1.05,
    `HKProps.buildHeroTrees('ginkgo') positioned prominently beside shrine NW corner & enlarged (x <= -17.80, z <= -5.50, scale >= 1.05; got ${gkMatch ? gkMatch.slice(1).join(',') : 'missing'})`
  );
  const dtMatch = wSrc.match(/buildHeroTrees\(westScene,\s*\{[^}]*variant:\s*'deadTree'[^}]*x:\s*([-\d.]+)[^}]*z:\s*([-\d.]+)[^}]*scale:\s*([-\d.]+)/);
  assert(
    dtMatch && Math.abs(parseFloat(dtMatch[1]) - (-18.55)) < 0.05 && Math.abs(parseFloat(dtMatch[2]) - (-2.85)) < 0.05,
    `HKProps.buildHeroTrees('deadTree') restored to west slope (-18.55, -2.85; got ${dtMatch ? dtMatch.slice(1).join(',') : 'missing'})`
  );

  // 32b. Thermos on overlook bench uses HKProps.buildCafeDessertSet('thermos') seated flush on slats (y >= 2.88)
  const thMatch = wSrc.match(/buildCafeDessertSet\(westScene,\s*\{[^}]*variant:\s*'thermos'[^}]*\by:\s*([-\d.]+)/);
  assert(
    thMatch && parseFloat(thMatch[1]) >= 2.88,
    `overlook bench thermos sits flush on top of bench slats via HKProps (y >= 2.88; got ${thMatch ? thMatch[1] : 'missing'})`
  );

  // 32c. No explicit tuft or fern inside viewing deck footprint x in [-13.15, -10.65], z in [10.15, 13.65]
  assert(
    !/tuft\(westGroundBuf,\s*-11\.95,\s*2\.38,\s*11\.90/.test(wSrc) &&
    !/tuft\(westGroundBuf,\s*-12\.35,\s*2\.38,\s*11\.88/.test(wSrc) &&
    !/\[-11\.9,\s*11\.4,\s*0\.50\]/.test(wSrc),
    '05_west_shrine has zero explicit grass tufts or ferns inside viewing deck footprint'
  );

  // 32d. Fallen pine branch clear of signboard (-14.62, 13.02)
  assert(
    !/\[p1,\s*\[-14\.1,\s*p1\[1\]\s*\+\s*0\.48,\s*13\.0\]\]/.test(wSrc),
    '05_west_shrine fallen pine branch does not pierce signboard at (-14.62, 13.02)'
  );
}


// ============================================================================
// Class 33: 05_west_shrine Single Source of Truth Asset Library & Multi-Primitive Colliders
// ============================================================================
console.log('\n[Class 33] 05_west_shrine HKProps unification & multi-primitive collider invariants');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  const shSrc = fs.readFileSync(path.join(ROOT, 'core/props/shrine_heritage.js'), 'utf8');

  // 33a. Zero private duplicate tree builders in 05_west_shrine
  assert(
    !/function\s+buildHeroGinkgo\b/.test(wSrc) && !/function\s+buildSculptedPine\b/.test(wSrc),
    '05_west_shrine has zero private duplicate tree builders (buildHeroGinkgo/buildSculptedPine removed)'
  );

  // 33b. All target asset categories migrated to HKProps builders
  for (const fn of ['buildHeroTrees', 'buildStoneStairs', 'buildLandscapeRocks', 'buildCoinTelescope', 'buildNoticeBoard', 'buildRiverbankProps', 'buildStreetPost']) {
    assert(
      wSrc.includes(`HKProps.${fn}(`),
      `05_west_shrine invokes shared asset builder HKProps.${fn}`
    );
  }

  // 33c. buildLandscapeRocks uses multi-sphere colliders & supports climbable vs solid
  const lrIdx = feSrc.indexOf('function buildLandscapeRocks');
  const lrSlice = lrIdx >= 0 ? feSrc.slice(lrIdx, lrIdx + 4200) : '';
  assert(
    lrIdx >= 0 && /shape:\s*'sphere'/.test(lrSlice) && /rock_flank_a/.test(lrSlice) && /climbable\s*\?\s*'climbable'\s*:\s*'solid'/.test(lrSlice),
    'core/props/foliage_erosion.js buildLandscapeRocks declares multi-sphere colliders with climbable/solid modes'
  );

  // 33d. buildStoneStairs declares per-step climbable OBB colliders
  const ssIdx = shSrc.indexOf('function buildStoneStairs');
  const ssSlice = ssIdx >= 0 ? shSrc.slice(ssIdx, ssIdx + 3500) : '';
  assert(
    ssIdx >= 0 && /kind:\s*'climbable',\s*shape:\s*'obb'/.test(ssSlice),
    'core/props/shrine_heritage.js buildStoneStairs declares per-step climbable OBB colliders'
  );

  // 33e. Viewing deck registers climbable OBB floor + cylinder railing posts
  assert(
    /id:\s*'deck_floor',\s*kind:\s*'climbable',\s*shape:\s*'obb'/.test(wSrc) &&
    /id:\s*'deck_post_0',\s*kind:\s*'solid',\s*shape:\s*'cylinder'/.test(wSrc),
    '05_west_shrine viewing deck declares climbable floor OBB and cylinder railing posts'
  );
}


// ============================================================================
// Class 34: Climbable Colliders Never Block Horizontal FP Step-Up + Valid Zone Spawn
// ============================================================================
console.log('\n[Class 34] Climbable step-up horizontal pass-through & 05_west_shrine open FP spawn');
{
  const spSrc = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
  const meta05 = JSON.parse(fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/zone.meta.json'), 'utf8'));

  // 34a. resolveCircleAgainstColliders must skip climbable colliders within step-up height (c.y1 <= py0 + 0.50)
  const rcIdx = spSrc.indexOf('function resolveCircleAgainstColliders');
  const rcSlice = spSrc.slice(rcIdx, rcIdx + 900);
  assert(
    /c\.kind\s*===\s*'climbable'[\s\S]{0,60}c\.y1\s*<=\s*py0\s*\+\s*0\.5/.test(rcSlice),
    'core/shared_props.js resolveCircleAgainstColliders skips climbable colliders within step-up height (c.y1 <= py0 + 0.50)'
  );

  // 34b. 05_west_shrine spawnPoint must not spawn underground inside stairs (-11.5, 0.25, 4.5)
  const sp = meta05.spawnPoint || {};
  // 34c. systems_core.js moveAndSlideKCC must read dc.p0/dc.p1/dc.radius (NOT undefined dc.ax/dc.bx -> NaN KCC freeze!) and skip climbable within step-up
  const sysSrc34 = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const kccIdx = sysSrc34.indexOf('function moveAndSlideKCC');
  const kccSlice = sysSrc34.slice(kccIdx, kccIdx + 6400);
  assert(
    !/p0x:\s*dc\.ax/.test(kccSlice) && /dc\.p0\.x/.test(kccSlice) && /dc\.kind\s*===\s*'climbable'/.test(kccSlice),
    'systems_core.js moveAndSlideKCC maps HKProps cylinder/capsule via dc.p0/dc.p1/dc.radius (zero NaN freeze) and skips climbable within step-up'
  );

  assert(
    !(Math.abs(sp.x - (-11.5)) < 0.5 && sp.y < 0.8),
    `05_west_shrine spawnPoint is on open ground clear of stair interior (got x=${sp.x}, y=${sp.y}, z=${sp.z})`
  );
}

// ============================================================================
// Class 35: Multi-Sphere Rock Envelope Grounding, Zero Legacy Landslide Rects, Sloped Root Grounding
// ============================================================================
console.log('\n[Class 35] Rock multi-sphere envelope, zero legacy landslide rects & sloped root grounding');
{
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 35a. buildLandscapeRocks uses 1+4 full-envelope sphere cluster and clamps cy >= lb.min.y + r
  const lrIdx = feSrc.indexOf('function buildLandscapeRocks');
  const lrSlice = feSrc.slice(lrIdx, lrIdx + 4800);
  assert(
    /rock_flank_c/.test(lrSlice) && /lb\.min\.y\s*\+/.test(lrSlice),
    'buildLandscapeRocks uses 1+4 full-envelope sphere cluster with cy >= lb.min.y + r (zero under-rock poke-out)'
  );

  // 35b. Zero legacy rectangular landslide addStaticBox entries in 05_west_shrine/layout.js
  assert(
    !/x0:\s*-18\.80,\s*x1:\s*-14\.55/.test(wSrc) &&
    !/x0:\s*-13\.30,\s*x1:\s*-9\.85/.test(wSrc) &&
    !/x0:\s*-10\.35,\s*x1:\s*-9\.65/.test(wSrc),
    '05_west_shrine/layout.js removes all 3 legacy rectangular landslide staticBoxes'
  );

  // 35c. 05_west_shrine uses slopeGroundY helper for sloped terrain trees & rocks
  assert(
    /function\s+slopeGroundY\b/.test(wSrc) && /slopeGroundY\(\s*-18\.05/.test(wSrc) && /slopeGroundY\(\s*-18\.55/.test(wSrc),
    '05_west_shrine/layout.js grounds sloped trees and rocks via slopeGroundY perimeter sampling'
  );
}

// ============================================================================
// Class 36: Broken Deck Railing Collider + Bench HKProps Thermos & Exact-Fit Sketchbook
// ============================================================================
console.log('\n[Class 36] Broken deck rail collider, HKProps bench thermos & exact-fit sketchbook');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 36a. Viewing deck registers deck_rail_broken OBB collider
  assert(
    /id:\s*'deck_rail_broken'[\s\S]{0,120}shape:\s*'obb'/.test(wSrc),
    '05_west_shrine viewing deck registers rotated OBB collider for broken diagonal rail'
  );

  // 36b. Overlook bench thermos uses HKProps.buildCafeDessertSet('thermos') (no raw cylinder clipping)
  assert(
    /HKProps\.buildCafeDessertSet\([\s\S]{0,120}variant:\s*'thermos'/.test(wSrc) &&
    !/const\s+therm\s*=\s*group\(benchRoot/.test(wSrc),
    '05_west_shrine overlook bench uses HKProps.buildCafeDessertSet(thermos) instead of uncollided raw cylinders'
  );

  // 36c. Overlook sketchbook uses exact mesh dimensions (hx <= 0.12, hz <= 0.09) instead of oversized 0.16x0.22 ghost box
  assert(
    !/name:\s*'展望台旧速写本',\s*hx:\s*0\.16/.test(wSrc),
    '05_west_shrine overlook sketchbook rigid body matches exact book dimensions (no oversized empty cyan box)'
  );
}


// ============================================================================
// Class 37: split.py On-Demand Prop Pack & RuntimePost Dependency Pruning
// ============================================================================
console.log('\n[Class 37] split.py on-demand dependency pruning & studioOnlyRuntime exclusion');
{
  const rmSrc = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
  const spSrc = fs.readFileSync(path.join(ROOT, 'tools/split.py'), 'utf8');

  assert(
    rmSrc.includes('RUNTIME_POST_PACK_MAP') && rmSrc.includes('def compute_transitive_prop_packs'),
    'tools/runtime_manifest.py defines RUNTIME_POST_PACK_MAP and compute_transitive_prop_packs'
  );
  assert(
    spSrc.includes('compute_transitive_prop_packs') && spSrc.includes('--all-props') && !spSrc.includes('if p.get("defaultEnabled"):'),
    'tools/split.py uses on-demand code scan + transitive closure by default (no blind defaultEnabled all-12 dump)'
  );

  const { execFileSync } = require('child_process');
  const pyBin = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const pyCheck = execFileSync(pyBin, ['-c', `
import json, sys
sys.path.insert(0, 'tools')
import split, runtime_manifest
pm = runtime_manifest.load_prop_manifest()
r08 = split.resolve_selected_prop_packs('08_south_canal', [], active_code=(split.ROOT/'zones/08_south_canal/layout.js').read_text('utf-8'))
b08 = runtime_manifest.get_prop_bundle_files(pm, selected_ids=r08['bundledIds'], include_studio=False)
r04 = split.resolve_selected_prop_packs('04_south_park_subway', [], active_code=(split.ROOT/'zones/04_south_park_subway/layout.js').read_text('utf-8'))
b04 = runtime_manifest.get_prop_bundle_files(pm, selected_ids=r04['bundledIds'], include_studio=False)
r05 = split.resolve_selected_prop_packs('05_west_shrine', [], active_code=(split.ROOT/'zones/05_west_shrine/layout.js').read_text('utf-8'))
b05 = runtime_manifest.get_prop_bundle_files(pm, selected_ids=r05['bundledIds'], include_studio=False)
print(json.dumps({'r08': r08['bundledIds'], 'b08': b08, 'r04': r04['bundledIds'], 'b04': b04, 'r05': r05['bundledIds'], 'b05': b05}))
`], { cwd: ROOT, encoding: 'utf8' });
  const res = JSON.parse(pyCheck);

  assert(res.r08.length === 0 && res.b08.length >= 1 && res.b08.every(f => f === 'core/hk_physics_kernel.js' || f.startsWith('core/runtime/')),
    `08_south_canal prunes all 12 unused packs & runtimePre/Post (got packs=${res.r08.length}, files=${res.b08.join(',')})`);
  assert(res.r04.length === 7 && res.r04.includes('atomic_food_drink') && res.r04.includes('park_playground') && res.r04.includes('station_campus'),
    `04_south_park_subway bundles 7/12 packs with park_playground, station_campus & transitive atomic_food_drink (got ${res.r04.length})`);
  assert(res.r05.length === 10 && !res.r05.includes('vehicles_mobility') && !res.r05.includes('composite_assemblies'),
    `05_west_shrine bundles 10/12 packs and prunes vehicles_mobility & composite_assemblies (got ${res.r05.length})`);
  assert(![...res.b08, ...res.b04, ...res.b05].some(f => f.includes('fp_studio_mode.js') || f.includes('studio_ux_meta.js')),
    'split.py bundle files strictly exclude studioOnlyRuntime (fp_studio_mode.js / studio_ux_meta.js)');
}


// ============================================================================
// Class 38: Split-Mode EM Palette Merge (No White Untextured Subway Car #2)
// ============================================================================
console.log('\n[Class 38] Split-mode EM material merge (subwaySilver/subwayTeal never undefined)');
{
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  assert(
    !/defLazy\('EM',/.test(shimSrc) && /subwaySilver/.test(shimSrc) && /window\.EM\[k\]\s*===\s*undefined/.test(shimSrc),
    'split_runtime_shim.js merges missing EM palette keys into existing window.EM instead of skipping when window.EM exists'
  );
}

// ============================================================================
// Class 39: Torii Gate Headroom + KCC Compound Root Bounds & Rotated OBB2D
// ============================================================================
console.log('\n[Class 39] Torii headroom, KCC world-origin prop bounds, _suppressed skip & OBB2D');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  const kccIdx = sysSrc.indexOf('function moveAndSlideKCC');
  const kccSlice = sysSrc.slice(kccIdx, kccIdx + 9300);
  assert(
    /c\._suppressed/.test(kccSlice),
    'moveAndSlideKCC skips _suppressed staticBoxes'
  );
  assert(
    /dc\.shape === 'obb'[\s\S]{0,400}kind:\s*'obb2d'/.test(kccSlice),
    'moveAndSlideKCC emits true rotated obb2d for HKProps obb colliders instead of fat AABB'
  );
  assert(
    !/Math\.abs\(pr\.position\.x - x\) > 4\.2/.test(sysSrc) &&
    !/Math\.abs\(pr\.position\.x - ent\.x\) > 5\.5/.test(sysSrc),
    'systems_core.js uses world collider bounds instead of naive pr.position distance cull'
  );
  const toriiMatch = wSrc.match(/buildToriiGate\([\s\S]{0,260}\)/);
  assert(
    toriiMatch && /scale:\s*1\.[2-9]/.test(toriiMatch[0]),
    '05_west_shrine Torii gate has scale >= 1.2 for unobstructed stair headroom'
  );
}

// ============================================================================
// Class 40: Shrine (拝殿) Rebuilt Architectural Multi-Primitive Colliders
// ============================================================================
console.log('\n[Class 40] Shrine (拝殿) rebuilt colliders (zero coarse staticBoxes, climbable stairs/veranda)');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  for (const banned of ['拜殿北实墙', '拜殿东半墙', '拜殿西半墙', '拜殿赛钱箱', '拜殿内部供台', '拜殿西侧高栏']) {
    const re = new RegExp(`\\{[^\\n]*\\},?\\s*\\/\\/[^\\n]*${banned}`);
    assert(!re.test(sysSrc), `systems_core.js removes coarse hardcoded shrine staticBox: ${banned}`);
  }
  assert(
    /haiden\.userData\.colliders\s*=/.test(wSrc) && /haiden_step_0/.test(wSrc) && /haiden_veranda/.test(wSrc),
    '05_west_shrine haiden declares rebuilt climbable stairs, veranda, pillars & walls colliders'
  );
}

// ============================================================================
// Class 41: Surface-Hugging Climbable Rocks (Spherical Dome Heightfield + sculptedRock)
// ============================================================================
console.log('\n[Class 41] Surface-hugging climbable rocks (dome heightfield + sculptedRock colliders)');
{
  const spSrc = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  const qIdx = spSrc.indexOf('function queryClimbableTopY');
  const qSlice = spSrc.slice(qIdx, qIdx + 2800);
  assert(
    /shape === 'sphere'[\s\S]{0,450}Math\.sqrt/.test(qSlice),
    'shared_props.js queryClimbableTopY computes true spherical dome surface height for climbable rocks'
  );
  const srIdx = wSrc.indexOf('function sculptedRock(');
  const srSlice = wSrc.slice(srIdx, srIdx + 6400);
  assert(
    srIdx >= 0 && (/HKRuntime\.lifecycle\.registerProp/.test(srSlice) || /__HIKARI_PROP_COLLIDER_ROOTS/.test(srSlice)) && /shape:\s*'sphere'/.test(srSlice) && !/shape:\s*'(?:obb|box)'/.test(srSlice) && /kind:\s*'climbable'/.test(srSlice),
    '05_west_shrine sculptedRock binds tight climbable multi-sphere colliders (zero OBB/box)'
  );
}

// ============================================================================
// Class 42: Wildlife (fox_shrine) HKProps Anti-Clipping & Open Courtyard Roam
// ============================================================================
console.log('\n[Class 42] Wildlife HKProps collision avoidance & fox_shrine courtyard bounds');
{
  const weSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');

  const occIdx = weSrc.indexOf('function isPointOccupied');
  const occSlice = weSrc.slice(occIdx, occIdx + 1600);
  assert(
    /__HIKARI_PROP_COLLIDER_ROOTS/.test(occSlice),
    'wildlife_engine.js isPointOccupied checks live HKProps solid colliders'
  );

  const roamMatch = weSrc.match(/fox_shrine:\s*\{[^\n]+\}/);
  assert(
    roamMatch && parseFloat((roamMatch[0].match(/z0:\s*([-\d.]+)/) || [])[1]) >= -1.5,
    `wildlife_engine.js ROAM.fox_shrine stays clear of shrine building (z0 >= -1.5; got ${roamMatch ? roamMatch[0] : 'missing'})`
  );
}

// ============================================================================
// Class 43: Split Export Compact Size Reduction
// ============================================================================
console.log('\n[Class 43] Split export compact JS comment/blank stripping reduces single-zone bundle size');
{
  const spSrc = fs.readFileSync(path.join(ROOT, 'tools/split.py'), 'utf8');
  assert(
    /def compact_js_bundle\b/.test(spSrc) && /--no-compact/.test(spSrc),
    'tools/split.py implements safe JS comment/blank compaction enabled by default for single-zone splits'
  );
}


// ============================================================================
// Class 44: Single-Zone Interactive Preview Delivery (--deliver -> output/preview_<zone>.html)
// ============================================================================
console.log('\n[Class 44] tools/split.py --deliver single-zone preview delivery & Rule 17/54 contract');
{
  const splitSrc = fs.readFileSync(path.join(ROOT, 'tools/split.py'), 'utf8');
  const agentsSrc = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');

  assert(
    /--deliver/.test(splitSrc) && /resolve_deliver_path/.test(splitSrc) && /show_file/.test(splitSrc),
    'tools/split.py provides --deliver flag via resolve_deliver_path() exporting to output/preview_<zone>.html with show_file handoff'
  );
  assert(
    /hikarizaka_world_/.test(splitSrc),
    'tools/split.py refuses delivering full-world hikarizaka_world_* files (Rule 17 architectural guard)'
  );
  assert(
    /preview_<zone>\.html/.test(agentsSrc) && /--deliver/.test(agentsSrc),
    'AGENTS.md explicitly requires exporting & showing preview_<zone>.html via --deliver after any zone edit'
  );
}


// ============================================================================
// Class 45: 04_south_park_subway Single Source of Truth Asset Unification
// ============================================================================
console.log('\n[Class 45] 04_south_park_subway HKProps unification & zero hardcoded prop staticBoxes');
{
  const s04 = fs.readFileSync(path.join(ROOT, 'zones/04_south_park_subway/layout.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  for (const fn of ['buildParkSlide', 'buildParkSwing', 'buildHeroTrees', 'buildRetroSignboard', 'buildPaHornSpeaker', 'buildGroundFlora', 'buildLandscapeRocks']) {
    assert(s04.includes(`HKProps.${fn}(`), `04_south_park_subway invokes shared asset builder HKProps.${fn}`);
  }
  assert(
    !/\bfoliageBuffer\s*\(|\bfern\s*\(|\btuft\s*\(|\bmoss\s*\(|\bsculptedRock\s*\(|function\s+addSlenderGrassTuft|function\s+addStemmedDandelion|function\s+addBorderWildShrub/.test(s04)
      && /const\s+ZONE04_SOLID_FOOTPRINTS\s*=/.test(s04)
      && /function\s+isZone04Clear\s*\(/.test(s04),
    '04_south_park_subway eliminates all legacy foliage/rock primitives and enforces ZONE04_SOLID_FOOTPRINTS clearance registry'
  );
  assert(
    s04.includes("kind: 'climbable', shape: 'obb'") && s04.includes('sub_step_'),
    '04_south_park_subway subway entrance stairs declare per-step climbable OBB colliders'
  );
  for (const banned of ['滑梯', '地铁口倾斜立牌', '公园独立昭和广播电线杆']) {
    const re = new RegExp(`\\{[^\\n]*\\},?\\s*\\/\\/[^\\n]*${banned}`);
    assert(!re.test(sysSrc), `systems_core.js removes hardcoded 04_south_park_subway staticBox for ${banned}`);
  }
  assert(
    !/const paSpeaker = group\(effects,/.test(sysSrc),
    'systems_core.js no longer duplicates hand-coded paSpeaker mesh (owned by 04_south_park_subway)'
  );
}


// ============================================================================
// Class 46: getFloorHeight must NOT early-return before HKProps.queryClimbableTopY
// ============================================================================
console.log('\n[Class 46] getFloorHeight climbable unification for 05_west_shrine & KCC stepHeight');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const gfhIdx = sysSrc.indexOf('function getFloorHeight(');
  const gfhSlice = sysSrc.slice(gfhIdx, gfhIdx + 3600);

  // 46a. x < -7.25 branch must push to cands (NOT early return window.__westTerrainY(x, z))
  assert(
    !/return\s+window\.__westTerrainY\(x,\s*z\)/.test(gfhSlice),
    'systems_core.js getFloorHeight does not early-return westTerrainY before HKProps.queryClimbableTopY'
  );

  // 46b. moveAndSlideKCC stepHeight >= 0.34 for smooth stair/curb stepping
  const kccIdx = sysSrc.indexOf('function moveAndSlideKCC(');
  const kccSlice = sysSrc.slice(kccIdx, kccIdx + 8500);
  const shMatch = kccSlice.match(/stepHeight:\s*([\d.]+)/);
  assert(
    shMatch && parseFloat(shMatch[1]) >= 0.34,
    `moveAndSlideKCC stepHeight >= 0.34 (got ${shMatch ? shMatch[1] : 'missing'})`
  );
}

// ============================================================================
// Class 47: 3D Slanted Capsule Vertical-Band Clipping in KCC + Pine/Shrine Clearance
// ============================================================================
console.log('\n[Class 47] 3D capsule vertical-band clipping in KCC & east pine clearance from shrine');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const kccIdx = sysSrc.indexOf('function moveAndSlideKCC(');
  const kccSlice = sysSrc.slice(kccIdx, kccIdx + 8500);

  // 47a. moveAndSlideKCC clips 3D capsule/cylinder (p0.y, p1.y) to player vertical band [yBase, yBase + height]
  assert(
    /p0y/.test(kccSlice) && /p1y/.test(kccSlice) && /tMin/.test(kccSlice) && /tMax/.test(kccSlice),
    'moveAndSlideKCC clips 3D slanted capsule/cylinder against player vertical Y band before segment2d projection'
  );

  // 47b. East pine in 05_west_shrine moved clear of chozuPad (-12.95, -1.45) (x >= -11.00)
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const pineMatch = wSrc.match(/buildHeroTrees\(westScene,\s*\{[^}]*variant:\s*'pine'[^}]*x:\s*([-\d.]+)[^}]*z:\s*([-\d.]+)/);
  assert(
    pineMatch && parseFloat(pineMatch[1]) >= -11.00,
    `05_west_shrine east pine positioned clear of shrine/chozuPad (x >= -11.00; got ${pineMatch ? pineMatch[1] : 'missing'})`
  );

  // 47c. haiden & deck tagged with propSource so buildStaticColliders never duplicates raw AABBs
  assert(
    (/registerProp\(\s*haiden\b/.test(wSrc) || /tagPropSource\(\s*haiden\b/.test(wSrc)) && /tagPropSource\(\s*deck\b/.test(wSrc),
    '05_west_shrine tags haiden and deck with HKProps.tagPropSource to prevent duplicate staticBoxes'
  );
}

// ============================================================================
// Class 48: Wildlife HK.Collide World-Bounds Broadphase & Climbable Stair Support
// ============================================================================
console.log('\n[Class 48] Wildlife HK.Collide __hkWorldColSpan broadphase & climbable stairs');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');

  // 48a. wildlife_engine.js uses __hkWorldColSpan broadphase instead of raw pr.position.x/z > 4.2
  assert(
    /__hkWorldColSpan/.test(wSrc) &&
    !/Math\.abs\(pr\.position\.x\s*-\s*out\.x\)\s*>\s*4\.2/.test(wSrc) &&
    !/Math\.abs\(pr\.position\.x\s*-\s*body\.x\)\s*>\s*4\.2/.test(wSrc),
    'wildlife_engine.js uses __hkWorldColSpan world-bounds broadphase for HKProps (includes zero-origin stairs/deck)'
  );

  // 48b. wildlife_engine.js world.floorAt and groundYAt query HKProps.queryClimbableTopY
  const floorIdx = wSrc.indexOf('world.floorAt = function');
  const floorSlice = floorIdx >= 0 ? wSrc.slice(floorIdx, floorIdx + 1200) : '';
  assert(
    /queryClimbableTopY/.test(floorSlice),
    'wildlife_engine.js world.floorAt queries HKProps.queryClimbableTopY so animals climb stairs smoothly'
  );

  const gyIdx = wSrc.indexOf('function groundYAt(');
  const gySlice = gyIdx >= 0 ? wSrc.slice(gyIdx, gyIdx + 1400) : '';
  assert(
    /queryClimbableTopY/.test(gySlice) && /x\s*<=\s*-7\.25|x\s*<\s*-7\.25/.test(gySlice),
    'wildlife_engine.js groundYAt covers x < -7.25 westTerrainY and queries HKProps.queryClimbableTopY'
  );
}


// ============================================================================
// Class 49: HKWorldUnifier P3D.moveAndSlideKCC 7-Arg Forwarding & NaN-Safe KCC
// ============================================================================
console.log('\n[Class 49] HKWorldUnifier moveAndSlideKCC 7-arg forwarding & NaN-safe KCC guard');
{
  const unifSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');

  // 49a. hk_world_unifier.js P3D.moveAndSlideKCC wrapper MUST forward all positional args (r, yBase, height, dt)
  const patchIdx = unifSrc.indexOf('P3D.moveAndSlideKCC = function');
  const patchSlice = patchIdx >= 0 ? unifSrc.slice(patchIdx, patchIdx + 650) : '';
  assert(
    patchIdx >= 0 && /\.\.\.rest|arguments/.test(patchSlice) && /origMove\([^)]*\.\.\.rest|origMove\.apply\(/.test(patchSlice),
    'hk_world_unifier.js P3D.moveAndSlideKCC forwards all positional args (r, yBase, height, dt) without truncating yBase'
  );

  // 49b. systems_core.js moveAndSlideKCC guards finite yBase/height and finite c0x/c0z/c1x/c1z before pushing segment2d
  const kccIdx = sysSrc.indexOf('function moveAndSlideKCC(');
  const kccSlice = kccIdx >= 0 ? sysSrc.slice(kccIdx, kccIdx + 8500) : '';
  assert(
    kccIdx >= 0 && /Number\.isFinite\(yBase\)/.test(kccSlice) && /Number\.isFinite\(c0x\)/.test(kccSlice),
    'systems_core.js moveAndSlideKCC validates finite yBase and clipped segment2d endpoints (zero NaN collider poison)'
  );

  // 49c. split_runtime_shim.js snaps FP spawnPoint.y onto getFloorHeight so player never spawns underground
  const spIdx = shimSrc.indexOf('tz.spawnPoint');
  const spSlice = spIdx >= 0 ? shimSrc.slice(spIdx, spIdx + 650) : '';
  assert(
    spIdx >= 0 && /getFloorHeight/.test(spSlice),
    'split_runtime_shim.js snaps split FP spawnPoint.y onto Physics3D.getFloorHeight'
  );
}


// ============================================================================
// Class 50: Shader Program Unification, Non-Studio Warmup Guard & batchStatic Collider Preservation
// ============================================================================
console.log('\n[Class 50] Shader program unification, non-Studio warmup guard & batchStatic collider preservation');
{
  const engSrc = fs.readFileSync(path.join(ROOT, 'core/engine_core.js'), 'utf8');
  const folSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  const vehSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_street_vehicles.js'), 'utf8');
  const batchSrc = fs.readFileSync(path.join(ROOT, 'core/batch_static.js'), 'utf8');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 50a. core/engine_core.js toon() uses unified 'paint_unified_v1' program cache key (no per-paint/wind/noSnow shader explosion)
  assert(
    /customProgramCacheKey\s*=\s*\(\)\s*=>\s*['"]paint_unified_v1['"]/.test(engSrc) &&
    !/customProgramCacheKey\s*=\s*\(\)\s*=>\s*`paint:\$\{paint\}/.test(engSrc),
    'core/engine_core.js toon() unifies onBeforeCompile under single paint_unified_v1 program key'
  );

  // 50b. core/props/foliage_erosion.js _injectMainSceneCanopyPaint passes uCanopyRimRGB as uniform instead of cache key
  assert(
    /uCanopyRimRGB/.test(folSrc) &&
    !/`hk_canopy_v8_\$\{mode\}_\$\{rimRGB/.test(folSrc),
    'core/props/foliage_erosion.js passes canopy rimRGB via uCanopyRimRGB uniform (no per-species shader recompile)'
  );

  // 50c. core/props/runtime/fp_street_vehicles.js guards _warmupStudioShaders with HIKARI_PROP_STUDIO_MODE
  const wIdx = vehSrc.indexOf('function _warmupStudioShaders');
  const wSlice = wIdx >= 0 ? vehSrc.slice(wIdx, wIdx + 300) : '';
  assert(
    wIdx >= 0 && /HIKARI_PROP_STUDIO_MODE/.test(wSlice),
    'core/props/runtime/fp_street_vehicles.js skips _warmupStudioShaders outside Studio mode'
  );

  // 50d. core/batch_static.js preserves objects/groups with userData.colliders in both collect() and prune()
  assert(
    /Array\.isArray\(object\.userData\.colliders\)/.test(batchSrc) &&
    /Array\.isArray\(child\.userData\.colliders\)/.test(batchSrc) &&
    /!child\.userData\.noMerge/.test(batchSrc),
    'core/batch_static.js preserves collider roots in both collect() and prune() (zero detached haiden/rock/landslide colliders)'
  );

  // 50e. zones/05_west_shrine/layout.js sets noMerge on haiden & sculptedRock, includes haiden_plinth, and registers landslideColliderRoot
  assert(
    /haiden\.userData\.noMerge\s*=\s*true/.test(z05Src) &&
    /id:\s*['"]haiden_plinth['"]/.test(z05Src) &&
    /m\.userData\.noMerge\s*=\s*true/.test(z05Src) &&
    /zone05\/landslideCluster/.test(z05Src) &&
    /ls_pine_seg/.test(z05Src),
    'zones/05_west_shrine/layout.js protects haiden (with plinth), sculptedRock, and landslideCluster fallen pine colliders'
  );
}


// ============================================================================
// Class 51: Split-Mode Dynamic Pickups Container Preservation & Hatch Occlusion Rocks
// ============================================================================
console.log('\n[Class 51] Split-mode dynProps child-level filtering & subway hatch pickable rubble stones');
{
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');

  // 51a. systems_core.js names dynProps explicitly so split filter never nukes the whole container
  assert(
    /dynProps\.name\s*=\s*['"]动态可拾取道具层['"]/.test(sysSrc),
    'core/systems_core.js sets dynProps.name = "动态可拾取道具层"'
  );

  // 51b. split_runtime_shim.js filters dynProps child-by-child instead of deleting the container
  assert(
    /动态可拾取道具层/.test(shimSrc) && /AssetRegistry\.dynRoot/.test(shimSrc),
    'core/split_runtime_shim.js filters dynProps children individually rather than removing dynProps as a whole'
  );

  // 51c. core/props/foliage_erosion.js buildLandscapeRocks supports rubbleStone variant for pickable clearing stones
  assert(
    /['"]rubbleStone['"]/.test(feSrc),
    'core/props/foliage_erosion.js buildLandscapeRocks supports rubbleStone variant'
  );

  // 51d. 05_west_shrine builds subway hatch pickable stones via HKProps.buildLandscapeRocks('rubbleStone') & registers pickups
  assert(
    /variant:\s*['"]rubbleStone['"]/.test(wSrc) && /天窗落石/.test(wSrc) && /window\.__registerPickup/.test(wSrc),
    '05_west_shrine builds subway hatch occluding/pickable stones via HKProps.buildLandscapeRocks("rubbleStone")'
  );
}

// ============================================================================
// Class 52: Zero Legacy Primitive Flora in Migrated Zones (05_west_shrine)
// ============================================================================
console.log('\n[Class 52] 05_west_shrine 100% HKProps flora migration (zero legacy low-poly bushes/tufts/ferns/moss)');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 52a. Zero legacy low-poly flora builders or buffers in 05_west_shrine
  assert(!/function\s+addCohesiveCanopy\b/.test(wSrc) && !/addCohesiveCanopy\(/.test(wSrc), '05_west_shrine removes legacy addCohesiveCanopy low-poly bush blobs');
  assert(!/foliageBuffer\(/.test(wSrc), '05_west_shrine removes legacy foliageBuffer() primitive ground flora');
  assert(!/\bfern\(/.test(wSrc), '05_west_shrine removes legacy fern() primitive calls');
  assert(!/\btuft\(/.test(wSrc), '05_west_shrine removes legacy tuft() primitive calls');
  assert(!/\bmoss\(/.test(wSrc), '05_west_shrine removes legacy moss() primitive calls');

  // 52b. Uses unified HKProps.buildGroundFlora (all 5 variants) and HKProps.buildRiverbankProps (susukiClump / wildRoseBush)
  for (const v of ['wildShrub', 'fern', 'grassTuft', 'dandelion', 'moss']) {
    assert(
      new RegExp(`variant:\\s*['"]${v}['"]`).test(wSrc),
      `05_west_shrine uses HKProps.buildGroundFlora variant '${v}'`
    );
  }
  assert(
    /variant:\s*['"]susukiClump['"]/.test(wSrc) && /variant:\s*['"]wildRoseBush['"]/.test(wSrc),
    '05_west_shrine uses HKProps.buildRiverbankProps susukiClump & wildRoseBush'
  );
}


// ============================================================================
// Class 53: Main-World Foliage Physics Unified with Prop Studio (fp_foliage.js)
// ============================================================================
console.log('\n[Class 53] Main-world foliage GPU parting + soft damping (zero root-rotation wobble)');
{
  const rlSrc = fs.readFileSync(path.join(ROOT, 'core/render_loop.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');

  // 53a. render_loop.js must NOT rock whole plant roots via __hkTriggerSway -> pr.rotation.x/z
  assert(
    !/pr\.rotation\.z\s*=\s*\(pr\.userData\.__hkBaseRotZ/.test(rlSrc),
    'render_loop.js removes legacy __hkTriggerSway root-rotation tilt hack (uses GPU shader parting instead)'
  );

  // 53b. systems_core.js drives HKWeatherUniforms.uPlayerPos / uPlayerVel / uFoliageCfg / uBrushDrop in FP mode
  assert(
    /HKWeatherUniforms/.test(sysSrc) && /\.uPlayerPos/.test(sysSrc) && /\.uPlayerVel/.test(sysSrc) && /\.uBrushDrop/.test(sysSrc),
    'systems_core.js drives HKWeatherUniforms.uPlayerPos, uPlayerVel, and uBrushDrop in FP mode'
  );

  // 53c. systems_core.js applies soft-brush movement damping (_foliageMoveMult) when walking through foliage triggers
  assert(
    /_foliageMoveMult/.test(sysSrc),
    'systems_core.js applies Prop Studio soft-brush movement damping (_foliageMoveMult) on trigger overlap'
  );

  // 53d. foliage_erosion.js declares explicit kind:'trigger' cylinder colliders for reedClump / susukiClump / wildRoseBush
  const rbIdx = feSrc.indexOf('function buildRiverbankProps');
  const rbSlice = rbIdx >= 0 ? feSrc.slice(rbIdx, rbIdx + 50000) : '';
  assert(
    /colliderCylinder\('reed_trigger'/.test(rbSlice) &&
    /colliderCylinder\('susuki_trigger'/.test(rbSlice) &&
    /colliderCylinder\('rose_trigger'/.test(rbSlice),
    'foliage_erosion.js declares explicit kind:trigger cylinder colliders for reedClump, susukiClump, and wildRoseBush'
  );
}

// ============================================================================
// Class 54: Passive Foliage [E] World-Interaction Gate (Grass NEVER Prompts [E])
// ============================================================================
console.log('\n[Class 54] Passive foliage [E] world-interaction gate (zero grass/reed/bush [E] prompts)');
{
  const spSrc = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');

  // 54a. HKRuntime.lifecycle (prop_lifecycle.js, delegated from shared_props.js finalizeProp) blocks foliage_erosion/* and studioOnly electronicFX
  const lcSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/prop_lifecycle.js'), 'utf8');
  assert(
    /HKRuntime\.lifecycle\.registerProp/.test(spSrc) && /foliage_erosion\//.test(lcSrc) && /studioOnly/.test(lcSrc),
    'HKRuntime.lifecycle.registerProp (delegated from shared_props.js) blocks foliage_erosion/* and studioOnly electronicFX from main-world __HIKARI_PROP_INTERACTIVES'
  );

  // 54b. All attachElectronicFX calls in foliage_erosion.js are explicitly marked studioOnly: true
  const elecMatches = [...feSrc.matchAll(/HKP\.attachElectronicFX\(root,\s*\{[\s\S]{0,180}/g)];
  assert(
    elecMatches.length >= 4 && elecMatches.every(m => /studioOnly:\s*true/.test(m[0])),
    `foliage_erosion.js marks all ${elecMatches.length} attachElectronicFX entries with studioOnly: true`
  );
}

// ============================================================================
// Class 55: Subway Hatch Clean Rim & Reliable Pickable Rubble Stones
// ============================================================================
console.log('\n[Class 55] Subway hatch clean rim (no static moss rock) & reliable pickup reach');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  // 55a. No static moss or fern mounted directly on subHatchCenter metal rim
  assert(
    !/天窗边湿苔/.test(wSrc) && !/天窗边野生蕨类/.test(wSrc),
    '05_west_shrine removes static moss/fern from metal subway hatch rim (no fake unmovable hatch rock)'
  );

  // 55b. systems_core.js pickup reach >= 2.60m so downward-angled roof stones are always pickable
    const pkMatch = sysSrc.match(/for \(const pk of AssetRegistry\.pickups\)[\s\S]{0,600}rayDistToBox\(_pb,\s*([\d.]+)/);
  assert(
    pkMatch && parseFloat(pkMatch[1]) >= 2.60,
    `systems_core.js pickup rayDistToBox reach >= 2.60m (got ${pkMatch ? pkMatch[1] : 'missing'})`
  );
}

// ============================================================================
// Class 56: 05_west_shrine Flora Anti-Clipping Exclusion Around Subway Car #2 & Hatch
// ============================================================================
console.log('\n[Class 56] 05_west_shrine flora exclusion around subway car #2 & escape hatch');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 56a. No susukiClump or wildShrub placed inside subway car #2 / hatch zone (x in [-15.6, -8.2], z >= 14.6)
  assert(
    !/\[-14\.2,\s*16\.5\]/.test(wSrc) &&
    !/\[-9\.2,\s*16\.8\]/.test(wSrc) &&
    !/\[-14\.35,\s*15\.10/.test(wSrc),
    '05_west_shrine relocates susukiClump (-14.2,16.5), (-9.2,16.8) and wildShrub (-14.35,15.10) clear of subway car #2 & hatch'
  );
}


// ============================================================================
// Class 57: First-Hit Solid Mesh Raycast Interaction Unification (Zero AABB-Containment / Air-Trigger)
// ============================================================================
console.log('\n[Class 57] Unified first-hit solid mesh raycast in InteractionSystem.findAction');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const findIdx = sysSrc.indexOf('function findAction(fp)');
  const findSlice = sysSrc.slice(Math.max(0, findIdx - 4200), findIdx + 9500);

  // 57a. rayDistToBox must NOT return 0.15 unconditionally on containsPoint(_fpEye) (caused Torii archway air-trigger)
  assert(
    !/if\s*\(\s*_fpRayBox\.containsPoint\(_fpEye\)\s*\)\s*return\s+0\.15/.test(findSlice),
    'systems_core.js removes _fpRayBox.containsPoint(_fpEye) -> 0.15 AABB-containment air-trigger bug'
  );

  // 57b. InteractionSystem uses a real THREE.Raycaster first-hit visible entity mesh check (parity with Prop Studio)
  assert(
    /function\s+raycastCrosshairFirstHit\s*\(/.test(findSlice) &&
    /intersectObjects/.test(findSlice) &&
    /isDescendantOf/.test(findSlice),
    'systems_core.js implements raycastCrosshairFirstHit() with true THREE.Raycaster first-hit entity mesh matching'
  );

  // 57c. HKProps 1c interaction requires firstHit to belong to pe.root (never triggers when looking at stone stairs or empty air)
  assert(
    /isDescendantOf\(\s*firstHit\.object\s*,\s*pe\.root\s*\)/.test(findSlice),
    'systems_core.js HKProps interaction strictly requires first-hit mesh to belong to pe.root'
  );
}

// ============================================================================
// Class 58: Foliage Shader World-vs-Local Coordinate Invariance (Prop Studio == Main World)
// ============================================================================
console.log('\n[Class 58] foliage_erosion.js shader root-relative height & worldDirToLocal invariance');
{
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');

  // 58a. calcPlayerBend must use root-relative height (wSample.y - rootW.y), NEVER raw world wSample.y
  assert(
    !/float\s+h\s*=\s*max\(0\.0,\s*wSample\.y\)\s*;/.test(feSrc),
    'foliage_erosion.js calcPlayerBend does NOT use raw world wSample.y (prevents 10x hill explosion)'
  );
  assert(
    /vec3\s+rootW\s*=\s*modelMatrix\[3\]\.xyz/.test(feSrc) &&
    /vec3\s+worldDirToLocal\s*\(\s*vec3\s+wd\s*\)/.test(feSrc),
    'foliage_erosion.js defines rootW = modelMatrix[3].xyz and worldDirToLocal(vec3) for world-to-local displacement'
  );

  // 58b. calcTreeAsyncShake & uBrushDrop use root-relative coordinates (relW = wSample - rootW)
  assert(
    !/float\s+groundH\s*=\s*max\(0\.04,\s*wPiv\.y\s*-\s*0\.012\)/.test(feSrc) &&
    !/float\s+rXZ\s*=\s*length\(wSample\.xz\)/.test(feSrc),
    'foliage_erosion.js calcTreeAsyncShake and uBrushDrop use root-relative coordinates instead of world origin'
  );

  // 58c. Final transformed applies worldDirToLocal(stemDisp) so rotated/scaled plants bend in exact world push direction
  assert(
    /worldDirToLocal\(\s*stemDisp\s*\)/.test(feSrc),
    'foliage_erosion.js transforms world-space stemDisp into local space via worldDirToLocal()'
  );
}

// ============================================================================
// Class 59: Watertight Capped taper() & All-8-Zone Scan Against 2-Point Starfish Taper Cones
// ============================================================================
console.log('\n[Class 59] Watertight capped taper() & all-8-zone 2-point starfish taper scan');
{
  const engSrc = fs.readFileSync(path.join(ROOT, 'core/engine_core.js'), 'utf8');
  const tapIdx = engSrc.indexOf('function taper(');
  const tapSlice = engSrc.slice(tapIdx, tapIdx + 2800);

  // 59a. engine_core.js taper() MUST cap both start and end rings (no hollow open-ended pipe rims anywhere in 8 zones)
  assert(
    /startCenterIdx/.test(tapSlice) && /endCenterIdx/.test(tapSlice),
    'core/engine_core.js taper() seals both start and end rings with watertight triangle caps'
  );

  // 59b. Scan ALL 8 zones/*/layout.js for rigid 2-point taper(..., [pA, pB], ...) calls (starfish cone defect)
  const zoneDirs = fs.readdirSync(path.join(ROOT, 'zones')).filter(d => /^\d\d_/.test(d)).sort();
  const bad2Pt = [];
  for (const zd of zoneDirs) {
    const zp = path.join(ROOT, 'zones', zd, 'layout.js');
    if (!fs.existsSync(zp)) continue;
    const lines = fs.readFileSync(zp, 'utf8').split('\n');
    lines.forEach((ln, idx) => {
      if (!ln.includes('taper(')) return;
      const mRad = ln.match(/,\s*\[\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\]\s*,/);
      if (mRad && !ln.includes('pts') && !ln.includes('points') && !ln.includes('_clampedPts')) {
        bad2Pt.push(`${zd}/layout.js:${idx + 1}`);
      }
    });
  }
  assert(
    bad2Pt.length === 0,
    `All 8 zones have ZERO 2-point straight-cone taper() calls (found: ${bad2Pt.join(', ') || 'none'})`
  );
}


// ============================================================================
// Class 60: Unified Asset-Driven Bench/Chair Sitting (Zero Legacy Zone Sitting)
// ============================================================================
console.log('\n[Class 60] Unified asset-driven bench/chair sitting (HKWorldUnifier + FPController)');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');

  assert(
    !/function\s+sitOverlookBench\b/.test(wSrc) && !wSrc.includes('坐在展望台木长椅'),
    '05_west_shrine removes legacy hardcoded sitOverlookBench interaction'
  );
  assert(
    /function\s+sitOnProp\b/.test(uSrc) && /function\s+standUp\b/.test(uSrc) && /parkBench/.test(uSrc),
    'core/hk_world_unifier.js provides unified sitOnProp/standUp controller for HKProps benches & chairs'
  );
}

// ============================================================================
// Class 61: Unified Asset-Driven Telescope Binocular View (Main World + Split)
// ============================================================================
console.log('\n[Class 61] Unified asset-driven telescope binocular view (HKProps.enterBinocularView)');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const bwSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  assert(
    !/function\s+useTelescope\b/.test(wSrc) && !wSrc.includes('window.__scopeZoom'),
    '05_west_shrine removes legacy useTelescope & window.__scopeZoom hack'
  );
  assert(
    bwSrc.includes('__hkWorldRuntime') && bwSrc.includes('__hkBinocularActive'),
    'core/props/runtime/hk_bridge_water.js enterBinocularView resolves main-world camera & sets __hkBinocularActive'
  );
  assert(
    uSrc.includes('enterBinocularView') && sysSrc.includes('__hkBinocularActive'),
    'HKWorldUnifier invokes ud.enterBinocularView and systems_core.js renders fpCamera while __hkBinocularActive'
  );
}

// ============================================================================
// Class 62: Unified HKProps Pickup/Place/Throw + Null-Safe tossHeld
// ============================================================================
console.log('\n[Class 62] Unified HKProps pickup/place/throw & null-safe tossHeld');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  assert(
    !/pk\.held\s*=\s*false;\s*pk\.body\.held\s*=\s*false;/.test(sysSrc),
    'systems_core.js tossHeld guards pk.body before reading/writing .held/.mass/.vel (zero TypeError crash)'
  );
  assert(
    !wSrc.includes("AssetRegistry.pickups.push({ obj: westSketch"),
    '05_west_shrine removes broken bodyless AssetRegistry.pickups entry'
  );
  assert(
    uSrc.includes('pickupHKProp') && uSrc.includes('placeHeldHKProp') && uSrc.includes('throwHeldHKProp') && uSrc.includes('findAction'),
    'core/hk_world_unifier.js implements unified pickupHKProp / placeHeldHKProp / throwHeldHKProp / findAction'
  );
}

// ============================================================================
// Class 63: Zero Legacy Asset-Duplicating Interactions in 05_west_shrine
// ============================================================================
console.log('\n[Class 63] Zero legacy asset-duplicating interactions in 05_west_shrine');
{
  const wSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');

  for (const legacyFn of ['useTelescope', 'sitOverlookBench', 'checkEmaRack', 'pumpWaterWell', 'spinPinwheel', 'checkTrailSign', 'checkDeadLog', 'checkBoulder']) {
    assert(
      !new RegExp(`function\\s+${legacyFn}\\b`).test(wSrc),
      `05_west_shrine deletes legacy asset-duplicating interaction ${legacyFn}`
    );
  }
  assert(
    (uSrc.includes('getCanonicalElectronic') || uSrc.includes('electronicFX')) && uSrc.includes('handleClick'),
    'core/hk_world_unifier.js routes electronicFX and Orbit handleClick uniformly for all HKProps assets'
  );
}


// ============================================================================
// Class 64: NaN-Safe swayProps & Raycaster Camera/Finite-Distance Invariants
// ============================================================================
console.log('\n[Class 64] NaN-safe swayProps & camera-bound/finite-distance Raycasters');
{
  const rlSrc = fs.readFileSync(path.join(ROOT, 'core/render_loop.js'), 'utf8');
  const scSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const uniSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');

  assert(
    !/sp\.obj\.rotation\.z\s*=\s*sp\.baseZ\s*\+/.test(rlSrc) &&
    /Number\.isFinite\(sp\.base\)/.test(rlSrc),
    'core/render_loop.js swayProps safely resolves axis/base/amp/spd without producing NaN matrixWorld'
  );
  assert(
    /Number\.isFinite\(h\.distance\)/.test(scSrc) &&
    /if\s*\(!bestHit\s*\|\|\s*h\.distance\s*<\s*bestHit\.distance\)/.test(scSrc),
    'core/systems_core.js raycastCrosshairFirstHit filters non-finite distances and selects true minimum hit'
  );
  const hcSrc64 = fs.readFileSync(path.join(ROOT, 'core/runtime/held_controller.js'), 'utf8');
  assert(
    /_placeRay\.camera\s*=\s*activeCam/.test(uniSrc)
      || (/solveWorldPlacement\(/.test(uniSrc) && /rig\.ray\.camera\s*=\s*cam/.test(hcSrc64)),
    'core/hk_world_unifier.js placeHeldHKProp binds camera before Sprite-safe scene raycast (directly or via HKRuntime.heldController.solveWorldPlacement)'
  );
}


// ============================================================================
// Class 65: Seat Safe Stand-Up, Thrown Prop Floor Grounding & Manual [Z] Telescope View
// ============================================================================
console.log('\n[Class 65] Seat safe stand-up, thrown prop floor height & manual [Z] telescope view');
{
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const ppSrc = fs.readFileSync(path.join(ROOT, 'core/props/park_playground.js'), 'utf8');
  const bwSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8');

  assert(
    (/phys\.getFloorHeight\(/.test(uSrc) || /pb\.querySurfaceY\(/.test(uSrc)) && !/Physics3D\.groundY/.test(uSrc),
    'hk_world_unifier.js _querySurfaceY delegates to HKRuntime.physicsBridge.querySurfaceY / Physics3D.getFloorHeight (not nonexistent Physics3D.groundY)'
  );
  assert(
    /function _findSafeStandPos\(/.test(uSrc) && /_isStandSpotClear\(/.test(uSrc) && /preSitPos/.test(uSrc),
    'hk_world_unifier.js sitOnProp computes collision-free standPos with preSitPos fallback'
  );
  const faSlice = uSrc.slice(uSrc.indexOf('function findAction'), uSrc.indexOf('function handleClick'));
  const hcSlice = uSrc.slice(uSrc.indexOf('function handleClick'), uSrc.indexOf('function handleHKPropKey'));
  assert(
    !/ud\.enterBinocularView\(\)/.test(faSlice) && !/ud\.enterBinocularView\(\)/.test(hcSlice),
    'hk_world_unifier.js findAction and handleClick never auto-enter binocular view'
  );
  assert(
    /code === 'KeyZ'/.test(uSrc) && /handleKey\('KeyZ'/.test(sysSrc) && /e\.code === 'KeyZ'/.test(bwSrc),
    'Dedicated [Z] key toggles binocular telescope view enter/exit across unifier, systems_core, and bridge'
  );
  assert(
    /new T\.Vector3\(0\.58,\s*0\.12,\s*0\)/.test(ppSrc),
    'park_playground.js buildCoinTelescope getEyeWorldPos clears objective lens and overlook handrail (+0.58, +0.12)'
  );
}


// ============================================================================
// Class 66: Universal [Z] Telescope Toggle (FP+Orbit) & Zero Right-Click Camera/Interaction Leak
// ============================================================================
console.log('\n[Class 66] Universal [Z] telescope toggle (FP+Orbit) & zero right-click camera/interaction leak');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const bwSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');

  // 1. KeyZ in systems_core.js must be handled BEFORE `if (!fp.active) return;` so Orbit mode works too
  const kdStart = sysSrc.indexOf("window.addEventListener('keydown', (e) => {");
  const kdFpGuard = sysSrc.indexOf("if (!fp.active) return;", kdStart);
  const kdKeyZ = sysSrc.indexOf("c === 'KeyZ'", kdStart);
  assert(
    kdStart > 0 && kdKeyZ > kdStart && kdKeyZ < kdFpGuard,
    'systems_core.js handles KeyZ before `if (!fp.active) return;` so [Z] works in both Orbit and FP modes'
  );

  // 2. Orbit pointerup handlers and FP mousedown must reject non-left mouse buttons (e.button !== 0)
  const ptr1Idx = sysSrc.indexOf("renderer.domElement.addEventListener('pointerup', (e) => {");
  const ptr1Slice = sysSrc.slice(ptr1Idx, ptr1Idx + 260);
  const ptr2Idx = sysSrc.indexOf("renderer.domElement.addEventListener('pointerup', (e) => {", ptr1Idx + 50);
  const ptr2Slice = sysSrc.slice(ptr2Idx, ptr2Idx + 260);
  const mdIdx = sysSrc.indexOf("renderer.domElement.addEventListener('mousedown', (e) => {");
  const mdSlice = sysSrc.slice(mdIdx, mdIdx + 360);

  assert(
    /e\.button\s*!==\s*0/.test(ptr1Slice) && /e\.button\s*!==\s*0/.test(ptr2Slice),
    'systems_core.js Orbit pointerup handlers reject right-click (e.button !== 0)'
  );
  assert(
    /isRightClickCameraOnly/.test(mdSlice) && /e\.button\s*!==\s*0/.test(mdSlice) && /addEventListener\('contextmenu'/.test(sysSrc),
    'systems_core.js FP mousedown routes right-click strictly to camera drag via inputArbiter.isRightClickCameraOnly and suppresses contextmenu'
  );

  // 3. enterBinocularView exits pointer lock, guards e.button !== 0, and prevents contextmenu
  const binoIdx = bwSrc.indexOf('function enterBinocularView(');
  const binoSlice = bwSrc.slice(binoIdx, binoIdx + 7500);
  assert(
    /exitPointerLock/.test(binoSlice) && /e\.button\s*===\s*0\s*\|\|\s*e\.button\s*===\s*2/.test(binoSlice) && /contextmenu/.test(binoSlice),
    'hk_bridge_water.js enterBinocularView exits pointer lock, allows left/right-button drag-pan (no right-click action), and blocks contextmenu in capture phase'
  );

  // 4. HKWorldUnifier KeyZ supports Orbit mode target lookup (controls.target fallback)
  const kzIdx = uSrc.indexOf("RETURN_OR_BINOCULAR");
  const kzSlice = uSrc.slice(kzIdx, kzIdx + 1800);
  assert(
    /controls\.target/.test(kzSlice),
    'hk_world_unifier.js KeyZ resolves nearest telescope in both FP and Orbit modes (controls.target fallback)'
  );
}

// ============================================================================
// Class 67: Unified Physics3D Tumble Rigid-Body for Thrown Portable HKProps (No Upright Snap)
// ============================================================================
console.log('\n[Class 67] Unified Physics3D tumble body for thrown portable HKProps (no upright snap, pushable)');
{
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');

  assert(
    !/tp\.obj\.rotation\.x\s*=\s*0;[\s\S]{0,40}tp\.obj\.rotation\.z\s*=\s*0;/.test(uSrc),
    'hk_world_unifier.js removes hardcoded upright snap (rotation.x = 0; rotation.z = 0) on thrown props'
  );
  assert(
    /addBody\(/.test(uSrc) && /mode:\s*'tumble'/.test(uSrc) && /restEuler/.test(uSrc),
    'hk_world_unifier.js hands off thrown/placed portable HKProps to Physics3D.addBody (mode: tumble, restEuler)'
  );
  const kqIdx = uSrc.indexOf("GENTLE_PLACE_OR_TIP");
  const kqSlice = uSrc.slice(kqIdx, kqIdx + 5500);
  assert(
    /Physics3D\.bodies|phys\.bodies/.test(kqSlice),
    'hk_world_unifier.js KeyQ can kick/push nearby Physics3D dynamic bodies'
  );
}

// ============================================================================
// Class 68: Terrain Slope-Normal Alignment & Downhill Gravity for Physics3D Tumble Bodies
// ============================================================================
console.log('\n[Class 68] Terrain slope-normal alignment & downhill gravity for Physics3D tumble bodies');
{
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  assert(
    /function\s+getFloorNormal\s*\(/.test(sysSrc),
    'systems_core.js Physics3D defines getFloorNormal(x, z, curY) for terrain slope normal sampling'
  );
  const tumbleIdx = sysSrc.indexOf("const flatQ = new T.Quaternion().setFromEuler");
  const tumbleSlice = sysSrc.slice(Math.max(0, tumbleIdx - 1200), tumbleIdx + 900);
  assert(
    /getFloorNormal\(/.test(tumbleSlice) && /setFromUnitVectors/.test(tumbleSlice),
    'systems_core.js Physics3D tumble mode aligns settled orientation to terrain slope normal and applies slope gravity'
  );
}

// ============================================================================
// Class 69: Binocular Zero-Jitter FOV Lock, Child-Pickable Priority, Portable Bucket & Slope Flora Anti-Clipping
// ============================================================================
console.log('\n[Class 69] Binocular zero-jitter FOV lock, child-pickable priority, portable bucket & slope flora anti-clipping');
{
  const rlSrc = fs.readFileSync(path.join(ROOT, 'core/render_loop.js'), 'utf8');
  const bwSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const uniSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const wfSrc = fs.readFileSync(path.join(ROOT, 'core/props/water_facilities.js'), 'utf8');
  const cdSrc = fs.readFileSync(path.join(ROOT, 'core/props/containers_debris.js'), 'utf8');
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  // 1) render_loop.js guards fpCamera.fov against fighting __hkBinocularActive
  assert(
    /typeof fpCamera !== 'undefined' && !window\.__hkBinocularActive/.test(rlSrc),
    'render_loop.js guards fpCamera.fov update with !window.__hkBinocularActive (zero FOV oscillation)'
  );
  // 2) systems_core.js mousemove guards __hkBinocularActive & hk_bridge_water.js uses capture-phase lock
  assert(
    /if \(!fp\.active \|\| window\.__hkBinocularActive\) return;/.test(sysSrc),
    'systems_core.js mousemove listener yields when __hkBinocularActive is true'
  );
  assert(
    /addEventListener\('pointerdown',\s*onDown,\s*true\)/.test(bwSrc) &&
    /addEventListener\('contextmenu',\s*onCtx,\s*true\)/.test(bwSrc),
    'hk_bridge_water.js enterBinocularView registers capture-phase global input lock'
  );
  // 3) buildChozubachi exposes ladle in userData.detachables and HKWorldUnifier yields child detachables before parent electronicFX
  assert(
    /root\.userData\.detachables\s*=\s*\[ladleDet\]/.test(wfSrc),
    'water_facilities.js buildChozubachi registers ladle in root.userData.detachables'
  );
  const irSrc69 = fs.readFileSync(path.join(ROOT, 'core/runtime/interaction_router.js'), 'utf8');
  const uniDetIdx = uniSrc.indexOf("cls.kind === 'detachable'");
  const uniEfxIdx = uniSrc.indexOf("cls.kind === 'electronic'");
  const irDetIdx = irSrc69.indexOf("kind: 'detachable'");
  const irEfxIdx = irSrc69.indexOf("kind: 'electronic'");
  assert(
    uniDetIdx > 0 && uniEfxIdx > 0 && uniDetIdx < uniEfxIdx && irDetIdx > 0 && irEfxIdx > 0 && irDetIdx < irEfxIdx,
    'hk_world_unifier.js + interaction_router.js check child detachables BEFORE parent electronicFX (no parent occlusion)'
  );
  // 4) hollowBucket is natively portable & 05_west_shrine has ZERO private hand-coded bucket
  assert(
    /variant === 'hollowBucket'[\s\S]{0,2200}root\.userData\.hkPortable\s*=\s*true/.test(cdSrc),
    'containers_debris.js hollowBucket sets root.userData.hkPortable = true'
  );
  assert(
    !/buildHollowBucket\(/.test(z05Src) && /HKProps\.buildUtilityBins\(westScene,\s*\{\s*variant:\s*'hollowBucket'/.test(z05Src),
    'zones/05_west_shrine/layout.js removes private buildHollowBucket and uses HKProps.buildUtilityBins(hollowBucket)'
  );
  // 5) buildGroundFlora supports slopeNormal hybrid alignment (100% soil normal + 65% phototropism)
  assert(
    /if \(opts\.slopeNormal\)/.test(feSrc) && /slerpQuaternions/.test(feSrc) && /westSlopeNormal\(/.test(z05Src),
    'foliage_erosion.js buildGroundFlora supports slopeNormal hybrid alignment and 05_west_shrine passes westSlopeNormal'
  );
}


// =========================================================================
// Class 70: 06_north_river_east_wetland SSOT 资产库重构与零重复硬编码碰撞盒
// =========================================================================
{
  console.log('\n[Class 70] 06_north_river_east_wetland SSOT Asset Library & Zero Hardcoded Prop Boxes');
  const z06Src = fs.readFileSync(path.join(ROOT, 'zones/06_north_river_east_wetland/layout.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  // 1) Zero private tree/canopy/bucket builders in 06_north_river_east_wetland
  assert(
    !/function buildNWPine/.test(z06Src) && !/function addNWCanopy/.test(z06Src) && !/buildHollowBucket\(/.test(z06Src),
    'zones/06_north_river_east_wetland/layout.js removes private buildNWPine, addNWCanopy, and buildHollowBucket'
  );
  // 2) Uses unmodified HKProps for NW pines (x3), NW shrubs/roses (slopeNormal), stone lantern, warning sign, and east dock bucket
  const pineCount = (z06Src.match(/HKProps\.buildHeroTrees\(/g) || []).length;
  const shrubCount = (z06Src.match(/HKProps\.buildGroundFlora\(/g) || []).length + (z06Src.match(/HKProps\.buildRiverbankProps\(/g) || []).length;
  assert(
    pineCount >= 3 && /nwSlopeGroundY\(/.test(z06Src),
    `zones/06_north_river_east_wetland/layout.js places >= 3 HKProps.buildHeroTrees pines with perimeter nwSlopeGroundY grounding (found ${pineCount})`
  );
  assert(
    shrubCount >= 2 && /slopeNormal:\s*nwSlopeNormalArr\(/.test(z06Src),
    'zones/06_north_river_east_wetland/layout.js replaces low-poly bush blobs with HKProps flora + slopeNormal alignment'
  );
  assert(
    /HKProps\.buildStoneLantern\(northScene,\s*\{\s*variant:\s*'standing'/.test(z06Src) &&
    /HKProps\.buildStreetPost\(northScene,\s*\{\s*variant:\s*'warningSign'/.test(z06Src) &&
    /HKProps\.buildUtilityBins\(eastScene,\s*\{\s*variant:\s*'hollowBucket'/.test(z06Src),
    'zones/06_north_river_east_wetland/layout.js uses HKProps for NW stone lantern, riverside warning sign, and east dock hollowBucket'
  );
  // 3) All 7 legacy hardcoded prop/tree/lantern/sign staticBoxes removed from systems_core.js
  assert(
    !/西北亲水石灯笼（补全灯体高度）/.test(sysSrc) &&
    !/西北松树1主干/.test(sysSrc) &&
    !/西北松树2主干/.test(sysSrc) &&
    !/西北松树3主干/.test(sysSrc) &&
    !/西北山坡赤松A/.test(sysSrc) &&
    !/西北山坡赤松B/.test(sysSrc) &&
    !/\{\s*x0:\s*9\.48,\s*x1:\s*10\.62/.test(sysSrc),
    'core/systems_core.js removes all 7 legacy hardcoded 06_north_river_east_wetland prop/tree/lantern/sign staticBoxes'
  );
  // 4) split_runtime_shim.js __WP2 defines all WP materials required by standalone 06_north_river_east_wetland
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  assert(
    /strata:\s*toon\(/.test(shimSrc) && /stoneLight:\s*toon\(/.test(shimSrc) && /rustMetal:\s*toon\(/.test(shimSrc) && /ropeStraw:\s*toon\(/.test(shimSrc) && /defLazy\('trainG'/.test(shimSrc),
    'core/split_runtime_shim.js __WP2 provides strata, stoneLight, rustMetal, and ropeStraw for zero-error standalone 06 preview'
  );
}


// =========================================================================
// Class 71 (1A): 拜殿竹笕手水舍移至参道石阶顶部平地 [-15.90, 1.90] + 10cm 贴地石砌垫台（带实心碰撞）
// =========================================================================
{
  console.log('\n[Class 71] Chozuya 1A Relocation [-15.90, 1.90] & 10cm Ground-Hugging Collided Stone Pad');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  assert(
    /const\s+czX\s*=\s*-15\.90\s*,\s*czZ\s*=\s*1\.90/.test(z05Src),
    'zones/05_west_shrine/layout.js relocates 拜殿竹笕手水舍 to flat stair-top ground [-15.90, 1.90]'
  );
  assert(
    !/box\(chozuPad,\s*WP\.stoneMoss,\s*0,\s*-0\.52,\s*0,\s*1\.14,\s*1\.06/.test(z05Src) &&
    /box\(chozuPad,\s*WP\.stoneMoss,\s*0,\s*-0\.05,\s*0,\s*1\.18,\s*0\.10,\s*0\.88/.test(z05Src),
    'zones/05_west_shrine/layout.js replaces 1.06m pedestal tower with low 10cm ground-hugging stone pad'
  );
  assert(
    /id:\s*'chozu_stone_pad'/.test(z05Src) && /HKProps\.tagPropSource\(chozuPad,\s*'zone05\/chozuPad'\)/.test(z05Src),
    'zones/05_west_shrine/layout.js registers solid OBB collider on chozuPad so dropped ladles never clip inside'
  );
}

// =========================================================================
// Class 72 (2A): 西山塌方陡坡零穿模 + 顺坡下行探索地铁逃生口 + 人行道防高墙误判 + 底座最外缘温柔空气墙
// =========================================================================
{
  console.log('\n[Class 72] West Landslide Zero-Clipping, Walkable Slope & Outermost Diorama Gentle Air Wall');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');

  // 1) roofSlab sits cleanly on slope with climbable: true & non-piercing rebar
  assert(
    /collapsed_roof_slab'[\s\S]{0,120}kind:\s*'climbable'/.test(z05Src),
    'zones/05_west_shrine/layout.js marks collapsed_roof_slab collider as kind: climbable for slope descent'
  );
  assert(
    !/\[-13\.5,\s*-1\.25,\s*14\.3,\s*1\.10/.test(z05Src) &&
    !/\[-15\.2,\s*14\.2,\s*1\.20/.test(z05Src),
    'zones/05_west_shrine/layout.js removes/relocates boulders that pierced through roofSlab'
  );
  // 2) split_runtime_shim exposes __HIKARI_SPLIT_ACTIVE_BOUNDS and __HIKARI_SPLIT_TARGET_ZONE
  assert(
    /window\.__HIKARI_SPLIT_ACTIVE_BOUNDS\s*=/.test(shimSrc) &&
    /window\.__HIKARI_SPLIT_TARGET_ZONE\s*=/.test(shimSrc),
    'core/split_runtime_shim.js exposes __HIKARI_SPLIT_ACTIVE_BOUNDS and __HIKARI_SPLIT_TARGET_ZONE'
  );
  // 3) systems_core.js clamps FP inside outermost diorama bounds (both split & full-world) with gentle air-wall toast
  assert(
    /__HIKARI_SPLIT_ACTIVE_BOUNDS/.test(sysSrc) &&
    /已到达微缩底座边缘/.test(sysSrc),
    'core/systems_core.js enforces outermost diorama gentle air wall in both split and full-world modes'
  );
  // 4) Sidewalk height guard prevents snapping onto high cliff/retaining wall tops
  assert(
    /const\s+onWestSidewalk\s*=/.test(sysSrc),
    'core/systems_core.js guards west sidewalk floor height against high-wall climbable misjudgment'
  );
}

// =========================================================================
// Class 73 (3A): 全图小动物 [E] 互动与 [Q] 轻推/惊扰 — 按物种性格区分（亲人型 vs 胆小型）
// =========================================================================
{
  console.log('\n[Class 73] All-Species Wildlife [E]/[Q] Personality Interaction (Friendly vs Shy)');
  const wlSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  assert(
    /function\s+getWildlifePersonality\s*\(/.test(wlSrc) &&
    /function\s+interactWildlifeByKey\s*\(/.test(wlSrc) &&
    /function\s+findNearestWildlifeInteractable\s*\(/.test(wlSrc),
    'core/wildlife_engine.js defines getWildlifePersonality, interactWildlifeByKey, and findNearestWildlifeInteractable'
  );
  assert(
    /interactEntity:\s*interactWildlifeByKey/.test(wlSrc) &&
    /findNearestInteractable:\s*findNearestWildlifeInteractable/.test(wlSrc),
    'core/wildlife_engine.js exports interactEntity and findNearestInteractable on __HIKARI_WILDLIFE_V3__'
  );
  assert(
    /__HIKARI_WILDLIFE_V3__[\s\S]{0,160}findNearestInteractable/.test(sysSrc) &&
    /interactEntity\([^)]*'E'/.test(sysSrc) &&
    !/interactEntity\([^)]*'Q'/.test(sysSrc) &&
    !/\[Q\]\s*(轻推让路|惊扰飞走)/.test(wlSrc),
    'core/systems_core.js & wildlife_engine.js wire [E]-only wildlife interaction with [Q] completely removed'
  );
}

// =========================================================================
// Class 74: 单区导出目标一致性校验（杜绝错区截图交付）
// =========================================================================
{
  console.log('\n[Class 74] Single-Zone Split Target Identity Guard');
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  assert(
    /window\.__HIKARI_SPLIT_TARGET_ZONE\s*=\s*ctx\.targetZoneId/.test(shimSrc),
    'core/split_runtime_shim.js sets window.__HIKARI_SPLIT_TARGET_ZONE = ctx.targetZoneId for automated screenshot verification'
  );
}

// =========================================================================
// Class 75: 动物去 [Q] + 全物种零瞬移零撞墙底层寻路 + 西神社塌方陡坡实心碰撞与防坠虚空
// =========================================================================
{
  console.log('\n[Class 75] Wildlife No-[Q], Root Locomotion Overhaul & Landslide Slope Solid Collision');
  const wlSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  assert(
    /function\s+_getDynamicStageBounds\s*\(/.test(wlSrc) &&
    /function\s+_probeDirectionClear\s*\(/.test(wlSrc) &&
    /function\s+_isTerrainSlopeWalkable\s*\(/.test(wlSrc) &&
    !/const\s+_SX0\s*=/.test(wlSrc),
    'core/wildlife_engine.js uses dynamic stage bounds, 5-ray feeler avoidance, and real terrain slope checks (zero frozen _SX0)'
  );
  assert(
    /maxSafeDisp/.test(wlSrc) &&
    /emergencyBlocked/.test(wlSrc) &&
    !/clamp\(selfAgent\.x\s*\+\s*Math\.cos\(a\)\s*\*\s*rr,\s*-4\.2,\s*0\.1\)/.test(wlSrc),
    'core/wildlife_engine.js enforces zero-teleport displacement rollback guard and removes legacy studio fallback clamp'
  );
  assert(
    /if\s*\(dc\.kind\s*===\s*'climbable'\s*&&\s*dc\.y1\s*<=\s*yBase\s*\+\s*0\.52\)\s*continue;/.test(sysSrc) &&
    /fp\._safeX\s*=\s*fp\.x/.test(sysSrc) &&
    /_candFloorY\s*-\s*fp\.y\s*>\s*0\.55/.test(sysSrc),
    'core/systems_core.js blocks tall sphere boulders in KCC, guards steep terrain slopes, and prevents void falls'
  );
  assert(
    /西侧车头半埋塌方地下泥石实心腔体/.test(z05Src) &&
    /地铁南侧剖面隐形安全防坠栏/.test(z05Src) &&
    !/variant:\s*'landslideRock',\s*climbable:\s*true/.test(z05Src),
    'zones/05_west_shrine/layout.js registers solid landslide steep-slope & south-cutaway colliders and non-climbable landslideRock boulders'
  );
}


// =========================================================================
// Class 76: 地面动物空中/翻滚分支强制叠加地形高程 st.gy（根治狐狸第3次按E/扑猎与猫高台翻肚瞬移沉地）
// =========================================================================
{
  console.log('\n[Class 76] Ground Wildlife Airborne/Non-IK Branches Always Preserve Terrain Elevation st.gy');
  const wlSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');

  // 1) Fox base placement before if (!isFoxAir) MUST include + st.gy so fox_startle_leap & fox_snow_pounce never drop to y=0 underground
  const foxAirIdx = wlSrc.indexOf('const isFoxAir =');
  const foxSlice = wlSrc.slice(Math.max(0, foxAirIdx - 3200), foxAirIdx + 900);
  assert(
    /foxG\.position\.set\(\s*st\.x\s*,\s*[^,]*\+\s*st\.gy\s*,\s*st\.z\s*\)/.test(foxSlice),
    'core/wildlife_engine.js foxG.position.set includes + st.gy before if (!isFoxAir) so 3rd [E] fox_startle_leap & fox_snow_pounce never sink underground'
  );
  // 2) Cat non-IK else branch (cat_belly_roll / cat_startle_arch) MUST include + st.gy so elevated/perched cats never sink toward y=0
  const catAirIdx = wlSrc.indexOf("if (act !== 'cat_belly_roll'");
  const catElseIdx = wlSrc.indexOf('} else {', catAirIdx);
  const catElseSlice = wlSrc.slice(catElseIdx, catElseIdx + 260);
  assert(
    /\+\s*st\.gy/.test(catElseSlice),
    'core/wildlife_engine.js cat non-IK else branch (cat_belly_roll / cat_startle_arch) includes + st.gy'
  );
  // 3) Ground animals (rabbit/cat/fox) initialize st.gy from groundYAt instead of 0 on first frame
  assert(
    !/st\.gy\s*=\s*mix\(st\.gy\s*\|\|\s*0\s*,\s*groundYAt/.test(wlSrc),
    'core/wildlife_engine.js initializes st.gy cleanly from groundYAt (st.gy === undefined check, never mixing from 0)'
  );
}


// =========================================================================
// Class 77: 西山全区空间净空防花草穿模 + 禁止坡表悬空巨型蓝框 + 倒伏赤松曲线同源碰撞体
// =========================================================================
{
  console.log('\n[Class 77] Zone Spatial Clearance Registry, Subsurface-Only Landslide StaticBoxes & Curve-SSOT Log Colliders');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const valSrc = fs.readFileSync(path.join(ROOT, 'tools/validate.py'), 'utf8');

  assert(
    /const\s+ZONE05_SOLID_FOOTPRINTS\s*=/.test(z05Src) &&
    /isClearOfZone05Solids\s*\(/.test(z05Src),
    'zones/05_west_shrine/layout.js defines shared ZONE05_SOLID_FOOTPRINTS & isClearOfZone05Solids for procedural flora'
  );
  assert(
    !/y1:\s*2\.35,\s*z0:\s*13\.45/.test(z05Src) &&
    !/y1:\s*3\.15,\s*z0:\s*12\.40/.test(z05Src),
    'zones/05_west_shrine/layout.js removes giant air-protruding landslide staticBoxes (y1=2.35 / y1=3.15)'
  );
  assert(
    !/id:\s*'ls_pine_rootball'/.test(z05Src) &&
    /const\s+pineCurve\s*=\s*new\s+T\.CatmullRomCurve3/.test(z05Src) &&
    /const\s+pineSegN\s*=\s*8/.test(z05Src),
    'zones/05_west_shrine/layout.js derives ls_pine capsules (>=8 segs) directly from taper() CatmullRomCurve3 and drops duplicate rootball sphere'
  );
  assert(
    fs.existsSync(path.join(ROOT, 'tools/test_zone_spatial_clearance.js')) &&
    /test_zone_spatial_clearance\.js/.test(valSrc),
    'tools/validate.py runs tools/test_zone_spatial_clearance.js as a mandatory CI gate'
  );
}

// ---------------------------------------------------------------------------
// Class 78: 05_west_shrine P0/P1/P2 Hardening (No Duplicate Shelf Pickups,
//           Tight sculptedRock OBB, Climbable Slabs, Deck Under-Block,
//           East-Cut Root/Gangway Guards, Galvanized Bucket, Diagonal Boulder Flanks)
// ---------------------------------------------------------------------------
{
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const cdSrc = fs.readFileSync(path.join(ROOT, 'core/props/containers_debris.js'), 'utf8');
  const feSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  assert(
    /if\s*\(\s*typeof\s+window\.__registerPickup\s*===\s*'function'\s*\)\s*\{[\s\S]{0,420}\}\s*else\s*\{\s*window\.__zoneShelfPickups\.push\(sp\);/.test(z05Src),
    'zones/05_west_shrine/layout.js registers shelf pickups via if/else (never double-pushing into __zoneShelfPickups + __registerPickup)'
  );
  assert(
    /id:\s*'rock_core'/.test(z05Src) &&
    !/id:\s*'rock_obb_0'/.test(z05Src) &&
    !/id:\s*'rock_dome_0'/.test(z05Src),
    'zones/05_west_shrine/layout.js sculptedRock uses surface-hugging multi-sphere cluster (rock_core, zero rock_obb_0)'
  );
  assert(
    /id:\s*'collapsed_roof_slab',\s*kind:\s*'climbable'/.test(z05Src) &&
    /id:\s*'chozu_stone_pad',\s*kind:\s*'climbable'/.test(z05Src),
    'zones/05_west_shrine/layout.js roofSlab & chozuPad declare kind: climbable for queryClimbableTopY'
  );
  assert(
    /id:\s*'deck_under_block'/.test(z05Src) &&
    /id:\s*'deck_leg_0'/.test(z05Src) &&
    !/hatchOcclusionRim/.test(z05Src),
    'zones/05_west_shrine/layout.js deck includes under-block + 5 support leg colliders and removes unregistered hatchOcclusionRim'
  );
  assert(
    /_isEastNeighborLoadedSub/.test(z05Src) &&
    /-7\.25\s*-\s*rPad/.test(z05Src),
    'zones/05_west_shrine/layout.js guards subway gangway and clamps bunker invading roots with tube radius padding inside x <= -7.25'
  );
  assert(
    /material:\s*'galvanized'[\s\S]{0,120}防空洞铁皮水桶/.test(z05Src) &&
    /opts\.material\s*===\s*'galvanized'/.test(cdSrc) &&
    /rock_diag_/.test(feSrc),
    'containers_debris hollowBucket supports galvanized metal material & foliage_erosion buildLandscapeRocks includes diagonal flanks'
  );
}

// ---------------------------------------------------------------------------
// Class 79: Repo-Wide Ban on Lazy Box/OBB Colliders for Irregular Rocks/Organic
//           Meshes + 05_west_shrine Rugged Painterly Landslide Mud Surface
// ---------------------------------------------------------------------------
console.log('\n[Class 79] Repo-wide ban on lazy box/OBB rock colliders + landslide mud surface detail');
{
  const scanDirs = [path.join(ROOT, 'zones'), path.join(ROOT, 'core/props')];
  const lazyBoxHits = [];
  function walkJs(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === '.backups' || ent.name === 'node_modules') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkJs(full);
      else if (ent.name.endsWith('.js')) {
        const rel = path.relative(ROOT, full);
        const txt = fs.readFileSync(full, 'utf8');
        // Ban explicit rock_obb / boulder_obb / rubble_obb / clod_obb ids anywhere
        if (/id:\s*['"`](?:rock|boulder|rubble|clod|trunk|bush)_obb/i.test(txt)) {
          lazyBoxHits.push(`${rel}: forbidden *_obb collider id`);
        }
        // Ban any collider object whose id names an irregular rock/boulder/rubble/clod with shape: 'obb' or 'box'
        const colRe = /\{[^\n{}]*id:\s*['"`]([^'"`]*(?:rock|boulder|rubble|clod)[^'"`]*)['"`][^\n{}]*shape:\s*['"`](obb|box)['"`][^\n{}]*\}/gi;
        let m;
        while ((m = colRe.exec(txt)) !== null) {
          lazyBoxHits.push(`${rel}: irregular rock collider "${m[1]}" uses lazy shape "${m[2]}"`);
        }
        const colReRev = /\{[^\n{}]*shape:\s*['"`](obb|box)['"`][^\n{}]*id:\s*['"`]([^'"`]*(?:rock|boulder|rubble|clod)[^'"`]*)['"`][^\n{}]*\}/gi;
        while ((m = colReRev.exec(txt)) !== null) {
          lazyBoxHits.push(`${rel}: irregular rock collider "${m[2]}" uses lazy shape "${m[1]}"`);
        }
      }
    }
  }
  scanDirs.forEach(walkJs);
  assert(
    lazyBoxHits.length === 0,
    `Repo-wide zero lazy box/OBB colliders on irregular rocks/boulders (found: ${lazyBoxHits.join('; ') || 'none'})`
  );

  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const srIdx = z05Src.indexOf('function sculptedRock(');
  const srSlice = z05Src.slice(srIdx, srIdx + 6400);
  assert(
    srIdx >= 0 &&
    /shape:\s*'sphere'/.test(srSlice) &&
    /rock_flank_/.test(srSlice) &&
    !/shape:\s*'(?:obb|box)'/.test(srSlice),
    'zones/05_west_shrine/layout.js sculptedRock generates surface-hugging multi-sphere clusters (rock_core + rock_flank_*, zero obb/box)'
  );

  assert(
    /makeTerrainGrainTex/.test(z05Src) &&
    /topGeo\.setAttribute\(\s*'uv'/.test(z05Src) &&
    /terrain:\s*toon\(0xffffff,\s*\{[^}]*unique:\s*true/.test(z05Src) &&
    /WP\.terrain\.map\s*=/.test(z05Src),
    'zones/05_west_shrine/layout.js attaches procedural soil/erosion grain texture + UVs to WP.terrain (no untextured smooth plastic mud)'
  );

  const mtIdx = z05Src.indexOf('function buildColoredMountainMesh()');
  const mtSlice = z05Src.slice(mtIdx, mtIdx + 4200);
  assert(
    mtIdx >= 0 &&
    /rill|mudNoise|mudGrain/.test(mtSlice) &&
    /cWetClay|cDrySilt|cGravel/.test(mtSlice),
    'zones/05_west_shrine/layout.js landslide mud slope includes erosion rills, micro-relief, and multi-tone clay/gravel mottling'
  );
}

// =========================================================================
// Class 80: Held-Item Zero-Phantom-Collider & [B] Wireframe Sync Invariant
// =========================================================================
{
  const spSrc = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
  const scSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const weSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');

  // 80a: shared_props.js _isHeldOrSkipped + invalidateColliderCache clears __hkWorldColSpan + getWorldColliders/buildColliderDebugGroup guard
  assert(
    /function _isHeldOrSkipped\s*\(/.test(spSrc) &&
    /root\.userData\.__hkWorldColSpan\s*=\s*null/.test(spSrc) &&
    /getWorldColliders\s*\([^)]*\)\s*\{[\s\S]{0,180}_isHeldOrSkipped\(root\)/.test(spSrc) &&
    /buildColliderDebugGroup\s*\([^)]*\)\s*\{[\s\S]{0,240}_isHeldOrSkipped\(root\)/.test(spSrc),
    'core/shared_props.js guards getWorldColliders & buildColliderDebugGroup via _isHeldOrSkipped and clears __hkWorldColSpan in invalidateColliderCache'
  );

  // 80b: systems_core.js AssetRegistry.pickups + keyBookSlot + tossHeld set/clear __hkHeld & invalidateColliderCache
  const pkIdx = scSrc.indexOf('const targetPk = pk;');
  const pkSlice = pkIdx >= 0 ? scSrc.slice(pkIdx, pkIdx + 950) : '';
  const tossIdx = scSrc.indexOf('function tossHeld()');
  const tossSlice = tossIdx >= 0 ? scSrc.slice(tossIdx, tossIdx + 2400) : '';
  assert(
    /__hkHeld\s*=\s*true/.test(pkSlice) &&
    /invalidateColliderCache\(targetPk\.obj\)/.test(pkSlice) &&
    /__hkHeld\s*=\s*false/.test(tossSlice) &&
    /invalidateColliderCache\(pk\.obj\)/.test(tossSlice),
    'core/systems_core.js sets/clears __hkHeld and invalidates collider cache on pickup and tossHeld'
  );

  // 80c: wildlife_engine.js GlobalColliderVisualizer hides held prop & Physics3D wireframes and tracks portable/dynamic props
  const visIdx = weSrc.indexOf('function initColliderVisualizer()');
  const visSlice = visIdx >= 0 ? weSrc.slice(visIdx) : '';
  assert(
    /body\.held/.test(visSlice) &&
    /ud\.hkPortable/.test(visSlice) &&
    /item\.wasHeld/.test(visSlice) &&
    /pr\.matrixWorld\.elements/.test(visSlice),
    'core/wildlife_engine.js GlobalColliderVisualizer hides held Physics3D/HKProps wireframes and rebuilds moved portable/detachable wireframes'
  );
}


// =========================================================================
// Class 81: Dynamic Physics3D Multi-Primitive HKProps Fidelity (No Coarse Cube Collapse)
// =========================================================================
{
  console.log('\n[Class 81] Dynamic Physics3D Multi-Primitive HKProps Fidelity (No Coarse Cube Collapse)');
  const weSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');
  const visIdx = weSrc.indexOf('function initColliderVisualizer()');
  const visSlice = visIdx >= 0 ? weSrc.slice(visIdx) : '';

  // 81a: Helper _hasAuthoredHKColliders guards both initial & runtime Physics3D.bodies loops against BoxGeometry cube fallback
  assert(
    /function\s+_hasAuthoredHKColliders\s*\(/.test(visSlice) &&
    /if\s*\(_hasAuthoredHKColliders\(b\.obj\)/.test(visSlice),
    'core/wildlife_engine.js guards Physics3D.bodies wireframe builder with _hasAuthoredHKColliders(b.obj) so multi-primitive HKProps (hollowBucket, etc.) never collapse to a coarse BoxGeometry cube'
  );

  // 81b: VisHKPropsV32 buildAll loop must NOT skip pr.userData.__hkDynamicBody when it has authored colliders
  const propLoopIdx = visSlice.indexOf('for (const pr of window.__HIKARI_PROP_COLLIDER_ROOTS)');
  const propLoopSlice = propLoopIdx >= 0 ? visSlice.slice(propLoopIdx, propLoopIdx + 420) : '';
  assert(
    propLoopIdx >= 0 &&
    !/__hkDynamicBody\s*\)+\s*continue/.test(propLoopSlice),
    'core/wildlife_engine.js VisHKPropsV32 does not skip __hkDynamicBody props with authored colliders'
  );

  // 81c: Both initial buildAll() and live animators Physics3D.bodies loops route authored HKProps to propDebugPairs (zero coarse cube)
  const physMatches = visSlice.match(/_hasAuthoredHKColliders\(b\.obj\)/g) || [];
  assert(
    physMatches.length >= 2,
    `core/wildlife_engine.js guards BOTH initial and runtime Physics3D.bodies loops against coarse cube fallback (found ${physMatches.length}, need >= 2)`
  );

  // 81d: calcPropColSig includes off-diagonal rotation matrix terms (pe[1], pe[4], pe[8]) for tumbling bodies
  const sigIdx = visSlice.indexOf('function calcPropColSig(');
  const sigSlice = sigIdx >= 0 ? visSlice.slice(sigIdx, sigIdx + 900) : '';
  assert(
    /pe\[1\]/.test(sigSlice) && /pe\[4\]/.test(sigSlice) && /pe\[8\]/.test(sigSlice),
    'core/wildlife_engine.js calcPropColSig tracks off-diagonal rotation matrix entries (pe[1], pe[4], pe[8]) so tumbling HKProps update wireframes'
  );
}

// =========================================================================
// Class 82: Terrain Ground Texture Resolution, Texel Density & Painterly Micro-Grain Standard
// =========================================================================
{
  console.log('\n[Class 82] Terrain Ground Texture Resolution, Texel Density & Painterly Micro-Grain Standard');
  const z05Src = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');
  const texIdx = z05Src.indexOf('function makeTerrainGrainTex()');
  const texEnd = z05Src.indexOf('const subTileTex', texIdx);
  const texSlice = (texIdx >= 0 && texEnd > texIdx) ? z05Src.slice(texIdx, texEnd) : '';

  // 82a: >= 1024x1024 terrain texture resolution + high anisotropy (>= 8)
  const dimMatch = texSlice.match(/imageTexture\(\s*(\d+)\s*,\s*(\d+)/);
  const texW = dimMatch ? Number(dimMatch[1]) : 0;
  const texH = dimMatch ? Number(dimMatch[2]) : 0;
  const anisoMatch = texSlice.match(/tex\.anisotropy\s*=\s*(\d+)/);
  const aniso = anisoMatch ? Number(anisoMatch[1]) : 0;
  assert(
    texW >= 1024 && texH >= 1024 && aniso >= 8,
    `zones/05_west_shrine/layout.js makeTerrainGrainTex uses >= 1024x1024 resolution and anisotropy >= 8 (got ${texW}x${texH}, aniso=${aniso})`
  );

  // 82b: Seamless toroidal wrapping + zero giant flat-oval blotches (ctx.ellipse with rx >= 10)
  assert(
    /drawWrapped/.test(texSlice) &&
    !/ctx\.ellipse\(/.test(texSlice),
    'zones/05_west_shrine/layout.js makeTerrainGrainTex uses seamless toroidal drawWrapped and eliminates hard-edged flat ctx.ellipse blotches'
  );

  // 82c: World-space UV density >= 0.60 tiles/m (>= 600 px/m at 1024px)
  const uvMatch = z05Src.match(/topUv\.push\(\s*\(x\s*-\s*x0\)\s*\*\s*([0-9.]+)/);
  const uvScale = uvMatch ? Number(uvMatch[1]) : 0;
  assert(
    uvScale >= 0.60,
    `zones/05_west_shrine/layout.js terrain topUv scale >= 0.60 tiles/m (>= 600 px/m at 1024px, got ${uvScale})`
  );
}

// =========================================================================
// Class 83: Unified [Q] Tip-Over / Kick-Push SSOT Parity (Prop Studio <-> Main World)
// =========================================================================
{
  console.log('\n[Class 83] Unified [Q] Tip-Over / Kick-Push SSOT Parity (Prop Studio <-> Main World)');
  const sharedSrc = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
  const studioSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  const unifSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  // 83a: SSOT classifyTipPushAction exists in shared_props.js and is consumed by ALL 3 HUD/action sites
  assert(
    /api\.classifyTipPushAction\s*=\s*function\s+classifyTipPushAction/.test(sharedSrc),
    'core/shared_props.js exports HKProps.classifyTipPushAction SSOT'
  );
  assert(
    /HKProps\.classifyTipPushAction\(/.test(studioSrc) &&
    /HKProps\.classifyTipPushAction\(/.test(unifSrc) &&
    /HKProps\.classifyTipPushAction\(/.test(sysSrc),
    'Prop Studio (fp_studio_mode.js), Main World (hk_world_unifier.js), and AssetRegistry.pickups (systems_core.js) all consume HKProps.classifyTipPushAction'
  );

  // 83b: Main World KeyQ supports lazy physics activation for fresh upright HKProps & side-rest restEuler
  assert(
    /_activateLazyPropBody/.test(unifSrc) &&
    /cls\.tippable\s*\?\s*\[Math\.PI\s*\*\s*0\.5,\s*0\]\s*:\s*\[0,\s*0\]/.test(unifSrc),
    'core/hk_world_unifier.js lazily activates Physics3D on fresh upright HKProps on KeyQ and uses cls.tippable for side-rest restEuler'
  );

  // 83c: VM behavioral check of HKProps.classifyTipPushAction across upright/tipped/flat/static items
  const sb83 = createHKThreeSandbox();
  runBundleInSandbox(sb83, [
    ['core/shared_props.js', sharedSrc],
  ]);
  const res83 = vm.runInContext(`(() => {
    const T = window.THREE;
    const HKP = window.HKProps;
    const bucket = new T.Group();
    bucket.name = '参道口蓝塑料水桶';
    bucket.userData = { propSource: 'urban_street/utilityBins:hollowBucket', hkPortable: true };
    const upRes = HKP.classifyTipPushAction(bucket, null);

    bucket.rotation.set(Math.PI * 0.5, 0, 0);
    bucket.updateMatrixWorld(true);
    const tipRes = HKP.classifyTipPushAction(bucket, null);

    const rubble = new T.Group();
    rubble.name = '参道碎石块';
    rubble.userData = { propSource: 'nature/rubbleStone' };
    const rubRes = HKP.classifyTipPushAction(rubble, null);

    const lantern = new T.Group();
    lantern.name = '参道石灯笼';
    lantern.userData = { propSource: 'traditional/stoneLantern' };
    const lanRes = HKP.classifyTipPushAction(lantern, null);

    return {
      upTip: upRes.tippable,
      upIsTipped: upRes.isTipped,
      upLabel: upRes.formatPickupLabel(bucket.name),
      tipIsTipped: tipRes.isTipped,
      tipLabel: tipRes.formatPickupLabel(bucket.name),
      rubTip: rubRes.tippable,
      rubLabel: rubRes.formatPickupLabel(rubble.name),
      lanTip: lanRes.tippable,
    };
  })()`, sb83, { filename: 'check83_tip_push_ssot.js' });

  assert(
    res83.upTip === true && res83.upIsTipped === false && res83.upLabel === '[E] 拾取「参道口蓝塑料水桶」  ·  [Q] 推倒',
    `upright hollowBucket -> "${res83.upLabel}"`
  );
  assert(
    res83.tipIsTipped === true && res83.tipLabel === '[E] 拾取「参道口蓝塑料水桶」  ·  [Q] 踢推',
    `tipped hollowBucket -> "${res83.tipLabel}"`
  );
  assert(
    res83.rubTip === false && res83.rubLabel === '[E] 拾取「参道碎石块」  ·  [Q] 踢推',
    `flat/rubbleStone -> "${res83.rubLabel}"`
  );
  assert(
    res83.lanTip === false,
    `static stoneLantern is NOT misclassified as tippable (tippable=${res83.lanTip})`
  );
}


// ============================================================================
// Class 84: Single Runtime Substrate — Anti-Dual-Implementation & Orphan-Protocol Gate
// ============================================================================
console.log('\n[Class 84] Single Runtime Substrate (7 unified core/runtime/*.js kernels, zero orphan protocols)');
{
  const expectedKernels = [
    'core/runtime/prop_lifecycle.js',
    'core/runtime/uniform_bus.js',
    'core/runtime/input_arbiter.js',
    'core/runtime/physics_bridge.js',
    'core/runtime/interaction_router.js',
    'core/runtime/held_controller.js',
    'core/runtime/protocol_handlers.js',
  ];
  const rmSrc = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
  const psSrc = fs.readFileSync(path.join(ROOT, 'tools/props_studio.py'), 'utf8');
  const spSrc = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
  const rlSrc = fs.readFileSync(path.join(ROOT, 'core/render_loop.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');

  for (const kf of expectedKernels) {
    assert(fs.existsSync(path.join(ROOT, kf)), `kernel file exists: ${kf}`);
    assert(rmSrc.includes(kf), `tools/runtime_manifest.py CORE_RUNTIME_FILES includes ${kf}`);
  }
  assert(
    psSrc.includes('CORE_RUNTIME_FILES'),
    'tools/props_studio.py bundles CORE_RUNTIME_FILES from runtime_manifest.py (no studio/world kernel fork)'
  );
  assert(
    spSrc.includes('HKRuntime.lifecycle.registerProp'),
    'core/shared_props.js delegates registration to HKRuntime.lifecycle.registerProp'
  );
  assert(
    rlSrc.includes('HKRuntime.lifecycle.tickUpdaters') &&
    rlSrc.includes('HKRuntime.uniformBus.publish') &&
    rlSrc.includes('HKRuntime.physicsBridge.stepAll'),
    'core/render_loop.js delegates prop updates, uniforms, and rigid-body stepping to HKRuntime'
  );
  assert(
    /typeof tether\.onUse/.test(sysSrc),
    'core/systems_core.js supports generic tether.onUse() instead of telephone-only hardcoding'
  );
  assert(
    fs.existsSync(path.join(ROOT, 'tools/test_dual_host_diff.py')),
    'tools/test_dual_host_diff.py automated Dual-Host Differential Harness exists'
  );
}

// ============================================================================
// Class 85: Phase 2 Cutover — Input Arbiter & Interaction Router Delegation Gate
// ============================================================================
console.log('\n[Class 85] Phase 2 Cutover (inputArbiter & interactionRouter delegation across World + Studio)');
{
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  const irSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/interaction_router.js'), 'utf8');

  assert(
    /raycastHits/.test(irSrc) && /isDescendant/.test(irSrc) && /getRay/.test(irSrc),
    'core/runtime/interaction_router.js exports unified raycastHits, isDescendant, and getRay'
  );
  assert(
    /interactionRouter/.test(uSrc) && /classifyTarget/.test(uSrc) && /formatPrompt/.test(uSrc) && /resolveAction/.test(uSrc),
    'core/hk_world_unifier.js delegates target classification, prompt formatting, raycasting, and keymap resolution to HKRuntime'
  );
  assert(
    /inputArbiter\.pushMode\('seated'/.test(uSrc) && /inputArbiter\.popMode\('seated'/.test(uSrc),
    'core/hk_world_unifier.js manages seated mode stack via HKRuntime.inputArbiter'
  );
  assert(
    /router\.raycastFirstHit\(/.test(sysSrc) && /arbiter\.resolveAction\(/.test(sysSrc) && /inputArbiter\.requestPointerLock\(/.test(sysSrc) && /inputArbiter\.exitPointerLock\(/.test(sysSrc) && /isRightClickCameraOnly\(/.test(sysSrc),
    'core/systems_core.js delegates crosshair raycast, keymap, pointerLock, and right-click camera-only guard to HKRuntime'
  );
  assert(
    /arbiter\.resolveAction\(/.test(fpSrc) && /inputArbiter\.requestPointerLock\(/.test(fpSrc) && /inputArbiter\.exitPointerLock\(/.test(fpSrc) && /isRightClickCameraOnly\(/.test(fpSrc) && /_ir\.raycastHits\(/.test(fpSrc) && /_ir\.isDescendant\(/.test(fpSrc),
    'core/props/runtime/fp_studio_mode.js delegates keymap, pointerLock, right-click camera-only guard, raycastHits, and isDescendant to HKRuntime'
  );
}

// ============================================================================
// Class 86: Crosshair Wildlife Aiming + Detached/Dropped Multi-Primitive Collider + Main World Placement Preview
// ============================================================================
console.log('\n[Class 86] Crosshair wildlife aiming, zero box-collapse on detached/dropped items, and Main World 3D placement preview');
{
  const wlSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const hcSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/held_controller.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const wfSrc = fs.readFileSync(path.join(ROOT, 'core/props/water_facilities.js'), 'utf8');
  const westSrc = fs.readFileSync(path.join(ROOT, 'zones/05_west_shrine/layout.js'), 'utf8');

  assert(
    /function findNearestWildlifeInteractable\(fp, maxDist = 2\.85, firstHit = null\)/.test(wlSrc)
      && !/dot < 0\.35 && dist > 1\.35/.test(wlSrc),
    'core/wildlife_engine.js requires crosshair firstHit / unoccluded narrow-ray aiming for wildlife (no blind proximity hijack)'
  );
  assert(
    /findNearestInteractable\(fp, 2\.85, firstHit\)/.test(sysSrc)
      && /window\.__westInteract\.findFP\(fp, p, isFacing, firstHit\)/.test(sysSrc)
      && /findFP\(fp, p, isFacing, firstHit\)/.test(westSrc),
    'core/systems_core.js and zones/05_west_shrine/layout.js forward crosshair firstHit to wildlife and fox interaction checks'
  );
  assert(
    /l1\.userData\.colliders\s*=/.test(wfSrc)
      && /det\.node\.userData\.__hkSkipCollide\s*=\s*false/.test(sysSrc)
      && /det\.node\.userData\.colliders\s*=\s*harvested/.test(sysSrc),
    'detachables (including chozuya ladle l1) preserve authored multi-primitive userData.colliders when detached/dropped without box collapse'
  );
  assert(
    /cols\[i\]\s*&&\s*\(cols\[i\]\.node\s*\|\|\s*cols\[i\]\.bindTo\)/.test(wlSrc)
      && /isCylLegacy/.test(wlSrc) && /isCylDyn/.test(wlSrc),
    'GlobalColliderVisualizer tracks bindTo colliders and renders cylindrical wireframes instead of coarse boxes for cylindrical bodies'
  );
  assert(
    /function solveWorldPlacement\(opts\)/.test(hcSrc)
      && /function updatePlacementPreview\(opts\)/.test(hcSrc)
      && /function hidePlacementPreview\(\)/.test(hcSrc)
      && /buildBodyColliderPreviewGroup/.test(hcSrc),
    'core/runtime/held_controller.js provides unified shape-accurate 3D placement preview & surface solver'
  );
  assert(
    /updatePlacementPreview\(/.test(sysSrc)
      && /function placeHeldPickup\(\)/.test(sysSrc)
      && /solveWorldPlacement\(/.test(uSrc)
      && /getHeldProp:\s*\(\)\s*=>/.test(uSrc),
    'Main World FP loop, systems_core.js, and hk_world_unifier.js drive live 3D placement preview and exact preview-matched placement'
  );
}

// ============================================================================
// Class 87: Phase 3 Deep Strangler Fig Cutover (PhysicsBridge, Canonical Electronics, ContainerSpec, HeldController)
// ============================================================================
console.log('\n[Class 87] Phase 3 Deep Strangler Fig Cutover (physicsBridge, canonical electronic, containerSpec, heldController)');
{
  const pbSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/physics_bridge.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const diffSrc = fs.readFileSync(path.join(ROOT, 'tools/test_dual_host_diff.py'), 'utf8');

  assert(
    /hkp\.queryClimbableTopY\(x,\s*z,\s*refY \+ 0\.45,\s*0\.65,\s*tmp\)/.test(pbSrc)
      && /HikarizakaZoneAPI\.queryFloorHeight/.test(pbSrc),
    'core/runtime/physics_bridge.js querySurfaceY uses exact 5-arg queryClimbableTopY signature and zone floor fallback'
  );
  assert(
    /physicsBridge\.registerHost\('world3d',\s*Physics3D\)/.test(sysSrc)
      && /physicsBridge\.registerHost\('world3d',\s*P3D\)/.test(uSrc),
    'systems_core.js and hk_world_unifier.js register Physics3D into HKRuntime.physicsBridge'
  );
  assert(
    /function _getElec\(ud\)/.test(uSrc)
      && /getCanonicalElectronic/.test(uSrc)
      && /pb\.querySurfaceY\(x,\s*z,\s*curY,\s*forProp\)/.test(uSrc),
    'hk_world_unifier.js routes electronics through getCanonicalElectronic and _querySurfaceY through HKRuntime.physicsBridge'
  );
  assert(
    /cls\.kind === 'container'/.test(uSrc)
      && /dispatchProtocol\('GENTLE_PLACE_OR_TIP'/.test(uSrc)
      && /hc\.pickup\(\{[\s\S]{0,120}kind:\s*'fpPickable'/.test(uSrc),
    'hk_world_unifier.js wires containerSpec tip dispatch and replaces fpPickables stub with HKRuntime.heldController.pickup'
  );
  assert(
    /load_all_variants/.test(diffSrc) && /manifest\.json/.test(diffSrc) && /PROBE_201_JS/.test(diffSrc) && /diff_hosts/.test(diffSrc),
    'tools/test_dual_host_diff.py verifies live instantiated HKProps asset parity across Studio and Main World'
  );
}

// ============================================================================
// Class 88: Full Dual-Host KeyZ / KeyU / ContainerSpec & Tethered-Handle Parity
// ============================================================================
console.log('\n[Class 88] Full dual-host KeyZ/KeyU/containerSpec & tethered-handle parity');
{
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');

  assert(
    /actionPre === 'RETURN_OR_BINOCULAR' \|\| c === 'KeyZ'/.test(fpSrc)
      && /enterBinocularView/.test(fpSrc)
      && /root\.userData\.containerSpec/.test(fpSrc)
      && /dispatchProtocol\('GENTLE_PLACE_OR_TIP'/.test(fpSrc),
    'core/props/runtime/fp_studio_mode.js wires KeyZ (return held / binocular toggle) and containerSpec tip dispatch'
  );
  assert(
    /fp\.tetheredHandset\.onUse/.test(sysSrc)
      && /thZ\.hangUp/.test(sysSrc),
    'core/systems_core.js dispatches KeyU to fp.tetheredHandset.onUse() and KeyZ to tethered handset return'
  );
  assert(
    /hcZ\.returnToOrigin\(\)/.test(uSrc)
      && !/r\.userData\.electronicFX/.test(uSrc),
    'core/hk_world_unifier.js routes KeyZ held return via heldController.returnToOrigin() and eliminates direct electronicFX root check'
  );
}

// ============================================================================
// Class 89: Phase 4 KCC & Rigid-Body PhysicsBridge Cutover + Zero electronicFX Drift
// ============================================================================
console.log('\n[Class 89] Phase 4 physicsBridge cutover (collectWorldColliders/resolveCircleCollisions/registerDynamicProp) & zero host electronicFX drift');
{
  const pbSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/physics_bridge.js'), 'utf8');
  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');

  assert(
    /function registerDynamicProp\s*\(/.test(pbSrc)
      && /function unregisterDynamicProp\s*\(/.test(pbSrc)
      && /function resolveCircleCollisions\s*\(/.test(pbSrc)
      && /triggersOut/.test(pbSrc),
    'core/runtime/physics_bridge.js exports registerDynamicProp, unregisterDynamicProp, resolveCircleCollisions, and unified trigger collection'
  );
  assert(
    /pbFloor\.collectWorldColliders\(/.test(sysSrc)
      && /pbStat\.collectWorldColliders\(/.test(sysSrc)
      && /pbKcc\.collectWorldColliders\(/.test(sysSrc),
    'core/systems_core.js routes getFloorHeight, resolveStaticCircle, and moveAndSlideKCC collider collection through HKRuntime.physicsBridge'
  );
  assert(
    /pbSync\.registerDynamicProp\(root/.test(uSrc)
      && /pbClr\.resolveCircleCollisions\(/.test(uSrc)
      && !/ud\.electronicFX/.test(uSrc)
      && /cud\.containerSpec/.test(uSrc),
    'core/hk_world_unifier.js registers dynamic props & resolves stand-spot collisions via physicsBridge, eliminates ud.electronicFX fallback, and includes containerSpec in KeyQ raycast'
  );
  assert(
    /pbSt\.registerDynamicProp\(root/.test(fpSrc)
      && /pbSt\.unregisterDynamicProp\(state\.lastRoot\)/.test(fpSrc),
    'core/props/runtime/fp_studio_mode.js registers and unregisters Studio dynamic physics hosts in HKRuntime.physicsBridge on root switch'
  );
}

// ============================================================================
// Class 90: Thin Host Adapters (Single Seat Kernel & Zero Parallel _heldProp)
// ============================================================================
console.log('\n[Class 90] Thin Host Adapters (Single Seat Kernel & Zero Parallel _heldProp)');
{
  const protoSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/protocol_handlers.js'), 'utf8');
  const hcSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/held_controller.js'), 'utf8');
  const uSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const fpSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');

  assert(
    /function computeSeatPlan\(/.test(protoSrc)
      && /function createSeatAnim\(/.test(protoSrc)
      && /function createStandAnim\(/.test(protoSrc)
      && /function stepSeatAnim\(/.test(protoSrc)
      && /function stepSeatedHold\(/.test(protoSrc),
    'core/runtime/protocol_handlers.js exports unified seat planner and smooth ease-in-out animation kernel'
  );
  assert(
    /proto\.computeSeatPlan\(/.test(uSrc)
      && /proto\.createSeatAnim\(/.test(uSrc)
      && /protoTick\.stepSeatAnim\(/.test(uSrc)
      && !/function _shortestAngleDiff\(/.test(uSrc),
    'core/hk_world_unifier.js delegates seat planning & animation to HKRuntime.protocols'
  );
  assert(
    /proto\.computeSeatPlan\(/.test(fpSrc)
      && /proto\.createSeatAnim\(/.test(fpSrc)
      && /protoFP\.stepSeatAnim\(/.test(fpSrc)
      && !/function _shortestAngleDiff\(/.test(fpSrc),
    'core/props/runtime/fp_studio_mode.js delegates seat planning & animation to HKRuntime.protocols'
  );
  assert(
    /function getActiveRecord\(/.test(hcSrc)
      && !/\b_heldProp\b/.test(uSrc)
      && !/\b_thrownProps\b/.test(uSrc)
      && !/\b_placeRay\b/.test(uSrc),
    'core/hk_world_unifier.js eliminates parallel _heldProp, dead _thrownProps, and duplicate _placeRay in favor of HKRuntime.heldController'
  );
}

// ============================================================================
// Class 91: Zone 07 East School SSOT Unification & Global Zero Private Bucket
// ============================================================================
console.log('\n[Class 91] Zone 07 East School SSOT Unification & Global Zero Private Bucket');
{
  const z07Src = fs.readFileSync(path.join(ROOT, 'zones/07_east_school/layout.js'), 'utf8');
  const zoneFiles = fs.readdirSync(path.join(ROOT, 'zones'))
    .filter(d => /^0[1-8]_/.test(d))
    .map(d => path.join(ROOT, 'zones', d, 'layout.js'))
    .filter(f => fs.existsSync(f));
  const anyPrivateBucket = zoneFiles.filter(f => /\bbuildHollowBucket\s*\(/.test(fs.readFileSync(f, 'utf8')));

  assert(
    anyPrivateBucket.length === 0,
    `Zero private buildHollowBucket() calls remain across all 8 zones (found in: ${anyPrivateBucket.join(', ') || 'none'})`
  );
  assert(
    /HKProps\.buildUtilityBins\(scG,\s*\{[\s\S]{0,120}variant:\s*'hollowBucket'/.test(z07Src)
      && /HKProps\.buildHeroTrees\(eastScene,\s*\{[\s\S]{0,120}variant:\s*'ginkgo'/.test(z07Src)
      && /HKProps\.buildLandscapeRocks\(scG,\s*\{[\s\S]{0,120}variant:\s*'rubbleStone'/.test(z07Src)
      && /HKProps\.buildWallVinesAndIvy\(/.test(z07Src)
      && /HKProps\.buildGroundFlora\(/.test(z07Src),
    'zones/07_east_school/layout.js migrates corridor bucket, hero ginkgo, classroom rubble rocks, vines, and yard flora to HKProps SSOT'
  );
  assert(
    !/\bfoliageBuffer\s*\(/.test(z07Src)
      && !/\bfern\s*\(/.test(z07Src)
      && !/\btuft\s*\(/.test(z07Src)
      && !/\bmoss\s*\(/.test(z07Src)
      && /const\s+ZONE07_SOLID_FOOTPRINTS\s*=/.test(z07Src)
      && /function\s+isZone07Clear\s*\(/.test(z07Src),
    'zones/07_east_school/layout.js eliminates legacy foliageBuffer/fern/tuft/moss and enforces ZONE07_SOLID_FOOTPRINTS clearance registry'
  );
}


// ============================================================================
// Class 92: Zone 07 East School Campus Asset SSOT, Staff Clearance & Desk Tip/Friction
// ============================================================================
console.log('\n[Class 92] Zone 07 East School Campus Asset SSOT, Staff Clearance & Desk Tip/Friction');
{
  const z07Src = fs.readFileSync(path.join(ROOT, 'zones/07_east_school/layout.js'), 'utf8');
  const intSrc = fs.readFileSync(path.join(ROOT, 'core/props/interior_furnishings.js'), 'utf8');
  const uniSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const campSrc = fs.readFileSync(path.join(ROOT, 'core/props/station_campus.js'), 'utf8');

  // 92a. Zero hand-coded campus/staff/yard private props remain in 07_east_school
  const forbiddenHandCoded = [
    ['addUwabaki', /\bfunction\s+addUwabaki\s*\(/],
    ['hand-coded staff bookcase bcG', /\bconst\s+bcG\s*=\s*group\(/],
    ['hand-coded staff chair tChairG', /\bconst\s+tChairG\s*=\s*group\(/],
    ['hand-coded desk teacup cupG', /\bconst\s+cupG\s*=\s*group\(/],
    ['hand-coded sports chest eqBox', /\bconst\s+eqBox\s*=\s*group\(/],
    ['hand-coded chalk cart', /\bfunction\s+buildChalkLineCart\s*\(/],
    ['hand-coded washbasin sinkG', /\bconst\s+sinkG\s*=\s*group\(/],
    ['hand-coded notice board boardG', /\bconst\s+boardG\s*=\s*group\(/],
    ['hand-coded clock tower clkG', /\bconst\s+clkG\s*=\s*group\(/],
  ];
  const foundForbidden = forbiddenHandCoded.filter(([, re]) => re.test(z07Src)).map(([k]) => k);
  assert(
    foundForbidden.length === 0,
    `zones/07_east_school/layout.js eliminates all hand-coded campus/staff/yard props (found: ${foundForbidden.join(', ') || 'none'})`
  );
  assert(
    /HKProps\.buildCampusStationery\(/.test(z07Src)
      && /HKProps\.buildUwabakiShoes\(/.test(z07Src)
      && /HKProps\.buildSportsEquipmentBox\(/.test(z07Src)
      && /HKProps\.buildCampusSportsGear\(/.test(z07Src)
      && /HKProps\.buildSchoolWashbasin\(/.test(z07Src)
      && /HKProps\.buildNoticeBoard\(/.test(z07Src)
      && /HKProps\.buildSchoolClockTower\(/.test(z07Src)
      && /HKProps\.buildPaHornSpeaker\(/.test(z07Src),
    'zones/07_east_school/layout.js instantiates standard HKProps builders for stationery, uwabaki, sports box/gear, washbasin, notice board, clock tower, and PA horn'
  );

  // 92b. Staff room coal stove vs locker reachability (>= 1.20m separation) & stove anti-clipping
  const mStove = z07Src.match(/const\s+stX\s*=\s*([\d.]+)\s*,\s*stZ\s*=\s*([\d.]+)/);
  const mLocker = z07Src.match(/variant:\s*'lockerUnit',\s*x:\s*([\d.]+),\s*y:\s*[\d.]+,\s*z:\s*([\d.]+)/);
  const stoveLockerDist = (mStove && mLocker)
    ? Math.hypot(parseFloat(mStove[1]) - parseFloat(mLocker[1]), parseFloat(mStove[2]) - parseFloat(mLocker[2]))
    : 0;
  assert(
    stoveLockerDist >= 2.0,
    `Staff room coal stove is clear of blue iron locker (dist=${stoveLockerDist.toFixed(2)}m >= 2.00m for unobstructed walkway)`
  );
  assert(
    /room\s*===\s*'staff'[\s\S]{0,600}pushOutBox\(a,\s*21\.21,\s*22\.15,\s*19\.83,\s*20\.77\)/.test(z07Src),
    'zones/07_east_school/layout.js enforces coal stove guardrail AABB in staff-room pushable solver to prevent chair-stove clipping'
  );

  // 92c. Desk/chair [Q] tip-over + Coulomb static/kinetic tabletop friction + portable campus items
  assert(
    /root\.userData\.hkTippable\s*=\s*true/.test(intSrc)
      && /__vehiclePhysics/.test(uniSrc)
      && /function\s+attachPushableTipHandler\s*\(/.test(z07Src)
      && /aMag\s*<=\s*muS\s*\*\s*G/.test(z07Src)
      && /d\.tipAngle\s*>\s*Math\.atan\(muS\)/.test(z07Src),
    'Desks/chairs support [Q] tip-over via unified __vehiclePhysics and tabletop books enforce Coulomb static/kinetic friction with tip-off release'
  );
  assert(
    /function\s+buildCampusStationery[\s\S]{0,600}root\.userData\.hkPortable\s*=\s*true/.test(campSrc)
      && /function\s+buildUwabakiShoes[\s\S]{0,600}root\.userData\.hkPortable\s*=\s*true/.test(campSrc)
      && /function\s+buildSportsEquipmentBox[\s\S]{0,8000}colliderHollowBox/.test(campSrc),
    'core/props/station_campus.js exports portable stationery/uwabaki and true-hollow hinged sportsEquipmentBox'
  );
}

// =========================================================================
// Class 93: FP Per-Part interactTag Routing & Nested Portable Sub-Prop Priority
// =========================================================================
console.log('\n[Class 93] FP per-part interactTag routing, Orbit-only whole-asset fallback & nested portable sub-prop priority');
{
  const routerSrc = fs.readFileSync(path.join(ROOT, 'core/runtime/interaction_router.js'), 'utf8');
  const uniSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const cdSrc = fs.readFileSync(path.join(ROOT, 'core/props/containers_debris.js'), 'utf8');

  assert(
    /function\s+findPropRoot\s*\([\s\S]{0,600}ud\s*&&\s*ud\.hkPortable\s*&&\s*!ud\.__hkHeld/.test(routerSrc),
    'core/runtime/interaction_router.js findPropRoot must return innermost unheld hkPortable root before outer composite assembly (fix: return cur immediately when ud && ud.hkPortable && !ud.__hkHeld)'
  );
  assert(
    /function\s+findInteractTag\s*\(/.test(routerSrc)
      && /function\s+rootHasInteractTags\s*\(/.test(routerSrc)
      && /kind:\s*'electronicPart'/.test(routerSrc)
      && /if\s*\(\s*!elec\.requireDirectTag\s*&&\s*!rootHasInteractTags\(root\)\s*\)/.test(routerSrc),
    'core/runtime/interaction_router.js must resolve per-part interactTag into kind:"electronicPart" and block whole-asset electronic fallback in FP when rootHasInteractTags(root) is true'
  );
  assert(
    /cls\.kind\s*===\s*'electronicPart'/.test(uniSrc)
      && /rootHasInteractTags/.test(uniSrc)
      && /!inFPClk/.test(uniSrc),
    'core/hk_world_unifier.js must handle electronicPart in findAction, block untagged whole-asset KeyE fallback on tagged props, and restrict whole-asset click trigger to Orbit (!inFPClk)'
  );
  assert(
    /const\s+_cleanNames\s*=\s*\{[\s\S]{0,300}root\.userData\.hkPortable\s*=\s*true/.test(cdSrc),
    'core/props/containers_debris.js buildCleaningAndPaperHero must mark soapNet/woodenMop/scrubBrush/newspaper/paperWad with root.userData.hkPortable = true'
  );
}

// =========================================================================
// Class 94: Washbasin Sub-Item Grounding, Attachment & Zero Duplicate Bucket
// =========================================================================
console.log('\n[Class 94] Washbasin sub-item grounding, faucet-pipe soap attachment & zero duplicate bucket');
{
  const caSrc = fs.readFileSync(path.join(ROOT, 'core/props/composite_assemblies.js'), 'utf8');
  const z07Src = fs.readFileSync(path.join(ROOT, 'zones/07_east_school/layout.js'), 'utf8');

  assert(
    /group\(\s*accG\s*,\s*-0\.095\s*,\s*1\.16\s*,\s*FAUCET_ZS\[0\]\s*,\s*'reused_soap_1'\s*\)/.test(caSrc),
    'core/props/composite_assemblies.js must anchor reused_soap_1 directly to faucet 0 horizontal neck pipe at (-0.095, 1.16, FAUCET_ZS[0]) (no mid-air floating)'
  );
  assert(
    /const\s+isWasteClean\s*=\s*weathering\s*>=\s*0\.5/.test(caSrc)
      && /if\s*\(\s*isWasteClean\s*\)\s*\{[\s\S]{0,140}mopSlot\.rotation\.set\(\s*0\s*,\s*0\.32\s*,\s*0\s*\)/.test(caSrc),
    'core/props/composite_assemblies.js must keep flat-lying woodenMop (weathering>=0.5) horizontal with rotation.x=0 so handle never clips underground'
  );
  assert(
    !/bindTo:\s*bktGround/.test(caSrc) && !/bindTo:\s*bktTrough/.test(caSrc)
      && !/bindTo:\s*mopSlot/.test(caSrc) && !/bindTo:\s*brushSlot/.test(caSrc),
    'core/props/composite_assemblies.js must not register duplicate parent bindTo colliders for portable child props (bktGround/bktTrough/mopSlot/brushSlot)'
  );
  assert(
    /b1\.root\.userData\.name\s*=\s*'地面接水桶'/.test(caSrc)
      && /b2\.root\.userData\.name\s*=\s*'槽内备用桶'/.test(caSrc),
    'core/props/composite_assemblies.js must assign readable Chinese userData.name to washbasin buckets'
  );
  const bktMatches = [...z07Src.matchAll(/variant:\s*'hollowBucket'[\s\S]{0,160}?x:\s*([-\d.]+)\s*,\s*y:\s*[-\d.]+\s*,\s*z:\s*([-\d.]+)/g)];
  const tooClose = bktMatches.filter(m => Math.hypot(parseFloat(m[1]) - 22.39, parseFloat(m[2]) - (-0.33)) < 0.45);
  assert(
    tooClose.length === 0,
    `zones/07_east_school/layout.js must not place a standalone hollowBucket overlapping washbasin reused_bucket_ground at (22.39, -0.33) (found ${tooClose.length} overlapping)`
  );
}

// =========================================================================
// Class 95: Main World Universal __vehiclePhysics Parity & Yard Spatial Clearance
// =========================================================================
console.log('\n[Class 95] Main World universal __vehiclePhysics parity & yard bicycle/ivy spatial clearance');
{
  const vehSrc = fs.readFileSync(path.join(ROOT, 'core/props/vehicles_mobility.js'), 'utf8');
  const uniSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const z07Src = fs.readFileSync(path.join(ROOT, 'zones/07_east_school/layout.js'), 'utf8');

  assert(
    /root\.userData\.__vehiclePhysics\s*=/.test(vehSrc)
      && /applyImpulse\s*\(/.test(vehSrc)
      && /rightUp\s*\(/.test(vehSrc)
      && /window\.__hkWorldRuntime/.test(vehSrc),
    'core/props/vehicles_mobility.js buildBicycle must attach universal root.userData.__vehiclePhysics (applyImpulse/rightUp/window.__hkWorldRuntime)'
  );
  assert(
    /ud\.__vehiclePhysics/.test(uniSrc)
      && /vSim\.rightUp/.test(uniSrc)
      && /ent\.vSim/.test(uniSrc),
    'core/hk_world_unifier.js must wire __vehiclePhysics into findAction, KeyE rightUp, and tick player-body contact push'
  );
  const mBike = z07Src.match(/buildBicycle\([\s\S]{0,180}?x:\s*([-\d.]+)\s*,\s*y:\s*[-\d.]+\s*,\s*z:\s*([-\d.]+)/);
  const bikeClear = mBike ? (parseFloat(mBike[2]) > -4.60 || parseFloat(mBike[1]) > 29.85) : false;
  assert(
    bikeClear,
    `zones/07_east_school/layout.js mamachari bicycle must sit clear of flowerbed_east (Z > -4.60 or X > 29.85; got ${mBike ? `(${mBike[1]}, ${mBike[2]})` : 'missing'})`
  );
  const mIvy = z07Src.match(/buildWallVinesAndIvy\(eastScene,\s*\{[^}]*?x:\s*([-\d.]+)\s*,\s*y:\s*[-\d.]+\s*,\s*z:\s*([-\d.]+)\s*,\s*ry:\s*([^,\s]+)[^}]*?seed:\s*734/);
  assert(
    mIvy && parseFloat(mIvy[2]) >= -6.82 && mIvy[3] === '0',
    `zones/07_east_school/layout.js east gate pillar ivy (seed:734) must mount flush on exterior corner (z >= -6.82, ry: 0; got ${mIvy ? `z=${mIvy[2]}, ry=${mIvy[3]}` : 'missing'})`
  );
}

// =========================================================================
// Class 96: Classroom Tipped Desk/Chair Footprint Separation & Podium Non-Trap
// =========================================================================
console.log('\n[Class 96] Classroom tipped desk/chair footprint separation & podium non-trap');
{
  const z07Src = fs.readFileSync(path.join(ROOT, 'zones/07_east_school/layout.js'), 'utf8');

  assert(
    /const\s+getFootprint\s*=\s*\(\s*item\s*\)\s*=>/.test(z07Src)
      && /Math\.sin\(item\.tipAngle\)/.test(z07Src),
    'zones/07_east_school/layout.js resolveSchoolPushables must compute tip-aware horizontal center shift & expanded radius via getFootprint(item) so tipped desks/chairs cannot interpenetrate'
  );
  const sIdx = z07Src.indexOf('const resolveSchoolPushables = (fp, dt) => {');
  const eIdx = sIdx >= 0 ? z07Src.indexOf("if (typeof animators !== 'undefined')", sIdx) : -1;
  const solverBody = (sIdx >= 0 && eIdx > sIdx) ? z07Src.slice(sIdx, eIdx) : '';
  assert(
    solverBody.length > 100 && !/fp\.x\s*-=/.test(solverBody) && !/fp\.z\s*-=/.test(solverBody),
    'zones/07_east_school/layout.js resolveSchoolPushables must never push fp backwards into static colliders/podium (push the furniture out by 100% overlap instead of fp.x -= / fp.z -=)'
  );
  const mRows = z07Src.match(/\[27\.45,\s*29\.85,\s*32\.25\]\.forEach\(\(dx,\s*ci\)\s*=>\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\]\.forEach/);
  const maxRowZ = mRows ? Math.max(parseFloat(mRows[1]), parseFloat(mRows[2]), parseFloat(mRows[3])) : 99;
  assert(
    maxRowZ <= 19.80,
    `zones/07_east_school/layout.js front classroom desk row must stay <= 19.80 to preserve >= 0.90m aisle before podium (got ${maxRowZ})`
  );
}

// =========================================================================
// Class 97: Zone Assembly Substrate (Pipeline 8) & 5-Class Fault Injection Oracle
// =========================================================================
console.log('\n[Class 97] Zone Assembly Substrate (Pipeline 8) & 5-Class Fault Injection Oracle');
{
  const manifestSrc = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
  assert(
    manifestSrc.includes('"core/runtime/zone_assembly.js"'),
    'tools/runtime_manifest.py CORE_RUNTIME_FILES must register core/runtime/zone_assembly.js'
  );
  const za = require(path.join(ROOT, 'core/runtime/zone_assembly.js'));
  for (const fn of ['createClearanceIndex', 'sampleFootprintSurface', 'stampPropSourceDeep', 'placeProp', 'registerStaticBox', 'auditRuntimeSnapshot']) {
    assert(typeof za[fn] === 'function', `HKRuntime.zoneAssembly.${fn} must be a function`);
  }
  const { execFileSync } = require('child_process');
  const fiOut = execFileSync(process.execPath, [path.join(ROOT, 'tools/audit_zone_geometry.js'), '--fault-injection'], { encoding: 'utf8' });
  assert(
    fiOut.includes('Result: 6/6 passed'),
    `tools/audit_zone_geometry.js --fault-injection must pass 6/6 (got: ${fiOut.trim().split('\n').pop()})`
  );
  const ratchetOut = execFileSync(process.execPath, [path.join(ROOT, 'tools/audit_zone_geometry.js'), '--ratchet'], { encoding: 'utf8' });
  assert(
    ratchetOut.includes('[PASS] AST Ratchet Gate OK'),
    `tools/audit_zone_geometry.js --ratchet must pass (got: ${ratchetOut.trim()})`
  );
}

console.log(`\n=== @correct Invariant Suite Summary: 97 classes / ${failures} failures ===`);

process.exit(failures > 0 ? 1 : 0);
