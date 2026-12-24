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

  function _rebuildBatchExcluding(batch, excludeRoot) {
    if (!batch || !batch.geometry) return;
    const meta = batch.userData && batch.userData.__hkBatchProxy;
    if (!meta || meta.dead) return;
    const oldRanges = Array.isArray(meta.ranges) ? meta.ranges : [];
    const keep = oldRanges.filter((r) => r && r.root !== excludeRoot);
    if (keep.length === oldRanges.length) return;
    const geo = batch.geometry;
    if (!keep.length) {
      if (batch.parent) batch.parent.remove(batch);
      try { geo.dispose(); } catch (_e) {}
      activeBatches.delete(batch);
      meta.dead = true;
      meta.ranges = [];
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
    try { geo.dispose(); } catch (_e) {}
    meta.ranges = newRanges;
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
      if (m) m.visible = true;
    }
    const batches = Array.from(rec.batches);
    rec.batches.clear();
    for (let i = 0; i < batches.length; i++) {
      _rebuildBatchExcluding(batches[i], rec.root);
    }
    return true;
  }

  const api = { getStats, detachProp };
  global.HKBatchProxy = api;
  global.HKRuntime = global.HKRuntime || {};
  global.HKRuntime.batchProxy = api;
  global.__HKBatchProxyInternal = { registerProp };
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

function __hkMergePropStaticSiblings(root) {
  if (!root || !root.isObject3D || typeof T === 'undefined' || !T.Mesh || !T.BufferGeometry) return 0;
  const ud = root.userData || {};
  root.updateMatrixWorld(true);
  // Rigid container crates (__containerPhysics) move as one root unit; their static planks outside
  // pickupables/guardRoots CAN safely flatten into root! Swing/vehicle/movableRigid/tabletop stay conservative.
  if (ud.__swingPhysics || ud.__vehiclePhysics || ud.__movableRigid || ud.__tabletopPhysics) return 0;
  const animatedRoot = (typeof ud.update === 'function' || typeof ud.__streetTick === 'function' ||
    typeof ud.__tabletopExtraTick === 'function' || !!ud.electronic || !!ud.electronicInteract);
  // If root itself carries noBatch/dynamic/hkBuoyancy (e.g. setBuoyancy bulk-stamped children so batchStatic
  // doesn't weld the crate to terrain), children inheriting those flags are still static relative to root!
  const rootBulkNoBatch = !!(ud.noBatch || ud.hkBuoyancy);
  const rootBulkDynamic = !!(ud.dynamic || ud.hkBuoyancy);

  const guardMeshes = new Set();
  const guardRoots = new Set();
  const addGuardRoot = (n) => { if (n && n.isObject3D && n !== root) guardRoots.add(n); };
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
  if (Array.isArray(ud.colliders)) {
    for (let i = 0; i < ud.colliders.length; i++) {
      const c = ud.colliders[i];
      if (!c) continue;
      addGuardRoot(c.node); addGuardRoot(c.bindTo);
    }
  }
  if (guardRoots.size) {
    guardRoots.forEach((gr) => {
      gr.traverse((o) => { if (o && o.isMesh) guardMeshes.add(o); });
    });
  }

  const _onlyOutlineChildren = (mesh) => {
    if (!mesh.children.length) return true;
    for (let i = 0; i < mesh.children.length; i++) {
      const c = mesh.children[i];
      if (!c || !c.isLine || c.children.length) return false;
    }
    return true;
  };
  const _mergeKey = (mesh) => {
    const g = mesh.geometry;
    if (!g || !g.attributes || !g.attributes.position) return null;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return null;
    if (mesh.isSkinnedMesh || mesh.isInstancedMesh || !_onlyOutlineChildren(mesh)) return null;
    if (Array.isArray(mesh.material) || !mesh.material || !mesh.material.isMaterial) return null;
    const mud = mesh.userData || {};
    if (mud.clickTarget) return null;
    if ((mud.noBatch && !rootBulkNoBatch) || (mud.dynamic && !rootBulkDynamic)) return null;
    if (animatedRoot && mesh.name && _hkPropMovingRe.test(mesh.name)) return null;
    const emI = Number(mesh.material.emissiveIntensity) || 0;
    if (mesh.material.emissive && emI > 0 && mesh.material.emissive.getHex() !== 0) return null;
    // Mirrored (negative determinant) meshes must keep their authored transform
    // so triangle winding / face culling is never inverted by geometry baking.
    if (mesh.matrixWorld && mesh.matrixWorld.determinant() <= 0) return null;
    if (g.attributes.aSway || g.attributes.aPivot || g.attributes.aDrop) return null;
    const mk = __hkMatDedupKey(mesh.material);
    return `${mk}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder || 0}`;
  };
  const canBake = (mesh) => {
    if (!mesh.isMesh || !mesh.visible) return false;
    if (guardMeshes.has(mesh)) return false;
    return true;
  };

  let removed = 0;
  const relRoot = root.userData && root.userData.propSource ? String(root.userData.propSource) : '';
  const keepHierarchy = /^(vehicles_mobility\/(bicycle|handTruck)|street_municipal\/streetLandmarks|industrial_infra\/wallUtilities)/.test(relRoot);

  // Fast guarded flatten for non-animated roots (INCLUDING roots with guardRoots/pickupables like cratesAndBoxes!):
  // walks only unguarded subtrees, leaving every guarded interactable/pickupable/collider subtree 100% intact!
  if (!animatedRoot && !keepHierarchy) {
    root.updateMatrixWorld(true);
    const invRoot = new T.Matrix4().copy(root.matrixWorld).invert();
    const meshBuckets = new Map();
    const meshesToMerge = [];
    const walkStatic = (node) => {
      if (!node || !node.visible) return;
      if (node !== root && guardRoots.has(node)) return;
      const nud = node.userData || {};
      if (node !== root && (nud.clickTarget || (nud.noBatch && !rootBulkNoBatch) || (nud.dynamic && !rootBulkDynamic))) return;
      if (node.isMesh && node !== root) {
        if (canBake(node) && node.material && !(node.material.transparent || node.material.blending === T.AdditiveBlending || node.material.depthWrite === false)) {
          const key = _mergeKey(node);
          if (key) {
            meshesToMerge.push(node);
            if (!meshBuckets.has(key)) meshBuckets.set(key, []);
            meshBuckets.get(key).push(node);
          }
        }
        return;
      }
      const ch = node.children;
      for (let i = 0; i < ch.length; i++) walkStatic(ch[i]);
    };
    walkStatic(root);
    if (meshesToMerge.length >= 2) {
      // Detach outline lines with root-relative transforms before removing base meshes.
      for (let i = 0; i < meshesToMerge.length; i++) {
        const m = meshesToMerge[i];
        if (m.children.length) {
          const kids = m.children.slice();
          for (let k = 0; k < kids.length; k++) {
            const ln = kids[k];
            ln.updateMatrixWorld(true);
            const lm = new T.Matrix4().multiplyMatrices(invRoot, ln.matrixWorld);
            lm.decompose(ln.position, ln.quaternion, ln.scale);
            root.add(ln);
          }
        }
      }
      meshBuckets.forEach((items) => {
        if (items.length < 2) return;
        const first = items[0];
        const doBake = __hkCanBakeVertexColor(first.material);
        const mergedGeo = __hkSafeMergeMeshes(items, (it) => {
          it.updateMatrixWorld(true);
          return new T.Matrix4().multiplyMatrices(invRoot, it.matrixWorld);
        }, doBake);
        if (!mergedGeo) return;
        const mergedMat = doBake ? __hkResolveBakedMaterial(first.material) : first.material;
        const mergedMesh = new T.Mesh(mergedGeo, mergedMat);
        mergedMesh.castShadow = first.castShadow;
        mergedMesh.receiveShadow = first.receiveShadow;
        mergedMesh.renderOrder = first.renderOrder || 0;
        mergedMesh.userData = Object.assign({}, first.userData || {});
        root.add(mergedMesh);
        for (let i = 0; i < items.length; i++) {
          if (items[i].parent) items[i].parent.remove(items[i]);
          removed++;
        }
      });
      // Merge root-level/detached line leaves by material as well.
      root.updateMatrixWorld(true);
      const lineBuckets = new Map();
      const linesToMerge = [];
      root.traverse((ln) => {
        if (!ln || !ln.isLine || ln.isLineLoop || ln === root) return;
        if (!ln.visible || ln.children.length || Array.isArray(ln.material) || !ln.material) return;
        if (!ln.geometry || !ln.geometry.attributes || !ln.geometry.attributes.position) return;
        linesToMerge.push(ln);
        const g = ln.geometry;
        const key = `${ln.material.uuid}|${g.index ? 1 : 0}|${Object.keys(g.attributes).sort().join(',')}`;
        if (!lineBuckets.has(key)) lineBuckets.set(key, []);
        lineBuckets.get(key).push(ln);
      });
      if (linesToMerge.length >= 2) {
        lineBuckets.forEach((items) => {
          if (items.length < 2) return;
          const first = items[0];
          const cloned = [];
          for (let i = 0; i < items.length; i++) {
            try {
              items[i].updateMatrixWorld(true);
              const rel = new T.Matrix4().multiplyMatrices(invRoot, items[i].matrixWorld);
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
          root.add(mergedLine);
          for (let i = 0; i < items.length; i++) {
            if (items[i].parent) items[i].parent.remove(items[i]);
            removed++;
          }
        });
      }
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
  const _skipPropSources = new Set(['foliage_erosion/wallVinesAndIvy', 'foliage_erosion/heroTrees']);
  const _passiveFoliageSources = new Set(['foliage_erosion/groundFlora', 'foliage_erosion/riverbankProps', 'foliage_erosion/landscapeRocks']);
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

  function _isProtectedRuntimeNode(obj) {
    if (!obj || !obj.userData) return false;
    const ud = obj.userData;
    // Authored colliders (incl. child-mesh node/bindTo bindings): protect the carrier mesh
    // and every explicitly bound mesh, while allowing the rest of a static HKProps root to batch.
    const _authoredColliders = Array.isArray(ud.colliders) && ud.colliders.length > 0;
    return Boolean(
      ud.noBatch || ud.hkCutawayId ||
      // v3.0 HKProps roots all carry noMerge=true for their own construction-time
      // sibling merge guard; only propSource-less noMerge nodes are global-batch protected,
      // otherwise P1's global batching of static HKProps would be undone.
      (ud.noMerge === true && !ud.propSource) ||
      ((_authoredColliders || _colliderBoundNodes.has(obj)) && obj.isMesh) ||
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
      const elec = ud.electronic || ud.electronicInteract || null;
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

  const _localZoneSplit = !!window.HIKARI_LOCAL_DEV;
  // [P1 Perf Fix] HKBatchProxy already tracks per-prop ranges inside multi-prop batches and supports detachProp();
  // splitting every propSource into separate buckets in single-zone dev mode needlessly multiplied DrawCalls!
  const _localPropSplit = false;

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

  function collect(object, inHeroDetail) {
    if (!object || object.visible === false) return;
    if (object.name === 'wildlife_v3_root' || object.name === '共享水、阳光和微风' || object.name === '静态场景几何') return;
    if (object.name === 'GlobalColliderVisualizer' || object.name === '__HK_COLLIDER_REGISTRY_VIS__' || object.name === '__HK_OVERVIEW_DEBUG__') return;
    const _ud = object.userData || {};
    const _hasAuthoredColliders = Array.isArray(object.userData.colliders) && object.userData.colliders.length > 0;
    if (_hasAuthoredColliders) _noteColliderBindings(object.userData);
    if (!inHeroDetail && _ud.propSource === 'foliage_erosion/heroTrees') {
      if (object.name === 'tree_detail' || object.name === 'detail') {
        inHeroDetail = true;
      } else if (object.isGroup) {
        for (let i = 0; i < object.children.length; i++) collect(object.children[i], false);
        return;
      } else {
        return;
      }
    }
    // Protect nodes explicitly bound by colliders (incl. child-mesh bindings) and propSource-less noMerge subtrees.
    if (object.userData.noMerge === true && !object.userData.propSource) return;
    if (_isProtectedRuntimeNode(object)) {
      return;
    }
    if (!inHeroDetail && isInteractiveSubtree(object)) {
      // [Rule 100 / Studio-Scene Parity] Never run collectLocalSiblings on interactive/animated subtrees:
      // heuristic name-regex merging strips unnamed closure-animated meshes (Verlet chains, gauges, faucets, wheels)
      // and causes Studio-vs-Scene divergence. Static props & architecture still batch at 100% efficiency.
      return;
    }

    if (object.isLine && !object.isLineSegments && !object.isLineLoop && object.material && !Array.isArray(object.material)) {
      const g = object.geometry;
      const posAttr = g && g.attributes && g.attributes.position;
      if (posAttr && posAttr.count >= 2 && posAttr.usage !== _dynUsage && !g.index) {
        const key = _matBatchKey(object.material);
        if (!lineStripBuckets.has(key)) lineStripBuckets.set(key, []);
        lineStripBuckets.get(key).push(object);
      }
    } else if (object.isLineSegments || (object.isMesh && !object.isInstancedMesh && !object.isSkinnedMesh && !Array.isArray(object.material) && object.material && !object.material.transparent)) {
      const g = object.geometry;
      const attrs = g && g.attributes;
      const posAttr = attrs && attrs.position;
      if (posAttr && posAttr.count > 0 && posAttr.usage !== _dynUsage) {
        // Skip negative-scale mirrored meshes so triangle winding never inverts.
        if (object.matrixWorld.determinant() > 0) {
          const type = object.isMesh ? 'mesh' : 'line';
          const bakeCol = (type === 'mesh') && _isVertexColorBakeable(object.material);
          const colSize = bakeCol ? 3 : (attrs.color ? attrs.color.itemSize : 0);
          const swaySize = attrs.aSway ? attrs.aSway.itemSize : 0;
          const pivSize = attrs.aPivot ? attrs.aPivot.itemSize : 0;
          const dropSize = attrs.aDrop ? attrs.aDrop.itemSize : 0;
          const isIdx = Boolean(g.index);
          const depthId = object.customDepthMaterial ? object.customDepthMaterial.uuid : '';
          const zKey = _localZoneSplit ? _resolveZoneId(object) : '';
          const pKey = _localPropSplit ? _resolvePropSource(object) : '';
          const key = [_matBatchKey(object.material), depthId, type, object.castShadow ? 1 : 0, object.receiveShadow ? 1 : 0, colSize, swaySize, pivSize, dropSize, isIdx ? 1 : 0, zKey, pKey].join('/');
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(object);
        }
      }
    }
    for (let i = 0; i < object.children.length; i++) collect(object.children[i], inHeroDetail);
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

  function _mergeBucket(items, targetParent, useLocalMatrix) {
    const first = items[0];
    const isMesh = Boolean(first.isMesh);
    const firstG = first.geometry;
    const bakeCol = isMesh && _isVertexColorBakeable(first.material);
    const colSize = bakeCol ? 3 : ((firstG.attributes && firstG.attributes.color) ? firstG.attributes.color.itemSize : 0);
    const swaySize = (firstG.attributes && firstG.attributes.aSway) ? firstG.attributes.aSway.itemSize : 0;
    const pivSize = (firstG.attributes && firstG.attributes.aPivot) ? firstG.attributes.aPivot.itemSize : 0;
    const dropSize = (firstG.attributes && firstG.attributes.aDrop) ? firstG.attributes.aDrop.itemSize : 0;
    const isIdx = Boolean(firstG.index);

    let totalVerts = 0;
    let totalIdx = 0;
    for (let i = 0; i < items.length; i++) {
      const g = items[i].geometry;
      const vc = g.attributes.position.count;
      totalVerts += vc;
      if (isIdx) totalIdx += g.index.count;
    }
    if (totalVerts === 0) return false;

    const outPos = new Float32Array(totalVerts * 3);
    const outNorm = isMesh ? new Float32Array(totalVerts * 3) : null;
    const outUv = isMesh ? new Float32Array(totalVerts * 2) : null;
    const outCol = colSize > 0 ? new Float32Array(totalVerts * colSize) : null;
    const outSway = swaySize > 0 ? new Float32Array(totalVerts * swaySize) : null;
    const outPivot = pivSize === 3 ? new Float32Array(totalVerts * 3) : null;
    const outDrop = dropSize > 0 ? new Float32Array(totalVerts * dropSize) : null;
    const outIdx = isIdx ? (totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx)) : null;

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

      if (outIdx) {
        const ia = g.index.array;
        const ic = g.index.count;
        for (let j = 0; j < ic; j++) outIdx[iOff + j] = ia[j] + vOff;
        iOff += ic;
      }
      itemRanges.push({
        item: obj,
        vStart: rangeVStart,
        vCount: vc,
        iStart: rangeIStart,
        iCount: isIdx ? g.index.count : 0,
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
    if (_ps) batch.userData.propSource = _ps;
    const _zid = _resolveZoneId(first);
    if (_zid) batch.userData.__hikariZoneId = _zid;
    if (useLocalMatrix && first.userData && first.userData.interactTag) batch.userData.interactTag = first.userData.interactTag;
    batch.name = (useLocalMatrix ? 'local_batch_' : '') + (batchMat.name || (first.parent ? first.parent.name : 'batched'));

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
        proxyGroups.forEach((meshList, root) => {
          for (let i = 0; i < meshList.length; i++) keepSet.add(meshList[i]);
          if (internal && typeof internal.registerProp === 'function') {
            internal.registerProp(root, meshList, batch);
          }
        });
      }
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (keepSet && keepSet.has(item)) {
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

  for (const items of buckets.values()) {
    if (items.length < 2) continue;
    if (_mergeBucket(items, baked, false)) {
      _mergedMeshesIn += items.length;
      _mergedBatchesOut++;
    }
  }
  for (const entry of localBuckets.values()) {
    if (entry.items.length < 2) continue;
    if (_mergeBucket(entry.items, entry.parent, true)) {
      _mergedMeshesIn += entry.items.length;
      _mergedBatchesOut++;
    }
  }
  // Merge static T.Line strips (window cracks / outlines) into T.LineSegments by material
  for (const lines of lineStripBuckets.values()) {
    if (lines.length < 2) continue;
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
    ls.userData.__hkOutlineLine = true;
    baked.add(ls);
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
        if (ud && _isPhysicsRoot(ud)) return true;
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
      if (ud && (ud.__hkBatchProxy || ud.hkPortable)) return null;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position) return null;
      if (g.attributes.position.usage === _dynUsage) return null;
      if (_isMovingOutline(o)) return null;
      const attrs = Object.keys(g.attributes).sort().join(',');
      const col = (m.color && typeof m.color.getHex === 'function') ? m.color.getHex() : 0xffffff;
      const op = Math.round(((m.opacity != null ? m.opacity : 1)) * 1000);
      return [m.type || 'LineBasicMaterial', col, op, m.transparent ? 1 : 0, m.depthTest ? 1 : 0,
        m.depthWrite ? 1 : 0, m.blending, m.vertexColors ? 1 : 0, m.toneMapped ? 1 : 0,
        m.fog ? 1 : 0, attrs, g.index ? 1 : 0, o.renderOrder || 0].join('|');
    };
    const _outlineBuckets = new Map();
    for (let ri = 0; ri < roots.length; ri++) {
      const rt = roots[ri];
      if (!rt || typeof rt.traverse !== 'function') continue;
      rt.traverse((o) => {
        const key = _lineStyleKey(o);
        if (!key) return;
        if (!_outlineBuckets.has(key)) _outlineBuckets.set(key, { material: o.material, items: [] });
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
      ls.userData.__hkOutlineLine = true;
      ls.visible = _showOutlines;
      baked.add(ls);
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
      if (Array.isArray(child.userData.colliders) && child.userData.colliders.length > 0) continue;
      if (_colliderBoundNodes.has(child) || ud.noMerge === true) continue;
      if (child.isGroup && !child.children.length && !ud.noMerge && !ud.dynamic && !ud.propSource && !(Array.isArray(ud.colliders) && ud.colliders.length > 0)) {
        child.removeFromParent();
      }
    }
  };
  for (let i = 0; i < roots.length; i++) prune(roots[i]);
  window.__hkBatchStats = {
    mergedIn: _mergedMeshesIn,
    batchesOut: _mergedBatchesOut,
    ms: Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - _tBatch0),
  };
}

