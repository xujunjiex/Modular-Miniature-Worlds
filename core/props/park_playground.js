// core/props/park_playground.js — Pack 08: 公园游乐设施包 (v3.1 Standalone)
(function registerParkPlaygroundPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;

  // [Wave-2 DC optimization] Collapse opaque front-side toon materials into ONE shared
  // atlas material (tile per source texture + per-mesh vertex tint). finalizeProp's guarded
  // flatten can then merge an entire guarded subtree into a single draw call while preserving
  // the authored metal/wood/plaque/lens textures. Transparent glass, DoubleSide foliage,
  // emissive materials and non-toon materials are intentionally left untouched.
  function _hkAtlasToonMaterials(root, opts) {
    if (!root || !root.isObject3D || typeof T === 'undefined' || !T.MeshToonMaterial) return false;
    if (typeof document === 'undefined' || !document.createElement) return false;
    const TILE = (opts && opts.tileSize) || 256;
    const skipMat = opts && typeof opts.skipMaterial === 'function' ? opts.skipMaterial : null;
    const meshes = [];
    root.traverse((o) => {
      if (!o || !o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.material) return;
      const mat = o.material;
      if (!mat.isMeshToonMaterial) return;
      if (mat.transparent || mat.depthWrite === false || mat.blending === T.AdditiveBlending) return;
      if (mat.side !== T.FrontSide) return;
      if (mat.alphaTest && mat.alphaTest > 0) return;
      if (mat.emissive && typeof mat.emissive.getHex === 'function' && mat.emissive.getHex() !== 0) return;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position || !g.attributes.uv) return;
      if (skipMat && skipMat(mat, o)) return;
      meshes.push(o);
    });
    if (!meshes.length) return false;

    // unique source maps -> tiles; tile 0 is a flat white swatch for untextured toon colours
    const tiles = [null];
    const tileByMap = new Map();
    const matTile = new Map();
    const matList = [];
    for (let i = 0; i < meshes.length; i++) {
      const mat = meshes[i].material;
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

  const {
    _wbRng,
    _psRng, _psMetalTex, _psSteelSlideTex, _psWoodTex, _psStoneTex, _psLeafyVine,
    _slRng, _slMetalTex, _slWoodTex, _slLacquerTex, _slStoneTex, _slLeafyVine, _slGlowSprite, _slTag,
    _iwRng, _iwPlankTex, _iwMetalTex, _iwTag,
    _aRng, _toonMat, buildMilkBottle,
    _createBarrelMeshRig, buildCellarOakBarrel, _COFFEE_ORIGINS, _createSculptedBurlapSack, buildCoffeeBurlapSack,
  } = window._HKPackHelpers || {};
  function buildParkSwing(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'doubleSwing';
    const tier = HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 79 + tier * 157);
    const root = HKP.createPropRoot(parent, opts, `prop_swing_${variant}_t${tier}`);

    const footingsG   = group(root, 0, 0, 0, 'footings');
    const frameG      = group(root, 0, 0, 0, 'frame');
    const hardwareG   = group(root, 0, 0, 0, 'hardware');
    const leftSwingG  = group(root, 0, 0, 0, 'leftSwing');
    const rightSwingG = group(root, 0, 0, 0, 'rightSwing');
    const yellowMat = HKP.makeToonMat({ map: _psMetalTex(seed, tier, 0xd8a634), color: 0xffffff });
    const topBarMat = HKP.makeToonMat({ map: _psMetalTex(seed + 5, tier, 0x8e5638), color: 0xffffff });
    const chainMat  = HKP.makeToonMat({ map: _psMetalTex(seed + 9, tier, 0x6f797d), color: 0xffffff });
    const seatMat   = HKP.makeToonMat({ map: _psWoodTex(seed + 13, tier, 0x9b7148), color: 0xffffff });
    const concMat   = HKP.makeToonMat({ map: _psStoneTex(seed + 17, tier, 0x929188), color: 0xffffff });
    const darkIron  = HKP.makeToonMat({ map: _psMetalTex(seed + 23, tier, 0x353c40), color: 0xffffff });
    const colliders = [];

    const TOP_Y = 2.08;
    const LEG_XS = [-1.35, 1.35];
    const LEG_ZS = [-0.72, 0.72];

    // 1) footingsG: 4 块混凝土柱础（锁死 y = 0.000）+ T3 青苔簇
    for (const sx of LEG_XS) for (const sz of LEG_ZS) {
      box(footingsG, concMat, sx, 0.055, sz, 0.24, 0.11, 0.24, true);
      if (tier >= 3) {
        ellipsoid(footingsG, toon(0x3f5e32), sx + (sx > 0 ? -0.10 : 0.10), 0.022, sz * 0.85, 0.055, 0.024, 0.05);
      }
      colliders.push({ type: 'box', tag: 'trunk', center: [sx, 0.055, sz], size: [0.24, 0.11, 0.24] });
    }

    // 2) frameG: 黄漆 A 字钢架 + 顶梁 + T3 有叶藤蔓
    for (const sx of LEG_XS) {
      cylinder(frameG, yellowMat, [sx, 0.10, -0.72], [sx, TOP_Y, 0], 0.046, 10);
      cylinder(frameG, yellowMat, [sx, 0.10,  0.72], [sx, TOP_Y, 0], 0.046, 10);
      colliders.push(
        { type: 'cylinder', tag: 'trunk', a: [sx, 0.08, -0.72], b: [sx, TOP_Y, 0], radius: 0.048, radialSegs: 10 },
        { type: 'cylinder', tag: 'trunk', a: [sx, 0.08,  0.72], b: [sx, TOP_Y, 0], radius: 0.048, radialSegs: 10 },
        { type: 'cylinder', tag: 'bough', a: [sx, 1.05, -0.38], b: [sx, 1.05, 0.38], radius: 0.026, radialSegs: 8 }
      );
    }
    cylinder(frameG, topBarMat, [-1.48, TOP_Y, 0], [1.48, TOP_Y, 0], 0.054, 10);
    colliders.push({ type: 'cylinder', tag: 'trunk', a: [-1.48, TOP_Y, 0], b: [1.48, TOP_Y, 0], radius: 0.056, radialSegs: 10 });

    if (tier >= 3) {
      // 沿左侧前斜腿生长的有叶藤蔓
      const vPts = [];
      for (let k = 0; k <= 10; k++) {
        const f = k / 10;
        const a = f * 7.5;
        const px = -1.35 + Math.cos(a) * 0.058;
        const py = 0.12 + f * 1.45;
        const pz = 0.72 * (1 - f * 0.73) + Math.sin(a) * 0.058;
        vPts.push([px, py, pz]);
      }
      _psLeafyVine(frameG, vPts, rnd, 0.85);
    }

    // 3) hardwareG: 两侧加固横杆 + 顶角三通抱箍 + 4 组吊环轴承
    for (const sx of LEG_XS) {
      cylinder(hardwareG, darkIron, [sx, 1.05, -0.36], [sx, 1.05, 0.36], 0.024, 8);
      cylinder(hardwareG, darkIron, [sx - 0.06, TOP_Y, 0], [sx + 0.06, TOP_Y, 0], 0.066, 10);
    }
    for (const hx of [-0.76, -0.32, 0.32, 0.76]) {
      torus(hardwareG, darkIron, hx, TOP_Y, 0, 0.064, 0.014, 10).rotation.y = Math.PI / 2;
      torus(hardwareG, darkIron, hx, TOP_Y - 0.065, 0, 0.022, 0.008, 8);
    }

    // ===== v3.4 真实多节柔性铁链 Verlet/PBD 物理引擎（彻底告别刚性直棍！） =====
    // 每条铁链由 N 个物理质点 + 单向受拉约束（不可拉长、可松弛下垂/鞭梢弯曲）+ 座椅刚体跨距约束驱动
    const _linkGeo = new T.TorusGeometry(0.016, 0.0055, 5, 10);
    _linkGeo.scale(0.68, 1.35, 1.0);
    const _vUp = new T.Vector3(0, 1, 0);
    const _vDown = new T.Vector3(0, -1, 0);
    const _vTan = new T.Vector3();
    const _vX = new T.Vector3();
    const _vY = new T.Vector3();
    const _vZ = new T.Vector3();
    const _vTmpA = new T.Vector3();
    const _vTmpB = new T.Vector3();
    const _mBasis = new T.Matrix4();
    const _qSpin = new T.Quaternion();
    const _qAlign = new T.Quaternion();
    const _linkDummy = new T.Object3D();
    let _chainLinkCursor = 0;
    let chainInst = null;

    const allChains = [];

    function _createVerletChain(parentObj, ax, ay, az, len, segCount, optsChain) {
      const cfg = optsChain || {};
      const N = Math.max(3, segCount | 0);
      const segLen = len / N;
      const nodes = [];
      for (let i = 0; i <= N; i++) {
        const y = ay - i * segLen;
        let invMass = 1.0;
        if (i === 0) invMass = 0.0; // 顶梁吊环锚点固定
        else if (i === N && cfg.tipInvMass != null) invMass = cfg.tipInvMass;
        nodes.push({ x: ax, y, z: az, px: ax, py: y, pz: az, invMass });
      }
      // 全部链节共用 1 个 InstancedMesh（零每帧分配）；ch.links 仅留轻量位姿记录兼容既有审计。
      const linkCount = Math.max(3, Math.round(len / 0.036));
      const linkBase = _chainLinkCursor;
      _chainLinkCursor += linkCount;
      const links = [];
      for (let k = 0; k < linkCount; k++) {
        links.push({ parent: null, visible: true, position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } });
      }
      // 动态弯折碰撞分段节点（2 段关节胶囊/圆柱，碰撞线框随铁链真实弯曲！）
      const segColliders = [];
      if (cfg.pendulumId) {
        const splits = N >= 8 ? [[0, Math.floor(N / 2)], [Math.floor(N / 2), N]] : [[0, N]];
        for (let si = 0; si < splits.length; si++) {
          const [i0, i1] = splits[si];
          const segNode = group(parentObj, ax, ay - i0 * segLen, az);
          const colLen = (i1 - i0) * segLen;
          colliders.push({
            type: 'cylinder', tag: 'branch',
            a: [0, 0, 0], b: [0, -colLen, 0],
            radius: 0.018, radialSegs: 6,
            bindTo: segNode, swingPendulumId: cfg.pendulumId, isSwingChain: true,
          });
          segColliders.push({ node: segNode, i0, i1 });
        }
      }

      const chain = {
        anchor: { x: ax, y: ay, z: az },
        len, N, segLen,
        minSegLen: segLen * 0.78, // 允许 22% 局部松弛（压缩/高点失重时真实下垂弯曲，同时不堆叠穿环）
        nodes, links, linkBase, linkCount, segColliders,
        pinnedToNode: cfg.pinnedToNode || null, // 若为断链尾，每子步锚定到倾斜座板外角质点
        maxBend: 0,
        syncVisuals() {
          const ns = this.nodes;
          const nSeg = this.N;
          const L = this.links.length;
          // 1) 沿 Verlet 折线平滑插值摆放每一枚交错铁链环
          for (let k = 0; k < L; k++) {
            const u = ((k + 0.5) / L) * nSeg;
            const idx = Math.min(nSeg - 1, Math.floor(u));
            const frac = u - idx;
            const n0 = ns[idx];
            const n1 = ns[idx + 1];
            const px = n0.x + (n1.x - n0.x) * frac;
            const py = n0.y + (n1.y - n0.y) * frac;
            const pz = n0.z + (n1.z - n0.z) * frac;

            // 平滑切线（跨越相邻节点减小折角感）
            const prevN = ns[Math.max(0, idx - (frac < 0.35 ? 1 : 0))];
            const nextN = ns[Math.min(nSeg, idx + 1 + (frac > 0.65 ? 1 : 0))];
            _vTan.set(nextN.x - prevN.x, nextN.y - prevN.y, nextN.z - prevN.z);
            if (_vTan.lengthSq() < 1e-8) _vTan.set(0, -1, 0);
            else _vTan.normalize();

            const rec = this.links[k];
            _linkDummy.position.set(px, py, pz);
            _qAlign.setFromUnitVectors(_vDown, _vTan);
            _linkDummy.quaternion.copy(_qAlign);
            if (k % 2 === 1) {
              _qSpin.setFromAxisAngle(_vDown, Math.PI * 0.5);
              _linkDummy.quaternion.multiply(_qSpin);
            }
            if (chainInst) {
              _linkDummy.updateMatrix();
              chainInst.setMatrixAt(this.linkBase + k, _linkDummy.matrix);
            }
            if (rec) {
              rec.position.x = px; rec.position.y = py; rec.position.z = pz;
              rec.quaternion.x = _linkDummy.quaternion.x;
              rec.quaternion.y = _linkDummy.quaternion.y;
              rec.quaternion.z = _linkDummy.quaternion.z;
              rec.quaternion.w = _linkDummy.quaternion.w;
            }
          }
          // 2) 更新分段碰撞体节点位姿
          for (let si = 0; si < this.segColliders.length; si++) {
            const sc = this.segColliders[si];
            const a = ns[sc.i0], b = ns[sc.i1];
            sc.node.position.set(a.x, a.y, a.z);
            _vTan.set(b.x - a.x, b.y - a.y, b.z - a.z);
            if (_vTan.lengthSq() > 1e-8) {
              _vTan.normalize();
              sc.node.quaternion.setFromUnitVectors(_vDown, _vTan);
            }
          }
          // 3) 计算链条中段相对首尾弦线的最大弯曲偏移（米）
          const a = ns[0], b = ns[nSeg];
          const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
          const abLenSq = abx * abx + aby * aby + abz * abz;
          let mb = 0;
          if (abLenSq > 1e-6) {
            for (let i = 1; i < nSeg; i++) {
              const ni = ns[i];
              const apx = ni.x - a.x, apy = ni.y - a.y, apz = ni.z - a.z;
              const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / abLenSq));
              const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
              const d = Math.hypot(dx, dy, dz);
              if (d > mb) mb = d;
            }
          }
          this.maxBend = mb;
          if (chainInst) chainInst.instanceMatrix.needsUpdate = true;
        },
      };
      allChains.push(chain);
      return chain;
    }

    // 4) leftSwingG: 左侧双链秋千（12 段柔性铁链 + 刚性座板跨距耦合 + T3 轻微歪斜老化）
    const lChainL = 1.42;
    const lChainR = tier >= 3 ? 1.465 : 1.42;
    const leftChainL = _createVerletChain(leftSwingG, -0.54 - 0.22, TOP_Y - 0.06, 0, lChainL, 12, { tipInvMass: 0.28, pendulumId: 'left' });
    const leftChainR = _createVerletChain(leftSwingG, -0.54 + 0.22, TOP_Y - 0.06, 0, lChainR, 12, { tipInvMass: 0.28, pendulumId: 'left' });
    const leftSeatG = group(leftSwingG, -0.54, TOP_Y - 0.06 - (lChainL + lChainR) * 0.5 - 0.025, 0);
    leftSeatG.userData.interactTag = 'leftSwing';
    box(leftSeatG, darkIron, -0.22, 0.032, 0, 0.034, 0.044, 0.034);
    box(leftSeatG, darkIron,  0.22, 0.032, 0, 0.034, 0.044, 0.034);
    rounded(leftSeatG, seatMat, 0, 0, 0, 0.54, 0.052, 0.24, 0.012);
    if (tier >= 2) {
      box(leftSeatG, darkIron, -0.14, 0.027, 0.04, 0.09, 0.006, 0.04);
    }
    leftSwingG.userData.interactTag = 'leftSwing';
    colliders.push(
      { type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.54, 0.072, 0.25], bindTo: leftSeatG, swingPendulumId: 'left', isSwingSeat: true }
    );

    // 5) rightSwingG: 按 tier 演化（全部真柔性链条！）
    let rightChainL = null;
    let rightChainR = null;
    let rightSeatG = null;
    let rightOuterCorner = null; // T2 单链倾斜座板外角质点
    let rightTailChain = null;   // T2 外角垂挂短断链
    let stubChain = null;        // T2/T3 右上独立晃动残链

    if (tier <= 1) {
      rightChainL = _createVerletChain(rightSwingG, 0.54 - 0.22, TOP_Y - 0.06, 0, 1.42, 12, { tipInvMass: 0.28, pendulumId: 'right' });
      rightChainR = _createVerletChain(rightSwingG, 0.54 + 0.22, TOP_Y - 0.06, 0, 1.42, 12, { tipInvMass: 0.28, pendulumId: 'right' });
      rightSeatG = group(rightSwingG, 0.54, TOP_Y - 0.06 - 1.445, 0);
      rightSeatG.userData.interactTag = 'rightSwing';
      box(rightSeatG, darkIron, -0.22, 0.032, 0, 0.034, 0.044, 0.034);
      box(rightSeatG, darkIron,  0.22, 0.032, 0, 0.034, 0.044, 0.034);
      rounded(rightSeatG, seatMat, 0, 0, 0, 0.54, 0.052, 0.24, 0.012);
      colliders.push(
        { type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.54, 0.072, 0.25], bindTo: rightSeatG, swingPendulumId: 'right', isSwingSeat: true }
      );
    } else if (tier === 2) {
      // T2 右外侧链条断裂：12 段柔性链条吊起倾斜座板内角 + 外角重力陡垂粒子 + 4 段柔性断链尾 + 6 段独立晃动残链
      rightChainL = _createVerletChain(rightSwingG, 0.32, TOP_Y - 0.06, 0, 1.38, 12, { tipInvMass: 0.30, pendulumId: 'right' });
      const innerEnd = rightChainL.nodes[rightChainL.N];
      const initAng = -1.26;
      const ox = innerEnd.x + Math.cos(initAng) * 0.44;
      const oy = innerEnd.y + Math.sin(initAng) * 0.44;
      rightOuterCorner = { x: ox, y: oy, z: 0, px: ox, py: oy, pz: 0, invMass: 0.45 };
      rightSeatG = group(rightSwingG, innerEnd.x, innerEnd.y, 0);
      rightSeatG.userData.interactTag = 'rightSwing';
      box(rightSeatG, darkIron, 0, 0, 0, 0.034, 0.044, 0.034);
      box(rightSeatG, darkIron, 0.44, 0, 0, 0.034, 0.044, 0.034);
      rounded(rightSeatG, seatMat, 0.22, -0.02, 0, 0.54, 0.052, 0.24, 0.012);
      rightTailChain = _createVerletChain(rightSwingG, ox, oy, 0, 0.16, 4, { tipInvMass: 1.0, pinnedToNode: rightOuterCorner });
      stubChain = _createVerletChain(rightSwingG, 0.76, TOP_Y - 0.06, 0, 0.46, 6, { tipInvMass: 1.0, pendulumId: 'stub' });
      colliders.push(
        { type: 'box', tag: 'branch', center: [0.22, -0.02, 0], size: [0.54, 0.065, 0.25], bindTo: rightSeatG, swingPendulumId: 'right', isSwingSeat: true }
      );
    } else {
      // T3 右侧双链参差断裂（全部柔性多节链条），木座板劈裂脱落平躺地面并可拾取
      rightChainL = _createVerletChain(rightSwingG, 0.32, TOP_Y - 0.06, 0, 0.78, 8, { tipInvMass: 1.0, pendulumId: 'right' });
      stubChain = _createVerletChain(rightSwingG, 0.76, TOP_Y - 0.06, 0, 0.42, 6, { tipInvMass: 1.0, pendulumId: 'stub' });
      const fallenY = 0.026;
      const fallenYaw = 0.42 + (rnd() - 0.5) * 0.30;
      const fallenSeatG = group(rightSwingG, 0.54, fallenY, 0.20);
      fallenSeatG.rotation.y = fallenYaw;
      rounded(fallenSeatG, seatMat, -0.06, 0, 0, 0.38, 0.048, 0.23, 0.010);
      const splinter = rounded(fallenSeatG, seatMat, 0.21, -0.002, 0.03, 0.16, 0.044, 0.15, 0.008);
      splinter.rotation.y = 0.22;
      box(fallenSeatG, darkIron, -0.20, 0.024, 0, 0.034, 0.032, 0.034);
      box(fallenSeatG, darkIron,  0.22, 0.022, 0.02, 0.032, 0.030, 0.032);
      for (let k = 0; k < 5; k++) {
        const lm = new T.Mesh(_linkGeo, chainMat);
        lm.position.set(0.26 + k * 0.032, -0.012, 0.04 + Math.sin(k * 0.9) * 0.025);
        lm.rotation.set(Math.PI / 2, 0.3 * k, 0.2);
        fallenSeatG.add(lm);
      }
      colliders.push(
        { type: 'box', tag: 'pickup', center: [0.02, 0, 0.01], size: [0.56, 0.06, 0.25], bindTo: fallenSeatG }
      );
      root.userData.pickupables = [{ id: 'swing_fallen_seat', label: '断裂脱落秋千木座板', mesh: fallenSeatG, partKey: 'rightSwing', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] }];
    }
    rightSwingG.userData.interactTag = 'rightSwing';

    // 全部柔性链条（左/右 + T2/T3 断链残链）共用 1 根 InstancedMesh：1 份圆环几何 + 1 份铁链材质。
    if (_chainLinkCursor > 0) {
      chainInst = new T.InstancedMesh(_linkGeo, chainMat, _chainLinkCursor);
      chainInst.name = 'parkSwing_chainLinks';
      if (T.DynamicDrawUsage !== undefined && chainInst.instanceMatrix.setUsage) {
        chainInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
      }
      chainInst.castShadow = true;
      chainInst.receiveShadow = true;
      chainInst.frustumCulled = false;
      chainInst.userData.dynamic = true;
      chainInst.userData.noBatch = true;
      root.add(chainInst);
      for (let ci = 0; ci < allChains.length; ci++) {
        const links = allChains[ci].links;
        for (let li = 0; li < links.length; li++) links[li].parent = chainInst;
      }
    }

    // 统一柔性秋千单元描述（供静态物理步进与交互推荡共用）
    const physL = { theta: 0.08 + (rnd() - 0.5) * 0.06, omega: 0 };
    const physR = { theta: -0.06 + (rnd() - 0.5) * 0.06, omega: 0 };
    const physS = { theta: 0.04, omega: 0 };
    let localT = 0;
    let _physAccum = 0;

    const swingPendulums = [
      {
        id: 'left',
        label: '左秋千',
        chains: [leftChainL, leftChainR],
        seatNode: leftSeatG,
        seatCenter: [0, 0, 0],
        seatHalf: [0.27, 0.042, 0.135],
        seatSpan: 0.44,
        armLen: (lChainL + lChainR) * 0.5 + 0.025,
        anchorX: -0.54,
        anchorY: TOP_Y - 0.06,
        isChainOnly: false,
        isTiltSingle: false,
        maxTheta: 1.25,
        phys: physL,
        _syncedTheta: physL.theta,
        _syncedOmega: physL.omega,
        bumpCooldown: 0,
      },
    ];
    if (rightChainL) {
      if (tier <= 1) {
        swingPendulums.push({
          id: 'right',
          label: '右秋千',
          chains: [rightChainL, rightChainR],
          seatNode: rightSeatG,
          seatCenter: [0, 0, 0],
          seatHalf: [0.27, 0.042, 0.135],
          seatSpan: 0.44,
          armLen: 1.445,
          anchorX: 0.54,
          anchorY: TOP_Y - 0.06,
          isChainOnly: false,
          isTiltSingle: false,
          maxTheta: 1.25,
          phys: physR,
          _syncedTheta: physR.theta,
          _syncedOmega: physR.omega,
          bumpCooldown: 0,
        });
      } else if (tier === 2) {
        swingPendulums.push({
          id: 'right',
          label: '右倾斜秋千',
          chains: [rightChainL],
          tailChain: rightTailChain,
          outerCorner: rightOuterCorner,
          seatNode: rightSeatG,
          seatCenter: [0.22, -0.02, 0],
          seatHalf: [0.27, 0.038, 0.13],
          seatSpan: 0.44,
          armLen: 1.38,
          anchorX: 0.32,
          anchorY: TOP_Y - 0.06,
          isChainOnly: false,
          isTiltSingle: true,
          maxTheta: 1.15,
          phys: physR,
          _syncedTheta: physR.theta,
          _syncedOmega: physR.omega,
          bumpCooldown: 0,
        });
      } else {
        swingPendulums.push({
          id: 'right',
          label: '右断链',
          chains: [rightChainL],
          seatNode: null,
          seatCenter: [0, -0.39, 0],
          seatHalf: [0.03, 0.39, 0.03],
          seatSpan: 0,
          armLen: 0.78,
          anchorX: 0.32,
          anchorY: TOP_Y - 0.06,
          isChainOnly: true,
          isTiltSingle: false,
          maxTheta: 1.15,
          phys: physR,
          _syncedTheta: physR.theta,
          _syncedOmega: physR.omega,
          bumpCooldown: 0,
        });
      }
    }
    if (stubChain) {
      swingPendulums.push({
        id: 'stub',
        label: '右残链',
        chains: [stubChain],
        seatNode: null,
        seatCenter: [0, -0.22, 0],
        seatHalf: [0.03, 0.22, 0.03],
        seatSpan: 0,
        armLen: tier === 2 ? 0.46 : 0.42,
        anchorX: 0.76,
        anchorY: TOP_Y - 0.06,
        isChainOnly: true,
        isTiltSingle: false,
        maxTheta: 1.10,
        phys: physS,
        _syncedTheta: physS.theta,
        _syncedOmega: physS.omega,
        bumpCooldown: 0,
      });
    }

    const _SUB_DT_REF = 0.004; // 对应 4 子步 / 16ms 的参考步长

    // 将 (theta, omega) 投影到柔性链条各质点（用于初始化或外部测试直接写入 phys.theta/omega 时）
    function _projectPendulumFromAngle(p, theta, omega) {
      const sinT = Math.sin(theta), cosT = Math.cos(theta);
      for (let ci = 0; ci < p.chains.length; ci++) {
        const ch = p.chains[ci];
        for (let i = 0; i <= ch.N; i++) {
          const r = i * ch.segLen;
          const nx = ch.anchor.x;
          const ny = ch.anchor.y - r * cosT;
          const nz = ch.anchor.z - r * sinT;
          const vx = 0;
          const vy = r * sinT * omega;
          const vz = -r * cosT * omega;
          const nd = ch.nodes[i];
          nd.x = nx; nd.y = ny; nd.z = nz;
          nd.px = nx - vx * _SUB_DT_REF;
          nd.py = ny - vy * _SUB_DT_REF;
          nd.pz = nz - vz * _SUB_DT_REF;
        }
      }
      if (p.outerCorner && p.chains[0]) {
        const tip = p.chains[0].nodes[p.chains[0].N];
        const ox = tip.x + Math.cos(-1.26) * 0.44;
        const oy = tip.y + Math.sin(-1.26) * 0.44;
        const oz = tip.z;
        const r = p.armLen + 0.35;
        const vz = -r * cosT * omega;
        const vy = r * sinT * omega;
        p.outerCorner.x = ox; p.outerCorner.y = oy; p.outerCorner.z = oz;
        p.outerCorner.px = ox; p.outerCorner.py = oy - vy * _SUB_DT_REF; p.outerCorner.pz = oz - vz * _SUB_DT_REF;
        if (p.tailChain) {
          const tc = p.tailChain;
          for (let i = 0; i <= tc.N; i++) {
            const nd = tc.nodes[i];
            const ty = oy - i * tc.segLen;
            nd.x = ox; nd.y = ty; nd.z = oz;
            nd.px = ox; nd.py = ty - vy * _SUB_DT_REF; nd.pz = oz - vz * _SUB_DT_REF;
          }
        }
      }
      p._syncedTheta = theta;
      p._syncedOmega = omega;
    }

    // 向柔性链条施加真实物理冲量（底部座板先加速、中段链节惯性滞后 -> 自然产生弯曲与鞭梢波！）
    function _injectPendulumVelocity(p, dvz, dvx, dvy, subDt, asym, hitFrac) {
      const dtScale = subDt || _SUB_DT_REF;
      const fracCenter = hitFrac != null ? hitFrac : 1.0;
      const asy = asym || 0;
      for (let ci = 0; ci < p.chains.length; ci++) {
        const ch = p.chains[ci];
        const sideMul = p.chains.length === 2 ? (ci === 0 ? 1 - asy : 1 + asy) : 1.0;
        for (let i = 1; i <= ch.N; i++) {
          const f = i / ch.N; // 0=顶环, 1=座板
          // 若撞击点在中段(hitFrac<0.85)，高斯集中到撞击链节；否则集中在座板端并留出中段滞后弯曲！
          let w;
          if (fracCenter < 0.85) {
            const distF = Math.abs(f - fracCenter);
            // 撞击中段链节时，撞击点附近获最大凹弯冲量，同时带动下端自然甩动
            w = Math.min(1.15, Math.exp(-(distF * distF) / 0.16) + 0.42 * f);
          } else {
            // 下端座板获最大推力，中段故意保持较低初速 -> 瞬间拉出真实的柔性弯曲弧线！
            w = f * f * f;
          }
          const nd = ch.nodes[i];
          nd.px -= (dvx * w * sideMul) * dtScale;
          nd.py -= (dvy * w * sideMul) * dtScale;
          nd.pz -= (dvz * w * sideMul) * dtScale;
        }
      }
      if (p.outerCorner) {
        p.outerCorner.px -= (dvx * 0.85) * dtScale;
        p.outerCorner.py -= (dvy * 0.85) * dtScale;
        p.outerCorner.pz -= (dvz * 0.85) * dtScale;
      }
    }

    // 从 Verlet 质点状态同步读出等效摆角 theta / 角速度 omega 及座板 3D 位姿
    function _syncPendulumOutputs(p, subDt) {
      const dtEff = Math.max(1e-4, subDt || _SUB_DT_REF);
      let tipX = 0, tipY = 0, tipZ = 0, tipVx = 0, tipVy = 0, tipVz = 0;
      const cnt = p.chains.length;
      for (let ci = 0; ci < cnt; ci++) {
        const ch = p.chains[ci];
        const nd = ch.nodes[ch.N];
        tipX += nd.x; tipY += nd.y; tipZ += nd.z;
        tipVx += (nd.x - nd.px) / dtEff;
        tipVy += (nd.y - nd.py) / dtEff;
        tipVz += (nd.z - nd.pz) / dtEff;
      }
      tipX /= cnt; tipY /= cnt; tipZ /= cnt;
      tipVx /= cnt; tipVy /= cnt; tipVz /= cnt;

      const dz = tipZ - 0;
      const dy = p.anchorY - tipY;
      const theta = Math.atan2(-dz, Math.max(0.05, dy));
      const omega = -(tipVz * Math.cos(theta) + tipVy * Math.sin(theta)) / Math.max(0.25, p.armLen);
      p.phys.theta = theta;
      p.phys.omega = Math.max(-8.0, Math.min(8.0, omega));
      p._syncedTheta = p.phys.theta;
      p._syncedOmega = p.phys.omega;

      // 更新 3D 座板位姿（由双链末端或单链+外角粒子精确构造正交基，零脱节/零穿模）
      if (p.seatNode && !p.isChainOnly) {
        if (p.chains.length === 2) {
          const cL = p.chains[0], cR = p.chains[1];
          const pL = cL.nodes[cL.N], pR = cR.nodes[cR.N];
          const uL = cL.nodes[cL.N - 1], uR = cR.nodes[cR.N - 1];
          _vX.set(pR.x - pL.x, pR.y - pL.y, pR.z - pL.z);
          if (_vX.lengthSq() < 1e-6) _vX.set(1, 0, 0);
          else _vX.normalize();
          _vTmpA.set(uL.x - pL.x, uL.y - pL.y, uL.z - pL.z);
          _vTmpB.set(uR.x - pR.x, uR.y - pR.y, uR.z - pR.z);
          _vY.copy(_vTmpA).add(_vTmpB);
          if (_vY.lengthSq() < 1e-6) _vY.set(0, 1, 0);
          else _vY.normalize();
          _vZ.crossVectors(_vX, _vY);
          if (_vZ.lengthSq() < 1e-6) _vZ.set(0, 0, 1);
          else _vZ.normalize();
          _vY.crossVectors(_vZ, _vX).normalize();
          _mBasis.makeBasis(_vX, _vY, _vZ);
          p.seatNode.quaternion.setFromRotationMatrix(_mBasis);
          p.seatNode.position.set(
            (pL.x + pR.x) * 0.5 - _vY.x * 0.025,
            (pL.y + pR.y) * 0.5 - _vY.y * 0.025,
            (pL.z + pR.z) * 0.5 - _vY.z * 0.025
          );
        } else if (p.isTiltSingle && p.outerCorner) {
          const c0 = p.chains[0];
          const pIn = c0.nodes[c0.N];
          const pOut = p.outerCorner;
          _vX.set(pOut.x - pIn.x, pOut.y - pIn.y, pOut.z - pIn.z);
          if (_vX.lengthSq() < 1e-6) _vX.set(0.3, -0.95, 0);
          else _vX.normalize();
          // 保持座板面大致朝前(+Z)，随链条末端方向自然倾斜
          _vZ.set(0, 0, 1);
          _vY.crossVectors(_vZ, _vX);
          if (_vY.lengthSq() < 1e-6) _vY.set(0, 1, 0);
          else _vY.normalize();
          _vZ.crossVectors(_vX, _vY).normalize();
          _mBasis.makeBasis(_vX, _vY, _vZ);
          p.seatNode.quaternion.setFromRotationMatrix(_mBasis);
          p.seatNode.position.set(pIn.x, pIn.y, pIn.z);
        }
      }

      for (let ci = 0; ci < p.chains.length; ci++) p.chains[ci].syncVisuals();
      if (p.tailChain) p.tailChain.syncVisuals();
    }

    // 约束求解辅助：距离约束（allowSlack=true 为真实铁链单向受拉约束！）
    function _solveDistConstraint(a, b, targetLen, allowSlack, minLen) {
      const wA = a.invMass, wB = b.invMass;
      const wSum = wA + wB;
      if (wSum <= 0) return;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 1e-7) return;
      let diff = 0;
      if (allowSlack) {
        if (d > targetLen) diff = (d - targetLen) / d; // 受拉紧绷：绝不拉长
        else if (d < minLen) diff = (d - minLen) / d;  // 防链路堆叠：下限软顶出
        else return; // 松弛区：自由受重力弯曲下垂！
      } else {
        diff = (d - targetLen) / d; // 刚性木座板跨距：精确保持 0.44m
      }
      const sA = (wA / wSum) * diff;
      const sB = (wB / wSum) * diff;
      a.x += dx * sA; a.y += dy * sA; a.z += dz * sA;
      b.x -= dx * sB; b.y -= dy * sB; b.z -= dz * sB;
    }

    function _stepVerletPhysics(cdt) {
      // 固定 250Hz 物理子步累加器（FIXED_SUB_DT === _SUB_DT_REF === 0.004s）：
      // 彻底消除主场景 30fps 节流 / 16ms↔33ms 变步长下 Verlet 隐式速度 (x-px) 失真与 4× 重力下坠颤动！
      const subDt = _SUB_DT_REF;
      const subDt2 = subDt * subDt;
      const G = -9.81;

      // 检测外部（如单元测试）是否直接改写了 phys.theta / phys.omega
      for (let pi = 0; pi < swingPendulums.length; pi++) {
        const p = swingPendulums[pi];
        if (Math.abs(p.phys.theta - p._syncedTheta) > 1e-4 || Math.abs(p.phys.omega - p._syncedOmega) > 1e-4) {
          _projectPendulumFromAngle(p, p.phys.theta, p.phys.omega);
        }
      }

      _physAccum = Math.min(_physAccum + cdt, subDt * 12);
      let steps = 0;
      while (_physAccum >= subDt && steps < 12) {
        _physAccum -= subDt;
        steps++;
        localT += subDt;
        const tNow = localT;
        // 1) Verlet 积分（重力 + 空间梯度微风 + 链节惯性阻尼）
        for (let ci = 0; ci < allChains.length; ci++) {
          const ch = allChains[ci];
          const phase = ci * 1.37;
          if (ch.pinnedToNode) {
            const pn = ch.pinnedToNode;
            ch.nodes[0].x = pn.x; ch.nodes[0].y = pn.y; ch.nodes[0].z = pn.z;
            ch.nodes[0].px = pn.x; ch.nodes[0].py = pn.y; ch.nodes[0].pz = pn.z;
          }
          for (let i = 1; i <= ch.N; i++) {
            const nd = ch.nodes[i];
            const isTip = (i === ch.N && nd.invMass < 0.5);
            const damp = isTip ? 0.9978 : 0.9935;
            let vx = (nd.x - nd.px) * damp;
            let vy = (nd.y - nd.py) * damp;
            let vz = (nd.z - nd.pz) * damp;
            // 限速防爆
            const vMag = Math.hypot(vx, vy, vz);
            const maxStep = 0.085;
            if (vMag > maxStep) { const sc = maxStep / vMag; vx *= sc; vy *= sc; vz *= sc; }
            nd.px = nd.x; nd.py = nd.y; nd.pz = nd.z;
            // 沿链高空间交错的轻风（使链条呈现柔和自然微弧，而非僵直一根）
            const f = i / ch.N;
            const breezeZ = Math.sin(tNow * 1.45 + phase + f * 2.2) * 0.22;
            const breezeX = Math.cos(tNow * 1.12 + phase * 1.7 + f * 2.6) * 0.09;
            nd.x += vx + breezeX * subDt2;
            nd.y += vy + G * subDt2;
            nd.z += vz + breezeZ * subDt2;
          }
        }
        // T2 单链倾斜座板外角质点积分
        for (let pi = 0; pi < swingPendulums.length; pi++) {
          const oc = swingPendulums[pi].outerCorner;
          if (!oc) continue;
          const vx = (oc.x - oc.px) * 0.996;
          const vy = (oc.y - oc.py) * 0.996;
          const vz = (oc.z - oc.pz) * 0.996;
          oc.px = oc.x; oc.py = oc.y; oc.pz = oc.z;
          oc.x += vx + 0.35 * subDt2; // 轻微向外张力避免与内链完全重合
          oc.y += vy + G * subDt2;
          oc.z += vz;
        }

        // 2) PBD 约束迭代（10 轮：单向受拉铁链 + 刚性座板跨距 + 地面/顶梁/A字架限位）
        for (let iter = 0; iter < 10; iter++) {
          for (let ci = 0; ci < allChains.length; ci++) {
            const ch = allChains[ci];
            if (ch.pinnedToNode) {
              const pn = ch.pinnedToNode;
              ch.nodes[0].x = pn.x; ch.nodes[0].y = pn.y; ch.nodes[0].z = pn.z;
            }
            for (let i = 0; i < ch.N; i++) {
              _solveDistConstraint(ch.nodes[i], ch.nodes[i + 1], ch.segLen, true, ch.minSegLen);
            }
          }
          // 刚性座板约束
          for (let pi = 0; pi < swingPendulums.length; pi++) {
            const p = swingPendulums[pi];
            if (p.chains.length === 2) {
              const pL = p.chains[0].nodes[p.chains[0].N];
              const pR = p.chains[1].nodes[p.chains[1].N];
              _solveDistConstraint(pL, pR, p.seatSpan, false, p.seatSpan);
              // 防座板左右翻转穿插
              if (pR.x < pL.x + 0.24) {
                const midX = (pL.x + pR.x) * 0.5;
                pL.x = midX - 0.12;
                pR.x = midX + 0.12;
              }
            } else if (p.isTiltSingle && p.outerCorner) {
              const pIn = p.chains[0].nodes[p.chains[0].N];
              _solveDistConstraint(pIn, p.outerCorner, p.seatSpan, false, p.seatSpan);
            }
          }
          // 地面 / 顶梁 / A字侧架碰撞限制
          for (let ci = 0; ci < allChains.length; ci++) {
            const ch = allChains[ci];
            for (let i = 1; i <= ch.N; i++) {
              const nd = ch.nodes[i];
              if (nd.y < 0.055) nd.y = 0.055;
              if (nd.y > TOP_Y - 0.045) nd.y = TOP_Y - 0.045;
              if (nd.x < -1.26) nd.x = -1.26;
              if (nd.x >  1.26) nd.x =  1.26;
            }
          }
          for (let pi = 0; pi < swingPendulums.length; pi++) {
            const oc = swingPendulums[pi].outerCorner;
            if (oc && oc.y < 0.055) oc.y = 0.055;
          }
        }
      }

      for (let pi = 0; pi < swingPendulums.length; pi++) {
        _syncPendulumOutputs(swingPendulums[pi], subDt);
      }
    }

    // 初始化所有链条到自然起始微摆角并同步网格
    for (let pi = 0; pi < swingPendulums.length; pi++) {
      const p = swingPendulums[pi];
      _projectPendulumFromAngle(p, p.phys.theta, p.phys.omega);
      _syncPendulumOutputs(p, _SUB_DT_REF);
    }

    const quickButtons = tier >= 3
      ? [{ label: '⬅️ 轻荡左秋千', tag: 'leftSwing' }, { label: '⛓️ 晃动右断链', tag: 'rightSwing' }]
      : [{ label: '⬅️ 荡左秋千', tag: 'leftSwing' }, { label: '➡️ 推右秋千', tag: 'rightSwing' }];

    HKP.attachElectronicFX(root, {
      id: 'parkSwing',
      label: '公园双人秋千架',
      quickButtons,
      onInteract: (hitCtx) => {
        const tag = (hitCtx && hitCtx.tag) || 'leftSwing';
        if (tag === 'rightSwing') {
          const pR = _getPendulum('right');
          const pS = _getPendulum('stub');
          if (pR) {
            // 沿座板当前运动或交替方向施加强力推荡 + 轻微上抬与非对称扭转 -> 铁链瞬间产生肉眼可见的柔性弯曲！
            const dir = pR.phys.omega >= 0 ? 1 : -1;
            _injectPendulumVelocity(pR, -dir * (tier >= 2 ? 2.6 : 3.9), (rnd() - 0.5) * 0.65, 0.85, _SUB_DT_REF, 0.12, 1.0);
            _syncPendulumOutputs(pR, _SUB_DT_REF);
          }
          if (pS) {
            _injectPendulumVelocity(pS, 2.2, 0.45, 0.35, _SUB_DT_REF, 0, 0.72);
            _syncPendulumOutputs(pS, _SUB_DT_REF);
          }
        } else {
          const pL = _getPendulum('left');
          if (pL) {
            const dir = pL.phys.omega >= 0 ? 1 : -1;
            _injectPendulumVelocity(pL, -dir * 4.1, (rnd() - 0.5) * 0.60, 0.92, _SUB_DT_REF, 0.14, 1.0);
            _syncPendulumOutputs(pL, _SUB_DT_REF);
          }
        }
      },
      onUpdate: (dt) => {
        const cdt = Math.min(0.045, Math.max(0.001, dt || 0.016));
        for (let pi = 0; pi < swingPendulums.length; pi++) {
          if (swingPendulums[pi].bumpCooldown > 0) {
            swingPendulums[pi].bumpCooldown = Math.max(0, swingPendulums[pi].bumpCooldown - cdt);
          }
        }
        _stepVerletPhysics(cdt);
      },
    });

    const _swInvMat = new T.Matrix4();
    const _swInvRoot = new T.Matrix4();
    const _swV0 = new T.Vector3();
    const _swV1 = new T.Vector3();
    const _swVelLocal = new T.Vector3();
    const _swSeatW = new T.Vector3();
    const _swRotOnly = new T.Matrix3();
    let _lastSwingToastT = -10;

    function _getPendulum(id) {
      for (let i = 0; i < swingPendulums.length; i++) {
        if (swingPendulums[i].id === id) return swingPendulums[i];
      }
      return null;
    }

    function applyBumpImpulse(pendulumId, worldVx, worldVz, strength) {
      const p = _getPendulum(pendulumId);
      if (!p) return 0;
      root.updateMatrixWorld(true);
      _swInvRoot.copy(root.matrixWorld).invert();
      _swRotOnly.setFromMatrix4(_swInvRoot);
      _swVelLocal.set(worldVx || 0, 0, worldVz || 0).applyMatrix3(_swRotOnly);
      const gain = (strength != null ? strength : 1.0) * (p.isChainOnly ? 1.15 : 1.38);
      const prevOmega = p.phys.omega;
      _injectPendulumVelocity(p, _swVelLocal.z * gain, _swVelLocal.x * gain * 0.55, Math.abs(_swVelLocal.z) * 0.18, _SUB_DT_REF, 0.08, 1.0);
      _syncPendulumOutputs(p, _SUB_DT_REF);
      return p.phys.omega - prevOmega;
    }

    function bumpFromPlayer(px, py, pz, vx, vz, pR, pH, dt) {
      root.updateMatrixWorld(true);
      const cdt = Math.min(0.05, Math.max(0.004, dt || 0.016));
      const rad = pR || 0.28;
      const h = pH || 1.78;
      const spd = Math.hypot(vx || 0, vz || 0);
      _swInvRoot.copy(root.matrixWorld).invert();
      _swRotOnly.setFromMatrix4(_swInvRoot);
      _swVelLocal.set(vx || 0, 0, vz || 0).applyMatrix3(_swRotOnly);

      const softPassIds = {};
      let hit = false;
      let hitId = null;
      let statusText = '';
      let nudgeX = 0;
      let nudgeZ = 0;

      for (let i = 0; i < swingPendulums.length; i++) {
        const p = swingPendulums[i];
        let contacted = false;
        let hitSideOnly = false;
        let hitFrac = 1.0;

        // 1) 座板 OBB 与玩家圆柱检测
        if (!p.isChainOnly && p.seatNode) {
          const mat = p.seatNode.matrixWorld;
          _swSeatW.set(p.seatCenter[0], p.seatCenter[1], p.seatCenter[2]).applyMatrix4(mat);
          if (_swSeatW.y + p.seatHalf[1] + 0.06 >= py && _swSeatW.y - p.seatHalf[1] - 0.06 <= py + h) {
            _swInvMat.copy(mat).invert();
            const sampleY = Math.max(py + 0.12, Math.min(py + h - 0.10, _swSeatW.y));
            _swV0.set(px, sampleY, pz).applyMatrix4(_swInvMat);
            const lx = _swV0.x - p.seatCenter[0];
            const ly = _swV0.y - p.seatCenter[1];
            const lz = _swV0.z - p.seatCenter[2];
            const clX = Math.max(-p.seatHalf[0], Math.min(p.seatHalf[0], lx));
            const clY = Math.max(-p.seatHalf[1], Math.min(p.seatHalf[1], ly));
            const clZ = Math.max(-p.seatHalf[2], Math.min(p.seatHalf[2], lz));
            const dx = lx - clX, dy = ly - clY, dz = lz - clZ;
            const d3 = Math.hypot(dx, dy, dz);
            if (d3 < rad + 0.025) {
              contacted = true;
              hitFrac = 1.0;
              hitSideOnly = Math.abs(dx) > Math.abs(dz) * 1.35 && Math.abs(lz) < p.seatHalf[2] * 0.85;
            }
          }
        }

        // 2) 柔性铁链逐段检测（玩家躯干撞到铁链中段时，直接在该链节高度产生局部凹弯！）
        if (!contacted) {
          const rMat = root.matrixWorld;
          for (let ci = 0; ci < p.chains.length && !contacted; ci++) {
            const ch = p.chains[ci];
            for (let k = ch.N - 1; k >= 0; k--) {
              const a = ch.nodes[k], b = ch.nodes[k + 1];
              _swV0.set(a.x, a.y, a.z).applyMatrix4(rMat);
              _swV1.set(b.x, b.y, b.z).applyMatrix4(rMat);
              const minY = Math.min(_swV0.y, _swV1.y), maxY = Math.max(_swV0.y, _swV1.y);
              if (py + h < minY || py > maxY) continue;
              const mx = (_swV0.x + _swV1.x) * 0.5, mz = (_swV0.z + _swV1.z) * 0.5;
              if (Math.hypot(px - mx, pz - mz) < rad + 0.04) {
                contacted = true;
                hitFrac = (k + 0.5) / ch.N;
                break;
              }
            }
          }
        }

        if (!contacted) continue;
        hit = true;
        hitId = p.id;
        if (!hitSideOnly && Math.abs(p.phys.theta) < p.maxTheta * 0.86) {
          softPassIds[p.id] = true;
        }

        const cosT = Math.max(0.38, Math.cos(p.phys.theta));
        const seatVzLocal = -p.armLen * cosT * p.phys.omega;
        _swV0.set(px, py + 0.6, pz).applyMatrix4(_swInvRoot);
        const seatZ = -p.armLen * Math.sin(p.phys.theta);
        const pushSignZ = (seatZ >= _swV0.z) ? 1 : -1;

        if (spd > 0.08) {
          const effVz = Math.abs(_swVelLocal.z) > 0.12 ? _swVelLocal.z : (pushSignZ * spd * 0.65);
          const relVz = effVz - seatVzLocal;
          if (Math.abs(relVz) > 0.05 || Math.abs(_swVelLocal.z) > 0.08) {
            const boost = p.isChainOnly ? 1.15 : 1.42;
            const prevOmega = p.phys.omega;
            const dvz = (effVz * boost - seatVzLocal) * Math.min(0.85, 0.42 + cdt * 12.0);
            const dvx = _swVelLocal.x * 0.45;
            const dvy = Math.abs(dvz) * 0.18;
            // 按撞击侧偏移计算左右链非对称度，让座板真实发生微扭转
            const asym = Math.max(-0.22, Math.min(0.22, (_swV0.x - p.anchorX) * 0.45));
            _injectPendulumVelocity(p, dvz, dvx, dvy, _SUB_DT_REF, asym, hitFrac);
            _syncPendulumOutputs(p, _SUB_DT_REF);
            const dOmega = Math.abs(p.phys.omega - prevOmega);
            if (dOmega > 0.45 && localT - _lastSwingToastT > 0.75) {
              _lastSwingToastT = localT;
              statusText = `撞动${p.label} · 柔性链条荡动中`;
              if (root.userData.electronicInteract) {
                root.userData.electronicInteract.state = 'active';
                root.userData.electronicInteract.statusText = statusText;
              }
            }
          }
        } else if (Math.abs(seatVzLocal) > 0.25 && p.bumpCooldown <= 0) {
          // 玩家站立不动时秋千回摆撞上玩家 -> 柔性回弹 + 链条反向弯曲！
          p.bumpCooldown = 0.22;
          const recoilSign = seatVzLocal >= 0 ? 1 : -1;
          for (let ci = 0; ci < p.chains.length; ci++) {
            const ch = p.chains[ci];
            for (let k = 1; k <= ch.N; k++) {
              const nd = ch.nodes[k];
              const vx = nd.x - nd.px, vy = nd.y - nd.py, vz = nd.z - nd.pz;
              const f = k / ch.N;
              const rev = f > 0.65 ? -0.48 : 0.25; // 座板端反向弹回、中上段因惯性继续前冲 -> 瞬间弯曲！
              nd.px = nd.x - vx * rev;
              nd.py = nd.y - vy * Math.abs(rev);
              nd.pz = nd.z - vz * rev;
            }
          }
          _syncPendulumOutputs(p, _SUB_DT_REF);
          const e = root.matrixWorld.elements;
          const zLen = Math.hypot(e[8], e[9], e[10]) || 1;
          const nudge = Math.min(0.035, Math.abs(seatVzLocal) * 0.014) * recoilSign;
          nudgeX += (e[8] / zLen) * nudge;
          nudgeZ += (e[10] / zLen) * nudge;
        }
      }

      return { hit, hitId, softPassIds, nudgeX, nudgeZ, statusText };
    }

    function _maxBendOf(p) {
      if (!p) return 0;
      let m = 0;
      for (let ci = 0; ci < p.chains.length; ci++) {
        if (p.chains[ci].maxBend > m) m = p.chains[ci].maxBend;
      }
      return m;
    }

    root.userData.__swingPhysics = {
      pendulums: swingPendulums,
      chains: allChains,
      bumpFromPlayer,
      applyBumpImpulse,
      getState: () => ({
        left: { theta: physL.theta, omega: physL.omega, maxChainBend: _maxBendOf(_getPendulum('left')) },
        right: { theta: physR.theta, omega: physR.omega, maxChainBend: _maxBendOf(_getPendulum('right')) },
        stub: { theta: physS.theta, omega: physS.omega, maxChainBend: _maxBendOf(_getPendulum('stub')) },
      }),
    };

    HKP.bindColliders(root, colliders);
    root.userData.__hkAllowGuardedFlatten = true;
    {
      const dynParts = [leftSwingG, rightSwingG, leftSeatG, rightSeatG, chainInst].filter(Boolean);
      for (let ci = 0; ci < allChains.length; ci++) {
        const ch = allChains[ci];
        for (let si = 0; si < ch.segColliders.length; si++) dynParts.push(ch.segColliders[si].node);
      }
      root.userData.__hkDynamicParts = dynParts;
    }
    _hkAtlasToonMaterials(root);
    return HKP.finalizeProp(root, {
      footings: footingsG, frame: frameG, hardware: hardwareG, leftSwing: leftSwingG, rightSwing: rightSwingG,
    }, 'park_shrine/parkSwing', seed, weathering);
  }

  // 2. 锈蚀儿童滑梯（parkSlide · v3.0 精修版：平台护栏+落地支脚防悬空/4 态锈蚀演化/5 部件/物理滑落交互/10 精准碰撞体）
  function buildParkSlide(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'metalSlide';
    const tier = HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 83 + tier * 163);
    const root = HKP.createPropRoot(parent, opts, `prop_slide_${variant}_t${tier}`);

    const footingsG = group(root, 0, 0, 0, 'footings');
    const legsG     = group(root, 0, 0, 0, 'legs');
    const ladderG   = group(root, 0, 0, 0, 'ladder');
    const platformG = group(root, 0, 0, 0, 'platform');
    const chuteG    = group(root, 0, 0, 0, 'chute');

    // 经典昭和公园配色：青蓝烤漆平台/挡边 + 褪色芥末黄立柱 + 拉丝不锈钢滑道
    const blueMat   = HKP.makeToonMat({ map: _psMetalTex(seed, tier, 0x457c9e), color: 0xffffff });
    const steelMat  = HKP.makeToonMat({ map: _psSteelSlideTex(seed + 7, tier), color: 0xffffff });
    const frameMat  = HKP.makeToonMat({ map: _psMetalTex(seed + 13, tier, 0xb8823c), color: 0xffffff });
    const concMat   = HKP.makeToonMat({ map: _psStoneTex(seed + 19, tier, 0x919087), color: 0xffffff });
    const colliders = [];

    const PLAT_Y = 1.42;
    const PLAT_X0 = -1.08, PLAT_X1 = -0.42;
    const HALF_W = 0.30;
    const RAIL_X = PLAT_X0 - 0.14; // -1.22

    // 1) footingsG: 4 块平台柱础 + 2 块扶梯扶手独立锚固墩 + 2 块滑道底端柱础（全部严密锁死 y=0.000）
    for (const lx of [PLAT_X0, PLAT_X1]) for (const lz of [-HALF_W, HALF_W]) {
      box(footingsG, concMat, lx, 0.045, lz, 0.16, 0.09, 0.16, true);
    }
    for (const lz of [-HALF_W, HALF_W]) {
      box(footingsG, concMat, RAIL_X, 0.035, lz, 0.11, 0.07, 0.11, true);
    }
    for (const lz of [-HALF_W + 0.04, HALF_W - 0.04]) {
      box(footingsG, concMat, 1.54, 0.04, lz, 0.16, 0.08, 0.16, true);
    }
    if (tier >= 3) {
      for (const [mx, mz] of [[-1.08, 0.36], [-1.22, -0.34], [-0.42, -0.36], [1.54, 0.34]]) {
        ellipsoid(footingsG, toon(0x3f5e32), mx, 0.022, mz, 0.06, 0.025, 0.05);
      }
      // 已移除悬空/穿模沙坑底盘，保持资产底部干练贴地
    }

    // 2) legsG: 4 根主立柱 + 侧横撑 + T3 有叶藤蔓攀附
    for (const lx of [PLAT_X0, PLAT_X1]) for (const lz of [-HALF_W, HALF_W]) {
      cylinder(legsG, frameMat, [lx, 0.06, lz], [lx, PLAT_Y + 0.04, lz], 0.034, 8);
      colliders.push({ type: 'cylinder', tag: 'trunk', a: [lx, 0.0, lz], b: [lx, PLAT_Y + 0.04, lz], radius: 0.042, radialSegs: 8 });
    }
    for (const lz of [-HALF_W, HALF_W]) {
      cylinder(legsG, frameMat, [PLAT_X0, 0.72, lz], [PLAT_X1, 0.72, lz], 0.020, 6);
      colliders.push({ type: 'cylinder', tag: 'trunk', a: [PLAT_X0, 0.72, lz], b: [PLAT_X1, 0.72, lz], radius: 0.024, radialSegs: 6 });
    }
    if (tier >= 3) {
      _psLeafyVine(legsG, [[-1.12, 0.08, 0.32], [-1.14, 0.48, 0.28], [-1.06, 0.92, 0.33], [-1.06, 1.38, 0.28], [-0.90, 1.46, 0.31]], rnd, 0.88);
    }

    // 3) ladderG: 5 档防滑踏步 + 双侧扶手管（底端 y=0.02 严密插进独立水泥墩，绝不悬空！）+ 横向焊接连杆
    for (let r = 0; r < 5; r++) {
      if (tier === 2 && r === 2) continue;
      if (tier >= 3 && r === 3) continue; // T3 第 4 档缺失
      const ry = 0.26 + r * 0.25;
      if (tier >= 3 && r === 1) {
        // T3 第 2 档踏步右端焊点锈断、左端仍焊死在左立柱并向下斜垂
        cylinder(ladderG, steelMat, [PLAT_X0, ry, -HALF_W + 0.02], [PLAT_X0, ry - 0.14, HALF_W - 0.06], 0.020, 8);
      } else {
        const skew = tier >= 3 && r === 2 ? 0.035 : 0;
        cylinder(ladderG, steelMat, [PLAT_X0, ry, -HALF_W + 0.02], [PLAT_X0, ry - skew, HALF_W - 0.02], 0.020, 8);
      }
    }
    for (const lz of [-HALF_W, HALF_W]) {
      // 扶手管直插水泥锚固墩 (y=0.02) -> 顶部顺滑弯入顶平台护栏立柱
      curve(ladderG, blueMat, [
        [RAIL_X, 0.02, lz],
        [RAIL_X, PLAT_Y + 0.22, lz],
        [RAIL_X + 0.02, PLAT_Y + 0.39, lz],
        [PLAT_X0, PLAT_Y + 0.42, lz],
      ], 0.019, 16, 8);
      // 双道水平钢连杆将扶手管牢固焊接到后立柱
      cylinder(ladderG, blueMat, [RAIL_X, 0.42, lz], [PLAT_X0, 0.42, lz], 0.014, 6);
      cylinder(ladderG, blueMat, [RAIL_X, 1.12, lz], [PLAT_X0, 1.12, lz], 0.014, 6);
    }
    colliders.push(
      // 梯架只覆盖平台踏面以下 (y <= 1.24)，绝不挡住平台站立或从梯顶走向平台！
      { type: 'box', tag: 'bough', kind: 'solid', center: [PLAT_X0 - 0.04, 0.62, 0], size: [0.12, 1.24, 0.66] },
      { type: 'box', tag: 'trunk', center: [PLAT_X0, 0.045, -HALF_W], size: [0.16, 0.09, 0.16] },
      { type: 'box', tag: 'trunk', center: [PLAT_X0, 0.045,  HALF_W], size: [0.16, 0.09, 0.16] },
      { type: 'box', tag: 'trunk', center: [PLAT_X1, 0.045, -HALF_W], size: [0.16, 0.09, 0.16] },
      { type: 'box', tag: 'trunk', center: [PLAT_X1, 0.045,  HALF_W], size: [0.16, 0.09, 0.16] },
      { type: 'box', tag: 'trunk', center: [1.54, 0.04, -HALF_W + 0.04], size: [0.16, 0.08, 0.16] },
      { type: 'box', tag: 'trunk', center: [1.54, 0.04,  HALF_W - 0.04], size: [0.16, 0.08, 0.16] }
    );

    // 4) platformG: 顶平台 + 双侧安全护栏（T3 右侧顶杆弯折凹陷）
    box(platformG, blueMat, (PLAT_X0 + PLAT_X1) * 0.5, PLAT_Y, 0, 0.70, 0.075, 0.66, true);
    for (const lz of [-HALF_W, HALF_W]) {
      const bend = (tier >= 3 && lz > 0) ? 0.07 : 0;
      cylinder(platformG, blueMat, [PLAT_X0, PLAT_Y, lz], [PLAT_X0, PLAT_Y + 0.42, lz], 0.020, 6);
      cylinder(platformG, blueMat, [PLAT_X1, PLAT_Y, lz], [PLAT_X1, PLAT_Y + 0.42 - bend, lz + bend * 0.8], 0.020, 6);
      if (tier >= 3 && lz > 0) {
        // 弯折凹陷的护栏顶横杆
        const midY = PLAT_Y + 0.34;
        cylinder(platformG, blueMat, [PLAT_X0, PLAT_Y + 0.42, lz], [(PLAT_X0 + PLAT_X1) * 0.5, midY, lz + 0.04], 0.019, 6);
        cylinder(platformG, blueMat, [(PLAT_X0 + PLAT_X1) * 0.5, midY, lz + 0.04], [PLAT_X1, PLAT_Y + 0.42 - bend, lz + bend * 0.8], 0.019, 6);
      } else {
        cylinder(platformG, blueMat, [PLAT_X0, PLAT_Y + 0.42, lz], [PLAT_X1, PLAT_Y + 0.42, lz], 0.020, 6);
      }
      // 中间安全副横杆
      cylinder(platformG, blueMat, [PLAT_X0, PLAT_Y + 0.21, lz], [PLAT_X1, PLAT_Y + 0.21, lz], 0.014, 6);
    }
    colliders.push(
      // 可行走顶平台踏面 + 左右薄护栏（梯口 PLAT_X0 与滑道口 PLAT_X1 100% 开放，不封堵上下平台！）
      { type: 'box', tag: 'climbable', kind: 'climbable', center: [(PLAT_X0 + PLAT_X1) * 0.5, PLAT_Y, 0], size: [0.74, 0.08, 0.66] },
      { type: 'box', tag: 'trunk', kind: 'solid', center: [(PLAT_X0 + PLAT_X1) * 0.5, PLAT_Y + 0.21, -HALF_W], size: [0.72, 0.42, 0.06] },
      { type: 'box', tag: 'trunk', kind: 'solid', center: [(PLAT_X0 + PLAT_X1) * 0.5, PLAT_Y + 0.21,  HALF_W], size: [0.72, 0.42, 0.06] }
    );

    // 5) chuteG: 精确衔接顶平台 (PLAT_X1, PLAT_Y) -> 落地段 (1.54, 0.20) + 前支腿贴地 y=0
    const dx = 1.54 - PLAT_X1;
    const dy = 0.20 - PLAT_Y;
    const chuteLen = Math.hypot(dx, dy);
    const chuteAng = Math.atan2(dy, dx);
    const midX = (PLAT_X1 + 1.54) * 0.5;
    const midY = (PLAT_Y + 0.20) * 0.5;

    const chutePivot = group(chuteG, midX, midY, 0);
    chutePivot.rotation.z = chuteAng;
    box(chutePivot, steelMat, 0, 0, 0, chuteLen, 0.05, 0.54, true);
    box(chutePivot, blueMat, 0, 0.095, -0.285, chuteLen, 0.22, 0.045, true);
    const railR = box(chutePivot, blueMat, 0, 0.095, 0.285, chuteLen, 0.22, 0.045, true);
    if (tier >= 3) railR.rotation.x = 0.09;

    // T3 滑道底口与沙坑散落干枯落叶
    // 已移除滑道底粗糙六角片，滑落松果与落叶仅在交互触发时动态生成

    // 水平落地缓冲段 + 前支腿接地 y = 0.000
    box(chuteG, steelMat, 1.66, 0.20, 0, 0.28, 0.05, 0.54, true);
    for (const lz of [-0.26, 0.26]) {
      cylinder(chuteG, frameMat, [1.54, 0.04, lz], [1.54, 0.20, lz], 0.026, 8);
      colliders.push({ type: 'cylinder', tag: 'trunk', a: [1.54, 0.0, lz], b: [1.54, 0.22, lz], radius: 0.036, radialSegs: 8 });
    }
    colliders.push(
      // 斜向滑道底板与落地缓冲垫为可踩踏/滑行斜面 (kind: climbable)；两侧挡边为低矮薄实心导边
      { type: 'box', tag: 'branch', kind: 'climbable', center: [0, 0, 0], size: [chuteLen, 0.06, 0.56], bindTo: chutePivot },
      { type: 'box', tag: 'branch', kind: 'solid', center: [0, 0.095, -0.285], size: [chuteLen, 0.22, 0.05], bindTo: chutePivot },
      { type: 'box', tag: 'branch', kind: 'solid', center: [0, 0.095,  0.285], size: [chuteLen, 0.22, 0.05], bindTo: chutePivot },
      { type: 'box', tag: 'branch', kind: 'climbable', center: [1.66, 0.20, 0], size: [0.28, 0.06, 0.56] }
    );
    // 无沙坑底盘，对应碰撞体同步移除

    chuteG.userData.interactTag = 'chute';
    ladderG.userData.interactTag = 'ladder';

    const pebbles = [];
    const _pcDarkMat = toon(0x5c3a20);
    const _pcWarmMat = toon(0x784e2c);
    const _pcStemMat = toon(0x3f2816);
    const _leafMats = [toon(0xc98a2e), toon(0xb84c2c), toon(0xd4a438)];
    // 风格化落叶（扁平折扇银杏/枫叶轮廓，严密贴合滑道）
    const _leafShape = new T.Shape();
    _leafShape.moveTo(0, -0.026);
    _leafShape.quadraticCurveTo(0.026, -0.012, 0.032, 0.016);
    _leafShape.quadraticCurveTo(0.012, 0.028, 0.004, 0.016);
    _leafShape.lineTo(0, 0.030);
    _leafShape.lineTo(-0.004, 0.016);
    _leafShape.quadraticCurveTo(-0.012, 0.028, -0.032, 0.016);
    _leafShape.quadraticCurveTo(-0.026, -0.012, 0, -0.026);
    const _leafGeo = new T.ShapeGeometry(_leafShape, 4);
    _leafGeo.rotateX(-Math.PI / 2);

    function _makePinecone() {
      const g = new T.Group();
      const tier1 = new T.Mesh(new T.ConeGeometry(0.017, 0.018, 6), _pcDarkMat);
      tier1.position.y = -0.008; g.add(tier1);
      const tier2 = new T.Mesh(new T.ConeGeometry(0.015, 0.018, 6), _pcWarmMat);
      tier2.position.y = 0.002; tier2.rotation.y = 0.52; g.add(tier2);
      const tier3 = new T.Mesh(new T.ConeGeometry(0.011, 0.015, 6), _pcDarkMat);
      tier3.position.y = 0.012; g.add(tier3);
      const stem = new T.Mesh(new T.CylinderGeometry(0.0025, 0.003, 0.010, 5), _pcStemMat);
      stem.position.y = -0.019; g.add(stem);
      g.rotation.x = Math.PI / 2;
      return g;
    }

    let shakeTimer = 0;
    let localT = 0;

    function spawnPebbles() {
      while (pebbles.length > 4) { const old = pebbles.shift(); chuteG.remove(old.mesh); }
      for (let i = 0; i < 3; i++) {
        const isLeaf = (i % 2 === 1);
        let pm;
        if (isLeaf) {
          pm = new T.Mesh(_leafGeo, HKP.cloneToonMaterial(_leafMats[Math.floor(Math.random() * _leafMats.length)]));
          pm.material.side = T.DoubleSide;
          pm.rotation.z = chuteAng;
        } else {
          pm = _makePinecone();
        }
        const zOff = (i - 1) * 0.13 + (Math.random() - 0.5) * 0.04;
        pm.position.set(PLAT_X1 + 0.05, PLAT_Y + 0.02, zOff);
        pm.visible = false;
        chuteG.add(pm);
        pebbles.push({ mesh: pm, isLeaf, s: -i * 0.20, v: (isLeaf ? 0.25 : 0.42) + Math.random() * 0.18, z: zOff, airborne: false, vx: 0, vy: 0, age: 0, phase: Math.random() * 6.28 });
      }
    }

    HKP.attachElectronicFX(root, {
      id: 'parkSlide',
      label: '锈蚀儿童滑梯',
      initialStatus: '点击滑落松果石子或轻晃锈蚀扶梯',
      quickButtons: [{ label: '🌰 滑落松果石子', tag: 'chute' }, { label: '🪜 摇晃扶梯', tag: 'ladder' }],
      onTrigger: (api, hitCtx) => {
        const tag = (hitCtx && hitCtx.tag) || 'chute';
        if (tag === 'ladder') {
          shakeTimer = 0.9;
          api.statusText = '锈蚀扶梯发出嘎吱轻震，几颗松果顺滑道滚落…';
        } else {
          api.statusText = '松果与石子沿不锈钢滑道加速滚落并弹出沙坑…';
        }
        spawnPebbles();
      },
      onReset: (api) => {
        shakeTimer = 0;
        ladderG.rotation.z = 0;
        while (pebbles.length) { const p = pebbles.pop(); chuteG.remove(p.mesh); }
        api.statusText = '已复位';
      },
      onUpdate: (dt) => {
        const cdt = Math.min(0.04, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (shakeTimer > 0) {
          shakeTimer = Math.max(0, shakeTimer - cdt);
          ladderG.rotation.z = Math.sin(localT * 34) * 0.016 * (shakeTimer / 0.9);
        } else {
          ladderG.rotation.z = 0;
        }
        const cosA = Math.cos(chuteAng), sinA = Math.sin(chuteAng);
        for (let i = pebbles.length - 1; i >= 0; i--) {
          const p = pebbles[i];
          p.age += cdt;
          if (!p.airborne) {
            const accel = tier >= 3 ? 2.8 : 4.6;
            p.v += accel * cdt;
            p.s += p.v * cdt;
            if (p.s < 0) { p.mesh.visible = false; continue; }
            p.mesh.visible = true;
            if (p.s <= chuteLen) {
              const bump = (tier >= 3 && Math.abs(p.s - chuteLen * 0.55) < 0.20) ? 0.018 * Math.abs(Math.sin(p.s * 18)) : 0;
              const surfY = p.isLeaf ? 0.012 : 0.022;
              const swayZ = p.isLeaf ? Math.sin(p.age * 7 + p.phase) * 0.028 : 0;
              p.mesh.position.set(PLAT_X1 + p.s * cosA, PLAT_Y + p.s * sinA + surfY + bump, p.z + swayZ);
              if (p.isLeaf) {
                p.mesh.rotation.set(0, Math.sin(p.age * 5 + p.phase) * 0.45, chuteAng);
              } else {
                p.mesh.rotation.z -= p.v * cdt * 14;
              }
            } else {
              p.airborne = true;
              p.vx = p.v * (p.isLeaf ? 0.45 : 0.72);
              p.vy = p.isLeaf ? 0.10 : 0.22;
            }
          } else {
            p.vy -= (p.isLeaf ? 3.2 : 9.8) * cdt;
            p.mesh.position.x += p.vx * cdt;
            p.mesh.position.y += p.vy * cdt;
            if (p.isLeaf && p.mesh.position.y > 0.010) {
              p.mesh.position.z += Math.sin(p.age * 8 + p.phase) * 0.16 * cdt;
              p.mesh.rotation.z *= 0.92;
            }
            const restY = p.isLeaf ? 0.008 : 0.018;
            if (p.mesh.position.y <= restY) {
              p.mesh.position.y = restY;
              p.vy = p.isLeaf ? 0 : -p.vy * 0.30;
              p.vx *= p.isLeaf ? 0.40 : 0.62;
              if (p.isLeaf) p.mesh.rotation.z = 0;
            }
            if (p.age > 2.6) { chuteG.remove(p.mesh); pebbles.splice(i, 1); }
          }
        }
      },
    });

    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [ladderG, chuteG];
    _hkAtlasToonMaterials(root);
    HKP.bindColliders(root, colliders);
    // [Slice 3] 可攀爬滑梯爬梯协议：X 轴向脚点->扶手插值、顶部自动踏上顶平台 (topPlatformPos)
    root.userData.climbableLadder = {
      node: ladderG,
      label: '滑梯爬梯',
      axis: 'x',
      topY: PLAT_Y + 0.04,
      railY: PLAT_Y,
      footX: PLAT_X0 - 0.14,
      railX: PLAT_X0 - 0.02,
      footZ: 0,
      railZ: 0,
      topPlatformPos: [(PLAT_X0 + PLAT_X1) * 0.5, PLAT_Y + 0.04, 0],
    };
    return HKP.finalizeProp(root, {
      footings: footingsG, legs: legsG, ladder: ladderG, platform: platformG, chute: chuteG,
    }, 'park_shrine/parkSlide', seed, weathering);
  }

  // 3. 展望台投币双筒望远镜（coinTelescope · v3.0 精修版：4 态做旧/5 部件/种子随机/投币扫视交互/精准混合碰撞体）
  function buildCoinTelescope(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'overlook';
    const tier = HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 37 + tier * 89);
    const root = HKP.createPropRoot(parent, opts, `prop_telescope_${variant}_t${tier}`);

    const baseG    = group(root, 0, 0, 0, 'base');
    const pillarG  = group(root, 0, 0, 0, 'pillar');
    const coinBoxG = group(root, 0, 0, 0, 'coinBox');
    const headG    = group(root, 0, 0, 0, 'head');
    const lensesG  = group(root, 0, 0, 0, 'lenses');

    // 程序化材质（保留昭和青灰烤漆铸铁识别度，杜绝纯棕换色）
    const bodyMat   = HKP.makeToonMat({ map: _psMetalTex(seed, tier, 0x627378), color: 0xffffff });
    const darkMat   = HKP.makeToonMat({ map: _psMetalTex(seed + 5, tier, 0x30383b), color: 0xffffff });
    const woodMat   = HKP.makeToonMat({ map: _psWoodTex(seed + 11, tier, 0x8b6b49), color: 0xffffff });
    const brassMat  = toon(tier >= 2 ? 0x7b6338 : 0xb39452);
    const rustBolt  = toon(tier >= 2 ? 0x764026 : 0x56483e);

    // 投币说明铭牌纹理
    const plC = document.createElement('canvas'); plC.width = 128; plC.height = 96;
    const plX = plC.getContext('2d');
    plX.fillStyle = tier >= 3 ? '#bdb296' : '#e5ddc4'; plX.fillRect(0, 0, 128, 96);
    plX.strokeStyle = '#364044'; plX.lineWidth = 4; plX.strokeRect(5, 5, 118, 86);
    plX.fillStyle = tier >= 3 ? '#594b3e' : '#232c30';
    plX.font = 'bold 24px sans-serif'; plX.textAlign = 'center';
    plX.fillText('100円', 64, 42);
    plX.font = 'bold 16px sans-serif';
    plX.fillText('2分間 展望', 64, 72);
    if (tier >= 2) {
      for (let i = 0; i < tier * 6; i++) {
        plX.fillStyle = `rgba(112,56,28,${0.18 + rnd() * 0.25})`;
        plX.fillRect(rnd() * 128, rnd() * 96, 4 + rnd() * 14, 3 + rnd() * 8);
      }
    }
    const plaqueTex = new T.CanvasTexture(plC); plaqueTex.colorSpace = T.SRGBColorSpace;
    const plaqueMat = HKP.makeToonMat({ map: plaqueTex, color: 0xffffff });

    // 物镜玻璃纹理（T3 右镜片蛛网碎裂）
    function makeLensMat(cracked) {
      const lc = document.createElement('canvas'); lc.width = 128; lc.height = 128;
      const lx = lc.getContext('2d');
      const lg = lx.createRadialGradient(48, 44, 8, 64, 64, 62);
      lg.addColorStop(0, cracked ? '#46585c' : '#8ae0e8');
      lg.addColorStop(0.55, cracked ? '#28363c' : '#2e7288');
      lg.addColorStop(1, '#14242c');
      lx.fillStyle = lg; lx.fillRect(0, 0, 128, 128);
      if (cracked) {
        // 多边形折光碎裂物镜（复用 HKP.drawShatteredGlass）
        HKP.drawShatteredGlass(lx, 128, 128, { seed: seed + 91, cx: 0.40, cy: 0.38, radiusScale: 0.62, spokes: 8, rings: 3 });
      } else {
        lx.fillStyle = 'rgba(255,255,255,0.45)';
        lx.beginPath(); lx.ellipse(44, 42, 16, 8, -0.5, 0, Math.PI * 2); lx.fill();
      }
      const lt = new T.CanvasTexture(lc); lt.colorSpace = T.SRGBColorSpace;
      return HKP.makeToonMat({ map: lt, color: 0xffffff });
    }
    const lensMatL = makeLensMat(false);
    const lensMatR = makeLensMat(tier >= 3);

    const colliders = [];
    const FOOT_H = 0.045;
    // 上部微倾角（底座锁死 y=0.000，上部从 y=FOOT_H 起转）
    const tiltMag = tier <= 1 ? 0 : tier === 2 ? (0.018 + rnd() * 0.014) : (0.042 + rnd() * 0.020);
    const tiltDir = rnd() * Math.PI * 2;
    const tiltX = Math.cos(tiltDir) * tiltMag;
    const tiltZ = Math.sin(tiltDir) * tiltMag;

    // 1) baseG: 圆形铸铁法兰 + 4 螺栓 + 儿童木踏板（水平贴地 y=0.000）+ T3 底座青苔簇
    cylinder(baseG, darkMat, [0, 0, 0], [0, FOOT_H, 0], 0.20, 14);
    for (let b = 0; b < 4; b++) {
      const a = b * Math.PI / 2 + Math.PI / 4;
      box(baseG, rustBolt, Math.cos(a) * 0.145, FOOT_H + 0.012, Math.sin(a) * 0.145, 0.028, 0.024, 0.028);
    }
    // 两块拼板木踏台 + 支撑木脚（T3 其中一块轻微歪斜开裂）
    box(baseG, woodMat, -0.35, 0.035, -0.17, 0.24, 0.07, 0.05, true);
    box(baseG, woodMat, -0.35, 0.035,  0.17, 0.24, 0.07, 0.05, true);
    box(baseG, woodMat, -0.35, 0.095, -0.105, 0.26, 0.045, 0.20, true);
    const plank2 = box(baseG, woodMat, -0.35, 0.095, 0.105, 0.26, 0.045, 0.20, true);
    if (tier >= 3) { plank2.rotation.y = 0.08; plank2.position.x -= 0.02; }
    if (tier >= 3) {
      for (let m = 0; m < 4; m++) {
        const ma = m * 1.55 + rnd() * 0.4;
        ellipsoid(baseG, toon(m % 2 ? 0x3e5e32 : 0x4b6e3a), Math.cos(ma) * 0.20, 0.02, Math.sin(ma) * 0.20, 0.05, 0.022, 0.045);
      }
    }
    colliders.push({ type: 'cylinder', tag: 'trunk', a: [0, 0, 0], b: [0, FOOT_H + 0.01, 0], radius: 0.205, radialSegs: 14 });
    colliders.push({ type: 'box', tag: 'trunk', center: [-0.35, 0.06, 0], size: [0.28, 0.12, 0.44] });

    const mkUp = (p) => { const g = group(p, 0, FOOT_H, 0); g.rotation.set(tiltX, 0, tiltZ); g.updateMatrix(); return g; };
    const pilUp  = mkUp(pillarG);
    const boxUp  = mkUp(coinBoxG);
    const headUp = mkUp(headG);
    const lensUp = mkUp(lensesG);
    const upMat  = pilUp.matrix;
    const toRoot = (x, y, z) => { const v = new T.Vector3(x, y - FOOT_H, z).applyMatrix4(upMat); return [v.x, v.y, v.z]; };

    // 2) pillarG: 双级阶梯立柱 + 领环 + 顶部回转轴承座 + T3 有叶小藤蔓
    cylinder(pilUp, bodyMat, [0, 0, 0], [0, 0.48, 0], 0.068, 12);
    torus(pilUp, darkMat, 0, 0.48, 0, 0.066, 0.014, 12).rotation.x = Math.PI / 2;
    cylinder(pilUp, darkMat, [0, 0.48, 0], [0, 0.92, 0], 0.046, 12);
    cylinder(pilUp, bodyMat, [0, 0.89, 0], [0, 0.94, 0], 0.060, 12);
    if (tier >= 3) {
      const vPts = [];
      for (let k = 0; k <= 8; k++) {
        const a = k * 0.85 + 0.4;
        vPts.push([Math.cos(a) * 0.074, 0.02 + k * 0.062, Math.sin(a) * 0.074]);
      }
      _psLeafyVine(pilUp, vPts, rnd, 0.72);
    }
    // 静态倾斜立柱碰撞体在构建期烘焙到位（无需逐帧绑定节点，解除 pilUp 合批保护边界）
    const _pilAt = (x, y, z) => { const v = new T.Vector3(x, y, z).applyMatrix4(pilUp.matrix); return [v.x, v.y, v.z]; };
    colliders.push(
      { type: 'cylinder', tag: 'trunk', a: _pilAt(0, 0, 0), b: _pilAt(0, 0.48, 0), radius: 0.070, radialSegs: 12 },
      { type: 'cylinder', tag: 'trunk', a: _pilAt(0, 0.48, 0), b: _pilAt(0, 0.94, 0), radius: 0.056, radialSegs: 12 }
    );

    // 3) coinBoxG: 全状态真凹腔投币箱（随时可开门检视内部导槽与集币盒 + 真实 100 円投币动画）
    const CB_Y = 0.70 - FOOT_H;
    box(boxUp, bodyMat, -0.02, CB_Y, 0, 0.03, 0.22, 0.14, true);
    box(boxUp, bodyMat, -0.07, CB_Y + 0.10, 0, 0.14, 0.02, 0.14, true);
    box(boxUp, bodyMat, -0.07, CB_Y - 0.10, 0, 0.14, 0.02, 0.14, true);
    box(boxUp, bodyMat, -0.07, CB_Y, -0.062, 0.14, 0.22, 0.018, true);
    box(boxUp, bodyMat, -0.07, CB_Y,  0.062, 0.14, 0.22, 0.018, true);
    box(boxUp, toon(0x1f2426), -0.045, CB_Y, 0, 0.02, 0.17, 0.10);
    // 内部靠背壁投币导槽 + 稳贴底板的金属集币盒（零悬空）
    box(boxUp, darkMat, -0.062, CB_Y + 0.025, 0, 0.026, 0.095, 0.032);
    box(boxUp, darkMat, -0.080, CB_Y - 0.062, 0, 0.066, 0.056, 0.088);
    box(boxUp, brassMat, -0.080, CB_Y - 0.036, 0, 0.056, 0.008, 0.074);
    const coinDoor = group(boxUp, -0.142, CB_Y, 0.062);
    const coinDoorBaseY = tier <= 1 ? 0 : tier === 2 ? (0.35 + rnd() * 0.16) : (1.05 + rnd() * 0.25);
    coinDoor.rotation.y = coinDoorBaseY;
    box(coinDoor, bodyMat, 0, 0, -0.062, 0.016, 0.20, 0.125, true);
    box(coinDoor, brassMat, -0.009, 0.045, -0.062, 0.005, 0.042, 0.022);
    box(coinDoor, plaqueMat, -0.009, -0.035, -0.062, 0.004, 0.068, 0.090);
    // 真实 100 円银色硬币（投币交互时从外飞入投币口）
    const coinMesh = new T.Mesh(new T.CylinderGeometry(0.013, 0.013, 0.003, 14), toon(0xdde4ea));
    coinMesh.rotation.z = Math.PI / 2;
    coinMesh.visible = false;
    boxUp.add(coinMesh);
    coinBoxG.userData.interactTag = 'coinBox';
    // 静态币箱碰撞体同样烘焙倾斜（coinDoor 仍动态绑定，交互旋转不受影响）
    const _cbAt = new T.Vector3(-0.07, CB_Y, 0).applyMatrix4(boxUp.matrix);
    colliders.push(
      { type: 'box', tag: 'bough', center: [_cbAt.x, _cbAt.y, _cbAt.z], size: [0.16, 0.23, 0.15], rotation: [boxUp.rotation.x, boxUp.rotation.y, boxUp.rotation.z] },
      { type: 'box', tag: 'branch', center: [-0.008, 0, -0.062], size: [0.022, 0.20, 0.125], bindTo: coinDoor }
    );

    // 4) headG + 5) lensesG: 万向俯仰双筒镜身 + 独立镀膜镜片（同步旋转枢轴）
    const baseYaw = (rnd() - 0.5) * 0.70;
    // 机械限位俯仰：T0/T1 略微平视，T2/T3 下垂但不超过 -0.34 rad（零穿立柱）
    const basePitch = tier === 0 ? 0.06 : tier === 1 ? 0.02 : tier === 2 ? -0.16 : -0.32;
    const headPivot = group(headUp, 0, 0.96 - FOOT_H, 0);
    const lensPivot = group(lensUp, 0, 0.96 - FOOT_H, 0);
    headPivot.rotation.set(0, baseYaw, basePitch);
    lensPivot.rotation.set(0, baseYaw, basePitch);

    // 俯仰耳架 + 手柄 + 刻度盘
    box(headPivot, darkMat, 0, 0.02, 0, 0.085, 0.065, 0.15, true);
    cylinder(headPivot, darkMat, [0, 0.03, -0.095], [0, 0.03, 0.095], 0.016, 8);
    // 双侧封闭铸铁操控握把（支臂 + 竖直橡胶防滑手柄 + 封闭圆头端盖，彻底消除开口断管！）
    const gripRubberMat = toon(0x232629);
    for (const sgn of [-1, 1]) {
      const gz = sgn * 0.122;
      // 横向固定支臂（严密接入镜身俯仰座）
      cylinder(headPivot, darkMat, [-0.02, 0.025, sgn * 0.068], [-0.055, 0.015, gz], 0.010, 8);
      // 竖直倾斜握持手柄（带上下封闭端盖）
      cylinder(headPivot, gripRubberMat, [-0.055, 0.018, gz], [-0.082, -0.088, gz], 0.013, 10);
      const capTop = new T.Mesh(new T.SphereGeometry(0.0135, 8, 6), darkMat);
      capTop.position.set(-0.055, 0.018, gz); headPivot.add(capTop);
      const capBot = new T.Mesh(new T.SphereGeometry(0.0135, 8, 6), darkMat);
      capBot.position.set(-0.082, -0.088, gz); headPivot.add(capBot);
    }

    for (const [bi, ez] of [[-0.058, -0.058], [0.058, 0.058]].entries()) {
      const zOff = ez[0];
      // 镜筒主体 + 前遮光罩 + 后目镜橡胶套
      cylinder(headPivot, bodyMat, [-0.14, 0.07, zOff], [0.21, 0.07, zOff], 0.046, 12);
      const hoodSkew = (tier >= 2 && bi === 0) ? 0.012 : 0;
      cylinder(headPivot, darkMat, [0.20, 0.07, zOff], [0.28, 0.07 - hoodSkew, zOff], 0.054, 12);
      cylinder(headPivot, darkMat, [-0.19, 0.07, zOff], [-0.135, 0.07, zOff], 0.030, 10);
      // 独立镜片（放入 lensesG 方便部件拆解）
      const lm = mesh(new T.CylinderGeometry(0.044, 0.044, 0.010, 14), bi === 0 ? lensMatL : lensMatR, lensPivot, false, false);
      lm.rotation.z = Math.PI / 2;
      lm.position.set(0.281, 0.07 - hoodSkew, zOff);
    }
    // 顶部连接桥板
    box(headPivot, bodyMat, 0.04, 0.07, 0, 0.22, 0.035, 0.07, true);
    headG.userData.interactTag = 'head';
    lensesG.userData.interactTag = 'head';

    headPivot.updateMatrix();
    colliders.push(
      { type: 'box', tag: 'bough', center: [0.01, 0.04, 0], size: [0.22, 0.09, 0.16], bindTo: headPivot }
    );
    for (const zOff of [-0.058, 0.058]) {
      colliders.push(
        { type: 'cylinder', tag: 'branch', a: [-0.19, 0.07, zOff], b: [-0.135, 0.07, zOff], radius: 0.032, radialSegs: 10, bindTo: headPivot },
        { type: 'cylinder', tag: 'branch', a: [-0.14, 0.07, zOff], b: [0.205, 0.07, zOff], radius: 0.048, radialSegs: 12, bindTo: headPivot },
        { type: 'cylinder', tag: 'branch', a: [0.20, 0.07, zOff], b: [0.28, 0.07, zOff], radius: 0.055, radialSegs: 12, bindTo: headPivot }
      );
    }
    for (const sgn of [-1, 1]) {
      const gz = sgn * 0.122;
      colliders.push(
        { type: 'cylinder', tag: 'branch', a: [-0.02, 0.025, sgn * 0.068], b: [-0.055, 0.015, gz], radius: 0.013, radialSegs: 8, bindTo: headPivot },
        { type: 'cylinder', tag: 'branch', a: [-0.055, 0.020, gz], b: [-0.082, -0.090, gz], radius: 0.016, radialSegs: 8, bindTo: headPivot }
      );
    }

    // 交互：真实 100 円投币扫视 / 开合检视投币箱 / 双筒望远镜视野切换
    let scanTimer = 0;
    let coinAnim = 0;
    let doorInspectOpen = tier >= 3;
    let doorTargetY = coinDoorBaseY;
    let inBinoView = false;
    let localT = 0;

    const getEyeWorldPos = () => {
      root.updateMatrixWorld(true);
      // 镜头置于物镜前端 (+0.58m) 略上方 (+0.12m)，彻底越过镜筒与展望台护栏遮挡
      const eyeLocal = new T.Vector3(0.58, 0.12, 0);
      return eyeLocal.applyMatrix4(headPivot.matrixWorld);
    };
    const getWorldQuat = () => {
      root.updateMatrixWorld(true);
      const q = new T.Quaternion();
      root.getWorldQuaternion(q);
      return q;
    };
    root.userData.enterBinocularView = (cam, ctrl) => {
      if (tier >= 3) return false; // T3 废土毁坏：镜片碎裂且光学系统锈死，禁止切换望远镜视野
      inBinoView = true;
      HKP.enterBinocularView({
        camera: cam, controls: ctrl, tier, cracked: false,
        initialYaw: headPivot.rotation.y, initialPitch: headPivot.rotation.z,
        getEyeWorldPos, getWorldQuat,
        onPan: (y, p) => {
          headPivot.rotation.set(0, y, p);
          lensPivot.rotation.copy(headPivot.rotation);
        },
        onExit: () => { inBinoView = false; },
      });
      return true;
    };
    root.userData.exitBinocularView = () => { HKP.exitBinocularView(); inBinoView = false; };

    const quickButtons = tier <= 1
      ? [
          { label: '🪙 投币扫视', tag: 'head' },
          { label: '🔧 检视投币箱', tag: 'coinBox' },
          { label: '🔭 望远镜视野', tag: 'binoView' },
        ]
      : tier === 2
      ? [
          { label: '🚫 投币口卡死', tag: 'head' },
          { label: '🔧 检视投币箱', tag: 'coinBox' },
          { label: '🔭 望远镜视野', tag: 'binoView' },
        ]
      : [
          { label: '🔇 强推锈轴', tag: 'head' },
          { label: '🔧 检视投币箱', tag: 'coinBox' },
        ];

    HKP.attachElectronicFX(root, {
      id: 'coinTelescope',
      label: '投币双筒望远镜',
      initialStatus: tier <= 1
        ? '可投币扫视、检视投币箱或切换双筒望远镜视野'
        : tier === 2
        ? '半损态：投币口已锈蚀无法投币，仍可检视箱体或勉强切换望远镜视野'
        : '废土毁坏：投币口锈死且镜筒碎裂，无法投币或切换望远镜视野',
      quickButtons,
      onTrigger: (api, hitCtx) => {
        const tag = (hitCtx && hitCtx.tag) || 'head';
        if (tag === 'binoView') {
          if (tier >= 3) {
            api.statusText = '镜片碎裂且光学筒体锈死，无法切换望远镜视野';
            return;
          }
          root.userData.enterBinocularView();
          api.statusText = '已切换至双筒望远镜视野（拖拽或方向键扫视，ESC 退出）';
          return;
        }
        if (tag === 'coinBox') {
          doorInspectOpen = !doorInspectOpen;
          doorTargetY = doorInspectOpen ? 1.24 : (tier <= 1 ? 0 : coinDoorBaseY);
          api.statusText = doorInspectOpen ? '投币箱门已旋开，露出内部落币滑槽与集币盒' : '投币箱门已合回';
          return;
        }
        if (tier <= 1) {
          // 仅 T0/T1 支持真实 100 円硬币飞入投币口 + 镜身扫视
          coinAnim = 0.65;
          coinMesh.visible = true;
          scanTimer = 3.4;
          api.statusText = '投入 100 円硬币，望远镜解锁并开始左右扫视…';
        } else if (tier === 2) {
          // T2 半损：无法投币，仅镜身轻微卡顿晃动
          coinAnim = 0;
          coinMesh.visible = false;
          scanTimer = 1.1;
          api.statusText = '投币口已锈死卡住，无法投入硬币（仅能勉强晃动镜筒）';
        } else {
          // T3 废土毁坏：无法投币、仅能轻微震动锈死转轴
          coinAnim = 0;
          coinMesh.visible = false;
          scanTimer = 0.85;
          api.statusText = '镜筒与投币机构彻底锈死，仅发出沉闷金属摩擦声';
        }
      },
      onReset: () => {
        scanTimer = 0; coinAnim = 0; coinMesh.visible = false;
        doorInspectOpen = tier >= 3; doorTargetY = coinDoorBaseY;
        coinDoor.rotation.y = coinDoorBaseY;
        headPivot.rotation.set(0, baseYaw, basePitch);
        lensPivot.rotation.copy(headPivot.rotation);
        if (inBinoView) root.userData.exitBinocularView();
      },
      onUpdate: (dt) => {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        // 1) 硬币投入投币槽真实动画
        if (coinAnim > 0) {
          coinAnim = Math.max(0, coinAnim - cdt);
          const p = 1 - coinAnim / 0.65;
          if (p < 0.85) {
            const u = p / 0.85;
            coinMesh.position.set(-0.24 + u * 0.11, CB_Y + 0.045 + Math.sin(u * Math.PI) * 0.045, 0);
            coinMesh.rotation.y = u * Math.PI * 2;
            coinMesh.visible = true;
          } else {
            coinMesh.visible = false;
          }
        }
        // 2) 投币箱门平滑开合
        coinDoor.rotation.y += (doorTargetY - coinDoor.rotation.y) * Math.min(1, cdt * 6.5);
        // 3) 镜身平滑扫视（非望远镜目镜接管时）
        if (scanTimer > 0 && !inBinoView) {
          scanTimer = Math.max(0, scanTimer - cdt);
          const dur = tier <= 1 ? 3.4 : tier === 2 ? 2.0 : 0.9;
          const prog = 1 - scanTimer / dur;
          let yawOff = 0, pitchOff = 0;
          if (tier <= 1) {
            yawOff = Math.sin(prog * Math.PI * 2) * 0.56;
            pitchOff = Math.sin(prog * Math.PI * 4) * 0.07;
          } else if (tier === 2) {
            yawOff = Math.sin(prog * Math.PI * 2) * 0.26 + Math.sin(localT * 28) * 0.012;
          } else {
            yawOff = Math.sin(localT * 36) * 0.025 * (scanTimer / dur);
            pitchOff = Math.cos(localT * 28) * 0.016 * (scanTimer / dur);
          }
          headPivot.rotation.set(0, baseYaw + yawOff, basePitch + pitchOff);
          lensPivot.rotation.copy(headPivot.rotation);
        }
      },
    });

    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [headPivot, lensPivot, coinDoor, coinMesh];
    _hkAtlasToonMaterials(root);
    HKP.bindColliders(root, colliders);
    return HKP.finalizeProp(root, {
      base: baseG, pillar: pillarG, coinBox: coinBoxG, head: headG, lenses: lensesG,
    }, 'park_shrine/coinTelescope', seed, weathering);
  }

  // 4. 手压铸铁老水井（waterPumpWell · v3.0 精修版：移除粗糙木桶 / 真凹槽排水池 / 活塞连杆联动 / 抛物线物理水滴 / 5 部件 / 5 精准碰撞体）
  HKP.registerPack({
  "id": "park_playground",
  "label": "公园游乐设施包",
  "description": "公园与展望台纯游乐设施单体：破损双人秋千架、锈蚀儿童滑梯、投币双筒望远镜",
  "defaultEnabled": true,
  "items": [
    {
      "id": "parkSwing",
      "fnName": "buildParkSwing",
      "label": "公园破损双人秋千架",
      "mountType": "ground",
      "variants": [
        "doubleSwing"
      ],
      "parts": [
        "footings",
        "frame",
        "hardware",
        "leftSwing",
        "rightSwing"
      ]
    },
    {
      "id": "parkSlide",
      "fnName": "buildParkSlide",
      "label": "锈蚀儿童滑梯",
      "mountType": "ground",
      "variants": [
        "metalSlide"
      ],
      "parts": [
        "footings",
        "legs",
        "ladder",
        "platform",
        "chute"
      ]
    },
    {
      "id": "coinTelescope",
      "fnName": "buildCoinTelescope",
      "label": "展望台投币双筒望远镜",
      "mountType": "ground",
      "variants": [
        "overlook"
      ],
      "parts": [
        "base",
        "pillar",
        "coinBox",
        "head",
        "lenses"
      ]
    }
  ]
}, {
    buildParkSwing, buildParkSlide, buildCoinTelescope
  });
})();
