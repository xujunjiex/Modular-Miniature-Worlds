// ============================================================================
// Hikari-cho Prop Studio — Pack 04 (street_municipal) Upgrade Module (v61)
// 1) fireHydrant: light-enamel hollow cabinet + hinged left door + refined
//    hose reel & spoked valve + high-craft PICKABLE 3D ABC fire extinguisher
//    ([E] pick up / place back, [U] spray dry powder, [G] throw) + glowing beacon
// 2) postBoxSquare & postBoxRound: true hollow cavities + OUTWARD hinged doors
//    + PICKABLE stamped Japanese letters/postcards inside
// 3) phoneBooth: clean FP tethered handset pickup (removes bogus slider),
//    bright night booth ceiling illumination
// 4) Real Night/Dusk lighting & emissive glow for ALL Pack 04 luminous assets:
//    streetPost (glowing bulb + inner bowl + warm downward pool),
//    vendingMachine (bright fluorescent showcase + glowing 110円 panel + floor spill),
//    phoneBooth, trafficSignal, retroSignboard, fireHydrant
//    All lights pre-created at build time (0 shader-recompile stutter!)
// ============================================================================
(() => {
  const T = window.THREE;
  // Calm occasional T2 ballast dip (05_SPECIAL_LIGHTING_SPEC.md §3: ZERO high-freq strobing!)
  function _occasionalFlicker(seedOff = 0) {
    const u = ((performance.now() * 0.001) + seedOff) % 7.6;
    if (u > 6.95 && u < 7.09) return 0.32;
    if (u > 7.20 && u < 7.34) return 0.42;
    return 1.0;
  }
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function _getTier(root, weathering) {
    const m = (root && root.name || '').match(/_T([0-3])\b/);
    if (m) return parseInt(m[1], 10);
    if (typeof HKP.getWearTier === 'function') return HKP.getWearTier(weathering);
    const w = weathering != null ? weathering : 0.38;
    return w < 0.25 ? 0 : (w < 0.55 ? 1 : (w < 0.83 ? 2 : 3));
  }

  function _makeGlowSprite(colorHex, size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    const c = new T.Color(colorHex);
    const r = Math.round(c.r * 255), gr = Math.round(c.g * 255), b = Math.round(c.b * 255);
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.25, `rgba(${r},${gr},${b},0.78)`);
    grad.addColorStop(0.65, `rgba(${r},${gr},${b},0.24)`);
    grad.addColorStop(1.0, `rgba(${r},${gr},${b},0.0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new T.CanvasTexture(cv);
    const mat = new T.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: 0.85,
    });
    const sp = new T.Sprite(mat);
    sp.scale.set(size, size, 1);
    return sp;
  }

  function _makeExtinguisherLabelTex() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 320;
    const g = cv.getContext('2d');
    g.fillStyle = '#f8f4ea';
    g.fillRect(0, 0, 256, 320);
    // Top crimson header bar
    g.fillStyle = '#c4241c';
    g.fillRect(0, 0, 256, 66);
    g.fillStyle = '#ffffff';
    g.font = 'bold 38px sans-serif';
    g.textAlign = 'center';
    g.fillText('消 火 器', 128, 47);
    // Subheader
    g.fillStyle = '#1b2024';
    g.font = 'bold 24px sans-serif';
    g.fillText('ABC 粉末 (3.0kg)', 128, 102);
    // 3 fire-class badges (A Ordinary / B Oil / C Electric)
    const badges = [
      { x: 22, bg: '#f6f6f0', fg: '#1e2428', txt: '普通' },
      { x: 96, bg: '#f2c428', fg: '#1e2428', txt: '油' },
      { x: 170, bg: '#2874c4', fg: '#ffffff', txt: '電気' },
    ];
    for (const bd of badges) {
      g.fillStyle = bd.bg;
      g.fillRect(bd.x, 120, 64, 42);
      g.strokeStyle = '#2a2e32';
      g.lineWidth = 3;
      g.strokeRect(bd.x, 120, 64, 42);
      g.fillStyle = bd.fg;
      g.font = 'bold 20px sans-serif';
      g.fillText(bd.txt, bd.x + 32, 148);
    }
    // 3-step usage instruction strip
    g.fillStyle = '#e8e2d4';
    g.fillRect(18, 178, 220, 96);
    g.fillStyle = '#c4241c';
    g.font = 'bold 17px sans-serif';
    g.textAlign = 'left';
    g.fillText('1. 安全ピンを引き抜く', 30, 206);
    g.fillText('2. ノズルを火元に向ける', 30, 234);
    g.fillText('3. レバーを強く握る', 30, 262);
    // Bottom footer
    g.fillStyle = '#22262a';
    g.font = '14px sans-serif';
    g.textAlign = 'center';
    g.fillText('光坂消防設備株式会社 · JIS規格', 128, 302);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makePressureGaugeTex() {
    const cv = document.createElement('canvas');
    cv.width = 96; cv.height = 96;
    const g = cv.getContext('2d');
    g.fillStyle = '#f8f8f4';
    g.beginPath(); g.arc(48, 48, 44, 0, Math.PI * 2); g.fill();
    // Red low zone
    g.strokeStyle = '#d43026'; g.lineWidth = 10;
    g.beginPath(); g.arc(48, 48, 32, Math.PI * 0.8, Math.PI * 1.32); g.stroke();
    // Green safe zone
    g.strokeStyle = '#28b858'; g.lineWidth = 10;
    g.beginPath(); g.arc(48, 48, 32, Math.PI * 1.32, Math.PI * 1.68); g.stroke();
    // Red high zone
    g.strokeStyle = '#d43026'; g.lineWidth = 10;
    g.beginPath(); g.arc(48, 48, 32, Math.PI * 1.68, Math.PI * 2.2); g.stroke();
    // Needle pointing straight up into green safe zone
    g.strokeStyle = '#14181c'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(48, 52); g.lineTo(48, 18); g.stroke();
    g.fillStyle = '#222';
    g.beginPath(); g.arc(48, 48, 5, 0, Math.PI * 2); g.fill();
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makeHydrantSignMat() {
    const cv = document.createElement('canvas');
    cv.width = 160; cv.height = 224;
    const g = cv.getContext('2d');
    g.fillStyle = '#c43628'; g.fillRect(0, 0, 160, 224);
    g.strokeStyle = '#f2ead8'; g.lineWidth = 5; g.strokeRect(10, 10, 140, 204);
    g.fillStyle = '#f4ede0'; g.font = 'bold 42px sans-serif'; g.textAlign = 'center';
    g.fillText('消', 80, 68); g.fillText('火', 80, 126); g.fillText('栓', 80, 184);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    return mat;
  }

  function _makeLetterTex(idx) {
    const notes = [
      { to: '光坂町三丁目 佐藤様', from: '昭和五十八年 秋', stamp: '#c83c32', bg: '#f9f5ea' },
      { to: '河畔純喫茶 ひかり宛', from: '珈琲豆 入荷案内', stamp: '#2c74b8', bg: '#eef3f8' },
      { to: '光坂駅前 郵便局留', from: '夏祭り写真在中', stamp: '#d4582a', bg: '#fbf1de' },
      { to: '光坂町二丁目 鈴木様', from: '暑中お見舞い', stamp: '#3c8c54', bg: '#f2f7f0' },
    ];
    const info = notes[idx % notes.length];
    const cv = document.createElement('canvas');
    cv.width = 192; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = info.bg;
    g.fillRect(0, 0, 192, 128);
    g.strokeStyle = '#d4cbb8'; g.lineWidth = 3;
    g.strokeRect(4, 4, 184, 120);
    // Red postal code boxes
    g.strokeStyle = '#d4483a'; g.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) g.strokeRect(16 + k * 14, 14, 10, 14);
    // Postage stamp
    g.fillStyle = info.stamp;
    g.fillRect(148, 12, 28, 34);
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.strokeRect(151, 15, 22, 28);
    // Address text
    g.fillStyle = '#24282c';
    g.font = 'bold 14px sans-serif';
    g.fillText(info.to, 18, 66);
    g.fillStyle = '#5a6066';
    g.font = '12px sans-serif';
    g.fillText(info.from, 18, 92);
    // Postmark circle
    g.strokeStyle = 'rgba(40,40,44,0.45)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(140, 34, 14, 0, Math.PI * 2); g.stroke();
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return { tex, note: `「${info.to}」— ${info.from}` };
  }

  // High-craft Japanese ABC Dry-Powder Fire Extinguisher (height = 0.435m, radius = 0.056m)
  function _buildFireExtinguisher(parent, redMat, darkMat, brassMat, steelMat) {
    const extG = new T.Group();
    extG.name = 'fire_extinguisher';
    parent.add(extG);

    const yellowPinMat = new T.MeshStandardMaterial({ color: 0xf0c828, roughness: 0.4, metalness: 0.2 });

    // 1) Smooth 24-segment LatheGeometry tank body (bottom y=0.0 -> neck y=0.355)
    const pts = [
      new T.Vector2(0.001, 0.000),
      new T.Vector2(0.052, 0.000),
      new T.Vector2(0.055, 0.012),
      new T.Vector2(0.055, 0.268),
      new T.Vector2(0.053, 0.292),
      new T.Vector2(0.044, 0.314),
      new T.Vector2(0.028, 0.330),
      new T.Vector2(0.017, 0.338),
      new T.Vector2(0.017, 0.354),
      new T.Vector2(0.001, 0.354),
    ];
    const tank = new T.Mesh(new T.LatheGeometry(pts, 24), redMat);
    tank.castShadow = true; tank.receiveShadow = true;
    extG.add(tank);

    // 2) Contoured black rubber protective bottom boot + subtle shoulder weld ring
    const skirt = new T.Mesh(new T.CylinderGeometry(0.057, 0.058, 0.026, 22), darkMat);
    skirt.position.y = 0.013;
    extG.add(skirt);
    const weldRing = new T.Mesh(new T.TorusGeometry(0.0552, 0.0022, 8, 24), redMat);
    weldRing.rotation.x = Math.PI * 0.5;
    weldRing.position.y = 0.272;
    extG.add(weldRing);

    // 3) Crisp Japanese curved front label (256x320)
    const lblMat = new T.MeshStandardMaterial({ map: _makeExtinguisherLabelTex(), roughness: 0.52 });
    const lbl = new T.Mesh(new T.CylinderGeometry(0.0562, 0.0562, 0.168, 20, 1, true, -0.78, 1.56), lblMat);
    lbl.position.y = 0.165;
    extG.add(lbl);

    // 4) Brass valve collar, hexagonal nut, and dual ergonomic squeeze levers
    const collar = new T.Mesh(new T.CylinderGeometry(0.021, 0.021, 0.016, 6), brassMat);
    collar.position.y = 0.358;
    extG.add(collar);
    const valve = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.032, 14), brassMat);
    valve.position.y = 0.378;
    extG.add(valve);

    // Lower carry handle (horizontal) + upper angled trigger lever (pivoted for squeeze animation!)
    const handleLower = new T.Mesh(new T.BoxGeometry(0.086, 0.012, 0.016), darkMat);
    handleLower.position.set(0.044, 0.382, 0);
    extG.add(handleLower);

    const leverPivot = new T.Group();
    leverPivot.position.set(0.008, 0.394, 0);
    extG.add(leverPivot);
    const handleUpper = new T.Mesh(new T.BoxGeometry(0.094, 0.011, 0.015), darkMat);
    handleUpper.position.set(0.044, 0.014, 0);
    handleUpper.rotation.z = 0.24;
    leverPivot.add(handleUpper);

    // Yellow safety pull-pin ring on right of valve
    const pinRing = new T.Mesh(new T.TorusGeometry(0.013, 0.0026, 8, 16), yellowPinMat);
    pinRing.position.set(0.012, 0.388, 0.016);
    pinRing.rotation.y = 0.3;
    extG.add(pinRing);

    // 5) Detailed pressure gauge (chrome bezel + textured safe-zone dial!)
    const gaugeRim = new T.Mesh(new T.CylinderGeometry(0.0145, 0.0145, 0.010, 16), steelMat);
    gaugeRim.rotation.x = Math.PI * 0.5;
    gaugeRim.position.set(-0.004, 0.382, 0.021);
    extG.add(gaugeRim);
    const gaugeDial = new T.Mesh(
      new T.CircleGeometry(0.012, 16),
      new T.MeshBasicMaterial({ map: _makePressureGaugeTex() })
    );
    gaugeDial.position.set(-0.004, 0.382, 0.0268);
    extG.add(gaugeDial);

    // 6) Curved black EPDM discharge hose + side retaining clip + flared conical nozzle
    const hoseClip = new T.Mesh(new T.TorusGeometry(0.011, 0.0025, 6, 12), darkMat);
    hoseClip.position.set(-0.062, 0.145, 0.016);
    hoseClip.rotation.x = Math.PI * 0.5;
    extG.add(hoseClip);

    const hoseCurve = new T.CatmullRomCurve3([
      new T.Vector3(-0.016, 0.378, 0.000),
      new T.Vector3(-0.066, 0.362, 0.008),
      new T.Vector3(-0.076, 0.255, 0.016),
      new T.Vector3(-0.066, 0.140, 0.020),
      new T.Vector3(-0.056, 0.190, 0.050),
    ]);
    const hose = new T.Mesh(new T.TubeGeometry(hoseCurve, 18, 0.0082, 10, false), darkMat);
    extG.add(hose);

    const nozzle = new T.Mesh(new T.CylinderGeometry(0.0155, 0.0085, 0.048, 12), darkMat);
    nozzle.position.set(-0.054, 0.212, 0.062);
    nozzle.rotation.x = 0.52;
    extG.add(nozzle);

    // Nozzle tip marker for real world-space dry-powder particle jet!
    const nozzleTip = new T.Object3D();
    nozzleTip.position.set(-0.054, 0.232, 0.086);
    extG.add(nozzleTip);

    return { extG, leverPivot, nozzleTip };
  }

  function _buildPickableLetters(parent, root, count, basePos, doorOpenFn, containerLabel) {
    const TabletopPhysics = window.HK && window.HK.TabletopPhysics;
    if (!TabletopPhysics) return;
    let sim = root.userData.__tabletopPhysics;
    if (!sim) {
      sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
      sim.allowFallbackInteract = true;
      root.userData.__tabletopPhysics = sim;
    }
    root.userData.colliders = root.userData.colliders || [];
    for (let i = 0; i < count; i++) {
      let envMesh = null;
      if (typeof HKP.buildMailLetterMesh === 'function') {
        envMesh = HKP.buildMailLetterMesh(i);
      } else {
        const { tex } = _makeLetterTex(i);
        const envG = new T.Group();
        envG.name = `mail_letter_${i}`;
        const matTop = new T.MeshStandardMaterial({ map: tex, roughness: 0.72 });
        const matSide = new T.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.8 });
        const m = new T.Mesh(new T.BoxGeometry(0.148, 0.007, 0.098), [matSide, matSide, matTop, matSide, matSide, matSide]);
        m.position.y = 0.0035;
        m.castShadow = true; m.receiveShadow = true;
        envG.add(m);
        envMesh = envG;
      }
      const lx = basePos.x + (i % 2 === 0 ? -0.014 : 0.016);
      const lz = basePos.z + (i - count * 0.5) * 0.008;
      const ry = (i - 1.5) * 0.16;
      const ly = basePos.y + 0.005 + i * 0.0095;
      const shelfInfo = {
        homePos: new T.Vector3(lx, ly, lz),
        homeYaw: ry,
        containerLabel,
        requireDoorOpen: doorOpenFn,
      };
      const body = sim.addBody(envMesh, {
        id: `mail_letter_${i}`,
        family: 'debrisScatter',
        variant: 'mailLetter',
        label: i % 2 === 0 ? '昭和航空信封' : '光坂町明信片',
        x: lx, y: ly, z: lz, yaw: ry,
        mass: 0.06, shape: 'box', flatBody: true, rollable: false, canPickup: true,
        muSlide: 0.65, muRoll: null, colliderLabel: '扁平信件OBB',
        physicsNote: '零伪U交互 · E拾取/放回邮筒或轻放 · G抛掷 · Q贴地轻推',
        useKind: 'none', fragileKind: 'none', useAction: '',
        shelvedIn: shelfInfo,
      });
      // Exact millimeter shelf seating
      const exactY = basePos.y + body.meta.halfH + 0.0005 + i * 0.0076;
      body.pos.y = exactY;
      body.spawnPos.y = exactY;
      shelfInfo.homePos.y = exactY;
      sim._syncTransform(body);
      sim.bindBodyColliders(body, root.userData.colliders, { prefix: 'dyn_mail' });
    }
  }

  // ============================================================================
  // 1) Wrap HKProps.buildStreetLandmarks -> fireHydrant hollow cabinet + pickable
  //    extinguisher; postBoxSquare & postBoxRound outward doors + pickable mail!
  // ============================================================================
  function _enhanceStreetLandmarks(res, opts = {}) {
    const root = res && res.root;
    if (!root) return res;
    const variant = opts.variant || 'convexMirror';
    const tier = _getTier(root, res.weathering);
    const parts = res.parts || {};
    const bodyG = parts.body;
    const detailG = parts.detail;

    if (variant === 'fireHydrant' && bodyG && detailG) {
      while (bodyG.children.length) bodyG.remove(bodyG.children[0]);
      while (detailG.children.length) detailG.remove(detailG.children[0]);

      const redMat = new T.MeshStandardMaterial({
        color: tier >= 2 ? 0x8f2e24 : 0xc43225,
        roughness: tier >= 2 ? 0.72 : 0.42,
        metalness: 0.22,
      });
      // Light-gray industrial enamel interior so cabinet internals are crisp and readable!
      const innerEnamelMat = new T.MeshStandardMaterial({
        color: tier >= 2 ? 0x8e8a7e : 0xd6d2c4,
        roughness: 0.60,
        metalness: 0.14,
      });
      const darkMat = new T.MeshStandardMaterial({ color: 0x22262a, roughness: 0.62, metalness: 0.35 });
      const steelMat = new T.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.38, metalness: 0.70 });
      const brassMat = new T.MeshStandardMaterial({ color: 0xd4a84c, roughness: 0.32, metalness: 0.82 });
      const hoseCanvasMat = new T.MeshStandardMaterial({ color: 0xebe3cd, roughness: 0.84, metalness: 0.04 });

      // Hollow 5-wall cabinet (W=0.54, H=0.90, D=0.24, y ∈ [0.55, 1.45], z ∈ [-0.12, +0.12])
      const W = 0.54, H = 0.90, D = 0.24, t = 0.018, cy = 1.00;
      const addWall = (x, y, z, sx, sy, sz, mat) => {
        const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true;
        bodyG.add(m);
        return m;
      };
      addWall(0, cy, -D * 0.5 + t * 0.5, W, H, t, redMat);           // back
      addWall(-W * 0.5 + t * 0.5, cy, 0, t, H, D, redMat);           // left
      addWall(W * 0.5 - t * 0.5, cy, 0, t, H, D, redMat);            // right
      addWall(0, cy + H * 0.5 - t * 0.5, 0, W, t, D, redMat);        // top
      addWall(0, cy - H * 0.5 + t * 0.5, 0, W, t, D, redMat);        // bottom

      // Crisp light-enamel inner lining panels (back, left, right, bottom shelf mat)
      addWall(0, cy, -D * 0.5 + t + 0.002, W - t * 2, H - t * 2, 0.004, innerEnamelMat);
      addWall(-W * 0.5 + t + 0.002, cy, 0, 0.004, H - t * 2, D - t * 2, innerEnamelMat);
      addWall(W * 0.5 - t - 0.002, cy, 0, 0.004, H - t * 2, D - t * 2, innerEnamelMat);
      addWall(0, cy - H * 0.5 + t + 0.002, 0, W - t * 2, 0.004, D - t * 2, innerEnamelMat);

      // Interior Structural Detail: Bolted U-Notched Steel Partition Shelf (clean pass-through cutout + rubber grommet at x=-0.042, z=+0.012 so hose NEVER clips shelf!)
      const shelfD = D - 0.044;
      addWall(-0.160, 1.032, -0.008, 0.174, 0.012, shelfD, steelMat);          // Left shelf wing (x: -0.247 .. -0.073)
      addWall(0.032, 1.032, -0.008, 0.078, 0.012, shelfD, steelMat);           // Right shelf wing (x: -0.007 .. +0.071)
      addWall(-0.040, 1.032, -0.068, 0.070, 0.012, 0.074, steelMat);           // Rear bridge behind hose notch (z: -0.105 .. -0.031)
      // Protective rubber pass-through grommet collar framing the hose cutout
      const grommet = new T.Mesh(new T.TorusGeometry(0.022, 0.0045, 8, 18), darkMat);
      grommet.rotation.x = Math.PI * 0.5;
      grommet.position.set(-0.042, 1.032, 0.010);
      bodyG.add(grommet);
      for (const gx of [-0.236, 0.056]) {
        const gusset = new T.Mesh(new T.BoxGeometry(0.012, 0.042, D - 0.068), steelMat);
        gusset.position.set(gx, 1.008, -0.014);
        gusset.castShadow = true;
        bodyG.add(gusset);
        const bolt = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.008, 6), brassMat);
        bolt.rotation.x = Math.PI * 0.5;
        bolt.position.set(gx, 1.012, -D * 0.5 + t + 0.008);
        bodyG.add(bolt);
      }
      // Interior Japanese Operation Instruction Plaque (upper right back wall)
      const insCanvas = document.createElement('canvas');
      insCanvas.width = 128; insCanvas.height = 160;
      const ictx = insCanvas.getContext('2d');
      ictx.fillStyle = '#f5f2e8'; ictx.fillRect(0, 0, 128, 160);
      ictx.strokeStyle = '#c42b1c'; ictx.lineWidth = 6; ictx.strokeRect(5, 5, 118, 150);
      ictx.fillStyle = '#c42b1c'; ictx.fillRect(8, 8, 112, 28);
      ictx.fillStyle = '#fff'; ictx.font = 'bold 14px sans-serif'; ictx.textAlign = 'center';
      ictx.fillText('消火栓操作', 64, 27);
      ictx.fillStyle = '#222'; ictx.font = '11px sans-serif'; ictx.textAlign = 'left';
      ictx.fillText('1. 起動ボタンを押す', 14, 58);
      ictx.fillText('2. ホースを引出す', 14, 80);
      ictx.fillText('3. バルブを左へ開く', 14, 102);
      ictx.fillText('4. ノズルを火元へ', 14, 124);
      const insTex = new T.CanvasTexture(insCanvas);
      insTex.colorSpace = T.SRGBColorSpace;
      const insPlaque = new T.Mesh(new T.PlaneGeometry(0.145, 0.18), new T.MeshStandardMaterial({ map: insTex, roughness: 0.55 }));
      insPlaque.position.set(0.155, 1.24, -D * 0.5 + t + 0.006);
      bodyG.add(insPlaque);

      // Extinguisher floor cradle ring + rubber base pad on lower-right
      const cradlePad = new T.Mesh(new T.CylinderGeometry(0.068, 0.070, 0.006, 18), darkMat);
      cradlePad.position.set(0.125, 0.573, -0.005);
      bodyG.add(cradlePad);
      const cradle = new T.Mesh(new T.TorusGeometry(0.066, 0.005, 8, 20), steelMat);
      cradle.rotation.x = Math.PI * 0.5;
      cradle.position.set(0.125, 0.579, -0.005);
      bodyG.add(cradle);

      // Interior A: Hero-Grade Spoked Fire Hose Reel Assembly + Swing Bracket + Curved Canvas Feed Hose
      const hoseG = new T.Group();
      hoseG.position.set(-0.092, 1.24, -0.018);
      bodyG.add(hoseG);
      // Recessed mounting backplate with 4 hex bolts
      const backPlate = new T.Mesh(new T.BoxGeometry(0.12, 0.16, 0.008), steelMat);
      backPlate.position.set(0, 0, -0.072);
      hoseG.add(backPlate);
      for (const bx of [-0.045, 0.045]) for (const by of [-0.062, 0.062]) {
        const bp = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.010, 6), brassMat);
        bp.rotation.x = Math.PI * 0.5;
        bp.position.set(bx, by, -0.066);
        hoseG.add(bp);
      }
      // Twin U-shaped steel swing arms holding the reel axle
      const axleTube = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.095, 12), steelMat);
      axleTube.rotation.x = Math.PI * 0.5;
      axleTube.position.set(0, 0, -0.032);
      hoseG.add(axleTube);
      // Rear & front perforated steel reel flanges (gives crisp mechanical depth!)
      const rearFlange = new T.Mesh(new T.CylinderGeometry(0.126, 0.126, 0.006, 24), redMat);
      rearFlange.rotation.x = Math.PI * 0.5;
      rearFlange.position.z = -0.034;
      hoseG.add(rearFlange);
      const frontRim = new T.Mesh(new T.TorusGeometry(0.122, 0.0055, 8, 28), redMat);
      frontRim.position.z = 0.032;
      hoseG.add(frontRim);
      const reelHub = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.072, 16), redMat);
      reelHub.rotation.x = Math.PI * 0.5;
      hoseG.add(reelHub);
      const hubCap = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.014, 6), brassMat);
      hubCap.rotation.x = Math.PI * 0.5;
      hubCap.position.z = 0.040;
      hoseG.add(hubCap);
      // 6 radial spokes on the front reel face
      for (let sp = 0; sp < 6; sp++) {
        const ang = (sp / 6) * Math.PI * 2;
        const spk = new T.Mesh(new T.BoxGeometry(0.008, 0.118, 0.005), redMat);
        spk.position.set(Math.cos(ang) * 0.060, Math.sin(ang) * 0.060, 0.031);
        spk.rotation.z = ang - Math.PI * 0.5;
        hoseG.add(spk);
      }
      // Tightly layered flat canvas hose coils wound between the two flanges
      for (let r = 0; r < 5; r++) {
        const coil = new T.Mesh(new T.TorusGeometry(0.106 - r * 0.0155, 0.0115, 10, 28), hoseCanvasMat);
        coil.scale.set(1, 1, 2.35);
        coil.position.z = 0;
        coil.castShadow = true;
        hoseG.add(coil);
      }
      // Brass Machino coupling + shutoff-lever fire nozzle anchored to back wall by twin-jaw bracket AND physically connected to outer reel hose!
      const clipStem = new T.Mesh(new T.BoxGeometry(0.020, 0.018, 0.074), steelMat);
      clipStem.position.set(0.142, -0.012, -0.036);
      hoseG.add(clipStem);
      const clipJaw = new T.Mesh(new T.TorusGeometry(0.018, 0.004, 6, 14, Math.PI * 1.35), steelMat);
      clipJaw.rotation.x = Math.PI * 0.5;
      clipJaw.rotation.z = -Math.PI * 0.18;
      clipJaw.position.set(0.145, -0.012, 0.002);
      hoseG.add(clipJaw);
      const nozG = new T.Group();
      nozG.position.set(0.145, -0.012, 0.002);
      nozG.rotation.z = -0.10;
      hoseG.add(nozG);
      const nozBase = new T.Mesh(new T.CylinderGeometry(0.018, 0.019, 0.028, 12), brassMat);
      nozBase.position.y = -0.052;
      nozG.add(nozBase);
      const nozCollar = new T.Mesh(new T.CylinderGeometry(0.0155, 0.0155, 0.018, 12), brassMat);
      nozCollar.position.y = -0.072;
      nozG.add(nozCollar);
      const nozGrip = new T.Mesh(new T.CylinderGeometry(0.015, 0.017, 0.068, 12), darkMat);
      nozGrip.position.y = -0.005;
      nozG.add(nozGrip);
      const nozTip = new T.Mesh(new T.CylinderGeometry(0.0085, 0.015, 0.056, 14), brassMat);
      nozTip.position.y = 0.052;
      nozG.add(nozTip);
      const nozRing = new T.Mesh(new T.TorusGeometry(0.017, 0.003, 6, 14), brassMat);
      nozRing.rotation.x = Math.PI * 0.5;
      nozRing.position.y = 0.024;
      nozG.add(nozRing);
      // Continuous curved canvas hose loop exiting tangentially from INSIDE outer reel coil (r=0.106) into nozzle bottom crimp collar (ZERO exposed stub!)
      const nozHoseCurve = new T.CatmullRomCurve3([
        new T.Vector3(0.082, -0.046, 0.000),
        new T.Vector3(0.102, -0.082, 0.004),
        new T.Vector3(0.126, -0.098, 0.003),
        new T.Vector3(0.138, -0.086, 0.002),
        new T.Vector3(0.138, -0.068, 0.002),
      ]);
      const nozHoseTail = new T.Mesh(new T.TubeGeometry(nozHoseCurve, 18, 0.0115, 10, false), hoseCanvasMat);
      nozHoseTail.castShadow = true;
      hoseG.add(nozHoseTail);

      // Brass rear swivel inlet nut on back of hose reel hub
      const rearSwivel = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 0.024, 6), brassMat);
      rearSwivel.rotation.x = Math.PI * 0.5;
      rearSwivel.position.set(0, 0, -0.046);
      hoseG.add(rearSwivel);

      // Continuous tangential canvas feed hose: exits brass angle valve horizontally (+X), sweeps cleanly through shelf grommet (-0.042, 1.032, +0.010),
      // and curves behind rear flange directly into the brass rear swivel inlet at reel center (-0.092, 1.240, -0.048) (ZERO exposed stub!)
      const hoseCurve = new T.CatmullRomCurve3([
        new T.Vector3(-0.088, 0.908, -0.042),
        new T.Vector3(-0.052, 0.912, -0.022),
        new T.Vector3(-0.042, 0.968, 0.006),
        new T.Vector3(-0.042, 1.032, 0.010),
        new T.Vector3(-0.046, 1.115, -0.018),
        new T.Vector3(-0.072, 1.195, -0.046),
        new T.Vector3(-0.092, 1.240, -0.048),
      ]);
      const hoseTail = new T.Mesh(new T.TubeGeometry(hoseCurve, 28, 0.0128, 10, false), hoseCanvasMat);
      hoseTail.castShadow = true;
      bodyG.add(hoseTail);

      // Interior B: Flanged Galvanized Riser Pipe + Wall Pipe Clamp (抱箍) + Hex Brass Angle Valve + Pressure Gauge + 5-Spoke Handwheel
      const floorFlange = new T.Mesh(new T.CylinderGeometry(0.044, 0.046, 0.014, 16), steelMat);
      floorFlange.position.set(-0.145, 0.578, -0.042);
      bodyG.add(floorFlange);
      for (let fb = 0; fb < 4; fb++) {
        const a = (fb / 4) * Math.PI * 2 + Math.PI * 0.25;
        const hb = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.010, 6), brassMat);
        hb.position.set(-0.145 + Math.cos(a) * 0.032, 0.588, -0.042 + Math.sin(a) * 0.032);
        bodyG.add(hb);
      }
      const riserPipe = new T.Mesh(new T.CylinderGeometry(0.021, 0.021, 0.315, 14), steelMat);
      riserPipe.position.set(-0.145, 0.742, -0.042);
      riserPipe.castShadow = true;
      bodyG.add(riserPipe);
      // Cast-iron wall pipe clamp (抱箍) anchoring riser pipe to back wall
      const clampRing = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.018, 14), darkMat);
      clampRing.position.set(-0.145, 0.72, -0.042);
      bodyG.add(clampRing);
      const clampStem = new T.Mesh(new T.BoxGeometry(0.014, 0.016, 0.062), darkMat);
      clampStem.position.set(-0.145, 0.72, -0.074);
      bodyG.add(clampStem);
      // Hexagonal brass angle valve body + outlet coupling + pressure gauge
      const valveBody = new T.Mesh(new T.CylinderGeometry(0.029, 0.029, 0.068, 6), brassMat);
      valveBody.position.set(-0.145, 0.908, -0.042);
      bodyG.add(valveBody);
      const outletCoup = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 0.054, 12), brassMat);
      outletCoup.rotation.z = Math.PI * 0.5;
      outletCoup.position.set(-0.114, 0.908, -0.042);
      bodyG.add(outletCoup);
      const outletNut = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.016, 6), brassMat);
      outletNut.rotation.z = Math.PI * 0.5;
      outletNut.position.set(-0.088, 0.908, -0.042);
      bodyG.add(outletNut);
      // Miniature brass dial pressure gauge (MPa)
      const gaugeStem = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.024, 8), brassMat);
      gaugeStem.position.set(-0.145, 0.954, -0.042);
      bodyG.add(gaugeStem);
      const gaugeCase = new T.Mesh(new T.CylinderGeometry(0.020, 0.020, 0.014, 14), brassMat);
      gaugeCase.rotation.x = Math.PI * 0.5;
      gaugeCase.position.set(-0.145, 0.976, -0.036);
      bodyG.add(gaugeCase);
      const gaugeFace = new T.Mesh(new T.CircleGeometry(0.0165, 14), new T.MeshStandardMaterial({ color: 0xf6f6f0, roughness: 0.35 }));
      gaugeFace.position.set(-0.145, 0.976, -0.028);
      bodyG.add(gaugeFace);
      const gaugeNeedle = new T.Mesh(new T.BoxGeometry(0.002, 0.012, 0.002), redMat);
      gaugeNeedle.position.set(-0.143, 0.978, -0.027);
      gaugeNeedle.rotation.z = -0.55;
      bodyG.add(gaugeNeedle);
      // Valve stem + 5-spoke cast-iron red handwheel
      const valveStem = new T.Mesh(new T.CylinderGeometry(0.011, 0.013, 0.064, 10), brassMat);
      valveStem.rotation.x = Math.PI * 0.5;
      valveStem.position.set(-0.145, 0.908, -0.004);
      bodyG.add(valveStem);
      const wheelG = new T.Group();
      wheelG.position.set(-0.145, 0.908, 0.028);
      bodyG.add(wheelG);
      wheelG.add(new T.Mesh(new T.TorusGeometry(0.050, 0.0075, 10, 24), redMat));
      for (let sp = 0; sp < 5; sp++) {
        const a = (sp / 5) * Math.PI * 2;
        const spoke = new T.Mesh(new T.CylinderGeometry(0.0042, 0.0048, 0.048, 8), redMat);
        spoke.position.set(Math.cos(a) * 0.024, Math.sin(a) * 0.024, 0);
        spoke.rotation.z = a - Math.PI * 0.5;
        wheelG.add(spoke);
      }
      const wheelNut = new T.Mesh(new T.CylinderGeometry(0.011, 0.012, 0.016, 6), brassMat);
      wheelNut.rotation.x = Math.PI * 0.5;
      wheelG.add(wheelNut);

      // Interior C: Unified Pack 02 TabletopPhysics Fire Extinguisher (5.8kg rigid cylinder!)
      const extShelfY = 0.572;
      const extMesh = (typeof HKP.buildFireExtinguisherMesh === 'function')
        ? HKP.buildFireExtinguisherMesh(res.weathering ?? 0.08)
        : _buildFireExtinguisher(new T.Group(), redMat, darkMat, brassMat, steelMat).extG;
      const powderPool = [];
      const powderGeo = new T.SphereGeometry(0.034, 7, 6);
      const powderBaseMat = new T.MeshBasicMaterial({ color: 0xf4f7fa, transparent: true, opacity: 0.58, depthWrite: false });
      const powderGroup = new T.Group();
      powderGroup.name = 'ext_powder_cloud';
      root.add(powderGroup);
      for (let pi = 0; pi < 28; pi++) {
        const pm = new T.Mesh(powderGeo, powderBaseMat.clone());
        pm.position.set(0, 0.85, 0);
        pm.visible = false;
        powderGroup.add(pm);
        powderPool.push({ mesh: pm, pos: new T.Vector3(), vel: new T.Vector3(), life: 0, maxLife: 0.85 });
      }
      let powderCursor = 0, powderEmitAcc = 0;
      extMesh.userData.__extEmitPowder = function (originWorld, dirWorld, dt) {
        powderEmitAcc += dt;
        while (powderEmitAcc >= 0.026) {
          powderEmitAcc -= 0.026;
          const p = powderPool[powderCursor % powderPool.length];
          powderCursor++;
          p.pos.copy(originWorld);
          root.worldToLocal(p.pos);
          p.vel.copy(dirWorld).multiplyScalar(3.3 + Math.random() * 1.1);
          p.vel.x += (Math.random() - 0.5) * 0.55;
          p.vel.y += (Math.random() - 0.35) * 0.40;
          p.vel.z += (Math.random() - 0.5) * 0.55;
          p.life = 0.001;
          p.maxLife = 0.72 + Math.random() * 0.30;
          p.mesh.position.copy(p.pos);
          p.mesh.scale.setScalar(0.58);
          p.mesh.material.opacity = 0.60;
          p.mesh.visible = true;
        }
      };
      const prevExtraTick = root.userData.__tabletopExtraTick;
      root.userData.__tabletopExtraTick = function (dt) {
        if (prevExtraTick) prevExtraTick(dt);
        for (let pi = 0; pi < powderPool.length; pi++) {
          const p = powderPool[pi];
          if (p.life <= 0) continue;
          p.life += dt;
          if (p.life >= p.maxLife) { p.life = 0; p.mesh.visible = false; continue; }
          const u = p.life / p.maxLife;
          p.vel.multiplyScalar(Math.max(0.45, 1 - dt * 2.7));
          p.vel.y -= 0.32 * dt;
          p.pos.addScaledVector(p.vel, dt);
          if (p.pos.y < 0.04) p.pos.y = 0.04;
          p.mesh.position.copy(p.pos);
          p.mesh.scale.setScalar(0.58 + u * 2.9);
          p.mesh.material.opacity = 0.60 * (1 - u) * (1 - u);
        }
      };

      // Hinged Front Door (pivot on left edge x = -0.252, z = +0.120)
      const doorPivot = new T.Group();
      doorPivot.name = 'hydrant_door_pivot';
      doorPivot.position.set(-W * 0.5 + 0.018, cy, D * 0.5);
      detailG.add(doorPivot);

      const doorW = W - 0.036, doorH = H - 0.036;
      const doorLeaf = new T.Mesh(new T.BoxGeometry(doorW, doorH, 0.018), redMat);
      doorLeaf.position.set(doorW * 0.5, 0, 0.009);
      doorLeaf.castShadow = true; doorLeaf.receiveShadow = true;
      doorPivot.add(doorLeaf);

      for (const hy of [-0.28, 0.28]) {
        const hg = new T.Mesh(new T.CylinderGeometry(0.010, 0.010, 0.056, 8), steelMat);
        hg.position.set(0, hy, 0.012);
        doorPivot.add(hg);
      }
      const handle = new T.Mesh(new T.BoxGeometry(0.028, 0.11, 0.024), steelMat);
      handle.position.set(doorW - 0.042, -0.04, 0.026);
      doorPivot.add(handle);
      for (let i = 0; i < 3; i++) {
        const lv = new T.Mesh(new T.BoxGeometry(0.28, 0.009, 0.006), darkMat);
        lv.position.set(doorW * 0.5, -0.34 + i * 0.024, 0.019);
        doorPivot.add(lv);
      }
      const sign = new T.Mesh(new T.PlaneGeometry(0.36, 0.58), _makeHydrantSignMat());
      sign.position.set(doorW * 0.5 - 0.015, 0.05, 0.020);
      doorPivot.add(sign);

      // Top Red Indicator Beacon (real emissive + real PointLight + glow halo!)
      const stem = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.095, 8), steelMat);
      stem.position.set(0, 1.495, 0);
      detailG.add(stem);
      const bowl = new T.Mesh(new T.CylinderGeometry(0.050, 0.046, 0.024, 12), steelMat);
      bowl.position.set(0, 1.545, 0);
      detailG.add(bowl);

      const isLit = tier <= 1;
      const beaconMat = new T.MeshStandardMaterial({
        color: 0xd82418,
        emissive: 0xff2210,
        emissiveIntensity: isLit ? 1.65 : (tier === 2 ? 0.45 : 0.0),
        roughness: 0.28,
        metalness: 0.05,
      });
      const beaconGlobe = new T.Mesh(new T.SphereGeometry(0.054, 16, 12), beaconMat);
      beaconGlobe.scale.set(1, 0.85, 1);
      beaconGlobe.position.set(0, 1.592, 0);
      detailG.add(beaconGlobe);

      // Wide-angle shadow-casting SpotLight (routed to persistent Studio SpotPool): lights cabinet roof & surrounding ground while metal roof physically blocks interior bleed!
      const beaconLight = new T.SpotLight(0xff3422, isLit ? 1.55 : (tier === 2 ? 0.35 : 0), 3.4, Math.PI * 0.46, 0.90, 2.0);
      beaconLight.position.set(0, 1.66, 0.02);
      const beaconTgt = new T.Object3D();
      beaconTgt.position.set(0, 0.0, 0.02);
      detailG.add(beaconTgt);
      beaconLight.target = beaconTgt;
      beaconLight.castShadow = true;
      beaconLight.shadow.mapSize.set(256, 256);
      beaconLight.shadow.camera.near = 0.08;
      beaconLight.shadow.camera.far = 3.6;
      beaconLight.shadow.bias = -0.002;
      beaconLight.shadow.normalBias = 0.016;
      beaconLight.shadow.radius = 4;
      detailG.add(beaconLight);

      const beaconHalo = _makeGlowSprite(0xff3824, 0.18);
      beaconHalo.position.set(0, 1.595, 0);
      beaconHalo.visible = tier <= 2;
      beaconHalo.material.opacity = isLit ? 0.90 : 0.35;
      detailG.add(beaconHalo);

      // Dynamic door OBB collider
      const cols = root.userData.colliders || [];
      cols.push({
        id: 'hydrant_door',
        kind: 'door',
        shape: 'obb',
        box: [0, doorW, -doorH * 0.5, doorH * 0.5, -0.01, 0.032],
        node: doorPivot,
      });
      root.userData.colliders = cols;

      // ONLY 1 clean interactable slider: the hinged cabinet door (NO bogus extinguisher slider!)
      let doorVal = tier === 3 ? 0.35 : 0;
      const itDoor = {
        id: 'hydrant_door',
        label: '消火栓箱门',
        kind: 'hinge',
        node: doorPivot,
        requireDirectHit: true,
        animDuration: 0.52,
        value: doorVal,
        setValue(v) {
          doorVal = Math.max(0, Math.min(1, v));
          this.value = doorVal;
          doorPivot.rotation.y = -doorVal * 1.92;
          doorPivot.updateMatrixWorld(true);
        },
      };
      itDoor.setValue(doorVal);
      root.userData.interactables = [itDoor];

      // Register Fire Extinguisher onto the UNIFIED TabletopPhysics engine!
      const TabletopPhysics = window.HK && window.HK.TabletopPhysics;
      if (TabletopPhysics) {
        const sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
        sim.allowFallbackInteract = true;
        root.userData.__tabletopPhysics = sim;
        const extShelfInfo = {
          homePos: new T.Vector3(0.125, extShelfY + 0.215, -0.005),
          homeYaw: 0,
          containerLabel: '消火栓箱',
          requireDoorOpen: () => doorVal > 0.32,
        };
        const extBody = sim.addBody(extMesh, {
          id: 'hydrant_extinguisher',
          family: 'debrisScatter',
          variant: 'fireExtinguisher',
          label: 'ABC 干粉灭火器',
          x: 0.125, y: extShelfY + 0.215, z: -0.005, yaw: 0,
          mass: 5.8, shape: 'cylinder', rollable: true, canPickup: true,
          massPresets: [{ label: '空瓶(2.4kg)', mass: 2.4 }, { label: 'ABC干粉(5.8kg)', mass: 5.8 }, { label: '大型商用(9.2kg)', mass: 9.2 }],
          muSlide: 0.56, muRoll: 0.16, colliderLabel: '灭火器圆柱',
          physicsNote: 'E拾取/放回消火栓箱 · 持握U喷射干粉 · G抛掷真实物理侧倒滚停 · Q推倒滚转 · 真实人物碰撞',
          useKind: tier >= 3 ? 'none' : 'extinguisher',
          fragileKind: 'none',
          useAction: tier >= 3 ? '' : '按压喷射干粉',
          shelvedIn: extShelfInfo,
        });
        const exactY = extShelfY + extBody.meta.halfH + 0.001;
        extBody.pos.y = exactY;
        extBody.spawnPos.y = exactY;
        extShelfInfo.homePos.y = exactY;
        sim._syncTransform(extBody);
        sim.bindBodyColliders(extBody, root.userData.colliders, { prefix: 'dyn_hydrant' });
      }

      // Ensure fireHydrant base sits strictly flush on y = 0.000 (00 §1.4)
      if (parts.base) {
        parts.base.updateMatrixWorld(true);
        const bbBase = new T.Box3().setFromObject(parts.base);
        if (!bbBase.isEmpty() && Math.abs(bbBase.min.y) > 0.003 && Math.abs(bbBase.min.y) < 0.08) {
          const dy = -bbBase.min.y;
          [parts.base, parts.post, parts.body, parts.detail].forEach((g) => { if (g) g.position.y += dy; });
          if (root.userData.__tabletopPhysics && root.userData.__tabletopPhysics.bodies[0]) {
            const eb = root.userData.__tabletopPhysics.bodies[0];
            eb.pos.y += dy; eb.spawnPos.y += dy;
            if (eb.initShelvedIn && eb.initShelvedIn.homePos) eb.initShelvedIn.homePos.y += dy;
            root.userData.__tabletopPhysics._syncTransform(eb);
          }
          if (Array.isArray(root.userData.colliders)) {
            root.userData.colliders.forEach((c) => {
              if (!c || c.isDynamicBody || c.node) return;
              if (c.box && c.box.length === 6) { c.box[2] += dy; c.box[3] += dy; }
              if (c.p0 && c.p0.length === 3) c.p0[1] += dy;
              if (c.p1 && c.p1.length === 3) c.p1[1] += dy;
            });
          }
        }
      }

      // Gentle night pulse on red beacon
      const prevTick = root.userData.__streetTick;
      root.userData.__streetTick = (dt) => {
        if (prevTick) prevTick(dt);
        const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
        if (tier <= 1) {
          const pulse = 0.88 + 0.12 * Math.sin(performance.now() * 0.004);
          beaconMat.emissiveIntensity = Math.min(1.62, 1.15 * pulse * (0.85 + nm * 0.55));
          beaconLight.intensity = Math.min(1.62, 1.55 * pulse * (0.45 + nm * 0.58));
          beaconHalo.material.opacity = Math.min(0.62, 0.28 + nm * 0.32);
        } else if (tier === 2) {
          const flk = _occasionalFlicker(1.3);
          beaconMat.emissiveIntensity = 0.95 * flk;
          beaconLight.intensity = 0.85 * flk;
          beaconHalo.material.opacity = 0.32 * flk;
        }
      };
    } else if ((variant === 'postBoxSquare' || variant === 'postBoxRound') && detailG) {
      const redMat = new T.MeshStandardMaterial({
        color: tier >= 2 ? 0x8f2e24 : 0xc43225,
        roughness: tier >= 2 ? 0.72 : 0.46,
        metalness: 0.18,
      });
      const innerCavMat = new T.MeshStandardMaterial({ color: 0x383c40, roughness: 0.78 });
      const steelMat = new T.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.40, metalness: 0.68 });

      const doorPivot = new T.Group();
      doorPivot.name = 'postbox_door_pivot';
      detailG.add(doorPivot);

      let pbVal = tier === 3 ? 0.30 : 0;
      const isDoorOpen = () => pbVal > 0.32;

      if (variant === 'postBoxSquare' && bodyG) {
        // True hollow 5-wall square postbox (open on right collection side x = +0.23)
        while (bodyG.children.length) bodyG.remove(bodyG.children[0]);
        const BW = 0.46, BH = 0.72, BD = 0.42, wt = 0.022, by = 1.02;
        const addPBWall = (x, y, z, sx, sy, sz, mat) => {
          const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat);
          m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
          bodyG.add(m);
        };
        addPBWall(-BW * 0.5 + wt * 0.5, by, 0, wt, BH, BD, redMat);           // left
        addPBWall(0, by, BD * 0.5 - wt * 0.5, BW, BH, wt, redMat);            // front
        addPBWall(0, by, -BD * 0.5 + wt * 0.5, BW, BH, wt, redMat);           // back
        addPBWall(0, by + BH * 0.5 - wt * 0.5, 0, BW, wt, BD, redMat);        // top
        addPBWall(0, by - BH * 0.5 + wt * 0.5, 0, BW, wt, BD, redMat);        // bottom
        addPBWall(0, 1.385, 0, 0.48, 0.026, 0.44, redMat);                    // rain cap
        addPBWall(BW * 0.5 - wt * 0.5, 1.295, 0, wt, 0.17, BD, redMat);       // top rim
        addPBWall(BW * 0.5 - wt * 0.5, 0.685, 0, wt, 0.05, BD, redMat);       // bottom rim
        addPBWall(BW * 0.5 - wt * 0.5, 0.96, 0.18, wt, 0.50, 0.06, redMat);   // front jamb
        addPBWall(BW * 0.5 - wt * 0.5, 0.96, -0.18, wt, 0.50, 0.06, redMat);  // rear jamb
        // Inner shelf floor
        addPBWall(0, 0.70, 0, BW - wt * 2, 0.014, BD - wt * 2, innerCavMat);

        // Pickable stamped letters/postcards inside!
        _buildPickableLetters(bodyG, root, 4, new T.Vector3(0.06, 0.707, 0), isDoorOpen, '方型邮筒');

        for (let ci = detailG.children.length - 1; ci >= 0; ci--) {
          const ch = detailG.children[ci];
          if (ch !== doorPivot && ch.position && ch.position.x > 0.22) detailG.remove(ch);
        }
        // Outward-swinging right collection door (+Y rotation!)
        doorPivot.position.set(BW * 0.5, 0.96, -0.15);
        const leaf = new T.Mesh(new T.BoxGeometry(0.016, 0.50, 0.30), redMat);
        leaf.position.set(0.004, 0, 0.15);
        leaf.castShadow = true;
        doorPivot.add(leaf);
        const handle = new T.Mesh(new T.BoxGeometry(0.020, 0.085, 0.024), steelMat);
        handle.position.set(0.018, 0, 0.25);
        doorPivot.add(handle);
      } else if (bodyG) {
        // Round postbox: replace solid main cylinder with TRUE open-back hollow shell + recessed cavity + OUTWARD door!
        // Remove the solid main body cylinder (y≈0.90, height≈0.68) while preserving top rim & dome!
        for (let ci = bodyG.children.length - 1; ci >= 0; ci--) {
          const ch = bodyG.children[ci];
          if (ch.isMesh && ch.position.y > 0.60 && ch.position.y < 1.15) {
            bodyG.remove(ch);
          }
        }
        // Remove old static rear backDoor & lock from detailG (located near z < -0.15 or curved backDoor at y≈0.86)
        for (let ci = detailG.children.length - 1; ci >= 0; ci--) {
          const ch = detailG.children[ci];
          if (ch !== doorPivot && ch.position && (ch.position.z < -0.15 || (Math.abs(ch.position.y - 0.86) < 0.03 && ch.position.z === 0))) {
            detailG.remove(ch);
          }
        }
        // Rebuild hollow cylindrical shell:
        // 1) Lower solid collar y ∈ [0.56, 0.68]
        const lowerCollar = new T.Mesh(new T.CylinderGeometry(0.21, 0.21, 0.12, 22), redMat);
        lowerCollar.position.y = 0.62;
        lowerCollar.castShadow = true; lowerCollar.receiveShadow = true;
        bodyG.add(lowerCollar);
        // 2) Upper solid collar y ∈ [1.04, 1.24]
        const upperCollar = new T.Mesh(new T.CylinderGeometry(0.21, 0.21, 0.20, 22), redMat);
        upperCollar.position.y = 1.14;
        upperCollar.castShadow = true; upperCollar.receiveShadow = true;
        bodyG.add(upperCollar);
        // 3) Middle cylindrical arc with exact rear cutout matching 0.23m door width (zero side gaps!)
        const redDouble = redMat.clone();
        redDouble.side = T.DoubleSide;
        const halfGap = Math.asin(0.112 / 0.21); // ~0.562 rad each side of -Z
        const midArc = new T.Mesh(
          new T.CylinderGeometry(0.21, 0.21, 0.36, 26, 1, true, -Math.PI + halfGap, Math.PI * 2 - halfGap * 2),
          redDouble
        );
        midArc.position.y = 0.86;
        midArc.castShadow = true; midArc.receiveShadow = true;
        bodyG.add(midArc);
        // 4) Clean light-gray enamel recessed letter compartment (z ∈ [-0.18, 0.06])
        const cavLightMat = new T.MeshStandardMaterial({ color: 0x767c82, roughness: 0.72 });
        const addCavWall = (x, y, z, sx, sy, sz, mUse = cavLightMat) => {
          const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mUse);
          m.position.set(x, y, z);
          bodyG.add(m);
        };
        addCavWall(0, 0.86, 0.05, 0.228, 0.356, 0.014);      // inner back wall
        addCavWall(-0.112, 0.86, -0.065, 0.014, 0.356, 0.23); // left inner wall
        addCavWall(0.112, 0.86, -0.065, 0.014, 0.356, 0.23);  // right inner wall
        addCavWall(0, 0.685, -0.065, 0.228, 0.014, 0.23);     // inner floor
        addCavWall(0, 1.035, -0.065, 0.228, 0.014, 0.23);     // inner ceiling
        addCavWall(-0.116, 0.86, -0.178, 0.016, 0.364, 0.018, redMat);
        addCavWall(0.116, 0.86, -0.178, 0.016, 0.364, 0.018, redMat);

        // Pickable letters sitting cleanly on the recessed floor!
        _buildPickableLetters(bodyG, root, 4, new T.Vector3(0, 0.692, -0.075), isDoorOpen, '圆筒邮筒');

        // Rear Hinged Door swinging CLEANLY OUTWARD (+Y rotation from left jamb x=-0.116, z=-0.186!)
        doorPivot.position.set(-0.116, 0.86, -0.186);
        const leaf = new T.Mesh(new T.BoxGeometry(0.234, 0.362, 0.016), redMat);
        leaf.position.set(0.117, 0, -0.008);
        leaf.castShadow = true;
        doorPivot.add(leaf);
        const lock = new T.Mesh(new T.BoxGeometry(0.024, 0.070, 0.018), steelMat);
        lock.position.set(0.195, 0, -0.020);
        doorPivot.add(lock);
      }

      const itPostDoor = {
        id: 'postbox_door',
        label: '邮筒取信门',
        kind: 'hinge',
        node: doorPivot,
        requireDirectHit: true,
        animDuration: 0.45,
        value: pbVal,
        setValue(v) {
          pbVal = Math.max(0, Math.min(1, v));
          this.value = pbVal;
          // BOTH square (right side) & round (rear left hinge) swing OUTWARD with +pbVal * 1.75!
          doorPivot.rotation.y = pbVal * 1.75;
          doorPivot.updateMatrixWorld(true);
        },
      };
      itPostDoor.setValue(pbVal);
      root.userData.interactables = [itPostDoor];
      // Bind articulated door OBB collider directly to doorPivot so open/close stays 0mm-synced!
      if (Array.isArray(root.userData.colliders)) {
        if (variant === 'postBoxSquare') {
          root.userData.colliders.push({
            id: 'postbox_door_leaf',
            kind: 'door',
            shape: 'obb',
            node: doorPivot,
            linkedInteractable: 'postbox_door',
            box: [-0.008, 0.028, -0.25, 0.25, 0.0, 0.30],
          });
        } else {
          root.userData.colliders.push({
            id: 'postbox_door_leaf',
            kind: 'door',
            shape: 'obb',
            node: doorPivot,
            linkedInteractable: 'postbox_door',
            box: [0.0, 0.22, -0.17, 0.17, -0.025, 0.025],
          });
        }
        if (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.compileColliderIR === 'function') {
          root.userData.colliderIR = window.HKPhysicsKernel.compileColliderIR(root);
        }
      }
    }

    return res;
  }

  // ============================================================================
  // 2) Enhance ALL Pack 04 Luminous Assets for Real Night/Dusk Illumination!
  // ============================================================================
  function _enhanceLuminousProp(root, kind, tier) {
    if (!root) return;
    const isWorking = tier <= 1;
    const isFlicker = tier === 2;
    const lights = [];

    // 2A) Vending Machine: bright cool-white fluorescent showcase + glowing 110円 panel + floor spill!
    if (kind === 'vendingMachine') {
      const vmWin = root.getObjectByName('vm_displayWindow');
      const vmPanel = root.getObjectByName('vm_panel');
      const showcaseEmissiveMats = [];
      const panelEmissiveMats = [];

      if (vmWin) {
        const seen = new Set();
        vmWin.traverse((m) => {
          if (!m.isMesh || !m.material) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (seen.has(mat) || mat.transparent) continue;
            seen.add(mat);
            // Brighten inner back wall & cold/hot strips inside the glass showcase
            if (mat.color && (mat.color.r > 0.72 && mat.color.g > 0.72 && mat.color.b > 0.65)) {
              mat.emissive = mat.emissive || new T.Color();
              mat.emissive.setHex(0xeaf5ff);
              mat.emissiveIntensity = isWorking ? 1.75 : (isFlicker ? 0.45 : 0);
              mat.needsUpdate = true;
              showcaseEmissiveMats.push(mat);
            }
          }
        });
      }
      if (vmPanel) {
        const seenP = new Set();
        vmPanel.traverse((m) => {
          if (!m.isMesh || !m.material) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (seenP.has(mat)) continue;
            seenP.add(mat);
            if (mat.map) {
              mat.emissiveMap = mat.map;
              mat.emissive = mat.emissive || new T.Color();
              mat.emissive.setHex(0xffffff);
              mat.emissiveIntensity = isWorking ? 1.45 : (isFlicker ? 0.35 : 0);
              mat.needsUpdate = true;
              panelEmissiveMats.push(mat);
            }
          }
        });
      }

      // Per 05_SPECIAL_LIGHTING_SPEC.md §1.5: detach legacy unshadowed vmLight so ZERO ghost lights remain!
      const legacyVmLights = [];
      root.traverse((o) => { if (o.isLight) legacyVmLights.push(o); });
      for (const oldL of legacyVmLights) {
        oldL.intensity = 0;
        oldL.visible = false;
        oldL.userData.__hkDisabledLight = true;
        if (oldL.parent) oldL.parent.remove(oldL);
      }
      // Single clean downward-forward SpotLight positioned ahead of machine -> even ground glow, ZERO circular hotspot on drinks/body!
      const showcaseLight = new T.SpotLight(0xd8eeff, 0, 3.8, Math.PI * 0.36, 0.95, 2.0);
      showcaseLight.position.set(0, 1.52, 0.62);
      const vmTgt = new T.Object3D();
      vmTgt.position.set(0, 0.0, 1.35);
      root.add(vmTgt);
      showcaseLight.target = vmTgt;
      showcaseLight.castShadow = true;
      showcaseLight.shadow.mapSize.set(256, 256);
      showcaseLight.shadow.bias = -0.004;
      showcaseLight.userData.__boostedI = isWorking ? 4.4 : (isFlicker ? 1.4 : 0);
      showcaseLight.userData.__origBaseI = 0;
      root.add(showcaseLight);
      lights.push(showcaseLight);

      // Dynamic Night/Dusk + T2 fluorescent stutter tick
      const prevTick = root.userData.__streetTick;
      root.userData.__streetTick = (dt) => {
        if (prevTick) prevTick(dt);
        const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
        if (isWorking) {
          const factor = 0.12 + nm * 0.88;
          for (const mat of showcaseEmissiveMats) mat.emissiveIntensity = 0.45 * factor;
          for (const mat of panelEmissiveMats) mat.emissiveIntensity = 0.65 * factor;
          showcaseLight.intensity = showcaseLight.userData.__boostedI * nm;
        } else if (isFlicker) {
          const flk = _occasionalFlicker(3.1);
          const factor = (0.12 + nm * 0.88) * flk;
          for (const mat of showcaseEmissiveMats) mat.emissiveIntensity = 0.38 * factor;
          for (const mat of panelEmissiveMats) mat.emissiveIntensity = 0.42 * factor;
          showcaseLight.intensity = showcaseLight.userData.__boostedI * factor;
        }
        if (fakeDropGroup && fakeDropGroup.visible) fakeDropGroup.visible = false;
      };

      // Unified TabletopPhysics for dispensed drinks (replaces static dead vm_dispensedCans!)
      const fakeDropGroup = root.getObjectByName('vm_dispensedCans') || root.getObjectByName('vm_dispensedCan');
      if (fakeDropGroup) fakeDropGroup.visible = false;
      const TabletopPhysics = window.HK && window.HK.TabletopPhysics;
      const el = root.userData && (root.userData.electronicInteract || root.userData.electronic);
      if (TabletopPhysics && el && typeof el.trigger === 'function') {
        const sim = new TabletopPhysics(root, { noTable: true, tableTopY: 0 });
        sim.allowFallbackInteract = true;
        root.userData.__tabletopPhysics = sim;
        root.userData.colliders = root.userData.colliders || [];
        const drinkCycle = [
          { variant: 'sodaCan', label: '昭和汽水罐', mass: 0.36, isGlass: false },
          { variant: 'ramuneBottle', label: '弹珠汽水玻璃瓶', mass: 0.42, isGlass: true },
          { variant: 'coffeeCan', label: '热罐装咖啡', mass: 0.24, isGlass: false },
          { variant: 'milkBottle', label: '昭和玻璃牛奶瓶', mass: 0.40, isGlass: true },
        ];
        let vmRealDispCount = 0;
        const maxRealDrinks = tier <= 1 ? 8 : (tier === 2 ? 3 : 2);
        const origTrigger = el.trigger.bind(el);
        el.trigger = function () {
          const prevFakeLen = fakeDropGroup ? fakeDropGroup.children.length : 0;
          const resT = origTrigger.apply(this, arguments);
          const spawnedFake = fakeDropGroup && fakeDropGroup.children.length > prevFakeLen;
          if (fakeDropGroup) {
            fakeDropGroup.visible = false;
            while (fakeDropGroup.children.length) fakeDropGroup.remove(fakeDropGroup.children[0]);
          }
          if (Array.isArray(root.userData.colliders)) {
            root.userData.colliders = root.userData.colliders.filter((c) => !(c && c.id && c.id.startsWith('dropped_can_')));
          }
          if (spawnedFake && sim.bodies.length < maxRealDrinks) {
            const idx = vmRealDispCount++;
            const spec = drinkCycle[idx % drinkCycle.length];
            const scratch = new T.Group();
            let drinkMesh = null;
            try {
              const built = HKP.buildById('atomic_food_drink', 'bottlesAndCans', scratch, {
                variant: spec.variant,
                seed: 700 + idx * 31,
                weathering: tier >= 3 ? 0.65 : 0.08,
              });
              drinkMesh = (built && built.root) ? built.root : scratch.children[0];
            } catch (e) {}
            if (drinkMesh) {
              if (drinkMesh.parent) drinkMesh.parent.remove(drinkMesh);
              const sx = Math.sin(idx * 2.1 + 0.5) * 0.12;
              const body = sim.addBody(drinkMesh, {
                id: `vm_drink_${idx}`,
                family: 'bottlesAndCans',
                variant: spec.variant,
                label: spec.label,
                x: sx, y: 0.30, z: 0.46,
                yaw: Math.sin(idx * 3.1) * 0.55,
                initialTilt: Math.PI * 0.44,
                mass: spec.mass,
                shape: 'cylinder',
                rollable: true,
                canPickup: true,
                muSlide: 0.42,
                muRoll: 0.14,
                colliderLabel: spec.isGlass ? '玻璃饮料瓶圆柱' : '饮料罐圆柱',
                physicsNote: '真实物理滚落 · 真实人物碰撞 · Q踢滚 · E拾取 · U喝一口 · G抛掷' + (spec.isGlass ? '摔碎' : ''),
                useKind: 'drink',
                useAction: '喝一口',
                maxUses: 3,
                fragileKind: spec.isGlass ? 'glass_bottle' : 'none',
              });
              body.onSurface = false;
              body.vel.set(Math.sin(idx * 2.1 + 0.5) * 0.32, 0.04, 0.92 + (idx % 3) * 0.16);
              body.tiltDirX = 0;
              body.tiltDirZ = 1;
              body.tiltVel = 1.6;
              sim._syncTransform(body);
              sim.bindBodyColliders(body, root.userData.colliders, { prefix: 'dyn_vm' });
              if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                window.__hkStudio.refreshColliders();
              }
            }
          }
          return resT;
        };
      }
      return;
    }

    // 2B) Street Lamp (streetPost): light up the actual BULB + INNER BOWL + halo sprite + downward SpotLight!
    if (kind === 'streetPost') {
      const bulbMats = [];
      const bowlMats = [];
      let spotL = null;
      let bulbMesh = null;

      root.traverse((o) => {
        if (o.isSpotLight) {
          spotL = o;
          o.decay = 2.0;
          o.distance = 11.5;
          o.angle = Math.PI * 0.30;
          o.castShadow = true;
          o.shadow.mapSize.set(512, 512);
          o.shadow.bias = -0.002;
          o.penumbra = 0.88;
          o.userData.__boostedI = isWorking ? 20.0 : (isFlicker ? 6.5 : 0);
          lights.push(o);
        } else if (o.isMesh && o.material && !Array.isArray(o.material)) {
          const mat = o.material;
          // Detect the glass bulb (transparent matte sphere with warm emissive color 0xffa838)
          if (mat.emissive && mat.transparent && mat.opacity > 0.7 && mat.opacity < 0.96) {
            bulbMats.push(mat);
            bulbMesh = o;
          } else if (o.geometry && o.geometry.type === 'ConeGeometry' && o.geometry.parameters) {
            if (o.geometry.parameters.radius < 0.232) {
              // Inner white reflective bowl (r=0.226): BackSide ONLY so glow is strictly underneath shade!
              mat.side = T.BackSide;
              mat.needsUpdate = true;
              bowlMats.push(mat);
            } else {
              // Outer green metal lampshade (r=0.240): solid opaque FrontSide metal on top, NEVER emissive!
              mat.side = T.FrontSide;
              if (mat.emissive) mat.emissiveIntensity = 0;
              mat.needsUpdate = true;
            }
          }
        }
      });

      // Per 05_SPECIAL_LIGHTING_SPEC.md §1.2: NEVER attach 360-deg halo sprites to shaded lamps (they bleed above the opaque metal cone!)
      const haloSp = null;

      if (spotL || bulbMats.length > 0) {
        const applyStreetLampGlow = () => {
          const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
          const el = root.userData && (root.userData.electronicInteract || root.userData.electronic);
          const manualOff = el && el.clickCount > 0 && el.state === 'idle';
          if (isWorking) {
            const on = !manualOff && (nm > 0.18 || (el && el.state === 'on'));
            const k = on ? Math.min(1.0, Math.max(0.65, 0.45 + nm * 0.55)) : 0;
            for (const m of bulbMats) {
              m.emissive.setHex(0xffd682);
              m.emissiveIntensity = on ? (1.62 * k) : 0.08;
            }
            for (const m of bowlMats) {
              m.emissive.setHex(0xffc068);
              m.emissiveIntensity = on ? (0.65 * k) : 0;
            }
            if (spotL) spotL.intensity = on ? (spotL.userData.__boostedI * k) : 0;
            if (haloSp) { haloSp.visible = on; haloSp.material.opacity = on ? Math.min(0.95, 0.55 + nm * 0.4) : 0; }
          } else if (isFlicker) {
            const flk = _occasionalFlicker(4.9);
            const on = !manualOff && nm > 0.18;
            const k = on ? (0.45 + nm * 0.55) * flk : 0;
            for (const m of bulbMats) {
              m.emissive.setHex(0xffb858);
              m.emissiveIntensity = 1.9 * k;
            }
            for (const m of bowlMats) {
              m.emissive.setHex(0xffa848);
              m.emissiveIntensity = 0.75 * k;
            }
            if (spotL) spotL.intensity = spotL.userData.__boostedI * k;
            if (haloSp) { haloSp.visible = on && flk > 0.2; haloSp.material.opacity = 0.48 * flk; }
          }
        };
        // Wrap native electronicInteract.tick (and electronic.onTick) so our glow runs AFTER native reset!
        const el = root.userData && (root.userData.electronicInteract || root.userData.electronic);
        if (el) {
          for (const fnKey of ['update', 'tick', 'onTick']) {
            if (typeof el[fnKey] === 'function') {
              const origFn = el[fnKey];
              el[fnKey] = function (dt) {
                origFn.call(this, dt);
                applyStreetLampGlow();
              };
            }
          }
        }
        const prevTick = root.userData.__streetTick;
        root.userData.__streetTick = (dt) => {
          if (prevTick) prevTick(dt);
          applyStreetLampGlow();
        };
      }
      return;
    }

    // 2C) Phone Booth: remove bogus handset slider, fix original `payG` bug in handsetTether with live dynamic cord, boost night ceiling light!
    if (kind === 'phoneBooth') {
      if (Array.isArray(root.userData.interactables)) {
        root.userData.interactables = root.userData.interactables.filter((it) => it.id !== 'handset');
        for (const it of root.userData.interactables) {
          if (it.id === 'door' || (it.label && it.label.includes('门'))) it.requireDirectHit = true;
        }
      }
      const hsPiv = root.getObjectByName('pb_handset');
      const cordMesh = root.getObjectByName('pb_dynamicCord');
      const cradleLever = root.getObjectByName('pb_cradleLever');
      if (hsPiv && hsPiv.parent) {
        const pg = hsPiv.parent;
        const bodyD = 0.15;
        const cordAnchor = new T.Vector3(-0.072, -0.168, bodyD * 0.62);
        const cordTipLocal = new T.Vector3(0.002, -0.118, 0);
        const posCradled = new T.Vector3(-0.156, 0.015, bodyD * 0.58);
        const posDangle = new T.Vector3(-0.152, -0.445, 0.345);
        let hsMode = tier >= 3 ? 'dangling' : 'cradled';
        let _lastKey = '';
        const _tmpTip = new T.Vector3();
        const _tmpLocal = new T.Vector3();

        const rebuildCord = (isDangle) => {
          if (!cordMesh) return;
          hsPiv.updateMatrix();
          _tmpTip.copy(cordTipLocal).applyMatrix4(hsPiv.matrix);
          const key = `${isDangle ? 1 : 0}|${Math.round(_tmpTip.x * 500)},${Math.round(_tmpTip.y * 500)},${Math.round(_tmpTip.z * 500)}`;
          if (key === _lastKey) return;
          _lastKey = key;
          const shelfTopY = -0.252; // Strictly above shelf surface (y=-0.30) with 4.8cm clearance!
          const shelfFrontZ = 0.325; // Strictly in front of shelf lip (z=0.30)!
          let pts;
          if (isDangle) {
            pts = [
              cordAnchor.clone(),
              new T.Vector3(-0.105, Math.max(shelfTopY, cordAnchor.y - 0.05), 0.18),
              new T.Vector3(-0.135, shelfTopY, shelfFrontZ),
              new T.Vector3(_tmpTip.x, (shelfTopY + _tmpTip.y) * 0.5, Math.max(shelfFrontZ + 0.02, _tmpTip.z)),
              _tmpTip.clone(),
            ];
          } else {
            const midX = (cordAnchor.x + _tmpTip.x) * 0.5 - 0.015;
            if (_tmpTip.y < shelfTopY && _tmpTip.z > shelfFrontZ - 0.02) {
              // Handset held below shelf height in front of booth: route cleanly OVER the front shelf lip!
              pts = [
                cordAnchor.clone(),
                new T.Vector3(cordAnchor.x - 0.01, Math.max(shelfTopY, cordAnchor.y - 0.05), 0.19),
                new T.Vector3(midX, shelfTopY + 0.012, shelfFrontZ + 0.018),
                new T.Vector3((midX + _tmpTip.x) * 0.5, (shelfTopY + _tmpTip.y) * 0.5, Math.max(shelfFrontZ + 0.03, (_tmpTip.z + shelfFrontZ) * 0.5)),
                _tmpTip.clone(),
              ];
            } else {
              const midZ = (cordAnchor.z + _tmpTip.z) * 0.5 + 0.02;
              const rawSagY = Math.min(cordAnchor.y, _tmpTip.y) - 0.065;
              const p1Z = cordAnchor.z + (_tmpTip.z - cordAnchor.z) * 0.33;
              const p2Z = midZ;
              const p3Z = cordAnchor.z + (_tmpTip.z - cordAnchor.z) * 0.72;
              const clampY = (y, z) => (z < shelfFrontZ ? Math.max(shelfTopY, y) : y);
              pts = [
                cordAnchor.clone(),
                new T.Vector3(cordAnchor.x - 0.015, clampY(rawSagY + 0.02, p1Z), p1Z),
                new T.Vector3(midX, clampY(rawSagY, p2Z), p2Z),
                new T.Vector3(_tmpTip.x - 0.01, clampY(_tmpTip.y - 0.02, p3Z), p3Z),
                _tmpTip.clone(),
              ];
            }
          }
          const newGeo = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, 0.0068, 7, false);
          if (cordMesh.geometry) cordMesh.geometry.dispose();
          cordMesh.geometry = newGeo;
        };

        root.userData.handsetTether = {
          maxCordLength: HKP.INTERACT_REACH,
          getMode() { return hsMode; },
          getAnchorWorldPos(out = new T.Vector3()) {
            pg.updateMatrixWorld(true);
            return out.copy(cordAnchor).applyMatrix4(pg.matrixWorld);
          },
          updatePlayerHandWorld(worldPos, handYaw = 0) {
            pg.updateMatrixWorld(true);
            _tmpLocal.copy(worldPos);
            pg.worldToLocal(_tmpLocal);
            hsPiv.position.copy(_tmpLocal);
            hsPiv.rotation.set(-0.22, handYaw * 0.25, -0.28);
            hsPiv.userData.__hkSkipCollide = true;
            if (cradleLever) cradleLever.rotation.z = -0.32;
            hsMode = 'playerHeld';
            rebuildCord(false);
          },
          detachToDangle() {
            hsMode = 'dangling';
            hsPiv.userData.__hkSkipCollide = false;
            hsPiv.position.copy(posDangle);
            hsPiv.rotation.set(0.12, 0.28, Math.PI);
            if (cradleLever) cradleLever.rotation.z = -0.32;
            rebuildCord(true);
          },
          hangUp() {
            hsMode = 'cradled';
            hsPiv.userData.__hkSkipCollide = false;
            hsPiv.position.copy(posCradled);
            hsPiv.rotation.set(0, 0, 0);
            if (cradleLever) cradleLever.rotation.z = 0;
            rebuildCord(false);
          },
        };
        // Prevent original buildRetroPayphone electronicInteract.update from overwriting cordMesh/hsPiv while player holds or dangles handset!
        const pbEl = root.userData && (root.userData.electronicInteract || root.userData.electronic);
        if (pbEl) {
          for (const fnKey of ['update', 'tick', 'onTick']) {
            if (typeof pbEl[fnKey] === 'function') {
              const origFn = pbEl[fnKey];
              pbEl[fnKey] = function (dt) {
                if (hsMode === 'playerHeld' || hsMode === 'dangling') return;
                origFn.call(this, dt);
              };
            }
          }
        }
      }
      // Disable any unshadowed original PointLight inside booth and use ONE downward shadow-casting SpotLight!
      const _rmLights = [];
      root.traverse((o) => {
        if (o.isPointLight || o.isSpotLight) {
          o.intensity = 0;
          o.visible = false;
          o.userData.__hkDisabledLight = true;
          _rmLights.push(o);
        }
      });
      for (const rl of _rmLights) { if (rl.parent) rl.parent.remove(rl); }
      const boothLight = new T.SpotLight(0xffe8b8, 0, 4.8, Math.PI * 0.40, 0.92, 2.0);
      boothLight.position.set(0, 2.08, 0.04);
      const bTgt = new T.Object3D();
      bTgt.position.set(0, 0.0, 0.04);
      root.add(bTgt);
      boothLight.target = bTgt;
      boothLight.castShadow = true;
      boothLight.shadow.mapSize.set(256, 256);
      boothLight.shadow.camera.near = 0.1;
      boothLight.shadow.camera.far = 5.0;
      boothLight.shadow.bias = -0.004;
      boothLight.userData.__boostedI = isWorking ? 7.5 : (isFlicker ? 2.4 : 0);
      root.add(boothLight);
      lights.push(boothLight);
    }

    // 2C-bis) Traffic Signal (trafficSignal): remove legacy unshadowed PointLights, use ONE directional forward-downward SpotLight synced to active lens!
    if (kind === 'trafficSignal') {
      const _rmSigLights = [];
      root.traverse((o) => {
        if (o.isPointLight || o.isSpotLight) {
          o.intensity = 0; o.visible = false; o.userData.__hkDisabledLight = true;
          _rmSigLights.push(o);
        }
      });
      for (const rl of _rmSigLights) { if (rl.parent) rl.parent.remove(rl); }
    }
    if (kind === 'trafficSignal' && (isWorking || isFlicker)) {
      root.updateMatrixWorld(true);
      const lensMats = [];
      let headY = 3.45, headX = -0.85;
      root.traverse((o) => {
        if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.emissive) {
          const hex = o.material.emissive.getHex();
          // Match red/yellow/green signal lenses on the upper vehicle head (y > 2.4)
          const wp = new T.Vector3();
          o.getWorldPosition(wp);
          if (wp.y > 2.4 && (hex !== 0x000000)) {
            lensMats.push({ mat: o.material, color: o.material.emissive.clone(), pos: wp.clone() });
            headY = wp.y;
            headX = wp.x;
          }
        }
      });
      const sigSpot = new T.SpotLight(0x20e090, 0, 7.2, Math.PI * 0.36, 0.94, 2.0);
      sigSpot.position.set(headX, headY - 0.06, 0.38);
      const sigTgt = new T.Object3D();
      sigTgt.position.set(headX, 0.0, 2.25);
      root.add(sigTgt);
      sigSpot.target = sigTgt;
      sigSpot.castShadow = true;
      sigSpot.shadow.mapSize.set(256, 256);
      sigSpot.shadow.camera.near = 0.2;
      sigSpot.shadow.camera.far = 7.8;
      sigSpot.shadow.bias = -0.002;
      sigSpot.shadow.radius = 4;
      root.add(sigSpot);

      const prevSigTick = root.userData.__streetTick;
      root.userData.__streetTick = (dt) => {
        if (prevSigTick) prevSigTick(dt);
        const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
        let best = null, bestI = 0.05;
        for (let i = 0; i < lensMats.length; i++) {
          const ei = lensMats[i].mat.emissiveIntensity || 0;
          if (ei > bestI) { bestI = ei; best = lensMats[i]; }
        }
        if (best && nm > 0.15) {
          sigSpot.color.copy(best.color);
          const base = isWorking ? 5.2 : 2.0;
          sigSpot.intensity = base * Math.min(1.0, (nm - 0.15) / 0.65);
        } else {
          sigSpot.intensity = 0;
        }
      };
    }

    // 2D) Compliance with 05_SPECIAL_LIGHTING_SPEC.md:
    //     Never blanket-boost retroSignboard / unknown lights to 22.0 or add unshadowed sign PointLights!
    //     Only enforce castShadow + physical decay on active lights, and cap emissive <= 1.25 to prevent washout.
    root.traverse((o) => {
      if ((o.isSpotLight || o.isPointLight) && !lights.includes(o) && !o.userData.__hkDisabledLight && o.visible !== false) {
        o.decay = 2.0;
        if (!o.castShadow) {
          o.castShadow = true;
          o.shadow.mapSize.set(256, 256);
          o.shadow.camera.near = 0.08;
          o.shadow.camera.far = Math.max(3.5, (o.distance || 4.0) + 0.5);
          o.shadow.bias = -0.003;
        }
        if (o.isSpotLight && o.penumbra < 0.85) o.penumbra = 0.88;
      }
      if (kind === 'trafficSignal' && o.isMesh && o.geometry && o.geometry.type !== 'PlaneGeometry') {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    if (kind !== 'retroSignboard' && (isWorking || isFlicker)) {
      const seenMats = new Set();
      root.traverse((m) => {
        if (!m.isMesh || !m.material) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (seenMats.has(mat)) continue;
          seenMats.add(mat);
          if (mat.emissive && mat.emissiveIntensity > 0.05) {
            mat.emissiveIntensity = Math.min(1.65, mat.emissiveIntensity);
          }
        }
      });
    }

    if (lights.length > 0) {
      const prevTick = root.userData.__streetTick;
      let autoLitDone = false;
      root.userData.__streetTick = (dt) => {
        if (prevTick) prevTick(dt);
        const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
        if (nm > 0.22 && isWorking) {
          for (let i = 0; i < lights.length; i++) {
            const L = lights[i];
            if (L.intensity > 0.01 || !autoLitDone) {
              L.intensity = L.userData.__boostedI * (0.72 + nm * 0.65);
            }
          }
          autoLitDone = true;
        } else if (nm <= 0.22 && autoLitDone) {
          for (let i = 0; i < lights.length; i++) {
            const L = lights[i];
            if (L.intensity > 0.01) {
              L.intensity = Math.max(L.userData.__origBaseI || 0, L.userData.__boostedI * 0.22);
            }
          }
          autoLitDone = false;
        }
      };
    }
  }

  // Persistent Studio SpotLight Pool (05_SPECIAL_LIGHTING_SPEC.md §5):
  // Keeps a constant 2-SpotLight shadow signature on the shared Studio turntable scene so switching
  // between ANY lit or unlit props triggers ZERO WebGL GLSL shader recompilations and ZERO shadow target leaks!
  function _ensureStudioSpotPool() {
    const sc = window.__hkStudio && window.__hkStudio.scene;
    if (!sc) return null;
    if (sc.userData.__hkSpotPool) return sc.userData.__hkSpotPool;
    const pool = [];
    for (let i = 0; i < 2; i++) {
      const sp = new T.SpotLight(0xffffff, 0, 8.0, Math.PI * 0.38, 0.90, 2.0);
      sp.position.set(0, 3.0 + i * 0.2, 0.5);
      sp.castShadow = true;
      sp.shadow.mapSize.set(256, 256);
      sp.shadow.camera.near = 0.12;
      sp.shadow.camera.far = 8.5;
      sp.shadow.bias = -0.0025;
      sp.shadow.normalBias = 0.015;
      sp.shadow.radius = 4;
      const tgt = new T.Object3D();
      tgt.position.set(0, 0, 0);
      sc.add(tgt);
      sp.target = tgt;
      sc.add(sp);
      pool.push(sp);
    }
    sc.userData.__hkSpotPool = pool;
    return pool;
  }

  // Pre-compile all distinct Studio shader permutations (snow onBeforeCompile + MeshPhongMaterial + emissiveMap + transparent)
  // in staged background slices right after startup so first-time prop switching has ZERO GLSL compile stutter!
  function _warmupStudioShaders() {
    if (!window.HIKARI_PROP_STUDIO_MODE) return;
    const st = window.__hkStudio;
    if (!st || !st.renderer || !st.scene || !st.camera || typeof HKP.buildById !== 'function') {
      setTimeout(_warmupStudioShaders, 150);
      return;
    }
    if (window.__hkShaderWarmupStarted) return;
    window.__hkShaderWarmupStarted = true;
    _ensureStudioSpotPool();

    const specs = [
      ['street_municipal', 'streetPost', 'streetLamp'],
      ['street_municipal', 'vendingMachine', 'drinkTall'],
      ['street_municipal', 'streetLandmarks', 'fireHydrant'],
      ['street_municipal', 'phoneBooth', 'classic'],
      ['street_municipal', 'trafficSignal', 'standard'],
    ];

    // Wait 180ms after studio boot so initial frame renders immediately without delay
    let idx = 0;
    const step = () => {
      if (idx >= specs.length) {
        window.__hkShaderWarmupDone = true;
        return;
      }
      const [packId, propId, variant] = specs[idx++];
      const tmpHost = new T.Group();
      tmpHost.name = '__hkShaderWarmup';
      tmpHost.scale.set(0.0001, 0.0001, 0.0001);
      tmpHost.position.set(0, -50, 0);
      let res = null;
      try {
        res = HKP.buildById(packId, propId, tmpHost, { variant, seed: 101, weathering: 0.38 });
      } catch (_) {}
      // Strip any extra lights/colliders/tickers so warmup stays strictly read-only
      if (res && res.root) {
        res.root.traverse((o) => {
          if (o.isLight && o.parent) o.parent.remove(o);
        });
      }
      st.scene.add(tmpHost);
      const cleanup = () => {
        st.scene.remove(tmpHost);
        setTimeout(step, 24);
      };
      if (typeof st.renderer.compileAsync === 'function') {
        st.renderer.compileAsync(tmpHost, st.camera, st.scene).then(cleanup).catch(() => {
          try { st.renderer.compile(tmpHost, st.camera, st.scene); } catch (_) {}
          cleanup();
        });
      } else {
        try { st.renderer.compile(tmpHost, st.camera, st.scene); } catch (_) {}
        cleanup();
      }
    };
    setTimeout(step, 180);
  }
  _warmupStudioShaders();

  // Detach prop-local SpotLights/PointLights from scene graph and bind up to 2 SpotLights to the persistent pool via lightweight anchors
  function _routeRootLightsToPool(root) {
    if (!root) return;
    const spotLights = [];
    const pointLights = [];
    root.traverse((o) => {
      if (o.userData && o.userData.__hkDisabledLight) return;
      if (o.isSpotLight && o.visible !== false) spotLights.push(o);
      else if (o.isPointLight && o.visible !== false) pointLights.push(o);
    });
    // Disable stray PointLights so NUM_POINT_LIGHT_SHADOWS stays 0 (zero 6-face cubemap stalls / shader recompile)
    for (const pl of pointLights) {
      pl.intensity = 0;
      pl.visible = false;
      pl.castShadow = false;
      pl.userData.__hkDisabledLight = true;
      if (pl.parent) pl.parent.remove(pl);
    }
    if (!spotLights.length) return;
    const bindings = [];
    for (let i = 0; i < spotLights.length; i++) {
      const sl = spotLights[i];
      if (i < 2 && sl.parent) {
        const posAnchor = new T.Object3D();
        posAnchor.name = '__hkSpotPosAnchor_' + i;
        posAnchor.position.copy(sl.position);
        sl.parent.add(posAnchor);
        let tgtAnchor = sl.target;
        if (!tgtAnchor || !tgtAnchor.parent) {
          tgtAnchor = new T.Object3D();
          tgtAnchor.name = '__hkSpotTgtAnchor_' + i;
          tgtAnchor.position.set(sl.position.x, 0, sl.position.z);
          sl.parent.add(tgtAnchor);
        }
        sl.parent.remove(sl);
        bindings.push({ src: sl, posAnchor, tgtAnchor });
      } else {
        sl.intensity = 0;
        sl.visible = false;
        sl.castShadow = false;
        if (sl.parent) sl.parent.remove(sl);
      }
    }
    root.userData.__hkPoolLights = bindings;
  }
  window.__hkRouteRootLightsToPool = _routeRootLightsToPool;

  if (typeof HKP.buildById === 'function') {
    const origBuildById = HKP.buildById;
    HKP.buildById = function (packId, propId, parent, opts = {}) {
      const res = origBuildById.call(this, packId, propId, parent, opts);
      if (packId === 'street_municipal' && res && res.root) {
        if (res.root.userData && Array.isArray(res.root.userData.colliders)) {
          res.root.userData.colliders.forEach((c) => {
            if (!c) return;
            if (!c.shape && Array.isArray(c.box) && c.box.length === 6) c.shape = 'obb';
            if (c.r !== undefined && c.radius === undefined) { c.radius = c.r; delete c.r; }
          });
        }
        if (propId === 'streetLandmarks') {
          _enhanceStreetLandmarks(res, opts);
        } else if (
          propId === 'streetPost' ||
          propId === 'vendingMachine' ||
          propId === 'phoneBooth' ||
          propId === 'trafficSignal' ||
          propId === 'retroSignboard'
        ) {
          const tier = _getTier(res.root, res.weathering);
          _enhanceLuminousProp(res.root, propId, tier);
        }
        _ensureStudioSpotPool();
        _routeRootLightsToPool(res.root);
      } else if (packId === 'vehicles_mobility' && res && res.root) {
        const r = res.root;
        // Mark canned 'roll' slider as Mode A turntable-only so Mode B (First-Person) NEVER shows "[E] 关闭/复位「推动/车轮滚动」"!
        if (r.userData && Array.isArray(r.userData.interactables)) {
          for (const it of r.userData.interactables) {
            if (it && it.id === 'roll') {
              it.animDuration = 0.95;
              it.modeAOnly = true;
            }
          }
        }
        if (propId === 'handTruck' && (opts.variant === 'wheelbarrow' || (r.name && r.name.includes('wheelbarrow')))) {
          // Fix floating leg crossbar at x=-0.20, y=0.12 (mid-air between U-legs at x=-0.291 and x=-0.089!)
          const frameG = r.getObjectByName('ht_frame');
          if (frameG) {
            frameG.traverse((o) => {
              if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry') {
                if (Math.abs(o.position.x - (-0.20)) < 0.02 && Math.abs(o.position.y - 0.12) < 0.02 && Math.abs(o.position.z) < 0.02) {
                  o.position.x = -0.291; // Weld cleanly onto rear U-leg uprights!
                }
              }
            });
          }
        } else if (propId === 'bicycle') {
          const isKids = (opts.variant === 'kidsBike' || (r.name && r.name.includes('kidsBike')));
          const isMamaOrDeliv = (opts.variant === 'mamachari' || opts.variant === 'deliveryBike' || (r.name && (r.name.includes('mamachari') || r.name.includes('deliveryBike'))));
          // 1) mamachari & deliveryBike: anchor floating front of rear rack (bk_rack) into seat-tube junction with twin chrome mounting arms!
          if (isMamaOrDeliv) {
            const rackG = r.getObjectByName('bk_rack');
            if (rackG) {
              let rackMat = null;
              rackG.traverse((o) => { if (!rackMat && o.isMesh && o.material) rackMat = o.material; });
              if (!rackMat) rackMat = new T.MeshStandardMaterial({ color: 0xb8c0c6, roughness: 0.35, metalness: 0.7 });
              const isDeliv = (opts.variant === 'deliveryBike' || (r.name && r.name.includes('deliveryBike')));
              const rW = isDeliv ? 0.24 : 0.16;
              const rL = isDeliv ? 0.44 : 0.36;
              const rx = -0.52, ry = 0.715, stX = -0.18, stY = 0.72;
              for (const rz of [-rW * 0.42, rW * 0.42]) {
                const p0 = new T.Vector3(rx + rL * 0.48, ry, rz);
                const p1 = new T.Vector3(stX, stY, 0);
                const dir = new T.Vector3().subVectors(p1, p0);
                const len = dir.length();
                const arm = new T.Mesh(new T.CylinderGeometry(0.007, 0.007, len, 6), rackMat);
                arm.position.copy(p0).addScaledVector(dir, 0.5);
                arm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
                arm.castShadow = true;
                rackG.add(arm);
              }
            }
          }
          // 2) kidsBike: remove unnecessary kickstand mesh & collider + scale to true 14-16" child bike + zero-slip wheel roll sync!
          if (isKids) {
            const frameG = r.getObjectByName('bk_frame');
            if (frameG) {
              const toRemove = [];
              frameG.traverse((o) => {
                if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry') {
                  if (o.position.x > -0.365 && o.position.x < -0.30 && o.position.z > 0.055 && o.position.z < 0.095 && o.position.y < 0.145) {
                    toRemove.push(o);
                  }
                }
              });
              for (const o of toRemove) { if (o.parent) o.parent.remove(o); }
            }
            if (r.userData && Array.isArray(r.userData.colliders)) {
              r.userData.colliders = r.userData.colliders.filter((c) => c && c.id !== 'kickstand');
            }
            const kScale = 0.56 / 0.72;
            const rollG = r.getObjectByName('bk_roll');
            if (rollG) rollG.scale.setScalar(kScale);
            if (r.userData && Array.isArray(r.userData.interactables)) {
              const itRoll = r.userData.interactables.find((it) => it && it.id === 'roll');
              if (itRoll && typeof itRoll.setValue === 'function') {
                const origSet = itRoll.setValue.bind(itRoll);
                itRoll.setValue = function (v) {
                  origSet(v);
                  if (rollG) rollG.position.x *= kScale;
                };
                itRoll.setValue(itRoll.value || 0);
              }
            }
          }
        }

        // =========================================================================
        // Pack 05 Unified Wheeled Rigid-Body Physics + Modular Cargo System (v4.5)
        // Covers: bicycle (4), shoppingCart[cartStandard], handTruck (3)
        // =========================================================================
        const isCartStd = (propId === 'shoppingCart' && (opts.variant === 'cartStandard' || (!opts.variant && !(r.name && (r.name.includes('handBasket') || r.name.includes('basketStack')))) || (r.name && r.name.includes('cartStandard'))));
        const isHandBasket = (propId === 'shoppingCart' && (opts.variant === 'handBasket' || (r.name && r.name.includes('handBasket'))));
        const isBasketStack = (propId === 'shoppingCart' && (opts.variant === 'basketStack' || (r.name && r.name.includes('basketStack'))));
        if (propId === 'bicycle' || propId === 'handTruck' || isCartStd || isHandBasket || isBasketStack) {
          const rollG = r.getObjectByName('bk_roll') || r.getObjectByName('ht_roll') || r.getObjectByName('sc_roll');
          if (rollG) {
            rollG.rotation.order = 'YXZ';
            const vName = isCartStd ? 'cartStandard' : (isHandBasket ? 'handBasket' : (isBasketStack ? 'basketStack' : (opts.variant || (r.name || '').split('_').pop() || propId)));
            const specMap = {
              mamachari:    { label: '昭和买菜车',     baseMass: 18.5, wheelR: 0.335, muRoll: 0.145, muLat: 0.48, canGrabHandle: false, tipThresh: 0.85, sideTilt: 1.38, sideRestY: 0.08, pushPitch: 0,     pushLiftY: 0,    grabDist: 1.10, grabRotOffset: Math.PI * 0.5 },
              roadClassic:  { label: '复古直梁公路车', baseMass: 11.5, wheelR: 0.335, muRoll: 0.135, muLat: 0.46, canGrabHandle: false, tipThresh: 0.78, sideTilt: 1.38, sideRestY: 0.08, pushPitch: 0,     pushLiftY: 0,    grabDist: 1.10, grabRotOffset: Math.PI * 0.5 },
              deliveryBike: { label: '邮递加重自行车', baseMass: 23.0, wheelR: 0.335, muRoll: 0.155, muLat: 0.52, canGrabHandle: false, tipThresh: 0.95, sideTilt: 1.38, sideRestY: 0.09, pushPitch: 0,     pushLiftY: 0,    grabDist: 1.12, grabRotOffset: Math.PI * 0.5 },
              kidsBike:     { label: '儿童辅助轮童车', baseMass:  8.2, wheelR: 0.260, muRoll: 0.145, muLat: 0.45, canGrabHandle: false, tipThresh: 1.45, sideTilt: 1.32, sideRestY: 0.07, pushPitch: 0,     pushLiftY: 0,    grabDist: 0.92, grabRotOffset: Math.PI * 0.5 },
              cartStandard: { label: '超市金属手推车', baseMass: 18.0, wheelR: 0.052, muRoll: 0.140, muLat: 0.46, canGrabHandle: true,  isHandheldCarrier: false, tipThresh: 1.40, sideTilt: 1.48, sideRestY: 0.28, pushPitch: 0,     pushLiftY: 0,    grabDist: 1.06, grabRotOffset: Math.PI * 0.5, handleName: 'sc_handle' },
              handBasket:   { label: '超市手提购物篮', baseMass:  1.2, wheelR: 0.050, muRoll: 0.400, muLat: 0.40, canGrabHandle: true,  isHandheldCarrier: true,  tipThresh: 0.85, sideTilt: 1.48, sideRestY: 0.15, pushPitch: 0,     pushLiftY: 0,    grabDist: 0.56, grabRotOffset: 0,             handleName: 'sc_handle' },
              basketStack:  { label: '5层叠放购物篮',  baseMass:  3.8, wheelR: 0.050, muRoll: 0.450, muLat: 0.45, canGrabHandle: true,  isHandheldCarrier: true,  tipThresh: 1.05, sideTilt: 1.48, sideRestY: 0.18, pushPitch: 0,     pushLiftY: 0,    grabDist: 0.62, grabRotOffset: 0,             handleName: 'sc_handle' },
              flatCart:     { label: '蓝色折把平板车', baseMass: 14.5, wheelR: 0.054, muRoll: 0.240, muLat: 0.72, canGrabHandle: true,  tipThresh: 1.55, sideTilt: 1.48, sideRestY: 0.25, pushPitch: 0,     pushLiftY: 0,    grabDist: 1.04, grabRotOffset: Math.PI * 0.5, handleName: 'ht_handle' },
              sackTruck:    { label: '立式搬运拉货车', baseMass: 11.0, wheelR: 0.115, muRoll: 0.155, muLat: 0.40, canGrabHandle: true,  tipThresh: 1.15, sideTilt: 1.48, sideRestY: 0.24, pushPitch: 0.30,  pushLiftY: 0.02, grabDist: 0.92, grabRotOffset: Math.PI * 0.5, handleName: 'ht_handle' },
              wheelbarrow:  { label: '独轮铁斗工地车', baseMass: 16.0, wheelR: 0.195, muRoll: 0.165, muLat: 0.50, canGrabHandle: true,  tipThresh: 1.25, sideTilt: 1.42, sideRestY: 0.24, pushPitch: -0.17, pushLiftY: 0.09, grabDist: 1.18, grabRotOffset: Math.PI * 0.5, handleName: 'ht_handle' },
            };
            const sp = specMap[vName] || specMap.flatCart;

            // Collect wheel pivots & bicycle crank/pedal pivots for infinite zero-slip rotation
            const mainWheels = [];
            const auxWheels = [];
            let crankG = null;
            const pedals = [];
            if (propId === 'bicycle') {
              const rwG = r.getObjectByName('bk_rearWheel');
              const fwG = r.getObjectByName('bk_frontWheel');
              if (rwG) {
                let first = true;
                for (const ch of rwG.children) {
                  if (ch.isGroup) {
                    if (first) { mainWheels.push(ch); first = false; }
                    else auxWheels.push(ch);
                  }
                }
              }
              if (fwG) {
                for (const ch of fwG.children) { if (ch.isGroup) mainWheels.push(ch); }
              }
              crankG = r.getObjectByName('bk_crankPivot');
              if (crankG) {
                for (const ch of crankG.children) {
                  if (ch.isMesh && ch.geometry && ch.geometry.type === 'ExtrudeGeometry') pedals.push(ch);
                }
              }
            } else {
              const wG = r.getObjectByName('ht_wheels') || r.getObjectByName('sc_wheels');
              if (wG) {
                for (const ch of wG.children) { if (ch.isGroup) mainWheels.push(ch); }
              }
            }

            const handleNode = sp.handleName ? r.getObjectByName(sp.handleName) : null;

            // 100% Single-Source Library Prefab Loader (Pack 01 / Pack 02 / Pack 07) — ZERO inline crude placeholder meshes!
            const _buildCargoPrefab = (kind, idx = 0) => {
              const tmpParent = new T.Group();
              const buildLib = (packId, pId, variant, scaleTo = null) => {
                try {
                  if (HKP && typeof HKP.buildById === 'function') {
                    const out = HKP.buildById(packId, pId, tmpParent, { variant, weathering: opts.weathering ?? 0.35, seed: 300 + idx * 17 });
                    const meshRoot = (out && out.root) ? out.root : tmpParent.children[0];
                    if (meshRoot) {
                      tmpParent.remove(meshRoot);
                      const _authoredCols = (meshRoot.userData && Array.isArray(meshRoot.userData.colliders) && meshRoot.userData.colliders.length)
                        ? meshRoot.userData.colliders.slice() : null;
                      const _nestedSim = meshRoot.userData && meshRoot.userData.__tabletopPhysics;
                      if (meshRoot.userData) { delete meshRoot.userData.__tabletopPhysics; }
                      meshRoot.updateMatrixWorld(true);
                      const bb = new T.Box3().setFromObject(meshRoot);
                      if (scaleTo && !bb.isEmpty()) {
                        const sz = bb.getSize(new T.Vector3());
                        const mx = Math.max(sz.x, sz.y, sz.z) || 1;
                        if (mx > scaleTo) meshRoot.scale.multiplyScalar(scaleTo / mx);
                        meshRoot.updateMatrixWorld(true);
                      }
                      const bb2 = new T.Box3().setFromObject(meshRoot);
                      const c2 = bb2.getCenter(new T.Vector3());
                      meshRoot.position.set(-c2.x, -bb2.min.y, -c2.z);
                      const wrap = new T.Group();
                      wrap.add(meshRoot);
                      if (typeof HKP.recordSubAssetUse === 'function') {
                        HKP.recordSubAssetUse(r, packId, pId, variant);
                      }
                      if (meshRoot.userData && Array.isArray(meshRoot.userData.interactables)) {
                        for (const it of meshRoot.userData.interactables) {
                          if (it && it.node) {
                            it.node.userData = it.node.userData || {};
                            it.node.userData.fpInteractable = it;
                          }
                        }
                        wrap.userData._sourceInteractables = meshRoot.userData.interactables.slice();
                      }
                      if (_authoredCols) {
                        const alignChild = meshRoot.children.find((ch) => ch && ch.name === '__hk_align');
                        wrap.userData._sourceColliders = _authoredCols;
                        wrap.userData._sourceColliderNode = alignChild || meshRoot;
                      }
                      if (_nestedSim && Array.isArray(_nestedSim.bodies) && _nestedSim.bodies.length > 0) {
                        wrap.userData._nestedShelvedBodies = _nestedSim.bodies.filter((nb) => nb && nb.shelvedIn && nb.canPickup);
                        wrap.userData._nestedScale = meshRoot.scale.x || 1;
                      }
                      return wrap;
                    }
                  }
                } catch (_e) {}
                return null;
              };
              // Pack 01: atomic_food_drink (exact propId = bottlesAndCans / produceItems)
              if (kind === 'sakeBottle')   return buildLib('atomic_food_drink', 'bottlesAndCans', 'sakeBottle', 0.28);
              if (kind === 'ramuneBottle') return buildLib('atomic_food_drink', 'bottlesAndCans', 'ramuneBottle', 0.23);
              if (kind === 'sodaCan')      return buildLib('atomic_food_drink', 'bottlesAndCans', 'sodaCan', 0.14);
              if (kind === 'coffeeCan')    return buildLib('atomic_food_drink', 'bottlesAndCans', 'coffeeCan', 0.12);
              if (kind === 'milkBottle')   return buildLib('atomic_food_drink', 'bottlesAndCans', 'milkBottle', 0.22);
              if (kind === 'watermelon')   return buildLib('atomic_food_drink', 'produceItems',   'watermelon', 0.24);
              if (kind === 'cabbage')      return buildLib('atomic_food_drink', 'produceItems',   'cabbage', 0.20);
              if (kind === 'kabocha')      return buildLib('atomic_food_drink', 'produceItems',   'kabocha', 0.20);
              if (kind === 'mikan')        return buildLib('atomic_food_drink', 'produceItems',   'mikan', 0.11);
              if (kind === 'apple')        return buildLib('atomic_food_drink', 'produceItems',   'apple', 0.11);
              if (kind === 'daikon')       return buildLib('atomic_food_drink', 'produceItems',   'daikon', 0.26);
              if (kind === 'carrot')       return buildLib('atomic_food_drink', 'produceItems',   'carrot', 0.18);
              if (kind === 'eggplant')     return buildLib('atomic_food_drink', 'produceItems',   'eggplant', 0.16);
              // Pack 02: containers_debris (formal tested small assets)
              if (kind === 'woodCrate')        return buildLib('containers_debris', 'cratesAndBoxes', 'woodCrate', 0.38);
              if (kind === 'beerCrate')        return buildLib('containers_debris', 'cratesAndBoxes', 'beerCrate', 0.36);
              if (kind === 'cardboardBox')     return buildLib('containers_debris', 'cratesAndBoxes', 'cardboardBox', 0.34);
              if (kind === 'produceCrate')     return buildLib('containers_debris', 'cratesAndBoxes', 'produceCrate', 0.36);
              if (kind === 'jerryCan')         return buildLib('containers_debris', 'cratesAndBoxes', 'jerryCan', 0.36);
              if (kind === 'milkBox')          return buildLib('containers_debris', 'cratesAndBoxes', 'milkBox', 0.28);
              if (kind === 'trafficCone')      return buildLib('containers_debris', 'utilityBins',    'trafficCone', 0.42);
              if (kind === 'hollowBucket')     return buildLib('containers_debris', 'utilityBins',    'hollowBucket', 0.28);
              if (kind === 'burlapSack')       return buildLib('containers_debris', 'cellarStorageItems', 'burlapSack', 0.42);
              if (kind === 'burlapSackSmall')  return buildLib('containers_debris', 'cellarStorageItems', 'burlapSack', 0.36);
              if (kind === 'tire')             return buildLib('containers_debris', 'debrisScatter',  'tire', 0.40);
              if (kind === 'bookStack')        return buildLib('containers_debris', 'debrisScatter',  'bookStack', 0.24);
              if (kind === 'pottedPlant')      return buildLib('containers_debris', 'debrisScatter',  'pottedPlant', 0.28);
              if (kind === 'fireExtinguisher') return buildLib('containers_debris', 'debrisScatter',  'fireExtinguisher', 0.44);
              // Pack 07: industrial_infra
              if (kind === 'toolBox')          return buildLib('industrial_infra',  'railAndWorkYard', 'toolBox', 0.40);
              if (kind === 'toolBoxCompact')   return buildLib('industrial_infra',  'railAndWorkYard', 'toolBox', 0.31);
              return null;
            };

            // Unified CargoCarrier Zone, Per-Container Whitelist Table & Presets (v3.2)
            // Every loadable carrier declares an explicit `allowedItems` whitelist; securedCargo carriers lock cargo until Q-topple!
            const CARGO_KIND_LABELS = {
              sakeBottle: '清酒玻璃瓶', milkBottle: '玻璃牛奶瓶', ramuneBottle: '弹珠汽水瓶',
              sodaCan: '汽水易拉罐', coffeeCan: '罐装咖啡',
              watermelon: '昭和西瓜', cabbage: '卷心菜', kabocha: '南瓜',
              mikan: '蜜柑', apple: '红苹果', daikon: '白萝卜', carrot: '胡萝卜', eggplant: '茄子',
              woodCrate: '木质周转箱', beerCrate: '啤酒周转筐', cardboardBox: '封口纸箱',
              produceCrate: '蔬果周转箱', jerryCan: '红色储液桶', milkBox: '光坂牛乳箱',
              trafficCone: '安全路锥', hollowBucket: '灰浆塑料桶',
              burlapSack: '粗麻货袋', burlapSackSmall: '粗麻货袋(小)',
              tire: '废旧轮胎', bookStack: '旧书捆叠', pottedPlant: '陶土盆栽',
              fireExtinguisher: 'ABC干粉灭火器', toolBox: '工务工具箱', toolBoxCompact: '紧凑工具箱',
            };
            const cargoZoneMap = {
              cartStandard: {
                carrierType: 'cavity',
                securedCargo: false,
                allowedItems: ['sakeBottle', 'milkBottle', 'ramuneBottle', 'sodaCan', 'coffeeCan', 'watermelon', 'cabbage', 'kabocha', 'mikan', 'apple', 'daikon', 'carrot', 'eggplant', 'bookStack', 'cardboardBox'],
                deckMuStatic: 0.56, deckMuKinetic: 0.42,
                minX: -0.15, maxX: 0.42, minZ: -0.165, maxZ: 0.165, baseY: 0.551, topY: 0.94,
                freeSlots: [[-0.08, 0.551, -0.09], [0.06, 0.551, -0.10], [0.12, 0.551, 0.08], [0.28, 0.551, -0.08], [0.26, 0.551, 0.08]],
                presets: {
                  empty:     { label: '空车', items: [] },
                  groceries: { label: '模块A · 超市饮品采购套', items: [
                    { kind: 'sakeBottle',   label: '清酒玻璃瓶', mass: 1.1,  pos: [-0.08, 0.551, -0.09], yaw: 0.2,  fragile: true },
                    { kind: 'milkBottle',   label: '玻璃牛奶瓶', mass: 0.75, pos: [ 0.06, 0.551, -0.10], yaw: -0.2, fragile: true },
                    { kind: 'ramuneBottle', label: '弹珠汽水瓶', mass: 0.6,  pos: [ 0.12, 0.551,  0.08], yaw: -0.3, fragile: true },
                    { kind: 'sodaCan',      label: '汽水易拉罐', mass: 0.4,  pos: [ 0.28, 0.551, -0.08], yaw: 0.5 },
                    { kind: 'coffeeCan',    label: '罐装咖啡',   mass: 0.35, pos: [ 0.26, 0.551,  0.08], yaw: 0.1 },
                  ]},
                  produce:   { label: '模块B · 八百屋蔬果套', items: [
                    { kind: 'watermelon',   label: '昭和西瓜',   mass: 4.2,  pos: [-0.045, 0.551, -0.040], yaw: 0.3 },
                    { kind: 'cabbage',      label: '卷心菜',     mass: 1.4,  pos: [ 0.135, 0.551,  0.060], yaw: -0.4 },
                    { kind: 'kabocha',      label: '南瓜',       mass: 1.8,  pos: [ 0.315, 0.551, -0.055], yaw: 0.8 },
                  ]},
                  bulk:      { label: '模块C · 商铺补货套', items: [
                    { kind: 'cardboardBox', label: '封口纸箱',   mass: 4.5,  pos: [ 0.01, 0.551,  0.00], yaw: 0.0 },
                    { kind: 'bookStack',    label: '旧书捆叠',   mass: 3.0,  pos: [ 0.27, 0.551,  0.00], yaw: 0.05 },
                  ]},
                },
                defaultPreset: 'groceries',
              },
              flatCart: {
                carrierType: 'deck',
                securedCargo: true,
                allowedItems: ['cardboardBox', 'woodCrate', 'beerCrate', 'produceCrate', 'toolBox', 'toolBoxCompact', 'jerryCan', 'burlapSack', 'burlapSackSmall', 'trafficCone', 'fireExtinguisher', 'hollowBucket', 'tire', 'bookStack'],
                deckMuStatic: 0.85, deckMuKinetic: 0.65,
                minX: -0.33, maxX: 0.41, minZ: -0.25, maxZ: 0.25, baseY: 0.178, topY: 0.80,
                freeSlots: [[-0.18, 0.178, -0.10], [-0.18, 0.178, 0.10], [0.16, 0.178, -0.11], [0.18, 0.178, 0.12]],
                presets: {
                  empty:        { label: '空车', items: [] },
                  construction: { label: '模块A · 工地施工套', items: [
                    { kind: 'toolBox',     label: '工务工具箱', mass: 6.5,  pos: [-0.21, 0.178,  0.00], yaw: Math.PI * 0.5 },
                    { kind: 'jerryCan',    label: '红色储液桶', mass: 12.0, pos: [ 0.16, 0.178, -0.14], yaw: 0.0 },
                    { kind: 'trafficCone', label: '安全路锥',   mass: 1.4,  pos: [ 0.17, 0.178,  0.13], yaw: 0.0 },
                  ]},
                  restock:      { label: '模块B · 商铺补货套', items: [
                    { kind: 'woodCrate',    label: '木质周转箱', mass: 8.5,  pos: [-0.14, 0.178, 0.00], yaw: 0.0 },
                    { kind: 'beerCrate',    label: '啤酒周转筐', mass: 14.0, pos: [ 0.23, 0.178, 0.00], yaw: Math.PI * 0.5 },
                    { kind: 'cardboardBox', label: '封口纸箱',   mass: 4.2,  pos: [-0.14, 0.424, 0.00], yaw: 0.04 },
                  ]},
                  heavy:        { label: '模块C · 重载搬运套', items: [
                    { kind: 'burlapSack',       label: '粗麻货袋',     mass: 22.0, pos: [-0.11, 0.178, 0.00], yaw: 0.04 },
                    { kind: 'fireExtinguisher', label: 'ABC干粉灭火器', mass: 5.8, pos: [ 0.26, 0.178, 0.00], yaw: 0.0 },
                  ]},
                },
                defaultPreset: 'construction',
              },
              sackTruck: {
                carrierType: 'lplate',
                securedCargo: true,
                // Explicitly EXCLUDES milkBox (wall-mounted household box), loose bottles/cans/fruits, cones, tools, trash!
                allowedItems: ['cardboardBox', 'woodCrate', 'beerCrate', 'produceCrate', 'burlapSack', 'burlapSackSmall', 'tire', 'jerryCan'],
                deckMuStatic: 0.72, deckMuKinetic: 0.55,
                // Red backrest front face is at x = +0.024 -> all boxes rotated with narrow side in X and minX >= +0.035 (ZERO frame impaling!)
                minX: 0.04, maxX: 0.30, minZ: -0.19, maxZ: 0.19, baseY: 0.024, topY: 0.94,
                freeSlots: [[0.17, 0.024, 0], [0.17, 0.275, 0], [0.17, 0.525, 0]],
                presets: {
                  empty:  { label: '空车', items: [] },
                  boxes:  { label: '模块A · 商铺叠箱套', items: [
                    { kind: 'cardboardBox', label: '封口纸箱(下)', mass: 4.8, pos: [0.172, 0.024, 0], yaw: Math.PI * 0.5 },
                    { kind: 'cardboardBox', label: '封口纸箱(中)', mass: 4.2, pos: [0.172, 0.273, 0], yaw: Math.PI * 0.5 },
                    { kind: 'cardboardBox', label: '封口纸箱(顶)', mass: 3.6, pos: [0.172, 0.522, 0], yaw: Math.PI * 0.5 },
                  ]},
                  crates: { label: '模块B · 饮料仓储套', items: [
                    { kind: 'beerCrate',    label: '啤酒周转筐(下)', mass: 14.0, pos: [0.168, 0.024, 0], yaw: Math.PI * 0.5 },
                    { kind: 'beerCrate',    label: '啤酒周转筐(上)', mass: 14.0, pos: [0.168, 0.280, 0], yaw: Math.PI * 0.5 },
                  ]},
                  heavy:  { label: '模块C · 仓储重载套', items: [
                    { kind: 'woodCrate',    label: '木质周转箱', mass: 9.5, pos: [0.174, 0.024, 0], yaw: Math.PI * 0.5 },
                    { kind: 'tire',         label: '废旧轮胎',   mass: 9.5, pos: [0.105, 0.270, 0], yaw: Math.PI * 0.5 },
                  ]},
                },
                defaultPreset: 'boxes',
              },
              wheelbarrow: {
                carrierType: 'trough',
                securedCargo: true,
                allowedItems: ['toolBox', 'toolBoxCompact', 'hollowBucket', 'burlapSack', 'burlapSackSmall', 'pottedPlant', 'trafficCone', 'jerryCan', 'tire'],
                deckMuStatic: 0.68, deckMuKinetic: 0.50,
                // Steel tub bottom top-face is y = 0.399, inner floor X in [-0.22, +0.25], Z in [-0.16, +0.16]
                minX: -0.21, maxX: 0.26, minZ: -0.15, maxZ: 0.15, baseY: 0.399, topY: 0.84,
                freeSlots: [[-0.11, 0.399, 0], [0.13, 0.399, 0]],
                presets: {
                  empty:     { label: '空车', items: [] },
                  siteTools: { label: '模块A · 工地器具套', items: [
                    { kind: 'toolBoxCompact', label: '工务工具箱', mass: 5.5, pos: [-0.11, 0.399, 0.00], yaw: Math.PI * 0.5 },
                    { kind: 'hollowBucket',   label: '灰浆塑料桶', mass: 4.5, pos: [ 0.13, 0.399, 0.00], yaw: 0.0 },
                  ]},
                  bags:      { label: '模块B · 麻袋清运套', items: [
                    { kind: 'burlapSackSmall', label: '粗麻货袋', mass: 18.0, pos: [ 0.02, 0.399, 0.00], yaw: 0.0 },
                  ]},
                  garden:    { label: '模块C · 园林与路障套', items: [
                    { kind: 'pottedPlant',  label: '陶土盆栽',   mass: 4.2, pos: [-0.09, 0.399, 0.00], yaw: 0.2 },
                    { kind: 'trafficCone',  label: '安全路锥',   mass: 1.4, pos: [ 0.17, 0.399, 0.00], yaw: 0.0 },
                  ]},
                },
                defaultPreset: 'siteTools',
              },
              handBasket: {
                minX: -0.185, maxX: 0.185, minZ: -0.115, maxZ: 0.115, baseY: 0.024, topY: 0.215,
                carrierType: 'cavity',
                securedCargo: false,
                allowedItems: ['ramuneBottle', 'milkBottle', 'sakeBottle', 'sodaCan', 'coffeeCan', 'mikan', 'apple', 'carrot', 'eggplant'],
                deckMuStatic: 0.62, deckMuKinetic: 0.48,
                freeSlots: [[-0.09, 0.024, -0.04], [0.09, 0.024, -0.04], [-0.09, 0.024, 0.04], [0.09, 0.024, 0.04], [0.0, 0.024, 0.0]],
                presets: {
                  groceries: {
                    label: '日常杂货 (4件)',
                    items: [
                      { kind: 'ramuneBottle', label: '弹珠汽水', mass: 0.65, pos: [-0.09, 0.024, -0.04], yaw: 0.2, fragile: true },
                      { kind: 'sodaCan',      label: '汽水罐',   mass: 0.40, pos: [ 0.08, 0.024, -0.04], yaw: 0.6 },
                      { kind: 'coffeeCan',    label: '罐装咖啡', mass: 0.35, pos: [-0.08, 0.024,  0.045], yaw: 1.1 },
                      { kind: 'mikan',        label: '蜜柑',     mass: 0.25, pos: [ 0.09, 0.024,  0.045], yaw: 0.0 },
                    ],
                  },
                  drinks: {
                    label: '瓶罐饮料 (3件)',
                    items: [
                      { kind: 'sakeBottle',   label: '清酒瓶',   mass: 1.25, pos: [-0.09, 0.024,  0.0], yaw: 0.1, fragile: true },
                      { kind: 'milkBottle',   label: '牛奶瓶',   mass: 0.85, pos: [ 0.01, 0.024, -0.03], yaw: 0.4, fragile: true },
                      { kind: 'sodaCan',      label: '汽水罐',   mass: 0.40, pos: [ 0.10, 0.024,  0.03], yaw: 0.9 },
                    ],
                  },
                  empty: { label: '空篮（自由装填）', items: [] },
                },
                defaultPreset: 'groceries',
              },
              basketStack: {
                minX: -0.185, maxX: 0.185, minZ: -0.115, maxZ: 0.115, baseY: 0.254, topY: 0.455,
                carrierType: 'cavity',
                securedCargo: false,
                allowedItems: ['ramuneBottle', 'milkBottle', 'sodaCan', 'coffeeCan', 'mikan', 'apple', 'carrot', 'eggplant'],
                deckMuStatic: 0.62, deckMuKinetic: 0.48,
                freeSlots: [[-0.09, 0.254, -0.04], [0.09, 0.254, -0.04], [-0.09, 0.254, 0.04], [0.09, 0.254, 0.04]],
                presets: {
                  empty: { label: '空篮叠放（顶篮可装）', items: [] },
                  topDrinks: {
                    label: '顶篮试装 (3件)',
                    items: [
                      { kind: 'ramuneBottle', label: '弹珠汽水', mass: 0.65, pos: [-0.09, 0.254, 0.0], yaw: 0.2, fragile: true },
                      { kind: 'sodaCan',      label: '汽水罐',   mass: 0.40, pos: [ 0.02, 0.254, 0.02], yaw: 0.7 },
                      { kind: 'apple',        label: '红苹果',   mass: 0.25, pos: [ 0.10, 0.254, -0.02], yaw: 0.0 },
                    ],
                  },
                },
                defaultPreset: 'empty',
              },
            };

            // Expose unified per-container whitelist registry on HKProps so every runtime & tool queries one single source of truth
            if (HKP) {
              HKP.CONTAINER_LOAD_WHITELIST = HKP.CONTAINER_LOAD_WHITELIST || {};
              HKP.CARGO_KIND_LABELS = Object.assign(HKP.CARGO_KIND_LABELS || {}, CARGO_KIND_LABELS);
              for (const [ck, cz] of Object.entries(cargoZoneMap)) {
                const fullKey = (ck === 'cartStandard' || ck === 'handBasket' || ck === 'basketStack')
                  ? `shoppingCart:${ck}` : `handTruck:${ck}`;
                const entry = {
                  id: ck,
                  fullKey,
                  label: (specMap[ck] && specMap[ck].label) || ck,
                  securedCargo: !!cz.securedCargo,
                  allowedItems: cz.allowedItems.slice(),
                };
                HKP.CONTAINER_LOAD_WHITELIST[ck] = entry;
                HKP.CONTAINER_LOAD_WHITELIST[fullKey] = entry;
              }
              if (typeof HKP.canContainerAccept !== 'function') {
                HKP.canContainerAccept = function(containerKey, itemOrKind) {
                  const reg = HKP.CONTAINER_LOAD_WHITELIST && HKP.CONTAINER_LOAD_WHITELIST[containerKey];
                  if (!reg || !Array.isArray(reg.allowedItems)) return false;
                  let kind = '';
                  if (typeof itemOrKind === 'string') {
                    kind = itemOrKind.includes(':') ? itemOrKind.split(':').pop() : itemOrKind;
                  } else if (itemOrKind && typeof itemOrKind === 'object') {
                    kind = String(itemOrKind.variant || itemOrKind.kind || '');
                    if (kind.includes(':')) kind = kind.split(':').pop();
                  }
                  if (!kind) return false;
                  if (reg.allowedItems.includes(kind)) return true;
                  // Alias normalization (e.g. cannedCoffee <-> coffeeCan)
                  if (kind === 'cannedCoffee' && reg.allowedItems.includes('coffeeCan')) return true;
                  if (kind === 'coffeeCan' && reg.allowedItems.includes('cannedCoffee')) return true;
                  return false;
                };
              }
            }

            const cargoZone = cargoZoneMap[vName] || null;
            const TabletopPhysics = window.HK && window.HK.TabletopPhysics;
            let cargoSim = null;
            if (cargoZone && TabletopPhysics) {
              // Unified v4.8: strip any legacy ContainerPhysics & hook attach() so cartStandard runs 100% on CargoCarrier + TabletopPhysics!
              const stripLegacyCP = (targetRoot) => {
                if (!targetRoot) return;
                const oldFill = targetRoot.getObjectByName && targetRoot.getObjectByName('__hkCustomFill');
                if (oldFill && oldFill.parent) oldFill.parent.remove(oldFill);
                if (targetRoot.userData && targetRoot.userData.__containerPhysics) {
                  const oldCSim = targetRoot.userData.__containerPhysics;
                  if (oldCSim.fillGroup && oldCSim.fillGroup.parent) oldCSim.fillGroup.parent.remove(oldCSim.fillGroup);
                  delete targetRoot.userData.__containerPhysics;
                }
              };
              if (isCartStd || isHandBasket || isBasketStack) {
                stripLegacyCP(r);
                if (HKP && HKP.ContainerPhysics && typeof HKP.ContainerPhysics.attach === 'function' && !HKP.ContainerPhysics.__v48UnifiedHooked) {
                  const _origAttach = HKP.ContainerPhysics.attach.bind(HKP.ContainerPhysics);
                  HKP.ContainerPhysics.attach = function(tRoot, tParts, cKey) {
                    if (tRoot && tRoot.userData && tRoot.userData.__vehiclePhysics && tRoot.userData.__vehiclePhysics.cargoZone) {
                      stripLegacyCP(tRoot);
                      return null;
                    }
                    return _origAttach(tRoot, tParts, cKey);
                  };
                  HKP.ContainerPhysics.__v48UnifiedHooked = true;
                }
              }
              cargoSim = new TabletopPhysics(r, { noTable: true, tableTopY: 0 });
              cargoSim.allowFallbackInteract = true;
              r.userData.__tabletopPhysics = cargoSim;
            }
            if (vName === 'sackTruck' && Array.isArray(r.userData.colliders) && rollG) {
              if (!r.userData.colliders.some(c => c && c.id === 'sack_backframe')) {
                r.userData.colliders.push(
                  { id: 'sack_backframe', kind: 'solid', shape: 'obb', node: rollG, box: [-0.032, 0.032, 0.02, 1.12, -0.215, 0.215] },
                  { id: 'sack_toe_guard', kind: 'solid', shape: 'obb', node: rollG, box: [-0.18, 0.286, 0.0, 0.16, -0.245, 0.245] }
                );
              }
            }

            const _vTmpPos = new T.Vector3();
            const _vTmpQuat = new T.Quaternion();
            const _vRollQuat = new T.Quaternion();

            // Architectural invariant (@correct Class 1): never leave vehicle/basket colliders orphaned on static root
            if (Array.isArray(r.userData.colliders)) {
              for (const c of r.userData.colliders) {
                if (c && !c._isVehicleCargo && !c.node) c.node = rollG;
              }
            }
            // Architectural invariant (@correct Class 24): derive tipping ground clearance directly from rollG Box3
            // (eliminates hardcoded sideRestY guesses that buried kidsBike training wheels & bike handlebars underground)
            const _TILT_SAMPLES = 8;
            const _tiltRestPos = new Float32Array(_TILT_SAMPLES + 1);
            const _tiltRestNeg = new Float32Array(_TILT_SAMPLES + 1);
            {
              const savedPos = rollG.position.clone();
              const savedRot = rollG.rotation.clone();
              const tmpBox = new T.Box3();
              rollG.rotation.order = 'YXZ';
              rollG.position.set(0, 0, 0);
              for (let k = 0; k <= _TILT_SAMPLES; k++) {
                const ang = (k / _TILT_SAMPLES) * sp.sideTilt;
                rollG.rotation.set(ang, 0, 0);
                rollG.updateMatrixWorld(true);
                tmpBox.setFromObject(rollG);
                _tiltRestPos[k] = (!tmpBox.isEmpty() && Number.isFinite(tmpBox.min.y))
                  ? Math.max(0, -tmpBox.min.y) : (k / _TILT_SAMPLES) * sp.sideRestY;
                rollG.rotation.set(-ang, 0, 0);
                rollG.updateMatrixWorld(true);
                tmpBox.setFromObject(rollG);
                _tiltRestNeg[k] = (!tmpBox.isEmpty() && Number.isFinite(tmpBox.min.y))
                  ? Math.max(0, -tmpBox.min.y) : (k / _TILT_SAMPLES) * sp.sideRestY;
              }
              rollG.position.copy(savedPos);
              rollG.rotation.copy(savedRot);
              rollG.updateMatrixWorld(true);
            }
            const vSim = {
              root: r,
              rollNode: rollG,
              handleNode,
              propId,
              variant: vName,
              label: sp.label,
              baseMass: sp.baseMass,
              mass: sp.baseMass,
              wheelR: sp.wheelR,
              muRoll: sp.muRoll,
              muLat: sp.muLat,
              canGrabHandle: !!sp.canGrabHandle,
              isHandheldCarrier: !!sp.isHandheldCarrier,
              tipThresh: sp.tipThresh,
              sideTilt: sp.sideTilt,
              sideRestYPos: _tiltRestPos[_TILT_SAMPLES],
              sideRestYNeg: _tiltRestNeg[_TILT_SAMPLES],
              sideRestY: Math.max(_tiltRestPos[_TILT_SAMPLES], _tiltRestNeg[_TILT_SAMPLES]),
              getGroundRestY(tiltVal = this.tilt) {
                const absT = Math.abs(tiltVal || 0);
                if (absT <= 1e-5 || !this.sideTilt) return 0;
                const tbl = tiltVal >= 0 ? _tiltRestPos : _tiltRestNeg;
                const f = Math.min(1, absT / this.sideTilt) * _TILT_SAMPLES;
                const i0 = Math.floor(f);
                const i1 = Math.min(_TILT_SAMPLES, i0 + 1);
                const frac = f - i0;
                return tbl[i0] + (tbl[i1] - tbl[i0]) * frac;
              },
              pushPitch: sp.pushPitch || 0,
              pushLiftY: sp.pushLiftY || 0,
              grabDist: sp.grabDist,
              grabRotOffset: (() => {
                if (handleNode) {
                  rollG.updateMatrixWorld(true);
                  const hBox = new T.Box3().setFromObject(handleNode);
                  const invR = new T.Matrix4().copy(rollG.matrixWorld).invert();
                  const hc = hBox.getCenter(new T.Vector3()).applyMatrix4(invR);
                  if (Math.abs(hc.x) > 0.03) return hc.x < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
                }
                return sp.grabRotOffset;
              })(),
              cargoZone,
              cargoSim,
              currentPreset: cargoZone ? cargoZone.defaultPreset : 'empty',
              vx: 0, vy: 0, vz: 0, angVel: 0,
              _prevVx: 0, _prevVz: 0, _prevYaw: 0,
              airborne: false,
              yaw: 0,
              tilt: 0, tiltVel: 0, tipped: false,
              pitch: 0,
              grabbed: false,
              rightingAnim: null,
              _spilledContainer: false,

              getCarrierState() {
                if (this.grabbed && this.isHandheldCarrier) return 'Carried';
                if (this.tipped || Math.abs(this.tilt) > 0.45) return 'Tipped';
                if (this.isHandheldCarrier) return 'Grounded';
                return 'Upright';
              },

              getMountedBodies() {
                if (!this.cargoSim) return [];
                return this.cargoSim.bodies.filter((b) => b && !b.shattered && b.mountedOn === this);
              },
              getTotalMass() {
                let m = this.baseMass;
                if (this.cargoSim) {
                  for (const b of this.cargoSim.bodies) {
                    if (b && !b.shattered && b.mountedOn === this) m += (b.mass || 2);
                  }
                }
                const cSim = r.userData && r.userData.__containerPhysics;
                if (cSim && Array.isArray(cSim.bodies)) m += cSim.bodies.length * 0.65;
                this.mass = Math.round(m * 10) / 10;
                return this.mass;
              },
              getTipCritTilt() {
                if (this.tipThresh < 1.0) return 0.24;
                if (this.tipThresh >= 1.35) return 0.44;
                return 0.34;
              },
              getTipFallDir() {
                rollG.updateMatrixWorld(true);
                const upW = new T.Vector3(0, 1, 0).applyQuaternion(rollG.quaternion);
                const len = Math.hypot(upW.x, upW.z);
                if (len > 1e-4) return { x: upW.x / len, z: upW.z / len };
                const sideSign = Math.sign(this.tilt || this.tiltVel || 1);
                return { x: Math.sin(this.yaw) * sideSign, z: Math.cos(this.yaw) * sideSign };
              },
              _getBodyHalfXZ(b) {
                const m = (b && b.meta) || {};
                const hx0 = m.halfX || 0.05;
                const hy0 = m.halfH || 0.06;
                const hz0 = m.halfZ || 0.05;
                const q = b && b.mountLocalQuat;
                if (q) {
                  const x = q.x, y = q.y, z = q.z, w = q.w;
                  const ayX = 2 * (x * y - w * z);
                  const ayZ = 2 * (y * z + w * x);
                  if (m.shape === 'cylinder') {
                    const r = m.radius || Math.max(hx0, hz0);
                    const ux = Math.min(1, Math.abs(ayX));
                    const uz = Math.min(1, Math.abs(ayZ));
                    return [
                      ux * hy0 + Math.sqrt(Math.max(0, 1 - ux * ux)) * r,
                      uz * hy0 + Math.sqrt(Math.max(0, 1 - uz * uz)) * r,
                    ];
                  }
                  const axX = 1 - 2 * (y * y + z * z), axZ = 2 * (x * z - w * y);
                  const azX = 2 * (x * z + w * y),     azZ = 1 - 2 * (x * x + y * y);
                  return [
                    Math.abs(axX) * hx0 + Math.abs(ayX) * hy0 + Math.abs(azX) * hz0,
                    Math.abs(axZ) * hx0 + Math.abs(ayZ) * hy0 + Math.abs(azZ) * hz0,
                  ];
                }
                const s = Math.abs(Math.sin((b && b.mountLocalYaw) || 0));
                return s > 0.7 ? [hz0, hx0] : [hx0, hz0];
              },
              _getMountCapsule2D(b) {
                const m = (b && b.meta) || {};
                const rBase = m.shape === 'cylinder'
                  ? (m.radius || Math.max(m.halfX || 0.04, m.halfZ || 0.04))
                  : Math.min(m.halfX || 0.05, m.halfZ || 0.05);
                const hy0 = m.halfH || 0.06;
                const px = b.mountLocalPos.x, pz = b.mountLocalPos.z;
                const tip = b.mountTipAngle || 0;
                if (tip > 0.15 && b.mountLocalQuat && m.shape !== 'sphere') {
                  const q = b.mountLocalQuat;
                  const axX = 2 * (q.x * q.y - q.w * q.z);
                  const axZ = 2 * (q.y * q.z + q.w * q.x);
                  const hLen = Math.hypot(axX, axZ);
                  if (hLen > 1e-4) {
                    const ux = axX / hLen, uz = axZ / hLen;
                    // Flat-ended cylinder/box lying down: extend segment to (halfH - 0.55*r) so ends never interpenetrate!
                    const segHalf = Math.max(0, hy0 * hLen - rBase * 0.42);
                    return { ax: px - ux * segHalf, az: pz - uz * segHalf, bx: px + ux * segHalf, bz: pz + uz * segHalf, r: rBase };
                  }
                }
                if (m.shape === 'box') {
                  const [hx, hz] = this._getBodyHalfXZ(b);
                  if (hx > hz * 1.15) {
                    const sh = Math.max(0, hx - hz);
                    return { ax: px - sh, az: pz, bx: px + sh, bz: pz, r: hz };
                  } else if (hz > hx * 1.15) {
                    const sh = Math.max(0, hz - hx);
                    return { ax: px, az: pz - sh, bx: px, bz: pz + sh, r: hx };
                  }
                }
                return { ax: px, az: pz, bx: px, bz: pz, r: rBase };
              },
              _closestSegSeg2D(ax0, az0, ax1, az1, bx0, bz0, bx1, bz1) {
                const ux = ax1 - ax0, uz = az1 - az0;
                const vx = bx1 - bx0, vz = bz1 - bz0;
                const wx = ax0 - bx0, wz = az0 - bz0;
                const a = ux * ux + uz * uz;
                const b = ux * vx + uz * vz;
                const c = vx * vx + vz * vz;
                const d = ux * wx + uz * wz;
                const e = vx * wx + vz * wz;
                const D = a * c - b * b;
                let sc, sN, sD = D, tc, tN, tD = D;
                if (D < 1e-8) {
                  sN = 0.0; sD = 1.0; tN = e; tD = c;
                } else {
                  sN = b * e - c * d;
                  tN = a * e - b * d;
                  if (sN < 0.0) { sN = 0.0; tN = e; tD = c; }
                  else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
                }
                if (tN < 0.0) {
                  tN = 0.0;
                  if (-d < 0.0) sN = 0.0;
                  else if (-d > a) sN = sD;
                  else { sN = -d; sD = a; }
                } else if (tN > tD) {
                  tN = tD;
                  if ((-d + b) < 0.0) sN = 0.0;
                  else if ((-d + b) > a) sN = sD;
                  else { sN = (-d + b); sD = a; }
                }
                sc = Math.abs(sN) < 1e-8 ? 0.0 : (sN / sD);
                tc = Math.abs(tN) < 1e-8 ? 0.0 : (tN / tD);
                const px = ax0 + sc * ux, pz = az0 + sc * uz;
                const qx = bx0 + tc * vx, qz = bz0 + tc * vz;
                const dx = qx - px, dz = qz - pz;
                return { dx, dz, distSq: dx * dx + dz * dz };
              },
              _clampBodyToZone(b, z, padExtra = 0.006) {
                const [ex, ez] = this._getBodyHalfXZ(b);
                const minX = z.minX + ex + padExtra;
                const maxX = z.maxX - ex - padExtra;
                const minZ = z.minZ + ez + padExtra;
                const maxZ = z.maxZ - ez - padExtra;
                let hitX = 0, hitZ = 0;
                if (minX <= maxX) {
                  if (b.mountLocalPos.x < minX) { b.mountLocalPos.x = minX; hitX = -1; }
                  else if (b.mountLocalPos.x > maxX) { b.mountLocalPos.x = maxX; hitX = 1; }
                } else {
                  b.mountLocalPos.x = (z.minX + z.maxX) * 0.5;
                }
                if (minZ <= maxZ) {
                  if (b.mountLocalPos.z < minZ) { b.mountLocalPos.z = minZ; hitZ = -1; }
                  else if (b.mountLocalPos.z > maxZ) { b.mountLocalPos.z = maxZ; hitZ = 1; }
                } else {
                  b.mountLocalPos.z = (z.minZ + z.maxZ) * 0.5;
                }
                return { hitX, hitZ };
              },
              _isStackableSupport(b) {
                if (!b || b.shattered) return false;
                const v = String(b.variant || '');
                if (['cardboardBox', 'woodCrate', 'plasticCrate', 'milkBox', 'toolBox', 'toolBoxCompact', 'jerryCan', 'burlapSack', 'burlapSackSmall'].includes(v)) return true;
                const m = b.meta || {};
                return m.shape === 'box' && (m.halfX || 0) >= 0.08 && (m.halfZ || 0) >= 0.08;
              },
              settleMountedCargo(dt = 0) {
                if (!this.cargoZone || !this.cargoSim) return false;
                const z = this.cargoZone;
                const mounted = this.getMountedBodies().filter(b => b.mountLocalPos);
                if (!mounted.length) return false;
                let anyChanged = false;
                // Sort bottom-to-top by bottom Y so upper items settle smoothly onto lower flat supports or baseY
                mounted.sort((a, b) => {
                  const ay = a.mountLocalPos.y - ((a.meta && a.meta.halfH) || 0.06);
                  const by = b.mountLocalPos.y - ((b.meta && b.meta.halfH) || 0.06);
                  return ay - by;
                });
                const settled = [];
                for (const b of mounted) {
                  const bHH = (b.meta && b.meta.halfH) || 0.06;
                  const [bHX, bHZ] = this._getBodyHalfXZ(b);
                  const bBottom = b.mountLocalPos.y - bHH;
                  let supportY = z.baseY;
                  for (const o of settled) {
                    const oHH = (o.meta && o.meta.halfH) || 0.06;
                    const [oHX, oHZ] = this._getBodyHalfXZ(o);
                    const dx = b.mountLocalPos.x - o.mountLocalPos.x;
                    const dz = b.mountLocalPos.z - o.mountLocalPos.z;
                    const minDistX = bHX + oHX - 0.012;
                    const minDistZ = bHZ + oHZ - 0.012;
                    if (Math.abs(dx) < minDistX && Math.abs(dz) < minDistZ) {
                      const canStackHere = this._isStackableSupport(o) && (bBottom >= o.mountLocalPos.y - 0.03);
                      if (canStackHere) {
                        const topO = o.mountLocalPos.y + oHH;
                        if (topO > supportY) supportY = topO;
                      } else {
                        // NEVER stack bottles/cans/same-layer items into a circus totem! Separate using exact oriented 2D capsule/AABB.
                        const capB = this._getMountCapsule2D(b);
                        const capO = this._getMountCapsule2D(o);
                        const resC = this._closestSegSeg2D(capO.ax, capO.az, capO.bx, capO.bz, capB.ax, capB.az, capB.bx, capB.bz);
                        const minR = capB.r + capO.r + 0.003;
                        if (resC.distSq < minR * minR) {
                          const dC = Math.sqrt(resC.distSq);
                          const nx = dC > 1e-5 ? (resC.dx / dC) : (dx >= 0 ? 1 : -1);
                          const nz = dC > 1e-5 ? (resC.dz / dC) : 0;
                          const penC = minR - dC;
                          b.mountLocalPos.x += nx * (penC + 0.002);
                          b.mountLocalPos.z += nz * (penC + 0.002);
                          this._clampBodyToZone(b, z, 0.006);
                          anyChanged = true;
                        }
                      }
                    }
                  }
                  const tipAng = b.mountTipAngle || 0;
                  let effHH = bHH;
                  if (tipAng > 0.01 && b.mountLocalQuat) {
                    const invQ = b.mountLocalQuat.clone().invert();
                    const upL = new T.Vector3(0, 1, 0).applyQuaternion(invQ);
                    const m = b.meta || {};
                    if (m.shape === 'box') {
                      effHH = Math.abs(upL.x) * (m.halfX || 0.05) + Math.abs(upL.y) * (m.halfH || 0.06) + Math.abs(upL.z) * (m.halfZ || 0.05);
                    } else if (m.shape === 'sphere') {
                      effHH = m.radius || bHH;
                    } else {
                      const rCyl = m.radius || Math.max(m.halfX || 0.03, m.halfZ || 0.03);
                      effHH = Math.abs(upL.y) * (m.halfH || 0.06) + Math.hypot(upL.x, upL.z) * rCyl;
                    }
                  } else if (tipAng > 0.01) {
                    const bRad = Math.min((b.meta && b.meta.halfX) || 0.04, (b.meta && b.meta.halfZ) || 0.04);
                    effHH = bHH * Math.cos(tipAng) + bRad * Math.sin(tipAng);
                  }
                  const targetY = supportY + effHH;
                  if (dt > 0 && b.mountLocalPos.y > targetY + 0.004) {
                    b.mountVy = (b.mountVy || 0) - 9.8 * dt;
                    b.mountLocalPos.y += b.mountVy * dt;
                    if (b.mountLocalPos.y <= targetY) {
                      b.mountLocalPos.y = targetY;
                      b.mountVy = 0;
                    }
                    anyChanged = true;
                  } else if (b.mountLocalPos.y > targetY + 0.004 && dt === 0) {
                    b.mountLocalPos.y = targetY;
                    b.mountVy = 0;
                    anyChanged = true;
                  } else if (b.mountLocalPos.y < targetY - 0.002) {
                    b.mountLocalPos.y = targetY;
                    b.mountVy = 0;
                    anyChanged = true;
                  } else {
                    b.mountVy = 0;
                  }
                  settled.push(b);
                }
                return anyChanged;
              },
              _updateMountQuat(b) {
                const qYaw = new T.Quaternion().setFromEuler(new T.Euler(0, b.mountLocalYaw || 0, 0));
                const ang = b.mountTipAngle || 0;
                if (ang > 0.002) {
                  const ax = new T.Vector3(b.mountTipAxisX || 0, 0, b.mountTipAxisZ || 1);
                  if (ax.lengthSq() < 1e-6) ax.set(0, 0, 1);
                  else ax.normalize();
                  const qTip = new T.Quaternion().setFromAxisAngle(ax, ang);
                  b.mountLocalQuat = qTip.multiply(qYaw);
                } else {
                  b.mountLocalQuat = qYaw;
                }
              },
              stepMountedCargoInertial(dt, axW = 0, azW = 0, isImpact = false, isCarried = false) {
                if (!this.cargoZone || !this.cargoSim || dt <= 0) return false;
                const mounted = this.getMountedBodies().filter(b => b.mountLocalPos);
                if (!mounted.length) return false;
                // Secured-cargo carriers (flatCart / sackTruck / wheelbarrow): cargo is strapped/locked upright until Q-topple!
                if (this.cargoZone.securedCargo) {
                  for (const b of mounted) {
                    b.mountVx = 0; b.mountVz = 0;
                    b.mountTipAngle = 0; b.mountTipVel = 0; b.mountTipped = false;
                    this._updateMountQuat(b);
                  }
                  return false;
                }
                const z = this.cargoZone;
                const cType = z.carrierType || 'deck';
                const invQ = rollG.quaternion.clone().invert();
                // D'Alembert pseudo-inertial acceleration in carrier local frame: a_pseudo = -a_carrier
                const aPseudo = new T.Vector3(-axW, 0, -azW).applyQuaternion(invQ);
                const maxA = isCarried ? 3.5 : (isImpact ? 28.0 : 18.0);
                const rawMag = Math.hypot(aPseudo.x, aPseudo.z);
                if (rawMag > maxA) aPseudo.multiplyScalar(maxA / rawMag);
                if (isCarried) aPseudo.multiplyScalar(0.24);
                let anyActive = false;
                const toSpill = [];

                for (const b of mounted) {
                  const bHH = (b.meta && b.meta.halfH) || 0.07;
                  const bHX = (b.meta && b.meta.halfX) || 0.04;
                  const bHZ = (b.meta && b.meta.halfZ) || 0.04;
                  const baseR = Math.min(bHX, bHZ);
                  const aspect = bHH / Math.max(0.022, baseR);
                  const isTall = aspect > 1.15;

                  // Include centrifugal acceleration during sharp turns: a_cent = omega^2 * r
                  const omega = this.angVel || 0;
                  const aLocX = aPseudo.x + omega * omega * b.mountLocalPos.x * (isCarried ? 0.15 : 0.85);
                  const aLocZ = aPseudo.z + omega * omega * b.mountLocalPos.z * (isCarried ? 0.15 : 0.85);
                  const aMag = Math.hypot(aLocX, aLocZ);

                  b.mountVx = b.mountVx || 0;
                  b.mountVz = b.mountVz || 0;
                  b.mountTipAngle = b.mountTipAngle || 0;
                  b.mountTipVel = b.mountTipVel || 0;

                  // 1) Tipping torque from carrier acceleration / braking / impact (disabled in Carried steady-state!)
                  if (!isCarried && isTall) {
                    const aTip = 9.81 * (baseR / Math.max(0.05, bHH)) * 0.65;
                    if (!b.mountTipped) {
                      if (aMag > aTip || (isImpact && aMag > aTip * 0.45)) {
                        // Tip axis perpendicular to horizontal pseudo-acceleration: up x a_pseudo = (aLocZ, 0, -aLocX)
                        const tx = aLocZ / (aMag || 1);
                        const tz = -aLocX / (aMag || 1);
                        if (b.mountTipAngle < 0.08) {
                          b.mountTipAxisX = tx;
                          b.mountTipAxisZ = tz;
                        } else {
                          b.mountTipAxisX = (b.mountTipAxisX || tx) * 0.7 + tx * 0.3;
                          b.mountTipAxisZ = (b.mountTipAxisZ || tz) * 0.7 + tz * 0.3;
                        }
                        const excess = Math.max(0.6, aMag - aTip * 0.45);
                        b.mountTipVel += isImpact ? Math.min(7.5, excess * 0.85) : (excess * 1.45 * dt);
                        anyActive = true;
                      }
                      if (b.mountTipAngle > 0.002 || Math.abs(b.mountTipVel) > 0.02) {
                        if (b.mountTipAngle < 0.25) {
                          b.mountTipVel -= 13.5 * b.mountTipAngle * dt;
                        } else {
                          b.mountTipVel += 18.5 * Math.sin(b.mountTipAngle) * dt;
                        }
                        b.mountTipVel *= Math.exp(-3.0 * dt);
                        b.mountTipAngle += b.mountTipVel * dt;
                        if (b.mountTipAngle >= Math.PI * 0.5) {
                          b.mountTipAngle = Math.PI * 0.5;
                          b.mountTipVel = 0;
                          b.mountTipped = true;
                        } else if (b.mountTipAngle <= 0) {
                          b.mountTipAngle = 0;
                          b.mountTipVel = 0;
                        }
                        anyActive = true;
                      }
                    }
                  }

                  // 2) True Coulomb static/kinetic deck friction (no slippery 0.65x penalty on rubber-mat flatCart!)
                  const spd0Pre = Math.hypot(b.mountVx, b.mountVz);
                  const muDeck = spd0Pre < 0.015 ? (z.deckMuStatic || 0.72) : (z.deckMuKinetic || 0.52);
                  const muItem = b.muSlide || 0.55;
                  const muEff = b.mountTipped
                    ? Math.max(0.28, muDeck * 0.52)
                    : Math.max(muDeck, muItem * (isCarried ? 1.05 : 0.95));
                  const aFric = muEff * 9.81;
                  const spd0 = Math.hypot(b.mountVx, b.mountVz);
                  if (aMag > aFric || spd0 > 0.015 || isImpact) {
                    if (isImpact) {
                      b.mountVx += aLocX * Math.min(0.06, dt * 3.0);
                      b.mountVz += aLocZ * Math.min(0.06, dt * 3.0);
                    } else {
                      b.mountVx += aLocX * dt;
                      b.mountVz += aLocZ * dt;
                    }
                    const spd1 = Math.hypot(b.mountVx, b.mountVz);
                    const dvFric = aFric * dt;
                    if (spd1 <= dvFric) {
                      b.mountVx = 0; b.mountVz = 0;
                    } else {
                      const k = (spd1 - dvFric) / spd1;
                      b.mountVx *= k; b.mountVz *= k;
                    }
                    const vCap = isCarried ? 0.45 : 2.8;
                    const spd2 = Math.hypot(b.mountVx, b.mountVz);
                    if (spd2 > vCap) { b.mountVx *= vCap / spd2; b.mountVz *= vCap / spd2; }
                    if (spd2 > 0.008) {
                      b.mountLocalPos.x += b.mountVx * dt;
                      b.mountLocalPos.z += b.mountVz * dt;
                      if (b.mountTipped) b.mountLocalYaw = (b.mountLocalYaw || 0) + (b.mountVx - b.mountVz) * dt * 1.4;
                      anyActive = true;
                    }
                  }

                  // Update orientation first so wall clamping uses exact current lying/tilted footprint!
                  this._updateMountQuat(b);

                  // 3) Basket/deck wall collision using EXACT oriented half-extents [ex, ez] (ZERO wire-mesh clipping!)
                  const wallHit = this._clampBodyToZone(b, z, 0.006);
                  let wallImp = 0, wallNx = 0, wallNz = 0;
                  if (wallHit.hitX < 0) {
                    wallImp = Math.max(wallImp, Math.abs(b.mountVx)); wallNx = 1;
                    b.mountVx = Math.abs(b.mountVx) * 0.28;
                  } else if (wallHit.hitX > 0) {
                    wallImp = Math.max(wallImp, Math.abs(b.mountVx)); wallNx = -1;
                    b.mountVx = -Math.abs(b.mountVx) * 0.28;
                  }
                  if (wallHit.hitZ < 0) {
                    wallImp = Math.max(wallImp, Math.abs(b.mountVz)); wallNz = 1;
                    b.mountVz = Math.abs(b.mountVz) * 0.28;
                  } else if (wallHit.hitZ > 0) {
                    wallImp = Math.max(wallImp, Math.abs(b.mountVz)); wallNz = -1;
                    b.mountVz = -Math.abs(b.mountVz) * 0.28;
                  }
                  if (wallImp > 0.22 && !isCarried) {
                    const nearRim = (b.mountLocalPos.y + bHH) > ((z.topY || (z.baseY + 0.38)) - 0.08);
                    if ((cType === 'deck' && wallImp > 1.35) || (isImpact && wallImp > 2.05 && nearRim)) {
                      toSpill.push({ b, vx: -wallNx * wallImp * 0.65, vz: -wallNz * wallImp * 0.65 });
                    } else if (isTall && !b.mountTipped) {
                      b.mountTipAxisX = -wallNz || 0.2;
                      b.mountTipAxisZ = wallNx || 0.2;
                      b.mountTipVel += Math.min(6.5, wallImp * 4.8);
                      anyActive = true;
                    }
                  }
                }

                // 4) Exact 2D SAT OBB-vs-OBB Item-to-Item Separation (via HKPhysicsKernel.resolveOBBOverlap2D, ZERO interpenetration!)
                const _makeMountOBB = (item) => {
                  const [hx, hz] = this._getBodyHalfXZ(item);
                  const yaw = (item.mountTipAngle || 0) > 0.15 ? 0 : (item.mountLocalYaw || 0);
                  const m = item.meta || {};
                  if ((item.mountTipAngle || 0) <= 0.15 && m.shape === 'box') {
                    return { x: item.mountLocalPos.x, z: item.mountLocalPos.z, hx: m.halfX || hx, hz: m.halfZ || hz, yaw };
                  }
                  return { x: item.mountLocalPos.x, z: item.mountLocalPos.z, hx, hz, yaw: 0 };
                };
                for (let iter = 0; iter < 8; iter++) {
                  for (let i = 0; i < mounted.length; i++) {
                    const A = mounted[i];
                    const aRad = Math.min((A.meta && A.meta.halfX) || 0.04, (A.meta && A.meta.halfZ) || 0.04);
                    const aHH = (A.mountTipAngle || 0) > 0.01
                      ? (((A.meta && A.meta.halfH) || 0.06) * Math.cos(A.mountTipAngle) + aRad * Math.sin(A.mountTipAngle))
                      : ((A.meta && A.meta.halfH) || 0.06);
                    for (let j = i + 1; j < mounted.length; j++) {
                      const B = mounted[j];
                      const bRad = Math.min((B.meta && B.meta.halfX) || 0.04, (B.meta && B.meta.halfZ) || 0.04);
                      const bHH = (B.mountTipAngle || 0) > 0.01
                        ? (((B.meta && B.meta.halfH) || 0.06) * Math.cos(B.mountTipAngle) + bRad * Math.sin(B.mountTipAngle))
                        : ((B.meta && B.meta.halfH) || 0.06);
                      if (Math.abs(B.mountLocalPos.y - A.mountLocalPos.y) >= (aHH + bHH + 0.01)) continue;

                      let nx = 0, nz = 0, overlap = 0;
                      if (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.resolveOBBOverlap2D === 'function') {
                        const sat = window.HKPhysicsKernel.resolveOBBOverlap2D(_makeMountOBB(A), _makeMountOBB(B), 0.006);
                        if (sat && sat.overlap > 0) { nx = sat.nx; nz = sat.nz; overlap = sat.overlap; }
                      } else {
                        const capA = this._getMountCapsule2D(A);
                        const capB = this._getMountCapsule2D(B);
                        const resC = this._closestSegSeg2D(capA.ax, capA.az, capA.bx, capA.bz, capB.ax, capB.az, capB.bx, capB.bz);
                        const minD = capA.r + capB.r + 0.004;
                        if (resC.distSq < minD * minD) {
                          const d = Math.sqrt(resC.distSq);
                          overlap = minD - d;
                          nx = d > 1e-5 ? (resC.dx / d) : 1;
                          nz = d > 1e-5 ? (resC.dz / d) : 0;
                        }
                      }
                      if (overlap > 0) {
                        const mA = Math.max(0.2, A.mass || 1), mB = Math.max(0.2, B.mass || 1);
                        const invSum = 1 / (mA + mB);
                        const wA = mB * invSum, wB = mA * invSum;
                        const pen = overlap * 1.02;
                        A.mountLocalPos.x -= nx * pen * wA;
                        A.mountLocalPos.z -= nz * pen * wA;
                        B.mountLocalPos.x += nx * pen * wB;
                        B.mountLocalPos.z += nz * pen * wB;
                        if (cType !== 'deck') {
                          this._clampBodyToZone(A, z, 0.006);
                          this._clampBodyToZone(B, z, 0.006);
                        } else {
                          // Open deck: if separation pushes an item beyond the open edge, spill cleanly instead of crushing into neighbors
                          for (const itSp of [A, B]) {
                            if (itSp.mountLocalPos.x < z.minX - 0.04 || itSp.mountLocalPos.x > z.maxX + 0.04
                                || itSp.mountLocalPos.z < z.minZ - 0.04 || itSp.mountLocalPos.z > z.maxZ + 0.04) {
                              if (!toSpill.some(s => s.b === itSp)) {
                                toSpill.push({ b: itSp, vx: (itSp.mountVx || 0) * 0.5, vz: (itSp.mountVz || 0) * 0.5 });
                              }
                            }
                          }
                        }

                        if (iter === 0) {
                          const rvn = ((B.mountVx || 0) - (A.mountVx || 0)) * nx + ((B.mountVz || 0) - (A.mountVz || 0)) * nz;
                          if (rvn < 0) {
                            const imp = -rvn * 0.62;
                            A.mountVx = (A.mountVx || 0) - imp * nx;
                            A.mountVz = (A.mountVz || 0) - imp * nz;
                            B.mountVx = (B.mountVx || 0) + imp * nx;
                            B.mountVz = (B.mountVz || 0) + imp * nz;
                            if (!isCarried && imp > 0.28) {
                              if (!A.mountTipped) { A.mountTipAxisX = -nz; A.mountTipAxisZ = nx; A.mountTipVel = (A.mountTipVel || 0) + imp * 3.8; }
                              if (!B.mountTipped) { B.mountTipAxisX = nz; B.mountTipAxisZ = -nx; B.mountTipVel = (B.mountTipVel || 0) + imp * 3.8; }
                            }
                          }
                        }
                        anyActive = true;
                      }
                    }
                  }
                }

                // 5) Detach any items that spilled over the rim
                for (const sp of toSpill) {
                  const wv = new T.Vector3(sp.vx, 0, sp.vz).applyQuaternion(rollG.quaternion);
                  this.detachCargo(sp.b, wv.x, wv.z);
                  anyActive = true;
                }
                return anyActive;
              },
              syncMountedCargo(dt = 0) {
                if (!this.cargoSim) return;
                if (dt > 0) this.settleMountedCargo(dt);
                rollG.updateMatrix();
                rollG.updateMatrixWorld(true);
                _vRollQuat.copy(rollG.quaternion);
                for (const b of this.cargoSim.bodies) {
                  if (!b || b.shattered || b.mountedOn !== this || !b.mountLocalPos) continue;
                  // Compute in root-local space (rollG and tabletopPhysicsItems are siblings under r — zero world-offset drift!)
                  _vTmpPos.copy(b.mountLocalPos).applyQuaternion(_vRollQuat).add(rollG.position);
                  b.pos.copy(_vTmpPos);
                  b.pivot.position.copy(_vTmpPos);
                  if (b.mountLocalQuat) {
                    _vTmpQuat.copy(_vRollQuat).multiply(b.mountLocalQuat);
                    b.pivot.quaternion.copy(_vTmpQuat);
                    // Keep TabletopPhysics tiltDir synced with world lying axis (for smooth detach & debug parity)
                    const upW = new T.Vector3(0, 1, 0).applyQuaternion(_vTmpQuat);
                    const hLen = Math.hypot(upW.x, upW.z);
                    if (hLen > 0.05) {
                      b.tiltDirX = upW.x / hLen;
                      b.tiltDirZ = upW.z / hLen;
                    }
                  }
                  b.yaw = this.yaw + (b.mountLocalYaw || 0);
                  b.tilt = Math.max(Math.abs(this.tilt), b.mountTipAngle || 0);
                  b.asleep = true;
                }
              },
              rattleMountedCargo(dvX = 0, dvZ = 0) {
                if (!this.cargoZone || !this.cargoSim) return;
                this.stepMountedCargoInertial(0.032, dvX * 14.0, dvZ * 14.0, true, false);
                this.syncMountedCargo(0.016);
              },
              canAcceptKind(kind) {
                if (!this.cargoZone || !Array.isArray(this.cargoZone.allowedItems)) return false;
                let k = String(kind || '');
                if (k.includes(':')) k = k.split(':').pop();
                if (!k) return false;
                if (this.cargoZone.allowedItems.includes(k)) return true;
                if (k === 'cannedCoffee' && this.cargoZone.allowedItems.includes('coffeeCan')) return true;
                if (k === 'coffeeCan' && this.cargoZone.allowedItems.includes('cannedCoffee')) return true;
                return false;
              },
              canAcceptBody(body) {
                if (!body) return false;
                const k = body.variant || body.kind || (body.meta && body.meta.variant) || '';
                return this.canAcceptKind(k);
              },
              getAllowedLabelsSummary(maxCount = 5) {
                if (!this.cargoZone || !Array.isArray(this.cargoZone.allowedItems)) return '无';
                const labels = this.cargoZone.allowedItems.map((k) => CARGO_KIND_LABELS[k] || k);
                return labels.length > maxCount ? (labels.slice(0, maxCount).join('、') + ` 等${labels.length}类`) : labels.join('、');
              },
              mountBody(body, customLocalPos = null, customYaw = 0) {
                if (!body || !this.cargoZone || this.tipped) return false;
                if (!this.canAcceptBody(body)) return false;
                let lx, ly, lz;
                if (customLocalPos) {
                  [lx, ly, lz] = customLocalPos;
                } else {
                  const used = this.getMountedBodies().length;
                  const slots = this.cargoZone.freeSlots;
                  const sl = slots[used % slots.length];
                  lx = sl[0] + (used >= slots.length ? ((used % 2 ? 0.04 : -0.04)) : 0);
                  ly = sl[1] + (used >= slots.length ? 0.16 * Math.floor(used / slots.length) : 0);
                  lz = sl[2];
                }
                body.mountedOn = this;
                body.shelvedIn = null;
                body.mountLocalPos = new T.Vector3(lx, ly + (body.meta ? body.meta.halfH : 0.08), lz);
                body.mountLocalYaw = customYaw;
                body.mountVx = 0; body.mountVz = 0;
                body.mountTipped = false; body.mountTipAngle = 0; body.mountTipVel = 0;
                body.mountTipAxisX = 0; body.mountTipAxisZ = 1;
                body.mountLocalQuat = new T.Quaternion().setFromEuler(new T.Euler(0, customYaw, 0));
                body.vel.set(0, 0, 0);
                body.tilt = 0; body.tiltVel = 0;
                body.asleep = true;
                this.getTotalMass();
                this.syncMountedCargo();
                return true;
              },
              raycastCargoZone(raycaster, maxDist = 1.85) {
                if (!this.cargoZone || this.tipped || Math.abs(this.tilt) > 0.35) return null;
                rollG.updateMatrixWorld(true);
                const z = this.cargoZone;
                const topY = z.topY || (z.baseY + 0.45);
                const invM = new T.Matrix4().copy(rollG.matrixWorld).invert();
                const localRay = raycaster.ray.clone().applyMatrix4(invM);
                const localBox = new T.Box3(
                  new T.Vector3(z.minX - 0.04, z.baseY - 0.04, z.minZ - 0.04),
                  new T.Vector3(z.maxX + 0.04, topY + 0.04, z.maxZ + 0.04)
                );
                const hitLocal = new T.Vector3();
                if (localRay.intersectBox(localBox, hitLocal)) {
                  const hitWorld = hitLocal.clone().applyMatrix4(rollG.matrixWorld);
                  const d = raycaster.ray.origin.distanceTo(hitWorld);
                  if (d <= maxDist) return { point: hitWorld, distance: d };
                }
                return null;
              },
              mountBodyAtWorldPt(body, worldPt, customYaw = 0) {
                if (!body || !this.cargoZone || this.tipped || Math.abs(this.tilt) > 0.35) return false;
                if (!this.canAcceptBody(body)) return false;
                rollG.updateMatrixWorld(true);
                const z = this.cargoZone;
                const invM = new T.Matrix4().copy(rollG.matrixWorld).invert();
                const lp = worldPt ? worldPt.clone().applyMatrix4(invM) : new T.Vector3(
                  (z.minX + z.maxX) * 0.5, z.baseY, (z.minZ + z.maxZ) * 0.5
                );
                let useYaw = customYaw || 0;
                const rawHX = (body.meta && body.meta.halfX) || 0.06;
                const rawHZ = (body.meta && body.meta.halfZ) || 0.06;
                // 立式拉货车(lplate)托板深度窄且后方紧贴红色铁架(x=+0.024)：长方箱自动窄边朝X对齐，严禁穿入铁架！
                if (z.carrierType === 'lplate') {
                  useYaw = rawHX > rawHZ ? (Math.PI * 0.5) : 0;
                }
                const sB = Math.abs(Math.sin(useYaw));
                const bHX = sB > 0.7 ? rawHZ : rawHX;
                const bHZ = sB > 0.7 ? rawHX : rawHZ;
                const bHH = (body.meta && body.meta.halfH) || 0.06;
                const padX = z.carrierType === 'lplate' ? (Math.max(bHX, 0.132) + 0.008) : Math.min(bHX, Math.max(0.04, (z.maxX - z.minX) * 0.42));
                const padZ = z.carrierType === 'lplate' ? Math.min(bHZ, Math.max(0.04, (z.maxZ - z.minZ) * 0.42)) : Math.min(bHZ, Math.max(0.04, (z.maxZ - z.minZ) * 0.42));
                const minSafeX = z.minX + padX;
                const maxSafeX = Math.max(minSafeX, z.maxX - padX);
                const minSafeZ = z.minZ + padZ;
                const maxSafeZ = Math.max(minSafeZ, z.maxZ - padZ);
                const clampX = (v) => Math.max(minSafeX, Math.min(maxSafeX, v));
                const clampZ = (v) => Math.max(minSafeZ, Math.min(maxSafeZ, v));
                const baseLx = clampX(lp.x);
                const baseLz = clampZ(lp.z);
                const existing = this.getMountedBodies().filter(o => o !== body && o.mountLocalPos);

                const overlapsAnyFloor = (cx, cz) => {
                  for (const o of existing) {
                    const [oHX, oHZ] = this._getBodyHalfXZ(o);
                    if (Math.abs(o.mountLocalPos.x - cx) < (bHX + oHX - 0.012) && Math.abs(o.mountLocalPos.z - cz) < (bHZ + oHZ - 0.012)) {
                      return true;
                    }
                  }
                  return false;
                };

                // 1) Try free non-overlapping floor slot at (baseLx, baseLz) or concentric spiral inside cargoZone
                if (!overlapsAnyFloor(baseLx, baseLz)) {
                  return this.mountBody(body, [baseLx, z.baseY, baseLz], useYaw);
                }
                const radii = [0.07, 0.14, 0.21, 0.28];
                for (const rad of radii) {
                  for (let a = 0; a < 8; a++) {
                    const ang = (a / 8) * Math.PI * 2;
                    const cx = clampX(baseLx + Math.cos(ang) * rad);
                    const cz = clampZ(baseLz + Math.sin(ang) * rad);
                    if (!overlapsAnyFloor(cx, cz)) {
                      return this.mountBody(body, [cx, z.baseY, cz], useYaw);
                    }
                  }
                }

                // 2) Only stack onto flat-topped support boxes/crates (NEVER onto bottles/cans/produce!)
                let ly = z.baseY;
                let hasValidSupport = false;
                let blockedByNonStackable = false;
                for (const o of existing) {
                  const [oHX, oHZ] = this._getBodyHalfXZ(o);
                  if (Math.abs(o.mountLocalPos.x - baseLx) < (bHX + oHX - 0.012) && Math.abs(o.mountLocalPos.z - baseLz) < (bHZ + oHZ - 0.012)) {
                    if (this._isStackableSupport(o)) {
                      const topOther = o.mountLocalPos.y + ((o.meta && o.meta.halfH) || 0.06);
                      if (topOther > ly) { ly = topOther; hasValidSupport = true; }
                    } else {
                      blockedByNonStackable = true;
                    }
                  }
                }
                const maxStackTop = (z.topY || (z.baseY + 0.55)) + 0.22;
                if (hasValidSupport && !blockedByNonStackable && (ly + bHH * 2 <= maxStackTop)) {
                  return this.mountBody(body, [baseLx, ly, baseLz], useYaw);
                }
                return false;
              },
              tryCatchThrown(body) {
                if (!body || body.shattered || body.mountedOn || !this.cargoZone) return false;
                if (!this.canAcceptBody(body)) return false;
                if (body._detachedAt && (performance.now() - body._detachedAt) < 650) return false;
                if (this.tipped || Math.abs(this.tilt) > 0.35 || this.rightingAnim) return false;
                if (body.vel.y > 0.35) return false; // still rising
                rollG.updateMatrixWorld(true);
                const invM = new T.Matrix4().copy(rollG.matrixWorld).invert();
                const lp = body.pos.clone().applyMatrix4(invM);
                const z = this.cargoZone;
                const topLim = z.topY || (z.baseY + 0.45);
                if (
                  lp.x >= z.minX - 0.05 && lp.x <= z.maxX + 0.05 &&
                  lp.z >= z.minZ - 0.05 && lp.z <= z.maxZ + 0.05 &&
                  lp.y >= z.baseY - 0.06 && lp.y <= topLim + 0.10
                ) {
                  // High-speed fragile glass slam still shatters instead of silently catching!
                  if (body.fragile && Math.abs(body.vel.y) > 4.2 && this.cargoSim && typeof this.cargoSim._shatterBody === 'function') {
                    this.cargoSim._shatterBody(body);
                    return false;
                  }
                  return this.mountBodyAtWorldPt(body, body.pos, (body.yaw || 0) - this.yaw);
                }
                return false;
              },
              knockOffBody(body, dirX, dirZ, strength = 1.85) {
                if (!body || body.mountedOn !== this) return false;
                const len = Math.hypot(dirX, dirZ) || 1;
                const nx = dirX / len, nz = dirZ / len;
                const cType = (this.cargoZone && this.cargoZone.carrierType) || 'deck';
                if (cType === 'cavity' || cType === 'trough') {
                  // Inside walled basket/trough: nudge inside carrier (or pop out if strong/near rim)
                  if (body.mountLocalPos && this.cargoZone) {
                    const invM = new T.Matrix4().copy(rollG.matrixWorld).invert();
                    const lDir = new T.Vector3(nx, 0, nz).transformDirection(invM);
                    const z = this.cargoZone;
                    const padX = Math.min(0.06, (body.meta && body.meta.halfX) || 0.04);
                    const padZ = Math.min(0.06, (body.meta && body.meta.halfZ) || 0.04);
                    body.mountLocalPos.x = Math.max(z.minX + padX, Math.min(z.maxX - padX, body.mountLocalPos.x + lDir.x * 0.14));
                    body.mountLocalPos.z = Math.max(z.minZ + padZ, Math.min(z.maxZ - padZ, body.mountLocalPos.z + lDir.z * 0.14));
                    body.mountLocalYaw = (body.mountLocalYaw || 0) + (Math.random() - 0.5) * 0.45;
                    body.mountLocalQuat = new T.Quaternion().setFromEuler(new T.Euler(0, body.mountLocalYaw, 0));
                    this.syncMountedCargo();
                    return 'nudged';
                  }
                }
                // Open deck / L-plate: cleanly knock THIS SINGLE ITEM off the cart onto the floor!
                body.mountedOn = null;
                body.mountLocalPos = null;
                body.mountLocalQuat = null;
                body._detachedAt = performance.now();
                body.asleep = false;
                body.onSurface = false;
                body.vel.set(this.vx + nx * strength * 0.95, 0.72, this.vz + nz * strength * 0.95);
                body.tiltVel = (Math.random() > 0.5 ? 1 : -1) * 2.4;
                this.getTotalMass();
                return 'knocked';
              },
              collideLooseBodies(dt) {
                if (!this.cargoSim || !Array.isArray(this.cargoSim.bodies)) return;
                const spd = Math.hypot(this.vx, this.vz);
                const cPos = rollG.position;
                const halfL = isCartStd ? 0.46 : (vName === 'flatCart' ? 0.42 : (vName === 'wheelbarrow' ? 0.48 : 0.28));
                const halfW = isCartStd ? 0.28 : (vName === 'flatCart' ? 0.27 : (vName === 'wheelbarrow' ? 0.25 : 0.25));
                const hullTopY = isCartStd ? 0.96 : (vName === 'sackTruck' ? 1.15 : (vName === 'wheelbarrow' ? 0.68 : 0.94));
                const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
                const lx = Math.sin(this.yaw), lz = Math.cos(this.yaw);
                for (const b of this.cargoSim.bodies) {
                  if (!b || b.shattered || b.mountedOn || b.immovable || b.held) continue;
                  // First allow airborne/falling loose body to be caught into upright carrier!
                  if (b.pos.y > 0.18 && this.tryCatchThrown(b)) continue;
                  // Full-height chassis & frame collision against loose items (works even when cart is stationary!)
                  const bHH = (b.meta && b.meta.halfH) || 0.06;
                  if (b.pos.y - bHH > hullTopY) continue;
                  const bRad = Math.max((b.meta && b.meta.halfX) || 0.06, (b.meta && b.meta.halfZ) || 0.06);
                  // Architectural fix (@correct Class 3): when tipped, use true rotated world Box3 of rollG (never upright hull!)
                  if (this.tipped || Math.abs(this.tilt) > 0.38) {
                    rollG.updateMatrixWorld(true);
                    const tippedBox = new T.Box3().setFromObject(rollG);
                    const clX = Math.max(tippedBox.min.x, Math.min(tippedBox.max.x, b.pos.x));
                    const clZ = Math.max(tippedBox.min.z, Math.min(tippedBox.max.z, b.pos.z));
                    const dxT = b.pos.x - clX, dzT = b.pos.z - clZ;
                    const distT = Math.hypot(dxT, dzT);
                    if (distT < bRad + 0.025) {
                      let nxT = 0, nzT = 0, penT = 0;
                      if (distT > 1e-4) {
                        nxT = dxT / distT; nzT = dzT / distT; penT = (bRad + 0.025) - distT;
                      } else {
                        const dL2 = Math.abs(b.pos.x - tippedBox.min.x), dR2 = Math.abs(tippedBox.max.x - b.pos.x);
                        const dF2 = Math.abs(b.pos.z - tippedBox.min.z), dB2 = Math.abs(tippedBox.max.z - b.pos.z);
                        const mMin = Math.min(dL2, dR2, dF2, dB2);
                        if (mMin === dL2) { nxT = -1; penT = dL2 + bRad + 0.03; }
                        else if (mMin === dR2) { nxT = 1; penT = dR2 + bRad + 0.03; }
                        else if (mMin === dF2) { nzT = -1; penT = dF2 + bRad + 0.03; }
                        else { nzT = 1; penT = dB2 + bRad + 0.03; }
                      }
                      // Directional spill guard: cargo just spilled from this cart must ALWAYS clear along its tip fall direction, NEVER out the wheel/bottom side!
                      if (b._spilledFromVehicle === this && performance.now() < (b._spillGraceUntil || 0)) {
                        const sdx = b._spillDirX || 0, sdz = b._spillDirZ || 0;
                        if ((sdx * sdx + sdz * sdz) > 0.5 && (nxT * sdx + nzT * sdz) < 0.35) {
                          nxT = sdx; nzT = sdz;
                          const boxMaxProj = Math.max(
                            tippedBox.min.x * sdx + tippedBox.min.z * sdz,
                            tippedBox.max.x * sdx + tippedBox.min.z * sdz,
                            tippedBox.min.x * sdx + tippedBox.max.z * sdz,
                            tippedBox.max.x * sdx + tippedBox.max.z * sdz
                          );
                          const curProj = b.pos.x * sdx + b.pos.z * sdz;
                          penT = Math.max(0.025, (boxMaxProj - curProj) + bRad + 0.035);
                        }
                      }
                      b.pos.x += nxT * penT;
                      b.pos.z += nzT * penT;
                      const vnT = b.vel.x * nxT + b.vel.z * nzT;
                      if (vnT < 0) { b.vel.x -= 1.25 * vnT * nxT; b.vel.z -= 1.25 * vnT * nzT; }
                      b.asleep = false;
                      if (typeof this.cargoSim._syncTransform === 'function') this.cargoSim._syncTransform(b);
                    }
                    continue;
                  }
                  const rx = b.pos.x - cPos.x, rz = b.pos.z - cPos.z;
                  const projF = rx * fx + rz * fz;
                  const projL = rx * lx + rz * lz;
                  const clF = Math.max(-halfL, Math.min(halfL, projF));
                  const clL = Math.max(-halfW, Math.min(halfW, projL));
                  const dF = projF - clF, dL = projL - clL;
                  const dist = Math.hypot(dF, dL);
                  if (dist < bRad + 0.03) {
                    let nxL = 0, nzL = 0, pen = 0;
                    if (dist > 1e-4) {
                      nxL = (dF * fx + dL * lx) / dist;
                      nzL = (dF * fz + dL * lz) / dist;
                      pen = (bRad + 0.03) - dist;
                    } else {
                      // Deep inside OBB: push out along nearest OBB face
                      const toF = halfL - Math.abs(projF);
                      const toL = halfW - Math.abs(projL);
                      if (toF < toL) {
                        const sgn = projF >= 0 ? 1 : -1;
                        nxL = sgn * fx; nzL = sgn * fz;
                        pen = toF + bRad + 0.03;
                      } else {
                        const sgn = projL >= 0 ? 1 : -1;
                        nxL = sgn * lx; nzL = sgn * lz;
                        pen = toL + bRad + 0.03;
                      }
                    }
                    b.pos.x += nxL * pen;
                    b.pos.z += nzL * pen;
                    const vn = (b.vel.x - this.vx) * nxL + (b.vel.z - this.vz) * nzL;
                    if (spd > 0.06) {
                      const pushSpd = Math.max(0.55, spd * 1.15);
                      b.vel.x = nxL * pushSpd + this.vx * 0.35;
                      b.vel.z = nzL * pushSpd + this.vz * 0.35;
                      b.vel.y = Math.max(b.vel.y, 0.16);
                      b.tiltVel += (Math.random() > 0.5 ? 1 : -1) * Math.min(2.0, spd * 1.2);
                      b.asleep = false;
                      b.onSurface = false;
                    } else if (vn < 0) {
                      // Stationary cart: elastic bounce off cart hull, never clip inside!
                      b.vel.x -= 1.35 * vn * nxL;
                      b.vel.z -= 1.35 * vn * nzL;
                      b.asleep = false;
                    }
                    if (typeof this.cargoSim._syncTransform === 'function') this.cargoSim._syncTransform(b);
                  }
                }
              },
              detachCargo(body, extraVx = 0, extraVz = 0, spillDir = null) {
                if (!body || body.mountedOn !== this) return;
                body.mountedOn = null;
                body.mountLocalPos = null;
                body.mountLocalQuat = null;
                body._detachedAt = performance.now();
                body.asleep = false;
                let dvx, dvz;
                if (spillDir && (spillDir.x * spillDir.x + spillDir.z * spillDir.z) > 0.5) {
                  const sdx = spillDir.x, sdz = spillDir.z;
                  const px = -sdz, pz = sdx;
                  body._spilledFromVehicle = this;
                  body._spillDirX = sdx;
                  body._spillDirZ = sdz;
                  body._spillGraceUntil = performance.now() + 850;
                  const latJit = (Math.random() - 0.5) * 0.14;
                  const baseFwd = Math.max(0, this.vx * sdx + this.vz * sdz) * 0.32;
                  const extraFwd = Math.max(0.24, Math.min(0.82, extraVx * sdx + extraVz * sdz));
                  const extraLat = Math.max(-0.28, Math.min(0.28, extraVx * px + extraVz * pz));
                  dvx = sdx * (baseFwd + extraFwd) + px * (extraLat + latJit);
                  dvz = sdz * (baseFwd + extraFwd) + pz * (extraLat + latJit);
                  body.tiltDirX = sdx;
                  body.tiltDirZ = sdz;
                  body.tiltVel = Math.max(1.8, Math.abs(body.tiltVel || 0) + 1.6 + Math.random() * 0.9);
                  body.vel.set(dvx, 0.04 + Math.random() * 0.08, dvz);
                } else {
                  dvx = this.vx * 0.55 + Math.max(-0.85, Math.min(0.85, extraVx)) + (Math.random() - 0.5) * 0.16;
                  dvz = this.vz * 0.55 + Math.max(-0.85, Math.min(0.85, extraVz)) + (Math.random() - 0.5) * 0.16;
                  body.tiltVel = (Math.random() > 0.5 ? 1 : -1) * (1.4 + Math.random() * 1.0);
                  body.vel.set(dvx, 0.10 + Math.random() * 0.10, dvz);
                }
                this.getTotalMass();
              },
              detachAllCargo(extraVx = 0, extraVz = 0) {
                const list = this.getMountedBodies();
                if (!list.length) return 0;
                const fDir = this.getTipFallDir();
                const lx = fDir.x, lz = fDir.z;
                const px = -lz, pz = lx;
                const isTippingNow = Math.abs(this.tilt) > 0.38;
                for (let i = 0; i < list.length; i++) {
                  const b = list[i];
                  const relLat = (b.pos.x - rollG.position.x) * px + (b.pos.z - rollG.position.z) * pz;
                  const massFactor = Math.max(0.52, Math.min(1.05, 1.35 / Math.sqrt(Math.max(1.2, b.mass || 2.0))));
                  const ejectBoost = (isTippingNow ? (0.46 + (i % 3) * 0.06) : (0.38 + (i % 3) * 0.05)) * massFactor;
                  const latFan = Math.max(-0.18, Math.min(0.18, relLat * 0.35));
                  this.detachCargo(b, extraVx * 0.45 + lx * ejectBoost + px * latFan, extraVz * 0.45 + lz * ejectBoost + pz * latFan, isTippingNow ? fDir : null);
                }
                return list.length;
              },
              loadCargoPreset(presetKey) {
                if (!this.cargoZone || !this.cargoSim) return;
                const pr = this.cargoZone.presets[presetKey] || this.cargoZone.presets.empty;
                this.currentPreset = presetKey;
                // Clear existing cargo bodies & their dynamic colliders
                if (Array.isArray(r.userData.colliders)) {
                  r.userData.colliders = r.userData.colliders.filter((c) => !c || !c._isVehicleCargo);
                }
                for (const b of this.cargoSim.bodies) {
                  if (b && b.pivot && b.pivot.parent) b.pivot.parent.remove(b.pivot);
                }
                this.cargoSim.bodies.length = 0;
                if (this.cargoSim.debris) {
                  for (const d of this.cargoSim.debris) {
                    if (d && d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
                  }
                  this.cargoSim.debris.length = 0;
                }
                for (let i = 0; i < pr.items.length; i++) {
                  const it = pr.items[i];
                  if (!this.canAcceptKind(it.kind)) continue;
                  const meshG = _buildCargoPrefab(it.kind, i);
                  if (!meshG) continue;
                  const body = this.cargoSim.addBody(meshG, {
                    id: `cargo_${vName}_${presetKey}_${i}`,
                    family: 'cargo',
                    variant: it.kind,
                    label: it.label,
                    x: 0, y: 0.5, z: 0, yaw: it.yaw || 0,
                    mass: it.mass,
                    fragile: !!it.fragile,
                    shape: (it.kind === 'fireExtinguisher' || it.kind === 'hollowBucket' || it.kind === 'trafficCone' || it.kind === 'sakeBottle' || it.kind === 'ramuneBottle' || it.kind === 'sodaCan' || it.kind === 'coffeeCan' || it.kind === 'milkBottle') ? 'cylinder' : 'box',
                    muSlide: 0.55, muRoll: 0.18,
                    rollable: it.kind === 'fireExtinguisher' || it.kind === 'hollowBucket',
                    canPickup: true,
                    colliderLabel: it.label,
                    physicsNote: this.cargoZone.securedCargo ? '已绑扎固定随车移动 · 仅[Q]推倒翻车后脱落 · [E]单独拾取/按白名单装回' : '稳态随车移动 · 翻车自动散落 · [E]单独拾取/按白名单装回 · [G]抛掷',
                  });
                  if (body && meshG && meshG.userData && Array.isArray(meshG.userData._nestedShelvedBodies)) {
                    const nSc = meshG.userData._nestedScale || 1;
                    const srcInters = meshG.userData._sourceInteractables || [];
                    const lidIt = srcInters.find((x) => x && x.id === 'lid');
                    for (const nb of meshG.userData._nestedShelvedBodies) {
                      if (!nb || !nb.mesh || !nb.shelvedIn) continue;
                      const toolHolder = new T.Group();
                      if (nb.mesh.parent) nb.mesh.parent.remove(nb.mesh);
                      nb.mesh.scale.multiplyScalar(nSc);
                      toolHolder.add(nb.mesh);
                      const pNode = nb.shelvedIn.parentNode || meshG;
                      const localInP = nb.shelvedIn.localPos ? nb.shelvedIn.localPos.clone() : new T.Vector3(0, 0.04, 0);
                      const reqOpen = () => (body.tilt < 0.35) && (!lidIt || (lidIt.value || 0) > 0.35);
                      const adopted = this.cargoSim.addBody(toolHolder, {
                        id: `${body.id}_${nb.id || 'tool'}`,
                        family: nb.family || 'railAndWorkYard',
                        variant: nb.variant || 'tool',
                        label: nb.label || '工具',
                        mass: Math.max(0.18, (nb.mass || 0.35) * nSc),
                        shape: 'box',
                        radius: Math.max(0.025, ((nb.meta && nb.meta.radius) || 0.05) * nSc),
                        halfH: Math.max(0.014, ((nb.meta && nb.meta.halfH) || 0.018) * nSc),
                        hx: Math.max(0.02, ((nb.meta && nb.meta.halfX) || 0.04) * nSc),
                        hy: Math.max(0.014, ((nb.meta && nb.meta.halfH) || 0.018) * nSc),
                        hz: Math.max(0.02, ((nb.meta && nb.meta.halfZ) || 0.04) * nSc),
                        x: body.pos.x, y: body.pos.y, z: body.pos.z,
                        yaw: body.yaw,
                        canPickup: true,
                        useKind: 'none',
                        useAction: '',
                        fragileKind: 'none',
                        shelvedIn: {
                          slotId: `${nb.shelvedIn.slotId || nb.id}_${body.id}`,
                          slotRef: nb.shelvedIn.slotRef || null,
                          parentNode: pNode,
                          localPos: localInP,
                          homePos: body.pos.clone(),
                          homeYaw: 0,
                          containerLabel: body.label || '工具箱内',
                          requireDoorOpen: reqOpen,
                          parentBoxBody: body,
                          isPortableDocked: true,
                        },
                      });
                      if (adopted) {
                        adopted._isNestedTool = true;
                        adopted._parentBoxBody = body;
                      }
                    }
                  }
                  const srcCols = meshG && meshG.userData && Array.isArray(meshG.userData._sourceColliders)
                    ? meshG.userData._sourceColliders.filter((sc) => !(sc && String(sc.id || '').startsWith('dyn_tb_'))) : null;
                  const srcNode = (meshG && meshG.userData && meshG.userData._sourceColliderNode) || body.pivot;
                  if (srcCols && srcCols.length) {
                    const clonedRefs = srcCols.map((sc, j) => Object.assign({}, sc, {
                      id: `dyn_cargo_${i}_${sc.id || j}`,
                      isDynamicBody: true,
                      _isVehicleCargo: true,
                      node: sc.node || srcNode,
                    }));
                    body._colliderRef = clonedRefs[0];
                    body._colliderRefs = clonedRefs;
                    if (Array.isArray(r.userData.colliders)) r.userData.colliders.push(...clonedRefs);
                  } else {
                    tSim.bindBodyColliders(body, Array.isArray(r.userData.colliders) ? r.userData.colliders : null, { prefix: `dyn_cargo_${i}`, extra: { _isVehicleCargo: true } });
                  }
                  this.mountBody(body, it.pos, it.yaw || 0);
                }
                this.getTotalMass();
                if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                  window.__hkStudio.refreshColliders();
                }
              },
              resetAll() {
                this.grabbed = false;
                this.vx = 0; this.vz = 0; this.angVel = 0;
                this.yaw = 0; this.vy = 0; this.airborne = false; this.tilt = 0; this.tiltVel = 0; this.tipped = false;
                this.pitch = 0; this.rightingAnim = null; this.kickNoShuntT = 0;
                rollG.rotation.order = 'YXZ';
                this._spilledContainer = false;
                rollG.position.set(0, 0, 0);
                rollG.rotation.set(0, 0, 0);
                if (this.cargoZone) this.loadCargoPreset(this.currentPreset || this.cargoZone.defaultPreset);
                r.updateMatrixWorld(true);
                if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                  window.__hkStudio.refreshColliders();
                }
              },
              spillContainerToTabletop() {
                if (this._spilledContainer) return;
                const cSim = r.userData && r.userData.__containerPhysics;
                if (!cSim || !Array.isArray(cSim.bodies) || cSim.bodies.length === 0) return;
                if (!TabletopPhysics) return;
                this._spilledContainer = true;
                if (!r.userData.__tabletopPhysics) {
                  const ts = new TabletopPhysics(r, { noTable: true, tableTopY: 0 });
                  ts.allowFallbackInteract = true;
                  r.userData.__tabletopPhysics = ts;
                }
                const ts = r.userData.__tabletopPhysics;
                const fDirC = this.getTipFallDir();
                const lx = fDirC.x;
                const lz = fDirC.z;
                const wp = new T.Vector3();
                while (cSim.bodies.length > 0) {
                  const cb = cSim.bodies.pop();
                  if (!cb || !cb.pivot) continue;
                  cb.pivot.getWorldPosition(wp);
                  if (cb.pivot.parent) cb.pivot.parent.remove(cb.pivot);
                  const isGlass = /sake|ramune|milk|glass|bottle/i.test(cb.pivot.name || '') || (cb.isCylinder && (cb.radius || 0) < 0.045);
                  const tb = ts.addBody(cb.pivot, {
                    id: `spill_${ts.bodies.length}`,
                    family: 'bottlesAndCans',
                    variant: cb.pivot.name || 'item',
                    label: isGlass ? '掉落玻璃瓶' : '散落商品',
                    x: wp.x, y: Math.max(0.18, wp.y), z: wp.z, yaw: Math.random() * Math.PI * 2,
                    mass: cb.mass || 0.65,
                    shape: cb.isCylinder ? 'cylinder' : 'sphere',
                    muSlide: 0.35, muRoll: 0.14, rollable: true, canPickup: true,
                    fragileKind: isGlass ? 'glassBottle' : 'none',
                  });
                  tb.vel.set(this.vx + lx * (1.1 + Math.random() * 0.9), 0.35 + Math.random() * 0.4, this.vz + lz * (1.1 + Math.random() * 0.9));
                  tb.tiltVel = (Math.random() > 0.5 ? 1 : -1) * 2.5;
                }
              },
              spinByForwardDist(dFwd) {
                if (this.tipped || !Number.isFinite(dFwd) || Math.abs(dFwd) < 1e-6) return;
                const dAng = -dFwd / this.wheelR;
                for (let i = 0; i < mainWheels.length; i++) mainWheels[i].rotation.z += dAng;
                if (auxWheels.length) {
                  const auxAng = -dFwd / (0.089 * (vName === 'kidsBike' ? (0.56 / 0.72) : 1.0));
                  for (let i = 0; i < auxWheels.length; i++) auxWheels[i].rotation.z += auxAng;
                }
                if (crankG) {
                  crankG.rotation.z += dAng * 0.48;
                  for (let i = 0; i < pedals.length; i++) pedals[i].rotation.z = -crankG.rotation.z;
                }
              },
              rightUp() {
                if (!this.tipped && Math.abs(this.tilt) < 0.15) return;
                this.rightingAnim = { t: 0, dur: 0.45, fromTilt: this.tilt, fromY: rollG.position.y };
                this.tiltVel = 0;
                this.vx *= 0.2; this.vz *= 0.2; this.angVel = 0;
              },
              applyImpulse(dirX, dirZ, strength = 1.6, hitWorldPt = null, isKickQ = false) {
                const len = Math.hypot(dirX, dirZ) || 1;
                const nx = dirX / len, nz = dirZ / len;
                const totalM = this.getTotalMass();
                const massScale = Math.min(1.25, Math.max(0.42, Math.sqrt(15.0 / totalM)));
                const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
                const lx = Math.sin(this.yaw), lz = Math.cos(this.yaw);
                const compFwd = nx * fx + nz * fz;
                const compLat = nx * lx + nz * lz;

                let dvX = 0, dvZ = 0, fwdDv = 0, latDv = 0, impulseMag = 0;
                if (this.tipped) {
                  // Tipped state: decoupled isotropic ground-sliding impulse so fallen bikes/carts slide smoothly when pushed/kicked!
                  const slideDv = strength * massScale * (isKickQ ? 0.92 : 0.72);
                  dvX = nx * slideDv;
                  dvZ = nz * slideDv;
                  impulseMag = Math.abs(slideDv);
                } else {
                  // Separate rolling speed from sideways tipping so a [Q] side-kick tips it over IN PLACE instead of launching it across the room!
                  fwdDv = compFwd * strength * massScale * (isKickQ ? 0.85 : 0.58);
                  latDv = compLat * strength * massScale * (isKickQ ? 0.26 : 0.62);
                  dvX = fx * fwdDv + lx * latDv;
                  dvZ = fz * fwdDv + lz * latDv;
                  impulseMag = Math.abs(fwdDv) + Math.abs(latDv);
                }
                this.vx += dvX;
                this.vz += dvZ;
                // Hard speed cap so nothing ever rockets away!
                const curSpd = Math.hypot(this.vx, this.vz);
                const maxSpd = isKickQ ? 2.15 : 1.65;
                if (curSpd > maxSpd) { this.vx *= maxSpd / curSpd; this.vz *= maxSpd / curSpd; }
                // Inject inertial shock ONLY for non-secured cavity baskets; securedCargo carts keep cargo locked until Q-topple!
                if (!this.tipped && this.cargoZone && !this.cargoZone.securedCargo && (Math.hypot(dvX, dvZ) > 0.18 || isKickQ)) {
                  this.stepMountedCargoInertial(0.032, dvX * 16.0, dvZ * 16.0, true, false);
                  this.syncMountedCargo(0.016);
                }

                if (isKickQ) this.kickNoShuntT = 0.85;
                if (hitWorldPt) {
                  const rx = hitWorldPt.x - rollG.position.x;
                  const rz = hitWorldPt.z - rollG.position.z;
                  const torque = (rx * nz - rz * nx) * impulseMag * 0.45;
                  this.angVel = Math.max(-0.85, Math.min(0.85, this.angVel + torque));
                }

                // Gravity & live total-mass (baseMass + mounted cargo) tipping impulse!
                // Heavy loaded carts rock & snap back under gravity on 1x [Q], requiring cumulative rapid [Q] shoves proportional to actual weight!
                const allowTipHere = !this.tipped && !this.rightingAnim && (isKickQ || !(this.cargoZone && this.cargoZone.securedCargo));
                if (allowTipHere) {
                  let latEff = compLat;
                  if (isKickQ) {
                    const sgn = Math.abs(this.tilt) > 0.03 ? Math.sign(this.tilt) : (latEff >= 0 ? 1 : -1);
                    latEff = sgn * Math.max(0.80, Math.abs(latEff));
                  }
                  const dirSign = Math.sign(latEff || 1);
                  const denom = Math.pow(Math.max(4.0, totalM), 0.68) * (0.50 + this.tipThresh * 0.46);
                  const scaleQ = isKickQ ? 15.2 : 5.5;
                  const dOmega = (Math.abs(latEff) * strength * scaleQ) / denom;
                  if (isKickQ || dOmega >= 0.75 || Math.abs(this.tilt) > 0.08) {
                    // Catch downward gravity rebound cleanly when rapidly pumping [Q] in the same direction
                    if (Math.sign(this.tiltVel) !== dirSign) {
                      this.tiltVel = dirSign * Math.max(0, Math.abs(this.tilt) * 2.0);
                    }
                    this.tiltVel = Math.max(-5.5, Math.min(5.5, this.tiltVel + dirSign * dOmega));
                    if (Math.abs(this.tilt) < 0.02) this.tilt = dirSign * 0.02;
                    // Informative live weight feedback when a heavy loaded cart rocks without reaching critTilt yet
                    const critT = this.getTipCritTilt();
                    const estPeakTilt = Math.abs(this.tilt) + (this.tiltVel * this.tiltVel) / (2 * 24.0 * Math.max(0.25, Math.sin(critT)));
                    if (isKickQ && estPeakTilt < critT * 0.96 && this.cargoSim && typeof this.cargoSim.onEventToast === 'function') {
                      const cargoM = Math.max(0, totalM - this.baseMass);
                      const cargoStr = cargoM > 0.05 ? `（含货物 ${cargoM.toFixed(1)}kg）` : '';
                      this.cargoSim.onEventToast(`⚖️ 「${this.label}」总重 ${totalM.toFixed(1)}kg${cargoStr}，重力稳住未倒 — 连续按 [Q] 蓄力推倒！`);
                    }
                  }
                }
                const cSim = r.userData && r.userData.__containerPhysics;
                if (cSim) { cSim.demoAnim = null; if (typeof cSim.wake === 'function') cSim.wake(); }
              },
              // Keep backwards-compatible alias
              push(dirX, dirZ, strength = 2.4, hitWorldPt = null) {
                this.applyImpulse(dirX, dirZ, strength, hitWorldPt, false);
              },
              updateSpringPush(dt, playerX, playerZ, playerYaw) {
                if (!this.grabbed || this.tipped) return true;
                const cSim0 = r.userData && r.userData.__containerPhysics;
                if (cSim0) cSim0.demoAnim = null;
                const sinY = Math.sin(playerYaw), cosY = Math.cos(playerYaw);
                const fwdX = -sinY, fwdZ = -cosY;
                let targetX = playerX + fwdX * this.grabDist;
                let targetZ = playerZ + fwdZ * this.grabDist;
                let impactDv = 0;
                if (window.__hkStudio) {
                  const cartHalfL = isCartStd ? 0.46 : (vName === 'flatCart' ? 0.42 : (vName === 'wheelbarrow' ? 0.48 : 0.30));
                  const maxStageCartR = 2.28 - cartHalfL;
                  const tRad = Math.hypot(targetX, targetZ);
                  if (tRad > maxStageCartR) {
                    const k = maxStageCartR / tRad;
                    targetX *= k; targetZ *= k;
                    impactDv = Math.hypot(this.vx, this.vz);
                  }
                }
                const prevX = rollG.position.x, prevZ = rollG.position.z;
                const prevVx = this.vx, prevVz = this.vz;
                // Crisp zero-lag ergonomic tracking (~30ms smoothing, zero rubber-band lag!)
                const alpha = 1 - Math.exp(-32.0 * dt);
                rollG.position.x += (targetX - rollG.position.x) * alpha;
                rollG.position.z += (targetZ - rollG.position.z) * alpha;
                if (dt > 1e-4) {
                  const instVx = (rollG.position.x - prevX) / dt;
                  const instVz = (rollG.position.z - prevZ) / dt;
                  this.vx = this.vx * 0.45 + instVx * 0.55;
                  this.vz = this.vz * 0.45 + instVz * 0.55;
                }
                const targetYaw = playerYaw + this.grabRotOffset;
                let dYaw = targetYaw - this.yaw;
                while (dYaw > Math.PI) dYaw -= Math.PI * 2;
                while (dYaw < -Math.PI) dYaw += Math.PI * 2;
                this.yaw += dYaw * alpha;
                this.angVel = 0;

                // Smoothly tilt pitch into natural push posture (sackTruck back-tilt, wheelbarrow leg-lift)
                this.pitch += (this.pushPitch - this.pitch) * Math.min(1, dt * 8.5);
                const pitchRatio = this.pushPitch ? Math.abs(this.pitch / this.pushPitch) : 0;
                rollG.position.y = pitchRatio * this.pushLiftY;
                rollG.rotation.set(this.tilt, this.yaw, this.pitch);

                const dxM = rollG.position.x - prevX, dzM = rollG.position.z - prevZ;
                const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
                this.spinByForwardDist(dxM * fx + dzM * fz);
                this.collideLooseBodies(dt);

                // Compute low-pass filtered carrier acceleration (tau = 0.12s) so normal smooth pushing respects static deck friction!
                if (dt > 1e-4 && this.cargoZone) {
                  const rawAx = (this.vx - prevVx) / dt;
                  const rawAz = (this.vz - prevVz) / dt;
                  const aFilt = 1 - Math.exp(-dt / 0.12);
                  this._filtAx = (this._filtAx || 0) + (rawAx - (this._filtAx || 0)) * aFilt;
                  this._filtAz = (this._filtAz || 0) + (rawAz - (this._filtAz || 0)) * aFilt;
                  const hitWall = impactDv > 0.55;
                  if (hitWall) {
                    this.stepMountedCargoInertial(dt, -prevVx * 18.0, -prevVz * 18.0, true, false);
                  } else {
                    this.stepMountedCargoInertial(dt, this._filtAx, this._filtAz, false, false);
                  }
                }
                if (impactDv > 2.35 && this.cargoZone && !this.cargoZone.securedCargo) {
                  const cType = this.cargoZone.carrierType || 'deck';
                  if (cType === 'cavity' || cType === 'trough') {
                    this.rattleMountedCargo(prevVx, prevVz);
                  } else {
                    const inX = -rollG.position.x * 0.25, inZ = -rollG.position.z * 0.25;
                    this.detachAllCargo(inX, inZ);
                  }
                }
                this.syncMountedCargo(dt);
                this.collideLooseBodies(dt);
                const cSim = r.userData && r.userData.__containerPhysics;
                if (cSim && typeof cSim.wake === 'function') cSim.wake();
                r.updateMatrixWorld(true);
                if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                  window.__hkStudio.refreshColliders();
                }
                return true;
              },
              updateCarried(dt, targetX, targetY, targetZ, targetYaw, swayZ = 0) {
                if (!this.grabbed || !this.isHandheldCarrier) return;
                const prevX = rollG.position.x, prevZ = rollG.position.z;
                const prevVx = this.vx, prevVz = this.vz;
                const alpha = 1 - Math.exp(-26.0 * dt);
                rollG.position.x += (targetX - rollG.position.x) * alpha;
                rollG.position.y += (targetY - rollG.position.y) * alpha;
                rollG.position.z += (targetZ - rollG.position.z) * alpha;
                let dYaw = targetYaw - this.yaw;
                while (dYaw > Math.PI) dYaw -= Math.PI * 2;
                while (dYaw < -Math.PI) dYaw += Math.PI * 2;
                this.yaw += dYaw * alpha;
                this.tilt = 0; this.tiltVel = 0; this.tipped = false;
                this.pitch = swayZ;
                rollG.rotation.set(0, this.yaw, swayZ);
                if (dt > 1e-4) {
                  const instVx = (rollG.position.x - prevX) / dt;
                  const instVz = (rollG.position.z - prevZ) / dt;
                  this.vx = this.vx * 0.5 + instVx * 0.5;
                  this.vz = this.vz * 0.5 + instVz * 0.5;
                  const axW = (this.vx - prevVx) / dt;
                  const azW = (this.vz - prevVz) / dt;
                  // Carried steady-state: damped gentle inertial sway, NEVER explodes or clips!
                  this.stepMountedCargoInertial(dt, axW, azW, false, true);
                }
                this.syncMountedCargo(dt);
                r.updateMatrixWorld(true);
              },
              tossCarrier(vx, vy, vz, angVel = 0) {
                this.grabbed = false;
                this.airborne = true;
                this.vx = vx; this.vy = vy; this.vz = vz;
                this.angVel = angVel;
                this.pitch = 0;
              },
              update(dt) {
                const _fid = (typeof window !== 'undefined' && window.__HIKARI_FRAME_ID) || 0;
                if (_fid && this.__hkLastTickFrame === _fid) return;
                if (_fid) this.__hkLastTickFrame = _fid;
                if (this.kickNoShuntT > 0) this.kickNoShuntT = Math.max(0, this.kickNoShuntT - dt);
                if (rollG.rotation.order !== 'YXZ') rollG.rotation.order = 'YXZ';
                if ((isCartStd || isHandBasket || isBasketStack) && r.userData && r.userData.__containerPhysics) {
                  const oldFill = r.getObjectByName && r.getObjectByName('__hkCustomFill');
                  if (oldFill && oldFill.parent) oldFill.parent.remove(oldFill);
                  delete r.userData.__containerPhysics;
                }
                if (this.grabbed) return;
                // 1) Smooth righting animation
                if (this.rightingAnim) {
                  const a = this.rightingAnim;
                  a.t += dt;
                  const u = Math.min(1, a.t / a.dur);
                  const e = 1 - Math.pow(1 - u, 3);
                  this.tilt = a.fromTilt * (1 - e);
                  rollG.position.y = Math.max(a.fromY * (1 - e), this.getGroundRestY(this.tilt));
                  rollG.rotation.set(this.tilt, this.yaw, this.pitch);
                  if (u >= 1) {
                    this.tilt = 0; this.tiltVel = 0; this.tipped = false;
                    rollG.position.y = 0;
                    this.rightingAnim = null;
                  }
                  this.syncMountedCargo();
                  r.updateMatrixWorld(true);
                  if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                    window.__hkStudio.refreshColliders();
                  }
                  return;
                }

                // 2) Smooth pitch settle back to 0 when released
                let moved = false;
                if (Math.abs(this.pitch) > 0.002) {
                  this.pitch += (0 - this.pitch) * Math.min(1, dt * 8.0);
                  if (Math.abs(this.pitch) <= 0.002) this.pitch = 0;
                  moved = true;
                }

                // 3) Real gravity tipping integration (restoring torque below critTilt, toppling torque above critTilt)
                const critTilt = this.getTipCritTilt();
                if (Math.abs(this.tilt) > 0.001 || Math.abs(this.tiltVel) > 0.004) {
                  if (!this.tipped) {
                    const prevTilt = this.tilt;
                    const absT = Math.abs(this.tilt);
                    if (absT < critTilt) {
                      const lever = Math.sin(critTilt - absT);
                      this.tiltVel += (-Math.sign(this.tilt || this.tiltVel || 1) * 24.0 * lever) * dt;
                      this.tiltVel *= Math.exp(-2.6 * dt);
                    } else {
                      const lever = Math.sin(Math.min(Math.PI * 0.5, (absT - critTilt) + 0.32));
                      this.tiltVel += (Math.sign(this.tilt) * 20.0 * lever) * dt;
                      this.tiltVel *= Math.exp(-1.8 * dt);
                    }
                    this.tilt += this.tiltVel * dt;
                    // Snap cleanly back onto wheels when gravity slams a non-tipped rock back across upright (0)
                    if (prevTilt * this.tilt < 0) {
                      this.tilt = 0;
                      this.tiltVel = -this.tiltVel * 0.12;
                      if (Math.abs(this.tiltVel) < 0.08) this.tiltVel = 0;
                    }
                    if (Math.abs(this.tilt) >= this.sideTilt) {
                      this.tilt = Math.sign(this.tilt) * this.sideTilt;
                      this.tiltVel = 0;
                      this.tipped = true;
                    }
                    if (Math.abs(this.tilt) < 0.004 && Math.abs(this.tiltVel) < 0.02) {
                      this.tilt = 0; this.tiltVel = 0;
                    }
                    moved = true;
                  } else if (Math.abs(this.tiltVel) > 0.01) {
                    this.tilt += this.tiltVel * dt;
                    if (Math.abs(this.tilt) >= this.sideTilt) {
                      this.tilt = Math.sign(this.tilt) * this.sideTilt;
                      this.tiltVel = 0;
                    }
                    moved = true;
                  }
                }

                // Trigger cargo detach & shoppingCart spill ONLY after genuinely passing critTilt (never during a non-tipping rock!)
                if (Math.abs(this.tilt) > Math.max(0.42, critTilt + 0.04)) {
                  this.detachAllCargo();
                  if (isCartStd) this.spillContainerToTabletop();
                }

                // 3.5) Ballistic flight & landing shock for tossed handheld carriers (handBasket / basketStack)
                if (this.airborne) {
                  this.vy -= 9.81 * dt;
                  rollG.position.x += this.vx * dt;
                  rollG.position.y += this.vy * dt;
                  rollG.position.z += this.vz * dt;
                  this.yaw += this.angVel * dt;
                  if (rollG.position.y <= 0) {
                    const impY = Math.abs(this.vy);
                    rollG.position.y = 0;
                    if (impY > 1.75) {
                      this.vy = impY * 0.24;
                      this.vx *= 0.68; this.vz *= 0.68;
                    } else {
                      this.vy = 0;
                      this.airborne = false;
                    }
                    // Landing impact wakes full dynamic inertial toppling/spilling!
                    this.stepMountedCargoInertial(dt, -this.vx * 14.0, -this.vz * 14.0, true, false);
                    if (impY > 2.4 && Math.hypot(this.vx, this.vz) > 1.4 && !this.tipped) {
                      this.tiltVel += (Math.random() > 0.5 ? 1 : -1) * Math.min(4.2, impY * 1.1);
                    }
                  }
                  rollG.rotation.set(this.tilt, this.yaw, this.pitch);
                  this.syncMountedCargo(dt);
                  r.updateMatrixWorld(true);
                  if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                    window.__hkStudio.refreshColliders();
                  }
                  return;
                }

                // 4) Translational + Yaw rolling / scraping physics (HKPhysicsKernel Tangent-Plane Anisotropic Friction + Wall Glancing Slide)
                const prevVxU = this.vx, prevVzU = this.vz;
                const speed = Math.hypot(this.vx, this.vz);
                if (speed >= 0.004 || Math.abs(this.angVel) >= 0.004) {
                  const muF = this.tipped ? 0.62 : Math.max(this.muRoll, 0.28);
                  const muL = this.tipped ? 0.62 : Math.max(this.muLat, 0.55);
                  let vFwd = 0;
                  if (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.stepAnisotropicFriction === 'function') {
                    const fr = window.HKPhysicsKernel.stepAnisotropicFriction(
                      { vx: this.vx, vz: this.vz, yaw: this.yaw, omega: this.angVel },
                      dt,
                      { g: 9.81, muRoll: muF, muLat: muL, slipCoupling: this.tipped ? 0.0 : 0.45, stickSpeed: 0.004, angDrag: this.tipped ? 6.0 : 5.5 }
                    );
                    this.vx = fr.vx;
                    this.vz = fr.vz;
                    vFwd = fr.vFwd;
                  } else {
                    const g = 9.81;
                    const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
                    const lx = Math.sin(this.yaw), lz = Math.cos(this.yaw);
                    vFwd = this.vx * fx + this.vz * fz;
                    let vLat = this.vx * lx + this.vz * lz;
                    const dF = muF * g * dt;
                    const dL = muL * g * dt;
                    vFwd = Math.abs(vFwd) <= dF ? 0 : (vFwd - Math.sign(vFwd) * dF);
                    vLat = Math.abs(vLat) <= dL ? 0 : (vLat - Math.sign(vLat) * dL);
                    this.vx = vFwd * fx + vLat * lx;
                    this.vz = vFwd * fz + vLat * lz;
                  }
                  rollG.position.x += this.vx * dt;
                  rollG.position.z += this.vz * dt;

                  if (window.__hkStudio) {
                    const cartHalfLU = isCartStd ? 0.46 : (vName === 'flatCart' ? 0.42 : (vName === 'wheelbarrow' ? 0.48 : 0.30));
                    const maxStageCartRU = 2.28 - cartHalfLU;
                    const rDist = Math.hypot(rollG.position.x, rollG.position.z);
                    if (rDist > maxStageCartRU) {
                      const nx = -rollG.position.x / rDist;
                      const nz = -rollG.position.z / rDist;
                      const k = maxStageCartRU / rDist;
                      rollG.position.x *= k; rollG.position.z *= k;
                      if (Math.hypot(this.vx, this.vz) > 2.2 && this.cargoZone && !this.cargoZone.securedCargo) {
                        const cType = this.cargoZone.carrierType || 'deck';
                        if (cType === 'cavity' || cType === 'trough') {
                          this.rattleMountedCargo(this.vx, this.vz);
                        } else {
                          this.detachAllCargo(-rollG.position.x * 0.25, -rollG.position.z * 0.25);
                        }
                      }
                      if (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.resolveWallGlancingSlide === 'function') {
                        const ws = window.HKPhysicsKernel.resolveWallGlancingSlide(this.vx, this.vz, nx, nz, 0.25, 0.22);
                        this.vx = ws.vx; this.vz = ws.vz;
                      } else {
                        this.vx *= -0.22; this.vz *= -0.22;
                      }
                    }
                  } else if (!(r.userData && r.userData.__hkWaterFloating)) {
                    // Main World: resolve against real static world colliders & full-world bounds (zero 2.28m studio cage!)
                    r.updateMatrixWorld(true);
                    const wP = new T.Vector3();
                    rollG.getWorldPosition(wP);
                    const pbW = window.HKRuntime && window.HKRuntime.physicsBridge;
                    const p3dW = (window.__hkWorldRuntime && window.__hkWorldRuntime.Physics3D) || window.Physics3D;
                    const entW = { x: wP.x, z: wP.z };
                    const vRad = Math.max(0.28, Math.min(0.55, Math.max(this.halfW || 0.28, (this.halfL || 0.55) * 0.65)));
                    let hitW = false, hNx = 0, hNz = 0;
                    if (p3dW && typeof p3dW.resolveStaticCircle === 'function') {
                      const resS = p3dW.resolveStaticCircle(entW, vRad, wP.y, 1.05);
                      if (resS && resS.hit) { hitW = true; hNx = resS.nx; hNz = resS.nz; }
                    } else if (pbW && typeof pbW.resolveCircleCollisions === 'function') {
                      const resB = pbW.resolveCircleCollisions(entW, vRad, wP.y + 0.12, wP.y + 1.05, { ignoreRoot: r, nearX: wP.x, nearZ: wP.z, maxDist: 4.0 });
                      if (resB && resB.hit) { hitW = true; hNx = resB.nx; hNz = resB.nz; }
                    }
                    const maxZW = entW.x >= 19.55 ? 24.80 : 17.50;
                    if (entW.x < -19.20) { entW.x = -19.20; hitW = true; hNx = 1; hNz = 0; }
                    else if (entW.x > 34.80) { entW.x = 34.80; hitW = true; hNx = -1; hNz = 0; }
                    if (entW.z < -33.50) { entW.z = -33.50; hitW = true; hNx = 0; hNz = 1; }
                    else if (entW.z > maxZW) { entW.z = maxZW; hitW = true; hNx = 0; hNz = -1; }
                    if (hitW) {
                      const dxW = entW.x - wP.x, dzW = entW.z - wP.z;
                      const ryR = r.rotation ? (r.rotation.y || 0) : 0;
                      const cR = Math.cos(ryR), sR = Math.sin(ryR);
                      rollG.position.x += dxW * cR - dzW * sR;
                      rollG.position.z += dxW * sR + dzW * cR;
                      const lNx = hNx * cR - hNz * sR;
                      const lNz = hNx * sR + hNz * cR;
                      if (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.resolveWallGlancingSlide === 'function') {
                        const ws = window.HKPhysicsKernel.resolveWallGlancingSlide(this.vx, this.vz, lNx, lNz, 0.25, 0.22);
                        this.vx = ws.vx; this.vz = ws.vz;
                      } else {
                        this.vx *= -0.22; this.vz *= -0.22;
                      }
                    }
                  }
                  this.yaw += this.angVel * dt;
                  this.angVel *= Math.exp((this.tipped ? -6.0 : -5.5) * dt);
                  this.spinByForwardDist(vFwd * dt);
                  moved = true;
                } else {
                  this.vx = 0; this.vz = 0; this.angVel = 0;
                }

                // Always check airborne throw-catch & loose floor item collisions on every frame!
                if (this.cargoSim && Array.isArray(this.cargoSim.bodies)) {
                  for (const b of this.cargoSim.bodies) {
                    if (b && !b.shattered && !b.mountedOn && b.pos.y > 0.15) this.tryCatchThrown(b);
                  }
                }
                this.collideLooseBodies(dt);
                let cargoInertial = false;
                if (this.cargoZone && !this.tipped && dt > 1e-4) {
                  const axU = (this.vx - prevVxU) / dt;
                  const azU = (this.vz - prevVzU) / dt;
                  cargoInertial = this.stepMountedCargoInertial(dt, axU, azU, false, false);
                }
                const cargoSettled = this.settleMountedCargo(dt) || cargoInertial;
                // 4.5) Main World real terrain grounding & vertical gravity (never float in mid-air!)
                let worldFloorOffY = 0;
                if (!window.__hkStudio && !(r.userData && r.userData.__hkWaterFloating)) {
                  const pbG = window.HKRuntime && window.HKRuntime.physicsBridge;
                  const p3dG = (window.__hkWorldRuntime && window.__hkWorldRuntime.Physics3D) || window.Physics3D;
                  const qY = (pbG && typeof pbG.querySurfaceY === 'function')
                    ? (wx, wz, wy) => pbG.querySurfaceY(wx, wz, wy, true)
                    : ((p3dG && typeof p3dG.getFloorHeight === 'function') ? (wx, wz, wy) => p3dG.getFloorHeight(wx, wz, wy, true) : null);
                  if (qY) {
                    r.updateMatrixWorld(true);
                    const wRoll = new T.Vector3();
                    const wRoot = new T.Vector3();
                    rollG.getWorldPosition(wRoll);
                    r.getWorldPosition(wRoot);
                    const gndY = qY(wRoll.x, wRoll.z, wRoll.y + 0.45);
                    if (Number.isFinite(gndY)) {
                      worldFloorOffY = gndY - wRoot.y;
                      const restYNow = this.getGroundRestY(this.tilt);
                      const pitchRatioNow = this.pushPitch ? Math.abs(this.pitch / this.pushPitch) : 0;
                      const targetLocalY = worldFloorOffY + Math.max(restYNow, pitchRatioNow * this.pushLiftY);
                      if (!this._worldGrounded) {
                        this._worldGrounded = true;
                        if (Math.abs(rollG.position.y - targetLocalY) > 0.005) {
                          rollG.position.y = targetLocalY;
                          this.vy = 0;
                          moved = true;
                        }
                      } else if (rollG.position.y > targetLocalY + 0.015) {
                        this.vy = (this.vy || 0) - 9.81 * dt;
                        rollG.position.y += this.vy * dt;
                        if (rollG.position.y <= targetLocalY) {
                          rollG.position.y = targetLocalY;
                          this.vy = 0;
                        }
                        moved = true;
                      } else if (Math.abs(rollG.position.y - targetLocalY) > 0.004) {
                        rollG.position.y = targetLocalY;
                        this.vy = 0;
                        moved = true;
                      }
                    }
                  }
                }
                if (moved) {
                  const restY = this.getGroundRestY(this.tilt);
                  const pitchRatio = this.pushPitch ? Math.abs(this.pitch / this.pushPitch) : 0;
                  const minLocalY = worldFloorOffY + Math.max(restY, pitchRatio * this.pushLiftY);
                  if (window.__hkStudio || (r.userData && r.userData.__hkWaterFloating)) {
                    rollG.position.y = Math.max(restY, pitchRatio * this.pushLiftY);
                  } else if (rollG.position.y < minLocalY) {
                    rollG.position.y = minLocalY;
                  }
                  rollG.rotation.set(this.tilt, this.yaw, this.pitch);
                  this.syncMountedCargo(0);
                  const cSim = r.userData && r.userData.__containerPhysics;
                  if (cSim && typeof cSim.wake === 'function') cSim.wake();
                  r.updateMatrixWorld(true);
                  if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                    window.__hkStudio.refreshColliders();
                  }
                } else if (cargoSettled) {
                  this.syncMountedCargo(0);
                  r.updateMatrixWorld(true);
                  if (window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
                    window.__hkStudio.refreshColliders();
                  }
                }
              },
            };

            r.userData.__vehiclePhysics = vSim;
            if (cargoZone) {
              vSim.loadCargoPreset(cargoZone.defaultPreset);
              const qBtns = Object.entries(cargoZone.presets).map(([k, p]) => ({ tag: `cargo_${k}`, label: `📦 ${p.label}` }));
              qBtns.push({ tag: 'reset_vehicle', label: '🔄 重置车辆与货物' });
              const _fmtSummary = () => {
                const pr = cargoZone.presets[vSim.currentPreset];
                return `当前配载：${pr ? pr.label : '空车'} ｜ 空车 ${vSim.baseMass}kg → 总重 ${vSim.getTotalMass()}kg ｜ 可装卸表：${vSim.getAllowedLabelsSummary(6)}`;
              };
              const elObj = {
                title: `${sp.label} · 模块化载货与重置`,
                clicks: 0,
                clickCount: 0,
                statusText: _fmtSummary(),
                quickButtons: qBtns,
                getStateSummary: _fmtSummary,
                reset: () => { elObj.clicks = 0; elObj.clickCount = 0; vSim.resetAll(); elObj.statusText = _fmtSummary(); },
                trigger: (arg) => {
                  elObj.clicks += 1;
                  elObj.clickCount = elObj.clicks;
                  const tag = (arg && arg.tag) ? arg.tag : 'reset_vehicle';
                  if (tag === 'reset_vehicle') {
                    vSim.resetAll();
                  } else if (tag.startsWith('cargo_')) {
                    const key = tag.slice(6);
                    vSim.resetAll();
                    vSim.loadCargoPreset(key);
                  }
                  elObj.statusText = _fmtSummary();
                },
              };
              r.userData.electronicInteract = elObj;
            }

            const prevVTick = r.userData.__streetTick;
            r.userData.__streetTick = (dt) => {
              if (prevVTick) prevVTick(dt);
              vSim.update(dt);
              if (r.userData.__tabletopPhysics && typeof r.userData.__tabletopPhysics.update === 'function') {
                r.userData.__tabletopPhysics.update(dt);
              }
            };
          }
        }
      }
      return res;
    };
  }

  // Lightweight shared rAF ticker (runs in both Orbit Mode A & First-Person Mode B)
  if (!window.__streetTickerStarted) {
    window.__streetTickerStarted = true;
    let lastT = performance.now();
    const _poolPos = new T.Vector3();
    const _poolTgt = new T.Vector3();
    function streetLoop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) * 0.001));
      lastT = now;
      const pool = _ensureStudioSpotPool();
      const root = window.__hkStudio && window.__hkStudio.getRoot ? window.__hkStudio.getRoot() : null;
      if (root && root.userData && typeof root.userData.__streetTick === 'function') {
        root.userData.__streetTick(dt);
      }
      // Sync persistent Studio SpotLight Pool to active prop's virtual lights (zero GLSL shader recompiles!)
      if (pool) {
        const bindings = (root && root.userData && root.userData.__hkPoolLights) ? root.userData.__hkPoolLights : null;
        for (let i = 0; i < pool.length; i++) {
          const sp = pool[i];
          const b = bindings && bindings[i];
          if (b && b.src && b.src.intensity > 0.001) {
            b.posAnchor.getWorldPosition(_poolPos);
            b.tgtAnchor.getWorldPosition(_poolTgt);
            sp.position.copy(_poolPos);
            sp.target.position.copy(_poolTgt);
            sp.target.updateMatrixWorld();
            sp.color.copy(b.src.color);
            sp.intensity = b.src.intensity;
            sp.distance = b.src.distance || 8.0;
            sp.angle = b.src.angle || Math.PI * 0.38;
            sp.penumbra = b.src.penumbra !== undefined ? b.src.penumbra : 0.90;
            sp.decay = b.src.decay || 2.0;
            const wantNear = (b.src.shadow && b.src.shadow.camera && b.src.shadow.camera.near) || 0.12;
            const wantFar = (b.src.shadow && b.src.shadow.camera && b.src.shadow.camera.far) || Math.max(3.5, sp.distance + 0.5);
            if (Math.abs(sp.shadow.camera.near - wantNear) > 0.02 || Math.abs(sp.shadow.camera.far - wantFar) > 0.1) {
              sp.shadow.camera.near = wantNear;
              sp.shadow.camera.far = wantFar;
              sp.shadow.camera.updateProjectionMatrix();
            }
            sp.shadow.bias = (b.src.shadow && b.src.shadow.bias !== undefined) ? b.src.shadow.bias : -0.0025;
          } else {
            sp.intensity = 0;
          }
        }
      }
      // Per 05_SPECIAL_LIGHTING_SPEC.md §3.2 (v1.4): NEVER toggle sun.castShadow at runtime!
      // Only modulate the shadow-casting primary sun DirectionalLight (never bounce light).
      const sc = window.__hkStudio && window.__hkStudio.scene;
      if (sc) {
        const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
        for (let i = 0; i < sc.children.length; i++) {
          const ch = sc.children[i];
          if (ch && ch.isDirectionalLight && ch.castShadow) {
            if (nm >= 0.70) {
              ch.shadow.radius = 4;
              if (ch.intensity > 0.36) ch.intensity = 0.36;
            } else if (nm > 0.20) {
              ch.shadow.radius = 3.5;
            } else {
              ch.shadow.radius = 2;
            }
          }
        }
      }
      // Step Mode A smooth door/lid animations & sync sidebar UI sliders
      if (window.__hkModeADoorAnims && window.__hkModeADoorAnims.length > 0) {
        let finished = false;
        for (let ai = window.__hkModeADoorAnims.length - 1; ai >= 0; ai--) {
          const a = window.__hkModeADoorAnims[ai];
          a.t += dt;
          const u = Math.min(1, a.t / a.dur);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const val = a.from + (a.to - a.from) * e;
          if (typeof a.it.setValue === 'function') a.it.setValue(val);
          const pct = Math.round(val * 100);
          if (a.it.id) {
            const rng = document.querySelector(`.rng-it[data-id="${a.it.id}"]`);
            if (rng) rng.value = String(pct);
            const lbl = document.querySelector(`.it-pct[data-id="${a.it.id}"]`);
            if (lbl) lbl.textContent = pct + '%';
          }
          if (u >= 1) {
            a.it._targetVal = a.to;
            window.__hkModeADoorAnims.splice(ai, 1);
            finished = true;
          }
        }
        if (finished && window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
          window.__hkStudio.refreshColliders();
        }
      }
      if (root && root.userData && root.userData.__tabletopPhysics && root.userData.__tabletopPhysics.allowFallbackInteract) {
        root.userData.__tabletopPhysics.update(dt);
      }
      requestAnimationFrame(streetLoop);
    }
    requestAnimationFrame(streetLoop);

    // Mode A (Orbit) CAPTURE-PHASE 3D direct-click dispatcher ("点击什么交互什么"):
    // Runs BEFORE the readonly studio's blind bubble-phase pointerup listener so clicking a door,
    // lid, or background NEVER triggers unrelated electronicInteract (e.g. phone handset moving when clicking booth door!).
    window.__hkModeADoorAnims = [];
    const _modeARay = new T.Raycaster();
    const _modeAPtr = new T.Vector2();
    const _modeABox = new T.Box3();
    let _downX = 0, _downY = 0;

    function _findModeAInteractable(root, hits) {
      const inters = root.userData && root.userData.interactables;
      if (!Array.isArray(inters) || inters.length === 0 || !hits.length) return null;
      // Strict front-hit check (hits[0] or immediate glass/frame mesh)
      for (let hi = 0; hi < Math.min(2, hits.length); hi++) {
        let o = hits[hi].object;
        while (o && o !== root.parent) {
          for (let ii = 0; ii < inters.length; ii++) {
            const cand = inters[ii];
            const cNode = cand.node || cand.pivot || cand.mesh || cand.target;
            if (cNode && o === cNode) return cand;
          }
          o = o.parent;
        }
      }
      return null;
    }

    function _isHitInsidePhonePayphone(root, hitObj) {
      const payphoneGrp = root.getObjectByName('pb_phone') || (root.getObjectByName('pb_handset') && root.getObjectByName('pb_handset').parent);
      if (!payphoneGrp) return true; // Not a phoneBooth -> allow normal electronic hit
      let o = hitObj;
      while (o && o !== root.parent) {
        if (o === payphoneGrp || o.name === 'pb_phone' || o.name === 'pb_handset' || o.name === 'pb_cradleLever' || o.name === 'pb_dynamicCord') {
          return true;
        }
        o = o.parent;
      }
      return false;
    }

    function _findModeAPhysicsItem(root, hits) {
      const sim = root.userData && root.userData.__tabletopPhysics;
      if (!sim || !Array.isArray(sim.items) || !sim.items.length || !hits.length) return null;
      let o = hits[0].object;
      while (o && o !== root.parent) {
        for (const it of sim.items) {
          if (it && it.mesh && o === it.mesh) return { sim, item: it };
        }
        o = o.parent;
      }
      return null;
    }

    const _bindModeAClick = () => {
      const studio = window.__hkStudio;
      const dom = studio && studio.renderer && studio.renderer.domElement;
      if (!dom) { setTimeout(_bindModeAClick, 250); return; }
      if (dom.__hkModeADoorBound) return;
      dom.__hkModeADoorBound = true;
      dom.addEventListener('pointerdown', (ev) => { _downX = ev.clientX; _downY = ev.clientY; }, true);
      dom.addEventListener('pointerup', (ev) => {
        if (ev.button !== 0) return;
        if (window.__hkFP && window.__hkFP.active) return;
        if (Math.hypot(ev.clientX - _downX, ev.clientY - _downY) > 6) return;
        const st = window.__hkStudio;
        const root = st && st.getRoot ? st.getRoot() : null;
        const cam = st && st.camera;
        if (!root || !cam) return;
        const rect = dom.getBoundingClientRect();
        _modeAPtr.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        _modeAPtr.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        _modeARay.setFromCamera(_modeAPtr, cam);
        const hits = _modeARay.intersectObject(root, true);

        // 0) Clicked empty background / turntable -> do NOT trigger electronicInteract!
        if (!hits.length) {
          if (root.userData && (root.userData.electronicInteract || root.userData.electronic)) {
            ev.stopImmediatePropagation();
          }
          return;
        }

        // 1) Clicked a door / manhole lid / hinge interactable -> toggle ONLY that door/lid & block electronicInteract!
        const matched = _findModeAInteractable(root, hits);
        if (matched) {
          ev.stopImmediatePropagation();
          const curV = matched._targetVal !== undefined ? matched._targetVal : (matched.value || 0);
          const nextV = curV > 0.5 ? 0 : 1;
          matched._targetVal = nextV;
          window.__hkModeADoorAnims = window.__hkModeADoorAnims.filter((a) => a.it !== matched);
          window.__hkModeADoorAnims.push({ it: matched, from: matched.value || 0, to: nextV, t: 0, dur: matched.animDuration || 0.48 });
          return;
        }

        // 2) Clicked a TabletopPhysics item (extinguisher, letter, dispensed drink) -> nudge/inspect ONLY that item!
        const phys = _findModeAPhysicsItem(root, hits);
        if (phys) {
          ev.stopImmediatePropagation();
          const { sim, item } = phys;
          if (typeof sim.nudgeItem === 'function') sim.nudgeItem(item);
          else if (item.vel) {
            item.sleeping = false;
            item.shelvedIn = null;
            item.vel.y = Math.max(item.vel.y, 1.4);
          }
          return;
        }

        // 3) PhoneBooth: only allow electronicInteract if user actually clicked the payphone/handset inside, NOT the booth shell/roof!
        if (root.getObjectByName('pb_handset') && !_isHitInsidePhonePayphone(root, hits[0].object)) {
          ev.stopImmediatePropagation();
          return;
        }
      }, true); // <-- CAPTURE PHASE: runs BEFORE readonly studio's bubble-phase listener!
    };
    _bindModeAClick();
  }
})();

