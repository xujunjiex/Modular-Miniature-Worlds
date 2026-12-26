/**
 * core/engine/audio_engine.js — Engine Layer: Audio, Environment State & VFX Bridge
 * =============================================================================
 * Pure static-overview kernel (ZERO first-person movement / physics code):
 *   - AudioEngine      : offline WebAudio procedural ambient / interaction SFX
 *   - VFXSystem        : lightweight water ripple / splash particle helper
 *   - WorldState       : single shared environment state (weather / time / water)
 *   - TimeSystem       : 24h clock with envDirector-backed dawn/day/dusk/night lighting
 *   - WeatherSystem    : canonical envDirector WEATHER_TARGETS bridge + world particles
 *   - NarrativeCodex   : simple memory-codex unlock registry
 *   - AssetRegistry    : static misc registry (waterZones / solids / spawnBook)
 *   - SHARED AMBIENCE  : window.AudioEngine / WorldState / TimeSystem / WeatherSystem ...
 */
(function installHKEngineAmbience() {
  'use strict';

  const TT = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  if (!TT) return;

  const _fxParent = window.effects || null;
  const _isStudio = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');

  // ---------------------------------------------------------------------------
  // 1. AudioEngine — pure procedural WebAudio SFX (orbit spatial attenuation)
  // ---------------------------------------------------------------------------
  const AudioEngine = (() => {
    let ctx = null, unlocked = false;
    let muted = false;
    let _bgSuspended = false;
    function unlockAudio() {
      unlocked = true;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) ctx = new C();
      }
      if (ctx && ctx.state === 'suspended' && !_bgSuspended && !muted) ctx.resume().catch(() => {});
    }
    if (typeof window !== 'undefined') {
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
        window.addEventListener(ev, unlockAudio, { once: true, passive: true });
      }
    }
    function ac() {
      if (!unlocked || muted) return null;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) ctx = new C();
      }
      if (ctx && ctx.state === 'suspended' && !_bgSuspended && !muted) ctx.resume().catch(() => {});
      return (ctx && ctx.state === 'running') ? ctx : null;
    }
    // Tab backgrounding: only suspend an already-running context, and never unlock or
    // override an explicit user mute when the tab returns to the foreground.
    function suspendForBackground() {
      if (ctx && ctx.state === 'running') {
        _bgSuspended = true;
        try {
          const p = ctx.suspend();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_e) {}
      }
    }
    function resumeFromBackground() {
      if (_bgSuspended && !muted) {
        _bgSuspended = false;
        if (ctx && typeof ctx.resume === 'function') {
          try {
            const p = ctx.resume();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_e) {}
        }
      }
    }
    function setMuted(v) {
      muted = !!v;
      if (muted) {
        if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
          try {
            const p = ctx.suspend();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_e) {}
        }
      } else if (unlocked && ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const docHidden = (typeof document !== 'undefined' && document.visibilityState === 'hidden');
        if (!docHidden) {
          _bgSuspended = false;
          try {
            const p = ctx.resume();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_e) {}
        }
      }
      return muted;
    }
    let _curAtten = 1.0;
    let _lastImpactTime = 0;
    function setSpatial(srcPos) {
      if (!srcPos) { _curAtten = 1.0; return true; }
      const lp = (typeof controls !== 'undefined' && controls && controls.target)
        ? controls.target
        : ((typeof camera !== 'undefined' && camera && camera.position) ? camera.position : { x: 0, y: 0, z: 0 });
      const dist = Math.hypot(srcPos.x - lp.x, (srcPos.y - lp.y) * 0.85, srcPos.z - lp.z);
      const maxDist = 34.0, refDist = 6.0;
      if (dist >= maxDist) { _curAtten = 0.0; return false; }
      const norm = Math.max(0, Math.min(1, (dist - refDist) / (maxDist - refDist)));
      _curAtten = Math.pow(1 - norm, 1.75);
      return _curAtten > 0.015;
    }
    function connectOut(c, node) {
      node.connect(c.destination);
    }
    function tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, slideTo = null) {
      const c = ac(); if (!c || _curAtten <= 0.015) return;
      const effGain = gain * _curAtten;
      if (effGain < 0.0015) return;
      const t0 = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(effGain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
      o.connect(g); connectOut(c, g);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    function noise(dur, freq, q, gain, delay = 0) {
      const c = ac(); if (!c || _curAtten <= 0.015) return;
      const effGain = gain * _curAtten;
      if (effGain < 0.0015) return;
      const len = Math.max(64, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const s = c.createBufferSource(); s.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = freq; flt.Q.value = q;
      const g = c.createGain(), t0 = c.currentTime + delay;
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(effGain, t0 + dur * 0.18);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur * 0.9);
      s.connect(flt); flt.connect(g); connectOut(c, g);
      s.start(t0);
    }
    const pentatonic = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0];
    return {
      unlock: unlockAudio,
      suspendForBackground,
      resumeFromBackground,
      setMuted,
      isMuted() { return muted; },
      get muted() { return muted; },
      splash(strength = 1.0, pos = null) {
        if (!setSpatial(pos)) return;
        const s = Math.max(0.3, Math.min(1.5, strength));
        tone(340 * s, 0.14, 'sine', 0.08 * s, 0, 115);
        noise(0.24, 1450, 0.9, 0.09 * s, 0.02);
      },
      impact(matType = 'wood', intensity = 0.6, pos = null) {
        const now = performance.now();
        if (now - _lastImpactTime < 110) return;
        if (!setSpatial(pos)) return;
        _lastImpactTime = now;
        const g = Math.max(0.15, Math.min(1.0, intensity)) * 0.11;
        if (matType === 'metal')        { tone(380 + Math.random() * 90, 0.14, 'triangle', g, 0, 190); tone(760, 0.08, 'sine', g * 0.4, 0.01); }
        else if (matType === 'can')     { tone(680 + Math.random() * 140, 0.11, 'triangle', g * 0.9, 0, 390); }
        else if (matType === 'ceramic') { tone(1120 + Math.random() * 160, 0.09, 'sine', g * 0.8, 0, 840); }
        else if (matType === 'stone')   { tone(120 + Math.random() * 25, 0.12, 'triangle', g, 0, 62); noise(0.10, 800, 1.2, g * 0.5, 0); }
        else                            { tone(155 + Math.random() * 35, 0.11, 'triangle', g, 0, 74); }
      },
      rustle(pos = null) { if (!setSpatial(pos)) return; noise(0.22, 1850 + Math.random() * 850, 1.4, 0.065); },
      pianoNote(pos = null) {
        if (!setSpatial(pos)) return;
        const f = pentatonic[Math.floor(Math.random() * pentatonic.length)] * (0.992 + Math.random() * 0.016);
        tone(f, 1.35, 'triangle', 0.16, 0);
        tone(f * 2.004, 0.75, 'sine', 0.06, 0);
        tone(f * 0.5, 0.9, 'sine', 0.05, 0.01);
      },
      carAlarm(pos = null) {
        if (!setSpatial(pos)) return;
        [0, 0.34, 0.70, 1.12, 1.62, 2.25, 3.05].forEach((dt, idx) => {
          const drop = 1 - idx * 0.055;
          tone(560 * drop, 0.16, 'sawtooth', 0.08 * (1 - idx * 0.10), dt, 520 * drop);
          tone(740 * drop, 0.14, 'square', 0.05 * (1 - idx * 0.10), dt + 0.02);
        });
      },
      vendingClunk(dropped, pos = null) {
        if (!setSpatial(pos)) return;
        tone(140, 0.10, 'square', 0.09, 0, 72);
        tone(220, 0.07, 'triangle', 0.07, 0.05, 95);
        if (dropped) {
          tone(580, 0.12, 'triangle', 0.10, 0.18, 320);
          tone(440, 0.10, 'sine', 0.08, 0.32, 260);
        }
      },
      gateBeep(pos = null) { if (!setSpatial(pos)) return; tone(1960, 0.08, 'sine', 0.10, 0); tone(2520, 0.11, 'sine', 0.10, 0.075); },
      phoneBusy(pos = null) { if (!setSpatial(pos)) return; for (let i = 0; i < 3; i++) tone(400, 0.36, 'sine', 0.065, i * 0.68); },
      pickup() { setSpatial(null); tone(520, 0.08, 'sine', 0.08, 0, 760); },
      toss() { setSpatial(null); tone(340, 0.11, 'triangle', 0.07, 0, 170); },
      catMeow(pos = null) { if (!setSpatial(pos)) return; tone(780, 0.22, 'triangle', 0.09, 0, 520); },
      birdFlap(pos = null) { if (!setSpatial(pos)) return; tone(220, 0.09, 'sine', 0.06, 0, 110); tone(250, 0.09, 'sine', 0.06, 0.10, 120); tone(210, 0.08, 'sine', 0.05, 0.20, 100); },
      catPurr(pos = null) { if (!setSpatial(pos)) return; tone(160, 0.35, 'sine', 0.06, 0, 145); tone(520, 0.16, 'triangle', 0.06, 0.02, 660); },
      birdChirp(pos = null) { if (!setSpatial(pos)) return; tone(1450, 0.09, 'sine', 0.07, 0, 1980); tone(1750, 0.11, 'sine', 0.06, 0.11, 1320); },
      signalClick(pos = null) { if (!setSpatial(pos)) return; tone(420, 0.06, 'square', 0.06, 0, 260); tone(190, 0.18, 'triangle', 0.07, 0.03, 120); },
      electricZap(pos = null) { if (!setSpatial(pos)) return; noise(0.14, 3400, 2.2, 0.11, 0); noise(0.10, 4600, 2.8, 0.09, 0.11); tone(110, 0.18, 'sawtooth', 0.06, 0, 75); tone(980, 0.05, 'square', 0.05, 0.03, 420); },
      swingCreak(pos = null) { if (!setSpatial(pos)) return; tone(640, 0.26, 'sawtooth', 0.035, 0, 480); },
      airHiss(pos = null) { if (!setSpatial(pos)) return; noise(0.65, 2600, 1.2, 0.11, 0); tone(120, 0.14, 'square', 0.06, 0, 68); },
      birdZapped(pos = null) { if (!setSpatial(pos)) return; tone(1850, 0.14, 'sawtooth', 0.08, 0, 620); tone(1320, 0.12, 'square', 0.06, 0.09, 440); },
      catVoice(idx, pos = null) {
        if (!setSpatial(pos)) return;
        if (idx === 0)      { tone(560, 0.24, 'triangle', 0.085, 0, 740); tone(720, 0.22, 'sine', 0.07, 0.16, 480); }
        else if (idx === 1) { tone(840, 0.12, 'triangle', 0.08, 0, 1120); tone(980, 0.14, 'sine', 0.065, 0.10, 760); }
        else if (idx === 2) { for (let i = 0; i < 4; i++) tone(135 + (i % 2) * 18, 0.14, 'sine', 0.06, i * 0.15, 118); }
        else                { tone(680, 0.34, 'triangle', 0.075, 0, 420); }
      },
      musicBoxNote(freq, pos = null) { if (!setSpatial(pos)) return; tone(freq, 0.85, 'sine', 0.065, 0); tone(freq * 2, 0.35, 'sine', 0.022, 0); },
      morseBeep(dur, pos = null) { if (!setSpatial(pos)) return; tone(780, dur, 'sine', 0.055, 0); },
      waterDrip(gainMul = 1.0) { setSpatial(null); tone(920 + Math.random() * 340, 0.075, 'sine', 0.042 * gainMul, 0, 1480 + Math.random() * 260); },
      cricketChirp(gainMul = 1.0) { setSpatial(null); for (let i = 0; i < 3; i++) tone(4100 + Math.random() * 350, 0.045, 'sine', 0.018 * gainMul, i * 0.065); },
      cicadaPulse(gainMul = 1.0) { setSpatial(null); noise(0.32, 5200 + Math.random() * 600, 3.8, 0.016 * gainMul); },
      thunder(muffled = false) {
        // 彻底删除锯齿波怪声！改用极低通柔化粉红噪声远雷 + 8.5s 防重叠冷却
        const c = ac(); if (!c) return;
        const nowMs = performance.now();
        if (nowMs - (AudioEngine._lastThunderMs || 0) < 8500) return;
        AudioEngine._lastThunderMs = nowMs;
        const dur = muffled ? 2.4 : 3.2;
        const len = Math.floor(c.sampleRate * dur);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.950 * b2 + w * 0.048;
          const env = Math.sin(Math.min(1, i / (len * 0.22)) * Math.PI * 0.5) * Math.pow(1 - i / len, 1.8);
          d[i] = (b0 + b1 + b2) * env;
        }
        const s = c.createBufferSource(); s.buffer = buf;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = muffled ? 75 : 98; lp.Q.value = 0.5;
        const g = c.createGain(), t0 = c.currentTime;
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(muffled ? 0.09 : 0.14, t0 + 0.35);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
        s.connect(lp); lp.connect(g); connectOut(c, g);
        s.start(t0);
      },
      setRainAmbience(level = 0) {
        const c = ac(); if (!c) return;
        const lv = Math.max(0, Math.min(1.5, Number(level) || 0));
        if (!AudioEngine._rainGain && lv > 0.02) {
          const len = Math.floor(c.sampleRate * 3.0);
          const buf = c.createBuffer(1, len, c.sampleRate);
          const d = buf.getChannelData(0);
          let b0 = 0, b1 = 0, b2 = 0;
          for (let i = 0; i < len; i++) {
            const w = Math.random() * 2 - 1;
            b0 = 0.996 * b0 + w * 0.035; b1 = 0.982 * b1 + w * 0.040; b2 = 0.940 * b2 + w * 0.055;
            d[i] = (b0 + b1 + b2) * 0.65;
          }
          const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 780; lp.Q.value = 0.45;
          const g = c.createGain(); g.gain.value = 0.0001;
          src.connect(lp); lp.connect(g); connectOut(c, g);
          src.start();
          AudioEngine._rainSrc = src; AudioEngine._rainFilter = lp; AudioEngine._rainGain = g;
        }
        if (AudioEngine._rainGain && AudioEngine._rainFilter) {
          const t0 = c.currentTime;
          const targetG = lv > 0.02 ? Math.min(0.055, lv * 0.036) : 0.0001;
          const targetF = 580 + Math.min(1.5, lv) * 340;
          AudioEngine._rainGain.gain.setTargetAtTime(targetG, t0, 0.35);
          AudioEngine._rainFilter.frequency.setTargetAtTime(targetF, t0, 0.35);
        }
      },
      sunsetChime(pos = null) {
        if (!setSpatial(pos)) return;
        const notes = [[392, 0], [392, 0.42], [440, 0.84], [392, 1.26], [330, 1.72], [294, 2.25], [262, 2.75]];
        for (const [f, d] of notes) {
          tone(f * 0.992, 0.55, 'triangle', 0.075, d);
          tone(f * 2.01,  0.30, 'sine',     0.025, d);
        }
        noise(0.45, 2200, 2.0, 0.025, 0.05);
      },
      sporeChime(pos = null) {
        if (!setSpatial(pos)) return;
        tone(1046, 0.65, 'sine', 0.055, 0, 1174);
        tone(1568, 0.55, 'sine', 0.035, 0.12, 1760);
      },
      ratchetClick() {
        setSpatial(null);
        tone(240, 0.045, 'square', 0.05, 0, 150);
        noise(0.04, 1600, 2.2, 0.04, 0);
      },
    };
  })();
  window.AudioEngine = AudioEngine;

  // ---------------------------------------------------------------------------
  // 2. VFXSystem — lightweight static-overview particle helper
  // ---------------------------------------------------------------------------
  const VFXSystem = (() => {
    const parent = _fxParent || (typeof scene !== 'undefined' ? scene : null);
    const ripples = [], splashes = [];
    const rippleGeo = new TT.RingGeometry(0.10, 0.16, 20);
    rippleGeo.rotateX(-Math.PI / 2);
    const dropGeo = new TT.SphereGeometry(0.026, 5, 4);
    const dropMat = new TT.MeshBasicMaterial({ color: 0xcff8f2, transparent: true, opacity: 0.85 });
    let lastT = 0;
    function tick(t) {
      const dt = Math.min(0.05, Math.max(0.001, (t || 0) - lastT));
      lastT = t || 0;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.age += dt;
        const k = r.age / r.maxAge;
        if (k >= 1) { if (r.m.parent) r.m.parent.remove(r.m); r.mat.dispose(); ripples.splice(i, 1); continue; }
        const s = 0.65 + k * r.maxScale;
        r.m.scale.set(s, 1, s);
        r.mat.opacity = 0.65 * (1 - k);
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const d = splashes[i];
        d.age += dt;
        if (d.age >= d.maxAge) { if (d.m.parent) d.m.parent.remove(d.m); splashes.splice(i, 1); continue; }
        d.vy -= 6.5 * dt;
        d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
      }
    }
    return {
      spawnWaterRipple(x, y, z, maxScale = 4.5) {
        if (!parent) return;
        const mat = new TT.MeshBasicMaterial({ color: 0xe6fffc, transparent: true, opacity: 0.65, side: TT.DoubleSide, depthWrite: false });
        const m = new TT.Mesh(rippleGeo, mat);
        m.position.set(x, y + 0.015, z);
        m.renderOrder = 4;
        parent.add(m);
        ripples.push({ m, mat, age: 0, maxAge: 1.05, maxScale });
      },
      spawnSplash(x, y, z, count = 6) {
        if (!parent) return;
        for (let i = 0; i < count; i++) {
          const m = new TT.Mesh(dropGeo, dropMat);
          m.position.set(x + (Math.random() - 0.5) * 0.24, y + 0.04, z + (Math.random() - 0.5) * 0.24);
          parent.add(m);
          const a = Math.random() * Math.PI * 2, spd = 0.55 + Math.random();
          splashes.push({ m, age: 0, maxAge: 0.55 + Math.random() * 0.25, vx: Math.cos(a) * spd, vy: 1.4 + Math.random() * 1.3, vz: Math.sin(a) * spd });
        }
      },
      spawnDustMotes() {},
      spawnElectricSparks() {},
      spawnRustleLeaves() {},
      spawnSporeCloud() {},
      spawnHearts() {},
      spawnPianoNotes() {},
      tick,
    };
  })();
  if (typeof animators !== 'undefined' && Array.isArray(animators)) {
    animators.push((t) => VFXSystem.tick(t));
  }

  // ---------------------------------------------------------------------------
  // 3. Shared WorldState (unified environment state read by zones + wildlife)
  // ---------------------------------------------------------------------------
  const WorldState = (window.WorldState = (window.WorldState && typeof window.WorldState === 'object') ? window.WorldState : {});
  try {
    Object.defineProperties(WorldState, {
      timeOfDay: {
        configurable: true, enumerable: true,
        get() {
          const cls = typeof document !== 'undefined' && document.body ? document.body.classList : null;
          if (cls && cls.contains('mood-night')) return 'night';
          if (cls && cls.contains('mood-dusk')) return 'dusk';
          return 'day';
        },
      },
      weather: {
        configurable: true, enumerable: true,
        get() { return WorldState._forcedMode || WorldState._weatherMode || 'clear'; },
        set(v) { WorldState._forcedMode = v || null; },
      },
    });
  } catch (_e) {}
  const _wsDefaults = {
    rainLevel: 0, stormIntensity: 0, wetness: 0, windStrength: 0.15, snowLevel: 0, stormFlash: 0,
    waterLevel: 0.24, puddleDepth: 0, snowDepth: 0, iceThickness: 0, ambientTemp: 18.0,
    season: 'summer', _weatherMode: 'clear', _forcedMode: null,
  };
  for (const k of Object.keys(_wsDefaults)) {
    if (WorldState[k] === undefined) WorldState[k] = _wsDefaults[k];
  }

  // ---------------------------------------------------------------------------
  // 4. TimeSystem — 24h clock with envDirector-backed lighting (no FP hooks)
  // ---------------------------------------------------------------------------
  const TimeSystem = (() => {
    let totalHours = 13.5; // Day 1 · 13:30 afternoon start
    let timeScale = 1;
    let fastFwdRemaining = 0;
    let lastT = 0;
    let lastSimHoursDt = 0;
    let lastMood = '';
    let _hudClockLast = '';
    let _hudMetersLast = '';
    let _hudPointerLast = '';
    const nodes = { dawn: 5.5, day: 13.5, dusk: 17.5, night: 22.0 };
    const _tmpSunDir = new TT.Vector3(0.42, 0.82, 0.38);
    const _cA = new TT.Color(), _cB = new TT.Color();
    // On-demand continuous-lighting throttle state (P0-4): weather signature cache +
    // ~15Hz normal-speed cadence; explicit applyContinuousLighting() always runs.
    let _lastAppliedHour = null;
    let _lastWeatherSig = '';
    let _lightingThrottleAcc = 0;

    function _currentWeatherSig() {
      const q = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
      };
      const ws = WorldState || {};
      return `${q(ws.rainLevel)}|${q(ws.stormIntensity)}|${q(ws.snowLevel)}|${q(ws.snowDepth)}|${q(ws.wetness)}|${q(ws.stormFlash)}`;
    }

    function getDay() { return Math.floor(totalHours / 24) + 1; }
    function getHour() { return ((totalHours % 24) + 24) % 24; }
    function getPeriod(h) {
      if (h >= 19.3 || h < 4.9) return 'night';
      if (h >= 16.5) return 'dusk';
      if (h < 7.2) return 'dawn';
      return 'day';
    }
    function formatClock(h) {
      const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
      return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    }

    function _applyBodyMood(h) {
      if (typeof document === 'undefined' || !document.body) return;
      const cls = document.body.classList;
      if (!cls) return;
      const period = getPeriod(h);
      const mood = period === 'night' ? 'night' : (period === 'dusk' ? 'dusk' : 'day');
      if (mood === lastMood) return;
      lastMood = mood;
      cls.remove('mood-dusk', 'mood-night');
      if (mood === 'dusk') cls.add('mood-dusk');
      if (mood === 'night') cls.add('mood-night');
      if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('#moodButtons .hud-btn').forEach((b) => {
          const map = { dawn: 'dawn', day: 'day', dusk: 'dusk', night: 'night' };
          b.classList.toggle('active', b.dataset && b.dataset.mood === (period === 'dawn' ? 'dawn' : map[mood]));
        });
      }
    }

    function applyContinuousLighting(h) {
      if (typeof h !== 'number' || !Number.isFinite(h)) h = getHour();
      if (!_isStudio) {
        _applyBodyMood(h);
        const dir = window.HKRuntime && window.HKRuntime.envDirector;
        const wKey = (WorldState && WorldState._weatherMode) || 'clear';
        const stormFlash = Math.max(0, Number(WorldState && WorldState.stormFlash) || 0);
        if (dir && typeof dir.applyTimeLighting === 'function') {
          dir.applyTimeLighting(h, {
            weatherMode: wKey,
            stormFlash,
            sun: (typeof sun !== 'undefined') ? sun : null,
            sky: (typeof sky !== 'undefined') ? sky : null,
            bounce: (typeof bounce !== 'undefined') ? bounce : null,
            renderer: (typeof renderer !== 'undefined') ? renderer : null,
            scene: (typeof scene !== 'undefined') ? scene : null,
            world: (typeof world !== 'undefined') ? world : null,
          });
        }
        if (typeof window !== 'undefined' && typeof window.__getSceneHour !== 'function') {
          window.__getSceneHour = getHour;
        }
      }
      _updateHud(h);
      _lastAppliedHour = h;
      _lastWeatherSig = _currentWeatherSig();
      _lightingThrottleAcc = 0;
    }

    function _updateHud(h) {
      if (typeof document === 'undefined') return;
      const readout = document.getElementById('clockReadout');
      if (readout) {
        const period = getPeriod(h);
        const icon = period === 'night' ? '🌙 深夜' : (period === 'dusk' ? '🌇 黄昏' : (period === 'dawn' ? '🌅 黎明' : '☀️ 白昼'));
        const clockTxt = `Day ${getDay()} · ${formatClock(h)} ${icon}`;
        if (clockTxt !== _hudClockLast) {
          _hudClockLast = clockTxt;
          readout.textContent = clockTxt;
        }
      }
      const meters = document.getElementById('envMeters');
      if (meters) {
        const rainPct = Math.round(Math.max(0, Math.min(1, Number(WorldState.rainLevel) || 0)) * 100);
        const metersTxt = `💧${rainPct}% ❄${Math.round((WorldState.snowDepth || 0) * 100)}% 🧊${Math.round((WorldState.iceThickness || 0) * 100)}%`;
        if (metersTxt !== _hudMetersLast) {
          _hudMetersLast = metersTxt;
          meters.textContent = metersTxt;
        }
      }
      const tape = document.getElementById('timeTape');
      if (tape) {
        const ptr = tape.querySelector('.time-tape-pointer');
        if (ptr) {
          const leftTxt = `${(h / 24) * 100}%`;
          if (leftTxt !== _hudPointerLast) {
            _hudPointerLast = leftTxt;
            ptr.style.left = leftTxt;
          }
        }
      }
    }

    function advanceForward(hours) {
      if (!(hours > 0)) return;
      totalHours += hours;
      lastSimHoursDt += hours;
    }
    function skipToNode(name) {
      const target = nodes[name] != null ? nodes[name] : nodes.day;
      const cur = getHour();
      const delta = target > cur ? (target - cur) : (target + 24 - cur);
      fastFwdRemaining = Math.max(0.001, delta);
      return delta;
    }
    function tick(dt) {
      const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      const fastFwdWasActive = fastFwdRemaining > 0;
      if (fastFwdRemaining > 0) {
        const rate = Math.max(2.4, fastFwdRemaining * 1.15);
        const step = Math.min(fastFwdRemaining, rate * cdt);
        fastFwdRemaining -= step;
        advanceForward(step);
      } else if (timeScale > 0) {
        const kernel = window.HKRuntime && window.HKRuntime.timeLightingKernel;
        const baseHoursPerSec = (kernel && kernel.BASE_HOURS_PER_SEC) || (24.0 / 1440.0);
        advanceForward(cdt * baseHoursPerSec * timeScale);
      }
      const hNow = getHour();
      const stormFlash = Math.max(0, Number(WorldState && WorldState.stormFlash) || 0);
      // Immediate lane: fast-forward, lightning flashes, first frame, or any weather change.
      if (fastFwdWasActive || fastFwdRemaining > 0 || stormFlash > 0.005 ||
          _lastAppliedHour === null || _currentWeatherSig() !== _lastWeatherSig) {
        applyContinuousLighting(hNow);
        return;
      }
      // Paused time with no clock change: lighting is already exact.
      if (timeScale === 0 && Math.abs(hNow - _lastAppliedHour) < 1e-6) return;
      // Normal speed: on-demand ~15Hz cadence (or whenever the clock visibly moved).
      _lightingThrottleAcc += cdt;
      if (_lightingThrottleAcc >= 0.066 || Math.abs(hNow - _lastAppliedHour) >= 0.004) {
        applyContinuousLighting(hNow);
      }
    }
    // Initial application is deferred until the render loop starts so all zones
    // and bodies are ready; apply once here for immediate first-frame look.
    applyContinuousLighting(getHour());
    return {
      get day() { return getDay(); },
      get hour() { return getHour(); },
      getHour,
      get period() { return getPeriod(getHour()); },
      get timeScale() { return timeScale; },
      get isFastForwarding() { return fastFwdRemaining > 0.02; },
      get dayFraction() { return getHour() / 24; },
      consumeSimHoursDt() { const v = lastSimHoursDt; lastSimHoursDt = 0; return v; },
      peekSimHoursDt() { return lastSimHoursDt; },
      skipToNode,
      advanceForward,
      advanceBy: advanceForward,
      setTimeScale(s) { timeScale = Math.max(0, s); },
      applyContinuousLighting,
      tick,
      formatClock,
    };
  })();
  window.TimeSystem = TimeSystem;

  // ---------------------------------------------------------------------------
  // 5. WeatherSystem — canonical envDirector weather bridge + world particles
  // ---------------------------------------------------------------------------
  const WeatherSystem = (() => {
    let mode = 'clear';
    const targets = () => {
      const d = window.HKRuntime && window.HKRuntime.envDirector;
      // Single source of truth: canonical envDirector meanings. Minimal safe fallback only.
      return (d && d.WEATHER_TARGETS) || { clear: { rain: 0, storm: 0, wind: 0.14, snow: 0, snowGround: 0, wet: 0 } };
    };
    // Lightweight world weather particle layer (skip in studio: studio owns its stage FX).
    const wxGroup = new TT.Group();
    wxGroup.name = 'world_weather_fx';
    let rainLines = null, rainArr = null, rainSeeds = null, rainMat = null;
    let snowPoints = null, snowArr = null, snowSeeds = null, snowMat = null;
    let leafFxMat = null, leafFxList = [];
    const rainCnt = 460, snowCnt = 420, leafCnt = 22;
    // 柔和自然慢变随机风向（每 12–20 秒缓慢转向 40°–90°，作为全场景单一风向真源）
    let windAngle = Math.random() * Math.PI * 2;
    let targetWindAngle = windAngle + (Math.random() < 0.5 ? 1 : -1) * (0.70 + Math.random() * 0.87);
    let windShiftTimer = 18.0 + Math.random() * 14.0;
    WorldState.windAngle = windAngle;
    WorldState.windDir = { x: Math.cos(windAngle), y: Math.sin(windAngle) };
    let _fxBounds = null;
    let _fxBoundsAt = -1;
    function getFxBounds() {
      const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
      if (_fxBounds && (nowMs - _fxBoundsAt) < 4000) return _fxBounds;
      // 自动绑定当前激活场景/单区的真实 Box3，彻底杜绝雨幕偏飘到左侧虚空！
      let minX = -9.5, maxX = 9.5, minZ = -8.5, maxZ = 8.5, maxY = 16.5;
      if (typeof world !== 'undefined' && world && world.children && world.children.length > 0) {
        try {
          const b = new TT.Box3().setFromObject(world);
          if (Number.isFinite(b.min.x) && Number.isFinite(b.max.x) && (b.max.x - b.min.x) > 4) {
            minX = Math.max(-24, b.min.x - 1.5);
            maxX = Math.min(38, b.max.x + 1.5);
            minZ = Math.max(-34, b.min.z - 1.5);
            maxZ = Math.min(32, b.max.z + 1.5);
            maxY = Math.max(15.5, Math.min(24, b.max.y + 4.5));
          }
        } catch (_e) {}
      }
      _fxBounds = { minX, maxX, spanX: maxX - minX, minZ, maxZ, spanZ: maxZ - minZ, maxY };
      _fxBoundsAt = nowMs;
      return _fxBounds;
    }
    if (!_isStudio && _fxParent) {
      _fxParent.add(wxGroup);
      const b0 = getFxBounds();
      rainArr = new Float32Array(rainCnt * 6);
      rainSeeds = [];
      for (let i = 0; i < rainCnt; i++) {
        rainSeeds.push({ x: b0.minX + Math.random() * b0.spanX, y: 0.2 + Math.random() * b0.maxY, z: b0.minZ + Math.random() * b0.spanZ, len: 0.36 + Math.random() * 0.42, spd: 12.0 + Math.random() * 5.5 });
      }
      const rGeo = new TT.BufferGeometry();
      rGeo.setAttribute('position', new TT.BufferAttribute(rainArr, 3));
      rainMat = new TT.LineBasicMaterial({ color: 0xd8eefc, transparent: true, opacity: 0.0, depthWrite: false });
      rainLines = new TT.LineSegments(rGeo, rainMat);
      rainLines.frustumCulled = false;
      wxGroup.add(rainLines);

      snowArr = new Float32Array(snowCnt * 3);
      snowSeeds = [];
      for (let i = 0; i < snowCnt; i++) {
        const x = b0.minX + Math.random() * b0.spanX, y = 0.2 + Math.random() * b0.maxY, z = b0.minZ + Math.random() * b0.spanZ;
        snowSeeds.push({ x, y, z, ph: Math.random() * Math.PI * 2, spd: 1.1 + Math.random() * 1.4 });
        snowArr[i * 3] = x; snowArr[i * 3 + 1] = y; snowArr[i * 3 + 2] = z;
      }
      const sGeo = new TT.BufferGeometry();
      sGeo.setAttribute('position', new TT.BufferAttribute(snowArr, 3));
      // 正交相机下 PointsMaterial.size 单位为 CSS 像素（0.15 会次像素消失），改用柔边圆雪花纹理 + size: 6.0px
      let snowTex = null;
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const sc = document.createElement('canvas'); sc.width = 32; sc.height = 32;
        const sctx = sc.getContext && sc.getContext('2d');
        if (sctx && typeof sctx.createRadialGradient === 'function') {
          const grd = sctx.createRadialGradient(16, 16, 0.5, 16, 16, 15);
          grd.addColorStop(0.0, 'rgba(255,255,255,0.92)');
          grd.addColorStop(0.38, 'rgba(232,244,255,0.58)');
          grd.addColorStop(1.0, 'rgba(220,236,255,0.0)');
          sctx.fillStyle = grd; sctx.fillRect(0, 0, 32, 32);
          snowTex = new TT.CanvasTexture(sc);
        }
      }
      snowMat = new TT.PointsMaterial({ color: 0xf2f8ff, map: snowTex, size: 4.4, sizeAttenuation: false, transparent: true, opacity: 0.0, alphaTest: 0.03, depthWrite: false });
      snowPoints = new TT.Points(sGeo, snowMat);
      snowPoints.frustumCulled = false;
      snowPoints.renderOrder = 10;
      wxGroup.add(snowPoints);

      const shp = new TT.Shape();
      shp.moveTo(0, -0.05); shp.bezierCurveTo(0.04, -0.03, 0.045, 0.02, 0, 0.06); shp.bezierCurveTo(-0.045, 0.02, -0.04, -0.03, 0, -0.05);
      const lGeo = new TT.ShapeGeometry(shp, 6);
      leafFxMat = new TT.MeshBasicMaterial({ color: 0x9c7a45, side: TT.DoubleSide, transparent: true, opacity: 0.0 });
      for (let i = 0; i < leafCnt; i++) {
        const m = new TT.Mesh(lGeo, leafFxMat);
        m.userData = { x: b0.minX + Math.random() * b0.spanX, y: 0.5 + Math.random() * 11, z: b0.minZ + Math.random() * b0.spanZ, ph: Math.random() * 6.28, spd: 2.2 + Math.random() * 2.4 };
        m.visible = false;
        wxGroup.add(m);
        leafFxList.push(m);
      }
    }

    function _showToast(msg, ms) {
      if (window.InteractionSystem && typeof window.InteractionSystem.showToast === 'function') {
        try { window.InteractionSystem.showToast(msg, ms); } catch (_e) {}
      }
    }
    function setWeather(w) {
      const all = targets();
      mode = all[w] ? w : 'clear';
      WorldState._weatherMode = mode;
      WorldState._forcedMode = null;
      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('#weatherButtons .hud-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset && b.dataset.weather === mode);
        });
      }
      const msgs = {
        clear: '天空放晴了，微风轻拂过ひかり坂街角。',
        rain: '街区下起了绵密细雨，路面湿滑，水洼荡开层层涟漪。',
        storm: '⛈️ 雷暴雨袭来！小动物们纷纷躲避，狂雨与闪电在残破电线间游走……',
        windy: '🌬️ 台风前夕强风呼啸！落叶与旧报纸漫天翻飞，街上轻物被阵风吹动。',
        snow: '❄️ 初冬微雪悄然飘落，街区陷入静谧。',
        snowAfter: '⛄ 雪后初霁，暖阳洒在静谧的雪色街角。',
      };
      _showToast(msgs[mode] || '', 3200);
      return mode;
    }
    function tick(dt, t) {
      const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      const time = t || 0;
      const all = targets();
      const wt = all[mode] || all.clear;
      const k = Math.min(1, cdt * 3.0);
      WorldState.rainLevel = WorldState.rainLevel + ((wt.rain != null ? wt.rain : 0) - WorldState.rainLevel) * k;
      WorldState.stormIntensity = WorldState.stormIntensity + ((wt.storm != null ? wt.storm : 0) - WorldState.stormIntensity) * k;
      WorldState.windStrength = WorldState.windStrength + ((wt.wind != null ? wt.wind : 0.14) - WorldState.windStrength) * k;
      WorldState.snowLevel = WorldState.snowLevel + ((wt.snow != null ? wt.snow : 0) - WorldState.snowLevel) * k;
      // Gradual physical wetting (~6-9s rain soak, slow dry-out) so puddles grow & recede organically
      const wetGoal = (wt.wet != null ? wt.wet : 0);
      const wetRate = wetGoal > WorldState.wetness ? 0.18 : 0.14;
      WorldState.wetness = WorldState.wetness + (wetGoal - WorldState.wetness) * Math.min(1, cdt * wetRate);
      const sgGoal = (wt.snowGround != null ? wt.snowGround : 0);
      WorldState.snowDepth = WorldState.snowDepth + (sgGoal - WorldState.snowDepth) * Math.min(1, cdt * 0.9);
      WorldState.puddleDepth = Math.max(0, Math.min(1, WorldState.rainLevel * 0.8 + WorldState.wetness * 0.35 - 0.05));
      WorldState.iceThickness = Math.max(0, Math.min(1, (WorldState.snowDepth * 0.6 + (WorldState.ambientTemp < 0 ? 0.4 : 0)) * 0.8));
      WorldState.stormFlash = Math.max(0, (WorldState.stormFlash || 0) - cdt * 3.2);
      // 动态随机风向：每 12–20 秒缓慢转向 40°–90°，并同步写入全局 uWindDir 驱动植被、雨丝、雪花、落叶
      windShiftTimer -= cdt;
      if (windShiftTimer <= 0) {
        const deltaAng = (Math.random() < 0.5 ? 1 : -1) * (0.70 + Math.random() * 0.87);
        targetWindAngle = windAngle + deltaAng;
        windShiftTimer = 18.0 + Math.random() * 14.0;
      }
      const angDiff = Math.atan2(Math.sin(targetWindAngle - windAngle), Math.cos(targetWindAngle - windAngle));
      windAngle += angDiff * Math.min(1, cdt * 0.16);
      const wxDirX = Math.cos(windAngle);
      const wxDirZ = Math.sin(windAngle);
      WorldState.windAngle = windAngle;
      WorldState.windDir = { x: wxDirX, y: wxDirZ };
      if (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uWindDir && globalWeatherUniforms.uWindDir.value) {
        globalWeatherUniforms.uWindDir.value.set(wxDirX, wxDirZ);
      }
      if (window.HKWeatherUniforms && window.HKWeatherUniforms.uWindDir && window.HKWeatherUniforms.uWindDir.value) {
        window.HKWeatherUniforms.uWindDir.value.set(wxDirX, wxDirZ);
      }
      if (window.HKWeatherUniforms && window.HKWeatherUniforms.uStormIntensity) {
        window.HKWeatherUniforms.uStormIntensity.value = WorldState.stormIntensity;
      }
      if (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uStormIntensity) {
        globalWeatherUniforms.uStormIntensity.value = WorldState.stormIntensity;
      }
      if (mode === 'storm' && Math.random() < cdt * 0.10) {
        WorldState.stormFlash = 0.65;
        AudioEngine.thunder(true);
      }
      // 柔和低通粉红噪声细雨环境音（随 rainLevel 平滑淡入淡出）
      if (!_isStudio && typeof AudioEngine.setRainAmbience === 'function') {
        AudioEngine.setRainAmbience(WorldState.rainLevel);
      }
      if (!_isStudio && rainLines && rainMat) {
        const b = getFxBounds();
        const wind = WorldState.windStrength;
        const rl = WorldState.rainLevel;
        const isStorm = mode === 'storm';
        const _useModernRain = !!(window.HKWeatherFX && typeof window.HKWeatherFX.isActive === 'function' && window.HKWeatherFX.isActive());
        if (_useModernRain) {
          rainLines.visible = false;
          window.HKWeatherFX.tick(cdt, time, {
            rainLevel: rl,
            stormIntensity: WorldState.stormIntensity,
            windStrength: wind,
            windDirX: wxDirX,
            windDirZ: wxDirZ,
            mode,
            stormFlash: WorldState.stormFlash || 0,
          });
        } else {
          rainMat.color.setHex(isStorm ? 0xc2daf0 : 0xd8eefc);
          rainMat.opacity = isStorm ? Math.min(0.50, rl * 0.34) : Math.min(0.38, rl * 0.38);
          rainLines.visible = rl > 0.02;
          if (rainLines.visible) {
            const activeRain = Math.max(36, Math.min(rainCnt, Math.round(rainCnt * Math.min(1, rl / 0.85))));
            rainLines.geometry.setDrawRange(0, activeRain * 2);
            const slantMag = 0.60 + wind * (isStorm ? 3.2 : 1.8);
            const slantX = wxDirX * slantMag;
            const slantZ = wxDirZ * slantMag;
            const lenScale = isStorm ? 1.32 : 1.0;
            for (let i = 0; i < activeRain; i++) {
              const s = rainSeeds[i];
              s.y -= s.spd * cdt * (0.76 + rl * 0.34);
              s.x += slantX * cdt;
              s.z += slantZ * cdt;
              if (s.y < 0.05 || s.x > b.maxX || s.x < b.minX || s.z < b.minZ || s.z > b.maxZ) {
                s.y = b.maxY - Math.random() * 2.5;
                s.x = b.minX + Math.random() * b.spanX;
                s.z = b.minZ + Math.random() * b.spanZ;
              }
              const idx = i * 6;
              const l = s.len * lenScale;
              rainArr[idx] = s.x; rainArr[idx + 1] = s.y; rainArr[idx + 2] = s.z;
              rainArr[idx + 3] = s.x - slantX * 0.034 * lenScale; rainArr[idx + 4] = s.y + l; rainArr[idx + 5] = s.z - slantZ * 0.034 * lenScale;
            }
            rainLines.geometry.attributes.position.needsUpdate = true;
          }
        }
        if (snowPoints && snowMat) {
          const nMixSnow = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) ? (window.HKWeatherUniforms.uNightMix.value || 0) : 0;
          snowMat.opacity = WorldState.snowLevel * (0.76 - nMixSnow * 0.40);
          if (snowMat.color && typeof snowMat.color.setRGB === 'function') {
            snowMat.color.setRGB(0.95 - nMixSnow * 0.38, 0.97 - nMixSnow * 0.30, 1.0 - nMixSnow * 0.20);
          }
          snowPoints.visible = WorldState.snowLevel > 0.02;
          if (snowPoints.visible) {
            const snowDrift = Math.max(0.22, wind) * 1.35;
            for (let i = 0; i < snowCnt; i++) {
              const s = snowSeeds[i];
              s.y -= s.spd * cdt;
              s.x += (Math.sin(time * 1.4 + s.ph) * 0.36 + wxDirX * snowDrift) * cdt;
              s.z += (Math.cos(time * 1.1 + s.ph) * 0.36 + wxDirZ * snowDrift) * cdt;
              if (s.y < 0.05 || s.x > b.maxX || s.x < b.minX || s.z > b.maxZ || s.z < b.minZ) {
                s.y = b.maxY - Math.random() * 1.5;
                s.x = b.minX + Math.random() * b.spanX;
                s.z = b.minZ + Math.random() * b.spanZ;
              }
              snowArr[i * 3] = s.x; snowArr[i * 3 + 1] = s.y; snowArr[i * 3 + 2] = s.z;
            }
            snowPoints.geometry.attributes.position.needsUpdate = true;
          }
        }
        if (leafFxMat) {
          const windK = Math.max(0, (WorldState.windStrength - 0.55) / 0.45);
          leafFxMat.opacity = windK * 0.85;
          for (let i = 0; i < leafCnt; i++) {
            const m = leafFxList[i];
            m.visible = windK > 0.04;
            if (!m.visible) continue;
            const d = m.userData;
            const lSpd = d.spd * (0.7 + WorldState.windStrength * 1.4);
            d.x += (wxDirX * lSpd - wxDirZ * Math.cos(time * 2.4 + d.ph) * 0.45) * cdt;
            d.y += Math.sin(time * 3.8 + d.ph) * 0.55 * cdt - 0.32 * cdt;
            d.z += (wxDirZ * lSpd + wxDirX * Math.cos(time * 2.4 + d.ph) * 0.45) * cdt;
            if (d.x > b.maxX || d.x < b.minX || d.z > b.maxZ || d.z < b.minZ || d.y < 0.05) {
              // 从逆风边重新进入场景
              d.x = b.minX + Math.random() * b.spanX;
              d.z = b.minZ + Math.random() * b.spanZ;
              if (Math.abs(wxDirX) > Math.abs(wxDirZ)) d.x = wxDirX > 0 ? b.minX : b.maxX;
              else d.z = wxDirZ > 0 ? b.minZ : b.maxZ;
              d.y = 1.0 + Math.random() * 5.5;
            }
            m.position.set(d.x, d.y, d.z);
            m.rotation.set(time * 4.2 + d.ph, time * 3.1 + d.ph, time * 2.5);
          }
        }
      }
    }
    return {
      get mode() { return mode; },
      get current() { return mode; },
      get rainLevel() { return Math.min(1, WorldState.rainLevel || 0); },
      setWeather,
      tick,
    };
  })();
  window.WeatherSystem = WeatherSystem;
  // Upgrade legacy setWeather hook used by zone scripts if they invoke global setWeather().
  if (typeof window.setWeather !== 'function') window.setWeather = WeatherSystem.setWeather;

  // ---------------------------------------------------------------------------
  // 6. NarrativeCodex — lightweight static unlock registry
  // ---------------------------------------------------------------------------
  const NarrativeCodex = (() => {
    const unlocked = new Set();
    return {
      unlocked,
      unlock(id) {
        if (!id) return false;
        const isNew = !unlocked.has(id);
        unlocked.add(id);
        return isNew;
      },
      isUnlocked(id) { return unlocked.has(id); },
      get count() { return unlocked.size; },
    };
  })();
  window.NarrativeCodex = NarrativeCodex;

  // ---------------------------------------------------------------------------
  // 7. AssetRegistry — minimal registry surface used by zones (static mode)
  // ---------------------------------------------------------------------------
  const _dynParent = _fxParent || (typeof world !== 'undefined' ? world : null);
  const dynProps = (window.dynProps && window.dynProps.isObject3D)
    ? window.dynProps
    : ((typeof moving === 'function' && _dynParent) ? moving(_dynParent, 0, 0, 0) : new TT.Group());
  if (!window.dynProps) window.dynProps = dynProps;

  const AssetRegistry = {
    waterZones: [],
    solids: [],
    foliageZones: [],
    pickups: [],
    spawnBook(x, y, z, mat) {
      const g = new TT.Group();
      g.position.set(x || 0, y || 0, z || 0);
      const m = (mat && mat.isMaterial) ? mat : ((typeof M !== 'undefined' && M.red) ? M.red : new TT.MeshToonMaterial({ color: 0x9c553f }));
      const pages = new TT.Mesh(new TT.BoxGeometry(0.20, 0.044, 0.145), new TT.MeshToonMaterial({ color: 0xddd3b8 }));
      const cover = new TT.Mesh(new TT.BoxGeometry(0.22, 0.050, 0.160), m);
      pages.position.y = 0.003;
      g.add(cover, pages);
      g.userData.noMerge = true;
      if (dynProps) dynProps.add(g);
      return g;
    },
  };
  window.AssetRegistry = AssetRegistry;

  // ---------------------------------------------------------------------------
  // 8. Shared module facade (clean static overview kernel)
  // ---------------------------------------------------------------------------
  const LegacyWildlifeSystem = {
    sparrows: [],
    flockRoot: null,
    gingerCat: null,
    stunSparrows() {},
  };
  window.__hkWorldRuntime = Object.assign(window.__hkWorldRuntime || {}, {
    camera: (typeof camera !== 'undefined') ? camera : null,
    controls: (typeof controls !== 'undefined') ? controls : null,
    dynProps,
    scene: (typeof scene !== 'undefined') ? scene : null,
  });
  window.Hikarizaka = Object.assign(window.Hikarizaka || {}, {
    TimeSystem, AudioEngine, VFXSystem, AssetRegistry, WorldState,
    NarrativeCodex, WeatherSystem, WildlifeSystem: LegacyWildlifeSystem,
  });
  // 同步挂载到 window 顶层单例，确保所有区块交互脚本与 wildlife 适配层共享同一引用
  window.AudioEngine = AudioEngine;
  window.WildlifeSystem = LegacyWildlifeSystem;
})();
