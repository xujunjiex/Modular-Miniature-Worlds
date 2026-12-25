/**
 * core/engine/shelter_map.js — Unified World Roof & Canopy Shelter Heightmap
 * =============================================================================
 * Phase 4 Pillar 4: Replaces hardcoded Zone 01/02/04 shelter AABBs with a
 * single 256x256 world-space heightmap baked once from real scene geometry
 * BEFORE batchStatic merges meshes away.
 *
 * Texel layout (RGBAFormat, UnsignedByteType, LinearFilter):
 *   R: highest solid overhead roof/slab/awning/bridge Y (>= 1.15m) encoded over
 *      [MIN_Y = -2.0, MAX_Y = 18.0] (0 = open sky, 1..255 = roof height)
 *   G: foliage canopy cover (0..255 -> 0..1) for partial under-tree shelter
 *   B: highest solid walkable/exposed surface Y (ground, road, pond, roof,
 *      footbridge) encoded over [-2.0, 18.0] for accurate raindrop splashes
 *   A: feather-soft roof coverage (separable 9-texel Gaussian blur of the binary
 *      roof mask, 0 = open sky, 255 = fully sheltered), mirrored by the
 *      lightweight standalone `uShelterSoftMap` DataTexture (R/G/B = coverage)
 */
(function () {
  if (typeof window === 'undefined' || window.HKShelterMap) return;

  const RES = 256;
  const MIN_Y = -2.0;
  const MAX_Y = 18.0;
  const SPAN_Y = MAX_Y - MIN_Y;
  const ROOF_MIN_Y = 1.15;
  const CANOPY_MIN_Y = 2.15;
  const MIN_ROOF_FOOTPRINT_AREA = 0.42;
  const MIN_ROOF_FOOTPRINT_SIDE = 0.34;
  // [Soft-edge] Roof coverage is blurred across XZ with a separable 9-texel-radius
  // Gaussian so wetness / planar reflections feather organically under eaves and bridges
  // instead of ending at a razor-sharp rectangular mask (~1.8m soft horizontal feather).
  const SOFT_BLUR_RADIUS = 9;

  let _ready = false;
  let _texture = null;
  let _data = null;
  let _softTexture = null;
  let _softData = null;
  let _bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20, spanX: 40, spanZ: 40 };
  let _stats = { roofCoverage: 0, canopyCoverage: 0, meshCount: 0, bakeMs: 0 };

  function _encodeY(y) {
    const t = Math.max(0.004, Math.min(1.0, (y - MIN_Y) / SPAN_Y));
    return Math.max(1, Math.min(255, Math.round(t * 255)));
  }

  function _decodeY(byteVal) {
    if (byteVal <= 0) return -Infinity;
    return MIN_Y + (byteVal / 255.0) * SPAN_Y;
  }

  function _isFoliageMesh(mesh, mat) {
    const paint = mat && mat.userData && mat.userData.__toonOpts && mat.userData.__toonOpts.paint;
    if (paint === 'canopy' || paint === 'leaf') return true;
    const nm = String(mesh.name || '').toLowerCase();
    if (/canopy|foliage|leaf|leaves|crown|树冠|枝叶|花簇|藤叶/.test(nm)) return true;
    return false;
  }

  function _isIgnoredMesh(mesh, mat) {
    if (!mesh || !mesh.isMesh || mesh.visible === false) return true;
    if (!mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return true;
    const ud = mesh.userData || {};
    if (ud.ignoreShelterMap || ud.isVolumetric || ud.isSkyBackdrop || ud.isWeatherFx) return true;
    const nm = String(mesh.name || '').toLowerCase();
    if (/horizon|sky|backdrop|halo|glow|beam|shaft|firefly|mist|fog|spark|rain|snow|splash|clickproxy|hitproxy/.test(nm)) return true;
    if (mat) {
      if (typeof THREE !== 'undefined' && mat.blending === THREE.AdditiveBlending) return true;
      const op = mat.opacity != null ? mat.opacity : 1.0;
      if (mat.transparent && op < 0.32) return true;
      if (mat.transparent && mat.depthWrite === false && op < 0.72) return true;
    }
    return false;
  }

  function _rasterizeTriangle(ax, ay, az, bx, by, bz, cx, cy, cz, minX, minZ, invSpanX, invSpanZ, roofGrid, surfGrid, writeRoof) {
    const u0 = (ax - minX) * invSpanX * (RES - 1);
    const v0 = (az - minZ) * invSpanZ * (RES - 1);
    const u1 = (bx - minX) * invSpanX * (RES - 1);
    const v1 = (bz - minZ) * invSpanZ * (RES - 1);
    const u2 = (cx - minX) * invSpanX * (RES - 1);
    const v2 = (cz - minZ) * invSpanZ * (RES - 1);

    const xMin = Math.max(0, Math.floor(Math.min(u0, u1, u2)));
    const xMax = Math.min(RES - 1, Math.ceil(Math.max(u0, u1, u2)));
    const zMin = Math.max(0, Math.floor(Math.min(v0, v1, v2)));
    const zMax = Math.min(RES - 1, Math.ceil(Math.max(v0, v1, v2)));
    if (xMin > xMax || zMin > zMax) return;

    const denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
    if (Math.abs(denom) < 1e-6) return;
    const invDenom = 1.0 / denom;

    for (let gz = zMin; gz <= zMax; gz++) {
      const pz = gz;
      const dv = pz - v2;
      for (let gx = xMin; gx <= xMax; gx++) {
        const px = gx;
        const du = px - u2;
        const w0 = ((v1 - v2) * du + (u2 - u1) * dv) * invDenom;
        if (w0 < -0.02) continue;
        const w1 = ((v2 - v0) * du + (u0 - u2) * dv) * invDenom;
        if (w1 < -0.02) continue;
        const w2 = 1.0 - w0 - w1;
        if (w2 < -0.02) continue;

        const y = w0 * ay + w1 * by + w2 * cy;
        const idx = gz * RES + gx;
        if (y > surfGrid[idx]) surfGrid[idx] = y;
        if (writeRoof && y >= ROOF_MIN_Y && y > roofGrid[idx]) {
          roofGrid[idx] = y;
        }
      }
    }
  }

  function _stampCanopyBox(box, minX, minZ, invSpanX, invSpanZ, canopyGrid) {
    const cx = (box.min.x + box.max.x) * 0.5;
    const cz = (box.min.z + box.max.z) * 0.5;
    const rx = Math.max(0.35, (box.max.x - box.min.x) * 0.5);
    const rz = Math.max(0.35, (box.max.z - box.min.z) * 0.5);

    const xMin = Math.max(0, Math.floor((box.min.x - minX) * invSpanX * (RES - 1)));
    const xMax = Math.min(RES - 1, Math.ceil((box.max.x - minX) * invSpanX * (RES - 1)));
    const zMin = Math.max(0, Math.floor((box.min.z - minZ) * invSpanZ * (RES - 1)));
    const zMax = Math.min(RES - 1, Math.ceil((box.max.z - minZ) * invSpanZ * (RES - 1)));

    const spanX = 1.0 / invSpanX;
    const spanZ = 1.0 / invSpanZ;
    for (let gz = zMin; gz <= zMax; gz++) {
      const wz = minZ + (gz / (RES - 1)) * spanZ;
      const dz = (wz - cz) / rz;
      const dz2 = dz * dz;
      if (dz2 >= 1.0) continue;
      for (let gx = xMin; gx <= xMax; gx++) {
        const wx = minX + (gx / (RES - 1)) * spanX;
        const dx = (wx - cx) / rx;
        const d2 = dx * dx + dz2;
        if (d2 >= 1.0) continue;
        const cov = 1.0 - d2;
        const idx = gz * RES + gx;
        const next = Math.min(1.0, canopyGrid[idx] + cov * 0.45);
        canopyGrid[idx] = next;
      }
    }
  }

  function bake(worldRoot) {
    const T = (typeof THREE !== 'undefined') ? THREE : (window.THREE || null);
    if (!T || !worldRoot) return false;
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

    worldRoot.updateMatrixWorld(true);

    // Pass 1: Collect candidate meshes & tight playable XZ bounds (exclude >65m horizon/sky shells)
    const solidMeshes = [];
    const canopyBoxes = [];
    const tmpBox = new T.Box3();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

    worldRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (_isIgnoredMesh(obj, mat)) return;

      tmpBox.setFromObject(obj);
      if (tmpBox.isEmpty() || !Number.isFinite(tmpBox.min.x)) return;
      const sx = tmpBox.max.x - tmpBox.min.x;
      const sy = tmpBox.max.y - tmpBox.min.y;
      const sz = tmpBox.max.z - tmpBox.min.z;
      if (sx > 65 || sz > 65 || sx < 0.02 || sz < 0.02) return;

      if (tmpBox.min.x < minX) minX = tmpBox.min.x;
      if (tmpBox.max.x > maxX) maxX = tmpBox.max.x;
      if (tmpBox.min.z < minZ) minZ = tmpBox.min.z;
      if (tmpBox.max.z > maxZ) maxZ = tmpBox.max.z;

      if (_isFoliageMesh(obj, mat)) {
        if (tmpBox.max.y >= CANOPY_MIN_Y && sx >= 0.45 && sz >= 0.45) {
          canopyBoxes.push(tmpBox.clone());
        }
        return;
      }

      // Skip ultra-thin vertical wires / poles from roof occlusion, still allow ground/slabs/roofs
      const areaXZ = sx * sz;
      const isPotentialRoof =
        tmpBox.max.y >= ROOF_MIN_Y &&
        areaXZ >= MIN_ROOF_FOOTPRINT_AREA &&
        Math.min(sx, sz) >= MIN_ROOF_FOOTPRINT_SIDE;
      const isPotentialSurface = areaXZ >= 0.16 && sy < 14.0;
      if (!isPotentialRoof && !isPotentialSurface) return;

      solidMeshes.push({ mesh: obj, isPotentialRoof });
    });

    if (!Number.isFinite(minX) || maxX <= minX || maxZ <= minZ) {
      return false;
    }

    // Pad bounds slightly so edges never clamp hard
    const pad = 1.5;
    minX -= pad; maxX += pad;
    minZ -= pad; maxZ += pad;
    const spanX = Math.max(4.0, maxX - minX);
    const spanZ = Math.max(4.0, maxZ - minZ);
    const invSpanX = 1.0 / spanX;
    const invSpanZ = 1.0 / spanZ;
    _bounds = { minX, maxX, minZ, maxZ, spanX, spanZ };

    const roofGrid = new Float32Array(RES * RES);
    const surfGrid = new Float32Array(RES * RES);
    const canopyGrid = new Float32Array(RES * RES);
    roofGrid.fill(-999);
    surfGrid.fill(-999);

    const va = new T.Vector3();
    const vb = new T.Vector3();
    const vc = new T.Vector3();
    const e1 = new T.Vector3();
    const e2 = new T.Vector3();
    const fn = new T.Vector3();

    // Pass 2: Rasterize horizontal / pitched solid triangles into roofGrid & surfGrid
    for (let mi = 0; mi < solidMeshes.length; mi++) {
      const entry = solidMeshes[mi];
      const mesh = entry.mesh;
      const geom = mesh.geometry;
      const pos = geom.attributes.position;
      const idxAttr = geom.index;
      const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(pos.count / 3);
      if (triCount <= 0) continue;

      const matWorld = mesh.matrixWorld;
      const stride = triCount > 600 ? Math.ceil(triCount / 400) : 1;

      for (let t = 0; t < triCount; t += stride) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

        va.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
        vb.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
        vc.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);

        e1.subVectors(vb, va);
        e2.subVectors(vc, va);
        fn.crossVectors(e1, e2);
        const len = fn.length();
        if (len < 1e-5) continue;
        // Accept horizontal slabs and pitched roofs up to ~58 degrees slope
        if (Math.abs(fn.y) / len < 0.52) continue;

        _rasterizeTriangle(
          va.x, va.y, va.z,
          vb.x, vb.y, vb.z,
          vc.x, vc.y, vc.z,
          minX, minZ, invSpanX, invSpanZ,
          roofGrid, surfGrid, entry.isPotentialRoof
        );
      }
    }

    // Pass 3: Stamp foliage canopy cover (G channel)
    for (let ci = 0; ci < canopyBoxes.length; ci++) {
      _stampCanopyBox(canopyBoxes[ci], minX, minZ, invSpanX, invSpanZ, canopyGrid);
    }

    // Pass 4: Separable XZ Gaussian blur (radius 9 texels) of the binary roof mask.
    //   - keeps the sharp `R` roof-height channel untouched for rain particle clipping
    //   - writes soft roof coverage into the free `A` channel (0..255)
    //   - mirrors it into a dedicated lightweight `uShelterSoftMap` RGBA DataTexture
    const softGrid = new Float32Array(RES * RES);
    const softTmp = new Float32Array(RES * RES);
    {
      const kR = SOFT_BLUR_RADIUS;
      const kW = new Float32Array(kR * 2 + 1);
      let wSum = 0;
      const sigma = Math.max(2.0, kR * 0.62);
      for (let o = -kR; o <= kR; o++) {
        const w = Math.exp(-(o * o) / (2 * sigma * sigma));
        kW[o + kR] = w;
        wSum += w;
      }
      for (let i = 0; i < kW.length; i++) kW[i] /= wSum;
      // Horizontal pass (X)
      for (let gz = 0; gz < RES; gz++) {
        const row = gz * RES;
        for (let gx = 0; gx < RES; gx++) {
          let acc = 0;
          for (let o = -kR; o <= kR; o++) {
            const sx = Math.max(0, Math.min(RES - 1, gx + o));
            acc += (roofGrid[row + sx] > -900 ? 1.0 : 0.0) * kW[o + kR];
          }
          softTmp[row + gx] = acc;
        }
      }
      // Vertical pass (Z)
      for (let gz = 0; gz < RES; gz++) {
        for (let gx = 0; gx < RES; gx++) {
          let acc = 0;
          for (let o = -kR; o <= kR; o++) {
            const sz = Math.max(0, Math.min(RES - 1, gz + o));
            acc += softTmp[sz * RES + gx] * kW[o + kR];
          }
          softGrid[gz * RES + gx] = acc;
        }
      }
    }

    // Pass 5: Pack RGBA8 DataTexture
    if (!_data) _data = new Uint8Array(RES * RES * 4);
    if (!_softData) _softData = new Uint8Array(RES * RES * 4);
    let roofHits = 0;
    let canopyHits = 0;
    for (let i = 0; i < RES * RES; i++) {
      const o = i * 4;
      const rY = roofGrid[i];
      const sY = surfGrid[i];
      const cV = canopyGrid[i];
      if (rY > -900) {
        _data[o] = _encodeY(rY);
        roofHits++;
      } else {
        _data[o] = 0;
      }
      const cByte = Math.max(0, Math.min(255, Math.round(cV * 255)));
      _data[o + 1] = cByte;
      if (cByte > 20) canopyHits++;
      _data[o + 2] = sY > -900 ? _encodeY(sY) : 0;
      // Soft roof coverage: A channel (0 = open sky, 255 = fully under roof)
      const softByte = Math.max(0, Math.min(255, Math.round(softGrid[i] * 255)));
      _data[o + 3] = softByte;
      // Dedicated lightweight soft map (R = coverage; G/B/A mirror the same coverage for safe sampling)
      _softData[o] = softByte;
      _softData[o + 1] = softByte;
      _softData[o + 2] = softByte;
      _softData[o + 3] = 255;
    }

    const T2 = T;
    if (!_texture) {
      _texture = new T2.DataTexture(_data, RES, RES, T2.RGBAFormat, T2.UnsignedByteType);
      _texture.minFilter = T2.LinearFilter;
      _texture.magFilter = T2.LinearFilter;
      _texture.wrapS = T2.ClampToEdgeWrapping;
      _texture.wrapT = T2.ClampToEdgeWrapping;
      _texture.generateMipmaps = false;
    }
    _texture.needsUpdate = true;
    if (!_softTexture) {
      _softTexture = new T2.DataTexture(_softData, RES, RES, T2.RGBAFormat, T2.UnsignedByteType);
      _softTexture.minFilter = T2.LinearFilter;
      _softTexture.magFilter = T2.LinearFilter;
      _softTexture.wrapS = T2.ClampToEdgeWrapping;
      _softTexture.wrapT = T2.ClampToEdgeWrapping;
      _softTexture.generateMipmaps = false;
    }
    _softTexture.needsUpdate = true;
    _ready = true;

    // Publish to globalWeatherUniforms so every paint_unified_v1 & weather shader reads it immediately
    const wu = window.HKWeatherUniforms;
    if (wu) {
      if (wu.uShelterMap) wu.uShelterMap.value = _texture;
      if (wu.uShelterSoftMap) wu.uShelterSoftMap.value = _softTexture;
      if (wu.uShelterBounds && wu.uShelterBounds.value) {
        wu.uShelterBounds.value.set(minX, minZ, invSpanX, invSpanZ);
      }
      if (wu.uHasShelterMap) wu.uHasShelterMap.value = 1.0;
      if (wu.uHasShelterSoftMap) wu.uHasShelterSoftMap.value = 1.0;
    }

    const dtMs = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
    _stats = {
      roofCoverage: +(roofHits / (RES * RES)).toFixed(3),
      canopyCoverage: +(canopyHits / (RES * RES)).toFixed(3),
      meshCount: solidMeshes.length,
      bakeMs: +dtMs.toFixed(1),
    };
    return true;
  }

  function _sampleTexel(x, z) {
    if (!_ready || !_data) return null;
    const u = (x - _bounds.minX) / _bounds.spanX;
    const v = (z - _bounds.minZ) / _bounds.spanZ;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const gx = Math.max(0, Math.min(RES - 1, Math.round(u * (RES - 1))));
    const gz = Math.max(0, Math.min(RES - 1, Math.round(v * (RES - 1))));
    const o = (gz * RES + gx) * 4;
    return o;
  }

  function sampleShelterY(x, z) {
    const o = _sampleTexel(x, z);
    if (o === null) return -Infinity;
    return _decodeY(_data[o]);
  }

  function sampleCanopy(x, z) {
    const o = _sampleTexel(x, z);
    if (o === null) return 0;
    return _data[o + 1] / 255.0;
  }

  function sampleSurfaceY(x, z) {
    const o = _sampleTexel(x, z);
    if (o === null) return -Infinity;
    return _decodeY(_data[o + 2]);
  }

  // Horizontal feather-soft roof coverage (0 = open sky, 1 = fully under roof).
  function sampleSoftRoof(x, z) {
    const o = _sampleTexel(x, z);
    if (o === null) return 0;
    return _data[o + 3] / 255.0;
  }

  window.HKShelterMap = {
    bake,
    isReady() { return _ready; },
    getTexture() { return _texture; },
    getSoftTexture() { return _softTexture; },
    getBounds() { return Object.assign({}, _bounds); },
    getStats() { return Object.assign({}, _stats); },
    sampleShelterY,
    sampleCanopy,
    sampleSurfaceY,
    sampleSoftRoof,
  };
})();
