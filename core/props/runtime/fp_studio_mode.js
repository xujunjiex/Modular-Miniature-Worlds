// ============================================================================
// Hikari-cho Prop Studio — First-Person Test & Dual-Mode Interaction Module
// 100% aligned with main scene HK.FP / FPController kinematics & controls
// ============================================================================
(() => {
  'use strict';

  const _pbKccCfg = (() => {
    try {
      const pb = window.HKRuntime && window.HKRuntime.physicsBridge;
      return (pb && typeof pb.getKccConstants === 'function') ? pb.getKccConstants() : null;
    } catch (_) { return null; }
  })();
  const FP_K = {
    gravity: 13.5,
    jumpVel: 4.65,
    walkSpeed: _pbKccCfg && Number.isFinite(_pbKccCfg.walkSpeed) ? _pbKccCfg.walkSpeed : 3.3,
    runSpeed: _pbKccCfg && Number.isFinite(_pbKccCfg.runSpeed) ? _pbKccCfg.runSpeed : 5.0,
    standEyeH: _pbKccCfg && Number.isFinite(_pbKccCfg.standEyeH) ? _pbKccCfg.standEyeH : 1.48,
    stepHeight: _pbKccCfg && Number.isFinite(_pbKccCfg.stepHeight) ? _pbKccCfg.stepHeight : 0.34,
    walkSpd: _pbKccCfg && Number.isFinite(_pbKccCfg.walkSpeed) ? _pbKccCfg.walkSpeed : 3.3,
    runSpd: _pbKccCfg && Number.isFinite(_pbKccCfg.runSpeed) ? _pbKccCfg.runSpeed : 5.0,
    crouchMul: 0.65,
    eyeStand: _pbKccCfg && Number.isFinite(_pbKccCfg.standEyeH) ? _pbKccCfg.standEyeH : 1.48,
    eyeCrouch: 0.78,
    eyeLerp: 10.0,
    radius: 0.30,
    headClearance: 0.16,
    bobAmp: 0.032,
    bobAmpCrouch: 0.016,
    bobFreq: 9.5,
    floorLimit: 9.5,
  };

  function initFPMode() {
    const studio = window.__hkStudio;
    if (!studio || !studio.THREE || !studio.scene || !studio.renderer) return;
    const T = studio.THREE;
    const scene = studio.scene;
    const renderer = studio.renderer;
    const dom = renderer.domElement;

    // [Stage 3] 向 HKRuntime 暴露宿主无关查询/刷新钩子，供共享 runtimePost 模块（fp_containers/fp_foliage/fp_street_vehicles）调用
    {
      const HR = window.HKRuntime = window.HKRuntime || {};
      HR.host = HR.host || {};
      HR.host.getActiveRoot = () => (studio && typeof studio.getRoot === 'function') ? studio.getRoot() : null;
      HR.host.scene = scene || null;
      HR.host.renderer = renderer || null;
      HR.host.camera = (typeof camera !== 'undefined' && camera) ? camera : null;
      const _prevRefresh = HR.refreshColliders;
      HR.refreshColliders = function (sceneArg) {
        const prev = _prevRefresh;
        if (typeof prev === 'function') { try { prev(sceneArg); } catch (_) {} }
        if (studio && typeof studio.refreshColliders === 'function') { try { studio.refreshColliders(); } catch (_) {} }
      };
    }

    // 1) Inject HUD DOM & CSS (matches original main scene aesthetic)
    const style = document.createElement('style');
    style.textContent = `
      #fpToggleBtn {
        cursor: pointer; border: 1px solid rgba(40,60,48,0.28); border-radius: 999px;
        padding: 4px 11px; font-size: 12px; font-weight: 600;
        background: #f4f1e6; color: #24382c; transition: all 0.15s;
        margin-left: 4px;
      }
      #fpToggleBtn:hover { background: #e8e2ce; }
      #fpToggleBtn.in-fp { background: #2c6e49; color: #fff; border-color: #1f5035; box-shadow: 0 2px 8px rgba(44,110,73,0.35); }
      #fpCrosshair {
        display: none; position: fixed; left: 50%; top: 50%;
        width: 14px; height: 14px; margin: -7px 0 0 -7px;
        border: 2px solid rgba(255,255,255,0.92); border-radius: 50%;
        box-shadow: 0 0 0 1.5px rgba(20,28,24,0.65);
        pointer-events: none; z-index: 900;
      }
      #fpCrosshair::after {
        content: ''; position: absolute; left: 50%; top: 50%;
        width: 3px; height: 3px; margin: -1.5px 0 0 -1.5px;
        background: #fff; border-radius: 50%; box-shadow: 0 0 2px rgba(0,0,0,0.8);
      }
      #fpPrompt {
        display: none; position: fixed; left: 50%; top: calc(50% + 22px);
        transform: translateX(-50%); padding: 5px 14px; border-radius: 999px;
        background: rgba(24,32,28,0.84); color: #f6f3e8; font-size: 12.5px; font-weight: 600;
        letter-spacing: 0.2px; pointer-events: none; z-index: 900;
        box-shadow: 0 4px 14px rgba(0,0,0,0.25); white-space: nowrap;
      }
      #fpHelp {
        display: none; position: fixed; left: 50%; bottom: 48px;
        transform: translateX(-50%); padding: 5px 14px; border-radius: 999px;
        background: rgba(24,32,28,0.82); color: #eef2ea; font-size: 11.5px;
        pointer-events: none; z-index: 900; white-space: nowrap;
      }
      #fpToast {
        display: none; position: fixed; left: 50%; top: 54px;
        transform: translateX(-50%); padding: 6px 16px; border-radius: 999px;
        background: rgba(30,78,52,0.92); color: #fff; font-size: 12.5px; font-weight: 600;
        pointer-events: none; z-index: 910; box-shadow: 0 4px 16px rgba(0,0,0,0.22);
      }
    `;
    document.head.appendChild(style);

    const fpCrosshair = document.createElement('div');
    fpCrosshair.id = 'fpCrosshair';
    const fpPrompt = document.createElement('div');
    fpPrompt.id = 'fpPrompt';
    const fpHelp = document.createElement('div');
    fpHelp.id = 'fpHelp';
    fpHelp.textContent = 'WASD 移动 · Shift 奔跑 · Space 跳跃 · C 蹲伏 · 拖动/双击锁定视角 · E 拾取/放回/推车 · Q 轻推 · U 使用 · G 抛掷 · F 手电 · B 碰撞盒 · V 返回';
    const fpToast = document.createElement('div');
    fpToast.id = 'fpToast';
    document.body.append(fpCrosshair, fpPrompt, fpHelp, fpToast);

    // Mount toggle button next to top-right day/night/collider bar
    const fpToggleBtn = document.createElement('button');
    fpToggleBtn.id = 'fpToggleBtn';
    fpToggleBtn.textContent = '🚶 第一人称 (V)';
    const colBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('碰撞盒'));
    if (colBtn && colBtn.parentElement) {
      colBtn.parentElement.appendChild(fpToggleBtn);
    } else {
      fpToggleBtn.style.cssText = 'position:fixed;top:12px;right:18px;z-index:920;';
      document.body.appendChild(fpToggleBtn);
    }

    let toastTimer = null;
    function showToast(msg, ms = 2400) {
      fpToast.textContent = msg;
      fpToast.style.display = 'block';
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { fpToast.style.display = 'none'; }, ms);
    }

    // 2) Perspective camera + heldSlot + flashlight
    const fpCamera = new T.PerspectiveCamera(68, window.innerWidth / Math.max(1, window.innerHeight), 0.05, 160);
    const heldSlot = new T.Group();
    heldSlot.name = '__fpHeldSlot';
    heldSlot.position.set(0.24, -0.20, -0.44);
    fpCamera.add(heldSlot);

    const flashlight = new T.SpotLight(0xfff4d6, 0, 18, Math.PI * 0.24, 0.45, 1.5);
    window.fpFlashlight = flashlight;
    flashlight.position.set(0.12, -0.06, 0);
    const flashTarget = new T.Object3D();
    flashTarget.position.set(0, -0.05, -5);
    fpCamera.add(flashlight, flashTarget);
    flashlight.target = flashTarget;
    scene.add(fpCamera);

    window.addEventListener('resize', () => {
      fpCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      fpCamera.updateProjectionMatrix();
    });

    // 3) State
    const keys = {};
    const state = {
      active: false,
      x: 0, y: 0, z: 2.2,
      vy: 0,
      yaw: 0, pitch: -0.10,
      eyeH: FP_K.eyeStand,
      onGround: true,
      onLadder: null,
      crouch: false,
      flashOn: false,
      bobPhase: 0,
      dragging: false,
      lastX: 0, lastY: 0,
      lastRoot: null,
      grabbed: null,      // { sim, node, kind: 'cart'|'basket', origPos, origRotY }
      heldItem: null,     // { body, sim, origScale, mesh }
      thrownItems: [],    // { pivot, body, sim, pos, vel, rotVel, life }
      currentAction: null,
      useAnim: null,
      seated: null,       // { root, seatPos, standPos, baseYaw, seatEyeH, isBackless }
      seatAnim: null,     // { phase: 'sit'|'stand', t, dur, fromX, fromY, fromZ, fromEye, fromYaw, fromPitch, toX, toY, toZ, toEye, toYaw, toPitch, nextSeated }
      interAnims: [],     // [{ it, from, to, t, dur }]
      heldPickable: null, // { item, root }
      worldPickables: [], // [{ item, root, pos, vel, rotVel, thrown }]
      heldTether: null,   // { root, tether, node }
      _rayAccum: 0,
      fpCamera,
    };

    function clearKeys() {
      for (const k in keys) keys[k] = false;
      state.dragging = false;
    }
    window.addEventListener('blur', clearKeys);
    window.addEventListener('contextmenu', (e) => { if (state.active) { e.preventDefault(); return; } clearKeys(); });
    window.addEventListener('pointercancel', clearKeys);
    document.addEventListener('mouseleave', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);
    document.addEventListener('pointerlockchange', clearKeys);

    // Compute safe spawn position in front of current prop
    function placeSafelyForRoot(root) {
      let cx = 0, cy = 0.7, cz = 0, maxZ = 0.6, rad = 0.8;
      if (root) {
        root.updateMatrixWorld(true);
        const box = new T.Box3().setFromObject(root);
        if (isFinite(box.min.x) && isFinite(box.max.x)) {
          const ctr = box.getCenter(new T.Vector3());
          const sz = box.getSize(new T.Vector3());
          cx = ctr.x; cy = Math.min(1.25, Math.max(0.35, ctr.y)); cz = ctr.z;
          maxZ = box.max.z;
          rad = Math.max(sz.x, sz.z) * 0.5;
        }
      }
      state.x = cx;
      state.y = 0;
      const spawnMaxR = rad > 2.35 ? (FP_K.floorLimit - 0.5) : 1.98;
      state.z = Math.min(spawnMaxR, Math.max(maxZ + 1.05, cz + rad + 1.05));
      state.vy = 0;
      state.onGround = true;
      state.crouch = false;
      state.eyeH = FP_K.eyeStand;
      state.yaw = 0; // looking along -Z toward asset
      const dist = Math.max(0.8, state.z - cz);
      state.pitch = Math.max(-0.65, Math.min(0.25, Math.atan2(cy - FP_K.eyeStand, dist)));
    }

    function releaseGrabbed(restorePos) {
      if (!state.grabbed) return;
      const g = state.grabbed;
      state.grabbed = null;
      if ((g.kind === 'vehicle' || g.kind === 'carrier') && g.vSim) {
        g.vSim.grabbed = false;
        if (g.kind === 'carrier') {
          g.vSim.pitch = 0;
          g.vSim.vx = 0; g.vSim.vy = 0; g.vSim.vz = 0;
          if (g.vSim.rollNode) {
            g.vSim.rollNode.position.y = 0;
            g.vSim.rollNode.rotation.set(g.vSim.tilt || 0, g.vSim.yaw || 0, 0);
          }
          if (typeof g.vSim.syncMountedCargo === 'function') g.vSim.syncMountedCargo(0);
        }
        if (restorePos && typeof g.vSim.resetAll === 'function') {
          g.vSim.resetAll();
        }
        if (g.root) g.root.updateMatrixWorld(true);
        if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
          window.__hkStudio.refreshColliders();
        }
        return;
      }
      if (g.kind === 'basket' && g.node) {
        g.node.position.y = 0;
        g.node.rotation.x = 0;
        g.node.rotation.z = 0;
      }
      if (restorePos && g.node) {
        g.node.position.copy(g.origPos);
        g.node.rotation.set(0, g.origRotY, 0);
      }
      if (g.sim) g.sim.wake();
    }

    function animateInteractable(it, targetVal, durSec) {
      if (!it) return;
      const cur = it.value != null ? it.value : 0;
      const dur = durSec || it.animDuration || (it.id && it.id.includes('lid') ? 0.65 : 0.50);
      // Replace any active animation on the same interactable
      for (let i = state.interAnims.length - 1; i >= 0; i--) {
        if (state.interAnims[i].it === it) state.interAnims.splice(i, 1);
      }
      it._targetVal = targetVal;
      state.interAnims.push({ it, from: cur, to: targetVal, t: 0, dur });
    }

    function standUpFromSeat(silent) {
      if (!state.seated && !(state.seatAnim && state.seatAnim.phase === 'sit')) return;
      const s = state.seated || (state.seatAnim && state.seatAnim.nextSeated);
      const proto = window.HKRuntime && window.HKRuntime.protocols;
      state.seated = null;
      if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.popMode('seated');
      if (silent || !s || !proto) {
        state.seatAnim = null;
        if (s) {
          state.x = Math.max(-FP_K.floorLimit, Math.min(FP_K.floorLimit, s.standPos.x));
          state.z = Math.max(-FP_K.floorLimit, Math.min(FP_K.floorLimit, s.standPos.z));
          state.y = 0;
        }
        state.vy = 0;
        state.onGround = true;
        return;
      }
      state.seatAnim = proto.createStandAnim(state, s, { dur: 0.42, standEyeH: FP_K.eyeStand, floorLimit: FP_K.floorLimit, flatFloor: true });
      showToast(`正在起身离开${s.seatName || '座椅'}…`, 1100);
    }

    function sitOnBench(root, hitPoint) {
      const proto = window.HKRuntime && window.HKRuntime.protocols;
      if (!root || state.seatAnim || !proto) return;
      if (root.userData && root.userData.__fcFolded) {
        showToast('🪑 折叠椅处于收拢状态，按 [U] 展开后再入座', 1500);
        return;
      }
      const seatedObj = proto.computeSeatPlan(root, hitPoint, state, { flatFloor: true });
      if (!seatedObj) return;
      state.crouch = false;
      state.vy = 0;
      state.onGround = true;
      state.seatAnim = proto.createSeatAnim(state, seatedObj, { dur: 0.48 });
      if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.pushMode('seated', { allowRmbDrag: true, allowPointerLock: true, allowWasd: false });
      showToast(`🪑 正在坐上${seatedObj.seatName}（拖动鼠标环顾 · 按 E / Space / WASD 起身）`, 2000);
    }

    // Live Placement Ghost / Red-Collider Preview (100% bound collider primitive(s) of held item)
    const placementPreview = (() => {
      const grp = new T.Group();
      grp.name = '__hk_placement_preview';
      grp.visible = false;
      const fillMat = new T.MeshBasicMaterial({
        color: 0x38f294, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide,
      });
      const edgeMat = new T.LineBasicMaterial({ color: 0x38f294, transparent: true, opacity: 0.92, depthTest: false });
      let cachedBody = null;
      let shapeNode = null;
      let localMinY = -0.05;

      const clearShape = () => {
        if (shapeNode) {
          shapeNode.traverse((o) => {
            if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
          });
          grp.remove(shapeNode);
          shapeNode = null;
        }
        cachedBody = null;
      };

      const ensureShapeForBody = (body) => {
        if (cachedBody === body && shapeNode) return;
        clearShape();
        cachedBody = body;
        if (window.HKProps && typeof window.HKProps.buildBodyColliderPreviewGroup === 'function') {
          shapeNode = window.HKProps.buildBodyColliderPreviewGroup(body, fillMat, edgeMat);
          localMinY = (shapeNode.userData && isFinite(shapeNode.userData.localMinY)) ? shapeNode.userData.localMinY : -((body.meta && body.meta.halfH) || 0.05);
        } else {
          const dims = (window.HKProps && typeof window.HKProps.getBodyFootprintDims === 'function')
            ? window.HKProps.getBodyFootprintDims(body)
            : { w: 0.10, d: 0.10, h: 0.10, halfH: 0.05 };
          const boxGeo = new T.BoxGeometry(dims.w, dims.h, dims.d);
          const m = new T.Mesh(boxGeo, fillMat);
          m.renderOrder = 998;
          const e = new T.LineSegments(new T.EdgesGeometry(boxGeo), edgeMat);
          e.renderOrder = 999;
          m.add(e);
          shapeNode = m;
          localMinY = -dims.halfH;
        }
        grp.add(shapeNode);
      };

      if (scene) scene.add(grp);
      return {
        group: grp, fillMat, edgeMat,
        hide() { grp.visible = false; },
        updateFromPlan(plan, held) {
          if (!plan || plan.kind !== 'surfacePlace' || !held || !held.body) {
            grp.visible = false;
            return;
          }
          ensureShapeForBody(held.body);
          const pos = (plan.allowed && plan.solvedWorldPos) ? plan.solvedWorldPos : plan.hitPoint;
          if (!pos) { grp.visible = false; return; }
          const ok = !!plan.allowed;
          const col = ok ? 0x38f294 : 0xff4757;
          fillMat.color.setHex(col);
          fillMat.opacity = ok ? 0.22 : 0.28;
          edgeMat.color.setHex(col);
          grp.scale.set(1, 1, 1);
          grp.position.set(pos.x, pos.y - localMinY + 0.002, pos.z);
          grp.rotation.set(0, (plan.solvedYaw != null ? plan.solvedYaw : (state.yaw || 0)), 0);
          grp.visible = true;
        },
      };
    })();

    function findBestFixedSlot(root, heldBody) {
      const slots = root && root.userData && root.userData.fixedSlots;
      if (!Array.isArray(slots) || slots.length === 0) return null;
      const eyeW = new T.Vector3(state.x, state.y + state.eyeH, state.z);
      const fwdW = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
      const wp = new T.Vector3();
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        if (!sl || sl.occupant || !sl.isPortableSlot) continue;
        if (typeof sl.requireOpenFn === 'function' && !sl.requireOpenFn()) continue;
        sl.getWorldPos(wp);
        const toSlot = wp.clone().sub(eyeW);
        const dist = toSlot.length();
        if (dist > 2.15 || dist < 0.15) continue;
        const dot = toSlot.dot(fwdW) / dist;
        if (dot < 0.78) continue;
        const perp = Math.sqrt(Math.max(0, 1 - dot * dot)) * dist;
        if (perp > (sl.hitRadius || 0.26) + 0.14) continue;
        const score = perp * 2.2 + dist * 0.35;
        if (score < bestScore) {
          bestScore = score;
          best = sl;
        }
      }
      if (!best) return null;
      // 1) 原位回放豁免：任何从固定槽位/工具箱/书架手记位取出的原生道具，放回自身原槽位或同一工具箱任意空位一律允许！
      const isOwnHomeSlot = !!(
        (heldBody && heldBody.initShelvedIn && heldBody.initShelvedIn.slotId === best.id) ||
        (best.homeBody && best.homeBody === heldBody) ||
        (best.acceptBodyId && heldBody && best.acceptBodyId === heldBody.id) ||
        (best.isPortableSlot && heldBody && heldBody.initShelvedIn && heldBody.initShelvedIn.isPortableDocked)
      );
      let allowed = isOwnHomeSlot
        ? true
        : ((window.HKProps && typeof window.HKProps.canPlaceInSlot === 'function')
            ? window.HKProps.canPlaceInSlot(heldBody, best.category)
            : true);
      // 2) 非原位物品还需校验平面投影尺寸，防止宽报纸/大件塞入窄半格抽屉探出侧板！
      if (allowed && !isOwnHomeSlot && heldBody && heldBody.meta && best.halfX && best.halfZ) {
        const bw = (heldBody.meta.halfX || heldBody.meta.radius || 0.04) * 2;
        const bd = (heldBody.meta.halfZ || heldBody.meta.radius || 0.04) * 2;
        if (bw > best.halfX * 2 + 0.002 || bd > best.halfZ * 2 + 0.002) {
          allowed = false;
        }
      }
      return { slot: best, allowed, isOwnHomeSlot };
    }

    function resolveStudioHeldPlacement(h) {
      if (!h || !h.tSim || !h.body) return { kind: 'drop', allowed: true, label: '' };
      raycaster.setFromCamera(new T.Vector2(0, 0), fpCamera);
      const vSimMount = h.tSim.root && h.tSim.root.userData && h.tSim.root.userData.__vehiclePhysics;
      // [Stage 3] 统一经由 HKRuntime.heldController.solveWorldPlacement -> HKProps.resolveHeldPlacement
      const hcShared = window.HKRuntime && window.HKRuntime.heldController;
      if (hcShared && typeof hcShared.solveWorldPlacement === 'function') {
        const unified = hcShared.solveWorldPlacement({
          scene: studio.scene || scene,
          camera: fpCamera,
          heldObj: h.pivot || h.body.pivot,
          body: h.body,
          tSim: h.tSim,
          vSim: vSimMount,
          heldSlot,
          fp: state,
          maxDist: 2.2,
          findBestFixedSlot,
        });
        if (unified) return unified;
      }
      if (window.HKProps && typeof window.HKProps.resolveHeldPlacement === 'function') {
        return window.HKProps.resolveHeldPlacement({
          raycaster,
          playerPos: { x: state.x, y: state.y, z: state.z },
          root: h.tSim.root,
          body: h.body,
          vSim: vSimMount,
          findBestFixedSlot,
          preferYaw: state.yaw,
          maxDist: 2.2,
        });
      }
      return { kind: 'drop', allowed: true, label: '' };
    }

    function returnHeldToSim() {
      if (!state.heldItem) return 'none';
      const h = state.heldItem;
      // [Stage 3] 桌面/容器子刚体统一委托共享 HKRuntime.protocols.placeHeldTabletopBody
      if (h.tSim && h.body && window.HKRuntime && window.HKRuntime.protocols && typeof window.HKRuntime.protocols.placeHeldTabletopBody === 'function') {
        const planShared = resolveStudioHeldPlacement(h);
        const resShared = window.HKRuntime.protocols.placeHeldTabletopBody(h, planShared, {
          state, fp: state, camera: fpCamera, hc: window.HKRuntime.heldController, heldSlot,
        });
        if (resShared && resShared.feedback) showToast(resShared.feedback, 2000);
        if (resShared && resShared.handled) {
          state.heldItem = null;
          state.useAnim = null;
          placementPreview.hide();
          return resShared.status || 'placed';
        }
        return 'rejected';
      }
      if (h.tSim && h.body) {
        const b = h.body;
        const vSimMount = h.tSim.root && h.tSim.root.userData && h.tSim.root.userData.__vehiclePhysics;
        const plan = resolveStudioHeldPlacement(h);

        // 1) Fixed-slot container (04_SPECIAL_INTERACTION_SPEC v6.4 §5.15: PLACEABLE_ITEM_TABLE)
        if (plan.kind === 'fixedSlot' && plan.slotInfo && plan.slotInfo.slot) {
          const bestSlotInfo = plan.slotInfo;
          if (!bestSlotInfo.allowed) {
            const allowList = (window.HKProps && typeof window.HKProps.getPlaceableList === 'function')
              ? window.HKProps.getPlaceableList(bestSlotInfo.slot.category).slice(0, 4).map((x) => x.label).join('、')
              : '合规小件';
            showToast(`🚫 「${bestSlotInfo.slot.label}」不可放入「${b.label}」（仅限：${allowList}等）`, 2200);
            return 'rejected';
          }
          const sl = bestSlotInfo.slot;
          const itemH = (b.meta && b.meta.halfH ? b.meta.halfH * 2 : 0.14);
          if (sl.clearH != null && itemH > sl.clearH - 0.002) {
            showToast(`🚫 「${b.label}」过高（${(itemH * 100).toFixed(0)}cm），无法放入净高 ${(sl.clearH * 100).toFixed(0)}cm 的「${sl.label}」`, 2200);
            return 'rejected';
          }
          state.heldItem = null;
          state.useAnim = null;
          heldSlot.remove(h.pivot);
          h.tSim.itemsGroup.add(b.pivot);
          const halfH = (b.meta && b.meta.halfH) || 0.07;
          const localP = typeof sl.getRootBodyPos === 'function'
            ? sl.getRootBodyPos(halfH, new T.Vector3())
            : sl.getRootLocalPos(new T.Vector3()).add(new T.Vector3(0, halfH, 0));
          const parentBodyLocal = typeof sl.getBodyLocalPos === 'function'
            ? sl.getBodyLocalPos(halfH, new T.Vector3())
            : sl.localPos.clone().add(new T.Vector3(0, halfH, 0));
          b.shelvedIn = {
            slotId: sl.id,
            slotRef: sl,
            parentNode: sl.parentNode || null,
            localPos: parentBodyLocal,
            homePos: localP.clone(),
            homeYaw: sl.localYaw || 0,
            containerLabel: sl.label,
            requireDoorOpen: sl.requireOpenFn,
            isPortableDocked: !!(sl.isPortableSlot || (b.initShelvedIn && b.initShelvedIn.isPortableDocked)),
            parentBoxBody: (b.initShelvedIn && b.initShelvedIn.parentBoxBody) || null,
          };
          if (b.shelvedIn.isPortableDocked) { const _crs = Array.isArray(b._colliderRefs) ? b._colliderRefs : (b._colliderRef ? [b._colliderRef] : []); _crs.forEach((c) => { if (c) c.disabled = true; }); }
          sl.occupant = b;
          b.pos.copy(localP);
          b.vel.set(0, 0, 0);
          b.tilt = 0; b.tiltVel = 0; b.rollAng = 0;
          b.yaw = sl.localYaw || 0;
          b.onSurface = true;
          if (!h.tSim.bodies.includes(b)) h.tSim.bodies.push(b);
          if (typeof h.tSim._syncShelvedTransform === 'function') h.tSim._syncShelvedTransform(b);
          else h.tSim._syncTransform(b);
          showToast(`📦 已将「${b.label}」固定放入「${sl.label}」`, 1500);
          return 'slotted';
        }

        // 2) Open portable/nested sub-container (e.g. toolBox on ground OR inside vehicle) OR static shelf home
        if (plan.kind === 'shelfHome' && b.initShelvedIn) {
          state.heldItem = null;
          state.useAnim = null;
          heldSlot.remove(h.pivot);
          h.tSim.itemsGroup.add(b.pivot);
          b.shelvedIn = b.initShelvedIn;
          if (b.shelvedIn.isPortableDocked || b.shelvedIn.parentBoxBody) {
            const _crs = Array.isArray(b._colliderRefs) ? b._colliderRefs : (b._colliderRef ? [b._colliderRef] : []);
            _crs.forEach((c) => { if (c) c.disabled = true; });
          }
          if (b.initShelvedIn.homePos) b.pos.copy(b.initShelvedIn.homePos);
          b.vel.set(0, 0, 0);
          b.tilt = 0; b.tiltVel = 0; b.rollAng = 0;
          if (b.initShelvedIn.homeYaw !== undefined) b.yaw = b.initShelvedIn.homeYaw;
          b.onSurface = true;
          if (!h.tSim.bodies.includes(b)) h.tSim.bodies.push(b);
          if (typeof h.tSim._syncShelvedTransform === 'function') h.tSim._syncShelvedTransform(b);
          else h.tSim._syncTransform(b);
          showToast(`📦 已将「${b.label}」放回「${plan.label || b.initShelvedIn.containerLabel || '箱内'}」`, 1500);
          return 'shelved';
        }

        // 3) Vehicle cargo zone / vehicle hull mount (ONLY when aiming directly at vehicle, NEVER detached ground items!)
        if (plan.kind === 'vehicleMount' && vSimMount) {
          if (!plan.allowed) {
            const allowStr = typeof vSimMount.getAllowedLabelsSummary === 'function' ? vSimMount.getAllowedLabelsSummary(5) : '';
            showToast(`🚫 「${vSimMount.label}」不可装载「${b.label}」（仅限：${allowStr}）`, 2200);
            return 'rejected';
          }
          state.heldItem = null;
          state.useAnim = null;
          heldSlot.remove(h.pivot);
          h.tSim.itemsGroup.add(b.pivot);
          if (!h.tSim.bodies.includes(b)) h.tSim.bodies.push(b);
          const mountedOk = typeof vSimMount.mountBodyAtWorldPt === 'function'
            ? vSimMount.mountBodyAtWorldPt(b, plan.hitPoint, state.yaw - vSimMount.yaw)
            : vSimMount.mountBody(b);
          if (mountedOk) {
            showToast(`📦 已将「${b.label}」固定装上「${vSimMount.label}」（总重 ${vSimMount.getTotalMass()}kg）`, 1600);
            return 'mounted';
          }
          const dirF = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
          const eyeF = new T.Vector3(state.x, state.y + state.eyeH, state.z);
          const placeF = eyeF.clone().addScaledVector(dirF, 0.95);
          placeF.y = Math.max(0.10, placeF.y);
          h.tSim.placeBodyAt(b, placeF);
          showToast(`⚠️ 「${vSimMount.label}」当前空间已满，已轻放地面`, 1600);
          return 'placed';
        }

        // 4) Unified SurfaceOccupancySolver horizontal surface placement (0 wall clipping, 0 neighbor overlap, full-capacity reject!)
        if (plan.kind === 'surfacePlace' && plan.hitPoint && h.tSim.root) {
          if (!plan.allowed) {
            const lbl = plan.label || '该区域';
            if (plan.rejectReason === 'too_tall') {
              const chCm = ((plan.clearH || 0) * 100).toFixed(0);
              const ihCm = ((plan.itemH || 0) * 100).toFixed(0);
              showToast(`🚫 「${b.label}」过高（${ihCm}cm），无法放入净高 ${chCm}cm 的「${lbl}」`, 2200);
            } else if (plan.rejectReason === 'too_large') {
              showToast(`🚫 「${b.label}」尺寸超出「${lbl}」内腔净空，无法放入`, 2200);
            } else {
              showToast(`🚫 「${lbl}」空间已满，无法继续放入「${b.label}」`, 2200);
            }
            return 'rejected';
          }
          const bHalfH = (b.meta && b.meta.halfH) || 0.07;
          const itemH = bHalfH * 2;
          // Headroom check: cast upward from hitPoint to prevent clipping tall items into shallow drawers/shelves
          const upOrigin = plan.hitPoint.clone();
          upOrigin.y += 0.012;
          const upRay = new T.Raycaster(upOrigin, new T.Vector3(0, 1, 0), 0.005, itemH + 0.05);
          upRay.camera = fpCamera;
          const upHits = upRay.intersectObject(h.tSim.root, true);
          let clearH = Infinity;
          for (let ui = 0; ui < upHits.length; ui++) {
            const uh = upHits[ui];
            if (!uh.object || uh.object.isSprite || uh.object.isLine || uh.object.isPoints) continue;
            let vis = true;
            for (let p = uh.object; p; p = p.parent) { if (!p.visible) { vis = false; break; } }
            if (!vis) continue;
            let skip = false;
            for (let p = uh.object; p; p = p.parent) {
              if (p === b.pivot || p === h.tSim.itemsGroup) { skip = true; break; }
            }
            if (skip) continue;
            clearH = uh.distance + 0.012;
            break;
          }
          if (clearH < itemH - 0.003) {
            showToast(`🚫 「${b.label}」过高（${(itemH * 100).toFixed(0)}cm），此处净高仅 ${(clearH * 100).toFixed(0)}cm`, 2000);
            return 'rejected';
          }

          state.heldItem = null;
          state.useAnim = null;
          heldSlot.remove(h.pivot);
          b.shelvedIn = null;
          b._dockCooldown = 0;
          b._dockRestT = 0;
          placementPreview.hide();
          b.yaw = (plan.solvedYaw != null) ? plan.solvedYaw : state.yaw;
          const exactPt = plan.solvedWorldPos ? plan.solvedWorldPos.clone() : plan.hitPoint.clone();
          if (plan.solvedWorldPos) {
            // Exact SurfaceOccupancySolver placement: bypass legacy wall-ignoring placeBodyAt clamp!
            if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
            h.tSim.itemsGroup.add(b.pivot);
            if (!h.tSim.bodies.includes(b)) h.tSim.bodies.push(b);
            h.tSim.root.updateMatrixWorld(true);
            const _invR0 = new T.Matrix4().copy(h.tSim.root.matrixWorld).invert();
            const _lp0 = exactPt.clone().applyMatrix4(_invR0);
            b.pos.set(_lp0.x, _lp0.y + bHalfH, _lp0.z);
          } else {
            const placeP = exactPt.clone();
            placeP.y += bHalfH + 0.003;
            h.tSim.placeBodyAt(b, placeP);
          }

          // Exact 0mm Box3 grounding at plan.hitPoint.y (preserve crosshair X/Z after wall/body separation)
          h.tSim.root.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(h.tSim.root.matrixWorld).invert();
          const targetSurfLocalY = plan.hitPoint.clone().applyMatrix4(invR).y;
          b.pos.y = targetSurfLocalY + (typeof h.tSim._effectiveHalfH === 'function' ? h.tSim._effectiveHalfH(b) : bHalfH);
          b.vel.set(0, 0, 0);
          b.tilt = b.spawnTilt || 0;
          b.tiltVel = 0;
          b.onSurface = true;
          b.wasThrown = false;
          if (typeof h.tSim._syncTransform === 'function') h.tSim._syncTransform(b);
          if (b.pivot) {
            b.pivot.updateMatrixWorld(true);
            const bb = new T.Box3().setFromObject(b.pivot);
            if (!bb.isEmpty()) {
              const rootMinY = bb.min.clone().applyMatrix4(invR).y;
              const deltaY = targetSurfLocalY - rootMinY;
              if (Math.abs(deltaY) < 0.25) {
                b.pos.y += deltaY;
                if (typeof h.tSim._syncTransform === 'function') h.tSim._syncTransform(b);
              }
            }
          }

          // Attach to moving drawer node (or static root) so item stays rock-solid & rides with drawers immediately
          const supNode = plan.supportNode || h.tSim.root;
          supNode.updateMatrixWorld(true);
          const worldCenter = b.pos.clone().applyMatrix4(h.tSim.root.matrixWorld);
          const invSup = new T.Matrix4().copy(supNode.matrixWorld).invert();
          const localInSup = worldCenter.applyMatrix4(invSup);
          b.shelvedIn = {
            isAutoDocked: true,
            preservePose: true,
            parentNode: supNode,
            localPos: localInSup,
            homePos: b.pos.clone(),
            homeYaw: b.yaw,
            containerLabel: plan.label || '台面',
            requireDoorOpen: typeof plan.requireDoorOpen === 'function' ? plan.requireDoorOpen : (() => true),
          };
          if (typeof h.tSim._syncShelvedTransform === 'function') h.tSim._syncShelvedTransform(b);
          showToast(`📦 已将「${b.label}」精确放置在「${plan.label || '台面'}」`, 1400);
          return 'placed';
        }
      }

      state.heldItem = null;
      state.useAnim = null;
      heldSlot.remove(h.pivot);
      if (h.tSim) {
        const b = h.body;
        if (b && b.variant === 'foldingChair' && typeof b.mesh.userData.__syncFoldingChairState === 'function') {
          const dirFC = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
          const placeFC = new T.Vector3(state.x + dirFC.x * 0.92, 0.2, state.z + dirFC.z * 0.92);
          placeFC.x = Math.max(-FP_K.floorLimit + 0.35, Math.min(FP_K.floorLimit - 0.35, placeFC.x));
          placeFC.z = Math.max(-FP_K.floorLimit + 0.35, Math.min(FP_K.floorLimit - 0.35, placeFC.z));
          h.tSim.itemsGroup.add(b.pivot);
          if (!h.tSim.bodies.includes(b)) h.tSim.bodies.push(b);
          b.yaw = state.yaw + Math.PI;
          b.pos.set(placeFC.x, 0.41, placeFC.z);
          b.vel.set(0, 0, 0);
          b.onSurface = true;
          b.mesh.userData.__syncFoldingChairState(b, false);
          showToast(b.mesh.userData.__fcFolded ? '🪑 已将折叠椅平放地面（按 E 可再次拿起）' : '🪑 已将折叠椅展开立于地面（可直接按 E 入座！）', 1700);
          return 'placed';
        }
        const dir = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
        const eyeP = new T.Vector3(state.x, state.y + state.eyeH, state.z);
        // Safe raycast drop placement: land cleanly on aimed horizontal surface, floor plane y=0, or step back from vertical wall!
        const bRad = (h.body && h.body.meta && h.body.meta.radius) || 0.06;
        const bHalfH = (h.body && h.body.meta && h.body.meta.halfH) || 0.07;
        let placeP = eyeP.clone().addScaledVector(dir, 0.95);
        if (dir.y < -0.08) {
          const tFloor = -eyeP.y / dir.y;
          if (tFloor > 0.25 && tFloor < 2.2) {
            placeP.copy(eyeP).addScaledVector(dir, tFloor);
          }
        }
        placeP.y = Math.max(bHalfH + 0.004, placeP.y);
        if (h.tSim.root) {
          const dropRay = new T.Raycaster(eyeP, dir, 0.08, 1.85);
          dropRay.camera = fpCamera;
          const dHits = dropRay.intersectObject(h.tSim.root, true);
          for (let di = 0; di < dHits.length; di++) {
            const dh = dHits[di];
            if (!dh.object || !dh.object.visible || dh.object.isSprite || dh.object.isLine || dh.object.isPoints) continue;
            let isOwn = false;
            for (let p = dh.object; p; p = p.parent) { if (p === h.body.pivot) { isOwn = true; break; } }
            if (isOwn) continue;
            const n = dh.face ? dh.face.normal.clone().transformDirection(dh.object.matrixWorld).normalize() : new T.Vector3(0, 1, 0);
            if (n.y > 0.55) {
              placeP.copy(dh.point);
              placeP.y += bHalfH + 0.004;
            } else {
              placeP.copy(dh.point).addScaledVector(n, bRad + 0.06);
              placeP.y = Math.max(bHalfH + 0.004, placeP.y);
            }
            break;
          }
        }
        // Anti-overlap placement separation against all existing bodies (including shelvedIn cans/bottles!)
        if (h.tSim && Array.isArray(h.tSim.bodies) && h.tSim.root) {
          h.tSim.root.updateMatrixWorld(true);
          const _ow = new T.Vector3();
          for (let pass = 0; pass < 4; pass++) {
            for (let bi = 0; bi < h.tSim.bodies.length; bi++) {
              const ob = h.tSim.bodies[bi];
              if (!ob || ob === h.body || ob.shattered || !ob.pivot) continue;
              ob.pivot.getWorldPosition(_ow);
              const oHalfH = (ob.meta && ob.meta.halfH) || 0.06;
              if (Math.abs(_ow.y - placeP.y) > (bHalfH + oHalfH + 0.03)) continue;
              const oRad = (ob.meta && ob.meta.radius) || 0.05;
              const minSep = bRad + oRad + 0.015;
              let dx = placeP.x - _ow.x, dz = placeP.z - _ow.z;
              let dist = Math.hypot(dx, dz);
              if (dist < minSep) {
                if (dist < 1e-4) { dx = 1; dz = 0; dist = 1; }
                const push = (minSep - dist) + 0.004;
                placeP.x += (dx / dist) * push;
                placeP.z += (dz / dist) * push;
              }
            }
          }
        }
        h.tSim.placeBodyAt(h.body, placeP);
      } else if (h.sim && h.sim.fillGroup) {
        const cRoot = h.sim.root || (studio.getRoot ? studio.getRoot() : null);
        const vSimC = cRoot && cRoot.userData && cRoot.userData.__vehiclePhysics;
        if (vSimC && (vSimC.tipped || Math.abs(vSimC.tilt) > 0.35)) {
          // v4.6 Common Sense: cart is overturned — NEVER animate item back into tipped basket; drop cleanly onto floor!
          const dir = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
          const eyeP = new T.Vector3(state.x, state.y + state.eyeH, state.z);
          const placeP = eyeP.clone().addScaledVector(dir, 0.90);
          const rad = (h.body && h.body.meta && h.body.meta.radius) || 0.06;
          placeP.y = Math.max(rad + 0.04, Math.min(0.65, placeP.y));
          scene.add(h.pivot);
          h.pivot.position.copy(placeP);
          state.thrownItems.push({
            pivot: h.pivot,
            body: h.body,
            sim: null,
            pos: placeP.clone(),
            vel: new T.Vector3(0, -0.35, 0),
            rotVel: new T.Vector3(0, 0, 0),
            life: 0,
          });
        } else {
          h.sim.fillGroup.add(h.pivot);
          h.body.pos.set(0, h.sim.spec.dropY, 0);
          h.body.vel.set(0, -0.3, 0);
          h.body.supported = false;
          h.body.onFloor = false;
          h.sim.bodies.push(h.body);
          h.sim.wake();
        }
      }
    }

    function cleanupFpPickablesAndTether() {
      state.onLadder = null;
      if (state.heldTether) {
        try { state.heldTether.tether.hangUp(); } catch (e) {}
        state.heldTether = null;
      }
      if (state.heldPickable) {
        const it = state.heldPickable.item;
        heldSlot.remove(it.mesh);
        if (it.homeParent) {
          it.homeParent.add(it.mesh);
          it.mesh.position.copy(it.homePos);
          it.mesh.rotation.copy(it.homeRot);
        }
        it.state = 'home';
        state.heldPickable = null;
      }
      while (state.worldPickables.length > 0) {
        const wp = state.worldPickables.pop();
        scene.remove(wp.item.mesh);
        if (wp.item.homeParent) {
          wp.item.homeParent.add(wp.item.mesh);
          wp.item.mesh.position.copy(wp.item.homePos);
          wp.item.mesh.rotation.copy(wp.item.homeRot);
        }
        wp.item.state = 'home';
      }
    }

    function pickupFpPickable(item, root) {
      for (let i = state.worldPickables.length - 1; i >= 0; i--) {
        if (state.worldPickables[i].item === item) state.worldPickables.splice(i, 1);
      }
      if (item.mesh.parent) item.mesh.parent.remove(item.mesh);
      item.mesh.position.copy(item.holdPos || new T.Vector3(0.08, -0.18, -0.32));
      item.mesh.rotation.copy(item.holdRot || new T.Euler(0, 0, 0));
      heldSlot.add(item.mesh);
      item.state = 'held';
      state.heldPickable = { item, root };
      const uHint = item.useAction ? `按 U ${item.useAction} · ` : '';
      showToast(`✅ 已拾取「${item.label}」！${uHint}对准${item.containerLabel}按 E 放回 · 按 G 抛掷`, 2400);
    }

    function placeFpPickableHome(item) {
      heldSlot.remove(item.mesh);
      if (item.homeParent) {
        item.homeParent.add(item.mesh);
        item.mesh.position.copy(item.homePos);
        item.mesh.rotation.copy(item.homeRot);
      }
      item.state = 'home';
      item._sprayTimer = 0;
      state.heldPickable = null;
      showToast(`✅ 已将「${item.label}」放回「${item.containerLabel}」！`, 1600);
    }

    function placeFpPickableWorld(item, root) {
      heldSlot.remove(item.mesh);
      const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
      const px = Math.max(-FP_K.floorLimit + 0.3, Math.min(FP_K.floorLimit - 0.3, state.x + fwdX * 0.92));
      const pz = Math.max(-FP_K.floorLimit + 0.3, Math.min(FP_K.floorLimit - 0.3, state.z + fwdZ * 0.92));
      item.mesh.position.set(px, 0.002, pz);
      item.mesh.rotation.set(0, state.yaw + Math.PI, 0);
      scene.add(item.mesh);
      item.state = 'world';
      item._sprayTimer = 0;
      state.worldPickables.push({
        item, root,
        pos: item.mesh.position.clone(),
        vel: new T.Vector3(0, 0, 0),
        rotVel: new T.Vector3(0, 0, 0),
        thrown: false,
      });
      state.heldPickable = null;
      showToast(`已将「${item.label}」轻放地面（对准按 E 可重新拾取）`, 1600);
    }

    // Crosshair-exact ballistic throw solver: launches strictly in the crosshair vertical plane
    // toward the exact raycast aim target (tabletop / drawer / shelf / floor / air), zero right-hand parallax drift!
    function computeCrosshairThrow(root, ignorePivot, bodyHalfH = 0.06) {
      const eyeP = new T.Vector3();
      fpCamera.getWorldPosition(eyeP);
      const dir = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
      const camUp = new T.Vector3(0, 1, 0).applyQuaternion(fpCamera.quaternion).normalize();
      let hitDist = 6.0;
      let targetP = eyeP.clone().addScaledVector(dir, hitDist);
      let hasSurfaceHit = false;
      let hitNormalY = 0;

      // 1) Floor plane y = 0 intersection
      if (dir.y < -0.02) {
        const tFloor = -eyeP.y / dir.y;
        if (tFloor > 0.18 && tFloor < 12.0) {
          hitDist = tFloor;
          targetP.copy(eyeP).addScaledVector(dir, tFloor);
          hasSurfaceHit = true;
          hitNormalY = 1;
        }
      }
      // 2) Prop / furniture surface intersection (closer than floor)
      if (root) {
        const tSim = root.userData && root.userData.__tabletopPhysics;
        const aimRay = new T.Raycaster(eyeP, dir, 0.08, Math.min(hitDist, 12.0));
        aimRay.camera = fpCamera;
        const hits = aimRay.intersectObject(root, true);
        for (let i = 0; i < hits.length; i++) {
          const hh = hits[i];
          if (!hh.object || hh.object.isSprite || hh.object.isLine || hh.object.isPoints) continue;
          let vis = true;
          for (let p = hh.object; p; p = p.parent) { if (!p.visible) { vis = false; break; } }
          if (!vis) continue;
          let skip = false;
          for (let p = hh.object; p; p = p.parent) {
            if (ignorePivot && p === ignorePivot) { skip = true; break; }
            if (tSim && tSim.itemsGroup && p === tSim.itemsGroup) { skip = true; break; }
          }
          if (skip) continue;
          hitDist = hh.distance;
          targetP.copy(hh.point);
          const n = hh.face
            ? hh.face.normal.clone().transformDirection(hh.object.matrixWorld).normalize()
            : new T.Vector3(0, 1, 0);
          hitNormalY = n.y;
          hasSurfaceHit = true;
          break;
        }
      }
      if (hasSurfaceHit && hitNormalY > 0.55) {
        targetP.y += bodyHalfH + 0.005;
      }

      // Launch strictly on the crosshair vertical plane (zero lateral offset!)
      const launchDist = Math.min(0.36, Math.max(0.14, hitDist * 0.40));
      const startP = eyeP.clone().addScaledVector(dir, launchDist).addScaledVector(camUp, -0.035);
      if (startP.y < bodyHalfH + 0.03) startP.y = bodyHalfH + 0.03;

      const delta = targetP.clone().sub(startP);
      const dist = delta.length();
      const g = 9.81;
      const flightT = hasSurfaceHit && dist <= 2.6
        ? Math.max(0.14, Math.min(0.46, dist / 4.2))
        : Math.max(0.32, Math.min(0.85, dist / 5.6));
      const vel = new T.Vector3(
        delta.x / flightT,
        (delta.y + 0.5 * g * flightT * flightT) / flightT,
        delta.z / flightT
      );
      const spd = vel.length();
      if (spd > 7.8) vel.multiplyScalar(7.8 / spd);
      return { startP, vel, targetP, hitDist, hasSurfaceHit };
    }

    function throwFpPickable() {
      if (!state.heldPickable) return;
      const { item, root } = state.heldPickable;
      state.heldPickable = null;
      item._sprayTimer = 0;
      const wq = new T.Quaternion();
      heldSlot.getWorldQuaternion(wq);
      heldSlot.remove(item.mesh);
      const shot = computeCrosshairThrow(root, item.mesh, 0.06);
      item.mesh.position.copy(shot.startP);
      item.mesh.quaternion.copy(wq);
      scene.add(item.mesh);
      item.state = 'world';
      state.worldPickables.push({
        item, root,
        pos: shot.startP.clone(),
        vel: shot.vel.clone(),
        rotVel: new T.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4),
        thrown: true,
      });
      showToast(`💨 已沿准星方向抛掷「${item.label}」！`, 1300);
    }

    function releaseHeldTether(hangUp) {
      if (!state.heldTether) return;
      const { tether } = state.heldTether;
      state.heldTether = null;
      if (hangUp) {
        tether.hangUp();
        showToast(tether.hangUpToast || `✅ 已将「${tether.label || '连线听筒'}」挂回机座`, 1500);
      } else {
        tether.detachToDangle();
        showToast(tether.dangleToast || `📞 「${tether.label || '听筒'}」已脱手，连着软管垂挂在机座旁`, 1800);
      }
    }

    function toggle(force) {
      const next = force !== undefined ? !!force : !state.active;
      if (next === state.active) return;
      state.active = next;
      if (!next) {
        const _ilExit = document.getElementById('interactList');
        if (_ilExit) {
          if (_ilExit.parentElement) _ilExit.parentElement.style.display = '';
          for (let ci = 0; ci < _ilExit.children.length; ci++) _ilExit.children[ci].style.display = '';
        }
      }
      clearKeys();
      if (studio.controls) studio.controls.enabled = !next;
      if (window.HKRuntime && window.HKRuntime.inputArbiter) {
        if (next) window.HKRuntime.inputArbiter.pushMode('fp', { allowRmbDrag: true, allowPointerLock: true, allowWasd: true });
        else window.HKRuntime.inputArbiter.popMode('fp');
      }
      fpToggleBtn.classList.toggle('in-fp', next);
      fpToggleBtn.textContent = next ? '🗺️ 返回轨道 (V)' : '🚶 第一人称 (V)';
      fpCrosshair.style.display = next ? 'block' : 'none';
      fpHelp.style.display = next ? 'block' : 'none';
      const orbitHint = document.querySelector('.hint, #hint, .bottom-hint');
      if (orbitHint) orbitHint.style.display = next ? 'none' : '';
      if (!next) {
        if (window.HKWeatherUniforms && window.HKWeatherUniforms.uPlayerPos) {
          window.HKWeatherUniforms.uPlayerPos.value.w = 0;
        }
        fpPrompt.style.display = 'none';
        standUpFromSeat(true);
        releaseGrabbed(false);
        returnHeldToSim();
        state.wantsPointerLock = false; if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.exitPointerLock('fp'); else if (document.pointerLockElement === dom) document.exitPointerLock();
      } else {
        const root = studio.getRoot ? studio.getRoot() : null;
        state.lastRoot = root;
        placeSafelyForRoot(root);
        showToast('已进入第一人称实测模式：WASD 走动撞测碰撞体，E 交互/拾取/推车，G 抛掷，B 看碰撞盒', 3200);
      }
    }
    fpToggleBtn.addEventListener('click', () => { fpToggleBtn.blur(); toggle(); });

    // 4) Input listeners (capture phase + IME/focus guard to prevent sticky keys or button hijacking!)
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      if (e.isComposing || e.key === 'Process') return;
      const c = e.code;
      if (c === 'KeyV' && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        toggle();
        return;
      }
      const arbiterPre = window.HKRuntime && window.HKRuntime.inputArbiter;
      const actionPre = arbiterPre ? arbiterPre.resolveAction(c) : null;
      if ((actionPre === 'RETURN_OR_BINOCULAR' || c === 'KeyZ') && !e.repeat) {
        if (window.__hkBinocularActive) {
          e.preventDefault();
          if (window.HKProps && window.HKProps.exitBinocularView) window.HKProps.exitBinocularView();
          return;
        }
        if (state.active) {
          if (state.heldTether) {
            e.preventDefault();
            if (typeof state.heldTether.tether.hangUp === 'function') state.heldTether.tether.hangUp();
            showToast(`已将「${state.heldTether.tether.label || '连线听筒'}」归位放回`, 1800);
            state.heldTether = null;
            return;
          }
          if (state.heldItem) {
            e.preventDefault();
            returnHeldToSim();
            return;
          }
        }
        const binoRoot = studio.getRoot ? studio.getRoot() : null;
        if (binoRoot && binoRoot.userData && typeof binoRoot.userData.enterBinocularView === 'function') {
          e.preventDefault();
          const ok = binoRoot.userData.enterBinocularView();
          if (ok === false) showToast('镜片碎裂且光学系统锈死，无法切换望远镜镜头', 1800);
          return;
        }
      }
      if (!state.active) return;

      // Blur any focused sidebar/toolbar button so Space/Enter never clicks UI buttons!
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
        document.activeElement.blur();
      }
      const arbiter = window.HKRuntime && window.HKRuntime.inputArbiter;
      const action = arbiter ? arbiter.resolveAction(c) : null;
      if (action === 'EXIT_TOP_MODE' || c === 'Escape') {
        clearKeys();
        return;
      }
      // Block studio arrow-key asset switching while roaming in FP mode
      if (c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (state.seated) {
        if ((c === 'Space' || c === 'KeyE' || c === 'KeyW' || c === 'KeyA' || c === 'KeyS' || c === 'KeyD') && !e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          standUpFromSeat(false);
          return;
        }
      }
      keys[c] = true;
      keys['ShiftLeft'] = !!e.shiftKey; keys['ShiftRight'] = !!e.shiftKey;
      if (c === 'KeyC' && !e.repeat) {
        e.preventDefault();
        state.crouch = !state.crouch;
        showToast(state.crouch ? '已蹲伏 (眼高 0.78m)' : '已恢复站立 (眼高 1.48m)', 1400);
      } else if (c === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (state.onGround) {
          state.vy = FP_K.jumpVel;
          state.onGround = false;
        }
      } else if (c === 'KeyF' && !e.repeat) {
        e.preventDefault();
        state.flashOn = !state.flashOn;
        flashlight.intensity = state.flashOn ? 3.2 : 0;
        showToast(state.flashOn ? '🔦 手电筒已开启' : '🔦 手电筒已关闭', 1200);
      } else if ((action === 'INTERACT' || c === 'KeyE') && !e.repeat) {
        e.preventDefault();
        triggerInteract();
      } else if ((action === 'THROW' || c === 'KeyG') && !e.repeat) {
        e.preventDefault();
        tossHeldItem();
      } else if ((action === 'GENTLE_PLACE_OR_TIP' || c === 'KeyQ') && !e.repeat) {
        e.preventDefault();
        triggerPush();
      } else if ((action === 'USE_HELD' || c === 'KeyU') && !e.repeat) {
        e.preventDefault();
        triggerUse();
      }
    }, true);

    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
      // Also clear by key letter fallback in case IME altered e.code
      if (e.key === 'w' || e.key === 'W') keys['KeyW'] = false;
      if (e.key === 'a' || e.key === 'A') keys['KeyA'] = false;
      if (e.key === 's' || e.key === 'S') keys['KeyS'] = false;
      if (e.key === 'd' || e.key === 'D') keys['KeyD'] = false;
      keys['ShiftLeft'] = !!e.shiftKey; keys['ShiftRight'] = !!e.shiftKey;
      if (e.key === 'Shift') { keys['ShiftLeft'] = false; keys['ShiftRight'] = false; }
    }, true);
    window.addEventListener('blur', () => clearKeys());
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearKeys(); });

    state.wantsPointerLock = false;
    state.activePointerId = null;

    dom.addEventListener('pointerdown', (e) => {
      if (!state.active) return;
      if (studio.controls) studio.controls.enabled = false;
      try { window.focus(); } catch (_) {}
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      const isRmb = window.HKRuntime && window.HKRuntime.inputArbiter && window.HKRuntime.inputArbiter.isRightClickCameraOnly(e);
      if (e.button !== 0 && !isRmb) return;
      e.preventDefault();
      state.dragging = true;
      state.activePointerId = e.pointerId;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      if (dom.setPointerCapture && document.pointerLockElement !== dom) {
        try { dom.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (state.wantsPointerLock && document.pointerLockElement !== dom) {
        if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.requestPointerLock(dom, 'fp');
        else if (dom.requestPointerLock) { try { dom.requestPointerLock(); } catch (_) {} }
      }
    }, true);

    const endDrag = (e) => {
      state.dragging = false;
      if (e && e.pointerId != null && dom.releasePointerCapture) {
        try { if (dom.hasPointerCapture && dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      state.activePointerId = null;
    };
    window.addEventListener('pointerup', endDrag, true);
    window.addEventListener('pointercancel', endDrag, true);

    window.addEventListener('pointermove', (e) => {
      if (!state.active) return;
      let dx = 0, dy = 0;
      if (document.pointerLockElement === dom) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (state.dragging) {
        dx = e.clientX - state.lastX;
        dy = e.clientY - state.lastY;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
      } else {
        return;
      }
      dx = Math.max(-80, Math.min(80, dx));
      dy = Math.max(-80, Math.min(80, dy));
      state.yaw -= dx * 0.0032;
      if (state.seated && !state.seated.isBackless) {
        let relYaw = state.yaw - state.seated.baseYaw;
        while (relYaw > Math.PI) relYaw -= Math.PI * 2;
        while (relYaw < -Math.PI) relYaw += Math.PI * 2;
        relYaw = Math.max(-2.0, Math.min(2.0, relYaw));
        state.yaw = state.seated.baseYaw + relYaw;
      }
      const pMin = state.seated ? -0.85 : -1.25;
      const pMax = state.seated ? 0.95 : 1.18;
      state.pitch = Math.max(pMin, Math.min(pMax, state.pitch - dy * 0.0028));
    }, true);

    dom.addEventListener('dblclick', () => {
      if (!state.active) return;
      state.wantsPointerLock = true;
      if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.requestPointerLock(dom, 'fp');
      else if (dom.requestPointerLock) { try { dom.requestPointerLock(); } catch (_) {} }
    });

    // 5) PropColliderSolver — solves real-time collision against ALL HKProps collider schemas:
    //    obb (box:[x0..z1] OR center+size+rot/quat), cylinder/capsule (p0/p1/radius OR a/b/r), sphere (center/radius)
    const _invMat = new T.Matrix4();
    const _obbMat = new T.Matrix4();
    const _localMat = new T.Matrix4();
    const _qTmp = new T.Quaternion();
    const _eTmp = new T.Euler();
    const _sTmp = new T.Vector3(1, 1, 1);
    const _cTmp = new T.Vector3();
    const _vLocal = new T.Vector3();
    const _vWorld = new T.Vector3();
    const _p0 = new T.Vector3();
    const _p1 = new T.Vector3();

    // ---- Stage 2: Unified KCC path (HKPhysicsKernel.moveAndSlideKCC + compiled colliderIR + FixedTimestepAccumulator) ----
    const _K_KCC = (typeof window !== 'undefined' && window.HKPhysicsKernel) || null;
    const _fpKccAcc = (_K_KCC && typeof _K_KCC.FixedTimestepAccumulator === 'function')
      ? new _K_KCC.FixedTimestepAccumulator(1 / 120, 0.05, 8)
      : null;
    let _kccIrRoot = null;
    let _kccIrColsRef = null;

    function _ensureRootColliderIR(root) {
      if (!root || !root.userData || !Array.isArray(root.userData.colliders) || !_K_KCC || typeof _K_KCC.compileColliderIR !== 'function') return null;
      const cols = root.userData.colliders;
      let ir = root.userData.colliderIR;
      if (!ir || ir.count !== cols.length || _kccIrRoot !== root || _kccIrColsRef !== cols) {
        ir = _K_KCC.compileColliderIR(root);
        root.userData.colliderIR = ir;
        _kccIrRoot = root;
        _kccIrColsRef = cols;
      }
      root.updateMatrixWorld(true);
      if (typeof _K_KCC.refreshColliderIRWorldBounds === 'function') _K_KCC.refreshColliderIRWorldBounds(ir);
      return ir;
    }

    function _collectKccCollidersFromIR(ir, yBase, height) {
      const out = [];
      if (!ir || !_K_KCC) return out;
      const K = _K_KCC;
      const bandLo = yBase + 0.02;
      const bandHi = yBase + Math.max(0.4, height);
      const isHeldNode = (n) => {
        if (!n) return false;
        for (let o = n; o; o = o.parent) {
          if (o === heldSlot) return true;
          if (state.heldItem && o === state.heldItem.pivot) return true;
        }
        return false;
      };
      for (let i = 0; i < ir.count; i++) {
        const shape = ir.meta[i * 4];
        const kind = ir.meta[i * 4 + 1];
        const flags = ir.meta[i * 4 + 3];
        if (flags & 1) continue; // dynamicBody owned by TabletopPhysics / VehiclePhysics
        if (flags & 4) continue; // disabled
        if (ir.masks[i] === 0) continue; // trigger
        const woff = i * 6;
        const x0 = ir.worldBounds[woff], x1 = ir.worldBounds[woff + 1];
        const y0 = ir.worldBounds[woff + 2], y1 = ir.worldBounds[woff + 3];
        const z0 = ir.worldBounds[woff + 4], z1 = ir.worldBounds[woff + 5];
        if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(y0) || !Number.isFinite(y1)) continue;
        if (y1 < bandLo || y0 > bandHi) continue;
        const node = ir.attachNodes[i];
        if (node && ((node.userData && node.userData.__hkSkipCollide) || isHeldNode(node))) continue;
        const climbable = kind === K.COLLIDER_KIND.CLIMBABLE;
        const baseNoStep = kind === K.COLLIDER_KIND.HOLLOW_WALL || (y1 - yBase) > 0.48;
        const off = i * 9;
        if (shape === K.COLLIDER_SHAPE.OBB) {
          const e = node && node.matrixWorld && node.matrixWorld.elements;
          if (!e) continue;
          const lx = ir.data[off], ly = ir.data[off + 1], lz = ir.data[off + 2];
          const hx = Math.max(0.005, ir.data[off + 3]), hy = Math.max(0.005, ir.data[off + 4]), hz = Math.max(0.005, ir.data[off + 5]);
          const rx = ir.data[off + 6], ry = ir.data[off + 7], rz = ir.data[off + 8];
          let m00 = e[0], m01 = e[4], m02 = e[8];
          let m10 = e[1], m11 = e[5], m12 = e[9];
          let m20 = e[2], m21 = e[6], m22 = e[10];
          if (rx !== 0 || ry !== 0 || rz !== 0) {
            const cx = Math.cos(rx), sx = Math.sin(rx);
            const cy = Math.cos(ry), sy = Math.sin(ry);
            const cz = Math.cos(rz), sz = Math.sin(rz);
            const r00 = cy * cz, r01 = -cy * sz, r02 = sy;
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
          const syLen = Math.hypot(m01, m11, m21) || 1;
          if (Math.abs(m11) / syLen > 0.94) {
            const sxLen = Math.hypot(m00, m10, m20) || 1;
            const szLen = Math.hypot(m02, m12, m22) || 1;
            const cosY = m00 / sxLen;
            const sinY = m20 / sxLen;
            const cxW = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
            const czW = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
            if (Math.abs(sinY) > 1e-3 && Math.abs(cosY) > 1e-3) {
              out.push({ kind: 'obb2d', cx: cxW, cz: czW, hx: hx * sxLen, hz: hz * szLen, cosY, sinY, minY: y0, maxY: y1, climbable, noStep: baseNoStep });
            } else {
              const ex = Math.abs(m00) * hx + Math.abs(m01) * hy + Math.abs(m02) * hz;
              const ez = Math.abs(m20) * hx + Math.abs(m21) * hy + Math.abs(m22) * hz;
              out.push({ kind: 'aabb', minX: cxW - ex, maxX: cxW + ex, minY: y0, maxY: y1, minZ: czW - ez, maxZ: czW + ez, climbable, noStep: baseNoStep });
            }
          }
          // Non-upright OBBs (ramps/rails) stay on exact local-capsule solver in resolvePropColliders
        } else if (shape === K.COLLIDER_SHAPE.CYLINDER || shape === K.COLLIDER_SHAPE.CAPSULE) {
          const e = node && node.matrixWorld && node.matrixWorld.elements;
          if (!e) continue;
          const l0x = ir.data[off], l0y = ir.data[off + 1], l0z = ir.data[off + 2];
          const l1x = ir.data[off + 3], l1y = ir.data[off + 4], l1z = ir.data[off + 5];
          const sx = Math.hypot(e[0], e[1], e[2]) || 1;
          const rad = Math.max(0.01, (ir.data[off + 6] || 0.05) * sx);
          const p0x = e[0] * l0x + e[4] * l0y + e[8] * l0z + e[12];
          const p0y = e[1] * l0x + e[5] * l0y + e[9] * l0z + e[13];
          const p0z = e[2] * l0x + e[6] * l0y + e[10] * l0z + e[14];
          const p1x = e[0] * l1x + e[4] * l1y + e[8] * l1z + e[12];
          const p1y = e[1] * l1x + e[5] * l1y + e[9] * l1z + e[13];
          const p1z = e[2] * l1x + e[6] * l1y + e[10] * l1z + e[14];
          const dy = p1y - p0y;
          let tMin = 0, tMax = 1;
          if (Math.abs(dy) < 1e-6) {
            if (p0y < bandLo - rad || p0y > bandHi + rad) continue;
          } else {
            const t0 = (bandLo - rad - p0y) / dy, t1 = (bandHi + rad - p0y) / dy;
            tMin = Math.max(0, Math.min(t0, t1));
            tMax = Math.min(1, Math.max(t0, t1));
            if (tMin > tMax) continue;
          }
          const c0x = p0x + (p1x - p0x) * tMin, c0z = p0z + (p1z - p0z) * tMin;
          const c1x = p0x + (p1x - p0x) * tMax, c1z = p0z + (p1z - p0z) * tMax;
          out.push({ kind: 'segment2d', p0x: c0x, p0z: c0z, p1x: c1x, p1z: c1z, radius: rad, minY: y0, maxY: y1, climbable, noStep: baseNoStep });
        } else if (shape === K.COLLIDER_SHAPE.SPHERE) {
          const e = node && node.matrixWorld && node.matrixWorld.elements;
          if (!e) continue;
          const lx = ir.data[off], ly = ir.data[off + 1], lz = ir.data[off + 2];
          const sx = Math.hypot(e[0], e[1], e[2]) || 1;
          const rad = Math.max(0.01, (ir.data[off + 6] || 0.08) * sx);
          const cxW = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
          const czW = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
          if (y1 < bandLo - rad || y0 > bandHi + rad) continue;
          out.push({ kind: 'segment2d', p0x: cxW, p0z: czW, p1x: cxW, p1z: czW, radius: rad, minY: y0, maxY: y1, climbable, noStep: baseNoStep });
        }
      }
      return out;
    }

    function resolvePropColliders(root, moveInfo) {
      let floorY = 0;
      if (!root || !root.userData || !Array.isArray(root.userData.colliders)) return floorY;
      if (state.grabbed && state.grabbed.root === root) return floorY;

      root.updateMatrixWorld(true);
      const preColX = state.x, preColZ = state.z;
      const vSimActive = root.userData && root.userData.__vehiclePhysics;
      // Only block stepping onto UPRIGHT rolling vehicles; TIPPED bicycles/carts (~0.2m low) & handheld baskets CAN be stepped on!
      const isWheeledVeh = !!(vSimActive && !vSimActive.tipped && Math.abs(vSimActive.tilt || 0) <= 0.45 && !vSimActive.isHandheldCarrier);
      const isMoving = !!(moveInfo && moveInfo.moving && moveInfo.spd > 0.05);
      // v4.6.1 Anti-Orbit & Anti-Shunt:
      // 1) Never shove a player during a [Q] kick cooldown or while vehicle is actively tipping over!
      // 2) Never shove a STATIONARY player near an UPRIGHT wheeled vehicle (still compute floorY when standing on a TIPPED one!).
      if (vSimActive) {
        if (vSimActive.kickNoShuntT > 0 || Math.abs(vSimActive.tiltVel) > 0.15) return floorY;
        if (!isMoving && isWheeledVeh) return floorY;
      }
      const pR = FP_K.radius;
      const pH = state.eyeH + FP_K.headClearance;
      const cols = root.userData.colliders;
      const _vBotW = new T.Vector3();

      const swingSoftPass = (moveInfo && moveInfo.swingSoftPass) ? moveInfo.swingSoftPass : null;

      function solveSegment(p0, p1, radA, radB, pushScale) {
        const pScale = (pushScale != null) ? pushScale : 1.0;
        const maxR = Math.max(radA, radB);
        const minY = Math.min(p0.y, p1.y) - maxR;
        const maxY = Math.max(p0.y, p1.y) + maxR;
        // Sticky upper tolerance (+0.06m) eliminates alternating-frame vertical trembling on low pipes/bases!
        if (state.y + pH <= minY || state.y > maxY + 0.06) return;
        const sx = p1.x - p0.x, sy = p1.y - p0.y, sz = p1.z - p0.z;
        const lenSq = sx * sx + sz * sz;
        const horizLen = Math.sqrt(lenSq);
        const isSteepPole = Math.abs(sy) > 0.45 && Math.abs(sy) > horizLen * 0.85;
        // Restrict t to the sub-segment overlapping the player's vertical capsule [state.y - maxR, state.y + pH + maxR]
        let tMin = 0, tMax = 1;
        if (Math.abs(sy) > 1e-4) {
          const ta = (state.y - maxR - p0.y) / sy;
          const tb = (state.y + pH + maxR - p0.y) / sy;
          tMin = Math.max(0, Math.min(1, Math.min(ta, tb)));
          tMax = Math.max(0, Math.min(1, Math.max(ta, tb)));
          if (tMin > tMax) return;
        }
        let cx, cy, cz, rad, topY;
        if (lenSq <= 1e-4) {
          // Vertical or near-vertical pole/post/frustum: topY is the TRUE top of the pole, never p0.y!
          const ty = Math.abs(sy) > 1e-5 ? Math.max(tMin, Math.min(tMax, (state.y - p0.y) / sy)) : 0.5;
          cx = p0.x + sx * ty;
          cz = p0.z + sz * ty;
          cy = Math.max(p0.y, p1.y);
          rad = radA + (radB - radA) * ty;
          topY = Math.max(p0.y, p1.y) + (p1.y >= p0.y ? radB : radA);
        } else {
          const tRaw = ((state.x - p0.x) * sx + (state.z - p0.z) * sz) / lenSq;
          const t = Math.max(tMin, Math.min(tMax, tRaw));
          cx = p0.x + sx * t;
          cy = p0.y + sy * t;
          cz = p0.z + sz * t;
          rad = radA + (radB - radA) * t;
          // Steep structural poles (e.g. swing A-frame legs) are NEVER walkable floors at intermediate t!
          topY = isSteepPole ? (Math.max(p0.y, p1.y) + (p1.y >= p0.y ? radB : radA)) : (cy + rad);
        }
        const dx = state.x - cx, dz = state.z - cz;
        const minDist = pR + rad;
        const dSq = dx * dx + dz * dz;
        if (dSq >= minDist * minDist) return;

        // A) Already standing on top, landing, or clearing the top lip during a jump! (NEVER climb onto rolling vehicles!)
        if (!isWheeledVeh && state.y >= topY - 0.16 && state.y <= topY + 0.06) {
          if (state.vy <= 0.25 && topY > floorY) floorY = topY;
          return;
        }
        // B) Grounded low obstacle OR continuous grounded slanted ramp (e.g. broken slanted guardrail / sporeLog / fallen bollard)
        //    Suspended horizontal fence bars (minY > state.y + 0.14) NEVER auto-step-up -> player must Space-jump!
        const isGrounded = minY <= state.y + 0.14 && maxY <= state.y + 0.45;
        const isSlantedRamp = !isSteepPole && horizLen > 0.25 && Math.abs(p1.y - p0.y) > 0.12 && Math.abs(p1.y - p0.y) < horizLen * 0.85 && minY <= 0.18;
        if (!isWheeledVeh && (isGrounded || isSlantedRamp) && topY <= state.y + 0.38 && state.vy <= 0.15) {
          if (topY > floorY) floorY = topY;
          return;
        }
        // C) Solid horizontal push-out (only when player feet are below the top surface)
        if (state.y < topY - 0.04) {
          const d = Math.sqrt(dSq) || 1e-4;
          const pen = (minDist - d) * pScale;
          state.x += (dx / d) * pen;
          state.z += (dz / d) * pen;
        }
      }

      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        if (!col || col.kind === 'trigger' || col.isDynamicBody || col.disabled) continue;
        const shape = col.shape || col.type;
        const node = col.node || col.bindTo || root;
        if (node && node.userData && node.userData.__hkSkipCollide) continue;
        // Class 11: NEVER collide player capsule against any collider attached to a currently held prop in heldSlot!
        const isNodeInsideHeldSlot = (n) => {
          for (let cur = n; cur; cur = cur.parent) {
            if (cur === heldSlot || (state.heldItem && cur === state.heldItem.pivot)) return true;
          }
          return false;
        };
        if (isNodeInsideHeldSlot(node)) continue;
        if (state.heldTether && ((col.id && String(col.id).toLowerCase().includes('handset')) || node === state.heldTether.node)) continue;
        const mat = node.matrixWorld;
        const isClimb = col.kind === 'climbable' || !!col.climbable;

        if (shape === 'obb' || shape === 'box') {
          let bx0, bx1, by0, by1, bz0, bz1;
          let activeMat = mat;
          if (Array.isArray(col.box) && col.box.length === 6) {
            [bx0, bx1, by0, by1, bz0, bz1] = col.box;
          } else if (col.center && col.size) {
            const hx = col.size[0] * 0.5, hy = col.size[1] * 0.5, hz = col.size[2] * 0.5;
            bx0 = -hx; bx1 = hx; by0 = -hy; by1 = hy; bz0 = -hz; bz1 = hz;
            _cTmp.set(col.center[0], col.center[1], col.center[2]);
            if (col.quat && col.quat.length === 4) {
              _qTmp.set(col.quat[0], col.quat[1], col.quat[2], col.quat[3]);
            } else if (col.rot && col.rot.length === 3) {
              _eTmp.set(col.rot[0], col.rot[1], col.rot[2]);
              _qTmp.setFromEuler(_eTmp);
            } else {
              _qTmp.identity();
            }
            _localMat.compose(_cTmp, _qTmp, _sTmp);
            _obbMat.multiplyMatrices(mat, _localMat);
            activeMat = _obbMat;
          } else {
            continue;
          }

          // Layer 1 (04 v7.0): True local-space OBB capsule contact for ALL tilted OBBs (eliminates 0.92/23-deg bloated AABB air-wall!)
          const _ae = activeMat.elements;
          const _sx = Math.hypot(_ae[0], _ae[1], _ae[2]) || 1;
          const _sy = Math.hypot(_ae[4], _ae[5], _ae[6]) || 1;
          const isUprightOBB = (Math.abs(_ae[5]) / _sy) > 0.996;
          const colPushScale = (swingSoftPass && col.swingPendulumId && swingSoftPass[col.swingPendulumId]) ? 0.22 : 1.0;
          if (!isUprightOBB) {
            _invMat.copy(activeMat).invert();
            // Include OBB's own world center Y clamped to capsule span + dense 7-point vertical sampling
            // so thin tilted OBBs (like swinging seats at y~0.57m) NEVER slip between sparse sample gaps!
            const obbCtrY = _vWorld.set((bx0 + bx1) * 0.5, (by0 + by1) * 0.5, (bz0 + bz1) * 0.5).applyMatrix4(activeMat).y;
            const yLo = state.y + 0.12;
            const yHi = state.y + Math.max(0.24, pH - 0.10);
            const ySpan = Math.max(0.12, yHi - yLo);
            const clampedCtrY = Math.max(yLo, Math.min(yHi, obbCtrY));
            const samplesY = [
              yLo,
              yLo + ySpan * 0.18,
              yLo + ySpan * 0.36,
              yLo + ySpan * 0.54,
              yLo + ySpan * 0.72,
              yLo + ySpan * 0.88,
              yHi,
              clampedCtrY,
            ];
            let bestPen = 0, pushX = 0, pushZ = 0;
            for (let si = 0; si < samplesY.length; si++) {
              const sy = samplesY[si];
              _vLocal.set(state.x, sy, state.z).applyMatrix4(_invMat);
              const clX = Math.max(bx0, Math.min(bx1, _vLocal.x));
              const clY = Math.max(by0, Math.min(by1, _vLocal.y));
              const clZ = Math.max(bz0, Math.min(bz1, _vLocal.z));
              _vWorld.set(clX, clY, clZ).applyMatrix4(activeMat);
              if (si === 0 && !isWheeledVeh && _vWorld.y <= state.y + Math.max(FP_K.stepHeight, 0.34) && _vWorld.y >= state.y - 0.18) {
                const hDist = Math.hypot(state.x - _vWorld.x, state.z - _vWorld.z);
                if (hDist < pR && state.vy <= 0.25 && _vWorld.y > floorY) floorY = _vWorld.y;
                if (isClimb) continue;
              }
              const dx = state.x - _vWorld.x;
              const dy = sy - _vWorld.y;
              const dz = state.z - _vWorld.z;
              const d3 = Math.hypot(dx, dy, dz);
              if (d3 < pR) {
                const hLen = Math.hypot(dx, dz);
                if (hLen > 1e-4) {
                  const pen = Math.min(0.12, pR - d3);
                  if (pen > bestPen) {
                    bestPen = pen;
                    pushX = (dx / hLen) * pen;
                    pushZ = (dz / hLen) * pen;
                  }
                }
              }
            }
            if (bestPen > 0) {
              state.x += pushX * colPushScale;
              state.z += pushZ * colPushScale;
            }
          } else {
            // Exact world-space OBB contact via HKPhysicsKernel.resolveCircleOBB2D (supports non-uniform sx != sz!)
            const _sz = Math.hypot(_ae[8], _ae[9], _ae[10]) || 1;
            const lcx = (bx0 + bx1) * 0.5, lcy = (by0 + by1) * 0.5, lcz = (bz0 + bz1) * 0.5;
            const hxW = Math.abs(bx1 - bx0) * 0.5 * _sx;
            const hzW = Math.abs(bz1 - bz0) * 0.5 * _sz;
            const oxW = _ae[0] * lcx + _ae[4] * lcy + _ae[8] * lcz + _ae[12];
            const ozW = _ae[2] * lcx + _ae[6] * lcy + _ae[10] * lcz + _ae[14];
            const yawW = Math.atan2(_ae[8] / _sz, _ae[10] / _sz);
            const _Kobb = window.HKPhysicsKernel;
            const hit2D = (_Kobb && typeof _Kobb.resolveCircleOBB2D === 'function')
              ? _Kobb.resolveCircleOBB2D(state.x, state.z, pR, oxW, ozW, hxW, hzW, yawW)
              : null;
            if (hit2D) {
              _vWorld.set(lcx, by1, lcz).applyMatrix4(activeMat);
              _vBotW.set(lcx, by0, lcz).applyMatrix4(activeMat);
              const topWY = Math.max(_vWorld.y, _vBotW.y);
              const botWY = Math.min(_vWorld.y, _vBotW.y);

              // A) Standing on top, jump-landing, or clearing the top lip of ANY OBB (NEVER climb onto rolling vehicles!)
              if (!isWheeledVeh && state.y >= topWY - 0.16 && state.y <= topWY + 0.06) {
                if (state.vy <= 0.25 && topWY > floorY) floorY = topWY;
                continue;
              }
              // B) Grounded low OBB auto-step-up (flanges, curbs, grates, booth base, post base) with zero vertical jitter
              const obbStepH = isClimb ? Math.max(FP_K.stepHeight, 0.32) : 0.22;
              if (!isWheeledVeh && col.kind !== 'hollow_wall' && botWY <= state.y + 0.12 && topWY <= state.y + obbStepH && state.vy <= 0.15) {
                if (topWY > floorY) floorY = topWY;
                continue;
              }
              // C) Exact solid horizontal push-out in world XZ
              const playerTop = state.y + pH;
              const playerBot = state.y + 0.04;
              if (playerTop > botWY && playerBot < topWY) {
                state.x += hit2D.nx * hit2D.pen * colPushScale;
                state.z += hit2D.nz * hit2D.pen * colPushScale;
              }
            }
          }
        } else if (shape === 'cylinder' || shape === 'capsule' || shape === 'frustum') {
          const pt0 = col.p0 || col.a;
          const pt1 = col.p1 || col.b;
          if (!pt0 || !pt1) continue;
          const rA = shape === 'frustum' ? (col.rA != null ? col.rA : (col.radius || 0.1)) : (col.radius != null ? col.radius : (col.r || 0.05));
          const rB = shape === 'frustum' ? (col.rB != null ? col.rB : rA) : rA;
          const segPushScale = (swingSoftPass && col.swingPendulumId && swingSoftPass[col.swingPendulumId]) ? 0.18 : 1.0;
          _p0.set(pt0[0], pt0[1], pt0[2]).applyMatrix4(mat);
          _p1.set(pt1[0], pt1[1], pt1[2]).applyMatrix4(mat);
          solveSegment(_p0, _p1, rA, rB, segPushScale);
        } else if (shape === 'tube' && Array.isArray(col.points) && col.points.length >= 2) {
          const rad = col.radius != null ? col.radius : (col.r || 0.05);
          for (let pi = 0; pi < col.points.length - 1; pi++) {
            const a = col.points[pi], b = col.points[pi + 1];
            _p0.set(a[0], a[1], a[2]).applyMatrix4(mat);
            _p1.set(b[0], b[1], b[2]).applyMatrix4(mat);
            solveSegment(_p0, _p1, rad, rad);
          }
        } else if (shape === 'sphere' && col.center) {
          const rad = col.radius != null ? col.radius : (col.r || 0.08);
          _p0.set(col.center[0], col.center[1], col.center[2]).applyMatrix4(mat);
          if (state.y + pH > _p0.y - rad && state.y <= _p0.y + rad + 0.06) {
            const dx = state.x - _p0.x, dz = state.z - _p0.z;
            const minDist = pR + rad;
            const dSq = dx * dx + dz * dz;
            if (dSq < minDist * minDist) {
              const d = Math.sqrt(dSq) || 1e-4;
              const pen = minDist - d;
              state.x += (dx / d) * pen;
              state.z += (dz / d) * pen;
            }
          }
        }
      }

      // Pack 05 wheeled vehicles: ONLY push smoothly forward when the player is ACTIVELY WALKING INTO an upright vehicle!
      // Zero phantom energy when standing still, zero spin torque on body-bump (hitWorldPt = null), capped push-out <= 0.04m!
      const vSimCol = root.userData && root.userData.__vehiclePhysics;
      if (vSimCol && !vSimCol.grabbed) {
        const pushOutX = state.x - preColX;
        const pushOutZ = state.z - preColZ;
        const pushMag = Math.hypot(pushOutX, pushOutZ);
        // Sanity cap only (0.45m) — NEVER smaller than a walk/sprint substep, so player NEVER tunnels through vehicles!
        if (pushMag > 0.45) {
          const sc = 0.45 / pushMag;
          state.x = preColX + pushOutX * sc;
          state.z = preColZ + pushOutZ * sc;
        }
        if (pushMag > 0.002 && isMoving && !vSimCol.tipped && Math.abs(vSimCol.tiltVel) <= 0.15) {
          const nx = -pushOutX / pushMag;
          const nz = -pushOutZ / pushMag;
          const walkInto = moveInfo.dirX * nx + moveInfo.dirZ * nz;
          if (walkInto > 0.25) {
            // Anisotropic wheel-axle physics: pushing ALONG the wheels rolls smoothly; pushing SIDEWAYS hits strong tire-scrub lock!
            const vfx = Math.cos(vSimCol.yaw || 0), vfz = -Math.sin(vSimCol.yaw || 0);
            const walkAlignFwd = Math.abs(moveInfo.dirX * vfx + moveInfo.dirZ * vfz);
            const normAlignFwd = Math.abs(nx * vfx + nz * vfz);
            const alignFwd = Math.min(walkAlignFwd, normAlignFwd); // BOTH walk direction & contact normal must align with wheels
            const isFwdPush = alignFwd > 0.55;
            // Forward: weighted smooth roll (~0.8m/s); Sideways: heavy sluggish tire-scrub drag (~0.32m/s, movable NOT frozen!)
            const dirFactor = isFwdPush ? (0.16 + 0.20 * alignFwd) : (0.22 + 0.06 * alignFwd);
            const pushDirX = isFwdPush ? nx : moveInfo.dirX;
            const pushDirZ = isFwdPush ? nz : moveInfo.dirZ;
            const targetSpd = Math.min(isFwdPush ? 0.78 : 0.42, moveInfo.spd * walkInto * dirFactor);
            const curProj = vSimCol.vx * pushDirX + vSimCol.vz * pushDirZ;
            if (curProj < targetSpd) {
              vSimCol.applyImpulse(pushDirX, pushDirZ, (targetSpd - curProj) * (isFwdPush ? 0.65 : 1.35), null, false);
            }
          }
        } else if (pushMag > 0.002 && isMoving && vSimCol.tipped && state.y < 0.14 && Math.abs(vSimCol.tiltVel) <= 0.15) {
          // Tipped state: walking horizontally against a fallen bicycle/cart slides it smoothly across the pavement!
          const nx = -pushOutX / pushMag;
          const nz = -pushOutZ / pushMag;
          const walkInto = moveInfo.dirX * nx + moveInfo.dirZ * nz;
          if (walkInto > 0.20) {
            const targetSpd = Math.min(0.72, moveInfo.spd * walkInto * 0.44);
            const curProj = vSimCol.vx * moveInfo.dirX + vSimCol.vz * moveInfo.dirZ;
            if (curProj < targetSpd) {
              vSimCol.applyImpulse(moveInfo.dirX, moveInfo.dirZ, (targetSpd - curProj) * 1.45, null, false);
            }
          }
        }
      }

      // Also collide solidly against the Studio reference wall ('studio_ref_wall') behind wallVinesAndIvy / shelfBracket!
      if (studio.holder) {
        const refWall = studio.holder.getObjectByName('studio_ref_wall');
        if (refWall && refWall.visible) {
          refWall.updateMatrixWorld(true);
          const _wb = new T.Box3();
          refWall.traverse((wm) => {
            if (!wm.isMesh || !wm.visible || !wm.geometry) return;
            wm.geometry.computeBoundingBox();
            _wb.copy(wm.geometry.boundingBox).applyMatrix4(wm.matrixWorld);
            if (state.y + pH <= _wb.min.y || state.y + 0.04 >= _wb.max.y) return;
            const clX = Math.max(_wb.min.x, Math.min(_wb.max.x, state.x));
            const clZ = Math.max(_wb.min.z, Math.min(_wb.max.z, state.z));
            const dx = state.x - clX, dz = state.z - clZ;
            const d2 = dx * dx + dz * dz;
            if (d2 < pR * pR) {
              if (d2 > 1e-8) {
                const d = Math.sqrt(d2);
                const pen = pR - d;
                state.x += (dx / d) * pen;
                state.z += (dz / d) * pen;
              } else {
                const dL = Math.abs(state.x - _wb.min.x), dR = Math.abs(_wb.max.x - state.x);
                const dB = Math.abs(state.z - _wb.min.z), dF = Math.abs(_wb.max.z - state.z);
                const m = Math.min(dL, dR, dB, dF);
                if (m === dL) state.x = _wb.min.x - pR;
                else if (m === dR) state.x = _wb.max.x + pR;
                else if (m === dB) state.z = _wb.min.z - pR;
                else state.z = _wb.max.z + pR;
              }
            }
          });
        }
      }

      return floorY;
    }

    // 6) FPInteractionBridge — crosshair raycast + grab cart/basket + pickup/throw items
    const raycaster = new T.Raycaster();
    raycaster.far = 1.95; // Human realistic reach (04 §2.1 & §5.10)
    const centerNDC = new T.Vector2(0, 0);

    // [Slice 2] Single-engine FP governor context builder & execution options (dual-host parity)
    function makeStudioGovernorCtx(root, hitsOpt) {
      const ir0 = window.HKRuntime && window.HKRuntime.interactionRouter;
      raycaster.setFromCamera(centerNDC, fpCamera);
      const hits0 = hitsOpt || (ir0 && typeof ir0.raycastHits === 'function'
        ? ir0.raycastHits(fpCamera, root ? [root] : [], { maxDist: 1.95 })
        : (root ? raycaster.intersectObject(root, true) : []));
      let firstHit0 = null;
      for (let hi = 0; hi < hits0.length; hi++) {
        const ho = hits0[hi] && hits0[hi].object;
        let vis = !!ho;
        for (let vp = ho; vis && vp; vp = vp.parent) { if (vp.visible === false) { vis = false; break; } }
        if (vis) { firstHit0 = hits0[hi]; break; }
      }
      return {
        root,
        camera: fpCamera,
        raycaster,
        roots: root ? [root] : [],
        maxDist: (window.HKRuntime && window.HKRuntime.fpGovernor && window.HKRuntime.fpGovernor.INTERACT_REACH) || 2.15,
        hostKind: 'studio',
        hitObject: firstHit0 && firstHit0.object || null,
        hit: firstHit0 || null,
        distance: firstHit0 ? firstHit0.distance : Infinity,
        hitPoint: firstHit0 && firstHit0.point || null,
        state,
        fp: state,
        holder: state,
        heldSlot,
      };
    }

    function studioGovernorRunOptions(ctx, root) {
      const firstHit = ctx && ctx.hit;
      return Object.assign({}, ctx, {
        onSeat: (act, cc) => {
          if (act && act.root) sitOnBench(act.root, (cc && cc.hitPoint) || (firstHit && firstHit.point) || null);
          return { handled: true, kind: 'seat' };
        },
        onTetherPickup: (tether, act) => {
          const node = (firstHit && firstHit.object) || null;
          state.heldTether = { root: act.root, tether, node };
          const wp = new T.Vector3();
          heldSlot.getWorldPosition(wp);
          if (typeof tether.updatePlayerHandWorld === 'function') tether.updatePlayerHandWorld(wp, state.yaw);
          return { handled: true, feedback: tether.pickupToast || `已拿起「${tether.label || '连线听筒'}」` };
        },
        onPickupPortable: (act) => {
          const hcP = window.HKRuntime && window.HKRuntime.heldController;
          let ok = false;
          if (hcP && typeof hcP.pickup === 'function' && act && act.root) {
            ok = hcP.pickup({
              kind: 'hk_portable',
              root: act.root,
              mesh: act.root,
              heldSlot,
              label: act.label || act.root.name || '便携物品',
              holdOffset: { x: 0, y: -0.05, z: 0 },
              holdRotation: { x: 0.08, y: -0.35, z: 0 },
            });
          }
          return { handled: !!ok, feedback: ok ? `拾取了「${act.label || '便携物品'}」` : '' };
        },
      });
    }

    function findBestAction(root) {
      if (state.heldTether) {
        const { tether } = state.heldTether;
        const uLabel = tether.useAction || '听筒试音/拨号';
        const eLabel = tether.hangUpLabel || `挂回${tether.label || '公用电话'}`;
        const gLabel = tether.dangleLabel || '松开垂挂';
        return {
          label: `[U] ${uLabel}  ·  [E] ${eLabel}  ·  [G] ${gLabel}`,
          run: () => releaseHeldTether(true),
        };
      }
      if (state.heldPickable) {
        const { item } = state.heldPickable;
        let canPlaceBack = false;
        if (item.containerNode && (!item.requireDoorOpen || item.requireDoorOpen())) {
          const cPos = new T.Vector3();
          item.containerNode.getWorldPosition(cPos);
          const dxC = cPos.x - state.x, dzC = cPos.z - state.z;
          const distC = Math.hypot(dxC, dzC);
          const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
          const dotC = distC > 1e-4 ? (dxC * fwdX + dzC * fwdZ) / distC : 1;
          if (distC < 2.35 && dotC > 0.42) canPlaceBack = true;
        }
        const uPart = item.useAction ? `[U] ${item.useAction}  ·  ` : '';
        return {
          label: canPlaceBack
            ? `${uPart}[E] 放回「${item.containerLabel}」  ·  [G] 抛掷`
            : `${uPart}[E] 轻放地面  ·  [G] 抛掷`,
          run: () => {
            if (canPlaceBack) placeFpPickableHome(item);
            else placeFpPickableWorld(item, root);
          },
        };
      }
      if (state.heldItem) {
        const h = state.heldItem;
        if (h.tSim) {
          const b = h.body;
          // If holding a bin lid, check if aiming at its matching upright bin to seat it straight back on!
          if (b.isLidFor && root && b.isLidFor.tilt < 0.35 && !b.isLidFor.shattered) {
            raycaster.setFromCamera(centerNDC, fpCamera);
            const lHits = raycaster.intersectObject(b.isLidFor.pivot, true);
            const dxB = b.isLidFor.pos.x - state.x, dzB = b.isLidFor.pos.z - state.z;
            const distToBin = Math.hypot(dxB, dzB);
            const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
            const dotFacing = distToBin > 1e-4 ? (dxB * fwdX + dzB * fwdZ) / distToBin : 1;
            if ((lHits.length > 0 && distToBin < 2.6) || (distToBin < 1.85 && dotFacing > 0.65)) {
              const targetBin = b.isLidFor;
              return {
                label: `[E] 盖回「${targetBin.label}」  ·  [G] 抛掷桶盖`,
                run: () => {
                  heldSlot.remove(h.pivot);
                  state.heldItem = null;
                  state.useAnim = null;
                  h.tSim.seatLidOnBin(b, targetBin);
                  showToast(`✅ 已将「${b.label}」稳妥盖回「${targetBin.label}」！`, 1400);
                },
              };
            }
          }
          if (b.isEmptyBottle || b.isEmptyVessel) {
            const dropWord = b.isEmptyBottle ? '空瓶' : b.label;
            return {
              label: `[G] 丢弃${dropWord}  ·  [E] 轻放回地面`,
              run: () => { returnHeldToSim(); showToast(`已轻放「${b.label}」`, 1300); },
            };
          }
          const hasHeldUse = b.useKind && b.useKind !== 'none' && b.useKind !== 'knock' && b.useAction;
          const plan = resolveStudioHeldPlacement(h);
          const placeTxt = plan.kind === 'shelfHome'
            ? `[E] 放回「${plan.label}」`
            : (plan.kind === 'fixedSlot'
              ? (plan.allowed ? `[E] 放入「${plan.label}」` : `🚫 「${plan.label}」不可放此物`)
              : (plan.kind === 'vehicleMount'
                ? (plan.allowed ? `[E] 装上「${plan.label}」` : `🚫 「${plan.label}」不可装载此物`)
                : (plan.kind === 'surfacePlace'
                  ? (plan.allowed
                      ? `[E] 放置在「${plan.label || '此处'}」`
                      : (plan.rejectReason === 'too_tall'
                          ? `🚫 「${plan.label || '此处'}」净高不足，无法放置`
                          : (plan.rejectReason === 'too_large'
                              ? `🚫 物品尺寸超出「${plan.label || '此处'}」范围`
                              : `🚫 「${plan.label || '此处'}」空间不足，无法放置`)))
                  : (b.variant === 'foldingChair'
                    ? (b.mesh.userData.__fcFolded ? '[E] 平放地面' : '[E] 展开立放（可入座）')
                    : (b.isLidFor ? '[E] 轻放地面（对准桶按E盖回）' : '[E] 轻放此处')))));
          return {
            label: hasHeldUse
              ? `[U] ${b.useAction}  ·  [G] 抛掷丢弃  ·  ${placeTxt}`
              : `[G] 抛掷丢弃  ·  ${placeTxt}`,
            run: () => {
              const res = returnHeldToSim();
              if (res !== 'mounted' && res !== 'rejected' && res !== 'placed' && res !== 'slotted' && res !== 'shelved') {
                showToast(`已轻放「${b.label}」`, 1300);
              }
            },
          };
        }
        const cRootH = (h.sim && h.sim.root) || root;
        const vSimH2 = cRootH && cRootH.userData && cRootH.userData.__vehiclePhysics;
        const cartDown = !!(vSimH2 && (vSimH2.tipped || Math.abs(vSimH2.tilt) > 0.35));
        return {
          label: cartDown
            ? '[G] 抛掷手中物品  ·  [E] 轻放地面（推车已翻倒）'
            : '[G] 抛掷手中物品(可抛入车篮)  ·  [E] 轻放回篮内',
          run: () => {
            returnHeldToSim();
            showToast(cartDown ? '推车已翻倒，已将物品轻放地面' : '已将物品放回容器', 1300);
          },
        };
      }
      if (state.seated) {
        return {
          label: `[E] / [Space] / [WASD] 起身离开${state.seated.seatName || '座椅'}`,
          run: () => standUpFromSeat(false),
        };
      }
      if (state.grabbed) {
        const g = state.grabbed;
        if (g.kind === 'carrier' && g.vSim) {
          return {
            label: `[WASD] 提着「${g.vSim.label}」走动  ·  [E] 轻放地面  ·  [G] 向前抛掷`,
            run: () => { releaseGrabbed(false); showToast(`已轻放「${g.vSim.label}」到地面`, 1200); },
          };
        }
        if (g.kind === 'vehicle' && g.vSim) {
          return {
            label: `[WASD / 鼠标] 推行转向「${g.vSim.label}」  ·  [E] 松开`,
            run: () => { releaseGrabbed(false); showToast(`已松开「${g.vSim.label}」`, 1200); },
          };
        }
        return {
          label: g.kind === 'cart'
            ? '[WASD] 推车急停实测惯性倾倒  ·  [E] 松开推把'
            : '[WASD / 鼠标] 提篮晃动实测碰撞  ·  [E] 放下手提篮',
          run: () => { releaseGrabbed(false); showToast('已松开容器', 1200); },
        };
      }
      if (!root) return null;
      if (root.userData && root.userData.__foliagePhysics) return null;

      const _ir = window.HKRuntime && window.HKRuntime.interactionRouter;
      raycaster.setFromCamera(centerNDC, fpCamera);
      const hits = _ir ? _ir.raycastHits(fpCamera, [root], { maxDist: 1.95 }) : raycaster.intersectObject(root, true);
      const sim = root.userData && root.userData.__containerPhysics;
      const tSim = root.userData && root.userData.__tabletopPhysics;
      const el = (studio.getElectronic && studio.getElectronic()) || (root.userData && (root.userData.electronic || root.userData.electronicInteract));

      function makeHingeAction(it, parentBody) {
        const curTarget = it._targetVal !== undefined ? it._targetVal : (it.value || 0);
        const nextVal = curTarget > 0.5 ? 0 : 1;
        const pushHint = parentBody ? `  ·  [Q] 推动「${parentBody.label}」` : '';
        return {
          label: `[E] ${nextVal > 0.5 ? '掀开' : '合上'}「${it.label || it.id}」${pushHint}`,
          targetBody: parentBody || null,
          tSim,
          run: () => {
            if (typeof tSim.animateHinge === 'function') {
              tSim.animateHinge(it, nextVal, it.animDuration || 0.45);
            } else {
              if (typeof it.setValue === 'function') it.setValue(nextVal);
              it.value = nextVal;
            }
            showToast(`${it.label || it.id} → ${nextVal > 0.5 ? '正在打开...' : '正在合上...'}`, 1300);
          },
        };
      }

      function makeTabletopBodyAction(body) {
        if (body.immovable) {
          return {
            label: `「${body.label}」（固定锚定）  ·  [U] ${body.useAction}`,
            targetBody: body,
            tSim,
            run: () => {
              tSim.pushBody(body, 0, -1, 1.0);
            },
          };
        }
        function pickupBodyDirectly(target) {
          if (target.mountedOn && typeof target.mountedOn.getTotalMass === 'function') {
            const prevV = target.mountedOn;
            target.mountedOn = null;
            target.mountLocalPos = null;
            target.mountLocalQuat = null;
            prevV.getTotalMass();
          }
          if (target.shelvedIn && target.shelvedIn.slotRef && target.shelvedIn.slotRef.occupant === target) {
            target.shelvedIn.slotRef.occupant = null;
          }
          if (target.attachment && typeof target.attachment.detach === 'function') target.attachment.detach(target);
          target.seatedOnBin = null;
          target.shelvedIn = null;
          { const _crs = Array.isArray(target._colliderRefs) ? target._colliderRefs : (target._colliderRef ? [target._colliderRef] : []); _crs.forEach((c) => { if (c) c.disabled = false; }); }
          target.inContainer = null;
          target.caughtInBin = null;
          target._lidArcAnim = null;
          const idx = tSim.bodies.indexOf(target);
          if (idx >= 0) tSim.bodies.splice(idx, 1);
          if (target.pivot.parent) target.pivot.parent.remove(target.pivot);
          target.pivot.position.set(0, 0, 0);
          target.pivot.quaternion.identity();
          // Ergonomic first-person hold poses (zero camera blocking / near-plane clipping!)
          const v = target.variant || '';
          if (v === 'woodenMop') {
            // FPS melee weapon / staff grip: red handle in right hand, wooden shaft + mop head angled forward-up!
            target.pivot.position.set(0.06, 0.10, -0.36);
            target.pivot.rotation.set(Math.PI * 0.72, -0.14, -0.18);
          } else if (v === 'umbrella') {
            if (typeof target.mesh.userData.__syncUmbrellaState === 'function') {
              target.mesh.userData.__syncUmbrellaState(target, true);
            }
            target.pivot.position.set(0.14, 0.04, -0.30);
            target.pivot.rotation.set(-0.26, -0.18, -0.14);
          } else if (v === 'foldingChair') {
            if (typeof target.mesh.userData.__syncFoldingChairState === 'function') {
              target.mesh.userData.__syncFoldingChairState(target, true);
            }
            target.pivot.position.set(0.16, -0.08, -0.38);
            target.pivot.rotation.set(0.14, -0.42, -0.18);
          } else if (target.isLidFor) {
            target.pivot.position.set(0.12, -0.14, -0.22);
            target.pivot.rotation.set(0.82, 0.12, -0.26);
          } else if (v === 'cardboardPile' || v === 'bookStack') {
            target.pivot.position.set(-0.04, -0.26, -0.36);
            target.pivot.rotation.set(0.14, 0.18, 0);
          } else if (v === 'pottedPlant') {
            target.pivot.position.set(0.04, -0.20, -0.26);
            target.pivot.rotation.set(0.08, 0, -0.05);
          } else if (v === 'fireExtinguisher') {
            target.pivot.position.set(0.06, -0.08, -0.18);
            target.pivot.rotation.set(0.06, Math.PI * 0.90, -0.05);
          } else if (v === 'mailLetter') {
            target.pivot.position.set(0.02, 0.05, -0.08);
            target.pivot.rotation.set(0.88, -0.16, 0.06);
          } else if (v === 'scrubBrush' || v === 'soapNet' || v === 'newspaper') {
            target.pivot.position.set(0.02, -0.04, -0.06);
            target.pivot.rotation.set(0.38, -0.25, 0.14);
          } else if (target.meta) {
            const maxSpan = Math.max(target.meta.halfX || 0, target.meta.halfH || 0, target.meta.halfZ || 0, target.meta.radius || 0) * 2;
            if (maxSpan > 0.34) {
              target.pivot.position.set(0.02, -Math.min(0.24, maxSpan * 0.36), -Math.min(0.36, maxSpan * 0.44));
            }
          }
          heldSlot.add(target.pivot);
          state.heldItem = { body: target, tSim, pivot: target.pivot };
        }
        const hasRealUse = !body.canPickup && body.useKind && body.useKind !== 'none' && body.useKind !== 'knock' && body.useAction;
        const hasPickupUse = body.useKind && body.useKind !== 'none' && body.useKind !== 'knock' && body.useAction;
        const useSuffix = hasRealUse ? `  ·  [U] ${body.useAction}` : '';

        // 1) Tipped-over bin / drum / cone / bucket -> [E] 扶起!
        if (!body.flatBody && !body.isWheel && !body.canPickup && body.canStandUp !== false && body.meta.shape !== 'sphere' && body.tilt > 0.35 && typeof tSim.standUpBody === 'function') {
          return {
            label: `[E] 扶起「${body.label}」  ·  [Q] 推动${useSuffix}`,
            targetBody: body,
            tSim,
            run: () => {
              tSim.standUpBody(body);
              showToast(`✅ 已扶起「${body.label}」！`, 1300);
            },
          };
        }
        // 2) Upright bin with seated independent lid -> [E] 拿起桶盖!
        if (body.lidBody) {
          const isClosed = body.lidBody.seatedOnBin === body;
          if (isClosed) {
            const lid = body.lidBody;
            return {
              label: `[E] 拿起「${lid.label}」  ·  [Q] 推倒「${body.label}」`,
              targetBody: body,
              tSim,
              run: () => {
                pickupBodyDirectly(lid);
                showToast(`已拿起「${lid.label}」！对准「${body.label}」按 E 可盖回，按 G 抛掷`, 2200);
              },
            };
          }
          return {
            label: `[Q] 推倒「${body.label}」`,
            targetBody: body,
            tSim,
            run: () => {},
          };
        }
        // 2.5) Umbrella-style FoldingChair on ground:
        //      - Open:   [E] sit on chair · [U] fold & pick up · [Q] push
        //      - Folded: [E] pick up folded chair · [U] unfold upright · [Q] push
        if (body.variant === 'foldingChair') {
          const isFolded = !!body.mesh.userData.__fcFolded;
          if (!isFolded) {
            const hitPtFC = body.pivot ? body.pivot.getWorldPosition(new T.Vector3()) : new T.Vector3();
            return {
              label: `[E] 拿起折叠椅（手持按 U 折叠）  ·  [U] 坐上`,
              targetBody: body,
              tSim,
              onUseGround: () => sitOnBench(root, hitPtFC),
              run: () => {
                pickupBodyDirectly(body);
                showToast('🪑 已拿起「昭和折叠椅」（手持按 [U] 折叠/展开 · [E] 放下 · [G] 抛掷）', 2000);
              },
            };
          }
          return {
            label: `[E] 拿起折叠椅（手持按 U 展开）`,
            targetBody: body,
            tSim,
            run: () => {
              pickupBodyDirectly(body);
              showToast('🪑 已拿起「昭和折叠椅」（手持按 [U] 折叠/展开 · [E] 放下 · [G] 抛掷）', 2000);
            },
          };
        }
        // 3) Seated lid directly aimed -> [E] 拿起桶盖!
        if (body.seatedOnBin) {
          const bin = body.seatedOnBin;
          return {
            label: `[E] 拿起「${body.label}」`,
            targetBody: body,
            tSim,
            run: () => {
              pickupBodyDirectly(body);
              showToast(`已拿起「${body.label}」！对准「${bin.label}」按 E 可盖回，按 G 抛掷`, 2200);
            },
          };
        }
        // 4) Hinged lid container (milkBox / carton)
        if (body.container && body.container.lidInter && !body.isLidOpen()) {
          return makeHingeAction(body.container.lidInter, body);
        }
        // 5) Non-pickable upright container / drum / streetBin / barrel / burlapSack
        if (body.canPickup === false) {
          if (body.container && body.container.lidInter) {
            return {
              label: `[E] 合上盖子  ·  [Q] 推倒「${body.label}」`,
              targetBody: body,
              tSim,
              run: () => makeHingeAction(body.container.lidInter, body).run(),
            };
          }
          if (typeof body.onInteractE === 'function') {
            const eLbl = typeof body.interactELabel === 'function' ? body.interactELabel(body) : (body.interactELabel || '交互');
            const qVerb = body.isWheel ? (body.tilt > 0.7 ? '推滚/推倒' : '推动') : (body.flatBody ? '推动' : '推倒');
            return {
              label: `[E] ${eLbl}  ·  [Q] ${qVerb}「${body.label}」`,
              targetBody: body,
              tSim,
              run: () => {
                const msg = body.onInteractE(body, tSim);
                if (typeof msg === 'string' && msg) showToast(msg, 2200);
              },
            };
          }
          const _tpNP = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
            ? window.HKProps.classifyTipPushAction(body.mesh, body)
            : null;
          return {
            label: _tpNP ? _tpNP.formatPushOnlyLabel(body.label, useSuffix) : `[Q] ${(body.flatBody || (body.tilt > 0.7 && !body.isWheel)) ? '踢推' : '推倒'}「${body.label}」${useSuffix}`,
            targetBody: body,
            tSim,
            run: () => {},
          };
        }
        // 6) Pickable item (cone, bucket, lid, newspaper, can, food...; if it has a hinged lid like toolBox, mention lid!)
        const _srcInters = body.mesh && body.mesh.userData && body.mesh.userData._sourceInteractables;
        const _lidHint = (Array.isArray(_srcInters) && _srcInters.some((x) => x && x.id === 'lid')) ? '  ·  对准盖子[E]开合' : '';
        const _tpPk = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
          ? window.HKProps.classifyTipPushAction(body.mesh, body)
          : null;
        return {
          label: _tpPk
            ? _tpPk.formatPickupLabel(body.label, `${useSuffix}${_lidHint}`)
            : `[E] 拾取「${body.label}」  ·  [Q] ${(body.flatBody || body.meta.shape === 'sphere' || (body.tilt > 0.7 && !body.isWheel)) ? '踢推' : '推倒'}${useSuffix}${_lidHint}`,
          targetBody: body,
          tSim,
          run: () => {
            pickupBodyDirectly(body);
            const uHint = hasPickupUse ? `按 U ${body.useAction} · ` : '';
            showToast(`已拾取「${body.label}」！${uHint}按 G 抛掷 · 按 E 轻放`, 2200);
          },
        };
      }

      // First pass on hits: check hinged lid/flaps and exact TabletopPhysics item hit
      if (tSim) {
        const _subAim = _ir && typeof _ir.findAimedSubBody === 'function' ? _ir.findAimedSubBody(raycaster, root, 1.95) : null;
        for (let hIdx = 0; hIdx < hits.length; hIdx++) {
          let obj = hits[hIdx].object;
          if (!obj || obj.isSprite || obj.isLine || obj.isPoints) continue;
          // Skip invisible meshes (e.g., hidden open canopy when umbrella is folded!)
          let visOk = true;
          for (let vp = obj; vp; vp = vp.parent) { if (!vp.visible) { visOk = false; break; } }
          if (!visOk) continue;
          const hitDist = hits[hIdx].distance;
          let foundHinge = null;
          let foundBody = null;
          while (obj && obj !== root.parent) {
            if (!foundHinge && obj.userData && obj.userData.fpInteractable) {
              foundHinge = obj.userData.fpInteractable;
            }
            if (!foundBody && obj.userData && obj.userData.physBody) {
              const cand = obj.userData.physBody;
              if (tSim.bodies.includes(cand)) foundBody = cand;
            }
            obj = obj.parent;
          }
          // Skip items hidden inside a closed lidded box or closed street cabinet
          if (foundBody && foundBody.inContainer && !foundBody.inContainer.isLidOpen()) {
            continue;
          }
          if (foundBody && foundBody.shelvedIn && typeof foundBody.shelvedIn.requireDoorOpen === 'function' && !foundBody.shelvedIn.requireDoorOpen()) {
            continue;
          }
          if (foundHinge) {
            return makeHingeAction(foundHinge, foundBody && foundBody.container ? foundBody : null);
          }
          if (foundBody) {
            // If ray hits an open lidded container/toolBox (e.g. floor/divider of open toolBox), prioritize any open shelved/nested tool directly under crosshair!
            if (tSim && Array.isArray(tSim.bodies)) {
              const rO = raycaster.ray.origin, rD = raycaster.ray.direction;
              const _wp = new T.Vector3();
              let bestInner = null, bestInnerPerp = Infinity;
              for (let bi = 0; bi < tSim.bodies.length; bi++) {
                const cand = tSim.bodies[bi];
                if (!cand || cand === foundBody || !cand.canPickup || !cand.shelvedIn) continue;
                if (typeof cand.shelvedIn.requireDoorOpen === 'function' && !cand.shelvedIn.requireDoorOpen()) continue;
                if (cand._parentBoxBody && cand._parentBoxBody !== foundBody) continue;
                cand.pivot.getWorldPosition(_wp);
                const vx = _wp.x - rO.x, vy = _wp.y - rO.y, vz = _wp.z - rO.z;
                const proj = vx * rD.x + vy * rD.y + vz * rD.z;
                if (proj < 0.08 || proj > hitDist + 0.14) continue;
                const perp = Math.sqrt(Math.max(0, (vx * vx + vy * vy + vz * vz) - proj * proj));
                const radSnap = Math.max(0.065, Math.min(0.11, ((cand.meta && cand.meta.radius) || 0.05) * 1.25));
                if (perp <= radSnap && perp < bestInnerPerp) {
                  bestInnerPerp = perp;
                  bestInner = cand;
                }
              }
              if (bestInner && hitDist <= ((window.HKProps && window.HKProps.INTERACT_REACH) || 1.65)) {
                return makeTabletopBodyAction(bestInner);
              }
            }
            if (foundBody.canPickup && hitDist > ((window.HKProps && window.HKProps.INTERACT_REACH) || 1.65)) return null;
            return makeTabletopBodyAction(foundBody);
          }
          // [Stage 3] 统一子刚体准星检测（与主世界共用 interactionRouter.findAimedSubBody）
          if (hIdx === 0 && _subAim && _subAim.body && (!hits[0] || hits[0].distance >= _subAim.distance - 0.02)) {
            if (!(_subAim.body.inContainer && typeof _subAim.body.inContainer.isLidOpen === 'function' && !_subAim.body.inContainer.isLidOpen())) {
              if (!(_subAim.body.shelvedIn && typeof _subAim.body.shelvedIn.requireDoorOpen === 'function' && !_subAim.body.shelvedIn.requireDoorOpen())) {
                return makeTabletopBodyAction(_subAim.body);
              }
            }
          }
          // Front-most visible solid/glass mesh that is NOT a TabletopPhysics body blocks reaching through it!
          if (tSim.allowFallbackInteract) break;
        }
        // Compute closest visible non-body occluder distance (glass pane, closed door, wood panel) so cone-snap NEVER reaches through glass!
        let firstBlockingDist = Infinity;
        for (let hIdx = 0; hIdx < hits.length; hIdx++) {
          let ho = hits[hIdx].object;
          if (!ho || ho.isSprite || ho.isLine || ho.isPoints) continue;
          let visOk = true;
          for (let vp = ho; vp; vp = vp.parent) { if (!vp.visible) { visOk = false; break; } }
          if (!visOk) continue;
          let isBodyMesh = false;
          while (ho && ho !== root.parent) {
            if (ho.userData && ho.userData.physBody) { isBodyMesh = true; break; }
            ho = ho.parent;
          }
          if (!isBodyMesh) { firstBlockingDist = hits[hIdx].distance; break; }
        }
        // Second pass: tight crosshair cone-snap STRICTLY for tiny unoccluded pickable items (radius <= 0.14m)
        const rayO = raycaster.ray.origin;
        const rayD = raycaster.ray.direction;
        let bestBody = null, bestScore = Infinity;
        const wp = new T.Vector3();
        for (let i = 0; i < tSim.bodies.length; i++) {
          const b = tSim.bodies[i];
          if (b.container || !b.canPickup) continue;
          if (b.meta.radius > 0.14 || b.variant === 'umbrella' || b.variant === 'foldingChair') continue;
          if (b.inContainer && !b.inContainer.isLidOpen()) continue;
          if (b.shelvedIn && typeof b.shelvedIn.requireDoorOpen === 'function' && !b.shelvedIn.requireDoorOpen()) continue;
          b.pivot.getWorldPosition(wp);
          const vx = wp.x - rayO.x, vy = wp.y - rayO.y, vz = wp.z - rayO.z;
          const proj = vx * rayD.x + vy * rayD.y + vz * rayD.z;
          if (proj < 0.12 || proj > ((window.HKProps && window.HKProps.INTERACT_REACH) || 1.65)) continue;
          // Strict glass/wall occlusion gate: never pick up items behind glass or walls!
          if (proj > firstBlockingDist - 0.025) continue;
          const perpSq = (vx * vx + vy * vy + vz * vz) - proj * proj;
          const perp = Math.sqrt(Math.max(0, perpSq));
          const snapR = Math.min(0.11, Math.max(0.055, b.meta.radius * 1.15));
          if (perp <= snapR && perp < bestScore) {
            bestScore = perp;
            bestBody = b;
          }
        }
        if (bestBody) return makeTabletopBodyAction(bestBody);
        // Never fall back to global electronic trigger on pure TabletopPhysics combo scenes;
        // hybrid props (hydrant, postbox, vendingMachine) opt in via tSim.allowFallbackInteract!
        if (!tSim.allowFallbackInteract) return null;
      }

      // 0) Check world-placed / thrown fpPickables first (re-pickup from ground!)
      if (state.worldPickables.length > 0) {
        const wMeshes = state.worldPickables.map((wp) => wp.item.mesh);
        const wHits = raycaster.intersectObjects(wMeshes, true);
        if (wHits.length > 0 && wHits[0].distance <= 2.8) {
          let wObj = wHits[0].object;
          while (wObj) {
            if (wObj.userData && wObj.userData.fpPickable) {
              const pItem = wObj.userData.fpPickable;
              return {
                label: `[E] 拾取「${pItem.label}」`,
                run: () => pickupFpPickable(pItem, root),
              };
            }
            wObj = wObj.parent;
          }
        }
      }

      // [Slice 2] Single-engine governor delegation: 直接命中 HKProps 动作统一由 fpGovernor 解析与执行
      const _gov = window.HKRuntime && window.HKRuntime.fpGovernor;
      if (_gov && typeof _gov.resolveAction === 'function' && root) {
        const _govCtx = makeStudioGovernorCtx(root, hits);
        const _govAct = _gov.resolveAction(_govCtx);
        if (_govAct && _govAct.kind !== 'provider') {
          return {
            label: _govAct.prompt || (_ir && typeof _ir.formatPrompt === 'function' ? _ir.formatPrompt(_govAct) : `[E] ${_govAct.label || ''}`),
            _governorAction: _govAct,
            run: () => {
              const _runCtx = studioGovernorRunOptions(_govCtx, root);
              const _resGov = _gov.executeAction(_govAct, _runCtx);
              if (_resGov && _resGov.feedback) showToast(_resGov.feedback, 1700);
              if ((_govAct.kind === 'electronicPart' || _govAct.kind === 'electronic') && typeof window.__syncElectronicUI === 'function') {
                window.__syncElectronicUI();
              }
              return _resGov;
            },
          };
        }
      }

      // 0B) Strict front-to-back Line-of-Sight check for tethered payphone handset (ZERO reaching through closed glass/doors!)
      if (hits.length > 0 && hits[0].distance <= ((window.HKProps && window.HKProps.INTERACT_REACH) || 1.65)) {
        let obj = hits[0].object;
        // Walk up ONLY from the closest hit (hits[0])! If hits[0] is glass wall or closed door, loop naturally stops and falls through to Door [E]!
        while (obj && obj !== root.parent) {
          if ((obj.name === 'pb_handset' || obj.name === 'pb_phone' || obj.name === 'phone_handset' || (obj.userData && obj.userData.__isTetherHandle)) && root.userData && root.userData.handsetTether) {
            const tether = root.userData.handsetTether;
            const modeStr = tether.getMode ? tether.getMode() : 'cradled';
            const isDangle = (modeStr === 'dangling' || modeStr === 'offHook');
            const tLabel = tether.label || '连线听筒';
            return {
              label: `[E] ${isDangle ? '拾起' : '拿起'}「${tLabel}」`,
              run: () => {
                state.heldTether = { root, tether, node: obj };
                const wp = new T.Vector3();
                heldSlot.getWorldPosition(wp);
                tether.updatePlayerHandWorld(wp, state.yaw, state.pitch);
                showToast(tether.pickupToast || `📞 已拿起「${tLabel}」！（软管实时连着机座，按 U 使用 · 按 E 挂回 · 走远拉紧自动脱手）`, 2600);
              },
            };
          }
          obj = obj.parent;
        }
      }

      // Strict first-visible-hit ONLY (hits[0]): glass panes, closed doors, and walls physically occlude everything behind them!
      let _firstVisHit = null;
      for (let hIdx = 0; hIdx < hits.length; hIdx++) {
        let _vis = true;
        for (let vp = hits[hIdx].object; vp; vp = vp.parent) { if (!vp.visible) { _vis = false; break; } }
        if (_vis) { _firstVisHit = hits[hIdx]; break; }
      }
      if (_firstVisHit) {
        let obj = _firstVisHit.object;
        // Walk up ancestors ONLY from the front-most visible hit
        while (obj && obj !== root.parent) {
          // A) Single physics item inside ContainerPhysics -> Pick up!
          if (sim && obj.name && obj.name.startsWith('physBody_')) {
            const bIdx = sim.bodies.findIndex((b) => b.pivot === obj);
            if (bIdx >= 0) {
              const body = sim.bodies[bIdx];
              return {
                label: '[E] 拾取该物品（拾起后按 G 可抛掷入篮）',
                run: () => {
                  sim.bodies.splice(bIdx, 1);
                  sim.fillGroup.remove(body.pivot);
                  body.pivot.position.set(0, 0, 0);
                  body.pivot.quaternion.identity();
                  heldSlot.add(body.pivot);
                  state.heldItem = { body, sim, pivot: body.pivot };
                  sim.wake();
                  showToast('已拾取物品！瞄准车篮按 G 抛掷进去', 2200);
                },
              };
            }
          }
          // B) Explicit part-specific interactTag
          if (obj.userData && obj.userData.interactTag && el && typeof el.trigger === 'function') {
            const tag = obj.userData.interactTag;
            const qb = (el.quickButtons || []).find((b) => b.tag === tag);
            return {
              label: `[E] ${qb ? qb.label : tag}`,
              run: () => {
                el.trigger({ tag });
                if (window.__syncElectronicUI) window.__syncElectronicUI();
                showToast(`已触发：${qb ? qb.label : tag}`, 1500);
              },
            };
          }
          obj = obj.parent;
        }
      }

      // C) HandBasket handheld carry (cartStandard now uses unified VehiclePhysics below!)
      const vSim = root.userData && root.userData.__vehiclePhysics;
      if (sim && !vSim) {
        let containerNearFacing = false;
        if (hits.length === 0) {
          const cBox = new T.Box3().setFromObject(root);
          const cCenter = cBox.getCenter(new T.Vector3());
          const dxC = cCenter.x - state.x, dzC = cCenter.z - state.z;
          const distXZ = Math.hypot(dxC, dzC);
          const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
          const dotFacing = distXZ > 1e-4 ? (dxC * fwdX + dzC * fwdZ) / distXZ : 1;
          if (distXZ <= 2.1 && dotFacing > 0.45) containerNearFacing = true;
        }
        if (hits.length > 0 || containerNearFacing) {
          const node = (root.userData && root.userData.__containerRollNode) || root;
          return {
            label: '[E] 提起手提篮（走动/甩动实测篮内碰撞）',
            run: () => {
              state.grabbed = {
                root, sim, node, kind: 'basket',
                origPos: node.position.clone(), origRotY: node.rotation.y,
              };
              sim.demoAnim = null;
              sim.wake();
              showToast('已提起手提篮！快走/转弯/急停测试篮内滚动与撞壁！', 2600);
            },
          };
        }
      }

      // C1) Unified Pack 05 VehiclePhysics (v4.5):
      //     - Tipped vehicle -> [E] 扶正
      //     - Upright push-cart/handTruck -> STRICT direct-hit on handleNode (sc_handle / ht_handle, <= 1.65m) ONLY!
      //     - Bicycle -> ZERO riding & ZERO sticky handle grab (pure collision push / [Q] tip-over / [E] right-up!)
      if (vSim && !vSim.grabbed) {
        if (vSim.tipped || Math.abs(vSim.tilt) > 0.45) {
          // v4.6: strict crosshair raycast <= 1.95m (no blind proximity right-up!)
          if (hits.length > 0 && hits[0].distance <= 1.95) {
            return {
              label: `[E] 扶正「${vSim.label}」`,
              vSim,
              hitPt: hits[0].point.clone(),
              run: () => {
                const protoV = window.HKRuntime && window.HKRuntime.protocols;
                if (protoV && typeof protoV.toggleVehicleGrab === 'function') {
                  const r = protoV.toggleVehicleGrab(root, vSim, { state, fp: state, camera: fpCamera });
                  showToast((r && r.feedback) || `已扶正「${vSim.label}」`, 1300);
                } else {
                  vSim.rightUp();
                  showToast(`已扶正「${vSim.label}」`, 1300);
                }
              },
            };
          }
        } else if (vSim.isHandheldCarrier && hits.length > 0 && hits[0].distance <= 1.85) {
          return {
            label: `[E] 提起「${vSim.label}」（总重 ${vSim.getTotalMass()}kg）  ·  [Q] 推击/踢翻`,
            vSim,
            hitPt: hits[0].point.clone(),
            run: () => {
              const protoV = window.HKRuntime && window.HKRuntime.protocols;
              if (protoV && typeof protoV.toggleVehicleGrab === 'function') {
                const r = protoV.toggleVehicleGrab(root, vSim, { state, fp: state, camera: fpCamera });
                showToast((r && r.feedback) || `已提起「${vSim.label}」`, 2000);
              } else {
                vSim.grabbed = true;
                vSim.airborne = false;
                state.grabbed = { root, vSim, node: vSim.rollNode, kind: 'carrier' };
                showToast(`已提起「${vSim.label}」！[WASD] 携带走动，[E] 轻放，[G] 抛掷`, 2000);
              }
            },
          };
        } else if (vSim.canGrabHandle && vSim.handleNode && hits.length > 0 && hits[0].distance <= 1.65) {
          const hitHandle = _ir ? _ir.isDescendant(hits[0].object, vSim.handleNode) : false;
          if (hitHandle) {
            return {
              label: `[E] 握住推把推行「${vSim.label}」（总重 ${vSim.getTotalMass()}kg）  ·  [Q] 推击`,
              vSim,
              hitPt: hits[0].point.clone(),
              run: () => {
                const protoV = window.HKRuntime && window.HKRuntime.protocols;
                if (protoV && typeof protoV.toggleVehicleGrab === 'function') {
                  const r = protoV.toggleVehicleGrab(root, vSim, { state, fp: state, camera: fpCamera });
                  showToast((r && r.feedback) || `已握住「${vSim.label}」推把！`, 2000);
                } else {
                  vSim.grabbed = true;
                  state.grabbed = { root, vSim, node: vSim.rollNode, kind: 'vehicle' };
                  showToast(`已握住「${vSim.label}」推把！WASD + 鼠标推行，[E] 松开`, 2000);
                }
              },
            };
          }
        }
        // Passive [Q] hint ONLY when strictly aiming at vehicle within <= 1.85m (skip if upright seatSpec so C2 handles [E] sit + [Q] push!)
        if (hits.length > 0 && hits[0].distance <= 1.85 && !(root.userData && root.userData.seatSpec)) {
          return {
            label: vSim.canGrabHandle
              ? `[Q] 推动 / 侧踢翻倒「${vSim.label}」（瞄准推把按 [E] 推行）`
              : (vSim.canTip === false
                ? `[Q] 推动「${vSim.label}」（步行可推滑）`
                : `[Q] 推动 / 侧推翻倒「${vSim.label}」（步行可撞动）`),
            vSim,
            hitPt: hits[0].point.clone(),
            run: null,
          };
        }
      }

      // C2) Park Bench & Pack 06 Seating Interaction (T0 完好 / T1 轻旧可坐; T2 半损 / T3 废土严格禁坐; 翻倒态禁坐!)
      if (hits.length > 0 && hits[0].distance <= 1.80 && root.userData && (root.userData.propSource === 'street_municipal/parkBench' || root.userData.seatSpec)) {
        const vSimSeat = root.userData.__vehiclePhysics;
        if (!vSimSeat || (!vSimSeat.tipped && Math.abs(vSimSeat.tilt) <= 0.35)) {
          const nameTierM = (root.name || '').match(/_T([0-3])\b/);
          const w = root.userData.weathering != null ? root.userData.weathering : 0;
          const tier = nameTierM
            ? parseInt(nameTierM[1], 10)
            : ((window.HKProps && typeof window.HKProps.getWearTier === 'function')
                ? window.HKProps.getWearTier(w)
                : (w < 0.25 ? 0 : (w < 0.55 ? 1 : (w < 0.83 ? 2 : 3))));
          const seatLabel = (root.userData.seatSpec && root.userData.seatSpec.label) || '坐下休息';
          if (tier <= 1) {
            const hitPt = hits[0].point.clone();
            const qHint = vSimSeat ? '  ·  [Q] 推击/翻倒' : '';
            return {
              label: `[E] ${seatLabel}${qHint}`,
              vSim: vSimSeat || null,
              hitPt,
              run: () => sitOnBench(root, hitPt),
            };
          } else if (root.userData.seatSpec) {
            return {
              label: '🪑 破损严重，无法坐下' + (vSimSeat ? '  ·  [Q] 推击/翻倒' : ''),
              vSim: vSimSeat || null,
              hitPt: hits[0].point.clone(),
              run: () => showToast('🪑 该座椅已破损，无法坐下！', 1400),
            };
          }
          return null;
        }
      }

      // D) Standard interactables (door / manhole lid / drawer / hinge) — strict direct-hit check for doors!
      if (hits.length > 0 && root.userData && Array.isArray(root.userData.interactables) && root.userData.interactables.length > 0) {
        const interList = root.userData.interactables;
        const hitObj = hits[0].object;
        const hitPt = hits[0].point;
        let it = null;
        // 1) Direct ancestor hit against any interactable's node (skip Mode-A-only turntable sliders like 'roll')
        for (let ii = 0; ii < interList.length; ii++) {
          const cand = interList[ii];
          if (cand.modeAOnly) continue;
          if (typeof cand.requireParentOpen === 'function' && !cand.requireParentOpen()) continue;
          const cNode = cand.node || cand.pivot || cand.mesh || cand.target;
          if (cNode && _ir && _ir.isDescendant(hitObj, cNode)) { it = cand; break; }
        }
        // 2) Strict direct-hit policy (unified with streetSignage): ZERO off-target proximity fallback for doors/lids/drawers/switches!
        // Class A: libraryBookshelf climbable + slideable ladder interaction
        if (root && root.userData && root.userData.climbableLadder && hits.length > 0 && hits[0].distance <= 2.2) {
          const lad = root.userData.climbableLadder;
          const hitLad = _ir ? _ir.isDescendant(hits[0].object, lad.node) : false;
          if (hitLad) {
            return {
              label: state.onLadder ? '[E] 🪜 离开木梯（Space 也可跳下）' : '[E] 🪜 攀爬书架木梯（W/S 上下 · Q 沿滑轨推动）',
              run: () => {
                const protoL = window.HKRuntime && window.HKRuntime.protocols;
                if (state.onLadder) {
                  if (protoL && typeof protoL.exitLadder === 'function') protoL.exitLadder({ state, fp: state, arbiter: window.HKRuntime.inputArbiter });
                  else state.onLadder = null;
                  showToast('🪜 已离开书架木梯', 1100);
                } else {
                  if (protoL && typeof protoL.enterLadder === 'function') protoL.enterLadder(root, lad, { state, fp: state, arbiter: window.HKRuntime.inputArbiter });
                  else { state.onLadder = { root, lad }; state.vy = 0; }
                  showToast('🪜 已上梯！按 W/S 上下攀爬（可达柜顶取放纸箱），Space 跳下', 2000);
                }
              },
            };
          }
        }
        if (!it) return null;
        if (it.type === 'button' && typeof it.trigger === 'function') {
          return {
            label: `[E] ${it.label || it.id}`,
            run: () => {
              const msg = it.trigger();
              if (msg) showToast(msg, 1600);
            },
          };
        }
        const curV = it._targetVal !== undefined ? it._targetVal : (it.value || 0);
        const nextVal = curV > 0.5 ? 0 : 1;
        const durSec = it.animDuration || (root.userData.propSource === 'street_municipal/roadSurfaceProps' ? 0.65 : 0.52);
        return {
          label: `[E] ${nextVal > 0.5 ? '打开/使用' : '关闭/复位'}「${it.label || it.id}」`,
          run: () => {
            animateInteractable(it, nextVal, durSec);
            showToast(`${it.label || it.id} → ${nextVal > 0.5 ? '正在打开…' : '正在关闭…'}`, 1400);
          },
        };
      }

      // E) Fallback electronic trigger — STRICTLY forbidden on tagged/glass/container props (must directly hit interactTag or non-glass single appliance!)
      if (_firstVisHit && el && typeof el.trigger === 'function' && !el.requireDirectTag && !tSim) {
        let hasAnyTag = false;
        root.traverse((o) => { if (o.userData && o.userData.interactTag) hasAnyTag = true; });
        const fMat = _firstVisHit.object && _firstVisHit.object.material;
        const isGlassPane = fMat && (fMat.transparent === true && (fMat.opacity == null || fMat.opacity < 0.85));
        if (!hasAnyTag && !isGlassPane) {
          const firstBtn = (el.quickButtons && el.quickButtons[0]) || null;
          return {
            label: `[E] ${firstBtn ? firstBtn.label : (el.title || '触发交互')}`,
            run: () => {
              el.trigger(firstBtn ? { tag: firstBtn.tag } : undefined);
              if (window.__syncElectronicUI) window.__syncElectronicUI();
            },
          };
        }
      }

      return null;
    }

    function triggerInteract() {
      const root = studio.getRoot ? studio.getRoot() : null;
      const govI = window.HKRuntime && window.HKRuntime.fpGovernor;
      const tSimRootI = root && root.userData && root.userData.__tabletopPhysics;
      if (govI && root && !state.heldItem && !state.heldTether && !state.heldPickable && !state.seated && !state.grabbed && !tSimRootI) {
        const ctxI = makeStudioGovernorCtx(root);
        ctxI.onFeedback = (msg) => showToast(msg, 1600);
        const runI = studioGovernorRunOptions(ctxI, root);
        runI.onFeedback = ctxI.onFeedback;
        if (typeof govI.handleKey === 'function' && govI.handleKey('KeyE', runI)) {
          if (typeof window.__syncElectronicUI === 'function') window.__syncElectronicUI();
          return;
        }
      }
      const act = findBestAction(root);
      if (act && typeof act.run === 'function') act.run();
    }

    function triggerPush() {
      const root = studio.getRoot ? studio.getRoot() : null;
      const govP = window.HKRuntime && window.HKRuntime.fpGovernor;
      const tSimRootP = root && root.userData && root.userData.__tabletopPhysics;
      if (govP && root && !state.heldItem && !state.heldTether && !state.heldPickable && !state.seated && !state.grabbed && !tSimRootP) {
        const ctxP = makeStudioGovernorCtx(root);
        ctxP.onFeedback = (msg) => showToast(msg, 1600);
        const runP = studioGovernorRunOptions(ctxP, root);
        runP.onFeedback = ctxP.onFeedback;
        runP.dirX = -Math.sin(state.yaw);
        runP.dirZ = -Math.cos(state.yaw);
        if (typeof govP.handleKey === 'function' && govP.handleKey('KeyQ', runP)) return;
      }
      // Class A: libraryBookshelf [Q] push ladder along brass rail (strict direct hit <= 2.2m)
      if (root && root.userData && root.userData.climbableLadder) {
        const lad = root.userData.climbableLadder;
        const _irP = window.HKRuntime && window.HKRuntime.interactionRouter;
        const lHits = _irP ? _irP.raycastHits(fpCamera, [root], { maxDist: 1.95 }) : (() => { raycaster.setFromCamera(centerNDC, fpCamera); return raycaster.intersectObject(root, true).filter((h) => h.object && h.object.visible); })();
        if (lHits.length > 0 && lHits[0].distance <= 2.2) {
          let hitLad = false;
          for (let p = lHits[0].object; p && p !== root.parent; p = p.parent) {
            if (p === lad.node) { hitLad = true; break; }
          }
          if (hitLad && lad.slideInteractable) {
            const fwdX = -Math.sin(state.yaw);
            const curV = lad.slideInteractable.value || 0;
            const dir = Math.abs(fwdX) > 0.15 ? Math.sign(fwdX) : (curV < 0.5 ? 1 : -1);
            const protoLad = window.HKRuntime && window.HKRuntime.protocols;
            if (protoLad && typeof protoLad.slideLadder === 'function') {
              protoLad.slideLadder(root, lad, dir, { state, fp: state, camera: fpCamera });
            } else if (typeof lad.slideInteractable.nudgeX === 'function') {
              lad.slideInteractable.nudgeX(dir * 0.28);
            } else if (typeof lad.slideInteractable.setValue === 'function') {
              lad.slideInteractable.setValue(Math.max(0, Math.min(1, curV + dir * 0.35)));
            }
            showToast('🪜 已沿顶部黄铜滑轨推动书架木梯', 1300);
            return;
          }
        }
      }
      const vSim = root && root.userData && root.userData.__vehiclePhysics;
      if (vSim && !vSim.grabbed) {
        const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
        const act = findBestAction(root);
        // Non-secured cavity baskets allow [Q] nudging a single item; securedCargo carts route [Q] to toppling the cart!
        if (act && act.targetBody && act.targetBody.mountedOn === vSim && typeof vSim.knockOffBody === 'function'
            && !(vSim.cargoZone && vSim.cargoZone.securedCargo)) {
          const res = vSim.knockOffBody(act.targetBody, fwdX, fwdZ, 1.85);
          showToast(res === 'nudged' ? `💥 拨动了车内「${act.targetBody.label}」` : `💥 已将「${act.targetBody.label}」推下车！`, 1300);
          return;
        }
        // If aiming directly at a loose (unmounted) floor cargo item, push that item instead
        if (!(act && act.targetBody && !act.targetBody.mountedOn)) {
          // v4.6 Gate 14: STRICT crosshair raycast hit <= 1.85m ONLY — ZERO blind-air or remote push!
          const _irV = window.HKRuntime && window.HKRuntime.interactionRouter;
          const vHits = _irV ? _irV.raycastHits(fpCamera, [root], { maxDist: 1.95 }) : (() => { raycaster.setFromCamera(centerNDC, fpCamera); return raycaster.intersectObject(root, true).filter((h) => h.object && h.object.visible); })();
          if (vHits.length > 0 && vHits[0].distance <= 1.85) {
            const protoVQ = window.HKRuntime && window.HKRuntime.protocols;
            const resVQ = (protoVQ && typeof protoVQ.dispatchProtocol === 'function')
              ? protoVQ.dispatchProtocol('GENTLE_PLACE_OR_TIP', root, { camera: fpCamera, state, fp: state, dirX: fwdX, dirZ: fwdZ, strength: 1.65, hitPoint: vHits[0].point, isKickQ: true })
              : null;
            if (!resVQ || !resVQ.handled) vSim.applyImpulse(fwdX, fwdZ, 1.65, vHits[0].point, true);
            showToast(`💥 推击了「${vSim.label}」！`, 1300);
            return;
          }
          return;
        }
      }
      if (root && root.userData && (root.userData.containerSpec || root.userData.__hkContainerCtx) && window.HKRuntime && window.HKRuntime.protocols) {
        const dp = window.HKRuntime.protocols.dispatchProtocol('GENTLE_PLACE_OR_TIP', root, { camera: fpCamera, fp: state, state });
        if (dp && dp.handled) {
          showToast(dp.feedback || `倾倒了「${root.name || '容器'}」`, 1600);
          return;
        }
      }
      const tSim = root && root.userData && root.userData.__tabletopPhysics;
      if (!tSim) return;
      if (root && root.userData && root.userData.foldingChairBody) {
        const fcb = root.userData.foldingChairBody;
        if (fcb && fcb.mesh && typeof fcb.mesh.userData.__syncFoldingChairState === 'function') {
          const wp = new T.Vector3();
          fcb.pivot.getWorldPosition(wp);
          if (Math.hypot(wp.x - state.x, wp.z - state.z) <= ((window.HKProps && window.HKProps.INTERACT_REACH) || 2.6)) {
            const protoFC = window.HKRuntime && window.HKRuntime.protocols;
            if (protoFC && typeof protoFC.toggleFoldingChair === 'function') {
              const rFC = protoFC.toggleFoldingChair(root, { body: fcb, isHeld: false, state, fp: state });
              showToast((rFC && rFC.feedback) || '🪑 已切换折叠椅折叠/展开状态', 1600);
            } else {
              fcb.mesh.userData.__fcFolded = !fcb.mesh.userData.__fcFolded;
              fcb.mesh.userData.__syncFoldingChairState(fcb, false);
              if (typeof tSim._syncTransform === 'function') tSim._syncTransform(fcb);
              showToast(fcb.mesh.userData.__fcFolded ? '🪑 已将地面折叠椅收拢放平' : '🪑 已将地面折叠椅展开立起（按 E 可直接入座）', 1600);
            }
            return;
          }
        }
      }
      const act = findBestAction(root);
      const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
      if (act && act.targetBody) {
        const _tpAct = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
          ? window.HKProps.classifyTipPushAction(act.targetBody.mesh, act.targetBody)
          : { qVerb: (act.targetBody.flatBody || (act.targetBody.tilt > 0.7 && !act.targetBody.isWheel)) ? '踢推' : '推倒' };
        tSim.pushBody(act.targetBody, fwdX, fwdZ, 1.95);
        showToast(_tpAct.qVerb === '推倒' ? `💥 推倒了「${act.targetBody.label}」！` : `🦶 踢推了「${act.targetBody.label}」！`, 1200);
      } else {
        // Check nearest kickable shattered debris (e.g. watermelon wedges, glass/plate shards) OR tabletop body
        let bestDebris = null, bestDebrisD = 1.70;
        if (tSim.debris && tSim.debris.length > 0 && typeof tSim.pushDebris === 'function') {
          const wp = new T.Vector3();
          for (const d of tSim.debris) {
            if (!d.kickable) continue;
            d.mesh.getWorldPosition(wp);
            const dist = Math.hypot(wp.x - state.x, wp.z - state.z);
            if (dist < bestDebrisD) { bestDebrisD = dist; bestDebris = d; }
          }
        }
        let bestBody = null, bestBodyD = 1.85;
        for (const b of tSim.bodies) {
          if (b.shelvedIn) continue;
          const wp = new T.Vector3();
          b.pivot.getWorldPosition(wp);
          const dist = Math.hypot(wp.x - state.x, wp.z - state.z);
          if (dist < bestBodyD) { bestBodyD = dist; bestBody = b; }
        }
        if (bestDebris && (!bestBody || bestDebrisD < bestBodyD)) {
          tSim.pushDebris(bestDebris, fwdX, fwdZ, 1.85);
          showToast(`💥 踢飞了「${bestDebris.label || '碎片'}」！`, 1100);
        } else if (bestBody) {
          const _tpBest = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
            ? window.HKProps.classifyTipPushAction(bestBody.mesh, bestBody)
            : { qVerb: (bestBody.flatBody || (bestBody.tilt > 0.7 && !bestBody.isWheel)) ? '踢推' : '推倒' };
          tSim.pushBody(bestBody, fwdX, fwdZ, 1.95);
          showToast(_tpBest.qVerb === '推倒' ? `💥 推倒了「${bestBody.label}」！` : `🦶 踢推了「${bestBody.label}」！`, 1200);
        }
      }
    }

    function triggerUse() {
      const root = studio.getRoot ? studio.getRoot() : null;
      const protoUse = window.HKRuntime && window.HKRuntime.protocols;
      if (state.heldTether) {
        const { tether } = state.heldTether;
        if (protoUse && typeof protoUse.dispatchUseHeld === 'function') {
          const resU = protoUse.dispatchUseHeld({ tether, label: tether.label }, { camera: fpCamera, root, state, fp: state });
          if (resU && resU.used) { if (resU.feedback) showToast(resU.feedback, 2200); return; }
        }
        if (typeof tether.onUse === 'function') {
          const msg = tether.onUse(root);
          if (msg) showToast(msg, 2200);
          return;
        }
        const w = root && root.userData && root.userData.weathering != null ? root.userData.weathering : 0;
        const msg = w < 0.55
          ? '📞 听筒传来清晰的昭和模拟拨号长音「嘟——」'
          : '📵 电话线路受潮老化，听筒里只传来断续沙沙电流声…';
        showToast(msg, 2200);
        return;
      }
      if (state.heldPickable) {
        const { item } = state.heldPickable;
        if (protoUse && typeof protoUse.dispatchUseHeld === 'function') {
          const resU = protoUse.dispatchUseHeld({ item, label: item.label }, { camera: fpCamera, root, state, fp: state });
          if (resU && resU.used) { if (resU.feedback) showToast(resU.feedback, 2200); return; }
        }
        if (typeof item.onUse === 'function') {
          const msg = item.onUse(item);
          if (msg) showToast(msg, 2200);
        }
        return;
      }
      if (state.heldItem && state.heldItem.tSim) {
        // [Stage 3] 统一使用协议：eat / drink / umbrella / mop / extinguisher / foldingChair 全量双宿主一致
        if (protoUse && typeof protoUse.dispatchUseHeld === 'function') {
          const hUse = state.heldItem;
          const resUse = protoUse.dispatchUseHeld(hUse, { camera: fpCamera, fp: state, state, hc: window.HKRuntime.heldController });
          if (resUse && (resUse.used || resUse.handled)) {
            if (resUse.feedback) showToast(resUse.feedback, 2200);
            if (resUse.consumed && hUse.body) {
              if (hUse.pivot && hUse.pivot.parent) hUse.pivot.parent.remove(hUse.pivot);
              if (Array.isArray(hUse.tSim.bodies)) {
                const biUse = hUse.tSim.bodies.indexOf(hUse.body);
                if (biUse >= 0) hUse.tSim.bodies.splice(biUse, 1);
              }
              state.heldItem = null;
              state.useAnim = null;
            }
            return;
          }
        }
        if (state.useAnim) return; // already playing eat/drink animation
        const h = state.heldItem;
        const b = h.body;
        if (!b.useKind || b.useKind === 'none' || b.useKind === 'knock') return;
        if (b.useKind === 'toggle_fold' && b.mesh && typeof b.mesh.userData.__syncFoldingChairState === 'function') {
          b.mesh.userData.__fcFolded = !b.mesh.userData.__fcFolded;
          b.mesh.userData.__syncFoldingChairState(b, true);
          showToast(b.mesh.userData.__fcFolded ? '🪑 已收拢「昭和折叠椅」（按 E 平放地面）' : '🪑 已展开「昭和折叠椅」（按 E 立于地面即可入座）', 1600);
          return;
        }
        if (b.isEmptyBottle || b.isEmptyVessel || (b.useKind === 'drink' && b.usesLeft <= 0)) {
          showToast(`「${b.label}」已经空了，按 G 手动丢弃或按 E 放回`, 1800);
          return;
        }
        const dur = b.useKind === 'extinguisher' ? 1.05 : (b.useKind === 'swing' ? 0.38 : ((b.useKind === 'drink' || b.useKind === 'thermos') ? 0.80 : (b.useKind === 'eat' ? 0.68 : 0.52)));
        state.useAnim = {
          kind: b.useKind,
          t: 0,
          dur,
          h,
          appliedMid: false,
          origScale: b.mesh.scale.clone(),
        };
        if (b.useKind === 'drink') showToast(`🥤 正在饮用「${b.origLabel}」…`, 1000);
        else if (b.useKind === 'eat') showToast(`😋 正在享用「${b.origLabel}」…`, 1000);
        else if (b.useKind === 'thermos') showToast(`♨️ 正在品尝热麦茶…`, 1000);
        else if (b.useKind === 'extinguisher') showToast(`🧯 按下压把！正在向前喷射 ABC 干粉灭火剂！`, 1400);
        return;
      }
      const tSim = root && root.userData && root.userData.__tabletopPhysics;
      if (!tSim) return;
      const act = findBestAction(root);
      if (act && typeof act.onUseGround === 'function') {
        act.onUseGround();
        return;
      }
      if (act && act.targetBody) {
        const tb = act.targetBody;
        if (tb.useKind === 'toggle_fold' && tb.mesh && typeof tb.mesh.userData.__syncFoldingChairState === 'function') {
          const protoFC2 = window.HKRuntime && window.HKRuntime.protocols;
          if (protoFC2 && typeof protoFC2.toggleFoldingChair === 'function') {
            const rFC2 = protoFC2.toggleFoldingChair(root, { body: tb, isHeld: false, state, fp: state });
            showToast((rFC2 && rFC2.feedback) || '🪑 已切换折叠椅状态', 1600);
          } else {
            tb.mesh.userData.__fcFolded = !tb.mesh.userData.__fcFolded;
            tb.mesh.userData.__syncFoldingChairState(tb, false);
            if (typeof tSim._syncTransform === 'function') tSim._syncTransform(tb);
            showToast(tb.mesh.userData.__fcFolded ? '🪑 已将地面折叠椅收拢放平' : '🪑 已将地面折叠椅展开立起（按 E 可直接入座）', 1600);
          }
          return;
        }
        if (tb.canPickup) return; // Pickable tools MUST be picked up with [E] before using!
        if (!tb.useKind || tb.useKind === 'none' || tb.useKind === 'knock') return;
        const res = tSim.useBody(tb, false);
        const msg = typeof res === 'string' ? res : (res && res.msg) || '';
        if (msg) showToast(msg, 2200);
      }
    }

    function tossHeldItem() {
      if (state.grabbed && state.grabbed.kind === 'carrier' && state.grabbed.vSim) {
        const g = state.grabbed;
        state.grabbed = null;
        const dir = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
        g.vSim.tossCarrier(dir.x * 3.4, Math.max(1.2, dir.y * 2.8 + 1.65), dir.z * 3.4, (Math.random() - 0.5) * 2.4);
        showToast(`💨 已抛掷「${g.vSim.label}」！`, 1300);
        return;
      }
      if (state.heldTether) { releaseHeldTether(false); return; }
      if (state.heldPickable) { throwFpPickable(); return; }
      if (!state.heldItem) return;
      const h = state.heldItem;
      state.heldItem = null;
      state.useAnim = null;
      const wq = new T.Quaternion();
      heldSlot.getWorldQuaternion(wq);
      heldSlot.remove(h.pivot);

      const bHalfH = (h.body && h.body.meta && h.body.meta.halfH) || 0.06;
      const aimRoot = (h.tSim && h.tSim.root) || (h.sim && h.sim.root) || (studio.getRoot ? studio.getRoot() : null);
      const shot = computeCrosshairThrow(aimRoot, h.pivot, bHalfH);
      if (h.tSim) {
        const hcStudio = window.HKRuntime && window.HKRuntime.heldController;
        if (hcStudio && typeof hcStudio.throwHeld === 'function') {
          const spdT = Math.max(0.1, shot.vel.length());
          hcStudio.throwHeld({
            held: h,
            heldSlot,
            originPos: shot.startP,
            direction: { x: shot.vel.x / spdT, y: shot.vel.y / spdT, z: shot.vel.z / spdT },
            speed: spdT,
            lift: 0,
            worldParent: scene,
          });
        } else {
          h.tSim.addThrownBody(h.body, shot.startP, shot.vel);
        }
        showToast(`💨 已沿准星方向抛掷「${h.body.label}」！`, 1200);
        return;
      }

      h.pivot.position.copy(shot.startP);
      h.pivot.quaternion.copy(wq);
      scene.add(h.pivot);
      state.thrownItems.push({
        pivot: h.pivot,
        body: h.body,
        sim: h.sim,
        pos: shot.startP.clone(),
        vel: shot.vel.clone(),
        rotVel: new T.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4),
        life: 0,
      });
      showToast('已抛出物品！', 1100);
    }

    // 7) Per-frame FP update (called directly from studio main loop when active)
    const _fwd = new T.Vector3();
    const _invFill = new T.Matrix4();
    const _tmpLocalPos = new T.Vector3();
    const _tmpLocalVel = new T.Vector3();

    function update(dt, wxClock) {
      dt = Math.min(0.05, Math.max(0.0, dt || 0));
      if (!state.active) return;
      dt = Math.min(0.05, Math.max(0.001, dt || 1 / 60));
      if (studio.controls && studio.controls.enabled) studio.controls.enabled = false;
      const root = studio.getRoot ? studio.getRoot() : null;
      const _ilFP = document.getElementById('interactList');
      if (_ilFP && _ilFP.parentElement) {
        const _ints = (root && root.userData && Array.isArray(root.userData.interactables)) ? root.userData.interactables : [];
        let _visCount = 0;
        for (let ci = 0; ci < _ilFP.children.length; ci++) {
          const _ch = _ilFP.children[ci];
          const _it = _ints[ci];
          const _hide = !!(_it && _it.modeAOnly);
          _ch.style.display = _hide ? 'none' : '';
          if (!_hide) _visCount++;
        }
        _ilFP.parentElement.style.display = (_ints.length > 0 && _visCount === 0) ? 'none' : '';
      }
      if (root !== state.lastRoot) {
        const pbSt = window.HKRuntime && window.HKRuntime.physicsBridge;
        if (pbSt && state.lastRoot && typeof pbSt.unregisterDynamicProp === 'function') {
          pbSt.unregisterDynamicProp(state.lastRoot);
        }
        state.interAnims.length = 0;
        cleanupFpPickablesAndTether();
        standUpFromSeat(true);
        releaseGrabbed(false);
        returnHeldToSim();
        state.lastRoot = root;
        if (pbSt && root && typeof pbSt.registerDynamicProp === 'function') {
          pbSt.registerDynamicProp(root, { managedBy: 'prop_studio' });
        }
        placeSafelyForRoot(root);
      }

      // [Stage 3] 共享扫掠 CCD 抛掷物步进
      if (window.HKRuntime && window.HKRuntime.heldController && typeof window.HKRuntime.heldController.stepThrownBodies === 'function') {
        window.HKRuntime.heldController.stepThrownBodies(dt);
      }
      // Step smooth interactable animations (manhole lid, phone booth door, hydrant door, extinguisher, postbox door)
      if (state.interAnims.length > 0) {
        let finishedAny = false;
        for (let i = state.interAnims.length - 1; i >= 0; i--) {
          const a = state.interAnims[i];
          a.t += dt;
          const u = Math.min(1, a.t / a.dur);
          const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
          const v = a.from + (a.to - a.from) * ease;
          if (typeof a.it.setValue === 'function') a.it.setValue(v);
          else a.it.value = v;
          if (u >= 1) {
            state.interAnims.splice(i, 1);
            finishedAny = true;
          }
        }
        // Refresh debug wireframe overlay ONCE on completion (zero per-frame geometry rebuild stutter!)
        if (finishedAny && studio.refreshColliders) studio.refreshColliders();
      }

      // Step smooth cubic ease-in-out sitting / standing animation via unified HKRuntime.protocols
      const protoFP = window.HKRuntime && window.HKRuntime.protocols;
      if (state.seatAnim && protoFP) {
        const res = protoFP.stepSeatAnim(state.seatAnim, dt, state, fpCamera);
        fpCamera.updateMatrixWorld(true);
        if (res.done) {
          state.seated = res.nextSeated;
          state.seatAnim = null;
        }
        return;
      }

      if (state.seated && protoFP) {
        protoFP.stepSeatedHold(state.seated, dt, state, fpCamera, 10.0);
        fpCamera.updateMatrixWorld(true);
        const seatAct = findBestAction(root);
        state.currentAction = seatAct;
        if (seatAct && seatAct.label) {
          fpPrompt.textContent = seatAct.label;
          fpPrompt.style.display = 'block';
        } else {
          fpPrompt.style.display = 'none';
        }
        return;
      }

      // Movement vector (identical formula to HK.FP.moveDirection)
      const fwdIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const strIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      const isSprinting = !!(keys.ShiftLeft || keys.ShiftRight);
      let moving = false;
      let moveDirX = -Math.sin(state.yaw), moveDirZ = -Math.cos(state.yaw);
      if (fwdIn !== 0 || strIn !== 0) {
        const len = Math.hypot(fwdIn, strIn);
        const fn = fwdIn / len, sn = strIn / len;
        const sinY = Math.sin(state.yaw), cosY = Math.cos(state.yaw);
        const mx = -sinY * fn + cosY * sn;
        const mz = -cosY * fn - sinY * sn;
        moveDirX = mx;
        moveDirZ = mz;
        moving = true;
      }

      const pbStage = window.HKRuntime && window.HKRuntime.physicsBridge;
      const stageInfo = (pbStage && typeof pbStage.getStageBounds === 'function') ? pbStage.getStageBounds() : null;
      const stageRadiusBase = (stageInfo && Number.isFinite(stageInfo.radius)) ? stageInfo.radius : 2.35;
      // Circular studio turntable boundary unified via physicsBridge.getStageBounds()
      let stageMaxPlayerR = Math.max(1.85, stageRadiusBase - 0.05 - FP_K.radius);
      if (root) {
        if (typeof root.userData.__fpStageRadius !== 'number') {
          const sb = new T.Box3().setFromObject(root);
          const propR = sb.isEmpty() ? 1.0 : Math.max(Math.abs(sb.min.x), Math.abs(sb.max.x), Math.abs(sb.min.z), Math.abs(sb.max.z));
          root.userData.__fpStageRadius = propR > stageRadiusBase ? Math.min(FP_K.floorLimit, propR + 1.15) : stageRadiusBase - 0.05;
        }
        stageMaxPlayerR = Math.max(1.85, root.userData.__fpStageRadius - FP_K.radius);
      }
      const clampPlayerToStage = () => {
        if (state.grabbed && state.grabbed.kind === 'vehicle' && state.grabbed.vSim) {
          const gDist = state.grabbed.vSim.grabDist || 0.92;
          const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
          const cx = state.x + fx * gDist, cz = state.z + fz * gDist;
          const maxCartR = Math.max(1.45, (root && root.userData.__fpStageRadius ? root.userData.__fpStageRadius : stageRadiusBase - 0.05) - 0.46);
          const cr = Math.hypot(cx, cz);
          if (cr > maxCartR && cr > 1e-4) {
            const k = maxCartR / cr;
            state.x = cx * k - fx * gDist;
            state.z = cz * k - fz * gDist;
          }
        }
        const pr = Math.hypot(state.x, state.z);
        if (pr > stageMaxPlayerR && pr > 1e-4) {
          const k = stageMaxPlayerR / pr;
          state.x *= k;
          state.z *= k;
        }
      };

      let floorY = 0;
      let swSoftPass = null;
      const _pbContactApi = (window.HKRuntime && window.HKRuntime.physicsBridge) || null;
      const _pbContactStep = (_pbContactApi && typeof _pbContactApi.stepPlayerContacts === 'function')
        ? _pbContactApi.stepPlayerContacts.bind(_pbContactApi)
        : null;

      const applyFixedMove = (fdt) => {
        const folMulNow = state._foliageMoveMult != null ? state._foliageMoveMult : 1.0;
        const spdNow = (isSprinting ? FP_K.runSpeed : FP_K.walkSpeed) * (state.crouch ? FP_K.crouchMul : 1.0) * folMulNow;
        const vxNow = moving ? moveDirX * spdNow : 0;
        const vzNow = moving ? moveDirZ * spdNow : 0;
        const dxNow = vxNow * fdt, dzNow = vzNow * fdt;
        const playerHeight = state.crouch ? 0.85 : (FP_K.standEyeH + FP_K.headClearance);

        if (moving && (Math.abs(dxNow) > 1e-7 || Math.abs(dzNow) > 1e-7)) {
          if (_K_KCC && typeof _K_KCC.moveAndSlideKCC === 'function') {
            const irNow = _ensureRootColliderIR(root);
            const kccCols = _collectKccCollidersFromIR(irNow, state.y, playerHeight);
            const kccRes = _K_KCC.moveAndSlideKCC(
              { x: state.x, y: state.y, z: state.z, vy: state.vy || 0, radius: FP_K.radius, height: playerHeight },
              dxNow, dzNow, kccCols,
              { dt: fdt, skinWidth: 0.006, maxSlides: 4, stepHeight: FP_K.stepHeight, maxSlopeDeg: 45 }
            );
            if (kccRes && Number.isFinite(kccRes.x) && Number.isFinite(kccRes.z)) {
              state.x = kccRes.x;
              state.z = kccRes.z;
              if (Number.isFinite(kccRes.floorY) && kccRes.floorY > floorY) floorY = kccRes.floorY;
              if (kccRes.steppedUp && Number.isFinite(kccRes.y) && kccRes.y > state.y) state.y = kccRes.y;
            }
          } else {
            state.x += dxNow;
            state.z += dzNow;
          }
        }
        clampPlayerToStage();

        // Unified player contacts (swing + tabletop + foliage) via HKRuntime.physicsBridge.stepPlayerContacts
        if (_pbContactStep) {
          const stView = {
            x: state.x, y: state.y, z: state.z,
            vx: vxNow, vz: vzNow,
            radius: FP_K.radius,
            height: state.crouch ? 0.85 : FP_K.standEyeH,
            isSprinting,
          };
          const cRes = _pbContactStep(stView, fdt);
          if (cRes) {
            if (cRes.moved && Number.isFinite(cRes.x) && Number.isFinite(cRes.z)) {
              state.x = cRes.x;
              state.z = cRes.z;
            }
            if (Number.isFinite(cRes.floorY) && cRes.floorY > floorY) floorY = cRes.floorY;
            if (cRes.softPassIds) swSoftPass = cRes.softPassIds;
            if (typeof cRes.moveMult === 'number') state._foliageMoveMult = cRes.moveMult;
            if (cRes.swingToasts && cRes.swingToasts.length > 0 && (!state._swingToastT || (wxClock || 0) - state._swingToastT > 1.6)) {
              state._swingToastT = wxClock || 0;
              showToast(cRes.swingToasts[0], 1600);
            }
          } else {
            state._foliageMoveMult = 1.0;
          }
        } else {
          state._foliageMoveMult = 1.0;
        }
        clampPlayerToStage();

        // Exact 3D tilted-OBB / climbable / vehicle-push / ref-wall fine solver
        const fy = resolvePropColliders(root, { moving, dirX: moveDirX, dirZ: moveDirZ, spd: moving ? spdNow : 0, swingSoftPass: swSoftPass });
        if (fy > floorY) floorY = fy;
      };

      if (_fpKccAcc) _fpKccAcc.advance(dt, applyFixedMove);
      else applyFixedMove(dt);

      if (root && root.userData && typeof root.userData.__tabletopExtraTick === 'function') root.userData.__tabletopExtraTick(dt);
      const tSim = root && root.userData && root.userData.__tabletopPhysics;
      if (tSim) tSim.onEventToast = (msg) => showToast(msg, 2200);

      // Update GPU foliage player-position uniform; foliage controller (via stepPlayerContacts) owns cfg/brush/mushroom uniforms
      if (window.HKWeatherUniforms) {
        if (!window.HKWeatherUniforms.uPlayerPos) {
          window.HKWeatherUniforms.uPlayerPos = { value: new T.Vector4(0, 0, 0, 0) };
        }
        window.HKWeatherUniforms.uPlayerPos.value.set(state.x, state.y, state.z, 0.95);
      }

      // Class A: Active ladder climbing (delegated to shared HKRuntime.protocols.stepLadder; Space dismounts!)
      if (state.onLadder && state.onLadder.lad && state.onLadder.root && window.HKRuntime && window.HKRuntime.protocols && typeof window.HKRuntime.protocols.stepLadder === 'function') {
        window.HKRuntime.protocols.stepLadder(keys, dt, { state, fp: state, arbiter: window.HKRuntime.inputArbiter });
        state._ladderStepFrame = window.__HIKARI_FRAME_ID || 0;
      } else {
      // Vertical physics (gravity + jump + climbable / heavy-prop landing)
      const prevStY = state.y;
      const prevStGnd = state.onGround;
      state.vy -= FP_K.gravity * dt;
      state.y += state.vy * dt;
      if (state.y <= floorY) {
        state.y = floorY;
        if (state.vy < 0) state.vy = 0; // Never cancel an active upward jump when stepping onto a low sack/curb!
        state.onGround = state.vy <= 0;
      } else if (prevStGnd && state.vy <= 0 && (state.y - floorY) <= 0.28) {
        state.y = floorY;
        state.vy = 0;
        state.onGround = true;
      } else {
        state.onGround = false;
      }
      if (state.stepSmoothY) {
        state.stepSmoothY *= Math.exp(-dt * 14.5);
        if (Math.abs(state.stepSmoothY) < 0.0005) state.stepSmoothY = 0;
      }
      const stStepDy = state.y - prevStY;
      if (state.onGround && prevStGnd && Math.abs(stStepDy) >= 0.025 && Math.abs(stStepDy) <= 0.48) {
        const absorb = stStepDy > 0 ? 0.84 : 0.86;
        state.stepSmoothY = Math.max(-0.46, Math.min(0.46, (state.stepSmoothY || 0) - stStepDy * absorb));
      } else if (!state.onGround && state.vy > 0.5) {
        state.stepSmoothY = 0;
      }
      }

      // Smooth crouch eye height + walk bob
      const targetEye = state.crouch ? FP_K.eyeCrouch : FP_K.eyeStand;
      state.eyeH += (targetEye - state.eyeH) * Math.min(1, dt * FP_K.eyeLerp);
      if (moving && state.onGround) {
        state.bobPhase += dt * FP_K.bobFreq * (keys.ShiftLeft || keys.ShiftRight ? 1.3 : 1.0);
      }
      const bobY = (moving && state.onGround) ? Math.sin(state.bobPhase) * (state.crouch ? FP_K.bobAmpCrouch : FP_K.bobAmp) : 0;

      fpCamera.position.set(state.x, state.y + state.eyeH + (state.stepSmoothY || 0) + bobY, state.z);
      fpCamera.rotation.order = 'YXZ';
      fpCamera.rotation.y = state.yaw;
      fpCamera.rotation.x = state.pitch;
      fpCamera.rotation.z = 0;
      fpCamera.updateMatrixWorld(true);

      // Tick held/world/home fpPickables (world-space dry-powder particles & thrown gravity/bounce!)
      const tickedItems = new Set();
      if (state.heldPickable && typeof state.heldPickable.item.onTick === 'function') {
        state.heldPickable.item.onTick(state.heldPickable.item, dt, fpCamera);
        tickedItems.add(state.heldPickable.item);
      }
      for (let wi = 0; wi < state.worldPickables.length; wi++) {
        const wp = state.worldPickables[wi];
        if (typeof wp.item.onTick === 'function' && !tickedItems.has(wp.item)) {
          wp.item.onTick(wp.item, dt, fpCamera);
          tickedItems.add(wp.item);
        }
        if (wp.thrown) {
          const isTall = (wp.item.halfH || 0) > 0.08;
          const restY = isTall ? (wp.item.radius || 0.058) : 0.004;
          wp.vel.y -= 9.8 * dt;
          wp.pos.addScaledVector(wp.vel, dt);
          wp.item.mesh.rotation.x += wp.rotVel.x * dt;
          wp.item.mesh.rotation.y += wp.rotVel.y * dt;
          wp.item.mesh.rotation.z += wp.rotVel.z * dt;
          if (wp.pos.y <= restY) {
            wp.pos.y = restY;
            if (Math.abs(wp.vel.y) > 0.45) {
              wp.vel.y = -wp.vel.y * 0.28;
              wp.vel.x *= 0.62;
              wp.vel.z *= 0.62;
              wp.rotVel.multiplyScalar(0.55);
            } else {
              wp.vel.set(0, 0, 0);
              wp.rotVel.set(0, 0, 0);
              wp.thrown = false;
              if (isTall) {
                // Thrown cylindrical/tall items settle naturally lying on their side!
                wp.item.mesh.rotation.set(Math.PI * 0.5, wp.item.mesh.rotation.y, 0);
              } else {
                wp.item.mesh.rotation.set(0, wp.item.mesh.rotation.y, 0);
              }
            }
          }
          wp.item.mesh.position.copy(wp.pos);
        }
      }
      if (root && root.userData && Array.isArray(root.userData.fpPickables)) {
        for (let pi = 0; pi < root.userData.fpPickables.length; pi++) {
          const pItem = root.userData.fpPickables[pi];
          if (pItem && typeof pItem.onTick === 'function' && !tickedItems.has(pItem)) {
            pItem.onTick(pItem, dt, fpCamera);
          }
        }
      }

      // Tick real tethered payphone handset (dynamic cord + auto-dangle beyond maxCordLength!)
      if (state.heldTether) {
        const { tether } = state.heldTether;
        const handW = new T.Vector3();
        heldSlot.getWorldPosition(handW);
        const anchorW = tether.getAnchorWorldPos(new T.Vector3());
        if (handW.distanceTo(anchorW) > (tether.maxCordLength || (window.HKProps && window.HKProps.INTERACT_REACH) || 1.65)) {
          const overMsg = tether.overstretchToast || `⚠️ 连接线已拉到尽头，「${tether.label || '听筒'}」脱手垂挂在机座旁！`;
          releaseHeldTether(false);
          showToast(overMsg, 2200);
        } else {
          tether.updatePlayerHandWorld(handW, state.yaw, state.pitch);
        }
      }

      if (state.useAnim) {
        const ua = state.useAnim;
        ua.t += dt;
        const p = Math.min(1, ua.t / ua.dur);
        const h = ua.h;

        if (ua.kind === 'drink' || ua.kind === 'thermos') {
          // 0..0.28 raise to mouth, 0.28..0.72 tilt & gulp x2, 0.72..1.0 lower back to right hand
          let lift = 0;
          if (p < 0.28) lift = p / 0.28;
          else if (p < 0.72) lift = 1;
          else lift = (1 - p) / 0.28;
          const ease = lift * lift * (3 - 2 * lift);
          const gulp = (p >= 0.28 && p <= 0.72) ? Math.sin(((p - 0.28) / 0.44) * Math.PI * 4) * 0.025 : 0;

          heldSlot.position.set(
            0.28 - ease * 0.23,
            -0.22 + ease * 0.15 + gulp,
            -0.46 + ease * 0.14
          );
          heldSlot.rotation.set(ease * 0.92 + gulp * 2.0, 0, ease * 0.38);

          // At midpoint (p >= 0.55), turn bottle into empty bottle (keeps in hand for manual G discard!)
          if (!ua.appliedMid && p >= 0.55) {
            ua.appliedMid = true;
            const res = h.tSim.useBody(h.body, true);
            const wp = new T.Vector3();
            heldSlot.getWorldPosition(wp);
            const inv = new T.Matrix4().copy(h.tSim.root.matrixWorld).invert();
            h.tSim.fx.spawn(ua.kind === 'thermos' ? 'steam' : 'fizz', wp.applyMatrix4(inv), h.body.fxColor, 14);
            showToast((res && res.msg) || '已饮用', 2400);
          }
          if (p >= 1) {
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        } else if (ua.kind === 'eat') {
          // 1:1 FULL SCALE (NO shrinking!): bring to mouth, 2 visible chomp bobs + crumbs, then lower empty vessel or finish!
          const bring = p < 0.24 ? (p / 0.24) : (p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1);
          const ease = bring * bring * (3 - 2 * bring);
          const chomp = (p >= 0.24 && p <= 0.82) ? Math.abs(Math.sin(((p - 0.24) / 0.58) * Math.PI * 2)) : 0;

          heldSlot.position.set(
            0.28 - ease * 0.25,
            -0.22 + ease * 0.11 - chomp * 0.045,
            -0.46 + ease * 0.14 + chomp * 0.04
          );
          heldSlot.rotation.set(ease * 0.36 + chomp * 0.26, ease * 0.18, ease * 0.14);

          if (!ua.appliedMid && p >= 0.55) {
            ua.appliedMid = true;
            const wp = new T.Vector3();
            heldSlot.getWorldPosition(wp);
            const inv = new T.Matrix4().copy(h.tSim.root.matrixWorld).invert();
            const fxKind = h.body.family === 'frozenTreats' ? 'frost' : (h.body.family === 'produceItems' ? 'juice' : 'crumb');
            h.tSim.fx.spawn(fxKind, wp.applyMatrix4(inv), h.body.fxColor, 16);
            if (h.body.variant === 'pudding' || h.body.variant === 'shortcake' || h.body.variant === 'popsicle') {
              const res = h.tSim.useBody(h.body, true);
              ua.finishedEarly = res;
            }
          }
          if (p >= 1) {
            const res = ua.finishedEarly || h.tSim.useBody(h.body, true);
            if (res && res.becameEmpty) {
              state.useAnim = null;
              heldSlot.position.set(0.28, -0.22, -0.46);
              heldSlot.rotation.set(0, 0, 0);
              showToast(res.msg, 2400);
            } else {
              heldSlot.remove(h.pivot);
              if (state.heldItem === h) state.heldItem = null;
              state.useAnim = null;
              heldSlot.position.set(0.28, -0.22, -0.46);
              heldSlot.rotation.set(0, 0, 0);
              showToast((res && res.msg) || '已吃完！', 2000);
            }
          }
        } else if (ua.kind === 'swing') {
          // Crisp FPS melee weapon slash: quick wind-up (0..0.22) -> snappy diagonal strike (0.22..0.55) -> recover (0.55..1.0)
          if (p < 0.22) {
            const k = p / 0.22;
            const e = k * k;
            heldSlot.position.set(0.28 + e * 0.14, -0.22 + e * 0.12, -0.46 + e * 0.08);
            heldSlot.rotation.set(e * 0.35, -e * 0.45, -e * 0.42);
          } else if (p < 0.55) {
            const k = (p - 0.22) / 0.33;
            const e = 1 - Math.pow(1 - k, 3);
            heldSlot.position.set(0.42 - e * 0.58, -0.10 - e * 0.14, -0.38 - Math.sin(k * Math.PI) * 0.18);
            heldSlot.rotation.set(0.35 - e * 0.85, -0.45 + e * 1.45, -0.42 + e * 1.35);
          } else {
            const k = (p - 0.55) / 0.45;
            const e = 1 - Math.pow(1 - k, 2);
            heldSlot.position.set(-0.16 + e * 0.44, -0.24 + e * 0.02, -0.38 - e * 0.08);
            heldSlot.rotation.set(-0.50 + e * 0.50, 1.00 - e * 1.00, 0.93 - e * 0.93);
          }
          if (!ua.appliedMid && p >= 0.36) {
            ua.appliedMid = true;
            const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
            const wp = new T.Vector3();
            let hitCount = 0, lastHitLabel = '';
            const bodiesSnap = h.tSim.bodies.slice();
            for (let bi = 0; bi < bodiesSnap.length; bi++) {
              const tgt = bodiesSnap[bi];
              if (tgt.shattered || tgt.seatedOnBin || tgt.inContainer) continue;
              tgt.pivot.getWorldPosition(wp);
              const dx = wp.x - state.x, dz = wp.z - state.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 2.05 || dist < 0.05) continue;
              const dot = (dx * fwdX + dz * fwdZ) / dist;
              if (dot > 0.48) {
                h.tSim.pushBody(tgt, fwdX, fwdZ, 2.85);
                hitCount++;
                lastHitLabel = tgt.label;
                h.tSim.fx.spawn('dust', tgt.pos.clone(), 0xe8e0cc, 10);
              }
            }
            if (hitCount > 0) {
              showToast(`💥 挥动「${h.body.origLabel}」击中了「${lastHitLabel}」！`, 1600);
            }
          }
          if (p >= 1) {
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        } else if (ua.kind === 'extinguisher') {
          const sq = Math.sin(p * Math.PI);
          const jitter = Math.sin(ua.t * 48) * 0.004 * sq;
          heldSlot.position.set(0.24 - sq * 0.04 + jitter, -0.22 + sq * 0.04, -0.46 + sq * 0.03);
          heldSlot.rotation.set(0.06 * sq, -0.08 * sq, -0.05 * sq);
          const lp = h.body.mesh && h.body.mesh.userData && h.body.mesh.userData.__extLeverPivot;
          if (lp) lp.rotation.z = -0.26 * sq;
          if (p >= 0.08 && p <= 0.88 && h.body.mesh && h.body.mesh.userData && typeof h.body.mesh.userData.__extEmitPowder === 'function') {
            const nt = h.body.mesh.userData.__extNozzleTip;
            const origW = new T.Vector3();
            if (nt) nt.getWorldPosition(origW);
            else heldSlot.getWorldPosition(origW);
            const dirW = new T.Vector3(0, -0.04, -1).applyQuaternion(fpCamera.quaternion).normalize();
            h.body.mesh.userData.__extEmitPowder(origW, dirW, dt);
          }
          // Real physical dry-powder jet blast impulse on light/medium rigid bodies ahead!
          if (!ua.appliedMid && p >= 0.25) {
            ua.appliedMid = true;
            const fwdX = -Math.sin(state.yaw), fwdZ = -Math.cos(state.yaw);
            const wp = new T.Vector3();
            const bodiesSnap = h.tSim.bodies.slice();
            for (let bi = 0; bi < bodiesSnap.length; bi++) {
              const tgt = bodiesSnap[bi];
              if (tgt === h.body || tgt.shattered || tgt.seatedOnBin || tgt.inContainer || tgt.shelvedIn) continue;
              if ((tgt.mass || tgt.meta.mass || 1) > 4.5) continue;
              tgt.pivot.getWorldPosition(wp);
              const dx = wp.x - state.x, dz = wp.z - state.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 2.35 || dist < 0.15) continue;
              const dot = (dx * fwdX + dz * fwdZ) / dist;
              if (dot > 0.60) {
                h.tSim.pushBody(tgt, fwdX, fwdZ, Math.max(0.9, 2.2 - dist * 0.55));
              }
            }
          }
          if (p >= 1) {
            if (lp) lp.rotation.z = 0;
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        } else if (ua.kind === 'sweep') {
          const sw = Math.sin(p * Math.PI * 4) * 0.22;
          heldSlot.position.set(0.26 + sw, -0.26 - Math.abs(sw) * 0.12, -0.50);
          heldSlot.rotation.set(0.35, sw * 1.4, -sw * 1.6);
          if (!ua.appliedMid && p >= 0.45) {
            ua.appliedMid = true;
            const res = h.tSim.useBody(h.body, true);
            const wp = new T.Vector3();
            heldSlot.getWorldPosition(wp);
            const inv = new T.Matrix4().copy(h.tSim.root.matrixWorld).invert();
            h.tSim.fx.spawn('dust', wp.applyMatrix4(inv), h.body.fxColor || 0xe8e2d0, 14);
            showToast((res && res.msg) || '已清扫', 1800);
          }
          if (p >= 1) {
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        } else if (ua.kind === 'splash') {
          const tip = Math.sin(p * Math.PI);
          heldSlot.position.set(0.24 - tip * 0.14, -0.20 + tip * 0.08, -0.48 - tip * 0.12);
          heldSlot.rotation.set(-tip * 0.95, 0, tip * 0.15);
          if (!ua.appliedMid && p >= 0.48) {
            ua.appliedMid = true;
            const res = h.tSim.useBody(h.body, true);
            const wp = new T.Vector3();
            heldSlot.getWorldPosition(wp);
            const inv = new T.Matrix4().copy(h.tSim.root.matrixWorld).invert();
            h.tSim.fx.spawn('fizz', wp.applyMatrix4(inv), 0x8fdcf5, 20);
            showToast((res && res.msg) || '泼出水花！', 1800);
          }
          if (p >= 1) {
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        } else if (ua.kind === 'read' || ua.kind === 'umbrella' || ua.kind === 'foldingChair') {
          const lift = Math.sin(p * Math.PI);
          heldSlot.position.set(0.28 - lift * 0.24, -0.22 + lift * 0.14, -0.46 + lift * 0.10);
          heldSlot.rotation.set(lift * 0.35, -lift * 0.25, 0);
          if (!ua.appliedMid && p >= 0.45) {
            ua.appliedMid = true;
            const res = h.tSim.useBody(h.body, true);
            showToast((res && res.msg) || '已使用', 2000);
          }
          if (p >= 1) {
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        } else {
          // 'weigh' / 'knock': 2 hefting bounces in right hand
          const heft = Math.sin(p * Math.PI * 4) * 0.055 * (1 - p * 0.3);
          heldSlot.position.set(0.28, -0.22 + Math.abs(heft), -0.46);
          heldSlot.rotation.set(heft * 1.4, 0, -heft * 0.8);
          if (!ua.appliedMid && p >= 0.45) {
            ua.appliedMid = true;
            const res = h.tSim.useBody(h.body, true);
            showToast((res && res.msg) || '称重完成', 2200);
          }
          if (p >= 1) {
            state.useAnim = null;
            heldSlot.position.set(0.28, -0.22, -0.46);
            heldSlot.rotation.set(0, 0, 0);
          }
        }
      } else {
        heldSlot.position.set(0.28, -0.22, -0.46);
        heldSlot.rotation.set(0, 0, 0);
      }

      // Update grabbed container (cart push or handBasket carry) -> drives real ContainerPhysics inertia!
      if (state.grabbed && state.grabbed.node) {
        const g = state.grabbed;
        const sinY = Math.sin(state.yaw), cosY = Math.cos(state.yaw);
        _fwd.set(-sinY, 0, -cosY);
        if (g.kind === 'cart') {
          // Place cart directly in front of player (cart front points along +X, so rotate Y by yaw + PI/2)
          const tx = state.x + _fwd.x * 1.08;
          const tz = state.z + _fwd.z * 1.08;
          const prevX = g.node.position.x, prevZ = g.node.position.z;
          g.node.position.x = tx;
          g.node.position.z = tz;
          g.node.rotation.y = state.yaw + Math.PI * 0.5;
          // Spin casters realistically by travelled distance
          const dMove = Math.hypot(tx - prevX, tz - prevZ);
          const wheelsG = g.node.getObjectByName('sc_wheels');
          if (wheelsG && dMove > 1e-4) {
            for (const ch of wheelsG.children) {
              if (ch.isGroup) ch.rotation.z -= dMove / 0.052;
            }
          }
        } else if (g.kind === 'carrier' && g.vSim) {
          const tx = state.x + _fwd.x * (g.vSim.grabDist || 0.56);
          const ty = Math.max(0.28, state.y + state.eyeH - 0.68 + bobY * 1.6);
          const tz = state.z + _fwd.z * (g.vSim.grabDist || 0.56);
          const sway = moving ? Math.sin(state.bobPhase) * 0.08 : 0;
          g.vSim.updateCarried(dt, tx, ty, tz, state.yaw, sway);
        } else if (g.kind === 'vehicle' && g.vSim) {
          const keep = g.vSim.updateSpringPush(dt, state.x, state.z, state.yaw);
          if (!keep) {
            releaseGrabbed(false);
            showToast(`推车受阻已松开「${g.vSim.label}」`, 1300);
          }
        } else {
          // HandBasket carried in front of player with natural walk sway
          g.node.position.set(
            state.x + _fwd.x * 0.62,
            Math.max(0.28, state.y + state.eyeH - 0.68 + bobY * 1.8),
            state.z + _fwd.z * 0.62
          );
          g.node.rotation.y = state.yaw;
          g.node.rotation.z = moving ? Math.sin(state.bobPhase) * 0.09 : 0;
        }
        if (g.sim) g.sim.wake();
      }

      // Layer 2a (04 v7.0): Live cross-island UnifiedContactSolver coupling (vehicle/furniture <-> ground-scattered tabletop bodies)
      if (root && root.userData && root.userData.__vehiclePhysics && root.userData.__tabletopPhysics && window.HKPhysicsKernel && typeof window.HKPhysicsKernel.UnifiedContactSolver === 'function') {
        const vSim = root.userData.__vehiclePhysics;
        const tSim = root.userData.__tabletopPhysics;
        const vSpd = Math.hypot(vSim.vx || 0, vSim.vz || 0);
        if (vSpd > 0.04 && vSim.rollNode && Array.isArray(tSim.bodies) && tSim.bodies.length > 0) {
          if (!root.userData.__hkCrossSolver) {
            root.userData.__hkCrossSolver = new window.HKPhysicsKernel.UnifiedContactSolver({ iterations: 4, slop: 0.0004 });
          }
          const wpV = new T.Vector3();
          vSim.rollNode.getWorldPosition(wpV);
          const vBody = {
            x: wpV.x, z: wpV.z, hx: 0.42, hz: 0.30, yaw: vSim.yaw || 0,
            vx: vSim.vx || 0, vz: vSim.vz || 0, mass: typeof vSim.getTotalMass === 'function' ? vSim.getTotalMass() : (vSim.mass || 12),
            linDamp: 0, layer: window.HKPhysicsKernel.COLLISION_LAYER.VEHICLE, mask: window.HKPhysicsKernel.COLLISION_MASK.VEHICLE,
          };
          const loose = [];
          const looseRefs = [];
          for (const b of tSim.bodies) {
            if (!b || b.immovable || b.shattered || b.shelvedIn || b.mountedOn || b.inContainer || b.seatedOnBin) continue;
            if (b.pos && b.pos.y <= 0.35) {
              loose.push({
                x: b.pos.x, z: b.pos.z, hx: (b.meta && b.meta.halfX) || 0.05, hz: (b.meta && b.meta.halfZ) || 0.05,
                yaw: b.yaw || 0, vx: b.vel.x, vz: b.vel.z, mass: b.mass || 0.35, linDamp: 0,
                layer: window.HKPhysicsKernel.COLLISION_LAYER.SMALL_BODY, mask: window.HKPhysicsKernel.COLLISION_MASK.SMALL_BODY,
              });
              looseRefs.push(b);
            }
          }
          if (loose.length > 0) {
            root.userData.__hkCrossSolver.step([vBody, ...loose], [], Math.min(dt, 1 / 60));
            for (let li = 0; li < looseRefs.length; li++) {
              const lb = looseRefs[li], sb = loose[li];
              lb.pos.x = sb.x; lb.pos.z = sb.z;
              lb.vel.x = sb.vx; lb.vel.z = sb.vz;
              if (typeof tSim._syncTransform === 'function') tSim._syncTransform(lb);
            }
          }
        }
      }

      // Update thrown ballistic items with Unified Collider IR Swept CCD (HKPhysicsKernel v1.2: OBB + AABB) & seamlessly catch into ContainerPhysics!
      const _K12 = window.HKPhysicsKernel;
      let _ir = null;
      if (state.thrownItems.length > 0 && _K12 && root && root.userData && Array.isArray(root.userData.colliders)) {
        if (!root.userData.colliderIR || root.userData.colliderIR.count !== root.userData.colliders.length) {
          root.userData.colliderIR = _K12.compileColliderIR(root);
        }
        _ir = _K12.refreshColliderIRWorldBounds(root.userData.colliderIR);
      }
      for (let i = state.thrownItems.length - 1; i >= 0; i--) {
        const th = state.thrownItems[i];
        th.life += dt;
        th.vel.y -= 9.81 * dt;
        const _dx = th.vel.x * dt, _dy = th.vel.y * dt, _dz = th.vel.z * dt;
        if (_ir && _ir.count > 0 && (_dx * _dx + _dy * _dy + _dz * _dz) > 1e-6) {
          const _rad = (th.body && th.body.meta && th.body.meta.radius) ? th.body.meta.radius : 0.04;
          const _p0 = { x: th.pos.x, y: th.pos.y, z: th.pos.z };
          const _p1 = { x: th.pos.x + _dx, y: th.pos.y + _dy, z: th.pos.z + _dz };
          let _bestT = 1.0, _hit = null;
          for (let bi = 0; bi < _ir.count; bi++) {
            const flags = _ir.meta[bi * 4 + 3];
            const kindCode = _ir.meta[bi * 4 + 1];
            if ((flags & 1) || (flags & 4) || kindCode === 4) continue; // skip dynamic bodies, disabled, triggers
            const sh = _ir.meta[bi * 4];
            if (sh === 0 && typeof _K12.sweepSphereOBB3D === 'function') {
              const node = _ir.attachNodes[bi];
              const e = node && node.matrixWorld && node.matrixWorld.elements;
              if (e) {
                const off = bi * 9;
                const lx = _ir.data[off], ly = _ir.data[off + 1], lz = _ir.data[off + 2];
                const oc = {
                  x: e[0] * lx + e[4] * ly + e[8] * lz + e[12],
                  y: e[1] * lx + e[5] * ly + e[9] * lz + e[13],
                  z: e[2] * lx + e[6] * ly + e[10] * lz + e[14],
                };
                const oh = { x: _ir.data[off + 3], y: _ir.data[off + 4], z: _ir.data[off + 5] };
                const yaw = Math.atan2(e[8], e[0]);
                const _swO = _K12.sweepSphereOBB3D(_p0, _p1, _rad, oc, oh, yaw);
                if (_swO && _swO.t < _bestT) {
                  _bestT = _swO.t;
                  _hit = { hit: true, t: _swO.t, nx: _swO.nx, ny: _swO.ny, nz: _swO.nz };
                }
                continue;
              }
            }
            const woff = bi * 6;
            const _sw = _K12.sweepSphereAABB3D(
              th.pos.x, th.pos.y, th.pos.z, _dx, _dy, _dz, _rad,
              _ir.worldBounds[woff], _ir.worldBounds[woff + 1],
              _ir.worldBounds[woff + 2], _ir.worldBounds[woff + 3],
              _ir.worldBounds[woff + 4], _ir.worldBounds[woff + 5]
            );
            if (_sw && _sw.hit && _sw.t < _bestT) {
              _bestT = _sw.t;
              _hit = _sw;
            }
          }
          if (_hit) {
            const _safeT = Math.max(0, _hit.t - 0.002);
            th.pos.x += _dx * _safeT + _hit.nx * 0.002;
            th.pos.y += _dy * _safeT + _hit.ny * 0.002;
            th.pos.z += _dz * _safeT + _hit.nz * 0.002;
            const _vn = th.vel.x * _hit.nx + th.vel.y * _hit.ny + th.vel.z * _hit.nz;
            if (_vn < 0) {
              const _e = 0.28;
              th.vel.x -= (1 + _e) * _vn * _hit.nx;
              th.vel.y -= (1 + _e) * _vn * _hit.ny;
              th.vel.z -= (1 + _e) * _vn * _hit.nz;
              th.vel.multiplyScalar(0.82);
            }
          } else {
            th.pos.addScaledVector(th.vel, dt);
          }
        } else {
          th.pos.addScaledVector(th.vel, dt);
        }
        th.pivot.position.copy(th.pos);
        th.pivot.rotation.x += th.rotVel.x * dt;
        th.pivot.rotation.y += th.rotVel.y * dt;
        th.pivot.rotation.z += th.rotVel.z * dt;

        // Check if thrown item entered the container's open cavity (NEVER catch into an overturned cart!)
        let caught = false;
        const thRoot = th.sim && (th.sim.root || (studio.getRoot ? studio.getRoot() : null));
        const thVSim = thRoot && thRoot.userData && thRoot.userData.__vehiclePhysics;
        const cartCanCatch = !(thVSim && (thVSim.tipped || Math.abs(thVSim.tilt) > 0.35));
        const cartHasSpace = !(th.sim && th.sim.maxCapacity && Array.isArray(th.sim.bodies) && th.sim.bodies.length >= th.sim.maxCapacity);
        if (th.sim && th.sim.fillGroup && cartCanCatch && cartHasSpace) {
          th.sim.fillGroup.updateMatrixWorld(true);
          _invFill.copy(th.sim.fillGroup.matrixWorld).invert();
          _tmpLocalPos.copy(th.pos).applyMatrix4(_invFill);
          const sp = th.sim.spec;
          const bnd = sp.boundsAtY(Math.max(sp.minY, _tmpLocalPos.y));
          if (
            _tmpLocalPos.x >= bnd.minX - 0.04 && _tmpLocalPos.x <= bnd.maxX + 0.04 &&
            _tmpLocalPos.z >= bnd.minZ - 0.04 && _tmpLocalPos.z <= bnd.maxZ + 0.04 &&
            _tmpLocalPos.y <= sp.maxY + 0.08 && _tmpLocalPos.y >= sp.minY - 0.04
          ) {
            scene.remove(th.pivot);
            th.sim.fillGroup.add(th.pivot);
            th.body.pos.copy(_tmpLocalPos);
            _tmpLocalVel.copy(th.vel).applyQuaternion(th.sim._invQuat);
            th.body.vel.copy(_tmpLocalVel);
            th.body.supported = false;
            th.body.onFloor = false;
            th.sim.bodies.push(th.body);
            th.sim.wake();
            state.thrownItems.splice(i, 1);
            caught = true;
          }
        }
        if (!caught && th.pos.y <= th.body.meta.radius) {
          th.pos.y = th.body.meta.radius;
          th.vel.y = -th.vel.y * 0.25;
          th.vel.x *= 0.65;
          th.vel.z *= 0.65;
          th.rotVel.multiplyScalar(0.5);
          if (th.vel.lengthSq() < 0.005 || th.life > 4.0) {
            th.pivot.position.y = th.body.meta.radius;
            state.thrownItems.splice(i, 1);
          }
        }
      }

      // Update crosshair prompt + live ghost/red-box placement preview at 12 Hz
      state._rayAccum += dt;
      if (state._rayAccum >= 0.08) {
        state._rayAccum = 0;
        if (state.heldItem && state.heldItem.tSim && state.heldItem.body) {
          const prevPlan = resolveStudioHeldPlacement(state.heldItem);
          placementPreview.updateFromPlan(prevPlan, state.heldItem);
        } else {
          placementPreview.hide();
        }
        const act = findBestAction(root);
        state.currentAction = act;
        if (act && act.label) {
          fpPrompt.textContent = act.label;
          fpPrompt.style.display = 'block';
        } else {
          fpPrompt.style.display = 'none';
        }
      }
    }

    // 8) v4.1 Right-Panel Physics Parameter Telemetry Card (auto-synced for all dynamic/anchored physics scenes!)
    let _lastPhysCardRoot = null;
    function syncPhysicsSpecCard() {
      const root = studio.getRoot ? studio.getRoot() : null;
      if (root === _lastPhysCardRoot) return;
      _lastPhysCardRoot = root;
      let card = document.getElementById('hkPhysicsSpecCard');
      const sim = root && root.userData && root.userData.__tabletopPhysics;
      if (!sim || !Array.isArray(sim.bodies) || sim.bodies.length === 0) {
        if (card) card.style.display = 'none';
        return;
      }
      if (!card) {
        card = document.createElement('div');
        card.id = 'hkPhysicsSpecCard';
        card.style.cssText = 'margin:8px 0 6px;padding:7px 8px;border-radius:8px;background:rgba(45,66,52,0.06);border:1px solid rgba(45,66,52,0.16);font-size:11px;line-height:1.45;color:inherit;';
        const colInfo = document.getElementById('colliderInfo');
        const anchor = (colInfo && colInfo.parentElement) || document.getElementById('elInfo');
        if (anchor && anchor.parentElement) {
          anchor.parentElement.insertBefore(card, anchor.nextSibling);
        } else {
          return;
        }
      }
      card.style.display = 'block';
      const groups = [];
      const byKey = new Map();
      const allBodies = sim.allOriginalBodies && sim.allOriginalBodies.length ? sim.allOriginalBodies : sim.bodies;
      for (const b of allBodies) {
        const key = `${b.variant || b.id}|${b.label}`;
        if (byKey.has(key)) {
          byKey.get(key).list.push(b);
        } else {
          const item = { b, list: [b], key };
          byKey.set(key, item);
          groups.push(item);
        }
      }
      card.innerHTML = '';
      const hdr = document.createElement('div');
      hdr.style.cssText = 'font-weight:700;margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;';
      hdr.innerHTML = `<span>⚖️ 物理参数调节（${allBodies.length} 件）</span><span style="opacity:.75;font-weight:500;">g = 9.81 m/s²</span>`;
      card.appendChild(hdr);

      const fmtM = (m) => `${Number(m).toFixed(m < 1 ? 2 : 1)} kg`;

      // Compact dropdown selector so the right sidebar stays clean & short!
      const sel = document.createElement('select');
      sel.id = 'hkPhysBodySelect';
      sel.style.cssText = 'width:100%;padding:4px 6px;font-size:11px;border-radius:6px;border:1px solid rgba(45,66,52,0.28);background:rgba(255,255,255,0.85);color:inherit;margin-bottom:6px;cursor:pointer;';
      // Prefer showing containers with presets first in the dropdown
      groups.sort((a, b) => ((b.b.massPresets ? 1 : 0) - (a.b.massPresets ? 1 : 0)) || (b.b.mass - a.b.mass));
      const optEls = groups.map((g, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        const cntBadge = g.list.length > 1 ? ` ×${g.list.length}` : '';
        opt.textContent = `${g.b.label}${cntBadge} — ${g.b.immovable ? '锚定(∞)' : fmtM(g.b.mass)}`;
        sel.appendChild(opt);
        return opt;
      });
      card.appendChild(sel);

      const detailBox = document.createElement('div');
      detailBox.id = 'hkPhysDetailBox';
      card.appendChild(detailBox);

      const renderSelected = (idx) => {
        const g = groups[idx] || groups[0];
        if (!g) return;
        const { b, list } = g;
        detailBox.innerHTML = '';

        const row1 = document.createElement('div');
        row1.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:3px;';
        const shapeSp = document.createElement('span');
        shapeSp.innerHTML = `<span style="opacity:.75;">形状:</span> <b>${b.colliderLabel}</b>`;
        const massCtrl = document.createElement('span');
        massCtrl.style.cssText = 'display:inline-flex;align-items:center;gap:4px;white-space:nowrap;';
        const massVal = document.createElement('b');
        massVal.id = 'hkPhysMassVal';
        massVal.textContent = b.immovable ? '锚定(∞)' : fmtM(b.mass);
        if (b.immovable) massVal.style.color = '#b44';

        const applyMass = (newM, tagTxt) => {
          const clamped = Math.max(0.05, Math.min(300, Math.round(newM * 100) / 100));
          list.forEach((it) => { it.mass = clamped; });
          massVal.textContent = fmtM(clamped);
          const cntBadge = list.length > 1 ? ` ×${list.length}` : '';
          if (optEls[idx]) optEls[idx].textContent = `${b.label}${cntBadge} — ${fmtM(clamped)}`;
          if (tagTxt) showToast(`⚖️ 「${b.label}」质量已切为 ${tagTxt}（${fmtM(clamped)}）`, 1400);
        };

        if (!b.immovable) {
          const btnStyle = 'padding:0 5px;font-size:11px;line-height:17px;border-radius:4px;border:1px solid rgba(45,66,52,0.28);background:rgba(255,255,255,0.75);cursor:pointer;color:inherit;';
          const stepFor = (m) => (m >= 20 ? 10 : (m >= 5 ? 2 : (m >= 1 ? 0.5 : 0.1)));
          const btnMinus = document.createElement('button');
          btnMinus.type = 'button'; btnMinus.textContent = '−'; btnMinus.style.cssText = btnStyle;
          btnMinus.onclick = () => { btnMinus.blur(); applyMass(b.mass - stepFor(b.mass)); };
          const btnPlus = document.createElement('button');
          btnPlus.type = 'button'; btnPlus.textContent = '+'; btnPlus.style.cssText = btnStyle;
          btnPlus.onclick = () => { btnPlus.blur(); applyMass(b.mass + stepFor(b.mass)); };
          massCtrl.appendChild(btnMinus);
          massCtrl.appendChild(massVal);
          massCtrl.appendChild(btnPlus);
        } else {
          massCtrl.appendChild(massVal);
        }
        row1.appendChild(shapeSp);
        row1.appendChild(massCtrl);
        detailBox.appendChild(row1);

        const fricTxt = b.immovable
          ? '固定不动'
          : (b.muRoll != null ? `滑 ${Number(b.muSlide).toFixed(2)} / 滚 ${Number(b.muRoll).toFixed(2)}` : `滑 ${Number(b.muSlide).toFixed(2)} / 禁滚`);
        const note = b.physicsNote || (b.canPickup ? 'E拾取 · G抛掷' : 'Q推动/推倒');
        const row2 = document.createElement('div');
        row2.style.cssText = 'display:flex;justify-content:space-between;gap:4px;opacity:.82;font-size:10.5px;';
        row2.innerHTML = `<span>μ: ${fricTxt}</span><span>${note}</span>`;
        detailBox.appendChild(row2);

        if (Array.isArray(b.massPresets) && b.massPresets.length > 0) {
          const presetBar = document.createElement('div');
          presetBar.style.cssText = 'display:flex;gap:4px;margin-top:5px;flex-wrap:wrap;';
          const pills = [];
          const refreshPills = () => {
            pills.forEach(({ el, m }) => {
              const active = Math.abs(b.mass - m) < 0.05;
              el.style.background = active ? '#2d5a3d' : 'rgba(255,255,255,0.78)';
              el.style.color = active ? '#fff' : 'inherit';
              el.style.borderColor = active ? '#2d5a3d' : 'rgba(45,66,52,0.26)';
            });
          };
          b.massPresets.forEach((p) => {
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.textContent = `${p.label} ${p.mass}kg`;
            pill.style.cssText = 'padding:2px 7px;font-size:10.5px;border-radius:10px;border:1px solid rgba(45,66,52,0.26);cursor:pointer;';
            pill.onclick = () => {
              pill.blur();
              applyMass(p.mass, p.label);
              refreshPills();
            };
            pills.push({ el: pill, m: p.mass });
            presetBar.appendChild(pill);
          });
          refreshPills();
          detailBox.appendChild(presetBar);
        }
      };

      sel.onchange = () => { sel.blur(); renderSelected(Number(sel.value) || 0); };
      renderSelected(0);
    }
    setInterval(syncPhysicsSpecCard, 250);
    setTimeout(syncPhysicsSpecCard, 120);

    window.__hkFP = {
      get active() { return state.active; },
      fpCamera,
      state,
      toggle,
      update,
      triggerInteract,
      triggerPush,
      triggerUse,
      tossHeldItem,
      getKccConstants: () => ({ walkSpeed: FP_K.walkSpeed, runSpeed: FP_K.runSpeed, standEyeH: FP_K.standEyeH, stepHeight: FP_K.stepHeight }),
      kccConstants: () => ({ walkSpeed: FP_K.walkSpeed, runSpeed: FP_K.runSpeed, standEyeH: FP_K.standEyeH, stepHeight: FP_K.stepHeight }),
    };
  }

  // Defer until studio shell exposes window.__hkStudio
  if (window.__hkStudio) initFPMode();
  else window.addEventListener('DOMContentLoaded', () => setTimeout(initFPMode, 0));
})();
