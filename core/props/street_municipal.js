// ============================================================================
// core/props/street_municipal.js — 【公共资产包】市政街具包
// 包含：guardrail / parkBench / chainFence / streetPost（默认完整原厂款，强制断电零照明）
// ============================================================================
(function registerStreetMunicipalPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;

  // ==================== 光晕遮挡衰减模块级 scratch（零每帧 GC） ====================
  // 交通信号灯 / 公路路灯均用同一套灯口朝向 + 俯角衰减：相机在遮阳罩/金属灯盖上方或背面时
  // 主动压暗 Sprite 光晕，绝不让 2D 光晕从黑色铁皮罩体里「穿模」溢出。
  const _smCamPos = new T.Vector3();
  const _smHaloPos = new T.Vector3();
  const _smFwdDir = new T.Vector3();
  const _smQuat = new T.Quaternion();
  function _smSmoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function _smReadCameraPos(out) {
    try {
      if (window.__hkBinocularActive && window.__hkBinoCamera) {
        return out.setFromMatrixPosition(window.__hkBinoCamera.matrixWorld);
      }
    } catch (_e) {}
    try {
      const wr = window.__hkWorldRuntime;
      const cam = (wr && wr.camera) || (typeof camera !== 'undefined' ? camera : null)
        || (window.HKOverviewCamera && window.HKOverviewCamera.camera)
        || (window.__hkStudio && window.__hkStudio.camera);
      if (cam) return out.setFromMatrixPosition(cam.matrixWorld);
    } catch (_e) {}
    return out.set(0, 40, 60);
  }
  const _memoTex = (window._HKPackHelpers && window._HKPackHelpers._memoTex) || null;
  if (typeof _memoTex === 'function') {
    _makeSignalPoleTex = _memoTex('smSigPole', _makeSignalPoleTex);
    _makeSignalBodyTex = _memoTex('smSigBody', _makeSignalBodyTex);
    _makeCtrlBoxTex = _memoTex('smCtrlBox', _makeCtrlBoxTex);
    const _fresnelMemo = new Map();
    const _origFresnelLensTex = _makeFresnelLensTex;
    _makeFresnelLensTex = function (baseHex, ringHex, seed, tier, cracked) {
      const k = `${baseHex}|${ringHex}|${(Math.abs(Number(seed) || 0) | 0) % 2}|${tier}|${cracked ? 1 : 0}`;
      if (_fresnelMemo.has(k)) return _fresnelMemo.get(k);
      const t = _origFresnelLensTex(baseHex, ringHex, seed, tier, cracked);
      if (_fresnelMemo.size < 512) _fresnelMemo.set(k, t);
      return t;
    };
    const _pedMemo = new Map();
    const _origPedIconTex = _makePedIconTex;
    _makePedIconTex = function (isWalk, seed, tier) {
      const k = `${isWalk ? 1 : 0}|${(Math.abs(Number(seed) || 0) | 0) % 2}|${tier}`;
      if (_pedMemo.has(k)) return _pedMemo.get(k);
      const t = _origPedIconTex(isWalk, seed, tier);
      if (_pedMemo.size < 512) _pedMemo.set(k, t);
      return t;
    };
  }

  // ==================== 显式精雕碰撞辅助（v3.2 多图元 3D 碰撞契约：OBB / 胶囊 / 圆柱 / 球体） ====================
  // 沿真实样条生成连接 3D 胶囊体链（圆管/护栏/弯臂零阶梯膨胀！）
  function _pushCurveCapsules(out, id, curve, u0, u1, radius, kind = 'solid', segs = 4, node = null) {
    const n = Math.max(1, segs);
    const opts = node ? { kind, node } : { kind };
    let prev = curve.getPoint(u0);
    for (let i = 1; i <= n; i++) {
      const p = curve.getPoint(u0 + (u1 - u0) * (i / n));
      if (prev.distanceTo(p) > 1e-4) {
        out.push(HKP.colliderCapsule(`${id}_${i - 1}`, prev, p, radius, opts));
      }
      prev = p;
    }
  }

  // 沿真实样条生成朝向切线的薄板 OBB 链（波形钢板等扁平长件，杜绝阶梯大盒！）
  function _pushCurveRibbonObbs(out, id, curve, u0, u1, halfH, halfT, kind = 'solid', segs = 4, node = null) {
    const n = Math.max(1, segs);
    const upRef = new T.Vector3(0, 1, 0);
    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    let prev = curve.getPoint(u0);
    for (let i = 1; i <= n; i++) {
      const p = curve.getPoint(u0 + (u1 - u0) * (i / n));
      const d = p.clone().sub(prev);
      const len = d.length();
      if (len > 1e-4) {
        const ux = d.clone().divideScalar(len);
        const uz = new T.Vector3().crossVectors(ux, upRef);
        if (uz.lengthSq() < 1e-4) uz.set(0, 0, 1);
        else uz.normalize();
        const uy = new T.Vector3().crossVectors(uz, ux).normalize();
        m4.makeBasis(ux, uy, uz);
        q.setFromRotationMatrix(m4);
        const mid = prev.clone().lerp(p, 0.5);
        const entry = {
          id: `${id}_${i - 1}`,
          kind,
          shape: 'obb',
          center: [mid.x, mid.y, mid.z],
          size: [len + 0.012, halfH * 2, halfT * 2],
          quat: [q.x, q.y, q.z, q.w],
        };
        if (node) entry.node = node;
        out.push(entry);
      }
      prev = p;
    }
  }

  // 根据四边形 4 个 3D 角点生成严丝合缝的斜向薄板 OBB（完美贴合任意倾倒/歪斜铁丝网面，零阶梯大盒！）
  function _pushQuadObb(out, id, pBL, pBR, pTL, pTR, thickness = 0.055, kind = 'solid', node = null) {
    const midL = pBL.clone().lerp(pTL, 0.5);
    const midR = pBR.clone().lerp(pTR, 0.5);
    const midB = pBL.clone().lerp(pBR, 0.5);
    const midT = pTL.clone().lerp(pTR, 0.5);
    const dx = midR.clone().sub(midL);
    const w = dx.length();
    if (w < 0.01) return;
    const ux = dx.divideScalar(w);
    const dyRaw = midT.clone().sub(midB);
    const dyOrtho = dyRaw.clone().addScaledVector(ux, -dyRaw.dot(ux));
    const h = dyOrtho.length();
    if (h < 0.01) return;
    const uy = dyOrtho.divideScalar(h);
    const uz = new T.Vector3().crossVectors(ux, uy).normalize();
    const m4 = new T.Matrix4().makeBasis(ux, uy, uz);
    const q = new T.Quaternion().setFromRotationMatrix(m4);
    const ctr = pBL.clone().add(pBR).add(pTL).add(pTR).multiplyScalar(0.25);
    const entry = {
      id, kind, shape: 'obb',
      center: [ctr.x, ctr.y, ctr.z],
      size: [w, h, thickness],
      quat: [q.x, q.y, q.z, q.w],
    };
    if (node) entry.node = node;
    out.push(entry);
  }

  // 共享辅助：构建带真实锯齿断口/缺口的木条（length 沿 X，thick 沿 Y，width 沿 Z）
  function _buildSplinteredPlankGeo(len, thick, width, breakSide, rn) {
    const hw = width * 0.5;
    const hl = len * 0.5;
    const sh = new T.Shape();
    const teeth = 5;

    // 起始左下角 (-hl, -hw)
    if (breakSide === 'left' || breakSide === 'both') {
      sh.moveTo(-hl + (rn() - 0.5) * 0.03, -hw);
    } else {
      sh.moveTo(-hl, -hw);
    }

    // 底边 -> 右边
    if (breakSide === 'right' || breakSide === 'both') {
      const baseR = hl - 0.025;
      sh.lineTo(baseR + (rn() - 0.3) * 0.03, -hw);
      for (let i = 1; i < teeth; i++) {
        const tz = -hw + (i / teeth) * width;
        const jag = (i % 2 === 1 ? 1 : -0.8) * (0.024 + rn() * 0.036);
        sh.lineTo(baseR + jag, tz);
      }
      sh.lineTo(baseR + (rn() - 0.3) * 0.03, hw);
    } else {
      sh.lineTo(hl, -hw);
      sh.lineTo(hl, hw);
    }

    // 顶边 -> 左边
    if (breakSide === 'left' || breakSide === 'both') {
      const baseL = -hl + 0.025;
      sh.lineTo(baseL - (rn() - 0.3) * 0.03, hw);
      for (let i = teeth - 1; i >= 1; i--) {
        const tz = -hw + (i / teeth) * width;
        const jag = (i % 2 === 1 ? -1 : 0.8) * (0.024 + rn() * 0.036);
        sh.lineTo(baseL + jag, tz);
      }
    } else {
      sh.lineTo(-hl, hw);
    }
    sh.closePath();

    const geo = new T.ExtrudeGeometry(sh, {
      depth: thick,
      bevelEnabled: true,
      bevelThickness: 0.0028,
      bevelSize: 0.0025,
      bevelSegments: 1,
    });
    // 将 XY 平面木条旋转到 XZ 平面（厚沿 Y），并垂直居中
    geo.rotateX(Math.PI * 0.5);
    geo.translate(0, thick * 0.5, 0);
    // 归一化 UV 让木纹沿 X 自然延展
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * 1.15, uvAttr.getY(i) * 3.2);
    }
    uvAttr.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // 共享辅助：构建真实碎裂混凝土基墩（不规则劈裂多面体 + 2~3 根弯折外露钢筋 + 紧邻碎渣，精准贴地 y=0）
  function _buildCrackedConcreteFoot(parent, concMat, rebarMat, x, z, rn, tiltX, tiltZ, scale = 1.0) {
    const fg = group(parent, x, 0, z, 'cracked_concrete_foot');
    const mainG = group(fg, 0, 0, 0);

    // 劈裂不规则主混凝土块：共享量化顶点位移(0裂缝) + 将倾角烘焙到顶面并把底面严格压平到 y=0(0悬空!)
    const hBlock = 0.16 * scale;
    const geo = new T.BoxGeometry(0.28 * scale, hBlock, 0.25 * scale, 3, 2, 3);
    geo.translate(0, hBlock * 0.5, 0);
    const pos = geo.attributes.position;
    const chipSignX = rn() < 0.5 ? 1 : -1;
    const chipSignZ = rn() < 0.5 ? 1 : -1;
    const yaw = (rn() - 0.5) * 0.35;
    const tiltQ = new T.Quaternion().setFromEuler(new T.Euler(tiltX * 0.55, yaw, tiltZ * 0.55, 'XYZ'));
    const dispMap = new Map();
    const tmpV = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const key = `${Math.round(vx * 1000)},${Math.round(vy * 1000)},${Math.round(vz * 1000)}`;
      let d = dispMap.get(key);
      if (!d) {
        let nx = vx, ny = vy, nz = vz;
        const isBottom = vy < 0.01 * scale;
        if (!isBottom && vx * chipSignX > 0.03 * scale && vz * chipSignZ > 0.02 * scale) {
          ny -= (0.045 + rn() * 0.025) * scale;
          nx -= chipSignX * (0.022 + rn() * 0.016) * scale;
        }
        const j = isBottom ? 0.0 : 0.010;
        nx += (rn() - 0.5) * j * scale;
        ny += (rn() - 0.5) * j * 0.6 * scale;
        nz += (rn() - 0.5) * j * scale;
        // 旋转顶/中部顶点，底面强制贴死 y=0，模拟埋入地面的倾斜混凝土墩，数学上 0 悬空！
        tmpV.set(nx, ny, nz).applyQuaternion(tiltQ);
        if (isBottom) tmpV.y = 0;
        else tmpV.y = Math.max(0.018 * scale, tmpV.y);
        d = [tmpV.x, tmpV.y, tmpV.z];
        dispMap.set(key, d);
      }
      pos.setXYZ(i, d[0], d[1], d[2]);
    }
    geo.computeVertexNormals();
    mesh(geo, concMat, mainG, true, true);

    // 2~3 根从崩裂面伸出的弯折锈蚀钢筋（严格保持 y >= 0.025，绝不下穿地面）
    const rebarCount = 2 + (rn() < 0.5 ? 1 : 0);
    for (let i = 0; i < rebarCount; i++) {
      const sx = chipSignX * (0.05 + rn() * 0.05) * scale;
      const sy = (0.085 + rn() * 0.04) * scale;
      const sz = (rn() - 0.5) * 0.12 * scale;
      const dx = chipSignX * (0.07 + rn() * 0.08) * scale;
      const dz = (rn() - 0.5) * 0.09 * scale;
      const p0 = new T.Vector3(sx, sy, sz).applyQuaternion(tiltQ);
      const p1 = new T.Vector3(sx + dx * 0.55, sy + (0.02 + rn() * 0.03) * scale, sz + dz * 0.5).applyQuaternion(tiltQ);
      const p2 = new T.Vector3(sx + dx, Math.max(0.03, sy - 0.02) * scale, sz + dz).applyQuaternion(tiltQ);
      p0.y = Math.max(0.03, p0.y); p1.y = Math.max(0.03, p1.y); p2.y = Math.max(0.025, p2.y);
      curve(mainG, rebarMat, [[p0.x, p0.y, p0.z], [p1.x, p1.y, p1.z], [p2.x, p2.y, p2.z]], 0.0055 * scale, 6, 5);
    }

    // 紧贴崩裂边缘的 2 块锐角水泥碎渣（严格贴地，绝非扁绿球）
    for (let i = 0; i < 2; i++) {
      const r = (0.026 + rn() * 0.018) * scale;
      const cGeo = new T.DodecahedronGeometry(r, 0);
      const cPos = cGeo.attributes.position;
      for (let k = 0; k < cPos.count; k++) {
        cPos.setY(k, cPos.getY(k) * 0.58);
      }
      cGeo.computeVertexNormals();
      const cg = group(fg,
        chipSignX * (0.14 + rn() * 0.08) * scale + (rn() - 0.5) * 0.06,
        0,
        (rn() - 0.5) * 0.16 * scale
      );
      const cm = mesh(cGeo, concMat, cg, true, true);
      cm.rotation.set(rn() * 0.4, rn() * TAU, rn() * 0.4);
      HKP.snapToGround(cg, 0);
    }
    return fg;
  }

  // 共享辅助：为断裂空心钢管补齐管口暗孔与锯齿翻边，近看无穿帮
  function _addBrokenPipeCap(parent, mat, darkMat, endPt, tangentDir, r, rn) {
    const dir = tangentDir.clone().normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
    const capG = group(parent, endPt.x, endPt.y, endPt.z);
    capG.quaternion.copy(q);
    // 管内暗孔（略微内缩 1.5mm）
    const bore = mesh(new T.CylinderGeometry(r * 0.78, r * 0.78, 0.006, 8), darkMat, capG, false, false);
    bore.position.y = -0.002;
    // 断口金属撕裂翻边（收敛为 3 片低矮圆润翻缘，杜绝怪异尖角/夸张碎铁片）
    const teeth = 3;
    for (let i = 0; i < teeth; i++) {
      const ang = (i / teeth) * TAU + rn() * 0.35;
      const th = 0.006 + rn() * 0.006;
      const tg = new T.BoxGeometry(r * 0.52, th, 0.004);
      const tm = mesh(tg, mat, capG, false, true);
      tm.position.set(Math.cos(ang) * r * 0.84, th * 0.35, Math.sin(ang) * r * 0.84);
      tm.rotation.y = -ang + Math.PI * 0.5;
      tm.rotation.x = (rn() - 0.5) * 0.20;
    }
  }

  // 共享辅助：沿任意 3D 样条曲线构建 W 型波纹防撞钢板（起终点精确锁死在托架，支持凹陷/扭转/撕裂）
  function _buildWaveBeamAlongCurve(curve3D, segs, twistFn, crushFn) {
    const prof = [
      { dy:  0.142, dz: -0.014 },
      { dy:  0.112, dz:  0.042 },
      { dy:  0.054, dz:  0.046 },
      { dy:  0.000, dz: -0.012 },
      { dy: -0.054, dz:  0.046 },
      { dy: -0.112, dz:  0.042 },
      { dy: -0.142, dz: -0.014 },
    ];
    const thick = 0.012;
    const pos = [], uv = [], idx = [];
    const pN = prof.length;
    const upRef = new T.Vector3(0, 1, 0);

    const frames = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const pt = curve3D.getPoint(u);
      const tan = curve3D.getTangent(u).normalize();
      // 右手法则构造垂直于切线的局部截面坐标系（N 指向外侧 +Z，B 指向近似 +Y）
      const side = new T.Vector3().crossVectors(tan, upRef);
      if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
      side.normalize();
      if (side.z < 0) side.negate();
      const up = new T.Vector3().crossVectors(side, tan).normalize();
      if (up.y < 0) up.negate();
      const tw = twistFn ? twistFn(u) : 0;
      const cr = crushFn ? crushFn(u) : 0;
      frames.push({ u, pt, side, up, tw, cr });
    }

    const pushSide = (zOff, flip) => {
      const base = pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const { u, pt, side, up, tw, cr } = frames[i];
        const ct = Math.cos(tw), st = Math.sin(tw);
        for (let j = 0; j < pN; j++) {
          const py = prof[j].dy * (1 - cr * 0.22);
          const pz = prof[j].dz * (1 - cr * 0.65) + zOff;
          const ry = py * ct - pz * st;
          const rz = py * st + pz * ct;
          const wx = pt.x + up.x * ry + side.x * rz;
          const wy = pt.y + up.y * ry + side.y * rz;
          const wz = pt.z + up.z * ry + side.z * rz;
          pos.push(wx, wy, wz);
          uv.push(u * 2.2, j / (pN - 1));
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < pN - 1; j++) {
          const a = base + i * pN + j;
          const b = a + pN;
          const c = b + 1;
          const d = a + 1;
          if (!flip) idx.push(a, d, b, b, d, c);
          else idx.push(a, b, d, b, c, d);
        }
      }
    };
    pushSide(0, false);
    pushSide(-thick, true);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // 共享辅助：256x256 程序化双股绞合菱形铁丝网贴图（含 4 态锈蚀 + 可选 Tier 3 破口）
  const _chainMeshTexCache = new Map();
  function _getChainMeshMat(tier, seed, hasBreach, breachU, breachV, tintHex) {
    const key = `${tier}|${seed % 11}|${hasBreach ? Math.round(breachU * 10) : 'N'}|${tintHex}`;
    if (_chainMeshTexCache.has(key)) return _chainMeshTexCache.get(key);
    const rn = HKP.makeRng(seed * 53 + tier * 17 + 9);
    const sz = 256;
    const cv = document.createElement('canvas');
    cv.width = sz; cv.height = sz;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, sz, sz);

    const baseC = new T.Color(tintHex);
    const rustC = new T.Color(0x7c462b);
    const wireC = baseC.clone().lerp(rustC, tier * 0.24);
    const hiC = wireC.clone().lerp(new T.Color(0xdbe3e0), Math.max(0.05, 0.36 - tier * 0.10));
    const toCss = (c, a = 1) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;

    const step = 32; // 8x8 菱形网孔，近看锐利清晰
    // 底层深色丝影 + 顶层金属高光双股绞合感
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? toCss(wireC, 0.96) : toCss(hiC, 0.72);
      g.lineWidth = pass === 0 ? 4.4 : 1.8;
      const off = pass === 0 ? 0 : -1.0;
      for (let i = -sz; i <= sz * 2; i += step) {
        g.beginPath(); g.moveTo(i + off, 0); g.lineTo(i + sz + off, sz); g.stroke();
        g.beginPath(); g.moveTo(i + off, sz); g.lineTo(i + sz + off, 0); g.stroke();
      }
    }
    // 交叉节点绞合结与锈蚀斑
    for (let y = 0; y <= sz; y += step * 0.5) {
      for (let x = 0; x <= sz; x += step * 0.5) {
        if (((Math.round(x / (step * 0.5)) + Math.round(y / (step * 0.5))) % 2) !== 0) continue;
        if (tier >= 1 && rn() < 0.22 + tier * 0.24) {
          g.fillStyle = toCss(rustC, 0.55 + tier * 0.14);
          g.beginPath();
          g.arc(x, y, 2.2 + rn() * (1.8 + tier * 1.1), 0, TAU);
          g.fill();
        }
      }
    }
    // Tier 2~3 随机零星断丝
    if (tier >= 2) {
      g.globalCompositeOperation = 'destination-out';
      const snips = tier === 2 ? 3 : 8;
      for (let i = 0; i < snips; i++) {
        g.beginPath();
        g.arc(rn() * sz, rn() * sz, 5 + rn() * 8, 0, TAU);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }

    const tex = new T.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;

    const mat = HKP.makeToonMat({
      map: tex,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      transparent: true,
      alphaTest: 0.26,
    });
    mat.userData.noSnow = true; // 铁丝网面绝不糊白雪，只由粗横杆/立柱帽/水泥基座覆雪
    const depthMat = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map: tex,
      alphaTest: 0.26,
      side: T.DoubleSide,
    });
    const entry = { mat, depthMat, tex };
    _chainMeshTexCache.set(key, entry);
    return entry;
  }

  // 1) 市政管状人行道防护栏（Kinematic Joint-Rig 关节驱动 + 精确贴地：0 脱节 / 0 穿模 / 0 假绿豆）
  function buildGuardrail(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 101;
    const tier = HKP.getWearTier(opts.weathering != null ? opts.weathering : 0.38);
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const rawVar = opts.variant || 'standard';
    const variant = (rawVar === 'default' || rawVar === 'damaged') ? 'standard' : rawVar;
    const isLinkedSpan = (variant === 'linkedSpan' || variant === 'linkedEnd');
    const hasCurvedEnd = (variant === 'curvedEnd' || variant === 'linkedEnd');
    const rn = HKP.makeRng(seed + 19);

    // ==================== 0A) 公路波形钢板多跨连续共享立柱变体（waveBeamRun / linkedRun + railStyle:'waveBeam'） ====================
    if (variant === 'waveBeamRun' || (variant === 'linkedRun' && opts.railStyle === 'waveBeam')) {
      const spanList = Array.isArray(opts.spans) && opts.spans.length
        ? opts.spans
        : Array.from({ length: Math.max(2, Number(opts.spanCount) || 3) }, () => ({ damageMode: 'intact' }));
      const spanW = opts.spanWidth || 1.50;
      const nSpans = spanList.length;
      const totalW = nSpans * spanW;
      const hBase = 0.74;
      const postR = 0.042;
      const beamY = 0.56;
      const beamOffZ = 0.078;
      const crashDirZ = opts.crashDirZ != null ? Math.sign(opts.crashDirZ || -1) : -1;
      const endCapLeft = opts.endCapLeft != null ? !!opts.endCapLeft : true;
      const endCapRight = opts.endCapRight != null ? !!opts.endCapRight : true;

      const paintPool = [0xdce0dd, 0xcfd6d2, 0xe4e2d8];
      const paintHex = paintPool[Math.floor(rn() * paintPool.length)];
      const wJitter = () => clamp(weathering + (rn() - 0.5) * 0.18, 0.05, 1.0);
      const basePaint = HKP.makeWeatheredMat(paintHex, { seed, weathering, style: 'paint' });
      const altPaint = HKP.makeWeatheredMat(paintHex, { seed: seed + 31, weathering: wJitter(), style: 'paint' });
      const baseRust = HKP.makeWeatheredMat(0x7a4329, { seed: seed + 7, weathering: Math.min(1, weathering + 0.20), style: 'metal' });
      const baseSteel = HKP.makeWeatheredMat(0x6e7674, { seed: seed + 13, weathering, style: 'metal' });
      const darkBoltMat = HKP.makeWeatheredMat(0x4b5154, { seed: seed + 17, weathering: Math.min(1, weathering + 0.12), style: 'metal' });
      const refRedMat = HKP.makeWeatheredMat(tier >= 2 ? 0xa84b3c : 0xd43b2c, { seed: seed + 37, weathering, style: 'paint' });
      const refWhiteMat = HKP.makeWeatheredMat(0xf0f2ee, { seed: seed + 41, weathering: Math.max(0.08, weathering * 0.45), style: 'paint' });

      const root = HKP.createPropRoot(parent, opts, opts.name || `公路波形护栏_waveBeamRun_T${tier}`, 'street_municipal/guardrail');
      const postsG = group(root, 0, 0, 0, 'guardrail_sharedPosts');
      const railsG = group(root, 0, 0, 0, 'guardrail_rails');
      const debrisG = group(root, 0, 0, 0, 'guardrail_fallenDebris');
      const gCols = [];

      const postRigs = [];
      let hasDebris = false;
      for (let i = 0; i <= nSpans; i++) {
        const sx = -totalW * 0.5 + i * spanW;
        const prevMode = i > 0 ? (spanList[i - 1].damageMode || 'intact') : 'intact';
        const nextMode = i < nSpans ? (spanList[i].damageMode || 'intact') : 'intact';
        const isSheared = (prevMode === 'crashedOut' && nextMode === 'crashedOut')
          || (prevMode === 'shearedCollapse' && i > 0 && i < nSpans)
          || (prevMode === 'crashedOut' && nextMode === 'brokenMid')
          || (prevMode === 'brokenMid' && nextMode === 'crashedOut');
        let leanX = 0, leanZ = 0;
        if (!isSheared) {
          if (prevMode === 'lean' || nextMode === 'lean') {
            leanX = crashDirZ * (0.18 + rn() * 0.06);
            leanZ = (prevMode === 'lean' ? -0.05 : 0.05);
          } else if (prevMode === 'uprooted' || nextMode === 'uprooted') {
            leanX = crashDirZ * (0.34 + rn() * 0.08);
            leanZ = (prevMode === 'uprooted' ? -0.10 : 0.10);
          } else if (prevMode === 'brokenMid' || nextMode === 'brokenMid' || prevMode === 'crashedOut' || nextMode === 'crashedOut') {
            leanX = crashDirZ * (0.14 + rn() * 0.06);
            leanZ = (prevMode === 'brokenMid' || prevMode === 'crashedOut') ? 0.07 : -0.07;
          } else if (prevMode === 'dent' || nextMode === 'dent') {
            leanX = crashDirZ * 0.05;
          }
        }
        const euler = new T.Euler(leanX, 0, leanZ, 'XYZ');
        const axis = new T.Vector3(0, 1, 0).applyEuler(euler).normalize();
        const forwardZ = new T.Vector3(0, 0, 1).applyEuler(euler).normalize();
        const base = new T.Vector3(sx, 0, 0);
        const ptAt = (h) => base.clone().addScaledVector(axis, h);
        const beamAnchor = ptAt(beamY).addScaledVector(forwardZ, beamOffZ);
        const topPt = ptAt(hBase);
        postRigs.push({ i, sx, axis, forwardZ, base, beamAnchor, topPt, isSheared, prevMode, nextMode });

        const postMat = (rn() < weathering * 0.40) ? baseRust : baseSteel;
        // 4-bolt cast-iron base flange resting cleanly on y=0
        box(postsG, baseSteel, sx, 0.012, 0, 0.16, 0.024, 0.16, true);
        for (const [bx, bz] of [[-0.056, -0.056], [0.056, -0.056], [-0.056, 0.056], [0.056, 0.056]]) {
          cylinder(postsG, darkBoltMat, [sx + bx, 0.022, bz], [sx + bx, 0.036, bz], 0.0085, 6);
        }
        if (isSheared) {
          const stumpH = 0.16 + rn() * 0.07;
          cylinder(postsG, baseRust, [sx, 0.024, 0], [sx, stumpH, 0], postR, 10);
          _addBrokenPipeCap(postsG, baseRust, M.dark, new T.Vector3(sx, stumpH, 0), new T.Vector3(0, 1, 0), postR, rn);
          gCols.push(HKP.colliderCapsule(`wpost_stump_${i}`, [sx, 0.02, 0], [sx, stumpH, 0], postR + 0.008));
          // Fallen steel post lying flat on the crash side (zero floating)
          const fpA = new T.Vector3(sx - 0.08, postR, crashDirZ * 0.24);
          const fpB = new T.Vector3(sx + 0.44, postR, crashDirZ * (0.34 + rn() * 0.08));
          cylinder(debrisG, baseSteel, [fpA.x, fpA.y, fpA.z], [fpB.x, fpB.y, fpB.z], postR, 10);
          const fpDir = fpB.clone().sub(fpA).normalize();
          _addBrokenPipeCap(debrisG, baseRust, M.dark, fpA, fpDir.clone().negate(), postR, rn);
          ellipsoid(debrisG, baseSteel, fpB.x, fpB.y, fpB.z, postR * 1.06, 0.022, postR * 1.06, smoothStone);
          gCols.push(HKP.colliderCapsule(`wpost_fallen_${i}`, fpA, fpB, postR + 0.008));
          hasDebris = true;
        } else {
          cylinder(postsG, postMat, [sx, 0.024, 0], [topPt.x, topPt.y, topPt.z], postR, 10);
          ellipsoid(postsG, baseSteel, topPt.x, topPt.y + 0.005, topPt.z, postR * 1.08, 0.022, postR * 1.08, smoothStone);
          // Standard steel blockout bracket (防阻块/托架) connecting post to W-beam
          const brkA = ptAt(beamY);
          const brkMid = brkA.clone().lerp(beamAnchor, 0.55);
          const brkBox = box(postsG, baseSteel, brkMid.x, brkMid.y, brkMid.z, 0.072, 0.21, Math.max(0.055, beamOffZ), true);
          brkBox.rotation.copy(euler);
          gCols.push(HKP.colliderCapsule(`wpost_${i}`, [sx, 0.02, 0], [topPt.x, topPt.y, topPt.z], postR + 0.008));
        }
      }

      let damagedCount = 0;
      const addSplicePlate = (rig) => {
        if (rig.isSheared) return;
        const p = rig.beamAnchor.clone().addScaledVector(rig.forwardZ, 0.030);
        const sp = box(railsG, baseSteel, p.x, p.y, p.z, 0.092, 0.26, 0.012, false);
        sp.rotation.set(0, 0, 0);
        for (const [bx, by] of [[-0.026, 0.072], [0.026, 0.072], [-0.026, -0.072], [0.026, -0.072]]) {
          const bp = p.clone().add(new T.Vector3(bx, by, 0.006));
          cylinder(railsG, darkBoltMat, [bp.x, bp.y, bp.z - 0.006], [bp.x, bp.y, bp.z + 0.007], 0.009, 6);
        }
      };

      for (let k = 0; k < nSpans; k++) {
        const mode = spanList[k].damageMode || 'intact';
        if (mode !== 'intact') damagedCount++;
        const rigL = postRigs[k], rigR = postRigs[k + 1];
        const pL = rigL.isSheared ? new T.Vector3(rigL.sx, 0.22, crashDirZ * 0.24) : rigL.beamAnchor.clone();
        const pR = rigR.isSheared ? new T.Vector3(rigR.sx, 0.22, crashDirZ * 0.24) : rigR.beamAnchor.clone();
        const spanMat = (k % 2 === 0) ? basePaint : altPaint;

        if (mode === 'brokenMid' || mode === 'crashedOut') {
          const splitU = mode === 'crashedOut' ? (0.44 + (rn() - 0.5) * 0.08) : (0.48 + (rn() - 0.5) * 0.08);
          const pSplit = pL.clone().lerp(pR, splitU);
          const peelOut = mode === 'crashedOut' ? 0.34 : 0.22;
          const pLEnd = new T.Vector3(pSplit.x - 0.14, 0.148, pSplit.z + crashDirZ * peelOut);
          const pREnd = new T.Vector3(pSplit.x + 0.15, 0.148, pSplit.z + crashDirZ * (peelOut * 0.85));
          const cL = new T.CatmullRomCurve3([
            pL,
            pL.clone().lerp(pLEnd, 0.52).add(new T.Vector3(0, -0.05, crashDirZ * 0.06)),
            pLEnd,
          ]);
          const cR = new T.CatmullRomCurve3([
            pREnd,
            pR.clone().lerp(pREnd, 0.52).add(new T.Vector3(0, -0.05, crashDirZ * 0.05)),
            pR,
          ]);
          const twistAmp = mode === 'crashedOut' ? 0.36 : 0.22;
          const crushAmp = mode === 'crashedOut' ? 0.42 : 0.30;
          mesh(_buildWaveBeamAlongCurve(cL, 12, u => crashDirZ * u * u * twistAmp, u => u * u * crushAmp), spanMat, railsG, true, true);
          mesh(_buildWaveBeamAlongCurve(cR, 12, u => -crashDirZ * (1 - u) * (1 - u) * twistAmp, u => (1 - u) * (1 - u) * crushAmp), altPaint, railsG, true, true);
          _pushCurveRibbonObbs(gCols, `wspan${k}_brk_L`, cL, 0, 1, 0.145, 0.048, 'solid', 3);
          _pushCurveRibbonObbs(gCols, `wspan${k}_brk_R`, cR, 0, 1, 0.145, 0.048, 'solid', 3);
        } else {
          const hitU = 0.42 + rn() * 0.16;
          const pMid = pL.clone().lerp(pR, hitU);
          let twistPeak = 0.025, crushPeak = 0.0;
          if (mode === 'dent') {
            pMid.z += crashDirZ * (0.12 + rn() * 0.05);
            pMid.y -= 0.028;
            twistPeak = 0.16 * crashDirZ;
            crushPeak = 0.32;
          } else if (mode === 'uprooted' || mode === 'shearedCollapse') {
            pMid.z += crashDirZ * 0.10;
            pMid.y = Math.max(0.20, pMid.y - 0.08);
            twistPeak = 0.20 * crashDirZ;
            crushPeak = 0.24;
          } else if (mode === 'lean') {
            pMid.z += crashDirZ * 0.04;
            twistPeak = 0.07 * crashDirZ;
          }
          const c3 = new T.CatmullRomCurve3([pL, pMid, pR]);
          const geo = _buildWaveBeamAlongCurve(c3, 18,
            u => Math.exp(-Math.pow((u - hitU) * 4.8, 2)) * twistPeak,
            u => Math.exp(-Math.pow((u - hitU) * 5.2, 2)) * crushPeak
          );
          mesh(geo, spanMat, railsG, true, true);
          _pushCurveRibbonObbs(gCols, `wspan${k}_beam`, c3, 0, 1, 0.145, 0.048, 'solid', 4);
        }
        // Lap-joint splice plate + 4-bolt cluster at shared intermediate post
        if (k > 0) addSplicePlate(rigL);
      }

      // Japanese standard rolled sleeve end-cap (袖ビーム): curved wrap-around wing + rolled steel bead + reflector
      const addSleeveEndCap = (dirSign) => {
        const rig = dirSign > 0 ? postRigs[nSpans] : postRigs[0];
        if (rig.isSheared) return;
        const p0 = rig.beamAnchor.clone();
        const p1 = p0.clone().add(new T.Vector3(dirSign * 0.11, 0, -0.018));
        const p2 = p0.clone().add(new T.Vector3(dirSign * 0.20, -0.004, -0.082));
        const p3 = p0.clone().add(new T.Vector3(dirSign * 0.22, -0.006, -0.155));
        const cPts = dirSign > 0 ? [p0, p1, p2, p3] : [p3, p2, p1, p0];
        const cWing = new T.CatmullRomCurve3(cPts);
        mesh(_buildWaveBeamAlongCurve(cWing, 12, () => 0, () => 0.08), basePaint, railsG, true, true);
        // Rolled tubular steel terminal bead at sleeve end
        cylinder(railsG, baseSteel, [p3.x, p3.y - 0.140, p3.z], [p3.x, p3.y + 0.140, p3.z], 0.026, 10);
        // Retroreflective red/white end marker band on curved nose
        const pRef = cWing.getPoint(dirSign > 0 ? 0.52 : 0.48);
        box(railsG, refWhiteMat, pRef.x, pRef.y + 0.042, pRef.z + 0.036, 0.042, 0.056, 0.012, false);
        box(railsG, refRedMat,   pRef.x, pRef.y - 0.042, pRef.z + 0.036, 0.042, 0.056, 0.012, false);
        _pushCurveRibbonObbs(gCols, `wcap_${dirSign > 0 ? 'R' : 'L'}`, cWing, 0, 1, 0.145, 0.048, 'solid', 2);
      };
      if (endCapLeft) addSleeveEndCap(-1);
      if (endCapRight) addSleeveEndCap(1);
      if (!hasDebris) root.remove(debrisG);

      root.userData.colliders = gCols;
      root.userData.guardrailRunMeta = {
        spanCount: nSpans,
        postCount: nSpans + 1,
        damagedCount,
        hasWaveBeam: true,
        endCapLeft,
        endCapRight,
      };
      return HKP.finalizeProp(root, { posts: postsG, rails: railsG, fallenDebris: hasDebris ? debrisG : null }, 'street_municipal/guardrail', seed, weathering);
    }

    // ==================== 0) 多跨连续共享立柱变体（linkedRun） ====================
    if (variant === 'linkedRun') {
      const spanList = Array.isArray(opts.spans) && opts.spans.length
        ? opts.spans
        : Array.from({ length: Math.max(2, Number(opts.spanCount) || 3) }, () => ({ damageMode: 'intact' }));
      const spanW = opts.spanWidth || 1.60;
      const nSpans = spanList.length;
      const totalW = nSpans * spanW;
      const hBase = 0.78;
      const postR = 0.033;
      const topClampY = hBase - 0.058;
      const midClampY = hBase * 0.46;
      const endCapLeft = !!opts.endCapLeft;
      const endCapRight = !!opts.endCapRight;

      const paintPool = [0xeae2cd, 0xdfe4dc, 0xe6dfd0];
      const paintHex = paintPool[Math.floor(rn() * paintPool.length)];
      const wJitter = () => clamp(weathering + (rn() - 0.5) * 0.20, 0.05, 1.0);
      const basePaint = HKP.makeWeatheredMat(paintHex, { seed, weathering, style: 'paint' });
      const altPaint = HKP.makeWeatheredMat(paintHex, { seed: seed + 31, weathering: wJitter(), style: 'paint' });
      const baseRust = HKP.makeWeatheredMat(0x7a4329, { seed: seed + 7, weathering: Math.min(1, weathering + 0.18), style: 'metal' });
      const baseSteel = HKP.makeWeatheredMat(0x6e7674, { seed: seed + 13, weathering, style: 'metal' });
      const concMat = HKP.makeWeatheredMat(0x989a92, { seed: seed + 29, weathering, style: 'concrete' });
      const refRedMat = HKP.makeWeatheredMat(tier >= 2 ? 0xa24d40 : 0xc63c30, { seed: seed + 37, weathering, style: 'paint' });

      const root = HKP.createPropRoot(parent, opts, opts.name || `市政护栏_linkedRun_T${tier}`, 'street_municipal/guardrail');
      const postsG = group(root, 0, 0, 0, 'guardrail_sharedPosts');
      const railsG = group(root, 0, 0, 0, 'guardrail_rails');
      const footG = group(root, 0, 0, 0, 'guardrail_concreteFoot');
      const gCols = [];

      const postRigs = [];
      for (let i = 0; i <= nSpans; i++) {
        const sx = -totalW * 0.5 + i * spanW;
        const prevMode = i > 0 ? (spanList[i - 1].damageMode || 'intact') : 'intact';
        const nextMode = i < nSpans ? (spanList[i].damageMode || 'intact') : 'intact';
        let leanZ = 0, leanX = 0;
        if (prevMode === 'lean' && i === nSpans) { leanZ = -0.18; leanX = 0.05; }
        else if (nextMode === 'lean' && i === 0) { leanZ = 0.18; leanX = -0.05; }
        else if (prevMode === 'lean' || nextMode === 'lean') { leanZ = (prevMode === 'lean' ? -0.10 : 0.10); leanX = (rn() - 0.5) * 0.06; }
        else if (prevMode === 'brokenMid' || nextMode === 'brokenMid') {
          const pullDir = prevMode === 'brokenMid' ? 1 : -1;
          leanZ = pullDir * 0.07;
          leanX = -0.04;
        }
        const euler = new T.Euler(leanX, 0, leanZ, 'XYZ');
        const axis = new T.Vector3(0, 1, 0).applyEuler(euler).normalize();
        const base = new T.Vector3(sx, 0, 0);
        const ptAt = (h) => base.clone().addScaledVector(axis, h);
        const rig = { i, sx, base, euler, axis, topClamp: ptAt(topClampY), midClamp: ptAt(midClampY), postBody: null };
        postRigs.push(rig);

        const embeddedEnd = (endCapRight && i === nSpans) || (endCapLeft && i === 0);
        const postBody = group(postsG, sx, 0, 0, `sharedPost_${i}`);
        postBody.rotation.copy(euler);
        rig.postBody = postBody;
        const pm = HKP.makeWeatheredMat(paintHex, { seed: seed + 5 + i * 11, weathering: wJitter(), style: 'paint' });
        const flangeMat = tier >= 2 ? baseRust : baseSteel;
        if (!embeddedEnd) {
          box(postsG, baseSteel, sx, 0.016, 0, 0.155, 0.032, 0.155, true);
          for (const bx of [-0.052, 0.052]) {
            for (const bz of [-0.052, 0.052]) {
              cylinder(postsG, flangeMat, [sx + bx, 0.030, bz], [sx + bx, 0.048, bz], 0.0085, 6);
            }
          }
          cylinder(postBody, flangeMat, [0, 0.030, 0], [0, 0.092, 0], postR * 1.28, 10);
          gCols.push({ id: `flange_${i}`, kind: 'solid', shape: 'obb', box: [sx - 0.08, sx + 0.08, 0, 0.036, -0.08, 0.08] });
        }
        cylinder(postBody, pm, [0, 0.08, 0], [0, hBase, 0], postR, 10);
        ellipsoid(postBody, pm, 0, hBase + 0.004, 0, postR * 1.06, 0.022, postR * 1.06, smoothStone);
        for (const cy of [topClampY, midClampY]) {
          cylinder(postBody, baseSteel, [0, cy - 0.026, 0], [0, cy + 0.026, 0], postR + 0.007, 10);
          if (i > 0) cylinder(postBody, baseSteel, [-postR - 0.024, cy, 0], [-postR + 0.004, cy, 0], 0.031, 8);
          if (i < nSpans) cylinder(postBody, baseSteel, [postR - 0.004, cy, 0], [postR + 0.024, cy, 0], 0.031, 8);
          box(postBody, flangeMat, 0, cy, postR + 0.010, 0.030, 0.034, 0.018, true);
        }
        gCols.push(HKP.colliderCylinder(`post_${i}`, [0, 0.02, 0], [0, hBase + 0.024, 0], postR + 0.010, { node: postBody }));
      }

      let damagedCount = 0;
      for (let k = 0; k < nSpans; k++) {
        const mode = spanList[k].damageMode || 'intact';
        if (mode !== 'intact') damagedCount++;
        const topL = postRigs[k].topClamp.clone();
        const topR = postRigs[k + 1].topClamp.clone();
        const midL = postRigs[k].midClamp.clone();
        const midR = postRigs[k + 1].midClamp.clone();
        const spanMat = k % 2 === 0 ? basePaint : altPaint;

        const addBars = (cTop, cMid, uList) => {
          for (let vi = 0; vi < uList.length; vi++) {
            const pT = cTop.getPoint(uList[vi]);
            const pM = cMid.getPoint(uList[vi]);
            const vec = pT.clone().sub(pM);
            const len = vec.length();
            if (len < 0.08) continue;
            const dir = vec.divideScalar(len);
            const pA = pM.clone().addScaledVector(dir, 0.004);
            const pB = pT.clone().addScaledVector(dir, -0.004);
            cylinder(railsG, mode === 'intact' ? baseSteel : baseRust, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], 0.0125, 8);
            gCols.push(HKP.colliderCapsule(`span${k}_vbar_${vi}`, pA, pB, 0.016));
          }
        };
        const addRef = (cTop, u) => {
          const pA = cTop.getPoint(clamp(u - 0.04, 0.04, 0.96));
          const pB = cTop.getPoint(clamp(u + 0.04, 0.04, 0.96));
          cylinder(railsG, refRedMat, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], 0.0295, 10);
        };

        if (mode === 'brokenMid') {
          const splitU = 0.46 + (rn() - 0.5) * 0.08;
          const mTB = topL.clone().lerp(topR, splitU);
          const mMB = midL.clone().lerp(midR, splitU);
          const hitDirZ = (k % 2 === 0 ? 1 : -1);
          const tLEnd = new T.Vector3(mTB.x - 0.07, 0.034, mTB.z + hitDirZ * 0.10);
          const tREnd = new T.Vector3(mTB.x + 0.08, 0.034, mTB.z + hitDirZ * 0.08);
          const mLEnd = new T.Vector3(mMB.x - 0.08, 0.024, mMB.z + hitDirZ * 0.08);
          const mREnd = new T.Vector3(mMB.x + 0.08, 0.024, mMB.z + hitDirZ * 0.06);
          const cTopL = new T.CatmullRomCurve3([topL, topL.clone().lerp(tLEnd, 0.52).add(new T.Vector3(0, -0.04, hitDirZ * 0.02)), tLEnd]);
          const cTopR = new T.CatmullRomCurve3([topR, topR.clone().lerp(tREnd, 0.52).add(new T.Vector3(0, -0.04, hitDirZ * 0.02)), tREnd]);
          const cMidL = new T.CatmullRomCurve3([midL, midL.clone().lerp(mLEnd, 0.52).add(new T.Vector3(0, -0.02, hitDirZ * 0.015)), mLEnd]);
          const cMidR = new T.CatmullRomCurve3([midR, midR.clone().lerp(mREnd, 0.52).add(new T.Vector3(0, -0.02, hitDirZ * 0.015)), mREnd]);
          mesh(new T.TubeGeometry(cTopL, 12, 0.027, 8, false), spanMat, railsG, true, true);
          mesh(new T.TubeGeometry(cTopR, 12, 0.027, 8, false), altPaint, railsG, true, true);
          mesh(new T.TubeGeometry(cMidL, 10, 0.021, 8, false), spanMat, railsG, true, true);
          mesh(new T.TubeGeometry(cMidR, 10, 0.021, 8, false), altPaint, railsG, true, true);
          _addBrokenPipeCap(railsG, baseRust, M.dark, tLEnd, cTopL.getTangent(1), 0.027, rn);
          _addBrokenPipeCap(railsG, baseRust, M.dark, tREnd, cTopR.getTangent(1), 0.027, rn);
          _addBrokenPipeCap(railsG, baseRust, M.dark, mLEnd, cMidL.getTangent(1), 0.021, rn);
          _addBrokenPipeCap(railsG, baseRust, M.dark, mREnd, cMidR.getTangent(1), 0.021, rn);
          addRef(cTopL, 0.45);
          addBars(cTopL, cMidL, [0.52]);
          addBars(cTopR, cMidR, [0.52]);
          _pushCurveCapsules(gCols, `span${k}_brk_tl`, cTopL, 0, 1, 0.030, 'solid', 3);
          _pushCurveCapsules(gCols, `span${k}_brk_tr`, cTopR, 0, 1, 0.030, 'solid', 3);
          _pushCurveCapsules(gCols, `span${k}_brk_ml`, cMidL, 0, 1, 0.024, 'solid', 3);
          _pushCurveCapsules(gCols, `span${k}_brk_mr`, cMidR, 0, 1, 0.024, 'solid', 3);
        } else {
          const midTop = topL.clone().lerp(topR, 0.5);
          const midMid = midL.clone().lerp(midR, 0.5);
          if (mode === 'dent') {
            midTop.z += 0.11; midTop.y -= 0.03;
            midMid.z += 0.08; midMid.y -= 0.02;
          }
          const cTop = new T.CatmullRomCurve3([topL, midTop, topR]);
          const cMid = new T.CatmullRomCurve3([midL, midMid, midR]);
          mesh(new T.TubeGeometry(cTop, 16, 0.027, 8, false), spanMat, railsG, true, true);
          mesh(new T.TubeGeometry(cMid, 16, 0.021, 8, false), spanMat, railsG, true, true);
          addRef(cTop, 0.24);
          addRef(cTop, 0.76);
          addBars(cTop, cMid, [0.27, 0.50, 0.73]);
          _pushCurveCapsules(gCols, `span${k}_top`, cTop, 0, 1, 0.030, 'solid', 4);
          _pushCurveCapsules(gCols, `span${k}_mid`, cMid, 0, 1, 0.024, 'solid', 4);
        }
      }

      let hasFoot = false;
      const addEndCap = (dirSign) => {
        const rig = dirSign > 0 ? postRigs[nSpans] : postRigs[0];
        const endX = rig.sx + dirSign * 0.22;
        const cArc = new T.CatmullRomCurve3([
          rig.topClamp.clone(),
          new T.Vector3(rig.topClamp.x + dirSign * 0.14, rig.topClamp.y - 0.015, rig.topClamp.z),
          new T.Vector3(endX, Math.max(0.28, rig.topClamp.y - 0.16), rig.topClamp.z * 0.5),
          new T.Vector3(endX, 0.08, 0),
        ]);
        mesh(new T.TubeGeometry(cArc, 14, 0.027, 10, false), basePaint, railsG, true, true);
        const arcMidPt = cArc.getPoint(0.68);
        cylinder(railsG, basePaint, [rig.midClamp.x, rig.midClamp.y, rig.midClamp.z], [arcMidPt.x, arcMidPt.y, arcMidPt.z], 0.021, 8);
        const rA = cArc.getPoint(0.62), rB = cArc.getPoint(0.78);
        cylinder(railsG, refRedMat, [rA.x, rA.y, rA.z], [rB.x, rB.y, rB.z], 0.0295, 10);
        box(footG, concMat, rig.sx + dirSign * 0.11, 0.060, 0, 0.38, 0.12, 0.24, true);
        hasFoot = true;
        _pushCurveCapsules(gCols, `endCap_${dirSign > 0 ? 'R' : 'L'}`, cArc, 0, 1, 0.030, 'solid', 4);
      };
      if (endCapLeft) addEndCap(-1);
      if (endCapRight) addEndCap(1);
      if (!hasFoot) root.remove(footG);

      root.userData.colliders = gCols;
      root.userData.guardrailRunMeta = { spanCount: nSpans, damagedCount, hasWaveBeam: false };
      return HKP.finalizeProp(root, { posts: postsG, rails: railsG, concreteFoot: hasFoot ? footG : null }, 'street_municipal/guardrail', seed, weathering);
    }

    // 4 态损伤原型抽选：支持 AI 显式指定 damageMode，也支持 auto 按 seed 程序化随机
    const reqMode = opts.damageMode || 'auto';
    let t2Mode = -1, crashMode = -1;
    if (reqMode === 'dent') t2Mode = 0;
    else if (reqMode === 'lean') t2Mode = 1;
    else if (reqMode === 'brokenMid') crashMode = 0;
    else if (reqMode === 'uprooted') crashMode = 1;
    else if (reqMode === 'shearedCollapse') crashMode = 2;
    else if (reqMode === 'cantilever') crashMode = 3;
    else if (reqMode === 'auto') {
      t2Mode = tier === 2 ? Math.floor(rn() * 2) : -1;
      crashMode = tier === 3 ? Math.floor(rn() * 4) : -1;
    }

    // curvedEnd / linkedEnd 右侧有标志性圆弧端头与混凝土墩，受损时优先伤左侧以保留特征辨识度
    let dmgSide = opts.dmgSide != null ? (opts.dmgSide < 0 ? -1 : 1) : (rn() < 0.5 ? -1 : 1);
    if (hasCurvedEnd && (t2Mode === 1 || crashMode === 1 || crashMode === 2 || crashMode === 3)) dmgSide = -1;

    const brokenMid = opts.brokenMid != null ? opts.brokenMid : (crashMode === 0);
    const uprootedFoot = opts.uprootedFoot != null ? opts.uprootedFoot : (crashMode === 1);
    const shearedCollapse = (crashMode === 2 && !opts.brokenMid && !opts.uprootedFoot);
    const cantileverRemnant = (crashMode === 3 && !opts.brokenMid && !opts.uprootedFoot);
    const missingLeftPost = opts.missingLeftPost != null ? !!opts.missingLeftPost : (cantileverRemnant && dmgSide < 0);
    const missingRightPost = opts.missingRightPost != null ? !!opts.missingRightPost : (cantileverRemnant && dmgSide > 0);

    // 昭和原厂色板 + 部件级随机风化锈蚀（绝不硬编码一侧纯白一侧全褐！）
    const paintPool = variant === 'waveBeam' ? [0xdce0dd, 0xcfd6d2, 0xe4e2d8] : [0xeae2cd, 0xdfe4dc, 0xe6dfd0];
    const paintHex = paintPool[Math.floor(rn() * paintPool.length)];
    const wJitter = () => clamp(weathering + (rn() - 0.5) * 0.24, 0.05, 1.0);
    const basePaint = HKP.makeWeatheredMat(paintHex, { seed, weathering, style: 'paint' });
    const altPaint = HKP.makeWeatheredMat(paintHex, { seed: seed + 31, weathering: wJitter(), style: 'paint' });
    const baseRust = HKP.makeWeatheredMat(0x7a4329, { seed: seed + 7, weathering: Math.min(1, weathering + 0.18), style: 'metal' });
    const baseSteel = HKP.makeWeatheredMat(0x6e7674, { seed: seed + 13, weathering, style: 'metal' });
    const concMat = HKP.makeWeatheredMat(0x989a92, { seed: seed + 29, weathering, style: 'concrete' });
    const refRedMat = HKP.makeWeatheredMat(tier >= 2 ? 0xa24d40 : 0xc63c30, { seed: seed + 37, weathering, style: 'paint' });
    const refAmberMat = HKP.makeWeatheredMat(0xde9c2e, { seed: seed + 41, weathering, style: 'paint' });

    const postMatL = opts.postMatL || HKP.makeWeatheredMat(paintHex, { seed: seed + 5, weathering: wJitter(), style: 'paint' });
    const postMatR = opts.postMatR || HKP.makeWeatheredMat(paintHex, { seed: seed + 17, weathering: wJitter(), style: 'paint' });
    const railMat = opts.railMat || basePaint;
    const railMatAlt = opts.railMat || (tier >= 3 && rn() < 0.18 ? baseRust : altPaint);
    const reflectorMat = opts.reflectorMat || refRedMat;

    const root = HKP.createPropRoot(parent, opts, `市政护栏_${variant}_T${tier}`, 'street_municipal/guardrail');
    const parts = { leftPost: null, rightPost: null, rails: null, concreteFoot: null, fallenDebris: null };
    const fallenDebrisG = group(root, 0, 0, 0, 'guardrail_fallenDebris');

    const halfW = variant === 'waveBeam' ? 0.72 : 0.64;
    const hBase = variant === 'waveBeam' ? 0.74 : 0.78;
    const postR = variant === 'waveBeam' ? 0.042 : 0.033;
    const topClampRatio = hBase - 0.058;
    const midClampRatio = hBase * 0.46;
    const beamOffsetY = hBase - 0.16;

    // ==================== Step 1: 先算左右立柱运动学关节（Kinematic Joint-Rig） ====================
    function solvePostRig(side) {
      const sx = side * halfW;
      const isDmg = (side === dmgSide);
      const isMissing = (side < 0 ? missingLeftPost : missingRightPost);
      const isSheared = (shearedCollapse && isDmg);
      const isUprooted = (uprootedFoot && isDmg);
      const isT2Lean = (t2Mode === 1 && isDmg);

      const base = new T.Vector3(sx, 0, 0);
      let leanZ = 0, leanX = 0;

      if (!isMissing && !isSheared) {
        if (brokenMid) {
          // 中段受撞被向内侧微微拽斜
          leanZ = -side * (0.07 + rn() * 0.07);
          leanX = -(0.05 + rn() * 0.08);
        } else if (isUprooted) {
          // 根部法兰拉裂大角度向外后方弯倒（30°~43°），仍锚定在地面法兰上，0 悬空
          leanZ = -side * (0.50 + rn() * 0.22);
          leanX = -(0.16 + rn() * 0.16);
          base.y = 0.0;
        } else if (isT2Lean) {
          // Tier 2 歪斜（12°~20°）
          leanZ = -side * (0.20 + rn() * 0.14);
          leanX = (rn() - 0.5) * 0.18;
        } else if (t2Mode === 0) {
          leanZ = -side * (0.03 + rn() * 0.04);
        } else if (shearedCollapse && !isDmg) {
          // 另一侧剪断塌落时，好柱受拉微向断侧倾斜
          leanZ = side * (0.08 + rn() * 0.06);
        } else if (cantileverRemnant && !isDmg) {
          leanZ = -side * (0.12 + rn() * 0.10);
          leanX = (rn() - 0.5) * 0.14;
        }
      }

      const euler = new T.Euler(leanX, 0, leanZ, 'XYZ');
      const axis = new T.Vector3(0, 1, 0).applyEuler(euler).normalize();
      const fwd = new T.Vector3(0, 0, 1).applyEuler(euler).normalize();

      const ptAt = (h) => base.clone().addScaledVector(axis, h);
      const rig = {
        side, sx, base, euler, axis, fwd, isDmg, isMissing, isSheared, isUprooted, isT2Lean,
        topPt: ptAt(hBase),
        topClamp: ptAt(topClampRatio),
        midClamp: ptAt(midClampRatio),
        beamBracket: ptAt(beamOffsetY).addScaledVector(fwd, 0.082),
      };

      // 剪断塌落模式：计算倒伏在地面的上半截立柱真实关节
      if (isSheared) {
        const stumpH = 0.11 + rn() * 0.06;
        rig.stumpH = stumpH;
        const fLen = hBase - stumpH;
        if (variant === 'waveBeam') {
          // 波纹板款：断柱干脆脱离法兰滚落到后侧地面 (z = -0.22，距法兰边留足 10cm 净空)，
          // 波纹钢板从完好立柱向前下方弯垂至地面 (z = +0.095)，两者彻底分离，0 穿模！
          const fBase = new T.Vector3(sx + side * 0.12, postR, -0.22);
          const fTop = new T.Vector3(sx + side * (0.12 + fLen), postR, -0.28);
          const fAxis = fTop.clone().sub(fBase).normalize();
          const fAt = (d) => fBase.clone().addScaledVector(fAxis, d);
          rig.fallen = {
            base: fBase,
            top: fAt(fLen),
            axis: fAxis,
            topClamp: fAt(Math.max(0.10, fLen - 0.058)),
            midClamp: fAt(Math.max(0.05, fLen * 0.44)),
            beamBracket: new T.Vector3(sx + side * 0.04, 0.175, 0.10),
            bracketBase: null,
          };
        } else {
          const fallDirZ = rn() < 0.5 ? 1 : -1;
          const fBase = new T.Vector3(sx + side * 0.04, postR + 0.010, fallDirZ * (0.14 + rn() * 0.06));
          const fTop = new T.Vector3(sx + side * (0.16 + rn() * 0.08), postR + 0.04, fallDirZ * (0.60 + rn() * 0.12));
          const fAxis = fTop.clone().sub(fBase).normalize();
          const fAt = (d) => fBase.clone().addScaledVector(fAxis, d);
          rig.fallen = {
            base: fBase,
            top: fAt(fLen),
            axis: fAxis,
            topClamp: fAt(Math.max(0.10, fLen - 0.058)),
            midClamp: fAt(Math.max(0.05, fLen * 0.44)),
            beamBracket: fAt(Math.max(0.10, fLen - 0.16)),
            bracketBase: fAt(Math.max(0.10, fLen - 0.16)),
          };
        }
      }
      return rig;
    }

    const rigL = solvePostRig(-1);
    const rigR = solvePostRig(1);

    // ==================== Step 2: 按关节数据构建左右立柱与基座 ====================
    const footG = group(root, 0, 0, 0, 'guardrail_concreteFoot');
    let hasFoot = false;

    function buildPostFromRig(rig, pm, label) {
      const pg = group(root, 0, 0, 0, label);
      const flangeMat = tier >= 2 ? baseRust : baseSteel;

      // 1) 缺柱模式：地上仅留破损法兰底板 + 弯折生锈地脚螺栓
      if (rig.isMissing) {
        box(pg, baseSteel, rig.sx, 0.015, 0, 0.155, 0.030, 0.155, true);
        for (const bx of [-0.052, 0.052]) {
          for (const bz of [-0.052, 0.052]) {
            const bTop = [rig.sx + bx + (rn() - 0.5) * 0.02, 0.050 + rn() * 0.015, bz + (rn() - 0.5) * 0.02];
            cylinder(pg, baseRust, [rig.sx + bx, 0.028, bz], bTop, 0.0085, 6);
          }
        }
        // 残留齐根撕裂管环
        cylinder(pg, baseRust, [rig.sx, 0.028, 0], [rig.sx, 0.056, 0], postR * 1.05, 10);
        _addBrokenPipeCap(pg, baseRust, M.dark, new T.Vector3(rig.sx, 0.056, 0), new T.Vector3(0, 1, 0), postR, rn);
        return pg;
      }

      // 2) 剪断塌落模式：地面留法兰+半截锯齿断桩，上半截立柱精准倒伏于地面
      if (rig.isSheared && rig.fallen) {
        box(pg, baseSteel, rig.sx, 0.016, 0, 0.155, 0.032, 0.155, true);
        for (const bx of [-0.052, 0.052]) {
          for (const bz of [-0.052, 0.052]) {
            cylinder(pg, baseRust, [rig.sx + bx, 0.030, bz], [rig.sx + bx, 0.048, bz], 0.0085, 6);
          }
        }
        cylinder(pg, baseRust, [rig.sx, 0.030, 0], [rig.sx, 0.085, 0], postR * 1.25, 10);
        cylinder(pg, variant === 'waveBeam' ? baseSteel : pm, [rig.sx, 0.075, 0], [rig.sx, rig.stumpH, 0], postR, 10);
        _addBrokenPipeCap(pg, baseRust, M.dark, new T.Vector3(rig.sx, rig.stumpH, 0), new T.Vector3(0, 1, 0), postR, rn);

        // 倒伏贴地的上半截立柱
        const f = rig.fallen;
        cylinder(pg, variant === 'waveBeam' ? baseSteel : pm,
          [f.base.x, f.base.y, f.base.z], [f.top.x, f.top.y, f.top.z], postR, 10);
        _addBrokenPipeCap(pg, baseRust, M.dark, f.base, f.axis.clone().negate(), postR, rn);
        ellipsoid(pg, variant === 'waveBeam' ? baseSteel : pm, f.top.x, f.top.y, f.top.z, postR * 1.06, 0.022, postR * 1.06, smoothStone);

        if (variant !== 'waveBeam') {
          for (const cp of [f.topClamp, f.midClamp]) {
            const pA = cp.clone().addScaledVector(f.axis, -0.025);
            const pB = cp.clone().addScaledVector(f.axis,  0.025);
            cylinder(pg, baseSteel, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], postR + 0.007, 10);
          }
        } else if (f.bracketBase) {
          cylinder(pg, baseSteel,
            [f.bracketBase.x, f.bracketBase.y, f.bracketBase.z],
            [f.beamBracket.x, f.beamBracket.y, f.beamBracket.z - 0.015],
            0.024, 8);
        }
        return pg;
      }

      // 3) 正常 / 歪斜 / 连根拔起立柱：整根立柱严格围绕 rig.base 按 rig.euler 旋转
      const postBody = group(pg, rig.base.x, rig.base.y, rig.base.z);
      postBody.rotation.copy(rig.euler);
      // 记录真实旋转子节点：显式碰撞盒直接挂 node（歪斜/连根拔起时自动跟随，绝不留在站立位）
      rig.postBody = postBody;

      // linkedSpan / linkedEnd 省略左侧立柱（直接以套筒对接前一段的右立柱，实现模块化无缝续接）
      if ((isLinkedSpan || opts.connectLeft) && rig.side < 0) {
        for (const cy of [topClampRatio, midClampRatio]) {
          cylinder(pg, baseSteel, [rig.sx, cy, 0], [rig.sx + 0.055, cy, 0], 0.031, 8);
        }
        return pg;
      }
      // curvedEnd / linkedEnd 右侧立柱与弯头端管直接预埋进端头混凝土防撞墩（不再重复放方形法兰底板，0 穿模！）
      const embeddedInEndCurb = (hasCurvedEnd && rig.side > 0);
      if (embeddedInEndCurb) {
        cylinder(postBody, variant === 'waveBeam' ? baseSteel : pm, [0, 0.08, 0], [0, hBase, 0], postR, 10);
      } else {
        // standard / waveBeam 及 curvedEnd 左侧立柱一律使用 4 螺栓铸铁法兰底座，平贴 y=0
        box(pg, rig.isUprooted ? baseRust : baseSteel, rig.sx, 0.016, 0, 0.155, 0.032, 0.155, true);
        for (const bx of [-0.052, 0.052]) {
          for (const bz of [-0.052, 0.052]) {
            if (rig.isUprooted && rn() < 0.35) continue;
            const bendX = rig.isUprooted ? (rn() - 0.5) * 0.018 : 0;
            const bendZ = rig.isUprooted ? (rn() - 0.5) * 0.018 : 0;
            cylinder(pg, flangeMat, [rig.sx + bx, 0.030, bz], [rig.sx + bx + bendX, 0.048 + (rig.isUprooted ? 0.008 : 0), bz + bendZ], 0.0085, 6);
          }
        }
        cylinder(postBody, flangeMat, [0, 0.030, 0], [0, 0.092, 0], postR * 1.28, 10);
        cylinder(postBody, variant === 'waveBeam' ? baseSteel : pm, [0, 0.08, 0], [0, hBase, 0], postR, 10);
      }
      ellipsoid(postBody, variant === 'waveBeam' ? baseSteel : pm, 0, hBase + 0.004, 0, postR * 1.06, 0.022, postR * 1.06, smoothStone);

      if (variant !== 'waveBeam') {
        for (const cy of [topClampRatio, midClampRatio]) {
          cylinder(postBody, baseSteel, [0, cy - 0.026, 0], [0, cy + 0.026, 0], postR + 0.007, 10);
          box(postBody, flangeMat, 0, cy, postR + 0.010, 0.030, 0.034, 0.018, true);
        }
      } else {
        box(postBody, baseSteel, 0, beamOffsetY, 0.055, 0.075, 0.16, 0.070, true);
        cylinder(postBody, flangeMat, [0, beamOffsetY, 0.085], [0, beamOffsetY, 0.105], 0.012, 6);
      }
      return pg;
    }

    parts.leftPost = buildPostFromRig(rigL, postMatL, 'guardrail_leftPost');
    parts.rightPost = buildPostFromRig(rigR, postMatR, 'guardrail_rightPost');

    // ==================== 显式精雕碰撞体（护栏 v3.2 · 圆柱立柱 / 胶囊斜杆 / 倒地残柱全覆盖） ====================
    const gCols = [];
    for (const rig of [rigL, rigR]) {
      const sideTag = rig.side < 0 ? 'left' : 'right';
      if ((isLinkedSpan || opts.connectLeft) && rig.side < 0) continue;
      if (rig.postBody) {
        if (!(hasCurvedEnd && rig.side > 0)) {
          gCols.push({ id: `flange_${sideTag}`, kind: 'solid', shape: 'obb', box: [rig.sx - 0.08, rig.sx + 0.08, 0, 0.036, -0.08, 0.08] });
        }
        gCols.push(HKP.colliderCylinder(`post_${sideTag}`, [0, 0.02, 0], [0, hBase + 0.024, 0], postR + 0.010, { node: rig.postBody }));
      } else if (rig.isSheared && rig.fallen) {
        gCols.push({ id: `flange_${sideTag}`, kind: 'solid', shape: 'obb', box: [rig.sx - 0.08, rig.sx + 0.08, 0, 0.036, -0.08, 0.08] });
        gCols.push(HKP.colliderCylinder(`post_${sideTag}_stump`, [rig.sx, 0.03, 0], [rig.sx, (rig.stumpH || 0.14) + 0.015, 0], postR + 0.008));
        gCols.push(HKP.colliderCapsule(`fallen_post_${sideTag}`, rig.fallen.base, rig.fallen.top, postR + 0.008));
      } else if (rig.isMissing) {
        gCols.push({ id: `flange_${sideTag}`, kind: 'solid', shape: 'obb', box: [rig.sx - 0.08, rig.sx + 0.08, 0, 0.056, -0.08, 0.08] });
      }
    }

    if (hasCurvedEnd) {
      // 端头混凝土防撞墩居中包覆右立柱 (halfW) 与弯头收口管 (halfW+0.22)，无额外法兰穿模
      if (tier >= 2) {
        _buildCrackedConcreteFoot(footG, concMat, baseRust, halfW + 0.11, 0, rn, 0, 0, 1.25);
      } else {
        box(footG, concMat, halfW + 0.11, 0.060, 0, 0.38, 0.12, 0.24, true);
      }
      hasFoot = true;
      // 端头防撞墩属于低矮可跨构件（顶面 ≤ 0.21m），仅标注真实体量，不参与站立阻挡
      gCols.push({
        id: 'end_concrete_curb', kind: 'solid',
        box: [halfW - 0.09, halfW + 0.31, 0, tier >= 2 ? 0.205 : 0.122, -0.165, 0.165],
      });
    }
    parts.concreteFoot = hasFoot ? footG : null;
    if (!hasFoot) root.remove(footG);

    // ==================== Step 3: 严格锁死关节的横杆 / 波纹板 / 竖撑系统 ====================
    const railsG = group(root, 0, 0, 0, 'guardrail_rails');

    // 取左右端点真实 3D 关节坐标
    const getClamp = (rig, which) => {
      if (rig.isSheared && rig.fallen) return rig.fallen[which].clone();
      return rig[which].clone();
    };

    if (variant === 'waveBeam') {
      // ---------- W 型波纹钢板防撞护栏 ----------
      const pL = getClamp(rigL, 'beamBracket');
      const pR = getClamp(rigR, 'beamBracket');
      const extDirL = pL.clone().sub(pR).normalize();
      const extDirR = pR.clone().sub(pL).normalize();

      if (cantileverRemnant) {
        // 单柱悬臂半截波形板自然垂落至地面（末端接地、无悬空碎板）；缺失侧立柱残件平躺于地面
        const survRig = rigL.isMissing ? rigR : rigL;
        const missRig = rigL.isMissing ? rigL : rigR;
        const pStart = survRig.beamBracket.clone();
        const dirToMiss = new T.Vector3(-survRig.side, 0, 0);
        const stubLen = halfW * (1.05 + rn() * 0.25);
        const pOut = pStart.clone().addScaledVector(dirToMiss, -0.14);
        const pMid = pStart.clone().addScaledVector(dirToMiss, stubLen * 0.52).add(new T.Vector3(0, -0.18, -0.05));
        const pEnd = pStart.clone().addScaledVector(dirToMiss, stubLen).add(new T.Vector3(0, 0, -0.10));
        pEnd.y = 0.148; // 波形板截面半高 0.142 => 末端底面贴地，绝无悬空纸片
        const cPts = survRig.side < 0 ? [pOut, pStart, pMid, pEnd] : [pEnd, pMid, pStart, pOut];
        const c3 = new T.CatmullRomCurve3(cPts);
        const geo = _buildWaveBeamAlongCurve(c3, 14,
          u => (survRig.side < 0 ? u : (1 - u)) * 0.18 * survRig.side,
          u => (survRig.side < 0 ? u : (1 - u)) * 0.26
        );
        mesh(geo, railMat, railsG, true, true);
        // 完好端头卷耳帽
        cylinder(railsG, baseSteel, [pOut.x, pOut.y - 0.135, pOut.z + 0.008], [pOut.x, pOut.y + 0.135, pOut.z + 0.008], 0.024, 10);

        // 断裂脱落的另一侧立柱残件平躺在破损法兰后侧地面上 (z = -0.22，零穿模)
        const fpA = new T.Vector3(missRig.sx + missRig.side * 0.06, postR, -0.22);
        const fpB = new T.Vector3(missRig.sx - missRig.side * 0.44, postR, -0.28 + (rn() - 0.5) * 0.14);
        cylinder(fallenDebrisG, baseSteel, [fpA.x, fpA.y, fpA.z], [fpB.x, fpB.y, fpB.z], postR, 10);
        const fpDir = fpB.clone().sub(fpA).normalize();
        _addBrokenPipeCap(fallenDebrisG, baseRust, M.dark, fpA, fpDir.clone().negate(), postR, rn);
        ellipsoid(fallenDebrisG, baseSteel, fpB.x, fpB.y, fpB.z, postR * 1.06, 0.022, postR * 1.06, smoothStone);
        // 悬臂波形板（朝向切线的薄板 OBB）+ 地面脱落立柱胶囊体（零悬空碎片）
        _pushCurveRibbonObbs(gCols, 'beam_cantilever', c3, 0, 1, 0.145, 0.048, 'solid', 4);
        gCols.push(HKP.colliderCapsule('fallen_post_debris', fpA, fpB, postR + 0.008));
      } else if (brokenMid) {
        // 中段撞断成左右两截自然下垂接地波纹板（断口留可穿行豁口，末端触地无悬空）
        const splitU = 0.42 + rn() * 0.16;
        const pSplit = pL.clone().lerp(pR, splitU);
        const pLOut = pL.clone().addScaledVector(extDirL, 0.14);
        const pROut = pR.clone().addScaledVector(extDirR, 0.14);
        const pLEnd = pSplit.clone().add(new T.Vector3(-0.10, 0, -0.20));
        const pREnd = pSplit.clone().add(new T.Vector3( 0.11, 0, -0.15));
        pLEnd.y = 0.148; pREnd.y = 0.148;

        const cL = new T.CatmullRomCurve3([pLOut, pL, pL.clone().lerp(pLEnd, 0.52).add(new T.Vector3(0, -0.05, -0.04)), pLEnd]);
        const cR = new T.CatmullRomCurve3([pREnd, pR.clone().lerp(pREnd, 0.52).add(new T.Vector3(0, -0.05, -0.03)), pR, pROut]);
        mesh(_buildWaveBeamAlongCurve(cL, 12, u => -u * u * 0.20, u => u * u * 0.32), railMat, railsG, true, true);
        mesh(_buildWaveBeamAlongCurve(cR, 12, u => (1 - u) * (1 - u) * 0.18, u => (1 - u) * (1 - u) * 0.30), railMatAlt, railsG, true, true);
        for (const ep of [pLOut, pROut]) {
          cylinder(railsG, baseSteel, [ep.x, ep.y - 0.14, ep.z], [ep.x, ep.y + 0.14, ep.z], 0.036, 10);
        }
        // 中段撞断：左右两截波形板各自按真实切向薄板 OBB 贴合（中段物理断口自动保留可穿行缺口）
        _pushCurveRibbonObbs(gCols, 'beam_break_left', cL, 0, 1, 0.145, 0.048, 'solid', 3);
        _pushCurveRibbonObbs(gCols, 'beam_break_right', cR, 0, 1, 0.145, 0.048, 'solid', 3);
      } else {
        // 连续波形板（严丝合缝穿过左右托架，支持 Tier 1 微弯 / Tier 2 撞凹 / Tier 3 随倒柱弯曲）
        const pLOut = pL.clone().addScaledVector(extDirL, 0.14);
        const pROut = pR.clone().addScaledVector(extDirR, 0.14);
        const hitU = 0.34 + rn() * 0.32;
        const pMid = pL.clone().lerp(pR, hitU);
        if (tier === 1) {
          pMid.z -= 0.02 + rn() * 0.02;
          pMid.y -= 0.008;
        } else if (t2Mode === 0) {
          pMid.z -= 0.11 + rn() * 0.07;
          pMid.y -= 0.03 + rn() * 0.03;
        } else if (uprootedFoot || shearedCollapse) {
          pMid.z -= 0.08 + rn() * 0.06;
          pMid.y = Math.max(0.18, pMid.y - 0.06);
        }
        const c3 = new T.CatmullRomCurve3([pLOut, pL, pMid, pR, pROut]);
        const geo = _buildWaveBeamAlongCurve(c3, 20,
          u => {
            const d = Math.exp(-Math.pow((u - hitU) * 5.2, 2));
            return d * (tier >= 2 ? 0.16 : 0.035);
          },
          u => {
            const d = Math.exp(-Math.pow((u - hitU) * 5.5, 2));
            return d * (t2Mode === 0 ? 0.34 : (tier >= 3 ? 0.26 : 0.0));
          }
        );
        mesh(geo, railMat, railsG, true, true);
        for (const uCap of [0.0, 1.0]) {
          const ep = c3.getPoint(uCap);
          const tan = c3.getTangent(uCap).normalize();
          const sideV = new T.Vector3().crossVectors(tan, new T.Vector3(0, 1, 0));
          if (sideV.lengthSq() < 1e-4) sideV.set(0, 0, 1);
          sideV.normalize();
          if (sideV.z < 0) sideV.negate();
          const upV = new T.Vector3().crossVectors(sideV, tan).normalize();
          if (upV.y < 0) upV.negate();
          const pA = ep.clone().addScaledVector(upV, -0.135);
          const pB = ep.clone().addScaledVector(upV,  0.135);
          if (pA.y < 0.01) { const lift = 0.01 - pA.y; pA.y += lift; pB.y += lift; }
          pA.addScaledVector(sideV, 0.008); pB.addScaledVector(sideV, 0.008);
          cylinder(railsG, baseSteel, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], 0.024, 10);
        }
        // 连续波形板：按真实切向薄板 OBB 分段贴合
        _pushCurveRibbonObbs(gCols, 'beam_main', c3, 0, 1, 0.145, 0.048, 'solid', 4);
      }

      // 路侧橙色反光诱导标（装在完好一侧立柱顶部）
      const delRig = (!rigL.isMissing && !rigL.isSheared && !rigL.isUprooted) ? rigL : ((!rigR.isMissing && !rigR.isSheared && !rigR.isUprooted) ? rigR : null);
      if (delRig && (tier < 3 || rn() > 0.35)) {
        const dp = delRig.topPt.clone();
        const delG = group(railsG, dp.x, dp.y + 0.02, dp.z + 0.02);
        delG.rotation.copy(delRig.euler);
        if (tier >= 2) delG.rotation.z += (rn() - 0.5) * 0.22;
        cylinder(delG, baseSteel, [0, -0.02, 0], [0, 0.06, 0], 0.010, 6);
        const disc = cylinder(delG, refAmberMat, [0, 0.06, 0.010], [0, 0.06, 0.026], 0.032, 12);
        disc.rotation.x = Math.PI * 0.5;
        const delCol = HKP.colliderFromNode(delG, { id: 'post_reflector', kind: 'solid', pad: 0.003 });
        if (delCol) gCols.push(delCol);
      }

    } else {
      // ---------- standard & curvedEnd 双横管人行道护栏 ----------
      const topL = getClamp(rigL, 'topClamp');
      const topR = getClamp(rigR, 'topClamp');
      const midL = getClamp(rigL, 'midClamp');
      const midR = getClamp(rigR, 'midClamp');

      // 工具：根据两条精确 3D 曲线在给定参数 u 处生成严丝合缝的竖向防钻细杆（回缩 4mm 永不戳出顶管！）
      function addVerticalBarsAlongCurves(cTop, cMid, uList, dropChance) {
        let vIdx = 0;
        for (const u of uList) {
          if (tier >= 2 && rn() < dropChance) continue;
          const pT = cTop.getPoint(u);
          const pM = cMid.getPoint(u);
          const spanVec = pT.clone().sub(pM);
          const spanLen = spanVec.length();
          if (spanLen < 0.08) continue;
          const dir = spanVec.divideScalar(spanLen);
          // 上下各向内回缩 4mm，确保细杆严密插进横管内部而不冒头
          const pA = pM.clone().addScaledVector(dir, 0.004);
          const pB = pT.clone().addScaledVector(dir, -0.004);
          cylinder(railsG, tier >= 2 ? baseRust : baseSteel, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], 0.0125, 8);
          gCols.push(HKP.colliderCapsule(`rail_vbar_${vIdx++}`, pA, pB, 0.016));
        }
      }

      // 工具：沿曲线贴合包裹反光环
      function addReflectorRingOnCurve(cTop, u) {
        if (tier >= 2 && rn() < 0.35) return;
        const uA = clamp(u - 0.04, 0.04, 0.96);
        const uB = clamp(u + 0.04, 0.04, 0.96);
        const pA = cTop.getPoint(uA);
        const pB = cTop.getPoint(uB);
        cylinder(railsG, reflectorMat, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], 0.0295, 10);
      }

      if (cantileverRemnant) {
        // Tier 3 Mode 3: 缺失侧立柱折断倒地，存活侧横管受重力大幅弯垂至下管断端着地（不再悬空僵直！）
        const survRig = rigL.isMissing ? rigR : rigL;
        const missRig = rigL.isMissing ? rigL : rigR;
        const sTop = survRig.topClamp.clone();
        const sMid = survRig.midClamp.clone();
        const dirX = -survRig.side;
        const stubLen = halfW * (1.28 + rn() * 0.28);
        const bendZ = (rn() < 0.5 ? 1 : -1) * (0.08 + rn() * 0.12);

        // 上下横管随缺失立柱侧自然弯垂并末端触地（钢管半径 0.027/0.021 -> 中心 y≈0.032/0.024）
        const mEnd = new T.Vector3(sMid.x + dirX * stubLen, 0.024, bendZ);
        const tEnd = new T.Vector3(sTop.x + dirX * (stubLen * 0.96), 0.034, bendZ * 1.15);
        const cTop = new T.CatmullRomCurve3([sTop, sTop.clone().lerp(tEnd, 0.48).add(new T.Vector3(0, -0.04, bendZ * 0.25)), tEnd]);
        const cMid = new T.CatmullRomCurve3([sMid, sMid.clone().lerp(mEnd, 0.48).add(new T.Vector3(0, -0.02, bendZ * 0.20)), mEnd]);

        mesh(new T.TubeGeometry(cTop, 14, 0.027, 8, false), railMat, railsG, true, true);
        mesh(new T.TubeGeometry(cMid, 14, 0.021, 8, false), railMat, railsG, true, true);
        _addBrokenPipeCap(railsG, baseRust, M.dark, tEnd, cTop.getTangent(1), 0.027, rn);
        _addBrokenPipeCap(railsG, baseRust, M.dark, mEnd, cMid.getTangent(1), 0.021, rn);
        addReflectorRingOnCurve(cTop, 0.32);
        addVerticalBarsAlongCurves(cTop, cMid, [0.38, 0.68], 0.20);

        // 断裂脱落的另一侧立柱残件平躺在破损法兰旁地面上（y = postR），交代去向
        const dzFall = (bendZ > 0 ? -1 : 1) * (0.20 + rn() * 0.12);
        const fpA = new T.Vector3(missRig.sx - dirX * 0.05, postR, dzFall);
        const fpB = new T.Vector3(missRig.sx + dirX * 0.42, postR, dzFall + (rn() - 0.5) * 0.26);
        cylinder(fallenDebrisG, railMatAlt, [fpA.x, fpA.y, fpA.z], [fpB.x, fpB.y, fpB.z], postR, 10);
        const fpDir = fpB.clone().sub(fpA).normalize();
        _addBrokenPipeCap(fallenDebrisG, baseRust, M.dark, fpA, fpDir.clone().negate(), postR, rn);
        ellipsoid(fallenDebrisG, railMatAlt, fpB.x, fpB.y, fpB.z, postR * 1.06, 0.022, postR * 1.06, smoothStone);

        // 断柱悬臂：上下横管沿真实弯垂样条生成紧贴 3D 胶囊体 + 地面脱落立柱残件必包胶囊体！（彻底修复截图 1）
        _pushCurveCapsules(gCols, 'rail_cantilever_top', cTop, 0, 1, 0.030, 'solid', 4);
        _pushCurveCapsules(gCols, 'rail_cantilever_mid', cMid, 0, 1, 0.024, 'solid', 4);
        gCols.push(HKP.colliderCapsule('fallen_post_debris', fpA, fpB, postR + 0.008));

      } else if (brokenMid) {
        // Tier 3 Mode 0: 中段撞断张口（左右两段死锁在各自立柱抱箍，断口带空心暗孔与金属翻边）
        const splitU = 0.40 + rn() * 0.20;
        const midTopBase = topL.clone().lerp(topR, splitU);
        const midMidBase = midL.clone().lerp(midR, splitU);
        const hitDirZ = rn() < 0.5 ? -1 : 1;

        // 断口中段落向地面形成自然下垂断口（端头触地，绝不悬空乱翘）
        const tLEnd = midTopBase.clone().add(new T.Vector3(-0.06, 0, hitDirZ * (0.10 + rn() * 0.04)));
        const tREnd = midTopBase.clone().add(new T.Vector3( 0.07, 0, hitDirZ * (0.08 + rn() * 0.04)));
        const mLEnd = midMidBase.clone().add(new T.Vector3(-0.07, 0, hitDirZ * (0.08 + rn() * 0.04)));
        const mREnd = midMidBase.clone().add(new T.Vector3( 0.08, 0, hitDirZ * (0.06 + rn() * 0.03)));
        tLEnd.y = 0.034; tREnd.y = 0.034; mLEnd.y = 0.024; mREnd.y = 0.024;

        const cTopL = new T.CatmullRomCurve3([topL, topL.clone().lerp(tLEnd, 0.52).add(new T.Vector3(0, -0.05, hitDirZ * 0.02)), tLEnd]);
        const cTopR = new T.CatmullRomCurve3([topR, topR.clone().lerp(tREnd, 0.52).add(new T.Vector3(0, -0.05, hitDirZ * 0.02)), tREnd]);
        const cMidL = new T.CatmullRomCurve3([midL, midL.clone().lerp(mLEnd, 0.52).add(new T.Vector3(0, -0.025, hitDirZ * 0.015)), mLEnd]);
        const cMidR = new T.CatmullRomCurve3([midR, midR.clone().lerp(mREnd, 0.52).add(new T.Vector3(0, -0.025, hitDirZ * 0.015)), mREnd]);

        mesh(new T.TubeGeometry(cTopL, 12, 0.027, 8, false), railMat, railsG, true, true);
        mesh(new T.TubeGeometry(cTopR, 12, 0.027, 8, false), railMatAlt, railsG, true, true);
        mesh(new T.TubeGeometry(cMidL, 10, 0.021, 8, false), railMat, railsG, true, true);
        mesh(new T.TubeGeometry(cMidR, 10, 0.021, 8, false), railMatAlt, railsG, true, true);

        _addBrokenPipeCap(railsG, baseRust, M.dark, tLEnd, cTopL.getTangent(1), 0.027, rn);
        _addBrokenPipeCap(railsG, baseRust, M.dark, tREnd, cTopR.getTangent(1), 0.027, rn);
        _addBrokenPipeCap(railsG, baseRust, M.dark, mLEnd, cMidL.getTangent(1), 0.021, rn);
        _addBrokenPipeCap(railsG, baseRust, M.dark, mREnd, cMidR.getTangent(1), 0.021, rn);

        addReflectorRingOnCurve(cTopL, 0.45);
        addVerticalBarsAlongCurves(cTopL, cMidL, [0.55], 0.15);
        addVerticalBarsAlongCurves(cTopR, cMidR, [0.52], 0.25);

        // 中段撞断：左右断杆按真实样条生成紧贴 3D 胶囊体，中段断口自然保持畅通缺口
        _pushCurveCapsules(gCols, 'rail_break_top_left', cTopL, 0, 1, 0.030, 'solid', 3);
        _pushCurveCapsules(gCols, 'rail_break_top_right', cTopR, 0, 1, 0.030, 'solid', 3);
        _pushCurveCapsules(gCols, 'rail_break_mid_left', cMidL, 0, 1, 0.024, 'solid', 3);
        _pushCurveCapsules(gCols, 'rail_break_mid_right', cMidR, 0, 1, 0.024, 'solid', 3);

      } else {
        // 连续双横管（Tier 0/1 笔直或微弯，Tier 2 撞凹/歪柱，Tier 3 拔起倾倒/剪断半塌）
        const hitU = 0.36 + rn() * 0.28;
        const midTop = topL.clone().lerp(topR, hitU);
        const midMid = midL.clone().lerp(midR, hitU);

        if (tier === 1) {
          const dz = (rn() - 0.5) * 0.035;
          midTop.z += dz; midTop.y -= 0.008;
          midMid.z += dz * 0.65; midMid.y -= 0.005;
        } else if (t2Mode === 0) {
          // 中段受撞凹陷
          const hitDir = rn() < 0.5 ? -1 : 1;
          const dent = 0.11 + rn() * 0.07;
          const sag = 0.03 + rn() * 0.03;
          midTop.z += hitDir * dent; midTop.y -= sag;
          midMid.z += hitDir * dent * 0.72; midMid.y -= sag * 0.65;
        } else if (uprootedFoot || t2Mode === 1) {
          // 随歪斜/拔起立柱自然拉弯
          const pullZ = (rn() - 0.5) * 0.06;
          midTop.z += pullZ; midTop.y -= 0.025;
          midMid.z += pullZ * 0.7; midMid.y -= 0.015;
        } else if (shearedCollapse) {
          // 一端锁在好柱，另一端随剪断倒柱向下折弯贴地（确保中段不下穿 y=0.04）
          midTop.y = Math.max(0.16, midTop.y - 0.06);
          midMid.y = Math.max(0.06, midMid.y - 0.04);
        }

        const cTop = new T.CatmullRomCurve3([topL, midTop, topR]);
        const cMid = new T.CatmullRomCurve3([midL, midMid, midR]);

        mesh(new T.TubeGeometry(cTop, 16, 0.027, 8, false), railMat, railsG, true, true);
        mesh(new T.TubeGeometry(cMid, 16, 0.021, 8, false), railMat, railsG, true, true);

        addReflectorRingOnCurve(cTop, 0.24);
        addReflectorRingOnCurve(cTop, 0.76);
        addVerticalBarsAlongCurves(cTop, cMid, [0.27, 0.50, 0.73], tier === 3 ? 0.35 : (tier === 2 ? 0.20 : 0));

        // 连续双横管：沿真实样条生成紧贴 3D 胶囊体
        _pushCurveCapsules(gCols, 'rail_top', cTop, 0, 1, 0.030, 'solid', 4);
        _pushCurveCapsules(gCols, 'rail_mid', cMid, 0, 1, 0.024, 'solid', 4);
      }

      // curvedEnd / linkedEnd 专属 90° 平滑圆弧弯管收口（严格从右柱 topR/midR 出发落入端头混凝土墩！）
      if (hasCurvedEnd && !rigR.isMissing && !rigR.isSheared) {
        const endX = halfW + 0.22;
        const endTop = topR.clone();
        const endMid = midR.clone();
        const cArc = new T.CatmullRomCurve3([
          endTop,
          new T.Vector3(endTop.x + 0.14, endTop.y - 0.015, endTop.z),
          new T.Vector3(endX, Math.max(0.28, endTop.y - 0.16), endTop.z * 0.5),
          new T.Vector3(endX, 0.08, 0),
        ]);
        mesh(new T.TubeGeometry(cArc, 14, 0.027, 10, false), railMat, railsG, true, true);
        // 中横杆平滑接入弯管立段
        const arcMidPt = cArc.getPoint(0.68);
        cylinder(railsG, railMat, [endMid.x, endMid.y, endMid.z], [arcMidPt.x, arcMidPt.y, arcMidPt.z], 0.021, 8);
        // 弯管立段反光环
        const rA = cArc.getPoint(0.62);
        const rB = cArc.getPoint(0.78);
        cylinder(railsG, reflectorMat, [rA.x, rA.y, rA.z], [rB.x, rB.y, rB.z], 0.0295, 10);
        // 90° 弯管收口：沿真实圆弧生成 3D 胶囊体
        _pushCurveCapsules(gCols, 'rail_curved_end_arc', cArc, 0, 1, 0.030, 'solid', 4);
      }
    }

    parts.rails = railsG;
    if (fallenDebrisG.children.length > 0) parts.fallenDebris = fallenDebrisG;
    else { root.remove(fallenDebrisG); delete parts.fallenDebris; }
    // 显式精雕碰撞体（三变体 × 全部损毁态）：立柱/断桩 + 真实横杆样条分段，缺口与倾倒严格按当前姿态
    root.userData.colliders = gCols;
    return HKP.finalizeProp(root, parts, 'street_municipal/guardrail', seed, weathering);
  }

  // 2) 昭和木钢户外长椅（逐板铰链断裂 + 真实锯齿木口 + 翻倒精确接地：0 悬空 / 0 假绿豆）
  function buildParkBench(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 202;
    const tier = HKP.getWearTier(opts.weathering != null ? opts.weathering : 0.38);
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const rawVar = opts.variant || 'classicIron';
    const variant = (rawVar === 'default' || rawVar === 'decayed') ? 'classicIron' : rawVar;
    const length = opts.length || 1.58;
    const rn = HKP.makeRng(seed + 31);

    // Tier 3 三大物理落地母型：
    // 0: 座面砸断下垂（双腿稳立 + 锯齿断板绕螺栓下垂 + 地面真实断板）
    // 1: 腐朽空架残骸（大部分木板脱落露空螺栓桩 + 椅下错落叠放断板）
    // 2: 整椅向后/侧翻倒塌毁（经 Box3 精确贴地 y=0 + 缺失/折断木板）
    // 支持 AI 显式指定 damageMode，也支持 auto 按 seed 程序化随机
    const reqMode = opts.damageMode || 'auto';
    let crashMode = -1;
    let forceLooseT2 = false;
    if (reqMode === 'looseSlats') forceLooseT2 = true;
    else if (reqMode === 'snappedCenter') crashMode = 0;
    else if (reqMode === 'strippedRuin') crashMode = 1;
    else if (reqMode === 'overturned' || reqMode === 'crackedPier') crashMode = 2;
    else if (reqMode === 'auto') crashMode = tier === 3 ? Math.floor(rn() * 3) : -1;

    const isConcreteOverturnSub = (variant === 'concreteBase' && crashMode === 2);
    const dmgSide = opts.dmgSide != null ? (opts.dmgSide < 0 ? -1 : 1) : (rn() < 0.5 ? -1 : 1);

    // 木材色板随 4 态自然灰化
    const woodPool = [0x9e7149, 0x865938, 0xb08658];
    const wBaseCol = new T.Color(woodPool[Math.floor(rn() * woodPool.length)]).lerp(new T.Color(0x746d62), tier * 0.22);
    const wAltCol = wBaseCol.clone().multiplyScalar(0.84);
    const wRotCol = wBaseCol.clone().lerp(new T.Color(0x4b443c), 0.55);
    const woodMat = opts.woodMat || HKP.makeWeatheredMat(wBaseCol.getHex(), { seed, weathering, style: 'wood' });
    const woodAlt = opts.woodAlt || HKP.makeWeatheredMat(wAltCol.getHex(), { seed: seed + 11, weathering, style: 'wood' });
    const woodRot = HKP.makeWeatheredMat(wRotCol.getHex(), { seed: seed + 29, weathering: Math.min(1, weathering + 0.2), style: 'wood' });
    const ironHex = tier >= 2 ? 0x52423a : 0x384140;
    const ironMat = opts.ironMat || HKP.makeWeatheredMat(ironHex, { seed: seed + 5, weathering, style: 'metal' });
    const rustMat = HKP.makeWeatheredMat(0x7b442a, { seed: seed + 17, weathering: Math.min(1, weathering + 0.2), style: 'metal' });
    const concMat = HKP.makeWeatheredMat(0x9b9d95, { seed: seed + 23, weathering, style: 'concrete' });
    const boltMat = tier >= 2 ? rustMat : M.steel;

    const root = HKP.createPropRoot(parent, opts, `昭和长椅_${variant}_T${tier}`, 'street_municipal/parkBench');
    const bodyG = group(root, 0, 0, 0, 'bench_body');
    const groundDebrisG = group(root, 0, 0, 0, 'bench_groundPlanks');

    const halfSpan = length * 0.39;
    const overhang = length * 0.5 - halfSpan; // 木板伸出椅腿外侧的悬挑长度

    const fallenPlankMeshes = [];
    const concreteArmMeshes = [];
    const concreteChunkNodes = [];

    // 工具：在地面精准放置一块真实锯齿断板（无穿模，可堆叠到指定高度 baseY，同时登记真实节点 OBB 碰撞！）
    function dropFallenPlank(px, pz, plankLen, plankW, rotY, mat, breakSide = 'both', baseY = 0) {
      const pg = group(groundDebrisG, px, 0, pz);
      const geo = _buildSplinteredPlankGeo(plankLen, 0.032, plankW, breakSide, rn);
      const pm = mesh(geo, mat, pg, true, true);
      pm.rotation.y = rotY;
      HKP.snapToGround(pg, baseY);
      fallenPlankMeshes.push(pm);
      return pg;
    }

    // ==================== 椅腿构建 ====================
    function makeIronLeg(lx, label) {
      const lg = group(bodyG, lx, 0, 0, label);
      const isBackless = variant === 'backless';
      const sh = new T.Shape();
      if (isBackless) {
        sh.moveTo(-0.22, 0.00);
        sh.lineTo( 0.22, 0.00);
        sh.lineTo( 0.19, 0.42);
        sh.lineTo(-0.19, 0.42);
        sh.closePath();
        const hole = new T.Path();
        hole.moveTo(-0.14, 0.08);
        hole.lineTo( 0.14, 0.08);
        hole.lineTo( 0.12, 0.34);
        hole.lineTo(-0.12, 0.34);
        hole.closePath();
        sh.holes.push(hole);
      } else {
        sh.moveTo( 0.24, 0.00);
        sh.lineTo( 0.16, 0.00);
        sh.quadraticCurveTo(0.14, 0.20, 0.16, 0.38);
        sh.lineTo(-0.14, 0.38);
        sh.quadraticCurveTo(-0.16, 0.20, -0.17, 0.00);
        sh.lineTo(-0.25, 0.00);
        sh.quadraticCurveTo(-0.22, 0.24, -0.21, 0.44);
        sh.lineTo(-0.29, 0.84);
        sh.lineTo(-0.23, 0.85);
        sh.lineTo(-0.16, 0.46);
        sh.lineTo( 0.21, 0.45);
        sh.quadraticCurveTo(0.24, 0.22, 0.24, 0.00);
        sh.closePath();
      }
      const extGeo = new T.ExtrudeGeometry(sh, { depth: 0.044, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 });
      extGeo.translate(0, 0.005, -0.022);
      extGeo.rotateY(-Math.PI * 0.5);
      mesh(extGeo, ironMat, lg, true, true);

      if (!isBackless) {
        curve(lg, tier >= 2 ? rustMat : ironMat, [
          [0, 0.44,  0.19],
          [0, 0.58,  0.21],
          [0, 0.61,  0.04],
          [0, 0.59, -0.17],
        ], 0.017, 10, 8);
      }
      for (const fz of [-0.20, 0.20]) {
        box(lg, ironMat, 0, 0.010, fz, 0.085, 0.020, 0.095, true);
        cylinder(lg, boltMat, [0, 0.018, fz], [0, 0.032, fz], 0.007, 6);
      }
      return lg;
    }

    function makeConcreteLeg(lx, isChipped, label) {
      const lg = group(bodyG, lx, 0, 0, label);
      const sh = new T.Shape();
      sh.moveTo(-0.26, 0.00);
      sh.lineTo( 0.24, 0.00);
      if (isChipped) {
        // Tier 3 混凝土脚前缘崩角缺口
        sh.lineTo( 0.22, 0.26);
        sh.lineTo( 0.14, 0.34);
        sh.lineTo( 0.16, 0.42);
      } else {
        sh.lineTo( 0.20, 0.42);
      }
      sh.lineTo(-0.20, 0.42);
      sh.closePath();
      const geo = new T.ExtrudeGeometry(sh, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010, bevelSegments: 2 });
      geo.translate(0, 0.010, -0.055);
      geo.rotateY(Math.PI * 0.5);
      mesh(geo, concMat, lg, true, true);
      if (isChipped) {
        // 崩角处露出一小段锈钢筋
        curve(lg, rustMat, [[0, 0.31, -0.16], [0.02, 0.35, -0.22]], 0.005, 4, 5);
      }
      const arm = box(lg, tier >= 2 ? rustMat : ironMat, 0, 0.62, -0.22, 0.042, 0.46, 0.038, true);
      arm.rotation.x = isChipped && isConcreteOverturnSub ? -0.48 : -0.20;
      concreteArmMeshes.push(arm);
      if (isChipped && isConcreteOverturnSub) {
        arm.position.z = -0.27;
        arm.position.y = 0.59;
        // 崩裂水泥脚旁贴地掉落 2 块混凝土碎块
        for (let c = 0; c < 2; c++) {
          const cg = group(lg, (rn() - 0.5) * 0.16, 0, 0.24 + c * 0.09);
          const cGeo = new T.DodecahedronGeometry(0.032 + rn() * 0.018, 0);
          mesh(cGeo, concMat, cg, true, true);
          HKP.snapToGround(cg, 0);
          concreteChunkNodes.push(cg);
        }
      }
      return lg;
    }

    const chipL = (variant === 'concreteBase' && tier === 3 && dmgSide < 0);
    const chipR = (variant === 'concreteBase' && tier === 3 && dmgSide > 0);
    const legsL = variant === 'concreteBase' ? makeConcreteLeg(-halfSpan, chipL, 'bench_legsL') : makeIronLeg(-halfSpan, 'bench_legsL');
    const legsR = variant === 'concreteBase' ? makeConcreteLeg( halfSpan, chipR, 'bench_legsR') : makeIronLeg( halfSpan, 'bench_legsR');

    if (variant !== 'concreteBase') {
      cylinder(legsL, ironMat, [0, 0.36, 0], [halfSpan * 2, 0.36, 0], 0.014, 6);
    }

    // ==================== 座板构建（严格按螺栓铰链损毁） ====================
    const seatG = group(bodyG, 0, 0, 0, 'bench_seatSlats');
    const seatCount = variant === 'concreteBase' ? 3 : 4;
    // 显式碰撞采集（v3.2）：直接登记每一块真实存在的座板/靠背板 Mesh（含歪斜、砸断下垂、残桩），
    // 通过 HKP.colliderFromNode 生成 100% 贴合真实角度的旋转 OBB，彻底消除膨胀方块与漏包掉落木板！
    const seatMeshes = [];
    const backMeshes = [];

    // 为每根座板分配状态：'intact' | 'liftedOneEnd' | 'snappedCenter' | 'missing' | 'stubOneSide'
    const seatStates = new Array(seatCount).fill('intact');
    if (forceLooseT2 || (reqMode === 'auto' && tier === 2)) {
      const liftIdx = Math.floor(rn() * seatCount);
      seatStates[liftIdx] = 'liftedOneEnd';
      if (rn() < 0.45) {
        const missIdx = (liftIdx + 1 + Math.floor(rn() * (seatCount - 1))) % seatCount;
        seatStates[missIdx] = 'missing';
      }
    } else if (crashMode === 0) {
      // 座面砸断下垂：中间 1~2 根从中间折断下垂
      const b0 = seatCount > 2 ? 1 : 0;
      seatStates[b0] = 'snappedCenter';
      if (seatCount >= 4 && rn() < 0.65) seatStates[b0 + 1] = 'snappedCenter';
      if (rn() < 0.45) seatStates[0] = 'liftedOneEnd';
    } else if (crashMode === 1) {
      // 腐朽空架残骸：多数脱落，仅留 1 根单端翘起 + 1 根残桩
      for (let i = 0; i < seatCount; i++) seatStates[i] = 'missing';
      const keepA = Math.floor(rn() * seatCount);
      const keepB = (keepA + 1 + Math.floor(rn() * (seatCount - 1))) % seatCount;
      seatStates[keepA] = 'liftedOneEnd';
      seatStates[keepB] = 'stubOneSide';
    } else if (crashMode === 2) {
      // 整椅翻倒：1 根折断 + 1 根缺失
      const bIdx = Math.floor(rn() * seatCount);
      seatStates[bIdx] = 'snappedCenter';
      seatStates[(bIdx + 2) % seatCount] = 'missing';
    }

    for (let i = 0; i < seatCount; i++) {
      const t = seatCount > 1 ? (i / (seatCount - 1) - 0.5) : 0;
      const sz = t * 0.33;
      const sy = 0.435 + (t > 0 ? 0.008 : 0);
      const sw = variant === 'concreteBase' ? 0.105 : 0.084;
      const smat = (tier >= 2 && rn() < 0.30) ? woodRot : (i % 2 === 1 ? woodAlt : woodMat);
      const st = seatStates[i];

      if (st === 'missing') {
        // 裸露左右两颗空置生锈螺栓桩
        for (const bx of [-halfSpan, halfSpan]) {
          cylinder(seatG, rustMat, [bx, sy - 0.015, sz], [bx, sy + 0.024, sz], 0.0075, 6);
        }
        continue;
      }

      if (st === 'snappedCenter') {
        // 中段锯齿劈裂，左右断板分别以两侧椅腿螺栓为铰链向下耷拉（严控最低点不穿地）
        const splitX = (rn() - 0.5) * 0.22;
        const leftLen = Math.max(0.32, (halfSpan + overhang) + splitX - 0.02);
        const rightLen = Math.max(0.32, (halfSpan + overhang) - splitX - 0.02);

        // 左半截绕 (-halfSpan, sy, sz) 向下铰转
        const pivL = group(seatG, -halfSpan, sy, sz);
        const gL = _buildSplinteredPlankGeo(leftLen, 0.034, sw, 'right', rn);
        const mL = mesh(gL, smat, pivL, true, true);
        mL.position.x = leftLen * 0.5 - overhang;
        const maxAngL = Math.min(0.46, Math.asin(Math.min(0.85, (sy - 0.08) / Math.max(0.25, leftLen - overhang))));
        pivL.rotation.z = -(0.28 + rn() * Math.max(0.05, maxAngL - 0.28));
        cylinder(seatG, boltMat, [-halfSpan, sy + 0.010, sz], [-halfSpan, sy + 0.022, sz], 0.008, 6);

        // 右半截绕 (+halfSpan, sy, sz) 向下铰转
        const pivR = group(seatG, halfSpan, sy, sz);
        const gR = _buildSplinteredPlankGeo(rightLen, 0.034, sw, 'left', rn);
        const mR = mesh(gR, woodAlt, pivR, true, true);
        mR.position.x = -(rightLen * 0.5 - overhang);
        const maxAngR = Math.min(0.46, Math.asin(Math.min(0.85, (sy - 0.08) / Math.max(0.25, rightLen - overhang))));
        pivR.rotation.z = (0.24 + rn() * Math.max(0.05, maxAngR - 0.24));
        cylinder(seatG, boltMat, [halfSpan, sy + 0.010, sz], [halfSpan, sy + 0.022, sz], 0.008, 6);
        // 中段砸断：左右断板直接按各自旋转 Mesh 生成紧贴 OBB，中央裂口保留真实空洞
        seatMeshes.push(mL, mR);
        continue;
      }

      if (st === 'liftedOneEnd') {
        // 单端脱钉翘起：另一端牢牢锁死在椅腿螺栓上，绝不整体悬空飘移
        const boltedSide = rn() < 0.5 ? -1 : 1;
        const pivX = boltedSide * halfSpan;
        const piv = group(seatG, pivX, sy, sz);
        const sl = rounded(piv, smat, -pivX, 0, 0, length, 0.035, sw, 0.007);
        piv.rotation.z = -boltedSide * (0.055 + rn() * 0.045);
        piv.rotation.y = (rn() - 0.5) * 0.05;
        // 锁死端螺栓仍在板顶，松脱端椅腿露出空螺栓桩
        cylinder(piv, boltMat, [0, 0.014, 0], [0, 0.024, 0], 0.008, 6);
        cylinder(seatG, rustMat, [-pivX, sy - 0.015, sz], [-pivX, sy + 0.022, sz], 0.0075, 6);
        seatMeshes.push(sl);
        continue;
      }

      if (st === 'stubOneSide') {
        // 单侧残留半截锯齿断木，另一侧椅腿露空螺栓桩
        const side = rn() < 0.5 ? -1 : 1;
        const stubLen = 0.42 + rn() * 0.28;
        const piv = group(seatG, side * halfSpan, sy, sz);
        const gS = _buildSplinteredPlankGeo(stubLen, 0.034, sw, side < 0 ? 'right' : 'left', rn);
        const mS = mesh(gS, smat, piv, true, true);
        mS.position.x = -side * (stubLen * 0.5 - overhang);
        piv.rotation.z = side * (0.06 + rn() * 0.08);
        cylinder(piv, boltMat, [0, 0.012, 0], [0, 0.022, 0], 0.008, 6);
        cylinder(seatG, rustMat, [-side * halfSpan, sy - 0.015, sz], [-side * halfSpan, sy + 0.022, sz], 0.0075, 6);
        seatMeshes.push(mS);
        continue;
      }

      // 完好（或 Tier 1 轻微自然翘曲）
      const sl = rounded(seatG, smat, 0, sy, sz, length, 0.036, sw, 0.008);
      if (tier >= 1 && rn() < 0.45) {
        sl.rotation.x = (rn() - 0.5) * 0.025;
      }
      for (const bx of [-halfSpan, halfSpan]) {
        cylinder(seatG, boltMat, [bx, sy + 0.014, sz], [bx, sy + 0.022, sz], 0.008, 6);
      }
      seatMeshes.push(sl);
    }

    // ==================== 靠背木板构建 ====================
    const backG = group(bodyG, 0, 0, 0, 'bench_backSlats');
    if (variant !== 'backless') {
      const backCount = variant === 'concreteBase' ? 2 : 3;
      const backStates = new Array(backCount).fill('intact');
      if ((forceLooseT2 || (reqMode === 'auto' && tier === 2)) && rn() < 0.70) {
        backStates[Math.floor(rn() * backCount)] = 'liftedOneEnd';
      } else if (crashMode === 0) {
        backStates[backCount - 1] = 'missing';
        if (backCount >= 3 && rn() < 0.6) backStates[0] = 'liftedOneEnd';
      } else if (crashMode === 1) {
        for (let i = 0; i < backCount; i++) backStates[i] = 'missing';
        backStates[Math.floor(rn() * backCount)] = 'stubOneSide';
      } else if (crashMode === 2) {
        backStates[Math.floor(rn() * backCount)] = 'missing';
      }

      for (let i = 0; i < backCount; i++) {
        const by = 0.58 + i * (backCount === 2 ? 0.16 : 0.115);
        const bz = -0.195 - i * (backCount === 2 ? 0.032 : 0.023);
        const bh = backCount === 2 ? 0.115 : 0.088;
        const bmat = (tier >= 2 && rn() < 0.30) ? woodRot : (i % 2 === 0 ? woodMat : woodAlt);
        const st = backStates[i];

        if (st === 'missing') {
          for (const bx of [-halfSpan, halfSpan]) {
            const bStub = cylinder(backG, rustMat, [bx, by, bz - 0.008], [bx, by, bz + 0.024], 0.007, 6);
            bStub.rotation.x = Math.PI * 0.5 - 0.20;
          }
          continue;
        }

        if (st === 'liftedOneEnd') {
          // 靠背单端脱钉下垂：以仍拧紧的一侧椅背臂螺栓为铰链自然垂落
          const boltedSide = rn() < 0.5 ? -1 : 1;
          const pivX = boltedSide * halfSpan;
          const piv = group(backG, pivX, by, bz);
          piv.rotation.x = -0.20;
          piv.rotation.z = boltedSide * (0.14 + rn() * 0.12);
          const bSl = rounded(piv, bmat, -pivX, 0, 0, length, bh, 0.032, 0.007);
          const bBolt = cylinder(piv, boltMat, [0, 0, 0.012], [0, 0, 0.022], 0.0075, 6);
          bBolt.rotation.x = Math.PI * 0.5;
          const emptyBolt = cylinder(backG, rustMat, [-pivX, by, bz - 0.008], [-pivX, by, bz + 0.022], 0.007, 6);
          emptyBolt.rotation.x = Math.PI * 0.5 - 0.20;
          backMeshes.push(bSl);
          continue;
        }

        if (st === 'stubOneSide') {
          const side = rn() < 0.5 ? -1 : 1;
          const stubLen = 0.45 + rn() * 0.26;
          const piv = group(backG, side * halfSpan, by, bz);
          piv.rotation.x = -0.20;
          piv.rotation.z = side * (0.08 + rn() * 0.08);
          const gS = _buildSplinteredPlankGeo(stubLen, 0.030, bh, side < 0 ? 'right' : 'left', rn);
          gS.rotateX(Math.PI * 0.5);
          const mS = mesh(gS, bmat, piv, true, true);
          mS.position.x = -side * (stubLen * 0.5 - overhang);
          const emptyBolt = cylinder(backG, rustMat, [-side * halfSpan, by, bz - 0.008], [-side * halfSpan, by, bz + 0.022], 0.007, 6);
          emptyBolt.rotation.x = Math.PI * 0.5 - 0.20;
          backMeshes.push(mS);
          continue;
        }

        const sl = rounded(backG, bmat, 0, by, bz, length, bh, 0.032, 0.008);
        sl.rotation.x = -0.20;
        for (const bx of [-halfSpan, halfSpan]) {
          const bBolt = cylinder(backG, boltMat, [bx, by, bz + 0.012], [bx, by, bz + 0.020], 0.0075, 6);
          bBolt.rotation.x = Math.PI * 0.5 - 0.20;
        }
        backMeshes.push(sl);
      }
    }

    // ==================== Tier 3 地面真实掉落木板 & 整椅翻倒精确接地 ====================
    if (crashMode === 0) {
      // 座面砸断下方平躺 1~2 根锯齿断板
      dropFallenPlank((rn() - 0.5) * 0.28, 0.16 + rn() * 0.14, 0.62 + rn() * 0.26, 0.088, (rn() - 0.5) * 0.55, woodRot, 'both', 0);
      if (rn() < 0.65) {
        dropFallenPlank((rn() - 0.5) * 0.35, -0.14 - rn() * 0.12, 0.52 + rn() * 0.22, 0.084, (rn() - 0.5) * 0.65, woodAlt, 'right', 0);
      }
    } else if (crashMode === 1) {
      // 空架残骸下方错落叠放 3 根断裂木板（下层 y=0，上层叠放 y=0.033，0 穿模）
      dropFallenPlank(-0.18 + rn() * 0.16, 0.08 + rn() * 0.10, 0.78 + rn() * 0.26, 0.088, 0.18 + (rn() - 0.5) * 0.25, woodMat, 'right', 0);
      dropFallenPlank( 0.20 + rn() * 0.16, -0.06 + rn() * 0.12, 0.68 + rn() * 0.24, 0.086, -0.22 + (rn() - 0.5) * 0.25, woodRot, 'left', 0);
      dropFallenPlank((rn() - 0.5) * 0.22, 0.04 + rn() * 0.08, 0.58 + rn() * 0.20, 0.084, 0.72 + (rn() - 0.5) * 0.40, woodAlt, 'both', 0.033);
    } else if (crashMode === 2) {
      if (isConcreteOverturnSub) {
        // 水泥墩款绝不翻倒：重型墩子稳稳扎地，下方平躺 2 根砸断的木板
        dropFallenPlank((rn() - 0.5) * 0.25, 0.22 + rn() * 0.12, 0.76 + rn() * 0.22, 0.100, (rn() - 0.5) * 0.45, woodRot, 'both', 0);
        dropFallenPlank((rn() - 0.5) * 0.30, -0.34 - rn() * 0.10, 0.64 + rn() * 0.20, 0.105, (rn() - 0.5) * 0.55, woodAlt, 'right', 0);
      } else {
        // 轻型铸铁脚款精确解算双点着地平衡角：
        // classicIron 后脚底 (y=0, z=-0.25) 与靠背顶沿 (y=0.85, z=-0.29) 连线倾角 atan2(0.85, 0.04) ≈ 1.524 rad，
        // 绕 X 轴向后旋转 -1.524 rad 时后脚掌与靠背顶沿【同时】稳稳压在 y=0 地面，绝无悬空！
        if (variant === 'backless') {
          // 无靠背款椅脚是梯形（底宽半宽 0.22，顶宽半宽 0.19，高 0.42），补齐梯形斜边角并精确按顶点贴地
          const sideSign = rn() < 0.5 ? 1 : -1;
          bodyG.rotation.x = sideSign * (Math.PI * 0.5 + Math.atan2(0.03, 0.42));
        } else {
          // 铸铁靠背款：自动搜索精确平衡倾角，使后脚掌区(z<0)与靠背顶区(z>0)同时压平在 y=0！
          let bestA = -1.52, bestErr = Infinity;
          for (let k = 0; k <= 24; k++) {
            const a = -1.42 - (k / 24) * 0.22;
            bodyG.rotation.x = a;
            bodyG.updateMatrixWorld(true);
            let minNeg = Infinity, minPos = Infinity;
            bodyG.traverse(ch => {
              if (ch.isMesh && ch.geometry && ch.geometry.attributes.position) {
                const p = ch.geometry.attributes.position;
                const e = ch.matrixWorld.elements;
                for (let i = 0; i < p.count; i++) {
                  const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
                  const wy = e[1]*x + e[5]*y + e[9]*z + e[13];
                  const wz = e[2]*x + e[6]*y + e[10]*z + e[14];
                  if (wz < -0.10 && wy < minNeg) minNeg = wy;
                  if (wz >  0.10 && wy < minPos) minPos = wy;
                }
              }
            });
            const err = Math.abs(minNeg - minPos);
            if (err < bestErr) { bestErr = err; bestA = a; }
          }
          bodyG.rotation.x = bestA;
        }
        bodyG.rotation.order = 'YXZ';
        bodyG.rotation.y = (rn() - 0.5) * 0.18;
        HKP.snapToGround(bodyG, 0);
        // 翻倒椅旁平躺 1 根摔落的断板
        dropFallenPlank((rn() - 0.5) * 0.30, 0.46 + rn() * 0.12, 0.72 + rn() * 0.26, 0.088, (rn() - 0.5) * 0.48, woodRot, 'both', 0);
      }
    }

    const hasDebris = groundDebrisG.children.length > 0;
    if (!hasDebris) root.remove(groundDebrisG);
    const bParts = { legsL, legsR, seatSlats: seatG, backSlats: backG };
    if (hasDebris) bParts.groundPlanks = groundDebrisG;

    // ==================== 显式精雕碰撞体（长椅 v3.2 · 逐板真旋转 OBB + 逐杆胶囊腿/扶手 + 地面掉落断板全覆盖） ====================
    const bColliders = [];
    const isOverturned = (crashMode === 2 && !isConcreteOverturnSub);
    const seatKind = isOverturned ? 'solid' : 'climbable';
    seatMeshes.forEach((m, i) => {
      const c = HKP.colliderFromNode(m, { id: `seat_slat_${i}`, kind: seatKind });
      if (c) bColliders.push(c);
    });
    backMeshes.forEach((m, i) => {
      const c = HKP.colliderFromNode(m, { id: `back_slat_${i}`, kind: 'solid' });
      if (c) bColliders.push(c);
    });
    for (const side of [-1, 1]) {
      const tag = side < 0 ? 'left' : 'right';
      const lx = side * halfSpan;
      if (variant === 'concreteBase') {
        bColliders.push({
          id: `leg_${tag}`, kind: 'solid', shape: 'obb',
          box: [lx - 0.058, lx + 0.058, 0, 0.43, -0.25, 0.25], node: bodyG,
        });
      } else if (variant === 'backless') {
        // 无靠背梯形铁架：拆为前腿/后腿/顶横杆/底横杆 4 根紧凑胶囊，保留梯形中空！
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_front`, [lx, 0.02,  0.20], [lx, 0.41,  0.175], 0.028, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_back`,  [lx, 0.02, -0.20], [lx, 0.41, -0.175], 0.028, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_top`,   [lx, 0.39, -0.18], [lx, 0.39,  0.18],  0.028, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_bot`,   [lx, 0.04, -0.20], [lx, 0.04,  0.20],  0.026, { node: bodyG }));
      } else {
        // classicIron 铸铁椅腿：拆为前腿 + 后腿 + 座梁 + 靠背斜柱 + 弯弧扶手 2 段胶囊，严禁整块封成大砖！
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_front`,   [lx, 0.02,  0.205], [lx, 0.42,  0.185], 0.030, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_back`,    [lx, 0.02, -0.210], [lx, 0.43, -0.180], 0.030, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_seatbar`, [lx, 0.415, -0.18], [lx, 0.415, 0.195], 0.028, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`leg_${tag}_upright`, [lx, 0.43, -0.180], [lx, 0.85, -0.260], 0.028, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`arm_${tag}_0`,       [lx, 0.44,  0.19],  [lx, 0.60,  0.18],  0.020, { node: bodyG }));
        bColliders.push(HKP.colliderCapsule(`arm_${tag}_1`,       [lx, 0.60,  0.18],  [lx, 0.59, -0.17],  0.020, { node: bodyG }));
      }
    }
    if (variant !== 'concreteBase') {
      bColliders.push(HKP.colliderCapsule('under_crossbar', [-halfSpan, 0.36, 0], [halfSpan, 0.36, 0], 0.018, { node: bodyG }));
    } else {
      concreteArmMeshes.forEach((am, i) => {
        const c = HKP.colliderFromNode(am, { id: `back_arm_${i}`, kind: 'solid' });
        if (c) bColliders.push(c);
      });
      concreteChunkNodes.forEach((cg, i) => {
        const c = HKP.colliderFromNode(cg, { id: `concrete_chunk_${i}`, kind: 'solid' });
        if (c) bColliders.push(c);
      });
    }
    // 地面所有掉落木板 100% 绑定各自真实旋转 OBB（彻底修复截图 2/3/4 掉落木板无碰撞！）
    fallenPlankMeshes.forEach((pm, i) => {
      const c = HKP.colliderFromNode(pm, { id: `fallen_plank_${i}`, kind: 'solid' });
      if (c) bColliders.push(c);
    });
    root.userData.colliders = bColliders;

    return HKP.finalizeProp(root, bParts, 'street_municipal/parkBench', seed, weathering);
  }

  // 3) 昭和铁丝网围栏（3 原厂款 standard / barbedTop / lowGuard × 5 确定性损毁形态 + 清晰可拆部件）
  function buildChainFence(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 303;
    const tier = HKP.getWearTier(opts.weathering != null ? opts.weathering : 0.38);
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const rawVar = opts.variant || 'standard';
    const variant = (rawVar === 'default' || rawVar === 'breached') ? 'standard' : rawVar;
    const isLow = variant === 'lowGuard';
    const length = opts.length || (isLow ? 2.40 : 2.80);
    const height = opts.height || (isLow ? 1.05 : 1.78);
    const withCurb = opts.withCurb !== false;
    const rn = HKP.makeRng(seed + 43);

    // 5 种确定性损毁形态（支持 AI 显式指定 damageMode；auto 时 Tier 2/3 自动映射，Tier 0/1 保持完好原厂）
    const reqMode = opts.damageMode || 'auto';
    let dMode = 'intact';
    if (reqMode !== 'auto') {
      dMode = reqMode;
    } else if (tier === 2) {
      dMode = 'bentMidPost';
    } else if (tier === 3) {
      dMode = 'meshBreach';
    }

    // 中段破洞支持随机「中横杆断裂张口」与「中横杆保留微弯」两种情况（也支持 opts.breakMidRail 显式指定）
    const breakMidRail = opts.breakMidRail != null ? !!opts.breakMidRail : (rn() < 0.55);
    const breachU = 0.72; // 破口位于右跨中段，绝不与中央立柱 (u=0.50) 穿帮！

    const curbMat = opts.curbMat || HKP.makeWeatheredMat(0x9a9d95, { seed, weathering, style: 'concrete' });
    const postTint = isLow ? 0x4b6557 : 0x6f7875;
    const postMat = opts.postMat || HKP.makeWeatheredMat(postTint, { seed: seed + 9, weathering, style: 'metal' });
    const rustMat = HKP.makeWeatheredMat(0x7c462b, { seed: seed + 15, weathering: Math.min(1, weathering + 0.2), style: 'metal' });
    const meshBundle = _getChainMeshMat(tier, seed, false, breachU, 0.48, isLow ? 0x456353 : 0x85908c);
    const meshMat = opts.meshMat || meshBundle.mat;
    if (meshMat.map) {
      meshMat.map.repeat.set(Math.max(1, Math.round(length * 1.8)), Math.max(1, Math.round(height * 1.45)));
    }

    const root = HKP.createPropRoot(parent, opts, `昭和铁丝网围栏_${variant}_${dMode}`, 'street_municipal/chainFence');
    const curbH = withCurb ? (isLow ? 0.14 : 0.22) : 0;
    const cfExtraCols = [];

    // ==================== 1. 水泥矮墙基座 (parts.curb) ====================
    let curbG = null;
    if (withCurb) {
      curbG = group(root, 0, 0, 0, 'fence_curb');
      const curbSegs = 2;
      const fullL = length + 0.12;
      const segL = fullL / curbSegs - 0.012;
      for (let i = 0; i < curbSegs; i++) {
        const cx = -fullL * 0.5 + (i + 0.5) * (fullL / curbSegs);
        if (dMode === 'curbBreach' && i === 0) {
          // 左侧矮墙中段崩裂缺口 + 弯折露钢筋（左段 + 右段 + 碎块，全部平贴 y=0）
          const subL = segL * 0.34;
          rounded(curbG, curbMat, cx - segL * 0.33, curbH * 0.5, 0, subL, curbH, isLow ? 0.14 : 0.19, 0.014);
          rounded(curbG, curbMat, cx + segL * 0.33, curbH * 0.5, 0, subL, curbH, isLow ? 0.14 : 0.19, 0.014);
          // 缺口残底 + 2 根外露弯钢筋
          box(curbG, curbMat, cx, 0.032, 0, segL * 0.36, 0.064, isLow ? 0.13 : 0.17, true);
          cfExtraCols.push({ id: 'curb_breach_sill', kind: 'solid', shape: 'obb', box: [cx - segL * 0.18, cx + segL * 0.18, 0, 0.11, -0.085, 0.085] });
          curve(curbG, rustMat, [[cx - 0.18, 0.09, 0.02], [cx - 0.04, 0.12, 0.05], [cx + 0.08, 0.07, 0.01]], 0.0055, 6, 5);
          curve(curbG, rustMat, [[cx + 0.18, 0.11, -0.02], [cx + 0.05, 0.09, -0.05], [cx - 0.05, 0.06, -0.02]], 0.0055, 6, 5);
          // 缺口旁 2 块真实贴地水泥碎块（掉落残件必包！）
          const r1 = group(curbG, cx - 0.06, 0, 0.22);
          mesh(new T.DodecahedronGeometry(0.048, 0), curbMat, r1, true, true);
          HKP.snapToGround(r1, 0);
          const r2 = group(curbG, cx + 0.12, 0, -0.20);
          mesh(new T.DodecahedronGeometry(0.038, 0), curbMat, r2, true, true);
          HKP.snapToGround(r2, 0);
          cfExtraCols.push(HKP.colliderSphere('curb_rubble_0', [cx - 0.06, 0.045, 0.22], 0.050));
          cfExtraCols.push(HKP.colliderSphere('curb_rubble_1', [cx + 0.12, 0.036, -0.20], 0.040));
        } else {
          rounded(curbG, curbMat, cx, curbH * 0.5, 0, segL, curbH, isLow ? 0.14 : 0.19, 0.015);
        }
      }
    }

    // ==================== 2. 运动学立柱骨架 (parts.posts) ====================
    const postsG = group(root, 0, 0, 0, 'fence_posts');
    const spans = 2;
    const postR = isLow ? 0.025 : 0.032;
    const postBases = [];
    const postTops = [];
    const postMids = [];

    for (let i = 0; i <= spans; i++) {
      const u = i / spans;
      const px = -length * 0.5 + u * length;
      const baseP = V(px, curbH, 0);
      let topP = V(px, curbH + height, 0);
      let midP = V(px, curbH + height * 0.50, 0);

      if (dMode === 'bentMidPost' && i === 1) {
        // 中柱在 28% 高度处向后方 (z=-0.42) 折弯
        const bendY = curbH + height * 0.28;
        const bendP = V(px, bendY, 0);
        const remH = height * 0.72;
        const tiltRad = 0.44; // 约 25°
        topP = V(px + 0.06, bendY + Math.cos(tiltRad) * remH, -Math.sin(tiltRad) * remH);
        midP = bendP.clone().lerp(topP, 0.34);
        cylinder(postsG, postMat, [baseP.x, baseP.y, baseP.z], [bendP.x, bendP.y, bendP.z], postR, 8);
        cylinder(postsG, postMat, [bendP.x, bendP.y, bendP.z], [topP.x, topP.y, topP.z], postR * 0.96, 8);
      } else if (dMode === 'sideCollapse' && i === spans) {
        // 右端柱齐根剪断：矮墙上留锯齿残桩，断柱连同半幅网向右前方斜塌落地 (topP 贴地 y=0.08)
        const stumpH = 0.14;
        cylinder(postsG, postMat, [baseP.x, baseP.y, baseP.z], [baseP.x, baseP.y + stumpH, baseP.z], postR, 8);
        _addBrokenPipeCap(postsG, rustMat, M.dark, V(baseP.x, baseP.y + stumpH, 0), V(0, 1, 0), postR, rn);
        // 塌落的上半截立柱（底部靠在矮墙前缘外侧，顶部贴地）
        const colBase = V(px + 0.04, curbH + 0.04, 0.14);
        topP = V(px + 0.24, Math.max(0.06, postR + 0.03), height * 0.74);
        midP = colBase.clone().lerp(topP, 0.50);
        postBases.push(colBase);
        postTops.push(topP);
        postMids.push(midP);
        cylinder(postsG, postMat, [colBase.x, colBase.y, colBase.z], [topP.x, topP.y, topP.z], postR, 8);
        _addBrokenPipeCap(postsG, rustMat, M.dark, colBase, colBase.clone().sub(topP).normalize(), postR, rn);
        ellipsoid(postsG, postMat, topP.x, topP.y, topP.z, postR * 1.12, 0.022, postR * 1.12, smoothStone);
        if (variant === 'barbedTop') {
          const armTip = V(topP.x, topP.y + 0.16, topP.z + 0.22);
          cylinder(postsG, postMat, [topP.x, topP.y, topP.z], [armTip.x, armTip.y, armTip.z], 0.018, 6);
          cfExtraCols.push(HKP.colliderCapsule(`barbed_arm_${i}`, topP, armTip, 0.022));
        }
        continue;
      } else {
        cylinder(postsG, postMat, [baseP.x, baseP.y, baseP.z], [topP.x, topP.y, topP.z], postR, 8);
      }

      postBases.push(baseP);
      postTops.push(topP);
      postMids.push(midP);

      // 防雨球帽 + 立柱绑丝卡扣环
      ellipsoid(postsG, postMat, topP.x, topP.y + 0.015, topP.z, postR * 1.12, 0.022, postR * 1.12, smoothStone);
      for (const frac of [0.22, 0.50, 0.86]) {
        const tp = (dMode === 'bentMidPost' && i === 1 && frac > 0.28)
          ? V(px, curbH + height * 0.28, 0).lerp(topP, (frac - 0.28) / 0.72)
          : baseP.clone().lerp(topP, frac);
        cylinder(postsG, tier >= 2 ? rustMat : M.steel, [tp.x, tp.y - 0.012, tp.z], [tp.x, tp.y + 0.012, tp.z], postR + 0.005, 8);
      }
      if (variant === 'barbedTop') {
        const armTip = V(topP.x, topP.y + 0.28, topP.z + 0.28);
        cylinder(postsG, postMat, [topP.x, topP.y - 0.02, topP.z], [armTip.x, armTip.y, armTip.z], 0.018, 6);
        cfExtraCols.push(HKP.colliderCapsule(`barbed_arm_${i}`, topP, armTip, 0.022));
      }
    }

    // ==================== 3. 顶/底横杆 (parts.topBar) + 中横杆 (parts.midRail) + 刺丝 (parts.barbedWire) ====================
    const topBarG = group(root, 0, 0, 0, 'fence_topBar');
    const midRailG = group(root, 0, 0, 0, 'fence_midRail');
    const barbedG = variant === 'barbedTop' ? group(root, 0, 0, 0, 'fence_barbedWire') : null;

    for (let i = 0; i < spans; i++) {
      const b0 = postBases[i], b1 = postBases[i + 1];
      const t0 = postTops[i],  t1 = postTops[i + 1];
      const m0 = postMids[i],  m1 = postMids[i + 1];

      // 顶部横杆
      const topA = V(t0.x, t0.y - 0.04, t0.z), topB = V(t1.x, t1.y - 0.04, t1.z);
      if (dMode === 'topBarSnap' && i === 0) {
        // 顶横杆中段断裂下垂成两截开口断管
        const midTop = topA.clone().lerp(topB, 0.5);
        const endL = midTop.clone().add(V(-0.08, -0.22, 0.12));
        const endR = midTop.clone().add(V( 0.09, -0.16, 0.08));
        const cL = new T.CatmullRomCurve3([topA, topA.clone().lerp(endL, 0.55).add(V(0, 0.03, 0.02)), endL]);
        const cR = new T.CatmullRomCurve3([topB, topB.clone().lerp(endR, 0.55).add(V(0, 0.02, 0.01)), endR]);
        mesh(new T.TubeGeometry(cL, 10, isLow ? 0.018 : 0.021, 8, false), postMat, topBarG, true, true);
        mesh(new T.TubeGeometry(cR, 10, isLow ? 0.018 : 0.021, 8, false), postMat, topBarG, true, true);
        _addBrokenPipeCap(topBarG, rustMat, M.dark, endL, cL.getTangent(1), isLow ? 0.018 : 0.021, rn);
        _addBrokenPipeCap(topBarG, rustMat, M.dark, endR, cR.getTangent(1), isLow ? 0.018 : 0.021, rn);
      } else {
        cylinder(topBarG, postMat, [topA.x, topA.y, topA.z], [topB.x, topB.y, topB.z], isLow ? 0.018 : 0.021, 8);
      }

      // 中部横杆（在 meshBreach 所在右跨 i===1 时，支持随机断裂张口 vs 保留微弯！）
      if (dMode === 'meshBreach' && i === 1) {
        const localU = (breachU - 0.5) * 2.0; // 约 0.44
        const hitP = m0.clone().lerp(m1, localU);
        if (breakMidRail) {
          // 破洞且中横杆同步断裂向外弯折张口
          const eL = hitP.clone().add(V(-0.10, -0.11, 0.16));
          const eR = hitP.clone().add(V( 0.11, -0.08, -0.14));
          const cL = new T.CatmullRomCurve3([m0, m0.clone().lerp(eL, 0.55).add(V(0, 0.01, 0.03)), eL]);
          const cR = new T.CatmullRomCurve3([m1, m1.clone().lerp(eR, 0.55).add(V(0, 0.01, -0.02)), eR]);
          mesh(new T.TubeGeometry(cL, 8, 0.014, 6, false), tier >= 2 ? rustMat : postMat, midRailG, true, true);
          mesh(new T.TubeGeometry(cR, 8, 0.014, 6, false), tier >= 2 ? rustMat : postMat, midRailG, true, true);
          _addBrokenPipeCap(midRailG, rustMat, M.dark, eL, cL.getTangent(1), 0.014, rn);
          _addBrokenPipeCap(midRailG, rustMat, M.dark, eR, cR.getTangent(1), 0.014, rn);
          _pushCurveCapsules(cfExtraCols, 'midrail_break_l', cL, 0, 1, 0.020, 'solid', 2);
          _pushCurveCapsules(cfExtraCols, 'midrail_break_r', cR, 0, 1, 0.020, 'solid', 2);
        } else {
          // 破洞但中横杆保留并向外微弯受撞
          const bentP = hitP.clone().add(V(0, -0.04, 0.09));
          curve(midRailG, tier >= 2 ? rustMat : postMat, [[m0.x, m0.y, m0.z], [bentP.x, bentP.y, bentP.z], [m1.x, m1.y, m1.z]], 0.014, 10, 6);
        }
      } else {
        cylinder(midRailG, tier >= 2 ? rustMat : postMat, [m0.x, m0.y, m0.z], [m1.x, m1.y, m1.z], 0.014, 6);
      }

      // 底部横杆（curbBreach 左侧掀起时断脱弯曲，两截断杆补齐胶囊碰撞！）
      if (dMode === 'curbBreach' && i === 0) {
        const bMid = b0.clone().lerp(b1, 0.5);
        const eL = V(bMid.x - 0.12, curbH + 0.18, 0.14);
        const eR = V(bMid.x + 0.14, curbH + 0.14, 0.10);
        curve(topBarG, rustMat, [[b0.x, b0.y + 0.06, b0.z], [eL.x, eL.y, eL.z]], 0.014, 6, 6);
        curve(topBarG, rustMat, [[b1.x, b1.y + 0.06, b1.z], [eR.x, eR.y, eR.z]], 0.014, 6, 6);
        cfExtraCols.push(HKP.colliderCapsule('botbar_break_l', [b0.x, b0.y + 0.06, b0.z], eL, 0.020));
        cfExtraCols.push(HKP.colliderCapsule('botbar_break_r', [b1.x, b1.y + 0.06, b1.z], eR, 0.020));
      } else {
        cylinder(topBarG, postMat, [b0.x, b0.y + 0.06, b0.z], [b1.x, b1.y + 0.06, b1.z], 0.014, 6);
      }

      // barbedTop 3 道平行刺丝（斜向高空薄板 OBB 贴合刺丝面，高空不挡地面通行）
      if (barbedG) {
        const bTip0 = V(t0.x, t0.y + 0.28, t0.z + 0.28);
        const bTip1 = V(t1.x, t1.y + 0.28, t1.z + 0.28);
        _pushQuadObb(cfExtraCols, `barbed_plane_${i}`, t0, t1, bTip0, bTip1, 0.055, 'solid');
        for (let w = 0; w < 3; w++) {
          const k = (w + 1) / 3;
          const sag = (dMode === 'topBarSnap' && i === 0) ? 0.14 * (w + 1) : (tier >= 2 ? 0.035 * (w + 1) : 0.01);
          const pA = V(t0.x, t0.y + 0.28 * k, t0.z + 0.28 * k);
          const pB = V(t1.x, t1.y + 0.28 * k, t1.z + 0.28 * k);
          const pM = pA.clone().lerp(pB, 0.5); pM.y -= sag;
          curve(barbedG, tier >= 2 ? rustMat : M.steel, [[pA.x, pA.y, pA.z], [pM.x, pM.y, pM.z], [pB.x, pB.y, pB.z]], 0.0045, 6, 4);
          for (let b = 1; b <= 4; b++) {
            const bp = pA.clone().lerp(pB, b / 5); bp.y -= sag * Math.sin((b / 5) * Math.PI);
            const barb = box(barbedG, tier >= 2 ? rustMat : M.steel, bp.x, bp.y, bp.z, 0.022, 0.014, 0.014, false);
            barb.rotation.set(0.7, b * 1.1, 0.6);
          }
        }
      }
    }

    // ==================== 4. 细分可变铁丝网面 (parts.meshPanel，严格锁死在立柱骨架) ====================
    const meshG = group(root, 0, 0, 0, 'fence_meshPanel');
    const segX = 24, segY = 12;
    const pGeo = new T.PlaneGeometry(length, height - 0.08, segX, segY);
    const posAttr = pGeo.attributes.position;
    const uvAttr = pGeo.attributes.uv;
    const idxAttr = pGeo.index;

    for (let vi = 0; vi < posAttr.count; vi++) {
      const lx = posAttr.getX(vi);
      const ly = posAttr.getY(vi);
      const u = (lx + length * 0.5) / length;
      const v = (ly + (height - 0.08) * 0.5) / (height - 0.08);
      const fSpan = Math.min(spans - 0.0001, Math.max(0, u * spans));
      const si = Math.floor(fSpan);
      const stFrac = fSpan - si;

      // 分段线性插值（下段 bPt->mPt，上段 mPt->tPt），精确贴合弯柱折点！
      const bPt = postBases[si].clone().lerp(postBases[si + 1], stFrac);
      const mPt = postMids[si].clone().lerp(postMids[si + 1], stFrac);
      const tPt = postTops[si].clone().lerp(postTops[si + 1], stFrac);
      const vEff = 0.03 + v * 0.94;
      const wPt = vEff < 0.5
        ? bPt.clone().lerp(mPt, vEff * 2.0)
        : mPt.clone().lerp(tPt, (vEff - 0.5) * 2.0);

      let bulgeZ = 0;
      if (tier >= 2) {
        bulgeZ += Math.sin(u * Math.PI * 2.0) * Math.sin(v * Math.PI) * 0.04;
      }
      // topBarSnap: 左跨顶沿铁丝网脱扣向前下翻卷
      if (dMode === 'topBarSnap' && u < 0.48 && v > 0.62) {
        const dropK = ((v - 0.62) / 0.38) * Math.sin((u / 0.48) * Math.PI);
        wPt.y -= dropK * 0.24;
        bulgeZ += dropK * 0.22;
      }
      // curbBreach: 左跨底沿掀起钻洞翻卷
      if (dMode === 'curbBreach' && u < 0.48 && v < 0.46) {
        const liftK = (1.0 - v / 0.46) * Math.sin((u / 0.48) * Math.PI);
        wPt.y += liftK * 0.36;
        bulgeZ += liftK * 0.28;
      }
      // meshBreach: 右跨破洞边缘向外翻卷张开（绝不碰到中柱 u=0.50！）
      if (dMode === 'meshBreach') {
        const du = (u - breachU) / 0.14;
        const dv = (v - 0.48) / 0.26;
        const d2 = du * du + dv * dv;
        if (d2 >= 0.70 && d2 < 2.1) {
          const curlK = (2.1 - d2) / 1.40;
          bulgeZ += curlK * 0.20 * (du >= 0 ? 1 : -1);
        }
      }
      wPt.y = Math.max(0.03, wPt.y);
      posAttr.setXYZ(vi, wPt.x, wPt.y, wPt.z + bulgeZ);
    }

    if (dMode === 'meshBreach' && idxAttr) {
      const keepIdx = [];
      for (let k = 0; k < idxAttr.count; k += 3) {
        const a = idxAttr.getX(k), b = idxAttr.getX(k + 1), c = idxAttr.getX(k + 2);
        const cu = (uvAttr.getX(a) + uvAttr.getX(b) + uvAttr.getX(c)) / 3;
        const cv = (uvAttr.getY(a) + uvAttr.getY(b) + uvAttr.getY(c)) / 3;
        const du = (cu - breachU) / 0.115;
        const dv = (cv - 0.48) / 0.22;
        if (du * du + dv * dv < 1.0) continue;
        keepIdx.push(a, b, c);
      }
      pGeo.setIndex(keepIdx);
    }
    pGeo.computeVertexNormals();
    const panelM = mesh(pGeo, meshMat, meshG, true, true);
    if (!opts.meshMat) panelM.customDepthMaterial = meshBundle.depthMat;

    // ==================== 显式精雕碰撞体（围栏 v3.2 · 圆柱/胶囊立柱与横杆 + 斜面薄板 OBB 网面，零阶梯大盒！） ====================
    const cfCols = [];
    const fFullL = length + 0.12;
    const curbD = (isLow ? 0.14 : 0.19) * 0.5;
    if (withCurb) {
      if (dMode === 'curbBreach') {
        const segL = fFullL * 0.5 - 0.012;
        const cxL = -fFullL * 0.25;
        const subL = segL * 0.34;
        cfCols.push({ id: 'curb_right', kind: 'solid', shape: 'obb', box: [0, fFullL * 0.5, 0, curbH, -curbD, curbD] });
        for (const s of [-1, 1]) {
          const bx = cxL + s * segL * 0.33;
          cfCols.push({ id: `curb_left_${s < 0 ? 'a' : 'b'}`, kind: 'solid', shape: 'obb', box: [bx - subL * 0.5, bx + subL * 0.5, 0, curbH, -curbD, curbD] });
        }
      } else {
        cfCols.push({ id: 'curb', kind: 'solid', shape: 'obb', box: [-fFullL * 0.5, fFullL * 0.5, 0, curbH, -curbD, curbD] });
      }
    }
    // 立柱：站立圆柱 / 折弯中柱胶囊 / 剪断端柱矮桩 + 斜塌落地端柱胶囊！
    for (let i = 0; i <= spans; i++) {
      const px = -length * 0.5 + (i / spans) * length;
      if (dMode === 'bentMidPost' && i === 1) {
        const bendY = curbH + height * 0.28;
        cfCols.push(HKP.colliderCylinder('post_mid_lower', [px, curbH, 0], [px, bendY, 0], postR + 0.008));
        cfCols.push(HKP.colliderCapsule('post_mid_bent', [px, bendY, 0], postTops[1], postR + 0.008));
      } else if (dMode === 'sideCollapse' && i === spans) {
        cfCols.push(HKP.colliderCylinder('post_end_stump', [px, curbH, 0], [px, curbH + 0.15, 0], postR + 0.010));
        cfCols.push(HKP.colliderCapsule('post_end_collapsed', postBases[i], postTops[i], postR + 0.010));
      } else {
        cfCols.push(HKP.colliderCylinder(`post_${i}`, postBases[i], postTops[i], postR + 0.008));
      }
      if (!(dMode === 'sideCollapse' && i === spans)) {
        const tp = postTops[i];
        cfCols.push(HKP.colliderSphere(`post_cap_${i}`, [tp.x, tp.y + 0.015, tp.z], postR * 1.12 + 0.008));
      }
    }
    // 顶部横杆胶囊（精确跟随完好/折弯/斜塌骨架）
    for (let i = 0; i < spans; i++) {
      if (dMode === 'topBarSnap' && i === 0) continue;
      const t0 = postTops[i], t1 = postTops[i + 1];
      cfCols.push(HKP.colliderCapsule(`top_bar_${i}`, [t0.x, t0.y - 0.04, t0.z], [t1.x, t1.y - 0.04, t1.z], isLow ? 0.022 : 0.025));
    }
    // 网面：直接取变形后 pGeo 真实顶点四角，生成 0.052m 贴合斜面薄板 OBB（彻底消灭截图 5 的巨大阶梯方块！）
    const _survivingTriSet = new Set();
    const _pIdx = pGeo.getIndex();
    if (_pIdx && _pIdx.count) {
      for (let k = 0; k < _pIdx.count; k += 3) {
        const a = _pIdx.getX(k), b = _pIdx.getX(k + 1), c = _pIdx.getX(k + 2);
        _survivingTriSet.add(`${a}_${b}_${c}`);
      }
    }
    const _vAt = (ix, iy) => {
      const vi = iy * (segX + 1) + ix;
      return new T.Vector3(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
    };
    const _colsPerSpan = Math.round(segX / spans);
    for (let si = 0; si < spans; si++) {
      const isCollapsedSpan = (dMode === 'sideCollapse' && si === spans - 1);
      const isBreachSpan = (dMode === 'meshBreach' && si === 1);
      const isCurbBreachSpan = (dMode === 'curbBreach' && si === 0);
      const isDeformedSpan = isCollapsedSpan || isBreachSpan || (dMode === 'bentMidPost') || (dMode === 'topBarSnap' && si === 0) || isCurbBreachSpan;
      const subX = isBreachSpan ? 4 : ((isCollapsedSpan || isCurbBreachSpan) ? 4 : (isDeformedSpan ? 2 : 1));
      const subY = isBreachSpan ? 3 : (isCurbBreachSpan ? 3 : (isDeformedSpan ? 2 : 1));
      const xStart = si * _colsPerSpan;
      for (let cx = 0; cx < subX; cx++) {
        const ix0 = xStart + Math.round((cx / subX) * _colsPerSpan);
        const ix1 = xStart + Math.round(((cx + 1) / subX) * _colsPerSpan);
        for (let cy = 0; cy < subY; cy++) {
          const iy0 = Math.round((cy / subY) * segY);
          const iy1 = Math.round(((cy + 1) / subY) * segY);
          // 对 meshBreach 统计该子格内仍存活的三角形占比，破洞处跳过以保留真实可钻/可穿豁口！
          if (isBreachSpan && _pIdx) {
            let totalQ = 0, aliveQ = 0;
            for (let qy = iy0; qy < iy1; qy++) {
              for (let qx = ix0; qx < ix1; qx++) {
                const a = qy * (segX + 1) + qx;
                const b = a + 1;
                const d = a + (segX + 1);
                const e = d + 1;
                totalQ += 2;
                if (_survivingTriSet.has(`${a}_${d}_${b}`)) aliveQ++;
                if (_survivingTriSet.has(`${b}_${d}_${e}`)) aliveQ++;
              }
            }
            if (totalQ > 0 && aliveQ / totalQ < 0.35) continue;
          }
          // 注意 PlaneGeometry iy=0 在顶部、iy=segY 在底部
          const pTL = _vAt(ix0, iy0), pTR = _vAt(ix1, iy0);
          const pBL = _vAt(ix0, iy1), pBR = _vAt(ix1, iy1);
          _pushQuadObb(cfCols, `mesh_s${si}_${cy}_${cx}`, pBL, pBR, pTL, pTR, 0.052, 'solid');
        }
      }
    }
    for (const ex of cfExtraCols) cfCols.push(ex);
    root.userData.colliders = cfCols;

    const cfParts = { curb: curbG, posts: postsG, topBar: topBarG, midRail: midRailG, meshPanel: meshG };
    if (barbedG) cfParts.barbedWire = barbedG;
    return HKP.finalizeProp(root, cfParts, 'street_municipal/chainFence', seed, weathering);
  }

  // 4) 断电路灯杆 / 昭和公交站牌 / 道路警示牌（高精原厂修正 + 5 确定性损毁形态 + 强制断电零光源）
  function buildStreetPost(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 404;
    const tier = HKP.getWearTier(opts.weathering != null ? opts.weathering : 0.38);
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const variant = opts.variant || 'streetLamp'; // streetLamp | busStop | warningSign
    const rn = HKP.makeRng(seed + 41);

    // 5 种确定性损毁形态（AI 可显式指定 damageMode）
    const reqMode = opts.damageMode || 'auto';
    let dMode = 'intact';
    if (reqMode !== 'auto') {
      dMode = reqMode;
    } else if (tier === 2) {
      dMode = 'leaning';
    } else if (tier === 3) {
      dMode = 'headDamage';
    }

    const poleMat = opts.poleMat || HKP.makeWeatheredMat(0x697270, { seed, weathering, style: 'metal' });
    const rustMat = HKP.makeWeatheredMat(0x7a4329, { seed: seed + 11, weathering: Math.min(1, weathering + 0.2), style: 'metal' });
    const baseMat = opts.baseMat || HKP.makeWeatheredMat(0x7e827c, { seed: seed + 3, weathering, style: 'concrete' });
    const accentHex = variant === 'warningSign' ? 0xd8b146 : (variant === 'busStop' ? 0x2f5a4d : 0x456058);
    const accentMat = opts.accentMat || HKP.makeWeatheredMat(accentHex, { seed: seed + 19, weathering, style: 'paint' });
    const accentDoubleMat = HKP.makeWeatheredMat(accentHex, { seed: seed + 19, weathering, style: 'paint', side: T.DoubleSide });
    const innerReflectMat = HKP.makeWeatheredMat(0xe6e2d4, { seed: seed + 29, weathering: weathering * 0.4, style: 'paint', side: T.DoubleSide, noSnow: true });
    const redRimMat = HKP.makeWeatheredMat(tier >= 2 ? 0x9e3e33 : 0xc63c30, { seed: seed + 23, weathering, style: 'paint' });
    const darkMetalMat = HKP.makeWeatheredMat(0x282b30, { seed: seed + 31, weathering, style: 'metal', noSnow: true });
    const steelMat = HKP.makeWeatheredMat(0x8e969c, { seed: seed + 37, weathering, style: 'metal' });

    const root = HKP.createPropRoot(parent, opts, `市政立柱_${variant}_${dMode}`, 'street_municipal/streetPost');
    const _spDyn = [];
    const baseG = group(root, 0, 0, 0, 'post_base');
    const poleG = group(root, 0, 0, 0, 'post_pole');
    const headG = group(root, 0, 0, 0, 'post_head');
    const signG = group(root, 0, 0, 0, 'post_signBoard');
    const fallenG = group(root, 0, 0, 0, 'post_fallenDebris');

    // 工具：高精圆形昭和站牌贴图（256x256）
    function makeBusStopDiscMat() {
      const tex = imageTexture(256, 256, (g, w, h) => {
        g.fillStyle = '#e2dac0'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#255246'; g.fillRect(0, 0, w, 92);
        g.fillStyle = '#efe8d2'; g.fillRect(0, 92, w, 4);
        g.fillStyle = '#f5eed8'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
        g.fillText('ひかり坂', w / 2, 68);
        g.fillStyle = '#2c3834'; g.font = 'bold 30px sans-serif';
        g.fillText('バス停', w / 2, 152);
        g.fillStyle = '#b43c32'; g.fillRect(36, 174, w - 72, 10);
        g.fillStyle = '#4f5854'; g.font = 'bold 16px sans-serif';
        g.fillText('HIKARIZAKA', w / 2, 208);
        if (weathering > 0.15) {
          for (let i = 0; i < Math.floor(12 + weathering * 28); i++) {
            const sx = rn() * w, sl = 18 + rn() * 64;
            const grd = g.createLinearGradient(sx, 0, sx, sl);
            grd.addColorStop(0, `rgba(116,74,42,${0.12 + weathering * 0.22})`);
            grd.addColorStop(1, 'rgba(116,74,42,0)');
            g.fillStyle = grd;
            g.fillRect(sx, rn() * h * 0.6, 2 + rn() * 4, sl);
          }
          for (let i = 0; i < Math.floor(90 + weathering * 160); i++) {
            g.fillStyle = `rgba(92,72,48,${0.08 + weathering * 0.14})`;
            g.fillRect(rn() * w, rn() * h, 1.5 + rn() * 2.5, 1.5 + rn() * 2.5);
          }
        }
      });
      return HKP.makeToonMat({ map: tex, gradientMap: toonRamp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    }

    // 工具：高精昭和公交时刻表贴图
    function makeTimetableMat() {
      const tex = imageTexture(256, 320, (g, w, h) => {
        g.fillStyle = '#ece4cc'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#255246'; g.fillRect(0, 0, w, 46);
        g.fillStyle = '#f4edd8'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
        g.fillText('時 刻 表', w / 2, 31);
        g.strokeStyle = '#6c7268'; g.lineWidth = 1.5;
        for (let r = 0; r < 10; r++) {
          const y = 62 + r * 24;
          g.beginPath(); g.moveTo(14, y); g.lineTo(w - 14, y); g.stroke();
          g.fillStyle = '#343c38'; g.font = 'bold 13px monospace'; g.textAlign = 'left';
          g.fillText(String(6 + r).padStart(2, '0'), 18, y - 6);
          g.fillStyle = '#5c6058'; g.font = '12px monospace';
          g.fillText('05  25  45', 56, y - 6);
        }
        g.beginPath(); g.moveTo(46, 50); g.lineTo(46, h - 16); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.beginPath(); g.moveTo(0, 80); g.lineTo(w, 20); g.lineTo(w, 65); g.lineTo(0, 125); g.closePath(); g.fill();
        if (weathering > 0.20) {
          const grd = g.createLinearGradient(0, h - 90, 0, h);
          grd.addColorStop(0, 'rgba(104,88,62,0)');
          grd.addColorStop(1, `rgba(104,88,62,${weathering * 0.35})`);
          g.fillStyle = grd; g.fillRect(0, h - 90, w, 90);
        }
      });
      return HKP.makeToonMat({ map: tex, gradientMap: toonRamp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    }

    // 工具：高精道路警示牌贴图
    function makeWarningSignMat() {
      const tex = imageTexture(256, 256, (g, w, h) => {
        g.fillStyle = '#e0be4e'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#242625'; g.lineWidth = 14; g.strokeRect(14, 14, w - 28, h - 28);
        g.fillStyle = '#222422'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center';
        g.fillText('注 意', w / 2, 118);
        g.fillStyle = '#9e2e26'; g.fillRect(42, 136, w - 84, 6);
        g.fillStyle = '#222422'; g.font = 'bold 30px sans-serif';
        g.fillText('立入禁止', w / 2, 186);
        if (weathering > 0.15) {
          for (let i = 0; i < Math.floor(10 + weathering * 24); i++) {
            const sx = rn() * w, sl = 22 + rn() * 68;
            const grd = g.createLinearGradient(sx, 0, sx, sl);
            grd.addColorStop(0, `rgba(128,68,36,${0.14 + weathering * 0.28})`);
            grd.addColorStop(1, 'rgba(128,68,36,0)');
            g.fillStyle = grd; g.fillRect(sx, rn() * h * 0.5, 2 + rn() * 5, sl);
          }
        }
      });
      return HKP.makeToonMat({ map: tex, gradientMap: toonRamp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    }

    // 工具：路灯杆编号牌印刷贴图
    function makeLampIdMat() {
      const tex = imageTexture(128, 224, (g, w, h) => {
        g.fillStyle = '#e8e2ce'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#2f5a4d'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#2f5a4d'; g.fillRect(6, 6, w - 12, 48);
        g.fillStyle = '#f4eed8'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
        g.fillText('光坂町', w / 2, 38);
        g.fillStyle = '#262b2a'; g.font = 'bold 36px monospace';
        g.fillText('04', w / 2, 118);
        g.fillStyle = '#5a625e'; g.font = 'bold 16px sans-serif';
        g.fillText('街路灯', w / 2, 168);
        if (weathering > 0.2) {
          g.fillStyle = `rgba(104,76,46,${weathering * 0.25})`;
          g.fillRect(0, h - 64, w, 64);
        }
      });
      return HKP.makeToonMat({ map: tex, gradientMap: toonRamp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    }

    const poleH = variant === 'streetLamp' ? 3.55 : (variant === 'busStop' ? 1.82 : 2.12);
    const poleR = variant === 'streetLamp' ? 0.048 : (variant === 'busStop' ? 0.038 : 0.034);
    const baseTopY = variant === 'streetLamp' ? 0.55 : (variant === 'busStop' ? 0.22 : 0.16);
    const bendY = baseTopY + (poleH - baseTopY) * 0.56;
    const spCols = [];

    // 1) 底座（平贴 y = 0，使用真实 3D 圆柱/OBB）
    if (variant === 'busStop') {
      cylinder(baseG, baseMat, [0, 0, 0], [0, 0.20, 0], 0.17, 8);
      cylinder(baseG, tier >= 2 ? rustMat : poleMat, [0, 0.20, 0], [0, 0.26, 0], 0.058, 8);
      spCols.push(HKP.colliderCylinder('post_base', [0, 0, 0], [0, 0.20, 0], 0.172));
      spCols.push(HKP.colliderCylinder('post_collar', [0, 0.20, 0], [0, 0.26, 0], 0.062));
    } else if (variant === 'warningSign') {
      box(baseG, baseMat, 0, 0.08, 0, 0.30, 0.16, 0.30);
      box(baseG, tier >= 2 ? rustMat : poleMat, 0, 0.170, 0, 0.14, 0.020, 0.14, true);
      for (const bx of [-0.048, 0.048]) for (const bz of [-0.048, 0.048]) {
        cylinder(baseG, rustMat, [bx, 0.180, bz], [bx, 0.198, bz], 0.007, 6);
      }
      spCols.push({ id: 'post_base', kind: 'solid', shape: 'obb', box: [-0.155, 0.155, 0, 0.18, -0.155, 0.155] });
    } else {
      cylinder(baseG, baseMat, [0, 0, 0], [0, 0.34, 0], 0.14, 8);
      cylinder(baseG, poleMat, [0, 0.34, 0], [0, 0.56, 0], 0.088, 8);
      box(baseG, tier >= 2 ? rustMat : darkMetalMat, 0, 0.45, 0.088, 0.075, 0.13, 0.014, true);
      spCols.push(HKP.colliderCylinder('post_base', [0, 0, 0], [0, 0.34, 0], 0.142));
      spCols.push(HKP.colliderCylinder('post_collar', [0, 0.34, 0], [0, 0.56, 0], 0.092));
    }

    // 共享：构建路灯弯臂 + 精准斜撑 + 末端封口管塞（0 悬空、0 露白）
    function buildLampArm(targetG, localY) {
      const armG = group(targetG, 0, localY, 0);
      const pts = [V(0, -0.06, 0), V(0.18, 0.19, 0), V(0.54, 0.27, 0), V(0.84, 0.17, 0)];
      const crv = new T.CatmullRomCurve3(pts);
      curve(armG, poleMat, pts.map(p => [p.x, p.y, p.z]), 0.026, 8, 8);
      // 精确采样弯臂 t=0.42 点作为斜撑上端点，使斜撑深入管心（0 悬空！）
      const strutTop = crv.getPoint(0.42);
      cylinder(armG, poleMat, [0, -0.26, 0], [strutTop.x, strutTop.y, strutTop.z], 0.013, 6);
      // 主杆上下抱箍
      cylinder(armG, tier >= 2 ? rustMat : steelMat, [0, -0.29, 0], [0, -0.23, 0], poleR + 0.008, 6);
      cylinder(armG, tier >= 2 ? rustMat : steelMat, [0, -0.09, 0], [0, -0.03, 0], poleR + 0.008, 6);
      // 弯臂末端实心封口管套 + 黑内芯（彻底杜绝空心管露白！）
      const tipPos = crv.getPoint(1.0);
      const tipTan = crv.getTangent(1.0).normalize();
      const capA = tipPos.clone().addScaledVector(tipTan, -0.025);
      const capB = tipPos.clone().addScaledVector(tipTan, 0.012);
      cylinder(armG, darkMetalMat, [capA.x, capA.y, capA.z], [capB.x, capB.y, capB.z], 0.028, 6);
      // v3.2 弯臂胶囊链 + 斜撑胶囊（挂在 armG 上：直立/歪斜/折弯/断杆倒地全部自动 100% 贴合！）
      _pushCurveCapsules(spCols, 'lamp_arm', crv, 0, 1, 0.030, 'solid', 4, armG);
      spCols.push(HKP.colliderCapsule('lamp_strut', [0, -0.26, 0], [strutTop.x, strutTop.y, strutTop.z], 0.016, { node: armG }));
      return { armG, tipPos, tipTan };
    }

    // 共享：构建昭和搪瓷伞罩（双面空心碗 + 滚边 + 颈套 + 内反光碗 + 真实聚光灯/整线摆动）
    // allowElectric=false 时（断杆倒地 snappedPole / 折弯死杆 bentNeck / 脱落灯罩 strippedRuin）严禁挂接任何通电亮灯或电火花交互！
    function buildLampShade(targetG, isDamaged, swingPivot, allowElectric = true) {
      // 伞罩圆台碰撞体（挂在 targetG 上：高空直立 / 悬线单摆摇晃 / 断杆倒地 / 独立脱落躺地全部精确跟随！）
      spCols.push(HKP.colliderCylinder('lamp_shade', [0, -0.055, 0], [0, 0.125, 0], 0.242, { radiusTop: 0.052, radiusBottom: 0.245, node: targetG }));
      // 顶部金属颈套 + 绝缘瓷瓶
      cylinder(targetG, darkMetalMat, [0, 0.085, 0], [0, 0.125, 0], 0.032, 6);
      cylinder(targetG, tier >= 2 ? rustMat : poleMat, [0, 0.045, 0], [0, 0.090, 0], 0.052, 6);
      // 外层绿色双面空心伞罩（openEnded=true，不再像实心纸锥）
      const outerCone = mesh(new T.ConeGeometry(0.24, 0.115, 10, 1, true), accentDoubleMat, targetG, true, true);
      outerCone.position.y = 0.005;
      // 伞罩外沿金属滚边
      const rim = torus(targetG, accentMat, 0, -0.052, 0, 0.240, 0.010, 6);
      rim.rotation.x = Math.PI * 0.5;
      // 内侧浅白反光内碗（独立实例材质，通电时仅内碗暖亮，绝不穿透照亮绿色金属盖顶！）
      const innerBowlMat = HKP.cloneToonMaterial(innerReflectMat);
      const innerCone = mesh(new T.ConeGeometry(0.226, 0.102, 10, 1, true), innerBowlMat, targetG, false, true);
      innerCone.position.y = -0.002;
      // 陶瓷灯座
      cylinder(targetG, M.cream, [0, 0.010, 0], [0, 0.050, 0], 0.036, 6);
      if (!isDamaged) {
        // 哑光玻璃灯球
        const slBulbMat = new T.MeshStandardMaterial({ color: 0xeae4d2, emissive: 0xffa838, emissiveIntensity: 0, roughness: 0.35, transparent: true, opacity: 0.88 });
        const bulb = ellipsoid(targetG, slBulbMat, 0, -0.042, 0, 0.088, 0.068, 0.088, new T.SphereGeometry(1, 7, 5));
        if (!allowElectric) return bulb;

        // 聚光灯严格置于灯罩底沿下方 y=-0.095 向下照射，彻底杜绝无阴影光源反向穿罩照亮金属盖顶！
        const slSpot = HKProps.createManagedSpotLight(0xffa940, 0, 7.8, Math.PI * 0.30, 0.92, 2.0);
        slSpot.position.set(0, -0.095, 0);
        slSpot.userData.lightPriority = 10;
        const slTarget = new T.Object3D();
        slTarget.position.set(0, -4.5, 0);
        targetG.add(slTarget);
        slSpot.target = slTarget;
        targetG.add(slSpot);

        let slPh = 0, slCur = 0, slNextDip = 1.6, slDipT = 0;
        HKP.attachElectronicFX(root, {
          id: 'streetLampPower', label: '路灯真实光照开关',
          onTrigger(api) {
            if (tier <= 1) {
              if (api.state === 'on') { api.state = 'idle'; api.statusText = '路灯断电'; api.audioHint = 'lamp_switch_off'; }
              else { api.state = 'on'; api.statusText = '路灯点亮（真实暖橘聚光照射地面）'; api.audioHint = 'streetlamp_hum_on'; }
            } else {
              if (api.state === 'flicker') { api.state = 'idle'; api.statusText = '关闭半损路灯'; api.audioHint = 'lamp_switch_off'; }
              else { api.state = 'flicker'; slDipT = 0; slNextDip = 0.7; api.statusText = 'T2 镇流器老化：昏暗暖光伴随偶发电压不稳眨眼'; api.audioHint = 'streetlamp_flicker'; }
            }
          },
          onReset() { slCur = 0; slBulbMat.emissiveIntensity = 0; innerBowlMat.emissiveIntensity = 0; slSpot.intensity = 0; },
          onUpdate(dt, api) {
            slPh += dt;
            const uNight = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
              ? Number(window.HKWeatherUniforms.uNightMix.value) || 0
              : 0;
            let target = 0;
            if (api.state === 'on') {
              target = 1.0 + Math.sin(slPh * 2.4) * 0.025;
            } else if (api.state === 'flicker') {
              slNextDip -= dt;
              if (slNextDip <= 0) {
                slDipT = 0.42;
                slNextDip = 1.45 + (Math.sin(slPh * 3.7) * 0.5 + 0.5) * 1.9;
              }
              if (slDipT > 0) {
                slDipT -= dt;
                target = (slDipT > 0.26 || (slDipT > 0.08 && slDipT < 0.16)) ? 0.12 : 0.72;
              } else {
                target = 0.62 + Math.sin(slPh * 4.3) * 0.05;
              }
            } else if (uNight > 0.15) {
              // 深夜自动点亮昭和暖橘路灯光岛（柔和地面漫反射）
              target = uNight * (tier <= 1 ? 0.85 : (0.58 + Math.sin(slPh * 3.9) * 0.04));
            }
            slCur += (target - slCur) * Math.min(1, dt * 16);
            slBulbMat.emissiveIntensity = slCur * 2.4;
            innerBowlMat.emissive.setHex(0xffb454);
            innerBowlMat.emissiveIntensity = slCur * 0.65;
            slSpot.intensity = slCur * 10.5;
          }
        });
        return bulb;
      } else {
        // 碎裂残余金属灯头螺口 + 歪斜灯丝架
        cylinder(targetG, rustMat, [0, -0.025, 0], [0, 0.012, 0], 0.028, 6);
        cylinder(targetG, darkMetalMat, [0, -0.050, 0], [0.012, -0.022, 0.006], 0.005, 6);
        if (!allowElectric) return outerCone;
        const slSpark = HKP.createSparkFx(targetG, 0, -0.04, 0);
        if (slSpark && slSpark.group) slSpark.group.userData.noBatch = true;
        const slSparkLight = HKProps.createManagedPointLight(0x9be2ff, 0, 1.6, 2.0);
        slSparkLight.position.set(0, -0.08, 0);
        targetG.add(slSparkLight);

        const pivotNode = swingPivot || targetG;
        _spDyn.push(pivotNode);
        let slSwAmp = 0, slSwT = 0, spFlash = 0;
        HKP.attachElectronicFX(root, {
          id: 'streetLampBroken', label: '触碰碎裂灯头/断线',
          onTrigger(api) {
            slSwAmp = Math.min(0.32, slSwAmp + 0.22);
            if (api.clickCount === 1) {
              api.state = 'sparked'; slSpark.burst(1.2); spFlash = 0.45;
              api.statusText = 'T3 断口短路：爆出一簇真实电弧闪光，悬线连同灯罩整体摇摆';
              api.audioHint = 'wire_spark_short';
            } else {
              api.state = 'sway';
              api.statusText = `电线已彻底断电，悬线连同灯罩整体物理摇晃（第 ${api.clickCount} 次）`;
              api.audioHint = 'metal_shade_creak';
            }
          },
          onReset() { slSwAmp = 0; spFlash = 0; slSparkLight.intensity = 0; pivotNode.rotation.set(0, 0, 0); },
          onUpdate(dt) {
            slSpark.update(dt); slSwT += dt;
            if (spFlash > 0) {
              spFlash = Math.max(0, spFlash - dt);
              slSparkLight.intensity = (Math.sin(spFlash * 95) > -0.1 ? 6.5 : 0.8) * (spFlash / 0.45);
            } else {
              slSparkLight.intensity = 0;
            }
            if (slSwAmp > 0.002) {
              slSwAmp *= Math.exp(-dt * 1.15);
              pivotNode.rotation.z = Math.sin(slSwT * 5.2) * slSwAmp;
              pivotNode.rotation.x = Math.cos(slSwT * 4.1) * slSwAmp * 0.35;
            } else {
              pivotNode.rotation.z *= Math.max(0, 1 - dt * 5);
              pivotNode.rotation.x *= Math.max(0, 1 - dt * 5);
            }
          }
        });
        return outerCone;
      }
    }

    // 2) 构建头部（灯头 / 圆形站牌 / 警示牌顶帽）
    function buildHeadInto(targetG, localY, isDamagedHead, isDetachedOnGround, allowElectric = true) {
      if (variant === 'busStop') {
        if (isDetachedOnGround) {
          // 脱落平躺地面圆盘（以圆盘中心为原点）
          const discG = group(targetG, 0, localY, 0);
          const drum = cylinder(discG, M.cream, [0, 0, -0.022], [0, 0, 0.022], 0.236, 12);
          drum.rotation.x = Math.PI * 0.5;
          torus(discG, redRimMat, 0, 0, 0.022, 0.240, 0.015, 6);
          torus(discG, redRimMat, 0, 0, -0.022, 0.240, 0.015, 6);
          const faceMat = makeBusStopDiscMat();
          const f1 = mesh(new T.CircleGeometry(0.228, 12), faceMat, discG, false, true); f1.position.z = 0.027;
          const f2 = mesh(new T.CircleGeometry(0.228, 12), faceMat, discG, false, true); f2.position.z = -0.027; f2.rotation.y = Math.PI;
          spCols.push(HKP.colliderCylinder('bus_disc_fallen', [0, 0, -0.032], [0, 0, 0.032], 0.252, { node: discG }));
          return discG;
        }
        // 在杆上：以立柱顶端抱箍为旋转枢轴（localY = 立柱顶端），headDamage 绕抱箍歪斜绝不穿模/脱节！
        const pivotG = group(targetG, 0, localY, 0);
        // 底部抱箍固定套在立柱顶端
        cylinder(pivotG, tier >= 2 ? rustMat : poleMat, [0, -0.035, 0], [0, 0.030, 0], poleR + 0.010, 6);
        const tiltG = group(pivotG, 0, 0.020, 0);
        if (isDamagedHead) {
          tiltG.rotation.z = -0.36;
          tiltG.rotation.y = 0.18;
        }
        // 连接短颈 + 圆盘本体（圆盘底缘高于抱箍 0.015，完全不撞立柱）
        cylinder(tiltG, poleMat, [0, -0.010, 0], [0, 0.040, 0], 0.022, 6);
        const discG = group(tiltG, 0, 0.265, 0);
        const drum = cylinder(discG, M.cream, [0, 0, -0.022], [0, 0, 0.022], 0.236, 12);
        drum.rotation.x = Math.PI * 0.5;
        torus(discG, redRimMat, 0, 0, 0.022, 0.240, 0.015, 6);
        torus(discG, redRimMat, 0, 0, -0.022, 0.240, 0.015, 6);
        const faceMat = makeBusStopDiscMat();
        const frontFace = mesh(new T.CircleGeometry(0.228, 12), faceMat, discG, false, true);
        frontFace.position.z = 0.027;
        const backFace = mesh(new T.CircleGeometry(0.228, 12), faceMat, discG, false, true);
        backFace.position.z = -0.027;
        backFace.rotation.y = Math.PI;
        spCols.push(HKP.colliderCylinder('bus_disc', [0, 0, -0.032], [0, 0, 0.032], 0.252, { node: discG }));
        return pivotG;
      } else if (variant === 'warningSign') {
        if (!isDetachedOnGround) {
          cylinder(targetG, poleMat, [0, localY, 0], [0, localY + 0.045, 0], poleR * 1.18, 8);
        }
        return targetG;
      } else {
        if (isDetachedOnGround) {
          // 脱落到地面的独立灯罩（已彻底断电，严禁通电/冒火花！）
          const shadeG = group(targetG, 0, localY, 0);
          buildLampShade(shadeG, true, null, false);
          return shadeG;
        }
        const { armG, tipPos } = buildLampArm(targetG, localY);
        if (isDamagedHead) {
          // 以灯臂末端管口为统一单摆枢轴：黑色悬线与灯罩全部挂在 hangPivot 下，摇晃时线与灯罩严格同步联动！
          const hangPivot = group(armG, tipPos.x, tipPos.y, tipPos.z, 'sl_hangPivot');
          const lampG = group(hangPivot, 0.006, -0.21, 0.018);
          lampG.rotation.set(0.16, 0.12, 0.34);
          curve(hangPivot, darkMetalMat, [
            [0, 0, 0],
            [-0.012, -0.055, 0.008],
            [-0.024, -0.105, 0.016]
          ], 0.0065, 6, 4);
          buildLampShade(lampG, true, hangPivot, allowElectric);
        } else {
          const lampG = group(armG, tipPos.x, tipPos.y - 0.105, tipPos.z);
          buildLampShade(lampG, false, null, allowElectric);
        }
        return armG;
      }
    }

    function buildSignInto(targetG, localY, isDamagedSign, isDetachedOnGround) {
      if (variant === 'busStop') {
        const boxZ = isDetachedOnGround ? 0 : (poleR + 0.036); // 背面在 poleR+0.013，绝不插杆
        const boxG = group(targetG, 0, localY, boxZ);
        if (isDamagedSign && !isDetachedOnGround) {
          // 仅绕 Z 轴侧歪 + 极微 Y 偏转，彻底杜绝向 -Z 倒插进立柱！
          boxG.rotation.z = -0.26;
          boxG.rotation.y = 0.06;
        }
        box(boxG, accentMat, 0, 0, 0, 0.34, 0.44, 0.044);
        const ttFace = mesh(new T.PlaneGeometry(0.28, 0.36), makeTimetableMat(), boxG, false, true);
        ttFace.position.z = 0.026; // 距前表面 0.022 有 4mm 台阶 + polygonOffset
        // 背面加强筋
        box(boxG, tier >= 2 ? rustMat : steelMat, 0, 0.14, -0.024, 0.26, 0.022, 0.008, false);
        box(boxG, tier >= 2 ? rustMat : steelMat, 0, -0.14, -0.024, 0.26, 0.022, 0.008, false);
        if (!isDetachedOnGround) {
          for (const cy of [-0.14, 0.14]) {
            cylinder(boxG, tier >= 2 ? rustMat : steelMat, [0, cy, -boxZ], [0, cy, -0.022], 0.013, 6);
          }
        }
        spCols.push({ id: isDetachedOnGround ? 'timetable_fallen' : 'timetable_box', kind: 'solid', shape: 'obb', box: [-0.175, 0.175, -0.225, 0.225, -0.028, 0.028], node: boxG });
        return boxG;
      } else if (variant === 'warningSign') {
        const plateZ = isDetachedOnGround ? 0 : (poleR + 0.028); // 背面在 poleR+0.017，彻底远离立柱
        const plateG = group(targetG, 0, localY, plateZ);
        if (isDamagedSign && !isDetachedOnGround) {
          // 严格只绕 Z 轴倾斜（绝不绕 X 轴向立柱后倾穿模！）
          plateG.rotation.z = -0.36;
          plateG.rotation.y = 0.07;
        }
        box(plateG, accentMat, 0, 0, 0, 0.54, 0.54, 0.022);
        const faceMat = makeWarningSignMat();
        const front = mesh(new T.PlaneGeometry(0.49, 0.49), faceMat, plateG, false, true);
        front.position.z = 0.015; // 距前表面 0.011 有 4mm 间距 + polygonOffset
        // 背面双横向镀锌槽钢加强筋
        for (const cy of [-0.15, 0.15]) {
          box(plateG, tier >= 2 ? rustMat : steelMat, 0, cy, -0.015, 0.44, 0.026, 0.010, false);
        }
        if (!isDetachedOnGround) {
          // 固定在立柱上的 U 型抱箍连接块（仅挂在未歪斜一侧或随牌面紧贴）
          for (const cy of [-0.15, 0.15]) {
            box(plateG, tier >= 2 ? rustMat : poleMat, 0, cy, -plateZ * 0.52, 0.088, 0.026, plateZ * 0.85, true);
          }
        }
        spCols.push({ id: isDetachedOnGround ? 'warning_plate_fallen' : 'warning_plate', kind: 'solid', shape: 'obb', box: [-0.275, 0.275, -0.275, 0.275, -0.020, 0.020], node: plateG });
        return plateG;
      } else {
        // 路灯杆编号牌（带印刷字样与上下抱箍）
        const idZ = isDetachedOnGround ? 0 : (poleR + 0.014);
        const idG = group(targetG, 0, localY, idZ);
        if (isDamagedSign && !isDetachedOnGround) idG.rotation.z = 0.22;
        box(idG, steelMat, 0, 0, 0, 0.135, 0.245, 0.012);
        const idFace = mesh(new T.PlaneGeometry(0.122, 0.230), makeLampIdMat(), idG, false, true);
        idFace.position.z = 0.009;
        if (!isDetachedOnGround) {
          for (const cy of [-0.08, 0.08]) {
            cylinder(idG, tier >= 2 ? rustMat : steelMat, [0, cy, -idZ], [0, cy, -idZ + 0.001], poleR + 0.005, 6);
          }
        }
        spCols.push({ id: 'lamp_id_plate', kind: 'solid', shape: 'obb', box: [-0.072, 0.072, -0.126, 0.126, -0.012, 0.012], node: idG });
        return idG;
      }
    }

    // 注意：busStop 的 headY 统一设为 poleH（抱箍枢轴位置），圆盘在枢轴上方 +0.285
    const headY = poleH;
    const signY = variant === 'streetLamp' ? 2.05 : (variant === 'busStop' ? 1.24 : 1.78);

    // ==================== 按 5 种确定性损毁形态组装（同步绑定真实 3D 胶囊/圆柱杆件碰撞体） ====================
    if (dMode === 'snappedPole') {
      const stumpTop = baseTopY + 0.24;
      cylinder(poleG, poleMat, [0, baseTopY - 0.02, 0], [0, stumpTop, 0], poleR, 8);
      _addBrokenPipeCap(poleG, rustMat, darkMetalMat, V(0, stumpTop, 0), V(0, 1, 0), poleR, rn);
      spCols.push(HKP.colliderCylinder('pole_stump', [0, baseTopY - 0.01, 0], [0, stumpTop + 0.01, 0], poleR + 0.008));

      const fallenTop = group(fallenG, 0.26, 0, 0.16, 'post_fallenTop');
      const remLen = poleH - stumpTop;
      cylinder(fallenTop, poleMat, [0, 0, 0], [0, remLen, 0], poleR, 8);
      _addBrokenPipeCap(fallenTop, rustMat, darkMetalMat, V(0, 0, 0), V(0, -1, 0), poleR, rn);
      buildHeadInto(fallenTop, headY - stumpTop, true, false, false);
      buildSignInto(fallenTop, signY - stumpTop, false, false);
      fallenTop.rotation.order = 'YXZ';
      if (variant === 'streetLamp') {
        // 弯臂侧卧贴地（绕杆轴旋转让弯臂近似水平贴地，并微调倾角使断口与灯罩边沿两点稳固着地，0 悬空！）
        fallenTop.rotation.y = -1.15;
        fallenTop.rotation.x = -Math.PI * 0.5 + 0.055;
        fallenTop.rotation.z = 0.08;
      } else {
        fallenTop.rotation.y = -1.25;
        fallenTop.rotation.x = -Math.PI * 0.5;
      }
      HKP.snapToGround(fallenTop, 0);
      // 彻底修复截图 6：整根倒地断杆挂在 fallenTop 上生成全长 3D 胶囊体（弯臂与灯罩已由 buildHeadInto 同步挂入！）
      spCols.push(HKP.colliderCapsule('fallen_pole', [0, 0, 0], [0, remLen, 0], poleR + 0.008, { node: fallenTop }));

    } else if (dMode === 'bentNeck') {
      // 模式 2：中上段折弯 + 折点无缝弯头球过渡（彻底消除三角裂口）
      cylinder(poleG, poleMat, [0, baseTopY - 0.02, 0], [0, bendY, 0], poleR, 8);
      const joint = mesh(new T.SphereGeometry(poleR * 1.04, 6, 4), poleMat, poleG, true, true);
      joint.position.set(0, bendY, 0);
      const crease = torus(poleG, rustMat, 0, bendY, 0, poleR * 1.02, 0.008, 6);
      crease.rotation.x = Math.PI * 0.5;
      crease.rotation.y = -0.36;

      const upperPiv = group(poleG, 0, bendY, 0);
      upperPiv.rotation.z = -0.72;
      cylinder(upperPiv, poleMat, [0, 0, 0], [0, poleH - bendY, 0], poleR * 0.96, 8);
      spCols.push(HKP.colliderCylinder('pole_lower', [0, baseTopY - 0.01, 0], [0, bendY, 0], poleR + 0.008));
      spCols.push(HKP.colliderCapsule('pole_upper_bent', [0, 0, 0], [0, poleH - bendY, 0], poleR + 0.008, { node: upperPiv }));

      const headPiv = group(headG, 0, bendY, 0); headPiv.rotation.z = -0.72;
      buildHeadInto(headPiv, headY - bendY, false, false, false);
      if (signY >= bendY) {
        const signPiv = group(signG, 0, bendY, 0); signPiv.rotation.z = -0.72;
        buildSignInto(signPiv, signY - bendY, false, false);
      } else {
        buildSignInto(signG, signY, false, false);
      }

    } else if (dMode === 'strippedRuin') {
      const tiltA = -0.16;
      const pPiv = group(poleG, 0, baseTopY, 0); pPiv.rotation.z = tiltA;
      cylinder(pPiv, poleMat, [0, -0.02, 0], [0, poleH - baseTopY, 0], poleR, 8);
      spCols.push(HKP.colliderCapsule('pole_main', [0, 0, 0], [0, poleH - baseTopY, 0], poleR + 0.008, { node: pPiv }));
      if (variant === 'streetLamp') {
        // 完整复用 buildLampArm（含斜撑与封口管塞）+ 垂落断线；灯罩掉在地上且无多余电线
        const hPiv = group(headG, 0, baseTopY, 0); hPiv.rotation.z = tiltA;
        const { tipPos } = buildLampArm(hPiv, poleH - baseTopY);
        curve(hPiv, darkMetalMat, [
          [tipPos.x, poleH - baseTopY + tipPos.y, 0],
          [tipPos.x + 0.02, poleH - baseTopY + tipPos.y - 0.14, 0.02],
          [tipPos.x - 0.01, poleH - baseTopY + tipPos.y - 0.28, 0.03]
        ], 0.006, 6, 4);
        const sPiv = group(signG, 0, baseTopY, 0); sPiv.rotation.z = tiltA;
        buildSignInto(sPiv, signY - baseTopY, true, false);
        // 掉落灯罩以宽大口沿平扣/微斜侧卧地面（已彻底断电，禁止通电/电火花交互！）
        const fShade = group(fallenG, 0.44, 0, 0.28);
        buildHeadInto(fShade, 0, true, true, false);
        fShade.rotation.order = 'YXZ';
        fShade.rotation.set(Math.PI - 0.52, 0.45, 0.0);
        HKP.snapToGround(fShade, 0);
      } else if (variant === 'busStop') {
        // 立柱顶端留空抱箍，站牌圆盘平躺地面，时刻表歪斜保留
        const hPiv = group(headG, 0, baseTopY, 0); hPiv.rotation.z = tiltA;
        cylinder(hPiv, rustMat, [0, poleH - baseTopY - 0.035, 0], [0, poleH - baseTopY + 0.030, 0], poleR + 0.010, 6);
        const sPiv = group(signG, 0, baseTopY, 0); sPiv.rotation.z = tiltA;
        buildSignInto(sPiv, signY - baseTopY, true, false);
        const fDisc = group(fallenG, 0.34, 0, 0.26);
        buildHeadInto(fDisc, 0, false, true);
        fDisc.rotation.order = 'YXZ'; fDisc.rotation.y = 0.4; fDisc.rotation.x = Math.PI * 0.5;
        HKP.snapToGround(fDisc, 0);
      } else {
        const hPiv = group(headG, 0, baseTopY, 0); hPiv.rotation.z = tiltA;
        buildHeadInto(hPiv, headY - baseTopY, false, false);
        for (const cy of [signY - baseTopY - 0.15, signY - baseTopY + 0.15]) {
          box(hPiv, rustMat, 0, cy, 0.024, 0.09, 0.024, 0.044, true);
        }
        const fPlate = group(fallenG, 0.32, 0, 0.30);
        buildSignInto(fPlate, 0, false, true);
        fPlate.rotation.order = 'YXZ'; fPlate.rotation.y = -0.35; fPlate.rotation.x = -Math.PI * 0.5;
        HKP.snapToGround(fPlate, 0);
      }

    } else {
      const tiltA = dMode === 'leaning' ? -0.32 : 0;
      if (variant === 'streetLamp' && dMode === 'leaning') {
        // 套筒顶端受力弯折变形环（枢轴在套筒顶 y=0.55，彻底避免主杆穿出套筒侧面！）
        const collar = torus(baseG, rustMat, 0, baseTopY, 0, poleR * 1.15, 0.012, 6);
        collar.rotation.x = Math.PI * 0.5;
      }
      const pPiv = group(poleG, 0, baseTopY, 0); pPiv.rotation.z = tiltA;
      cylinder(pPiv, poleMat, [0, -0.015, 0], [0, poleH - baseTopY, 0], poleR, 8);
      // 彻底修复截图 7 & 8：整根主杆按真实倾角与全长挂在 pPiv 上（0 歪斜错位、0 截断！）
      spCols.push(HKP.colliderCapsule('pole_main', [0, 0, 0], [0, poleH - baseTopY, 0], poleR + 0.008, { node: pPiv }));

      const hPiv = group(headG, 0, baseTopY, 0); hPiv.rotation.z = tiltA;
      buildHeadInto(hPiv, headY - baseTopY, dMode === 'headDamage', false);

      const sPiv = group(signG, 0, baseTopY, 0); sPiv.rotation.z = tiltA;
      buildSignInto(sPiv, signY - baseTopY, dMode === 'headDamage', false);
    }

    const spParts = { base: baseG, pole: poleG, head: headG, signBoard: signG };
    if (fallenG.children.length > 0) spParts.fallenDebris = fallenG;
    else root.remove(fallenG);

    root.userData.colliders = spCols;
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Only the broken-head sway pivot animates; spark shard groups are noBatch-locked
    // above. Everything else (base, pole sections, lamp shade, sign boards) batches.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = _spDyn.filter(Boolean);

    return HKP.finalizeProp(root, spParts, 'street_municipal/streetPost', seed, weathering);
  }


  // ==================== 5. 断电自动贩卖机（vendingMachine · 真内凹橱窗/取货口 · 0 闪烁 · 0 光源 · 0 随机） ====================
  function buildVendingMachine(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'drinkTall'; // drinkTall | retroBox
    const tier = HKP.getWearTier(weathering);
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_vending_${variant}`);
    root.userData.__hkAllowGuardedFlatten = true;
    const bodyG = group(root, 0, 0, 0, 'vm_body');
    const winG = group(root, 0, 0, 0, 'vm_displayWindow');
    const drinksG = group(root, 0, 0, 0, 'vm_drinks');
    const panelG = group(root, 0, 0, 0, 'vm_panel');
    const flapG = group(root, 0, 0, 0, 'vm_flap');
    const feetG = group(root, 0, 0, 0, 'vm_feet');

    const isRetro = variant === 'retroBox';
    const W = isRetro ? 0.92 : 1.04;
    const H = isRetro ? 1.66 : 1.84;
    const D = isRetro ? 0.58 : 0.66;
    const footH = 0.055;
    const capH = 0.075; // 独立防雨顶檐高度，与主壳上下堆叠绝不共面！
    const hullH = H - capH;
    const cavD = 0.14;  // 正面真内凹深度（橱窗与取货口完全内陷，0 实心吞没！）

    const mainHex = isRetro ? 0xc84836 : 0xe4dfd2;
    const accentHex = isRetro ? 0xe8dec8 : 0xb8382c;
    const bodyMat = HKP.makeWeatheredMat(mainHex, { seed: 201, weathering, style: 'paint' });
    const accentMat = HKP.makeWeatheredMat(accentHex, { seed: 202, weathering, style: 'paint' });
    const darkMat = HKP.makeWeatheredMat(0x282b30, { seed: 203, weathering, style: 'metal', noSnow: true });
    const innerBackMat = HKP.makeWeatheredMat(0xd6d4ca, { seed: 209, weathering: weathering * 0.4, style: 'paint', noSnow: true });
    const chromeMat = HKP.makeWeatheredMat(0xb2b8be, { seed: 204, weathering, style: 'metal' });
    const glassMat = HKP.makeWeatheredMat(0x7a96a0, { seed: 205, weathering: weathering * 0.5, style: 'glass', transparent: true, opacity: 0.22, side: T.DoubleSide, noSnow: true });
    glassMat.depthWrite = false;
    const rubberMat = HKP.makeWeatheredMat(0x242528, { seed: 206, weathering, style: 'rubber' });

    // 1) 底部 4 个可调防震脚垫 + 金属螺杆
    for (const fx of [-W * 0.41, W * 0.41]) {
      for (const fz of [-D * 0.36, D * 0.36]) {
        cylinder(feetG, rubberMat, [fx, 0, fz], [fx, 0.028, fz], 0.036, 10);
        cylinder(feetG, chromeMat, [fx, 0.028, fz], [fx, footH + 0.004, fz], 0.016, 8);
      }
    }

    // 2) 分段围合主机箱（后半部实心体 + 正面左右翼板/顶梁/腰板/踢脚板 → 留出真内凹橱窗与真内凹取货腔！）
    const backD = D - cavD;
    const backCenterZ = -cavD * 0.5;
    const frontFaceZ = D * 0.5;
    const cavBackZ = frontFaceZ - cavD; // 橱窗与取货口背墙面
    // 后半部主壳（顶部止于 footH + hullH，绝不与顶檐共面！）
    box(bodyG, bodyMat, 0, footH + hullH * 0.5, backCenterZ, W, hullH, backD, true);

    // 顶部独立防雨顶檐（底面在 footH + hullH，顶面在 footH + H，0 共面 Z-fighting！）
    rounded(bodyG, accentMat, 0, footH + hullH + capH * 0.5, 0.016, W + 0.028, capH, D + 0.036, 0.014);

    // 正面开窗与取货口参数
    const sideWallW = 0.068;
    const innerW = W - sideWallW * 2;
    const winH = isRetro ? 0.56 : 0.68;
    const topBandH = 0.075;
    const winTopY = footH + hullH - topBandH;
    const winBotY = winTopY - winH;
    const winY = (winTopY + winBotY) * 0.5;

    const slotW = W - 0.24;
    const slotH = 0.26;
    const kickH = 0.11;
    const slotBotY = footH + kickH;
    const slotTopY = slotBotY + slotH;
    const slotY = (slotBotY + slotTopY) * 0.5;

    // 正面左右侧壁翼板（从 cavBackZ 延伸到 frontFaceZ）
    const wingZ = cavBackZ + cavD * 0.5;
    box(bodyG, bodyMat, -W * 0.5 + sideWallW * 0.5, footH + hullH * 0.5, wingZ, sideWallW, hullH, cavD, false);
    box(bodyG, bodyMat,  W * 0.5 - sideWallW * 0.5, footH + hullH * 0.5, wingZ, sideWallW, hullH, cavD, false);
    // 顶部楣梁（橱窗上方）
    box(bodyG, bodyMat, 0, winTopY + topBandH * 0.5, wingZ, innerW, topBandH, cavD, false);
    // 中部腰板（橱窗与取货口之间）
    const midH = winBotY - slotTopY;
    const midY = (winBotY + slotTopY) * 0.5;
    box(bodyG, bodyMat, 0, midY, wingZ, innerW, midH, cavD, false);
    // 底部踢脚板（取货口下方）
    box(bodyG, bodyMat, 0, footH + kickH * 0.5, wingZ, innerW, kickH, cavD, false);
    // 取货口左右补强侧块（收窄取货口至 slotW）
    const slotSideW = (innerW - slotW) * 0.5;
    if (slotSideW > 0.005) {
      box(bodyG, bodyMat, -(slotW * 0.5 + slotSideW * 0.5), slotY, wingZ, slotSideW, slotH, cavD, false);
      box(bodyG, bodyMat,  (slotW * 0.5 + slotSideW * 0.5), slotY, wingZ, slotSideW, slotH, cavD, false);
    }

    // 左右两侧散热百叶框 + 百叶条（两侧对称，立体边框）
    for (const sx of [-1, 1]) {
      const lx = sx * (W * 0.5 + 0.005);
      box(bodyG, darkMat, lx, footH + 0.34, -0.08, 0.010, 0.32, 0.34, false);
      for (let i = 0; i < 6; i++) {
        box(bodyG, bodyMat, sx * (W * 0.5 + 0.012), footH + 0.21 + i * 0.052, -0.08, 0.008, 0.018, 0.30, false);
      }
    }
    // 背面检修盖板与电源接线盒
    box(bodyG, darkMat, 0, footH + 0.42, -D * 0.5 - 0.006, W * 0.56, 0.46, 0.012, false);
    rounded(bodyG, chromeMat, -W * 0.22, footH + 0.26, -D * 0.5 - 0.020, 0.09, 0.11, 0.028, 0.006);

    // 3) 真内凹橱窗 + 3 排高精差异化 3D 饮料罐/瓶 + 冷热标签 + 立体按钮（严格 0 PointLight）
    // 橱窗浅灰白内腔背衬板（紧贴 cavBackZ 前方，完全可见！）
    box(winG, innerBackMat, 0, winY, cavBackZ + 0.008, innerW - 0.006, winH - 0.006, 0.012, false);
    // 橱窗四条独立铝压条（上下横条宽 innerW+0.036，左右竖条夹在上下条之间，四角 0 重叠！）
    const fz = frontFaceZ + 0.008;
    box(winG, chromeMat, 0, winTopY + 0.010, fz, innerW + 0.044, 0.022, 0.020, false);
    box(winG, chromeMat, 0, winBotY - 0.010, fz, innerW + 0.044, 0.022, 0.020, false);
    box(winG, chromeMat, -innerW * 0.5 - 0.011, winY, fz, 0.022, winH - 0.002, 0.020, false);
    box(winG, chromeMat,  innerW * 0.5 + 0.011, winY, fz, 0.022, winH - 0.002, 0.020, false);

    // 内部货架与立体饮料样品（铝罐 / PET 饮料瓶 / 咖啡短罐）
    const canPalette = [
      { body: 0xc8382c, band: 0xf2ece0, kind: 'can' },    // 可乐红罐
      { body: 0x2e74a8, band: 0xeaf2f8, kind: 'pet' },    // 运动饮料蓝瓶
      { body: 0x3e8248, band: 0xe6d892, kind: 'pet' },    // 绿茶瓶
      { body: 0xdca42e, band: 0xf8f0d8, kind: 'can' },    // 橘子汽水罐
      { body: 0x6e4228, band: 0xd4b278, kind: 'coffee' }, // 昭和罐装咖啡
      { body: 0xdad6c8, band: 0x326296, kind: 'can' },    // 乳酸饮料白罐
    ];
    const rows = isRetro ? 2 : 3;
    const cols = isRetro ? 5 : 6;
    const shelfZ = cavBackZ + 0.068;
    const shelfD = 0.095;
    const blueColdMat = HKP.makeWeatheredMat(0x286aa0, { seed: 251, weathering: weathering * 0.4, style: 'plastic', noSnow: true });
    const redHotMat = HKP.makeWeatheredMat(0xc4362a, { seed: 252, weathering: weathering * 0.4, style: 'plastic', noSnow: true });
    const btnWhiteMat = HKP.makeWeatheredMat(0xdedad0, { seed: 253, weathering: weathering * 0.5, style: 'plastic', noSnow: true });

    // 按 seed + 做旧程度程序化决定陈列饮料数量、空位("売切")、品类分布与倾倒姿态
    const vmRng = HKP.makeRng(seed * 97 + 13);
    const soldOutBtnMat = HKP.makeWeatheredMat(0x9a2620, { seed: 254, weathering: weathering * 0.5, style: 'plastic', noSnow: true });
    const stockRate = tier === 0 ? 0.90 : (tier === 1 ? 0.76 : (tier === 2 ? 0.56 : 0.34));
    const paletteShift = Math.floor(vmRng() * canPalette.length);
    const slotMask = [];
    let stockedCount = 0;
    for (let r = 0; r < rows; r++) {
      const rowFlags = [];
      for (let c = 0; c < cols; c++) {
        const present = vmRng() < stockRate;
        rowFlags.push(present);
        if (present) stockedCount++;
      }
      slotMask.push(rowFlags);
    }
    // 保底至少保留 3 罐陈列样本，避免 T3 整柜空白
    while (stockedCount < 3) {
      const rr = Math.floor(vmRng() * rows), cc = Math.floor(vmRng() * cols);
      if (!slotMask[rr][cc]) { slotMask[rr][cc] = true; stockedCount++; }
    }

    for (let r = 0; r < rows; r++) {
      const sy = winBotY + 0.055 + r * ((winH - 0.10) / rows);
      // 金属陈列隔板 + 前沿价格托条（在玻璃内侧 18mm 处，绝不碰玻璃！）
      box(drinksG, chromeMat, 0, sy - 0.007, shelfZ, innerW - 0.02, 0.012, shelfD, false);
      // 冷（上排蓝）/ 热（底层红）整条状态标条
      const isHotRow = (r === 0);
      box(drinksG, isHotRow ? redHotMat : blueColdMat, 0, sy - 0.022, shelfZ + shelfD * 0.42, innerW - 0.03, 0.012, 0.012, false);

      const rowOffset = Math.floor(vmRng() * canPalette.length);
      for (let c = 0; c < cols; c++) {
        const cx = -innerW * 0.40 + (c / Math.max(1, cols - 1)) * innerW * 0.80;
        const isPresent = slotMask[r][c];
        if (isPresent) {
          const specIdx = (paletteShift + rowOffset + c + Math.floor(vmRng() * 2)) % canPalette.length;
          const spec = canPalette[specIdx];
          const bMat = HKP.makeWeatheredMat(spec.body, { seed: 210 + r * 11 + c * 3 + (seed % 29), weathering: weathering * 0.45, style: 'paint', noSnow: true });
          const bandMat = HKP.makeWeatheredMat(spec.band, { seed: 230 + r * 11 + c * 3 + (seed % 29), weathering: weathering * 0.45, style: 'paint', noSnow: true });
          const dz = shelfZ + 0.002 + (vmRng() - 0.5) * 0.012;
          const jitterX = (vmRng() - 0.5) * 0.010;
          const itemG = group(drinksG, cx + jitterX, sy, dz);
          // 重度做旧时少量罐体出现轻微歪斜或倾倒
          if (tier >= 2 && vmRng() < (tier === 3 ? 0.38 : 0.18)) {
            itemG.rotation.z = (vmRng() > 0.5 ? 1 : -1) * (0.08 + vmRng() * 0.18);
          }

          if (spec.kind === 'pet') {
            cylinder(itemG, bMat, [0, 0, 0], [0, 0.092, 0], 0.024, 10);
            cylinder(itemG, bandMat, [0, 0.026, 0], [0, 0.068, 0], 0.0252, 10);
            const shoulder = mesh(new T.CylinderGeometry(0.011, 0.024, 0.024, 10), bMat, itemG, false, true);
            shoulder.position.set(0, 0.104, 0);
            cylinder(itemG, bandMat, [0, 0.116, 0], [0, 0.130, 0], 0.011, 8);
          } else if (spec.kind === 'coffee') {
            cylinder(itemG, bMat, [0, 0, 0], [0, 0.076, 0], 0.023, 10);
            cylinder(itemG, bandMat, [0, 0.020, 0], [0, 0.052, 0], 0.0242, 10);
            cylinder(itemG, chromeMat, [0, 0.076, 0], [0, 0.082, 0], 0.021, 10);
          } else {
            cylinder(itemG, chromeMat, [0, 0, 0], [0, 0.006, 0], 0.022, 10);
            cylinder(itemG, bMat, [0, 0.006, 0], [0, 0.102, 0], 0.024, 10);
            cylinder(itemG, bandMat, [0, 0.036, 0], [0, 0.070, 0], 0.0252, 10);
            cylinder(itemG, chromeMat, [0, 0.102, 0], [0, 0.108, 0], 0.022, 10);
          }
        }

        // 立体选品按压按钮（有货=乳白按钮，空缺=红暗“売切”按钮）
        rounded(drinksG, isPresent ? btnWhiteMat : soldOutBtnMat, cx, sy - 0.038, shelfZ + shelfD * 0.42, 0.048, 0.016, 0.014, 0.003);
      }
    }

    // 透明前玻璃面板（位于铝框中心，与货架/饮料有 >15mm 安全间隙，双面通透）
    const glPlane = mesh(new T.PlaneGeometry(innerW - 0.004, winH - 0.004), glassMat, winG, false, false);
    glPlane.position.set(0, winY, frontFaceZ + 0.006);

    // 4) 中部立体操作面板（独立凸起边框 + 立体投币/纸币/黑屏/退币组件，0 平面闪烁）
    const panelH = Math.min(0.28, midH - 0.08);
    const panelY = midY;
    // 品牌装饰腰线（贴于左右翼板之间，厚度 6mm）
    box(bodyG, accentMat, 0, panelY, frontFaceZ + 0.004, W - 0.016, panelH + 0.036, 0.008, false);
    // 独立黑色立体操作控制台底盒（凸出腰线 10mm，绝不共面！）
    rounded(panelG, darkMat, 0, panelY, frontFaceZ + 0.016, W - 0.12, panelH, 0.018, 0.006);

    // 左侧断电宣传灯箱（印刷面距控制台前表面 +4mm + polygonOffset）
    const promoW = (W - 0.16) * 0.56;
    const promoMat = HKP.makePrintMat(`vm_promo_${variant}_${wQ}`, 256, 112, (g, w, h) => {
      g.fillStyle = isRetro ? '#d8ceb4' : '#244666'; g.fillRect(0, 0, w, h);
      g.fillStyle = isRetro ? '#b83c2c' : '#c83e30'; g.fillRect(0, 0, w, 34);
      g.fillStyle = '#f4ecd8'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
      g.fillText(isRetro ? 'ひかり坂 飲料自販機' : 'つめたい · あたたかい', w * 0.5, 24);
      g.fillStyle = isRetro ? '#283430' : '#ece4d0'; g.font = 'bold 26px sans-serif';
      g.fillText('110円 · 準備中', w * 0.5, 82);
      if (tier >= 2) {
        g.fillStyle = `rgba(92,62,42,${tier === 3 ? 0.34 : 0.16})`;
        g.fillRect(0, 0, w, h);
      }
    }, { noSnow: true });
    promoMat.polygonOffset = true; promoMat.polygonOffsetFactor = -1;
    const promoX = -(W - 0.16) * 0.21;
    const promoPlane = mesh(new T.PlaneGeometry(promoW, panelH - 0.04), promoMat, panelG, false, true);
    promoPlane.position.set(promoX, panelY, frontFaceZ + 0.028);

    // 右侧立体投币/纸币/退币机构
    const coinX = (W - 0.16) * 0.26;
    const pFront = frontFaceZ + 0.025;
    // 银色投币盘 + 投币缝
    const coinDisk = cylinder(panelG, chromeMat, [coinX + 0.07, panelY + 0.045, pFront], [coinX + 0.07, panelY + 0.045, pFront + 0.012], 0.022, 12);
    coinDisk.rotation.x = Math.PI * 0.5;
    box(panelG, rubberMat, coinX + 0.07, panelY + 0.045, pFront + 0.014, 0.005, 0.024, 0.006, false);
    // 断电数码管黑屏框
    box(panelG, chromeMat, coinX - 0.03, panelY + 0.055, pFront + 0.005, 0.10, 0.038, 0.010, false);
    box(panelG, rubberMat, coinX - 0.03, panelY + 0.055, pFront + 0.011, 0.086, 0.024, 0.004, false);
    // 纸币口凸起挡檐 + 缝槽
    rounded(panelG, chromeMat, coinX - 0.03, panelY - 0.005, pFront + 0.008, 0.11, 0.032, 0.016, 0.004);
    box(panelG, rubberMat, coinX - 0.03, panelY - 0.005, pFront + 0.017, 0.082, 0.007, 0.005, false);
    // 退币旋钮 + 零钱取口凹槽
    cylinder(panelG, chromeMat, [coinX + 0.07, panelY - 0.015, pFront], [coinX + 0.07, panelY - 0.015, pFront + 0.016], 0.012, 8);
    box(panelG, rubberMat, coinX + 0.02, panelY - 0.068, pFront + 0.004, 0.11, 0.046, 0.010, false);

    // 5) 下部真内凹取货腔体 + 独立顶部铰接挡板 flap（0 穿模）
    // 取货腔内壁（顶/底/背）
    box(bodyG, darkMat, 0, slotY, cavBackZ + 0.012, slotW, slotH, 0.016, false);
    box(bodyG, darkMat, 0, slotBotY + 0.008, cavBackZ + cavD * 0.5, slotW, 0.016, cavD - 0.008, false);
    box(bodyG, darkMat, 0, slotTopY - 0.008, cavBackZ + cavD * 0.5, slotW, 0.016, cavD - 0.008, false);
    // 外框装饰边（与取货腔口错开不重叠）
    box(bodyG, chromeMat, 0, slotTopY + 0.008, frontFaceZ + 0.006, slotW + 0.028, 0.016, 0.016, false);
    box(bodyG, chromeMat, 0, slotBotY - 0.008, frontFaceZ + 0.006, slotW + 0.028, 0.016, 0.016, false);
    // 可掀动取货挡板 + 真实橱窗冷白荧光灯(decay=2 柔光) + 多罐持续掉落地面（无兜子、不消失、0 穿模！）
    const flapPivot = group(flapG, 0, slotTopY - 0.020, frontFaceZ - 0.012);
    cylinder(flapPivot, chromeMat, [-slotW * 0.46, 0, 0], [slotW * 0.46, 0, 0], 0.007, 8);
    rounded(flapPivot, chromeMat, 0, -slotH * 0.43, 0, slotW - 0.024, slotH - 0.044, 0.014, 0.004);
    box(flapPivot, darkMat, 0, -slotH * 0.72, 0.009, slotW * 0.42, 0.020, 0.006, false);

    const vmGlowMat = new T.MeshBasicMaterial({ color: 0xffebd0, transparent: true, opacity: tier <= 1 ? 0.34 : (tier === 2 ? 0.16 : 0.0) });
    mesh(new T.PlaneGeometry(innerW - 0.02, winH - 0.02), vmGlowMat, winG, false, false).position.set(0, winY, cavBackZ + 0.017);
    // 正面定向 SpotLight（昭和暖奶油色，仅照亮橱窗前方地面，杜绝背面铁皮墙体透光穿帮！）
    const vmLightTarget = new T.Object3D();
    vmLightTarget.position.set(0, winY - 0.72, frontFaceZ + 2.10);
    winG.add(vmLightTarget);
    const vmLight = HKProps.createManagedSpotLight(0xffdaa2, tier <= 1 ? 3.2 : (tier === 2 ? 1.8 : 0), 4.6, Math.PI * 0.40, 0.92, 1.8);
    vmLight.position.set(0, winY, frontFaceZ + 0.04);
    vmLight.userData.lightPriority = 10;
    vmLight.target = vmLightTarget;
    winG.add(vmLight);

    // 地面持久化多罐掉落容器（每掉 1 罐都会真实落地滚动并保留在地面，不消失！）
    const dropCanG = group(root, 0, 0, 0, 'vm_dispensedCans');
    const vmCanPalette = [0xc8382c, 0x2e8656, 0x2c6ca8, 0x9c6230, 0xd89e28, 0xc24868];
    const droppedCans = []; // { mesh, vx, vy, vz, yaw, phase, bounces }
    const maxCans = tier <= 1 ? 8 : (tier === 2 ? 3 : 2);
    let vmShake = 0, vmFlickT = 0, vmPh = 0, flapAngle = 0, dispensedCount = 0;

    const spawnGroundCan = () => {
      const idx = dispensedCount++;
      const cG = group(dropCanG, (Math.sin(idx * 2.7 + seed) * 0.14), slotBotY + 0.036, frontFaceZ - 0.04, `vm_can_${idx}`);
      const cHex = vmCanPalette[(idx + seed) % vmCanPalette.length];
      const cMat = HKP.makeWeatheredMat(cHex, { seed: 300 + idx * 17, weathering: tier >= 3 ? 0.82 : 0.14, style: 'paint', noSnow: true });
      cylinder(cG, cMat, [-0.055, 0, 0], [0.055, 0, 0], 0.032, 14);
      cylinder(cG, chromeMat, [-0.060, 0, 0], [-0.055, 0, 0], 0.030, 12);
      cylinder(cG, chromeMat, [ 0.055, 0, 0], [ 0.060, 0, 0], 0.030, 12);
      const spreadX = (Math.sin(idx * 2.1 + 0.5) * 0.42);
      const spreadZ = 1.05 + (idx % 3) * 0.24;
      droppedCans.push({
        node: cG,
        vx: spreadX,
        vy: 0.0,
        vz: spreadZ,
        yaw: Math.sin(idx * 3.1) * 0.65,
        bounces: 0,
        settled: false
      });
      if (Array.isArray(root.userData.colliders)) {
        root.userData.colliders.push(HKP.colliderCylinder(`dropped_can_${idx}`, [-0.06, 0, 0], [0.06, 0, 0], 0.032, { node: cG }));
      }
    };

    HKP.attachElectronicFX(root, {
      id: 'vendingMachine', label: '贩卖机购饮/摇晃掉罐',
      onTrigger(api) {
        if (tier <= 1) {
          if (dispensedCount < maxCans) {
            spawnGroundCan();
            api.state = 'dispensed';
            api.statusText = `正常购饮（已掉落 ${dispensedCount} 罐）：饮料撞开挡板直接落到地面滚动！`;
            api.audioHint = 'vending_dispense_ok';
          } else {
            api.state = 'soldOut';
            api.statusText = `本批 ${maxCans} 罐已全部售罄落地（点重置清空地面饮料）`;
            api.audioHint = 'vending_empty_rattle';
          }
        } else if (tier === 2) {
          vmShake = 0.55; vmFlickT = 1.2;
          if (dispensedCount < maxCans && api.clickCount >= 2 && api.clickCount % 2 === 0) {
            spawnGroundCan();
            api.state = 'dispensed';
            api.statusText = `T2 用力摇晃成功！已震落 ${dispensedCount}/${maxCans} 罐饮料到地面！`;
            api.audioHint = 'vending_shake_drop';
          } else if (dispensedCount < maxCans) {
            api.state = 'jammed';
            api.statusText = `T2 卡货晃动（第 ${api.clickCount} 次）：机身震动，再摇 1 下即可震落下一罐！`;
            api.audioHint = 'vending_shake_jam';
          } else {
            api.state = 'soldOut';
            api.statusText = `T2 卡货已全部震空（地面共 ${dispensedCount} 罐），仅剩空响`;
            api.audioHint = 'vending_empty_rattle';
          }
        } else {
          vmShake = 0.65;
          if (dispensedCount < maxCans && api.clickCount >= 2 && api.clickCount % 2 === 0) {
            spawnGroundCan();
            api.state = 'dispensed';
            api.statusText = `T3 猛摇成功！已从废墟机内震落 ${dispensedCount}/${maxCans} 罐陈年汽水到地面！`;
            api.audioHint = 'vending_ruin_drop';
          } else if (dispensedCount < maxCans) {
            api.state = 'shaking';
            api.statusText = `T3 废墟摇晃（第 ${api.clickCount} 次）：内部传出金属罐滚动声，再摇 1 下震出！`;
            api.audioHint = 'vending_ruin_shake';
          } else {
            api.state = 'soldOut';
            api.statusText = `T3 库存彻底震空（地面共 ${dispensedCount} 罐），仅剩锈板空响`;
            api.audioHint = 'vending_empty_rattle';
          }
        }
      },
      onReset() {
        vmShake = 0; vmFlickT = 0; flapAngle = 0; dispensedCount = 0;
        while (dropCanG.children.length) dropCanG.remove(dropCanG.children[0]);
        droppedCans.length = 0;
        if (Array.isArray(root.userData.colliders)) {
          root.userData.colliders = root.userData.colliders.filter((c) => c && !String(c.id).startsWith('dropped_can_'));
        }
        flapPivot.rotation.x = 0; bodyG.rotation.z = 0;
        vmGlowMat.opacity = tier <= 1 ? 0.32 : (tier === 2 ? 0.14 : 0);
        vmLight.intensity = tier <= 1 ? 3.2 : (tier === 2 ? 1.25 : 0);
      },
      onUpdate(dt, api) {
        vmPh += dt;
        if (vmShake > 0) {
          vmShake = Math.max(0, vmShake - dt);
          const a = Math.sin(vmShake * 42) * 0.028 * (vmShake / 0.65);
          bodyG.rotation.z = a; winG.rotation.z = a; drinksG.rotation.z = a; panelG.rotation.z = a; flapG.rotation.z = a;
        } else {
          bodyG.rotation.z = winG.rotation.z = drinksG.rotation.z = panelG.rotation.z = flapG.rotation.z = 0;
        }
        // 更新所有已掉落的罐体：先沿出货槽冲开挡板滚出前缘，越过前缘后自由落体砸地弹跳、散开滚动并永久停留在地面 y=0.032！
        let pushingFlap = false;
        for (const c of droppedCans) {
          if (c.settled) continue;
          if (c.node.position.z < frontFaceZ + 0.04) {
            // 沿出货口槽底滑出，不穿底板！
            c.node.position.z += c.vz * dt;
            c.node.position.x += c.vx * 0.25 * dt;
            c.node.rotation.x += (c.vz * dt) / 0.032;
            pushingFlap = true;
          } else {
            // 越过出货口前缘后自由落体砸向地面并弹跳前滚
            c.vy -= 9.8 * dt;
            c.node.position.x += c.vx * dt;
            c.node.position.y += c.vy * dt;
            c.node.position.z += c.vz * dt;
            c.node.rotation.x += (c.vz * dt) / 0.032;
            c.node.rotation.y += (c.yaw - c.node.rotation.y) * Math.min(1, dt * 4);
            if (c.node.position.z < frontFaceZ + 0.08 && c.node.position.y > 0.12) pushingFlap = true;
            if (c.node.position.y <= 0.032) {
              c.node.position.y = 0.032;
              if (c.bounces < 2 && Math.abs(c.vy) > 0.42) {
                c.vy = -c.vy * 0.36; c.bounces++;
                c.vz *= 0.72; c.vx *= 0.75;
              } else {
                c.vy = 0;
                c.vz *= Math.exp(-dt * 3.4);
                c.vx *= Math.exp(-dt * 3.8);
                if (Math.hypot(c.vx, c.vz) < 0.015) c.settled = true;
              }
            }
          }
        }
        const targetFlap = pushingFlap ? -1.05 : (vmShake > 0.05 ? -Math.abs(Math.sin(vmShake * 24)) * 0.16 : 0);
        flapAngle += (targetFlap - flapAngle) * Math.min(1, dt * 18);
        flapPivot.rotation.x = flapAngle;

        // 真实橱窗灯管光照（接入统一 uNightMix 夜间曲线，decay=2 柔和不爆白）
        const uNightVm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
          ? Number(window.HKWeatherUniforms.uNightMix.value) || 0
          : 0;
        if (tier <= 1) {
          vmGlowMat.opacity = 0.28 + 0.26 * uNightVm;
          vmLight.intensity = 2.0 + 2.4 * uNightVm;
        } else if (tier === 2) {
          const dip = vmFlickT > 0 ? (Math.sin(vmFlickT * 22) > 0 ? 1.0 : 0.22) : (Math.sin(vmPh * 2.1) > -0.92 ? 0.85 : 0.32);
          if (vmFlickT > 0) vmFlickT = Math.max(0, vmFlickT - dt);
          vmGlowMat.opacity = (0.20 + 0.28 * uNightVm) * dip;
          vmLight.intensity = (1.1 + 2.1 * uNightVm) * dip;
        } else {
          vmGlowMat.opacity = 0; vmLight.intensity = 0;
        }
      }
    });

    // 显式精雕碰撞体（v3.2）：机身 OBB + 每次震落到地面的饮料罐实时追加圆柱碰撞体
    root.userData.__hkDynamicParts = [bodyG, winG, drinksG, panelG, flapG, flapPivot, dropCanG];
    root.userData.colliders = [
      { id: 'cabinet', kind: 'solid', shape: 'obb', box: [-W * 0.5 - 0.016, W * 0.5 + 0.016, 0.0, H + footH, -D * 0.5 - 0.020, D * 0.5 + 0.020] },
    ];
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, displayWindow: winG, drinks: drinksG, panel: panelG, flap: flapG, feet: feetG, dispensedCan: dropCanG }, 'street_municipal/vendingMachine', seed, weathering);
  }

  // ==================== 6. 街角标志设施（streetLandmarks · 0 穿模 · 0 闪烁 · 0 随机） ====================
  function buildStreetLandmarks(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'convexMirror'; // convexMirror | postBoxRound | postBoxSquare | fireHydrant | roadBollard | streetPlanter
    const tier = HKP.getWearTier(weathering);
    const wQ = HKP.quantizeWeathering(weathering);
    const rn = HKP.makeRng(seed * 733 + variant.length * 41);

    const root = HKP.createPropRoot(parent, opts, opts.name || `prop_landmark_${variant}`, 'street_municipal/streetLandmarks');
    const baseG = group(root, 0, 0, 0, 'lm_base');
    const postG = group(root, 0, 0, 0, 'lm_post');
    const bodyG = group(root, 0, 0, 0, 'lm_body');
    const detailG = group(root, 0, 0, 0, 'lm_detail');

    const concMat = HKP.makeWeatheredMat(0x9a9992, { seed: 301, weathering, style: 'concrete' });
    const steelMat = HKP.makeWeatheredMat(0x889096, { seed: 302, weathering, style: 'metal' });
    const redMat = HKP.makeWeatheredMat(0xc43628, { seed: 303, weathering, style: 'paint' });
    const darkMat = HKP.makeWeatheredMat(0x2e3136, { seed: 304, weathering, style: 'metal', noSnow: true });

    let mirrorHeadG = null;
    if (variant === 'convexMirror') {
      // 道路凸面镜（カーブミラー）：遮雨罩精确朝上 + 双面材质 + 背面双抱箍斜撑无缝连接
      const orangeMat = HKP.makeWeatheredMat(0xde6e22, { seed: 305, weathering, style: 'paint' });
      const orangeDoubleMat = HKP.makeWeatheredMat(0xde6e22, { seed: 305, weathering, style: 'paint', side: T.DoubleSide });
      const poleMat = HKP.makePrintMat(`mirror_pole_${wQ}`, 64, 256, (g, w, h) => {
        g.fillStyle = '#d4a62a'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#242628';
        for (let y = 0; y < h; y += 44) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 18); g.lineTo(w, y + 36); g.lineTo(0, y + 18); g.closePath(); g.fill();
        }
        if (tier >= 2) { g.fillStyle = `rgba(90,68,46,${tier === 3 ? 0.36 : 0.18})`; g.fillRect(0, 0, w, h); }
      });
      const mirrorMat = HKP.makeWeatheredMat(0xb8c8d2, { seed: 306, weathering: weathering * 0.45, style: 'glass', noSnow: true });

      cylinder(baseG, concMat, [0, 0, 0], [0, 0.22, 0], 0.16, 12);
      cylinder(postG, poleMat, [0, 0.20, 0], [0, 2.48, 0], 0.044, 14);
      cylinder(postG, orangeMat, [0, 2.48, 0], [0, 2.53, 0], 0.049, 14);

      // 背面双抱箍 + 主横臂 + 角度斜撑（严密插入镜盘背座，0 悬空！）
      cylinder(detailG, steelMat, [0, 2.22, 0], [0, 2.30, 0], 0.053, 12);
      cylinder(detailG, steelMat, [0, 2.08, 0], [0, 2.13, 0], 0.052, 12);
      cylinder(detailG, steelMat, [0, 2.26, 0], [0, 2.26, 0.215], 0.022, 10);
      cylinder(detailG, steelMat, [0, 2.105, 0], [0, 2.22, 0.195], 0.014, 8);

      // 圆形橙色背壳 + 正上方遮雨帽檐 + 自然曲率凸面镜
      const mHead = group(bodyG, 0, 2.26, 0.22);
      mHead.rotation.x = 0.14;
      mirrorHeadG = mHead;
      // 背面连接法兰座
      const mountHub = cylinder(mHead, steelMat, [0, 0, -0.050], [0, 0, -0.015], 0.055, 12);
      mountHub.rotation.x = Math.PI * 0.5;
      // 橙色圆背盘 + 滚边橡胶圈
      const backDisk = cylinder(mHead, orangeMat, [0, 0, -0.026], [0, 0, 0.014], 0.320, 28);
      backDisk.rotation.x = Math.PI * 0.5;
      torus(mHead, orangeMat, 0, 0, 0.018, 0.318, 0.022, 28);
      // 正上方防雨遮光罩：theta ∈ [0.52*PI, 1.48*PI] 经 rotation.x = +PI/2 后精确朝向 +Y（顶部挡雨）！
      const hood = mesh(new T.CylinderGeometry(0.328, 0.328, 0.115, 28, 1, true, Math.PI * 0.52, Math.PI * 0.96), orangeDoubleMat, mHead, true, true);
      hood.rotation.x = Math.PI * 0.5;
      hood.position.z = 0.072;
      // 自然曲率凸面球冠镜面（R=0.62, 张角=0.52 → 边缘半径 0.308 严丝合缝卡进滚边，中心仅微凸 7.7cm）
      const lens = mesh(new T.SphereGeometry(0.62, 24, 14, 0, TAU, 0, 0.52), mirrorMat, mHead, false, true);
      lens.rotation.x = Math.PI * 0.5;
      lens.position.z = -0.524;

      // 下方"注意"小黄牌 + 抱箍连接（牌面与底板错开 5mm，0 闪烁）
      const signMat = HKP.makePrintMat(`mirror_note_${wQ}`, 128, 64, (g, w, h) => {
        g.fillStyle = '#e0b832'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#1c1c1c'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('注  意', w * 0.5, 42);
      });
      signMat.polygonOffset = true; signMat.polygonOffsetFactor = -1;
      cylinder(detailG, steelMat, [0, 1.80, 0], [0, 1.84, 0], 0.050, 10);
      box(detailG, steelMat, 0, 1.82, 0.056, 0.28, 0.14, 0.016, false);
      const sp = mesh(new T.PlaneGeometry(0.26, 0.12), signMat, detailG, false, true);
      sp.position.set(0, 1.82, 0.068);

    } else if (variant === 'postBoxRound') {
      // 昭和红圆筒邮筒（丸型ポスト）：曲面弧形 〒 牌（0 翘边）+ 立体投口 + 背面取信门
      cylinder(baseG, concMat, [0, 0, 0], [0, 0.16, 0], 0.26, 14);
      cylinder(postG, darkMat, [0, 0.16, 0], [0, 0.58, 0], 0.13, 14);
      cylinder(bodyG, redMat, [0, 0.56, 0], [0, 1.24, 0], 0.21, 22);
      cylinder(bodyG, redMat, [0, 1.24, 0], [0, 1.295, 0], 0.248, 22);
      const dome = mesh(new T.SphereGeometry(0.22, 20, 12, 0, TAU, 0, Math.PI * 0.5), redMat, bodyG, true, true);
      dome.position.y = 1.285;
      // 顶部装饰珠纽
      cylinder(bodyG, redMat, [0, 1.495, 0], [0, 1.525, 0], 0.028, 10);

      // 前方投递口鸭舌遮雨檐 + 清晰外露深黑投信缝
      rounded(detailG, redMat, 0, 1.170, 0.212, 0.20, 0.036, 0.062, 0.008);
      box(detailG, darkMat, 0, 1.140, 0.215, 0.16, 0.028, 0.032, false);
      // 曲面弧形 〒 标志牌（严格贴合 r=0.210 圆柱弧面，r=0.215 留 5mm，0 翘边 0 闪烁！）
      const pMark = HKP.makePrintMat(`post_mark_r_${wQ}`, 128, 128, (g, w, h) => {
        g.fillStyle = '#c43628'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f4ede0'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.fillText('〒', w * 0.5, 62);
        g.font = 'bold 24px sans-serif'; g.fillText('郵 便', w * 0.5, 104);
      }, { noSnow: true });
      pMark.polygonOffset = true; pMark.polygonOffsetFactor = -1;
      const curvedPlate = mesh(new T.CylinderGeometry(0.215, 0.215, 0.18, 16, 1, true, -0.42, 0.84), pMark, detailG, false, true);
      curvedPlate.position.y = 0.92;
      // 背面取信门框 + 锁扣
      const backDoor = mesh(new T.CylinderGeometry(0.216, 0.216, 0.34, 14, 1, true, Math.PI - 0.52, 1.04), redMat, detailG, false, true);
      backDoor.position.y = 0.86;
      rounded(detailG, steelMat, 0.06, 0.86, -0.218, 0.026, 0.070, 0.018, 0.005);

    } else if (variant === 'postBoxSquare') {
      // 方型双投口邮筒：清晰外露双投口 + 独立白框印刷牌 + 侧面取信门与底部斜撑
      rounded(baseG, concMat, 0, 0.05, 0, 0.44, 0.10, 0.44, 0.015);
      cylinder(postG, darkMat, [0, 0.10, 0], [0, 0.66, 0], 0.075, 12);
      // 底部四向小加强筋
      for (const ang of [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5]) {
        const dx = Math.cos(ang) * 0.10, dz = Math.sin(ang) * 0.10;
        cylinder(postG, darkMat, [dx, 0.10, dz], [dx * 0.55, 0.24, dz * 0.55], 0.014, 6);
      }
      rounded(bodyG, redMat, 0, 1.02, 0, 0.46, 0.72, 0.42, 0.024);
      // 顶部微微隆起防雨盖
      rounded(bodyG, redMat, 0, 1.385, 0, 0.48, 0.026, 0.44, 0.010);

      // 两个顶部投口：红檐在上方 y=1.280，深黑投口槽在下方 y=1.248 清晰外露（不再被红檐埋死！）
      for (const sx of [-0.115, 0.115]) {
        rounded(detailG, redMat, sx, 1.280, 0.222, 0.175, 0.028, 0.046, 0.006);
        box(detailG, darkMat, sx, 1.250, 0.216, 0.145, 0.026, 0.024, false);
      }
      // 独立凸起正面标志/集信时刻底框（厚 12mm，印刷面在外表面 +3mm，0 闪烁）
      rounded(detailG, redMat, 0, 0.94, 0.215, 0.34, 0.34, 0.012, 0.004);
      const pMark = HKP.makePrintMat(`post_mark_sq_${wQ}`, 160, 160, (g, w, h) => {
        g.fillStyle = '#c43628'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f4ede0'; g.font = 'bold 48px sans-serif'; g.textAlign = 'center'; g.fillText('〒', w * 0.5, 56);
        g.fillStyle = '#ece6d4'; g.fillRect(22, 74, w - 44, 72);
        g.fillStyle = '#242628'; g.font = 'bold 14px sans-serif'; g.fillText('取集時刻', w * 0.5, 96);
        g.font = '12px monospace'; g.fillText('09:30 / 15:40', w * 0.5, 122);
      }, { noSnow: true });
      pMark.polygonOffset = true; pMark.polygonOffsetFactor = -1;
      const mp = mesh(new T.PlaneGeometry(0.31, 0.31), pMark, detailG, false, true);
      mp.position.set(0, 0.94, 0.224);
      // 右侧面取信门板 + 银把手
      rounded(detailG, redMat, 0.233, 0.96, 0, 0.010, 0.50, 0.30, 0.003);
      rounded(detailG, steelMat, 0.244, 0.96, 0.10, 0.016, 0.08, 0.024, 0.004);

    } else if (variant === 'roadBollard') {
      // roadBollard（昭和街角警示防撞柱）：混凝土基脚 + 四螺栓钢法兰 + 双反光警示环 + 吊环圆帽 + 4 态撞毁倾倒演替
      const rustMat = HKP.makeWeatheredMat(0x7c4a32, { seed: seed + 11, weathering, style: 'metal' });
      const postPaint = HKP.makeWeatheredMat(tier >= 2 ? 0x6f4c36 : 0xb85e36, { seed: seed + 12, weathering, style: 'paint' });
      const reflYellow = HKP.makeWeatheredMat(0xe2b434, { seed: seed + 13, weathering: weathering * 0.55, style: 'paint' });
      const reflWhite = HKP.makeWeatheredMat(0xebe6d6, { seed: seed + 14, weathering: weathering * 0.60, style: 'paint' });

      cylinder(baseG, concMat, [0, 0, 0], [0, 0.048, 0], 0.115, 14);
      cylinder(baseG, darkMat, [0, 0.046, 0], [0, 0.064, 0], 0.088, 14);
      for (let bi = 0; bi < 4; bi++) {
        const ba = (bi * Math.PI * 0.5) + Math.PI * 0.25;
        if (tier >= 3 && bi === 0) continue;
        cylinder(detailG, steelMat, [Math.cos(ba) * 0.072, 0.062, Math.sin(ba) * 0.072], [Math.cos(ba) * 0.072, 0.076, Math.sin(ba) * 0.072], 0.009, 6);
      }

      const leanDir = (rn() - 0.5) * TAU;
      const leanAmp = tier === 0 ? 0 : (tier === 1 ? 0.045 : (tier === 2 ? (0.18 + rn() * 0.14) : 0.34));

      if (tier >= 3) {
        const stubG = group(postG, 0, 0.055, 0);
        stubG.rotation.z = Math.cos(leanDir) * 0.38;
        stubG.rotation.x = Math.sin(leanDir) * 0.38;
        cylinder(stubG, rustMat, [0, 0, 0], [0, 0.14, 0], 0.052, 12);
        const fallenG = group(bodyG, 0.26, 0.056, 0.08);
        fallenG.rotation.y = leanDir;
        fallenG.rotation.z = Math.PI * 0.5;
        cylinder(fallenG, postPaint, [0, -0.18, 0], [0, 0.24, 0], 0.050, 12);
        cylinder(fallenG, reflYellow, [0, 0.06, 0], [0, 0.13, 0], 0.0525, 12);
        cylinder(fallenG, reflWhite, [0, 0.14, 0], [0, 0.185, 0], 0.0525, 12);
        const fCap = mesh(new T.SphereGeometry(0.052, 12, 8, 0, TAU, 0, Math.PI * 0.5), steelMat, fallenG, true, true);
        fCap.position.y = 0.24;
        torus(fallenG, rustMat, 0, 0.295, 0, 0.018, 0.005, 10);
        root.userData._bollardFallenNode = fallenG;
      } else {
        const poleWrap = group(postG, 0, 0.055, 0);
        if (opts.rz === undefined && opts.rx === undefined) {
          poleWrap.rotation.z = Math.cos(leanDir) * leanAmp;
          poleWrap.rotation.x = Math.sin(leanDir) * leanAmp;
        }
        root.userData._bollardPoleNode = poleWrap;
        cylinder(poleWrap, postPaint, [0, 0, 0], [0, 0.50, 0], 0.052, 14);
        cylinder(poleWrap, reflYellow, [0, 0.31, 0], [0, 0.385, 0], 0.0545, 14);
        cylinder(poleWrap, reflWhite, [0, 0.395, 0], [0, 0.44, 0], 0.0545, 14);
        cylinder(poleWrap, steelMat, [0, 0.495, 0], [0, 0.515, 0], 0.056, 14);
        const capDome = mesh(new T.SphereGeometry(0.054, 14, 8, 0, TAU, 0, Math.PI * 0.5), steelMat, poleWrap, true, true);
        capDome.position.y = 0.515;
        torus(poleWrap, darkMat, 0, 0.575, 0, 0.018, 0.0055, 10);
        if (tier >= 2) {
          box(detailG, concMat, 0.09, 0.018, 0.05, 0.045, 0.025, 0.038, false);
        }
      }

    } else if (variant === 'streetPlanter') {
      // streetPlanter（昭和混凝土街边花坛）：真中空倒角围壁 + 压顶石沿 + 排水孔 + 有机土床 + 复用高精地表蕨类/野花 + 4 态破损演替
      const W = opts.width ?? 1.62;
      const D = opts.depth ?? 0.52;
      const H = opts.height ?? 0.44;
      const wallT = 0.095;
      const withFlora = opts.withFlora !== false;
      const planterConcMat = HKP.makeWeatheredMat(0xd2cab8, { seed: seed + 20, weathering: weathering * 0.65, style: 'concrete' });
      const copingMat = HKP.makeWeatheredMat(0xdfd8c8, { seed: seed + 21, weathering: weathering * 0.58, style: 'concrete' });
      const soilMat = HKP.makeWeatheredMat(0x766650, { seed: seed + 22, weathering, style: 'concrete' });
      const rebarMat = HKP.makeWeatheredMat(0x7c4830, { seed: seed + 23, weathering, style: 'metal' });

      rounded(baseG, planterConcMat, 0, 0.03, 0, W + 0.04, 0.06, D + 0.04, 0.012);
      rounded(bodyG, soilMat, 0, H * 0.46, 0, Math.max(0.16, W - wallT * 1.85), H * 0.72, Math.max(0.16, D - wallT * 1.85), 0.02);

      const rightBroken = tier >= 3;
      rounded(bodyG, planterConcMat, 0, H * 0.50, -D * 0.5 + wallT * 0.5, W, H, wallT, 0.016);
      rounded(bodyG, planterConcMat, 0, H * 0.50,  D * 0.5 - wallT * 0.5, rightBroken ? W * 0.86 : W, H, wallT, 0.016);
      rounded(bodyG, planterConcMat, -W * 0.5 + wallT * 0.5, H * 0.50, 0, wallT, H, D - wallT * 1.6, 0.016);
      rounded(bodyG, planterConcMat,  W * 0.5 - wallT * 0.5, rightBroken ? H * 0.28 : H * 0.48, 0, wallT, rightBroken ? H * 0.52 : H * 0.96, D - wallT * 1.6, 0.016);

      rounded(detailG, copingMat, 0, H + 0.022, -D * 0.5 + wallT * 0.5, W + 0.04, 0.048, wallT + 0.026, 0.012);
      const frontCoping = rounded(detailG, copingMat, rightBroken ? -W * 0.06 : 0, H + 0.022, D * 0.5 - wallT * 0.5, rightBroken ? W * 0.86 : W + 0.04, 0.048, wallT + 0.026, 0.012);
      if (tier >= 2) frontCoping.rotation.z = (rn() - 0.5) * 0.035;
      rounded(detailG, copingMat, -W * 0.5 + wallT * 0.5, H + 0.022, 0, wallT + 0.026, 0.048, D + 0.03, 0.012);
      if (!rightBroken) {
        rounded(detailG, copingMat, W * 0.5 - wallT * 0.5, H + 0.018, 0, wallT + 0.026, 0.046, D + 0.03, 0.012);
      } else {
        for (let ri = 0; ri < 3; ri++) {
          cylinder(detailG, rebarMat, [W * 0.44, H * 0.46 + ri * 0.04, -D * 0.22 + ri * D * 0.22], [W * 0.58 + rn() * 0.05, H * 0.52 + ri * 0.03, -D * 0.18 + ri * D * 0.20], 0.007, 6);
        }
        for (let ci = 0; ci < 3; ci++) {
          const ch = rounded(detailG, planterConcMat, W * 0.56 + ci * 0.08, 0.045, (ci - 1) * 0.12, 0.11, 0.075, 0.095, 0.015);
          ch.rotation.set(rn() * 0.6, rn() * TAU, rn() * 0.5);
        }
      }
      const holeCnt = Math.max(2, Math.round(W * 1.4));
      for (let hi = 0; hi < holeCnt; hi++) {
        const hx = ((hi + 0.5) / holeCnt - 0.5) * (W - 0.28);
        const hp = cylinder(detailG, darkMat, [hx, 0.11, D * 0.5 - 0.02], [hx, 0.11, D * 0.5 + 0.012], 0.018, 8);
        hp.rotation.x = Math.PI * 0.5;
      }
      if (withFlora && window.HKProps && typeof window.HKProps.buildGroundFlora === 'function') {
        const soilTop = H * 0.80;
        const majorIsX = W >= D;
        const span = Math.max(0.20, (majorIsX ? W : D) - 0.34);
        const count = Math.max(2, Math.round(span * 2.2));
        for (let fi = 0; fi < count; fi++) {
          const u = count === 1 ? 0 : (fi / (count - 1) - 0.5) * span;
          const fx = majorIsX ? u : (rn() - 0.5) * Math.max(0.06, W - 0.28);
          const fz = majorIsX ? (rn() - 0.5) * Math.max(0.06, D - 0.28) : u;
          const useFern = fi % 2 === 0;
          window.HKProps.buildGroundFlora(detailG, {
            variant: useFern ? 'fern' : 'wildflowerMeadow',
            palette: fi % 3 === 0 ? 'daisy' : 'mixed',
            soilMode: 'none',
            x: fx, y: soilTop, z: fz,
            ry: rn() * TAU,
            scale: useFern ? (0.44 + rn() * 0.16) : (0.54 + rn() * 0.16),
            seed: seed + 100 + fi * 17,
            weathering: Math.min(0.32, weathering * 0.55),
          });
        }
      }

    } else {
      // fireHydrant（日式红色消火栓水带箱）：独立立体前门 + 合页 + 百叶 + 法兰盘 + 警铃座
      rounded(baseG, concMat, 0, 0.05, 0, 0.58, 0.10, 0.32, 0.012);
      for (const lx of [-0.18, 0.18]) {
        box(baseG, steelMat, lx, 0.108, 0, 0.10, 0.016, 0.10, false); // 法兰盘
        cylinder(postG, redMat, [lx, 0.116, 0], [lx, 0.56, 0], 0.026, 10);
      }
      // 主箱体
      rounded(bodyG, redMat, 0, 1.00, 0, 0.54, 0.90, 0.22, 0.016);
      // 独立凸起前门板（清晰门缝层次）+ 2 个金属合页 + 立体门把锁扣
      rounded(detailG, redMat, 0, 1.00, 0.118, 0.48, 0.82, 0.018, 0.006);
      for (const hy of [0.72, 1.28]) {
        cylinder(detailG, steelMat, [-0.244, hy - 0.026, 0.120], [-0.244, hy + 0.026, 0.120], 0.009, 8);
      }
      rounded(detailG, steelMat, 0.195, 0.96, 0.136, 0.028, 0.105, 0.022, 0.005);
      // 底部百叶透气槽
      for (let i = 0; i < 3; i++) {
        box(detailG, darkMat, 0, 0.655 + i * 0.024, 0.128, 0.28, 0.009, 0.005, false);
      }
      // 顶部圆警铃底座碗 + 断电哑光红罩（0 光源）
      cylinder(detailG, steelMat, [0, 1.45, 0], [0, 1.54, 0], 0.018, 8);
      cylinder(detailG, steelMat, [0, 1.535, 0], [0, 1.555, 0], 0.048, 12);
      ellipsoid(detailG, redMat, 0, 1.585, 0, 0.052, 0.042, 0.052);
      // 印刷 消火栓 字牌（位于独立门板前 +4mm + polygonOffset，0 闪烁）
      const fhMat = HKP.makePrintMat(`hydrant_txt_${wQ}`, 160, 224, (g, w, h) => {
        g.fillStyle = '#c43628'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#f2ead8'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
        g.fillStyle = '#f4ede0'; g.font = 'bold 42px sans-serif'; g.textAlign = 'center';
        g.fillText('消', w * 0.5, 68); g.fillText('火', w * 0.5, 126); g.fillText('栓', w * 0.5, 184);
      }, { noSnow: true });
      fhMat.polygonOffset = true; fhMat.polygonOffsetFactor = -1;
      const fhp = mesh(new T.PlaneGeometry(0.36, 0.58), fhMat, detailG, false, true);
      fhp.position.set(-0.02, 1.05, 0.131);
    }

    // ==================== 显式精雕碰撞体（街角标志设施 v3.2 · 圆柱/胶囊/球体/OBB 精准贴合） ====================
    if (variant === 'convexMirror') {
      // 凸面镜：底座圆柱 + 完整立柱圆柱 + 高空横臂/斜撑胶囊 + 高空镜盘圆柱（y≈2.26 玩家可自由从镜下穿行）+ "注意"牌 OBB
      const _mirrorCol = HKP.colliderFromNode(mirrorHeadG, { id: 'mirror_disc', kind: 'solid', pad: 0.002 });
      root.userData.colliders = [
        HKP.colliderCylinder('base', [0, 0, 0], [0, 0.225, 0], 0.164),
        HKP.colliderCylinder('post', [0, 0.20, 0], [0, 2.535, 0], 0.052),
        HKP.colliderCapsule('arm', [0, 2.26, 0], [0, 2.26, 0.215], 0.026),
        HKP.colliderCapsule('strut', [0, 2.105, 0], [0, 2.22, 0.195], 0.018),
        ...(_mirrorCol ? [_mirrorCol] : [HKP.colliderCylinder('mirror_disc', [0, 0, -0.032], [0, 0, 0.088], 0.360, { node: mirrorHeadG })]),
        { id: 'note_sign', kind: 'solid', shape: 'obb', box: [-0.145, 0.145, 1.748, 1.892, 0.045, 0.072] },
      ];
    } else if (variant === 'postBoxRound') {
      // 丸型邮筒：全套真实 3D 圆柱 + 顶部球冠（告别把圆邮筒包成大方块！）
      root.userData.colliders = [
        HKP.colliderCylinder('base', [0, 0, 0], [0, 0.165, 0], 0.265),
        HKP.colliderCylinder('post', [0, 0.16, 0], [0, 0.58, 0], 0.135),
        HKP.colliderCylinder('barrel', [0, 0.56, 0], [0, 1.24, 0], 0.215),
        HKP.colliderCylinder('cap_rim', [0, 1.24, 0], [0, 1.30, 0], 0.252),
        HKP.colliderSphere('cap_dome', [0, 1.285, 0], 0.222),
      ];
    } else if (variant === 'postBoxSquare') {
      // 方型双口邮筒：底座 OBB + 细颈圆柱 + 方箱 OBB
      root.userData.colliders = [
        { id: 'base', kind: 'solid', shape: 'obb', box: [-0.22, 0.22, 0.0, 0.105, -0.22, 0.22] },
        HKP.colliderCylinder('post', [0, 0.10, 0], [0, 0.66, 0], 0.078),
        { id: 'box', kind: 'solid', shape: 'obb', box: [-0.245, 0.245, 0.655, 1.40, -0.215, 0.23] },
      ];
    } else if (variant === 'roadBollard') {
      const bpNode = root.userData._bollardPoleNode || null;
      const bfNode = root.userData._bollardFallenNode || null;
      root.userData.colliders = tier >= 3
        ? [HKP.colliderCylinder('stub', [0, 0, 0], [0, 0.20, 0], 0.07), { ...HKP.colliderCylinder('fallen_post', [0, -0.18, 0], [0, 0.30, 0], 0.056), node: bfNode }]
        : [HKP.colliderCylinder('bollard_base', [0, 0, 0], [0, 0.06, 0], 0.115), { ...HKP.colliderCylinder('bollard_post', [0, 0.0, 0], [0, 0.54, 0], 0.058), node: bpNode }];
    } else if (variant === 'streetPlanter') {
      const cW = (opts.width ?? 1.62) * 0.5 + 0.03;
      const cD = (opts.depth ?? 0.52) * 0.5 + 0.03;
      const cH = (opts.height ?? 0.44) + 0.05;
      root.userData.colliders = [
        { id: 'planter_box', kind: 'solid', shape: 'obb', box: [-cW, cW, 0.0, cH, -cD, cD] },
      ];
    } else {
      // 消火栓水带箱：混凝土基座 OBB + 两侧圆柱立腿 + 主箱 OBB + 顶部警铃球体
      root.userData.colliders = [
        { id: 'base', kind: 'solid', shape: 'obb', box: [-0.29, 0.29, 0.0, 0.105, -0.16, 0.16] },
        HKP.colliderCylinder('leg_left', [-0.18, 0.10, 0], [-0.18, 0.57, 0], 0.030),
        HKP.colliderCylinder('leg_right', [0.18, 0.10, 0], [0.18, 0.57, 0], 0.030),
        { id: 'cabinet', kind: 'solid', shape: 'obb', box: [-0.275, 0.275, 0.55, 1.45, -0.115, 0.147] },
        HKP.colliderSphere('alarm_bell', [0, 1.56, 0], 0.056),
      ];
    }

    HKP.snapToGround(root, 0);
    // Post-finalize street-landmark polish rebuilds or reshapes these two groups for the hydrant and
    // post-box variants; keep them as merge contexts so it can still find and clear its authored meshes.
    if (variant === 'fireHydrant' || variant === 'postBoxSquare' || variant === 'postBoxRound') {
      root.userData.__hkDynamicParts = [bodyG, detailG];
    }
    return HKP.finalizeProp(root, { base: baseG, post: postG, body: bodyG, detail: detailG }, 'street_municipal/streetLandmarks', seed, weathering);
  }

  // ==================== 7. 昭和旧式公用电话亭（phoneBooth · 0 悬空 · 双面玻璃 · 0 闪烁 · 0 光源 · 0 随机） ====================
  function buildPhoneBooth(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'greenGlass'; // greenGlass | openHood
    const wQ = HKP.quantizeWeathering(weathering);
    const tier = HKP.getWearTier(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_phonebooth_${variant}`);
    const _pbDynParts = [];
    const baseG = group(root, 0, 0, 0, 'pb_base');
    const frameG = group(root, 0, 0, 0, 'pb_frame');
    const glassG = group(root, 0, 0, 0, 'pb_glass');
    const doorG = group(root, 0, 0, 0, 'pb_door');
    const phoneG = group(root, 0, 0, 0, 'pb_phone');

    const greenFrameMat = HKP.makeWeatheredMat(0x2e6448, { seed: 401, weathering, style: 'paint' });
    const phoneMat = HKP.makeWeatheredMat(0x3a8456, { seed: 402, weathering: weathering * 0.65, style: 'plastic', noSnow: true });
    const darkMat = HKP.makeWeatheredMat(0x282b30, { seed: 403, weathering, style: 'metal', noSnow: true });
    const steelMat = HKP.makeWeatheredMat(0x9ea6ac, { seed: 406, weathering, style: 'metal', noSnow: true });
    const backPanelMat = HKP.makeWeatheredMat(0x4b6358, { seed: 407, weathering: weathering * 0.6, style: 'metal', noSnow: true });
    const concMat = HKP.makeWeatheredMat(0x8e8d86, { seed: 404, weathering, style: 'concrete' });
    const bookYellowMat = HKP.makeWeatheredMat(0xdcb43c, { seed: 408, weathering: weathering * 0.7, style: 'paper', noSnow: true });
    // 双面通透玻璃材质（彻底消除外侧/内侧背面剔除隐形！）
    const glassMat = HKP.makeWeatheredMat(0x6e8c92, { seed: 405, weathering: weathering * 0.5, style: 'glass', transparent: true, opacity: 0.28, side: T.DoubleSide, noSnow: true });
    glassMat.depthWrite = false;

    // 升级高精昭和投币公用电话机：雕塑听筒 + 实时动态金属软线 + 可拾取/超距自动掉落/放回 + T3 默认垂挂 + 0 穿模！
    const buildRetroPayphone = (target, px, py, pzWall, shelfClearZ = 0.30, shelfLocalY = -0.30, boothLightCb = null) => {
      const pg = group(target, px, py, pzWall);
      const bodyD = 0.15;
      // 1) 机身（背面严格在 z=0 贴紧安装板）
      rounded(pg, phoneMat, 0, 0, bodyD * 0.5, 0.23, 0.31, bodyD, 0.014);
      // 顶部投币口 + 电话卡槽凸起面板
      const pbCoinPanel = box(pg, darkMat, 0, 0.115, bodyD + 0.005, 0.18, 0.044, 0.012, false);
      const pbCoinSlot = box(pg, steelMat, 0.055, 0.115, bodyD + 0.012, 0.036, 0.014, 0.006, false); // 投币口
      const pbCardSlot = box(pg, steelMat, -0.045, 0.115, bodyD + 0.012, 0.062, 0.008, 0.006, false); // 磁卡槽
      pbCoinPanel.name = 'pb_coinSlotPanel';
      pbCoinSlot.name = 'pb_coin_slot';
      pbCardSlot.name = 'pb_cardSlot';
      pbCoinPanel.userData = pbCoinPanel.userData || {};
      pbCoinSlot.userData = pbCoinSlot.userData || {};
      pbCardSlot.userData = pbCardSlot.userData || {};
      pbCoinPanel.userData.interactTag = 'coin_slot';
      pbCoinSlot.userData.interactTag = 'coin_slot';
      pbCardSlot.userData.interactTag = 'coin_slot';
      // 中部银色 3×4 按键区底板 + 按键颗粒
      const pbKeypadPanel = box(pg, darkMat, 0, 0.015, bodyD + 0.005, 0.15, 0.125, 0.010, false);
      pbKeypadPanel.name = 'pb_keypadPanel';
      pbKeypadPanel.userData = pbKeypadPanel.userData || {};
      pbKeypadPanel.userData.interactTag = 'keypad';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
          const pbKey = box(pg, steelMat, -0.032 + c * 0.032, 0.052 - r * 0.026, bodyD + 0.012, 0.020, 0.016, 0.006, false);
          pbKey.name = `pb_key_${r}_${c}`;
          pbKey.userData = pbKey.userData || {};
          pbKey.userData.interactTag = 'keypad';
        }
      }
      // 下方退币口凹槽 + 底部左侧金属软管出线口
      box(pg, darkMat, 0.03, -0.098, bodyD + 0.005, 0.092, 0.052, 0.012, false);
      cylinder(pg, steelMat, [-0.072, -0.155, bodyD * 0.62], [-0.072, -0.172, bodyD * 0.62], 0.011, 10);

      // 2) 左侧不锈钢挂叉座 + 可抬起挂机微动拨叉 + 通话指示灯
      box(pg, steelMat, -0.118, 0.058, bodyD * 0.58, 0.018, 0.052, 0.036, false);
      const cradleLever = group(pg, -0.124, 0.068, bodyD * 0.58, 'pb_cradleLever');
      // 双叉托臂（向外伸出至 x=-0.032，承托听筒上耳罩颈部，彻底离开绿色机身！）
      for (const fz of [-0.014, 0.014]) {
        box(cradleLever, steelMat, -0.016, 0, fz, 0.034, 0.009, 0.008, false);
        box(cradleLever, steelMat, -0.032, 0.012, fz, 0.007, 0.024, 0.008, false);
      }
      const pbLedMat = new T.MeshStandardMaterial({ color: 0x1a4428, emissive: 0x38e868, emissiveIntensity: 0 });
      box(pg, pbLedMat, 0.075, 0.088, bodyD + 0.010, 0.014, 0.014, 0.008, false);

      // 3) 真正的昭和雕塑听筒（弯曲握柄 + 上下双喇叭耳麦杯 + 底部护线套，彻底像真电话！）
      const hsMat = HKP.makeWeatheredMat(0x202428, { seed: 412, weathering: weathering * 0.55, style: 'plastic', noSnow: true });
      const hsPiv = group(pg, -0.156, 0.015, bodyD * 0.58, 'pb_handset');
      // 弯曲 C 型握柄（背向机身外弯，绝不撞绿壳）
      curve(hsPiv, hsMat, [
        [ 0.006,  0.074, 0],
        [-0.016,  0.038, 0],
        [-0.020,  0.000, 0],
        [-0.016, -0.038, 0],
        [ 0.006, -0.074, 0]
      ], 0.0145, 14, 10);
      // 上耳罩杯 + 听筒发声盖（朝 +X 机身侧）
      cylinder(hsPiv, hsMat, [-0.006, 0.082, 0], [0.024, 0.082, 0], 0.028, 14);
      cylinder(hsPiv, darkMat, [0.022, 0.082, 0], [0.028, 0.082, 0], 0.024, 14);
      // 下话筒杯 + 拾音盖
      cylinder(hsPiv, hsMat, [-0.006, -0.082, 0], [0.024, -0.082, 0], 0.026, 14);
      cylinder(hsPiv, darkMat, [0.022, -0.082, 0], [0.028, -0.082, 0], 0.022, 14);
      // 底部防折橡胶护线套（电话线精确接入点！）
      cylinder(hsPiv, steelMat, [0.002, -0.098, 0], [0.002, -0.118, 0], 0.0085, 8);
      const cordTipLocal = new T.Vector3(0.002, -0.118, 0);

      // 4) 实时动态金属蛇皮软管电话线（永远一端连话机底部出线口，另一端连听筒底部护线套！）
      const cordAnchor = new T.Vector3(-0.072, -0.168, bodyD * 0.62);
      const cordMat = HKP.makeWeatheredMat(tier >= 3 ? 0x625042 : 0x767e84, { seed: 418, weathering, style: 'metal', noSnow: true });
      let cordMesh = new T.Mesh(new T.BufferGeometry(), cordMat);
      cordMesh.name = 'pb_dynamicCord';
      cordMesh.userData.noCollide = true;
      pg.add(cordMesh);
      _pbDynParts.push(cradleLever, hsPiv, cordMesh);

      const tmpTip = new T.Vector3();
      const updateDynamicCord = (isDangling) => {
        hsPiv.updateMatrix();
        tmpTip.copy(cordTipLocal).applyMatrix4(hsPiv.matrix);
        let pts;
        if (isDangling) {
          // 垂落状态：软管从话机底口自然跨过置物台前缘垂落至悬空听筒（0 穿隔板！）
          pts = [
            cordAnchor.clone(),
            new T.Vector3(-0.115, Math.min(cordAnchor.y - 0.04, shelfLocalY + 0.045), shelfClearZ * 0.58),
            new T.Vector3(-0.145, shelfLocalY + 0.032, shelfClearZ + 0.015),
            new T.Vector3(tmpTip.x, (shelfLocalY + tmpTip.y) * 0.5, Math.max(shelfClearZ + 0.025, tmpTip.z)),
            tmpTip.clone()
          ];
        } else {
          // 挂机/手持状态：自然 U 型金属软管下垂弧线
          const midX = (cordAnchor.x + tmpTip.x) * 0.5 - 0.02;
          const sagY = Math.min(cordAnchor.y, tmpTip.y) - 0.095;
          const midZ = Math.max(cordAnchor.z, tmpTip.z) + 0.025;
          pts = [
            cordAnchor.clone(),
            new T.Vector3(cordAnchor.x - 0.02, sagY + 0.02, midZ),
            new T.Vector3(midX, Math.max(shelfLocalY + 0.035, sagY), midZ + 0.01),
            new T.Vector3(tmpTip.x - 0.01, tmpTip.y - 0.03, tmpTip.z + 0.015),
            tmpTip.clone()
          ];
        }
        const cat = new T.CatmullRomCurve3(pts);
        const newGeo = new T.TubeGeometry(cat, 18, 0.0068, 7, false);
        cordMesh.geometry.dispose();
        cordMesh.geometry = newGeo;
      };
      let _lastCordKey = '';
      const updateDynamicCordIfMoved = (isDangle) => {
        hsPiv.updateMatrix();
        tmpTip.copy(cordTipLocal).applyMatrix4(hsPiv.matrix);
        const key = `${isDangle ? 1 : 0}|${Math.round(tmpTip.x * 2000)},${Math.round(tmpTip.y * 2000)},${Math.round(tmpTip.z * 2000)}`;
        if (key === _lastCordKey) return;
        _lastCordKey = key;
        updateDynamicCord(isDangle);
      };

      // 5) 清晰的三态交互：cradled(挂机) <-> held(拾取拉出) -> dangling(超距自动掉落/T3默认) <-> 放回挂叉
      const posCradled = new T.Vector3(-0.156, 0.015, bodyD * 0.58);
      const posHeld    = new T.Vector3(-0.215, 0.065, bodyD + 0.19);
      const posDangle  = new T.Vector3(-0.152, shelfLocalY - 0.145, shelfClearZ + 0.045);

      let hsMode = (tier >= 3) ? 'dangling' : 'cradled'; // cradled | held | playerHeld | dangling
      let pullVal = (tier >= 3) ? 1.0 : 0.0;
      let pbSwAmp = (tier >= 3) ? 0.08 : 0.0, pbSwT = 0, pbFlk = 0;
      const playerLocalPos = new T.Vector3();
      const playerLocalEuler = new T.Euler();

      const applyHandsetPose = (dt, api) => {
        pbSwT += dt;
        const tgtPos = new T.Vector3();
        let tgtRx = 0, tgtRy = 0, tgtRz = 0;
        if (hsMode === 'playerHeld') {
          tgtPos.copy(playerLocalPos);
          tgtRx = playerLocalEuler.x; tgtRy = playerLocalEuler.y; tgtRz = playerLocalEuler.z;
          cradleLever.rotation.z += (-0.32 - cradleLever.rotation.z) * Math.min(1, dt * 12);
        } else if (hsMode === 'cradled') {
          tgtPos.copy(posCradled);
          cradleLever.rotation.z += (0 - cradleLever.rotation.z) * Math.min(1, dt * 12);
        } else if (hsMode === 'held') {
          const t = Math.max(0.15, Math.min(1, pullVal / 0.72));
          tgtPos.lerpVectors(posCradled, posHeld, t);
          tgtRx = -0.18 * t; tgtRy = 0.52 * t; tgtRz = -0.22 * t;
          cradleLever.rotation.z += (-0.32 - cradleLever.rotation.z) * Math.min(1, dt * 12);
        } else {
          // dangling：听筒倒垂挂在线端（底部护线套朝上接住金属软管！），随单摆自然晃动
          if (pbSwAmp > 0.003) pbSwAmp *= Math.exp(-dt * 0.95);
          const sw = Math.sin(pbSwT * 4.4) * pbSwAmp;
          tgtPos.set(posDangle.x + sw * 0.14, posDangle.y + Math.abs(sw) * 0.02, posDangle.z);
          tgtRx = 0.12; tgtRy = 0.28 + sw * 0.4; tgtRz = Math.PI + sw * 0.85;
          cradleLever.rotation.z += (-0.32 - cradleLever.rotation.z) * Math.min(1, dt * 12);
        }
        const k = (dt > 0 && hsMode !== 'playerHeld') ? Math.min(1, dt * 10) : 1;
        hsPiv.position.lerp(tgtPos, k);
        hsPiv.rotation.x += (tgtRx - hsPiv.rotation.x) * k;
        hsPiv.rotation.y += (tgtRy - hsPiv.rotation.y) * k;
        hsPiv.rotation.z += (tgtRz - hsPiv.rotation.z) * k;
        updateDynamicCordIfMoved(hsMode === 'dangling');

        // 指示灯与亭顶真实光照联动
        if (tier <= 1) {
          pbLedMat.emissiveIntensity = (hsMode === 'held' || hsMode === 'playerHeld') ? 1.8 : 0.25;
          if (boothLightCb) boothLightCb((hsMode === 'held' || hsMode === 'playerHeld') ? 1.0 : 0.72);
        } else if (tier === 2) {
          if (pbFlk > 0) pbFlk = Math.max(0, pbFlk - dt);
          const flk = pbFlk > 0 ? (Math.sin(pbFlk * 24) > 0 ? 1.2 : 0.1) : 0.35;
          pbLedMat.emissiveIntensity = (hsMode === 'held' || hsMode === 'playerHeld') ? flk : 0;
          if (boothLightCb) boothLightCb(0.45 * (Math.sin(pbSwT * 2.3) > -0.7 ? 1 : 0.2));
        } else {
          pbLedMat.emissiveIntensity = 0;
          if (boothLightCb) boothLightCb(0);
        }
      };

      // 连线拾取控制器：支持实时把听筒拉到手中并动态拉伸软线，超出 maxCordLength 自动脱手垂落！
      const _tmpAnchor = new T.Vector3();
      const _tmpLocal = new T.Vector3();
      root.userData.handsetTether = {
        maxCordLength: HKP.INTERACT_REACH,
        label: '公用话机听筒',
        handsetNode: hsPiv,
        getMode() { return hsMode; },
        getAnchorWorldPos(out = new T.Vector3()) {
          payG.updateMatrixWorld(true);
          return out.copy(cordAnchor).applyMatrix4(payG.matrixWorld);
        },
        updatePlayerHandWorld(worldPos, handYaw = 0) {
          payG.updateMatrixWorld(true);
          _tmpLocal.copy(worldPos);
          payG.worldToLocal(_tmpLocal);
          playerLocalPos.copy(_tmpLocal);
          playerLocalEuler.set(-0.25, handYaw * 0.2, -0.32);
          hsMode = 'playerHeld';
          hsPiv.userData.__hkSkipCollide = true; // 手持态禁止与玩家自身胶囊碰撞推回！
          applyHandsetPose(0, null);
        },
        detachToDangle() {
          hsMode = 'dangling';
          pullVal = 1.0;
          itHandset.value = 1.0;
          pbSwAmp = 0.38;
          hsPiv.userData.__hkSkipCollide = false;
          applyHandsetPose(0.016, null);
        },
        hangUp() {
          hsMode = 'cradled';
          pullVal = 0.0;
          itHandset.value = 0.0;
          pbSwAmp = 0;
          hsPiv.userData.__hkSkipCollide = false;
          applyHandsetPose(0.016, null);
        },
      };

      // 初始化姿态与动态连线（T3 直接呈现连着线脱落垂挂状态）
      applyHandsetPose(0, null);

      // 暴露可拾取/拉出滑块交互（0=挂机, 0.05~0.72=拾取拉出, >0.72=超距自动脱手掉落！）
      const itHandset = {
        id: 'handset', label: '听筒拾取/拉出（超距自动掉落）', type: 'pickup', axis: 'z', range: [0, 1],
        node: hsPiv, value: pullVal,
        setValue(v) {
          const cl = Math.max(0, Math.min(1, v));
          this.value = cl; pullVal = cl;
          if (cl <= 0.04) { hsMode = 'cradled'; }
          else if (cl <= 0.72) { hsMode = 'held'; }
          else { if (hsMode !== 'dangling') pbSwAmp = 0.26; hsMode = 'dangling'; }
          applyHandsetPose(0.25, null);
        }
      };
      root.userData.interactables = root.userData.interactables || [];
      root.userData.interactables.push(itHandset);

      const _pbQuickButtons = [
        { tag: 'coin_slot', label: '🪙 投币拨号' },
        { tag: 'keypad', label: '☎️ 按键拨号' },
      ];
      if (typeof boothLightCb === 'function') {
        _pbQuickButtons.push({ tag: 'roof_light', label: '💡 亭顶照明' });
      }
      HKP.attachElectronicFX(root, {
        id: 'phoneBoothHandset', label: '公用话机听筒拾取/掉落/放回',
        quickButtons: _pbQuickButtons,
        initialState: tier >= 3 ? 'dangling' : 'idle',
        initialStatus: tier >= 3 ? 'T3 废土默认：听筒连线脱落垂挂在隔板前外侧' : '听筒在位（点击拾取 → 再点超距掉落 → 再点放回）',
        onTrigger(api, hitCtx) {
          const _hitTag = typeof hitCtx === 'string' ? hitCtx : (hitCtx && hitCtx.tag) || null;
          if (_hitTag === 'coin_slot') {
            api.statusText = '硬币落入投币口，话机发出清脆的「叮」一声回响';
            api.audioHint = 'payphone_coin';
            return;
          }
          if (_hitTag === 'keypad') {
            api.statusText = '按下拨号键，听筒里传来断续的昭和拨号音';
            api.audioHint = 'payphone_dialtone';
            return;
          }
          if (_hitTag === 'roof_light') {
            pbFlk = 0;
            if (typeof boothLightCb === 'function') boothLightCb(tier <= 1 ? 1.0 : 0.72);
            api.statusText = '亭顶乳白吸顶灯亮起，暖光照亮整座电话亭';
            api.audioHint = 'metal_click';
            return;
          }
          if (tier >= 3) {
            if (hsMode === 'dangling') {
              if (api.clickCount % 3 === 1) {
                pbSwAmp = Math.min(0.42, pbSwAmp + 0.28); api.state = 'swing';
                api.statusText = 'T3 轻推垂挂听筒：连着金属软管在隔板前摇晃'; api.audioHint = 'payphone_dangle_clack';
              } else {
                hsMode = 'cradled'; pullVal = 0; itHandset.value = 0; api.state = 'cradled';
                api.statusText = 'T3 尝试将垂挂听筒放回锈蚀挂叉（再次点击会松脱滑落）'; api.audioHint = 'payphone_hangup';
              }
            } else {
              hsMode = 'dangling'; pullVal = 1; itHandset.value = 1; pbSwAmp = 0.34; api.state = 'dangling';
              api.statusText = 'T3 挂叉锈松：听筒再次脱手滑落，连着软管垂挂晃动'; api.audioHint = 'payphone_drop_dangle';
            }
          } else {
            if (hsMode === 'cradled') {
              hsMode = 'held'; pullVal = 0.55; itHandset.value = 0.55; pbFlk = 1.2; api.state = 'lifted';
              api.statusText = tier === 2 ? 'T2 拾取听筒：绿灯闪灭（再点模拟拉出超距自动掉落）' : '已拾取听筒：拉出至身前，通话绿灯亮起（再点超距自动掉落）';
              api.audioHint = tier === 2 ? 'payphone_static' : 'payphone_dialtone';
            } else if (hsMode === 'held') {
              hsMode = 'dangling'; pullVal = 1.0; itHandset.value = 1.0; pbSwAmp = 0.34; api.state = 'dangling';
              api.statusText = '超出电话线长度：听筒自动脱手掉落，连着软管垂挂在隔板前晃动（再点放回）';
              api.audioHint = 'payphone_drop_dangle';
            } else {
              hsMode = 'cradled'; pullVal = 0.0; itHandset.value = 0.0; api.state = 'idle';
              api.statusText = '已将听筒整齐放回左侧金属挂叉（挂机）';
              api.audioHint = 'payphone_hangup';
            }
          }
        },
        onReset() {
          hsMode = (tier >= 3) ? 'dangling' : 'cradled';
          pullVal = (tier >= 3) ? 1.0 : 0.0;
          itHandset.value = pullVal;
          pbSwAmp = (tier >= 3) ? 0.08 : 0.0; pbFlk = 0;
          applyHandsetPose(0, null);
        },
        onUpdate(dt, api) { applyHandsetPose(dt, api); }
      });
      return hsPiv;
    };

    if (variant === 'openHood') {
      // 壁挂半开放公用电话罩（wall 挂载：背板紧贴 z = 0，角落 0 穿插，字牌 0 悬空）
      const backThick = 0.04;
      rounded(baseG, greenFrameMat, 0, 0, backThick * 0.5, 0.64, 0.84, backThick, 0.008);
      // 顶部与两侧亚克力隔音罩（精确拼接不重叠：侧板顶到 0.375，顶板底在 0.375）
      box(glassG, glassMat, 0, 0.390, 0.25, 0.64, 0.030, 0.42, false);
      box(glassG, glassMat, -0.308, -0.015, 0.25, 0.024, 0.78, 0.42, false);
      box(glassG, glassMat,  0.308, -0.015, 0.25, 0.024, 0.78, 0.42, false);
      // 顶部前额绿色金属灯箱框（包覆字牌，彻底告别字牌悬空飘在半空！）
      rounded(frameG, greenFrameMat, 0, 0.380, 0.448, 0.64, 0.105, 0.036, 0.008);
      const signMat = HKP.makePrintMat(`pb_sign_${wQ}`, 160, 48, (g, w, h) => {
        g.fillStyle = '#ece6d4'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#265c40'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('公衆電話', w * 0.5, 34);
      }, { noSnow: true });
      signMat.polygonOffset = true; signMat.polygonOffsetFactor = -1;
      const sp = mesh(new T.PlaneGeometry(0.56, 0.078), signMat, frameG, false, true);
      sp.position.set(0, 0.380, 0.470);
      // 小搁板（紧贴背板 z=0.04）+ 双三角托架
      rounded(frameG, darkMat, 0, -0.26, 0.17, 0.54, 0.026, 0.26, 0.006);
      for (const tx of [-0.20, 0.20]) {
        cylinder(frameG, darkMat, [tx, -0.36, 0.045], [tx, -0.27, 0.24], 0.012, 6);
      }
      // 电话机背面紧贴绿背板前表面 z = 0.04（0 穿模、0 悬空）
      const openHsPiv = buildRetroPayphone(phoneG, 0, 0.01, backThick, 0.285, -0.27, null);

      // 显式精雕碰撞体（openHood v3.2）：三段薄壁 + 顶檐 + 搁板 + 话机 + 可拾取/垂挂听筒胶囊（跟随 hsPiv 实时移动！）
      const backThickC = 0.04;
      root.userData.colliders = [
        { id: 'back_panel', kind: 'hollow_wall', shape: 'obb', box: [-0.32, 0.32, -0.42, 0.42, 0.0, backThickC + 0.004] },
        { id: 'left_wing', kind: 'hollow_wall', shape: 'obb', box: [-0.32, -0.296, -0.405, 0.375, backThickC, 0.46] },
        { id: 'right_wing', kind: 'hollow_wall', shape: 'obb', box: [0.296, 0.32, -0.405, 0.375, backThickC, 0.46] },
        { id: 'hood_top', kind: 'solid', shape: 'obb', box: [-0.32, 0.32, 0.327, 0.433, backThickC, 0.468] },
        { id: 'shelf', kind: 'solid', shape: 'obb', box: [-0.27, 0.27, -0.274, -0.246, backThickC, 0.302] },
        { id: 'payphone', kind: 'solid', shape: 'obb', box: [-0.125, 0.125, -0.152, 0.172, backThickC, 0.195] },
        HKP.colliderCapsule('handset', [0, -0.095, 0], [0, 0.095, 0], 0.032, { node: openHsPiv }),
      ];
      HKP.snapToWall(root, 0);
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = _pbDynParts.slice();
      return HKP.finalizeProp(root, { base: baseG, frame: frameG, glass: glassG, door: doorG, phone: phoneG }, 'street_municipal/phoneBooth', seed, weathering);
    }

    // greenGlass（经典独立四面玻璃电话亭）
    const W = 0.96, D = 0.96, H = 2.24, baseH = 0.09;
    rounded(baseG, concMat, 0, baseH * 0.5, 0, W + 0.06, baseH, D + 0.06, 0.014);
    // 4 根立柱
    for (const cx of [-W * 0.475, W * 0.475]) {
      for (const cz of [-D * 0.475, D * 0.475]) {
        box(frameG, greenFrameMat, cx, baseH + H * 0.5, cz, 0.056, H, 0.056, true);
      }
    }
    // 顶檐帽盖（底面坐于 baseH+H）+ 4 面独立凸起灯箱框（0 闪烁！）
    const capY = baseH + H + 0.075;
    rounded(frameG, greenFrameMat, 0, capY, 0, W + 0.12, 0.16, D + 0.12, 0.018);
    // 亭内天花板 + 真实发光白乳玻璃吸顶灯（SpotLight + PointLight 照亮亭内与话机）
    box(frameG, backPanelMat, 0, baseH + H - 0.012, 0, W - 0.08, 0.024, D - 0.08, false);
    const pbCeilMat = new T.MeshStandardMaterial({ color: 0xf4f0e4, emissive: 0xffecc0, emissiveIntensity: tier <= 1 ? 1.35 : 0, roughness: 0.35 });
    const pbRoofLight = cylinder(frameG, pbCeilMat, [0, baseH + H - 0.055, 0], [0, baseH + H - 0.024, 0], 0.11, 14);
    pbRoofLight.name = 'pb_roof_light';
    pbRoofLight.userData = pbRoofLight.userData || {};
    pbRoofLight.userData.interactTag = 'roof_light';
    const pbSpot = HKProps.createManagedSpotLight(0xfff0cc, tier <= 1 ? 3.2 : 0, 4.5, Math.PI * 0.42, 0.85, 2.0);
    pbSpot.position.set(0, baseH + H - 0.07, 0);
    const pbSpotTgt = new T.Object3D(); pbSpotTgt.position.set(0, baseH, 0); frameG.add(pbSpotTgt);
    pbSpot.target = pbSpotTgt; frameG.add(pbSpot);
    const pbFill = HKProps.createManagedPointLight(0xffe6b0, tier <= 1 ? 0.65 : 0, 2.2, 2.0);
    pbFill.position.set(0, baseH + H - 0.25, 0.08); frameG.add(pbFill);
    const setBoothLight = (k) => { pbCeilMat.emissiveIntensity = k * 1.5; pbSpot.intensity = k * 3.4; pbFill.intensity = k * 0.68; };

    const signMat = HKP.makePrintMat(`pb_top_${wQ}`, 192, 48, (g, w, h) => {
      g.fillStyle = '#ece6d4'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#24583c'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillText('☎  電  話', w * 0.5, 35);
    }, { noSnow: true });
    signMat.polygonOffset = true; signMat.polygonOffsetFactor = -1;
    for (const rotY of [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5]) {
      const sg = group(frameG, 0, capY, 0);
      sg.rotation.y = rotY;
      // 独立凸起白灯箱框（前表面在 D/2+0.072，比顶檐前凸 12mm，0 共面！）
      box(sg, M.cream, 0, 0, D * 0.5 + 0.066, W - 0.10, 0.112, 0.014, false);
      const p = mesh(new T.PlaneGeometry(W - 0.12, 0.102), signMat, sg, false, true);
      p.position.z = D * 0.5 + 0.076;
    }

    // 后侧与左右三面：金属下裙板 + 双面玻璃窗 + 与置物台齐平的腰横条（y=0.95，不再拦腰挡住电话机！）
    for (const side of [
      { x: 0, z: -D * 0.475, ry: 0 },
      { x: -W * 0.475, z: 0, ry: Math.PI * 0.5 },
      { x: W * 0.475, z: 0, ry: -Math.PI * 0.5 }
    ]) {
      const wg = group(glassG, side.x, baseH, side.z);
      wg.rotation.y = side.ry;
      box(wg, greenFrameMat, 0, 0.24, 0, W - 0.10, 0.48, 0.024, true);
      const pane = mesh(new T.PlaneGeometry(W - 0.11, H - 0.52), glassMat, wg, false, false);
      pane.position.y = 0.48 + (H - 0.52) * 0.5;
      box(wg, greenFrameMat, 0, 0.95, 0, W - 0.10, 0.028, 0.028, false);
    }

    // 独立右铰链外开门（doorG，铰链位于门右侧 +doorW/2，支持 setOpen(t) 平滑外推开门！）
    const doorW = W - 0.13;
    const dPivot = group(doorG, doorW * 0.5, baseH, D * 0.475);
    const dOff = -doorW * 0.5;
    box(dPivot, greenFrameMat, dOff, 0.23, 0, doorW, 0.46, 0.024, true);
    box(dPivot, greenFrameMat, dOff, H - 0.032, 0, doorW, 0.038, 0.026, false);
    box(dPivot, greenFrameMat, dOff - doorW * 0.5 + 0.020, H * 0.5, 0, 0.038, H - 0.04, 0.026, false);
    box(dPivot, greenFrameMat, dOff + doorW * 0.5 - 0.020, H * 0.5, 0, 0.038, H - 0.04, 0.026, false);
    box(dPivot, glassMat, dOff, 0.46 + (H - 0.52) * 0.5, 0, doorW - 0.08, H - 0.52, 0.006, false);
    const hx = dOff - doorW * 0.5 + 0.055;
    cylinder(dPivot, steelMat, [hx, 0.96, 0.012], [hx, 0.96, 0.050], 0.008, 8);
    cylinder(dPivot, steelMat, [hx, 1.14, 0.012], [hx, 1.14, 0.050], 0.008, 8);
    cylinder(dPivot, darkMat,  [hx, 0.95, 0.050], [hx, 1.15, 0.050], 0.011, 10);
    const itPbDoor = { id: 'door', label: '电话亭玻璃门', type: 'hinge', axis: 'y', range: [0, 1.45], node: doorG, value: 0, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; dPivot.rotation.y = cl * 1.45; } };
    root.userData.interactables = [itPbDoor];
    root.userData.setOpen = (t = 0) => itPbDoor.setValue(t);
    itPbDoor.setValue(opts.openAmount ?? 0);

    // 内部实心电话安装背板（立柱支撑从下裙板通到顶梁）+ 置物台 + 三角托架 + 贴板电话机 + 电话簿（彻底 0 悬空！）
    const wallInnerZ = -D * 0.475 + 0.014;
    const mountPanelD = 0.038;
    const mountPanelFrontZ = wallInnerZ + mountPanelD;
    // 左右支撑钢立柱（直通底部裙板到顶部天花板）
    for (const px of [-0.26, 0.26]) {
      box(phoneG, darkMat, px, baseH + H * 0.5, wallInnerZ + 0.014, 0.028, H - 0.04, 0.028, false);
    }
    // 电话安装背板
    rounded(phoneG, backPanelMat, 0, baseH + 1.28, wallInnerZ + mountPanelD * 0.5, 0.56, 0.66, mountPanelD, 0.008);
    // 置物台（紧贴后墙内侧，带左右 45° 支撑斜杆）
    const shelfY = baseH + 0.94;
    rounded(phoneG, darkMat, 0, shelfY, wallInnerZ + 0.17, W - 0.16, 0.034, 0.34, 0.008);
    for (const sx of [-0.30, 0.30]) {
      cylinder(phoneG, darkMat, [sx, baseH + 0.72, wallInnerZ + 0.015], [sx, shelfY - 0.015, wallInnerZ + 0.28], 0.012, 6);
    }
    // 昭和黄皮电话簿（平放于置物台右侧）
    rounded(phoneG, bookYellowMat, 0.22, shelfY + 0.017 + 0.022, wallInnerZ + 0.18, 0.18, 0.044, 0.24, 0.004);
    // 昭和绿公用电话机（背面严格贴合 mountPanelFrontZ，0 缝隙、0 悬空！）
    const boothHsPiv = buildRetroPayphone(phoneG, -0.04, baseH + 1.26, mountPanelFrontZ, 0.33, -0.32, setBoothLight);

    // 显式真中空可走入碰撞体（v3.2）：底座 + 3 面薄墙 + 顶檐 + 动态门 + 亭内置物台/话机/可拾取连线听筒胶囊！
    const wt = 0.065;
    root.userData.colliders = [
      { id: 'floor_base', kind: 'climbable',   shape: 'obb', box: [-W * 0.53, W * 0.53, 0, baseH, -D * 0.53, D * 0.53] },
      { id: 'back_wall',  kind: 'hollow_wall', shape: 'obb', box: [-W * 0.5, W * 0.5, baseH, baseH + H, -D * 0.5, -D * 0.5 + wt] },
      { id: 'left_wall',  kind: 'hollow_wall', shape: 'obb', box: [-W * 0.5, -W * 0.5 + wt, baseH, baseH + H, -D * 0.5, D * 0.5] },
      { id: 'right_wall', kind: 'hollow_wall', shape: 'obb', box: [W * 0.5 - wt, W * 0.5, baseH, baseH + H, -D * 0.5, D * 0.5] },
      { id: 'roof_cap',   kind: 'solid',       shape: 'obb', box: [-W * 0.56, W * 0.56, baseH + H, baseH + H + 0.16, -D * 0.56, D * 0.56] },
      { id: 'shelf',      kind: 'solid',       shape: 'obb', box: [-(W - 0.16) * 0.5, (W - 0.16) * 0.5, shelfY - 0.018, shelfY + 0.018, wallInnerZ, wallInnerZ + 0.34] },
      { id: 'payphone',   kind: 'solid',       shape: 'obb', box: [-0.165, 0.085, baseH + 1.09, baseH + 1.43, mountPanelFrontZ, mountPanelFrontZ + 0.155] },
      HKP.colliderCapsule('handset', [0, -0.095, 0], [0, 0.095, 0], 0.032, { node: boothHsPiv }),
      { id: 'door',       kind: 'door',        shape: 'obb', box: [-doorW, 0, 0, H, -0.035, 0.035], node: dPivot, linkedInteractable: 'door' },
    ];
    HKP.snapToGround(root, 0);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Handset / cradle / dynamic cord stay guarded via the shared payphone list; the
    // hinge door needs its inner pivot registered as well (interactable references
    // the outer door group). Ceiling lamp is tagged on its own mesh.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = _pbDynParts.concat([dPivot, pbRoofLight]).filter(Boolean);
    return HKP.finalizeProp(root, { base: baseG, frame: frameG, glass: glassG, door: doorG, phone: phoneG }, 'street_municipal/phoneBooth', seed, weathering);
  }

  // ==================== 8. 路面井盖与排水件（roadSurfaceProps · 0 Z-fighting · 真镂空深沟 · 真斜坡路沿石） ====================
  function buildRoadSurfaceProps(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'manholeRound'; // manholeRound | drainGrate
    const tier = HKP.getWearTier(weathering);
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_roadsurf_${variant}`);
    const frameG = group(root, 0, 0, 0, 'rs_frame');
    const coverG = group(root, 0, 0, 0, 'rs_cover');
    const detailG = group(root, 0, 0, 0, 'rs_detail');

    const ironMat = HKP.makeWeatheredMat(0x4a4e54, { seed: 501, weathering, style: 'metal' });
    const ironRimMat = HKP.makeWeatheredMat(0x5c626a, { seed: 505, weathering, style: 'metal' });
    const concMat = HKP.makeWeatheredMat(0x98968e, { seed: 502, weathering, style: 'concrete' });
    const darkMat = HKP.makeWeatheredMat(0x1f2226, { seed: 503, weathering, style: 'metal', noSnow: true });

    if (variant === 'manholeRound') {
      // 光坂町可开启铸铁井盖：路面齐平井圈（仅微高 12mm）+ 下沉井筒与钢爬梯 + 可撬起平移落地铸铁井盖
      const SHAFT_BOTTOM = -0.18;
      const RIM_TOP = 0.012;
      const COVER_H = 0.014;
      const COVER_R = 0.324;
      // 1) 真中空铸铁井座与下沉井筒（底端深入路面下 -0.18m，井沿与沥青路面仅差 12mm 齐平微凸）
      const collarPts = [
        new T.Vector2(0.415, SHAFT_BOTTOM),
        new T.Vector2(0.415, 0.002),
        new T.Vector2(0.422, 0.008),
        new T.Vector2(0.408, RIM_TOP),
        new T.Vector2(0.388, RIM_TOP),
        new T.Vector2(0.350, 0.007), // 井盖承口微凹台阶
        new T.Vector2(0.336, 0.000),
        new T.Vector2(0.296, 0.000),
        new T.Vector2(0.294, SHAFT_BOTTOM), // 真中空内井壁直达路面下 -0.18m
      ];
      const collarGeo = new T.LatheGeometry(collarPts, 32);
      mesh(collarGeo, ironRimMat, frameG, true, true);

      // 井筒底部深邃漆黑底面（仅在独立展台/未接地下管井时封底；接入真实地下下水管井时传入 openShaft: true 保持通透可见）
      if (!opts.openShaft) {
        const pitFloorMat = new T.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.96, metalness: 0.05 });
        const pitFloor = mesh(new T.CircleGeometry(0.297, 28), pitFloorMat, frameG, false, true);
        pitFloor.rotation.x = -Math.PI * 0.5;
        pitFloor.position.y = SHAFT_BOTTOM + 0.008;
      }

      // 井筒内壁镀锌钢爬梯（双立轨 + 3 级踏步，打开井盖即清晰可见真实井下结构）
      const rungMat = HKP.makeWeatheredMat(0x6e7680, { seed: 507, weathering, style: 'metal', noSnow: true });
      for (const sx of [-0.11, 0.11]) {
        cylinder(frameG, rungMat, [sx, SHAFT_BOTTOM + 0.02, -0.250], [sx, 0.004, -0.250], 0.007, 8);
      }
      for (const ry of [-0.045, -0.105, -0.155]) {
        cylinder(frameG, rungMat, [-0.11, ry, -0.245], [0.11, ry, -0.245], 0.009, 8);
      }

      // 8 个铸铁外缘防滑耳块（顶面仅 13mm，与齐平井沿同步）
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const ear = box(frameG, ironMat, Math.cos(a) * 0.354, RIM_TOP - 0.004, Math.sin(a) * 0.354, 0.046, 0.010, 0.024, false);
        ear.rotation.y = -a;
      }

      // 2) 可拆卸铸铁井盖本体（顶面精确 y=0.014，底部 y=0.000 严密平齐路面；全件归属 coverG 随盖同步开启）
      const mhMat = HKP.makePrintMat(`manhole_${wQ}_${seed % 17}`, 256, 256, (g, w, h) => {
        const mr = HKP.makeRng(seed * 41 + wQ * 13);
        g.fillStyle = '#484c52'; g.fillRect(0, 0, w, h);
        const cx = w * 0.5, cy = h * 0.5;
        g.strokeStyle = '#6c727a'; g.lineWidth = 7;
        g.beginPath(); g.arc(cx, cy, 114, 0, TAU); g.stroke();
        g.lineWidth = 3.5;
        g.beginPath(); g.arc(cx, cy, 86, 0, TAU); g.stroke();
        g.beginPath(); g.arc(cx, cy, 42, 0, TAU); g.stroke();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          g.beginPath(); g.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
          g.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112); g.stroke();
        }
        g.fillStyle = '#848b94'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
        g.fillText('光坂', cx, cy + 8);
        const spotN = 4 + Math.floor(weathering * 14);
        for (let k = 0; k < spotN; k++) {
          const sx = mr() * w, sy = mr() * h, sr = 10 + mr() * (14 + weathering * 24);
          g.fillStyle = tier >= 2 ? `rgba(124,68,36,${0.12 + weathering * 0.22})` : `rgba(58,62,56,${0.08 + weathering * 0.14})`;
          g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
        }
      });
      const coverGeo = new T.CylinderGeometry(COVER_R, COVER_R + 0.002, COVER_H, 28);
      const coverMesh = mesh(coverGeo, [ironMat, mhMat, ironMat], coverG, true, true);
      coverMesh.position.y = COVER_H * 0.5; // 底面 y=0，顶面 y=0.014，与 12mm 井沿齐平微显
      const ring = torus(coverG, ironRimMat, 0, COVER_H - 0.0018, 0, COVER_R - 0.010, 0.0020, 28);
      ring.rotation.x = Math.PI * 0.5;
      for (const kx of [-0.265, 0.265]) {
        box(coverG, darkMat, kx, COVER_H - 0.0005, 0, 0.028, 0.0025, 0.016, false);
      }

      // 井盖撬起与移开放置地面交互（3 段零穿模轨迹：先垂直抬出井口 -> 水平越过井沿至 x=+0.86 -> 平稳落地 y=0！）
      const setLidOpen = (t) => {
        const v = Math.max(0, Math.min(1, t));
        if (v <= 0.28) {
          const k = v / 0.28;
          const ease = k * k * (3 - 2 * k);
          coverG.position.set(0, ease * 0.16, 0);
          coverG.rotation.set(0, 0, -0.14 * ease);
        } else if (v <= 0.72) {
          const k = (v - 0.28) / 0.44;
          const ease = k * k * (3 - 2 * k);
          coverG.position.set(ease * 0.86, 0.16 + Math.sin(k * Math.PI) * 0.04, 0);
          coverG.rotation.set(0, 0, -0.14 * (1 - ease));
        } else {
          const k = (v - 0.72) / 0.28;
          const ease = k * k * (3 - 2 * k);
          coverG.position.set(0.86, 0.16 * (1 - ease), 0);
          coverG.rotation.set(0, 0, 0);
        }
      };
      const itLid = { id: 'lid', label: '铸铁井盖', type: 'detachable', node: coverG, value: 0, setValue(v) { this.value = v; setLidOpen(v); } };
      root.userData.interactables = [itLid];
      root.userData.detachables = [{
        id: 'lid', label: '铸铁井盖',
        story: '沉重的「光坂」昭和铸铁井盖，拿开后可以望见井筒内部的镀锌钢爬梯（可按 G 扔掉，或对准井口按 E 盖回）。',
        node: coverG, parentNode: root,
        restPos: [0, 0, 0], restRot: [0, 0, 0],
        returnNode: frameG, returnOffsetY: COVER_H * 0.5, returnRadius: 0.44,
        detached: false,
        physOpts: { hx: COVER_R, hy: COVER_H * 0.5, hz: COVER_R, cy: COVER_H * 0.5, r: COVER_R + 0.006, mass: 2.0, matType: 'metal', buoyant: false, restEuler: [0, 0], restHy: 0.002, pivotOffsetY: 0 }
      }];
      root.userData.setOpen = (t = 0) => itLid.setValue(t);
      itLid.setValue(opts.openAmount ?? 0);

    } else {
      // drainGrate: 长条钢格栅雨水篦子：四边围合真排水深沟 + 格栅横纵梁严格错开不交叉共面（0 Z-fighting！）
      const grateMat = HKP.makeWeatheredMat(0x5c6268, { seed: 504, weathering, style: 'metal', noSnow: true });
      const totalL = 1.06, totalW = 0.42, wallT = 0.055, wallH = 0.062;
      const holeL = totalL - wallT * 2; // 0.95
      const holeW = totalW - wallT * 2; // 0.31
      box(frameG, concMat, 0, wallH * 0.5, -(holeW * 0.5 + wallT * 0.5), totalL, wallH, wallT, true);
      box(frameG, concMat, 0, wallH * 0.5,  (holeW * 0.5 + wallT * 0.5), totalL, wallH, wallT, true);
      box(frameG, concMat, -(holeL * 0.5 + wallT * 0.5), wallH * 0.5, 0, wallT, wallH, holeW, true);
      box(frameG, concMat,  (holeL * 0.5 + wallT * 0.5), wallH * 0.5, 0, wallT, wallH, holeW, true);
      box(frameG, darkMat, 0, 0.006, 0, holeL, 0.012, holeW, false);

      const railT = 0.020, railH = 0.018, railY = 0.051;
      const railZ = holeW * 0.5 - railT * 0.5 - 0.004;
      box(coverG, grateMat, 0, railY, -railZ, holeL - 0.012, railH, railT, true);
      box(coverG, grateMat, 0, railY,  railZ, holeL - 0.012, railH, railT, true);
      const barSpan = (railZ - railT * 0.5) * 2;
      for (let i = 0; i < 15; i++) {
        const x = -0.43 + (i / 14) * 0.86;
        box(coverG, grateMat, x, railY, 0, 0.014, railH, barSpan, true);
      }
      box(detailG, grateMat, 0, railY - 0.004, 0, holeL - 0.036, 0.008, 0.010, false);
    }

    // ==================== 显式精雕碰撞体（路面井盖与排水件 v3.2 · 真中空井圈 + 可拆卸移动井盖圆柱！） ====================
    if (variant === 'manholeRound') {
      // 齐平井圈（顶面 y=0.012，底端井筒 -0.18）+ 随盖平移的井盖圆柱碰撞体（闭盖顶面 y=0.014）
      const rsCols = [];
      const ringN = 10, rMid = 0.356, segW = 0.230, segT = 0.126;
      const ringBottom = -0.18, ringTop = 0.012;
      const ringCY = (ringTop + ringBottom) * 0.5;
      for (let i = 0; i < ringN; i++) {
        const a = (i / ringN) * TAU;
        rsCols.push({
          id: `collar_rim_${i}`, kind: 'hollow_wall', shape: 'obb',
          center: [Math.cos(a) * rMid, ringCY, Math.sin(a) * rMid],
          size: [segT, ringTop - ringBottom, segW],
          rot: [0, -a, 0],
        });
      }
      rsCols.push(HKP.colliderCylinder('manhole_lid', [0, 0, 0], [0, 0.014, 0], 0.328, { kind: 'climbable', node: coverG }));
      root.userData.colliders = rsCols;
      root.userData.allowSubGround = true;
    } else {
      root.userData.colliders = [
        { id: 'drain_grate', kind: 'climbable', shape: 'obb', box: [-0.53, 0.53, 0.0, 0.064, -0.21, 0.21] },
      ];
      HKP.snapToGround(root, 0);
    }

    return HKP.finalizeProp(root, { frame: frameG, cover: coverG, detail: detailG }, 'street_municipal/roadSurfaceProps', seed, weathering);
  }



  // ==================== 9. 日式街角交通信号灯（trafficSignal · v2.0 精修版：4态随机贴图 + 4独立拆件 + 电子交互 + 3D碰撞体） ====================
  function _sigRng(seed) {
    let s = (Math.abs(Math.floor(seed)) || 1) % 2147483647;
    if (s <= 0) s = 1;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function _makeSignalPoleTex(seed, tier) {
    const rnd = _sigRng(seed * 31 + tier * 977 + 13);
    return imageTexture(256, 256, (g, w, h) => {
      const baseCols = ['#b2b9b6', '#9da49f', '#89887e', '#6f695e'];
      g.fillStyle = baseCols[tier];
      g.fillRect(0, 0, w, h);
      // 镀锌微粒纹理
      for (let i = 0; i < 240; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(30,36,34,0.07)';
        g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 14, 1 + rnd() * 4);
      }
      // 纵向雨水流痕（随状态与种子随机变化）
      const streakN = [2, 10, 22, 34][tier];
      for (let i = 0; i < streakN; i++) {
        const sx = rnd() * w, sy = rnd() * h * 0.5, sh = 40 + rnd() * 160;
        const grad = g.createLinearGradient(sx, sy, sx, sy + sh);
        grad.addColorStop(0, tier >= 2 ? 'rgba(72,56,40,0.34)' : 'rgba(65,70,66,0.16)');
        grad.addColorStop(1, 'rgba(65,70,66,0)');
        g.fillStyle = grad;
        g.fillRect(sx, sy, 2 + rnd() * 6, sh);
      }
      // 随机铁锈斑块（T1 轻微 / T2 中度 / T3 重度剥落）
      const rustN = [0, 7, 22, 42][tier];
      for (let i = 0; i < rustN; i++) {
        const cx = rnd() * w, cy = rnd() * h, r = (tier >= 3 ? 10 : 6) + rnd() * (tier * 10);
        g.fillStyle = rnd() > 0.4 ? `rgba(136,68,38,${0.25 + tier * 0.14})` : `rgba(92,46,26,${0.22 + tier * 0.14})`;
        g.beginPath();
        const pts = 7;
        for (let k = 0; k < pts; k++) {
          const a = (k / pts) * Math.PI * 2, rr = r * (0.55 + rnd() * 0.7);
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath(); g.fill();
      }
      // 随机市政警示贴纸带（黄黑/白红，位置与破损度随种子和状态变化）
      if (tier <= 2 || rnd() > 0.35) {
        const bandY = 128 + (rnd() - 0.5) * 44;
        g.fillStyle = tier >= 2 ? 'rgba(208,186,120,0.68)' : 'rgba(232,208,92,0.88)';
        g.fillRect(0, bandY, w, 16);
        g.fillStyle = 'rgba(42,46,44,0.75)';
        for (let bx = 0; bx < w; bx += 22) g.fillRect(bx, bandY, 9, 16);
        if (tier >= 2) {
          g.fillStyle = baseCols[tier];
          for (let c = 0; c < 6; c++) g.fillRect(rnd() * w, bandY - 2, 6 + rnd() * 18, 20);
        }
      }
      // 底部与缝隙青苔（T2/T3）
      if (tier >= 2) {
        const mossN = tier === 2 ? 6 : 16;
        for (let i = 0; i < mossN; i++) {
          g.fillStyle = rnd() > 0.4 ? 'rgba(78,108,54,0.52)' : 'rgba(112,134,66,0.44)';
          g.beginPath(); g.arc(rnd() * w, h * (0.55 + rnd() * 0.45), 5 + rnd() * 14, 0, Math.PI * 2); g.fill();
        }
      }
    });
  }

  function _makeSignalBodyTex(seed, tier) {
    const rnd = _sigRng(seed * 53 + tier * 613 + 29);
    return imageTexture(256, 256, (g, w, h) => {
      const baseCols = ['#35443f', '#3c4943', '#464d46', '#4a473e'];
      g.fillStyle = baseCols[tier];
      g.fillRect(0, 0, w, h);
      // 铝合金烤漆颗粒与边角高光
      for (let i = 0; i < 200; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
        g.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 10, 2 + rnd() * 6);
      }
      // 掉漆露底漆与锈斑
      const chipN = [0, 6, 18, 34][tier];
      for (let i = 0; i < chipN; i++) {
        const cx = rnd() * w, cy = rnd() * h, rw = 5 + rnd() * 18, rh = 4 + rnd() * 14;
        g.fillStyle = rnd() > 0.5 ? 'rgba(138,76,44,0.62)' : 'rgba(164,162,150,0.34)';
        g.fillRect(cx, cy, rw, rh);
      }
      // 雨水污渍竖纹
      const rainN = [1, 8, 18, 28][tier];
      for (let i = 0; i < rainN; i++) {
        g.fillStyle = 'rgba(26,30,28,0.22)';
        g.fillRect(rnd() * w, rnd() * h * 0.3, 2 + rnd() * 5, 30 + rnd() * 140);
      }
      // 顶缘青苔地衣（T2/T3）
      if (tier >= 2) {
        for (let i = 0; i < (tier === 3 ? 18 : 7); i++) {
          g.fillStyle = 'rgba(84,114,56,0.52)';
          g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.45, 5 + rnd() * 15, 0, Math.PI * 2); g.fill();
        }
      }
    });
  }

  function _makeCtrlBoxTex(seed, tier) {
    const rnd = _sigRng(seed * 71 + tier * 401 + 7);
    return imageTexture(256, 320, (g, w, h) => {
      g.fillStyle = ['#c4c8c0', '#b5b8ae', '#9e9c8e', '#847c6d'][tier];
      g.fillRect(0, 0, w, h);
      // 门缝边框与铰链阴影
      g.strokeStyle = '#474f4c'; g.lineWidth = 6;
      g.strokeRect(14, 14, w - 28, h - 28);
      // 上方铭牌「交通信号制御機」
      g.fillStyle = tier >= 3 ? '#c8bfa4' : '#ece6d4';
      g.fillRect(36, 36, w - 72, 54);
      g.strokeStyle = '#3d4742'; g.lineWidth = 2; g.strokeRect(36, 36, w - 72, 54);
      g.fillStyle = '#2b3632'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 20px "Yu Gothic", "Meiryo", sans-serif';
      g.fillText('交通信号制御機', w / 2, 56);
      g.font = '600 12px monospace';
      g.fillText(`NO.${100 + (seed % 899)} · 警視庁型`, w / 2, 77);
      // 高压警示三角
      g.fillStyle = tier >= 3 ? '#b58d3c' : '#e0b338';
      g.beginPath(); g.moveTo(w / 2, 112); g.lineTo(w / 2 + 24, 152); g.lineTo(w / 2 - 24, 152); g.closePath(); g.fill();
      g.strokeStyle = '#2d302e'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#2d302e'; g.font = '700 22px sans-serif'; g.fillText('!', w / 2, 140);
      // 下方百叶散热条
      for (let ly = 196; ly <= 272; ly += 14) {
        g.fillStyle = '#3d4442'; g.fillRect(42, ly, w - 84, 6);
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(42, ly + 6, w - 84, 2);
      }
      // 随机锈斑与雨渍
      const rn = [0, 8, 20, 36][tier];
      for (let i = 0; i < rn; i++) {
        g.fillStyle = rnd() > 0.4 ? `rgba(132,66,36,${0.25 + tier * 0.14})` : `rgba(74,98,52,${0.22 + tier * 0.1})`;
        g.beginPath(); g.arc(rnd() * w, rnd() * h, 4 + rnd() * (tier * 9), 0, Math.PI * 2); g.fill();
      }
    });
  }

  function _makeFresnelLensTex(baseHex, ringHex, seed, tier, cracked) {
    const rnd = _sigRng(seed * 97 + tier * 211 + (cracked ? 77 : 0));
    return imageTexture(128, 128, (g, w, h) => {
      const cx = w / 2, cy = h / 2;
      const rad = g.createRadialGradient(cx - 10, cy - 10, 6, cx, cy, 62);
      rad.addColorStop(0, ringHex);
      rad.addColorStop(0.65, baseHex);
      rad.addColorStop(1, '#1b2220');
      g.fillStyle = rad; g.fillRect(0, 0, w, h);
      // 菲涅耳同心折光环与网格压纹
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5;
      for (let r = 10; r <= 56; r += 9) {
        g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      }
      g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1;
      for (let x = 8; x < w; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 8; y < h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      // 污垢尘膜（随状态递增）
      if (tier >= 1) {
        for (let i = 0; i < tier * 10; i++) {
          g.fillStyle = `rgba(42,38,30,${0.12 + tier * 0.08})`;
          g.beginPath(); g.arc(rnd() * w, rnd() * h, 3 + rnd() * 12, 0, Math.PI * 2); g.fill();
        }
      }
      // 蛛网裂纹（T2/T3）
      if (cracked) {
        const ox = cx + (rnd() - 0.5) * 18, oy = cy + (rnd() - 0.5) * 18;
        g.strokeStyle = 'rgba(240,248,250,0.85)'; g.lineWidth = 2;
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
          g.beginPath(); g.moveTo(ox, oy);
          g.lineTo(ox + Math.cos(a) * 58, oy + Math.sin(a) * 58);
          g.stroke();
        }
      }
    });
  }

  function _makePedIconTex(isWalk, seed, tier) {
    const rnd = _sigRng(seed * 41 + tier * 173 + (isWalk ? 19 : 3));
    return imageTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#1d2422'; g.fillRect(0, 0, w, h);
      g.fillStyle = isWalk ? (tier >= 3 ? '#2c594f' : '#3ed4a0') : (tier >= 3 ? '#6b2c25' : '#e84c3c');
      // 站立红人 / 行走绿人剪影
      g.beginPath(); g.arc(64, 28, 11, 0, Math.PI * 2); g.fill();
      if (!isWalk) {
        g.fillRect(52, 43, 24, 34);
        g.fillRect(42, 46, 8, 30); g.fillRect(78, 46, 8, 30);
        g.fillRect(53, 77, 9, 34); g.fillRect(66, 77, 9, 34);
      } else {
        g.fillRect(54, 43, 20, 32);
        g.save(); g.translate(64, 50); g.rotate(0.55); g.fillRect(-4, 0, 8, 28); g.restore();
        g.save(); g.translate(64, 50); g.rotate(-0.55); g.fillRect(-4, 0, 8, 28); g.restore();
        g.save(); g.translate(60, 74); g.rotate(0.42); g.fillRect(-4, 0, 9, 36); g.restore();
        g.save(); g.translate(68, 74); g.rotate(-0.48); g.fillRect(-4, 0, 9, 36); g.restore();
      }
      if (tier >= 2) {
        for (let i = 0; i < tier * 8; i++) {
          g.fillStyle = `rgba(38,34,26,${0.2 + tier * 0.1})`;
          g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 20, 4 + rnd() * 14);
        }
      }
    });
  }

  // 辅助：创建有真实壁厚的闭合圆弧遮阳罩（ExtrudeGeometry 实心厚壁，绝不背面剔除/透视！）
  function _makeSolidVisorGeo(rIn, rOut, depth, startAng, endAng, segs = 18) {
    const sh = new T.Shape();
    for (let i = 0; i <= segs; i++) {
      const a = startAng + (endAng - startAng) * (i / segs);
      const x = Math.cos(a) * rOut, y = Math.sin(a) * rOut;
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    }
    for (let i = segs; i >= 0; i--) {
      const a = startAng + (endAng - startAng) * (i / segs);
      sh.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
    }
    sh.closePath();
    const geo = new T.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: false,
      curveSegments: 1,
    });
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z > depth * 0.5) {
        const y = pos.getY(i);
        const slope = Math.max(-0.04, (y / rOut) * 0.055);
        pos.setZ(i, z + slope);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  function buildTrafficSignal(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.38;
    const tier = HKP.getWearTier(weathering);
    const rnd = _sigRng(seed * 19 + tier * 83);
    const root = HKP.createPropRoot(parent, opts, `prop_signal_t${tier}`);
    root.userData.__hkAllowGuardedFlatten = true;

    // ========== 单一真源锚点常量（共面 Z=0，彻底杜绝穿模与错位） ==========
    const FOOTING_H = 0.14;
    const ARM_Y0 = 3.22;
    const ARM_PEAK_Y = 3.44;
    const HEAD_X = -1.44;
    const HEAD_Y = 3.06;
    const HEAD_H = 0.38;
    const HEAD_TOP_Y = HEAD_Y + HEAD_H * 0.5;
    const ARM_END_Y = 3.40;

    // 4 状态倾角（只倾杆身与上部组件，底座水泥墩永远水平严密贴地 y=0！）
    const tiltMag = [0, 0.022, 0.068, 0.128][tier];
    const tiltSign = (seed % 2 === 0) ? 1 : -1;
    const baseTiltRz = tiltMag * tiltSign;
    const baseTiltRx = tier >= 2 ? (rnd() - 0.5) * 0.04 * tier : 0;

    // 4 个真正独立可拆部件（勾选显隐 100% 精准对应）
    const poleG = group(root, 0, 0, 0, 'pole');
    const upperTilt = group(root, 0, FOOTING_H, 0, 'upperTilt');
    upperTilt.rotation.set(baseTiltRx, 0, baseTiltRz);

    const poleTiltG = group(poleG, 0, FOOTING_H, 0, 'poleTilt');
    poleTiltG.rotation.set(baseTiltRx, 0, baseTiltRz);

    const ctrlG = group(upperTilt, 0, 0, 0, 'controller');
    const headG = group(upperTilt, 0, 0, 0, 'head');
    const lampG = group(upperTilt, 0, 0, 0, 'lamps');

    // 每状态随机程序化材质
    const poleMat = HKP.makeToonMat({ map: _makeSignalPoleTex(seed, tier), gradientMap: toonRamp });
    const bodyMat = HKP.makeToonMat({ map: _makeSignalBodyTex(seed, tier), gradientMap: toonRamp });
    const ctrlFrontTex = _makeCtrlBoxTex(seed, tier);
    const clampMat = tier >= 2 ? M.rust : M.dark;
    const boltMat  = tier >= 2 ? M.rust : M.steel;
    const wireRedMat = HKP.makeToonMat({ color: 0xb83a2d, gradientMap: toonRamp });
    const wireYelMat = HKP.makeToonMat({ color: 0xc99c2e, gradientMap: toonRamp });
    const wireBluMat = HKP.makeToonMat({ color: 0x2d6898, gradientMap: toonRamp });
    const vineMat    = HKP.makeToonMat({ color: tier >= 3 ? 0x455834 : 0x526b3a, gradientMap: toonRamp });

    // ==================== PART 1: pole（水平贴地水泥墩 + 碎块/藤蔓 + 倾斜立柱/检修门 + 共面弧形悬臂） ====================
    // 1) 八角水泥地基（固定在未倾斜的 poleG 根部，底面永远严密贴平 y=0，绝不悬空！）
    const footing = mesh(new T.CylinderGeometry(0.24, 0.29, FOOTING_H, 8), tier >= 2 ? M.concrete : M.concrete, poleG, true, true);
    footing.position.y = FOOTING_H * 0.5;
    outline(footing, lineInk, 30);
    cylinder(poleG, clampMat, [0, FOOTING_H - 0.01, 0], [0, FOOTING_H + 0.012, 0], 0.19, 12);

    // T2/T3 基座周边风化细节：苔藓斑块、崩裂混凝土碎块（全部水平贴地 y=0，逐一按真实几何自动配碰撞体）
    const poleRubbleCols = [];
    if (tier >= 2) {
      const rubbleCnt = tier >= 3 ? 6 : 3;
      for (let r = 0; r < rubbleCnt; r++) {
        const ang = rnd() * TAU;
        const dist = 0.28 + rnd() * 0.16;
        const rw = 0.045 + rnd() * 0.045, rh = 0.024 + rnd() * 0.025, rd = 0.04 + rnd() * 0.04;
        const chunk = box(poleG, r % 2 === 0 ? M.concrete : M.concrete, Math.cos(ang) * dist, rh * 0.5, Math.sin(ang) * dist, rw, rh, rd, true);
        chunk.rotation.y = rnd() * TAU;
        const rcol = HKP.colliderFromNode(chunk, { id: `ts_rubble_${r}`, kind: 'solid', pad: 0.002 });
        if (rcol) poleRubbleCols.push(rcol);
      }
    }

    // 2) 铸铁重型法兰盘（下埋 2.5cm 进预埋铁板，大倾角也零悬空）+ 6 枚六角螺栓（T3 缺失 2 枚）
    cylinder(poleTiltG, clampMat, [0, -0.025, 0], [0, 0.055, 0], 0.165, 12);
    for (let b = 0; b < 6; b++) {
      if (tier >= 3 && (b === 1 || b === 4)) continue; // T3 螺栓锈断缺失
      const a = (b / 6) * TAU;
      const bx = Math.cos(a) * 0.13, bz = Math.sin(a) * 0.13;
      cylinder(poleTiltG, boltMat, [bx, 0.052, bz], [bx, 0.092, bz], 0.014, 6);
    }

    // 3) 阶梯变径镀锌钢杆 + 过渡法兰环 + 杆顶圆帽
    cylinder(poleTiltG, tier >= 2 ? M.rust : poleMat, [0, 0.055, 0], [0, 0.72, 0], 0.092, 12);
    cylinder(poleTiltG, poleMat, [0, 0.72, 0], [0, 2.22, 0], 0.078, 12);
    cylinder(poleTiltG, poleMat, [0, 2.22, 0], [0, 3.36, 0], 0.066, 12);
    cylinder(poleTiltG, clampMat, [0, 0.70, 0], [0, 0.74, 0], 0.098, 12);
    cylinder(poleTiltG, clampMat, [0, 2.20, 0], [0, 2.24, 0], 0.084, 12);
    ellipsoid(poleTiltG, clampMat, 0, 3.38, 0, 0.074, 0.032, 0.074, smoothStone);
    cylinder(poleTiltG, clampMat, [0, 3.39, 0], [0, 3.45, 0], 0.022, 8);

    // 真实子节点挂线锚点（随 poleTiltG 倾斜同步变换，供场景架空电线通过 getWorldPosition() 精确接驳）
    const wireAnchorPoleTop = new T.Object3D();
    wireAnchorPoleTop.name = 'wire_anchor_poleTop';
    wireAnchorPoleTop.position.set(0, 3.45, 0);
    poleTiltG.add(wireAnchorPoleTop);
    const wireAnchorArmRoot = new T.Object3D();
    wireAnchorArmRoot.name = 'wire_anchor_armRoot';
    wireAnchorArmRoot.position.set(0, 3.22, 0);
    poleTiltG.add(wireAnchorArmRoot);
    root.userData.wireAnchors = [wireAnchorPoleTop, wireAnchorArmRoot];
    root.userData.wireAnchorMap = { poleTop: wireAnchorPoleTop, armRoot: wireAnchorArmRoot };

    // 底部电路检修门（T0/T1 紧闭，T2 微撬，T3 铰链半掀开露出内部黑腔与垂出线头！）
    box(poleTiltG, M.dark, 0, 0.42, 0.082, 0.078, 0.20, 0.018, false); // 内部凹腔
    const hatchPivot = group(poleTiltG, -0.045, 0.42, 0.094, 'hatchPivot');
    hatchPivot.rotation.y = tier === 0 ? 0 : (tier === 1 ? 0 : (tier === 2 ? -0.22 : -1.05));
    box(hatchPivot, clampMat, 0.045, 0, 0.008, 0.092, 0.22, 0.018, true);
    box(hatchPivot, boltMat,  0.072, 0, 0.020, 0.016, 0.034, 0.012);
    if (tier >= 3) {
      curve(poleTiltG, wireRedMat, [[0, 0.44, 0.088], [0.02, 0.36, 0.135], [-0.01, 0.28, 0.125]], 0.008, 8, 5);
      curve(poleTiltG, wireYelMat, [[0.015, 0.40, 0.088], [0.04, 0.33, 0.128], [0.03, 0.25, 0.115]], 0.007, 8, 5);
    }

    // 4 道外部电缆抱箍（T2/T3 中段一处松脱歪斜）+ 沿杆橡胶线管（T2/T3 中段松垂鼓出）
    const clampYs = [0.85, 1.45, 2.12, 2.92];
    for (let ci = 0; ci < clampYs.length; ci++) {
      const cy = clampYs[ci];
      if (tier >= 3 && ci === 2) continue; // T3 缺失一道抱箍
      const cg = group(poleTiltG, 0, cy, 0);
      if (tier >= 2 && ci === 1) cg.rotation.z = 0.18;
      cylinder(cg, clampMat, [0, 0, 0], [0, 0.032, 0], 0.085, 12);
    }
    const cableSag = tier >= 3 ? 0.14 : (tier === 2 ? 0.07 : (tier === 1 ? 0.02 : 0));
    const cablePts = [
      [0.06, 1.24, -0.055],
      [0.07 + cableSag * 0.4, 2.02, -0.072 - cableSag],
      [0.05, 3.12, -0.065],
      [-0.36, 3.41, -0.055],
      [-1.05, 3.42 - cableSag * 0.6, -0.060],
      [HEAD_X + 0.06, HEAD_Y + 0.04, -0.105]
    ];
    curve(poleTiltG, M.dark, cablePts, 0.014, 22, 6);

    // T3 废土藤蔓：沿立柱底部缠绕爬升至控制箱与中段
    if (tier >= 3) {
      const vinePts = [];
      for (let vi = 0; vi <= 14; vi++) {
        const t = vi / 14;
        const vy = 0.04 + t * 1.95;
        const va = t * Math.PI * 3.8 + seed * 0.7;
        const vr = (vy < 0.72 ? 0.102 : 0.088);
        vinePts.push([Math.cos(va) * vr, vy, Math.sin(va) * vr]);
      }
      curve(poleTiltG, vineMat, vinePts, 0.014, 28, 6);
      // 几簇藤蔓叶片贴在藤条上
      for (let li = 2; li < vinePts.length; li += 2) {
        const p = vinePts[li];
        const lf = ellipsoid(poleTiltG, vineMat, p[0] * 1.15, p[1], p[2] * 1.15, 0.045, 0.018, 0.032, smoothStone);
        lf.rotation.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.6);
      }
    }

    // 4) 弧形弯管悬臂 + 实心抱箍套筒 + 三角加强筋 + 末端实心封口端盖 + 精准同轴吊装短管
    cylinder(poleTiltG, clampMat, [0, ARM_Y0 - 0.11, 0], [0, ARM_Y0 + 0.11, 0], 0.092, 12);
    box(poleTiltG, clampMat, -0.12, ARM_Y0 - 0.02, 0, 0.16, 0.12, 0.044, true);
    const armPts = [
      [-0.04, ARM_Y0, 0],
      [-0.34, ARM_PEAK_Y, 0],
      [-0.92, ARM_PEAK_Y + 0.03, 0],
      [HEAD_X, ARM_END_Y, 0],
    ];
    curve(poleTiltG, poleMat, armPts, 0.050, 24, 12);
    cylinder(poleTiltG, clampMat, [HEAD_X + 0.055, ARM_END_Y + 0.004, 0], [HEAD_X - 0.055, ARM_END_Y - 0.004, 0], 0.062, 12);
    ellipsoid(poleTiltG, clampMat, HEAD_X - 0.055, ARM_END_Y - 0.004, 0, 0.058, 0.058, 0.058, smoothStone);
    cylinder(poleTiltG, clampMat, [HEAD_X, ARM_END_Y, 0], [HEAD_X, HEAD_TOP_Y - 0.02, 0], 0.034, 10);
    box(poleTiltG, clampMat, HEAD_X, HEAD_TOP_Y + 0.005, 0, 0.16, 0.042, 0.12, true);

    // T2/T3 灯箱背面脱垂断缆（放入可摆动分组，交互/微风时会晃动！）
    const dangleCableG = group(poleTiltG, HEAD_X + 0.26, HEAD_Y - 0.02, -0.10, 'dangleCable');
    if (tier >= 2) {
      curve(dangleCableG, M.dark, [[0, 0, 0], [0.06, -0.28, -0.04], [-0.02, -0.52, -0.01]], 0.011, 10, 5);
    }
    if (tier >= 3) {
      curve(dangleCableG, wireRedMat, [[-0.22, 0, 0], [-0.15, -0.36, -0.06], [-0.26, -0.74, -0.02]], 0.010, 12, 5);
      curve(dangleCableG, M.dark,     [[-0.45, -0.02, 0], [-0.52, -0.26, 0.03], [-0.46, -0.46, -0.02]], 0.010, 10, 5);
    }

    // ==================== PART 2: controller（真实空腔控制箱 + 可开合铰链门 + 内部继电器与彩色线束） ====================
    const ctrlPivot = group(ctrlG, 0.225, 1.04, 0);
    // 5 面厚壁实体箱体围成真实内腔（顶/底/左/右/背板，每板厚 1.8cm，绝非实心方块！）
    const cw = 0.28, ch = 0.44, cd = 0.22, wt = 0.018;
    box(ctrlPivot, poleMat, 0, 0, -cd * 0.5 + wt * 0.5, cw, ch, wt, true);             // 背板
    box(ctrlPivot, poleMat, -cw * 0.5 + wt * 0.5, 0, 0, wt, ch, cd, true);             // 左壁
    box(ctrlPivot, poleMat,  cw * 0.5 - wt * 0.5, 0, 0, wt, ch, cd, true);             // 右壁
    box(ctrlPivot, poleMat, 0,  ch * 0.5 - wt * 0.5, 0, cw, wt, cd, true);             // 顶板
    box(ctrlPivot, poleMat, 0, -ch * 0.5 + wt * 0.5, 0, cw, wt, cd, true);             // 底板

    // 内部配电元件（深色底板 + 继电器模块 + 端子排 + T0/T1 绿色运行指示灯 + T2/T3 散出彩色电线）
    box(ctrlPivot, M.dark, 0, 0, -cd * 0.5 + wt + 0.012, cw - 0.05, ch - 0.06, 0.02, false);
    box(ctrlPivot, tier >= 3 ? M.rust : M.steel, -0.045, 0.08, -0.04, 0.075, 0.09, 0.055, true);
    box(ctrlPivot, M.dark,                        0.055, 0.07, -0.04, 0.065, 0.11, 0.050, true);
    box(ctrlPivot, tier >= 2 ? M.rust : M.steel,  0.00, -0.09, -0.05, 0.16, 0.045, 0.045, true); // 端子排
    const ctrlLedMat = new T.MeshPhongMaterial({ color: 0x34e89e, emissive: 0x1ee088, emissiveIntensity: tier <= 1 ? 1.2 : 0.02 });
    const ctrlLed = mesh(new T.SphereGeometry(0.012, 8, 8), ctrlLedMat, ctrlPivot, false, false);
    ctrlLed.position.set(0.06, 0.13, -0.01);
    if (tier >= 2) {
      curve(ctrlPivot, wireRedMat, [[-0.04, 0.04, -0.02], [0.02, -0.04, 0.08], [0.05, -0.14, 0.12]], 0.007, 8, 5);
      curve(ctrlPivot, wireYelMat, [[0.03, 0.02, -0.02], [-0.02, -0.08, 0.09], [-0.04, -0.18, 0.14]], 0.007, 8, 5);
    }
    if (tier >= 3) {
      curve(ctrlPivot, wireBluMat, [[0.05, -0.06, -0.02], [0.08, -0.18, 0.11], [0.06, -0.34, 0.13]], 0.007, 10, 5);
    }

    // 独立可旋转左铰链门板（T0/T1 紧闭，T2 微开 18° 露缝，T3 大敞 68° 摇晃！）
    const baseDoorOpen = tier === 0 ? 0 : (tier === 1 ? 0 : (tier === 2 ? -0.32 : -1.18));
    const ctrlDoorPivot = group(ctrlPivot, -cw * 0.5 + 0.008, 0, cd * 0.5 - 0.006, 'ctrlDoorPivot');
    ctrlDoorPivot.rotation.y = baseDoorOpen;
    box(ctrlDoorPivot, poleMat, cw * 0.5 - 0.008, 0, 0.009, cw - 0.012, ch - 0.016, 0.018, true);
    plaque(ctrlDoorPivot, 0.245, 0.395, cw * 0.5 - 0.008, 0, 0.020, ctrlFrontTex);
    box(ctrlDoorPivot, boltMat, cw - 0.028, -0.02, 0.024, 0.018, 0.062, 0.018); // 门把手

    // 顶部实体斜坡遮雨檐（T3 略微砸歪）+ 双道 U 型安装抱箍 + 底部进线弯管
    const cHood = box(ctrlPivot, clampMat, 0, 0.232, 0.012, 0.31, 0.028, 0.25, true);
    cHood.rotation.set(0.10, 0, tier >= 3 ? -0.08 : 0);
    for (const uy of [-0.14, 0.14]) {
      box(ctrlPivot, clampMat, -0.175, uy, 0, 0.14, 0.038, 0.155, true);
    }
    curve(ctrlPivot, M.dark, [[-0.04, -0.22, 0], [-0.08, -0.32, 0], [-0.18, -0.29, 0]], 0.016, 8, 6);

    // ==================== PART 3 & 4: head（主灯箱+实心厚壁遮阳罩+掉落残片+行人灯） & lamps（镜片+碎玻璃+3D电火花） ====================
    const headRoll = tier >= 3 ? -0.085 : (tier === 2 ? -0.04 : 0);
    const mainHeadPos = [HEAD_X, HEAD_Y, 0];

    const mainHeadShell = group(headG, ...mainHeadPos);
    mainHeadShell.rotation.z = headRoll;
    rounded(mainHeadShell, bodyMat, 0, 0, 0, 1.28, HEAD_H, 0.22, 0.045);
    rounded(mainHeadShell, clampMat, 0, 0, 0.105, 1.21, 0.335, 0.038, 0.026);
    box(mainHeadShell, clampMat, 0, 0, -0.112, 0.96, 0.12, 0.032, true);

    const mainLampsRoot = group(lampG, ...mainHeadPos);
    mainLampsRoot.rotation.z = headRoll;

    // 3 组菲涅耳镜片材质（青绿 / 琥珀黄 / 朱红）
    const tealTex  = _makeFresnelLensTex('#236b5e', '#65e8c2', seed, tier, tier >= 3);
    const amberTex = _makeFresnelLensTex('#9c7728', '#ffcf54', seed, tier, tier >= 2);
    const redTex   = _makeFresnelLensTex('#8a2b24', '#ff5b4a', seed, tier, false);

    const tealMat  = new T.MeshPhongMaterial({ map: tealTex,  color: 0xffffff, emissive: 0x16a87a, emissiveIntensity: 0.04, shininess: 68 });
    const amberMat = new T.MeshPhongMaterial({ map: amberTex, color: 0xffffff, emissive: 0xd9921e, emissiveIntensity: 0.04, shininess: 68 });
    const redMat   = new T.MeshPhongMaterial({ map: redTex,   color: 0xffffff, emissive: 0xd62e20, emissiveIntensity: 0.04, shininess: 68 });

    const solidVisorGeo = _makeSolidVisorGeo(0.130, 0.148, 0.21, -Math.PI * 0.07, Math.PI * 1.07, 18);

    const lensSpecs = [
      { x: -0.375, mat: tealMat,  missing: tier >= 3, visorTiltX: tier === 2 ? 0.07 : 0, visorRollZ: tier === 2 ? 0.08 : 0 },
      { x:  0.000, mat: amberMat, missing: false,     visorTiltX: tier >= 2 ? 0.08 : (tier === 1 ? 0.02 : 0), visorRollZ: tier >= 2 ? 0.05 : 0 },
      { x:  0.375, mat: redMat,   missing: false,     visorTiltX: tier >= 3 ? 0.22 : 0, visorRollZ: tier >= 3 ? -0.14 : 0 },
    ];
    const visorHoods = [];
    for (let i = 0; i < lensSpecs.length; i++) {
      const sp = lensSpecs[i];
      if (!sp.missing) {
        const hood = mesh(solidVisorGeo, bodyMat, mainHeadShell, true, true);
        hood.position.set(sp.x, 0, 0.118);
        hood.rotation.set(sp.visorTiltX, 0, sp.visorRollZ);
        outline(hood, lineInk, 38);
        visorHoods.push(hood);
      } else {
        // T3 左侧绿灯遮阳罩脱落：灯口只剩一截弯曲卡口残缘，脱落的完整厚壁遮阳罩掉在基座旁地面上（y=0贴地！）
        const stubGeo = _makeSolidVisorGeo(0.130, 0.148, 0.045, Math.PI * 0.25, Math.PI * 0.78, 10);
        const stub = mesh(stubGeo, clampMat, mainHeadShell, true, true);
        stub.position.set(sp.x, 0, 0.118);
        outline(stub, lineInk, 38);
      }

      cylinder(mainLampsRoot, M.rubber, [sp.x, 0, 0.114], [sp.x, 0, 0.148], 0.132, 20);
      if (i === 1 && tier >= 3) {
        cylinder(mainLampsRoot, M.dark, [sp.x, 0, 0.142], [sp.x, 0, 0.154], 0.112, 20);
        mesh(arbitraryGeometry([
          sp.x - 0.095, -0.060, 0.164, sp.x - 0.034, -0.100, 0.162, sp.x - 0.012, 0.060, 0.163,
          sp.x + 0.068, -0.095, 0.164, sp.x + 0.105, -0.001, 0.163, sp.x + 0.026, -0.042, 0.164
        ]), M.glass, mainLampsRoot, false, false);
      } else {
        const disc = mesh(new T.CylinderGeometry(0.114, 0.114, 0.018, 22), sp.mat, mainLampsRoot, false, false);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(sp.x, 0, 0.150);
      }
    }

    // T3 掉落在地面的遮阳罩残片（放在未倾斜的 root 下，贴紧 y=0，并归入 head 可拆部件显隐联动）
    let fallenVisor = null;
    if (tier >= 3) {
      fallenVisor = mesh(solidVisorGeo, bodyMat, root, true, true);
      fallenVisor.rotation.set(-Math.PI * 0.5, 0.45, 0.8);
      fallenVisor.position.set(-0.56, 0.02, 0.24);
      outline(fallenVisor, lineInk, 38);
    }

    // 杆身中段附带双色行人信号灯（T2 微歪，T3 明显歪斜 + 下方绿人灯罩脱落 + 绿人灯碎裂发黑）
    const pedPos = [0, 1.74, 0.165];
    const pedRoll = tier >= 3 ? 0.16 : (tier === 2 ? 0.07 : 0);
    const pedShell = group(headG, ...pedPos);
    pedShell.rotation.z = pedRoll;
    box(pedShell, clampMat, 0, 0, -0.105, 0.09, 0.14, 0.13, true);
    rounded(pedShell, bodyMat, 0, 0, 0, 0.25, 0.44, 0.18, 0.028);
    box(pedShell, clampMat, 0, 0, 0.088, 0.21, 0.39, 0.02, true);
    const pedVisorYs = tier >= 3 ? [0.095] : [0.095, -0.095]; // T3 脱落下方绿人灯遮阳罩
    for (const vy of pedVisorYs) {
      box(pedShell, bodyMat, 0, vy + 0.082, 0.145, 0.182, 0.016, 0.115, true);
      box(pedShell, bodyMat, -0.083, vy + 0.030, 0.138, 0.016, 0.112, 0.098, true);
      box(pedShell, bodyMat,  0.083, vy + 0.030, 0.138, 0.016, 0.112, 0.098, true);
    }

    const pedLamps = group(lampG, ...pedPos);
    pedLamps.rotation.z = pedRoll;
    const pedRedMat   = new T.MeshPhongMaterial({ map: _makePedIconTex(false, seed, tier), emissive: 0xc93528, emissiveIntensity: 0.04, shininess: 48 });
    const pedGreenMat = new T.MeshPhongMaterial({ map: _makePedIconTex(true,  seed, tier), emissive: 0x1ea87c, emissiveIntensity: 0.04, shininess: 48 });
    const pedTop = mesh(new T.PlaneGeometry(0.15, 0.15), pedRedMat, pedLamps, false, false); pedTop.position.set(0, 0.095, 0.102);
    if (tier >= 3) {
      // T3 行人绿灯碎裂发黑
      const pedDead = mesh(new T.PlaneGeometry(0.15, 0.15), M.dark, pedLamps, false, false);
      pedDead.position.set(0, -0.095, 0.102);
    } else {
      const pedBot = mesh(new T.PlaneGeometry(0.15, 0.15), pedGreenMat, pedLamps, false, false);
      pedBot.position.set(0, -0.095, 0.102);
    }

    // ==================== 3D 电火花粒子池 + 前向防透罩聚光灯 + 湿润柏油路面暖光反射池 ====================
    const sparkLight = HKProps.createManagedSpotLight(0xffb84d, 0, 8.6, Math.PI * 0.42, 0.92, 1.5);
    sparkLight.position.set(HEAD_X, HEAD_Y - 0.04, 0.28);
    const sparkTarget = new T.Object3D();
    sparkTarget.position.set(HEAD_X, 0.0, 1.15);
    lampG.add(sparkTarget);
    sparkLight.target = sparkTarget;
    sparkLight.userData.lightPriority = 10;
    sparkLight.userData.noShadowPool = true;
    lampG.add(sparkLight);
    // 湿润夜空气柔光晕贴片（严格位于遮阳罩开口前方 z=0.22，绝不穿罩；零悬空地面假贴片）
    let signalHaloSprite = null;
    let pedHaloSprite = null;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const hc = document.createElement('canvas'); hc.width = 64; hc.height = 64;
      const hctx = hc.getContext('2d');
      if (hctx) {
        // 纯白-透明柔和径向渐变：颜色完全交回 SpriteMaterial.color 单次控制，避免橙×橙叠成血红/砖红
        const g = hctx.createRadialGradient(32, 32, 1, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,0.92)');
        g.addColorStop(0.28, 'rgba(255,255,255,0.44)');
        g.addColorStop(0.62, 'rgba(255,255,255,0.12)');
        g.addColorStop(1, 'rgba(255,255,255,0.0)');
        hctx.fillStyle = g; hctx.fillRect(0, 0, 64, 64);
        const hTex = new T.CanvasTexture(hc);
        const hMat = new T.SpriteMaterial({ map: hTex, color: 0xffc654, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
        signalHaloSprite = new T.Sprite(hMat);
        signalHaloSprite.position.set(HEAD_X, HEAD_Y - 0.032, 0.145);
        signalHaloSprite.scale.set(0.28, 0.24, 1);
        lampG.add(signalHaloSprite);

        const pMat = new T.SpriteMaterial({ map: hTex, color: 0xff5a36, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
        pedHaloSprite = new T.Sprite(pMat);
        pedHaloSprite.position.set(0, 1.86, 0.21);
        pedHaloSprite.scale.set(0.24, 0.22, 1);
        lampG.add(pedHaloSprite);
      }
    }

    // 灯口朝向 + 俯角遮挡衰减：灯头世界前向 +Z 与「灯口 → 相机」方向点积为 facing；
    // 相机高于灯罩越陡（dy/dist 越大）或偏离灯口正面时，光晕柔滑收敛进黑色遮阳罩内侧。
    const haloFacingVis = (sprite) => {
      if (!sprite) return 0;
      _smReadCameraPos(_smCamPos);
      sprite.getWorldPosition(_smHaloPos);
      const dx = _smCamPos.x - _smHaloPos.x;
      const dy = _smCamPos.y - _smHaloPos.y;
      const dz = _smCamPos.z - _smHaloPos.z;
      const dist = Math.hypot(dx, dy, dz) || 1e-4;
      lampG.getWorldQuaternion(_smQuat);
      _smFwdDir.set(0, 0, 1).applyQuaternion(_smQuat);
      const facing = (_smFwdDir.x * dx + _smFwdDir.y * dy + _smFwdDir.z * dz) / dist;
      return _smSmoothstep(0.10, 0.55, facing)
        * _smSmoothstep(0.92, 0.42, clamp(dy / dist, 0, 1));
    };

    const ctrlSparkLight = HKProps.createManagedPointLight(0x7ad7ff, 0, 1.5, 2.0);
    ctrlSparkLight.position.set(0.24, 1.04, 0.22);
    ctrlSparkLight.userData.lightPriority = 8;
    lampG.add(ctrlSparkLight);

    const sparkPool = [];
    const sparkGeo = new T.OctahedronGeometry(0.016, 0);
    const sparkMatA = new T.MeshBasicMaterial({ color: 0xfff0a8 });
    const sparkMatB = new T.MeshBasicMaterial({ color: 0x7be0ff });
    for (let si = 0; si < 12; si++) {
      const sm = new T.Mesh(sparkGeo, si % 2 === 0 ? sparkMatA : sparkMatB);
      sm.visible = false;
      lampG.add(sm);
      sparkPool.push({ mesh: sm, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 });
    }
    const spawnSparks = (origin, count = 8) => {
      let spawned = 0;
      for (const sp of sparkPool) {
        if (spawned >= count) break;
        sp.mesh.position.set(origin[0] + (Math.random() - 0.5) * 0.06, origin[1] + (Math.random() - 0.5) * 0.06, origin[2]);
        sp.vx = (Math.random() - 0.5) * 1.1;
        sp.vy = 0.4 + Math.random() * 1.1;
        sp.vz = 0.35 + Math.random() * 0.9;
        sp.life = 0.35 + Math.random() * 0.45;
        sp.maxLife = sp.life;
        sp.mesh.visible = true;
        spawned++;
      }
    };

    // ==================== 4 档截然不同的电子与物理交互 ====================
    let phaseTimer = 0;
    let burstTimer = 0;   // 短路爆发倒计时（T2/T3 点击触发）
    let shakeEnergy = 0;  // 拍击/触发时的杆体与箱门阻尼震动能量
    let pedRequestTimer = 0;

    const initCfg = [
      { state: 'cycle',  status: 'T0 正常通电：自动绿→绿闪→黄→红循环（点击可请求行人过街/切全红）' },
      { state: 'aging',  status: 'T1 轻度老化：相位运行中、偶发接触抖动（点击拍打检修/手动切灯）' },
      { state: 'blink',  status: 'T2 电路故障：黄灯警示频闪（点击敲击控制箱触发错乱跳闪/断电）' },
      { state: 'dead',   status: 'T3 彻底断电死寂（点击拍击残骸触发 1.8s 残电短路与 3D 电火花爆发！）' },
    ][tier];

    HKP.attachElectronicFX(root, {
      id: 'trafficSignal',
      label: tier === 0 ? '行人请求 / 切换信号相位' : (tier === 1 ? '拍打检修 / 手动切相位' : (tier === 2 ? '敲击故障控制箱' : '拍击废土残骸（触发残电短路火花）')),
      initialState: initCfg.state,
      initialStatus: initCfg.status,
      onTrigger(api) {
        shakeEnergy = 1.0;
        if (tier >= 3) {
          // T3 每次点击都瞬间引爆 1.8s 剧烈残电短路 + 3D 电火花从黄灯腔和控制箱同时迸溅！
          api.state = 'shortBurst';
          burstTimer = 1.85;
          spawnSparks([HEAD_X, HEAD_Y, 0.18], 6);
          spawnSparks([0.23, 1.04, 0.12], 6);
          api.statusText = 'T3 残电短路爆发！3D 电火花迸溅与红灯抽搐中…';
          api.audioHint = 'spark_short';
        } else if (tier === 2) {
          if (api.state === 'blink') {
            api.state = 'glitch';
            burstTimer = 2.2;
            spawnSparks([0.23, 1.04, 0.12], 5);
            api.statusText = 'T2 敲击控制箱：继电器打火、红黄绿错乱跳闪！';
            api.audioHint = 'spark_short';
          } else if (api.state === 'glitch') {
            api.state = 'dead';
            api.statusText = 'T2 强行拍断电源（已熄灭，再点重启黄闪）';
            api.audioHint = 'relay_dead';
          } else {
            api.state = 'blink';
            api.statusText = 'T2 恢复故障黄灯间歇警示闪烁';
            api.audioHint = 'relay_click';
          }
        } else if (tier === 1) {
          if (api.state === 'aging') {
            api.state = 'redOnly';
            api.statusText = 'T1 拍打稳压：手动锁定车行红灯 / 行人绿灯';
          } else if (api.state === 'redOnly') {
            api.state = 'greenOnly';
            api.statusText = 'T1 拍打稳压：手动锁定车行绿灯 / 行人红灯';
          } else {
            api.state = 'aging';
            api.statusText = 'T1 恢复老化自动相位循环';
          }
          api.audioHint = 'relay_click';
        } else {
          // T0 完好态：自动循环 ↔ 行人过街请求（绿闪切红） ↔ 全红应急禁行
          if (api.state === 'cycle') {
            api.state = 'pedRequest';
            pedRequestTimer = 5.0;
            api.statusText = 'T0 行人过街按钮已按下：绿灯快闪切红，行人绿灯放行中';
          } else if (api.state === 'pedRequest') {
            api.state = 'allRed';
            api.statusText = 'T0 应急全红禁行模式（车行与行人全红警示）';
          } else {
            api.state = 'cycle';
            api.statusText = 'T0 恢复标准绿→绿闪→黄→红相位循环';
          }
          api.audioHint = 'relay_click';
        }
      },
      onReset() {
        burstTimer = 0; shakeEnergy = 0; pedRequestTimer = 0;
        sparkLight.intensity = 0; ctrlSparkLight.intensity = 0;
        for (const sp of sparkPool) sp.mesh.visible = false;
      },
      onUpdate(dt, api) {
        const _bloomOn = !!(typeof window !== 'undefined' && window.HKPostBloom && typeof window.HKPostBloom.isEnabled === 'function' && window.HKPostBloom.isEnabled());
        const _haloBloomMul = _bloomOn ? 0.40 : 1.0;
        const d = Math.min(dt || 0.016, 0.05);
        phaseTimer += d;
        const sigHaloVis = haloFacingVis(signalHaloSprite);
        const pedHaloVis = haloFacingVis(pedHaloSprite);

        // 同步 T3 掉落遮阳罩残片与 head 部件的显隐
        if (fallenVisor) fallenVisor.visible = headG.visible;

        // 物理动态：拍击阻尼回弹 + T2/T3 箱门与断缆微风摆动
        shakeEnergy = Math.max(0, shakeEnergy - d * 2.4);
        const shakeWave = Math.sin(phaseTimer * 36) * shakeEnergy * 0.018;
        poleTiltG.rotation.z = baseTiltRz + shakeWave;
        upperTilt.rotation.z = baseTiltRz + shakeWave;

        const windSway = tier >= 2 ? Math.sin(phaseTimer * (tier >= 3 ? 2.2 : 1.5)) * (tier >= 3 ? 0.09 : 0.03) : 0;
        ctrlDoorPivot.rotation.y = baseDoorOpen + windSway + Math.sin(phaseTimer * 22) * shakeEnergy * 0.24;
        if (tier >= 2) {
          dangleCableG.rotation.z = Math.sin(phaseTimer * 2.8) * 0.06 + Math.sin(phaseTimer * 18) * shakeEnergy * 0.22;
        }

        // 更新 3D 电火花粒子物理（重力抛物线 + 缩放消散）
        for (const sp of sparkPool) {
          if (!sp.mesh.visible) continue;
          sp.life -= d;
          if (sp.life <= 0) { sp.mesh.visible = false; continue; }
          sp.vy -= 4.8 * d;
          sp.mesh.position.x += sp.vx * d;
          sp.mesh.position.y += sp.vy * d;
          sp.mesh.position.z += sp.vz * d;
          const sc = Math.max(0.05, sp.life / sp.maxLife);
          sp.mesh.scale.setScalar(sc);
        }

        // 默认关闭局部火花灯
        sparkLight.intensity = 0;
        ctrlSparkLight.intensity = 0;

        if (api.state === 'dead') {
          tealMat.emissiveIntensity = 0.01; amberMat.emissiveIntensity = 0.01; redMat.emissiveIntensity = 0.01;
          pedRedMat.emissiveIntensity = 0.01; pedGreenMat.emissiveIntensity = 0.01;
          ctrlLedMat.emissiveIntensity = 0.01;
          if (signalHaloSprite && signalHaloSprite.material) signalHaloSprite.material.opacity = 0;
          if (pedHaloSprite && pedHaloSprite.material) pedHaloSprite.material.opacity = 0;
          return;
        }

        if (api.state === 'shortBurst') {
          burstTimer -= d;
          if (burstTimer <= 0) {
            api.state = 'dead';
            api.statusText = 'T3 残电耗尽归于死寂（再次点击可重新拍击触发短路火花）';
            return;
          }
          // 高频随机抽搐闪爆 + 中途二次补发火花
          const pulse = Math.sin(phaseTimer * 52) * Math.sin(phaseTimer * 19);
          const hot = pulse > 0.15 ? (1.2 + Math.random() * 2.2) : 0.03;
          redMat.emissiveIntensity = hot;
          pedRedMat.emissiveIntensity = hot * 0.7;
          tealMat.emissiveIntensity = pulse < -0.55 ? 0.55 : 0.01;
          amberMat.emissiveIntensity = 0;
          ctrlLedMat.emissiveIntensity = hot * 0.8;
          sparkLight.color.setHex(0xff6b3d);
          sparkLight.intensity = hot * 1.4;
          ctrlSparkLight.intensity = hot * 1.1;
          if (Math.random() < d * 4.5) {
            spawnSparks([HEAD_X, HEAD_Y, 0.18], 3);
            spawnSparks([0.23, 1.04, 0.12], 3);
          }
          return;
        }

        if (api.state === 'glitch') {
          burstTimer -= d;
          if (burstTimer <= 0) {
            api.state = 'blink';
            api.statusText = 'T2 错乱结束，回落到故障黄闪（再点可强行断电）';
            return;
          }
          const slot = Math.floor(phaseTimer * 11) % 3;
          tealMat.emissiveIntensity  = slot === 0 ? 1.8 : 0.03;
          amberMat.emissiveIntensity = slot === 1 ? 1.8 : 0.03;
          redMat.emissiveIntensity   = slot === 2 ? 1.8 : 0.03;
          pedRedMat.emissiveIntensity = slot !== 0 ? 1.2 : 0.03;
          pedGreenMat.emissiveIntensity = slot === 0 ? 1.0 : 0.03;
          ctrlLedMat.emissiveIntensity = slot === 1 ? 1.4 : 0.05;
          ctrlSparkLight.intensity = slot === 1 ? 0.9 : 0;
          return;
        }

        if (api.state === 'blink') {
          const uNightSig = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
            ? Number(window.HKWeatherUniforms.uNightMix.value) || 0
            : 0;
          // 柔和怀旧脉冲黄闪（避免黑灭 50% 造成截图或观感断档）+ 行人红灯微弱余辉 + 湿润路面暖琥珀反射池
          const pulse = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(phaseTimer * 3.4));
          const pedWave = 0.78 + 0.22 * Math.sin(phaseTimer * 5.2 + 0.8);
          amberMat.emissiveIntensity = (1.65 + 1.35 * uNightSig) * pulse;
          tealMat.emissiveIntensity = 0.02; redMat.emissiveIntensity = 0.06;
          pedRedMat.emissiveIntensity = (1.00 + 0.85 * uNightSig) * pedWave;
          pedGreenMat.emissiveIntensity = 0.02;
          ctrlLedMat.emissiveIntensity = (0.55 + 0.45 * uNightSig) * pulse;
          sparkLight.color.setHex(0xffb43c);
          sparkLight.intensity = (3.2 + 6.8 * uNightSig) * pulse;
          if (signalHaloSprite && signalHaloSprite.material) {
            signalHaloSprite.material.color.setHex(0xffbe48);
            signalHaloSprite.material.opacity = (0.28 + 0.44 * uNightSig) * pulse * sigHaloVis * _haloBloomMul;
          }
          if (pedHaloSprite && pedHaloSprite.material) {
            pedHaloSprite.material.color.setHex(0xff5232);
            pedHaloSprite.material.opacity = (0.18 + 0.38 * uNightSig) * pedWave * pedHaloVis * _haloBloomMul;
          }
          return;
        }
        if (signalHaloSprite && signalHaloSprite.material) signalHaloSprite.material.opacity = 0;
        if (pedHaloSprite && pedHaloSprite.material) pedHaloSprite.material.opacity = 0;

        if (api.state === 'pedRequest') {
          pedRequestTimer -= d;
          if (pedRequestTimer <= 0) {
            api.state = 'cycle';
            api.statusText = 'T0 行人过街完成，恢复自动相位循环';
            return;
          }
          if (pedRequestTimer > 3.6) {
            const flash = Math.sin(phaseTimer * 14) > 0;
            tealMat.emissiveIntensity = flash ? 1.6 : 0.05;
            amberMat.emissiveIntensity = 0.04; redMat.emissiveIntensity = 0.04;
            pedRedMat.emissiveIntensity = 1.3; pedGreenMat.emissiveIntensity = 0.04;
          } else if (pedRequestTimer > 2.8) {
            tealMat.emissiveIntensity = 0.04; amberMat.emissiveIntensity = 1.65; redMat.emissiveIntensity = 0.04;
            pedRedMat.emissiveIntensity = 1.3; pedGreenMat.emissiveIntensity = 0.04;
          } else {
            tealMat.emissiveIntensity = 0.04; amberMat.emissiveIntensity = 0.04; redMat.emissiveIntensity = 1.65;
            pedRedMat.emissiveIntensity = 0.04; pedGreenMat.emissiveIntensity = 1.45;
          }
          ctrlLedMat.emissiveIntensity = 1.4;
          return;
        }

        if (api.state === 'allRed') {
          const pulse = 1.2 + Math.sin(phaseTimer * 5) * 0.45;
          redMat.emissiveIntensity = pulse; tealMat.emissiveIntensity = 0.03; amberMat.emissiveIntensity = 0.03;
          pedRedMat.emissiveIntensity = pulse; pedGreenMat.emissiveIntensity = 0.03;
          ctrlLedMat.emissiveIntensity = pulse * 0.7;
          sparkLight.color.setHex(0xff4433); sparkLight.intensity = 0.8;
          return;
        }

        if (api.state === 'redOnly') {
          redMat.emissiveIntensity = 1.6; tealMat.emissiveIntensity = 0.04; amberMat.emissiveIntensity = 0.04;
          pedGreenMat.emissiveIntensity = 1.35; pedRedMat.emissiveIntensity = 0.04;
          ctrlLedMat.emissiveIntensity = 1.1;
          return;
        }
        if (api.state === 'greenOnly') {
          tealMat.emissiveIntensity = 1.55; redMat.emissiveIntensity = 0.04; amberMat.emissiveIntensity = 0.04;
          pedRedMat.emissiveIntensity = 1.35; pedGreenMat.emissiveIntensity = 0.04;
          ctrlLedMat.emissiveIntensity = 1.1;
          return;
        }

        // cycle (T0) / aging (T1): 绿 4s → 绿闪 1.2s → 黄 1.4s → 红 4s
        const cyc = phaseTimer % 10.6;
        const isG = cyc < 4.0, isGf = cyc >= 4.0 && cyc < 5.2, isY = cyc >= 5.2 && cyc < 6.6, isR = cyc >= 6.6;
        const flicker = (api.state === 'aging' && Math.sin(phaseTimer * 29) > 0.88) ? 0.35 : 1.0;
        const gVal = isG ? 1.5 : (isGf && Math.sin(phaseTimer * 14) > 0 ? 1.5 : 0.04);
        tealMat.emissiveIntensity  = gVal * flicker;
        amberMat.emissiveIntensity = (isY ? 1.6 : 0.04) * flicker;
        redMat.emissiveIntensity   = (isR ? 1.6 : 0.04) * flicker;
        pedGreenMat.emissiveIntensity = isR ? 1.3 * flicker : 0.04;
        pedRedMat.emissiveIntensity   = isR ? 0.04 : 1.3 * flicker;
        ctrlLedMat.emissiveIntensity  = 1.1 * flicker;
        const uNightCyc = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
          ? Number(window.HKWeatherUniforms.uNightMix.value) || 0
          : 0;
        if (isG || isGf) { sparkLight.color.setHex(0x3be8b0); sparkLight.intensity = gVal * (0.45 + 1.4 * uNightCyc); }
        else if (isY)    { sparkLight.color.setHex(0xffc240); sparkLight.intensity = 0.75 + 2.6 * uNightCyc; }
        else             { sparkLight.color.setHex(0xff4a3b); sparkLight.intensity = 0.75 + 2.4 * uNightCyc; }
        if (signalHaloSprite && signalHaloSprite.material) {
          signalHaloSprite.material.color.copy(sparkLight.color);
          signalHaloSprite.material.opacity = (0.14 + 0.34 * uNightCyc) * flicker * sigHaloVis * _haloBloomMul;
        }
      }
    });

    // ==================== v50 全部件原生贴面 3D 碰撞体（零缺件 · 零错位 · 动态跟随） ====================
    const colliders = [
      // 1) 八角水泥底座 (frustum) + 预埋底板 + 铸铁法兰盘 + 三阶变径立柱 + 杆顶圆帽 + 底部动态检修门
      { type: 'frustum',  tag: 'trunk', a: [0, 0, 0], b: [0, FOOTING_H, 0], rA: 0.29, rB: 0.24, radialSegs: 8 },
      { type: 'cylinder', tag: 'trunk', a: [0, FOOTING_H - 0.01, 0], b: [0, FOOTING_H + 0.012, 0], radius: 0.19, radialSegs: 12 },
      { type: 'cylinder', tag: 'trunk', a: [0, -0.025, 0], b: [0, 0.055, 0], radius: 0.165, radialSegs: 12, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'trunk', a: [0, 0.055, 0],  b: [0, 0.72, 0],  radius: 0.094, radialSegs: 12, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'trunk', a: [0, 0.72, 0],   b: [0, 2.22, 0],  radius: 0.080, radialSegs: 12, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'trunk', a: [0, 2.22, 0],   b: [0, 3.36, 0],  radius: 0.068, radialSegs: 12, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'trunk', a: [0, 3.35, 0],   b: [0, 3.41, 0],  radius: 0.075, radialSegs: 12, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'bough', a: [0, ARM_Y0 - 0.11, 0], b: [0, ARM_Y0 + 0.11, 0], radius: 0.094, radialSegs: 12, bindTo: poleTiltG },
      { type: 'box',      tag: 'branch', center: [0.045, 0, 0.010], size: [0.096, 0.225, 0.026], bindTo: hatchPivot },
      { type: 'box',      tag: 'bough', center: [-0.12, ARM_Y0 - 0.02, 0], size: [0.16, 0.12, 0.044], bindTo: poleTiltG },
      // 2) 严格沿真实曲率采样的弧形弯管悬臂 (tube) + 末端封帽 + 吊装短管与吊耳 + 外侧沿杆电缆 (tube)
      { type: 'tube',     tag: 'bough',  points: HKP.sampleCurvePoints(armPts, 12), radius: 0.053, radialSegs: 10, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'bough',  a: [HEAD_X + 0.055, ARM_END_Y + 0.004, 0], b: [HEAD_X - 0.085, ARM_END_Y - 0.004, 0], radius: 0.062, radialSegs: 10, bindTo: poleTiltG },
      { type: 'cylinder', tag: 'bough',  a: [HEAD_X, ARM_END_Y, 0], b: [HEAD_X, HEAD_TOP_Y - 0.01, 0], radius: 0.036, radialSegs: 10, bindTo: poleTiltG },
      { type: 'box',      tag: 'bough',  center: [HEAD_X, HEAD_TOP_Y + 0.005, 0], size: [0.16, 0.044, 0.12], bindTo: poleTiltG },
      // 柔性线缆不设碰撞体
      // 3) 控制箱实体箱壳 + 遮雨檐 + 动态铰链门板
      { type: 'box',      tag: 'bough',  center: [0, 0, 0], size: [cw, ch, cd], bindTo: ctrlPivot },
      { type: 'box',      tag: 'bough',  center: [0, 0.232, 0.012], size: [0.31, 0.030, 0.25], bindTo: ctrlPivot },
      { type: 'box',      tag: 'branch', center: [cw * 0.5 - 0.008, 0, 0.010], size: [cw - 0.012, ch - 0.016, 0.022], bindTo: ctrlDoorPivot },
      // 4) 行人信号灯箱体 + 安装抱臂 + 每个突出遮阳罩独立贴合盒
      { type: 'box',      tag: 'bough',  center: [0, 0, 0], size: [0.25, 0.44, 0.19], bindTo: pedShell },
      { type: 'box',      tag: 'bough',  center: [0, 0, -0.105], size: [0.095, 0.145, 0.135], bindTo: pedShell },
      ...pedVisorYs.map(vy => ({ type: 'box', tag: 'branch', center: [0, vy + 0.032, 0.145], size: [0.184, 0.125, 0.118], bindTo: pedShell })),
      // 5) 主信号灯箱体 + 每个独立圆筒遮阳罩 (随 T2/T3 歪斜同步跟随) + T3 落地遮阳罩
      { type: 'box',      tag: 'branch', center: [0, 0, 0], size: [1.28, HEAD_H, 0.23], bindTo: mainHeadShell },
      ...visorHoods.map(h => ({ type: 'cylinder', tag: 'branch', a: [0, 0.02, 0], b: [0, 0.02, 0.21], radius: 0.148, radialSegs: 14, bindTo: h })),
    ];
    // 悬垂断缆属于柔性软线，按规范不设碰撞体；T2/T3 真实随机碎块按其自动节点 OBB 贴合
    for (const rc of poleRubbleCols) colliders.push(rc);
    if (fallenVisor) {
      colliders.push({ type: 'cylinder', tag: 'pickup', a: [0, 0.02, 0], b: [0, 0.02, 0.21], radius: 0.148, radialSegs: 14, bindTo: fallenVisor });
    }
    HKP.bindColliders(root, colliders);

    // Every closure-animated / spark-pool node must stay outside the static flatten.
    root.userData.__hkDynamicParts = [
      poleTiltG, upperTilt, ctrlPivot, ctrlDoorPivot, dangleCableG, fallenVisor,
      mainHeadShell, mainLampsRoot, pedShell, pedLamps, hatchPivot,
    ].filter(Boolean).concat(sparkPool.map((sp) => sp.mesh));
    return HKP.finalizeProp(root, { pole: poleG, controller: ctrlG, head: headG, lamps: lampG }, 'street_municipal/trafficSignal', seed, weathering);
  }

  // ==================== 10. 主场景昭和商业招牌与站牌组（retroSignboard · L5591 / L6051 / L6114 / L6124 / L8335 / L9072 原版搬运） ====================
  function buildRetroSignboard(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'kissaNeon';
    const root = HKP.createPropRoot(parent, opts, `prop_signboard_${variant}`);
    root.userData.__hkAllowGuardedFlatten = true;

    const frameG = group(root, 0, 0, 0, 'frame');
    const panelG = group(root, 0, 0, 0, 'panel');

    if (variant === 'kissaNeon') {
      // 主场景 L6114-6122：「喫 茶 / K I S S A」霓虹招牌（含立体弯折红白霓虹灯管 + 锈蚀支脚）
      box(frameG, M.rust, 0, 1.18, 0, 1.64, 0.71, 0.093, true);
      box(panelG, M.jade, 0, 1.18, 0.047, 1.51, 0.602, 0.013);
      plaque(panelG, 1.41, 0.528, 0, 1.184, 0.061, vintagePrint('喫　茶', 'K I S S A', '#677861', '#ddbd8d', true, 512, 224));
      curve(panelG, M.cream, [[-0.626, 1.222, 0.084], [-0.648, 1.460, 0.085], [-0.481, 1.470, 0.089], [-0.461, 1.308, 0.084], [-0.382, 1.289, 0.085]], 0.013, 15, 6);
      curve(panelG, M.red,   [[ 0.440, 1.415, 0.081], [ 0.601, 1.410, 0.081], [ 0.587, 1.339, 0.080], [ 0.470, 1.327, 0.080], [ 0.411, 1.245, 0.082]], 0.013, 15, 6);
      cylinder(frameG, M.rust, [0, 0.896, 0], [0, -0.134, -0.05], 0.061, 9);
      cylinder(frameG, M.rust, [0.26, 0.856, 0], [0.38, 0.266, -0.023], 0.023, 7);
    } else if (variant === 'kawamatsuriPoster') {
      // 主场景 L6124-6146：「川まつり / ひかり坂商店街」手绘夕阳水波立柱广告牌
      rounded(frameG, M.steel, 0, 1.17, 0, 0.61, 0.91, 0.113, 0.031);
      box(frameG, M.rust, 0, 1.17, 0.061, 0.563, 0.855, 0.015, true);
      const posterArt = imageTexture(256, 400, (g, w, h) => {
        g.fillStyle = '#b7ba96'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#d9c37f'; g.beginPath(); g.arc(180, 137, 36, 0, TAU); g.fill();
        g.fillStyle = '#68948d'; g.beginPath();
        g.moveTo(0, 218); g.bezierCurveTo(50, 173, 102, 232, 151, 201); g.bezierCurveTo(192, 174, 213, 177, 256, 168);
        g.lineTo(256, 400); g.lineTo(0, 400); g.fill();
        g.strokeStyle = '#d2dbc0'; g.lineWidth = 4;
        for (let i = 0; i < 6; i++) {
          g.beginPath(); g.moveTo(30 + i * 23, 256 + i * 12); g.quadraticCurveTo(63 + i * 27, 245 + i * 12, 108 + i * 19, 258 + i * 12); g.stroke();
        }
        g.font = '700 49px "Yu Gothic", "Meiryo", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#505d4a';
        g.fillText('川まつり', w * 0.5, 85);
        g.font = '500 22px "Yu Gothic", "Meiryo", sans-serif'; g.fillStyle = '#dad4a6'; g.fillText('ひかり坂商店街', w * 0.5, 355);
        let s = 919;
        const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
        g.globalAlpha = 0.27; g.fillStyle = '#b6ab80';
        for (let i = 0; i < 180; i++) g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 7, 0.5 + rnd() * 2.5);
      });
      plaque(panelG, 0.529, 0.824, 0, 1.17, 0.075, posterArt);
      curve(frameG, M.rust, [[0, 0.717, 0], [0.02, 0.48, -0.004], [0.07, 0.11, 0.053], [0.15, 0.0, 0.014]], 0.036, 12);
      box(frameG, M.dark, 0, 0.714, 0, 0.51, 0.080, 0.13);
    } else if (variant === 'subwayPylon') {
      // 主场景 L9072-9081：「ひかり坂駅 / 南口 SUBWAY」地铁站口双面立牌
      cylinder(frameG, M.steel, [0, 0, 0], [0, 2.75, 0], 0.06, 10);
      rounded(frameG, M.dark, 0, 2.46, 0, 1.02, 0.62, 0.16, 0.03);
      plaque(panelG, 0.92, 0.52, 0, 2.46,  0.088, stationSignTex('ひかり坂駅', '南口  SUBWAY', '#377667'));
      plaque(panelG, 0.92, 0.52, 0, 2.46, -0.088, stationSignTex('ひかり坂駅', '南口  SUBWAY', '#377667')).rotation.y = Math.PI;
    } else if (variant === 'busStop') {
      // 主场景 L6051-6068：「ひかり坂」公交站牌 + 时刻表箱
      cylinder(frameG, M.steel, [0, 0, 0], [0, 2.28, 0], 0.045, 10);
      cylinder(frameG, M.rust,  [0, 0, 0], [0, 0.211, 0], 0.068, 10);
      cylinder(frameG, M.cream, [0, 2.1, -0.048], [0, 2.1, 0.050], 0.249, 28);
      torus(frameG, M.red, 0, 2.1, 0.053, 0.246, 0.016, 30);
      const busRoundPrint = imageTexture(240, 240, (g, w, h) => {
        g.fillStyle = '#d9d4a7'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#527972'; g.fillRect(71, 50, 98, 51);
        g.fillStyle = '#d9d4a7'; g.fillRect(85, 60, 70, 19);
        g.fillStyle = '#527972'; g.fillRect(76, 99, 14, 10); g.fillRect(149, 99, 14, 10);
        g.font = '700 51px "Yu Gothic", sans-serif'; g.textAlign = 'center'; g.fillText('ひかり坂', 120, 177);
        let s = 313;
        const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
        g.fillStyle = '#a9845e';
        for (let i = 0; i < 170; i++) g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 0.2 + rnd() * 1.2);
      });
      const busSign = mesh(new T.CircleGeometry(0.229, 36), new T.MeshLambertMaterial({ map: busRoundPrint, side: T.DoubleSide }), panelG, false, false);
      busSign.position.set(0, 2.1, 0.069);
      box(frameG, M.rust, 0, 1.54, 0.054, 0.365, 0.413, 0.078, true);
      plaque(panelG, 0.324, 0.36, 0, 1.54, 0.096, vintagePrint('時刻表', 'みずき町循環', '#beb894', '#516b55', true, 200, 240));
    } else if (variant === 'cafeSign') {
      // 主场景 L8335-8339：「純喫茶 ひかり」木构横匾招牌
      rounded(frameG, M.rootDark, 0, 0.35, 0, 2.25, 0.56, 0.14, 0.03);
      plaque(panelG, 2.14, 0.47, 0, 0.35, 0.078, vintagePrint('純喫茶 ひかり', 'COFFEE & BOOKS', '#d8c599', '#5a3d2d', true));
    } else {
      // storefront：主场景 L5591-5594「みずき商店」旧招牌
      rounded(frameG, M.wood, 0, 0.35, 0, 2.41, 0.57, 0.15, 0.032);
      plaque(panelG, 2.31, 0.493, 0, 0.36, 0.080, vintagePrint('みずき商店', '飲料・日用品', '#c8b286', '#476253', true));
    }

    root.userData.colliders = [
      HKP.colliderFromNode(frameG, { id: 'sign_frame' }),
      HKP.colliderFromNode(panelG, { id: 'sign_panel' }),
    ].filter(Boolean);
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { frame: frameG, panel: panelG }, 'street_municipal/retroSignboard', seed, weathering);
  }

  // ==================== 11. 昭和街角报刊亭（newsKiosk · 高精真中空重构 + 4 态随机破损/藤蔓生态演替） ====================
  function buildNewsKiosk(parent, opts = {}) {
    const seed = opts.seed ?? 111;
    const weathering = opts.weathering ?? 0.65;
    const tier = HKP.getWearTier(weathering);
    const wQ = HKP.quantizeWeathering(weathering);
    const rn = HKP.makeRng(seed * 617 + 19);
    const rr = (a, b) => a + (b - a) * rn();
    const droopSide = rn() < 0.5 ? -1 : 1;

    const root = HKP.createPropRoot(parent, opts, opts.name || 'prop_newsKiosk', 'street_municipal/newsKiosk');
    const bodyG = group(root, 0, 0, 0, 'nk_body');
    const awningG = group(root, 0, 0, 0, 'nk_awning');
    const magG = group(root, 0, 0, 0, 'nk_magazines');
    const floraG = group(root, 0, 0, 0, 'nk_foliage');

    const concMat  = HKP.makeWeatheredMat(0x9a978e, { seed: seed + 1, weathering, style: 'concrete' });
    const woodMat  = HKP.makeWeatheredMat(0x6e4e35, { seed: seed + 2, weathering, style: 'wood' });
    const oakMat   = HKP.makeWeatheredMat(0x9f7448, { seed: seed + 3, weathering, style: 'wood' });
    const jadeMat  = HKP.makeWeatheredMat(0x426c5b, { seed: seed + 4, weathering, style: 'paint' });
    const creamMat = HKP.makeWeatheredMat(0xe5dbc2, { seed: seed + 5, weathering, style: 'paint' });
    const ochreMat = HKP.makeWeatheredMat(0xb47b40, { seed: seed + 6, weathering, style: 'paint' });
    const steelMat = HKP.makeWeatheredMat(0x8a929a, { seed: seed + 7, weathering, style: 'metal' });
    const rustMat  = HKP.makeWeatheredMat(0x7c4a32, { seed: seed + 8, weathering, style: 'metal' });
    const brassMat = HKP.makeWeatheredMat(0xc49c48, { seed: seed + 9, weathering: weathering * 0.7, style: 'metal' });
    const darkMat  = HKP.makeWeatheredMat(0x1f2226, { seed: seed + 10, weathering, style: 'metal', noSnow: true });
    const innerMat = HKP.makeWeatheredMat(0x3a322a, { seed: seed + 11, weathering, style: 'wood', noSnow: true });
    const glassMat = HKP.makeWeatheredMat(0x7ca2aa, { seed: seed + 12, weathering: weathering * 0.45, style: 'glass', transparent: true, opacity: 0.44, side: T.DoubleSide, noSnow: true });

    // 1) 混凝土台基 + 四角木立柱 + 企口护墙板（真中空营业窗，非实心方块！）
    rounded(bodyG, concMat, 0, 0.045, 0, 1.54, 0.09, 1.02, 0.015);
    const cornerX = [-0.70, 0.70], cornerZ = [-0.43, 0.43];
    for (const cx of cornerX) {
      for (const cz of cornerZ) {
        rounded(bodyG, woodMat, cx, 0.71, cz, 0.085, 1.24, 0.085, 0.012);
        box(bodyG, rustMat, cx, 0.14, cz, 0.092, 0.10, 0.092, false);
      }
    }
    box(bodyG, woodMat, 0, 0.71, -0.43, 1.40, 1.24, 0.055, true);
    box(bodyG, innerMat, 0, 0.71, -0.39, 1.32, 1.18, 0.02, false);
    box(bodyG, woodMat, -0.70, 0.71, 0, 0.055, 1.24, 0.84, true);
    box(bodyG, woodMat,  0.70, 0.71, 0, 0.055, 1.24, 0.84, true);
    rounded(bodyG, jadeMat, 0, 0.37, 0.43, 1.40, 0.56, 0.06, 0.012);
    for (let i = 0; i < 11; i++) {
      box(bodyG, i % 3 === 0 ? woodMat : jadeMat, -0.60 + i * 0.12, 0.37, 0.464, 0.018, 0.52, 0.012, false);
    }
    rounded(bodyG, woodMat, 0, 1.24, 0.43, 1.46, 0.14, 0.08, 0.014);

    // 2) 真中空橱窗内部：3 层木货架 + 昭和零钱盒 + 侧窗玻璃
    for (let sh = 0; sh < 3; sh++) {
      const sy = 0.68 + sh * 0.19;
      box(bodyG, oakMat, 0, sy, -0.22, 1.28, 0.026, 0.28, false);
      for (let bk = 0; bk < 8; bk++) {
        const bx = -0.52 + bk * 0.145 + rr(-0.012, 0.012);
        const bH = 0.13 + rr(0, 0.035);
        const bMesh = box(magG, (bk + sh) % 3 === 0 ? creamMat : ((bk + sh) % 3 === 1 ? jadeMat : ochreMat), bx, sy + 0.013 + bH * 0.5, -0.24, 0.095, bH, 0.024, false);
        bMesh.rotation.z = tier >= 2 ? rr(-0.24, 0.24) : rr(-0.05, 0.05);
      }
    }
    box(bodyG, oakMat, 0, 0.64, 0.14, 1.32, 0.035, 0.56, false);
    rounded(bodyG, brassMat, -0.44, 0.672, 0.34, 0.16, 0.024, 0.11, 0.008);
    rounded(bodyG, steelMat, 0, 1.15, 0.41, 1.32, 0.11, 0.11, 0.016);
    const shutterDrop = tier === 0 ? 0.14 : (tier === 1 ? 0.22 : (tier === 2 ? 0.34 : 0.44));
    const shutterG = group(bodyG, 0, 1.10, 0.435);
    if (tier >= 2) shutterG.rotation.z = droopSide * (tier === 3 ? 0.095 : 0.045);
    const slatN = Math.max(2, Math.round(shutterDrop / 0.048));
    for (let si = 0; si < slatN; si++) {
      box(shutterG, si % 4 === 0 ? rustMat : steelMat, 0, -si * 0.048 - 0.024, 0, 1.28, 0.040, 0.018, false);
    }
    for (const sx of [-0.62, 0.62]) {
      if (tier >= 3 && sx > 0) continue;
      const gPane = box(bodyG, glassMat, sx, 0.92, 0.43, 0.14, 0.46, 0.012, false);
      if (tier >= 2) gPane.rotation.z = droopSide * 0.03;
    }

    // 3) 柜台前伸台板 + 5 列高精印刷报刊陈列架 + 侧面铁丝挂报篮
    const counterBoard = rounded(bodyG, oakMat, 0, 0.645, 0.575, 1.52, 0.056, 0.26, 0.012);
    if (tier >= 3) counterBoard.rotation.z = droopSide * 0.032;
    for (const sx of [-0.56, 0.56]) {
      cylinder(bodyG, darkMat, [sx, 0.42, 0.45], [sx, 0.63, 0.64], 0.016, 6);
    }
    const paperTexA = HKP.makePrintMat(`kiosk_news_a_${wQ}`, 128, 176, (g, w, h) => {
      g.fillStyle = '#e7dfca'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3b594c'; g.fillRect(8, 8, w - 16, 28);
      g.fillStyle = '#f4efe0'; g.font = 'bold 16px serif'; g.textAlign = 'center'; g.fillText('光坂日報', w * 0.5, 28);
      g.fillStyle = '#4a453d';
      for (let y = 46; y < h - 14; y += 12) g.fillRect(10, y, w - 20, 5);
      g.fillStyle = '#8b4e3c'; g.fillRect(10, 56, 46, 46);
    }, { noSnow: true });
    const paperTexB = HKP.makePrintMat(`kiosk_news_b_${wQ}`, 128, 176, (g, w, h) => {
      g.fillStyle = '#f0e7d0'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#b4483a'; g.fillRect(8, 8, w - 16, 30);
      g.fillStyle = '#faf5e8'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText('週刊昭和', w * 0.5, 29);
      g.fillStyle = '#4f6d5c'; g.fillRect(14, 48, w - 28, 66);
      g.fillStyle = '#383430'; g.fillRect(14, 124, w - 28, 8); g.fillRect(14, 140, w - 42, 8);
    }, { noSnow: true });
    for (let col = 0; col < 5; col++) {
      if (tier >= 3 && col === 3) continue;
      const cx = -0.48 + col * 0.24;
      const stackH = tier >= 2 ? (0.024 + (col % 2) * 0.014) : 0.042;
      const pMesh = box(magG, creamMat, cx, 0.675 + stackH * 0.5, 0.575, 0.18, stackH, 0.22, false);
      pMesh.rotation.y = tier >= 2 ? rr(-0.24, 0.24) : rr(-0.06, 0.06);
      const topCov = mesh(new T.PlaneGeometry(0.175, 0.215), col % 2 ? paperTexB : paperTexA, magG, false, true);
      topCov.rotation.x = -Math.PI * 0.5;
      topCov.rotation.z = pMesh.rotation.y;
      topCov.position.set(cx, 0.675 + stackH + 0.002, 0.575);
    }
    if (tier >= 2) {
      for (let sp = 0; sp < (tier >= 3 ? 3 : 2); sp++) {
        const spM = mesh(new T.PlaneGeometry(0.20, 0.26), sp % 2 ? paperTexA : paperTexB, magG, false, true);
        spM.rotation.x = -Math.PI * 0.5;
        spM.rotation.z = rr(0, TAU);
        spM.position.set(rr(-0.62, 0.62), 0.012 + sp * 0.003, 0.72 + rr(0.05, 0.28));
      }
    }
    const rackG = group(magG, 0.755, 0.72, 0.04);
    box(rackG, darkMat, 0, 0, 0, 0.016, 0.54, 0.44, false);
    for (let ri = 0; ri < 3; ri++) {
      box(rackG, steelMat, 0.042, -0.18 + ri * 0.18, 0, 0.075, 0.014, 0.42, false);
      const mg = box(rackG, ri % 2 ? paperTexB : paperTexA, 0.040, -0.10 + ri * 0.18, (ri - 1) * 0.08, 0.022, 0.15, 0.13, false);
      mg.rotation.z = -0.14;
    }

    // 4) 昭和印刷招牌匾额（「新聞・雑誌・たばこ」）
    const signMat = HKP.makePrintMat(`kiosk_sign_${wQ}`, 440, 108, (g, w, h) => {
      g.fillStyle = '#d6c18d'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#475e50'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#334d3e'; g.font = 'bold 44px serif'; g.textAlign = 'center';
      g.fillText('新聞・雑誌・たばこ', w * 0.5, 62);
      g.fillStyle = '#7c4832'; g.font = 'bold 16px sans-serif';
      g.fillText('HIKARIZAKA NEWSSTAND', w * 0.5, 92);
      if (tier >= 2) { g.fillStyle = `rgba(92,68,46,${tier >= 3 ? 0.34 : 0.18})`; g.fillRect(0, 0, w, h); }
    }, { noSnow: true });
    signMat.polygonOffset = true; signMat.polygonOffsetFactor = -1;
    rounded(bodyG, woodMat, 0, 1.24, 0.478, 1.18, 0.21, 0.032, 0.008);
    const signPlane = mesh(new T.PlaneGeometry(1.12, 0.175), signMat, bodyG, false, true);
    signPlane.position.set(0, 1.24, 0.496);

    // 5) 波纹金属单坡屋顶 + 檐沟 + 侧落水管
    const roofG = group(bodyG, 0, 1.38, -0.02);
    roofG.rotation.x = 0.075;
    rounded(roofG, steelMat, 0, 0, 0, 1.72, 0.075, 1.18, 0.016);
    for (let i = 0; i < 15; i++) {
      box(roofG, i % 4 === 0 ? rustMat : jadeMat, -0.80 + i * 0.114, 0.048, 0, 0.052, 0.032, 1.20, false);
    }
    rounded(bodyG, rustMat, 0, 1.32, -0.60, 1.72, 0.055, 0.065, 0.012);
    cylinder(bodyG, steelMat, [-0.76, 0.08, -0.52], [-0.76, 1.30, -0.58], 0.028, 8);

    // 6) 折叠条纹帆布遮阳篷 + 钢支架（T2 单侧下垂 / T3 坍塌残破）
    const awnPivot = group(awningG, 0, 1.31, 0.48);
    awnPivot.rotation.x = tier >= 3 ? 0.44 : (tier === 2 ? 0.32 : 0.24);
    if (tier >= 2) awnPivot.rotation.z = droopSide * (tier >= 3 ? 0.11 : 0.048);
    for (let i = 0; i < 9; i++) {
      if (tier >= 3 && (i === 7 || i === 8) && droopSide > 0) continue;
      if (tier >= 3 && (i === 0 || i === 1) && droopSide < 0) continue;
      const ax = -0.68 + i * 0.17;
      const matA = i % 2 ? creamMat : ochreMat;
      box(awnPivot, matA, ax, 0, 0.25, 0.168, 0.026, 0.50, true);
      box(awnPivot, matA, ax, -0.052, 0.50, 0.166, 0.095, 0.022, false);
      cylinder(awnPivot, matA, [ax, -0.098, 0.49], [ax, -0.098, 0.51], 0.046, 8);
    }
    for (const sx of [-0.72, 0.72]) {
      cylinder(awningG, darkMat, [sx, 1.02, 0.46], [sx, 1.20, 0.88], 0.013, 6);
    }

    // 7) T3（或 opts.overgrown）顶棚青苔丘 + 复用高精花簇垂藤（512 叶片图集 + 3D 立体粉花 + GPU 风动！）
    const showOvergrown = opts.overgrown !== undefined ? opts.overgrown : (tier >= 3 || opts.variant === 'overgrown');
    if (showOvergrown) {
      const mossA = HKP.makeWeatheredMat(0x4b773c, { seed: seed + 31, weathering: 0.35, style: 'concrete' });
      const mossB = HKP.makeWeatheredMat(0x699446, { seed: seed + 32, weathering: 0.35, style: 'concrete' });
      for (let i = 0; i < 10; i++) {
        const mx = rr(-0.68, 0.68), mz = rr(-0.42, 0.36), ms = rr(0.10, 0.22);
        ellipsoid(floraG, i % 2 ? mossA : mossB, mx, 1.44 + mz * -0.06, mz, ms, ms * 0.26, ms * 0.85);
      }
      if (window.HKProps && typeof window.HKProps.buildWallVinesAndIvy === 'function') {
        const vinePaths = [
          { pts: [[0.52, 1.44, 0.42], [0.68, 1.38, 0.56], [0.76, 1.02, 0.64], [0.72, 0.56, 0.60]], face: [0.4, 0.2, 1] },
          { pts: [[-0.64, 1.46, 0.28], [-0.42, 1.36, 0.56], [-0.52, 0.94, 0.66], [-0.44, 0.48, 0.62]], face: [-0.2, 0.2, 1] },
          { pts: [[-0.24, 1.45, 0.34], [0.08, 1.32, 0.68], [0.36, 1.14, 0.82]], face: [0.1, 0.4, 1] },
        ];
        vinePaths.forEach((vp, vi) => {
          window.HKProps.buildWallVinesAndIvy(floraG, {
            variant: 'blossomCascade',
            points: vp.pts,
            face: vp.face,
            width: 0.135,
            flowerDensity: 0.44,
            seed: seed + 200 + vi * 23,
            weathering: Math.min(0.35, weathering * 0.5),
          });
        });
      }
    }

    HKP.bindColliders(root, [
      { id: 'nk_body', type: 'box', center: [0, 0.72, 0], size: [1.54, 1.44, 0.98] },
      { id: 'nk_counter', type: 'box', center: [0, 0.65, 0.57], size: [1.52, 0.10, 0.28] },
    ]);
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, awning: awningG, magazines: magG, foliage: floraG }, 'street_municipal/newsKiosk', seed, weathering);
  }

  // 11) 公路高杆悬臂路灯（原版 standard + 废弃变体 abandoned，支持点击切换 弱光偶闪/常亮/熄灭 + 真实受控聚光灯）
  function buildHighwayLamp(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 911;
    const variant = opts.variant === 'abandoned' ? 'abandoned' : 'standard';
    const isAbandoned = variant === 'abandoned';
    const defaultW = isAbandoned ? 0.84 : 0.14;
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : defaultW);
    const rn = HKP.makeRng(seed + 73);

    const poleMat = opts.poleMat || HKP.makeWeatheredMat(isAbandoned ? 0x626b69 : 0x8e989b, { seed, weathering, style: 'metal' });
    const darkMetalMat = HKP.makeWeatheredMat(0x2d3236, { seed: seed + 5, weathering, style: 'metal', noSnow: true });
    const rustMat = HKP.makeWeatheredMat(0x7c4128, { seed: seed + 13, weathering: Math.min(1, weathering + 0.18), style: 'metal' });
    const baseConcreteMat = HKP.makeWeatheredMat(0x888b84, { seed: seed + 17, weathering, style: 'concrete' });
    const hoodMat = HKP.makeWeatheredMat(isAbandoned ? 0x576160 : 0x9aa4a7, { seed: seed + 23, weathering, style: 'metal' });
    const innerReflectMat = HKP.makeWeatheredMat(0xf0ece0, { seed: seed + 29, weathering: weathering * 0.35, style: 'paint', side: T.DoubleSide, noSnow: true });
    const vineMat = HKP.makeWeatheredMat(0x476838, { seed: seed + 37, weathering: 0.45, style: 'foliage', noSnow: true });

    const root = HKP.createPropRoot(parent, opts, opts.name || `公路高杆路灯_${variant}`, 'street_municipal/highwayLamp');
    const baseG = group(root, 0, 0, 0, 'hl_base');
    const poleG = group(root, 0, 0.31, 0, 'hl_pole');
    const armG = group(poleG, 0, 0, 0, 'hl_arm');
    const headG = group(armG, 0, 0, 0, 'hl_luminaire');
    const detailG = group(poleG, 0, 0, 0, 'hl_detail');
    const hlCols = [];

    // 1) 八棱混凝土基座 + 镀锌法兰盘 + 4 块三角形加强肋 + 4 颗六角地脚螺栓（严丝合缝贴地 y=0）
    const plinth = mesh(new T.CylinderGeometry(0.23, 0.265, 0.28, 8), baseConcreteMat, baseG, true, true);
    plinth.position.y = 0.14;
    const flange = mesh(new T.CylinderGeometry(0.175, 0.185, 0.036, 8), isAbandoned ? rustMat : poleMat, baseG, true, true);
    flange.position.y = 0.298;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 锚栓螺杆 + 六角螺母
      cylinder(baseG, isAbandoned ? rustMat : darkMetalMat, [ca * 0.142, 0.312, sa * 0.142], [ca * 0.142, 0.352, sa * 0.142], 0.011, 6);
      const nut = mesh(new T.CylinderGeometry(0.018, 0.018, 0.014, 6), darkMetalMat, baseG, true, true);
      nut.position.set(ca * 0.142, 0.326, sa * 0.142);
      // 径向加强筋板（与法兰和杆根焊接过渡）
      const rib = box(baseG, isAbandoned ? rustMat : poleMat, ca * 0.115, 0.365, sa * 0.115, 0.072, 0.115, 0.016, true);
      rib.rotation.y = -a;
    }
    hlCols.push(HKP.colliderCylinder('hl_plinth', [0, 0, 0], [0, 0.32, 0], 0.265));

    // 废弃版种子驱动结构级破损配置（4 套差异化拓扑 + 连续参数扰动，彻底消除相邻路灯克隆重复感！）
    const dmgProfile = isAbandoned ? (Math.abs(seed * 7 + 3) % 4) : -1;
    const poleLeanZ = opts.leanZ != null ? Number(opts.leanZ) : (isAbandoned ? (dmgProfile % 2 === 0 ? -1 : 1) * (0.028 + rn() * 0.044) : 0);
    const poleLeanX = opts.leanX != null ? Number(opts.leanX) : (isAbandoned ? (rn() - 0.5) * 0.072 : 0);
    const armDroop = isAbandoned ? (0.24 + rn() * 0.22) : 0.48;
    const armTwistY = isAbandoned ? (rn() - 0.5) * 0.14 : 0;
    const headTiltZ = isAbandoned ? (-0.06 - rn() * 0.20) : -0.06;
    const headTiltX = isAbandoned ? (rn() - 0.5) * 0.24 : 0;
    const hatchOpenY = isAbandoned ? (-0.24 - rn() * 0.88) : 0;
    const hatchSagZ = isAbandoned ? (-0.03 - rn() * 0.22) : 0;
    const vineMaxH = isAbandoned ? (1.15 + rn() * 2.25) : 0;
    const vineDir = isAbandoned ? (dmgProfile % 2 === 0 ? 1 : -1) : 1;
    const vineTurns = isAbandoned ? (1.8 + rn() * 2.4) : 0;

    // 2) 锥形十棱钢制主杆（废弃版从法兰上方按 seed 差异化倾斜，底座仍 100% 水平贴地）
    if (isAbandoned) {
      poleG.rotation.z = poleLeanZ;
      poleG.rotation.x = poleLeanX;
    }
    const lowerH = 2.25;
    const upperH = 2.68;
    const shaftBottom = mesh(new T.CylinderGeometry(0.078, 0.098, lowerH, 10), poleMat, poleG, true, true);
    shaftBottom.position.y = lowerH * 0.5;
    // 中段套接抱箍（废弃版按 seed 轻微错位/附着锈斑箍）
    const midCollar = mesh(new T.CylinderGeometry(0.084, 0.086, 0.09, 10), isAbandoned ? rustMat : darkMetalMat, poleG, true, true);
    midCollar.position.y = lowerH + (isAbandoned ? (rn() - 0.5) * 0.14 : 0);
    const shaftTop = mesh(new T.CylinderGeometry(0.052, 0.076, upperH, 10), poleMat, poleG, true, true);
    shaftTop.position.y = lowerH + upperH * 0.5;
    const poleTopY = lowerH + upperH; // local 4.93 -> world ~5.24
    // 杆顶防雨帽（profile 2 防雨帽歪斜松脱）
    const topCap = mesh(new T.SphereGeometry(0.058, 10, 6, 0, TAU, 0, Math.PI * 0.55), isAbandoned ? rustMat : darkMetalMat, poleG, true, true);
    topCap.position.y = poleTopY - 0.005;
    if (dmgProfile === 2) { topCap.rotation.z = 0.26; topCap.position.x = 0.015; }
    hlCols.push(HKP.colliderCapsule('hl_pole_shaft', [0, 0.05, 0], [0, poleTopY, 0], 0.092, { node: poleG }));

    // 检修门框 + 门板（废弃版按 seed 差异化半开/歪斜悬挂 + 不同走向外露铜线）
    const hatchY = 0.88;
    box(detailG, darkMetalMat, 0, hatchY, 0.084, 0.092, 0.24, 0.024, true);
    const hatchDoorPivot = group(detailG, -0.042, hatchY, 0.096, 'hl_hatch_door');
    box(hatchDoorPivot, isAbandoned ? rustMat : poleMat, 0.042, 0, 0.008, 0.082, 0.22, 0.012, true);
    cylinder(hatchDoorPivot, darkMetalMat, [0.068, 0.03, 0.012], [0.068, 0.03, 0.022], 0.009, 6);
    if (isAbandoned) {
      hatchDoorPivot.rotation.y = hatchOpenY;
      hatchDoorPivot.rotation.z = hatchSagZ;
      const wireRed = HKP.makeWeatheredMat(0x9a3028, { seed: seed + 41, weathering: 0.5, style: 'paint', noSnow: true });
      const wireBlu = HKP.makeWeatheredMat(0x2c567a, { seed: seed + 43, weathering: 0.5, style: 'paint', noSnow: true });
      const ws = dmgProfile % 2 === 0 ? 1 : -1;
      curve(detailG, wireRed, [[0, hatchY - 0.03, 0.085], [0.03 * ws, hatchY - 0.06, 0.13 + rn() * 0.04], [0.05 * ws, hatchY - 0.11 - rn() * 0.06, 0.12]], 0.0045, 8, 5);
      if (dmgProfile !== 0) {
        curve(detailG, wireBlu, [[0.01 * ws, hatchY + 0.02, 0.085], [0.04 * ws, hatchY - 0.02, 0.14], [0.015 * ws, hatchY - 0.08 - rn() * 0.05, 0.15]], 0.0045, 8, 5);
      }
    }

    // 程序化公路编号管理铭牌（128x224 Canvas2D 贴图 + 双抱箍绑带，废弃版轻微歪斜）
    const plateNum = String(1 + (Math.abs(seed) % 18)).padStart(2, '0');
    const plateTex = imageTexture(128, 224, (g, w, h) => {
      g.fillStyle = isAbandoned ? '#cfc7b0' : '#ece7d5';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = isAbandoned ? '#5a5042' : '#1f4e5f';
      g.lineWidth = 8;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = isAbandoned ? '#3c5256' : '#1f4e5f';
      g.fillRect(6, 6, w - 12, 52);
      g.fillStyle = '#f2ede0';
      g.font = 'bold 20px sans-serif';
      g.textAlign = 'center';
      g.fillText('国道134', w / 2, 39);
      g.fillStyle = '#24292a';
      g.font = 'bold 42px monospace';
      g.fillText('H' + plateNum, w / 2, 126);
      g.fillStyle = '#4c5452';
      g.font = 'bold 16px sans-serif';
      g.fillText('光坂北道路灯', w / 2, 178);
      if (isAbandoned) {
        for (let i = 0; i < 16; i++) {
          const sx = rn() * w, sl = 24 + rn() * 76;
          const grd = g.createLinearGradient(sx, 0, sx, sl);
          grd.addColorStop(0, 'rgba(122,64,34,0.42)');
          grd.addColorStop(1, 'rgba(122,64,34,0)');
          g.fillStyle = grd;
          g.fillRect(sx, rn() * h * 0.55, 2 + rn() * 5, sl);
        }
      }
    });
    const plateMat = HKP.makeToonMat({ map: plateTex, gradientMap: toonRamp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const plateY = 1.92 + (isAbandoned ? (rn() - 0.5) * 0.16 : 0);
    const plateG = group(detailG, 0, plateY, 0, 'hl_plate');
    if (isAbandoned) plateG.rotation.z = (rn() - 0.5) * 0.16;
    box(plateG, darkMetalMat, 0, 0, 0.088, 0.102, 0.178, 0.008, true);
    const plateFace = mesh(new T.PlaneGeometry(0.094, 0.168), plateMat, plateG, false, true);
    plateFace.position.set(0, 0, 0.094);
    for (const sy of [-0.068, 0.068]) {
      cylinder(plateG, isAbandoned ? rustMat : darkMetalMat, [0, sy - 0.008, 0], [0, sy + 0.008, 0], 0.086, 10);
    }

    // 废弃版专属：seed 差异化攀爬藤蔓（爬升高度、缠绕方向、叶片疏密各不相同）
    if (isAbandoned && vineMaxH > 0.4) {
      const vineSegs = Math.max(8, Math.round(vineMaxH * 5.5));
      const vineStartAng = rn() * TAU;
      const vinePts = [];
      for (let i = 0; i <= vineSegs; i++) {
        const t = i / vineSegs;
        const ang = vineStartAng + vineDir * t * Math.PI * vineTurns;
        const rad = 0.104 - t * 0.022;
        vinePts.push([Math.cos(ang) * rad, 0.04 + t * vineMaxH, Math.sin(ang) * rad]);
      }
      curve(detailG, vineMat, vinePts, 0.009 + rn() * 0.004, 24, 6);
      const leafStep = dmgProfile === 3 ? 2 : 1;
      for (let i = 2; i <= vineSegs - 1; i += leafStep) {
        const vp = vinePts[i];
        const lsc = 0.8 + rn() * 0.45;
        const lf = ellipsoid(detailG, vineMat, vp[0] * 1.18, vp[1], vp[2] * 1.18, 0.046 * lsc, 0.021 * lsc, 0.035 * lsc, smoothStone);
        lf.rotation.set((rn() - 0.5) * 0.7, rn() * TAU, (rn() - 0.5) * 0.7);
      }
    }

    // 3) 弧形悬臂挑臂 + 双抱箍 + 精准斜撑（CatmullRom 顺滑曲线，废弃版按 seed 差异化下垂与偏转）
    armG.rotation.y = armTwistY;
    const armAttachY = poleTopY - 0.22;
    const armEndY = armAttachY + armDroop;
    const armPeakY = armAttachY + (isAbandoned ? (armDroop + 0.12 + rn() * 0.08) : 0.58);
    const armPts = [
      V(0, armAttachY, 0),
      V(0.36, armAttachY + (isAbandoned ? 0.28 + rn() * 0.09 : 0.34), 0),
      V(0.96, armPeakY, 0),
      V(1.56, armEndY, 0),
    ];
    const armCrv = new T.CatmullRomCurve3(armPts);
    curve(armG, poleMat, armPts.map((p) => [p.x, p.y, p.z]), 0.032, 20, 10);
    // 杆顶双抱箍 + 加强斜撑（精确采样曲线 t=0.44 零缝隙焊接）
    cylinder(armG, isAbandoned ? rustMat : darkMetalMat, [0, armAttachY - 0.05, 0], [0, armAttachY + 0.05, 0], 0.064, 10);
    cylinder(armG, isAbandoned ? rustMat : darkMetalMat, [0, armAttachY - 0.52, 0], [0, armAttachY - 0.42, 0], 0.068, 10);
    const strutEnd = armCrv.getPoint(0.44);
    cylinder(armG, poleMat, [0, armAttachY - 0.47, 0], [strutEnd.x, strutEnd.y, strutEnd.z], 0.016, 8);
    // 挑臂末端夹紧套管
    const tipPos = armCrv.getPoint(1.0);
    const tipTan = armCrv.getTangent(1.0).normalize();
    const slA = tipPos.clone().addScaledVector(tipTan, -0.06);
    const slB = tipPos.clone().addScaledVector(tipTan, 0.06);
    cylinder(armG, isAbandoned ? rustMat : darkMetalMat, [slA.x, slA.y, slA.z], [slB.x, slB.y, slB.z], 0.038, 10);
    _pushCurveCapsules(hlCols, 'hl_arm', armCrv, 0, 1, 0.038, 'solid', 4, armG);
    hlCols.push(HKP.colliderCapsule('hl_strut', [0, armAttachY - 0.47, 0], [strutEnd.x, strutEnd.y, strutEnd.z], 0.020, { node: armG }));

    // 废弃版 4 套完全不同拓扑的断缆/脱管细节（彻底消除每根灯悬垂同一根线的克隆感！）
    let wireTopology = 'none';
    if (isAbandoned) {
      if (dmgProfile === 0) {
        // 形态 0：靠近杆臂根部(t=0.34)的短卷断线
        wireTopology = 'root_short_curl';
        const p0 = armCrv.getPoint(0.34);
        curve(armG, darkMetalMat, [
          [p0.x, p0.y - 0.02, 0.02],
          [p0.x - 0.08, p0.y - 0.24, 0.08],
          [p0.x + 0.06, p0.y - 0.48, 0.03],
          [p0.x - 0.03, p0.y - 0.64, -0.05],
        ], 0.0065, 14, 5);
      } else if (dmgProfile === 1) {
        // 形态 1：靠近灯头颈部(t=0.78)的长垂折断缆
        wireTopology = 'neck_long_fray';
        const p1 = armCrv.getPoint(0.78);
        curve(armG, darkMetalMat, [
          [p1.x, p1.y - 0.02, -0.02],
          [p1.x + 0.16, p1.y - 0.44, -0.09],
          [p1.x + 0.04, p1.y - 0.92, -0.03],
          [p1.x + 0.14, p1.y - 1.32, 0.04],
        ], 0.0068, 16, 5);
      } else if (dmgProfile === 2) {
        // 形态 2：挑臂中段(t=0.54)双股不对称分叉断线
        wireTopology = 'mid_twin_split';
        const p2 = armCrv.getPoint(0.54);
        curve(armG, darkMetalMat, [
          [p2.x, p2.y - 0.02, 0.02],
          [p2.x - 0.10, p2.y - 0.32, 0.07],
          [p2.x - 0.04, p2.y - 0.74, 0.02],
        ], 0.006, 12, 5);
        curve(armG, rustMat, [
          [p2.x + 0.03, p2.y - 0.02, -0.02],
          [p2.x + 0.14, p2.y - 0.24, -0.08],
          [p2.x + 0.10, p2.y - 0.46, -0.04],
        ], 0.0052, 10, 5);
      } else {
        // 形态 3：挑臂无垂线，改为中段抱箍上方外脱弯折护线管 + 锈蚀断卡箍
        wireTopology = 'mid_pole_conduit';
        curve(detailG, darkMetalMat, [
          [0.07, lowerH + 0.35, 0.02],
          [0.16, lowerH + 0.12, 0.09],
          [0.12, lowerH - 0.18, 0.06],
          [0.08, lowerH - 0.46, 0.01],
        ], 0.012, 14, 6);
        box(detailG, rustMat, 0.085, lowerH + 0.34, 0.02, 0.036, 0.024, 0.036, true).rotation.z = 0.35;
      }
    }

    // 4) 压铸流线型公路钠灯灯头（蛇头壳体 + 5 道散热鳍片 + 光控传感帽 + 内反光碗 + 棱镜配光玻璃罩）
    headG.position.set(tipPos.x + 0.22, tipPos.y - 0.02, 0);
    headG.rotation.z = headTiltZ;
    headG.rotation.x = headTiltX;

    // 后颈锁紧喉管（衔接挑臂末端）
    cylinder(headG, darkMetalMat, [-0.30, 0.01, 0], [-0.14, 0.01, 0], 0.042, 10);
    // 流线型上盖压铸壳
    const upperShell = mesh(new T.SphereGeometry(0.32, 16, 10, 0, TAU, 0, Math.PI * 0.52), hoodMat, headG, true, true);
    upperShell.scale.set(1.18, 0.34, 0.52);
    upperShell.position.set(0.05, 0.008, 0);
    // 5 条压铸散热鳍片（废弃版按 profile 偶发缺损/偏斜）
    for (let fi = -2; fi <= 2; fi++) {
      if (isAbandoned && dmgProfile === 1 && fi === 2) continue;
      const fz = fi * 0.030;
      const fLen = 0.34 - Math.abs(fi) * 0.045;
      const fin = box(headG, isAbandoned ? rustMat : darkMetalMat, -0.03, 0.088 - Math.abs(fi) * 0.008, fz, fLen, 0.022, 0.008, true);
      if (isAbandoned && dmgProfile === 2 && fi === -1) fin.rotation.z = 0.14;
    }
    // 顶部黄昏光控感应器小圆帽
    cylinder(headG, darkMetalMat, [-0.15, 0.072, 0], [-0.15, 0.118, 0], 0.026, 10);
    // 下缘金属密封压框 + 搭扣（profile 0/3 一侧搭扣松脱微垂）
    const bezel = torus(headG, darkMetalMat, 0.06, 0.004, 0, 0.24, 0.015, 18);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.scale.set(1.42, 0.64, 1.0);
    for (const lz of [-0.155, 0.155]) {
      const latch = box(headG, isAbandoned ? rustMat : darkMetalMat, 0.06, -0.004, lz, 0.042, 0.020, 0.014, true);
      if (isAbandoned && (dmgProfile === 0 || dmgProfile === 3) && lz > 0) {
        latch.position.y = -0.028;
        latch.rotation.x = 0.65;
      }
    }
    // 内反光碗（不合批以支持实时发光联动）
    const innerBowlMat = HKP.cloneToonMaterial(innerReflectMat);
    const innerBowl = mesh(new T.SphereGeometry(0.28, 14, 8, 0, TAU, 0, Math.PI * 0.5), innerBowlMat, headG, false, true);
    innerBowl.scale.set(1.14, 0.24, 0.46);
    innerBowl.position.set(0.06, 0.005, 0);
    innerBowl.userData.noBatch = true;
    innerBowl.userData.noMerge = true;

    // 棱镜配光玻璃罩（暖橙高压钠灯质感）
    const diffuserMat = new T.MeshStandardMaterial({
      color: isAbandoned ? 0xdac8a4 : 0xf2e8cf,
      emissive: new T.Color(isAbandoned ? 0xff9a2e : 0xffb246),
      emissiveIntensity: 0,
      roughness: isAbandoned ? 0.48 : 0.24,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const diffuser = mesh(new T.SphereGeometry(0.26, 14, 8, 0, TAU, Math.PI * 0.5, Math.PI * 0.5), diffuserMat, headG, false, true);
    diffuser.scale.set(1.22, 0.30, 0.50);
    diffuser.position.set(0.07, 0.004, 0);
    diffuser.userData.noBatch = true;
    diffuser.userData.noMerge = true;

    // 内部高压钠灯管芯
    const bulbMat = new T.MeshBasicMaterial({ color: 0xffc864, toneMapped: false });
    const arcTube = cylinder(headG, bulbMat, [-0.04, -0.018, 0], [0.16, -0.018, 0], 0.018, 8);
    arcTube.userData.noBatch = true;
    arcTube.userData.noMerge = true;

    // 空气柔光晕精灵（复古暖橙高压钠灯灯晕，不计入碰撞体）
    let haloMat = null;
    let haloSp = null;
    if (typeof document !== 'undefined') {
      if (!window.__hkHighwayLampHaloTex) {
        // 纯白-透明柔和径向渐变：暖金白颜色只由 haloMat.color 单次控制，绝不二次叠色发红
        const hc = document.createElement('canvas'); hc.width = 128; hc.height = 128;
        const hctx = hc.getContext('2d');
        const hg = hctx.createRadialGradient(64, 64, 4, 64, 64, 62);
        hg.addColorStop(0.0, 'rgba(255, 255, 255, 0.88)');
        hg.addColorStop(0.32, 'rgba(255, 255, 255, 0.34)');
        hg.addColorStop(0.72, 'rgba(255, 255, 255, 0.08)');
        hg.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
        hctx.fillStyle = hg; hctx.fillRect(0, 0, 128, 128);
        const ht = new T.CanvasTexture(hc); ht.colorSpace = T.SRGBColorSpace;
        window.__hkHighwayLampHaloTex = ht;
      }
      haloMat = new T.SpriteMaterial({
        map: window.__hkHighwayLampHaloTex,
        color: isAbandoned ? 0xffd084 : 0xffe2a8,
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      haloSp = new T.Sprite(haloMat);
      haloSp.position.set(0.07, -0.07, 0);
      haloSp.scale.set(0.62, 0.44, 1);
      haloSp.renderOrder = 7;
      haloSp.userData.noCollider = true;
      haloSp.userData.ignoreBounds = true;
      haloSp.userData.noBatch = true;
      haloSp.userData.noMerge = true;
      headG.add(haloSp);
    }

    // 真实受控向下公路暖橙钠灯聚光灯（标记 noShadowPool=true 路由至无阴影开阔户外池，彻底消除路面矩形硬切阴影！）
    const hlSpot = opts.noLocalLight ? null : HKProps.createManagedSpotLight(
      isAbandoned ? 0xff9d36 : 0xffb24c,
      0,
      opts.lightDistance != null ? Number(opts.lightDistance) : 22.0,
      Math.PI * 0.44,
      0.92,
      1.50
    );
    if (hlSpot) {
      hlSpot.castShadow = false;
      hlSpot.position.set(0.08, -0.18, 0);
      hlSpot.userData.noShadowPool = true;
      hlSpot.userData.lightPriority = opts.lightPriority != null ? Number(opts.lightPriority) : 9;
      const hlTarget = new T.Object3D();
      hlTarget.position.set(0.18, -5.8, 0);
      headG.add(hlTarget);
      hlSpot.target = hlTarget;
      headG.add(hlSpot);
    }

    const hlSpark = isAbandoned ? HKP.createSparkFx(headG, -0.12, -0.02, 0) : null;
    if (hlSpark && hlSpark.group) hlSpark.group.userData.noBatch = true;

    // 电子交互：废弃版默认「暖光偶闪」(flicker)，点击在 暖光偶闪 -> 强常亮 -> 熄灭 间循环
    const initMode = opts.initialMode || (isAbandoned ? 'flicker' : 'auto');
    // 分区指定 initialMode:'off'：默认彻底熄灭（含灯芯玻璃、灯碗、光晕与聚光），但点击仍可点亮
    if (initMode === 'off') {
      diffuserMat.emissiveIntensity = 0;
      innerBowlMat.emissiveIntensity = 0;
      if (haloMat) haloMat.opacity = 0;
      if (hlSpot) hlSpot.intensity = 0;
      bulbMat.color.setHex(0x5c574d);
    }
    let hlPh = (seed * 1.13) % TAU;
    let hlCur = 0;
    let nextDip = 1.8 + rn() * 2.4;
    let dipRem = 0;
    let dipKind = 0;

    HKP.attachElectronicFX(root, {
      id: 'highwayLampPower',
      label: isAbandoned ? '废弃公路钠灯（暖光偶闪/常亮/熄灭）' : '公路高杆路灯开关',
      onTrigger(api) {
        if (isAbandoned) {
          if (api.state === 'idle' || api.state === 'flicker') {
            api.state = 'on';
            api.statusText = '废弃公路钠灯强启常亮（暖橙高压钠光照亮公路）';
            api.audioHint = 'streetlamp_hum_on';
          } else if (api.state === 'on') {
            api.state = 'off';
            api.statusText = '关闭废弃公路钠灯';
            api.audioHint = 'lamp_switch_off';
          } else {
            api.state = 'flicker';
            dipRem = 0;
            nextDip = 0.65;
            api.statusText = '恢复废弃公路钠灯默认态：暖光偶闪（偶发电压不稳眨眼）';
            api.audioHint = 'streetlamp_flicker';
          }
        } else {
          if (api.state !== 'on') {
            api.state = 'on';
            api.statusText = '公路高杆路灯已点亮';
            api.audioHint = 'streetlamp_hum_on';
          } else {
            api.state = 'off';
            api.statusText = '公路高杆路灯已关闭';
            api.audioHint = 'lamp_switch_off';
          }
        }
      },
      onReset(api) {
        if (api) api.state = 'idle';
        hlCur = 0;
        diffuserMat.emissiveIntensity = 0;
        innerBowlMat.emissiveIntensity = 0;
        if (haloMat) haloMat.opacity = 0;
        if (hlSpot) hlSpot.intensity = 0;
      },
      onUpdate(dt, api) {
        const _bloomOn = !!(typeof window !== 'undefined' && window.HKPostBloom && typeof window.HKPostBloom.isEnabled === 'function' && window.HKPostBloom.isEnabled());
        const _haloBloomMul = _bloomOn ? 0.40 : 1.0;
        const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        hlPh += stepDt;
        if (hlSpark) hlSpark.update(stepDt);

        const wx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
        const uNight = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : 0;
        const isStudio = (typeof window !== 'undefined') && !!(window.__HK_STUDIO_MODE || window.__hkStudio);
        const nightGain = isStudio ? 0.94 : Math.max(0, Math.min(1, (uNight - 0.12) / 0.45));

        const mode = api.state === 'idle' ? initMode : api.state;
        let target = 0;
        if (mode === 'off') {
          target = 0;
        } else if (mode === 'on') {
          target = (isAbandoned ? 1.04 : 1.10) * (0.97 + 0.03 * Math.sin(hlPh * 2.1));
        } else if (mode === 'flicker') {
          // 暖光偶闪：夜晚维持饱满暖橙主照明（约 0.80），每隔 2.6~5.2 秒偶发短促电压跌落眨眼
          if (nightGain > 0.02) {
            nextDip -= stepDt;
            if (nextDip <= 0) {
              dipRem = 0.22 + (Math.sin(hlPh * 5.3) * 0.5 + 0.5) * 0.26;
              dipKind = (Math.sin(hlPh * 11.7) > 0.25) ? 1 : 0;
              nextDip = 2.6 + (Math.sin(hlPh * 2.9 + seed) * 0.5 + 0.5) * 2.6;
              if (hlSpark && dipKind === 1 && nightGain > 0.35) hlSpark.burst(0.55);
            }
            if (dipRem > 0) {
              dipRem -= stepDt;
              const blink = dipKind === 1
                ? ((dipRem > 0.28 || (dipRem > 0.10 && dipRem < 0.18)) ? 0.18 : 0.82)
                : ((dipRem > 0.09 && dipRem < 0.19) ? 0.24 : 0.76);
              target = nightGain * blink;
            } else {
              target = nightGain * (0.80 + Math.sin(hlPh * 3.6) * 0.035);
            }
          }
        } else {
          // standard auto
          target = nightGain * (1.02 + Math.sin(hlPh * 2.2) * 0.02);
        }

        hlCur += (target - hlCur) * Math.min(1, stepDt * 18);
        diffuserMat.emissiveIntensity = hlCur * 2.85;
        innerBowlMat.emissive.setHex(0xffa43c);
        innerBowlMat.emissiveIntensity = hlCur * 0.88;
        bulbMat.color.setHex(hlCur > 0.08 ? 0xffd982 : 0x5c574d);
        if (haloMat) {
          // 上方金属灯盖遮挡衰减：相机越过灯壳顶面俯视过陡时，柔光晕平滑收敛进灯碗开口下沿，
          // 绝不从压铸上盖背面穿出（灯碗内真实 SpotLight 照明不受影响）。
          let haloShade = 1;
          if (haloSp) {
            _smReadCameraPos(_smCamPos);
            haloSp.getWorldPosition(_smHaloPos);
            const hdx = _smCamPos.x - _smHaloPos.x;
            const hdy = _smCamPos.y - _smHaloPos.y;
            const hdz = _smCamPos.z - _smHaloPos.z;
            const hdist = Math.hypot(hdx, hdy, hdz) || 1e-4;
            haloShade = _smSmoothstep(0.92, 0.42, clamp(hdy / hdist, 0, 1));
          }
          haloMat.opacity = Math.min(0.86, hlCur * 0.72) * haloShade * _haloBloomMul;
        }
        if (hlSpot) hlSpot.intensity = hlCur * (isAbandoned ? 28.0 : 34.0);
      },
    });

    root.userData.damageSignature = {
      variant,
      dmgProfile,
      wireTopology,
      poleLeanZ: Number(poleLeanZ.toFixed(4)),
      poleLeanX: Number(poleLeanX.toFixed(4)),
      armDroop: Number(armDroop.toFixed(3)),
      armTwistY: Number(armTwistY.toFixed(4)),
      headTiltZ: Number(headTiltZ.toFixed(4)),
      headTiltX: Number(headTiltX.toFixed(4)),
      hatchOpenY: Number(hatchOpenY.toFixed(3)),
      vineMaxH: Number(vineMaxH.toFixed(3)),
      vineDir,
    };
    root.userData.lightingSpec = {
      spotMaxIntensity: isAbandoned ? 28.0 : 34.0,
      spotDistance: hlSpot ? hlSpot.distance : 0,
      noShadowPool: !!(hlSpot && hlSpot.userData.noShadowPool),
    };
    hlCols.push({ id: 'hl_luminaire', kind: 'solid', shape: 'obb', box: [-0.30, 0.42, -0.10, 0.14, -0.18, 0.18], node: headG });
    root.userData.colliders = hlCols;
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // The spark FX group is noBatch-locked above; static pole/arm/luminaire geometry batches.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [];
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { base: baseG, pole: poleG, arm: armG, luminaire: headG, detail: detailG }, 'street_municipal/highwayLamp', seed, weathering);
  }

  // 12) 铁桥 / 桥墩慢闪暗红警示航标灯（railTruss 桁架抱箍款 / pierWarning 桥墩L型支架款）
  function buildBridgeBeacon(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 922;
    const variant = opts.variant === 'pierWarning' ? 'pierWarning' : 'railTruss';
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.76);

    const ironMat = HKP.makeWeatheredMat(0x464f4d, { seed, weathering, style: 'metal', noSnow: true });
    const rustMat = HKP.makeWeatheredMat(0x7c4128, { seed: seed + 11, weathering: Math.min(1, weathering + 0.16), style: 'metal', noSnow: true });
    const darkMat = HKP.makeWeatheredMat(0x26292c, { seed: seed + 17, weathering, style: 'metal', noSnow: true });

    const root = HKP.createPropRoot(parent, opts, opts.name || `铁桥警示红灯_${variant}`, 'street_municipal/bridgeBeacon');
    const mountG = group(root, 0, 0, 0, 'bb_mount');
    const cageG = group(root, 0, 0, 0, 'bb_cage');
    const lensG = group(root, 0, 0, 0, 'bb_lens');

    // 1) 安装支架与接线盒
    let lampBaseY = 0.24;
    if (variant === 'pierWarning') {
      box(mountG, rustMat, 0, 0.08, -0.14, 0.16, 0.20, 0.024, true);
      for (const bx of [-0.055, 0.055]) for (const by of [0.02, 0.14]) {
        cylinder(mountG, darkMat, [bx, by, -0.16], [bx, by, -0.12], 0.008, 6);
      }
      box(mountG, ironMat, 0, 0.10, -0.04, 0.042, 0.042, 0.22, true);
      cylinder(mountG, ironMat, [0, 0.02, -0.12], [0, 0.10, 0.04], 0.014, 6);
      lampBaseY = 0.14;
    } else {
      // 桁架顶梁夹持底座 + 双 U 型抱箍 + 防水接线盒
      box(mountG, rustMat, 0, 0.018, 0, 0.18, 0.036, 0.18, true);
      for (const bx of [-0.068, 0.068]) for (const bz of [-0.068, 0.068]) {
        cylinder(mountG, darkMat, [bx, -0.015, bz], [bx, 0.048, bz], 0.009, 6);
      }
      cylinder(mountG, ironMat, [0, 0.036, 0], [0, 0.22, 0], 0.032, 10);
      box(mountG, rustMat, 0.062, 0.12, 0, 0.072, 0.095, 0.068, true);
      lampBaseY = 0.22;
    }
    // 铸铁螺纹灯座
    cylinder(mountG, darkMat, [0, lampBaseY, 0], [0, lampBaseY + 0.065, 0], 0.068, 12);
    cylinder(mountG, rustMat, [0, lampBaseY + 0.065, 0], [0, lampBaseY + 0.088, 0], 0.078, 12);

    // 2) 菲涅尔棱纹红玻璃罩（LatheGeometry 光学棱环）
    const domePts = [
      new T.Vector2(0.062, 0.00),
      new T.Vector2(0.068, 0.03),
      new T.Vector2(0.062, 0.06),
      new T.Vector2(0.068, 0.09),
      new T.Vector2(0.062, 0.12),
      new T.Vector2(0.066, 0.15),
      new T.Vector2(0.056, 0.19),
      new T.Vector2(0.034, 0.215),
      new T.Vector2(0.002, 0.225),
    ];
    const domeGeo = new T.LatheGeometry(domePts, 16);
    const domeMat = new T.MeshStandardMaterial({
      color: 0x8e1814,
      emissive: new T.Color(0xff261b),
      emissiveIntensity: 0,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });
    const domeMesh = new T.Mesh(domeGeo, domeMat);
    domeMesh.position.y = lampBaseY + 0.086;
    domeMesh.userData.noBatch = true;
    domeMesh.userData.noMerge = true;
    lensG.add(domeMesh);

    const coreMat = new T.MeshBasicMaterial({ color: 0xff4c38, toneMapped: false });
    const coreBulb = mesh(new T.SphereGeometry(0.030, 10, 8), coreMat, lensG, false, false);
    coreBulb.position.y = lampBaseY + 0.17;
    coreBulb.userData.noBatch = true;
    coreBulb.userData.noMerge = true;

    // 3) 铸铁防护网笼 + 顶部防雨帽
    const cageY0 = lampBaseY + 0.086;
    const cageTopY = cageY0 + 0.24;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a);
      curve(cageG, ironMat, [
        [ca * 0.078, cageY0, sa * 0.078],
        [ca * 0.084, cageY0 + 0.13, sa * 0.084],
        [ca * 0.048, cageTopY, sa * 0.048],
      ], 0.007, 10, 5);
    }
    const ringMid = torus(cageG, rustMat, 0, cageY0 + 0.125, 0, 0.083, 0.0065, 16);
    ringMid.rotation.x = Math.PI * 0.5;
    const rainHat = mesh(new T.ConeGeometry(0.072, 0.032, 12), rustMat, cageG, true, true);
    rainHat.position.y = cageTopY + 0.014;

    // 4) 红光眩光精灵 + 轻量受控点光
    let flareMat = null;
    if (typeof document !== 'undefined') {
      if (!window.__hkBeaconRedHaloTex) {
        const hc = document.createElement('canvas'); hc.width = 96; hc.height = 96;
        const hctx = hc.getContext('2d');
        const hg = hctx.createRadialGradient(48, 48, 2, 48, 48, 46);
        hg.addColorStop(0.0, 'rgba(255, 160, 140, 0.98)');
        hg.addColorStop(0.28, 'rgba(255, 48, 32, 0.55)');
        hg.addColorStop(0.68, 'rgba(220, 24, 16, 0.14)');
        hg.addColorStop(1.0, 'rgba(200, 16, 12, 0.0)');
        hctx.fillStyle = hg; hctx.fillRect(0, 0, 96, 96);
        const ht = new T.CanvasTexture(hc); ht.colorSpace = T.SRGBColorSpace;
        window.__hkBeaconRedHaloTex = ht;
      }
      flareMat = new T.SpriteMaterial({
        map: window.__hkBeaconRedHaloTex,
        color: 0xff3b28,
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const flareSp = new T.Sprite(flareMat);
      flareSp.position.set(0, lampBaseY + 0.19, 0);
      flareSp.scale.set(1.15, 1.15, 1);
      flareSp.renderOrder = 8;
      flareSp.userData.noCollider = true;
      flareSp.userData.ignoreBounds = true;
      flareSp.userData.noBatch = true;
      flareSp.userData.noMerge = true;
      lensG.add(flareSp);
    }

    const beaconLight = opts.noLocalLight ? null : HKProps.createManagedPointLight(0xff2c1e, 0, 5.4, 1.75);
    if (beaconLight) {
      beaconLight.position.set(0, lampBaseY + 0.22, 0);
      beaconLight.userData.lightPriority = opts.lightPriority != null ? Number(opts.lightPriority) : 5;
      lensG.add(beaconLight);
    }

    let bbPh = (seed * 0.77) % TAU;
    let bbCur = 0;
    HKP.attachElectronicFX(root, {
      id: 'bridgeBeaconPulse',
      label: '铁桥警示红灯（慢闪/常亮/熄灭）',
      onTrigger(api) {
        if (api.state === 'idle' || api.state === 'pulse') {
          api.state = 'on';
          api.statusText = '铁桥警示灯切换为常亮红光';
          api.audioHint = 'lamp_switch_on';
        } else if (api.state === 'on') {
          api.state = 'off';
          api.statusText = '关闭铁桥警示红灯';
          api.audioHint = 'lamp_switch_off';
        } else {
          api.state = 'pulse';
          api.statusText = '恢复铁桥警示灯低频慢闪';
          api.audioHint = 'lamp_switch_on';
        }
      },
      onReset(api) {
        if (api) api.state = 'idle';
        bbCur = 0;
        domeMat.emissiveIntensity = 0;
        if (flareMat) flareMat.opacity = 0;
        if (beaconLight) beaconLight.intensity = 0;
      },
      onUpdate(dt, api) {
        const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        bbPh += stepDt;
        const wx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
        const uNight = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : 0;
        const isStudio = (typeof window !== 'undefined') && !!(window.__HK_STUDIO_MODE || window.__hkStudio);
        const nightGain = isStudio ? 0.95 : Math.max(0.18, Math.min(1, (uNight - 0.05) / 0.45));

        const mode = api.state === 'idle' ? 'pulse' : api.state;
        let target = 0;
        if (mode === 'off') {
          target = 0;
        } else if (mode === 'on') {
          target = 1.0;
        } else {
          // 低频铁路/航标红灯慢闪（约 2.3s 一周期，柔和暗红余晖 + 清晰峰值闪亮）
          const s = 0.5 + 0.5 * Math.sin(bbPh * 2.7);
          target = nightGain * (0.14 + 0.86 * Math.pow(s, 3.2));
        }
        bbCur += (target - bbCur) * Math.min(1, stepDt * 14);
        domeMat.emissiveIntensity = bbCur * 3.1;
        coreMat.color.setHex(bbCur > 0.25 ? 0xff705a : 0x5c1814);
        if (flareMat) flareMat.opacity = Math.min(0.92, bbCur * 0.85);
        if (beaconLight) beaconLight.intensity = bbCur * 3.2;
      },
    });

    root.userData.hkGroundExempt = { reason: 'elevated_bridge_mount', note: '铁桥顶梁/桥墩高空挂载警示灯' };
    root.userData.colliders = [
      HKP.colliderCylinder('bb_body', [0, 0, 0], [0, cageTopY + 0.03, 0], 0.11, { kind: 'solid' }),
    ];
    return HKP.finalizeProp(root, { mount: mountG, cage: cageG, lens: lensG }, 'street_municipal/bridgeBeacon', seed, weathering);
  }

  HKP.registerPack({
    id: 'street_municipal',
    label: '市政街具包',
    description: '室外道路高频标配：管状护栏、公路高杆路灯、铁桥警示红灯、木钢长椅、铁丝网围栏、断电路灯/站牌/警示牌',
    defaultEnabled: true,
    items: [
      {
        id: 'guardrail', fnName: 'buildGuardrail', label: '市政与公路护栏',
        variants: ['standard', 'linkedSpan', 'linkedEnd', 'linkedRun', 'curvedEnd', 'waveBeam', 'waveBeamRun'], approxSize: [1.45, 0.78, 0.20],
        parts: ['leftPost', 'rightPost', 'rails', 'concreteFoot'], mountType: 'ground',
        usageNote: '支持市政单跨(standard)/续接跨(linkedSpan)/连续排(linkedRun)/圆弧端(curvedEnd)，以及公路波纹板单跨(waveBeam)与共享立柱可连接公路连续排(waveBeamRun，含防阻块、搭接螺栓、袖ビーム圆弧端头与撞毁形态)。',
      },
      {
        id: 'highwayLamp', fnName: 'buildHighwayLamp', label: '公路高杆悬臂路灯（原版 / 废弃偶闪）',
        variants: ['standard', 'abandoned'], approxSize: [1.85, 5.55, 0.56],
        parts: ['base', 'pole', 'arm', 'luminaire', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '锥形十棱钢杆 + 4肋法兰基座 + 检修口 + 国道编号牌 + 弧形悬臂 + 压铸蛇头钠灯（散热鳍片+棱镜配光罩）；abandoned 废弃变体含倾杆、翘门露线、断缆攀藤与默认弱光偶闪，点击可切换 弱光偶闪/常亮/熄灭。',
      },
      {
        id: 'bridgeBeacon', fnName: 'buildBridgeBeacon', label: '铁桥慢闪暗红警示航标灯',
        variants: ['railTruss', 'pierWarning'], approxSize: [0.24, 0.58, 0.26],
        parts: ['mount', 'cage', 'lens'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '铸铁防护网笼 + 菲涅尔棱纹红玻璃罩 + 接线盒支架，低频航标慢闪并支持点击切换 慢闪/常亮/熄灭。',
      },
      {
        id: 'parkBench', fnName: 'buildParkBench', label: '昭和木钢长椅',
        variants: ['classicIron', 'concreteBase', 'backless'], approxSize: [1.58, 0.86, 0.58],
        parts: ['legsL', 'legsR', 'seatSlats', 'backSlats'], mountType: 'ground',
        usageNote: '3 原厂款（S形铸铁曲线腿 / 水泥预制双脚 / 无靠背木凳）× 4 态风化；废土毁坏态随 seed 随机断板塌陷、靠背脱落或单侧沉陷。',
      },
      {
        id: 'chainFence', fnName: 'buildChainFence', label: '昭和铁丝网围栏',
        variants: ['standard', 'barbedTop', 'lowGuard'], approxSize: [2.80, 2.04, 0.24],
        parts: ['curb', 'posts', 'topBar', 'meshPanel'], mountType: 'ground',
        usageNote: '3 原厂款（标准菱形网 / 顶部45°刺丝 / 半高护栏）× 4 态风化；镂空真影、网面防糊雪，废土毁坏态随 seed 随机破洞翻卷、弯柱压塌或底边掀起。',
      },
      {
        id: 'streetPost', fnName: 'buildStreetPost', label: '断电路灯 / 站牌 / 警示牌',
        variants: ['streetLamp', 'busStop', 'warningSign'], approxSize: [1.05, 3.95, 0.45],
        parts: ['base', 'pole', 'head', 'signBoard'], wearLevel: 'L3', mountType: 'ground',
        usageNote: '强制断电零光源；含路灯杆、昭和公交站牌、注意警示牌三种变体 + 5 种确定性损毁形态。',
      },
      {
        id: 'vendingMachine', fnName: 'buildVendingMachine', label: '断电自动贩卖机',
        variants: ['drinkTall', 'retroBox'], approxSize: [1.04, 1.90, 0.68],
        parts: ['body', 'displayWindow', 'drinks', 'panel', 'flap', 'feet'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '日式街角标志物：断电暗玻璃橱窗 + 陈列罐阵列 + 印刷操作面板 + 可动取货挡板，0 光源，L2 四级做旧。',
      },
      {
        id: 'streetLandmarks', fnName: 'buildStreetLandmarks', label: '街角标志设施（凸面镜 / 邮筒 / 消火栓 / 防撞柱 / 街边花坛）',
        variants: ['convexMirror', 'postBoxRound', 'postBoxSquare', 'fireHydrant', 'roadBollard', 'streetPlanter'], approxSize: [1.62, 2.53, 0.55],
        parts: ['base', 'post', 'body', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '含道路凸面镜、昭和红圆邮筒、方型双口邮筒、消火栓水带箱、警示防撞柱（4 态撞毁倾倒）与混凝土街边花坛（真中空压顶 + 4 态崩裂露筋 + 内嵌高精蕨花）。',
      },
      {
        id: 'phoneBooth', fnName: 'buildPhoneBooth', label: '昭和旧式公用电话亭',
        variants: ['greenGlass', 'openHood'], approxSize: [1.06, 2.40, 1.06],
        parts: ['base', 'frame', 'glass', 'door', 'phone'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { greenGlass: 'ground', openHood: 'wall' },
        usageNote: '经典绿框四面玻璃亭（可开推拉门+内含昭和公用电话）及壁挂半开放电话罩，0 光源，L2 四级做旧。',
      },
      {
        id: 'roadSurfaceProps', fnName: 'buildRoadSurfaceProps', label: '路面井盖与排水件',
        variants: ['manholeRound', 'drainGrate'], approxSize: [1.06, 0.18, 0.42],
        parts: ['frame', 'cover', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '光坂町可开启真中空铸铁井盖（含井下钢爬梯踏步，井盖可撬起平放地面）与镂空钢格栅雨水篦子，精确贴地，L2 四级做旧。',
      },
      {
        id: 'trafficSignal', fnName: 'buildTrafficSignal', label: '日式街角交通信号灯（精修版）',
        variants: ['standard'], approxSize: [2.35, 3.68, 0.55],
        parts: ['pole', 'controller', 'head', 'lamps'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '4 态做旧（含倾角/碎镜/断缆）+ 程序化贴图 + 4 独立可拆件 + 相位电子交互 + 3D 混合碰撞体。',
      },
      {
        id: 'retroSignboard', fnName: 'buildRetroSignboard', label: '主场景昭和招牌与站牌组（6 款原版）',
        variants: ['kissaNeon', 'kawamatsuriPoster', 'subwayPylon', 'busStop', 'cafeSign', 'storefront'], approxSize: [2.41, 2.75, 0.50],
        parts: ['frame', 'panel'], wearLevel: 'L1', mountType: 'ground',
        variantMountTypes: { kissaNeon: 'ground', kawamatsuriPoster: 'ground', subwayPylon: 'ground', busStop: 'ground', cafeSign: 'wall', storefront: 'wall' },
        usageNote: '喫茶霓虹灯管牌、川まつり海报牌、ひかり坂駅地铁立牌、公交站牌、純喫茶 ひかり与みずき商店招牌。',
      },
      {
        id: 'newsKiosk', fnName: 'buildNewsKiosk', label: '昭和街角报刊亭',
        variants: ['standard'], approxSize: [1.72, 1.52, 1.20],
        parts: ['body', 'awning', 'magazines', 'foliage'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '真中空开放营业窗 + 室内 3 层货架与印刷报刊 + 折叠条纹布篷 + 波纹屋顶檐沟落水管 + 4 态随机破损演替（T2 遮阳篷歪垂/报刊散落，T3 坍塌残篷 + 顶棚青苔与高精粉花垂藤）。',
      },
    ],
  }, { buildGuardrail, buildHighwayLamp, buildBridgeBeacon, buildParkBench, buildChainFence, buildStreetPost, buildVendingMachine, buildStreetLandmarks, buildPhoneBooth, buildRoadSurfaceProps, buildTrafficSignal, buildRetroSignboard: (p, o) => (window.HKProps && window.HKProps.buildRetroSignboardHero ? window.HKProps.buildRetroSignboardHero(p, o) : buildRetroSignboard(p, o)), buildNewsKiosk });
})();

// ============================================================================
// retro_signboard_hero.js (Hero Redesign v2 · 6 Variants × 2 States (L1) × 4 Seed Themes)
// 重构「主场景昭和招牌与站牌组（6 款）」：
//   - 严格 2 态（wearLevel: 'L1'，日常态 w<0.5 vs 废土脏污 w>=0.5，UI 仅显示 2 态）
//   - 6 款独立高精雕塑结构（零穿模、零贴黑块）：
//       1. kissaNeon         (ground) 喫茶立式霓虹灯箱牌（铸铁底座+磁碍子围边霓虹+防雨檐双灯）
//       2. kawamatsuriPoster (ground) 木构防雨檐活动海报掲示板（束石+垂木波纹檐+可卷角海报）
//       3. subwayPylon       (ground) 地铁站出口双面灯箱立柱（花岗岩台+发光灯箱+防撞栏）
//       4. busStop           (ground) 昭和圆盘公交站牌与时刻表箱（圆盘坐落杆顶套环、零穿杆、时刻表零穿背板）
//       5. cafeSign          (wall)   纯喫茶木构横匾与双鹅颈笠灯招牌（贴墙 z=0+雕花木框+鹅颈外灯）
//       6. storefront        (wall)   昭和商店街波纹檐门头看板（贴墙 z=0+波纹铁皮檐下双外灯零穿檐）
//   - 完整接入工坊「昼 / 昏 / 夜」灯光系统（window.HKWeatherUniforms.uNightMix）+ 真实定向 SpotLight（decay>=2.0）
//     日常态随昼/昏/夜自动亮灭并支持点击覆盖；废土态默认断电熄灯，点击触发电弧火花与残灯闪烁
//   - 全 6 款 100% 精准碰撞体（严格使用 node 局部坐标，废土倾斜/歪檐/扭盘完全同步）
// ============================================================================
(function registerRetroSignboardHero() {
  'use strict';
  const T = window.T || window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP) {
    console.warn('[retro_signboard_hero] Missing THREE / HKProps');
    return;
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1337;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  const _texCache = {};
  function makeSignTex(key, w, h, drawFn) {
    let tex = _texCache[key];
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      drawFn(g, w, h);
      tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      _texCache[key] = tex;
    }
    return tex;
  }

  function addOutline(mesh, thresh = 40) {
    try {
      if (typeof window.outline === 'function') {
        window.outline(mesh, window.lineInk || 0x26221e, thresh);
      } else {
        const edges = new T.EdgesGeometry(mesh.geometry, thresh);
        const line = new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0x26221e, transparent: true, opacity: 0.38 }));
        line.userData.isOutline = true;
        mesh.add(line);
      }
    } catch (_) {}
    return mesh;
  }

  function makeBox(parent, mat, x, y, z, w, h, d, cast = true, ol = true) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = true;
    if (ol) addOutline(m, 44);
    parent.add(m);
    return m;
  }

  function makeCyl(parent, mat, p0, p1, rTop, rBot, segs = 12, cast = true) {
    const a = new T.Vector3(p0[0], p0[1], p0[2]);
    const b = new T.Vector3(p1[0], p1[1], p1[2]);
    const dir = b.clone().sub(a);
    const len = Math.max(0.0005, dir.length());
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBot ?? rTop, len, segs), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function roundedRectShape(w, h, r) {
    const hw = w * 0.5, hh = h * 0.5, rr = Math.min(r, hw * 0.45, hh * 0.45);
    const s = new T.Shape();
    s.moveTo(-hw + rr, -hh);
    s.lineTo(hw - rr, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
    s.lineTo(hw, hh - rr);
    s.quadraticCurveTo(hw, hh, hw - rr, hh);
    s.lineTo(-hw + rr, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
    s.lineTo(-hw, -hh + rr);
    s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
    return s;
  }

  function makeRoundedPanel(parent, mat, x, y, z, w, h, d, r = 0.03, bevel = 0.006) {
    const sh = roundedRectShape(w, h, r);
    const geo = new T.ExtrudeGeometry(sh, {
      depth: Math.max(0.004, d - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.translate(0, 0, -(d - bevel * 2) * 0.5);
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    addOutline(m, 44);
    parent.add(m);
    return m;
  }

  // 2 态看板旧化覆盖：日常态极轻微自然质感，废土态强锈迹、水渍、裂纹与边角剥漆
  function drawGrimeOverlay(g, w, h, rng, isWaste) {
    if (!isWaste) return;
    // 顶部雨水竖流锈痕
    for (let i = 0; i < 28; i++) {
      const sx = rng() * w;
      const len = h * (0.32 + rng() * 0.62);
      const grd = g.createLinearGradient(sx, 0, sx, len);
      grd.addColorStop(0, 'rgba(72,38,20,0.52)');
      grd.addColorStop(1, 'rgba(72,38,20,0)');
      g.fillStyle = grd;
      g.fillRect(sx, 0, 2 + rng() * 9, len);
    }
    // 边角剥漆锈斑
    for (let i = 0; i < 20; i++) {
      const edgeBias = i < 10 ? (rng() > 0.5 ? rng() * w * 0.18 : w - rng() * w * 0.18) : rng() * w;
      g.fillStyle = rng() > 0.45 ? 'rgba(86,44,22,0.56)' : 'rgba(46,42,36,0.44)';
      g.beginPath();
      g.ellipse(edgeBias, rng() * h, 7 + rng() * 24, 4 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // 细裂纹划痕（替代廉价黑块）
    g.strokeStyle = 'rgba(32,24,18,0.62)';
    g.lineWidth = 2.4;
    for (let k = 0; k < 3; k++) {
      let cx = w * (0.12 + rng() * 0.76), cy = h * (0.12 + rng() * 0.76);
      g.beginPath(); g.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rng() - 0.5) * w * 0.12;
        cy += (rng() - 0.5) * h * 0.18;
        g.lineTo(cx, cy);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(34,30,24,0.22)';
    g.fillRect(0, 0, w, h);
  }

  // 创建严格定向 SpotLight（符合规范：decay >= 1.5、无假光锥、位于灯罩下方）
  function attachSignSpotLight(parent, colorHex, pos, targetPos, distance = 3.2, angle = Math.PI * 0.34, maxIntensity = 3.2) {
    const clampedI = Math.min(maxIntensity, 4.0);
    const spot = HKProps.createManagedSpotLight(colorHex, 0, Math.min(distance, 3.4), Math.min(angle, Math.PI * 0.36), 0.88, 2.0);
    spot.position.set(pos[0], pos[1], pos[2]);
    spot.castShadow = true;
    spot.shadow.mapSize.set(256, 256);
    spot.shadow.camera.near = 0.08;
    spot.shadow.camera.far = Math.min(distance, 3.4) + 0.5;
    spot.shadow.bias = -0.003;
    const tgt = new T.Object3D();
    tgt.position.set(targetPos[0], targetPos[1], targetPos[2]);
    parent.add(tgt);
    spot.target = tgt;
    parent.add(spot);
    return { light: spot, maxIntensity: clampedI };
  }

  // 标准高弓鹅颈笠灯（用于无挑檐的 cafeSign）
  function makeGooseneckLamp(parent, ironMat, shadeMat, bulbMat, x, y, z, broken = false, underHood = false) {
    const lg = new T.Group();
    lg.position.set(x, y, z);
    // 墙/框安装法兰
    makeCyl(lg, ironMat, [0, 0, -0.004], [0, 0, 0.018], 0.020, 0.022, 10);
    if (!broken) {
      const armCurve = underHood
        ? new T.CatmullRomCurve3([
            new T.Vector3(0, 0, 0.012),
            new T.Vector3(0, 0.026, 0.075),
            new T.Vector3(0, 0.030, 0.155),
            new T.Vector3(0, 0.006, 0.205),
          ])
        : new T.CatmullRomCurve3([
            new T.Vector3(0, 0, 0.012),
            new T.Vector3(0, 0.095, 0.06),
            new T.Vector3(0, 0.115, 0.175),
            new T.Vector3(0, 0.055, 0.225),
          ]);
      lg.add(new T.Mesh(new T.TubeGeometry(armCurve, 16, 0.0072, 8, false), ironMat));
      const sy = underHood ? -0.010 : 0.036;
      const sz = underHood ? 0.205 : 0.225;
      const outerShadeMat = HKP.cloneToonMaterial(shadeMat);
      outerShadeMat.side = T.FrontSide;
      if (outerShadeMat.emissive) { outerShadeMat.emissive.setHex(0x000000); outerShadeMat.emissiveIntensity = 0; }
      const shade = new T.Mesh(new T.ConeGeometry(0.068, 0.044, 16, 1, true), outerShadeMat);
      shade.position.set(0, sy, sz);
      // 灯罩距 SpotLight 仅 2cm，禁用灯罩自身 castShadow 防止自遮挡变黑（实墙与招牌背板仍保持阴影遮挡防穿墙）
      shade.castShadow = false; shade.receiveShadow = true; lg.add(shade);
      const innerShadeMat = new T.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.45, side: T.BackSide });
      const innerShade = new T.Mesh(new T.ConeGeometry(0.064, 0.041, 16, 1, true), innerShadeMat);
      innerShade.position.set(0, sy - 0.001, sz);
      lg.add(innerShade);
      const bulb = new T.Mesh(new T.SphereGeometry(0.019, 10, 8), bulbMat);
      bulb.position.set(0, sy - 0.016, sz);
      lg.add(bulb);
      parent.add(lg);
      return { group: lg, bulb, lightPos: [x, y + sy - 0.042, z + sz], targetPos: [x, y - 0.36, z + 0.14] };
    } else {
      // 废土态：鹅颈臂折弯向下，灯罩扯断后由黑电线垂吊在下方（绝不向上穿檐、绝不悬空！）
      const armCurve = underHood
        ? new T.CatmullRomCurve3([
            new T.Vector3(0, 0, 0.012),
            new T.Vector3(0.015, 0.012, 0.065),
            new T.Vector3(0.035, -0.016, 0.130),
          ])
        : new T.CatmullRomCurve3([
            new T.Vector3(0, 0, 0.012),
            new T.Vector3(0.02, 0.060, 0.07),
            new T.Vector3(0.045, 0.035, 0.140),
          ]);
      lg.add(new T.Mesh(new T.TubeGeometry(armCurve, 12, 0.0072, 8, false), ironMat));
      const startPt = underHood ? new T.Vector3(0.035, -0.016, 0.130) : new T.Vector3(0.045, 0.035, 0.140);
      const dropY = underHood ? 0.135 : 0.175;
      const wireCurve = new T.CatmullRomCurve3([
        startPt,
        new T.Vector3(startPt.x + 0.010, startPt.y - dropY * 0.48, startPt.z + 0.016),
        new T.Vector3(startPt.x + 0.004, startPt.y - dropY, startPt.z + 0.012),
      ]);
      const wireMat = HKP.makeToonMat({ color: 0x202224 });
      lg.add(new T.Mesh(new T.TubeGeometry(wireCurve, 12, 0.0032, 6, false), wireMat));
      const hangG = new T.Group();
      hangG.position.set(startPt.x + 0.004, startPt.y - dropY - 0.008, startPt.z + 0.012);
      hangG.rotation.set(0.42, 0.2, -0.48);
      const shade = new T.Mesh(new T.ConeGeometry(0.068, 0.044, 16, 1, true), shadeMat);
      hangG.add(shade);
      const bulb = new T.Mesh(new T.SphereGeometry(0.018, 10, 8), bulbMat);
      bulb.position.set(0, -0.015, 0);
      hangG.add(bulb);
      lg.add(hangG);
      parent.add(lg);
      return { group: lg, bulb, lightPos: [x + startPt.x, y + startPt.y - 0.21, z + startPt.z + 0.01], targetPos: [x, y - 0.45, z + 0.05] };
    }
  }

  function buildRetroSignboardHero(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    // 严格 2 态二值切换（wearLevel: 'L1' -> 日常态 w < 0.5 vs 废土脏污 w >= 0.5）
    const isWaste = weathering >= 0.5;
    const ambientFlicker = isWaste && !!opts.ambientFlicker;
    const stateTag = isWaste ? 'W' : 'N';
    const variant = opts.variant || 'kissaNeon';
    const rn = makeRng(seed * 71 + variant.length * 19 + (isWaste ? 97 : 13));
    const themeIdx = Math.abs(seed) % 4;
    const tiltDir = (seed % 2 === 0) ? 1 : -1;

    const root = HKP.createPropRoot(parent, opts, `昭和招牌_${variant}_${stateTag}`, 'street_municipal/retroSignboard');
    const frameG = new T.Group(); frameG.name = 'frame'; root.add(frameG);
    const panelG = new T.Group(); panelG.name = 'panel'; root.add(panelG);

    const cols = [];
    const glowTargets = []; // { mat, maxInt, flicker }
    const lightTargets = []; // { light, maxIntensity, flicker }
    let sparkFx = null;
    let sparkLight = null;

    // 通用风化材质（严格按 2 态区分）
    const wMat = isWaste ? 0.88 : 0.12;
    const ironMat = HKP.makeWeatheredMat(isWaste ? 0x563928 : 0x353c42, { seed: seed + 1, weathering: wMat, style: 'metal' });
    const steelMat = HKP.makeWeatheredMat(isWaste ? 0x6b513e : 0x8d979e, { seed: seed + 2, weathering: wMat, style: 'metal' });
    const brassMat = HKP.makeWeatheredMat(isWaste ? 0x6c4c2c : 0xd5ad4e, { seed: seed + 3, weathering: wMat, style: 'metal' });
    const stoneMat = HKP.makeWeatheredMat(isWaste ? 0x7e7b72 : 0xa8a59b, { seed: seed + 4, weathering: wMat, style: 'stone' });
    const woodDarkMat = HKP.makeWeatheredMat(isWaste ? 0x4b382a : 0x5c3e2b, { seed: seed + 5, weathering: wMat, style: 'wood' });
    const woodWarmMat = HKP.makeWeatheredMat(isWaste ? 0x634b35 : 0x8f623c, { seed: seed + 6, weathering: wMat, style: 'wood' });
    const shadeMat = HKP.makeWeatheredMat(isWaste ? 0x544134 : 0x2f5a4a, { seed: seed + 7, weathering: wMat, style: 'metal', doubleSide: true });
    const ceramicMat = HKP.makeWeatheredMat(0xe8e4d8, { seed: seed + 8, weathering: wMat, style: 'stone' });
    const darkWireMat = HKP.makeToonMat({ color: 0x222528 });

    // ========================================================================
    // 1. kissaNeon (ground) — 昭和喫茶立式霓虹灯箱招牌
    // ========================================================================
    if (variant === 'kissaNeon') {
      const themes = [
        { bg: '#2c4a3e', border: '#d9b56c', title: '喫　茶', sub: 'K I S S A', accent: '☕ 珈琲・軽食', neon: 0xffe4a0, frameCol: 0x583a28 },
        { bg: '#5a262c', border: '#f0d8a8', title: '純喫茶 ひかり', sub: 'COFFEE HOUSE', accent: '★ 自家焙煎珈琲', neon: 0xff9b7a, frameCol: 0x432b24 },
        { bg: '#243a56', border: '#e8c47a', title: '洋食 パーラー', sub: 'SHOWA PARLOR', accent: '◆ クリームソーダ', neon: 0x8ce4ff, frameCol: 0x35424e },
        { bg: '#3c4a2e', border: '#e5d4a1', title: '甘味 茶房', sub: 'TEA & SWEETS', accent: '● 抹茶・あんみつ', neon: 0xd9f598, frameCol: 0x56412d },
      ];
      const th = themes[themeIdx];
      const cabMat = HKP.makeWeatheredMat(isWaste ? 0x523b2c : th.frameCol, { seed: seed + 10, weathering: wMat, style: 'wood' });

      // 底部底座：完好态为规整混凝土石墩；废土态为连根扯断的碎裂残缺水泥块 + 裸露锈蚀钢筋头与扭曲法兰
      if (!isWaste) {
        makeRoundedPanel(frameG, stoneMat, 0, 0.04, 0, 0.96, 0.08, 0.42, 0.04, 0.008);
      } else {
        const chunkL = makeBox(frameG, stoneMat, -0.31, 0.042, 0.01, 0.34, 0.084, 0.28, true, true);
        chunkL.rotation.set(0.06, 0.18, -0.09);
        const chunkR = makeBox(frameG, stoneMat, 0.33, 0.038, -0.02, 0.28, 0.076, 0.24, true, true);
        chunkR.rotation.set(-0.08, -0.24, 0.11);
        const rubble1 = makeBox(frameG, stoneMat, -0.04, 0.024, 0.06, 0.16, 0.048, 0.15, true, true);
        rubble1.rotation.set(0.14, 0.42, -0.18);
        const rubble2 = makeBox(frameG, stoneMat, 0.12, 0.020, -0.08, 0.13, 0.040, 0.12, true, true);
        rubble2.rotation.set(-0.12, -0.55, 0.15);
        // 断裂面裸露锈蚀钢筋头与膨胀螺栓
        makeCyl(frameG, ironMat, [-0.15, 0.035, 0.02], [0.06, 0.055, 0.09], 0.0065, 0.006, 6, false);
        makeCyl(frameG, ironMat, [0.20, 0.040, -0.03], [0.02, 0.025, -0.11], 0.006, 0.0055, 6, false);
        makeCyl(frameG, ironMat, [-0.36, 0.015, 0.13], [-0.42, -0.01, 0.22], 0.0055, 0.005, 6, false);
      }

      // 整体立柱与箱体枢轴（废土态自然倾斜 6.6°）
      const bodyPiv = new T.Group();
      bodyPiv.position.set(0, 0.08, 0);
      if (isWaste) bodyPiv.rotation.z = tiltDir * 0.115;
      frameG.add(bodyPiv);

      // 双对称圆钢立柱 + 紧贴底座的铸铁法兰（废土态立柱微弯且锚入碎裂水泥块）
      for (const px of [-0.34, 0.34]) {
        const fl = makeCyl(frameG, ironMat, [px, 0.072, 0], [px, 0.108, 0], 0.060, 0.066, 12);
        if (isWaste) fl.rotation.z = px < 0 ? -0.09 : 0.11;
        makeCyl(bodyPiv, ironMat, [px, -0.05, 0], [px, 1.02, 0], 0.032, 0.034, 12);
      }
      makeCyl(bodyPiv, ironMat, [-0.34, 0.44, 0], [0.34, 0.44, 0], 0.018, 0.018, 10);
      makeCyl(bodyPiv, darkWireMat, [-0.31, 0.04, -0.042], [-0.31, 1.04, -0.042], 0.008, 0.008, 8);

      // 深框倒角招牌箱体（bodyPiv 局部 y = 1.02..1.74）
      const cy = 1.38;
      makeRoundedPanel(bodyPiv, cabMat, 0, cy, 0, 1.62, 0.72, 0.13, 0.032, 0.009);
      makeBox(bodyPiv, brassMat, 0, cy + 0.315, 0.066, 1.50, 0.022, 0.020, false, false);
      makeBox(bodyPiv, brassMat, 0, cy - 0.315, 0.066, 1.50, 0.022, 0.020, false, false);
      makeBox(bodyPiv, brassMat, -0.74, cy, 0.066, 0.022, 0.65, 0.020, false, false);
      makeBox(bodyPiv, brassMat,  0.74, cy, 0.066, 0.022, 0.65, 0.020, false, false);

      // 顶部防雨小檐
      const visor = makeBox(bodyPiv, ironMat, 0, cy + 0.385, 0.075, 1.68, 0.024, 0.24, true, true);
      visor.rotation.x = 0.22;
      if (isWaste) visor.rotation.z = -tiltDir * 0.04;

      const panelPiv = new T.Group();
      panelPiv.position.copy(bodyPiv.position);
      panelPiv.rotation.copy(bodyPiv.rotation);
      panelG.add(panelPiv);

      const signTex = makeSignTex(`rs_kissa_${themeIdx}_${stateTag}_${seed % 7}`, 512, 256, (g, w, h) => {
        g.fillStyle = th.bg; g.fillRect(0, 0, w, h);
        g.strokeStyle = th.border; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28);
        g.lineWidth = 2; g.strokeRect(24, 24, w - 48, h - 48);
        for (const [cx, cy2] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) {
          g.fillStyle = th.border; g.beginPath(); g.arc(cx, cy2, 6, 0, Math.PI * 2); g.fill();
        }
        g.textAlign = 'center'; g.fillStyle = th.border;
        g.font = '700 66px "Hiragino Mincho ProN", "Yu Mincho", serif';
        g.fillText(th.title, w * 0.5, 118);
        g.font = '600 28px "Helvetica Neue", Arial, sans-serif';
        g.fillText(th.sub, w * 0.5, 166);
        g.font = '500 21px "Yu Gothic", sans-serif';
        g.fillStyle = 'rgba(255,248,228,0.82)';
        g.fillText(th.accent, w * 0.5, 210);
        drawGrimeOverlay(g, w, h, makeRng(seed * 19 + (isWaste ? 7 : 1)), isWaste);
      });
      const signFace = new T.Mesh(
        new T.PlaneGeometry(1.46, 0.61),
        new T.MeshStandardMaterial({ map: signTex, roughness: 0.55, metalness: 0.05 })
      );
      signFace.position.set(0, cy, 0.068);
      panelPiv.add(signFace);

      // 围边霓虹玻璃灯管 + 8 颗陶瓷绝缘磁碍子
      const neonMat = new T.MeshStandardMaterial({
        color: isWaste ? 0x6f685a : th.neon,
        emissive: new T.Color(th.neon),
        emissiveIntensity: 0.0,
        roughness: 0.2,
      });
      glowTargets.push({ mat: neonMat, maxInt: isWaste ? 0.58 : 1.55, flicker: isWaste });

      const standoffs = [
        [-0.68, cy + 0.26], [0, cy + 0.26], [0.68, cy + 0.26],
        [-0.68, cy - 0.26], [0, cy - 0.26], [0.68, cy - 0.26],
        [-0.68, cy], [0.68, cy],
      ];
      for (const [sx, sy] of standoffs) {
        makeCyl(panelPiv, ceramicMat, [sx, sy, 0.066], [sx, sy, 0.092], 0.008, 0.010, 8, false);
      }

      if (!isWaste) {
        const nPts = [
          new T.Vector3(-0.68, cy + 0.26, 0.092), new T.Vector3(0.68, cy + 0.26, 0.092),
          new T.Vector3(0.68, cy - 0.26, 0.092), new T.Vector3(-0.68, cy - 0.26, 0.092),
        ];
        const neonLoop = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(nPts, true, 'catmullrom', 0.08), 56, 0.0095, 8, true), neonMat);
        panelPiv.add(neonLoop);
      } else {
        const leftCurve = new T.CatmullRomCurve3([
          new T.Vector3(0.18, cy + 0.26, 0.092),
          new T.Vector3(-0.68, cy + 0.26, 0.092),
          new T.Vector3(-0.68, cy - 0.26, 0.092),
          new T.Vector3(0.28, cy - 0.26, 0.092),
        ]);
        panelPiv.add(new T.Mesh(new T.TubeGeometry(leftCurve, 36, 0.0095, 8, false), neonMat));
        const wireHang = new T.CatmullRomCurve3([
          new T.Vector3(0.68, cy + 0.26, 0.092),
          new T.Vector3(0.67, cy + 0.12, 0.105),
          new T.Vector3(0.62, cy - 0.04, 0.110),
        ]);
        panelPiv.add(new T.Mesh(new T.TubeGeometry(wireHang, 10, 0.0032, 6, false), darkWireMat));
        const brokenMat = new T.MeshStandardMaterial({ color: 0x4b473e, roughness: 0.4 });
        makeCyl(panelPiv, brokenMat, [0.62, cy - 0.04, 0.110], [0.54, cy - 0.34, 0.118], 0.0095, 0.0095, 8);
        if (typeof HKP.createSparkFx === 'function') {
          sparkFx = HKP.createSparkFx(panelPiv, 0.68, cy + 0.26, 0.10);
          sparkLight = HKProps.createManagedPointLight(0x9be2ff, 0, 1.5, 2.0);
          sparkLight.position.set(0.68, cy + 0.26, 0.14);
          panelPiv.add(sparkLight);
        }
      }

      // 檐下双复古小灯泡 + 真实定向 SpotLight 照亮正面招牌与地面
      for (const lx of [-0.45, 0.45]) {
        const bMat = new T.MeshStandardMaterial({
          color: 0xfff2cc, emissive: new T.Color(0xffcc66), emissiveIntensity: 0.0,
        });
        makeCyl(bodyPiv, brassMat, [lx, cy + 0.37, 0.14], [lx, cy + 0.345, 0.14], 0.012, 0.012, 8);
        const bulb = new T.Mesh(new T.SphereGeometry(0.019, 10, 8), bMat);
        bulb.position.set(lx, cy + 0.33, 0.14);
        bodyPiv.add(bulb);
        if (!isWaste || lx < 0) {
          glowTargets.push({ mat: bMat, maxInt: 1.6, flicker: isWaste });
          // 紧贴板面的小角度柔边洗墙光（1.55m 半径），仅照亮牌面绝不向沥青投射紫绿硬边色块
          const sl = attachSignSpotLight(bodyPiv, th.neon, [lx, cy + 0.28, 0.16], [lx * 0.5, cy - 0.12, 0.02], 1.55, Math.PI * 0.24, isWaste ? 1.15 : 2.6);
          sl.light.penumbra = 0.95;
          sl.light.userData.lightPriority = 9;
          lightTargets.push({ light: sl.light, maxIntensity: sl.maxIntensity, flicker: isWaste });
        }
      }

      // 精确碰撞体（全部使用 bodyPiv 局部坐标：立柱 y=0..1.04，箱体 y=cy-0.37..cy+0.40）
      cols.push(
        { id: 'kn_base', kind: 'solid', shape: 'obb', box: [-0.48, 0.48, 0, 0.08, -0.21, 0.21] },
        HKP.colliderCapsule('kn_postL', [-0.34, 0.0, 0], [-0.34, 1.04, 0], 0.038, { node: bodyPiv }),
        HKP.colliderCapsule('kn_postR', [ 0.34, 0.0, 0], [ 0.34, 1.04, 0], 0.038, { node: bodyPiv }),
        { id: 'kn_box', kind: 'solid', shape: 'obb', box: [-0.84, 0.84, cy - 0.37, cy + 0.40, -0.08, 0.18], node: bodyPiv }
      );
    }

    // ========================================================================
    // 2. kawamatsuriPoster (ground) — 昭和木构防雨檐活动海报掲示板
    // ========================================================================
    else if (variant === 'kawamatsuriPoster') {
      const posters = [
        { bg: '#213e54', sky: '#e6a65d', accent: '#f2d98d', title: '光坂 川まつり', sub: '納涼花火大会 · 八月十五日', foot: 'ひかり坂商店街 協賛', motif: 'firework' },
        { bg: '#efe4cc', sky: '#c44634', accent: '#d97a36', title: '秋の例大祭', sub: '里山稲荷神社 · 神輿渡御', foot: '十月十日 午前十時より', motif: 'torii' },
        { bg: '#f6eedc', sky: '#c9382b', accent: '#e5a93c', title: '歳末大売出し', sub: '福引抽選会 特賞・温泉旅行', foot: 'ひかり坂商店街 振興組合', motif: 'sale' },
        { bg: '#e5e0cf', sky: '#3d6b58', accent: '#c95c3a', title: '光坂町 掲示板', sub: '町内会回覧・河川防災マップ', foot: '光坂町自治会 広報部', motif: 'civic' },
      ];
      const po = posters[themeIdx];
      const roofMat = HKP.makeWeatheredMat(isWaste ? 0x5c4738 : (themeIdx % 2 === 0 ? 0x3b5c4e : 0x5d4338), { seed: seed + 12, weathering: wMat, style: 'metal' });

      // 两块落地混凝土束石（y = 0..0.12）
      for (const sx of [-0.46, 0.46]) {
        makeRoundedPanel(frameG, stoneMat, sx, 0.06, 0, 0.16, 0.12, 0.18, 0.018, 0.005);
      }

      const boardPiv = new T.Group();
      boardPiv.position.set(0, 0.12, 0);
      if (isWaste) boardPiv.rotation.z = tiltDir * 0.085;
      frameG.add(boardPiv);

      for (const px of [-0.46, 0.46]) {
        makeBox(boardPiv, woodDarkMat, px, 0.79, 0, 0.072, 1.70, 0.072, true, true);
      }
      makeBox(boardPiv, woodDarkMat, 0, 0.46, 0, 0.96, 0.058, 0.055, true, true);
      makeBox(boardPiv, woodDarkMat, 0, 1.54, 0, 1.04, 0.062, 0.062, true, true);
      makeBox(boardPiv, woodWarmMat, 0, 1.00, -0.012, 0.86, 1.02, 0.036, true, true);
      makeBox(boardPiv, woodDarkMat, 0, 0.49, 0.042, 0.88, 0.026, 0.068, true, true);

      // 顶部防雨小庇（垂木紧坐双立柱顶端，废土态微斜但双端仍实体搭接零悬空！）
      const eaveG = new T.Group();
      eaveG.position.set(0, 1.612, 0.02);
      if (isWaste) { eaveG.rotation.z = -tiltDir * 0.038; eaveG.rotation.x = 0.04; }
      for (const rx of [-0.46, -0.15, 0.15, 0.46]) {
        const raf = makeBox(eaveG, woodDarkMat, rx, 0, 0.02, 0.034, 0.040, 0.44, true, true);
        raf.rotation.x = 0.26;
      }
      const tinRoof = makeBox(eaveG, roofMat, 0, 0.036, 0.03, 1.18, 0.024, 0.48, true, true);
      tinRoof.rotation.x = 0.26;
      boardPiv.add(eaveG);

      // 檐下暖黄防雨顶灯（夜间自动点亮照亮海报，废土态残灯熄灭）
      const eaveBulbMat = new T.MeshStandardMaterial({ color: 0xfff0c8, emissive: new T.Color(0xffca68), emissiveIntensity: 0.0 });
      makeCyl(eaveG, ironMat, [0, 0.005, 0.16], [0, -0.022, 0.16], 0.014, 0.016, 10, false);
      const eaveShade = new T.Mesh(new T.ConeGeometry(0.056, 0.032, 14, 1, true), shadeMat);
      eaveShade.position.set(0, -0.026, 0.16);
      eaveG.add(eaveShade);
      const eaveBulb = new T.Mesh(new T.SphereGeometry(0.017, 10, 8), eaveBulbMat);
      eaveBulb.position.set(0, -0.036, 0.16);
      eaveG.add(eaveBulb);
      glowTargets.push({ mat: eaveBulbMat, maxInt: isWaste ? 0.9 : 1.5, flicker: isWaste });
      const eaveSpot = attachSignSpotLight(eaveG, 0xffd280, [0, -0.055, 0.16], [0, -0.68, 0.01], 2.8, Math.PI * 0.42, isWaste ? 1.8 : 3.4);
      lightTargets.push({ light: eaveSpot.light, maxIntensity: eaveSpot.maxIntensity, flicker: isWaste });

      const panelPiv = new T.Group();
      panelPiv.position.copy(boardPiv.position);
      panelPiv.rotation.copy(boardPiv.rotation);
      panelG.add(panelPiv);

      const posterTex = makeSignTex(`rs_poster_${themeIdx}_${stateTag}_${seed % 7}`, 512, 640, (g, w, h) => {
        g.fillStyle = po.bg; g.fillRect(0, 0, w, h);
        if (po.motif === 'firework') {
          g.fillStyle = po.sky; g.beginPath(); g.arc(340, 220, 62, 0, Math.PI * 2); g.fill();
          g.strokeStyle = po.accent; g.lineWidth = 3;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            g.beginPath(); g.moveTo(155 + Math.cos(a) * 18, 200 + Math.sin(a) * 18);
            g.lineTo(155 + Math.cos(a) * 68, 200 + Math.sin(a) * 68); g.stroke();
          }
          g.fillStyle = '#3d7482'; g.fillRect(0, 340, w, 175);
          g.strokeStyle = '#d4e8ec'; g.lineWidth = 4;
          for (let y = 370; y < 495; y += 26) {
            g.beginPath(); g.moveTo(45, y); g.quadraticCurveTo(w * 0.5, y - 14, w - 45, y); g.stroke();
          }
        } else if (po.motif === 'torii') {
          g.fillStyle = po.sky;
          g.fillRect(105, 195, 302, 22); g.fillRect(135, 240, 242, 16);
          g.fillRect(160, 212, 24, 210); g.fillRect(328, 212, 24, 210);
          g.fillStyle = po.accent;
          for (let i = 0; i < 16; i++) {
            g.beginPath(); g.arc(60 + (i * 57) % 390, 170 + (i * 39) % 240, 11, 0, Math.PI * 2); g.fill();
          }
        } else if (po.motif === 'sale') {
          g.fillStyle = po.sky; g.fillRect(0, 0, w, 160);
          g.fillStyle = po.accent;
          g.beginPath(); g.arc(w * 0.5, 325, 110, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff8e8'; g.font = '700 68px serif'; g.textAlign = 'center';
          g.fillText('福引', w * 0.5, 348);
        } else {
          g.fillStyle = po.sky; g.fillRect(28, 165, w - 56, 120);
          g.fillStyle = '#f5f0e2'; g.fillRect(28, 305, w - 56, 195);
          g.strokeStyle = po.accent; g.lineWidth = 5; g.strokeRect(44, 320, w - 88, 165);
        }
        g.strokeStyle = po.accent; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
        g.textAlign = 'center';
        g.fillStyle = po.motif === 'firework' || po.motif === 'sale' ? '#fff8e6' : '#3a2d24';
        g.font = '700 58px "Hiragino Mincho ProN", serif';
        g.fillText(po.title, w * 0.5, 110);
        g.fillStyle = po.motif === 'firework' ? '#f4e4b8' : '#4a3d33';
        g.font = '600 26px "Yu Gothic", sans-serif';
        g.fillText(po.sub, w * 0.5, 552);
        g.font = '500 22px "Yu Gothic", sans-serif';
        g.fillText(po.foot, w * 0.5, 598);
        drawGrimeOverlay(g, w, h, makeRng(seed * 31 + (isWaste ? 7 : 1)), isWaste);
      });

      const posterGeo = new T.PlaneGeometry(0.76, 0.94, 12, 14);
      if (isWaste) {
        const pos = posterGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i), py = pos.getY(i);
          const cx = tiltDir > 0 ? px : -px;
          const distCorner = Math.max(0, (cx + 0.05) + (-py - 0.10));
          if (distCorner > 0.16) {
            const curl = Math.pow(distCorner - 0.16, 1.55);
            pos.setZ(i, curl * 0.36);
            pos.setX(i, px - tiltDir * curl * 0.10);
            pos.setY(i, py + curl * 0.08);
          }
        }
        posterGeo.computeVertexNormals();
      }
      const posterMesh = new T.Mesh(
        posterGeo,
        new T.MeshStandardMaterial({ map: posterTex, side: T.DoubleSide, roughness: 0.72 })
      );
      posterMesh.position.set(0, 1.00, 0.010);
      panelPiv.add(posterMesh);

      const tacks = [[-0.35, 1.44], [0.35, 1.44], [-0.35, 0.56], [0.35, 0.56]];
      for (let i = 0; i < tacks.length; i++) {
        if (isWaste && ((tiltDir > 0 && i === 3) || (tiltDir < 0 && i === 2))) continue;
        makeCyl(panelPiv, brassMat, [tacks[i][0], tacks[i][1], 0.008], [tacks[i][0], tacks[i][1], 0.018], 0.012, 0.012, 10, false);
      }

      // 精确碰撞体：boardPiv 局部 y=0..1.64；eaveG 局部直接绑定随歪檐倾斜
      cols.push(
        { id: 'kp_footL', kind: 'solid', shape: 'obb', box: [-0.54, -0.38, 0, 0.12, -0.09, 0.09] },
        { id: 'kp_footR', kind: 'solid', shape: 'obb', box: [ 0.38,  0.54, 0, 0.12, -0.09, 0.09] },
        { id: 'kp_board', kind: 'solid', shape: 'obb', box: [-0.52, 0.52, 0.0, 1.64, -0.06, 0.08], node: boardPiv },
        { id: 'kp_eave', kind: 'solid', shape: 'obb', box: [-0.60, 0.60, -0.06, 0.10, -0.22, 0.28], node: eaveG }
      );
    }

    // ========================================================================
    // 3. subwayPylon (ground) — 昭和地铁站出口双面灯箱案内立柱
    // ========================================================================
    else if (variant === 'subwayPylon') {
      const stations = [
        { name: 'ひかり坂駅', en: 'HIKARIZAKA STA.', code: 'H-04', exit: '南口 EXIT A1', lineCol: '#d9a426', lightHex: 0xfff0c8 },
        { name: '光坂川口駅', en: 'KAWAGUCHI STA.',  code: 'G-07', exit: '東口 EXIT B2', lineCol: '#2e7cb5', lightHex: 0xd8f0ff },
        { name: '旧市街駅',   en: 'KYUSHIGAI STA.',  code: 'M-12', exit: '西口 EXIT C1', lineCol: '#c43e32', lightHex: 0xffe4d8 },
        { name: '里山公園駅', en: 'SATOYAMA PARK',   code: 'S-02', exit: '北口 EXIT D3', lineCol: '#328258', lightHex: 0xdcf8e8 },
      ];
      const st = stations[themeIdx];
      const darkGranite = HKP.makeWeatheredMat(isWaste ? 0x4b4a46 : 0x5c5e60, { seed: seed + 14, weathering: wMat, style: 'stone' });
      const darkBodyMat = HKP.makeWeatheredMat(isWaste ? 0x3b3835 : 0x2a3138, { seed: seed + 15, weathering: wMat, style: 'metal' });

      // 阶梯式深花岗岩底座（y = 0..0.14）
      makeRoundedPanel(frameG, darkGranite, 0, 0.07, 0, 0.72, 0.14, 0.44, 0.03, 0.008);
      const _spRubbleCols = [];
      if (isWaste) {
        for (let i = 0; i < 3; i++) {
          const r = new T.Mesh(new T.DodecahedronGeometry(0.032 + rn() * 0.016, 0), darkGranite);
          r.scale.set(1.2, 0.55, 0.9);
          r.position.set(tiltDir * (0.34 + i * 0.08), 0.024, 0.18 + (i % 2) * 0.08);
          r.castShadow = true; frameG.add(r);
          const rc = HKP.colliderFromNode(r, { id: `sp_rubble_${i}`, kind: 'solid', pad: 0.002 });
          if (rc) _spRubbleCols.push(rc);
        }
      }

      const pylonPiv = new T.Group();
      pylonPiv.position.set(0, 0.14, 0);
      if (isWaste) pylonPiv.rotation.z = tiltDir * 0.068;
      frameG.add(pylonPiv);

      // 主立柱两侧拉丝金属立翼 + 中央暗色箱体（pylonPiv 局部 y = 0..2.45）
      makeBox(pylonPiv, darkBodyMat, 0, 1.18, 0, 0.50, 2.36, 0.18, true, true);
      for (const sx of [-0.275, 0.275]) {
        makeRoundedPanel(pylonPiv, steelMat, sx, 1.20, 0, 0.055, 2.40, 0.22, 0.015, 0.004);
      }
      makeRoundedPanel(pylonPiv, darkBodyMat, 0, 2.41, 0, 0.64, 0.07, 0.26, 0.018, 0.005);

      const railCurve = new T.CatmullRomCurve3([
        new T.Vector3(-0.34, 0.02, 0.18), new T.Vector3(-0.34, 0.48, 0.18),
        new T.Vector3( 0.34, 0.48, 0.18), new T.Vector3( 0.34, 0.02, 0.18),
      ]);
      const railMesh = new T.Mesh(new T.TubeGeometry(railCurve, 24, 0.014, 8, false), steelMat);
      if (isWaste) railMesh.rotation.x = 0.12;
      pylonPiv.add(railMesh);

      const panelPiv = new T.Group();
      panelPiv.position.copy(pylonPiv.position);
      panelPiv.rotation.copy(pylonPiv.rotation);
      panelG.add(panelPiv);

      const pylonTex = makeSignTex(`rs_subway_${themeIdx}_${stateTag}_${seed % 7}`, 512, 1024, (g, w, h) => {
        g.fillStyle = '#f2efe6'; g.fillRect(0, 0, w, h);
        g.fillStyle = st.lineCol; g.fillRect(0, 0, w, 250);
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w * 0.5, 118, 76, 0, Math.PI * 2); g.fill();
        g.strokeStyle = st.lineCol; g.lineWidth = 14; g.stroke();
        g.fillStyle = '#1f262c'; g.textAlign = 'center';
        g.font = '800 54px "Helvetica Neue", Arial, sans-serif';
        g.fillText(st.code, w * 0.5, 138);
        g.fillStyle = '#1e242a';
        g.font = '800 64px "Yu Gothic", "Meiryo", sans-serif';
        g.fillText(st.name, w * 0.5, 355);
        g.font = '600 32px Arial, sans-serif'; g.fillStyle = '#4f5a63';
        g.fillText(st.en, w * 0.5, 412);
        g.fillStyle = '#232a30'; g.fillRect(42, 470, w - 84, 110);
        g.fillStyle = '#f5d466'; g.font = '700 44px "Yu Gothic", sans-serif';
        g.fillText(st.exit, w * 0.5, 540);
        g.fillStyle = st.lineCol;
        g.beginPath(); g.moveTo(w * 0.5, 650); g.lineTo(w * 0.5 + 68, 725); g.lineTo(w * 0.5 + 26, 725);
        g.lineTo(w * 0.5 + 26, 820); g.lineTo(w * 0.5 - 26, 820); g.lineTo(w * 0.5 - 26, 725);
        g.lineTo(w * 0.5 - 68, 725); g.closePath(); g.fill();
        g.fillStyle = '#3c454d'; g.font = '600 30px "Yu Gothic", sans-serif';
        g.fillText('地下鉄入口  SUBWAY', w * 0.5, 920);
        drawGrimeOverlay(g, w, h, makeRng(seed * 41 + (isWaste ? 7 : 1)), isWaste);
      });

      const boxMat = new T.MeshStandardMaterial({
        map: pylonTex,
        emissiveMap: pylonTex,
        emissive: new T.Color(0xffffff),
        emissiveIntensity: 0.0,
        roughness: 0.35,
      });
      glowTargets.push({ mat: boxMat, maxInt: isWaste ? 0.42 : 0.85, flicker: isWaste });

      for (const side of [1, -1]) {
        const face = new T.Mesh(new T.PlaneGeometry(0.46, 1.56), boxMat);
        face.position.set(0, 1.56, side * 0.094);
        if (side < 0) face.rotation.y = Math.PI;
        panelPiv.add(face);
        // 双面灯箱真实定向向外补光（decay = 2.0）
        const sl = attachSignSpotLight(pylonPiv, st.lightHex, [0, 1.60, side * 0.14], [0, 1.15, side * 1.4], 3.5, Math.PI * 0.44, isWaste ? 1.8 : 3.2);
        lightTargets.push({ light: sl.light, maxIntensity: sl.maxIntensity, flicker: isWaste });
      }

      if (isWaste) {
        // 废土态：正面灯箱局部破裂槽 + 露出内部两根日光灯管与电弧点
        makeBox(panelPiv, new T.MeshBasicMaterial({ color: 0x16191c }), 0.04, 1.88, 0.082, 0.34, 0.44, 0.036, false, false);
        const tubeMat = new T.MeshStandardMaterial({ color: 0xdde8ec, emissive: new T.Color(0xcceeff), emissiveIntensity: 0.0 });
        glowTargets.push({ mat: tubeMat, maxInt: 1.35, flicker: true });
        makeCyl(panelPiv, tubeMat, [-0.04, 1.69, 0.088], [-0.04, 2.07, 0.088], 0.011, 0.011, 8, false);
        makeCyl(panelPiv, new T.MeshStandardMaterial({ color: 0x5c6064 }), [0.09, 1.72, 0.092], [0.16, 2.04, 0.115], 0.011, 0.011, 8, false);
        if (typeof HKP.createSparkFx === 'function') {
          sparkFx = HKP.createSparkFx(panelPiv, 0.11, 1.98, 0.11);
          sparkLight = HKProps.createManagedPointLight(0x9be2ff, 0, 1.5, 2.0);
          sparkLight.position.set(0.11, 1.98, 0.15);
          panelPiv.add(sparkLight);
        }
      }

      // 精确碰撞体：pylonPiv 局部 y = 0..2.45（修正旧版世界坐标偏移 +0.14m 问题）
      const _pylonCol = HKP.colliderFromNode(pylonPiv, { id: 'sp_monolith', kind: 'solid', pad: 0.003 });
      cols.push(
        { id: 'sp_plinth', kind: 'solid', shape: 'obb', box: [-0.36, 0.36, 0, 0.14, -0.23, 0.23] },
        ..._spRubbleCols,
        ...(_pylonCol ? [_pylonCol] : [
          { id: 'sp_monolith', kind: 'solid', shape: 'obb', box: [-0.32, 0.32, 0.0, 2.45, -0.14, 0.14], node: pylonPiv },
          { id: 'sp_rail', kind: 'solid', shape: 'obb', box: [-0.36, 0.36, 0.02, 0.50, 0.15, 0.22], node: railMesh },
        ])
      );
    }

    // ========================================================================
    // 4. busStop (ground) — 昭和圆盘公交站牌与可开合时刻表柜
    //    修复：
    //      A. 主立杆止于圆盘底部抱箍套环（y=1.60），绝不穿透圆盘正面文字！黄铜顶球置于圆盘外圈顶端！
    //      B. 时刻表箱做真凹槽结构，废土态泛黄时刻表严格在背板前方 +Z 内卷边，绝不斜穿背板！
    //      C. 圆盘碰撞体直接绑定 discG，废土扭转时碰撞体同步旋转！
    // ========================================================================
    else if (variant === 'busStop') {
      const stops = [
        { stop: '光坂町役場前', en: 'TOWN HALL', route: '光01・光05', col: '#2b5f8f', poleCol: 0x355f88 },
        { stop: 'ひかり坂駅前', en: 'HIKARIZAKA', route: '光02・急12', col: '#b83c32', poleCol: 0x9c3b32 },
        { stop: '川沿い商店街', en: 'RIVER STREET', route: '循03・川06', col: '#2f6d52', poleCol: 0x32664e },
        { stop: '里山神社入口', en: 'SHRINE GATE', route: '山08・里11', col: '#c96f28', poleCol: 0xa65c26 },
      ];
      const bs = stops[themeIdx];
      const poleMat = HKP.makeWeatheredMat(isWaste ? 0x624432 : bs.poleCol, { seed: seed + 16, weathering: wMat, style: 'metal' });

      // 重型八角铸混凝土底座（y = 0..0.15）
      makeCyl(frameG, stoneMat, [0, 0, 0], [0, 0.13, 0], 0.22, 0.25, 8);
      makeCyl(frameG, ironMat, [0, 0.13, 0], [0, 0.19, 0], 0.052, 0.068, 12);

      const polePiv = new T.Group();
      polePiv.position.set(0, 0.15, 0);
      if (isWaste) polePiv.rotation.z = tiltDir * 0.125;
      frameG.add(polePiv);

      // 主立杆严格止于圆盘底部（y = 0..1.60），顶端带铸铁法兰抱箍连接圆盘底缘（零穿盘！）
      makeCyl(polePiv, poleMat, [0, 0, 0], [0, 1.59, 0], 0.025, 0.028, 14);
      makeCyl(polePiv, steelMat, [0, 1.56, 0], [0, 1.615, 0], 0.036, 0.038, 12);

      // 顶部厚边双面圆形站牌盘（中心 y = 1.855，外环半径 0.242+0.016 = 0.258 -> 底缘 y = 1.597 严丝合缝坐落在套环上！）
      const discG = new T.Group();
      discG.position.set(0, 1.855, 0);
      if (isWaste) { discG.rotation.y = tiltDir * 0.26; discG.rotation.z = -tiltDir * 0.10; }
      const rimTorus = new T.Mesh(new T.TorusGeometry(0.242, 0.016, 10, 32), steelMat);
      discG.add(rimTorus);
      const discCore = new T.Mesh(new T.CylinderGeometry(0.238, 0.238, 0.024, 32), poleMat);
      discCore.rotation.x = Math.PI * 0.5; discG.add(discCore);
      // 黄铜顶球柱帽安装在圆盘正顶部外框上（local y = +0.258..+0.305，零遮挡牌面！）
      makeCyl(discG, steelMat, [0, 0.250, 0], [0, 0.275, 0], 0.016, 0.022, 10);
      const finial = new T.Mesh(new T.SphereGeometry(0.032, 12, 10), brassMat);
      finial.position.set(0, 0.298, 0);
      discG.add(finial);
      polePiv.add(discG);

      const panelPiv = new T.Group();
      panelPiv.position.copy(polePiv.position);
      panelPiv.rotation.copy(polePiv.rotation);
      panelG.add(panelPiv);

      const discTex = makeSignTex(`rs_busdisc_${themeIdx}_${stateTag}_${seed % 7}`, 512, 512, (g, w, h) => {
        g.fillStyle = '#f5f0e2'; g.fillRect(0, 0, w, h);
        g.fillStyle = bs.col;
        g.fillRect(0, 0, w, 155);
        g.fillRect(0, h - 130, w, 130);
        g.strokeStyle = '#ffffff'; g.lineWidth = 6;
        g.beginPath(); g.arc(w * 0.5, h * 0.5, 232, 0, Math.PI * 2); g.stroke();
        g.textAlign = 'center';
        g.fillStyle = '#ffffff'; g.font = '800 54px "Yu Gothic", sans-serif';
        g.fillText('光坂バス', w * 0.5, 108);
        g.fillStyle = '#1f2428'; g.font = '800 56px "Yu Gothic", sans-serif';
        g.fillText(bs.stop, w * 0.5, 266);
        g.font = '600 28px Arial, sans-serif'; g.fillStyle = '#555d64';
        g.fillText(bs.en, w * 0.5, 324);
        g.fillStyle = '#fff8dc'; g.font = '700 40px "Yu Gothic", sans-serif';
        g.fillText(bs.route, w * 0.5, 442);
        drawGrimeOverlay(g, w, h, makeRng(seed * 53 + (isWaste ? 7 : 1)), isWaste);
      });
      const discFaceMat = new T.MeshStandardMaterial({ map: discTex, roughness: 0.42 });
      const discPanelHolder = new T.Group();
      discPanelHolder.position.copy(discG.position);
      discPanelHolder.rotation.copy(discG.rotation);
      for (const s of [1, -1]) {
        const f = new T.Mesh(new T.CircleGeometry(0.232, 32), discFaceMat);
        f.position.z = s * 0.015;
        if (s < 0) f.rotation.y = Math.PI;
        discPanelHolder.add(f);
      }
      panelPiv.add(discPanelHolder);

      // 中段铝合金带凹槽玻璃时刻表箱（双 U 形抱箍夹在立杆上）
      const caseY = 1.16;
      for (const cy2 of [caseY - 0.16, caseY + 0.16]) {
        const clamp = new T.Mesh(new T.TorusGeometry(0.032, 0.006, 8, 16), steelMat);
        clamp.rotation.x = Math.PI * 0.5; clamp.position.set(0, cy2, 0);
        polePiv.add(clamp);
        makeBox(polePiv, steelMat, 0, cy2, 0.025, 0.04, 0.02, 0.04, false, false);
      }
      // 凹槽箱体：背板 z=0.042..0.064（前表面严格在 z=0.064），四周侧边框延展至 z=0.096
      makeBox(polePiv, steelMat, 0, caseY, 0.053, 0.38, 0.46, 0.022, true, true);
      makeBox(polePiv, steelMat, 0, caseY + 0.222, 0.080, 0.38, 0.018, 0.034, true, false);
      makeBox(polePiv, steelMat, 0, caseY - 0.222, 0.080, 0.38, 0.018, 0.034, true, false);
      makeBox(polePiv, steelMat, -0.181, caseY, 0.080, 0.018, 0.43, 0.034, true, false);
      makeBox(polePiv, steelMat,  0.181, caseY, 0.080, 0.018, 0.43, 0.034, true, false);

      const ttTex = makeSignTex(`rs_bustt_${themeIdx}_${stateTag}_${seed % 7}`, 256, 320, (g, w, h) => {
        g.fillStyle = '#f8f4e6'; g.fillRect(0, 0, w, h);
        g.fillStyle = bs.col; g.fillRect(0, 0, w, 52);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 28px "Yu Gothic", sans-serif';
        g.fillText('時 刻 表', w * 0.5, 36);
        g.strokeStyle = '#9aa0a4'; g.lineWidth = 1.5;
        for (let r = 0; r < 9; r++) {
          const yy = 68 + r * 26;
          g.beginPath(); g.moveTo(14, yy); g.lineTo(w - 14, yy); g.stroke();
          g.fillStyle = '#2a3034'; g.textAlign = 'left'; g.font = '700 16px monospace';
          g.fillText(`${7 + r} |  05  22  40  55`, 20, yy + 18);
        }
        drawGrimeOverlay(g, w, h, makeRng(seed * 61 + (isWaste ? 7 : 1)), isWaste);
      });

      // 时刻表纸张严格位于背板前表面（z=0.064）前方 +8mm（z=0.072），废土态仅绕 Z 轴微歪 + 下角向 +Z 前卷（绝对零穿背板！）
      const ttGeo = new T.PlaneGeometry(0.31, 0.39, 8, 10);
      if (isWaste) {
        const pos = ttGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i), py = pos.getY(i);
          const distCorner = Math.max(0, (-px + 0.03) + (-py - 0.02));
          if (distCorner > 0.08) {
            const curl = Math.pow(distCorner - 0.08, 1.45);
            pos.setZ(i, Math.min(0.055, curl * 0.38)); // 严格向 +Z 朝前卷起
            pos.setX(i, px + curl * 0.04);
            pos.setY(i, py + curl * 0.04);
          }
        }
        ttGeo.computeVertexNormals();
      }
      const ttMesh = new T.Mesh(ttGeo, new T.MeshStandardMaterial({ map: ttTex, side: T.DoubleSide, roughness: 0.7 }));
      ttMesh.position.set(0, caseY, 0.072);
      if (isWaste) {
        ttMesh.rotation.set(0, 0, -0.055); // 纯 Z 轴微斜，平行背板零穿插
      }
      panelPiv.add(ttMesh);

      // 透明玻璃门框（废土态绕左铰链敞开 40°）
      const doorPiv = new T.Group();
      doorPiv.position.set(-0.18, caseY, 0.098);
      if (isWaste) doorPiv.rotation.y = -0.70;
      const glassPane = new T.Mesh(new T.PlaneGeometry(0.34, 0.42), HKP.makeToonMat({ color: 0xdff2f8, transparent: true, opacity: isWaste ? 0.24 : 0.34, side: T.DoubleSide }));
      glassPane.position.set(0.18, 0, 0);
      doorPiv.add(glassPane);
      makeBox(doorPiv, steelMat, 0.18,  0.215, 0, 0.36, 0.014, 0.014, false, false);
      makeBox(doorPiv, steelMat, 0.18, -0.215, 0, 0.36, 0.014, 0.014, false, false);
      makeBox(doorPiv, steelMat, 0.005, 0, 0, 0.014, 0.44, 0.014, false, false);
      makeBox(doorPiv, steelMat, 0.355, 0, 0, 0.014, 0.44, 0.014, false, false);
      polePiv.add(doorPiv);

      // 精确碰撞体：杆、扭盘（绑定 discG）、时刻表箱均精确同步
      const _bsDoorCol = HKP.colliderFromNode(doorPiv, { id: 'bs_door', kind: 'solid', pad: 0.002 });
      cols.push(
        HKP.colliderCylinder('bs_base', [0, 0, 0], [0, 0.15, 0], 0.25),
        HKP.colliderCapsule('bs_pole', [0, 0, 0], [0, 1.60, 0], 0.036, { node: polePiv }),
        HKP.colliderCylinder('bs_disc', [0, 0, -0.024], [0, 0, 0.024], 0.262, { node: discG }),
        HKP.colliderSphere('bs_finial', [0, 0.298, 0], 0.035, { node: discG }),
        { id: 'bs_case', kind: 'solid', shape: 'obb', box: [-0.20, 0.20, caseY - 0.24, caseY + 0.24, 0.035, 0.115], node: polePiv },
        ...(_bsDoorCol ? [_bsDoorCol] : [])
      );
    }

    // ========================================================================
    // 5. cafeSign (wall, z >= 0) — 纯喫茶木构横匾与双鹅颈笠灯招牌
    //    修复：去除贴脸黑方块、碰撞体绑定 signPiv 同步倾斜、接入昼夜 SpotLight
    // ========================================================================
    else if (variant === 'cafeSign') {
      const cafes = [
        { title: '純喫茶 ひかり', sub: 'COFFEE & BOOKS · EST.1972', bg: '#e5d4ad', txt: '#462e20', border: '#7b5336', frameCol: 0x4f3424 },
        { title: '珈琲館 琥珀',   sub: 'HAND DRIP ROASTERY',        bg: '#4e2226', txt: '#f2d9a4', border: '#c99c52', frameCol: 0x3b231d },
        { title: '古書 ほたる堂', sub: 'USED BOOKS & PRINTS',       bg: '#efe7d2', txt: '#2d3b32', border: '#4f6858', frameCol: 0x524234 },
        { title: '洋菓子 めるへん', sub: 'CAKE & PUDDING PARLOR',   bg: '#2c4a3e', txt: '#f4e6c6', border: '#d9b56c', frameCol: 0x3e2d22 },
      ];
      const cf = cafes[themeIdx];
      const fMat = HKP.makeWeatheredMat(isWaste ? 0x4b382a : cf.frameCol, { seed: seed + 18, weathering: wMat, style: 'wood' });

      makeBox(frameG, ironMat, -0.82, 0.42, 0.010, 0.06, 0.46, 0.020, false, false);
      makeBox(frameG, ironMat,  0.82, 0.42, 0.010, 0.06, 0.46, 0.020, false, false);

      const signPiv = new T.Group();
      signPiv.position.set(-0.82, 0.42, 0.02);
      if (isWaste) signPiv.rotation.z = -0.078;
      frameG.add(signPiv);

      const cx = 0.82;
      makeRoundedPanel(signPiv, fMat, cx, 0, 0.065, 2.22, 0.58, 0.13, 0.024, 0.008);
      makeBox(signPiv, fMat, cx, 0.305, 0.085, 2.30, 0.042, 0.17, true, true);
      makeBox(signPiv, brassMat, cx, 0.328, 0.090, 2.32, 0.012, 0.18, false, false);
      // 4 枚角部黄铜铆片（废土态右下角缺失 1 枚，且底部木压条一端翘松，取代廉价黑盒）
      for (const [idx, [rx, ry]] of [[-1.04, 0.22], [1.04, 0.22], [-1.04, -0.22], [1.04, -0.22]].entries()) {
        if (isWaste && idx === 3) continue;
        makeBox(signPiv, brassMat, cx + rx, ry, 0.132, 0.042, 0.042, 0.008, false, false);
      }
      if (isWaste) {
        const looseTrim = makeBox(signPiv, woodDarkMat, cx + 0.62, -0.285, 0.135, 0.72, 0.028, 0.022, true, true);
        looseTrim.rotation.z = -0.09;
      }

      const panelPiv = new T.Group();
      panelPiv.position.copy(signPiv.position);
      panelPiv.rotation.copy(signPiv.rotation);
      panelG.add(panelPiv);

      const cfTex = makeSignTex(`rs_cafe_${themeIdx}_${stateTag}_${seed % 7}`, 1024, 256, (g, w, h) => {
        g.fillStyle = cf.bg; g.fillRect(0, 0, w, h);
        g.strokeStyle = cf.border; g.lineWidth = 7; g.strokeRect(16, 16, w - 32, h - 32);
        g.lineWidth = 2.5; g.strokeRect(28, 28, w - 56, h - 56);
        g.textAlign = 'center'; g.fillStyle = cf.txt;
        g.font = '700 84px "Hiragino Mincho ProN", "Yu Mincho", serif';
        g.fillText(cf.title, w * 0.5, 134);
        g.font = '600 30px "Helvetica Neue", Arial, sans-serif';
        g.fillText(cf.sub, w * 0.5, 198);
        drawGrimeOverlay(g, w, h, makeRng(seed * 67 + (isWaste ? 7 : 1)), isWaste);
      });
      const cfMesh = new T.Mesh(new T.PlaneGeometry(2.04, 0.45), new T.MeshStandardMaterial({ map: cfTex, roughness: 0.58 }));
      cfMesh.position.set(cx, 0, 0.134);
      panelPiv.add(cfMesh);

      // 顶部两盏鹅颈搪瓷笠灯 + 真实定向 SpotLight
      for (const lx of [-0.56, 0.56]) {
        const broken = isWaste && lx > 0;
        const bMat = new T.MeshStandardMaterial({
          color: 0xfff0c4, emissive: new T.Color(0xffc966), emissiveIntensity: 0.0,
        });
        const lamp = makeGooseneckLamp(signPiv, ironMat, shadeMat, bMat, cx + lx, 0.30, 0.14, broken, false);
        if (!broken) {
          glowTargets.push({ mat: bMat, maxInt: 1.65, flicker: isWaste });
          const sl = attachSignSpotLight(signPiv, 0xffd282, lamp.lightPos, lamp.targetPos, 3.2, Math.PI * 0.40, isWaste ? 2.8 : 3.8);
          sl.light.userData = Object.assign(sl.light.userData || {}, { lightPriority: 2, __hkFastFlicker: isWaste });
          lightTargets.push({ light: sl.light, maxIntensity: sl.maxIntensity, flicker: isWaste });
        } else if (typeof HKP.createSparkFx === 'function') {
          sparkFx = HKP.createSparkFx(signPiv, cx + lx + 0.045, 0.30 + 0.035, 0.28);
          sparkLight = HKProps.createManagedPointLight(0x9be2ff, 0, 1.5, 2.0);
          sparkLight.position.set(cx + lx + 0.045, 0.30 + 0.035, 0.29);
          signPiv.add(sparkLight);
        }
      }

      // 精确碰撞体：直接绑定 signPiv，按真实几何自动贴合（含鹅颈笠灯，废土下垂完全同步！）
      const _csCol = HKP.colliderFromNode(signPiv, { id: 'cs_body', kind: 'solid', pad: 0.003 });
      cols.push(_csCol || { id: 'cs_body', kind: 'solid', shape: 'obb', box: [cx - 1.16, cx + 1.16, -0.30, 0.35, 0.0, 0.32], node: signPiv });
    }

    // ========================================================================
    // 6. storefront (wall, z >= 0) — 昭和商店街波纹檐门头看板
    //    修复：
    //      A. 抬高斜波纹铁皮小庇（y=0.39）并改用檐下低弧外灯（maxY=0.301 < hood underside 0.317），
    //         正常态与废土悬垂电线 100% 位于铁皮檐下方，彻底杜绝灯管/电线穿檐！
    //      B. 删除贴在「青」印章上的廉价黑方盒，改为松脱翘起的木框压条 + 画布真实剥漆裂纹！
    //      C. 碰撞体拆分为 sf_body（绑 sfPiv）+ sf_hood（绑 hood），废土倾斜与歪檐双同步！
    // ========================================================================
    else {
      const shops = [
        { title: 'みずき商店', sub: '飲料・タバコ・日用品', stamp: '水', bg: '#d4c398', txt: '#2e4e40', accent: '#b83c32', roofCol: 0x3b5c4d },
        { title: '光坂青果店', sub: '新鮮野菜・季節の果物', stamp: '青', bg: '#2f6346', txt: '#f6f0dc', accent: '#e0a93a', roofCol: 0x456054 },
        { title: '高田精肉店', sub: '特選牛肉・手作りコロッケ', stamp: '肉', bg: '#f4ebda', txt: '#a82c24', accent: '#2c363e', roofCol: 0x6b3a30 },
        { title: '大黒屋 酒店', sub: '地酒・焼酎・冷たいビール', stamp: '酒', bg: '#22344d', txt: '#f0d48a', accent: '#c94836', roofCol: 0x374656 },
      ];
      const sh = shops[themeIdx];
      const tinHoodMat = HKP.makeWeatheredMat(isWaste ? 0x5c4738 : sh.roofCol, { seed: seed + 20, weathering: wMat, style: 'metal', doubleSide: true });

      makeBox(frameG, ironMat, -0.92, 0.42, 0.010, 0.06, 0.48, 0.020, false, false);
      makeBox(frameG, ironMat,  0.92, 0.42, 0.010, 0.06, 0.48, 0.020, false, false);

      const sfPiv = new T.Group();
      sfPiv.position.set(0.92, 0.42, 0.02);
      if (isWaste) sfPiv.rotation.z = 0.068;
      frameG.add(sfPiv);

      const cx = -0.92;
      // 厚实木构看板盒（宽 2.38m × 高 0.60m × 厚 0.14m，顶部 y = +0.30）
      makeRoundedPanel(sfPiv, woodWarmMat, cx, 0, 0.070, 2.38, 0.60, 0.14, 0.020, 0.007);
      // 两侧木质承托牛腿（严格贴合波纹铁皮小庇底面，双端实体承托零悬空、零穿出！）
      for (const bx of [-1.14, 1.14]) {
        const corbelTop = isWaste ? (bx < 0 ? 0.356 : 0.332) : 0.346;
        const corbelH = 0.11;
        makeBox(sfPiv, woodDarkMat, cx + bx, corbelTop - corbelH * 0.5, 0.155, 0.055, corbelH, 0.21, true, true);
      }
      // 顶部斜出波纹铁皮防雨小庇（紧坐双牛腿顶端 y = 0.355，废土态微斜 0.011rad 保持双侧承托！）
      const hood = makeBox(sfPiv, tinHoodMat, cx, 0.355, 0.195, 2.48, 0.024, 0.33, true, true);
      hood.rotation.x = 0.20;
      if (isWaste) hood.rotation.z = -0.011;

      // 废土态：左侧木框底边压条松脱翘裂（取代遮挡文字的廉价黑方块）
      if (isWaste) {
        const splitTrim = makeBox(sfPiv, woodDarkMat, cx - 0.72, -0.292, 0.142, 0.76, 0.028, 0.022, true, true);
        splitTrim.rotation.z = 0.075;
      }

      const panelPiv = new T.Group();
      panelPiv.position.copy(sfPiv.position);
      panelPiv.rotation.copy(sfPiv.rotation);
      panelG.add(panelPiv);

      const sfTex = makeSignTex(`rs_shop_${themeIdx}_${stateTag}_${seed % 7}`, 1024, 256, (g, w, h) => {
        g.fillStyle = sh.bg; g.fillRect(0, 0, w, h);
        g.strokeStyle = sh.accent; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
        g.fillStyle = sh.accent;
        g.beginPath(); g.arc(120, h * 0.5, 64, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fff8e8'; g.lineWidth = 4; g.stroke();
        g.fillStyle = '#fff8e8'; g.textAlign = 'center'; g.font = '700 66px serif';
        g.fillText(sh.stamp, 120, h * 0.5 + 24);
        g.fillStyle = sh.txt; g.textAlign = 'center';
        g.font = '800 88px "Yu Gothic", "Meiryo", sans-serif';
        g.fillText(sh.title, w * 0.5 + 48, 134);
        g.font = '600 34px "Yu Gothic", sans-serif';
        g.fillText(sh.sub, w * 0.5 + 48, 200);
        drawGrimeOverlay(g, w, h, makeRng(seed * 79 + (isWaste ? 7 : 1)), isWaste);
      });
      const sfMesh = new T.Mesh(new T.PlaneGeometry(2.22, 0.48), new T.MeshStandardMaterial({ map: sfTex, roughness: 0.62 }));
      sfMesh.position.set(cx, 0, 0.144);
      panelPiv.add(sfMesh);

      // 两盏檐下低弧鹅颈外灯（安装于 y = 0.258, z = 0.14，严格低于铁皮小庇底面，零穿檐且不遮店名！）
      for (const lx of [-0.76, 0.66]) {
        const broken = isWaste && lx < 0;
        const bMat = new T.MeshStandardMaterial({
          color: 0xfff2cc, emissive: new T.Color(0xffcc66), emissiveIntensity: 0.0,
        });
        const lamp = makeGooseneckLamp(sfPiv, ironMat, shadeMat, bMat, cx + lx, 0.255, 0.14, broken, true);
        if (!broken) {
          glowTargets.push({ mat: bMat, maxInt: 1.6, flicker: isWaste });
          const sl = attachSignSpotLight(sfPiv, 0xffd282, lamp.lightPos, lamp.targetPos, 3.2, Math.PI * 0.40, isWaste ? 2.2 : 3.8);
          lightTargets.push({ light: sl.light, maxIntensity: sl.maxIntensity, flicker: isWaste });
        } else if (typeof HKP.createSparkFx === 'function') {
          sparkFx = HKP.createSparkFx(sfPiv, cx + lx + 0.035, 0.255 - 0.016, 0.27);
          sparkLight = HKProps.createManagedPointLight(0x9be2ff, 0, 1.5, 2.0);
          sparkLight.position.set(cx + lx + 0.035, 0.255 - 0.016, 0.28);
          sfPiv.add(sparkLight);
        }
      }

      // 精确碰撞体：看板本体+鹅颈灯绑 sfPiv + 防雨铁皮小庇绑 hood，双同步！
      const _sfBodyCol = HKP.colliderFromNode(sfPiv, { id: 'sf_body', kind: 'solid', pad: 0.003 });
      const _sfHoodCol = HKP.colliderFromNode(hood, { id: 'sf_hood', kind: 'solid', pad: 0.003 });
      cols.push(
        _sfBodyCol || { id: 'sf_body', kind: 'solid', shape: 'obb', box: [cx - 1.20, cx + 1.20, -0.31, 0.31, 0.0, 0.20], node: sfPiv },
        _sfHoodCol || { id: 'sf_hood', kind: 'solid', shape: 'obb', box: [-1.25, 1.25, -0.03, 0.03, -0.20, 0.20], node: hood }
      );
    }

    // ========================================================================
    // 统一昼夜灯光联动 + 真实 SpotLight + 废土短路火花交互（attachElectronicFX）
    //   - 日常态 (!isWaste)：默认 auto 同步 window.HKWeatherUniforms.uNightMix
    //       昼 (0.0) 熄灭 · 昏 (0.55) 暖光初亮 · 夜 (1.0) 全功率点亮；点击可手动强制开/关
    //   - 废土态 (isWaste)：严格遵守「废土态默认断电熄灯」；点击触发电弧火花 + 残灯闪烁
    // ========================================================================
    if ((glowTargets.length > 0 || lightTargets.length > 0) && typeof HKP.attachElectronicFX === 'function') {
      const fxState = {
        mode: isWaste ? 'off' : 'auto', // 'auto' | 'on' | 'off' | 'burst'
        t: 0,
        curPower: 0,
        sparkTimer: 0,
        burstTimer: 0,
        lastAmbientSparkCycle: -1,
      };
      HKP.attachElectronicFX(root, {
        id: `retroSignboard_${variant}`,
        label: '昭和招牌昼夜照明 / 霓虹开关',
        quickButtons: [{ label: isWaste ? '⚡ 触发残电闪烁后熄灭' : '💡 切换照明（自动/常亮/关）', tag: 'toggle_light' }],
        initialState: isWaste ? 'idle' : 'auto',
        initialStatus: ambientFlicker ? '损坏残电态（夜晚偶发接触不良微闪，点击触发短促电弧）' : (isWaste ? '损坏断电状态（点击触发短促闪烁后熄灭）' : '随昼/昏/夜自动感应照明'),
        onTrigger(api) {
          if (isWaste) {
            fxState.mode = 'burst';
            fxState.burstTimer = 1.65;
            fxState.sparkTimer = 0.45;
            if (sparkFx && typeof sparkFx.burst === 'function') sparkFx.burst(1.1);
            api.state = 'flicker';
            api.audioHint = 'electric_buzz';
            api.statusText = '损坏霓虹残电抽搐闪烁中…即将熄灭';
          } else {
            if (fxState.mode === 'auto') {
              fxState.mode = 'on';
              api.state = 'on';
              api.audioHint = 'switch_click';
              api.statusText = '手动常亮（无视昼夜）';
            } else if (fxState.mode === 'on') {
              fxState.mode = 'off';
              api.state = 'idle';
              api.audioHint = 'lamp_switch_off';
              api.statusText = '手动关灯';
            } else {
              fxState.mode = 'auto';
              api.state = 'auto';
              api.audioHint = 'switch_click';
              api.statusText = '恢复随昼/昏/夜自动感应照明';
            }
          }
        },
        onReset() {
          fxState.mode = isWaste ? 'off' : 'auto';
          fxState.curPower = 0;
          fxState.sparkTimer = 0;
          fxState.burstTimer = 0;
          fxState.lastAmbientSparkCycle = -1;
          for (const g of glowTargets) g.mat.emissiveIntensity = 0;
          for (const l of lightTargets) l.light.intensity = 0;
          if (sparkLight) sparkLight.intensity = 0;
          if (sparkFx && sparkFx.group) sparkFx.group.visible = false;
        },
        onUpdate(dt, api) {
          const step = Math.min(dt || 0.016, 0.05);
          fxState.t += step;
          const uNight = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
            ? Number(window.HKWeatherUniforms.uNightMix.value) || 0
            : 0;

          let targetPower = 0;
          let burstWave = 1.0;
          if (fxState.mode === 'burst') {
            fxState.burstTimer = Math.max(0, fxState.burstTimer - step);
            if (fxState.burstTimer <= 0) {
              fxState.mode = 'off';
              fxState.curPower = 0;
              targetPower = 0;
              if (api) {
                api.state = 'idle';
                api.statusText = '损坏霓虹闪烁后熄灭（再次点击可重测）';
              }
            } else {
              const u = fxState.burstTimer / 1.65;
              // 短促不规则抽搐闪烁并逐渐衰减至熄灭
              const sputter = (Math.sin(fxState.t * 38) * Math.sin(fxState.t * 17)) > -0.15 ? 1.0 : 0.14;
              burstWave = sputter * Math.min(1.0, u * 1.45);
              targetPower = 1.0;
              fxState.curPower = burstWave;
            }
          } else if (fxState.mode === 'on') {
            targetPower = 1.0;
            fxState.curPower += (targetPower - fxState.curPower) * Math.min(1, step * 10);
          } else if (fxState.mode === 'auto') {
            // 昼 (0.0) -> 0；昏 (0.55) -> 0.62；夜 (1.0) -> 1.0
            targetPower = uNight > 0.05 ? Math.min(1.0, 0.15 + uNight * 0.85) : 0.0;
            fxState.curPower += (targetPower - fxState.curPower) * Math.min(1, step * 10);
          } else if (ambientFlicker && uNight > 0.25) {
            // 废土受损招牌：微弱残电常亮底光（~30% 随时可读）+ 偶发接触不良抽搐变暗/猛闪 + 坏灯端蓝白小火花
            const cycleDur = 8.6;
            const cy = (fxState.t + (seed % 7) * 0.63) % cycleDur;
            const cycleIdx = Math.floor((fxState.t + (seed % 7) * 0.63) / cycleDur);
            const nightAmp = Math.min(1.0, (uNight - 0.25) / 0.55);
            if (cy > 1.15 && cy < 1.68) {
              // 接触不良短促掉电抽搐
              const sp1 = (Math.sin(fxState.t * 44.0) * Math.sin(fxState.t * 19.0)) > 0.05 ? 0.26 : 0.04;
              targetPower = sp1 * nightAmp;
            } else if (cy > 5.35 && cy < 6.22) {
              // 电压不稳猛闪 + 坏灯端蓝白电火花
              const sp2 = (Math.sin(fxState.t * 36.0) * Math.cos(fxState.t * 23.0)) > -0.12 ? 0.92 : 0.06;
              targetPower = sp2 * nightAmp;
              if (cy >= 5.38 && fxState.lastAmbientSparkCycle !== cycleIdx) {
                fxState.lastAmbientSparkCycle = cycleIdx;
                fxState.sparkTimer = 0.32;
                if (sparkFx && typeof sparkFx.burst === 'function') sparkFx.burst(0.68);
              }
            } else {
              // 昏黄残电底光（约 30%），保证夜晚招牌清晰可读
              targetPower = 0.30 * nightAmp;
            }
            fxState.curPower += (targetPower - fxState.curPower) * Math.min(1, step * 32);
            if (fxState.curPower < 0.004) fxState.curPower = 0;
          } else {
            targetPower = 0.0;
            fxState.curPower += (0 - fxState.curPower) * Math.min(1, step * 14);
            if (fxState.curPower < 0.005) fxState.curPower = 0;
          }

          const _fu = fxState.t % 7.8; const flkWave = fxState.mode === 'burst' ? 1.0 : ((_fu > 7.10 && _fu < 7.24) ? 0.34 : ((_fu > 7.35 && _fu < 7.48) ? 0.45 : 1.0));
          for (const g of glowTargets) {
            const p = g.flicker ? fxState.curPower * flkWave : fxState.curPower;
            g.mat.emissiveIntensity = g.maxInt * p;
          }
          for (const l of lightTargets) {
            const p = l.flicker ? fxState.curPower * flkWave : fxState.curPower;
            l.light.intensity = l.maxIntensity * p;
          }
          if (sparkFx && typeof sparkFx.update === 'function') {
            sparkFx.update(step);
          }
          if (sparkLight) {
            if (fxState.sparkTimer > 0) {
              fxState.sparkTimer = Math.max(0, fxState.sparkTimer - step);
              sparkLight.intensity = (fxState.sparkTimer / 0.45) * 2.2 * (Math.sin(fxState.t * 58) > 0 ? 1 : 0.35);
            } else {
              sparkLight.intensity = 0;
            }
          }
        },
      });
    }

    HKP.bindColliders(root, cols);
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = sparkFx && sparkFx.group ? [sparkFx.group] : [];
    if (variant !== 'cafeSign' && variant !== 'storefront') {
      HKP.snapToGround(root, 0);
    }
    return HKP.finalizeProp(root, { frame: frameG, panel: panelG }, 'street_municipal/retroSignboard', seed, weathering);
  }

  HKP.buildRetroSignboard = buildRetroSignboardHero;
  HKP.buildRetroSignboardHero = buildRetroSignboardHero;
})();

