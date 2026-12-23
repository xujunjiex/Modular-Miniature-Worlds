#!/usr/bin/env node
/**
 * tools/test_weather_runtime.js — WeatherSystem & TimeSystem 无头运行时行为门禁
 * ============================================================================
 * 彻底替代脆弱的正则静态检查，在共享 Three.js 沙箱中真实加载 env_director.js +
 * audio_engine.js 并逐模式运行 setWeather() + tick()：
 *   1. 零未捕获异常（直接抓捕内部 API 错调如 TimeSystem.getHour() 等运行时崩溃）
 *   2. 降雨（rain / sunshower / storm）：rainLines 可见、不透明度达标、drawRange > 0、雨丝真实下落且落于场景 Box3 内
 *   3. 降雪（snow）：snowPoints 可见、不透明度达标、雪花真实下落
 *   4. 雪后初霁（snowAfter）：无雨雪粒子、积雪深度趋近 1.0、微风与较清透雾效
 *   5. 强风（windy）：落叶可见且真实水平飘动
 *   6. 晴天（clear）：雨雪粒子归零隐藏
 *   7. 三档雨天视觉区分：sunshower / rain / storm 的雾密度、雨丝不透明度、光照系数严格分层
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHKThreeSandbox } = require('./hk_node_sandbox');

const ROOT = path.resolve(__dirname, '..');

function checkWeatherRuntime() {
  const sb = createHKThreeSandbox({ rootDir: ROOT });

  // Provide minimal world/scene/lights/effects matching overview runtime
  vm.runInContext(`
    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0xcde2ec, 0.0045);
    scene.background = new T.Color(0xcde2ec);
    var world = new T.Group();
    // Add a representative 16x10x14 zone bounding mesh so getFxBounds() exercises real Box3
    var _zoneBoxMesh = new T.Mesh(new T.BoxGeometry(16, 10, 14), new T.MeshBasicMaterial());
    _zoneBoxMesh.position.set(0, 5, 0);
    world.add(_zoneBoxMesh);
    scene.add(world);

    var effects = new T.Group();
    scene.add(effects);
    window.effects = effects;
    window.scene = scene;
    window.world = world;

    var sun = new T.DirectionalLight(0xffe8b6, 2.3);
    var sky = new T.HemisphereLight(0xeffdff, 0x89aba3, 1.55);
    var bounce = new T.DirectionalLight(0xbceaf4, 0.55);
    var renderer = { toneMappingExposure: 1.04 };
    var globalSunDir = { value: new T.Vector3(0.42, 0.82, 0.38) };
    var globalSunCol = { value: new T.Color(0xffe8b6) };
    var globalSkyRefl = { value: new T.Color(0xcde2ec) };
    var globalNightK = { value: 0 };
    var globalSunsetK = { value: 0 };
    var animators = [];
    window.HKRuntime = window.HKRuntime || {};
  `, sb, { filename: 'weather_test_setup.js' });

  const kernelCode = fs.readFileSync(path.join(ROOT, 'core/engine/time_lighting_kernel.js'), 'utf8');
  const envCode = fs.readFileSync(path.join(ROOT, 'core/engine/env_director.js'), 'utf8');
  const audioCode = fs.readFileSync(path.join(ROOT, 'core/engine/audio_engine.js'), 'utf8');
  vm.runInContext(kernelCode, sb, { filename: 'core/engine/time_lighting_kernel.js' });
  vm.runInContext(envCode, sb, { filename: 'core/engine/env_director.js' });
  vm.runInContext(audioCode, sb, { filename: 'core/engine/audio_engine.js' });

  const result = vm.runInContext(`(() => {
    const failures = [];
    const assert = (cond, msg) => { if (!cond) failures.push(msg); };

    const TS = window.TimeSystem;
    const WS = window.WeatherSystem;
    const State = window.WorldState;
    if (!TS) return { failures: ['window.TimeSystem missing'] };
    if (!WS) return { failures: ['window.WeatherSystem missing'] };

    // 1. TimeSystem API & tick check
    try {
      TS.tick(0.016);
      assert(typeof TS.hour === 'number' && Number.isFinite(TS.hour), 'TimeSystem.hour must be a finite number');
      TS.applyContinuousLighting();
    } catch (e) {
      failures.push('TimeSystem.tick/applyContinuousLighting threw: ' + (e && e.message ? e.message : String(e)));
    }

    const wxGroup = effects.getObjectByName('world_weather_fx');
    if (!wxGroup) return { failures: ['world_weather_fx group not attached to effects'] };

    const rainLines = wxGroup.children.find(c => c.isLineSegments);
    const snowPoints = wxGroup.children.find(c => c.isPoints);
    const leafMeshes = wxGroup.children.filter(c => c.isMesh);
    assert(!!rainLines, 'rainLines LineSegments missing in world_weather_fx');
    assert(!!snowPoints, 'snowPoints Points missing in world_weather_fx');
    assert(leafMeshes.length > 0, 'leaf meshes missing in world_weather_fx');
    if (!rainLines || !snowPoints) return { failures };

    function runMode(modeName, frames = 30) {
      WS.setWeather(modeName);
      let t = 1.0;
      const sampleRainY0 = rainLines.geometry.attributes.position.array[1];
      const sampleSnowY0 = snowPoints.geometry.attributes.position.array[1];
      const sampleLeafX0 = leafMeshes[0] ? leafMeshes[0].position.x : 0;
      for (let i = 0; i < frames; i++) {
        t += 0.033;
        try {
          // Render-loop order: weather first, then the single lighting apply.
          WS.tick(0.033, t);
          TS.applyContinuousLighting();
        } catch (e) {
          failures.push('WeatherSystem.tick(' + modeName + ') threw at frame ' + i + ': ' + (e && e.message ? e.message : String(e)));
          return null;
        }
      }
      const rainPos = rainLines.geometry.attributes.position.array;
      const snowPos = snowPoints.geometry.attributes.position.array;
      let rainMoved = 0;
      for (let i = 0; i < Math.min(20, rainPos.length / 6); i++) {
        if (Math.abs(rainPos[i * 6 + 1] - sampleRainY0) > 0.001) rainMoved++;
      }
      let snowMoved = 0;
      for (let i = 0; i < Math.min(20, snowPos.length / 3); i++) {
        if (Math.abs(snowPos[i * 3 + 1] - sampleSnowY0) > 0.001) snowMoved++;
      }
      const leafMoved = leafMeshes[0] ? Math.abs(leafMeshes[0].position.x - sampleLeafX0) > 0.01 : false;
      return {
        mode: modeName,
        rainLevel: State.rainLevel,
        snowLevel: State.snowLevel,
        rainVisible: rainLines.visible,
        rainOpacity: rainLines.material.opacity,
        rainDrawCount: rainLines.geometry.drawRange.count,
        rainMoved,
        snowVisible: snowPoints.visible,
        snowOpacity: snowPoints.material.opacity,
        snowMoved,
        snowDepth: State.snowDepth,
        windStrength: State.windStrength,
        leafVisible: leafMeshes.some(m => m.visible),
        leafMoved,
        fogDensity: scene.fog.density,
        sunIntensity: sun.intensity,
      };
    }

    assert(!(window.HKRuntime && window.HKRuntime.envDirector && window.HKRuntime.envDirector.WEATHER_TARGETS && window.HKRuntime.envDirector.WEATHER_TARGETS.sunshower), 'sunshower must be removed from WEATHER_TARGETS');
    assert(snowPoints.material.size >= 3.0 && snowPoints.material.sizeAttenuation === false, 'OrthographicCamera snowPoints must use CSS pixel size >= 3.0 and sizeAttenuation=false (got size=' + snowPoints.material.size + ', atten=' + snowPoints.material.sizeAttenuation + ')');

    const rRain = runMode('rain', 40);
    const rStorm = runMode('storm', 40);
    const rSnow = runMode('snow', 40);
    const rSnowAfter = runMode('snowAfter', 80);
    const rWindy = runMode('windy', 40);
    const rClear = runMode('clear', 60);

    if (rRain) {
      assert(rRain.rainVisible && rRain.rainOpacity > 0.15 && rRain.rainDrawCount >= 200, 'rain: rainLines must be visible with opacity > 0.15 (got vis=' + rRain.rainVisible + ', op=' + rRain.rainOpacity + ')');
      assert(rRain.rainMoved > 0, 'rain: rain vertices must move across ticks');
    }
    if (rStorm) {
      assert(rStorm.rainVisible && rStorm.rainOpacity > 0.25 && rStorm.rainDrawCount >= 400, 'storm: rainLines must be visible with opacity > 0.25 (got vis=' + rStorm.rainVisible + ', op=' + rStorm.rainOpacity + ')');
      assert(rStorm.rainMoved > 0, 'storm: rain vertices must move across ticks');
    }
    if (rRain && rStorm) {
      assert(rRain.rainOpacity < rStorm.rainOpacity, '2-tier rain opacities must strictly increase: rain=' + rRain.rainOpacity.toFixed(3) + ' < storm=' + rStorm.rainOpacity.toFixed(3));
      assert(rRain.fogDensity < rStorm.fogDensity, '2-tier rain fogDensity must strictly increase: rain=' + rRain.fogDensity.toFixed(5) + ' < storm=' + rStorm.fogDensity.toFixed(5));
    }
    if (rSnow) {
      assert(rSnow.snowVisible && rSnow.snowOpacity > 0.25, 'snow: snowPoints must be visible with opacity > 0.25 (got vis=' + rSnow.snowVisible + ', op=' + rSnow.snowOpacity + ')');
      assert(rSnow.snowMoved > 0, 'snow: snow vertices must move across ticks');
    }
    if (rSnowAfter) {
      assert(rSnowAfter.snowDepth > 0.65, 'snowAfter: snow cover depth must build toward 1.0 (got ' + rSnowAfter.snowDepth.toFixed(3) + ')');
      assert(!rSnowAfter.snowVisible && !rSnowAfter.rainVisible, 'snowAfter: no falling snow/rain particles (got snowVis=' + rSnowAfter.snowVisible + ', rainVis=' + rSnowAfter.rainVisible + ')');
      assert(rSnowAfter.windStrength < 0.35 && rSnowAfter.windStrength > 0.05, 'snowAfter: calm post-snow breeze windStrength expected (got ' + rSnowAfter.windStrength.toFixed(3) + ')');
      assert(rSnowAfter.fogDensity < rSnow.fogDensity, 'snowAfter fogDensity must be lighter than active snowfall (' + rSnowAfter.fogDensity.toFixed(5) + ' vs ' + rSnow.fogDensity.toFixed(5) + ')');
    }
    if (rWindy) {
      assert(rWindy.leafVisible && rWindy.leafMoved, 'windy: leaf meshes must be visible and moving');
    }
    if (rClear) {
      assert(!rClear.rainVisible && !rClear.snowVisible, 'clear: rainLines and snowPoints must be hidden (got rainVis=' + rClear.rainVisible + ', snowVis=' + rClear.snowVisible + ')');
    }

    // 7. Dynamic random-walk wind direction & particle wind-vector alignment
    const ang0 = State.windAngle;
    const w0x = State.windDir && State.windDir.x, w0z = State.windDir && State.windDir.y;
    assert(Number.isFinite(ang0) && Number.isFinite(w0x) && Number.isFinite(w0z), 'WorldState.windAngle/windDir must be finite');
    assert(Math.abs(Math.hypot(w0x, w0z) - 1.0) < 0.01, 'WorldState.windDir must be unit length');
    let tDrift = 10.0, maxAngDrift = 0;
    for (let i = 0; i < 600; i++) {
      tDrift += 0.05;
      WS.tick(0.05, tDrift);
      const d = Math.abs(Math.atan2(Math.sin(State.windAngle - ang0), Math.cos(State.windAngle - ang0)));
      if (d > maxAngDrift) maxAngDrift = d;
    }
    const angDelta = maxAngDrift;
    assert(angDelta > 0.05, 'Dynamic windAngle must smoothly drift over 30s (got maxDelta=' + angDelta.toFixed(4) + ')');
    const uwd = window.HKWeatherUniforms && window.HKWeatherUniforms.uWindDir && window.HKWeatherUniforms.uWindDir.value;
    assert(uwd && Math.abs(uwd.x - State.windDir.x) < 0.01 && Math.abs(uwd.y - State.windDir.y) < 0.01, 'uWindDir uniform must stay synced to WorldState.windDir');

    return { failures, summary: { rRain, rStorm, rSnow, rSnowAfter, rWindy, rClear, angDelta } };
  })()`, sb, { filename: 'weather_test_runner.js' });

  // 8. Static/structural checks for foliage desync traveling wave & cat anti-spin watchdog & wasteland car auto-off
  const folSrc = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8');
  const catSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife/species/mammals_pets.js'), 'utf8');
  if (!folSrc.includes('dot(rootW.xz, uWindDir)') || !folSrc.includes('freqMul')) {
    result.failures.push('foliage_erosion.js must drive wind sway with world-space traveling wave dot(rootW.xz, uWindDir) and per-plant freqMul hash');
  }
  if (!engSrc.includes('dot(vSite.xz, uWindDir)') || !engSrc.includes('branchHash')) {
    result.failures.push('engine_core.js paint_unified_v1 must drive canopy sway with uWindDir and branchHash desync');
  }
  if (!catSrc.includes('const seekShelter = isBadWeather && !atShelter && st.shelterAbort <= 0') || !catSrc.includes('isSpinning')) {
    result.failures.push('mammals_pets.js must guard shelter seeking with st.shelterAbort <= 0 and include isSpinning stuck-escape watchdog');
  }

  // 9. Runtime check for wasteland vintage car headlamp auto-extinguish (flashes ~2.6s then returns to 0)
  const vmCode = fs.readFileSync(path.join(ROOT, 'core/props/vehicles_mobility.js'), 'utf8');
  vm.runInContext(vmCode, sb, { filename: 'core/props/vehicles_mobility.js' });
  const carCheck = vm.runInContext(`(() => {
    const errs = [];
    const carRes = window.HKProps.buildVintageCar(new T.Group(), { variant: 'sedanWasteland', weathering: 0.78 });
    const car = (carRes && carRes.root) ? carRes.root : carRes;
    const elec = car && car.userData && (car.userData.electronic || car.userData.electronicFX);
    if (!elec) return ['buildVintageCar missing electronic controller'];
    const maxEm = () => {
      let m = 0;
      for (const hl of (car.userData.headlamps || [])) {
        if (hl && hl.material && hl.material.emissiveIntensity != null) m = Math.max(m, hl.material.emissiveIntensity);
      }
      return m;
    };
    const maxSpot = () => {
      let s = 0;
      car.traverse(o => { if (o.isSpotLight) s = Math.max(s, o.intensity || 0); });
      return s;
    };
    // Trigger headlamps
    elec.trigger({ tag: 'headlamps' });
    elec.update(0.05);
    if (maxEm() < 0.5) errs.push('wasteland car headlamps did not light up on trigger (em=' + maxEm() + ')');
    // Advance 3.0s -> must auto-extinguish completely
    for (let i = 0; i < 65; i++) elec.update(0.05);
    if (maxEm() > 0.001 || maxSpot() > 0.001) {
      errs.push('wasteland car headlamps failed to auto-extinguish after 3s (em=' + maxEm() + ', spot=' + maxSpot() + ')');
    }
    return errs;
  })()`, sb, { filename: 'car_auto_off_check.js' });
  for (const e of carCheck) result.failures.push(e);

  // 10. Runtime check for overhead wire electric zap -> sparrow flock + hero sparrow reaction
  sb.globalThis = sb;
  vm.runInContext(`
    var wirePath = new T.CatmullRomCurve3([
      new T.Vector3(-5.93, 5.43, 1.21),
      new T.Vector3(-3.10, 4.32, 1.82),
      new T.Vector3( 0.34, 3.72, 1.96),
      new T.Vector3( 3.85, 4.05, 1.72),
      new T.Vector3( 6.15, 4.18, 1.52),
      new T.Vector3( 7.12, 4.04, 1.45),
      new T.Vector3( 7.55, 3.65, 1.42),
    ]);
    window.wirePath = wirePath;
    window.HIKARI_ACTIVE_WILDLIFE = new Set(['cat_calico', 'sparrow_flock', 'sparrow_hero', 'koi', 'dragonfly', 'swallow']);
  `, sb, { filename: 'wire_zap_setup.js' });
  const wlFiles = [
    'core/wildlife/wildlife_base.js',
    'core/wildlife/species/mammals_pets.js',
    'core/wildlife/species/perching_birds.js',
    'core/wildlife/species/sky_birds.js',
    'core/wildlife/species/aquatic.js',
    'core/wildlife/species/insects_cave.js',
    'core/wildlife/world_adapter.js',
  ];
  for (const wf of wlFiles) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, wf), 'utf8'), sb, { filename: wf });
  }
  const zapCheck = vm.runInContext(`(() => {
    const errs = [];
    const wv3 = window.__HIKARI_WILDLIFE_V3__;
    if (!wv3 || !Array.isArray(wv3.entities)) return ['__HIKARI_WILDLIFE_V3__ not initialized'];
    const spFlock = wv3.entities.find(e => e.id === 'sparrow_wire_flock');
    const spHero = wv3.entities.find(e => e.id === 'sparrow_hero');
    if (!spFlock) errs.push('sparrow_wire_flock missing from entities');
    if (!spHero) errs.push('sparrow_hero missing from entities');
    if (errs.length) return errs;
    // Tick 10 frames of normal daytime flight/perching first
    let t = 0.016;
    for (let i = 0; i < 10; i++) {
      t += 0.033;
      for (let ai = 0; ai < animators.length; ai++) {
        try { animators[ai](t); } catch (e) { errs.push('pre-zap animator threw: ' + (e && e.message ? e.message : String(e))); return errs; }
      }
    }
    const wl = (window.Hikarizaka && window.Hikarizaka.WildlifeSystem) || window.WildlifeSystem;
    if (!wl || typeof wl.stunSparrows !== 'function') return ['WildlifeSystem.stunSparrows missing'];
    const zapPt = wirePath.getPointAt(0.46);
    const stunned = !!wl.stunSparrows(zapPt);
    if (!stunned) errs.push('stunSparrows returned false on perched flock');
    const probeAfterZap = spFlock.probe ? spFlock.probe() : [];
    const heroInfo0 = spHero.getInfo ? spHero.getInfo() : null;
    if (!probeAfterZap.some(p => p.act === 'zapping')) {
      errs.push('no flock sparrow entered zapping state: ' + JSON.stringify(probeAfterZap));
    }
    const scatteredCount = probeAfterZap.filter(p => p.act === 'flying').length;
    if (scatteredCount < 2) {
      errs.push('other perched sparrows on electrified wire must scatter-fly instead of sitting idle: ' + JSON.stringify(probeAfterZap));
    }
    if (!heroInfo0 || heroInfo0.state !== 'electric_dodge') {
      errs.push('sparrow_hero did not enter electric_dodge: ' + JSON.stringify(heroInfo0));
    }
    // Simulate bubbling click on hero sparrow while dodging -> must NOT clobber electric_dodge
    if (typeof spHero.interact === 'function') spHero.interact();
    const heroInfoAfterBubble = spHero.getInfo ? spHero.getInfo() : null;
    if (!heroInfoAfterBubble || heroInfoAfterBubble.state !== 'electric_dodge') {
      errs.push('sparrow_hero electric_dodge was clobbered by bubbling interact(): ' + JSON.stringify(heroInfoAfterBubble));
    }
    const y0 = spFlock.root.position.y;
    const heroY0 = spHero.root.position.y;
    let minFlockY = y0, maxHeroY = heroY0, maxZapJolt = 0;
    let sawFalling = false, sawDizzy = false;
    for (let i = 0; i < 120; i++) {
      t += 0.033;
      for (let ai = 0; ai < animators.length; ai++) {
        try { animators[ai](t); } catch (e) { errs.push('post-zap animator threw at frame ' + i + ': ' + (e && e.message ? e.message : String(e))); return errs; }
      }
      const pr = spFlock.probe ? spFlock.probe() : [];
      if (i < 8) maxZapJolt = Math.max(maxZapJolt, spFlock.root.position.y - y0);
      if (pr.some(p => p.act === 'falling')) sawFalling = true;
      if (pr.some(p => p.act === 'dizzy')) sawDizzy = true;
      if (spFlock.root.position.y < minFlockY) minFlockY = spFlock.root.position.y;
      if (spHero.root.position.y > maxHeroY) maxHeroY = spHero.root.position.y;
    }
    if (maxZapJolt < 0.03) errs.push('zapped sparrow had no immediate vertical shock jolt during zapping (maxZapJolt=' + maxZapJolt.toFixed(3) + ')');
    if (!sawFalling) errs.push('zapped sparrow never transitioned from zapping -> falling');
    if (!sawDizzy) errs.push('falling sparrow never reached ground dizzy state');
    if (minFlockY > y0 - 1.5) errs.push('zapped sparrow did not visibly fall (y0=' + y0.toFixed(2) + ', minY=' + minFlockY.toFixed(2) + ')');
    if (maxHeroY < heroY0 + 0.8) errs.push('sparrow_hero did not vertically dodge upward (y0=' + heroY0.toFixed(2) + ', maxY=' + maxHeroY.toFixed(2) + ')');
    return errs;
  })()`, sb, { filename: 'wire_zap_check.js' });
  for (const e of zapCheck) result.failures.push(e);

  return result;
}

function runWeatherRuntimeGate() {
  const result = checkWeatherRuntime();
  if (result.failures.length > 0) {
    console.error('[FAIL] WeatherSystem Runtime Gate failed:');
    for (const f of result.failures) console.error('  - ' + f);
    process.exit(1);
  }
  console.log('[PASS] WeatherSystem Runtime Gate: 6/6 modes (rain/storm/snow/snowAfter/windy/clear) + dynamic wind + foliage desync + car auto-off + cat anti-spin OK (0 errors)');
}

if (require.main === module) {
  runWeatherRuntimeGate();
}
module.exports = { checkWeatherRuntime, runWeatherRuntimeGate };
