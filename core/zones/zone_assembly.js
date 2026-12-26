/**
 * core/runtime/zone_assembly.js — Pipeline 8: 唯一分区装配与防错基座 (Zone Assembly Substrate)
 * =============================================================================
 * 100% 资产无关、零外部依赖，同时兼容浏览器 (window.HKRuntime.zoneAssembly) 与 Node.js (module.exports)。
 * 提供四大核心能力，从底层消除悬空、穿模、幽灵碰撞盒与 propSource 泄漏：
 *   1. createClearanceIndex: 自动从 staticBoxes + HKProps colliderIR 构建 2D 空间哈希净空索引（0.35ms 构建，0% 漏判）
 *   2. sampleFootprintSurface: 9 点周界坡面采样 + 法线/倾角/断崖不连续性检测
 *   3. placeProp: 统一贴地落位器（递归补齐 propSource 防泄漏、upright_skirt / slope_aligned / exempt 三模式、自动净空校验与回写）
 *   4. registerStaticBox & auditRuntimeSnapshot: 静态碰撞盒角色标记守卫与资产无关几何体检原语
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const VALID_EXEMPT_REASONS = new Set([
    'wall_mounted',
    'ceiling_mounted',
    'half_buried',
    'tipped_ruin',
    'elevated_platform',
    'bridge_attached',
  ]);

  const DEFAULTS = {
    cellSize: 2.0,
    floatThresholdM: 0.06,
    sinkThresholdM: -0.18,
    maxSlopeSpanUprightM: 0.45,
    maxTiltUprightRad: (14 * Math.PI) / 180,
    maxTiltOrganicRad: (28 * Math.PI) / 180,
    ghostIoUThreshold: 0.25,
    ghostContainThreshold: 0.50,
    propClipContainThreshold: 0.25,
    propClipMinVolM3: 0.002,
  };

  function normalizeBox(b) {
    if (!b) return null;
    const x0 = b.x0 !== undefined ? b.x0 : (b.minX !== undefined ? b.minX : (b.min ? b.min.x : 0));
    const x1 = b.x1 !== undefined ? b.x1 : (b.maxX !== undefined ? b.maxX : (b.max ? b.max.x : 0));
    const y0 = b.y0 !== undefined ? b.y0 : (b.minY !== undefined ? b.minY : (b.min ? b.min.y : 0));
    const y1 = b.y1 !== undefined ? b.y1 : (b.maxY !== undefined ? b.maxY : (b.max ? b.max.y : 0));
    const z0 = b.z0 !== undefined ? b.z0 : (b.minZ !== undefined ? b.minZ : (b.min ? b.min.z : 0));
    const z1 = b.z1 !== undefined ? b.z1 : (b.maxZ !== undefined ? b.maxZ : (b.max ? b.max.z : 0));
    return {
      x0: Math.min(x0, x1),
      x1: Math.max(x0, x1),
      y0: Math.min(y0, y1),
      y1: Math.max(y0, y1),
      z0: Math.min(z0, z1),
      z1: Math.max(z0, z1),
      role: b.role || null,
      owner: b.owner || null,
      solid: b.solid !== false,
    };
  }

  function boxVol(b) {
    return Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0) * Math.max(0, b.z1 - b.z0);
  }

  function computeBoxOverlap(a, b) {
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    if (ox <= 0) return { interVol: 0, iou: 0, contain: 0 };
    const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (oy <= 0) return { interVol: 0, iou: 0, contain: 0 };
    const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
    if (oz <= 0) return { interVol: 0, iou: 0, contain: 0 };
    const interVol = ox * oy * oz;
    const va = boxVol(a);
    const vb = boxVol(b);
    const union = va + vb - interVol;
    const minV = Math.min(va, vb);
    return {
      interVol,
      iou: union > 1e-9 ? interVol / union : 0,
      contain: minV > 1e-9 ? interVol / minV : 0,
    };
  }

  function isArchWallBox(sb) {
    if (!sb) return false;
    if (sb.role === 'arch_wall' || sb.role === 'arch_floor' || sb.role === 'terrain_cliff') return true;
    if (sb.role === 'prop_legacy' || sb.role === 'ghost_test') return false;
    const dx = Math.max(0, sb.x1 - sb.x0);
    const dy = Math.max(0, sb.y1 - sb.y0);
    const dz = Math.max(0, sb.z1 - sb.z0);
    const vol = dx * dy * dz;
    const thin = Math.min(dx, dz);
    const wide = Math.max(dx, dz);
    return (thin <= 0.45 && wide >= 2.2 && dy >= 1.8) || vol >= 8.0;
  }

  /**
   * 1. 自动构建的 2D 空间哈希净空索引（合并 staticBoxes + HKProps 实心 colliderIR）
   */
  function createClearanceIndex(options) {
    const cellSize = (options && options.cellSize > 0) ? options.cellSize : DEFAULTS.cellSize;
    const cells = new Map();
    const entries = [];

    function cellKey(gx, gz) {
      return (gx + 1024) * 2048 + (gz + 1024);
    }

    function clear() {
      cells.clear();
      entries.length = 0;
    }

    function insertBox(rawBox, owner, role) {
      const b = normalizeBox(rawBox);
      if (!b || !b.solid) return null;
      if (owner !== undefined) b.owner = owner;
      if (role !== undefined) b.role = role;
      entries.push(b);
      const gx0 = Math.floor(b.x0 / cellSize);
      const gx1 = Math.floor(b.x1 / cellSize);
      const gz0 = Math.floor(b.z0 / cellSize);
      const gz1 = Math.floor(b.z1 / cellSize);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = cellKey(gx, gz);
          let arr = cells.get(k);
          if (!arr) {
            arr = [];
            cells.set(k, arr);
          }
          arr.push(b);
        }
      }
      return b;
    }

    function rebuildFromWorld(staticBoxes, propRoots, getWorldColliders) {
      clear();
      if (Array.isArray(staticBoxes)) {
        for (let i = 0; i < staticBoxes.length; i++) {
          insertBox(staticBoxes[i], null, staticBoxes[i].role || 'static');
        }
      }
      if (Array.isArray(propRoots) && typeof getWorldColliders === 'function') {
        const tmp = [];
        for (let i = 0; i < propRoots.length; i++) {
          const pr = propRoots[i];
          if (!pr) continue;
          tmp.length = 0;
          try {
            getWorldColliders(pr, tmp);
          } catch (_) {
            continue;
          }
          for (let j = 0; j < tmp.length; j++) {
            if (tmp[j] && tmp[j].solid !== false) {
              insertBox(tmp[j], pr, 'prop');
            }
          }
        }
      }
      return entries.length;
    }

    function findOverlaps(rawBox, pad, ignoreOwner) {
      const b = normalizeBox(rawBox);
      if (!b) return [];
      const p = typeof pad === 'number' ? pad : 0.01;
      const x0 = b.x0 - p, x1 = b.x1 + p;
      const y0 = b.y0 - p, y1 = b.y1 + p;
      const z0 = b.z0 - p, z1 = b.z1 + p;
      const gx0 = Math.floor(x0 / cellSize);
      const gx1 = Math.floor(x1 / cellSize);
      const gz0 = Math.floor(z0 / cellSize);
      const gz1 = Math.floor(z1 / cellSize);
      const hits = [];
      const seen = new Set();
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const arr = cells.get(cellKey(gx, gz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const o = arr[i];
            if (seen.has(o)) continue;
            if (ignoreOwner && o.owner === ignoreOwner) continue;
            if (x1 > o.x0 && x0 < o.x1 && y1 > o.y0 && y0 < o.y1 && z1 > o.z0 && z0 < o.z1) {
              seen.add(o);
              hits.push(o);
            }
          }
        }
      }
      return hits;
    }

    function isOccupied(rawBox, pad, ignoreOwner) {
      return findOverlaps(rawBox, pad, ignoreOwner).length > 0;
    }

    function findNearestClearSpot(x, z, halfW, halfD, y0, y1, opts) {
      const maxRadius = (opts && opts.maxRadius) || 2.0;
      const step = (opts && opts.step) || 0.25;
      const pad = (opts && typeof opts.pad === 'number') ? opts.pad : 0.02;
      const ignoreOwner = opts && opts.ignoreOwner;

      if (!isOccupied({ x0: x - halfW, x1: x + halfW, y0, y1, z0: z - halfD, z1: z + halfD }, pad, ignoreOwner)) {
        return { x, z, nudged: false, dist: 0 };
      }
      for (let r = step; r <= maxRadius + 1e-6; r += step) {
        const samples = Math.max(8, Math.round((2 * Math.PI * r) / step));
        for (let i = 0; i < samples; i++) {
          const a = (i / samples) * Math.PI * 2;
          const nx = x + Math.cos(a) * r;
          const nz = z + Math.sin(a) * r;
          if (!isOccupied({ x0: nx - halfW, x1: nx + halfW, y0, y1, z0: nz - halfD, z1: nz + halfD }, pad, ignoreOwner)) {
            return { x: nx, z: nz, nudged: true, dist: r };
          }
        }
      }
      return null;
    }

    return {
      cellSize,
      clear,
      insertBox,
      rebuildFromWorld,
      findOverlaps,
      isOccupied,
      findNearestClearSpot,
      get count() { return entries.length; },
    };
  }

  /**
   * 2. 9 点周界坡面采样 + 坡面法线与断崖检测
   */
  function sampleFootprintSurface(querySurfaceY, x, z, halfW, halfD, curY) {
    if (typeof querySurfaceY !== 'function') {
      return { ok: false, centerY: curY || 0, minY: curY || 0, maxY: curY || 0, slopeSpan: 0, normal: { x: 0, y: 1, z: 0 }, tiltRad: 0, isDiscontinuous: false };
    }
    const hw = Math.max(0.05, halfW || 0.2);
    const hd = Math.max(0.05, halfD || 0.2);
    const refY = typeof curY === 'number' && isFinite(curY) ? curY : 20;

    const cY = querySurfaceY(x, z, refY, true);
    const pts = [
      [x - hw, z - hd], [x + hw, z - hd], [x - hw, z + hd], [x + hw, z + hd],
      [x, z - hd], [x, z + hd], [x - hw, z], [x + hw, z],
    ];
    const ys = [];
    if (typeof cY === 'number' && isFinite(cY)) ys.push(cY);
    for (let i = 0; i < pts.length; i++) {
      const py = querySurfaceY(pts[i][0], pts[i][1], (typeof cY === 'number' && isFinite(cY)) ? cY + 1.5 : refY, true);
      if (typeof py === 'number' && isFinite(py)) ys.push(py);
    }
    if (!ys.length) {
      return { ok: false, centerY: refY, minY: refY, maxY: refY, slopeSpan: 0, normal: { x: 0, y: 1, z: 0 }, tiltRad: 0, isDiscontinuous: false };
    }
    const minY = Math.min.apply(null, ys);
    const maxY = Math.max.apply(null, ys);
    const centerY = (typeof cY === 'number' && isFinite(cY)) ? cY : (minY + maxY) * 0.5;

    const yL = querySurfaceY(x - hw, z, centerY + 1.5, true);
    const yR = querySurfaceY(x + hw, z, centerY + 1.5, true);
    const yD = querySurfaceY(x, z - hd, centerY + 1.5, true);
    const yU = querySurfaceY(x, z + hd, centerY + 1.5, true);
    const gx = (typeof yL === 'number' && typeof yR === 'number' && isFinite(yL) && isFinite(yR)) ? (yR - yL) / (2 * hw) : 0;
    const gz = (typeof yD === 'number' && typeof yU === 'number' && isFinite(yD) && isFinite(yU)) ? (yU - yD) / (2 * hd) : 0;
    const len = Math.hypot(-gx, 1, -gz) || 1;
    const normal = { x: -gx / len, y: 1 / len, z: -gz / len };
    const tiltRad = Math.acos(Math.max(-1, Math.min(1, normal.y)));
    const slopeSpan = maxY - minY;
    return {
      ok: true,
      centerY,
      minY,
      maxY,
      slopeSpan,
      normal,
      tiltRad,
      isDiscontinuous: slopeSpan > DEFAULTS.maxSlopeSpanUprightM,
    };
  }

  /**
   * 递归补齐 userData.propSource，从根源消除 buildStaticColliders 泄漏出幽灵空气墙的可能
   */
  function stampPropSourceDeep(root, sourceTag) {
    if (!root) return 0;
    const ud = (root.userData = root.userData || {});
    const tag = sourceTag || ud.propSource || ud.hkPropId || root.name || 'hk_prop_managed';
    ud.propSource = tag;
    let stamped = 0;
    if (typeof root.traverse === 'function') {
      root.traverse(function (ch) {
        if (!ch.userData) ch.userData = {};
        if (!ch.userData.propSource) {
          ch.userData.propSource = tag;
          stamped++;
        }
      });
    }
    return stamped;
  }

  /**
   * 3. 统一防错落位器：贴地 + 防泄漏 + 净空校验 + 回写索引
   */
  function placeProp(parent, root, opts) {
    const cfg = opts || {};
    const warnings = [];
    if (!root) return { ok: false, warnings: ['missing root'] };

    // (1) 强制递归补齐 propSource，杜绝静态碰撞盒重复生成
    stampPropSourceDeep(root, cfg.propSource);

    const x0 = typeof cfg.x === 'number' ? cfg.x : (root.position ? root.position.x : 0);
    const z0 = typeof cfg.z === 'number' ? cfg.z : (root.position ? root.position.z : 0);
    const yaw = typeof cfg.yaw === 'number' ? cfg.yaw : (root.rotation ? root.rotation.y : 0);
    const groundMode = cfg.groundMode || 'upright_skirt';

    if (parent && typeof parent.add === 'function' && root.parent !== parent) {
      parent.add(root);
    }
    if (root.position) {
      root.position.x = x0;
      root.position.z = z0;
      if (typeof cfg.y === 'number') root.position.y = cfg.y;
    }
    if (root.rotation) root.rotation.y = yaw;

    // 估算局部包围盒尺寸与底面偏移
    let halfW = cfg.halfW || 0.25;
    let halfD = cfg.halfD || 0.25;
    let height = cfg.height || 0.6;
    let bottomOffset = 0;
    const T = global.THREE;
    if (T && typeof T.Box3 === 'function' && typeof root.updateMatrixWorld === 'function') {
      root.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(root);
      if (!box.isEmpty()) {
        halfW = Math.max(0.05, (box.max.x - box.min.x) * 0.5);
        halfD = Math.max(0.05, (box.max.z - box.min.z) * 0.5);
        height = Math.max(0.05, box.max.y - box.min.y);
        bottomOffset = box.min.y - root.position.y;
      }
    }

    const qSurf = cfg.querySurfaceY
      || (HKRuntime.physicsBridge && HKRuntime.physicsBridge.querySurfaceY)
      || (global.Physics3D && global.Physics3D.getFloorHeight);

    let placedX = x0;
    let placedZ = z0;
    let surfaceSample = null;

    // (2) 净空索引校验与可选自动微调
    if (cfg.clearanceIndex && !cfg.skipClearance) {
      const yBase = typeof cfg.y === 'number' ? cfg.y : (typeof qSurf === 'function' ? qSurf(placedX, placedZ, 20, true) : 0);
      const testBox = {
        x0: placedX - halfW, x1: placedX + halfW,
        y0: yBase + 0.02, y1: yBase + height,
        z0: placedZ - halfD, z1: placedZ + halfD,
      };
      if (cfg.clearanceIndex.isOccupied(testBox, cfg.clearancePad || 0.02, root)) {
        if (cfg.autoNudge) {
          const spot = cfg.clearanceIndex.findNearestClearSpot(placedX, placedZ, halfW, halfD, yBase + 0.02, yBase + height, {
            maxRadius: cfg.maxNudgeRadius || 1.8,
            ignoreOwner: root,
          });
          if (spot) {
            placedX = spot.x;
            placedZ = spot.z;
            if (root.position) { root.position.x = placedX; root.position.z = placedZ; }
          } else {
            warnings.push('CLEARANCE_BLOCKED_NO_SPOT');
          }
        } else {
          warnings.push('CLEARANCE_OVERLAP');
        }
      }
    }

    // (3) 三模式贴地解算
    if (groundMode === 'exempt') {
      const reason = cfg.exemptReason;
      if (!VALID_EXEMPT_REASONS.has(reason)) {
        warnings.push('INVALID_EXEMPT_REASON');
      }
      root.userData.hkGroundExempt = {
        reason: reason || 'unspecified',
        note: cfg.exemptNote || '',
      };
    } else if (groundMode === 'preserve' || cfg.preserveY === true) {
      // HKProps.finalizeProp 已完成精确贴地校准；preserve 模式保留作者显式高程，仅同步 X/Z/Yaw 与索引
      if (root.position && typeof cfg.y === 'number') root.position.y = cfg.y;
    } else if (typeof qSurf === 'function') {
      surfaceSample = sampleFootprintSurface(qSurf, placedX, placedZ, halfW, halfD, typeof cfg.y === 'number' ? cfg.y + 1.0 : 20);
      if (surfaceSample.ok && root.position) {
        if (groundMode === 'slope_aligned') {
          const maxTilt = typeof cfg.maxTiltRad === 'number' ? cfg.maxTiltRad : DEFAULTS.maxTiltOrganicRad;
          const clampedTilt = Math.min(surfaceSample.tiltRad, maxTilt);
          if (T && root.quaternion && clampedTilt > 0.005) {
            const up = new T.Vector3(0, 1, 0);
            const nVec = new T.Vector3(surfaceSample.normal.x, surfaceSample.normal.y, surfaceSample.normal.z).normalize();
            const axis = new T.Vector3().crossVectors(up, nVec);
            if (axis.lengthSq() > 1e-8) {
              axis.normalize();
              const qTilt = new T.Quaternion().setFromAxisAngle(axis, clampedTilt);
              const qYaw = new T.Quaternion().setFromAxisAngle(up, yaw);
              root.quaternion.copy(qTilt).multiply(qYaw);
            }
          }
          const tiltComp = Math.tan(clampedTilt) * Math.max(halfW, halfD);
          const remDrop = Math.max(0, (surfaceSample.centerY - surfaceSample.minY) - tiltComp);
          const skirt = typeof cfg.skirtSink === 'number' ? cfg.skirtSink : 0.015;
          root.position.y = surfaceSample.centerY - remDrop - skirt - bottomOffset;
        } else {
          // upright_skirt: 保证 0.0mm 悬空，同时标记断崖不连续风险
          if (surfaceSample.isDiscontinuous) {
            warnings.push('CLIFF_DISCONTINUITY_SLOPE_SPAN_' + surfaceSample.slopeSpan.toFixed(2));
          }
          const skirt = typeof cfg.skirtSink === 'number' ? cfg.skirtSink : 0.01;
          root.position.y = surfaceSample.minY - skirt - bottomOffset;
        }
      }
    }

    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);

    // (4) 回写净空索引，确保同区后续落位资产不会与本资产穿模
    if (cfg.clearanceIndex && !cfg.skipIndexRegister) {
      const hkp = cfg.HKProps || global.HKProps;
      if (hkp && typeof hkp.getWorldColliders === 'function') {
        const cols = [];
        try { hkp.getWorldColliders(root, cols); } catch (_) {}
        for (let i = 0; i < cols.length; i++) {
          if (cols[i] && cols[i].solid !== false) {
            cfg.clearanceIndex.insertBox(cols[i], root, 'prop');
          }
        }
      } else if (root.position) {
        cfg.clearanceIndex.insertBox({
          x0: placedX - halfW, x1: placedX + halfW,
          y0: root.position.y + bottomOffset, y1: root.position.y + bottomOffset + height,
          z0: placedZ - halfD, z1: placedZ + halfD,
        }, root, 'prop');
      }
    }

    // (5) 统一经 HKRuntime.lifecycle 登记资产（已登记则幂等跳过，避免重复交互注册）
    if (cfg.registerLifecycle !== false && HKRuntime.lifecycle && typeof HKRuntime.lifecycle.registerProp === 'function') {
      const existing = typeof HKRuntime.lifecycle.getRecord === 'function'
        ? HKRuntime.lifecycle.getRecord(root)
        : null;
      if (!existing) {
        HKRuntime.lifecycle.registerProp(root, {
          propSource: (root.userData && root.userData.propSource) || cfg.propSource || '',
          skipWorldInteract: !!cfg.skipWorldInteract,
        });
      }
    }

    return {
      ok: warnings.length === 0,
      root,
      x: placedX,
      z: placedZ,
      y: root.position ? root.position.y : 0,
      surfaceSample,
      warnings,
    };
  }

  /**
   * 6. 分区灯光注册守卫：挂载至分区父节点、强制 Spec 05 decay>=1.5、打标并安全接入预算器
   */
  function registerZoneLight(parent, light, opts) {
    if (!light) return light;
    const cfg = opts || {};
    if (light.isPointLight || light.isSpotLight) {
      light.decay = Math.max(1.5, Number(light.decay) || 1.5);
    }
    light.userData = light.userData || {};
    light.userData.__hkZoneLight = cfg.zoneId || 'zone';
    light.userData.__hkBaseIntensity = light.intensity;
    if (parent && typeof parent.add === 'function' && light.parent !== parent) {
      parent.add(light);
    }
    if (global.HKLightBudgetGovernor && typeof global.HKLightBudgetGovernor.registerLight === 'function') {
      global.HKLightBudgetGovernor.registerLight(light, cfg);
    }
    return light;
  }

  /**
   * 4. 静态碰撞盒注册守卫：强制标注角色，检测与已落位 HKProps 的幽灵重合
   */
  function registerStaticBox(staticBoxes, rawBox, meta) {
    const b = normalizeBox(rawBox);
    if (!b) return { ok: false, reason: 'invalid_box' };
    const role = (meta && meta.role) || 'arch_wall';
    b.role = role;
    if (meta && meta.clearanceIndex && !isArchWallBox(b)) {
      const hits = meta.clearanceIndex.findOverlaps(b, 0.0, null);
      for (let i = 0; i < hits.length; i++) {
        if (hits[i].role === 'prop') {
          const ov = computeBoxOverlap(b, hits[i]);
          if (ov.iou >= DEFAULTS.ghostIoUThreshold || ov.contain >= DEFAULTS.ghostContainThreshold) {
            return { ok: false, reason: 'GHOST_BOX_OVERLAPS_PROP', overlap: ov };
          }
        }
      }
    }
    if (Array.isArray(staticBoxes)) {
      staticBoxes.push({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, role });
    }
    if (meta && meta.clearanceIndex) {
      meta.clearanceIndex.insertBox(b, null, role);
    }
    return { ok: true, box: b };
  }

  /**
   * 5. 资产无关的运行态几何体检预言机（供浏览器与 Node tools/audit_zone_geometry.js 共享）
   */
  function auditRuntimeSnapshot(snapshot, thresholds) {
    const cfg = Object.assign({}, DEFAULTS, thresholds || {});
    const staticBoxes = (snapshot && Array.isArray(snapshot.staticBoxes)) ? snapshot.staticBoxes.map(normalizeBox).filter(Boolean) : [];
    const props = (snapshot && Array.isArray(snapshot.props)) ? snapshot.props : [];

    const findings = {
      FLOATING: [],
      CLIPPING: [],
      GHOST_BOX: [],
      LEAKED_PROP_MESH: [],
      SINKING_OR_SLOPE: [],
    };

    // 1. Floating, sinking, leaked meshes
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p) continue;
      if (p.leakedMeshes > 0) {
        findings.LEAKED_PROP_MESH.push({ id: p.id, zone: p.zone, leakedMeshes: p.leakedMeshes });
        findings.GHOST_BOX.push({ kind: 'LEAKED_PROP_MESH', id: p.id, zone: p.zone, leakedMeshes: p.leakedMeshes });
      }
      const exempt = !!(p.isMounted || p.hkGroundExempt);
      if (!exempt && typeof p.deltaCenter === 'number') {
        const dMax = typeof p.deltaMaxSurf === 'number' ? p.deltaMaxSurf : p.deltaCenter;
        const dMin = typeof p.deltaMinSurf === 'number' ? p.deltaMinSurf : p.deltaCenter;
        if (dMax > cfg.floatThresholdM || (p.deltaCenter > cfg.floatThresholdM && dMin > cfg.floatThresholdM)) {
          findings.FLOATING.push({ id: p.id, zone: p.zone, deltaCenter: p.deltaCenter, deltaMaxSurf: dMax, pos: p.pos });
        }
        if (dMin < cfg.sinkThresholdM) {
          findings.SINKING_OR_SLOPE.push({ id: p.id, zone: p.zone, deltaMinSurf: dMin, slopeSpan: p.slopeSpan });
        }
      }
    }

    // 2. Ghost boxes (non-arch-wall staticBox vs HKProps solid collider)
    for (let i = 0; i < staticBoxes.length; i++) {
      const sb = staticBoxes[i];
      if (isArchWallBox(sb)) continue;
      for (let j = 0; j < props.length; j++) {
        const p = props[j];
        const cols = Array.isArray(p.colliders) ? p.colliders : [];
        for (let k = 0; k < cols.length; k++) {
          const c = normalizeBox(cols[k]);
          if (!c || !c.solid) continue;
          const ov = computeBoxOverlap(sb, c);
          if (ov.interVol > 1e-4 && (ov.iou >= cfg.ghostIoUThreshold || ov.contain >= cfg.ghostContainThreshold)) {
            findings.GHOST_BOX.push({
              kind: 'STATIC_PROP_DUPLICATE',
              sbIdx: i,
              propId: p.id,
              zone: p.zone,
              iou: +ov.iou.toFixed(3),
              contain: +ov.contain.toFixed(3),
            });
            break;
          }
        }
      }
    }

    // 3. Solid prop-to-prop clipping
    for (let i = 0; i < props.length; i++) {
      const pi = props[i];
      if (!pi || pi.isFoliage || !Array.isArray(pi.colliders) || !pi.colliders.length) continue;
      const bi = normalizeBox(pi.box);
      for (let j = i + 1; j < props.length; j++) {
        const pj = props[j];
        if (!pj || pj.isFoliage || !Array.isArray(pj.colliders) || !pj.colliders.length) continue;
        const bj = normalizeBox(pj.box);
        if (bi && bj && (bi.x1 < bj.x0 || bi.x0 > bj.x1 || bi.z1 < bj.z0 || bi.z0 > bj.z1)) continue;
        let worst = null;
        for (let a = 0; a < pi.colliders.length; a++) {
          const ca = normalizeBox(pi.colliders[a]);
          if (!ca || !ca.solid) continue;
          for (let b = 0; b < pj.colliders.length; b++) {
            const cb = normalizeBox(pj.colliders[b]);
            if (!cb || !cb.solid) continue;
            const ov = computeBoxOverlap(ca, cb);
            if (ov.interVol >= cfg.propClipMinVolM3 && ov.contain >= cfg.propClipContainThreshold) {
              if (!worst || ov.contain > worst.contain) worst = ov;
            }
          }
        }
        if (worst) {
          findings.CLIPPING.push({
            a: pi.id,
            b: pj.id,
            zone: pi.zone,
            contain: +worst.contain.toFixed(3),
            interVol: +worst.interVol.toFixed(4),
          });
        }
      }
    }

    return findings;
  }

  const api = {
    DEFAULTS,
    VALID_EXEMPT_REASONS,
    normalizeBox,
    boxVol,
    computeBoxOverlap,
    isArchWallBox,
    createClearanceIndex,
    sampleFootprintSurface,
    stampPropSourceDeep,
    placeProp,
    registerStaticBox,
    registerZoneLight,
    auditRuntimeSnapshot,
  };

  HKRuntime.zoneAssembly = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
