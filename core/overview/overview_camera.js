/**
 * core/overview/overview_camera.js — Overview Layer: Orbit Camera & Environment UI
 * =============================================================================
 * Clean OrbitControls-only static overview camera kernel (no character locomotion,
 * no pointer lock, no dynamic physics):
 *   - Smooth cubic ease-in-out camera preset transitions (flyTo)
 *   - Zone framing (frameZone / frameBounds) from WORLD_CONTEXT / world manifest
 *   - Time / weather / mood / speed / water-level UI bindings
 *   - Orbit-only keyboard navigation (arrows, +/-, 0/Home) and [B] collider button
 * Exposes window.HKOverviewCamera + window.HKRuntime.overviewCamera.
 */
(function installHKOverviewCamera() {
  'use strict';

  const TT = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  if (!TT) return;

  const _isStudio = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');
  const cam = (typeof camera !== 'undefined') ? camera : null;
  const ctrls = (typeof controls !== 'undefined') ? controls : null;
  if (!cam || !ctrls) return;

  const PRESETS = {
    front:        { pos: [0.4, 21.0, 56.5],  target: [0.2, 2.0, 5.2],   zoom: 0.84 },
    iso:          { pos: [31.5, 31.5, 48.5], target: [0.2, 2.0, 5.2],   zoom: 0.84 },
    westHill:     { pos: [1.8, 18.8, 29.0],  target: [-12.8, 2.0, 4.2], zoom: 1.25 },
    northRiver:   { pos: [9.5, 29.5, -66.0], target: [0.5, 0.8, -16.5], zoom: 0.76 },
    eastBuilding: { pos: [10.8, 8.6, 22.0],  target: [10.6, 3.3, -3.0], zoom: 1.95 },
    train:        { pos: [29.5, 13.5, 24.5], target: [16.9, 4.2, 6.8],  zoom: 1.55 },
    southPark:    { pos: [2.2, 11.2, 34.0],  target: [1.8, 0.9, 12.6],  zoom: 1.65 },
    subway:       { pos: [8.2, 0.6, 38.5],   target: [7.6, -2.5, 13.2], zoom: 2.05 },
    underworld:   { pos: [11.4, -1.7, -21.8], target: [11.3, -2.5, -5.5], zoom: 2.55 },
    pierRuins:    { pos: [6.4, 8.2, 21.8],   target: [16.0, 1.0, 12.4], zoom: 2.30 },
    derailedCar3: { pos: [34.2, 10.2, -28.8], target: [24.4, -0.4, -18.1], zoom: 2.35 },
    schoolCampus: { pos: [44.5, 16.5, 22.5], target: [26.8, 1.8, 9.5],  zoom: 1.55 },
  };

  let camTween = null;

  function _easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function _startTween(endPos, endTarget, endZoom, durSec) {
    let dur = Math.max(0.15, durSec || 0.85);
    try {
      if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        dur = 0.01;
      }
    } catch (_e) {}
    camTween = {
      startPos: cam.position.clone(),
      startTarget: ctrls.target.clone(),
      startZoom: cam.zoom,
      endPos: endPos.clone(),
      endTarget: endTarget.clone(),
      endZoom: endZoom,
      t: 0,
      dur,
    };
  }

  function _resolveZoneCamera(zoneId) {
    const src = (window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.zones))
      ? window.WORLD_CONTEXT.zones
      : ((window.HIKARI_WORLD_MANIFEST && Array.isArray(window.HIKARI_WORLD_MANIFEST.zones)) ? window.HIKARI_WORLD_MANIFEST.zones : []);
    const z = src.find((it) => it && it.id === zoneId);
    if (z && z.defaultCamera && z.defaultCamera.pos && z.defaultCamera.target) {
      return {
        pos: new TT.Vector3(...z.defaultCamera.pos),
        target: new TT.Vector3(...z.defaultCamera.target),
        zoom: Number.isFinite(z.defaultCamera.zoom) ? z.defaultCamera.zoom : cam.zoom,
      };
    }
    return null;
  }

  function flyTo(key, opts) {
    const o = opts || {};
    if (!key) return false;
    let end = null;
    if (typeof key === 'string') {
      const zc = _resolveZoneCamera(key);
      if (zc) end = zc;
      else if (PRESETS[key]) {
        const p = PRESETS[key];
        end = { pos: new TT.Vector3(...p.pos), target: new TT.Vector3(...p.target), zoom: p.zoom };
      }
    } else if (key.pos && key.target) {
      end = {
        pos: Array.isArray(key.pos) ? new TT.Vector3(...key.pos) : key.pos.clone(),
        target: Array.isArray(key.target) ? new TT.Vector3(...key.target) : key.target.clone(),
        zoom: Number.isFinite(key.zoom) ? key.zoom : cam.zoom,
      };
    }
    if (!end) return false;
    _startTween(end.pos, end.target, end.zoom, o.duration);
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('#camButtons .hud-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset && b.dataset.cam === key);
      });
    }
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
    return true;
  }

  /**
   * Frame a rectangular zone/bounds in orbit view. bounds accepts
   * { x:[x0,x1], z:[z0,z1], y?:number } or { x0,x1,z0,z1 }.
   */
  function frameBounds(bounds, opts) {
    if (!bounds) return false;
    const x0 = Array.isArray(bounds.x) ? bounds.x[0] : (bounds.x0 !== undefined ? bounds.x0 : -7.25);
    const x1 = Array.isArray(bounds.x) ? bounds.x[1] : (bounds.x1 !== undefined ? bounds.x1 : 7.25);
    const z0 = Array.isArray(bounds.z) ? bounds.z[0] : (bounds.z0 !== undefined ? bounds.z0 : -7.25);
    const z1 = Array.isArray(bounds.z) ? bounds.z[1] : (bounds.z1 !== undefined ? bounds.z1 : 7.25);
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    const span = Math.max(x1 - x0, z1 - z0, 4);
    const zoom = (opts && Number.isFinite(opts.zoom)) ? opts.zoom : Math.max(0.36, Math.min(4.2, 26 / span));
    const pos = new TT.Vector3(cx + span * 1.15, Math.max(9, span * 0.95), cz + span * 1.55);
    const target = new TT.Vector3(cx, Number.isFinite(bounds.streetY) ? bounds.streetY + 1.2 : 1.6, cz);
    _startTween(pos, target, zoom, opts && opts.duration);
    return true;
  }

  function frameZone(zoneId, opts) {
    const zc = _resolveZoneCamera(zoneId);
    if (zc) {
      _startTween(zc.pos, zc.target, zc.zoom, opts && opts.duration);
      return true;
    }
    return false;
  }

  // Rigid orbit-target bounds: merge all active zone footprints (or the single
  // active zone) and expand by ±12m; Y covers the -2.5m subway/underground up to
  // elevated rail. Full-city mode also keeps every built-in PRESETS target inside.
  function _resolveClampBounds() {
    const zoneList = (window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.zones))
      ? window.WORLD_CONTEXT.zones
      : ((window.HIKARI_WORLD_MANIFEST && Array.isArray(window.HIKARI_WORLD_MANIFEST.zones)) ? window.HIKARI_WORLD_MANIFEST.zones : []);
    const stage = window.HIKARI_STAGE_CONFIG || null;
    const singleZone = !!((stage && stage.kind === 'zone') || window.__HIKARI_SPLIT_TARGET_ZONE || window.HIKARI_SINGLE_ZONE);
    let zones = zoneList;
    if (singleZone) {
      const curId = (stage && (stage.zone || stage.zoneId || stage.targetZoneId)) || window.__HIKARI_SPLIT_TARGET_ZONE || window.HIKARI_SINGLE_ZONE || null;
      if (curId) zones = zoneList.filter((z) => z && z.id === curId);
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let hasX = false, hasZ = false;
    for (let i = 0; i < zones.length; i++) {
      const b = zones[i] && zones[i].bounds;
      if (!b) continue;
      const bx = Array.isArray(b.x) ? b.x : null;
      const bz = Array.isArray(b.z) ? b.z : null;
      if (bx && Number.isFinite(Number(bx[0])) && Number.isFinite(Number(bx[1]))) {
        minX = Math.min(minX, Number(bx[0]));
        maxX = Math.max(maxX, Number(bx[1]));
        hasX = true;
      }
      if (bz && Number.isFinite(Number(bz[0])) && Number.isFinite(Number(bz[1]))) {
        minZ = Math.min(minZ, Number(bz[0]));
        maxZ = Math.max(maxZ, Number(bz[1]));
        hasZ = true;
      }
    }
    if (!hasX && !hasZ) {
      return { x: [-52, 52], y: [-6, 18], z: [-48, 48] };
    }
    if (!hasX) { minX = -52; maxX = 52; }
    if (!hasZ) { minZ = -48; maxZ = 48; }
    if (!singleZone) {
      for (const key of Object.keys(PRESETS)) {
        const t = PRESETS[key] && PRESETS[key].target;
        if (!t) continue;
        const px = Number(t[0]), pz = Number(t[2]);
        if (Number.isFinite(px)) { minX = Math.min(minX, px); maxX = Math.max(maxX, px); }
        if (Number.isFinite(pz)) { minZ = Math.min(minZ, pz); maxZ = Math.max(maxZ, pz); }
      }
    }
    return {
      x: hasX ? [minX - 12, maxX + 12] : [minX, maxX],
      y: [-6, 18],
      z: hasZ ? [minZ - 12, maxZ + 12] : [minZ, maxZ],
    };
  }

  let _clamping = false;
  function _clampCameraTarget() {
    if (_isStudio || (typeof window !== 'undefined' && window.__HK_MODULAR_EDIT_PAUSED)) return false;
    if (_clamping) return false;
    if (!cam || !ctrls || !ctrls.target) return false;
    _clamping = true;
    let changed = false;
    try {
      const b = _resolveClampBounds();
      const t = ctrls.target;
      const tx = Number.isFinite(t.x) ? t.x : 0;
      const ty = Number.isFinite(t.y) ? t.y : 0;
      const tz = Number.isFinite(t.z) ? t.z : 0;
      const nx = Math.max(b.x[0], Math.min(b.x[1], tx));
      const ny = Math.max(b.y[0], Math.min(b.y[1], ty));
      const nz = Math.max(b.z[0], Math.min(b.z[1], tz));
      const dx = nx - tx, dy = ny - ty, dz = nz - tz;
      if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9 || Math.abs(dz) > 1e-9) {
        t.x = nx; t.y = ny; t.z = nz;
        if (cam.position) {
          cam.position.x += dx;
          cam.position.y += dy;
          cam.position.z += dz;
        }
        changed = true;
      }
    } catch (err) {
      console.warn('[HKOverviewCamera] clamp target warning:', err);
    }
    _clamping = false;
    return changed;
  }

  function tick(dt) {
    const cdt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    let moved = false;
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + cdt / camTween.dur);
      const e = _easeInOutCubic(camTween.t);
      // Logarithmic zoom + scale-coupled pan (constant apparent travel speed).
      const z0 = Math.max(0.05, camTween.startZoom);
      const z1 = Math.max(0.05, camTween.endZoom);
      const nextZoom = Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * e);
      const moveProg = Math.abs(z1 - z0) > 0.05 ? Math.max(0, Math.min(1, (nextZoom - z0) / (z1 - z0))) : e;
      cam.position.lerpVectors(camTween.startPos, camTween.endPos, moveProg);
      ctrls.target.lerpVectors(camTween.startTarget, camTween.endTarget, moveProg);
      cam.zoom = nextZoom;
      if (typeof cam.updateProjectionMatrix === 'function') cam.updateProjectionMatrix();
      moved = true;
      if (camTween.t >= 1) camTween = null;
    }
    if (typeof ctrls.update === 'function') {
      const m = ctrls.update();
      if (m) moved = true;
    }
    if (_clampCameraTarget()) moved = true;
    return moved;
  }

  if (ctrls && typeof ctrls.addEventListener === 'function') {
    ctrls.addEventListener('change', _clampCameraTarget);
  }

  // ---------------------------------------------------------------------------
  // UI bindings (all optional — studio / split / world have different shells)
  // ---------------------------------------------------------------------------
  function _toast(msg, ms) {
    if (window.InteractionSystem && typeof window.InteractionSystem.showToast === 'function') {
      try { window.InteractionSystem.showToast(msg, ms || 2200); } catch (_e) {}
    }
  }
  function setMood(name) {
    const TS = window.TimeSystem;
    const node = (name === 'dawn' || name === 'day' || name === 'dusk' || name === 'night') ? name : 'day';
    if (TS && typeof TS.skipToNode === 'function') {
      TS.skipToNode(node);
      if (typeof TS.applyContinuousLighting === 'function') TS.applyContinuousLighting(TS.hour);
    }
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('#moodButtons .hud-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset && b.dataset.mood === node);
      });
    }
    if (node === 'dusk') {
      if (window.AudioEngine && typeof window.AudioEngine.sunsetChime === 'function') window.AudioEngine.sunsetChime();
      _toast('🌇 街角高处的旧铁皮广播喇叭，竟在夕阳下隐约飘出走音的「夕焼け小焼け」放学钟声……', 4200);
    }
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
  }

  function _bindUI() {
    if (typeof document === 'undefined') return;
    const qsa = (sel) => (typeof document.querySelectorAll === 'function' ? Array.from(document.querySelectorAll(sel)) : []);
    // camera presets
    qsa('#camButtons .hud-btn').forEach((btn) => {
      btn.addEventListener('click', () => flyTo(btn.dataset.cam));
    });
    // time mood nodes
    qsa('#moodButtons .hud-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopImmediatePropagation();
        setMood(btn.dataset.mood);
      });
    });
    // time speed
    qsa('#speedButtons .hud-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number(btn.dataset.speed) || 0;
        if (window.TimeSystem && typeof window.TimeSystem.setTimeScale === 'function') window.TimeSystem.setTimeScale(s);
        qsa('#speedButtons .hud-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    // weather buttons
    qsa('#weatherButtons .hud-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (window.WeatherSystem && typeof window.WeatherSystem.setWeather === 'function') window.WeatherSystem.setWeather(btn.dataset.weather);
      });
    });
    // time tape: forward-only drag
    const tapeEl = document.getElementById('timeTape');
    if (tapeEl && !tapeEl.__hkTimeTapeBound) {
      tapeEl.__hkTimeTapeBound = true;
      let dragging = false, lastX = 0;
      tapeEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragging = true; lastX = e.clientX;
        try { tapeEl.setPointerCapture(e.pointerId); } catch (_e) {}
        e.stopPropagation();
      });
      tapeEl.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        if (dx > 0.6 && window.TimeSystem && typeof window.TimeSystem.advanceBy === 'function') {
          window.TimeSystem.advanceBy(dx * 0.045);
          if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
        } else if (dx < -4.0) {
          if (window.AudioEngine && typeof window.AudioEngine.ratchetClick === 'function') window.AudioEngine.ratchetClick();
          _toast('⏱ 机械棘轮已锁死：时间只能单向前进，无法倒流。', 2000);
        }
        e.stopPropagation();
      });
      const end = () => { dragging = false; };
      tapeEl.addEventListener('pointerup', end);
      tapeEl.addEventListener('pointercancel', end);
    }
    // water meter slider (metres) — single source of truth syncing WorldState.waterY & __hkRiverWaterY.
    const wSlider = document.getElementById('waterLevelSlider');
    if (wSlider && !wSlider.__hkWaterSliderBound) {
      wSlider.__hkWaterSliderBound = true;
      const syncRiverWaterY = (val, markDirty) => {
        const y = parseFloat(val);
        if (!Number.isFinite(y)) return;
        if (window.WorldState) window.WorldState.waterY = y;
        window.__hkRiverWaterY = y;
        const lbl = document.getElementById('waterLevelLabel');
        if (lbl) {
          const tag = y < -2.96 ? '枯水' : (y > -1.92 ? '涨水倒灌' : '平水');
          lbl.textContent = `${tag} ${y.toFixed(2)}m`;
        }
        if (markDirty && typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
      };
      syncRiverWaterY(wSlider.value, false);
      wSlider.addEventListener('input', () => syncRiverWaterY(wSlider.value, true));
    }
    // (Collider [B] toggle button is owned by HKColliderRegistry so it works identically in all bundles.)
    // memory codex drawer
    const codexBtn = document.getElementById('codexBtn');
    const codexDrawer = document.getElementById('codexDrawer');
    if (codexBtn && codexDrawer && !codexBtn.__hkCodexBound) {
      codexBtn.__hkCodexBound = true;
      codexBtn.addEventListener('click', () => {
        const open = codexDrawer.style.display !== 'block';
        codexDrawer.style.display = open ? 'block' : 'none';
        if (open) {
          const nc = window.NarrativeCodex;
          const n = nc ? nc.count : 0;
          codexDrawer.innerHTML = `<h3>📖 记忆档案 ${n}/10</h3>` +
            (n ? `<div class="codex-item">已解锁：${Array.from(nc.unlocked).map((x) => `<code>${x}</code>`).join('、')}</div>` : '<div class="codex-item locked">尚未发现任何街区记忆，试试点击场景中的咔嗒作响的旧物。</div>');
        }
      });
    }
    // ambience audio toggle (kept as a clean visual toggle)
    const audioBtn = document.getElementById('audioToggleBtn');
    if (audioBtn && !audioBtn.__hkAudioBound) {
      audioBtn.__hkAudioBound = true;
      let on = false;
      audioBtn.addEventListener('click', () => {
        on = !on;
        audioBtn.textContent = on ? '🔇 环境音' : '🔊 环境音';
        if (window.AudioEngine && typeof window.AudioEngine.unlock === 'function') window.AudioEngine.unlock();
        _toast(on ? '🔊 环境音效已开启（点击场景可触发声响）' : '🔇 环境音效已关闭', 1600);
      });
    }
    const hintEl = document.getElementById('hudHintText');
    if (hintEl && !_isStudio) {
      hintEl.textContent = '拖动旋转 · 滚轮缩放 · 右键平移 · 点击交互 · B 碰撞盒 · H 隐藏界面';
    }
  }

  // ---------------------------------------------------------------------------
  // Orbit-only keyboard navigation (arrows / zoom / reset) — studio uses arrows
  // for prop switching so it is skipped there.
  // ---------------------------------------------------------------------------
  const keyboardVector = new TT.Spherical();
  if (typeof window !== 'undefined' && !_isStudio) {
    window.addEventListener('keydown', (event) => {
      const tgt = event.target;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return;
      const key = event.key;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '0', 'Home'].includes(key)) return;
      event.preventDefault();
      if (key === '0' || key === 'Home') {
        ctrls.enableDamping = false;
        if (typeof ctrls.update === 'function') ctrls.update();
        if (typeof ctrls.reset === 'function') ctrls.reset();
        ctrls.enableDamping = true;
      } else if (key === '+' || key === '=' || key === '-') {
        cam.zoom = Math.max(ctrls.minZoom, Math.min(ctrls.maxZoom, cam.zoom * (key === '-' ? 0.86 : 1.16)));
        cam.updateProjectionMatrix();
      } else {
        keyboardVector.setFromVector3(cam.position.clone().sub(ctrls.target));
        if (key === 'ArrowLeft') keyboardVector.theta -= 0.12;
        if (key === 'ArrowRight') keyboardVector.theta += 0.12;
        if (key === 'ArrowUp') keyboardVector.phi -= 0.098;
        if (key === 'ArrowDown') keyboardVector.phi += 0.098;
        keyboardVector.phi = Math.max(ctrls.minPolarAngle, Math.min(ctrls.maxPolarAngle, keyboardVector.phi));
        cam.position.copy(ctrls.target).add(new TT.Vector3().setFromSpherical(keyboardVector));
      }
      if (typeof ctrls.update === 'function') ctrls.update();
      if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
    });
  }

  // Bind UI after DOM is ready (scripts are usually at bottom of body).
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _bindUI, { once: true });
  } else {
    _bindUI();
  }

  const api = {
    PRESETS,
    flyTo,
    frameBounds,
    frameZone,
    setMood,
    tick,
    _resolveClampBounds,
    _clampCameraTarget,
    get isTweening() { return !!camTween; },
    get camera() { return cam; },
    get controls() { return ctrls; },
  };
  window.HKOverviewCamera = api;
  window.HKRuntime = window.HKRuntime || {};
  window.HKRuntime.overviewCamera = api;
  // Back-compat helpers used by older shell buttons / scripts.
  window.flyTo = flyTo;
  window.setMood = setMood;
})();
