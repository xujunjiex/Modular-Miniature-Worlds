// ============================================================================
// Hikari-cho Pack 03 (foliage_erosion) Pure Physical Interaction & Collision v4
// Spec: 00_GLOBAL_SPEC.md v4.4 + 02_SPECIAL_FOLIAGE_SPEC.md v2.3
//       + 04_SPECIAL_INTERACTION_SPEC.md v4.0
//
// v4 Fixes:
// 1. wildShrub / wildRoseBush: 100% walk-through with movement damping (ZERO solid
//    blocking crown!), rigid aPivot leaves (0% stretch), arc-length branch bend.
// 2. Real falling leaves (uBrushDrop): land all the way to y=0.012m at 100% size,
//    rest on ground for 2.5s before fading out, then bare branch -> sprout regrow.
// 3. bioMushrooms: PER-MUSHROOM independent cap wobble & localized spore puff
//    (ONLY the touched cap(s) wobble; untouched mushrooms stay completely still!).
// 4. heroTrees: reliable trunk bump detection + unmistakable damped tree-impact
//    recoil (rooted at y=0) + built-in uGustImpulse & real 3D fallingLeaves!
// 5. wallVinesAndIvy: solid studio_ref_wall collision + uWallPlane anti-clip.
// ============================================================================
(function () {
  const T = window.THREE;
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function _getStudioElectronic(root) {
    const ud = root && root.userData;
    if (ud) {
      if (ud.electronic) return ud.electronic;
      if (ud.electronicInteract) return ud.electronicInteract;
      if (ud.electronicFX) return ud.electronicFX;
    }
    const proto = window.HKRuntime && window.HKRuntime.protocols;
    if (proto && typeof proto.getCanonicalElectronic === 'function' && root && root.userData) {
      return proto.getCanonicalElectronic(root.userData);
    }
    return null;
  }
  function _findRefWall(root) {
    let sc = (root && root.parent && root.parent.isScene) ? root.parent : null;
    if (!sc && root) {
      let top = root;
      while (top && top.parent) top = top.parent;
      if (top && top.isScene) sc = top;
    }
    if (!sc) sc = window.scene || (window.HKRuntime && window.HKRuntime.host && window.HKRuntime.host.scene) || null;
    if (sc && typeof sc.getObjectByName === 'function') return sc.getObjectByName('studio_ref_wall');
    return null;
  }

  const SPORE_GEO = new T.IcosahedronGeometry(0.0085, 0);

  function getFoliageProfile(propId, variant, opts) {
    if (propId === 'groundFlora') {
      if (variant === 'moss') {
        return { tier: 'micro', moveMult: 1.0, canBrushDrop: false, maxBend: 0.0, archetype: 0, yTop: 0.12 };
      }
      if (variant === 'dandelion') {
        return { tier: 'soft_brush', moveMult: 0.90, canBrushDrop: true, maxBend: 0.82, archetype: 0, yTop: 0.45 };
      }
      if (variant === 'wildShrub') {
        // Walk-through soft brush with damping (NO solid blocking!)
        return { tier: 'soft_brush', moveMult: 0.68, canBrushDrop: true, maxBend: 0.35, archetype: 0, yTop: 1.05 };
      }
      if (variant === 'fern') {
        return { tier: 'soft_brush', moveMult: 0.86, canBrushDrop: false, maxBend: 0.86, archetype: 0, yTop: 0.65 };
      }
      // grassTuft
      return { tier: 'soft_brush', moveMult: 0.86, canBrushDrop: false, maxBend: 0.90, archetype: 0, yTop: 0.55 };
    }
    if (propId === 'wallVinesAndIvy') {
      if (variant === 'hangingCurtain') {
        return { tier: 'soft_brush', moveMult: 0.86, canBrushDrop: true, maxBend: 0.72, archetype: 2, yTop: 2.24, wallMode: 'back' };
      }
      if (variant === 'cornerWrap') {
        return { tier: 'soft_brush', moveMult: 0.94, canBrushDrop: true, maxBend: 0.22, archetype: 1, yTop: 2.6, wallMode: 'corner' };
      }
      return { tier: 'soft_brush', moveMult: 0.94, canBrushDrop: true, maxBend: 0.22, archetype: 1, yTop: 2.6, wallMode: 'flat' };
    }
    if (propId === 'riverbankProps') {
      if (variant === 'driftwood') {
        return { tier: 'solid', moveMult: 1.0, canBrushDrop: false, maxBend: 0.0, archetype: 0, yTop: 0.5 };
      }
      if (variant === 'wildRoseBush') {
        // Walk-through with damping (NO solid blocking!)
        return { tier: 'soft_brush', moveMult: 0.65, canBrushDrop: true, maxBend: 0.38, archetype: 0, yTop: 1.15 };
      }
      return { tier: 'soft_brush', moveMult: 0.78, canBrushDrop: false, maxBend: 0.90, archetype: 0, yTop: 1.75 };
    }
    if (propId === 'bioMushrooms') {
      const isBio = !(opts && opts.mode === 'normal');
      return { tier: 'micro', moveMult: 0.92, isMushroom: true, isBio, canBrushDrop: false, maxBend: 0.0, archetype: 0, yTop: 0.4 };
    }
    if (propId === 'heroTrees') {
      return { tier: 'solid', moveMult: 1.0, isTree: true, canBrushDrop: false, maxBend: 0.0, archetype: 0, yTop: 4.0 };
    }
    return { tier: 'micro', moveMult: 1.0, canBrushDrop: false, maxBend: 0.0, archetype: 0, yTop: 1.0 };
  }

  class FoliagePhysicsController {
    constructor(root, propId, variant, opts) {
      this.root = root;
      this.propId = propId;
      this.variant = variant;
      this.opts = opts || {};
      this.profile = getFoliageProfile(propId, variant, opts);

      this._brushDropCd = 0;
      this._trunkBumpCd = 0;
      this._insideBrush = false;

      // Tree impact damped recoil state (rooted at y=0, zero root lift!)
      this._treeRecoilT = 0;
      this._treeRecoilAmp = 0;
      this._treeRecoilDx = 1;
      this._treeRecoilDz = 0;

      // Telemetry for automated QA verification
      this._realDropTriggers = 0;
      this._trunkBumps = 0;
      this._sporesSpawned = 0;
      this._wobbledCapCount = 0;

      // Lightweight spore pool ONLY for bioMushrooms (never fake leaves!)
      this.spores = [];
      this.sporeGroup = new T.Group();
      this.sporeGroup.name = 'mushroomSporeCloud';
      root.add(this.sporeGroup);

      // Per-mushroom individual cap tracking (so ONLY touched caps wobble!)
      this._capItems = [];
      if (this.profile.isMushroom) {
        const capsGroup = root.getObjectByName('mushroom_caps') || root;
        const _box = new T.Box3();
        const _ctr = new T.Vector3();
        capsGroup.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (o.name && o.name.toLowerCase().includes('outline')) return;
          o.geometry.computeBoundingBox();
          _box.copy(o.geometry.boundingBox);
          _box.getCenter(_ctr);
          // Store local center inside mesh space
          this._capItems.push({
            mesh: o,
            localCenter: _ctr.clone(),
            baseScale: o.scale.clone(),
            baseRotX: o.rotation.x,
            baseRotZ: o.rotation.z,
            amp: 0,
            phase: 0,
            cd: 0,
          });
        });
      }

      this._ensureColliders();
      this._syncShaderConfigs();
    }

    _ensureColliders() {
      const root = this.root;
      if (!root.userData) root.userData = {};
      if (!Array.isArray(root.userData.colliders)) root.userData.colliders = [];
      const cols = root.userData.colliders;

      if (this.propId === 'heroTrees') {
        const hasSolid = cols.some((c) => c && c.kind === 'solid');
        if (!hasSolid) {
          const rMap = { ginkgo: 0.28, pine: 0.24, sakura: 0.26, autumnMaple: 0.22, deadTree: 0.25 };
          cols.push(HKP.colliderCylinder('tree_trunk_solid', [0, 0, 0], [0, 1.95, 0], rMap[this.variant] || 0.25, { kind: 'solid' }));
        }
      } else if (this.propId === 'riverbankProps' && this.variant === 'driftwood') {
        const hasSolid = cols.some((c) => c && (c.kind === 'solid' || c.kind === 'climbable'));
        if (!hasSolid) {
          root.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(root);
          const sz = box.getSize(new T.Vector3());
          cols.push({
            id: 'driftwood_solid', kind: sz.y <= 0.45 ? 'climbable' : 'solid', shape: 'obb',
            box: [box.min.x, box.max.x, Math.max(0, box.min.y), box.max.y, box.min.z, box.max.z],
          });
        }
      } else if (this.propId === 'riverbankProps' && this.variant !== 'driftwood') {
        const hasTrig = cols.some((c) => c && c.kind === 'trigger');
        if (!hasTrig) {
          const r = this.variant === 'wildRoseBush' ? 0.68 : 0.64;
          const h = this.variant === 'wildRoseBush' ? 1.15 : 1.38;
          cols.push(HKP.colliderCylinder(`${this.variant}_brush`, [0, 0, 0], [0, h, 0], r, { kind: 'trigger' }));
        }
      } else if (this.propId === 'bioMushrooms' && this.variant === 'sporeLog') {
        const hasSolid = cols.some((c) => c && (c.kind === 'solid' || c.kind === 'climbable'));
        if (!hasSolid) {
          cols.push(HKP.colliderCylinder('spore_log_base', [-0.36, 0.14, 0], [0.36, 0.14, 0], 0.16, { kind: 'climbable' }));
        }
      }
      // NOTE: wildShrub & wildRoseBush intentionally have NO solid blocking collider so player walks cleanly through!
    }

    _syncShaderConfigs() {
      const wx = window.HKWeatherUniforms;
      if (!wx) return;
      if (!wx.uFoliageCfg) wx.uFoliageCfg = { value: new T.Vector4(0.35, 0.0, 1.0, 1.0) };
      if (!wx.uWallPlane) wx.uWallPlane = { value: new T.Vector4(0, 1, -99, 0) };
      if (!wx.uPlayerVel) wx.uPlayerVel = { value: new T.Vector4(0, 0, 0, 0) };

      const root = this.root;
      root.updateMatrixWorld(true);
      const wp = new T.Vector3();
      root.getWorldPosition(wp);

      const yTopWorld = this.profile.archetype === 2 ? (wp.y + this.profile.yTop) : this.profile.yTop;
      wx.uFoliageCfg.value.set(this.profile.maxBend, this.profile.archetype, yTopWorld, 1.0);

      let wallSet = false;
      if (this.profile.wallMode) {
        const refWall = _findRefWall(root);
        if (refWall && refWall.visible) {
          refWall.updateMatrixWorld(true);
          if (this.profile.wallMode === 'corner') {
            const rwp = new T.Vector3();
            refWall.getWorldPosition(rwp);
            wx.uWallPlane.value.set(rwp.x, rwp.z, -0.015, 2.0);
            wallSet = true;
          } else if (this.profile.wallMode === 'back') {
            const rwp = new T.Vector3();
            refWall.getWorldPosition(rwp);
            wx.uWallPlane.value.set(0.0, 1.0, rwp.z - 0.14, 1.0);
            wallSet = true;
          } else {
            const wb = new T.Box3().setFromObject(refWall);
            const planeZ = wb.max.z - 0.004;
            wx.uWallPlane.value.set(0.0, 1.0, planeZ, 1.0);
            wallSet = true;
          }
        }
      }
      if (!wallSet) {
        wx.uWallPlane.value.set(0, 1, -99, 0);
      }
    }

    _spawnMushroomSpores(lx, ly, lz, count) {
      const isBio = this.profile.isBio;
      const colors = isBio ? [0x6ef7ff, 0x4de6c8, 0xa8ffff] : [0xc8b48c, 0xa8926a];
      for (let i = 0; i < count; i++) {
        const mat = new T.MeshToonMaterial({
          color: colors[i % colors.length],
          emissive: isBio ? 0x45e8e0 : 0x000000,
          emissiveIntensity: isBio ? 0.9 : 0,
          transparent: true,
          opacity: 0.9,
        });
        const m = new T.Mesh(SPORE_GEO, mat);
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.08;
        m.position.set(lx + Math.cos(a) * r, ly + 0.02 + Math.random() * 0.05, lz + Math.sin(a) * r);
        this.sporeGroup.add(m);
        this.spores.push({
          mesh: m, mat,
          vx: Math.cos(a) * 0.12, vy: 0.18 + Math.random() * 0.20, vz: Math.sin(a) * 0.12,
          phase: Math.random() * Math.PI * 2, age: 0, maxAge: 2.0 + Math.random() * 0.9,
        });
        this._sporesSpawned++;
      }
    }

    update(dt, px, py, pz, vx, vz, pRadius) {
      const clampedDt = Math.min(0.05, Math.max(0.001, dt));
      if (this._brushDropCd > 0) this._brushDropCd = Math.max(0, this._brushDropCd - clampedDt);
      if (this._trunkBumpCd > 0) this._trunkBumpCd = Math.max(0, this._trunkBumpCd - clampedDt);

      const pSpd = Math.hypot(vx, vz);
      this._syncShaderConfigs();
      const wx = window.HKWeatherUniforms;
      if (wx && wx.uPlayerVel) {
        wx.uPlayerVel.value.set(vx, vz, pSpd, Math.atan2(vz, vx));
      }

      const root = this.root;

      // HeroTree uses 100% GPU uTreeImpact cantilever + leaf-rustle shader (ZERO root.rotation so soil/roots stay rock-solid!)
      if (this.profile.isTree && this._treeRecoilT > 0) {
        this._treeRecoilT = Math.max(0, this._treeRecoilT - clampedDt);
      }

      // Update mushroom spores
      for (let i = this.spores.length - 1; i >= 0; i--) {
        const s = this.spores[i];
        s.age += clampedDt;
        if (s.age >= s.maxAge) {
          this.sporeGroup.remove(s.mesh);
          s.mat.dispose();
          this.spores.splice(i, 1);
          continue;
        }
        s.mesh.position.x += (s.vx + Math.sin(s.age * 4.0 + s.phase) * 0.12) * clampedDt;
        s.mesh.position.y += s.vy * clampedDt;
        s.mesh.position.z += (s.vz + Math.cos(s.age * 3.6 + s.phase) * 0.12) * clampedDt;
        const f = s.age / s.maxAge;
        s.mat.opacity = f > 0.6 ? Math.max(0, 1 - (f - 0.6) / 0.4) : 0.9;
      }

      root.updateMatrixWorld(true);
      const invRoot = new T.Matrix4().copy(root.matrixWorld).invert();
      const lp = new T.Vector3(px, py, pz).applyMatrix4(invRoot);

      // Localized per-mushroom GPU hit (28cm radius -> ONLY the single touched mushroom cap wobbles!)
      if (this.profile.isMushroom) {
        if (this._mushHitCd > 0) this._mushHitCd = Math.max(0, this._mushHitCd - clampedDt);
        if (pSpd > 0.15 && (!this._mushHitCd || this._mushHitCd <= 0)) {
          const capsGroup = root.getObjectByName('mushroom_caps') || root;
          const _cb = new T.Box3().setFromObject(capsGroup);
          const clX = Math.max(_cb.min.x, Math.min(px, _cb.max.x));
          const clY = (_cb.min.y + _cb.max.y) * 0.5;
          const clZ = Math.max(_cb.min.z, Math.min(pz, _cb.max.z));
          const dXZ = Math.hypot(clX - px, clZ - pz);
          if (dXZ <= pRadius + 0.32) {
            this._mushHitCd = 2.4;
            this._wobbledCapCount++;
            if (wx) {
              if (!wx.uMushroomHit) wx.uMushroomHit = { value: new T.Vector4(0, -99, 0, -99) };
              const nowT = wx.uWindTime ? wx.uWindTime.value : 0;
              wx.uMushroomHit.value.set(clX, clY, clZ, nowT);
            }
            const lSpore = new T.Vector3(clX, clY, clZ).applyMatrix4(invRoot);
            this._spawnMushroomSpores(lSpore.x, lSpore.y, lSpore.z, 5);
          }
        }
      }

      // HeroTree trunk bump: Sprint (Shift+WASD, pSpd >= 4.0) = full 3-stage async wave + leaf shower;
      // Normal walk bump (pSpd < 4.0) = subtle 0.25x micro-rustle only!
      if (this.profile.isTree) {
        const trunkDist = Math.hypot(lp.x, lp.z);
        const isSprint = pSpd >= 4.0;
        if (trunkDist <= pRadius + 0.62 && pSpd >= 0.35 && (this._trunkBumpCd <= 0 || (isSprint && !this._lastBumpWasSprint))) {
          this._lastBumpWasSprint = isSprint;
          this._trunkBumpCd = isSprint ? 2.4 : 1.6;
          this._trunkBumps++;
          const dirLen = Math.max(0.01, Math.hypot(vx, vz));
          this._treeRecoilDx = vx / dirLen;
          this._treeRecoilDz = vz / dirLen;
          this._treeRecoilT = isSprint ? 2.6 : 1.2;
          if (wx) {
            if (!wx.uTreeImpact) wx.uTreeImpact = { value: new T.Vector4(1, 0, -99, 0) };
            const nowT = wx.uWindTime ? wx.uWindTime.value : 0;
            wx.uTreeImpact.value.set(this._treeRecoilDx, this._treeRecoilDz, nowT, isSprint ? 1.0 : 0.25);
          }
          // Full leaf shower ONLY on heavy sprint impact!
          if (isSprint) {
            const el = _getStudioElectronic(root);
            if (el) {
              try { if (typeof el.trigger === 'function') el.trigger(); else if (typeof el.onTrigger === 'function') el.onTrigger(el); } catch (_) {}
            }
          }
        }
        return { moveMult: 1.0, insideBrush: false };
      }

      const cols = (root.userData && Array.isArray(root.userData.colliders)) ? root.userData.colliders : [];
      if (cols.length === 0) return { moveMult: 1.0, insideBrush: false };

      let insideBrush = false;
      let moveMult = 1.0;

      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        if (!col || col.kind !== 'trigger') continue;
        let hit = false;
        if (col.shape === 'cylinder' || col.shape === 'capsule') {
          const p0 = col.p0 || col.a, p1 = col.p1 || col.b;
          if (!p0 || !p1) continue;
          const rad = (col.radius != null ? col.radius : (col.r || 0.45)) + pRadius * 0.9;
          const minY = Math.min(p0[1], p1[1]) - 0.15;
          const maxY = Math.max(p0[1], p1[1]) + 0.35;
          if (lp.y + 1.65 >= minY && lp.y <= maxY) {
            const cx = (p0[0] + p1[0]) * 0.5, cz = (p0[2] + p1[2]) * 0.5;
            if (Math.hypot(lp.x - cx, lp.z - cz) <= rad) hit = true;
          }
        } else if (col.shape === 'obb' && Array.isArray(col.box) && col.box.length === 6) {
          const [bx0, bx1, by0, by1, bz0, bz1] = col.box;
          const pad = pRadius * 0.95;
          if (lp.x >= bx0 - pad && lp.x <= bx1 + pad && lp.z >= bz0 - pad && lp.z <= bz1 + pad && lp.y + 1.65 >= by0 && lp.y <= by1 + 0.35) {
            hit = true;
          }
        }
        if (hit) {
          insideBrush = true;
          moveMult = Math.min(moveMult, this.profile.moveMult);
        }
      }

      // STRICT speed gate (> 0.15 m/s): standing still NEVER triggers leaf drop!
      if (insideBrush && pSpd > 0.15) {
        if (this.profile.canBrushDrop && this._brushDropCd <= 0) {
          this._brushDropCd = 6.5;
          this._realDropTriggers++;
          if (wx) {
            if (!wx.uBrushDrop) wx.uBrushDrop = { value: new T.Vector4(0, 0, -99, 0) };
            const nowT = wx.uWindTime ? wx.uWindTime.value : 0;
            wx.uBrushDrop.value.set(px, pz, nowT, 1.0);
          }
        }
        if (!this._insideBrush && this.propId === 'riverbankProps' && this.variant !== 'driftwood') {
          const el = _getStudioElectronic(root);
          if (el) {
            try { if (typeof el.trigger === 'function') el.trigger(); else if (typeof el.onTrigger === 'function') el.onTrigger(el); } catch (_) {}
          }
        }
      }
      this._insideBrush = insideBrush;
      return { moveMult, insideBrush };
    }
  }

  function attachFoliageController(res, propId, opts) {
    const root = (res && res.root) ? res.root : res;
    if (root) {
      if (!root.userData) root.userData = {};
      const variant = (opts && opts.variant) || (root.name ? root.name.split('_').pop() : 'default');
      // Full-scale mature tree proportion calibration for pine (1.42x -> ~6.6m) & autumnMaple (1.35x -> ~5.65m)
      if (propId === 'heroTrees' && !root.userData.__treeScaleCalibrated) {
        const sMul = variant === 'pine' ? 1.42 : variant === 'autumnMaple' ? 1.35 : 1.0;
        if (sMul !== 1.0) {
          root.scale.multiplyScalar(sMul);
          // Keep explicit collider radii 1:1 synced with scaled trunk/boughs (p0/p1 auto-scale via matrixWorld)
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
      if (!root.userData.__foliagePhysics) {
        root.userData.__foliagePhysics = new FoliagePhysicsController(root, propId, variant, opts);
        const pb = window.HKRuntime && window.HKRuntime.physicsBridge;
        if (pb && typeof pb.registerDynamicProp === 'function') pb.registerDynamicProp(root);
      }
      root.userData.noKeyInteract = true;
    }
    return res;
  }

  function wrapFoliageBuilder(fnName, propId) {
    const orig = HKP[fnName];
    if (typeof orig !== 'function' || orig.__foliageFpWrapped) return;
    const wrapped = function (parent, opts) {
      return attachFoliageController(orig.call(this, parent, opts), propId, opts);
    };
    wrapped.__foliageFpWrapped = true;
    HKP[fnName] = wrapped;
  }

  wrapFoliageBuilder('buildWallVinesAndIvy', 'wallVinesAndIvy');
  wrapFoliageBuilder('buildGroundFlora', 'groundFlora');
  wrapFoliageBuilder('buildBioMushrooms', 'bioMushrooms');
  wrapFoliageBuilder('buildHeroTrees', 'heroTrees');
  wrapFoliageBuilder('buildRiverbankProps', 'riverbankProps');

  if (typeof HKP.buildById === 'function' && !HKP.buildById.__foliageFpWrapped) {
    const origBuildById = HKP.buildById;
    const wrappedById = function (packId, propId, parent, opts) {
      const res = origBuildById.call(this, packId, propId, parent, opts);
      if (packId === 'foliage_erosion') {
        attachFoliageController(res, propId, opts);
      }
      return res;
    };
    wrappedById.__foliageFpWrapped = true;
    HKP.buildById = wrappedById;
  }
})();

