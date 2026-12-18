/**
 * core/runtime/tabletop_physics.js — 统一桌面/地面刚体物理内核 (Stage 2 提升至 CORE_RUNTIME)
 * =============================================================================
 * 供 Prop Studio 与主世界共享的单一 TabletopPhysics 实现：
 *   - 地板/桌面高程统一经 HKRuntime.physicsBridge.querySurfaceY 查询
 *   - 舞台范围统一经 HKRuntime.physicsBridge.getStageBounds / 世界静态墙碰撞求解
 * 由 core/props/atomic_food_drink.js、fp_containers.js、fp_interiors_ext.js、
 * fp_street_vehicles.js 共同消费，杜绝单区拆分缺少资产包时物理内核缺失。
 */
(function (global) {
  'use strict';
  const T = global.THREE || (global.DioramaThree && global.DioramaThree.THREE);
  if (!T) return;
  global.HK = global.HK || {};

    // ---- Shared lightweight particle FX manager per scene root ----
    class FXPool {
      constructor(parent) {
        this.group = new T.Group();
        this.group.name = 'foodComboFX';
        parent.add(this.group);
        this.particles = [];
        this._geoSphere = new T.SphereGeometry(0.013, 6, 5);
        this._geoCube = new T.BoxGeometry(0.015, 0.015, 0.015);
      }

      spawn(kind, localPos, hexColor = 0xffffff, count = 12) {
        const mat = new T.MeshBasicMaterial({
          color: hexColor,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        for (let i = 0; i < count; i++) {
          const isCube = (kind === 'crumb' || kind === 'shard');
          const m = new T.Mesh(isCube ? this._geoCube : this._geoSphere, mat.clone());
          const a = Math.random() * Math.PI * 2;
          const sp = kind === 'steam' || kind === 'frost' ? (0.07 + Math.random() * 0.12) : (0.32 + Math.random() * 0.58);
          const vy = kind === 'steam' ? (0.38 + Math.random() * 0.35)
                   : kind === 'frost' ? (-0.05 + Math.random() * 0.25)
                   : kind === 'fizz'  ? (0.48 + Math.random() * 0.55)
                   : (0.48 + Math.random() * 0.65);
          m.position.set(
            localPos.x + (Math.random() - 0.5) * 0.05,
            localPos.y + (Math.random() - 0.5) * 0.03,
            localPos.z + (Math.random() - 0.5) * 0.05
          );
          const sc = kind === 'steam' ? (1.1 + Math.random() * 1.1) : (0.7 + Math.random() * 0.9);
          m.scale.setScalar(sc);
          this.group.add(m);
          this.particles.push({
            mesh: m,
            vx: Math.cos(a) * sp,
            vy,
            vz: Math.sin(a) * sp,
            grav: (kind === 'steam' || kind === 'fizz') ? -0.35 : (kind === 'frost' ? 0.65 : 5.2),
            life: 0,
            maxLife: kind === 'steam' ? (0.85 + Math.random() * 0.45) : (0.55 + Math.random() * 0.35),
            grow: kind === 'steam' || kind === 'frost',
          });
        }
      }

      update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            this.group.remove(p.mesh);
            p.mesh.material.dispose();
            this.particles.splice(i, 1);
            continue;
          }
          p.vy -= p.grav * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          const t = p.life / p.maxLife;
          p.mesh.material.opacity = Math.max(0, 0.9 * (1 - t));
          if (p.grow) p.mesh.scale.addScalar(dt * 1.3);
        }
      }
    }

    // ---- Measure exact vertex bounds for a prop mesh ----
    function measureItem(mesh, shapeHint) {
      mesh.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(mesh);
      const size = box.getSize(new T.Vector3());
      const center = box.getCenter(new T.Vector3());
      const v = new T.Vector3();
      const invRoot = new T.Matrix4().copy(mesh.matrixWorld).invert();
      let maxR = 0;
      mesh.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
        const posAttr = o.geometry.attributes.position;
        const m = new T.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
        for (let i = 0; i < posAttr.count; i++) {
          v.fromBufferAttribute(posAttr, i).applyMatrix4(m);
          const r = Math.hypot(v.x - center.x, v.z - center.z);
          if (r > maxR) maxR = r;
        }
      });
      const halfH = Math.max(0.006, size.y * 0.5);
      const radius = Math.max(0.016, maxR > 0.01 ? maxR : Math.max(size.x, size.z) * 0.5);
      let shape = shapeHint || 'cylinder';
      if (!shapeHint) {
        const aspect = size.y / Math.max(0.01, radius * 2);
        shape = aspect >= 1.25 ? 'cylinder' : 'sphere';
      }
      return {
        halfH,
        halfX: Math.max(0.006, size.x * 0.5),
        halfZ: Math.max(0.006, size.z * 0.5),
        radius,
        height: size.y,
        minY: box.min.y,
        centerX: center.x,
        centerZ: center.z,
        shape,
      };
    }

    // ---- HK.TabletopPhysics v2.0: Real-tabletop + high-friction floor + shatter/splat ----
    // Exact Three.js right-handed +Y rotation helpers (prevents ±yaw sign bugs!)
    function localToWorldXZ(lx, lz, yaw) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return { x: lx * c + lz * s, z: -lx * s + lz * c };
    }
    function worldToLocalXZ(rx, rz, yaw) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return { x: rx * c - rz * s, z: rx * s + rz * c };
    }

    class TabletopPhysics {
      constructor(root, spec) {
        this.root = root;
        const _sp = spec || {};
        this.spec = Object.assign({
          noTable: _sp.tableTopY !== undefined && _sp.tableTopY <= 0.02,
          tableTopY: 0.866,
          minX: _sp.tableHalfX != null ? -_sp.tableHalfX : -0.68,
          maxX: _sp.tableHalfX != null ?  _sp.tableHalfX :  0.68,
          minZ: _sp.tableHalfZ != null ? -_sp.tableHalfZ : -0.32,
          maxZ: _sp.tableHalfZ != null ?  _sp.tableHalfZ :  0.32,
          backRailZ: null,
          backRailH: 0.05,
          catchBins: [],
        }, _sp);

        this.itemsGroup = new T.Group();
        this.itemsGroup.name = 'tabletopPhysicsItems';
        root.add(this.itemsGroup);

        this.debrisGroup = new T.Group();
        this.debrisGroup.name = 'tabletopShatterDebris';
        root.add(this.debrisGroup);

        this.fx = new FXPool(root);
        this.bodies = [];
        this.allOriginalBodies = [];
        this.debris = []; // dynamic shards & chunks
        this.hingeAnims = []; // smooth continuous lid/flap hinge animations
        this.onEventToast = null;

        this._upAxis = new T.Vector3(0, 1, 0);
        this._axisTmp = new T.Vector3();
        this._qTilt = new T.Quaternion();
        this._qYaw = new T.Quaternion();
        this._qRoll = new T.Quaternion();
        this._stageInvTmp = new T.Matrix4();
        this._stageVTmp = new T.Vector3();
      }

      _getPhysicsBridge() {
        return (typeof window.HKRuntime === 'object' && window.HKRuntime && window.HKRuntime.physicsBridge) || null;
      }

      _getStageBounds() {
        const pb = this._getPhysicsBridge();
        return (pb && typeof pb.getStageBounds === 'function') ? pb.getStageBounds() : { kind: 'studio', radius: 2.35, furnitureRadius: 2.8, floorY: 0 };
      }

      _getFloorLocalY(lx, lz, curLocalY) {
        const pb = this._getPhysicsBridge();
        if (!pb || typeof pb.querySurfaceY !== 'function') return 0;
        const sb = this._getStageBounds();
        if (sb && sb.kind === 'studio') return Number.isFinite(sb.floorY) ? sb.floorY : 0;
        this.root.updateMatrixWorld(true);
        this._stageInvTmp.copy(this.root.matrixWorld).invert();
        this._stageVTmp.set(lx, Number.isFinite(curLocalY) ? curLocalY : 0, lz).applyMatrix4(this.root.matrixWorld);
        const wx = this._stageVTmp.x, wz = this._stageVTmp.z, wy = this._stageVTmp.y;
        const floorWorldY = pb.querySurfaceY(wx, wz, wy, true);
        if (!Number.isFinite(floorWorldY)) return 0;
        this._stageVTmp.set(wx, floorWorldY, wz).applyMatrix4(this._stageInvTmp);
        return Number.isFinite(this._stageVTmp.y) ? this._stageVTmp.y : 0;
      }

      // Resolve a local-XZ circle against World-stage static walls (and stage bounds);
      // returns true when moved and writes local-space corrected coordinates to out.
      _resolveWorldWallsLocal(lx, lz, curLocalY, radius, out) {
        const pb = this._getPhysicsBridge();
        const sb = this._getStageBounds();
        out.x = lx; out.z = lz;
        if (!sb || sb.kind === 'studio') return false;
        const p3d = (typeof window.__hkWorldRuntime === 'object' && window.__hkWorldRuntime && window.__hkWorldRuntime.Physics3D) || window.Physics3D || null;
        this.root.updateMatrixWorld(true);
        this._stageInvTmp.copy(this.root.matrixWorld).invert();
        this._stageVTmp.set(lx, Number.isFinite(curLocalY) ? curLocalY : 0, lz).applyMatrix4(this.root.matrixWorld);
        const startWX = this._stageVTmp.x, startWZ = this._stageVTmp.z, startWY = this._stageVTmp.y;
        const ent = { x: startWX, z: startWZ };
        let hit = false, hNx = 0, hNz = 0;
        if (p3d && typeof p3d.resolveStaticCircle === 'function') {
          const rr = p3d.resolveStaticCircle(ent, radius, startWY, Math.max(0.5, radius * 2));
          if (rr && rr.hit) { hit = true; hNx = rr.nx; hNz = rr.nz; }
        } else if (pb && typeof pb.resolveCircleCollisions === 'function') {
          const rr = pb.resolveCircleCollisions(ent, radius, startWY + 0.08, startWY + 0.95, {
            ignoreRoot: this.root, nearX: startWX, nearZ: startWZ, maxDist: Math.max(3.5, radius + 3.0),
          });
          if (rr && rr.hit) { hit = true; hNx = rr.nx; hNz = rr.nz; }
        }
        const margin = 0.35;
        if (Number.isFinite(sb.minX) && Number.isFinite(sb.maxX) && Number.isFinite(sb.minZ) && Number.isFinite(sb.maxZ)) {
          const cx = Math.max(sb.minX + margin, Math.min(sb.maxX - margin, ent.x));
          const cz = Math.max(sb.minZ + margin, Math.min(sb.maxZ - margin, ent.z));
          if (Math.abs(cx - ent.x) > 1e-5 || Math.abs(cz - ent.z) > 1e-5) {
            ent.x = cx; ent.z = cz; hit = true;
          }
        }
        if (!hit) return false;
        this._stageVTmp.set(ent.x, startWY, ent.z).applyMatrix4(this._stageInvTmp);
        out.x = this._stageVTmp.x;
        out.z = this._stageVTmp.z;
        this._lastWallHitNx = hNx;
        this._lastWallHitNz = hNz;
        // Convert wall normal into local XZ space for velocity reflection
        const nW = new T.Vector3(hNx, 0, hNz).transformDirection(this._stageInvTmp);
        this._lastWallLocalNx = nW.x;
        this._lastWallLocalNz = nW.z;
        return true;
      }

      animateHinge(inter, target, duration = 0.45) {
        if (!inter) return;
        const clamped = Math.max(0, Math.min(1, target));
        inter._targetVal = clamped;
        const start = typeof inter.value === 'number' ? inter.value : 0;
        this.hingeAnims = this.hingeAnims.filter((a) => a.inter !== inter);
        this.hingeAnims.push({
          inter,
          start,
          target: clamped,
          t: 0,
          duration: Math.max(0.12, duration),
          linear: !!inter.twoStageLinear,
        });
      }

      isOverTable(x, z) {
        const s = this.spec;
        if (s.noTable) return false;
        return x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ;
      }

      surfaceYAt(x, z) {
        return this.isOverTable(x, z) ? this.spec.tableTopY : this._getFloorLocalY(x, z, 0);
      }

      addBody(mesh, cfg) {
        const meta = measureItem(mesh, cfg.shape);
        const pivot = new T.Group();
        pivot.name = `physBody_${cfg.id || this.allOriginalBodies.length}`;
        mesh.position.set(-meta.centerX, -meta.minY - meta.halfH, -meta.centerZ);
        pivot.add(mesh);

        const initTilt = cfg.initialTilt ?? 0;
        const effSpawnH = meta.shape === 'sphere'
          ? meta.radius
          : (Math.abs(Math.cos(initTilt)) * meta.halfH + Math.abs(Math.sin(initTilt)) * meta.radius);
        const spawnX = cfg.x ?? 0;
        const spawnZ = cfg.z ?? 0;
        const surfY = this.surfaceYAt(spawnX, spawnZ);
        const spawnY = (cfg.y !== undefined ? cfg.y : surfY + effSpawnH + 0.002);

        pivot.position.set(spawnX, spawnY, spawnZ);
        this.itemsGroup.add(pivot);

        const body = {
          id: cfg.id || `item_${this.allOriginalBodies.length}`,
          origLabel: cfg.label || cfg.variant || '物品',
          label: cfg.label || cfg.variant || '物品',
          family: cfg.family || 'food',
          variant: cfg.variant || 'item',
          mass: cfg.mass || 0.45,
          restitution: cfg.restitution ?? 0.16,
          friction: cfg.friction ?? (meta.shape === 'sphere' ? 0.52 : 0.72),
          meta,
          pivot,
          mesh,
          pos: new T.Vector3(spawnX, spawnY, spawnZ),
          vel: new T.Vector3(0, 0, 0),
          yaw: cfg.yaw ?? (Math.random() * Math.PI * 2),
          tilt: initTilt,
          spawnTilt: initTilt,
          tiltVel: 0,
          tiltDirX: 1,
          tiltDirZ: 0,
          localTiltAxis: 'x',
          localTiltSign: 1,
          rollAng: 0,
          onSurface: true,
          wasThrown: false,
          // Use / consume & shatter config
          maxUses: cfg.maxUses ?? 1,
          usesLeft: cfg.maxUses ?? 1,
          canPickup: cfg.canPickup !== false,
          rollable: !!cfg.rollable,
          canStandUp: cfg.canStandUp !== false,
          isWheel: !!cfg.isWheel || (meta.shape === 'cylinder' && !!cfg.rollable && meta.radius > meta.halfH * 1.6),
          immovable: !!cfg.immovable,
          immovableMsg: cfg.immovableMsg || null,
          flatBody: cfg.flatBody !== undefined ? !!cfg.flatBody : (meta.shape === 'box' && meta.halfH < Math.min(meta.halfX || meta.radius || 0.1, meta.halfZ || meta.radius || 0.1) * 0.72),
          muSlide: cfg.muSlide ?? (meta.shape === 'sphere' ? 0.58 : (meta.shape === 'box' || cfg.flatBody ? 1.28 : 1.15)),
          muRoll: cfg.muRoll ?? (cfg.rollable ? (cfg.mass >= 12 ? 0.42 : 0.34) : (meta.shape === 'sphere' ? 0.36 : null)),
          colliderLabel: cfg.colliderLabel || (meta.shape === 'box' ? (cfg.flatBody ? '扁平OBB' : 'OBB') : (meta.shape === 'sphere' ? '球体' : '圆柱')),
          physicsNote: cfg.physicsNote || null,
          onInteractE: typeof cfg.onInteractE === 'function' ? cfg.onInteractE : null,
          interactELabel: cfg.interactELabel || null,
          rBottom: cfg.rBottom ?? null,
          rTop: cfg.rTop ?? null,
          baseThick: cfg.baseThick ?? 0,
          maxTipTilt: cfg.maxTipTilt ?? (
            (cfg.rBottom != null && cfg.rTop != null)
              ? (Math.PI * 0.5 + Math.atan2(
                  (meta.shape === 'box' ? Math.max(cfg.rBottom, meta.halfX) : cfg.rBottom) - cfg.rTop,
                  Math.max(0.04, meta.halfH * 2 - (cfg.baseThick || 0))
                ))
              : (Math.PI * 0.5)
          ),
          seatedOnBin: cfg.seatedOnBin || null,
          initSeatedOnBin: cfg.seatedOnBin || null,
          shelvedIn: cfg.shelvedIn || null,
          initShelvedIn: cfg.shelvedIn || null,
          isLidFor: cfg.isLidFor || null,
          lidSeatOffsetY: cfg.lidSeatOffsetY ?? 0,
          lidBody: cfg.lidBody || null,
          massPresets: cfg.massPresets || null,
          _lidArcAnim: null,
          caughtInBin: null,
          container: cfg.container || null,
          inContainer: cfg.inContainer || null,
          cellBounds: cfg.cellBounds || null,
          initInContainer: cfg.inContainer || null,
          isLidOpen() {
            if (this.lidBody) return this.lidBody.seatedOnBin !== this;
            if (!this.container || !this.container.lidInter) return true;
            return (this.container.lidInter.value || 0) > 0.42;
          },
          prevPos: new T.Vector3(spawnX, spawnY, spawnZ),
          prevVel: new T.Vector3(0, 0, 0),
          _spillIgnoreCont: null,
          _spillIgnoreTimer: 0,
          _colliderRef: null,
          isEmptyBottle: false,
          isEmptyVessel: false,
          consumed: false,
          shattered: false,
          useAction: cfg.useAction !== undefined ? cfg.useAction : '使用',
          useKind: cfg.useKind || 'none',      // none | drink | eat | thermos | weigh (explicit opt-in only!)
          fragileKind: cfg.fragileKind || 'none', // none | glass_bottle | plate_cake | empty_plate | ice_cream | fruit
          origFragileKind: cfg.fragileKind || 'none',
          fxColor: cfg.fxColor ?? 0xffffff,
          splatColor: cfg.splatColor ?? cfg.fxColor ?? 0xffe4b8,
          rindColor: cfg.rindColor ?? null,
          glassColor: cfg.glassColor ?? null,
          weightKg: cfg.weightKg ?? 0.35,
          priceYen: cfg.priceYen ?? 150,
          knockMsg: cfg.knockMsg || null,
          origScale: mesh.scale.clone(),
          spawnPos: new T.Vector3(spawnX, spawnY, spawnZ),
          spawnYaw: cfg.yaw ?? 0,
        };

        // Tag pivot AND every descendant mesh directly so raycaster always identifies this body immediately
        pivot.userData.physBody = body;
        mesh.traverse((o) => {
          o.userData.physBody = body;
          if (o.isMesh) o.userData.physBodyId = body.id;
        });

        if (cfg.y === undefined) {
          const realEffH = this._effectiveHalfH(body);
          body.pos.y = surfY + realEffH + 0.001;
          body.spawnPos.y = body.pos.y;
          pivot.position.y = body.pos.y;
        }
        this._syncTransform(body);
        this.bodies.push(body);
        this.allOriginalBodies.push(body);
        return body;
      }

      // Single-source-of-truth dynamic collider binding:
      // Preserves EVERY canonical primitive from body.mesh.userData.colliders (bound to sc.node || body.mesh)
      // so Mode A (static), Mode B (TabletopPhysics), and [B]-key debug wireframe are 100% identical!
      setBodyCollidersDisabled(body, disabled) {
        if (!body) return;
        const refs = Array.isArray(body._colliderRefs) ? body._colliderRefs : (body._colliderRef ? [body._colliderRef] : []);
        for (let i = 0; i < refs.length; i++) {
          if (refs[i]) refs[i].disabled = !!disabled;
        }
      }

      bindBodyColliders(body, targetColliders, opts = {}) {
        if (!body) return [];
        const prefix = opts.prefix || 'dyn';
        const extra = opts.extra || null;
        const mesh = body.mesh;
        const isDescendant = (node, root) => {
          if (!node || !root) return false;
          let cur = node;
          while (cur) {
            if (cur === root) return true;
            cur = cur.parent;
          }
          return false;
        };

        const rawSrc = (mesh && mesh.userData && Array.isArray(mesh.userData.colliders))
          ? mesh.userData.colliders
          : [];
        const validSrc = rawSrc.filter((c) => {
          if (!c || c.disabled) return false;
          if (c.kind && c.kind !== 'solid' && c.kind !== 'climbable') return false;
          if (c.node && !isDescendant(c.node, mesh)) return false;
          if (body.lidBody && c.id && /lid/i.test(c.id)) return false;
          return true;
        });

        let bound = [];
        if (validSrc.length > 0) {
          bound = validSrc.map((sc, idx) => {
            const c = Object.assign({}, sc, {
              id: `${prefix}_${body.id}_${sc.id || idx}`,
              kind: sc.kind || 'solid',
              isDynamicBody: true,
              _body: body,
              node: sc.node || mesh,
            });
            if (extra) Object.assign(c, extra);
            return c;
          });
        } else {
          let fb;
          if (body.meta.shape === 'box') {
            fb = {
              id: `${prefix}_${body.id}`,
              kind: 'solid',
              shape: 'obb',
              isDynamicBody: true,
              _body: body,
              node: body.pivot,
              box: [-body.meta.halfX, body.meta.halfX, -body.meta.halfH, body.meta.halfH, -body.meta.halfZ, body.meta.halfZ],
            };
          } else if (body.meta.shape === 'sphere') {
            fb = {
              id: `${prefix}_${body.id}`,
              kind: 'solid',
              shape: 'sphere',
              isDynamicBody: true,
              _body: body,
              node: body.pivot,
              center: [0, 0, 0],
              radius: body.meta.radius,
            };
          } else {
            fb = {
              id: `${prefix}_${body.id}`,
              kind: 'solid',
              shape: 'cylinder',
              isDynamicBody: true,
              _body: body,
              node: body.pivot,
              p0: [0, -body.meta.halfH, 0],
              p1: [0, body.meta.halfH, 0],
              radius: body.meta.radius,
            };
          }
          if (extra) Object.assign(fb, extra);
          bound = [fb];
        }

        body._colliderRefs = bound;
        body._colliderRef = bound[0] || null;
        body.exactColliders = bound;
        if (Array.isArray(targetColliders)) {
          for (let i = 0; i < bound.length; i++) targetColliders.push(bound[i]);
        }
        return bound;
      }

      _setBoxTiltFromWorldDir(b, wx, wz) {
        const loc = worldToLocalXZ(wx, wz, b.yaw);
        if (Math.abs(loc.x) >= Math.abs(loc.z)) {
          // Tipping along local ±X means rotating around local Z axis (sign = -dirX)
          b.localTiltAxis = 'z';
          b.localTiltSign = loc.x >= 0 ? -1 : 1;
          const wDir = localToWorldXZ(loc.x >= 0 ? 1 : -1, 0, b.yaw);
          b.tiltDirX = wDir.x; b.tiltDirZ = wDir.z;
        } else {
          // Tipping along local ±Z means rotating around local X axis (sign = +dirZ)
          b.localTiltAxis = 'x';
          b.localTiltSign = loc.z >= 0 ? 1 : -1;
          const wDir = localToWorldXZ(0, loc.z >= 0 ? 1 : -1, b.yaw);
          b.tiltDirX = wDir.x; b.tiltDirZ = wDir.z;
        }
      }

      _effectiveHalfH(b) {
        if (b.meta.shape === 'sphere') return b.meta.radius;
        if (b.rBottom != null && b.rTop != null) {
          // Exact tapered cone / frustum lowest-point clearance using REAL measured base half-width!
          const rBot = b.meta.shape === 'box'
            ? Math.max(b.rBottom, b.localTiltAxis === 'x' ? b.meta.halfZ : b.meta.halfX)
            : Math.max(b.rBottom, b.meta.radius * 0.92);
          const ct = Math.cos(b.tilt);
          const st = Math.abs(Math.sin(b.tilt));
          const dBot = b.meta.halfH * ct + rBot * st;
          const dBotRim = (b.meta.halfH - (b.baseThick || 0)) * ct + rBot * st;
          const dTop = -b.meta.halfH * ct + b.rTop * st;
          return Math.max(0.015, dBot, dBotRim, dTop);
        }
        const c = Math.abs(Math.cos(b.tilt));
        const s = Math.abs(Math.sin(b.tilt));
        if (b.meta.shape === 'box') {
          // Rotating around local X tips ±Z face down (halfZ); rotating around local Z tips ±X face down (halfX)
          const horiz = b.localTiltAxis === 'x' ? b.meta.halfZ : b.meta.halfX;
          return c * b.meta.halfH + s * horiz;
        }
        return c * b.meta.halfH + s * b.meta.radius;
      }

      _effectiveRadiusXZ(b) {
        if (b.meta.shape === 'sphere') return b.meta.radius;
        if (b.meta.shape === 'box') {
          const baseR = Math.min(b.meta.halfX, b.meta.halfZ) * 0.55 + Math.max(b.meta.halfX, b.meta.halfZ) * 0.45;
          const s = Math.abs(Math.sin(b.tilt));
          return baseR * (1 - 0.12 * s) + b.meta.halfH * 0.45 * s;
        }
        const s = Math.abs(Math.sin(b.tilt));
        return Math.max(b.meta.radius, b.meta.radius * (1 - 0.15 * s) + b.meta.halfH * 0.55 * s);
      }

      // Exact oriented XZ Minkowski support radius along unit horizontal normal (nx, nz)
      _supportXZ(b, nx, nz) {
        if (b.meta.shape === 'sphere') return b.meta.radius;
        const q = b.pivot.quaternion;
        const x = q.x, y = q.y, z = q.z, w = q.w;
        const axX = 1 - 2 * (y * y + z * z), axZ = 2 * (x * z - w * y);
        const ayX = 2 * (x * y - w * z),     ayZ = 2 * (y * z + w * x);
        const azX = 2 * (x * z + w * y),     azZ = 1 - 2 * (x * x + y * y);
        if (b.meta.shape === 'box') {
          return Math.abs(axX * nx + axZ * nz) * b.meta.halfX
               + Math.abs(ayX * nx + ayZ * nz) * b.meta.halfH
               + Math.abs(azX * nx + azZ * nz) * b.meta.halfZ;
        }
        const uDotN = ayX * nx + ayZ * nz;
        const perp = Math.sqrt(Math.max(0, 1 - uDotN * uDotN));
        return Math.abs(uDotN) * b.meta.halfH + perp * b.meta.radius;
      }

      seatLidOnBin(lid, binBody) {
        if (!lid || !binBody || binBody.tilt >= 0.35) return false;
        if (lid.pivot.parent !== this.itemsGroup) {
          if (lid.pivot.parent) lid.pivot.parent.remove(lid.pivot);
          this.itemsGroup.add(lid.pivot);
        }
        lid.seatedOnBin = binBody;
        lid.inContainer = null;
        lid.caughtInBin = null;
        lid._lidArcAnim = null;
        lid.pos.set(binBody.pos.x, binBody.pos.y + lid.lidSeatOffsetY, binBody.pos.z);
        lid.yaw = binBody.yaw;
        lid.vel.set(0, 0, 0);
        lid.tilt = 0;
        lid.tiltVel = 0;
        lid.rollAng = 0;
        lid.wasThrown = false;
        this._syncTransform(lid);
        if (!this.bodies.includes(lid)) this.bodies.push(lid);
        return true;
      }

      standUpBody(body, targetTilt = 0) {
        if (!body || body.shattered || body.immovable) return false;
        body._standAnim = {
          t: 0,
          dur: 0.42,
          startTilt: body.tilt,
          targetTilt,
          startRoll: body.rollAng,
        };
        body.vel.set(0, 0, 0);
        body.tiltVel = 0;
        body.wasThrown = false;
        return true;
      }

      // Compute container fill fraction (0=empty, 0.5=half, 1=full) & liquid sloshing intensity (peaks at 50%!)
      _getLiquidFillState(b) {
        let fillFrac = 0, isLiquid = false;
        if (Array.isArray(b.massPresets) && b.massPresets.length >= 2) {
          const minM = b.massPresets[0].mass;
          const maxM = b.massPresets[b.massPresets.length - 1].mass;
          if (maxM > minM + 0.1) {
            fillFrac = Math.max(0, Math.min(1, (b.mass - minM) / (maxM - minM)));
          }
          const lbls = b.massPresets.map(p => p.label || '').join('');
          if (/[油酒水液]/.test(lbls)) isLiquid = true;
        }
        const slosh = isLiquid ? Math.sin(fillFrac * Math.PI) : 0; // 0 at empty, 1.0 at half, 0 at full
        return { fillFrac, isLiquid, slosh };
      }

      _isFixedAsset() {
        if (!this.root || !this.root.userData) return false;
        const ud = this.root.userData;
        // Pushable furniture (schoolDesk, kotatsuLow, chairs) keeps traditional free-body collision!
        if (ud.__vehiclePhysics && ud.__vehiclePhysics.isFurniture) return false;
        if (ud.__vehiclePhysics) return false;
        return !!(
          (Array.isArray(ud.fixedSlots) && ud.fixedSlots.length > 0) ||
          (Array.isArray(ud.placementSlots) && ud.placementSlots.length > 0) ||
          (Array.isArray(ud.colliders) && ud.colliders.length > 0)
        );
      }

      _syncShelvedTransform(b) {
        if (!b || !b.shelvedIn) return this._syncTransform(b);
        const sh = b.shelvedIn;
        if (sh.parentNode && sh.localPos && this.root) {
          sh.parentNode.updateMatrixWorld(true);
          this.root.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(this.root.matrixWorld).invert();
          const relM = new T.Matrix4().multiplyMatrices(invR, sh.parentNode.matrixWorld);
          const wp = sh.localPos.clone().applyMatrix4(relM);
          b.pos.copy(wp);
          if (sh.homePos) sh.homePos.copy(wp);
          if (sh.preservePose) {
            this._syncTransform(b);
            const relPos = new T.Vector3();
            const relQuat = new T.Quaternion();
            const relScale = new T.Vector3();
            relM.decompose(relPos, relQuat, relScale);
            b.pivot.quaternion.premultiply(relQuat);
            b.pivot.position.copy(wp);
          } else {
            b.pivot.position.copy(wp);
            const relPos = new T.Vector3();
            const relQuat = new T.Quaternion();
            const relScale = new T.Vector3();
            relM.decompose(relPos, relQuat, relScale);
            if (sh.homeYaw) {
              const qYaw = new T.Quaternion().setFromAxisAngle(this._upAxis, sh.homeYaw);
              relQuat.multiply(qYaw);
            }
            b.pivot.quaternion.copy(relQuat);
          }
          if (sh.isPortableDocked || sh.parentBoxBody) this.setBodyCollidersDisabled(b, true);
          return;
        }
        this._syncTransform(b);
      }

      _detachFromShelfForMotion(b, cooldown = 0.45) {
        if (!b || !b.shelvedIn) return false;
        const sh = b.shelvedIn;
        if (sh.slotRef && sh.slotRef.occupant === b) sh.slotRef.occupant = null;
        this.setBodyCollidersDisabled(b, false);
        if (b.attachment && typeof b.attachment.detach === 'function') b.attachment.detach(b);
        b.shelvedIn = null;
        b._dockRestT = 0;
        b._dockCooldown = Math.max(b._dockCooldown || 0, cooldown);
        return true;
      }

      _tryAutoDockOnFixedAsset(b, dt) {
        if (b && b._dockCooldown > 0) {
          b._dockCooldown = Math.max(0, b._dockCooldown - dt);
          b._dockRestT = 0;
          return false;
        }
        if (!this._isFixedAsset() || !b || b.shattered || b.shelvedIn || b.inContainer || b.immovable || b.seatedOnBin || b.mountedOn || b.container || !b.canPickup) return false;
        const sup = b._lastSupport;
        if (!sup || !b.onSurface) { b._dockRestT = 0; return false; }
        const effH = this._effectiveHalfH(b);
        const bottomGap = Math.abs((b.pos.y - effH) - sup.maxY);
        if (bottomGap > 0.045) { b._dockRestT = 0; return false; }
        const isMovingSubpart = !!(sup.parentNode && sup.parentNode !== this.root);
        const rXZCheck = this._effectiveRadiusXZ(b);
        const edgeGuardX = isMovingSubpart ? 0.002 : Math.min(rXZCheck * 0.45, 0.025);
        const edgeGuardZ = isMovingSubpart ? 0.002 : Math.min(rXZCheck * 0.45, 0.025);
        if (b.pos.x < sup.minX + edgeGuardX || b.pos.x > sup.maxX - edgeGuardX ||
            b.pos.z < sup.minZ + edgeGuardZ || b.pos.z > sup.maxZ - edgeGuardZ) {
          // Center of mass is at or past the table/shelf edge -> NEVER clamp/teleport back; let it fall off!
          b._dockRestT = 0;
          return false;
        }

        const spdXZ = Math.hypot(b.vel.x, b.vel.z);
        const spdY = Math.abs(b.vel.y);
        if (spdXZ < 0.18 && spdY < 0.18) {
          b._dockRestT = (b._dockRestT || 0) + dt;
        } else {
          b._dockRestT = 0;
          return false;
        }

        const maxTilt = b.maxTipTilt || (Math.PI * 0.5);
        const isUpright = b.tilt < 0.18;
        const isTipped = b.tilt > maxTilt - 0.28;
        if (!(b._dockRestT >= 0.14 && (isUpright || isTipped)) && b._dockRestT < 0.36) return false;

        // Snap cleanly to upright OR resting tipped-over pose (both supported!)
        if (b.meta.shape !== 'sphere' && !b.flatBody) {
          if (b.tilt < maxTilt * 0.42) b.tilt = 0;
          else b.tilt = maxTilt;
        } else if (b.flatBody) {
          b.tilt = 0;
        }
        b.vel.set(0, 0, 0);
        b.tiltVel = 0;
        b.wasThrown = false;
        b.onSurface = true;

        // 1) Unified SurfaceOccupancySolver anti-overlap & full-capacity rejection (0 clipping, 0 suction when full!)
        const _K = window.HKPhysicsKernel;
        const _solver = _K && _K.SurfaceOccupancySolver;
        const _HKP = window.HKProps;
        let _solvedByUnified = false;
        if (_solver && _HKP && typeof _HKP.findSurfaceRegion === 'function' && this.root) {
          this.root.updateMatrixWorld(true);
          const _worldPos = b.pos.clone().applyMatrix4(this.root.matrixWorld);
          const _reg = _HKP.findSurfaceRegion(this.root, _worldPos, sup.parentNode || this.root);
          if (_reg) {
            const _regNode = _reg.parentNode || this.root;
            _regNode.updateMatrixWorld(true);
            const _invNode = new T.Matrix4().copy(_regNode.matrixWorld).invert();
            const _aimLocal = _worldPos.clone().applyMatrix4(_invNode);
            const _dims = _HKP.getBodyFootprintDims(b);
            const _occ = _HKP.collectRegionOccupants(this, _reg, b, this.root);
            const _sol = _solver.solvePlacement(
              _reg,
              { w: _dims.w, d: _dims.d, h: _dims.h, preferYaw: b.yaw || 0 },
              { x: _aimLocal.x, z: _aimLocal.z },
              _occ,
              { allowContinuousYaw: !_reg.isEnclosed }
            );
            if (!_sol.ok) {
              // Full capacity or oversized: refuse auto-dock & bounce outward purely via physics (User A3)
              b._dockRestT = 0;
              b._dockCooldown = 0.65;
              b.onSurface = false;
              b._lastSupport = null;
              const _cx = (_reg.minX + _reg.maxX) * 0.5;
              const _cz = (_reg.minZ + _reg.maxZ) * 0.5;
              const _odx = _aimLocal.x - _cx;
              const _odz = _aimLocal.z - _cz;
              const _olen = Math.hypot(_odx, _odz) || 1;
              b.vel.x = (_odx / _olen) * 0.55;
              b.vel.y = Math.max(b.vel.y, 0.35);
              b.vel.z = (_odz / _olen) * 0.55 + (_reg.isEnclosed ? 0.35 : 0);
              return false;
            }
            const _wSolved = new T.Vector3(_sol.x, _reg.surfaceY + this._effectiveHalfH(b), _sol.z).applyMatrix4(_regNode.matrixWorld);
            const _invRoot = new T.Matrix4().copy(this.root.matrixWorld).invert();
            b.pos.copy(_wSolved.applyMatrix4(_invRoot));
            b.yaw = _sol.yaw;
            _solvedByUnified = true;
          }
        }
        if (!_solvedByUnified) {
          const ha = this._effectiveHalfH(b);
          const rXZ = this._effectiveRadiusXZ(b);
          const margin = 0.008;
          const padX = Math.min(rXZ + 0.004, Math.max(0.01, (sup.maxX - sup.minX) * 0.45));
          const padZ = Math.min(rXZ + 0.004, Math.max(0.01, (sup.maxZ - sup.minZ) * 0.45));
          const clampBounds = () => {
            if (!isMovingSubpart) return;
            if (sup.maxX - sup.minX > padX * 2) {
              b.pos.x = Math.max(sup.minX + padX, Math.min(sup.maxX - padX, b.pos.x));
            }
            if (sup.maxZ - sup.minZ > padZ * 2) {
              b.pos.z = Math.max(sup.minZ + padZ, Math.min(sup.maxZ - padZ, b.pos.z));
            }
          };
          clampBounds();
          let stillOverlapping = false;
          for (let iter = 0; iter < 16; iter++) {
            let moved = false;
            for (let j = 0; j < this.bodies.length; j++) {
              const o = this.bodies[j];
              if (!o || o === b || o.shattered || !o.shelvedIn) continue;
              const ho = this._effectiveHalfH(o);
              if (Math.abs(o.pos.y - b.pos.y) > (ha + ho + 0.03)) continue;
              const dx = b.pos.x - o.pos.x;
              const dz = b.pos.z - o.pos.z;
              const dist = Math.hypot(dx, dz);
              let nx = dist > 1e-5 ? dx / dist : Math.cos(iter * 1.1 + j);
              let nz = dist > 1e-5 ? dz / dist : Math.sin(iter * 1.1 + j);
              const minD = this._supportXZ(b, nx, nz) + this._supportXZ(o, nx, nz) + margin;
              if (dist < minD) {
                const push = (minD - dist) + 0.001;
                b.pos.x += nx * push;
                b.pos.z += nz * push;
                moved = true;
              }
            }
            clampBounds();
            if (!moved) break;
            if (iter === 15) stillOverlapping = true;
          }
          if (stillOverlapping || (!isMovingSubpart && (b.pos.x < sup.minX + edgeGuardX || b.pos.x > sup.maxX - edgeGuardX ||
              b.pos.z < sup.minZ + edgeGuardZ || b.pos.z > sup.maxZ - edgeGuardZ))) {
            b._dockRestT = 0;
            b._dockCooldown = 0.65;
            b.onSurface = false;
            b._lastSupport = null;
            return false;
          }
        }

        // 2) Exact pose-preserving Box3 grounding: minY === supportTopY (0mm floating/sinking whether upright OR tipped!)
        b.pos.y = sup.maxY + this._effectiveHalfH(b);
        this._syncTransform(b);
        if (b.pivot && this.root) {
          this.root.updateMatrixWorld(true);
          b.pivot.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(this.root.matrixWorld).invert();
          const bb = new T.Box3().setFromObject(b.pivot);
          if (!bb.isEmpty()) {
            const rootMinY = bb.min.clone().applyMatrix4(invR).y;
            const deltaY = sup.maxY - rootMinY;
            if (Math.abs(deltaY) < 0.25) {
              b.pos.y += deltaY;
              this._syncTransform(b);
            }
          }
        }

        // 3) Compute parentNode-local coordinates so moving drawers carry the docked item rigidly!
        let localPos = b.pos.clone();
        if (sup.parentNode && this.root) {
          sup.parentNode.updateMatrixWorld(true);
          this.root.updateMatrixWorld(true);
          const worldPt = b.pos.clone().applyMatrix4(this.root.matrixWorld);
          const invP = new T.Matrix4().copy(sup.parentNode.matrixWorld).invert();
          localPos = worldPt.applyMatrix4(invP);
        }

        b.shelvedIn = {
          isAutoDocked: true,
          preservePose: true,
          parentNode: sup.parentNode || null,
          localPos,
          homePos: b.pos.clone(),
          homeYaw: b.yaw,
          containerLabel: sup.label || '固定容器',
          requireDoorOpen: sup.openFn || (() => true),
        };
        this._syncShelvedTransform(b);
        if (this.onEventToast) {
          const poseTxt = b.tilt > 0.35 ? '倾倒固定' : '正常固定';
          this.onEventToast(`📌 「${b.label}」已${poseTxt}在${sup.label || '固定台面'}`, 1400);
        }
        return true;
      }

      _syncTransform(b) {
        b.pivot.position.copy(b.pos);
        if (b.meta.shape === 'sphere') {
          this._qYaw.setFromAxisAngle(this._upAxis, b.yaw);
          // Right-hand rule: rolling toward (tiltDirX, 0, tiltDirZ) rotates around (tiltDirZ, 0, -tiltDirX)
          this._axisTmp.set(b.tiltDirZ, 0, -b.tiltDirX);
          if (this._axisTmp.lengthSq() < 1e-6) this._axisTmp.set(1, 0, 0);
          else this._axisTmp.normalize();
          this._qRoll.setFromAxisAngle(this._axisTmp, b.rollAng);
          b.pivot.quaternion.multiplyQuaternions(this._qRoll, this._qYaw);
        } else if (b.meta.shape === 'box') {
          // STRICTLY NON-ROLLING BOX KINEMATICS: qYaw * qLocalCardinalTilt
          b.rollAng = 0;
          this._qYaw.setFromAxisAngle(this._upAxis, b.yaw);
          if (b.localTiltAxis === 'x') this._axisTmp.set(1, 0, 0);
          else this._axisTmp.set(0, 0, 1);
          this._qTilt.setFromAxisAngle(this._axisTmp, b.tilt * (b.localTiltSign || 1));
          b.pivot.quaternion.multiplyQuaternions(this._qYaw, this._qTilt);
        } else {
          // Cylinder: right-hand rule axis = (0,1,0) x (tiltDirX, 0, tiltDirZ) = (tiltDirZ, 0, -tiltDirX)
          // Guarantees +tilt leans the top (+Y) strictly TOWARD (tiltDirX, tiltDirZ) (AWAY from player!)
          // And qYaw(yaw + rollAng) applied BEFORE qTilt gives exact no-slip rolling around the cylinder's lying axis!
          this._axisTmp.set(b.tiltDirZ, 0, -b.tiltDirX);
          if (this._axisTmp.lengthSq() < 1e-6) this._axisTmp.set(1, 0, 0);
          else this._axisTmp.normalize();
          this._qTilt.setFromAxisAngle(this._axisTmp, b.tilt);
          this._qYaw.setFromAxisAngle(this._upAxis, b.yaw + (b.tilt > 0.9 ? b.rollAng : 0));
          b.pivot.quaternion.multiplyQuaternions(this._qTilt, this._qYaw);
        }
      }

      getEffectiveMass(body) {
        if (!body) return 1.0;
        let total = Math.max(0.05, body.mass || 1.0);
        if (body.container) {
          for (let i = 0; i < this.bodies.length; i++) {
            const ch = this.bodies[i];
            if (ch && !ch.shattered && ch.inContainer === body) {
              total += Math.max(0.02, ch.mass || 0.25);
            }
          }
        }
        return total;
      }

      pushBody(body, dirX, dirZ, strength = 1.15) {
        if (!body) return;
        if (body.immovable) {
          this.fx.spawn('dust', body.pos, 0xede5d2, 3);
          if (this.onEventToast) this.onEventToast(body.immovableMsg || `🧱 「${body.label}」已重型锚定在地面，推不动！`);
          return;
        }
        if (body.seatedOnBin) {
          return this.pushBody(body.seatedOnBin, dirX, dirZ, strength);
        }
        if (body.shelvedIn) {
          if (body.shelvedIn.requireDoorOpen && !body.shelvedIn.requireDoorOpen()) return;
          if (body.shelvedIn.isPortableDocked) return;
          this._detachFromShelfForMotion(body, 0.45);
        }
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len, nz = dirZ / len;
        // True physical momentum scaling: J / m so 0.18kg paper, 1.4kg cone, 16kg empty drum, 200kg full drum feel unmistakably distinct!
        const J = strength * 2.4;
        const effMass = Math.max(0.45, this.getEffectiveMass(body));
        if (body.meta.shape === 'cylinder' && body.tilt >= 0.95 && body.rollable) {
          // True anisotropic impulse on lying cylinder + real mass & liquid fill state scaling!
          const axLen = Math.hypot(body.tiltDirX, body.tiltDirZ) || 1;
          const ux = body.tiltDirX / axLen, uz = body.tiltDirZ / axLen;
          const rx = -uz, rz = ux;
          const cPar = nx * ux + nz * uz;
          const cPerp = nx * rx + nz * rz;
          const lf = this._getLiquidFillState(body);
          // Empty rolls briskly; half-full is sluggish + excites slosh; full is very heavy & slow to start
          const massRollFactor = 1 / (1 + body.mass * 0.028);
          const sloshLag = 1.0 - lf.slosh * 0.22;
          const maxRollSpd = Math.max(0.28, 1.85 * massRollFactor * sloshLag);
          const rollGain = Math.min(maxRollSpd, (J * Math.abs(cPerp) / Math.pow(effMass, 0.72)) * 1.45 * sloshLag);
          // End-on axial push: empty 18kg barrel CAN slide ~0.35m/s, half/full 55-200kg barely budges!
          const axGain = body.mass >= 50 ? 0 : Math.min(0.55, (J * Math.abs(cPar) / Math.pow(effMass, 0.62)) * 0.78);
          body.vel.x += Math.sign(cPar) * axGain * ux + Math.sign(cPerp) * rollGain * rx;
          body.vel.z += Math.sign(cPar) * axGain * uz + Math.sign(cPerp) * rollGain * rz;
          if (lf.slosh > 0.2 && Math.abs(cPerp) > 0.2) {
            body._sloshAmp = Math.min(0.42, (body._sloshAmp || 0) + 0.24 * lf.slosh);
            body._sloshSign = Math.sign(cPerp);
            body._sloshPhase = 0;
          }
          // Standing wheel/tire pushed sideways against its flat face: tip it over AWAY from player!
          if (body.isWheel && Math.abs(cPar) > 0.35) {
            if (cPar > 0 && body.tilt > 1.45) {
              body.tiltDirX = -ux;
              body.tiltDirZ = -uz;
              body.rollAng = -body.rollAng;
            }
            const wheelTipImp = Math.min(4.2, (J * Math.abs(cPar) / Math.pow(effMass, 0.52)) * 2.85);
            body.tiltVel -= wheelTipImp;
          }
        } else {
          const muRef = Math.max(0.45, body.muSlide || 0.55);
          const muComp = Math.sqrt(muRef / 0.55);
          const maxSpd = body.isWheel
            ? (body.mass >= 20 ? 1.15 : 1.85)
            : (effMass >= 80 ? 0.58 : (effMass >= 25 ? 1.35 : (effMass >= 8 ? 1.95 : 2.15)));
          const spdAdd = body.isWheel
            ? Math.min(maxSpd, (J / Math.pow(effMass, 0.52)) * 1.48)
            : Math.min(maxSpd, (J / Math.pow(effMass, 0.56)) * 1.32 * muComp);
          body.vel.x += nx * spdAdd;
          body.vel.z += nz * spdAdd;
        }
        if (body.mass < 1.0 && !body.flatBody) {
          body.vel.y += 0.07 * Math.min(1.0, strength * 0.25) * Math.min(1.0, 0.5 / Math.max(0.25, body.mass));
        }
        if (body.meta.shape !== 'sphere' && !body.flatBody && !body.isWheel) {
          // Anti-Snap Orientation Lock: only set tilt direction when nearly upright (tilt < 0.12),
          // while allowing rapid multi-[Q] pumping up to critTilt (~0.65 rad) so heavy objects rock & topple!
          if (body.tilt < 0.65) {
            if (body.tilt < 0.12) {
              if (body.meta.shape === 'box') {
                this._setBoxTiltFromWorldDir(body, nx, nz);
              } else {
                body.tiltDirX = nx;
                body.tiltDirZ = nz;
              }
            }
            // Unified gravity & total-mass (container + live contents) tipping impulse
            const cargoM = Math.max(0, effMass - (body.mass || 0));
            const baseHalfSpanP = body.meta.shape === 'box'
              ? Math.min(body.meta.halfX, body.meta.halfZ) * 0.85
              : body.meta.radius * 0.85;
            const critTiltP = Math.min(0.62, Math.atan2(baseHalfSpanP, Math.max(0.04, body.meta.halfH)));
            if (effMass >= 35) {
              // Heavy 35-200kg bodies: 1x [Q] rocks sharply & snaps back under real gravity;
              // 2-5x rapid [Q] shoves pump cumulative rock over critTilt and topple it!
              const heavyPump = effMass >= 140 ? 1.25 : (effMass >= 80 ? 1.55 : 1.85);
              if (body.tiltVel < 0) body.tiltVel = Math.max(0, body.tilt * 1.8);
              body.tiltVel = Math.min(4.8, body.tiltVel + heavyPump);
              if (body.tilt < 0.05) body.tilt = 0.05;
              if (body.tilt < critTiltP * 0.85 && this.onEventToast) {
                const cargoStr = cargoM > 0.05 ? `（含内装 ${cargoM.toFixed(1)}kg）` : '';
                this.onEventToast(`⚖️ 「${body.label}」总重 ${effMass.toFixed(1)}kg${cargoStr}，重力稳住未倒 — 连续按 [Q] 蓄力推倒！`);
              }
            } else if (effMass >= 14) {
              // 14-34kg loaded crates / bins / empty steel drums: scales smoothly with total gravity weight (1-2x [Q])
              const tipScale = strength >= 1.8 ? 1.0 : 0.55;
              const massAtten = Math.sqrt(14.0 / effMass);
              const rawTorque = (2.25 + strength * 1.15) * tipScale * massAtten;
              if (body.tiltVel < 0) body.tiltVel = Math.max(0, body.tilt * 1.4);
              body.tiltVel = Math.min(4.8, body.tiltVel + rawTorque);
              if (body.tilt < 0.05 && rawTorque > 1.1) body.tilt = 0.05;
              if (effMass >= 18 && body.tilt < critTiltP * 0.85 && body.tiltVel < 3.1 && this.onEventToast) {
                const cargoStr = cargoM > 0.05 ? `（含内装 ${cargoM.toFixed(1)}kg）` : '';
                this.onEventToast(`⚖️ 「${body.label}」总重 ${effMass.toFixed(1)}kg${cargoStr} — 连续按 [Q] 推倒！`);
              }
            } else {
              // <14kg light crates / bins / cones / buckets: crisp 1x [Q] tip AWAY from player
              const invRotM = 1 / Math.max(0.75, Math.pow(effMass, 0.28));
              const rawTorque = (2.6 + strength * 1.75) * invRotM;
              if (body.tiltVel < 0) body.tiltVel = 0;
              body.tiltVel = Math.min(5.6, body.tiltVel + rawTorque);
              if (body.tilt < 0.06 && rawTorque > 1.0) body.tilt = 0.06;
            }
          }
        }
        this.fx.spawn('dust', body.pos, 0xede5d2, 5);
      }

      // ---- Cached procedural organic cel-shaded splash CanvasTexture ----
      _getSplashTexture(colorHex) {
        if (!this._splashTexCache) this._splashTexCache = new Map();
        const key = Number(colorHex) || 0xffffff;
        if (this._splashTexCache.has(key)) return this._splashTexCache.get(key);

        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        const col = new T.Color(key);
        const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
        const dr = Math.max(0, Math.round(r * 0.68)), dg = Math.max(0, Math.round(g * 0.68)), db = Math.max(0, Math.round(b * 0.68));
        const lr = Math.min(255, Math.round(r + (255 - r) * 0.55)), lg = Math.min(255, Math.round(g + (255 - g) * 0.55)), lb = Math.min(255, Math.round(b + (255 - b) * 0.55));

        ctx.clearRect(0, 0, 256, 256);
        const cx = 128, cy = 128;
        // Build smooth multi-lobed organic splash path
        const pts = [];
        const N = 48;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2;
          const wave = 1.0
            + 0.16 * Math.sin(a * 3 + 0.4)
            + 0.12 * Math.cos(a * 5 - 0.8)
            + 0.08 * Math.sin(a * 7 + 1.5);
          const rad = 76 * wave;
          pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < N; i++) {
          const p1 = pts[i];
          const p2 = pts[(i + 1) % N];
          const mx = (p1[0] + p2[0]) * 0.5;
          const my = (p1[1] + p2[1]) * 0.5;
          ctx.quadraticCurveTo(p1[0], p1[1], mx, my);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${r},${g},${b},0.90)`;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = `rgba(${dr},${dg},${db},0.65)`;
        ctx.stroke();

        // Satellite droplets strictly inside canvas radius
        const drops = [
          [0.3, 102, 9], [1.25, 106, 7], [2.15, 98, 10],
          [3.1, 105, 6], [4.05, 100, 8], [5.15, 104, 7]
        ];
        for (const [ang, dist, drad] of drops) {
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, drad * 1.2, drad * 0.85, ang, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
          ctx.fill();
        }

        // Glossy cel-shaded specular highlight crescent
        ctx.beginPath();
        ctx.ellipse(cx - 22, cy - 20, 26, 11, -0.55, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${lr},${lg},${lb},0.58)`;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx - 38, cy - 8, 8, 4.5, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,0.52)`;
        ctx.fill();

        const tex = new T.CanvasTexture(c);
        tex.colorSpace = T.SRGBColorSpace;
        this._splashTexCache.set(key, tex);
        return tex;
      }

      // ---- Spawn organic puddle STRICTLY clamped inside table bounds (never floats off edge!) ----
      _spawnOrganicPuddle(cx, cz, surfY, baseR, colorHex, opacity = 0.90) {
        const s = this.spec;
        let px = cx, pz = cz, r = baseR;
        let edgeDrip = null;

        if (this.isOverTable(cx, cz) && Math.abs(surfY - this.spec.tableTopY) < 0.05) {
          const margin = 0.018;
          const availX = Math.max(0.06, (s.maxX - s.minX) * 0.5 - margin);
          const availZ = Math.max(0.06, (s.maxZ - s.minZ) * 0.5 - margin);
          r = Math.min(baseR, availX * 0.85, availZ * 0.85);
          const clampedX = Math.max(s.minX + r + margin, Math.min(s.maxX - r - margin, cx));
          const clampedZ = Math.max(s.minZ + r + margin, Math.min(s.maxZ - r - margin, cz));
          if (Math.hypot(clampedX - cx, clampedZ - cz) > 0.025) {
            // Near table edge -> also drip a smaller puddle onto the floor right outside that edge!
            const dripX = cx < s.minX + r ? s.minX - 0.08 : (cx > s.maxX - r ? s.maxX + 0.08 : cx);
            const dripZ = cz < s.minZ + r ? s.minZ - 0.08 : (cz > s.maxZ - r ? s.maxZ + 0.08 : cz);
            edgeDrip = { x: dripX, z: dripZ, r: Math.max(0.07, baseR * 0.58) };
          }
          px = clampedX;
          pz = clampedZ;
        } else {
          const sb = this._getStageBounds();
          if (sb && sb.kind === 'studio') {
            // Studio turntable radial clamp derived from unified stage bounds
            const maxR = Math.max(0.1, (Number.isFinite(sb.radius) ? sb.radius : 2.35) - 0.23 - r);
            const d = Math.hypot(px, pz);
            if (d > maxR && d > 1e-4) { px *= maxR / d; pz *= maxR / d; }
          } else {
            const outW = { x: px, z: pz };
            if (this._resolveWorldWallsLocal(px, pz, surfY, r, outW)) {
              px = outW.x; pz = outW.z;
            }
          }
        }

        const tex = this._getSplashTexture(colorHex);
        const mat = new T.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        const plane = new T.Mesh(new T.PlaneGeometry(r * 2.15, r * 2.15), mat);
        plane.rotation.x = -Math.PI * 0.5;
        plane.rotation.z = Math.random() * Math.PI * 2;
        plane.position.set(px, surfY + 0.003 + Math.random() * 0.0015, pz);
        plane.scale.setScalar(0.18);
        this.debrisGroup.add(plane);
        this.animFX = this.animFX || [];
        this.animFX.push({ kind: 'puddle', mesh: plane, t: 0, dur: 0.18 });

        if (edgeDrip) {
          this._spawnOrganicPuddle(edgeDrip.x, edgeDrip.z, 0, edgeDrip.r, colorHex, opacity * 0.85);
        }
        return { x: px, z: pz, r };
      }

      // ---- Brief anime starburst flash ring on shatter impact ----
      _spawnImpactFlash(cx, y, cz, colorHex = 0xffffff, maxScale = 1.65) {
        const ring = new T.Mesh(
          new T.RingGeometry(0.035, 0.085, 8),
          new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI * 0.5;
        ring.position.set(cx, y + 0.025, cz);
        ring.scale.setScalar(0.25);
        this.debrisGroup.add(ring);
        this.animFX = this.animFX || [];
        this.animFX.push({ kind: 'flash', mesh: ring, t: 0, dur: 0.16, maxScale });
      }

      // ---- Sculpted 3D Watermelon Wedge (curved green rind + white pith + ruby flesh + black seeds!) ----
      _buildWatermelonWedge(radius = 0.095, thickness = 0.042) {
        const g = new T.Group();
        const arc = 0.95 + Math.random() * 0.25; // ~55-70 deg sector
        const extrudeOpts = { depth: thickness, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 1, curveSegments: 8 };

        // 1) Outer dark-green rind crescent
        const rindShape = new T.Shape();
        rindShape.absarc(0, 0, radius, -arc * 0.5, arc * 0.5, false);
        rindShape.absarc(0, 0, radius * 0.86, arc * 0.5, -arc * 0.5, true);
        const rindGeo = new T.ExtrudeGeometry(rindShape, extrudeOpts);
        rindGeo.translate(0, 0, -thickness * 0.5);
        g.add(new T.Mesh(rindGeo, new T.MeshToonMaterial({ color: 0x255e2d })));

        // 2) Thin pale-white inner pith
        const pithShape = new T.Shape();
        pithShape.absarc(0, 0, radius * 0.865, -arc * 0.49, arc * 0.49, false);
        pithShape.absarc(0, 0, radius * 0.78, arc * 0.49, -arc * 0.49, true);
        const pithGeo = new T.ExtrudeGeometry(pithShape, { depth: thickness * 0.96, bevelEnabled: false, curveSegments: 8 });
        pithGeo.translate(0, 0, -thickness * 0.48);
        g.add(new T.Mesh(pithGeo, new T.MeshToonMaterial({ color: 0xdff0c9 })));

        // 3) Vibrant ruby-red juicy flesh sector
        const fleshShape = new T.Shape();
        fleshShape.moveTo(0, 0);
        fleshShape.absarc(0, 0, radius * 0.79, -arc * 0.48, arc * 0.48, false);
        fleshShape.lineTo(0, 0);
        const fleshGeo = new T.ExtrudeGeometry(fleshShape, { depth: thickness * 0.94, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 8 });
        fleshGeo.translate(0, 0, -thickness * 0.47);
        g.add(new T.Mesh(fleshGeo, new T.MeshToonMaterial({ color: 0xe8384a })));

        // 4) Glossy black teardrop seeds on both flat faces
        const seedMat = new T.MeshToonMaterial({ color: 0x1c1816 });
        const seedGeo = new T.SphereGeometry(0.0045, 5, 4);
        seedGeo.scale(1.4, 0.8, 0.5);
        for (let side of [-1, 1]) {
          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const sa = (sIdx - 1) * arc * 0.24;
            const sr = radius * (0.46 + (sIdx % 2) * 0.14);
            const seed = new T.Mesh(seedGeo, seedMat);
            seed.position.set(Math.cos(sa) * sr, Math.sin(sa) * sr, side * (thickness * 0.49));
            seed.rotation.z = sa;
            g.add(seed);
          }
        }
        // Center pivot around wedge centroid
        g.children.forEach((ch) => { ch.position.x -= radius * 0.48; });
        return g;
      }

      // ---- Sculpted 3D Curved Fruit Wedge (apple / mikan) ----
      _buildFruitWedge(radius, skinHex, fleshHex) {
        const g = new T.Group();
        const arc = 1.15;
        const thick = radius * 0.65;
        const skinShape = new T.Shape();
        skinShape.absarc(0, 0, radius, -arc * 0.5, arc * 0.5, false);
        skinShape.absarc(0, 0, radius * 0.84, arc * 0.5, -arc * 0.5, true);
        const skinGeo = new T.ExtrudeGeometry(skinShape, { depth: thick, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 1, curveSegments: 7 });
        skinGeo.translate(0, 0, -thick * 0.5);
        g.add(new T.Mesh(skinGeo, new T.MeshToonMaterial({ color: skinHex })));

        const fleshShape = new T.Shape();
        fleshShape.moveTo(0, 0);
        fleshShape.absarc(0, 0, radius * 0.85, -arc * 0.48, arc * 0.48, false);
        fleshShape.lineTo(0, 0);
        const fleshGeo = new T.ExtrudeGeometry(fleshShape, { depth: thick * 0.92, bevelEnabled: false, curveSegments: 7 });
        fleshGeo.translate(0, 0, -thick * 0.46);
        g.add(new T.Mesh(fleshGeo, new T.MeshToonMaterial({ color: fleshHex })));
        g.children.forEach((ch) => { ch.position.x -= radius * 0.45; });
        return g;
      }

      // ---- Sculpted Angular Glass Shard ----
      _buildGlassShard(glassHex, scale = 1.0) {
        const sh = new T.Shape();
        const w = (0.024 + Math.random() * 0.028) * scale;
        const h = (0.030 + Math.random() * 0.036) * scale;
        sh.moveTo(-w * 0.5, -h * 0.4);
        sh.lineTo(w * 0.55, -h * 0.25);
        sh.lineTo(w * 0.15, h * 0.6);
        if (Math.random() > 0.4) sh.lineTo(-w * 0.42, h * 0.25);
        sh.closePath();
        const geo = new T.ExtrudeGeometry(sh, { depth: 0.0038, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 });
        geo.translate(0, 0, -0.0019);
        const mat = new T.MeshToonMaterial({
          color: glassHex,
          transparent: true,
          opacity: 0.82,
          side: T.DoubleSide,
        });
        return new T.Mesh(geo, mat);
      }

      // ---- Sculpted Curved Porcelain Plate Shard ----
      _buildPorcelainShard() {
        const g = new T.Group();
        const arc = 0.65 + Math.random() * 0.45;
        const rOut = 0.055 + Math.random() * 0.022;
        const rIn = rOut * (0.35 + Math.random() * 0.30);
        const sh = new T.Shape();
        sh.absarc(0, 0, rOut, -arc * 0.5, arc * 0.5, false);
        sh.absarc(0, 0, rIn, arc * 0.5, -arc * 0.5, true);
        const geo = new T.ExtrudeGeometry(sh, { depth: 0.0055, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1, curveSegments: 6 });
        geo.rotateX(-Math.PI * 0.5);
        geo.translate(-(rOut + rIn) * 0.45, 0, 0);
        g.add(new T.Mesh(geo, new T.MeshToonMaterial({ color: 0xf7f3ea })));
        return g;
      }

      // ---- Push/kick a shattered debris chunk (e.g. Q key or player foot) ----
      pushDebris(d, dirX, dirZ, strength = 1.4) {
        if (!d) return;
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len, nz = dirZ / len;
        const invM = 1 / Math.max(0.32, Math.sqrt(d.mass || 0.25));
        const sp = Math.min(2.4, strength * invM);
        d.vx += nx * sp;
        d.vz += nz * sp;
        d.vy = Math.max(d.vy, 0.35 + Math.random() * 0.35);
        d.rx = (Math.random() - 0.5) * 11;
        d.ry = (Math.random() - 0.5) * 9;
        d.rz = (Math.random() - 0.5) * 11;
        d.settled = false;
      }

      // ---- Shatter / Splat fragile items on discard/throw/drop impact ----
      shatterBody(body, surfY) {
        if (!body || body.shattered) return;
        const kind = body.fragileKind === 'glass' ? 'glass_bottle' : body.fragileKind;
        const validKinds = ['glass_bottle', 'fruit', 'terracotta_pot', 'empty_plate', 'plate_cake', 'ice_cream'];
        if (!validKinds.includes(kind)) return; // NEVER silently delete a body if fragileKind is unrecognized!
        body.shattered = true;

        const idx = this.bodies.indexOf(body);
        if (idx >= 0) this.bodies.splice(idx, 1);
        if (this.root.userData && Array.isArray(this.root.userData.colliders)) {
          const refsToRm = Array.isArray(body._colliderRefs) ? body._colliderRefs : (body._colliderRef ? [body._colliderRef] : []);
          for (const cr of refsToRm) {
            const ci = this.root.userData.colliders.indexOf(cr);
            if (ci >= 0) this.root.userData.colliders.splice(ci, 1);
          }
        }
        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);

        const cx = body.pos.x, cz = body.pos.z;
        const y0 = surfY + 0.004;
        const s = this.spec;

        // Clamp mound center strictly inside tabletop if on table
        const clampOnSurf = (x, z, r) => {
          if (this.isOverTable(x, z) && Math.abs(surfY - this.spec.tableTopY) < 0.05) {
            return {
              x: Math.max(s.minX + r + 0.02, Math.min(s.maxX - r - 0.02, x)),
              z: Math.max(s.minZ + r + 0.02, Math.min(s.maxZ - r - 0.02, z)),
            };
          }
          return { x, z };
        };

        // Helper to spawn a REAL physics-colliding debris piece
        const addPiece = (mesh, px, py, pz, vx, vy, vz, radius, halfH, mass = 0.18, label = '碎片') => {
          mesh.position.set(px, py, pz);
          mesh.rotation.set(Math.random() * 3, Math.random() * 6, Math.random() * 3);
          mesh.traverse((o) => {
            if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
          });
          this.debrisGroup.add(mesh);
          const d = {
            mesh,
            vx, vy, vz,
            rx: (Math.random() - 0.5) * 12,
            ry: (Math.random() - 0.5) * 10,
            rz: (Math.random() - 0.5) * 12,
            radius,
            halfH,
            mass,
            restitution: kind === 'glass_bottle' ? 0.28 : 0.20,
            settled: false,
            label,
            kickable: true,
          };
          mesh.traverse((o) => { o.userData.physDebris = d; });
          mesh.userData.physDebris = d;
          this.debris.push(d);
          return d;
        };

        // 1) GLASS BOTTLE SHATTER (sakeBottle / ramuneBottle / milkBottle — full OR empty!)
        if (kind === 'glass_bottle') {
          let glassHex = body.glassColor || 0x8fdcf5;
          if (!body.glassColor) {
            body.mesh.traverse((o) => {
              if (o.isMesh && o.material && o.material.color && (o.name || '').toLowerCase().includes('glass')) {
                glassHex = o.material.color.getHex();
              }
            });
          }
          this._spawnImpactFlash(cx, y0, cz, 0xffffff, 1.85);

          // Liquid splash ONLY if bottle was NOT already drunk empty!
          if (!body.isEmptyBottle) {
            const liqCol = body.splatColor || body.fxColor || 0xdff4ff;
            this._spawnOrganicPuddle(cx, cz, surfY, 0.18, liqCol, 0.80);
            this.fx.spawn('fizz', new T.Vector3(cx, y0 + 0.06, cz), liqCol, 16);
          }

          // 9 angular cel-shaded glass shards with real collision & crisp bounce
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            const shard = this._buildGlassShard(glassHex, 0.85 + Math.random() * 0.45);
            const sp = 0.65 + Math.random() * 1.10;
            addPiece(
              shard,
              cx + Math.cos(a) * 0.03, y0 + 0.04 + Math.random() * 0.05, cz + Math.sin(a) * 0.03,
              Math.cos(a) * sp, 0.75 + Math.random() * 1.05, Math.sin(a) * sp,
              0.026, 0.008, 0.08, `${body.origLabel}玻璃碎片`
            );
          }

          // Broken bottle base ring
          const baseRing = new T.Mesh(
            new T.CylinderGeometry(0.030, 0.032, 0.032, 10, 1, false),
            new T.MeshToonMaterial({ color: glassHex, transparent: true, opacity: 0.84 })
          );
          const ba = Math.random() * Math.PI * 2;
          addPiece(baseRing, cx, y0 + 0.03, cz, Math.cos(ba) * 0.45, 0.55, Math.sin(ba) * 0.45, 0.034, 0.017, 0.16, `${body.origLabel}碎瓶底`);

          // Broken bottle neck collar
          const neck = new T.Group();
          neck.add(new T.Mesh(
            new T.CylinderGeometry(0.013, 0.018, 0.045, 9),
            new T.MeshToonMaterial({ color: glassHex, transparent: true, opacity: 0.84 })
          ));
          if (!body.isEmptyBottle) {
            const cap = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.014, 9), new T.MeshToonMaterial({ color: 0xe3a830 }));
            cap.position.y = 0.025;
            neck.add(cap);
          }
          addPiece(neck, cx + 0.02, y0 + 0.06, cz - 0.02, -Math.cos(ba) * 0.65, 0.85, -Math.sin(ba) * 0.65, 0.022, 0.018, 0.10, `${body.origLabel}碎瓶口`);

          // Torn label paper scrap
          const lbl = new T.Mesh(new T.BoxGeometry(0.036, 0.002, 0.028), new T.MeshToonMaterial({ color: 0xf4ecd8 }));
          addPiece(lbl, cx, y0 + 0.05, cz, (Math.random() - 0.5) * 0.7, 0.9, (Math.random() - 0.5) * 0.7, 0.020, 0.003, 0.04, '碎标签');

          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.05, cz), glassHex, 18);
          if (this.onEventToast) {
            this.onEventToast(body.isEmptyBottle
              ? `💥 「${body.label}」摔碎了！玻璃碎片散落一地`
              : `💥 「${body.origLabel}」摔碎了！玻璃碎裂、饮品洒了一地`);
          }
          return;
        }

        // 2) FRUIT SMASH (Watermelon -> sculpted curved wedges + seeds + collision; Apple/Mikan -> fruit wedges)
        if (kind === 'fruit') {
          const isMelon = body.variant === 'watermelon';
          this._spawnImpactFlash(cx, y0, cz, body.splatColor, isMelon ? 2.1 : 1.45);
          this._spawnOrganicPuddle(cx, cz, surfY, isMelon ? 0.28 : 0.13, body.splatColor, 0.88);

          const count = isMelon ? 6 : 5;
          const skinHex = body.rindColor || (body.variant === 'mikan' ? 0xff8c1a : 0xd9383a);
          const fleshHex = body.variant === 'apple' ? 0xfff0c4 : body.splatColor;

          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
            const wedge = isMelon
              ? this._buildWatermelonWedge(0.088 + Math.random() * 0.024, 0.038 + Math.random() * 0.012)
              : this._buildFruitWedge(0.036 + Math.random() * 0.008, skinHex, fleshHex);
            const sp = isMelon ? (0.58 + Math.random() * 0.82) : (0.45 + Math.random() * 0.65);
            const wy = isMelon ? (0.72 + Math.random() * 0.75) : (0.58 + Math.random() * 0.60);
            addPiece(
              wedge,
              cx + Math.cos(a) * (isMelon ? 0.06 : 0.025),
              y0 + (isMelon ? 0.055 : 0.03),
              cz + Math.sin(a) * (isMelon ? 0.06 : 0.025),
              Math.cos(a) * sp, wy, Math.sin(a) * sp,
              isMelon ? 0.064 : 0.032,
              isMelon ? 0.026 : 0.016,
              isMelon ? 0.42 : 0.14,
              isMelon ? '西瓜碎块' : `${body.origLabel}果块`
            );
          }
          this.fx.spawn('juice', new T.Vector3(cx, y0 + 0.06, cz), body.splatColor, isMelon ? 22 : 14);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔裂了！果块滚落一地（可碰撞踢动）`);
          return;
        }

        // 3) PLATE + CAKE / PUDDING SHATTER (porcelain curved shards + squashed 3D dessert mound + clamped puddle!)
        if (kind === 'terracotta_pot') {
          this._spawnImpactFlash(cx, y0, cz, 0xd88862, 1.75);
          this._spawnOrganicPuddle(cx, cz, surfY, 0.22, 0x4b3525, 0.90);

          // 7 curved terracotta shards (matte clay) with full physics collision
          const clayMat = new T.MeshToonMaterial({ color: 0xb85a3a, side: T.DoubleSide });
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const arc = 0.65 + Math.random() * 0.45;
            const rOut = 0.068 + Math.random() * 0.025;
            const rIn = rOut * 0.45;
            const sh = new T.Shape();
            sh.absarc(0, 0, rOut, -arc * 0.5, arc * 0.5, false);
            sh.absarc(0, 0, rIn, arc * 0.5, -arc * 0.5, true);
            const geo = new T.ExtrudeGeometry(sh, { depth: 0.009, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.001, bevelSegments: 1, curveSegments: 6 });
            geo.rotateX(-Math.PI * 0.5);
            geo.translate(-(rOut + rIn) * 0.42, 0, 0);
            const shard = new T.Mesh(geo, clayMat);
            const sp = 0.65 + Math.random() * 0.95;
            addPiece(shard, cx + Math.cos(a) * 0.05, y0 + 0.04, cz + Math.sin(a) * 0.05, Math.cos(a) * sp, 0.72 + Math.random() * 0.85, Math.sin(a) * sp, 0.042, 0.010, 0.18, '红陶碎片');
          }
          // 5 tumbling rich soil clods
          const soilMat = new T.MeshToonMaterial({ color: 0x4a3424 });
          for (let i = 0; i < 5; i++) {
            const a = Math.random() * Math.PI * 2;
            const sz = 0.026 + Math.random() * 0.018;
            const clod = new T.Mesh(new T.DodecahedronGeometry(sz, 0), soilMat);
            clod.scale.set(1.15, 0.72, 1.05);
            const sp = 0.35 + Math.random() * 0.65;
            addPiece(clod, cx, y0 + 0.04, cz, Math.cos(a) * sp, 0.55 + Math.random() * 0.6, Math.sin(a) * sp, sz, sz * 0.55, 0.14, '泥土团块');
          }
          // 3 detached leafy green plant sprigs
          const leafMat = new T.MeshToonMaterial({ color: 0x3f8544, side: T.DoubleSide });
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + 0.4;
            const sprig = new T.Group();
            const stem = new T.Mesh(new T.CylinderGeometry(0.003, 0.004, 0.09, 6), leafMat);
            stem.rotation.z = Math.PI * 0.48;
            sprig.add(stem);
            for (let li = -1; li <= 1; li++) {
              const lf = new T.Mesh(new T.SphereGeometry(0.020, 6, 5), leafMat);
              lf.scale.set(1.4, 0.25, 0.85);
              lf.position.set(li * 0.025, 0.006, (li % 2) * 0.015);
              sprig.add(lf);
            }
            const sp = 0.45 + Math.random() * 0.55;
            addPiece(sprig, cx, y0 + 0.06, cz, Math.cos(a) * sp, 0.65, Math.sin(a) * sp, 0.036, 0.012, 0.08, '散落绿叶');
          }
          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.05, cz), 0xb85a3a, 16);
          this.fx.spawn('crumb', new T.Vector3(cx, y0 + 0.06, cz), 0x4b3525, 18);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔碎了！红陶片与泥土散落一地（碎片可碰撞踢动）`);
          return;
        }

        if (kind === 'empty_plate') {
          this._spawnImpactFlash(cx, y0, cz, 0xfff8eb, 1.35);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const shard = this._buildPorcelainShard();
            const sp = 0.65 + Math.random() * 0.90;
            addPiece(
              shard,
              cx + Math.cos(a) * 0.04, y0 + 0.02, cz + Math.sin(a) * 0.04,
              Math.cos(a) * sp, 0.68 + Math.random() * 0.85, Math.sin(a) * sp,
              0.032, 0.006, 0.10, '碎瓷盘片'
            );
          }
          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.04, cz), 0xf8f4ec, 14);
          if (this.onEventToast) this.onEventToast(`💥 「${body.label}」摔碎了！碎瓷片散落一地`);
          return;
        }

        if (kind === 'plate_cake') {
          this._spawnImpactFlash(cx, y0, cz, 0xfff8eb, 1.6);
          const pudPos = this._spawnOrganicPuddle(cx, cz, surfY, 0.14, body.splatColor, 0.88);

          // 6 curved porcelain plate shards with real collision
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const shard = this._buildPorcelainShard();
            const sp = 0.62 + Math.random() * 0.90;
            addPiece(
              shard,
              cx + Math.cos(a) * 0.04, y0 + 0.02, cz + Math.sin(a) * 0.04,
              Math.cos(a) * sp, 0.65 + Math.random() * 0.85, Math.sin(a) * sp,
              0.032, 0.006, 0.10, '碎瓷盘片'
            );
          }

          // Squashed 3D dessert splat mound (strictly inside table bounds!)
          const mound = new T.Group();
          const mp = clampOnSurf(pudPos.x, pudPos.z, 0.055);
          if (body.variant === 'shortcake') {
            const sponge = new T.Mesh(new T.CylinderGeometry(0.052, 0.064, 0.022, 12), new T.MeshToonMaterial({ color: 0xf7e1a8 }));
            sponge.position.y = 0.011;
            mound.add(sponge);
            const cream = new T.Mesh(new T.SphereGeometry(0.042, 10, 7), new T.MeshToonMaterial({ color: 0xfffaf0 }));
            cream.scale.set(1.25, 0.45, 1.15);
            cream.position.set(0.01, 0.022, -0.006);
            mound.add(cream);
            const berry = new T.Mesh(new T.ConeGeometry(0.014, 0.024, 8), new T.MeshToonMaterial({ color: 0xe32b3d }));
            berry.position.set(0.032, 0.014, 0.025);
            berry.rotation.z = 1.25;
            mound.add(berry);
          } else {
            const cust = new T.Mesh(new T.SphereGeometry(0.048, 12, 8), new T.MeshToonMaterial({ color: 0xf5cb5c }));
            cust.scale.set(1.3, 0.42, 1.2);
            cust.position.y = 0.014;
            mound.add(cust);
            const caramel = new T.Mesh(new T.CylinderGeometry(0.038, 0.046, 0.008, 12), new T.MeshToonMaterial({ color: 0x6b2f10 }));
            caramel.position.y = 0.024;
            mound.add(caramel);
          }
          mound.position.set(mp.x, surfY + 0.003, mp.z);
          mound.scale.set(0.85, 1.45, 0.85);
          this.debrisGroup.add(mound);
          this.animFX = this.animFX || [];
          this.animFX.push({ kind: 'squash', mesh: mound, t: 0, dur: 0.26 });

          // 4 tumbling cake/cream chunks with collision
          for (let i = 0; i < 4; i++) {
            const a = Math.random() * Math.PI * 2;
            const sz = 0.020 + Math.random() * 0.014;
            const chunk = new T.Mesh(
              new T.DodecahedronGeometry(sz, 0),
              new T.MeshToonMaterial({ color: i % 2 === 0 ? body.splatColor : 0xfff9ee })
            );
            chunk.scale.set(1.2, 0.55, 1.05);
            const sp = 0.35 + Math.random() * 0.55;
            addPiece(chunk, cx, y0 + 0.03, cz, Math.cos(a) * sp, 0.5 + Math.random() * 0.6, Math.sin(a) * sp, sz, sz * 0.45, 0.08, '甜品碎块');
          }
          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.04, cz), 0xf8f4ec, 14);
          this.fx.spawn('crumb', new T.Vector3(cx, y0 + 0.05, cz), body.splatColor, 14);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔碎了！瓷盘崩裂、甜品砸烂一地`);
          return;
        }

        // 4) ICE CREAM SHATTER (popsicle / cone / cup)
        if (kind === 'ice_cream') {
          this._spawnImpactFlash(cx, y0, cz, body.splatColor, 1.5);
          const pudPos = this._spawnOrganicPuddle(cx, cz, surfY, 0.14, body.splatColor, 0.88);
          const mp = clampOnSurf(pudPos.x, pudPos.z, 0.042);

          if (body.variant === 'popsicle') {
            // Snapped wooden stick (2 halves)
            const stickMat = new T.MeshToonMaterial({ color: 0xd8b17c });
            for (let k = 0; k < 2; k++) {
              const half = new T.Mesh(new T.BoxGeometry(0.011, 0.004, 0.048), stickMat);
              const ang = k * Math.PI + (Math.random() - 0.5) * 0.6;
              addPiece(half, cx, y0 + 0.02, cz, Math.cos(ang) * 0.55, 0.55, Math.sin(ang) * 0.55, 0.024, 0.004, 0.05, '断冰棍棒');
            }
          } else if (body.variant === 'iceCreamCone') {
            // 4 crispy waffle cone shards + squashed ice cream scoop
            const coneMat = new T.MeshToonMaterial({ color: 0xd4964c });
            for (let k = 0; k < 4; k++) {
              const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
              const sh = new T.Mesh(new T.ConeGeometry(0.022, 0.042, 3), coneMat);
              sh.scale.set(1.0, 1.0, 0.25);
              addPiece(sh, cx, y0 + 0.025, cz, Math.cos(a) * 0.65, 0.65, Math.sin(a) * 0.65, 0.024, 0.008, 0.06, '脆筒碎片');
            }
            const scoop = new T.Mesh(new T.SphereGeometry(0.036, 10, 8), new T.MeshToonMaterial({ color: body.splatColor }));
            scoop.position.set(mp.x, surfY + 0.016, mp.z);
            scoop.scale.set(0.9, 1.4, 0.9);
            this.debrisGroup.add(scoop);
            this.animFX = this.animFX || [];
            this.animFX.push({ kind: 'squash', mesh: scoop, t: 0, dur: 0.24 });
          } else {
            // Crushed paper cup + squashed scoop
            const cup = new T.Mesh(new T.CylinderGeometry(0.032, 0.024, 0.052, 10), new T.MeshToonMaterial({ color: 0xf7f2e8 }));
            cup.scale.set(1.15, 0.85, 0.85);
            addPiece(cup, cx + 0.04, y0 + 0.03, cz, 0.55, 0.55, -0.35, 0.032, 0.024, 0.10, '摔扁纸杯');
            const scoop = new T.Mesh(new T.SphereGeometry(0.036, 10, 8), new T.MeshToonMaterial({ color: body.splatColor }));
            scoop.position.set(mp.x, surfY + 0.016, mp.z);
            scoop.scale.set(0.9, 1.4, 0.9);
            this.debrisGroup.add(scoop);
            this.animFX = this.animFX || [];
            this.animFX.push({ kind: 'squash', mesh: scoop, t: 0, dur: 0.24 });
          }

          // 4 frosted ice chunks with real collision
          const iceMat = new T.MeshToonMaterial({ color: body.splatColor });
          for (let i = 0; i < 4; i++) {
            const a = Math.random() * Math.PI * 2;
            const sz = 0.018 + Math.random() * 0.015;
            const chunk = new T.Mesh(new T.DodecahedronGeometry(sz, 0), iceMat);
            chunk.scale.set(1.2, 0.5, 1.1);
            const sp = 0.35 + Math.random() * 0.55;
            addPiece(chunk, cx, y0 + 0.025, cz, Math.cos(a) * sp, 0.5 + Math.random() * 0.55, Math.sin(a) * sp, sz, sz * 0.4, 0.08, '冰品碎块');
          }
          this.fx.spawn('frost', new T.Vector3(cx, y0 + 0.04, cz), body.splatColor, 16);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔烂了！雪糕砸碎化了一地`);
        }
      }

      clearDebris() {
        while (this.debrisGroup.children.length > 0) {
          this.debrisGroup.remove(this.debrisGroup.children[0]);
        }
        this.debris.length = 0;
        this.hingeAnims.length = 0;
        if (this.animFX) this.animFX.length = 0;
      }

      resetAll() {
        this.clearDebris();
        this.bodies.length = 0;
        for (let i = 0; i < this.allOriginalBodies.length; i++) {
          const b = this.allOriginalBodies[i];
          if (b.pivot.parent !== this.itemsGroup) {
            if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
            this.itemsGroup.add(b.pivot);
          }
          b.pos.copy(b.spawnPos);
          b.vel.set(0, 0, 0);
          b.yaw = b.spawnYaw;
          b.tilt = b.spawnTilt || 0;
          b.tiltVel = 0;
          b.rollAng = 0;
          b.onSurface = true;
          b.wasThrown = false;
          b.usesLeft = b.maxUses;
          b.caughtInBin = null;
          b.inContainer = b.initInContainer || null;
          b.prevPos.copy(b.spawnPos);
          b.prevVel.set(0, 0, 0);
          b._spillIgnoreCont = null;
          b._spillIgnoreTimer = 0;
          b._lidArcAnim = null;
          b._standAnim = null;
          b._sloshAmp = 0; b._sloshPhase = 0;
          if (b.initSeatedOnBin !== undefined) b.seatedOnBin = b.initSeatedOnBin;
          if (b.initShelvedIn !== undefined) b.shelvedIn = b.initShelvedIn;
          if (this.root.userData && Array.isArray(this.root.userData.colliders)) {
            const refsToAdd = Array.isArray(b._colliderRefs) ? b._colliderRefs : (b._colliderRef ? [b._colliderRef] : []);
            for (const cr of refsToAdd) {
              if (cr && !this.root.userData.colliders.includes(cr)) {
                this.root.userData.colliders.push(cr);
              }
            }
          }
          b.isEmptyBottle = false;
          b.isEmptyVessel = false;
          b.fragileKind = b.origFragileKind;
          b.consumed = false;
          b.shattered = false;
          b.label = b.origLabel;
          b.mesh.scale.copy(b.origScale);
          b.mesh.traverse((o) => {
            if (o.userData.__origVisible !== undefined) o.visible = o.userData.__origVisible;
            if (o.userData.__origScale) o.scale.copy(o.userData.__origScale);
          });
          if (typeof b.mesh.userData.__syncUmbrellaState === 'function') {
            b.mesh.userData.__umbOpen = true;
            b.mesh.userData.__syncUmbrellaState(b, false);
          }
          this._syncTransform(b);
          this.bodies.push(b);
        }
      }

      // Returns { msg, autoDropEmpty?: boolean, consumed?: boolean }
      useBody(body, isHeld = false) {
        if (!body) return { msg: '无可使用的物品' };
        const fxPos = isHeld ? null : body.pos.clone().add(new T.Vector3(0, body.meta.halfH * 0.8, 0));

        if (body.useKind === 'sweep') {
          if (fxPos) this.fx.spawn('dust', fxPos, body.fxColor || 0xe8e2d0, 12);
          return { msg: `🧹 挥动「${body.origLabel}」清扫了一番！` };
        }
        if (body.useKind === 'umbrella') {
          if (body.mesh.userData.__umbOpen === undefined) body.mesh.userData.__umbOpen = true;
          body.mesh.userData.__umbOpen = !body.mesh.userData.__umbOpen;
          const open = body.mesh.userData.__umbOpen;
          if (typeof body.mesh.userData.__syncUmbrellaState === 'function') {
            body.mesh.userData.__syncUmbrellaState(body, isHeld);
          } else {
            const cg = body.mesh.userData.__umbCanopyGroup;
            if (cg) cg.scale.set(open ? 1.0 : 0.16, open ? 1.0 : 1.35, open ? 1.0 : 0.16);
          }
          return { msg: open ? `☂️ 已撑开「${body.origLabel}」！` : `🌂 已收拢「${body.origLabel}」（捆绑带已扣紧）！` };
        }
        if (body.useKind === 'foldingChair') {
          if (body.mesh.userData.__fcFolded === undefined) body.mesh.userData.__fcFolded = false;
          body.mesh.userData.__fcFolded = !body.mesh.userData.__fcFolded;
          const folded = body.mesh.userData.__fcFolded;
          if (typeof body.mesh.userData.__syncFoldingChairState === 'function') {
            body.mesh.userData.__syncFoldingChairState(body, isHeld);
          }
          return { msg: folded ? `🪑 已折叠收拢「${body.origLabel}」（轻便易携）！` : `🪑 已展开「${body.origLabel}」（放下即可入座）！` };
        }
        if (body.useKind === 'read') {
          return { msg: `📖 翻阅了「${body.origLabel}」：泛黄的昭和旧刊与光坂町町报` };
        }
        if (body.useKind === 'knock') {
          if (!isHeld) { body.vel.y += 0.25; }
          if (fxPos) this.fx.spawn('dust', fxPos, body.fxColor || 0xc8a472, 14);
          return { msg: body.knockMsg || `✊ 敲了敲「${body.origLabel}」，发出沉实的回响！` };
        }
        if (body.useKind === 'splash') {
          if (fxPos) this.fx.spawn('fizz', fxPos, 0x8fdcf5, 18);
          return { msg: `💦 晃动「${body.origLabel}」泼出一阵水花！` };
        }

        if (body.useKind === 'weigh') {
          if (!isHeld) { body.vel.y += 0.9; body.onSurface = false; }
          if (fxPos) this.fx.spawn('juice', fxPos, body.fxColor, 8);
          return { msg: `⚖️ 掂量「${body.origLabel}」：约 ${body.weightKg.toFixed(2)}kg · 昭和时价 ¥${body.priceYen}` };
        }

        if (body.useKind === 'thermos') {
          if (fxPos) this.fx.spawn('steam', fxPos, 0xfaf7f0, 14);
          return { msg: `♨️ 拧开「${body.origLabel}」喝了一口热麦茶！` };
        }

        // ---- Bottled / canned drinks: 1 use -> turns into EMPTY bottle/can & AUTO-DISCARDS! ----
        if (body.useKind === 'drink') {
          if (body.isEmptyBottle || body.usesLeft <= 0) {
            return { msg: `「${body.label}」已经喝空了（按 G 可丢弃空瓶）` };
          }
          body.usesLeft = 0;
          body.isEmptyBottle = true;
          body.label = `空${body.origLabel}`;
          body.mesh.traverse((o) => {
            if (o === body.mesh) return;
            const nm = (o.name || '').toLowerCase();
            if (nm.startsWith('prop_') || nm === '__hk_align' || nm === 'body' || nm === 'glass' || nm === 'label') return;
            if (nm === 'cap' || nm === 'lid' || nm === 'tab' || nm === 'liquid' || nm.includes('liquid') || nm.includes('cap_') || nm.includes('_cap')) {
              if (o.userData.__origVisible === undefined) o.userData.__origVisible = o.visible;
              o.visible = false;
            }
          });
          if (fxPos) this.fx.spawn('fizz', fxPos, body.fxColor, 14);
          if (!isHeld) {
            // If used directly on table, hop/tip slightly as empty bottle
            body.vel.y += 0.55;
            body.tiltDirX = 0.6; body.tiltDirZ = 0.8;
            body.tiltVel += 3.5;
          }
          return {
            msg: `🥤 一饮而尽「${body.origLabel}」！已变成空瓶，按 G 手动丢弃或按 E 放回`,
            becameEmpty: true,
          };
        }

        // ---- Guard already-empty plate / bare stick ----
        if (body.isEmptyVessel || body.usesLeft <= 0) {
          return { msg: `「${body.label}」已经吃光了（按 G 可丢弃或按 E 放回）` };
        }

        // ---- Plated desserts (pudding / shortcake) -> keep EMPTY ceramic/silver plate in hand! ----
        if (body.variant === 'pudding' || body.variant === 'shortcake') {
          body.usesLeft = 0;
          body.isEmptyVessel = true;
          body.fragileKind = 'empty_plate';
          body.label = body.variant === 'pudding' ? '空银脚碟' : '空瓷盘';
          body.mesh.traverse((o) => {
            const nm = (o.name || '').toLowerCase();
            if (nm === 'cd_food' || nm === 'food') {
              o.traverse((ch) => {
                if (ch.userData.__origVisible === undefined) ch.userData.__origVisible = ch.visible;
                ch.visible = false;
              });
              if (o.userData.__origVisible === undefined) o.userData.__origVisible = o.visible;
              o.visible = false;
            }
          });
          if (fxPos) this.fx.spawn('crumb', fxPos, body.fxColor, 16);
          return {
            msg: `😋 吃完了「${body.origLabel}」！手里还剩「${body.label}」，按 G 丢弃(会摔碎)或按 E 放回`,
            becameEmpty: true,
          };
        }

        // ---- Popsicle -> keep BARE wooden stick in hand! ----
        if (body.variant === 'popsicle') {
          body.usesLeft = 0;
          body.isEmptyVessel = true;
          body.fragileKind = 'none';
          body.label = '光冰棍棒';
          const treatG = body.mesh.getObjectByName('treat');
          if (treatG && treatG.children.length > 1) {
            for (let ci = 1; ci < treatG.children.length; ci++) {
              const ch = treatG.children[ci];
              if (ch.userData.__origVisible === undefined) ch.userData.__origVisible = ch.visible;
              ch.visible = false;
            }
          }
          if (fxPos) this.fx.spawn('frost', fxPos, body.fxColor, 16);
          return {
            msg: `😋 吃完了「${body.origLabel}」！手里还剩「光冰棍棒」，按 G 丢弃或按 E 放回`,
            becameEmpty: true,
          };
        }

        // ---- Pure edible foods (toast, cup/cone ice cream, fruit): eaten cleanly in 1 use! ----
        body.usesLeft = 0;
        body.consumed = true;
        const idx = this.bodies.indexOf(body);
        if (idx >= 0) this.bodies.splice(idx, 1);
        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
        if (fxPos) {
          const fxKind = body.family === 'frozenTreats' ? 'frost' : (body.family === 'produceItems' ? 'juice' : 'crumb');
          this.fx.spawn(fxKind, fxPos, body.fxColor, 16);
        }
        return {
          msg: `😋 一口吃完了「${body.origLabel}」！`,
          consumed: true,
        };
      }

      collidePlayer(px, py, pz, playerR = 0.30, dt = 0.016, playerSpd = 2.4, pushDirX = 0, pushDirZ = 0) {
        const inv = new T.Matrix4().copy(this.root.matrixWorld).invert();
        const lp = new T.Vector3(px, py, pz).applyMatrix4(inv);
        const rotMat = new T.Matrix3().setFromMatrix4(inv);
        let lpdx = 0, lpdz = 0, hasPushDir = false;
        if (Math.hypot(pushDirX, pushDirZ) > 0.1) {
          const vDir = new T.Vector3(pushDirX, 0, pushDirZ).applyMatrix3(rotMat);
          const dLen = Math.hypot(vDir.x, vDir.z);
          if (dLen > 1e-4) { lpdx = vDir.x / dLen; lpdz = vDir.z / dLen; hasPushDir = true; }
        }
        const h = Math.min(0.04, Math.max(0.004, dt || 0.016));
        const pSpd = Math.max(1.5, playerSpd || 2.4);
        const F_push = pSpd > 3.2 ? 340.0 : 220.0; // Human walk (220N) / sprint (340N) pushing force
        const g = 9.81;
        let playerMoved = false;
        let bestFloorY = 0;

        for (let i = 0; i < this.bodies.length; i++) {
          const b = this.bodies[i];
          if (b.inContainer || b.immovable || b.seatedOnBin || b.mountedOn || b._lidArcAnim || b._standAnim) continue;
          if (b.shelvedIn) {
            // 闭合门/抽屉内或便携箱内部物件不触发角色外部碰撞；露天桌面/敞开层板/拉出抽屉内物件允许正常碰撞推动，静止后自动重新固定！
            if ((b.shelvedIn.requireDoorOpen && !b.shelvedIn.requireDoorOpen()) || b.shelvedIn.isPortableDocked) continue;
            const effHs = this._effectiveHalfH(b);
            const bBotS = b.pos.y - effHs, bTopS = b.pos.y + effHs;
            const bRadS = this._effectiveRadiusXZ(b);
            const distS = Math.hypot(lp.x - b.pos.x, lp.z - b.pos.z);
            if (bTopS <= lp.y + 0.02 || bBotS >= lp.y + 1.55 || distS >= playerR + bRadS) continue;
            this._detachFromShelfForMotion(b, 0.45);
          }
          const effH = this._effectiveHalfH(b);
          const bodyBottomY = b.pos.y - effH;
          const bodyTopY = b.pos.y + effH;
          if (bodyBottomY > lp.y + 1.55) continue;

          // 0) Universal Dynamic Step-On / Jump-On Eligibility:
          //    - Tier 1 (Walk-On): heavy low flat items (flatBody && mass >= 20kg && topY <= 0.30m, e.g. 30-60kg coffee sacks)
          //    - Tier 2 (Jump-On): sturdy heavy upright barrels/drums/boxes (mass >= 25kg && tilt < 0.20 && non-fragile && non-sphere)
          const isSturdyStandable = (
            b.fragileKind !== 'glass' && b.fragileKind !== 'glass_bottle' &&
            b.meta.shape !== 'sphere' &&
            !b.isLidFor &&
            (b.flatBody ? (b.mass >= 20.0) : (b.isWheel ? (b.tilt < 0.22) : (b.mass >= 25.0 && b.tilt < 0.20)))
          );

          // 1) Detect overlap & contact normal (pointing from player -> body)
          let nx = 0, nz = 0, overlap = 0;
          if (Array.isArray(b.exactColliders) && b.exactColliders.length > 0) {
            // Single-source-of-truth exact 3D capsule/tapered-cylinder collision matching [B] wireframe 1:1!
            this.root.updateMatrixWorld(true);
            const rootInv = new T.Matrix4().copy(this.root.matrixWorld).invert();
            const p0 = new T.Vector3(), p1 = new T.Vector3(), pt = new T.Vector3();
            let maxOv = 0, bestNx = 0, bestNz = 0;
            const mLocal = new T.Matrix4();
            const mLocalInv = new T.Matrix4();
            const lpLocal = new T.Vector3();
            const nLocal = new T.Vector3();
            const nWorld = new T.Vector3();
            const rotMat = new T.Matrix3();
            for (let ci = 0; ci < b.exactColliders.length; ci++) {
              const col = b.exactColliders[ci];
              if (!col || col.disabled || !col.node) continue;
              mLocal.multiplyMatrices(rootInv, col.node.matrixWorld);
              if ((col.shape === 'cylinder' || col.shape === 'capsule') && Array.isArray(col.p0) && Array.isArray(col.p1)) {
                p0.set(col.p0[0], col.p0[1], col.p0[2]).applyMatrix4(mLocal);
                p1.set(col.p1[0], col.p1[1], col.p1[2]).applyMatrix4(mLocal);
                const rBot = col.radiusBottom !== undefined ? col.radiusBottom : (col.radius || 0.05);
                const rTop = col.radiusTop !== undefined ? col.radiusTop : (col.radius || 0.05);
                for (let si = 0; si <= 6; si++) {
                  const t = si / 6;
                  pt.lerpVectors(p0, p1, t);
                  const rSlice = rBot + (rTop - rBot) * t;
                  if (pt.y + rSlice < lp.y || pt.y - rSlice > lp.y + 1.55) continue;
                  const dx = pt.x - lp.x, dz = pt.z - lp.z;
                  const dist = Math.hypot(dx, dz);
                  const minD = playerR + rSlice;
                  if (dist < minD) {
                    const ov = minD - dist;
                    if (ov > maxOv) {
                      maxOv = ov;
                      if (dist > 1e-4) { bestNx = dx / dist; bestNz = dz / dist; }
                      else { bestNx = 0; bestNz = 1; }
                    }
                  }
                }
              } else if (col.shape === 'sphere') {
                const ctr = col.center || [0, 0, 0];
                pt.set(ctr[0], ctr[1], ctr[2]).applyMatrix4(mLocal);
                const r = col.radius || col.r || 0.05;
                if (pt.y + r < lp.y || pt.y - r > lp.y + 1.55) continue;
                const dx = pt.x - lp.x, dz = pt.z - lp.z;
                const dist = Math.hypot(dx, dz);
                const minD = playerR + r;
                if (dist < minD) {
                  const ov = minD - dist;
                  if (ov > maxOv) {
                    maxOv = ov;
                    if (dist > 1e-4) { bestNx = dx / dist; bestNz = dz / dist; }
                    else { bestNx = 0; bestNz = 1; }
                  }
                }
              } else {
                let minX, maxX, minY, maxY, minZ, maxZ;
                if (Array.isArray(col.box) && col.box.length === 6) {
                  [minX, maxX, minY, maxY, minZ, maxZ] = col.box;
                } else if (Array.isArray(col.center) && Array.isArray(col.size)) {
                  minX = col.center[0] - col.size[0] * 0.5; maxX = col.center[0] + col.size[0] * 0.5;
                  minY = col.center[1] - col.size[1] * 0.5; maxY = col.center[1] + col.size[1] * 0.5;
                  minZ = col.center[2] - col.size[2] * 0.5; maxZ = col.center[2] + col.size[2] * 0.5;
                } else continue;
                // Sample 3 heights on player cylinder against OBB in col.node local space
                mLocalInv.copy(mLocal).invert();
                rotMat.setFromMatrix4(mLocal);
                for (let hi = 0; hi < 3; hi++) {
                  const sampleY = lp.y + 0.15 + hi * 0.55;
                  lpLocal.set(lp.x, sampleY, lp.z).applyMatrix4(mLocalInv);
                  const cx = Math.max(minX, Math.min(maxX, lpLocal.x));
                  const cy = Math.max(minY, Math.min(maxY, lpLocal.y));
                  const cz = Math.max(minZ, Math.min(maxZ, lpLocal.z));
                  const dlx = lpLocal.x - cx, dly = lpLocal.y - cy, dlz = lpLocal.z - cz;
                  const d2 = dlx * dlx + dly * dly + dlz * dlz;
                  if (d2 >= playerR * playerR) continue;
                  const dist = Math.sqrt(d2);
                  let ov = 0;
                  if (dist > 1e-4) {
                    nLocal.set(-dlx / dist, -dly / dist, -dlz / dist);
                    ov = playerR - dist;
                  } else {
                    const px = Math.min(lpLocal.x - minX, maxX - lpLocal.x);
                    const pz = Math.min(lpLocal.z - minZ, maxZ - lpLocal.z);
                    if (px < pz) { nLocal.set(lpLocal.x - minX < maxX - lpLocal.x ? 1 : -1, 0, 0); ov = px + playerR; }
                    else { nLocal.set(0, 0, lpLocal.z - minZ < maxZ - lpLocal.z ? 1 : -1); ov = pz + playerR; }
                  }
                  nWorld.copy(nLocal).applyMatrix3(rotMat);
                  const hLen = Math.hypot(nWorld.x, nWorld.z);
                  if (hLen > 1e-4 && ov > maxOv) {
                    maxOv = ov;
                    bestNx = nWorld.x / hLen;
                    bestNz = nWorld.z / hLen;
                  }
                }
              }
            }
            if (maxOv <= 0) continue;
            overlap = maxOv;
            nx = bestNx;
            nz = bestNz;
          } else if (b.meta.shape === 'box' && b.tilt < 0.35) {
            const loc = worldToLocalXZ(lp.x - b.pos.x, lp.z - b.pos.z, b.yaw);
            const lx = loc.x, lz = loc.z;
            const hx = b.meta.halfX, hz = b.meta.halfZ;
            const cx = Math.max(-hx, Math.min(hx, lx));
            const cz = Math.max(-hz, Math.min(hz, lz));
            const dlx = lx - cx, dlz = lz - cz;
            const d2 = dlx * dlx + dlz * dlz;
            if (d2 >= playerR * playerR) continue;
            const dist = Math.sqrt(d2);
            let lnx = 0, lnz = 1;
            if (dist > 1e-4) {
              lnx = dlx / dist; lnz = dlz / dist;
              overlap = playerR - dist;
            } else {
              const pxPen = hx - Math.abs(lx), pzPen = hz - Math.abs(lz);
              if (pxPen < pzPen) { lnx = lx >= 0 ? 1 : -1; lnz = 0; overlap = pxPen + playerR; }
              else { lnx = 0; lnz = lz >= 0 ? 1 : -1; overlap = pzPen + playerR; }
            }
            const wN = localToWorldXZ(-lnx, -lnz, b.yaw);
            nx = wN.x; nz = wN.z;
          } else {
            const dx = b.pos.x - lp.x;
            const dz = b.pos.z - lp.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 1e-4) continue;
            nx = dx / dist; nz = dz / dist;
            const minD = playerR + this._supportXZ(b, nx, nz);
            if (dist >= minD) continue;
            overlap = minD - dist;
          }

          // 1.5) Step-On / Jump-On Check BEFORE horizontal blocking:
          //      If body is sturdy & player's feet are within step-up (0.30m for flat sacks / 0.22m for barrels & drums) -> stand on top!
          if (isSturdyStandable) {
            const stepMargin = (b.flatBody || (b.isWheel && b.tilt < 0.22)) ? 0.30 : 0.22;
            if (lp.y >= bodyTopY - stepMargin) {
              if (bodyTopY > bestFloorY) bestFloorY = bodyTopY;
              continue; // Player walks/lands cleanly on top — no horizontal push-out!
            }
          }
          // If player is completely above the body's top (mid-jump over a light item), skip side collision
          if (lp.y >= bodyTopY + 0.04) continue;

          // 2) ALWAYS push the PLAYER back out of the solid body first (ZERO bulldozer position-teleporting of objects!)
          lp.x -= nx * overlap;
          lp.z -= nz * overlap;
          playerMoved = true;

          // 3) Compute effective push direction aligned with player's walk/look vector
          let pxDir = nx, pzDir = nz;
          if (hasPushDir && (lpdx * nx + lpdz * nz) > 0.15) {
            const bx = lpdx * 0.80 + nx * 0.20, bz = lpdz * 0.80 + nz * 0.20;
            const bl = Math.hypot(bx, bz) || 1;
            pxDir = bx / bl; pzDir = bz / bl;
          }

          // 4) True Static & Kinetic Anisotropic Friction:
          //    Object ONLY moves if player's pushing force overcomes its static friction threshold!
          if (b.meta.shape === 'cylinder' && b.tilt >= 0.95 && b.rollable) {
            // Lying cylinder: decompose player push into PERPENDICULAR (easy roll!) vs AXIAL (hard scrape!)
            const axLen = Math.hypot(b.tiltDirX, b.tiltDirZ) || 1;
            const ux = b.tiltDirX / axLen, uz = b.tiltDirZ / axLen;
            const rx = -uz, rz = ux;
            const cPar = pxDir * ux + pzDir * uz;
            const cPerp = pxDir * rx + pzDir * rz;

            const lf = this._getLiquidFillState(b);
            const muRollEff = Math.max(0.10, (b.muRoll || 0.16) * (1.0 + lf.slosh * 0.25));
            const Fs_roll = muRollEff * b.mass * g;
            // End-on rim scraping is ~1.18x flat slide: empty 18kg (117N) CAN be pushed slowly, 55-200kg (357-1300N) blocks!
            const Fs_ax   = Math.max(0.42, b.muSlide || 0.56) * 1.18 * b.mass * g;
            const F_perp = F_push * Math.abs(cPerp);
            const F_par  = F_push * Math.abs(cPar);

            // Rolling axis: strongly differentiated by mass & liquid fill (empty brisk, half sluggish+slosh, full very heavy/slow!)
            if (F_perp > Fs_roll * 0.75) {
              const massRollScale = b.isWheel ? (1 / (1 + b.mass * 0.095)) : (1 / (1 + b.mass * 0.026));
              const rollRatio = Math.min(1.0, (F_perp - Fs_roll * 0.75) / (F_push + Fs_roll * 0.5));
              const vRollCap = b.isWheel ? 0.92 : 1.75;
              const vRollTarget = Math.sign(cPerp) * Math.min(vRollCap, pSpd * (0.24 + 0.76 * rollRatio) * massRollScale * (1.0 - lf.slosh * 0.08));
              const curPerp = b.vel.x * rx + b.vel.z * rz;
              const accelRate = Math.max(6.0, 32.0 * massRollScale); // Heavy full barrel takes noticeably longer to get rolling!
              const dv = (vRollTarget - curPerp) * Math.min(1.0, accelRate * h);
              b.vel.x += rx * dv;
              b.vel.z += rz * dv;
              b._beingPushed = 0.10;
              if (lf.slosh > 0.2) {
                b._sloshAmp = Math.min(0.32, (b._sloshAmp || 0) + 1.2 * lf.slosh * h);
                b._sloshSign = Math.sign(cPerp);
                b._sloshPhase = 0;
              }
            }
            // Standing wheel/tire pushed sideways by player walking into its flat face: tip away from player!
            if (b.isWheel && Math.abs(cPar) > 0.52 && F_par > 75) {
              if (cPar > 0 && b.tilt > 1.45) {
                b.tiltDirX = -ux;
                b.tiltDirZ = -uz;
                b.rollAng = -b.rollAng;
              }
              const walkTipAcc = Math.min(18.0, (F_par / Math.max(4.0, b.mass * g)) * 8.5);
              b.tiltVel = Math.max(-3.8, b.tiltVel - walkTipAcc * h);
            }
            // Axial end-on axis: empty barrel slides slowly with heavy scrape; half/full barrel completely blocks!
            if (F_par > Fs_ax) {
              const axRatio = Math.min(0.85, (F_par - Fs_ax) / F_push);
              const massAxScale = 1 / (1 + Math.max(0, b.mass - 4.0) * 0.055);
              const vAxTarget = Math.sign(cPar) * Math.min(0.62, pSpd * (0.20 + 0.65 * axRatio) * massAxScale);
              const curPar = b.vel.x * ux + b.vel.z * uz;
              const dv = (vAxTarget - curPar) * Math.min(1.0, 32.0 * h);
              b.vel.x += ux * dv;
              b.vel.z += uz * dv;
            }
          } else {
            // Upright cylinders, boxes, cones, flat items: real Newtonian F_push vs static friction Fs = muSlide * m * g
            const Fs = Math.max(0.35, b.muSlide || 0.55) * b.mass * g;
            if (F_push > Fs) {
              const netRatio = Math.min(1.0, (F_push - Fs) / F_push);
              const massScale = 1 / (1 + Math.max(0, b.mass - 2.0) * 0.045);
              const targetSpd = Math.min(1.65, pSpd * (0.22 + 0.78 * netRatio) * massScale);
              const vn = b.vel.x * pxDir + b.vel.z * pzDir;
              if (vn < targetSpd) {
                const dv = (targetSpd - vn) * Math.min(1.0, 36.0 * h);
                b.vel.x += pxDir * dv;
                b.vel.z += pzDir * dv;
              }
              // Only ultra-light paper (< 0.25kg) flutters slightly
              if (b.mass < 0.25 && !b.flatBody) {
                b.vel.y = Math.max(b.vel.y, 0.05);
              }
              // Tipping torque (strictly AWAY from player thanks to fixed right-hand rule!)
              if (!b.flatBody && b.meta.shape !== 'sphere' && b.tilt < 0.35) {
                if (b.meta.shape === 'box') this._setBoxTiltFromWorldDir(b, pxDir, pzDir);
                else { b.tiltDirX = pxDir; b.tiltDirZ = pzDir; }
                if (b.mass <= 6.5) {
                  b.tiltVel = Math.min(2.4, b.tiltVel + 6.5 * netRatio * h);
                } else if (b.mass <= 20.0) {
                  b.tiltVel = Math.min(0.42, b.tiltVel + 1.2 * netRatio * h);
                }
              }
            }
          }
        }
        // Player also physically collides with & kicks shattered debris (watermelon wedges, glass/plate shards!)
        for (let i = 0; i < this.debris.length; i++) {
          const d = this.debris[i];
          if (d.mesh.position.y > 0.52) continue;
          const dx = d.mesh.position.x - lp.x;
          const dz = d.mesh.position.z - lp.z;
          const dist = Math.hypot(dx, dz);
          const minD = playerR + (d.radius || 0.035);
          if (dist < minD && dist > 1e-4) {
            const nx = dx / dist, nz = dz / dist;
            const overlap = minD - dist;
            d.mesh.position.x += nx * (overlap + 0.006);
            d.mesh.position.z += nz * (overlap + 0.006);
            const kick = Math.min(1.65, 1.05 / Math.max(0.45, Math.sqrt(d.mass || 0.2)));
            d.vx += nx * kick;
            d.vz += nz * kick;
            d.vy = Math.max(d.vy, 0.22);
            d.rx = (Math.random() - 0.5) * 9;
            d.ry = (Math.random() - 0.5) * 7;
            d.rz = (Math.random() - 0.5) * 9;
            d.settled = false;
          }
        }
        if (playerMoved || bestFloorY > 0.001) {
          const outW = new T.Vector3(lp.x, bestFloorY, lp.z).applyMatrix4(this.root.matrixWorld);
          const floorWorldY = bestFloorY > 0.001 ? outW.y : 0;
          return { x: outW.x, z: outW.z, moved: playerMoved, floorY: floorWorldY };
        }
        return null;
      }

      addThrownBody(body, worldPos, worldVel, markAsThrown = true) {
        if (!body) return;
        this.root.updateMatrixWorld(true);
        const inv = new T.Matrix4().copy(this.root.matrixWorld).invert();
        const localPos = worldPos.clone().applyMatrix4(inv);
        const rotMat = new T.Matrix3().setFromMatrix4(inv);
        const localVel = worldVel.clone().applyMatrix3(rotMat);

        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
        this.itemsGroup.add(body.pivot);
        if (typeof body.mesh.userData.__syncUmbrellaState === 'function') {
          body.mesh.userData.__syncUmbrellaState(body, false);
        }
        if (typeof body.mesh.userData.__syncFoldingChairState === 'function') {
          body.mesh.userData.__syncFoldingChairState(body, false);
        }
        body.pos.copy(localPos);
        body.vel.copy(localVel);
        body.onSurface = false;
        body.wasThrown = markAsThrown;
        if (body.meta.shape !== 'sphere' && !body.flatBody) {
          const spd = Math.hypot(localVel.x, localVel.z) || 1;
          body.tiltDirX = localVel.x / spd;
          body.tiltDirZ = localVel.z / spd;
          body.tilt = 0.35;
          body.tiltVel = 4.0;
        } else if (body.flatBody) {
          body.tilt = 0;
          body.tiltVel = 0;
        }
        this._syncTransform(body);
        if (!this.bodies.includes(body)) this.bodies.push(body);
      }

      placeBodyAt(body, worldPos) {
        if (!body) return;
        this.root.updateMatrixWorld(true);
        const inv = new T.Matrix4().copy(this.root.matrixWorld).invert();
        const lp = worldPos.clone().applyMatrix4(inv);
        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
        this.itemsGroup.add(body.pivot);
        if (typeof body.mesh.userData.__syncUmbrellaState === 'function') {
          body.mesh.userData.__syncUmbrellaState(body, false);
        }
        if (typeof body.mesh.userData.__syncFoldingChairState === 'function') {
          body.mesh.userData.__syncFoldingChairState(body, false);
        }
        body.tilt = body.spawnTilt || 0;
        body.tiltVel = 0;
        const effH = this._effectiveHalfH(body);
        const rXZ = this._effectiveRadiusXZ(body);
        const bHX = Math.max(rXZ, (body.meta && body.meta.halfX) || rXZ);
        const bHZ = Math.max(rXZ, (body.meta && body.meta.halfZ) || rXZ);
        let px = lp.x, pz = lp.z;
        let surfY = this.surfaceYAt(px, pz);
        let py = Math.max(surfY + effH + 0.005, lp.y);

        // 1) 真实碰撞分离：严禁放置时穿入当前资产的实体碰撞体（如手推车铁架、贩卖机机身、货柜侧壁）
        const cols = (this.root && this.root.userData && Array.isArray(this.root.userData.colliders)) ? this.root.userData.colliders : null;
        if (cols && cols.length > 0) {
          const _tmpV = new T.Vector3();
          const _relM = new T.Matrix4();
          for (let pass = 0; pass < 4; pass++) {
            let moved = false;
            for (let ci = 0; ci < cols.length; ci++) {
              const c = cols[ci];
              if (!c || c.isDynamicBody || c === body._colliderRef) continue;
              if (c.kind && c.kind !== 'solid' && c.kind !== 'climbable') continue;
              let cMinX, cMaxX, cMinY, cMaxY, cMinZ, cMaxZ;
              if ((c.shape === 'cylinder' || c.shape === 'capsule') && Array.isArray(c.p0) && Array.isArray(c.p1)) {
                const rad = c.radius || c.r || 0.05;
                cMinX = Math.min(c.p0[0], c.p1[0]) - rad; cMaxX = Math.max(c.p0[0], c.p1[0]) + rad;
                cMinY = Math.min(c.p0[1], c.p1[1]) - (c.shape === 'capsule' ? rad : 0);
                cMaxY = Math.max(c.p0[1], c.p1[1]) + (c.shape === 'capsule' ? rad : 0);
                cMinZ = Math.min(c.p0[2], c.p1[2]) - rad; cMaxZ = Math.max(c.p0[2], c.p1[2]) + rad;
              } else if (Array.isArray(c.box) && c.box.length === 6) {
                // HKProps collider box 顺序为 [x0, x1, y0, y1, z0, z1]
                [cMinX, cMaxX, cMinY, cMaxY, cMinZ, cMaxZ] = c.box;
              } else if (Array.isArray(c.size) && c.size.length === 3) {
                const ctr = c.center || [0, 0, 0];
                cMinX = ctr[0] - c.size[0] * 0.5; cMaxX = ctr[0] + c.size[0] * 0.5;
                cMinY = ctr[1] - c.size[1] * 0.5; cMaxY = ctr[1] + c.size[1] * 0.5;
                cMinZ = ctr[2] - c.size[2] * 0.5; cMaxZ = ctr[2] + c.size[2] * 0.5;
              } else {
                continue;
              }
              const bindNode = (c.node && c.node.isObject3D) ? c.node : ((c.bindTo && c.bindTo.isObject3D) ? c.bindTo : null);
              if (bindNode && bindNode !== this.root) {
                bindNode.updateMatrixWorld(true);
                _relM.multiplyMatrices(inv, bindNode.matrixWorld);
                let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
                const xs = [cMinX, cMaxX], ys = [cMinY, cMaxY], zs = [cMinZ, cMaxZ];
                for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) for (let iz = 0; iz < 2; iz++) {
                  _tmpV.set(xs[ix], ys[iy], zs[iz]).applyMatrix4(_relM);
                  if (_tmpV.x < x0) x0 = _tmpV.x; if (_tmpV.x > x1) x1 = _tmpV.x;
                  if (_tmpV.y < y0) y0 = _tmpV.y; if (_tmpV.y > y1) y1 = _tmpV.y;
                  if (_tmpV.z < z0) z0 = _tmpV.z; if (_tmpV.z > z1) z1 = _tmpV.z;
                }
                cMinX = x0; cMaxX = x1; cMinY = y0; cMaxY = y1; cMinZ = z0; cMaxZ = z1;
              }
              // 忽略纯地坪/大底座薄板（高 < 0.04m 且面积大）
              if (cMaxY - cMinY < 0.035 && (cMaxX - cMinX) > 0.6 && (cMaxZ - cMinZ) > 0.6) continue;
              const bMinY = py - effH, bMaxY = py + effH;
              if (bMaxY <= cMinY + 0.005 || bMinY >= cMaxY - 0.005) continue;
              const exMinX = cMinX - bHX - 0.012, exMaxX = cMaxX + bHX + 0.012;
              const exMinZ = cMinZ - bHZ - 0.012, exMaxZ = cMaxZ + bHZ + 0.012;
              if (px > exMinX && px < exMaxX && pz > exMinZ && pz < exMaxZ) {
                // 若瞄准点高于碰撞体顶面附近且顶面较平，优先稳放在顶面上；否则沿最小穿透轴推出
                if (lp.y >= cMaxY - 0.08 && (cMaxX - cMinX) >= 0.16 && (cMaxZ - cMinZ) >= 0.16) {
                  py = Math.max(py, cMaxY + effH + 0.006);
                } else {
                  const dL = px - exMinX, dR = exMaxX - px;
                  const dB = pz - exMinZ, dF = exMaxZ - pz;
                  const mD = Math.min(dL, dR, dB, dF);
                  if (mD === dL) px = exMinX;
                  else if (mD === dR) px = exMaxX;
                  else if (mD === dB) pz = exMinZ;
                  else pz = exMaxZ;
                }
                moved = true;
              }
            }
            if (!moved) break;
          }
        }

        // 2) 与同场景其它未装载物体分离，防止箱子/瓶子重叠插在一起
        for (let pass = 0; pass < 3; pass++) {
          let moved = false;
          for (let bi = 0; bi < this.bodies.length; bi++) {
            const o = this.bodies[bi];
            if (!o || o === body || o.shattered || o.mountedOn) continue;
            const oH = this._effectiveHalfH(o);
            if (Math.abs(py - o.pos.y) >= (effH + oH - 0.01)) continue;
            const oR = this._effectiveRadiusXZ(o);
            const minDist = rXZ + oR + 0.015;
            const dx = px - o.pos.x, dz = pz - o.pos.z;
            const d = Math.hypot(dx, dz);
            if (d < minDist) {
              const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
              px = o.pos.x + nx * minDist;
              pz = o.pos.z + nz * minDist;
              moved = true;
            }
          }
          if (!moved) break;
        }

        surfY = this.surfaceYAt(px, pz);
        py = Math.max(surfY + effH + 0.005, py);
        body.pos.set(px, py, pz);
        body.vel.set(0, 0, 0);
        body.onSurface = false;
        body.wasThrown = false;
        this._syncTransform(body);
        if (!this.bodies.includes(body)) this.bodies.push(body);
      }

      update(dt) {
        const clampedDt = Math.min(0.04, Math.max(0.001, dt));
        this.fx.update(clampedDt);

        const g = 9.81;

        // Update shatter visual FX (puddle expansion, impact flash, cake/scoop squash spring)
        if (this.animFX && this.animFX.length > 0) {
          for (let i = this.animFX.length - 1; i >= 0; i--) {
            const fx = this.animFX[i];
            fx.t += clampedDt;
            const p = Math.min(1, fx.t / fx.dur);
            if (fx.kind === 'puddle') {
              const ease = 1 - Math.pow(1 - p, 3);
              fx.mesh.scale.setScalar(0.18 + 0.82 * ease);
              if (p >= 1) this.animFX.splice(i, 1);
            } else if (fx.kind === 'flash') {
              const ease = 1 - Math.pow(1 - p, 2);
              fx.mesh.scale.setScalar(0.25 + (fx.maxScale - 0.25) * ease);
              fx.mesh.material.opacity = Math.max(0, 0.92 * (1 - p));
              if (p >= 1) {
                this.debrisGroup.remove(fx.mesh);
                fx.mesh.geometry.dispose();
                fx.mesh.material.dispose();
                this.animFX.splice(i, 1);
              }
            } else if (fx.kind === 'squash') {
              const sy = p < 0.45
                ? 1.45 - (p / 0.45) * 0.92
                : 0.53 + Math.sin(((p - 0.45) / 0.55) * Math.PI) * 0.20 + ((p - 0.45) / 0.55) * 0.19;
              const sxz = 1 / Math.sqrt(Math.max(0.45, sy));
              fx.mesh.scale.set(sxz, sy, sxz);
              if (p >= 1) {
                fx.mesh.scale.set(1.16, 0.74, 1.16);
                this.animFX.splice(i, 1);
              }
            }
          }
        }

        // Smooth continuous lid / flap hinge animations
        if (this.hingeAnims.length > 0) {
          for (let i = this.hingeAnims.length - 1; i >= 0; i--) {
            const a = this.hingeAnims[i];
            a.t += clampedDt;
            const u = Math.min(1, a.t / a.duration);
            const e = a.linear ? u : (1 - Math.pow(1 - u, 3));
            const val = a.start + (a.target - a.start) * e;
            a.inter.value = val;
            if (typeof a.inter.setValue === 'function') a.inter.setValue(val);
            if (u >= 1) this.hingeAnims.splice(i, 1);
          }
        }

        // Update shattered debris pieces with FULL solid table-wall, plinth, debris-debris, and body collision!
        const sp = this.spec;
        for (let i = 0; i < this.debris.length; i++) {
          const d = this.debris[i];
          if (d.settled) continue;
          d.vy -= g * clampedDt;
          d.mesh.position.x += d.vx * clampedDt;
          d.mesh.position.y += d.vy * clampedDt;
          d.mesh.position.z += d.vz * clampedDt;
          d.mesh.rotation.x += d.rx * clampedDt;
          d.mesh.rotation.y += d.ry * clampedDt;
          d.mesh.rotation.z += d.rz * clampedDt;

          // Solid 3D table side-wall collision for debris below tabletop
          const dr = d.radius || 0.03;
          if (!sp.noTable && (d.mesh.position.y - d.halfH) < sp.tableTopY - 0.04) {
            const exMinX = sp.minX - dr, exMaxX = sp.maxX + dr;
            const exMinZ = sp.minZ - dr, exMaxZ = sp.maxZ + dr;
            if (d.mesh.position.x > exMinX && d.mesh.position.x < exMaxX && d.mesh.position.z > exMinZ && d.mesh.position.z < exMaxZ) {
              const dL = d.mesh.position.x - exMinX, dR = exMaxX - d.mesh.position.x;
              const dB = d.mesh.position.z - exMinZ, dF = exMaxZ - d.mesh.position.z;
              const mD = Math.min(dL, dR, dB, dF);
              if (mD === dL) { d.mesh.position.x = exMinX; if (d.vx > 0) d.vx = -d.vx * 0.35; }
              else if (mD === dR) { d.mesh.position.x = exMaxX; if (d.vx < 0) d.vx = -d.vx * 0.35; }
              else if (mD === dB) { d.mesh.position.z = exMinZ; if (d.vz > 0) d.vz = -d.vz * 0.35; }
              else { d.mesh.position.z = exMaxZ; if (d.vz < 0) d.vz = -d.vz * 0.35; }
            }
          }

          const sbDebris = this._getStageBounds();
          if (sbDebris && sbDebris.kind === 'studio') {
            const maxR = Math.max(0.1, (Number.isFinite(sbDebris.radius) ? sbDebris.radius : 2.35) - 0.19 - dr);
            const rA = Math.hypot(d.mesh.position.x, d.mesh.position.z);
            if (rA > maxR && rA > 1e-4) {
              const nx = d.mesh.position.x / rA, nz = d.mesh.position.z / rA;
              d.mesh.position.x = nx * maxR;
              d.mesh.position.z = nz * maxR;
              const vr = d.vx * nx + d.vz * nz;
              if (vr > 0) { d.vx -= 1.3 * vr * nx; d.vz -= 1.3 * vr * nz; }
            }
          } else {
            const outD = { x: d.mesh.position.x, z: d.mesh.position.z };
            if (this._resolveWorldWallsLocal(d.mesh.position.x, d.mesh.position.z, d.mesh.position.y, dr, outD)) {
              const mx = outD.x - d.mesh.position.x, mz = outD.z - d.mesh.position.z;
              d.mesh.position.x = outD.x;
              d.mesh.position.z = outD.z;
              const nLen = Math.hypot(mx, mz);
              if (nLen > 1e-5) {
                const nx = mx / nLen, nz = mz / nLen;
                const vr = d.vx * nx + d.vz * nz;
                if (vr < 0) { d.vx -= 1.25 * vr * nx; d.vz -= 1.25 * vr * nz; }
              }
            }
          }

          const debrisFloorY = this._getFloorLocalY(d.mesh.position.x, d.mesh.position.z, d.mesh.position.y);
          const surfY = (this.isOverTable(d.mesh.position.x, d.mesh.position.z) && d.mesh.position.y >= sp.tableTopY - 0.04)
            ? sp.tableTopY : debrisFloorY;
          if (d.mesh.position.y <= surfY + d.halfH) {
            d.mesh.position.y = surfY + d.halfH;
            d.vy = Math.abs(d.vy) > 0.35 ? -d.vy * (d.restitution || 0.22) : 0;
            const damp = Math.pow(0.025, clampedDt);
            d.vx *= damp; d.vz *= damp;
            d.rx *= damp; d.ry *= damp; d.rz *= damp;
            if (Math.hypot(d.vx, d.vz) < 0.025 && d.vy === 0) d.settled = true;
          }
        }

        // Debris <-> Debris pairwise collision (watermelon wedges & shards push each other apart!)
        for (let i = 0; i < this.debris.length; i++) {
          const a = this.debris[i];
          const ra = a.radius || 0.03;
          for (let j = i + 1; j < this.debris.length; j++) {
            const b = this.debris[j];
            const rb = b.radius || 0.03;
            if (Math.abs(a.mesh.position.y - b.mesh.position.y) > (a.halfH + b.halfH + 0.04)) continue;
            const dx = b.mesh.position.x - a.mesh.position.x;
            const dz = b.mesh.position.z - a.mesh.position.z;
            const dist = Math.hypot(dx, dz);
            const minD = ra + rb;
            if (dist < minD && dist > 1e-5) {
              const nx = dx / dist, nz = dz / dist;
              const pen = (minD - dist) * 0.5;
              a.mesh.position.x -= nx * pen; a.mesh.position.z -= nz * pen;
              b.mesh.position.x += nx * pen; b.mesh.position.z += nz * pen;
              const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
              const vn = rvx * nx + rvz * nz;
              if (vn < 0) {
                const imp = -0.62 * vn;
                a.vx -= imp * nx; a.vz -= imp * nz;
                b.vx += imp * nx; b.vz += imp * nz;
                a.settled = false; b.settled = false;
              }
            }
          }
        }

        // Debris <-> Intact Bodies collision
        for (let i = 0; i < this.debris.length; i++) {
          const d = this.debris[i];
          const rd = d.radius || 0.03;
          for (let j = 0; j < this.bodies.length; j++) {
            const b = this.bodies[j];
            if (b.shattered) continue;
            const rb = this._effectiveRadiusXZ(b);
            if (Math.abs(d.mesh.position.y - b.pos.y) > (d.halfH + this._effectiveHalfH(b) + 0.03)) continue;
            const dx = d.mesh.position.x - b.pos.x;
            const dz = d.mesh.position.z - b.pos.z;
            const dist = Math.hypot(dx, dz);
            const minD = rd + rb;
            if (dist < minD && dist > 1e-5) {
              const nx = dx / dist, nz = dz / dist;
              const pen = minD - dist;
              d.mesh.position.x += nx * pen * 0.75; d.mesh.position.z += nz * pen * 0.75;
              b.pos.x -= nx * pen * 0.25; b.pos.z -= nz * pen * 0.25;
              const rvx = d.vx - b.vel.x, rvz = d.vz - b.vel.z;
              const vn = rvx * nx + rvz * nz;
              if (vn < 0) {
                const imp = -0.75 * vn;
                d.vx += imp * nx; d.vz += imp * nz;
                b.vel.x -= imp * 0.25 * nx; b.vel.z -= imp * 0.25 * nz;
                d.settled = false;
              }
            }
          }
        }

        const sub = 4;
        const h = clampedDt / sub;
        const s = this.spec;
        const toShatter = [];

        for (let step = 0; step < sub; step++) {
          for (let i = 0; i < this.bodies.length; i++) {
            const c = this.bodies[i];
            if (c.container) {
              c.prevPos.copy(c.pos);
              c.prevVel.copy(c.vel);
            }
          }
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (b.shattered) continue;
            if (b.immovable) {
              b.vel.set(0, 0, 0); b.tilt = 0; b.tiltVel = 0; b.rollAng = 0;
              continue;
            }
            if (b._standAnim) {
              const sa = b._standAnim;
              sa.t += h;
              const u = Math.min(1, sa.t / sa.dur);
              const ease = 1 - Math.pow(1 - u, 3);
              const tgt = sa.targetTilt ?? 0;
              b.tilt = sa.startTilt + (tgt - sa.startTilt) * ease;
              b.rollAng = sa.startRoll * (1 - ease);
              b.tiltVel = 0;
              b.vel.set(0, 0, 0);
              const surfY = this.surfaceYAt(b.pos.x, b.pos.z);
              b.pos.y = surfY + this._effectiveHalfH(b);
              b.onSurface = true;
              if (u >= 1) {
                b.tilt = tgt;
                b.rollAng = 0;
                b._standAnim = null;
                this.fx.spawn('dust', new T.Vector3(b.pos.x, surfY + 0.02, b.pos.z), 0xede5d2, 4);
              }
              continue;
            }
            if (b._lidArcAnim) {
              const a = b._lidArcAnim;
              a.t += h;
              const u = Math.min(1, a.t / a.dur);
              const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
              b.pos.x = a.x0 + (a.x1 - a.x0) * e;
              b.pos.z = a.z0 + (a.z1 - a.z0) * e;
              b.pos.y = a.y0 + (a.y1 - a.y0) * e + Math.sin(u * Math.PI) * a.arcH;
              b.tilt = 0; b.tiltVel = 0; b.rollAng = 0; b.vel.set(0, 0, 0);
              if (u >= 1) {
                b._lidArcAnim = null;
                if (a.seatOn) b.seatedOnBin = a.seatOn;
              }
              continue;
            }
            if (b.mountedOn) {
              b.vel.set(0, 0, 0);
              b.tiltVel = 0;
              continue;
            }
            if (b.shelvedIn) {
              b.vel.set(0, 0, 0);
              b.tiltVel = 0;
              if (b.attachment && b.attachment.active && typeof b.attachment.sync === 'function') {
                b.attachment.sync(b, this.root, T);
                if (b.shelvedIn.homePos) b.shelvedIn.homePos.copy(b.pos);
                this._syncTransform(b);
              } else {
                this._syncShelvedTransform(b);
              }
              continue;
            }
            if (b.seatedOnBin) {
              const bin = b.seatedOnBin;
              // Always rigidly transform lid to parent's exact tilted rim pose (zero horizontal hover lag!)
              this._syncTransform(bin);
              const rimOff = new T.Vector3(0, b.lidSeatOffsetY, 0).applyQuaternion(bin.pivot.quaternion);
              const axLen = Math.hypot(bin.tiltDirX, bin.tiltDirZ) || 1;
              const dirX = bin.tiltDirX / axLen, dirZ = bin.tiltDirZ / axLen;
              b.pos.set(bin.pos.x + rimOff.x, bin.pos.y + rimOff.y, bin.pos.z + rimOff.z);
              b.tilt = bin.tilt;
              b.tiltDirX = dirX;
              b.tiltDirZ = dirZ;
              b.yaw = bin.yaw;
              b.rollAng = 0;
              const omega = bin.tiltVel || 0;
              // Exact rim tangential velocity: v_rim = v_parent + omega x r_rim
              // omega = omega * (dirZ, 0, -dirX)
              const vrx = omega * dirX * rimOff.y;
              const vry = -omega * (dirX * rimOff.x + dirZ * rimOff.z);
              const vrz = omega * dirZ * rimOff.y;
              const detachThreshold = 0.56; // ~32 deg: gravity along tilted lid plane overcomes rim friction
              if (bin.tilt > detachThreshold || bin.shattered || (Math.abs(omega) > 6.5 && bin.tilt > 0.24)) {
                b.seatedOnBin = null;
                b._spillIgnoreCont = bin;
                b._spillIgnoreTimer = 0.32;
                // Continuous in-place release: ZERO teleport, ZERO fake upward pop, gentle slip along tilted rim tangent
                const slip = 0.22;
                const ct = Math.cos(bin.tilt), st = Math.sin(bin.tilt);
                b.vel.set(
                  bin.vel.x + vrx + slip * ct * dirX,
                  Math.min(0.02, bin.vel.y + vry - slip * st),
                  bin.vel.z + vrz + slip * ct * dirZ
                );
                b.tiltVel = omega * 0.72;
                b.onSurface = false;
              } else {
                b.vel.set(bin.vel.x + vrx, bin.vel.y + vry, bin.vel.z + vrz);
                b.tiltVel = omega;
                continue;
              }
            }

            if (b._spillIgnoreTimer > 0) {
              b._spillIgnoreTimer -= h;
              if (b._spillIgnoreTimer <= 0) { b._spillIgnoreTimer = 0; b._spillIgnoreCont = null; }
            }
            if (b._spillGraceTimer > 0) {
              b._spillGraceTimer -= h;
              if (b._spillGraceTimer <= 0) { b._spillGraceTimer = 0; b._spilledFrom = null; }
            }
            const prevX = b.pos.x, prevY = b.pos.y, prevZ = b.pos.z;
            b.vel.y -= g * h;
            b.pos.x += b.vel.x * h;
            b.pos.y += b.vel.y * h;
            b.pos.z += b.vel.z * h;

            // Container OBB/AABB Obstacle Resolver (prevents dropped/thrown items clipping through cabinets, shelves & closed doors!)
            let landedOnCol = false;
            if (this.root && Array.isArray(this.root.userData && this.root.userData.colliders)) {
              const rXZ = this._effectiveRadiusXZ(b);
              const hh = this._effectiveHalfH(b);
              const cols = this.root.userData.colliders;
              const inters = (this.root.userData && this.root.userData.interactables) || [];
              if (!this._obsInvRoot) this._obsInvRoot = new T.Matrix4();
              if (!this._obsMat) this._obsMat = new T.Matrix4();
              if (!this._obsBox) this._obsBox = new T.Box3();
              if (!this._obsHalf) this._obsHalf = new T.Vector3();
              if (!this._obsCenter) this._obsCenter = new T.Vector3();
              this.root.updateMatrixWorld(true);
              this._obsInvRoot.copy(this.root.matrixWorld).invert();
              for (let ci = 0; ci < cols.length; ci++) {
                const c = cols[ci];
                if (!c || c.isDynamicBody || c.kind === 'trigger' || (!c.size && !(Array.isArray(c.box) && c.box.length === 6))) continue;
                // Skip open doors that have slid/swung open
                if (c.linkedInteractable) {
                  const li = inters.find((x) => x.id === c.linkedInteractable);
                  if (li && li.type === 'hinge' && (li.value || 0) > 0.45) continue;
                }
                let lMinX, lMaxX, lMinY, lMaxY, lMinZ, lMaxZ;
                if (Array.isArray(c.size) && c.size.length === 3) {
                  const sz = c.size;
                  const ctr = c.center || [0, 0, 0];
                  lMinX = ctr[0] - sz[0] * 0.5; lMaxX = ctr[0] + sz[0] * 0.5;
                  lMinY = ctr[1] - sz[1] * 0.5; lMaxY = ctr[1] + sz[1] * 0.5;
                  lMinZ = ctr[2] - sz[2] * 0.5; lMaxZ = ctr[2] + sz[2] * 0.5;
                } else {
                  [lMinX, lMaxX, lMinY, lMaxY, lMinZ, lMaxZ] = c.box;
                }
                let minX, maxX, minY, maxY, minZ, maxZ;
                const bindNode = c.node || c.bindTo;
                if (bindNode && bindNode.matrixWorld) {
                  bindNode.updateMatrixWorld(true);
                  this._obsMat.multiplyMatrices(this._obsInvRoot, bindNode.matrixWorld);
                  this._obsBox.min.set(lMinX, lMinY, lMinZ);
                  this._obsBox.max.set(lMaxX, lMaxY, lMaxZ);
                  this._obsBox.applyMatrix4(this._obsMat);
                  minX = this._obsBox.min.x; maxX = this._obsBox.max.x;
                  minY = this._obsBox.min.y; maxY = this._obsBox.max.y;
                  minZ = this._obsBox.min.z; maxZ = this._obsBox.max.z;
                } else {
                  minX = lMinX; maxX = lMaxX;
                  minY = lMinY; maxY = lMaxY;
                  minZ = lMinZ; maxZ = lMaxZ;
                }
                // Check 3D overlap with body [pos.x ± rXZ, pos.y ± hh, pos.z ± rXZ]
                const ox = Math.min(b.pos.x + rXZ, maxX) - Math.max(b.pos.x - rXZ, minX);
                const oy = Math.min(b.pos.y + hh,  maxY) - Math.max(b.pos.y - hh,  minY);
                const oz = Math.min(b.pos.z + rXZ, maxZ) - Math.max(b.pos.z - rXZ, minZ);
                if (ox > 0 && oy > 0 && oz > 0) {
                  // Center-of-mass over supporting top surface: once CoM crosses the edge, item MUST tip & fall off!
                  const comOverTop = b.pos.x >= minX && b.pos.x <= maxX && b.pos.z >= minZ && b.pos.z <= maxZ;
                  // Top landing (shelf / cabinet roof / counter top / drawer inner floor)
                  if (prevY - hh >= maxY - 0.065 && b.vel.y <= 0.08 && comOverTop) {
                    const impactDown = -b.vel.y;
                    b.pos.y = maxY + hh;
                    if (b.vel.y < -0.65) b.vel.y = -b.vel.y * (b.restitution * 0.42);
                    else b.vel.y = 0;
                    if (impactDown > 0.35) {
                      b.vel.x *= 0.82;
                      b.vel.z *= 0.82;
                    }
                    b.onSurface = true;
                    landedOnCol = true;
                    let supOpenFn = null;
                    let supLabel = c.id || '固定台面';
                    if (bindNode) {
                      const liMatch = inters.find((x) => x && x.node === bindNode);
                      if (liMatch) {
                        supOpenFn = () => (liMatch.value || 0) > 0.35;
                        supLabel = liMatch.label || supLabel;
                      }
                    }
                    b._lastSupport = {
                      colId: c.id || '',
                      label: supLabel,
                      parentNode: bindNode || null,
                      maxY, minX, maxX, minZ, maxZ,
                      openFn: supOpenFn,
                    };
                  } else if (prevY - hh >= maxY - 0.045 && b.vel.y <= 0.12 && !comOverTop) {
                    // CoM has crossed past the table/shelf edge: tip naturally and slip straight off the lip!
                    if (!b.flatBody && b.meta.shape !== 'sphere') {
                      b.tiltVel += 7.5 * h;
                    }
                    const ex = b.pos.x < minX ? -1 : (b.pos.x > maxX ? 1 : 0);
                    const ez = b.pos.z < minZ ? -1 : (b.pos.z > maxZ ? 1 : 0);
                    if (ex !== 0) b.vel.x += ex * 0.85 * h;
                    if (ez !== 0) b.vel.z += ez * 0.85 * h;
                  } else if (prevY + hh <= minY + 0.045 && b.vel.y > 0) {
                    // Underside hit (ceiling / shelf bottom)
                    b.pos.y = minY - hh;
                    b.vel.y = -b.vel.y * 0.25;
                  } else if (ox <= oz) {
                    // Push out along X
                    const sgn = (prevX >= (minX + maxX) * 0.5) ? 1 : -1;
                    b.pos.x = sgn > 0 ? (maxX + rXZ + 0.001) : (minX - rXZ - 0.001);
                    if (b.vel.x * sgn < 0) b.vel.x = -b.vel.x * Math.max(0.22, b.restitution);
                  } else {
                    // Push out along Z
                    const sgn = (prevZ >= (minZ + maxZ) * 0.5) ? 1 : -1;
                    b.pos.z = sgn > 0 ? (maxZ + rXZ + 0.001) : (minZ - rXZ - 0.001);
                    if (b.vel.z * sgn < 0) b.vel.z = -b.vel.z * Math.max(0.22, b.restitution);
                  }
                }
              }
            }

            if (s.backRailZ !== null && b.pos.y < s.tableTopY + s.backRailH + b.meta.halfH && b.pos.y > s.tableTopY - 0.05) {
              const rXZ = this._effectiveRadiusXZ(b);
              if (b.pos.z - rXZ < s.backRailZ && b.pos.x >= s.minX && b.pos.x <= s.maxX) {
                b.pos.z = s.backRailZ + rXZ;
                if (b.vel.z < 0) b.vel.z = -b.vel.z * 0.25;
              }
            }

            if (!s.noTable && s.tableTopY > 0.02 && b.pos.y >= s.tableTopY - 0.05 && b.pos.y < s.tableTopY + b.meta.halfH + 0.06) {
              if (!this.isOverTable(b.pos.x, b.pos.z)) {
                if (!b.flatBody && b.meta.shape !== 'sphere') b.tiltVel += 7.5 * h;
                const ex = b.pos.x < s.minX ? -1 : (b.pos.x > s.maxX ? 1 : 0);
                const ez = b.pos.z < s.minZ ? -1 : (b.pos.z > s.maxZ ? 1 : 0);
                if (ex !== 0) b.vel.x += ex * 0.85 * h;
                if (ez !== 0) b.vel.z += ez * 0.85 * h;
              }
            }

            if (b.flatBody) {
              b.rollAng = 0;
              if (b.tilt > 0.005 || Math.abs(b.tiltVel) > 0.02) {
                if (b.onSurface) {
                  // Smooth flat-clatter settle upon landing (no 1-frame snap!)
                  const flatAcc = -46.0 * b.tilt - 11.5 * b.tiltVel;
                  b.tiltVel += flatAcc * h;
                  b.tilt += b.tiltVel * h;
                  if (b.tilt < 0) {
                    b.tilt = 0;
                    b.tiltVel = -b.tiltVel * 0.16;
                    if (Math.abs(b.tiltVel) < 0.08) b.tiltVel = 0;
                  }
                  if (b.tilt < 0.008 && Math.abs(b.tiltVel) < 0.08) {
                    b.tilt = 0; b.tiltVel = 0;
                  }
                } else {
                  // Airborne detached lid preserves its natural tilt & gentle angular momentum
                  b.tiltVel *= Math.pow(0.62, h);
                  b.tilt = Math.max(0, Math.min(Math.PI * 0.46, b.tilt + b.tiltVel * h));
                }
              }
            } else if (b.meta.shape !== 'sphere') {
              const baseHalfSpan = b.meta.shape === 'box'
                ? Math.min(b.meta.halfX, b.meta.halfZ) * 0.85
                : b.meta.radius * 0.85;
              const critTilt = Math.min(0.62, Math.atan2(baseHalfSpan, Math.max(0.04, b.meta.halfH)));
              const maxTilt = b.maxTipTilt || (Math.PI * 0.5);
              if (b.tilt > 0.005 || Math.abs(b.tiltVel) > 0.01) {
                // Exact flat-base rigid-body pivot mechanics around bottom edge (mass cancels out!):
                // lever = R_base*cos(tilt) - H*sin(tilt): huge restoring torque even at small tilt -> crisp heavy slam-back, ZERO slow-mo!
                const H = Math.max(0.08, b.meta.halfH);
                const R = Math.max(0.05, baseHalfSpan);
                const lever = R * Math.cos(b.tilt) - H * Math.sin(b.tilt);
                const I_norm = 1.25 * H * H + R * R; // I / m around bottom rim
                const restoring = -(g * lever) / Math.max(0.02, I_norm);
                b.tiltVel += restoring * h;
                b.tiltVel *= Math.pow(0.82, h);
                b.tilt += b.tiltVel * h;
                if (b.tilt < 0) {
                  b.tilt = 0;
                  b.tiltVel = -b.tiltVel * 0.12;
                  if (Math.abs(b.tiltVel) < 0.12) b.tiltVel = 0;
                  if (b.isWheel) b._wheelTargetStanding = false;
                } else if (b.tilt > maxTilt) {
                  b.tilt = maxTilt;
                  b.tiltVel = -b.tiltVel * 0.10;
                  if (Math.abs(b.tiltVel) < 0.12) b.tiltVel = 0;
                }
              }
            }

            // Solid 3D table-body side-wall collision: items below tabletop cannot pass through the table!
            const effH = this._effectiveHalfH(b);
            const rXZ = this._effectiveRadiusXZ(b);
            if (!s.noTable && (b.pos.y - effH) < s.tableTopY - 0.05) {
              const exMinX = s.minX - rXZ, exMaxX = s.maxX + rXZ;
              const exMinZ = s.minZ - rXZ, exMaxZ = s.maxZ + rXZ;
              if (b.pos.x > exMinX && b.pos.x < exMaxX && b.pos.z > exMinZ && b.pos.z < exMaxZ) {
                const dL = b.pos.x - exMinX, dR = exMaxX - b.pos.x;
                const dB = b.pos.z - exMinZ, dF = exMaxZ - b.pos.z;
                const mD = Math.min(dL, dR, dB, dF);
                if (mD === dL) { b.pos.x = exMinX; if (b.vel.x > 0) b.vel.x = -b.vel.x * 0.3; }
                else if (mD === dR) { b.pos.x = exMaxX; if (b.vel.x < 0) b.vel.x = -b.vel.x * 0.3; }
                else if (mD === dB) { b.pos.z = exMinZ; if (b.vel.z > 0) b.vel.z = -b.vel.z * 0.3; }
                else { b.pos.z = exMaxZ; if (b.vel.z < 0) b.vel.z = -b.vel.z * 0.3; }
              }
            }

            // Open-top bin catching (e.g. tossing paperWad/newspaper/bottle into open trashBin/polyBin/streetBin)
            if (s.catchBins && s.catchBins.length > 0 && b.canPickup) {
              for (let bi = 0; bi < s.catchBins.length; bi++) {
                const bin = s.catchBins[bi];
                const dBin = Math.hypot(b.pos.x - bin.x, b.pos.z - bin.z);
                const isOpen = typeof bin.isOpen === 'function' ? bin.isOpen() : true;
                if (b.caughtInBin === bin) {
                  // Keep inside bin cavity
                  const maxInR = Math.max(0.03, bin.r - b.meta.radius);
                  if (dBin > maxInR && dBin > 1e-4) {
                    const nx = (b.pos.x - bin.x) / dBin, nz = (b.pos.z - bin.z) / dBin;
                    b.pos.x = bin.x + nx * maxInR;
                    b.pos.z = bin.z + nz * maxInR;
                    b.vel.x *= -0.25; b.vel.z *= -0.25;
                  }
                  if (b.pos.y < bin.bottomY + effH) {
                    b.pos.y = bin.bottomY + effH;
                    b.vel.y = 0; b.vel.x *= 0.5; b.vel.z *= 0.5;
                    b.onSurface = true; b.wasThrown = false;
                  }
                } else if (dBin < bin.r * 0.92 && b.vel.y <= 0.4 && b.pos.y <= bin.mouthY + 0.10 && b.pos.y >= bin.mouthY - 0.16) {
                  if (isOpen) {
                    b.caughtInBin = bin;
                    b.wasThrown = false;
                    b.vel.x *= 0.35; b.vel.z *= 0.35;
                    if (this.onEventToast) this.onEventToast(`🎯 精准投进「${bin.label}」！`);
                  } else if (b.pos.y <= bin.mouthY + effH) {
                    // Bounce off closed lid!
                    b.pos.y = bin.mouthY + effH;
                    b.vel.y = Math.max(0.45, Math.abs(b.vel.y) * 0.35);
                    if (this.onEventToast && b.wasThrown) this.onEventToast(`「${bin.label}」盖子合着，先按 E 掀开盖子再投！`);
                    b.wasThrown = false;
                  }
                }
              }
            }

            // Surface contact (tabletop or unified terrain/floor surface via physicsBridge.querySurfaceY)
            const bodyFloorY = this._getFloorLocalY(b.pos.x, b.pos.z, b.pos.y);
            const curSurfY = (this.isOverTable(b.pos.x, b.pos.z) && (b.pos.y - effH) >= s.tableTopY - 0.08)
              ? s.tableTopY : bodyFloorY;
            const minY = curSurfY + effH;
            const inGroundContact = landedOnCol || (b.pos.y <= minY) || (!b.wasThrown && b.pos.y <= minY + 0.09 && b.vel.y <= 0.15);
            if (b.pos.y <= minY) {
              const impactVy = -b.vel.y;
              b.pos.y = minY;

              // Check fragile shatter / splat on hard throw/drop impact!
              if (b.fragileKind !== 'none' && ((b.wasThrown && impactVy > 0.65) || impactVy > 2.85)) {
                toShatter.push({ body: b, surfY: curSurfY });
                b.shattered = true;
                continue;
              }

              if (impactVy > 0.55) {
                b.vel.y = impactVy * b.restitution;
                if (impactVy > 1.4 && step === 0) {
                  this.fx.spawn('dust', new T.Vector3(b.pos.x, curSurfY + 0.01, b.pos.z), 0xe8e0cc, 5);
                }
                if (b.meta.shape !== 'sphere' && !b.flatBody && impactVy > 1.1) {
                  b.tiltVel += (Math.random() - 0.5) * 2.5;
                }
              } else {
                b.vel.y = 0;
                b.wasThrown = false;
              }
              b.onSurface = true;
              b._lastSupport = null;
            } else if (!landedOnCol) {
              b.onSurface = false;
              b._lastSupport = null;
            }
            if (inGroundContact) {
              // Always apply rough-concrete floor friction during grounding AND tipping pivot (ZERO air-gliding!)
              const onFloor = Math.abs(curSurfY - bodyFloorY) < 0.05;
              const spdXZ = Math.hypot(b.vel.x, b.vel.z);
              if (spdXZ > 1e-4) {
                if (b.meta.shape === 'cylinder' && b.tilt >= (b.isWheel ? 1.32 : 1.0) && b.rollable) {
                  const axLen = Math.hypot(b.tiltDirX, b.tiltDirZ) || 1;
                  const ux = b.tiltDirX / axLen, uz = b.tiltDirZ / axLen;
                  const rx = -uz, rz = ux;
                  const vPar = b.vel.x * ux + b.vel.z * uz;
                  const vPerp = b.vel.x * rx + b.vel.z * rz;
                  const lf = this._getLiquidFillState(b);
                  const muAxial = Math.max(0.62, (b.muSlide || 0.56) * 1.18);
                  // Real liquid-fill rolling resistance:
                  // - Empty (0%): 1.00x muRoll (natural light coast)
                  // - Half-full (50%): 2.15x muRoll (internal free-surface sloshing dissipates energy -> brakes hard!)
                  // - Full (100%): 0.52x muRoll (zero slosh + huge coupled momentum -> heavy, slow-to-stop inertia!)
                  const baseMuRoll = Math.max(0.12, b.muRoll || 0.16);
                  const muRoll = baseMuRoll * (1.0 + lf.slosh * 1.15 - lf.fillFrac * (1.0 - lf.slosh) * 0.48);
                  const sPar = Math.max(0, Math.abs(vPar) - muAxial * g * h);
                  const sPerp = Math.max(0, Math.abs(vPerp) - muRoll * g * h);
                  const nPar = (vPar >= 0 ? 1 : -1) * (sPar < 0.02 ? 0 : sPar);
                  let nPerp = (vPerp >= 0 ? 1 : -1) * (sPerp < 0.015 ? 0 : sPerp);
                  if ((b._beingPushed || 0) > 0) b._beingPushed = Math.max(0, b._beingPushed - h);
                  // Half-full liquid sloshing back-and-forth rock ONLY after player stops pushing & roll slows down!
                  if (lf.slosh > 0.2 && !(b._beingPushed > 0) && (b._sloshAmp || 0) > 0.025 && Math.abs(nPerp) < 0.18) {
                    b._sloshPhase = (b._sloshPhase || 0) + 8.5 * h;
                    b._sloshAmp *= Math.pow(0.36, h);
                    nPerp = -Math.sin(b._sloshPhase) * b._sloshAmp * (b._sloshSign || 1);
                  } else if (lf.slosh <= 0.2) {
                    b._sloshAmp = 0;
                  }
                  b.vel.x = nPar * ux + nPerp * rx;
                  b.vel.z = nPar * uz + nPerp * rz;
                  if (Math.abs(nPerp) > 0.006) {
                    b.rollAng += (nPerp * h) / Math.max(0.025, b.meta.radius);
                  }
                } else if (b.meta.shape === 'sphere') {
                  const muSph = Math.max(0.25, b.muRoll || 0.28);
                  let newSpd = Math.max(0, spdXZ - muSph * g * h);
                  if (newSpd < 0.02) newSpd = 0;
                  const sc = newSpd / spdXZ;
                  b.vel.x *= sc; b.vel.z *= sc;
                  if (newSpd > 0.01) {
                    b.rollAng += (newSpd * h) / Math.max(0.025, b.meta.radius);
                    b.tiltDirX = b.vel.x / newSpd;
                    b.tiltDirZ = b.vel.z / newSpd;
                  }
                } else {
                  const muSlide = onFloor ? Math.max(0.35, b.muSlide || 0.55) : Math.max(0.30, (b.muSlide || 0.50) * 0.85);
                  let newSpd = Math.max(0, spdXZ - muSlide * g * h);
                  if (newSpd < 0.02) newSpd = 0;
                  const sc = newSpd / spdXZ;
                  b.vel.x *= sc; b.vel.z *= sc;
                }
              }
              if (Math.hypot(b.vel.x, b.vel.z) < 0.03 && !((b._sloshAmp || 0) > 0.025)) { b.vel.x = 0; b.vel.z = 0; }
              if (Math.abs(b.tiltVel) < 0.06 && (b.tilt < 0.02 || Math.abs(b.tilt - (b.maxTipTilt || Math.PI * 0.5)) < 0.02)) {
                b.tiltVel = 0;
              }
            }

            // Clamp speed & contain inside unified stage bounds (Studio radial plinth / World static walls)
            const curSpd = Math.hypot(b.vel.x, b.vel.z);
            if (curSpd > 3.8) {
              b.vel.x *= 3.8 / curSpd;
              b.vel.z *= 3.8 / curSpd;
            }
            const sbBody = this._getStageBounds();
            if (sbBody && sbBody.kind === 'studio') {
              const maxR = Math.max(0.1, (Number.isFinite(sbBody.radius) ? sbBody.radius : 2.35) - 0.17 - b.meta.radius);
              const rArena = Math.hypot(b.pos.x, b.pos.z);
              if (rArena > maxR && rArena > 1e-4) {
                const nx = b.pos.x / rArena, nz = b.pos.z / rArena;
                b.pos.x = nx * maxR;
                b.pos.z = nz * maxR;
                const vRad = b.vel.x * nx + b.vel.z * nz;
                if (vRad > 0) {
                  b.vel.x -= 1.25 * vRad * nx;
                  b.vel.z -= 1.25 * vRad * nz;
                }
              }
            } else {
              const outB = { x: b.pos.x, z: b.pos.z };
              if (this._resolveWorldWallsLocal(b.pos.x, b.pos.z, b.pos.y, b.meta.radius || 0.05, outB)) {
                const mx = outB.x - b.pos.x, mz = outB.z - b.pos.z;
                b.pos.x = outB.x;
                b.pos.z = outB.z;
                const nLen = Math.hypot(mx, mz);
                if (nLen > 1e-5) {
                  const nx = mx / nLen, nz = mz / nLen;
                  const vRad = b.vel.x * nx + b.vel.z * nz;
                  if (vRad < 0) {
                    b.vel.x -= 1.25 * vRad * nx;
                    b.vel.z -= 1.25 * vRad * nz;
                  }
                }
              }
            }
          }

          // Coupled container-content physics & exterior container wall collision
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (b.shattered || b.container) continue;
            const effH = this._effectiveHalfH(b);

            if (b.inContainer) {
              const cont = b.inContainer;
              const cdx = cont.pos.x - cont.prevPos.x;
              const cdz = cont.pos.z - cont.prevPos.z;
              const cax = (cont.vel.x - cont.prevVel.x) / h;
              const caz = (cont.vel.z - cont.prevVel.z) / h;
              const aMag = Math.hypot(cax, caz);

              // Spill out strictly ALONG container's tip direction (out of the open top mouth, NEVER backward!)
              if (cont.tilt > 0.78 && (cont.isLidOpen() || cont.tilt > 0.96)) {
                if (!cont.isLidOpen() && cont.container.lidInter) {
                  this.animateHinge(cont.container.lidInter, 0.90, 0.25);
                }
                const tdLen = Math.hypot(cont.tiltDirX, cont.tiltDirZ) || 1;
                const tdx = cont.tiltDirX / tdLen;
                const tdz = cont.tiltDirZ / tdLen;
                const px = -tdz, pz = tdx;
                // Project current bottle offset into (tipDir, perpDir) frame
                const relX = b.pos.x - cont.pos.x;
                const relZ = b.pos.z - cont.pos.z;
                const depthAlong = relX * tdx + relZ * tdz;
                const latOff = relX * px + relZ * pz;
                const mouthSpan = (cont.container.wallH || cont.meta.halfH * 2) * 0.62 * Math.sin(cont.tilt);
                const minForward = Math.max(0.14, mouthSpan) + Math.max(0, depthAlong * 0.65);
                if (depthAlong < minForward) {
                  const shiftF = minForward - depthAlong;
                  b.pos.x += tdx * shiftF;
                  b.pos.z += tdz * shiftF;
                }
                b.inContainer = null;
                b._spillIgnoreCont = cont;
                b._spillIgnoreTimer = 0.30;
                b._spilledFrom = cont;
                b._spillDirX = tdx;
                b._spillDirZ = tdz;
                b._spillGraceTimer = 0.95;
                b.wasThrown = false;
                const contFwdV = Math.max(0, cont.vel.x * tdx + cont.vel.z * tdz);
                const spillFwd = 1.25 + Math.min(0.75, Math.abs(cont.tiltVel) * 0.26) + (depthAlong > 0 ? 0.28 : 0.0) + Math.random() * 0.32;
                const spillLat = Math.max(-0.55, Math.min(0.55, latOff * 1.45 + (Math.random() - 0.5) * 0.28));
                b.vel.x = tdx * (contFwdV * 0.55 + spillFwd) + px * spillLat;
                b.vel.z = tdz * (contFwdV * 0.55 + spillFwd) + pz * spillLat;
                b.vel.y = Math.max(0.20, 0.22 + Math.random() * 0.18);
                // Orient falling bottle in a natural forward fan along tipDir
                const fanAng = Math.max(-0.38, Math.min(0.38, latOff * 1.6 + (Math.random() - 0.5) * 0.25));
                const cf = Math.cos(fanAng), sf = Math.sin(fanAng);
                b.tiltDirX = tdx * cf - tdz * sf;
                b.tiltDirZ = tdx * sf + tdz * cf;
                b.tiltVel += 2.8 + Math.random() * 1.4;
                if (b.tilt < 0.32) b.tilt = 0.32;
                continue;
              }

              // Carry with container translation + inertia lag + rattle!
              b.pos.x += cdx;
              b.pos.z += cdz;
              b.vel.x -= cax * h * 0.68;
              b.vel.z -= caz * h * 0.68;
              if (aMag > 0.45) {
                const invA = 1 / aMag;
                b.tiltDirX = -cax * invA;
                b.tiltDirZ = -caz * invA;
                b.tiltVel += Math.min(5.2, aMag * 0.38) * h * 16;
                if (b.tilt < 0.06) b.tilt = 0.06;
              }
              // Clamp inside container inner cavity using exact Three.js right-handed +Y local coords
              const locP = worldToLocalXZ(b.pos.x - cont.pos.x, b.pos.z - cont.pos.z, cont.yaw);
              const locV = worldToLocalXZ(b.vel.x, b.vel.z, cont.yaw);
              let lx = locP.x, lz = locP.z, nlvx = locV.x, nlvz = locV.z;
              const inMinX = b.cellBounds
                ? (b.cellBounds.minX + b.meta.radius)
                : -(cont.container.halfX - cont.container.wallT - b.meta.radius);
              const inMaxX = b.cellBounds
                ? (b.cellBounds.maxX - b.meta.radius)
                : (cont.container.halfX - cont.container.wallT - b.meta.radius);
              const inMinZ = b.cellBounds
                ? (b.cellBounds.minZ + b.meta.radius)
                : -(cont.container.halfZ - cont.container.wallT - b.meta.radius);
              const inMaxZ = b.cellBounds
                ? (b.cellBounds.maxZ - b.meta.radius)
                : (cont.container.halfZ - cont.container.wallT - b.meta.radius);
              const cMinX = Math.min(inMinX, (inMinX + inMaxX) * 0.5);
              const cMaxX = Math.max(inMaxX, (inMinX + inMaxX) * 0.5);
              const cMinZ = Math.min(inMinZ, (inMinZ + inMaxZ) * 0.5);
              const cMaxZ = Math.max(inMaxZ, (inMinZ + inMaxZ) * 0.5);
              if (lx < cMinX) { lx = cMinX; if (nlvx < 0) { nlvx = -nlvx * 0.35; b.tiltVel += 1.2; } }
              else if (lx > cMaxX) { lx = cMaxX; if (nlvx > 0) { nlvx = -nlvx * 0.35; b.tiltVel += 1.2; } }
              if (lz < cMinZ) { lz = cMinZ; if (nlvz < 0) { nlvz = -nlvz * 0.35; b.tiltVel += 1.2; } }
              else if (lz > cMaxZ) { lz = cMaxZ; if (nlvz > 0) { nlvz = -nlvz * 0.35; b.tiltVel += 1.2; } }
              if (cont.container.innerBottomR) {
                const maxInR = Math.max(0.02, cont.container.innerBottomR - cont.container.wallT - b.meta.radius);
                const rLoc = Math.hypot(lx, lz);
                if (rLoc > maxInR && rLoc > 1e-5) {
                  const sc = maxInR / rLoc;
                  lx *= sc; lz *= sc;
                  nlvx *= -0.25; nlvz *= -0.25;
                }
              }
              const wP = localToWorldXZ(lx, lz, cont.yaw);
              const wV = localToWorldXZ(nlvx, nlvz, cont.yaw);
              b.pos.x = cont.pos.x + wP.x;
              b.pos.z = cont.pos.z + wP.z;
              b.vel.x = wV.x;
              b.vel.z = wV.z;

              // Crate walls / divider slats brace upright bottles so they rattle & sway (<= 11 deg) without clipping through slats
              if (b.meta.shape !== 'sphere') {
                b.tiltVel -= b.tilt * 18.0 * h;
                b.tiltVel *= Math.pow(0.15, h);
                if (b.tilt > 0.19) { b.tilt = 0.19; if (b.tiltVel > 0) b.tiltVel *= -0.3; }
                if (b.tilt < 0) { b.tilt = 0; b.tiltVel = 0; }
              }

              // Seat on container's inner floor
              const contFloorY = (cont.pos.y - cont.meta.halfH) + cont.container.floorOffset;
              if (b.pos.y < contFloorY + effH) {
                b.pos.y = contFloorY + effH;
                if (b.vel.y < 0) b.vel.y = 0;
                b.onSurface = true;
                b.wasThrown = false;
                const rvx = b.vel.x - cont.vel.x, rvz = b.vel.z - cont.vel.z;
                const damp = Math.pow(0.08, h);
                b.vel.x = cont.vel.x + rvx * damp;
                b.vel.z = cont.vel.z + rvz * damp;
              }
            } else {
              // Loose item colliding with EXTERIOR walls (or dropping into open top) of dynamic containers
              for (let ci = 0; ci < this.bodies.length; ci++) {
                const cont = this.bodies[ci];
                if (!cont.container || cont.shattered || cont.tilt >= 0.35) continue;
                if (b._spillIgnoreCont === cont || b.seatedOnBin === cont || b._lidArcAnim || b.isLidFor) continue;
                const locE = worldToLocalXZ(b.pos.x - cont.pos.x, b.pos.z - cont.pos.z, cont.yaw);
                const lx = locE.x, lz = locE.z;
                const hx = cont.container.halfX + b.meta.radius;
                const hz = cont.container.halfZ + b.meta.radius;
                const contBottomY = cont.pos.y - cont.meta.halfH;
                const contTopY = contBottomY + cont.container.wallH;

                if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
                  const inTopOpening = Math.abs(lx) < cont.container.halfX - 0.015 && Math.abs(lz) < cont.container.halfZ - 0.015;
                  const frontSlotHit = !!(cont.container.frontSlot && b.canPickup && cont.tilt < 0.35
                      && Math.abs(lx) < cont.container.halfX - 0.02 && lz > -0.02 && lz < hz
                      && b.pos.y >= contTopY - 0.24 && b.pos.y <= contTopY + 0.06);
                  if (!b.isLidFor && (frontSlotHit || (b.canPickup && cont.tilt < 0.35 && cont.isLidOpen()
                      && inTopOpening
                      && b.pos.y >= contTopY - 0.08 && b.pos.y <= contTopY + 0.14 && b.vel.y <= 0.35))) {
                    b.inContainer = cont;
                    b.wasThrown = false;
                    b.vel.x *= 0.30; b.vel.z *= 0.30;
                    if (frontSlotHit) {
                      const wIn = localToWorldXZ(Math.max(-cont.container.halfX + 0.06, Math.min(cont.container.halfX - 0.06, lx)), 0, cont.yaw);
                      b.pos.x = cont.pos.x + wIn.x;
                      b.pos.z = cont.pos.z + wIn.z;
                    }
                    if (this.onEventToast) this.onEventToast(`🎯 精准投进「${cont.label}」！`);
                    break;
                  }
                  if (b.canPickup && cont.tilt < 0.35 && !cont.isLidOpen()
                      && Math.abs(lx) < cont.container.halfX && Math.abs(lz) < cont.container.halfZ
                      && b.pos.y - effH <= contTopY + 0.04 && b.pos.y >= contTopY - 0.08 && b.vel.y < 0) {
                    b.pos.y = contTopY + effH + 0.012;
                    b.vel.y = Math.max(0.45, Math.abs(b.vel.y) * 0.38);
                    if (this.onEventToast && b.wasThrown) {
                      this.onEventToast(`「${cont.label}」盖子合着，先按 E 掀开盖子再投！`);
                    }
                    b.wasThrown = false;
                    break;
                  }
                  if (b.pos.y - effH < contTopY && b.pos.y + effH > contBottomY) {
                    const penX = hx - Math.abs(lx);
                    const penZ = hz - Math.abs(lz);
                    let nlx = lx, nlz = lz, lnx = 0, lnz = 0;
                    if (penX < penZ) {
                      lnx = lx >= 0 ? 1 : -1;
                      nlx = lnx * (hx + 0.003);
                    } else {
                      lnz = lz >= 0 ? 1 : -1;
                      nlz = lnz * (hz + 0.003);
                    }
                    const wPE = localToWorldXZ(nlx, nlz, cont.yaw);
                    b.pos.x = cont.pos.x + wPE.x;
                    b.pos.z = cont.pos.z + wPE.z;
                    const wNE = localToWorldXZ(lnx, lnz, cont.yaw);
                    const wnx = wNE.x, wnz = wNE.z;
                    const vn = b.vel.x * wnx + b.vel.z * wnz;
                    if (vn < 0) {
                      b.vel.x -= 1.35 * vn * wnx;
                      b.vel.z -= 1.35 * vn * wnz;
                    }
                  }
                }
              }
            }
          }

          // Sync transforms before pairwise support collision so _supportXZ uses exact current orientation
          for (let i = 0; i < this.bodies.length; i++) {
            if (!this.bodies[i].shattered && !this.bodies[i].mountedOn) { if (this.bodies[i].shelvedIn) this._syncShelvedTransform(this.bodies[i]); else this._syncTransform(this.bodies[i]); }
          }
          // Pairwise rigid body collision (2 iterations per substep for crisp zero-clipping separation!)
          for (let iter = 0; iter < 2; iter++)
          for (let i = 0; i < this.bodies.length; i++) {
            const a = this.bodies[i];
            if (a.shattered || a._lidArcAnim) continue;
            const ha = this._effectiveHalfH(a);
            for (let j = i + 1; j < this.bodies.length; j++) {
              const b = this.bodies[j];
              if (b.shattered || b._lidArcAnim) continue;
              if (a.immovable && b.immovable) continue;
              if (a.inContainer === b || b.inContainer === a) continue;
              if (a.seatedOnBin === b || b.seatedOnBin === a) continue;
              if ((a.shelvedIn && b.shelvedIn) || a.mountedOn || b.mountedOn) continue;
              // 04_SPECIAL_INTERACTION_SPEC §5.16: Portable container docked items are rigidly fixed with ZERO collision!
              if ((a.shelvedIn && (a.shelvedIn.isPortableDocked || a.shelvedIn.parentBoxBody)) ||
                  (b.shelvedIn && (b.shelvedIn.isPortableDocked || b.shelvedIn.parentBoxBody))) continue;
              if (a._spillIgnoreCont === b || b._spillIgnoreCont === a) continue;
              if ((a.container && a.tilt < 0.35 && !b.container && !b.isLidFor && b.canPickup && b.mass < 0.6)
                  || (b.container && b.tilt < 0.35 && !a.container && !a.isLidFor && a.canPickup && a.mass < 0.6)) continue;
              const hb = this._effectiveHalfH(b);
              if (Math.abs(a.pos.y - b.pos.y) > (ha + hb) + 0.005) continue;

              const dx = b.pos.x - a.pos.x;
              const dz = b.pos.z - a.pos.z;
              const dist = Math.hypot(dx, dz);
              let nx = dist > 1e-5 ? (dx / dist) : 1.0;
              let nz = dist > 1e-5 ? (dz / dist) : 0.0;
              // Directional spill guard: a tipped container must NEVER shove its spilled contents backward through its solid bottom!
              if (b._spilledFrom === a && b._spillGraceTimer > 0 && a.tilt >= 0.70) {
                const sdx = b._spillDirX || 0, sdz = b._spillDirZ || 0;
                if (nx * sdx + nz * sdz < 0.35 && (sdx * sdx + sdz * sdz) > 0.5) {
                  nx = sdx; nz = sdz;
                }
              } else if (a._spilledFrom === b && a._spillGraceTimer > 0 && b.tilt >= 0.70) {
                const sdx = a._spillDirX || 0, sdz = a._spillDirZ || 0;
                if ((-nx) * sdx + (-nz) * sdz < 0.35 && (sdx * sdx + sdz * sdz) > 0.5) {
                  nx = -sdx; nz = -sdz;
                }
              }
              const minD = this._supportXZ(a, nx, nz) + this._supportXZ(b, nx, nz);
              if (dist < minD) {
                const pen = minD - dist;
                const relSpdPre = Math.hypot(b.vel.x - a.vel.x, b.vel.z - a.vel.z);
                // Fixed assets: already-docked items NEVER get knocked loose or overlapped by incoming thrown items!
                if (!this._isFixedAsset()) {
                  if (a.shelvedIn && !b.shelvedIn && relSpdPre > 0.75) {
                    if (!a.shelvedIn.requireDoorOpen || a.shelvedIn.requireDoorOpen()) {
                      if (a.shelvedIn.slotRef && a.shelvedIn.slotRef.occupant === a) a.shelvedIn.slotRef.occupant = null;
                      if (a.attachment && typeof a.attachment.detach === 'function') a.attachment.detach(a);
                      a.shelvedIn = null;
                    }
                  } else if (b.shelvedIn && !a.shelvedIn && relSpdPre > 0.75) {
                    if (!b.shelvedIn.requireDoorOpen || b.shelvedIn.requireDoorOpen()) {
                      if (b.shelvedIn.slotRef && b.shelvedIn.slotRef.occupant === b) b.shelvedIn.slotRef.occupant = null;
                      if (b.attachment && typeof b.attachment.detach === 'function') b.attachment.detach(b);
                      b.shelvedIn = null;
                    }
                  }
                }
                const invMa = (a.immovable || a.shelvedIn) ? 0 : (1 / a.mass);
                const invMb = (b.immovable || b.shelvedIn) ? 0 : (1 / b.mass);
                const invSum = invMa + invMb;
                if (invSum <= 0) continue;

                // v3.3 Slop + Baumgarte relaxed positional separation (ZERO explosive jitter!)
                const slop = 0.002;
                const beta = 0.64;
                const corr = Math.max(0, pen - slop) * beta;
                if (corr > 0) {
                  a.pos.x -= nx * corr * (invMa / invSum);
                  a.pos.z -= nz * corr * (invMa / invSum);
                  b.pos.x += nx * corr * (invMb / invSum);
                  b.pos.z += nz * corr * (invMb / invSum);
                }

                const rvx = b.vel.x - a.vel.x;
                const rvz = b.vel.z - a.vel.z;
                const vn = rvx * nx + rvz * nz;
                if (vn < 0) {
                  // v3.3 Low-speed zero-restitution cutoff (eliminates micro-bounce twitching!)
                  const hitSpeed = -vn;
                  const e = hitSpeed < 0.42 ? 0.0 : 0.16;
                  const imp = -(1 + e) * vn / invSum;
                  a.vel.x -= imp * invMa * nx;
                  a.vel.z -= imp * invMa * nz;
                  b.vel.x += imp * invMb * nx;
                  b.vel.z += imp * invMb * nz;

                  // v3.3 Anti-Snap Lock: NEVER overwrite tiltDir or re-jolt already-tipped bodies (tilt >= 0.35)!
                  if (hitSpeed > 0.48) {
                    if (!b.immovable && !b.flatBody && b.meta.shape !== 'sphere' && b.tilt < 0.35) {
                      if (b.meta.shape === 'box') this._setBoxTiltFromWorldDir(b, nx, nz);
                      else { b.tiltDirX = nx; b.tiltDirZ = nz; }
                      const massRatioB = Math.min(2.0, (a.immovable ? 2.0 : a.mass) / Math.max(0.25, b.mass));
                      b.tiltVel += Math.min(b.meta.shape === 'box' ? 1.6 : 3.6, hitSpeed * (b.meta.shape === 'box' ? 0.85 : 1.6) * Math.sqrt(massRatioB));
                    }
                    if (!a.immovable && !a.flatBody && a.meta.shape !== 'sphere' && a.tilt < 0.35) {
                      if (a.meta.shape === 'box') this._setBoxTiltFromWorldDir(a, -nx, -nz);
                      else { a.tiltDirX = -nx; a.tiltDirZ = -nz; }
                      const massRatioA = Math.min(2.0, (b.immovable ? 2.0 : b.mass) / Math.max(0.25, a.mass));
                      a.tiltVel += Math.min(a.meta.shape === 'box' ? 1.4 : 3.2, hitSpeed * (a.meta.shape === 'box' ? 0.75 : 1.4) * Math.sqrt(massRatioA));
                    }
                  }
                }
              }
            }
          }
          // Post-pairwise inner-cavity clamp: guarantees items inside a container NEVER clip through slats or bottom!
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (b.shattered || !b.inContainer) continue;
            const cont = b.inContainer;
            const locP = worldToLocalXZ(b.pos.x - cont.pos.x, b.pos.z - cont.pos.z, cont.yaw);
            let lx = locP.x, lz = locP.z;
            const inMinX = b.cellBounds ? (b.cellBounds.minX + b.meta.radius) : -(cont.container.halfX - cont.container.wallT - b.meta.radius);
            const inMaxX = b.cellBounds ? (b.cellBounds.maxX - b.meta.radius) : (cont.container.halfX - cont.container.wallT - b.meta.radius);
            const inMinZ = b.cellBounds ? (b.cellBounds.minZ + b.meta.radius) : -(cont.container.halfZ - cont.container.wallT - b.meta.radius);
            const inMaxZ = b.cellBounds ? (b.cellBounds.maxZ - b.meta.radius) : (cont.container.halfZ - cont.container.wallT - b.meta.radius);
            const cMinX = Math.min(inMinX, (inMinX + inMaxX) * 0.5);
            const cMaxX = Math.max(inMaxX, (inMinX + inMaxX) * 0.5);
            const cMinZ = Math.min(inMinZ, (inMinZ + inMaxZ) * 0.5);
            const cMaxZ = Math.max(inMaxZ, (inMinZ + inMaxZ) * 0.5);
            lx = Math.max(cMinX, Math.min(cMaxX, lx));
            lz = Math.max(cMinZ, Math.min(cMaxZ, lz));
            if (cont.container.innerBottomR) {
              const maxInR = Math.max(0.02, cont.container.innerBottomR - cont.container.wallT - b.meta.radius);
              const rLoc = Math.hypot(lx, lz);
              if (rLoc > maxInR && rLoc > 1e-5) {
                const sc = maxInR / rLoc;
                lx *= sc; lz *= sc;
              }
            }
            const wP = localToWorldXZ(lx, lz, cont.yaw);
            b.pos.x = cont.pos.x + wP.x;
            b.pos.z = cont.pos.z + wP.z;
            const contFloorY = (cont.pos.y - cont.meta.halfH) + cont.container.floorOffset;
            const effH2 = this._effectiveHalfH(b);
            if (b.pos.y < contFloorY + effH2) b.pos.y = contFloorY + effH2;
          }
        }

        // Execute queued shatters safely outside substep loop
        for (let k = 0; k < toShatter.length; k++) {
          toShatter[k].body.shattered = false;
          this.shatterBody(toShatter[k].body, toShatter[k].surfY);
        }

        if (this._isFixedAsset()) {
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (!b.shattered && !b.shelvedIn) this._tryAutoDockOnFixedAsset(b, clampedDt);
          }
        }
        let anyMoving = false;
        for (let i = 0; i < this.bodies.length; i++) {
          const b = this.bodies[i];
          if (b.mountedOn) continue; // Mounted vehicle cargo transform is owned by VehiclePhysics.syncMountedCargo!
          if (b.shelvedIn) this._syncShelvedTransform(b);
          else this._syncTransform(b);
          if (b.vel.lengthSq() > 0.002 || Math.abs(b.tiltVel) > 0.02) anyMoving = true;
        }
        if (anyMoving && window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
          this._colRefreshAccum = (this._colRefreshAccum || 0) + dt;
          if (this._colRefreshAccum > 0.06) {
            this._colRefreshAccum = 0;
            window.__hkStudio.refreshColliders();
          }
        }
      }
    }

  global.HK.TabletopPhysics = TabletopPhysics;
})(typeof window !== 'undefined' ? window : globalThis);
