// ============================================================================
// core/wildlife/species/aquatic.js — 水生鱼螈包（北岸溪鱼群 / 锦鲤 / 溶洞蝾螈 / 地下暗河鱼）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/aquatic.js');
    return;
  }

  W.registerPack('aquatic', function init_aquatic(ctx, kit) {
  const {
    T, THREE, RoundedBoxGeometry, TAU, UP, V, V2, clamp, mix, smooth01, rand, gradMap,
    HK, HKAnimalCtx, HKSceneMap,
    sphere, smoothStone, highResSphere, lineInk, addHitSphere,
    toon, makeCanvasTex, smin, sdCapsule, sdEllipsoid, buildSurfaceNetGeo,
    createFeatheredWing, createArticulatedBeak, createAvianSecondaryRig,
    createSkinnedLoftBody, createSculptedHeadGeo, createCuppedEarGeo, createTaperedWhiskerGeo,
    createSkinnedLimb, createSkinnedTail, buildAnimeEye, buildAnimatedMouth, createSecondaryMotionRig,
    group, mesh, outline, ellipsoid, box, rounded, torus, cylinder, curve, line,
    shapeGeometry, surface, arbitraryGeometry, organicOutline,
    M, EM, EP, WB, catPinkMat, wireMatCache,
    rotateYawSmooth, axisOfEntity, registerDynamicCollider, isPointOccupied,
    pickFreeWaypoint, pickRoamPoint, ROAM,
    CAT_IDX, RABBIT_IDX, catDesync, rabbitDesync, duckDesync, bfDesync, dfDesync, batDesync,
    steerAndResolveMove, sampleHutchRampY,
    isHarshWeather, isShelterEnv, createDeparture
  } = kit;
    const scene = ctx.scene;
    const EnvState = ctx.EnvState;
    const WorldState = ctx.WorldState;
    const animators = ctx.animators;
    const StudioVFX = ctx.StudioVFX;
    const showToast = ctx.showToast;
    const water = ctx.water;
    const wireCurve = ctx.wireCurve;
    const groundYAt = ctx.groundYAt;
    const pondDepthAt = ctx.pondDepthAt;
    const reedPerches = ctx.reedPerches;
    const dynamicAgents = ctx.dynamicAgents;
    const globalNightK = ctx.globalNightK;

/* ========== src/animals/fish.js ========== */
/* ============================================================================
 * shaeed/animals/fish.js —— 鱼工厂 + 鱼群控制器 + 河鱼（行波脊柱/半透纱鳍）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L11364–L11677（314 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","poolY","scene","EnvState","WorldState","animators","StudioVFX","showToast"], 'fish.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
// 可变标量按次读取：poolY（装载期快照会读到旧值）
var __fish_exports = (function (ctx, scene, EnvState, WorldState, animators, StudioVFX, showToast) {
  function createFish(parent, cfg) {
    const sc = cfg.scale || 1.0;
    const fRoot = group(parent, 0, 0, 0);
    fRoot.scale.setScalar(sc);
    const bodyRoot = group(fRoot, 0, 0, 0);

    // 1. 256×256 手绘鱼鳞与花纹贴图（v=0 尾柄 -> v=1 吻尖，u=0/1 背脊，u=0.5 鱼腹）
    const fishTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = cfg.bellyHex || '#f4efe6'; ctx.fillRect(0, 0, w, h);
      const drawBack = (x0, x1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, cfg.backHex || '#4e786e'); g.addColorStop(0.75, cfg.midHex || '#7ea494'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
      };
      drawBack(0, w * 0.36); drawBack(w, w * 0.64);
      // 柔和半圆鱼鳞暗纹
      ctx.strokeStyle = cfg.scaleRgba || 'rgba(40,60,55,0.14)'; ctx.lineWidth = 2;
      for (let y = 26; y < h - 22; y += 16) {
        const off = (Math.floor(y / 16) % 2) * 10;
        for (let x = off; x < w; x += 20) {
          ctx.beginPath(); ctx.arc(x, y, 8, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
        }
      }
      // 锦鲤专属朱红/墨黑斑块（Kohaku / Sanke）
      if (cfg.patches) {
        for (const [cx, cy, rx, ry, col] of cfg.patches) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.ellipse(w * cx, h * cy, w * rx, h * ry, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 发光盲鱼专属荧光脊线
      if (cfg.isGlow) {
        const gl = ctx.createLinearGradient(0, 0, w * 0.18, 0);
        gl.addColorStop(0, '#e6fffb'); gl.addColorStop(1, 'rgba(140,255,240,0)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, w * 0.18, h);
        const gl2 = ctx.createLinearGradient(w, 0, w * 0.82, 0);
        gl2.addColorStop(0, '#e6fffb'); gl2.addColorStop(1, 'rgba(140,255,240,0)');
        ctx.fillStyle = gl2; ctx.fillRect(w * 0.82, 0, w * 0.18, h);
      }
    });
    const bodyMat = cfg.isGlow
      ? new T.MeshStandardMaterial({
          map: fishTex, color: 0x4f8388, roughness: 0.46, metalness: 0.02,
          emissive: new T.Color(0x66f7e4), emissiveIntensity: 0.0,
          transparent: true, opacity: 0.90,
        })
      : (fishTex ? toon(0xffffff, { map: fishTex }) : toon(cfg.backInt || 0xeb7838)).clone();
    if (!cfg.isGlow) {
      // 夜间水下环境散射微亮：极弱自发光让背脊可读，但绝不把普通鱼变成发光体
      bodyMat.emissive.setHex(cfg.hasBarbels ? 0x7a4a1e : 0x2b6270);
      bodyMat.emissiveIntensity = 0.0;
    }

    // 2. 34×22 流线梭形 5 骨行波放样（严格从 -Z 尾柄 -> +Z 吻尖，彻底杜绝倒游！）
    const plump = cfg.plump || 1.0;
    const loft = createSkinnedLoftBody(bodyRoot, bodyMat, [
      { p: [0, 0.000, -0.145], rw: 0.005,          rh: 0.014,          flat: 0.0 },
      { p: [0, 0.000, -0.095], rw: 0.015 * plump,  rh: 0.028 * plump,  flat: 0.0 },
      { p: [0, 0.002, -0.020], rw: 0.036 * plump,  rh: 0.048 * plump,  flat: 0.06 },
      { p: [0, 0.004,  0.052], rw: 0.041 * plump,  rh: 0.050 * plump,  flat: 0.08 },
      { p: [0, 0.002,  0.108], rw: 0.028 * plump,  rh: 0.034 * plump,  flat: 0.04 },
      { p: [0, -0.002, 0.142], rw: 0.010 * plump,  rh: 0.013 * plump,  flat: 0.0 }
    ], 34, 22, 5, V(0, 1, 0), 0.78);
    const [bTail, bPed, bMid, bFront, bHead] = loft.bones;
    const [pTail, pPed, pMid, pFront, pHead] = loft.bonePos;

    // 3. 半透流线纱鳍（分叉尾鳍 + 柔美背鳍 + 左右可划水胸鳍）
    const finMat = cfg.isGlow
      ? new T.MeshStandardMaterial({
          color: 0x5b8f93, roughness: 0.48, metalness: 0.0,
          emissive: new T.Color(0x66f7e4), emissiveIntensity: 0.0,
          transparent: true, opacity: 0.64, side: T.DoubleSide, depthWrite: false,
        })
      : toon(cfg.finInt || 0xf8f1e4, { transparent: true, opacity: 0.84, side: T.DoubleSide });

    // 三类鱼彻底差异化尾鳍（koi_fan 宽圆蝶扇尾 / minnow_fork 锐利深叉燕尾 / glow_veil 飘逸长纱丝尾）
    const tailFinAnchor = group(bTail, 0, -pTail.y, -0.136 - pTail.z);
    const tl = cfg.tailLen || 1.0;
    const tStyle = cfg.tailStyle || (cfg.isGlow ? 'glow_veil' : (cfg.hasBarbels ? 'koi_fan' : 'minnow_fork'));
    const tailShape = new T.Shape();
    if (tStyle === 'koi_fan') {
      // 锦鲤专属：比例克制自然的柔弧锦鲤尾（尾端微圆浅凹，绝不鼓成大爱心！）
      tailShape.moveTo(0, 0.007);
      tailShape.quadraticCurveTo(-0.030 * tl, 0.024 * tl, -0.062 * tl, 0.034 * tl);
      tailShape.quadraticCurveTo(-0.054 * tl, 0.010 * tl, -0.040 * tl, 0);
      tailShape.quadraticCurveTo(-0.054 * tl, -0.010 * tl, -0.062 * tl, -0.034 * tl);
      tailShape.quadraticCurveTo(-0.030 * tl, -0.024 * tl, 0, -0.007);
    } else if (tStyle === 'glow_veil') {
      // 地下荧光盲鱼专属：优雅修长的轻盈双叶纱尾（比白条略长略飘逸，比例协调不夸张）
      tailShape.moveTo(0, 0.006);
      tailShape.quadraticCurveTo(-0.040 * tl, 0.026 * tl, -0.082 * tl, 0.034 * tl);
      tailShape.quadraticCurveTo(-0.056 * tl, 0.006 * tl, -0.044 * tl, 0);
      tailShape.quadraticCurveTo(-0.056 * tl, -0.006 * tl, -0.082 * tl, -0.034 * tl);
      tailShape.quadraticCurveTo(-0.040 * tl, -0.026 * tl, 0, -0.006);
    } else {
      // 溪流白条小鱼专属：小巧锐利的深 V 疾泳叉尾
      tailShape.moveTo(0, 0.006);
      tailShape.lineTo(-0.064 * tl, 0.036 * tl);
      tailShape.lineTo(-0.024 * tl, 0);
      tailShape.lineTo(-0.064 * tl, -0.036 * tl);
      tailShape.lineTo(0, -0.006);
    }
    tailShape.closePath();
    const tGeo = new T.ShapeGeometry(tailShape, 12);
    tGeo.rotateY(-Math.PI * 0.5); // 右手系：rotateY(-PI/2) 才把 -X 映射到 -Z（向后飘展！+PI/2 会反插进身体！）
    mesh(tGeo, finMat, tailFinAnchor, false, false);

    // 差异化背鳍（挂在中躯 bMid）
    const dorsalShape = new T.Shape();
    const fh = cfg.finH || 1.0;
    if (tStyle === 'glow_veil') {
      dorsalShape.moveTo(0.048, 0);
      dorsalShape.bezierCurveTo(0.015, 0.058 * fh, -0.045, 0.064 * fh, -0.105, 0.028 * fh);
      dorsalShape.quadraticCurveTo(-0.068, 0.012, -0.058, 0);
    } else if (tStyle === 'koi_fan') {
      dorsalShape.moveTo(0.056, 0);
      dorsalShape.bezierCurveTo(0.022, 0.052 * fh, -0.036, 0.048 * fh, -0.068, 0.026 * fh);
      dorsalShape.quadraticCurveTo(-0.058, 0.010, -0.064, 0);
    } else {
      dorsalShape.moveTo(0.032, 0);
      dorsalShape.lineTo(-0.010, 0.044 * fh);
      dorsalShape.quadraticCurveTo(-0.028, 0.016, -0.038, 0);
    }
    dorsalShape.closePath();
    const dGeo = new T.ShapeGeometry(dorsalShape, 10);
    dGeo.rotateY(-Math.PI * 0.5);
    const dFin = mesh(dGeo, finMat, bMid, false, false);
    dFin.position.set(0, 0.042 * plump - pMid.y, 0.005 - pMid.z);

    // 左右胸鳍（挂在前躯 bFront，悬停轻扇、冲刺贴身）
    const pecShape = new T.Shape();
    pecShape.moveTo(0, 0);
    pecShape.quadraticCurveTo(0.032, 0.018, 0.068 * (cfg.pecLen || 1.0), -0.012);
    pecShape.quadraticCurveTo(0.035, -0.028, 0, -0.010);
    pecShape.closePath();
    const pecL = group(bFront, -0.034 * plump, -0.016 * plump - pFront.y, 0.048 - pFront.z);
    const pecR = group(bFront,  0.034 * plump, -0.016 * plump - pFront.y, 0.048 - pFront.z);
    const pGeoR = new T.ShapeGeometry(pecShape, 8); pGeoR.rotateX(Math.PI * 0.36);
    const pGeoL = pGeoR.clone(); pGeoL.scale(-1, 1, 1);
    mesh(pGeoL, finMat, pecL, false, false);
    mesh(pGeoR, finMat, pecR, false, false);

    // 4. 表面采样贴表鱼眼（盲鱼不挂大黑眼，仅留浅淡柔光眼点）+ 锦鲤专属胡须
    const headAnc = group(bHead, 0, 0.002 - pHead.y, 0.095 - pHead.z);
    const eSurfX = loft.sampleSurfaceX(0.010, 0.106);
    if (!cfg.isGlow) {
      for (const sx of [-1, 1]) {
        const eye = buildAnimeEye(headAnc, cfg.eyeHex || 0x262018, 0.0058, 0.0062, 0.0062);
        eye.group.position.set(sx * Math.max(0.014, eSurfX - 0.0018), 0.008, 0.011);
        eye.group.rotation.y = sx > 0 ? -0.28 : (Math.PI + 0.28);
      }
    }
    if (cfg.hasBarbels) {
      const barbelMat = toon(cfg.barbelInt || 0xf2c8a0);
      for (const sx of [-1, 1]) {
        const bGeo = createTaperedWhiskerGeo([[sx * 0.009, -0.006, 0.040], [sx * 0.022, -0.014, 0.030], [sx * 0.030, -0.018, 0.014]], 0.0025, 8, 5);
        mesh(bGeo, barbelMat, headAnc, false, false);
      }
    }

    // 5. 5 骨行波游动驱动器（从前到后相位递延 + 振幅递增，绝不僵硬！）
    const updateSwimWave = (phase, amp, isHover) => {
      bFront.rotation.y = Math.sin(phase) * 0.04 * amp;
      bMid.rotation.y   = Math.sin(phase - 0.65) * 0.14 * amp;
      bPed.rotation.y   = Math.sin(phase - 1.30) * 0.26 * amp;
      bTail.rotation.y  = Math.sin(phase - 1.95) * 0.42 * amp;
      tailFinAnchor.rotation.y = Math.sin(phase - 2.45) * 0.34 * amp;
      const pecWave = isHover ? Math.sin(phase * 0.8) * 0.42 : Math.sin(phase) * 0.18;
      pecL.rotation.y =  0.22 + pecWave;
      pecR.rotation.y = -0.22 - pecWave;
    };
    return { fRoot, bodyRoot, updateSwimWave, bodyMat, finMat, cfg };
  }

  // 共享池塘多鱼独立巡游引擎（严格用真实位移向量 atan2(dx, dz) 设定朝向，数学保证 100% 永不倒游！）
  function createFishSchool(entityId, name, centerX, centerZ, rx, rz, baseY, fishCfgs, opts = {}) {
    const members = fishCfgs.map((cfg, idx) => {
      const holder = group(ctx.animalRoot, centerX, baseY, centerZ, idx === 0 ? entityId : `${entityId}_${idx}`);
      const fish = createFish(holder, cfg);
      const initAng = (idx / fishCfgs.length) * TAU + (opts.phaseOff || 0);
      const radK = 0.52 + (idx % 3) * 0.18;
      const ix = centerX + Math.cos(initAng) * rx * radK;
      const iz = centerZ + Math.sin(initAng) * rz * radK;
      holder.position.set(ix, baseY + (cfg.yOff || 0), iz);
      let poolNode = null;
      if (!opts.isUnderground) {
        poolNode = { x: ix, z: iz, y: baseY + (cfg.yOff || 0), r: 0.16 * (cfg.scale || 1.0) };
        (window.__surfaceFishPool = window.__surfaceFishPool || []).push(poolNode);
      }
      return {
        holder, fish, cfg, idx, poolNode,
        st: {
          x: ix, z: iz, yaw: initAng + Math.PI * 0.5,
          tx: ix + 0.5, tz: iz + 0.5,
          y: baseY + (cfg.yOff || 0),
          action: 'cruise_swim', lastAct: '', lastSeq: -1, clipT: 0, timer: 2.4 + idx * 1.1,
          speed: 0.32, swimPh: idx * 2.1, jumpT: -1, jumpH: 0.28, pitch: 0, roll: 0,
          breachCd: 5.5 + idx * 3.1 + Math.random() * 5.0, sepCd: 0,
          flopSide: (idx % 2 === 0 ? 1 : -1), flopCd: 0.35 + idx * 0.42, flopT: -1, flopDir: Math.random() * TAU, flopSplash: false
        }
      };
    });
    const lead = members[0];
    // 发光鱼昼夜渐变（白天自然暗青，夜间清透微光）颜色缓存，避免逐帧 new Color
    const _glowBodyDay = new T.Color(0x4f8388), _glowBodyNight = new T.Color(0xaefcf0);
    const _glowFinDay = new T.Color(0x5b8f93), _glowFinNight = new T.Color(0x9ffff0);
    // 每个鱼群一份脱同步器（种子由池心坐标派生 → 两群不同步；同一群内三只也不会同拍换向）
    const fishDs = HK.Motion.createGroupDesync({ count: members.length, seed: 7.1 + centerX * 3.7 + centerZ * 9.3, gap: 0.60 });
    const pickTarget = (me) => {
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * TAU, r = 0.25 + Math.random() * 0.70;
        const nx = centerX + Math.cos(a) * rx * r, nz = centerZ + Math.sin(a) * rz * r;
        if (Math.hypot(nx - me.st.x, nz - me.st.z) > 0.48) { me.st.tx = nx; me.st.tz = nz; return; }
      }
      me.st.tx = centerX; me.st.tz = centerZ;
    };
    members.forEach(pickTarget);

    const loopActs = opts.loopActions || ['cruise_swim', 'hover_pause'];
    const baseInteract = opts.interactActions || ['burst_dart', 'surface_breach'];
    const interactActs = baseInteract.includes('stranded_flop') ? baseInteract : [...baseInteract, 'stranded_flop'];
    const triggerScatter = () => {
      for (const m of members) {
        m.st.action = interactActs[0]; m.st.timer = 1.6 + Math.random() * 0.6;
        if (interactActs.includes('surface_breach') && m.idx === 0) m.st.jumpT = 0;
        pickTarget(m);
      }
      if (!opts.isUnderground) StudioVFX.spawnSplash(lead.holder.position.x, ctx.poolY, lead.holder.position.z, 10);
      showToast(opts.toast || '鱼群受惊甩尾齐散，在清澈水面荡起一圈圈涟漪！');
    };

    let lastT = 0;
    animators.push((t) => {
  // 鱼群的实心障碍查询缓冲（和陆地动物同一个 HK.Collide 世界）
  const _fishBody = { x: 0, z: 0, y: 0, r: 0.20, h: 0.18, aquatic: true };
  const _fishOut = { x: 0, z: 0, hit: false, hits: [] };
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const _fishWx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
      const _fishNight = (_fishWx && _fishWx.uNightMix)
        ? Math.max(0, Math.min(1, Number(_fishWx.uNightMix.value) || 0)) : 0;
      const _fishGlowLights = (typeof window !== 'undefined') ? window.HKUnderwaterBioLights : null;
      // 发光鱼严格夜间门控：smoothstep(0.18, 0.78, uNightMix)，白天光强归零（彻底去掉 0.30 白天底光）
      const _fishGlowK = HK.math.smoothstep(0.18, 0.78, _fishNight);
      // 发光鱼游动光痕：每帧安全注册/更新水体次表面散射光源（小半径 1.1m 柔和青蓝）
      if (_fishGlowLights && typeof _fishGlowLights.register === 'function') {
        const _glowPulse = 0.84 + 0.16 * Math.sin(t * 1.4);
        const _glowBase = _fishGlowK * _glowPulse;
        for (let gi = 0; gi < members.length; gi++) {
          const gm = members[gi];
          if (!gm.cfg || !gm.cfg.isGlow) continue;
          try {
            _fishGlowLights.register(`${entityId}:glow:${gm.idx}`, gm.holder, {
              color: [0.34, 0.95, 1.0],
              radius: 1.1,
              intensity: _glowBase,
              maxDistance: 34,
            });
          } catch (_e) {}
        }
      }
      // 发光鱼鱼身/鳍材质昼夜渐变：白天自然暗青，夜间清透微光（emissive 与 light 同步门控）
      for (let gi = 0; gi < members.length; gi++) {
        const gm = members[gi];
        if (!gm.cfg || !gm.cfg.isGlow || !gm.fish) continue;
        const _gmPulse = 0.88 + 0.12 * Math.sin(t * 1.6 + gm.idx * 1.3);
        if (gm.fish.bodyMat) {
          if (gm.fish.bodyMat.color) gm.fish.bodyMat.color.copy(_glowBodyDay).lerp(_glowBodyNight, _fishGlowK * 0.82);
          gm.fish.bodyMat.emissiveIntensity = 0.68 * _fishGlowK * _gmPulse;
        }
        if (gm.fish.finMat) {
          if (gm.fish.finMat.color) gm.fish.finMat.color.copy(_glowFinDay).lerp(_glowFinNight, _fishGlowK * 0.85);
          gm.fish.finMat.emissiveIntensity = 0.46 * _fishGlowK * _gmPulse;
        }
      }
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === entityId) ? EnvState.lockedAction : null;

      for (const m of members) {
        const st = m.st;
        const myLock = (m.idx === 0) ? lock : null;
        const act = myLock || st.action;
        if (act !== st.lastAct || (myLock && EnvState.actionSeq !== st.lastSeq)) {
          st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
          if (act === 'surface_breach' && st.jumpT < 0) st.jumpT = 0;
        }
        st.clipT += dt;

        const isStudioMode = (typeof window !== 'undefined' && !!window.HIKARI_PROP_STUDIO_MODE);
        const isUG = !!opts.isUnderground && !isStudioMode;
        const surfY = isUG ? (baseY + 0.40) : ((ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ((typeof ctx.poolY === 'number') ? ctx.poolY : -2.15));
        const POND_BED_Y = isUG ? (baseY - 0.30) : ((ctx.water && typeof ctx.water.bedY === 'function') ? ctx.water.bedY() : -3.65);
        const bedY = isUG ? POND_BED_Y : ((typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y);
        const localDepth = surfY - bedY;
        // [统一水位搁浅规则] 只要处于无水/极浅干滩 (localDepth <= 0.045) 或工坊手动锁定 stranded_flop 即进入搁浅蹦跶；
        // 绝不消失或瞬移离场，优先向四周探测更深水域方向持续蹦跶自救，直到跳回水中恢复游动！
        const isStranded = (!isUG) && ((act === 'stranded_flop') || (localDepth <= 0.045));
        const isRetreating = (!isUG) && (!isStranded) && (localDepth < 0.14);
        const isFrozen = (!isStranded) && (WorldState.iceThickness > 0.35);
        if ((isFrozen || isStranded || isRetreating) && st.jumpT >= 0) st.jumpT = -1;

        let waveFreq = 8.2, waveAmp = 0.85, isHover = false;
        let jy = 0, wantPitch = 0, wantRoll = 0;

        if (isStranded) {
          // 岸上/浅滩搁浅：绝不消失！8 方向采样地形水深，优先向更深有水方向用力拍尾蹦跶自救；全池干涸时原地向四周翻腾蹦跶
          st.speed = mix(st.speed, 0, Math.min(1, dt * 10.0));
          if (st.flopT < 0) {
            st.flopCd -= dt;
            if (st.flopCd <= 0) {
              st.flopT = 0; st.flopSplash = false;
              st.flopCd = 0.32 + Math.random() * 0.48;
              let bestAngle = Math.random() * TAU;
              let bestDepth = localDepth;
              if (typeof pondDepthAt === 'function') {
                for (let di = 0; di < 8; di++) {
                  const ang = (di / 8) * TAU + (Math.random() - 0.5) * 0.22;
                  for (const distProbe of [0.42, 0.90]) {
                    const px = st.x + Math.sin(ang) * distProbe;
                    const pz = st.z + Math.cos(ang) * distProbe;
                    const dAt = surfY - pondDepthAt(px, pz);
                    if (dAt > bestDepth + 0.015) {
                      bestDepth = dAt;
                      bestAngle = ang;
                    }
                  }
                }
              }
              st.flopDir = bestDepth > localDepth + 0.02 ? (bestAngle + (Math.random() - 0.5) * 0.55) : (Math.random() * TAU);
              st.flopSide = Math.random() < 0.5 ? 1 : -1;
            }
          }
          let flopHop = 0, flopBurst = 0;
          if (st.flopT >= 0) {
            st.flopT += dt / 0.42;
            if (st.flopT >= 1) {
              st.flopT = -1;
            } else {
              const fu = st.flopT;
              flopBurst = Math.sin(fu * Math.PI);
              flopHop = Math.pow(flopBurst, 1.05) * (0.078 + (m.idx % 2) * 0.028);
              const flopMoveSpd = 0.68 * flopBurst;
              let nx = st.x + Math.sin(st.flopDir) * flopMoveSpd * dt;
              let nz = st.z + Math.cos(st.flopDir) * flopMoveSpd * dt;
              if (ctx.water && typeof ctx.water.clampLand === 'function') {
                const cl = ctx.water.clampLand(nx, nz);
                nx = cl[0]; nz = cl[1];
              } else {
                nx = clamp(nx, centerX - rx * 1.25, centerX + rx * 1.25);
                nz = clamp(nz, centerZ - rz * 1.25, centerZ + rz * 1.25);
              }
              st.x = nx; st.z = nz;
              st.yaw = st.flopDir + st.flopSide * Math.sin(fu * TAU) * 0.55;
              if (fu > 0.65 && !st.flopSplash) {
                st.flopSplash = true;
                StudioVFX.spawnSplash(st.x, Math.max(bedY + 0.02, surfY), st.z, 5, 0.52);
                if (ctx.water && typeof ctx.water.spawnSwimRipple === 'function') {
                  ctx.water.spawnSwimRipple(st.x, st.z, 0.45);
                }
              }
            }
          }
          const curBedY = (typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y;
          st.y = mix(st.y, curBedY + 0.038, Math.min(1, dt * 14.0));
          jy = flopHop;
          wantRoll = st.flopSide * (1.36 - flopBurst * 0.42) + Math.sin(t * 28 + m.idx) * 0.24 * flopBurst;
          wantPitch = Math.sin(t * 22 + m.idx * 1.7) * 0.28 * flopBurst;
          st.pitch = mix(st.pitch, wantPitch, Math.min(1, dt * 16.0));
          st.roll = mix(st.roll, wantRoll, Math.min(1, dt * 12.0));
          m.holder.position.set(st.x, st.y + jy, st.z);
          m.holder.rotation.set(st.pitch, st.yaw, st.roll);
          waveFreq = flopBurst > 0.05 ? 28.0 : 6.5;
          waveAmp = flopBurst > 0.05 ? 1.78 : 0.48;
        } else {
          st.flopT = -1;
          const isBurst = (!isFrozen) && (act === 'burst_dart' || act === 'panic_dart' || isRetreating);
          isHover = (act === 'hover_pause' && !isRetreating) || isFrozen;
          const targetSpd = isFrozen ? 0.07 : (isHover ? 0.03 : isBurst ? (isRetreating ? 0.62 : 0.88) : (0.30 + (m.idx % 2) * 0.06));
          st.speed = mix(st.speed, targetSpd, Math.min(1, dt * 6.0));

          const refDepth = (ctx.water && typeof ctx.water.normalDepth === 'function') ? Math.max(0.25, ctx.water.normalDepth()) : 1.30;
          const depthRatio = isUG ? 1.0 : clamp((surfY - (POND_BED_Y + 0.08)) / refDepth, 0.35, 1.0);
          const effRx = rx * depthRatio, effRz = rz * depthRatio;

          // 鱼群仅在疾驰/跃水或靠近水面游动时激起细腻水纹（深水静游不滥刷圆圈）
          st.ripCd = (st.ripCd || 0) - dt;
          const nearSurf = (surfY - st.y) < 0.16;
          if (!isUG && ctx.water && typeof ctx.water.spawnSwimRipple === 'function' && st.ripCd <= 0 && (isBurst || st.jumpT >= 0 || nearSurf)) {
            ctx.water.spawnSwimRipple(st.x, st.z, (st.jumpT >= 0) ? 0.85 : (isBurst ? 0.56 : 0.34));
            st.ripCd = isBurst ? 0.34 : 0.85;
          }

          if (st.sepCd > 0) st.sepCd = Math.max(0, st.sepCd - dt);
          if (st.escapeT > 0) st.escapeT = Math.max(0, st.escapeT - dt);

          // [根治浅滩颤抖与卡死] 严禁每帧 Math.random 重随目标！
          // 靠近浅滩(localDepth < 0.16m)时一次性锁定 12 方向最深水域逃逸目标并保持 0.85s 稳定游出！
          if (!isUG && localDepth < 0.16 && st.escapeT <= 0) {
            let bestA = Math.atan2(centerX - st.x, centerZ - st.z);
            let bestD = localDepth;
            if (typeof pondDepthAt === 'function') {
              for (let k = 0; k < 12; k++) {
                const ta = (k / 12) * TAU;
                for (const probeR of [0.55, 1.05]) {
                  const px = st.x + Math.sin(ta) * probeR, pz = st.z + Math.cos(ta) * probeR;
                  const td = surfY - pondDepthAt(px, pz);
                  if (td > bestD + 0.01) { bestD = td; bestA = ta; }
                }
              }
            }
            const escDist = Math.min(1.15, Math.max(0.65, effRx * 0.75));
            let exT = st.x + Math.sin(bestA) * escDist;
            let ezT = st.z + Math.cos(bestA) * escDist;
            if (ctx.water && typeof ctx.water.clampWater === 'function') {
              const cw = ctx.water.clampWater(exT, ezT);
              exT = cw[0]; ezT = cw[1];
            }
            st.tx = exT; st.tz = ezT;
            st.escapeT = 0.85;
          }

          const dx = st.tx - st.x, dz = st.tz - st.z, dist = Math.hypot(dx, dz);
          if (st.escapeT <= 0 && (dist < 0.32 || (!isUG && typeof pondDepthAt === 'function' && (surfY - pondDepthAt(st.tx, st.tz)) < 0.16))) {
            for (let tries = 0; tries < 12; tries++) {
              const a = Math.random() * TAU, r = 0.20 + Math.random() * 0.76;
              const candX = centerX + Math.cos(a) * effRx * r, candZ = centerZ + Math.sin(a) * effRz * r;
              const okD = isUG || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(candX, candZ)) >= 0.18;
              if (okD) { st.tx = candX; st.tz = candZ; break; }
            }
          }
          let dirX = dx / Math.max(0.001, dist), dirZ = dz / Math.max(0.001, dist);

          // 全局 3D 鱼群最小间距柔性避让（考虑垂直水层差，保持 >= 0.50m 优雅间距，零高频颤抖！）
          const MIN_FISH_GAP = 0.52;
          const fishList = (!isUG && window.__surfaceFishPool) ? window.__surfaceFishPool : null;
          if (fishList) {
            for (let pi = 0; pi < fishList.length; pi++) {
              const o = fishList[pi];
              if (!o || o === m.poolNode) continue;
              const ody = Math.abs(st.y - (typeof o.y === 'number' ? o.y : st.y));
              if (ody > 0.22) continue; // 垂直已错层则无需水平硬推
              const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
              const avoidR = Math.max(MIN_FISH_GAP, (m.poolNode ? m.poolNode.r : 0.18) + (o.r || 0.18) + 0.24);
              if (od < avoidR && od > 0.001) {
                const w = Math.pow((avoidR - od) / avoidR, 1.35) * (1.0 - ody / 0.24);
                const nx = odx / od, nz = odz / od;
                // 固定以个体索引决定绕行侧，杜绝双鱼对称互顶抽搐
                const sideS = (m.idx % 2 === 0 ? 1 : -1);
                dirX += (nx * 1.9 + (-nz * sideS) * 0.85) * w;
                dirZ += (nz * 1.9 + ( nx * sideS) * 0.85) * w;
              }
            }
          } else {
            for (const o of members) {
              if (o === m) continue;
              const ody = Math.abs(st.y - o.st.y);
              if (ody > 0.22) continue;
              const odx = st.x - o.st.x, odz = st.z - o.st.z, od = Math.hypot(odx, odz);
              if (od < MIN_FISH_GAP && od > 0.001) {
                const w = Math.pow((MIN_FISH_GAP - od) / MIN_FISH_GAP, 1.35);
                const nx = odx / od, nz = odz / od;
                const sideS = (m.idx % 2 === 0 ? 1 : -1);
                dirX += (nx * 1.9 + (-nz * sideS) * 0.85) * w;
                dirZ += (nz * 1.9 + ( nx * sideS) * 0.85) * w;
              }
            }
          }

          // 前方浅滩预判转向（仅在非逃逸锁定期平缓偏航，避免与锁定目标打架）
          if (!isUG && st.escapeT <= 0 && typeof pondDepthAt === 'function') {
            const _fx = st.x + Math.sin(st.yaw) * 0.62, _fz = st.z + Math.cos(st.yaw) * 0.62;
            if ((surfY - pondDepthAt(_fx, _fz)) < 0.15) {
              let bestA = Math.atan2(centerX - st.x, centerZ - st.z), bestD = -9;
              for (let k = 0; k < 8; k++) {
                const ta = (k / 8) * TAU;
                const td = surfY - pondDepthAt(st.x + Math.sin(ta) * 0.85, st.z + Math.cos(ta) * 0.85);
                if (td > bestD) { bestD = td; bestA = ta; }
              }
              dirX += Math.sin(bestA) * 2.4; dirZ += Math.cos(bestA) * 2.4;
            }
          }

          // 3D 水柱障碍检测：若前方河石顶部下方虽有石头但上方仍有足够水层(>=0.11m)，直接优雅上浮越石，绝不贴底撞墙卡死！
          let rockTopClearY = -999;
          if (!isUG && typeof HK !== 'undefined' && HK.Collide && HK.Collide.built && Array.isArray(HK.Collide.boxes)) {
            const probeX = st.x + Math.sin(st.yaw) * 0.45, probeZ = st.z + Math.cos(st.yaw) * 0.45;
            let wallBlocked = false;
            for (let bi = 0; bi < HK.Collide.boxes.length; bi++) {
              const bx = HK.Collide.boxes[bi];
              if (!bx || bx._suppressed) continue;
              if (probeX < bx.x0 - 0.24 || probeX > bx.x1 + 0.24 || probeZ < bx.z0 - 0.24 || probeZ > bx.z1 + 0.24) continue;
              const clearAbove = surfY - bx.y1;
              if (clearAbove >= 0.11) {
                // 上方有充裕水深：抬升游动水层从石顶优雅游过！
                if (bx.y1 + 0.055 > rockTopClearY) rockTopClearY = bx.y1 + 0.055;
              } else {
                // 真正露出水面/堵死全水层的障碍才水平绕行
                wallBlocked = true;
              }
            }
            if (wallBlocked) {
              const _la = st.yaw + 0.90, _ra = st.yaw - 0.90;
              const _lh = HK.Collide.penetration({ x: st.x + Math.sin(_la) * 0.56, z: st.z + Math.cos(_la) * 0.56, y: st.y, r: 0.22, h: 0.18, aquatic: true });
              const _rh = HK.Collide.penetration({ x: st.x + Math.sin(_ra) * 0.56, z: st.z + Math.cos(_ra) * 0.56, y: st.y, r: 0.22, h: 0.18, aquatic: true });
              const _turn = !_lh ? _la : (!_rh ? _ra : st.yaw + Math.PI * 0.75);
              dirX += Math.sin(_turn) * 3.2; dirZ += Math.cos(_turn) * 3.2;
            }
          }
          const wantYaw = Math.atan2(dirX, dirZ);
          st.yaw = rotateYawSmooth(st.yaw, wantYaw, (isBurst ? 5.8 : 3.6), dt);

          // 避让鸭子、小鸭、白鹭与涉水玩家
          if (!isUG && ctx.dynamicAgents) {
            for (let ai = 0; ai < ctx.dynamicAgents.length; ai++) {
              const da = ctx.dynamicAgents[ai];
              if (!da || (da.isPlayer && !da.active)) continue;
              const daY = (typeof da.y === 'number') ? da.y : surfY;
              if (Math.abs(daY - st.y) > 0.55) continue;
              const adx = st.x - da.x, adz = st.z - da.z, ad = Math.hypot(adx, adz);
              const avR = (m.poolNode ? m.poolNode.r : 0.18) + (da.r || 0.30) + 0.40;
              if (ad < avR && ad > 1e-4) {
                const k = (avR - ad) / avR;
                const rxN = adx / ad, rzN = adz / ad;
                dirX += (rxN * 1.5 + (-rzN) * 1.1) * k;
                dirZ += (rzN * 1.5 + ( rxN) * 1.1) * k;
              }
            }
            st.yaw = rotateYawSmooth(st.yaw, Math.atan2(dirX, dirZ), 4.2, dt);
          }

          const prevX = st.x, prevZ = st.z;
          const effStepSpd = Math.max((!isUG && localDepth < 0.16) ? 0.48 : 0.0, st.speed);
          const nextX = st.x + Math.sin(st.yaw) * effStepSpd * dt;
          const nextZ = st.z + Math.cos(st.yaw) * effStepSpd * dt;
          const nextDepth = (!isUG && typeof pondDepthAt === 'function') ? (surfY - pondDepthAt(nextX, nextZ)) : 1.0;
          // 允许浅水脱困鱼稳步向更深处游出；严禁被回拉卡死！
          if (isUG || nextDepth >= 0.085 || (localDepth < 0.16 && nextDepth >= localDepth - 0.006)) {
            st.x = nextX; st.z = nextZ;
          } else {
            const escYaw = Math.atan2(st.tx - st.x, st.tz - st.z);
            st.yaw = rotateYawSmooth(st.yaw, escYaw, 5.2, dt);
            const sx = st.x + Math.sin(escYaw) * effStepSpd * 0.75 * dt;
            const sz = st.z + Math.cos(escYaw) * effStepSpd * 0.75 * dt;
            if (typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(sx, sz)) >= localDepth - 0.005) {
              st.x = sx; st.z = sz;
            }
          }
          // 仅在非浅滩逃逸期施加柔和外圈边界约束（避免与逃逸方向拔河卡住）
          if (st.escapeT <= 0) {
            const ex = (st.x - centerX) / effRx, ez = (st.z - centerZ) / effRz, er = Math.hypot(ex, ez);
            if (er > 1.0) {
              const pull = Math.min(1, dt * 3.5);
              const px = mix(st.x, centerX + (ex / er) * effRx * 0.94, pull);
              const pz = mix(st.z, centerZ + (ez / er) * effRz * 0.94, pull);
              if (isUG || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(px, pz)) >= 0.09) {
                st.x = px; st.z = pz;
              }
            }
          }

          let jumpRoll = 0, jumpTailMul = 1.0;
          if (st.jumpT >= 0) {
            st.jumpT += dt / 1.05;
            if (st.jumpT >= 1) {
              st.jumpT = -1; st._tookOff = false; st._splashedDown = false;
              if (myLock === 'surface_breach') EnvState.lockedAction = null;
              if (auto) st.action = 'cruise_swim';
            } else if (window.__computeFishBreach) {
              const br = window.__computeFishBreach(st.jumpT, surfY - st.y, st.jumpH || 0.48, st.jumpDir || 1);
              jy = br.y; wantPitch = br.pitch; jumpRoll = br.roll; jumpTailMul = br.tailMul;
              if (br.phase === 'air' && !st._tookOff) {
                st._tookOff = true;
                if (!isUG) StudioVFX.spawnSplash(st.x, surfY, st.z, 6, 0.72);
              }
              if (br.phase === 'plunge' && !st._splashedDown) {
                st._splashedDown = true;
                if (!isUG) StudioVFX.spawnSplash(st.x, surfY, st.z, 10, 0.95);
              }
              if (br.spdMul > 1.1) {
                const jnx = st.x + Math.sin(st.yaw) * 0.56 * br.spdMul * dt;
                const jnz = st.z + Math.cos(st.yaw) * 0.56 * br.spdMul * dt;
                if (isUG || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(jnx, jnz)) >= 0.10) { st.x = jnx; st.z = jnz; }
              }
            }
          } else if (!isUG && !isFrozen && auto) {
            st.breachCd -= dt;
            if (st.breachCd <= 0) {
              st.breachCd = 7.5 + Math.random() * 9.5;
              const noObs = !(typeof HK !== 'undefined' && HK.Collide && HK.Collide.built && HK.Collide.penetration({ x: st.x, z: st.z, y: st.y, r: 0.35, h: 0.30, aquatic: true }));
              if (localDepth >= 0.28 && noObs) {
                st.jumpT = 0; st._tookOff = false; st._splashedDown = false;
                st.jumpH = 0.44 + Math.random() * 0.20;
                st.jumpDir = Math.random() > 0.5 ? 1 : -1;
              }
            }
          }

          // 自由 3D 垂直水层巡游：根据当前水深自由上下调深浅（默认中上水层，绝不擦着河底卡在石头上！）
          const curBedY = isUG ? POND_BED_Y : ((typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y);
          const minSafeY = Math.max(curBedY + 0.075, rockTopClearY);
          const maxSafeY = Math.max(minSafeY, surfY - 0.060);
          // 每只鱼拥有独立可缓慢起伏的水层偏好 (0.28 / 0.50 / 0.72)，随水位涨落自由舒展上下空间
          st.depthPrefCd = (st.depthPrefCd || 0) - dt;
          if (st.depthPref === undefined || st.depthPrefCd <= 0) {
            const baseBand = 0.30 + (m.idx % 3) * 0.20;
            st.depthPref = clamp(baseBand + (Math.random() - 0.5) * 0.24, 0.22, 0.78);
            st.depthPrefCd = 3.2 + Math.random() * 3.0;
          }
          const freeWaterSpan = Math.max(0, maxSafeY - minSafeY);
          const naturalSwimY = minSafeY + freeWaterSpan * st.depthPref;
          const wantSwimY = isUG ? (baseY + (m.cfg.yOff || 0)) : clamp(naturalSwimY, minSafeY, maxSafeY);
          const dyClimb = wantSwimY - st.y;
          st.y = mix(st.y, wantSwimY, Math.min(1, dt * 4.2));
          if (st.jumpT < 0) wantPitch = clamp(-dyClimb * 1.15, -0.28, 0.28);

          st.pitch = mix(st.pitch, wantPitch, Math.min(1, dt * 12.0));
          st.roll = mix(st.roll, st.jumpT >= 0 ? jumpRoll : 0, Math.min(1, dt * 10.0));

          const mvX = st.x - prevX, mvZ = st.z - prevZ;
          if (Math.hypot(mvX, mvZ) > 1e-4) {
            const fd = HK.Face.forwardDot(st.yaw, mvX, mvZ, 'z');
            if (fd < 0.45) st.yaw = rotateYawSmooth(st.yaw, Math.atan2(mvX, mvZ), 6.5, dt);
          }
          m.holder.position.set(st.x, st.y + Math.sin(t * 1.9 + m.idx * 2.1) * 0.012 + jy, st.z);
          m.holder.rotation.set(st.pitch, st.yaw, st.roll);

          waveFreq = (isHover ? 3.2 : isBurst ? 19.0 : 8.2) * (st.jumpT >= 0 ? jumpTailMul : 1.0);
          waveAmp  = isHover ? 0.35 : isBurst ? 1.35 : 0.85;
        }
        // 柔性最小间距兜底（仅在 3D 距离真正贴身 < 0.40m 时平滑轻推，杜绝硬瞬移引发来回颤抖）
        if (!isUG && !isStranded && m.poolNode && window.__surfaceFishPool) {
          const _fp = window.__surfaceFishPool;
          for (let pi = 0; pi < _fp.length; pi++) {
            const o = _fp[pi];
            if (!o || o === m.poolNode) continue;
            if (Math.abs(st.y - (typeof o.y === 'number' ? o.y : st.y)) > 0.16) continue;
            const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
            const minD = Math.max(0.42, m.poolNode.r + o.r + 0.08);
            if (od < minD && od > 1e-4) {
              const push = Math.min(0.018, (minD - od) * 0.18);
              const px = st.x + (odx / od) * push, pz = st.z + (odz / od) * push;
              if (typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(px, pz)) >= 0.09) {
                st.x = px; st.z = pz;
              }
            }
          }
        }
        if (!isUG && !isStranded && ctx.dynamicAgents) {
          const myR = m.poolNode ? m.poolNode.r : 0.18;
          for (let ai = 0; ai < ctx.dynamicAgents.length; ai++) {
            const da = ctx.dynamicAgents[ai];
            if (!da || (da.isPlayer && !da.active)) continue;
            const daY = (typeof da.y === 'number') ? da.y : surfY;
            if (Math.abs(daY - st.y) > 0.72) continue;
            const adx = st.x - da.x, adz = st.z - da.z, ad = Math.hypot(adx, adz);
            const minD = myR + (da.r || 0.30) + 0.04;
            if (ad < minD && ad > 1e-4) {
              const push = Math.min(0.075, (minD - ad) * 0.85);
              const px = st.x + (adx / ad) * push, pz = st.z + (adz / ad) * push;
              if (typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(px, pz)) >= 0.06) { st.x = px; st.z = pz; }
              if (st.sepCd <= 0) {
                const awayA = Math.atan2(adx, adz) + 0.35;
                st.tx = st.x + Math.sin(awayA) * 1.6;
                st.tz = st.z + Math.cos(awayA) * 1.6;
                st.sepCd = 0.55;
              }
            }
          }
        }
        if (HK.Collide && HK.Collide.built) {
          _fishBody.x = st.x; _fishBody.z = st.z;
          _fishBody.y = st.y;
          HK.Collide.resolveCircle(_fishBody, _fishOut);
          if (_fishOut.hit) {
            st.x = _fishOut.x; st.z = _fishOut.z;
            if (!isStranded) {
              st.tx = centerX + (Math.random() - 0.5) * rx * 0.8;
              st.tz = centerZ + (Math.random() - 0.5) * rz * 0.8;
            }
          }
        }
        m.holder.position.x = st.x; m.holder.position.z = st.z;
        if (!isUG && m.poolNode) {
          const postBedY = (typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y;
          m.poolNode.x = st.x; m.poolNode.z = st.z; m.poolNode.y = m.holder.position.y;
          m.poolNode.stranded = (act === 'stranded_flop') || ((surfY - postBedY) <= 0.03);
        }
        st.ampSm = mix(st.ampSm === undefined ? waveAmp : st.ampSm, waveAmp, Math.min(1, dt * 9.0));
        st.swimPh += dt * waveFreq;
        m.fish.updateSwimWave(st.swimPh, st.ampSm, isHover);
        if (!m.cfg.isGlow && m.fish.bodyMat && m.fish.bodyMat.emissiveIntensity !== undefined) {
          const _nightReadable = (m.cfg.hasBarbels ? 0.10 : 0.075) * _fishNight;
          m.fish.bodyMat.emissiveIntensity = _nightReadable * (0.90 + 0.10 * Math.sin(t * 1.35 + m.idx * 1.7));
        }

        if ((auto || m.idx > 0) && st.jumpT < 0) {
          st.timer -= dt;
          if (st.timer <= 0) {
            // 同一群鱼共用一个脱同步令牌：不会三条同时急停/同时加速
            if (fishDs.claim(m.idx, t)) {
              st.action = fishDs.pick(m.idx, loopActs);
              st.timer = st.action === 'hover_pause' ? (1.8 + Math.random() * 1.4) : (3.0 + Math.random() * 2.6);
              fishDs.commit(m.idx, t, st.action, [2.4, 5.0]);
            } else st.timer = 0.15;
          }
        }
      }
    });
    return {
      id: entityId, name, loopActions: loopActs, interactActions: interactActs,
      actions: [...loopActs, ...interactActs], root: lead.holder, camOffset: V(0.85, 0.65, 1.05),
      getInfo: () => ({ state: lead.st.jumpT >= 0 ? 'surface_breach' : (EnvState.mode !== 'auto' && EnvState.activeId === entityId && EnvState.lockedAction ? EnvState.lockedAction : lead.st.action), pos: [lead.holder.position.x, lead.holder.position.y, lead.holder.position.z] }),
      hitMembers: members.map((m) => ({ obj: addHitSphere(m.holder, 0.24, 0, 0, 0), onHit: triggerScatter })),
      interact: triggerScatter
    };
  }

  // H. v2.7 高精清溪河鱼群（3 条独立流线银青溪鱼 + 5 骨行波 + 100% 正向游动）
  function createRiverFish() {
    // 鱼群中心改读场景清单锚点 pond.riverFish（主世界为北岸河道 -0.60/-23.40，工坊为剖面水池深水区）
    const _P = HKSceneMap.MAP.pond;
    const isSt = (typeof window !== 'undefined' && !!window.HIKARI_PROP_STUDIO_MODE);
    const FS = ctx.anchor('pond.riverFish', 'fish.js');
    const rx = isSt ? 0.95 : 3.10;
    const rz = isSt ? 0.88 : 1.95;
    return createFishSchool('fish_surface_schools', '清溪河鱼群(3条行波精模)', FS.x, FS.z, rx, rz, (_P.levelY - 0.10), [
      { scale: 1.00, plump: 0.90, backHex: '#4a7a6e', midHex: '#7da698', bellyHex: '#eef2ec', finInt: 0xd8e6dc, tailLen: 1.00, pecLen: 0.95, yOff:  0.00 },
      { scale: 0.88, plump: 0.88, backHex: '#568074', midHex: '#88afa2', bellyHex: '#f0f4ee', finInt: 0xdceae0, tailLen: 0.96, pecLen: 0.90, yOff: -0.03 },
      { scale: 0.94, plump: 0.92, backHex: '#426e64', midHex: '#729a8c', bellyHex: '#eaece6', finInt: 0xd2e2d8, tailLen: 1.02, pecLen: 0.95, yOff:  0.02 }
    ], {
      phaseOff: 0.4,
      loopActions: ['cruise_swim', 'hover_pause'],
      interactActions: ['burst_dart', 'surface_breach'],
      toast: '清溪河鱼群受惊甩尾急游，领头溪鱼跃出水面荡起一圈涟漪！'
    });
  }

  // I. 原版蝾螈与凤蝶

  return { createFish, createFishSchool, createRiverFish };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.WorldState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast);
Object.assign(globalThis, __fish_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__fish_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/fish.js ========== */
/* ========== src/animals/koi.js ========== */
/* ============================================================================
 * shaeed/animals/koi.js —— 锦鲤
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L12524–L12551（28 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["createFishSchool","sceneMap"], 'koi.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __koi_exports = (function (ctx, createFishSchool) {
  function createKoi() {
    // 鱼群中心来自场景清单：工坊与主世界自动匹配对应水池半轴，杜绝穿出剖面水池外圈
    const FS = ctx.anchor('pond.fishSchool', 'koi.js');
    const isSt = (typeof window !== 'undefined' && !!window.HIKARI_PROP_STUDIO_MODE);
    return createFishSchool('fish_pond_koi', '弹坑锦鲤群(3变体行波精模)', FS.x, FS.z, isSt ? 0.95 : 2.65, isSt ? 0.88 : 1.75, FS.y, [
      // 1. 红白锦鲤 (Kohaku)
      {
        scale: 1.12, plump: 1.14, backHex: '#faf6ee', midHex: '#faf6ee', bellyHex: '#ffffff',
        finInt: 0xfbf6ec, tailLen: 1.06, finH: 1.15, pecLen: 1.15, hasBarbels: true, barbelInt: 0xf4c49c, yOff: 0.00,
        patches: [[0.0, 0.22, 0.22, 0.14, '#e04228'], [1.0, 0.22, 0.22, 0.14, '#e04228'], [0.0, 0.62, 0.26, 0.18, '#e04228'], [1.0, 0.62, 0.26, 0.18, '#e04228']]
      },
      // 2. 大正三色锦鲤 (Sanke)
      {
        scale: 1.04, plump: 1.12, backHex: '#f8f4ec', midHex: '#f8f4ec', bellyHex: '#ffffff',
        finInt: 0xf8f2e6, tailLen: 1.02, finH: 1.10, pecLen: 1.10, hasBarbels: true, barbelInt: 0xebb892, yOff: -0.03,
        patches: [[0.0, 0.34, 0.24, 0.16, '#dd482c'], [1.0, 0.34, 0.24, 0.16, '#dd482c'], [0.10, 0.56, 0.09, 0.07, '#242226'], [0.88, 0.72, 0.10, 0.08, '#242226']]
      },
      // 3. 黄金锦鲤 (Yamabuki Ogon)
      {
        scale: 1.08, plump: 1.15, backHex: '#eab242', midHex: '#f4c85c', bellyHex: '#fdf0b8',
        finInt: 0xfbe298, tailLen: 1.22, finH: 1.12, pecLen: 1.12, hasBarbels: true, barbelInt: 0xf0be54, yOff: 0.02
      }
    ], {
      phaseOff: 2.1,
      loopActions: ['cruise_swim', 'hover_pause'],
      interactActions: ['burst_dart', 'surface_breach'],
      toast: '红白、三色与黄金锦鲤甩动飘逸纱尾悠然散开，跃出水面荡起水花！'
    });
  }

  // L. 原版蜻蜓（dragon @ 7404）+ 溶洞倒挂蝙蝠（caveBats @ 9223）+ 发光盲鱼 + 黄昏归鸟

  return { createKoi };
})(HKAnimalCtx.data, HKAnimalCtx.data.createFishSchool);
Object.assign(globalThis, __koi_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__koi_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/koi.js ========== */
/* ========== src/animals/salamander.js ========== */
/* ============================================================================
 * salamander.js —— 溶洞蓝斑水蝾螈（6 骨行波躯尾 + 6 束珊瑚羽状外鳃）
 * ----------------------------------------------------------------------------
 * 由 butterfly-cave.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L14–L336 + entity L601–L608
 * ========================================================================== */
'use strict';
  let _salaWp = null;
  HKAnimalCtx.require(["sceneMap","scene","EnvState","WorldState","animators","StudioVFX","showToast","globalNightK"], 'salamander.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __salamander_exports = (function (ctx, scene, EnvState, WorldState, animators, StudioVFX, showToast, globalNightK) {
  function createSalamander() {
    // === v3.0 高精三渲二日系萌系溶洞蓝斑水蝾螈（6 骨行波躯尾 + 256px 湿润荧光斑皮纹 + 6 束珊瑚羽状外鳃 + 4 蹼足对角步态 + 吐荧光水泡/钻池潜匿）===
    // 直接栖息在清澈池塘内的水下浅石上（彻底移除草地上的黑圆盘！）
    // 上岸点与跳水点都来自场景清单（以前写死 4.38/0.42 与 3.15/0.56，池塘东移后蝾螈就爬在草地上了）
const SALA = ctx.anchor('pond.salamander', 'salamander.js');
const salaLand = { x: SALA.x, y: SALA.y, z: SALA.z }; const salaHome = salaLand;
// 跳水落点与池心参照：都相对上岸点、按池塘放大倍数换算（旧值是把池塘当没放大时写死的）
const SPLASH = { x: SALA.x - 1.85, z: SALA.z + 0.21 };
const SALA_POOL = { x: ctx.sceneMap.pond.cx + 0.95, z: ctx.sceneMap.pond.cz + 0.15 };
// 潜水深度也来自清单：池底往上 0.11m / 0.20m（以前写死 -0.24 / -0.26，池塘改深就穿底）
const POND = ctx.sceneMap.pond;
const SALA_DEEP = POND.bedY + 0.11;
const SALA_DEEP2 = POND.bedY + 0.09;
const SALA_SHALLOW = POND.bedY + 0.20;
    const sala = group(ctx.animalRoot, salaHome.x, salaHome.y, salaHome.z, 'cave_salamander_bats');
    const salaRoot = group(sala, 0, 0, 0);
    const salaTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#a8cad4'; ctx.fillRect(0, 0, w, h);
      const drawBack = (x0, x1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, '#2a4d64'); g.addColorStop(0.75, '#3b6a84'); g.addColorStop(1, 'rgba(59,106,132,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
      };
      drawBack(0, w * 0.38); drawBack(w, w * 0.62);
      ctx.fillStyle = '#2d536c'; ctx.fillRect(0, h * 0.78, w, h * 0.22);
      const spots = [[0.06,0.22,9],[0.92,0.30,10],[0.12,0.44,11],[0.86,0.52,10],[0.08,0.62,12],[0.90,0.68,11],[0.18,0.74,9],[0.82,0.82,8],[0.05,0.86,7]];
      for (const [sx, sy, sr] of spots) {
        const rg = ctx.createRadialGradient(w*sx, h*sy, 2, w*sx, h*sy, sr * 1.45);
        rg.addColorStop(0, '#c8fff8'); rg.addColorStop(0.55, '#5cf2de'); rg.addColorStop(1, 'rgba(92,242,222,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(w*sx, h*sy, sr * 1.45, 0, Math.PI * 2); ctx.fill();
      }
    });
    const salaSkinMat = new T.MeshPhongMaterial({ map: salaTex, shininess: 68, specular: 0x8ad8e0, emissive: new T.Color(0x14585c), emissiveIntensity: 0.1 });
    const salaLoft = createSkinnedLoftBody(salaRoot, salaSkinMat, [
      { p: [0, 0.016, -0.220], rw: 0.005, rh: 0.014, flat: 0.0 },
      { p: [0, 0.018, -0.155], rw: 0.011, rh: 0.018, flat: 0.0 },
      { p: [0, 0.022, -0.095], rw: 0.020, rh: 0.020, flat: 0.06 },
      { p: [0, 0.028, -0.040], rw: 0.036, rh: 0.028, flat: 0.18 },
      { p: [0, 0.030,  0.028], rw: 0.038, rh: 0.030, flat: 0.20 },
      { p: [0, 0.030,  0.082], rw: 0.030, rh: 0.025, flat: 0.10 },
      { p: [0, 0.034,  0.125], rw: 0.044, rh: 0.030, flat: 0.14 },
      { p: [0, 0.029,  0.165], rw: 0.036, rh: 0.022, flat: 0.12 },
      { p: [0, 0.025,  0.180], rw: 0.019, rh: 0.013, flat: 0.04 }
    ], 42, 24, 6, V(0, 1, 0), 0.76);
    const [sbTailTip, sbTailMid, sbPelvis, sbTorso, sbChest, sbHead] = salaLoft.bones;
    const [spTailTip, spTailMid, spPelvis, spTorso, spChest, spHead] = salaLoft.bonePos;

    const finSalaMat = new T.MeshPhongMaterial({ color: 0x62d8ce, transparent: true, opacity: 0.56, side: T.DoubleSide, depthWrite: false, shininess: 90 });
    const tailCrestShape = new T.Shape();
    tailCrestShape.moveTo(0.08, 0.014);
    tailCrestShape.quadraticCurveTo(-0.02, 0.046, -0.115, 0.036);
    tailCrestShape.quadraticCurveTo(-0.155, 0.016, -0.138, -0.014);
    tailCrestShape.quadraticCurveTo(-0.075, -0.020, 0.02, -0.008);
    tailCrestShape.closePath();
    const tcGeo = new T.ShapeGeometry(tailCrestShape, 12);
    tcGeo.rotateY(-Math.PI * 0.5);
    const tailCrest = mesh(tcGeo, finSalaMat, sbTailMid, false, false);
    tailCrest.position.set(0, 0.020 - spTailMid.y, -0.115 - spTailMid.z);

    const sHeadAnc = group(sbHead, 0, 0.030 - spHead.y, 0.132 - spHead.z);
    for (const sx of [-1, 1]) {
      const eg = group(sHeadAnc, sx * 0.025, 0.010, 0.024);
      ellipsoid(eg, toon(0x14181e), 0, 0, 0, 0.0072, 0.0074, 0.0072, highResSphere);
      ellipsoid(eg, toon(0xffffff), sx * 0.0024, 0.0030, 0.0046, 0.0026, 0.0026, 0.0024, highResSphere);
    }
    const salaMouth = ellipsoid(sHeadAnc, toon(0xd86c7a), 0, -0.004, 0.046, 0.012, 0.002, 0.006, highResSphere);
    salaMouth.scale.set(0.011, 0.0022, 0.006);

    const gillStemMat = toon(0xd8566a), gillFluffMat = toon(0xf28898);
    const salaGills = [];
    for (const sx of [-1, 1]) {
      for (let g = 0; g < 3; g++) {
        const gp = group(sHeadAnc, sx * 0.034, 0.004 + g * 0.006, -0.018 - g * 0.009);
        const angY = sx * (0.28 + g * 0.26);
        const angZ = sx * (0.35 - g * 0.28);
        gp.rotation.set(0, angY, angZ);
        cylinder(gp, gillStemMat, [0, 0, 0], [sx * 0.046, 0.012, -0.006], 0.0038, 6);
        for (let k = 1; k <= 3; k++) {
          const fk = k / 3.4;
          ellipsoid(gp, gillFluffMat, sx * 0.046 * fk, 0.012 * fk + 0.005, -0.006 * fk, 0.0042, 0.0075, 0.0038, highResSphere);
          ellipsoid(gp, gillFluffMat, sx * 0.046 * fk, 0.012 * fk - 0.004, -0.006 * fk - 0.003, 0.0038, 0.0065, 0.0035, highResSphere);
        }
        salaGills.push({ gp, sx, g, baseY: angY, baseZ: angZ });
      }
    }

    const legMat = toon(0x366078), toeMat = toon(0x4a7b94);
    const makeSalaLeg = (parentBone, pRef, sx, lz, isFront) => {
      const hip = group(parentBone, sx * 0.030, 0.018 - pRef.y, lz - pRef.z);
      ellipsoid(hip, legMat, sx * 0.016, -0.006, 0.002, 0.020, 0.010, 0.011, highResSphere);
      const foot = group(hip, sx * 0.032, -0.014, 0.006);
      ellipsoid(foot, toeMat, 0, 0, 0, 0.011, 0.006, 0.012, highResSphere);
      const toes = isFront ? [-0.007, -0.002, 0.003, 0.008] : [-0.008, -0.003, 0.002, 0.007];
      for (const tx of toes) ellipsoid(foot, toeMat, tx, -0.001, 0.012, 0.0032, 0.0028, 0.0068, highResSphere);
      return { hip, sx, isFront };
    };
    const salaLegs = [
      makeSalaLeg(sbChest,  spChest,  -1,  0.048, true),
      makeSalaLeg(sbChest,  spChest,   1,  0.048, true),
      makeSalaLeg(sbPelvis, spPelvis, -1, -0.048, false),
      makeSalaLeg(sbPelvis, spPelvis,  1, -0.048, false)
    ];

    const salaBubbles = [];
    const bubbleMat = new T.MeshPhongMaterial({ color: 0xb8fff8, transparent: true, opacity: 0.72, shininess: 140, specular: 0xffffff });
    for (let i = 0; i < 4; i++) {
      const bm = new T.Mesh(highResSphere, bubbleMat);
      bm.scale.setScalar(0.012 + i * 0.003); bm.visible = false; scene.add(bm);
      salaBubbles.push({ m: bm, t: -1, vx: 0, vz: 0, sx: 0, sy: 0, sz: 0 });
    }
    const spawnSalaBubbles = () => {
      const wp = (_salaWp || (_salaWp = new T.Vector3())); sHeadAnc.getWorldPosition(wp);
      salaBubbles.forEach((b, idx) => {
        b.t = -idx * 0.16; b.sx = wp.x; b.sy = wp.y + 0.02; b.sz = wp.z;
        b.vx = (Math.random() - 0.5) * 0.08; b.vz = (Math.random() - 0.5) * 0.08;
      });
    };

    addHitSphere(sala, 0.24, 0, 0.04, 0);
    if (ctx.dynamicAgents && !ctx.dynamicAgents.some((a) => a.id === 'cave_salamander_bats')) ctx.dynamicAgents.push({ id: 'cave_salamander_bats', x: salaLand.x, z: salaLand.z, r: 0.22, ring: null, aquatic: true });
    const salaSt = {
      action: 'gill_flutter', timer: 3.8, lastSeq: -1,
      px: salaLand.x, py: salaLand.y, pz: salaLand.z, yaw: (Number.isFinite(SALA.yaw) ? SALA.yaw : 0.5),
      crawlPh: 0, bubbleT: -1, diveT: -1, swimT: -1, clicks: 0, clickDecay: 0,
      walkPh: 0, legGate: 0,
      boneSmooth: { hX: 0, hY: 0, cY: 0, tY: 0, pY: 0, tmY: 0, ttY: 0 }
    };
    /**
     * 蝾螈专用：朝目标点转身，返回「对齐闸门」(0..1)。
     * 闸门 = cos(目标朝向 - 当前朝向) 夹到 0..1：没转过来就一步不挪，
     * 于是贴地爬/入水游都不可能横挪或倒爬。
     */
    const salaFaceToward = (tx, tz, dt, rate) => {
      const ix = tx - salaSt.px, iz = tz - salaSt.pz;
      if (Math.hypot(ix, iz) < 1e-5) return 1;
      const wantYaw = HK.Face.yawForDir(ix, iz, 'z');
      const gate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - salaSt.yaw)));
      salaSt.yaw = HK.Face.turnYaw(salaSt.yaw, wantYaw, Math.min(rate, 9.0), dt);
      return gate;
    };
    const triggerSalaInteract = () => {
      if (salaSt.diveT >= 0) return;
      salaSt.clicks++; salaSt.clickDecay = 4.5;
      if (salaSt.clicks >= 2) {
        salaSt.clicks = 0; salaSt.diveT = 0; salaSt.swimT = -1;
        StudioVFX.spawnSplash(mix(salaLand.x, SALA_POOL.x, 0.55), ctx.poolY, mix(salaLand.z, SALA_POOL.z, 0.55), 10);
        showToast('岸上蓝斑小蝾螈受惊，轻盈跃入池塘水底藏匿！');
      } else {
        salaSt.bubbleT = 0; spawnSalaBubbles();
        showToast('岸边蓝斑小蝾螈抬头吐出一串发光小水泡（再点一次会爬下水塘藏匿）！');
      }
    };
    let salaLastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - salaLastT)); salaLastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === 'cave_salamander_bats') ? EnvState.lockedAction : null;
      if (salaSt.clickDecay > 0) { salaSt.clickDecay -= dt; if (salaSt.clickDecay <= 0) salaSt.clicks = 0; }

      if (lock && salaSt.lastSeq !== EnvState.actionSeq) {
        salaSt.lastSeq = EnvState.actionSeq;
        if (lock === 'bubble_yawn') { salaSt.bubbleT = 0; spawnSalaBubbles(); }
        if (lock === 'dive_hide') { salaSt.diveT = 0; StudioVFX.spawnSplash(SALA.x - 1.23, ctx.poolY, SALA.z + 0.14, 10); }
        if (lock === 'water_swim') { salaSt.swimT = 0; }
      }

      for (const b of salaBubbles) {
        if (b.t >= -0.8) {
          b.t += dt;
          if (b.t >= 0 && b.t < 1.35) {
            b.m.visible = true;
            const u = b.t / 1.35;
            b.m.position.set(b.sx + b.vx * b.t + Math.sin(t * 6 + u * 5) * 0.010, b.sy + u * 0.30, b.sz + b.vz * b.t);
            b.m.scale.setScalar((0.010 + u * 0.007) * (1 - u * 0.35));
          } else if (b.t >= 1.35) { b.m.visible = false; b.t = -1; }
        }
      }

            salaSkinMat.emissiveIntensity = mix(0.08, 0.55, globalNightK.value);
      const salaWinter = (auto && !lock && (EnvState.weather === 'snow' || EnvState.weather === 'snowAfter' || WorldState.iceThickness > 0.35));
      const salaRainy  = (EnvState.weather === 'rain' || EnvState.weather === 'sunshower');
      const act = salaWinter ? 'winter_hibernate' : (salaSt.diveT >= 0 ? 'dive_hide' : (salaSt.bubbleT >= 0 ? 'bubble_yawn' : (lock || salaSt.action)));
      // 每段动作的第一帧都假定「我已经在段首位置」—— 实际上上一段可能把虫留在塘里/石头上。
      // 记下进入本段时的位置，前 0.28s 从那里过渡过去，否则 dive_hide 开头那一帧直接跨 0.74m。
      if (act !== salaSt.actPrev) {
        salaSt.actPrev = act;
        salaSt.actT = 0;
        salaSt.clipFrom = { x: salaSt.px, y: salaSt.py, z: salaSt.pz };
      }
      salaSt.actT = (salaSt.actT || 0) + dt;
      const prevX = salaSt.px, prevZ = salaSt.pz;
      // 真实两栖水蝾螈微幅自然姿态：躯干稳重仅微弯（0.02~0.04 rad），仅尾端柔和轻摆（0.08~0.16 rad），绝不像鱼一样猛扭！
      let waveFreq = 1.2, bodyAmp = 0.015, tailAmp = 0.06, legsTucked = false, crawlAmp = 0, mouthOpen = 0.25, headLift = 0, bodyPitch = 0, bodyRoll = 0;

      if (act === 'winter_hibernate') {
        salaSt.px = mix(salaSt.px, SALA_POOL.x, dt * 1.8); salaSt.pz = mix(salaSt.pz, SALA_POOL.z, dt * 1.8);
        salaSt.py = mix(salaSt.py, SALA_DEEP2, dt * 2.2);
        waveFreq = 1.0; bodyAmp = 0.01; tailAmp = 0.04; legsTucked = true;
      } else if (act === 'dive_hide') {
        salaSt.diveT += dt;
        const total = 4.6, u = clamp(salaSt.diveT / total, 0, 1);
        if (u < 0.28) {
          const k = u / 0.28, s = k * k * (3 - 2 * k);
          salaSt.px = mix(salaLand.x, SALA_POOL.x, s);
          salaSt.pz = mix(salaLand.z, SALA_POOL.z, s);
          const _sgD = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
          salaSt.py = k < 0.40 ? (_sgD + 0.002) : mix(_sgD + 0.002, SALA_DEEP, (k - 0.40) / 0.60);
          bodyPitch = Math.sin(k * Math.PI) * 0.18;
          waveFreq = 4.2; bodyAmp = 0.045; tailAmp = 0.15; legsTucked = (k > 0.38); crawlAmp = (k <= 0.38 ? 0.45 : 0);
        } else if (u < 0.72) {
          const k = (u - 0.28) / 0.44;
          salaSt.px = SALA_POOL.x + Math.sin(k * Math.PI) * 0.04;
          salaSt.pz = SALA_POOL.z - Math.sin(k * Math.PI) * 0.03;
          const _sDBed = (typeof pondDepthAt === 'function') ? pondDepthAt(salaSt.px, salaSt.pz) : SALA_DEEP;
          salaSt.py = Math.max(_sDBed + 0.008, Math.min(SALA_DEEP, ctx.poolY - 0.04));
          waveFreq = 1.5; bodyAmp = 0.015; tailAmp = 0.06; legsTucked = true;
        } else {
          const k = (u - 0.72) / 0.28, s = k * k * (3 - 2 * k);
          salaSt.px = mix(SALA_POOL.x, salaLand.x, s);
          salaSt.pz = mix(SALA_POOL.z, salaLand.z, s);
          const _sgR = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
          salaSt.py = k > 0.60 ? (_sgR + 0.002) : mix(SALA_DEEP, _sgR + 0.002, k / 0.60);
          bodyPitch = -Math.sin(k * Math.PI) * 0.16;
          waveFreq = 3.6; bodyAmp = 0.035; tailAmp = 0.12; legsTucked = (k < 0.62); crawlAmp = (k >= 0.62 ? 0.45 : 0);
        }
        if (u >= 1) { salaSt.diveT = -1; if (lock === 'dive_hide') EnvState.lockedAction = null; }
      } else if (act === 'water_swim') {
        if (salaSt.swimT < 0) salaSt.swimT = 0;
        salaSt.swimT += dt;
        const total = 5.8, u = clamp(salaSt.swimT / total, 0, 1);
        const env = Math.sin(u * Math.PI);
        const ang = u * TAU;
        const tx = mix(salaLand.x, SALA_POOL.x + 0.075 + Math.cos(ang - 0.4) * 0.42, env);
        const tz = mix(salaLand.z, SALA_POOL.z + Math.sin(ang - 0.4) * 0.34, env);
        const sGate = salaFaceToward(tx, tz, dt, 10.0);
        salaSt.px = mix(salaSt.px, tx, Math.min(1, dt * 5) * sGate);
        salaSt.pz = mix(salaSt.pz, tz, Math.min(1, dt * 5) * sGate);
        // 入水 S 波潜游：四足改成「划水」（旧版把腿整段收拢冻住，游动时腿是静止的）
        const _sBed = (typeof pondDepthAt === 'function') ? pondDepthAt(salaSt.px, salaSt.pz) : SALA_DEEP;
        const _sCap = Math.max(_sBed + 0.008, Math.min(SALA_SHALLOW, ctx.poolY - 0.04));
        const _sTargetY = ctx.lowWaterMode ? (_sBed + 0.004) : mix(_sBed + 0.004, _sCap, env);
        salaSt.py = mix(salaSt.py, _sTargetY, Math.min(1, dt * 8.0));
        salaSt.ripCd = (salaSt.ripCd || 0) - dt;
        if (!ctx.lowWaterMode && env > 0.25 && salaSt.ripCd <= 0 && ctx.water && typeof ctx.water.spawnSwimRipple === 'function') {
          ctx.water.spawnSwimRipple(salaSt.px, salaSt.pz, 0.36);
          salaSt.ripCd = 0.55;
        }
        waveFreq = 4.0; bodyAmp = 0.04; tailAmp = 0.14; legsTucked = false; crawlAmp = 1.0;
        if (u >= 1) { salaSt.swimT = -1; if (auto) salaSt.action = 'gill_flutter'; }
      } else if (act === 'laze_crawl') {
        salaSt.crawlPh += dt * 0.80;
        const tx = salaLand.x + Math.sin(salaSt.crawlPh) * 0.15;
        const tz = salaLand.z + Math.cos(salaSt.crawlPh * 0.75) * 0.11;
        // 贴地扭爬的路径是个来回摆的李萨如曲线，掉头处的切线会反 180°。
        // 先朝目标转身、转过来才挪 —— 蝾螈真实也是「扭一下头再挪一步」，不会倒着蹭。
        const cGate = salaFaceToward(tx, tz, dt, 10.0);
        salaSt.px = mix(salaSt.px, tx, dt * 3.0 * cGate);
        salaSt.pz = mix(salaSt.pz, tz, dt * 3.0 * cGate);
        const _sgCrawl = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
        salaSt.py = mix(salaSt.py, _sgCrawl + 0.002, Math.min(1, dt * 10));
        waveFreq = 2.6; bodyAmp = 0.03; tailAmp = 0.09; crawlAmp = 1.0;
        bodyRoll = Math.sin(t * 2.6) * 0.025;
      } else if (act === 'bubble_yawn') {
        if (salaSt.bubbleT < 0) { salaSt.bubbleT = 0; spawnSalaBubbles(); }
        salaSt.bubbleT += dt;
        const u = clamp(salaSt.bubbleT / 1.5, 0, 1);
        const k = Math.sin(u * Math.PI);
        headLift = -0.22 * k; mouthOpen = 0.25 + k * 2.0;
        waveFreq = 2.6; bodyAmp = 0.04; tailAmp = 0.15;
        if (u >= 1) { salaSt.bubbleT = -1; if (lock === 'bubble_yawn') EnvState.lockedAction = null; }
      } else {
        // 静趴摇鳃时也会慢慢蹭回湿石原位；这一段同样要走「先转身再挪」的闸门，
        // 否则回位那半秒里身体朝向还没转过来就平移 —— 审计里就是 gill_flutter 倒着挪。
        const gGate = salaFaceToward(salaLand.x, salaLand.z, dt, 8.0);
        salaSt.px = mix(salaSt.px, salaLand.x, dt * 3.0 * gGate);
        salaSt.pz = mix(salaSt.pz, salaLand.z, dt * 3.0 * gGate);
        const _sgIdle = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
        salaSt.py = mix(salaSt.py, _sgIdle + 0.002, Math.min(1, dt * 8.0));
        waveFreq = 1.4; bodyAmp = 0.025; tailAmp = 0.12;
      }

      // 段首过渡：从「上一段结束时所在的位置」混到本段应有的位置（0.28s，smoothstep）。
      // 没有这一层，dive_hide / winter_hibernate 开头会把虫瞬移回段首坐标。
      if (salaSt.clipFrom && salaSt.actT < 0.28) {
        const sx = clamp(salaSt.actT / 0.28, 0, 1), sf = sx * sx * (3 - 2 * sx);
        salaSt.px = mix(salaSt.clipFrom.x, salaSt.px, sf);
        salaSt.py = mix(salaSt.clipFrom.y, salaSt.py, sf);
        salaSt.pz = mix(salaSt.clipFrom.z, salaSt.pz, sf);
      }

      const dx = salaSt.px - prevX, dz = salaSt.pz - prevZ;
      if (act !== 'laze_crawl') {
        // （laze_crawl / water_swim 的朝向已经在各自分支里按目标方向转过并带闸门了）
        if (Math.hypot(dx, dz) > 0.0004) {
          salaSt.yaw = rotateYawSmooth(salaSt.yaw, Math.atan2(dx, dz), 10.0, dt);
        } else if (act === 'gill_flutter') {
          salaSt.yaw = rotateYawSmooth(salaSt.yaw, SALA.yaw + Math.sin(t * 0.4) * 0.12, 2.5, dt);
        }
      }

      sala.position.set(salaSt.px, salaSt.py, salaSt.pz);
      sala.rotation.set(bodyPitch, salaSt.yaw, bodyRoll);

      // 平滑过渡到目标骨骼角度（杜绝动作切换抽搐，整体协调柔顺！）
      const ph = t * waveFreq;
      const bs = salaSt.boneSmooth, sm = Math.min(1, dt * 10.0);
      bs.hX  = mix(bs.hX,  headLift, sm);
      bs.hY  = mix(bs.hY,  Math.sin(ph) * bodyAmp * 0.45, sm);
      bs.cY  = mix(bs.cY,  Math.sin(ph - 0.5) * bodyAmp * 0.85, sm);
      bs.tY  = mix(bs.tY,  Math.sin(ph - 1.0) * bodyAmp * 1.15, sm);
      bs.pY  = mix(bs.pY,  Math.sin(ph - 1.5) * tailAmp * 0.55, sm);
      bs.tmY = mix(bs.tmY, Math.sin(ph - 2.1) * tailAmp * 0.85, sm);
      bs.ttY = mix(bs.ttY, Math.sin(ph - 2.7) * tailAmp * 1.10, sm);

      sbHead.rotation.set(bs.hX, bs.hY, 0);
      sbChest.rotation.y = bs.cY;
      sbTorso.rotation.y = bs.tY;
      sbPelvis.rotation.y = bs.pY;
      sbTailMid.rotation.y = bs.tmY;
      sbTailTip.rotation.y = bs.ttY;
      salaMouth.scale.set(0.011, 0.0020 + (mouthOpen - 0.25) * 0.0032, 0.006);

      const gillFreq = (act === 'bubble_yawn') ? 9.5 : 3.2;
      for (const gl of salaGills) {
        const gw = Math.sin(t * gillFreq - gl.g * 0.65) * 0.18;
        gl.gp.rotation.y = gl.baseY + gl.sx * gw;
        gl.gp.rotation.z = gl.baseZ + gl.sx * gw * 0.45;
      }
      // —— 四足：步频由「真实位移」驱动 ——
      // 旧版两个毛病叠在一起，远看就是「移动时腿完全不动」：
      //   ① 入水/下潜把 legsTucked 置真，整段游动腿被冻在收拢姿（水蝾螈游动其实四足在划水）；
      //   ② 岸上爬用时间算相位、幅度只有 0.46×0.5≈0.23 rad，脚掌前后只挪 1.7cm，比身体摆动还小。
      // 现在：相位 = 走过的距离（不挪就不迈腿，顺带杜绝原地踏步）；岸上走 / 水里划两套幅度
      // 都给到脚掌前后 ~4cm、抬脚 ~1.7cm；静止时幅度平滑收 0，腿回中立位而不是冻在半步上。
      const salSpd = Math.hypot(dx, dz) / Math.max(dt, 1e-4);
      const legGateT = legsTucked ? 0 : Math.min(1, salSpd / 0.030);
      salaSt.legGate = mix(salaSt.legGate, legGateT, Math.min(1, dt * 9));
      salaSt.walkPh += Math.hypot(dx, dz) / 0.072 * TAU;   // 身体前进 7.2cm = 一个完整步态周期
      const legGate = salaSt.legGate * (crawlAmp > 0.2 ? 1.0 : 0.55);
      const paddle = (act === 'water_swim' && !legsTucked);
      for (const lg of salaLegs) {
        if (legsTucked) {
          lg.hip.rotation.y = mix(lg.hip.rotation.y, -lg.sx * 1.02, dt * 9);
          lg.hip.rotation.z = mix(lg.hip.rotation.z, 0, dt * 9);
        } else {
          const diagPh = salaSt.walkPh + ((lg.isFront === (lg.sx < 0)) ? 0 : Math.PI);
          // 前后摆（绕 Y，贴着地面跨步）；抬脚（绕 Z，往外抬离石面）
          const swing = paddle ? Math.sin(diagPh) * 0.95 : Math.sin(diagPh) * 0.78;
          const lift = paddle ? Math.max(0, Math.sin(diagPh + Math.PI * 0.5)) * 0.62
                              : Math.max(0, Math.sin(diagPh + Math.PI * 0.5)) * 0.52;
          lg.hip.rotation.y = mix(lg.hip.rotation.y, swing * legGate, Math.min(1, dt * 14));
          lg.hip.rotation.z = mix(lg.hip.rotation.z, lift * legGate * lg.sx, Math.min(1, dt * 14));
        }
      }

      if (auto && salaSt.diveT < 0 && salaSt.bubbleT < 0 && salaSt.swimT < 0) {
        salaSt.timer -= dt;
        if (salaSt.timer <= 0) {
          const pool = salaRainy ? ['laze_crawl', 'water_swim', 'bubble_yawn'] : ['gill_flutter', 'laze_crawl', 'water_swim'];
          salaSt.action = pool[Math.floor(Math.random() * pool.length)];
          salaSt.timer = 4.0 + Math.random() * 2.6;
        }
      }
    });

    return [
      { id: 'cave_salamander_bats', name: '溶洞蓝斑水蝾螈(6骨精模)', loopActions: ['gill_flutter','laze_crawl','water_swim'], interactActions: ['bubble_yawn','dive_hide'], actions: ['gill_flutter','laze_crawl','water_swim','bubble_yawn','dive_hide'], root: sala, targetOffsetY: 0.04, camOffset: V(0.45, 0.34, 0.56), getInfo: () => ({ state: salaSt.diveT >= 0 ? 'dive_hide' : (salaSt.bubbleT >= 0 ? 'bubble_yawn' : salaSt.action), pos: [sala.position.x, sala.position.y, sala.position.z] }),
        // 位移停滞看门狗：贴地爬/入水游一步没挪动就回湿石趴着摇鳃，别原地划腿
        onStall: (state) => {
          if (state !== 'laze_crawl' && state !== 'water_swim') return;
          salaSt.action = 'gill_flutter'; salaSt.timer = 3.0;
          salaSt.swimT = -1; salaSt.crawlPh = 0;
        },
        interact: triggerSalaInteract },
    ];
  }

  return { createSalamander };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.WorldState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.globalNightK);
Object.assign(globalThis, __salamander_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__salamander_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/salamander.js ========== */
/* ========== src/animals/underground-fish.js ========== */
/* ============================================================================
 * underground-fish.js —— 地下发光盲鱼群（3 条荧光精模，复用 fish 的鱼群控制器）
 * ----------------------------------------------------------------------------
 * 由 miso-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L590–L599 + entity L782
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(['createFishSchool','sceneMap'], 'underground-fish.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __underground_fish_exports = (function (ctx, createFishSchool) {
  function createUndergroundFish() {
    // 地下水潭跟着池塘走（以前写死旧池心 2.25/0.10）
    const FS = ctx.anchor('cave.fish', 'underground-fish.js');
    const glowCtrl = createFishSchool('fish_underground_glow', '地下发光盲鱼群(3条荧光精模)', FS.x, FS.z, 0.72, 0.58, FS.y, [
      { scale: 0.96, plump: 0.84, backHex: '#84f6e4', midHex: '#b8fff4', bellyHex: '#dcfff9', isGlow: true, tailLen: 1.08, finH: 1.15, pecLen: 1.10, yOff:  0.00 },
      { scale: 0.86, plump: 0.82, backHex: '#76ecd8', midHex: '#aefcf0', bellyHex: '#d4fff7', isGlow: true, tailLen: 1.04, finH: 1.10, pecLen: 1.05, yOff: -0.02 },
      { scale: 0.90, plump: 0.85, backHex: '#92faf0', midHex: '#c6fff6', bellyHex: '#e4fffb', isGlow: true, tailLen: 1.06, finH: 1.12, pecLen: 1.08, yOff:  0.02 }
    ], {
      phaseOff: 4.0, isUnderground: true,
      loopActions: ['cruise_swim', 'hover_pause'],
      interactActions: ['panic_dart'],
      toast: '幽青色发光盲鱼群受惊甩动半透荧光纱尾，在水底划出三道青光！'
    });
    return glowCtrl;
  }

  return { createUndergroundFish };
})(HKAnimalCtx.data, HKAnimalCtx.data.createFishSchool);
Object.assign(globalThis, __underground_fish_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__underground_fish_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/underground-fish.js ========== */
  });

  W.registerActorRecipe('river_fish', {
    packId: 'aquatic', id: 'pond_fish_school', label: '北岸溪鱼群',
    movementMode: 'water_zone', habitat: 'water',
    build() { return createRiverFish(); }
  });
  W.registerActorRecipe('koi', {
    packId: 'aquatic', id: 'koi_fish_school', label: '光坂锦鲤',
    movementMode: 'water_zone', habitat: 'water',
    build() { return createKoi(); }
  });
  W.registerActorRecipe('salamander', {
    packId: 'aquatic', id: 'cave_salamander_bats', label: '溶洞蓝斑水蝾螈（6 骨精模）',
    movementMode: 'water_zone', habitat: 'amphibian',
    build() { return createSalamander(); }
  });
  W.registerActorRecipe('underground_fish', {
    packId: 'aquatic', id: 'underground_fish', label: '地下暗河鱼群',
    movementMode: 'water_zone', habitat: 'water',
    build() { return createUndergroundFish(); }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
