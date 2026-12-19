// ============================================================================
// core/wildlife/species/insects_cave.js — 昆虫与溶洞包（口袋公园彩蝶群 / 河畔蜻蜓群 / 溶洞蝙蝠群）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/insects_cave.js');
    return;
  }

  W.registerPack('insects_cave', function init_insects_cave(ctx, kit) {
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

/* ========== src/animals/butterfly.js ========== */
/* ============================================================================
 * butterfly.js —— 彩蝶群（4 变体：金羽凤蝶 / 琉璃青凤蝶 / 樱粉蝶 / 奶油小黄蝶）
 * ----------------------------------------------------------------------------
 * 由 butterfly-cave.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L337–L599 + entity L609–L611
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","showToast","createDeparture","isHarshWeather"], 'butterfly.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __butterfly_exports = (function (ctx, scene, EnvState, animators, showToast, createDeparture, isHarshWeather) {
  function createButterflies() {
    // === v2.8 纯正三渲二日系动画彩蝶（4 种高颜值平涂变体：金羽凤蝶 / 琉璃青凤蝶 / 樱粉蝶 / 奶油小黄蝶）===
    const createAnimeButterfly = (parentGrp, cfg) => {
      const bRoot = group(parentGrp, 0, 0, 0);
      bRoot.scale.setScalar(cfg.scale || 1.0);
      const bodyMat = toon(cfg.bodyInt || 0x2c2426);
      // 极简优雅三渲二细躯干 + 两根弯弧小触角
      ellipsoid(bRoot, bodyMat, 0, 0, -0.012, 0.0055, 0.0055, 0.032, highResSphere);
      ellipsoid(bRoot, bodyMat, 0, 0.002, 0.022, 0.0070, 0.0070, 0.0075, highResSphere);
      for (const sx of [-1, 1]) {
        const antGeo = createTaperedWhiskerGeo([[sx * 0.003, 0.005, 0.026], [sx * 0.012, 0.016, 0.044], [sx * 0.019, 0.021, 0.056]], 0.0014, 6, 4);
        mesh(antGeo, bodyMat, bRoot, false, false);
      }

      // 4 款截然不同的三渲二日系动漫蝶翼花纹（swallowtail / morpho / sakura / asagi）
      const wingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        if (cfg.kind === 'swallowtail') {
          // 1. 金羽凤蝶：黑框+亮金底+径向黑色翅筋+边缘奶油星点+尾端赤红眼斑
          ctx.fillStyle = '#251e1e'; ctx.fillRect(0, 0, w, h);
          const g = ctx.createRadialGradient(w * 0.20, h * 0.50, 8, w * 0.36, h * 0.50, w * 0.66);
          g.addColorStop(0, '#fff098'); g.addColorStop(0.70, '#f4bc38'); g.addColorStop(1, '#d88c1e');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(w * 0.38, h * 0.50, w * 0.42, h * 0.38, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#251e1e'; ctx.lineWidth = 7;
          for (const ang of [-0.55, -0.25, 0.05, 0.35, 0.62]) {
            ctx.beginPath(); ctx.moveTo(0, h * 0.50); ctx.lineTo(w * 0.88, h * (0.50 + Math.sin(ang) * 0.55)); ctx.stroke();
          }
          ctx.fillStyle = '#fff8dc';
          for (const [sx, sy] of [[0.84,0.22],[0.88,0.38],[0.88,0.56],[0.82,0.74]]) { ctx.beginPath(); ctx.arc(w*sx, h*sy, 9, 0, Math.PI*2); ctx.fill(); }
          ctx.fillStyle = '#e84c38'; ctx.beginPath(); ctx.arc(w * 0.68, h * 0.84, 14, 0, Math.PI * 2); ctx.fill();
        } else if (cfg.kind === 'morpho') {
          // 2. 琉璃大蓝闪蝶：深靛黑丝绒宽边 + 璀璨电光蓝金属渐变 + 冰青高光新月带
          ctx.fillStyle = '#1b2238'; ctx.fillRect(0, 0, w, h);
          const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
          g.addColorStop(0, '#8ef8ff'); g.addColorStop(0.45, '#26a8f2'); g.addColorStop(0.85, '#1e5cd4'); g.addColorStop(1, '#1b2238');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(w * 0.34, h * 0.50, w * 0.46, h * 0.41, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(220,252,255,0.65)';
          ctx.beginPath(); ctx.ellipse(w * 0.42, h * 0.34, w * 0.22, h * 0.10, -0.35, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#d4f6ff';
          for (const [sx, sy] of [[0.86,0.30],[0.90,0.48],[0.86,0.66]]) { ctx.beginPath(); ctx.arc(w*sx, h*sy, 6.5, 0, Math.PI*2); ctx.fill(); }
        } else if (cfg.kind === 'sakura') {
          // 3. 樱粉纹白蝶：奶白粉嫩花瓣底 + 翼尖俏皮炭灰小角 + 软萌双圆樱桃斑
          const g = ctx.createRadialGradient(w * 0.22, h * 0.50, 8, w * 0.45, h * 0.50, w * 0.72);
          g.addColorStop(0, '#fff9fb'); g.addColorStop(0.65, '#ffd4e2'); g.addColorStop(1, '#f29eb8');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#4a3d46';
          ctx.beginPath(); ctx.moveTo(w * 0.65, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.36); ctx.quadraticCurveTo(w * 0.76, h * 0.24, w * 0.65, 0); ctx.fill();
          ctx.fillStyle = '#e86a92';
          ctx.beginPath(); ctx.arc(w * 0.56, h * 0.46, 16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath(); ctx.arc(w * 0.53, h * 0.43, 6, 0, Math.PI * 2); ctx.fill();
        } else {
          // 4. 浅葱斑蝶 (Asagi Madara 日系名蝶)：焦糖栗红宽边 + 冰透浅葱玉色花窗格 + 珍珠白星点！
          ctx.fillStyle = '#6b3226'; ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#b4f4ea';
          for (const [cx, cy, rx, ry, rot] of [[0.26,0.38,0.20,0.10,-0.25],[0.30,0.62,0.22,0.11,0.22],[0.56,0.34,0.14,0.08,-0.18],[0.58,0.58,0.15,0.08,0.15]]) {
            ctx.save(); ctx.translate(w*cx, h*cy); ctx.rotate(rot);
            ctx.beginPath(); ctx.ellipse(0, 0, w*rx, h*ry, 0, 0, Math.PI*2); ctx.fill(); ctx.restore();
          }
          ctx.fillStyle = '#eefcf9';
          for (const [sx, sy] of [[0.82,0.22],[0.88,0.40],[0.86,0.60],[0.78,0.78],[0.66,0.86]]) { ctx.beginPath(); ctx.arc(w*sx, h*sy, 8, 0, Math.PI*2); ctx.fill(); }
        }
      });
      const wMat = toon(0xffffff, { map: wingTex, side: T.DoubleSide });

      // 4 款截然不同的蝶翼几何剪影！
      const foreShape = new T.Shape();
      const hindShape = new T.Shape();
      if (cfg.kind === 'swallowtail') {
        // 锐利上扬凤蝶前翅 + 优雅燕尾突后翅
        foreShape.moveTo(0, 0.008);
        foreShape.bezierCurveTo(0.056, 0.095, 0.165, 0.148, 0.188, 0.092);
        foreShape.bezierCurveTo(0.184, 0.036, 0.125, -0.016, 0.020, -0.012);
        foreShape.closePath();
        hindShape.moveTo(0, 0.004);
        hindShape.bezierCurveTo(0.082, 0.008, 0.132, -0.032, 0.112, -0.088);
        hindShape.bezierCurveTo(0.102, -0.122, 0.112, -0.158, 0.094, -0.164);
        hindShape.bezierCurveTo(0.080, -0.156, 0.076, -0.118, 0.064, -0.100);
        hindShape.bezierCurveTo(0.034, -0.112, 0.008, -0.076, 0, -0.010);
        hindShape.closePath();
      } else if (cfg.kind === 'morpho') {
        // 宽大华丽的扇形圆翼（大蓝闪蝶）
        foreShape.moveTo(0, 0.010);
        foreShape.bezierCurveTo(0.050, 0.115, 0.155, 0.145, 0.178, 0.068);
        foreShape.bezierCurveTo(0.192, 0.012, 0.140, -0.028, 0.018, -0.014);
        foreShape.closePath();
        hindShape.moveTo(0, 0.006);
        hindShape.bezierCurveTo(0.095, 0.012, 0.150, -0.034, 0.126, -0.106);
        hindShape.bezierCurveTo(0.092, -0.146, 0.028, -0.124, 0, -0.014);
        hindShape.closePath();
      } else if (cfg.kind === 'sakura') {
        // 小巧圆润花瓣翼（樱粉纹白蝶）
        foreShape.moveTo(0, 0.006);
        foreShape.bezierCurveTo(0.045, 0.082, 0.118, 0.106, 0.136, 0.056);
        foreShape.bezierCurveTo(0.144, 0.012, 0.098, -0.018, 0.014, -0.010);
        foreShape.closePath();
        hindShape.moveTo(0, 0.004);
        hindShape.bezierCurveTo(0.066, 0.006, 0.106, -0.028, 0.086, -0.084);
        hindShape.bezierCurveTo(0.056, -0.112, 0.016, -0.092, 0, -0.010);
        hindShape.closePath();
      } else {
        // 狭长优雅的斑蝶长翅（浅葱斑蝶）
        foreShape.moveTo(0, 0.008);
        foreShape.bezierCurveTo(0.068, 0.072, 0.175, 0.105, 0.198, 0.054);
        foreShape.bezierCurveTo(0.196, 0.016, 0.132, -0.016, 0.018, -0.010);
        foreShape.closePath();
        hindShape.moveTo(0, 0.004);
        hindShape.bezierCurveTo(0.084, 0.006, 0.138, -0.024, 0.118, -0.078);
        hindShape.bezierCurveTo(0.084, -0.108, 0.022, -0.088, 0, -0.010);
        hindShape.closePath();
      }

      const normUV = (geo, maxX, minY, maxY) => {
        const p = geo.attributes.position, uv = [];
        for (let i = 0; i < p.count; i++) uv.push(clamp(Math.abs(p.getX(i)) / maxX, 0, 1), clamp((p.getY(i) - minY) / (maxY - minY), 0, 1));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      };
      // 蝶翼平面：Shape 的 +Y 是**前缘**（外缘长弧 + 翅尖），+X 是翼展方向。
      // 绕 X 转 -90° 会把 +Y 映射到 -Z —— 前缘朝后、翅尖拖在屁股后面，
      // 于是整只蝶看着在倒着飞（模型本体的头/触角明明在 +Z）。改成 +90°：
      // 前缘 → +Z（前），后翅的燕尾/眼斑 → -Z（后），与本体的头同向。
      const fGeoR = new T.ShapeGeometry(foreShape, 10); normUV(fGeoR, 0.198, -0.028, 0.148); fGeoR.rotateX(Math.PI * 0.5);
      const hGeoR = new T.ShapeGeometry(hindShape, 10); normUV(hGeoR, 0.150, -0.165, 0.014); hGeoR.rotateX(Math.PI * 0.5);
      const fGeoL = fGeoR.clone(); fGeoL.scale(-1, 1, 1);
      const hGeoL = hGeoR.clone(); hGeoL.scale(-1, 1, 1);

      const wings = [];
      for (const sx of [-1, 1]) {
        const wg = group(bRoot, sx * 0.005, 0.005, 0.006);
        mesh(sx > 0 ? fGeoR : fGeoL, wMat, wg, true, false);
        const hm = mesh(sx > 0 ? hGeoR : hGeoL, wMat, wg, true, false);
        hm.position.y = -0.002;
        wings.push(wg);
      }
      // 翅面在机身坐标系里的 z 范围 + 「前缘顶点」的 z（验收用：前缘顶点必须落在 +Z）
      fGeoR.computeBoundingBox(); hGeoR.computeBoundingBox();
      const leadEdgeZ = (geo) => {
        const p = geo.attributes.position; let idx = 0, best = -1e9;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > best) { best = y; idx = i; } }
        return +p.getZ(idx).toFixed(3);   // 形状空间里 y 最大的点 = 前缘（外缘长弧），转过 90° 后应落在 +Z
      };
      const wingSpanZ = {
        fore: [+fGeoR.boundingBox.min.z.toFixed(3), +fGeoR.boundingBox.max.z.toFixed(3)],
        hind: [+hGeoR.boundingBox.min.z.toFixed(3), +hGeoR.boundingBox.max.z.toFixed(3)],
        foreLeadZ: leadEdgeZ(fGeoR), hindLeadZ: leadEdgeZ(hGeoR),
      };
      return { bRoot, wings, wingSpanZ };
    };

    // 花丛中心来自场景清单：池塘一挪，蝴蝶跟着花丛走
const BF = ctx.anchor('pond.butterfly', 'butterfly.js');
const bf = group(ctx.animalRoot, BF.x, 0.65, BF.z, 'insects_and_dusk_flock');
    const bfCfgs = [
      { holder: bf,                            scale: 1.00, kind: 'swallowtail', bodyInt: 0x262020, cx: BF.x + 0.00, cz: BF.z + 0.00, rx: 0.48, rz: 0.40, by: 0.66, ph: 0.0 },
      { holder: group(ctx.animalRoot, BF.x + 0.52, 0.78, BF.z - 0.30), scale: 0.96, kind: 'morpho',      bodyInt: 0x1c2234, cx: BF.x + 0.48, cz: BF.z - 0.31, rx: 0.44, rz: 0.36, by: 0.76, ph: 1.7 },
      { holder: group(ctx.animalRoot, BF.x - 0.50, 0.70, BF.z - 0.20), scale: 0.92, kind: 'sakura',      bodyInt: 0x463a42, cx: BF.x - 0.46, cz: BF.z - 0.21, rx: 0.40, rz: 0.34, by: 0.68, ph: 3.3 },
      { holder: group(ctx.animalRoot, BF.x + 0.18, 0.84, BF.z - 0.47), scale: 0.96, kind: 'asagi',       bodyInt: 0x44241e, cx: BF.x + 0.20, cz: BF.z - 0.47, rx: 0.44, rz: 0.38, by: 0.82, ph: 4.9 }
    ];
    // [Static Overview] 蝴蝶停落点使用统一资产库 HKProps.buildGroundFlora（蒲公英 / 野草丛）替代旧低模手写花茎
    const bfList = bfCfgs.map((c, idx) => {
      const lx = c.cx + (idx % 2 === 0 ? 0.14 : -0.14);
      const lz = c.cz + (idx < 2 ? 0.12 : -0.10);
      const gY = (typeof BF.y === 'number' && BF.y > 0.02) ? BF.y - 0.02 : ((typeof pondDepthAt === 'function') ? Math.max(0, pondDepthAt(lx, lz)) : 0);
      const stemH = 0.28 + (idx % 2) * 0.06;
      if (typeof HKProps !== 'undefined' && HKProps && typeof HKProps.buildGroundFlora === 'function') {
        try {
          HKProps.buildGroundFlora(ctx.animalRoot, {
            variant: idx % 2 === 0 ? 'dandelion' : 'grassTuft',
            x: lx, y: gY, z: lz, ry: idx * 1.1,
            scale: idx % 2 === 0 ? 0.85 : 0.95,
            seed: 910 + idx * 11, weathering: 0.42,
          });
        } catch (_e) {}
      }
      return {
        ...c, m: createAnimeButterfly(c.holder, c), action: 'flutter_loop', timer: 3.4 + idx * 1.4,
        px: c.cx, py: c.by, pz: c.cz, yaw: 0, pitch: 0, landBlend: 0, flightPh: c.ph, wingPh: c.ph,
        scatterT: 0, landX: lx, landZ: lz, landY: gY + stemH + 0.020,
        away: createDeparture({ dx: (idx % 2 === 0 ? 1.7 : -1.7), dy: 2.6, dz: 2.4, outRate: 1.35, inRate: 1.25 })
      };
    });
    const triggerBfScatterOne = (idx = 0) => {
      const b = bfList[clamp(idx, 0, bfList.length - 1)];
      if (!b) return;
      b.scatterT = 2.6; b.action = 'flutter_loop';
      showToast(`第 ${idx + 1} 号彩蝶受惊急振双翅螺旋拉高飞起！`);
    };
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      for (let i = 0; i < bfList.length; i++) {
        const b = bfList[i];
        const manualAct = (i === 0 && !auto && EnvState.activeId === 'insects_and_dusk_flock' && EnvState.lockedAction) ? EnvState.lockedAction : null;
        if (manualAct === 'scatter_flutter') b.scatterT = 0.8;
        b.scatterT = Math.max(0, b.scatterT - dt);
        const act = b.scatterT > 0.05 ? 'scatter_flutter' : (manualAct || b.action);

        // 恶劣天气（雨/太阳雨/雷暴/雪）与入夜都飞走；晴、强风、雪后初霁留在花间
        const bfGone = (auto && !manualAct && (isHarshWeather() || EnvState.time === 'night'));
        const awayK = b.away.update(dt, bfGone);
        const wantLand = (!bfGone && act === 'land_rest') ? 1.0 : 0.0;
        const step = dt / 1.35;
        b.landBlend = wantLand > b.landBlend ? Math.min(1, b.landBlend + step) : Math.max(0, b.landBlend - step);
        const lb = b.landBlend * b.landBlend * (3 - 2 * b.landBlend);

        const isDance = (act === 'spiral_dance');
        const isScatter = (act === 'scatter_flutter');
        const spdK = isScatter ? 2.4 : isDance ? 1.65 : 0.88;
        b.flightPh += dt * spdK * (1 - lb * 0.88);

        let flyX, flyZ, flyY;
        if (isDance) {
          // 双蝶螺旋共舞：环绕**花丛中心**上下交错盘旋
          // （这里原先是写死的 (0.05, 1.22) —— 旧花丛位置。池塘/花丛一挪，
          //  每次切进 spiral_dance 都冲向旧地点再冲回来，看上去就是瞬移）
          const drad = 0.28 + Math.sin(b.flightPh * 0.7) * 0.08;
          flyX = BF.x + Math.cos(b.flightPh + i * Math.PI * 0.5) * drad;
          flyZ = BF.z + Math.sin(b.flightPh + i * Math.PI * 0.5) * drad;
          flyY = b.by + 0.08 + Math.sin(b.flightPh * 1.4 + i) * 0.22;
        } else if (isScatter) {
          // 受惊四散急振翅螺旋拉高
          const ang = b.ph + b.flightPh * 0.7;
          flyX = b.cx + Math.cos(ang) * (b.rx + 0.55);
          flyZ = b.cz + Math.sin(ang) * (b.rz + 0.55);
          flyY = b.by + 0.52 + Math.sin(b.flightPh * 2.2) * 0.14;
        } else {
          // 优雅 8 字形花间游弋
          flyX = b.cx + Math.sin(b.flightPh) * b.rx;
          flyZ = b.cz + Math.sin(b.flightPh * 2.0) * 0.5 * b.rz;
          flyY = b.by + Math.cos(b.flightPh * 1.8) * 0.12;
        }

        const spiralR = (1 - lb) * 0.24 * Math.sin(lb * Math.PI);
        const tx = mix(flyX, b.landX, lb) + Math.cos(b.flightPh * 2.2) * spiralR;
        const tz = mix(flyZ, b.landZ, lb) + Math.sin(b.flightPh * 2.2) * spiralR;
        const ty = mix(flyY, b.landY, lb) + Math.sin(lb * Math.PI) * 0.06;

        // 期望位置 = 花间路径点 + 离场偏移（离场不再是「叠加位移」而是路径终点的一部分，
        // 这样朝向、位移、速度三者天然一致，不存在两套向量打架）
        const [aox, aoy, aoz] = b.away.offset(awayK);
        const wantX = tx + aox, wantY = ty + aoy, wantZ = tz + aoz;
        const ix = wantX - b.px, iz = wantZ - b.pz;
        let bfGate = 1;
        if (Math.hypot(ix, iz) > 1e-4) {
          const wantYaw = HK.Face.yawForDir(ix, iz, 'z');
          // 转身没到位（>90°）就先悬停不动，蝶类本来也是原地扇翅掉头
          bfGate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - b.yaw)));
          b.yaw = HK.Face.turnYaw(b.yaw, wantYaw, 12.0, dt);
        }
        const followK = (1 - Math.exp(-dt * (isScatter ? 8.5 : 6.0))) * bfGate;
        b.px = mix(b.px, wantX, followK); b.py = mix(b.py, wantY, followK); b.pz = mix(b.pz, wantZ, followK);
        b.holder.position.set(b.px, b.py, b.pz);
        b.holder.visible = b.away.visible();

        const targetPitch = awayK > 0.05 ? -0.22 * awayK : (-0.26 * lb + Math.sin(b.flightPh * 2.0) * 0.08 * (1 - lb));
        b.pitch = mix(b.pitch, targetPitch, Math.min(1, dt * 6.0));
        b.holder.rotation.set(b.pitch, b.yaw, 0);

        // 离场时振翅更急（蝶类起飞就是这样又急又碎）
        const flapFreq = (isScatter || awayK > 0.3) ? 22.0 : isDance ? 16.5 : 14.2;
        b.wingPh += dt * mix(flapFreq, 1.9, lb);
        const w = mix(0.32 + Math.sin(b.wingPh) * 0.72, 0.56 + Math.sin(b.wingPh) * 0.36, lb);
        b.m.wings[0].rotation.z = -w; b.m.wings[1].rotation.z = w;
        b.m.bRoot.position.y = Math.sin(b.wingPh - 0.8) * 0.012 * (1 - lb);

        if (auto || i > 0) {
          b.timer -= dt;
          if (b.timer <= 0) {
            // 四只蝶共用一个脱同步令牌（同一时刻只放行一只换动作 + 不重复上一只的动作）
            if (bfDesync.claim(i, t)) {
              const pool = ['flutter_loop', 'flutter_loop', 'spiral_dance', 'land_rest'];
              b.action = bfDesync.pick(i, pool);
              b.timer = b.action === 'land_rest' ? (3.8 + Math.random() * 2.2) : (4.2 + Math.random() * 2.6);
              bfDesync.commit(i, t, b.action, [3.6, 6.8]);
            } else b.timer = 0.15;
          }
        }
      }
    });
    const bfSt = bfList[0];
    return [
      { id: 'insects_and_dusk_flock', name: '三渲二彩蝶群(4变体)', loopActions: ['flutter_loop','spiral_dance','land_rest'], interactActions: ['scatter_flutter'], actions: ['flutter_loop','spiral_dance','land_rest','scatter_flutter'], root: bf, targetOffsetY: 0.0, camOffset: V(0.05, 0.63, 1.30), getInfo: () => ({ state: bfSt.scatterT > 0.05 ? 'scatter_flutter' : bfSt.action, pos: [bf.position.x, bf.position.y, bf.position.z] }), hitMembers: bfList.map((b, idx) => ({ obj: addHitSphere(b.holder, 0.22, 0, 0, 0), onHit: () => triggerBfScatterOne(idx) })), interact: () => triggerBfScatterOne(0),
        // 验收探针：蝶翼前后缘在机身系里的 z 范围 + 每只蝶当前动作/朝向
        probe: () => bfList.map((b) => ({ yaw: +b.yaw.toFixed(3), k: +b.away.k.toFixed(2), vis: b.holder.visible !== false, act: b.scatterT > 0.05 ? 'scatter_flutter' : b.action, foreZ: b.m.wingSpanZ.fore, hindZ: b.m.wingSpanZ.hind, foreLeadZ: b.m.wingSpanZ.foreLeadZ, hindLeadZ: b.m.wingSpanZ.hindLeadZ })) }
    ];
  }

  return { createButterflies };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather);
Object.assign(globalThis, __butterfly_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__butterfly_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/butterfly.js ========== */
/* ========== src/animals/dragonfly.js ========== */
/* ============================================================================
 * dragonfly.js —— 蜻蜓群（3 变体：翡翠银蜓 / 赤茜红蜻蜓 / 琉璃星蓝蜓）
 * ----------------------------------------------------------------------------
 * 由 misc-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L14–L264 + entity L779–L780
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","StudioVFX","showToast","createDeparture","isHarshWeather"], 'dragonfly.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __dragonfly_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, createDeparture, isHarshWeather, REED_PERCHES) { /* = 场景清单的芦苇停枝 */
  function createDragonfly() {
    // === v2.9 精致三渲二日系动漫蜻蜓（3 种高细节变体：翡翠银蜓 / 赤茜红蜻蜓 / 琉璃星蓝蜓 + 悬停急掠/点水起涟漪/受惊急闪）===
    const createAnimeDragonfly = (parentGrp, cfg) => {
      const dRoot = group(parentGrp, 0, 0, 0);
      dRoot.scale.setScalar(cfg.scale || 1.0);
      // 256×256 精致日系动画躯干贴图：胸甲斜向双色饰条 + 腹部清晰节环与背脊细亮线！
      const dfTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, cfg.tailTipHex); g.addColorStop(0.55, cfg.tailHex); g.addColorStop(0.78, cfg.bodyHex); g.addColorStop(1, cfg.headHex);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        // 腹部 7 道清晰精致的节间深色环 + 浅色高光细环（v=0 尾尖 -> v=0.68 腹根）
        for (let i = 1; i <= 7; i++) {
          const y = h * (0.06 + i * 0.082);
          ctx.fillStyle = cfg.ringDark; ctx.fillRect(0, y, w, h * 0.018);
          ctx.fillStyle = cfg.ringLight; ctx.fillRect(0, y + h * 0.018, w, h * 0.012);
        }
        // 背脊贯穿细亮线（u=0 & u=1 为背脊）
        ctx.fillStyle = cfg.spineLight;
        ctx.fillRect(0, 0, w * 0.05, h * 0.72);
        ctx.fillRect(w * 0.95, 0, w * 0.05, h * 0.72);
        // 胸部经典动漫双斜装饰条纹（v=0.72~0.94）
        ctx.strokeStyle = cfg.thoraxStripe; ctx.lineWidth = 8;
        for (const sx of [0.22, 0.34, 0.66, 0.78]) {
          ctx.beginPath(); ctx.moveTo(w * sx, h * 0.72); ctx.lineTo(w * (sx + (sx < 0.5 ? 0.10 : -0.10)), h * 0.94); ctx.stroke();
        }
      });
      createSkinnedLoftBody(dRoot, toon(0xffffff, { map: dfTex }), [
        { p: [0, 0.000, -0.190], rw: 0.0026, rh: 0.0026, flat: 0.0 },
        { p: [0, 0.000, -0.130], rw: 0.0044, rh: 0.0044, flat: 0.0 },
        { p: [0, 0.001, -0.058], rw: 0.0048, rh: 0.0048, flat: 0.0 },
        { p: [0, 0.003, -0.004], rw: 0.0066, rh: 0.0070, flat: 0.0 },
        { p: [0, 0.007,  0.025], rw: 0.0122, rh: 0.0136, flat: 0.0 },
        { p: [0, 0.007,  0.047], rw: 0.0086, rh: 0.0090, flat: 0.0 },
        { p: [0, 0.006,  0.057], rw: 0.0045, rh: 0.0045, flat: 0.0 }
      ], 34, 18, 4);
      // 精致双色尾须
      for (const sx of [-1, 1]) {
        cylinder(dRoot, toon(cfg.accentInt), [sx * 0.0012, 0, -0.188], [sx * 0.0045, 0.0012, -0.206], 0.0013, 4);
      }
      // 胸背小巧高光翼基盾片
      ellipsoid(dRoot, toon(cfg.accentInt), 0, 0.018, 0.022, 0.0065, 0.0032, 0.014, highResSphere);
      // 3 对精致优雅向前下收拢的日系动漫小短足（紧贴胸下不张牙舞爪）
      const dfLegMat = toon(cfg.eyeInt);
      for (const sx of [-1, 1]) {
        for (const [lz, lenF, dropY] of [[0.038, 0.015, -0.013], [0.026, 0.018, -0.016], [0.014, 0.020, -0.018]]) {
          cylinder(dRoot, dfLegMat, [sx * 0.006, 0.001, lz], [sx * 0.011, dropY * 0.55, lz + lenF * 0.5], 0.0011, 4);
          cylinder(dRoot, dfLegMat, [sx * 0.011, dropY * 0.55, lz + lenF * 0.5], [sx * 0.007, dropY, lz + lenF], 0.0009, 4);
        }
      }

      // 精致宝石复眼头（渐变双层眼 + 额头亮纹 + 动漫星光高光点）
      const headG = group(dRoot, 0, 0.007, 0.057);
      ellipsoid(headG, toon(cfg.headInt), 0, 0, 0, 0.0088, 0.0086, 0.0086, highResSphere);
      ellipsoid(headG, toon(cfg.accentInt), 0, 0.004, 0.006, 0.0048, 0.0032, 0.0036, highResSphere); // 精致额头亮斑
      for (const sx of [-1, 1]) {
        ellipsoid(headG, toon(cfg.eyeInt), sx * 0.0074, 0.0018, 0.0022, 0.0072, 0.0078, 0.0072, highResSphere);
        ellipsoid(headG, toon(cfg.eyeGlowInt), sx * 0.0095, 0.0036, 0.0052, 0.0042, 0.0042, 0.0036, highResSphere);
        ellipsoid(headG, toon(0xffffff), sx * 0.0114, 0.0058, 0.0066, 0.0024, 0.0024, 0.0024, highResSphere);
      }

      // 精致日系水彩琉璃翼（亮金/象牙前缘细骨 + 柔和珠光虹彩 + 清晰深色翅痣 + 轻盈柔弧脉纹）
      const dwTex = makeCanvasTex(256, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, cfg.wingInner); g.addColorStop(0.65, cfg.wingOuter); g.addColorStop(1, cfg.wingTip);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        // 柔和虹彩高光斜带
        const sg = ctx.createLinearGradient(0, 0, w * 0.7, h);
        sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.42)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
        // 精致前缘亮脉 + 2 条极淡主翼骨（清新不脏乱）
        ctx.fillStyle = cfg.costaHex; ctx.fillRect(0, 4, w * 0.94, 7);
        ctx.strokeStyle = cfg.veinSoft; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(w * 0.45, 22, w * 0.92, 34); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 26); ctx.quadraticCurveTo(w * 0.42, 46, w * 0.80, 68); ctx.stroke();
        // 标志性翼尖小翅痣（pterostigma）
        ctx.fillStyle = cfg.stigmaHex; ctx.fillRect(w * 0.73, 4, w * 0.14, 15);
      });
      const dwMat = new T.MeshPhongMaterial({ map: dwTex, transparent: true, opacity: 0.72, shininess: 130, specular: 0xffffff, side: T.DoubleSide, depthWrite: false });

      const makeWing = (len, width) => {
        const s = new T.Shape();
        s.moveTo(0, 0);
        s.quadraticCurveTo(len * 0.56, width * 0.34, len, width * 0.06);
        s.quadraticCurveTo(len * 0.96, -width * 0.36, len * 0.48, -width * 0.50);
        s.quadraticCurveTo(len * 0.16, -width * 0.34, 0, -width * 0.08);
        s.closePath();
        const g = new T.ShapeGeometry(s, 10);
        const p = g.attributes.position, uv = [];
        for (let i = 0; i < p.count; i++) uv.push(clamp(p.getX(i) / len, 0, 1), clamp(0.5 - p.getY(i) / (width * 1.1), 0, 1));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        // 同样的问题：Shape 的 +Y 是前缘（画的是亮金前缘骨 + 翅痣），-90° 会把前缘压到 -Z，
        // 蜻蜓就成了「前缘朝后」。+90° 让前缘朝 +Z，与头（z=+0.057）同向。
        g.rotateX(Math.PI * 0.5);
        return g;
      };
      const fGeoR = makeWing(0.175, 0.024), hGeoR = makeWing(0.165, 0.028);
      const fGeoL = fGeoR.clone(); fGeoL.scale(-1, 1, 1);
      const hGeoL = hGeoR.clone(); hGeoL.scale(-1, 1, 1);

      const foreWings = [], hindWings = [];
      for (const sx of [-1, 1]) {
        const fg = group(dRoot, sx * 0.0085, 0.014, 0.029);
        fg.rotation.y = -sx * 0.06;
        mesh(sx > 0 ? fGeoR : fGeoL, dwMat, fg, false, false);
        foreWings.push(fg);
        const hg = group(dRoot, sx * 0.0085, 0.013, 0.015);
        hg.rotation.y = sx * 0.09;
        mesh(sx > 0 ? hGeoR : hGeoL, dwMat, hg, false, false);
        hindWings.push(hg);
      }
      fGeoR.computeBoundingBox(); hGeoR.computeBoundingBox();
      const dfLeadZ = (geo) => {
        const p = geo.attributes.position; let idx = 0, best = -1e9;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > best) { best = y; idx = i; } }
        return +p.getZ(idx).toFixed(3);   // 形状空间 y 最大 = 前缘（画了亮金前缘骨那侧），转过 90° 后应在 +Z
      };
      const dfWingSpanZ = {
        fore: [+fGeoR.boundingBox.min.z.toFixed(3), +fGeoR.boundingBox.max.z.toFixed(3)],
        hind: [+hGeoR.boundingBox.min.z.toFixed(3), +hGeoR.boundingBox.max.z.toFixed(3)],
        foreLeadZ: dfLeadZ(fGeoR), hindLeadZ: dfLeadZ(hGeoR),
      };
      return { dRoot, foreWings, hindWings, wingSpanZ: dfWingSpanZ };
    };

    // 悬停中心来自场景清单：池塘一挪，蜻蜓跟着水面走（以前写死旧池心 2.30/0.0，池塘东移后全悬在草地上）
    const HOVER = ctx.anchor('pond.dragonfly', 'dragonfly.js');
    const dragon = group(ctx.animalRoot, HOVER.x - 0.10, HOVER.y, HOVER.z + 0.20, 'dragonfly_pond');
    const dfCfgs = [
      // 1. 翡翠银蜓（翠绿胸+亮黄斜条+青玉黑环细尾）
      { holder: dragon, scale: 1.04, headHex: '#3ec49a', bodyHex: '#2ca482', tailHex: '#50d8b6', tailTipHex: '#235c50', ringDark: 'rgba(20,56,48,0.68)', ringLight: 'rgba(218,255,240,0.75)', spineLight: 'rgba(235,255,244,0.65)', thoraxStripe: '#f6e878', headInt: 0x3ac298, accentInt: 0xf4e472, eyeInt: 0x164a42, eyeGlowInt: 0x4ae0c8, wingInner: 'rgba(220,255,248,0.88)', wingOuter: 'rgba(178,242,236,0.58)', wingTip: 'rgba(235,255,252,0.82)', costaHex: '#d4f6e8', veinSoft: 'rgba(120,200,190,0.45)', stigmaHex: '#247468', ph: 0.4, rx: 1.85, rz: 1.35, by: HOVER.y },
      // 2. 赤茜红蜻蜓（秋日朱红渐变尾+暖金胸斜纹+琥珀微红翼尖）
      { holder: group(ctx.animalRoot, HOVER.x - 0.45, 0.54, HOVER.z - 0.25), scale: 0.96, headHex: '#f06244', bodyHex: '#d94832', tailHex: '#f45e3c', tailTipHex: '#8a1e18', ringDark: 'rgba(92,22,16,0.62)', ringLight: 'rgba(255,222,188,0.72)', spineLight: 'rgba(255,232,202,0.62)', thoraxStripe: '#ffd478', headInt: 0xea583c, accentInt: 0xffcc6e, eyeInt: 0x621c14, eyeGlowInt: 0xff8a5c, wingInner: 'rgba(255,242,222,0.88)', wingOuter: 'rgba(255,216,184,0.56)', wingTip: 'rgba(255,190,152,0.82)', costaHex: '#ffe2b8', veinSoft: 'rgba(218,136,96,0.42)', stigmaHex: '#b83222', ph: 2.5, rx: 1.65, rz: 1.20, by: HOVER.y + 0.08 },
      // 3. 琉璃星蓝蜓（钴蓝胸+银白斜条+冰蓝黑环尾）
      { holder: group(ctx.animalRoot, HOVER.x + 0.35, 0.58, HOVER.z + 0.32), scale: 0.94, headHex: '#4298e8', bodyHex: '#2e78cc', tailHex: '#68c4ff', tailTipHex: '#1c3e6e', ringDark: 'rgba(18,40,78,0.68)', ringLight: 'rgba(232,248,255,0.78)', spineLight: 'rgba(240,252,255,0.68)', thoraxStripe: '#d8f4ff', headInt: 0x3e92e4, accentInt: 0xd4f2ff, eyeInt: 0x163868, eyeGlowInt: 0x64d2ff, wingInner: 'rgba(228,248,255,0.88)', wingOuter: 'rgba(186,230,255,0.58)', wingTip: 'rgba(240,252,255,0.82)', costaHex: '#dff4ff', veinSoft: 'rgba(116,176,226,0.45)', stigmaHex: '#22589c', ph: 4.6, rx: 1.75, rz: 1.28, by: HOVER.y + 0.12 }
    ];
    const dfList = dfCfgs.map((c, idx) => ({
      ...c, m: createAnimeDragonfly(c.holder, c), action: 'hover_patrol', timer: 3.0 + idx * 1.2,
      px: HOVER.x + Math.cos(c.ph) * c.rx, py: c.by, pz: HOVER.z + Math.sin(c.ph) * c.rz,
      tx: HOVER.x, ty: c.by, tz: HOVER.z, yaw: 0, pitch: 0, hoverWait: 0.8 + idx * 0.5, skimT: -1, evadeT: 0, splashed: false,
      // 雨天/雪天/入夜统一按一条曲线飞走，天好了再飞回来
      away: createDeparture({ dx: (idx % 2 === 0 ? 1.5 : -1.2) + 0.6, dy: 2.4, dz: -2.6, outRate: 1.5, inRate: 1.25 })
    }));
    const triggerDfEvadeOne = (idx = 0) => {
      const d = dfList[clamp(idx, 0, dfList.length - 1)];
      if (!d) return;
      d.evadeT = 1.8;
      const a = Math.random() * TAU;
      d.tx = HOVER.x + Math.cos(a) * (d.rx + 0.35); d.tz = HOVER.z + Math.sin(a) * (d.rz + 0.35); d.ty = d.by + 0.42;
      showToast(`第 ${idx + 1} 号蜻蜓受惊折线急闪拉高，悬停观望！`);
    };
    let dfLastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - dfLastT)); dfLastT = t;
      const auto = (EnvState.mode === 'auto');
      for (let i = 0; i < dfList.length; i++) {
        const d = dfList[i];
        const manualAct = (i === 0 && !auto && EnvState.activeId === 'dragonfly_pond' && EnvState.lockedAction) ? EnvState.lockedAction : null;
        if (manualAct === 'dart_evade' && d.evadeT <= 0.1) {
          d.evadeT = 1.4; const a = Math.random() * TAU;
          d.tx = HOVER.x + Math.cos(a) * d.rx; d.tz = HOVER.z + Math.sin(a) * d.rz; d.ty = d.by + 0.36;
        }
        d.evadeT = Math.max(0, d.evadeT - dt);
        // 恶劣天气（雨/太阳雨/雷暴/雪）与入夜都飞走；晴、强风、雪后初霁留在塘边
        const dfGone = (auto && !manualAct && (isHarshWeather() || EnvState.time === 'night'));
        const awayK = d.away.update(dt, dfGone);
        const act = d.evadeT > 0.05 ? 'dart_evade' : (manualAct || d.action);

        const _dfSurf = (ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ctx.poolY;
        const _dfBed = (typeof pondDepthAt === 'function') ? pondDepthAt(d.px, d.pz) : _dfSurf - 0.4;
        const _dynBy = Math.max(_dfSurf, _dfBed) + 0.38 + (i % 3) * 0.06;
        if (act === 'skim_water') {
          if (d.skimT < 0) { d.skimT = 0; d.splashed = false; }
          d.skimT += dt;
          const u = clamp(d.skimT / 2.2, 0, 1);
          const ang = d.ph + u * 2.2;
          d.tx = HOVER.x + Math.cos(ang) * (d.rx * 0.65);
          d.tz = HOVER.z + Math.sin(ang) * (d.rz * 0.65);
          // 俯冲至实时动态水面尾尖轻点，激起真实涟漪后迅速拉起！
          const dip = Math.sin(u * Math.PI);
          d.ty = mix(_dynBy, _dfSurf + 0.055, dip * dip);
          if (u > 0.46 && !d.splashed) {
            d.splashed = true;
            StudioVFX.spawnSplash(d.px, _dfSurf, d.pz, 6);
            if (ctx.water && typeof ctx.water.spawnSwimRipple === 'function') ctx.water.spawnSwimRipple(d.px, d.pz, 0.55);
          }
          if (u >= 1) { d.skimT = -1; if (auto || i > 0) d.action = 'hover_patrol'; }
        } else if (act === 'reed_rest' && REED_PERCHES.length) {
          const perch = REED_PERCHES[i % REED_PERCHES.length];
          // 若停落点未被水淹没，脚爪直接贴合枯木/大石真实表面；若涨水被淹则保持低空悬停不折翅
          const flooded = (_dfSurf > perch.y - 0.03);
          d.tx = perch.x; d.ty = flooded ? (_dfSurf + 0.24) : perch.y; d.tz = perch.z;
        } else if (act === 'hover_patrol') {
          d.skimT = -1;
          d.hoverWait -= dt;
          if (d.hoverWait <= 0) {
            const a = Math.random() * TAU, r = 0.35 + Math.random() * 0.65;
            d.tx = HOVER.x + Math.cos(a) * d.rx * r;
            d.tz = HOVER.z + Math.sin(a) * d.rz * r;
            d.ty = _dynBy + (Math.random() - 0.5) * 0.16;
            d.hoverWait = 1.4 + Math.random() * 1.1;
          } else {
            // 水位变动时平滑抬升/回落当前目标高度，永不入水或悬空过高
            d.ty = mix(d.ty, _dynBy, Math.min(1, dt * 3.0));
          }
        }

        const speedK = (act === 'dart_evade') ? 9.5 : (act === 'skim_water' ? 6.5 : 5.2);
        // 期望位置 = 巡塘锚点 + 离场偏移；朝向按「到期望点的方向」转，未对齐（>90°）就不挪，
        // 于是「悬停掉头 → 疾掠过去」，这正是真实蜻蜓的节拍，也不可能倒着飞。
        const [aox, aoy, aoz] = d.away.offset(awayK);
        const wantX = d.tx + aox, wantY = d.ty + aoy, wantZ = d.tz + aoz;
        const ix = wantX - d.px, iz = wantZ - d.pz;
        let dfGate = 1;
        if (Math.hypot(ix, iz) > 1e-4) {
          const wantYaw = HK.Face.yawForDir(ix, iz, 'z');
          dfGate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - d.yaw)));
          d.yaw = HK.Face.turnYaw(d.yaw, wantYaw, 13.0, dt);
        }
        const fk = (1 - Math.exp(-dt * speedK)) * dfGate;
        const prevPX = d.px, prevPZ = d.pz;
        // 位置也要限速：fk 是指数逼近，目标点一跳（换动作/离场）就会「一步跨过半张塘」——
        // 实测单帧 0.31m，肉眼就是瞬移。水平 3.2 m/s、垂直 2.0 m/s 封顶。
        let mvx = (wantX - d.px) * fk, mvy = (wantY - d.py) * fk, mvz = (wantZ - d.pz) * fk;
        const hs = Math.hypot(mvx, mvz), capH = (act === 'dart_evade' ? 4.6 : 3.2) * dt;
        if (hs > capH) { const k = capH / hs; mvx *= k; mvz *= k; }
        d.px += mvx;
        d.py += clamp(mvy, -2.0 * dt, 2.0 * dt);
        d.pz += mvz;
        d.holder.position.set(d.px, d.py, d.pz);
        d.holder.visible = d.away.visible();

        const spd = Math.hypot(d.px - prevPX, d.pz - prevPZ) / dt;
        const targetPitch = (act === 'skim_water' && d.skimT > 0.7 && d.skimT < 1.3) ? -0.32 : clamp(spd * 0.14, 0, 0.22);
        d.pitch = mix(d.pitch, targetPitch, Math.min(1, dt * 8.0));
        d.holder.rotation.set(d.pitch, d.yaw, 0);

        // 翅根交叉淡入：静息手势（±0.78/±0.72 定格）与振翅振荡是两套姿态，
        // 到达芦苇那一帧直接切会在 1/60 秒里跳 0.86 rad —— 这就是「翅膀一顿」。用 0.22s 混过去。
        const resting = (act === 'reed_rest' && Math.hypot(d.px - d.tx, d.pz - d.tz) < 0.06 && Math.abs(d.py - d.ty) < 0.04 && (_dfSurf <= d.ty - 0.03));
        const restFrom = (d.restK === undefined ? 0 : d.restK);
        d.restK = mix(restFrom, resting ? 1 : 0, Math.min(1, dt / 0.22));
        const wf = (act === 'dart_evade' || spd > 0.5) ? 46.0 : 34.0;
        // 相位必须**累积**：以前写的是 sin(t*wf)，而 wf 会随速度在 34/46 之间切，
        // 一切换 t*wf 就整体跳一次（实测翅膀单帧窜 0.5rad、角速度 136rad/s）——
        // 那正是「蜻蜓翅膀一顿」的真凶，跟交叉淡入无关。
        d.flapPh = (d.flapPh === undefined ? 0 : d.flapPh) + dt * wf;
        const wF = 0.14 + Math.sin(d.flapPh + d.ph) * 0.34;
        const wH = 0.14 + Math.sin(d.flapPh + d.ph - 1.5) * 0.32;
        d.m.foreWings[0].rotation.z = mix(-wF, -0.78, d.restK);
        d.m.foreWings[1].rotation.z = mix(wF, 0.78, d.restK);
        d.m.hindWings[0].rotation.z = mix(-wH, -0.72, d.restK);
        d.m.hindWings[1].rotation.z = mix(wH, 0.72, d.restK);

        if (auto || i > 0) {
          d.timer -= dt;
          if (d.timer <= 0) {
            // 常规循环 = 悬停急掠 / 点水 / 飞去芦苇旁歇一下（芦苇停落不再是「夜间专属」，
            // 而是白天也会出现的正常行为之一；夜里蜻蜓整体飞走）。
            // 换动作走群体脱同步令牌：三只不会同时俯冲点水、同时落苇。
            if (dfDesync.claim(i, t)) {
              const r = Math.random();
              d.action = r < 0.30 ? 'skim_water' : (r < 0.62 ? 'reed_rest' : 'hover_patrol');
              if (d.action === dfDesync.lastAct() && d.action !== 'hover_patrol') d.action = 'hover_patrol';
              d.timer = d.action === 'reed_rest' ? (5.4 + Math.random() * 2.2)
                : d.action === 'skim_water' ? (3.0 + Math.random() * 1.6)
                  : (3.2 + Math.random() * 2.5);
              dfDesync.commit(i, t, d.action, [3.0, 5.6]);
            } else d.timer = 0.15;
          }
        }
      }
    });

    return [
      { id: 'dragonfly_pond', name: '三渲二蜻蜓群(3变体)', loopActions: ['hover_patrol','skim_water','reed_rest'], interactActions: ['dart_evade'], actions: ['hover_patrol','skim_water','reed_rest','dart_evade'], root: dragon, targetOffsetY: 0.0, camOffset: V(0.0, 0.79, 1.70), getInfo: () => ({ state: dfList[0].evadeT > 0.05 ? 'dart_evade' : dfList[0].action, pos: [dragon.position.x, dragon.position.y, dragon.position.z] }), hitMembers: dfList.map((d, idx) => ({ obj: addHitSphere(d.holder, 0.26, 0, 0, 0), onHit: () => triggerDfEvadeOne(idx) })), interact: () => triggerDfEvadeOne(0),
        probe: () => dfList.map((d) => ({ yaw: +d.yaw.toFixed(3), k: +d.away.k.toFixed(2), vis: d.holder.visible !== false, act: d.evadeT > 0.05 ? 'dart_evade' : d.action, foreZ: d.m.wingSpanZ.fore, hindZ: d.m.wingSpanZ.hind, foreLeadZ: d.m.wingSpanZ.foreLeadZ, hindLeadZ: d.m.wingSpanZ.hindLeadZ })) },
    ];
  }

  return { createDragonfly };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather, HKAnimalCtx.data.sceneMap.pond.reedPerches);
Object.assign(globalThis, __dragonfly_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__dragonfly_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/dragonfly.js ========== */
/* ========== src/animals/bat.js ========== */
/* ============================================================================
 * bat.js —— 溶洞蝙蝠群（3 只独立精模：4 指骨波浪膜翼）
 * ----------------------------------------------------------------------------
 * 由 misc-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L265–L589 + entity L781
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","showToast"], 'bat.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __bat_exports = (function (ctx, scene, EnvState, animators, showToast) {
  function createBat() {
    // === v2.8 彻底推倒重构：溶洞蝙蝠群（3 只独立高精小蝙蝠：34×22 放样毛躯 + 雕塑大尖耳 + 琥珀红眼 + 真 4 指骨支撑波浪膜翼）===
    const createBatModel = (parentGrp, cfg) => {
      const bRoot = group(parentGrp, 0, 0, 0);
      bRoot.scale.setScalar(cfg.scale || 1.0);
      const hangPivot = group(bRoot, 0, 0, 0);
      // 倒挂坐标系：默认倒挂向下，脚爪在 y=0 扣住洞顶，头部在下方 y=-0.16
      const bodyGrp = group(hangPivot, 0, -0.095, 0);
      bodyGrp.rotation.set(Math.PI, Math.PI, 0); // 倒挂且面向 +Z 观察者！

      const batFurTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = cfg.furHex || '#362d34'; ctx.fillRect(0, 0, w, h);
        // 腹侧柔和暖灰棕绒毛
        const bg = ctx.createLinearGradient(w * 0.28, 0, w * 0.50, 0);
        bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, cfg.bellyHex || '#5a4c52');
        ctx.fillStyle = bg; ctx.fillRect(w * 0.28, h * 0.25, w * 0.22, h * 0.65);
        const bg2 = ctx.createLinearGradient(w * 0.50, 0, w * 0.72, 0);
        bg2.addColorStop(0, cfg.bellyHex || '#5a4c52'); bg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg2; ctx.fillRect(w * 0.50, h * 0.25, w * 0.22, h * 0.65);
      });
      const furMat = toon(0xffffff, { map: batFurTex });

      // 34×22 平行传输放样躯干+圆润蝠头（rigidHeadFromU=0.68 头部 100% 刚性绑定！）
      const loft = createSkinnedLoftBody(bodyGrp, furMat, [
        { p: [0, -0.072, 0.000], rw: 0.008, rh: 0.008, flat: 0.0 },
        { p: [0, -0.048, 0.002], rw: 0.026, rh: 0.024, flat: 0.0 },
        { p: [0, -0.006, 0.004], rw: 0.036, rh: 0.033, flat: 0.0 },
        { p: [0,  0.032, 0.004], rw: 0.030, rh: 0.028, flat: 0.0 },
        { p: [0,  0.058, 0.008], rw: 0.031, rh: 0.029, flat: 0.0 },
        { p: [0,  0.078, 0.016], rw: 0.022, rh: 0.020, flat: 0.0 },
        { p: [0,  0.086, 0.026], rw: 0.008, rh: 0.008, flat: 0.0 }
      ], 34, 22, 4, V(0, 1, 0), 0.68);
      const [, bChest, , bHead] = loft.bones;
      const [, pChest, , pHead] = loft.bonePos;

      // 头部五官（100% 物理深嵌头骨零悬空：一体双色耳 + 同心贴合眼睑壳 + 嵌入鼻尖/上唇小牙）
      const headAnc = group(bHead, 0, 0.060 - pHead.y, 0.008 - pHead.z);
      // 1) 一体顶点色蝙蝠大尖耳（粉红内耳直接烤在凹面顶点色上，彻底杜绝独立内耳片悬空分层！）
      const batEarMat = toon(0xffffff, { vertexColors: true });
      const ears = [];
      for (const sx of [-1, 1]) {
        const eg = group(headAnc, sx * 0.011, 0.009, -0.003);
        eg.rotation.set(-0.06, sx * 0.14, -sx * 0.22);
        const eGeo = createCuppedEarGeo(0.019, 0.036, 0.012);
        const ep = eGeo.attributes.position, en = eGeo.attributes.normal, ec = [];
        const cOut = new T.Color(0x2d252b), cIn = new T.Color(0x885462);
        for (let k = 0; k < ep.count; k++) {
          const nz = en.getZ(k), py = ep.getY(k), px = Math.abs(ep.getX(k));
          const isInner = (nz > 0.25 && py > 0.006 && py < 0.030 && px < 0.0075);
          const col = isInner ? cIn : cOut;
          ec.push(col.r, col.g, col.b);
        }
        eGeo.setAttribute('color', new T.Float32BufferAttribute(ec, 3));
        mesh(eGeo, batEarMat, eg, true, true);
        ears.push(eg);
      }
      // 2) 深嵌头骨的琥珀红眼 + 同心半球眼睑壳（不用平面外飘贴图，任何侧面 0 悬空！）
      const eyes = [];
      const batLidMat = toon(0x2d242a);
      const batIrisMat = toon(0xe65634);
      const batPupilMat = toon(0x161014);
      const batSpecMat = toon(0xffffff);
      for (const sx of [-1, 1]) {
        const eg = group(headAnc, sx * 0.0135, 0.0055, 0.0092);
        // 眼球深埋头骨一半，只露圆润外凸眼珠
        const ball = ellipsoid(eg, batIrisMat, 0, 0, 0, 0.0052, 0.0054, 0.0052, highResSphere);
        ellipsoid(eg, batPupilMat, sx * 0.0014, 0, 0.0036, 0.0028, 0.0032, 0.0024, highResSphere);
        ellipsoid(eg, batSpecMat, sx * 0.0022, 0.0018, 0.0044, 0.0012, 0.0012, 0.0012, highResSphere);
        // 同心紧贴眼睑壳（sleep 时旋转包住眼球，open 时藏入头骨后上方，0 悬空！）
        const lidGeo = new T.SphereGeometry(0.0058, 12, 10, 0, TAU, 0, Math.PI * 0.62);
        const lid = mesh(lidGeo, batLidMat, eg, false, false);
        const setMode = (mode) => {
          lid.visible = (mode === 'sleep');
          lid.rotation.set(Math.PI * 0.52, 0, 0);
        };
        setMode('sleep');
        eyes.push({ group: eg, setMode });
      }
      // 3) 紧嵌吻端的圆润小鼻尖 + 微凹小嘴 + 贴唇迷你犬齿（侧面绝不外凸悬空！）
      ellipsoid(headAnc, toon(0x523942), 0, 0.0022, 0.0155, 0.0046, 0.0038, 0.0042, highResSphere);
      ellipsoid(headAnc, toon(0x1c1418), 0, -0.0028, 0.0148, 0.0062, 0.0020, 0.0026, highResSphere);
      for (const sx of [-1, 1]) {
        const fGeo = new T.ConeGeometry(0.0011, 0.0028, 5); fGeo.rotateX(Math.PI);
        const fm = mesh(fGeo, toon(0xfaf6ee), headAnc, false, false);
        fm.position.set(sx * 0.0036, -0.0032, 0.0152);
      }

      // === 核心：真·双态翼手目膜翼（收拢裹身披风 + 展开 4 指骨支撑三连月牙波浪翼膜！）===
      const memTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#3e2d38'); g.addColorStop(0.6, '#4c3542'); g.addColorStop(1, '#2a1f28');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        // 半透翼膜血管细脉纹
        ctx.strokeStyle = 'rgba(118,74,88,0.42)'; ctx.lineWidth = 2.2;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath(); ctx.moveTo(w * 0.35, 0); ctx.quadraticCurveTo(w * (0.2 + i * 0.14), h * 0.55, w * (0.1 + i * 0.17), h); ctx.stroke();
        }
      });
      const memMat = toon(0xffffff, { map: memTex, transparent: true, opacity: 0.90, side: T.DoubleSide });
      const boneMat = toon(0x241d22);

      const createBatWing = (side) => {
        const wRoot = group(bChest, side * 0.030, 0.015 - pChest.y, 0.002 - pChest.z);

        // A. 收拢倒挂态：表面共形裹身披风膜翼（贴合躯干成经典倒挂茧形）
        const cloakPivot = group(wRoot, 0, 0, 0);
        const cGeo = new T.SphereGeometry(0.044, 16, 14, side > 0 ? -0.3 : Math.PI - 1.5, 1.8, 0.25, Math.PI * 0.72);
        cGeo.scale(0.95, 1.55, 1.05);
        const cloakMesh = mesh(cGeo, memMat, cloakPivot, true, true);
        cloakMesh.position.set(-side * 0.022, -0.025, 0.004);

        // B. 展开飞翔态：3 节臂骨 + 4 根放射状翼指骨 + 三连月牙缺口扇形翼膜！
        const openPivot = group(wRoot, 0, 0, 0);
        const memShape = new T.Shape();
        memShape.moveTo(0, 0.022);
        memShape.quadraticCurveTo(0.085, 0.068, 0.185, 0.056); // 前缘臂骨到翼尖
        // 经典三连月牙波浪后缘！
        memShape.quadraticCurveTo(0.142, 0.008, 0.132, -0.052);
        memShape.quadraticCurveTo(0.095, -0.016, 0.072, -0.062);
        memShape.quadraticCurveTo(0.036, -0.024, 0.000, -0.068);
        memShape.closePath();
        const mGeo = new T.ShapeGeometry(memShape, 12);
        const mp = mGeo.attributes.position, muv = [];
        for (let i = 0; i < mp.count; i++) muv.push(clamp(mp.getX(i) / 0.19, 0, 1), clamp(0.5 - mp.getY(i) / 0.14, 0, 1));
        mGeo.setAttribute('uv', new T.Float32BufferAttribute(muv, 2));
        if (side < 0) mGeo.scale(-1, 1, 1);
        mesh(mGeo, memMat, openPivot, true, true);
        // 4 根清晰立体翼指骨 + 拇指小爪
        const s = side;
        cylinder(openPivot, boneMat, [0, 0.020, 0], [s * 0.088, 0.056, 0.002], 0.0036, 6);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.185, 0.056, 0], 0.0026, 6);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.132, -0.052, 0], 0.0022, 5);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.072, -0.062, 0], 0.0020, 5);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.086, 0.068, 0.006], 0.0018, 4); // 翼缘小拇指钩

        // mode: 'hang'(倒挂原地拍翼) | 'fly'(平飞状态：bodyGrp 绕 X 转 90° 平放，上下拍翼必须绕局部 Y 轴 + 上抬收折减阻！)
        const setPose = (openK, flapVal, isFlying = false, upTuck = 0) => {
          const ok = clamp(openK, 0, 1);
          cloakPivot.visible = ok < 0.45;
          openPivot.visible = ok >= 0.25;
          if (cloakPivot.visible) cloakPivot.scale.setScalar(clamp(1 - ok * 1.8, 0.01, 1));
          if (openPivot.visible) {
            const baseSc = clamp((ok - 0.25) / 0.75, 0.08, 1);
            if (isFlying) {
              // 平飞空气动力学：绕局部 Y 轴上下猛力扑翼 + 下拍前推微倾 + 上抬时收折翼展减阻！
              openPivot.scale.set(baseSc * (1 - upTuck * 0.20), 1, 1);
              openPivot.rotation.set(0.12 - flapVal * 0.22, side * flapVal, side * (0.14 - flapVal * 0.18));
            } else {
              // 倒挂原地威慑拍翼：向前方扇动
              openPivot.scale.set(baseSc, 1, 1);
              openPivot.rotation.set(0.16, -side * (0.18 + flapVal * 0.55), side * flapVal * 0.28);
            }
          }
        };
        setPose(0, 0);
        return { setPose };
      };
      const wL = createBatWing(-1), wR = createBatWing(1);

      // 倒挂钩爪（大腿根深嵌于臀部 y=-0.044 内侧，配绒毛大腿过渡，顺延至岩顶 y=-0.098 紧抓，零悬空断开！）
      for (const sx of [-1, 1]) {
        ellipsoid(bodyGrp, furMat, sx * 0.012, -0.052, 0.001, 0.008, 0.012, 0.008, highResSphere);
        cylinder(bodyGrp, boneMat, [sx * 0.011, -0.046, 0.001], [sx * 0.013, -0.097, 0], 0.0032, 6);
        for (const tz of [-0.006, 0.0, 0.006]) cylinder(bodyGrp, boneMat, [sx * 0.013, -0.096, 0], [sx * 0.013, -0.102, tz], 0.0017, 4);
      }

      return { bRoot, hangPivot, bodyGrp, ears, eyes, wL, wR };
    };

    // 独立溶洞钟乳石岩顶拱棚（z=-3.35 远离电线不重叠，3 只蝙蝠脚爪 100% 紧抓在岩顶底面绝不悬空！）
    // 倒挂点来自场景清单：洞口跟着场景走（以前写死 -0.35/1.65/-3.35）
    const BAT = ctx.anchor('cave.batRoost', 'bat.js');
    const bat = group(ctx.animalRoot, BAT.x, BAT.y, BAT.z, 'cave_bat');
    // 出洞盘旋的圈大小/爬升/下坠来自场景清单（主场景把 air.scale 调大就是绕地图一圈）
    const BATF = ctx.sceneMap.air.bat;
    const batAir = () => (ctx.sceneMap.air.scale || 1);
    const caveRockMat = toon(0x5a565e);
    const caveDarkMat = toon(0x444048);
    // 顶部岩棚横梁 + 左侧/右侧天然溶洞石柱支脚
    ellipsoid(bat, caveRockMat,  0.00, 0.14, 0.00, 0.82, 0.16, 0.34, highResSphere);
    ellipsoid(bat, caveDarkMat, -0.42, 0.11, 0.06, 0.36, 0.15, 0.24, highResSphere);
    ellipsoid(bat, caveDarkMat,  0.42, 0.13,-0.04, 0.36, 0.14, 0.24, highResSphere);
    cylinder(bat, caveRockMat, [-0.74, -1.65, -0.10], [-0.66, 0.12, -0.04], 0.12, 8);
    cylinder(bat, caveRockMat, [ 0.74, -1.65, -0.10], [ 0.66, 0.12, -0.04], 0.12, 8);
    // 3 根自然钟乳石小岩突，精准承接 3 只蝙蝠的倒挂钩爪（零悬空！）
    const batMembers = [
      { ox:  0.00, oy:  0.00, oz:  0.00, sc: 1.04, ph: 0.0, furHex: '#342b32', bellyHex: '#5a4c52' },
      { ox: -0.42, oy: -0.04, oz:  0.06, sc: 0.94, ph: 1.8, furHex: '#2e262e', bellyHex: '#4e4248' },
      { ox:  0.42, oy:  0.02, oz: -0.04, sc: 0.98, ph: 3.4, furHex: '#3c3238', bellyHex: '#625258' }
    ].map((c, idx) => {
      cylinder(bat, caveDarkMat, [c.ox, 0.14, c.oz], [c.ox, c.oy + 0.002, c.oz], 0.036, 7);
      const h = group(bat, c.ox, c.oy, c.oz);
      return { ...c, holder: h, m: createBatModel(h, c), panic: 0 };
    });
    const batSt = batMembers[0];
    let batLastT = 0;
    batMembers.forEach((b, idx) => { b.action = 'hang_sway'; b.timer = 2.8 + idx * 1.4; b.flyT = -1; b.lastSeq = -1; b.clicks = 0; b.clickDecay = 0; b.yawSm = 0; });
    const triggerBatOne = (idx = 0) => {
      const b = batMembers[clamp(idx, 0, batMembers.length - 1)];
      if (!b || b.flyT >= 0) return;
      b.clicks++;
      b.clickDecay = 5.0;
      if (b.clicks >= 3) {
        b.clicks = 0; b.flyT = 0; b.panic = 0;
        showToast(`第 ${idx + 1} 号蝙蝠被连点 3 次！松爪坠落半拍后展翼盘旋飞走，同伴继续安睡！`);
      } else {
        b.panic = 1.0;
        showToast(`第 ${idx + 1} 号蝙蝠受惊睁眼拍翼抗议（第 ${b.clicks}/3 次，再点 ${3 - b.clicks} 次这只就会飞走！）`);
      }
    };
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - batLastT)); batLastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === 'cave_bat') ? EnvState.lockedAction : null;

      for (let i = 0; i < batMembers.length; i++) {
        const b = batMembers[i];
        if (b.clickDecay > 0) { b.clickDecay -= dt; if (b.clickDecay <= 0) b.clicks = 0; }
        // 手动预览按钮仅触发第 0 只领头蝙蝠，绝不 3 只齐飞！
        if (i === 0 && lock === 'bat_fly_away' && b.lastSeq !== EnvState.actionSeq && b.flyT < 0) {
          b.lastSeq = EnvState.actionSeq; b.flyT = 0;
        }
        if (i === 0 && lock === 'panic_flap') b.panic = 1.0;
        b.panic = Math.max(0, b.panic - dt * 0.55);

        // 1) 单只真实蝙蝠飞行状态：松爪落体半拍(0~0.12) -> 水平展翼上下扑翼大弧线倾侧盘旋(0.12~0.84) -> 减速抬头后空翻 180° 精准勾回钟乳石(0.84~1.0)
        if (b.flyT >= 0) {
          b.flyT += dt;
          const totalFly = 5.6;
          const u = clamp(b.flyT / totalFly, 0, 1);
          const dirSign = (i === 1) ? -1 : 1;
          const prevP = b.holder.position.clone();
          let fx, fy, fz;
          if (u < 0.12) {
            // 阶段1：松爪自由落体坠落 0.24m + 展翼拉起
            const k = u / 0.12;
            fx = b.ox; fy = b.oy - Math.sin(k * Math.PI * 0.5) * BATF.drop * batAir(); fz = b.oz + k * BATF.push * batAir();
          } else if (u < 0.86) {
            // 阶段2：流畅大椭圆盘旋飞行 + 每次下拍自然升沉起伏（bobbing）
            const k = (u - 0.12) / 0.74;
            const ang = k * TAU;
            fx = b.ox + dirSign * Math.sin(ang) * BATF.rx * batAir();
            fz = b.oz + BATF.push * batAir() + (1 - Math.cos(ang)) * BATF.rz * batAir();
            fy = b.oy - BATF.drop * batAir() + Math.sin(k * Math.PI) * BATF.rise * batAir() + Math.sin(t * 16.0 + b.ph) * 0.025;
          } else {
            // 阶段3：减速拉升至钟乳石下方，抬头后空翻 180° 用后爪精准挂回！
            const k = (u - 0.86) / 0.14;
            const s = k * k * (3 - 2 * k);
            fx = mix(b.ox, b.ox, s);
            fz = mix(b.oz + BATF.push * batAir(), b.oz, s);
            fy = mix(b.oy - BATF.drop * batAir(), b.oy, s) - Math.sin(k * Math.PI) * 0.06;
          }
          b.holder.position.set(fx, fy, fz);
          const dv = b.holder.position.clone().sub(prevP);
          const hSpd = Math.hypot(dv.x, dv.z);
          if (hSpd > 0.001 && u > 0.08 && u < 0.88) {
            // 朝真实位移方向限速跟随（旧版是 dy*dt*10 的比例插值：起飞快、转角大时一帧 0.86rad）
            b.yawSm = HK.Face.turnYaw(b.yawSm, Math.atan2(dv.x, dv.z), 10.0, dt);
          } else {
            // 归位/挂回：朝向也限速回到倒挂的 0°，不再直接赋值
            b.yawSm = HK.Face.turnYaw(b.yawSm, 0, 8.0, dt);
          }
          b.holder.rotation.y = b.yawSm;
          // 身体姿态：倒挂(PI) -> 平飞(PI*0.52 略带爬升/俯冲角) -> 归巢后空翻回倒挂(PI)
          // pitchVel 由逐帧位移派生：盘旋换向那一帧会从 +0.22 直接翻到 −0.22
          // （实测一帧 0.35rad = 34.8rad/s）。先按 7.5rad/s 限速再进姿态。
          const pitchWant = clamp(-dv.y / Math.max(0.01, hSpd) * 0.35, -0.22, 0.22);
          b.pitchSm = (b.pitchSm === undefined) ? pitchWant : b.pitchSm + clamp(pitchWant - b.pitchSm, -7.5 * dt, 7.5 * dt);
          const pitchVel = b.pitchSm;
          const flipK = clamp(Math.min(u / 0.14, (1 - u) / 0.14), 0, 1);
          const smoothFlip = flipK * flipK * (3 - 2 * flipK);
          // 三条姿态通道统一限速 ≤7.5rad/s：起飞/归巢与「受惊拍翼」交接时，上一帧 bodyGrp
          // 可能还停在 π±0.34、挂点 z 0.11~0.22，直接按公式赋值就是一帧硬翻。
          const bg = b.m.bodyGrp.rotation;
          const bgX = mix(Math.PI, Math.PI * 0.42 + pitchVel, smoothFlip);
          const bgY = mix(Math.PI, 0, smoothFlip);
          bg.x += clamp(bgX - bg.x, -7.5 * dt, 7.5 * dt);
          bg.y += clamp(bgY - bg.y, -7.5 * dt, 7.5 * dt);
          bg.z += clamp(-bg.z, -7.5 * dt, 7.5 * dt);
          // 转弯自然倾侧（banking into turn）
          const batPivZ = -dirSign * 0.28 * smoothFlip;
          b.m.hangPivot.rotation.z += clamp(batPivZ - b.m.hangPivot.rotation.z, -7.5 * dt, 7.5 * dt);
          // 真实非对称蝙蝠扑翼：有力下拍(40%) + 略微收折上抬(60%)！
          const cyc = ((t * 2.9 + b.ph) % 1 + 1) % 1;
          const flapWave = cyc < 0.40 ? Math.cos((cyc / 0.40) * Math.PI) : -Math.cos(((cyc - 0.40) / 0.60) * Math.PI);
          const upTuck = cyc >= 0.40 ? Math.sin(((cyc - 0.40) / 0.60) * Math.PI) : 0;
          b.m.wL.setPose(1.0, flapWave * 0.72, true, upTuck);
          b.m.wR.setPose(1.0, flapWave * 0.72, true, upTuck);
          for (const e of b.m.eyes) e.setMode('open');
          if (u >= 1) {
            // 不硬写回倒挂姿态：这一刻 bodyGrp/挂点已由上面的限速收敛到 (π, π, 0)/(z→0)，
            // 硬写反而会在限速还没走完时二次跳一下。交给下一帧的倒挂分支各自限速收回。
            b.flyT = -1; b.holder.position.set(b.ox, b.oy, b.oz); b.yawSm = 0;
          }
          continue;
        }

        // 2) 倒挂原地态（受惊拍翼 / 抖耳张望 / 展膜伸懒腰 / 浅眠微晃）
        b.holder.position.set(b.ox, b.oy, b.oz);
        // 归巢最后一帧 yawSm 可能还有残差：直接清零就是一帧转身 → 限速收回
        b.holder.rotation.set(0, HK.Face.turnYaw(b.holder.rotation.y, 0, 7.5, dt), 0);
        // 本帧起始姿态：限速的统一起点，必须在任何人写姿态之前抓
        const prevBodyY = b.m.bodyGrp.rotation.y, prevPivZ = b.m.hangPivot.rotation.z;
        // 受惊拍翼时 bodyGrp 会左右摆头 π±0.34；这里**限速**收回 π，
        // 直接赋值就是切动作那一刻跳 0.34rad（实测就是蝙蝠「甩头」）。
        b.m.bodyGrp.rotation.set(Math.PI, HK.Face.turnYaw(prevBodyY, Math.PI, 8.0, dt), 0);
        // 同理：受惊拍翼会左右甩 pivot，直接清零就是 0.2rad 的跳
        b.m.hangPivot.rotation.z = mix(prevPivZ, 0, Math.min(1, dt * 9.0));
        const curAct = b.panic > 0.08 ? 'panic_flap' : ((i === 0 && lock && lock !== 'bat_fly_away') ? lock : b.action);

        if (curAct === 'panic_flap') {
          // 摆头幅度要**渐入**：受惊那一帧直接从 0 跳到 sin(...)*0.22 就是一次 0.13rad 的甩头。
          b.panicK = Math.min(1, (b.panicK || 0) + dt / 0.18);
          b.m.hangPivot.rotation.z = Math.sin(t * 11.0 + b.ph) * 0.22 * b.panicK;
          const fl = Math.sin(t * 17.0 + b.ph) * 0.78;
          b.m.wL.setPose(1.0, fl, false, 0);
          b.m.wR.setPose(1.0, fl, false, 0);
          for (const e of b.m.eyes) e.setMode('open');
        } else if (curAct === 'ear_twitch_peek') {
          b.m.hangPivot.rotation.z = Math.sin(t * 1.4 + b.ph) * 0.06;
          b.m.bodyGrp.rotation.y = Math.PI + Math.sin(t * 2.6 + b.ph) * 0.34;
          const tw = Math.sin(t * 24.0 + b.ph) * 0.14;
          if (b.m.ears && b.m.ears.length === 2) { b.m.ears[0].rotation.z = 0.22 + tw; b.m.ears[1].rotation.z = -0.22 - tw * 0.4; }
          b.m.wL.setPose(0.0, 0, false, 0); b.m.wR.setPose(0.0, 0, false, 0);
          for (const e of b.m.eyes) e.setMode('open');
        } else if (curAct === 'wing_stretch') {
          const stK = 0.5 + 0.5 * Math.sin(t * 2.2 + b.ph);
          b.m.hangPivot.rotation.z = Math.sin(t * 1.2 + b.ph) * 0.07;
          b.m.wL.setPose(stK * 0.85, 0.24 * stK, false, 0);
          b.m.wR.setPose(stK * 0.85, 0.24 * stK, false, 0);
          for (const e of b.m.eyes) e.setMode(stK > 0.5 ? 'open' : 'sleep');
        } else {
          b.m.hangPivot.rotation.z = Math.sin(t * 1.6 + b.ph) * 0.07;
          b.m.wL.setPose(0.0, 0, false, 0); b.m.wR.setPose(0.0, 0, false, 0);
          for (const e of b.m.eyes) e.setMode('sleep');
        }

        // 三套摆头手势（受惊/抖耳/展膜/浅眠）各写各的目标值，切动作那一帧必然跳一下。
        // 统一在末尾按 8rad/s 限速：不管前面赋的是多少，一帧最多动 8·dt。
        b.m.bodyGrp.rotation.y = HK.Face.turnYaw(prevBodyY, b.m.bodyGrp.rotation.y, 8.0, dt);
        b.m.hangPivot.rotation.z = prevPivZ + clamp(b.m.hangPivot.rotation.z - prevPivZ, -8.0 * dt, 8.0 * dt);

        if (auto || i > 0) {
          b.timer -= dt;
          if (b.timer <= 0) {
            // 三只蝙蝠共用脱同步令牌：不会三只同时抖耳/同时展膜
            if (batDesync.claim(i, t)) {
              const pool = ['hang_sway', 'hang_sway', 'ear_twitch_peek', 'wing_stretch'];
              b.action = batDesync.pick(i, pool);
              b.timer = 2.8 + Math.random() * 2.8;
              batDesync.commit(i, t, b.action, [2.6, 5.2]);
            } else b.timer = 0.15;
          }
        }
      }
    });

    return [
      { id: 'cave_bat', name: '溶洞蝙蝠群(3只真膜翼精模)', loopActions: ['hang_sway','ear_twitch_peek','wing_stretch'], interactActions: ['panic_flap','bat_fly_away'], actions: ['hang_sway','ear_twitch_peek','wing_stretch','panic_flap','bat_fly_away'], root: bat, targetOffsetY: -0.10, camOffset: V(0.42, -0.04, 0.72), getInfo: () => ({ state: batSt.flyT >= 0 ? 'bat_fly_away' : (batSt.panic > 0.08 ? 'panic_flap' : batSt.action), pos: [bat.position.x, bat.position.y, bat.position.z] }), hitMembers: batMembers.map((b, idx) => ({ obj: addHitSphere(b.holder, 0.20, 0, -0.10, 0), onHit: () => triggerBatOne(idx) })), interact: () => triggerBatOne(0) },
    ];
  }

  return { createBat };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.showToast);
Object.assign(globalThis, __bat_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__bat_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/bat.js ========== */
  });

  W.registerActorRecipe('butterflies', {
    packId: 'insects_cave', id: 'insects_and_dusk_flock', label: '三渲二彩蝶群（4 变体）',
    movementMode: 'air_perch', habitat: 'ground',
    build() { return createButterflies(); }
  });
  W.registerActorRecipe('dragonfly', {
    packId: 'insects_cave', id: 'dragonfly_pond', label: '三渲二蜻蜓群（3 变体）',
    movementMode: 'air_perch', habitat: 'water',
    build() { return createDragonfly(); }
  });
  W.registerActorRecipe('bat', {
    packId: 'insects_cave', id: 'cave_bat', label: '溶洞蝙蝠群（3 只真膜翼精模）',
    movementMode: 'air_perch', habitat: 'cave',
    build() { return createBat(); }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
