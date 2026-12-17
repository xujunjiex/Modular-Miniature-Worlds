// ============================================================================
// [MERGED EXTENSION A] HKProps v3.2 兼容桥接与特效工具（零侵入只读内核）
// ============================================================================
(function installHKPropsV32Bridge() {
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  if (T && !window.THREE) window.THREE = T;
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function sampleCurvePoints(pts, segments = 10) {
    if (!Array.isArray(pts) || pts.length < 2) return pts || [];
    const vecs = pts.map(p => new T.Vector3(p[0], p[1], p[2]));
    const crv = new T.CatmullRomCurve3(vecs);
    const out = [];
    for (let i = 0; i <= segments; i++) {
      const p = crv.getPoint(i / segments);
      out.push([p.x, p.y, p.z]);
    }
    return out;
  }

  function bindColliders(root, list) {
    if (!root || !Array.isArray(list)) return;
    const out = [];
    let seq = 0;
    const mapKind = (c) => {
      if (c.kind) return c.kind;
      const t = c.tag || '';
      if (t === 'ladder') return 'climbable';
      if (t === 'door' || t === 'lid') return 'door';
      if (t === 'trigger') return 'trigger';
      return 'solid';
    };
    for (const c of list) {
      if (!c || typeof c !== 'object') continue;
      if (c.shape === 'obb' || c.shape === 'capsule' || c.shape === 'cylinder' || c.shape === 'sphere') {
        out.push(c);
        continue;
      }
      const id = c.id || `${c.tag || 'col'}_${seq++}`;
      const kind = mapKind(c);
      const node = c.node || c.bindTo || null;
      const opts = node ? { kind, node } : { kind };
      const _copyExtra = (entry) => {
        if (c.swingPendulumId) entry.swingPendulumId = c.swingPendulumId;
        if (c.isSwingSeat) entry.isSwingSeat = true;
        if (c.isSwingChain) entry.isSwingChain = true;
        return entry;
      };
      if (c.type === 'box' && Array.isArray(c.center) && Array.isArray(c.size)) {
        const entry = {
          id, kind, shape: 'obb',
          center: [+c.center[0], +c.center[1], +c.center[2]],
          size: [Math.max(0.012, +c.size[0]), Math.max(0.012, +c.size[1]), Math.max(0.012, +c.size[2])],
        };
        if (Array.isArray(c.rotation) && c.rotation.length >= 3) entry.rot = [+c.rotation[0], +c.rotation[1], +c.rotation[2]];
        else if (Array.isArray(c.rot) && c.rot.length >= 3) entry.rot = [+c.rot[0], +c.rot[1], +c.rot[2]];
        if (node) entry.node = node;
        out.push(_copyExtra(entry));
      } else if (c.type === 'capsule' && c.a && c.b) {
        out.push(_copyExtra(HKP.colliderCapsule(id, c.a, c.b, c.radius ?? 0.04, opts)));
      } else if (c.type === 'cylinder' && c.a && c.b) {
        out.push(_copyExtra(HKP.colliderCylinder(id, c.a, c.b, c.radius ?? 0.05, opts)));
      } else if (c.type === 'frustum' && c.a && c.b) {
        const rA = c.rA ?? c.radiusBottom ?? c.radius ?? 0.05;
        const rB = c.rB ?? c.radiusTop ?? c.radius ?? 0.05;
        out.push(HKP.colliderCylinder(id, c.a, c.b, Math.max(rA, rB), {
          ...opts, radiusBottom: rA, radiusTop: rB,
        }));
      } else if (c.type === 'tube' && Array.isArray(c.points) && c.points.length >= 2) {
        const segs = HKP.colliderFromCurve(c.points, c.radius ?? 0.025, { ...opts, id });
        for (const s of segs) out.push(s);
      } else if (c.type === 'sphere' && c.center) {
        out.push(HKP.colliderSphere(id, c.center, c.radius ?? 0.05, opts));
      }
    }
    root.userData.colliders = out;
  }

  function _v31Rng(seed) {
    let s = (Math.abs(Math.floor(seed || 101)) * 9301 + 49297) % 233280;
    return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  }

  /**
   * 1) 高工艺二次元发丝级折光碎裂玻璃渲染器（v42 重构）
   * 在传入 Canvas 2D ctx 上绘制：发丝级双层折光主裂纹（尖端自然渐细）+
   * 多段折线偏转与细微次级分叉 + 冰蓝/银白碎片倾角微弱反光面 + 中心白雾微碎星斑（绝无黑圆点）
   */
  function drawShatteredGlass(ctx, w, h, opts = {}) {
    const rnd = _v31Rng(opts.seed ?? 307);
    const ix = (opts.cx ?? (0.34 + rnd() * 0.32)) * w;
    const iy = (opts.cy ?? (0.32 + rnd() * 0.34)) * h;
    const minDim = Math.min(w, h);
    const sc = Math.max(0.55, minDim / 300);
    const maxR = Math.hypot(w, h) * (opts.radiusScale ?? 0.52);
    const spokes = opts.spokes ?? (9 + Math.floor(rnd() * 4));
    const rings = opts.rings ?? 4;

    // 1. 生成自然非均匀放射角（带微簇聚）
    const angles = [];
    let curA = rnd() * Math.PI * 2;
    for (let i = 0; i < spokes; i++) {
      angles.push(curA);
      curA += (Math.PI * 2 / spokes) * (0.52 + rnd() * 0.96);
    }
    angles.sort((a, b) => a - b);

    // 2. 构建多环不规则顶点网格（内密外疏，每段带自然折射偏转）
    const ringFracs = [0.055, 0.145, 0.31, 0.58, 0.96];
    const grid = [];
    for (let s = 0; s < spokes; s++) {
      const pts = [];
      let a = angles[s];
      const spokeLen = maxR * (0.58 + rnd() * 0.48);
      for (let rIdx = 0; rIdx <= rings; rIdx++) {
        const frac = ringFracs[Math.min(rIdx, ringFracs.length - 1)] * (0.78 + rnd() * 0.40);
        a += (rnd() - 0.5) * 0.16;
        const dist = spokeLen * frac;
        pts.push([ix + Math.cos(a) * dist, iy + Math.sin(a) * dist]);
      }
      grid.push(pts);
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 3. 极轻柔的冰蓝/银白碎片倾角折光面（避免廉价灰黑块）
    for (let s = 0; s < spokes; s++) {
      const sNext = (s + 1) % spokes;
      for (let rIdx = 0; rIdx < rings; rIdx++) {
        if (rIdx >= rings - 1 && rnd() < 0.55) continue;
        const p0 = grid[s][rIdx], p1 = grid[sNext][rIdx];
        const p2 = grid[sNext][rIdx + 1], p3 = grid[s][rIdx + 1];
        const glint = rnd();
        if (glint > 0.66) {
          ctx.fillStyle = `rgba(236,249,255,${(0.05 + (glint - 0.66) * 0.36).toFixed(3)})`;
        } else if (glint < 0.24) {
          ctx.fillStyle = `rgba(42,68,86,${(0.035 + (0.24 - glint) * 0.22).toFixed(3)})`;
        } else {
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
        ctx.closePath(); ctx.fill();
      }
    }

    // 4. 发丝级折光裂纹绘制器（极细冷青暗棱 + 极细亮银白高光棱）
    const drawHairline = (pA, pB, width, alpha = 1) => {
      const lw = Math.max(0.35, width * sc);
      const off = Math.max(0.35, 0.55 * sc);
      ctx.strokeStyle = `rgba(26,48,64,${(0.34 * alpha).toFixed(3)})`;
      ctx.lineWidth = lw + 0.30 * sc;
      ctx.beginPath();
      ctx.moveTo(pA[0] - off * 0.5, pA[1] - off * 0.5);
      ctx.lineTo(pB[0] - off * 0.5, pB[1] - off * 0.5);
      ctx.stroke();

      ctx.strokeStyle = `rgba(248,253,255,${(0.90 * alpha).toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(pA[0] + off * 0.5, pA[1] + off * 0.5);
      ctx.lineTo(pB[0] + off * 0.5, pB[1] + off * 0.5);
      ctx.stroke();
    };

    // 5. 逐段渐细主放射裂纹 + 有机微折线 + 次级细丝分叉
    for (let s = 0; s < spokes; s++) {
      const chain = [[ix, iy], ...grid[s]];
      for (let i = 0; i < chain.length - 1; i++) {
        const t = i / Math.max(1, chain.length - 1);
        const wSeg = (1.15 - t * 0.65);
        const aSeg = (0.95 - t * 0.32);
        const p0 = chain[i], p1 = chain[i + 1];
        // 中点微折偏转，打破生硬直线
        const mx = (p0[0] + p1[0]) * 0.5 + (rnd() - 0.5) * 4.2 * sc;
        const my = (p0[1] + p1[1]) * 0.5 + (rnd() - 0.5) * 4.2 * sc;
        drawHairline(p0, [mx, my], wSeg, aSeg);
        drawHairline([mx, my], p1, wSeg * 0.88, aSeg * 0.92);
      }
      // 1~2 条细微次级分叉
      const branchCnt = rnd() > 0.32 ? (rnd() > 0.65 ? 2 : 1) : 0;
      for (let b = 0; b < branchCnt; b++) {
        const bIdx = 1 + Math.floor(rnd() * Math.max(1, rings - 1));
        const bp = chain[bIdx];
        const ba = angles[s] + (rnd() > 0.5 ? 1 : -1) * (0.28 + rnd() * 0.52);
        const blen = maxR * (0.10 + rnd() * 0.20);
        const mp = [bp[0] + Math.cos(ba) * blen * 0.52, bp[1] + Math.sin(ba) * blen * 0.52];
        const ep = [mp[0] + Math.cos(ba + (rnd() - 0.5) * 0.36) * blen * 0.52, mp[1] + Math.sin(ba + (rnd() - 0.5) * 0.36) * blen * 0.52];
        drawHairline(bp, mp, 0.62, 0.72);
        drawHairline(mp, ep, 0.42, 0.50);
      }
    }

    // 6. 断续微弧环裂（内环紧凑、外环稀疏自然）
    for (let rIdx = 0; rIdx < rings; rIdx++) {
      const prob = rIdx === 0 ? 0.94 : rIdx === 1 ? 0.76 : rIdx === 2 ? 0.44 : 0.22;
      for (let s = 0; s < spokes; s++) {
        if (rnd() > prob) continue;
        const sNext = (s + 1) % spokes;
        const pA = grid[s][rIdx], pB = grid[sNext][rIdx];
        const mx = (pA[0] + pB[0]) * 0.5 + (rnd() - 0.5) * 3.0 * sc;
        const my = (pA[1] + pB[1]) * 0.5 + (rnd() - 0.5) * 3.0 * sc;
        const rw = rIdx === 0 ? 0.80 : rIdx === 1 ? 0.62 : 0.46;
        const ra = Math.max(0.28, 0.82 - rIdx * 0.16);
        drawHairline(pA, [mx, my], rw, ra);
        drawHairline([mx, my], pB, rw * 0.9, ra);
      }
    }

    // 7. 撞击点白雾微碎星斑（柔和冰白粉碎核心 + 微小晶刺，彻底杜绝黑圆点）
    const coreR = Math.max(5 * sc, maxR * 0.065);
    const cg = ctx.createRadialGradient(ix, iy, 0.5, ix, iy, coreR);
    cg.addColorStop(0, 'rgba(255,255,255,0.92)');
    cg.addColorStop(0.38, 'rgba(232,246,255,0.52)');
    cg.addColorStop(0.75, 'rgba(205,230,242,0.16)');
    cg.addColorStop(1, 'rgba(205,230,242,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(ix, iy, coreR, 0, Math.PI * 2); ctx.fill();

    // 6~9 枚极细白色微碎晶芒
    const splinters = 7 + Math.floor(rnd() * 3);
    for (let k = 0; k < splinters; k++) {
      const sa = (k / splinters) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
      const sl = coreR * (0.65 + rnd() * 1.15);
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = Math.max(0.4, 0.72 * sc);
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + Math.cos(sa) * sl, iy + Math.sin(sa) * sl);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 2) 高工艺二次元体积蜡烛与动态火焰（替代圆柱+圆锥）
   * 包含：车削凹顶熔蜡柱 + 3 滴垂流蜡泪 + 弯曲炭黑烛芯与火红余烬 + 蓝氧底焰/橙外焰/白内核三层水滴火焰 + 柔和辉光
   */
  function createAnimeCandle(parent, opts = {}) {
    const scale = opts.scale ?? 1.0;
    const height = (opts.height ?? 0.105) * scale;
    const radius = (opts.radius ?? 0.024) * scale;
    const litInit = opts.lit !== false;
    const g = new T.Group();
    g.name = 'anime_candle';
    if (opts.position) g.position.set(...opts.position);
    if (parent) parent.add(g);

    // 暖蜡色渐变贴图（顶部透暖黄、底部乳白微暗）
    const wc = document.createElement('canvas'); wc.width = 64; wc.height = 128;
    const wctx = wc.getContext('2d');
    const wg = wctx.createLinearGradient(0, 0, 0, 128);
    wg.addColorStop(0, '#ffe8b8');
    wg.addColorStop(0.28, '#f5ead2');
    wg.addColorStop(1, '#cfc3a8');
    wctx.fillStyle = wg; wctx.fillRect(0, 0, 64, 128);
    const wTex = new T.CanvasTexture(wc); wTex.colorSpace = T.SRGBColorSpace;
    const waxMat = new T.MeshToonMaterial({ map: wTex, color: 0xffffff });

    // 车削熔蜡轮廓（顶部带微凹熔蜡池）
    const waxPts = [
      new T.Vector2(0.0001, 0),
      new T.Vector2(radius * 1.05, 0),
      new T.Vector2(radius * 1.02, height * 0.45),
      new T.Vector2(radius * 0.96, height * 0.88),
      new T.Vector2(radius * 1.04, height * 0.98),
      new T.Vector2(radius * 0.82, height * 1.01),
      new T.Vector2(radius * 0.55, height * 0.92),
      new T.Vector2(0.0001, height * 0.89),
    ];
    const bodyMesh = new T.Mesh(new T.LatheGeometry(waxPts, 14), waxMat);
    bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
    g.add(bodyMesh);

    // 3 股垂流蜡泪
    const dripSpecs = [
      [0.3, height * 0.34, 0.22],
      [2.2, height * 0.24, 0.19],
      [4.5, height * 0.42, 0.20],
    ];
    dripSpecs.forEach(([ang, dLen, dRadF]) => {
      const dr = radius * dRadF;
      const dx = Math.cos(ang) * radius * 0.98, dz = Math.sin(ang) * radius * 0.98;
      const drip = new T.Mesh(new T.CapsuleGeometry(dr, dLen, 4, 6), waxMat);
      drip.position.set(dx, height * 0.94 - dLen * 0.5, dz);
      g.add(drip);
    });

    // 弯曲炭黑棉芯 + 顶端暗红余烬点
    const wickCurve = new T.CatmullRomCurve3([
      new T.Vector3(0, height * 0.88, 0),
      new T.Vector3(radius * 0.06, height * 1.01, 0),
      new T.Vector3(radius * 0.14, height * 1.12, radius * 0.04),
    ]);
    const wickMesh = new T.Mesh(new T.TubeGeometry(wickCurve, 6, radius * 0.085, 5, false), new T.MeshBasicMaterial({ color: 0x241d17 }));
    g.add(wickMesh);
    const emberMat = new T.MeshBasicMaterial({ color: 0xff5a18 });
    const emberMesh = new T.Mesh(new T.SphereGeometry(radius * 0.13, 6, 5), emberMat);
    emberMesh.position.set(radius * 0.14, height * 1.12, radius * 0.04);
    g.add(emberMesh);

    // 三层有机水滴火焰容器（枢轴位于烛芯顶端）
    const flameRoot = new T.Group();
    flameRoot.position.set(radius * 0.11, height * 1.06, radius * 0.03);
    g.add(flameRoot);

    function makeTeardropGeo(rx, fh) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const r = Math.sin(u * Math.PI) * Math.pow(1 - u, 0.48) * rx;
        pts.push(new T.Vector2(Math.max(0.0002, r), u * fh));
      }
      return new T.LatheGeometry(pts, 10);
    }

    // 1) 底部蓝氧焰环
    const blueFlame = new T.Mesh(
      makeTeardropGeo(radius * 0.52, height * 0.24),
      new T.MeshBasicMaterial({ color: 0x3b78ff, transparent: true, opacity: 0.52, depthWrite: false })
    );
    blueFlame.position.y = -height * 0.02;
    flameRoot.add(blueFlame);

    // 2) 中层琥珀橙外焰
    const outerFlame = new T.Mesh(
      makeTeardropGeo(radius * 0.78, height * 0.68),
      new T.MeshBasicMaterial({ color: 0xff8b1e, transparent: true, opacity: 0.84, depthWrite: false })
    );
    flameRoot.add(outerFlame);

    // 3) 白热内核焰心
    const innerFlame = new T.Mesh(
      makeTeardropGeo(radius * 0.44, height * 0.42),
      new T.MeshBasicMaterial({ color: 0xfff8d6, transparent: true, opacity: 0.96, depthWrite: false })
    );
    innerFlame.position.y = height * 0.05;
    flameRoot.add(innerFlame);

    // 4) 柔和暖光晕 Sprite
    const hc = document.createElement('canvas'); hc.width = 64; hc.height = 64;
    const hctx = hc.getContext('2d');
    const hg = hctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    hg.addColorStop(0, 'rgba(255,228,148,0.88)');
    hg.addColorStop(0.45, 'rgba(255,152,48,0.34)');
    hg.addColorStop(1, 'rgba(255,120,24,0)');
    hctx.fillStyle = hg; hctx.fillRect(0, 0, 64, 64);
    const haloTex = new T.CanvasTexture(hc); haloTex.colorSpace = T.SRGBColorSpace;
    const haloSprite = new T.Sprite(new T.SpriteMaterial({ map: haloTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    haloSprite.position.y = height * 0.26;
    haloSprite.scale.setScalar(height * 3.2);
    flameRoot.add(haloSprite);

    let isLit = litInit;
    const setLit = (v) => {
      isLit = !!v;
      flameRoot.visible = isLit;
      emberMesh.visible = isLit;
    };
    setLit(litInit);

    let lt = 0;
    const update = (dt, intensityScale = 1.0) => {
      lt += Math.min(0.05, Math.max(0.001, dt || 0.016));
      if (!isLit || intensityScale <= 0.01) {
        flameRoot.visible = false;
        emberMesh.visible = false;
        return;
      }
      flameRoot.visible = true;
      emberMesh.visible = true;
      const swayX = Math.sin(lt * 5.7) * 0.11 + Math.sin(lt * 13.1) * 0.05;
      const swayZ = Math.cos(lt * 4.9) * 0.09 + Math.sin(lt * 11.3) * 0.04;
      const stretch = 0.90 + Math.sin(lt * 9.3) * 0.09 + Math.cos(lt * 19.7) * 0.05;
      flameRoot.rotation.set(swayZ, 0, swayX);
      outerFlame.scale.set(1.0 / Math.sqrt(stretch) * intensityScale, stretch * intensityScale, 1.0 / Math.sqrt(stretch) * intensityScale);
      innerFlame.scale.set(intensityScale, (0.94 + Math.sin(lt * 12.4 + 0.8) * 0.08) * intensityScale, intensityScale);
      innerFlame.rotation.z = -swayX * 0.35;
      haloSprite.scale.setScalar(height * (2.9 + Math.sin(lt * 8.2) * 0.35) * intensityScale);
    };

    return { group: g, flameRoot, setLit, update };
  }

  /**
   * 3) 物理顶点布料丝带/围兜生成器（替代抽象刚体方块摆动）
   * 顶部严格锚定于颈部，向下按 (1 - v)^1.8 叠加自然阵风包络与行进波浪起伏
   */
  function createClothRibbon(parent, opts = {}) {
    const w = opts.width ?? 0.12;
    const h = opts.height ?? 0.13;
    const segX = opts.segX ?? 8;
    const segY = opts.segY ?? 8;
    const baseTiltX = opts.baseTiltX ?? -0.04;
    const phase = opts.phase ?? 0;
    const wrapR = opts.wrapRadius ?? 0;

    const geo = new T.PlaneGeometry(w, h, segX, segY);
    // 将枢轴移至布料最上缘中心 (y = 0 向下延伸至 -h)
    geo.translate(0, -h * 0.5, 0);
    // 围兜下缘自然圆弧收窄 + 上缘按 wrapRadius 弧形贴合颈胸曲面（杜绝平板悬空）
    const pos = geo.attributes.position;
    const basePos = new Float32Array(pos.array.length);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const v = Math.max(0, Math.min(1, -y / h)); // 0=顶边锚定, 1=下摆自由端
      if (opts.curvedHem !== false) {
        const taper = 1.0 - 0.16 * v * v;
        x *= taper;
        const arch = (1 - Math.pow((x / (w * 0.5 || 1)), 2)) * h * 0.12 * v;
        y -= arch;
      }
      if (wrapR > 0.001) {
        // 上部紧贴圆柱表面弯曲，下摆自然微微外展垂落
        const wrapStrength = 1.0 - 0.42 * v;
        const theta = Math.max(-1.2, Math.min(1.2, x / wrapR));
        const cx = Math.sin(theta) * wrapR;
        const cz = -(1.0 - Math.cos(theta)) * wrapR;
        x = x * (1 - wrapStrength) + cx * wrapStrength;
        z += cz * wrapStrength;
      }
      z += Math.sin(v * Math.PI * 0.65) * 0.005;
      pos.setXYZ(i, x, y, z);
    }
    basePos.set(pos.array);
    geo.computeVertexNormals();

    const mat = opts.material ? opts.material.clone() : new T.MeshToonMaterial({ color: 0xb82e24 });
    mat.side = T.DoubleSide;
    const m = new T.Mesh(geo, mat);
    m.castShadow = true;
    m.rotation.x = baseTiltX;
    if (opts.position) m.position.set(...opts.position);
    if (parent) parent.add(m);

    let lt = phase * 3.1;
    const update = (dt, gustBoost = 0) => {
      lt += Math.min(0.05, Math.max(0.001, dt || 0.016));
      // 间歇自然阵风包络（静风->微拂->阵风->回落，非单调循环）
      const gustRaw = 0.5 + 0.5 * Math.sin(lt * 0.72 + phase) * Math.sin(lt * 0.31 + phase * 1.7);
      const gust = Math.min(1.8, 0.16 + Math.pow(gustRaw, 2.2) * 0.92 + gustBoost);
      for (let i = 0; i < pos.count; i++) {
        const bx = basePos[i * 3], by = basePos[i * 3 + 1], bz = basePos[i * 3 + 2];
        const v = Math.max(0, Math.min(1, -by / h)); // 0 顶锚点绝对静止贴合
        const flex = Math.pow(v, 1.85);
        const waveZ = Math.sin(v * 5.2 - lt * 5.8 + phase) * 0.015 * gust * flex
                    + Math.sin(bx * 28.0 + v * 3.4 - lt * 8.4 + phase) * 0.006 * gust * flex;
        const liftZ = 0.012 * gust * flex;
        const swayX = Math.sin(v * 3.2 - lt * 4.1 + phase * 1.3) * 0.008 * gust * flex;
        const dropY = -Math.abs(waveZ + liftZ) * 0.20;
        pos.setXYZ(i, bx + swayX, by + dropY, bz + liftZ + waveZ);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    };

    return { mesh: m, update };
  }

  /**
   * 4) 望远镜第一人称双筒视野切换（展厅与主场景共用标准接口）
   */
  let _binoState = null;
  function exitBinocularView() {
    if (!_binoState) return;
    const st = _binoState;
    _binoState = null;
    window.__hkBinocularActive = false;
    if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.popMode('binocular');
    if (st.cam) {
      if (st.prevFov != null) st.cam.fov = st.prevFov;
      st.cam.position.copy(st.prevPos);
      st.cam.quaternion.copy(st.prevQuat);
      st.cam.updateProjectionMatrix();
    }
    if (st.ctrl) {
      st.ctrl.target.copy(st.prevTarget);
      st.ctrl.enabled = st.prevCtrlEnabled;
      st.ctrl.update();
    }
    if (st.overlay && st.overlay.parentNode) st.overlay.parentNode.removeChild(st.overlay);
    window.removeEventListener('keydown', st.onKey, true);
    window.removeEventListener('pointermove', st.onMove, true);
    window.removeEventListener('pointerdown', st.onDown, true);
    window.removeEventListener('pointerup', st.onUp, true);
    if (st.onCtx) window.removeEventListener('contextmenu', st.onCtx, true);
    if (st.onWheel) window.removeEventListener('wheel', st.onWheel, true);
    if (st.onMouseBlock) {
      window.removeEventListener('mousedown', st.onMouseBlock, true);
      window.removeEventListener('mousemove', st.onMouseBlock, true);
      window.removeEventListener('mouseup', st.onMouseBlock, true);
    }
    if (st.onExit) st.onExit();
  }

  function enterBinocularView(opts = {}) {
    if (_binoState) { exitBinocularView(); return; }
    const wr = window.__hkWorldRuntime;
    const cam = opts.camera || window.__studioCamera || (wr && wr.fpCamera) || (typeof fpCamera !== 'undefined' ? fpCamera : null);
    const ctrl = opts.controls || window.__studioControls || (wr && wr.controls) || (typeof controls !== 'undefined' ? controls : null);
    if (!cam) return;

    window.__hkBinocularActive = true;
    if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.pushMode('binocular', { allowRmbDrag: true, allowPointerLock: false, allowWasd: false });
    if (document.pointerLockElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    const prevPos = cam.position.clone();
    const prevQuat = cam.quaternion.clone();
    const prevFov = cam.fov;
    const prevTarget = ctrl ? ctrl.target.clone() : new T.Vector3();
    const prevCtrlEnabled = ctrl ? ctrl.enabled : false;
    if (ctrl) ctrl.enabled = false;

    const cracked = !!opts.cracked;
    const tier = opts.tier ?? 0;
    let yaw = opts.initialYaw ?? 0;
    let pitch = opts.initialPitch ?? 0.04;
    let dragging = false, lastX = 0, lastY = 0;

    // 构建经典双筒光学目镜遮罩（含十字测距刻线、100円倒计时、T3 右镜碎裂覆层）
    const ov = document.createElement('div');
    ov.id = 'hk-bino-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;display:flex;align-items:center;justify-content:center;';
    const crackSvg = cracked ? `
      <g stroke="rgba(235,248,255,0.82)" stroke-width="1.6" fill="none">
        <path d="M 645 360 L 710 305 L 785 268 M 645 360 L 690 435 L 740 505 M 645 360 L 580 415 L 530 460 M 645 360 L 610 270 L 590 210 M 645 360 L 745 372 L 820 390"/>
        <path d="M 615 322 Q 665 302 702 342" stroke-opacity="0.58"/>
        <path d="M 595 395 Q 655 435 715 402" stroke-opacity="0.55"/>
        <circle cx="645" cy="360" r="14" fill="rgba(235,248,255,0.22)" stroke-opacity="0.7"/>
      </g>` : '';
    ov.innerHTML = `
      <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block;">
        <defs>
          <mask id="hkBinoMask">
            <rect width="1000" height="700" fill="white"/>
            <circle cx="355" cy="350" r="245" fill="black"/>
            <circle cx="645" cy="350" r="245" fill="black"/>
          </mask>
        </defs>
        <rect width="1000" height="700" fill="rgba(8,12,14,0.94)" mask="url(#hkBinoMask)"/>
        <circle cx="355" cy="350" r="245" fill="none" stroke="rgba(130,190,205,0.35)" stroke-width="3"/>
        <circle cx="645" cy="350" r="245" fill="none" stroke="rgba(130,190,205,0.35)" stroke-width="3"/>
        <g stroke="rgba(180,235,245,0.45)" stroke-width="1.2">
          <line x1="470" y1="350" x2="530" y2="350"/><line x1="500" y1="320" x2="500" y2="380"/>
          <line x1="330" y1="350" x2="380" y2="350"/><line x1="620" y1="350" x2="670" y2="350"/>
        </g>
        ${crackSvg}
      </svg>
      <div style="position:fixed;top:18px;left:50%;transform:translateX(-50%);background:rgba(14,22,26,0.82);color:#d7f2f7;border:1px solid rgba(130,200,215,0.4);padding:6px 14px;border-radius:999px;font:12px/1.4 monospace;letter-spacing:.5px;">
        🔭 展望台双筒望远镜 · ${tier >= 3 ? '右镜碎裂 / 锈轴受限' : '100円 · 左/右键拖拽或方向键扫视 · 滚轮微调焦距'}
      </div>
      <button id="hk-bino-exit" style="pointer-events:auto;position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1f333a;color:#eef8fa;border:1px solid rgba(145,210,225,0.55);padding:8px 18px;border-radius:999px;font-size:13px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,0.35);">
        ✕ 退出望远镜镜头 (Z / ESC)
      </button>
    `;
    document.body.appendChild(ov);
    ov.querySelector('#hk-bino-exit').addEventListener('click', exitBinocularView);

    let curFov = 26;
    const applyCam = () => {
      const origin = opts.getEyeWorldPos ? opts.getEyeWorldPos() : new T.Vector3(0, 1.05, 0);
      const dir = new T.Vector3(Math.cos(pitch) * Math.cos(-yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(-yaw));
      if (opts.getWorldQuat) dir.applyQuaternion(opts.getWorldQuat());
      cam.fov = curFov;
      cam.position.copy(origin);
      cam.lookAt(origin.clone().add(dir.multiplyScalar(8)));
      cam.updateProjectionMatrix();
      if (opts.onPan) opts.onPan(yaw, pitch);
    };

    // [Exp A1] Capture-phase 全局输入独占锁：左键/右键均用于拖拽平移镜头（右键绝不绑定退出/切倍率等交互），彻底隔离 OrbitControls 与 FPController
    const isExitBtn = (e) => !!(e && e.target && e.target.id === 'hk-bino-exit');
    const onDown = (e) => {
      if (isExitBtn(e)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.button === 0 || e.button === 2) { dragging = true; lastX = e.clientX; lastY = e.clientY; }
    };
    const onUp = (e) => {
      if (isExitBtn(e)) return;
      dragging = false;
      e.stopPropagation();
    };
    const onCtx = (e) => {
      // 仅屏蔽浏览器默认菜单，不打断右键拖拽镜头，不绑定任何交互！
      e.preventDefault(); e.stopPropagation();
    };
    const onMove = (e) => {
      if (isExitBtn(e)) return;
      e.stopPropagation();
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      const sens = tier >= 3 ? 0.0012 : 0.0036;
      yaw = Math.max(-1.2, Math.min(1.2, yaw - dx * sens));
      pitch = Math.max(-0.32, Math.min(0.28, pitch - dy * sens));
      applyCam();
    };
    const onWheel = (e) => {
      e.preventDefault(); e.stopPropagation();
      curFov = Math.max(14, Math.min(36, curFov + (e.deltaY > 0 ? 2 : -2)));
      applyCam();
    };
    const onMouseBlock = (e) => {
      if (isExitBtn(e)) return;
      e.stopPropagation();
    };
    const onKey = (e) => {
      if (e.key === 'Escape' || e.code === 'KeyZ') { e.preventDefault(); e.stopPropagation(); exitBinocularView(); return; }
      const step = tier >= 3 ? 0.02 : 0.06;
      if (e.key === 'ArrowLeft') yaw = Math.min(1.2, yaw + step);
      else if (e.key === 'ArrowRight') yaw = Math.max(-1.2, yaw - step);
      else if (e.key === 'ArrowUp') pitch = Math.min(0.28, pitch + step);
      else if (e.key === 'ArrowDown') pitch = Math.max(-0.32, pitch - step);
      else return;
      e.preventDefault(); e.stopPropagation();
      applyCam();
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('contextmenu', onCtx, true);
    window.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener('mousedown', onMouseBlock, true);
    window.addEventListener('mousemove', onMouseBlock, true);
    window.addEventListener('mouseup', onMouseBlock, true);

    _binoState = { cam, ctrl, prevPos, prevQuat, prevFov, prevTarget, prevCtrlEnabled, overlay: ov, onKey, onMove, onDown, onUp, onCtx, onWheel, onMouseBlock, onExit: opts.onExit };
    applyCam();
  }

  if (!HKP.sampleCurvePoints) HKP.sampleCurvePoints = sampleCurvePoints;
  if (!HKP.bindColliders) HKP.bindColliders = bindColliders;
  if (!HKP.drawShatteredGlass) HKP.drawShatteredGlass = drawShatteredGlass;
  if (!HKP.createAnimeCandle) HKP.createAnimeCandle = createAnimeCandle;
  if (!HKP.createClothRibbon) HKP.createClothRibbon = createClothRibbon;
  if (!HKP.exitBinocularView) HKP.exitBinocularView = exitBinocularView;
  if (!HKP.enterBinocularView) HKP.enterBinocularView = enterBinocularView;

function vintagePrint(title, caption, color, ink, border = false, width = 512, height = 168) {
  return imageTexture(width, height, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = ink; g.lineWidth = 4;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.lineWidth = 1; g.strokeRect(17, 17, w - 34, h - 34);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ink;
    g.font = `700 ${Math.min(h * 0.45, w / (title.length + 0.75))}px "Yu Gothic", "Meiryo", sans-serif`;
    g.fillText(title, w / 2, h * (caption ? 0.40 : 0.52));
    if (caption) {
      g.font = `600 ${Math.min(h * 0.175, w / (caption.length + 0.5))}px "Yu Gothic", "Meiryo", sans-serif`;
      g.fillText(caption, w / 2, h * 0.75);
    }
    let s = 1337;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const cols = [color, color, '#7c7153', '#d1b98a'];
    for (let i = 0; i < w * 0.48; i++) {
      g.globalAlpha = 0.035 + rnd() * 0.345;
      g.fillStyle = cols[Math.floor(rnd() * cols.length)];
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 8, 0.5 + rnd() * 3.5);
    }
  });
}

function arbitraryGeometry(vertices, normal = null, colors = null) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  if (normal) geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  else geometry.computeVertexNormals();
  if (colors) geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return geometry;
}

function stationSignTex(title, sub, accent = '#3e7c6d') {
  return imageTexture(384, 112, (g, w, h) => {
    g.fillStyle = '#efe8d0';
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, h - 22, w, 22);
    g.fillStyle = '#d8b45c';
    g.fillRect(w * 0.43, h - 22, w * 0.14, 22);
    g.strokeStyle = '#384b44';
    g.lineWidth = 4;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2d4039';
    g.font = '700 40px "Yu Gothic", "Meiryo", sans-serif';
    g.fillText(title, w / 2, 42);
    g.fillStyle = '#4e635b';
    g.font = '600 17px "Yu Gothic", sans-serif';
    g.fillText(sub, w / 2, 75);
    let s = 4242;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    for (let i = 0; i < 160; i++) {
      g.fillStyle = 'rgba(110, 104, 82, 0.16)';
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 6, 1 + rnd() * 2);
    }
  });
}

// 主场景原生调色板（1:1 忠实搬运，与 code_artifact (1).html 保持完全同源）
const WP = {
  stone:      toon(0x98968d),
  stoneLight: toon(0xb2afa4),
  stoneMoss:  toon(0x7c8a6b),
  rockDark:   toon(0x6d6c66),
  vermilion:  toon(0xc8523d),
  vermilDark: toon(0x963a2a),
  woodAged:   toon(0x8c735b),
  woodLight:  toon(0xb89c78),
  woodDark:   toon(0x524437),
  roofTile:   toon(0x566066),
  roofRidge:  toon(0x3f474c),
  barkGinkgo: toon(0x736150),
  barkPine:   toon(0x7b553f),
  redCloth:   toon(0xb8463a),
  paperOld:   toon(0xe6dfc8),
  ropeStraw:  toon(0xc8b27c),
  goldBronze: toon(0xb8964e),
  ceramic:    toon(0x9eb8b2),
  bucketBlue: toon(0x4c7fa0),
  rustMetal:  toon(0x884e35),
  ironDark:   toon(0x35393d),
  concrete:   toon(0x7c807e),
  glassLens:  new T.MeshBasicMaterial({ color: 0x9bd2e0 }),
  vine:       toon(0x4b6e3f),
  puddle:     new T.MeshBasicMaterial({ color: 0x6ba6a8, transparent: true, opacity: 0.56, side: T.DoubleSide }),
};

const EP = {
  plaster:    toon(0xe8e0cb),
  plasterDmg: toon(0xcfc5ad),
  cedar:      toon(0x96704b),
  cedarDark:  toon(0x63452b),
  cedarLite:  toon(0xb48e66),
  tinGreen:   toon(0x749483),
  tinDark:    toon(0x557062),
  tinRust:    toon(0x8f5236),
  brickRed:   toon(0x9e5340),
  brickDark:  toon(0x753b2c),
  clover:     toon(0x6e944d),
  chalkboard: toon(0x234737),
  tileWhite:  toon(0xcfd3cb),
  flowerW:    toon(0xf8f3e2),
  flowerY:    toon(0xf0c94d),
  flowerP:    toon(0xe496a8),
  tireRed:    toon(0xa64e44),
  tireYel:    toon(0xc69d46),
  tireBlu:    toon(0x4d738a),
};

const EM = {
  slideBlue:   toon(0x6b97a3),
  swingYellow: toon(0xdba954),
};
  if (typeof window.vintagePrint === 'undefined') window.vintagePrint = vintagePrint;
  if (typeof window.arbitraryGeometry === 'undefined') window.arbitraryGeometry = arbitraryGeometry;
  if (typeof window.stationSignTex === 'undefined') window.stationSignTex = stationSignTex;
  if (typeof window.WP === 'undefined') window.WP = WP;
  if (typeof window.EP === 'undefined') window.EP = EP;
  if (typeof window.EM === 'undefined') window.EM = EM;
})();

// ============================================================================
// [MERGED EXTENSION B] HKProps.Water 统一物理水体系统 + 展厅全局「🌊 河道水位」滑块注入
// ============================================================================
// === [SLOT:HK_UNIFIED_WATER_START] ===
// ============================================================================
// core/props/hk_water.js — 【公共资产库水体前置】光坂町统一三渲二物理光学水体引擎 v1.0
// 视觉基调：动画感偏重（新海诚/吉卜力三渲二色阶 + 真实 Schlick Fresnel 视角反射
//         + Beer-Lambert 水深吸收 + 双层解析法线波光 + Voronoi 动画焦散 + 接触泡沫 + 涟漪池）
// 全局同步：自动联动昼/昏/夜/雪光色与雨雪风速，100% 替代纯色圆片/静态 Canvas 贴图
// ============================================================================
(function registerHKUnifiedWater() {
  'use strict';
  const T = window.T || window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  const shared = {
    uTime:    { value: 0.0 },
    uSunDir:  { value: new T.Vector3(0.55, 0.72, 0.42).normalize() },
    uSunCol:  { value: new T.Color(0xfff1d6) },
    uSkyRefl: { value: new T.Color(0x9bd2e8) },
    uNightK:  { value: 0.0 },
    uSunsetK: { value: 0.0 },
    uRainK:   { value: 0.0 },
    uWindK:   { value: 0.2 },
  };

  function syncEnv(opts = {}) {
    if (typeof opts.time === 'number') shared.uTime.value = opts.time;
    if (opts.sunDir) shared.uSunDir.value.copy(opts.sunDir).normalize();
    if (opts.sunCol) shared.uSunCol.value.copy(opts.sunCol);
    if (opts.skyRefl) shared.uSkyRefl.value.copy(opts.skyRefl);
    if (typeof opts.nightK === 'number') shared.uNightK.value = opts.nightK;
    if (typeof opts.sunsetK === 'number') shared.uSunsetK.value = opts.sunsetK;
    if (typeof opts.rainK === 'number') shared.uRainK.value = opts.rainK;
    if (typeof opts.windK === 'number') shared.uWindK.value = opts.windK;
  }
  let _busSetWaterLevel = null;
  function _applyBusColor(target, value) {
    if (!target || value == null) return;
    if (typeof value === 'number' && Number.isFinite(value)) {
      if (typeof target.setHex === 'function') target.setHex(value);
      else if (typeof target.set === 'function') target.set(value);
      return;
    }
    if (typeof value === 'object') {
      if (typeof value.getHex === 'function' && typeof target.copy === 'function') {
        target.copy(value);
        return;
      }
      const r = Number(value.r), g = Number(value.g), b = Number(value.b);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        const scale = (r > 1 || g > 1 || b > 1) ? (1 / 255) : 1;
        if (typeof target.setRGB === 'function') target.setRGB(r * scale, g * scale, b * scale);
        return;
      }
      if (typeof value.hex === 'number') _applyBusColor(target, value.hex);
    }
  }
  if (window.HKRuntime && window.HKRuntime.uniformBus) {
    window.HKRuntime.uniformBus.subscribe((st) => {
      if (!st) return;
      if (typeof st.time === 'number' && Number.isFinite(st.time)) shared.uTime.value = st.time;
      if (typeof st.windStrength === 'number' && Number.isFinite(st.windStrength)) shared.uWindK.value = st.windStrength;
      if (typeof st.rainLevel === 'number' && Number.isFinite(st.rainLevel)) shared.uRainK.value = st.rainLevel;
      if (typeof st.nightK === 'number' && Number.isFinite(st.nightK)) shared.uNightK.value = st.nightK;
      if (typeof st.sunsetK === 'number' && Number.isFinite(st.sunsetK)) shared.uSunsetK.value = st.sunsetK;
      if (st.sunDir && typeof st.sunDir === 'object') {
        const sx = Number(st.sunDir.x), sy = Number(st.sunDir.y), sz = Number(st.sunDir.z);
        if (Number.isFinite(sx) && Number.isFinite(sy) && Number.isFinite(sz)) {
          shared.uSunDir.value.set(sx, sy, sz);
          if (shared.uSunDir.value.lengthSq() > 1e-8) shared.uSunDir.value.normalize();
        }
      }
      if (st.sunCol != null) _applyBusColor(shared.uSunCol.value, st.sunCol);
      if (st.skyRefl != null) _applyBusColor(shared.uSkyRefl.value, st.skyRefl);
      if (typeof st.waterLevel === 'number' && Number.isFinite(st.waterLevel)) {
        const nv = Math.max(0.02, Math.min(0.42, st.waterLevel));
        shared.__busWaterLevel = nv;
        if (typeof _busSetWaterLevel === 'function') _busSetWaterLevel(nv);
        if (window.WorldState && typeof window.WorldState === 'object') window.WorldState.waterLevel = nv;
      }
    });
  }

  const SURFACE_VERT = `
    varying vec3 vWorldPos;
    varying vec2 vUv;
    varying vec2 vLocalXZ;
    uniform float uTime;
    uniform float uWaveAmp;
    uniform float uMode;
    void main() {
      vUv = uv;
      vLocalXZ = position.xy;
      vec3 pos = position;
      if (uMode < 0.5 && uWaveAmp > 0.0001) {
        float w = sin(pos.x * 3.1 + uTime * 1.55) * 0.55 + cos(pos.y * 2.6 - uTime * 1.25) * 0.45;
        pos.z += w * uWaveAmp;
      }
      vec4 wp = modelMatrix * vec4(pos, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const SURFACE_FRAG = `
    uniform float uTime, uNightK, uSunsetK, uRainK, uWindK;
    uniform vec3 uSunDir, uSunCol, uSkyRefl;
    uniform float uMode;        // 0 = open, 1 = basin, 2 = film
    uniform float uShape;       // 0 = rect, 1 = ellipse, 2 = custom mesh shape (no UV cutout)
    uniform vec3  uTint;        // optional liquid tint (e.g. vintage wine)
    uniform float uTintMix;     // 0.0 = natural water, >0 = blend toward uTint
    uniform float uDirty;       // 0 = crystal clear, 1 = weathered/murky
    uniform float uOpacity;
    uniform float uFoamRim;
    uniform float uDepthScale;
    uniform vec2  uSize;
    uniform vec2  uObsCenter;   // open mode: boat hull center
    uniform vec2  uObsRadii;    // open mode: boat hull half-width / half-length
    uniform float uHullCutout;  // open mode: 1.0 = watertight cutout, 0.0 = breached continuous flooding
    uniform vec4  uBreachBox;   // open mode: (sideSign, zMin, zMax, active) to suppress foam across open breach
    uniform vec2  uPostCenter;  // open mode: mooring post center
    uniform float uPostRadius;
    uniform vec4  uRipples[6];  // xy = local xz, z = startTime, w = strength
    uniform vec4  uFaucetWet;   // film mode: 4 faucet wetness weights
    uniform vec4  uFaucetZ;     // film mode: 4 faucet Z positions
    uniform float uSpoutX;      // film mode: spout X position

    varying vec3 vWorldPos;
    varying vec2 vUv;
    varying vec2 vLocalXZ;

    vec2 hash2(vec2 p) {
      p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
      return fract(sin(p) * 43758.5453);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
      float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
      float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
      float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }
    float fbm(vec2 p) {
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 3; i++) {
        s += a * vnoise(p);
        p = rot * p * 2.04 + vec2(7.3, 4.9);
        a *= 0.5;
      }
      return s;
    }

    // Soft organic anime water caustics (no harsh giant hexagons!)
    float animeCaustic(vec2 p, float t) {
      vec2 q = p + vec2(fbm(p * 0.85 + vec2(t * 0.24, -t * 0.14)), fbm(p * 0.85 + vec2(-t * 0.18, t * 0.22))) * 1.15;
      float l1 = sin(q.x * 3.8 + cos(q.y * 2.6 + t * 0.78) * 1.65);
      float l2 = sin(q.y * 4.2 + sin(q.x * 2.5 - t * 0.66) * 1.75);
      float lace = pow(max(0.0, (l1 + l2) * 0.5), 6.0);
      float fine = smoothstep(0.68, 0.90, fbm(q * 1.9 + vec2(t * 0.28, -t * 0.20)));
      return clamp(lace * 0.72 + fine * 0.36, 0.0, 1.0);
    }

    // Tapered boat hull signed distance in local xz (pointed bow +Z, flat stern -Z)
    float boatHullDist(vec2 d, vec2 radii) {
      float zNorm = d.y / max(radii.y, 0.01); // -1 (stern) .. +1 (bow)
      float halfW;
      if (zNorm >= 0.0) {
        float u = clamp(zNorm, 0.0, 1.0);
        halfW = radii.x * max(0.06, 1.0 - 0.94 * pow(u, 1.85));
      } else {
        float u = clamp(-zNorm, 0.0, 1.0);
        halfW = radii.x * max(0.52, 1.0 - 0.44 * pow(u, 1.9));
      }
      float dx = abs(d.x) - halfW;
      float dz = abs(d.y) - radii.y;
      return length(max(vec2(dx, dz), 0.0)) + min(max(dx, dz), 0.0);
    }

    // Dual-layer analytic wave height for true normal perturbation
    float waveHeight(vec2 p, float t, float freq) {
      float w1 = sin(p.x * freq * 1.35 + p.y * freq * 0.65 + t * 1.45);
      float w2 = cos(p.y * freq * 1.65 - p.x * freq * 0.85 + t * 1.15) * 0.62;
      float w3 = sin((p.x - p.y) * freq * 2.2 - t * 1.85) * 0.28;
      return (w1 + w2 + w3) * 0.36;
    }

    void main() {
      vec2 lp = vec2(vLocalXZ.x, -vLocalXZ.y);
      vec2 uvC = (vUv - 0.5) * 2.0;

      // 1) Boundary / Film Mask
      float edgeDist = 1.0;
      float filmAlpha = 1.0;
      float filmRipple = 0.0;
      if (uMode > 1.5) {
        // Film mode: smooth metaball wetness + TRUE ISOTROPIC CIRCULAR radial ripples (never stretched ovals!)
        float field = 0.0;
        for (int i = 0; i < 4; i++) {
          float w = (i == 0) ? uFaucetWet.x : (i == 1) ? uFaucetWet.y : (i == 2) ? uFaucetWet.z : uFaucetWet.w;
          float fz = (i == 0) ? uFaucetZ.x : (i == 1) ? uFaucetZ.y : (i == 2) ? uFaucetZ.z : uFaucetZ.w;
          if (w > 0.015) {
            vec2 rawD = vec2(lp.x - uSpoutX, lp.y - fz);
            // Smooth pool spread along trough
            vec2 poolD = vec2(rawD.x / (0.09 + w * 0.22), rawD.y / (0.14 + w * 0.42));
            float d2 = dot(poolD, poolD);
            if (d2 < 1.95) {
              field += max(0.0, 1.0 - d2 * 0.54);
            }
            // True circular water impact ripples (isotropic Euclidean distance!)
            float rCirc = length(rawD);
            float maxR = 0.06 + w * 0.26;
            if (rCirc < maxR && w > 0.12) {
              float phase = rCirc * 36.0 - uTime * 7.2 + float(i) * 1.9;
              float ring = smoothstep(0.76, 0.96, sin(phase));
              float atten = smoothstep(maxR, 0.02, rCirc) * smoothstep(0.008, 0.032, rCirc);
              filmRipple = max(filmRipple, ring * atten * w * 0.65);
            }
          }
        }
        if (field < 0.20) discard;
        filmAlpha = smoothstep(0.20, 0.50, field);
        edgeDist = clamp((field - 0.20) * 0.85, 0.0, 1.0);
      } else if (uShape > 1.5) {
        // Custom mesh silhouette (e.g. hull-conforming bilge water) — no artificial oval cutoff
        edgeDist = 0.55;
      } else if (uShape > 0.5) {
        float r = length(uvC);
        if (r > 1.0) discard;
        edgeDist = 1.0 - r;
      } else {
        vec2 dBox = 1.0 - abs(uvC);
        edgeDist = min(dBox.x, dBox.y);
      }

      // 2) World/Local wave normal + View-dependent Schlick Fresnel (identical optical law across ALL water!)
      float freq = (uMode < 0.5) ? 2.8 : 6.2;
      float eps = 0.035;
      float tSpd = uTime * (1.0 + uWindK * 0.65);
      vec2 wp = vWorldPos.xz;
      float hC = waveHeight(wp, tSpd, freq);
      float hX = waveHeight(wp + vec2(eps, 0.0), tSpd, freq);
      float hZ = waveHeight(wp + vec2(0.0, eps), tSpd, freq);
      float normStr = (uMode < 0.5) ? 0.13 : 0.09;
      vec3 N = normalize(vec3((hC - hX) / eps * normStr, 1.0, (hC - hZ) / eps * normStr));
      vec3 V = normalize(cameraPosition - vWorldPos);
      float NoV = max(dot(N, V), 0.0);
      float fresnel = 0.05 + 0.95 * pow(1.0 - NoV, 3.4);

      // 3) UNIFIED Beer-Lambert 3-step Anime Cel Palette (100% identical hue family across river, basin & washbasin!)
      float wWarp = fbm(wp * (uMode < 0.5 ? 0.95 : 2.2) + vec2(uTime * 0.20, -uTime * 0.08));
      float depth = clamp(edgeDist * uDepthScale + (wWarp - 0.5) * 0.14, 0.0, 1.0);

      vec3 cShallowClean = mix(vec3(0.45, 0.85, 0.82), vec3(0.15, 0.36, 0.45), uNightK);
      vec3 cMidClean     = mix(vec3(0.25, 0.67, 0.71), vec3(0.09, 0.24, 0.34), uNightK);
      vec3 cDeepClean    = mix(vec3(0.15, 0.48, 0.58), vec3(0.05, 0.15, 0.24), uNightK);

      vec3 cShallowDirty = mix(vec3(0.38, 0.52, 0.44), vec3(0.13, 0.22, 0.20), uNightK);
      vec3 cMidDirty     = mix(vec3(0.25, 0.40, 0.36), vec3(0.08, 0.16, 0.16), uNightK);
      vec3 cDeepDirty    = mix(vec3(0.16, 0.28, 0.27), vec3(0.05, 0.10, 0.12), uNightK);

      vec3 cShallow = mix(cShallowClean, cShallowDirty, uDirty);
      vec3 cMid     = mix(cMidClean,     cMidDirty,     uDirty);
      vec3 cDeep    = mix(cDeepClean,    cDeepDirty,    uDirty);

      vec3 col = mix(cShallow, cMid, smoothstep(0.16, 0.28, depth));
      col = mix(col, cDeep, smoothstep(0.54, 0.68, depth));

      // 4) Unified Soft Organic Anime Caustics (world-space consistent, zero honeycomb hexagons!)
      float cScale = (uMode < 0.5) ? 1.55 : (uMode < 1.5 ? 2.8 : 2.6);
      float caust = animeCaustic(wp * cScale, uTime);
      float caustStrength = (uMode > 1.5 ? 0.18 : 0.26) * (1.0 - smoothstep(0.50, 0.95, depth)) * (1.0 - uNightK * 0.55) * (1.0 - uDirty * 0.40);
      vec3 causticCol = mix(vec3(0.82, 0.98, 0.96), uSunCol, 0.34);
      col = mix(col, causticCol, caust * caustStrength);

      // 5) Unified Fresnel Sky/Sunset Reflection + Anime Cel Specular Glint
      vec3 reflTint = mix(uSkyRefl, uSunCol, 0.42 + uSunsetK * 0.46);
      float fresCel = mix(fresnel, smoothstep(0.14, 0.58, fresnel), 0.45);
      col = mix(col, reflTint, clamp(fresCel * (0.55 + uSunsetK * 0.28), 0.0, 0.70));

      vec3 L = normalize(uSunDir);
      vec3 H = normalize(L + V);
      float specRaw = pow(max(dot(N, H), 0.0), 42.0);
      float specCel = smoothstep(0.28, 0.42, specRaw);
      float sparkle = smoothstep(0.77, 0.85, fbm(wp * (uMode < 0.5 ? 2.5 : 5.2) + vec2(uTime * 0.36, -uTime * 0.15)));
      vec3 specCol = mix(vec3(1.0, 0.99, 0.93), uSunCol, 0.55);
      col = mix(col, specCol, clamp((specCel * 0.56 + sparkle * 0.28) * (1.0 - uNightK * 0.35), 0.0, 0.74));

      // 6) Contact Foam & Dynamic Ripples
      float fNoise = fbm(wp * (uMode < 0.5 ? 3.8 : 7.5) + vec2(uTime * 0.22, -uTime * 0.10));
      float breakMask = smoothstep(0.36, 0.70, fNoise);
      float foam = 0.0;

      if (uMode < 0.5) {
        if (uObsRadii.x > 0.01) {
          vec2 dHull = lp - uObsCenter;
          float sdHull = boatHullDist(dHull, uObsRadii);
          // Watertight boats discard interior river plane; breached/flooded boats let ONE continuous river surface enter seamlessly!
          if (uHullCutout > 0.5 && sdHull < -0.045) discard;
          float breachMask = 1.0;
          if (uBreachBox.w > 0.5) {
            float sideOk = smoothstep(-0.04, 0.12, dHull.x * uBreachBox.x);
            float zOk = smoothstep(uBreachBox.y - 0.14, uBreachBox.y + 0.06, dHull.y)
                      * (1.0 - smoothstep(uBreachBox.z - 0.06, uBreachBox.z + 0.14, dHull.y));
            breachMask = 1.0 - sideOk * zOk;
          }
          // Organic broken contact foam hugging intact hull edges only (suppressed across open breach & interior)
          float outerMask = uHullCutout > 0.5 ? 1.0 : smoothstep(-0.04, 0.05, sdHull);
          float hullFoam = smoothstep(0.062, 0.008, abs(sdHull - 0.015 + (fNoise - 0.5) * 0.052)) * breakMask * breachMask * outerMask;
          float wakeWave = smoothstep(0.76, 0.95, sin(sdHull * 24.0 - uTime * 2.0 + fNoise * 2.6))
                         * smoothstep(0.03, 0.10, sdHull) * (1.0 - smoothstep(0.18, 0.38, sdHull)) * breakMask * 0.42;
          foam += hullFoam * (uHullCutout > 0.5 ? 0.72 : 0.46) + wakeWave;
        }
        if (uPostRadius > 0.005) {
          float dPost = length(lp - uPostCenter);
          foam += smoothstep(0.048, 0.008, abs(dPost - uPostRadius * 1.12 + (fNoise - 0.5) * 0.035)) * breakMask * 0.62;
        }
        foam += smoothstep(0.045, 0.006, edgeDist) * 0.20;
      } else if (uMode < 1.5) {
        if (uFoamRim > 0.01) {
          foam += smoothstep(0.10, 0.012, edgeDist) * (0.45 + 0.55 * breakMask) * uFoamRim;
        }
      } else {
        foam += filmRipple * 0.52;
      }

      // 6-slot dynamic ripple pool
      float ripLines = 0.0;
      float ripSpd = (uMode < 0.5) ? 0.52 : 0.24;
      float ripWidth = (uMode < 0.5) ? 0.042 : 0.020;
      for (int i = 0; i < 6; i++) {
        vec4 rp = uRipples[i];
        float age = uTime - rp.z;
        if (age > 0.0 && age < 1.65 && rp.w > 0.01) {
          float d = length(lp - rp.xy);
          float life = 1.0 - age / 1.65;
          float rad = 0.025 + age * ripSpd;
          float r1 = smoothstep(ripWidth, ripWidth * 0.22, abs(d - rad)) * (0.55 + 0.45 * breakMask);
          float r2 = smoothstep(ripWidth * 0.75, ripWidth * 0.18, abs(d - max(0.018, rad - ripWidth * 2.4))) * 0.42;
          ripLines += (r1 + r2) * life * life * rp.w;
        }
      }

      // Automatic raindrop micro-ripples when raining
      if (uRainK > 0.04) {
        vec2 rc = wp * 3.8;
        vec2 id = floor(rc), gv = fract(rc) - 0.5;
        vec2 rnd2 = hash2(id);
        float rt = fract(uTime * 1.15 + rnd2.x * 6.0);
        float rd = length(gv - (rnd2 - 0.5) * 0.45);
        float rainRing = smoothstep(0.055, 0.012, abs(rd - rt * 0.42)) * (1.0 - rt) * uRainK;
        ripLines += rainRing * 0.62;
      }

      vec3 foamDay   = mix(vec3(0.93, 0.99, 0.98), uSunCol, uSunsetK * 0.36);
      vec3 foamNight = vec3(0.26, 0.46, 0.56);
      vec3 foamCol   = mix(foamDay, foamNight, clamp(uNightK * 0.85, 0.0, 0.88));
      vec3 ripCol    = mix(cShallow * 1.26 + vec3(0.08), foamCol, 0.55);

      float foamClamped = clamp(foam, 0.0, 0.72);
      col = mix(col, foamCol, foamClamped);
      col = mix(col, ripCol, clamp(ripLines * 0.52, 0.0, 0.58));

      float baseAlpha = mix(0.46, 0.80, depth) + fresCel * 0.15 + foamClamped * 0.16 + ripLines * 0.10;
      float finalAlpha = clamp(baseAlpha, 0.40, 0.92) * uOpacity * filmAlpha;
      if (uTintMix > 0.001) {
        vec3 tinted = mix(uTint * 0.52, uTint * 1.24, clamp(fresCel * 0.72 + ripLines * 0.45, 0.0, 1.0));
        col = mix(col, tinted + vec3(ripLines * 0.24 + fresCel * 0.14), uTintMix);
      }
      gl_FragColor = vec4(col, finalAlpha);
    }
  `;

  function createSurfaceMaterial(preset = 'open', opts = {}) {
    const modeVal = preset === 'open' ? 0.0 : preset === 'basin' ? 1.0 : 2.0;
    const ripPool = Array.from({ length: 6 }, () => new T.Vector4(99, 99, -99, 0));
    let ripIdx = 0;
    const uniforms = {
      uTime:       shared.uTime,
      uSunDir:     shared.uSunDir,
      uSunCol:     shared.uSunCol,
      uSkyRefl:    shared.uSkyRefl,
      uNightK:     shared.uNightK,
      uSunsetK:    shared.uSunsetK,
      uRainK:      shared.uRainK,
      uWindK:      shared.uWindK,
      uMode:       { value: modeVal },
      uShape:      { value: opts.shape ?? 0.0 },
      uTint:       { value: new T.Color(opts.tint ?? 0xffffff) },
      uTintMix:    { value: opts.tintMix ?? 0.0 },
      uDirty:      { value: opts.dirty ?? 0.0 },
      uOpacity:    { value: opts.opacity ?? 1.0 },
      uFoamRim:    { value: opts.foamRim ?? (modeVal === 1.0 ? 0.55 : 0.45) },
      uDepthScale: { value: opts.depthScale ?? (modeVal === 0.0 ? 1.35 : 1.0) },
      uWaveAmp:    { value: opts.waveAmp ?? (modeVal === 0.0 ? 0.008 : 0.0) },
      uSize:       { value: new T.Vector2(opts.width ?? 1.0, opts.depth ?? 1.0) },
      uObsCenter:  { value: new T.Vector2(opts.obsCenter ? opts.obsCenter[0] : 0, opts.obsCenter ? opts.obsCenter[1] : 0) },
      uObsRadii:   { value: new T.Vector2(opts.obsRadii ? opts.obsRadii[0] : 0, opts.obsRadii ? opts.obsRadii[1] : 0) },
      uHullCutout: { value: opts.hullCutout ?? 1.0 },
      uBreachBox:  { value: new T.Vector4(opts.breachBox ? opts.breachBox[0] : 0, opts.breachBox ? opts.breachBox[1] : 0, opts.breachBox ? opts.breachBox[2] : 0, opts.breachBox ? opts.breachBox[3] : 0) },
      uPostCenter: { value: new T.Vector2(opts.postCenter ? opts.postCenter[0] : 99, opts.postCenter ? opts.postCenter[1] : 99) },
      uPostRadius: { value: opts.postRadius ?? 0.0 },
      uRipples:    { value: ripPool },
      uFaucetWet:  { value: new T.Vector4(0, 0, 0, 0) },
      uFaucetZ:    { value: new T.Vector4(-0.96, -0.32, 0.32, 0.96) },
      uSpoutX:     { value: opts.spoutX ?? 0.0 },
    };
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms,
      vertexShader: SURFACE_VERT,
      fragmentShader: SURFACE_FRAG,
    });
    mat.userData.spawnRipple = (lx, lz, str = 0.85) => {
      ripPool[ripIdx % 6].set(lx, lz, shared.uTime.value, str);
      ripIdx++;
    };
    return mat;
  }

  function createSideMaterial(opts = {}) {
    return new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        uTime:    shared.uTime,
        uNightK:  shared.uNightK,
        uSunsetK: shared.uSunsetK,
        uSunCol:  shared.uSunCol,
        uDirty:   { value: opts.dirty ?? 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vW;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime, uNightK, uSunsetK, uDirty;
        uniform vec3 uSunCol;
        varying vec2 vUv;
        varying vec3 vW;
        void main() {
          vec3 topClean = mix(vec3(0.40, 0.78, 0.78), vec3(0.15, 0.34, 0.43), uNightK);
          vec3 botClean = mix(vec3(0.14, 0.39, 0.46), vec3(0.05, 0.14, 0.22), uNightK);
          vec3 topDirty = mix(vec3(0.36, 0.48, 0.40), vec3(0.12, 0.20, 0.19), uNightK);
          vec3 botDirty = mix(vec3(0.16, 0.26, 0.23), vec3(0.05, 0.10, 0.10), uNightK);
          vec3 col = mix(mix(botClean, botDirty, uDirty), mix(topClean, topDirty, uDirty), smoothstep(0.0, 1.0, vUv.y));
          float ray = smoothstep(0.62, 0.94, sin((vW.x + vW.z) * 1.65 + vUv.y * 2.8 + uTime * 0.45) * 0.5 + 0.5);
          col += mix(vec3(0.15, 0.24, 0.22), uSunCol * 0.22, uSunsetK) * ray * vUv.y * (1.0 - uNightK * 0.72);
          float meniscus = smoothstep(0.92, 0.995, vUv.y);
          vec3 mCol = mix(vec3(0.88, 0.98, 0.97), vec3(0.30, 0.52, 0.62), uNightK * 0.8);
          col = mix(col, mCol, meniscus * 0.78);
          gl_FragColor = vec4(col, mix(0.58, 0.40, vUv.y) + meniscus * 0.32);
        }
      `,
    });
  }

  function createFlowMaterial(opts = {}) {
    return new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        uTime:    shared.uTime,
        uNightK:  shared.uNightK,
        uSunsetK: shared.uSunsetK,
        uSunCol:  shared.uSunCol,
        uDirty:   { value: opts.dirty ?? 0.0 },
        uSpeed:   { value: opts.speed ?? 6.5 },
        uTint:    { value: new T.Color(opts.tint ?? 0xffffff) },
        uTintMix: { value: opts.tintMix ?? 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime, uNightK, uSunsetK, uDirty, uSpeed, uTintMix;
        uniform vec3 uSunCol, uTint;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          float tFlow = vUv.y * 12.0 + uTime * uSpeed;
          float rib1 = sin(vUv.x * 18.0 + sin(tFlow * 0.85) * 1.4) * 0.5 + 0.5;
          float rib2 = sin(tFlow * 2.1 + vUv.x * 9.0) * 0.5 + 0.5;
          float foam = smoothstep(0.54, 0.88, rib1 * 0.58 + rib2 * 0.52);
          float bottomSplash = smoothstep(0.28, 0.0, vUv.y);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float rim = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.2);
          vec3 baseClean = mix(vec3(0.42, 0.82, 0.88), vec3(0.15, 0.36, 0.46), uNightK);
          vec3 baseDirty = mix(vec3(0.56, 0.38, 0.22), vec3(0.22, 0.15, 0.10), uNightK);
          vec3 baseC = mix(mix(baseClean, baseDirty, uDirty), uTint * mix(1.0, 0.38, uNightK), uTintMix);
          vec3 foamClean = mix(mix(vec3(0.92, 0.99, 0.99), uSunCol, uSunsetK * 0.35), vec3(0.32, 0.52, 0.62), uNightK * 0.82);
          vec3 foamC = mix(foamClean, mix(uTint * 1.45 + vec3(0.28, 0.16, 0.12), vec3(0.95, 0.86, 0.80), 0.45), uTintMix);
          vec3 col = mix(baseC, foamC, clamp(foam * 0.42 + bottomSplash * 0.45 + rim * 0.38, 0.0, 0.82));
          float alpha = clamp(0.62 + foam * 0.18 + bottomSplash * 0.16 + rim * 0.12, 0.0, 0.90);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  let _waterLevel = (typeof shared.__busWaterLevel === 'number')
    ? shared.__busWaterLevel
    : ((window.WorldState && typeof window.WorldState.waterLevel === 'number') ? window.WorldState.waterLevel : 0.24);
  _busSetWaterLevel = (nv) => { _waterLevel = nv; };
  function setWaterLevel(v) {
    const nv = Math.max(0.02, Math.min(0.42, Number(v) || 0.24));
    _waterLevel = nv;
    if (window.WorldState) window.WorldState.waterLevel = nv;
    const sl = typeof document !== 'undefined' && document.getElementById('globalWaterSlider');
    const lb = typeof document !== 'undefined' && document.getElementById('globalWaterVal');
    if (sl && Math.abs(parseFloat(sl.value) - nv) > 0.001) sl.value = nv.toFixed(3);
    if (lb) lb.textContent = nv.toFixed(2) + 'm';
    return nv;
  }
  function getWaterLevel() {
    if (window.WorldState && typeof window.WorldState.waterLevel === 'number') return window.WorldState.waterLevel;
    return _waterLevel;
  }
  const _origSyncEnv = syncEnv;
  function syncEnvWithLevel(cfg = {}) {
    if (typeof cfg.waterLevel === 'number') _waterLevel = cfg.waterLevel;
    return _origSyncEnv(cfg);
  }

  const waterAPI = {
    version: '1.1',
    uniforms: shared,
    syncEnv: syncEnvWithLevel,
    setWaterLevel,
    getWaterLevel,
    get waterLevel() { return getWaterLevel(); },
    set waterLevel(v) { setWaterLevel(v); },
    createSurfaceMaterial,
    createSideMaterial,
    createFlowMaterial,
  };
  HKP.Water = waterAPI;
  window.HKWater = waterAPI;
})();
// === [SLOT:HK_UNIFIED_WATER_END] ===

(function installStudioWaterSyncAndSlider() {
  const W = window.HKProps && window.HKProps.Water;
  if (!W) return;

  function injectSlider() {
    const wxInner = document.querySelector('#weatherBar .wx-inner');
    if (!wxInner || document.getElementById('globalWaterSlider')) return;
    if (window.WorldState && typeof window.WorldState.waterLevel !== 'number') {
      window.WorldState.waterLevel = W.getWaterLevel();
    }
    const sep = document.createElement('span');
    sep.className = 'wx-sep';
    sep.style.cssText = 'width:1px;height:16px;background:rgba(95,120,115,0.28);margin:0 4px;display:inline-block;';
    const wrap = document.createElement('label');
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:11px;color:inherit;padding:0 4px;white-space:nowrap;cursor:pointer;';
    wrap.title = '全局河道/地下室水位（联动木舟、酒窖储物、水井等所有水体相关资产）';
    wrap.innerHTML = '<span>🌊 河道水位</span>'
      + '<input id="globalWaterSlider" type="range" min="0.02" max="0.42" step="0.01" value="' + W.getWaterLevel().toFixed(2) + '" style="width:74px;accent-color:#3a98a8;cursor:pointer;">'
      + '<span id="globalWaterVal" style="font-family:monospace;min-width:34px;text-align:right;">' + W.getWaterLevel().toFixed(2) + 'm</span>';
    wxInner.appendChild(sep);
    wxInner.appendChild(wrap);
    const sl = document.getElementById('globalWaterSlider');
    if (sl) {
      sl.addEventListener('input', (e) => {
        W.setWaterLevel(parseFloat(e.target.value));
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectSlider);
  else injectSlider();
})();


// === Shared Procedural Texture & Collider Helpers for Standalone Packs ===
(function initHKPackHelpers() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;
  function _wbRng(seed) { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  function _psRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function _psMetalTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _psRng(seed * 43 + tier * 113 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.065), Math.max(0.10, hsl.l - tier * 0.032));
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, '#' + col.clone().multiplyScalar(tier >= 2 ? 0.80 : 0.90).getHexString());
    g.addColorStop(1, '#' + col.getHexString());
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);

    // 细腻金属拉丝与纵向刷漆微肌理（杜绝任何随机圆斑/波点）
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(18,22,26,0.065)';
      ctx.fillRect(r() * 256, r() * 256, 1 + r() * 2, 18 + r() * 68);
    }

    // 接缝/边缘磨漆与自然重力锈水痕
    if (tier >= 1) {
      // 底部/边缘泛锈渐变带
      const edgeH = 18 + tier * 16;
      const eg = ctx.createLinearGradient(0, 256, 0, 256 - edgeH);
      eg.addColorStop(0, `rgba(116,58,28,${0.14 + tier * 0.12})`);
      eg.addColorStop(1, 'rgba(116,58,28,0)');
      ctx.fillStyle = eg; ctx.fillRect(0, 256 - edgeH, 256, edgeH);

      // 细长垂直重力锈水拖尾（低透明度渐隐）
      const streakN = tier === 1 ? 6 : tier === 2 ? 14 : 24;
      for (let i = 0; i < streakN; i++) {
        const sx = r() * 256, sy = r() * 180;
        const sh = 24 + r() * (tier * 28 + 20);
        const sw = 1.5 + r() * 3.5;
        const dg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
        dg.addColorStop(0, `rgba(104,50,24,${0.18 + tier * 0.08})`);
        dg.addColorStop(0.5, `rgba(122,64,32,${0.10 + tier * 0.05})`);
        dg.addColorStop(1, 'rgba(110,54,26,0)');
        ctx.fillStyle = dg; ctx.fillRect(sx, sy, sw, sh);
      }
    }
    // T2/T3: 锯齿状剥漆小块（靠边缘与折角集中，露灰白底漆 + 深锈核心，绝非波点）
    if (tier >= 2) {
      const chipN = tier === 2 ? 5 : 11;
      for (let i = 0; i < chipN; i++) {
        // 偏向四边或接缝带分布
        const onEdge = r() > 0.32;
        const cx = onEdge ? (r() > 0.5 ? r() * 34 : 222 + r() * 34) : 34 + r() * 188;
        const cy = r() * 256;
        const rx = 5 + r() * (tier >= 3 ? 13 : 8);
        const ry = 4 + r() * (tier >= 3 ? 16 : 9);
        ctx.beginPath();
        const segs = 7;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const rr = 0.55 + r() * 0.6;
          const px = cx + Math.cos(a) * rx * rr, py = cy + Math.sin(a) * ry * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(182,186,184,0.42)'; // 浅灰底漆边
        ctx.fill();
        ctx.fillStyle = `rgba(98,48,24,${0.48 + r() * 0.25})`; // 氧化铁芯
        ctx.beginPath();
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const rr = 0.35 + r() * 0.45;
          const px = cx + Math.cos(a) * rx * rr, py = cy + Math.sin(a) * ry * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _psSteelSlideTex(seed, tier) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _psRng(seed * 67 + tier * 97);
    // 拉丝不锈钢底色（中央被常年磨亮，两侧微暗）
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, tier >= 3 ? '#879194' : '#a0acb0');
    g.addColorStop(0.5, tier >= 3 ? '#adb6b8' : '#ccd5d8');
    g.addColorStop(1, tier >= 3 ? '#858f92' : '#9ca8ac');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    // 纵向滑磨拉丝高光丝
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = r() > 0.45 ? 'rgba(255,255,255,0.13)' : 'rgba(42,50,54,0.08)';
      ctx.fillRect(r() * 256, r() * 256, 28 + r() * 90, 0.8 + r() * 1.4);
    }
    // 仅在滑道左右接缝边缘积累细微雨水锈痕与灰渍（绝不在中央画糊状棕块！）
    if (tier >= 1) {
      const band = 14 + tier * 11;
      const topG = ctx.createLinearGradient(0, 0, 0, band);
      topG.addColorStop(0, `rgba(112,62,32,${0.18 + tier * 0.14})`);
      topG.addColorStop(1, 'rgba(112,62,32,0)');
      ctx.fillStyle = topG; ctx.fillRect(0, 0, 256, band);
      const botG = ctx.createLinearGradient(0, 256, 0, 256 - band);
      botG.addColorStop(0, `rgba(112,62,32,${0.18 + tier * 0.14})`);
      botG.addColorStop(1, 'rgba(112,62,32,0)');
      ctx.fillStyle = botG; ctx.fillRect(0, 256 - band, 256, band);
      // 细微横向雨水氧化细丝
      for (let i = 0; i < tier * 8; i++) {
        const y = r() > 0.5 ? r() * (band * 1.3) : 256 - r() * (band * 1.3);
        ctx.fillStyle = `rgba(98,52,26,${0.16 + r() * 0.18})`;
        ctx.fillRect(r() * 200, y, 16 + r() * 55, 1.2 + r() * 2.0);
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _psWoodTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _psRng(seed * 59 + tier * 137 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.07), Math.max(0.10, hsl.l - tier * 0.05));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = r() > 0.45 ? 'rgba(35,22,12,0.12)' : 'rgba(235,215,180,0.07)';
      ctx.fillRect(0, r() * 256, 256, 1 + r() * 3.5);
    }
    // 木纹裂隙与潮湿霉斑
    if (tier >= 1) {
      for (let i = 0; i < tier * 8; i++) {
        ctx.strokeStyle = `rgba(32,20,12,${0.28 + tier * 0.14})`;
        ctx.lineWidth = 1 + r() * 1.5;
        const y = r() * 256, x = r() * 180;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 25 + r() * 60, y + (r() - 0.5) * 6); ctx.stroke();
      }
    }
    if (tier >= 2) {
      for (let i = 0; i < tier * 10; i++) {
        ctx.fillStyle = r() > 0.5 ? `rgba(54,74,40,${0.18 + r() * 0.25})` : `rgba(42,36,30,${0.18 + r() * 0.24})`;
        ctx.beginPath(); ctx.ellipse(r() * 256, r() * 256, 6 + r() * 18, 4 + r() * 10, r(), 0, Math.PI * 2); ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _psStoneTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _psRng(seed * 71 + tier * 151 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.02), Math.max(0.14, hsl.l - tier * 0.04));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(28,30,28,0.12)';
      ctx.fillRect(r() * 256, r() * 256, 1.5 + r() * 3, 1.5 + r() * 3);
    }
    // 自然柔边青苔渐变（聚集于缝隙与底边，彻底杜绝大绿圆点/斑点狗质感）
    if (tier >= 1) {
      const botMoss = ctx.createLinearGradient(0, 256, 0, 178 - tier * 20);
      botMoss.addColorStop(0, `rgba(64,88,46,${0.18 + tier * 0.12})`);
      botMoss.addColorStop(0.55, `rgba(74,96,52,${0.06 + tier * 0.05})`);
      botMoss.addColorStop(1, 'rgba(74,96,52,0)');
      ctx.fillStyle = botMoss; ctx.fillRect(0, 0, 256, 256);

      const mossClusters = tier === 1 ? 3 : tier === 2 ? 6 : 10;
      for (let i = 0; i < mossClusters; i++) {
        const mx = r() * 256;
        const my = r() > 0.3 ? (168 + r() * 82) : (r() * 72);
        const mr = 14 + r() * (10 + tier * 6);
        const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
        mg.addColorStop(0, `rgba(58,82,42,${0.22 + tier * 0.10})`);
        mg.addColorStop(0.6, `rgba(72,96,50,${0.09 + tier * 0.04})`);
        mg.addColorStop(1, 'rgba(72,96,50,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      }
    }
    // T2/T3 石材风化裂纹
    if (tier >= 2) {
      ctx.strokeStyle = `rgba(34,34,30,${0.32 + tier * 0.14})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < tier * 4; i++) {
        let x = r() * 256, y = r() * 256;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _psLeafyVine(parent, pts, rnd, leafScale = 1.0) {
    const stemMat = toon(0x4a492e);
    const leafMats = [toon(0x3f6433, { side: T.DoubleSide }), toon(0x527a3f, { side: T.DoubleSide }), toon(0x304d27, { side: T.DoubleSide })];
    const sh = new T.Shape();
    sh.moveTo(0, 0); sh.quadraticCurveTo(0.026, 0.026, 0, 0.068); sh.quadraticCurveTo(-0.026, 0.026, 0, 0);
    const leafGeo = new T.ShapeGeometry(sh, 4);
    curve(parent, stemMat, pts, 0.010 * leafScale, Math.max(12, pts.length * 2), 6);
    for (let k = 1; k < pts.length; k++) {
      const p = pts[k];
      const cnt = k < pts.length - 1 ? 3 : 2;
      for (let l = 0; l < cnt; l++) {
        const lm = mesh(leafGeo, leafMats[(k + l) % 3], parent, true, false);
        const a = rnd() * Math.PI * 2;
        lm.position.set(p[0] + Math.cos(a) * 0.010, p[1] + (l - 1) * 0.018, p[2] + Math.sin(a) * 0.010);
        lm.rotation.set(0.45 + rnd() * 0.55, a, (rnd() - 0.5) * 0.8);
        const sc = (0.8 + rnd() * 0.55) * leafScale;
        lm.scale.set(sc, sc, sc);
      }
    }
  }

  function _psBindColliders(root, colliders) {
    HKP.bindColliders(root, colliders);
  }

  function _psTag(obj, tag) {
    obj.traverse(c => { if (c.isMesh) c.userData.interactTag = tag; });
  }



  // 1. 公园破损双人秋千架（parkSwing · v3.0 精修版：消除 M.wood 白模/4 态断链演化/5 部件/双秋千独立单摆物理/11 精准碰撞体）
  function _slRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function _slMetalTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _slRng(seed * 41 + tier * 107 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.05), Math.max(0.11, hsl.l - tier * 0.028));
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, '#' + col.clone().multiplyScalar(tier >= 2 ? 0.82 : 0.91).getHexString());
    g.addColorStop(0.55, '#' + col.getHexString());
    g.addColorStop(1, '#' + col.clone().multiplyScalar(1.04).getHexString());
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    // 细腻金属拉丝纹理
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(18,22,26,0.055)';
      ctx.fillRect(r() * 256, r() * 256, 0.8 + r() * 1.4, 24 + r() * 84);
    }
    if (tier >= 1) {
      // 底部与接缝柔和氧化暗边（避免大块棕色斑点）
      const edgeH = 16 + tier * 14;
      const eg = ctx.createLinearGradient(0, 256, 0, 256 - edgeH);
      eg.addColorStop(0, `rgba(92,52,28,${0.12 + tier * 0.10})`);
      eg.addColorStop(1, 'rgba(92,52,28,0)');
      ctx.fillStyle = eg; ctx.fillRect(0, 256 - edgeH, 256, edgeH);
      // 细微雨水流挂痕迹
      for (let i = 0; i < tier * 7; i++) {
        const sx = r() * 256, sy = r() * 140, sh = 30 + r() * (tier * 32 + 24);
        const dg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
        dg.addColorStop(0, `rgba(88,54,32,${0.13 + tier * 0.05})`);
        dg.addColorStop(1, 'rgba(88,54,32,0)');
        ctx.fillStyle = dg; ctx.fillRect(sx, sy, 1.0 + r() * 2.0, sh);
      }
    }
    if (tier >= 2) {
      // 仅在边缘与接缝处出现细腻微锈点与划痕，彻底消除面板中央大块棕斑
      const specks = tier === 2 ? 14 : 28;
      for (let i = 0; i < specks; i++) {
        const onEdge = r() > 0.22;
        const cx = onEdge ? (r() > 0.5 ? r() * 22 : 234 + r() * 22) : 24 + r() * 208;
        const cy = onEdge ? r() * 256 : (r() > 0.5 ? r() * 26 : 210 + r() * 46);
        const rw = 1.6 + r() * (tier >= 3 ? 4.2 : 2.6);
        const rh = 2.0 + r() * (tier >= 3 ? 6.5 : 3.5);
        ctx.fillStyle = `rgba(96,52,28,${0.26 + r() * 0.24})`;
        ctx.fillRect(cx, cy, rw, rh);
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _slWoodTex(seed, tier, baseHex, vertical = false) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _slRng(seed * 53 + tier * 131 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.065), Math.max(0.10, hsl.l - tier * 0.045));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = r() > 0.45 ? 'rgba(30,18,10,0.12)' : 'rgba(235,215,180,0.065)';
      if (vertical) ctx.fillRect(r() * 256, 0, 1 + r() * 3.5, 256);
      else ctx.fillRect(0, r() * 256, 256, 1 + r() * 3.5);
    }
    if (tier >= 1) {
      for (let i = 0; i < tier * 9; i++) {
        ctx.strokeStyle = `rgba(30,18,10,${0.26 + tier * 0.14})`;
        ctx.lineWidth = 1 + r() * 1.4;
        const x = r() * 220, y = r() * 220;
        ctx.beginPath();
        if (vertical) { ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 6, y + 28 + r() * 64); }
        else { ctx.moveTo(x, y); ctx.lineTo(x + 28 + r() * 64, y + (r() - 0.5) * 6); }
        ctx.stroke();
      }
    }
    if (tier >= 2) {
      const botG = ctx.createLinearGradient(0, 256, 0, 170 - tier * 16);
      botG.addColorStop(0, `rgba(52,72,38,${0.18 + tier * 0.10})`);
      botG.addColorStop(1, 'rgba(52,72,38,0)');
      ctx.fillStyle = botG; ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _slLacquerTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _slRng(seed * 67 + tier * 139 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0.18, hsl.s - tier * 0.10), Math.max(0.18, hsl.l - tier * 0.035));
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, '#' + col.clone().multiplyScalar(tier >= 2 ? 0.78 : 0.90).getHexString());
    g.addColorStop(1, '#' + col.getHexString());
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,230,210,0.05)' : 'rgba(40,12,8,0.08)';
      ctx.fillRect(r() * 256, 0, 1.5 + r() * 3, 256);
    }
    if (tier >= 2) {
      // 锯齿状剥漆露出灰白旧木芯（自然长条沿木纹剥落）
      const chips = tier === 2 ? 9 : 22;
      for (let i = 0; i < chips; i++) {
        const cx = r() * 256, cy = r() * 256;
        const w = 5 + r() * (tier >= 3 ? 14 : 8), h = 18 + r() * (tier >= 3 ? 52 : 28);
        ctx.fillStyle = `rgba(148,132,108,${0.48 + r() * 0.34})`;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + w * 0.7, cy + h * 0.25);
        ctx.lineTo(cx + w, cy + h * 0.72);
        ctx.lineTo(cx + w * 0.3, cy + h);
        ctx.lineTo(cx - w * 0.2, cy + h * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      const mossG = ctx.createLinearGradient(0, 256, 0, 192 - tier * 16);
      mossG.addColorStop(0, `rgba(58,82,42,${0.22 + tier * 0.11})`);
      mossG.addColorStop(1, 'rgba(58,82,42,0)');
      ctx.fillStyle = mossG; ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _slStoneTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _slRng(seed * 73 + tier * 149 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.02), Math.max(0.14, hsl.l - tier * 0.04));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(28,30,28,0.12)';
      ctx.fillRect(r() * 256, r() * 256, 1.5 + r() * 3, 1.5 + r() * 3);
    }
    if (tier >= 1) {
      const botMoss = ctx.createLinearGradient(0, 256, 0, 180 - tier * 18);
      botMoss.addColorStop(0, `rgba(62,86,44,${0.18 + tier * 0.12})`);
      botMoss.addColorStop(1, 'rgba(62,86,44,0)');
      ctx.fillStyle = botMoss; ctx.fillRect(0, 0, 256, 256);
    }
    if (tier >= 2) {
      ctx.strokeStyle = `rgba(34,34,30,${0.32 + tier * 0.14})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < tier * 4; i++) {
        let x = r() * 256, y = r() * 256;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 32; y += (r() - 0.5) * 32; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _slLeafyVine(parent, pts, rnd, leafScale = 1.0) {
    const stemMat = toon(0x4a492e);
    const leafMats = [toon(0x3f6433, { side: T.DoubleSide }), toon(0x527a3f, { side: T.DoubleSide }), toon(0x304d27, { side: T.DoubleSide })];
    const sh = new T.Shape();
    sh.moveTo(0, 0); sh.quadraticCurveTo(0.026, 0.026, 0, 0.068); sh.quadraticCurveTo(-0.026, 0.026, 0, 0);
    const leafGeo = new T.ShapeGeometry(sh, 4);
    curve(parent, stemMat, pts, 0.011 * leafScale, Math.max(12, pts.length * 2), 6);
    for (let k = 1; k < pts.length; k++) {
      const p = pts[k];
      const cnt = k < pts.length - 1 ? 3 : 2;
      for (let l = 0; l < cnt; l++) {
        const lm = mesh(leafGeo, leafMats[(k + l) % 3], parent, true, false);
        const a = rnd() * Math.PI * 2;
        lm.position.set(p[0] + Math.cos(a) * 0.012, p[1] + (l - 1) * 0.020, p[2] + Math.sin(a) * 0.012);
        lm.rotation.set(0.45 + rnd() * 0.55, a, (rnd() - 0.5) * 0.8);
        const sc = (0.85 + rnd() * 0.55) * leafScale;
        lm.scale.set(sc, sc, sc);
      }
    }
  }

  function _slGlowSprite(hexColor, size = 0.65) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const col = new T.Color(hexColor);
    const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
    const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, `rgba(${r},${g},${b},0.92)`);
    gr.addColorStop(0.45, `rgba(${r},${g},${b},0.35)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
    const sp = new T.Sprite(mat);
    sp.scale.set(size, size, 1);
    return { sprite: sp, mat };
  }

  function _slBindColliders(root, colliders) {
    HKP.bindColliders(root, colliders);
  }

  function _slTag(obj, tag) {
    obj.traverse(c => { if (c.isMesh) c.userData.interactTag = tag; });
  }

  // ==========================================================================
  // 1. 明神朱红鸟居（toriiGate · v1.0 精修版：5 部件 / 剥漆朱红纹理 / 注连绳纸垂物理摇曳 / T3 断贯落木与有叶藤蔓）
  // ==========================================================================
  function _iwRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function _iwPlankTex(seed, tier, baseHex, planks = 6, vertical = false) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _iwRng(seed * 53 + tier * 131 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.065), Math.max(0.09, hsl.l - tier * 0.042));
    ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, 256, 256);
    const step = 256 / planks;
    for (let p = 0; p < planks; p++) {
      const shade = (r() - 0.5) * 0.12;
      ctx.fillStyle = shade > 0 ? `rgba(255,235,205,${shade.toFixed(3)})` : `rgba(24,14,8,${(-shade).toFixed(3)})`;
      if (vertical) ctx.fillRect(p * step, 0, step, 256);
      else ctx.fillRect(0, p * step, 256, step);
      // 木板拼接缝 + 铜钉点
      ctx.fillStyle = 'rgba(22,12,6,0.42)';
      if (vertical) ctx.fillRect(p * step, 0, 2, 256);
      else ctx.fillRect(0, p * step, 256, 2);
      ctx.fillStyle = 'rgba(42,32,24,0.52)';
      for (const np of [24, 128, 232]) {
        if (vertical) { ctx.beginPath(); ctx.arc(p * step + step * 0.5, np, 2.0, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(np, p * step + step * 0.5, 2.0, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = r() > 0.45 ? 'rgba(28,16,8,0.09)' : 'rgba(240,222,192,0.05)';
      if (vertical) ctx.fillRect(r() * 256, 0, 1 + r() * 2.4, 256);
      else ctx.fillRect(0, r() * 256, 256, 1 + r() * 2.4);
    }
    if (tier >= 2) {
      const moss = ctx.createLinearGradient(0, 256, 0, 172 - tier * 16);
      moss.addColorStop(0, `rgba(46,70,34,${0.20 + tier * 0.10})`);
      moss.addColorStop(1, 'rgba(46,70,34,0)');
      ctx.fillStyle = moss; ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _iwMetalTex(seed, tier, baseHex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = _iwRng(seed * 41 + tier * 107 + baseHex);
    const col = new T.Color(baseHex);
    const hsl = {}; col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0, hsl.s - tier * 0.055), Math.max(0.10, hsl.l - tier * 0.030));
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, '#' + col.clone().multiplyScalar(tier >= 2 ? 0.80 : 0.90).getHexString());
    g.addColorStop(0.55, '#' + col.getHexString());
    g.addColorStop(1, '#' + col.clone().multiplyScalar(1.05).getHexString());
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(18,22,26,0.05)';
      ctx.fillRect(r() * 256, r() * 256, 0.8 + r() * 1.4, 24 + r() * 78);
    }
    if (tier >= 1) {
      const eg = ctx.createLinearGradient(0, 256, 0, 224 - tier * 14);
      eg.addColorStop(0, `rgba(92,50,24,${0.14 + tier * 0.10})`);
      eg.addColorStop(1, 'rgba(92,50,24,0)');
      ctx.fillStyle = eg; ctx.fillRect(0, 0, 256, 256);
    }
    if (tier >= 2) {
      for (let i = 0; i < (tier === 2 ? 14 : 30); i++) {
        const onEdge = r() > 0.22;
        const cx = onEdge ? (r() > 0.5 ? r() * 20 : 236 + r() * 20) : 20 + r() * 216;
        const cy = onEdge ? r() * 256 : (r() > 0.5 ? r() * 22 : 210 + r() * 46);
        ctx.fillStyle = `rgba(98,50,24,${0.26 + r() * 0.26})`;
        ctx.fillRect(cx, cy, 1.5 + r() * 3.8, 2.0 + r() * 5.2);
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _iwBindColliders(root, colliders) {
    HKP.bindColliders(root, colliders);
  }

  function _iwTag(obj, tag) {
    obj.traverse(c => { if (c.isMesh) c.userData.interactTag = tag; });
  }

  // ==========================================================================
  // 1. 昭和河道和船木舟与系泊木桩（woodenRowboat · v2.0 精修重制）
  //    修复船艏铁环外置+缆绳零穿帮、鱼鳞杉木拼板+船底垫板+U形黄铜桨架、T3 右舷破洞断肋+断坐板+折桨
  // ==========================================================================
  function _aRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function _toonMat(color, extra) {
    return HKP.makeWeatheredMat(color, Object.assign({ seed: 101, weathering: 0.15, style: 'paint', noSnow: true }, extra || {}));
  }

  // --------------------------------------------------------------------------
  // 1. 昭和玻璃牛乳瓶小组件（milkBottle）
  //    variants: wholeMilk | lowFatMilk | coffeeMilk | emptyBottle
  // --------------------------------------------------------------------------
  function buildMilkBottle(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.25;
    const _rawV = opts.flavor || opts.variant || 'milkBottle';
    const _milkFlavors = ['wholeMilk', 'lowFatMilk', 'coffeeMilk', 'emptyBottle'];
    const variant = _milkFlavors.includes(_rawV)
      ? _rawV
      : _milkFlavors[Math.abs(Math.imul(Math.floor(seed), 2654435761) >>> 0) % _milkFlavors.length];
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, `prop_milkBottle_${variant}_t${tier}`);
    const glassG = new T.Group(); glassG.name = 'glass'; root.add(glassG);
    const liquidG = new T.Group(); liquidG.name = 'liquid'; root.add(liquidG);
    const capG = new T.Group(); capG.name = 'cap'; root.add(capG);

    const H = 0.172;
    const cfg = variant === 'lowFatMilk'
      ? { liquid: 0xf0f6fa, cap: 0x2a66a8, hood: '#2a66a8', label: '低脂肪', sub: '光坂牛乳' }
      : variant === 'coffeeMilk'
      ? { liquid: 0x9b683e, cap: 0x7a4822, hood: '#7a4822', label: 'コーヒー', sub: '光坂珈琲' }
      : variant === 'emptyBottle'
      ? { liquid: null,     cap: 0xc8382c, hood: '#c8382c', label: '特選鮮乳', sub: '光坂牛乳' }
      : { liquid: 0xfbf6e8, cap: 0xc8382c, hood: '#c8382c', label: '特選鮮乳', sub: '光坂牛乳' };

    // 1) 雕塑感昭和 180ml 玻璃瓶轮廓（圆底、直腰、柔肩、细颈、外翻瓶口唇边）
    const pts = [
      new T.Vector2(0.000, 0.000),
      new T.Vector2(0.025, 0.000),
      new T.Vector2(0.0285, 0.008),
      new T.Vector2(0.0285, 0.095),
      new T.Vector2(0.0255, 0.114),
      new T.Vector2(0.0175, 0.132),
      new T.Vector2(0.0155, 0.156),
      new T.Vector2(0.0195, 0.163),
      new T.Vector2(0.0195, 0.171),
      new T.Vector2(0.0145, 0.171),
    ];
    const glassGeo = new T.LatheGeometry(pts, 20);
    const glassMat = new T.MeshToonMaterial({
      color: tier >= 2 ? 0xd8e2de : 0xeef7f9,
      transparent: true,
      opacity: variant === 'emptyBottle' ? 0.42 : 0.34,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const glassMesh = new T.Mesh(glassGeo, glassMat);
    glassMesh.castShadow = true;
    glassG.add(glassMesh);

    // 2) 瓶身环绕复古印刷贴标（光坂牛乳）
    const lblMat = HKP.makePrintMat(`milk_lbl_${variant}_${tier}`, 192, 96, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = tier >= 2 ? 'rgba(235,226,204,0.90)' : 'rgba(248,244,232,0.95)';
      g.fillRect(0, 10, w, h - 20);
      g.fillStyle = cfg.hood;
      g.fillRect(0, 10, w, 14);
      g.fillRect(0, h - 18, w, 8);
      g.fillStyle = cfg.hood;
      g.font = 'bold 26px sans-serif';
      g.textAlign = 'center';
      g.fillText(cfg.sub, w * 0.5, 52);
      g.fillStyle = '#364452';
      g.font = 'bold 14px sans-serif';
      g.fillText(`${cfg.label} · 180ml`, w * 0.5, 72);
    }, { noSnow: true, transparent: true });
    const lblGeo = new T.CylinderGeometry(0.0294, 0.0294, 0.058, 20, 1, true);
    const lblMesh = new T.Mesh(lblGeo, lblMat);
    lblMesh.position.y = 0.056;
    glassG.add(lblMesh);

    // 3) 内部乳白/咖啡牛奶液柱
    if (cfg.liquid !== null) {
      const liqPts = [
        new T.Vector2(0.000, 0.005),
        new T.Vector2(0.0252, 0.005),
        new T.Vector2(0.0252, 0.095),
        new T.Vector2(0.0222, 0.112),
        new T.Vector2(0.0145, 0.132),
        new T.Vector2(0.0132, 0.146),
        new T.Vector2(0.000, 0.146),
      ];
      const liqGeo = new T.LatheGeometry(liqPts, 18);
      const liqMat = new T.MeshToonMaterial({ color: cfg.liquid });
      const liqMesh = new T.Mesh(liqGeo, liqMat);
      liqMesh.castShadow = true;
      liquidG.add(liqMesh);
    }

    // 4) 瓶口厚纸封盖 + 复古防尘纸罩与橡皮筋（空瓶不带纸罩）
    if (variant !== 'emptyBottle') {
      const capMat = _toonMat(cfg.cap, { seed: seed + 3, weathering: weathering * 0.4 });
      const capDisk = new T.Mesh(new T.CylinderGeometry(0.0185, 0.0185, 0.006, 16), capMat);
      capDisk.position.y = 0.172;
      capG.add(capDisk);
      // 皱褶防尘纸罩
      const hoodMat = _toonMat(0xf4eee0, { seed: seed + 7, weathering: weathering * 0.5 });
      const hoodGeo = new T.CylinderGeometry(0.020, 0.0255, 0.028, 16, 1, true);
      const hoodMesh = new T.Mesh(hoodGeo, hoodMat);
      hoodMesh.position.y = 0.160;
      capG.add(hoodMesh);
      const hoodTop = new T.Mesh(new T.CircleGeometry(0.020, 16), capMat);
      hoodTop.rotation.x = -Math.PI * 0.5;
      hoodTop.position.y = 0.1745;
      capG.add(hoodTop);
      // 束口细橡皮筋
      const band = new T.Mesh(new T.TorusGeometry(0.0218, 0.0018, 8, 18), capMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = 0.156;
      capG.add(band);
    }

    root.userData.colliders = [
      HKP.colliderCylinder('milk_bottle', [0, 0, 0], [0, H, 0], 0.0295),
    ];
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { glass: glassG, liquid: liquidG, cap: capG }, 'atomic_components/milkBottle', seed, weathering);
  }

  // --------------------------------------------------------------------------
  // 2. 昭和蔬果生鲜小组件（produceItems）
  //    variants: mikan | cabbage | apple | daikon
  // --------------------------------------------------------------------------
  function _createBarrelMeshRig(parentG, opts = {}) {
    const seed = opts.seed ?? 101;
    const tier = opts.tier ?? 1;
    const withSpigot = !!opts.withSpigot;
    const sprungHoop = !!opts.sprungHoop;
    const staveMat = new T.MeshToonMaterial({ map: _iwPlankTex(seed, tier, 0x764c2c, 12, true), color: 0xffffff, side: T.DoubleSide });
    const lidMat   = new T.MeshToonMaterial({ map: _iwPlankTex(seed + 3, tier, 0x6e4728, 5, false), color: 0xffffff, side: T.DoubleSide });
    const palMat   = new T.MeshToonMaterial({ map: _iwPlankTex(seed + 7, tier, 0x5f4a34, 4, false), color: 0xffffff });
    const ironMat  = new T.MeshToonMaterial({ map: _iwMetalTex(seed + 13, tier, 0x33373b), color: 0xffffff });
    const brassMat = new T.MeshToonMaterial({ map: _iwMetalTex(seed + 19, tier, 0xc49c4a), color: 0xffffff });
    const brassDarkMat = new T.MeshToonMaterial({ map: _iwMetalTex(seed + 23, Math.min(3, tier + 1), 0x8f6b2c), color: 0xffffff });

    // 顶/底对称双内壁折边（彻底修复倒地横躺时底端面透视穿帮！）
    const wallPts = [
      new T.Vector2(0.186, 0.038), new T.Vector2(0.186, 0.0), new T.Vector2(0.194, 0.0),
      new T.Vector2(0.204, 0.025), new T.Vector2(0.240, 0.18), new T.Vector2(0.256, 0.35),
      new T.Vector2(0.240, 0.52),  new T.Vector2(0.204, 0.675), new T.Vector2(0.194, 0.70),
      new T.Vector2(0.186, 0.70),  new T.Vector2(0.186, 0.662),
    ];
    const wallGeo = new T.LatheGeometry(wallPts, 32);
    const solidLidGeo = new T.CylinderGeometry(0.188, 0.188, 0.016, 32);

    const bg = group(parentG, opts.x || 0, opts.y || 0, opts.z || 0);
    const wm = mesh(wallGeo, staveMat, bg, true, true);
    outline(wm, lineInk, 36);
    // 实体加厚顶盖与底盖（零背面剔除透视！）
    const topLid = mesh(solidLidGeo, lidMat, bg, false, true);
    topLid.position.y = 0.664;
    const botLid = mesh(solidLidGeo, lidMat, bg, false, true);
    botLid.position.y = 0.032;
    // 桶口木栓塞
    cylinder(bg, palMat, [0.06, 0.670, 0.05], [0.06, 0.688, 0.05], 0.018, 10);
    // 4 道锻铁箍（32 段贴合桶腹 + 搭扣铆钉片）
    for (const [hi, [hy, hr]] of [[0.065, 0.214], [0.22, 0.249], [0.48, 0.249], [0.635, 0.214]].entries()) {
      const hoop = mesh(new T.CylinderGeometry(hr, hr, 0.026, 32, 1, true), ironMat, bg, true, true);
      hoop.position.y = hy;
      if (sprungHoop && hi === 2) { hoop.rotation.z = 0.12; hoop.position.y = hy - 0.03; }
      box(bg, ironMat, 0, hy, hr + 0.004, 0.030, 0.028, 0.007);
    }
    if (withSpigot) {
      const spY = 0.155;
      const spG = group(bg, 0, spY, 0.232);
      const flange = mesh(new T.CylinderGeometry(0.025, 0.029, 0.012, 16), brassDarkMat, spG, true, true);
      flange.rotation.x = Math.PI / 2; flange.position.z = 0.004;
      for (const [rx, ry] of [[-0.016, 0.016], [0.016, 0.016], [-0.016, -0.016], [0.016, -0.016]]) {
        const rv = mesh(new T.SphereGeometry(0.0028, 6, 6), brassMat, spG, false, false);
        rv.position.set(rx, ry, 0.011);
      }
      const neck = mesh(new T.CylinderGeometry(0.012, 0.016, 0.072, 14), brassMat, spG, true, true);
      neck.rotation.x = Math.PI / 2; neck.position.z = 0.042;
      const collar = mesh(new T.TorusGeometry(0.0145, 0.0032, 8, 16), brassDarkMat, spG, false, false);
      collar.position.z = 0.026;
      const valveBody = mesh(new T.CylinderGeometry(0.014, 0.013, 0.036, 14), brassDarkMat, spG, true, true);
      valveBody.position.set(0, 0.004, 0.052);
      const hexNut = mesh(new T.CylinderGeometry(0.011, 0.011, 0.009, 6), brassMat, spG, true, false);
      hexNut.position.set(0, 0.024, 0.052);
      const elbow = mesh(new T.SphereGeometry(0.0115, 10, 8), brassMat, spG, true, false);
      elbow.position.set(0, 0, 0.086);
      const spout = mesh(new T.CylinderGeometry(0.0105, 0.0075, 0.044, 14), brassMat, spG, true, true);
      spout.position.set(0, -0.022, 0.086);
      const nozzleLip = mesh(new T.TorusGeometry(0.0080, 0.0020, 8, 14), brassDarkMat, spG, false, false);
      nozzleLip.rotation.x = Math.PI / 2; nozzleLip.position.set(0, -0.043, 0.086);
      const handleG = group(spG, 0, 0.036, 0.052);
      const stem = mesh(new T.CylinderGeometry(0.0048, 0.0056, 0.020, 10), brassMat, handleG, true, false);
      stem.position.y = -0.004;
      const bar = mesh(new T.CylinderGeometry(0.0046, 0.0046, 0.056, 10), brassMat, handleG, true, false);
      bar.rotation.z = Math.PI / 2; bar.position.y = 0.006;
      for (const kx of [-0.028, 0.028]) {
        const knob = mesh(new T.SphereGeometry(0.0068, 8, 8), brassDarkMat, handleG, false, false);
        knob.position.set(kx, 0.006, 0);
      }
      bg.userData.tapHandle = handleG;
    }
    return bg;
  }

  function buildCellarOakBarrel(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'spigotBarrel';
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, `prop_oakbarrel_${variant}_t${tier}`);
    const bodyG = group(root, 0, 0, 0, 'barrel');
    const waterG = group(root, 0, 0, 0, 'water');

    const isHoriz = variant === 'horizontalBarrel';
    const withSpigot = variant !== 'plainBarrel';
    const bg = _createBarrelMeshRig(bodyG, { seed, tier, withSpigot: withSpigot && !isHoriz, sprungHoop: tier >= 3 });
    let isFilled = typeof opts.filled === 'boolean' ? opts.filled : (tier < 3);

    if (isHoriz) {
      // 卧式高精橡木桶：沿 X 轴横卧在双雕花槽口橡木托架上，前桶底配铜龙头与黄铜阀柄
      bg.rotation.z = Math.PI * 0.5;
      bg.position.set(0.35, 0.355, 0);
      const cradleG = group(bodyG, 0, 0, 0, 'oakCradle');
      const crWood = new T.MeshToonMaterial({ map: _iwPlankTex(seed + 41, tier, 0x6b4728, 4, false), color: 0xffffff });
      const crDark = new T.MeshToonMaterial({ color: tier >= 3 ? 0x3b2c1e : 0x523924, gradientMap: toonRamp });
      for (const cx of [-0.21, 0.21]) {
        // 左右双阶梯凹槽木枕
        box(cradleG, crWood, cx, 0.052, 0, 0.072, 0.104, 0.48, true);
        box(cradleG, crWood, cx, 0.132, -0.175, 0.072, 0.092, 0.11, true);
        box(cradleG, crWood, cx, 0.132,  0.175, 0.072, 0.092, 0.11, true);
        // 凹槽斜楔块贴合桶腹弧度
        const wL = box(cradleG, crDark, cx, 0.118, -0.115, 0.068, 0.064, 0.064, true); wL.rotation.x =  0.48;
        const wR = box(cradleG, crDark, cx, 0.118,  0.115, 0.068, 0.064, 0.064, true); wR.rotation.x = -0.48;
      }
      // 底部纵向连梁
      for (const cz of [-0.175, 0.175]) {
        box(cradleG, crDark, 0, 0.044, cz, 0.50, 0.048, 0.046, true);
      }
      // 前桶底铜龙头（x = +0.35 处向外伸出）
      const brassSp = new T.MeshToonMaterial({ color: tier >= 3 ? 0x6b5b3e : 0xc69a42, gradientMap: toonRamp });
      cylinder(cradleG, brassSp, [0.34, 0.255, 0], [0.435, 0.255, 0], 0.015, 10);
      cylinder(cradleG, brassSp, [0.425, 0.255, 0], [0.425, 0.212, 0], 0.011, 8);
      box(cradleG, brassSp, 0.405, 0.285, 0, 0.012, 0.036, 0.048, true);
    }

    // 真实 HKProps.Water 红酒流柱（仅装填酒水且拧开龙头时流出）
    const wineFlowMat = HKP.Water.createFlowMaterial({ speed: 8.5, tint: 0x6e1812, tintMix: 0.88 });
    const streamMesh = new T.Mesh(new T.CylinderGeometry(0.0036, 0.0046, isHoriz ? 0.20 : 0.112, 10, 1, true), wineFlowMat);
    streamMesh.position.set(isHoriz ? 0.425 : 0, isHoriz ? 0.112 : 0.056, isHoriz ? 0 : 0.318);
    streamMesh.visible = false;
    waterG.add(streamMesh);

    const cols = isHoriz ? [
      { type: 'cylinder', tag: 'trunk', a: [-0.35, 0.355, 0], b: [0.35, 0.355, 0], radius: 0.248, radialSegs: 16 },
      { type: 'box', tag: 'bough', center: [-0.21, 0.09, 0], size: [0.08, 0.18, 0.49] },
      { type: 'box', tag: 'bough', center: [ 0.21, 0.09, 0], size: [0.08, 0.18, 0.49] },
      { type: 'cylinder', tag: 'branch', a: [0.34, 0.255, 0], b: [0.44, 0.255, 0], radius: 0.024, radialSegs: 8 },
    ] : [
      { type: 'frustum',  tag: 'trunk', a: [0, 0, 0],    b: [0, 0.22, 0], rA: 0.195, rB: 0.248, radialSegs: 16, bindTo: bg },
      { type: 'cylinder', tag: 'trunk', a: [0, 0.22, 0], b: [0, 0.48, 0], radius: 0.248, radialSegs: 16, bindTo: bg },
      { type: 'frustum',  tag: 'trunk', a: [0, 0.48, 0], b: [0, 0.70, 0], rA: 0.248, rB: 0.195, radialSegs: 16, bindTo: bg },
    ];
    if (withSpigot && !isHoriz) cols.push({ type: 'cylinder', tag: 'branch', a: [0, 0.155, 0.23], b: [0, 0.155, 0.33], radius: 0.026, radialSegs: 8, bindTo: bg });
    _iwBindColliders(root, cols);

    let tapTimer = 0, localT = 0;
    HKP.attachElectronicFX(root, {
      id: 'cellarOakBarrel',
      label: '昭和橡木酒桶（单一组件）',
      initialStatus: isFilled ? '当前已装满陈酿红酒：可拧开铜龙头出酒，遇水稳沉不漂浮' : '当前为空木桶：拧龙头无水流，水位上升时可漂浮',
      quickButtons: [
        { label: '☕ 拧开铜龙头', tag: 'tap' },
        { label: '🍷 切换装酒/空桶', tag: 'toggleFill' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'tap';
        if (tag === 'toggleFill') {
          isFilled = !isFilled;
          tapTimer = 0;
          api.statusText = isFilled ? '已装填陈酿红酒：拧开铜龙头可出酒，遇水稳沉' : '已清空木桶：拧龙头无反应，遇水位上升将漂浮起来';
          return;
        }
        if (!withSpigot) { api.statusText = '该款式为无龙头储酒桶'; return; }
        if (!isFilled) { tapTimer = 0.6; api.statusText = '空木桶未装填酒水，拧开龙头没有任何液体流出'; return; }
        tapTimer = 2.4; api.statusText = '拧开黄铜龙头，陈酿红酒（HKProps.Water 流体）顺流涌出…';
      },
      onReset(api) { tapTimer = 0; bg.position.set(0, 0, 0); bg.rotation.set(0, 0, 0); api.statusText = '已复位'; },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (tapTimer > 0) tapTimer = Math.max(0, tapTimer - cdt);
        if (bg.userData.tapHandle) bg.userData.tapHandle.rotation.y = tapTimer > 0 ? Math.PI * 0.45 : 0;
        streamMesh.visible = isFilled && tapTimer > 0.15;
        streamMesh.position.set(bg.position.x, bg.position.y + 0.056, bg.position.z + 0.318);
      },
    });
    return HKP.finalizeProp(root, { barrel: bodyG, water: waterG }, 'scene_interiors_waterfront/cellarOakBarrel', seed, weathering);
  }

  // ==========================================================================
  // 2B. 单一组件：高精细度雕塑粗麻珈琲豆袋（buildCoffeeBurlapSack · v3.0 重制）
  //     28x12x22 连续有机垂坠麻袋网格 + 512px 经纬粗麻布纹 + 麻绳缝合滚边（彻底告别生硬方盒与尖三角耳！）
  // ==========================================================================
  const _COFFEE_ORIGINS = [
    { origin: 'BRASIL SANTOS',    stripe: '#9c3428', worn: '#6a3e32' },
    { origin: 'COLOMBIA SUPREMO', stripe: '#2d6846', worn: '#3b523e' },
    { origin: 'ETHIOPIA MOCHA',   stripe: '#2e4e7c', worn: '#3a4858' },
    { origin: 'KILIMANJARO AA',   stripe: '#8c5a26', worn: '#5e462d' },
  ];

  function _createSculptedBurlapSack(parentG, opts = {}) {
    const tier = opts.tier ?? 1;
    const sSeed = opts.seed ?? 101;
    const sRnd = _iwRng(sSeed * 59 + 17);
    const chosen = _COFFEE_ORIGINS[Math.floor(sRnd() * _COFFEE_ORIGINS.length)];
    const originText = opts.originText || chosen.origin;
    const stripeHex = opts.stripeHex || (tier >= 3 ? chosen.worn : chosen.stripe);
    const standingOpen = opts.variant === 'standingOpen';

    const makeWovenBurlapTex = (withPrint) => {
      const sz = withPrint ? 512 : 256;
      const c = document.createElement('canvas'); c.width = sz; c.height = sz;
      const x = c.getContext('2d');
      x.fillStyle = tier >= 3 ? '#8b7a5d' : '#bda57d';
      x.fillRect(0, 0, sz, sz);
      // 细密经纬十字粗麻编织纹
      const step = withPrint ? 6 : 5;
      for (let py = 0; py < sz; py += step) {
        x.fillStyle = (py / step) % 2 ? 'rgba(64,46,24,0.10)' : 'rgba(248,236,208,0.08)';
        x.fillRect(0, py, sz, 2);
      }
      for (let px = 0; px < sz; px += step) {
        x.fillStyle = (px / step) % 2 ? 'rgba(56,40,20,0.09)' : 'rgba(245,232,202,0.07)';
        x.fillRect(px, 0, 2, sz);
      }
      // 自然布料边缘阴影暗角，增强蓬松立体感
      const rg = x.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.22, sz * 0.5, sz * 0.5, sz * 0.68);
      rg.addColorStop(0, 'rgba(255,248,230,0.06)');
      rg.addColorStop(0.75, 'rgba(72,52,28,0.08)');
      rg.addColorStop(1, 'rgba(48,34,18,0.30)');
      x.fillStyle = rg;
      x.fillRect(0, 0, sz, sz);
      if (withPrint) {
        x.fillStyle = stripeHex;
        x.fillRect(36, 54, 440, 22);
        x.fillRect(36, 436, 440, 22);
        x.strokeStyle = tier >= 3 ? '#4a3a26' : '#5a301a';
        x.lineWidth = 6;
        x.strokeRect(48, 96, 416, 320);
        x.fillStyle = tier >= 3 ? '#3b2e1e' : '#421e10';
        x.font = 'bold 88px serif'; x.textAlign = 'center'; x.fillText('珈琲豆', 256, 224);
        x.font = 'bold 36px sans-serif'; x.fillText(originText, 256, 302);
        x.font = '26px serif'; x.fillText('純喫茶ひかり · 厳選焙煎', 256, 368);
        if (tier >= 3) {
          x.fillStyle = 'rgba(58,42,24,0.22)';
          x.beginPath(); x.ellipse(340, 320, 58, 30, 0.3, 0, Math.PI * 2); x.fill();
        }
      }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      return new T.MeshToonMaterial({ map: t, color: 0xffffff });
    };

    const sideMat = makeWovenBurlapTex(false);
    const topMat  = makeWovenBurlapTex(true);
    const ropeMat = toon(tier >= 3 ? 0x6f5b3f : 0xa18458);

    // 28x12x22 高细分有机重力下垂枕形麻袋（底面贴平 y=0，顶面圆润鼓腹，两端平滑收束缝脊，零尖锐三角！）
    const geo = new T.BoxGeometry(0.48, 0.165, 0.34, 28, 10, 20);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const nx = vx / 0.24, ny = vy / 0.0825, nz = vz / 0.17;
      // 柔和饱满枕形（Superellipse 平滑圆角）
      const rEdgeX = Math.max(0, 1.0 - Math.pow(Math.abs(nx), 2.4));
      const rEdgeZ = Math.max(0, 1.0 - Math.pow(Math.abs(nz), 2.4));
      const dome = Math.pow(rEdgeX * rEdgeZ, 0.42);
      // 微弱自然布料褶皱波纹
      const wrinkle = (Math.sin(nx * 9.5 + nz * 4.2) * 0.0028 + Math.cos(nz * 11.0 - nx * 5.0) * 0.0022) * (1.0 - Math.abs(ny) * 0.25);
      // 底面重力压平（贴合栈板/下层袋面），顶面饱满鼓起
      let newY;
      if (ny >= 0) {
        newY = 0.045 + ny * (0.048 + 0.086 * dome) + wrinkle;
      } else {
        newY = Math.max(0.0, 0.045 + ny * (0.045 * (0.55 + 0.45 * dome)));
      }
      // 四角自然圆润收束，但保留微微鼓起的柔和缝合袋耳
      const cornerSoft = 1.0 - 0.11 * (nx * nx) * (nz * nz) + 0.025 * Math.pow(Math.abs(nx * nz), 3.0);
      const sideSwell = 1.0 + 0.055 * (1.0 - ny * ny) * (1.0 - 0.5 * nx * nx);
      vx = vx * cornerSoft * sideSwell;
      vz = vz * cornerSoft * sideSwell;
      pos.setXYZ(i, vx, newY, vz);
    }
    geo.computeVertexNormals();

    const sg = group(parentG, opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.ry) sg.rotation.y = opts.ry;
    if (standingOpen) {
      // 结构变体 2：竖立敞口翻边麻袋 + 严丝合缝满袋烘焙咖啡豆（无缝柱面麻布贴图 + 双面柔软波浪翻边 + 零缝隙密集豆堆！）
      const wrapC = document.createElement('canvas'); wrapC.width = 512; wrapC.height = 256;
      const wx = wrapC.getContext('2d');
      wx.fillStyle = tier >= 3 ? '#8b7a5d' : '#bda57d';
      wx.fillRect(0, 0, 512, 256);
      for (let py = 0; py < 256; py += 5) {
        wx.fillStyle = (py / 5) % 2 ? 'rgba(64,46,24,0.11)' : 'rgba(248,236,208,0.08)';
        wx.fillRect(0, py, 512, 2);
      }
      for (let px = 0; px < 512; px += 5) {
        wx.fillStyle = (px / 5) % 2 ? 'rgba(56,40,20,0.09)' : 'rgba(245,232,202,0.07)';
        wx.fillRect(px, 0, 2, 256);
      }
      // 水平无接缝装饰色带 + 正面居中复古印章（绝无竖向边框黑缝！）
      wx.fillStyle = stripeHex;
      wx.fillRect(0, 52, 512, 14);
      wx.fillRect(0, 206, 512, 14);
      wx.fillStyle = tier >= 3 ? '#3b2e1e' : '#421e10';
      wx.font = 'bold 48px serif'; wx.textAlign = 'center'; wx.fillText('珈琲豆', 256, 126);
      wx.font = 'bold 24px sans-serif'; wx.fillText(originText, 256, 164);
      wx.font = '18px serif'; wx.fillText('純喫茶ひかり · 厳選焙煎', 256, 194);
      const wrapTex = new T.CanvasTexture(wrapC); wrapTex.colorSpace = T.SRGBColorSpace;
      const wrapMat = new T.MeshToonMaterial({ map: wrapTex, color: 0xffffff, side: T.DoubleSide });

      // 有机柔软翻边袋身（封闭内底 + 厚实翻卷袋口，顶点加入微弱自然布褶起伏，绝非生硬圆桶！）
      const standPts = [
        new T.Vector2(0.0, 0.0), new T.Vector2(0.155, 0.0), new T.Vector2(0.186, 0.065),
        new T.Vector2(0.200, 0.175), new T.Vector2(0.184, 0.295), new T.Vector2(0.194, 0.355),
        new T.Vector2(0.182, 0.362), new T.Vector2(0.172, 0.345), new T.Vector2(0.170, 0.265),
        new T.Vector2(0.0, 0.265),
      ];
      const standGeo = new T.LatheGeometry(standPts, 32);
      const sp = standGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const vx = sp.getX(i), vy = sp.getY(i), vz = sp.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r > 0.05) {
          const ang = Math.atan2(vz, vx);
          const waveR = 1.0 + (Math.sin(ang * 5.0 + vy * 8.0) * 0.028 + Math.cos(ang * 3.0 - vy * 6.0) * 0.022) * Math.min(1.0, vy / 0.18);
          const waveY = vy > 0.30 ? (Math.sin(ang * 4.0) * 0.008 + Math.cos(ang * 7.0) * 0.004) : 0.0;
          sp.setXYZ(i, vx * waveR, vy + waveY, vz * waveR);
        }
      }
      standGeo.computeVertexNormals();
      const sm = mesh(standGeo, wrapMat, sg, true, true);
      outline(sm, lineInk, 42);

      // 高密度烘焙咖啡豆程序化贴图（数百颗交错深烘豆 + 中缝高光）+ 严丝合缝满口径豆丘（r=0.179 紧贴内壁，零缝隙！）
      const beanC = document.createElement('canvas'); beanC.width = 256; beanC.height = 256;
      const bx2 = beanC.getContext('2d');
      bx2.fillStyle = '#2a160b'; bx2.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 420; k++) {
        const px = sRnd() * 256, py = sRnd() * 256, rot = sRnd() * Math.PI;
        const shade = ['#3a1f0f', '#4c2914', '#5c331a', '#2e180c'][k % 4];
        bx2.save(); bx2.translate(px, py); bx2.rotate(rot);
        bx2.fillStyle = shade;
        bx2.beginPath(); bx2.ellipse(0, 0, 9.5, 6.2, 0, 0, Math.PI * 2); bx2.fill();
        bx2.strokeStyle = '#1c0d06'; bx2.lineWidth = 1.6;
        bx2.beginPath(); bx2.moveTo(-6.5, 0); bx2.quadraticCurveTo(0, 1.8, 6.5, 0); bx2.stroke();
        bx2.restore();
      }
      const beanTex = new T.CanvasTexture(beanC); beanTex.colorSpace = T.SRGBColorSpace;
      const beanMoundMat = new T.MeshToonMaterial({ map: beanTex, color: 0xffffff });
      const mound = mesh(new T.SphereGeometry(0.179, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), beanMoundMat, sg, false, true);
      mound.scale.set(1.0, 0.36, 1.0); mound.position.y = 0.278;
      // 表面 36 颗立体烘焙豆簇，增加近景剪影颗粒感
      for (let bi = 0; bi < 36; bi++) {
        const ang = sRnd() * Math.PI * 2, rad = Math.sqrt(sRnd()) * 0.148;
        const bx = Math.cos(ang) * rad, bz = Math.sin(ang) * rad;
        const by = 0.278 + Math.sqrt(Math.max(0, 1 - (rad / 0.179) ** 2)) * 0.062;
        const bn = ellipsoid(sg, toon(bi % 3 === 0 ? 0x3b1f0e : bi % 3 === 1 ? 0x522c15 : 0x66381c), bx, by, bz, 0.011, 0.006, 0.0078);
        bn.rotation.set((sRnd() - 0.5) * 0.5, sRnd() * Math.PI, (sRnd() - 0.5) * 0.5);
      }
      // 袋身束口麻绳
      const tie = mesh(new T.TorusGeometry(0.188, 0.0075, 8, 28), ropeMat, sg, false, false);
      tie.rotation.x = Math.PI / 2; tie.position.y = 0.292;
    } else {
      // 结构变体 1：平放扎口满袋
      const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
      const sm = mesh(geo, mats, sg, true, true);
      outline(sm, lineInk, 42);
      for (const sx of [-0.232, 0.232]) {
        const seamPts = [];
        for (let k = 0; k <= 8; k++) {
          const u = -1 + (2 * k) / 8;
          seamPts.push(new T.Vector3(sx * (1.0 - 0.06 * u * u), 0.046 + (1.0 - u * u) * 0.012, u * 0.148));
        }
        const seamGeo = new T.TubeGeometry(new T.CatmullRomCurve3(seamPts), 12, 0.0065, 6, false);
        mesh(seamGeo, ropeMat, sg, false, false);
      }
    }
    return sg;
  }

  function buildCoffeeBurlapSack(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'lyingFlat'; // lyingFlat | standingOpen
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, `prop_coffeesack_${variant}_t${tier}`);
    const sackG = group(root, 0, 0, 0, 'sack');
    const sg = _createSculptedBurlapSack(sackG, { tier, seed, variant });
    const col = variant === 'standingOpen'
      ? { type: 'cylinder', tag: 'bough', a: [0, 0, 0], b: [0, 0.37, 0], radius: 0.192, radialSegs: 14 }
      : { type: 'box', tag: 'bough', center: [0, 0.085, 0], size: [0.48, 0.17, 0.34] };
    _iwBindColliders(root, [col]);
    let dustTimer = 0;
    HKP.attachElectronicFX(root, {
      id: 'coffeeBurlapSack',
      label: '雕塑粗麻珈琲豆袋（单一组件）',
      initialStatus: '轻拍粗麻珈琲豆袋感受软弹回弹与深烘豆香',
      quickButtons: [{ label: '💨 轻拍麻袋', tag: 'dust' }],
      onTrigger(api) { dustTimer = 1.4; api.statusText = '轻拍饱满粗麻袋，袋身微微下压回弹…'; },
      onReset(api) { dustTimer = 0; sg.scale.set(1, 1, 1); api.statusText = '已复位'; },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        if (dustTimer > 0) dustTimer = Math.max(0, dustTimer - cdt);
        sg.scale.y = dustTimer > 0 ? (1 - Math.sin((dustTimer / 1.4) * Math.PI * 3) * 0.07) : 1;
      },
    });
    return HKP.finalizeProp(root, { sack: sackG }, 'scene_interiors_waterfront/coffeeBurlapSack', seed, weathering);
  }

  // ==========================================================================
  // 2C. [组合场景] 地下室酒窖储物组合（buildCellarBarrelStack · v3.0 模块化复用+水位漂浮版）
  //     明确复用单一组件：① buildCellarOakBarrel ×2  ② buildCoffeeBurlapSack ×3
  //     ③ buildCratesAndBoxes({ variant: 'beerCrate' }) 啤酒瓶箱  ④ 防潮木栈板与中空陶土酒杯
  //     接入全局「🌊 河道水位」：空桶/酒杯/酒瓶箱随水位淹没浮起漂离，退水后搁浅散落，需手动捡回原位！
  // ==========================================================================

  HKP.buildMilkBottle = buildMilkBottle;
  HKP.buildCellarOakBarrel = buildCellarOakBarrel;
  HKP.buildCoffeeBurlapSack = buildCoffeeBurlapSack;
  window._HKPackHelpers = {
    _wbRng,
    _psRng, _psMetalTex, _psSteelSlideTex, _psWoodTex, _psStoneTex, _psLeafyVine, _psBindColliders, _psTag,
    _slRng, _slMetalTex, _slWoodTex, _slLacquerTex, _slStoneTex, _slLeafyVine, _slGlowSprite, _slBindColliders, _slTag,
    _iwRng, _iwPlankTex, _iwMetalTex, _iwBindColliders, _iwTag,
    _aRng, _toonMat, buildMilkBottle,
    _createBarrelMeshRig, buildCellarOakBarrel, _COFFEE_ORIGINS, _createSculptedBurlapSack, buildCoffeeBurlapSack,
  };
})();
