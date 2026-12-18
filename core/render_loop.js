if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === 'function') {
  window.HikarizakaZoneAPI._flushPostCoreHooks();
}
if (typeof window.__syncLateZoneProps === 'function') {
  window.__syncLateZoneProps();
}
batchStatic(staticRoots);

let dirty = true;
let pixelRatio = 1;
function resize() {
  const width=viewport.clientWidth, height=viewport.clientHeight;
  if(!width || !height) return;
  const aspect=width/height;
  const visible=Math.max(30.5, 37.5/aspect);
  camera.left=-visible*aspect*.5;
  camera.right=visible*aspect*.5;
  camera.top=visible*.5;
  camera.bottom=-visible*.5;
  camera.updateProjectionMatrix();
  pixelRatio=Math.min(window.devicePixelRatio||1,1.60,Math.sqrt(3100000/(width*height)));
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width,height,false);
  dirty=true;
}
new ResizeObserver(resize).observe(viewport);
resize();
controls.addEventListener('change',()=>{dirty=true;});
reducedMotion.addEventListener('change',()=>{dirty=true;});

const keyboardVector=new T.Spherical();
window.addEventListener('keydown',event=>{
  if (window.HKRuntime && window.HKRuntime.inputArbiter && !window.HKRuntime.inputArbiter.canHandleOrbitKeys()) return;
  if (!(window.HKRuntime && window.HKRuntime.inputArbiter) && typeof fp !== 'undefined' && fp && fp.active) return;
  const key=event.key;
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0','Home'].includes(key)) return;
  event.preventDefault();
  if(key==='0' || key==='Home') {
    controls.enableDamping=false;
    controls.update();
    controls.reset();
    controls.enableDamping=true;
  }
  else if(key==='+' || key==='=' || key==='-'){
    camera.zoom=clamp(camera.zoom*(key==='-'?.86:1.16),controls.minZoom,controls.maxZoom);
    camera.updateProjectionMatrix();
  } else {
    keyboardVector.setFromVector3(camera.position.clone().sub(controls.target));
    if(key==='ArrowLeft') keyboardVector.theta-=.12;
    if(key==='ArrowRight') keyboardVector.theta+=.12;
    if(key==='ArrowUp') keyboardVector.phi-=.098;
    if(key==='ArrowDown') keyboardVector.phi+=.098;
    keyboardVector.phi=clamp(keyboardVector.phi,controls.minPolarAngle,controls.maxPolarAngle);
    camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(keyboardVector));
  }
  controls.update();
  dirty=true;
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{
  renderer.shadowMap.needsUpdate=true;
  dirty=true;
});
renderer.shadowMap.needsUpdate=true;
const started=performance.now();
let lastRender=-Infinity;
let _envPrevFpX = null;
let _envPrevFpZ = null;
let _envPrevFpT = 0;
let _rafStarted = false;
let _rafScheduled = false;
let _rafLastNow = -1;
function _scheduleFrame() {
  if (_rafScheduled) return false;
  _rafScheduled = true;
  requestAnimationFrame(frame);
  return true;
}
window.HKRenderLoop = {
  start() {
    if (_rafStarted || _rafScheduled) return false;
    _rafStarted = true;
    return _scheduleFrame();
  },
  isRunning() {
    return _rafStarted;
  },
  getFrameCount() {
    return window.__HIKARI_FRAME_ID || 0;
  },
};
function frame(now) {
  // Deduplicate externally queued direct requestAnimationFrame(frame) callbacks (wildlife_engine.js / split.py)
  if (Number.isFinite(now) && now === _rafLastNow) return;
  _rafLastNow = now;
  _rafScheduled = false;
  _rafStarted = true;
  if (window.__HIKARI_WORKBENCH_ACTIVE) {
    const moved = controls.update();
    const pulsed = typeof window.__hikariWorkbenchTick === 'function' ? window.__hikariWorkbenchTick(now) : false;
    if ((dirty || moved || pulsed) && now - lastRender > (moved ? 11 : 28)) {
      viewScale.value = clamp(viewport.clientHeight/230,1.9,6.4)*pixelRatio*Math.sqrt(camera.zoom);
      renderer.render(scene, camera);
      lastRender = now;
      dirty = false;
    }
    _scheduleFrame();
    return;
  }
  const inFP = (typeof fp !== 'undefined' && fp.active);
  const moved = inFP ? true : controls.update();
  const still = reducedMotion.matches && !inFP;
  if((dirty || moved || !still) && now-lastRender>(moved?11:25)) {
    window.__HIKARI_FRAME_ID = (window.__HIKARI_FRAME_ID || 0) + 1;
    const dt = lastRender > 0 ? clamp((now - lastRender) * 0.001, 0.001, 0.05) : 0.016;
    const elapsed = still ? 3.85 : (now-started)/1000;
    clockUniform.value = elapsed;
    const _playerPos = inFP
      ? { x: fp.x, y: fp.y, z: fp.z }
      : ((typeof controls !== 'undefined' && controls && controls.target) ? { x: controls.target.x, y: controls.target.y, z: controls.target.z } : null);
    const _playerVel = { x: 0, y: 0, z: 0 };
    if (inFP) {
      if (_envPrevFpX !== null && dt > 1e-4) {
        _playerVel.x = (fp.x - _envPrevFpX) / dt;
        _playerVel.y = Number(fp.vy) || 0;
        _playerVel.z = (fp.z - _envPrevFpZ) / dt;
      }
      _envPrevFpX = fp.x;
      _envPrevFpZ = fp.z;
      _envPrevFpT = elapsed;
    } else {
      _envPrevFpX = null;
      _envPrevFpZ = null;
    }
    if (window.HKRuntime && window.HKRuntime.uniformBus) {
      const ws = (typeof WorldState !== 'undefined' && WorldState) ? WorldState : null;
      const _sunDirSrc = (typeof globalSunDir !== 'undefined' && globalSunDir && globalSunDir.value)
        ? globalSunDir.value
        : ((typeof sun !== 'undefined' && sun) ? sun.position : { x: 0.55, y: 0.72, z: 0.42 });
      const _sunDirLen = Math.hypot(_sunDirSrc.x || 0, _sunDirSrc.y || 0, _sunDirSrc.z || 0) || 1;
      const _waterLvl = (ws && typeof ws.waterLevel === 'number')
        ? ws.waterLevel
        : ((window.HKProps && window.HKProps.Water && typeof window.HKProps.Water.getWaterLevel === 'function') ? window.HKProps.Water.getWaterLevel() : 0.24);
      const _envSnap = {
        time: elapsed,
        windStrength: (ws && ws.windStrength != null) ? ws.windStrength : 0.15,
        windDir: (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms.uWindDir && globalWeatherUniforms.uWindDir.value)
          ? { x: globalWeatherUniforms.uWindDir.value.x, y: globalWeatherUniforms.uWindDir.value.y }
          : { x: 0.92, y: 0.39 },
        rainLevel: (ws && ws.rainLevel != null) ? ws.rainLevel : 0.0,
        wetness: (ws && ws.wetness != null) ? ws.wetness : ((typeof wetnessUniform !== 'undefined' && wetnessUniform) ? wetnessUniform.value : 0.0),
        snowCover: (ws && ws.snowDepth != null) ? ws.snowDepth : ((typeof snowCoverUniform !== 'undefined' && snowCoverUniform) ? snowCoverUniform.value : 0.0),
        nightK: (typeof globalNightK !== 'undefined' && globalNightK) ? globalNightK.value : 0.0,
        sunsetK: (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? globalSunsetK.value : 0.0,
        sunDir: { x: (_sunDirSrc.x || 0) / _sunDirLen, y: (_sunDirSrc.y || 0) / _sunDirLen, z: (_sunDirSrc.z || 0) / _sunDirLen },
        sunCol: (typeof globalSunCol !== 'undefined' && globalSunCol && globalSunCol.value && typeof globalSunCol.value.getHex === 'function')
          ? globalSunCol.value.getHex()
          : ((typeof sun !== 'undefined' && sun && sun.color && typeof sun.color.getHex === 'function') ? sun.color.getHex() : 0xffe8b6),
        skyRefl: (typeof globalSkyRefl !== 'undefined' && globalSkyRefl && globalSkyRefl.value && typeof globalSkyRefl.value.getHex === 'function')
          ? globalSkyRefl.value.getHex()
          : 0xcde2ec,
        waterLevel: _waterLvl,
        playerPos: _playerPos,
        playerVel: _playerVel,
      };
      if (window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.publishFrame === 'function') {
        window.HKRuntime.envDirector.publishFrame(_envSnap);
      } else {
        window.HKRuntime.uniformBus.publish(_envSnap);
      }
    }
    // [Class 53] 植被穿行物理已与资产工坊 fp_foliage.js 统一：100% 由 GPU 着色器 uPlayerPos/uPlayerVel/uFoliageCfg/uBrushDrop 驱动叶片分拨弯曲，严禁倾斜整株 root.rotation！
    if (window.HKRuntime && window.HKRuntime.lifecycle) {
      window.HKRuntime.lifecycle.tickUpdaters(dt, { elapsed, still, playerPos: _playerPos });
    }
    if (!still && window.HKRuntime && window.HKRuntime.physicsBridge) {
      window.HKRuntime.physicsBridge.stepAll(dt);
    }
    if (window.__westAnim) {
      const wa = window.__westAnim;
      wa.pinwheelBoost = Math.max(0, wa.pinwheelBoost - 0.04);
      if (wa.pinwheel) wa.pinwheel.rotation.z -= (0.025 + wa.pinwheelBoost * 0.015);
      for (const sp of wa.swayProps) {
        if (!sp || !sp.obj || !sp.obj.rotation) continue;
        const axis = sp.axis || 'z';
        const base = Number.isFinite(sp.base) ? sp.base : (Number.isFinite(sp.baseZ) ? sp.baseZ : 0);
        const amp = Number.isFinite(sp.amp) ? sp.amp : 0.08;
        const spd = Number.isFinite(sp.spd) ? sp.spd : 2.2;
        const phase = Number.isFinite(sp.phase) ? sp.phase : 0;
        sp.obj.rotation[axis] = base + Math.sin(elapsed * spd + phase) * amp;
      }
      if (wa.bellGroup) { wa.bellSwing = Math.max(0, wa.bellSwing - 0.012); wa.bellGroup.rotation.x = Math.sin(elapsed * 16) * 0.35 * wa.bellSwing; }
      const isNight = (typeof TimeSystem !== 'undefined') && (TimeSystem.hour >= 18.5 || TimeSystem.hour <= 5.5);
      const isSnow = (typeof WeatherSystem !== 'undefined') && WeatherSystem.current === 'snow';
      const isRain = (typeof WeatherSystem !== 'undefined') && WeatherSystem.current === 'rain';
      for (const gl of wa.ginkgoLeaves) {
        gl.m.visible = !isSnow;
        if (!isSnow) {
          gl.m.position.y -= 0.012 * gl.spd;
          gl.m.position.x = gl.bx + Math.sin(elapsed * 1.4 + gl.phase) * 0.55;
          gl.m.rotation.set(elapsed * gl.spd, elapsed * 0.8 + gl.phase, Math.sin(elapsed + gl.phase));
          if (gl.m.position.y < (window.__westTerrainY ? window.__westTerrainY(gl.m.position.x, gl.m.position.z) : 3.8)) gl.m.position.y = 8.4 + (gl.phase % 1.4);
        }
      }
      for (const ff of wa.fireflies) {
        ff.m.visible = isNight && !isSnow;
        if (ff.m.visible) ff.m.position.set(ff.bx + Math.sin(elapsed * 0.9 + ff.phase) * 0.55, ff.by + Math.sin(elapsed * 1.6 + ff.phase * 1.3) * 0.28, ff.bz + Math.cos(elapsed * 0.8 + ff.phase) * 0.55);
      }
      for (const sf of wa.subFish) {
        sf.g.position.x = sf.bx + Math.sin(elapsed * 0.65 + sf.phase) * 1.4;
        sf.g.position.z = sf.bz + Math.cos(elapsed * 0.45 + sf.phase) * 0.35;
        sf.g.rotation.y = Math.cos(elapsed * 0.65 + sf.phase) >= 0 ? 0 : Math.PI;
      }
      // 望远镜平滑倍镜 FOV 控制
      if (typeof fpCamera !== 'undefined' && !window.__hkBinocularActive) {
        const tgtFov = (window.__scopeZoom && FPController.active) ? 22 : 64;
        if (Math.abs(fpCamera.fov - tgtFov) > 0.2) {
          fpCamera.fov = mix(fpCamera.fov, tgtFov, 0.18);
          fpCamera.updateProjectionMatrix();
        }
      }
      // 洞穴蓝斑小蝾螈呼吸摆尾 & 钻水交互动画
      if (typeof salamander !== 'undefined' && salamander.userData.baseY !== undefined) {
        if (salamander.userData.diveT > 0) {
          salamander.userData.diveT = Math.max(0, salamander.userData.diveT - 0.016);
          const dip = Math.sin(clamp(salamander.userData.diveT / 2.4, 0, 1) * Math.PI);
          salamander.position.y = salamander.userData.baseY - dip * 0.26;
        } else {
          salamander.position.y = salamander.userData.baseY;
        }
        if (typeof salaTail !== 'undefined') salaTail.rotation.y = Math.sin(elapsed * 3.8) * 0.28;
      }
      // 东侧白鹭待机周期性低头啄水动作
      if (typeof egretNeck !== 'undefined' && typeof egretAI !== 'undefined' && egretAI.state === 'idle') {
        const peck = Math.max(0, Math.sin(elapsed * 1.1) - 0.82) * 4.5;
        egretNeck.rotation.z = -peck * 0.65;
      }
      // 野生赤狐多动作 AI（巡游 / 歪头倾听 / 伏身轻跃扑草 / 蜷尾打盹 / 抚摸摇尾 / 雨雪避难）
      if (wa.fox) {
        const fx = wa.fox, shelter = isRain || isSnow, tgt = shelter ? [-14.6, -3.0] : fx.waypoints[fx.wpIdx];
        const dx = tgt[0] - fx.x, dz = tgt[1] - fx.z, dist = Math.hypot(dx, dz);
        let tDrop = 0, tHeadZ = 0, tHeadY = Math.sin(elapsed * 1.2) * 0.22, tTailY = Math.sin(elapsed * 2.4) * 0.22, pounceY = 0;
        if (fx.petTimer > 0) {
          fx.petTimer = Math.max(0, fx.petTimer - 0.016);
          tTailY = Math.sin(elapsed * 14) * 0.58;
          tHeadZ = Math.sin(elapsed * 6) * 0.24;
          for (const lg of fx.legs) lg.rotation.x = mix(lg.rotation.x, 0, 0.2);
        } else if (dist > 0.14) {
          const spd = shelter ? 0.045 : 0.022;
          fx.x += (dx / dist) * spd; fx.z += (dz / dist) * spd; fx.g.rotation.y = Math.atan2(dx, dz);
          for (let li = 0; li < fx.legs.length; li++) fx.legs[li].rotation.x = Math.sin(elapsed * 8.5 + li * Math.PI * 0.5) * 0.42;
          tTailY = Math.sin(elapsed * 3.4) * 0.28;
        } else if (!shelter) {
          fx.timer += 0.016;
          if (fx.wpIdx === 1 && fx.timer < 5.0) {
            tDrop = 0.11; tTailY = 0.85; tHeadY = 0.45;
            for (const lg of fx.legs) lg.rotation.x = mix(lg.rotation.x, 0.95, 0.14);
          } else if (fx.wpIdx === 2 && fx.timer < 2.2) {
            // pounce_play：伏身蓄力后轻跃扑草！
            if (fx.timer < 0.8) { tDrop = 0.06; tTailY = Math.sin(elapsed * 11) * 0.32; tHeadZ = 0.08; }
            else if (fx.timer < 1.5) {
              const u = (fx.timer - 0.8) / 0.7;
              pounceY = Math.sin(u * Math.PI) * 0.18;
              for (const lg of fx.legs) lg.rotation.x = -0.55 * Math.sin(u * Math.PI);
            }
          } else {
            // tilt_listen / sit_tail：歪头倾听
            tHeadZ = Math.sin(elapsed * 1.8) > 0.3 ? 0.28 : -0.18;
            for (const lg of fx.legs) lg.rotation.x = mix(lg.rotation.x, 0, 0.16);
          }
          if (fx.timer > (fx.wpIdx === 1 ? 5.5 : 3.2)) { fx.timer = 0; fx.wpIdx = (fx.wpIdx + 1) % fx.waypoints.length; }
        }
        const gy = window.__westTerrainY ? window.__westTerrainY(fx.x, fx.z) : 3.85;
        fx.g.position.set(fx.x, gy - tDrop + pounceY, fx.z);
        fx.head.rotation.z = mix(fx.head.rotation.z, tHeadZ, 0.15);
        fx.head.rotation.y = mix(fx.head.rotation.y, tHeadY, 0.15);
        fx.tail.rotation.y = mix(fx.tail.rotation.y, tTailY, 0.18);
      }
    }
    viewScale.value = clamp(viewport.clientHeight/230,1.9,6.4)*pixelRatio*Math.sqrt(inFP ? 1.8 : camera.zoom);
    for(const update of animators) update(elapsed);
    const _activeRenderCam = (inFP || window.__hkBinocularActive) ? fpCamera : camera;
    if (window.HKWorldUnifier) window.HKWorldUnifier.tick(dt, _activeRenderCam, inFP);
    renderer.render(scene, _activeRenderCam);
    lastRender = now;
    dirty = false;
  }
  _scheduleFrame();
}

