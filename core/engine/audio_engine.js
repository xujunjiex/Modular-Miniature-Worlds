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
    function unlockAudio() {
      unlocked = true;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) ctx = new C();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    if (typeof window !== 'undefined') {
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
        window.addEventListener(ev, unlockAudio, { once: true, passive: true });
      }
    }
    function ac() {
      if (!unlocked) return null;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) ctx = new C();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return (ctx && ctx.state === 'running') ? ctx : null;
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
        setSpatial(null);
        noise(1.65, muffled ? 95 : 175, 0.7, muffled ? 0.14 : 0.24, 0);
        tone(muffled ? 42 : 58, 1.25, 'sawtooth', muffled ? 0.06 : 0.11, 0.04, 28);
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
    rainLevel: 0, wetness: 0, windStrength: 0.15, snowLevel: 0, stormFlash: 0,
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
    const nodes = { dawn: 5.5, day: 13.5, dusk: 17.5, night: 22.0 };
    const _tmpSunDir = new TT.Vector3(0.42, 0.82, 0.38);
    const _cA = new TT.Color(), _cB = new TT.Color();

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
      if (!_isStudio) {
        _applyBodyMood(h);
        const period = getPeriod(h);
        const dir = window.HKRuntime && window.HKRuntime.envDirector;
        const presets = dir && dir.PRESETS ? dir.PRESETS : null;
        const defaultP = {
          day: { nightK: 0, sunsetK: 0, sunIntensity: 2.30, sunColor: 0xffe8b6, skyIntensity: 1.55, exposure: 1.04, fogColor: 0xcde2ec, fogDensity: 0.0045 },
          dusk: { nightK: 0.45, sunsetK: 1, sunIntensity: 1.55, sunColor: 0xffa86a, skyIntensity: 1.05, exposure: 1.0, fogColor: 0xe6a882, fogDensity: 0.0068 },
          night: { nightK: 1, sunsetK: 0, sunIntensity: 0.36, sunColor: 0x8fb5e8, skyIntensity: 0.58, exposure: 0.96, fogColor: 0x162235, fogDensity: 0.0095 },
        };
        const key = period === 'night' ? 'night' : (period === 'dusk' ? 'dusk' : 'day');
        const p = (presets && presets[key]) || defaultP[key];
        // Smooth sun arc across the sky (east +X rise -> high south -> west -X set).
        const isSunUp = (h >= 5.0 && h <= 19.0);
        if (isSunUp) {
          const dayU = Math.max(0, Math.min(1, (h - 5.0) / 14.0));
          const az = dayU * Math.PI;
          const elev = Math.sin(az);
          _tmpSunDir.set(Math.cos(az) * 0.82, 0.32 + elev * 0.62, 0.22 + elev * 0.28).normalize();
        } else {
          const nightH = h > 19.0 ? (h - 19.0) : (h + 5.0);
          const moonU = Math.max(0, Math.min(1, nightH / 10.0));
          const maz = moonU * Math.PI;
          const elev = Math.sin(maz);
          _tmpSunDir.set(Math.cos(maz) * 0.62, 0.36 + elev * 0.52, -0.22 + elev * 0.22).normalize();
        }
        if (typeof sun !== 'undefined' && sun) {
          try {
            _cA.setHex(p.sunColor);
            sun.color.copy(_cA);
            sun.intensity = p.sunIntensity;
            sun.position.set(_tmpSunDir.x * 30, Math.max(6, _tmpSunDir.y * 36), _tmpSunDir.z * 30);
          } catch (_e) {}
        }
        if (typeof sky !== 'undefined' && sky) {
          try {
            if (key === 'night') { sky.color.setHex(0x224058); sky.groundColor.setHex(0x112029); }
            else if (key === 'dusk') { sky.color.setHex(0xffcfa6); sky.groundColor.setHex(0x6e5f7c); }
            else { sky.color.setHex(0xeffdff); sky.groundColor.setHex(0x89aba3); }
            sky.intensity = p.skyIntensity;
          } catch (_e) {}
        }
        if (typeof bounce !== 'undefined' && bounce) {
          try {
            bounce.color.setHex(key === 'night' ? 0x32586e : (key === 'dusk' ? 0x9a89b8 : 0xbceaf4));
            bounce.intensity = key === 'night' ? 0.42 : (key === 'dusk' ? 0.60 : 0.55);
          } catch (_e) {}
        }
        if (typeof renderer !== 'undefined' && renderer) {
          try { renderer.toneMappingExposure = p.exposure; } catch (_e) {}
        }
        if (typeof globalSunDir !== 'undefined' && globalSunDir && globalSunDir.value) {
          try { globalSunDir.value.copy(_tmpSunDir); } catch (_e) {}
        }
        if (typeof globalSunCol !== 'undefined' && globalSunCol && globalSunCol.value) {
          try { _cA.setHex(p.sunColor); globalSunCol.value.copy(_cA); } catch (_e) {}
        }
        if (typeof globalSkyRefl !== 'undefined' && globalSkyRefl && globalSkyRefl.value) {
          try { _cB.setHex(p.fogColor); globalSkyRefl.value.copy(_cB); } catch (_e) {}
        }
        if (typeof globalNightK !== 'undefined' && globalNightK) globalNightK.value = p.nightK;
        if (typeof globalSunsetK !== 'undefined' && globalSunsetK) globalSunsetK.value = p.sunsetK;
        if (typeof scene !== 'undefined' && scene && scene.fog) {
          try {
            scene.fog.color.setHex(p.fogColor);
            if ('density' in scene.fog) scene.fog.density = p.fogDensity;
          } catch (_e) {}
        }
        if (typeof window !== 'undefined' && typeof window.__getSceneHour !== 'function') {
          window.__getSceneHour = getHour;
        }
        if (window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.publishFrame === 'function') {
          window.HKRuntime.envDirector.publishFrame({
            time: h * 60,
            nightK: p.nightK, sunsetK: p.sunsetK,
            sunDir: { x: _tmpSunDir.x, y: _tmpSunDir.y, z: _tmpSunDir.z },
            sunCol: p.sunColor, skyRefl: p.fogColor,
            season: WorldState.season || 'summer',
            waterLevel: WorldState.waterLevel,
          });
        }
      }
      _updateHud(h);
    }

    function _updateHud(h) {
      if (typeof document === 'undefined') return;
      const readout = document.getElementById('clockReadout');
      if (readout) {
        const period = getPeriod(h);
        const icon = period === 'night' ? '🌙 深夜' : (period === 'dusk' ? '🌇 黄昏' : (period === 'dawn' ? '🌅 黎明' : '☀️ 白昼'));
        readout.textContent = `Day ${getDay()} · ${formatClock(h)} ${icon}`;
      }
      const meters = document.getElementById('envMeters');
      if (meters) {
        meters.textContent = `💧${Math.round((WorldState.rainLevel || 0) * 100)}% ❄${Math.round((WorldState.snowDepth || 0) * 100)}% 🧊${Math.round((WorldState.iceThickness || 0) * 100)}%`;
      }
      const tape = document.getElementById('timeTape');
      if (tape) {
        const ptr = tape.querySelector('.time-tape-pointer');
        if (ptr) ptr.style.left = `${(h / 24) * 100}%`;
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
      if (fastFwdRemaining > 0) {
        const rate = Math.max(2.4, fastFwdRemaining * 1.15);
        const step = Math.min(fastFwdRemaining, rate * cdt);
        fastFwdRemaining -= step;
        advanceForward(step);
      } else if (timeScale > 0) {
        advanceForward((cdt / 60.0) * timeScale);
      }
      applyContinuousLighting(getHour());
    }
    // Initial application is deferred until the render loop starts so all zones
    // and bodies are ready; apply once here for immediate first-frame look.
    applyContinuousLighting(getHour());
    return {
      get day() { return getDay(); },
      get hour() { return getHour(); },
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
      return (d && d.WEATHER_TARGETS) || {
        clear: { rain: 0, wind: 0.15, snow: 0, snowGround: 0, wet: 0 },
        rain: { rain: 1, wind: 0.35, snow: 0, snowGround: 0, wet: 0.85 },
        storm: { rain: 1.5, wind: 0.78, snow: 0, snowGround: 0, wet: 1 },
        snow: { rain: 0, wind: 0.22, snow: 1, snowGround: 0.82, wet: 0.15 },
        sunshower: { rain: 0.48, wind: 0.26, snow: 0, snowGround: 0, wet: 0.45 },
        windy: { rain: 0, wind: 1, snow: 0, snowGround: 0, wet: 0 },
        snowAfter: { rain: 0, wind: 0.14, snow: 0, snowGround: 1, wet: 0.2 },
      };
    };
    // Lightweight world weather particle layer (skip in studio: studio owns its stage FX).
    const wxGroup = new TT.Group();
    wxGroup.name = 'world_weather_fx';
    let rainLines = null, rainArr = null, rainSeeds = null, rainMat = null;
    let snowPoints = null, snowArr = null, snowSeeds = null, snowMat = null;
    let leafFxMat = null, leafFxList = [];
    const rainCnt = 280, snowCnt = 220, leafCnt = 18;
    if (!_isStudio && _fxParent) {
      _fxParent.add(wxGroup);
      rainArr = new Float32Array(rainCnt * 6);
      rainSeeds = [];
      for (let i = 0; i < rainCnt; i++) {
        rainSeeds.push({ x: -18 + Math.random() * 52, y: 0.2 + Math.random() * 22, z: -33 + Math.random() * 63, len: 0.5 + Math.random() * 0.45, spd: 13 + Math.random() * 5 });
      }
      const rGeo = new TT.BufferGeometry();
      rGeo.setAttribute('position', new TT.BufferAttribute(rainArr, 3));
      rainMat = new TT.LineBasicMaterial({ color: 0xdff6f8, transparent: true, opacity: 0.0, depthWrite: false });
      rainLines = new TT.LineSegments(rGeo, rainMat);
      rainLines.frustumCulled = false;
      wxGroup.add(rainLines);

      snowArr = new Float32Array(snowCnt * 3);
      snowSeeds = [];
      for (let i = 0; i < snowCnt; i++) {
        const x = -18 + Math.random() * 52, y = 0.2 + Math.random() * 22, z = -33 + Math.random() * 63;
        snowSeeds.push({ x, y, z, ph: Math.random() * Math.PI * 2, spd: 1.1 + Math.random() * 1.4 });
        snowArr[i * 3] = x; snowArr[i * 3 + 1] = y; snowArr[i * 3 + 2] = z;
      }
      const sGeo = new TT.BufferGeometry();
      sGeo.setAttribute('position', new TT.BufferAttribute(snowArr, 3));
      snowMat = new TT.PointsMaterial({ color: 0xf4fbff, size: 0.15, transparent: true, opacity: 0.0, depthWrite: false });
      snowPoints = new TT.Points(sGeo, snowMat);
      snowPoints.frustumCulled = false;
      wxGroup.add(snowPoints);

      const shp = new TT.Shape();
      shp.moveTo(0, -0.05); shp.bezierCurveTo(0.04, -0.03, 0.045, 0.02, 0, 0.06); shp.bezierCurveTo(-0.045, 0.02, -0.04, -0.03, 0, -0.05);
      const lGeo = new TT.ShapeGeometry(shp, 6);
      leafFxMat = new TT.MeshBasicMaterial({ color: 0x9c7a45, side: TT.DoubleSide, transparent: true, opacity: 0.0 });
      for (let i = 0; i < leafCnt; i++) {
        const m = new TT.Mesh(lGeo, leafFxMat);
        m.userData = { x: -18 + Math.random() * 52, y: 0.5 + Math.random() * 12, z: -30 + Math.random() * 56, ph: Math.random() * 6.28, spd: 2.2 + Math.random() * 2.4 };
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
        sunshower: '淡雾与太阳雨一同漫过街区，远空浮现出一道淡雅彩虹。',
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
      WorldState.windStrength = WorldState.windStrength + ((wt.wind != null ? wt.wind : 0.15) - WorldState.windStrength) * k;
      WorldState.snowLevel = WorldState.snowLevel + ((wt.snow != null ? wt.snow : 0) - WorldState.snowLevel) * k;
      WorldState.wetness = WorldState.wetness + ((wt.wet != null ? wt.wet : 0) - WorldState.wetness) * Math.min(1, cdt * 1.4);
      const sgGoal = (wt.snowGround != null ? wt.snowGround : 0);
      WorldState.snowDepth = WorldState.snowDepth + (sgGoal - WorldState.snowDepth) * Math.min(1, cdt * 0.9);
      WorldState.puddleDepth = Math.max(0, Math.min(1, WorldState.rainLevel * 0.8 + WorldState.wetness * 0.35 - 0.05));
      WorldState.iceThickness = Math.max(0, Math.min(1, (WorldState.snowDepth * 0.6 + (WorldState.ambientTemp < 0 ? 0.4 : 0)) * 0.8));
      WorldState.stormFlash = Math.max(0, (WorldState.stormFlash || 0) - cdt * 5.2);
      if (mode === 'storm' && Math.random() < cdt * 0.22) {
        WorldState.stormFlash = 1.0;
        if (Math.random() < 0.45) AudioEngine.thunder(false);
      }
      if (!_isStudio && rainLines && rainMat) {
        const wind = WorldState.windStrength;
        rainMat.opacity = Math.min(0.55, WorldState.rainLevel * 0.40);
        rainLines.visible = WorldState.rainLevel > 0.02;
        if (rainLines.visible) {
          const slantX = 0.65 + wind * 2.4;
          for (let i = 0; i < rainCnt; i++) {
            const s = rainSeeds[i];
            s.y -= s.spd * cdt * (0.85 + WorldState.rainLevel * 0.25);
            s.x += slantX * cdt;
            if (s.y < 0.05 || s.x > 34.5) { s.y = 19 + Math.random() * 4; s.x = -18 + Math.random() * 10; s.z = -33 + Math.random() * 63; }
            const idx = i * 6;
            rainArr[idx] = s.x; rainArr[idx + 1] = s.y; rainArr[idx + 2] = s.z;
            rainArr[idx + 3] = s.x - slantX * 0.032; rainArr[idx + 4] = s.y + s.len; rainArr[idx + 5] = s.z;
          }
          rainLines.geometry.attributes.position.needsUpdate = true;
        }
        if (snowPoints && snowMat) {
          snowMat.opacity = WorldState.snowLevel * 0.90;
          snowPoints.visible = WorldState.snowLevel > 0.02;
          if (snowPoints.visible) {
            for (let i = 0; i < snowCnt; i++) {
              const s = snowSeeds[i];
              s.y -= s.spd * cdt;
              s.x += (Math.sin(time * 1.4 + s.ph) * 0.45 + wind * 0.9) * cdt;
              s.z += Math.cos(time * 1.1 + s.ph) * 0.25 * cdt;
              if (s.y < 0.05) { s.y = 22; s.x = -18 + Math.random() * 52; s.z = -33 + Math.random() * 63; }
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
            d.x += d.spd * (0.7 + WorldState.windStrength * 1.4) * cdt;
            d.y += Math.sin(time * 3.8 + d.ph) * 0.55 * cdt - 0.32 * cdt;
            d.z += Math.cos(time * 2.4 + d.ph) * 0.45 * cdt;
            if (d.x > 34.5 || d.y < 0.05) { d.x = -18; d.y = 0.8 + Math.random() * 5; d.z = -28 + Math.random() * 52; }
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
})();
