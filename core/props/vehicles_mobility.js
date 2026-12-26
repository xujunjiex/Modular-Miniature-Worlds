// ============================================================================
// core/props/vehicles_mobility.js — 【公共资产包】载具与移动器械包 (v2.0)
// 包含：bicycle（4款）/ shoppingCart（3款）/ handTruck（3款）
// 规范：L2 四级材质做旧 · 0 随机值 · 0 PointLight · 镂空防糊雪 · 精确贴地
// ============================================================================
(function registerVehiclesMobilityPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;

  // [Wave-2 DC optimization] Consolidate opaque front-side toon materials into a single
  // shared atlas material (texture tiles + per-mesh vertex tint). finalizeProp's guarded
  // flatten then collapses each guarded vehicle subtree to ONE draw call while preserving
  // the authored paint/metal/rubber/plate textures. Transparent glass, wind-animated foliage,
  // emissive and non-toon materials stay untouched; vintageCar may opt into absorbing its
  // static DoubleSide wheel-well liners (same atlas becomes DoubleSide).
  function _hkAtlasToonMaterials(root, opts) {
    if (!root || !root.isObject3D || typeof T === 'undefined' || !T.MeshToonMaterial) return false;
    if (typeof document === 'undefined' || !document.createElement) return false;
    const TILE = (opts && opts.tileSize) || 256;
    const allowDoubleSided = !!(opts && opts.allowDoubleSided);
    const skipMat = opts && typeof opts.skipMaterial === 'function' ? opts.skipMaterial : null;
    const meshes = [];
    root.traverse((o) => {
      if (!o || !o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.material) return;
      const mat = o.material;
      if (!mat.isMeshToonMaterial) return;
      if (mat.transparent || mat.depthWrite === false || mat.blending === T.AdditiveBlending) return;
      if (mat.side !== T.FrontSide && !(allowDoubleSided && mat.side === T.DoubleSide)) return;
      if (mat.alphaTest && mat.alphaTest > 0) return;
      if (mat.emissive && typeof mat.emissive.getHex === 'function' && mat.emissive.getHex() !== 0) return;
      // Never fold wind-animated foliage into the static atlas material.
      if (mat.userData && mat.userData.__toonOpts && Number(mat.userData.__toonOpts.wind) > 0) return;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.uv) return;
      if (skipMat && skipMat(mat, o)) return;
      meshes.push(o);
    });
    if (!meshes.length) return false;
    const tiles = [null];
    const tileByMap = new Map();
    const matTile = new Map();
    const matList = [];
    let sawDoubleSided = false;
    for (let i = 0; i < meshes.length; i++) {
      const mat = meshes[i].material;
      if (mat.side === T.DoubleSide) sawDoubleSided = true;
      if (matTile.has(mat)) continue;
      const img = (mat.map && mat.map.image && mat.map.image.width > 0) ? mat.map.image : null;
      let tile = 0;
      if (img) {
        const key = mat.map.uuid || mat.uuid;
        if (!tileByMap.has(key)) { tile = tiles.length; tiles.push(img); tileByMap.set(key, tile); }
        else tile = tileByMap.get(key);
      }
      matTile.set(mat, tile);
      matList.push(mat);
    }
    const tileCount = tiles.length;
    const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(tileCount))));
    const rows = Math.ceil(tileCount / cols);
    const cv = document.createElement('canvas');
    cv.width = cols * TILE; cv.height = rows * TILE;
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    for (let t = 1; t < tiles.length; t++) {
      const col = t % cols, row = (t / cols) | 0;
      try { ctx.drawImage(tiles[t], col * TILE, row * TILE, TILE, TILE); } catch (_e) {}
    }
    const atlasTex = new T.CanvasTexture(cv);
    atlasTex.colorSpace = T.SRGBColorSpace;
    atlasTex.wrapS = atlasTex.wrapT = T.ClampToEdgeWrapping;
    atlasTex.needsUpdate = true;
    let baseMat = meshes[0].material;
    for (let i = 0; i < matList.length; i++) {
      if ((matTile.get(matList[i]) || 0) !== 0) { baseMat = matList[i]; break; }
    }
    const atlasMat = (typeof HKP.cloneToonMaterial === 'function') ? HKP.cloneToonMaterial(baseMat) : baseMat.clone();
    atlasMat.map = atlasTex;
    if (atlasMat.color) atlasMat.color.setHex(0xffffff);
    atlasMat.vertexColors = true;
    atlasMat.transparent = false;
    atlasMat.blending = T.NormalBlending;
    atlasMat.depthWrite = true;
    atlasMat.alphaTest = 0;
    if (allowDoubleSided && sawDoubleSided) atlasMat.side = T.DoubleSide;
    atlasMat.needsUpdate = true;
    if (atlasMat.userData) {
      atlasMat.userData.noColorBake = true;
      delete atlasMat.userData.__hkSharedMat;
      delete atlasMat.userData.__hkWeatheredTint;
      delete atlasMat.userData.__hkWeatheredTexKey;
    }
    const geoCache = new Map();
    const tmpColor = new T.Color();
    for (let i = 0; i < meshes.length; i++) {
      const o = meshes[i];
      const mat = o.material;
      if (mat.map) {
        const rep = mat.map.repeat, off = mat.map.offset;
        if ((rep && (Math.abs(rep.x - 1) > 1e-3 || Math.abs(rep.y - 1) > 1e-3)) ||
            (off && (Math.abs(off.x) > 1e-3 || Math.abs(off.y) > 1e-3)) ||
            (mat.map.rotation && Math.abs(mat.map.rotation) > 1e-3)) {
          continue;
        }
      }
      const origUv = o.geometry && o.geometry.attributes && o.geometry.attributes.uv;
      if (origUv) {
        let outOfUnit = false;
        for (let k = 0; k < origUv.count; k++) {
          const u0 = origUv.getX(k), v0 = origUv.getY(k);
          if (u0 < -0.02 || u0 > 1.02 || v0 < -0.02 || v0 > 1.02) { outOfUnit = true; break; }
        }
        if (outOfUnit) continue;
      }
      const tile = matTile.get(mat) || 0;
      const colorKey = mat.color ? mat.color.getHexString() : 'ffffff';
      const ckey = o.geometry.uuid + '|' + tile + '|' + colorKey;
      let ng = geoCache.get(ckey);
      if (!ng) {
        ng = o.geometry.clone();
        const uv = ng.attributes.uv;
        const n = ng.attributes.position.count;
        const uvArr = new Float32Array(n * 2);
        const col0 = tile % cols, row0 = (tile / cols) | 0;
        const eps = 0.002;
        for (let k = 0; k < n; k++) {
          const u = uv ? Math.max(0, Math.min(1, uv.getX(k))) : 0.5;
          const v = uv ? Math.max(0, Math.min(1, uv.getY(k))) : 0.5;
          const uu = eps + u * (1 - 2 * eps);
          const vv = eps + v * (1 - 2 * eps);
          uvArr[k * 2] = (col0 + uu) / cols;
          uvArr[k * 2 + 1] = ((rows - 1 - row0) + vv) / rows;
        }
        ng.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
        if (mat.color) tmpColor.copy(mat.color); else tmpColor.setHex(0xffffff);
        const oldCol = ng.attributes.color;
        const colArr = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) {
          if (oldCol && oldCol.itemSize >= 3) {
            colArr[k * 3] = oldCol.getX(k) * tmpColor.r;
            colArr[k * 3 + 1] = oldCol.getY(k) * tmpColor.g;
            colArr[k * 3 + 2] = oldCol.getZ(k) * tmpColor.b;
          } else {
            colArr[k * 3] = tmpColor.r;
            colArr[k * 3 + 1] = tmpColor.g;
            colArr[k * 3 + 2] = tmpColor.b;
          }
        }
        ng.setAttribute('color', new T.BufferAttribute(colArr, 3));
        geoCache.set(ckey, ng);
      }
      o.geometry = ng;
      o.material = atlasMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
    return true;
  }

  // 共享：高精辐条车轮（橡胶胎 + 金属圈 + 12 根辐条标 noSnow: true）
  function buildSpokedWheel(target, tireMat, rimMat, R, tubeR, spokeCount) {
    const wg = group(target, 0, 0, 0);
    torus(wg, tireMat, 0, 0, 0, R, tubeR, 24);
    torus(wg, rimMat, 0, 0, 0, R - tubeR * 0.72, tubeR * 0.38, 22);
    const hub = cylinder(wg, rimMat, [0, 0, -0.028], [0, 0, 0.028], tubeR * 0.65, 10);
    hub.rotation.x = Math.PI * 0.5;
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * TAU;
      cylinder(wg, rimMat, [0, 0, 0], [Math.cos(a) * (R - tubeR), Math.sin(a) * (R - tubeR), 0], 0.004, 4);
    }
    return wg;
  }

  // ==================== 1. 昭和通勤自行车（bicycle · 4款 · L2 四级 · 0 随机） ====================
  function buildBicycle(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'mamachari'; // mamachari | roadClassic | deliveryBike | kidsBike

    const root = HKP.createPropRoot(parent, opts, `prop_bike_${variant}`);
    const rollG = group(root, 0, 0, 0, 'bk_roll');
    const rearWG = group(rollG, 0, 0, 0, 'bk_rearWheel');
    const frontWG = group(rollG, 0, 0, 0, 'bk_frontWheel');
    const frameG = group(rollG, 0, 0, 0, 'bk_frame');
    const handleG = group(rollG, 0, 0, 0, 'bk_handlebar');
    const saddleG = group(rollG, 0, 0, 0, 'bk_saddle');
    const driveG = group(rollG, 0, 0, 0, 'bk_drivetrain');
    const basketG = group(rollG, 0, 0, 0, 'bk_basket');
    const rackG = group(rollG, 0, 0, 0, 'bk_rack');
    const trainWheels = [];

    const isMama = variant === 'mamachari';
    const isDeliv = variant === 'deliveryBike';
    const isKids = variant === 'kidsBike';
    const sc = isKids ? 0.72 : 1.0;

    const frameHex = isMama ? 0x3a6e64 : (isDeliv ? 0x2a3c4e : (isKids ? 0xd89e2e : 0xb83c2e));
    const frameMat = HKP.makeWeatheredMat(frameHex, { seed: 701, weathering, style: 'paint' });
    const chromeMat = HKP.makeWeatheredMat(0xb8c0c6, { seed: 702, weathering, style: 'metal', noSnow: true });
    const tireMat = HKP.makeWeatheredMat(0x26282c, { seed: 703, weathering, style: 'rubber' });
    const leatherMat = HKP.makeWeatheredMat(0x5a3a26, { seed: 704, weathering, style: 'fabric' });
    const basketMat = HKP.makeWeatheredMat(0x7c848c, { seed: 705, weathering, style: 'metal', noSnow: true });

    const R = 0.31 * sc;
    const wb = 1.04 * sc; // 轴距
    const rx = -wb * 0.5, fx = wb * 0.5, wy = R + 0.025 * sc;
    const bbX = -0.06 * sc, bbY = wy - 0.04 * sc; // 五通
    const stX = -0.18 * sc, stY = wy + 0.44 * sc; // 座管顶
    const htX = fx - 0.14 * sc, htTopY = wy + 0.48 * sc, htBotY = wy + 0.33 * sc;

    // 1) 前后车轮 + 挡泥板
    const rw = buildSpokedWheel(rearWG, tireMat, chromeMat, R, 0.025 * sc, 12);
    rw.position.set(rx, wy, 0);
    const fw = buildSpokedWheel(frontWG, tireMat, chromeMat, R, 0.025 * sc, 12);
    fw.position.set(fx, wy, 0);

    // 挡泥板（前后半圆弧）
    const rFend = mesh(new T.TorusGeometry(R + 0.032 * sc, 0.016 * sc, 6, 16, Math.PI * 1.05), frameMat, rearWG, true, true);
    rFend.position.set(rx, wy, 0); rFend.rotation.z = Math.PI * 0.12;
    const fFend = mesh(new T.TorusGeometry(R + 0.032 * sc, 0.016 * sc, 6, 16, Math.PI * 0.82), frameMat, frontWG, true, true);
    fFend.position.set(fx, wy, 0); fFend.rotation.z = Math.PI * 0.25;

    // 2) 车架几何（按款区分低跨弯梁 vs 经典菱形 vs 加重双梁）
    const tubeR = (isDeliv ? 0.019 : 0.015) * sc;
    cylinder(frameG, frameMat, [bbX, bbY, 0], [stX, stY, 0], tubeR, 8); // 立管
    cylinder(frameG, frameMat, [htX, htBotY, 0], [htX, htTopY, 0], tubeR * 1.15, 8); // 头管
    // 后叉（上下叉双侧）
    for (const sz of [-0.045 * sc, 0.045 * sc]) {
      cylinder(frameG, frameMat, [bbX, bbY, sz * 0.4], [rx, wy, sz], tubeR * 0.72, 6);
      cylinder(frameG, frameMat, [stX, stY - 0.04 * sc, sz * 0.4], [rx, wy, sz], tubeR * 0.68, 6);
      // 前叉
      cylinder(frameG, frameMat, [htX, htBotY, sz * 0.4], [fx, wy, sz], tubeR * 0.75, 6);
    }
    if (isMama || isKids) {
      // 昭和买菜车/儿童车低跨弯梁
      curve(frameG, frameMat, [[htX, htBotY + 0.06 * sc, 0], [0.10 * sc, wy + 0.14 * sc, 0], [bbX, bbY + 0.04 * sc, 0]], tubeR * 1.05, 10, 8);
      if (isMama) {
        curve(frameG, frameMat, [[htX, htTopY - 0.04 * sc, 0], [0.12 * sc, wy + 0.24 * sc, 0], [stX + 0.04 * sc, wy + 0.16 * sc, 0]], tubeR * 0.78, 10, 6);
      }
    } else {
      // 菱形直梁 / 邮递加重双梁
      cylinder(frameG, frameMat, [stX, stY - 0.02 * sc, 0], [htX, htTopY - 0.02 * sc, 0], tubeR, 8);
      cylinder(frameG, frameMat, [bbX, bbY, 0], [htX, htBotY + 0.02 * sc, 0], tubeR * 1.08, 8);
      if (isDeliv) {
        cylinder(frameG, frameMat, [stX + 0.02 * sc, stY - 0.11 * sc, 0], [htX, htTopY - 0.10 * sc, 0], tubeR * 0.85, 8);
      }
    }
    // 侧撑脚架（直立停放时展开着地；侧倒放置或 kickstand:false 时自动收折贴合后下叉，避免脚撑单点顶起整车悬空）
    const kickstandFolded = (opts.kickstand === false) || Math.abs(opts.rx || 0) > 0.55;
    const ksEnd = kickstandFolded
      ? [rx - 0.20 * sc, wy - 0.03 * sc, 0.06 * sc]
      : [rx + 0.02 * sc, 0.01, 0.17 * sc];
    const kickstandMesh = cylinder(frameG, chromeMat, [rx + 0.08 * sc, wy - 0.02 * sc, 0.04 * sc], ksEnd, 0.009 * sc, 6);

    // 儿童车双侧辅助小轮
    if (isKids) {
      for (const tz of [-0.15, 0.15]) {
        cylinder(frameG, chromeMat, [rx, wy, tz * 0.3], [rx - 0.04, 0.085, tz], 0.008, 6);
        const tw = buildSpokedWheel(rearWG, tireMat, chromeMat, 0.075, 0.014, 6);
        tw.position.set(rx - 0.04, 0.085, tz);
        trainWheels.push(tw);
      }
    }

    // 3) 车把 + 握把 + 车铃
    const stemTopY = htTopY + 0.16 * sc;
    cylinder(handleG, chromeMat, [htX, htTopY, 0], [htX - 0.02 * sc, stemTopY, 0], 0.012 * sc, 8);
    if (isMama || isDeliv) {
      // 昭和后掠舒适弯把
      curve(handleG, chromeMat, [[htX - 0.10 * sc, stemTopY + 0.04 * sc, -0.24 * sc], [htX - 0.02 * sc, stemTopY + 0.02 * sc, -0.10 * sc], [htX - 0.02 * sc, stemTopY, 0], [htX - 0.02 * sc, stemTopY + 0.02 * sc, 0.10 * sc], [htX - 0.10 * sc, stemTopY + 0.04 * sc, 0.24 * sc]], 0.011 * sc, 12, 6);
      cylinder(handleG, tireMat, [htX - 0.07 * sc, stemTopY + 0.03 * sc, -0.18 * sc], [htX - 0.11 * sc, stemTopY + 0.042 * sc, -0.25 * sc], 0.016 * sc, 8);
      cylinder(handleG, tireMat, [htX - 0.07 * sc, stemTopY + 0.03 * sc, 0.18 * sc], [htX - 0.11 * sc, stemTopY + 0.042 * sc, 0.25 * sc], 0.016 * sc, 8);
    } else {
      cylinder(handleG, chromeMat, [htX - 0.02 * sc, stemTopY, -0.22 * sc], [htX - 0.02 * sc, stemTopY, 0.22 * sc], 0.011 * sc, 8);
      cylinder(handleG, tireMat, [htX - 0.02 * sc, stemTopY, -0.22 * sc], [htX - 0.02 * sc, stemTopY, -0.15 * sc], 0.015 * sc, 8);
      cylinder(handleG, tireMat, [htX - 0.02 * sc, stemTopY, 0.15 * sc], [htX - 0.02 * sc, stemTopY, 0.22 * sc], 0.015 * sc, 8);
    }
    ellipsoid(handleG, chromeMat, htX - 0.02 * sc, stemTopY + 0.028 * sc, 0.09 * sc, 0.022 * sc, 0.018 * sc, 0.022 * sc);

    // 4) 车座（配底部双镀铬减震弹簧 + 车头断电前车灯）
    cylinder(saddleG, chromeMat, [stX, stY, 0], [stX - 0.02 * sc, stY + 0.12 * sc, 0], 0.011 * sc, 8);
    rounded(saddleG, leatherMat, stX - 0.03 * sc, stY + 0.140 * sc, 0, 0.22 * sc, 0.046 * sc, 0.125 * sc, 0.018 * sc);
    for (const sz of [-0.036 * sc, 0.036 * sc]) {
      cylinder(saddleG, chromeMat, [stX - 0.07 * sc, stY + 0.095 * sc, sz], [stX - 0.07 * sc, stY + 0.125 * sc, sz], 0.011 * sc, 8);
    }
    // 断电老式镀铬前车灯（0 PointLight）+ 后挡泥板红色反光片
    const lampMat = HKP.makeWeatheredMat(0x9eaeb4, { seed: 706, weathering, style: 'glass', noSnow: true });
    const redReflMat = HKP.makeWeatheredMat(0xc42c24, { seed: 707, weathering: weathering * 0.5, style: 'plastic', noSnow: true });
    if (isMama || isDeliv) {
      const fLamp = cylinder(handleG, chromeMat, [htX + 0.04 * sc, htBotY - 0.02 * sc, 0], [htX + 0.10 * sc, htBotY - 0.02 * sc, 0], 0.026 * sc, 10);
      fLamp.rotation.z = Math.PI * 0.5;
      const fLens = mesh(new T.CircleGeometry(0.022 * sc, 10), lampMat, handleG, false, true);
      fLens.rotation.y = Math.PI * 0.5; fLens.position.set(htX + 0.102 * sc, htBotY - 0.02 * sc, 0);
    }
    box(rearWG, redReflMat, rx - (R + 0.042 * sc), wy + 0.06 * sc, 0, 0.014 * sc, 0.032 * sc, 0.022 * sc, false);

    // 5) 完整双侧牙盘曲柄 + 五通中轴 + 左右 180° 对称脚踏板 + 链罩（曲柄绕五通中轴随车轮真实联动旋转！）
    const bbAxle = cylinder(driveG, chromeMat, [bbX, bbY, -0.064 * sc], [bbX, bbY, 0.064 * sc], 0.011 * sc, 8);
    bbAxle.rotation.x = Math.PI * 0.5;
    if (isMama || isDeliv) {
      rounded(driveG, frameMat, (bbX + rx) * 0.5, wy - 0.015 * sc, 0.046 * sc, Math.abs(bbX - rx) + 0.10 * sc, 0.11 * sc, 0.022 * sc, 0.011 * sc);
    } else {
      cylinder(driveG, tireMat, [bbX, bbY + 0.068 * sc, 0.038 * sc], [rx, wy + 0.028 * sc, 0.038 * sc], 0.005 * sc, 6);
      cylinder(driveG, tireMat, [bbX, bbY - 0.068 * sc, 0.038 * sc], [rx, wy - 0.028 * sc, 0.038 * sc], 0.005 * sc, 6);
    }
    const crankG = group(driveG, bbX, bbY, 0, 'bk_crankPivot');
    const chainRing = cylinder(crankG, chromeMat, [0, 0, 0.032 * sc], [0, 0, 0.048 * sc], 0.078 * sc, 16);
    chainRing.rotation.x = Math.PI * 0.5;
    const rdx = 0.088 * sc, rdy = -0.112 * sc;
    cylinder(crankG, chromeMat, [0, 0, 0.062 * sc], [rdx, rdy, 0.062 * sc], 0.009 * sc, 8);
    const rSpindle = cylinder(crankG, chromeMat, [rdx, rdy, 0.056 * sc], [rdx, rdy, 0.125 * sc], 0.006 * sc, 6);
    rSpindle.rotation.x = Math.PI * 0.5;
    // 左右脚踏合并为 1 根共享 InstancedMesh；rPedal/lPedal 作为枢轴控制器保留逐帧反向旋转（保持水平）。
    const rPedal = group(crankG, rdx, rdy, 0.102 * sc, 'bk_pedalR');
    const lPedal = group(crankG, -rdx, -rdy, -0.102 * sc, 'bk_pedalL');
    const _pedalProtoHolder = new T.Group();
    const _pedalProto = rounded(_pedalProtoHolder, tireMat, 0, 0, 0, 0.082 * sc, 0.022 * sc, 0.066 * sc, 0.005 * sc);
    const pedalInst = new T.InstancedMesh(_pedalProto.geometry, tireMat, 2);
    pedalInst.name = 'bk_pedals';
    pedalInst.castShadow = true;
    pedalInst.receiveShadow = true;
    pedalInst.frustumCulled = false;
    crankG.add(pedalInst);
    cylinder(crankG, chromeMat, [0, 0, -0.062 * sc], [-rdx, -rdy, -0.062 * sc], 0.009 * sc, 8);
    const lSpindle = cylinder(crankG, chromeMat, [-rdx, -rdy, -0.125 * sc], [-rdx, -rdy, -0.056 * sc], 0.006 * sc, 6);
    lSpindle.rotation.x = Math.PI * 0.5;

    // 6) 前铁丝车筐（mamachari & deliveryBike）
    if (isMama || isDeliv) {
      const bx = fx + 0.02 * sc, by = htTopY - 0.03 * sc;
      const bw = 0.24 * sc, bh = 0.22 * sc, bd = 0.30 * sc;
      // 铁丝网筐骨架（noSnow: true）
      for (const yOff of [-bh * 0.5, 0, bh * 0.5]) {
        box(basketG, basketMat, bx, by + yOff, -bd * 0.5, bw, 0.008, 0.008, false);
        box(basketG, basketMat, bx, by + yOff, bd * 0.5, bw, 0.008, 0.008, false);
        box(basketG, basketMat, bx - bw * 0.5, by + yOff, 0, 0.008, 0.008, bd, false);
        box(basketG, basketMat, bx + bw * 0.5, by + yOff, 0, 0.008, 0.008, bd, false);
      }
      for (let i = -3; i <= 3; i++) {
        box(basketG, basketMat, bx + bw * 0.5, by, i * (bd / 7), 0.006, bh, 0.006, false);
        box(basketG, basketMat, bx - bw * 0.5, by, i * (bd / 7), 0.006, bh, 0.006, false);
        box(basketG, basketMat, bx, by - bh * 0.5, i * (bd / 7), bw, 0.006, 0.006, false);
      }
      for (let i = -2; i <= 2; i++) {
        box(basketG, basketMat, bx + i * (bw / 5), by, bd * 0.5, 0.006, bh, 0.006, false);
        box(basketG, basketMat, bx + i * (bw / 5), by, -bd * 0.5, 0.006, bh, 0.006, false);
      }
      cylinder(basketG, chromeMat, [fx, wy, 0.03 * sc], [bx, by - bh * 0.5, 0.05 * sc], 0.007 * sc, 6);
      cylinder(basketG, chromeMat, [fx, wy, -0.03 * sc], [bx, by - bh * 0.5, -0.05 * sc], 0.007 * sc, 6);
    }

    // 7) 后货架（mamachari & deliveryBike）
    let rackPolishMat = null;
    if (isMama || isDeliv) {
      const rW = isDeliv ? 0.24 : 0.16, rL = isDeliv ? 0.44 : 0.36;
      const ry = wy + R + 0.07 * sc;
      for (const rz of [-rW * 0.5, 0, rW * 0.5]) {
        cylinder(rackG, chromeMat, [rx - rL * 0.5, ry, rz], [rx + rL * 0.5, ry, rz], 0.008, 6);
      }
      for (const rxOff of [-rL * 0.5, 0, rL * 0.5]) {
        cylinder(rackG, chromeMat, [rx + rxOff, ry, -rW * 0.5], [rx + rxOff, ry, rW * 0.5], 0.008, 6);
      }
      for (const rz of [-rW * 0.45, rW * 0.45]) {
        cylinder(rackG, chromeMat, [rx, wy, rz * 0.5], [rx - rL * 0.35, ry, rz], 0.008, 6);
      }
      // prop_static_polish 在 finalize 之后继续向 bk_rack 追加两根支撑臂，并直接复用 racks 表面材质。
      // 给 racks 保留一份专用非 atlas 材质（原料染色 + 普通金属纹理 + raw UV），避免支臂采样到图集。
      rackPolishMat = (typeof HKP.cloneToonMaterial === 'function') ? HKP.cloneToonMaterial(chromeMat) : chromeMat;
      if (rackPolishMat.userData) rackPolishMat.userData.noColorBake = true;
      rackG.traverse((o) => { if (o && o.isMesh) o.material = rackPolishMat; });
    }

    // 真实推动与前后车轮 + 牙盘曲柄 + 辅助轮同步物理滚动（angle = -dist / R）
    const wheelOuterR = R + 0.025 * sc;
    const setBikeRoll = (t) => {
      const v = Math.max(0, Math.min(1, t));
      const dist = v * 1.25;
      rollG.position.x = dist;
      const wAng = -dist / wheelOuterR;
      rw.rotation.z = wAng;
      fw.rotation.z = wAng;
      const cAng = wAng * 0.48;
      crankG.rotation.z = cAng;
      rPedal.rotation.z = -cAng; // 脚踏板保持水平
      lPedal.rotation.z = -cAng;
      rPedal.updateMatrix();
      lPedal.updateMatrix();
      pedalInst.setMatrixAt(0, rPedal.matrix);
      pedalInst.setMatrixAt(1, lPedal.matrix);
      pedalInst.instanceMatrix.needsUpdate = true;
      for (const tw of trainWheels) tw.rotation.z = -dist / 0.089;
    };
    const itRoll = { id: 'roll', label: '推动/车轮滚动', type: 'slide', node: rollG, value: 0, setValue(v) { this.value = v; setBikeRoll(v); } };
    root.userData.interactables = [itRoll];
    root.userData.setOpen = (t = 0) => itRoll.setValue(t);
    itRoll.setValue(opts.openAmount ?? 0);

    // 显式精雕碰撞（v3.2 载具标杆：真实圆柱车轮 + 车架/车把/叉管胶囊 + 前车筐 5 面真中空薄壁，全部挂 rollG 同步滑动！）
    const bkCols = [
      // 前后车轮（轴向 3D 圆柱）
      HKP.colliderCylinder('wheel_rear',  [rx, wy, -0.036 * sc], [rx, wy, 0.036 * sc], R + 0.028 * sc, { node: rollG }),
      HKP.colliderCylinder('wheel_front', [fx, wy, -0.036 * sc], [fx, wy, 0.036 * sc], R + 0.028 * sc, { node: rollG }),
      // 车架主三角 / 前后叉 / 脚撑（3D 胶囊）
      HKP.colliderCapsule('seat_tube',   [bbX, bbY, 0], [stX - 0.02 * sc, stY + 0.12 * sc, 0], 0.022 * sc, { node: rollG }),
      HKP.colliderCapsule('head_stem',   [htX, htBotY, 0], [htX - 0.02 * sc, stemTopY, 0], 0.024 * sc, { node: rollG }),
      HKP.colliderCapsule('front_fork',  [htX, htBotY, 0], [fx, wy, 0], 0.024 * sc, { node: rollG }),
      HKP.colliderCapsule('chain_stay',  [bbX, bbY, 0], [rx, wy, 0], 0.026 * sc, { node: rollG }),
      HKP.colliderCapsule('seat_stay',   [stX, stY - 0.04 * sc, 0], [rx, wy, 0], 0.024 * sc, { node: rollG }),
      HKP.colliderCapsule('kickstand',   [rx + 0.08 * sc, wy - 0.02 * sc, 0.04 * sc], ksEnd, 0.014 * sc, { node: rollG }),
      // 五通牙盘与脚踏圆柱
      HKP.colliderCylinder('drivetrain', [bbX, bbY, -0.115 * sc], [bbX, bbY, 0.115 * sc], 0.095 * sc, { node: rollG }),
      // 鞍座紧凑 OBB
      { id: 'saddle', kind: 'solid', shape: 'obb', node: rollG, box: [stX - 0.14 * sc, stX + 0.08 * sc, stY + 0.105 * sc, stY + 0.17 * sc, -0.068 * sc, 0.068 * sc] },
    ];
    if (isMama || isKids) {
      bkCols.push(HKP.colliderCapsule('down_tube_0', [htX, htBotY + 0.06 * sc, 0], [0.10 * sc, wy + 0.14 * sc, 0], 0.022 * sc, { node: rollG }));
      bkCols.push(HKP.colliderCapsule('down_tube_1', [0.10 * sc, wy + 0.14 * sc, 0], [bbX, bbY + 0.04 * sc, 0], 0.022 * sc, { node: rollG }));
      if (isMama) {
        bkCols.push(HKP.colliderCapsule('mid_tube_0', [htX, htTopY - 0.04 * sc, 0], [0.12 * sc, wy + 0.24 * sc, 0], 0.018 * sc, { node: rollG }));
        bkCols.push(HKP.colliderCapsule('mid_tube_1', [0.12 * sc, wy + 0.24 * sc, 0], [stX + 0.04 * sc, wy + 0.16 * sc, 0], 0.018 * sc, { node: rollG }));
      }
    } else {
      bkCols.push(HKP.colliderCapsule('top_tube',  [stX, stY - 0.02 * sc, 0], [htX, htTopY - 0.02 * sc, 0], 0.022 * sc, { node: rollG }));
      bkCols.push(HKP.colliderCapsule('down_tube', [bbX, bbY, 0], [htX, htBotY + 0.02 * sc, 0], 0.024 * sc, { node: rollG }));
    }
    if (isMama || isDeliv) {
      // 后掠弯把左右两段胶囊
      bkCols.push(HKP.colliderCapsule('handle_l', [htX - 0.02 * sc, stemTopY, 0], [htX - 0.11 * sc, stemTopY + 0.042 * sc, -0.25 * sc], 0.022 * sc, { node: rollG }));
      bkCols.push(HKP.colliderCapsule('handle_r', [htX - 0.02 * sc, stemTopY, 0], [htX - 0.11 * sc, stemTopY + 0.042 * sc,  0.25 * sc], 0.022 * sc, { node: rollG }));
      // 前铁丝车筐：真中空 5 面薄壁（底 + 四壁 hollow_wall，顶敞开！）
      const bx = fx + 0.02 * sc, by = htTopY - 0.03 * sc;
      const bw = 0.24 * sc, bh = 0.22 * sc, bd = 0.30 * sc;
      bkCols.push(...HKP.colliderHollowBox('front_basket', bx - bw * 0.5, bx + bw * 0.5, by - bh * 0.5, by + bh * 0.5, -bd * 0.5, bd * 0.5, { wallT: 0.018 * sc, node: rollG }));
      // 后货架薄板
      const rW = isDeliv ? 0.24 : 0.16, rL = isDeliv ? 0.44 : 0.36;
      const ry = wy + R + 0.07 * sc;
      bkCols.push({ id: 'rear_rack', kind: 'climbable', shape: 'obb', node: rollG, box: [rx - rL * 0.5, rx + rL * 0.5, ry - 0.015, ry + 0.015, -rW * 0.5, rW * 0.5] });
    } else {
      bkCols.push(HKP.colliderCapsule('handlebar', [htX - 0.02 * sc, stemTopY, -0.23 * sc], [htX - 0.02 * sc, stemTopY, 0.23 * sc], 0.020 * sc, { node: rollG }));
    }
    if (isKids) {
      for (const tz of [-0.15, 0.15]) {
        bkCols.push(HKP.colliderCylinder(tz < 0 ? 'train_wheel_l' : 'train_wheel_r', [rx - 0.04, 0.085, tz - 0.018], [rx - 0.04, 0.085, tz + 0.018], 0.090, { node: rollG }));
      }
    }
    root.userData.colliders = bkCols;
    root.userData.__hkAllowGuardedFlatten = true;
    // Only nodes the closure moves independently: rollG translates, wheels/crank/pedals rotate.
    // Other authored groups (handlebar/saddle/basket/rack) stay static relative to rollG and merge into it.
    // racks are kept as a merge context for the two variants whose post-finalize support arms look up
    // the rack's surface material; kidsBike's kickstand is removed by post-finalize polish.
    const bikeDyn = [rollG, crankG, rw, fw, rPedal, lPedal, pedalInst].concat(trainWheels);
    if (isMama || isDeliv) bikeDyn.push(rackG);
    if (isKids && kickstandMesh) bikeDyn.push(kickstandMesh);
    root.userData.__hkDynamicParts = bikeDyn;
    // rackPolishMat must stay off the atlas so post-finalize polish arms keep valid UVs.
    _hkAtlasToonMaterials(root, { skipMaterial: (mat) => mat === rackPolishMat });
    HKP.snapToGround(root, 0);

    // Static overview: bicycle is a fixed authored display prop (colliders bound to rollG; no dynamic body).
    const _bikeLabels = {
      mamachari: '昭和买菜车',
      roadClassic: '复古公路车',
      deliveryBike: '重型送货车',
      kidsBike: '儿童自行车',
    };
    const _bikeLabel = opts.name || _bikeLabels[variant] || '自行车';
    if (!opts.name) root.name = _bikeLabel;

    return HKP.finalizeProp(root, { rearWheel: rearWG, frontWheel: frontWG, frame: frameG, handlebar: handleG, saddle: saddleG, drivetrain: driveG, basket: basketG, rack: rackG }, 'vehicles_mobility/bicycle', seed, weathering);
  }


  // ==================== 3. 超市手推车与提篮（shoppingCart · 重构标准悬臂梯形车架 + 下层置物架 + 真实脚轮叉架） ====================
  function buildShoppingCart(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'cartStandard'; // cartStandard | handBasket | basketStack

    const root = HKP.createPropRoot(parent, opts, `prop_cart_${variant}`);
    const rollG = group(root, 0, 0, 0, 'sc_roll');
    const frameG = group(rollG, 0, 0, 0, 'sc_frame');
    const wheelsG = group(rollG, 0, 0, 0, 'sc_wheels');
    const basketG = group(rollG, 0, 0, 0, 'sc_basket');
    const childG = group(rollG, 0, 0, 0, 'sc_childSeat');
    const handleG = group(rollG, 0, 0, 0, 'sc_handle');
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [rollG];

    const chromeMat = HKP.makeWeatheredMat(0xc0c8ce, { seed: 721, weathering, style: 'metal', noSnow: true });
    const redPlasMat = HKP.makeWeatheredMat(0xc43c2c, { seed: 722, weathering, style: 'plastic' });
    const greenPlasMat = HKP.makeWeatheredMat(0x2e6e54, { seed: 723, weathering, style: 'plastic', noSnow: true });
    const tireMat = HKP.makeWeatheredMat(0x26282c, { seed: 724, weathering, style: 'rubber' });

    const buildOneBasket = (target, hTarget, ty) => {
      const bg = group(target, 0, ty, 0);
      const W = 0.44, D = 0.30, H = 0.22;
      rounded(bg, greenPlasMat, 0, 0.012, 0, W - 0.04, 0.018, D - 0.04, 0.005);
      box(bg, greenPlasMat, 0, H, -D * 0.5, W, 0.022, 0.018, true);
      box(bg, greenPlasMat, 0, H, D * 0.5, W, 0.022, 0.018, true);
      box(bg, greenPlasMat, -W * 0.5, H, 0, 0.018, 0.022, D, true);
      box(bg, greenPlasMat, W * 0.5, H, 0, 0.018, 0.022, D, true);
      box(bg, greenPlasMat, 0, H * 0.5, -D * 0.48, W - 0.02, 0.012, 0.010, false);
      box(bg, greenPlasMat, 0, H * 0.5, D * 0.48, W - 0.02, 0.012, 0.010, false);
      for (let i = -4; i <= 4; i++) {
        box(bg, greenPlasMat, i * 0.048, H * 0.5, -D * 0.48, 0.010, H - 0.02, 0.010, false);
        box(bg, greenPlasMat, i * 0.048, H * 0.5, D * 0.48, 0.010, H - 0.02, 0.010, false);
      }
      for (let i = -2; i <= 2; i++) {
        box(bg, greenPlasMat, -W * 0.48, H * 0.5, i * 0.056, 0.010, H - 0.02, 0.010, false);
        box(bg, greenPlasMat, W * 0.48, H * 0.5, i * 0.056, 0.010, H - 0.02, 0.010, false);
      }
      const hMat = HKP.makeWeatheredMat(0xd4d2c8, { seed: 725, weathering, style: 'plastic', noSnow: true });
      for (const sgn of [-1, 1]) {
        curve(hTarget, hMat, [[-0.14, ty + H, sgn * D * 0.48], [-0.12, ty + H + 0.02, sgn * (D * 0.48 - 0.05)], [0.12, ty + H + 0.02, sgn * (D * 0.48 - 0.05)], [0.14, ty + H, sgn * D * 0.48]], 0.008, 8, 5);
      }
    };

    if (variant === 'handBasket') {
      buildOneBasket(basketG, handleG, 0);
      // 显式精雕碰撞（v3.2 开口容器标杆）：5 面真中空薄壁（底板 + 四壁 hollow_wall），顶部完全敞开！
      root.userData.colliders = [
        ...HKP.colliderHollowBox('hand_basket', -0.225, 0.225, 0.0, 0.232, -0.155, 0.155, { wallT: 0.020, bottomT: 0.022, node: rollG }),
      ];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { basket: basketG, handle: handleG }, 'vehicles_mobility/shoppingCart', seed, weathering);
    } else if (variant === 'basketStack') {
      for (let i = 0; i < 5; i++) buildOneBasket(basketG, handleG, i * 0.058);
      // 显式精雕碰撞（v3.2）：底层 4 只叠压实心基底 + 顶层第 5 只篮保留真中空开口！
      root.userData.colliders = [
        { id: 'stack_base', kind: 'solid', shape: 'obb', node: rollG, box: [-0.225, 0.225, 0.0, 0.245, -0.155, 0.155] },
        ...HKP.colliderHollowBox('stack_top', -0.225, 0.225, 0.235, 0.464, -0.155, 0.155, { wallT: 0.020, hasBottom: false, node: rollG }),
      ];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { basket: basketG, handle: handleG }, 'vehicles_mobility/shoppingCart', seed, weathering);
    }

    // cartStandard（重构真实超市手推车结构：前窄后宽梯形悬臂底盘 + 真实脚轮叉架 + 下层重物网架 + 前斜缩梯形金属网篮 + 完整儿童座椅）
    const baseY = 0.135;
    const xRear = -0.42, xFront = 0.40;
    const wRear = 0.255, wFront = 0.210; // 前窄后宽可嵌套真实比例

    // 1) 4 个真实万向脚轮总成（顶安装板 + 双侧叉脚 + 轮轴 + 橡胶轮 + 银轮心）
    const casters = [
      [xRear + 0.02, -wRear], [xRear + 0.02, wRear],
      [xFront - 0.02, -wFront], [xFront - 0.02, wFront]
    ];
    const scWheelPivots = [];
    for (const [wx, wz] of casters) {
      box(wheelsG, chromeMat, wx, baseY - 0.012, wz, 0.044, 0.008, 0.044, false); // 安装板
      for (const fz of [-0.016, 0.016]) {
        cylinder(wheelsG, chromeMat, [wx, baseY - 0.016, wz + fz], [wx - 0.015, 0.052, wz + fz], 0.005, 6);
      }
      const ax = cylinder(wheelsG, chromeMat, [wx - 0.015, 0.052, wz - 0.020], [wx - 0.015, 0.052, wz + 0.020], 0.006, 6);
      ax.rotation.x = Math.PI * 0.5;
      const wPiv = group(wheelsG, wx - 0.015, 0.052, wz);
      const wh = cylinder(wPiv, tireMat, [0, 0, -0.012], [0, 0, 0.012], 0.052, 14);
      wh.rotation.x = Math.PI * 0.5;
      const hub = cylinder(wPiv, chromeMat, [0, 0, -0.014], [0, 0, 0.014], 0.022, 10);
      hub.rotation.x = Math.PI * 0.5;
      // 轮辐标记条，转动时视觉清晰可辨
      box(wPiv, chromeMat, 0, 0, 0, 0.072, 0.007, 0.026, false);
      scWheelPivots.push(wPiv);
    }

    // 2) 真实超市车 A 型/悬臂弯管车架 + 下层大宗商品置物网架
    for (const sgn of [-1, 1]) {
      const zr = sgn * wRear, zf = sgn * wFront;
      // 底层水平底盘主纵管（前窄后宽）
      cylinder(frameG, chromeMat, [xRear, baseY, zr], [xFront, baseY, zf], 0.013, 8);
      // 经典后斜主立管（从后轮底盘斜向上延伸至推手，形成真车优雅后倾角）
      cylinder(frameG, chromeMat, [xRear, baseY, zr], [xRear - 0.07, 0.96, zr], 0.014, 8);
      // 经典斜撑承重管（从底盘中前部斜向上稳固托住车篮中前底梁！形成稳定三角结构）
      cylinder(frameG, chromeMat, [xRear + 0.14, baseY, zr * 0.95], [xFront - 0.14, 0.52, zf * 1.04], 0.013, 8);
      // 车篮底部托梁（连接后斜立管与前斜撑顶，完全托实车篮底部）
      cylinder(frameG, chromeMat, [xRear - 0.035, 0.50, zr], [xFront + 0.02, 0.54, zf], 0.012, 8);
    }
    // 底盘前横管 + 后横管 + 下层置物钢丝网架
    cylinder(frameG, chromeMat, [xFront, baseY, -wFront], [xFront, baseY, wFront], 0.013, 8);
    cylinder(frameG, chromeMat, [xRear + 0.04, baseY, -wRear], [xRear + 0.04, baseY, wRear], 0.011, 8);
    for (let i = -3; i <= 3; i++) {
      const t = i / 3;
      cylinder(frameG, chromeMat, [xRear + 0.06, baseY + 0.010, t * (wRear - 0.03)], [xFront - 0.02, baseY + 0.010, t * (wFront - 0.03)], 0.004, 5);
    }
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      const gx = xRear + 0.08 + f * (xFront - xRear - 0.12);
      const gw = wRear + f * (wFront - wRear) - 0.02;
      cylinder(frameG, chromeMat, [gx, baseY + 0.010, -gw], [gx, baseY + 0.010, gw], 0.004, 5);
    }

    // 3) 经典向后弯曲镀铬扶手支臂 + 齐平圆润红色人体工学握把（彻底告别生硬黑方块！）
    const hX = xRear - 0.145, hY = 0.985;
    for (const sgn of [-1, 1]) {
      const zr = sgn * wRear;
      // 从后斜立管顶端平滑向后上方弯折延伸到推手两端
      curve(handleG, chromeMat, [
        [xRear - 0.068, 0.92, zr],
        [xRear - 0.095, 0.975, zr],
        [hX, hY, zr]
      ], 0.014, 8, 8);
      // 齐平小巧的圆柱端头护帽
      const cap = cylinder(handleG, tireMat, [hX, hY, zr - sgn * 0.006], [hX, hY, zr + sgn * 0.018], 0.019, 12);
      cap.rotation.x = Math.PI * 0.5;
    }
    cylinder(handleG, redPlasMat, [hX, hY, -wRear + 0.006], [hX, hY, wRear - 0.006], 0.019, 14);

    // 4) 前窄后宽、前矮后高的真实梯形金属丝车篮（焊接在托梁之上，严丝合缝）
    const bx0 = xRear - 0.035, bx1 = xFront + 0.04;
    const byBot0 = 0.50, byBot1 = 0.54;
    const byTop0 = 0.90, byTop1 = 0.84;
    const bwBot0 = wRear, bwBot1 = wFront;
    const bwTop0 = wRear + 0.02, bwTop1 = wFront + 0.015;

    const ptOnWall = (u, v, sgn) => {
      const x = bx0 + u * (bx1 - bx0);
      const yBot = byBot0 + u * (byBot1 - byBot0);
      const yTop = byTop0 + u * (byTop1 - byTop0);
      const y = yBot + v * (yTop - yBot);
      const wBot = bwBot0 + u * (bwBot1 - bwBot0);
      const wTop = bwTop0 + u * (bwTop1 - bwTop0);
      const z = sgn * (wBot + v * (wTop - wBot));
      return [x, y, z];
    };
    // 左右侧网水平丝（4 根）+ 前后封口水平丝
    for (const v of [0, 0.33, 0.66, 1.0]) {
      const rad = v === 1.0 ? 0.007 : 0.004;
      for (const sgn of [-1, 1]) {
        cylinder(basketG, chromeMat, ptOnWall(0, v, sgn), ptOnWall(1, v, sgn), rad, 6);
      }
      cylinder(basketG, chromeMat, ptOnWall(1, v, -1), ptOnWall(1, v, 1), rad, 6); // 前壁横丝
      cylinder(basketG, chromeMat, ptOnWall(0, v, -1), ptOnWall(0, v, 1), rad, 6); // 后壁横丝
    }
    // 左右侧网竖向丝（10 根）+ 篮底横向丝
    for (let i = 0; i <= 9; i++) {
      const u = i / 9;
      for (const sgn of [-1, 1]) {
        cylinder(basketG, chromeMat, ptOnWall(u, 0, sgn), ptOnWall(u, 1, sgn), 0.0038, 5);
      }
      cylinder(basketG, chromeMat, ptOnWall(u, 0, -1), ptOnWall(u, 0, 1), 0.004, 5);
    }
    // 前壁竖丝 + 篮底纵向丝
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      const pFrontB = [bx1, byBot1, f * bwBot1], pFrontT = [bx1, byTop1, f * bwTop1];
      const pBackB = [bx0, byBot0, f * bwBot0];
      cylinder(basketG, chromeMat, pFrontB, pFrontT, 0.0038, 5);
      cylinder(basketG, chromeMat, pBackB, pFrontB, 0.004, 5);
    }
    // 前上两角红色防撞护角
    for (const sgn of [-1, 1]) {
      const p = ptOnWall(1, 1, sgn);
      rounded(basketG, redPlasMat, p[0], p[1], p[2], 0.040, 0.036, 0.036, 0.008);
    }

    // 5) 完整折叠式红色儿童座椅：贯通两侧篮壁的镀铬铰链横轴 + 侧边承重支撑条 + 坐垫板 + 靠背板（彻底 0 悬空！）
    const seatW = wRear * 2.02;
    // 坐垫下方贯通篮壁的左右承重钢丝横杆（牢牢焊在左右篮壁上！）
    cylinder(childG, chromeMat, [bx0 + 0.02, 0.68, -wRear - 0.006], [bx0 + 0.02, 0.68, wRear + 0.006], 0.006, 8);
    cylinder(childG, chromeMat, [bx0 + 0.19, 0.68, -wRear - 0.006], [bx0 + 0.19, 0.68, wRear + 0.006], 0.006, 8);
    // 靠背顶部贯通篮壁的铰链转轴横杆
    cylinder(childG, chromeMat, [bx0 + 0.165, 0.88, -wRear - 0.014], [bx0 + 0.165, 0.88, wRear + 0.014], 0.006, 8);
    // 左右侧折叠连杆（连接靠背与坐垫两端）
    for (const sgn of [-1, 1]) {
      cylinder(childG, chromeMat, [bx0 + 0.19, 0.68, sgn * (wRear - 0.012)], [bx0 + 0.165, 0.88, sgn * (wRear - 0.005)], 0.005, 6);
    }
    rounded(childG, redPlasMat, bx0 + 0.105, 0.692, 0, 0.19, 0.018, seatW - 0.02, 0.005);
    const backFlap = rounded(childG, redPlasMat, bx0 + 0.178, 0.788, 0, 0.018, 0.20, seatW - 0.02, 0.005);
    backFlap.rotation.z = 0.12;

    // 真实推动与 4 脚轮同步物理滚动（angle = -dist / 0.052）
    const setCartRoll = (t) => {
      const v = Math.max(0, Math.min(1, t));
      const dist = v * 1.15;
      rollG.position.x = dist;
      const wAng = -dist / 0.052;
      for (const wp of scWheelPivots) wp.rotation.z = wAng;
    };
    const itRoll = { id: 'roll', label: '推动/脚轮滚动', type: 'slide', node: rollG, value: 0, setValue(v) { this.value = v; setCartRoll(v); } };
    root.userData.interactables = [itRoll];
    root.userData.setOpen = (t = 0) => itRoll.setValue(t);
    itRoll.setValue(opts.openAmount ?? 0);

    // 显式精雕碰撞（v3.2 超市手推车标杆）：4 独立脚轮圆柱 + 底层置物板 + 斜撑/后立柱/推把胶囊 + 梯形 5 面真中空金属车篮！
    const scCols = [
      // 下层置物钢丝网架薄板（不把脚轮间空档封成厚砖！）
      { id: 'lower_tray', kind: 'climbable', shape: 'obb', node: rollG, box: [xRear, xFront + 0.01, baseY - 0.015, baseY + 0.022, -wRear, wRear] },
      // 顶部红色推把横杆
      HKP.colliderCapsule('push_handle', [hX, hY, -wRear - 0.015], [hX, hY, wRear + 0.015], 0.022, { node: rollG }),
      // 折叠儿童座椅坐垫与靠背薄板
      { id: 'child_seat', kind: 'solid', shape: 'obb', node: rollG, box: [bx0 + 0.01, bx0 + 0.20, 0.678, 0.706, -wRear, wRear] },
      { id: 'child_back', kind: 'solid', shape: 'obb', node: rollG, center: [bx0 + 0.178, 0.788, 0], size: [0.024, 0.20, seatW - 0.02], rot: [0, 0, 0.12] },
    ];
    // 4 个独立万向脚轮圆柱
    casters.forEach(([wx, wz], idx) => {
      scCols.push(HKP.colliderCylinder(`caster_${idx}`, [wx - 0.015, 0.052, wz - 0.022], [wx - 0.015, 0.052, wz + 0.022], 0.056, { node: rollG }));
    });
    // 左右后斜立管 + 承重斜撑管 + 弯折扶手支臂（全部 3D 胶囊，零漏包！）
    for (const sgn of [-1, 1]) {
      const tag = sgn < 0 ? 'l' : 'r';
      const zr = sgn * wRear, zf = sgn * wFront;
      scCols.push(HKP.colliderCapsule(`rear_post_${tag}`,  [xRear, baseY, zr], [xRear - 0.07, 0.96, zr], 0.018, { node: rollG }));
      scCols.push(HKP.colliderCapsule(`diag_strut_${tag}`, [xRear + 0.14, baseY, zr * 0.95], [xFront - 0.14, 0.52, zf * 1.04], 0.017, { node: rollG }));
      scCols.push(HKP.colliderCapsule(`handle_arm_${tag}`, [xRear - 0.068, 0.92, zr], [hX, hY, zr], 0.018, { node: rollG }));
    }
    // 梯形金属网篮：底板 + 前/后/左/右 4 面真中空斜壁 OBB（完全敞开，可放物品！）
    const bQuad = (id, a, b, c, d, kind = 'hollow_wall') => {
      const q = HKP.colliderQuadObb(id, a, b, c, d, 0.022, { kind, node: rollG });
      if (q) scCols.push(q);
    };
    bQuad('basket_bottom', ptOnWall(0, 0, -1), ptOnWall(1, 0, -1), ptOnWall(0, 0, 1), ptOnWall(1, 0, 1), 'solid');
    bQuad('basket_wall_l', ptOnWall(0, 0, -1), ptOnWall(1, 0, -1), ptOnWall(0, 1, -1), ptOnWall(1, 1, -1));
    bQuad('basket_wall_r', ptOnWall(0, 0,  1), ptOnWall(1, 0,  1), ptOnWall(0, 1,  1), ptOnWall(1, 1,  1));
    bQuad('basket_wall_f', ptOnWall(1, 0, -1), ptOnWall(1, 0,  1), ptOnWall(1, 1, -1), ptOnWall(1, 1,  1));
    bQuad('basket_wall_b', ptOnWall(0, 0, -1), ptOnWall(0, 0,  1), ptOnWall(0, 1, -1), ptOnWall(0, 1,  1));
    root.userData.colliders = scCols;
    root.userData.__hkDynamicParts = [rollG].concat(scWheelPivots);

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { frame: frameG, wheels: wheelsG, basket: basketG, childSeat: childG, handle: handleG }, 'vehicles_mobility/shoppingCart', seed, weathering);
  }

  // ==================== 4. 杂货/工地手推车（handTruck · 3 款全面推翻重构 · 0 悬空 · 真凹斗 · 真焊缝结构） ====================
  function buildHandTruck(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'flatCart'; // flatCart | sackTruck | wheelbarrow

    const root = HKP.createPropRoot(parent, opts, `prop_handtruck_${variant}`);
    const rollG = group(root, 0, 0, 0, 'ht_roll');
    const frameG = group(rollG, 0, 0, 0, 'ht_frame');
    const bedG = group(rollG, 0, 0, 0, 'ht_bed');
    const wheelsG = group(rollG, 0, 0, 0, 'ht_wheels');
    const handleG = group(rollG, 0, 0, 0, 'ht_handle');
    const htWheelPivots = [];
    let htWheelRadius = 0.054;
    let htPolishLeg = null;
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [rollG];

    const blueMat = HKP.makeWeatheredMat(0x2d6898, { seed: 731, weathering, style: 'plastic' });
    const blueDarkMat = HKP.makeWeatheredMat(0x214e74, { seed: 738, weathering, style: 'plastic' });
    const redMat = HKP.makeWeatheredMat(0xc03a2a, { seed: 732, weathering, style: 'paint' });
    const steelMat = HKP.makeWeatheredMat(0xa6aeb4, { seed: 733, weathering, style: 'metal', noSnow: true });
    const darkMetalMat = HKP.makeWeatheredMat(0x363a40, { seed: 737, weathering, style: 'metal', noSnow: true });
    const tireMat = HKP.makeWeatheredMat(0x222428, { seed: 734, weathering, style: 'rubber' });

    if (variant === 'flatCart') {
      // 1) 日式蓝色折把平板手推车（台車）：防滑纹面板 + 全包围橡胶防撞裙边 + 底盘纵梁 + 4 真实脚轮叉架 + 严密焊接折把
      const L = 0.86, W = 0.54, deckY = 0.145;
      // 主承重蓝色面板 + 黑色四边防撞橡胶护边（上下错开不共面！）
      rounded(bedG, blueMat, 0, deckY + 0.008, 0, L - 0.02, 0.036, W - 0.02, 0.010);
      rounded(frameG, tireMat, 0, deckY - 0.004, 0, L + 0.016, 0.024, W + 0.016, 0.012);
      // 面板顶部 6 条凸起防滑胶条
      for (let i = -2; i <= 2; i++) {
        box(bedG, blueDarkMat, i * 0.14, deckY + 0.028, 0, 0.035, 0.005, W - 0.10, false);
      }
      // 底部双钢纵梁 + 4 个真实脚轮叉架总成
      for (const wz of [-0.19, 0.19]) {
        box(frameG, darkMetalMat, 0, deckY - 0.024, wz, L - 0.16, 0.018, 0.044, false);
      }
      for (const wx of [-0.30, 0.30]) {
        for (const wz of [-0.19, 0.19]) {
          box(wheelsG, steelMat, wx, deckY - 0.036, wz, 0.064, 0.010, 0.056, false); // 安装底板
          for (const fz of [-0.020, 0.020]) {
            cylinder(wheelsG, steelMat, [wx, deckY - 0.040, wz + fz], [wx - 0.012, 0.054, wz + fz], 0.006, 6);
          }
          const ax = cylinder(wheelsG, steelMat, [wx - 0.012, 0.054, wz - 0.025], [wx - 0.012, 0.054, wz + 0.025], 0.007, 8);
          ax.rotation.x = Math.PI * 0.5;
          const wPiv = group(wheelsG, wx - 0.012, 0.054, wz);
          const wh = cylinder(wPiv, tireMat, [0, 0, -0.015], [0, 0, 0.015], 0.054, 16);
          wh.rotation.x = Math.PI * 0.5;
          const hub = cylinder(wPiv, steelMat, [0, 0, -0.017], [0, 0, 0.017], 0.022, 10);
          hub.rotation.x = Math.PI * 0.5;
          box(wPiv, steelMat, 0, 0, 0, 0.076, 0.008, 0.032, false);
          htWheelPivots.push(wPiv);
          htWheelRadius = 0.054;
        }
      }
      // 严密连接的可折叠镀铬推手（左右铰链座 + 直立主杆 + 顶部圆角弯把 + 2 根严密插入主杆的横撑，0 悬空缝隙！）
      const hx = -0.37, hz = 0.215;
      for (const sgn of [-1, 1]) {
        rounded(frameG, darkMetalMat, hx, deckY + 0.036, sgn * hz, 0.056, 0.044, 0.040, 0.006); // 折叠铰链底座
        cylinder(handleG, steelMat, [hx, deckY + 0.040, sgn * hz], [hx, 0.84, sgn * hz], 0.015, 10); // 竖直主立管
        // 顶部 90° 弯角过渡球
        const corner = mesh(new T.SphereGeometry(0.0155, 10, 8), steelMat, handleG, true, true);
        corner.position.set(hx, 0.84, sgn * hz);
      }
      // 顶部横握把 + 黑色防滑泡棉握套
      cylinder(handleG, steelMat, [hx, 0.84, -hz], [hx, 0.84, hz], 0.015, 10);
      cylinder(handleG, tireMat, [hx, 0.84, -hz + 0.045], [hx, 0.84, hz - 0.045], 0.019, 10);
      // 两根横向加强杆（端点严格深入左右主立管中心 ±hz，彻底消除图 3 悬空缝隙！）
      cylinder(handleG, steelMat, [hx, 0.60, -hz], [hx, 0.60, hz], 0.011, 8);
      cylinder(handleG, steelMat, [hx, 0.34, -hz], [hx, 0.34, hz], 0.011, 8);
      // 脚踩解锁横踏杆（紧贴铰链座之间）
      cylinder(handleG, darkMetalMat, [hx - 0.028, deckY + 0.046, -hz], [hx - 0.028, deckY + 0.046, hz], 0.009, 8);

    } else if (variant === 'sackTruck') {
      // 2) L 型立式搬运拉货车（二輪運搬車）：无缝焊接 L 车架 + 前三角焊板 + 后置护轮弧架（彻底不穿前耳板）+ 贯通中筋 + 双充气钢圈轮
      const halfW = 0.19;
      for (const sgn of [-1, 1]) {
        const sz = sgn * halfW;
        // 左右主立管（从铲板顶面直通顶部）
        cylinder(frameG, redMat, [0, 0.018, sz], [0, 1.10, sz], 0.016, 10);
        // 顶部向后优雅弯曲的 P 型手柄 + 黑色防滑握把
        curve(handleG, redMat, [[0, 1.08, sz], [-0.03, 1.16, sz], [-0.11, 1.18, sz], [-0.18, 1.14, sz]], 0.016, 10, 8);
        cylinder(handleG, tireMat, [-0.11, 1.18, sz], [-0.185, 1.138, sz], 0.020, 10);
        // 前侧铲板三角加强耳板（仅位于 x > 0 前侧，与铲板及立管紧密焊合）
        const gusShape = new T.Shape();
        gusShape.moveTo(0.008, 0.020);
        gusShape.lineTo(0.088, 0.020);
        gusShape.lineTo(0.008, 0.115);
        gusShape.closePath();
        const gusGeo = new T.ExtrudeGeometry(gusShape, { depth: 0.010, bevelEnabled: false });
        gusGeo.translate(0, 0, -0.005);
        const gusM = mesh(gusGeo, redMat, frameG, true, true);
        gusM.position.set(0, 0, sz);
        // 后侧轮轴焊接支架（仅位于 x < 0 后侧）
        box(frameG, redMat, -0.048, 0.115, sz, 0.092, 0.044, 0.014, false);
        // 后置弧形护轮管（从主立管后侧 x=-0.012 起弧，绕轮顶至轮轴后方，绝不穿入前侧耳板！）
        curve(frameG, redMat, [
          [-0.010, 0.255, sz],
          [-0.085, 0.250, sz],
          [-0.152, 0.205, sz],
          [-0.165, 0.135, sz],
          [-0.095, 0.115, sz],
        ], 0.011, 12, 8);
      }
      // 4 根横向承重肋条 + 底部焊缝横梁 + 贯通到底的中央竖向加强筋（彻底焊死到铲板，0 悬空！）
      for (const hy of [0.24, 0.48, 0.72, 0.96]) {
        cylinder(frameG, redMat, [0, hy, -halfW], [0, hy, halfW], 0.012, 8);
      }
      cylinder(frameG, redMat, [0, 0.028, -halfW], [0, 0.028, halfW], 0.013, 8);
      box(frameG, redMat, 0.008, 0.49, 0, 0.012, 0.94, 0.034, false);
      // 底部厚钢承重铲板（后缘精确包住主立管底部，0 悬空分离！）
      rounded(bedG, redMat, 0.135, 0.014, 0, 0.30, 0.016, 0.42, 0.004);
      // 实心钢轴 + 2 个带红钢圈与银轮毂的充气大轮
      const axle = cylinder(wheelsG, steelMat, [-0.085, 0.115, -0.275], [-0.085, 0.115, 0.275], 0.012, 10);
      axle.rotation.x = Math.PI * 0.5;
      htWheelRadius = 0.115;
      for (const sgn of [-1, 1]) {
        const wz = sgn * 0.24;
        const wPiv = group(wheelsG, -0.085, 0.115, wz);
        torus(wPiv, tireMat, 0, 0, 0, 0.082, 0.033, 18);
        const rim = cylinder(wPiv, redMat, [0, 0, -0.022], [0, 0, 0.022], 0.062, 14);
        rim.rotation.x = Math.PI * 0.5;
        const hub = cylinder(wPiv, steelMat, [0, 0, -0.028], [0, 0, 0.028], 0.022, 10);
        hub.rotation.x = Math.PI * 0.5;
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * TAU;
          box(wPiv, steelMat, Math.cos(ba) * 0.042, Math.sin(ba) * 0.042, 0, 0.012, 0.012, 0.050, false);
        }
        htWheelPivots.push(wPiv);
      }

    } else {
      // 3) wheelbarrow（独轮铁斗工地推车 / 一輪車）：真凹陷空心梯形铁皮斗 + 卷边斗唇 + 连续钢管车架前环抱轮叉 + 后双撑脚！
      const tubMat = HKP.makeWeatheredMat(0x5a6870, { seed: 736, weathering, style: 'metal', side: T.DoubleSide });
      const tubRimMat = HKP.makeWeatheredMat(0x465258, { seed: 739, weathering, style: 'metal' });
      const tubY0 = 0.36, tubY1 = 0.62;
      // 单网格严密无缝双壁厚空心梯形铁皮斗（8 个精确顶点构建外腔 + 内腔 + 顶唇，彻底 0 缝隙、0 棱角伸出！）
      const buildWatertightTubGeo = (bX0, bX1, bZ, tX0, tX1, tZ, y0, y1, wallT) => {
        const pos = [];
        const addQuad = (a, b, c, d) => {
          pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        };
        // 外壁 8 顶点（0-3 底面逆时针，4-7 顶面逆时针）
        const O = [
          [bX0, y0, -bZ], [bX1, y0, -bZ], [bX1, y0,  bZ], [bX0, y0,  bZ],
          [tX0, y1, -tZ], [tX1, y1, -tZ], [tX1, y1,  tZ], [tX0, y1,  tZ],
        ];
        // 内壁 8 顶点（向内缩进 wallT，底面抬高 wallT）
        const I = [
          [bX0 + wallT, y0 + wallT, -(bZ - wallT)], [bX1 - wallT, y0 + wallT, -(bZ - wallT)],
          [bX1 - wallT, y0 + wallT,  (bZ - wallT)], [bX0 + wallT, y0 + wallT,  (bZ - wallT)],
          [tX0 + wallT, y1, -(tZ - wallT)], [tX1 - wallT, y1, -(tZ - wallT)],
          [tX1 - wallT, y1,  (tZ - wallT)], [tX0 + wallT, y1,  (tZ - wallT)],
        ];
        // 外底面 + 4 外侧面
        addQuad(O[0], O[1], O[2], O[3]);
        addQuad(O[0], O[4], O[5], O[1]); // -Z 侧
        addQuad(O[1], O[5], O[6], O[2]); // +X 前斜嘴
        addQuad(O[2], O[6], O[7], O[3]); // +Z 侧
        addQuad(O[3], O[7], O[4], O[0]); // -X 后背
        // 内底面 + 4 内侧面（法线朝内腔）
        addQuad(I[0], I[3], I[2], I[1]);
        addQuad(I[0], I[1], I[5], I[4]);
        addQuad(I[1], I[2], I[6], I[5]);
        addQuad(I[2], I[3], I[7], I[6]);
        addQuad(I[3], I[0], I[4], I[7]);
        // 顶部 4 条封口厚度沿
        addQuad(O[4], I[4], I[5], O[5]);
        addQuad(O[5], I[5], I[6], O[6]);
        addQuad(O[6], I[6], I[7], O[7]);
        addQuad(O[7], I[7], I[4], O[4]);

        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        // 简单平面投影 UV，保证风化锈迹贴图自然分布
        const uvs = [];
        for (let i = 0; i < pos.length; i += 3) {
          uvs.push((pos[i] + 0.4) * 1.1, (pos[i + 1] + pos[i + 2] + 0.4) * 1.1);
        }
        g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        return g;
      };
      const tubSolidMat = HKP.makeWeatheredMat(0x5a6870, { seed: 736, weathering, style: 'metal' });
      mesh(buildWatertightTubGeo(-0.24, 0.26, 0.165, -0.34, 0.48, 0.23, tubY0, tubY1, 0.012), tubSolidMat, bedG, true, true);
      // 顶部一圈圆润卷边斗唇 + 4 角落过渡圆球（与 8 顶点严丝合缝重合！）
      const rimPts = [
        [-0.34, tubY1, -0.23], [0.48, tubY1, -0.23],
        [ 0.48, tubY1,  0.23], [-0.34, tubY1,  0.23], [-0.34, tubY1, -0.23]
      ];
      for (let i = 0; i < 4; i++) {
        cylinder(bedG, tubRimMat, rimPts[i], rimPts[i + 1], 0.013, 8);
        const cap = mesh(new T.SphereGeometry(0.0135, 8, 6), tubRimMat, bedG, true, true);
        cap.position.set(rimPts[i][0], rimPts[i][1], rimPts[i][2]);
      }

      // 连续弯管钢车架（后握把 → 斗底托梁 → 前轮双叉轴座 → 前部防撞倾倒弧环！）
      const wheelX = 0.56, wheelY = 0.195;
      for (const sgn of [-1, 1]) {
        // 车架连续主梁（从后握把贯穿斗底直抵前轮轴两侧！）
        curve(handleG, steelMat, [
          [-0.78, 0.52, sgn * 0.25],
          [-0.32, 0.37, sgn * 0.17],
          [ 0.22, 0.33, sgn * 0.14],
          [wheelX, wheelY, sgn * 0.085]
        ], 0.017, 14, 8);
        // 后握把黑色防滑套
        cylinder(handleG, tireMat, [-0.80, 0.528, sgn * 0.254], [-0.66, 0.485, sgn * 0.232], 0.022, 10);
        // 后 W 型钢撑脚（落地稳固支撑 y=0）+ 斗底斜撑
        curve(frameG, steelMat, [
          [-0.32, 0.37, sgn * 0.17],
          [-0.28, 0.02, sgn * 0.20],
          [-0.12, 0.02, sgn * 0.20],
          [-0.02, 0.34, sgn * 0.15]
        ], 0.014, 10, 8);
        // 前斗底斜撑杆（从前轮轴座托住前铁斗）
        cylinder(frameG, steelMat, [wheelX - 0.04, wheelY + 0.02, sgn * 0.09], [0.34, 0.44, sgn * 0.16], 0.011, 6);
      }
      // 后撑脚横连杆 + 前倾倒防撞圆弧护弓
      htPolishLeg = cylinder(frameG, steelMat, [-0.20, 0.12, -0.19], [-0.20, 0.12, 0.19], 0.011, 6);
      curve(frameG, steelMat, [
        [wheelX, wheelY, -0.085],
        [wheelX + 0.22, wheelY + 0.06, -0.085],
        [wheelX + 0.24, wheelY + 0.12, 0],
        [wheelX + 0.22, wheelY + 0.06, 0.085],
        [wheelX, wheelY, 0.085]
      ], 0.014, 12, 8);

      // 前单充气宽胎 + 轮轴严格穿接左右前叉（0 悬空！）
      const fAxle = cylinder(wheelsG, darkMetalMat, [wheelX, wheelY, -0.105], [wheelX, wheelY, 0.105], 0.011, 10);
      fAxle.rotation.x = Math.PI * 0.5;
      const fw = buildSpokedWheel(wheelsG, tireMat, redMat, 0.155, 0.040, 10);
      fw.position.set(wheelX, wheelY, 0);
      htWheelPivots.push(fw);
      htWheelRadius = 0.195;
    }

    // 显式精雕碰撞（v3.2 手推车标杆：独立脚轮/充气轮圆柱 + 管架/支腿/握把胶囊 + 斗车真中空 5 面斜壁！）
    if (variant === 'flatCart') {
      const fcCols = [
        { id: 'deck', kind: 'climbable', shape: 'obb', node: rollG, box: [-0.44, 0.44, 0.125, 0.178, -0.28, 0.28] },
        HKP.colliderCapsule('handle_post_l', [-0.37, 0.17, -0.215], [-0.37, 0.84, -0.215], 0.020, { node: rollG }),
        HKP.colliderCapsule('handle_post_r', [-0.37, 0.17,  0.215], [-0.37, 0.84,  0.215], 0.020, { node: rollG }),
        HKP.colliderCapsule('handle_top',    [-0.37, 0.84, -0.215], [-0.37, 0.84,  0.215], 0.022, { node: rollG }),
        HKP.colliderCapsule('handle_mid1',   [-0.37, 0.60, -0.215], [-0.37, 0.60,  0.215], 0.015, { node: rollG }),
        HKP.colliderCapsule('handle_mid2',   [-0.37, 0.34, -0.215], [-0.37, 0.34,  0.215], 0.015, { node: rollG }),
      ];
      let ci = 0;
      for (const wx of [-0.30, 0.30]) {
        for (const wz of [-0.19, 0.19]) {
          fcCols.push(HKP.colliderCylinder(`caster_${ci++}`, [wx - 0.012, 0.054, wz - 0.024], [wx - 0.012, 0.054, wz + 0.024], 0.056, { node: rollG }));
        }
      }
      root.userData.colliders = fcCols;
    } else if (variant === 'sackTruck') {
      const halfW = 0.19;
      const stCols = [
        { id: 'toe_plate', kind: 'climbable', shape: 'obb', node: rollG, box: [-0.018, 0.286, 0.0, 0.026, -0.215, 0.215] },
        // 左右充气大轮圆柱 + 实心钢轴
        HKP.colliderCylinder('wheel_l', [-0.085, 0.115, -0.276], [-0.085, 0.115, -0.204], 0.117, { node: rollG }),
        HKP.colliderCylinder('wheel_r', [-0.085, 0.115,  0.204], [-0.085, 0.115,  0.276], 0.117, { node: rollG }),
        HKP.colliderCapsule('axle', [-0.085, 0.115, -0.24], [-0.085, 0.115, 0.24], 0.016, { node: rollG }),
        // 中央竖向加强筋 + 4 根横肋
        HKP.colliderCapsule('center_spine', [0.008, 0.02, 0], [0.008, 0.96, 0], 0.018, { node: rollG }),
      ];
      for (const hy of [0.24, 0.48, 0.72, 0.96]) {
        stCols.push(HKP.colliderCapsule(`rung_${Math.round(hy * 100)}`, [0, hy, -halfW], [0, hy, halfW], 0.016, { node: rollG }));
      }
      for (const sgn of [-1, 1]) {
        const tag = sgn < 0 ? 'l' : 'r';
        const sz = sgn * halfW;
        stCols.push(HKP.colliderCapsule(`upright_${tag}`, [0, 0.02, sz], [0, 1.10, sz], 0.020, { node: rollG }));
        stCols.push(HKP.colliderCapsule(`handle_arc_${tag}`, [0, 1.09, sz], [-0.10, 1.18, sz], 0.020, { node: rollG }));
        stCols.push(HKP.colliderCapsule(`handle_grip_${tag}`, [-0.10, 1.18, sz], [-0.185, 1.138, sz], 0.023, { node: rollG }));
        stCols.push(HKP.colliderCapsule(`guard_${tag}`, [-0.01, 0.255, sz], [-0.155, 0.18, sz], 0.016, { node: rollG }));
      }
      root.userData.colliders = stCols;
    } else {
      // 独轮铁斗工地推车：前宽胎圆柱 + 全长双侧车架握把胶囊 + W 型支腿胶囊 + 真中空 5 面斜壁铁皮斗！
      const wheelX = 0.56, wheelY = 0.195, tubY0 = 0.36, tubY1 = 0.62;
      const wbCols = [
        HKP.colliderCylinder('front_wheel', [wheelX, wheelY, -0.052], [wheelX, wheelY, 0.052], 0.198, { node: rollG }),
        HKP.colliderCapsule('leg_crossbar', [-0.20, 0.12, -0.19], [-0.20, 0.12, 0.19], 0.015, { node: rollG }),
        HKP.colliderCapsule('front_bow_l', [wheelX, wheelY, -0.085], [wheelX + 0.23, wheelY + 0.10, 0], 0.018, { node: rollG }),
        HKP.colliderCapsule('front_bow_r', [wheelX, wheelY,  0.085], [wheelX + 0.23, wheelY + 0.10, 0], 0.018, { node: rollG }),
        // 铁皮斗底板
        { id: 'tub_bottom', kind: 'solid', shape: 'obb', node: rollG, box: [-0.24, 0.26, tubY0 - 0.005, tubY0 + 0.022, -0.168, 0.168] },
      ];
      // 铁皮斗 4 面真实斜倾薄壁 hollow_wall OBB（顶敞开、内腔真中空！）
      const O = [
        [-0.24, tubY0, -0.165], [0.26, tubY0, -0.165], [0.26, tubY0, 0.165], [-0.24, tubY0, 0.165],
        [-0.34, tubY1, -0.230], [0.48, tubY1, -0.230], [0.48, tubY1, 0.230], [-0.34, tubY1, 0.230],
      ];
      const pushWall = (id, a, b, c, d) => {
        const q = HKP.colliderQuadObb(id, a, b, c, d, 0.022, { kind: 'hollow_wall', node: rollG });
        if (q) wbCols.push(q);
      };
      pushWall('tub_wall_l',     O[0], O[1], O[4], O[5]);
      pushWall('tub_wall_front', O[1], O[2], O[5], O[6]);
      pushWall('tub_wall_r',     O[2], O[3], O[6], O[7]);
      pushWall('tub_wall_back',  O[3], O[0], O[7], O[4]);
      // 全长双侧车架主梁（从黑握把直通前轮叉）+ W 型支腿 3 段胶囊 + 前斜撑
      for (const sgn of [-1, 1]) {
        const tag = sgn < 0 ? 'l' : 'r';
        wbCols.push(HKP.colliderCapsule(`shaft_grip_${tag}`,  [-0.80, 0.528, sgn * 0.254], [-0.32, 0.37, sgn * 0.17], 0.024, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`shaft_mid_${tag}`,   [-0.32, 0.37,  sgn * 0.17],  [ 0.22, 0.33, sgn * 0.14], 0.020, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`shaft_fork_${tag}`,  [ 0.22, 0.33,  sgn * 0.14],  [wheelX, wheelY, sgn * 0.085], 0.020, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`leg_rear_${tag}`,    [-0.32, 0.37,  sgn * 0.17],  [-0.28, 0.02, sgn * 0.20], 0.018, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`leg_foot_${tag}`,    [-0.28, 0.02,  sgn * 0.20],  [-0.12, 0.02, sgn * 0.20], 0.018, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`leg_front_${tag}`,   [-0.12, 0.02,  sgn * 0.20],  [-0.02, 0.34, sgn * 0.15], 0.018, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`front_brace_${tag}`, [wheelX - 0.04, wheelY + 0.02, sgn * 0.09], [0.34, 0.44, sgn * 0.16], 0.015, { node: rollG }));
      }
      root.userData.colliders = wbCols;
    }

    // 真实推动与车轮同步物理滚动（angle = -dist / R）
    const setHtRoll = (t) => {
      const v = Math.max(0, Math.min(1, t));
      const dist = v * 1.15;
      rollG.position.x = dist;
      const wAng = -dist / htWheelRadius;
      for (const wp of htWheelPivots) wp.rotation.z = wAng;
    };
    const itRoll = { id: 'roll', label: '推动/车轮滚动', type: 'slide', node: rollG, value: 0, setValue(v) { this.value = v; setHtRoll(v); } };
    root.userData.interactables = [itRoll];
    root.userData.setOpen = (t = 0) => itRoll.setValue(t);
    itRoll.setValue(opts.openAmount ?? 0);

    root.userData.__hkDynamicParts = [rollG].concat(htWheelPivots);
    if (htPolishLeg) root.userData.__hkDynamicParts.push(htPolishLeg);
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { frame: frameG, bed: bedG, wheels: wheelsG, handle: handleG }, 'vehicles_mobility/handTruck', seed, weathering);
  }

  // ==================== 4. 昭和复古经典轿车（vintageCar · 严格共面参数化架构 · 双独立状态 sedan / sedanWasteland） ====================
  function buildVintageCar(parent, opts = {}) {
    const seed = opts.seed ?? 104;
    const rawVariant = opts.variant || 'sedan';
    const isWasteland = rawVariant === 'sedanWasteland' || rawVariant === 'sedanBuried' || rawVariant === 'wasteland';
    const weathering = opts.weathering ?? (isWasteland ? 0.86 : 0.16);
    const wQ = HKP.quantizeWeathering(weathering);
    const rn = HKP.makeRng(seed * 577 + 31);
    const roofGarden = opts.roofGarden !== undefined ? opts.roofGarden : isWasteland;
    const isBuried = opts.buried !== undefined ? opts.buried : isWasteland;

    // 唯一参数化装配表：所有轮拱、内衬、柱体、玻璃、车顶、保险杠、轮胎均由此表严格推导，杜绝穿模与悬空
    const SPEC = {
      lenHalf: 1.61,          // 车长 3.22m
      halfW: 0.72,            // 车体主半宽（含 1.4cm 倒角后外表面 z = ±0.734）
      bevelT: 0.014,
      bevelS: 0.012,
      sillY: 0.21,            // 门槛底线（完整高于地面）
      beltY: 0.675,           // 腰线高度
      wheelX: 0.96,           // 前后轮轴 X
      archY: 0.270,           // 轮拱圆心高度（与完整轮胎圆心同高）
      archR: 0.335,           // 倒角后净轮拱半径（拱顶 0.605，低于腰线 7cm）
      fenderDepth: 0.180,     // 两侧翼子板挤出厚度 z ∈ ±[0.540 .. 0.720]
      wheelZ: 0.625,          // 车轮中心 Z（外胎面 0.6975，内收于翼子板内 3.6cm）
      tireR: 0.270,           // 完整充气轮胎外半径
      tireW: 0.145,           // 胎面宽
      hoodHingeX: 0.58,       // 引擎盖铰链 X
      hoodLen: 0.99,          // 引擎盖长度（覆盖 x ∈ [0.58 .. 1.57]）
      hoodOpenRad: isWasteland ? 0.17 : 0, // +Z 抬起 +X 前缘
      roofY: 1.21,            // 车顶边缘高度
      roofCrown: 0.065,       // 车顶中央穹隆拱高
      roofX0: -0.68,          // 车顶后端 X
      roofX1: 0.38,           // 车顶前端 X
      roofHalfW: 0.565,       // 车顶半宽（恰好包裹 0.545 柱顶 +2cm 檐边）
    };
    const outerZ = SPEC.halfW + SPEC.bevelT; // 0.734m 车身侧外表面
    const archClearanceM = Number((SPEC.archR - SPEC.tireR).toFixed(3)); // +0.065m

    // 曲面车顶高度查询函数（供车顶苔蕨精准贴合）
    const roofHeightAt = (x, z) => {
      const cx = (SPEC.roofX0 + SPEC.roofX1) * 0.5;
      const hl = (SPEC.roofX1 - SPEC.roofX0) * 0.5;
      const u = Math.max(-1, Math.min(1, (x - cx) / hl));
      const v = Math.max(-1, Math.min(1, z / SPEC.roofHalfW));
      return SPEC.roofY + SPEC.roofCrown * Math.cos(u * Math.PI * 0.46) * Math.cos(v * Math.PI * 0.48);
    };

    // 双曲面冲压钢板生成器（用于车顶、引擎盖、后备厢盖）
    const makeCurvedPanelGeo = (optsP) => {
      const { x0, x1, halfW0, halfW1, nx = 14, nz = 12, yFn, thickness = 0.042 } = optsP;
      const stride = nz + 1;
      const topCount = (nx + 1) * stride;
      const positions = [];
      const uvs = [];
      const indices = [];
      for (let layer = 0; layer < 2; layer++) {
        for (let ix = 0; ix <= nx; ix++) {
          const u = ix / nx;
          const x = x0 + (x1 - x0) * u;
          const hw = halfW0 + (halfW1 - halfW0) * u;
          for (let iz = 0; iz <= nz; iz++) {
            const v = iz / nz;
            const zNorm = v * 2 - 1;
            const z = hw * zNorm;
            const yTop = yFn(u, zNorm);
            const edgeFade = Math.min(1, Math.min(u, 1 - u) * 8, (1 - Math.abs(zNorm)) * 6);
            const t = thickness * (0.45 + 0.55 * Math.sqrt(Math.max(0, edgeFade)));
            positions.push(x, layer === 0 ? yTop : yTop - t, z);
            uvs.push(u, v);
          }
        }
      }
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          const a = ix * stride + iz, b = a + 1, c = (ix + 1) * stride + iz, d = c + 1;
          indices.push(a, b, d, a, d, c);
          const a2 = topCount + a, b2 = topCount + b, c2 = topCount + c, d2 = topCount + d;
          indices.push(a2, d2, b2, a2, c2, d2);
        }
      }
      for (let iz = 0; iz < nz; iz++) {
        const a = iz, b = iz + 1, a2 = topCount + a, b2 = topCount + b;
        indices.push(a, a2, b2, a, b2, b);
        const c = nx * stride + iz, d = c + 1, c2 = topCount + c, d2 = topCount + d;
        indices.push(c, d, d2, c, d2, c2);
      }
      for (let ix = 0; ix < nx; ix++) {
        const a = ix * stride, c = (ix + 1) * stride, a2 = topCount + a, c2 = topCount + c;
        indices.push(a, c, c2, a, c2, a2);
        const b = ix * stride + nz, d = (ix + 1) * stride + nz, b2 = topCount + b, d2 = topCount + d;
        indices.push(b, b2, d2, b, d2, d);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    // 精确 3D 四边形玻璃面（直接由 4 个角点生成，与 A/B/C 柱 100% 共面密封，绝不飞出窗框）
    const makeQuadGeo = (p00, p10, p11, p01) => {
      const geo = new T.BufferGeometry();
      const pos = new Float32Array([
        p00[0], p00[1], p00[2],
        p10[0], p10[1], p10[2],
        p11[0], p11[1], p11[2],
        p01[0], p01[1], p01[2],
      ]);
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeVertexNormals();
      return geo;
    };

    // 经典圆肩轿车轮胎 LatheGeometry
    const makeClassicTireGeo = (R, W) => {
      const rInner = R * 0.56;
      const hw = W * 0.5;
      const pts = [
        new T.Vector2(rInner, -hw * 0.72),
        new T.Vector2(R * 0.74, -hw * 0.96),
        new T.Vector2(R * 0.89, -hw),
        new T.Vector2(R * 0.97, -hw * 0.80),
        new T.Vector2(R, -hw * 0.42),
        new T.Vector2(R, 0),
        new T.Vector2(R, hw * 0.42),
        new T.Vector2(R * 0.97, hw * 0.80),
        new T.Vector2(R * 0.89, hw),
        new T.Vector2(R * 0.74, hw * 0.96),
        new T.Vector2(rInner, hw * 0.72),
        new T.Vector2(rInner, -hw * 0.72),
      ];
      const geo = new T.LatheGeometry(pts, 28);
      geo.rotateX(Math.PI * 0.5);
      return geo;
    };

    // 仅上半圆轮拱内衬壳（严格 y >= 0，绝不可能捅穿底盘或把轮胎顶离地面！）
    const makeHalfArchLinerGeo = (r, width) => {
      const geo = new T.CylinderGeometry(r, r, width, 20, 1, true, 0, Math.PI);
      geo.rotateX(Math.PI * 0.5);
      geo.rotateZ(Math.PI * 0.5);
      return geo;
    };

    // U 型外包角镀铬保险杠（最宽处 z = ±0.775，比车身外表面 ±0.734 净外扩 +4.1cm，零穿翼子板！）
    const makeCurvedBumperGeo = (dirSign) => {
      const xTip = dirSign * 1.69;
      const xCorner = dirSign * 1.61;
      const xEnd = dirSign * 1.42;
      const zWrap = outerZ + 0.041; // 0.775m
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(xEnd, 0, -zWrap),
        new T.Vector3(xCorner, 0, -zWrap + 0.01),
        new T.Vector3(xTip - dirSign * 0.02, 0, -0.60),
        new T.Vector3(xTip, 0, 0),
        new T.Vector3(xTip - dirSign * 0.02, 0, 0.60),
        new T.Vector3(xCorner, 0, zWrap - 0.01),
        new T.Vector3(xEnd, 0, zWrap),
      ]);
      const geo = new T.TubeGeometry(curve, 30, 0.044, 12, false);
      geo.scale(1, 0.86, 1);
      return geo;
    };

    const root = HKP.createPropRoot(parent, opts, opts.name || (isWasteland ? 'prop_vintageCar_wasteland' : 'prop_vintageCar'), 'vehicles_mobility/vintageCar');
    const bodyG = group(root, 0, 0, 0, 'vc_body');
    const cabinG = group(root, 0, 0, 0, 'vc_cabin');
    const wheelsG = group(root, 0, 0, 0, 'vc_wheels');
    const gardenG = group(root, 0, 0, 0, 'vc_roofGarden');
    const detailG = group(root, 0, 0, 0, 'vc_details');

    const defaultBodyCol = isWasteland ? 0xa35c44 : 0xcf6d4a;
    const defaultRoofCol = isWasteland ? 0xc2b59a : 0xe9dbc0;
    const bodyPaint   = HKP.makeWeatheredMat(opts.colorHex ?? defaultBodyCol, { seed: seed + 1, weathering: isWasteland ? Math.min(0.95, weathering * 1.02) : weathering * 0.40, style: 'paint' });
    const roofPaint   = HKP.makeWeatheredMat(defaultRoofCol, { seed: seed + 2, weathering: isWasteland ? Math.min(0.90, weathering * 0.94) : weathering * 0.34, style: 'paint' });
    const chromeMat   = HKP.makeWeatheredMat(isWasteland ? 0xa3aab0 : 0xd6dce2, { seed: seed + 3, weathering: isWasteland ? weathering * 0.55 : 0.10, style: 'metal' });
    const steelMat    = HKP.makeWeatheredMat(0x747c84, { seed: seed + 4, weathering, style: 'metal' });
    const rustMat     = HKP.makeWeatheredMat(0x6e3e28, { seed: seed + 5, weathering: Math.max(0.65, weathering), style: 'metal' });
    // 暖炭黑橡胶（避免在冷色转台光下发蓝发灰）
    const rubberMat   = HKP.makeWeatheredMat(0x1e1d1b, { seed: seed + 6, weathering: Math.min(0.65, weathering), style: 'rubber' });
    const darkMat     = HKP.makeWeatheredMat(0x1b1c1e, { seed: seed + 7, weathering, style: 'metal', noSnow: true });
    const wellDarkMat = HKP.makeWeatheredMat(0x17181a, { seed: seed + 14, weathering: 0.4, style: 'metal', side: T.DoubleSide, noSnow: true });
    const bayMetalMat = HKP.makeWeatheredMat(0x3a3e44, { seed: seed + 13, weathering: Math.max(0.55, weathering), style: 'metal', noSnow: true });
    const seatMat     = HKP.makeWeatheredMat(isWasteland ? 0x614838 : 0x73523d, { seed: seed + 8, weathering, style: 'fabric', noSnow: true });
    const tailRed     = HKP.makeWeatheredMat(isWasteland ? 0x9e382b : 0xc93e2e, { seed: seed + 9, weathering: weathering * 0.48, style: 'paint', noSnow: true });
    const amberMat    = HKP.makeWeatheredMat(isWasteland ? 0xbc7c2a : 0xe0962a, { seed: seed + 10, weathering: weathering * 0.48, style: 'paint', noSnow: true });
    const glassMat    = HKP.makeWeatheredMat(isWasteland ? 0x728d94 : 0x7ca3ab, { seed: seed + 11, weathering: weathering * 0.36, style: 'glass', transparent: true, opacity: isWasteland ? 0.38 : 0.42, side: T.DoubleSide, noSnow: true });
    const soilMossMat = HKP.makeWeatheredMat(0x526142, { seed: seed + 12, weathering: 0.48, style: 'concrete' });
    const cinderMat   = HKP.makeWeatheredMat(0x949086, { seed: seed + 44, weathering: 0.65, style: 'concrete' });

    // 废土车身向爆胎右前轮 (+X, +Z) 轻微自然塌陷（倾角控制在轮拱净空内，零穿模）
    const tiltX = isWasteland ? 0.016 : 0.0;
    const tiltZ = isWasteland ? -0.022 : 0.0;

    const chassisWrap = group(bodyG, 0, 0, 0); chassisWrap.rotation.set(tiltX, 0, tiltZ);
    const cabWrap     = group(cabinG, 0, 0, 0); cabWrap.rotation.set(tiltX, 0, tiltZ);
    const dtWrap      = group(detailG, 0, 0, 0); dtWrap.rotation.set(tiltX, 0, tiltZ);
    const gdWrap      = group(gardenG, 0, 0, 0); gdWrap.rotation.set(tiltX, 0, tiltZ);

    // 1) 一体平滑昭和侧身翼子板 + 齐平前后围板 + 仅上半圆轮拱内衬
    const buildSideBodyGeo = () => {
      const sh = new T.Shape();
      const { lenHalf: L, sillY: sy, beltY: by, wheelX: wx, archY: ay, archR: ar, bevelS } = SPEC;
      const cutR = ar + bevelS; // 补偿倒角向内收缩，保证净轮拱严格 = archR
      sh.moveTo(-L + 0.08, sy);
      sh.lineTo(-wx - cutR, sy);
      sh.absarc(-wx, ay, cutR, Math.PI, 0, true);
      sh.lineTo(wx - cutR, sy);
      sh.absarc(wx, ay, cutR, Math.PI, 0, true);
      sh.lineTo(L - 0.08, sy);
      // 柔和圆角前脸 -> 昭和平缓微拱腰线 -> 圆润车尾
      sh.quadraticCurveTo(L, sy, L, sy + 0.10);
      sh.lineTo(L, by - 0.09);
      sh.quadraticCurveTo(L, by - 0.01, L - 0.12, by - 0.01);
      sh.bezierCurveTo(0.95, by + 0.012, 0.35, by, -0.20, by - 0.005);
      sh.bezierCurveTo(-0.75, by + 0.010, -1.25, by + 0.005, -L + 0.12, by - 0.03);
      sh.quadraticCurveTo(-L, by - 0.05, -L, by - 0.14);
      sh.lineTo(-L, sy + 0.10);
      sh.quadraticCurveTo(-L, sy, -L + 0.08, sy);
      sh.closePath();
      return new T.ExtrudeGeometry(sh, {
        depth: SPEC.fenderDepth,
        bevelEnabled: true,
        bevelThickness: SPEC.bevelT,
        bevelSize: SPEC.bevelS,
        bevelSegments: 3,
        curveSegments: 24,
      });
    };
    const sideGeo = buildSideBodyGeo();
    const halfArchGeo = makeHalfArchLinerGeo(SPEC.archR - 0.006, 0.24);
    const halfBackGeo = new T.CircleGeometry(SPEC.archR - 0.006, 20, 0, Math.PI);

    for (const side of [-1, 1]) {
      const sideMesh = mesh(sideGeo.clone(), bodyPaint, chassisWrap, true, true);
      sideMesh.position.z = side > 0 ? (SPEC.halfW - SPEC.fenderDepth) : (-SPEC.halfW);

      for (const wx of [-SPEC.wheelX, SPEC.wheelX]) {
        // 仅上半圆轮拱内衬与内挡板（y >= archY = 0.270，绝对不会穿到车底！）
        const liner = mesh(halfArchGeo, wellDarkMat, chassisWrap, false, true);
        liner.position.set(wx, SPEC.archY, side * 0.59);
        const backPlate = mesh(halfBackGeo, wellDarkMat, chassisWrap, false, true);
        backPlate.position.set(wx, SPEC.archY, side * 0.47);
        // 贴边轮眉包边
        const archLip = mesh(
          new T.TorusGeometry(SPEC.archR + 0.006, 0.015, 8, 24, Math.PI),
          isWasteland ? rustMat : bodyPaint,
          chassisWrap,
          true,
          true
        );
        archLip.position.set(wx, SPEC.archY, side * outerZ);
      }

      // 侧腰镀铬防擦条（紧贴外表面 outerZ + 0.008，拆分 3 段完全避开轮拱，无埋没无穿模）
      const trimZ = side * (outerZ + 0.008);
      rounded(dtWrap, chromeMat,  0.00, 0.50, trimZ, 1.12, 0.022, 0.014, 0.005);
      rounded(dtWrap, chromeMat, -1.46, 0.50, trimZ, 0.24, 0.022, 0.014, 0.005);
      rounded(dtWrap, chromeMat,  1.46, 0.50, trimZ, 0.24, 0.022, 0.014, 0.005);

      // 废土门槛锈蚀条
      if (isWasteland) {
        rounded(dtWrap, rustMat, 0.0, SPEC.sillY + 0.032, side * (outerZ + 0.005), 1.14, 0.042, 0.012, 0.005);
      }
      // 清晰门缝竖线（严格位于 outerZ + 0.004，绝不被倒角吞没）
      for (const dx of [-0.57, -0.05, 0.55]) {
        box(dtWrap, darkMat, dx, 0.44, side * (outerZ + 0.004), 0.010, 0.42, 0.006, false);
      }
      // 昭和镀铬门把手
      for (const hx of [-0.42, 0.14]) {
        rounded(dtWrap, chromeMat, hx, 0.58, side * (outerZ + 0.016), 0.115, 0.022, 0.022, 0.008);
      }
      // 比例克制的昭和翼子板小后视镜（废土变体右侧断失）
      if (!(isWasteland && side > 0)) {
        cylinder(dtWrap, chromeMat, [1.10, SPEC.beltY - 0.01, side * 0.62], [1.11, SPEC.beltY + 0.065, side * 0.67], 0.008, 8);
        rounded(dtWrap, chromeMat, 1.11, SPEC.beltY + 0.082, side * 0.69, 0.036, 0.048, 0.072, 0.014);
      }
    }

    // 内部底盘底板（严格高于 sillY = 0.21）+ 中段座舱箱 + 与侧板齐平的前后完整端板（消除竖缝断层！）
    const innerW = (SPEC.halfW - SPEC.fenderDepth) * 2; // 1.08m
    box(chassisWrap, darkMat, 0, 0.235, 0, 2.96, 0.05, innerW * 0.96, false);
    box(chassisWrap, darkMat, -0.02, 0.43, 0, 1.18, 0.36, innerW, false);
    box(chassisWrap, bodyPaint, -1.24, 0.44, 0, 0.62, 0.38, innerW * 0.98, false);
    // 前脸完整齐平围板（覆盖全宽 ±outerZ，位于前轮拱之前 x ∈ [1.35 .. 1.615]，彻底消灭前脸竖沟！）
    rounded(chassisWrap, bodyPaint, 1.48, 0.44, 0, 0.27, 0.44, outerZ * 2, 0.032);
    // 车尾完整齐平围板（覆盖全宽 ±outerZ，位于后轮拱之后 x ∈ [-1.615 .. -1.35]）
    rounded(chassisWrap, bodyPaint, -1.48, 0.44, 0, 0.27, 0.44, outerZ * 2, 0.032);
    // 排气管（略低于底盘但高于地面 0.16m）
    cylinder(chassisWrap, isWasteland ? rustMat : steelMat, [-1.65, 0.17, -0.38], [-0.95, 0.19, -0.36], 0.024, 10);

    // 立体凹陷机舱结构
    box(chassisWrap, bayMetalMat, 1.02, 0.46, 0, 0.80, 0.04, innerW * 0.84, false);
    rounded(chassisWrap, darkMat, 1.37, 0.54, 0, 0.08, 0.15, 0.66, 0.014);
    rounded(chassisWrap, steelMat, 1.00, 0.54, 0, 0.40, 0.12, 0.24, 0.022);
    cylinder(chassisWrap, isWasteland ? rustMat : darkMat, [0.96, 0.60, 0], [0.96, 0.645, 0], 0.13, 16);
    rounded(chassisWrap, darkMat, 1.18, 0.54, -0.30, 0.17, 0.12, 0.14, 0.014);
    cylinder(chassisWrap, rubberMat, [1.18, 0.57, 0.04], [1.36, 0.56, 0.08], 0.015, 8);

    // 双曲面冲压引擎盖（严格嵌合于两侧翼子板之间 z ∈ ±0.57，废土变体绕铰链向上掀开并由撑杆顶住底面）
    const hoodGeo = makeCurvedPanelGeo({
      x0: 0.0, x1: SPEC.hoodLen,
      halfW0: 0.57, halfW1: 0.56,
      nx: 14, nz: 10,
      thickness: 0.046,
      yFn: (u, zNorm) => {
        const slope = -0.028 * u - 0.018 * u * u;
        const crown = 0.036 * (1 - zNorm * zNorm);
        const ridge = 0.010 * Math.exp(-Math.pow(zNorm * 4.2, 2));
        return slope + crown + ridge;
      },
    });
    const hoodG = group(chassisWrap, SPEC.hoodHingeX, SPEC.beltY - 0.005, 0, 'vc_hood');
    hoodG.userData.noMerge = true;
    hoodG.userData.interactTag = 'hood';
    hoodG.rotation.z = SPEC.hoodOpenRad;
    const hoodPanelMesh = mesh(hoodGeo, bodyPaint, hoodG, true, true);
    // 引擎盖交互 tag 由 hoodG 组统一提供，避免单网格 tag 阻止盖板与百叶合批。
    for (let lv = 0; lv < 4; lv++) {
      rounded(hoodG, darkMat, 0.12 + lv * 0.034, 0.038, 0, 0.012, 0.008, 0.42, 0.003);
    }
    let hoodPropRod = null;
    const propX = 1.36;
    const propBaseY = 0.56;
    if (isWasteland) {
      rounded(hoodG, rustMat, 0.72, 0.016, -0.22, 0.20, 0.010, 0.26, 0.004);
      // 支撑杆上端精确对接掀开后引擎盖底面坐标，随引擎盖开合动态伸缩
      hoodPropRod = group(chassisWrap, propX, propBaseY, 0.28, 'vc_hood_prop');
      hoodPropRod.userData.noMerge = true;
      const rodM = mesh(new T.CylinderGeometry(0.009, 0.009, 1.0, 6), steelMat, hoodPropRod, true, true);
      rodM.position.y = 0.5;
      const initRodLen = Math.max(0.01, (SPEC.beltY - 0.005) + (propX - SPEC.hoodHingeX) * Math.sin(SPEC.hoodOpenRad) - 0.02 - propBaseY);
      hoodPropRod.scale.y = initRodLen;
    }
    const hoodFrontLiftM = Number((SPEC.hoodLen * Math.sin(SPEC.hoodOpenRad)).toFixed(3));

    // 双曲面后备厢盖（严格嵌合于两侧后翼子板之间）
    const trunkGeo = makeCurvedPanelGeo({
      x0: -0.70, x1: 0.0,
      halfW0: 0.55, halfW1: 0.57,
      nx: 10, nz: 10,
      thickness: 0.044,
      yFn: (u, zNorm) => {
        const slope = -0.042 * Math.pow(1 - u, 2.0);
        const crown = 0.030 * (1 - zNorm * zNorm);
        return slope + crown;
      },
    });
    const trunkG = group(chassisWrap, -0.88, SPEC.beltY - 0.005, 0);
    if (isWasteland) {
      trunkG.rotation.z = -0.055;
      box(chassisWrap, darkMat, -1.22, SPEC.beltY - 0.04, 0, 0.64, 0.05, 1.04, false);
    }
    mesh(trunkGeo, bodyPaint, trunkG, true, true);
    rounded(dtWrap, chromeMat, -1.62, 0.56, 0, 0.022, 0.040, 0.072, 0.008);

    // 2) 由统一 8 角点严格派生的座舱、A/B/C 柱、密封风挡/侧窗与穹隆车顶（零穿柱、零悬空玻璃角！）
    const seatBaseY = 0.59;
    rounded(cabWrap, seatMat, 0.04, seatBaseY + 0.13, 0, 0.34, 0.24, 0.96, 0.05);
    rounded(cabWrap, seatMat, -0.07, seatBaseY + 0.27, 0, 0.12, 0.32, 0.94, 0.04);
    rounded(cabWrap, seatMat, -0.46, seatBaseY + 0.13, 0, 0.34, 0.24, 0.96, 0.05);
    rounded(cabWrap, seatMat, -0.58, seatBaseY + 0.28, 0, 0.12, 0.34, 0.94, 0.04);
    // 仪表台（前端 x=0.42 严格后退于前风挡 x=0.52，宽度 0.98 严格内收于侧窗 ±0.62，绝不穿玻璃！）
    rounded(cabWrap, darkMat, 0.34, seatBaseY + 0.16, 0, 0.16, 0.12, 0.98, 0.03);
    const swGroup = group(cabWrap, 0.26, seatBaseY + 0.25, 0.28); // 日规右舵方向盘
    swGroup.rotation.z = 0.42;
    cylinder(swGroup, darkMat, [0, 0, 0], [0.14, -0.04, 0], 0.015, 8);
    const wheelRing = torus(swGroup, darkMat, 0, 0, 0, 0.12, 0.013, 16);
    wheelRing.rotation.y = Math.PI * 0.5;

    // 穹隆车顶（精确覆盖 A/C 柱顶 [-0.68 .. +0.38] × ±0.565）
    const roofGeo = makeCurvedPanelGeo({
      x0: SPEC.roofX0, x1: SPEC.roofX1,
      halfW0: SPEC.roofHalfW, halfW1: SPEC.roofHalfW,
      nx: 16, nz: 14,
      thickness: 0.048,
      yFn: (u, zNorm) => {
        const uSym = u * 2 - 1;
        return SPEC.roofY + SPEC.roofCrown * Math.cos(uSym * Math.PI * 0.46) * Math.cos(zNorm * Math.PI * 0.48);
      },
    });
    mesh(roofGeo, roofPaint, cabWrap, true, true);

    // 统一 8 角点坐标
    const yBot = SPEC.beltY;
    const yTop = SPEC.roofY - 0.012;
    const zBotAbs = 0.665;
    const zTopAbs = 0.545;
    const xAb = 0.58, xAt = 0.34;
    const xBb = -0.05, xBt = -0.05;
    const xCb = -0.88, xCt = -0.64;

    for (const side of [-1, 1]) {
      const zB = side * zBotAbs;
      const zT = side * zTopAbs;
      // A / B / C 柱（精确连结上下角点）
      cylinder(cabWrap, roofPaint, [xAb, yBot - 0.01, zB], [xAt, yTop, zT], 0.026, 10);
      cylinder(cabWrap, roofPaint, [xBb, yBot - 0.01, zB], [xBt, yTop + 0.008, zT], 0.021, 10);
      cylinder(cabWrap, roofPaint, [xCb, yBot - 0.01, zB], [xCt, yTop, zT], 0.038, 10);

      // 紧贴车顶外檐的镀铬雨水槽（零悬空拱桥！）
      rounded(cabWrap, chromeMat, (SPEC.roofX0 + SPEC.roofX1) * 0.5, SPEC.roofY - 0.012, side * (SPEC.roofHalfW + 0.004), (SPEC.roofX1 - SPEC.roofX0) - 0.04, 0.016, 0.016, 0.005);
      // 窗框黑色橡胶底条
      rounded(cabWrap, rubberMat, -0.15, yBot + 0.006, zB, 1.46, 0.018, 0.022, 0.005);

      // 与 A/B/C 柱 100% 共面的前/后侧窗玻璃
      const zWinB = side * (zBotAbs - 0.010);
      const zWinT = side * (zTopAbs - 0.010);
      mesh(makeQuadGeo(
        [xBb + 0.01, yBot + 0.01, zWinB],
        [xAb - 0.01, yBot + 0.01, zWinB],
        [xAt - 0.01, yTop - 0.01, zWinT],
        [xBt + 0.01, yTop - 0.01, zWinT]
      ), glassMat, cabWrap, false, true);

      if (!(isWasteland && side > 0)) {
        mesh(makeQuadGeo(
          [xCb + 0.02, yBot + 0.01, zWinB],
          [xBb - 0.01, yBot + 0.01, zWinB],
          [xBt - 0.01, yTop - 0.01, zWinT],
          [xCt + 0.02, yTop - 0.01, zWinT]
        ), glassMat, cabWrap, false, true);
      } else {
        // 废土右侧破窗：严格在同一玻璃平面上切出两块锯齿碎玻璃角
        const lerpSide = (tX0, tX1, tY) => {
          const xb = xCb + (xBb - xCb) * tX0;
          const xt = xCt + (xBt - xCt) * tX1;
          return [
            xb + (xt - xb) * tY,
            (yBot + 0.01) + (yTop - yBot - 0.02) * tY,
            zWinB + (zWinT - zWinB) * tY,
          ];
        };
        mesh(makeQuadGeo(lerpSide(0.03, 0.03, 0), lerpSide(0.32, 0.32, 0), lerpSide(0.18, 0.18, 0.24), lerpSide(0.03, 0.03, 0.38)), glassMat, cabWrap, false, true);
        mesh(makeQuadGeo(lerpSide(0.72, 0.72, 0), lerpSide(0.98, 0.98, 0), lerpSide(0.98, 0.98, 0.32), lerpSide(0.84, 0.84, 0.18)), glassMat, cabWrap, false, true);
      }
    }

    // 严格密封于 A/C 柱内框的前/后挡风玻璃（零外伸玻璃角！）
    mesh(makeQuadGeo(
      [xAb - 0.008, yBot + 0.01, -(zBotAbs - 0.018)],
      [xAb - 0.008, yBot + 0.01,  (zBotAbs - 0.018)],
      [xAt - 0.008, yTop - 0.01,  (zTopAbs - 0.018)],
      [xAt - 0.008, yTop - 0.01, -(zTopAbs - 0.018)]
    ), glassMat, cabWrap, false, true);
    mesh(makeQuadGeo(
      [xCb + 0.008, yBot + 0.01,  (zBotAbs - 0.018)],
      [xCb + 0.008, yBot + 0.01, -(zBotAbs - 0.018)],
      [xCt + 0.008, yTop - 0.01, -(zTopAbs - 0.018)],
      [xCt + 0.008, yTop - 0.01,  (zTopAbs - 0.018)]
    ), glassMat, cabWrap, false, true);

    // 贴合前风挡倾角的双雨刷
    const windSlope = Math.atan2(xAb - xAt, yTop - yBot);
    for (const wz of [-0.22, 0.20]) {
      const wip = rounded(dtWrap, darkMat, xAb - 0.02, yBot + 0.055, wz, 0.010, 0.24, 0.012, 0.003);
      wip.rotation.z = windSlope;
      wip.rotation.x = isWasteland ? (0.32 + (wz > 0 ? 0.24 : -0.10)) : 0.18;
    }
    if (isWasteland && typeof line === 'function' && typeof glassInk !== 'undefined') {
      line(dtWrap, [[0.51, 0.82, 0.24], [0.45, 0.96, 0.15], [0.40, 1.08, 0.26], [0.47, 0.92, 0.04]], glassInk);
    }

    // 3) 齐平前格栅 + 双圆大灯（完整与废土均保留交互发光）+ 零穿模外包保险杠 + 印刷昭和车牌
    rounded(dtWrap, darkMat, 1.615, 0.47, 0, 0.036, 0.16, 0.68, 0.014);
    for (let gi = 0; gi < 4; gi++) {
      rounded(dtWrap, chromeMat, 1.635, 0.422 + gi * 0.032, 0, 0.014, 0.010, 0.64, 0.004);
    }
    cylinder(dtWrap, chromeMat, [1.630, 0.47, 0], [1.648, 0.47, 0], 0.038, 14);

    // 严格遵循 05_SPECIAL_LIGHTING_SPEC.md：真内透自发光灯镜（emissiveIntensity <= 1.45）+ 统一规范定向 SpotLight（禁假球形光晕！）
    const headlampLensMat = new T.MeshStandardMaterial({
      color: isWasteland ? 0xd2ccb8 : 0xeae6d8,
      emissive: isWasteland ? 0xffb84d : 0xffe29a,
      emissiveIntensity: 0,
      roughness: isWasteland ? 0.42 : 0.20,
      metalness: 0.08,
    });
    const carHeadlamps = [];
    const carHeadlampHalos = [];
    let hlHaloTex = null;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const hc = document.createElement('canvas'); hc.width = 64; hc.height = 64;
      const hctx = hc.getContext && hc.getContext('2d');
      if (hctx) {
        const g = hctx.createRadialGradient(32, 32, 1, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,244,204,0.95)');
        g.addColorStop(0.28, 'rgba(255,204,112,0.48)');
        g.addColorStop(0.64, 'rgba(255,168,68,0.12)');
        g.addColorStop(1, 'rgba(255,150,40,0)');
        hctx.fillStyle = g; hctx.fillRect(0, 0, 64, 64);
        hlHaloTex = new T.CanvasTexture(hc);
      }
    }
    for (const lz of [-0.46, 0.46]) {
      // 前圆灯镀铬灯圈 + 真内透大灯灯镜（位于完整齐平前脸上，零接缝切割，标 interactTag 供资产库/主世界直点）
      const hlBezel = cylinder(dtWrap, chromeMat, [1.595, 0.48, lz], [1.642, 0.48, lz], 0.098, 20);
      hlBezel.userData.interactTag = 'headlamps';
      const hlLens = cylinder(dtWrap, headlampLensMat, [1.636, 0.48, lz], [1.652, 0.48, lz], 0.082, 20);
      hlLens.userData.noMerge = true;
      hlLens.userData.interactTag = 'headlamps';
      carHeadlamps.push(hlLens);
      if (hlHaloTex) {
        const hm = new T.SpriteMaterial({ map: hlHaloTex, color: isWasteland ? 0xffc66e : 0xffe4a8, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
        const hs = new T.Sprite(hm);
        hs.position.set(1.69, 0.48, lz);
        hs.scale.set(0.46, 0.46, 1);
        dtWrap.add(hs);
        carHeadlampHalos.push(hs);
      }
      // 转向灯与圆角镀铬框尾灯
      rounded(dtWrap, amberMat, 1.615, 0.34, lz * 1.12, 0.032, 0.038, 0.11, 0.012);
      rounded(dtWrap, chromeMat, -1.615, 0.48, lz * 1.06, 0.036, 0.105, 0.24, 0.022);
      rounded(dtWrap, tailRed, -1.628, 0.48, lz * 1.00, 0.026, 0.080, 0.145, 0.016);
      rounded(dtWrap, amberMat, -1.628, 0.48, lz * 1.18, 0.026, 0.080, 0.065, 0.014);
    }
    // 左右双前照灯 SpotLight（严格对齐左右灯碗 z = ±0.46，分配开阔池槽防止中画质丢光，投射清晰双前照光束！）
    const headlampSpots = (typeof HKP.attachSpecSpotLight === 'function')
      ? [-0.46, 0.46].map((lz, idx) => {
          const sp = HKP.attachSpecSpotLight(dtWrap, {
            name: idx === 0 ? 'vc_headlamp_spot_L' : 'vc_headlamp_spot_R',
            color: isWasteland ? 0xffc466 : 0xffe4a8,
            pos: [1.68, 0.48, lz],
            targetPos: [5.4, 0.05, lz * 1.35],
            distance: 8.6,
            angle: Math.PI * 0.28,
            penumbra: 0.85,
            decay: 1.55,
            maxIntensity: isWasteland ? 7.2 : 8.0,
          });
          if (sp && sp.light) {
            sp.light.userData.lightPriority = 11;
            sp.light.userData.noShadowPool = true;
          }
          return sp;
        }).filter(Boolean)
      : [];
    const headlampSpot = headlampSpots[0] || null;

    // 外包角镀铬前/后保险杠 + 金属连接支架（完全在车身外侧，零穿翼子板）
    const fBumperG = group(dtWrap, 0, 0.28, 0);
    if (isWasteland) fBumperG.rotation.x = 0.042;
    mesh(makeCurvedBumperGeo(1), chromeMat, fBumperG, true, true);
    for (const oz of [-0.40, 0.40]) {
      box(fBumperG, steelMat, 1.62, 0, oz, 0.12, 0.028, 0.032, false);
      rounded(fBumperG, rubberMat, 1.72, 0.005, oz, 0.036, 0.105, 0.050, 0.012);
    }
    const rBumperG = group(dtWrap, 0, 0.28, 0);
    mesh(makeCurvedBumperGeo(-1), chromeMat, rBumperG, true, true);
    for (const oz of [-0.40, 0.40]) {
      box(rBumperG, steelMat, -1.62, 0, oz, 0.12, 0.028, 0.032, false);
      rounded(rBumperG, rubberMat, -1.72, 0.005, oz, 0.036, 0.105, 0.050, 0.012);
    }

    // 印刷昭和车牌（「光坂 55 あ 19-84」）
    const plateMat = HKP.makePrintMat(`vcar_plate_${isWasteland ? 'w' : 'c'}_${wQ}`, 160, 80, (g, w, h) => {
      g.fillStyle = '#ece8dc'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#33523d'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#254a34'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
      g.fillText('光坂 55', w * 0.5, 27);
      g.font = 'bold 28px monospace';
      g.fillText('あ 19-84', w * 0.5, 62);
      if (isWasteland) { g.fillStyle = 'rgba(110,82,52,0.32)'; g.fillRect(0, 0, w, h); }
    }, { noSnow: true });
    plateMat.polygonOffset = true; plateMat.polygonOffsetFactor = -1;
    const fPlate = mesh(new T.PlaneGeometry(0.30, 0.145), plateMat, fBumperG, false, true);
    fPlate.rotation.y = Math.PI * 0.5; fPlate.position.set(1.74, -0.015, 0);
    const rPlate = mesh(new T.PlaneGeometry(0.30, 0.145), plateMat, dtWrap, false, true);
    rPlate.rotation.y = -Math.PI * 0.5; rPlate.position.set(-1.64, 0.44, 0);

    // 4) 四轮精准贴地系统（y=0.000 严格接地；完整版四轮饱满带镀铬盖；废土版去盖、前右爆胎、后右缺胎垫砖且砖与刹车鼓零穿模）
    const classicTireGeo = makeClassicTireGeo(SPEC.tireR, SPEC.tireW);
    const buildWheel = (wx, wz, optsW = {}) => {
      const { missingCap = false, flatScale = null, camberX = 0, missingTire = false } = optsW;
      const sgn = wz >= 0 ? 1 : -1;
      if (missingTire) {
        // 底层双空心砖：y ∈ [0.000 .. 0.140]，严格贴地
        const brickG = group(wheelsG, wx, 0.0, wz);
        rounded(brickG, cinderMat, 0, 0.035, 0, 0.26, 0.070, 0.18, 0.010);
        rounded(brickG, cinderMat, 0.012, 0.105, 0.004, 0.21, 0.070, 0.16, 0.010);
        brickG.rotation.y = 0.06;
        // 后桥支撑块：落于砖顶 y=0.140 至轮轴 y=0.270
        cylinder(wheelsG, rustMat, [wx, 0.140, wz - sgn * 0.035], [wx, 0.270, wz - sgn * 0.035], 0.024, 8);
        // 锈蚀裸钢刹车鼓：圆心 y=0.270，半径 0.115（底缘 y=0.155 > 砖顶 0.140，净空 +1.5cm 零穿模！）
        const wg = group(wheelsG, wx, 0.270, wz);
        cylinder(wg, rustMat, [0, 0, -sgn * 0.036], [0, 0, sgn * 0.038], 0.115, 18);
        cylinder(wg, darkMat, [0, 0, sgn * 0.038], [0, 0, sgn * 0.052], 0.078, 14);
        cylinder(wg, rustMat, [0, 0, sgn * 0.052], [0, 0, sgn * 0.068], 0.040, 12);
        for (let li = 0; li < 4; li++) {
          const la = (li / 4) * TAU;
          cylinder(wg, darkMat, [Math.cos(la) * 0.074, Math.sin(la) * 0.074, sgn * 0.038], [Math.cos(la) * 0.074, Math.sin(la) * 0.074, sgn * 0.056], 0.009, 6);
        }
        return;
      }
      const sy = flatScale ? flatScale[1] : 1.0;
      const sx = flatScale ? flatScale[0] : 1.0;
      const wheelCenterY = SPEC.tireR * sy + Math.abs(Math.sin(camberX)) * SPEC.tireW * 0.45;
      const wg = group(wheelsG, wx, wheelCenterY, wz);
      if (camberX) wg.rotation.x = camberX;
      const tireG = group(wg, 0, 0, 0);
      tireG.scale.set(sx, sy, 1.0);
      mesh(classicTireGeo, rubberMat, tireG, true, true);
      cylinder(tireG, isWasteland ? rustMat : steelMat, [0, 0, -sgn * 0.040], [0, 0, sgn * 0.050], SPEC.tireR * 0.58, 20);
      if (!missingCap) {
        const hub = mesh(new T.SphereGeometry(0.105, 16, 10, 0, TAU, 0, Math.PI * 0.45), chromeMat, tireG, true, true);
        hub.rotation.x = sgn > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        hub.position.z = sgn * 0.036;
        torus(tireG, chromeMat, 0, 0, sgn * 0.050, 0.145, 0.010, 20);
      } else {
        cylinder(tireG, rustMat, [0, 0, sgn * 0.050], [0, 0, sgn * 0.068], 0.052, 12);
        cylinder(tireG, darkMat, [0, 0, sgn * 0.038], [0, 0, sgn * 0.052], 0.090, 14);
      }
      for (let li = 0; li < 4; li++) {
        const la = (li / 4) * TAU;
        cylinder(tireG, darkMat, [Math.cos(la) * 0.092, Math.sin(la) * 0.092, sgn * 0.046], [Math.cos(la) * 0.092, Math.sin(la) * 0.092, sgn * 0.062], 0.011, 6);
      }
    };
    for (const side of [-1, 1]) {
      for (const wx of [-SPEC.wheelX, SPEC.wheelX]) {
        if (!isWasteland) {
          buildWheel(wx, side * SPEC.wheelZ, { missingCap: false });
        } else if (side > 0 && wx > 0) {
          buildWheel(wx, side * SPEC.wheelZ, { missingCap: true, flatScale: [1.08, 0.76], camberX: 0.05 });
        } else if (side > 0 && wx < 0) {
          buildWheel(wx, side * SPEC.wheelZ, { missingCap: true, missingTire: true });
        } else if (side < 0 && wx > 0) {
          buildWheel(wx, side * SPEC.wheelZ, { missingCap: true, flatScale: [1.05, 0.86], camberX: -0.03 });
        } else {
          buildWheel(wx, side * SPEC.wheelZ, { missingCap: true, flatScale: [1.04, 0.87] });
        }
      }
    }

    // 5) 废土植物侵蚀系统（纯复用高精 buildGroundFlora 贴合车顶、机舱与轮旁路面，绝不产生乱翘悬空木枝或穿胎草丛！）
    if (roofGarden) {
      for (const [mx, mz, mr] of [[-0.24, -0.04, 0.15], [0.08, 0.08, 0.13], [-0.08, 0.02, 0.16]]) {
        ellipsoid(gdWrap, soilMossMat, mx, roofHeightAt(mx, mz) - 0.004, mz, mr, 0.012, mr * 0.85);
      }
      if (window.HKProps && typeof window.HKProps.buildGroundFlora === 'function') {
        const roofFlora = [
          { variant: 'fern', x: -0.24, z: -0.04, scale: 0.48, seed: seed + 301 },
          { variant: 'fern', x:  0.10, z:  0.08, scale: 0.42, seed: seed + 302 },
          { variant: 'wildflowerMeadow', palette: 'daisy', x: -0.32, z: 0.18, scale: 0.44, seed: seed + 303 },
          { variant: 'wildflowerMeadow', palette: 'pink',  x:  0.08, z: -0.18, scale: 0.44, seed: seed + 304 },
          { variant: 'moss', x: -0.08, z: 0.02, scale: 0.66, seed: seed + 305 },
          { variant: 'moss', x: -0.44, z: 0.24, scale: 0.46, seed: seed + 306 },
        ];
        for (const rp of roofFlora) {
          window.HKProps.buildGroundFlora(gdWrap, {
            variant: rp.variant,
            palette: rp.palette,
            soilMode: 'none',
            x: rp.x, y: roofHeightAt(rp.x, rp.z) - 0.006, z: rp.z,
            ry: rn() * TAU,
            scale: rp.scale,
            seed: rp.seed,
            weathering: Math.min(0.28, weathering * 0.32),
          });
        }
        // 掀开机舱内部与后备厢缝隙长出的野蕨与苔藓
        for (const ep of [
          { variant: 'fern', x: 1.12, y: 0.56, z: 0.16, scale: 0.34, seed: seed + 307 },
          { variant: 'grassTuft', x: 0.98, y: 0.55, z: -0.18, scale: 0.38, seed: seed + 308 },
          { variant: 'moss', x: 1.24, y: 0.55, z: 0.04, scale: 0.38, seed: seed + 309 },
          { variant: 'moss', x: -1.16, y: SPEC.beltY - 0.02, z: 0.22, scale: 0.36, seed: seed + 310 },
        ]) {
          window.HKProps.buildGroundFlora(gdWrap, {
            variant: ep.variant,
            soilMode: 'none',
            x: ep.x, y: ep.y, z: ep.z,
            ry: rn() * TAU,
            scale: ep.scale,
            seed: ep.seed,
            weathering: 0.28,
          });
        }
        // 路面杂草严格放在车身与轮胎轮廓外侧（z >= 0.88，远离 0.70 外胎面，零穿胎！）
        for (const [gx, gz, gs] of [[1.32, 0.88, 0.34], [-1.22, 0.88, 0.34], [0.12, 0.88, 0.30]]) {
          window.HKProps.buildGroundFlora(wheelsG, {
            variant: 'grassTuft',
            soilMode: 'none',
            x: gx, y: 0.0, z: gz,
            ry: rn() * TAU,
            scale: gs,
            seed: seed + 500 + Math.round((gx + 2) * 10),
            weathering: 0.28,
          });
        }
      }
    }

    // 6) 资产库原生交互绑定（大灯余电闪烁 + 引擎盖平滑开合，自动同步至 Prop Studio 与主世界）
    const hoodMaxRad = isWasteland ? Math.max(SPEC.hoodOpenRad, 0.34) : 0.36;
    const hoodInitVal = isWasteland ? (SPEC.hoodOpenRad / hoodMaxRad) : 0;
    const setHoodOpenRatio = (v) => {
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      const rad = clamped * hoodMaxRad;
      hoodG.rotation.z = rad;
      if (hoodPropRod) {
        const len = (SPEC.beltY - 0.005) + (propX - SPEC.hoodHingeX) * Math.sin(rad) - 0.02 - propBaseY;
        hoodPropRod.visible = len > 0.035;
        if (hoodPropRod.visible) hoodPropRod.scale.y = len;
      }
    };
    const itHood = {
      id: 'hood',
      type: 'hinge',
      label: '引擎盖（掀开 / 合上）',
      interactTag: 'hood',
      node: hoodG,
      value: hoodInitVal,
      set(v) {
        this.value = Math.max(0, Math.min(1, Number(v) || 0));
        setHoodOpenRatio(this.value);
      },
      toggle() {
        const target = this.value > 0.5 ? 0 : 1;
        if (typeof HKP.tweenInteractable === 'function') HKP.tweenInteractable(this, target, 0.42);
        else this.set(target);
        return target;
      },
    };
    root.userData.interactables = root.userData.interactables || [];
    root.userData.interactables.push(itHood);

    const lightTier = isWasteland ? 3 : HKP.getWearTier(weathering);
    let lightMode = isWasteland ? 'off' : 'auto'; // 'auto' | 'on' | 'off'
    let blinkTimer = -1;
    let elapsedT = 0;
    const maxEmissive = isWasteland ? 1.42 : 1.45;
    const applyHeadlampPower = (p) => {
      const k = Math.max(0, Math.min(1, Number(p) || 0));
      headlampLensMat.emissiveIntensity = maxEmissive * k;
      for (const sp of headlampSpots) sp.setPower(k);
      for (const hs of carHeadlampHalos) {
        if (hs && hs.material) hs.material.opacity = k * 0.62;
      }
    };
    if (typeof HKP.attachElectronicFX === 'function') {
      HKP.attachElectronicFX(root, {
        id: 'vintageCar',
        label: isWasteland ? '昭和废土旧车（车灯余电 / 引擎盖）' : '昭和复古轿车（车灯 / 引擎盖）',
        initialState: isWasteland ? 'idle' : 'auto',
        initialStatus: isWasteland ? '废土断电熄灯（点击触发车灯余电测试）' : '随昼/昏/夜自动感应大灯照明',
        quickButtons: [
          { tag: 'headlamps', label: isWasteland ? '车灯余电闪烁' : '切换大灯（自动/常亮/关）', icon: '💡' },
          { tag: 'hood', label: '引擎盖开合', icon: '🔧' },
        ],
        onTrigger: (api, ctx) => {
          const tag = ctx && ctx.tag ? ctx.tag : 'headlamps';
          if (tag === 'hood') {
            const target = itHood.toggle();
            api.state = target > 0.5 ? 'hood_open' : 'hood_closed';
            api.statusText = target > 0.5 ? '引擎盖缓缓掀开，露出内部机舱。' : '引擎盖已轻轻合上。';
            return;
          }
          if (isWasteland) {
            if (lightMode === 'off') {
              lightMode = 'flash';
              blinkTimer = 0;
              applyHeadlampPower(0.95);
              api.state = 'flicker';
              api.statusText = '旧红车车灯余电闪了两下，随后逐渐熄灭。';
            } else {
              lightMode = 'off';
              blinkTimer = -1;
              applyHeadlampPower(0);
              api.state = 'idle';
              api.statusText = '旧红车车灯已熄灭（点击可再次触发余电）。';
            }
          } else {
            if (lightMode === 'auto') {
              lightMode = 'on';
              blinkTimer = 0;
              applyHeadlampPower(1.0);
              api.state = 'on';
              api.statusText = '复古轿车大灯已手动开启（常亮）。';
            } else if (lightMode === 'on') {
              lightMode = 'off';
              blinkTimer = -1;
              applyHeadlampPower(0);
              api.state = 'idle';
              api.statusText = '复古轿车大灯已手动关闭。';
            } else {
              lightMode = 'auto';
              blinkTimer = -1;
              api.state = 'auto';
              api.statusText = '复古轿车大灯恢复昼/昏/夜自动感应。';
            }
          }
        },
        onUpdate: (dt, api) => {
          const step = Math.min(0.05, Math.max(0, dt || 0));
          elapsedT += step;
          if (blinkTimer >= 0) {
            blinkTimer += step;
            if (isWasteland) {
              // 废土旧车：余电双闪 + 衰减共 3.2 秒后自动彻底熄灭（白天/夜晚均不常亮）
              if (blinkTimer < 0.22) applyHeadlampPower(1.0);
              else if (blinkTimer < 0.36) applyHeadlampPower(0.12);
              else if (blinkTimer < 0.72) applyHeadlampPower(0.95);
              else if (blinkTimer < 0.88) applyHeadlampPower(0.20);
              else if (blinkTimer < 3.20) {
                const u = (blinkTimer - 0.88) / (3.20 - 0.88);
                const decay = Math.pow(1 - u, 1.55) * (0.88 + 0.10 * Math.sin(blinkTimer * 24.0));
                applyHeadlampPower(Math.max(0, decay));
              } else {
                blinkTimer = -1;
                lightMode = 'off';
                applyHeadlampPower(0);
                if (api) {
                  api.state = 'idle';
                  api.statusText = '旧红车余电耗尽已自动熄灭（点击可再次触发）。';
                }
              }
            } else {
              if (blinkTimer < 0.14) applyHeadlampPower(1.0);
              else if (blinkTimer < 0.28) applyHeadlampPower(0);
              else if (blinkTimer < 0.44) applyHeadlampPower(1.0);
              else if (blinkTimer < 0.58) applyHeadlampPower(0);
              else {
                blinkTimer = -1;
                applyHeadlampPower(lightMode === 'on' ? 1.0 : 0);
              }
            }
            return;
          }
          if (isWasteland) {
            // 废土旧车非触发态一律熄灭（白天/深夜均不常亮，点击再触发 2.6s 余电短闪）
            lightMode = 'off';
            applyHeadlampPower(0);
            return;
          }
          const envP = headlampSpot ? headlampSpot.computeEnvPower(lightTier, lightMode, elapsedT) : (lightMode === 'on' ? 1 : 0);
          applyHeadlampPower(envP);
        },
        onReset: () => {
          lightMode = isWasteland ? 'off' : 'auto';
          blinkTimer = -1;
          applyHeadlampPower(0);
          itHood.set(hoodInitVal);
        },
      });
    }

    root.userData.headlamps = carHeadlamps;
    root.userData.variant = isWasteland ? 'sedanWasteland' : 'sedan';
    root.userData.assemblySpec = SPEC;
    root.userData.assemblyAudit = {
      variant: root.userData.variant,
      tireOuterR: Number(SPEC.tireR.toFixed(3)),
      archR: SPEC.archR,
      archClearanceM,
      hoodOpenRad: SPEC.hoodOpenRad,
      hoodFrontLiftM,
    };
    HKP.bindColliders(root, [
      { id: 'vc_chassis', type: 'box', center: [0, 0.44, 0], size: [3.34, 0.50, 1.50] },
      { id: 'vc_cabin',   type: 'box', center: [-0.15, 0.94, 0], size: [1.46, 0.54, 1.24] },
    ]);
    if (!isBuried) HKP.snapToGround(root, opts.y || 0);
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [hoodG, hoodPropRod].concat(
      carHeadlamps, carHeadlampHalos,
      headlampSpots.map((sp) => sp && sp.light).filter(Boolean)
    );
    _hkAtlasToonMaterials(root, { allowDoubleSided: true });
    return HKP.finalizeProp(root, { body: bodyG, cabin: cabinG, wheels: wheelsG, roofGarden: gardenG, details: detailG }, 'vehicles_mobility/vintageCar', seed, weathering);
  }

  HKP.registerPack({
    id: 'vehicles_mobility',
    label: '载具与移动器械包',
    description: '昭和街角、商店街与工地高频载具：4 款通勤自行车、超市手推车/提篮、平板/独轮手推车、昭和复古旧轿车（完整/废土双变体）',
    defaultEnabled: true,
    items: [
      {
        id: 'bicycle', fnName: 'buildBicycle', label: '昭和通勤旧自行车（4 款）',
        variants: ['mamachari', 'roadClassic', 'deliveryBike', 'kidsBike'], approxSize: [1.68, 1.05, 0.52],
        parts: ['rearWheel', 'frontWheel', 'frame', 'handlebar', 'saddle', 'drivetrain', 'basket', 'rack'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '含低跨弯梁买菜车（前网筐+后货架）、直梁车、邮递加重车、儿童辅助轮车 4 款，辐条与车筐防糊雪，L2 四级做旧。',
      },
      {
        id: 'shoppingCart', fnName: 'buildShoppingCart', label: '超市金属手推车 / 手提篮',
        variants: ['cartStandard', 'handBasket', 'basketStack'], approxSize: [0.88, 0.98, 0.54],
        parts: ['frame', 'wheels', 'basket', 'childSeat', 'handle'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { cartStandard: 'ground', handBasket: 'surface', basketStack: 'ground' },
        usageNote: '金属网格手推车、日式超市手提塑料篮及 5 层叠放组，网格均标防糊雪，L2 四级做旧。',
      },
      {
        id: 'handTruck', fnName: 'buildHandTruck', label: '杂货 / 工地手推车（3 款）',
        variants: ['flatCart', 'sackTruck', 'wheelbarrow'], approxSize: [1.28, 1.18, 0.56],
        parts: ['frame', 'bed', 'wheels', 'handle'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '蓝色折把平板车、L 型立式搬运拉货车、独轮铁斗工地推车，L2 四级做旧。',
      },
      {
        id: 'vintageCar', fnName: 'buildVintageCar', label: '昭和复古旧轿车（完整/废土双变体）',
        variants: ['sedan', 'sedanWasteland'], approxSize: [3.46, 1.48, 1.52],
        parts: ['body', 'cabin', 'wheels', 'roofGarden', 'details'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '双独立状态：sedan 完整版（无锈蚀、全玻璃、全轮完好）；sedanWasteland 废土变体（车身褪色锈蚀、引擎盖弹缝、挡风玻璃裂纹、右后窗缺失、后视镜断一侧、保险杠微垂、轮胎干瘪缺盖、车顶苔蕨小花）。侧窗已重构为贴合 A/B/C 柱斜率的梯形玻璃，消除穿模。',
      },
    ],
  }, { buildBicycle, buildShoppingCart, buildHandTruck, buildVintageCar });
})();
