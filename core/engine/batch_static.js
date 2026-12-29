// ---------------------------------------------------------------------------
// HKBatchProxy — logical asset root / render batch separation.
// Each merged static prop root keeps its original mesh list (hidden, geometries
// retained) so edit mode or runtime relocation can detach it from the merged
// batch without losing the zero-overhead draw-call batching for everything else.
// ---------------------------------------------------------------------------
(function initHKBatchProxy(global) {
  'use strict';
  const records = new Map(); // root Object3D -> record
  const byId = new Map();    // proxy id -> record
  const activeBatches = new Set();
  let nextId = 1;

  function _THREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }

  function _findLodChunk(mesh) {
    const list = (typeof window !== 'undefined' && Array.isArray(window.__HK_LOD_CHUNKS)) ? window.__HK_LOD_CHUNKS : null;
    if (!list || !mesh) return null;
    for (let i = 0; i < list.length; i++) {
      const rec = list[i];
      if (rec && rec.mesh === mesh) return rec;
    }
    return null;
  }

  function _dropLodChunk(chunk) {
    if (!chunk || typeof window === 'undefined' || !Array.isArray(window.__HK_LOD_CHUNKS)) return;
    const idx = window.__HK_LOD_CHUNKS.indexOf(chunk);
    if (idx >= 0) window.__HK_LOD_CHUNKS.splice(idx, 1);
    chunk.mesh = null;
  }

  function _restoreBatchForRebuild(batch) {
    const chunk = _findLodChunk(batch);
    if (!chunk) return null;
    if (chunk.origGeo && batch.geometry !== chunk.origGeo) {
      batch.geometry = chunk.origGeo;
    }
    const lod = (typeof window !== 'undefined') ? window.HKFiligreeLOD : null;
    if (lod && typeof lod.invalidate === 'function' && chunk.origGeo) lod.invalidate(chunk.origGeo);
    return chunk;
  }

  function _rebuildBatchExcluding(batch, excludeRoot) {
    if (!batch || !batch.geometry) return;
    const meta = batch.userData && batch.userData.__hkBatchProxy;
    if (!meta || meta.dead) return;
    const lodChunk = _restoreBatchForRebuild(batch);
    const oldRanges = Array.isArray(meta.ranges) ? meta.ranges : [];
    const keep = oldRanges.filter((r) => r && r.root !== excludeRoot);
    if (keep.length === oldRanges.length) return;
    const geo = batch.geometry;
    if (!keep.length) {
      if (batch.parent) batch.parent.remove(batch);
      try { geo.dispose(); } catch (err) { console.warn('[HKBatchProxy] dispose warning:', err); }
      activeBatches.delete(batch);
      meta.dead = true;
      meta.ranges = [];
      _dropLodChunk(lodChunk);
      return;
    }
    const T = _THREE();
    if (!T) return;
    let totalV = 0;
    let totalI = 0;
    for (let i = 0; i < keep.length; i++) {
      totalV += keep[i].vCount;
      if (geo.index) totalI += keep[i].iCount;
    }
    const newGeo = new T.BufferGeometry();
    const attrNames = Object.keys(geo.attributes);
    for (let a = 0; a < attrNames.length; a++) {
      const attr = geo.attributes[attrNames[a]];
      if (!attr || !attr.array) continue;
      const size = attr.itemSize;
      const Ctor = attr.array.constructor;
      const arr = new Ctor(totalV * size);
      let dst = 0;
      for (let i = 0; i < keep.length; i++) {
        const r = keep[i];
        const src = r.vStart * size;
        arr.set(attr.array.subarray(src, src + r.vCount * size), dst);
        dst += r.vCount * size;
      }
      newGeo.setAttribute(attrNames[a], new T.BufferAttribute(arr, size, !!attr.normalized));
    }
    const newRanges = [];
    if (geo.index) {
      const oldIdx = geo.index.array;
      const IndexCtor = totalV > 65535 ? Uint32Array : Uint16Array;
      const newIdx = new IndexCtor(totalI);
      let vDst = 0;
      let iDst = 0;
      for (let i = 0; i < keep.length; i++) {
        const r = keep[i];
        for (let j = 0; j < r.iCount; j++) {
          newIdx[iDst + j] = oldIdx[r.iStart + j] - r.vStart + vDst;
        }
        newRanges.push({ vStart: vDst, vCount: r.vCount, iStart: iDst, iCount: r.iCount, root: r.root });
        vDst += r.vCount;
        iDst += r.iCount;
      }
      newGeo.setIndex(new T.BufferAttribute(newIdx, 1));
    } else {
      let vDst = 0;
      for (let i = 0; i < keep.length; i++) {
        const r = keep[i];
        newRanges.push({ vStart: vDst, vCount: r.vCount, iStart: 0, iCount: 0, root: r.root });
        vDst += r.vCount;
      }
    }
    batch.geometry = newGeo;
    try { geo.dispose(); } catch (err) { console.warn('[HKBatchProxy] old geometry dispose warning:', err); }
    meta.ranges = newRanges;
    if (lodChunk) {
      lodChunk.origGeo = newGeo;
      lodChunk.origCastShadow = !!batch.castShadow;
      lodChunk.outerState = false;
      const TT = _THREE();
      if (TT && TT.Box3 && TT.Sphere) {
        try {
          if (typeof newGeo.computeBoundingBox === 'function' && !newGeo.boundingBox) newGeo.computeBoundingBox();
          if (typeof newGeo.computeBoundingSphere === 'function' && !newGeo.boundingSphere) newGeo.computeBoundingSphere();
          if (newGeo.boundingBox) {
            batch.updateMatrixWorld(true);
            lodChunk.boundBox = newGeo.boundingBox.clone().applyMatrix4(batch.matrixWorld);
          }
          if (newGeo.boundingSphere) {
            batch.updateMatrixWorld(true);
            lodChunk.boundSphere = newGeo.boundingSphere.clone().applyMatrix4(batch.matrixWorld);
          }
        } catch (err) { console.warn('[HKBatchProxy] LOD chunk rebind warning:', err); }
      }
    }
  }

  function registerProp(root, meshes, batch) {
    if (!root || !batch) return null;
    if (!root.userData) root.userData = {};
    let rec = records.get(root);
    if (!rec) {
      rec = {
        id: nextId++,
        root,
        propSource: root.userData.propSource || '',
        meshes: [],
        batches: new Set(),
        detached: false,
        bounds: null,
      };
      const T = _THREE();
      if (T && T.Box3) {
        try {
          const b = new T.Box3().setFromObject(root);
          if (isFinite(b.min.x) && isFinite(b.max.x)) {
            rec.bounds = { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
          }
        } catch (_e) {}
      }
      records.set(root, rec);
      byId.set(rec.id, rec);
      root.userData.__hkBatchProxyId = rec.id;
    }
    if (Array.isArray(meshes)) {
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        if (m && rec.meshes.indexOf(m) < 0) rec.meshes.push(m);
      }
    }
    rec.batches.add(batch);
    activeBatches.add(batch);
    return rec.id;
  }

  function getStats() {
    let detached = 0;
    records.forEach((r) => { if (r.detached) detached++; });
    return {
      trackedProps: records.size,
      detachedProps: detached,
      batchCount: activeBatches.size,
    };
  }

  function detachProp(rootOrId) {
    let rec = null;
    if (typeof rootOrId === 'number') rec = byId.get(rootOrId) || null;
    else if (rootOrId && rootOrId.userData && rootOrId.userData.__hkBatchProxyId != null) {
      rec = byId.get(rootOrId.userData.__hkBatchProxyId) || records.get(rootOrId) || null;
    } else if (rootOrId) {
      rec = records.get(rootOrId) || null;
    }
    if (!rec) return false;
    if (rec.detached) return true;
    rec.detached = true;
    for (let i = 0; i < rec.meshes.length; i++) {
      const m = rec.meshes[i];
      if (!m) continue;
      if (m.userData && m.userData.__hkOrigMaterial) {
        m.material = m.userData.__hkOrigMaterial;
        delete m.userData.__hkOrigMaterial;
      }
      m.visible = true;
    }
    const batches = Array.from(rec.batches);
    rec.batches.clear();
    for (let i = 0; i < batches.length; i++) {
      _rebuildBatchExcluding(batches[i], rec.root);
    }
    return true;
  }

  function getInteractiveEntries() {
    const out = [];
    records.forEach((rec) => {
      if (!rec || rec.detached || !rec.root || !rec.bounds || !rec.batches || !rec.batches.size) return;
      const ud = rec.root.userData;
      if (!ud) return;
      if (ud.electronic || ud.electronicInteract || ud.electronicFX ||
          (Array.isArray(ud.interactables) && ud.interactables.length > 0) ||
          (Array.isArray(ud.pickupables) && ud.pickupables.length > 0) ||
          ud.seatSpec || ud.containerSpec || ud.handsetTether) {
        out.push({ root: rec.root, bounds: rec.bounds, batches: Array.from(rec.batches) });
      }
    });
    return out;
  }

  const api = { getStats, detachProp, getInteractiveEntries };
  global.HKBatchProxy = api;
  global.HKRuntime = global.HKRuntime || {};
  global.HKRuntime.batchProxy = api;
  global.__HKBatchProxyInternal = { registerProp };
})(typeof window !== 'undefined' ? window : globalThis);

// ---------------------------------------------------------------------------
// HKFiligreeLOD — pixel-scale lazy triangle reducer (adapted from REF filigree.js).
// Never precomputes at boot: each threshold bin is built on first demand, sharing
// the original vertex BufferAttributes and only allocating a compact index.
// ---------------------------------------------------------------------------
(function installHKFiligreeLOD(global) {
  'use strict';
  const _cache = new WeakMap(); // origGeo -> Map(threshold -> reducedGeo | null)
  const _activeChunks = new WeakMap(); // origGeo -> Set(chunk currently using a reduced index)
  if (typeof global !== 'undefined' && !Array.isArray(global.__HK_LOD_CHUNKS)) global.__HK_LOD_CHUNKS = [];

  function _markChunkActive(orig, chunk, active) {
    if (!orig || !chunk) return;
    let set = _activeChunks.get(orig);
    if (active) {
      if (!set) { set = new Set(); _activeChunks.set(orig, set); }
      set.add(chunk);
    } else if (set) {
      set.delete(chunk);
    }
  }

  function _THREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }

  function _thresholdFor(meters) {
    const m = Number(meters);
    if (!(m >= 0.06)) return 0;
    if (m < 0.14) return 0.06;
    if (m < 0.32) return 0.14;
    if (m < 0.72) return 0.32;
    return 0.72;
  }

  function _reduce(geo, t) {
    const T = _THREE();
    if (!T || !T.BufferGeometry || !T.BufferAttribute) return null;
    const pos = geo.attributes.position.array;
    const ia = geo.index.array;
    const count = ia.length;
    const maxSpan = t * t * 8.41;
    const area = t * t * 0.644;
    const area2 = area * area;
    const pick = new ia.constructor(count);
    let used = 0;
    for (let j = 0; j < count; j += 3) {
      const a = ia[j] * 3, b = ia[j + 1] * 3, c = ia[j + 2] * 3;
      const x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2];
      const u = pos[c] - pos[a], v = pos[c + 1] - pos[a + 1], w = pos[c + 2] - pos[a + 2];
      const p = y * w - z * v, q = z * u - x * w, r = x * v - y * u;
      if (p * p + q * q + r * r < area2 &&
          x * x + y * y + z * z < maxSpan &&
          u * u + v * v + w * w < maxSpan &&
          (x - u) * (x - u) + (y - v) * (y - v) + (z - w) * (z - w) < maxSpan) continue;
      pick[used++] = ia[j];
      pick[used++] = ia[j + 1];
      pick[used++] = ia[j + 2];
    }
    if (used > count * 0.88) return null;
    const geoOut = new T.BufferGeometry();
    geoOut.name = geo.name;
    geoOut.userData = geo.userData;
    for (const key in geo.attributes) geoOut.setAttribute(key, geo.attributes[key]);
    geoOut.setIndex(new T.BufferAttribute(pick.slice(0, used), 1));
    geoOut.boundingBox = geo.boundingBox;
    geoOut.boundingSphere = geo.boundingSphere;
    return geoOut;
  }

  function simplifyMesh(chunk, metersThreshold) {
    if (!chunk || !chunk.mesh || chunk.tier !== 'macro') return false;
    const mesh = chunk.mesh;
    const orig = chunk.origGeo || mesh.geometry;
    if (!orig || !orig.index || !orig.index.array || !orig.attributes || !orig.attributes.position) return false;
    const posAttr = orig.attributes.position;
    if (posAttr.itemSize !== 3) return false;
    if (orig.groups && orig.groups.length) return false;
    if (!mesh.isMesh) return false;
    const t = _thresholdFor(metersThreshold);
    if (!t) {
      _markChunkActive(orig, chunk, false);
      if (mesh.geometry !== orig) mesh.geometry = orig;
      return false;
    }
    if (!orig.boundingBox && typeof orig.computeBoundingBox === 'function') orig.computeBoundingBox();
    if (!orig.boundingSphere && typeof orig.computeBoundingSphere === 'function') orig.computeBoundingSphere();
    let map = _cache.get(orig);
    if (!map) {
      map = new Map();
      _cache.set(orig, map);
    }
    if (!map.has(t)) map.set(t, _reduce(orig, t));
    const reduced = map.get(t);
    if (!reduced) {
      _markChunkActive(orig, chunk, false);
      if (mesh.geometry !== orig) mesh.geometry = orig;
      return false;
    }
    if (mesh.geometry !== reduced) mesh.geometry = reduced;
    _markChunkActive(orig, chunk, true);
    return true;
  }

  function restoreMesh(chunk) {
    if (!chunk || !chunk.mesh || !chunk.origGeo) return;
    _markChunkActive(chunk.origGeo, chunk, false);
    if (chunk.mesh.geometry !== chunk.origGeo) chunk.mesh.geometry = chunk.origGeo;
  }

  function invalidate(geo) {
    if (!geo) return;
    _cache.delete(geo);
    const active = _activeChunks.get(geo);
    if (active) {
      active.forEach((chunk) => {
        if (chunk && chunk.mesh && chunk.mesh.geometry !== geo) chunk.mesh.geometry = geo;
      });
      active.clear();
    }
    const list = global.__HK_LOD_CHUNKS;
    if (Array.isArray(list)) {
      for (let i = 0; i < list.length; i++) {
        const chunk = list[i];
        if (chunk && chunk.origGeo === geo && chunk.mesh && chunk.mesh.geometry !== geo) {
          chunk.mesh.geometry = geo;
        }
      }
    }
  }

  const api = { simplifyMesh, restoreMesh, invalidate, _thresholdFor };
  global.HKFiligreeLOD = api;
})(typeof window !== 'undefined' ? window : globalThis);

// Bake static meshes (including static non-interactive HKProps) into zero-clone indexed
// merged TypedArrays by material to keep boot fast (<150ms) and orbiting 60fps on the full model.
// Safe construction-time sibling merge for a single prop root:
// merges only leaf meshes that share the SAME material object under the same
// parent group. Every group/interactable/collider node is preserved, so
// hkPortable / interactive / buoyant props keep their authored hierarchy while
// cutting dozens of duplicate draw calls. Static props still get full global
// batching in batchStatic() afterwards.
const _hkBakedMatCache = new Map();
const _hkPropMovingRe = /pivot|hinge|door|lid|wheel|lever|fan|blade|needle|hand|shutter|drawer|flap|gate|arm|pendulum|swing|seat|rotor|spark|led|screen|bulb|glow|water|steam|handle|knob|switch|button|dial|coin|crank|pedal|bell|sign|lamp|light|neon/i;

function __hkIsDefaultCompile(mat) {
  if (!mat || !mat.onBeforeCompile) return true;
  if (typeof T !== 'undefined' && T.Material && T.Material.prototype && mat.onBeforeCompile === T.Material.prototype.onBeforeCompile) return true;
  const s = String(mat.onBeforeCompile);
  return s.length < 48 && s.indexOf('shader') < 0;
}

function __hkCanBakeVertexColor(mat) {
  if (!mat || mat.transparent || mat.alphaTest || mat.emissiveMap || mat.alphaMap) return false;
  const emI = Number(mat.emissiveIntensity) || 0;
  if (mat.emissive && emI > 0 && mat.emissive.getHex() !== 0) return false;
  if (mat.userData && mat.userData.noColorBake) return false;
  const pk = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
  // Shared vine/foliage wind shaders (all weather uniforms are global) can safely multiply
  // their tint into vertex colors just like plain toon materials. Alpha-tested leaves stay
  // un-baked so their atlas + alphaTest survive untouched.
  if (mat.isMeshToonMaterial && pk.startsWith('vine_wave_')) return true;
  if (mat.isMeshToonMaterial) {
    if (pk === 'paint_unified_v1' && mat.userData && mat.userData.__toonOpts) return true;
    return __hkIsDefaultCompile(mat);
  }
  if (mat.isMeshStandardMaterial || mat.isMeshPhongMaterial || mat.isMeshLambertMaterial || mat.isMeshBasicMaterial) {
    return __hkIsDefaultCompile(mat) || pk === '' || pk === 'hk_prop_pbr_v1';
  }
  return false;
}

function __hkMatDedupKey(mat) {
  if (!mat) return 'null';
  const pk = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
  const emI = Number(mat.emissiveIntensity) || 0;
  const emH = (mat.emissive && emI > 0) ? mat.emissive.getHex() : 0;
  const noSn = (mat.userData && mat.userData.noSnow) ? 1 : 0;
  const mapId = mat.map ? mat.map.uuid : '';
  if (__hkCanBakeVertexColor(mat)) {
    if (mat.isMeshToonMaterial && pk.startsWith('vine_wave_')) {
      // Preserve the exact custom shader variant + atlas + face culling + snow flags.
      return `vcol:toon:${pk}:${mapId}:${mat.side}:${noSn}`;
    }
    if (mat.isMeshToonMaterial && pk === 'paint_unified_v1' && mat.userData && mat.userData.__toonOpts) {
      const o = mat.userData.__toonOpts;
      return `vcol:toon:${mapId}|${o.paint}|${o.wind}|${o.side}|${o.noSnow ? 1 : 0}`;
    }
    const r = mat.roughness != null ? Math.round(Number(mat.roughness) * 100) : -1;
    const mt = mat.metalness != null ? Math.round(Number(mat.metalness) * 100) : -1;
    const sh = mat.shininess != null ? Math.round(Number(mat.shininess)) : -1;
    const ev = mat.envMapIntensity != null ? Math.round(Number(mat.envMapIntensity) * 100) : -1;
    const nmId = mat.normalMap ? mat.normalMap.uuid : '';
    const rmId = mat.roughnessMap ? mat.roughnessMap.uuid : '';
    const bmId = mat.bumpMap ? mat.bumpMap.uuid : '';
    const fs = mat.flatShading ? 1 : 0;
    return `vcol:${mat.type}:${pk}:${mapId}:${nmId}:${rmId}:${bmId}:${r}:${mt}:${sh}:${ev}:${mat.side}:${fs}:${noSn}`;
  }
  if ((mat.isMeshToonMaterial || mat.isMeshBasicMaterial || mat.isMeshStandardMaterial || mat.isMeshPhongMaterial || mat.isMeshLambertMaterial)
      && !mat.emissiveMap && !mat.alphaMap && !mat.transparent && !mat.alphaTest && emH === 0) {
    if (__hkIsDefaultCompile(mat) || pk === 'paint_unified_v1' || pk.startsWith('vine_wave_')) {
      const col = mat.color ? mat.color.getHex() : 0xffffff;
      const r = mat.roughness != null ? Math.round(Number(mat.roughness) * 100) : -1;
      const mt = mat.metalness != null ? Math.round(Number(mat.metalness) * 100) : -1;
      const nmId = mat.normalMap ? mat.normalMap.uuid : '';
      const rmId = mat.roughnessMap ? mat.roughnessMap.uuid : '';
      return `val:${mat.type}:${pk}:${mapId}:${nmId}:${rmId}:${col}:${r}:${mt}:${mat.side}:${mat.vertexColors ? 1 : 0}:${noSn}`;
    }
  }
  return mat.uuid;
}

function __hkResolveBakedMaterial(mat, dedupKey) {
  if (!mat || !__hkCanBakeVertexColor(mat)) return mat;
  const cacheKey = dedupKey || __hkMatDedupKey(mat);
  if (_hkBakedMatCache.has(cacheKey)) return _hkBakedMatCache.get(cacheKey);
  const pk = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
  let bakedMat = null;
  if (mat.isMeshToonMaterial && !mat.map && pk === 'paint_unified_v1' && mat.userData && mat.userData.__toonOpts && typeof toon === 'function') {
    const o = mat.userData.__toonOpts;
    bakedMat = toon(0xffffff, { paint: o.paint, wind: o.wind, vertices: true, side: o.side, noSnow: o.noSnow });
  } else {
    bakedMat = mat.clone();
    if (bakedMat.color && typeof bakedMat.color.setHex === 'function') bakedMat.color.setHex(0xffffff);
    bakedMat.vertexColors = true;
    bakedMat.userData = Object.assign({}, mat.userData || {}, { __hkSharedMat: true });
    if (typeof mat.onBeforeCompile === 'function') bakedMat.onBeforeCompile = mat.onBeforeCompile;
    if (typeof mat.customProgramCacheKey === 'function') bakedMat.customProgramCacheKey = mat.customProgramCacheKey;
    bakedMat.needsUpdate = true;
  }
  _hkBakedMatCache.set(cacheKey, bakedMat);
  return bakedMat;
}

function __hkBakeColorIntoGeometry(geo, mat) {
  if (!geo || !geo.attributes || !geo.attributes.position) return;
  const vc = geo.attributes.position.count;
  const mc = (mat && mat.color) ? mat.color : { r: 1, g: 1, b: 1 };
  const mr = mc.r, mg = mc.g, mb = mc.b;
  const cAttr = geo.attributes.color;
  const out = new Float32Array(vc * 3);
  if (cAttr && mat && mat.vertexColors) {
    for (let j = 0; j < vc; j++) {
      const o = j * 3;
      out[o] = cAttr.getX(j) * mr;
      out[o + 1] = cAttr.getY(j) * mg;
      out[o + 2] = cAttr.getZ(j) * mb;
    }
  } else {
    for (let j = 0; j < vc; j++) {
      const o = j * 3;
      out[o] = mr;
      out[o + 1] = mg;
      out[o + 2] = mb;
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(out, 3));
}

function __hkSafeMergeMeshes(items, getMatrixFn, doBake) {
  if (!items || items.length < 2 || typeof T === 'undefined') return null;
  let allIndexed = true;
  let anyUv = false;
  let anyCol = doBake;
  let colSize = doBake ? 3 : 0;
  for (let i = 0; i < items.length; i++) {
    const g = items[i].geometry;
    if (!g || !g.attributes || !g.attributes.position) return null;
    if (!g.index) allIndexed = false;
    if (g.attributes.uv) anyUv = true;
    if (!doBake && g.attributes.color) {
      anyCol = true;
      colSize = Math.max(colSize, g.attributes.color.itemSize || 3);
    }
  }
  const useIndex = allIndexed;
  let totalVerts = 0, totalIdx = 0;
  const srcGeos = [];
  for (let i = 0; i < items.length; i++) {
    const raw = items[i].geometry;
    const g = (!useIndex && raw.index) ? raw.toNonIndexed() : raw;
    srcGeos.push({ g, owned: g !== raw, item: items[i] });
    totalVerts += g.attributes.position.count;
    if (useIndex) totalIdx += g.index.count;
  }
  if (totalVerts === 0) {
    for (let i = 0; i < srcGeos.length; i++) if (srcGeos[i].owned) srcGeos[i].g.dispose();
    return null;
  }
  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  const outUv = anyUv ? new Float32Array(totalVerts * 2) : null;
  const outCol = anyCol ? new Float32Array(totalVerts * colSize) : null;
  const outIdx = useIndex ? (totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx)) : null;
  const nMat = new T.Matrix3();
  let vOff = 0, iOff = 0;
  for (let i = 0; i < srcGeos.length; i++) {
    const { g, item } = srcGeos[i];
    const mat4 = getMatrixFn(item);
    const m = mat4.elements;
    const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
    const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
    const pos = g.attributes.position;
    const vc = pos.count;
    for (let j = 0; j < vc; j++) {
      const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
      const o3 = (vOff + j) * 3;
      outPos[o3] = m0 * x + m4 * y + m8 * z + m12;
      outPos[o3 + 1] = m1 * x + m5 * y + m9 * z + m13;
      outPos[o3 + 2] = m2 * x + m6 * y + m10 * z + m14;
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal;
    nMat.getNormalMatrix(mat4);
    const nm = nMat.elements;
    for (let j = 0; j < vc; j++) {
      const nx = norm ? norm.getX(j) : 0, ny = norm ? norm.getY(j) : 1, nz = norm ? norm.getZ(j) : 0;
      const rx = nm[0] * nx + nm[3] * ny + nm[6] * nz;
      const ry = nm[1] * nx + nm[4] * ny + nm[7] * nz;
      const rz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
      const invL = 1 / (Math.hypot(rx, ry, rz) || 1);
      const o3 = (vOff + j) * 3;
      outNorm[o3] = rx * invL; outNorm[o3 + 1] = ry * invL; outNorm[o3 + 2] = rz * invL;
    }
    if (outUv && g.attributes.uv) {
      const uv = g.attributes.uv;
      for (let j = 0; j < vc; j++) {
        const o2 = (vOff + j) * 2;
        outUv[o2] = uv.getX(j); outUv[o2 + 1] = uv.getY(j);
      }
    }
    if (outCol) {
      const cAttr = g.attributes.color;
      if (doBake) {
        const mc = (item.material && item.material.color) ? item.material.color : { r: 1, g: 1, b: 1 };
        const mr = mc.r, mg = mc.g, mb = mc.b;
        if (cAttr && item.material && item.material.vertexColors) {
          for (let j = 0; j < vc; j++) {
            const oc = (vOff + j) * 3;
            outCol[oc] = cAttr.getX(j) * mr; outCol[oc + 1] = cAttr.getY(j) * mg; outCol[oc + 2] = cAttr.getZ(j) * mb;
          }
        } else {
          for (let j = 0; j < vc; j++) {
            const oc = (vOff + j) * 3;
            outCol[oc] = mr; outCol[oc + 1] = mg; outCol[oc + 2] = mb;
          }
        }
      } else if (cAttr) {
        for (let j = 0; j < vc; j++) {
          const oc = (vOff + j) * colSize;
          outCol[oc] = cAttr.getX(j); outCol[oc + 1] = cAttr.getY(j); outCol[oc + 2] = cAttr.getZ(j);
          if (colSize === 4) outCol[oc + 3] = cAttr.itemSize >= 4 ? cAttr.getW(j) : 1;
        }
      } else {
        for (let j = 0; j < vc; j++) {
          const oc = (vOff + j) * colSize;
          outCol[oc] = 1; outCol[oc + 1] = 1; outCol[oc + 2] = 1;
          if (colSize === 4) outCol[oc + 3] = 1;
        }
      }
    }
    if (outIdx) {
      const ia = g.index.array;
      for (let j = 0; j < ia.length; j++) outIdx[iOff + j] = ia[j] + vOff;
      iOff += ia.length;
    }
    vOff += vc;
    if (srcGeos[i].owned) g.dispose();
  }
  const merged = new T.BufferGeometry();
  merged.setAttribute('position', new T.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new T.BufferAttribute(outNorm, 3));
  if (outUv) merged.setAttribute('uv', new T.BufferAttribute(outUv, 2));
  if (outCol) merged.setAttribute('color', new T.BufferAttribute(outCol, colSize));
  if (outIdx) merged.setIndex(new T.BufferAttribute(outIdx, 1));
  return merged;
}

// [Factory Merge Engine v2] Shared guard discovery for both construction-time sibling
// merging and global static-shell batching of interactive props. Every node that is
// referenced as an interactable/pickup/electronic/collider/dynamic/contract anchor is
// kept 100% intact (together with its descendants).
function __hkCollectPropGuardInfo(root, opts) {
  const skipStaticColliderGuards = Boolean(opts && opts.skipStaticColliderGuards);
  const ud = (root && root.userData) || {};
  const animatedRoot = (typeof ud.update === 'function' || typeof ud.__streetTick === 'function' ||
    typeof ud.__tabletopExtraTick === 'function' || !!ud.electronic || !!ud.electronicInteract);
  // [Rule 100] Closure-driven assets stay conservative unless the builder explicitly
  // registered every closure-animated node (__hkDynamicParts) and opted in.
  const hasCustomUpdate = (typeof ud.update === 'function' || typeof ud.__streetTick === 'function' ||
    typeof ud.__tabletopExtraTick === 'function');
  const isPhysicsAsset = !!(ud.__swingPhysics || ud.__vehiclePhysics || ud.__movableRigid ||
    ud.__tabletopPhysics || ud.__containerPhysics);
  // If root itself carries noBatch/dynamic/hkBuoyancy (e.g. setBuoyancy bulk-stamped children so batchStatic
  // doesn't weld the crate to terrain), children inheriting those flags are still static relative to root!
  const rootBulkNoBatch = !!(ud.noBatch || ud.hkBuoyancy);
  const rootBulkDynamic = !!(ud.dynamic || ud.hkBuoyancy);

  const guardMeshes = new Set();
  const guardRoots = new Set();
  const addGuardRoot = (n) => {
    if (!n || !n.isObject3D || n === root) return;
    // Only descendants of this prop are meaningful guard contexts (metadata may reference shared scene nodes).
    let cur = n.parent, inTree = false;
    while (cur) { if (cur === root) { inTree = true; break; } cur = cur.parent; }
    if (inTree) guardRoots.add(n);
  };
  if (Array.isArray(ud.interactables)) {
    for (let i = 0; i < ud.interactables.length; i++) {
      const it = ud.interactables[i];
      if (!it) continue;
      addGuardRoot(it.node); addGuardRoot(it.pivot); addGuardRoot(it.mesh); addGuardRoot(it.target);
    }
  }
  if (Array.isArray(ud.pickupables)) {
    for (let i = 0; i < ud.pickupables.length; i++) {
      const it = ud.pickupables[i];
      if (!it) continue;
      addGuardRoot(it.node); addGuardRoot(it.pivot); addGuardRoot(it.mesh); addGuardRoot(it.target);
    }
  }
  const _elec = ud.electronic || ud.electronicInteract || ud.electronicFX || null;
  if (_elec && Array.isArray(_elec.animatedNodes)) {
    for (let i = 0; i < _elec.animatedNodes.length; i++) addGuardRoot(_elec.animatedNodes[i]);
  }
  if (!skipStaticColliderGuards && Array.isArray(ud.colliders)) {
    for (let i = 0; i < ud.colliders.length; i++) {
      const c = ud.colliders[i];
      if (!c) continue;
      addGuardRoot(c.node); addGuardRoot(c.bindTo);
    }
  }
  // [Factory Merge Engine v2] Explicit closure-animated node registry.
  const _collectGuardRefs = (value, seen, depth) => {
    if (!value || depth > 10) return;
    if (value.isObject3D) { addGuardRoot(value); return; }
    if (typeof value !== 'object') return;
    if (typeof window !== 'undefined' && value === window) return;
    if (typeof value.nodeType === 'number' || value.isTexture || value.isBufferGeometry) return;
    if (seen.has(value) || seen.size > 4096) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) _collectGuardRefs(value[i], seen, depth + 1);
      return;
    }
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (key === 'parent' || key === 'root') continue;
      _collectGuardRefs(value[key], seen, depth + 1);
    }
  };
  if (Array.isArray(ud.__hkDynamicParts)) {
    for (let i = 0; i < ud.__hkDynamicParts.length; i++) _collectGuardRefs(ud.__hkDynamicParts[i], new Set(), 0);
  }
  root.traverse((o) => {
    if (o && o !== root && o.userData && (
      o.userData.__hkDynamicPart === true ||
      o.userData.clickTarget ||
      (!o.isMesh && o.userData.interactTag)
    )) {
      addGuardRoot(o);
    }
  });
  // Protect contract-referenced interactive/tether/detachable/anchor nodes.
  // For immovable roots being globally shell-batched, static anchor-only specs (seatSpec,
  // containerSpec, wireAnchors) keep their Group transforms intact in the scene graph without
  // blocking static casing meshes underneath them.
  const _contractKeys = skipStaticColliderGuards
    ? ['detachables', 'handsetTether', 'climbableLadder', 'clickTarget', 'clickTargets']
    : ['detachables', 'handsetTether', 'climbableLadder', 'wireAnchors', 'containerSpec', 'seatSpec', 'clickTarget', 'clickTargets'];
  for (const key of _contractKeys) {
    if (ud[key]) _collectGuardRefs(ud[key], new Set(), 0);
  }
  // Physics metadata often lives below a movable pivot; protect every referenced Object3D.
  const _swing = ud.__swingPhysics;
  if (_swing) {
    for (const key of ['pendulums', 'chains', 'seats']) {
      if (_swing[key] !== undefined) _collectGuardRefs(_swing[key], new Set(), 0);
    }
  }
  const _veh = ud.__vehiclePhysics;
  if (_veh) {
    for (const key of ['wheels', 'frontWheel', 'rearWheel', 'handlebar', 'steer', 'pedals', 'crank',
      'doors', 'hood', 'trunk', 'lights', 'animatedNodes']) {
      if (_veh[key] !== undefined) _collectGuardRefs(_veh[key], new Set(), 0);
    }
  }
  for (const key of ['__movableRigid', '__tabletopPhysics']) {
    if (ud[key]) _collectGuardRefs(ud[key], new Set(), 0);
  }
  if (guardRoots.size) {
    guardRoots.forEach((gr) => {
      gr.traverse((o) => { if (o && o.isMesh) guardMeshes.add(o); });
    });
  }
  return { guardRoots, guardMeshes, animatedRoot, hasCustomUpdate, isPhysicsAsset, rootBulkNoBatch, rootBulkDynamic };
}

function __hkMergePropStaticSiblings(root) {
  if (!root || !root.isObject3D || typeof T === 'undefined' || !T.Mesh || !T.BufferGeometry) return 0;
  const ud = root.userData || {};
  root.updateMatrixWorld(true);
  const _guardInfo = __hkCollectPropGuardInfo(root);
  const guardMeshes = _guardInfo.guardMeshes;
  const guardRoots = _guardInfo.guardRoots;
  const animatedRoot = _guardInfo.animatedRoot;
  const hasCustomUpdate = _guardInfo.hasCustomUpdate;
  const isPhysicsAsset = _guardInfo.isPhysicsAsset;
  const rootBulkNoBatch = _guardInfo.rootBulkNoBatch;
  const rootBulkDynamic = _guardInfo.rootBulkDynamic;

  const _onlyOutlineChildren = (mesh) => {
    if (!mesh.children.length) return true;
    for (let i = 0; i < mesh.children.length; i++) {
      const c = mesh.children[i];
      if (!c || !c.isLine || c.children.length) return false;
    }
    return true;
  };
  const _hasUnsupportedGeoAttrs = (g) => {
    if (!g || !g.attributes) return true;
    const keys = Object.keys(g.attributes);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') return true;
    }
    return false;
  };
  const _normInteractTag = (raw) => {
    if (!raw) return '';
    if (typeof raw === 'string') return 'S:' + raw;
    try { return 'O:' + JSON.stringify(raw); } catch (_e) { return null; }
  };
  const _mergeKey = (mesh) => {
    const g = mesh.geometry;
    if (!g || !g.attributes || !g.attributes.position) return null;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return null;
    if (mesh.isSkinnedMesh || mesh.isInstancedMesh || !_onlyOutlineChildren(mesh)) return null;
    if (Array.isArray(mesh.material) || !mesh.material || !mesh.material.isMaterial) return null;
    const mud = mesh.userData || {};
    if (mud.clickTarget) return null;
    const tagKey = _normInteractTag(mud.interactTag);
    if (tagKey === null) return null;
    if ((mud.noBatch && !rootBulkNoBatch) || (mud.dynamic && !rootBulkDynamic)) return null;
    if (animatedRoot && mesh.name && _hkPropMovingRe.test(mesh.name)) return null;
    const emI = Number(mesh.material.emissiveIntensity) || 0;
    if (mesh.material.emissive && emI > 0 && mesh.material.emissive.getHex() !== 0) return null;
    // Mirrored (negative determinant) meshes must keep their authored transform
    // so triangle winding / face culling is never inverted by geometry baking.
    if (mesh.matrixWorld && mesh.matrixWorld.determinant() <= 0) return null;
    if (_hasUnsupportedGeoAttrs(g)) return null;
    const mk = __hkMatDedupKey(mesh.material);
    return `${mk}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder || 0}|IT:${tagKey}`;
  };
  let removed = 0;
  // [Factory Merge Engine v2] Cross-group guarded flatten.
  // Safe when there is no custom closure update, or when the builder opted in after registering
  // every closure-animated node in __hkDynamicParts. Legacy keepHierarchy asset ids no longer
  // opt out wholesale: only their explicit guard nodes stay intact.
  const allowGuardedFlatten = !hasCustomUpdate || ud.__hkAllowGuardedFlatten === true;
  if (allowGuardedFlatten) {
    root.updateMatrixWorld(true);
    const contexts = [root];
    guardRoots.forEach((g) => { if (g && g.parent) contexts.push(g); });
    const bucketCtx = new Map();
    const getCtxData = (ctx) => {
      let d = bucketCtx.get(ctx);
      if (!d) { d = { opaque: new Map(), trans: new Map() }; bucketCtx.set(ctx, d); }
      return d;
    };
    const eligibleInfo = (mesh) => {
      if (!mesh || !mesh.isMesh || mesh === root) return null;
      const mat = mesh.material;
      if (!mat || Array.isArray(mat) || !mat.isMaterial) return null;
      if (mesh.isSkinnedMesh || mesh.isInstancedMesh) return null;
      if (!_onlyOutlineChildren(mesh)) return null;
      // Never reparent a guarded outline child through a merged parent mesh.
      if (mesh.children && mesh.children.length) {
        for (let ci = 0; ci < mesh.children.length; ci++) {
          if (guardRoots.has(mesh.children[ci])) return null;
        }
      }
      const mud = mesh.userData || {};
      if (mud.clickTarget) return null;
      const tagKey = _normInteractTag(mud.interactTag);
      if (tagKey === null) return null;
      if ((mud.noBatch && !rootBulkNoBatch) || (mud.dynamic && !rootBulkDynamic)) return null;
      if ((animatedRoot || isPhysicsAsset) && mesh.name && _hkPropMovingRe.test(mesh.name)) return null;
      if (mesh.matrixWorld && mesh.matrixWorld.determinant() <= 0) return null;
      const g = mesh.geometry;
      if (!g || !g.attributes || !g.attributes.position) return null;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) return null;
      if (_hasUnsupportedGeoAttrs(g)) return null;
      if (mat.blending === T.AdditiveBlending) return null;
      if (mat.transparent === true) {
        // Static translucent islands (windows / glass / decals): merge only identical render state.
        // Emissive glass/bulbs and additive glows stay untouched so animated effects keep their own mesh.
        if (mat.emissive && mat.emissive.getHex() !== 0) return null;
        const key = `T|${mat.uuid}|${mesh.renderOrder || 0}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mat.depthWrite ? 1 : 0}|${mat.side}|IT:${tagKey}`;
        return { trans: true, key };
      }
      if (mat.depthWrite === false) return null;
      const emI = Number(mat.emissiveIntensity) || 0;
      if (mat.emissive && emI > 0 && mat.emissive.getHex() !== 0) {
        // Non-guarded emissive sub-meshes sharing the exact same material instance
        // (e.g. bioMushrooms caps/stems) can merge safely while keeping mat intact for pulsing.
        const emKey = `E|${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder || 0}|IT:${tagKey}`;
        return { trans: false, key: emKey };
      }
      const key = _mergeKey(mesh);
      if (!key) return null;
      return { trans: false, key: 'O|' + key };
    };
    const walkStatic = (node, ctx) => {
      if (!node || node.visible === false) return;
      if (node !== root && guardRoots.has(node)) ctx = node;
      const nud = node.userData || {};
      if (node !== ctx && (nud.clickTarget || (nud.noBatch && !rootBulkNoBatch) || (nud.dynamic && !rootBulkDynamic))) return;
      if (node.isMesh && node !== root && node !== ctx) {
        const info = eligibleInfo(node);
        if (info) {
          const data = getCtxData(ctx);
          const map = info.trans ? data.trans : data.opaque;
          if (!map.has(info.key)) map.set(info.key, []);
          map.get(info.key).push(node);
          return;
        }
      }
      const ch = node.children;
      for (let i = 0; i < ch.length; i++) walkStatic(ch[i], ctx);
    };
    walkStatic(root, root);

    for (const [ctx, data] of bucketCtx) {
      ctx.updateMatrixWorld(true);
      const invCtx = new T.Matrix4().copy(ctx.matrixWorld).invert();
      for (const map of [data.opaque, data.trans]) {
        map.forEach((items) => {
          if (items.length < 2) return;
          const first = items[0];
          const doBake = !first.material.transparent && __hkCanBakeVertexColor(first.material);
          const mergedGeo = __hkSafeMergeMeshes(items, (it) => {
            it.updateMatrixWorld(true);
            return new T.Matrix4().multiplyMatrices(invCtx, it.matrixWorld);
          }, doBake);
          if (!mergedGeo) return;
          // Detach outline lines (context-relative) only after the base merge succeeds.
          for (let i = 0; i < items.length; i++) {
            const m = items[i];
            if (!m.children.length) continue;
            const kids = m.children.slice();
            for (let k = 0; k < kids.length; k++) {
              const ln = kids[k];
              ln.updateMatrixWorld(true);
              const lm = new T.Matrix4().multiplyMatrices(invCtx, ln.matrixWorld);
              lm.decompose(ln.position, ln.quaternion, ln.scale);
              ctx.add(ln);
            }
          }
          const mergedMat = doBake ? __hkResolveBakedMaterial(first.material) : first.material;
          const mergedMesh = new T.Mesh(mergedGeo, mergedMat);
          mergedMesh.castShadow = first.castShadow;
          mergedMesh.receiveShadow = first.receiveShadow;
          mergedMesh.renderOrder = first.renderOrder || 0;
          mergedMesh.userData = Object.assign({}, first.userData || {});
          ctx.add(mergedMesh);
          for (let i = 0; i < items.length; i++) {
            if (items[i].parent) items[i].parent.remove(items[i]);
            removed++;
          }
        });
      }
    }
    // Merge outline line leaves per guard context (never across an animated guard boundary).
    for (let ci = 0; ci < contexts.length; ci++) {
      const ctx = contexts[ci];
      if (!ctx || !ctx.parent) continue;
      const linesToMerge = [];
      const rec = (node) => {
        if (!node || node.visible === false) return;
        if (node !== ctx && guardRoots.has(node)) return;
        if (node !== ctx && node.isLine && !node.isLineLoop && node.children.length === 0 &&
            !Array.isArray(node.material) && node.material &&
            node.geometry && node.geometry.attributes && node.geometry.attributes.position) {
          linesToMerge.push(node);
        }
        const ch = node.children;
        for (let i = 0; i < ch.length; i++) rec(ch[i]);
      };
      rec(ctx);
      if (linesToMerge.length < 2) continue;
      const lineBuckets = new Map();
      for (let i = 0; i < linesToMerge.length; i++) {
        const ln = linesToMerge[i];
        const g = ln.geometry;
        const key = `${ln.material.uuid}|${g.index ? 1 : 0}|${Object.keys(g.attributes).sort().join(',')}`;
        if (!lineBuckets.has(key)) lineBuckets.set(key, []);
        lineBuckets.get(key).push(ln);
      }
      ctx.updateMatrixWorld(true);
      const invCtx = new T.Matrix4().copy(ctx.matrixWorld).invert();
      lineBuckets.forEach((items) => {
        if (items.length < 2) return;
        const first = items[0];
        const cloned = [];
        for (let i = 0; i < items.length; i++) {
          try {
            items[i].updateMatrixWorld(true);
            const rel = new T.Matrix4().multiplyMatrices(invCtx, items[i].matrixWorld);
            const cg = items[i].geometry.clone();
            cg.applyMatrix4(rel);
            cloned.push(cg);
          } catch (_e) { cloned.length = 0; break; }
        }
        if (cloned.length !== items.length) { cloned.forEach((g) => g.dispose()); return; }
        let mergedGeo = null;
        try { if (typeof mergeGeometries === 'function') mergedGeo = mergeGeometries(cloned, false); } catch (_e) { mergedGeo = null; }
        cloned.forEach((g) => g.dispose());
        if (!mergedGeo) return;
        const mergedLine = first.isLineSegments ? new T.LineSegments(mergedGeo, first.material) : new T.Line(mergedGeo, first.material);
        mergedLine.userData = Object.assign({}, first.userData || {});
        ctx.add(mergedLine);
        for (let i = 0; i < items.length; i++) {
          if (items[i].parent) items[i].parent.remove(items[i]);
          removed++;
        }
      });
    }
    return removed;
  }

  const parents = [];
  root.traverse((o) => { if (o && o.children && o.children.length > 1) parents.push(o); });
  for (let pi = 0; pi < parents.length; pi++) {
    const parent = parents[pi];
    // Safe same-parent leaf merge: even inside a pivot group (e.g. fan_oscHead, stoolTilt, pendant_hangPivot),
    // merging static direct-child leaf meshes STILL parented to that exact pivot keeps animation 100% intact!
    const buckets = new Map();
    for (let i = 0; i < parent.children.length; i++) {
      const ch = parent.children[i];
      if (!ch || !ch.isMesh || !ch.visible) continue;
      if (guardRoots.has(ch)) continue;
      // skip translucent / additive / special materials (safe opaque merge only)
      if (!ch.material || Array.isArray(ch.material)) continue;
      if (ch.material.transparent || ch.material.blending === T.AdditiveBlending || ch.material.depthWrite === false) continue;
      const key = _mergeKey(ch);
      if (!key) continue;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(ch);
    }
    buckets.forEach((items) => {
      if (items.length < 2) return;
      const first = items[0];
      const doBake = __hkCanBakeVertexColor(first.material);
      for (let i = 0; i < items.length; i++) {
        items[i].updateMatrix();
        if (items[i].children.length) {
          const kids = items[i].children.slice();
          for (let k = 0; k < kids.length; k++) {
            const ln = kids[k];
            ln.updateMatrix();
            const lm = new T.Matrix4().multiplyMatrices(items[i].matrix, ln.matrix);
            lm.decompose(ln.position, ln.quaternion, ln.scale);
            parent.add(ln);
          }
        }
      }
      const mergedGeo = __hkSafeMergeMeshes(items, (it) => { it.updateMatrix(); return it.matrix; }, doBake);
      if (!mergedGeo) return;
      const mergedMat = doBake ? __hkResolveBakedMaterial(first.material) : first.material;
      const mergedMesh = new T.Mesh(mergedGeo, mergedMat);
      mergedMesh.castShadow = first.castShadow;
      mergedMesh.receiveShadow = first.receiveShadow;
      mergedMesh.renderOrder = first.renderOrder || 0;
      mergedMesh.userData = Object.assign({}, first.userData || {});
      mergedMesh.position.set(0, 0, 0);
      mergedMesh.quaternion.set(0, 0, 0, 1);
      mergedMesh.scale.set(1, 1, 1);
      parent.add(mergedMesh);
      for (let i = 0; i < items.length; i++) {
        if (items[i].parent) items[i].parent.remove(items[i]);
        removed++;
      }
    });
    // Merge detached / authored LineSegments of the same material under this parent.
    const lineBuckets = new Map();
    for (let i = 0; i < parent.children.length; i++) {
      const ch = parent.children[i];
      if (!ch || !ch.isLine || ch.isLineLoop || !ch.geometry || !ch.visible) continue;
      if (ch.children.length || Array.isArray(ch.material) || !ch.material) continue;
      if (guardMeshes.has(ch) || !ch.geometry.attributes || !ch.geometry.attributes.position) continue;
      const g = ch.geometry;
      const key = `${ch.material.uuid}|${g.index ? 1 : 0}|${Object.keys(g.attributes).sort().join(',')}`;
      if (!lineBuckets.has(key)) lineBuckets.set(key, []);
      lineBuckets.get(key).push(ch);
    }
    lineBuckets.forEach((items) => {
      if (items.length < 2) return;
      const first = items[0];
      const cloned = [];
      for (let i = 0; i < items.length; i++) {
        try {
          items[i].updateMatrix();
          const cg = items[i].geometry.clone();
          cg.applyMatrix4(items[i].matrix);
          cloned.push(cg);
        } catch (_e) { cloned.length = 0; break; }
      }
      if (cloned.length !== items.length) { cloned.forEach((g) => g.dispose()); return; }
      let mergedGeo = null;
      try {
        if (typeof mergeGeometries === 'function') mergedGeo = mergeGeometries(cloned, false);
      } catch (_e) { mergedGeo = null; }
      cloned.forEach((g) => g.dispose());
      if (!mergedGeo) return;
      const mergedLine = first.isLineSegments ? new T.LineSegments(mergedGeo, first.material) : new T.Line(mergedGeo, first.material);
      mergedLine.userData = Object.assign({}, first.userData || {});
      parent.add(mergedLine);
      for (let i = 0; i < items.length; i++) {
        if (items[i].parent) items[i].parent.remove(items[i]);
        removed++;
      }
    });
  }
  return removed;
}

// Conservative same-parent leaf-mesh merger for articulated hierarchies (e.g. wildlife critters).
// NEVER flattens across Group pivots — every wing/head/tail/leg/fin pivot stays 100% intact!
function __hkMergeSameParentLeaves(root, opts) {
  if (!root || !root.isObject3D || typeof T === 'undefined') return 0;
  const o = opts || {};
  const skipSet = new Set(Array.isArray(o.skipNodes) ? o.skipNodes : []);
  const parents = [];
  root.traverse((n) => { if (n && n.children && n.children.length > 1) parents.push(n); });
  let removed = 0;
  for (let pi = 0; pi < parents.length; pi++) {
    const parent = parents[pi];
    if (skipSet.has(parent)) continue;
    const buckets = new Map();
    for (let i = 0; i < parent.children.length; i++) {
      const ch = parent.children[i];
      if (!ch || !ch.isMesh || !ch.visible || ch.isSkinnedMesh || ch.isInstancedMesh) continue;
      if (ch.children.length > 0 || skipSet.has(ch)) continue;
      if (!ch.material || Array.isArray(ch.material)) continue;
      const m = ch.material;
      if (m.transparent || m.alphaTest || m.blending === T.AdditiveBlending || m.depthWrite === false) continue;
      const emI = Number(m.emissiveIntensity) || 0;
      if (m.emissive && emI > 0 && m.emissive.getHex() !== 0) continue;
      const mud = ch.userData || {};
      if (mud.clickTarget || mud.noBatch || mud.dynamic || mud.hitTarget) continue;
      if (ch.name && /wing|eye|pupil|lid|beak|tail|fin|leg|paw|ear|antenna|hit/i.test(ch.name)) continue;
      const g = ch.geometry;
      if (!g || !g.attributes || !g.attributes.position) continue;
      if (g.attributes.aSway || g.attributes.aPivot || g.attributes.aDrop) continue;
      ch.updateMatrix();
      if (ch.matrix.determinant() <= 0) continue;
      const mk = __hkMatDedupKey(m);
      const key = `${mk}|${ch.castShadow ? 1 : 0}|${ch.receiveShadow ? 1 : 0}|${ch.renderOrder || 0}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(ch);
    }
    buckets.forEach((items) => {
      if (items.length < 2) return;
      const first = items[0];
      const doBake = __hkCanBakeVertexColor(first.material);
      const mergedGeo = __hkSafeMergeMeshes(items, (it) => { it.updateMatrix(); return it.matrix; }, doBake);
      if (!mergedGeo) return;
      const mergedMat = doBake ? __hkResolveBakedMaterial(first.material) : first.material;
      const mergedMesh = new T.Mesh(mergedGeo, mergedMat);
      mergedMesh.castShadow = first.castShadow;
      mergedMesh.receiveShadow = first.receiveShadow;
      mergedMesh.renderOrder = first.renderOrder || 0;
      mergedMesh.name = 'wl_merged_leaf';
      parent.add(mergedMesh);
      for (let i = 0; i < items.length; i++) {
        if (items[i].parent) items[i].parent.remove(items[i]);
        removed++;
      }
    });
  }
  return removed;
}
if (typeof window !== 'undefined') window.__hkMergeSameParentLeaves = __hkMergeSameParentLeaves;

function batchStatic(roots) {
  const buckets = new Map();
  const localBuckets = new Map();
  const lineStripBuckets = new Map();
  // One shared invisible material for immutable collider carriers whose visible geometry
  // has already been baked into a static batch (keeps Object3D.visible true so collider /
  // wildlife spatial queries still find the node, while the renderer submits zero draw calls).
  let _hkBakedCarrierMat = null;
  const protectedSet = new Set();
  if (window.HKOverviewInteract && typeof window.HKOverviewInteract.getClickTargets === 'function') {
    const targets = window.HKOverviewInteract.getClickTargets();
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t) continue;
      if (t.object) protectedSet.add(t.object);
      if (t.mesh) protectedSet.add(t.mesh);
      if (Array.isArray(t.objects)) for (let j = 0; j < t.objects.length; j++) if (t.objects[j]) protectedSet.add(t.objects[j]);
      if (Array.isArray(t.meshes)) for (let j = 0; j < t.meshes.length; j++) if (t.meshes[j]) protectedSet.add(t.meshes[j]);
    }
  }
  // wallVinesAndIvy shares global HKWeatherUniforms and aData wind buffers (no closure state),
  // so its static meshes are batched like other passive foliage. heroTrees' visible trunk/canopy
  // shells are static in the world scene too (only its hidden falling-leaf pool animates), so
  // neither prop source is skipped any more.
  const _skipPropSources = new Set();
  const _passiveFoliageSources = new Set(['foliage_erosion/groundFlora', 'foliage_erosion/riverbankProps', 'foliage_erosion/landscapeRocks', 'foliage_erosion/heroTrees']);
  const _dynUsage = (typeof T !== 'undefined' && T.DynamicDrawUsage !== undefined) ? T.DynamicDrawUsage : 35048;
  // Every node referenced by a prop's authored colliders (incl. child-mesh bindings) is
  // protected from batching/pruning so collider vs. visual geometry never desyncs.
  const _colliderBoundNodes = new Set();
  const _noteColliderBindings = (ud) => {
    if (!ud || !Array.isArray(ud.colliders)) return;
    for (let i = 0; i < ud.colliders.length; i++) {
      const c = ud.colliders[i];
      if (!c) continue;
      if (c.node && c.node.isObject3D) _colliderBoundNodes.add(c.node);
      if (c.bindTo && c.bindTo.isObject3D) _colliderBoundNodes.add(c.bindTo);
    }
  };

  const _movingPartNameRe = /pivot|hinge|door|lid|wheel|lever|fan|blade|needle|hand|shutter|drawer|flap|gate|arm|pendulum|swing|seat|rotor|spark|led|screen|bulb|glow|water|steam|handle|knob|switch|button|dial|coin|crank|pedal|bell|sign|lamp|light|neon/i;

  function _collectInteractiveNodes(rootObj, outSet) {
    const ud = rootObj && rootObj.userData;
    if (!ud) return;
    if (Array.isArray(ud.interactables)) {
      for (let i = 0; i < ud.interactables.length; i++) {
        const it = ud.interactables[i];
        if (!it) continue;
        for (const k of ['node', 'pivot', 'mesh', 'target']) {
          if (it[k] && it[k].isObject3D) outSet.add(it[k]);
        }
      }
    }
    const elec = ud.electronic || ud.electronicInteract || ud.electronicFX || null;
    if (elec && Array.isArray(elec.animatedNodes)) {
      for (let i = 0; i < elec.animatedNodes.length; i++) {
        if (elec.animatedNodes[i] && elec.animatedNodes[i].isObject3D) outSet.add(elec.animatedNodes[i]);
      }
    }
  }

  function _isImmovableAssetRoot(root) {
    const ud = root && root.userData;
    return Boolean(ud && ud.propSource && !ud.hkPortable &&
      !(ud.hkBuoyancy && ud.hkBuoyancy.enabled !== false) &&
      !ud.hkCutawayId && !ud.noBatch && !ud.dynamic &&
      !ud.__swingPhysics && !ud.__vehiclePhysics && !ud.__movableRigid &&
      !ud.__tabletopPhysics && !ud.__containerPhysics);
  }

  function _isProtectedRuntimeNode(obj) {
    if (!obj || !obj.userData) return false;
    const ud = obj.userData;
    // Authored colliders (incl. child-mesh node/bindTo bindings): immovable prop meshes stay
    // alive in the scene tree via _hkBakedCarrierMat (visible:true, 0 DC) so collider queries
    // remain 100% accurate while their draw calls merge into the global static batch.
    const _authoredColliders = Array.isArray(ud.colliders) && ud.colliders.length > 0;
    const _bakedCollider = ud.__hkStaticColliderBaked === true ||
      (obj.isMesh && _isImmovableAssetRoot(_findAssetRoot(obj)));
    return Boolean(
      ud.noBatch || ud.hkCutawayId ||
      // v3.0 HKProps roots all carry noMerge=true for their own construction-time
      // sibling merge guard; only propSource-less noMerge nodes are global-batch protected,
      // otherwise P1's global batching of static HKProps would be undone.
      (ud.noMerge === true && !ud.propSource) ||
      (((_authoredColliders && !_bakedCollider) || (_colliderBoundNodes.has(obj) && !_bakedCollider)) && obj.isMesh) ||
      ud.__swingPhysics || ud.__vehiclePhysics || ud.__movableRigid ||
      ud.__tabletopPhysics || ud.__containerPhysics || ud.hkPortable ||
      (ud.hkBuoyancy && ud.hkBuoyancy.enabled !== false)
    );
  }

  function _hasProtectedAncestor(obj) {
    let cur = obj;
    while (cur) {
      if (_isProtectedRuntimeNode(cur)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function isInteractiveSubtree(obj) {
    const ud = obj.userData || {};
    // Any prop with runtime update, electronic FX, mechanical interactables, pickupables, or physics
    // MUST remain 100% unmutated by batchStatic so Prop Studio and Main Scene never diverge.
    if (ud.dynamic || ud.clickTarget || _isProtectedRuntimeNode(obj)) return true;
    if (protectedSet.has(obj)) return true;
    const ps = ud.propSource || '';
    if (ps && _skipPropSources.has(ps)) return true;
    const isPassiveFoliage = Boolean(ps && _passiveFoliageSources.has(ps));
    if (!isPassiveFoliage) {
      const elec = ud.electronic || ud.electronicInteract || ud.electronicFX || null;
      if (elec && !elec.studioOnly) return true;
      if (Array.isArray(ud.interactables) && ud.interactables.length > 0) return true;
      if (Array.isArray(ud.pickupables) && ud.pickupables.length > 0) return true;
      if (typeof ud.update === 'function') return true;
    }
    if (ud.noMerge && !ps) return true;
    return false;
  }

  function _isVertexColorBakeable(mat) {
    return __hkCanBakeVertexColor(mat);
  }

  function _matBatchKey(mat) {
    return __hkMatDedupKey(mat);
  }

  function collectLocalSiblings(object, animNodes) {
    if (!object || object.visible === false) return;
    if (_hasProtectedAncestor(object)) return;
    if (object.name && _movingPartNameRe.test(object.name)) return;
    if (object.userData && (object.userData.dynamic || object.userData.noBatch)) return;
    if (object.name === 'wildlife_v3_root' || object.name === '共享水、阳光和微风' || object.name === '静态场景几何') return;
    if (object.name === 'GlobalColliderVisualizer' || object.name === '__HK_COLLIDER_REGISTRY_VIS__' || object.name === '__HK_OVERVIEW_DEBUG__') return;
    if (!animNodes) {
      animNodes = new Set();
      _collectInteractiveNodes(object, animNodes);
    } else {
      _collectInteractiveNodes(object, animNodes);
    }
    const kids = object.children;
    if (!kids || !kids.length) return;
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (!ch || ch.visible === false) continue;
      const ud = ch.userData || {};
      const isNamedMovable = Boolean(ch.name && _movingPartNameRe.test(ch.name));
      if (ch.isMesh && !ch.isInstancedMesh && !ch.isSkinnedMesh && !Array.isArray(ch.material) && ch.material && !ch.material.transparent && ch.children.length === 0) {
        const emI = Number(ch.material.emissiveIntensity) || 0;
        const hasEm = Boolean(ch.material.emissive && emI > 0 && ch.material.emissive.getHex() !== 0);
        if (!ud.dynamic && !ud.clickTarget && !ud.noBatch && !protectedSet.has(ch) && !animNodes.has(ch) && !isNamedMovable && !hasEm) {
          const g = ch.geometry;
          const attrs = g && g.attributes;
          const posAttr = attrs && attrs.position;
          if (posAttr && posAttr.count > 0 && posAttr.usage !== _dynUsage && !attrs.aPivot && !attrs.aDrop) {
            ch.updateMatrix();
            if (ch.matrix.determinant() > 0) {
              const bakeCol = _isVertexColorBakeable(ch.material);
              const colSize = bakeCol ? 3 : (attrs.color ? attrs.color.itemSize : 0);
              const swaySize = attrs.aSway ? attrs.aSway.itemSize : 0;
              const isIdx = Boolean(g.index);
              const depthId = ch.customDepthMaterial ? ch.customDepthMaterial.uuid : '';
              const iTag = ud.interactTag ? String(typeof ud.interactTag === 'string' ? ud.interactTag : (ud.interactTag.tag || ud.interactTag.id || 'tag')) : '';
              const key = [object.uuid, _matBatchKey(ch.material), depthId, iTag, ch.castShadow ? 1 : 0, ch.receiveShadow ? 1 : 0, colSize, swaySize, isIdx ? 1 : 0].join('/');
              if (!localBuckets.has(key)) localBuckets.set(key, { parent: object, items: [] });
              localBuckets.get(key).items.push(ch);
            }
          }
        }
      }
      if (ch.children && ch.children.length) collectLocalSiblings(ch, animNodes);
    }
  }

  // Local-only sibling merge for building cutaway groups and non-prop noMerge
  // architectural containers. Meshes are welded strictly under their own immediate
  // parent Group (useLocalMatrix = true) so HKCutaway toggling, sliding-door groups and
  // visibility controls keep operating on the same scene-graph parents with 1-2 DC
  // instead of one DC per authored leaf.
  function _collectLocalCutawayOrStaticArch(container) {
    if (!container || container.visible === false) return;
    const cud = container.userData || {};
    const cutawayId = cud.hkCutawayId || '';
    const isCutawayNode = (ud) => Boolean(cutawayId && ud && ud.hkCutawayId === cutawayId);
    const isShaderMat = (mat) => Boolean(mat && (mat.isShaderMaterial || mat.type === 'ShaderMaterial' || mat.shaderMaterial));
    const blocked = (ch) => {
      const ud = ch.userData || {};
      if (ud.propSource || ud.dynamic || ud.clickTarget || ud.interactTag) return true;
      if (ud.noBatch && !isCutawayNode(ud)) return true;
      if (ud.__hkDynamicPart === true || ud.__swingPhysics || ud.__vehiclePhysics ||
          ud.__movableRigid || ud.__tabletopPhysics || ud.__containerPhysics ||
          ud.hkPortable || (ud.hkBuoyancy && ud.hkBuoyancy.enabled !== false)) return true;
      if (cutawayId && ud.hkCutawayId && ud.hkCutawayId !== cutawayId) return true;
      if (protectedSet.has(ch)) return true;
      const mat = ch.material;
      if (mat && !Array.isArray(mat) && isShaderMat(mat)) return true;
      return false;
    };
    const kids = container.children;
    if (!kids || !kids.length) return;
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (!ch || ch.visible === false) continue;
      if (blocked(ch)) continue;
      const ud = ch.userData || {};
      if (ch.isMesh) {
        if (ch.isInstancedMesh || ch.isSkinnedMesh || (ch.children && ch.children.length)) continue;
        if (Array.isArray(ch.material) || !ch.material || !ch.material.isMaterial) continue;
        const mat = ch.material;
        if (isShaderMat(mat) || mat.transparent) continue;
        const emI = Number(mat.emissiveIntensity) || 0;
        if (mat.emissive && emI > 0 && mat.emissive.getHex() !== 0) continue;
        if (ud.clickTarget || ud.interactTag) continue;
        if (ud.noBatch && !isCutawayNode(ud)) continue;
        if (protectedSet.has(ch) || _colliderBoundNodes.has(ch)) continue;
        if (Array.isArray(ud.colliders) && ud.colliders.length > 0) continue;
        if (ud.__hkDynamicPart === true) continue;
        if (ch.name && _movingPartNameRe.test(ch.name)) continue;
        const g = ch.geometry;
        const attrs = g && g.attributes;
        const posAttr = attrs && attrs.position;
        if (!posAttr || posAttr.count <= 0 || posAttr.usage === _dynUsage) continue;
        if (g.morphAttributes && Object.keys(g.morphAttributes).length) continue;
        if (_hasUnsupportedBatchGeoAttrs(g)) continue;
        ch.updateMatrix();
        if (!(ch.matrix.determinant() > 0)) continue;
        const bakeCol = _isVertexColorBakeable(mat);
        const colSize = bakeCol ? 3 : (attrs.color ? attrs.color.itemSize : 0);
        const swaySize = attrs.aSway ? attrs.aSway.itemSize : 0;
        const depthId = ch.customDepthMaterial ? ch.customDepthMaterial.uuid : '';
        const key = [container.uuid, _matBatchKey(mat), depthId, ch.renderOrder || 0,
          ch.castShadow ? 1 : 0, ch.receiveShadow ? 1 : 0, colSize, swaySize, g.index ? 1 : 0].join('/');
        if (!localBuckets.has(key)) localBuckets.set(key, { parent: container, items: [] });
        localBuckets.get(key).items.push(ch);
        continue;
      }
      if (ch.isGroup) _collectLocalCutawayOrStaticArch(ch);
    }
  }

  // Spatial chunking (zone id) is always active so every static batch belongs strictly
  // to ONE authored zone (preserving 01-10 modular edit boundaries & per-zone culling).
  // In single-zone dev mode (HIKARI_SPLIT_CONFIG), also isolate each propSource into its
  // own bucket so Modular Asset Edit highlights every asset family & building shell cleanly.
  const _localPropSplit = Boolean(typeof window !== 'undefined' && window.HIKARI_LOCAL_DEV && window.HIKARI_SPLIT_CONFIG);

  function _resolveZoneId(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.__hikariZoneId) return cur.userData.__hikariZoneId;
      cur = cur.parent;
    }
    return '';
  }

  function _resolvePropSource(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.propSource) return cur.userData.propSource;
      cur = cur.parent;
    }
    return '';
  }

  function _findAssetRoot(obj) {
    let cur = obj;
    let start = null;
    let ps = '';
    while (cur) {
      if (cur.userData && cur.userData.propSource) {
        start = cur;
        ps = cur.userData.propSource;
        break;
      }
      cur = cur.parent;
    }
    if (!start) return null;
    let top = start;
    cur = start.parent;
    while (cur && cur.userData && cur.userData.propSource === ps) {
      top = cur;
      cur = cur.parent;
    }
    return top;
  }

  // -------------------------------------------------------------------------
  // A1/A2 spatial chunking + detail tier + LOD chunk registration.
  // -------------------------------------------------------------------------
  // Restore any previously simplified geometry and drop detached old records
  // before rebuilding so batch proxies always operate on authored geometry.
  const _oldLodChunks = (typeof window !== 'undefined' && Array.isArray(window.__HK_LOD_CHUNKS))
    ? window.__HK_LOD_CHUNKS : [];
  for (let i = 0; i < _oldLodChunks.length; i++) {
    const rec = _oldLodChunks[i];
    if (!rec || !rec.mesh) continue;
    if (rec.origGeo && rec.mesh.geometry !== rec.origGeo) {
      try {
        const lod = (typeof window !== 'undefined') ? window.HKFiligreeLOD : null;
        if (lod && typeof lod.restoreMesh === 'function') lod.restoreMesh(rec);
        else rec.mesh.geometry = rec.origGeo;
      } catch (err) { console.warn('[HKBatch] restore LOD geometry warning:', err); }
    }
  }
  // Keep still-attached records from earlier incremental builds; drop detached/stale ones.
  const _lodChunks = _oldLodChunks.filter((rec) => rec && rec.mesh && rec.mesh.isObject3D && rec.mesh.parent);
  if (typeof window !== 'undefined') window.__HK_LOD_CHUNKS = _lodChunks.slice();
  const _pendingLod = [];

  // World horizontal span: <=38m is a single-zone build (collapse to one tight
  // cell); larger multi-zone / full-city builds use center-aligned 32m cells.
  let _worldSpanMax = 0;
  if (typeof T !== 'undefined' && T.Box3) {
    const _spanBox = new T.Box3();
    const _tmpSpanBox = new T.Box3();
    let _hasSpan = false;
    for (let ri = 0; ri < roots.length; ri++) {
      const rt = roots[ri];
      if (!rt || !rt.isObject3D) continue;
      try {
        rt.updateMatrixWorld(true);
        _tmpSpanBox.setFromObject(rt);
        if (!_tmpSpanBox.isEmpty()) {
          if (!_hasSpan) { _spanBox.copy(_tmpSpanBox); _hasSpan = true; }
          else _spanBox.union(_tmpSpanBox);
        }
      } catch (err) { console.warn('[HKBatch] world span scan warning:', err); }
    }
    if (_hasSpan) {
      _worldSpanMax = Math.max(_spanBox.max.x - _spanBox.min.x, _spanBox.max.z - _spanBox.min.z);
    }
  }

  const _tmpLodBox = (typeof T !== 'undefined' && T.Box3) ? new T.Box3() : null;
  const _structuralLodRe = /ground|terrain|road|pavement|asphalt|sidewalk|street|building|house|wall|roof|floor|slab|plinth|facade|shell|pavilion|haiden|shrine|deck|station|platform|track|rail|bridge|地面|路面|地形|建筑|墙体|屋顶|屋檐|楼板|主壳|街道|人行道|站台|轨道|桥/i;

  function _worldBoxOf(obj, out) {
    if (!obj || !obj.isObject3D || !out || typeof T === 'undefined' || !T.Box3) return null;
    const g = obj.geometry;
    if (!g) return null;
    if (!g.boundingBox && typeof g.computeBoundingBox === 'function') g.computeBoundingBox();
    if (!g.boundingBox) return null;
    out.copy(g.boundingBox).applyMatrix4(obj.matrixWorld);
    return out;
  }

  function _resolveSpatialKey(obj, worldSpanMax) {
    const box = arguments.length > 2 ? arguments[2] : null;
    const zid = _resolveZoneId(obj);
    if (!(worldSpanMax > 38)) return zid ? ('z:' + zid) : 'c:0,0';
    let cx = 0, cz = 0;
    let hasCenter = false;
    if (box && !box.isEmpty()) {
      cx = (box.min.x + box.max.x) * 0.5;
      cz = (box.min.z + box.max.z) * 0.5;
      hasCenter = true;
    } else if (_tmpLodBox && _worldBoxOf(obj, _tmpLodBox) && !_tmpLodBox.isEmpty()) {
      cx = (_tmpLodBox.min.x + _tmpLodBox.max.x) * 0.5;
      cz = (_tmpLodBox.min.z + _tmpLodBox.max.z) * 0.5;
      hasCenter = true;
    }
    if (!hasCenter && obj && obj.matrixWorld) {
      cx = obj.matrixWorld.elements[12];
      cz = obj.matrixWorld.elements[14];
    }
    // Keep normal ~15-20m zones as 1 spatial key (minimal global DC); only split the
    // 55m-wide north river/east wetland corridor into west/east halves for tight zoom culling.
    if (zid) {
      if (zid === '06_north_river_east_wetland') return cx > 10 ? 'z:06_east' : 'z:06_west';
      return 'z:' + zid;
    }
    const gx = Math.floor((cx + 16) / 32);
    const gz = Math.floor((cz + 16) / 32);
    return 'c:' + gx + ',' + gz;
  }

  function _isStructuralLodObject(obj) {
    if (!obj) return false;
    const ud = obj.userData || {};
    if (ud.__hkStructural || ud.isGround || ud.isRoad || ud.isBuilding) return true;
    const g = obj.geometry;
    const mat = obj.material;
    const names = [obj.name, ud.__hkRole, g && g.name,
      (mat && !Array.isArray(mat)) ? mat.name : '',
      (mat && mat.userData) ? mat.userData.name : ''];
    for (let i = 0; i < names.length; i++) {
      const nm = names[i] ? String(names[i]) : '';
      if (nm && _structuralLodRe.test(nm)) return true;
    }
    return false;
  }

  function _resolveLodTier(obj, box) {
    if (!obj || !obj.isMesh) return 'macro';
    // render_loop.js only ever hides detail chunks for groundFlora-only batches.
    // Everything else must stay macro so tiny architectural trim never splits into a
    // second (always-visible) bucket and doubles draw calls.
    return _resolvePropSource(obj) === 'foliage_erosion/groundFlora' ? 'detail' : 'macro';
  }

  // Round-3 draw-call reduction: cluster the nine authored zones into three spatial
  // super-regions so shrink-wrapped huge materials still frustum-cull 2/3 of the city.
  const _SUPER_REGION_WEST = new Set(['05_west_shrine', '09_west_satoyama', '04_south_park_subway']);
  const _SUPER_REGION_EAST = new Set(['02_east_shops', '07_east_school', '06_east']);
  const _SUPER_REGION_CENTER = new Set(['01_core_street', '03_viaduct_rail', '06_west']);
  function _resolveSuperRegion(spatialKey, zoneId) {
    const sk = spatialKey ? String(spatialKey) : '';
    const zid = zoneId ? String(zoneId) : '';
    // The north corridor (06) is the only zone split into east/west spatial keys.
    if (sk.indexOf('06_east') !== -1 || zid === '06_east') return 'R_E';
    if (sk.indexOf('06_west') !== -1 || zid === '06_west') return 'R_C';
    if (_SUPER_REGION_WEST.has(zid)) return 'R_W';
    if (_SUPER_REGION_EAST.has(zid)) return 'R_E';
    if (_SUPER_REGION_CENTER.has(zid) || zid === '06_north_river_east_wetland') return 'R_C';
    if (sk.indexOf('05_west_shrine') !== -1 || sk.indexOf('09_west_satoyama') !== -1 ||
        sk.indexOf('04_south_park_subway') !== -1) return 'R_W';
    if (sk.indexOf('02_east_shops') !== -1 || sk.indexOf('07_east_school') !== -1) return 'R_E';
    return 'R_C';
  }

  function _notePendingLod(mesh, tier, spatialKey, zoneId, isGroundFloraOnly) {
    if (!mesh || !mesh.geometry) return;
    _pendingLod.push({
      mesh,
      tier: tier || (mesh.isMesh ? 'macro' : 'outline'),
      spatialKey: spatialKey || '',
      zoneId: zoneId || '',
      isGroundFloraOnly: isGroundFloraOnly === true,
    });
  }

  function _registerLodChunk(entry) {
    if (!entry || !entry.mesh || !entry.mesh.geometry) return;
    const mesh = entry.mesh;
    if (!mesh.parent) return;
    const g = mesh.geometry;
    if (typeof g.computeBoundingBox === 'function' && !g.boundingBox) g.computeBoundingBox();
    if (typeof g.computeBoundingSphere === 'function' && !g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox || !g.boundingSphere) return;
    mesh.updateMatrixWorld(true);
    let boundBox = g.boundingBox;
    let boundSphere = g.boundingSphere;
    if (typeof T !== 'undefined' && T.Box3 && T.Sphere) {
      boundBox = g.boundingBox.clone();
      boundSphere = g.boundingSphere.clone();
      boundBox.applyMatrix4(mesh.matrixWorld);
      boundSphere.applyMatrix4(mesh.matrixWorld);
    }
    _lodChunks.push({
      mesh,
      tier: entry.tier || (mesh.isMesh ? 'macro' : 'outline'),
      origGeo: g,
      boundSphere,
      boundBox,
      origCastShadow: !!mesh.castShadow,
      zoneId: entry.zoneId || _resolveZoneId(mesh) || '',
      spatialKey: entry.spatialKey || _resolveSpatialKey(mesh, _worldSpanMax, boundBox),
      isGroundFloraOnly: entry.isGroundFloraOnly === true,
      outerState: false,
    });
  }

  // Global merge only preserves these vertex attributes; anything else means the mesh
  // needs its bespoke shader path and must stay untouched.
  const _batchableGeoAttrs = new Set(['position', 'normal', 'uv', 'color', 'aSway', 'aPivot', 'aDrop']);
  function _hasUnsupportedBatchGeoAttrs(g) {
    if (!g || !g.attributes) return true;
    const keys = Object.keys(g.attributes);
    for (let i = 0; i < keys.length; i++) {
      if (!_batchableGeoAttrs.has(keys[i])) return true;
    }
    return false;
  }

  function _onlyOutlineChildren(mesh) {
    if (!mesh || !mesh.children || !mesh.children.length) return true;
    for (let i = 0; i < mesh.children.length; i++) {
      const c = mesh.children[i];
      if (!c || !c.isLine || c.children.length) return false;
    }
    return true;
  }

  function _isTransparentBatchingForbidden(obj) {
    let cur = obj;
    while (cur) {
      const ud = cur.userData || {};
      if (ud.__hkWater || ud.isWeatherFx || ud.hkVolumetricZone || ud.hkCanopyShaft || ud.hkCutawayId) return true;
      if (cur.isSprite || cur.isPoints) return true;
      cur = cur.parent;
    }
    return false;
  }

  // Queue one static object into the global buckets. `allowTransparent` is true only on the
  // non-interactive static path; interactive shells and dynamics never enter transparent buckets.
  function _enqueueStaticGeometry(object, lodBox, spatialKey, zoneId, allowTransparent) {
    if (object.isLine && !object.isLineSegments && !object.isLineLoop && object.material && !Array.isArray(object.material)) {
      const g = object.geometry;
      const posAttr = g && g.attributes && g.attributes.position;
      if (posAttr && posAttr.count >= 2 && posAttr.usage !== _dynUsage && !g.index) {
        const pKeyLn = _localPropSplit ? _resolvePropSource(object) : '';
        const key = _matBatchKey(object.material) + '|' + zoneId + '|' + spatialKey + (pKeyLn ? '|' + pKeyLn : '');
        if (!lineStripBuckets.has(key)) lineStripBuckets.set(key, { items: [], spatialKey: spatialKey, zoneId: zoneId, propSource: pKeyLn });
        lineStripBuckets.get(key).items.push(object);
      }
      return;
    }
    if (object.isLineSegments || (object.isMesh && !object.isInstancedMesh && !object.isSkinnedMesh && !Array.isArray(object.material) && object.material && !object.material.transparent)) {
      const g = object.geometry;
      const attrs = g && g.attributes;
      const posAttr = attrs && attrs.position;
      if (posAttr && posAttr.count > 0 && posAttr.usage !== _dynUsage) {
        // Skip negative-scale mirrored meshes so triangle winding never inverts.
        if (object.matrixWorld.determinant() > 0) {
          const type = object.isMesh ? 'mesh' : 'line';
          const lodTier = object.isMesh ? _resolveLodTier(object, lodBox) : 'outline';
          const bakeCol = (type === 'mesh') && _isVertexColorBakeable(object.material);
          const colSize = bakeCol ? 3 : (attrs.color ? attrs.color.itemSize : 0);
          const swaySize = attrs.aSway ? attrs.aSway.itemSize : 0;
          const pivSize = attrs.aPivot ? attrs.aPivot.itemSize : 0;
          const dropSize = attrs.aDrop ? attrs.aDrop.itemSize : 0;
          const depthId = object.customDepthMaterial ? object.customDepthMaterial.uuid : '';
          const pKey = _localPropSplit ? _resolvePropSource(object) : '';
          // Keep zoneId strictly inside looseKey so static batches NEVER cross authored
          // modular zone boundaries (01-10) in Modular Edit Mode or per-zone culling.
          const looseKey = [_matBatchKey(object.material), depthId, type, object.castShadow ? 1 : 0, object.receiveShadow ? 1 : 0, colSize, swaySize, pivSize, dropSize, pKey, lodTier, zoneId].join('/');
          const key = looseKey + '/' + spatialKey;
          if (!buckets.has(key)) {
            buckets.set(key, { items: [], lodTier: lodTier, spatialKey: spatialKey, zoneId: zoneId, looseKey: looseKey });
          }
          buckets.get(key).items.push(object);
        }
      }
      return;
    }
    if (!allowTransparent || !object.isMesh || object.isInstancedMesh || object.isSkinnedMesh) return;
    const mat = object.material;
    if (!mat || Array.isArray(mat) || !mat.isMaterial || mat.transparent !== true) return;
    if (mat.blending !== T.NormalBlending || mat.depthWrite !== false) return;
    if (mat.emissive && mat.emissive.getHex() !== 0) return;
    if (mat.emissiveMap) return;
    const pkT = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
    if (!__hkIsDefaultCompile(mat) && pkT !== 'paint_unified_v1') return;
    if (_isTransparentBatchingForbidden(object)) return;
    if (!_onlyOutlineChildren(object)) return;
    const g = object.geometry;
    const posAttr = g && g.attributes && g.attributes.position;
    if (!posAttr || posAttr.count <= 0 || posAttr.usage === _dynUsage) return;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (object.matrixWorld.determinant() <= 0) return;
    if (_hasUnsupportedBatchGeoAttrs(g)) return;
    if (object.children.length) {
      for (let ci = 0; ci < object.children.length; ci++) {
        const c = object.children[ci];
        if (!c || !c.isLine || c.children.length || protectedSet.has(c) || _isProtectedRuntimeNode(c)) return;
      }
    }
    const pKeyTr = _localPropSplit ? _resolvePropSource(object) : '';
    const transBaseKey = 'TR|' + mat.uuid + '|' + (object.renderOrder || 0) + '|' + mat.side + '|' + zoneId + (pKeyTr ? '|' + pKeyTr : '');
    const transKey = transBaseKey + '|' + spatialKey;
    if (!buckets.has(transKey)) {
      buckets.set(transKey, {
        items: [], lodTier: 'macro', spatialKey: spatialKey, zoneId: zoneId,
        looseKey: transKey, transparent: true, renderOrder: object.renderOrder || 0,
        transBaseKey: transBaseKey,
      });
    }
    buckets.get(transKey).items.push(object);
  }

  // Interactive static shells: keep every guard subtree intact, move only fully static
  // opaque leaf meshes into the global buckets. All original mesh nodes remain attached
  // (hidden) so detachProp() / Studio editing restores them losslessly.
  function _isInteractiveAssetRoot(root) {
    const ud = root && root.userData;
    return !!(ud && (ud.electronic || ud.electronicInteract || ud.electronicFX ||
      (Array.isArray(ud.interactables) && ud.interactables.length > 0) ||
      (Array.isArray(ud.pickupables) && ud.pickupables.length > 0) ||
      ud.seatSpec || ud.containerSpec || ud.handsetTether));
  }

  function _canBatchInteractiveShell(root) {
    const ud = root && root.userData;
    if (!ud) return false;
    const ps = ud.propSource || '';
    if (!ps || _skipPropSources.has(ps)) return false;
    if (typeof _findAssetRoot === 'function' && _findAssetRoot(root) !== root) return false;
    // HKOverviewInteract registers every interactive prop's root Group as a click target.
    // That must only protect the root itself when it may carry non-batchable geometry
    // (Mesh) or is not a recognized interactive asset root. A registered Group root's
    // static leaf shells may merge while the Group and every guarded node stay attached.
    const rootProtected = protectedSet.has(root) && (root.isMesh || !_isInteractiveAssetRoot(root));
    if (ud.hkPortable || (ud.hkBuoyancy && ud.hkBuoyancy.enabled !== false) || ud.hkCutawayId ||
        ud.noBatch || ud.dynamic || ud.__swingPhysics || ud.__vehiclePhysics || ud.__movableRigid ||
        ud.__tabletopPhysics || ud.__containerPhysics || rootProtected || ud.clickTarget) return false;
    const hasCustomUpdate = (typeof ud.update === 'function' || typeof ud.__streetTick === 'function' ||
      typeof ud.__tabletopExtraTick === 'function');
    if (hasCustomUpdate && ud.__hkAllowGuardedFlatten !== true) return false;
    return true;
  }

  function _collectInteractiveShell(root) {
    const info = __hkCollectPropGuardInfo(root, { skipStaticColliderGuards: true });
    const guardRoots = info.guardRoots;
    const shellMeshEligible = (mesh) => {
      if (!mesh || !mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh) return false;
      if (Array.isArray(mesh.material) || !mesh.material || !mesh.material.isMaterial) return false;
      const mat = mesh.material;
      if (mat.transparent || mat.blending === T.AdditiveBlending || mat.depthWrite === false) return false;
      const emI = Number(mat.emissiveIntensity) || 0;
      if (mat.emissive && emI > 0 && mat.emissive.getHex() !== 0) return false;
      const ud = mesh.userData || {};
      if (ud.clickTarget || ud.interactTag) return false;
      if (mesh.name && _movingPartNameRe.test(mesh.name)) return false;
      if (!_onlyOutlineChildren(mesh)) return false;
      const g = mesh.geometry;
      if (!g || !g.attributes || !g.attributes.position) return false;
      const posAttr = g.attributes.position;
      if (posAttr.count <= 0 || posAttr.usage === _dynUsage) return false;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) return false;
      if (_hasUnsupportedBatchGeoAttrs(g)) return false;
      if (mesh.matrixWorld.determinant() <= 0) return false;
      if (!_findAssetRoot(mesh)) return false;
      if (mesh.children.length) {
        for (let ci = 0; ci < mesh.children.length; ci++) {
          const c = mesh.children[ci];
          if (!c || !c.isLine || c.children.length) return false;
          if (guardRoots.has(c) || protectedSet.has(c) || _isProtectedRuntimeNode(c)) return false;
        }
      }
      return true;
    };
    const walk = (node, isRoot) => {
      if (!node || node.visible === false) return;
      if (!isRoot) {
        const nud = node.userData || {};
        if (guardRoots.has(node)) return;
        if (protectedSet.has(node)) return;
        if (_isProtectedRuntimeNode(node)) return;
        if (nud.dynamic || nud.noBatch || nud.clickTarget) return;
        if (nud.__hkDynamicPart === true) return;
        if (node.isMesh && node.name && _movingPartNameRe.test(node.name)) return;
      }
      if (!isRoot && node.isMesh) {
        if (shellMeshEligible(node)) {
          const lodBox = (node.geometry && _tmpLodBox) ? _worldBoxOf(node, _tmpLodBox) : null;
          const spatialKey = _resolveSpatialKey(node, _worldSpanMax, lodBox);
          _enqueueStaticGeometry(node, lodBox, spatialKey, _resolveZoneId(node) || '', false);
          return;
        }
        if (!_onlyOutlineChildren(node)) {
          const ch = node.children || [];
          for (let i = 0; i < ch.length; i++) walk(ch[i], false);
        }
        return;
      }
      const ch = node.children || [];
      for (let i = 0; i < ch.length; i++) walk(ch[i], false);
    };
    walk(root, true);
  }

  function collect(object) {
    if (!object || object.visible === false) return;
    if (object.name === 'wildlife_v3_root' || object.name === '共享水、阳光和微风' || object.name === '静态场景几何') return;
    if (object.name === 'GlobalColliderVisualizer' || object.name === '__HK_COLLIDER_REGISTRY_VIS__' || object.name === '__HK_OVERVIEW_DEBUG__') return;
    const _ud = object.userData || {};
    const _hasAuthoredColliders = Array.isArray(object.userData.colliders) && object.userData.colliders.length > 0;
    if (_hasAuthoredColliders && _ud.__hkStaticColliderBaked !== true) _noteColliderBindings(object.userData);
    // Local-only consolidation for building cutaway groups and non-prop noMerge
    // architectural containers. The container itself is never lifted or reparented;
    // only its static opaque leaf siblings merge under their own immediate parents.
    const _isCutawayContainer = Boolean(_ud.hkCutawayId) && object.isGroup &&
      !_ud.dynamic && !_ud.hkPortable &&
      !(_ud.hkBuoyancy && _ud.hkBuoyancy.enabled !== false);
    const _isStaticArchContainer = !_ud.propSource && _ud.noMerge === true && object.isGroup &&
      !_ud.dynamic && !_ud.noBatch && !_ud.isVolumetric3D && !_ud.hkWater && !_ud.__hkWater &&
      !_ud.clickTarget && !protectedSet.has(object);
    if (_isCutawayContainer || _isStaticArchContainer) {
      _collectLocalCutawayOrStaticArch(object);
      return;
    }
    // Protect nodes explicitly bound by colliders (incl. child-mesh bindings) and propSource-less noMerge subtrees.
    if (object.userData.noMerge === true && !object.userData.propSource) return;
    if (_isProtectedRuntimeNode(object)) {
      return;
    }
    if (isInteractiveSubtree(object)) {
      // [Rule 100 / Studio-Scene Parity] Interactive/dynamic props are never flattened wholesale.
      // Only their fully static, unguarded opaque leaf shells may join global batches; every
      // guard/interactable/animated/collider subtree stays attached & unmodified.
      if (_canBatchInteractiveShell(object)) _collectInteractiveShell(object);
      return;
    }

    const _lodBox = (object.geometry && _tmpLodBox) ? _worldBoxOf(object, _tmpLodBox) : null;
    const _spatialKey = _resolveSpatialKey(object, _worldSpanMax, _lodBox);
    const _zoneId = _resolveZoneId(object) || '';

    _enqueueStaticGeometry(object, _lodBox, _spatialKey, _zoneId, true);
    for (let i = 0; i < object.children.length; i++) collect(object.children[i]);
  }

  const _tBatch0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  let _mergedMeshesIn = 0, _mergedBatchesOut = 0;
  const _worldRef = (typeof world !== 'undefined' && world) ? world : (roots[0] && roots[0].isObject3D ? roots[0] : null);
  if (_worldRef) _worldRef.updateMatrixWorld(true);
  for (let i = 0; i < roots.length; i++) collect(roots[i]);
  const _bakedParent = (typeof world !== 'undefined' && world) ? world : (roots[0] && roots[0].isObject3D ? roots[0] : null);
  let baked;
  if (typeof group === 'function' && _bakedParent) {
    baked = group(_bakedParent, 0, 0, 0, '静态场景几何');
  } else {
    baked = new T.Group();
    baked.name = '静态场景几何';
    if (_bakedParent && typeof _bakedParent.add === 'function') _bakedParent.add(baked);
  }
  const _nMat = new T.Matrix3();

  function _mergeBucket(items, targetParent, useLocalMatrix, meta) {
    const first = items[0];
    const isMesh = Boolean(first.isMesh);
    const firstG = first.geometry;
    const bakeCol = isMesh && _isVertexColorBakeable(first.material);
    const colSize = bakeCol ? 3 : ((firstG.attributes && firstG.attributes.color) ? firstG.attributes.color.itemSize : 0);
    const swaySize = (firstG.attributes && firstG.attributes.aSway) ? firstG.attributes.aSway.itemSize : 0;
    const pivSize = (firstG.attributes && firstG.attributes.aPivot) ? firstG.attributes.aPivot.itemSize : 0;
    const dropSize = (firstG.attributes && firstG.attributes.aDrop) ? firstG.attributes.aDrop.itemSize : 0;
    // Indexed and non-indexed same-material meshes now share one bucket; synthesize an
    // implicit sequential index for any non-indexed source (see iCount / iStart below).
    const anyIdx = items.some((it) => Boolean(it.geometry && it.geometry.index));

    let totalVerts = 0;
    let totalIdx = 0;
    for (let i = 0; i < items.length; i++) {
      const g = items[i].geometry;
      const vc = g.attributes.position.count;
      totalVerts += vc;
      if (anyIdx) totalIdx += g.index ? g.index.count : vc;
    }
    if (totalVerts === 0) return false;

    const outPos = new Float32Array(totalVerts * 3);
    const outNorm = isMesh ? new Float32Array(totalVerts * 3) : null;
    const outUv = isMesh ? new Float32Array(totalVerts * 2) : null;
    const outCol = colSize > 0 ? new Float32Array(totalVerts * colSize) : null;
    const outSway = swaySize > 0 ? new Float32Array(totalVerts * swaySize) : null;
    const outPivot = pivSize === 3 ? new Float32Array(totalVerts * 3) : null;
    const outDrop = dropSize > 0 ? new Float32Array(totalVerts * dropSize) : null;
    const outIdx = anyIdx ? (totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx)) : null;

    let vOff = 0;
    let iOff = 0;
    const itemRanges = [];
    for (let i = 0; i < items.length; i++) {
      const obj = items[i];
      const g = obj.geometry;
      const posAttr = g.attributes.position;
      const vc = posAttr.count;
      const rangeVStart = vOff;
      const rangeIStart = iOff;
      const mat4 = useLocalMatrix ? obj.matrix : obj.matrixWorld;
      const m = mat4.elements;
      const m0 = m[0], m1 = m[1], m2 = m[2];
      const m4 = m[4], m5 = m[5], m6 = m[6];
      const m8 = m[8], m9 = m[9], m10 = m[10];
      const m12 = m[12], m13 = m[13], m14 = m[14];

      if (posAttr.isInterleavedBufferAttribute) {
        for (let j = 0; j < vc; j++) {
          const x = posAttr.getX(j), y = posAttr.getY(j), z = posAttr.getZ(j);
          const o3 = (vOff + j) * 3;
          outPos[o3]     = m0 * x + m4 * y + m8  * z + m12;
          outPos[o3 + 1] = m1 * x + m5 * y + m9  * z + m13;
          outPos[o3 + 2] = m2 * x + m6 * y + m10 * z + m14;
        }
      } else {
        const pa = posAttr.array;
        for (let j = 0; j < vc; j++) {
          const j3 = j * 3;
          const x = pa[j3], y = pa[j3 + 1], z = pa[j3 + 2];
          const o3 = (vOff + j) * 3;
          outPos[o3]     = m0 * x + m4 * y + m8  * z + m12;
          outPos[o3 + 1] = m1 * x + m5 * y + m9  * z + m13;
          outPos[o3 + 2] = m2 * x + m6 * y + m10 * z + m14;
        }
      }

      if (outNorm) {
        if (!g.attributes.normal) g.computeVertexNormals();
        const nAttr = g.attributes.normal;
        _nMat.getNormalMatrix(mat4);
        const nm = _nMat.elements;
        const n0 = nm[0], n1 = nm[1], n2 = nm[2];
        const n3 = nm[3], n4 = nm[4], n5 = nm[5];
        const n6 = nm[6], n7 = nm[7], n8 = nm[8];
        if (nAttr && !nAttr.isInterleavedBufferAttribute) {
          const na = nAttr.array;
          for (let j = 0; j < vc; j++) {
            const j3 = j * 3;
            const nx = na[j3], ny = na[j3 + 1], nz = na[j3 + 2];
            let rx = n0 * nx + n3 * ny + n6 * nz;
            let ry = n1 * nx + n4 * ny + n7 * nz;
            let rz = n2 * nx + n5 * ny + n8 * nz;
            const invL = 1 / (Math.hypot(rx, ry, rz) || 1);
            const o3 = (vOff + j) * 3;
            outNorm[o3] = rx * invL; outNorm[o3 + 1] = ry * invL; outNorm[o3 + 2] = rz * invL;
          }
        } else if (nAttr) {
          for (let j = 0; j < vc; j++) {
            const nx = nAttr.getX(j), ny = nAttr.getY(j), nz = nAttr.getZ(j);
            let rx = n0 * nx + n3 * ny + n6 * nz;
            let ry = n1 * nx + n4 * ny + n7 * nz;
            let rz = n2 * nx + n5 * ny + n8 * nz;
            const invL = 1 / (Math.hypot(rx, ry, rz) || 1);
            const o3 = (vOff + j) * 3;
            outNorm[o3] = rx * invL; outNorm[o3 + 1] = ry * invL; outNorm[o3 + 2] = rz * invL;
          }
        }
      }

      if (outUv) {
        const uvAttr = g.attributes.uv;
        if (uvAttr && !uvAttr.isInterleavedBufferAttribute && uvAttr.itemSize === 2) {
          outUv.set(uvAttr.array.subarray(0, vc * 2), vOff * 2);
        } else if (uvAttr) {
          for (let j = 0; j < vc; j++) {
            const o2 = (vOff + j) * 2;
            outUv[o2] = uvAttr.getX(j); outUv[o2 + 1] = uvAttr.getY(j);
          }
        }
      }

      if (outCol) {
        const cAttr = g.attributes.color;
        if (bakeCol) {
          const mc = obj.material && obj.material.color ? obj.material.color : { r: 1, g: 1, b: 1 };
          const mr = mc.r, mg = mc.g, mb = mc.b;
          if (cAttr && obj.material && obj.material.vertexColors) {
            for (let j = 0; j < vc; j++) {
              const oc = (vOff + j) * 3;
              outCol[oc] = cAttr.getX(j) * mr;
              outCol[oc + 1] = cAttr.getY(j) * mg;
              outCol[oc + 2] = cAttr.getZ(j) * mb;
            }
          } else {
            for (let j = 0; j < vc; j++) {
              const oc = (vOff + j) * 3;
              outCol[oc] = mr;
              outCol[oc + 1] = mg;
              outCol[oc + 2] = mb;
            }
          }
        } else if (cAttr && !cAttr.isInterleavedBufferAttribute && cAttr.itemSize === colSize && !cAttr.normalized) {
          outCol.set(cAttr.array.subarray(0, vc * colSize), vOff * colSize);
        } else if (cAttr) {
          for (let j = 0; j < vc; j++) {
            const oc = (vOff + j) * colSize;
            outCol[oc] = cAttr.getX(j); outCol[oc + 1] = cAttr.getY(j); outCol[oc + 2] = cAttr.getZ(j);
            if (colSize === 4) outCol[oc + 3] = cAttr.getW(j);
          }
        }
      }

      if (outSway) {
        const sAttr = g.attributes.aSway;
        if (sAttr && !sAttr.isInterleavedBufferAttribute && sAttr.itemSize === swaySize) {
          outSway.set(sAttr.array.subarray(0, vc * swaySize), vOff * swaySize);
        } else if (sAttr) {
          for (let j = 0; j < vc; j++) {
            const os = (vOff + j) * swaySize;
            outSway[os] = sAttr.getX(j);
            if (swaySize >= 2) outSway[os + 1] = sAttr.getY(j);
            if (swaySize >= 3) outSway[os + 2] = sAttr.getZ(j);
          }
        }
      }

      if (outPivot) {
        const pAttr = g.attributes.aPivot;
        if (pAttr) {
          for (let j = 0; j < vc; j++) {
            const px = pAttr.getX(j), py = pAttr.getY(j), pz = pAttr.getZ(j);
            const o3 = (vOff + j) * 3;
            outPivot[o3]     = m0 * px + m4 * py + m8  * pz + m12;
            outPivot[o3 + 1] = m1 * px + m5 * py + m9  * pz + m13;
            outPivot[o3 + 2] = m2 * px + m6 * py + m10 * pz + m14;
          }
        }
      }

      if (outDrop) {
        const dAttr = g.attributes.aDrop;
        if (dAttr && !dAttr.isInterleavedBufferAttribute && dAttr.itemSize === dropSize) {
          outDrop.set(dAttr.array.subarray(0, vc * dropSize), vOff * dropSize);
        } else if (dAttr) {
          for (let j = 0; j < vc; j++) {
            const od = (vOff + j) * dropSize;
            outDrop[od] = dAttr.getX(j);
            if (dropSize >= 2) outDrop[od + 1] = dAttr.getY(j);
            if (dropSize >= 3) outDrop[od + 2] = dAttr.getZ(j);
          }
        }
      }

      if (anyIdx) {
        if (g.index) {
          const ia = g.index.array;
          const ic = g.index.count;
          for (let j = 0; j < ic; j++) outIdx[iOff + j] = ia[j] + vOff;
          iOff += ic;
        } else {
          // Implicit non-indexed triangle list: every vertex participates sequentially.
          for (let j = 0; j < vc; j++) outIdx[iOff + j] = j + vOff;
          iOff += vc;
        }
      }
      itemRanges.push({
        item: obj,
        vStart: rangeVStart,
        vCount: vc,
        iStart: rangeIStart,
        iCount: anyIdx ? (g.index ? g.index.count : vc) : 0,
      });
      vOff += vc;
    }

    const merged = new T.BufferGeometry();
    merged.setAttribute('position', new T.BufferAttribute(outPos, 3));
    if (outNorm) merged.setAttribute('normal', new T.BufferAttribute(outNorm, 3));
    if (outUv) merged.setAttribute('uv', new T.BufferAttribute(outUv, 2));
    if (outCol) merged.setAttribute('color', new T.BufferAttribute(outCol, colSize));
    if (outSway) merged.setAttribute('aSway', new T.BufferAttribute(outSway, swaySize));
    if (outPivot) merged.setAttribute('aPivot', new T.BufferAttribute(outPivot, 3));
    if (outDrop) merged.setAttribute('aDrop', new T.BufferAttribute(outDrop, dropSize));
    if (outIdx) merged.setIndex(new T.BufferAttribute(outIdx, 1));

    let batchMat = first.material;
    if (bakeCol && first.material) {
      batchMat = __hkResolveBakedMaterial(first.material, _matBatchKey(first.material));
    }
    const batch = isMesh
      ? (typeof mesh === 'function'
        ? mesh(merged, batchMat, targetParent, first.castShadow, first.receiveShadow)
        : (() => {
            const mm = new T.Mesh(merged, batchMat);
            mm.castShadow = first.castShadow;
            mm.receiveShadow = first.receiveShadow;
            if (targetParent && typeof targetParent.add === 'function') targetParent.add(mm);
            return mm;
          })())
      : new T.LineSegments(merged, batchMat);
    if (first.isLineSegments && !isMesh) targetParent.add(batch);
    if (first.customDepthMaterial) batch.customDepthMaterial = first.customDepthMaterial;
    const _ps = _resolvePropSource(first);
    // Only stamp propSource on a batch when 100% of merged items belong to that exact
    // propSource — never misattribute mixed multi-prop or architecture batches to `first`.
    if (_ps && items.every((it) => _resolvePropSource(it) === _ps)) {
      batch.userData.propSource = _ps;
    }
    const _sourceZoneId = _resolveZoneId(first);
    const _batchZoneId = (meta && Object.prototype.hasOwnProperty.call(meta, 'zoneId') && meta.zoneId)
      ? meta.zoneId
      : (_sourceZoneId || '');
    if (_batchZoneId) batch.userData.__hikariZoneId = _batchZoneId;
    if (useLocalMatrix && first.userData && first.userData.interactTag) batch.userData.interactTag = first.userData.interactTag;
    batch.name = (useLocalMatrix ? 'local_batch_' : '') + (batchMat.name || (first.parent ? first.parent.name : 'batched'));
    batch.userData = batch.userData || {};
    if (!isMesh) {
      batch.userData.__hkLodTier = 'outline';
      batch.userData.__hkOutlineLine = true;
      batch.castShadow = false;
    } else {
      batch.userData.__hkLodTier = (meta && meta.lodTier) || 'macro';
    }
    if (meta && meta.spatialKey) batch.userData.__hkSpatialKey = meta.spatialKey;
    if (meta && meta.transparent) {
      // Transparent/decal batches keep the original material uuid and renderOrder; they
      // never cast shadows and are never part of the groundFlora hide logic.
      batch.castShadow = false;
      batch.renderOrder = meta.renderOrder || 0;
    } else if (first.renderOrder) {
      batch.renderOrder = first.renderOrder;
    }
    // Only batches whose every source mesh belongs to groundFlora may ever be
    // hidden by far/tilt LOD. Paving tiles, curbs and building bricks must stay.
    const isGroundFloraOnly = !(meta && meta.transparent) && items.length > 0 &&
      items.every((it) => _resolvePropSource(it) === 'foliage_erosion/groundFlora');
    if (!useLocalMatrix) {
      _notePendingLod(
        batch,
        (meta && meta.lodTier) || (isMesh ? 'macro' : 'outline'),
        (meta && meta.spatialKey) || '',
        _batchZoneId,
        isGroundFloraOnly
      );
    }

    let keepSet = null;
    if (!useLocalMatrix) {
      const proxyRanges = [];
      const proxyGroups = new Map();
      for (let i = 0; i < itemRanges.length; i++) {
        const r = itemRanges[i];
        const root = _findAssetRoot(r.item);
        if (root) {
          if (!proxyGroups.has(root)) proxyGroups.set(root, []);
          proxyGroups.get(root).push(r.item);
        }
        proxyRanges.push({
          vStart: r.vStart,
          vCount: r.vCount,
          iStart: r.iStart,
          iCount: r.iCount,
          root: root || null,
        });
      }
      if (proxyGroups.size) {
        batch.userData = batch.userData || {};
        batch.userData.__hkBatchProxy = { ranges: proxyRanges };
        keepSet = new Set();
        const internal = (typeof window !== 'undefined' && window.__HKBatchProxyInternal) || null;
        let batchHasInteractive = false;
        proxyGroups.forEach((meshList, root) => {
          for (let i = 0; i < meshList.length; i++) keepSet.add(meshList[i]);
          if (!batchHasInteractive && _isInteractiveAssetRoot(root)) batchHasInteractive = true;
          if (internal && typeof internal.registerProp === 'function') {
            internal.registerProp(root, meshList, batch);
          }
        });
        if (batchHasInteractive) batch.userData.__hkBatchProxy.hasInteractive = true;
      }
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (keepSet && keepSet.has(item)) {
        // Immutable collider carriers must stay logically visible for collider/wildlife queries;
        // hide only their draw call with a shared invisible material (0 DC, exact geometry/matrix).
        const _assetRoot = _findAssetRoot(item);
        const _bakedCarrier = item.isMesh && (
          (_assetRoot && _assetRoot.userData && _assetRoot.userData.__hkStaticColliderBaked === true) ||
          _colliderBoundNodes.has(item) ||
          (item.userData && Array.isArray(item.userData.colliders) && item.userData.colliders.length > 0)
        );
        if (_bakedCarrier) {
          if (!_hkBakedCarrierMat) {
            _hkBakedCarrierMat = new T.MeshBasicMaterial({ visible: false });
            _hkBakedCarrierMat.userData = { __hkSharedMat: true, __hkColliderCarrier: true };
          }
          if (item.userData && item.material !== _hkBakedCarrierMat) {
            item.userData.__hkOrigMaterial = item.material;
          }
          item.material = _hkBakedCarrierMat;
          if (item.userData) item.userData.__hkBatchHidden = true;
          continue;
        }
        // Logical asset root stays in place (hidden) with geometry retained so detachProp() can restore it.
        item.visible = false;
        // Never let HKQuality.showOutlines revive a hidden source line whose geometry is
        // already baked into the visible merged batch above.
        if (item.userData) {
          item.userData.__hkBatchHidden = true;
          if (item.isLineSegments) item.userData.__hkOutlineLine = false;
        }
        continue;
      }
      if (!useLocalMatrix && item.children.length) {
        for (const child of [...item.children]) targetParent.attach(child);
      }
      item.removeFromParent();
    }
    return true;
  }

  // Resolve within-zone spatial buckets before merging. Every bucket's looseKey and
  // transBaseKey includes `zoneId`, so consolidation NEVER crosses authored modular zone
  // boundaries (01-10). Within a multi-cell zone (e.g. 06_west + 06_east), small materials
  // and outlines collapse to one clean zone chunk while preserving exact `__hikariZoneId`.
  {
    const _bucketTriCount = (entry) => {
      const items = (entry && entry.items) || [];
      let tris = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const g = it && it.geometry;
        if (!g) continue;
        const cnt = g.index ? g.index.count
          : (g.attributes && g.attributes.position ? g.attributes.position.count : 0);
        tris += (Number(cnt) || 0) / (it.isMesh ? 3 : 2);
      }
      return tris;
    };
    const _bucketIsGroundFloraOnly = (entry) => {
      const items = (entry && entry.items) || [];
      return items.length > 0 && items.every((it) => _resolvePropSource(it) === 'foliage_erosion/groundFlora');
    };
    const plan = [];
    const looseGroups = new Map();
    const transGroups = new Map();
    for (const entry of buckets.values()) {
      if (!entry || !entry.items || !entry.items.length) continue;
      if (entry.transparent) {
        const base = entry.transBaseKey ||
          String(entry.looseKey || '').split('|').slice(0, 5).join('|');
        const tk = base;
        if (!transGroups.has(tk)) {
          transGroups.set(tk, { base: base, zoneId: entry.zoneId || '', entries: [], items: [] });
        }
        const tg = transGroups.get(tk);
        tg.entries.push(entry);
        for (let i = 0; i < entry.items.length; i++) tg.items.push(entry.items[i]);
        continue;
      }
      const groupKey = (entry.looseKey || '') + '|' + (_bucketIsGroundFloraOnly(entry) ? 'flora' : 'static');
      if (!looseGroups.has(groupKey)) looseGroups.set(groupKey, []);
      looseGroups.get(groupKey).push(entry);
    }

    for (const group of looseGroups.values()) {
      const first = group[0];
      const tier = first.lodTier || 'macro';
      const zid = first.zoneId || '';
      let totalTris = 0;
      const items = [];
      for (let i = 0; i < group.length; i++) {
        totalTris += _bucketTriCount(group[i]);
        for (let j = 0; j < group[i].items.length; j++) items.push(group[i].items[j]);
      }
      if (items.length < 2) {
        // One lone mesh never saves a draw call by becoming a one-mesh batch.
        for (let i = 0; i < group.length; i++) plan.push(group[i]);
        continue;
      }
      if (group.length === 1) {
        plan.push(group[0]);
        continue;
      }
      // Multiple spatial sub-cells inside the SAME zone (e.g. 06_west + 06_east):
      // fold small materials & outlines into one clean zone chunk; keep huge materials per cell.
      if (totalTris <= 26000 || tier === 'outline') {
        plan.push({
          items: items, lodTier: tier, spatialKey: zid ? ('z:' + zid) : (first.spatialKey || ''),
          zoneId: zid, transparent: false,
        });
        continue;
      }
      for (let gi = 0; gi < group.length; gi++) {
        const b = group[gi];
        if (b.items.length >= 2) plan.push(b);
      }
    }

    for (const tg of transGroups.values()) {
      const items = tg.items;
      if (!items || items.length < 2) {
        for (let i = 0; i < tg.entries.length; i++) plan.push(tg.entries[i]);
        continue;
      }
      let renderOrder = 0;
      for (let i = 0; i < tg.entries.length; i++) {
        if (tg.entries[i].renderOrder) { renderOrder = tg.entries[i].renderOrder; break; }
      }
      const zid = tg.zoneId || '';
      plan.push({
        items: items, lodTier: 'macro',
        spatialKey: zid ? ('z:' + zid) : (tg.entries[0] ? tg.entries[0].spatialKey : ''),
        zoneId: zid, transparent: true, renderOrder: renderOrder,
        transBaseKey: tg.base,
      });
    }

    for (let pi = 0; pi < plan.length; pi++) {
      const entry = plan[pi];
      const items = entry.items;
      if (!items || items.length < 2) continue;
      if (_mergeBucket(items, baked, false, entry)) {
        _mergedMeshesIn += items.length;
        _mergedBatchesOut++;
      }
    }
  }
  for (const entry of localBuckets.values()) {
    if (!entry || !entry.items || entry.items.length < 2) continue;
    if (_mergeBucket(entry.items, entry.parent, true, null)) {
      _mergedMeshesIn += entry.items.length;
      _mergedBatchesOut++;
    }
  }
  // Merge static T.Line strips (window cracks / outlines) into T.LineSegments by material + spatial chunk
  for (const entry of lineStripBuckets.values()) {
    const lines = entry && entry.items ? entry.items : null;
    if (!lines || lines.length < 2) continue;
    let segVerts = 0;
    for (let i = 0; i < lines.length; i++) {
      const c = lines[i].geometry.attributes.position.count;
      if (c >= 2) segVerts += (c - 1) * 2;
    }
    if (segVerts < 2) continue;
    const out = new Float32Array(segVerts * 3);
    let ptr = 0;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const pa = ln.geometry.attributes.position;
      const m = ln.matrixWorld.elements;
      const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6], m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
      for (let j = 0; j < pa.count - 1; j++) {
        const ax = pa.getX(j), ay = pa.getY(j), az = pa.getZ(j);
        const bx = pa.getX(j + 1), by = pa.getY(j + 1), bz = pa.getZ(j + 1);
        out[ptr++] = m0 * ax + m4 * ay + m8 * az + m12;
        out[ptr++] = m1 * ax + m5 * ay + m9 * az + m13;
        out[ptr++] = m2 * ax + m6 * ay + m10 * az + m14;
        out[ptr++] = m0 * bx + m4 * by + m8 * bz + m12;
        out[ptr++] = m1 * bx + m5 * by + m9 * bz + m13;
        out[ptr++] = m2 * bx + m6 * by + m10 * bz + m14;
      }
      ln.removeFromParent();
    }
    const lg = new T.BufferGeometry();
    lg.setAttribute('position', new T.BufferAttribute(out, 3));
    const ls = new T.LineSegments(lg, lines[0].material);
    ls.name = 'batched_lines';
    ls.castShadow = false;
    ls.userData = ls.userData || {};
    ls.userData.__hkOutlineLine = true;
    ls.userData.__hkLodTier = 'outline';
    ls.userData.__hkSpatialKey = entry.spatialKey || '';
    if (entry.zoneId) ls.userData.__hikariZoneId = entry.zoneId;
    if (entry.propSource) ls.userData.propSource = entry.propSource;
    baked.add(ls);
    _notePendingLod(ls, 'outline', entry.spatialKey || '', entry.zoneId || '');
    _mergedMeshesIn += lines.length;
    _mergedBatchesOut++;
  }

  // [Batch 3] Merge remaining decorative outline LineSegments (including outlines on the
  // static shells of interactive props) into world-space visual-style batches. Transparent
  // LineBasicMaterial ink lines are intentionally NOT skipped; only animated/moving subtrees
  // (interactables, physics roots, named pivots/doors/wheels...) are excluded.
  {
    const _movingNodes = new Set();
    const _markMoving = (n) => { if (n && n.isObject3D) _movingNodes.add(n); };
    const _isPhysicsRoot = (ud) => !!(ud && (ud.__swingPhysics || ud.__vehiclePhysics || ud.__movableRigid ||
      ud.__tabletopPhysics || ud.__containerPhysics));
    for (let ri = 0; ri < roots.length; ri++) {
      const rt = roots[ri];
      if (!rt || typeof rt.traverse !== 'function') continue;
      rt.traverse((o) => {
        if (!o) return;
        const ud = o.userData || {};
        if (Array.isArray(ud.interactables)) {
          for (let i = 0; i < ud.interactables.length; i++) {
            const it = ud.interactables[i];
            if (!it) continue;
            _markMoving(it.node); _markMoving(it.pivot); _markMoving(it.mesh); _markMoving(it.target);
          }
        }
        const elec = ud.electronic || ud.electronicInteract || ud.electronicFX;
        if (elec && Array.isArray(elec.animatedNodes)) {
          for (let i = 0; i < elec.animatedNodes.length; i++) _markMoving(elec.animatedNodes[i]);
        }
        if (_isPhysicsRoot(ud)) _markMoving(o);
        if (o.name && _movingPartNameRe.test(o.name)) _markMoving(o);
      });
    }
    const _isMovingOutline = (o) => {
      let cur = o;
      while (cur) {
        if (_movingNodes.has(cur)) return true;
        const ud = cur.userData;
        if (ud && (_isPhysicsRoot(ud) || ud.hkCutawayId || ud.dynamic)) return true;
        if (cur.name && _movingPartNameRe.test(cur.name)) return true;
        if (cur === baked) break;
        cur = cur.parent;
      }
      return false;
    };
    const _lineStyleKey = (o) => {
      if (!o || !o.isLineSegments || o.isLineLoop || !o.visible) return null;
      if (o.children && o.children.length) return null;
      if (Array.isArray(o.material) || !o.material) return null;
      const m = o.material;
      if (!m.isLineBasicMaterial || m.map || m.alphaMap) return null;
      const ud = o.userData;
      if (ud && (ud.__hkBatchProxy || ud.hkPortable || ud.__hkBatchHidden)) return null;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position) return null;
      if (g.attributes.position.usage === _dynUsage) return null;
      if (_isMovingOutline(o)) return null;
      const attrs = Object.keys(g.attributes).sort().join(',');
      const col = (m.color && typeof m.color.getHex === 'function') ? m.color.getHex() : 0xffffff;
      const op = Math.round(((m.opacity != null ? m.opacity : 1)) * 1000);
      const zOut = _resolveZoneId(o) || '';
      const pOut = _localPropSplit ? _resolvePropSource(o) : '';
      return [m.type || 'LineBasicMaterial', col, op, m.transparent ? 1 : 0, m.depthTest ? 1 : 0,
        m.depthWrite ? 1 : 0, m.blending, m.vertexColors ? 1 : 0, m.toneMapped ? 1 : 0,
        m.fog ? 1 : 0, attrs, g.index ? 1 : 0, o.renderOrder || 0, zOut, pOut, _resolveSpatialKey(o, _worldSpanMax)].join('|');
    };
    const _outlineBuckets = new Map();
    for (let ri = 0; ri < roots.length; ri++) {
      const rt = roots[ri];
      if (!rt || typeof rt.traverse !== 'function') continue;
      rt.traverse((o) => {
        const key = _lineStyleKey(o);
        if (!key) return;
        if (!_outlineBuckets.has(key)) {
          _outlineBuckets.set(key, {
            material: o.material,
            items: [],
            spatialKey: _resolveSpatialKey(o, _worldSpanMax),
            zoneId: _resolveZoneId(o) || '',
            propSource: _localPropSplit ? _resolvePropSource(o) : '',
          });
        }
        _outlineBuckets.get(key).items.push(o);
      });
    }
    const _showOutlines = !(typeof window !== 'undefined' && window.HKQuality &&
      typeof window.HKQuality.getConfig === 'function' && window.HKQuality.getConfig().showOutlines === false);
    _outlineBuckets.forEach((entry) => {
      const items = entry.items;
      if (!items || items.length < 2) return;
      const cloned = [];
      let ok = true;
      for (let i = 0; i < items.length; i++) {
        try {
          items[i].updateMatrixWorld(true);
          const cg = items[i].geometry.clone();
          cg.applyMatrix4(items[i].matrixWorld);
          cloned.push(cg);
        } catch (_e) { ok = false; break; }
      }
      if (!ok) { cloned.forEach((g) => { try { g.dispose(); } catch (_e) {} }); return; }
      let mergedGeo = null;
      try { if (typeof mergeGeometries === 'function') mergedGeo = mergeGeometries(cloned, false); } catch (_e) { mergedGeo = null; }
      cloned.forEach((g) => { try { g.dispose(); } catch (_e) {} });
      if (!mergedGeo) return;
      for (let i = 0; i < items.length; i++) items[i].removeFromParent();
      const ls = new T.LineSegments(mergedGeo, entry.material);
      ls.name = 'batched_outline_lines';
      ls.castShadow = false;
      ls.userData = ls.userData || {};
      ls.userData.__hkOutlineLine = true;
      ls.userData.__hkLodTier = 'outline';
      ls.userData.__hkSpatialKey = entry.spatialKey || '';
      if (entry.zoneId) ls.userData.__hikariZoneId = entry.zoneId;
      if (entry.propSource) ls.userData.propSource = entry.propSource;
      ls.visible = _showOutlines;
      baked.add(ls);
      _notePendingLod(ls, 'outline', entry.spatialKey || '', entry.zoneId || '');
      _mergedMeshesIn += items.length;
      _mergedBatchesOut++;
    });
  }

  // [Batch 3] Zero-cost shadow caster policy: transparent overlays, ink lines, wildlife micro
  // parts and ground flora never cast shadows. Also tag residual LineSegments as outline ink
  // so HKQuality low tier can hide them.
  const _applyCasterPolicy = (root) => {
    if (!root || typeof root.traverse !== 'function') return;
    root.traverse((o) => {
      if (!o) return;
      if (o.isLine || o.isLineSegments) {
        o.castShadow = false;
        if (o.isLineSegments && o.visible !== false) {
          if (!o.userData) o.userData = {};
          o.userData.__hkOutlineLine = true;
          o.userData.__hkLodTier = 'outline';
        }
        return;
      }
      if (o.isSprite || o.isPoints) {
        o.castShadow = false;
        return;
      }
      if (!o.isMesh) return;
      const ud = o.userData || {};
      let ps = ud.propSource || '';
      if (!ps) {
        let cur = o.parent;
        while (cur) {
          if (cur.userData && cur.userData.propSource) { ps = cur.userData.propSource; break; }
          cur = cur.parent;
        }
      }
      if (ps === 'foliage_erosion/groundFlora' || ud.__hkWildlifeMicro) {
        o.castShadow = false;
        return;
      }
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (let i = 0; i < mats.length; i++) {
        if (mats[i] && mats[i].transparent === true) { o.castShadow = false; break; }
      }
    });
  };
  for (let i = 0; i < roots.length; i++) _applyCasterPolicy(roots[i]);

  const prune = (object) => {
    for (const child of [...object.children]) {
      prune(child);
      const ud = child.userData || {};
      if (ud.__hkStaticColliderBaked === true) continue;
      if (Array.isArray(child.userData.colliders) && child.userData.colliders.length > 0) continue;
      if (_colliderBoundNodes.has(child) || ud.noMerge === true) continue;
      if (child.isGroup && !child.children.length && !ud.noMerge && !ud.dynamic && !ud.propSource && !(Array.isArray(ud.colliders) && ud.colliders.length > 0)) {
        child.removeFromParent();
      }
    }
  };
  for (let i = 0; i < roots.length; i++) prune(roots[i]);
  // Register every produced static batch + batched outline line AFTER the caster policy
  // so origCastShadow reflects the final zero-cost shadow policy.
  for (let i = 0; i < _pendingLod.length; i++) _registerLodChunk(_pendingLod[i]);
  if (typeof window !== 'undefined') window.__HK_LOD_CHUNKS = _lodChunks;
  window.__hkBatchStats = {
    mergedIn: _mergedMeshesIn,
    batchesOut: _mergedBatchesOut,
    lodChunks: _lodChunks.length,
    worldSpanMax: Math.round(_worldSpanMax * 100) / 100,
    ms: Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - _tBatch0),
  };
}

