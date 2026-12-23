/**
 * core/props/prop_static_polish.js — Static Overview Asset Polish (runtimePost)
 * =============================================================================
 * Pure static visual / grounding / collider polish extracted from the retired
 * FP runtime modules (fp_interiors_ext / fp_street_vehicles / fp_foliage /
 * fp_containers). ZERO first-person code, ZERO dynamic rigid-body physics
 * (no dynamic rigid-body engines, no character controller):
 *   - Static comboScene composers for atomic_food_drink + containers_debris
 *   - fireExtinguisher + mailLetter builders for containers_debris
 *   - Static scale/collider polish (concretePipes ×1.44, pine ×1.42, autumnMaple ×1.35,
 *     fireHydrant / postboxes, kidsBike / bicycles, gate flap colliders, rowboat colliders)
 *   - parkBench overturned guard, parkSlide clean static colliders
 *   - PACKS 07–12 static grounding / electronic buttons / night dial polish
 * Works in Prop Studio, Main World, Split previews and the Node sandbox gate.
 */
(function installHKPropStaticPolish() {
  'use strict';

  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  // ---------------------------------------------------------------------------
  // Shared helpers
  // ---------------------------------------------------------------------------
  function _occasionalFlicker(seedOff = 0) {
    const u = ((performance.now() * 0.001) + seedOff) % 7.6;
    if (u > 6.95 && u < 7.09) return 0.32;
    if (u > 7.20 && u < 7.34) return 0.42;
    return 1.0;
  }
  function _getTier(root, weathering) {
    const m = ((root && root.name) || '').match(/_T([0-3])\b/);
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
      map: tex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.85,
    });
    const sp = new T.Sprite(mat);
    sp.scale.set(size, size, 1);
    return sp;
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

  // Standalone extinguisher/mail mesh builders shared across packs.
  function _makeExtinguisherLabelTexP2() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 320;
    const g = cv.getContext('2d');
    g.fillStyle = '#c42420'; g.fillRect(0, 0, 256, 320);
    g.fillStyle = '#f6f2e4'; g.fillRect(10, 12, 236, 296);
    g.strokeStyle = '#b4201c'; g.lineWidth = 4; g.strokeRect(14, 16, 228, 288);
    g.fillStyle = '#c42420'; g.fillRect(14, 16, 228, 56);
    g.fillStyle = '#ffffff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
    g.fillText('消 火 器', 128, 56);
    g.fillStyle = '#1f2328'; g.font = 'bold 20px sans-serif';
    g.fillText('ABC 粉末消火器', 128, 102);
    g.fillStyle = '#e8c426'; g.fillRect(28, 118, 58, 30);
    g.fillStyle = '#2072b8'; g.fillRect(98, 118, 58, 30);
    g.fillStyle = '#2c8a48'; g.fillRect(168, 118, 58, 30);
    g.fillStyle = '#111111'; g.font = 'bold 17px sans-serif';
    g.fillText('A 普通', 57, 139);
    g.fillStyle = '#ffffff';
    g.fillText('B 油', 127, 139);
    g.fillText('C 電気', 197, 139);
    g.fillStyle = '#2c3138'; g.font = '15px sans-serif'; g.textAlign = 'left';
    g.fillText('1. 安全栓を引き抜く', 26, 182);
    g.fillText('2. ホースを火元へ向ける', 26, 210);
    g.fillText('3. レバーを強く握る', 26, 238);
    g.fillStyle = '#8b2620'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    g.fillText('光坂防災工業株式会社', 128, 282);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function _makeMailLetterTexP2(idx) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 164;
    const g = cv.getContext('2d');
    const styles = [
      { bg: '#f6f0dc', stamp: '#c8342e', to: '光坂町二丁目 4-12 佐藤様', from: '東京・神田より' },
      { bg: '#eef3f8', stamp: '#2c68a8', to: '光坂青果店 御中', from: '長野・松本 農協' },
    ];
    const info = styles[idx % styles.length];
    g.fillStyle = info.bg; g.fillRect(0, 0, 256, 164);
    g.strokeStyle = 'rgba(80,68,52,0.35)'; g.lineWidth = 4; g.strokeRect(4, 4, 248, 156);
    g.fillStyle = info.stamp; g.fillRect(198, 14, 40, 48);
    g.fillStyle = '#fff8ec'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    g.fillText('62円', 218, 44);
    g.strokeStyle = '#c83c34'; g.lineWidth = 2;
    for (let b = 0; b < 5; b++) g.strokeRect(20 + b * 22, 16, 16, 22);
    g.fillStyle = '#262930'; g.font = 'bold 18px sans-serif'; g.textAlign = 'left';
    g.fillText(info.to, 22, 86);
    g.fillStyle = '#5a5e66'; g.font = '14px sans-serif';
    g.fillText(info.from, 22, 118);
    g.strokeStyle = 'rgba(40,40,40,0.45)'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(178, 36, 15, 0, Math.PI * 2); g.stroke();
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function buildFireExtinguisherMeshP2(w = 0.08) {
    const extG = new T.Group();
    extG.name = 'fire_extinguisher';
    const rustMix = Math.max(0, Math.min(1, (w - 0.15) * 1.15));
    const redCol = new T.Color(0xc42822).lerp(new T.Color(0x7a2c24), rustMix);
    const redMat = new T.MeshStandardMaterial({ color: redCol, roughness: 0.36 + rustMix * 0.45, metalness: 0.25 });
    const darkMat = new T.MeshStandardMaterial({ color: 0x22252a, roughness: 0.65, metalness: 0.18 });
    const brassMat = new T.MeshStandardMaterial({ color: 0xc29e44, roughness: 0.38 + rustMix * 0.35, metalness: 0.68 });
    const steelMat = new T.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.42, metalness: 0.55 });
    const yellowPinMat = new T.MeshStandardMaterial({ color: 0xf0c828, roughness: 0.4, metalness: 0.2 });

    const pts = [
      new T.Vector2(0.001, 0.000), new T.Vector2(0.052, 0.000), new T.Vector2(0.055, 0.012),
      new T.Vector2(0.055, 0.268), new T.Vector2(0.053, 0.292), new T.Vector2(0.044, 0.314),
      new T.Vector2(0.028, 0.330), new T.Vector2(0.017, 0.338), new T.Vector2(0.017, 0.354),
      new T.Vector2(0.001, 0.354),
    ];
    const tank = new T.Mesh(new T.LatheGeometry(pts, 24), redMat);
    tank.castShadow = true; tank.receiveShadow = true; extG.add(tank);

    const skirt = new T.Mesh(new T.CylinderGeometry(0.057, 0.058, 0.026, 22), darkMat);
    skirt.position.y = 0.013; extG.add(skirt);
    const weldRing = new T.Mesh(new T.TorusGeometry(0.0552, 0.0022, 8, 24), redMat);
    weldRing.rotation.x = Math.PI * 0.5; weldRing.position.y = 0.272; extG.add(weldRing);

    const lblMat = new T.MeshStandardMaterial({ map: _makeExtinguisherLabelTexP2(), roughness: 0.52 });
    const lbl = new T.Mesh(new T.CylinderGeometry(0.0562, 0.0562, 0.168, 20, 1, true, -0.78, 1.56), lblMat);
    lbl.position.y = 0.165; extG.add(lbl);

    const collar = new T.Mesh(new T.CylinderGeometry(0.021, 0.021, 0.016, 6), brassMat);
    collar.position.y = 0.358; extG.add(collar);
    const valve = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.032, 14), brassMat);
    valve.position.y = 0.378; extG.add(valve);

    const handleLower = new T.Mesh(new T.BoxGeometry(0.086, 0.012, 0.016), darkMat);
    handleLower.position.set(0.044, 0.382, 0); extG.add(handleLower);

    const leverPivot = new T.Group();
    leverPivot.position.set(0.008, 0.394, 0);
    const handleUpper = new T.Mesh(new T.BoxGeometry(0.092, 0.011, 0.014), darkMat);
    handleUpper.position.set(0.044, 0.016, 0);
    handleUpper.rotation.z = 0.28;
    leverPivot.add(handleUpper);
    extG.add(leverPivot);

    const pinRing = new T.Mesh(new T.TorusGeometry(0.012, 0.0026, 8, 14), yellowPinMat);
    pinRing.position.set(0.018, 0.392, 0.020); extG.add(pinRing);

    const gaugeRim = new T.Mesh(new T.CylinderGeometry(0.013, 0.013, 0.008, 14), steelMat);
    gaugeRim.rotation.x = Math.PI * 0.5; gaugeRim.position.set(0, 0.378, 0.019); extG.add(gaugeRim);
    const gaugeFace = new T.Mesh(new T.CircleGeometry(0.0105, 14), new T.MeshBasicMaterial({ color: 0xf4f8f0 }));
    gaugeFace.position.set(0, 0.378, 0.0235); extG.add(gaugeFace);
    const gaugeGreen = new T.Mesh(new T.CircleGeometry(0.0082, 10, 0.8, 1.5), new T.MeshBasicMaterial({ color: 0x2ea84e }));
    gaugeGreen.position.set(0, 0.378, 0.0238); extG.add(gaugeGreen);

    // Stainless tank clamp band + C-clip holding the nozzle securely against the cylinder (ZERO floating nozzle!)
    const clampBand = new T.Mesh(new T.CylinderGeometry(0.0565, 0.0565, 0.014, 24, 1, true), steelMat);
    clampBand.position.y = 0.215; extG.add(clampBand);
    const clipArm = new T.Mesh(new T.BoxGeometry(0.022, 0.014, 0.012), steelMat);
    clipArm.position.set(-0.058, 0.215, 0.020); clipArm.rotation.y = 0.35; extG.add(clipArm);
    const clipC = new T.Mesh(new T.TorusGeometry(0.0115, 0.0028, 6, 14, Math.PI * 1.45), steelMat);
    clipC.rotation.x = Math.PI * 0.5; clipC.rotation.z = Math.PI * 0.85;
    clipC.position.set(-0.066, 0.215, 0.026); extG.add(clipC);

    // Smooth curved rubber hose descending into brass crimp sleeve & coaxial flared horn nozzle
    const hoseCurve = new T.CatmullRomCurve3([
      new T.Vector3(-0.016, 0.378, 0.000),
      new T.Vector3(-0.064, 0.366, 0.008),
      new T.Vector3(-0.072, 0.305, 0.018),
      new T.Vector3(-0.068, 0.252, 0.024),
      new T.Vector3(-0.066, 0.228, 0.026),
    ]);
    const hoseMesh = new T.Mesh(new T.TubeGeometry(hoseCurve, 20, 0.0082, 8, false), darkMat);
    hoseMesh.castShadow = true; extG.add(hoseMesh);

    const crimp = new T.Mesh(new T.CylinderGeometry(0.0098, 0.0098, 0.016, 12), brassMat);
    crimp.position.set(-0.066, 0.222, 0.026); extG.add(crimp);

    const nozzleHorn = new T.Mesh(new T.CylinderGeometry(0.0092, 0.0155, 0.048, 14), darkMat);
    nozzleHorn.position.set(-0.066, 0.192, 0.026); nozzleHorn.castShadow = true; extG.add(nozzleHorn);
    const boreMat = new T.MeshBasicMaterial({ color: 0x0b0c0e });
    const nozzleBore = new T.Mesh(new T.CircleGeometry(0.0125, 12), boreMat);
    nozzleBore.rotation.x = Math.PI * 0.5; nozzleBore.position.set(-0.066, 0.1678, 0.026); extG.add(nozzleBore);

    const nozzleTip = new T.Object3D();
    nozzleTip.position.set(-0.066, 0.166, 0.026);
    extG.add(nozzleTip);

    extG.userData.__extLeverPivot = leverPivot;
    extG.userData.__extNozzleTip = nozzleTip;
    return extG;
  }

  function buildMailLetterMeshP2(idx = 0) {
    const envG = new T.Group();
    envG.name = `mail_letter_${idx}`;
    const matTop = new T.MeshStandardMaterial({ map: _makeMailLetterTexP2(idx), roughness: 0.72 });
    const matSide = new T.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.8 });
    const envMesh = new T.Mesh(
      new T.BoxGeometry(0.148, 0.007, 0.098),
      [matSide, matSide, matTop, matSide, matSide, matSide]
    );
    envMesh.position.y = 0.0035;
    envMesh.castShadow = true; envMesh.receiveShadow = true;
    envG.add(envMesh);
    return envG;
  }


  HKP.buildFireExtinguisherMesh = buildFireExtinguisherMeshP2;
  HKP.buildMailLetterMesh = buildMailLetterMeshP2;

  function _buildFireExtinguisher(parent, redMat, darkMat, brassMat, steelMat) {
    const extG = buildFireExtinguisherMeshP2(0.08);
    parent.add(extG);
    return { extG, leverPivot: null, nozzleTip: null };
  }

  // Static pickable letters (visual + authored collider; no physics sim)
  function _buildPickableLetters(parent, root, count, basePos, doorOpenFn, containerLabel) {
    root.userData.colliders = root.userData.colliders || [];
    for (let i = 0; i < count; i++) {
      let envG = null;
      if (typeof HKP.buildMailLetterMesh === 'function') envG = HKP.buildMailLetterMesh(i);
      if (!envG) {
        envG = new T.Group();
        const m = new T.Mesh(new T.BoxGeometry(0.148, 0.007, 0.098), new T.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.75 }));
        m.position.y = 0.0035;
        envG.add(m);
      }
      const lx = basePos.x + (i % 2 === 0 ? -0.014 : 0.016);
      const lz = basePos.z + (i - count * 0.5) * 0.008;
      const ry = (i - 1.5) * 0.16;
      const ly = basePos.y + 0.005 + i * 0.0095;
      envG.position.set(lx, ly, lz);
      envG.rotation.y = ry;
      if (parent) parent.add(envG);
      root.userData.colliders.push({
        id: `mail_letter_${i}`, kind: 'solid', shape: 'obb',
        center: [0, 0.004, 0], size: [0.148, 0.008, 0.098], node: envG,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Street landmarks enhancement (fireHydrant hollow cabinet + hollow postboxes)
  // ---------------------------------------------------------------------------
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

      // Interior C: Static authored fire extinguisher inside cabinet shelf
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
      const beaconLight = HKProps.createManagedSpotLight(0xff3422, isLit ? 1.55 : (tier === 2 ? 0.35 : 0), 3.4, Math.PI * 0.46, 0.90, 2.0);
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

      // Static overview: mount the authored extinguisher inside the cabinet shelf (no dynamic physics).
      detailG.add(extMesh);
      extMesh.position.set(0.125, extShelfY + 0.001, -0.005);
      if (Array.isArray(root.userData.colliders)) {
        root.userData.colliders.push({
          id: 'hydrant_extinguisher', kind: 'solid', shape: 'cylinder',
          p0: [0.125, extShelfY + 0.002, -0.005], p1: [0.125, extShelfY + 0.356, -0.005], radius: 0.058,
        });
      }

      // Ensure fireHydrant base sits strictly flush on y = 0.000 (00 §1.4)
      if (parts.base) {
        parts.base.updateMatrixWorld(true);
        const bbBase = new T.Box3().setFromObject(parts.base);
        if (!bbBase.isEmpty() && Math.abs(bbBase.min.y) > 0.003 && Math.abs(bbBase.min.y) < 0.08) {
          const dy = -bbBase.min.y;
          [parts.base, parts.post, parts.body, parts.detail].forEach((g) => { if (g) g.position.y += dy; });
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
        const redDouble = HKP.cloneToonMaterial(redMat);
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
      }
    }

    return res;
  }


  // ---------------------------------------------------------------------------
  // Bicycle / kidsBike static geometry collider polish
  // ---------------------------------------------------------------------------
function _enhanceBicycleStatic(r, opts) {
  opts = opts || {};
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

  // ---------------------------------------------------------------------------
  // Static comboScene composers (atomic_food_drink & containers_debris)
  // ---------------------------------------------------------------------------
  function _buildComboTable(root, x, seed, weathering, prefix, origBuildById) {
    const hasTables = (typeof HKP.listPacks === 'function') && HKP.listPacks().some((p) => p.id === 'interior_furnishings');
    if (hasTables && typeof origBuildById === 'function') {
      try {
        const res = origBuildById('interior_furnishings', 'tablesAndDesks', root, {
          variant: 'cafeTable', seed: seed || 101, weathering: weathering != null ? weathering : 0.25,
        });
        const tRoot = (res && res.root) ? res.root : res;
        if (tRoot && tRoot.isObject3D) {
          tRoot.position.x = x || 0;
          tRoot.updateMatrixWorld(true);
          if (typeof HKP.inheritSubAssetColliders === 'function' && tRoot.userData && Array.isArray(tRoot.userData.colliders)) {
            HKP.inheritSubAssetColliders(root, tRoot, { prefix: prefix || 'cafeTbl', packId: 'interior_furnishings', propId: 'tablesAndDesks', variant: 'cafeTable' });
          }
          return 0.736;
        }
      } catch (_e) {}
    }
    // Self-contained fallback table (keeps comboScene meaningful in single-pack isolation)
    const g = new T.Group();
    g.name = '__combo_table';
    g.position.x = x || 0;
    root.add(g);
    const topMat = (typeof HKP.makeWeatheredMat === 'function')
      ? HKP.makeWeatheredMat(0x9a7750, { seed: (seed || 101) + 3, weathering: weathering != null ? weathering : 0.3, style: 'wood' })
      : new T.MeshStandardMaterial({ color: 0x9a7750, roughness: 0.78 });
    const legMat = (typeof HKP.makeWeatheredMat === 'function')
      ? HKP.makeWeatheredMat(0x5f4632, { seed: (seed || 101) + 4, weathering: 0.35, style: 'wood' })
      : new T.MeshStandardMaterial({ color: 0x5f4632, roughness: 0.82 });
    const top = new T.Mesh(new T.BoxGeometry(0.95, 0.045, 0.72), topMat);
    top.position.y = 0.714; top.castShadow = true; top.receiveShadow = true; g.add(top);
    for (const sx of [-0.40, 0.40]) for (const sz of [-0.27, 0.27]) {
      const leg = new T.Mesh(new T.BoxGeometry(0.055, 0.69, 0.055), legMat);
      leg.position.set(sx, 0.345, sz); leg.castShadow = true; leg.receiveShadow = true; g.add(leg);
    }
    root.userData.colliders = root.userData.colliders || [];
    root.userData.colliders.push({ id: 'combo_table_top', kind: 'solid', shape: 'obb', box: [-0.475, 0.475, 0.692, 0.738, -0.36, 0.36], node: g });
    return 0.738;
  }

  function _mountComboChild(root, res, x, y, z, ry, prefix, packId, propId, variant, mergeInteract) {
    const child = (res && res.root) ? res.root : res;
    if (!child || !child.isObject3D) return null;
    child.position.set(x, y, z);
    if (ry) child.rotation.y = ry;
    child.userData.noMerge = true;
    child.updateMatrixWorld(true);
    // Ground every combo child's own visual bottom flush to target surface y (so wall-mounted
    // props like milkBox with negative bracket ears never drag sibling props off the ground!).
    try {
      const cb = new T.Box3().setFromObject(child);
      if (!cb.isEmpty() && Number.isFinite(cb.min.y)) {
        const rootBaseY = root.matrixWorld ? root.matrixWorld.elements[13] : (root.position ? root.position.y : 0);
        const desiredMinY = rootBaseY + y;
        const dy = desiredMinY - cb.min.y;
        if (Math.abs(dy) > 0.001 && Math.abs(dy) < 1.2) {
          child.position.y += dy;
          child.updateMatrixWorld(true);
        }
      }
    } catch (_e) {}
    if (typeof HKP.inheritSubAssetColliders === 'function') {
      HKP.inheritSubAssetColliders(root, child, {
        prefix, packId, propId, variant,
        mergeInteractables: !!mergeInteract,
        inheritInteractables: !!mergeInteract,
      });
    } else if (child.userData && Array.isArray(child.userData.colliders)) {
      root.userData.colliders = root.userData.colliders || [];
      for (const c of child.userData.colliders) root.userData.colliders.push(Object.assign({}, c, { node: c.node || child }));
    }
    return child;
  }

  function _finishComboRoot(root, propSource, seed, weathering, title) {
    if (typeof HKP.attachElectronicFX === 'function') {
      HKP.attachElectronicFX(root, {
        id: 'comboScene',
        label: title,
        initialState: 'idle',
        initialStatus: '静态展陈组合 · 点击任意部件可查看/开合',
        quickButtons: [],
        onInteract(ctx, api) {
          api.statusText = '静态展陈组合：全部部件均为 authored 静态碰撞体（点击门盖/瓶罐可触发对应互动）';
          if (window.AudioEngine && typeof window.AudioEngine.pickup === 'function') window.AudioEngine.pickup();
        },
      });
    }
    root.userData.hkPortable = false;
    return HKP.finalizeProp(root, { body: root }, propSource, seed, weathering);
  }

  function _composeOnTables(packId, propId, parent, opts, origBuildById, variants, tableCount, title) {
    const seed = opts.seed != null ? opts.seed : 101;
    const w = opts.weathering != null ? opts.weathering : 0.25;
    const root = HKP.createPropRoot(parent, opts, `prop_combo_${propId}`);
    root.userData.colliders = root.userData.colliders || [];
    let topY = 0.738;
    if (tableCount >= 2) {
      const offs = [-0.365, 0.365];
      for (let ti = 0; ti < offs.length; ti++) topY = _buildComboTable(root, offs[ti], seed + ti * 7, w, `cafeTbl_${ti}`, origBuildById);
    } else {
      topY = _buildComboTable(root, 0, seed, w, 'cafeTbl', origBuildById);
    }
    const n = variants.length;
    for (let i = 0; i < n; i++) {
      const varName = variants[i];
      let res = null;
      try {
        res = origBuildById(packId, propId, root, { variant: varName, seed: seed + i * 13, weathering: w * 0.7 });
      } catch (_e) { continue; }
      const cols = tableCount >= 2 ? 4 : Math.min(n, 3);
      const row = Math.floor(i / cols), colI = i % cols;
      const colCount = Math.min(cols, n - row * cols);
      const span = tableCount >= 2 ? 1.12 : 0.44;
      const x = colCount > 1 ? (-span * 0.5 + (colI / (colCount - 1)) * span) : 0;
      const z = row === 0 ? -0.12 : 0.13;
      _mountComboChild(root, res, x, topY, z, (colI - 1) * 0.22, `${propId}_${i}`, packId, propId, varName, true);
    }
    return _finishComboRoot(root, `${packId}/${propId}`, seed, w, title);
  }

  function _composeOnGround(packId, propId, parent, opts, origBuildById, variants, cols, spacing, title) {
    const seed = opts.seed != null ? opts.seed : 101;
    const w = opts.weathering != null ? opts.weathering : 0.25;
    const root = HKP.createPropRoot(parent, opts, `prop_combo_${propId}`);
    root.userData.colliders = root.userData.colliders || [];
    const n = variants.length;
    for (let i = 0; i < n; i++) {
      const varName = variants[i];
      let res = null;
      try {
        if (packId === 'containers_debris' && propId === 'debrisScatter' && varName === 'fireExtinguisher') {
          res = _buildDebrisFireExtinguisher(root, { seed: seed + i * 17, weathering: w });
        } else if (packId === 'containers_debris' && propId === 'debrisScatter' && varName === 'mailLetter') {
          res = _buildDebrisMailLetter(root, { seed: seed + i * 17, weathering: w });
        } else {
          res = origBuildById(packId, propId, root, { variant: varName, seed: seed + i * 17, weathering: w });
        }
      } catch (_e) { continue; }
      const row = Math.floor(i / cols), colI = i % cols;
      const x = (colI - (cols - 1) * 0.5) * spacing;
      const z = row === 0 ? -spacing * 0.42 : spacing * 0.42;
      _mountComboChild(root, res, x, 0, z, (i % 3 - 1) * 0.28, `${propId}_${i}`, packId, propId, varName, true);
    }
    return _finishComboRoot(root, `${packId}/${propId}`, seed, w, title);
  }

  function _tryComboScene(packId, propId, parent, opts, origBuildById) {
    if (!opts || opts.variant !== 'comboScene') return null;
    if (packId === 'atomic_food_drink') {
      if (propId === 'bottlesAndCans') return _composeOnTables(packId, propId, parent, opts, origBuildById, ['sakeBottle', 'ramuneBottle', 'sodaCan', 'coffeeCan', 'milkBottle'], 1, '昭和酒水饮料展陈组');
      if (propId === 'frozenTreats') return _composeOnTables(packId, propId, parent, opts, origBuildById, ['popsicle', 'iceCreamCup', 'iceCreamCone'], 1, '昭和冰菓甜品展陈组');
      if (propId === 'cafeDessertSet') return _composeOnTables(packId, propId, parent, opts, origBuildById, ['pudding', 'shortcake', 'toast', 'thermos'], 1, '喫茶甜品下午茶组');
      if (propId === 'produceItems') return _composeOnTables(packId, propId, parent, opts, origBuildById, ['mikan', 'cabbage', 'apple', 'daikon', 'watermelon', 'carrot', 'eggplant', 'kabocha'], 2, '昭和木桌蔬果生鲜展陈组');
    }
    if (packId === 'containers_debris') {
      if (propId === 'cratesAndBoxes') return _composeOnGround(packId, propId, parent, opts, origBuildById, ['woodCrate', 'beerCrate', 'cardboardBox', 'produceCrate', 'jerryCan', 'milkBox'], 3, 0.52, '箱筐仓储展陈组');
      if (propId === 'utilityBins') return _composeOnGround(packId, propId, parent, opts, origBuildById, ['trafficCone', 'streetBin', 'trashBin', 'hollowBucket', 'oilDrum', 'polyBin'], 3, 0.88, '街角垃圾桶与锥桶展陈组');
      if (propId === 'cellarStorageItems') return _composeOnGround(packId, propId, parent, opts, origBuildById, ['standingBarrel', 'horizontalBarrel', 'burlapSack'], 3, 0.56, '酒窖木桶与麻袋展陈组');
      if (propId === 'cleaningAndPaper') return _composeOnGround(packId, propId, parent, opts, origBuildById, ['soapNet', 'woodenMop', 'scrubBrush', 'newspaper', 'paperWad', 'cardboardPile'], 3, 0.52, '清扫工具与废纸展陈组');
      if (propId === 'debrisScatter') return _composeOnGround(packId, propId, parent, opts, origBuildById, ['bookStack', 'umbrella', 'pottedPlant', 'tire', 'fireExtinguisher', 'mailLetter'], 3, 0.52, '街角生活散件展陈组');
    }
    return null;
  }

  function _buildDebrisFireExtinguisher(parent, opts) {
    const seed = (opts && opts.seed) || 101;
    const w = (opts && opts.weathering != null) ? opts.weathering : 0.08;
    const root = HKP.createPropRoot(parent, opts, 'prop_debrisScatter_fireExtinguisher');
    const extG = buildFireExtinguisherMeshP2(w);
    root.add(extG);
    root.userData.colliders = root.userData.colliders || [];
    root.userData.colliders.push(
      { id: 'ext_body', kind: 'solid', shape: 'cylinder', p0: [0, 0, 0], p1: [0, 0.435, 0], radius: 0.058 },
      { id: 'ext_handle', kind: 'solid', shape: 'obb', node: extG, box: [-0.086, 0.102, 0.342, 0.412, -0.028, 0.028] }
    );
    root.userData.hkPortable = true;
    return HKP.finalizeProp(root, { main: extG }, 'containers_debris/debrisScatter', seed, w);
  }
  function _buildDebrisMailLetter(parent, opts) {
    const seed = (opts && opts.seed) || 101;
    const w = (opts && opts.weathering != null) ? opts.weathering : 0.08;
    const root = HKP.createPropRoot(parent, opts, 'prop_debrisScatter_mailLetter');
    const envG = buildMailLetterMeshP2(seed % 2);
    root.add(envG);
    root.userData.colliders = root.userData.colliders || [];
    root.userData.colliders.push({ id: 'letter_body', kind: 'solid', shape: 'obb', center: [0, 0.004, 0], size: [0.148, 0.008, 0.098] });
    root.userData.hkPortable = true;
    return HKP.finalizeProp(root, { main: envG }, 'containers_debris/debrisScatter', seed, w);
  }

  // ---------------------------------------------------------------------------
  // PACKS 07–12 static grounding / lights / interactable polish helpers
  // ---------------------------------------------------------------------------
  function _groundVisibleFlush(root, skip) {
    if (!root || skip || (root.userData && root.userData.allowSubGround)) return;
    const prevU = root.userData.update;
    let done = false;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevU === 'function') prevU(dt, t, ctx);
      if (!done) {
        done = true;
        root.updateMatrixWorld(true);
        const vb = new T.Box3();
        root.traverse((o) => {
          if (!o.isMesh || !o.visible) return;
          let vis = true;
          for (let p = o; p; p = p.parent) { if (!p.visible) { vis = false; break; } }
          if (!vis) return;
          vb.expandByObject(o);
        });
        if (!vb.isEmpty()) {
          const targetMinY = root.matrixWorld ? root.matrixWorld.elements[13] : (root.position ? root.position.y : 0);
          const dySnap = targetMinY - vb.min.y;
          if (Math.abs(dySnap) > 0.002) {
            root.position.y += dySnap;
            root.updateMatrixWorld(true);
          }
        }
      }
    };
  }

  function _attachPooledSpot(root, pos, tgt, colorHex, maxI, tier, getEnabledFn) {
    const sl = HKProps.createManagedSpotLight(colorHex, 0, 3.6, Math.PI * 0.42, 0.90, 1.5);
    sl.position.set(pos[0], pos[1], pos[2]);
    sl.castShadow = true;
    const tObj = new T.Object3D();
    tObj.position.set(tgt[0], tgt[1], tgt[2]);
    root.add(tObj);
    sl.target = tObj;
    root.add(sl);
    root.userData.__hkPoolLights = [];
    const prevU = root.userData.update;
    root.userData.update = function (dt, t, ctx) {
      if (typeof prevU === 'function') prevU(dt, t, ctx);
      const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
      const on = typeof getEnabledFn === 'function' ? !!getEnabledFn() : true;
      if (tier >= 3 || !on) {
        sl.intensity = 0;
      } else if (tier === 2) {
        const drop = (Math.sin((t || 0) * 0.9) > 0.93) ? 0.35 : 1.0;
        sl.intensity = maxI * Math.max(0, (nm - 0.15) / 0.85) * 0.72 * drop;
      } else {
        const flicker = 0.94 + 0.06 * Math.sin((t || 0) * 6.5);
        sl.intensity = maxI * Math.max(0, (nm - 0.15) / 0.85) * flicker;
      }
    };
    return sl;
  }

  function _shiftCollidersY(colliders, dy, root) {
    if (!Array.isArray(colliders) || Math.abs(dy) < 1e-6) return;
    for (const c of colliders) {
      if (!c) continue;
      // 绑定到子节点的碰撞体局部坐标以节点自身矩阵为准，节点随子组已整体平移，严禁二次偏移
      const nd = c.node || c.bindTo;
      if (nd && nd !== root) continue;
      if (Array.isArray(c.center) && c.center.length >= 2) c.center[1] += dy;
      if (Array.isArray(c.p0) && c.p0.length >= 2) c.p0[1] += dy;
      if (Array.isArray(c.p1) && c.p1.length >= 2) c.p1[1] += dy;
      if (Array.isArray(c.bottom) && c.bottom.length >= 2) c.bottom[1] += dy;
      if (Array.isArray(c.top) && c.top.length >= 2) c.top[1] += dy;
      if (Array.isArray(c.min) && c.min.length >= 2) c.min[1] += dy;
      if (Array.isArray(c.max) && c.max.length >= 2) c.max[1] += dy;
      if (Array.isArray(c.box) && c.box.length === 6) { c.box[2] += dy; c.box[3] += dy; }
    }
  }

  function _snapRootExact(root, opts) {
    if (!root) return;
    const targetY = (opts && typeof opts.y === 'number') ? opts.y : 0;
    const savedX = root.position.x;
    const savedZ = root.position.z;
    const savedRot = root.rotation.clone();
    const savedScale = root.scale.clone();
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.updateMatrixWorld(true);
    const box = new T.Box3();
    let hasMesh = false;
    root.traverse((o) => {
      if (o.isMesh && o.visible && o.geometry) {
        if (o.geometry.attributes && o.geometry.attributes.position) o.geometry.computeBoundingBox();
        box.expandByObject(o);
        hasMesh = true;
      }
    });
    if (hasMesh && isFinite(box.min.y)) {
      const dy = -box.min.y;
      if (Math.abs(dy) > 0.0005) {
        for (const ch of root.children) ch.position.y += dy;
        _shiftCollidersY(root.userData && root.userData.colliders, dy, root);
      }
    }
    root.position.set(savedX, targetY, savedZ);
    root.rotation.copy(savedRot);
    root.scale.copy(savedScale);
    root.updateMatrixWorld(true);
  }

  function _normalizeColliderAliases(root) {
    if (!root || !root.userData || !Array.isArray(root.userData.colliders)) return;
    root.userData.colliders.forEach((c) => {
      if (!c) return;
      if (!c.shape && Array.isArray(c.box) && c.box.length === 6) c.shape = 'obb';
      if (c.r !== undefined && c.radius === undefined) { c.radius = c.r; delete c.r; }
    });
  }

  function _applyPackStaticPolish(packId, propId, res, opts, variant, tier) {
    const root = res.root;
    if (packId === 'industrial_infra') {
      if (propId === 'concretePipes') {
        root.scale.setScalar(1.44);
        root.updateMatrixWorld(true);
        if (Array.isArray(root.userData.colliders)) {
          for (const c of root.userData.colliders) {
            if (!c.center) continue;
            if (c.center[1] < -0.20) {
              if (Math.abs(c.center[0]) < 0.08) { c.kind = 'climbable'; c.climbable = true; }
              else if (c.size) c.size = [c.size[0], c.size[1] * 0.35, c.size[2]];
            } else if (c.center[1] > 0.20 && Math.abs(c.center[0]) > 0.10 && c.size) {
              c.size = [c.size[0], c.size[1] * 0.35, c.size[2]];
            }
          }
        }
      }
      if (propId === 'concretePipes' && variant === 'pyramid3' && Array.isArray(root.userData.colliders)) {
        for (const c of root.userData.colliders) {
          if (c.id && (c.id.includes('_wall_1') || c.id.includes('_wall_2') || c.id.includes('_wall_3'))) c.climbable = true;
        }
      }
      if (propId === 'pipesAndValves') {
        const inter = root.userData.interactables || [];
        const doorIt = inter.find((x) => x.id === 'door');
        for (const it of inter) {
          it.requireDirectHit = true;
          if (it.id === 'mainSwitch' && doorIt) it.requireParentOpen = () => (doorIt.value || 0) > 0.35;
        }
        const ei = root.userData.electronicInteract;
        if (ei && (!ei.quickButtons || ei.quickButtons.length === 0)) {
          if (variant === 'breakerBox') ei.quickButtons = [{ label: '⚡ 主断路器合闸测试', tag: 'power' }];
          else if (variant === 'wallMeterBox') ei.quickButtons = [{ label: '🔧 敲击表箱 / 感应铝盘', tag: 'tap' }];
        }
      }
      if (propId === 'acOutdoorUnit') {
        const ei = root.userData.electronicInteract;
        if (ei && (!ei.quickButtons || ei.quickButtons.length === 0)) {
          ei.quickButtons = [{ label: '🌀 启停空调外机 / 拍打', tag: 'power' }];
        }
      }
      if (propId === 'wallUtilities' && !root.userData.electronicInteract) {
        if (variant === 'propaneTwin') {
          let valveOpen = false;
          let valveAnim = 0;
          root.userData.electronicInteract = {
            id: 'propaneTwin', label: '煤气钢瓶减压阀', title: '煤气钢瓶减压阀',
            clickCount: 0, statusText: '阀门关闭',
            quickButtons: [{ label: '🔧 开关顶部减压阀', tag: 'valve' }],
            trigger() {
              this.clickCount = (this.clickCount || 0) + 1;
              valveOpen = !valveOpen;
              this.statusText = valveOpen ? '减压阀已开启（顶部旋钮与双罐手轮已转动）' : '减压阀已安全关闭';
            },
            reset() { this.clickCount = 0; valveOpen = false; valveAnim = 0; this.statusText = '阀门关闭'; },
            onReset() { this.reset(); },
          };
          const prevLpgU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevLpgU === 'function') prevLpgU(dt, t, ctx);
            const cdt = Math.min(0.05, dt || 0.016);
            valveAnim += ((valveOpen ? 1 : 0) - valveAnim) * Math.min(1, cdt * 9.0);
            const knob = root.getObjectByName('lpg_reg_knob');
            if (knob) knob.rotation.y = valveAnim * 0.95;
            const wL = root.getObjectByName('lpg_wheel_L');
            const wR = root.getObjectByName('lpg_wheel_R');
            if (wL) wL.rotation.y = valveAnim * 2.4;
            if (wR) wR.rotation.y = -valveAnim * 2.4;
          };
        } else if (variant === 'rooftopVent') {
          let boost = 0;
          root.userData.electronicInteract = {
            id: 'rooftopVent', label: '屋顶涡轮排烟风帽', title: '屋顶涡轮排烟风帽',
            clickCount: 0, statusText: '随风自然旋转中',
            quickButtons: [{ label: '🌀 拨动涡轮风帽加速', tag: 'spin' }],
            trigger() { this.clickCount = (this.clickCount || 0) + 1; boost = 6.5; this.statusText = '涡轮风帽高速空转中…'; },
            reset() { this.clickCount = 0; boost = 0; this.statusText = '随风自然旋转中'; },
            onReset() { this.reset(); },
          };
          const prevU = root.userData.update;
          root.userData.update = function (dt, t, ctx) {
            if (typeof prevU === 'function') prevU(dt, t, ctx);
            const cdt = Math.min(0.05, dt || 0.016);
            if (boost > 0) boost = Math.max(0, boost - cdt * 2.2);
            const vent = root.getObjectByName('rv_turbine');
            if (vent && vent.rotation) vent.rotation.y += (1.2 + boost) * cdt;
          };
        } else if (variant === 'drainPipeSet') {
          let rainTest = false;
          root.userData.electronicInteract = {
            id: 'drainPipeSet', label: '外墙落水管', title: '外墙落水管',
            clickCount: 0, statusText: '干燥待机（雨天自动排水）',
            quickButtons: [{ label: '💧 试测落水管排水', tag: 'drain' }],
            trigger() {
              this.clickCount = (this.clickCount || 0) + 1;
              rainTest = !rainTest;
              this.statusText = rainTest ? '底弯头正在连续滴水排水…' : '已停止排水测试';
            },
            reset() { this.clickCount = 0; rainTest = false; this.statusText = '干燥待机（雨天自动排水）'; },
            onReset() { this.reset(); },
          };
        }
      }
      if (propId === 'utilityPole' && !root.userData.electronicInteract) {
        const initPoleStatus = tier >= 2 ? '绝缘瓷瓶老化（偶有轻微电流嗡鸣）' : '配电线路运行平稳';
        root.userData.electronicInteract = {
          id: 'utilityPole', label: '柱上变压器 / 接地检视', title: '柱上变压器 / 接地检视',
          clickCount: 0, statusText: initPoleStatus,
          quickButtons: [{ label: '⚡ 检视柱上变压器状态', tag: 'inspect' }],
          trigger() {
            this.clickCount = (this.clickCount || 0) + 1;
            this.statusText = tier >= 3 ? '⚡ 废土断电：引线垂落无电压' : (tier === 2 ? '⚡ 变压器发出间歇电流嗡鸣与微火花' : '⚡ 6.6kV 配电运行正常');
          },
          reset() { this.clickCount = 0; this.statusText = initPoleStatus; },
          onReset() { this.reset(); },
        };
      }
      if (propId === 'railAndWorkYard') {
        if (variant === 'toolBox') {
          const inter = root.userData.interactables || [];
          const lidIt = inter.find((x) => x.id === 'lid');
          if (lidIt) {
            lidIt.requireDirectHit = true;
            if (lidIt.node) {
              lidIt.node.userData = lidIt.node.userData || {};
              lidIt.node.userData.fpInteractable = lidIt;
            }
          }
        } else if (variant === 'woodSleeper' && Array.isArray(root.userData.colliders)) {
          for (const c of root.userData.colliders) c.climbable = true;
        }
      }
    } else if (packId === 'park_playground') {
      if (propId === 'parkSlide' && Array.isArray(root.userData.colliders)) {
        for (const c of root.userData.colliders) {
          if (!c) continue;
          if (c.kind === 'climbable') c.climbable = true;
          else if (!c.kind && (c.size || c.half || c.type === 'obb' || c.type === 'box')) c.climbable = true;
        }
      }
    } else if (packId === 'shrine_heritage') {
      if (propId === 'stoneLantern') {
        let lanternLit = tier <= 2;
        const ei = root.userData.electronicInteract;
        if (ei && typeof ei.trigger === 'function') {
          const origTrig = ei.trigger.bind(ei);
          ei.trigger = function (ctx) {
            if (tier <= 2) lanternLit = !lanternLit;
            return origTrig(ctx);
          };
        }
        _attachPooledSpot(root, [0, 1.30, 0], [0, 0.0, 0], 0xffcc77, 1.8, tier, () => lanternLit);
      }
    } else if (packId === 'station_campus') {
      if (propId === 'schoolClockTower') {
        const dialMats = [];
        root.traverse((o) => {
          if (o.isMesh && o.material && (o.name.toLowerCase().includes('dial') || o.name.toLowerCase().includes('face') || (o.position && o.position.y > 2.8 && o.geometry && o.geometry.type === 'CylinderGeometry'))) {
            const m = o.material;
            if (m && m.color && (m.color.r + m.color.g + m.color.b) > 1.8) {
              if (!m.emissive) m.emissive = new T.Color(0xffe8b8);
              else m.emissive.setHex(0xffe8b8);
              dialMats.push(m);
            }
          }
        });
        const prevU = root.userData.update;
        root.userData.update = function (dt, t, ctx) {
          if (typeof prevU === 'function') prevU(dt, t, ctx);
          const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
          const em = tier >= 3 ? 0 : Math.min(0.55, 0.52 * nm);
          for (const m of dialMats) m.emissiveIntensity = em;
        };
      }
      if (propId === 'stationGateAndTicket' && variant === 'ticketGate') {
        const flapCols = (root.userData.colliders || []).filter((c) => c.kind === 'door' || (c.id && String(c.id).startsWith('gate_flap_')));
        const prevU = root.userData.update;
        root.userData.update = function (dt, t, ctx) {
          if (typeof prevU === 'function') prevU(dt, t, ctx);
          const isOpen = (root.userData.__gateOpenRatio || 0) > 0.60;
          for (const fc of flapCols) fc.disabled = isOpen;
        };
      }
      if (propId === 'trainControlDesk') {
        const indMats = [];
        root.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) indMats.push(o.material); });
        const prevU = root.userData.update;
        root.userData.update = function (dt, t, ctx) {
          if (typeof prevU === 'function') prevU(dt, t, ctx);
          const nm = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? window.HKWeatherUniforms.uNightMix.value : 0;
          for (const m of indMats) {
            if (tier >= 3) m.emissiveIntensity = 0;
            else if (m.emissiveIntensity > 0.01) m.emissiveIntensity = Math.min(0.65, m.emissiveIntensity * (0.6 + 0.4 * nm));
          }
        };
      }
    } else if (packId === 'water_facilities') {
      if (propId === 'waterPumpWell') {
        root.traverse((o) => {
          if (o.userData && o.userData.interactTag && typeof o.userData.interactTag !== 'string') o.userData.interactTag = 'pump';
        });
      }
      if (propId === 'woodenRowboat' && Array.isArray(root.userData.colliders)) {
        for (const c of root.userData.colliders) if (c.size && c.size[1] <= 0.12) c.climbable = true;
      }
    } else if (packId === 'composite_assemblies') {
      if (propId === 'cellarBarrelStack' && Array.isArray(root.userData.colliders)) {
        for (const c of root.userData.colliders) if (c.size && c.size[1] <= 0.40) c.climbable = true;
      }
    }
    return res;
  }

  function _applyStaticPolish(packId, propId, res, opts, origBuildById) {
    if (!res || !res.root) return res;
    const root = res.root;
    const variant = (opts && opts.variant) || '';
    const tier = _getTier(root, res.weathering != null ? res.weathering : (opts && opts.weathering));

    if (packId === 'street_municipal') {
      _normalizeColliderAliases(root);
      if (propId === 'streetLandmarks') _enhanceStreetLandmarks(res, opts);
      if (propId === 'parkBench') {
        const reqMode = (opts && (opts.damageMode || opts.decayMode || opts.crashMode));
        const isOverturned = reqMode === 'overturned' || reqMode === 2;
        if (isOverturned && Array.isArray(root.userData.colliders)) {
          for (const c of root.userData.colliders) {
            if (c && c.id && String(c.id).indexOf('seat_slat_') === 0) { c.kind = 'solid'; c.climbable = false; }
          }
        }
      }
    } else if (packId === 'vehicles_mobility') {
      if (root.userData && Array.isArray(root.userData.interactables)) {
        for (const it of root.userData.interactables) {
          if (it && it.id === 'roll') { it.animDuration = 0.95; it.modeAOnly = true; }
        }
      }
      if (propId === 'handTruck' && (variant === 'wheelbarrow' || (root.name && root.name.includes('wheelbarrow')))) {
        const frameG = root.getObjectByName('ht_frame');
        if (frameG) {
          frameG.traverse((o) => {
            if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry') {
              if (Math.abs(o.position.x - (-0.20)) < 0.02 && Math.abs(o.position.y - 0.12) < 0.02 && Math.abs(o.position.z) < 0.02) {
                o.position.x = -0.291;
              }
            }
          });
        }
      } else if (propId === 'bicycle') {
        _enhanceBicycleStatic(root, opts);
      }
    } else if (packId === 'foliage_erosion') {
      if (propId === 'heroTrees' && !root.userData.__treeScaleCalibrated) {
        const sMul = variant === 'pine' ? 1.42 : variant === 'autumnMaple' ? 1.35 : 1.0;
        if (sMul !== 1.0) {
          root.scale.multiplyScalar(sMul);
          const cList = (res && Array.isArray(res.colliders)) ? res.colliders : root.userData.colliders;
          if (Array.isArray(cList)) {
            for (const c of cList) {
              if (!c) continue;
              if (typeof c.radius === 'number') c.radius = +(c.radius * sMul).toFixed(4);
              if (typeof c.r === 'number') c.r = +(c.r * sMul).toFixed(4);
            }
          }
          root.userData.__treeScaleCalibrated = sMul;
        }
      }
      root.userData.noKeyInteract = true;
      if (propId === 'heroTrees') {
        const el = root.userData && root.userData.electronic;
        if (el && (!Array.isArray(el.quickButtons) || el.quickButtons.length === 0)) {
          el.quickButtons = [{ label: variant === 'deadTree' ? '💨 阵风摇曳' : '🍃 摇晃落叶', tag: 'shake' }];
        }
      } else if (propId === 'riverbankProps') {
        const el = root.userData && root.userData.electronic;
        if (el && (!Array.isArray(el.quickButtons) || el.quickButtons.length === 0)) {
          el.quickButtons = [{ label: variant === 'wildRoseBush' ? '🌸 拂落花瓣' : '🌬 拨动摇曳', tag: 'sway' }];
        }
        const cols = root.userData && root.userData.colliders;
        if (!Array.isArray(cols) || cols.length === 0) {
          const savedPos = root.position.clone();
          const savedRot = root.rotation.clone();
          root.position.set(0, 0, 0);
          root.rotation.set(0, 0, 0);
          root.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(root);
          const sz = box.getSize(new T.Vector3());
          const ctr = box.getCenter(new T.Vector3());
          root.position.copy(savedPos);
          root.rotation.copy(savedRot);
          root.updateMatrixWorld(true);
          const baseR = Math.max(0.22, Math.min(sz.x, sz.z) * 0.34);
          const foliageR = Math.max(0.26, Math.min(sz.x, sz.z) * 0.42);
          const topY = Math.max(0.35, box.max.y * 0.86);
          root.userData.colliders = [
            { type: 'cylinder', label: '土丘根基', role: 'primary', center: [ctr.x, 0.08, ctr.z], radius: Number(baseR.toFixed(3)), height: 0.16 },
            { type: 'cylinder', label: variant === 'wildRoseBush' ? '蔷薇灌木冠丛' : '水岸芦荻丛', role: 'secondary', center: [ctr.x, Number((0.14 + (topY - 0.14) * 0.5).toFixed(3)), ctr.z], radius: Number(foliageR.toFixed(3)), height: Number(Math.max(0.22, topY - 0.14).toFixed(3)) },
          ];
        }
      }
    } else if (packId === 'industrial_infra' || packId === 'park_playground' || packId === 'shrine_heritage' ||
               packId === 'station_campus' || packId === 'water_facilities' || packId === 'composite_assemblies') {
      const isWallMount = (
        (propId === 'pipesAndValves' && variant === 'wallMeterBox') ||
        (propId === 'acOutdoorUnit' && variant === 'wallBracket') ||
        (propId === 'wallUtilities' && variant === 'drainPipeSet') ||
        (propId === 'paHornSpeaker' && variant === 'wallHorn')
      );
      _groundVisibleFlush(root, isWallMount);
      _applyPackStaticPolish(packId, propId, res, opts, variant, tier);
    }

    // PACK 01 / 02 grounding snaps (retained static audit fixes)
    if (propId === 'produceItems' || propId === 'cafeDessertSet' || propId === 'cleaningAndPaper' ||
        (propId === 'cratesAndBoxes' && variant === 'milkBox')) {
      _snapRootExact(root, opts);
    }
    return res;
  }

  // ---------------------------------------------------------------------------
  // Install runtimePost wrapper (idempotent): static comboScene composers +
  // fireExtinguisher/mailLetter builders + static polish.
  // ---------------------------------------------------------------------------
  if (typeof HKP.buildById === 'function' && !HKP.__hkStaticPolishWrapped) {
    HKP.__hkStaticPolishWrapped = true;
    const origBuildById = HKP.buildById;
    HKP.buildById = function hkStaticPolishBuildById(packId, propId, parent, opts = {}) {
      const variant = opts && opts.variant;
      let res = null;
      if (packId === 'containers_debris' && propId === 'debrisScatter' && variant === 'fireExtinguisher') {
        res = _buildDebrisFireExtinguisher(parent, opts);
      } else if (packId === 'containers_debris' && propId === 'debrisScatter' && variant === 'mailLetter') {
        res = _buildDebrisMailLetter(parent, opts);
      } else if (variant === 'comboScene') {
        res = _tryComboScene(packId, propId, parent, opts, origBuildById);
      }
      if (!res) res = origBuildById.call(this, packId, propId, parent, opts);
      return _applyStaticPolish(packId, propId, res, opts, origBuildById);
    };
  }
})();
