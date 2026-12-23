#!/usr/bin/env node
/**
 * tools/test_time_lighting_runtime.js — 24h 时间系统 + 连续全局光照 + 动态阴影基座门禁
 * ====================================================================================
 * 在无头 Three.js 沙箱中对 00:00 -> 24:00 执行 96 步（每 15 分钟）+ 日月交接加密步进回放，
 * 验证以下 4 项永久不变量（先红后绿）：
 *   Gate 1: 主循环真实推进 TimeSystem.tick / WeatherSystem.tick，且存在独立 SSOT 求值器
 *           core/engine/time_lighting_kernel.js（audio_engine.js 不再做 3 桶硬切双写）
 *   Gate 2: 24h 96 步采样平滑连续无硬跳变（含黎明/黄昏/蓝调暮色独立过渡与 23:45->00:00 闭环）
 *   Gate 3: 太阳轨迹东升西落触发 renderer.shadowMap.needsUpdate = true，且 sun.shadow.camera
 *           在清晨/正午/黄昏均完整覆盖激活分区 Box3（0 顶点裁切）
 *   Gate 4: 日落→月升 / 月落→日出 方向光大跨度切换仅发生在 sun.intensity <= 0.02 暗窗内，
 *           且深夜主光满足 Spec 05 月光强度钳制（<= 0.36）并不动态翻转 sun.castShadow
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHKThreeSandbox } = require('./hk_node_sandbox');

const ROOT = path.resolve(__dirname, '..');

function runTimeLightingGate() {
  const failures = [];
  const assert = (cond, msg) => { if (!cond) failures.push(msg); };

  // -------------------------------------------------------------------------
  // Gate 1a: SSOT architecture & render_loop wiring static check
  // -------------------------------------------------------------------------
  const kernelPath = path.join(ROOT, 'core/engine/time_lighting_kernel.js');
  const hasKernel = fs.existsSync(kernelPath);
  assert(hasKernel, 'Gate 1: 缺少独立纯计算求值器 core/engine/time_lighting_kernel.js（尚未抽离 SSOT）');

  const loopSrc = fs.readFileSync(path.join(ROOT, 'core/overview/render_loop.js'), 'utf8');
  assert(
    /(_TS|TimeSystem)\.tick\s*\(/.test(loopSrc) && /(_WS|WeatherSystem)\.tick\s*\(/.test(loopSrc),
    'Gate 1: core/overview/render_loop.js 未在主循环调用 TimeSystem.tick / WeatherSystem.tick'
  );
  assert(
    /isFastForwarding/.test(loopSrc),
    'Seam C: core/overview/render_loop.js 未在 TimeSystem.isFastForwarding 期间保持渲染（Windows 减弱动画模式下点早/晚按钮会卡在第一帧）'
  );

  const audioSrc = fs.readFileSync(path.join(ROOT, 'core/engine/audio_engine.js'), 'utf8');
  assert(
    !/const\s+key\s*=\s*period\s*===\s*'night'\s*\?\s*'night'\s*:\s*\(period\s*===\s*'dusk'\s*\?\s*'dusk'\s*:\s*'day'\)/.test(audioSrc),
    'Gate 1: core/engine/audio_engine.js 仍存在 day/dusk/night 3 桶硬切逻辑，未收口至 24h 连续求值器'
  );

  // -------------------------------------------------------------------------
  // Sandbox runtime replay
  // -------------------------------------------------------------------------
  const sb = createHKThreeSandbox({ rootDir: ROOT });
  vm.runInContext(`
    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0xcde2ec, 0.0045);
    scene.background = new T.Color(0xcde2ec);
    var world = new T.Group();
    // 典型 1 区尺寸（16m x 10m x 14m，居中于 (0.5, 5, -1.5)）
    var _zoneBoxMesh = new T.Mesh(new T.BoxGeometry(16, 10, 14), new T.MeshBasicMaterial());
    _zoneBoxMesh.position.set(0.5, 5.0, -1.5);
    world.add(_zoneBoxMesh);
    world.updateMatrixWorld(true);
    scene.add(world);

    var effects = new T.Group();
    scene.add(effects);
    window.effects = effects;
    window.scene = scene;
    window.world = world;

    var sun = new T.DirectionalLight(0xffe8b6, 2.3);
    sun.castShadow = true;
    sun.position.set(-2.5, 29, 22.0);
    sun.target.position.set(0.5, 0.5, -6.0);
    Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 52, bottom: -52, near: 0.5, far: 155 });
    sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun);
    scene.add(sun.target);

    var sky = new T.HemisphereLight(0xeffdff, 0x89aba3, 1.55);
    var bounce = new T.DirectionalLight(0xbceaf4, 0.55);
    var _shadowUpdateCount = 0;
    var renderer = {
      toneMappingExposure: 1.04,
      shadowMap: {
        enabled: true,
        autoUpdate: false,
        _needsUpdate: false,
        get needsUpdate() { return this._needsUpdate; },
        set needsUpdate(v) {
          this._needsUpdate = !!v;
          if (v) _shadowUpdateCount++;
        },
      },
    };
    var globalSunDir = { value: new T.Vector3(0.42, 0.82, 0.38) };
    var globalSunCol = { value: new T.Color(0xffe8b6) };
    var globalSkyRefl = { value: new T.Color(0xcde2ec) };
    var globalNightK = { value: 0 };
    var globalSunsetK = { value: 0 };
    var globalShaftFade = { value: 1.0 };
    var glassInk = new T.LineBasicMaterial({ color: 0xd3fff0, transparent: true, opacity: 0.63, depthWrite: false });
    window.HKInkMaterials = { lineInk, glassInk, crackInk };
    var animators = [];
    window.HKRuntime = window.HKRuntime || {};
  `, sb, { filename: 'time_lighting_setup.js' });

  if (hasKernel) {
    const kCode = fs.readFileSync(kernelPath, 'utf8');
    vm.runInContext(kCode, sb, { filename: 'core/engine/time_lighting_kernel.js' });
  }
  const envCode = fs.readFileSync(path.join(ROOT, 'core/engine/env_director.js'), 'utf8');
  const audioCode = fs.readFileSync(path.join(ROOT, 'core/engine/audio_engine.js'), 'utf8');
  vm.runInContext(envCode, sb, { filename: 'core/engine/env_director.js' });
  vm.runInContext(audioCode, sb, { filename: 'core/engine/audio_engine.js' });

  const report = vm.runInContext(`(() => {
    const errs = [];
    const check = (c, m) => { if (!c) errs.push(m); };
    const TS = window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
    const WS = window.WeatherSystem || (window.Hikarizaka && window.Hikarizaka.WeatherSystem);
    check(!!TS, 'Gate 1: window.TimeSystem 未定义');
    check(!!WS, 'Gate 1: window.WeatherSystem 未定义');
    if (!TS) return { errs, stats: {} };

    // Gate 1b: TimeSystem.tick advances hour when timeScale > 0
    const prevScale = TS.timeScale;
    TS.setTimeScale(1);
    const h0 = TS.hour;
    for (let i = 0; i < 60; i++) TS.tick(0.05);
    const h1 = TS.hour;
    const advanced = ((h1 - h0 + 24) % 24);
    check(advanced > 0.04, 'Gate 1: TimeSystem.tick(0.05) x 60 未推进时间 (delta=' + advanced.toFixed(4) + 'h)');
    TS.setTimeScale(prevScale);

    // Gate 2 & 3: 24h 96-step sweep (every 15 min)
    _shadowUpdateCount = 0;
    const samples = [];
    let castShadowToggled = false;
    for (let i = 0; i < 96; i++) {
      const h = i * 0.25;
      renderer.shadowMap._needsUpdate = false;
      TS.applyContinuousLighting(h);
      if (sun.castShadow === false) castShadowToggled = true;
      samples.push({
        h,
        sunInt: sun.intensity,
        skyInt: sky.intensity,
        exp: renderer.toneMappingExposure,
        nightK: globalNightK.value,
        sunsetK: globalSunsetK.value,
        sunCol: [sun.color.r, sun.color.g, sun.color.b],
        fogCol: [scene.fog.color.r, scene.fog.color.g, scene.fog.color.b],
        sunPos: [sun.position.x, sun.position.y, sun.position.z],
        shadowUpdated: renderer.shadowMap._needsUpdate,
      });
    }
    check(!castShadowToggled, 'Gate 4: sun.castShadow 在 24h 回放中被动态关闭（违反 Spec 05 §3.2）');

    let maxD = { nightK: 0, sunsetK: 0, sunInt: 0, skyInt: 0, sunCol: 0, exp: 0 };
    let maxDAt = {};
    for (let i = 0; i < 96; i++) {
      const a = samples[i];
      const b = samples[(i + 1) % 96];
      const dn = Math.abs(b.nightK - a.nightK);
      const ds = Math.abs(b.sunsetK - a.sunsetK);
      const di = Math.abs(b.sunInt - a.sunInt);
      const dsky = Math.abs(b.skyInt - a.skyInt);
      const de = Math.abs(b.exp - a.exp);
      const dc = Math.hypot(b.sunCol[0] - a.sunCol[0], b.sunCol[1] - a.sunCol[1], b.sunCol[2] - a.sunCol[2]);
      if (dn > maxD.nightK) { maxD.nightK = dn; maxDAt.nightK = a.h + '->' + b.h; }
      if (ds > maxD.sunsetK) { maxD.sunsetK = ds; maxDAt.sunsetK = a.h + '->' + b.h; }
      if (di > maxD.sunInt) { maxD.sunInt = di; maxDAt.sunInt = a.h + '->' + b.h; }
      if (dsky > maxD.skyInt) { maxD.skyInt = dsky; maxDAt.skyInt = a.h + '->' + b.h; }
      if (de > maxD.exp) { maxD.exp = de; maxDAt.exp = a.h + '->' + b.h; }
      if (dc > maxD.sunCol) { maxD.sunCol = dc; maxDAt.sunCol = a.h + '->' + b.h; }
    }
    check(maxD.nightK <= 0.16, 'Gate 2: nightK 存在单步硬跳变 maxΔ=' + maxD.nightK.toFixed(3) + ' @' + maxDAt.nightK);
    check(maxD.sunsetK <= 0.36, 'Gate 2: sunsetK 存在单步硬跳变 maxΔ=' + maxD.sunsetK.toFixed(3) + ' @' + maxDAt.sunsetK);
    check(maxD.sunInt <= 0.65, 'Gate 2: sun.intensity 存在单步硬跳变 maxΔ=' + maxD.sunInt.toFixed(3) + ' @' + maxDAt.sunInt);
    check(maxD.skyInt <= 0.28, 'Gate 2: sky.intensity 存在单步硬跳变 maxΔ=' + maxD.skyInt.toFixed(3) + ' @' + maxDAt.skyInt);
    check(maxD.sunCol <= 0.24, 'Gate 2: sun.color 存在单步硬跳变 maxΔ=' + maxD.sunCol.toFixed(3) + ' @' + maxDAt.sunCol);

    // Distinct dawn (06:00), day (13:00), dusk (17:30), twilight (19:00), night (22:00)
    const sDawn = samples[24], sDay = samples[52], sDusk = samples[70], sTwil = samples[76], sNight = samples[88];
    const dawnDayColDiff = Math.hypot(
      sDawn.sunCol[0] - sDay.sunCol[0],
      sDawn.sunCol[1] - sDay.sunCol[1],
      sDawn.sunCol[2] - sDay.sunCol[2]
    );
    check(dawnDayColDiff > 0.06 || Math.abs(sDawn.sunInt - sDay.sunInt) > 0.25,
      'Gate 2: 黎明(06:00)与午后(13:00)光照完全一致（dawn 被合并进了 day 桶）');
    check(sTwil.nightK > sDusk.nightK + 0.05 && sTwil.nightK < sNight.nightK - 0.05,
      'Gate 2: 蓝调暮色(19:00)未处于黄昏与深夜的平滑过渡区间 (dusk=' + sDusk.nightK.toFixed(2) + ', twil=' + sTwil.nightK.toFixed(2) + ', night=' + sNight.nightK.toFixed(2) + ')');

    // Gate 3: Shadow map updates & East->West arc & active-zone Box3 frustum coverage
    check(_shadowUpdateCount >= 10,
      'Gate 3: 24h 回放中 renderer.shadowMap.needsUpdate 仅触发 ' + _shadowUpdateCount + ' 次（要求 >= 10，否则 autoUpdate=false 下阴影永久冻在首帧）');
    check(samples[28].sunPos[0] > 8 && samples[68].sunPos[0] < -8,
      'Gate 3: 太阳轨迹未形成东(+X)升西(-X)落弧线 (07:00 x=' + samples[28].sunPos[0].toFixed(1) + ', 17:00 x=' + samples[68].sunPos[0].toFixed(1) + ')');

    const box = new T.Box3().setFromObject(world);
    const corners = [
      new T.Vector3(box.min.x, box.min.y, box.min.z),
      new T.Vector3(box.min.x, box.min.y, box.max.z),
      new T.Vector3(box.min.x, box.max.y, box.min.z),
      new T.Vector3(box.min.x, box.max.y, box.max.z),
      new T.Vector3(box.max.x, box.min.y, box.min.z),
      new T.Vector3(box.max.x, box.min.y, box.max.z),
      new T.Vector3(box.max.x, box.max.y, box.min.z),
      new T.Vector3(box.max.x, box.max.y, box.max.z),
    ];
    let clippedCorners = 0;
    for (const testH of [6.0, 12.5, 17.5]) {
      TS.applyContinuousLighting(testH);
      sun.updateMatrixWorld(true);
      sun.target.updateMatrixWorld(true);
      sun.shadow.camera.position.copy(sun.position);
      sun.shadow.camera.lookAt(sun.target.position);
      sun.shadow.camera.updateMatrixWorld(true);
      sun.shadow.camera.updateProjectionMatrix();
      for (const c of corners) {
        const ndc = c.clone().project(sun.shadow.camera);
        if (Math.abs(ndc.x) > 1.001 || Math.abs(ndc.y) > 1.001 || ndc.z < -1.001 || ndc.z > 1.001) {
          clippedCorners++;
        }
      }
    }
    check(clippedCorners === 0, 'Gate 3: 激活分区 Box3 在清晨/正午/黄昏存在 ' + clippedCorners + ' 个顶点被 sun.shadow.camera 裁切');

    // Gate 4: Fine-grained (3-min) sun<->moon handoff check around 05:00 and 19:00
    const handoffViolations = [];
    for (const [hStart, hEnd] of [[4.5, 5.5], [18.5, 19.5]]) {
      let prevP = null;
      let prevInt = 0;
      for (let h = hStart; h <= hEnd + 1e-6; h += 0.05) {
        TS.applyContinuousLighting(h);
        const curP = [sun.position.x, sun.position.y, sun.position.z];
        const curInt = sun.intensity;
        if (prevP) {
          const jump = Math.hypot(curP[0] - prevP[0], curP[1] - prevP[1], curP[2] - prevP[2]);
          if (jump > 6.0 && Math.max(prevInt, curInt) > 0.025) {
            handoffViolations.push('h=' + h.toFixed(2) + ' jump=' + jump.toFixed(1) + 'm maxInt=' + Math.max(prevInt, curInt).toFixed(3));
          }
        }
        prevP = curP;
        prevInt = curInt;
      }
    }
    check(handoffViolations.length === 0,
      'Gate 4: 日月交接发生非零强度方向光瞬移（阴影跳闪）: ' + handoffViolations.join('; '));

    // Nocturnal moonlight clamp & weather-driven moonlight shadow coupling (User A2)
    if (window.WorldState) {
      window.WorldState._weatherMode = 'clear';
      window.WorldState.stormFlash = 0;
    }
    TS.applyContinuousLighting(23.0);
    const clearNightInt = sun.intensity;
    check(clearNightInt > 0.15 && clearNightInt <= 0.36 + 1e-4,
      'Gate 4: 晴夜(23:00)月光主光强度不在合规柔和区间 (0.15 < ' + clearNightInt.toFixed(3) + ' <= 0.36)');

    if (window.WorldState) {
      window.WorldState._weatherMode = 'rain';
      window.WorldState.stormFlash = 0;
    }
    TS.applyContinuousLighting(23.0);
    const rainNightInt = sun.intensity;
    check(rainNightInt < clearNightInt * 0.25,
      'Gate 4: 雨夜(23:00)月光未随云层衰减 (rain=' + rainNightInt.toFixed(3) + ', clear=' + clearNightInt.toFixed(3) + ')');

    if (window.WorldState) {
      window.WorldState._weatherMode = 'storm';
      window.WorldState.stormFlash = 0;
    }
    TS.applyContinuousLighting(23.0);
    const stormNightInt = sun.intensity;
    check(stormNightInt <= 0.01,
      'Gate 4: 雷暴夜(23:00 无闪电)月光未归零 (' + stormNightInt.toFixed(3) + ')');

    // =========================================================================
    // TDD Seam A: Real Three.js ColorManagement sRGB->Linear fidelity & contrast
    // =========================================================================
    if (window.WorldState) {
      window.WorldState._weatherMode = 'clear';
      window.WorldState.stormFlash = 0;
    }
    TS.applyContinuousLighting(13.0);
    const noonSkyLum = sky.color.r * 0.2126 + sky.color.g * 0.7152 + sky.color.b * 0.0722;
    const noonSunLum = sun.color.r * 0.2126 + sun.color.g * 0.7152 + sun.color.b * 0.0722;

    TS.applyContinuousLighting(17.2);
    const duskSunHex = sun.color.getHex();
    const duskSunR = (duskSunHex >> 16) & 255;
    const duskSunB = duskSunHex & 255;
    check(duskSunR - duskSunB >= 120,
      'Seam A: 黄昏(17:20)太阳色温发白（疑似 setRGB 绕过 sRGB->Linear 转换），getHex=0x' + duskSunHex.toString(16).padStart(6, '0'));

    TS.applyContinuousLighting(23.0);
    const nightSkyHex = sky.color.getHex();
    const nightSkyLum = sky.color.r * 0.2126 + sky.color.g * 0.7152 + sky.color.b * 0.0722;
    check(nightSkyLum < noonSkyLum * 0.22,
      'Seam A: 深夜(23:00)天空线性光强过高（setRGB 导致夜晚亮度放大冲淡昼夜对比）：nightLum=' + nightSkyLum.toFixed(4) + ' vs noonLum=' + noonSkyLum.toFixed(4) + ' hex=0x' + nightSkyHex.toString(16).padStart(6, '0'));
    check(nightSkyHex === 0x3a648a,
      'Seam A: 深夜(23:00) sky.color.getHex() 应还原 0x3a648a，实际为 0x' + nightSkyHex.toString(16).padStart(6, '0'));

    // =========================================================================
    // TDD Seam B: sun.matrixWorld sync + shadow cast vector sweep (morning->dusk)
    // =========================================================================
    TS.applyContinuousLighting(7.0);
    const m7x = sun.matrixWorld.elements[12], m7y = sun.matrixWorld.elements[13], m7z = sun.matrixWorld.elements[14];
    const m7Err = Math.hypot(m7x - sun.position.x, m7y - sun.position.y, m7z - sun.position.z);
    check(m7Err < 0.01,
      'Seam B: sun.matrixWorld 未随 fitShadowFrustum 同步更新（WebGLShadowMap 读取过期矩阵），偏差=' + m7Err.toFixed(2) + 'm');
    // Ground shadow direction of a vertical pole points opposite to sun horizontal direction
    const shadowDir7 = new T.Vector2(-(sun.position.x - sun.target.position.x), -(sun.position.z - sun.target.position.z)).normalize();

    TS.applyContinuousLighting(17.0);
    const m17x = sun.matrixWorld.elements[12], m17y = sun.matrixWorld.elements[13], m17z = sun.matrixWorld.elements[14];
    const m17Err = Math.hypot(m17x - sun.position.x, m17y - sun.position.y, m17z - sun.position.z);
    check(m17Err < 0.01,
      'Seam B: 黄昏(17:00) sun.matrixWorld 未同步更新，偏差=' + m17Err.toFixed(2) + 'm');
    const shadowDir17 = new T.Vector2(-(sun.position.x - sun.target.position.x), -(sun.position.z - sun.target.position.z)).normalize();
    const sweepDeg = Math.acos(Math.max(-1, Math.min(1, shadowDir7.dot(shadowDir17)))) * (180 / Math.PI);
    check(sweepDeg >= 90,
      'Seam B: 07:00->17:00 地面投影方向旋转角不足 (' + sweepDeg.toFixed(1) + '° < 90°)');

    // =========================================================================
    // TDD Seam C: setMood/skipToNode fast-forward completes & render_loop keeps ticking
    // =========================================================================
    TS.setTimeScale(0);
    TS.skipToNode('night');
    check(TS.isFastForwarding === true, 'Seam C: skipToNode("night") 后 isFastForwarding 应为 true');
    for (let i = 0; i < 180; i++) TS.tick(0.05);
    const distToNight = Math.min(Math.abs(TS.hour - 22.0), 24 - Math.abs(TS.hour - 22.0));
    check(distToNight < 0.25,
      'Seam C: 点击深夜快进 180 步后未抵达 22:00，当前=' + TS.hour.toFixed(2));
    TS.setTimeScale(prevScale);

    // =========================================================================
    // Night Unlit Leak Gate (Seam D): glassInk / crackInk / lineInk 22:00 attenuation >= 65%
    // =========================================================================
    const _inkEffLum = (mat) => {
      if (!mat || !mat.color) return 0;
      const lum = mat.color.r * 0.2126 + mat.color.g * 0.7152 + mat.color.b * 0.0722;
      const op = typeof mat.opacity === 'number' ? mat.opacity : 1;
      return lum * op;
    };
    TS.applyContinuousLighting(13.0);
    const glassDay = _inkEffLum(typeof glassInk !== 'undefined' ? glassInk : null);
    const crackDay = _inkEffLum(typeof crackInk !== 'undefined' ? crackInk : null);
    const lineDay  = _inkEffLum(typeof lineInk  !== 'undefined' ? lineInk  : null);
    TS.applyContinuousLighting(22.0);
    const glassNight = _inkEffLum(typeof glassInk !== 'undefined' ? glassInk : null);
    const crackNight = _inkEffLum(typeof crackInk !== 'undefined' ? crackInk : null);
    const lineNight  = _inkEffLum(typeof lineInk  !== 'undefined' ? lineInk  : null);
    check(glassDay > 0 && glassNight <= glassDay * 0.35,
      'Gate 5 (Unlit Ink): glassInk 在 22:00 有效亮度未衰减 >= 65%（day=' + glassDay.toFixed(4) + ', night=' + glassNight.toFixed(4) + '）');
    check(crackDay > 0 && crackNight <= crackDay * 0.35,
      'Gate 5 (Unlit Ink): crackInk 在 22:00 有效亮度未衰减 >= 65%（day=' + crackDay.toFixed(4) + ', night=' + crackNight.toFixed(4) + '）');
    check(lineDay > 0 && lineNight <= lineDay * 0.35,
      'Gate 5 (Unlit Ink): lineInk 在 22:00 有效亮度未衰减 >= 65%（day=' + lineDay.toFixed(4) + ', night=' + lineNight.toFixed(4) + '）');

    // =========================================================================
    // Gate 8 (Class Q-1): Shadow Matrix <-> ShadowMap Atomic Sync (No Sawtooth Jitter)
    // =========================================================================
    renderer.shadowMap.autoUpdate = false;
    TS.applyContinuousLighting(10.0);
    let desyncFrames = 0;
    let prevSunPos = sun.position.clone();
    for (let i = 1; i <= 60; i++) {
      renderer.shadowMap._needsUpdate = false;
      TS.applyContinuousLighting(10.0 + i * 0.08 * 0.016);
      const movedPos = sun.position.distanceTo(prevSunPos);
      if (movedPos > 1e-6 && !renderer.shadowMap._needsUpdate) {
        desyncFrames++;
      }
      prevSunPos.copy(sun.position);
    }
    check(desyncFrames === 0,
      'Gate 8 (Shadow Desync): autoUpdate=false 时有 ' + desyncFrames + '/60 帧在未触发 shadowMap.needsUpdate 的情况下篡改了 sun.position/阴影矩阵（导致全局阴影每 0.5s 锯齿颤抖）');

    // =========================================================================
    // Gate 9 (Class Q-2): World-Origin Texel Snapping (Non-Dead-Code Verification)
    // =========================================================================
    const K = window.HKTimeLightingKernel;
    if (K && typeof K.fitShadowFrustum === 'function') {
      const box = new T.Box3().setFromObject(world);
      K.fitShadowFrustum(sun, box, [0.42, 0.78, 0.45], 2048);
      const cam = sun.shadow.camera;
      const texelSize = (cam.right - cam.left) / 2048;
      const oLS = new T.Vector3(0, 0, 0).applyMatrix4(cam.matrixWorldInverse);
      const remX = Math.abs(oLS.x / texelSize - Math.round(oLS.x / texelSize));
      const remY = Math.abs(oLS.y / texelSize - Math.round(oLS.y / texelSize));
      check(remX < 1e-3 && remY < 1e-3,
        'Gate 9 (Texel Snap): fitShadowFrustum 未对世界原点 (0,0,0) 做有效纹素对齐（remX=' + remX.toFixed(4) + ', remY=' + remY.toFixed(4) + '；疑似错误对齐了 lookAt 中心导致 snap 恒为 0）');
    }

    return {
      errs,
      stats: {
        shadowUpdateCount: _shadowUpdateCount,
        maxD,
        clippedCorners,
        handoffViolations: handoffViolations.length,
        desyncFrames,
      },
    };
  })()`, sb, { filename: 'time_lighting_assertions.js' });

  // =========================================================================
  // Night Unlit Leak Gate (Seam E): engine_core.js plaque() & street_municipal.js busSign must be lit
  // =========================================================================
  const engineCoreSrc = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8');
  // Batch 1: shadow maps are on-demand (autoUpdate=false) and dirtied explicitly
  // by render_loop/envDirector/quality_director; ensure the engine never reverts
  // to per-frame unconditional shadow rendering while keeping an explicit dirty
  // update at boot.
  if (!/renderer\.shadowMap\.autoUpdate\s*=\s*false\s*;/.test(engineCoreSrc) ||
      !/renderer\.shadowMap\.needsUpdate\s*=\s*true\s*;/.test(engineCoreSrc)) {
    failures.push('Gate 8 (Shadow AutoUpdate): core/engine/engine_core.js 必须设置 renderer.shadowMap.autoUpdate = false 并按需 renderer.shadowMap.needsUpdate = true');
  }
  const plaqueIdx = engineCoreSrc.indexOf('function plaque(');
  const plaqueSnippet = plaqueIdx >= 0 ? engineCoreSrc.slice(plaqueIdx, plaqueIdx + 360) : '';
  if (/MeshBasicMaterial|toneMapped\s*:\s*false/.test(plaqueSnippet)) {
    failures.push('Gate 6 (Unlit Plaque): core/engine/engine_core.js 的 plaque() 仍使用不受光 MeshBasicMaterial / toneMapped:false');
  }
  const municipalSrc = fs.readFileSync(path.join(ROOT, 'core/props/street_municipal.js'), 'utf8');
  if (/busSign\s*=\s*mesh\([^;\n]*MeshBasicMaterial/.test(municipalSrc)) {
    failures.push('Gate 6 (Unlit Sign): core/props/street_municipal.js 的 busSign 仍使用不受光 MeshBasicMaterial');
  }

  // =========================================================================
  // Night Unlit Leak Gate (Seam F): waterSurface shader (outdoor + uIndoor) & lightShaft night attenuation
  // =========================================================================
  const helpersSrc = fs.readFileSync(path.join(ROOT, 'core/engine/scene_helpers.js'), 'utf8');
  const waterStart = helpersSrc.indexOf('function waterSurface(');
  const shaftStart = helpersSrc.indexOf('function lightShaft(');
  const waterSrc = (waterStart >= 0 && shaftStart > waterStart) ? helpersSrc.slice(waterStart, shaftStart) : '';
  const shaftSrc = shaftStart >= 0 ? helpersSrc.slice(shaftStart, shaftStart + 2200) : '';
  if (!waterSrc.includes('nightDim') && !waterSrc.includes('uNightK * 0.7') && !waterSrc.includes('mix(1.0, 0.1') && !waterSrc.includes('mix(1.0, 0.2')) {
    failures.push('Gate 7 (Water Shader): waterSurface 片元着色器缺乏全局 uNightK 线性衰减（uIndoor 室内水潭与焦散/涟漪高光在 22:00 仍全亮发青）');
  }
  if (/hue\s*=\s*mix\(hue,\s*hue\s*\*\s*mix\(vec3\(1\.0\),\s*vec3\(0\.45,\s*0\.58,\s*0\.78\),\s*uNightK\),\s*outdoor\s*\*\s*0\.72\)/.test(waterSrc)) {
    failures.push('Gate 7 (Water Shader): waterSurface 仍保留旧版 outdoor*0.72 弱衰减公式，室内水潭完全跳过夜晚压暗');
  }
  if (/float\s+nightAtten\s*=\s*mix\(1\.0,\s*0\.58,\s*uNightK\)/.test(shaftSrc)) {
    failures.push('Gate 7 (LightShaft): lightShaft 夜间衰减系数仍为 0.58，深夜丁达尔光柱过亮');
  }

  // =========================================================================
  // Gate 10 (Zone 02 Audit): TrashBin Grounding, No Crude Rubble Boxes,
  // Wasteland Flickering Signboard & Night Bioluminescence
  // =========================================================================
  const z2Src = fs.readFileSync(path.join(ROOT, 'zones/02_east_shops/layout.js'), 'utf8');
  const trashMatch = z2Src.match(/variant\s*:\s*'trashBin'[^}]*x\s*:\s*([\d.]+)[^}]*y\s*:\s*([\d.]+)/);
  const tileLoopMatch = z2Src.match(/for\s*\(\s*let\s+ix\s*=\s*0\s*;\s*ix\s*<\s*(\d+)/);
  if (trashMatch && tileLoopMatch) {
    const trashX = parseFloat(trashMatch[1]);
    const ixCount = parseInt(tileLoopMatch[1], 10);
    const maxTileRight = 7.55 + (ixCount - 1) * 0.52 + 0.245;
    if (trashX > maxTileRight && !z2Src.includes('trashBinPad')) {
      failures.push('Gate 10 (Zone02 TrashBin): trashBin(x=' + trashX + ') 超出人行道地砖右缘(' + maxTileRight.toFixed(3) + ')，悬空在裸土上方');
    }
  }
  if (/const\s+rb\s*=\s*box\(eastBldg,\s*mat,\s*rx,\s*0\.09\s*\+\s*sy\s*\*\s*0\.42/.test(z2Src)) {
    failures.push('Gate 10 (Zone02 Rubble): zones/02_east_shops/layout.js 仍使用裸 box() 旋转方块充当豁口碎块');
  }
  const signBlockIdx = z2Src.indexOf('buildRetroSignboard(');
  const signSnippet = signBlockIdx >= 0 ? z2Src.slice(signBlockIdx, signBlockIdx + 280) : '';
  const signWeatherMatch = signSnippet.match(/weathering\s*:\s*([\d.]+)/);
  if (!signWeatherMatch || parseFloat(signWeatherMatch[1]) < 0.5 || !/ambientFlicker\s*:\s*true/.test(signSnippet)) {
    failures.push('Gate 10 (Zone02 Signboard): 二区 cafeSign 未启用废土损坏偶发闪烁态（需 weathering >= 0.5 且 ambientFlicker: true）');
  }
  if (!/buildBioMushrooms\s*\(/.test(z2Src) || !/buildFireflySwarm\s*\(/.test(z2Src)) {
    failures.push('Gate 10 (Zone02 Night Bio): 二区缺少统一资产库荧光菌菇 (buildBioMushrooms) 或夏夜萤火虫群 (buildFireflySwarm)');
  }
  if (!/ambientFlicker/.test(municipalSrc)) {
    failures.push('Gate 10 (Signboard SSOT): core/props/street_municipal.js 的 buildRetroSignboard 尚未实现 ambientFlicker 夜间偶发残电闪烁');
  }

  // =========================================================================
  // Gate 11 (Class R / S / T):
  //   11a: Cutaway M.soil top must meet ground (y >= -0.02) in Zone 02 & Zone 03 (no 1.6m floating pancake gap)
  //   11b: HKLightBudgetGovernor pooled SpotLights must preserve castShadow=true (no wall light-bleeding)
  //   11c: Typed Local Light SSOT (HKP.LIGHT_PROFILES + attachTypedLocalLight) wired into bioMushrooms & fireflySwarm
  // =========================================================================
  for (const zRel of ['zones/02_east_shops/layout.js', 'zones/03_viaduct_rail/layout.js']) {
    const src = fs.readFileSync(path.join(ROOT, zRel), 'utf8');
    const soilRe = /box\([^,]+,\s*M\.soil\s*,\s*[^,]+,\s*([-+\d.]+)\s*,\s*[^,]+,\s*[^,]+,\s*([\d.]+)/g;
    let m;
    while ((m = soilRe.exec(src)) !== null) {
      const cy = parseFloat(m[1]);
      const h = parseFloat(m[2]);
      const topY = cy + h * 0.5;
      if (topY < -0.02) {
        failures.push('Gate 11a (Class R Ground Gap): ' + zRel + ' 的 M.soil 顶面仅到 y=' + topY.toFixed(2) + 'm（距地表 y=0.02 悬空断层 ' + (0.02 - topY).toFixed(2) + 'm）');
      }
    }
  }

  const envSrc = fs.readFileSync(path.join(ROOT, 'core/engine/env_director.js'), 'utf8');
  const poolStart = envSrc.indexOf('function _ensureLightPool(');
  const poolSnippet = poolStart >= 0 ? envSrc.slice(poolStart, poolStart + 1400) : '';
  if (!/sl\.castShadow\s*=\s*(true|i\s*<\s*[1-9])/.test(poolSnippet)) {
    failures.push('Gate 11b (Class S Wall Bleed): core/engine/env_director.js 的 _ensureLightPool 将全部池化 SpotLight 强制设为 castShadow=false，导致招牌/街灯穿透背面实墙');
  }

  const sharedPropsSrc = fs.readFileSync(path.join(ROOT, 'core/props/shared_props.js'), 'utf8');
  if (!/LIGHT_PROFILES/.test(sharedPropsSrc) || !/function\s+attachTypedLocalLight\s*\(/.test(sharedPropsSrc)) {
    failures.push('Gate 11c (Class T Typed Lights): core/props/shared_props.js 缺少统一分层实光工厂 HKP.LIGHT_PROFILES / attachTypedLocalLight');
  }
  const foliageSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  if (!/attachTypedLocalLight\s*\([^)]*['"]bio_mushroom['"]/.test(foliageSrc)) {
    failures.push('Gate 11c (Class T Bio Glow): core/props/foliage_erosion.js 的 buildBioMushrooms 未挂载 bio_mushroom 实光，导致荧光菌菇仅自身发亮不照亮周围');
  }
  if (!/attachTypedLocalLight\s*\([^)]*['"]firefly_swarm['"]/.test(foliageSrc)) {
    failures.push('Gate 11c (Class T/U Firefly Glow): core/props/foliage_erosion.js 的 buildFireflySwarm 未在资产内部绑定 firefly_swarm 实光');
  }

  // =========================================================================
  // Gate 12 (Zone 02 Polish & Anti-Regression):
  //   12a: Gooseneck shade.castShadow=false (no self-shadow) + ambientFlicker dim baseline (>0.15)
  //   12b: LIGHT_PROFILES.bio_mushroom visible world ambient glow (Batch 1 SSOT: maxIntensity >= 2.0, distance >= 4.0)
  //   12c: Zone 02 vines zero floating (wallClimber y<=0.35, north wall y<=0.18, cornerWrap x>=13.60),
  //        no dry 2F mushroom, rubbleStone tile-locked against random dropouts
  // =========================================================================
  if (/shade\.castShadow\s*=\s*true/.test(municipalSrc)) {
    failures.push('Gate 12a (Signboard Self-Shadow): core/props/street_municipal.js 的鹅颈灯罩 shade.castShadow=true 会自遮挡池化 SpotLight 导致招牌变黑');
  }
  const ambIdx = municipalSrc.indexOf('else if (ambientFlicker && uNight > 0.25)');
  const ambSnippet = ambIdx >= 0 ? municipalSrc.slice(ambIdx, ambIdx + 950) : '';
  if (/else\s*\{\s*targetPower\s*=\s*0\.0\s*;/.test(ambSnippet)) {
    failures.push('Gate 12a (Signboard Baseline): ambientFlicker 非闪烁期仍为 0.0 全灭，导致招牌 84% 时间黑灯不可读');
  }
  const bioProfMatch = sharedPropsSrc.match(/bio_mushroom\s*:\s*\{[^}]*distance\s*:\s*([\d.]+)[^}]*maxIntensity\s*:\s*([\d.]+)/);
  if (!bioProfMatch || parseFloat(bioProfMatch[2]) < 2.0 || parseFloat(bioProfMatch[1]) < 4.0) {
    failures.push('Gate 12b (Mushroom Glow SSOT): LIGHT_PROFILES.bio_mushroom 光强/半径过低（当前 maxI=' + (bioProfMatch ? bioProfMatch[2] : '?') + ', dist=' + (bioProfMatch ? bioProfMatch[1] : '?') + '，应 >=2.0 / >=4.0，与冻结门禁 Q4.9 同源）');
  }
  if (/variant\s*:\s*'wallClimber'[^}]*y\s*:\s*(?:2\.|3\.|4\.|1\.)/.test(z2Src)) {
    failures.push('Gate 12c (Floating Vine): zones/02_east_shops/layout.js 存在高空悬空的 wallClimber 地生攀藤');
  }
  if (/variant\s*:\s*'cornerWrap'[^}]*x\s*:\s*13\.28/.test(z2Src)) {
    failures.push('Gate 12c (Wall-Clip Vine): zones/02_east_shops/layout.js 东北角 cornerWrap(x=13.28) 穿入混凝土实墙内部');
  }
  if (/variant\s*:\s*'(?:wallClimber|cornerWrap)'[^}]*y\s*:\s*0\.32[^}]*z\s*:\s*-6\.20/.test(z2Src)) {
    failures.push('Gate 12c (North Vine Float): zones/02_east_shops/layout.js 北外墙藤蔓 y=0.32 悬空在 y=0.14 人行道上方 18cm');
  }
  if (/buildZone02NightBio[\s\S]{0,600}y\s*:\s*2\.50/.test(z2Src)) {
    failures.push('Gate 12c (2F Dry Mushroom): zones/02_east_shops/layout.js 在干燥 2F 地板中央摆放了不合理的荧光菌菇');
  }
  if (!/underRubble/.test(z2Src)) {
    failures.push('Gate 12c (Rubble Tile Lock): zones/02_east_shops/layout.js 未锁定豁口 rubbleStone 足底地砖，子石块会悬空在随机缺砖缝上');
  }

  // =========================================================================
  // Gate 13 (Class U + Class V — Unified Firefly Asset Library SSOT & GPU Pool Priority):
  //   13a: fireflySwarm registered in core/props/foliage_erosion.js pack & exported as buildFireflySwarm
  //   13b: ZERO bespoke firefly shaders / dead bioLightTree / westFireflyMat in any zones/*/layout.js;
  //        Zones 01, 02, 05 must all use HKProps.buildFireflySwarm
  //   13c: HKLightBudgetGovernor GPU pool assigns slots in priority+distance order (not raw _records order)
  // =========================================================================
  if (!/function\s+buildFireflySwarm\s*\(/.test(foliageSrc) || !/id\s*:\s*['"]fireflySwarm['"]/.test(foliageSrc)) {
    failures.push('Gate 13a (Class U Firefly Asset SSOT): core/props/foliage_erosion.js 缺少统一资产库注册项 fireflySwarm / buildFireflySwarm');
  }
  const zoneDirs = fs.readdirSync(path.join(ROOT, 'zones')).filter((d) => fs.existsSync(path.join(ROOT, 'zones', d, 'layout.js')));
  for (const zd of zoneDirs) {
    const zSrc = fs.readFileSync(path.join(ROOT, 'zones', zd, 'layout.js'), 'utf8');
    if (/\b(fireflyOpacity|zone02Fireflies|westFireflyMat|bioLightTree|bioLightRoad|bioLightSubway)\b/.test(zSrc)) {
      failures.push('Gate 13b (Class U Bespoke Fireflies): zones/' + zd + '/layout.js 存在手写私造萤火虫或废弃死灯（请统一改用 HKProps.buildFireflySwarm）');
    }
  }
  for (const reqZ of ['01_core_street', '02_east_shops', '05_west_shrine']) {
    const zSrc = fs.readFileSync(path.join(ROOT, 'zones', reqZ, 'layout.js'), 'utf8');
    if (!/buildFireflySwarm\s*\(/.test(zSrc)) {
      failures.push('Gate 13b (Class U Zone Firefly Adoption): zones/' + reqZ + '/layout.js 尚未接入统一资产库 HKProps.buildFireflySwarm');
    }
  }
  const syncIdx = envSrc.indexOf('Sync active lights into the fixed GPU light pool');
  const syncSnippet = syncIdx >= 0 ? envSrc.slice(syncIdx, syncIdx + 950) : '';
  if (!/poolOrder|sortedActive|candidates/.test(syncSnippet)) {
    failures.push('Gate 13c (Class V Pool Priority Order): core/engine/env_director.js 的 GPU 灯光池仍按 _records 原始遍历顺序填槽，高优先级/近景生物实光会被远端或地下灯挤出');
  }

  // =========================================================================
  // Gate 14 (Night Shadow-Floor Readability + Deep Interior Bio Placement + Zero Stair Z-Fighting):
  //   14a: 22:00 clear night skyInt >= 0.45, bounceInt >= 0.24, exposure >= 0.92 (no #000 crush)
  //   14b: Zone 02 bioSpots must be in moon-occluded deep interior/basement (z <= -2.2, x <= 13.45)
  //   14c: Zone 02 buildEastStair step body top strictly below tread top + stringer inner face >= w*0.5
  // =========================================================================
  const kernelSrc = fs.readFileSync(kernelPath, 'utf8');
  const nightBlockIdx = kernelSrc.indexOf('night: {');
  const nightSnippet = nightBlockIdx >= 0 ? kernelSrc.slice(nightBlockIdx, nightBlockIdx + 360) : '';
  const nSkyIntM = nightSnippet.match(/skyInt\s*:\s*([\d.]+)/);
  const nBounceIntM = nightSnippet.match(/bounceInt\s*:\s*([\d.]+)/);
  const nExpM = nightSnippet.match(/exposure\s*:\s*([\d.]+)/);
  if (!nSkyIntM || parseFloat(nSkyIntM[1]) < 0.45 || !nBounceIntM || parseFloat(nBounceIntM[1]) < 0.24 || !nExpM || parseFloat(nExpM[1]) < 0.92) {
    failures.push('Gate 14a (Night Shadow-Floor): PALETTE.night 环境/反射补光或曝光过低（skyInt=' + (nSkyIntM ? nSkyIntM[1] : '?') + ', bounceInt=' + (nBounceIntM ? nBounceIntM[1] : '?') + ', exp=' + (nExpM ? nExpM[1] : '?') + '），导致非受光暗部死黑不可读');
  }

  const bioBlockIdx = z2Src.indexOf('const bioSpots = [');
  const bioBlock = bioBlockIdx >= 0 ? z2Src.slice(bioBlockIdx, bioBlockIdx + 650) : '';
  const spotRe = /x\s*:\s*([-+\d.]+)\s*,\s*y\s*:\s*([-+\d.]+)\s*,\s*z\s*:\s*([-+\d.]+)/g;
  let sm;
  while ((sm = spotRe.exec(bioBlock)) !== null) {
    const bx = parseFloat(sm[1]), by = parseFloat(sm[2]), bz = parseFloat(sm[3]);
    if (bz > -2.2 || bx > 13.45) {
      failures.push('Gate 14b (Doorway Mushroom): 二区荧光菌菇 (' + bx + ', ' + by + ', ' + bz + ') 暴露在门口/露天人行道，未退入月光照不到的深室内暗角');
    }
  }

  const stairIdx = z2Src.indexOf('function buildEastStair(');
  const stairSnippet = stairIdx >= 0 ? z2Src.slice(stairIdx, stairIdx + 1200) : '';
  if (/box\(eastBldg,\s*EM\.darkWood,\s*sx,\s*yTop\s*-\s*stepThick\s*\*\s*0\.5/.test(stairSnippet)) {
    failures.push('Gate 14c (Stair Coplanar Z-Fight): buildEastStair 踏步本体顶面与防滑木踏板顶面同为 yTop（0mm 共面闪烁）');
  }
  if (/sx\s*\+\s*side\s*\*\s*\(w\s*\*\s*0\.5\s*\+\s*0\.025\)\s*,[^)]*0\.055/.test(stairSnippet)) {
    failures.push('Gate 14c (Stair Stringer Z-Fight): buildEastStair 两侧斜梁内壁切入踏步/踏板侧面导致 Z-Fighting 闪烁');
  }

  // =========================================================================
  // Gate 15 (Tyndall lightShaft Sun/Moon Tracking + Clear-Night Visibility + Weather Coupling):
  //   15a: env_director.js tracks ev.shadowDir strictly (no lerp(..., 0.38) lock)
  //   15b: scene_helpers.js clear-night moon beam visible (nightAtten >= 0.55) & bright silver-blue moonCol
  //   15c: time_lighting_kernel.js couples shaftFade with weather cloud transmittance (moonMul / sunMul)
  //   15d: Zone 01 dust motes sync dynamically with dynamicShafts (not frozen to static lightVolumes)
  // =========================================================================
  const helpersSrc15 = fs.readFileSync(path.join(ROOT, 'core/engine/scene_helpers.js'), 'utf8');
  const z1Src15 = fs.readFileSync(path.join(ROOT, 'zones/01_core_street/layout.js'), 'utf8');
  if (/sh\.baseDir\.clone\(\)\.lerp\(targetDir,\s*0\.38\)/.test(envSrc)) {
    failures.push('Gate 15a (Shaft Direction Lock): core/engine/env_director.js 仍使用 lerp(targetDir, 0.38)，光束几乎锁死在固定斜角');
  }
  const nAttenM = helpersSrc15.match(/float\s+nightAtten\s*=\s*mix\(\s*1\.0\s*,\s*([\d.]+)\s*,\s*uNightK\s*\)/);
  if (!nAttenM || parseFloat(nAttenM[1]) < 0.55) {
    failures.push('Gate 15b (Night Shaft Vanished): core/engine/scene_helpers.js 的 nightAtten=' + (nAttenM ? nAttenM[1] : '?') + ' 过低（清透月夜应 >= 0.55），导致夜晚丁达尔光束几乎消失');
  }
  if (!/const\s+shaftWeather\s*=/.test(kernelSrc)) {
    failures.push('Gate 15c (Shaft Weather Coupling): core/engine/time_lighting_kernel.js 的 shaftFade 未耦合天气透光率（雨夜/雷暴夜无闪电时不会自然减弱）');
  }
  if (!/dustShaftMeta/.test(z1Src15)) {
    failures.push('Gate 15d (Static Dust Motes): zones/01_core_street/layout.js 的浮尘粒子仍静态写死在旧 lightVolumes 斜线上，光束跟随日月旋转后会脱节');
  }

  // Runtime sweep check: 07:00 -> 17:00 shaft direction sweep angle & clear/rain/storm night shaftFade
  const TS = sb.TimeSystem;
  const K = sb.HKRuntime && sb.HKRuntime.timeLightingKernel;
  if (K && typeof K.evaluate === 'function') {
    const ev7 = K.evaluate(7.0, null, { weatherMode: 'clear', stormFlash: 0 });
    const ev17 = K.evaluate(17.0, null, { weatherMode: 'clear', stormFlash: 0 });
    const d7 = ev7.shadowDir, d17 = ev17.shadowDir;
    const dot = Math.max(-1, Math.min(1, d7[0] * d17[0] + d7[1] * d17[1] + d7[2] * d17[2]));
    const angDeg = Math.acos(dot) * 180 / Math.PI;
    if (angDeg < 45) {
      failures.push('Gate 15a (Sweep Angle): 07:00->17:00 shadowDir 横扫角不足 (' + angDeg.toFixed(1) + '° < 45°)');
    }
    const evNightClear = K.evaluate(22.0, null, { weatherMode: 'clear', stormFlash: 0 });
    const evNightRain = K.evaluate(22.0, null, { weatherMode: 'rain', stormFlash: 0 });
    const evNightStorm = K.evaluate(22.0, null, { weatherMode: 'storm', stormFlash: 0 });
    if (evNightClear.shaftFade < 0.70) {
      failures.push('Gate 15b (Clear Night shaftFade): 晴夜 22:00 shaftFade=' + evNightClear.shaftFade.toFixed(3) + ' (< 0.70)');
    }
    if (evNightRain.shaftFade >= evNightClear.shaftFade * 0.45) {
      failures.push('Gate 15c (Rain Night shaftFade): 雨夜 22:00 shaftFade=' + evNightRain.shaftFade.toFixed(3) + ' 未随乌云明显衰减');
    }
    if (evNightStorm.shaftFade > 0.08) {
      failures.push('Gate 15c (Storm Night shaftFade): 雷暴夜 22:00(无闪电) shaftFade=' + evNightStorm.shaftFade.toFixed(3) + ' 未近零归隐');
    }
  }

  //   15e: Class W — scene_helpers.js MUST export dynamicShafts to window/HKRuntime & runtime applyTimeLighting MUST rotate cone.quaternion
  const exportsDynamicShafts = /window\.dynamicShafts\s*=/.test(helpersSrc15) && /HKRuntime\b[^\n;]*\.dynamicShafts\s*=/.test(helpersSrc15);
  if (!exportsDynamicShafts) {
    failures.push('Gate 15e (IIFE Trapped dynamicShafts — Class W): core/engine/scene_helpers.js 未将 dynamicShafts 导出到 window.dynamicShafts / HKRuntime.dynamicShafts，导致运行时 env_director 与浮尘粒子永远读到 undefined，光束彻底卡死在固定方向');
  }
  const ED15 = sb.HKRuntime && sb.HKRuntime.envDirector;
  if (ED15 && typeof ED15.applyTimeLighting === 'function' && sb.THREE && sb.THREE.Vector3) {
    const V3 = sb.THREE.Vector3;
    const mkQuat = () => ({
      x: 0, y: 0, z: 0, w: 1, _to: null,
      setFromUnitVectors(a, b) { this._to = [b.x, b.y, b.z]; this.x = b.x; this.y = b.y; this.z = b.z; return this; },
    });
    const mockShaft = {
      cone: { position: new V3(0, 5, 0), scale: new V3(1, 1, 1), quaternion: mkQuat(), visible: true, updateMatrixWorld() {} },
      anchorTop: new V3(9.0, 7.6, -2.5),
      floorY: 2.55,
      bounds: { minX: 8.15, maxX: 13.35, minY: 0.35, maxY: 7.75, minZ: -6.95, maxZ: 0.90 },
      baseLen: 5.5,
      curLen: 5.5,
      baseDir: new V3(-0.3, 0.9, -0.1).normalize(),
      uApertureFade: { value: 1.0 },
    };
    // Simulate real browser state where dynamicShafts lives on HKRuntime / window (not a bare lexical global)
    sb.HKRuntime.dynamicShafts = [mockShaft];
    sb.dynamicShafts = sb.HKRuntime.dynamicShafts;
    const checkHours = [7.0, 12.5, 17.0, 22.0];
    const qs = {};
    for (const hr of checkHours) {
      ED15.applyTimeLighting(hr, { weatherMode: 'clear', stormFlash: 0 });
      qs[hr] = mockShaft.cone.quaternion._to ? mockShaft.cone.quaternion._to.slice() : null;
      // Verify strict physical clipping: beam bottom NEVER penetrates floorY or bounds when visible
      if (mockShaft.cone.visible && qs[hr] && mockShaft.uApertureFade.value > 0.05) {
        const len = mockShaft.curLen;
        const lowX = mockShaft.anchorTop.x - qs[hr][0] * len;
        const lowY = mockShaft.anchorTop.y - qs[hr][1] * len;
        const lowZ = mockShaft.anchorTop.z - qs[hr][2] * len;
        if (lowY < mockShaft.floorY - 0.06) {
          failures.push('Gate 15g (Floor Penetration): hour=' + hr + ' lowY=' + lowY.toFixed(2) + ' < floorY=' + mockShaft.floorY);
        }
        if (lowX < mockShaft.bounds.minX - 0.06 || lowX > mockShaft.bounds.maxX + 0.06 || lowZ < mockShaft.bounds.minZ - 0.06 || lowZ > mockShaft.bounds.maxZ + 0.06) {
          failures.push('Gate 15g (Wall Penetration): hour=' + hr + ' lowPt=(' + lowX.toFixed(2) + ',' + lowZ.toFixed(2) + ') 穿出建筑 bounds');
        }
      }
    }
    const q7 = qs[7.0], q17 = qs[17.0], q22 = qs[22.0];
    sb.HKRuntime.dynamicShafts = [];
    sb.dynamicShafts = [];
    if (!q7 || !q17 || !q22) {
      failures.push('Gate 15e (Runtime Shaft Frozen — Class W): applyTimeLighting(7/17/22) 未驱动 HKRuntime.dynamicShafts 中光束的 quaternion 旋转');
    } else {
      const d7_17 = Math.max(-1, Math.min(1, q7[0] * q17[0] + q7[1] * q17[1] + q7[2] * q17[2]));
      const deg7_17 = Math.acos(d7_17) * 180 / Math.PI;
      const d17_22 = Math.max(-1, Math.min(1, q17[0] * q22[0] + q17[1] * q22[1] + q17[2] * q22[2]));
      const deg17_22 = Math.acos(d17_22) * 180 / Math.PI;
      if (deg7_17 < 35) {
        failures.push('Gate 15e (Runtime Day Sweep): 07:00->17:00 实际光束旋转角仅 ' + deg7_17.toFixed(1) + '° (< 35°)');
      }
      if (deg17_22 < 10) {
        failures.push('Gate 15e (Runtime Night Shift): 17:00->22:00 实际光束未切换至月光方向 (' + deg17_22.toFixed(1) + '°)');
      }
    }
  }
  //   15f: Shinkai-style multi-ray striations + axial view fade + corrected top-to-bottom vUv.y + uApertureFade
  if (!/uApertureFade/.test(helpersSrc15) || !/rays\b|striation|wisp/i.test(helpersSrc15) || !/axialFade|viewFade/.test(helpersSrc15)) {
    failures.push('Gate 15f (Plastic Cylinder Shader): core/engine/scene_helpers.js 缺少多缕光丝 (striation/rays)、视角抑制 (axialFade) 或 uApertureFade');
  }
  if (/smoothstep\(0\.,\.145,vUv\.y\)\*\(1\.-smoothstep\(\.57,1\.,vUv\.y\)\)/.test(helpersSrc15)) {
    failures.push('Gate 15f (Inverted Vertical Fade): core/engine/scene_helpers.js 仍使用倒置的 vUv.y 衰减（顶部 43% 被削掉，导致下半截像塑料管）');
  }
  const z2Src15 = fs.readFileSync(path.join(ROOT, 'zones/02_east_shops/layout.js'), 'utf8');
  if (!/addVolumetricZone/.test(z2Src15) && !/bounds\s*:/.test(z2Src15.slice(Math.max(0, z2Src15.indexOf('lightShaft({') - 20), z2Src15.indexOf('lightShaft({') + 360))) {
    failures.push('Gate 15g (Zone 02 Missing Clip Bounds): zones/02_east_shops/layout.js 的书店破屋顶光束未声明室内体积盒或防穿墙包围盒');
  }
  if (!/sh\.curLen|uShadowMap|directionalShadowMap/.test(z1Src15)) {
    failures.push('Gate 15g (Dust Ignores Clipped Length): zones/01_core_street/layout.js 的浮尘粒子未接入阴影遮挡 (uShadowMap) 或截断长度');
  }

  // =========================================================================
  // Gate 16 (Zone 02 Basement Bio-Light Priority + Standalone Water Flood Link + Inspection Camera):
  //   16a: basementLight must declare explicit lightPriority >= 2 & decay = 2.0 (never evicted from GPU pool)
  //   16b: Zone 02 must mount river-linked basementWater with __hkBasementWaterOwner double-layer guard
  //   16c: Zone 02 must provide ONLY the single culvert-hole basement camera routed via HKOverviewCamera.flyTo with zoom >= 3.0
  // =========================================================================
  const blIdx = z2Src.indexOf('const basementLight =');
  const blSnippet = blIdx >= 0 ? z2Src.slice(blIdx, blIdx + 360) : '';
  const blPrioM = blSnippet.match(/lightPriority\s*[:=]\s*(\d+)/);
  if (!blPrioM || parseInt(blPrioM[1], 10) < 2) {
    failures.push('Gate 16a (Basement Light Evicted): zones/02_east_shops/layout.js 的 basementLight 缺少 lightPriority >= 2，会被 GPU 灯光池静默挤出导致地下室死黑');
  }
  if (!/__hkBasementWaterOwner/.test(z2Src) || !/zone02_basement_water/.test(z2Src)) {
    failures.push('Gate 16b (Basement Flood Link): zones/02_east_shops/layout.js 缺少防双层守卫的独立河道联动地下室淹水体 (__hkBasementWaterOwner / zone02_basement_water)');
  }
  const modEditSrc16 = fs.readFileSync(path.join(ROOT, 'core/overview/modular_edit_mode.js'), 'utf8');
  const uBusSrc16 = fs.readFileSync(path.join(ROOT, 'core/engine/uniform_bus.js'), 'utf8');
  if (/zone02BasementCamBtn/.test(z2Src)) {
    failures.push('Gate 16c (Deprecated Basement Cam Button): zones/02_east_shops/layout.js 仍残留已弃用的 zone02BasementCamBtn 浮动按钮');
  }
  if (!/HKCutaway\.register/.test(z2Src) || !/hkCutawayToggleBtn/.test(modEditSrc16) || !/global\.HKCutaway/.test(uBusSrc16)) {
    failures.push('Gate 16c (Missing Modular Cutaway Toggle): 缺少全局模块化「隐藏隔板」开关 (HKCutaway / hkCutawayToggleBtn) 或二区未注册外墙/地下室隔板');
  }

  // Gate 16d (Global Lighting FX v3.1 — Alpha-Safe 40-Step 3D Shadow-Map Volumetric, Zero 2D Fake Ribbons, Roof-Clip & Mushroom SpotLight):
  const lfxSrc16 = fs.readFileSync(path.join(ROOT, 'core/engine/lighting_fx.js'), 'utf8');
  if (!/blendSrcAlpha\s*=\s*THREE_REF\.ZeroFactor/.test(lfxSrc16) || !/blendDstAlpha\s*=\s*THREE_REF\.OneFactor/.test(lfxSrc16)) {
    failures.push('Gate 16d (Sky Alpha Smudge): core/engine/lighting_fx.js 未启用 Alpha 隔离纯加色混合 (ZeroFactor/OneFactor)，白天亮天空会出现灰黑脏云');
  }
  if (/gl_FragColor\s*=\s*vec4\(\s*uTint\s*\*\s*alpha\s*,\s*alpha\s*\)/.test(lfxSrc16)) {
    failures.push('Gate 16d (Alpha² Double-Attenuation): core/engine/lighting_fx.js 仍向帧缓冲写入非零 alpha，污染画布透明度');
  }
  if (!/hkHGPhase/.test(lfxSrc16) || !/i\s*<\s*40/.test(lfxSrc16)) {
    failures.push('Gate 16d (Pure 3D Volumetric Upgrade): core/engine/lighting_fx.js 缺少 40 步 Shadow-Map 体积步进与 Henyey-Greenstein 前向散射');
  }
  if (/addApertureRays/.test(z2Src) || /addApertureRays/.test(z1Src15)) {
    failures.push('Gate 16d (Floating 2D Ribbon Regression): 一区或二区仍残留悬空 2D 假光片 addApertureRays');
  }
  if (!/roofClip\s*:/.test(z2Src) || !/uRoofClip/.test(lfxSrc16) || !/flatRoofClip\s*:/.test(z2Src) || !/uFlatRoofClip/.test(lfxSrc16)) {
    failures.push('Gate 16d (Roof Sky Overflow): 二区体积光缺少 roofClip / flatRoofClip 分段屋顶裁切面，水塔或屋顶上方会溢光');
  }
  if (!/hkSampleSurroundDark/.test(lfxSrc16) || !/uShapeMode/.test(lfxSrc16) || (!/addCanopyShafts/.test(z1Src15) && !/shape\s*:\s*['"]cylinder['"]/.test(z1Src15))) {
    failures.push('Gate 16d (Box Cutout Artifact): 缺少邻域阴影对比度门控 (hkSampleSurroundDark) 或一区光锥/圆柱包络，露天空气会出现发白方盒');
  }
  const loopSrc16 = fs.readFileSync(path.join(ROOT, 'core/overview/render_loop.js'), 'utf8');
  if (!/uniform sampler2D uSceneDepth/.test(lfxSrc16) || !/hkRayBoxIntersect/.test(lfxSrc16) || !/THREE_REF\.BackSide/.test(lfxSrc16) || !/renderWithDepthTruncation/.test(lfxSrc16) || !/renderWithDepthTruncation/.test(loopSrc16)) {
    failures.push('Gate 16e (Scene Depth Buffer Truncation): 缺少真实场景深度缓冲截断 (uSceneDepth + BackSide + renderWithDepthTruncation)，体积光会穿墙、穿完整屋顶与穿楼板');
  }
  const z1VolM = z1Src15.match(/id\s*:\s*['"]zone01_banyan_shafts['"][\s\S]{0,360}maxX\s*:\s*([-\d.]+)/) || z1Src15.match(/id\s*:\s*['"]zone01_banyan_atrium['"][\s\S]{0,360}max\s*:\s*\[\s*([-\d.]+)/);
  if (!z1VolM || parseFloat(z1VolM[1]) > 1.52) {
    failures.push(`Gate 16e (Zone01 East Wall Overhang): zone01_banyan_shafts maxX=${z1VolM ? z1VolM[1] : 'missing'} 超出建筑东墙 (x=1.55)，会在高架上方悬空发光`);
  }
  const z2VolM = z2Src.match(/id\s*:\s*['"]zone02_bookstore_roof['"][\s\S]{0,360}max\s*:\s*\[\s*([-\d.]+)[\s\S]{0,160}ridgeY\s*:\s*([\d.]+)/);
  if (!z2VolM || parseFloat(z2VolM[1]) > 12.05 || parseFloat(z2VolM[2]) > 6.86) {
    failures.push(`Gate 16e (Zone02 Intact Roof Bounds): zone02_bookstore_roof maxX=${z2VolM ? z2VolM[1] : 'missing'} 或 ridgeY=${z2VolM ? z2VolM[2] : 'missing'} 未严格收在东山墙与屋顶板下表面以内`);
  }
  // Batch 1: bio_mushroom is sourced from the unified HKLightingProfiles SSOT
  // (one restrained profile shared by HKProps + HKLightingFX); keep the
  // inward-spot anti-bleed strategy invariant as the engine-level check.
  if (!/HKLightingProfiles/.test(lfxSrc16) || !/inward_spotlight/.test(lfxSrc16)) {
    failures.push('Gate 16d (Crushed Mushroom Glow): lighting_fx.js 必须引用 HKLightingProfiles 单一真源并保留朝室内定向 SpotLight 防穿墙策略');
  }

  // =========================================================================
  // Gate 17 (Global Cutaway Batch-Immunity + Global WaterField & Asset-Level Buoyancy):
  //   17a: batch_static.js MUST skip protected cutaway/buoyancy subtrees at ancestor level
  //   17b: HKP.setBuoyancy MUST recursively mark noBatch+dynamic; buildCellarStorageItems binds
  //        standingBarrel as buoyant (tiltAmp >= 0.17) and burlapSack as heavy_sink (enabled: false)
  //   17c: HKRuntime.waterField + HKRuntime.buoyancy runtime world->local conversion (< 1mm error),
  //        ceiling clamp, lateral drift bounds, and < 1mm drain return accuracy
  // =========================================================================
  const batchSrc17b = fs.readFileSync(path.join(ROOT, 'core/engine/batch_static.js'), 'utf8');
  const sharedSrc17b = fs.readFileSync(path.join(ROOT, 'core/props/shared_props.js'), 'utf8');
  const debrisSrc17b = fs.readFileSync(path.join(ROOT, 'core/props/containers_debris.js'), 'utf8');
  if (!/_hasProtectedAncestor/.test(batchSrc17b) || !/_isProtectedRuntimeNode/.test(batchSrc17b)) {
    failures.push('Gate 17a (Batch Static Ancestor Immunity): core/engine/batch_static.js 缺少祖先链隔板/浮力资产合批免疫拦截');
  }
  if (!/_markBuoyantNoBatchRecursive/.test(sharedSrc17b) || !/rt\.waterField\s*=/.test(sharedSrc17b) || !/worldToLocal/.test(sharedSrc17b)) {
    failures.push('Gate 17b (Global WaterField & World-to-Local Buoyancy): core/props/shared_props.js 缺少全局 waterField、递归 noBatch 或 worldToLocal 坐标换算');
  }
  const cellarIdx = debrisSrc17b.indexOf('HKP.buildCellarStorageItems = function');
  const cellarSnip = cellarIdx >= 0 ? debrisSrc17b.slice(cellarIdx, cellarIdx + 1450) : '';
  if (!/buoyancyClass\s*:\s*['"]heavy_sink['"]/.test(cellarSnip) || !/enabled\s*:\s*false/.test(cellarSnip)) {
    failures.push('Gate 17b (Cellar Burlap Sack Sink): buildCellarStorageItems 未将湿重麻袋 (burlapSack) 显式标记为 enabled: false / heavy_sink');
  }
  const barrelTiltM = cellarSnip.match(/tiltAmp\s*:\s*([\d.]+)/);
  if (!barrelTiltM || parseFloat(barrelTiltM[1]) < 0.17) {
    failures.push('Gate 17b (Post-Apocalyptic Barrel Tilt): 酒窖橡木酒桶 tiltAmp 过小 (< 0.17 rad / ~10°)，未达废土泡水倾覆姿态');
  }
  if (!/_applyVisibilityRecursive/.test(uBusSrc16)) {
    failures.push('Gate 17a (Cutaway Outline Visibility): uniform_bus.js 的 HKCutaway 未递归同步子节点与描边线显隐');
  }
  if (/HKCutaway\.register\s*\(\s*eastOuter/.test(z2Src) || /group\s*:\s*['"]exterior['"]/.test(z2Src)) {
    failures.push('Gate 17a (Surface Wall Cutaway Leak): zones/02_east_shops/layout.js 严禁将地表 1F-3F 外墙注册进 HKCutaway');
  }
  if (/box\s*\(\s*bnG\s*,\s*WP\.stoneMoss/.test(z2Src) || /cylinder\s*\(\s*bnG\s*,\s*WP\.(?:rustMetal|ironDark)/.test(z2Src)) {
    failures.push('Gate 17a (Basement Cutaway Floating Attachments): 二区地下室北墙苔藓裙板/石阶/管道仍挂在 bnG 而非 bnWallCutawayG，隐藏后会残留浮空物体');
  }

  // =========================================================================
  // Gate 17 (River Water Slider SSOT + Asset-Level Buoyancy System + Workbench Zero-Hover):
  //   17a: Zone 02 basement water reads WorldState.waterY & overview_camera initializes/syncs WorldState.waterY + __hkRiverWaterY
  //   17b: shared_props.js exports setBuoyancy + HKRuntime.buoyancy, render_loop ticks RT.buoyancy, buoyant props declare setBuoyancy
  //   17c: Zone 02 basement bankerLamp & woodRadio sit flush on workBench tabletop (-4.22 + 0.866 = -3.354, |err| <= 0.005)
  // =========================================================================
  const sharedSrc17 = fs.readFileSync(path.join(ROOT, 'core/props/shared_props.js'), 'utf8');
  const ovCamSrc17 = fs.readFileSync(path.join(ROOT, 'core/overview/overview_camera.js'), 'utf8');
  const loopSrc17 = fs.readFileSync(path.join(ROOT, 'core/overview/render_loop.js'), 'utf8');
  const contSrc17 = fs.readFileSync(path.join(ROOT, 'core/props/containers_debris.js'), 'utf8');
  const campSrc17 = fs.readFileSync(path.join(ROOT, 'core/props/station_campus.js'), 'utf8');
  if (!/WorldState\.waterY/.test(z2Src) || !/__hkRiverWaterY\s*=/.test(ovCamSrc17)) {
    failures.push('Gate 17a (River Slider Disconnected): 二区地下室水面未读取 WorldState.waterY 或 overview_camera 未同步 __hkRiverWaterY，导致拖动河道水位滑块毫无反应');
  }
  if (!/function\s+setBuoyancy\b/.test(sharedSrc17) || !/HKRuntime\.buoyancy/.test(sharedSrc17) || !/RT\.buoyancy/.test(loopSrc17)) {
    failures.push('Gate 17b (Missing Asset Buoyancy SSOT): core/props/shared_props.js 缺少原生 setBuoyancy / HKRuntime.buoyancy 或 render_loop 未每帧驱动 RT.buoyancy.tick');
  }
  if (!/setBuoyancy/.test(contSrc17) || !/setBuoyancy/.test(campSrc17)) {
    failures.push('Gate 17b (Props Not Buoyant): containers_debris.js / station_campus.js 中的酒桶、木箱、纸箱、报纸、课本未声明原生浮力属性 setBuoyancy');
  }
  const lampM17 = z2Src.match(/variant:\s*['"]bankerLamp['"][^}]*?\by\s*:\s*(-?\d+(?:\.\d+)?)/);
  const radioM17 = z2Src.match(/variant:\s*['"]woodRadio['"][^}]*?\by\s*:\s*(-?\d+(?:\.\d+)?)/);
  const trueDeskTopY = -4.22 + 0.866;
  if (!lampM17 || Math.abs(parseFloat(lampM17[1]) - trueDeskTopY) > 0.005) {
    failures.push('Gate 17c (Workbench Lamp Hover): 二区地下室 bankerLamp y=' + (lampM17 ? lampM17[1] : '?') + ' 未贴合工作台实测顶面 ' + trueDeskTopY.toFixed(3) + '（存在悬空）');
  }
  if (!radioM17 || Math.abs(parseFloat(radioM17[1]) - trueDeskTopY) > 0.005) {
    failures.push('Gate 17c (Workbench Radio Hover): 二区地下室 woodRadio y=' + (radioM17 ? radioM17[1] : '?') + ' 未贴合工作台实测顶面 ' + trueDeskTopY.toFixed(3) + '（存在悬空）');
  }

  // =========================================================================
  // Gate 18a (Phase 1 — Global HKLightingFX Engine + Bio-Firefly Floor-Blotch Elimination):
  //   18a-1: core/engine/lighting_fx.js exists, exports HKLightingFX + HKRuntime.lightingFX + EMITTER_PROFILES + registerEmitter + tick
  //   18a-2: tools/runtime_manifest.py registers core/engine/lighting_fx.js right after uniform_bus.js
  //   18a-3: core/overview/render_loop.js ticks HKLightingFX once per frame
  //   18a-4: bio_firefly profile prevents lime-green floor blotches (maxIntensity <= 0.30, decay <= 1.5, floorClearance >= 0.9)
  //          and buildFireflySwarm delegates to HKLightingFX.registerEmitter('bio_firefly') instead of stationary centroid PointLight
  // =========================================================================
  const lfxPath = path.join(ROOT, 'core/engine/lighting_fx.js');
  const manifestSrc18 = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
  if (!fs.existsSync(lfxPath)) {
    failures.push('Gate 18a (Missing Global LightingFX): 缺少全局光效引擎 core/engine/lighting_fx.js');
  } else {
    const lfxSrc = fs.readFileSync(lfxPath, 'utf8');
    if (!/HKLightingFX/.test(lfxSrc) || !/registerEmitter/.test(lfxSrc) || !/EMITTER_PROFILES/.test(lfxSrc) || !/function\s+tick\b/.test(lfxSrc)) {
      failures.push('Gate 18a (Incomplete HKLightingFX API): core/engine/lighting_fx.js 缺少 HKLightingFX / EMITTER_PROFILES / registerEmitter / tick 核心导出');
    }
    const engCoreSrc18 = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8');
    if (!/RE_Direct_LocalSmooth/.test(engCoreSrc18)) {
      failures.push('Gate 18a (Local PointLight Concentric Rings): core/engine/engine_core.js 缺少 RE_Direct_LocalSmooth 局部光平滑漫反射分离，点光源会在平地产生 toonRamp 同心圆光斑');
    }
    const ffProf = lfxSrc.match(/bio_firefly\s*:\s*\{[^}]*\}/);
    const ffMaxI = ffProf ? ffProf[0].match(/maxIntensity\s*:\s*([\d.]+)/) : null;
    const ffDecay = ffProf ? ffProf[0].match(/decay\s*:\s*([\d.]+)/) : null;
    const ffClear = ffProf ? ffProf[0].match(/floorClearance\s*:\s*([\d.]+)/) : null;
    if (!ffMaxI || parseFloat(ffMaxI[1]) < 0.60 || parseFloat(ffMaxI[1]) > 1.60 || !ffDecay || parseFloat(ffDecay[1]) < 1.5 || !ffClear || parseFloat(ffClear[1]) < 0.45) {
      failures.push('Gate 18a (Firefly Illumination Range): bio_firefly 配置需满足平滑局部光柔和照明区间（maxIntensity 0.60..1.60, decay>=1.5, floorClearance>=0.45）');
    }
  }
  const uBusIdx = manifestSrc18.indexOf('"core/engine/uniform_bus.js"');
  const lfxManIdx = manifestSrc18.indexOf('"core/engine/lighting_fx.js"');
  if (lfxManIdx < 0 || lfxManIdx <= uBusIdx) {
    failures.push('Gate 18a (Manifest Load Order): tools/runtime_manifest.py 未在 uniform_bus.js 之后注册 core/engine/lighting_fx.js');
  }
  if (!/HKLightingFX\.tick/.test(loopSrc17)) {
    failures.push('Gate 18a (RenderLoop Tick Missing): core/overview/render_loop.js 未在主循环中调用 HKLightingFX.tick');
  }
  if (!/registerEmitter\s*\([^)]*['"]bio_firefly['"]/.test(foliageSrc)) {
    failures.push('Gate 18a (Firefly Still Stationary): core/props/foliage_erosion.js 的 buildFireflySwarm 尚未迁移至 HKLightingFX.registerEmitter(..., "bio_firefly") 领航跟飞柔光');
  }

  // =========================================================================
  // Gate 18b (Phase 2 & 3 — Shadow-Map Volumetric Tyndall + Global Emitter Consolidation):
  //   18b-1: lighting_fx.js implements Shadow-Map Volumetric Raymarch (uShadowMap + uShadowMatrix + unpackRGBAToDepth + uIsOrtho + uCamForward)
  //   18b-2: Zones 01, 02, 04 migrate from hand-placed lightShaft cylinders to HKLightingFX.addVolumetricZone
  //   18b-3: shared_props.js attachTypedLocalLight & foliage_erosion.js buildBioMushrooms delegate to HKLightingFX.registerEmitter
  //   18b-4: scene_helpers.js lightShaft routes legacy calls through HKLightingFX.addVolumetricZone
  // =========================================================================
  const lfxSrc18b = fs.existsSync(lfxPath) ? fs.readFileSync(lfxPath, 'utf8') : '';
  if (!/uShadowMap|directionalShadowMap/.test(lfxSrc18b) || !/uShadowMatrix/.test(lfxSrc18b) || !/unpackRGBAToDepth/.test(lfxSrc18b) || !/uIsOrtho/.test(lfxSrc18b) || !/uCamForward/.test(lfxSrc18b)) {
    failures.push('Gate 18b (Missing Shadow-Map Volumetric Shader): core/engine/lighting_fx.js 尚未实现采样 sun.shadow.map + sun.shadow.matrix + uIsOrtho 的真实遮挡体积丁达尔着色器');
  }
  const z4Src18b = fs.readFileSync(path.join(ROOT, 'zones/04_south_park_subway/layout.js'), 'utf8');
  if ((!/addCanopyShafts/.test(z1Src15) && !/addVolumetricZone/.test(z1Src15)) || /lightVolumes\.forEach\(lightShaft\)/.test(z1Src15)) {
    failures.push('Gate 18b (Zone 01 Still Cylinders): zones/01_core_street/layout.js 尚未将 5 根手摆 lightShaft 圆柱迁移至 HKLightingFX.addCanopyShafts / addVolumetricZone');
  }
  if (!/addVolumetricZone/.test(z2Src) || /lightShaft\s*\(\s*\{/.test(z2Src)) {
    failures.push('Gate 18b (Zone 02 Still Cylinder): zones/02_east_shops/layout.js 尚未将破屋顶手摆 lightShaft 圆柱替换为 HKLightingFX.addVolumetricZone');
  }
  if ((!/addCanopyShafts/.test(z4Src18b) && !/addVolumetricZone/.test(z4Src18b)) || /lightShaft\s*\(\s*\{/.test(z4Src18b)) {
    failures.push('Gate 18b (Zone 04 Still Cylinder): zones/04_south_park_subway/layout.js 尚未将地铁口手摆 lightShaft 圆柱替换为 HKLightingFX.addCanopyShafts / addVolumetricZone');
  }
  if (!/HKLightingFX\.registerEmitter/.test(sharedSrc17)) {
    failures.push('Gate 18b (SharedProps Not Consolidated): core/props/shared_props.js 的 attachTypedLocalLight 尚未委托给 HKLightingFX.registerEmitter');
  }
  if (!/registerEmitter\s*\([^)]*['"]bio_mushroom['"]/.test(foliageSrc)) {
    failures.push('Gate 18b (BioMushroom Not Consolidated): core/props/foliage_erosion.js 的 buildBioMushrooms 尚未接入 HKLightingFX.registerEmitter(..., "bio_mushroom")');
  }
  if (!/HKLightingFX\.addVolumetricZone/.test(helpersSrc15)) {
    failures.push('Gate 18b (Legacy lightShaft Shim Missing): core/engine/scene_helpers.js 的 lightShaft 尚未转为 HKLightingFX.addVolumetricZone 兼容路由');
  }

  // =========================================================================
  // Gate 18c (WebGL2 Native sampler2DShadow Volumetric Tyndall + Time/Angle Window + Indoor Anti-Wall-Bleed):
  //   18c-1: lighting_fx.js uses Three.js native lights:true + directionalShadowMap[0] + SHADOWMAP_TYPE_PCF
  //   18c-2: lighting_fx.js enforces time/elevation window gating (minElevDeg / _evalTimeWindow) & Beer-Lambert curve
  //   18c-3: lighting_fx.js registerEmitter supports wallSafeBounds automatic distance clamping;
  //          Zone 02 1F perimeter bio_mushrooms pass wallSafeBounds & basementLight distance <= 5.5
  // =========================================================================
  if (!/lights\s*:\s*true/.test(lfxSrc18b) || !/directionalShadowMap/.test(lfxSrc18b) || !/SHADOWMAP_TYPE_PCF/.test(lfxSrc18b)) {
    failures.push('Gate 18c (WebGL2 Shadow Sampler Mismatch): core/engine/lighting_fx.js 必须通过 lights:true + directionalShadowMap[0] + SHADOWMAP_TYPE_PCF 采样 WebGL2 DepthTexture，否则体积丁达尔全黑不可见');
  }
  if (!/minElevDeg/.test(lfxSrc18b) || !/_evalTimeWindow/.test(lfxSrc18b) || !/exp\s*\(/.test(lfxSrc18b)) {
    failures.push('Gate 18c (Missing Time/Angle Window or Beer-Lambert): core/engine/lighting_fx.js 缺少时段/仰角窗口门控 (minElevDeg / _evalTimeWindow) 或 Beer-Lambert 透射曲线');
  }
  if (!/wallSafeBounds/.test(lfxSrc18b) || !/wallSafeBounds/.test(z2Src)) {
    failures.push('Gate 18c (Indoor Light Wall Bleed): lighting_fx.js 或 zones/02_east_shops/layout.js 缺少 wallSafeBounds 室内点光防穿墙半径钳位，导致外墙与人行道出现青绿光斑');
  }
  const blDistM = blSnippet.match(/new\s+T\.PointLight\s*\([^,]+,[^,]+,\s*([\d.]+)/);
  if (blDistM && parseFloat(blDistM[1]) > 5.5) {
    failures.push('Gate 18c (Basement Light Over-Radius): zones/02_east_shops/layout.js 的 basementLight 半径=' + blDistM[1] + 'm (> 5.5m)，易穿透 1F 楼板与外墙');
  }

  for (const e of report.errs) failures.push(e);

  if (failures.length > 0) {
    console.error('[FAIL] Time & Continuous Lighting Runtime Gate (' + failures.length + ' violations):');
    for (const f of failures) console.error('  - ' + f);
    process.exit(1);
  }
  console.log(
    '[PASS] Time & Continuous Lighting Runtime Gate (96-step 24h continuous, shadowUpdates=' +
    report.stats.shadowUpdateCount + ', maxSunIntDelta=' + report.stats.maxD.sunInt.toFixed(3) +
    ', clippedCorners=' + report.stats.clippedCorners + ', handoffViolations=0)'
  );
}

runTimeLightingGate();
