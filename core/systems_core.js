// ----------------------------------------------------------------------------
// 7. 三时段光影切换（白昼晴光 / 黄昏夕照 / 纯自然生物微光夏夜）+ 7 组丝滑镜头书签
// ----------------------------------------------------------------------------
const moods = {
  day: {
    sunColor: new T.Color(0xffe8b6), sunInt: 2.30, sunPos: V(-2.5, 29, 22.0),
    skyTop: new T.Color(0xeffdff), skyBot: new T.Color(0x89aba3), skyInt: 1.55,
    bounceColor: new T.Color(0xbceaf4), bounceInt: 0.55,
    roomInt: 5.5, cafeInt: 0.0, trainInt: 0.0, subInt1: 0.0, subInt2: 0.0,
    caveInt: 1.4, baseInt: 0.7, subCarInt: 0.5,
    bioFireflyInt: 0.0, bioSubInt: 0.0,
    mushCol: new T.Color(0x72b8a8), firefly: 0.0, exposure: 1.04,
  },
  dusk: {
    sunColor: new T.Color(0xff9a52), sunInt: 2.45, sunPos: V(-18.0, 12.5, 16.0),
    skyTop: new T.Color(0xffcfa6), skyBot: new T.Color(0x6e5f7c), skyInt: 1.25,
    bounceColor: new T.Color(0x9a89b8), bounceInt: 0.60,
    roomInt: 2.5, cafeInt: 0.0, trainInt: 0.0, subInt1: 0.0, subInt2: 0.0,
    caveInt: 2.8, baseInt: 1.6, subCarInt: 1.2,
    bioFireflyInt: 1.6, bioSubInt: 1.4,
    mushCol: new T.Color(0x82f0dc), firefly: 0.35, exposure: 1.00,
  },
  night: {
    // 零人类灯光！仅清冷银蓝月光 + 萤火虫群与荧光蘑菇/水生生物微光！
    sunColor: new T.Color(0x6d99cc), sunInt: 0.36, sunPos: V(12.0, 24.0, -14.0),
    skyTop: new T.Color(0x224058), skyBot: new T.Color(0x112029), skyInt: 0.85,
    bounceColor: new T.Color(0x32586e), bounceInt: 0.42,
    roomInt: 0.0, cafeInt: 0.0, trainInt: 0.0, subInt1: 0.0, subInt2: 0.0,
    caveInt: 5.8, baseInt: 3.6, subCarInt: 2.8,
    bioFireflyInt: 4.8, bioSubInt: 4.2,
    mushCol: new T.Color(0x98ffec), firefly: 1.0, exposure: 0.96,
  },
};
let activeMood = moods.day;
let moodTarget = moods.day;
let moodBlend = 1.0;

function setMood(name) {
  moodTarget = moods[name];
  moodBlend = 0;
  document.body.classList.remove('mood-dusk', 'mood-night');
  if (name === 'dusk') document.body.classList.add('mood-dusk');
  if (name === 'night') document.body.classList.add('mood-night');
  document.querySelectorAll('#moodButtons .hud-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mood === name);
  });
  dirty = true;
}
document.querySelectorAll('#moodButtons .hud-btn').forEach(btn => {
  btn.addEventListener('click', () => setMood(btn.dataset.mood));
});

const camPresets = {
  front:        { pos: V(0.4, 21.0, 56.5),  target: V(0.2, 2.0, 5.2),   zoom: 0.84 },
  iso:          { pos: V(31.5, 31.5, 48.5), target: V(0.2, 2.0, 5.2),   zoom: 0.84 },
  westHill:     { pos: V(1.8, 18.8, 29.0),  target: V(-12.8, 2.0, 4.2), zoom: 1.25 },
  northRiver:   { pos: V(9.5, 29.5, -66.0), target: V(0.5, 0.8, -16.5), zoom: 0.76 },
  eastBuilding: { pos: V(10.8, 8.6, 22.0),  target: V(10.6, 3.3, -3.0), zoom: 1.95 },
  train:        { pos: V(29.5, 13.5, 24.5), target: V(16.9, 4.2, 6.8),  zoom: 1.55 },
  southPark:    { pos: V(2.2, 11.2, 34.0),  target: V(1.8, 0.9, 12.6),  zoom: 1.65 },
  subway:       { pos: V(8.2, 0.6, 38.5),   target: V(7.6, -2.5, 13.2), zoom: 2.05 },
  underworld:   { pos: V(11.4, -1.7, -21.8),  target: V(11.3, -2.5, -5.5), zoom: 2.55 },
  pierRuins:    { pos: V(6.4, 8.2, 21.8),     target: V(16.0, 1.0, 12.4),  zoom: 2.30 },
  derailedCar3: { pos: V(34.2, 10.2, -28.8),  target: V(24.4, -0.4, -18.1), zoom: 2.35 },
  schoolCampus: { pos: V(44.5, 16.5, 22.5),   target: V(26.8, 1.8, 9.5),   zoom: 1.55 },
};
let camTween = null;
function flyTo(key) {
  const p = camPresets[key];
  if (!p) return;
  camTween = {
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    startZoom: camera.zoom,
    endPos: p.pos.clone(),
    endTarget: p.target.clone(),
    endZoom: p.zoom,
    t: 0,
  };
  document.querySelectorAll('#camButtons .hud-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.cam === key);
  });
  dirty = true;
}
document.querySelectorAll('#camButtons .hud-btn').forEach(btn => {
  btn.addEventListener('click', () => flyTo(btn.dataset.cam));
});

let curBioFF = 0.0, curBioSub = 0.0, curCave = 1.4, curBase = 0.7, curSubCar = 0.5;
animators.push((t) => {
  if (moodBlend < 1) {
    moodBlend = Math.min(1, moodBlend + 0.05);
    const k = 0.09;
    sun.color.lerp(moodTarget.sunColor, k);
    sun.intensity = mix(sun.intensity, moodTarget.sunInt, k);
    sun.position.lerp(moodTarget.sunPos, k);
    sky.color.lerp(moodTarget.skyTop, k);
    sky.groundColor.lerp(moodTarget.skyBot, k);
    sky.intensity = mix(sky.intensity, moodTarget.skyInt, k);
    bounce.color.lerp(moodTarget.bounceColor, k);
    bounce.intensity = mix(bounce.intensity, moodTarget.bounceInt, k);
    roomGlow.intensity = mix(roomGlow.intensity, moodTarget.roomInt, k);
    cafeLight.intensity = mix(cafeLight.intensity, moodTarget.cafeInt, k);
    trainGlow.intensity = mix(trainGlow.intensity, moodTarget.trainInt, k);
    subLight1.intensity = mix(subLight1.intensity, moodTarget.subInt1, k);
    subLight2.intensity = mix(subLight2.intensity, moodTarget.subInt2, k);
    curCave = mix(curCave, moodTarget.caveInt, k);
    curBase = mix(curBase, moodTarget.baseInt, k);
    curSubCar = mix(curSubCar, moodTarget.subCarInt, k);
    curBioFF = mix(curBioFF, moodTarget.bioFireflyInt, k);
    curBioSub = mix(curBioSub, moodTarget.bioSubInt, k);
    glowMushroomMat.color.lerp(moodTarget.mushCol, k);
    fireflyOpacity.value = mix(fireflyOpacity.value, moodTarget.firefly, k);
    renderer.toneMappingExposure = mix(renderer.toneMappingExposure, moodTarget.exposure, k);
    if (window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.applyMoonlightClamp === 'function') {
      const _nkTarget = moodTarget === moods.night ? 1.0 : (moodTarget === moods.dusk ? 0.45 : 0.0);
      window.HKRuntime.envDirector.applyMoonlightClamp(sun, _nkTarget);
    }
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  }
  // 萤火虫与发光生物微光自然呼吸起伏（绝无任何人类供电灯光！）
  bioLightTree.intensity  = curBioFF * (0.85 + 0.15 * Math.sin(t * 1.45));
  bioLightRoad.intensity  = curBioFF * (0.85 + 0.15 * Math.sin(t * 1.75 + 1.1));
  bioLightTrain.intensity = curBioFF * 0.75 * (0.82 + 0.18 * Math.sin(t * 1.95 + 2.3));
  bioLightPark.intensity  = curBioFF * (0.85 + 0.15 * Math.sin(t * 1.55 + 3.4));
  bioLightSubway.intensity = curBioSub * (0.88 + 0.12 * Math.sin(t * 1.25 + 0.7));
  caveLight.intensity      = curCave * (0.90 + 0.10 * Math.sin(t * 1.15));
  basementLight.intensity  = curBase * (0.88 + 0.12 * Math.sin(t * 1.35 + 1.8));
  subCarLight.intensity    = curSubCar * (0.88 + 0.12 * Math.sin(t * 1.5 + 2.6));

  if (camTween) {
    camTween.t = Math.min(1, camTween.t + 0.075);
    const ease = 1 - Math.pow(1 - camTween.t, 3);
    camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
    controls.target.lerpVectors(camTween.startTarget, camTween.endTarget, ease);
    camera.zoom = mix(camTween.startZoom, camTween.endZoom, ease);
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
    if (camTween.t >= 1) camTween = null;
  }
});

// ============================================================================
// 8. 模块化交互与 3D 物理引擎架构（高内聚低耦合，便于后续按模块拆分为独立 JS 文件）
//    目录：
//      [Module 1] AudioEngine       —— 纯离线 Web Audio 程序化声效合成器
//      [Module 2] VFXSystem         —— 水波纹、水花、飘叶与发光音符特效池
//      [Module 3] AssetRegistry     —— 全图交互/物理/水体/生灵/机关资产统一注册表
//      [Module 4] Physics3D         —— 3D 刚体冲量物理内核（8顶点盒体接触+四元数角动量+浮力+自行车侧倒）
//      [Module 5] InteractionSystem —— 机关、拾取抛掷、轻叙事与全图生灵生态联动
//      [Module 6] FPController      —— 第一人称角色控制器、防粘键、分材质脚步与涉水反馈
// ============================================================================

const fpCamera = new T.PerspectiveCamera(64, viewport.clientWidth / Math.max(1, viewport.clientHeight), 0.08, 120);
scene.add(fpCamera);
const heldSlot = new T.Group();
heldSlot.position.set(0.32, -0.26, -0.56);
fpCamera.add(heldSlot);
window.addEventListener('resize', () => {
  fpCamera.aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
  fpCamera.updateProjectionMatrix();
});

// ----------------------------------------------------------------------------
// [Module 1] AudioEngine —— 独立离线声效合成模块（无场景耦合）
// ----------------------------------------------------------------------------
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
  let _curAtten = 1.0, _curPan = 0.0;
  let _lastImpactTime = 0;
  function setSpatial(srcPos) {
    if (!srcPos) { _curAtten = 1.0; _curPan = 0.0; return true; }
    const inFP = (typeof fp !== 'undefined' && fp.active);
    const lp = inFP ? fpCamera.position : controls.target;
    const dist = Math.hypot(srcPos.x - lp.x, (srcPos.y - lp.y) * 0.85, srcPos.z - lp.z);
    const maxDist = inFP ? 16.5 : 32.0;
    const refDist = inFP ? 2.2 : 6.0;
    if (dist >= maxDist) { _curAtten = 0.0; return false; }
    const norm = clamp((dist - refDist) / (maxDist - refDist), 0, 1);
    _curAtten = Math.pow(1 - norm, 1.75);
    if (inFP && dist > 0.2) {
      const rightX = Math.cos(fp.yaw), rightZ = -Math.sin(fp.yaw);
      _curPan = clamp(((srcPos.x - lp.x) * rightX + (srcPos.z - lp.z) * rightZ) / dist, -0.85, 0.85);
    } else { _curPan = 0.0; }
    return _curAtten > 0.015;
  }
  function connectOut(c, node) {
    if (c.createStereoPanner && Math.abs(_curPan) > 0.02) {
      const pan = c.createStereoPanner(); pan.pan.value = _curPan;
      node.connect(pan); pan.connect(c.destination);
    } else {
      node.connect(c.destination);
    }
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
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    s.connect(flt); flt.connect(g); connectOut(c, g);
    s.start(t0);
  }
  const pentatonic = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0];
  return {
    footstep(surface = 'asphalt') {
      setSpatial(null);
      if (surface === 'water') {
        noise(0.18, 1200 + Math.random() * 500, 1.1, 0.085);
        tone(240 + Math.random() * 60, 0.09, 'sine', 0.04, 0, 110);
      } else if (surface === 'wood') {
        tone(175 + Math.random() * 30, 0.075, 'triangle', 0.055, 0, 88);
      } else if (surface === 'tile') {
        tone(340 + Math.random() * 55, 0.055, 'sine', 0.042, 0, 190);
      } else if (surface === 'ice') {
        noise(0.11, 4200 + Math.random() * 900, 3.2, 0.055);
        tone(1680 + Math.random() * 280, 0.055, 'sine', 0.032, 0, 1120);
      } else if (surface === 'snow') {
        noise(0.13, 2800 + Math.random() * 600, 1.4, 0.068);
        tone(520 + Math.random() * 80, 0.05, 'triangle', 0.028, 0, 290);
      } else if (surface === 'grass') {
        noise(0.14, 1900 + Math.random() * 500, 1.6, 0.042);
      } else {
        tone(115 + Math.random() * 20, 0.06, 'sine', 0.045, 0, 58);
      }
    },
    splash(strength = 1.0, pos = null) {
      if (!setSpatial(pos)) return;
      const s = clamp(strength, 0.3, 1.5);
      tone(340 * s, 0.14, 'sine', 0.08 * s, 0, 115);
      noise(0.24, 1450, 0.9, 0.09 * s, 0.02);
    },
    impact(matType = 'wood', intensity = 0.6, pos = null) {
      const now = performance.now();
      if (now - _lastImpactTime < 110) return; // 全局防连环卡顿音频节流！
      if (!setSpatial(pos)) return;
      _lastImpactTime = now;
      const g = clamp(intensity, 0.15, 1.0) * 0.11;
      if (matType === 'metal')        { tone(380 + Math.random() * 90, 0.14, 'triangle', g, 0, 190); tone(760, 0.08, 'sine', g * 0.4, 0.01); }
      else if (matType === 'can')     { tone(680 + Math.random() * 140, 0.11, 'triangle', g * 0.9, 0, 390); }
      else if (matType === 'ceramic') { tone(1120 + Math.random() * 160, 0.09, 'sine', g * 0.8, 0, 840); }
      else                            { tone(155 + Math.random() * 35, 0.11, 'triangle', g, 0, 74); }
    },
    rustle(pos = null) { if (!setSpatial(pos)) return; noise(0.22, 1850 + Math.random() * 850, 1.4, 0.065); },
    pianoNote(pos = V(-3.53, 3.2, -1.39)) {
      if (!setSpatial(pos)) return;
      const f = pentatonic[Math.floor(Math.random() * pentatonic.length)] * (0.992 + Math.random() * 0.016);
      tone(f, 1.35, 'triangle', 0.16, 0);
      tone(f * 2.004, 0.75, 'sine', 0.06, 0);
      tone(f * 0.5, 0.9, 'sine', 0.05, 0.01);
    },
    carAlarm(pos = V(-4.42, 0.6, 4.98)) {
      if (!setSpatial(pos)) return;
      [0, 0.34, 0.70, 1.12, 1.62, 2.25, 3.05].forEach((dt, idx) => {
        const drop = 1 - idx * 0.055;
        tone(560 * drop, 0.16, 'sawtooth', 0.08 * (1 - idx * 0.10), dt, 520 * drop);
        tone(740 * drop, 0.14, 'square', 0.05 * (1 - idx * 0.10), dt + 0.02);
      });
    },
    vendingClunk(dropped, pos = V(1.51, 1.0, 1.23)) {
      if (!setSpatial(pos)) return;
      tone(140, 0.10, 'square', 0.09, 0, 72);
      tone(220, 0.07, 'triangle', 0.07, 0.05, 95);
      if (dropped) {
        tone(580, 0.12, 'triangle', 0.10, 0.18, 320);
        tone(440, 0.10, 'sine', 0.08, 0.32, 260);
      }
    },
    gateBeep(pos = V(11.85, -2.8, 11.45))  { if (!setSpatial(pos)) return; tone(1960, 0.08, 'sine', 0.10, 0); tone(2520, 0.11, 'sine', 0.10, 0.075); },
    phoneBusy(pos = V(-6.15, 1.1, 8.45))   { if (!setSpatial(pos)) return; for (let i = 0; i < 3; i++) tone(400, 0.36, 'sine', 0.065, i * 0.68); },
    pickup()                               { setSpatial(null); tone(520, 0.08, 'sine', 0.08, 0, 760); },
    toss()                                 { setSpatial(null); tone(340, 0.11, 'triangle', 0.07, 0, 170); },
    catMeow(pos = calicoCat.position)      { if (!setSpatial(pos)) return; tone(780, 0.22, 'triangle', 0.09, 0, 520); },
    birdFlap(pos = egret.position)         { if (!setSpatial(pos)) return; tone(220, 0.09, 'sine', 0.06, 0, 110); tone(250, 0.09, 'sine', 0.06, 0.10, 120); tone(210, 0.08, 'sine', 0.05, 0.20, 100); },
    catPurr(pos = calicoCat.position)      { if (!setSpatial(pos)) return; tone(160, 0.35, 'sine', 0.06, 0, 145); tone(520, 0.16, 'triangle', 0.06, 0.02, 660); },
    birdChirp(pos = egret.position)        { if (!setSpatial(pos)) return; tone(1450, 0.09, 'sine', 0.07, 0, 1980); tone(1750, 0.11, 'sine', 0.06, 0.11, 1320); },
    signalClick(pos = V(7.32, 2.2, 1.55))   { if (!setSpatial(pos)) return; tone(420, 0.06, 'square', 0.06, 0, 260); tone(190, 0.18, 'triangle', 0.07, 0.03, 120); },
    electricZap(pos = V(0.3, 3.4, 2.0))    { if (!setSpatial(pos)) return; noise(0.14, 3400, 2.2, 0.11, 0); noise(0.10, 4600, 2.8, 0.09, 0.11); tone(110, 0.18, 'sawtooth', 0.06, 0, 75); tone(980, 0.05, 'square', 0.05, 0.03, 420); },
    swingCreak(pos = V(0.65, 1.2, 14.5))   { if (!setSpatial(pos)) return; tone(640, 0.26, 'sawtooth', 0.035, 0, 480); },
    airHiss(pos = V(-0.1, -2.8, 16.2))     { if (!setSpatial(pos)) return; noise(0.65, 2600, 1.2, 0.11, 0); tone(120, 0.14, 'square', 0.06, 0, 68); },
    birdZapped(pos)                        { if (!setSpatial(pos)) return; tone(1850, 0.14, 'sawtooth', 0.08, 0, 620); tone(1320, 0.12, 'square', 0.06, 0.09, 440); },
    catVoice(idx, pos = calicoCat.position) {
      if (!setSpatial(pos)) return;
      if (idx === 0)      { tone(560, 0.24, 'triangle', 0.085, 0, 740); tone(720, 0.22, 'sine', 0.07, 0.16, 480); }
      else if (idx === 1) { tone(840, 0.12, 'triangle', 0.08, 0, 1120); tone(980, 0.14, 'sine', 0.065, 0.10, 760); }
      else if (idx === 2) { for (let i = 0; i < 4; i++) tone(135 + (i % 2) * 18, 0.14, 'sine', 0.06, i * 0.15, 118); }
      else                { tone(680, 0.34, 'triangle', 0.075, 0, 420); }
    },
    musicBoxNote(freq, pos)                { if (!setSpatial(pos)) return; tone(freq, 0.85, 'sine', 0.065, 0); tone(freq * 2, 0.35, 'sine', 0.022, 0); },
    morseBeep(dur, pos)                    { if (!setSpatial(pos)) return; tone(780, dur, 'sine', 0.055, 0); },
    waterDrip(gainMul = 1.0)               { setSpatial(null); tone(920 + Math.random() * 340, 0.075, 'sine', 0.042 * gainMul, 0, 1480 + Math.random() * 260); },
    cricketChirp(gainMul = 1.0)            { setSpatial(null); for (let i = 0; i < 3; i++) tone(4100 + Math.random() * 350, 0.045, 'sine', 0.018 * gainMul, i * 0.065); },
    cicadaPulse(gainMul = 1.0)             { setSpatial(null); noise(0.32, 5200 + Math.random() * 600, 3.8, 0.016 * gainMul); },
    thunder(muffled = false) {
      setSpatial(null);
      noise(1.65, muffled ? 95 : 175, 0.7, muffled ? 0.14 : 0.24, 0);
      tone(muffled ? 42 : 58, 1.25, 'sawtooth', muffled ? 0.06 : 0.11, 0.04, 28);
    },
    sunsetChime(pos = V(-2.45, 3.80, 9.55)) {
      if (!setSpatial(pos)) return;
      // 走音怀旧版「夕焼け小焼け」放学夕阳广播钟声片段
      const notes = [[392, 0], [392, 0.42], [440, 0.84], [392, 1.26], [330, 1.72], [294, 2.25], [262, 2.75]];
      for (const [f, d] of notes) {
        tone(f * 0.992, 0.55, 'triangle', 0.075, d);
        tone(f * 2.01,  0.30, 'sine',     0.025, d);
      }
      noise(0.45, 2200, 2.0, 0.025, 0.05);
    },
    sporeChime(pos) {
      if (!setSpatial(pos)) return;
      tone(1046, 0.65, 'sine', 0.055, 0, 1174);
      tone(1568, 0.55, 'sine', 0.035, 0.12, 1760);
    },
    ratchetClick() {
      setSpatial(null);
      tone(1120, 0.028, 'square', 0.045, 0, 620);
      tone(520, 0.04, 'triangle', 0.04, 0.03, 340);
    },
    snowPack() {
      setSpatial(null);
      noise(0.16, 2400, 1.5, 0.075);
      tone(340, 0.06, 'sine', 0.03, 0, 210);
    },
    snowThump(pos) {
      if (!setSpatial(pos)) return;
      noise(0.15, 1600, 1.1, 0.085);
      tone(145, 0.09, 'sine', 0.055, 0, 68);
    },
    getContext: ac,
  };
})();

// ----------------------------------------------------------------------------
// [Module 2] VFXSystem —— 动态特效粒子池（水波纹、溅水水花、飘叶、钢琴音符）
// ----------------------------------------------------------------------------
const VFXSystem = (() => {
  const ripples = [], splashes = [], leaves = [], notes = [], sparks = [], snowPuffs = [], footprints = [], snowballs = [];
  const snowPuffGeo = new T.SphereGeometry(0.055, 5, 4);
  const snowPuffMat = new T.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.9 });
  const fpPrintGeo = new T.PlaneGeometry(0.14, 0.27);
  fpPrintGeo.rotateX(-Math.PI / 2);
  const sbGeo = new T.SphereGeometry(0.075, 7, 6);
  const sbMat = new T.MeshToonMaterial({ color: 0xf6fbff, gradientMap: toonRamp });
  let fpFootSide = 1;
  const sparkGeo = new T.BoxGeometry(0.025, 0.025, 0.09);
  const sparkMat = new T.MeshBasicMaterial({ color: 0x9cf4ff });
  const zapLight = new T.PointLight(0x7ae8ff, 0.0, 5.5, 1.6);
  scene.add(zapLight);
  let zapFlash = 0;
  const rippleGeo = new T.RingGeometry(0.10, 0.16, 20);
  rippleGeo.rotateX(-Math.PI / 2);
  const dropGeo = new T.SphereGeometry(0.026, 5, 4);
  const leafGeo = new T.PlaneGeometry(0.08, 0.045);
  const leafMat = new T.MeshBasicMaterial({ color: 0x7cb868, side: T.DoubleSide });
  const noteMat = new T.MeshBasicMaterial({ color: 0xffe896, transparent: true, opacity: 0.95 });
  const dropMat = new T.MeshBasicMaterial({ color: 0xcff8f2, transparent: true, opacity: 0.85 });

  return {
    spawnWaterRipple(x, y, z, maxScale = 4.5) {
      const mat = new T.MeshBasicMaterial({ color: 0xe6fffc, transparent: true, opacity: 0.65, side: T.DoubleSide, depthWrite: false });
      const m = new T.Mesh(rippleGeo, mat);
      m.position.set(x, y + 0.015, z);
      m.renderOrder = 4;
      effects.add(m);
      ripples.push({ m, mat, age: 0, maxAge: 1.05, maxScale });
    },
    spawnSplash(x, y, z, count = 6) {
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(dropGeo, dropMat);
        m.position.set(x + range(-0.12, 0.12), y + 0.04, z + range(-0.12, 0.12));
        effects.add(m);
        const a = range(0, TAU), spd = range(0.55, 1.55);
        splashes.push({ m, age: 0, maxAge: 0.55 + range(0, 0.25), vx: Math.cos(a) * spd, vy: range(1.4, 2.7), vz: Math.sin(a) * spd });
      }
    },
    spawnRustleLeaves(x, y, z) {
      for (let i = 0; i < 4; i++) {
        const lf = new T.Mesh(leafGeo, leafMat);
        lf.position.set(x + range(-0.25, 0.25), y + range(0.25, 0.75), z + range(-0.25, 0.25));
        lf.rotation.set(range(0, TAU), range(0, TAU), range(0, TAU));
        effects.add(lf);
        leaves.push({ m: lf, age: 0, maxAge: 1.1 + range(0, 0.5), vx: range(-0.75, 0.75), vy: range(0.55, 1.25), vz: range(-0.75, 0.75), spin: range(-5, 5) });
      }
    },
    spawnSporeCloud(x, y, z) {
      const sMat = new T.MeshBasicMaterial({ color: 0x8effea });
      for (let i = 0; i < 14; i++) {
        const sg = group(effects, x + range(-0.35, 0.35), y + range(0.05, 0.35), z + range(-0.35, 0.35));
        ellipsoid(sg, sMat, 0, 0, 0, 0.028, 0.028, 0.028, smoothStone);
        notes.push({ g: sg, age: 0, maxAge: 2.6 + range(0, 1.2), vx: range(-0.22, 0.22), vz: range(-0.22, 0.22) });
      }
      zapLight.color.setHex(0x64f6dc);
      zapLight.position.set(x, y + 0.5, z);
      zapFlash = 1.6;
    },
    spawnDustMotes(x, y, z) {
      const dMat = new T.MeshBasicMaterial({ color: 0xfff0b8 });
      for (let i = 0; i < 6; i++) {
        const dg = group(effects, x + range(-0.45, 0.45), y + range(0.3, 1.2), z + range(-0.45, 0.45));
        ellipsoid(dg, dMat, 0, 0, 0, 0.016, 0.016, 0.016, smoothStone);
        notes.push({ g: dg, age: 0, maxAge: 2.0 + range(0, 0.8), vx: range(-0.10, 0.10), vz: range(-0.10, 0.10) });
      }
    },
    spawnHearts(x, y, z) {
      const hMat = new T.MeshBasicMaterial({ color: 0xff8da8 });
      for (let i = 0; i < 3; i++) {
        const hg = group(effects, x + range(-0.18, 0.18), y + i * 0.10, z + range(-0.18, 0.18));
        ellipsoid(hg, hMat, -0.025, 0.02, 0, 0.032, 0.032, 0.02, smoothStone);
        ellipsoid(hg, hMat,  0.025, 0.02, 0, 0.032, 0.032, 0.02, smoothStone);
        const tip = mesh(new T.ConeGeometry(0.044, 0.065, 4), hMat, hg);
        tip.position.y = -0.025; tip.rotation.x = Math.PI;
        notes.push({ g: hg, age: 0, maxAge: 1.55 + i * 0.22, vx: range(-0.08, 0.08), vz: range(-0.08, 0.08) });
      }
    },
    spawnPianoNotes(x, y, z) {
      for (let i = 0; i < 3; i++) {
        const ng = group(effects, x + range(-0.45, 0.45), y + i * 0.12, z + range(-0.25, 0.25));
        ellipsoid(ng, noteMat, 0, 0, 0, 0.065, 0.048, 0.028, smoothStone);
        box(ng, noteMat, 0.055, 0.14, 0, 0.022, 0.26, 0.022);
        box(ng, noteMat, 0.11, 0.24, 0, 0.11, 0.04, 0.022);
        notes.push({ g: ng, age: 0, maxAge: 2.2 + i * 0.35, vx: range(-0.12, 0.12), vz: range(-0.12, 0.12) });
      }
    },
    spawnElectricSparks(x, y, z, count = 10) {
      zapLight.position.set(x, y, z);
      zapFlash = 0.28;
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(sparkGeo, sparkMat);
        m.position.set(x + range(-0.08, 0.08), y + range(-0.08, 0.08), z + range(-0.08, 0.08));
        m.rotation.set(range(0, TAU), range(0, TAU), range(0, TAU));
        effects.add(m);
        const a = range(0, TAU), spd = range(1.4, 3.6);
        sparks.push({ m, age: 0, maxAge: 0.28 + range(0, 0.22), vx: Math.cos(a) * spd, vy: range(0.4, 2.2), vz: Math.sin(a) * spd });
      }
    },
    spawnSnowPuff(x, y, z, count = 10) {
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(snowPuffGeo, snowPuffMat);
        m.position.set(x + range(-0.18, 0.18), y + range(-0.06, 0.14), z + range(-0.18, 0.18));
        const sc = range(0.55, 1.35); m.scale.setScalar(sc);
        effects.add(m);
        const a = range(0, TAU), spd = range(0.35, 1.45);
        snowPuffs.push({ m, age: 0, maxAge: 0.65 + range(0, 0.45), vx: Math.cos(a) * spd, vy: range(0.3, 1.45), vz: Math.sin(a) * spd, sc });
      }
    },
    spawnFootprint(x, y, z, yaw) {
      fpFootSide *= -1;
      const sx = Math.cos(yaw) * 0.11 * fpFootSide, sz = -Math.sin(yaw) * 0.11 * fpFootSide;
      const mat = new T.MeshBasicMaterial({ color: 0x9cb4c8, transparent: true, opacity: 0.48, depthWrite: false });
      const m = new T.Mesh(fpPrintGeo, mat);
      m.position.set(x + sx, y + 0.016, z + sz);
      m.rotation.y = yaw;
      m.renderOrder = 3;
      effects.add(m);
      footprints.push({ m, mat, age: 0, maxAge: 42.0 });
      if (footprints.length > 48) {
        const old = footprints.shift();
        effects.remove(old.m); old.mat.dispose();
      }
    },
    spawnSnowball(pos, vel, onHit) {
      const m = new T.Mesh(sbGeo, sbMat);
      m.position.copy(pos);
      effects.add(m);
      snowballs.push({ m, vel: vel.clone(), age: 0, onHit });
    },
    update(dt, t) {
      for (let i = snowPuffs.length - 1; i >= 0; i--) {
        const p = snowPuffs[i]; p.age += dt;
        p.vy -= 3.2 * dt;
        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
        const f = p.age / p.maxAge;
        p.m.scale.setScalar(Math.max(0.01, p.sc * (1 - f)));
        if (f >= 1) { effects.remove(p.m); snowPuffs.splice(i, 1); }
      }
      const meltMul = (typeof WorldState !== 'undefined' && WorldState.snowDepth < 0.25) ? 6.0 : 1.0;
      for (let i = footprints.length - 1; i >= 0; i--) {
        const fpItem = footprints[i]; fpItem.age += dt * meltMul;
        const f = fpItem.age / fpItem.maxAge;
        fpItem.mat.opacity = 0.48 * Math.max(0, 1 - f);
        if (f >= 1) { effects.remove(fpItem.m); fpItem.mat.dispose(); footprints.splice(i, 1); }
      }
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const sb = snowballs[i]; sb.age += dt;
        sb.vel.y -= 11.2 * dt;
        sb.m.position.addScaledVector(sb.vel, dt);
        const p = sb.m.position;
        const fl = Physics3D.getFloorHeight(p.x, p.z, p.y + 0.15);
        let hit = (p.y <= fl + 0.06) || sb.age > 3.5;
        if (!hit && typeof wirePath !== 'undefined') {
          for (let k = 0; k <= 12; k++) {
            if (p.distanceTo(wirePath.getPoint(k / 12)) < 0.42) { hit = true; break; }
          }
        }
        if (!hit && (p.distanceTo(V(-4.42, 0.65, 4.98)) < 1.35 || p.distanceTo(V(7.32, 2.2, 1.55)) < 0.85)) hit = true;
        if (hit) {
          this.spawnSnowPuff(p.x, p.y, p.z, 12);
          AudioEngine.snowThump(p);
          if (sb.onHit) sb.onHit(p.clone());
          effects.remove(sb.m);
          snowballs.splice(i, 1);
        }
      }
      if (zapFlash > 0) {
        zapFlash = Math.max(0, zapFlash - dt);
        zapLight.intensity = (Math.sin(t * 95) > -0.2 ? 6.5 : 1.5) * (zapFlash / 0.28);
      } else { zapLight.intensity = 0; }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]; sp.age += dt;
        sp.vy -= 9.5 * dt;
        sp.m.position.x += sp.vx * dt; sp.m.position.y += sp.vy * dt; sp.m.position.z += sp.vz * dt;
        sp.m.scale.setScalar(Math.max(0.05, 1 - sp.age / sp.maxAge));
        if (sp.age >= sp.maxAge) { effects.remove(sp.m); sparks.splice(i, 1); }
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]; rp.age += dt;
        const f = rp.age / rp.maxAge;
        rp.m.scale.setScalar(1 + f * rp.maxScale);
        rp.mat.opacity = Math.max(0, 0.65 * (1 - f));
        if (rp.age >= rp.maxAge) { effects.remove(rp.m); rp.mat.dispose(); ripples.splice(i, 1); }
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i]; sp.age += dt;
        sp.vy -= 8.8 * dt;
        sp.m.position.x += sp.vx * dt; sp.m.position.y += sp.vy * dt; sp.m.position.z += sp.vz * dt;
        sp.m.scale.setScalar(Math.max(0.05, 1 - sp.age / sp.maxAge));
        if (sp.age >= sp.maxAge) { effects.remove(sp.m); splashes.splice(i, 1); }
      }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const lf = leaves[i]; lf.age += dt;
        lf.vy -= 2.4 * dt;
        lf.m.position.x += lf.vx * dt + Math.sin(t * 7 + i) * 0.008;
        lf.m.position.y += lf.vy * dt; lf.m.position.z += lf.vz * dt;
        lf.m.rotation.x += lf.spin * dt; lf.m.rotation.y += lf.spin * 0.7 * dt;
        lf.m.scale.setScalar(Math.max(0.01, 1 - lf.age / lf.maxAge));
        if (lf.age >= lf.maxAge) { effects.remove(lf.m); leaves.splice(i, 1); }
      }
      for (let i = notes.length - 1; i >= 0; i--) {
        const fn = notes[i]; fn.age += dt;
        fn.g.position.y += dt * 0.58;
        fn.g.position.x += fn.vx * dt + Math.sin(t * 3.5 + i) * 0.004;
        fn.g.position.z += fn.vz * dt;
        fn.g.rotation.y += dt * 1.4;
        fn.g.scale.setScalar(Math.max(0.01, 1 - fn.age / fn.maxAge));
        if (fn.age >= fn.maxAge) { effects.remove(fn.g); notes.splice(i, 1); }
      }
    }
  };
})();

// ----------------------------------------------------------------------------
// [Module 3] AssetRegistry —— 全图可动刚体、拾取物、水体区、植被感应与机关集中注册表
// ----------------------------------------------------------------------------
const dynProps = moving(effects, 0, 0, 0);
dynProps.name = '动态可拾取道具层';
const AssetRegistry = {
  dynRoot: dynProps,
  waterZones: [
    { id: 'origPond',     box: { x0: 1.35, x1: 5.75, z0: 3.35, z1: 6.45 }, y: -0.075, minY: -0.65, maxY: 0.35 },
    { id: 'roadPuddle',   poly: roadPuddlePoly, y: -0.025, minY: -0.35, maxY: 0.35 },
    { id: 'cavePool',     poly: cavePoolPoly,   y: -4.14,  minY: -4.5, maxY: -3.5 },
    { id: 'basePuddle',   poly: basePuddle,     y: -4.195, minY: -4.5, maxY: -3.6 },
    { id: 'subwayTracks', box: { x0: -7.2, x1: 19.45, z0: 14.62, z1: 17.95 }, y: -4.10, minY: -4.5, maxY: -3.7 },
  ],
  foliageZones: [],
  pickups: [],
  devices: { car, vending, piano, swingSeat, liveGateFlapL, liveGateFlapR, liveGateLedMat },
  animals: { calicoCat, egret, egretAI, caveWildlife },

  detachToDynamic(obj) {
    if (!obj || !obj.parent) return obj;
    obj.updateWorldMatrix(true, false);
    const wp = new T.Vector3(), wq = new T.Quaternion(), ws = new T.Vector3();
    obj.matrixWorld.decompose(wp, wq, ws);
    obj.parent.remove(obj);
    obj.position.copy(wp); obj.quaternion.copy(wq); obj.scale.copy(ws);
    dynProps.add(obj);
    return obj;
  },
  queryWater(x, y, z) {
    for (const wz of this.waterZones) {
      if (y < wz.minY || y > wz.maxY) continue;
      if (wz.box) {
        if (x >= wz.box.x0 && x <= wz.box.x1 && z >= wz.box.z0 && z <= wz.box.z1) return wz;
      } else if (wz.poly && inPolygon(x, z, wz.poly)) {
        return wz;
      }
    }
    return null;
  },
  spawnCan(x, y, z, colorHex = 0xd85a48) {
    const g = group(dynProps, x, y, z);
    cylinder(g, toon(colorHex, { paint: 'rust' }), [0, -0.07, 0], [0, 0.07, 0], 0.042, 10);
    cylinder(g, M.steel, [0, 0.07, 0], [0, 0.08, 0], 0.039, 10);
    return g;
  },
  spawnBook(x, y, z, colorMat) {
    const g = group(dynProps, x, y, z);
    box(g, colorMat, 0, 0, 0, 0.22, 0.046, 0.16);
    box(g, M.cream, 0.01, 0, 0, 0.20, 0.036, 0.145);
    return g;
  },
  spawnCup(x, y, z) {
    const g = group(dynProps, x, y, z);
    cylinder(g, M.cream, [0, -0.055, 0], [0, -0.035, 0], 0.085, 10);
    cylinder(g, M.cream, [0, -0.035, 0], [0, 0.055, 0], 0.052, 10);
    return g;
  },
  spawnTinBox(x, y, z) {
    const g = group(dynProps, x, y, z);
    rounded(g, M.rust, 0, 0, 0, 0.28, 0.14, 0.20, 0.02);
    box(g, M.yellow, 0, 0.075, 0, 0.16, 0.01, 0.10);
    return g;
  },
  spawnRoadCone(x, y, z) {
    const g = group(dynProps, x, y, z);
    box(g, M.dark, 0, -0.22, 0, 0.30, 0.04, 0.30);
    mesh(new T.ConeGeometry(0.12, 0.44, 10), M.coral, g).position.y = 0.02;
    mesh(new T.CylinderGeometry(0.065, 0.085, 0.09, 10), M.cream, g).position.y = 0.06;
    return g;
  },
  spawnClayPot(x, y, z) {
    const g = group(dynProps, x, y, z);
    mesh(new T.CylinderGeometry(0.17, 0.12, 0.28, 10), M.brick, g);
    mesh(new T.CylinderGeometry(0.185, 0.18, 0.05, 10), M.brick, g).position.y = 0.12;
    return g;
  },
};

// 剥离全图所有可移动/可翻倒物件出静态合批层（保持建筑本体高速合批！）
// 统一剥离原场景 + 扩展场景全部可推动家具/篓子/小物件，确保零遗漏！（含图2钢琴凳、图3全部8只原版木篓子、3F桌椅、旧轮胎、掉落灯罩！）
const origMovableList = [bicycle, table, chair, stool, atticDesk, atticChair, looseTire, droppedLamp, vending, lights, dessertGlassLid, hatchLid, bChair, readDesk, ...cafeStools, ...baseCrates, ...origCrates.map(c => c.obj)];
origMovableList.forEach(o => AssetRegistry.detachToDynamic(o));
AssetRegistry.origMovables = origMovableList;
const parkBasket   = crate(dynProps, -1.85, 0.09, 10.65, 0.56, 0.22);
const streetBasket = crate(dynProps,  7.65, 0.09,  1.45, 0.52, -0.30);
const parkStool    = group(dynProps,  0.25, 0.10, 11.45);
rounded(parkStool, M.oak, 0, 0.42, 0, 1.15, 0.06, 0.36, 0.015);
for (const sx of [-0.44, 0.44]) box(parkStool, M.steel, sx, 0.21, 0, 0.06, 0.42, 0.32);
const roadCone1 = AssetRegistry.spawnRoadCone(5.65, 0.32, 2.35);
const roadCone2 = AssetRegistry.spawnRoadCone(6.45, 0.32, 6.25);
const parkPot   = AssetRegistry.spawnClayPot(-3.15, 0.26, 9.65);

// ----------------------------------------------------------------------------
// 街角小水塘与东侧积水池内的 4 条小锦鲤/青鳉鱼（踩水或丢东西入水时会惊慌躲避四散！）
const pondFishes = [];
const pondFishColors = [0xe87a52, 0xf2c96b, 0xebebe0, 0x62b8a8];
for (let f = 0; f < 4; f++) {
  const fx = f < 2 ? (3.2 + f * 1.1) : (8.8 + (f - 2) * 1.6);
  const fz = 4.6 + (f % 2) * 0.7;
  const fg = moving(effects, fx, -0.20, fz);
  const fm = toon(pondFishColors[f]);
  ellipsoid(fg, fm, 0, 0, 0, 0.11, 0.04, 0.034, smoothStone);
  const tail = mesh(new T.ConeGeometry(0.038, 0.085, 4), fm, fg);
  tail.position.set(-0.125, 0, 0);
  tail.rotation.z = -Math.PI / 2;
  pondFishes.push({
    g: fg, tail,
    x: fx, z: fz, homeX: fx, homeZ: fz,
    vx: 0, vz: 0, yaw: f * 1.5, panic: 0, ph: f * 1.7
  });
}
AssetRegistry.animals.pondFishes = pondFishes;
let _pondFishLastT = 0;
animators.push((t) => {
  const dt = Math.min(0.05, Math.max(0.001, t - _pondFishLastT));
  _pondFishLastT = t;
  for (const pf of pondFishes) {
    pf.panic = Math.max(0, pf.panic - dt * 0.8);
    // 平时绕各自水域悠闲兜圈；玩家踩水或物件落水时迅速反向躲避！
    const idleX = pf.homeX + Math.cos(t * 0.65 + pf.ph) * 0.85;
    const idleZ = pf.homeZ + Math.sin(t * 0.85 + pf.ph) * 0.55;
    let tx = idleX, tz = idleZ, spd = 0.65;
    if (fp.active && fp.y < 0.25 && Math.hypot(fp.x - pf.x, fp.z - pf.z) < 2.2) {
      const dx = pf.x - fp.x, dz = pf.z - fp.z, d = Math.max(0.1, Math.hypot(dx, dz));
      tx = pf.x + (dx / d) * 1.8; tz = pf.z + (dz / d) * 1.8;
      spd = 2.6; pf.panic = 1.0;
    } else if (pf.panic > 0.1) {
      spd = 2.1;
    }
    const dx = tx - pf.x, dz = tz - pf.z, d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const nx = clamp(pf.x + (dx / d) * spd * dt, 1.8, 12.6);
      const nz = clamp(pf.z + (dz / d) * spd * dt, 3.7, 6.0);
      pf.x = nx; pf.z = nz;
      const targetYaw = Math.atan2(-dz, dx);
      let diff = targetYaw - pf.yaw;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      pf.yaw += diff * Math.min(1, dt * 6.0);
    }
    pf.g.position.set(pf.x, -0.20 + Math.sin(t * 2.5 + pf.ph) * 0.015, pf.z);
    pf.g.rotation.y = pf.yaw;
    pf.tail.rotation.y = Math.sin(t * (8.5 + pf.panic * 14) + pf.ph) * 0.36;
  }
});

// ----------------------------------------------------------------------------
// [Module 4] Physics3D —— 轻量级 3D 刚体冲量物理内核 + 全图自动静态碰撞解算
// ----------------------------------------------------------------------------
const Physics3D = (() => {
  // Stage 2 KCC diagnostics (double-collision skip visibility for parity scorecard / audits)
  const kccDiag = { staticBoxSkipped: 0, staticBoxesScanned: 0, hkPropCollected: 0 };
  // 4A. 静态环境碰撞盒（手写关键建筑 + 自动场景树提取，100% 排除植被与通道！）
  const staticBoxes = [
    { x0: -6.22, x1:  1.58, y0: 0.0, y1: 7.6, z0: -6.25, z1: -5.88 },
    { x0: -6.22, x1: -5.85, y0: 0.0, y1: 7.6, z0: -6.25, z1:  1.32 },
    { x0:  1.22, x1:  1.55, y0: 0.0, y1: 4.35, z0: -6.20, z1: -3.90 },
    { x0:  1.22, x1:  1.55, y0: 4.35, y1: 7.4, z0: -6.20, z1: -5.42 },
    { x0: -3.65, x1: -2.20, y0: 0.0, y1: 7.6, z0: -3.85, z1: -2.35 },
    { x0:  7.78, x1: 13.72, y0: 0.0, y1: 6.3, z0: -6.24, z1: -5.92 },
    { x0: 13.42, x1: 13.72, y0: 0.0, y1: 6.3, z0: -6.24, z1:  1.20 },
    { x0:  7.78, x1:  8.08, y0: 0.0, y1: 4.35, z0: -6.24, z1:  1.15 },
    { x0:  7.78, x1:  8.08, y0: 4.35, y1: 6.3, z0: -6.24, z1: -5.36 },
    { x0:  7.78, x1:  8.08, y0: 4.35, y1: 6.3, z0: -3.92, z1:  0.05 },
    { x0: -5.58, x1: -3.22, y0: 0.0, y1: 1.5, z0:  4.22, z1:  5.72 }, // 旧红车
    // （自动贩卖机已接入 HKProps v3.1 动态碰撞体，不再硬编码旧方块）
    { x0: 15.20, x1: 18.60, y0: 0.0, y1: 1.8, z0:  4.65, z1:  8.65 }, // 坠落残桥
    { x0: -7.25, x1: 19.50, y0: -4.4, y1: -0.8, z0: 7.42, z1: 7.85 }, // 地铁背墙
    { x0: -6.82, x1: -5.42, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.32 },
    { x0: -4.12, x1: -1.68, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.32 },
    { x0: -0.38, x1:  1.02, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.32 },
    { x0: -6.82, x1: -5.42, y0: -3.9, y1: -1.5, z0: 17.28, z1: 17.50 },
    { x0: -4.12, x1: -1.68, y0: -3.9, y1: -1.5, z0: 17.28, z1: 17.50 },
    { x0: -0.38, x1:  1.02, y0: -3.9, y1: -1.5, z0: 17.28, z1: 17.50 },
    { x0:  0.88, x1:  1.12, y0: -3.9, y1: -1.5, z0: 15.10, z1: 17.50 },
    // 第1节车厢西端与贯通幌门洞左右门垛（中间 z: 15.74..16.86 彻底留空通行！）
    { x0: -6.88, x1: -6.68, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.72 },
    { x0: -6.88, x1: -6.68, y0: -3.9, y1: -1.5, z0: 16.88, z1: 17.50 },
    { x0: -7.56, x1: -6.76, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.62 },
    { x0: -7.56, x1: -6.76, y0: -3.9, y1: -1.5, z0: 16.98, z1: 17.50 },
    { x0: -0.52, x1:  0.10, y0: -4.4, y1: -1.2, z0: -7.25, z1:  1.55 },
    { x0: -7.25, x1:  0.10, y0: -4.4, y1: -1.2, z0:  1.18, z1:  1.60 },
    { x0: -3.72, x1: -2.58, y0: -4.4, y1: -1.2, z0: -3.68, z1: -2.52 },
    { x0:  7.88, x1:  8.22, y0: -4.4, y1: -0.8, z0: -7.25, z1:  1.20 },
    { x0: 13.38, x1: 13.70, y0: -4.4, y1: -0.8, z0: -7.25, z1:  1.20 },
    { x0:  7.88, x1: 13.70, y0: -4.4, y1: -0.8, z0:  0.88, z1:  1.22 },
    // 原建筑「みずき商店」固定家具：冷菓冰柜、2F钢琴、门口货箱（1F双货架与2F旧沙发已升级为 HKProps v3.2 显式多原语碰撞，移除旧空气墙！）
    { x0: -3.85, x1: -2.52, y0: 0.2, y1: 1.25, z0: -0.22, z1:  0.60 }, // 1F 冷菓冰柜
    { x0: -4.25, x1: -2.82, y0: 2.5, y1: 3.95, z0: -1.80, z1: -0.96 }, // 2F 旧钢琴
    { x0: -5.95, x1: -4.20, y0: 0.2, y1: 1.20, z0:  1.15, z1:  2.25 }, // 店门口货箱与蔬菜架
    // 东侧纯喫茶 1F 吧台与后墙柜薄背板（正面敞开，让随机刷新的酒水/罐装饮料全部可瞄准拾取！）
    { x0:  9.08, x1: 12.28, y0: 0.15, y1: 1.45, z0: -2.06, z1: -1.24 }, // 1F L型吧台横段
    { x0: 11.58, x1: 12.28, y0: 0.15, y1: 1.45, z0: -3.28, z1: -1.85 }, // 1F L型吧台竖段
    { x0:  8.12, x1: 10.68, y0: 0.15, y1: 2.05, z0: -5.95, z1: -5.54 }, // 1F 后墙咖啡柜薄背板（前架敞开可拾取）
    // （楼梯禁物改由 Physics3D.stairNoPropBoxes 专拦动态刚体，彻底撤除挡住楼梯下方的地面大蓝盒！）
    // 公园围墙、电话亭、滑梯与地铁入口护墙/通风井
    { x0: -6.95, x1: -3.88, y0: 0.0, y1: 0.95, z0:  9.00, z1:  9.30 },
    { x0: -0.28, x1:  2.98, y0: 0.0, y1: 0.95, z0:  9.00, z1:  9.30 },
    { x0: -7.05, x1: -6.78, y0: 0.0, y1: 0.95, z0:  9.10, z1: 14.10 },
    // （电话亭已升级为 HKProps v3.1 真中空 3 面薄墙 + 动态开门碰撞，严禁再放实心方块堵死入口！）
    // [HKProps Single Source of Truth] 04_south_park_subway 滑梯已由 HKProps.buildParkSlide 10 原语碰撞体接管
    { x0:  4.22, x1:  9.00, y0: 0.0, y1: 1.10, z0:  8.38, z1:  8.66 }, // 地铁口北矮墙
    { x0:  4.22, x1:  9.00, y0: 0.0, y1: 1.10, z0: 11.14, z1: 11.42 }, // 地铁口南矮墙
    { x0:  8.76, x1:  9.06, y0: 0.0, y1: 1.10, z0:  8.40, z1: 11.40 }, // 地铁口东矮墙
    { x0:  5.05, x1:  8.55, y0: 0.0, y1: 1.10, z0: 13.85, z1: 15.75 }, // 地铁通风井
    // 地铁地下检票护栏、关闭的红色闸机（仅留第 2 通道 x: 11.50..12.18 自动开门通行！）、站务亭、立柱与长椅
    { x0: -7.20, x1:  8.60, y0: -3.4, y1: -2.1, z0: 11.34, z1: 11.56 }, // 检票西护栏
    { x0:  9.00, x1: 10.30, y0: -3.4, y1: -1.4, z0: 10.74, z1: 12.16 }, // 站务亭
    { x0: 10.72, x1: 11.50, y0: -3.4, y1: -2.1, z0: 10.80, z1: 12.10 }, // 关闭的 1 号红闸机！
    { x0: 12.18, x1: 13.78, y0: -3.4, y1: -2.1, z0: 10.80, z1: 12.10 }, // 关闭的 3、4 号红闸机！
    { x0: 13.85, x1: 19.45, y0: -3.4, y1: -2.1, z0: 11.34, z1: 11.56 }, // 检票东护栏
    { x0:  9.80, x1: 12.30, y0: -3.4, y1: -1.8, z0:  7.80, z1:  8.32 }, // 自动售票机
    { x0: -5.75, x1: -5.25, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0: -1.85, x1: -1.35, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0:  2.05, x1:  2.55, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0:  5.95, x1:  6.45, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0:  9.85, x1: 10.35, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0: 13.75, x1: 14.25, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0: 17.65, x1: 18.15, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    // （02_east_shops 地下室工作台与橡木酒桶已升级为 HKProps v3.2 显式多原语碰撞，移除旧硬编码块！）
    // [v3.3 贴合阶梯斜板碰撞体] 原建筑与东楼全部楼梯均仅包裹阶梯斜板厚度，彻底释放楼梯下方净空通行空间！
    { x0:  0.40, x1:  1.34, y0: 0.34, y1: 1.05, z0: -4.15, z1: -3.20 }, // 原1F->2F楼梯低段实体
    { x0:  0.40, x1:  1.34, y0: 0.95, y1: 1.75, z0: -5.10, z1: -4.15 }, // 原1F->2F楼梯中段斜板
    { x0:  0.40, x1:  1.34, y0: 1.65, y1: 2.55, z0: -6.05, z1: -5.10 }, // 原1F->2F楼梯高段斜板（下方可穿行）
    { x0: -1.10, x1: -0.15, y0: 2.65, y1: 3.40, z0: -5.86, z1: -4.96 }, // 原2F->3F楼梯低段实体
    { x0: -2.05, x1: -1.10, y0: 3.25, y1: 4.10, z0: -5.86, z1: -4.96 }, // 原2F->3F楼梯中段斜板
    { x0: -3.05, x1: -2.05, y0: 3.95, y1: 4.88, z0: -5.86, z1: -4.96 }, // 原2F->3F楼梯高段斜板（下方可穿行）
    // [v3.3 贴合阶梯斜板碰撞体] 仅包裹楼梯实体厚度（y0 随台阶抬升），彻底释放楼梯下方净空通行空间！
    { x0: 12.42, x1: 13.38, y0: 0.32, y1: 1.05, z0: -2.05, z1: -1.10 }, // 东楼1F->2F楼梯低段实体
    { x0: 12.42, x1: 13.38, y0: 0.92, y1: 1.68, z0: -3.05, z1: -2.05 }, // 东楼1F->2F楼梯中段斜板（下方留净空）
    { x0: 12.42, x1: 13.38, y0: 1.58, y1: 2.38, z0: -4.18, z1: -3.05 }, // 东楼1F->2F楼梯高段斜板（下方可自由穿行）
    { x0: 11.34, x1: 12.26, y0: 2.48, y1: 3.18, z0: -2.70, z1: -1.80 }, // 东楼2F->3F楼梯低段实体
    { x0: 11.34, x1: 12.26, y0: 3.08, y1: 3.74, z0: -3.65, z1: -2.70 }, // 东楼2F->3F楼梯中段斜板（下方留净空）
    { x0: 11.34, x1: 12.26, y0: 3.68, y1: 4.35, z0: -4.60, z1: -3.65 }, // 东楼2F->3F楼梯高段斜板（下方可自由穿行）
    // [Class 40] 05_west_shrine 拜殿已重建为自声明精确多图元碰撞（可踩踏阶梯/廊台 + 圆柱立柱 + 薄墙 + 精确赛钱箱），彻底移除旧粗粒度方块！
    // [HKProps v3.4] 05_west_shrine 鸟居/地藏/石灯笼/手水舍/绘马架/双狛狐碰撞已由 HKWorldUnifier 自动接管精细 IR 碰撞体
    // （展望台木长椅已升级为 HKProps v3.2 显式碰撞，移除旧空气墙！）
    // [HKProps Single Source of Truth] 05_west_shrine 投币双筒望远镜 / 全景案内公告栏已由 HKProps 资产自身多图元碰撞体接管
    { x0: -10.48, x1:  -9.55, y0: 0.05, y1: 1.92, z0: 11.25, z1: 14.15 }, // 南段嵌山石垣墙（南端于塌方肩部截断）
    // 西延第2节复古地铁车厢精准分段碰撞（精确留出南北全部 4 扇敞开车门洞口 x:-13.96..-12.66 与 x:-10.18..-8.88 及东端贯通门洞！）
    { x0: -15.30, x1: -13.98, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.32 },
    { x0: -12.64, x1: -10.20, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.32 },
    { x0:  -8.86, x1:  -7.55, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.32 },
    { x0: -15.30, x1: -13.98, y0: -4.1, y1: -1.48, z0: 17.28, z1: 17.50 },
    { x0: -12.64, x1: -10.20, y0: -4.1, y1: -1.48, z0: 17.28, z1: 17.50 },
    { x0:  -8.86, x1:  -7.55, y0: -4.1, y1: -1.48, z0: 17.28, z1: 17.50 },
    { x0:  -7.65, x1:  -7.45, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.72 },
    { x0:  -7.65, x1:  -7.45, y0: -4.1, y1: -1.48, z0: 16.88, z1: 17.50 },
    { x0: -15.35, x1: -14.90, y0: -4.1, y1: -1.48, z0: 15.10, z1: 17.50 },
    // [硬质资产碰撞规范全图补齐] 西北里山石墙/石灯笼/松树/巨石 + 全图护栏/灯杆/站牌/塌方巨石/楼梯井围栏/公园广播柱
    { x0: -18.35, x1: -11.35, y0: -0.5, y1:  2.20, z0: -13.95, z1: -12.75 }, // 西北里山南挡土石墙
    { x0: -17.85, x1: -11.75, y0: -1.4, y1:  1.20, z0: -18.15, z1: -17.15 }, // 西北里山北挡土石墙
    // [HKProps Single Source of Truth · Class 70] 06_north_river_east_wetland 西北亲水石灯笼与西北里山松树 ×3 已由 HKProps 圆柱/胶囊碰撞体接管
    { x0:   2.28, x1:  15.15, y0:  0.0, y1:  0.95, z0: -15.42, z1: -15.12 }, // 北岸东段连续护栏（让出金字塔楼梯顶口）
    { x0:  -7.15, x1:  -5.80, y0:  0.0, y1:  0.95, z0: -15.42, z1: -15.12 }, // 北岸西段护栏
    // （北岸东西路灯杆、东西反射镜杆、复古红色邮筒已全部升级为 HKProps v3.2 显式多原语碰撞，移除旧硬编码块！）
    // [HKProps Single Source of Truth · Class 70] 06_north_river_east_wetland 北岸滨水警示牌已由 HKProps.buildStreetPost('warningSign') 接管
    { x0:   7.12, x1:   7.58, y0:  0.0, y1:  3.60, z0:   1.32, z1:   1.78 }, // 靠边歪斜信号灯杆
    { x0:   7.18, x1:   7.60, y0:  0.0, y1:  2.40, z0:  -1.10, z1:  -0.66 }, // 靠边公交站牌
    // [HKProps Single Source of Truth] 04_south_park_subway 地铁口立牌已由 HKProps.buildRetroSignboard('subwayPylon') 接管
    // （南侧西段/东段护栏与南侧公园木长椅已全部升级为 HKProps v3.2 显式多原语碰撞，彻底移除旧幽灵蓝框！）
    // [HKProps Single Source of Truth] 04_south_park_subway 广播电线杆已归位至分区并由 HKProps.buildPaHornSpeaker('parkPole') 接管
    { x0:  12.24, x1:  12.44, y0:  2.48, y1: 3.40, z0:  -4.18, z1:  -1.04 }, // 书店2F楼梯井西围栏
    { x0:  12.24, x1:  13.52, y0:  2.48, y1: 3.40, z0:  -1.18, z1:  -0.98 }, // 书店2F楼梯井南围栏
    { x0:  11.16, x1:  11.36, y0:  4.38, y1: 5.25, z0:  -4.60, z1:  -1.72 }, // 书店3F楼梯井西围栏
    { x0:  12.24, x1:  12.44, y0:  4.38, y1: 5.25, z0:  -4.60, z1:  -1.70 }, // 书店3F楼梯井东围栏
    // [HKProps Single Source of Truth] 05_west_shrine 塌方区巨岩(×3) / 古银杏 / 枯树 / 苍松已由 HKProps 多球体与胶囊碰撞体接管
    { x0: -19.25, x1:  -7.25, y0: -4.3, y1: -1.3, z0:  1.05, z1:  1.45 }, // 防空洞南水泥墙
    // （防空洞物资货架与木箱组已升级为 HKProps v3.2 显式多原语碰撞，移除旧空气墙！）
    // [HKProps v3.4] 防空洞手压铸铁老水井碰撞已由 HKWorldUnifier 自动接管精细 IR 碰撞体
    // [HKProps Single Source of Truth] 05_west_shrine 3 处青苔巨石(climbable 多球体)与倒伏长菌枯木(capsule)已由 HKProps 接管
    { x0:  -8.58, x1:  -8.12, y0: -4.3, y1: -1.4, z0: -7.25, z1: -5.10 }, // 防空洞破损混凝土隔墙北段
    { x0:  -8.58, x1:  -8.12, y0: -4.3, y1: -1.4, z0: -2.35, z1:  1.25 }, // 防空洞破损混凝土隔墙南段
    { x0:  -9.45, x1:  -8.55, y0: -4.3, y1: -2.6, z0: -6.30, z1: -5.25 }, // 破墙北侧倒塌锈蚀防爆门
    { x0: -19.25, x1: -14.50, y0: -4.3, y1: -1.2, z0:  7.75, z1: 12.60 }, // 西北侧被掩埋地铁残壁
    { x0:  -9.75, x1:  -9.05, y0: -3.4, y1: -1.1, z0: 14.05, z1: 14.65 }, // 地铁站台倾斜受损立柱
    // 北侧水岸、西北里山与大跨度跨河断桥碰撞体
    { x0: 15.10, x1: 18.70, y0: -3.7, y1:  5.2, z0: -16.55, z1: -15.35 }, // 跨河铁桥南岸桥台
    { x0: 15.30, x1: 18.50, y0: -3.65, y1: 4.84, z0: -26.15, z1: -24.95 }, // 跨河铁桥河道中央承重桥墩（与真实柱身 3.20x1.20 严格对齐）
    { x0: 15.30, x1: 18.50, y0: -3.65, y1: -0.50, z0: -34.42, z1: -33.28 }, // 北侧剪断桥墩残桩
    // [v3.5 坠河钢桁架碰撞改为构造后由真实 Box3 共享生成，彻底消除漂浮错位蓝盒]
    { x0:  1.90, x1: 15.25, y0: -1.35, y1: -0.02, z0: -15.68, z1: -15.32 }, // 东段完整护岸挡墙（防步道穿入路基土体，不绊顶层踏步）
    { x0: -6.70, x1: -2.40, y0: -0.1, y1:  2.40, z0:  -8.60, z1:  -8.36 }, // 河岸巴士亭薄背墙（亭内敞开可走入接触长椅/垃圾桶）
    // （丸型红邮筒已升级为 HKProps v3.2 显式圆柱/球冠碰撞，移除重复旧方块！）
    // [HKProps Single Source of Truth · Class 70] 西北山坡赤松重复蓝盒已移除（由 buildHeroTrees('pine') 统一接管）
    // [v3.5 已移除原 10 块西北河岸/浅水礁石巨型立方体阻挡盒，全部统一并入可踩踏球冠高度场 window.__walkableRiverRocks]
    // 河道木质系船桩群与倾斜路牌碰撞体
    { x0:  -6.35, x1:  -5.95, y0: -3.7, y1: -1.2, z0: -20.60, z1: -20.20 }, // 系船桩1
    { x0:  -5.95, x1:  -5.55, y0: -3.7, y1: -1.5, z0: -21.25, z1: -20.85 }, // 系船桩2
    { x0:  -6.65, x1:  -6.25, y0: -3.7, y1: -1.7, z0: -22.05, z1: -21.65 }, // 系船桩3
    { x0:   8.45, x1:   8.85, y0: -3.7, y1: -1.3, z0: -18.45, z1: -18.05 }, // 东木桩1
    { x0:   9.05, x1:   9.45, y0: -3.7, y1: -1.6, z0: -18.80, z1: -18.40 }, // 东木桩2
    { x0:  -5.55, x1:  -5.15, y0: -3.7, y1: -1.1, z0: -26.00, z1: -25.60 }, // 翠鸟木桩
    // [v3.5 半沉倾斜路牌碰撞改为构造后由真实 Box3 共享生成，蓝绿盒 100% 重合贴合]
    // 倾斜断桥分段阶梯实体碰撞体（桥体实体阻挡穿模，桥腹下方仍可自由潜游穿过！）
    { x0:  15.15, x1:  18.55, y0:  2.2, y1:  4.6, z0: -30.50, z1: -28.60 }, // 断桥上段
    { x0:  15.15, x1:  18.55, y0:  0.6, y1:  2.8, z0: -32.20, z1: -30.40 }, // 断桥中段
    { x0:  15.15, x1:  18.55, y0: -0.7, y1:  1.2, z0: -33.90, z1: -32.10 }, // 断桥搭靠北残墩段
    { x0:  14.85, x1:  18.95, y0: -3.67, y1: -2.77, z0: -26.52, z1: -24.58 }, // 河中主桥墩水下护基（与真实 4.10x1.95 底座精确对齐）
  ];
  const openPassages = [
    { x0:  0.18, x1:  1.48, y0:  0.10, y1:  4.45, z0: -6.15, z1: -2.80 }, // 原建筑 1F->2F 全程净空！
    { x0: -3.18, x1:  0.15, y0:  2.40, y1:  6.85, z0: -5.98, z1: -4.85 }, // 原建筑 2F->3F 靠北墙全程净空！
    { x0:  0.75, x1:  8.20, y0:  4.20, y1:  6.60, z0: -5.50, z1: -3.90 }, // 步行天桥及门洞全程净空！
    { x0: 12.24, x1: 13.52, y0:  0.10, y1:  4.25, z0: -5.70, z1: -0.85 }, // 东侧 1F->2F 净空
    { x0: 11.20, x1: 12.36, y0:  2.35, y1:  6.20, z0: -4.90, z1: -1.60 }, // 东侧 2F->3F 净空
    { x0:  4.25, x1:  8.95, y0: -3.55, y1:  1.95, z0:  8.50, z1: 11.30 },
    { x0: 11.42, x1: 12.24, y0: -3.45, y1: -1.80, z0: 10.65, z1: 12.25 },
    { x0: -5.45, x1: -4.08, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: -1.70, x1: -0.35, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: -7.75, x1: -6.55, y0: -3.95, y1: -1.55, z0: 15.72, z1: 16.88 },
    { x0: -13.98, x1: -12.64, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: -10.20, x1:  -8.86, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: 10.45, x1: 12.35, y0: -4.30, y1: -1.40, z0: -17.60, z1: -6.80 }, // 河岸排水暗渠与书店地下室破损防水门通道！
  ];
  function isFoliageMat(mat) {
    if (!mat) return true;
    if (mat === leafM || mat === glowMushroomMat || mat === glowStemMat || mat === M.moss || mat === M.vine) return true;
    if (mat.color) {
      const hsl = {}; mat.color.getHSL(hsl);
      if (hsl.h > 0.20 && hsl.h < 0.44 && hsl.s > 0.22 && mat !== EM.trainGreen && mat !== EM.boothGreen && mat !== EM.subwayTeal && mat !== EM.roofMetal && mat !== EM.trainSeat) return true;
    }
    return false;
  }
  function overlapsPassage(b) {
    for (const p of openPassages) {
      if (b.max.x > p.x0 && b.min.x < p.x1 && b.max.y > p.y0 && b.min.y < p.y1 && b.max.z > p.z0 && b.min.z < p.z1) {
        if (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 3.6 && (b.max.y - b.min.y) < 3.2) return true;
      }
    }
    return false;
  }
  function buildStaticColliders() {
    world.updateMatrixWorld(true);
    const tmpBox = new T.Box3();
    const skipMats = new Set([M.glass, M.pane, M.ink, glassInk, leafM]);
    for (const root of staticRoots) {
      if (!root) continue;
      const isVegRoot = (typeof vegetation !== 'undefined' && root === vegetation);
      if (typeof cables !== 'undefined' && root === cables) continue; // 图5：垂落电线绝不做实心墙碰撞！
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry || !obj.visible || obj.isLine || obj.isLineSegments || obj.isPoints) return;
        // 跳过 HKProps 公共资产子树：由 HKProps.getWorldColliderBoxes() 在 resolveStaticCircle 中实时提供真中空/动态门碰撞！
        if (obj.userData && obj.userData.propSource) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat || mat.transparent || skipMats.has(mat)) return;
        tmpBox.setFromObject(obj);
        if (tmpBox.isEmpty()) return;
        const sx = tmpBox.max.x - tmpBox.min.x, sy = tmpBox.max.y - tmpBox.min.y, sz = tmpBox.max.z - tmpBox.min.z;
        const isSlenderRoot = (mat === M.root || mat === M.rootDark) && Math.min(sx, sz) < 0.26;
        if (isVegRoot || isFoliageMat(mat) || isSlenderRoot) {
          if (Math.max(sx, sz) > 0.16 && Math.max(sx, sz) < 3.5 && tmpBox.min.y < 6.0) {
            AssetRegistry.foliageZones.push({
              x: (tmpBox.min.x + tmpBox.max.x) * 0.5, y: tmpBox.min.y, z: (tmpBox.min.z + tmpBox.max.z) * 0.5,
              r: Math.max(0.45, Math.min(1.1, Math.max(sx, sz) * 0.55)),
            });
          }
          return;
        }
        if (sy < 0.34 || (sx * sy * sz) < 0.012) return; // 跳过所有水平楼板与地砖，绝不卡楼梯头顶！
        if (tmpBox.min.y > 5.8 && sy < 0.78) return; // [v69] 跳过 3F 以上高空铁皮檐条/檩条，避免浮空大蓝盒
        if (sx > 8.5 && sz > 8.5) return;
        if (tmpBox.min.y < -4.42 && tmpBox.max.y < -4.22) return;
        if (overlapsPassage(tmpBox)) return;
        staticBoxes.push({ x0: tmpBox.min.x, x1: tmpBox.max.x, y0: tmpBox.min.y, y1: tmpBox.max.y, z0: tmpBox.min.z, z1: tmpBox.max.z });
      });
    }
    for (const [fx, fy, fz, fr] of [
      [-4.8, 0.1, 11.2, 1.4], [-1.5, 0.1, 13.8, 1.5], [1.2, 0.1, 12.2, 1.3], [-5.2, 0.1, 15.6, 1.5],
      [5.1, 0.14, 15.5, 0.9], [9.8, 0.14, 16.0, 0.9], [14.5, 0.1, 11.8, 1.0],
      [-4.8, -3.32, 12.9, 0.9], [1.9, -3.32, 12.8, 0.9], [-4.9, -4.1, -4.9, 1.0], [8.5, -4.2, -5.5, 1.0]
    ]) AssetRegistry.foliageZones.push({ x: fx, y: fy, z: fz, r: fr });
  }

    // [Class 39] 按资产真实世界碰撞包围盒粗筛，兼容原点挂载的复合资产（石阶/观景台/拜殿等 pr.position=(0,0,0)）
  const _propRootNear = (pr, qx, qz, pad) => {
      if (!pr || !pr.userData) return false;
      let wb = pr.userData.__hkWorldColSpan;
      if (!wb && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
        const tmp = [];
        window.HKProps.getWorldColliders(pr, tmp);
        if (tmp.length) {
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (let i = 0; i < tmp.length; i++) {
            const tc = tmp[i];
            if (tc.x0 < x0) x0 = tc.x0; if (tc.x1 > x1) x1 = tc.x1;
            if (tc.z0 < z0) z0 = tc.z0; if (tc.z1 > z1) z1 = tc.z1;
          }
          if (Number.isFinite(x0)) wb = pr.userData.__hkWorldColSpan = { x0, x1, z0, z1 };
        }
      }
      if (wb) return qx >= wb.x0 - pad && qx <= wb.x1 + pad && qz >= wb.z0 - pad && qz <= wb.z1 + pad;
      return Math.abs(pr.position.x - qx) <= pad && Math.abs(pr.position.z - qz) <= pad;
    };
  function getFloorHeight(x, z, curY, forDynamicProp = false) {
    if (window.HikarizakaZoneAPI) {
      const extY = window.HikarizakaZoneAPI.queryFloorHeight(x, z, curY);
      if (extY !== null) return extY;
    }
    // 书店地下室登上圆形排水涵管的 3 级平滑石阶过渡 (x: 10.65..12.15, z: -7.25..-5.95)
    if (curY < -1.35 && x >= 10.65 && x <= 12.15 && z >= -7.25 && z <= -5.95) {
      const st = clamp((-5.95 - z) / 1.25, 0, 1);
      return mix(-4.25, -2.95, st);
    }
    if (x > 19.45 && typeof window.__eastFloorY === 'function') {
      return window.__eastFloorY(x, z, curY);
    }
    if (z < -7.25 && typeof window.__northFloorY === 'function') {
      return window.__northFloorY(x, z, curY);
    }
    // [双节地铁统一地板与车顶分层] 覆盖第1节、贯通幌(-7.56..-6.76)与第2节车厢，彻底消除跨界与进门瞬移！
    if (x >= -15.25 && x <= 1.00 && z >= 15.05 && z <= 17.88) {
      if (curY < -2.05) return -3.76;
      if (x <= -7.45) {
        const inHatchHole = (x >= -13.84 && x <= -12.90 && z >= 15.84 && z <= 16.76);
        const hatchOpen = !!(window.__hatchSystem && window.__hatchSystem.isOpen);
        if (inHatchHole && hatchOpen) return -3.76;
        return -1.48;
      }
    }
    const cands = [];
    if (x < -7.25 && typeof window.__westTerrainY === 'function') {
      if (curY < -2.10) {
        if (z < 1.35) return -4.24;
        if (z > 7.65) return z < 14.62 ? -3.35 : -4.24;
      }
      if (x >= -13.15 && x <= -10.70 && z >= 10.15 && z <= 13.65 && curY >= 1.9) cands.push(2.52);
      // [Class 46] 严禁在西山提前 return 跳过下方 HKProps.queryClimbableTopY：推入 cands 以统一承托石阶/拜殿台阶/岩石！
      cands.push(window.__westTerrainY(x, z));
    }
    const inSubHole = (x > 4.35 && x < 8.85 && z > 8.55 && z < 11.25);
    if (!inSubHole && x > -7.2 && x < 19.4 && z > -7.2 && z < 17.9) {
      const inOrigWater = (x > 1.65 && x < 5.35 && z > 3.70 && z < 6.10);
      const inEastWater = (x > 7.55 && x < 14.25 && z > 3.30 && z < 6.60 && inPolygon(x, z, roadPuddlePoly));
      // [v70] 东延积水池旧木板小桥（中心 7.75, 4.75, yaw=+0.24, 逆旋转 -0.24）全跨度平滑踏面高度
      const pbdx = x - 7.75, pbdz = z - 4.75;
      const pblx = pbdx * 0.971338 - pbdz * 0.237703, pblz = pbdx * 0.237703 + pbdz * 0.971338;
      const onPlankBridge = (Math.abs(pblx) <= 1.32 && Math.abs(pblz) <= 0.44);
      const onNorthSidewalk = (z >= 1.18 && z <= 2.08 && x > -7.2 && x < 14.55);
      const onSouthSidewalk = (z >= 7.18 && z <= 9.05 && x > -7.2 && x < 19.4);
      if (onPlankBridge) cands.push(0.13);
      else if (inOrigWater) cands.push(-0.26);
      else if (inEastWater) cands.push(-0.12);
      else if (onNorthSidewalk || onSouthSidewalk) cands.push(0.155);
      else cands.push(0.08);
    }
    // [v68] 桥墩区可跳上顶面：水泥管顶(1.27)、北段木枕木垛(0.27)、过渡区公园木长椅座面(0.46)
    if (x >= 14.02 && x <= 15.98 && z >= 13.10 && z <= 15.02 && curY >= 0.85) cands.push(1.27);
    if (x >= 15.60 && x <= 17.16 && z >= -3.92 && z <= -2.44 && curY >= 0.08) cands.push(0.27);
    if (x >= 11.72 && x <= 13.18 && z >= 10.80 && z <= 11.50 && curY >= 0.26) cands.push(0.46);
    if (inSubHole) cands.push(mix(0.05, -3.35, clamp((x - 4.45) / 4.25, 0, 1)));
    if (x > -6.18 && x < 1.56 && z > -6.20 && z < 1.30) {
      cands.push(0.34);
      // 严密无缝：楼梯斜坡直抵墙体边界，彻底杜绝从楼梯与墙面缝隙滑落！
      const inH1 = (x > 0.42 && x < 1.32 && z > -5.70 && z < -3.45);
      const inH2 = (x > -2.80 && x < -0.35 && z > -5.85 && z < -5.00);
      if (!inH1) cands.push(2.65);
      if (!inH2 && z < -1.2) cands.push(4.99);
      if (!forDynamicProp && x > 0.22 && x < 1.56 && z <= -2.75 && z >= -6.22) cands.push(mix(0.35, 2.66, clamp((-3.16 - z) / 2.65, 0, 1)));
      if (!forDynamicProp && x <= 0.35 && x >= -3.45 && z > -6.22 && z < -4.72) cands.push(mix(2.68, 5.00, clamp((-0.15 - x) / 2.65, 0, 1)));
    }
    if (z > -5.55 && z < -3.95) {
      if (x >= 0.65 && x <= 1.60) cands.push(mix(4.99, 4.38, clamp((x - 0.85) / 0.60, 0, 1)));
      if (x >= 1.40 && x <= 8.15) cands.push(4.38);
    }
    if (x > 7.75 && x < 13.70 && z > -6.20 && z < 1.20) {
      const inHatch = (x > 12.50 && x < 13.30 && z > -5.45 && z < -4.75);
      if (!inHatch) cands.push(0.34);
      // 严密无缝：楼板洞口略收紧、楼梯斜坡四向宽容重叠 +0.25m 直抵墙内，绝不从楼梯与墙体缝隙掉落！
      const inES2 = (x > 12.44 && x < 13.36 && z > -4.00 && z < -1.40);
      const inES3 = (x > 11.38 && x < 12.24 && z > -4.45 && z < -2.05);
      if (!inES2 && z < -0.10) cands.push(2.48);
      if (!inES3 && z < -1.25) cands.push(4.38);
      if (!forDynamicProp && x > 12.25 && x < 13.68 && z <= -0.75 && z >= -4.60) cands.push(mix(0.32, 2.49, clamp((-1.10 - z) / 2.95, 0, 1)));
      if (!forDynamicProp && x > 11.15 && x < 12.45 && z <= -1.45 && z >= -5.10) cands.push(mix(2.48, 4.39, clamp((-1.80 - z) / 2.68, 0, 1)));
    }
    if (z > 7.75 && z < 14.62 && x > -7.15 && x < 19.35) cands.push(-3.35);
    if (z >= 14.62 && z < 17.90 && x > -7.15 && x < 19.35) {
      cands.push(-4.22);
      if (x > -6.75 && x < 0.95 && z > 15.18 && z < 17.42) cands.push(-3.76);
    }
    if (x > -7.10 && x < -0.45 && z > -7.10 && z < 1.25) cands.push(-4.26);
    if (x > 8.15 && x < 13.40 && z > -7.10 && z < 0.96) cands.push(-4.22);
    // [v3.2] 公共资产库 climbable 踏面支撑（长椅/矮桌/箱顶/排水篦子/枕木可真实踩上站立！）
    if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function') {
      const climbCols = [];
      const pbFloor = window.HKRuntime && window.HKRuntime.physicsBridge;
      if (pbFloor && typeof pbFloor.collectWorldColliders === 'function') {
        pbFloor.collectWorldColliders(climbCols, { nearX: x, nearZ: z, maxDist: 4.5, excludeDynamic: true });
      } else {
        for (const pr of window.__HIKARI_PROP_COLLIDER_ROOTS) {
          if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
          if (!_propRootNear(pr, x, z, 4.5)) continue;
          window.HKProps.getWorldColliders(pr, climbCols);
        }
      }
      if (climbCols.length) {
        const onWestSidewalk = (x >= -9.05 && x <= -7.25 && z >= 6.2 && z <= 17.8 && curY < 0.95);
        const maxStepClimb = onWestSidewalk ? 0.36 : 0.52;
        const topY = window.HKProps.queryClimbableTopY(x, z, curY, maxStepClimb, climbCols);
        if (topY > -5.0 && (!onWestSidewalk || topY <= curY + 0.42)) cands.push(topY);
      }
    }
    let best = -5.5;
    for (const h of cands) if (h <= curY + 0.48 && h > best) best = h;
    return best > -5.0 ? best : (cands.length ? Math.min(...cands) : 0.08);
  }

  function resolveStaticCircle(ent, r, yBase, height) {
    const py0 = yBase + 0.28, py1 = yBase + height;
    let hit = false, hitNx = 0, hitNz = 0;
    const dynPropCols = [];
    const nearTriggers = [];
    const pbStat = window.HKRuntime && window.HKRuntime.physicsBridge;
    if (pbStat && typeof pbStat.collectWorldColliders === 'function') {
      pbStat.collectWorldColliders(dynPropCols, { nearX: ent.x, nearZ: ent.z, maxDist: 5.5, excludeDynamic: true, triggersOut: nearTriggers });
    } else if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      for (const pr of window.__HIKARI_PROP_COLLIDER_ROOTS) {
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        if (!_propRootNear(pr, ent.x, ent.z, 5.5)) continue;
        window.HKProps.getWorldColliders(pr, dynPropCols);
        if (typeof window.HKProps.getWorldTriggers === 'function') window.HKProps.getWorldTriggers(pr, nearTriggers);
      }
    }
    // [Class 53] 与资产工坊 fp_foliage.js 100% 统一：软植被 trigger 仅施加平滑穿行阻尼 + GPU 落叶/菌菇微震（绝不倾斜整株 root.rotation！）
    let foliageMult = 1.0;
    let touchedBrushDrop = false;
    let touchedMushroom = null;
    if (nearTriggers.length) {
      for (let i = 0; i < nearTriggers.length; i++) {
        const tc = nearTriggers[i];
        if (py1 <= tc.y0 || yBase >= tc.y1) continue;
        if (ent.x + r < tc.x0 || ent.x - r > tc.x1 || ent.z + r < tc.z0 || ent.z - r > tc.z1) continue;
        const tid = tc.id || '';
        if (tid.includes('rose')) { foliageMult = Math.min(foliageMult, 0.65); touchedBrushDrop = true; }
        else if (tid.includes('shrub')) { foliageMult = Math.min(foliageMult, 0.68); touchedBrushDrop = true; }
        else if (tid.includes('susuki') || tid.includes('reed')) { foliageMult = Math.min(foliageMult, 0.78); }
        else if (tid.includes('fern') || tid.includes('grass') || tid.includes('vines')) { foliageMult = Math.min(foliageMult, 0.86); }
        else if (tid.includes('dandelion')) { foliageMult = Math.min(foliageMult, 0.90); touchedBrushDrop = true; }
        else if (tid.includes('mushroom')) { foliageMult = Math.min(foliageMult, 0.92); touchedMushroom = tc; }
      }
    }
    ent._foliageMoveMult = foliageMult;
    ent._touchedBrushDrop = touchedBrushDrop;
    ent._touchedMushroom = touchedMushroom;
    const testBoxes = (list) => {
      for (const c of list) {
        if (py1 <= c.y0 || py0 >= c.y1) continue;
        const cx = clamp(ent.x, c.x0, c.x1), cz = clamp(ent.z, c.z0, c.z1);
        const dx = ent.x - cx, dz = ent.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          hit = true;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const nx = dx / d, nz = dz / d;
            ent.x += nx * (r - d); ent.z += nz * (r - d);
            hitNx = nx; hitNz = nz;
          } else {
            const ox0 = ent.x - c.x0, ox1 = c.x1 - ent.x, oz0 = ent.z - c.z0, oz1 = c.z1 - ent.z;
            const m = Math.min(ox0, ox1, oz0, oz1);
            if (m === ox0)      { ent.x = c.x0 - r; hitNx = -1; hitNz = 0; }
            else if (m === ox1) { ent.x = c.x1 + r; hitNx =  1; hitNz = 0; }
            else if (m === oz0) { ent.z = c.z0 - r; hitNx =  0; hitNz = -1; }
            else                { ent.z = c.z1 + r; hitNx =  0; hitNz =  1; }
          }
        }
      }
    };
    for (let pass = 0; pass < 2; pass++) {
      testBoxes(staticBoxes);
      if (dynPropCols.length && window.HKProps && typeof window.HKProps.resolveCircleAgainstColliders === 'function') {
        const pr = window.HKProps.resolveCircleAgainstColliders(ent, r, py0, py1, dynPropCols);
        if (pr.hit) { hit = true; hitNx = pr.nx; hitNz = pr.nz; }
      }
    }
    return { hit, nx: hitNx, nz: hitNz };
  }

  // 4B. 3D 刚体对象列表与 8 顶点 OBB 冲量解算器
  // 楼梯禁物区（仅拦动态家具/道具，绝不拦角色上下楼梯与穿行楼梯下方！）
  const stairNoPropBoxes = [
    { x0:  0.22, x1:  1.56, y0: 0.25, y1: 2.65, z0: -6.10, z1: -3.05 }, // 老楼 1F->2F
    { x0: -3.10, x1:  0.15, y0: 2.55, y1: 5.05, z0: -6.05, z1: -4.85 }, // 老楼 2F->3F
    { x0: 12.32, x1: 13.55, y0: 0.25, y1: 2.52, z0: -4.25, z1: -0.96 }, // 东楼 1F->2F
    { x0: 11.22, x1: 12.38, y0: 2.40, y1: 4.42, z0: -4.65, z1: -1.66 }, // 东楼 2F->3F
  ];
  const _bodyUpW = new T.Vector3();
  function resolveCircleAgainstList(ent, r, py0, py1, list) {
    let hit = false, hitNx = 0, hitNz = 0;
    for (const c of list) {
      if (py1 <= c.y0 || py0 >= c.y1) continue;
      const cx = clamp(ent.x, c.x0, c.x1), cz = clamp(ent.z, c.z0, c.z1);
      const dx = ent.x - cx, dz = ent.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        hit = true;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const nx = dx / d, nz = dz / d;
          ent.x += nx * (r - d); ent.z += nz * (r - d);
          hitNx = nx; hitNz = nz;
        } else {
          const ox0 = ent.x - c.x0, ox1 = c.x1 - ent.x, oz0 = ent.z - c.z0, oz1 = c.z1 - ent.z;
          const m = Math.min(ox0, ox1, oz0, oz1);
          if (m === ox0)      { ent.x = c.x0 - r; hitNx = -1; hitNz = 0; }
          else if (m === ox1) { ent.x = c.x1 + r; hitNx =  1; hitNz = 0; }
          else if (m === oz0) { ent.z = c.z0 - r; hitNx =  0; hitNz = -1; }
          else                { ent.z = c.z1 + r; hitNx =  0; hitNz =  1; }
        }
      }
    }
    return { hit, nx: hitNx, nz: hitNz };
  }
  function resolveBodyStatic(b) {
    const pos = b.obj.position;
    let hit = false, hitNx = 0, hitNz = 0;
    const probePoint = (px, pz, rad, yBase, height) => {
      const ent = { x: px, z: pz };
      const r1 = resolveStaticCircle(ent, rad, yBase, height);
      const r2 = resolveCircleAgainstList(ent, rad, yBase + 0.05, yBase + height, stairNoPropBoxes);
      const dx = ent.x - px, dz = ent.z - pz;
      if (r1.hit || r2.hit) {
        pos.x += dx; pos.z += dz;
        hit = true;
        if (r2.hit) { hitNx = r2.nx; hitNz = r2.nz; }
        else { hitNx = r1.nx; hitNz = r1.nz; }
      }
    };
    if (b.mode === 'tippable' && b.tipped && b.cy > 0.05) {
      // 翻倒家具沿真实机身长轴做 3 点防穿模检测（杜绝脚部或桌面插进墙面/楼梯！）
      b.obj.updateMatrix();
      _bodyUpW.set(0, 1, 0).applyEuler(b.obj.rotation).normalize();
      const bodyLen = Math.max(b.hy * 1.9, b.cy * 1.95);
      const sideR = Math.max(0.14, Math.min(b.hx, b.hz) + 0.03);
      for (const frac of [0.06, 0.50, 0.94]) {
        probePoint(pos.x + _bodyUpW.x * bodyLen * frac, pos.z + _bodyUpW.z * bodyLen * frac, sideR, pos.y - 0.16, sideR * 2 + 0.24);
      }
    } else {
      const effR = Math.max(b.r, Math.max(b.hx, b.hz) * 0.95);
      probePoint(pos.x, pos.z, effR, pos.y - 0.16, Math.max(0.28, b.hy * 2 + 0.22));
    }
    return { hit, nx: hitNx, nz: hitNz };
  }

  const bodies = [];
  const tmpV = new T.Vector3(), tmpC = new T.Vector3(), tmpQ = new T.Quaternion();
  const _slopeUp = new T.Vector3(0, 1, 0), _slopeN = new T.Vector3(0, 1, 0), _slopeQ = new T.Quaternion();
  function getFloorNormal(x, z, curY, out) {
    const eps = 0.16;
    const hC = getFloorHeight(x, z, curY, true);
    let hXp = getFloorHeight(x + eps, z, curY, true);
    let hXm = getFloorHeight(x - eps, z, curY, true);
    let hZp = getFloorHeight(x, z + eps, curY, true);
    let hZm = getFloorHeight(x, z - eps, curY, true);
    if (Math.abs(hXp - hC) > 0.35) hXp = hC;
    if (Math.abs(hXm - hC) > 0.35) hXm = hC;
    if (Math.abs(hZp - hC) > 0.35) hZp = hC;
    if (Math.abs(hZm - hC) > 0.35) hZm = hC;
    const n = out || new T.Vector3();
    n.set(-(hXp - hXm) / (2 * eps), 1, -(hZp - hZm) / (2 * eps)).normalize();
    return n;
  }
  const cornerSigns = [
    [-1,-1,-1],[1,-1,-1],[-1,1,-1],[1,1,-1],
    [-1,-1, 1],[1,-1, 1],[-1,1, 1],[1,1, 1]
  ];

  function addBody(obj, opts = {}) {
    if (!obj || (obj.userData && obj.userData.__hkStaticPreferred)) return null;
    // [Single-Engine Ownership] 载具/桌面/容器已由 HKProps 对应专用物理引擎统一驱动，严禁 Physics3D 重复接管导致双引擎互殴
    if (obj.userData && (obj.userData.__vehiclePhysics || obj.userData.__tabletopPhysics || obj.userData.__containerPhysics)) return null;
    if (obj.userData && obj.userData.__hkPhysBody) return obj.userData.__hkPhysBody;
    obj.userData = obj.userData || {};
    obj.userData.__hkDynamicBody = true;
    obj.userData.noMerge = true;
    // 若父节点存在非单位世界变换，先无损重挂至 dynProps（世界坐标系），防止 Physics3D 按世界坐标读写局部 position 导致瞬移
    if (typeof dynProps !== 'undefined' && dynProps && obj.parent && obj.parent !== dynProps && obj.parent !== scene) {
      obj.parent.updateMatrixWorld(true);
      const pe = obj.parent.matrixWorld && obj.parent.matrixWorld.elements;
      const nonIdentity = pe && (
        Math.abs(pe[12]) > 1e-4 || Math.abs(pe[13]) > 1e-4 || Math.abs(pe[14]) > 1e-4 ||
        Math.abs(pe[0] - 1) > 1e-4 || Math.abs(pe[5] - 1) > 1e-4 || Math.abs(pe[10] - 1) > 1e-4
      );
      if (nonIdentity && typeof dynProps.attach === 'function') {
        dynProps.updateMatrixWorld(true);
        dynProps.attach(obj);
      }
    }
    if (typeof obj.traverse === 'function') {
      obj.traverse((ch) => { if (ch && ch.userData) { ch.userData.noMerge = true; ch.userData.__hkDynamicBody = true; } });
    }
    // 计算物体局部半尺寸与重心偏移（支持 pivot 在底部的模型！）
    const b = {
      obj,
      name: opts.name || '物件',
      hx: opts.hx ?? 0.25, hy: opts.hy ?? 0.25, hz: opts.hz ?? 0.25,
      cy: opts.cy ?? 0, // 局部几何中心 Y 偏移（如果 pivot 在脚底，cy = hy）
      r: opts.r ?? Math.hypot(opts.hx ?? 0.25, opts.hz ?? 0.25) * 0.85,
      mass: opts.mass ?? 1.0,
      density: opts.density ?? (opts.buoyant ? 0.60 : (opts.matType === 'wood' ? 0.68 : (opts.matType === 'book' || opts.matType === 'paper' ? 0.55 : (opts.matType === 'can' ? 0.82 : 2.1)))),
      restitution: opts.restitution ?? 0.22,
      friction: opts.friction ?? 0.85,
      matType: opts.matType || 'wood',
      buoyant: opts.buoyant ?? (opts.density !== undefined ? opts.density < 1.0 : (opts.matType === 'wood' || opts.matType === 'book' || opts.matType === 'paper' || opts.matType === 'can')),
      isBike: opts.isBike ?? false,
      mode: opts.mode || (opts.isBike ? 'bike' : 'upright'), // 'upright' | 'tippable' | 'tumble' | 'bike'
      restEuler: opts.restEuler || [0, 0], // tumble 落地平放目标 [rx, rz]（例如立式书本/瓶罐为 [Math.PI/2, 0]）
      restHy: opts.restHy ?? (opts.hy ?? 0.25),
      pivotOffsetY: opts.pivotOffsetY ?? 0,
      tipThreshold: opts.tipThreshold ?? 1.05,
      onTip: opts.onTip || null,
      _tipFired: false,
      yaw: obj.rotation.y || 0,
      vyaw: 0,
      rockX: 0, rockZ: 0, vRockX: 0, vRockZ: 0,
      tipped: false, tipAngle: 0, tipVel: 0, tipAxisX: 0, tipAxisZ: 1,
      bikeRoll: 0, bikeRollVel: 0,
      vel: new T.Vector3(),
      angVel: new T.Vector3(),
      held: false,
      sleeping: true,
      inWater: false,
      soundCD: 0,
      onHitDevice: opts.onHitDevice || null,
    };
    obj.userData.__hkPhysBody = b;
    bodies.push(b);
    return b;
  }

  function wake(b) { b.sleeping = false; }

  function applyImpulse(b, ix, iy, iz, tx = 0, ty = 0, tz = 0) {
    if (b.held) return;
    b.sleeping = false;
    const invM = 1 / b.mass;
    b.vel.x += ix * invM; b.vel.y += iy * invM; b.vel.z += iz * invM;
    b.angVel.x = clamp(b.angVel.x + tx * invM, -9, 9);
    b.angVel.y = clamp(b.angVel.y + ty * invM, -9, 9);
    b.angVel.z = clamp(b.angVel.z + tz * invM, -9, 9);
  }

  function step(dt, t, onWorldImpact) {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.soundCD > 0) b.soundCD -= dt;
      if (b.held || b.sleeping) continue;

      const pos = b.obj.position;
      const wz = AssetRegistry.queryWater(pos.x, pos.y + b.cy - b.hy * 0.4, pos.z);
      const nowInWater = !!(wz && (pos.y + b.cy - b.hy) <= wz.y + 0.04);

      // 首次落水触发水花、涟漪、扑通声与洞穴惊鱼！
      if (nowInWater && !b.inWater) {
        const impactSpd = Math.abs(b.vel.y) + Math.hypot(b.vel.x, b.vel.z) * 0.4;
        if (impactSpd > 0.65) {
          VFXSystem.spawnWaterRipple(pos.x, wz.y, pos.z, clamp(2.8 + impactSpd * 0.6, 2.8, 5.5));
          VFXSystem.spawnSplash(pos.x, wz.y, pos.z, clamp(Math.floor(4 + impactSpd * 2), 4, 10));
          AudioEngine.splash(impactSpd * 0.35, pos);
          if (onWorldImpact) onWorldImpact('water', pos, b);
        }
      }
      b.inWater = nowInWater;

      // 1) 全场景统一重力与阿基米德浮力（基于物体密度：木/书/纸/空罐自动悬浮，金属/石/陶自动沉底并受水阻！）
      if (nowInWater) {
        const sub = clamp((wz.y - (pos.y + b.cy - b.hy)) / (b.hy * 2 + 0.06), 0, 1.35);
        const dens = Math.max(0.28, b.density || 1.2);
        const buoyAcc = (13.2 / dens) * sub;
        b.vel.y += (-13.2 + buoyAcc) * dt;
        b.vel.multiplyScalar(Math.exp((b.buoyant ? -2.9 : -3.6) * dt));
        b.angVel.multiplyScalar(Math.exp(-3.2 * dt));
        if (b.buoyant && sub > 0.12) {
          b.angVel.x += Math.sin(t * 2.2 + i * 1.7) * 0.24 * dt;
          b.angVel.z += Math.cos(t * 1.8 + i * 1.3) * 0.20 * dt;
          b.vRockX += Math.sin(t * 2.1 + i * 1.7) * 1.35 * dt;
          b.vRockZ += Math.cos(t * 1.7 + i * 2.1) * 1.15 * dt;
          b.vel.x += Math.sin(t * 0.8 + i) * 0.08 * dt;
        }
      } else {
        b.vel.y -= 13.5 * dt;
      }

      // 2) 位置与四元数旋转积分（扩展至全图含北侧河道，任意丢入河中的物体均参与物理浮沉！）
      const _maxWorldZ = (pos.x >= 19.55) ? 25.05 : 17.75;
      pos.x = clamp(pos.x + b.vel.x * dt, -19.50, 35.10);
      pos.z = clamp(pos.z + b.vel.z * dt, -33.80, _maxWorldZ);
      pos.y += b.vel.y * dt;

      if (b.isBike) {
        // [v3.0] 同源切平面正交基各向异性库仑摩擦 + 侧偏角耦合
        if (window.HKPhysicsKernel && Math.abs(b.bikeRoll) < 0.35 && b.onGround) {
          const af = window.HKPhysicsKernel.stepAnisotropicFriction(
            { vx: b.vel.x, vz: b.vel.z, omega: b.angVel.y, yaw: b.obj.rotation.y },
            dt,
            { muRoll: 0.145, muLat: 0.48, slipCoupling: 0.45, stickSpeed: 0.015 }
          );
          b.vel.x = af.vx; b.vel.z = af.vz; b.angVel.y = af.omega;
        }
        // 自行车：绕 Y 转向 + 绕局部 X 轴（车身纵轴）顺滑侧倒，绝不乱转或倒立！
        b.obj.rotation.order = 'YXZ';
        b.obj.rotation.y += b.angVel.y * dt;
        if (Math.abs(b.bikeRoll) > 0.28) b.bikeRollVel += Math.sign(b.bikeRoll) * 7.5 * dt;
        b.bikeRollVel *= Math.exp(-4.0 * dt);
        b.bikeRoll = clamp(b.bikeRoll + b.bikeRollVel * dt, -1.32, 1.32);
        b.obj.rotation.x = b.bikeRoll;
        b.obj.rotation.z = 0;
        const gnd = getFloorHeight(pos.x, pos.z, pos.y + 0.25, true);
        const minBikeY = gnd + 0.14 + (1 - Math.abs(b.bikeRoll) / 1.32) * 0.13;
        if (pos.y <= minBikeY) {
          if (b.vel.y < -1.2 && b.soundCD <= 0) { AudioEngine.impact('metal', Math.abs(b.vel.y) * 0.25, pos); b.soundCD = 0.45; }
          pos.y = minBikeY; b.vel.y = 0;
          const hSpd = Math.hypot(b.vel.x, b.vel.z);
          if (hSpd > 0.0001) {
            const decel = (Math.abs(b.bikeRoll) > 0.5 ? 11.5 : 4.5) * dt;
            const nSpd = Math.max(0, hSpd - decel) * Math.exp(-3.5 * dt);
            if (nSpd < 0.05) { b.vel.x = 0; b.vel.z = 0; }
            else { b.vel.x *= nSpd / hSpd; b.vel.z *= nSpd / hSpd; }
          }
          b.angVel.y *= Math.exp(-7.5 * dt);
        }
      } else if (b.mode === 'upright' || b.mode === 'tippable') {
        // 稳定家具/箱篓与可撞翻的桌椅/高脚凳/垃圾桶：真实库仑干摩擦 + 利落 90° 侧倒 + 撞翻倾倒回调！
        b.yaw += b.angVel.y * dt;
        b.angVel.y *= Math.exp(-10.0 * dt);
        const gnd = getFloorHeight(pos.x, pos.z, pos.y + b.cy + 0.15, true);
        const restY = gnd + (b.cy === 0 ? b.hy : 0.008);
        const sideY = gnd + Math.min(b.hx, b.hz) + 0.012;
        const contactY = (b.mode === 'tippable' && b.tipped) ? Math.max(restY, sideY) : restY;
        if (pos.y <= contactY + 0.025) {
          if (b.vel.y < -1.0 && b.soundCD <= 0) { AudioEngine.impact(b.matType, Math.abs(b.vel.y) * 0.22, pos); b.soundCD = 0.45; }
          pos.y = contactY; b.vel.y = 0;
          const onFrozenPond = (typeof WorldState !== 'undefined' && WorldState.iceThickness > 0.55 && pos.y > -0.35 && pos.y < 0.25 && pos.x > 1.5 && pos.x < 14.4 && pos.z > 3.2 && pos.z < 6.7);
          const onThickSnow = (typeof WorldState !== 'undefined' && WorldState.snowDepth > 0.45 && pos.y > -0.2);
          const isWet = (typeof WorldState !== 'undefined' && WorldState.wetness > 0.3);
          const baseMu = onFrozenPond ? 0.14 : (onThickSnow ? 1.35 : (isWet ? 0.65 : 0.95));
          const mu = (b.mode === 'tippable' && b.tipped) ? baseMu * 1.15 : baseMu;
          const hSpd = Math.hypot(b.vel.x, b.vel.z);
          if (hSpd > 0.0001) {
            const nextSpd = Math.max(0, hSpd - mu * 13.5 * dt) * Math.exp(-5.0 * dt);
            if (nextSpd < 0.06) { b.vel.x = 0; b.vel.z = 0; }
            else { const sc = nextSpd / hSpd; b.vel.x *= sc; b.vel.z *= sc; }
          }
        }
        if (b.mode === 'tippable' && b.tipped) {
          if (!b._tipFired) {
            b._tipFired = true;
            if (typeof b.onTip === 'function') b.onTip(b, -b.tipAxisZ, b.tipAxisX);
          }
          // 干脆利落地倒平至 90°（Math.PI/2），绝不卡在奇怪半斜角！
          b.tipAngle = mix(b.tipAngle, Math.PI * 0.5, Math.min(1, dt * 9.5));
          b.obj.rotation.order = 'YXZ';
          b.obj.rotation.set(b.tipAxisX * b.tipAngle, b.yaw, b.tipAxisZ * b.tipAngle);
          if (pos.y < sideY) { pos.y = sideY; if (b.vel.y < 0) b.vel.y = 0; }
        } else {
          // 轻微受推晃动后弹簧自动回正至 0° 稳稳四脚着地！
          b.vRockX += (-38.0 * b.rockX - 8.5 * b.vRockX) * dt;
          b.vRockZ += (-38.0 * b.rockZ - 8.5 * b.vRockZ) * dt;
          b.rockX = clamp(b.rockX + b.vRockX * dt, -0.26, 0.26);
          b.rockZ = clamp(b.rockZ + b.vRockZ * dt, -0.26, 0.26);
          b.obj.rotation.order = 'YXZ';
          b.obj.rotation.set(b.rockX, b.yaw, b.rockZ);
        }
      } else {
        // 小型抛掷物（书本/瓶罐/桶盖/玻璃罩/工具/井盖）：空中自由翻滚，落地按真实物理平放 + 强干摩擦刹停！
        const gnd = getFloorHeight(pos.x, pos.z, pos.y + 0.22, true);
        const restY = gnd + (b.restHy ?? b.hy) + (b.pivotOffsetY ?? 0) + 0.004;
        if (pos.y > restY + 0.025) {
          const airDamp = Math.exp(-0.9 * dt);
          b.vel.x *= airDamp; b.vel.z *= airDamp;
          const wLen = b.angVel.length();
          if (wLen > 0.001) {
            tmpV.copy(b.angVel).divideScalar(wLen);
            tmpQ.setFromAxisAngle(tmpV, wLen * dt);
            b.obj.quaternion.premultiply(tmpQ).normalize();
          }
        } else {
          if (b.vel.y < -1.15) {
            const impactSpd = -b.vel.y;
            b.vel.y = impactSpd * (b.restitution * 0.65);
            if (impactSpd > 1.2 && b.soundCD <= 0) { AudioEngine.impact(b.matType, impactSpd * 0.24, pos); b.soundCD = 0.38; }
          } else {
            b.vel.y = 0;
          }
          pos.y = restY;
          // 真实地形法线坡度重力 + 库仑干摩擦（斜坡滚落 + 平地稳停，绝不悬空或卡平！）
          const sn = getFloorNormal(pos.x, pos.z, pos.y + 0.22, _slopeN);
          const isRoller = !!(b.restEuler && Math.abs(b.restEuler[0]) > 0.5);
          if (sn.y < 0.992) {
            b.vel.x += sn.x * sn.y * 13.5 * dt;
            b.vel.z += sn.z * sn.y * 13.5 * dt;
          }
          const hSpd = Math.hypot(b.vel.x, b.vel.z);
          if (hSpd > 0.0001) {
            const mu = isRoller ? 0.58 : (b.matType === 'can' ? 0.78 : (b.matType === 'metal' ? 0.88 : 0.95));
            const nextSpd = Math.max(0, hSpd - mu * 13.5 * sn.y * dt) * Math.exp(-5.8 * dt);
            if (nextSpd < 0.06) { b.vel.x = 0; b.vel.z = 0; }
            else { const sc = nextSpd / hSpd; b.vel.x *= sc; b.vel.z *= sc; }
          }
          b.angVel.multiplyScalar(Math.exp(-14.0 * dt));
          // 落地按物体真实大面姿态平放并贴合地形坡面法线（瓶罐/保温杯侧倒贴坡，绝不立着静止！）
          const curEuler = new T.Euler().setFromQuaternion(b.obj.quaternion, 'YXZ');
          const rx = (b.restEuler && b.restEuler[0]) || 0;
          const rz = (b.restEuler && b.restEuler[1]) || 0;
          const flatQ = new T.Quaternion().setFromEuler(new T.Euler(rx, curEuler.y, rz, 'YXZ'));
          if (sn.y < 0.9995) {
            _slopeQ.setFromUnitVectors(_slopeUp, sn);
            flatQ.premultiply(_slopeQ);
          }
          b.obj.quaternion.slerp(flatQ, Math.min(1, dt * 14.0));
          b._settleErr = 1 - Math.abs(b.obj.quaternion.dot(flatQ));
        }
      }

      // 3) 静态墙面 + HKProps + 楼梯禁物区 多点防穿模碰撞反弹
      const wRes = resolveBodyStatic(b);
      if (wRes.hit) {
        const vn = b.vel.x * wRes.nx + b.vel.z * wRes.nz;
        if (vn < 0) {
          const j = -(1 + b.restitution * 0.7) * vn;
          b.vel.x += wRes.nx * j; b.vel.z += wRes.nz * j;
          b.angVel.y += (wRes.nx * b.vel.z - wRes.nz * b.vel.x) * 0.7;
          if (Math.abs(vn) > 1.0 && b.soundCD <= 0) {
            AudioEngine.impact(b.matType, Math.abs(vn) * 0.25, pos);
            b.soundCD = 0.18;
          }
        }
      }

      // 4) 高速抛射物命中世界机关回调（砸车报警、砸贩卖机掉饮料、砸钢琴出音符、砸秋千荡起！）
      const spd = b.vel.length();
      if (spd > 1.2 && onWorldImpact) onWorldImpact('projectile', pos, b);

      // 5) 静止休眠（漂浮在水上的物体保持微晃不休眠；tumble 物体必须完全平放贴地才休眠！）
      const settledPose = (b.mode !== 'tumble') || (b._settleErr == null || b._settleErr < 0.004);
      if (!(nowInWater && b.buoyant) && settledPose && spd < 0.035 && b.angVel.length() < 0.04 && Math.abs(b.rockX) < 0.005 && Math.abs(b.rockZ) < 0.005 && (!b.isBike || Math.abs(b.bikeRollVel) < 0.03) && (!b.tipped || Math.abs(b.tipAngle - Math.PI * 0.5) < 0.02)) {
        b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0);
        b.sleeping = true;
      }
    }

    // 6) 刚体与刚体之间真实 3D 冲量碰撞 + 倾倒扭矩传递（丢出的易拉罐/重物可以砸翻高脚凳或垃圾桶！）
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]; if (a.held) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]; if (b.held) continue;
        if (a.sleeping && b.sleeping) continue;
        const ay = a.obj.position.y + a.cy, by = b.obj.position.y + b.cy;
        if (Math.abs(ay - by) > (a.hy + b.hy + 0.15)) continue;
        const dx = b.obj.position.x - a.obj.position.x, dz = b.obj.position.z - a.obj.position.z;
        const d = Math.hypot(dx, dz), md = (a.r + b.r) * 0.92;
        if (d < md && d > 0.0005) {
          const nx = dx / d, nz = dz / d, pen = md - d;
          const invA = 1 / a.mass, invB = 1 / b.mass, invSum = invA + invB;
          a.obj.position.x -= nx * pen * (invA / invSum); a.obj.position.z -= nz * pen * (invA / invSum);
          b.obj.position.x += nx * pen * (invB / invSum); b.obj.position.z += nz * pen * (invB / invSum);
          const relVn = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          if (relVn < 0) {
            const e = Math.min(a.restitution, b.restitution);
            const imp = -(1 + e) * relVn / invSum;
            applyImpulse(a, -nx * imp, 0.10 * imp, -nz * imp, -nz * imp * 1.4, 0, nx * imp * 1.4);
            applyImpulse(b,  nx * imp, 0.10 * imp,  nz * imp,  nz * imp * 1.4, 0, -nx * imp * 1.4);
            if (b.mode === 'tippable' && !b.tipped && imp > b.mass * 0.72) {
              b.tipped = true; b.tipAxisX = nz; b.tipAxisZ = -nx;
            }
            if (a.mode === 'tippable' && !a.tipped && imp > a.mass * 0.72) {
              a.tipped = true; a.tipAxisX = -nz; a.tipAxisZ = nx;
            }
            if (b.isBike) b.bikeRollVel += (nx * -Math.sin(b.obj.rotation.y) + nz * Math.cos(b.obj.rotation.y)) * imp * 1.2;
            if (Math.abs(relVn) > 0.9 && a.soundCD <= 0) {
              AudioEngine.impact(b.matType, Math.abs(relVn) * 0.22, b.obj.position);
              a.soundCD = 0.2;
            }
          }
        }
      }
    }
  }

  // [v3.0] 同源 KCC (collide-and-slide + Swept CCD + 三段迈步 + 45°坡度 + MTD 去嵌)
  function moveAndSlideKCC(ent, moveDX, moveDZ, r, yBase, height, dt) {
    if (!Number.isFinite(r)) r = (ent && Number.isFinite(ent.radius)) ? ent.radius : 0.30;
    if (!Number.isFinite(yBase)) yBase = (ent && Number.isFinite(ent.y)) ? ent.y : 0;
    if (!Number.isFinite(height)) height = 1.48;
    const K = window.HKPhysicsKernel;
    if (!K || typeof K.moveAndSlideKCC !== 'function') {
      ent.x += moveDX; ent.z += moveDZ;
      return resolveStaticCircle(ent, r, yBase, height);
    }
    const cols = [];
    kccDiag.staticBoxSkipped = 0;
    kccDiag.staticBoxesScanned = 0;
    kccDiag.hkPropCollected = 0;
    const pad = Math.hypot(moveDX, moveDZ) + r + 0.6;
    const minQX = ent.x - pad, maxQX = ent.x + pad;
    const minQZ = ent.z - pad, maxQZ = ent.z + pad;
    const pbKcc = window.HKRuntime && window.HKRuntime.physicsBridge;
    const py1 = yBase + height;
    const activeStaticBoxes = (this && Array.isArray(this.staticBoxes)) ? this.staticBoxes : staticBoxes;
    for (let i = 0; i < activeStaticBoxes.length; i++) {
      const c = activeStaticBoxes[i];
      if (!c || c._suppressed) continue;
      if (c._isStaticHKProp && pbKcc && typeof pbKcc.collectWorldColliders === 'function') { kccDiag.staticBoxSkipped++; continue; }
      kccDiag.staticBoxesScanned++;
      const cy0 = c.y0 != null ? c.y0 : c.minY;
      const cy1 = c.y1 != null ? c.y1 : c.maxY;
      const cx0 = c.x0 != null ? c.x0 : c.minX;
      const cx1 = c.x1 != null ? c.x1 : c.maxX;
      const cz0 = c.z0 != null ? c.z0 : c.minZ;
      const cz1 = c.z1 != null ? c.z1 : c.maxZ;
      if (py1 <= cy0 || yBase >= cy1) continue;
      if (cx1 < minQX || cx0 > maxQX || cz1 < minQZ || cz0 > maxQZ) continue;
      if (c._obb2d) {
        cols.push({
          kind: 'obb2d',
          cx: c._obb2d.cx, cz: c._obb2d.cz,
          hx: c._obb2d.hx, hz: c._obb2d.hz,
          cosY: c._obb2d.cosY, sinY: c._obb2d.sinY,
          minY: cy0, maxY: cy1,
          climbable: !!c.climbable,
          noStep: c._isHollowWall || (cy1 - yBase) > 0.28,
        });
      } else {
        cols.push({ kind: 'aabb', minX: cx0, maxX: cx1, minY: cy0, maxY: cy1, minZ: cz0, maxZ: cz1, climbable: !!c.climbable, noStep: c._isHollowWall || (cy1 - yBase) > 0.28 });
      }
    }
    // 同步纳入周边 HKProps 显式多原语碰撞体
    const dynPropCols = [];
    const nearTriggers = [];
    if (pbKcc && typeof pbKcc.collectWorldColliders === 'function') {
      pbKcc.collectWorldColliders(dynPropCols, { nearX: ent.x, nearZ: ent.z, maxDist: 5.5, excludeDynamic: true, triggersOut: nearTriggers });
      kccDiag.hkPropCollected = dynPropCols.length;
    } else if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      for (const pr of window.__HIKARI_PROP_COLLIDER_ROOTS) {
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        if (!_propRootNear(pr, ent.x, ent.z, 5.5)) continue;
        window.HKProps.getWorldColliders(pr, dynPropCols);
        if (typeof window.HKProps.getWorldTriggers === 'function') window.HKProps.getWorldTriggers(pr, nearTriggers);
      }
    }
    // [Class 53] 与资产工坊 fp_foliage.js 100% 统一：软植被 trigger 仅施加平滑穿行阻尼 + GPU 落叶/菌菇微震（绝不倾斜整株 root.rotation！）
    let foliageMult = 1.0;
    let touchedBrushDrop = false;
    let touchedMushroom = null;
    if (nearTriggers.length) {
      for (let i = 0; i < nearTriggers.length; i++) {
        const tc = nearTriggers[i];
        if (py1 <= tc.y0 || yBase >= tc.y1) continue;
        if (ent.x + r < tc.x0 || ent.x - r > tc.x1 || ent.z + r < tc.z0 || ent.z - r > tc.z1) continue;
        const tid = tc.id || '';
        if (tid.includes('rose')) { foliageMult = Math.min(foliageMult, 0.65); touchedBrushDrop = true; }
        else if (tid.includes('shrub')) { foliageMult = Math.min(foliageMult, 0.68); touchedBrushDrop = true; }
        else if (tid.includes('susuki') || tid.includes('reed')) { foliageMult = Math.min(foliageMult, 0.78); }
        else if (tid.includes('fern') || tid.includes('grass') || tid.includes('vines')) { foliageMult = Math.min(foliageMult, 0.86); }
        else if (tid.includes('dandelion')) { foliageMult = Math.min(foliageMult, 0.90); touchedBrushDrop = true; }
        else if (tid.includes('mushroom')) { foliageMult = Math.min(foliageMult, 0.92); touchedMushroom = tc; }
      }
    }
    ent._foliageMoveMult = foliageMult;
    ent._touchedBrushDrop = touchedBrushDrop;
    ent._touchedMushroom = touchedMushroom;
    for (let i = 0; i < dynPropCols.length; i++) {
      const dc = dynPropCols[i];
      if (!dc) continue;
      // 可踩踏表面在迈步高度内 (<= 0.52m) 或球冠岩石由 queryClimbableTopY 承托，绝不作水平阻挡墙！
      if (dc.kind === 'climbable' && dc.y1 <= yBase + 0.52) continue;
      if (dc.shape === 'cylinder' || dc.shape === 'capsule') {
        const p0x = dc.p0 ? dc.p0.x : dc.ax;
        const p0y = dc.p0 ? dc.p0.y : dc.y0;
        const p0z = dc.p0 ? dc.p0.z : dc.az;
        const p1x = dc.p1 ? dc.p1.x : dc.bx;
        const p1y = dc.p1 ? dc.p1.y : dc.y1;
        const p1z = dc.p1 ? dc.p1.z : dc.bz;
        const rad = dc.radius != null ? dc.radius : (dc.r || 0.06);
        if (Number.isFinite(p0x) && Number.isFinite(p0y) && Number.isFinite(p0z) && Number.isFinite(p1x) && Number.isFinite(p1y) && Number.isFinite(p1z) && Number.isFinite(rad)) {
          // [Class 47] 3D 倾斜胶囊/圆柱按角色垂直高度带 [yBase + 0.02 - rad, yBase + height + rad] 解析裁切后再投影 segment2d，杜绝高空树枝变成地面隐形墙！
          const bandLo = yBase + 0.02 - rad, bandHi = yBase + height + rad;
          const dy = p1y - p0y;
          let tMin = 0, tMax = 1;
          if (Math.abs(dy) < 1e-6) {
            if (p0y < bandLo || p0y > bandHi) continue;
          } else {
            const t0 = (bandLo - p0y) / dy, t1 = (bandHi - p0y) / dy;
            tMin = Math.max(0, Math.min(t0, t1));
            tMax = Math.min(1, Math.max(t0, t1));
            if (tMin > tMax) continue;
          }
          const c0x = p0x + (p1x - p0x) * tMin, c0y = p0y + dy * tMin, c0z = p0z + (p1z - p0z) * tMin;
          const c1x = p0x + (p1x - p0x) * tMax, c1y = p0y + dy * tMax, c1z = p0z + (p1z - p0z) * tMax;
          if (Number.isFinite(c0x) && Number.isFinite(c0z) && Number.isFinite(c1x) && Number.isFinite(c1z)) {
            cols.push({ kind: 'segment2d', p0x: c0x, p0z: c0z, p1x: c1x, p1z: c1z, radius: rad, minY: Math.min(c0y, c1y) - rad, maxY: Math.max(c0y, c1y) + rad, climbable: dc.kind === 'climbable', noStep: dc.kind === 'hollow_wall' || (dc.y1 - yBase) > 0.48 });
          }
        }
      } else if (dc.shape === 'sphere' && dc.center && Number.isFinite(dc.center.x) && Number.isFinite(dc.center.z) && Number.isFinite(dc.radius)) {
        cols.push({ kind: 'segment2d', p0x: dc.center.x, p0z: dc.center.z, p1x: dc.center.x, p1z: dc.center.z, radius: dc.radius, minY: dc.y0, maxY: dc.y1, climbable: dc.kind === 'climbable', noStep: dc.kind === 'hollow_wall' || (dc.y1 - yBase) > 0.48 });
      } else if (dc.shape === 'obb' && dc.center && dc.ux && dc.uz && Number.isFinite(dc.hx) && Number.isFinite(dc.hz)) {
        // [Class 39] 旋转 OBB 精确投影为 obb2d，杜绝旋转件 AABB 膨胀产生隐形空气墙！
        const ul = Math.hypot(dc.ux.x, dc.ux.z) || 1;
        cols.push({
          kind: 'obb2d',
          cx: dc.center.x, cz: dc.center.z,
          hx: dc.hx, hz: dc.hz,
          cosY: dc.ux.x / ul, sinY: dc.ux.z / ul,
          minY: dc.y0, maxY: dc.y1,
          climbable: dc.kind === 'climbable',
          noStep: dc.kind === 'hollow_wall' || (dc.y1 - yBase) > 0.48,
        });
      } else if (dc.x0 != null && dc.x1 != null && dc.z0 != null && dc.z1 != null) {
        cols.push({ kind: 'aabb', minX: dc.x0, maxX: dc.x1, minY: dc.y0, maxY: dc.y1, minZ: dc.z0, maxZ: dc.z1, climbable: dc.kind === 'climbable', noStep: dc.kind === 'hollow_wall' || (dc.y1 - yBase) > 0.48 });
      }
    }
    const res = K.moveAndSlideKCC(
      { x: ent.x, y: yBase, z: ent.z, vy: ent.vy || 0, radius: r, height },
      moveDX, moveDZ, cols,
      { dt: dt || (1 / 120), skinWidth: 0.006, maxSlides: 4, stepHeight: 0.34, maxSlopeDeg: 45 }
    );
    ent.x = res.x; ent.z = res.z;
    if (res.steppedUp && res.y > ent.y) ent.y = res.y;
    const h0 = res.hits && res.hits[0];
    return { hit: !!h0, nx: h0 ? h0.nx : 0, nz: h0 ? h0.nz : 0, floorY: res.floorY, steppedUp: res.steppedUp };
  }

  return { bodies, staticBoxes, stairNoPropBoxes, buildStaticColliders, getFloorHeight, getFloorNormal, resolveStaticCircle, moveAndSlideKCC, resolveBodyStatic, addBody, wake, applyImpulse, step, getKccDiag: () => ({ staticBoxSkipped: kccDiag.staticBoxSkipped, staticBoxesScanned: kccDiag.staticBoxesScanned, hkPropCollected: kccDiag.hkPropCollected }) };
})();

// 构建全图自动静态碰撞盒（必须在 batchStatic 之前执行！）
Physics3D.buildStaticColliders();
if (window.HKRuntime && window.HKRuntime.physicsBridge) window.HKRuntime.physicsBridge.registerHost('world3d', Physics3D);
if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI._drainStaticBoxes(Physics3D.staticBoxes);

// 向 Physics3D 注册全图可推/可撞翻/可砸倒的 3D 刚体家具与道具
// [Single-Engine Ownership] bicycle 由 HKProps.__vehiclePhysics 统一驱动，不再重复注册至 Physics3D
Physics3D.addBody(table,        { name: '翻倒木桌',     hx: 0.46, hy: 0.30, hz: 0.30, cy: 0.28, r: 0.50, mass: 1.8, matType: 'wood', mode: 'tippable', tipThreshold: 1.20 });
Physics3D.addBody(chair,        { name: '旧木椅',       hx: 0.22, hy: 0.34, hz: 0.22, cy: 0.34, r: 0.34, mass: 0.7, matType: 'wood', mode: 'tippable', tipThreshold: 0.90 });
Physics3D.addBody(parkStool,    { name: '公园木长凳',   hx: 0.56, hy: 0.22, hz: 0.19, cy: 0.22, r: 0.48, mass: 1.2, matType: 'wood', mode: 'tippable', tipThreshold: 1.15 });
Physics3D.addBody(parkBasket,   { name: '公园木篮筐',   hx: 0.28, hy: 0.22, hz: 0.23, cy: 0.22, r: 0.34, mass: 0.65, matType: 'wood', buoyant: true });
Physics3D.addBody(streetBasket, { name: '街角旧木箱',   hx: 0.26, hy: 0.20, hz: 0.21, cy: 0.20, r: 0.32, mass: 0.60, matType: 'wood', buoyant: true });
Physics3D.addBody(roadCone1,    { name: '施工路障锥',   hx: 0.15, hy: 0.24, hz: 0.15, cy: 0.0,  r: 0.22, mass: 0.38, matType: 'can', mode: 'tippable', tipThreshold: 0.72 });
Physics3D.addBody(roadCone2,    { name: '施工路障锥',   hx: 0.15, hy: 0.24, hz: 0.15, cy: 0.0,  r: 0.22, mass: 0.38, matType: 'can', mode: 'tippable', tipThreshold: 0.72 });
Physics3D.addBody(parkPot,      { name: '破旧陶花盆',   hx: 0.17, hy: 0.15, hz: 0.17, cy: 0.0,  r: 0.24, mass: 0.55, matType: 'ceramic', restitution: 0.25 });
Physics3D.addBody(bChair,       { name: '地下室木椅',   hx: 0.24, hy: 0.46, hz: 0.23, cy: 0.46, r: 0.34, mass: 0.75, density: 0.62, matType: 'wood', buoyant: true, mode: 'tippable', tipThreshold: 0.90 });
Physics3D.addBody(readDesk,     { name: '三楼阅览桌',   hx: 0.54, hy: 0.36, hz: 0.34, cy: 0.36, r: 0.56, mass: 1.85, matType: 'wood', mode: 'tippable', tipThreshold: 1.15 });
cafeStools.forEach((st, idx) => Physics3D.addBody(st, { name: '红绒高脚凳', hx: 0.19, hy: 0.32, hz: 0.19, cy: 0.32, r: 0.26, mass: 0.55, matType: 'metal', mode: 'tippable', tipThreshold: 0.85 }));
baseCrates.forEach((cr) => Physics3D.addBody(cr, { name: '地下室木货箱', hx: 0.30, hy: 0.25, hz: 0.25, cy: 0.25, r: 0.36, mass: 0.85, matType: 'wood', buoyant: true }));
// 原建筑资产全覆盖注册至 3D 物理引擎（图2红垫钢琴凳、图3全部8只木篓子、3F书桌椅、旧轮胎、掉落灯罩！）
Physics3D.addBody(stool,       { name: '红垫钢琴凳',   hx: 0.23, hy: 0.20, hz: 0.17, cy: 0.20, r: 0.27, mass: 0.55, matType: 'wood', mode: 'tippable', tipThreshold: 0.88 });
Physics3D.addBody(atticDesk,   { name: '阁楼读书桌',   hx: 0.49, hy: 0.35, hz: 0.28, cy: 0.35, r: 0.52, mass: 1.65, matType: 'wood', mode: 'tippable', tipThreshold: 1.18 });
Physics3D.addBody(atticChair,  { name: '阁楼旧木椅',   hx: 0.18, hy: 0.32, hz: 0.18, cy: 0.32, r: 0.28, mass: 0.60, matType: 'wood', mode: 'tippable', tipThreshold: 0.88 });
Physics3D.addBody(looseTire,   { name: '废旧轮胎',     hx: 0.27, hy: 0.12, hz: 0.27, cy: 0.0,  r: 0.30, mass: 0.90, matType: 'wood', restitution: 0.42 });
Physics3D.addBody(droppedLamp, { name: '掉落旧灯罩',   hx: 0.26, hy: 0.12, hz: 0.26, cy: 0.0,  r: 0.28, mass: 0.40, matType: 'metal' });
origCrates.forEach((c) => Physics3D.addBody(c.obj, { name: '旧木板篓子', hx: c.w * 0.5, hy: c.w * 0.42, hz: c.w * 0.42, cy: c.w * 0.40, r: c.w * 0.56, mass: 0.65, matType: 'wood', buoyant: true }));
if (Array.isArray(window.__eastMovableFurniture)) {
  for (const mf of window.__eastMovableFurniture) {
    if (mf && mf.obj) Physics3D.addBody(mf.obj, mf.opts || {});
  }
}
if (Array.isArray(window.__zoneMovableFurniture)) {
  for (const mf of window.__zoneMovableFurniture) {
    if (mf && mf.obj && !mf._registered) { mf._registered = true; Physics3D.addBody(mf.obj, mf.opts || {}); }
  }
}

// ----------------------------------------------------------------------------
// [Module 5] InteractionSystem —— 机关、可拾取 3D 刚体道具、轻叙事与全图生灵生态联动
// ----------------------------------------------------------------------------
const InteractionSystem = (() => {
  const fpToast = document.getElementById('fpToast');
  let toastTimer = null;
  function showToast(msg, ms = 3800) {
    fpToast.textContent = msg;
    fpToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => fpToast.classList.remove('show'), ms);
  }

  // [Stage 3] 统一多物品手持门禁：fpPickable / fp.held / fp.tetheredHandset / __pierHeldProp / heldController 任一占用即禁止二次拾取
  function _isAnyHeldNow() {
    const curFp = (typeof fp !== 'undefined' && fp) ? fp : null;
    if (curFp && (curFp.held || curFp.tetheredHandset)) return true;
    const hr = window.HKRuntime;
    if (hr && hr.heldController && typeof hr.heldController.isAnyHeld === 'function') {
      try { if (hr.heldController.isAnyHeld({ fp: curFp })) return true; } catch (_) {}
    }
    return !!window.__pierHeldProp;
  }

  // [v3.3 通用独立可分离件 + 可撞翻倾倒容器系统]：桶盖/井盖/工具/书本/甜品罩均可拿起/扔掉/放回；垃圾桶撞翻自动脱盖倾倒！
  function detachPropPart(root, det, opts = {}) {
    if (!det || !det.node) return null;
    det.detached = true;
    det.node.userData = det.node.userData || {};
    // [Class 85] 移出父节点后 _isNodeSkippedOrDetached 会自动令父资产跳过该子件，严禁置 __hkSkipCollide=true 导致独立子件碰撞体被隐藏或退化为方块！
    det.node.userData.__hkSkipCollide = false;
    det.node.userData.__hkDynamicBody = true;
    det.node.userData.noMerge = true;
    // 若子件尚未显式携带 userData.colliders，则自动从父资产 root.userData.colliders 继承绑定到 det.node 的真实多原语碰撞体
    if ((!Array.isArray(det.node.userData.colliders) || det.node.userData.colliders.length === 0)
        && root && root.userData && Array.isArray(root.userData.colliders)) {
      const harvested = [];
      for (let ci = 0; ci < root.userData.colliders.length; ci++) {
        const c = root.userData.colliders[ci];
        if (!c) continue;
        const cNode = c.node || c.bindTo;
        if (cNode === det.node) {
          harvested.push(Object.assign({}, c, { node: det.node, bindTo: det.node }));
        }
      }
      if (harvested.length > 0) det.node.userData.colliders = harvested;
    }
    if (root && window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') {
      window.HKProps.invalidateColliderCache(root);
    }
    const wPos = new T.Vector3();
    const wQuat = new T.Quaternion();
    det.node.updateWorldMatrix(true, false);
    det.node.getWorldPosition(wPos);
    det.node.getWorldQuaternion(wQuat);
    let pk = det._pickupRef;
    if (!pk) {
      const body = Physics3D.addBody(det.node, Object.assign(
        { name: det.label, hx: 0.12, hy: 0.08, hz: 0.12, cy: 0.04, r: 0.14, mass: 0.35, restitution: 0.22, friction: 0.88, matType: 'metal', mode: 'tumble' },
        det.physOpts || {}
      ));
      det.node.userData.__hkPhysBody = body;
      pk = { obj: det.node, body, name: det.label, story: det.story || '', held: false, _detachSlot: { root, det } };
      det._pickupRef = pk;
      AssetRegistry.pickups.push(pk);
    }
    if (det.node.parent) det.node.parent.remove(det.node);
    if (opts.toHand && opts.fp) {
      opts.fp.held = pk;
      pk.held = true;
      det.node.userData.__hkHeld = true;
      if (pk.body) { pk.body.held = true; pk.body.sleeping = true; pk.body.vel.set(0, 0, 0); pk.body.angVel.set(0, 0, 0); }
      const holdOff = det.holdOffset || [0, -0.04, -0.06];
      det.node.position.set(holdOff[0], holdOff[1], holdOff[2]);
      det.node.quaternion.identity();
      det.node.rotation.set(0, 0.3, 0);
      heldSlot.add(det.node);
    } else {
      dynProps.add(det.node);
      det.node.position.copy(wPos);
      det.node.quaternion.copy(wQuat);
      pk.held = false;
      if (pk.body) {
        pk.body.held = false;
        pk.body.vel.set(opts.vx || 0, opts.vy || 0, opts.vz || 0);
        pk.body.angVel.set(opts.ax || 0, opts.ay || 0, opts.az || 0);
        Physics3D.wake(pk.body);
      }
    }
    return pk;
  }

  function reattachPropPart(pk, fp) {
    if (!pk || !pk._detachSlot) return;
    const { root, det } = pk._detachSlot;
    if (fp && fp.held === pk) fp.held = null;
    pk.held = false;
    if (pk.body) { pk.body.held = true; pk.body.sleeping = true; pk.body.vel.set(0, 0, 0); pk.body.angVel.set(0, 0, 0); }
    if (pk.obj.parent) pk.obj.parent.remove(pk.obj);
    if (det.parentNode) det.parentNode.add(pk.obj);
    const rp = det.restPos || [0, 0, 0];
    const rr = det.restRot || [0, 0, 0];
    pk.obj.position.set(rp[0], rp[1], rp[2]);
    pk.obj.quaternion.identity();
    pk.obj.rotation.set(rr[0], rr[1], rr[2]);
    det.detached = false;
    det.node.userData.__hkSkipCollide = false;
    det.node.userData.__hkHeld = false;
    det.node.userData.__hkDynamicBody = false;
    if (root && window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') {
      window.HKProps.invalidateColliderCache(root);
    }
    AudioEngine.impact((det.physOpts && det.physOpts.matType) || 'metal', 0.35);
    showToast(`已将「${det.label}」稳稳放回原位。`, 2200);
  }

  function spillContainerProp(root, body, dirX, dirZ) {
    if (!root || !root.userData || !Array.isArray(root.userData.detachables)) return;
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const dx = dirX / dLen, dz = dirZ / dLen;
    let spilledCount = 0;
    for (let i = 0; i < root.userData.detachables.length; i++) {
      const det = root.userData.detachables[i];
      if (!det || det.detached) continue;
      spilledCount++;
      const spread = (i - 1.5) * 0.42;
      const sx = -dz * spread, sz = dx * spread;
      const isLid = det.id === 'lid';
      detachPropPart(root, det, {
        toWorld: true,
        vx: dx * (isLid ? 1.55 : 1.15 + i * 0.14) + sx,
        vy: isLid ? 1.85 : 1.05 + (i % 3) * 0.25,
        vz: dz * (isLid ? 1.55 : 1.15 + i * 0.14) + sz,
        ax: range(-5, 5), ay: range(-4, 4), az: range(-5, 5),
      });
    }
    if (spilledCount > 0) {
      AudioEngine.impact('metal', 0.55, root.position);
      showToast(`「${body.name || '容器'}」被撞翻，盖子脱落，里面的 ${spilledCount} 件物品散落了一地（可逐一拾取或放回）！`, 3400);
    }
  }

  // 自动将全场景（含 onPostCoreReady 延迟构建区块）带 spillableContainer / __zoneMovableFurniture / __zoneShelfPickups 的道具全部幂等注册！
  window.__syncLateZoneProps = function syncLateZoneProps() {
    if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS)) {
      for (const pr of window.__HIKARI_PROP_COLLIDER_ROOTS) {
        if (!pr || !pr.userData || !pr.userData.spillableContainer || pr.userData.__hkSpillRegistered) continue;
        pr.userData.__hkSpillRegistered = true;
        const sp = pr.userData.spillableContainer;
        Physics3D.addBody(pr, Object.assign({}, sp, {
          onTip: (body, dirX, dirZ) => spillContainerProp(pr, body, dirX, dirZ),
        }));
      }
    }
    if (Array.isArray(window.__zoneMovableFurniture)) {
      for (const mf of window.__zoneMovableFurniture) {
        if (mf && mf.obj && !mf._registered) {
          mf._registered = true;
          Physics3D.addBody(mf.obj, mf.opts || {});
        }
      }
    }
    if (Array.isArray(window.__zoneShelfPickups)) {
      for (const sp of window.__zoneShelfPickups) {
        if (sp && sp.obj && !sp._registered) {
          sp._registered = true;
          registerPickup(sp.obj, sp.name, sp.story, sp.physOpts || {});
        }
      }
    }
  };
  window.__syncLateZoneProps();

  // 注册可拾取 + 真实 3D 刚体抛掷道具
  function registerPickup(obj, name, story, physOpts) {
    if (!window.__registerPickup) window.__registerPickup = registerPickup;
    const body = Physics3D.addBody(obj, Object.assign({ name, mass: 0.28, restitution: 0.35, friction: 0.65, buoyant: true, mode: 'tumble' }, physOpts));
    const pk = { obj, body, name, story, held: false };
    AssetRegistry.pickups.push(pk);
    return pk;
  }
  window.__registerPickup = registerPickup;
  registerPickup(AssetRegistry.spawnCan(2.2, 0.16, 1.95, 0x4ca896),         '昭和弹珠汽水罐', '罐身印着「ひかり坂サイダー」，摇一摇里面还剩一点夏风。', { hx: 0.05, hy: 0.075, hz: 0.05, r: 0.09, matType: 'can' });
  registerPickup(AssetRegistry.spawnBook(8.45, 0.18, 1.55, M.brick),        '泛黄的旧诗集',   '扉页写着：「给雨季里躲在纯喫茶看书的人 — 昭和五十八年」。', { hx: 0.11, hy: 0.025, hz: 0.08, r: 0.14, matType: 'wood' });
  registerPickup(AssetRegistry.spawnCup(9.95, 1.32, -1.55),                 '純喫茶白瓷咖啡杯', '杯沿留着一圈淡淡的深焙咖啡渍，仿佛刚才还有人坐在这里听雨。', { hx: 0.08, hy: 0.06, hz: 0.08, r: 0.10, matType: 'ceramic', buoyant: false });
  registerPickup(AssetRegistry.spawnBook(10.85, -4.12, -3.55, EM.trainGreen),'地下室旧账本',  '最后一页写着：「地铁停运第三天，榕树的根已经穿过了地下室西墙。」', { hx: 0.11, hy: 0.025, hz: 0.08, r: 0.14, matType: 'wood' });
  registerPickup(AssetRegistry.spawnTinBox(-4.55, -3.98, -4.85),            '洞穴锈蚀铁皮盒', '里面装着几枚海边捡来的玻璃弹珠，和一张去往港南站的旧硬纸车票。', { hx: 0.14, hy: 0.07, hz: 0.10, r: 0.17, matType: 'metal' });
  registerPickup(AssetRegistry.spawnCan(-2.4, 0.18, 12.15, 0xe09b42),       '褪色橘子汽水罐', '滚落在秋千旁的旧汽水罐，罐底长出了一小撮嫩绿青苔。', { hx: 0.05, hy: 0.075, hz: 0.05, r: 0.09, matType: 'can' });
  registerPickup(AssetRegistry.spawnBook(8.15, -2.80, 13.25, M.yellow),     '遗失的通勤手册', '折角的时刻表上，用红笔圈出了「ひかり坂 17:42 末班急行」。', { hx: 0.11, hy: 0.025, hz: 0.08, r: 0.14, matType: 'wood' });
  // 注册东侧纯喫茶 1F 后墙货架随机刷新的全部可拾取酒瓶/糖浆/汽水罐/咖啡豆罐！
  if (Array.isArray(window.__eastShelfPickups)) {
    for (const sp of window.__eastShelfPickups) {
      if (sp && sp.obj) registerPickup(sp.obj, sp.name, sp.story, sp.physOpts || {});
    }
  }
  if (Array.isArray(window.__zoneShelfPickups)) {
    for (const sp of window.__zoneShelfPickups) {
      if (sp && sp.obj && !sp._registered) { sp._registered = true; registerPickup(sp.obj, sp.name, sp.story, sp.physOpts || {}); }
    }
  }

  // 汽车双闪车灯（严格贴合原车前灯 x=1.685,y=0.342,z=±0.433 与尾灯 x=-1.655,y=0.354,z=±0.484！）
  const carLampMat = new T.MeshPhongMaterial({ color: 0xd8c89e, emissive: 0xffb838, emissiveIntensity: 0.0, shininess: 60 });
  const carTailMat = new T.MeshPhongMaterial({ color: 0x9c3628, emissive: 0xff3b1f, emissiveIntensity: 0.0, shininess: 50 });
  const carLampGroup = new T.Group();
  car.updateWorldMatrix(true, false);
  car.matrixWorld.decompose(carLampGroup.position, carLampGroup.quaternion, carLampGroup.scale);
  effects.add(carLampGroup);
  for (const z of [-0.433, 0.433]) {
    cylinder(carLampGroup, carLampMat, [1.662, 0.342, z], [1.690, 0.342, z], 0.086, 16);
  }
  for (const z of [-0.484, 0.484]) {
    ellipsoid(carLampGroup, carTailMat, -1.648, 0.354, z, 0.042, 0.085, 0.122, smoothStone);
  }
  const carHazardLight = new T.PointLight(0xffaa33, 0.0, 2.4, 1.8);
  const frontWorld = V(1.85, 0.38, 0).applyMatrix4(car.matrixWorld);
  carHazardLight.position.copy(frontWorld);
  scene.add(carHazardLight);
  let carAlarmTimer = 0;

  // 三花猫跳跃状态机
  const catSpots = [V(-4.40, 1.43, 5.02), V(-4.85, 0.68, 9.15), V(-4.85, 2.25, 1.35)];
  const catJump = { idx: 0, flying: false, t: 0, from: catSpots[0].clone(), to: catSpots[0].clone(), cooldown: 0 };
  function startleCat() {
    if (catJump.flying || catJump.cooldown > 0) return;
    catJump.from.copy(calicoCat.position);
    catJump.idx = (catJump.idx + 1) % catSpots.length;
    catJump.to.copy(catSpots[catJump.idx]);
    catJump.flying = true; catJump.t = 0; catJump.cooldown = 3.2;
    AudioEngine.catMeow();
    showToast('三花猫被吓得「にゃっ」一声弓起背，轻巧跃向了另一处高台！');
  }

  function triggerCarAlarm() {
    if (carAlarmTimer > 0.5) return;
    carAlarmTimer = 3.6;
    AudioEngine.carAlarm();
    if (typeof WorldState !== 'undefined' && WorldState.snowDepth > 0.35) {
      VFXSystem.spawnSnowPuff(-4.42, 1.48, 4.98, 12);
    }
    showToast('旧汽车前后双闪灯嘶哑地闪烁了几下，电瓶耗尽很快便熄灭了……');
    startleCat();
  }

  // 红绿灯杆晃动 + 残电红黄绿信号交替闪烁！
  const signalState = { sway: 0, swayVel: 0, flashTimer: 0 };
  const origLightsRotZ = lights.rotation.z;
  function triggerTrafficLight() {
    signalState.swayVel += 2.8;
    signalState.flashTimer = 3.2;
    AudioEngine.signalClick();
    if (typeof WorldState !== 'undefined' && WorldState.snowDepth > 0.35) {
      VFXSystem.spawnSnowPuff(7.32, 3.05, 1.55, 14);
    }
    showToast('歪斜的信号灯杆轻轻晃了晃，残存的一丝电压让黄灯和红灯交替闪了两下……');
  }

  function petCat() {
    calicoCtrl.petTimer = 2.6;
    const v = calicoCtrl.voiceIdx++ % 4;
    AudioEngine.catVoice(v, calicoCat.position);
    VFXSystem.spawnHearts(calicoCat.position.x, calicoCat.position.y + 0.42, calicoCat.position.z);
    const msgs = [
      '三花猫拱起背蹭了蹭你的手心，温柔地「喵～」了一声。',
      '三花猫竖起耳朵发出清脆的「呜喵！」，尾巴欢快地晃了起来。',
      '三花猫舒服地眯起杏眼，喉咙里响起低沉的呼噜呼噜声……',
      '三花猫歪着头轻轻「咪呀～」叫了一声，似乎并不怕生。'
    ];
    showToast(msgs[v]);
  }
  function greetEgret() {
    AudioEngine.birdChirp();
    AudioEngine.birdFlap();
    egretWingL.rotation.x = 0.65; egretWingR.rotation.x = -0.65;
    egretAI.state = 'walk'; egretAI.tx = egretAI.x > 11.3 ? 9.3 : 13.3; egretAI.tz = egretAI.z > 4.4 ? 2.8 : 6.0;
    showToast('白鹭清脆地鸣叫了一声，扑腾着白翼优雅地换到了另一处水边。');
  }
  function greetSalamander() {
    caveWildlife.fishPanic = 0.9;
    AudioEngine.splash(0.55); salamander.userData.diveT = 2.4;
    if (typeof VFXSystem !== 'undefined' && VFXSystem.spawnRipple) VFXSystem.spawnRipple(salamander.position.x, -4.16, salamander.position.z);
    showToast('湿石上的蓝斑小蝾螈摆动羽鳃，敏捷地钻进暗池溅起一圈涟漪！');
  }

  function playPiano() {
    AudioEngine.pianoNote();
    VFXSystem.spawnPianoNotes(-3.53, 3.72, -1.39);
    showToast('旧钢琴发出了一声略微走音却温柔的琴响，音符漂浮在榕树光影间。');
  }

  let vendClicks = 0, vendShake = 0, vendCD = 0;
  const vendOrigX = vending.position.x, vendOrigZ = vending.position.z;
  function hitVending() {
    if (vendCD > 0) return;
    vendCD = 0.25;
    vendClicks++; vendShake = 0.28;
    if (vending && vending.userData && vending.userData.electronic && typeof vending.userData.electronic.trigger === 'function') {
      vending.userData.electronic.trigger();
    }
    if (vendClicks < 3) {
      AudioEngine.vendingClunk(false);
      showToast(`拍了拍锈迹斑斑的自动贩卖机（${vendClicks}/3），里面传来金属滚动的闷响……`);
    } else {
      vendClicks = 0;
      AudioEngine.vendingClunk(true);
      const col = [0xd85a48, 0x4ca896, 0xe0a243, 0x5282b8][Math.floor(Math.random() * 4)];
      const pk = registerPickup(AssetRegistry.spawnCan(1.58, 0.62, 1.98, col), '刚掉落的冷饮罐', '居然真的滚出来一罐！拿在手里冰冰凉凉的（按 G 抛掷）。', { hx: 0.05, hy: 0.075, hz: 0.05, r: 0.09, matType: 'can' });
      Physics3D.applyImpulse(pk.body, range(-0.2, 0.2), 0.55, range(0.45, 0.72), range(-2, 2), range(-2, 2), range(-2, 2));
      showToast('咣当一声！出货口滚出了一罐彩色饮料（靠近按 E 拾取）。');
    }
  }

  // 抛射物或涉水触发的世界生态/机关连锁事件！
  function onWorldImpact(kind, pos, body) {
    if (kind === 'water') {
      if (pos.x < -0.2 && pos.z < 1.4 && pos.y < -3.2) {
        caveWildlife.fishPanic = 1.0;
        caveWildlife.batPanic = 0.85;
      } else if (pos.y > -0.6 && pos.z > 3.0 && pos.z < 6.8) {
        for (const pf of pondFishes) pf.panic = 1.0;
      }
      return;
    }
    if (kind === 'projectile') {
      if (Math.abs(pos.x + 4.42) < 1.35 && Math.abs(pos.z - 4.98) < 0.95 && pos.y < 1.4) triggerCarAlarm();
      if (Math.hypot(pos.x - 1.51, pos.z - 1.23) < 0.85 && pos.y < 2.2) hitVending();
      if (pos.distanceTo(V(-3.53, 3.2, -1.39)) < 1.05) { playPiano(); body.vel.multiplyScalar(0.3); }
      const sw = new T.Vector3(); swingSeat.getWorldPosition(sw); sw.y -= 1.45;
      if (pos.distanceTo(sw) < 0.65) { swingPhys.omega += body.vel.z * 0.9; AudioEngine.swingCreak(); }
    }
  }

  let gateOpen = 0, gateBeeped = false;
  function update(dt, t, playerPos, playerActive) {
    if (vendCD > 0) vendCD -= dt;
    if (carAlarmTimer > 0) {
      carAlarmTimer = Math.max(0, carAlarmTimer - dt);
      const flash = Math.sin(t * 16.0) > 0 ? 1 : 0;
      const fade = Math.min(1, carAlarmTimer);
      carLampMat.emissiveIntensity = flash * 3.2 * fade; carTailMat.emissiveIntensity = flash * 3.2 * fade;
      carHazardLight.intensity = flash * 1.45 * fade;
    } else {
      carLampMat.emissiveIntensity = 0; carTailMat.emissiveIntensity = 0; carHazardLight.intensity = 0;
    }
    // 红绿灯杆弹簧晃动与红黄绿三灯残电闪烁
    signalState.swayVel += (-22.0 * signalState.sway - 3.6 * signalState.swayVel) * dt;
    signalState.sway += signalState.swayVel * dt;
    lights.rotation.z = origLightsRotZ + signalState.sway * 0.045;
    if (signalState.flashTimer > 0) {
      signalState.flashTimer = Math.max(0, signalState.flashTimer - dt);
      const step = Math.floor(t * 5.0) % 3;
      if (typeof redLens !== 'undefined')   { redLens.emissive.setHex(0xff3b28);   redLens.emissiveIntensity   = step === 0 ? 1.8 : 0.03; }
      if (typeof amberLens !== 'undefined') { amberLens.emissive.setHex(0xffb830); amberLens.emissiveIntensity = step === 1 ? 1.8 : 0.0; }
      if (typeof tealLens !== 'undefined')  { tealLens.emissive.setHex(0x36e6b0);  tealLens.emissiveIntensity  = step === 2 ? 1.6 : 0.0; }
    } else {
      if (typeof redLens !== 'undefined')   redLens.emissiveIntensity = 0.03;
      if (typeof amberLens !== 'undefined') amberLens.emissiveIntensity = 0.0;
      if (typeof tealLens !== 'undefined')  tealLens.emissiveIntensity = 0.0;
    }
    if (vendShake > 0) {
      vendShake = Math.max(0, vendShake - dt);
      vending.position.x = vendOrigX + Math.sin(t * 68) * 0.035 * (vendShake / 0.28);
      vending.position.z = vendOrigZ + Math.cos(t * 54) * 0.025 * (vendShake / 0.28);
    } else {
      vending.position.x = vendOrigX; vending.position.z = vendOrigZ;
    }
    if (catJump.cooldown > 0) catJump.cooldown -= dt;
    if (catJump.flying) {
      catJump.t = Math.min(1, catJump.t + dt * 1.65);
      const f = catJump.t;
      calicoCat.position.lerpVectors(catJump.from, catJump.to, f);
      calicoCat.position.y += Math.sin(f * Math.PI) * 1.35;
      calicoCat.rotation.y = Math.atan2(-(catJump.to.z - catJump.from.z), catJump.to.x - catJump.from.x);
      if (catJump.t >= 1) catJump.flying = false;
    }
    // 图5：垂落电线触碰晃动 + 蓝白电流火花 + 滋滋电流声！
    if (typeof cables !== 'undefined') {
      if (window._cableSway === undefined) { window._cableSway = 0; window._cableSwayVel = 0; window._cableZapCD = 0; }
      if (window._cableZapCD > 0) window._cableZapCD -= dt;
      window._cableSwayVel += (-28.0 * window._cableSway - 3.2 * window._cableSwayVel) * dt;
      window._cableSway += window._cableSwayVel * dt;
      cables.position.y = Math.abs(window._cableSway) * 0.08;
      cables.rotation.z = window._cableSway * 0.015;
      if (playerActive && window._cableZapCD <= 0 && typeof wirePath !== 'undefined') {
        const headP = V(playerPos.x, playerPos.y + 1.25, playerPos.z);
        for (let s = 0; s <= 10; s++) {
          const wp = wirePath.getPoint(s / 10);
          if (headP.distanceTo(wp) < 0.85) {
            window._cableZapCD = 1.4;
            window._cableSwayVel += 3.8;
            VFXSystem.spawnElectricSparks(wp.x, wp.y, wp.z, 12);
            AudioEngine.electricZap(wp);
            if (typeof WildlifeSystem !== 'undefined') WildlifeSystem.stunSparrows(wp); else showToast('擦过低垂的残破电线，线缆剧烈晃动并爆出一串残余蓝白电火花！', 2600);
            break;
          }
        }
      }
    }
    const nearGate = playerActive && Math.hypot(playerPos.x - 11.85, playerPos.z - 11.45) < 2.25 && playerPos.y < -1.8;
    const hasCard = !!(window.__subwayCard && window.__subwayCard.collected);
    if (nearGate && !gateBeeped) {
      gateBeeped = true;
      if (hasCard) {
        AudioEngine.gateBeep();
        liveGateLedMat.emissive.setHex(0x2de890);
        showToast('刷卡成功！2 号改札机亮起绿灯，发出清脆的「ピッ」声缓缓打开了。', 3200);
      } else {
        AudioEngine.signalClick(V(11.85, -2.85, 11.45));
        liveGateLedMat.emissive.setHex(0xff3b30);
        showToast('改札机红灯闪烁：需要手持「ひかり坂地铁通行卡」才能通过（卡片遗落在旧书店三楼的柜子里）。', 4000);
      }
    }
    if (!nearGate) gateBeeped = false;
    const canPassGate = nearGate && hasCard;
    gateOpen = mix(gateOpen, canPassGate ? 1 : 0, dt * 6.5);
    if (liveGateFlapL && liveGateFlapR) {
      liveGateFlapL.rotation.y =  gateOpen * 1.42;
      liveGateFlapR.rotation.y = -gateOpen * 1.42;
      liveGateLedMat.emissiveIntensity = canPassGate ? 1.5 : (nearGate ? (0.8 + 0.6 * Math.sin(t * 14)) : 0.0);
    }
  }

  const _lookDir = new T.Vector3();
  const _toTarget = new T.Vector3();
  const _fpRay = new T.Ray();
  const _fpRayBox = new T.Box3();
  const _fpHitPt = new T.Vector3();
  const _fpEye = new T.Vector3();
  const _fpMeshRaycaster = new T.Raycaster();
  const _fpRayRoots = [];

  function isDescendantOf(obj, ancestor) {
    if (!obj || !ancestor) return false;
    let cur = obj;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  function _isVisibleHierarchy(obj) {
    let cur = obj;
    while (cur) {
      if (cur.visible === false) return false;
      if (cur.name === 'GlobalColliderVisualizer' || cur.name === 'WORLD_CONTEXT_GHOST_BOUNDS' || cur.name === '__HK_UNIFIER_DEBUG_GROUP__') return false;
      if (cur.userData && (cur.userData.__hkColliderVis || cur.userData.isTriggerHelper)) return false;
      cur = cur.parent;
    }
    return true;
  }

  // [Class 57 & Phase 2 统一交互规范]：委托 HKRuntime.interactionRouter.raycastFirstHit，消除双宿主重复射线过滤实现！
  function raycastCrosshairFirstHit(fp, maxDist = 2.65) {
    if (typeof scene === 'undefined' || !scene || !fpCamera) return null;
    _fpRayRoots.length = 0;
    for (let i = 0; i < scene.children.length; i++) {
      const ch = scene.children[i];
      if (!ch || ch.visible === false || ch === fpCamera || ch === heldSlot || ch === fpFlashlight) continue;
      _fpRayRoots.push(ch);
    }
    const router = window.HKRuntime && window.HKRuntime.interactionRouter;
    if (router && typeof router.raycastFirstHit === 'function') {
      const res = router.raycastFirstHit(fpCamera, _fpRayRoots, { maxDist, meshOnly: true });
      return res ? res.hit : null;
    }
    _fpMeshRaycaster.camera = fpCamera;
    _fpMeshRaycaster.near = 0.05;
    _fpMeshRaycaster.far = maxDist;
    _fpMeshRaycaster.set(_fpEye, _lookDir);
    const hits = _fpMeshRaycaster.intersectObjects(_fpRayRoots, true);
    let bestHit = null;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (h && Number.isFinite(h.distance) && h.object && h.object.isMesh && _isVisibleHierarchy(h.object)) {
        if (!bestHit || h.distance < bestHit.distance) bestHit = h;
      }
    }
    return bestHit;
  }

  // [v3.2 准星射线精准交互规范]：仅当屏幕中心准星射线真实命中目标且不被墙体/楼板遮挡时才触发交互！
  function setupCrosshairRay(fp) {
    _fpEye.set(fp.x, fp.y + fp.eyeH, fp.z);
    _lookDir.set(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
    _fpRay.set(_fpEye, _lookDir);
    // 快速计算静态墙体/楼板遮挡距离（纯 AABB 射线求交，零性能损耗，杜绝隔墙/隔层交互！）
    let occ = 3.2;
    for (let i = 0; i < Physics3D.staticBoxes.length; i++) {
      const b = Physics3D.staticBoxes[i];
      _fpRayBox.min.set(b.x0, b.y0, b.z0);
      _fpRayBox.max.set(b.x1, b.y1, b.z1);
      if (_fpRay.intersectBox(_fpRayBox, _fpHitPt)) {
        const d = _fpEye.distanceTo(_fpHitPt);
        if (d > 0.08 && d < occ) occ = d;
      }
    }
    return occ;
  }

  function rayDistToBox(box3, maxDist, occDist, pad = 0.03) {
    if (!box3 || box3.isEmpty()) return Infinity;
    _fpRayBox.copy(box3).expandByScalar(pad);
    if (!_fpRay.intersectBox(_fpRayBox, _fpHitPt)) return Infinity;
    const d = _fpEye.distanceTo(_fpHitPt);
    return (d <= maxDist && d <= occDist + 0.14) ? d : Infinity;
  }

  function isFacing(fp, tx, ty, tz, minDot = 0.88) {
    _lookDir.set(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
    _toTarget.set(tx - fp.x, ty - (fp.y + fp.eyeH), tz - fp.z);
    const len = _toTarget.length();
    if (len < 1e-4) return false;
    _toTarget.divideScalar(len);
    // 严格收窄准星容差（至少 cos(24°) ≈ 0.91），杜绝看着横梁或地板误触身旁物体/动物！
    const strictDot = Math.max(0.90, minDot);
    return _lookDir.dot(_toTarget) >= strictDot;
  }

  function findAction(fp) {
    const p = V(fp.x, fp.y + 0.9, fp.z);
    let occDist = setupCrosshairRay(fp);
    const firstHit = raycastCrosshairFirstHit(fp, 2.65);
    if (firstHit && firstHit.distance < occDist) occDist = firstHit.distance;
    const _pb = new T.Box3();

    // 0) 优先检测当前手持物品的放回操作（连线听筒挂回原座机 / 书架精装书放回空书托）
    if (fp.tetheredHandset) {
      const th = fp.tetheredHandset;
      const anc = th.getAnchorWorldPos(new T.Vector3());
      _pb.setFromCenterAndSize(anc, V(0.42, 0.42, 0.42));
      if (rayDistToBox(_pb, 2.2, occDist + 0.25, 0.08) < 2.2) {
        return { label: `[E] 将${th.label || '连线听筒'}放回挂机`, run: () => {
          th.hangUp();
          fp.tetheredHandset = null;
          AudioEngine.impact('metal', 0.35);
          showToast(`已将${th.label || '听筒'}整齐放回座机。`, 2400);
        }};
      }
    }
    if (fp.held && fp.held._detachSlot) {
      const { root: dRoot, det } = fp.held._detachSlot;
      const retNode = det.returnNode || dRoot;
      if (det && det.detached && retNode) {
        const retPos = new T.Vector3();
        retNode.updateWorldMatrix(true, false);
        retNode.getWorldPosition(retPos);
        if (det.returnOffsetY) retPos.y += det.returnOffsetY;
        const rRad = det.returnRadius || 0.36;
        _pb.setFromCenterAndSize(retPos, V(rRad * 2, rRad * 1.4, rRad * 2));
        if (rayDistToBox(_pb, 2.35, occDist + 0.18, 0.08) < 2.35) {
          return { label: `[E] 将「${det.label}」放回原位`, run: () => reattachPropPart(fp.held, fp) };
        }
      }
    }
    // [HKWorldUnifier 统一资产库交互入口] 双筒望远镜 / 座椅 / 便携物品拾取轻放抛掷 / containerSpec / __vehiclePhysics / 子刚体 / 木梯统一优先路由
    if (!fp.held && !_isAnyHeldNow() && window.HKWorldUnifier && typeof window.HKWorldUnifier.findAction === 'function') {
      const uniAct = window.HKWorldUnifier.findAction(fp, firstHit);
      if (uniAct) return uniAct;
    }
    if (fp.held && fp.held._keyBookSlot) {
      const slot = fp.held._keyBookSlot;
      if (slot && !slot.inStand && slot.standNode) {
        _pb.setFromObject(slot.standNode);
        if (rayDistToBox(_pb, 2.25, occDist + 0.12, 0.08) < 2.25) {
          return { label: `[E] 将「${slot.label}」放回书架书托`, run: () => {
            const pk = fp.held;
            fp.held = null; pk.held = false;
            if (pk.body) { pk.body.held = true; pk.body.sleeping = true; pk.body.vel.set(0, 0, 0); pk.body.angVel.set(0, 0, 0); }
            if (pk.obj.parent) pk.obj.parent.remove(pk.obj);
            slot.bookParent.add(pk.obj);
            pk.obj.position.set(slot.restPos[0], slot.restPos[1], slot.restPos[2]);
            pk.obj.rotation.set(0, 0, 0);
            pk.obj.quaternion.identity();
            if (pk.obj.userData) pk.obj.userData.__hkHeld = false;
            if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') window.HKProps.invalidateColliderCache(pk.obj);
            slot.inStand = true;
            AudioEngine.impact('wood', 0.35);
            showToast(`你将「${slot.label}」稳稳放回了黄铜展示书托。`, 2600);
          }};
        }
      }
    }

    // 1) 准星射线直击检测：可拾取物品（酒瓶/易拉罐/旧书/精装书）+ 所有 HKProps 交互（电话/书架关键书/门/抽屉/盖/阀门/家电）
    let bestRayAct = null;
    let bestRayDist = 2.45;
    if (!fp.held && !fp.tetheredHandset && !_isAnyHeldNow()) {
      for (const pk of AssetRegistry.pickups) {
        if (pk.held || !pk.obj || !pk.obj.visible) continue;
        if (pk.obj.position.distanceTo(_fpEye) > 2.90) continue;
        const hitPk = firstHit && firstHit.distance <= 2.65 && isDescendantOf(firstHit.object, pk.obj);
        let d = hitPk ? firstHit.distance : Infinity;
        if (!hitPk) {
          _pb.setFromObject(pk.obj);
          const db = rayDistToBox(_pb, 2.65, occDist + 0.06, 0.045);
          if (db < Infinity && (!firstHit || db <= firstHit.distance + 0.06)) d = db;
        }
        if (d < bestRayDist) {
          bestRayDist = d;
          const targetPk = pk;
          const _clsPk = (window.HKProps && typeof window.HKProps.classifyTipPushAction === 'function')
            ? window.HKProps.classifyTipPushAction(targetPk.obj, targetPk.body)
            : null;
          bestRayAct = { label: _clsPk ? _clsPk.formatPickupLabel(targetPk.name) : `[E] 拾取「${targetPk.name}」  ·  [Q] 踢推`, run: () => {
            fp.held = targetPk; targetPk.held = true;
            targetPk.obj.userData = targetPk.obj.userData || {};
            targetPk.obj.userData.__hkHeld = true;
            targetPk.obj.userData.__hkPickup = true;
            if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') window.HKProps.invalidateColliderCache(targetPk.obj);
            if (targetPk.body) { targetPk.body.held = true; targetPk.body.vel.set(0, 0, 0); targetPk.body.angVel.set(0, 0, 0); }
            if (targetPk.obj.parent) targetPk.obj.parent.remove(targetPk.obj);
            targetPk.obj.position.set(0, 0, 0); targetPk.obj.quaternion.identity(); targetPk.obj.rotation.set(0, 0.4, 0);
            heldSlot.add(targetPk.obj);
            AudioEngine.pickup();
            showToast(`拾起「${targetPk.name}」：${targetPk.story}`, 4200);
          }};
        }
      }
    }

    if (Array.isArray(window.__HIKARI_PROP_INTERACTIVES) && window.HKProps) {
      for (const pe of window.__HIKARI_PROP_INTERACTIVES) {
        if (!pe || !pe.root || !pe.root.parent || !pe.root.visible) continue;
        // 快速距离预筛
        if (pe.root.position.distanceTo(_fpEye) > 4.2) continue;

        // 1a) 书架单本可拾取手记（仅当准星直接指着书本时触发，真实拿到手里可抛掷/放回！）
        const kbSlot = pe.root.userData && pe.root.userData.keyBookSlot;
        if (kbSlot && kbSlot.inStand && kbSlot.bookNode && !_isAnyHeldNow()) {
          const dk = (firstHit && firstHit.distance <= 2.15 && isDescendantOf(firstHit.object, kbSlot.bookNode)) ? firstHit.distance : Infinity;
          if (dk < bestRayDist) {
            bestRayDist = dk;
            bestRayAct = { label: `[E] 拿起「${kbSlot.label}」（可按 G 扔地或放回书托）`, run: () => {
              kbSlot.inStand = false;
              let pk = kbSlot.pickupRef;
              if (!pk) {
                const body = Physics3D.addBody(kbSlot.bookNode, {
                  name: kbSlot.label, hx: 0.08, hy: 0.11, hz: 0.025, cy: 0.0, r: 0.11, mass: 0.25,
                  matType: 'wood', mode: 'tumble',
                  restEuler: kbSlot.restEuler || [Math.PI * 0.5, 0],
                  restHy: kbSlot.restHy || 0.022,
                });
                pk = { obj: kbSlot.bookNode, body, name: kbSlot.label, story: kbSlot.story, held: false, _keyBookSlot: kbSlot };
                kbSlot.pickupRef = pk;
                AssetRegistry.pickups.push(pk);
              }
              fp.held = pk; pk.held = true;
              pk.obj.userData = pk.obj.userData || {};
              pk.obj.userData.__hkHeld = true;
              pk.obj.userData.__hkPickup = true;
              if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') window.HKProps.invalidateColliderCache(pk.obj);
              if (pk.body) { pk.body.held = true; pk.body.vel.set(0, 0, 0); pk.body.angVel.set(0, 0, 0); }
              if (pk.obj.parent) pk.obj.parent.remove(pk.obj);
              pk.obj.position.set(0, 0, 0); pk.obj.quaternion.identity(); pk.obj.rotation.set(0, 0.35, 0);
              heldSlot.add(pk.obj);
              AudioEngine.pickup();
              showToast(`从书架取下「${kbSlot.label}」：${kbSlot.story}（可按 [G] 扔在地上，或对准空书托按 [E] 放回）`, 4200);
            }};
          }
          continue; // 书架只响应单本书，绝不在看普通层板时弹出书本交互！
        }
        if (kbSlot) continue;

        // 1a-2) 通用独立可分离件协议（垃圾桶盖/桶内垃圾与关键物品/井盖/工具箱内工具等）：可拿起/扔掉/放回，不播假悬空动画！
        const detList = pe.root.userData && pe.root.userData.detachables;
        if (Array.isArray(detList) && detList.length) {
          if (!_isAnyHeldNow()) {
            const lidDet = detList.find((x) => x && x.id === 'lid');
            for (const det of detList) {
              if (!det || det.detached || !det.node || !det.node.visible) continue;
              if (det.requiresLidOff && lidDet && !lidDet.detached) continue;
              if (det.requiresOpenInteractable && window.HKProps.getInteractableValue(pe.root, det.requiresOpenInteractable) < 0.45) continue;
              const dd = (firstHit && firstHit.distance <= 2.25 && isDescendantOf(firstHit.object, det.node)) ? firstHit.distance : Infinity;
              if (dd < bestRayDist) {
                bestRayDist = dd;
                const targetRoot = pe.root, targetDet = det;
                bestRayAct = { label: `[E] 拿起「${targetDet.label}」（可按 G 扔掉或放回）`, run: () => {
                  detachPropPart(targetRoot, targetDet, { toHand: true, fp });
                  AudioEngine.pickup();
                  showToast(`拿起了「${targetDet.label}」：${targetDet.story || '可按 G 抛掷，或对准原位按 E 放回。'}`, 3600);
                }};
              }
            }
          }
          // 若该资产仅有可分离件（如垃圾桶/井盖），无铰链门/推拉门/开关等动画机构，则严禁再退回播放假动画！
          const hasAnimMech = (pe.mechList || []).some((m) => m && m.type !== 'detachable' && m.type !== 'pickup');
          if (!hasAnimMech && !(pe.root.userData && pe.root.userData.electronic)) continue;
        }

        // 1b) 通用连线听筒协议（rotaryPhone / phoneBooth 等所有带 handsetTether 的电话！）
        const tether = pe.root.userData && pe.root.userData.handsetTether;
        if (tether && !pe.manualOnly && !_isAnyHeldNow()) {
          const dtP = (firstHit && firstHit.distance <= 2.05 && isDescendantOf(firstHit.object, pe.root)) ? firstHit.distance : Infinity;
          if (dtP < bestRayDist) {
            bestRayDist = dtP;
            const useHint = typeof tether.onUse === 'function' ? ' · [U] 使用' : '';
            bestRayAct = { label: `[E] 连线拿起${tether.label || '电话听筒'}${useHint}（超距自动脱手）`, run: () => {
              fp.tetheredHandset = tether;
              fp._tetherBusyTimer = 0.15;
              if (typeof tether.onUse !== 'function') {
                const aw = tether.getAnchorWorldPos(new T.Vector3());
                AudioEngine.phoneBusy(aw);
              }
              showToast(`你拿起了${tether.label || '绳系手柄'}${typeof tether.onUse === 'function' ? '（按 [U] 使用，' : '（'}再对准基座按 [E] 放回，走远超过 ${tether.maxCordLength.toFixed(2)}m 自动脱手）。`, 3800);
            }};
          }
          continue;
        }

        if (pe.manualOnly) continue;
        // 1c) 普通 HKProps 机械/电子交互（门/抽屉/盖/阀门/电扇/收音机/吊灯/摆钟/鸟居）——与资产工坊统一：严格要求准星射线首发命中该实体网格！
        const dp = (firstHit && firstHit.distance <= 2.25 && isDescendantOf(firstHit.object, pe.root)) ? firstHit.distance : Infinity;
        if (dp < bestRayDist) {
          bestRayDist = dp;
          const targetPe = pe;
          bestRayAct = { label: `[E] 互动：${targetPe.label}`, run: () => {
            const r = window.HKProps.triggerWorldPropEntry(targetPe);
            AudioEngine.impact('metal', 0.42);
            if (r && r.text) showToast(r.text, 2800);
          }};
        }
      }
    }
    // 1d) 场景自定义独立可分离件（例如純喫茶甜品玻璃罩等：可真实拿在手里/扔掉/放回，绝不凭空浮在半空！）
    if (!_isAnyHeldNow() && Array.isArray(window.__worldDetachables)) {
      for (const det of window.__worldDetachables) {
        if (!det || det.detached || !det.node || !det.node.visible) continue;
        const dd = (firstHit && firstHit.distance <= 2.25 && isDescendantOf(firstHit.object, det.node)) ? firstHit.distance : Infinity;
        if (dd < bestRayDist) {
          bestRayDist = dd;
          const targetDet = det;
          bestRayAct = { label: `[E] 拿起「${targetDet.label}」（可按 G 扔掉或放回）`, run: () => {
            detachPropPart(null, targetDet, { toHand: true, fp });
            AudioEngine.pickup();
            if (targetDet.codexId && typeof NarrativeCodex !== 'undefined') NarrativeCodex.unlock(targetDet.codexId, `你亲手拿起了「${targetDet.label}」。`);
            else showToast(`拿起了「${targetDet.label}」：${targetDet.story || ''}`, 3600);
          }};
        }
      }
    }
    if (bestRayAct) return bestRayAct;

    // 1e) 对准已撞翻的桌椅/垃圾桶按 [E] 扶正
    if (!_isAnyHeldNow()) {
      let bestTip = null, bestTipD = 2.15;
      for (const b of Physics3D.bodies) {
        if (!b || b.held || !b.tipped || !b.obj || !b.obj.visible) continue;
        if (b.obj.position.distanceTo(_fpEye) > 2.35) continue;
        const dtB = (firstHit && firstHit.distance <= 2.15 && isDescendantOf(firstHit.object, b.obj)) ? firstHit.distance : Infinity;
        if (dtB < bestTipD) { bestTipD = dtB; bestTip = b; }
      }
      if (bestTip) {
        return { label: `[E] 扶正「${bestTip.name}」`, run: () => {
          bestTip.tipped = false; bestTip._tipFired = false; bestTip.tipAngle = 0;
          bestTip.rockX = 0; bestTip.rockZ = 0; bestTip.vRockX = 0; bestTip.vRockZ = 0;
          bestTip.vel.set(0, 0, 0); bestTip.angVel.set(0, 0, 0);
          bestTip.obj.rotation.set(0, bestTip.yaw, 0);
          const gnd = Physics3D.getFloorHeight(bestTip.obj.position.x, bestTip.obj.position.z, bestTip.obj.position.y + 0.4, true);
          bestTip.obj.position.y = gnd + (bestTip.cy === 0 ? bestTip.hy : 0.008);
          Physics3D.resolveBodyStatic(bestTip);
          bestTip.sleeping = true;
          AudioEngine.impact(bestTip.matType || 'wood', 0.35, bestTip.obj.position);
          showToast(`你把翻倒的「${bestTip.name}」扶正放稳了。`, 2000);
        }};
      }
    }
    if (Math.hypot(fp.x - 12.9, fp.z + 5.1) < 1.35 && (Math.abs(fp.y - 0.34) < 0.7 || Math.abs(fp.y + 4.22) < 0.7)) {
      const down = fp.y > -1.0;
      return { label: down ? '[E] 顺铁梯下到秘密地下室' : '[E] 顺铁梯爬回纯喫茶 1F', run: () => {
        AudioEngine.impact('metal', 0.6);
        if (down) { fp.x = 12.05; fp.y = -4.22; fp.z = -5.05; showToast('你顺着冰凉的锈蚀铁爬梯，落进了被树根侵蚀的秘密地下室。'); }
        else      { fp.x = 12.05; fp.y = 0.34;  fp.z = -4.85; showToast('你爬回了一楼被浅水淹没的「純喫茶 ひかり」。'); }
      }};
    }
    if (p.distanceTo(V(-3.53, 3.2, -1.39)) < 2.35 && isFacing(fp, -3.53, 3.2, -1.39, 0.48)) return { label: '[E] 弹奏旧钢琴', run: playPiano };
    if (p.distanceTo(V(1.51, 1.0, 1.23)) < 2.25 && isFacing(fp, 1.51, 1.1, 1.23, 0.48))     return { label: `[E] 拍打自动贩卖机 (${vendClicks}/3)`, run: hitVending };
    if (Math.abs(fp.x + 4.42) < 2.15 && Math.abs(fp.z - 4.98) < 1.65 && fp.z > 3.3 && fp.y < 1.3 && isFacing(fp, -4.42, 0.65, 4.98, 0.42)) return { label: '[E] 敲敲旧红车触发双闪', run: triggerCarAlarm };
    if (p.distanceTo(V(-6.10, 1.15, 8.26)) < 2.25 && isFacing(fp, -6.10, 1.2, 8.26, 0.35)) {
      const pbEntry = window.__hkParkPhoneEntry;
      const pbDoor = pbEntry && pbEntry.mechList && pbEntry.mechList.find((m) => m.id === 'door');
      const pbTether = pbEntry && pbEntry.root && pbEntry.root.userData && pbEntry.root.userData.handsetTether;
      const doorVal = pbDoor ? (Number.isFinite(pbDoor.__hkTgt) ? pbDoor.__hkTgt : (pbDoor.value || 0)) : 0;
      const distToBooth = Math.hypot(fp.x - (-6.10), fp.z - 8.26);
      if (fp.tetheredHandset && pbTether && fp.tetheredHandset === pbTether) {
        return { label: '[E] 将连线听筒挂回昭和公用电话机', run: () => {
          pbTether.hangUp();
          fp.tetheredHandset = null;
          AudioEngine.impact('metal', 0.35);
          showToast('你把旧听筒放回了绿色公用电话机的金属挂叉上。', 2600);
        }};
      }
      if (pbDoor && doorVal < 0.45 && distToBooth > 0.62) {
        return { label: '[E] 推开昭和电话亭玻璃门（开门后可走入亭内）', run: () => {
          pbDoor.__hkCur = pbDoor.value || 0;
          pbDoor.__hkTgt = 0.88;
          AudioEngine.impact('metal', 0.38);
          showToast('你推开了吱呀作响的绿色电话亭玻璃门，现在可以直接走进去拿听筒。', 2800);
        }};
      }
      if (pbTether && distToBooth < 1.38) {
        return { label: '[E] 连线拿起公用电话听筒（超距自动脱手）', run: () => {
          fp.tetheredHandset = pbTether;
          fp._tetherBusyTimer = 0.15;
          AudioEngine.phoneBusy(V(-6.10, 1.25, 8.26));
          showToast('你拿起了连着金属软管的旧听筒，里面传来断断续续的「嘟——嘟——」忙音（走远超过 1.28m 会自动脱手）。', 3800);
        }};
      }
      return { label: doorVal >= 0.45 ? '[E] 合上昭和电话亭玻璃门' : '[E] 推开昭和电话亭玻璃门', run: () => {
        if (pbDoor) { pbDoor.__hkCur = pbDoor.value || 0; pbDoor.__hkTgt = doorVal >= 0.45 ? 0.0 : 0.88; }
        AudioEngine.impact('metal', 0.38);
        showToast(doorVal >= 0.45 ? '你随手合上了电话亭玻璃门。' : '你推开了电话亭玻璃门。', 2200);
      }};
    }
    if (Math.hypot(fp.x - 7.32, fp.z - 1.55) < 2.45 && fp.y < 1.5 && isFacing(fp, 7.32, 1.45, 1.55, 0.22)) return { label: '[E] 轻拍歪斜信号灯杆', run: triggerTrafficLight };
    // 拾取书店三楼随机刷新的地铁通行卡
    if (window.__subwayCard && !window.__subwayCard.collected) {
      const cp = window.__subwayCard.g.position;
      if (p.distanceTo(cp) < 2.25 && isFacing(fp, cp.x, cp.y, cp.z, 0.28)) return { label: '[E] 拾取「ひかり坂地铁通行卡」', run: () => window.__subwayCard.collect() };
    }
    // 塌方区地铁车顶天窗：先让玩家对准碎石按[E]拿起并按[G]丢弃，清开碎石后按[E]打开天窗盖，打开后可直接跳入或按[E]进出！
    if (window.__hatchSystem) {
      const hc = window.__hatchSystem.center;
      const distH = Math.hypot(fp.x - hc.x, fp.z - hc.z);
      if (distH < 2.35 && fp.y > -2.0 && fp.y < 0.8 && isFacing(fp, hc.x, hc.y, hc.z, 0.26)) {
        const rem = window.__hatchSystem.remaining;
        if (rem === 0) {
          // 只有真实的天窗掀开/闭合动画交互，不再使用假传送——掀开后直接从真镂空洞口走下/落入车厢！
          return { label: window.__hatchSystem.isOpen ? '[E] 合上列车逃生天窗盖' : '[E] 掀开列车逃生天窗盖', run: () => window.__hatchSystem.toggleLid() };
        }
      }
      if (distH < 1.85 && fp.y < -2.4 && fp.y > -4.3) {
        if (!window.__hatchSystem.isOpen) {
          return { label: window.__hatchSystem.remaining > 0 ? '[E] 尝试顶开天窗（上方有碎石压住）' : '[E] 从内部顶开列车逃生天窗', run: () => window.__hatchSystem.toggleLid() };
        }
        return { label: '[E] 从天窗爬出到地铁车顶', run: () => {
          AudioEngine.impact('stone', 0.50);
          fp.x = -12.55; fp.y = -1.42; fp.z = 16.10;
          showToast('你踩着车厢长椅拉住天窗边缘，翻身爬上了地铁车顶。', 2800);
        }};
      }
    }
    if (fp.held && typeof FPController !== 'undefined' && typeof FPController.placeHeldPickup === 'function') {
      return {
        label: `[E] / [Q] 轻放「${fp.held.name}」`,
        run: () => FPController.placeHeldPickup(),
      };
    }
    if (window.__HIKARI_WILDLIFE_V3__ && typeof window.__HIKARI_WILDLIFE_V3__.findNearestInteractable === 'function') {
      const wlHit = window.__HIKARI_WILDLIFE_V3__.findNearestInteractable(fp, 2.85, firstHit);
      if (wlHit && wlHit.ent) {
        return {
          label: wlHit.label,
          run: () => window.__HIKARI_WILDLIFE_V3__.interactEntity(wlHit.ent, 'E', fp),
        };
      }
    }
    const _aimedAtAnimal = (obj, pos, maxD) => {
      if (firstHit && firstHit.object && firstHit.distance <= maxD && obj && isDescendantOf(firstHit.object, obj)) return true;
      const dist = p.distanceTo(pos);
      if (dist > maxD || dist > occDist - 0.05) return false;
      return isFacing(fp, pos.x, pos.y, pos.z, 0.94);
    };
    if (_aimedAtAnimal(calicoCat, calicoCat.position, 2.25)) return { label: '[E] 轻轻摸摸三花猫', run: petCat };
    if (_aimedAtAnimal(null, V(egretAI.x, 0.4, egretAI.z), 2.85) && Math.abs(fp.y - 0.05) < 1.2) return { label: '[E] 轻声呼唤白鹭', run: greetEgret };
    if (_aimedAtAnimal(salamander, salamander.position, 2.2)) return { label: '[E] 观察洞穴蓝斑小蝾螈', run: greetSalamander };
    if (window.__heroBird && window.__heroBird.isPerched && _aimedAtAnimal(window.__heroBird.bird, window.__heroBird.bird.position, 4.5)) {
      return { label: '[E] 惊飞电线上的大麻雀', run: () => window.__heroBird.scare('click') };
    }
    if (window.__westInteract && window.__westInteract.findFP) {
      const wAct = window.__westInteract.findFP(fp, p, isFacing, firstHit);
      if (wAct) return wAct;
    }
    if (window.DioramaWildlifeKit && window.DioramaWildlifeKit.findFP) {
      const wAct = window.DioramaWildlifeKit.findFP(fp, p, isFacing);
      if (wAct) return wAct;
    }
    if (window.__northInteract && window.__northInteract.findFP) {
      const nAct = window.__northInteract.findFP(fp, p, isFacing);
      if (nAct) return nAct;
    }
    if (!_isAnyHeldNow()) {
      if (!fp.snowballMesh && fp.pitch < -0.48 && typeof WorldState !== 'undefined' && WorldState.snowDepth > 0.35 && fp.y > -0.22 && !(fp.x > -5.75 && fp.x < 1.35 && fp.z > -5.85 && fp.z < 0.95 && fp.y < 5.75) && !(fp.x > 7.85 && fp.x < 13.65 && fp.z > -6.05 && fp.z < 1.05 && fp.y < 6.45)) {
        return { label: '[E] 捧雪搓一个雪球（按 G 掷出）', run: () => {
          const sbm = new T.Mesh(new T.SphereGeometry(0.085, 8, 7), new T.MeshToonMaterial({ color: 0xf7fcff, gradientMap: toonRamp }));
          sbm.position.set(0, 0, 0);
          heldSlot.add(sbm);
          fp.snowballMesh = sbm;
          AudioEngine.snowPack();
          VFXSystem.spawnSnowPuff(fp.x, fp.y + 0.25, fp.z, 6);
          showToast('你弯腰捧起一把松软的白雪搓成雪球，按 [G] 可以朝街角任意目标掷出！', 2800);
        }};
      }
    }
    return null;
  }

  // 全局微缩沙盘模式下的鼠标点击交互（区分拖动旋转与轻点点击！）
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  let downX = 0, downY = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if ((window.HKRuntime && window.HKRuntime.inputArbiter && window.HKRuntime.inputArbiter.isRightClickCameraOnly(e)) || e.button !== 0 || fp.active || window.__HIKARI_WORKBENCH_ACTIVE || window.__hkBinocularActive) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    // 精准射线直击检测：直接按射线距目标中心点的距离排序（彻底穿透丁达尔光束、树叶与玻璃，室内钢琴、板凳、动物一击必中！）
    const ray = raycaster.ray;
    const directTargets = [
      { pos: V(-3.53, 3.30, -1.39), r: 0.95, run: playPiano },
      { pos: V(-4.42, 0.65,  4.98), r: 1.35, run: triggerCarAlarm },
      { pos: V( 1.51, 1.05,  1.23), r: 0.85, run: hitVending },
      { pos: V( 5.55, 2.25,  1.50), r: 1.10, run: triggerTrafficLight },
      { pos: V(-6.10, 1.15,  8.26), r: 0.85, run: () => {
        AudioEngine.phoneBusy();
        if (window.__hkParkPhoneEntry && window.HKProps) window.HKProps.triggerWorldPropEntry(window.__hkParkPhoneEntry);
        showToast('推开锈迹电话亭玻璃门，听筒里传来断断续续的「嘟——嘟——」忙音，仿佛线路另一头还连着几十年前的夏天。');
      } },
      { pos: V( 9.18, -3.25, -4.75), r: 0.72, run: () => { AudioEngine.impact('wood', 0.4); showToast('旋钮咔哒一声，地下室旧收音机传出一小段海浪般的沙沙白噪。'); } },
      { pos: V(11.85, -2.85, 11.45), r: 0.85, run: () => { gateOpen = 1.0; AudioEngine.gateBeep(); if (liveGateFlapL && liveGateFlapR) { liveGateFlapL.rotation.y = 1.42; liveGateFlapR.rotation.y = -1.42; liveGateLedMat.emissiveIntensity = 1.6; } showToast('地铁第 2 通道残电改札机亮起一线绿光，发出「ピッ」声弹开了闸门！'); } },
      { pos: calicoCat.position.clone(), r: 0.58, run: petCat },
      { pos: V(egretAI.x, 0.40, egretAI.z), r: 0.65, run: greetEgret },
      { pos: salamander.position.clone(), r: 0.55, run: greetSalamander },
    ];
    const swPos = new T.Vector3(); swingSeat.getWorldPosition(swPos); swPos.y -= 1.45;
    directTargets.push({ pos: swPos, r: 0.72, run: () => { swingPhys.omega += 2.8; AudioEngine.swingCreak(); showToast('轻轻推了推废墟公园的旧秋千。', 2000); } });

    // 把所有拾取故事小物与全图可推动刚体（含室内钢琴凳、高脚凳、桌椅、木篓子、自行车）全部加入直击候选！
    for (const pk of AssetRegistry.pickups) {
      if (pk.held) continue;
      directTargets.push({ pos: pk.obj.position.clone(), r: 0.42, run: () => {
        Physics3D.applyImpulse(pk.body, range(-0.4, 0.4), 0.75, range(-0.4, 0.4), range(-4, 4), range(-4, 4), range(-4, 4));
        AudioEngine.pickup(); showToast(`「${pk.name}」：${pk.story}`, 4200);
      }});
    }
    for (const b of Physics3D.bodies) {
      if (b.held) continue;
      const bp = V(b.obj.position.x, b.obj.position.y + b.cy, b.obj.position.z);
      directTargets.push({ pos: bp, r: Math.max(0.45, b.r + 0.15), run: () => {
        const dir = bp.clone().sub(camera.position).setY(0).normalize();
        if (b.isBike) { Physics3D.applyImpulse(b, dir.x * 1.4, 0, dir.z * 1.4, 0, 0.35, 0); b.bikeRollVel += 1.65; }
        else if (b.mode === 'tippable') { Physics3D.applyImpulse(b, dir.x * 1.4, 0, dir.z * 1.4, 0, 0.4, 0); b.tipped = !b.tipped; b.tipAxisX = dir.z; b.tipAxisZ = -dir.x; if (!b.tipped) b.tipAngle = 0; }
        else { Physics3D.applyImpulse(b, dir.x * 1.5, 0, dir.z * 1.5, 0, range(-0.5, 0.5), 0); b.vRockX += dir.z * 1.8; b.vRockZ -= dir.x * 1.8; }
        AudioEngine.impact(b.matType, 0.55); showToast(`轻推了一下「${b.name}」！`, 1800);
      }});
    }

    // 通用 v3.0 HKProps 机械/电子点击交互（路灯频闪、开井盖/垃圾桶盖、配电箱、家电等）
    if (Array.isArray(window.__HIKARI_PROP_INTERACTIVES) && window.HKProps && typeof window.HKProps.triggerWorldPropEntry === 'function') {
      const _pb = new T.Box3(), _pc = new T.Vector3(), _ps = new T.Vector3();
      for (const pe of window.__HIKARI_PROP_INTERACTIVES) {
        if (!pe || pe.manualOnly || !pe.root || !pe.root.parent || !pe.root.visible) continue;
        _pb.setFromObject(pe.root);
        if (_pb.isEmpty()) continue;
        _pb.getCenter(_pc); _pb.getSize(_ps);
        const rad = clamp(Math.max(_ps.x, _ps.y, _ps.z) * 0.45, 0.36, 0.92);
        directTargets.push({ pos: _pc.clone(), r: rad, run: () => {
          const r = window.HKProps.triggerWorldPropEntry(pe);
          AudioEngine.impact('metal', 0.42);
          if (r && r.text) showToast(r.text, 2800);
        }});
      }
    }

    let bestHit = null, bestCamD = Infinity;
    for (const dtgt of directTargets) {
      if (ray.distanceToPoint(dtgt.pos) <= dtgt.r) {
        const cd = dtgt.pos.distanceTo(camera.position);
        if (cd < bestCamD) { bestCamD = cd; bestHit = dtgt; }
      }
    }
    if (bestHit) { bestHit.run(); return; }

    // 兜底：检测点击垂落电线或水面水塘
    const hits = raycaster.intersectObjects(scene.children, true).filter(h => h.object.isMesh && !h.object.material?.depthWrite === false);
    if (!hits.length) return;
    const pt = hits[0].point;
    // 1) 检测是否点击了可拾取故事小物（全局模式直接弹跳 + 展示轻叙事！）
    for (const pk of AssetRegistry.pickups) {
      if (pk.held) continue;
      if (pt.distanceTo(pk.obj.position) < 0.48) {
        Physics3D.applyImpulse(pk.body, range(-0.4, 0.4), 0.75, range(-0.4, 0.4), range(-4, 4), range(-4, 4), range(-4, 4));
        AudioEngine.pickup();
        showToast(`「${pk.name}」：${pk.story}`, 4200);
        return;
      }
    }
    // 2) 检测是否点击了全图任意可推动刚体（自行车、桌椅、高脚凳、木篓子、路障锥等！）
    for (const b of Physics3D.bodies) {
      if (b.held) continue;
      if (pt.distanceTo(V(b.obj.position.x, b.obj.position.y + b.cy, b.obj.position.z)) < Math.max(0.52, b.r + 0.24)) {
        const dir = pt.clone().sub(camera.position).setY(0).normalize();
        if (b.isBike) {
          Physics3D.applyImpulse(b, dir.x * 1.4, 0, dir.z * 1.4, 0, 0.35, 0);
          b.bikeRollVel += 1.65;
        } else if (b.mode === 'tippable') {
          Physics3D.applyImpulse(b, dir.x * 1.5, 0, dir.z * 1.5, 0, 0.4, 0);
          b.tipped = !b.tipped; b.tipAxisX = dir.z; b.tipAxisZ = -dir.x;
          if (!b.tipped) b.tipAngle = 0;
        } else {
          Physics3D.applyImpulse(b, dir.x * 1.6, 0, dir.z * 1.6, 0, range(-0.6, 0.6), 0);
          b.vRockX += dir.z * 1.8; b.vRockZ -= dir.x * 1.8;
        }
        AudioEngine.impact(b.matType, 0.55);
        showToast(`轻推了一下「${b.name}」！`, 1800);
        return;
      }
    }
    if (window.HKWorldUnifier && typeof window.HKWorldUnifier.handleClick === 'function' && hits[0] && window.HKWorldUnifier.handleClick(hits[0].object, pt)) return;
    if (window.__westInteract && window.__westInteract.handleClick && window.__westInteract.handleClick(pt)) return;
    if (window.DioramaWildlifeKit && window.DioramaWildlifeKit.handleClick && window.DioramaWildlifeKit.handleClick(pt)) return;
    if (window.__northInteract && window.__northInteract.handleClick && window.__northInteract.handleClick(pt)) return;
    // 2.5) 全局模式点击地下室旧收音机 & 地铁第 2 通道残电闸机！
    if (pt.distanceTo(V(9.18, -3.25, -4.75)) < 0.85) {
      AudioEngine.impact('wood', 0.4);
      showToast('旋钮咔哒一声，地下室旧收音机传出一小段海浪般的沙沙白噪。');
      return;
    }
    if (Math.hypot(pt.x - 11.85, pt.z - 11.45) < 1.05 && pt.y < -1.8) {
      gateOpen = 1.0; AudioEngine.gateBeep();
      if (liveGateFlapL && liveGateFlapR) { liveGateFlapL.rotation.y = 1.42; liveGateFlapR.rotation.y = -1.42; liveGateLedMat.emissiveIntensity = 1.6; }
      showToast('地铁第 2 通道残电改札机亮起一线绿光，发出「ピッ」声弹开了闸门！');
      return;
    }
    // 2) 检测点击动物（三花猫 / 白鹭）
    if (pt.distanceTo(calicoCat.position) < 0.85) { startleCat(); return; }
    if (pt.distanceTo(V(egretAI.x, 0.35, egretAI.z)) < 0.95) {
      AudioEngine.birdFlap();
      egretAI.state = 'walk'; egretAI.tx = egretAI.x > 11.3 ? 9.2 : 13.4; egretAI.tz = egretAI.z > 4.4 ? 2.7 : 6.1;
      egretWingL.rotation.x = 0.72; egretWingR.rotation.x = -0.72;
      showToast('白鹭被轻点惊动，扑腾着白翼小跑向了水洼另一头。', 2400);
      return;
    }
    // 3) 检测点击核心交互机关（旧车、贩卖机、旧钢琴、公用电话亭、公园秋千、水面水塘）
    if (Math.abs(pt.x + 4.42) < 1.35 && Math.abs(pt.z - 4.98) < 0.95 && pt.y < 1.5) { triggerCarAlarm(); return; }
    if (Math.hypot(pt.x - 1.51, pt.z - 1.23) < 0.95 && pt.y < 2.2) { hitVending(); return; }
    if (pt.distanceTo(V(-3.53, 3.2, -1.39)) < 1.15) { playPiano(); return; }
    if (pt.distanceTo(V(-6.10, 1.15, 8.26)) < 1.05) {
      AudioEngine.phoneBusy();
      if (window.__hkParkPhoneEntry && window.HKProps) window.HKProps.triggerWorldPropEntry(window.__hkParkPhoneEntry);
      showToast('推开锈迹电话亭玻璃门，听筒里传来断断续续的「嘟——嘟——」忙音，仿佛线路另一头还连着几十年前的夏天。');
      return;
    }
    const sw = new T.Vector3(); swingSeat.getWorldPosition(sw); sw.y -= 1.45;
    if (pt.distanceTo(sw) < 0.95) { swingPhys.omega += 2.6; AudioEngine.swingCreak(); showToast('轻轻推了推废墟公园的旧秋千。', 2000); return; }
    if (typeof wirePath !== 'undefined') {
      for (let s = 0; s <= 10; s++) {
        const wp = wirePath.getPoint(s / 10);
        if (pt.distanceTo(wp) < 0.75) {
          window._cableSwayVel = (window._cableSwayVel || 0) + 4.2;
          VFXSystem.spawnElectricSparks(wp.x, wp.y, wp.z, 12);
          AudioEngine.electricZap(wp);
          if (typeof WildlifeSystem !== 'undefined') WildlifeSystem.stunSparrows(wp); else showToast('拨动垂落的残破电线，爆出一串滋滋作响的蓝白电火花！', 2400);
          return;
        }
      }
    }
    const wz = AssetRegistry.queryWater(pt.x, pt.y, pt.z);
    if (wz) {
      VFXSystem.spawnWaterRipple(pt.x, wz.y, pt.z, 4.8);
      VFXSystem.spawnSplash(pt.x, wz.y, pt.z, 7);
      AudioEngine.splash(0.9);
      onWorldImpact('water', pt, null);
      showToast('水面泛起一圈涟漪，水底的小鱼受惊四散游开了。', 2200);
    }
  });

  return { showToast, startleCat, triggerCarAlarm, playPiano, hitVending, onWorldImpact, findAction, update, triggerCarAlarm, triggerTrafficLight };
})();

// ----------------------------------------------------------------------------
// [Module 6] FPController —— 第一人称角色控制器、防粘键、涉水特效与分材质脚步声
// ----------------------------------------------------------------------------
// 统一第一人称运动学常量 (Stage 2: 与 fp_studio_mode.js / protocol_handlers.js / hk_world_unifier.js 对齐)
const FP_KCC = (() => {
  const pb = window.HKRuntime && window.HKRuntime.physicsBridge;
  const c = pb && typeof pb.getKccConstants === 'function' ? pb.getKccConstants() : null;
  return {
    walkSpeed: c && Number.isFinite(c.walkSpeed) ? c.walkSpeed : 3.3,
    runSpeed: c && Number.isFinite(c.runSpeed) ? c.runSpeed : 5.0,
    standEyeH: c && Number.isFinite(c.standEyeH) ? c.standEyeH : 1.48,
    stepHeight: c && Number.isFinite(c.stepHeight) ? c.stepHeight : 0.34,
  };
})();
const fp = {
  active: false,
  x: 4.2, y: 0.08, z: 4.8, vy: 0,
  yaw: 2.35, pitch: -0.04,
  onGround: true, eyeH: FP_KCC.standEyeH, radius: 0.30, stepSmoothY: 0,
  held: null, dragging: false, lastX: 0, lastY: 0,
  egretFleeCD: 0, swingHitCD: 0, rustleCD: 0, stepDist: 0, lastT: 0,
};

const FPController = (() => {
  const keys = {};
  const fpCrosshair = document.getElementById('fpCrosshair');
  const fpPrompt = document.getElementById('fpPrompt');
  const fpHelp = document.getElementById('fpHelp');
  const fpToggleBtn = document.getElementById('fpToggleBtn');
  const hudHintText = document.getElementById('hudHintText');

  function clearAllKeys() { for (const k in keys) keys[k] = false; fp.dragging = false; }
  window.addEventListener('blur', clearAllKeys);
  document.addEventListener('visibilitychange', clearAllKeys);
  document.addEventListener('pointerlockchange', clearAllKeys);

  function toggle(forceState) {
    const next = forceState !== undefined ? forceState : !fp.active;
    if (next === fp.active) return;
    fp.active = next;
    controls.enabled = !fp.active;
    if (window.HKRuntime && window.HKRuntime.inputArbiter) {
      if (fp.active) window.HKRuntime.inputArbiter.pushMode('fp', { allowRmbDrag: true, allowPointerLock: true, allowWasd: true });
      else window.HKRuntime.inputArbiter.popMode('fp');
    }
    if (!fp.active && window.HKWeatherUniforms && window.HKWeatherUniforms.uPlayerPos) window.HKWeatherUniforms.uPlayerPos.value.w = 0;
    clearAllKeys();
    fpToggleBtn.classList.toggle('in-fp', fp.active);
    fpToggleBtn.textContent = fp.active ? '🗺️ 返回微缩沙盘 (V)' : '🚶 第一人称漫游 (V)';
    fpCrosshair.style.display = fp.active ? 'block' : 'none';
    fpHelp.style.display = fp.active ? 'block' : 'none';
    hudHintText.style.display = fp.active ? 'none' : 'block';
    if (!fp.active) {
      fpPrompt.style.display = 'none';
      if (window.HKRuntime && window.HKRuntime.heldController && typeof window.HKRuntime.heldController.hidePlacementPreview === 'function') {
        window.HKRuntime.heldController.hidePlacementPreview();
      }
      const uwEl = document.getElementById('underwaterOverlay'); if (uwEl) uwEl.style.opacity = '0';
      if (window.HKRuntime && window.HKRuntime.inputArbiter) window.HKRuntime.inputArbiter.exitPointerLock('fp');
      else if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    } else {
      InteractionSystem.showToast('已进入「ひかり坂」第一人称漫游！拖动或双击锁定视角，WASD 漫步，E 交互/拾取，G 抛掷。', 4500);
    }
    dirty = true;
  }
  fpToggleBtn.addEventListener('click', () => toggle());

  function tossHeld() {
    if (fp.snowballMesh) {
      const wp = new T.Vector3(); heldSlot.getWorldPosition(wp);
      heldSlot.remove(fp.snowballMesh); fp.snowballMesh = null;
      const dir = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
      const vel = V(dir.x * 11.5, dir.y * 9.5 + 2.2, dir.z * 11.5);
      AudioEngine.toss();
      VFXSystem.spawnSnowball(wp, vel, (hitPt) => {
        if (hitPt.distanceTo(V(-4.42, 0.65, 4.98)) < 1.8) InteractionSystem.triggerCarAlarm();
        else if (hitPt.distanceTo(V(7.32, 2.2, 1.55)) < 1.35) { InteractionSystem.triggerTrafficLight(); VFXSystem.spawnSnowPuff(7.32, 3.1, 1.55, 12); }
        else if (typeof wirePath !== 'undefined') {
          for (let k = 0; k <= 12; k++) {
            const p = wirePath.getPoint(k / 12);
            if (hitPt.distanceTo(p) < 0.75) {
              VFXSystem.spawnSnowPuff(p.x, p.y, p.z, 10);
              window._cableSwayVel = (window._cableSwayVel || 0) + 4.0;
              WildlifeSystem.stunSparrows(p);
              break;
            }
          }
        }
      });
      return;
    }
    if (!fp.held) return;
    const pk = fp.held; fp.held = null; pk.held = false;
    if (window.HKRuntime && window.HKRuntime.heldController && typeof window.HKRuntime.heldController.hidePlacementPreview === 'function') {
      window.HKRuntime.heldController.hidePlacementPreview();
    }
    const wp = new T.Vector3(); heldSlot.getWorldPosition(wp);
    heldSlot.remove(pk.obj);
    pk.obj.position.copy(wp); pk.obj.quaternion.copy(fpCamera.quaternion);
    dynProps.add(pk.obj);
    if (pk.obj && pk.obj.userData) { pk.obj.userData.__hkHeld = false; pk.obj.userData.__hkDynamicBody = true; }
    if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') window.HKProps.invalidateColliderCache(pk.obj);
    const dir = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
    if (pk.body) {
      pk.body.held = false;
      const massScale = clamp(1.15 / Math.sqrt(Math.max(0.25, pk.body.mass || 0.3)), 0.55, 1.05);
      pk.body.vel.set(dir.x * 5.6 * massScale, dir.y * 4.8 * massScale + 1.85, dir.z * 5.6 * massScale);
      pk.body.angVel.set(range(-6, 6), range(-4, 4), range(-6, 6));
      pk.body._settleErr = 1.0;
      Physics3D.wake(pk.body);
    } else {
      const gx = fp.x + dir.x * 0.9, gz = fp.z + dir.z * 0.9;
      const gy = (window.HikarizakaZoneAPI && window.HikarizakaZoneAPI.queryFloorHeight(gx, gz, fp.y + 0.6)) ?? fp.y;
      pk.obj.position.set(gx, gy + 0.03, gz);
      pk.obj.rotation.set(0, fp.yaw, 0);
    }
    AudioEngine.toss();
    InteractionSystem.showToast(`抛出了「${pk.name}」。`, 1600);
  }

  // [Class 85] 手持可拾取物/可分离件精准轻放（与 3D 实时放置预览 100% 同点同姿态）
  function placeHeldPickup() {
    if (!fp.held) return false;
    const pk = fp.held;
    const hc = window.HKRuntime && window.HKRuntime.heldController;
    let plan = null;
    if (hc && typeof hc.solveWorldPlacement === 'function' && typeof scene !== 'undefined') {
      plan = hc.solveWorldPlacement({
        scene,
        camera: fpCamera,
        heldObj: pk.obj,
        heldSlot,
        fp,
        maxDist: 2.75,
      });
      if (plan && !plan.allowed) {
        InteractionSystem.showToast(`🚫 ${plan.reason || '此处无法平稳放置'}`, 1600);
        return true;
      }
    }
    fp.held = null;
    pk.held = false;
    if (hc && typeof hc.hidePlacementPreview === 'function') hc.hidePlacementPreview();
    if (pk.obj.parent) pk.obj.parent.remove(pk.obj);
    dynProps.add(pk.obj);
    const placeW = (plan && plan.worldPos)
      ? plan.worldPos.clone()
      : (() => {
          const px = fp.x - Math.sin(fp.yaw) * 1.05;
          const pz = fp.z - Math.cos(fp.yaw) * 1.05;
          const py = Physics3D.getFloorHeight(px, pz, fp.y + 0.55, true);
          return new T.Vector3(px, py, pz);
        })();
    const yOff = (plan && Number.isFinite(plan.localMinY)) ? (-plan.localMinY) : ((pk.body && pk.body.restHy) || 0.03);
    pk.obj.position.set(placeW.x, placeW.y + yOff + 0.004, placeW.z);
    pk.obj.quaternion.identity();
    pk.obj.rotation.set(0, (plan && Number.isFinite(plan.yaw)) ? plan.yaw : fp.yaw, 0);
    if (pk.obj.userData) {
      pk.obj.userData.__hkHeld = false;
      pk.obj.userData.__hkDynamicBody = true;
    }
    if (pk.body) {
      pk.body.held = false;
      pk.body.tipped = false;
      pk.body.tipAngle = 0;
      pk.body.vel.set(0, 0, 0);
      pk.body.angVel.set(0, 0, 0);
      pk.body.sleeping = true;
    }
    if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') {
      window.HKProps.invalidateColliderCache(pk.obj);
    }
    AudioEngine.impact((pk.body && pk.body.matType) || 'wood', 0.32, pk.obj.position);
    InteractionSystem.showToast(`✅ 已轻放「${pk.name}」`, 1500);
    return true;
  }

  window.addEventListener('keydown', (e) => {
    const c = e.code; keys[c] = true;
    const arbiter = window.HKRuntime && window.HKRuntime.inputArbiter;
    const action = arbiter ? arbiter.resolveAction(c) : null;
    if (c === 'KeyV') { e.preventDefault(); toggle(); return; }
    if ((action === 'RETURN_OR_BINOCULAR' || c === 'KeyZ') && !e.repeat) {
      if (!window.__hkBinocularActive && fp.active && fp.tetheredHandset) {
        e.preventDefault();
        const thZ = fp.tetheredHandset;
        if (typeof thZ.hangUp === 'function') thZ.hangUp();
        fp.tetheredHandset = null;
        AudioEngine.impact('metal', 0.35);
        InteractionSystem.showToast(`已将「${thZ.label || '连线听筒'}」归位放回。`, 2000);
        return;
      }
      if (window.HKWorldUnifier && window.HKWorldUnifier.handleKey('KeyZ', fp.active ? fpCamera : camera)) {
        e.preventDefault();
        return;
      }
    }
    if (!fp.active) return;
    if (c === 'KeyC' && !e.repeat) {
      e.preventDefault();
      const inLowPipe = (fp.x > 10.65 && fp.x < 12.15 && fp.z < -7.08 && fp.z > -17.55 && fp.y < -1.45);
      if (fp.crouch && inLowPipe) {
        InteractionSystem.showToast('圆形排水涵管内净高不足，请钻出管口后再按 C 起身！', 2200);
      } else {
        fp.crouch = !fp.crouch;
        InteractionSystem.showToast(fp.crouch ? '已蹲伏 (可钻入圆形排水涵管，再按 C 起身)' : '已恢复站立姿态', 1600);
      }
      return;
    }
    if (c === 'Space' && window.HKWorldUnifier && typeof window.HKWorldUnifier.isSeated === 'function' && window.HKWorldUnifier.isSeated()) {
      e.preventDefault(); window.HKWorldUnifier.standUp(false); return;
    }
    if (c === 'Space' && fp.onGround) {
      const inLowPipe = (fp.x > 10.65 && fp.x < 12.15 && fp.z < -7.08 && fp.z > -17.55 && fp.y < -1.45);
      if (!inLowPipe) { e.preventDefault(); fp.vy = 4.65; fp.onGround = false; fp.stepSmoothY = 0; }
    }
    if (action === 'INTERACT' || c === 'KeyE') {
      e.preventDefault();
      const a = InteractionSystem.findAction(fp);
      if (a) a.run();
      else if (window.HKWorldUnifier) window.HKWorldUnifier.handleKey('KeyE', fpCamera);
    }
    if (action === 'THROW' || c === 'KeyG') {
      e.preventDefault();
      if (fp.tetheredHandset) {
        fp.tetheredHandset.detachToDangle();
        fp.tetheredHandset = null;
        AudioEngine.impact('metal', 0.42);
        InteractionSystem.showToast('你松开了听筒，它连着金属软管垂落回去轻轻晃动。', 2400);
      } else if (window.__pierHeldProp && typeof window.__dropPierHeldProp === 'function') {
        window.__dropPierHeldProp(true);
      } else if (window.HKWorldUnifier && window.HKWorldUnifier.handleKey('KeyG', fpCamera)) {
        // handled by unified HKProps throw bridge
      } else {
        tossHeld();
      }
    }
    if (action === 'GENTLE_PLACE_OR_TIP' || c === 'KeyQ') {
      if (window.__pierHeldProp && typeof window.__dropPierHeldProp === 'function') {
        e.preventDefault(); window.__dropPierHeldProp(false);
      } else if (fp.held) {
        e.preventDefault(); placeHeldPickup();
      } else if (window.HKWorldUnifier && window.HKWorldUnifier.handleKey('KeyQ', fpCamera)) {
        e.preventDefault();
      }
    }
    if (action === 'USE_HELD' || c === 'KeyU') {
      if (fp.tetheredHandset) {
        e.preventDefault();
        if (typeof fp.tetheredHandset.onUse === 'function') {
          const msg = fp.tetheredHandset.onUse();
          if (msg) InteractionSystem.showToast(msg, 2200);
        } else {
          InteractionSystem.showToast('📞 听筒传来清晰的昭和模拟拨号长音「嘟——」', 2000);
        }
        return;
      }
      if (window.HKWorldUnifier && window.HKWorldUnifier.handleKey('KeyU', fpCamera)) {
        e.preventDefault();
      }
    }

  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  renderer.domElement.addEventListener('mousedown', (e) => {
    if (!fp.active || window.__hkBinocularActive) return;
    const isRmb = window.HKRuntime && window.HKRuntime.inputArbiter && window.HKRuntime.inputArbiter.isRightClickCameraOnly(e);
    if (e.button !== 0 && !isRmb) return;
    fp.dragging = true; fp.lastX = e.clientX; fp.lastY = e.clientY;
  });
  renderer.domElement.addEventListener('contextmenu', (e) => {
    if (fp.active || window.__hkBinocularActive) {
      e.preventDefault();
      fp.dragging = false;
    }
  });
  window.addEventListener('blur', () => { fp.dragging = false; });
  window.addEventListener('mouseup', () => { fp.dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!fp.active || window.__hkBinocularActive) return;
    let dx = 0, dy = 0;
    if (document.pointerLockElement === renderer.domElement) { dx = e.movementX; dy = e.movementY; }
    else if (fp.dragging) { dx = e.clientX - fp.lastX; dy = e.clientY - fp.lastY; fp.lastX = e.clientX; fp.lastY = e.clientY; }
    else return;
    fp.yaw -= dx * 0.0032;
    fp.pitch = clamp(fp.pitch - dy * 0.0028, -1.22, 1.18);
  });
  renderer.domElement.addEventListener('dblclick', () => {
    if (!fp.active) return;
    if (window.HKRuntime && window.HKRuntime.inputArbiter) {
      window.HKRuntime.inputArbiter.requestPointerLock(renderer.domElement, 'fp');
    } else if (renderer.domElement.requestPointerLock) {
      try { renderer.domElement.requestPointerLock(); } catch (_) {}
    }
  });

  function isOutdoorDryOfRoofs(x, y, z) {
    if (y < -0.22) return false;
    if (x > -5.75 && x < 1.35 && z > -5.85 && z < 0.95 && y < 5.75) return false;
    if (x > 7.85 && x < 13.65 && z > -6.05 && z < 1.05 && y < 6.45) return false;
    if (x > 1.65 && x < 6.45 && z > 8.45 && z < 12.2 && y < 1.85) return false;
    if (window.HikarizakaZoneAPI && window.HikarizakaZoneAPI.isInsideSnowShelter(x, y, z)) return false;
    return true;
  }
  function isFrozenWater(waterZone) {
    return !!(waterZone && waterZone.y > -1.0 && typeof WorldState !== 'undefined' && WorldState.iceThickness > 0.55);
  }
  function detectSurface(x, y, z, waterZone) {
    if (waterZone) return isFrozenWater(waterZone) ? 'ice' : 'water';
    if (typeof WorldState !== 'undefined' && WorldState.snowDepth > 0.28 && isOutdoorDryOfRoofs(x, y, z)) return 'snow';
    if (x < 3.2 && z > 9.0 && y > -0.5) return 'grass';
    if (y < -2.0) return 'tile';
    if (x > 7.8 && x < 13.7 && z > -6.2 && z < 1.2) return 'wood';
    return 'asphalt';
  }

  const _fpPhysAccum = (window.HKPhysicsKernel && window.HKPhysicsKernel.FixedTimestepAccumulator)
    ? new window.HKPhysicsKernel.FixedTimestepAccumulator(1 / 120, 0.05, 8)
    : null;

  function update(t) {
    const dt = Math.min(0.04, Math.max(0.001, t - fp.lastT));
    fp.lastT = t;
    VFXSystem.update(dt, t);
    if (_fpPhysAccum) {
      _fpPhysAccum.advance(dt, (fdt) => Physics3D.step(fdt, t, InteractionSystem.onWorldImpact));
    } else {
      Physics3D.step(dt, t, InteractionSystem.onWorldImpact);
    }
    InteractionSystem.update(dt, t, fp, fp.active);
    // 同步玩家第一人称角色到野生动物动态碰撞池（让鸭子、白鹭、小猫、小鱼都能实时感知并避让玩家）
    const _w3P = window.__HIKARI_WILDLIFE_V3__;
    if (_w3P && Array.isArray(_w3P.dynamicAgents)) {
      let _pAg = _w3P.dynamicAgents.find((a) => a && a.isPlayer);
      if (!_pAg) {
        _pAg = { id: 'player', x: fp.x, y: fp.y, z: fp.z, r: Math.max(0.36, fp.radius || 0.34), isPlayer: true, active: !!fp.active };
        _w3P.dynamicAgents.push(_pAg);
      }
      _pAg.x = fp.x; _pAg.y = fp.y; _pAg.z = fp.z; _pAg.active = !!fp.active;
    }
    if (!fp.active) return;
    if (window.__hkBinocularActive) return;

    const fwd = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    const str = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
    if (window.HKWorldUnifier && typeof window.HKWorldUnifier.isSeated === 'function' && window.HKWorldUnifier.isSeated()) {
      if (fwd !== 0 || str !== 0) window.HKWorldUnifier.standUp(false);
      return;
    }
    const _onLadderNow = !!(fp.onLadder && window.HKRuntime && window.HKRuntime.protocols && typeof window.HKRuntime.protocols.stepLadder === 'function');
    if (keys['ArrowLeft'])  fp.yaw += 2.0 * dt;
    if (keys['ArrowRight']) fp.yaw -= 2.0 * dt;

    const waterZone = AssetRegistry.queryWater(fp.x, fp.y, fp.z);
    const frozenIce = isFrozenWater(waterZone);
    const inSnow = !waterZone && typeof WorldState !== 'undefined' && WorldState.snowDepth > 0.45 && isOutdoorDryOfRoofs(fp.x, fp.y, fp.z);
    let tmvx = 0, tmvz = 0;
    if (!_onLadderNow && (fwd !== 0 || str !== 0)) {
      const len = Math.hypot(fwd, str), fn = fwd / len, sn = str / len;
      const sinY = Math.sin(fp.yaw), cosY = Math.cos(fp.yaw);
      const baseSpd = (keys['ShiftLeft'] || keys['ShiftRight']) ? FP_KCC.runSpeed : FP_KCC.walkSpeed;
      const speed = frozenIce ? baseSpd * 1.15 : (waterZone ? baseSpd * 0.74 : (inSnow ? baseSpd * 0.88 : baseSpd));
      tmvx = (-sinY * fn + cosY * sn) * speed;
      tmvz = (-cosY * fn - sinY * sn) * speed;
    }
    // 冰面滑行低摩擦惯性，普通地面干脆停步
    fp.glideX = fp.glideX || 0; fp.glideZ = fp.glideZ || 0;
    const blendK = frozenIce ? Math.min(1, dt * 2.4) : Math.min(1, dt * 18.0);
    fp.glideX = mix(fp.glideX, tmvx, blendK);
    fp.glideZ = mix(fp.glideZ, tmvz, blendK);
    const mvx = frozenIce ? fp.glideX : tmvx;
    const mvz = frozenIce ? fp.glideZ : tmvz;
    const prevFpX = fp.x, prevFpY = fp.y, prevFpZ = fp.z, prevOnGround = fp.onGround;
    const moveSpdMul = (fp.crouch ? 0.65 : 1.0) * (fp._foliageMoveMult || 1.0);
    const candX = fp.x + mvx * moveSpdMul * dt;
    const candZ = fp.z + mvz * moveSpdMul * dt;
    if (window.__HIKARI_SPLIT_ACTIVE_BOUNDS) {
      const sb = window.__HIKARI_SPLIT_ACTIVE_BOUNDS;
      const margin = 0.36;
      const clX = clamp(candX, sb.x0 + margin, sb.x1 - margin);
      const clZ = clamp(candZ, sb.z0 + margin, sb.z1 - margin);
      if ((Math.abs(clX - candX) > 1e-4 || Math.abs(clZ - candZ) > 1e-4) && (!fp._edgeWarnT || t - fp._edgeWarnT > 3.5)) {
        fp._edgeWarnT = t;
        InteractionSystem.showToast('已到达微缩底座边缘。', 1800);
      }
      fp.x = clX; fp.z = clZ;
    } else if (!window.HikarizakaZoneAPI || !window.HikarizakaZoneAPI.hasExtraWalkBounds()) {
      const clX = clamp(candX, -18.85, 35.10);
      fp.x = clX;
      if (candZ > 17.75 && fp.x < 19.65) fp.x = 19.65;
      const maxFpZ = fp.x >= 19.55 ? 25.05 : 17.75;
      const clZ = clamp(candZ, -33.80, maxFpZ);
      if ((Math.abs(fp.x - candX) > 1e-4 || Math.abs(clZ - candZ) > 1e-4) && (!fp._edgeWarnT || t - fp._edgeWarnT > 3.5)) {
        fp._edgeWarnT = t;
        InteractionSystem.showToast('已到达微缩底座边缘。', 1800);
      }
      fp.z = clZ;
    } else {
      const extraB = window.HikarizakaZoneAPI.getExtraWalkBounds();
      const inLegacy = (px, pz) => px >= -18.85 && px <= 35.10 && pz >= -33.80 && pz <= (px >= 19.55 ? 25.05 : 17.75);
      const inAny = (px, pz) => inLegacy(px, pz) || extraB.some(b => px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1);
      if (inAny(candX, candZ)) {
        fp.x = candX; fp.z = candZ;
      } else if (inAny(candX, prevFpZ)) {
        fp.x = candX; fp.z = prevFpZ;
      } else if (inAny(prevFpX, candZ)) {
        fp.x = prevFpX; fp.z = candZ;
      } else if (!inAny(prevFpX, prevFpZ)) {
        // 出生点在新区或边缘时，温和收敛至最近可行走矩形内，绝不瞬移回原 7 区
        let bestX = candX, bestZ = candZ, bestD2 = Infinity;
        const rects = [
          { x0: -18.85, x1: 35.10, z0: -33.80, z1: 17.75 },
          { x0: 19.55, x1: 35.10, z0: -33.80, z1: 25.05 },
          ...extraB,
        ];
        for (const r of rects) {
          const cx = clamp(candX, r.x0, r.x1), cz = clamp(candZ, r.z0, r.z1);
          const d2 = (cx - candX) * (cx - candX) + (cz - candZ) * (cz - candZ);
          if (d2 < bestD2) { bestD2 = d2; bestX = cx; bestZ = cz; }
        }
        fp.x = bestX; fp.z = bestZ;
      }
    }
    // 圆形排水涵管与书店地下室北墙实体碰撞（严格限定在涵管/地下室 X 区间 7.80..15.25，杜绝全图隐形弹回墙！）
    if (fp.y < -1.35 && fp.x >= 7.80 && fp.x <= 15.25) {
      const inPipeZ = (fp.z < -7.12 && fp.z > -17.52);
      const wasInPipeZ = (prevFpZ < -7.12 && prevFpZ > -17.52);
      const nearPipeX = (fp.x > 10.82 && fp.x < 11.98);
      if (wasInPipeZ) {
        // 已在圆形涵管内：严格限制横向范围在管壁内，绝不穿模瞬移到上方马路！
        fp.x = clamp(fp.x, 11.02, 11.78);
      } else if (inPipeZ) {
        if (nearPipeX && fp.crouch) {
          // 蹲伏对准管口进入：平滑收束至管内中心通道
          fp.x = clamp(fp.x, 11.02, 11.78);
        } else {
          // 未蹲下或撞上两侧实体墙：阻挡在门外，绝不穿墙！
          fp.z = prevFpZ >= -7.12 ? -7.04 : -17.58;
          if (nearPipeX && !fp.crouch && (!fp.crouchWarnT || t - fp.crouchWarnT > 2.2)) {
            fp.crouchWarnT = t;
            InteractionSystem.showToast('圆形排水涵管较低，请先按 [C] 蹲下再进入！', 2200);
          }
        }
      }
    }
    const _kccDX = fp.x - prevFpX, _kccDZ = fp.z - prevFpZ;
    fp.x = prevFpX; fp.z = prevFpZ;
    const _fpKccHeight = fp.crouch ? 0.85 : FP_KCC.standEyeH;
    Physics3D.moveAndSlideKCC(fp, _kccDX, _kccDZ, fp.radius, fp.y, _fpKccHeight, dt);
    // [Stage 2] Unified player-contact dispatch (swing/tabletop/foliage) shared with Studio fp_studio_mode.js
    let _contactRes = null;
    const _pbContacts = window.HKRuntime && window.HKRuntime.physicsBridge;
    if (_pbContacts && typeof _pbContacts.stepPlayerContacts === 'function') {
      fp._contactFloorY = -Infinity;
      _contactRes = _pbContacts.stepPlayerContacts({
        x: fp.x, y: fp.y, z: fp.z,
        vx: mvx * moveSpdMul, vz: mvz * moveSpdMul,
        radius: fp.radius, height: _fpKccHeight,
        isSprinting: !!(keys['ShiftLeft'] || keys['ShiftRight']),
      }, dt);
      if (_contactRes) {
        if (_contactRes.moved && Number.isFinite(_contactRes.x) && Number.isFinite(_contactRes.z)) {
          fp.x = _contactRes.x; fp.z = _contactRes.z;
        }
        if (Number.isFinite(_contactRes.floorY)) fp._contactFloorY = _contactRes.floorY;
        if (typeof _contactRes.moveMult === 'number' && Number.isFinite(_contactRes.moveMult)) {
          fp._foliageMoveMult = Math.min(fp._foliageMoveMult != null ? fp._foliageMoveMult : 1.0, _contactRes.moveMult);
        }
        if (_contactRes.softPassIds) fp._swingSoftPassIds = _contactRes.softPassIds;
        if (_contactRes.swingToasts && _contactRes.swingToasts.length > 0 && (!fp._swingToastT || t - fp._swingToastT > 1.6)) {
          fp._swingToastT = t;
          InteractionSystem.showToast('⛓️ ' + _contactRes.swingToasts[0], 1600);
        }
      }
    }
    const _foliageHandledByProp = !!(_contactRes && _contactRes.foliageHandled);
    // [Class 53] 实时向 HKWeatherUniforms 同步角色位置/速度，驱动工坊同款 GPU 植被分拨弯曲、落叶与菌菇微震！
    {
      const wx = window.HKWeatherUniforms;
      if (wx) {
        const pSpd = Math.hypot(mvx, mvz);
        if (!wx.uPlayerPos) wx.uPlayerPos = { value: new T.Vector4(0, 0, 0, 0) };
        if (!wx.uPlayerVel) wx.uPlayerVel = { value: new T.Vector4(0, 0, 0, 0) };
        if (!wx.uFoliageCfg) wx.uFoliageCfg = { value: new T.Vector4(0.82, 0.0, 1.35, 1.0) };
        if (!wx.uBrushDrop) wx.uBrushDrop = { value: new T.Vector4(0, 0, -99, 0) };
        wx.uPlayerPos.value.set(fp.x, fp.y, fp.z, 0.95);
        wx.uPlayerVel.value.set(mvx, mvz, pSpd, Math.atan2(mvz, mvx));
        if (!_foliageHandledByProp) {
          wx.uFoliageCfg.value.set(0.82, 0.0, 1.35, 1.0);
          const nowW = wx.uWindTime ? wx.uWindTime.value : t;
          if (fp._touchedBrushDrop && pSpd > 0.15 && (!fp._brushDropT || nowW - fp._brushDropT > 4.5)) {
            fp._brushDropT = nowW;
            wx.uBrushDrop.value.set(fp.x, fp.z, nowW, 1.0);
          }
          if (fp._touchedMushroom && pSpd > 0.15 && (!fp._mushHitT || nowW - fp._mushHitT > 2.4)) {
            fp._mushHitT = nowW;
            if (!wx.uMushroomHit) wx.uMushroomHit = { value: new T.Vector4(0, -99, 0, -99) };
            const mc = fp._touchedMushroom;
            wx.uMushroomHit.value.set((mc.x0 + mc.x1) * 0.5, (mc.y0 + mc.y1) * 0.5, (mc.z0 + mc.z1) * 0.5, nowW);
          }
        }
      }
    }
    if (typeof window.__northResolveFP === 'function') window.__northResolveFP(fp, mvx, mvz, dt, t);
    if (typeof window.__eastResolveFP === 'function') window.__eastResolveFP(fp, mvx, mvz, dt, t);
    if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI.runFPResolvers(fp, mvx, mvz, dt, t);
    // 玩家与所有地面/水生小动物、鱼群及水面漂浮物(自行车/浮木)双向实体碰撞与实时推动
    if (_w3P && Array.isArray(_w3P.dynamicAgents)) {
      const fpR = fp.radius || 0.34;
      for (let i = 0; i < _w3P.dynamicAgents.length; i++) {
        const da = _w3P.dynamicAgents[i];
        if (!da || da.isPlayer) continue;
        const daY = (typeof da.y === 'number') ? da.y : fp.y;
        if (da.isFloatProp) {
          // 漂浮物按完整人物身高包络判定（深水涉水时脚底低于水面也能用身体平滑推动自行车与木板！）
          if (daY < fp.y - 0.35 || daY > fp.y + 1.85) continue;
          const dx = fp.x - da.x, dz = fp.z - da.z, d = Math.hypot(dx, dz);
          const minD = fpR + (da.r || 0.48);
          if (d < minD && d > 1e-4) {
            const nx = -dx / d, nz = -dz / d, pen = minD - d;
            if (typeof da.onPlayerPush === 'function') {
              da.onPlayerPush(nx, nz, pen, mvx, mvz, dt);
            }
            // 仅给玩家轻微浮力阻尼反馈，避免顶死玩家或瞬间弹飞
            const fpPush = Math.min(0.035, pen * 0.14);
            fp.x += (dx / d) * fpPush;
            fp.z += (dz / d) * fpPush;
          }
          continue;
        }
        if (Math.abs(daY - fp.y) > 1.15) continue;
        const dx = fp.x - da.x, dz = fp.z - da.z, d = Math.hypot(dx, dz);
        const minD = fpR + (da.r || 0.28);
        if (d < minD && d > 1e-4) {
          const push = (minD - d) * 0.65;
          fp.x += (dx / d) * push;
          fp.z += (dz / d) * push;
        }
      }
    }
    if (Array.isArray(window.__surfaceFishPool)) {
      const fpR = fp.radius || 0.34;
      for (let i = 0; i < window.__surfaceFishPool.length; i++) {
        const f = window.__surfaceFishPool[i];
        if (!f || Math.abs(f.y - fp.y) > 0.85) continue;
        const dx = fp.x - f.x, dz = fp.z - f.z, d = Math.hypot(dx, dz);
        const minD = fpR + (f.r || 0.16);
        if (d < minD && d > 1e-4) {
          const push = (minD - d) * 0.35;
          fp.x += (dx / d) * push;
          fp.z += (dz / d) * push;
        }
      }
    }

    // [Class 75] 二次钳制活跃单区边界（防止 KCC/动物/刚体推离把玩家挤出微缩底座外缘掉进虚空）
    if (window.__HIKARI_SPLIT_ACTIVE_BOUNDS) {
      const sb2 = window.__HIKARI_SPLIT_ACTIVE_BOUNDS;
      const m2 = 0.38;
      fp.x = clamp(fp.x, sb2.x0 + m2, sb2.x1 - m2);
      fp.z = clamp(fp.z, sb2.z0 + m2, sb2.z1 - m2);
    }
    // [Class 75] 陡坡/绝壁防穿模阻挡：地面高程单步跃升超过 0.55m 时（如强行撞向塌方陡坡/土崖）自动沿轴滑行或止步，绝不穿进坡体！
    {
      const _candFloorY = Physics3D.getFloorHeight(fp.x, fp.z, fp.y);
      if (fp.onGround && _candFloorY - fp.y > 0.55) {
        const _tryX = Physics3D.getFloorHeight(fp.x, prevFpZ, fp.y);
        const _tryZ = Physics3D.getFloorHeight(prevFpX, fp.z, fp.y);
        if (_tryX - fp.y <= 0.55) {
          fp.z = prevFpZ;
        } else if (_tryZ - fp.y <= 0.55) {
          fp.x = prevFpX;
        } else {
          fp.x = prevFpX; fp.z = prevFpZ;
        }
      }
    }
    let floorY = Physics3D.getFloorHeight(fp.x, fp.z, fp.y);
    if (Number.isFinite(fp._contactFloorY) && fp._contactFloorY > floorY && fp._contactFloorY <= fp.y + 0.48) {
      floorY = fp._contactFloorY;
    }
    fp._contactFloorY = -Infinity;
    const nWater = (typeof window.__northWaterInfo === 'function') ? window.__northWaterInfo(fp.x, fp.z, fp.y) : null;
    const waterDepth = nWater ? (nWater.waterY - floorY) : 0;
    const inLowPipeNow = (fp.x > 10.65 && fp.x < 12.15 && fp.z < -7.08 && fp.z > -17.55 && fp.y < -1.45);
    const wantSwim = !!(nWater && !inLowPipeNow && (fp.inSwim ? waterDepth > 0.82 : waterDepth > 1.05) && fp.y < nWater.waterY - 0.15);
    if (wantSwim && !fp.inSwim) {
      fp.inSwim = true; fp.crouch = false; fp.onGround = false;
      if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(fp.x, nWater.waterY, fp.z, 8);
      if (typeof AudioEngine !== 'undefined' && AudioEngine.splash) AudioEngine.splash(0.75);
    } else if (!wantSwim && fp.inSwim) {
      fp.inSwim = false;
    }

    if (_onLadderNow) {
      // 攀爬书架木梯：由共享 HKRuntime.protocols.stepLadder 驱动 W/S 上下 · A/D 滑移 · Space 跳离
      window.HKRuntime.protocols.stepLadder(dt, keys, { fp, arbiter: window.HKRuntime.inputArbiter });
      fp.vy = 0;
      fp.onGround = true;
    } else if (fp.inSwim && nWater) {
      // 河道自由游泳与上下潜伏：Space 上浮 / Shift 下潜！
      const swimUp = keys['Space'] ? 1 : 0;
      const swimDn = (keys['ShiftLeft'] || keys['ShiftRight']) ? 1 : 0;
      const tgtVy = (swimUp - swimDn) * 2.25;
      fp.vy = mix(fp.vy, tgtVy, Math.min(1, dt * 6.5));
      fp.y += fp.vy * dt;
      const maxSurfY = nWater.waterY - 0.88; // 浮出水面时眼睛刚好高出水面约 0.55m
      const minBedY = floorY + 0.05;
      if (fp.y < minBedY) { fp.y = minBedY; fp.vy = Math.max(0, fp.vy); }
      if (fp.y > maxSurfY) { fp.y = maxSurfY; fp.vy = Math.min(0, fp.vy); }
      fp.onGround = false;
      fp.stepSmoothY = 0;
    } else {
      fp.vy -= 13.5 * dt;
      fp.y += fp.vy * dt;
      if (fp.y <= floorY) {
        fp.y = floorY; fp.vy = 0; fp.onGround = true;
      } else if (prevOnGround && fp.vy <= 0 && (fp.y - floorY) <= 0.28) {
        // 下石阶时脚底平稳贴合下一级踏面，避免逐级微小失重坠落感
        fp.y = floorY; fp.vy = 0; fp.onGround = true;
      } else if (fp.y - floorY > 0.35) {
        fp.onGround = false;
      }
      // 平衡阶梯感：脚部物理即时落踏防穿模；先对历史偏移做 14.5/s 指数回正，再吸收本次 84% 上阶 / 86% 下阶突变，保留约 14~16% 轻快踏步节奏（陡阶单帧眼高跃升约 4~7cm，不跳屏也不滑坡）
      if (fp.stepSmoothY) {
        fp.stepSmoothY *= Math.exp(-dt * 14.5);
        if (Math.abs(fp.stepSmoothY) < 0.0005) fp.stepSmoothY = 0;
      }
      const stepDy = fp.y - prevFpY;
      if (fp.onGround && prevOnGround && Math.abs(stepDy) >= 0.025 && Math.abs(stepDy) <= 0.48) {
        const absorb = stepDy > 0 ? 0.84 : 0.86;
        fp.stepSmoothY = clamp((fp.stepSmoothY || 0) - stepDy * absorb, -0.46, 0.46);
      }
      // [Class 75] 安全立足点记录与虚空防跌落兜底（绝不允许玩家掉入 <-4.60 虚空！）
      if (fp.onGround && fp.y > -4.35 && Number.isFinite(fp.x) && Number.isFinite(fp.z)) {
        fp._safeX = fp.x; fp._safeY = fp.y; fp._safeZ = fp.z;
      } else if (fp.y < -4.60 || !Number.isFinite(fp.y)) {
        fp.x = Number.isFinite(fp._safeX) ? fp._safeX : prevFpX;
        fp.y = Number.isFinite(fp._safeY) ? (fp._safeY + 0.08) : 0.15;
        fp.z = Number.isFinite(fp._safeZ) ? fp._safeZ : prevFpZ;
        fp.vy = 0; fp.onGround = true; fp.stepSmoothY = 0;
      }
    }

    // 脚步声 + 涉水水波纹与水花 + 洞穴暗池惊鱼！
    const stepSpd = Math.hypot(mvx, mvz);
    if (stepSpd > 0.3 && fp.onGround) {
      fp.stepDist += stepSpd * dt;
      if (fp.stepDist > 1.15) {
        fp.stepDist = 0;
        const surf = detectSurface(fp.x, fp.y, fp.z, waterZone);
        AudioEngine.footstep(surf);
        if (surf === 'snow') {
          VFXSystem.spawnFootprint(fp.x, fp.y, fp.z, fp.yaw);
        } else if (waterZone && !frozenIce) {
          VFXSystem.spawnWaterRipple(fp.x, waterZone.y, fp.z, 3.8);
          VFXSystem.spawnSplash(fp.x, waterZone.y, fp.z, 5);
          InteractionSystem.onWorldImpact('water', fp, null);
        } else if (frozenIce) {
          // 冰面脚步惊动冰下小鱼
          InteractionSystem.onWorldImpact('water', fp, null);
        }
      }
    }

    // 穿过植被触发沙沙叶响与飘叶粒子（无阻挡！）
    if (fp.rustleCD > 0) fp.rustleCD -= dt;
    if (stepSpd > 0.3 && fp.rustleCD <= 0) {
      for (const fz of AssetRegistry.foliageZones) {
        if (Math.abs(fp.y - fz.y) < 1.35 && Math.hypot(fp.x - fz.x, fp.z - fz.z) < fz.r) {
          fp.rustleCD = 0.55;
          AudioEngine.rustle();
          VFXSystem.spawnRustleLeaves(fp.x, fp.y, fp.z);
          break;
        }
      }
    }

    // 角色推动 3D 刚体（基于接触点高度与质量施加真实线性冲量 + 翻转扭矩，同时严禁把家具顶穿墙面或推上楼梯！）
    for (const b of Physics3D.bodies) {
      if (b.held) continue;
      if (Math.abs((fp.y + 0.5) - (b.obj.position.y + b.cy)) > Math.max(0.95, b.hy + 0.55)) continue;
      const dx = b.obj.position.x - fp.x, dz = b.obj.position.z - fp.z;
      const d = Math.hypot(dx, dz), minD = fp.radius + Math.max(b.r, 0.14);
      if (d < minD && d > 0.001) {
        const nx = dx / d, nz = dz / d, pen = minD - d;
        const propShare = clamp(1.2 / (0.6 + b.mass), 0.35, 0.85);
        b.obj.position.x += nx * pen * propShare;
        b.obj.position.z += nz * pen * propShare;
        const hitWall = Physics3D.resolveBodyStatic(b);
        if (hitWall.hit) {
          // 家具已抵住墙面或楼梯禁物区：立刻反推角色，杜绝把椅凳硬挤进墙里或推上楼梯！
          const ndx = b.obj.position.x - fp.x, ndz = b.obj.position.z - fp.z;
          const nd = Math.hypot(ndx, ndz);
          if (nd < minD && nd > 0.001) {
            fp.x -= (ndx / nd) * (minD - nd);
            fp.z -= (ndz / nd) * (minD - nd);
          }
        } else {
          fp.x -= nx * pen * (1 - propShare);
          fp.z -= nz * pen * (1 - propShare);
        }
        const approach = mvx * nx + mvz * nz;
        if (approach > 0.08) {
          const imp = clamp(approach * 0.52, 0.25, 2.4);
          if (b.isBike) {
            // 自行车：顺车身推则沿车轮滚动，侧面撞击则绕车身纵轴(X)真实侧倒！
            const fwdX = Math.cos(b.obj.rotation.y), fwdZ = -Math.sin(b.obj.rotation.y);
            const sideX = -fwdZ, sideZ = fwdX;
            const sideDot = nx * sideX + nz * sideZ;
            Physics3D.applyImpulse(b, nx * imp, 0, nz * imp, 0, (nx * mvz - nz * mvx) * 0.35, 0);
            if (Math.abs(sideDot) > 0.48 && approach > 1.4) {
              b.bikeRollVel += Math.sign(sideDot) * imp * 1.45;
            }
          } else if (b.mode === 'upright' || b.mode === 'tippable') {
            Physics3D.applyImpulse(b, nx * imp * 1.05, 0, nz * imp * 1.05, 0, clamp((nx * mvz - nz * mvx) * 0.22, -1.2, 1.2), 0);
            b.vRockX += nz * imp * 1.25;
            b.vRockZ -= nx * imp * 1.25;
            if (b.mode === 'tippable' && !b.tipped && approach > (b.tipThreshold || 1.05)) {
              b.tipped = true; b.tipAxisX = nz; b.tipAxisZ = -nx;
            }
          } else {
            Physics3D.applyImpulse(b, nx * imp, imp * 0.18, nz * imp, nz * imp * 1.4, 0, -nx * imp * 1.4);
          }
          if (b.soundCD <= 0) { AudioEngine.impact(b.matType, approach * 0.22, b.obj.position); b.soundCD = 0.40; }
        }
      }
    }

    // 动物惊动（白鹭、三花猫）、旧车碰撞报警、秋千单摆实体碰撞
    if (fp.egretFleeCD > 0) fp.egretFleeCD -= dt;
    if (fp.swingHitCD > 0) fp.swingHitCD -= dt;
    if (Math.hypot(fp.x - egretAI.x, fp.z - egretAI.z) < 2.6 && Math.abs(fp.y - 0.05) < 1.2 && fp.egretFleeCD <= 0) {
      fp.egretFleeCD = 3.0; AudioEngine.birdFlap();
      egretAI.state = 'walk'; egretAI.tx = fp.x > 11.3 ? 9.2 : 13.4; egretAI.tz = fp.z > 4.4 ? 2.7 : 6.1;
      egretWingL.rotation.x = 0.72; egretWingR.rotation.x = -0.72;
      InteractionSystem.showToast('白鹭被你的脚步惊动，扑腾着白翼小跑向了水洼另一头。', 2600);
    }
    if (V(fp.x, fp.y + 0.8, fp.z).distanceTo(calicoCat.position) < 2.15) InteractionSystem.startleCat();
    if (Math.abs(fp.x + 4.42) < 1.50 && Math.abs(fp.z - 4.98) < 1.05 && Math.abs(fp.y - 0.1) < 0.8) InteractionSystem.triggerCarAlarm();

    const sw = new T.Vector3(); swingSeat.getWorldPosition(sw); sw.y -= 1.45;
    if (Math.hypot(fp.x - sw.x, fp.z - sw.z) < 0.72 && Math.abs(fp.y - 0.1) < 1.0 && fp.swingHitCD <= 0) {
      fp.swingHitCD = 0.45;
      swingPhys.omega += ((mvz >= 0 ? 1 : -1) * Math.max(1.8, stepSpd * 0.9)) * 1.45;
      fp.x -= mvx * 0.12; fp.z -= mvz * 0.12;
      AudioEngine.swingCreak();
    }

    // 攀爬木梯最终位置以共享 stepLadder 输出为准（防 KCC/接触解算把玩家推离梯面）
    if (_onLadderNow && fp.onLadder && window.HKRuntime && HKRuntime.protocols && typeof HKRuntime.protocols.stepLadder === 'function') {
      HKRuntime.protocols.stepLadder(0, {}, { fp, arbiter: HKRuntime.inputArbiter });
    }
    // 纯手动蹲伏眼高 + 水下潜伏柔和眼高
    const targetEyeH = fp.crouch ? 0.78 : (fp.inSwim ? 1.25 : FP_KCC.standEyeH);
    fp.eyeH = mix(fp.eyeH, targetEyeH, Math.min(1, dt * 10.0));
    const walkBob = fp.inSwim ? Math.sin(t * 2.6) * 0.035 : (stepSpd > 0.2 && fp.onGround ? Math.sin(t * 9.5) * (fp.crouch ? 0.016 : 0.032) : 0);
    fpCamera.position.set(fp.x, fp.y + fp.eyeH + (fp.stepSmoothY || 0) + walkBob, fp.z);
    const uwEl = document.getElementById('underwaterOverlay');
    if (uwEl) {
      const subNow = !!(nWater && fpCamera.position.y < nWater.waterY - 0.02);
      uwEl.style.opacity = subNow ? '1' : '0';
    }
    fpCamera.rotation.order = 'YXZ';
    fpCamera.rotation.y = fp.yaw;
    fpCamera.rotation.x = fp.pitch;

    // 第一人称连线听筒实时牵引 + 超出软线长度自动脱手垂落
    let tetherDist = 0;
    if (fp.tetheredHandset) {
      const fwd = new T.Vector3(0, 0, -1).applyEuler(fpCamera.rotation);
      const rgt = new T.Vector3(1, 0, 0).applyEuler(fpCamera.rotation);
      const handPos = fpCamera.position.clone()
        .addScaledVector(fwd, 0.34)
        .addScaledVector(rgt, 0.16)
        .add(V(0, -0.14, 0));
      const anchorW = fp.tetheredHandset.getAnchorWorldPos(new T.Vector3());
      tetherDist = handPos.distanceTo(anchorW);
      if (tetherDist > fp.tetheredHandset.maxCordLength) {
        const isDesk = fp.tetheredHandset.kind === 'deskPhone';
        fp.tetheredHandset.detachToDangle();
        fp.tetheredHandset = null;
        AudioEngine.impact(isDesk ? 'wood' : 'metal', 0.48);
        InteractionSystem.showToast(
          isDesk
            ? '电话线拉到尽头了！听筒自动松手落回电话机旁，仍拖着螺旋电话线。'
            : '电话线拉到尽头了！听筒从手里绷脱，连着金属软管垂落晃动。',
          3200
        );
      } else {
        fp.tetheredHandset.updatePlayerHandWorld(handPos, fp.yaw);
        fp._tetherBusyTimer = (fp._tetherBusyTimer || 0) - dt;
        if (fp._tetherBusyTimer <= 0) {
          fp._tetherBusyTimer = 2.6;
          AudioEngine.phoneBusy(anchorW);
        }
      }
    }

    const act = InteractionSystem.findAction(fp);
    // [Class 85] 实时 3D 放置位置预览：手持便携资产或可拾取件时显示绿/红绑定碰撞体虚影（对准归位槽或空手时自动隐藏）
    const hcPrev = window.HKRuntime && window.HKRuntime.heldController;
    if (hcPrev && typeof hcPrev.updatePlacementPreview === 'function') {
      const uniHeld = window.HKWorldUnifier && typeof window.HKWorldUnifier.getHeldProp === 'function'
        ? window.HKWorldUnifier.getHeldProp()
        : null;
      const uniActive = hcPrev.getActiveRecord ? hcPrev.getActiveRecord() : null;
      const isReturnPrompt = !!(act && typeof act.label === 'string' && act.label.includes('放回') && !uniActive);
      const uniKind = uniHeld && uniHeld.kind;
      const isUniHeld = !!(uniHeld && (uniKind === 'hk_portable' || uniKind === 'tabletopBody' || uniKind === 'containerBody'));
      if (fp.active && !window.__hkBinocularActive && !isReturnPrompt && (fp.held || isUniHeld)) {
        const heldObj = fp.held ? fp.held.obj : (uniHeld.obj || uniHeld.mesh);
        const heldPhys = fp.held ? fp.held.body : (uniHeld.body || (uniHeld.obj && uniHeld.obj.userData && uniHeld.obj.userData.__hkPhysBody) || null);
        hcPrev.updatePlacementPreview({
          scene,
          camera: fpCamera,
          heldObj,
          physBody: heldPhys || null,
          heldSlot,
          fp,
          maxDist: 2.75,
        });
      } else {
        hcPrev.hidePlacementPreview();
      }
    }
    if (act) {
      fpCrosshair.classList.add('hot');
      fpPrompt.textContent = fp.tetheredHandset
        ? `${act.label}  ·  [G] 放手垂落 (${tetherDist.toFixed(2)}/${fp.tetheredHandset.maxCordLength.toFixed(2)}m)`
        : (fp.held ? `${act.label}  ·  [G] 抛掷` : act.label);
      fpPrompt.style.display = 'block';
    } else if (fp.tetheredHandset) {
      fpCrosshair.classList.remove('hot');
      fpPrompt.textContent = `手持连线听筒（软线 ${tetherDist.toFixed(2)} / ${fp.tetheredHandset.maxCordLength.toFixed(2)} m） · [G] 放手垂落`;
      fpPrompt.style.display = 'block';
    } else if (fp.held) {
      fpCrosshair.classList.remove('hot');
      fpPrompt.textContent = `手持「${fp.held.name}」 · [E]/[Q] 轻放 · [G] 抛掷`;
      fpPrompt.style.display = 'block';
    } else {
      fpCrosshair.classList.remove('hot');
      fpPrompt.style.display = 'none';
    }
  }

  return { state: fp, toggle, tossHeld, placeHeldPickup, update };
})();

animators.push((t) => FPController.update(t));

// 统一导出命名空间，方便后续直接按模块拆分为独立 JS 文件！

// ----------------------------------------------------------------------------
// [Module 7] NarrativeCodex —— 战后废弃小镇「ひかり坂」10 条碎片记忆档案
// ----------------------------------------------------------------------------
const NarrativeCodex = (() => {
  const entries = [
    { id: 'car',          title: '01 · 八月十七日的车门',     text: '疏散警报响起那天是八月十七日，车门没来得及锁，商店冰柜里的汽水还没卖完。' },
    { id: 'piano',        title: '02 · 停在半拍的琴课',       text: '空袭前最后一节钢琴课停在半拍，琴盖上落满了几十年的灰与榕树叶。' },
    { id: 'cafe',         title: '03 · 盖好的甜品玻璃罩',     text: '黑板还停在停业前的特价：珈琲 ¥380、布丁 ¥300，店主临走前甚至仔细盖好了玻璃罩。' },
    { id: 'viaduct',      title: '04 · 17:42 悬空末班车',     text: '那晚的震动震断了东侧高架，17:42 开往港南的末班电车永远悬停在了半空。' },
    { id: 'phone',        title: '05 · 未接通的避难电话',     text: '最后一通拨向避难所的电话没能接通，听筒里只剩下跨越几十年的断线忙音。' },
    { id: 'subwayMap',    title: '06 · 地下防空站台',         text: '站台曾充当临时防空洞，撤离后 2 号闸机还留着最后一点备用蓄电，等着永远不会来的乘客。' },
    { id: 'commuterBook', title: '07 · 红圈时刻表',           text: '折角的通勤手册上画着红圈——那是战前最后一班准点进站的列车。' },
    { id: 'radio',        title: '08 · 地下室的紧急波段',     text: '地下室曾藏着店主抢救下来的绝版书和半袋咖啡豆，收音机里偶尔还能扫到旧时代的紧急波段。' },
    { id: 'caveBox',      title: '09 · 埋在树根下的铁盒',     text: '躲在防空洞里的孩子临走前埋下的铁盒，里面装着玻璃弹珠和一张去往港南看海的车票。' },
    { id: 'trafficLight', title: '10 · 无人街角的余光',       text: '红绿灯早就没有车流可指挥了，只在风吹过残破线缆时偶尔闪一下旧日的余光。' },
    { id: 'shrineBell',   title: '11 · 荒庭的秋祭铃音',     text: '拜殿屋檐塌了一半，注连绳还悬在梁上。最后一次秋祭的许愿绘马，在风里轻轻磕碰着木架。' },
    { id: 'jizoPinwheel', title: '12 · 坡道边的红布地藏',   text: '半山腰的三尊小地藏一直守着参道，谁系上的红布围兜已经褪了色，只有那只旧风车还在不知疲倦地转。' },
    { id: 'overlookView', title: '13 · 展望台的旧素描',     text: '木长椅上留着半本被雨水泡皱的速写本，最后一页画着夕阳下的ひかり坂与远方的铁道高架。' },
    { id: 'okunoinTrail', title: '14 · 通往奥之院的断路',   text: '滑坡冲垮了山脚石垣，木路标歪斜地指着「奥の院 300m」——山林深处，碎石古道仍在向西延伸。' },
  ];
  const unlocked = new Set();
  const btn = document.getElementById('codexBtn');
  const drawer = document.getElementById('codexDrawer');
  let open = false;

  function render() {
    btn.textContent = `📖 记忆档案 ${unlocked.size}/${entries.length}`;
    drawer.innerHTML = `<h3><span>ひかり坂 · 战后记忆档案</span><span style="font-size:12px;opacity:.75">${unlocked.size}/${entries.length}</span></h3>` +
      entries.map(e => {
        const ok = unlocked.has(e.id);
        return `<div class="codex-item ${ok ? '' : 'locked'}"><strong>${ok ? e.title : e.title.slice(0, 5) + ' ???'}</strong>${ok ? e.text : '探索街区并与相关旧物互动以解锁这段记忆……'}</div>`;
      }).join('');
  }
  btn.addEventListener('click', () => {
    open = !open;
    drawer.style.display = open ? 'block' : 'none';
    render();
  });
  render();

  return {
    entries, unlocked,
    unlock(id, prefix = '') {
      const e = entries.find(x => x.id === id);
      if (!e) return;
      const isNew = !unlocked.has(id);
      unlocked.add(id);
      render();
      const tag = isNew ? `【记忆收录 ${unlocked.size}/${entries.length}】` : '';
      InteractionSystem.showToast(`${tag}${prefix ? prefix + ' ' : ''}${e.text}`, 5000);
    }
  };
})();

// ----------------------------------------------------------------------------
// [Module 8] WeatherSystem —— 晴朗 / 动画细雨 / 晨雾太阳雨（雨丝、水洼涟漪、雾效与彩虹）
// ----------------------------------------------------------------------------
const WeatherSystem = (() => {
  let mode = 'clear'; // 'clear' | 'rain' | 'sunshower'
  const state = { rainLevel: 0, fogTarget: 0, rainbowTarget: 0, dripAcc: 0, lastT: 0 };

  // 1) 360 道三渲二斜落细雨丝（LineSegments）
  const rainCount = 360;
  const rainArr = new Float32Array(rainCount * 6);
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    const x = range(-9, 21), y = range(0.2, 16.0), z = range(-9, 19);
    rainSeeds.push({ x, y, z, len: range(0.55, 0.95), spd: range(13.5, 17.5) });
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainArr, 3));
  const rainMat = new T.LineBasicMaterial({ color: 0xdff6f8, transparent: true, opacity: 0.0, depthWrite: false });
  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  effects.add(rainLines);

  // 2) 柔和指数雾效（FogExp2）
  scene.fog = new T.FogExp2(0xe6efe6, 0.0);

  // 3) 午后太阳雨天际七彩柔光彩虹弧
  const rainbowGroup = group(effects, 6.0, 4.5, -18.5, '太阳雨彩虹');
  const rbCols = [0xff8c82, 0xffbe76, 0xfff094, 0x8de8a8, 0x82d8f5, 0xb89cf5];
  const rbMats = [];
  rbCols.forEach((hex, idx) => {
    const r = 19.5 - idx * 0.42;
    const mat = new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.0, side: T.DoubleSide, depthWrite: false });
    rbMats.push(mat);
    const arc = new T.Mesh(new T.RingGeometry(r - 0.42, r, 48, 1, 0, Math.PI), mat);
    rainbowGroup.add(arc);
  });

  function setWeather(w) {
    mode = w;
    document.querySelectorAll('#weatherButtons .hud-btn').forEach(b => b.classList.toggle('active', b.dataset.weather === w));
    state.fogTarget = w === 'sunshower' ? 0.011 : (w === 'rain' ? 0.0065 : 0.0);
    state.rainbowTarget = w === 'sunshower' ? 0.24 : 0.0;
    const names = { clear: '天空放晴了。', rain: '街区下起了绵密的午后细雨，水面荡开层层涟漪。', sunshower: '淡雾与太阳雨一同漫过ひかり坂，远空浮现出一道微弱的彩虹。' };
    InteractionSystem.showToast(names[w], 3200);
    dirty = true;
  }
  document.querySelectorAll('#weatherButtons .hud-btn').forEach(btn => {
    btn.addEventListener('click', () => setWeather(btn.dataset.weather));
  });

  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - state.lastT));
    state.lastT = t;
    const targetRain = mode === 'rain' ? 1.0 : (mode === 'sunshower' ? 0.48 : 0.0);
    state.rainLevel = mix(state.rainLevel, targetRain, Math.min(1, dt * 3.5));
    rainMat.opacity = state.rainLevel * 0.46;
    rainLines.visible = state.rainLevel > 0.02;

    // 更新斜落雨丝坐标与水面高频雨滴涟漪
    if (rainLines.visible) {
      for (let i = 0; i < rainCount; i++) {
        const s = rainSeeds[i];
        s.y -= s.spd * dt; s.x -= 1.65 * dt;
        if (s.y < 0.05) { s.y = 16.0; s.x = range(-8, 22); s.z = range(-8, 19); }
        const idx = i * 6;
        rainArr[idx]     = s.x;           rainArr[idx + 1] = s.y;         rainArr[idx + 2] = s.z;
        rainArr[idx + 3] = s.x + 0.11;    rainArr[idx + 4] = s.y + s.len; rainArr[idx + 5] = s.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
      state.dripAcc += dt * (mode === 'rain' ? 11.0 : 5.0);
      while (state.dripAcc >= 1.0) {
        state.dripAcc -= 1.0;
        const rx = range(1.8, 13.5), rz = range(3.5, 6.2);
        VFXSystem.spawnWaterRipple(rx, -0.075, rz, range(1.6, 2.8));
      }
    }

    // 雾效颜色随白昼/黄昏/夏夜平滑同步
    const isNight = document.body.classList.contains('mood-night');
    const isDusk  = document.body.classList.contains('mood-dusk');
    const fogCol  = isNight ? 0x162936 : (isDusk ? 0xd9a896 : 0xe4efe8);
    scene.fog.color.lerp(new T.Color(fogCol), Math.min(1, dt * 3.0));
    scene.fog.density = mix(scene.fog.density, state.fogTarget, Math.min(1, dt * 2.5));

    // 太阳雨彩虹仅在白昼/黄昏显现（夏夜自动隐去）
    const rbGoal = isNight ? 0.0 : state.rainbowTarget;
    for (const m of rbMats) m.opacity = mix(m.opacity, rbGoal, Math.min(1, dt * 2.5));
    rainbowGroup.visible = rbMats[0].opacity > 0.01;
  });

  // 4) 420 片螺旋飘落的三渲二初冬雪片 + 阵风翻飞落叶/旧报纸粒子群
  const snowCount = 420;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeeds = [];
  for (let i = 0; i < snowCount; i++) {
    const x = range(-9, 21), y = range(0.2, 16), z = range(-9, 19);
    snowSeeds.push({ x, y, z, ph: range(0, TAU), spd: range(1.1, 2.2) });
    snowPos[i * 3] = x; snowPos[i * 3 + 1] = y; snowPos[i * 3 + 2] = z;
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3));
  const snowMat = new T.PointsMaterial({ color: 0xf4fbff, size: 0.16, transparent: true, opacity: 0.0, depthWrite: false });
  const snowPoints = new T.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  effects.add(snowPoints);

  // 强风漫天翻飞的落叶与旧报纸片
  const gustDebris = [];
  const paperMat = new T.MeshBasicMaterial({ color: 0xefe3c4, side: T.DoubleSide });
  const gLeafMat = new T.MeshBasicMaterial({ color: 0x6ea858, side: T.DoubleSide });
  for (let i = 0; i < 36; i++) {
    const isPaper = i % 3 === 0;
    const dm = new T.Mesh(new T.PlaneGeometry(isPaper ? 0.24 : 0.11, isPaper ? 0.18 : 0.07), isPaper ? paperMat : gLeafMat);
    dm.position.set(range(-8, 20), range(0.4, 8.5), range(-7, 17));
    dm.visible = false;
    effects.add(dm);
    gustDebris.push({ m: dm, ph: range(0, TAU), spd: range(5.5, 9.5) });
  }

  // 雷暴雨全场景瞬间强闪电光源
  const lightningLight = new T.DirectionalLight(0xd8ecff, 0.0);
  lightningLight.position.set(14, 28, 12);
  scene.add(lightningLight);
  let nextLightning = 5.5, flashInt = 0, pendingThunder = -1;

  // [HKProps Single Source of Truth] 公园昭和防灾广播电线杆已归位至 zones/04_south_park_subway/layout.js 并由 HKProps.buildPaHornSpeaker('parkPole') 构建
  const paSpeaker = window.__hkPaSpeaker || null;

  // 统一环境状态总线 WorldState（所有模块只读订阅，彻底低耦合！）
  const WorldState = {
    get timeOfDay() { return document.body.classList.contains('mood-night') ? 'night' : (document.body.classList.contains('mood-dusk') ? 'dusk' : 'day'); },
    get weather() { return WorldState._forcedMode || mode; },
    rainLevel: 0,
    wetness: 0,
    windStrength: 0.15,
    snowLevel: 0,
    stormFlash: 0,
  };
  window.WorldState = WorldState;

  const _origSetWeather = setWeather;
  function setWeatherEx(w) {
    mode = w;
    document.querySelectorAll('#weatherButtons .hud-btn').forEach(b => b.classList.toggle('active', b.dataset.weather === w));
    state.fogTarget = w === 'sunshower' ? 0.011 : (w === 'snow' ? 0.010 : (w === 'storm' ? 0.013 : (w === 'rain' ? 0.0065 : 0.0)));
    state.rainbowTarget = w === 'sunshower' ? 0.25 : 0.0;
    const msgs = {
      clear: '天空放晴了，微风轻拂过ひかり坂街角。',
      rain: '街区下起了绵密细雨，路面湿滑，水洼荡开层层涟漪。',
      sunshower: '淡雾与太阳雨一同漫过街区，远空浮现出一道淡雅彩虹。',
      storm: '⛈️ 雷暴雨袭来！小动物们纷纷躲避，狂雨与闪电在残破电线间游走……',
      windy: '🌬️ 台风前夕强风呼啸！落叶与旧报纸漫天翻飞，街上轻物被阵风吹动。',
      snow: '❄️ 初冬微雪悄然飘落，街区陷入静谧，脚下传来清脆的踩雪声。'
    };
    InteractionSystem.showToast(msgs[w] || '', 3600);
    dirty = true;
  }
  document.querySelectorAll('#weatherButtons .hud-btn').forEach(btn => {
    const clone = btn.cloneNode(true);
    btn.parentNode.replaceChild(clone, btn);
    clone.addEventListener('click', () => setWeatherEx(clone.dataset.weather));
  });

  // 切入黄昏时自动奏响远处「夕焼け小焼け」广播钟声！
  const _origSetMood = setMood;
  setMood = (name) => {
    _origSetMood(name);
    if (name === 'dusk') {
      AudioEngine.sunsetChime();
      InteractionSystem.showToast('🌇 街角高处的旧铁皮广播喇叭，竟在夕阳下隐约飘出走音的「夕焼け小焼け」放学钟声……', 4200);
    }
  };

  let _wsLastT = 0, _windForceAcc = 0, _egretFishCD = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - _wsLastT));
    _wsLastT = t;

    // 1) 更新 WorldState 核心环境参数（与 Prop Studio 共用 HKRuntime.envDirector.WEATHER_TARGETS 唯一真源）
    const _envDir = (window.HKRuntime && window.HKRuntime.envDirector) || null;
    const _wtMap = _envDir && _envDir.WEATHER_TARGETS ? _envDir.WEATHER_TARGETS : null;
    const _wt = _wtMap ? (_wtMap[mode] || _wtMap.clear) : null;
    const tRain = (_wt && typeof _wt.rain === 'number') ? _wt.rain : (mode === 'storm' ? 1.5 : (mode === 'rain' ? 1.0 : (mode === 'sunshower' ? 0.48 : 0.0)));
    const tWind = (_wt && typeof _wt.wind === 'number') ? _wt.wind : (mode === 'windy' ? 1.0 : (mode === 'storm' ? 0.78 : (mode === 'rain' ? 0.35 : (mode === 'snow' ? 0.22 : 0.15))));
    const tSnow = (_wt && typeof _wt.snow === 'number') ? _wt.snow : (mode === 'snow' ? 1.0 : 0.0);
    WorldState.rainLevel = mix(WorldState.rainLevel, tRain, dt * 3.0);
    // WorldState.wetness 由 SnowDioramaSystem 随时间流速连续演化积分
    WorldState.windStrength = mix(WorldState.windStrength, tWind, dt * 2.5);
    WorldState.snowLevel = mix(WorldState.snowLevel, tSnow, dt * 2.5);
    state.rainLevel = Math.min(1.0, WorldState.rainLevel);

    // 2) 初冬微雪飘落动画
    snowMat.opacity = WorldState.snowLevel * 0.88;
    snowPoints.visible = WorldState.snowLevel > 0.02;
    if (snowPoints.visible) {
      for (let i = 0; i < snowCount; i++) {
        const s = snowSeeds[i];
        s.y -= s.spd * dt;
        s.x += (Math.sin(t * 1.4 + s.ph) * 0.45 - 0.35) * dt;
        s.z += Math.cos(t * 1.1 + s.ph) * 0.35 * dt;
        if (s.y < 0.05) { s.y = 16.0; s.x = range(-8, 21); s.z = range(-8, 19); }
        snowPos[i * 3] = s.x; snowPos[i * 3 + 1] = s.y; snowPos[i * 3 + 2] = s.z;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    // 3) 台风强风：漫天落叶旧报 + 物理阵风推动轻刚体 + 秋千/红绿灯/电线狂晃！
    const showDebris = WorldState.windStrength > 0.55;
    const gust = 0.55 + 0.45 * Math.sin(t * 1.7) * Math.cos(t * 0.63);
    for (const gd of gustDebris) {
      gd.m.visible = showDebris;
      if (!showDebris) continue;
      gd.m.position.x -= gd.spd * gust * dt;
      gd.m.position.y += Math.sin(t * 3.5 + gd.ph) * 1.4 * dt;
      gd.m.position.z += Math.cos(t * 2.2 + gd.ph) * 0.9 * dt;
      gd.m.rotation.x += 4.5 * dt; gd.m.rotation.y += 3.2 * dt;
      if (gd.m.position.x < -8.5) { gd.m.position.x = 20.5; gd.m.position.y = range(0.5, 7.5); gd.m.position.z = range(-6, 17); }
    }
    if (WorldState.windStrength > 0.65) {
      swingPhys.omega += Math.sin(t * 2.4) * WorldState.windStrength * 1.35 * dt;
      window._cableSwayVel = (window._cableSwayVel || 0) + Math.sin(t * 3.1) * WorldState.windStrength * 3.5 * dt;
      _windForceAcc += dt;
      if (_windForceAcc > 0.35 && gust > 0.72) {
        _windForceAcc = 0;
        for (const b of Physics3D.bodies) {
          if (!b.held && b.mass <= 0.42 && b.obj.position.y > -0.2 && b.obj.position.y < 1.5) {
            Physics3D.applyImpulse(b, -0.45 * WorldState.windStrength, 0, range(-0.15, 0.15), 0, range(-0.8, 0.8), 0);
          }
        }
      }
    }

    // 4) 雷暴雨：随机闪电 + 延迟滚雷 + 自发火花/闪灯 + 动物避雨！
    if (mode === 'storm') {
      nextLightning -= dt;
      if (nextLightning <= 0) {
        nextLightning = 6.0 + Math.random() * 6.5;
        flashInt = 5.5;
        pendingThunder = 0.75 + Math.random() * 0.65;
        // 40% 概率雷击感应导致电线自爆火花或红绿灯闪烁！
        if (Math.random() < 0.42 && typeof wirePath !== 'undefined') {
          const wp = wirePath.getPoint(Math.random());
          VFXSystem.spawnElectricSparks(wp.x, wp.y, wp.z, 10);
          AudioEngine.electricZap(wp);
        }
      }
      // 雷暴雨动物避难由 SnowDioramaSystem 路径寻路统一接管
      egretAI.tx = 14.2; egretAI.tz = 5.8;
    }
    if (flashInt > 0) { flashInt = Math.max(0, flashInt - dt * 16.0); lightningLight.intensity = flashInt; }
    else lightningLight.intensity = 0;
    if (pendingThunder > 0) {
      pendingThunder -= dt;
      if (pendingThunder <= 0) {
        const curY = fp.active ? fp.y : controls.target.y;
        AudioEngine.thunder(curY < -1.0);
      }
    }

    // 5) 白昼晴光专属：白鹭主动俯冲捕鱼激起水花！
    if (_egretFishCD > 0) _egretFishCD -= dt;
    if (WorldState.timeOfDay === 'day' && (mode === 'clear' || mode === 'sunshower') && _egretFishCD <= 0) {
      for (const pf of pondFishes) {
        if (Math.hypot(egretAI.x - pf.x, egretAI.z - pf.z) < 1.35) {
          _egretFishCD = 5.5;
          egretAI.state = 'peck'; egretAI.timer = 0; egretAI.dur = 1.4;
          VFXSystem.spawnWaterRipple(pf.x, -0.075, pf.z, 3.2);
          VFXSystem.spawnSplash(pf.x, -0.075, pf.z, 5);
          AudioEngine.splash(0.65, pf.g.position);
          pf.panic = 1.0;
          break;
        }
      }
    }
  });

  return { get mode() { return mode; }, get rainLevel() { return state.rainLevel; }, setWeather: setWeatherEx, paSpeaker };
})();

// ----------------------------------------------------------------------------
// [Module 9] WildlifeSystem —— 电线麻雀群、滑梯橘猫、黄昏归鸟剪影
// ----------------------------------------------------------------------------
const WildlifeSystem = (() => {
  // 1) 电线与高架接触网上的 4 只麻雀（受惊会集体起飞盘旋再落回！）
  const sparrows = [];
  const spFeather = toon(0x887356, { side: T.DoubleSide, noSnow: true });
  const spStripe  = toon(0x574c41, { side: T.DoubleSide, noSnow: true });
  const spBreast  = toon(0xe7ce9d, { noSnow: true });
  const spSpots = [0.22, 0.45, 0.62, 0.84];
  for (let i = 0; i < 4; i++) {
    const home = typeof wirePath !== 'undefined' ? wirePath.getPoint(spSpots[i]).add(V(0, 0.08, 0)) : V(i * 1.5, 3.4, 2.0);
    const sg = moving(effects, home.x, home.y, home.z);
    // 参考原场景大麻雀高精度建模（缩放 0.74）：圆润胸腹、白颊斑、眼珠、锥喙、分叉尾羽、双层飞羽与弯爪！
    const spBody = group(sg, 0, 0.06, 0); spBody.scale.setScalar(0.74);
    ellipsoid(spBody, spFeather, 0, 0, 0, 0.153, 0.086, 0.078);
    ellipsoid(spBody, spBreast, 0.040, -0.031, 0.001, 0.109, 0.069, 0.067);
    const spHead = group(spBody, 0.117, 0.057, 0);
    ellipsoid(spHead, spFeather, 0, 0, 0, 0.074, 0.069, 0.063);
    for (const sign of [-1, 1]) {
      ellipsoid(spHead, spBreast, 0.017, -0.017, sign * 0.049, 0.041, 0.033, 0.012);
      ellipsoid(spHead, M.dark,   0.031,  0.017, sign * 0.054, 0.010, 0.010, 0.008, smoothStone);
    }
    const spBeak = mesh(new T.ConeGeometry(0.022, 0.059, 7), M.oak, spHead);
    spBeak.position.set(0.082, -0.005, 0); spBeak.rotation.z = -Math.PI / 2;
    surface(spBody, spStripe, [[-0.09, -0.045], [-0.28, -0.063], [-0.247, -0.011], [-0.277, 0.053], [-0.092, 0.039]], 0.009);
    const wL = group(spBody, -0.04, 0.017, -0.042);
    surface(wL, spFeather, [[0.096,0],[0.049,-0.145],[0.004,-0.282],[-0.051,-0.378],[-0.087,-0.404],[-0.115,-0.326],[-0.139,-0.324],[-0.15,-0.273],[-0.153,-0.22],[-0.15,-0.157],[-0.164,-0.097],[-0.136,0]], 0.007);
    surface(wL, spStripe,  [[-0.033,-0.266],[-0.052,-0.375],[-0.087,-0.404],[-0.116,-0.316],[-0.142,-0.318],[-0.147,-0.243]], 0.009);
    const wR = group(spBody, -0.04, 0.017,  0.042);
    surface(wR, spFeather, [[0.096,0],[0.049, 0.145],[0.004, 0.282],[-0.051, 0.378],[-0.087, 0.404],[-0.115, 0.326],[-0.139, 0.324],[-0.15, 0.273],[-0.153, 0.22],[-0.15, 0.157],[-0.164, 0.097],[-0.136,0]], 0.007);
    surface(wR, spStripe,  [[-0.033, 0.266],[-0.052, 0.375],[-0.087, 0.404],[-0.116, 0.316],[-0.142, 0.318],[-0.147, 0.243]], 0.009);
    const spFeet = group(spBody, 0.030, -0.035, 0);
    for (const z of [-0.031, 0.032]) curve(spFeet, M.rust, [[0.007,-0.009,z],[0.012,-0.056,z],[-0.009,-0.074,z],[0.034,-0.070,z]], 0.0075, 8, 5);
    const dizzyRing = group(sg, 0, 0.20, 0);
    dizzyRing.visible = false;
    const starMat = new T.MeshBasicMaterial({ color: 0xffe866 });
    for (let s = 0; s < 3; s++) {
      const a = s * (TAU / 3);
      ellipsoid(dizzyRing, starMat, Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11, 0.024, 0.024, 0.024, smoothStone);
    }
    // 默认栖息态将双翅自然向下收拢紧贴身体两侧（彻底告别始终展翅！）
    wL.rotation.set(1.26, 0.34, -0.22); wL.scale.set(0.76, 1.0, 0.42);
    wR.rotation.set(-1.26, -0.34, -0.22); wR.scale.set(0.76, 1.0, 0.42);
    sparrows.push({ g: sg, wL, wR, dizzyRing, home, state: 'perched', timer: 0, vy: 0, ph: i * 1.6 });
  }
  function scatterSparrows(singleSp = null) {
    if (!singleSp && window.__heroBird && window.__heroBird.isPerched) window.__heroBird.scare('click');
    const list = singleSp ? [singleSp] : sparrows;
    let any = false;
    for (const sp of list) {
      if (sp.state === 'perched') { sp.state = 'flying'; sp.timer = 0; any = true; }
    }
    if (any) {
      AudioEngine.birdChirp(list[0].g.position);
      AudioEngine.birdFlap(list[0].g.position);
      InteractionSystem.showToast('电线上的麻雀受惊「啾啾」叫着振翅飞向了半空！', 2200);
    }
  }
  function stunSparrows(zapPos = null) {
    if (window.__heroBird && window.__heroBird.isPerched) window.__heroBird.scare('zap');
    const rad = (typeof WorldState !== 'undefined' && WorldState.wetness > 0.3) ? 3.4 : 2.6;
    let zapped = 0, scared = 0;
    for (const sp of sparrows) {
      if (sp.state !== 'perched') continue;
      const d = zapPos ? sp.g.position.distanceTo(zapPos) : 0;
      if (!zapPos || d <= rad) {
        sp.state = 'falling'; sp.timer = 0; sp.vy = 0.85;
        VFXSystem.spawnElectricSparks(sp.g.position.x, sp.g.position.y, sp.g.position.z, 8);
        zapped++;
      } else {
        sp.state = 'flying'; sp.timer = 0;
        scared++;
      }
    }
    if (zapped > 0) {
      AudioEngine.birdZapped(zapPos || sparrows[0].g.position);
      InteractionSystem.showToast(`⚡ 电流窜过触碰点附近，${zapped} 只麻雀被电晕跌落冒星${scared ? `，远处 ${scared} 只受惊飞走了` : ''}！`, 3400);
    } else if (scared > 0) {
      AudioEngine.birdFlap(zapPos || sparrows[0].g.position);
      InteractionSystem.showToast('电线爆出火星，远处的麻雀受惊振翅飞走了！', 2400);
    }
  }

  // 2) 西南公园儿童滑梯顶打盹的高精度橘猫（复用 buildDetailedCat + 抚摸拱背蹭头 + 随机猫叫！）
  const gingerCtrl = buildDetailedCat(-5.25, 1.56, 12.60, -0.35, 'ginger');
  const gingerCat = gingerCtrl.root;
  function petGingerCat() {
    gingerCtrl.petTimer = 2.6;
    const v = gingerCtrl.voiceIdx++ % 4;
    AudioEngine.catVoice(v, gingerCat.position);
    VFXSystem.spawnHearts(gingerCat.position.x, gingerCat.position.y + 0.42, gingerCat.position.z);
    const msgs = [
      '滑梯顶上的橘猫开心拱起背，轻轻「喵～」了一声蹭了蹭你的手。',
      '橘猫发出一声俏皮的「呜喵！」，尾巴高高翘起摇晃起来。',
      '橘猫眯起眼睛，喉咙里传出温暖绵长的呼噜呼噜声……',
      '橘猫懒洋洋伸了个懒腰，「咪呀～」一声翻了个身继续晒太阳。'
    ];
    InteractionSystem.showToast(msgs[v]);
  }

  // 3) 黄昏掠过榕树冠的归鸟剪影群（7 只高空编队）
  const duskBirds = [];
  const birdSilMat = new T.MeshBasicMaterial({ color: 0x2a2630, side: T.DoubleSide });
  const flockRoot = moving(effects, -22, 13.5, -4.0);
  for (let i = 0; i < 7; i++) {
    const bg = group(flockRoot, -Math.abs(i - 3) * 0.75, range(-0.4, 0.5), (i - 3) * 0.85);
    const lW = box(bg, birdSilMat, 0, 0, -0.16, 0.14, 0.015, 0.32);
    const rW = box(bg, birdSilMat, 0, 0,  0.16, 0.14, 0.015, 0.32);
    duskBirds.push({ lW, rW, ph: i * 0.65 });
  }

  let _wlLastT = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - _wlLastT));
    _wlLastT = t;
    // 麻雀多状态机：perched（跳动）| flying（盘旋归巢）| falling（被电坠落）| dizzy（倒地冒星）| waking（苏醒飞回）
    for (const sp of sparrows) {
      if (sp.state === 'flying') {
        sp.timer += dt;
        const f = sp.timer / 4.2;
        if (f >= 1) {
          sp.state = 'perched'; sp.g.position.copy(sp.home); sp.g.rotation.set(0, 0, 0);
          sp.wL.rotation.set(1.26, 0.34, -0.22); sp.wL.scale.set(0.76, 1.0, 0.42);
          sp.wR.rotation.set(-1.26, -0.34, -0.22); sp.wR.scale.set(0.76, 1.0, 0.42);
        } else {
          const arc = Math.sin(f * Math.PI), ang = f * TAU + sp.ph;
          sp.g.position.set(sp.home.x + Math.cos(ang) * 2.4 * arc, sp.home.y + arc * 3.2, sp.home.z + Math.sin(ang) * 2.2 * arc);
          sp.g.rotation.y = -ang;
          const fl = Math.sin(t * 28 + sp.ph) * 0.85;
          sp.wL.scale.set(1, 1, 1); sp.wR.scale.set(1, 1, 1);
          sp.wL.rotation.set(fl, 0, 0); sp.wR.rotation.set(-fl, 0, 0);
        }
      } else if (sp.state === 'falling') {
        sp.vy -= 11.5 * dt;
        sp.g.position.y += sp.vy * dt;
        sp.g.rotation.z += 9.0 * dt;
        const gnd = Physics3D.getFloorHeight(sp.g.position.x, sp.g.position.z, sp.g.position.y + 0.1) + 0.06;
        if (sp.g.position.y <= gnd) {
          sp.g.position.y = gnd; sp.g.rotation.z = Math.PI * 0.52;
          sp.state = 'dizzy'; sp.timer = 0; sp.dizzyRing.visible = true;
          AudioEngine.impact('wood', 0.35, sp.g.position);
        }
      } else if (sp.state === 'dizzy') {
        sp.timer += dt;
        sp.dizzyRing.rotation.y += 5.5 * dt;
        if (sp.timer > 4.2) {
          sp.dizzyRing.visible = false; sp.g.rotation.z = 0;
          sp.state = 'waking'; sp.timer = 0;
          AudioEngine.birdChirp(sp.g.position);
          AudioEngine.birdFlap(sp.g.position);
        }
      } else if (sp.state === 'waking') {
        sp.timer += dt;
        const f = Math.min(1, sp.timer / 2.4);
        const ease = 1 - Math.pow(1 - f, 3);
        sp.g.position.lerp(sp.home, Math.min(1, dt * 2.6));
        sp.g.position.y += Math.sin(f * Math.PI) * 0.04;
        const fl = Math.sin(t * 30 + sp.ph) * 0.9;
        sp.wL.scale.set(1, 1, 1); sp.wR.scale.set(1, 1, 1);
        sp.wL.rotation.set(fl, 0, 0); sp.wR.rotation.set(-fl, 0, 0);
        if (f >= 1) {
          sp.state = 'perched'; sp.g.position.copy(sp.home);
          sp.wL.rotation.set(1.26, 0.34, -0.22); sp.wL.scale.set(0.76, 1.0, 0.42);
          sp.wR.rotation.set(-1.26, -0.34, -0.22); sp.wR.scale.set(0.76, 1.0, 0.42);
        }
      } else if (sp.state === 'perched') {
        sp.dizzyRing.visible = false;
        sp.idleTimer = (sp.idleTimer === undefined) ? (1.5 + sp.ph) : (sp.idleTimer - dt);
        if (sp.idleTimer <= 0) {
          const r = Math.random();
          sp.idleAct = r < 0.45 ? 'perch_bob' : (r < 0.70 ? 'preen_wing' : (r < 0.85 ? 'wire_hop' : 'tail_flick'));
          sp.idleTimer = 1.6 + Math.random() * 2.2;
        }
        const act = sp.idleAct || 'perch_bob';
        const hop = act === 'wire_hop' ? Math.abs(Math.sin(t * 7.5 + sp.ph)) * 0.08 : Math.max(0, Math.sin(t * 4.5 + sp.ph * 3) - 0.85) * 0.35;
        const sideShift = act === 'wire_hop' ? Math.sin(t * 3.75 + sp.ph) * 0.14 : 0;
        sp.g.position.set(sp.home.x + sideShift, sp.home.y + hop, sp.home.z);
        sp.g.rotation.y = act === 'preen_wing' ? (0.85 + Math.sin(t * 9.0) * 0.15) : Math.sin(t * 1.6 + sp.ph) * 0.55;
        sp.g.rotation.z = act === 'tail_flick' ? Math.sin(t * 6.5 + sp.ph) * 0.24 : (act === 'preen_wing' ? 0.18 : 0);
        const rustle = (act === 'preen_wing' ? 0.22 : 0) + hop * 2.5;
        sp.wL.rotation.set(1.26 - rustle, 0.34, -0.22); sp.wL.scale.set(0.76, 1.0, 0.42);
        sp.wR.rotation.set(-1.26 + rustle * 0.4, -0.34, -0.22); sp.wR.scale.set(0.76, 1.0, 0.42);
      }
    }
    // 橘猫呼吸摆尾

    // 黄昏归鸟编队掠过天空
    const isDusk = document.body.classList.contains('mood-dusk');
    flockRoot.visible = isDusk;
    if (isDusk) {
      const cycle = (t * 2.4) % 48;
      flockRoot.position.set(-20 + cycle, 12.8 + Math.sin(t * 0.6) * 0.8, -4.5 + Math.cos(t * 0.4) * 1.8);
      for (const db of duskBirds) {
        const fl = Math.sin(t * 7.2 + db.ph) * 0.55;
        db.lW.rotation.x = fl; db.rW.rotation.x = -fl;
      }
    }
  });

  // 注意：gingerCtrl 必须一并导出——SnowDioramaSystem 的公园橘猫避难寻路 AI 需要直接驱动它的
  // head / bodyG / petTimer；若只导出 gingerCat（root 网格），模块初始化时会抛 ReferenceError
  // 并中断整段主脚本，导致页面只剩 UI、3D 场景完全不渲染。
  return { sparrows, gingerCat, gingerCtrl, duskBirds, flockRoot, scatterSparrows, stunSparrows, petGingerCat };
})();

// ----------------------------------------------------------------------------
// [Module 10] AmbientSoundscape —— 纯离线程序化环境音景（风/蝉/虫/雨 + 地上地下高度平滑过渡）
// ----------------------------------------------------------------------------
const AmbientSoundscape = (() => {
  let enabled = true, started = false;
  let windGain = null, rainGain = null, windFilter = null;
  let accentTimer = 1.5, lastT = 0;
  const btn = document.getElementById('audioToggleBtn');

  function ensureInit() {
    if (started || !enabled) return;
    const c = AudioEngine.getContext();
    if (!c) return;
    started = true;
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < len; i++) { b0 = 0.96 * b0 + (Math.random() * 2 - 1) * 0.04; data[i] = b0 * 6.0; }

    // 持续轻柔微风层
    const wSrc = c.createBufferSource(); wSrc.buffer = buf; wSrc.loop = true;
    const wFlt = c.createBiquadFilter(); wFlt.type = 'lowpass'; wFlt.frequency.value = 340;
    windFilter = wFlt;
    windGain = c.createGain(); windGain.gain.value = 0.0;
    wSrc.connect(wFlt); wFlt.connect(windGain); windGain.connect(c.destination);
    wSrc.start();

    // 持续细雨层
    const rSrc = c.createBufferSource(); rSrc.buffer = buf; rSrc.loop = true;
    const rFlt = c.createBiquadFilter(); rFlt.type = 'bandpass'; rFlt.frequency.value = 2100; rFlt.Q.value = 0.7;
    rainGain = c.createGain(); rainGain.gain.value = 0.0;
    rSrc.connect(rFlt); rFlt.connect(rainGain); rainGain.connect(c.destination);
    rSrc.start();
  }

  window.addEventListener('pointerdown', ensureInit, { once: true });
  window.addEventListener('keydown', ensureInit, { once: true });

  btn.addEventListener('click', () => {
    enabled = !enabled;
    btn.textContent = enabled ? '🔊 环境音' : '🔇 已静音';
    if (enabled) ensureInit();
    else {
      if (windGain) windGain.gain.value = 0;
      if (rainGain) rainGain.gain.value = 0;
    }
  });

  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;
    if (!started || !enabled) return;

    const curY = fp.active ? fp.y : controls.target.y;
    const underground = clamp((-curY - 0.8) / 2.0, 0, 1); // 0=地上, 1=深层地下！
    const outdoor = 1.0 - underground * 0.82;
    const rainL = WeatherSystem.rainLevel;

    const snowD = typeof WorldState !== 'undefined' ? (WorldState.snowDepth || 0) : 0;
    const windStr = typeof WorldState !== 'undefined' ? (WorldState.windStrength || 0.15) : 0.15;
    const absorb = 1.0 - snowD * 0.45; // 积雪越厚，室外空气越静谧吸音！
    if (windFilter) windFilter.frequency.value = mix(windFilter.frequency.value, mix(360 + windStr * 240, 175, snowD), dt * 2.5);
    if (windGain) windGain.gain.value = mix(windGain.gain.value, (0.036 + windStr * 0.045 + 0.012 * Math.sin(t * 0.35)) * outdoor * absorb, dt * 2.5);
    if (rainGain) rainGain.gain.value = mix(rainGain.gain.value, 0.075 * rainL * (0.25 + 0.75 * outdoor), dt * 2.5);

    accentTimer -= dt;
    if (accentTimer <= 0) {
      if (underground > 0.55) {
        AudioEngine.waterDrip(0.85);
        accentTimer = 2.0 + Math.random() * 2.6;
      } else if (snowD > 0.15 && (WeatherSystem.mode === 'clear' || WeatherSystem.mode === 'snowAfter') && WorldState.timeOfDay === 'day') {
        // 雪后阳光下屋檐融雪清脆滴水声！
        AudioEngine.waterDrip(0.55 * outdoor);
        accentTimer = 2.4 + Math.random() * 3.2;
      } else if (rainL < 0.6 && snowD < 0.25 && (typeof WorldState === 'undefined' || WorldState.snowLevel < 0.4)) {
        const isNight = document.body.classList.contains('mood-night');
        const isDusk  = document.body.classList.contains('mood-dusk');
        if (isNight || isDusk) {
          AudioEngine.cricketChirp(outdoor);
          accentTimer = 1.8 + Math.random() * 2.4;
        } else {
          AudioEngine.cicadaPulse(outdoor);
          accentTimer = 2.6 + Math.random() * 3.0;
        }
      } else {
        accentTimer = 2.2;
      }
    }
  });

  return { get enabled() { return enabled; } };
})();

// ----------------------------------------------------------------------------
// 深度互动补齐：夏夜手电(F)、多波段老收音机、坐下/荡秋千/滑滑梯、地铁操纵杆、甜品柜掀盖与记忆触发！
// ----------------------------------------------------------------------------
const fpFlashlight = new T.SpotLight(0xffe6b0, 0.0, 18.0, Math.PI * 0.24, 0.45, 1.5);
fpFlashlight.position.set(0, 0, 0);
fpFlashlight.target.position.set(0, 0, -4);
fpCamera.add(fpFlashlight);
fpCamera.add(fpFlashlight.target);
let flashlightOn = false;

// 地下室多波段收音机（0=关, 1=海浪白噪, 2=战时防空摩尔斯滴答, 3=怀旧八音盒旋律！）
const radioState = { band: 0, timer: 0, noteIdx: 0, pos: V(9.18, -3.25, -4.75) };
const musicBoxMelody = [523.3, 659.3, 784.0, 659.3, 587.3, 659.3, 440.0, 523.3];
const nightPianoMelody = [329.6, 392.0, 493.9, 523.3, 493.9, 392.0, 329.6, 293.7, 329.6, 440.0];
function cycleBasementRadio() {
  const isNight = document.body.classList.contains('mood-night');
  const maxBands = isNight ? 5 : 4;
  radioState.band = (radioState.band + 1) % maxBands;
  radioState.timer = 0.05;
  AudioEngine.impact('wood', 0.4, radioState.pos);
  const labels = [
    '你关掉了老式收音机，地下室重新归于寂静。',
    '【波段 1 · 白噪】老收音机传出像海浪般柔和的沙沙白噪……',
    '【波段 2 · 旧防空频道】微弱的摩尔斯电码滴答声在砖墙间回荡……',
    '【波段 3 · 昭和八音盒】一段温柔残缺的八音盒旋律缓缓流淌出来（走上楼也能隐约听见）。',
    '🌙【夏夜隐藏波段 4 · 战前独奏】深夜里竟扫到一段夹杂着海浪声的战前钢琴独奏录音……'
  ];
  if (radioState.band === 2) NarrativeCodex.unlock('radio', labels[2]);
  else InteractionSystem.showToast(labels[radioState.band], 3600);
}

// （純喫茶甜品玻璃罩已升级为 window.__worldDetachables 真实可拿起/抛掷/放回独立件，彻底移除浮空动画！）
function toggleDessertCase() {}

// 地铁驾驶台主控拉杆交互（彻底删除诡异的整车晃动动画，改为真实的驾驶台主控拉杆推拉档位与仪表灯微闪！）
let _subLeverEngaged = false, _subLeverCur = 0;
function pullSubwayLever() {
  _subLeverEngaged = !_subLeverEngaged;
  AudioEngine.signalClick(V(0.55, -2.75, 16.05));
  NarrativeCodex.unlock('commuterBook', _subLeverEngaged
    ? '向前推动了驾驶台上的黄铜主控拉杆，「咔嗒」一声卡入运行档位，旧仪表盘上的绿色指示灯微微闪亮了一下。'
    : '将驾驶台主控拉杆拉回空档「N」，复古表盘上的微弱余光渐渐黯淡下去。');
}
animators.push(() => {
  _subLeverCur = mix(_subLeverCur, _subLeverEngaged ? 1 : 0, 0.14);
  if (window.__subCabConsole && window.__subCabConsole.lever) {
    window.__subCabConsole.lever.rotation.z = -0.38 + _subLeverCur * 0.82;
    window.__subCabConsole.ledMat.emissiveIntensity = 0.25 + _subLeverCur * 1.45;
  }
});

// 坐下 / 荡秋千状态
fp.seated = null; // null | 'swing' | 'bench'
function toggleSit(kind) {
  const uni = window.HKWorldUnifier;
  const arbiter = window.HKRuntime && window.HKRuntime.inputArbiter;
  if (fp.seated) {
    fp.seated = null; fp.vy = 1.2;
    if (arbiter) arbiter.popMode('seated');
    InteractionSystem.showToast('你站起身来，继续在街区里漫步。', 1800);
    return;
  }
  // 与 HKWorldUnifier 统一入座状态栈互斥协调（同一 seated 模式，杜绝双重入座/起身残留）
  if (uni && typeof uni.isSeated === 'function' && uni.isSeated()) {
    if (typeof uni.standUp === 'function') uni.standUp(true);
    if (!kind) return;
  }
  if (!kind) return;
  fp.seated = kind;
  if (arbiter && !arbiter.hasMode('seated')) {
    arbiter.pushMode('seated', { allowRmbDrag: true, allowPointerLock: true, allowWasd: false });
  }
  if (kind === 'swing') InteractionSystem.showToast('你坐上了公园旧秋千！按 W / S 可以越荡越高，按 E 或空格起身。', 3500);
  else InteractionSystem.showToast('你在地下站台木长椅上坐了下来，静静听着隧道里的滴水回声（按 E 或空格起身）。', 3500);
}

// 绑定 F 键开关便携小手电 + 坐姿下 E/Space 起身
window.addEventListener('keydown', (e) => {
  if (!fp.active) return;
  if (e.code === 'KeyF') {
    e.preventDefault();
    flashlightOn = !flashlightOn;
    fpFlashlight.intensity = flashlightOn ? 5.2 : 0.0;
    AudioEngine.impact('metal', 0.35);
    InteractionSystem.showToast(flashlightOn ? '打开了便携暖光小手电（按 F 关闭）。' : '关闭了便携小手电。', 1600);
  }
  if (fp.seated && (e.code === 'Space' || e.code === 'KeyE')) {
    e.preventDefault(); toggleSit(null);
  }
  if (e.code === 'Space' && window.HKWorldUnifier && typeof window.HKWorldUnifier.isSeated === 'function' && window.HKWorldUnifier.isSeated()) {
    e.preventDefault(); window.HKWorldUnifier.standUp(false);
  }
});

// 钩入战后记忆档案自动收录（原有机关触发时同步解锁对应档案！）
const _origCarAlarm = InteractionSystem.triggerCarAlarm;
InteractionSystem.triggerCarAlarm = () => { _origCarAlarm(); WildlifeSystem.scatterSparrows(); NarrativeCodex.unlock('car'); };
const _origPiano = InteractionSystem.playPiano;
InteractionSystem.playPiano = () => { _origPiano(); NarrativeCodex.unlock('piano'); };

// 扩展第一人称交互检测与每帧收音机/甜品盖/坐姿/滑梯/引萤更新
const _origFindAction = InteractionSystem.findAction;
InteractionSystem.findAction = (curFp) => {
  if (curFp.seated) return { label: '[E] 起身', run: () => toggleSit(null) };
  if (window.HKWorldUnifier && typeof window.HKWorldUnifier.isSeated === 'function' && window.HKWorldUnifier.isSeated()) {
    return { label: '[E] 起身', run: () => { if (typeof window.HKWorldUnifier.standUp === 'function') window.HKWorldUnifier.standUp(false); } };
  }
  // [Stage 3] heldController 子刚体手持时：由统一路由返回共享放置/使用提示（其内部首段已拦截二次拾取）
  {
    const hcW = window.HKRuntime && window.HKRuntime.heldController;
    const heldRecW = hcW && typeof hcW.getActiveRecord === 'function' ? hcW.getActiveRecord() : null;
    if (heldRecW && (heldRecW.kind === 'tabletopBody' || heldRecW.kind === 'containerBody') && window.HKWorldUnifier && typeof window.HKWorldUnifier.findAction === 'function') {
      const firstHitW = raycastCrosshairFirstHit(curFp, 2.65);
      const heldActW = window.HKWorldUnifier.findAction(curFp, firstHitW);
      if (heldActW) return heldActW;
    }
  }
  // 优先执行基于准星精确射线命中的核心交互（防止站在甜品柜旁瞄着拨盘电话却误弹甜品玻璃罩！）
  const primaryAct = _origFindAction(curFp);
  if (primaryAct) {
    const origRun = primaryAct.run;
    return {
      label: primaryAct.label,
      run: () => {
        origRun();
        if (primaryAct.label.includes('电话')) NarrativeCodex.unlock('phone');
        if (primaryAct.label.includes('信号灯')) NarrativeCodex.unlock('trafficLight');
        if (primaryAct.label.includes('铁皮盒')) NarrativeCodex.unlock('caveBox');
        if (primaryAct.label.includes('通勤手册')) NarrativeCodex.unlock('commuterBook');
      }
    };
  }

  const p = V(curFp.x, curFp.y + 0.9, curFp.z);
  const look = new T.Vector3(0, 0, -1).applyQuaternion(fpCamera.quaternion).normalize();
  const face = (tx, ty, tz, dot = 0.92) => look.dot(V(tx - curFp.x, ty - (curFp.y + curFp.eyeH), tz - curFp.z).normalize()) >= Math.max(0.90, dot);

  // （甜品玻璃罩已改为真实可拿起/放回独立件，不再硬编码悬空开关）
  if (p.distanceTo(V(0.45, -2.75, 16.08)) < 2.15 && face(0.55, -2.75, 16.08, 0.90)) return { label: _subLeverEngaged ? '[E] 拉回驾驶台主控拉杆' : '[E] 推动驾驶台主控拉杆', run: pullSubwayLever };
  // 夏夜轻触发光蘑菇释放荧光孢子云！
  if (p.y < -2.4) {
    for (const [mx, my, mz] of [[-5.2, -3.9, -5.1], [-1.7, -3.9, -5.3], [8.5, -4.1, -5.3], [-5.1, -3.2, 12.6], [-1.5, -3.2, 12.7]]) {
      if (p.distanceTo(V(mx, my, mz)) < 1.85 && face(mx, my, mz, 0.45)) {
        return { label: '[E] 轻触发光蘑菇释放孢子云', run: () => {
          VFXSystem.spawnSporeCloud(mx, my, mz);
          AudioEngine.sporeChime(V(mx, my, mz));
          InteractionSystem.showToast('淡青色荧光孢子云缓缓升腾，把潮湿的地下空间短暂照亮了。', 2600);
        }};
      }
    }
  }
  if (Math.hypot(curFp.x + 2.45, curFp.z - 9.55) < 2.6 && curFp.y < 1.8 && face(-2.45, 1.5, 9.55, 0.25)) {
    return { label: '[E] 触发电线杆旧广播喇叭', run: () => {
      AudioEngine.sunsetChime();
      InteractionSystem.showToast('旧铁皮广播喇叭沙沙响起走音的「夕焼け小焼け」放学夕阳钟声……', 3600);
    }};
  }
  if (p.distanceTo(V(13.8, -1.95, 7.8)) < 2.35 && face(13.8, -1.95, 7.8))      return { label: '[E] 查看「ひかり坂線」旧线路图', run: () => NarrativeCodex.unlock('subwayMap') };
  if (p.distanceTo(V(16.9, 1.2, 6.65)) < 2.8 && face(16.9, 1.2, 6.65, 0.40))  return { label: '[E] 检视坠落的高架电车断桥', run: () => NarrativeCodex.unlock('viaduct') };
  if (Math.hypot(curFp.x - 29.85, curFp.z - 21.45) < 2.8 && face(29.85, 1.8, 22.15, 0.25)) {
    return { label: '[E] 查看分校教室黑板残留板书', run: () => {
      InteractionSystem.showToast('黑板上留着五月十四日的粉笔字：「あしたは みんなで えんそく！☀（明天大家一起去远足！）」', 4400);
    }};
  }
  if (Math.hypot(curFp.x - 23.65, curFp.z - 6.20) < 2.5 && face(23.65, 2.5, 6.20, 0.20)) {
    return { label: '[E] 轻敲校庭立体机械时钟', run: () => {
      AudioEngine.sunsetChime();
      const h = typeof window.__getSceneHour === 'function' ? window.__getSceneHour() : 17.7;
      const hh = String(Math.floor(h)).padStart(2, '0'), mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
      InteractionSystem.showToast(`木框旧时钟发出清脆的机械报时声，此刻指针正精准指向 ${hh}:${mm}。`, 3600);
    }};
  }
  if (typeof window.__toggleSchoolSlideDoor === 'function' && Math.hypot(curFp.x - 25.30, curFp.z - 12.75) < 2.2 && face(25.30, 1.35, 12.75, 0.25)) {
    const isOpen = window.__schoolSlideDoorState && window.__schoolSlideDoorState.open;
    return { label: isOpen ? '[E] 拉上：玄关木格拉门' : '[E] 推开：玄关木格拉门', run: window.__toggleSchoolSlideDoor };
  }
  // [v68] 桥墩区交互：拾取玻璃瓶/易拉罐、扶起自行车、扶正安全锥、开合工务工具箱
  if (Array.isArray(window.__pierThrowables) && !window.__pierHeldProp) {
    let bestB = null, bestD = 2.15;
    for (const b of window.__pierThrowables) {
      if (b.broken || b.held) continue;
      const d = Math.hypot(curFp.x - b.x, curFp.z - b.z);
      if (d < bestD && Math.abs(curFp.y - b.y) < 1.35 && face(b.x, b.y + 0.10, b.z, 0.28)) {
        bestD = d; bestB = b;
      }
    }
    if (bestB) return { label: `[E] 拿起：${bestB.name}`, run: () => window.__pickupPierThrowable(bestB) };
  }
  if (window.__pierToolboxState && typeof window.__togglePierToolbox === 'function' && Math.hypot(curFp.x - 17.28, curFp.z + 2.55) < 2.2 && face(17.28, 0.25, -2.55, 0.22)) {
    return { label: window.__pierToolboxState.open ? '[E] 合上：工务金属工具箱' : '[E] 打开：工务金属工具箱', run: window.__togglePierToolbox };
  }
  if (window.__pierBike && typeof window.__togglePierBike === 'function' && Math.hypot(curFp.x - window.__pierBike.x, curFp.z - window.__pierBike.z) < 2.1 && face(window.__pierBike.x, 0.45, window.__pierBike.z, 0.22)) {
    return { label: window.__pierBike.standing ? '[E] 放倒：废弃旧自行车' : '[E] 扶起：废弃旧自行车', run: window.__togglePierBike };
  }
  if (window.__pierCone && typeof window.__togglePierCone === 'function' && Math.hypot(curFp.x - window.__pierCone.x, curFp.z - window.__pierCone.z) < 1.9 && face(window.__pierCone.x, 0.25, window.__pierCone.z, 0.25)) {
    return { label: window.__pierCone.upright ? '[E] 推倒：安全锥' : '[E] 扶正：倒地安全锥', run: window.__togglePierCone };
  }
  if (Math.hypot(curFp.x - 22.25, curFp.z + 1.65) < 2.5 && face(21.75, 1.0, -1.65, 0.20)) {
    return { label: '[E] 拧动户外瓷砖洗手池生锈水龙头', run: () => {
      if (typeof AudioEngine !== 'undefined' && AudioEngine.splash) AudioEngine.splash(0.35);
      if (typeof VFXSystem !== 'undefined') VFXSystem.spawnSplash(21.25, 0.96, -1.65, 5);
      InteractionSystem.showToast('黄铜水龙头吱呀作响，滴落出几滴积攒在旧水管里的清凉雨水。', 3200);
    }};
  }
  if (Math.hypot(curFp.x - 22.80, curFp.z + 18.10) < 3.8 && face(22.80, 0.3, -18.10, 0.20)) {
    return { label: '[E] 检视撞破高架护栏的脱轨尾车', run: () => {
      NarrativeCodex.unlock('viaduct');
      InteractionSystem.showToast('第 3 节尾车冲破东侧高架护栏滑落进野花河岸，如今车窗里已开满白野花与青藤。', 4000);
    }};
  }
  const _gc = (typeof WildlifeSystem !== 'undefined' && WildlifeSystem && WildlifeSystem.gingerCat) ? WildlifeSystem.gingerCat : null;
  if (_gc && _gc.position && p.distanceTo(_gc.position) < 2.25 && face(_gc.position.x, _gc.position.y, _gc.position.z)) return { label: '[E] 摸摸滑梯顶的橘猫', run: WildlifeSystem.petGingerCat };
  if (typeof swingSeat !== 'undefined' && swingSeat && typeof swingSeat.getWorldPosition === 'function') {
    const swP = new T.Vector3(); swingSeat.getWorldPosition(swP); swP.y -= 1.45;
    if (p.distanceTo(swP) < 1.65 && face(swP.x, swP.y, swP.z, 0.42))            return { label: '[E] 坐上公园秋千荡一荡', run: () => toggleSit('swing') };
  }
  if (p.distanceTo(V(8.15, -2.9, 13.25)) < 1.75 && face(8.15, -2.9, 13.25))   return { label: '[E] 坐在地铁站台长椅歇息', run: () => toggleSit('bench') };

  return null;
};

// 全局模式额外点击支持：滑梯橘猫、甜品柜、地铁线路图与地下室多波段收音机！
let _extraDownX = 0, _extraDownY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  _extraDownX = e.clientX; _extraDownY = e.clientY;
  if (fp.active && e.button === 0 && window.__pierHeldProp && typeof window.__dropPierHeldProp === 'function') {
    window.__dropPierHeldProp(true);
  }
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if ((window.HKRuntime && window.HKRuntime.inputArbiter && window.HKRuntime.inputArbiter.isRightClickCameraOnly(e)) || e.button !== 0 || fp.active || window.__HIKARI_WORKBENCH_ACTIVE || window.__hkBinocularActive || Math.hypot(e.clientX - _extraDownX, e.clientY - _extraDownY) > 6) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const rc = new T.Raycaster();
  rc.setFromCamera(new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
  const ray = rc.ray;
  for (const sp of WildlifeSystem.sparrows) {
    if (ray.distanceToPoint(sp.g.position) < 0.42) { WildlifeSystem.scatterSparrows(sp); return; }
  }
  if (typeof WildlifeSystem !== 'undefined' && WildlifeSystem && WildlifeSystem.gingerCat && WildlifeSystem.gingerCat.position && ray.distanceToPoint(WildlifeSystem.gingerCat.position) < 0.65) { WildlifeSystem.petGingerCat(); return; }
  if (ray.distanceToPoint(V(11.25, 1.45, -1.65)) < 0.65) { toggleDessertCase(); return; }
  if (ray.distanceToPoint(V(13.8, -1.95, 7.8)) < 0.95)   { NarrativeCodex.unlock('subwayMap'); return; }
  if (ray.distanceToPoint(V(16.9, 6.2, 1.5)) < 1.65)     { NarrativeCodex.unlock('viaduct'); return; }
  if (typeof window.__toggleSchoolSlideDoor === 'function' && ray.distanceToPoint(V(25.30, 1.35, 12.75)) < 0.85) { window.__toggleSchoolSlideDoor(); return; }
  if (typeof window.__togglePierToolbox === 'function' && ray.distanceToPoint(V(17.28, 0.22, -2.55)) < 0.65) { window.__togglePierToolbox(); return; }
  if (window.__pierCart && ray.distanceToPoint(V(window.__pierCart.x, 0.55, window.__pierCart.z)) < 0.72) {
    const c = window.__pierCart;
    c.vx += Math.cos(c.yaw) * 1.4; c.vz -= Math.sin(c.yaw) * 1.4;
    if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('metal', 0.35);
    return;
  }
});

// 每帧驱动收音机持续播音、甜品罩升降、坐姿/滑梯滑行与夏夜引萤
let _v18LastT = 0;
animators.push((t) => {
  const dt = Math.min(0.05, Math.max(0.001, t - _v18LastT));
  _v18LastT = t;

  // 甜品玻璃罩改为真实独立可拿起/放回刚体，不再浮空升降！
  // 已移除旧版整车晃动动画

  // 多波段老收音机空间播音（支持 3D 距离衰减！）
  if (radioState.band > 0) {
    radioState.timer -= dt;
    if (radioState.timer <= 0) {
      if (radioState.band === 1) {
        AudioEngine.rustle(radioState.pos); radioState.timer = 0.45;
      } else if (radioState.band === 2) {
        AudioEngine.morseBeep(Math.random() < 0.5 ? 0.08 : 0.22, radioState.pos);
        radioState.timer = 0.28 + Math.random() * 0.35;
      } else if (radioState.band === 3) {
        AudioEngine.musicBoxNote(musicBoxMelody[radioState.noteIdx % musicBoxMelody.length], radioState.pos);
        radioState.noteIdx++;
        radioState.timer = 0.46;
      } else if (radioState.band === 4) {
        AudioEngine.pianoNote(radioState.pos);
        if (radioState.noteIdx % 3 === 0) AudioEngine.rustle(radioState.pos);
        radioState.noteIdx++;
        radioState.timer = 0.78;
      }
    }
  }

  // 第一人称坐姿（秋千 / 长椅）与儿童滑梯顺坡滑落
  if (fp.active) {
    if (fp.seated === 'swing' && typeof swingSeat !== 'undefined' && swingSeat && typeof swingSeat.getWorldPosition === 'function') {
      const sw = new T.Vector3(); swingSeat.getWorldPosition(sw); sw.y -= 1.45;
      fp.x = sw.x; fp.y = sw.y - 0.15; fp.z = sw.z; fp.vy = 0;
      fpCamera.position.set(fp.x, fp.y + 1.05, fp.z);
    } else if (fp.seated === 'bench') {
      fp.x = 8.15; fp.y = -3.35; fp.z = 13.38; fp.vy = 0;
      fpCamera.position.set(fp.x, fp.y + 1.02, fp.z);
    } else if (fp.x > -4.85 && fp.x < -3.05 && fp.z > 12.15 && fp.z < 13.05 && fp.y > 0.35) {
      // 踩上儿童滑梯滑道顺坡滑落！
      fp.x += 2.6 * dt;
    }
    // 1) 白昼穿过 2F/3F 强阳光光柱惊起金色浮尘
    if (window._dustCD === undefined) window._dustCD = 0;
    if (window._dustCD > 0) window._dustCD -= dt;
    if (WorldState.timeOfDay === 'day' && window._dustCD <= 0 && fp.y > 2.2 && (Math.hypot(fp.x - 10.5, fp.z + 2.2) < 1.6 || Math.hypot(fp.x + 2.0, fp.z + 2.5) < 1.8)) {
      window._dustCD = 1.6;
      VFXSystem.spawnDustMotes(fp.x, fp.y + 0.6, fp.z);
    }
    // 2) 夏夜停步超过 2.5 秒自动引萤环绕！
    if (window._idleT === undefined) { window._idleT = 0; window._lastFpX = fp.x; window._lastFpZ = fp.z; }
    if (Math.hypot(fp.x - window._lastFpX, fp.z - window._lastFpZ) < 0.015) window._idleT += dt;
    else { window._idleT = 0; window._lastFpX = fp.x; window._lastFpZ = fp.z; }
    if (WorldState.timeOfDay === 'night' && WorldState.snowLevel < 0.3 && window._idleT > 2.5 && Math.random() < dt * 1.4) {
      VFXSystem.spawnDustMotes(fp.x + range(-0.9, 0.9), fp.y + range(0.8, 1.5), fp.z + range(-0.9, 0.9));
    }
    // 3) 手电筒照向洞穴蝙蝠或猫咪时的生物反应！
    if (flashlightOn && fp.y < -2.2 && fp.x < -0.5 && fp.z < 1.2) {
      caveWildlife.batPanic = Math.min(1.0, caveWildlife.batPanic + dt * 1.2);
    }
  }
});


// ----------------------------------------------------------------------------
// [Module 11] TimeSystem & Dynamic Evolution Engine (v21)
// 单向不可逆时钟（Day N · HH:MM）· 机械棘轮时间卷轴 · 跨日节点延时快进 · 连续昼夜插值
// ----------------------------------------------------------------------------
const TimeSystem = (() => {
  let totalHours = 13.5; // Day 1 · 13:30 午后晴光起手
  let timeScale = 1;     // 默认 1x（1现实秒 ≈ 1游戏分钟）
  let fastFwdRemaining = 0; // 节点快进剩余游戏小时数
  let lastT = 0;
  let lastSimHoursDt = 0;
  let duskChimeDay = -1;
  let lastMoodClass = 'day';

  // 4 个连续昼夜光影关键帧（黎明 / 午后 / 黄昏 / 深夜——深夜依然保持零人类灯光！）
  const dawnAnchor = {
    sunColor: new T.Color(0xffbfa0), sunInt: 1.55, sunPos: V(18.0, 10.5, 14.0),
    skyTop: new T.Color(0xffdfd4), skyBot: new T.Color(0x7c8ea6), skyInt: 1.28,
    bounceColor: new T.Color(0xb8c8e2), bounceInt: 0.52,
    roomInt: 2.2, caveInt: 2.4, baseInt: 1.3, subCarInt: 1.0,
    bioFireflyInt: 0.9, bioSubInt: 0.8,
    mushCol: new T.Color(0x80d8c8), firefly: 0.18, exposure: 1.00,
  };
  // [v52] 新增「蓝调暮色」过渡关键帧，彻底消除黄昏到夜晚的突然变黑断层！
  const twilightAnchor = {
    sunColor: new T.Color(0x9f8ec4), sunInt: 1.05, sunPos: V(-14.0, 14.5, 10.0),
    skyTop: new T.Color(0x636e98), skyBot: new T.Color(0x313a54), skyInt: 1.08,
    bounceColor: new T.Color(0x526288), bounceInt: 0.52,
    roomInt: 0.85, cafeInt: 0.0, trainInt: 0.0, subInt1: 0.0, subInt2: 0.0,
    caveInt: 4.3, baseInt: 2.6, subCarInt: 2.0,
    bioFireflyInt: 3.2, bioSubInt: 2.8,
    mushCol: new T.Color(0x8df8e4), firefly: 0.68, exposure: 0.98,
  };
  const anchors = [
    { h: 0.0,   m: moods.night    },
    { h: 4.4,   m: moods.night    },
    { h: 6.0,   m: dawnAnchor     },
    { h: 9.0,   m: moods.day      },
    { h: 15.5,  m: moods.day      },
    { h: 17.6,  m: moods.dusk     },
    { h: 18.95, m: twilightAnchor },
    { h: 20.4,  m: moods.night    },
    { h: 24.0,  m: moods.night    },
  ];
  const nodeHours = { dawn: 5.5, day: 13.0, dusk: 17.5, night: 22.0 };
  const tmpCol = new T.Color();
  const tmpPos = new T.Vector3();

  const readoutEl = document.getElementById('clockReadout');
  const metersEl  = document.getElementById('envMeters');
  const tapeEl    = document.getElementById('timeTape');
  const trackEl   = document.getElementById('timeTapeTrack');

  function getDay() { return Math.floor(totalHours / 24) + 1; }
  function getHour() { return ((totalHours % 24) + 24) % 24; }
window.__getSceneHour = getHour;
  function getPeriod(h) {
    if (h >= 19.3 || h < 4.9) return 'night';
    if (h >= 16.5) return 'dusk';
    if (h < 7.2) return 'dawn';
    return 'day';
  }
  function formatClock(h) {
    const hh = Math.floor(h);
    const mm = Math.floor((h - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function applyContinuousLighting(h) {
    let a = anchors[0], b = anchors[anchors.length - 1];
    for (let i = 0; i < anchors.length - 1; i++) {
      if (h >= anchors[i].h && h <= anchors[i + 1].h) {
        a = anchors[i]; b = anchors[i + 1]; break;
      }
    }
    const span = Math.max(0.001, b.h - a.h);
    const f = clamp((h - a.h) / span, 0, 1);
    const s = f * f * (3 - 2 * f); // smoothstep

    // [全局真实 24 小时天球日出日落轨迹] 东(+X)升 -> 南高空(+Y/+Z) -> 西(-X)落；
    // 阴影投射仰角钳制在自然区间(>=24°)避免失真超长黑影，同时保留真实低仰角太阳方向驱动水体晚霞倒影！
    const isSunUp = (h >= 5.0 && h <= 19.0);
    let sunElev = 0;
    let reflSunX = 18.0, reflSunY = 20.0, reflSunZ = 14.0;
    if (isSunUp) {
      const dayU = clamp((h - 5.0) / 14.0, 0, 1);
      const az = dayU * Math.PI;
      sunElev = Math.sin(az);
      const shadowY = 16.5 + sunElev * 19.5;
      const horizR = 30.0 - sunElev * 6.0;
      tmpPos.set(Math.cos(az) * horizR, shadowY, 12.0 + sunElev * 11.0);
      reflSunX = Math.cos(az) * 36.0; reflSunY = Math.max(4.2, sunElev * 32.0); reflSunZ = 12.0 + sunElev * 12.0;
    } else {
      const nightH = h > 19.0 ? (h - 19.0) : (h + 5.0);
      const moonU = clamp(nightH / 10.0, 0, 1);
      const maz = moonU * Math.PI;
      const moonElev = Math.sin(maz);
      tmpPos.set(Math.cos(maz) * 26.0, 17.5 + moonElev * 14.5, -10.0 + moonElev * 7.0);
      reflSunX = Math.cos(maz) * 28.0; reflSunY = Math.max(8.5, moonElev * 25.0); reflSunZ = -10.0 + moonElev * 6.0;
    }
    const prevSun = sun.position;
    const moved = Math.hypot(prevSun.x - tmpPos.x, prevSun.y - tmpPos.y, prevSun.z - tmpPos.z);
    sun.position.copy(tmpPos);
    if (moved > 0.14) renderer.shadowMap.needsUpdate = true;

    sun.color.copy(a.m.sunColor).lerp(b.m.sunColor, s);
    const twilight = isSunUp ? clamp((0.45 - sunElev) / 0.41, 0, 1) : 0.0;
    const twS = twilight * twilight * (3 - 2 * twilight);
    if (twS > 0.01) sun.color.lerp(new T.Color(h < 12 ? 0xffae74 : 0xff7b42), twS * 0.55);
    // [v52 平滑蓝调交接] 日月交接窄窗口平滑归零主光，并用天光/漫反射实时补偿亮度，消除黄昏->夜晚突然发黑！
    let crossFade = 1.0;
    if (isSunUp) {
      const fRise = clamp((h - 5.0) / 0.55, 0, 1);
      const fSet  = clamp((19.0 - h) / 0.55, 0, 1);
      const fEdge = Math.min(fRise, fSet);
      crossFade = fEdge * fEdge * (3 - 2 * fEdge);
    } else {
      const fAfterSet  = h >= 19.0 ? clamp((h - 19.0) / 0.55, 0, 1) : 1.0;
      const fBeforeRise = h < 5.0  ? clamp((5.0 - h) / 0.55, 0, 1) : 1.0;
      const fEdge = Math.min(fAfterSet, fBeforeRise);
      crossFade = fEdge * fEdge * (3 - 2 * fEdge);
    }
    const eu = clamp(sunElev / 0.30, 0, 1);
    const elevFade = isSunUp ? (0.62 + 0.38 * eu * eu * (3 - 2 * eu)) : 1.0;
    sun.intensity = mix(a.m.sunInt, b.m.sunInt, s) * elevFade * crossFade;
    const handoffFill = (1.0 - crossFade) * 0.28;

    globalSunDir.value.set(reflSunX, reflSunY, reflSunZ).normalize();
    globalShaftFade.value = 0.18 + 0.82 * crossFade;
    // 实时驱动全图丁达尔光束朝向跟随当前太阳/月亮方位自然偏转！
    if (typeof dynamicShafts !== 'undefined' && dynamicShafts.length) {
      const targetDir = tmpPos.clone().normalize();
      for (const sh of dynamicShafts) {
        const blendedDir = sh.baseDir.clone().lerp(targetDir, 0.38).normalize();
        const lowPt = sh.anchorTop.clone().addScaledVector(blendedDir, -sh.baseLen);
        sh.cone.position.copy(sh.anchorTop).lerp(lowPt, 0.5);
        sh.cone.quaternion.setFromUnitVectors(UP, blendedDir);
      }
    }
    // [v52] 100% 连续无跳变夜景系数（彻底消除 19:00 瞬间从 0.5 跳到 1.0 导致的画面突黑！）
    const _ssNK = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0), 0, 1); return u * u * (3 - 2 * u); };
    const smoothNightK = clamp(Math.max(_ssNK(17.6, 20.2, h), 1.0 - _ssNK(4.2, 6.2, h)), 0, 1);
    if (window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.applyMoonlightClamp === 'function') {
      window.HKRuntime.envDirector.applyMoonlightClamp(sun, smoothNightK);
    } else if (smoothNightK >= 0.70) {
      sun.shadow.radius = 4;
      sun.intensity = Math.min(sun.intensity, 0.36);
    } else if (smoothNightK > 0.20) {
      sun.shadow.radius = 3.5;
    } else {
      sun.shadow.radius = 2;
    }
    if (window.__horizonMat) {
      const skyC = a.m.bgTop ? new T.Color(a.m.bgTop).lerp(new T.Color(b.m.bgTop), s) : sky.color;
      const horizTint = new T.Color(0xffffff).lerp(new T.Color(0x5c7292), smoothNightK);
      window.__horizonMat.color.copy(skyC).lerp(horizTint, mix(0.32, 0.15, smoothNightK));
    }
    globalSunCol.value.copy(sun.color);
    globalNightK.value = smoothNightK;
    globalSunsetK.value = twS;
    sky.color.copy(a.m.skyTop).lerp(b.m.skyTop, s);
    sky.groundColor.copy(a.m.skyBot).lerp(b.m.skyBot, s);
    sky.intensity = mix(a.m.skyInt, b.m.skyInt, s) + handoffFill;
    bounce.color.copy(a.m.bounceColor).lerp(b.m.bounceColor, s);
    bounce.intensity = mix(a.m.bounceInt, b.m.bounceInt, s) + handoffFill * 0.55;
    roomGlow.intensity = mix(a.m.roomInt, b.m.roomInt, s);
    cafeLight.intensity = 0.0; trainGlow.intensity = 0.0; subLight1.intensity = 0.0; subLight2.intensity = 0.0;
    curCave = mix(a.m.caveInt, b.m.caveInt, s);
    curBase = mix(a.m.baseInt, b.m.baseInt, s);
    curSubCar = mix(a.m.subCarInt, b.m.subCarInt, s);
    // 深雪严寒夜降低夏夜萤火虫强度（冰晶微光接管）
    const coldDim = 1.0 - clamp((WorldState.snowDepth || 0) * 0.72, 0, 0.72);
    curBioFF = mix(a.m.bioFireflyInt, b.m.bioFireflyInt, s) * coldDim;
    curBioSub = mix(a.m.bioSubInt, b.m.bioSubInt, s);
    glowMushroomMat.color.copy(a.m.mushCol).lerp(b.m.mushCol, s);
    fireflyOpacity.value = mix(a.m.firefly, b.m.firefly, s) * coldDim;
    renderer.toneMappingExposure = mix(a.m.exposure, b.m.exposure, s);

    // 连续插值全屏天空渐变背景（彻底消除昼夜/黄昏切换时的瞬间跳变！）
    const bgPal = {
      night:    [new T.Color(0x20394a), new T.Color(0x152635), new T.Color(0x0c1721), 42, 28],
      dawn:     [new T.Color(0xffe9d6), new T.Color(0xe7c2c4), new T.Color(0x7d8da8), 56, 32],
      day:      [new T.Color(0xfffcf0), new T.Color(0xeff2de), new T.Color(0xcbdcd0), 44, 35],
      dusk:     [new T.Color(0xffe0b5), new T.Color(0xf1b68d), new T.Color(0x8e788a), 32, 30],
      twilight: [new T.Color(0x867d9e), new T.Color(0x4c5476), new T.Color(0x232f44), 37, 29],
    };
    const keyOf = (m) => m === moods.night ? 'night' : (m === twilightAnchor ? 'twilight' : (m === dawnAnchor ? 'dawn' : (m === moods.dusk ? 'dusk' : 'day')));
    const pa = bgPal[keyOf(a.m)], pb = bgPal[keyOf(b.m)];
    const c0 = tmpCol.copy(pa[0]).lerp(pb[0], s).getStyle();
    const c1 = new T.Color().copy(pa[1]).lerp(pb[1], s).getStyle();
    const c2 = new T.Color().copy(pa[2]).lerp(pb[2], s).getStyle();
    const gx = mix(pa[3], pb[3], s).toFixed(1), gy = mix(pa[4], pb[4], s).toFixed(1);
    globalSkyRefl.value.copy(pa[1]).lerp(pb[1], s);
    document.body.style.background = `radial-gradient(ellipse at ${gx}% ${gy}%, ${c0} 0%, ${c1} 50%, ${c2} 100%)`;

    // 将最新昼夜/太阳/天空状态发布至统一 Uniform 总线（单帧共享，工坊与主世界同源）
    if (window.HKRuntime && window.HKRuntime.uniformBus && typeof window.HKRuntime.uniformBus.publish === 'function') {
      window.HKRuntime.uniformBus.publish({
        nightK: smoothNightK,
        sunsetK: twS,
        sunDir: { x: globalSunDir.value.x, y: globalSunDir.value.y, z: globalSunDir.value.z },
        sunCol: globalSunCol.value.getHex(),
        skyRefl: globalSkyRefl.value.getHex(),
      });
    }

    // 同步 body 主题类（仅控制 HUD 面板明暗配色，已有 CSS 平滑过渡）
    const p = getPeriod(h);
    const bodyCls = p === 'night' ? 'night' : (p === 'dusk' ? 'dusk' : 'day');
    if (bodyCls !== lastMoodClass) {
      lastMoodClass = bodyCls;
      document.body.classList.remove('mood-dusk', 'mood-night');
      if (bodyCls === 'dusk') document.body.classList.add('mood-dusk');
      if (bodyCls === 'night') document.body.classList.add('mood-night');
    }
    document.querySelectorAll('#moodButtons .hud-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mood === p);
    });
  }

  function renderTape() {
    if (!trackEl) return;
    const curH = getHour();
    const curD = getDay();
    const p = getPeriod(curH);
    const pLabel = { dawn: '🌅 黎明', day: '☀️ 白昼', dusk: '🌇 黄昏', night: '🌙 深夜' }[p];
    if (readoutEl) readoutEl.textContent = `Day ${curD} · ${formatClock(curH)} ${pLabel}`;
    if (metersEl) {
      const wPct = Math.round((WorldState.wetness || 0) * 100);
      const sPct = Math.round((WorldState.snowDepth || 0) * 100);
      const iPct = Math.round((WorldState.iceThickness || 0) * 100);
      metersEl.textContent = `💧${wPct}% ❄${sPct}% 🧊${iPct}%`;
    }
    // 绘制未来 14 小时内即将到来的时间节点刻度（从指针位置 x=18px 向右排布）
    const pxPerHour = 21;
    let htmlStr = '';
    const startH = Math.ceil(totalHours);
    for (let hh = startH; hh <= startH + 14; hh++) {
      const x = 18 + (hh - totalHours) * pxPerHour;
      if (x < 10 || x > 282) continue;
      const modH = ((hh % 24) + 24) % 24;
      let tag = `${String(modH).padStart(2, '0')}:00`;
      if (modH === 6) tag = '🌅06';
      else if (modH === 13) tag = '☀13';
      else if (modH === 18) tag = '🌇18';
      else if (modH === 22) tag = '🌙22';
      else if (modH === 0) tag = `D${Math.floor(hh / 24) + 1}`;
      else if (modH % 3 !== 0) continue;
      htmlStr += `<span class="time-tick" style="left:${x.toFixed(1)}px">${tag}</span>`;
    }
    trackEl.innerHTML = htmlStr;
  }

  function advanceForward(deltaH) {
    if (deltaH <= 0) return;
    const prevH = getHour();
    totalHours += deltaH;
    const nowH = getHour();
    const dayIdx = getDay();
    // 每天跨越 17:20 时触发一次黄昏广播钟声（仅非超高速连播时）
    if (duskChimeDay !== dayIdx && ((prevH < 17.35 && nowH >= 17.35) || (prevH > nowH && nowH >= 17.35))) {
      duskChimeDay = dayIdx;
      AudioEngine.sunsetChime();
      InteractionSystem.showToast('🌇 街角高处的旧铁皮广播喇叭，在夕阳下飘出走音的「夕焼け小焼け」放学钟声……', 3800);
    }
  }

  // 节点按钮：永远单向前进至下一个目标时段（必要时跨日进入 Day N+1）
  function skipToNode(nodeName) {
    const targetH = nodeHours[nodeName];
    if (targetH === undefined) return;
    const curH = getHour();
    let delta = targetH - curH;
    if (delta <= 0.15) delta += 24.0;
    fastFwdRemaining = delta;
    const crossDay = (curH + delta) >= 24.0;
    const names = { dawn: '黎明 (05:30)', day: '午后 (13:00)', dusk: '黄昏 (17:30)', night: '深夜 (22:00)' };
    InteractionSystem.showToast(`⏩ 单向快进至${crossDay ? '次日 ' : ''}${names[nodeName]}……`, 2400);
  }

  // 替换旧 #moodButtons 监听（彻底杜绝倒流！）
  document.querySelectorAll('#moodButtons .hud-btn').forEach(btn => {
    const clone = btn.cloneNode(true);
    btn.parentNode.replaceChild(clone, btn);
    clone.addEventListener('click', () => skipToNode(clone.dataset.mood));
  });
  setMood = (name) => skipToNode(name);

  // 变速发条按钮
  document.querySelectorAll('#speedButtons .hud-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      timeScale = Number(btn.dataset.speed);
      document.querySelectorAll('#speedButtons .hud-btn').forEach(b => b.classList.toggle('active', b === btn));
      const labels = { 0: '⏸ 时间流速已暂停', 1: '▶ 恢复正常时间流速 (1x)', 10: '⏩ 开启 10x 加速：可清晰观察雨雪累积与小动物避难', 60: '⏭ 开启 60x 延时摄影模式' };
      InteractionSystem.showToast(labels[timeScale] || '', 2400);
    });
  });

  // 机械棘轮单向卷轴拖动（向右推进时间，向左触发卡齿锁死！）
  let tapeDrag = false, tapeLastX = 0, lockCD = 0;
  if (tapeEl) {
    tapeEl.addEventListener('pointerdown', (e) => {
      tapeDrag = true; tapeLastX = e.clientX;
      try { tapeEl.setPointerCapture(e.pointerId); } catch (_) {}
      e.stopPropagation();
    });
    tapeEl.addEventListener('pointermove', (e) => {
      if (!tapeDrag) return;
      const dx = e.clientX - tapeLastX;
      tapeLastX = e.clientX;
      if (dx > 0.6) {
        // 向右拨动：顺时针推进时间！
        const addH = dx * 0.045;
        lastSimHoursDt += addH;
        advanceForward(addH);
        dirty = true;
      } else if (dx < -4.0 && lockCD <= 0) {
        // 向左拉动：棘轮锁死！
        lockCD = 0.45;
        tapeEl.classList.remove('ratchet-lock');
        void tapeEl.offsetWidth;
        tapeEl.classList.add('ratchet-lock');
        AudioEngine.ratchetClick();
        InteractionSystem.showToast('⏱ 机械棘轮已锁死：时间只能单向前进，无法倒流。', 2000);
      }
      e.stopPropagation();
    });
    const endDrag = () => { tapeDrag = false; };
    tapeEl.addEventListener('pointerup', endDrag);
    tapeEl.addEventListener('pointercancel', endDrag);
  }

  let uiTimer = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;
    if (lockCD > 0) lockCD -= dt;

    let simH = 0;
    if (fastFwdRemaining > 0) {
      // 约 1.4 秒平滑跑完本次跨节点快进
      const rate = Math.max(2.4, fastFwdRemaining * 1.05);
      const step = Math.min(fastFwdRemaining, rate * dt);
      fastFwdRemaining -= step;
      simH += step;
    } else if (timeScale > 0) {
      // 1x = 1 现实秒 ≈ 1 游戏分钟 (1/60 游戏小时)
      simH += (dt / 60.0) * timeScale;
    }
    if (simH > 0) {
      advanceForward(simH);
      dirty = true;
    }
    lastSimHoursDt += simH;
    applyContinuousLighting(getHour());
    uiTimer += dt;
    if (uiTimer > 0.12 || simH > 0.05) {
      uiTimer = 0;
      renderTape();
    }
  });

  // 立即初始化一次光影与表盘
  applyContinuousLighting(getHour());
  renderTape();

  return {
    get day() { return getDay(); },
    get hour() { return getHour(); },
    get period() { return getPeriod(getHour()); },
    get timeScale() { return timeScale; },
    get isFastForwarding() { return fastFwdRemaining > 0.02; },
    consumeSimHoursDt() { const v = lastSimHoursDt; lastSimHoursDt = 0; return v; },
    peekSimHoursDt() { return lastSimHoursDt; },
    skipToNode,
    setTimeScale(s) { timeScale = Math.max(0, s); },
  };
})();

// ----------------------------------------------------------------------------
// [Module 12] SnowDioramaSystem —— 连续雨雪/积水/结冰演化 + 3D 冰柱/雪堆/冰面 + 小动物动态避难寻路
// ----------------------------------------------------------------------------
const SnowDioramaSystem = (() => {
  // 1) 扩展 WorldState 连续环境变量
  WorldState.puddleDepth = 0.0;
  WorldState.snowDepth = 0.0;
  WorldState.iceThickness = 0.0;
  WorldState.ambientTemp = 18.0;

  // 2) 构建渐进显现的冬季微缩道具层（冰柱、墙角雪堆、车顶/长椅雪帽、露天水塘冰面）
  const snowPropsGroup = group(effects, 0, 0, 0, '雪后微缩道具层');
  const snowM = toon(0xf4f9ff, { noSnow: true });
  const iceMat = new T.MeshPhysicalMaterial({
    color: 0xcbeeff, transparent: true, opacity: 0.0,
    roughness: 0.18, metalness: 0.05, depthWrite: false, side: T.DoubleSide
  });
  const icicleMat = new T.MeshToonMaterial({ color: 0xd8f3ff, gradientMap: toonRamp, transparent: true, opacity: 0.85 });

  // 2A) 屋檐、行人天桥、断桥钢梁与地铁雨棚下的 26 根冰柱
  const icicles = [];
  const icicleCoords = [
    // みずき商店南檐
    [-5.2, 5.75, 1.05], [-3.8, 5.75, 1.05], [-2.1, 5.75, 1.05], [-0.4, 5.75, 1.05], [0.9, 5.75, 1.05],
    // 纯喫茶&旧书店南檐与东檐
    [8.4, 6.42, 1.08], [9.8, 6.42, 1.08], [11.2, 6.42, 1.08], [12.8, 6.42, 1.08],
    [13.68, 6.38, -0.8], [13.68, 6.38, -2.6], [13.68, 6.38, -4.4],
    // 行人天桥底部
    [2.6, 4.18, -1.35], [4.1, 4.18, -1.35], [5.8, 4.18, -1.35], [7.1, 4.18, -1.35],
    // 远东断桥边沿
    [15.6, 5.85, 1.8], [16.4, 5.85, 2.2], [17.4, 5.85, 1.9], [18.2, 5.85, 2.1],
    // 地铁南口雨棚边沿
    [2.1, 1.98, 8.65], [3.3, 1.98, 8.65], [4.7, 1.98, 8.65], [5.9, 1.98, 8.65],
    [2.4, 1.98, 12.1], [5.4, 1.98, 12.1],
    [-16.4, 7.12, -1.65], [-15.2, 7.12, -1.65], [-14.0, 7.12, -1.65],
    [-17.2, -1.56, -7.12], [-14.5, -1.56, -7.12], [-11.8, -1.56, -7.12], [-9.2, -1.56, -7.12],
  ];
  for (let i = 0; i < icicleCoords.length; i++) {
    const [ix, iy, iz] = icicleCoords[i];
    const len = 0.24 + (i % 4) * 0.09;
    const cone = new T.Mesh(new T.ConeGeometry(0.032, len, 5), icicleMat);
    cone.rotation.x = Math.PI; // 尖端朝下
    cone.position.set(ix, iy - len * 0.5, iz);
    cone.scale.set(1, 0.001, 1);
    snowPropsGroup.add(cone);
    icicles.push({ m: cone, baseY: iy, len });
  }

  // 2B) 14 处墙角积雪堆、汽车车顶雪帽、电话亭雪顶与长椅积雪
  const snowDrifts = [];
  const driftSpecs = [
    [-5.8, 0.08, 1.45, 0.85, 0.26, 0.55],   // 商店西前墙角
    [1.85, 0.08, 1.55, 0.72, 0.24, 0.50],   // 贩卖机旁墙角
    [8.05, 0.08, 1.55, 0.80, 0.26, 0.48],   // 咖啡馆前西角
    [13.85, 0.08, 1.35, 0.90, 0.28, 0.60],  // 咖啡馆前东角
    [-4.42, 1.36, 4.98, 1.15, 0.16, 0.72],  // 红车车顶雪帽
    [-6.10, 2.46, 8.26, 0.48, 0.14, 0.48],  // 昭和电话亭雪顶
    [-3.10, 0.08, 14.8, 1.15, 0.30, 0.75],  // 公园南墙角雪堆
    [0.65, 0.08, 15.8, 1.25, 0.32, 0.70],   // 秋千后雪堆
    [15.4, 0.12, 5.2, 1.35, 0.34, 0.95],    // 断桥塌落混凝土块雪堆
    [17.8, 0.12, 3.2, 1.10, 0.28, 0.85],    // 远东路边雪堆
    [6.1, 0.08, 13.8, 0.95, 0.26, 0.65],    // 地铁口东侧雪堆
    [-1.4, 0.08, 8.6, 0.88, 0.22, 0.55],    // 公园入口石墩雪堆
    [10.2, 0.08, 2.15, 0.85, 0.20, 0.42],   // 东街人行道边缘
    [4.4, 0.08, 1.85, 0.75, 0.18, 0.42],    // 斑马线北侧路沿
    [-15.15, 7.82, -3.95, 1.85, 0.20, 0.95],
    [-11.65, 7.38,  4.18, 0.28, 0.14, 1.65],
    [-10.15, 2.75,  2.85, 0.56, 0.14, 0.34],
    [-13.95, 2.94, 11.85, 0.28, 0.12, 0.85],
    [-17.45, 3.88, -4.65, 1.85, 0.24, 1.85],
  ];
  for (const [dx, dy, dz, rx, ry, rz] of driftSpecs) {
    const dm = ellipsoid(snowPropsGroup, snowM, dx, dy, dz, rx, ry, rz, smoothStone);
    dm.scale.set(1, 0.001, 1);
    snowDrifts.push({ m: dm, baseY: dy, ry });
  }

  // 2C) 露天街角水塘 & 东侧积水池半透明结冰层（地下溶洞与地铁水体绝不结冰！）
  const origPondPoly = [[1.55, 3.65], [5.35, 3.60], [5.45, 6.05], [1.65, 6.15]];
  const iceOrigGeo = shapeGeometry(origPondPoly);
  const iceOrig = new T.Mesh(iceOrigGeo, iceMat);
  iceOrig.position.y = -0.058;
  iceOrig.renderOrder = 2;
  snowPropsGroup.add(iceOrig);

  const iceEastGeo = shapeGeometry(roadPuddlePoly);
  const iceEast = new T.Mesh(iceEastGeo, iceMat);
  iceEast.position.y = -0.056;
  iceEast.renderOrder = 2;
  snowPropsGroup.add(iceEast);

  // 冰面清脆白色裂纹线条
  const crackMat = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 });
  const crackLines = group(snowPropsGroup, 0, -0.048, 0);
  const crackSegs = [
    [[2.4, 0, 4.3], [3.3, 0, 4.9], [4.5, 0, 4.5]],
    [[3.3, 0, 4.9], [3.6, 0, 5.6]],
    [[7.4, 0, 4.5], [9.2, 0, 5.1], [11.4, 0, 4.6], [12.8, 0, 5.4]],
    [[9.2, 0, 5.1], [10.1, 0, 6.0]],
  ];
  for (const seg of crackSegs) {
    const g = new T.BufferGeometry().setFromPoints(seg.map(([x, y, z]) => V(x, y, z)));
    crackLines.add(new T.Line(g, crackMat));
  }

  // 2D) 冬夜冰晶微光粒子（雪厚且夜晚时在月光下微微闪耀）
  const glintCount = 72;
  const glintPos = new Float32Array(glintCount * 3);
  for (let i = 0; i < glintCount; i++) {
    glintPos[i * 3] = range(-6.5, 18.8);
    glintPos[i * 3 + 1] = range(0.25, 6.2);
    glintPos[i * 3 + 2] = range(-5.8, 16.8);
  }
  const glintGeo = new T.BufferGeometry();
  glintGeo.setAttribute('position', new T.BufferAttribute(glintPos, 3));
  const glintMat = new T.PointsMaterial({ color: 0xc8eeff, size: 0.12, transparent: true, opacity: 0.0, depthWrite: false });
  const glintPts = new T.Points(glintGeo, glintMat);
  snowPropsGroup.add(glintPts);

  // 3) 扩展 WeatherSystem.setWeather 支持第 7 种天气「⛄ 雪后初霁 (snowAfter)」
  const _prevSetWeather = WeatherSystem.setWeather;
  function setWeatherV21(w) {
    if (w === 'snowAfter') {
      WorldState.snowDepth = Math.max(WorldState.snowDepth, 0.92);
      WorldState.iceThickness = Math.max(WorldState.iceThickness, 0.85);
      WorldState.wetness = 0.08;
      _prevSetWeather('clear');
      // 恢复 snowAfter 激活高亮与专属提示
      document.querySelectorAll('#weatherButtons .hud-btn').forEach(b => b.classList.toggle('active', b.dataset.weather === 'snowAfter'));
      WorldState._forcedMode = 'snowAfter';
      InteractionSystem.showToast('⛄ 雪后初霁！厚雪铺满ひかり坂街角，屋檐垂下晶莹冰柱，露天水塘也已封冰（可滑冰、踩脚印、低头搓雪球）。', 4500);
      return;
    }
    WorldState._forcedMode = null;
    _prevSetWeather(w);
    if (w === 'snow') {
      InteractionSystem.showToast('❄️ 天空飘起大雪，积雪正随时间慢慢覆盖街角——开启 10x / 60x 加速可观看大雪封城与动物避难过程！', 4200);
    }
  }
  document.querySelectorAll('#weatherButtons .hud-btn').forEach(btn => {
    const clone = btn.cloneNode(true);
    btn.parentNode.replaceChild(clone, btn);
    clone.addEventListener('click', () => setWeatherV21(clone.dataset.weather));
  });

  // 4) 小动物动态避难路径寻路控制器（三花猫 + 公园橘猫 + 4 只电线麻雀 + 白鹭 + 冰下小鱼）
  const catAIs = [
    {
      name: '三花猫', ctrl: calicoCtrl,
      home: V(-4.40, 1.43, 5.02), homeYaw: 0.45,
      snowEdge: V(-2.65, 0.34, 0.78), // 雪后初霁时停在干燥门槛边看雪
      waypointsToShelter: [V(-3.35, 0.14, 3.75), V(-2.65, 0.24, 1.65), V(-2.85, 0.34, -1.65)],
      shelterYaw: 1.4,
      state: 'home', wpIdx: 0, alertT: 0,
    },
    {
      name: '公园橘猫', ctrl: WildlifeSystem.gingerCtrl,
      home: V(-5.25, 1.56, 12.60), homeYaw: -0.35,
      snowEdge: V(3.45, 0.18, 9.85),
      waypointsToShelter: [V(-4.15, 0.14, 11.40), V(0.85, 0.14, 10.75), V(3.85, 0.18, 10.25)],
      shelterYaw: -1.1,
      state: 'home', wpIdx: 0, alertT: 0,
    }
  ];

  // 为 4 只电线麻雀分配真实的屋檐/天桥/断桥避难落脚点（不再直接隐身！）
  const sparrowShelters = [
    V(3.6, 3.92, -1.55), V(5.2, 3.92, -1.45), V(8.4, 3.45, 0.78), V(15.6, 5.20, 0.55)
  ];
  WildlifeSystem.sparrows.forEach((sp, i) => {
    sp.shelterPos = sparrowShelters[i % sparrowShelters.length];
    sp.shelterWait = 0.6 + i * 0.55;
  });

  let _v21LastT = 0, _meltDripAcc = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - _v21LastT));
    _v21LastT = t;
    const simH = TimeSystem.consumeSimHoursDt();
    const curW = WorldState._forcedMode || WeatherSystem.mode;
    const isDay = TimeSystem.period === 'day' || TimeSystem.period === 'dawn';
    const isNight = TimeSystem.period === 'night';

    // === A. 连续物理演化积分（随游戏时间流逝 / 加速 / 拖动发条同步推进！） ===
    const stepH = Math.max(simH, dt * 0.008); // 即使 1x 也有极柔和微进，加速时按真实游戏小时推进
    if (curW === 'rain' || curW === 'storm' || curW === 'sunshower') {
      const rate = curW === 'storm' ? 1.15 : (curW === 'rain' ? 0.58 : 0.32);
      // 实时秒级响应：雷暴雨约 4~5 秒蓄满，细雨/太阳雨约 7~9 秒自然漫延成型！
      const rtWet = curW === 'storm' ? 0.45 : (curW === 'rain' ? 0.28 : 0.22);
      const rtPud = curW === 'storm' ? 0.22 : (curW === 'rain' ? 0.13 : 0.10);
      WorldState.wetness = clamp(WorldState.wetness + Math.max(rate * stepH, rtWet * dt), 0, 1);
      if (WorldState.wetness > 0.18) {
        WorldState.puddleDepth = clamp(WorldState.puddleDepth + Math.max(rate * 0.65 * stepH, rtPud * dt), 0, 1);
      }
      // 雨水加速融雪融冰
      if (WorldState.snowDepth > 0) WorldState.snowDepth = clamp(WorldState.snowDepth - 0.50 * stepH, 0, 1);
      if (WorldState.iceThickness > 0) WorldState.iceThickness = clamp(WorldState.iceThickness - 0.55 * stepH, 0, 1);
    } else if (curW === 'snow') {
      WorldState.snowDepth = clamp(WorldState.snowDepth + 0.42 * stepH, 0, 1);
      WorldState.wetness = clamp(WorldState.wetness - 0.25 * stepH, 0, 1);
      if (WorldState.snowDepth > 0.30) {
        WorldState.iceThickness = clamp(WorldState.iceThickness + (isNight ? 0.48 : 0.32) * stepH, 0, 1);
      }
    } else if (curW === 'snowAfter') {
      // 雪后初霁：低温慢融，方便长久欣赏；大幅加速时间仍能看到融雪返潮过程
      const meltR = isDay ? 0.035 : 0.0;
      if (meltR > 0 && WorldState.snowDepth > 0) {
        WorldState.snowDepth = clamp(WorldState.snowDepth - meltR * stepH, 0, 1);
        WorldState.wetness = clamp(WorldState.wetness + meltR * 0.55 * stepH, 0, 0.45);
      }
      if (WorldState.snowDepth < 0.35) {
        WorldState.iceThickness = clamp(WorldState.iceThickness - 0.25 * stepH, 0, 1);
      }
    } else {
      // 晴朗 / 强风：蒸发积水 + 融化残雪
      const dryR = (curW === 'windy' ? 0.48 : 0.28) * (isDay ? 1.0 : 0.30);
      WorldState.wetness = clamp(WorldState.wetness - Math.max(dryR * stepH, 0.08 * dt), 0, 1);
      WorldState.puddleDepth = clamp(WorldState.puddleDepth - Math.max(dryR * 0.55 * stepH, 0.075 * dt), 0, 1);
      if (WorldState.snowDepth > 0) {
        const meltR = (isDay ? 0.24 : 0.04) * stepH;
        WorldState.snowDepth = clamp(WorldState.snowDepth - meltR, 0, 1);
        WorldState.wetness = clamp(WorldState.wetness + meltR * 0.65, 0, 0.75);
      }
      if (WorldState.snowDepth < 0.35 && WorldState.iceThickness > 0) {
        WorldState.iceThickness = clamp(WorldState.iceThickness - (isDay ? 0.32 : 0.06) * stepH, 0, 1);
      }
    }
    WorldState.ambientTemp = mix(isNight ? 12 : 22, isNight ? -5 : -1, clamp(WorldState.snowDepth * 1.15, 0, 1));

    // 同步全局着色器 uniforms（全场景实时三渲二积雪 & 湿润度）
    if (typeof snowCoverUniform !== 'undefined') snowCoverUniform.value = WorldState.snowDepth;
    if (typeof wetnessUniform !== 'undefined') wetnessUniform.value = WorldState.wetness;

    // === B. 更新 3D 冰柱 / 雪堆 / 冰面 / 冬夜冰晶微光 / 屋檐融雪滴水 ===
    const sD = WorldState.snowDepth;
    const iT = WorldState.iceThickness;
    const icScale = clamp((sD - 0.32) / 0.62, 0, 1);
    for (const ic of icicles) {
      ic.m.visible = icScale > 0.02;
      if (ic.m.visible) {
        ic.m.scale.set(0.5 + 0.5 * icScale, icScale, 0.5 + 0.5 * icScale);
        ic.m.position.y = ic.baseY - ic.len * 0.5 * icScale;
      }
    }
    const drScale = clamp((sD - 0.12) / 0.80, 0, 1);
    for (const dr of snowDrifts) {
      dr.m.visible = drScale > 0.02;
      if (dr.m.visible) dr.m.scale.set(0.7 + 0.3 * drScale, drScale, 0.7 + 0.3 * drScale);
    }
    iceMat.opacity = iT * 0.76;
    iceOrig.visible = iT > 0.04;
    iceEast.visible = iT > 0.04;
    crackMat.opacity = clamp((iT - 0.35) / 0.65, 0, 1) * 0.65;
    crackLines.visible = crackMat.opacity > 0.02;
    glintMat.opacity = (isNight && sD > 0.40) ? (0.45 + 0.35 * Math.sin(t * 2.2)) * sD : 0.0;
    glintPts.visible = glintMat.opacity > 0.02;

    // 白天融雪时屋檐随机滴水落入地面溅起微小水花
    if (sD > 0.18 && (curW === 'clear' || curW === 'snowAfter') && isDay) {
      _meltDripAcc += dt * 1.4;
      if (_meltDripAcc >= 1.0) {
        _meltDripAcc = 0;
        const ic = icicles[Math.floor(Math.random() * icicles.length)];
        VFXSystem.spawnSplash(ic.m.position.x, 0.08, ic.m.position.z, 2);
      }
    }

    // === C. 小动物动态避难寻路（猫咪沿路点奔赴避风处 + 麻雀飞至屋檐/天桥避难 + 冰下慢游鱼 + 白鹭避雨雪） ===
    const needShelter = (curW === 'rain' || curW === 'storm' || curW === 'snow' || WorldState.wetness > 0.42);
    const moveBoost = clamp(1.0 + simH * 18.0, 1.0, 6.0);

    for (const ca of catAIs) {
      const root = ca.ctrl.root;
      if (needShelter) {
        if (ca.state === 'home' || ca.state === 'returning') {
          ca.state = 'alert'; ca.alertT = 0.8;
          ca.ctrl.head.rotation.z = -0.25; // 抬头看天
        } else if (ca.state === 'alert') {
          ca.alertT -= dt * moveBoost;
          if (ca.alertT <= 0) { ca.state = 'seeking'; ca.wpIdx = 0; }
        } else if (ca.state === 'seeking') {
          const tgt = ca.waypointsToShelter[ca.wpIdx];
          const dx = tgt.x - root.position.x, dz = tgt.z - root.position.z;
          const dist = Math.hypot(dx, dz);
          const spd = 2.1 * moveBoost;
          if (dist < 0.14) {
            root.position.copy(tgt);
            ca.wpIdx++;
            if (ca.wpIdx >= ca.waypointsToShelter.length) {
              ca.state = 'sheltered';
              root.rotation.y = ca.shelterYaw;
            }
          } else {
            root.position.x += (dx / dist) * Math.min(dist, spd * dt);
            root.position.z += (dz / dist) * Math.min(dist, spd * dt);
            root.position.y = mix(root.position.y, tgt.y, Math.min(1, dt * 6.0 * moveBoost)) + Math.abs(Math.sin(t * 11)) * 0.025;
            root.rotation.y = Math.atan2(-dz, dx);
          }
        } else if (ca.state === 'sheltered') {
          // 蜷缩微颤避难姿态（被玩家抚摸时让出拱背动画！）
          if (ca.ctrl.petTimer <= 0) ca.ctrl.bodyG.scale.set(0.92, 0.90, 1.06);
        }
      } else {
        // 天气放晴：试探走出避难处（若厚雪则停在干燥门槛边好奇张望！）
        const dest = (sD > 0.40) ? ca.snowEdge : ca.home;
        const destYaw = (sD > 0.40) ? 0.15 : ca.homeYaw;
        if (ca.state === 'sheltered' || ca.state === 'seeking' || ca.state === 'alert') {
          ca.state = 'returning';
        }
        if (ca.state === 'returning') {
          const dx = dest.x - root.position.x, dz = dest.z - root.position.z;
          const dist = Math.hypot(dx, dz);
          const spd = 1.65 * moveBoost;
          if (dist < 0.15) {
            root.position.copy(dest);
            root.rotation.y = destYaw;
            ca.state = 'home';
          } else {
            root.position.x += (dx / dist) * Math.min(dist, spd * dt);
            root.position.z += (dz / dist) * Math.min(dist, spd * dt);
            root.position.y = mix(root.position.y, dest.y, Math.min(1, dt * 5.0 * moveBoost)) + Math.abs(Math.sin(t * 9)) * 0.02;
            root.rotation.y = Math.atan2(-dz, dx);
          }
        }
      }
    }

    // 4 只电线麻雀真实飞往屋檐/天桥下避难，不再直接隐身！
    for (const sp of WildlifeSystem.sparrows) {
      sp.g.visible = true;
      const coldPuff = (sD > 0.25 || curW === 'snow') ? 1.18 : 1.0;
      sp.g.scale.setScalar(mix(sp.g.scale.x, coldPuff, dt * 3.0));
      if (needShelter && sp.state === 'perched') {
        sp.shelterWait -= dt * moveBoost;
        if (sp.shelterWait <= 0) { sp.state = 'seekingShelter'; sp.timer = 0; }
      } else if (sp.state === 'seekingShelter') {
        sp.timer += dt * moveBoost;
        const f = Math.min(1, sp.timer / 1.8);
        sp.g.position.lerp(sp.shelterPos, Math.min(1, dt * 3.5 * moveBoost));
        sp.g.position.y += Math.sin(f * Math.PI) * 0.03;
        const fl = Math.sin(t * 28 + sp.ph) * 0.85;
        sp.wL.rotation.x = fl; sp.wR.rotation.x = -fl;
        if (f >= 1 || sp.g.position.distanceTo(sp.shelterPos) < 0.12) {
          sp.g.position.copy(sp.shelterPos);
          sp.wL.rotation.x = 0; sp.wR.rotation.x = 0;
          sp.state = 'sheltered';
        }
      } else if (sp.state === 'sheltered') {
        sp.g.position.copy(sp.shelterPos);
        if (!needShelter) {
          sp.state = 'returning'; sp.timer = 0;
        }
      } else if (sp.state === 'returning') {
        sp.timer += dt * moveBoost;
        const f = Math.min(1, sp.timer / 1.8);
        sp.g.position.lerp(sp.home, Math.min(1, dt * 3.5 * moveBoost));
        const fl = Math.sin(t * 26 + sp.ph) * 0.85;
        sp.wL.rotation.x = fl; sp.wR.rotation.x = -fl;
        if (f >= 1 || sp.g.position.distanceTo(sp.home) < 0.12) {
          sp.g.position.copy(sp.home);
          sp.wL.rotation.x = 0; sp.wR.rotation.x = 0;
          sp.state = 'perched'; sp.shelterWait = 0.8 + Math.random() * 1.4;
          if (sD > 0.30) VFXSystem.spawnSnowPuff(sp.home.x, sp.home.y, sp.home.z, 5);
        }
      }
    }

    // 冰封水塘下的小鱼潜深慢游
    if (typeof pondFishes !== 'undefined') {
      const targetFishY = iT > 0.35 ? -0.30 : -0.20;
      for (const pf of pondFishes) {
        pf.g.position.y = mix(pf.g.position.y, targetFishY, dt * 2.5);
      }
    }

    // 大雪/暴风雨时白鹭退至断桥桥墩避风
    if ((curW === 'storm' || sD > 0.55) && typeof egretAI !== 'undefined') {
      egretAI.tx = 15.1; egretAI.tz = 5.6;
    }
  });

  return { snowPropsGroup, setWeather: setWeatherV21, catAIs };
})();

// 统一导出全部 12 大高内聚低耦合模块，方便后续直接拆分为独立文件！
window.__hkWorldRuntime = { fpCamera, camera, controls, heldSlot, dynProps, scene: (typeof scene !== 'undefined' ? scene : null), FPController, Physics3D, InteractionSystem, kccConstants: FP_KCC };
window.Hikarizaka = {
  TimeSystem, AudioEngine, VFXSystem, AssetRegistry, Physics3D, InteractionSystem, FPController,
  WorldState, NarrativeCodex, WeatherSystem, WildlifeSystem, AmbientSoundscape, SnowDioramaSystem,
  ZoneAPI: window.HikarizakaZoneAPI,
};




window.Physics3D = Physics3D; window.FPController = FPController; window.InteractionSystem = InteractionSystem; window.fpFlashlight = fpFlashlight; if (typeof scene !== "undefined") window.scene = scene;
