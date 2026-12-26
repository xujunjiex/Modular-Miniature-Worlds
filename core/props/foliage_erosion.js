// ============================================================================
// core/props/foliage_erosion.js — 【公共资产包】废土生态侵蚀包（默认常驻勾选）
// 包含：wallVinesAndIvy / groundFlora / bioMushrooms
// 完全自包含（不依赖 01_core_street 的私有 leafM/floorLeaves，任意单区独立可用）
// ============================================================================
(function registerFoliageErosionPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;

  let _sharedLeafMat = null;
  function getLeafMat() {
    if (_sharedLeafMat) return _sharedLeafMat;
    const mat = HKP.makeToonMat({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide, unique: true });
    if (typeof toon === 'function') {
      const sample = toon(0xffffff);
      if (sample && sample.onBeforeCompile) {
        mat.onBeforeCompile = sample.onBeforeCompile;
        if (sample.customProgramCacheKey) mat.customProgramCacheKey = sample.customProgramCacheKey;
      }
    }
    _sharedLeafMat = mat;
    return mat;
  }

  function pushLeafQuad(posArr, colArr, origin, tip, width, colorObj, faceDir) {
    const axis = tip.clone().sub(origin);
    const len = axis.length();
    if (len < 1e-4) return;
    axis.divideScalar(len);
    const side = new T.Vector3().crossVectors(axis, faceDir || new T.Vector3(0, 1, 0));
    if (side.lengthSq() < 1e-5) side.crossVectors(axis, new T.Vector3(1, 0, 0));
    side.normalize().multiplyScalar(width * 0.5);
    const mid = origin.clone().lerp(tip, 0.45);
    const left = mid.clone().add(side);
    const right = mid.clone().sub(side);
    const pushV = (v, br) => {
      posArr.push(v.x, v.y, v.z);
      colArr.push(Math.min(1, colorObj.r * br), Math.min(1, colorObj.g * br), Math.min(1, colorObj.b * br));
    };
    pushV(origin, 0.85); pushV(left, 1.0); pushV(tip, 1.12);
    pushV(origin, 0.85); pushV(tip, 1.12); pushV(right, 0.94);
  }

  function buildLeafMesh(posArr, colArr, parent, castShadow = true) {
    if (!posArr.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(posArr, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colArr, 3));
    geo.computeVertexNormals();
    return mesh(geo, getLeafMat(), parent, castShadow, true);
  }

  // 光坂清透日系动画植被色板常量（高明度低黑边，对齐 1 区巨榕/水坑手绘赛璐璐画风）
  const ANIME_FOLIAGE_PALETTE = {
    lush:      [0x589448, 0x6ca852, 0x80ba5c, 0x94ca68, 0xa8d676],
    midAutumn: [0x98ad54, 0xb4a450, 0xc8984c, 0xd0844e, 0xaa7c4e],
    withered:  [0x948054, 0x846c4a, 0xa2744a, 0x766248, 0xb08450],
    blossom:   [0xf26f96, 0xf99ab8, 0xe4527e, 0xffd6e4, 0xf6b0c8],
    outlineStroke: 'rgba(62, 92, 54, 0.24)',
    outlineWidth: 1.9,
    veinStroke: 'rgba(72, 102, 60, 0.28)',
  };

  function pickLeafColor(rn, weathering) {
    // weathering 越高，枯黄/秋叶比例越高（保持日系清透基调）
    const lush = ANIME_FOLIAGE_PALETTE.lush;
    const dry  = ANIME_FOLIAGE_PALETTE.midAutumn;
    const hex = (rn() < weathering * 0.42)
      ? dry[Math.floor(rn() * dry.length)]
      : lush[Math.floor(rn() * lush.length)];
    return new T.Color(hex);
  }

  // --------------------------------------------------------------------------
  // 藤蔓高精轻量化建模 + 手绘叶片图集 + 统一风向行波/自然落叶再生着色器 + 程序化连根泥土基座
  // --------------------------------------------------------------------------
  let _vineLeafAtlasTex = null;
  let _vineLeafMat = null;
  let _vineLeafDepthMat = null;
  let _vineStemDepthMat = null;
  let _vineFlowerMat = null;
  const _vineStemMatCache = new WeakMap();
  const _vineMergedTubeBaseCache = new Map();
  let _fallbackWxUniforms = null;

  function _getWxUniforms() {
    if (window.HKWeatherUniforms) return window.HKWeatherUniforms;
    if (!_fallbackWxUniforms) {
      _fallbackWxUniforms = {
        uWindTime: { value: 0.0 },
        uWindStrength: { value: 0.16 },
        uRainLevel: { value: 0.0 },
        uWetness: { value: 0.0 },
        uWindDir: { value: new T.Vector2(0.92, 0.39) },
        uStudioSnow: typeof globalSnowUniform !== 'undefined' ? globalSnowUniform : { value: 0.0 },
      };
    }
    return _fallbackWxUniforms;
  }

  function _getVineLeafAtlasTex() {
    if (_vineLeafAtlasTex) return _vineLeafAtlasTex;
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    function fillHandPaintedLeaf(ox, oy, drawPathFn, veinsFn, notchHoleFn) {
      ctx.save();
      ctx.translate(ox, oy);

      // 粗壮实心叶柄（宽 24px，直抵格底 y=256，任何距离绝不被 alphaTest 吃掉）
      ctx.beginPath();
      ctx.moveTo(128, 256);
      ctx.lineTo(128, 196);
      ctx.strokeStyle = '#6f8562';
      ctx.lineWidth = 24;
      ctx.lineCap = 'butt';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(128, 256);
      ctx.lineTo(128, 196);
      ctx.strokeStyle = '#9db090';
      ctx.lineWidth = 12;
      ctx.lineCap = 'butt';
      ctx.stroke();

      ctx.beginPath();
      drawPathFn(ctx);
      ctx.closePath();
      const grad = ctx.createLinearGradient(128, 224, 128, 16);
      grad.addColorStop(0.00, '#b6c2b0');
      grad.addColorStop(0.36, '#e2e9dc');
      grad.addColorStop(0.78, '#f5f9ef');
      grad.addColorStop(1.00, '#ffffff');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.save();
      ctx.clip();
      const sideGrad = ctx.createLinearGradient(24, 128, 232, 128);
      sideGrad.addColorStop(0.0, 'rgba(255,255,255,0.16)');
      sideGrad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      sideGrad.addColorStop(1.0, 'rgba(38,54,34,0.17)');
      ctx.fillStyle = sideGrad;
      ctx.fillRect(0, 0, 256, 256);

      ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.veinStroke;
      ctx.lineCap = 'round';
      veinsFn(ctx);
      ctx.restore();

      ctx.beginPath();
      drawPathFn(ctx);
      ctx.closePath();
      ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.outlineStroke;
      ctx.lineWidth = ANIME_FOLIAGE_PALETTE.outlineWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (notchHoleFn) {
        ctx.globalCompositeOperation = 'destination-out';
        notchHoleFn(ctx);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
    }

    // 格 (0,0): 圆润心形常春藤叶
    fillHandPaintedLeaf(0, 0, (c) => {
      c.moveTo(128, 212);
      c.bezierCurveTo(96, 234, 40, 214, 36, 156);
      c.bezierCurveTo(32, 100, 82, 50, 128, 18);
      c.bezierCurveTo(174, 50, 224, 100, 220, 156);
      c.bezierCurveTo(216, 214, 160, 234, 128, 212);
    }, (c) => {
      c.lineWidth = 4.2;
      c.beginPath(); c.moveTo(128, 216); c.quadraticCurveTo(126, 118, 128, 30); c.stroke();
      c.lineWidth = 2.6;
      for (const [y0, x1, y1] of [[184, 62, 152], [148, 56, 112], [112, 72, 76], [76, 94, 52]]) {
        c.beginPath(); c.moveTo(128, y0); c.quadraticCurveTo(100, y0 - 10, x1, y1); c.stroke();
        c.beginPath(); c.moveTo(128, y0); c.quadraticCurveTo(156, y0 - 10, 256 - x1, y1); c.stroke();
      }
    });

    // 格 (1,0): 柔弧三裂爬山虎叶
    fillHandPaintedLeaf(256, 0, (c) => {
      c.moveTo(128, 214);
      c.bezierCurveTo(98, 224, 46, 200, 24, 148);
      c.bezierCurveTo(16, 128, 36, 110, 66, 112);
      c.bezierCurveTo(78, 112, 86, 104, 82, 90);
      c.bezierCurveTo(78, 64, 102, 32, 128, 14);
      c.bezierCurveTo(154, 32, 178, 64, 174, 90);
      c.bezierCurveTo(170, 104, 178, 112, 190, 112);
      c.bezierCurveTo(220, 110, 240, 128, 232, 148);
      c.bezierCurveTo(210, 200, 158, 224, 128, 214);
    }, (c) => {
      c.lineWidth = 4.2;
      c.beginPath(); c.moveTo(128, 216); c.lineTo(128, 28); c.stroke();
      c.lineWidth = 3.2;
      c.beginPath(); c.moveTo(128, 192); c.quadraticCurveTo(84, 170, 42, 142); c.stroke();
      c.beginPath(); c.moveTo(128, 192); c.quadraticCurveTo(172, 170, 214, 142); c.stroke();
      c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(128, 126); c.quadraticCurveTo(106, 104, 94, 74); c.stroke();
      c.beginPath(); c.moveTo(128, 126); c.quadraticCurveTo(150, 104, 162, 74); c.stroke();
    });

    // 格 (0,1): 精致圆润野蔷薇叶
    fillHandPaintedLeaf(0, 256, (c) => {
      c.moveTo(128, 220);
      c.bezierCurveTo(74, 212, 48, 172, 52, 126);
      c.bezierCurveTo(56, 78, 86, 40, 128, 18);
      c.bezierCurveTo(170, 40, 200, 78, 204, 126);
      c.bezierCurveTo(208, 172, 182, 212, 128, 220);
    }, (c) => {
      c.lineWidth = 4.0;
      c.beginPath(); c.moveTo(128, 220); c.quadraticCurveTo(130, 118, 128, 26); c.stroke();
      c.lineWidth = 2.4;
      for (let i = 0; i < 5; i++) {
        const y0 = 190 - i * 32;
        const spread = 56 - Math.abs(i - 2) * 10;
        c.beginPath(); c.moveTo(128, y0); c.quadraticCurveTo(128 - spread * 0.5, y0 - 8, 128 - spread, y0 - 24); c.stroke();
        c.beginPath(); c.moveTo(128, y0); c.quadraticCurveTo(128 + spread * 0.5, y0 - 8, 128 + spread, y0 - 24); c.stroke();
      }
    });

    // 格 (1,1): 自然卷边微缺口老叶/秋叶
    fillHandPaintedLeaf(256, 256, (c) => {
      c.moveTo(128, 212);
      c.bezierCurveTo(94, 232, 42, 208, 38, 150);
      c.bezierCurveTo(36, 96, 86, 50, 130, 20);
      c.bezierCurveTo(176, 54, 220, 102, 214, 156);
      c.bezierCurveTo(208, 210, 162, 230, 128, 212);
    }, (c) => {
      c.lineWidth = 4.0;
      c.beginPath(); c.moveTo(128, 214); c.quadraticCurveTo(124, 118, 130, 32); c.stroke();
      c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(128, 170); c.quadraticCurveTo(92, 154, 58, 134); c.stroke();
      c.beginPath(); c.moveTo(128, 164); c.quadraticCurveTo(164, 148, 196, 130); c.stroke();
      c.beginPath(); c.moveTo(128, 116); c.quadraticCurveTo(98, 100, 76, 80); c.stroke();
      c.beginPath(); c.moveTo(128, 110); c.quadraticCurveTo(156, 96, 176, 76); c.stroke();
      c.fillStyle = 'rgba(110, 74, 42, 0.28)';
      c.beginPath(); c.arc(92, 126, 16, 0, TAU); c.fill();
      c.beginPath(); c.arc(166, 156, 12, 0, TAU); c.fill();
    }, (c) => {
      c.beginPath(); c.arc(194, 102, 16, 0, TAU); c.fill();
    });

    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    _vineLeafAtlasTex = tex;
    return tex;
  }

  // ==========================================================================
  // 统一风向行波 + 真实周期性落叶飘落 & 嫩芽平缓再生着色器（全 GPU 零 CPU 负担）
  //   aSway = vec3(stemBranchW, waveCoord, leafTiltK)
  //   aPivot = vec3(叶柄焊死在藤茎上的精确坐标)
  //   aDrop = vec3(dropThreshold, cyclePeriod, phaseOffset)
  //     - dropThreshold <= 0 表示常驻不脱落叶
  //     - 当 uWindStrength >= dropThreshold 时进入自然生命周期：
  //       [0.00..0.22] 随风脱离、螺旋飘落并渐隐
  //       [0.22..0.58] 枝头空窗休眠（scale = 0）
  //       [0.58..0.82] 嫩芽缓缓舒展再生（smoothstep 0->1，耗时 ~3.5~5 秒，绝不突然弹出！）
  //       [0.82..1.00] 成熟稳态随风摇曳
  // ==========================================================================
  function _injectVineWindShader(mat, includeFragWeather = true, isHingedLeaf = false, enableDrop = false, floatUp = false) {
    const wx = _getWxUniforms();
    // Skip chaining paint_unified_v1 when _injectVineWindShader installs its own applyHKSnowV2Shader,
    // preventing duplicate uSnowCover/uWetness GLSL declarations and double snow/wetness darkening.
    const _isUnified = typeof mat.customProgramCacheKey === 'function' && mat.customProgramCacheKey() === 'paint_unified_v1';
    const prevCompile = (includeFragWeather && _isUnified) ? null : mat.onBeforeCompile;
    const keyTag = `vine_wave_v9_rootrel_${includeFragWeather ? 'F' : 'D'}_${isHingedLeaf ? 'L' : 'S'}_${enableDrop ? 'R' : 'N'}_${floatUp ? 'U' : 'D'}`;

    mat.onBeforeCompile = (shader) => {
      if (prevCompile) prevCompile(shader);
      shader.uniforms.uWindTime = wx.uWindTime;
      shader.uniforms.uWindStrength = wx.uWindStrength;
      shader.uniforms.uRainLevel = wx.uRainLevel;
      shader.uniforms.uWetness = wx.uWetness;
      shader.uniforms.uWindDir = wx.uWindDir || { value: new T.Vector2(0.92, 0.39) };
      shader.uniforms.uSnowCover = wx.uSnowCover || wx.uStudioSnow;
      if (!wx.uPlayerPos) wx.uPlayerPos = { value: new T.Vector4(0, 0, 0, 0) };
      if (!wx.uPlayerVel) wx.uPlayerVel = { value: new T.Vector4(0, 0, 0, 0) };
      if (!wx.uWallPlane) wx.uWallPlane = { value: new T.Vector4(0, 1, -99, 0) };
      if (!wx.uFoliageCfg) wx.uFoliageCfg = { value: new T.Vector4(0.35, 0, 1.0, 1.0) };
      if (!wx.uBrushDrop) wx.uBrushDrop = { value: new T.Vector4(0, 0, -99, 0) };
      if (!wx.uGustImpulse) wx.uGustImpulse = { value: new T.Vector2(0, 0) };
      if (!wx.uTreeImpact) wx.uTreeImpact = { value: new T.Vector4(1, 0, -99, 0) };
      shader.uniforms.uGustImpulse = wx.uGustImpulse;
      shader.uniforms.uTreeImpact = wx.uTreeImpact;
      shader.uniforms.uPlayerPos = wx.uPlayerPos;
      shader.uniforms.uPlayerVel = wx.uPlayerVel;
      shader.uniforms.uWallPlane = wx.uWallPlane;
      shader.uniforms.uFoliageCfg = wx.uFoliageCfg;
      shader.uniforms.uBrushDrop = wx.uBrushDrop;

      if (!shader.vertexShader.includes('float sampleWindWave')) {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
attribute vec3 aSway;
${isHingedLeaf ? 'attribute vec3 aPivot;' : ''}
${enableDrop ? 'attribute vec3 aDrop;\nvarying float vSproutTint;' : ''}
uniform float uWindTime;
uniform float uWindStrength;
uniform float uRainLevel;
uniform float uSnowCover;
uniform vec2 uWindDir;
uniform vec4 uPlayerPos;
uniform vec4 uPlayerVel;
uniform vec4 uWallPlane;
uniform vec4 uFoliageCfg;
uniform vec4 uBrushDrop;
uniform vec2 uGustImpulse;
uniform vec4 uTreeImpact;

vec3 rotAroundAxis(vec3 v, vec3 k, float ang) {
  float c = cos(ang);
  float s = sin(ang);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

vec3 worldDirToLocal(vec3 wd) {
  vec3 c0 = modelMatrix[0].xyz;
  vec3 c1 = modelMatrix[1].xyz;
  vec3 c2 = modelMatrix[2].xyz;
  return vec3(
    dot(wd, c0) / max(1e-5, dot(c0, c0)),
    dot(wd, c1) / max(1e-5, dot(c1, c1)),
    dot(wd, c2) / max(1e-5, dot(c2, c2))
  );
}

vec2 getWallNormal(vec3 wp) {
  if (uWallPlane.w > 1.5) {
    return (wp.x >= uWallPlane.x) ? vec2(0.70710678, 0.70710678) : vec2(-0.70710678, 0.70710678);
  }
  return uWallPlane.xy;
}

float getWallSignedDist(vec3 wp) {
  if (uWallPlane.w > 1.5) {
    vec2 rel = wp.xz - uWallPlane.xy;
    vec2 n = (rel.x >= 0.0) ? vec2(0.70710678, 0.70710678) : vec2(-0.70710678, 0.70710678);
    return dot(rel, n) - uWallPlane.z;
  }
  return dot(wp.xz, uWallPlane.xy) - uWallPlane.z;
}

vec3 calcPlayerBend(vec3 wSample, vec3 rootW, float bW) {
  if (uPlayerPos.w <= 0.01 || uFoliageCfg.x <= 0.001) return vec3(0.0);
  // [Tri-tear fix] Push direction, distance and height band are evaluated from the plant ROOT,
  // never per-vertex: every vertex of a canopy shares one coherent push vector. This kills the
  // opposite-direction vertex pull that tore large foliage triangles apart when straddling it.
  vec2 pDiff = rootW.xz - uPlayerPos.xz;
  float pDist = length(pDiff);
  float rootBand = rootW.y - uPlayerPos.y;
  float vSpan = smoothstep(-2.10, -1.50, rootBand) * (1.0 - smoothstep(1.75, 2.35, rootBand));
  if (pDist >= uPlayerPos.w || vSpan <= 0.001) return vec3(0.0);

  // Singularity-free direction (zero sign-flip ripping when straddling player!)
  float softLen = sqrt(pDist * pDist + 0.20 * 0.20);
  vec2 pushDir = pDiff / softLen;
  float arch = uFoliageCfg.y;
  float maxAng = min(max(uFoliageCfg.x, 0.0), 0.18);
  float localH = wSample.y - rootW.y;
  vec3 disp = vec3(0.0);

  if (arch > 1.5) {
    // Archetype 2: Top-hung pendulum curtain (hangingCurtain) — root-relative height
    float yTop = uFoliageCfg.z;
    float h = clamp(yTop - localH, 0.0, 2.4);
    float u = clamp(h / max(0.4, yTop - 0.15), 0.0, 1.0);
    float k = (1.0 - smoothstep(0.10, max(0.15, uPlayerPos.w), pDist)) * vSpan * smoothstep(0.02, 0.18, u);
    float ang = maxAng * k * pow(u, 1.15);
    disp.xz = pushDir * (h * sin(ang));
    disp.y = h * (1.0 - cos(ang));
  } else if (arch > 0.5) {
    // Archetype 1: Wall-mounted vines (wallClimber / cornerWrap / witheredLattice)
    vec2 wN = getWallNormal(wSample);
    vec2 tang = pushDir;
    float fn = dot(tang, wN);
    if (fn < 0.0) tang -= wN * fn;
    float k = (1.0 - smoothstep(0.10, max(0.15, uPlayerPos.w), pDist)) * vSpan * clamp(bW * 1.4 + 0.25, 0.0, 1.0);
    float slideAmt = min(0.055, k * 0.065);
    float outFlutter = k * (0.012 + 0.008 * sin(uWindTime * 12.0 + localH * 8.0 + wSample.x * 6.0));
    disp.xz = tang * slideAmt + wN * outFlutter;
    disp.y = -slideAmt * 0.15;
  } else {
    // Archetype 0: Ground cantilever with exact arc-length conservation — strictly root-relative height!
    float h = max(0.0, localH);
    float rootLock = smoothstep(0.015, 0.10, h);
    float flex = max(clamp(bW * 1.45, 0.0, 1.0), rootLock * 0.72);
    float k = (1.0 - smoothstep(0.10, max(0.15, uPlayerPos.w), pDist)) * vSpan * rootLock * flex;
    float ang = maxAng * k;
    disp.xz = pushDir * (h * sin(ang));
    disp.y = -h * (1.0 - cos(ang));
  }

  // Half-space wall projection on displacement if a wall exists behind foliage
  if (uWallPlane.w > 0.5) {
    vec2 wN = getWallNormal(wSample);
    float sdAfter = getWallSignedDist(wSample + disp);
    if (sdAfter < 0.012) {
      disp.xz += wN * (0.012 - sdAfter);
    }
  }
  return disp;
}

// 3-Stage Asynchronous Tree Shockwave (stiff trunk -> phase-delayed independent boughs -> outer whip)
vec3 calcTreeAsyncShake(vec3 wSample, vec3 rootW, vec2 dir, float elT, float intensity) {
  if (intensity <= 0.001 || elT < 0.0 || elT > 2.8) return vec3(0.0);
  vec3 relW = wSample - rootW;
  float h = max(0.0, relW.y - 0.25);
  float hNorm = clamp(h / 3.2, 0.0, 1.45);
  float rXZ = length(relW.xz);
  float rNorm = clamp(rXZ / 1.55, 0.0, 1.35);

  // Finite shockwave propagation delay: travels UP trunk and OUT along each bough!
  float lag = hNorm * 0.14 + rNorm * 0.24;
  float tLoc = elT - lag;
  if (tLoc <= 0.0) return vec3(0.0);

  // Stage 1: Thick heavy trunk (tiny slow damped recoil, ~0.85 Hz)
  float trunkEnv = smoothstep(0.0, 0.08, tLoc) * exp(-tLoc * 2.5) * intensity;
  float trunkWave = sin(tLoc * 5.3) * trunkEnv;
  vec2 trunkDisp = dir * (trunkWave * hNorm * hNorm * 0.055);

  // Stage 2: Independent asynchronous major boughs (each sector has its own lag, freq & lateral whip!)
  float azim = atan(relW.z, relW.x);
  float boughSeed = sin(azim * 3.0 + relW.y * 1.35) * 0.5 + 0.5;
  float boughFreq = mix(6.8, 11.4, boughSeed);
  float boughLag = 0.05 + boughSeed * 0.18;
  float tB = max(0.0, tLoc - boughLag);
  float boughMask = smoothstep(0.20, 1.10, rXZ) * smoothstep(0.80, 2.1, relW.y);
  float boughEnv = smoothstep(0.0, 0.06, tB) * exp(-tB * 1.65) * intensity * boughMask;
  float boughWave = sin(tB * boughFreq + azim * 2.0) * boughEnv;
  float boughWhip = cos(tB * (boughFreq * 1.28) + relW.y * 2.7) * boughEnv;

  vec2 perpDir = vec2(-dir.y, dir.x);
  vec2 radDir = rXZ > 0.01 ? (relW.xz / rXZ) : dir;
  vec2 boughDisp = (dir * 0.55 + radDir * 0.45) * (boughWave * 0.12 * rNorm)
                 + perpDir * (boughWhip * 0.075 * rNorm);
  float vertBounce = sin(tB * (boughFreq * 1.15) + 0.7) * boughEnv * 0.065 * rNorm;

  return vec3(trunkDisp.x + boughDisp.x, vertBounce - abs(trunkWave) * hNorm * 0.015, trunkDisp.y + boughDisp.y);
}

float sampleWindWave(float waveCoord, float freqMul, float phaseOff) {
  // Cap effective wind at 0.72 so storm gusts never shred canopy triangles.
  float w = clamp(uWindStrength, 0.05, 0.72) * mix(1.0, 0.48, uSnowCover);
  float spd = (1.15 + w * 1.45) * freqMul;
  float mainWave = sin(uWindTime * spd - waveCoord + phaseOff);
  float gustEnv = 0.65 + 0.35 * sin(uWindTime * (spd * 0.42) - waveCoord * 0.45 + phaseOff * 0.5);
  float bias = smoothstep(0.18, 0.95, w) * 0.85;
  return (bias + mainWave * 0.55) * gustEnv * w;
}

vec3 calcVineStemDisp(float bW, float waveCoord, vec3 rootW) {
  // 顺风向世界坐标行波 + 植株个体哈希频偏/相位，彻底消除全区同步齐步摇曳
  float pHash = fract(sin(dot(rootW.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float freqMul = 0.82 + pHash * 0.36;
  float phaseOff = pHash * 6.28318;
  float travelPhase = dot(rootW.xz, uWindDir) * 0.58;
  float f = sampleWindWave(waveCoord + travelPhase, freqMul, phaseOff);
  float d = f * 0.24 * bW;
  float w = clamp(uWindStrength, 0.05, 0.72) * mix(1.0, 0.48, uSnowCover);
  float crossFlut = sin(uWindTime * (1.65 * freqMul) + phaseOff * 1.37 - waveCoord * 0.7) * 0.045 * bW * w;
  float snowSag = 0.042 * uSnowCover * bW;
  vec2 perp = vec2(-uWindDir.y, uWindDir.x);
  return vec3(uWindDir.x * d + perp.x * crossFlut, -abs(d) * 0.16 - snowSag, uWindDir.y * d + perp.y * crossFlut);
}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float bW = aSway.x;
  float waveCoord = aSway.y;
  vec3 rootW = modelMatrix[3].xyz;
  vec3 stemDisp = calcVineStemDisp(bW, waveCoord, rootW);
  // CRITICAL: Hinged leaves sample ONLY aPivot (100% rigid body, ZERO leaf stretching!)
  ${isHingedLeaf ? 'vec3 wSample = (modelMatrix * vec4(aPivot, 1.0)).xyz;' : 'vec3 wSample = (modelMatrix * vec4(transformed, 1.0)).xyz;'}
  vec3 relW = wSample - rootW;
  vec3 pBend = calcPlayerBend(wSample, rootW, bW);
  stemDisp += pBend;
  float gustMag = length(uGustImpulse);
  if (gustMag > 0.0005) {
    // Wind gust also uses subtle spatial phase lag across boughs so canopy never sways as a rigid block
    float azG = atan(relW.z, relW.x);
    float rG = length(relW.xz);
    float hG = clamp((relW.y - 0.25) / 3.2, 0.0, 1.45);
    float phG = 0.72 + 0.38 * sin(uWindTime * 4.5 + azG * 2.0 + rG * 2.4);
    stemDisp.x += uGustImpulse.x * hG * hG * 0.85 * phG;
    stemDisp.z += uGustImpulse.y * hG * hG * 0.85 * phG;
    stemDisp.y -= gustMag * hG * hG * 0.10;
  }
  if (uTreeImpact.w > 0.01) {
    stemDisp += calcTreeAsyncShake(wSample, rootW, uTreeImpact.xy, uWindTime - uTreeImpact.z, uTreeImpact.w);
  }
  ${enableDrop ? 'vSproutTint = 0.0;' : ''}
  ${isHingedLeaf ? `
  float tiltK = aSway.z;
  vec3 rel = transformed - aPivot;
  float leafScale = 1.0;
  vec3 dropOffset = vec3(0.0);
  float spinAng = 0.0;

  ${enableDrop ? `
  float dropThresh = aDrop.x;
  bool brushDetached = false;
  if (uBrushDrop.w > 0.5 && aDrop.y > 0.5) {
    float el = uWindTime - uBrushDrop.z;
    if (el >= 0.0 && el <= 11.5) {
      vec3 wPiv = (modelMatrix * vec4(aPivot, 1.0)).xyz;
      float dHit = length(wPiv.xz - uBrushDrop.xy);
      float selHash = fract(aDrop.z * 13.73 + aPivot.x * 7.1 + aPivot.z * 5.3);
      if (dHit < 0.48 && selHash < 0.075) {
        brushDetached = true;
        float groundH = max(0.04, (wPiv.y - rootW.y) - 0.012);
        float fallDur = clamp(sqrt(groundH / 0.85) * 1.15, 0.55, 1.85);
        float restEnd = fallDur + 3.2;
        float bareEnd = restEnd + 2.0;
        float growEnd = bareEnd + 4.0;
        float driftMax = min(0.45, 0.28 + uWindStrength * 0.55);
        float spinDir = mod(aDrop.z * 100.0, 2.0) > 1.0 ? 1.0 : -1.0;
        if (el < fallDur) {
          // Stage A: Fall all the way to ground y=0.012m at 100% full size (NEVER vanishes mid-air!)
          float t = el / fallDur;
          float fall = groundH * (0.35 * t + 0.65 * t * t);
          float drift = driftMax * t;
          float flutter = sin(t * 12.0 + aDrop.z * 20.0) * 0.08 * t;
          ${floatUp
            ? 'float rise = 0.62 * t + sin(t * 7.0 + aDrop.z * 16.0) * 0.10 * t; dropOffset = vec3(uWindDir.x * drift * 1.4 + flutter, rise, uWindDir.y * drift * 1.1 + cos(t * 9.0 + aDrop.z * 12.0) * 0.08 * t);'
            : 'dropOffset = vec3(uWindDir.x * drift + flutter, -fall, uWindDir.y * drift * 0.75 + cos(t * 10.0 + aDrop.z * 12.0) * 0.06 * t);'}
          float flatK = smoothstep(0.72, 1.0, t);
          rel.y *= mix(1.0, 0.08, flatK);
          spinAng = t * 4.2 * spinDir * (1.0 - flatK);
          leafScale = 1.0;
        } else if (el < restEnd) {
          // Stage B: Lie FLAT horizontally on ground y=0.015m for 2.5s, then softly fade over final 0.7s
          ${floatUp
            ? 'leafScale = 1.0 - smoothstep(fallDur, fallDur + 0.6, el); dropOffset = vec3(uWindDir.x * driftMax * 1.4, 0.62, uWindDir.y * driftMax * 1.1);'
            : 'dropOffset = vec3(uWindDir.x * driftMax, -groundH, uWindDir.y * driftMax * 0.75); spinAng = 0.0; rel.y *= 0.08; leafScale = 1.0 - smoothstep(restEnd - 0.7, restEnd, el);'}
        } else if (el < bareEnd) {
          // Stage C: Exact spot on branch stays bare
          leafScale = 0.0;
        } else if (el < growEnd) {
          // Stage D: Tender new sprout smoothly regrows over 4.0s
          float g = smoothstep(bareEnd, growEnd, el);
          leafScale = g * g * (3.0 - 2.0 * g);
          vSproutTint = (1.0 - g) * 0.50;
        } else {
          brushDetached = false;
        }
      }
    }
  }
  if (!brushDetached && dropThresh > 0.001 && uWindStrength >= dropThresh) {
    float period = max(8.0, aDrop.y);
    float ph = fract(uWindTime / period + aDrop.z);
    if (ph < 0.22) {
      // 阶段 A：脱离叶柄，顺风螺旋飘落并在接地前柔缓消失
      float t = ph / 0.22;
      float t2 = t * t;
      float drift = min(0.45, 0.35 + uWindStrength * 1.45) * t;
      float flutter = sin(t * 14.0 + aDrop.z * 20.0) * 0.12 * t;
      ${floatUp
        ? 'float rise = 0.58 * t + sin(t * 7.5 + aDrop.z * 16.0) * 0.11 * t; dropOffset = vec3(uWindDir.x * drift * 1.35 + flutter, rise, uWindDir.y * drift * 1.15 + cos(t * 9.0 + aDrop.z * 12.0) * 0.09 * t);'
        : 'float fall = 1.35 * t2 + 0.18 * t; dropOffset = vec3(uWindDir.x * drift + flutter, -fall, uWindDir.y * drift * 0.75 + cos(t * 11.0 + aDrop.z * 12.0) * 0.08 * t);'}
      spinAng = t * 6.5 * (mod(aDrop.z * 100.0, 2.0) > 1.0 ? 1.0 : -1.0);
      leafScale = 1.0 - smoothstep(0.76, 1.0, t);
    } else if (ph < 0.56) {
      // 阶段 B：枝头空窗休眠期
      leafScale = 0.0;
    } else if (ph < 0.82) {
      // 阶段 C：嫩芽平缓舒展再生（约 3.5~5.5 秒渐进生长，绝不突然弹出！）
      float g = smoothstep(0.56, 0.82, ph);
      leafScale = g * g * (3.0 - 2.0 * g);
      vSproutTint = (1.0 - g) * 0.45;
    }
  }` : ''}

  vec3 stemDispLocal = worldDirToLocal(stemDisp);
  vec3 pBendLocal = worldDirToLocal(pBend);
  vec3 dropOffsetLocal = worldDirToLocal(dropOffset);
  if (leafScale < 0.002) {
    transformed = aPivot + stemDispLocal;
  } else {
    rel *= leafScale;
    float pBendMag = length(pBend);
    if (pBendMag > 0.002) {
      vec3 pDir3 = normalize(vec3(pBendLocal.x, 0.0, pBendLocal.z) + vec3(1e-4, 0.0, 0.0));
      vec3 tiltAxis = normalize(cross(vec3(0.0, 1.0, 0.0), pDir3));
      float tiltAng = clamp(pBendMag * 1.2, 0.0, 0.10) + sin(uWindTime * 11.0 + aPivot.x * 9.0 + aPivot.z * 7.0) * min(0.035, pBendMag * 0.35);
      tiltAng = clamp(tiltAng, 0.0, 0.15);
      rel = rotAroundAxis(rel, tiltAxis, tiltAng);
    }
    if (uTreeImpact.w > 0.01) {
      float rXZL = length(relW.xz);
      float leafLag = clamp((relW.y - 0.25) / 3.2, 0.0, 1.4) * 0.16 + clamp(rXZL / 1.5, 0.0, 1.3) * 0.26;
      float elL = (uWindTime - uTreeImpact.z) - leafLag;
      if (elL >= 0.0 && elL < 2.4 && relW.y > 0.55) {
        float phL = aPivot.x * 13.7 + aPivot.z * 11.3 + aPivot.y * 8.9;
        float freqL = 15.0 + fract(sin(phL) * 43758.5453) * 10.0;
        float outerBoost = 0.55 + 0.65 * clamp(rXZL / 1.2, 0.0, 1.0);
        float rustleEnv = smoothstep(0.0, 0.05, elL) * exp(-elL * 1.35) * uTreeImpact.w * outerBoost;
        float rustleAng = sin(elL * freqL + phL) * 0.42 * rustleEnv;
        vec3 rAxis = normalize(vec3(sin(phL), 0.35, cos(phL)));
        rel = rotAroundAxis(rel, rAxis, rustleAng);
      }
    }
    if (tiltK > 0.001) {
      float pHashL = fract(sin(dot(rootW.xz, vec2(12.9898, 78.233))) * 43758.5453);
      float f = sampleWindWave(waveCoord + dot(rootW.xz, uWindDir) * 0.58, 0.82 + pHashL * 0.36, pHashL * 6.28318);
      float ang = clamp(f * 0.24 * tiltK, -0.15, 0.15) + spinAng;
      float rainWeight = uRainLevel * 0.06 * tiltK;
      float ca = cos(ang);
      float sa = sin(ang);
      float along = rel.x * uWindDir.x + rel.z * uWindDir.y;
      float crossV = -rel.x * uWindDir.y + rel.z * uWindDir.x;
      float rAlong = along * ca - rel.y * sa;
      float rY = along * sa + rel.y * ca - rainWeight * length(rel);
      rel.x = rAlong * uWindDir.x - crossV * uWindDir.y;
      rel.y = rY;
      rel.z = rAlong * uWindDir.y + crossV * uWindDir.x;
    }
    transformed = aPivot + rel + stemDispLocal + dropOffsetLocal;
  }` : `
  transformed += worldDirToLocal(stemDisp);
  `}
  if (uWallPlane.w > 0.5) {
    vec3 wFinal = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float sdFinal = getWallSignedDist(wFinal);
    if (sdFinal < 0.012) {
      vec2 wN = getWallNormal(wFinal);
      vec3 pushW = vec3(wN.x, 0.0, wN.y) * (0.012 - sdFinal);
      transformed += worldDirToLocal(pushW);
    }
  }
}`);
      }
      if (includeFragWeather) {
        const extraCommon = enableDrop ? 'varying float vSproutTint;' : '';
        const extraColor = enableDrop ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.82, 0.34), vSproutTint);' : '';
        applyHKSnowV2Shader(shader, isHingedLeaf || mat.side === T.DoubleSide, extraCommon, extraColor);
      }
    };
    mat.customProgramCacheKey = () => keyTag;
    mat.needsUpdate = true;
    return mat;
  }

  function _getVineLeafMat() {
    if (_vineLeafMat) return _vineLeafMat;
    const tex = _getVineLeafAtlasTex();
    const mat = HKP.makeToonMat({
      map: tex,
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      alphaTest: 0.32,
      unique: true,
    });
    _injectVineWindShader(mat, true, true, true);
    _vineLeafMat = mat;
    return mat;
  }

  function _getVineLeafDepthMat() {
    if (_vineLeafDepthMat) return _vineLeafDepthMat;
    const tex = _getVineLeafAtlasTex();
    const dmat = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map: tex,
      alphaTest: 0.32,
      side: T.DoubleSide,
    });
    _injectVineWindShader(dmat, false, true, true);
    _vineLeafDepthMat = dmat;
    return dmat;
  }

  function _getVineStemWindMat(baseMat) {
    if (_vineStemMatCache.has(baseMat)) return _vineStemMatCache.get(baseMat);
    // _injectVineWindShader installs its own customProgramCacheKey + applyHKSnowV2Shader;
    // cloning without preserving paint_unified_v1 avoids duplicate GLSL vWPos/uSnow declarations.
    const windMat = baseMat.clone();
    const allowSnow = !(baseMat.userData && baseMat.userData.noSnow);
    _injectVineWindShader(windMat, allowSnow, false, false, false);
    _vineStemMatCache.set(baseMat, windMat);
    return windMat;
  }

  function _getVineStemDepthMat() {
    if (_vineStemDepthMat) return _vineStemDepthMat;
    const dmat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    _injectVineWindShader(dmat, false, false, false);
    _vineStemDepthMat = dmat;
    return dmat;
  }

  function _getVineFlowerMat() {
    if (_vineFlowerMat) return _vineFlowerMat;
    const mat = HKP.makeToonMat({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide, unique: true });
    _injectVineWindShader(mat, true, true, false);
    _vineFlowerMat = mat;
    return mat;
  }

  function _calcWaveCoord(p) {
    return p.x * 0.92 * 0.95 + p.z * 0.39 * 0.95 + p.y * 0.32;
  }

  function _pushTaperedTube(acc, curve3, steps, sides, radiusFn, swayFn, uvLenScale = 2.6, capEnds = true) {
    const pts = [];
    const tangents = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      pts.push(curve3.getPoint(u));
      tangents.push(curve3.getTangent(u).normalize());
    }
    const normals = [];
    const binormals = [];
    const initUp = Math.abs(tangents[0].y) < 0.92 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
    let n0 = new T.Vector3().crossVectors(tangents[0], initUp);
    if (n0.lengthSq() < 1e-6) n0.set(1, 0, 0);
    n0.normalize();
    let b0 = new T.Vector3().crossVectors(tangents[0], n0).normalize();
    normals.push(n0);
    binormals.push(b0);

    const rotAxis = new T.Vector3();
    for (let i = 1; i <= steps; i++) {
      const prevT = tangents[i - 1];
      const curT = tangents[i];
      const prevN = normals[i - 1].clone();
      rotAxis.crossVectors(prevT, curT);
      const sinA = rotAxis.length();
      if (sinA > 1e-5) {
        rotAxis.divideScalar(sinA);
        const angle = Math.acos(clamp(prevT.dot(curT), -1, 1));
        prevN.applyAxisAngle(rotAxis, angle);
      }
      prevN.addScaledVector(curT, -prevN.dot(curT));
      if (prevN.lengthSq() < 1e-6) prevN.copy(normals[i - 1]);
      prevN.normalize();
      const curB = new T.Vector3().crossVectors(curT, prevN).normalize();
      normals.push(prevN);
      binormals.push(curB);
    }

    const baseVertex = acc.pos.length / 3;
    const stride = sides + 1;
    let arcLen = 0;
    for (let i = 0; i <= steps; i++) {
      if (i > 0) arcLen += pts[i].distanceTo(pts[i - 1]);
      const u = i / steps;
      const r = Math.max(0.0016, radiusFn(u));
      const p = pts[i];
      const bW = swayFn ? swayFn(u) : 0;
      const wCoord = _calcWaveCoord(p);
      const N = normals[i];
      const B = binormals[i];
      for (let j = 0; j <= sides; j++) {
        const theta = (j / sides) * TAU;
        const cs = Math.cos(theta);
        const sn = Math.sin(theta);
        const nx = N.x * cs + B.x * sn;
        const ny = N.y * cs + B.y * sn;
        const nz = N.z * cs + B.z * sn;
        acc.pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
        acc.norm.push(nx, ny, nz);
        acc.uv.push(j / sides, arcLen * uvLenScale);
        acc.sway.push(bW, wCoord, 0);
      }
    }

    for (let i = 0; i < steps; i++) {
      const rowA = baseVertex + i * stride;
      const rowB = baseVertex + (i + 1) * stride;
      for (let j = 0; j < sides; j++) {
        const a = rowA + j;
        const b = rowB + j;
        const c = rowB + j + 1;
        const d = rowA + j + 1;
        acc.idx.push(a, d, b, b, d, c);
      }
    }

    if (capEnds) {
      const tipCenterIdx = acc.pos.length / 3;
      const pEnd = pts[steps];
      const tEnd = tangents[steps];
      const bWEnd = swayFn ? swayFn(1.0) : 0;
      const wEnd = _calcWaveCoord(pEnd);
      acc.pos.push(pEnd.x + tEnd.x * 0.004, pEnd.y + tEnd.y * 0.004, pEnd.z + tEnd.z * 0.004);
      acc.norm.push(tEnd.x, tEnd.y, tEnd.z);
      acc.uv.push(0.5, arcLen * uvLenScale + 0.05);
      acc.sway.push(bWEnd, wEnd, 0);
      const lastRow = baseVertex + steps * stride;
      for (let j = 0; j < sides; j++) {
        acc.idx.push(lastRow + j, lastRow + j + 1, tipCenterIdx);
      }
    }
  }

  function _buildTubeAccMesh(acc, mat, parent, castShadow = true) {
    if (!acc.pos.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(acc.pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(acc.norm, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(acc.uv, 2));
    geo.setAttribute('aSway', new T.Float32BufferAttribute(acc.sway, 3));
    geo.setIndex(acc.idx);
    const m = mesh(geo, _getVineStemWindMat(mat), parent, castShadow, true);
    if (castShadow) m.customDepthMaterial = _getVineStemDepthMat();
    return m;
  }

  // 同材质藤条/细枝合批：把主藤、侧枝、气根折成 1 个带顶点色与风摆的 Mesh，
  // 保留原木质纹理与 aSway，显著降低单簇藤蔓 Draw Call（6 -> 4）。
  function _buildMergedWindTubeMesh(parts, seed, effW, parent, castShadow = true) {
    const pos = [], norm = [], uv = [], sway = [], col = [], idx = [];
    let vOff = 0;
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const acc = part && part.acc;
      if (!acc || !acc.pos.length) continue;
      const vc = acc.pos.length / 3;
      for (let i = 0; i < vc; i++) {
        const o3 = i * 3, o2 = i * 2;
        pos.push(acc.pos[o3], acc.pos[o3 + 1], acc.pos[o3 + 2]);
        norm.push(acc.norm[o3], acc.norm[o3 + 1], acc.norm[o3 + 2]);
        uv.push(acc.uv[o2], acc.uv[o2 + 1]);
        sway.push(acc.sway[o3], acc.sway[o3 + 1], acc.sway[o3 + 2]);
        col.push(part.color.r, part.color.g, part.color.b);
      }
      for (let i = 0; i < acc.idx.length; i++) idx.push(vOff + acc.idx[i]);
      vOff += vc;
    }
    if (!pos.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aSway', new T.Float32BufferAttribute(sway, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    // 共享白色木纹底材 + 顶点色：保留木纹与各段色差，同时让同一磨损档的藤条跨实例共用一份材质。
    const base = HKP.makeWeatheredMat(0xffffff, { seed, weathering: effW, style: 'wood' });
    let vcolBase = _vineMergedTubeBaseCache.get(base);
    if (!vcolBase) {
      vcolBase = base.clone();
      vcolBase.color.setHex(0xffffff);
      vcolBase.vertexColors = true;
      vcolBase.needsUpdate = true;
      _vineMergedTubeBaseCache.set(base, vcolBase);
    }
    const m = mesh(geo, _getVineStemWindMat(vcolBase), parent, castShadow, true);
    if (castShadow) m.customDepthMaterial = _getVineStemDepthMat();
    return m;
  }

  // 程序化不规则有机泥土丘 / 青苔斑块网格（噪点轮廓 + 柔和贴地收边，告别圆球绿包子）
  function _buildOrganicMoundGeo(rx, ry, rz, rn, rings = 5, segs = 12) {
    const pos = [], uv = [], idx = [];
    const ph1 = rn() * TAU, ph2 = rn() * TAU, ph3 = rn() * TAU;
    // 顶部中心点
    pos.push((rn() - 0.5) * rx * 0.14, ry * (0.92 + rn() * 0.16), (rn() - 0.5) * rz * 0.14);
    uv.push(0.5, 0.5);

    for (let r = 1; r <= rings; r++) {
      const rf = r / rings;
      // 柔和余弦穹顶曲线，最外圈(rf=1)精准贴齐 y=0 地面
      const hBase = Math.pow(Math.cos(rf * Math.PI * 0.5), 1.25);
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * TAU;
        // 3 频程序化有机噪点打破圆形对称
        const radialNoise = 1.0
          + Math.sin(ang * 2.0 + ph1) * 0.16
          + Math.cos(ang * 3.0 + ph2) * 0.12
          + Math.sin(ang * 5.0 + ph3) * 0.06;
        const hNoise = 1.0 + Math.sin(ang * 3.0 + ph2) * 0.14 * (1 - rf);
        const x = Math.cos(ang) * rx * rf * radialNoise;
        const z = Math.sin(ang) * rz * rf * radialNoise;
        const y = rf === 1.0 ? 0.0 : Math.max(0.002, ry * hBase * hNoise);
        pos.push(x, y, z);
        uv.push(0.5 + Math.cos(ang) * rf * 0.5, 0.5 + Math.sin(ang) * rf * 0.5);
      }
    }

    // 顶扇
    for (let s = 0; s < segs; s++) {
      idx.push(0, 1 + ((s + 1) % segs), 1 + s);
    }
    // 环带
    for (let r = 1; r < rings; r++) {
      const rowA = 1 + (r - 1) * segs;
      const rowB = 1 + r * segs;
      for (let s = 0; s < segs; s++) {
        const sn = (s + 1) % segs;
        idx.push(rowA + s, rowA + sn, rowB + sn, rowA + s, rowB + sn, rowB + s);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function _pickVineLeafColor(rn, weathering, heightRatio, isDryLeaf) {
    const freshLush = ANIME_FOLIAGE_PALETTE.lush;
    const midAutumn = ANIME_FOLIAGE_PALETTE.midAutumn;
    const withered  = ANIME_FOLIAGE_PALETTE.withered;
    let hex;
    if (isDryLeaf) {
      hex = rn() < 0.52
        ? withered[Math.floor(rn() * withered.length)]
        : midAutumn[Math.floor(rn() * midAutumn.length)];
    } else if (rn() < weathering * 0.36) {
      hex = midAutumn[Math.floor(rn() * midAutumn.length)];
    } else {
      const idx = clamp(Math.floor((heightRatio * 0.52 + rn() * 0.65) * freshLush.length), 0, freshLush.length - 1);
      hex = freshLush[idx];
    }
    const c = new T.Color(hex);
    c.multiplyScalar(0.95 + rn() * 0.14);
    return c;
  }

  function _pushCurvedAtlasLeaf(acc, stemAnchor, outDir, upRef, size, colorObj, tileIdx, curlFactor, stemBranchW, waveCoord, dropParams) {
    const f = outDir.clone().normalize();
    const s = new T.Vector3().crossVectors(f, upRef);
    if (s.lengthSq() < 1e-5) s.crossVectors(f, new T.Vector3(1, 0, 0));
    s.normalize();
    const n = new T.Vector3().crossVectors(s, f).normalize();

    const col = tileIdx % 2;
    const row = Math.floor(tileIdx / 2);
    const uMin = col * 0.5 + 0.006;
    const uMax = col * 0.5 + 0.494;
    const uMid = (uMin + uMax) * 0.5;
    const vMin = row * 0.5 + 0.006;
    const vMax = row * 0.5 + 0.498;
    const vMid = mix(vMax, vMin, 0.52);

    const hw = size * 0.46;
    const archH = size * (0.12 + curlFactor * 0.06);
    const cupH  = size * (0.06 + curlFactor * 0.10);
    const droop = -size * (0.06 + curlFactor * 0.14);

    const pt = (ff, ss, nn) => [
      stemAnchor.x + f.x * ((ff - 0.09) * size) + s.x * ss + n.x * nn,
      stemAnchor.y + f.y * ((ff - 0.09) * size) + s.y * ss + n.y * nn,
      stemAnchor.z + f.z * ((ff - 0.09) * size) + s.z * ss + n.z * nn,
    ];
    const verts = [
      { p: pt(0.0, -hw, 0.0),                 uv: [uMin, vMax], br: 0.84 },
      { p: pt(0.0,  hw, 0.0),                 uv: [uMax, vMax], br: 0.84 },
      { p: pt(0.52, -hw, archH + cupH),       uv: [uMin, vMid], br: 0.96 },
      { p: pt(0.52, 0.0, archH),              uv: [uMid, vMid], br: 0.94 },
      { p: pt(0.52,  hw, archH + cupH),       uv: [uMax, vMid], br: 0.96 },
      { p: pt(1.0,  0.0, droop),              uv: [uMid, vMin], br: 1.08 },
    ];

    const baseV = acc.pos.length / 3;
    const [dThresh, dPeriod, dPhase] = dropParams;
    for (const v of verts) {
      acc.pos.push(v.p[0], v.p[1], v.p[2]);
      acc.pivot.push(stemAnchor.x, stemAnchor.y, stemAnchor.z);
      acc.uv.push(v.uv[0], v.uv[1]);
      acc.col.push(
        Math.min(1, colorObj.r * v.br),
        Math.min(1, colorObj.g * v.br),
        Math.min(1, colorObj.b * v.br)
      );
      acc.sway.push(stemBranchW, waveCoord, 1.0);
      acc.drop.push(dThresh, dPeriod, dPhase);
    }

    // 3 三角卡面保留叶缘卷曲轮廓，去掉极小的中央折脊三角（5 -> 3）。
    acc.idx.push(
      baseV + 0, baseV + 2, baseV + 5,
      baseV + 0, baseV + 5, baseV + 1,
      baseV + 1, baseV + 5, baseV + 4
    );
  }

  function _buildCurvedLeafAccMesh(acc, parent, castShadow = true) {
    if (!acc.pos.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(acc.pos, 3));
    geo.setAttribute('aPivot', new T.Float32BufferAttribute(acc.pivot, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(acc.uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(acc.col, 3));
    geo.setAttribute('aSway', new T.Float32BufferAttribute(acc.sway, 3));
    geo.setAttribute('aDrop', new T.Float32BufferAttribute(acc.drop, 3));
    geo.setIndex(acc.idx);
    geo.computeVertexNormals();
    const m = mesh(geo, _getVineLeafMat(), parent, castShadow, true);
    m.customDepthMaterial = _getVineLeafDepthMat();
    return m;
  }

  function _pushVineFlower(acc, stemAnchor, center, normalDir, radius, petalHex, stemBranchW, waveCoord, isBud = false) {
    const n = normalDir.clone().normalize();
    const u = new T.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)).normalize();
    const v = new T.Vector3().crossVectors(n, u).normalize();

    const pCol = new T.Color(petalHex);
    const coreCol = new T.Color(0xf6cf58);
    const calyxCol = new T.Color(0x4b7438);

    const pushTri = (a, b, c, ba, bb, bc, colObj) => {
      acc.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      acc.pivot.push(
        stemAnchor.x, stemAnchor.y, stemAnchor.z,
        stemAnchor.x, stemAnchor.y, stemAnchor.z,
        stemAnchor.x, stemAnchor.y, stemAnchor.z
      );
      acc.col.push(
        Math.min(1, colObj.r * ba), Math.min(1, colObj.g * ba), Math.min(1, colObj.b * ba),
        Math.min(1, colObj.r * bb), Math.min(1, colObj.g * bb), Math.min(1, colObj.b * bb),
        Math.min(1, colObj.r * bc), Math.min(1, colObj.g * bc), Math.min(1, colObj.b * bc)
      );
      acc.sway.push(
        stemBranchW, waveCoord, 0.72,
        stemBranchW, waveCoord, 0.72,
        stemBranchW, waveCoord, 0.72
      );
    };

    const pt = (uu, vv, nn) => center.clone()
      .addScaledVector(u, uu)
      .addScaledVector(v, vv)
      .addScaledVector(n, nn);

    const cBack = pt(0, 0, -radius * 0.40);
    const sOff = u.clone().multiplyScalar(0.0045);
    pushTri(stemAnchor.clone().add(sOff), stemAnchor.clone().sub(sOff), cBack, 0.72, 0.72, 0.90, calyxCol);

    if (isBud) {
      const bTip = pt(0, 0, radius * 0.92);
      for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * TAU;
        const a1 = ((i + 1) / 4) * TAU;
        const rB = radius * 0.44;
        pushTri(
          pt(Math.cos(a0) * rB, Math.sin(a0) * rB, radius * 0.08),
          pt(Math.cos(a1) * rB, Math.sin(a1) * rB, radius * 0.08),
          bTip,
          0.88, 0.94, 1.16, pCol
        );
      }
      return;
    }

    const cBase = pt(0, 0, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const pL  = pt(Math.cos(a - 0.46) * radius * 0.68, Math.sin(a - 0.46) * radius * 0.68, radius * 0.22);
      const pR  = pt(Math.cos(a + 0.46) * radius * 0.68, Math.sin(a + 0.46) * radius * 0.68, radius * 0.22);
      const pT  = pt(Math.cos(a) * radius * 1.04, Math.sin(a) * radius * 1.04, radius * 0.16);
      pushTri(cBase, pL, pT, 0.84, 1.02, 1.15, pCol);
      pushTri(cBase, pT, pR, 0.84, 1.15, 0.98, pCol);
    }

    const stTop = pt(0, 0, radius * 0.34);
    const rS = radius * 0.26;
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU;
      const a1 = ((i + 1) / 4) * TAU;
      pushTri(
        pt(Math.cos(a0) * rS, Math.sin(a0) * rS, radius * 0.06),
        pt(Math.cos(a1) * rS, Math.sin(a1) * rS, radius * 0.06),
        stTop,
        0.92, 0.96, 1.16, coreCol
      );
    }
  }

  function _pushVineBerry(acc, stemAnchor, center, radius, berryHex, stemBranchW, waveCoord) {
    const colObj = new T.Color(berryHex);
    const pushTri = (a, b, c, ba, bb, bc) => {
      acc.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      acc.pivot.push(
        stemAnchor.x, stemAnchor.y, stemAnchor.z,
        stemAnchor.x, stemAnchor.y, stemAnchor.z,
        stemAnchor.x, stemAnchor.y, stemAnchor.z
      );
      acc.col.push(
        Math.min(1, colObj.r * ba), Math.min(1, colObj.g * ba), Math.min(1, colObj.b * ba),
        Math.min(1, colObj.r * bb), Math.min(1, colObj.g * bb), Math.min(1, colObj.b * bb),
        Math.min(1, colObj.r * bc), Math.min(1, colObj.g * bc), Math.min(1, colObj.b * bc)
      );
      acc.sway.push(
        stemBranchW, waveCoord, 0.55,
        stemBranchW, waveCoord, 0.55,
        stemBranchW, waveCoord, 0.55
      );
    };
    const px = new T.Vector3(center.x + radius, center.y, center.z);
    const nx = new T.Vector3(center.x - radius, center.y, center.z);
    const py = new T.Vector3(center.x, center.y + radius, center.z);
    const ny = new T.Vector3(center.x, center.y - radius, center.z);
    const pz = new T.Vector3(center.x, center.y, center.z + radius);
    const nz = new T.Vector3(center.x, center.y, center.z - radius);
    pushTri(py, pz, px, 1.22, 1.04, 0.96);
    pushTri(py, px, nz, 1.22, 0.96, 0.84);
    pushTri(py, nz, nx, 1.22, 0.84, 0.88);
    pushTri(py, nx, pz, 1.22, 0.88, 1.04);
    pushTri(ny, px, pz, 0.74, 0.96, 1.04);
    pushTri(ny, nz, px, 0.74, 0.84, 0.96);
    pushTri(ny, nx, nz, 0.74, 0.88, 0.84);
    pushTri(ny, pz, nx, 0.74, 1.04, 0.88);
  }

  function _buildFlowerAccMesh(acc, parent) {
    if (!acc.pos.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(acc.pos, 3));
    geo.setAttribute('aPivot', new T.Float32BufferAttribute(acc.pivot, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(acc.col, 3));
    geo.setAttribute('aSway', new T.Float32BufferAttribute(acc.sway, 3));
    geo.computeVertexNormals();
    return mesh(geo, _getVineFlowerMat(), parent, false, true);
  }

  // 1) 攀墙与悬垂藤蔓类（4 变体 + 手绘柔弧叶片 + 风向行波落叶再生 + 连根程序化泥土基座）
  function buildWallVinesAndIvy(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 901;
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const variant = opts.variant || 'wallClimber';
    const rn = HKP.makeRng(seed + 11);

    const isWitheredVar = variant === 'witheredLattice';
    const isCurtain = variant === 'hangingCurtain';
    const isCorner = variant === 'cornerWrap';
    const isBlossom = variant === 'blossomCascade';
    // 四个变体全部完整响应 weathering (0.0 -> 1.0)，witheredLattice 也有强烈 0%->100% 阶梯对比
    const effW = weathering;

    // 随 weathering 平滑过渡藤木色泽：翠棕 -> 沧桑深褐 -> 苍白干裂老木
    const barkHex = isWitheredVar
      ? (effW > 0.70 ? 0x897d6b : (effW > 0.35 ? 0x6f5e46 : 0x5c4f3a))
      : (effW > 0.75 ? 0x83755f : (effW > 0.40 ? 0x6b5a40 : 0x5d5239));
    const shootHex = isWitheredVar
      ? (effW > 0.55 ? 0x8d7d64 : 0x697445)
      : (effW > 0.72 ? 0x826f54 : (effW > 0.40 ? 0x6b7042 : 0x5f7d40));

    const soilMat = HKP.makeWeatheredMat(effW > 0.70 ? 0x706352 : 0x4f4132, { seed: seed + 23, weathering: effW, style: 'concrete' });
    const mossMatA = HKP.makeWeatheredMat(effW > 0.72 ? 0x7b784b : (effW > 0.40 ? 0x5f7841 : 0x47773b), { seed: seed + 29, weathering: effW, style: 'concrete' });
    const mossMatB = HKP.makeWeatheredMat(effW > 0.72 ? 0x8a8154 : (effW > 0.40 ? 0x738548 : 0x5d8d46), { seed: seed + 37, weathering: effW, style: 'concrete' });
    const pebbleMat = HKP.makeWeatheredMat(0x888376, { seed: seed + 41, weathering: effW, style: 'concrete' });

    const root = HKP.createPropRoot(parent, opts, `藤蔓_${variant}`, 'foliage_erosion/wallVinesAndIvy');
    const stemsG = group(root, 0, 0, 0, 'vine_stems');
    const rootletsG = group(root, 0, 0, 0, 'vine_rootlets');
    const leavesG = group(root, 0, 0, 0, 'vine_leaves');
    const flowersG = group(root, 0, 0, 0, 'vine_flowers');

    // 高空去泥土基座策略：soilBase = 'auto'（默认，y >= 0.45 自动关闭泥土丘与外张板根）| 'always' | 'none'
    const soilBaseMode = opts.soilBase || 'auto';
    const worldY = opts.y != null ? opts.y : 0;
    const allowSoilBed = soilBaseMode === 'always' || (soilBaseMode === 'auto' && worldY < 0.45);

    // 构建期射线贴面攀爬求解器（仅在传入 opts.surfaceTargets 时启用，零运行时开销）
    const surfaceSolver = (() => {
      const rawTargets = opts.surfaceTargets;
      if (!rawTargets) return null;
      const targetArr = Array.isArray(rawTargets) ? rawTargets.filter(Boolean) : [rawTargets];
      if (!targetArr.length) return null;

      const dm = (root.userData && root.userData.__hkDeferredMount) || {};
      const sVal = dm.scale != null ? dm.scale : 1;
      const localMat = new T.Matrix4().compose(
        new T.Vector3(dm.x || 0, dm.y || 0, dm.z || 0),
        new T.Quaternion().setFromEuler(new T.Euler(dm.rx || 0, dm.ry || 0, dm.rz || 0, 'XYZ')),
        new T.Vector3(sVal, sVal, sVal)
      );
      // [Boot perf] A zone builds dozens of vines against the same static wall tree.
      // Update each target / container's full matrix tree once per dirty change instead of
      // re-traversing it for every vine (was 37x full updateMatrixWorld per zone).
      const _vineMwCaches = (window.__HK_VINE_MW_CACHE || (window.__HK_VINE_MW_CACHE = { parents: new WeakMap(), targets: new WeakMap() }));
      const _updateWorldIfDirty = (node, cacheMap) => {
        if (!node) return;
        if (typeof node.updateWorldMatrix === 'function') node.updateWorldMatrix(true, false);
        else if (typeof node.updateMatrixWorld === 'function') node.updateMatrixWorld(false);
        const e = node.matrixWorld && node.matrixWorld.elements;
        const c = cacheMap.get(node);
        let same = !!c && c.children === node.children.length && e && c.e && c.e.length === e.length;
        if (same) {
          for (let i = 0; i < e.length; i++) {
            if (Math.abs(e[i] - c.e[i]) > 1e-9) { same = false; break; }
          }
        }
        if (!same || (node.userData && node.userData.__hkMatrixWorldDirty)) {
          node.updateMatrixWorld(true);
          const ne = node.matrixWorld && node.matrixWorld.elements;
          if (ne) cacheMap.set(node, { e: Array.from(ne), children: node.children.length });
          if (node.userData) node.userData.__hkMatrixWorldDirty = false;
        }
      };
      if (dm.parent) _updateWorldIfDirty(dm.parent, _vineMwCaches.parents);
      const rootWorldMat = dm.parent
        ? new T.Matrix4().multiplyMatrices(dm.parent.matrixWorld, localMat)
        : localMat;
      const invRootWorldMat = new T.Matrix4().copy(rootWorldMat).invert();
      const rootNormalMat = new T.Matrix3().getNormalMatrix(rootWorldMat);
      const invRootNormalMat = new T.Matrix3().getNormalMatrix(invRootWorldMat);

      // Conservative world-space search box around the vine's authored local envelope,
      // then padded by 2.5m so transformed/oversized surface probes can never be missed.
      const vineBox = new T.Box3();
      {
        const _vc = new T.Vector3();
        const _est = [
          [-2.2, -0.8, -2.5], [2.2, -0.8, -2.5], [-2.2, 3.5, -2.5], [2.2, 3.5, -2.5],
          [-2.2, -0.8, 2.5], [2.2, -0.8, 2.5], [-2.2, 3.5, 2.5], [2.2, 3.5, 2.5],
        ];
        for (let ci = 0; ci < _est.length; ci++) {
          _vc.set(_est[ci][0], _est[ci][1], _est[ci][2]).applyMatrix4(rootWorldMat);
          vineBox.expandByPoint(_vc);
        }
        vineBox.expandByScalar(2.5);
      }

      const solidMeshes = [];
      const tmpScale = new T.Vector3();
      const tmpSize = new T.Vector3();
      const tmpWorldBox = new T.Box3();
      for (const tRoot of targetArr) {
        _updateWorldIfDirty(tRoot, _vineMwCaches.targets);
        tRoot.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || !obj.geometry) return;
          if (obj === root) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          let isOpaqueSolid = false;
          for (const m of mats) {
            if (!m) continue;
            if (m.transparent && (m.opacity == null || m.opacity < 0.88)) continue;
            if (m.alphaTest && m.alphaTest > 0.05) continue;
            isOpaqueSolid = true;
            break;
          }
          if (!isOpaqueSolid) return;
          // [Boot perf] AABB pre-filter: skip candidate meshes completely outside this vine's
          // world search volume before ever entering the solid ray-target list.
          if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
          const gBox = obj.geometry.boundingBox;
          if (gBox) {
            if (gBox.isEmpty()) return;
            tmpWorldBox.copy(gBox).applyMatrix4(obj.matrixWorld);
            if (!tmpWorldBox.intersectsBox(vineBox)) return;
          }
          if (gBox) {
            gBox.getSize(tmpSize);
            obj.getWorldScale(tmpScale);
            const ex = [Math.abs(tmpSize.x * tmpScale.x), Math.abs(tmpSize.y * tmpScale.y), Math.abs(tmpSize.z * tmpScale.z)].sort((a, b) => a - b);
            // 过滤超细窗棂/钢筋/电线（两维均小于 5.2cm），保留墙体、立柱与直径 ~7cm 的雨水管
            if (ex[1] < 0.052) return;
          }
          solidMeshes.push(obj);
        });
      }
      if (!solidMeshes.length) return null;

      const raycaster = new T.Raycaster();
      const surfaceOffset = opts.surfaceOffset != null ? opts.surfaceOffset : 0.018;
      const surfaceMaxDist = opts.surfaceMaxDist != null ? opts.surfaceMaxDist : 0.42;
      const probeStartOut = 0.45;
      const hitNormalMat = new T.Matrix3();

      const probeLocal = (localPt, localN, extraOffset = 0) => {
        const wPt = localPt.clone().applyMatrix4(rootWorldMat);
        const wN = localN.clone().applyMatrix3(rootNormalMat).normalize();
        const rayOrig = wPt.clone().addScaledVector(wN, probeStartOut);
        const rayDir = wN.clone().negate();
        raycaster.set(rayOrig, rayDir);
        raycaster.near = 0.01;
        raycaster.far = probeStartOut + surfaceMaxDist;
        const hits = raycaster.intersectObjects(solidMeshes, false);
        for (let h = 0; h < hits.length; h++) {
          const hit = hits[h];
          if (!hit.face) continue;
          hitNormalMat.getNormalMatrix(hit.object.matrixWorld);
          const hWorldN = hit.face.normal.clone().applyMatrix3(hitNormalMat).normalize();
          if (hWorldN.dot(wN) < 0.20) continue;
          const snapWorld = hit.point.clone().addScaledVector(hWorldN, surfaceOffset + extraOffset);
          const snapLocal = snapWorld.applyMatrix4(invRootWorldMat);
          const snapLocalN = hWorldN.applyMatrix3(invRootNormalMat).normalize();
          return { hit: true, point: snapLocal, normal: snapLocalN };
        }
        return { hit: false };
      };

      const snapPath = (pts, defaultLocalN, mode = 'climb', extraOffset = 0, fixedPlaneDepth = null) => {
        const defN = defaultLocalN.clone().normalize();
        const sideAxis = new T.Vector3().crossVectors(UP, defN);
        if (sideAxis.lengthSq() < 1e-4) sideAxis.set(1, 0, 0);
        sideAxis.normalize();

        // For climbing vines, densely subdivide segments (> 9cm) so 15cm protruding cornices are always detected and wrapped around!
        let workPts = pts;
        if (mode !== 'curtain' && pts.length >= 2) {
          workPts = [pts[0].clone()];
          for (let i = 1; i < pts.length; i++) {
            const p0 = pts[i - 1], p1 = pts[i];
            const segLen = p0.distanceTo(p1);
            const divs = Math.max(1, Math.ceil(segLen / 0.09));
            for (let d = 1; d <= divs; d++) {
              workPts.push(p0.clone().lerp(p1, d / divs));
            }
          }
        }

        // For hanging curtains, establish ONE consistent exterior wall-plane reference depth across header & all strands
        let curtainRefDepth = fixedPlaneDepth;
        if (mode === 'curtain' && curtainRefDepth == null && workPts.length > 0) {
          let maxHitDepth = -Infinity;
          for (let i = 0; i < workPts.length; i++) {
            const pr = probeLocal(workPts[i], defN, extraOffset);
            if (pr.hit) {
              const d = pr.point.dot(defN);
              if (d > maxHitDepth) maxHitDepth = d;
            }
          }
          curtainRefDepth = Number.isFinite(maxHitDepth) ? maxHitDepth : workPts[0].dot(defN);
        }

        const outPts = [];
        const outNorms = [];
        const searchSteps = [0.14, 0.28, 0.44, 0.62, 0.82, 1.05, 1.32];
        let baseWallDepth = null;

        for (let i = 0; i < workPts.length; i++) {
          const raw = workPts[i].clone();
          const prevPt = i > 0 ? outPts[i - 1] : null;
          const prevN = i > 0 ? outNorms[i - 1] : defN;
          let res = probeLocal(raw, defN, extraOffset);

          if (mode === 'curtain') {
            // Keep curtain strictly parallel to the exterior wall plane (never dive into recessed windows or skew)
            const targetDepth = curtainRefDepth + extraOffset + Math.min(0.012, Math.max(-0.008, (raw.dot(defN) - workPts[0].dot(defN)) * 0.35));
            const aligned = raw.clone();
            aligned.addScaledVector(defN, targetDepth - aligned.dot(defN));
            outPts.push(aligned);
            outNorms.push(defN.clone());
            continue;
          }

          if (!res.hit) {
            const prefSign = prevPt ? ((prevPt.dot(sideAxis) >= raw.dot(sideAxis)) ? 1 : -1) : 1;
            const signs = [prefSign, -prefSign];
            for (let si = 0; si < searchSteps.length && !res.hit; si++) {
              const dist = searchSteps[si];
              for (let di = 0; di < signs.length && !res.hit; di++) {
                const cand = raw.clone().addScaledVector(sideAxis, signs[di] * dist);
                const tryHit = probeLocal(cand, defN, extraOffset);
                if (tryHit.hit) {
                  // 稍微往实墙内侧再收 0.04m，避免紧贴窗洞边缘探出
                  const inward = cand.clone().addScaledVector(sideAxis, signs[di] * 0.045);
                  const innerHit = probeLocal(inward, defN, extraOffset);
                  res = innerHit.hit ? innerHit : tryHit;
                }
              }
            }
          }

          if (res.hit) {
            const depth = res.point.dot(defN);
            if (baseWallDepth == null) baseWallDepth = depth;
            // If hitting a protruding horizontal cornice (>3cm outward from base wall), push an extra 2.4cm out so tube radius clears the ledge cleanly
            if (depth - baseWallDepth > 0.03) {
              res.point.addScaledVector(defN, 0.024);
            }
            outPts.push(res.point);
            outNorms.push(res.normal);
          } else {
            // 攀墙藤若已爬出实墙顶缘或断墙尽头，在上一有效点处自然收束轻垂，绝不伸向空中
            if (prevPt) {
              const droop = prevPt.clone()
                .addScaledVector(sideAxis, (i % 2 === 0 ? 1 : -1) * 0.035)
                .addScaledVector(prevN, 0.016);
              droop.y -= 0.035;
              outPts.push(droop);
              outNorms.push(prevN.clone());
            } else {
              outPts.push(raw);
              outNorms.push(defN.clone());
            }
          }
        }

        // Anti-cornice-clipping shoulder pass: if a point steps out onto a cornice, lift its immediate neighbor by 2cm outward so CatmullRom spline doesn't cut the ledge corner
        if (mode !== 'curtain' && outPts.length >= 3) {
          const depths = outPts.map(p => p.dot(defN));
          for (let i = 1; i < outPts.length - 1; i++) {
            const maxNbr = Math.max(depths[i - 1], depths[i + 1]);
            if (maxNbr - depths[i] > 0.045) {
              outPts[i].addScaledVector(defN, (maxNbr - depths[i]) * 0.85);
            }
          }
        }

        const normalFn = (_p, u = 0) => {
          if (!outNorms.length) return defN;
          const idx = clamp(Math.round(u * (outNorms.length - 1)), 0, outNorms.length - 1);
          return outNorms[idx];
        };
        return { pts: outPts, normals: outNorms, normalFn };
      };

      return { probeLocal, snapPath };
    })();

    const primaryAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
    const secondaryAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
    const rootletAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
    const leafAcc = { pos: [], pivot: [], uv: [], col: [], sway: [], drop: [], idx: [] };
    const flowerAcc = { pos: [], pivot: [], col: [], sway: [] };

    const mainTile = Math.floor(rn() * 3);
    const flowerPalettes = [
      [0xf0a2ae, 0xf7c9d1, 0xfaf0e8],
      [0xf8edc6, 0xfbf6e4, 0xeed99e],
      [0xb8aae6, 0xd4c9f2, 0xf2ecfc],
    ];
    const flPalette = flowerPalettes[Math.floor(rn() * flowerPalettes.length)];
    const berryPalette = [0xbe3f3a, 0x9b312f, 0x7a3447];

    // 强化 weathering 对叶片密度的剧烈影响：
    //   常规变体：0% -> 100% 茂密；50% -> 62%；100% -> 仅剩 14% 枯残叶
    //   witheredLattice：0% -> 46% 枯藤萌新绿；50% -> 20% 深秋残叶；100% -> 仅 3% 彻底干枯骨架
    const calcLeafDensityScale = () => {
      if (isWitheredVar) {
        return clamp(0.46 * Math.pow(1.0 - effW, 1.55) + 0.03, 0.03, 0.48);
      }
      return clamp(1.0 - Math.pow(effW, 1.35) * 0.86, 0.14, 1.0);
    };
    const globalDensityScale = calcLeafDensityScale();

    const populateFoliageAlongCurve = (crv, optsF) => {
      const {
        count,
        uStart = 0.06,
        uEnd = 0.96,
        sizeBase = 0.165,
        wallNormalFn,
        swayFn,
        isSecondary = false,
        heightMin = 0,
        heightSpan = 2.2,
      } = optsF;

      // 三渲二微缩减面：藤叶节点与重叠双叶精简，单叶 +14% 宽幅补偿保持冠层蓬松度
      const rawCnt = count * globalDensityScale * 0.46;
      const actualCount = rawCnt < 1.0 ? (rn() < rawCnt ? 1 : 0) : Math.round(rawCnt);
      if (actualCount <= 0) return;

      for (let i = 0; i < actualCount; i++) {
        const u = uStart + ((i + 0.12 + rn() * 0.76) / actualCount) * (uEnd - uStart);
        const p = crv.getPoint(u);
        const tan = crv.getTangent(u).normalize();
        const wNorm = wallNormalFn(p, u).clone().normalize();
        const stemBranchW = swayFn ? swayFn(u) : 0.08;
        const waveCoord = _calcWaveCoord(p);

        const sideAxis = new T.Vector3().crossVectors(tan, wNorm);
        if (sideAxis.lengthSq() < 1e-4) sideAxis.set(1, 0, 0);
        sideAxis.normalize();

        // 高风化时不再双叶叠簇，更显稀疏萧瑟
        const doubleChance = isWitheredVar ? 0.0 : (isSecondary ? 0.28 : 0.40) * (1.0 - effW * 0.85);
        const clusterNum = rn() < doubleChance ? 2 : 1;

        for (let k = 0; k < clusterNum; k++) {
          const sign = ((i + k) % 2 === 0) ? 1 : -1;
          const heightRatio = clamp((p.y - heightMin) / Math.max(0.2, heightSpan), 0, 1);

          const taperSz = isCurtain
            ? (1.14 - u * 0.42)
            : (0.88 + Math.sin(u * Math.PI) * 0.34 - u * 0.24);
          const dryProb = isWitheredVar ? clamp(0.18 + effW * 0.82, 0.18, 1.0) : clamp(effW * 0.85, 0, 0.95);
          const isDry = rn() < dryProb;
          const layerScale = k === 0 ? 1.0 : 0.74;
          const sz = sizeBase * 1.24 * taperSz * layerScale * (0.85 + rn() * 0.32) * (isDry ? (0.88 - effW * 0.14) : 1.0);

          const normalLift = isCurtain ? (0.28 + k * 0.16 + rn() * 0.24) : (0.20 + k * 0.14 + rn() * 0.18);
          const outDir = sideAxis.clone().multiplyScalar(sign * (0.52 + rn() * 0.48))
            .addScaledVector(wNorm, normalLift)
            .addScaledVector(tan, isCurtain ? (0.34 + rn() * 0.32) : (0.16 + (rn() - 0.45) * 0.38));
          outDir.y -= isCurtain ? (0.36 + rn() * 0.22) : (0.14 + (isDry ? 0.24 : 0.06));
          outDir.normalize();

          const anchor = p.clone();
          const tileIdx = isDry ? 3 : (rn() < 0.68 ? mainTile : ((mainTile + 1 + Math.floor(rn() * 2)) % 3));
          const leafColor = _pickVineLeafColor(rn, effW, heightRatio, isDry);
          const curl = (isDry ? 0.68 : 0.18) + effW * 0.36;

          // 随机抽取部分叶片赋予“风吹脱落 + 缓慢嫩芽再生”生命周期（枯叶与高风化更易落叶）
          const dropPickProb = clamp(0.18 + (isDry ? 0.16 : 0.0) + effW * 0.18, 0.18, 0.52);
          let dropParams = [0.0, 16.0, 0.0];
          if (rn() < dropPickProb) {
            // 触发风力阈值：部分枯叶微风(0.14)就会偶发飘落，大部分在细雨/强风(0.30~0.72)脱落
            const thresh = isDry ? (0.14 + rn() * 0.42) : (0.32 + rn() * 0.45);
            const period = 11.0 + rn() * 14.0;
            const phOff = rn();
            dropParams = [thresh, period, phOff];
          }

          _pushCurvedAtlasLeaf(leafAcc, anchor, outDir, wNorm, sz, leafColor, tileIdx, curl, stemBranchW, waveCoord, dropParams);

          // 花朵（低中风化绽放）与浆果（中高风化点缀，极高风化 90%+ 渐凋零）
          if (k === 0 && effW < 0.92) {
            const flowerChance = isWitheredVar
              ? (effW < 0.35 ? 0.10 : 0.14 * (1.0 - (effW - 0.35) * 0.8))
              : (isSecondary ? 0.14 : 0.08) * (1.0 - effW * 0.45);
            if (rn() < flowerChance) {
              const flCenter = anchor.clone().addScaledVector(outDir, sz * 0.30).addScaledVector(wNorm, 0.026);
              if ((effW > 0.48 || (isWitheredVar && effW > 0.28)) && rn() < 0.72) {
                const bHex = berryPalette[Math.floor(rn() * berryPalette.length)];
                const bCnt = 2 + Math.floor(rn() * 2);
                for (let b = 0; b < bCnt; b++) {
                  const bp = flCenter.clone().add(V((rn() - 0.5) * 0.030, -b * 0.016, (rn() - 0.5) * 0.022));
                  _pushVineBerry(flowerAcc, anchor, bp, 0.015 + rn() * 0.006, bHex, stemBranchW, waveCoord);
                }
              } else if (effW < 0.58) {
                const flHex = flPalette[Math.floor(rn() * flPalette.length)];
                const isBud = u > 0.78 || rn() < 0.28;
                const flNorm = wNorm.clone().multiplyScalar(0.82).addScaledVector(outDir, 0.42).normalize();
                _pushVineFlower(flowerAcc, anchor, flCenter, flNorm, 0.039 + rn() * 0.016, flHex, stemBranchW, waveCoord, isBud);
              }
            }
          }
        }
      }
    };

    const addWallRootlets = (crv, wallNormalFn, swayFn, count, maxDepth = 0.045) => {
      const useCount = Math.max(1, Math.round(count * 0.55));
      for (let i = 0; i < useCount; i++) {
        const u = 0.07 + (i / Math.max(1, useCount)) * 0.78 + (rn() - 0.5) * 0.04;
        const uc = clamp(u, 0.05, 0.90);
        const p = crv.getPoint(uc);
        const tan = crv.getTangent(uc).normalize();
        const wN = wallNormalFn(p, uc).clone().normalize();
        const baseW = swayFn ? swayFn(uc) : 0;
        const sideA = new T.Vector3().crossVectors(tan, wN);
        if (sideA.lengthSq() < 1e-4) sideA.set(1, 0, 0);
        sideA.normalize();

        const clawCnt = 1 + Math.floor(rn() * 2);
        for (let c = 0; c < clawCnt; c++) {
          const sgn = c % 2 === 0 ? 1 : -1;
          const reach = 0.048 + rn() * 0.055;
          const p0 = p.clone();
          const p1 = p.clone()
            .addScaledVector(wN, -maxDepth * 0.48)
            .addScaledVector(sideA, sgn * reach * 0.55)
            .addScaledVector(tan, (rn() - 0.5) * 0.04);
          const p2 = p.clone()
            .addScaledVector(wN, -maxDepth)
            .addScaledVector(sideA, sgn * reach)
            .addScaledVector(tan, (rn() - 0.5) * 0.06);
          _pushTaperedTube(rootletAcc, new T.CatmullRomCurve3([p0, p1, p2]), 3, 3, (t) => mix(0.0056, 0.0018, t), (t) => baseW * (1 - t), 4.0, false);
        }
      }
    };

    const addSpiralTendril = (origin, baseDir, outNormal, baseW) => {
      const f = baseDir.clone().normalize();
      const s = new T.Vector3().crossVectors(f, outNormal);
      if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
      s.normalize();
      const n = new T.Vector3().crossVectors(s, f).normalize();

      const pts = [];
      const len = 0.14 + rn() * 0.12;
      const turns = 1.6 + rn() * 0.9;
      for (let k = 0; k <= 7; k++) {
        const t = k / 7;
        const ang = t * TAU * turns;
        const rad = (0.012 + t * 0.018) * (1 - t * 0.35);
        pts.push(origin.clone()
          .addScaledVector(f, t * len)
          .addScaledVector(s, Math.cos(ang) * rad)
          .addScaledVector(n, Math.sin(ang) * rad + t * 0.025));
      }
      _pushTaperedTube(rootletAcc, new T.CatmullRomCurve3(pts), 4, 2, (u) => mix(0.0036, 0.0017, u), (u) => baseW + u * 0.32, 5.0, false);
    };

    // 真·连根抓地板根（直接从每条主藤本体下部无缝分叉，沿曲线缓缓扎入泥土，零断裂！）
    const addTrunkRootFlares = (crv, r0, wallNormalFn, swayFn) => {
      const flareCnt = 2 + (rn() < 0.55 ? 1 : 0);
      for (let f = 0; f < flareCnt; f++) {
        const uAttach = 0.045 + rn() * 0.055;
        const pAttach = crv.getPoint(uAttach);
        const wN = wallNormalFn(pAttach, uAttach).clone().normalize();
        const side = new T.Vector3().crossVectors(UP, wN);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize();
        const baseW = swayFn ? swayFn(uAttach) : 0.03;

        // 沿墙角两侧与前方自然散开抓地
        const spreadSign = f === 0 ? -1 : (f === 1 ? 1 : (rn() < 0.5 ? -0.35 : 0.35));
        const sideReach = spreadSign * (0.09 + rn() * 0.12);
        const outReach = 0.07 + rn() * 0.11;

        const p0 = pAttach.clone();
        const p1 = pAttach.clone()
          .addScaledVector(side, sideReach * 0.42)
          .addScaledVector(wN, outReach * 0.38);
        p1.y = pAttach.y * 0.46;
        const p2 = pAttach.clone()
          .addScaledVector(side, sideReach * 0.82)
          .addScaledVector(wN, outReach * 0.80);
        p2.y = 0.022 + rn() * 0.014;
        const p3 = pAttach.clone()
          .addScaledVector(side, sideReach * 1.15)
          .addScaledVector(wN, outReach * 1.12);
        p3.y = 0.002; // 轻柔没入泥土表面

        const rCrv = new T.CatmullRomCurve3([p0, p1, p2, p3]);
        // 与主藤共用 primaryAcc 与 stemMat，材质无缝一体！
        _pushTaperedTube(primaryAcc, rCrv, 4, 4, (u) => mix(r0 * 0.72, 0.0045, Math.pow(u, 0.78)), (u) => baseW * (1.0 - u), 3.0, false);

        // 末端再派生 1 根贴地细根须
        if (rn() < 0.75) {
          const tEnd = rCrv.getPoint(0.72);
          const subDir = side.clone().multiplyScalar(spreadSign * 0.06 + (rn() - 0.5) * 0.05)
            .addScaledVector(wN, 0.05 + rn() * 0.06);
          const s1 = tEnd.clone().addScaledVector(subDir, 0.55); s1.y = 0.012;
          const s2 = tEnd.clone().add(subDir); s2.y = 0.001;
          _pushTaperedTube(rootletAcc, new T.CatmullRomCurve3([tEnd, s1, s2]), 3, 3, (u) => mix(0.007, 0.0022, u), () => 0, 4.0, false);
        }
      }
    };

    // 程序化墙角缝隙泥土床 + 不规则青苔斑块 + 碎石砾（自动包覆所有主藤根脚）
    const buildProceduralSoilBed = (anchorPts) => {
      if (!anchorPts.length) return;
      let minX = Infinity, maxX = -Infinity, avgZ = 0;
      for (const p of anchorPts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        avgZ += p.z;
      }
      avgZ /= anchorPts.length;
      const cx = (minX + maxX) * 0.5;
      const spanX = Math.max(0.28, (maxX - minX) * 0.58 + 0.18);

      // 1) 主腐殖土缝隙土丘（低矮自然起伏、紧贴墙角地面）
      const soilGeo = _buildOrganicMoundGeo(spanX, 0.052 + rn() * 0.018, 0.17 + rn() * 0.05, rn, 3, 8);
      const soilM = mesh(soilGeo, soilMat, rootletsG, false, true);
      soilM.position.set(cx, 0.0, avgZ + 0.05);

      // 每个主藤脚下叠加一团略微隆起的护根小土包，把主藤底部与板根严实包住
      for (const ap of anchorPts) {
        const subGeo = _buildOrganicMoundGeo(0.11 + rn() * 0.05, 0.044 + rn() * 0.020, 0.09 + rn() * 0.04, rn, 2, 6);
        const subM = mesh(subGeo, soilMat, rootletsG, false, true);
        subM.position.set(ap.x + (rn() - 0.5) * 0.03, 0.0, ap.z + 0.03);
      }

      // 2) 不规则程序化青苔斑块（高风化时面积缩减并泛枯黄）
      const mossScale = clamp(1.0 - effW * 0.45, 0.45, 1.0);
      const mossCnt = 3 + Math.floor(rn() * 3);
      for (let m = 0; m < mossCnt; m++) {
        const refP = anchorPts[m % anchorPts.length];
        const mx = refP.x + (rn() - 0.5) * 0.24;
        const mz = refP.z + 0.04 + rn() * 0.10;
        const mGeo = _buildOrganicMoundGeo((0.08 + rn() * 0.07) * mossScale, (0.022 + rn() * 0.016) * mossScale, (0.06 + rn() * 0.05) * mossScale, rn, 2, 6);
        const mObj = mesh(mGeo, m % 2 === 0 ? mossMatA : mossMatB, rootletsG, false, true);
        mObj.position.set(mx, 0.008 + rn() * 0.010, mz);
      }

      // 3) 墙角碎石/水泥碎渣（4-6 颗随机棱角低面石块）
      const pebbleGeo = new T.DodecahedronGeometry(1, 0);
      const pebCnt = 4 + Math.floor(rn() * 3);
      for (let i = 0; i < pebCnt; i++) {
        const px = cx + (rn() - 0.5) * spanX * 1.6;
        const pz = avgZ + 0.06 + rn() * 0.15;
        const sc = 0.014 + rn() * 0.020;
        const pm = mesh(pebbleGeo, pebbleMat, rootletsG, false, true);
        pm.position.set(px, sc * 0.42, pz);
        pm.scale.set(sc * (0.9 + rn() * 0.6), sc * (0.55 + rn() * 0.35), sc * (0.8 + rn() * 0.5));
        pm.rotation.set(rn() * TAU, rn() * TAU, rn() * TAU);
      }
    };

    // ========================================================================
    // 变体分支构建
    // ========================================================================
    if (isBlossom) {
      // blossomCascade：高饱和花簇攀墙 / 电线垂挂 / 断桥悬垂（复用 512 叶片图集 + 3D 柔弧弯曲叶 + 密集 3D 立体花簇 + GPU 风动）
      const customFace = opts.face
        ? (Array.isArray(opts.face) ? V(opts.face[0], opts.face[1], opts.face[2]) : opts.face.clone()).normalize()
        : V(0.14, 0.22, 1.0).normalize();
      const wallN = () => customFace;
      const rosePal = ANIME_FOLIAGE_PALETTE.blossom;
      const hasCustomPts = Array.isArray(opts.points) && opts.points.length >= 2;
      const strandList = hasCustomPts
        ? [{ pts: opts.points.map(p => V(p[0], p[1], p[2])), r0: opts.r0 ?? 0.020, r1: opts.r1 ?? 0.0045 }]
        : [
            { pts: [V(-0.36, 0.0, 0.02), V(-0.22, 0.62, 0.05), V(-0.42, 1.28, 0.04), V(-0.14, 1.92, 0.06), V(-0.30, 2.42, 0.05)], r0: 0.022, r1: 0.0045 },
            { pts: [V(0.06, 0.0, 0.02), V(0.24, 0.58, 0.04), V(-0.04, 1.22, 0.06), V(0.28, 1.88, 0.05), V(0.08, 2.48, 0.06)], r0: 0.024, r1: 0.0050 },
            { pts: [V(0.42, 0.0, 0.02), V(0.30, 0.52, 0.05), V(0.52, 1.12, 0.04), V(0.32, 1.72, 0.06), V(0.48, 2.24, 0.05)], r0: 0.019, r1: 0.0040 },
          ];
      const bloomProb = clamp((opts.flowerDensity ?? 0.56) * (1.0 - effW * 0.50), 0.14, 0.92);
      const baseAnchors = [];

      for (let s = 0; s < strandList.length; s++) {
        const st = strandList[s];
        const isHanging = st.pts[st.pts.length - 1].y < st.pts[0].y;
        const snapped = surfaceSolver ? surfaceSolver.snapPath(st.pts, customFace, isHanging ? 'curtain' : 'climb', 0.004) : null;
        const usedPts = snapped ? snapped.pts : st.pts;
        const usedWallN = snapped ? snapped.normalFn : wallN;
        const crv = new T.CatmullRomCurve3(usedPts);
        const len = Math.max(0.4, crv.getLength());
        const sSway = (u) => isHanging ? (0.08 + Math.pow(u, 1.25) * 0.72) : (0.04 + Math.pow(u, 1.35) * 0.36);
        _pushTaperedTube(primaryAcc, crv, Math.max(6, Math.round(len * 5)), 5, (u) => mix(st.r0, st.r1, u), sSway, 2.8, true);
        if (!hasCustomPts) {
          baseAnchors.push(usedPts[0]);
          if (allowSoilBed) addTrunkRootFlares(crv, st.r0, usedWallN, sSway);
          addWallRootlets(crv, usedWallN, sSway, 4, 0.024);
        }
        const leafCnt = Math.max(10, Math.round(len * (opts.leafDensity ?? 9.5)));
        populateFoliageAlongCurve(crv, {
          count: leafCnt,
          uStart: 0.05,
          uEnd: 0.96,
          sizeBase: opts.width ?? 0.155,
          wallNormalFn: usedWallN,
          swayFn: sSway,
          heightMin: Math.min(st.pts[0].y, st.pts[st.pts.length - 1].y),
          heightSpan: Math.max(0.5, Math.abs(st.pts[st.pts.length - 1].y - st.pts[0].y)),
        });
        // 密集 3D 立体樱花粉花簇（高明度大花团 + 花蕊 + GPU 同步摆动，远景视觉锚点清晰）
        const flNodes = Math.max(6, Math.round(len * 6.0));
        for (let fi = 0; fi < flNodes; fi++) {
          if (rn() > bloomProb) continue;
          const u = 0.08 + (fi / flNodes) * 0.86 + (rn() - 0.5) * 0.03;
          const pt = crv.getPoint(clamp(u, 0.04, 0.97));
          const tan = crv.getTangent(clamp(u, 0.04, 0.97)).normalize();
          const side = new T.Vector3().crossVectors(tan, customFace);
          if (side.lengthSq() < 1e-4) side.set(1, 0, 0); else side.normalize();
          const sw = sSway(u);
          const clusterN = effW > 0.72 ? 1 : (1 + (rn() < 0.45 ? 1 : 0));
          for (let ci = 0; ci < clusterN; ci++) {
            const off = side.clone().multiplyScalar((rn() - 0.5) * 0.16)
              .addScaledVector(customFace, 0.042 + rn() * 0.040)
              .add(V(0, (rn() - 0.5) * 0.09, 0));
            const fPos = pt.clone().add(off);
            const fNorm = customFace.clone().add(V((rn() - 0.5) * 0.35, (rn() - 0.3) * 0.35, (rn() - 0.5) * 0.35)).normalize();
            const fCol = rosePal[Math.floor(rn() * rosePal.length)];
            _pushVineFlower(flowerAcc, pt, fPos, fNorm, 0.072 + rn() * 0.038, fCol, sw, _calcWaveCoord(fPos), rn() < 0.14);
          }
        }
        // 侧生细枝与卷须
        const subCnt = Math.max(2, Math.min(5, Math.round(len * 1.6)));
        for (let b = 0; b < subCnt; b++) {
          const uB = clamp(0.18 + (b / subCnt) * 0.68, 0.12, 0.86);
          const pB = crv.getPoint(uB);
          const tanB = crv.getTangent(uB).normalize();
          const sideB = new T.Vector3().crossVectors(tanB, customFace);
          if (sideB.lengthSq() < 1e-4) sideB.set(1, 0, 0); else sideB.normalize();
          const sgn = (b + s) % 2 === 0 ? 1 : -1;
          const bLen = 0.22 + rn() * 0.24;
          const bCrv = new T.CatmullRomCurve3([
            pB.clone(),
            pB.clone().addScaledVector(sideB, sgn * bLen * 0.52).addScaledVector(customFace, 0.045).add(V(0, isHanging ? -0.08 : 0.06, 0)),
            pB.clone().addScaledVector(sideB, sgn * bLen).addScaledVector(customFace, 0.06).add(V(0, isHanging ? -0.20 : -0.06, 0)),
          ]);
          const bSway = (u) => sSway(uB) + Math.pow(u, 1.3) * 0.42;
          _pushTaperedTube(secondaryAcc, bCrv, 4, 3, (u) => mix(0.0085, 0.0020, u), bSway, 3.2, true);
          populateFoliageAlongCurve(bCrv, { count: 6, uStart: 0.10, uEnd: 0.94, sizeBase: 0.128, wallNormalFn: usedWallN, swayFn: bSway, isSecondary: true });
          if (rn() < 0.72) addSpiralTendril(bCrv.getPoint(0.95), bCrv.getTangent(0.95), usedWallN(bCrv.getPoint(0.95), 0.95), bSway(0.95));
        }
      }
      if (hasCustomPts) {
        root.userData.hkGroundExempt = { reason: 'wall_or_wire_mounted', note: '自定义路径攀墙/悬垂花簇藤蔓' };
      } else if (allowSoilBed) {
        buildProceduralSoilBed(baseAnchors);
      }
    } else if (isCurtain) {
      const topY = 2.18;
      const spanW = opts.spanWidth != null ? opts.spanWidth : 1.54;
      const defaultWallN = V(0, 0, 1);

      const rawHeaderPts = [];
      for (let k = 0; k <= 8; k++) {
        const f = k / 8;
        const hx = (f - 0.5) * spanW;
        const endDrop = Math.pow(Math.abs(f - 0.5) * 2, 2.4) * 0.032;
        const wave = Math.sin(f * Math.PI * 2.5 + seed) * 0.012;
        rawHeaderPts.push(V(hx, topY - endDrop + wave, 0.010 + Math.cos(f * 5.0 + seed) * 0.005));
      }
      const snappedHeader = surfaceSolver ? surfaceSolver.snapPath(rawHeaderPts, defaultWallN, 'curtain', 0) : null;
      const headerPts = snappedHeader ? snappedHeader.pts : rawHeaderPts;
      const headerPlaneDepth = headerPts.length ? headerPts[0].dot(defaultWallN) : 0.015;
      const headerWallN = snappedHeader ? snappedHeader.normalFn : (() => defaultWallN);
      const headerCrv = new T.CatmullRomCurve3(headerPts);
      const headerSway = (u) => 0.04 + Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.14;
      _pushTaperedTube(primaryAcc, headerCrv, 10, 5, (u) => 0.0055 + Math.sin(u * Math.PI) * 0.019, headerSway, 2.5, true);
      populateFoliageAlongCurve(headerCrv, { count: 22, uStart: 0.04, uEnd: 0.96, sizeBase: 0.165, wallNormalFn: headerWallN, swayFn: headerSway, heightMin: 0.4, heightSpan: 1.9 });

      const strandCnt = 7 + (rn() < 0.5 ? 1 : 0);
      for (let s = 0; s < strandCnt; s++) {
        const fSpan = (s + 0.5) / strandCnt;
        const uHeader = 0.06 + fSpan * 0.88;
        const anchor = headerCrv.getPoint(uHeader);
        const hW = headerSway(uHeader);
        const archFactor = 0.62 + Math.sin(fSpan * Math.PI) * 0.45;
        const dropLen = (1.05 + rn() * 0.92) * archFactor;
        const rawPts = [];
        const swayPhase = seed * 0.5 + s * 0.65;
        for (let k = 0; k <= 6; k++) {
          const f = k / 6;
          const x = anchor.x + Math.sin(f * 5.2 + swayPhase) * (0.042 + f * 0.052);
          const y = anchor.y - f * dropLen;
          const z = anchor.z + 0.010 + Math.cos(f * 3.8 + swayPhase) * 0.010 + f * 0.010;
          rawPts.push(V(x, y, z));
        }
        const snappedStrand = surfaceSolver ? surfaceSolver.snapPath(rawPts, defaultWallN, 'curtain', 0.004, headerPlaneDepth) : null;
        const pts = snappedStrand ? snappedStrand.pts : rawPts;
        const strandWallN = snappedStrand ? snappedStrand.normalFn : (() => defaultWallN);
        const crv = new T.CatmullRomCurve3(pts);
        const rBase = 0.014 + rn() * 0.005;
        const strandSway = (u) => hW + Math.pow(u, 1.35) * 1.05;
        _pushTaperedTube(primaryAcc, crv, 8, 4, (u) => {
          const nodeBump = 1.0 + Math.pow(Math.abs(Math.sin(u * Math.PI * 5)), 6) * 0.14;
          return mix(rBase, 0.0028, Math.pow(u, 0.82)) * nodeBump;
        }, strandSway, 3.0, true);

        populateFoliageAlongCurve(crv, {
          count: Math.round(13 + dropLen * 8),
          uStart: 0.05,
          uEnd: 0.95,
          sizeBase: 0.155,
          wallNormalFn: strandWallN,
          swayFn: strandSway,
          heightMin: topY - 2.1,
          heightSpan: 2.1,
        });

        if (rn() < 0.60) {
          const subStart = 0.16 + rn() * 0.24;
          const subLen = dropLen * (0.45 + rn() * 0.34);
          const subBase = crv.getPoint(subStart);
          const baseW = strandSway(subStart);
          const rawSubPts = [];
          const dirX = (s % 2 === 0 ? 1 : -1) * (0.08 + rn() * 0.08);
          for (let k = 0; k <= 4; k++) {
            const f = k / 4;
            rawSubPts.push(V(
              subBase.x + dirX * f + Math.sin(f * 5.4 + s) * 0.036,
              subBase.y - f * subLen,
              subBase.z + 0.010 + Math.cos(f * 4.2 + s) * 0.008
            ));
          }
          const snappedSub = surfaceSolver ? surfaceSolver.snapPath(rawSubPts, defaultWallN, 'curtain', 0.008, headerPlaneDepth) : null;
          const subPts = snappedSub ? snappedSub.pts : rawSubPts;
          const subWallN = snappedSub ? snappedSub.normalFn : strandWallN;
          const subCrv = new T.CatmullRomCurve3(subPts);
          const subSway = (u) => baseW + Math.pow(u, 1.2) * 0.78;
          _pushTaperedTube(secondaryAcc, subCrv, 5, 3, (u) => mix(0.008, 0.0022, u), subSway, 3.6, true);
          populateFoliageAlongCurve(subCrv, {
            count: 8,
            uStart: 0.10,
            uEnd: 0.94,
            sizeBase: 0.130,
            wallNormalFn: subWallN,
            swayFn: subSway,
            isSecondary: true,
            heightMin: topY - 2.1,
            heightSpan: 2.1,
          });
          addSpiralTendril(subCrv.getPoint(0.95), subCrv.getTangent(0.95), subWallN(subCrv.getPoint(0.95), 0.95), subSway(0.95));
        }

        if (s % 2 === 0) addWallRootlets(crv, strandWallN, strandSway, 2, 0.024);
      }
    } else if (isCorner) {
      const cornerWallNormal = (p) => (p.x >= 0 ? V(0.7071, 0, 0.7071) : V(-0.7071, 0, 0.7071));
      const projectToCorner = (sDist, y, lift) => {
        const absS = Math.abs(sDist);
        const sgn = sDist >= 0 ? 1 : -1;
        const wx = sgn * absS * 0.7071;
        const wz = -absS * 0.7071;
        const n = sgn > 0 ? V(0.7071, 0, 0.7071) : V(-0.7071, 0, 0.7071);
        return V(wx + n.x * lift, y, wz + n.z * lift);
      };

      const trunkConfigs = [
        { sStart: -0.06, sMid: 0.24,  sEnd: 0.78,  climb: 2.18, r0: 0.028 },
        { sStart: 0.05,  sMid: -0.28, sEnd: -0.76, climb: 2.02, r0: 0.026 },
        { sStart: 0.00,  sMid: 0.14,  sEnd: -0.22, climb: 2.34, r0: 0.023 },
      ];
      const baseAnchors = [];
      trunkConfigs.forEach((cfg, idx) => {
        const pts = [];
        for (let k = 0; k <= 8; k++) {
          const f = k / 8;
          const sBase = (1 - f) * (1 - f) * cfg.sStart + 2 * (1 - f) * f * cfg.sMid + f * f * cfg.sEnd;
          const sDist = sBase + Math.sin(f * 6.2 + idx * 1.9 + seed) * 0.16;
          const tipArch = f > 0.80 ? -Math.pow((f - 0.80) / 0.20, 2) * 0.18 : 0;
          const y = f * cfg.climb + tipArch;
          const lift = 0.024 + Math.sin(f * 4.2 + idx) * 0.010 + (f > 0.82 ? (f - 0.82) * 0.16 : 0);
          pts.push(projectToCorner(sDist, y, lift));
        }
        const crv = new T.CatmullRomCurve3(pts);
        baseAnchors.push(pts[0].clone());
        const trunkSway = (u) => 0.035 + u * 0.16 + Math.pow(Math.max(0, u - 0.55) / 0.45, 1.8) * 0.30;
        _pushTaperedTube(primaryAcc, crv, 7, 4, (u) => {
          const baseFlare = u < 0.12 ? 1.0 + (0.12 - u) * 2.0 : 1.0;
          return mix(cfg.r0, 0.0032, Math.pow(u, 0.80)) * baseFlare;
        }, trunkSway, 2.4, true);

        if (allowSoilBed) addTrunkRootFlares(crv, cfg.r0, cornerWallNormal, trunkSway);
        addWallRootlets(crv, cornerWallNormal, trunkSway, 5, 0.024);
        populateFoliageAlongCurve(crv, {
          count: 22,
          uStart: 0.07,
          uEnd: 0.96,
          sizeBase: 0.168,
          wallNormalFn: cornerWallNormal,
          swayFn: trunkSway,
          heightMin: 0,
          heightSpan: 2.3,
        });

        for (let b = 0; b < 3; b++) {
          const uB = 0.20 + b * 0.24 + (rn() - 0.5) * 0.06;
          const pB = crv.getPoint(uB);
          const baseW = trunkSway(uB);
          const curS = (pB.x >= 0 ? 1 : -1) * Math.hypot(pB.x, pB.z);
          const dirSign = (b % 2 === 0 ? 1 : -1) * (idx === 1 ? -1 : 1);
          const bPts = [pB.clone()];
          for (let k = 1; k <= 4; k++) {
            const f = k / 4;
            const ns = curS + dirSign * f * (0.38 + rn() * 0.28);
            const ny = pB.y + Math.sin(f * Math.PI * 0.72) * (0.28 + rn() * 0.22) - f * f * 0.16;
            bPts.push(projectToCorner(ns, ny, 0.024 + f * 0.032));
          }
          const bCrv = new T.CatmullRomCurve3(bPts);
          const bSway = (u) => baseW + Math.pow(u, 1.3) * 0.52;
          _pushTaperedTube(secondaryAcc, bCrv, 3, 3, (u) => mix(0.0105, 0.0024, u), bSway, 3.4, true);
          populateFoliageAlongCurve(bCrv, {
            count: 10,
            uStart: 0.10,
            uEnd: 0.95,
            sizeBase: 0.142,
            wallNormalFn: cornerWallNormal,
            swayFn: bSway,
            isSecondary: true,
            heightMin: 0,
            heightSpan: 2.3,
          });
          if (rn() < 0.75) {
            addSpiralTendril(bCrv.getPoint(0.95), bCrv.getTangent(0.95), cornerWallNormal(bCrv.getPoint(0.95)), bSway(0.95));
          }
        }
      });
      if (allowSoilBed) buildProceduralSoilBed(baseAnchors);
    } else {
      const defaultWallN = V(0, 0, 1);
      const trunkCnt = isWitheredVar ? 4 : 3;

      const mainCurves = [];
      const mainSways = [];
      const mainWallNs = [];
      const baseAnchors = [];
      for (let s = 0; s < trunkCnt; s++) {
        const lane = s - (trunkCnt - 1) * 0.5;
        const climb = (isWitheredVar ? 1.90 : 2.12) + rn() * 0.36;
        const rawPts = [];
        const phase = seed * 0.5 + s * 1.15;
        const tipLean = (lane === 0 ? (rn() < 0.5 ? 1 : -1) : Math.sign(lane)) * (0.28 + rn() * 0.18);

        for (let k = 0; k <= 8; k++) {
          const f = k / 8;
          const xBase = lane * (0.13 + Math.sin(f * Math.PI * 0.65) * 0.36);
          const sWave = Math.sin(f * 5.8 + phase) * (0.14 + Math.sin(f * Math.PI) * 0.11);
          const tipSpread = Math.pow(f, 2.2) * tipLean;
          const x = xBase + sWave + tipSpread;
          const tipDroop = f > 0.78 ? -Math.pow((f - 0.78) / 0.22, 2) * (0.14 + rn() * 0.06) : 0;
          const y = f * climb + tipDroop;
          const z = 0.014 + Math.sin(f * 4.5 + s * 1.3) * 0.008 + (f > 0.80 ? (f - 0.80) * 0.05 : 0);
          rawPts.push(V(x, y, z));
        }
        const snappedMain = surfaceSolver ? surfaceSolver.snapPath(rawPts, defaultWallN, 'climb', 0) : null;
        const pts = snappedMain ? snappedMain.pts : rawPts;
        const wallN = snappedMain ? snappedMain.normalFn : (() => defaultWallN);
        const crv = new T.CatmullRomCurve3(pts);
        mainCurves.push(crv);
        mainWallNs.push(wallN);
        baseAnchors.push(pts[0].clone());

        const trunkSway = (u) => 0.035 + u * 0.18 + Math.pow(Math.max(0, u - 0.55) / 0.45, 1.8) * 0.32;
        mainSways.push(trunkSway);
        const r0 = (isWitheredVar ? 0.025 : 0.029) + rn() * 0.005;
        _pushTaperedTube(primaryAcc, crv, 7, 4, (u) => {
          const baseFlare = u < 0.12 ? 1.0 + (0.12 - u) * 2.1 : 1.0;
          const nodeBump = 1.0 + Math.pow(Math.abs(Math.sin(u * Math.PI * 6 + s)), 8) * 0.15;
          return mix(r0, 0.0030, Math.pow(u, 0.78)) * baseFlare * nodeBump;
        }, trunkSway, 2.4, true);

        if (allowSoilBed) addTrunkRootFlares(crv, r0, wallN, trunkSway);
        addWallRootlets(crv, wallN, trunkSway, isWitheredVar ? 7 : 5, 0.024);

        populateFoliageAlongCurve(crv, {
          count: 24,
          uStart: 0.06,
          uEnd: 0.96,
          sizeBase: 0.172,
          wallNormalFn: wallN,
          swayFn: trunkSway,
          heightMin: 0,
          heightSpan: 2.35,
        });

        const branchCnt = 4;
        for (let b = 0; b < branchCnt; b++) {
          const uB = 0.15 + (b / branchCnt) * 0.70 + (rn() - 0.5) * 0.05;
          const uBc = clamp(uB, 0.10, 0.86);
          const pB = crv.getPoint(uBc);
          const baseW = trunkSway(uBc);
          const dirX = ((b + s) % 2 === 0 ? 1 : -1) * (0.30 + rn() * 0.28);
          const archY = 0.18 + rn() * 0.24;
          const rawBPts = [pB.clone()];
          for (let k = 1; k <= 4; k++) {
            const f = k / 4;
            rawBPts.push(V(
              pB.x + dirX * f + Math.sin(f * 5.0 + b + s) * 0.05,
              pB.y + Math.sin(f * Math.PI * 0.72) * archY - f * f * (isWitheredVar ? 0.18 : 0.12),
              pB.z + 0.010 + Math.sin(f * Math.PI) * 0.014 + f * 0.014
            ));
          }
          const snappedBranch = surfaceSolver ? surfaceSolver.snapPath(rawBPts, defaultWallN, 'climb', 0.006) : null;
          const bPts = snappedBranch ? snappedBranch.pts : rawBPts;
          const bWallN = snappedBranch ? snappedBranch.normalFn : wallN;
          const bCrv = new T.CatmullRomCurve3(bPts);
          const bSway = (u) => baseW + Math.pow(u, 1.3) * 0.56;
          _pushTaperedTube(secondaryAcc, bCrv, 3, 3, (u) => mix(0.0115, 0.0022, u), bSway, 3.4, true);

          populateFoliageAlongCurve(bCrv, {
            count: 11,
            uStart: 0.08,
            uEnd: 0.95,
            sizeBase: 0.145,
            wallNormalFn: bWallN,
            swayFn: bSway,
            isSecondary: true,
            heightMin: 0,
            heightSpan: 2.35,
          });

          if (rn() < 0.76) {
            addSpiralTendril(bCrv.getPoint(0.95), bCrv.getTangent(0.95), bWallN(bCrv.getPoint(0.95), 0.95), bSway(0.95));
          }
        }
      }

      if (isWitheredVar && mainCurves.length >= 2) {
        for (let i = 0; i < mainCurves.length - 1; i++) {
          for (let row = 0; row < 3; row++) {
            const uA = 0.16 + row * 0.27 + (rn() - 0.5) * 0.07;
            const uB = clamp(uA + (rn() - 0.45) * 0.22, 0.14, 0.88);
            const pA = mainCurves[i].getPoint(uA);
            const pB = mainCurves[i + 1].getPoint(uB);
            const wA = mainSways[i](uA);
            const wB = mainSways[i + 1](uB);
            const q1 = pA.clone().lerp(pB, 0.35).add(V(0, 0.08 + rn() * 0.08, 0.014));
            const q2 = pA.clone().lerp(pB, 0.68).add(V(0, -0.07 - rn() * 0.08, 0.012));
            const rawBridge = [pA, q1, q2, pB];
            const snappedBridge = surfaceSolver ? surfaceSolver.snapPath(rawBridge, defaultWallN, 'climb', 0.008) : null;
            const bridgeCrv = new T.CatmullRomCurve3(snappedBridge ? snappedBridge.pts : rawBridge);
            const brWallN = snappedBridge ? snappedBridge.normalFn : mainWallNs[i];
            const brSway = (u) => mix(wA, wB, u) + Math.sin(u * Math.PI) * 0.14;
            _pushTaperedTube(secondaryAcc, bridgeCrv, 4, 3, (u) => 0.0072 - Math.sin(u * Math.PI) * 0.0024, brSway, 3.8, false);
            if (rn() < 0.72) {
              populateFoliageAlongCurve(bridgeCrv, {
                count: 6,
                uStart: 0.12,
                uEnd: 0.88,
                sizeBase: 0.125,
                wallNormalFn: brWallN,
                swayFn: brSway,
                isSecondary: true,
                heightMin: 0,
                heightSpan: 2.2,
              });
            }
          }
        }
      }
      if (allowSoilBed) buildProceduralSoilBed(baseAnchors);
    }

    _buildMergedWindTubeMesh([
      { acc: primaryAcc, color: new T.Color(barkHex) },
      { acc: secondaryAcc, color: new T.Color(shootHex) },
      { acc: rootletAcc, color: new T.Color(effW > 0.72 ? 0x766855 : 0x5d4e39) },
    ], seed, effW, stemsG, true);
    _buildCurvedLeafAccMesh(leafAcc, leavesG, true);
    _buildFlowerAccMesh(flowerAcc, flowersG);

    // 显式触发碰撞（v3.2 植被类规范）：粗粒度 trigger 包围体，供角色/动物穿过触发藤蔓摇曳与沙沙音效（不挡路！）
    const vTrig = HKP.colliderFromNode(root, { id: 'vines_trigger', kind: 'trigger', pad: 0.03 });
    if (vTrig) delete vTrig.node;
    root.userData.colliders = vTrig ? [vTrig] : [{ id: 'vines_trigger', kind: 'trigger', shape: 'obb', box: [-0.65, 0.65, 0, 1.5, -0.15, 0.25] }];

    return HKP.finalizeProp(
      root,
      { stems: stemsG, rootlets: rootletsG, leaves: leavesG, flowers: flowersG },
      'foliage_erosion/wallVinesAndIvy',
      seed,
      weathering
    );
  }

  // 2) 地表植被类（灌木 / 蕨类 / 野草 / 蒲公英 / 青苔）—— 按《植被类资产建造规范 v1.0》精雕
  let _gfAtlasTex = null;
  let _gfLeafMat = null;
  let _gfLeafDepthMat = null;
  let _gfBendLeafMat = null;
  let _gfBendLeafDepthMat = null;
  let _gfGrassMat = null;
  let _gfGrassDepthMat = null;
  let _gfPappusMat = null;

  function _getGroundFloraAtlasTex() {
    if (_gfAtlasTex) return _gfAtlasTex;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    const drawPetiole = (cx, y0, y1, w = 22) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(74, 102, 56, 0.34)';
      ctx.lineWidth = w + 3;
      ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y1); ctx.stroke();
      ctx.strokeStyle = '#a2ba72';
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y1); ctx.stroke();
      ctx.restore();
    };

    // Tile 0 (0,0): 野生灌木锯齿叶（柔化日系描边 + 侧脉 + 赛璐璐明暗）
    ctx.save();
    ctx.translate(0, 0);
    drawPetiole(128, 254, 198, 22);
    ctx.beginPath();
    ctx.moveTo(128, 212);
    const shrubPts = [
      [96, 200], [66, 178], [74, 166], [48, 142], [58, 130], [42, 102], [58, 92], [54, 64], [78, 56], [86, 34], [110, 26], [128, 12],
      [146, 26], [170, 34], [178, 56], [202, 64], [198, 92], [214, 102], [198, 130], [208, 142], [182, 166], [190, 178], [160, 200]
    ];
    for (const [x, y] of shrubPts) ctx.lineTo(x, y);
    ctx.closePath();
    const g0 = ctx.createLinearGradient(50, 20, 210, 210);
    g0.addColorStop(0, '#f4fae6');
    g0.addColorStop(0.5, '#dde8c4');
    g0.addColorStop(1, '#b8ca9a');
    ctx.fillStyle = g0;
    ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.outlineStroke; ctx.stroke();
    // 主脉与侧脉
    ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.veinStroke; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(128, 214); ctx.lineTo(128, 24); ctx.stroke();
    ctx.lineWidth = 2.4;
    for (let k = 0; k < 5; k++) {
      const y = 180 - k * 30;
      const span = 52 - k * 7;
      ctx.beginPath(); ctx.moveTo(128, y); ctx.quadraticCurveTo(128 - span * 0.55, y - 10, 128 - span, y - 24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128, y - 6); ctx.quadraticCurveTo(128 + span * 0.55, y - 16, 128 + span, y - 30); ctx.stroke();
    }
    ctx.restore();

    // Tile 1 (256,0): 阴湿蕨类羽状复叶（清透日系柔边 + 11 对渐收羽片）
    ctx.save();
    ctx.translate(256, 0);
    drawPetiole(128, 254, 218, 22);
    // 叶轴
    ctx.strokeStyle = 'rgba(78, 108, 60, 0.42)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(128, 246); ctx.lineTo(128, 16); ctx.stroke();
    ctx.strokeStyle = '#9bb66a'; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(128, 246); ctx.lineTo(128, 18); ctx.stroke();
    const pairs = 11;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1);
      const y = 216 - t * 188;
      const env = Math.sin(Math.pow(t, 0.75) * Math.PI * 0.88 + 0.24);
      const len = 18 + env * 86;
      const wid = 10 + (1 - t * 0.55) * 9;
      for (const side of [-1, 1]) {
        const yOff = side > 0 ? -5 : 0;
        ctx.save();
        ctx.translate(128, y + yOff);
        ctx.rotate(side * (-0.22 - t * 0.26));
        ctx.beginPath();
        ctx.moveTo(0, wid * 0.45);
        ctx.quadraticCurveTo(side * len * 0.45, wid * 0.85, side * len, 0);
        ctx.quadraticCurveTo(side * len * 0.50, -wid * 0.78, 0, -wid * 0.42);
        ctx.closePath();
        const gf = ctx.createLinearGradient(0, -wid, side * len, wid);
        gf.addColorStop(0, '#d2e2b2');
        gf.addColorStop(0.65, '#ecf4da');
        gf.addColorStop(1, '#f8fcee');
        ctx.fillStyle = gf;
        ctx.fill();
        ctx.lineWidth = 1.6; ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.outlineStroke; ctx.stroke();
        ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.veinStroke; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(side * len * 0.82, 0); ctx.stroke();
        ctx.restore();
      }
    }
    // 顶端小羽片
    ctx.beginPath();
    ctx.moveTo(128, 30); ctx.quadraticCurveTo(116, 18, 128, 6); ctx.quadraticCurveTo(140, 18, 128, 30);
    ctx.fillStyle = '#f2f9e2'; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.outlineStroke; ctx.stroke();
    ctx.restore();

    // Tile 2 (0,256): 蒲公英倒向羽裂锯齿莲座叶
    ctx.save();
    ctx.translate(0, 256);
    drawPetiole(128, 254, 214, 22);
    ctx.beginPath();
    ctx.moveTo(114, 238);
    const dandL = [
      [104, 212], [72, 202], [96, 186], [56, 166], [90, 152], [44, 122], [86, 110],
      [48, 76], [92, 70], [72, 36], [108, 30], [128, 10]
    ];
    for (const [x, y] of dandL) ctx.lineTo(x, y);
    for (let i = dandL.length - 2; i >= 0; i--) ctx.lineTo(256 - dandL[i][0], dandL[i][1]);
    ctx.lineTo(142, 238);
    ctx.closePath();
    const g2 = ctx.createLinearGradient(60, 16, 200, 230);
    g2.addColorStop(0, '#f2f8e0');
    g2.addColorStop(0.55, '#d8e8b8');
    g2.addColorStop(1, '#aec48a');
    ctx.fillStyle = g2; ctx.fill();
    ctx.lineWidth = 2.2; ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.outlineStroke; ctx.stroke();
    ctx.strokeStyle = '#e4efd0'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(128, 240); ctx.lineTo(128, 26); ctx.stroke();
    ctx.strokeStyle = ANIME_FOLIAGE_PALETTE.veinStroke; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(128, 240); ctx.lineTo(128, 24); ctx.stroke();
    ctx.restore();

    // Tile 3 (256,256): 风化虫咬缺刻残叶（供高风化灌木/枯叶）
    ctx.save();
    ctx.translate(256, 256);
    drawPetiole(128, 254, 198, 22);
    ctx.beginPath();
    ctx.moveTo(128, 210);
    const dryPts = [
      [94, 196], [68, 174], [84, 156], [56, 134], [74, 118], [54, 92], [82, 82],
      [78, 52], [104, 42], [116, 22], [134, 16], [154, 34], [176, 46], [164, 72],
      [196, 86], [178, 110], [200, 136], [172, 154], [186, 176], [156, 198]
    ];
    for (const [x, y] of dryPts) ctx.lineTo(x, y);
    ctx.closePath();
    const g3 = ctx.createLinearGradient(50, 20, 205, 205);
    g3.addColorStop(0, '#f2ebd4');
    g3.addColorStop(0.55, '#d8cca4');
    g3.addColorStop(1, '#aa9c74');
    ctx.fillStyle = g3; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(92, 76, 48, 0.32)'; ctx.stroke();
    // 虫洞与枯斑
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(102, 118, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(154, 138, 7, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(96, 80, 52, 0.34)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(102, 118, 9, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(154, 138, 7, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(110, 92, 60, 0.36)'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(128, 212); ctx.lineTo(130, 26); ctx.stroke();
    ctx.restore();

    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.flipY = false;
    tex.needsUpdate = true;
    _gfAtlasTex = tex;
    return tex;
  }

  function _getGroundFloraLeafMat() {
    if (_gfLeafMat) return _gfLeafMat;
    const mat = HKP.makeToonMat({
      map: _getGroundFloraAtlasTex(),
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      alphaTest: 0.32,
      unique: true,
    });
    _injectVineWindShader(mat, true, true, true, false);
    _gfLeafMat = mat;
    return mat;
  }

  function _getGroundFloraLeafDepthMat() {
    if (_gfLeafDepthMat) return _gfLeafDepthMat;
    const dmat = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map: _getGroundFloraAtlasTex(),
      alphaTest: 0.32,
      side: T.DoubleSide,
    });
    _injectVineWindShader(dmat, false, true, true, false);
    _gfLeafDepthMat = dmat;
    return dmat;
  }

  function _getGroundFloraBendMat() {
    if (_gfBendLeafMat) return _gfBendLeafMat;
    const mat = HKP.makeToonMat({
      map: _getGroundFloraAtlasTex(),
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      alphaTest: 0.30,
      unique: true,
    });
    _injectVineWindShader(mat, true, false, false, false);
    _gfBendLeafMat = mat;
    return mat;
  }

  function _getGroundFloraBendDepthMat() {
    if (_gfBendLeafDepthMat) return _gfBendLeafDepthMat;
    const dmat = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map: _getGroundFloraAtlasTex(),
      alphaTest: 0.30,
      side: T.DoubleSide,
    });
    _injectVineWindShader(dmat, false, false, false, false);
    _gfBendLeafDepthMat = dmat;
    return dmat;
  }

  function _getGrassBladeWindMat() {
    if (_gfGrassMat) return _gfGrassMat;
    const mat = HKP.makeToonMat({
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      unique: true,
    });
    _injectVineWindShader(mat, true, false, false, false);
    _gfGrassMat = mat;
    return mat;
  }

  function _getGrassBladeDepthMat() {
    if (_gfGrassDepthMat) return _gfGrassDepthMat;
    const dmat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
    _injectVineWindShader(dmat, false, false, false, false);
    _gfGrassDepthMat = dmat;
    return dmat;
  }

  function _getPappusWindMat() {
    if (_gfPappusMat) return _gfPappusMat;
    const mat = HKP.makeToonMat({
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      unique: true,
    });
    _injectVineWindShader(mat, true, true, true, true);
    _gfPappusMat = mat;
    return mat;
  }

  function _buildGroundFloraLeafMesh(acc, parent, mat, depthMat, castShadow = true) {
    if (!acc.pos.length) return null;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(acc.pos, 3));
    if (acc.uv && acc.uv.length) g.setAttribute('uv', new T.Float32BufferAttribute(acc.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(acc.col, 3));
    g.setAttribute('aSway', new T.Float32BufferAttribute(acc.sway, 3));
    if (acc.pivot && acc.pivot.length) g.setAttribute('aPivot', new T.Float32BufferAttribute(acc.pivot, 3));
    if (acc.drop && acc.drop.length) g.setAttribute('aDrop', new T.Float32BufferAttribute(acc.drop, 3));
    g.setIndex(acc.idx);
    g.computeVertexNormals();
    const m = new T.Mesh(g, mat);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    if (depthMat) m.customDepthMaterial = depthMat;
    parent.add(m);
    return m;
  }

  // 共享有机泥土 / 浅青苔底床（支持 soilMode: 'earth' | 'moss' | 'none'，消除硬质地面黑泥饼）
  function _addGroundSoilBase(parent, rn, weathering, rx, ry, rz, seed, opts = {}) {
    const soilMode = opts.soilMode || (opts.noSoil ? 'none' : 'earth');
    if (soilMode === 'none') return;
    const noSnow = !!opts.noSnow;
    if (soilMode === 'moss') {
      const mossCol = new T.Color(0x74a452).lerp(new T.Color(0x94aa5a), weathering * 0.7);
      const rawMossMat = toon(mossCol.getHex(), { noSnow });
      const mossMat = noSnow ? rawMossMat : _getVineStemWindMat(rawMossMat);
      const pad = new T.Mesh(_buildOrganicMoundGeo(rx * 0.82, Math.min(0.018, ry * 0.45), rz * 0.82, rn, 2, 8), mossMat);
      pad.position.set(0, -0.002, 0);
      pad.castShadow = false;
      pad.receiveShadow = true;
      parent.add(pad);
      return;
    }
    const soilHex = weathering > 0.65 ? 0x8a7d68 : 0x766854;
    const rawSoilMat = HKP.makeWeatheredMat(soilHex, { seed: seed + 41, weathering, style: 'concrete', noSnow });
    const rawPebbleMat = HKP.makeWeatheredMat(0x9a9486, { seed: seed + 47, weathering, style: 'concrete', noSnow });
    const soilMat = noSnow ? rawSoilMat : _getVineStemWindMat(rawSoilMat);
    const pebbleMat = noSnow ? rawPebbleMat : _getVineStemWindMat(rawPebbleMat);
    const mound = new T.Mesh(_buildOrganicMoundGeo(rx, ry, rz, rn, 2, 8), soilMat);
    mound.position.set(0, -0.004, 0);
    mound.castShadow = false;
    mound.receiveShadow = true;
    parent.add(mound);

    const subCount = Math.min(1, opts.subMounds != null ? opts.subMounds : 2);
    for (let i = 0; i < subCount; i++) {
      const a = (i / Math.max(1, subCount)) * TAU + rn() * 1.4;
      const dist = rx * (0.35 + rn() * 0.35);
      const sm = new T.Mesh(_buildOrganicMoundGeo(rx * (0.42 + rn() * 0.22), ry * (0.65 + rn() * 0.3), rz * (0.40 + rn() * 0.22), rn, 2, 6), soilMat);
      sm.position.set(Math.cos(a) * dist, -0.004, Math.sin(a) * dist * (rz / Math.max(0.01, rx)));
      sm.receiveShadow = true;
      parent.add(sm);
    }

    const mossRatio = Math.max(0, 1 - weathering * 0.85);
    if (opts.withMoss && mossRatio > 0.12) {
      const mossCol = new T.Color(0x689a4c).lerp(new T.Color(0x92a054), weathering);
      const rawMossMat = toon(mossCol.getHex(), { noSnow });
      const mossMat = noSnow ? rawMossMat : _getVineStemWindMat(rawMossMat);
      const patches = Math.min(1, Math.max(1, Math.round((1 + Math.floor(rn() * 2)) * mossRatio)));
      for (let i = 0; i < patches; i++) {
        const a = rn() * TAU;
        const d = rx * (0.18 + rn() * 0.45);
        const mp = new T.Mesh(_buildOrganicMoundGeo(rx * (0.24 + rn() * 0.16) * mossRatio, 0.014 + rn() * 0.012, rz * (0.22 + rn() * 0.16) * mossRatio, rn, 1, 6), mossMat);
        mp.position.set(Math.cos(a) * d, ry * 0.32, Math.sin(a) * d * (rz / Math.max(0.01, rx)));
        mp.receiveShadow = true;
        parent.add(mp);
      }
    }

    const pebbles = Math.min(1, opts.pebbles != null ? opts.pebbles : 1);
    for (let i = 0; i < pebbles; i++) {
      const a = rn() * TAU;
      const d = rx * (0.32 + rn() * 0.58);
      const pr = (opts.pebbleScale || 0.024) * (0.65 + rn() * 0.9);
      const pg = new T.DodecahedronGeometry(pr, 0);
      const sw = new Float32Array(pg.attributes.position.count * 3);
      pg.setAttribute('aSway', new T.BufferAttribute(sw, 3));
      const pm = new T.Mesh(pg, pebbleMat);
      pm.position.set(Math.cos(a) * d, pr * 0.36, Math.sin(a) * d * (rz / Math.max(0.01, rx)));
      pm.scale.set(1.15 + rn() * 0.45, 0.48 + rn() * 0.32, 0.9 + rn() * 0.4);
      pm.rotation.set(rn() * 0.6, rn() * TAU, rn() * 0.6);
      pm.castShadow = false; pm.receiveShadow = true;
      parent.add(pm);
    }
  }

  function buildGroundFlora(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 902;
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const variant = opts.variant || 'wildShrub'; // wildShrub | fern | grassTuft | dandelion | moss | wildflowerMeadow
    const soilMode = opts.soilMode || (opts.noSoil ? 'none' : 'earth');
    const rn = HKP.makeRng(seed + 23);

    const root = HKP.createPropRoot(parent, opts, `地表植被_${variant}`, 'foliage_erosion/groundFlora');
    const soilG = group(root, 0, 0, 0, 'flora_soil');
    const stemsG = group(root, 0, 0, 0, 'flora_stems');
    const foliageG = group(root, 0, 0, 0, 'flora_foliage');
    const blossomsG = group(root, 0, 0, 0, 'flora_blossoms');

    if (variant === 'moss') {
      // ==================== 1) 程序化青苔毯（有机绒毯 + 可选碎石土床 + 孢子体） ====================
      const baseRx = 0.44 + rn() * 0.12;
      const baseRz = 0.38 + rn() * 0.10;
      _addGroundSoilBase(soilG, rn, weathering, baseRx, 0.032, baseRz, seed, { subMounds: 3, pebbles: 8, pebbleScale: 0.034, withMoss: false, soilMode });

      // 额外半埋青石块，营造砖缝/岩石生苔感
      const rockMat = _getVineStemWindMat(HKP.makeWeatheredMat(0x7c7a70, { seed: seed + 71, weathering, style: 'concrete' }));
      const rockCount = 2 + Math.floor(rn() * 2);
      for (let i = 0; i < rockCount; i++) {
        const a = (i / rockCount) * TAU + rn() * 1.1;
        const d = baseRx * (0.28 + rn() * 0.34);
        const rr = 0.055 + rn() * 0.042;
        const rg = new T.DodecahedronGeometry(rr, 0);
        const posArr = rg.attributes.position;
        for (let vi = 0; vi < posArr.count; vi++) {
          const vx = posArr.getX(vi), vy = posArr.getY(vi), vz = posArr.getZ(vi);
          const n = 1 + 0.16 * Math.sin(vx * 35 + i) * Math.cos(vz * 32 - i);
          posArr.setXYZ(vi, vx * n, vy * (vy > 0 ? 0.52 : 0.35), vz * n);
        }
        rg.computeVertexNormals();
        rg.setAttribute('aSway', new T.BufferAttribute(new Float32Array(posArr.count * 3), 3));
        const rm = new T.Mesh(rg, rockMat);
        rm.position.set(Math.cos(a) * d, rr * 0.16, Math.sin(a) * d * 0.85);
        rm.rotation.set(rn() * 0.3, rn() * TAU, rn() * 0.3);
        rm.castShadow = true; rm.receiveShadow = true;
        stemsG.add(rm);
      }

      // 主青苔毯 + 次级不规则苔斑（顶点着色明暗斑驳，绝非绿馒头）
      const mossScale = 1.0 - weathering * 0.38;
      const mossThick = 0.046 * (1.0 - weathering * 0.52);
      const mossAcc = { pos: [], col: [], sway: [], idx: [] };
      const cDeep = new T.Color(0x2f5327).lerp(new T.Color(0x55522c), weathering);
      const cMid = new T.Color(0x4b7b38).lerp(new T.Color(0x746d34), weathering);
      const cTip = new T.Color(0x7ca647).lerp(new T.Color(0x988844), weathering);

      const pushMossPatch = (cx, cy, cz, rx, ry, rz, rings, segs) => {
        const g = _buildOrganicMoundGeo(rx, ry, rz, rn, rings, segs);
        const p = g.attributes.position;
        const idx = g.index;
        const base = mossAcc.pos.length / 3;
        for (let i = 0; i < p.count; i++) {
          const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
          const hNorm = Math.max(0, Math.min(1, ly / Math.max(0.005, ry)));
          // 细微表面绒感起伏
          const tuft = Math.sin((cx + lx) * 42) * Math.cos((cz + lz) * 39) * 0.0055 * hNorm;
          mossAcc.pos.push(cx + lx, cy + ly + tuft, cz + lz);
          const c = cDeep.clone().lerp(cMid, Math.pow(hNorm, 0.7)).lerp(cTip, Math.max(0, (hNorm - 0.55) * 1.9 + tuft * 35));
          mossAcc.col.push(c.r, c.g, c.b);
          mossAcc.sway.push(0, 0, 0);
        }
        for (let i = 0; i < idx.count; i++) mossAcc.idx.push(base + idx.getX(i));
      };

      const mossAnchors = [];
      pushMossPatch(0, 0.008, 0, baseRx * 0.86 * mossScale, mossThick, baseRz * 0.84 * mossScale, 2, 8);
      mossAnchors.push({ x: 0, y: 0.008 + mossThick * 0.82, z: 0, r: baseRx * 0.55 * mossScale });

      const subPatches = 3 + Math.floor(rn() * 3);
      for (let i = 0; i < subPatches; i++) {
        const a = (i / subPatches) * TAU + (rn() - 0.5) * 0.7;
        const d = baseRx * (0.28 + rn() * 0.42) * mossScale;
        const px = Math.cos(a) * d, pz = Math.sin(a) * d * 0.85;
        const prx = (0.10 + rn() * 0.13) * mossScale;
        const prz = (0.09 + rn() * 0.12) * mossScale;
        const pry = mossThick * (0.55 + rn() * 0.52);
        pushMossPatch(px, 0.004, pz, prx, pry, prz, 2, 6);
        if (rn() < 0.75) mossAnchors.push({ x: px, y: 0.004 + pry * 0.8, z: pz, r: prx * 0.6 });
      }

      const mossGeo = new T.BufferGeometry();
      mossGeo.setAttribute('position', new T.Float32BufferAttribute(mossAcc.pos, 3));
      mossGeo.setAttribute('color', new T.Float32BufferAttribute(mossAcc.col, 3));
      mossGeo.setAttribute('aSway', new T.Float32BufferAttribute(mossAcc.sway, 3));
      mossGeo.setIndex(mossAcc.idx);
      mossGeo.computeVertexNormals();
      const mossMesh = new T.Mesh(mossGeo, _getGrassBladeWindMat());
      mossMesh.castShadow = true; mossMesh.receiveShadow = true;
      foliageG.add(mossMesh);

      // 纤细苔藓孢子体（红褐细柄 + 顶生微垂孢子蒴，微风轻摇）
      const sporoCount = Math.max(3, Math.round((11 + Math.floor(rn() * 6)) * (1.0 - weathering * 0.72)));
      const setaeAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const capAcc = { pos: [], col: [], sway: [], pivot: [], idx: [] };
      const setaeMat = _getVineStemWindMat(toon(weathering > 0.65 ? 0x6b5638 : 0x7e4c2a));

      for (let i = 0; i < sporoCount; i++) {
        const anc = mossAnchors[Math.floor(rn() * mossAnchors.length)];
        const a = rn() * TAU;
        const d = rn() * anc.r;
        const sx = anc.x + Math.cos(a) * d;
        const sz = anc.z + Math.sin(a) * d;
        const sy = anc.y * (0.68 + rn() * 0.25);
        const h = 0.045 + rn() * 0.052;
        const leanA = rn() * TAU;
        const lean = 0.014 + rn() * 0.020;
        const c3 = new T.CatmullRomCurve3([
          V(sx, sy - 0.006, sz),
          V(sx + Math.cos(leanA) * lean * 0.35, sy + h * 0.58, sz + Math.sin(leanA) * lean * 0.35),
          V(sx + Math.cos(leanA) * lean, sy + h, sz + Math.sin(leanA) * lean),
          V(sx + Math.cos(leanA) * (lean + 0.008), sy + h - 0.005, sz + Math.sin(leanA) * (lean + 0.008)),
        ]);
        _pushTaperedTube(setaeAcc, c3, 2, 3, u => 0.0018 * (1 - u * 0.35), u => u * u * 0.42, 1.5, false);
        const tip = c3.getPoint(1);
        const capHex = weathering > 0.6 ? 0x8b6a38 : (rn() < 0.5 ? 0xc8a448 : 0xa9be4e);
        _pushVineBerry(capAcc, tip, tip, 0.0052 + rn() * 0.0022, capHex, 0.42, _calcWaveCoord(tip));
      }
      _buildTubeAccMesh(setaeAcc, setaeMat, blossomsG, false);
      _buildFlowerAccMesh(capAcc, blossomsG);

    } else if (variant === 'fern') {
      // ==================== 2) 阴湿蕨类（可选土床 + 弧形叶轴 + 羽状曲率复叶 + 螺旋卷曲嫩蕨芽） ====================
      _addGroundSoilBase(soilG, rn, weathering, 0.34, 0.046, 0.34, seed, { subMounds: 2, pebbles: 5, pebbleScale: 0.026, withMoss: true, soilMode });
      // 中心根茎冠（硬质地面 soilMode === 'none' 时收缩为淡苔绿色轻根茎）
      const rhizHex = soilMode === 'none' ? 0x5c7c48 : 0x5a4a36;
      const rhizMat = _getVineStemWindMat(HKP.makeWeatheredMat(rhizHex, { seed: seed + 19, weathering, style: 'wood' }));
      const rhizR = soilMode === 'none' ? 0.075 : 0.105;
      const rhizMesh = new T.Mesh(_buildOrganicMoundGeo(rhizR, soilMode === 'none' ? 0.036 : 0.062, rhizR, rn, 2, 6), rhizMat);
      rhizMesh.position.set(0, 0.010, 0);
      rhizMesh.castShadow = false; rhizMesh.receiveShadow = true;
      stemsG.add(rhizMesh);

      const rachisAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const frondAcc = { pos: [], uv: [], col: [], sway: [], idx: [] };
      const rachisMat = _getVineStemWindMat(toon(new T.Color(0x5a8440).lerp(new T.Color(0x7c7448), weathering).getHex()));

      const totalFronds = Math.max(6, Math.round((8.2 + Math.floor(rn() * 2)) * (1.0 - weathering * 0.46)));
      const innerCount = Math.max(3, Math.round(totalFronds * 0.38));

      for (let f = 0; f < totalFronds; f++) {
        const isInner = f < innerCount;
        const ringIdx = isInner ? f : (f - innerCount);
        const ringTotal = isInner ? innerCount : (totalFronds - innerCount);
        const a = (ringIdx / ringTotal) * TAU + (isInner ? 0.35 : 0) + (rn() - 0.5) * 0.28;
        const len = (isInner ? 0.34 : 0.46) + rn() * 0.18;
        const archH = (isInner ? 0.36 : 0.26) + rn() * 0.12 - weathering * 0.05;
        const droopY = isInner ? archH * 0.72 : archH * 0.36;
        const dx = Math.cos(a), dz = Math.sin(a);
        const sx = -dz, sz = dx; // 横向轴

        const c3 = new T.CatmullRomCurve3([
          V(dx * 0.025, 0.032, dz * 0.025),
          V(dx * len * 0.32, archH * 0.78, dz * len * 0.32),
          V(dx * len * 0.68, archH, dz * len * 0.68),
          V(dx * len, droopY, dz * len),
        ]);
        const swayMul = isInner ? 0.85 : 1.05;
        _pushTaperedTube(rachisAcc, c3, 1, 3, u => 0.0068 * (1 - u * 0.72), u => u * u * swayMul, 2.0, false);

        // 微缩远景羽状复叶只需 1 段弧形折面（保留锯齿/羽片轮廓与 V 折立体感）。
        const segs = 1;
        const maxW = (isInner ? 0.135 : 0.178) * (0.9 + rn() * 0.22);
        const isScorched = (!isInner && rn() < weathering * 0.55) || (isInner && rn() < weathering * 0.28);
        const baseCol = isScorched
          ? new T.Color(0x9ca452).lerp(new T.Color(0x846c44), weathering)
          : new T.Color(0x589648).lerp(new T.Color(0x82a452), weathering * 0.55);
        const tipCol = isScorched
          ? new T.Color(0xa27c44)
          : baseCol.clone().lerp(new T.Color(0xa8d66e), 0.42);

        const vBase = frondAcc.pos.length / 3;
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const pt = c3.getPoint(u);
          const sw = u * u * swayMul;
          const wc = _calcWaveCoord(pt);
          const colS = baseCol.clone().lerp(tipCol, u);
          // 保持完整 UV 宽度，让 Tile 1 羽状复叶轮廓自然渐收
          const hw = maxW * (0.48 + 0.52 * Math.sin(Math.min(1, u * 1.08) * Math.PI * 0.82 + 0.22));
          const vDrop = -0.012 * (1 - Math.abs(u - 0.5) * 1.4); // 轻微 V 形叶面折角
          // 左、中、右 3 顶点，形成柔弧横截面
          const uTex = 0.5 + 0.01;
          const uTexR = 0.99;
          const vTex = 0.49 - u * 0.48; // Tile 1 (x: 0.5..1.0, y: 0.0..0.5)，基部在 y=0.49，叶尖在 y=0.01
          // Left
          frondAcc.pos.push(pt.x - sx * hw, pt.y + vDrop, pt.z - sz * hw);
          frondAcc.uv.push(uTex, vTex);
          frondAcc.col.push(colS.r * 0.94, colS.g * 0.94, colS.b * 0.94);
          frondAcc.sway.push(sw, wc, 0);
          // Center (紧贴叶轴)
          frondAcc.pos.push(pt.x, pt.y + 0.004, pt.z);
          frondAcc.uv.push(0.75, vTex);
          frondAcc.col.push(colS.r, colS.g, colS.b);
          frondAcc.sway.push(sw, wc, 0);
          // Right
          frondAcc.pos.push(pt.x + sx * hw, pt.y + vDrop, pt.z + sz * hw);
          frondAcc.uv.push(uTexR, vTex);
          frondAcc.col.push(colS.r * 0.94, colS.g * 0.94, colS.b * 0.94);
          frondAcc.sway.push(sw, wc, 0);
        }
        for (let s = 0; s < segs; s++) {
          const r0 = vBase + s * 3, r1 = r0 + 3;
          frondAcc.idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
          frondAcc.idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        }
      }
      _buildTubeAccMesh(rachisAcc, rachisMat, stemsG, false);
      _buildGroundFloraLeafMesh(frondAcc, foliageG, _getGroundFloraBendMat(), _getGroundFloraBendDepthMat(), true);

      // 中心螺旋卷曲嫩蕨芽（精简次像素细分并关闭微部件投影，保留标志轮廓）
      const crozierCount = Math.max(1, Math.round((1.5 + Math.floor(rn() * 2)) * (1.0 - weathering * 0.55)));
      const crozAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const crozMat = _getVineStemWindMat(toon(new T.Color(0x94c454).lerp(new T.Color(0x7c6a42), weathering).getHex()));
      for (let k = 0; k < crozierCount; k++) {
        const a = (k / crozierCount) * TAU + rn() * 0.6;
        const dx = Math.cos(a), dz = Math.sin(a);
        const stemH = (0.14 + rn() * 0.09) * (1 - weathering * 0.25);
        const pts = [];
        for (let i = 0; i <= 2; i++) {
          const t = i / 2;
          pts.push(V(dx * (0.015 + t * 0.032), 0.03 + t * stemH, dz * (0.015 + t * 0.032)));
        }
        const cx = dx * 0.047, cy = 0.03 + stemH, cz = dz * 0.047;
        for (let i = 1; i <= 5; i++) {
          const th = (i / 5) * TAU * 1.25;
          const rad = 0.026 * (1 - (i / 5) * 0.72);
          const fwd = Math.sin(th) * rad;
          const up = (1 - Math.cos(th)) * rad * 0.85;
          pts.push(V(cx + dx * fwd, cy + up - 0.016 * (i / 5), cz + dz * fwd));
        }
        const c3 = new T.CatmullRomCurve3(pts);
        _pushTaperedTube(crozAcc, c3, 4, 3, u => 0.0072 * (1 - u * 0.58), u => u * u * 0.52, 2.0, false);
      }
      _buildTubeAccMesh(crozAcc, crozMat, blossomsG, false);

    } else if (variant === 'grassTuft') {
      // ==================== 3) 废土野草丛（腐殖土基 + V形折脊收尖3D草叶 + 狗尾草/芒草穗） ====================
      _addGroundSoilBase(soilG, rn, weathering, 0.30, 0.036, 0.30, seed, { subMounds: 2, pebbles: 5, pebbleScale: 0.022, withMoss: true, soilMode });

      // 底层枯黄草茬环
      const thatchAcc = { pos: [], col: [], sway: [], idx: [] };
      const bladeAcc = { pos: [], col: [], sway: [], idx: [] };

      const pushGrassBlade = (acc, ox, oz, dirA, height, lean, baseW, cRoot, cMid, cTip, swayMul, allowSnow = 1.0) => {
        // 微缩远景草叶只需 1 段 V 脊即可保留立体感与收尖剪影（2 段 -> 1 段）。
        const segs = 1;
        const dx = Math.cos(dirA), dz = Math.sin(dirA);
        const sx = -dz, sz = dx;
        const base = acc.pos.length / 3;
        for (let s = 0; s < segs; s++) {
          const u = s / segs;
          const arch = Math.pow(u, 1.38) * lean;
          const y = height * (u - 0.16 * u * u * u);
          const cx = ox + dx * arch, cz = oz + dz * arch;
          const hw = baseW * (1 - u * 0.78);
          const ridge = hw * 0.38; // V 形折脊立体感
          const colS = u < 0.5 ? cRoot.clone().lerp(cMid, u * 2) : cMid.clone().lerp(cTip, (u - 0.5) * 2);
          const sw = u * u * swayMul;
          const wc = _calcWaveCoord(V(cx, y, cz));
          // Left
          acc.pos.push(cx - sx * hw, y, cz - sz * hw);
          acc.col.push(colS.r * 0.88, colS.g * 0.88, colS.b * 0.88);
          acc.sway.push(sw, wc, allowSnow);
          // Center ridge
          acc.pos.push(cx + dx * ridge * 0.25, y + ridge * 0.35, cz + dz * ridge * 0.25);
          acc.col.push(colS.r, colS.g, colS.b);
          acc.sway.push(sw, wc, 0);
          // Right
          acc.pos.push(cx + sx * hw, y, cz + sz * hw);
          acc.col.push(colS.r * 0.88, colS.g * 0.88, colS.b * 0.88);
          acc.sway.push(sw, wc, 0);
        }
        // 尖端单顶点（真正收尖，杜绝方头纸条）
        const tipX = ox + dx * lean * 1.06;
        const tipY = height * 0.82;
        const tipZ = oz + dz * lean * 1.06;
        const tipIdx = acc.pos.length / 3;
        acc.pos.push(tipX, tipY, tipZ);
        acc.col.push(cTip.r, cTip.g, cTip.b);
        acc.sway.push(swayMul, _calcWaveCoord(V(tipX, tipY, tipZ)), 0);

        for (let s = 0; s < segs - 1; s++) {
          const r0 = base + s * 3, r1 = r0 + 3;
          acc.idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
          acc.idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        }
        const lastR = base + (segs - 1) * 3;
        acc.idx.push(lastR, lastR + 1, tipIdx, lastR + 1, lastR + 2, tipIdx);
      };

      // 枯草根茬
      const thatchN = 9 + Math.floor(rn() * 4);
      for (let i = 0; i < thatchN; i++) {
        const a = (i / thatchN) * TAU + (rn() - 0.5) * 0.4;
        const r = 0.04 + rn() * 0.14;
        pushGrassBlade(thatchAcc, Math.cos(a) * r, Math.sin(a) * r, a + (rn() - 0.5) * 0.5,
          0.07 + rn() * 0.08, 0.08 + rn() * 0.07, 0.011,
          new T.Color(0x5d4c32), new T.Color(0x887248), new T.Color(0xa68e5c), 0.25);
      }
      const thatchGeo = new T.BufferGeometry();
      thatchGeo.setAttribute('position', new T.Float32BufferAttribute(thatchAcc.pos, 3));
      thatchGeo.setAttribute('color', new T.Float32BufferAttribute(thatchAcc.col, 3));
      thatchGeo.setAttribute('aSway', new T.Float32BufferAttribute(thatchAcc.sway, 3));
      thatchGeo.setIndex(thatchAcc.idx);
      thatchGeo.computeVertexNormals();
      const thatchM = new T.Mesh(thatchGeo, _getGrassBladeWindMat());
      thatchM.receiveShadow = true;
      stemsG.add(thatchM);

      // 24–32 根饱满主草叶（加宽叶幅保持茂密层次，同时大幅减半三角面与阴影开销）
      const bladeCount = 17 + Math.floor(rn() * 5);
      const dryProb = 0.08 + weathering * 0.82;
      for (let b = 0; b < bladeCount; b++) {
        const layer = b < bladeCount * 0.35 ? 0 : (b < bladeCount * 0.72 ? 1 : 2);
        const a = (b / bladeCount) * TAU * 3.0 + (rn() - 0.5) * 0.55;
        const rad = layer === 0 ? rn() * 0.07 : (layer === 1 ? 0.05 + rn() * 0.09 : 0.09 + rn() * 0.11);
        const ox = Math.cos(a) * rad, oz = Math.sin(a) * rad;
        const h = (layer === 0 ? 0.34 : (layer === 1 ? 0.26 : 0.18)) + rn() * 0.16;
        const lean = (layer === 0 ? 0.10 : (layer === 1 ? 0.19 : 0.24)) + rn() * 0.12 + weathering * 0.07;
        const isDry = rn() < dryProb;
        const cRoot = isDry ? new T.Color(0x6c5938) : new T.Color(0x2c4e24);
        const cMid = isDry ? new T.Color(0xa88f52) : new T.Color(0x4f8434).lerp(new T.Color(0x7c8c3d), weathering * 0.5);
        const cTip = isDry ? new T.Color(0xcab678) : new T.Color(0x8db648).lerp(new T.Color(0xb89c52), weathering * 0.75);
        pushGrassBlade(bladeAcc, ox, oz, a + (rn() - 0.5) * 0.45, h, lean, 0.017 + rn() * 0.008, cRoot, cMid, cTip, 0.85 + layer * 0.15);
      }
      const bladeGeo = new T.BufferGeometry();
      bladeGeo.setAttribute('position', new T.Float32BufferAttribute(bladeAcc.pos, 3));
      bladeGeo.setAttribute('color', new T.Float32BufferAttribute(bladeAcc.col, 3));
      bladeGeo.setAttribute('aSway', new T.Float32BufferAttribute(bladeAcc.sway, 3));
      bladeGeo.setIndex(bladeAcc.idx);
      bladeGeo.computeVertexNormals();
      const bladeM = new T.Mesh(bladeGeo, _getGrassBladeWindMat());
      bladeM.castShadow = false; bladeM.receiveShadow = true;
      foliageG.add(bladeM);

      // 狗尾草 / 野生芒草穗（blossomsG）
      const earCount = 2 + Math.floor(rn() * 3);
      const culmAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const earAcc = { pos: [], col: [], sway: [], idx: [] };
      const culmMat = _getVineStemWindMat(toon(new T.Color(0x6d8e44).lerp(new T.Color(0x9e8850), weathering).getHex()));
      const earBaseCol = new T.Color(0x9fb862).lerp(new T.Color(0xc8aa62), weathering);
      const earTipCol = new T.Color(0xdcd99e).lerp(new T.Color(0xe6d49c), weathering);

      for (let e = 0; e < earCount; e++) {
        const a = (e / earCount) * TAU + (rn() - 0.5) * 0.5;
        const ox = Math.cos(a) * (0.03 + rn() * 0.08);
        const oz = Math.sin(a) * (0.03 + rn() * 0.08);
        const h = 0.40 + rn() * 0.18;
        const lean = 0.14 + rn() * 0.14;
        const dx = Math.cos(a), dz = Math.sin(a);
        const c3 = new T.CatmullRomCurve3([
          V(ox, 0.005, oz),
          V(ox + dx * lean * 0.35, h * 0.58, oz + dz * lean * 0.35),
          V(ox + dx * lean * 0.78, h * 0.94, oz + dz * lean * 0.78),
          V(ox + dx * lean * 1.15, h * 0.88, oz + dz * lean * 1.15),
        ]);
        const swMul = 1.25;
        _pushTaperedTube(culmAcc, c3, 3, 3, u => 0.0028 * (1 - u * 0.45), u => u * u * swMul, 2.0, false);

        // 在花茎末端 0.72..1.0 生成毛茸狗尾草穗（多层锥状芒刺；远景 3 层 × 3 芒刺）
        const segs = 3;
        for (let k = 0; k < segs; k++) {
          const u = 0.70 + (k / (segs - 1)) * 0.30;
          const pt = c3.getPoint(u);
          const tan = c3.getTangent(u).normalize();
          const sw = u * u * swMul;
          const wc = _calcWaveCoord(pt);
          const env = Math.sin((k / (segs - 1)) * Math.PI * 0.85 + 0.25);
          const rad = 0.011 + env * 0.011;
          const c = earBaseCol.clone().lerp(earTipCol, k / (segs - 1));
          const bristles = 3;
          for (let j = 0; j < bristles; j++) {
            const ba = (j / bristles) * TAU + k * 0.65;
            const side = new T.Vector3(Math.cos(ba), 0.25, Math.sin(ba)).normalize();
            const bBase = earAcc.pos.length / 3;
            const pA = pt.clone().addScaledVector(side, rad * 0.25);
            const pB = pt.clone().addScaledVector(tan, 0.022).addScaledVector(side, rad);
            const pC = pt.clone().addScaledVector(tan, 0.012).addScaledVector(new T.Vector3(-side.z, 0.2, side.x).normalize(), rad * 0.45);
            for (const vp of [pA, pB, pC]) {
              earAcc.pos.push(vp.x, vp.y, vp.z);
              earAcc.col.push(c.r, c.g, c.b);
              earAcc.sway.push(sw, wc, 0);
            }
            earAcc.idx.push(bBase, bBase + 1, bBase + 2);
          }
        }
      }
      _buildTubeAccMesh(culmAcc, culmMat, blossomsG, true);
      if (earAcc.pos.length) {
        const eg = new T.BufferGeometry();
        eg.setAttribute('position', new T.Float32BufferAttribute(earAcc.pos, 3));
        eg.setAttribute('color', new T.Float32BufferAttribute(earAcc.col, 3));
        eg.setAttribute('aSway', new T.Float32BufferAttribute(earAcc.sway, 3));
        eg.setIndex(earAcc.idx);
        eg.computeVertexNormals();
        const em = new T.Mesh(eg, _getGrassBladeWindMat());
        em.castShadow = true; em.receiveShadow = true;
        em.customDepthMaterial = _getGrassBladeDepthMat();
        blossomsG.add(em);
      }

    } else if (variant === 'dandelion') {
      // ==================== 4) 野蒲公英群（锯齿莲座叶 + 弧形空心茎 + 多层锯齿花盘 / 随风飘散绒球） ====================
      _addGroundSoilBase(soilG, rn, weathering, 0.30, 0.032, 0.30, seed, { subMounds: 2, pebbles: 4, pebbleScale: 0.020, withMoss: true, soilMode });

      const stalkAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const rosetteAcc = { pos: [], uv: [], col: [], sway: [], pivot: [], drop: [], idx: [] };
      const flowerAcc = { pos: [], col: [], sway: [], pivot: [], idx: [] };
      const pappusAcc = { pos: [], col: [], sway: [], pivot: [], drop: [], idx: [] };

      const stalkMat = _getVineStemWindMat(toon(new T.Color(0x5e883c).lerp(new T.Color(0x886c40), Math.pow(weathering, 0.85)).getHex()));
      const plants = Math.max(3, Math.round(4.8 - weathering * 2.0 + (rn() - 0.5) * 1.0));

      for (let i = 0; i < plants; i++) {
        const pa = (i / plants) * TAU + (rn() - 0.5) * 0.5;
        const pr = i === 0 ? 0.02 : (0.08 + rn() * 0.11);
        const ox = Math.cos(pa) * pr, oz = Math.sin(pa) * pr;
        const basePt = V(ox, 0.018, oz);

        // 每株底端贴地莲座叶：随风化从 7–9 片肥绿叶萎缩稀疏为 3–4 片枯黄蜷缩叶
        const leafN = Math.max(3, Math.round((4.3 - weathering * 2.2) + (rn() - 0.5) * 1.0));
        for (let b = 0; b < leafN; b++) {
          const la = (b / leafN) * TAU + i * 0.8 + (rn() - 0.5) * 0.38;
          const lSize = (0.126 + rn() * 0.058) * (1.0 - weathering * 0.34);
          const liftY = Math.max(0.08, (0.28 - weathering * 0.16) + rn() * 0.18);
          const outDir = V(Math.cos(la), liftY, Math.sin(la)).normalize();
          const isDry = rn() < Math.min(0.95, weathering * 1.05);
          const col = isDry
            ? new T.Color(0xa68e42).lerp(new T.Color(0x634828), Math.min(1, weathering * 0.95))
            : new T.Color(0x478232).lerp(new T.Color(0x7c8e3e), weathering * 0.75);
          _pushCurvedAtlasLeaf(rosetteAcc, basePt, outDir, UP, lSize, col, 2, 0.26, 0.06, _calcWaveCoord(basePt), [0, 18, 0]);
        }

        // 弧形空心花茎：高风化下低垂歪斜、干瘦萎缩
        const h = (0.19 + rn() * 0.14) * (1.0 - weathering * 0.24);
        const leanBoost = 1.0 + weathering * 1.15;
        const tx = Math.cos(pa + (rn() - 0.5) * 0.8) * (0.032 + rn() * 0.05) * leanBoost;
        const tz = Math.sin(pa + (rn() - 0.5) * 0.8) * (0.032 + rn() * 0.05) * leanBoost;
        const c3 = new T.CatmullRomCurve3([
          V(ox, 0.008, oz),
          V(ox + tx * 0.45, h * (0.60 - weathering * 0.08), oz + tz * 0.45),
          V(ox + tx, h * (1.0 - weathering * 0.14), oz + tz),
        ]);
        const stemSw = 1.10;
        const stemR = 0.0058 * (1.0 - weathering * 0.28);
        _pushTaperedTube(stalkAcc, c3, 2, 3, u => stemR * (1 - u * 0.26), u => u * u * stemSw, 2.0, false);

        const tip = c3.getPoint(1);
        const tipTan = c3.getTangent(1).normalize();
        const tipWc = _calcWaveCoord(tip);

        // 真实生命周期分布：0% 全盛金黄花 -> 50% 成熟白绒球为主 -> 85%+ 几乎全吹秃成枯褐残托
        const roll = rn();
        const flowerCut = Math.max(0.0, 0.92 - weathering * 1.25);
        const puffSpan  = weathering < 0.55 ? (0.08 + weathering * 1.05) : Math.max(0.14, 0.66 - (weathering - 0.55) * 1.15);
        const puffCut   = Math.min(1.0, flowerCut + puffSpan);
        const mode = roll < flowerCut ? 'flower' : (roll < puffCut ? 'puff' : 'bald');

        // 总苞花托杯（随风化从鲜绿转枯褐）
        const cupHex = new T.Color(0x4b7034).lerp(new T.Color(0x6c5434), weathering).getHex();
        _pushVineBerry(flowerAcc, tip, tip.clone().addScaledVector(tipTan, -0.003), 0.011, cupHex, stemSw, tipWc);

        if (mode === 'flower') {
          // 多层放射状锯齿金黄花瓣（3 层共 22 瓣，真实层次感）
          const refU = Math.abs(tipTan.y) < 0.9 ? UP : new T.Vector3(1, 0, 0);
          const bx = new T.Vector3().crossVectors(refU, tipTan).normalize();
          const bz = new T.Vector3().crossVectors(tipTan, bx).normalize();
          const layers = [
            { n: 5, rad: 0.032, lift: 0.14, w: 0.0072, hex: 0xeeb926 },
            { n: 4,  rad: 0.024, lift: 0.42, w: 0.0062, hex: 0xf7cf3a },
            { n: 3,  rad: 0.014, lift: 0.76, w: 0.0052, hex: 0xd9961c },
          ];
          for (let li = 0; li < layers.length; li++) {
            const L = layers[li];
            const c = new T.Color(L.hex);
            for (let k = 0; k < L.n; k++) {
              const pa2 = (k / L.n) * TAU + li * 0.45 + rn() * 0.15;
              const pDir = bx.clone().multiplyScalar(Math.cos(pa2)).addScaledVector(bz, Math.sin(pa2)).addScaledVector(tipTan, L.lift).normalize();
              const side = new T.Vector3().crossVectors(tipTan, pDir).normalize();
              const p0 = tip.clone().addScaledVector(tipTan, 0.005);
              const pM = p0.clone().addScaledVector(pDir, L.rad * 0.62);
              const pTip = p0.clone().addScaledVector(pDir, L.rad);
              const vA = p0.clone().addScaledVector(side, -L.w * 0.4);
              const vB = p0.clone().addScaledVector(side, L.w * 0.4);
              const vC = pM.clone().addScaledVector(side, -L.w);
              const vD = pM.clone().addScaledVector(side, L.w);
              const tris = [[vA, vB, vD], [vA, vD, vC], [vC, vD, pTip]];
              for (const tri of tris) {
                for (const vp of tri) {
                  flowerAcc.pos.push(vp.x, vp.y, vp.z);
                  flowerAcc.col.push(c.r, c.g, c.b);
                  flowerAcc.sway.push(stemSw, tipWc, 0.25);
                  flowerAcc.pivot.push(tip.x, tip.y, tip.z);
                }
              }
            }
          }
        } else if (mode === 'puff') {
          // 成熟白绒球：褐色种子花托核心 + 28 簇随风飘散的独立白色伞毛（floatUp = true）
          const corePos = tip.clone().addScaledVector(tipTan, 0.011);
          _pushVineBerry(flowerAcc, tip, corePos, 0.0095, 0x5c4732, stemSw, tipWc);

          const tuftN = Math.max(8, Math.round(14 - Math.max(0, weathering - 0.45) * 18));
          const goldenAngle = Math.PI * (3 - Math.sqrt(5));
          for (let k = 0; k < tuftN; k++) {
            const y = 1 - (k / (tuftN - 1)) * 1.62; // 上半球到赤道下方
            const r = Math.sqrt(Math.max(0, 1 - y * y));
            const th = goldenAngle * k + i;
            const dir = new T.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).normalize();
            const side = new T.Vector3().crossVectors(Math.abs(dir.y) < 0.9 ? UP : new T.Vector3(1, 0, 0), dir).normalize();
            const side2 = new T.Vector3().crossVectors(dir, side).normalize();
            const len = 0.025 + rn() * 0.005;
            const capW = 0.0095;
            const anc = corePos.clone().addScaledVector(dir, 0.006);
            const topP = anc.clone().addScaledVector(dir, len);
            const cW = new T.Color(0xf6f3e8).lerp(new T.Color(0xe6e0cc), rn() * 0.35);

            // 75% 的绒毛会在中/强风中飘散并缓慢再生
            const willFly = rn() < (0.68 + weathering * 0.24);
            const dropThresh = willFly ? (0.36 + rn() * 0.42) : 0.0;
            const dropPer = 11.0 + rn() * 14.0;
            const dropPh = rn();

            // 十字交错小伞冠三角形
            const v0 = pappusAcc.pos.length / 3;
            const pts = [
              anc,
              topP.clone().addScaledVector(side, -capW),
              topP.clone().addScaledVector(side, capW),
              topP.clone().addScaledVector(side2, -capW),
              topP.clone().addScaledVector(side2, capW),
            ];
            for (const vp of pts) {
              pappusAcc.pos.push(vp.x, vp.y, vp.z);
              pappusAcc.col.push(cW.r, cW.g, cW.b);
              pappusAcc.sway.push(stemSw, tipWc, 0.38);
              pappusAcc.pivot.push(anc.x, anc.y, anc.z);
              pappusAcc.drop.push(dropThresh, dropPer, dropPh);
            }
            pappusAcc.idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 3, v0 + 4);
          }
        } else {
          // 高风化吹秃花托：只剩棕褐花托与 3–5 根残留白絮
          const corePos = tip.clone().addScaledVector(tipTan, 0.009);
          _pushVineBerry(flowerAcc, tip, corePos, 0.0095, 0x624d36, stemSw, tipWc);
          for (let k = 0; k < 4; k++) {
            const a2 = k * 1.6 + rn() * 0.8;
            const dir = new T.Vector3(Math.cos(a2) * 0.7, 0.7, Math.sin(a2) * 0.7).normalize();
            const side = new T.Vector3(-dir.z, 0.2, dir.x).normalize();
            const anc = corePos.clone().addScaledVector(dir, 0.006);
            const topP = anc.clone().addScaledVector(dir, 0.024);
            const v0 = pappusAcc.pos.length / 3;
            for (const vp of [anc, topP.clone().addScaledVector(side, -0.007), topP.clone().addScaledVector(side, 0.007)]) {
              pappusAcc.pos.push(vp.x, vp.y, vp.z);
              pappusAcc.col.push(0.92, 0.90, 0.84);
              pappusAcc.sway.push(stemSw, tipWc, 0.45);
              pappusAcc.pivot.push(anc.x, anc.y, anc.z);
              pappusAcc.drop.push(0.45 + rn() * 0.35, 13.0 + rn() * 10.0, rn());
            }
            pappusAcc.idx.push(v0, v0 + 1, v0 + 2);
          }
        }
      }

      _buildTubeAccMesh(stalkAcc, stalkMat, stemsG, true);
      _buildGroundFloraLeafMesh(rosetteAcc, foliageG, _getGroundFloraLeafMat(), _getGroundFloraLeafDepthMat(), true);
      _buildFlowerAccMesh(flowerAcc, blossomsG);
      if (pappusAcc.pos.length) {
        _buildGroundFloraLeafMesh(pappusAcc, blossomsG, _getPappusWindMat(), null, false);
      }

    } else if (variant === 'wildflowerMeadow') {
      // ==================== 5) wildflowerMeadow：昭和野花草丛（有机土床 + 3D 弧形基生叶 + 拱形花茎 + 多色立体野花 + GPU 风动） ====================
      const spreadR = opts.size ? clamp(opts.size * 0.72, 0.22, 0.56) : 0.34;
      _addGroundSoilBase(soilG, rn, weathering, spreadR, 0.036, spreadR * 0.92, seed, { subMounds: 2, pebbles: 4, pebbleScale: 0.022, withMoss: true, soilMode });

      const stalkHex = new T.Color(0x4b7438).lerp(new T.Color(0x7c7448), weathering * 0.75).getHex();
      const stalkMat = _getVineStemWindMat(HKP.makeWeatheredMat(stalkHex, { seed: seed + 19, weathering, style: 'wood' }));
      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const leafAcc = { pos: [], uv: [], col: [], sway: [], pivot: [], drop: [], idx: [] };
      const flowerAcc = { pos: [], col: [], sway: [], pivot: [], idx: [] };

      const leafKeep = Math.max(0.24, 1.0 - weathering * 0.65);
      const rosetteN = Math.round((8 + Math.floor(rn() * 3)) * leafKeep);
      for (let i = 0; i < rosetteN; i++) {
        const a = (i / Math.max(1, rosetteN)) * TAU + (rn() - 0.5) * 0.42;
        const rOff = spreadR * (0.12 + rn() * 0.42);
        const orig = V(Math.cos(a) * rOff, 0.018, Math.sin(a) * rOff);
        const dir = V(Math.cos(a) * (0.72 + rn() * 0.28), 0.36 + rn() * 0.45, Math.sin(a) * (0.72 + rn() * 0.28)).normalize();
        const isDry = rn() < weathering * 0.72;
        const col = _pickVineLeafColor(rn, weathering, 0.45, isDry);
        _pushCurvedAtlasLeaf(leafAcc, orig, dir, UP, (0.124 + rn() * 0.073) * (spreadR / 0.34), col, isDry ? 3 : 0, 0.26 + weathering * 0.22, 0.14 + rn() * 0.12, _calcWaveCoord(orig), [0, 0, 0]);
      }

      const palMode = opts.palette || 'mixed'; // mixed | daisy | pink | gold
      const palMap = {
        daisy: [0xfaf7ee, 0xf4efe0, 0xfffaf0],
        pink:  [0xea7894, 0xf5a2b6, 0xdc5e7e],
        gold:  [0xf6da62, 0xedc044, 0xf9e68e],
        mixed: [0xfaf7ee, 0xea7894, 0xf6da62, 0xf5a2b6, 0xf4efe0],
      };
      const pCols = palMap[palMode] || palMap.mixed;
      const stemCount = Math.max(4, Math.round((5.4 + Math.floor(rn() * 3)) * (1.0 - weathering * 0.52)));
      for (let i = 0; i < stemCount; i++) {
        const a = (i / stemCount) * TAU + (rn() - 0.5) * 0.55;
        const rBase = spreadR * (0.08 + rn() * 0.46);
        const h = (0.20 + rn() * 0.24) * (spreadR / 0.34) * (1.0 - weathering * 0.22);
        const reach = spreadR * (0.34 + rn() * 0.62);
        const p0 = V(Math.cos(a) * rBase, 0.014, Math.sin(a) * rBase);
        const p1 = V(Math.cos(a) * (rBase + reach * 0.48), h * 0.62, Math.sin(a) * (rBase + reach * 0.48));
        const p2 = V(Math.cos(a) * (rBase + reach), h, Math.sin(a) * (rBase + reach));
        const sCrv = new T.CatmullRomCurve3([p0, p1, p2]);
        const sSway = (u) => Math.pow(u, 1.35) * 0.42;
        _pushTaperedTube(stemAcc, sCrv, 3, 3, (u) => mix(0.0065, 0.0028, u), sSway, 1.8, false);
        const tip = sCrv.getPoint(1.0);
        const nDir = V(Math.cos(a) * 0.28, 0.94, Math.sin(a) * 0.28).normalize();
        const fHex = pCols[(i + seed) % pCols.length];
        const fSize = (0.039 + rn() * 0.019) * (spreadR / 0.34);
        _pushVineFlower(flowerAcc, p1, tip, nDir, fSize, fHex, sSway(1.0), _calcWaveCoord(tip), rn() < 0.22);
      }

      _buildTubeAccMesh(stemAcc, stalkMat, stemsG, false);
      _buildGroundFloraLeafMesh(leafAcc, foliageG, _getGroundFloraLeafMat(), _getGroundFloraLeafDepthMat(), true);
      _buildFlowerAccMesh(flowerAcc, blossomsG);

    } else {
      // ==================== 6) wildShrub：木质分枝野灌木（一体板根 + 多级扭枝 + 紧贴枝条手绘锯齿叶 + 落叶再生 + 野花浆果） ====================
      _addGroundSoilBase(soilG, rn, weathering, 0.38, 0.052, 0.38, seed, { subMounds: 3, pebbles: 6, pebbleScale: 0.026, withMoss: true, soilMode });

      const barkHex = new T.Color(0x523f2c).lerp(new T.Color(0x746b5c), weathering * 0.72).getHex();
      const barkMat = _getVineStemWindMat(HKP.makeWeatheredMat(barkHex, { seed, weathering, style: 'wood' }));

      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const leafAcc = { pos: [], uv: [], col: [], sway: [], pivot: [], drop: [], idx: [] };
      const blossomAcc = { pos: [], col: [], sway: [], pivot: [], idx: [] };

      const leafKeep = Math.max(0.14, 1.0 - Math.pow(weathering, 1.12) * 0.86);
      const mainCount = 6 + Math.floor(rn() * 2);

      const populateTwigLeaves = (curve3, startU, count, baseSize, swayFn, leafDirBias) => {
        for (let l = 0; l < count; l++) {
          const u = startU + (l / Math.max(1, count - 1)) * (0.98 - startU);
          const pt = curve3.getPoint(u);
          const tan = curve3.getTangent(u).normalize();
          const side = new T.Vector3().crossVectors(UP, tan);
          if (side.lengthSq() < 0.01) side.set(1, 0, 0);
          side.normalize();
          // 对生/簇生双叶节点，保证低风化时灌木冠层饱满蓬松
          for (const pairSide of [-1, 1]) {
            if (rn() > leafKeep) continue;
            const outDir = side.clone().multiplyScalar(pairSide * (0.62 + rn() * 0.38))
              .addScaledVector(tan, 0.25 + rn() * 0.35)
              .add(V(0, 0.12 + leafDirBias + (rn() - 0.25) * 0.36, 0))
              .normalize();
            const isDry = rn() < (weathering * 0.78);
            const tileIdx = isDry ? 3 : 0; // Tile 0 灌木锯齿叶 / Tile 3 风化缺刻残叶
            const sz = baseSize * 1.20 * (0.88 + (1 - u) * 0.36) * (0.85 + rn() * 0.32);
            const col = _pickVineLeafColor(rn, weathering, u, isDry);
            const willDrop = rn() < (0.20 + weathering * 0.34);
            _pushCurvedAtlasLeaf(leafAcc, pt, outDir, UP, sz, col, tileIdx, 0.24 + weathering * 0.26, swayFn(u), _calcWaveCoord(pt), [willDrop ? (0.48 + rn() * 0.40) : 0, 13.5 + rn() * 14.0, rn()]);
          }
        }
      };

      for (let t = 0; t < mainCount; t++) {
        const a = (t / mainCount) * TAU + (rn() - 0.5) * 0.45;
        const spread = 0.38 + rn() * 0.22;
        const h = 0.44 + rn() * 0.26;
        const ox = Math.cos(a) * (0.02 + rn() * 0.04);
        const oz = Math.sin(a) * (0.02 + rn() * 0.04);
        const dx = Math.cos(a), dz = Math.sin(a);
        const sx = -dz, sz = dx;

        const mainCurve = new T.CatmullRomCurve3([
          V(ox, -0.015, oz),
          V(ox + dx * spread * 0.28 + sx * (rn() - 0.5) * 0.06, h * 0.34, oz + dz * spread * 0.28 + sz * (rn() - 0.5) * 0.06),
          V(ox + dx * spread * 0.65 + sx * (rn() - 0.5) * 0.10, h * 0.72, oz + dz * spread * 0.65 + sz * (rn() - 0.5) * 0.10),
          V(ox + dx * spread, h, oz + dz * spread),
        ]);
        const rBase = 0.018 + rn() * 0.006;
        const mainSway = u => Math.pow(u, 1.65) * 0.62;
        _pushTaperedTube(stemAcc, mainCurve, 3, 3, u => rBase * (1 - u * 0.74), mainSway, 2.2, true);

        // 主干一体板根（从 u=0.06..0.12 直接分叉入土，零断裂！）
        const flareN = 2 + Math.floor(rn() * 2);
        for (let fl = 0; fl < flareN; fl++) {
          const uF = 0.06 + fl * 0.025 + rn() * 0.02;
          const fStart = mainCurve.getPoint(uF);
          const fAng = a + (fl - (flareN - 1) * 0.5) * 1.15 + (rn() - 0.5) * 0.45;
          const fLen = 0.10 + rn() * 0.09;
          const fCurve = new T.CatmullRomCurve3([
            fStart.clone(),
            V(fStart.x + Math.cos(fAng) * fLen * 0.48, Math.max(0.018, fStart.y * 0.45), fStart.z + Math.sin(fAng) * fLen * 0.48),
            V(fStart.x + Math.cos(fAng) * fLen, -0.012, fStart.z + Math.sin(fAng) * fLen),
          ]);
          _pushTaperedTube(stemAcc, fCurve, 1, 3, u => rBase * (0.62 - u * 0.46), () => 0, 1.4, false);
        }

        // 主枝中后段叶片
        populateTwigLeaves(mainCurve, 0.34, 3 + Math.floor(rn() * 2), 0.105, mainSway, 0.05);

        // 二级分叉枝条
        const forks = 2 + Math.floor(rn() * 2);
        for (let fk = 0; fk < forks; fk++) {
          const uFork = 0.30 + (fk / forks) * 0.45 + rn() * 0.08;
          const fOrig = mainCurve.getPoint(uFork);
          const fTan = mainCurve.getTangent(uFork);
          const fAng = a + (fk % 2 === 0 ? 1 : -1) * (0.55 + rn() * 0.55);
          const fLen = 0.18 + rn() * 0.16;
          const fLift = 0.08 + rn() * 0.14;
          const forkCurve = new T.CatmullRomCurve3([
            fOrig.clone(),
            fOrig.clone().add(V(Math.cos(fAng) * fLen * 0.52 + fTan.x * 0.04, fLift * 0.65, Math.sin(fAng) * fLen * 0.52 + fTan.z * 0.04)),
            fOrig.clone().add(V(Math.cos(fAng) * fLen, fLift, Math.sin(fAng) * fLen)),
          ]);
          const parentSw = mainSway(uFork);
          const forkSway = u => parentSw + u * u * 0.34;
          const rFork = rBase * (0.58 - uFork * 0.25);
          _pushTaperedTube(stemAcc, forkCurve, 2, 3, u => rFork * (1 - u * 0.70), forkSway, 2.0, true);

          // 二级枝紧贴叶片
          populateTwigLeaves(forkCurve, 0.20, 2 + Math.floor(rn() * 2), 0.088, forkSway, 0.08);

          // 枝梢野花 / 浆果（随 weathering 减少并由白花转为暗红干果）
          const tip = forkCurve.getPoint(0.96);
          const tipSw = forkSway(0.96);
          const tipWc = _calcWaveCoord(tip);
          if (rn() < (0.50 - weathering * 0.32)) {
            if (weathering > 0.58 && rn() < 0.65) {
              // 暗红野果簇
              for (let bi = 0; bi < 2; bi++) {
                const off = V((rn() - 0.5) * 0.022, (rn() - 0.5) * 0.018, (rn() - 0.5) * 0.022);
                _pushVineBerry(blossomAcc, tip, tip.clone().add(off), 0.010 + rn() * 0.003, weathering > 0.8 ? 0x6b2824 : 0xa83630, tipSw, tipWc);
              }
            } else {
              const petalHex = rn() < 0.65 ? 0xf6f0de : 0xf4d8d2;
              const nDir = V(Math.cos(fAng) * 0.35, 0.9, Math.sin(fAng) * 0.35).normalize();
              _pushVineFlower(blossomAcc, tip, tip.clone().addScaledVector(nDir, 0.008), nDir, 0.033 + rn() * 0.012, petalHex, tipSw, tipWc, rn() < 0.22);
            }
          }
        }
      }

      _buildTubeAccMesh(stemAcc, barkMat, stemsG, true);
      _buildGroundFloraLeafMesh(leafAcc, foliageG, _getGroundFloraLeafMat(), _getGroundFloraLeafDepthMat(), true);
      _buildFlowerAccMesh(blossomAcc, blossomsG);
    }

    // 显式触发碰撞（v3.2 植被类规范）：全部 5 种地表植被均配置粗粒度圆柱 trigger 触发体（穿过摇曳发声，绝不挡脚！）
    if (variant === 'wildShrub') {
      root.userData.colliders = [HKP.colliderCylinder('shrub_trigger', [0, 0, 0], [0, 0.78, 0], 0.58, { kind: 'trigger' })];
    } else if (variant === 'fern') {
      root.userData.colliders = [HKP.colliderCylinder('fern_trigger', [0, 0, 0], [0, 0.48, 0], 0.54, { kind: 'trigger' })];
    } else if (variant === 'grassTuft') {
      root.userData.colliders = [HKP.colliderCylinder('grass_trigger', [0, 0, 0], [0, 0.36, 0], 0.34, { kind: 'trigger' })];
    } else if (variant === 'dandelion') {
      root.userData.colliders = [HKP.colliderCylinder('dandelion_trigger', [0, 0, 0], [0, 0.34, 0], 0.32, { kind: 'trigger' })];
    } else if (variant === 'wildflowerMeadow') {
      root.userData.colliders = [HKP.colliderCylinder('wildflower_trigger', [0, 0, 0], [0, 0.38, 0], 0.40, { kind: 'trigger' })];
    } else {
      // moss：低矮贴地触发垫（踩过触发湿润脚步声/青苔微粒）
      root.userData.colliders = [HKP.colliderCylinder('moss_trigger', [0, 0, 0], [0, 0.08, 0], 0.44, { kind: 'trigger' })];
    }

    // [Exp C3] 斜坡自适应防穿模：当传入 slopeNormal（地形法线 [nx,ny,nz] 或 Vector3）时，
    // 土盘 100% 贴合坡面法线并微埋 2cm（下坡悬空 = 0cm），叶茎/叶冠按向光性回正 65%（自然微倾不歪倒，青苔 100% 贴坡）
    if (opts.slopeNormal) {
      const sn = Array.isArray(opts.slopeNormal)
        ? new T.Vector3(opts.slopeNormal[0], opts.slopeNormal[1], opts.slopeNormal[2])
        : opts.slopeNormal.clone();
      if (sn.lengthSq() > 1e-6) {
        sn.normalize();
        const invRy = new T.Quaternion().setFromAxisAngle(UP, -(opts.ry || 0));
        const localN = sn.clone().applyQuaternion(invRy).normalize();
        const qFull = new T.Quaternion().setFromUnitVectors(UP, localN);
        soilG.quaternion.copy(qFull);
        const embed = opts.slopeEmbed != null ? opts.slopeEmbed : 0.022;
        root.position.y -= embed;
        if (variant === 'moss') {
          stemsG.quaternion.copy(qFull);
          foliageG.quaternion.copy(qFull);
          blossomsG.quaternion.copy(qFull);
        } else {
          const qPhoto = new T.Quaternion().slerpQuaternions(new T.Quaternion(), qFull, 0.35);
          stemsG.quaternion.copy(qPhoto);
          foliageG.quaternion.copy(qPhoto);
          blossomsG.quaternion.copy(qPhoto);
        }
      }
    }

    return HKP.finalizeProp(root, { stems: stemsG, foliage: foliageG, blossoms: blossomsG, soil: soilG }, 'foliage_erosion/groundFlora', seed, weathering);
  }

  // 3) 幽微荧光菌菇群（光坂町合法自然生物微光源之一：4 生态变体 · 0 PointLight · 4~5 Draw Calls）
  let _bioCapMat = null;
  let _bioStemMat = null;
  let _bioSporeMat = null;

  function _getBioCapMat() {
    if (_bioCapMat) return _bioCapMat;
    const wx = _getWxUniforms();
    const uNight = wx.uNightMix || { value: 0.0 };
    const mat = HKP.makeToonMat({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.DoubleSide,
      unique: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = wx.uWindTime;
      shader.uniforms.uWindStrength = wx.uWindStrength;
      shader.uniforms.uWindDir = wx.uWindDir || { value: new T.Vector2(0.92, 0.39) };
      shader.uniforms.uNightMix = uNight;
      if (!wx.uMushroomHit) wx.uMushroomHit = { value: new T.Vector4(0, -99, 0, -99) };
      shader.uniforms.uMushroomHit = wx.uMushroomHit;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec3 aSway;
attribute vec3 aDrop;
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;
uniform vec4 uMushroomHit;
varying vec4 vBio;
varying float vAllowSnow;
varying float vFungusStem;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
// [Batch-safe attrs] glow/phase ride aDrop.xy; aDrop.z >= 0 is the cap rim,
// aDrop.z = -1 marks stem/soil vertices. alive (cap) or allowSnow (stem) rides aSway.z.
// This lets caps and stems share one material and still merge across instances.
float isFungusStem = 1.0 - step(-0.5, aDrop.z);
vFungusStem = isFungusStem;
vBio = vec4(aDrop.x, aDrop.y, max(aDrop.z, 0.0), aSway.z);
vAllowSnow = mix(1.0 - step(0.001, aSway.z), aSway.z, isFungusStem);
{
  float bW = aSway.x;
  float wc = aSway.y;
  vec3 rootW = modelMatrix[3].xyz;
  float pHash = fract(sin(dot(rootW.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float fMul = 0.82 + pHash * 0.36;
  float travel = dot(rootW.xz, uWindDir) * 0.58;
  float w = max(0.05, uWindStrength);
  float wave = sin(uWindTime * (1.25 + w * 1.1) * fMul - wc - travel + pHash * 6.28318) * 0.55 + smoothstep(0.22, 0.95, w) * 0.50;
  float d = wave * 0.14 * bW * w;
  transformed += vec3(uWindDir.x * d, -abs(d) * 0.12, uWindDir.y * d);
  if (uMushroomHit.w > -50.0 && isFungusStem < 0.5) {
    float elM = uWindTime - uMushroomHit.w;
    if (elM >= 0.0 && elM < 2.0) {
      vec3 wCap = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vec2 mDiff = wCap.xz - uMushroomHit.xz;
      float dXZ = length(mDiff);
      float dY = abs(wCap.y - uMushroomHit.y);
      if (dXZ < 0.28 && dY < 0.55) {
        float mMask = smoothstep(0.28, 0.04, dXZ);
        float env = exp(-elM * 2.8) * sin(elM * 17.0) * mMask;
        vec2 mDir = dXZ > 0.005 ? (mDiff / dXZ) : vec2(0.7, 0.7);
        transformed.y += env * 0.042;
        transformed.x += mDir.x * env * 0.048;
        transformed.z += mDir.y * env * 0.048;
      }
    }
  }
}`);
      applyHKSnowV2Shader(
        shader,
        false,
        'uniform float uWindTime;\nuniform float uNightMix;\nvarying vec4 vBio;\nvarying float vAllowSnow;\nvarying float vFungusStem;',
        ''
      );
      shader.fragmentShader = shader.fragmentShader
        .replace('if (uSnowCover > 0.01) {', 'if (uSnowCover > 0.01 && vAllowSnow > 0.5) {')
        .replace(
        '#include <opaque_fragment>',
        `{
  if (vFungusStem > 0.5) {
    if (vBio.x > 0.01) {
      float sPulse = 0.80 + 0.20 * sin(uWindTime * 1.45 + vBio.y);
      float sEnv = mix(0.10, 0.62, uNightMix) * (1.0 + uWetness * 0.18);
      outgoingLight += vec3(0.32, 0.92, 0.82) * vBio.x * sPulse * sEnv * (1.0 - hkSnAmt * 0.85);
    }
  } else {
    float bioAlive = vBio.w;
    if (bioAlive > 0.01) {
      float bioPulse = 0.80 + 0.20 * sin(uWindTime * 1.45 + vBio.y);
      float wetBoost = 1.0 + uWetness * 0.24;
      float envBoost = mix(0.32, 2.35, uNightMix);
      float spotN = fract(sin(dot(floor(vWorldPos * 36.0), vec3(127.1, 311.7, 74.7))) * 43758.5453);
      float capFreckle = step(0.84, spotN) * (1.0 - vBio.z) * 0.46 * vBio.x;
      float snowMask = 1.0 - hkSnAmt * 0.82;
      float capFloor = 0.52 + vBio.x * 1.25 + capFreckle;
      // 压芯约 30%：保留通透翡翠菌盖纹理与柔和自发光，绝不炸白
      float glowAmt = capFloor * bioPulse * wetBoost * envBoost * bioAlive * snowMask * 0.70;
      vec3 gillGlow = vec3(0.28, 1.00, 0.88);
      vec3 rimGlow  = vec3(0.42, 0.96, 0.94);
      vec3 bioTint  = mix(rimGlow, gillGlow, smoothstep(0.30, 0.90, vBio.x));
      outgoingLight += bioTint * glowAmt * mix(0.84, 1.18, smoothstep(0.50, 0.95, vBio.x));
    }
  }
}
#include <opaque_fragment>`
      );
    };
    mat.customProgramCacheKey = () => 'hikari_bio_fungus_v2_snow2';
    mat.needsUpdate = true;
    _bioCapMat = mat;
    return mat;
  }

  function _getBioStemMat() {
    if (_bioStemMat) return _bioStemMat;
    const wx = _getWxUniforms();
    const uNight = wx.uNightMix || { value: 0.0 };
    const mat = HKP.makeToonMat({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: toonRamp,
      side: T.FrontSide,
      unique: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = wx.uWindTime;
      shader.uniforms.uWindStrength = wx.uWindStrength;
      shader.uniforms.uWindDir = wx.uWindDir || { value: new T.Vector2(0.92, 0.39) };
      shader.uniforms.uNightMix = uNight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec3 aSway;
attribute vec3 aDrop;
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;
varying vec2 vStemGlow;
varying float vAllowSnow;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vStemGlow = aDrop.xy;
vAllowSnow = aSway.z;
{
  float bW = aSway.x;
  float wc = aSway.y;
  vec3 rootW = modelMatrix[3].xyz;
  float pHash = fract(sin(dot(rootW.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float fMul = 0.82 + pHash * 0.36;
  float travel = dot(rootW.xz, uWindDir) * 0.58;
  float w = max(0.05, uWindStrength);
  float wave = sin(uWindTime * (1.25 + w * 1.1) * fMul - wc - travel + pHash * 6.28318) * 0.55 + smoothstep(0.22, 0.95, w) * 0.50;
  float d = wave * 0.14 * bW * w;
  transformed += vec3(uWindDir.x * d, -abs(d) * 0.12, uWindDir.y * d);
}`);
      applyHKSnowV2Shader(
        shader,
        false,
        'uniform float uWindTime;\nuniform float uNightMix;\nvarying vec2 vStemGlow;\nvarying float vAllowSnow;',
        ''
      );
      shader.fragmentShader = shader.fragmentShader
        .replace('if (uSnowCover > 0.01) {', 'if (uSnowCover > 0.01 && vAllowSnow > 0.5) {')
        .replace(
        '#include <opaque_fragment>',
        `if (vStemGlow.x > 0.01) {
  float sPulse = 0.80 + 0.20 * sin(uWindTime * 1.45 + vStemGlow.y);
  float sEnv = mix(0.10, 0.62, uNightMix) * (1.0 + uWetness * 0.18);
  outgoingLight += vec3(0.32, 0.92, 0.82) * vStemGlow.x * sPulse * sEnv * (1.0 - hkSnAmt * 0.85);
}
#include <opaque_fragment>`
      );
    };
    mat.customProgramCacheKey = () => 'hikari_bio_stem_v1_snow2';
    mat.needsUpdate = true;
    _bioStemMat = mat;
    return mat;
  }

  function _getBioSporeMat() {
    if (_bioSporeMat) return _bioSporeMat;
    const wx = _getWxUniforms();
    const uNight = wx.uNightMix || { value: 0.0 };
    const mat = new T.ShaderMaterial({
      uniforms: {
        uWindTime: wx.uWindTime,
        uWindStrength: wx.uWindStrength,
        uWindDir: wx.uWindDir || { value: new T.Vector2(0.92, 0.39) },
        uNightMix: uNight,
        uWetness: wx.uWetness,
      },
      vertexShader: `
attribute vec2 aCorner;
attribute vec4 aSporeParam;
attribute vec3 aSporeColor;
attribute float aGlowKind;
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;
uniform float uNightMix;
varying vec2 vCorner;
varying vec3 vSporeColor;
varying float vAlpha;
varying float vKind;
varying float vPhase;

void main() {
  vCorner = aCorner;
  vSporeColor = aSporeColor;
  vKind = aGlowKind;
  vPhase = aSporeParam.y;
  if (aGlowKind < 0.5) {
    float period = max(4.0, aSporeParam.x);
    float ph = fract(uWindTime / period + aSporeParam.y);
    float riseH = aSporeParam.z;
    float sz = aSporeParam.w;
    float fadeIn = smoothstep(0.0, 0.14, ph);
    float fadeOut = 1.0 - smoothstep(0.70, 1.0, ph);
    float alpha = fadeIn * fadeOut;

    float swirlAng = ph * 5.2 + aSporeParam.y * 12.56;
    float swirlR = (0.018 + 0.045 * ph);
    float windPush = (0.06 + uWindStrength * 0.34) * ph;
    vec3 worldOff = vec3(
      cos(swirlAng) * swirlR + uWindDir.x * windPush,
      riseH * ph,
      sin(swirlAng) * swirlR + uWindDir.y * windPush * 0.85
    );

    vec4 mvPos = modelViewMatrix * vec4(position + worldOff, 1.0);
    float pulse = 0.82 + 0.18 * sin(uWindTime * 3.2 + aSporeParam.y * 19.0);
    float dynSz = sz * pulse * (0.72 + 0.38 * alpha) * mix(0.88, 1.18, uNightMix);
    mvPos.xy += aCorner * dynSz;
    gl_Position = projectionMatrix * mvPos;
    vAlpha = alpha;
  } else {
    // Kinds 1/2 are the soft bio halo (billboard) and ground bounce (authored XZ disc).
    // They share this draw call so a mushroom cluster stays at 1 transparent DC.
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    if (aGlowKind < 1.5) mvPos.xy += aCorner * vec2(aSporeParam.z, aSporeParam.w);
    gl_Position = projectionMatrix * mvPos;
    vAlpha = aSporeParam.x;
  }
}`,
      fragmentShader: `
uniform float uWindTime;
uniform float uNightMix;
uniform float uWetness;
varying vec2 vCorner;
varying vec3 vSporeColor;
varying float vAlpha;
varying float vKind;
varying float vPhase;

void main() {
  float d = length(vCorner);
  if (d > 1.0) discard;
  if (vKind < 0.5) {
    float core = smoothstep(1.0, 0.08, d);
    float hot = smoothstep(0.45, 0.0, d);
    vec3 col = mix(vSporeColor, vec3(0.92, 1.0, 0.98), hot * 0.65);
    float envOp = mix(0.55, 0.96, uNightMix) * (1.0 + uWetness * 0.12);
    gl_FragColor = vec4(col, core * vAlpha * envOp);
  } else {
    float soft = 0.42 * pow(max(0.0, 1.0 - d), 1.8);
    float pulse = 0.86 + 0.14 * sin(uWindTime * 1.45 + vPhase);
    float env = mix(vKind < 1.5 ? 0.03 : 0.06, vKind < 1.5 ? 0.22 : 0.36, uNightMix) * pulse * vAlpha;
    gl_FragColor = vec4(vSporeColor, soft * env);
  }
}`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    _bioSporeMat = mat;
    return mat;
  }

  // 合批推送带顶点色与顶部微光的有机弯柄/菌丝（保证与伞盖同相风摆、外向法线）
  function _pushBioTube(acc, curve, segs, radialSegs, radFn, swayFn, colBase, colTip, glowTip, phase, allowSnow = 0) {
    const frames = curve.computeFrenetFrames(segs, false);
    const pts = curve.getPoints(segs);
    const baseIdx = acc.pos.length / 3;
    const tmpC = new T.Color();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = pts[i];
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const r = Math.max(0.0018, radFn(u));
      const sw = swayFn(u);
      const wc = _calcWaveCoord(p);
      tmpC.copy(colBase).lerp(colTip, Math.pow(u, 0.85));
      const sg = Math.pow(u, 2.2) * glowTip;
      for (let j = 0; j <= radialSegs; j++) {
        const ang = (j / radialSegs) * TAU;
        const cs = Math.cos(ang), sn = Math.sin(ang);
        const nx = cs * N.x + sn * B.x;
        const ny = cs * N.y + sn * B.y;
        const nz = cs * N.z + sn * B.z;
        acc.pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
        acc.norm.push(nx, ny, nz);
        acc.col.push(tmpC.r, tmpC.g, tmpC.b);
        acc.sway.push(sw, wc, 0);
        acc.drop.push(sg, phase, -1);
      }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = baseIdx + i * stride + j;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        acc.idx.push(a, d, b, b, d, c);
      }
    }
    // 顶端封口（外向绕序）
    const tipP = pts[segs];
    const tipT = frames.tangents[segs];
    const tipIdx = acc.pos.length / 3;
    acc.pos.push(tipP.x, tipP.y, tipP.z);
    acc.norm.push(tipT.x, tipT.y, tipT.z);
    acc.col.push(colTip.r, colTip.g, colTip.b);
    acc.sway.push(swayFn(1), _calcWaveCoord(tipP), allowSnow);
    acc.drop.push(glowTip, phase, -1);
    const lastRow = baseIdx + segs * stride;
    for (let j = 0; j < radialSegs; j++) {
      acc.idx.push(lastRow + j, lastRow + j + 1, tipIdx);
    }
  }

  // 合批推送立体 3D 菌盖 + 放射状菌褶（支持 umbrella | bell | bracket | amanita | porcini | chanterelle | morel | inkcap）
  function _pushBioMushroomCap(acc, cfg) {
    const {
      center, upDir, fwdDir, radius, height, style,
      weathering, rn, swayW, waveCoord, phase,
      cCrown, cRim, cGill, aliveFactor, allowSnow = 0,
    } = cfg;

    // 构建局部正交基 (right, up, fwd)
    const up = upDir.clone().normalize();
    let fwd = fwdDir ? fwdDir.clone() : new T.Vector3(0, 0, 1);
    fwd.addScaledVector(up, -fwd.dot(up));
    if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0).addScaledVector(up, -up.x);
    fwd.normalize();
    const right = new T.Vector3().crossVectors(up, fwd).normalize();

    const toW = (lx, ly, lz) => new T.Vector3(
      center.x + right.x * lx + up.x * ly + fwd.x * lz,
      center.y + right.y * lx + up.y * ly + fwd.y * lz,
      center.z + right.z * lx + up.z * ly + fwd.z * lz
    );
    const pushV = (p, col, gw, rm) => {
      const idx = acc.pos.length / 3;
      acc.pos.push(p.x, p.y, p.z);
      acc.col.push(col.r, col.g, col.b);
      // aliveFactor rides aSway.z (0 => normal snow-capable wild mushrooms); glow/phase/rim ride aDrop.
      acc.sway.push(swayW, waveCoord, aliveFactor);
      acc.drop.push(gw, phase, rm);
      return idx;
    };

    const ruffleFreq = 4 + Math.floor(rn() * 4);
    const ruffleOff = rn() * TAU;
    const notchAng = rn() * TAU;
    const hasNotch = weathering > 0.45 && rn() < (weathering - 0.35) * 1.15;
    const tmpC = new T.Color();

    if (style === 'bracket') {
      // 扇形层叠壁缝多孔菌（沿 +fwd 伸展，厚实波浪裙边 + 底面菌孔）
      const segU = 6;
      const rings = [
        { r: 0.08, yt: 0.18, yb: -0.16, t: 0.0 },
        { r: 0.62, yt: 0.18, yb: -0.08, t: 0.62 },
        { r: 1.00, yt: 0.02, yb: -0.01, t: 1.0 },
      ];
      const topGrid = [];
      const botGrid = [];
      for (let ri = 0; ri < rings.length; ri++) {
        const rg = rings[ri];
        const tRow = [], bRow = [];
        for (let si = 0; si <= segU; si++) {
          const u = si / segU;
          const ang = (u - 0.5) * Math.PI * 0.96;
          const waveR = 1.0 + Math.sin(u * Math.PI * ruffleFreq + ruffleOff) * (0.07 + weathering * 0.08) * rg.t;
          let notchMul = 1.0;
          if (hasNotch) {
            const da = Math.abs(u - 0.5 - Math.sin(notchAng) * 0.32);
            if (da < 0.10) notchMul = 1.0 - (1.0 - da / 0.10) * 0.32 * rg.t;
          }
          const rr = radius * rg.r * waveR * notchMul;
          const lx = Math.sin(ang) * rr * 1.12;
          const lz = Math.cos(ang) * rr * 0.92;
          const waveY = Math.cos(u * Math.PI * (ruffleFreq - 1) + ruffleOff) * height * 0.16 * rg.t;
          const droop = -weathering * height * 0.32 * rg.t * rg.t;
          const band = 0.84 + 0.16 * Math.sin(rg.t * 16.0);
          tmpC.copy(cCrown).lerp(cRim, Math.pow(rg.t, 1.15)).multiplyScalar(band);
          const topGlow = (0.14 + 0.56 * Math.pow(rg.t, 1.6));
          tRow.push(pushV(toW(lx, height * rg.yt + waveY + droop, lz), tmpC, topGlow, rg.t));

          const botCol = cGill.clone().lerp(cRim, rg.t * 0.35);
          bRow.push(pushV(toW(lx, height * rg.yb + waveY * 0.65 + droop, lz), botCol, 0.94 - rg.t * 0.14, rg.t));
        }
        topGrid.push(tRow);
        botGrid.push(bRow);
      }
      for (let ri = 0; ri < rings.length - 1; ri++) {
        for (let si = 0; si < segU; si++) {
          const a = topGrid[ri][si], b = topGrid[ri + 1][si], c = topGrid[ri + 1][si + 1], d = topGrid[ri][si + 1];
          acc.idx.push(a, b, d, b, c, d);
          const ba = botGrid[ri][si], bb = botGrid[ri + 1][si], bc = botGrid[ri + 1][si + 1], bd = botGrid[ri][si + 1];
          acc.idx.push(ba, bd, bb, bb, bd, bc);
        }
      }
      const lastR = rings.length - 1;
      for (let si = 0; si < segU; si++) {
        const t0 = topGrid[lastR][si], t1 = topGrid[lastR][si + 1];
        const b0 = botGrid[lastR][si], b1 = botGrid[lastR][si + 1];
        acc.idx.push(t0, b0, t1, b0, b1, t1);
      }
      return;
    }

    if (style === 'morel') {
      // 蜂窝羊肚菌：卵圆锥形纵向蜂窝褶皱菌盖（合批进 capAcc，无多余 Draw Call）
      const segU = 6;
      const rings = [
        { r: 0.00, y: 1.00, t: 0.00 },
        { r: 0.82, y: 0.56, t: 0.48 },
        { r: 0.98, y: 0.26, t: 0.74 },
        { r: 0.78, y: 0.00, t: 0.94 },
        { r: 0.34, y: -0.06, t: 1.00 },
      ];
      const apexIdx = pushV(toW(0, height * 1.0, 0), cCrown.clone().multiplyScalar(0.85), 0.1, 0.0);
      const rows = [];
      for (let ri = 1; ri < rings.length; ri++) {
        const rg = rings[ri];
        const row = [];
        for (let si = 0; si < segU; si++) {
          const ang = (si / segU) * TAU;
          // 蜂窝凹凸脊棱（奇偶交替形成羊肚菌坑洞质感）
          const pit = ((si + ri) % 2 === 0) ? 1.13 : 0.84;
          const rr = radius * rg.r * pit;
          const ry = height * rg.y + (((si + ri) % 2 === 0) ? height * 0.03 : -height * 0.02);
          tmpC.copy(cCrown).lerp(cRim, ((si + ri) % 2 === 0) ? 0.58 : 0.08);
          row.push(pushV(toW(Math.cos(ang) * rr, ry, Math.sin(ang) * rr), tmpC, 0.0, rg.t));
        }
        rows.push(row);
      }
      for (let si = 0; si < segU; si++) {
        const sn = (si + 1) % segU;
        acc.idx.push(apexIdx, rows[0][sn], rows[0][si]);
      }
      for (let ri = 0; ri < rows.length - 1; ri++) {
        for (let si = 0; si < segU; si++) {
          const sn = (si + 1) % segU;
          acc.idx.push(rows[ri][si], rows[ri][sn], rows[ri + 1][si], rows[ri][sn], rows[ri + 1][sn], rows[ri + 1][si]);
        }
      }
      return;
    }

    // 伞形 / 吊钟 / 毒蝇伞 / 牛肝菌 / 鸡油菌 / 鬼伞 3D 轮廓
    const segU = 14;
    const isBell = style === 'bell';
    const isAmanita = style === 'amanita';
    const isPorcini = style === 'porcini';
    const isChanterelle = style === 'chanterelle';
    const isInkcap = style === 'inkcap';

    const cupLift = weathering > 0.35 && weathering < 0.72 && style === 'umbrella' ? 0.16 : 0.0;
    const wiltDroop = Math.max(0, weathering - 0.55) * 0.58;

    let profile;
    if (isChanterelle) {
      // 漏斗喇叭波浪形：中心下凹，外缘高扬卷浪
      profile = [
        { r: 0.00, y: 0.18, t: 0.00 },
        { r: 0.68, y: 0.68, t: 0.62 },
        { r: 0.96, y: 0.96 - wiltDroop * 0.22, t: 0.88 },
        { r: 1.00, y: 0.84 - wiltDroop * 0.38, t: 1.00 },
      ];
    } else if (isPorcini) {
      // 厚实圆面包状牛肝菌伞盖
      profile = [
        { r: 0.00, y: 1.00, t: 0.00 },
        { r: 0.84, y: 0.66, t: 0.60 },
        { r: 1.02, y: 0.22 - wiltDroop * 0.14, t: 0.86 },
        { r: 0.92, y: -0.04 - wiltDroop * 0.22, t: 1.00 },
      ];
    } else if (isAmanita) {
      // 饱满圆拱毒蝇伞
      profile = [
        { r: 0.00, y: 1.00, t: 0.00 },
        { r: 0.78, y: 0.56, t: 0.60 },
        { r: 0.98, y: 0.16 - wiltDroop * 0.18, t: 0.86 },
        { r: 0.98, y: 0.02 - wiltDroop * 0.32, t: 1.00 },
      ];
    } else if (isInkcap) {
      // 高挑卵钟形鬼伞（边缘略向外翻并带墨色渐层）
      profile = [
        { r: 0.00, y: 1.00, t: 0.00 },
        { r: 0.64, y: 0.54, t: 0.55 },
        { r: 0.82, y: 0.14, t: 0.82 },
        { r: 1.02, y: -0.14 - wiltDroop * 0.24, t: 1.00 },
      ];
    } else if (isBell) {
      profile = [
        { r: 0.00, y: 1.00, t: 0.00 },
        { r: 0.62, y: 0.56, t: 0.55 },
        { r: 0.90, y: 0.14, t: 0.82 },
        { r: 1.00, y: -0.10 - wiltDroop * 0.28, t: 1.00 },
      ];
    } else {
      profile = [
        { r: 0.00, y: 1.00, t: 0.00 },
        { r: 0.72, y: 0.50, t: 0.62 },
        { r: 0.96, y: 0.12 + cupLift * 0.45 - wiltDroop * 0.25, t: 0.88 },
        { r: 1.00, y: 0.02 + cupLift - wiltDroop * 0.45, t: 1.00 },
      ];
    }

    const apexCol = cCrown.clone().multiplyScalar(isChanterelle ? 0.82 : 0.92);
    const apexIdx = pushV(toW(0, height * profile[0].y, 0), apexCol, isBell ? 0.32 : 0.16, 0.0);

    const ringRows = [];
    for (let ri = 1; ri < profile.length; ri++) {
      const pf = profile[ri];
      const row = [];
      for (let si = 0; si < segU; si++) {
        const ang = (si / segU) * TAU;
        const ruffleAmp = isChanterelle ? 0.16 : (isBell || isPorcini ? 0.035 : (0.065 + weathering * 0.065));
        const ruffle = Math.sin(ang * ruffleFreq + ruffleOff) * ruffleAmp * pf.t;
        let notchMul = 1.0;
        if (hasNotch && !isPorcini) {
          let da = Math.abs(Math.atan2(Math.sin(ang - notchAng), Math.cos(ang - notchAng)));
          if (da < 0.48) notchMul = 1.0 - (1.0 - da / 0.48) * 0.35 * pf.t;
        }
        const rr = radius * pf.r * (1.0 + ruffle) * notchMul;
        const waveY = Math.cos(ang * (ruffleFreq - 1) + ruffleOff) * height * (isChanterelle ? 0.24 : (isBell ? 0.05 : 0.10)) * pf.t;
        const ry = height * pf.y + waveY;
        const pW = toW(Math.cos(ang) * rr, ry, Math.sin(ang) * rr);
        tmpC.copy(cCrown).lerp(cRim, Math.pow(pf.t, isInkcap ? 1.85 : 1.15));
        const gw = (isBell ? 0.30 : 0.16) + (isBell ? 0.58 : 0.56) * Math.pow(pf.t, 1.5);
        row.push(pushV(pW, tmpC, gw, pf.t));
      }
      ringRows.push(row);
    }

    // 顶盖三角面（外向法线）
    const r0 = ringRows[0];
    for (let si = 0; si < segU; si++) {
      const sn = (si + 1) % segU;
      acc.idx.push(apexIdx, r0[sn], r0[si]);
    }
    for (let ri = 0; ri < ringRows.length - 1; ri++) {
      const cur = ringRows[ri], nxt = ringRows[ri + 1];
      for (let si = 0; si < segU; si++) {
        const sn = (si + 1) % segU;
        acc.idx.push(cur[si], cur[sn], nxt[si], cur[sn], nxt[sn], nxt[si]);
      }
    }

    // 毒蝇伞立体奶油白菌疣斑点（直接合批进 capAcc，零额外 Draw Call）
    if (isAmanita && radius >= 0.032) {
      const wartCol = new T.Color(0xf6efe0).lerp(new T.Color(0xb8a88c), weathering * 0.65);
      const wartCount = Math.min(11, Math.max(5, Math.round(radius * 115)));
      for (let wi = 0; wi < wartCount; wi++) {
        const ringT = wi < 3 ? (0.22 + rn() * 0.18) : (0.46 + rn() * 0.36);
        const wAng = (wi / wartCount) * TAU + (rn() - 0.5) * 0.45;
        const wr = radius * ringT * 0.94;
        const wy = height * (1.0 - Math.pow(ringT, 1.65) * 0.82) + 0.003;
        const ws = radius * (0.075 + rn() * 0.055);
        const cx = Math.cos(wAng) * wr, cz = Math.sin(wAng) * wr;
        const nOut = V(cx / Math.max(0.01, radius), 0.72, cz / Math.max(0.01, radius)).normalize();
        const tA = new T.Vector3().crossVectors(nOut, V(0, 0, 1));
        if (tA.lengthSq() < 1e-3) tA.set(1, 0, 0);
        tA.normalize();
        const tB = new T.Vector3().crossVectors(nOut, tA).normalize();
        const cPt = toW(cx + nOut.x * 0.002, wy + nOut.y * 0.002, cz + nOut.z * 0.002);
        const peak = pushV(toW(cx + nOut.x * (ws * 0.55), wy + nOut.y * (ws * 0.55), cz + nOut.z * (ws * 0.55)), wartCol, 0.0, ringT);
        const wRing = [];
        for (let k = 0; k < 5; k++) {
          const ka = (k / 5) * TAU;
          const ox = (tA.x * Math.cos(ka) + tB.x * Math.sin(ka)) * ws;
          const oy = (tA.y * Math.cos(ka) + tB.y * Math.sin(ka)) * ws;
          const oz = (tA.z * Math.cos(ka) + tB.z * Math.sin(ka)) * ws;
          wRing.push(pushV(toW(cx + ox, wy + oy, cz + oz), wartCol, 0.0, ringT));
        }
        for (let k = 0; k < 5; k++) {
          acc.idx.push(peak, wRing[(k + 1) % 5], wRing[k]);
        }
      }
    }

    // 伞盖底面菌褶膜（Hymenium）+ 放射状立体菌褶片（Gills）
    const collarR = radius * (isPorcini ? 0.30 : 0.18);
    const collarY = isChanterelle ? -height * 0.18 : (isBell || isInkcap ? height * 0.30 : height * 0.14);
    const rimRow = ringRows[ringRows.length - 1];
    const collarRow = [];
    for (let si = 0; si < segU; si++) {
      const ang = (si / segU) * TAU;
      const pC = toW(Math.cos(ang) * collarR, collarY, Math.sin(ang) * collarR);
      collarRow.push(pushV(pC, cGill, 0.96, 0.92));
    }
    for (let si = 0; si < segU; si++) {
      const sn = (si + 1) % segU;
      acc.idx.push(rimRow[si], rimRow[sn], collarRow[si], rimRow[sn], collarRow[sn], collarRow[si]);
    }

    if (!isPorcini) {
      const gillCount = 5;
      const gillDepth = Math.max(0.007, height * (isChanterelle ? 0.16 : 0.24));
      for (let gi = 0; gi < gillCount; gi++) {
        const ang = (gi / gillCount) * TAU;
        const cs = Math.cos(ang), sn = Math.sin(ang);
        const rIn = collarR * 1.05;
        const rOut = radius * 0.90;
        const yInTop = collarY + height * 0.06;
        const yOutTop = isChanterelle ? height * 0.72 : (isBell || isInkcap ? -height * 0.05 : height * (0.04 + cupLift * 0.65 - wiltDroop * 0.30));
        const p0 = toW(cs * rIn, yInTop, sn * rIn);
        const p1 = toW(cs * rOut, yOutTop, sn * rOut);
        const p2 = toW(cs * rOut, yOutTop - gillDepth * 0.55, sn * rOut);
        const p3 = toW(cs * rIn, yInTop - gillDepth, sn * rIn);
        const gBright = cGill.clone().multiplyScalar(1.06);
        const i0 = pushV(p0, cGill, 0.98, 0.95);
        const i1 = pushV(p1, gBright, 0.96, 0.95);
        const i2 = pushV(p2, gBright, 1.00, 1.00);
        const i3 = pushV(p3, gBright, 1.00, 1.00);
        acc.idx.push(i0, i1, i2, i0, i2, i3);
      }
    }
  }

  // 合批推送飘浮微光孢子广告牌（1 Draw Call）
  function _pushBioSpore(acc, ox, oy, oz, period, phase, riseH, size, col) {
    const base = acc.pos.length / 3;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      acc.pos.push(ox, oy, oz);
      acc.corner.push(corners[i][0], corners[i][1]);
      acc.param.push(period, phase, riseH, size);
      acc.col.push(col.r, col.g, col.b);
      acc.kind.push(0);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // 荧光菌菇/水草/睡莲共用的超柔宽衰减贴地柔光盘贴图（白底纯亮度，颜色交给材质 color）：
  // 中心 0.42 → 中段 0.18 → 边缘平滑归零，彻底消除硬边小亮圈。
  function _ensureBioGroundBounceTex() {
    if (typeof document === 'undefined') return null;
    if (window.__hkBioGroundBounceTex) return window.__hkBioGroundBounceTex;
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const c2 = cv.getContext('2d');
    if (!c2) return null;
    const g = c2.createRadialGradient(128, 128, 8, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.38, 'rgba(255,255,255,0.18)');
    g.addColorStop(0.74, 'rgba(255,255,255,0.05)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    c2.fillStyle = g;
    c2.fillRect(0, 0, 256, 256);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    window.__hkBioGroundBounceTex = tex;
    return tex;
  }

  function buildBioMushrooms(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 903;
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.38);
    const rawVar = opts.variant || 'cluster';
    const variant = rawVar === 'default' ? 'cluster' : rawVar;
    const mode = opts.mode === 'normal' ? 'normal' : 'bio'; // 'bio' 荧光态（洞穴/桥底·不覆雪） | 'normal' 普通野生菌（户外·支持积雪）
    const isBio = mode === 'bio';
    const allowSnow = isBio ? 0.0 : 1.0;
    const rn = HKP.makeRng(seed + 47);

    // 6 种真实普通野生菌物种定义（各自独立形态 + 色板 + 菌柄比例）
    const normalSpeciesList = [
      { id: 'amanita',     capStyle: 'amanita',     crown: 0xc43929, rim: 0xe06436, gill: 0xf4ecd8, stemTop: 0xf4efe2, stemBot: 0xc9beaa, hMul: 1.05, rMul: 0.96, stemMul: 0.95, capHMul: 0.62, collar: true },
      { id: 'porcini',     capStyle: 'porcini',     crown: 0x6f4324, rim: 0xa46f40, gill: 0xddd09c, stemTop: 0xe6dac0, stemBot: 0xa98d68, hMul: 0.78, rMul: 1.08, stemMul: 1.75, capHMul: 0.60, collar: false },
      { id: 'chanterelle', capStyle: 'chanterelle', crown: 0xd48522, rim: 0xf2be4b, gill: 0xe6a836, stemTop: 0xe8b243, stemBot: 0xb67b26, hMul: 0.88, rMul: 0.95, stemMul: 1.05, capHMul: 0.56, collar: false },
      { id: 'morel',       capStyle: 'morel',       crown: 0x5c432d, rim: 0x9c7b55, gill: 0x8a6d4b, stemTop: 0xeae0cb, stemBot: 0xbda98a, hMul: 0.85, rMul: 0.62, stemMul: 1.45, capHMul: 1.65, collar: false },
      { id: 'shiitake',    capStyle: 'umbrella',    crown: 0x76472a, rim: 0xb47d4a, gill: 0xe4d5b4, stemTop: 0xe2d5bc, stemBot: 0x866d51, hMul: 1.00, rMul: 1.04, stemMul: 1.00, capHMul: 0.50, collar: true },
      { id: 'inkcap',      capStyle: 'inkcap',      crown: 0xb8a07e, rim: 0x4b4a47, gill: 0x635d56, stemTop: 0xefe9db, stemBot: 0xa89b86, hMul: 1.24, rMul: 0.66, stemMul: 0.78, capHMul: 1.28, collar: false },
    ];
    const reqSp = opts.species && opts.species !== 'auto' ? opts.species : null;
    const activeSpecies = !isBio
      ? (normalSpeciesList.find(s => s.id === reqSp) || normalSpeciesList[Math.floor(rn() * normalSpeciesList.length)])
      : null;

    const root = HKP.createPropRoot(parent, opts, `菌菇群_${mode}_${variant}`, 'foliage_erosion/bioMushrooms');
    const mossG = group(root, 0, 0, 0, 'mushroom_mossBase');
    const stemsG = group(root, 0, 0, 0, 'mushroom_stems');
    const capsG = group(root, 0, 0, 0, 'mushroom_caps');
    const sporesG = group(root, 0, 0, 0, 'mushroom_spores');

    // 色板选择：荧光态 3 套青绿蓝微光 vs 普通野生菌（6 物种 / 壁缝灵芝云芝 3 套）
    const bioPalettes = [
      { crown: 0x3f8f82, rim: 0x7ef2dc, gill: 0xa4fff0, stemTop: 0xc2ece2, stemBot: 0x5c7566, spore: 0x7dfce4 },
      { crown: 0x3b8394, rim: 0x74e5f5, gill: 0x9ef4ff, stemTop: 0xc2e6f0, stemBot: 0x546e75, spore: 0x78ecff },
      { crown: 0x479474, rim: 0x8ef5c4, gill: 0xb4ffda, stemTop: 0xcbeee0, stemBot: 0x5e7863, spore: 0x8ef8c8 },
    ];
    const normalBracketPalettes = [
      { crown: 0x7e2e1d, rim: 0xd99b44, gill: 0xe6d6b4, stemTop: 0x6b3a24, stemBot: 0x4a2c1c, spore: 0xd8cca8 }, // 赤灵芝
      { crown: 0x5d4939, rim: 0xc8bca6, gill: 0xd8cfbe, stemTop: 0x695747, stemBot: 0x473a30, spore: 0xd8cca8 }, // 云芝灰褐
      { crown: 0x4e3528, rim: 0x7c5a44, gill: 0x6a5040, stemTop: 0x4a3428, stemBot: 0x35251c, spore: 0xd8cca8 }, // 野生木耳
    ];
    const pal = isBio
      ? bioPalettes[Math.floor(rn() * bioPalettes.length)]
      : (variant === 'shelfBracket'
        ? normalBracketPalettes[Math.floor(rn() * normalBracketPalettes.length)]
        : activeSpecies);

    const wiltCol = new T.Color(isBio ? 0x52574d : 0x4e4033);
    const stemWiltCol = new T.Color(0x4a4538);
    const cCrown = new T.Color(pal.crown).lerp(wiltCol, weathering * 0.65);
    const cRim = new T.Color(pal.rim).lerp(new T.Color(isBio ? 0x6d7c74 : 0x6b5845), weathering * 0.62);
    const cGill = new T.Color(pal.gill).lerp(new T.Color(isBio ? 0x6f8d84 : 0x786752), weathering * 0.58);
    const cStemTop = new T.Color(pal.stemTop).lerp(stemWiltCol, weathering * 0.58);
    const cStemBot = new T.Color(pal.stemBot).lerp(new T.Color(0x3a352a), weathering * 0.62);
    const cSpore = new T.Color(pal.spore || 0x7dfce4).lerp(new T.Color(0x88aaa0), weathering * 0.45);
    const cMycelium = new T.Color(isBio ? 0xbcded2 : 0xd6cdb8).lerp(new T.Color(0x757468), weathering * 0.68);

    const stemAcc = { pos: [], norm: [], col: [], sway: [], drop: [], idx: [] };
    const capAcc = { pos: [], col: [], sway: [], drop: [], idx: [] };
    const sporeAcc = { pos: [], corner: [], param: [], col: [], kind: [], idx: [] };

    const sporeAnchors = [];
    const placedCaps = [];
    const aliveGlobal = isBio ? Math.max(0.55, 1.0 - Math.max(0, weathering - 0.50) * 0.85) : 0.0;

    // 3D 防穿模碰撞检测：同时检查 伞盖-伞盖 椭球相交、菌柄-伞盖穿插、以及 根部间距
    const hasCollision3D = (baseP, tipP, capCenter, capR, capH, stemR) => {
      for (let i = 0; i < placedCaps.length; i++) {
        const o = placedCaps[i];
        // 1) 根部最小距离，防两根菌柄交叉插在一起
        const bDx = baseP.x - o.baseP.x, bDz = baseP.z - o.baseP.z;
        const bDist = Math.hypot(bDx, bDz);
        if (bDist < (stemR + o.stemR) * 1.55 && Math.abs(baseP.y - o.baseP.y) < 0.08) return true;

        // 2) 伞盖-伞盖 3D 椭球排斥（加 10% 安全余量，兼容波浪裙边）
        const cDx = capCenter.x - o.capCenter.x, cDz = capCenter.z - o.capCenter.z;
        const cDistXZ = Math.hypot(cDx, cDz);
        const cDistY = Math.abs(capCenter.y - o.capCenter.y);
        if (cDistXZ < (capR + o.capR) * 1.12 && cDistY < (capH + o.capH) * 0.92 + 0.022) return true;

        // 3) 新菌柄采样点是否穿过已有伞盖
        for (let k = 1; k <= 3; k++) {
          const t = k * 0.28;
          const sx = baseP.x + (tipP.x - baseP.x) * t;
          const sy = baseP.y + (tipP.y - baseP.y) * t;
          const sz = baseP.z + (tipP.z - baseP.z) * t;
          const dStemToOldCap = Math.hypot(sx - o.capCenter.x, sz - o.capCenter.z);
          if (dStemToOldCap < o.capR * 1.02 + stemR && sy > o.capCenter.y - o.capH * 0.55 && sy < o.capCenter.y + o.capH * 1.15) {
            return true;
          }
          // 反向：已有菌柄是否穿过新伞盖
          const osx = o.baseP.x + (o.tipP.x - o.baseP.x) * t;
          const osy = o.baseP.y + (o.tipP.y - o.baseP.y) * t;
          const osz = o.baseP.z + (o.tipP.z - o.baseP.z) * t;
          const dOldStemToCap = Math.hypot(osx - capCenter.x, osz - capCenter.z);
          if (dOldStemToCap < capR * 1.02 + o.stemR && osy > capCenter.y - capH * 0.55 && osy < capCenter.y + capH * 1.15) {
            return true;
          }
        }
      }
      return false;
    };

    const addMyceliumStrands = (ox, oy, oz, count, radiusSpan, onWall = false) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + (rn() - 0.5) * 0.6;
        const len = radiusSpan * (0.45 + rn() * 0.65);
        const pts = [];
        for (let k = 0; k <= 3; k++) {
          const t = k / 3;
          const jag = (rn() - 0.5) * 0.018 * t;
          if (onWall) {
            pts.push(V(ox + Math.cos(a) * len * t + jag, oy + Math.sin(a) * len * t, oz + 0.004 * (1 - t)));
          } else {
            pts.push(V(ox + Math.cos(a) * len * t + jag, Math.max(0.004, oy * (1 - t * 0.65)), oz + Math.sin(a) * len * t + jag));
          }
        }
        const c3 = new T.CatmullRomCurve3(pts);
        _pushBioTube(stemAcc, c3, 4, 3, u => 0.0036 * (1 - u * 0.72), () => 0, cMycelium, cStemBot, 0.0, 0, allowSnow);
      }
    };

    // 把腐殖土/苔斑/碎石直接折进共享菌柄 Mesh（Vertex Color + 零风摆），
    // 这样每簇菌菇只剩「菌柄/土床 + 菌盖 + 透明荧光层」3 个 Mesh，且菌盖/菌柄可跨实例静态合批。
    const _pushGeoToStem = (geo, colLow, colHigh, yLow, yHigh, allowSnow, ox = 0, oy = 0, oz = 0) => {
      const pos = geo && geo.attributes && geo.attributes.position;
      if (!pos) return;
      const nrm = geo.attributes.normal;
      const base = stemAcc.pos.length / 3;
      const cc = new T.Color();
      const invSpan = 1 / Math.max(1e-4, yHigh - yLow);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = clamp((y - yLow) * invSpan, 0, 1);
        cc.copy(colLow).lerp(colHigh, t);
        stemAcc.pos.push(pos.getX(i) + ox, y + oy, pos.getZ(i) + oz);
        if (nrm) stemAcc.norm.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
        else stemAcc.norm.push(0, 1, 0);
        stemAcc.col.push(cc.r, cc.g, cc.b);
        stemAcc.sway.push(0, 0, allowSnow);
        stemAcc.drop.push(0, 0, -1);
      }
      if (geo.index) {
        const idx = geo.index;
        for (let i = 0; i < idx.count; i++) stemAcc.idx.push(base + idx.getX(i));
      } else {
        for (let i = 0; i < pos.count; i++) stemAcc.idx.push(base + i);
      }
    };

    // 与该簇原 _addGroundSoilBase 保持完全相同的 rng 消耗顺序（主土丘→次土丘→苔斑→碎石），
    // 保证后续蘑菇布点随机序列不变。
    const addMushroomBase = (rx, ry, rz, baseOpts = {}) => {
      const allowSnow = isBio ? 0 : 1;
      const soilHex = new T.Color(weathering > 0.65 ? 0x8a7d68 : 0x766854);
      const soilLow = soilHex.clone().multiplyScalar(0.44);
      const soilHigh = soilHex.clone();
      const moundGeo = _buildOrganicMoundGeo(rx, ry, rz, rn, 2, 8);
      _pushGeoToStem(moundGeo, soilLow, soilHigh, 0, ry, allowSnow, 0, -0.004, 0);

      const subCount = Math.min(1, baseOpts.subMounds != null ? baseOpts.subMounds : 2);
      for (let i = 0; i < subCount; i++) {
        const a = (i / Math.max(1, subCount)) * TAU + rn() * 1.4;
        const dist = rx * (0.35 + rn() * 0.35);
        const srx = rx * (0.42 + rn() * 0.22);
        const sry = ry * (0.65 + rn() * 0.3);
        const srz = rz * (0.40 + rn() * 0.22);
        const sm = _buildOrganicMoundGeo(srx, sry, srz, rn, 2, 6);
        _pushGeoToStem(sm, soilLow, soilHigh, 0, sry, allowSnow, Math.cos(a) * dist, -0.004, Math.sin(a) * dist * (rz / Math.max(0.01, rx)));
      }

      const mossRatio = Math.max(0, 1 - weathering * 0.85);
      if (baseOpts.withMoss && mossRatio > 0.12) {
        const mossHigh = new T.Color(0x689a4c).lerp(new T.Color(0x92a054), weathering);
        const mossLow = mossHigh.clone().multiplyScalar(0.52);
        const patches = Math.min(1, Math.max(1, Math.round((1 + Math.floor(rn() * 2)) * mossRatio)));
        for (let i = 0; i < patches; i++) {
          const a = rn() * TAU;
          const d = rx * (0.18 + rn() * 0.45);
          const mrx = rx * (0.24 + rn() * 0.16) * mossRatio;
          const mry = 0.014 + rn() * 0.012;
          const mrz = rz * (0.22 + rn() * 0.16) * mossRatio;
          const mp = _buildOrganicMoundGeo(mrx, mry, mrz, rn, 1, 6);
          _pushGeoToStem(mp, mossLow, mossHigh, 0, mry, allowSnow, Math.cos(a) * d, ry * 0.32, Math.sin(a) * d * (rz / Math.max(0.01, rx)));
        }
      }

      const pebbles = Math.min(1, baseOpts.pebbles != null ? baseOpts.pebbles : 1);
      const pebbleCol = new T.Color(0x9a9486).lerp(new T.Color(0x6c685e), weathering * 0.45);
      for (let i = 0; i < pebbles; i++) {
        const a = rn() * TAU;
        const d = rx * (0.32 + rn() * 0.58);
        const pr = (baseOpts.pebbleScale || 0.024) * (0.65 + rn() * 0.9);
        const pg = new T.DodecahedronGeometry(pr, 0);
        const sx = 1.15 + rn() * 0.45;
        const sy = 0.48 + rn() * 0.32;
        const sz = 0.9 + rn() * 0.4;
        const rxr = rn() * 0.6;
        const ryr = rn() * TAU;
        const rzr = rn() * 0.6;
        pg.scale(sx, sy, sz);
        pg.rotateX(rxr); pg.rotateY(ryr); pg.rotateZ(rzr);
        _pushGeoToStem(pg, pebbleCol, pebbleCol, 0, 1, allowSnow, Math.cos(a) * d, pr * 0.36, Math.sin(a) * d * (rz / Math.max(0.01, rx)));
      }
    };

    const addStandingMushroom = (bx, by, bz, rawH, rawCapR, leanAng, leanDist, defaultStyle, hasCollar, allowShift = true) => {
      const style = (!isBio && activeSpecies && defaultStyle !== 'bell') ? activeSpecies.capStyle : defaultStyle;
      const spHMul = (!isBio && activeSpecies && defaultStyle !== 'bell') ? activeSpecies.hMul : 1.0;
      const spRMul = (!isBio && activeSpecies && defaultStyle !== 'bell') ? activeSpecies.rMul : 1.0;
      const spStemMul = (!isBio && activeSpecies && defaultStyle !== 'bell') ? activeSpecies.stemMul : 1.0;
      const spCapHMul = (!isBio && activeSpecies && defaultStyle !== 'bell') ? activeSpecies.capHMul : (style === 'bell' ? 0.95 : 0.52);
      const useCollar = (!isBio && activeSpecies) ? (hasCollar && activeSpecies.collar) : hasCollar;

      const deadRoll = weathering > 0.65 && rn() < (weathering - 0.60) * 1.4;
      const alive = deadRoll ? 0.04 : aliveGlobal * (0.82 + rn() * 0.22);
      const wiltBend = weathering * (deadRoll ? 1.45 : 0.68);
      const baseH = rawH * spHMul;
      const baseR = rawCapR * spRMul * (deadRoll ? 0.84 : 1.0);
      const stemRBase = baseR * (style === 'bell' ? 0.16 : 0.23) * spStemMul;
      const stemRTip = baseR * (style === 'bell' ? 0.095 : 0.145) * (style === 'porcini' ? 1.15 : spStemMul * 0.88);
      const capH = baseR * spCapHMul * (1.0 - weathering * 0.16);

      // 多候选位置/倾角/高度防穿模搜索（最多 14 次）
      let chosen = null;
      const maxTries = allowShift ? 14 : 1;
      for (let attempt = 0; attempt < maxTries; attempt++) {
        let tx = bx, tz = bz, tAng = leanAng, tH = baseH, tLean = leanDist;
        if (attempt > 0) {
          const spreadAng = leanAng + (attempt * 0.85) * (attempt % 2 === 0 ? 1 : -1);
          const pushR = 0.032 * Math.ceil(attempt / 2);
          tx = bx + Math.cos(spreadAng) * pushR;
          tz = bz + Math.sin(spreadAng) * pushR;
          tAng = Math.atan2(tz, tx) + (rn() - 0.5) * 0.4;
          tH = baseH * (0.82 + (attempt % 3) * 0.16);
          tLean = leanDist * (0.85 + (attempt % 2) * 0.45);
        }
        const dx = Math.cos(tAng), dz = Math.sin(tAng);
        const bendD = tLean * (1.0 + wiltBend * 0.72);
        const p0 = V(tx, by - 0.015, tz);
        const p1 = V(tx + dx * bendD * 0.35, by + tH * 0.38, tz + dz * bendD * 0.35);
        const p2 = V(tx + dx * bendD * 0.82, by + tH * (0.78 - wiltBend * 0.08), tz + dz * bendD * 0.82);
        const p3 = V(tx + dx * bendD, by + tH * (1.0 - wiltBend * 0.20), tz + dz * bendD);
        const tipTan = p3.clone().sub(p2).normalize();
        const capUp = tipTan.clone().lerp(V(dx * 0.34, deadRoll ? 0.66 : 0.94, dz * 0.34).normalize(), 0.56).normalize();
        const capOffset = (style === 'bell' || style === 'inkcap') ? -capH * 0.34 : (style === 'morel' ? -capH * 0.12 : -capH * 0.20);
        const capCenter = p3.clone().addScaledVector(capUp, capOffset);

        if (!hasCollision3D(p0, p3, capCenter, baseR, capH, stemRBase)) {
          chosen = { p0, p1, p2, p3, dx, dz, capUp, capCenter };
          break;
        }
      }
      if (!chosen) return false;

      const { p0, p1, p2, p3, dx, dz, capUp, capCenter } = chosen;
      placedCaps.push({ baseP: p0, tipP: p3, capCenter, capR: baseR, capH, stemR: stemRBase });

      const c3 = new T.CatmullRomCurve3([p0, p1, p2, p3]);
      const swayTip = (style === 'bell' || style === 'inkcap') ? 0.54 : (style === 'porcini' ? 0.12 : 0.28);
      const phase = rn() * TAU;

      _pushBioTube(
        stemAcc, c3, 3, 3,
        u => {
          const bulb = u < 0.18 ? 1.0 + (1.0 - u / 0.18) * (style === 'amanita' ? 0.68 : 0.42) : 1.0;
          const barrel = style === 'porcini' ? (1.0 + Math.sin(u * Math.PI) * 0.42) : 1.0;
          const collar = (useCollar && u > 0.68 && u < 0.78) ? 1.48 : 1.0;
          return (stemRBase * (1 - u) + stemRTip * u) * bulb * barrel * collar;
        },
        u => u * u * swayTip,
        cStemBot, cStemTop, isBio ? alive * 0.55 : 0.0, phase, allowSnow
      );

      const varCrown = cCrown.clone().offsetHSL((rn() - 0.5) * 0.025, 0, (rn() - 0.5) * 0.05);
      const varRim = cRim.clone().offsetHSL((rn() - 0.5) * 0.02, 0, (rn() - 0.5) * 0.04);
      if (deadRoll) {
        varCrown.lerp(wiltCol, 0.75);
        varRim.lerp(wiltCol, 0.75);
      }

      _pushBioMushroomCap(capAcc, {
        center: capCenter,
        upDir: capUp,
        fwdDir: V(dx, 0, dz),
        radius: baseR,
        height: capH,
        style,
        weathering: deadRoll ? Math.min(1, weathering + 0.2) : weathering,
        rn,
        swayW: swayTip,
        waveCoord: _calcWaveCoord(p3),
        phase,
        cCrown: varCrown,
        cRim: varRim,
        cGill: deadRoll ? wiltCol.clone() : cGill,
        aliveFactor: isBio ? alive : 0.0,
        allowSnow,
      });

      if (!deadRoll && baseR >= 0.032) {
        sporeAnchors.push({ pos: capCenter.clone(), r: baseR * 0.85, alive });
      }
      return true;
    };

    if (variant === 'shelfBracket') {
      // ==================== 2) 壁缝层叠多孔菌（带层叠防穿模排斥） ====================
      const mossPadCol = new T.Color(0x456b3b).lerp(new T.Color(0x635c44), weathering * 0.72);
      const padAllowSnow = isBio ? 0 : 1;
      for (let i = 0; i < 3; i++) {
        const mx = (rn() - 0.5) * 0.34;
        const my = 0.20 + i * 0.13 + (rn() - 0.5) * 0.05;
        const gPad = _buildOrganicMoundGeo(0.11 + rn() * 0.07, 0.022 + rn() * 0.012, 0.08 + rn() * 0.05, rn, 2, 6);
        gPad.rotateX(Math.PI * 0.5);
        _pushGeoToStem(gPad, mossPadCol, mossPadCol, 0, 1, padAllowSnow, mx, my, 0.002);
      }
      addMyceliumStrands(0, 0.38, 0.002, 4, 0.24, true);

      const placedShelves = [];
      const tierCount = 6 + Math.floor(rn() * 3);
      for (let i = 0; i < tierCount; i++) {
        const t = i / Math.max(1, tierCount - 1);
        const sizeMul = 1.0 - Math.abs(t - 0.42) * 0.65;
        const capR = (0.055 + rn() * 0.070) * sizeMul;
        let sx = 0, sy = 0, ok = false;
        for (let k = 0; k < 12; k++) {
          sx = (rn() - 0.5) * 0.46;
          sy = 0.15 + t * 0.54 + (rn() - 0.5) * 0.07;
          const hit = placedShelves.some(p => Math.abs(sx - p.x) < (capR + p.r) * 0.94 && Math.abs(sy - p.y) < (capR + p.r) * 0.42 + 0.018);
          if (!hit) { ok = true; break; }
        }
        if (!ok) continue;
        placedShelves.push({ x: sx, y: sy, r: capR });

        const sz = 0.002;
        const deadRoll = weathering > 0.70 && rn() < (weathering - 0.65) * 1.4;
        const alive = deadRoll ? 0.05 : aliveGlobal * (0.85 + rn() * 0.20);
        const phase = rn() * TAU;

        const rootCurve = new T.CatmullRomCurve3([
          V(sx, sy, sz - 0.018),
          V(sx, sy + 0.004, sz + 0.016),
          V(sx, sy + 0.008, sz + 0.036),
        ]);
        _pushBioTube(stemAcc, rootCurve, 3, 3, u => capR * 0.24 * (1 - u * 0.25), () => 0.04, cStemBot, cStemTop, isBio ? alive * 0.35 : 0.0, phase, allowSnow);

        const yaw = (rn() - 0.5) * 0.48;
        const fwd = V(Math.sin(yaw), (rn() - 0.5) * 0.12 - weathering * 0.15, Math.cos(yaw)).normalize();
        const up = V((rn() - 0.5) * 0.16, 1.0, 0.08).normalize();
        const varCrown = cCrown.clone().offsetHSL((rn() - 0.5) * 0.03, 0, (rn() - 0.5) * 0.05);
        const varRim = cRim.clone().offsetHSL((rn() - 0.5) * 0.02, 0, (rn() - 0.5) * 0.04);
        if (deadRoll) { varCrown.lerp(wiltCol, 0.75); varRim.lerp(wiltCol, 0.75); }

        const center = V(sx, sy + 0.008, sz + 0.014);
        _pushBioMushroomCap(capAcc, {
          center,
          upDir: up,
          fwdDir: fwd,
          radius: capR * (deadRoll ? 0.85 : 1.0),
          height: capR * 0.32,
          style: 'bracket',
          weathering: deadRoll ? Math.min(1, weathering + 0.2) : weathering,
          rn,
          swayW: 0.05,
          waveCoord: _calcWaveCoord(center),
          phase,
          cCrown: varCrown,
          cRim: varRim,
          cGill: deadRoll ? wiltCol.clone() : cGill,
          aliveFactor: isBio ? alive : 0.0,
          allowSnow,
        });

        if (!deadRoll && capR >= 0.06) {
          sporeAnchors.push({ pos: V(sx, sy, sz + capR * 0.65), r: capR * 0.6, alive });
        }
      }

    } else if (variant === 'bellLantern') {
      // ==================== 3) 吊钟小菇群（纤细弧柄 + 钟形/鬼伞小菇，防穿模散射） ====================
      addMushroomBase(0.28, 0.036, 0.26, { subMounds: 2, pebbles: 4, pebbleScale: 0.022, withMoss: true });
      addMyceliumStrands(0, 0.032, 0, 3, 0.18, false);

      const count = 8 + Math.floor(rn() * 3);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + (rn() - 0.5) * 0.35;
        const ring = i < 3 ? (0.03 + i * 0.025) : (0.08 + rn() * 0.12);
        const bx = Math.cos(a) * ring;
        const bz = Math.sin(a) * ring;
        const h = (i < 3 ? 0.21 : 0.10) + rn() * 0.12;
        const capR = (i < 3 ? 0.036 : 0.022) + rn() * 0.015;
        const leanDist = 0.045 + rn() * 0.070;
        addStandingMushroom(bx, 0.026, bz, h, capR, a, leanDist, isBio ? 'bell' : 'inkcap', false, true);
      }

    } else if (variant === 'sporeLog') {
      // ==================== 4) 朽木菌床生态组（半埋腐木 + 混生菌菇） ====================
      addMushroomBase(0.42, 0.038, 0.30, { subMounds: 3, pebbles: 5, pebbleScale: 0.024, withMoss: true });

      const logCol = new T.Color(0x524030).lerp(new T.Color(0x3f3932), weathering * 0.65);
      const logCurve = new T.CatmullRomCurve3([
        V(-0.34, 0.055, 0.04),
        V(-0.10, 0.078, -0.02),
        V(0.14, 0.072, -0.03),
        V(0.35, 0.046, 0.03),
      ]);
      const logAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      _pushTaperedTube(
        logAcc, logCurve, 8, 6,
        u => (0.088 - u * 0.016) * (0.94 + Math.sin(u * 24.0 + seed) * 0.06),
        () => 0, 2.5, true
      );
      {
        const lGeo = new T.BufferGeometry();
        lGeo.setAttribute('position', new T.Float32BufferAttribute(logAcc.pos, 3));
        lGeo.setAttribute('normal', new T.Float32BufferAttribute(logAcc.norm, 3));
        lGeo.setAttribute('uv', new T.Float32BufferAttribute(logAcc.uv, 2));
        lGeo.setIndex(logAcc.idx);
        _pushGeoToStem(lGeo, logCol.clone().multiplyScalar(0.58), logCol, -0.02, 0.16, allowSnow);
      }

      const mossPatchCol = new T.Color(0x4a743d).lerp(new T.Color(0x6b6043), weathering * 0.72);
      const mossPatchLow = mossPatchCol.clone().multiplyScalar(0.55);
      for (let i = 0; i < 3; i++) {
        const u = 0.16 + i * 0.28 + (rn() - 0.5) * 0.08;
        const lp = logCurve.getPoint(u);
        const mrx = 0.085 + rn() * 0.04;
        const mry = 0.018;
        const mrz = 0.065 + rn() * 0.03;
        const mp = _buildOrganicMoundGeo(mrx, mry, mrz, rn, 2, 6);
        const mzOff = (rn() - 0.5) * 0.02;
        _pushGeoToStem(mp, mossPatchLow, mossPatchCol, 0, mry, allowSnow, lp.x, lp.y + 0.064, lp.z + mzOff);
      }
      addMyceliumStrands(-0.14, 0.022, 0.03, 2, 0.14, false);
      addMyceliumStrands(0.14, 0.022, -0.02, 2, 0.14, false);

      // 先放 2 株高挑主菇，再沿朽木错落放子菇（全部走 3D 防穿模）
      const logMushCount = 7 + Math.floor(rn() * 3);
      const uSlots = [0.34, 0.64, 0.14, 0.24, 0.46, 0.55, 0.75, 0.84, 0.20, 0.42, 0.60, 0.78, 0.90];
      for (let i = 0; i < logMushCount; i++) {
        const u = Math.max(0.10, Math.min(0.90, (uSlots[i % uSlots.length] || rn()) + (rn() - 0.5) * 0.05));
        const lp = logCurve.getPoint(u);
        const isHero = i < 2;
        const sideAng = isHero ? ((rn() - 0.5) * 0.45) : ((i % 2 === 0 ? 1 : -1) * (0.45 + rn() * 0.65));
        const bx = lp.x + (rn() - 0.5) * 0.02;
        const by = lp.y + Math.cos(sideAng) * 0.064;
        const bz = lp.z + Math.sin(sideAng) * 0.066;
        const isBell = !isHero && isBio && rn() < 0.35;
        const h = (isHero ? 0.19 : 0.075) + rn() * (isHero ? 0.06 : 0.085);
        const capR = (isHero ? 0.078 : 0.028) + rn() * (isHero ? 0.024 : 0.028);
        const leanA = Math.atan2(bz - lp.z, (rn() - 0.5) * 0.4);
        addStandingMushroom(bx, by, bz, h, capR, leanA, 0.025 + rn() * 0.048, isBell ? 'bell' : 'umbrella', isHero, true);
      }

    } else {
      // ==================== 1) cluster（默认）：潮湿地衣菌菇主丛（先主菇后子菇 + 3D 防穿模） ====================
      addMushroomBase(0.32, 0.042, 0.30, { subMounds: 3, pebbles: 5, pebbleScale: 0.024, withMoss: true });
      addMyceliumStrands(0, 0.038, 0, 4, 0.22, false);

      const count = 6 + Math.floor(rn() * 3);
      for (let i = 0; i < count; i++) {
        const isHero = i < 2;
        const a = isHero ? (i * Math.PI + rn() * 0.7) : (((i - 2) / Math.max(1, count - 2)) * TAU + (rn() - 0.5) * 0.42);
        const dist = isHero ? (i === 0 ? 0.015 : 0.095) : (0.105 + rn() * 0.125);
        const bx = Math.cos(a) * dist;
        const bz = Math.sin(a) * dist;
        const h = (isHero ? (i === 0 ? 0.24 : 0.18) : 0.065) + rn() * (isHero ? 0.05 : 0.085);
        const capR = (isHero ? (i === 0 ? 0.098 : 0.072) : 0.028) + rn() * (isHero ? 0.018 : 0.026);
        const leanDist = (isHero ? 0.032 : 0.035) + rn() * 0.040;
        addStandingMushroom(bx, 0.032, bz, h, capR, a, leanDist, 'umbrella', isHero, true);
      }
    }

    // 统一生成飘浮微光孢子（仅荧光态）
    const sporeDensity = variant === 'sporeLog' ? 1.55 : (variant === 'bellLantern' ? 1.15 : 1.0);
    const activeFactor = Math.max(0.08, 1.0 - Math.max(0, weathering - 0.35) * 1.45);
    const totalSpores = Math.max(4, Math.round(22 * sporeDensity * activeFactor));
    if (isBio && sporeAnchors.length > 0 && totalSpores > 0) {
      for (let i = 0; i < totalSpores; i++) {
        const anc = sporeAnchors[i % sporeAnchors.length];
        const a = rn() * TAU;
        const rr = anc.r * (0.25 + rn() * 0.85);
        const ox = anc.pos.x + Math.cos(a) * rr;
        const oy = anc.pos.y - 0.01 + rn() * 0.04;
        const oz = anc.pos.z + Math.sin(a) * rr;
        const period = 5.5 + rn() * 5.5;
        const phase = rn();
        const riseH = (0.24 + rn() * 0.36) * (variant === 'sporeLog' ? 1.15 : 1.0);
        const size = 0.0085 + rn() * 0.0095;
        const spCol = cSpore.clone().offsetHSL((rn() - 0.5) * 0.03, 0, (rn() - 0.5) * 0.08);
        _pushBioSpore(sporeAcc, ox, oy, oz, period, phase, riseH, size, spCol);
      }
    }

    // 3-in-1 透明荧光层：孢子 + 体积柔光晕 + 贴地柔光盘共用同一 ShaderMaterial/Draw Call，
    // 由 aGlowKind 分支驱动（0 孢子 / 1 光晕 / 2 地面反光），不再为每簇额外出 2 个透明 Mesh/Sprite。
    if (isBio) {
      const haloSc = (variant === 'sporeLog' ? 1.18 : 1.02) * Math.max(0.90, Number(opts.scale) || 1.0);
      const haloH = haloSc * 0.54;
      const haloPhase = (seed * 1.37) % TAU;
      const haloCol = cSpore.clone().lerp(new T.Color(0x66ffe8), 0.55);
      {
        const hx = 0, hy = Math.max(0.26, haloH * 0.5 + 0.02), hz = variant === 'shelfBracket' ? 0.14 : 0;
        const base = sporeAcc.pos.length / 3;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let i = 0; i < 4; i++) {
          sporeAcc.pos.push(hx, hy, hz);
          sporeAcc.corner.push(corners[i][0], corners[i][1]);
          sporeAcc.param.push(aliveGlobal, haloPhase, haloSc * 0.5, haloH * 0.5);
          sporeAcc.col.push(haloCol.r, haloCol.g, haloCol.b);
          sporeAcc.kind.push(1);
        }
        sporeAcc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      {
        const bounceR = (variant === 'sporeLog' ? 2.75 : 2.35) * Math.max(0.90, Number(opts.scale) || 1.0);
        const bounceCol = cSpore.clone().lerp(new T.Color(0x48ffe8), 0.60);
        const segs = 24;
        const base = sporeAcc.pos.length / 3;
        sporeAcc.pos.push(0, 0.022, 0);
        sporeAcc.corner.push(0, 0);
        sporeAcc.param.push(aliveGlobal, haloPhase, 0, 0);
        sporeAcc.col.push(bounceCol.r, bounceCol.g, bounceCol.b);
        sporeAcc.kind.push(2);
        for (let s = 0; s < segs; s++) {
          const a = (s / segs) * TAU;
          const cx = Math.cos(a), sz = Math.sin(a);
          sporeAcc.pos.push(cx * bounceR, 0.022, sz * bounceR);
          sporeAcc.corner.push(cx, sz);
          sporeAcc.param.push(aliveGlobal, haloPhase, 0, 0);
          sporeAcc.col.push(bounceCol.r, bounceCol.g, bounceCol.b);
          sporeAcc.kind.push(2);
        }
        for (let s = 0; s < segs; s++) sporeAcc.idx.push(base, base + 1 + s, base + 1 + ((s + 1) % segs));
      }
    }

    // 构建合批 Mesh（1 Draw Call 菌柄 + 1 Draw Call 菌盖与菌褶 + 0~1 Draw Call 透明荧光层）
    if (stemAcc.idx.length > 0) {
      const stemGeo = new T.BufferGeometry();
      stemGeo.setAttribute('position', new T.Float32BufferAttribute(stemAcc.pos, 3));
      stemGeo.setAttribute('normal', new T.Float32BufferAttribute(stemAcc.norm, 3));
      stemGeo.setAttribute('color', new T.Float32BufferAttribute(stemAcc.col, 3));
      stemGeo.setAttribute('aSway', new T.Float32BufferAttribute(stemAcc.sway, 3));
      stemGeo.setAttribute('aDrop', new T.Float32BufferAttribute(stemAcc.drop, 3));
      stemGeo.setIndex(stemAcc.idx);
      // 与菌盖共用同一套材质（aDrop.z<0 区分菌柄），跨实例时可与菌盖一起合批为 1 个 DC。
      const stemMesh = new T.Mesh(stemGeo, _getBioCapMat());
      // 微缩发光菌菇不投射太阳硬阴影（仅保留自发光与地面柔光，省去数万阴影三角）
      stemMesh.castShadow = false;
      stemMesh.receiveShadow = true;
      stemsG.add(stemMesh);
    }

    if (capAcc.idx.length > 0) {
      const capGeo = new T.BufferGeometry();
      capGeo.setAttribute('position', new T.Float32BufferAttribute(capAcc.pos, 3));
      capGeo.setAttribute('color', new T.Float32BufferAttribute(capAcc.col, 3));
      capGeo.setAttribute('aSway', new T.Float32BufferAttribute(capAcc.sway, 3));
      capGeo.setAttribute('aDrop', new T.Float32BufferAttribute(capAcc.drop, 3));
      capGeo.setIndex(capAcc.idx);
      capGeo.computeVertexNormals();
      const capMesh = new T.Mesh(capGeo, _getBioCapMat());
      capMesh.castShadow = false;
      capMesh.receiveShadow = true;
      capsG.add(capMesh);
    }

    let glowMesh = null;
    if (sporeAcc.idx.length > 0) {
      const sporeGeo = new T.BufferGeometry();
      sporeGeo.setAttribute('position', new T.Float32BufferAttribute(sporeAcc.pos, 3));
      sporeGeo.setAttribute('aCorner', new T.Float32BufferAttribute(sporeAcc.corner, 2));
      sporeGeo.setAttribute('aSporeParam', new T.Float32BufferAttribute(sporeAcc.param, 4));
      sporeGeo.setAttribute('aSporeColor', new T.Float32BufferAttribute(sporeAcc.col, 3));
      sporeGeo.setAttribute('aGlowKind', new T.Float32BufferAttribute(sporeAcc.kind, 1));
      sporeGeo.setIndex(sporeAcc.idx);
      const sporeMat = _getBioSporeMat();
      const sporeMesh = new T.Mesh(sporeGeo, sporeMat);
      sporeMesh.frustumCulled = false;
      sporeMesh.renderOrder = 6;
      sporeMesh.userData.noCollider = true;
      sporeMesh.userData.ignoreBounds = true;
      sporesG.add(sporeMesh);
      sporesG.userData.__bounceMat = sporeMat;
      glowMesh = sporeMesh;
    }

    // 显式触发碰撞（v3.2 植被类规范）：粗粒度 trigger 触发体仅包络实体菌菇，
    // 临时隐藏合并后的透明荧光层，避免 2.35m 贴地反光盘把触发体撑成巨型 OBB。
    if (glowMesh) glowMesh.visible = false;
    const mTrig = HKP.colliderFromNode(root, { id: 'mushroom_trigger', kind: 'trigger', pad: 0.04 });
    if (glowMesh) glowMesh.visible = true;
    if (mTrig) delete mTrig.node;
    root.userData.colliders = mTrig ? [mTrig] : [HKP.colliderCylinder('mushroom_trigger', [0, 0, 0], [0, 0.24, 0], 0.28, { kind: 'trigger' })];

    // 资产库原生绑定真实 3D 荧光实光（架构强制：所有 bio 菌菇必带实光，禁止 noLocalLight 旁路；不需要发光请使用 mode:'normal'）
    if (isBio) {
      const sc = Number(opts.scale) || 1.0;
      const mLightOpts = {
        pos: [0, 0.38, 0],
        seed,
        intensityScale: Math.min(1.25, Math.max(0.90, sc)),
        distance: opts.distance != null ? opts.distance : 5.0,
        maxIntensity: opts.maxIntensity,
        decay: opts.decay != null ? opts.decay : 1.35,
        priority: opts.priority != null ? opts.priority : 2,
        inwardDir: opts.inwardDir || null,
        spotAngle: opts.spotAngle,
        spotPenumbra: opts.spotPenumbra,
        wallSafeBounds: opts.wallSafeBounds || null,
        wallMargin: opts.wallMargin,
        name: `bioMushroomGlow_${seed}`,
      };
      if (typeof window !== 'undefined' && window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
        window.HKLightingFX.registerEmitter(root, 'bio_mushroom', mLightOpts);
      } else if (typeof HKP.attachTypedLocalLight === 'function') {
        HKP.attachTypedLocalLight(root, 'bio_mushroom', mLightOpts);
      }
    }

    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [stemsG, capsG, sporesG];
    return HKP.finalizeProp(
      root,
      { mossBase: mossG, stems: stemsG, caps: capsG, spores: sporesG },
      'foliage_erosion/bioMushrooms',
      seed,
      weathering
    );
  }

  // 4) 建筑破败表皮件（破砖裂口 / 断口外露钢筋）

  // =========================================================================
  const _wMat = (name, hex, w, o = {}) => HKP.makeWeatheredMat(hex, { seed: o.seed ?? 101, weathering: w, style: o.style || 'concrete', side: o.side });
  // v7.0 主场景同源「双层融合蓬松树冠」统一植被管线
  //   Layer A: 噪点精雕手绘斑驳叶纹蓬松云团（高耸立体非扁平，接入统一风场+积雪）
  //   Layer B: 环绕云团表面与枝梢直锚的 2x2 多叶型 3D 柔弧可脱落再生散叶（零悬空、打碎剪影）
  //   骨架：4级加密分形木质骨架（苍松 10 层错落主枝、古银杏高耸多级主枝）+ 有机腐殖土丘根基
  // =========================================================================
  const _heroTexCache = new Map();
  let _ginkgoCoreMat = null, _pineCoreMat = null, _sakuraCoreMat = null, _mapleCoreMat = null, _bushCoreMat = null;
  let _ginkgo3DLeafMat = null, _ginkgo3DLeafDepthMat = null;
  let _pine3DLeafMat = null, _pine3DLeafDepthMat = null;
  let _sakura3DLeafMat = null, _sakura3DLeafDepthMat = null;
  let _maple3DLeafMat = null, _maple3DLeafDepthMat = null;
  let _bush3DLeafMat = null, _bush3DLeafDepthMat = null;

  function getHeroBarkTex(species) {
    const key = 'bark_v8_' + species;
    if (_heroTexCache.has(key)) return _heroTexCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    let s = species === 'ginkgo' ? 113 : species === 'pine' ? 277 : species === 'deadTree' ? 419 : 613;
    const rn = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    if (species === 'ginkgo') {
      ctx.fillStyle = '#6a5948';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 95; i++) {
        const x = rn() * 512, w = 3 + rn() * 10;
        ctx.fillStyle = rn() > 0.45 ? 'rgba(38,30,22,0.52)' : 'rgba(130,114,96,0.36)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= 512; y += 64) ctx.lineTo(x + (rn() - 0.5) * 14, y);
        ctx.lineTo(x + w, 512);
        ctx.lineTo(x + w, 0);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 150; i++) {
        ctx.fillStyle = rn() > 0.5 ? 'rgba(148,136,120,0.22)' : 'rgba(32,25,18,0.28)';
        ctx.fillRect(rn() * 512, rn() * 512, 6 + rn() * 16, 2 + rn() * 3);
      }
    } else if (species === 'pine') {
      ctx.fillStyle = '#5c3c2c';
      ctx.fillRect(0, 0, 512, 512);
      for (let row = 0; row < 14; row++) {
        for (let col = 0; col < 10; col++) {
          const cx = (col + (row % 2) * 0.5) * 52 + (rn() - 0.5) * 12;
          const cy = row * 38 + (rn() - 0.5) * 8;
          const rx = 18 + rn() * 12, ry = 14 + rn() * 10;
          ctx.fillStyle = rn() > 0.4 ? '#7c5540' : '#654434';
          ctx.strokeStyle = '#342117';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + (rn() - 0.5) * 0.25;
            const px = cx + Math.cos(a) * rx * (0.85 + rn() * 0.25);
            const py = cy + Math.sin(a) * ry * (0.85 + rn() * 0.25);
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(168,122,94,0.28)';
          ctx.fillRect(cx - rx * 0.4, cy - ry * 0.45, rx * 0.8, 4);
        }
      }
    } else if (species === 'deadTree') {
      ctx.fillStyle = '#9e9485';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 14; i++) {
        const bx = rn() * 512;
        const bw = 22 + rn() * 42;
        const by0 = rn() * 340;
        const bh = 110 + rn() * 220;
        ctx.fillStyle = rn() > 0.45 ? 'rgba(64,53,43,0.72)' : 'rgba(78,66,54,0.58)';
        ctx.beginPath();
        ctx.moveTo(bx, by0);
        for (let step = 1; step <= 6; step++) ctx.lineTo(bx + bw * (0.65 + rn() * 0.55), by0 + (bh * step) / 6);
        for (let step = 6; step >= 0; step--) ctx.lineTo(bx - (rn() * 14), by0 + (bh * step) / 6);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 145; i++) {
        const x = rn() * 512;
        ctx.strokeStyle = rn() > 0.35 ? 'rgba(46,40,34,0.54)' : 'rgba(222,214,200,0.42)';
        ctx.lineWidth = 1.4 + rn() * 4.2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 28, 170, x - 22, 340, x + 16, 512);
        ctx.stroke();
      }
    } else if (species === 'sakura') {
      ctx.fillStyle = '#4e3b38';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 65; i++) {
        const x = rn() * 512;
        ctx.fillStyle = rn() > 0.5 ? 'rgba(30,22,22,0.34)' : 'rgba(98,78,74,0.26)';
        ctx.fillRect(x, 0, 4 + rn() * 14, 512);
      }
      // 樱花树干标志性横向皮孔（lenticels）
      for (let i = 0; i < 160; i++) {
        const x = rn() * 512, y = rn() * 512, w = 18 + rn() * 44, h = 2.5 + rn() * 4.5;
        ctx.fillStyle = rn() > 0.35 ? 'rgba(148,118,106,0.58)' : 'rgba(32,22,20,0.62)';
        ctx.fillRect(x, y, w, h);
      }
    } else if (species === 'maple') {
      ctx.fillStyle = '#6c645a';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 80; i++) {
        const x = rn() * 512;
        ctx.fillStyle = rn() > 0.45 ? 'rgba(146,138,128,0.28)' : 'rgba(54,48,42,0.34)';
        ctx.fillRect(x, 0, 3 + rn() * 11, 512);
      }
      for (let i = 0; i < 110; i++) {
        ctx.fillStyle = rn() > 0.5 ? 'rgba(165,160,148,0.22)' : 'rgba(62,56,48,0.26)';
        ctx.fillRect(rn() * 512, rn() * 512, 10 + rn() * 24, 2 + rn() * 3);
      }
    } else {
      ctx.fillStyle = '#9b8d7a';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 140; i++) {
        const x = rn() * 512;
        ctx.strokeStyle = rn() > 0.4 ? 'rgba(58,49,39,0.46)' : 'rgba(212,200,182,0.36)';
        ctx.lineWidth = 1 + rn() * 3.8;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= 512; y += 64) ctx.lineTo(x + Math.sin(y * 0.02 + i) * 10, y);
        ctx.stroke();
      }
      for (let k = 0; k < 5; k++) {
        const kx = 60 + rn() * 392, ky = 60 + rn() * 392;
        for (let r = 24; r >= 6; r -= 5) {
          ctx.strokeStyle = r < 12 ? 'rgba(42,34,26,0.65)' : 'rgba(72,60,48,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(kx, ky, r * 0.65, r * 1.4, 0.1, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    const tex = new T.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    _heroTexCache.set(key, tex);
    return tex;
  }

  function getHeroFoliageTex(kind) {
    const key = 'fol_v8_' + kind;
    if (_heroTexCache.has(key)) return _heroTexCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    let s = 1237;
    const rn = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 95; i++) {
      const a = rn() * Math.PI * 2;
      const d = Math.pow(rn(), 0.72) * 165;
      const rx = 18 + rn() * 36, ry = 14 + rn() * 30;
      const sh = 0.72 + rn() * 0.38;
      ctx.fillStyle = rn() > 0.35
        ? `rgba(${Math.round(72 * sh)},${Math.round(122 * sh)},${Math.round(52 * sh)},0.88)`
        : `rgba(${Math.round(108 * sh)},${Math.round(148 * sh)},${Math.round(62 * sh)},0.82)`;
      ctx.beginPath();
      ctx.ellipse(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, rx, ry, rn() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 180; i++) {
      const a = rn() * Math.PI * 2, d = Math.pow(rn(), 0.68) * 178;
      ctx.fillStyle = rn() > 0.5 ? 'rgba(155,192,88,0.72)' : 'rgba(42,74,34,0.65)';
      ctx.beginPath();
      ctx.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 3 + rn() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    _heroTexCache.set(key, tex);
    return tex;
  }

  // =========================================================================
  // v8.0 主场景巨树同源「世界空间手绘斑驳树冠 + 纯3D精细可脱落叶片」着色器
  //   完整移植主场景 paint==='canopy' / paint==='leaf' 的 3D paintNoise 点彩与
  //   边缘透光（rim translucency），叠加统一风场行波 + 落叶再生 + 积雪！
  // =========================================================================
  function _injectMainSceneCanopyPaint(mat, mode, rimRGB, isHingedLeaf, enableDrop) {
    _injectVineWindShader(mat, true, isHingedLeaf, enableDrop, false);
    const prevCompile = mat.onBeforeCompile;
    const tag = `hk_canopy_v8_${mode}_${isHingedLeaf ? 1 : 0}_${enableDrop ? 1 : 0}`;
    const rimVec = new T.Vector3(rimRGB[0], rimRGB[1], rimRGB[2]);
    mat.onBeforeCompile = (shader) => {
      if (prevCompile) prevCompile(shader);
      shader.uniforms.uCanopyRimRGB = { value: rimVec };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCanopySite;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCanopySite = (modelMatrix * vec4(transformed, 1.0)).xyz;');

      const noiseLib = `
varying vec3 vCanopySite;
uniform vec3 uCanopyRimRGB;
float hkCanopyHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.15, 0.47, 0.73));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float hkCanopyNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hkCanopyHash(i), hkCanopyHash(i + vec3(1,0,0)), f.x),
                 mix(hkCanopyHash(i + vec3(0,1,0)), hkCanopyHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hkCanopyHash(i + vec3(0,0,1)), hkCanopyHash(i + vec3(1,0,1)), f.x),
                 mix(hkCanopyHash(i + vec3(0,1,1)), hkCanopyHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
      const canopyStipple = mode === 'canopy' ? `
        vec3 cp = vCanopySite * vec3(10.8, 13.2, 10.8);
        float cLeafGrp = hkCanopyNoise(cp) + 0.24 * hkCanopyNoise(cp * 2.33);
        float cStipple = smoothstep(0.50, 0.69, cLeafGrp);
        diffuseColor.rgb *= mix(vec3(0.76, 0.85, 0.86), vec3(1.14, 1.12, 0.98), cStipple);
      ` : '';
      const rimFinish = `
        float cRim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.35);
        float cTrans = (0.65 + 0.35 * sin(vCanopySite.x * 3.1 + vCanopySite.z * 2.7));
        outgoingLight += diffuseColor.rgb * uCanopyRimRGB * (0.09 + cRim * 0.32) * cTrans;
      `;

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + noiseLib)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + canopyStipple)
        .replace('#include <opaque_fragment>', rimFinish + '\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => tag;
    mat.needsUpdate = true;
    return mat;
  }

  function _getHeroCoreMat(species) {
    if (species === 'ginkgo') {
      if (!_ginkgoCoreMat) {
        _ginkgoCoreMat = HKP.makeToonMat({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, unique: true });
        _injectMainSceneCanopyPaint(_ginkgoCoreMat, 'canopy', [0.40, 0.34, 0.08], false, false);
      }
      return _ginkgoCoreMat;
    }
    if (species === 'sakura') {
      if (!_sakuraCoreMat) {
        _sakuraCoreMat = HKP.makeToonMat({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, unique: true });
        _injectMainSceneCanopyPaint(_sakuraCoreMat, 'canopy', [0.46, 0.24, 0.30], false, false);
      }
      return _sakuraCoreMat;
    }
    if (species === 'maple') {
      if (!_mapleCoreMat) {
        _mapleCoreMat = HKP.makeToonMat({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, unique: true });
        _injectMainSceneCanopyPaint(_mapleCoreMat, 'canopy', [0.48, 0.16, 0.06], false, false);
      }
      return _mapleCoreMat;
    }
    if (species === 'bush') {
      if (!_bushCoreMat) {
        _bushCoreMat = HKP.makeToonMat({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, unique: true });
        _injectMainSceneCanopyPaint(_bushCoreMat, 'canopy', [0.30, 0.44, 0.14], false, false);
      }
      return _bushCoreMat;
    }
    if (!_pineCoreMat) {
      _pineCoreMat = HKP.makeToonMat({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, unique: true });
      _injectMainSceneCanopyPaint(_pineCoreMat, 'canopy', [0.28, 0.42, 0.14], false, false);
    }
    return _pineCoreMat;
  }

  function _getHero3DLeafMats(species) {
    const makePair = (rimRGB) => {
      const m = HKP.makeToonMat({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide, unique: true });
      _injectMainSceneCanopyPaint(m, 'leaf', rimRGB, true, true);
      const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
      _injectVineWindShader(dm, false, true, true, false);
      return { mat: m, depthMat: dm };
    };
    if (species === 'ginkgo') {
      if (!_ginkgo3DLeafMat) { const p = makePair([0.42, 0.35, 0.09]); _ginkgo3DLeafMat = p.mat; _ginkgo3DLeafDepthMat = p.depthMat; }
      return { mat: _ginkgo3DLeafMat, depthMat: _ginkgo3DLeafDepthMat };
    }
    if (species === 'sakura') {
      if (!_sakura3DLeafMat) { const p = makePair([0.48, 0.26, 0.32]); _sakura3DLeafMat = p.mat; _sakura3DLeafDepthMat = p.depthMat; }
      return { mat: _sakura3DLeafMat, depthMat: _sakura3DLeafDepthMat };
    }
    if (species === 'maple') {
      if (!_maple3DLeafMat) { const p = makePair([0.50, 0.18, 0.07]); _maple3DLeafMat = p.mat; _maple3DLeafDepthMat = p.depthMat; }
      return { mat: _maple3DLeafMat, depthMat: _maple3DLeafDepthMat };
    }
    if (species === 'bush') {
      if (!_bush3DLeafMat) { const p = makePair([0.32, 0.44, 0.15]); _bush3DLeafMat = p.mat; _bush3DLeafDepthMat = p.depthMat; }
      return { mat: _bush3DLeafMat, depthMat: _bush3DLeafDepthMat };
    }
    if (!_pine3DLeafMat) { const p = makePair([0.30, 0.44, 0.14]); _pine3DLeafMat = p.mat; _pine3DLeafDepthMat = p.depthMat; }
    return { mat: _pine3DLeafMat, depthMat: _pine3DLeafDepthMat };
  }

  // 共享非索引 20 面体细分源（与主场景同源的立体切面手绘笔触感）
  // 共享树冠核球基底：detail=0（20 三角/子团）替代高密细分球，由外缘 3D 叶片与切面云团保持蓬松轮廓
  const _heroIcoSrc = new T.IcosahedronGeometry(1, 0).attributes.position;

  function _pushFacetTri(acc, a, b, c, color, brightness, branchW, waveCoord, pivot, dropParams, tiltK) {
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const cr = clamp(color.r * brightness, 0, 1);
    const cg = clamp(color.g * brightness, 0, 1);
    const cb = clamp(color.b * brightness, 0, 1);
    const pts = [a, b, c];
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      acc.pos.push(p.x, p.y, p.z);
      acc.norm.push(nx, ny, nz);
      acc.col.push(cr, cg, cb);
      acc.sway.push(branchW, waveCoord, tiltK);
      if (acc.pivot) {
        acc.pivot.push(pivot.x, pivot.y, pivot.z);
        acc.drop.push(dropParams[0], dropParams[1], dropParams[2]);
      }
    }
  }

  // 纯 3D 立体银杏扇叶（6 三角形微凹扇面 + 中心裂口，零 alpha 边缘杂点！）
  function _push3DGinkgoFanLeaf(acc, origin, tip, width, color, normal, branchW, waveCoord, dropParams, tiltK) {
    const vec = tip.clone().sub(origin);
    const across = new T.Vector3().crossVectors(normal, vec);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0); else across.normalize();
    const bend = new T.Vector3().crossVectors(vec, across).normalize();

    const midL = origin.clone().addScaledVector(vec, 0.56).addScaledVector(across, -width * 0.44).addScaledVector(bend, -width * 0.05);
    const midR = origin.clone().addScaledVector(vec, 0.56).addScaledVector(across,  width * 0.44).addScaledVector(bend, -width * 0.05);
    const tipL = origin.clone().addScaledVector(vec, 0.96).addScaledVector(across, -width * 0.52).addScaledVector(bend, -width * 0.03);
    const tipR = origin.clone().addScaledVector(vec, 0.96).addScaledVector(across,  width * 0.52).addScaledVector(bend, -width * 0.03);
    const cleft = origin.clone().addScaledVector(vec, 0.84).addScaledVector(bend, width * 0.04);

    // 4 三角扇面保留扇形外轮廓与顶端裂口，去掉内部 apex（微缩远景不可见），面数 6 -> 4。
    _pushFacetTri(acc, origin, midL, tipL, color, 0.94, branchW, waveCoord, origin, dropParams, tiltK);
    _pushFacetTri(acc, origin, tipL, cleft, color, 1.03, branchW, waveCoord, origin, dropParams, tiltK);
    _pushFacetTri(acc, origin, cleft, tipR, color, 1.07, branchW, waveCoord, origin, dropParams, tiltK);
    _pushFacetTri(acc, origin, tipR, midR, color, 1.02, branchW, waveCoord, origin, dropParams, tiltK);
  }

  // 纯 3D 立体黑松针叶簇（3 瓣放射状尖挺针束，零 alpha 边缘杂点，苍松感极强！）
  function _push3DPineNeedleSpray(acc, origin, dir, len, color, normal, branchW, waveCoord, dropParams, tiltK) {
    const fwd = dir.clone().normalize();
    const across = new T.Vector3().crossVectors(normal, fwd);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0); else across.normalize();
    const up = new T.Vector3().crossVectors(fwd, across).normalize();

    const fanAngles = [-0.52, 0.0, 0.52];
    const lenMuls = [0.84, 1.04, 0.84];
    for (let k = 0; k < 3; k++) {
      const ang = fanAngles[k];
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const bDir = fwd.clone().multiplyScalar(ca).addScaledVector(across, sa).addScaledVector(up, 0.14).normalize();
      const bSide = new T.Vector3().crossVectors(up, bDir).normalize();
      const L = len * lenMuls[k];
      const w = L * 0.24;
      const bTip = origin.clone().addScaledVector(bDir, L);
      const pL = origin.clone().addScaledVector(bDir, L * 0.42).addScaledVector(bSide, -w).addScaledVector(up, w * 0.22);
      const pR = origin.clone().addScaledVector(bDir, L * 0.42).addScaledVector(bSide,  w).addScaledVector(up, w * 0.22);
      const shadeMul = k === 1 ? 1.05 : 0.94;
      // 中针保持 2 三角，左右外针各 1 三角（针形尖束剪影不变），6 -> 4。
      if (k === 1) {
        _pushFacetTri(acc, origin, pL, bTip, color, shadeMul * 0.94, branchW, waveCoord, origin, dropParams, tiltK);
        _pushFacetTri(acc, origin, bTip, pR, color, shadeMul * 1.04, branchW, waveCoord, origin, dropParams, tiltK);
      } else if (k === 0) {
        _pushFacetTri(acc, origin, pL, bTip, color, shadeMul * 0.94, branchW, waveCoord, origin, dropParams, tiltK);
      } else {
        _pushFacetTri(acc, origin, bTip, pR, color, shadeMul * 1.04, branchW, waveCoord, origin, dropParams, tiltK);
      }
    }
  }

  // 纯 3D 立体樱花瓣簇（3 瓣微凹缺口樱花瓣，零 Alpha 杂点，强风触发浪漫樱吹雪！）
  function _push3DSakuraBlossom(acc, origin, dir, size, color, normal, branchW, waveCoord, dropParams, tiltK) {
    const fwd = dir.clone().normalize();
    const across = new T.Vector3().crossVectors(normal, fwd);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0); else across.normalize();
    const up = new T.Vector3().crossVectors(fwd, across).normalize();
    const angs = [-0.62, 0.0, 0.62];
    for (let k = 0; k < 3; k++) {
      const ca = Math.cos(angs[k]), sa = Math.sin(angs[k]);
      const pDir = fwd.clone().multiplyScalar(ca).addScaledVector(across, sa).addScaledVector(up, 0.16).normalize();
      const pSide = new T.Vector3().crossVectors(up, pDir).normalize();
      const L = size * (k === 1 ? 1.0 : 0.88);
      const w = L * 0.44;
      const midL = origin.clone().addScaledVector(pDir, L * 0.58).addScaledVector(pSide, -w).addScaledVector(up, w * 0.12);
      const midR = origin.clone().addScaledVector(pDir, L * 0.58).addScaledVector(pSide,  w).addScaledVector(up, w * 0.12);
      const tipL = origin.clone().addScaledVector(pDir, L).addScaledVector(pSide, -w * 0.48).addScaledVector(up, w * 0.06);
      const tipR = origin.clone().addScaledVector(pDir, L).addScaledVector(pSide,  w * 0.48).addScaledVector(up, w * 0.06);
      const notch = origin.clone().addScaledVector(pDir, L * 0.84).addScaledVector(up, w * 0.08);
      const sh = k === 1 ? 1.05 : 0.96;
      _pushFacetTri(acc, origin, midL, notch, color, sh * 0.94, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, origin, notch, midR, color, sh * 1.00, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, midL, tipL, notch, color, sh * 1.04, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, notch, tipR, midR, color, sh * 1.06, branchW, waveCoord, origin, dropParams, tiltK);
    }
  }

  // 纯 3D 立体五裂日式红枫叶（5 瓣放射星形微翘，零 Alpha 杂点，辨识度极强！）
  function _push3DMapleLeaf(acc, origin, dir, size, color, normal, branchW, waveCoord, dropParams, tiltK) {
    const fwd = dir.clone().normalize();
    const across = new T.Vector3().crossVectors(normal, fwd);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0); else across.normalize();
    const up = new T.Vector3().crossVectors(fwd, across).normalize();
    const center = origin.clone().addScaledVector(fwd, size * 0.34).addScaledVector(up, size * 0.06);
    const lobes = [
      { a: -1.18, len: 0.62, w: 0.19 },
      { a: -0.58, len: 0.88, w: 0.22 },
      { a:  0.00, len: 1.06, w: 0.24 },
      { a:  0.58, len: 0.88, w: 0.22 },
      { a:  1.18, len: 0.62, w: 0.19 },
    ];
    for (let k = 0; k < lobes.length; k++) {
      const lb = lobes[k];
      const ca = Math.cos(lb.a), sa = Math.sin(lb.a);
      const lDir = fwd.clone().multiplyScalar(ca).addScaledVector(across, sa).addScaledVector(up, 0.08).normalize();
      const lSide = new T.Vector3().crossVectors(up, lDir).normalize();
      const L = size * lb.len;
      const W = size * lb.w;
      const tip = origin.clone().addScaledVector(lDir, L).addScaledVector(up, size * 0.04);
      const pL = origin.clone().addScaledVector(lDir, L * 0.45).addScaledVector(lSide, -W);
      const pR = origin.clone().addScaledVector(lDir, L * 0.45).addScaledVector(lSide,  W);
      const sh = k === 2 ? 1.06 : (k === 1 || k === 3 ? 1.0 : 0.92);
      // 最外侧两瓣各省 1 三角，中间 3 瓣保持双三角，仍保留五裂星形轮廓，10 -> 8。
      if (k === 0) {
        _pushFacetTri(acc, center, pL, tip, color, sh * 0.95, branchW, waveCoord, origin, dropParams, tiltK);
      } else if (k === 4) {
        _pushFacetTri(acc, center, tip, pR, color, sh * 1.04, branchW, waveCoord, origin, dropParams, tiltK);
      } else {
        _pushFacetTri(acc, center, pL, tip, color, sh * 0.95, branchW, waveCoord, origin, dropParams, tiltK);
        _pushFacetTri(acc, center, tip, pR, color, sh * 1.04, branchW, waveCoord, origin, dropParams, tiltK);
      }
    }
  }

  // 纯 3D 立体双层重瓣杯状野蔷薇花朵（内+外双层圆润花瓣 + 金黄花蕊，彻底告别扁平五角星！）
  function _push3DWildRoseBlossom(acc, origin, normal, size, petalCol, centerCol, branchW, waveCoord, dropParams, tiltK) {
    const up = normal.clone().normalize();
    const ref = Math.abs(up.y) > 0.85 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
    const t1 = new T.Vector3().crossVectors(up, ref).normalize();
    const t2 = new T.Vector3().crossVectors(up, t1).normalize();
    const hub = origin.clone().addScaledVector(up, size * 0.16);
    const innerCol = petalCol.clone().lerp(new T.Color(0xffffff), 0.22);

    // 外层 5 瓣宽圆杯状花瓣（每瓣 4 三角形形成圆润花缘，绝非尖角五角星！）
    for (let k = 0; k < 5; k++) {
      const aC = (k / 5) * TAU;
      const aL = aC - 0.50, aR = aC + 0.50;
      const dC = t1.clone().multiplyScalar(Math.cos(aC)).addScaledVector(t2, Math.sin(aC));
      const dL = t1.clone().multiplyScalar(Math.cos(aL)).addScaledVector(t2, Math.sin(aL));
      const dR = t1.clone().multiplyScalar(Math.cos(aR)).addScaledVector(t2, Math.sin(aR));
      const pL = origin.clone().addScaledVector(dL, size * 0.72).addScaledVector(up, size * 0.28);
      const pR = origin.clone().addScaledVector(dR, size * 0.72).addScaledVector(up, size * 0.28);
      const pTipL = origin.clone().addScaledVector(dC.clone().lerp(dL, 0.36).normalize(), size * 1.02).addScaledVector(up, size * 0.36);
      const pTipR = origin.clone().addScaledVector(dC.clone().lerp(dR, 0.36).normalize(), size * 1.02).addScaledVector(up, size * 0.36);
      const sh = 0.94 + (k % 2) * 0.06;
      _pushFacetTri(acc, origin, pL, pTipL, petalCol, sh * 0.94, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, origin, pTipL, pTipR, petalCol, sh * 1.03, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, origin, pTipR, pR, petalCol, sh * 0.98, branchW, waveCoord, origin, dropParams, tiltK);
    }
    // 内层 5 瓣错位上翘花瓣（营造立体饱满蔷薇花冠）
    for (let k = 0; k < 5; k++) {
      const aC = ((k + 0.5) / 5) * TAU;
      const aL = aC - 0.44, aR = aC + 0.44;
      const dC = t1.clone().multiplyScalar(Math.cos(aC)).addScaledVector(t2, Math.sin(aC));
      const dL = t1.clone().multiplyScalar(Math.cos(aL)).addScaledVector(t2, Math.sin(aL));
      const dR = t1.clone().multiplyScalar(Math.cos(aR)).addScaledVector(t2, Math.sin(aR));
      const pL = hub.clone().addScaledVector(dL, size * 0.44).addScaledVector(up, size * 0.26);
      const pR = hub.clone().addScaledVector(dR, size * 0.44).addScaledVector(up, size * 0.26);
      const pTop = hub.clone().addScaledVector(dC, size * 0.62).addScaledVector(up, size * 0.42);
      _pushFacetTri(acc, hub, pL, pTop, innerCol, 0.98, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, hub, pTop, pR, innerCol, 1.05, branchW, waveCoord, origin, dropParams, tiltK);
    }
    // 中心立体金黄花蕊簇
    const cTop = hub.clone().addScaledVector(up, size * 0.30);
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * TAU, a1 = ((k + 1) / 5) * TAU;
      const c0 = hub.clone().addScaledVector(t1, Math.cos(a0) * size * 0.22).addScaledVector(t2, Math.sin(a0) * size * 0.22).addScaledVector(up, size * 0.14);
      const c1 = hub.clone().addScaledVector(t1, Math.cos(a1) * size * 0.22).addScaledVector(t2, Math.sin(a1) * size * 0.22).addScaledVector(up, size * 0.14);
      _pushFacetTri(acc, cTop, c0, c1, centerCol, 1.06, branchW, waveCoord, origin, dropParams, tiltK);
    }
  }

  // 纯 3D 羽状复叶蔷薇叶簇（3 小叶对称舒展，实锚于拱形蔷薇枝条上，零绿球！）
  function _push3DRoseCompoundLeaf(acc, origin, dir, size, color, normal, branchW, waveCoord, dropParams, tiltK) {
    const fwd = dir.clone().normalize();
    const across = new T.Vector3().crossVectors(normal, fwd);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0); else across.normalize();
    const up = new T.Vector3().crossVectors(fwd, across).normalize();
    const addOvalLeaflet = (base, lDir, len, wid, shMul) => {
      const lSide = new T.Vector3().crossVectors(up, lDir);
      if (lSide.lengthSq() < 1e-4) lSide.set(1, 0, 0); else lSide.normalize();
      const midL = base.clone().addScaledVector(lDir, len * 0.46).addScaledVector(lSide, -wid * 0.50).addScaledVector(up, wid * 0.08);
      const midR = base.clone().addScaledVector(lDir, len * 0.46).addScaledVector(lSide,  wid * 0.50).addScaledVector(up, wid * 0.08);
      const tip = base.clone().addScaledVector(lDir, len).addScaledVector(up, -wid * 0.06);
      const rib = base.clone().addScaledVector(lDir, len * 0.48).addScaledVector(up, -wid * 0.04);
      _pushFacetTri(acc, base, midL, rib, color, shMul * 0.92, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, base, rib, midR, color, shMul * 1.00, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, midL, tip, rib, color, shMul * 0.97, branchW, waveCoord, origin, dropParams, tiltK);
      _pushFacetTri(acc, rib, tip, midR, color, shMul * 1.06, branchW, waveCoord, origin, dropParams, tiltK);
    };
    const petioleMid = origin.clone().addScaledVector(fwd, size * 0.36);
    addOvalLeaflet(petioleMid, fwd, size * 0.72, size * 0.42, 1.04);
    addOvalLeaflet(petioleMid, fwd.clone().multiplyScalar(0.45).addScaledVector(across, -0.88).normalize(), size * 0.54, size * 0.34, 0.94);
    addOvalLeaflet(petioleMid, fwd.clone().multiplyScalar(0.45).addScaledVector(across,  0.88).normalize(), size * 0.54, size * 0.34, 0.98);
  }

  // 统一物种纯 3D 叶片分发器
  function _pushSpecies3DLeaf(acc, species, origin, dir, sz, col, face, branchW, wCoord, dropParams, tiltK, rn) {
    if (species === 'ginkgo') {
      _push3DGinkgoFanLeaf(acc, origin, origin.clone().addScaledVector(dir, sz), sz * (0.78 + rn() * 0.30), col, face, branchW, wCoord, dropParams, tiltK);
    } else if (species === 'sakura') {
      _push3DSakuraBlossom(acc, origin, dir, sz * 0.92, col, face, branchW, wCoord, dropParams, tiltK);
    } else if (species === 'maple') {
      _push3DMapleLeaf(acc, origin, dir, sz * 1.05, col, face, branchW, wCoord, dropParams, tiltK);
    } else if (species === 'bush') {
      _push3DGinkgoFanLeaf(acc, origin, origin.clone().addScaledVector(dir, sz * 0.85), sz * 0.64, col, face, branchW, wCoord, dropParams, tiltK);
    } else {
      _push3DPineNeedleSpray(acc, origin, dir, sz, col, face, branchW, wCoord, dropParams, tiltK);
    }
  }

  // 辅助：在枝干/冠缘生出真实可见的细木质枝梢，并将叶片 100% 物理焊死在枝梢点上（零悬空！）
  function _pushSproutingTwigWithLeaves(stemAcc, leafAcc, origin, dir, len, baseR, baseSway, palette, shade, opts) {
    const { rn, species, leafSizeMin, leafSizeMax, pickDropFn, isDryProb, leafCount = 4 } = opts;
    const d = dir.clone().normalize();
    const mid = origin.clone().addScaledVector(d, len * 0.52)
      .add(new T.Vector3((rn() - 0.5) * 0.05, 0.03 + rn() * 0.04, (rn() - 0.5) * 0.05));
    const end = origin.clone().addScaledVector(d, len)
      .add(new T.Vector3((rn() - 0.5) * 0.06, 0.04 + rn() * 0.06, (rn() - 0.5) * 0.06));
    const tCrv = new T.CatmullRomCurve3([origin, mid, end]);
    const tSwayFn = u => baseSway + u * 0.14;
    _pushTaperedTube(stemAcc, tCrv, 3, 3, u => Math.max(0.004, baseR * (1 - u * 0.68)), tSwayFn, 1.5, true);

    const upWorld = new T.Vector3(0, 1, 0);
    for (let k = 0; k < leafCount; k++) {
      const u = 0.42 + (k / Math.max(1, leafCount - 1)) * 0.56;
      const anchor = tCrv.getPoint(clamp(u, 0.38, 0.99));
      const tang = tCrv.getTangent(clamp(u, 0.38, 0.99)).normalize();
      const side = new T.Vector3().crossVectors(upWorld, tang);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0); else side.normalize();
      const sideSign = (k % 2 === 0 ? 1 : -1);
      const lDir = tang.clone().multiplyScalar(0.55 + rn() * 0.35)
        .addScaledVector(side, sideSign * (0.45 + rn() * 0.45))
        .add(new T.Vector3(0, 0.12 + (rn() - 0.5) * 0.30, 0)).normalize();
      const face = upWorld.clone().lerp(lDir, 0.32).normalize();
      const sz = leafSizeMin + rn() * (leafSizeMax - leafSizeMin);
      const col = palette[clamp(shade + (k === leafCount - 1 ? 1 : 0), 0, palette.length - 1)]
        .clone().multiplyScalar(0.90 + rn() * 0.18);
      const isDry = rn() < (isDryProb || 0);
      const dropParams = pickDropFn(isDry, true);
      const wCoord = _calcWaveCoord(anchor);
      const bW = tSwayFn(u);
      _pushSpecies3DLeaf(leafAcc, species, anchor, lDir, sz, col, face, bW, wCoord, dropParams, 0.90, rn);
    }
  }

  // 辅助：为枯死/废土断枝生成真实多级分叉枯枝群（主枯叉 + 2~3 级弯曲枯枝 + 撕裂木刺断口，绝非一根光秃香蕉棍！）
  function _pushDeadSnagBranchTree(stemAcc, leafAcc, bCrv, rBFn, bSwayFn, palette, opts) {
    const { rn, species, pickDropFn, keepWitheredTuft = false } = opts;
    // 1) 主枯枝末端自然劈叉钝头断梢（从 u=0.82 连续切线分出，绝不用空心开口+鸡爪小刺！）
    const bp0 = bCrv.getPoint(0.82);
    const btan0 = bCrv.getTangent(0.82).normalize();
    const bAng0 = Math.atan2(btan0.z, btan0.x);
    const forkR0 = Math.max(0.010, rBFn(0.82) * 0.72);
    for (let fk = 0; fk < 2; fk++) {
      const fa = bAng0 + (fk === 0 ? 0.34 : -0.38) + (rn() - 0.5) * 0.15;
      const fLen = 0.16 + rn() * 0.14;
      const fCrv = new T.CatmullRomCurve3([
        bp0,
        bp0.clone().addScaledVector(btan0, fLen * 0.48),
        bp0.clone().add(new T.Vector3(Math.cos(fa) * fLen, btan0.y * fLen + 0.04 + rn() * 0.05, Math.sin(fa) * fLen)),
      ]);
      _pushTaperedTube(stemAcc, fCrv, 3, 3, u => Math.max(0.004, forkR0 * Math.pow(1 - u, 0.80)), u => bSwayFn(0.82) + u * 0.10, 1.4, true);
    }

    // 2) 沿主枯枝生出 3 根扭曲二级枯枝 + 每根再分出 2~3 根三级细枯梢
    const subCount = 3;
    for (let s = 0; s < subCount; s++) {
      const su = 0.28 + (s / (subCount - 1)) * 0.54 + (rn() - 0.5) * 0.05;
      const sp0 = bCrv.getPoint(clamp(su, 0.22, 0.88));
      const baseT = bCrv.getTangent(clamp(su, 0.22, 0.88)).normalize();
      const baseAng = Math.atan2(baseT.z, baseT.x);
      const sa = baseAng + (s % 2 === 0 ? 1 : -1) * (0.55 + rn() * 0.45);
      const sLen = 0.34 + rn() * 0.28;
      const sRise = (species === 'pine' ? 0.04 : 0.18) + (rn() - 0.35) * 0.20;
      const sCrv = new T.CatmullRomCurve3([
        sp0,
        new T.Vector3(sp0.x + Math.cos(sa) * sLen * 0.52, sp0.y + sRise * 0.42 + (rn() - 0.5) * 0.06, sp0.z + Math.sin(sa) * sLen * 0.52),
        new T.Vector3(sp0.x + Math.cos(sa + 0.22) * sLen, sp0.y + sRise, sp0.z + Math.sin(sa + 0.22) * sLen),
      ]);
      const sSwayFn = u => bSwayFn(su) + u * 0.14;
      const rSFn = u => Math.max(0.006, rBFn(su) * 0.58 * Math.pow(1 - u, 0.78));
      _pushTaperedTube(stemAcc, sCrv, 4, 4, rSFn, sSwayFn, 1.8, true);

      // 3) 三级细枯梢（2~3 根曲折细杈，赋予废土枯枝真实骨感剪影）
      const twigN = 2 + (rn() > 0.45 ? 1 : 0);
      for (let t = 0; t < twigN; t++) {
        const tu = 0.36 + (t / Math.max(1, twigN - 1)) * 0.52;
        const tp0 = sCrv.getPoint(clamp(tu, 0.30, 0.92));
        const ta = sa + (t % 2 === 0 ? 0.65 : -0.65) + (rn() - 0.5) * 0.3;
        const tLen = 0.16 + rn() * 0.16;
        const tRise = 0.05 + rn() * 0.12;
        const tCrv = new T.CatmullRomCurve3([
          tp0,
          new T.Vector3(tp0.x + Math.cos(ta) * tLen * 0.55, tp0.y + tRise * 0.5, tp0.z + Math.sin(ta) * tLen * 0.55),
          new T.Vector3(tp0.x + Math.cos(ta - 0.18) * tLen, tp0.y + tRise, tp0.z + Math.sin(ta - 0.18) * tLen),
        ]);
        _pushTaperedTube(stemAcc, tCrv, 3, 3, u => Math.max(0.003, rSFn(tu) * 0.62 * (1 - u * 0.72)), u => sSwayFn(tu) + u * 0.10, 1.4, true);

        // 偶见 1 簇残留枯叶牢牢长在细梢末端
        if (keepWitheredTuft && s === 1 && t === 0 && leafAcc && palette) {
          const tipPt = tCrv.getPoint(0.95);
          const tipDir = tCrv.getTangent(0.95).normalize();
          const dryCol = palette[1].clone().multiplyScalar(0.85);
          const wC = _calcWaveCoord(tipPt);
          const dp = pickDropFn(true, true);
          _pushSpecies3DLeaf(leafAcc, species, tipPt, tipDir, 0.13, dryCol, new T.Vector3(0, 1, 0), sSwayFn(tu), wC, dp, 0.88, rn);
        }
      }
    }
  }

  // 主场景同源多子团蓬松冠 + 精确嵌合表面的精细纯3D外缘叶（零悬空、零独立浮环！）
  function _pushHeroCanopyCluster(coreAcc, leafAcc, cx, cy, cz, rx, ry, rz, shade, palette, opts) {
    const { rn, species, branchW, lobeCount, leafPerLobe, leafSizeMin, leafSizeMax, pickDropFn, isDryProb, stemAcc, sproutTwigs = 0 } = opts;
    // 三渲二减面：冗余重叠叶簇精简，由外缘单叶 +16% 宽幅与核心切面云团补偿蓬松度
    // [Wave-2] 微缩远景再降 20% 外缘叶数；轮廓由核心切面云团与加宽叶幅兜底。
    const leafPerLobeFinal = Math.max(4, Math.round((leafPerLobe || 0) * 0.42));
    const phase = rn() * TAU;
    const upWorld = new T.Vector3(0, 1, 0);
    const nLobes = lobeCount || 6;

    const minExt = opts.minExtent != null ? opts.minExtent : 0.34;
    const maxExt = opts.maxExtent != null ? opts.maxExtent : 0.72;
    for (let lobe = 0; lobe < nLobes; lobe++) {
      const angle = (lobe / Math.max(1, nLobes - 1)) * TAU + phase;
      const extent = lobe === nLobes - 1 ? Math.min(0.08, minExt) : (minExt + rn() * Math.max(0.02, maxExt - minExt));
      const coreX = cx + Math.cos(angle) * rx * extent;
      const coreY = cy + (rn() - 0.46) * ry * 0.40;
      const coreZ = cz + Math.sin(angle) * rz * extent;
      const dw = rx * (0.40 + rn() * 0.22);
      const dh = ry * (0.52 + rn() * 0.26);
      const dd = rz * (0.40 + rn() * 0.22);
      const tilt = rn() * TAU;
      const wCoord = _calcWaveCoord({ x: coreX, y: coreY, z: coreZ });
      const evalDef = (ux, uy, uz) => 1.0 + 0.095 * Math.sin(ux * 7.0 + uz * 4.0 + tilt) * Math.cos(uy * 5.0 + tilt);

      // Layer A: 主场景同源切面手绘子云团
      for (let i = 0; i < _heroIcoSrc.count; i += 3) {
        const pts = [];
        let normH = 0;
        for (let j = 0; j < 3; j++) {
          const ux = _heroIcoSrc.getX(i + j);
          const uy = _heroIcoSrc.getY(i + j);
          const uz = _heroIcoSrc.getZ(i + j);
          normH += uy / 3;
          const def = evalDef(ux, uy, uz);
          pts.push(new T.Vector3(coreX + dw * ux * def, coreY + dh * uy * def, coreZ + dd * uz * def));
        }
        const cIdx = clamp(shade + (normH > 0.28 ? 1 : normH < -0.40 ? -2 : -1), 0, palette.length - 1);
        _pushFacetTri(coreAcc, pts[0], pts[1], pts[2], palette[cIdx], 0.94 + rn() * 0.08, branchW, wCoord, null, null, 0);
      }

      // Layer B: 主场景同源精致纯 3D 外缘叶（按精确曲面 def * (0.78..0.90) 深插子云团内部，数学上 100% 零悬空！）
      for (let i = 0; i < leafPerLobeFinal; i++) {
        const vertical = species === 'pine' ? (-0.36 + rn() * 1.34) : (-0.72 + rn() * 1.70);
        const a = rn() * TAU;
        const outward = Math.sqrt(Math.max(0.01, 1 - vertical * vertical));
        const radX = Math.cos(a) * outward, radY = vertical, radZ = Math.sin(a) * outward;
        const exactDef = evalDef(radX, radY, radZ);
        const embed = exactDef * (0.78 + rn() * 0.12);
        const base = new T.Vector3(coreX + radX * dw * embed, coreY + radY * dh * embed, coreZ + radZ * dd * embed);
        const dirA = a + (rn() - 0.5) * 1.85;
        const dir = new T.Vector3(Math.cos(dirA), (rn() - 0.42) * 0.72, Math.sin(dirA)).normalize();
        const face = new T.Vector3(radX, radY, radZ).lerp(upWorld, 0.48)
          .add(new T.Vector3((rn() - 0.5) * 0.30, 0, (rn() - 0.5) * 0.30)).normalize();
        const sz = (leafSizeMin + rn() * (leafSizeMax - leafSizeMin)) * 1.16 * (i % 7 === 0 ? 1.20 : 0.94);
        const hueIdx = clamp(shade + (vertical > 0.36 ? 1 : vertical < -0.46 ? -2 : 0) + (i % 7 === 0 ? 1 : 0), 0, palette.length - 1);
        const col = palette[hueIdx].clone().multiplyScalar(0.88 + rn() * 0.22);
        const isDry = rn() < (isDryProb || 0);
        const dropParams = pickDropFn(isDry, true);
        const tiltK = 0.72 + rn() * 0.48;

        _pushSpecies3DLeaf(leafAcc, species, base, dir, sz, col, face, branchW, wCoord, dropParams, tiltK, rn);
      }
    }

    // 用少量真实伸出云团边缘的细木枝 + 枝上实锚叶替代悬空浮叶，既打碎剪影又 100% 贴合枝条！
    if (stemAcc && sproutTwigs > 0) {
      for (let t = 0; t < sproutTwigs; t++) {
        const a = (t / sproutTwigs) * TAU + phase + rn() * 0.6;
        const twigBase = new T.Vector3(cx + Math.cos(a) * rx * 0.35, cy + (rn() - 0.55) * ry * 0.35, cz + Math.sin(a) * rz * 0.35);
        const twigDir = new T.Vector3(Math.cos(a), (rn() - 0.35) * 0.55, Math.sin(a)).normalize();
        const twigLen = Math.max(rx, rz) * (0.72 + rn() * 0.28);
        _pushSproutingTwigWithLeaves(stemAcc, leafAcc, twigBase, twigDir, twigLen, 0.011, branchW, palette, shade, {
          rn, species, leafSizeMin, leafSizeMax, pickDropFn, isDryProb, leafCount: species === 'ginkgo' ? 4 : 3
        });
      }
    }
  }

  function _buildHeroCoreMesh(coreAcc, species, parentG) {
    if (!coreAcc.pos.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(coreAcc.pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(coreAcc.norm, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(coreAcc.col, 3));
    geo.setAttribute('aSway', new T.Float32BufferAttribute(coreAcc.sway, 3));
    const m = mesh(geo, _getHeroCoreMat(species), parentG, true, true);
    m.customDepthMaterial = _getVineStemDepthMat();
    return m;
  }

  function _buildHero3DLeafMesh(leafAcc, species, parentG, castShadow = true) {
    if (!leafAcc.pos.length) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(leafAcc.pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(leafAcc.norm, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(leafAcc.col, 3));
    geo.setAttribute('aSway', new T.Float32BufferAttribute(leafAcc.sway, 3));
    geo.setAttribute('aPivot', new T.Float32BufferAttribute(leafAcc.pivot, 3));
    geo.setAttribute('aDrop', new T.Float32BufferAttribute(leafAcc.drop, 3));
    const bundle = _getHero3DLeafMats(species);
    const m = mesh(geo, bundle.mat, parentG, castShadow, true);
    m.customDepthMaterial = bundle.depthMat;
    return m;
  }

  // 共享辅助：非风动实体有机管（用于漂流木、枯树、芦苇等）
  function buildOrganicTube(parentG, mat, ctrlPts, rFnOrStart, rEndOpt = 0.01, tubularSegs = 14, radialSegs = 8, tubeOpts = {}) {
    const vecs = ctrlPts.map(p => (p.isVector3 ? p.clone() : new T.Vector3(p[0], p[1], p[2])));
    const crv = new T.CatmullRomCurve3(vecs);
    const rFn = (typeof rFnOrStart === 'function')
      ? rFnOrStart
      : (u => rFnOrStart * Math.pow(1 - u, 0.82) + rEndOpt * Math.pow(u, 0.82));
    const fluteCount = tubeOpts.fluteCount || 0;
    const fluteAmp = tubeOpts.fluteAmp || 0;
    const fluteRange = tubeOpts.fluteRange || 0.42;
    const twist = tubeOpts.twist || 0;
    const knotAmp = tubeOpts.knotAmp || 0;
    const knotPhase = tubeOpts.knotPhase || 1.3;
    const capStart = tubeOpts.capStart !== false;
    const capEnd = tubeOpts.capEnd !== false;

    const frames = crv.computeFrenetFrames(tubularSegs, false);
    const pos = [], uvs = [], idx = [];
    const ringStride = radialSegs + 1;

    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      const pt = crv.getPointAt(u);
      const N = frames.normals[i], B = frames.binormals[i];
      const baseR = Math.max(0.002, rFn(u));
      const fDecay = (fluteAmp > 0 && u < fluteRange) ? Math.pow(1 - u / fluteRange, 1.35) : 0;
      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const a = v * TAU;
        let mod = 1.0;
        if (fDecay > 0) mod += fluteAmp * fDecay * Math.cos(fluteCount * a + twist * u * 3.0);
        if (knotAmp > 0) mod += knotAmp * Math.sin(u * 13.0 + knotPhase) * Math.cos(a * 2.0 + u * 5.0);
        const r = Math.max(0.0018, baseR * mod);
        const cs = Math.cos(a), sn = Math.sin(a);
        pos.push(
          pt.x + r * (cs * N.x + sn * B.x),
          pt.y + r * (cs * N.y + sn * B.y),
          pt.z + r * (cs * N.z + sn * B.z)
        );
        uvs.push(v * 2.0, u * 3.5);
      }
    }

    const pA = new T.Vector3(pos[0], pos[1], pos[2]);
    const pB = new T.Vector3(pos[ringStride * 3], pos[ringStride * 3 + 1], pos[ringStride * 3 + 2]);
    const pD = new T.Vector3(pos[3], pos[4], pos[5]);
    const triN = new T.Vector3().subVectors(pD, pA).cross(new T.Vector3().subVectors(pB, pA));
    const radialOut = pA.clone().sub(crv.getPointAt(0));
    const flip = triN.dot(radialOut) < 0;

    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * ringStride + j;
        const b = (i + 1) * ringStride + j;
        const c = (i + 1) * ringStride + (j + 1);
        const d = i * ringStride + (j + 1);
        if (!flip) idx.push(a, d, b, b, d, c);
        else idx.push(a, b, d, b, c, d);
      }
    }

    const addCap = (ringStartIdx, ptCenter, outwardDir) => {
      const cIdx = pos.length / 3;
      pos.push(ptCenter.x, ptCenter.y, ptCenter.z);
      uvs.push(0.5, 0.5);
      const q0 = new T.Vector3(pos[ringStartIdx * 3], pos[ringStartIdx * 3 + 1], pos[ringStartIdx * 3 + 2]);
      const q1 = new T.Vector3(pos[(ringStartIdx + 1) * 3], pos[(ringStartIdx + 1) * 3 + 1], pos[(ringStartIdx + 1) * 3 + 2]);
      const capN = new T.Vector3().subVectors(q0, ptCenter).cross(new T.Vector3().subVectors(q1, ptCenter));
      const flipCap = capN.dot(outwardDir) < 0;
      for (let j = 0; j < radialSegs; j++) {
        if (!flipCap) idx.push(cIdx, ringStartIdx + j, ringStartIdx + j + 1);
        else idx.push(cIdx, ringStartIdx + j + 1, ringStartIdx + j);
      }
    };
    if (capStart) addCap(0, crv.getPointAt(0), crv.getTangentAt(0).clone().negate());
    if (capEnd) addCap(tubularSegs * ringStride, crv.getPointAt(1), crv.getTangentAt(1));

    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mesh(g, mat, parentG, true, true);
    return { mesh: m, curve: crv, rFn };
  }

  function makeGroundedCobble(parentG, mat, cx, cz, rx, ry, rz, yaw, seedK = 1) {
    const g = new T.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n1 = Math.sin(vx * 3.1 + seedK) * Math.cos(vz * 2.7 - seedK) * 0.14;
      const n2 = Math.cos(vy * 4.2 + vx * 2.3 + seedK * 1.7) * 0.08;
      const x = vx * rx * (1 + n1 + n2);
      const z = vz * rz * (1 - n1 * 0.7 + n2);
      const rawY = vy * ry * (1 + n2 * 0.6) + ry * 0.42;
      const y = Math.max(0, rawY);
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    const m = mesh(g, mat, parentG, true, true);
    m.position.set(cx, 0, cz);
    m.rotation.y = yaw;
    return m;
  }

  // 4. 英雄树种（古银杏 / 神社苍松 / 枯死老树）— v7.0 主场景同源双层融合蓬松冠 + 可脱落再生 3D 外缘叶
  function buildHeroTrees(parent, opts = {}) {
    const variant = opts.variant || 'ginkgo';
    const weathering = opts.weathering ?? 0.35;
    const seed = opts.seed ?? 101;
    const rn = HKP.makeRng(seed * 733 + variant.length * 41);
    const tier = (weathering < 0.12 ? 0 : weathering < 0.45 ? 1 : weathering < 0.78 ? 2 : 3);
    const root = HKP.createPropRoot(parent, opts, 'prop_heroTrees_' + variant, 'foliage_erosion/heroTrees');
    const trunkG = group(root, 0, 0, 0);
    const canopyG = group(root, 0, 0, 0);
    const detailG = group(root, 0, 0, 0);

    const _barkMatCache = _getHeroCoreMat._barkCache || (_getHeroCoreMat._barkCache = new Map());
    const makeBarkMat = (species, tintHex, darkShift = 0) => {
      const tex = getHeroBarkTex(species);
      const c = new T.Color(tintHex);
      if (darkShift !== 0) c.offsetHSL(0, -weathering * 0.06, darkShift);
      const bKey = `${species}|${c.getHex()}`;
      if (_barkMatCache.has(bKey)) return _barkMatCache.get(bKey);
      const mat = HKP.makeToonMat({
        color: c,
        map: tex,
        gradientMap: toonRamp,
        unique: true,
      });
      // 铁律：树干/主枝/细梢必须与树冠/树叶共享同一套 GPU 风场着色器（aSway 权重一一锁死，绝不允许叶动枝不动！）
      _injectVineWindShader(mat, true, false, false, false);
      _barkMatCache.set(bKey, mat);
      return mat;
    };

    const mossCardMat = HKP.makeToonMat({
      color: 0xffffff,
      map: getHeroFoliageTex('moss'),
      alphaTest: 0.38,
      side: T.DoubleSide,
      gradientMap: toonRamp,
    });

    const buildTreeLeafMesh = (leafAcc, matBundle, parentG) => {
      if (!leafAcc.pos.length) return null;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(leafAcc.pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(leafAcc.uv, 2));
      geo.setAttribute('color', new T.Float32BufferAttribute(leafAcc.col, 3));
      geo.setAttribute('aSway', new T.Float32BufferAttribute(leafAcc.sway, 3));
      geo.setAttribute('aPivot', new T.Float32BufferAttribute(leafAcc.pivot, 3));
      geo.setAttribute('aDrop', new T.Float32BufferAttribute(leafAcc.drop, 3));
      geo.setIndex(leafAcc.idx);
      geo.computeVertexNormals();
      const nAttr = geo.attributes.normal;
      for (let i = 0; i < nAttr.count; i++) {
        let nx = nAttr.getX(i), ny = nAttr.getY(i) + 0.55, nz = nAttr.getZ(i);
        const len = Math.hypot(nx, ny, nz) || 1;
        nAttr.setXYZ(i, nx / len, ny / len, nz / len);
      }
      nAttr.needsUpdate = true;
      const m = mesh(geo, matBundle.mat, parentG, true, true);
      m.customDepthMaterial = matBundle.depthMat;
      return m;
    };

    const buildTreeRootMound = (rBase, isDead = false) => {
      const soilMat = _wMat('mat_tree_soil', isDead ? 0x665e52 : 0x5b4f41, weathering, {
        roughness: 0.96, metalness: 0, rustWeight: 0, mossWeight: isDead ? 0.15 : 0.35, stainWeight: 0.1, seed: seed + 9
      });
      // 高分段柔缓低矮腐殖土丘（24 环向分段平滑贴地，彻底告别低模八边形硬边土饼！）
      const moundG = _buildOrganicMoundGeo(rBase * 2.15, rBase * 0.18, rBase * 2.08, rn, 3, 10);
      mesh(moundG, soilMat, detailG, false, true);
      if (tier >= 1 && !isDead) {
        const mossMoundMat = _wMat('mat_tree_moss_mound', 0x54783a, weathering * 0.5, {
          roughness: 0.92, metalness: 0, rustWeight: 0, mossWeight: 0.4, stainWeight: 0.05, seed: seed + 15
        });
        const mmG = _buildOrganicMoundGeo(rBase * 1.35, rBase * 0.11, rBase * 1.28, rn, 2, 8);
        const mm = mesh(mmG, mossMoundMat, detailG, false, true);
        mm.position.set(rBase * 0.48, 0.003, -rBase * 0.32);
      }
    };

    const pushButtressRootsToAcc = (stemAcc, rBase, count) => {
      for (let r = 0; r < count; r++) {
        const a = (r / count) * TAU + (rn() - 0.5) * 0.40;
        const len = rBase * (2.0 + rn() * 0.95);
        const startH = rBase * (0.95 + rn() * 0.45);
        const curveSign = rn() > 0.5 ? 1 : -1;
        const midA = a + curveSign * (0.22 + rn() * 0.18);
        const endA = a + curveSign * (0.12 + rn() * 0.22);
        const rRad0 = rBase * (0.40 + rn() * 0.08);
        const crv = new T.CatmullRomCurve3([
          new T.Vector3(Math.cos(a) * rBase * 0.24, startH, Math.sin(a) * rBase * 0.24),
          new T.Vector3(Math.cos(a) * rBase * 0.88, rBase * 0.28, Math.sin(a) * rBase * 0.88),
          new T.Vector3(Math.cos(midA) * len * 0.62, rBase * 0.12, Math.sin(midA) * len * 0.62),
          new T.Vector3(Math.cos(endA) * len, 0.010, Math.sin(endA) * len),
        ]);
        _pushTaperedTube(stemAcc, crv, 6, 4, u => rRad0 * Math.pow(1 - u, 0.72) + 0.016, () => 0, 2.2, true);
      }
    };

    const pickLeafDropParams = (isDry, isOuter) => {
      // Healthy leaves only detach under extreme gusts/typhoon-grade storm (>=0.85);
      // ordinary breeze/windy weather must never strip a whole crown.
      if (tier >= 3) {
        // 废土态仅在极强阵风(>=0.88)时少量凋零且极慢再生
        if (rn() < (isOuter ? 0.30 : 0.16)) return [0.88 + rn() * 0.16, 42.0 + rn() * 22.0, rn()];
        return [0, 0, 0];
      }
      const dropChance = isDry ? 0.32 : isOuter ? (0.10 + weathering * 0.08) : 0.04;
      if (rn() < dropChance) {
        return [isDry ? (0.86 + rn() * 0.12) : (0.85 + rn() * 0.13), 16.0 + rn() * 14.0, rn()];
      }
      return [0, 0, 0];
    };

    const fallingLeaves = [];
    const treeColliders = [];
    // 记录精准 3D 树干/主枝/侧枝胶囊碰撞体（与主场景 Physics3D 及角色/鸟类栖息碰撞 100% 同源对齐）
    function recordCurveColliders(crv, rFn, segN, tag) {
      if (!crv) return;
      const n = Math.max(1, segN | 0);
      for (let i = 0; i < n; i++) {
        const u0 = i / n, u1 = (i + 1) / n;
        const p0 = crv.getPoint(u0), p1 = crv.getPoint(u1);
        const r0 = typeof rFn === 'function' ? rFn(u0) : Number(rFn || 0.04);
        const r1 = typeof rFn === 'function' ? rFn(u1) : Number(rFn || 0.04);
        const rad = Math.max(0.015, (r0 + r1) * 0.52);
        if (tag === 'branch' && rad < 0.018) continue;
        if (p0.distanceToSquared(p1) < 1e-5) continue;
        treeColliders.push({
          type: 'capsule',
          tag,
          a: [+p0.x.toFixed(4), +p0.y.toFixed(4), +p0.z.toFixed(4)],
          b: [+p1.x.toFixed(4), +p1.y.toFixed(4), +p1.z.toFixed(4)],
          radius: +rad.toFixed(4),
        });
      }
    }

    // 真实树种专属 3D 落叶几何（直接建在 XZ 水平面 + 微卷立体曲率，彻底告别粗糙五边形纸片与竖插地面鲨鱼鳍！）
    function createSpeciesLeafGeo(sp) {
      const pos = [];
      const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
        pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      };
      if (sp === 'ginkgo') {
        // 真实双裂银杏扇叶 + 细叶柄（XZ 平面，边缘微翘）
        const s = 0.062;
        pushTri(-s*0.04, 0, -s*0.55,  s*0.04, 0, -s*0.55,  0, 0.002, -s*0.10);
        const fanPts = [
          [-0.82, 0.34, 0.008], [-0.58, 0.72, 0.012], [-0.22, 0.88, 0.009],
          [ 0.00, 0.54, 0.004], // 银杏标志性中央 V 形缺刻！
          [ 0.22, 0.88, 0.009], [ 0.58, 0.72, 0.012], [ 0.82, 0.34, 0.008],
        ];
        for (let i = 0; i < fanPts.length - 1; i++) {
          const a = fanPts[i], b = fanPts[i + 1];
          pushTri(0, 0.001, -s*0.12, a[0]*s, a[2], a[1]*s, b[0]*s, b[2], b[1]*s);
        }
      } else if (sp === 'maple' || sp === 'autumnMaple') {
        // 真实五裂尖叶日本红枫（イロハモミジ）+ 细叶柄
        const s = 0.068;
        pushTri(-s*0.035, 0, -s*0.52, s*0.035, 0, -s*0.52, 0, 0.002, -s*0.05);
        const lobes = [
          { ang: -1.95, len: 0.48, w: 0.14 },
          { ang: -1.05, len: 0.82, w: 0.18 },
          { ang:  0.00, len: 1.00, w: 0.21 },
          { ang:  1.05, len: 0.82, w: 0.18 },
          { ang:  1.95, len: 0.48, w: 0.14 },
        ];
        for (const lb of lobes) {
          const ca = Math.sin(lb.ang), sa = Math.cos(lb.ang);
          const px = Math.cos(lb.ang), pz = -Math.sin(lb.ang);
          const tipX = ca * lb.len * s, tipZ = sa * lb.len * s;
          const midX = ca * lb.len * 0.45 * s, midZ = sa * lb.len * 0.45 * s;
          const curl = 0.007 + lb.len * 0.006;
          pushTri(0, 0.001, 0, midX - px*lb.w*s, 0.004, midZ - pz*lb.w*s, tipX, curl, tipZ);
          pushTri(0, 0.001, 0, tipX, curl, tipZ, midX + px*lb.w*s, 0.004, midZ + pz*lb.w*s);
        }
      } else if (sp === 'sakura') {
        // 真实樱花缺刻心形花瓣（微杯状柔弧）
        const s = 0.048;
        const pts = [
          [-0.42, 0.25, 0.005], [-0.46, 0.72, 0.009], [-0.18, 0.96, 0.011],
          [ 0.00, 0.74, 0.007], // 樱瓣顶端标志性小缺口
          [ 0.18, 0.96, 0.011], [ 0.46, 0.72, 0.009], [ 0.42, 0.25, 0.005],
        ];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          pushTri(0, 0.001, -s*0.25, a[0]*s, a[2], a[1]*s, b[0]*s, b[2], b[1]*s);
        }
      } else if (sp === 'pine') {
        // 真实三针扇形松针束
        const s = 0.075;
        for (const a of [-0.28, 0, 0.28]) {
          const dx = Math.sin(a), dz = Math.cos(a);
          const px = dz * 0.005, pz = -dx * 0.005;
          pushTri(-px, 0.001, -pz, px, 0.001, pz, dx*s, 0.006, dz*s);
        }
      } else {
        // 枯树微卷枯叶
        const s = 0.058;
        pushTri(0, 0.001, -s*0.45, -s*0.38, 0.009, s*0.05, 0, 0.004, s*0.55);
        pushTri(0, 0.001, -s*0.45, 0, 0.004, s*0.55, s*0.36, 0.011, s*0.10);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }

    if (variant === 'ginkgo') {
      // ==================== 1. 古银杏（v8.0 主场景同源手绘切面蓬松冠 + 纯3D可脱落再生银杏扇叶 + 高耸立体神社轮廓） ====================
      const barkMat = makeBarkMat('ginkgo', tier >= 2 ? 0xc8bfb4 : 0xdccfc2, -weathering * 0.04);
      const H = 4.25 + rn() * 0.45;
      const rBase = 0.23 + rn() * 0.03;
      const leanX = (rn() - 0.5) * 0.18, leanZ = (rn() - 0.5) * 0.16;
      const forkH = H * (0.39 + rn() * 0.04);

      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const coreAcc = { pos: [], norm: [], col: [], sway: [] };
      const leafAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      // L0 主干 + 粗壮板根 + 有机腐殖土丘
      const trunkCrv = new T.CatmullRomCurve3([
        new T.Vector3(0, 0, 0),
        new T.Vector3(leanX * 0.35, forkH * 0.36, leanZ * 0.35),
        new T.Vector3(leanX * 0.78, forkH * 0.72, leanZ * 0.76),
        new T.Vector3(leanX, forkH, leanZ),
      ]);
      const rTrunkFn = u => rBase * (0.28 * Math.pow(1 - u, 2.5) + 0.86 * (1 - u * 0.34));
      const trunkSwayFn = u => u * u * 0.07;
      _pushTaperedTube(stemAcc, trunkCrv, 10, 8, rTrunkFn, trunkSwayFn, 2.6, true);
      recordCurveColliders(trunkCrv, rTrunkFn, 4, 'trunk');
      pushButtressRootsToAcc(stemAcc, rBase, 5);
      buildTreeRootMound(rBase, false);

      // 7 阶同源手绘色板（核心切面云团与外缘 3D 银杏扇叶 100% 共享，完美融合！）
      const ginkgoPal = (tier === 0
        ? [0x587624, 0x74962c, 0x94b434, 0xb8cc3c, 0xd8dc44, 0xf0e056, 0xfff082]
        : tier === 1
          ? [0x7c4a12, 0x9e6216, 0xc07e1a, 0xdc9c20, 0xefb82c, 0xf9d44a, 0xffe97e]
          : tier === 2
            ? [0x683810, 0x864c16, 0xa8641a, 0xc68020, 0xdc9a28, 0xecb63a, 0xf6cf5e]
            : [0x4c2c14, 0x623b1a, 0x7a4c20, 0x926026, 0xa8742e, 0xbc8a38, 0xcfa04c]
      ).map(c => new T.Color(c));

      const boughCount = 5 + (rn() > 0.45 ? 1 : 0);
      const deadBoughIdx = tier >= 3 ? Math.floor(1 + rn() * (boughCount - 1)) : (tier === 2 ? boughCount - 1 : -1);
      const leafDensityMul = tier === 0 ? 1.0 : tier === 1 ? 0.94 : tier === 2 ? 0.68 : 0.38;
      const lobeScale = tier >= 3 ? 0.68 : tier === 2 ? 0.88 : 1.0;

      const emitGinkgoCluster = (cx, cy, cz, rx, ry, rz, shade, bW, lCount, lpLobe, twigN) => {
        _pushHeroCanopyCluster(coreAcc, leafAcc, cx, cy, cz, rx * lobeScale, ry * lobeScale, rz * lobeScale, shade, ginkgoPal, {
          rn, species: 'ginkgo', branchW: bW,
          lobeCount: lCount,
          leafPerLobe: Math.max(6, Math.round(lpLobe * leafDensityMul)),
          leafSizeMin: 0.12, leafSizeMax: 0.21,
          pickDropFn: pickLeafDropParams,
          isDryProb: tier >= 3 ? 0.72 : tier === 2 ? 0.26 : 0.04,
          stemAcc,
          sproutTwigs: tier >= 3 ? Math.max(1, Math.floor((twigN || 2) * 0.5)) : (twigN || 2),
        });
      };

      // L1: 5~6 根高耸升腾主枝（1 根中心挺拔主顶 + 4~5 根错落高低侧展枝 -> 雄伟高耸的神社古银杏轮廓，绝非扁伞！）
      for (let b = 0; b < boughCount; b++) {
        const isCenterTop = (b === 0);
        const startU = isCenterTop ? 0.96 : (0.72 + (b / boughCount) * 0.24);
        const p0 = trunkCrv.getPoint(startU);
        const baseSway = trunkSwayFn(startU);
        const ba = (b / (boughCount - 1 || 1)) * TAU + rn() * 0.42;
        const isBrokenDead = (b === deadBoughIdx);
        const reach = isCenterTop ? (0.24 + rn() * 0.16) : (0.76 + rn() * 0.28) * (isBrokenDead && tier >= 3 ? 0.62 : 1.0);
        const topY = isCenterTop ? (H * 1.04) : (H * (0.68 + (b % 2) * 0.14 + rn() * 0.07) * (isBrokenDead && tier >= 3 ? 0.80 : 1.0));
        const rStart = rTrunkFn(startU) * (isCenterTop ? 0.58 : 0.48);

        const bCrv = new T.CatmullRomCurve3([
          p0.clone().add(new T.Vector3(0, -0.04, 0)),
          new T.Vector3(p0.x + Math.cos(ba) * reach * 0.42, p0.y + (topY - p0.y) * 0.48, p0.z + Math.sin(ba) * reach * 0.42),
          new T.Vector3(p0.x + Math.cos(ba + 0.15) * reach * 0.78, p0.y + (topY - p0.y) * 0.84, p0.z + Math.sin(ba + 0.15) * reach * 0.78),
          new T.Vector3(p0.x + Math.cos(ba + 0.20) * reach, topY, p0.z + Math.sin(ba + 0.20) * reach),
        ]);
        const bSwayFn = u => baseSway + u * 0.22;
        const rBFn = u => rStart * Math.pow(1 - u, 0.76) + (isBrokenDead && tier >= 3 ? 0.036 : 0.022);
        _pushTaperedTube(stemAcc, bCrv, 8, 5, rBFn, bSwayFn, 2.4, true);
        recordCurveColliders(bCrv, rBFn, 3, 'bough');

        if (isBrokenDead && tier >= 2) {
          _pushDeadSnagBranchTree(stemAcc, leafAcc, bCrv, rBFn, bSwayFn, ginkgoPal, {
            rn, species: 'ginkgo', pickDropFn: pickLeafDropParams, keepWitheredTuft: tier === 2
          });
          continue;
        }

        // 主枝顶端蓬松多子团冠簇（立体高耸 ry/rx ≈ 0.82）
        if (!isBrokenDead) {
          const bTip = bCrv.getPoint(0.95);
          const rx = (isCenterTop ? 0.82 : 0.68) + rn() * 0.12;
          const ry = rx * (isCenterTop ? 0.88 : 0.78 + rn() * 0.10);
          const rz = rx * (0.90 + rn() * 0.14);
          emitGinkgoCluster(bTip.x, bTip.y + ry * 0.22, bTip.z, rx, ry, rz, isCenterTop ? 4 : (b % 2 === 0 ? 4 : 3), bSwayFn(0.95), 7, 34, 3);
        }

        // L2: 每根主枝分出 3~4 根二级分枝 + L3 真实细梢 + 交叠小云团簇
        const subN = isCenterTop ? 4 : 3;
        for (let s = 0; s < subN; s++) {
          const su = 0.28 + (s / Math.max(1, subN - 1)) * 0.60 + (rn() - 0.5) * 0.04;
          const sp0 = bCrv.getPoint(clamp(su, 0.24, 0.92));
          const sBaseSway = bSwayFn(su);
          const sa = ba + (s % 2 === 0 ? 1 : -1) * (0.58 + rn() * 0.45) + (isCenterTop ? s * 1.52 : 0);
          const sLen = 0.52 + rn() * 0.28;
          const sRise = 0.26 + rn() * 0.30;
          const sCrv = new T.CatmullRomCurve3([
            sp0,
            new T.Vector3(sp0.x + Math.cos(sa) * sLen * 0.52, sp0.y + sRise * 0.52, sp0.z + Math.sin(sa) * sLen * 0.52),
            new T.Vector3(sp0.x + Math.cos(sa + 0.14) * sLen, sp0.y + sRise, sp0.z + Math.sin(sa + 0.14) * sLen),
          ]);
          const sSwayFn = u => sBaseSway + u * 0.24;
          const rSFn = u => rBFn(su) * 0.64 * Math.pow(1 - u, 0.78) + 0.011;
          _pushTaperedTube(stemAcc, sCrv, 5, 4, rSFn, sSwayFn, 2.2, true);
          recordCurveColliders(sCrv, rSFn, 2, 'branch');

          for (let t = 0; t < 2; t++) {
            const tu = 0.42 + t * 0.34;
            const tp0 = sCrv.getPoint(tu);
            const ta = sa + (t === 0 ? 0.52 : -0.52);
            const tCrv = new T.CatmullRomCurve3([
              tp0,
              new T.Vector3(tp0.x + Math.cos(ta) * 0.26, tp0.y + 0.15, tp0.z + Math.sin(ta) * 0.26),
            ]);
            _pushTaperedTube(stemAcc, tCrv, 3, 3, u => 0.013 * (1 - u * 0.6), u => sSwayFn(tu) + u * 0.18, 1.6, true);
          }

          if (!isBrokenDead && !(tier >= 3 && s % 2 === 1)) {
            const sTip = sCrv.getPoint(0.92);
            const srx = 0.52 + rn() * 0.14;
            const sry = srx * (0.76 + rn() * 0.12);
            const srz = srx * (0.88 + rn() * 0.16);
            const shadeTier = sTip.y > H * 0.85 ? 4 : sTip.y > H * 0.64 ? 3 : 2;
            emitGinkgoCluster(sTip.x, sTip.y + sry * 0.18, sTip.z, srx, sry, srz, shadeTier, sSwayFn(0.92), 5, 26, 2);
          }
        }
      }

      _buildTubeAccMesh(stemAcc, barkMat, trunkG, true);
      _buildHeroCoreMesh(coreAcc, 'ginkgo', canopyG);
      _buildHero3DLeafMesh(leafAcc, 'ginkgo', canopyG);

      if (tier >= 1) {
        const mCount = tier >= 2 ? 4 : 2;
        for (let m = 0; m < mCount; m++) {
          const u = 0.12 + m * 0.14 + rn() * 0.05;
          const pt = trunkCrv.getPoint(u);
          const tr = rTrunkFn(u);
          const ma = 1.6 + m * 1.1 + rn() * 0.5;
          const mp = mesh(new T.PlaneGeometry(0.20 + rn() * 0.10, 0.24 + rn() * 0.10), mossCardMat, detailG, false, true);
          mp.position.set(pt.x + Math.cos(ma) * (tr + 0.012), pt.y, pt.z + Math.sin(ma) * (tr + 0.012));
          mp.lookAt(pt.x + Math.cos(ma) * 2, pt.y + 0.12, pt.z + Math.sin(ma) * 2);
        }
      }
      if (tier >= 3) {
        const deadVineMat = makeBarkMat('deadTree', 0x766c5e, -0.06);
        const vPts = [];
        for (let v = 0; v <= 10; v++) {
          const vu = 0.05 + (v / 10) * 0.78;
          const vp = trunkCrv.getPoint(vu);
          const vr = rTrunkFn(vu) + 0.012;
          const va = v * 0.85 + seed;
          vPts.push([vp.x + Math.cos(va) * vr, vp.y, vp.z + Math.sin(va) * vr]);
        }
        buildOrganicTube(detailG, deadVineMat, vPts, 0.014, 0.005, 16, 5);
      }

      const leafPalette = tier === 0 ? [0xd6dc54, 0xf2cb3e, 0xe2b632] : tier <= 2 ? [0xf8ca34, 0xeba422, 0xffe26a] : [0x9c6c2c, 0x7c5024, 0xb88634];
      const leafMats = leafPalette.map((hx, idx) => _wMat('mat_ginkgo_lf_' + idx, hx, weathering * 0.3, {
        roughness: 0.65, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.03, side: T.DoubleSide, seed: seed + idx * 13
      }));
      const leafGeo = createSpeciesLeafGeo('ginkgo');
      const leafN = tier === 0 ? 22 : tier === 1 ? 52 : tier === 2 ? 88 : 112;
      for (let l = 0; l < leafN; l++) {
        const a = rn() * TAU;
        const d = rBase * 1.3 + Math.pow(rn(), 0.78) * 1.60;
        const lf = mesh(leafGeo, leafMats[l % leafMats.length], detailG, false, true);
        const sc = 0.80 + rn() * 0.65;
        lf.scale.set(sc, sc, sc);
        lf.position.set(Math.cos(a) * d, 0.008 + rn() * 0.008, Math.sin(a) * d);
        lf.rotation.set((rn() - 0.5) * 0.10, rn() * TAU, (rn() - 0.5) * 0.10);
      }
      for (let f = 0; f < 24; f++) {
        const lf = mesh(leafGeo, leafMats[f % leafMats.length], detailG, false, false);
        lf.visible = false;
        fallingLeaves.push({ mesh: lf, vx: 0, vy: 0, vz: 0, life: 0, spin: 0, groundY: 0.010 + rn() * 0.008 });
      }

    } else if (variant === 'pine') {
      // ==================== 2. 神社苍松（v8.0 10层螺旋苍劲枝干 + 主场景同源手绘切面松云 + 纯3D可脱落针叶簇） ====================
      const barkMat = makeBarkMat('pine', tier >= 2 ? 0xc2b6a8 : 0xd6c6b8, -weathering * 0.04);
      const H = 3.85 + rn() * 0.40;
      const rBase = 0.21 + rn() * 0.03;
      const dirSign = rn() > 0.5 ? 1 : -1;

      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const coreAcc = { pos: [], norm: [], col: [], sway: [] };
      const leafAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      const trunkCrv = new T.CatmullRomCurve3([
        new T.Vector3(0, 0, 0),
        new T.Vector3(dirSign * 0.20, H * 0.24, 0.08),
        new T.Vector3(dirSign * 0.34, H * 0.54, -0.05),
        new T.Vector3(dirSign * 0.14, H * 0.80, 0.05),
        new T.Vector3(dirSign * 0.20, H * 0.96, 0.02),
      ]);
      const rTrunkFn = u => rBase * (0.28 * Math.pow(1 - u, 2.5) + 0.86 * (1 - u * 0.66));
      const trunkSwayFn = u => u * u * 0.07;
      _pushTaperedTube(stemAcc, trunkCrv, 10, 8, rTrunkFn, trunkSwayFn, 2.8, true);
      recordCurveColliders(trunkCrv, rTrunkFn, 5, 'trunk');
      pushButtressRootsToAcc(stemAcc, rBase, 5);
      buildTreeRootMound(rBase, false);

      const coneMat = _wMat('mat_pinecone', 0x6b4328, weathering, {
        roughness: 0.86, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.1, seed: seed + 33
      });
      const coneGeo = new T.SphereGeometry(0.036, 6, 4);
      coneGeo.scale(0.85, 1.45, 0.85);

      // 7 阶苍松同源色板（深翠松绿 -> 暖阳苔绿，核心与 3D 松针簇完全统一！）
      const pinePal = (tier === 0
        ? [0x143b2a, 0x1e5236, 0x2b6b42, 0x3b844c, 0x509c56, 0x6db462, 0x90cc74]
        : tier === 1
          ? [0x133627, 0x1c4b33, 0x28623e, 0x377a48, 0x4b9152, 0x65a85e, 0x86bf6e]
          : tier === 2
            ? [0x1b3426, 0x264632, 0x345a3a, 0x466e40, 0x5f7f46, 0x7a904e, 0x96a25a]
            : [0x262e22, 0x363e2a, 0x4a4f30, 0x605e34, 0x766c38, 0x8a793e, 0x9e8848]
      ).map(c => new T.Color(c));

      const tierCount = 9 + (rn() > 0.4 ? 1 : 0);
      const leafDensityMul = tier === 0 ? 1.0 : tier === 1 ? 0.94 : tier === 2 ? 0.70 : 0.40;
      const lobeScale = tier >= 3 ? 0.68 : tier === 2 ? 0.88 : 1.0;

      const emitPinePad = (cx, cy, cz, rx, ry, rz, shade, bW, lCount, lpLobe, twigN) => {
        _pushHeroCanopyCluster(coreAcc, leafAcc, cx, cy, cz, rx * lobeScale, ry * lobeScale, rz * lobeScale, shade, pinePal, {
          rn, species: 'pine', branchW: bW,
          lobeCount: lCount,
          leafPerLobe: Math.max(6, Math.round(lpLobe * leafDensityMul)),
          leafSizeMin: 0.125, leafSizeMax: 0.215,
          pickDropFn: pickLeafDropParams,
          isDryProb: tier >= 3 ? 0.65 : tier === 2 ? 0.22 : 0.03,
          stemAcc,
          sproutTwigs: tier >= 3 ? Math.max(1, Math.floor((twigN || 2) * 0.5)) : (twigN || 2),
        });
      };

      // L1: 9~10 层黄金角螺旋苍松主枝 + 3 叉扇形二级托枝 + 立体丰满松云团
      for (let i = 0; i < tierCount; i++) {
        const u = 0.24 + (i / (tierCount - 1)) * 0.72;
        const p0 = trunkCrv.getPoint(u);
        const baseSway = trunkSwayFn(u);
        const ba = i * 2.399 + rn() * 0.34;
        const reach = (1.36 - u * 0.50) * (0.88 + rn() * 0.22);
        const rStart = rTrunkFn(u) * 0.60;
        const isDeadSnag = (tier >= 3 && (i === 0 || i === 3)) || (tier === 2 && i === 0);

        const bCrv = new T.CatmullRomCurve3([
          p0,
          new T.Vector3(p0.x + Math.cos(ba) * reach * 0.44, p0.y - 0.05, p0.z + Math.sin(ba) * reach * 0.44),
          new T.Vector3(p0.x + Math.cos(ba + 0.14) * reach * 0.78, p0.y + 0.03, p0.z + Math.sin(ba + 0.14) * reach * 0.78),
          new T.Vector3(p0.x + Math.cos(ba + 0.18) * reach, p0.y + (isDeadSnag ? -0.10 : 0.16), p0.z + Math.sin(ba + 0.18) * reach),
        ]);
        const bSwayFn = bu => baseSway + bu * 0.22;
        const rBFn = bu => rStart * Math.pow(1 - bu, 0.76) + 0.016;
        _pushTaperedTube(stemAcc, bCrv, 8, 5, rBFn, bSwayFn, 2.4, true);
        recordCurveColliders(bCrv, rBFn, 2, 'bough');

        if (isDeadSnag) {
          _pushDeadSnagBranchTree(stemAcc, leafAcc, bCrv, rBFn, bSwayFn, pinePal, {
            rn, species: 'pine', pickDropFn: pickLeafDropParams, keepWitheredTuft: true
          });
          continue;
        }

        const bTip = bCrv.getPoint(0.95);
        const mainRx = (0.58 - u * 0.12) + rn() * 0.09;
        const shadeTier = u > 0.72 ? 4 : u > 0.45 ? 3 : 2;
        emitPinePad(bTip.x, bTip.y + mainRx * 0.22, bTip.z, mainRx, mainRx * 0.56, mainRx * 0.90, shadeTier, bSwayFn(0.95), 6, 28, 2);

        const subN = 3;
        for (let s = 0; s < subN; s++) {
          const su = 0.34 + (s / (subN - 1)) * 0.54;
          const sp0 = bCrv.getPoint(clamp(su, 0.28, 0.92));
          const sBaseSway = bSwayFn(su);
          const sa = ba + (s === 0 ? -0.68 : s === 1 ? 0.68 : (rn() - 0.5) * 0.32);
          const sl = reach * (0.42 + rn() * 0.16);
          const sCrv = new T.CatmullRomCurve3([
            sp0,
            new T.Vector3(sp0.x + Math.cos(sa) * sl * 0.55, sp0.y + 0.04, sp0.z + Math.sin(sa) * sl * 0.55),
            new T.Vector3(sp0.x + Math.cos(sa) * sl, sp0.y + 0.15, sp0.z + Math.sin(sa) * sl),
          ]);
          const sSwayFn = u2 => sBaseSway + u2 * 0.24;
          const rSFn = u2 => rBFn(su) * 0.62 * (1 - u2 * 0.65) + 0.009;
          _pushTaperedTube(stemAcc, sCrv, 5, 4, rSFn, sSwayFn, 2.0, true);
          recordCurveColliders(sCrv, rSFn, 1, 'branch');

          if (rn() < 0.65) {
            const cp = sCrv.getPoint(0.62);
            const cone = mesh(coneGeo, coneMat, detailG, true, true);
            cone.position.set(cp.x, cp.y - 0.042, cp.z);
            cone.rotation.set((rn() - 0.5) * 0.3, rn() * TAU, (rn() - 0.5) * 0.3);
          }

          if (s < 2 && !(tier >= 3 && s === 1)) {
            const sTip = sCrv.getPoint(0.92);
            const sRx = 0.42 + rn() * 0.09;
            emitPinePad(sTip.x, sTip.y + sRx * 0.20, sTip.z, sRx, sRx * 0.54, sRx * 0.88, Math.max(2, shadeTier - 1), sSwayFn(0.92), 5, 20, 1);
          }
        }
      }

      // 树顶饱满立体苍松主盖
      const crownTip = trunkCrv.getPoint(0.98);
      emitPinePad(crownTip.x, crownTip.y + 0.24, crownTip.z, 0.72, 0.48, 0.68, 4, 0.26, 7, 32, 3);

      _buildTubeAccMesh(stemAcc, barkMat, trunkG, true);
      _buildHeroCoreMesh(coreAcc, 'pine', canopyG);
      _buildHero3DLeafMesh(leafAcc, 'pine', canopyG);

      if (tier >= 2) {
        for (let m = 0; m < 4; m++) {
          const u = 0.14 + m * 0.16;
          const pt = trunkCrv.getPoint(u);
          const tr = rTrunkFn(u);
          const ma = m * 1.6 + 0.8;
          const mp = mesh(new T.PlaneGeometry(0.18, 0.22), mossCardMat, detailG, false, true);
          mp.position.set(pt.x + Math.cos(ma) * (tr + 0.012), pt.y, pt.z + Math.sin(ma) * (tr + 0.012));
          mp.lookAt(pt.x + Math.cos(ma) * 2, pt.y + 0.1, pt.z + Math.sin(ma) * 2);
        }
      }
      const needleMat = _wMat('mat_pine_drop', tier >= 2 ? 0x7c6e3c : 0x4c6e34, 0.3, { roughness: 0.8, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0, side: T.DoubleSide });
      const needleGeo = createSpeciesLeafGeo('pine');
      const groundPineN = tier === 0 ? 18 : tier === 1 ? 36 : 64;
      for (let l = 0; l < groundPineN; l++) {
        const a = rn() * TAU, d = rBase * 1.4 + Math.pow(rn(), 0.78) * 1.55;
        const nd = mesh(needleGeo, needleMat, detailG, false, true);
        const sc = 0.85 + rn() * 0.60;
        nd.scale.set(sc, sc, sc);
        nd.position.set(Math.cos(a) * d, 0.008 + rn() * 0.007, Math.sin(a) * d);
        nd.rotation.set((rn() - 0.5) * 0.08, rn() * TAU, (rn() - 0.5) * 0.08);
      }
      for (let f = 0; f < 20; f++) {
        const nd = mesh(needleGeo, needleMat, detailG, false, false);
        nd.visible = false;
        fallingLeaves.push({ mesh: nd, vx: 0, vy: 0, vz: 0, life: 0, spin: 0, groundY: 0.010 + rn() * 0.007 });
      }

    } else if (variant === 'sakura') {
      // ==================== 3. 日式古樱树（L0主干 -> 5根L1主枝含中央主顶枝 -> 15根L2次枝 -> 30根L3细梢，100%全枝实锚零悬空！） ====================
      const barkMat = makeBarkMat('sakura', tier >= 2 ? 0xaba09c : 0xc2b4b0, -weathering * 0.04);
      const H = 3.75 + rn() * 0.30;
      const rBase = 0.24 + rn() * 0.025;
      const leanSign = rn() > 0.5 ? 1 : -1;
      const forkH = H * (0.38 + rn() * 0.04);

      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const coreAcc = { pos: [], norm: [], col: [], sway: [] };
      const leafAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      // L0 连贯古樱主干
      const trunkCrv = new T.CatmullRomCurve3([
        new T.Vector3(0, 0, 0),
        new T.Vector3(leanSign * 0.14, forkH * 0.36, 0.06),
        new T.Vector3(leanSign * 0.28, forkH * 0.72, -0.03),
        new T.Vector3(leanSign * 0.38, forkH, -0.04),
      ]);
      const rTrunkFn = u => rBase * (0.34 * Math.pow(1 - u, 2.6) + 0.78 * (1 - u * 0.34));
      const trunkTopR = rTrunkFn(1.0);
      const trunkSwayFn = u => u * u * 0.045;
      _pushTaperedTube(stemAcc, trunkCrv, 10, 8, rTrunkFn, trunkSwayFn, 2.6, true);
      recordCurveColliders(trunkCrv, rTrunkFn, 4, 'trunk');
      pushButtressRootsToAcc(stemAcc, rBase, 6);
      buildTreeRootMound(rBase, false);

      const sakuraPal = (tier === 0
        ? [0xc07a94, 0xd896ae, 0xebb6c8, 0xf6d2de, 0xfce4ec, 0xfff2f6, 0xffffff]
        : tier === 1
          ? [0xb6768e, 0xd092aa, 0xe6b4c4, 0xf4ceda, 0xfae2ea, 0xfff0f5, 0xfdf5f7]
          : tier === 2
            ? [0x587842, 0x729050, 0x90a85e, 0xc898aa, 0xe2b8c6, 0xf2d4de, 0x8e7c58]
            : [0x503e32, 0x66503e, 0x7c644c, 0x947a5c, 0xa88e6c, 0xbca482, 0xceb89a]
      ).map(c => new T.Color(c));

      const leafDensityMul = tier === 0 ? 1.0 : tier === 1 ? 0.90 : tier === 2 ? 0.64 : 0.32;
      const lobeScale = tier >= 3 ? 0.62 : tier === 2 ? 0.82 : 1.0;

      // 轻盈小尺度分簇樱云（必须挂载在真实 L2/L3 枝梢点上，严禁脱离枝干凭空生成！）
      const emitSakuraTuft = (pt, rx, ry, rz, shade, bW, lCount, lpLobe) => {
        _pushHeroCanopyCluster(coreAcc, leafAcc, pt.x, pt.y + ry * 0.12, pt.z, rx * 0.62 * lobeScale, ry * 0.62 * lobeScale, rz * 0.62 * lobeScale, shade, sakuraPal, {
          rn, species: 'sakura', branchW: bW, lobeCount: lCount,
          leafPerLobe: Math.max(8, Math.round(lpLobe * leafDensityMul)),
          leafSizeMin: 0.135, leafSizeMax: 0.225,
          pickDropFn: pickLeafDropParams,
          isDryProb: tier >= 3 ? 0.72 : 0.05,
          stemAcc, sproutTwigs: 0,
        });
      };

      const forkTan = trunkCrv.getTangent(0.95).normalize();
      // L1: 5 根大跨度 Y 字古樱主枝（前 4 根外展撑开宽阔樱伞，第 5 根为中央上扬主顶枝——彻底消除顶冠悬空！）
      const boughConfigs = [
        { ang: (leanSign > 0 ? 0.18 : Math.PI - 0.18) + (rn() - 0.5) * 0.22, reach: 1.92, rise: 1.52, rRatio: 0.76, isLeader: false },
        { ang: (leanSign > 0 ? 1.38 : Math.PI - 1.38) + (rn() - 0.5) * 0.22, reach: 1.72, rise: 1.66, rRatio: 0.70, isLeader: false },
        { ang: (leanSign > 0 ? -1.18 : Math.PI + 1.18) + (rn() - 0.5) * 0.22, reach: 1.66, rise: 1.44, rRatio: 0.66, isLeader: false },
        { ang: (leanSign > 0 ? 2.75 : -0.38) + (rn() - 0.5) * 0.22, reach: 1.48, rise: 1.52, rRatio: 0.62, isLeader: false },
        { ang: (leanSign > 0 ? 0.55 : Math.PI - 0.55) + (rn() - 0.5) * 0.35, reach: 0.62, rise: 2.02, rRatio: 0.68, isLeader: true },
      ];
      const deadIdx = tier >= 3 ? 3 : (tier === 2 ? 2 : -1);

      for (let b = 0; b < boughConfigs.length; b++) {
        const cfg = boughConfigs[b];
        const startU = cfg.isLeader ? 0.96 : (0.86 + (b % 2) * 0.09);
        const p0 = trunkCrv.getPoint(startU).clone().add(new T.Vector3(0, -0.05, 0));
        const baseSway = trunkSwayFn(startU);
        const isBrokenDead = (b === deadIdx);
        const reach = cfg.reach * (isBrokenDead && tier >= 3 ? 0.68 : 1.0);
        const ca = Math.cos(cfg.ang), sa = Math.sin(cfg.ang);

        const p1 = p0.clone().addScaledVector(forkTan, 0.42).add(new T.Vector3(ca * reach * 0.28, cfg.rise * 0.34, sa * reach * 0.28));
        const p2 = new T.Vector3(p0.x + ca * reach * 0.68, p0.y + cfg.rise * 0.84, p0.z + sa * reach * 0.68);
        const p3 = new T.Vector3(p0.x + ca * reach, p0.y + cfg.rise, p0.z + sa * reach);
        const bCrv = new T.CatmullRomCurve3([p0, p1, p2, p3]);
        const bSwayFn = u => baseSway + u * 0.20;
        const rBFn = u => trunkTopR * cfg.rRatio * Math.pow(1 - u, 0.72) + 0.015;
        _pushTaperedTube(stemAcc, bCrv, 8, 5, rBFn, bSwayFn, 2.4, true);
        recordCurveColliders(bCrv, rBFn, 3, 'bough');

        if (isBrokenDead && tier >= 2) {
          _pushDeadSnagBranchTree(stemAcc, leafAcc, bCrv, rBFn, bSwayFn, sakuraPal, {
            rn, species: 'sakura', pickDropFn: pickLeafDropParams, keepWitheredTuft: tier === 2
          });
          continue;
        }

        // L2: 每根 L1 主枝分出 3 根优美二次侧枝（清晰可见的丰富树枝骨架！）
        const subUs = [0.42, 0.68, 0.90];
        for (let sb = 0; sb < subUs.length; sb++) {
          const su = subUs[sb];
          const sp0 = bCrv.getPoint(su);
          const sTang = bCrv.getTangent(su).normalize();
          const sAng = cfg.ang + (sb === 0 ? 0.68 : sb === 1 ? -0.64 : (rn() > 0.5 ? 0.42 : -0.42)) + (rn() - 0.5) * 0.22;
          const sReach = (cfg.isLeader ? 0.62 : 0.76) * (1 - sb * 0.12) + rn() * 0.18;
          const sRise = (cfg.isLeader ? 0.36 : 0.28) + rn() * 0.14;
          const sp1 = sp0.clone().addScaledVector(sTang, 0.18).add(new T.Vector3(Math.cos(sAng) * sReach * 0.48, sRise * 0.62, Math.sin(sAng) * sReach * 0.48));
          const sp2 = sp0.clone().add(new T.Vector3(Math.cos(sAng) * sReach, sRise, Math.sin(sAng) * sReach));
          const sCrv = new T.CatmullRomCurve3([sp0, sp1, sp2]);
          const sSway = u => bSwayFn(su) + u * 0.16;
          const rSFn = u => rBFn(su) * 0.66 * (1 - u * 0.65) + 0.008;
          _pushTaperedTube(stemAcc, sCrv, 5, 4, rSFn, sSway, 1.8, true);
          recordCurveColliders(sCrv, rSFn, 2, 'branch');

          // L3: 每根 L2 次枝再分叉出 2 根纤细三级花梢（彻底告别光秃秃大粗棍！）
          for (let tb = 0; tb < 2; tb++) {
            const tu = tb === 0 ? 0.55 : 0.92;
            const tp0 = sCrv.getPoint(tu);
            const tAng = sAng + (tb === 0 ? -0.58 : 0.52) + (rn() - 0.5) * 0.28;
            const tLen = 0.36 + rn() * 0.18;
            const tp1 = tp0.clone().add(new T.Vector3(Math.cos(tAng) * tLen * 0.55, 0.12 + rn() * 0.08, Math.sin(tAng) * tLen * 0.55));
            const tp2 = tp0.clone().add(new T.Vector3(Math.cos(tAng) * tLen, 0.04 + rn() * 0.12, Math.sin(tAng) * tLen));
            const tCrv = new T.CatmullRomCurve3([tp0, tp1, tp2]);
            const tSway = u => sSway(tu) + u * 0.12;
            _pushTaperedTube(stemAcc, tCrv, 3, 3, u => Math.max(0.003, rSFn(tu) * 0.58 * (1 - u * 0.65)), tSway, 1.2, true);

            // 每一簇花朵都严格挂载在真实 L3 细梢末端！
            const tip = tCrv.getPoint(0.95);
            if (tier < 3 || (b + sb + tb) % 2 === 0) {
              emitSakuraTuft(tip, 0.44 + rn() * 0.12, 0.28 + rn() * 0.08, 0.42 + rn() * 0.10, cfg.isLeader ? 5 : 4, tSway(0.95), 3, 22);
            }
          }

          // L2 枝梢主花簇
          const sEnd = sCrv.getPoint(0.95);
          emitSakuraTuft(sEnd, 0.52 + rn() * 0.10, 0.32 + rn() * 0.08, 0.48 + rn() * 0.10, cfg.isLeader ? 5 : 4, sSway(0.95), 3, 24);
        }

        // L1 主枝末梢花簇（全部锚死在真实 bCrv 末梢！）
        const bEnd = bCrv.getPoint(0.96);
        emitSakuraTuft(bEnd, cfg.isLeader ? 0.68 : 0.56, cfg.isLeader ? 0.42 : 0.34, cfg.isLeader ? 0.64 : 0.52, cfg.isLeader ? 5 : 4, bSwayFn(0.96), 4, 28);
      }

      _buildTubeAccMesh(stemAcc, barkMat, trunkG, true);
      _buildHeroCoreMesh(coreAcc, 'sakura', canopyG);
      _buildHero3DLeafMesh(leafAcc, 'sakura', canopyG);

      // 地面真 3D 缺刻樱花瓣花毯（水平贴地、零五边形粗糙纸片、零竖插！）
      const petalPal = tier <= 1 ? [0xf8d4e0, 0xffeef4, 0xebb6c8] : tier === 2 ? [0xd8b4be, 0x8e864c, 0xa87c58] : [0x7e5e44, 0x624834, 0x947656];
      const petalMats = petalPal.map((hx, idx) => _wMat('mat_sakura_pt_' + idx, hx, weathering * 0.25, {
        roughness: 0.62, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.02, side: T.DoubleSide, seed: seed + idx * 17
      }));
      const petalGeo = createSpeciesLeafGeo('sakura');
      const petalN = tier === 0 ? 48 : tier === 1 ? 88 : tier === 2 ? 75 : 65;
      for (let l = 0; l < petalN; l++) {
        const a = rn() * TAU;
        const d = rBase * 1.2 + Math.pow(rn(), 0.75) * 1.90;
        const lf = mesh(petalGeo, petalMats[l % petalMats.length], detailG, false, true);
        const sc = 0.80 + rn() * 0.70;
        lf.scale.set(sc, sc, sc);
        lf.position.set(Math.cos(a) * d + leanSign * 0.30, 0.008 + rn() * 0.008, Math.sin(a) * d);
        lf.rotation.set((rn() - 0.5) * 0.09, rn() * TAU, (rn() - 0.5) * 0.09);
      }
      for (let f = 0; f < 26; f++) {
        const lf = mesh(petalGeo, petalMats[f % petalMats.length], detailG, false, false);
        lf.visible = false;
        fallingLeaves.push({ mesh: lf, vx: 0, vy: 0, vz: 0, life: 0, spin: 0, groundY: 0.009 + rn() * 0.008 });
      }
    } else if (variant === 'autumnMaple') {
      // ==================== 4. 京都株立ち三干红枫（S形三干 + 11根L1主枝 + 22根L2次枝 + 44根L3纤细红枫梢，枝密叶透绝不堆球！） ====================
      const barkMat = makeBarkMat('maple', tier >= 2 ? 0xb4aea4 : 0xcbc5bb, -weathering * 0.04);
      const H = 3.60 + rn() * 0.30;
      const rBase = 0.125 + rn() * 0.016;

      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const coreAcc = { pos: [], norm: [], col: [], sway: [] };
      const leafAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      buildTreeRootMound(rBase * 1.55, false);
      const stoneMat = _wMat('mat_maple_stone', 0x7e7a72, weathering, { roughness: 0.90, metalness: 0, rustWeight: 0, mossWeight: 0.32, stainWeight: 0.14, seed: seed + 47 });
      for (let st = 0; st < 3; st++) {
        const sa = st * 2.15 + rn() * 0.4, sd = 0.24 + rn() * 0.18;
        makeGroundedCobble(detailG, stoneMat, Math.cos(sa) * sd, Math.sin(sa) * sd, 0.10 + rn() * 0.06, 0.05 + rn() * 0.03, 0.08 + rn() * 0.05, rn() * TAU, st + seed);
      }

      const maplePal = (tier === 0
        ? [0x6e1410, 0x941e16, 0xbc2e1a, 0xdc441e, 0xf06626, 0xfa8c36, 0xffba52]
        : tier === 1
          ? [0x601812, 0x862416, 0xac341a, 0xce4c20, 0xe8702a, 0xf69838, 0xffc45a]
          : tier === 2
            ? [0x4c1e16, 0x6a2c1c, 0x883e22, 0xa45428, 0xbe6e30, 0xd68a3e, 0xe4a454]
            : [0x3c2218, 0x523020, 0x684028, 0x7e5232, 0x94663c, 0xa87a48, 0xbc8e58]
      ).map(c => new T.Color(c));

      const leafDensityMul = tier === 0 ? 1.0 : tier === 1 ? 0.90 : tier === 2 ? 0.64 : 0.34;
      const lobeScale = tier >= 3 ? 0.64 : tier === 2 ? 0.84 : 1.0;

      // 轻盈疏朗的红枫小叶簇（严格收束 maxExtent <= 0.24 并锚定在可见粗枝 r>=15mm 上，杜绝离体悬空！）
      const emitMapleTuft = (pt, rx, rz, shade, bW, lCount, lpLobe) => {
        const ry = rx * (0.34 + rn() * 0.06);
        _pushHeroCanopyCluster(coreAcc, leafAcc, pt.x, pt.y + ry * 0.01, pt.z, rx * 0.54 * lobeScale, ry * 0.54 * lobeScale, rz * 0.54 * lobeScale, shade, maplePal, {
          rn, species: 'maple', branchW: bW,
          lobeCount: lCount,
          leafPerLobe: Math.max(8, Math.round(lpLobe * leafDensityMul)),
          leafSizeMin: 0.135, leafSizeMax: 0.220,
          pickDropFn: pickLeafDropParams,
          isDryProb: tier >= 3 ? 0.74 : tier === 2 ? 0.28 : 0.05,
          stemAcc, sproutTwigs: 0,
          minExtent: 0.06, maxExtent: 0.24,
        });
      };

      const baseRot = rn() * TAU;
      // 株立ち红枫：三支主干在根颈 0..0.46m 处先聚拢合股为统一粗根座，出地面后再优雅分叉，彻底避免斜坡上三根独立细干插出草皮！
      const trunkConfigs = [
        { ang: baseRot,            hMul: 1.00, lean: 0.44, sBend: 0.18, rMul: 1.00, branchN: 4, isDead: false },
        { ang: baseRot + 2.12,     hMul: 0.78, lean: 0.60, sBend: -0.18, rMul: 0.82, branchN: 4, isDead: tier >= 3 },
        { ang: baseRot + 4.22,     hMul: 0.62, lean: 0.70, sBend: 0.16, rMul: 0.70, branchN: 3, isDead: false },
      ];

      for (let ti = 0; ti < trunkConfigs.length; ti++) {
        const tc = trunkConfigs[ti];
        const tH = H * tc.hMul;
        const ca = Math.cos(tc.ang), sa = Math.sin(tc.ang);
        const perpX = -sa, perpZ = ca;
        const collarH = Math.min(0.46, tH * 0.20);
        const tCrv = new T.CatmullRomCurve3([
          new T.Vector3(ca * 0.025, -0.02, sa * 0.025),
          new T.Vector3(ca * 0.055, collarH, sa * 0.055),
          new T.Vector3(ca * tc.lean * 0.30 + perpX * tc.sBend * 0.65, tH * 0.44, sa * tc.lean * 0.30 + perpZ * tc.sBend * 0.65),
          new T.Vector3(ca * tc.lean * 0.72 - perpX * tc.sBend * 0.45, tH * 0.74, sa * tc.lean * 0.72 - perpZ * tc.sBend * 0.45),
          new T.Vector3(ca * tc.lean + perpX * tc.sBend * 0.20, tH, sa * tc.lean + perpZ * tc.sBend * 0.20),
        ]);
        const rTFn = u => rBase * tc.rMul * (0.34 * Math.pow(1 - u, 2.4) + 0.80 * (1 - u * 0.66)) + 0.011;
        const tSwayFn = u => u * u * 0.09;
        _pushTaperedTube(stemAcc, tCrv, 10, 6, rTFn, tSwayFn, 2.2, true);
        recordCurveColliders(tCrv, rTFn, 4, 'trunk');

        for (let r = 0; r < 2; r++) {
          const ra = tc.ang + (r === 0 ? -0.55 : 0.55);
          const rLen = 0.28 + rn() * 0.12;
          const rCrv = new T.CatmullRomCurve3([
            new T.Vector3(ca * 0.05, 0.16, sa * 0.05),
            new T.Vector3(Math.cos(ra) * rLen * 0.55, 0.04, Math.sin(ra) * rLen * 0.55),
            new T.Vector3(Math.cos(ra) * rLen, -0.04, Math.sin(ra) * rLen),
          ]);
          _pushTaperedTube(stemAcc, rCrv, 3, 3, u => rBase * tc.rMul * 0.48 * (1 - u * 0.72), () => 0, 1.5, true);
        }

        if (tc.isDead) {
          _pushDeadSnagBranchTree(stemAcc, leafAcc, tCrv, rTFn, tSwayFn, maplePal, {
            rn, species: 'maple', pickDropFn: pickLeafDropParams, keepWitheredTuft: false
          });
          continue;
        }

        // L1: 沿每根曲折主干分出 3~4 根优雅上扬 Y 字主枝
        for (let lv = 0; lv < tc.branchN; lv++) {
          const lu = 0.40 + (lv / Math.max(1, tc.branchN)) * 0.52;
          const lp0 = tCrv.getPoint(clamp(lu, 0.38, 0.94));
          const lTang = tCrv.getTangent(clamp(lu, 0.38, 0.94)).normalize();
          const bAng = tc.ang + (lv % 2 === 0 ? 0.82 : -0.82) + (rn() - 0.5) * 0.40;
          const bLen = (0.86 - lv * 0.09) + rn() * 0.20;
          const bRise = bLen * (0.48 + rn() * 0.14);
          const bca = Math.cos(bAng), bsa = Math.sin(bAng);

          const bp1 = lp0.clone().addScaledVector(lTang, 0.20).add(new T.Vector3(bca * bLen * 0.34, bRise * 0.56, bsa * bLen * 0.34));
          const bp2 = new T.Vector3(lp0.x + bca * bLen * 0.74, lp0.y + bRise * 0.96, lp0.z + bsa * bLen * 0.74);
          const bp3 = new T.Vector3(lp0.x + bca * bLen, lp0.y + bRise * 0.92, lp0.z + bsa * bLen);
          const bCrv = new T.CatmullRomCurve3([lp0, bp1, bp2, bp3]);
          const bSwayFn = u => tSwayFn(lu) + u * 0.22;
          const rBFn = u => Math.max(0.018, rTFn(lu) * 0.70 * (1 - u * 0.52) + 0.010);
          _pushTaperedTube(stemAcc, bCrv, 6, 5, rBFn, bSwayFn, 2.0, true);
          recordCurveColliders(bCrv, rBFn, 2, 'bough');

          // L2: 每根 L1 主枝分出 2 根清晰可见的粗实二次侧枝（r >= 15mm, 5 边），叶簇全部实锚在可见枝干上，彻底根除亚像素断枝悬空！
          for (let sb = 0; sb < 2; sb++) {
            const su = sb === 0 ? 0.46 : 0.76;
            const subP0 = bCrv.getPoint(su);
            const subAng = bAng + (sb === 0 ? -0.58 : 0.54) + (rn() - 0.5) * 0.22;
            const subLen = bLen * (sb === 0 ? 0.48 : 0.40);
            const subCrv = new T.CatmullRomCurve3([
              subP0,
              subP0.clone().add(new T.Vector3(Math.cos(subAng) * subLen * 0.52, subLen * 0.34, Math.sin(subAng) * subLen * 0.52)),
              subP0.clone().add(new T.Vector3(Math.cos(subAng) * subLen, subLen * 0.38, Math.sin(subAng) * subLen)),
            ]);
            const subSway = u => bSwayFn(su) + u * 0.14;
            const rSFn = u => Math.max(0.015, rBFn(su) * 0.72 * (1 - u * 0.42));
            _pushTaperedTube(stemAcc, subCrv, 4, 4, rSFn, subSway, 1.4, true);
            recordCurveColliders(subCrv, rSFn, 1, 'branch');

            if (tier < 3 || (lv + sb) % 2 === 0) {
              emitMapleTuft(subCrv.getPoint(0.60), 0.36 + rn() * 0.06, 0.32 + rn() * 0.06, lv >= tc.branchN - 1 ? 4 : 3, subSway(0.60), 3, 20);
            }
            emitMapleTuft(subCrv.getPoint(0.84), 0.42 + rn() * 0.07, 0.38 + rn() * 0.07, 3, subSway(0.84), 3, 24);
          }

          emitMapleTuft(bCrv.getPoint(0.80), 0.46 + rn() * 0.07, 0.42 + rn() * 0.07, lv >= tc.branchN - 1 ? 4 : 3, bSwayFn(0.80), 3, 24);
        }

        // 每根主干顶端的 Y 字双叉粗实顶冠（r >= 16mm，枝梢分明，零断枝）
        const topP0 = tCrv.getPoint(0.94);
        for (let topB = 0; topB < 2; topB++) {
          const tAng = tc.ang + (topB === 0 ? -0.62 : 0.62) + (rn() - 0.5) * 0.26;
          const tLen = (ti === 0 ? 0.44 : 0.34) + rn() * 0.08;
          const topCrv = new T.CatmullRomCurve3([
            topP0,
            topP0.clone().add(new T.Vector3(Math.cos(tAng) * tLen * 0.52, tLen * 0.46, Math.sin(tAng) * tLen * 0.52)),
            topP0.clone().add(new T.Vector3(Math.cos(tAng) * tLen, tLen * 0.52, Math.sin(tAng) * tLen)),
          ]);
          _pushTaperedTube(stemAcc, topCrv, 4, 4, u => Math.max(0.016, rTFn(0.94) * 0.72 * (1 - u * 0.40)), u => tSwayFn(0.94) + u * 0.14, 1.4, true);
          emitMapleTuft(topCrv.getPoint(0.76), (ti === 0 ? 0.48 : 0.38), (ti === 0 ? 0.44 : 0.34), ti === 0 ? 4 : 3, tSwayFn(0.85) + 0.12, 3, 26);
        }
      }

      _buildTubeAccMesh(stemAcc, barkMat, trunkG, true);
      _buildHeroCoreMesh(coreAcc, 'maple', canopyG);
      _buildHero3DLeafMesh(leafAcc, 'maple', canopyG);

      // 地面真 3D 五裂红枫落叶（水平贴地、零粗糙五边形、零竖插！）
      const mLeafPal = tier <= 1 ? [0xd83c1c, 0xf06e24, 0xb82418] : tier === 2 ? [0xa4381c, 0xc86026, 0x822e18] : [0x764222, 0x5c341c, 0x8c562c];
      const mLeafMats = mLeafPal.map((hx, idx) => _wMat('mat_maple_lf_' + idx, hx, weathering * 0.3, {
        roughness: 0.65, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.03, side: T.DoubleSide, seed: seed + idx * 19
      }));
      const mLeafGeo = createSpeciesLeafGeo('maple');
      const mLeafN = tier === 0 ? 28 : tier === 1 ? 48 : tier === 2 ? 64 : 80;
      const sNorm = Array.isArray(opts.slopeNormal) && opts.slopeNormal.length >= 3
        ? new T.Vector3(opts.slopeNormal[0], opts.slopeNormal[1], opts.slopeNormal[2]).normalize()
        : null;
      const hasSlope = sNorm && sNorm.y > 0.45 && (Math.abs(sNorm.x) > 0.05 || Math.abs(sNorm.z) > 0.05);
      const maxLeafD = hasSlope ? 0.72 : 1.75;
      for (let l = 0; l < mLeafN; l++) {
        const a = rn() * TAU;
        const d = 0.20 + Math.pow(rn(), 0.80) * maxLeafD;
        const lx = Math.cos(a) * d;
        const lz = Math.sin(a) * d;
        // 若位于山坡，沿坡面法线投影贴地，彻底杜绝下坡侧悬空红叶与浮影！
        const slopeY = hasSlope ? (-(sNorm.x * lx + sNorm.z * lz) / sNorm.y) : 0;
        const lf = mesh(mLeafGeo, mLeafMats[l % mLeafMats.length], detailG, false, true);
        const sc = 0.76 + rn() * 0.58;
        lf.scale.set(sc, sc, sc);
        lf.position.set(lx, slopeY + 0.008 + rn() * 0.006, lz);
        if (hasSlope) {
          const pitchX = Math.atan2(sNorm.z, sNorm.y);
          const rollZ = -Math.atan2(sNorm.x, sNorm.y);
          lf.rotation.set(pitchX + (rn() - 0.5) * 0.06, rn() * TAU, rollZ + (rn() - 0.5) * 0.06);
        } else {
          lf.rotation.set((rn() - 0.5) * 0.09, rn() * TAU, (rn() - 0.5) * 0.09);
        }
      }
      for (let f = 0; f < 24; f++) {
        const lf = mesh(mLeafGeo, mLeafMats[f % mLeafMats.length], detailG, false, false);
        lf.visible = false;
        fallingLeaves.push({ mesh: lf, vx: 0, vy: 0, vz: 0, life: 0, spin: 0, groundY: 0.010 + rn() * 0.008 });
      }
    } else {
      // ==================== 3. 枯死老树 ====================
      const heartwoodMat = makeBarkMat('deadTree', tier >= 2 ? 0xd2cabd : 0xc0b4a2, 0);
      const darkBarkMat = makeBarkMat('ginkgo', 0x8a7968, -0.08);
      const hollowDarkMat = _wMat('mat_hollow_in', 0x16120e, 0.4, {
        roughness: 0.98, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.1
      });

      const H = 3.25 + rn() * 0.45;
      const rBase = 0.22 + rn() * 0.03;
      const leanX = (rn() - 0.5) * 0.40, leanZ = (rn() - 0.5) * 0.34;
      const mainH = H * 0.68;

      const trunkObj = buildOrganicTube(trunkG, heartwoodMat, [
        [0, 0, 0],
        [leanX * 0.32, mainH * 0.32, leanZ * 0.28],
        [leanX * 0.78 + 0.08, mainH * 0.68, leanZ * 0.75 - 0.06],
        [leanX, mainH, leanZ],
      ], u => rBase * (0.34 * Math.pow(1 - u, 2.6) + 0.84 * (1 - u * 0.52)), 0.08, 8, 6, {
        fluteCount: 6, fluteAmp: 0.15, fluteRange: 0.52, twist: 1.45, knotAmp: 0.05, knotPhase: seed * 0.7, capEnd: true
      });
      recordCurveColliders(trunkObj.curve, trunkObj.rFn, 4, 'trunk');
      for (let r = 0; r < 6; r++) {
        const a = (r / 6) * TAU + (rn() - 0.5) * 0.40;
        const len = rBase * (2.0 + rn() * 0.95);
        const startH = rBase * (0.90 + rn() * 0.45);
        const curveSign = rn() > 0.5 ? 1 : -1;
        const midA = a + curveSign * (0.22 + rn() * 0.18);
        const endA = a + curveSign * (0.12 + rn() * 0.22);
        const rRad0 = rBase * (0.40 + rn() * 0.08);
        buildOrganicTube(trunkG, tier >= 2 ? heartwoodMat : darkBarkMat, [
          [Math.cos(a) * rBase * 0.26, startH, Math.sin(a) * rBase * 0.26],
          [Math.cos(a) * rBase * 0.88, rBase * 0.28, Math.sin(a) * rBase * 0.88],
          [Math.cos(midA) * len * 0.62, rBase * 0.12, Math.sin(midA) * len * 0.62],
          [Math.cos(endA) * len, 0.012, Math.sin(endA) * len],
        ], u => rRad0 * Math.pow(1 - u, 0.72) + 0.016, 0.016, 4, 3);
      }
      buildTreeRootMound(rBase, true);

      // 顶部自然斜断双木峰（从主干 u=0.84 连续切线顺纹劈出，实心钝收，彻底消除空心圆洞+皇冠小刺！）
      const splitBase = trunkObj.curve.getPointAt(0.84);
      const topR = trunkObj.rFn(0.84);
      const peakSpecs = [
        { ang: 0.4 + rn() * 0.8, h: 0.52 + rn() * 0.18, lean: 0.14, rMul: 0.64 },
        { ang: 3.4 + rn() * 0.9, h: 0.34 + rn() * 0.14, lean: 0.11, rMul: 0.48 },
      ];
      for (const pk of peakSpecs) {
        const dx = Math.cos(pk.ang), dz = Math.sin(pk.ang);
        buildOrganicTube(trunkG, heartwoodMat, [
          [splitBase.x + dx * topR * 0.18, splitBase.y, splitBase.z + dz * topR * 0.18],
          [splitBase.x + dx * pk.lean * 0.55, splitBase.y + pk.h * 0.54, splitBase.z + dz * pk.lean * 0.55],
          [splitBase.x + dx * pk.lean, splitBase.y + pk.h, splitBase.z + dz * pk.lean],
        ], topR * pk.rMul, 0.014, 4, 3, { knotAmp: 0.07, knotPhase: pk.ang * 2.0, capStart: true, capEnd: true });
      }

      const hU = 0.36 + rn() * 0.10;
      const hPt = trunkObj.curve.getPointAt(hU);
      const hTr = trunkObj.rFn(hU);
      const hAng = 0.45 + rn() * 0.4;
      const hGroup = group(detailG, hPt.x + Math.cos(hAng) * (hTr * 0.88), hPt.y, hPt.z + Math.sin(hAng) * (hTr * 0.88));
      hGroup.lookAt(hPt.x + Math.cos(hAng) * 3, hPt.y, hPt.z + Math.sin(hAng) * 3);
      const rim = mesh(new T.TorusGeometry(0.068, 0.022, 5, 10), darkBarkMat, hGroup, true, true);
      rim.scale.set(0.76, 1.38, 0.85);
      const holeIn = mesh(new T.SphereGeometry(0.062, 6, 5), hollowDarkMat, hGroup, false, true);
      holeIn.scale.set(0.68, 1.24, 0.55);
      holeIn.position.z = -0.015;

      const boughSpecs = [
        { u: 0.88, a: 0.35 + rn() * 0.5, len: 1.25, rise: 0.92, rMul: 0.68 },
        { u: 0.84, a: 2.45 + rn() * 0.5, len: 1.18, rise: 0.85, rMul: 0.64 },
        { u: 0.72, a: 4.35 + rn() * 0.5, len: 1.05, rise: 0.62, rMul: 0.56 },
        { u: 0.56, a: 1.35 + rn() * 0.5, len: 0.92, rise: 0.42, rMul: 0.48 },
        { u: 0.44, a: 3.65 + rn() * 0.5, len: 0.74, rise: 0.18, rMul: 0.42 },
      ];
      for (let bi = 0; bi < boughSpecs.length; bi++) {
        const sp = boughSpecs[bi];
        const p0 = trunkObj.curve.getPointAt(sp.u);
        const bend = (bi % 2 === 0 ? 1 : -1) * (0.28 + rn() * 0.18);
        const p1 = new T.Vector3(p0.x + Math.cos(sp.a) * sp.len * 0.36, p0.y + sp.rise * 0.30, p0.z + Math.sin(sp.a) * sp.len * 0.36);
        const p2 = new T.Vector3(p0.x + Math.cos(sp.a + bend * 0.6) * sp.len * 0.72, p0.y + sp.rise * 0.72, p0.z + Math.sin(sp.a + bend * 0.6) * sp.len * 0.72);
        const p3 = new T.Vector3(p0.x + Math.cos(sp.a + bend) * sp.len, p0.y + sp.rise, p0.z + Math.sin(sp.a + bend) * sp.len);
        const bObj = buildOrganicTube(trunkG, heartwoodMat, [p0, p1, p2, p3], trunkObj.rFn(sp.u) * sp.rMul, 0.016, 6, 4);
        recordCurveColliders(bObj.curve, bObj.rFn, 3, 'bough');

        const subN = bi < 3 ? 3 : 2;
        for (let s = 0; s < subN; s++) {
          const su = 0.34 + s * 0.26 + rn() * 0.05;
          const sp0 = bObj.curve.getPointAt(su);
          const sa = sp.a + (s % 2 === 0 ? 1 : -1) * (0.55 + rn() * 0.48);
          const sl = sp.len * (0.42 + rn() * 0.16);
          const sr = sp.rise * 0.45 + (rn() - 0.25) * 0.25;
          const sObj = buildOrganicTube(trunkG, heartwoodMat, [
            sp0,
            new T.Vector3(sp0.x + Math.cos(sa) * sl * 0.52, sp0.y + sr * 0.45, sp0.z + Math.sin(sa) * sl * 0.52),
            new T.Vector3(sp0.x + Math.cos(sa + 0.18) * sl, sp0.y + sr, sp0.z + Math.sin(sa + 0.18) * sl),
          ], bObj.rFn(su) * 0.65, 0.008, 3, 3);
          recordCurveColliders(sObj.curve, sObj.rFn, 2, 'branch');

          const twN = tier >= 3 ? 2 : 3;
          for (let t = 0; t < twN; t++) {
            const tu = 0.42 + t * 0.24;
            const tp0 = sObj.curve.getPointAt(Math.min(0.92, tu));
            const ta = sa + (t % 2 === 0 ? 0.62 : -0.58) + (rn() - 0.5) * 0.25;
            const tl = 0.22 + rn() * 0.20;
            const tr = 0.08 + rn() * 0.18;
            buildOrganicTube(trunkG, heartwoodMat, [
              tp0,
              new T.Vector3(tp0.x + Math.cos(ta) * tl * 0.55, tp0.y + tr * 0.5, tp0.z + Math.sin(ta) * tl * 0.55),
              new T.Vector3(tp0.x + Math.cos(ta) * tl, tp0.y + tr, tp0.z + Math.sin(ta) * tl),
            ], sObj.rFn(Math.min(0.92, tu)) * 0.68, 0.003, 2, 3);
          }
        }
      }

      const fungiClusters = tier === 0 ? 1 : tier === 1 ? 2 : 3;
      const fungiTopMat = _wMat('mat_shelf_fungi', 0x8c5c34, weathering * 0.5, { roughness: 0.78, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.1 });
      const fungiRimMat = _wMat('mat_shelf_rim', 0xe2d4b4, weathering * 0.3, { roughness: 0.82, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.05 });
      for (let fc = 0; fc < fungiClusters; fc++) {
        const fu = 0.16 + fc * 0.16 + rn() * 0.05;
        const fpt = trunkObj.curve.getPointAt(fu);
        const ftr = trunkObj.rFn(fu);
        const fa = 2.6 + fc * 0.85 + rn() * 0.4;
        for (let lv = 0; lv < 3; lv++) {
          const rad = 0.058 - lv * 0.011;
          const fg = group(detailG, fpt.x + Math.cos(fa) * (ftr * 0.92), fpt.y + lv * 0.036, fpt.z + Math.sin(fa) * (ftr * 0.92));
          fg.rotation.y = -fa + Math.PI / 2;
          const cap = mesh(new T.CylinderGeometry(rad, rad * 0.82, 0.014, 5, 1, false, 0, Math.PI), fungiTopMat, fg, true, true);
          cap.scale.set(1.2, 1, 0.95);
          const rimF = mesh(new T.TorusGeometry(rad * 0.95, 0.005, 4, 5, Math.PI), fungiRimMat, fg, false, true);
          rimF.rotation.x = Math.PI / 2;
        }
      }

      if (tier >= 2) {
        const vinePts = [];
        for (let v = 0; v <= 10; v++) {
          const vu = 0.04 + (v / 10) * 0.62;
          const vpt = trunkObj.curve.getPointAt(vu);
          const vtr = trunkObj.rFn(vu) + 0.012;
          const va = v * 0.78 + seed;
          vinePts.push([vpt.x + Math.cos(va) * vtr, vpt.y, vpt.z + Math.sin(va) * vtr]);
        }
        buildOrganicTube(detailG, darkBarkMat, vinePts, 0.014, 0.005, 6, 3);
      }
      const stoneMat = _wMat('mat_root_stone', 0x868178, weathering, { roughness: 0.9, metalness: 0, rustWeight: 0, mossWeight: 0.25, stainWeight: 0.15, seed: seed + 51 });
      for (let st = 0; st < 3; st++) {
        const sa = st * 2.1 + 0.6 + rn() * 0.5;
        const sd = rBase * 1.45 + rn() * 0.35;
        makeGroundedCobble(detailG, stoneMat, Math.cos(sa) * sd, Math.sin(sa) * sd, 0.10 + rn() * 0.08, 0.06 + rn() * 0.05, 0.09 + rn() * 0.07, rn() * TAU, st + seed);
      }
      for (let fb = 0; fb < 2; fb++) {
        const fa = fb * 2.7 + 1.1 + rn() * 0.6;
        const fd = rBase * 2.4 + rn() * 0.45;
        const bx = Math.cos(fa) * fd, bz = Math.sin(fa) * fd;
        const bdir = fa + 1.1;
        const fallObj = buildOrganicTube(detailG, heartwoodMat, [
          [bx, 0.020, bz],
          [bx + Math.cos(bdir) * 0.32, 0.024, bz + Math.sin(bdir) * 0.32],
          [bx + Math.cos(bdir + 0.18) * 0.64, 0.012, bz + Math.sin(bdir + 0.18) * 0.64],
        ], 0.020, 0.006, 3, 3);
        const fp = fallObj.curve.getPointAt(0.45);
        buildOrganicTube(detailG, heartwoodMat, [
          fp,
          [fp.x + Math.cos(bdir - 0.65) * 0.24, 0.018, fp.z + Math.sin(bdir - 0.65) * 0.24],
        ], 0.011, 0.004, 2, 3);
      }
      const chipGeo = new T.BoxGeometry(0.024, 0.010, 0.055);
      for (let f = 0; f < 10; f++) {
        const ch = mesh(chipGeo, heartwoodMat, detailG, false, false);
        ch.visible = false;
        fallingLeaves.push({ mesh: ch, vx: 0, vy: 0, vz: 0, life: 0, spin: 0 });
      }
    }

    let windT = 0, shakeT = 0, windDropCooldown = 0, gustDx = 0.92, gustDz = 0.39, gustAmp = 0.16, gustFreq = 2.8;
    const spawnFallingBatch = (countLimit) => {
      let spawned = 0;
      for (const fl of fallingLeaves) {
        if (!fl || !fl.mesh) continue;
        if (countLimit && fl.life > 0) continue;
        fl.mesh.visible = true;
        const ang = rn() * TAU;
        const rad = 0.25 + rn() * 1.55;
        fl.mesh.position.set(Math.cos(ang) * rad, 1.85 + rn() * 1.65, Math.sin(ang) * rad);
        fl.mesh.rotation.set(rn() * 0.8, rn() * TAU, rn() * 0.8);
        fl.vx = gustDx * 0.32 + (rn() - 0.5) * 0.55;
        fl.vy = -(0.46 + rn() * 0.34);
        fl.vz = gustDz * 0.32 + (rn() - 0.5) * 0.50;
        fl.life = 3.2 + rn() * 1.8;
        fl.spin = (rn() - 0.5) * 4.2;
        fl.landed = false;
        spawned++;
        if (countLimit && spawned >= countLimit) break;
      }
    };
    HKP.attachElectronicFX(root, {
      id: 'heroTrees_' + variant,
      studioOnly: true,
      label: variant === 'ginkgo' ? '微风拂落金叶' : variant === 'pine' ? '轻拂松涛落针' : variant === 'sakura' ? '微风拂起樱吹雪' : variant === 'autumnMaple' ? '秋风卷落红枫' : '震落干枯木屑',
      onTrigger(api) {
        shakeT = 2.6;
        // 每次点击/触碰随机生成一个自然晃动方向、力度与回弹频率（不千篇一律！）
        const gAng = Math.random() * TAU;
        gustDx = Math.cos(gAng);
        gustDz = Math.sin(gAng);
        gustAmp = 0.12 + Math.random() * 0.08;
        gustFreq = 2.4 + Math.random() * 0.85;
        api.state = 'gust';
        api.statusText = variant === 'ginkgo' ? '微风吹过古银杏，金黄扇叶簌簌旋落铺满地面' : variant === 'pine' ? '清风拂过苍松云盖，松针随风飘落地面' : variant === 'sakura' ? '春风拂过古樱树，缺刻樱瓣化作樱吹雪飘落铺满地面' : variant === 'autumnMaple' ? '秋风掠过京都红枫，五裂绯红枫叶旋舞飘落铺满地面' : '风声穿过枯老树洞，震落几片干枯木屑与残叶';
        api.audioHint = 'tree_wind_rustle';
        spawnFallingBatch(0);
      },
      onReset() {
        shakeT = 0;
        const wx = _getWxUniforms();
        if (wx.uGustImpulse) wx.uGustImpulse.value.set(0, 0);
        for (const fl of fallingLeaves) { if (fl && fl.mesh) { fl.mesh.visible = false; fl.life = 0; } }
      },
      onUpdate(dt, api) {
        windT += dt;
        if (shakeT > 0) {
          shakeT = Math.max(0, shakeT - dt);
          const gustAge = 2.6 - shakeT;
          // 真实阵风物理：沿风向平滑推弯整棵树（树根 y<=0.12 零位移，树干到树冠呈自然悬臂弧线一体微弯），随后厚重回弹一次并平稳静止
          const attack = Math.min(1, gustAge / 0.30);
          const decay = Math.exp(-gustAge * 1.45);
          const push = attack * decay * (0.62 + 0.52 * Math.sin(gustAge * gustFreq));
          const amp = push * gustAmp;
          const wx = _getWxUniforms();
          if (!wx.uGustImpulse) wx.uGustImpulse = { value: new T.Vector2(0, 0) };
          wx.uGustImpulse.value.set(gustDx * amp, gustDz * amp);
          if (shakeT <= 0) {
            wx.uGustImpulse.value.set(0, 0);
            api.state = 'idle';
          }
        }
        // 强风 / 雷暴天气自动持续飘落树叶（仅极强阵风，长间隔少量飘叶）
        const curWind = (typeof _vineWeatherUniforms !== 'undefined' && _vineWeatherUniforms.uWindStrength) ? _vineWeatherUniforms.uWindStrength.value : 0;
        if (curWind >= 0.85) {
          windDropCooldown -= dt;
          if (windDropCooldown <= 0) {
            spawnFallingBatch(1);
            windDropCooldown = curWind >= 1.0 ? 1.15 : 1.55;
          }
        }
        for (const fl of fallingLeaves) {
          if (!fl || !fl.mesh || fl.life <= 0) continue;
          fl.life -= dt;
          const gY = fl.groundY || 0.012;
          if (!fl.landed) {
            fl.mesh.position.x += (fl.vx + curWind * 0.65 + Math.sin(windT * 3.2 + fl.spin) * 0.32) * dt;
            fl.mesh.position.y += fl.vy * dt;
            fl.mesh.position.z += (fl.vz + Math.cos(windT * 2.6 + fl.spin) * 0.24) * dt;
            fl.mesh.rotation.x += fl.spin * dt;
            fl.mesh.rotation.y += fl.spin * 0.75 * dt;
            fl.mesh.rotation.z += fl.spin * 0.45 * dt;
            if (fl.mesh.position.y <= gY) {
              fl.mesh.position.y = gY;
              fl.mesh.rotation.x = (rn() - 0.5) * 0.08;
              fl.mesh.rotation.z = (rn() - 0.5) * 0.08;
              fl.landed = true;
            }
          }
          if (fl.life <= 0) fl.mesh.visible = false;
        }
      }
    });

    HKP.snapToGround(root, 0);
    // 导出树干+树枝完整 3D 胶囊碰撞体与 Physics3D 兼容静态盒（可直接接入主场景碰撞系统）
    HKP.bindColliders(root, treeColliders);
    root.userData.staticBoxes = treeColliders.map(c => ({
      x0: +(Math.min(c.a[0], c.b[0]) - c.radius).toFixed(4),
      x1: +(Math.max(c.a[0], c.b[0]) + c.radius).toFixed(4),
      y0: +(Math.min(c.a[1], c.b[1]) - c.radius).toFixed(4),
      y1: +(Math.max(c.a[1], c.b[1]) + c.radius).toFixed(4),
      z0: +(Math.min(c.a[2], c.b[2]) - c.radius).toFixed(4),
      z1: +(Math.max(c.a[2], c.b[2]) + c.radius).toFixed(4),
      tag: c.tag,
    }));
    root.userData.getWorldColliders = () => {
      root.updateMatrixWorld(true);
      const scl = new T.Vector3();
      root.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), scl);
      const rMul = Math.max(scl.x, scl.y, scl.z);
      return treeColliders.map(c => {
        const a = new T.Vector3(...c.a).applyMatrix4(root.matrixWorld);
        const b = new T.Vector3(...c.b).applyMatrix4(root.matrixWorld);
        return { type: 'capsule', tag: c.tag, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], radius: c.radius * rMul };
      });
    };
    return HKP.finalizeProp(root, { trunk: trunkG, canopy: canopyG, detail: detailG }, 'foliage_erosion/heroTrees', seed, weathering);
  }

  // 5. 水岸自然小件（漂流木 / 芦苇丛，mooringPost 已永久删除）— v5.0 原生连续分叉根盘 + 绒苔 + 自然滩石
  function buildRiverbankProps(parent, opts = {}) {
    const variant = (opts.variant === 'mooringPost' || !opts.variant) ? 'driftwood' : opts.variant;
    const weathering = opts.weathering ?? 0.35;
    const seed = opts.seed ?? 101;
    const rn = HKP.makeRng(seed * 829 + variant.length * 53);
    const tier = (weathering < 0.12 ? 0 : weathering < 0.45 ? 1 : weathering < 0.78 ? 2 : 3);
    const root = HKP.createPropRoot(parent, opts, 'prop_riverbankProps_' + variant, 'foliage_erosion/riverbankProps');
    const bodyG = group(root, 0, 0, 0);
    const detailG = group(root, 0, 0, 0);
    // 默认按整株最低点贴地；reedClump 的深埋根团刻意低于 y=0 埋入坡体，必须保留名义根高不被整体抬起
    let emitGroundSnap = true;

    if (variant === 'driftwood') {
      const dwColliders = [];
      const recDwCol = (crv, rFn, segN, tag) => {
        if (!crv) return;
        for (let i = 0; i < segN; i++) {
          const u0 = i / segN, u1 = (i + 1) / segN;
          const p0 = crv.getPoint(u0), p1 = crv.getPoint(u1);
          const r0 = typeof rFn === 'function' ? rFn(u0) : Number(rFn || 0.03);
          const r1 = typeof rFn === 'function' ? rFn(u1) : Number(rFn || 0.03);
          const rad = Math.max(0.015, (r0 + r1) * 0.52);
          if (p0.distanceToSquared(p1) < 1e-5) continue;
          dwColliders.push({
            type: 'capsule', tag,
            a: [+p0.x.toFixed(4), +p0.y.toFixed(4), +p0.z.toFixed(4)],
            b: [+p1.x.toFixed(4), +p1.y.toFixed(4), +p1.z.toFixed(4)],
            radius: +rad.toFixed(4),
          });
        }
      };
      const woodHex = tier === 0 ? 0x8b7358 : tier === 1 ? 0xa3927d : tier === 2 ? 0xb5a896 : 0xc2b8a8;
      const woodMat = HKP.makeToonMat({
        color: woodHex,
        map: getHeroBarkTex('driftwood'),
        gradientMap: toonRamp,
      });
      const mossCardMat = HKP.makeToonMat({
        color: tier >= 3 ? 0x9aa85c : 0x7ea84c,
        map: getHeroFoliageTex('moss'),
        alphaTest: 0.36,
        side: T.DoubleSide,
        gradientMap: toonRamp,
      });

      const L = 1.65 + rn() * 0.50;
      const r0 = 0.115 + rn() * 0.022;
      const r1 = 0.026 + rn() * 0.010;
      const bendZ = (rn() - 0.5) * 0.40;
      // 粗端自然微收融入分叉根盘（绝无平切截面！）
      const rMainFn = u => {
        const rootTaper = u < 0.10 ? (0.72 + 0.28 * (u / 0.10)) : 1.0;
        return (r0 * Math.pow(1 - u, 0.72) + r1 * Math.pow(u, 0.72) + Math.sin(u * 9.5 + seed) * 0.007) * rootTaper;
      };

      const mainLog = buildOrganicTube(bodyG, woodMat, [
        [-L * 0.44, r0 * 0.88, bendZ * 0.42],
        [-L * 0.16, rMainFn(0.32) * 0.96, -bendZ * 0.36],
        [ L * 0.16, rMainFn(0.66) * 0.94,  bendZ * 0.26],
        [ L * 0.50, rMainFn(1.0) * 0.95, -bendZ * 0.14],
      ], rMainFn, r1, 10, 7, {
        fluteCount: 5, fluteAmp: 0.14, fluteRange: 0.58, twist: 1.5, knotAmp: 0.06, knotPhase: seed * 0.5, capStart: true, capEnd: true
      });
      recDwCol(mainLog.curve, mainLog.rFn, 5, 'trunk');

      // 粗端：3 条由主干连续顺纹劈分出的粗壮曲折残根（起始深嵌主干内 u=0.12，同材质、钝头断梢 + 二级分叉，彻底告别“平切面插章鱼爪”！）
      const rootConfigs = [
        { u: 0.14, yaw: -0.68 + (rn() - 0.5) * 0.18, elev: 0.01, len: 0.48 + rn() * 0.16, rMul: 0.64, subSide: -1 },
        { u: 0.12, yaw:  0.62 + (rn() - 0.5) * 0.18, elev: 0.02, len: 0.44 + rn() * 0.16, rMul: 0.60, subSide:  1 },
        { u: 0.10, yaw:  0.08 + (rn() - 0.5) * 0.22, elev: 0.14 + rn() * 0.08, len: 0.36 + rn() * 0.14, rMul: 0.52, subSide: 0 },
      ];
      for (const rc of rootConfigs) {
        const pStart = mainLog.curve.getPointAt(rc.u);
        const backDir = mainLog.curve.getTangentAt(rc.u).clone().negate();
        // 先顺着主干方向平滑延出，再自然弯曲分叉（连续切线过渡，绝不生硬突兀！）
        const pNeck = pStart.clone().addScaledVector(backDir, 0.18);
        const dx = backDir.x * Math.cos(rc.yaw) - backDir.z * Math.sin(rc.yaw);
        const dz = backDir.x * Math.sin(rc.yaw) + backDir.z * Math.cos(rc.yaw);
        const pMid = new T.Vector3(
          pNeck.x + dx * rc.len * 0.52,
          Math.max(0.032, pNeck.y * 0.72 + rc.elev * 0.65),
          pNeck.z + dz * rc.len * 0.52
        );
        const endYaw = rc.yaw + (rn() - 0.5) * 0.42;
        const edx = backDir.x * Math.cos(endYaw) - backDir.z * Math.sin(endYaw);
        const edz = backDir.x * Math.sin(endYaw) + backDir.z * Math.cos(endYaw);
        const pEnd = new T.Vector3(
          pMid.x + edx * rc.len * 0.52,
          Math.max(0.022, pMid.y * 0.68 + rc.elev * 0.35),
          pMid.z + edz * rc.len * 0.52
        );
        const rObj = buildOrganicTube(bodyG, woodMat, [pStart, pNeck, pMid, pEnd], r0 * rc.rMul, 0.022 + rn() * 0.010, 6, 4, {
          knotAmp: 0.08, knotPhase: rc.yaw * 3.0
        });
        recDwCol(rObj.curve, rObj.rFn, 2, 'bough');
        // 为贴地粗根增加一条自然弯折的二级残根分叉
        if (rc.subSide !== 0) {
          const sp0 = rObj.curve.getPointAt(0.56);
          const sTan = rObj.curve.getTangentAt(0.56);
          const sAng = rc.subSide * (0.58 + rn() * 0.25);
          const sdx = sTan.x * Math.cos(sAng) - sTan.z * Math.sin(sAng);
          const sdz = sTan.x * Math.sin(sAng) + sTan.z * Math.cos(sAng);
          const sLen = 0.18 + rn() * 0.10;
          buildOrganicTube(bodyG, woodMat, [
            sp0,
            new T.Vector3(sp0.x + sdx * sLen * 0.55, Math.max(0.020, sp0.y * 0.85), sp0.z + sdz * sLen * 0.55),
            new T.Vector3(sp0.x + sdx * sLen, Math.max(0.016, sp0.y * 0.65), sp0.z + sdz * sLen),
          ], 0.028, 0.012, 4, 3);
        }
      }

      // 细端：从主干 u=0.80 连续顺纹分出单支风化钝头残梢（实心收口，彻底消除白色空洞+鸡爪小刺！）
      const tipBase = mainLog.curve.getPointAt(0.80);
      const tipTan = mainLog.curve.getTangentAt(0.80).normalize();
      const forkYaw = (rn() > 0.5 ? 1 : -1) * (0.36 + rn() * 0.20);
      const fdx = tipTan.x * Math.cos(forkYaw) - tipTan.z * Math.sin(forkYaw);
      const fdz = tipTan.x * Math.sin(forkYaw) + tipTan.z * Math.cos(forkYaw);
      const fLen = 0.24 + rn() * 0.12;
      const tipObj = buildOrganicTube(bodyG, woodMat, [
        tipBase,
        tipBase.clone().addScaledVector(tipTan, fLen * 0.42),
        new T.Vector3(tipBase.x + fdx * fLen, Math.max(0.018, tipBase.y * 0.85), tipBase.z + fdz * fLen),
      ], rMainFn(0.80) * 0.68, 0.010, 4, 3, { capStart: true, capEnd: true });
      recDwCol(tipObj.curve, tipObj.rFn, 1, 'branch');

      // 顺纹斜向上自然断枝杈
      const forkN = 2 + (rn() > 0.4 ? 1 : 0);
      for (let f = 0; f < forkN; f++) {
        const u = 0.36 + f * 0.24 + rn() * 0.05;
        const p0 = mainLog.curve.getPointAt(u);
        const tan = mainLog.curve.getTangentAt(u);
        const sideSign = f % 2 === 0 ? 1 : -1;
        const ang = sideSign * (0.58 + rn() * 0.28);
        const fx = tan.x * Math.cos(ang) - tan.z * Math.sin(ang);
        const fz = tan.x * Math.sin(ang) + tan.z * Math.cos(ang);
        const fLen = 0.30 + rn() * 0.20;
        const fRise = 0.10 + rn() * 0.14;
        const fObj = buildOrganicTube(bodyG, woodMat, [
          p0,
          new T.Vector3(p0.x + fx * fLen * 0.55, p0.y + fRise * 0.55, p0.z + fz * fLen * 0.55),
          new T.Vector3(p0.x + fx * fLen, p0.y + fRise, p0.z + fz * fLen),
        ], rMainFn(u) * 0.44, 0.010, 5, 4);
        recDwCol(fObj.curve, fObj.rFn, 2, 'bough');
        const fp = fObj.curve.getPointAt(0.55);
        buildOrganicTube(bodyG, woodMat, [
          fp,
          [fp.x + fx * 0.14 - sideSign * fz * 0.12, fp.y + 0.09, fp.z + fz * 0.14 + sideSign * fx * 0.12],
        ], 0.014, 0.005, 3, 3);
      }

      // 贴合圆木弧度的毛边绒苔贴片
      const mossN = tier === 0 ? 1 : tier === 1 ? 3 : 5;
      for (let m = 0; m < mossN; m++) {
        const mu = 0.18 + (m / Math.max(1, mossN)) * 0.58 + rn() * 0.08;
        const pt = mainLog.curve.getPointAt(mu);
        const mr = rMainFn(mu);
        const mw = 0.22 + rn() * 0.18;
        const mh = 0.18 + rn() * 0.15;
        const mGeo = new T.PlaneGeometry(mw, mh, 2, 2);
        const mpAttr = mGeo.attributes.position;
        for (let vi = 0; vi < mpAttr.count; vi++) {
          const lx = mpAttr.getX(vi), ly = mpAttr.getY(vi);
          mpAttr.setZ(vi, -((ly * ly) / Math.max(0.05, mr * 2.0)));
        }
        mGeo.computeVertexNormals();
        const mp = mesh(mGeo, mossCardMat, detailG, false, true);
        mp.position.set(pt.x, pt.y + mr * 0.92, pt.z + (rn() - 0.5) * mr * 0.25);
        mp.rotation.set(-Math.PI / 2 + (rn() - 0.5) * 0.20, (rn() - 0.5) * 0.4, rn() * TAU);
      }

      // 不对称河滩砾石群
      const stonePals = [0x7e7a72, 0x948978, 0x696d6e, 0x8a7e6d];
      const stoneMats = stonePals.map((hx, idx) => _wMat('mat_rcob_' + idx, hx, weathering, {
        roughness: 0.86, metalness: 0, rustWeight: 0, mossWeight: idx === 0 ? 0.25 : 0.08, stainWeight: 0.18, seed: seed + 19 + idx * 7
      }));
      const stoneCount = 6 + (tier >= 2 ? 3 : 0);
      for (let c = 0; c < stoneCount; c++) {
        const cu = c < 3 ? (0.04 + rn() * 0.22) : (0.28 + rn() * 0.56);
        const pt = mainLog.curve.getPointAt(cu);
        const side = (c === 0 || c === 3) ? -1 : 1;
        const dist = rMainFn(cu) + 0.07 + rn() * 0.18;
        const isLarge = c === 0 || c === 2;
        const rx = isLarge ? (0.11 + rn() * 0.07) : (0.038 + rn() * 0.045);
        const ry = isLarge ? (0.045 + rn() * 0.035) : (0.022 + rn() * 0.025);
        const rz = isLarge ? (0.085 + rn() * 0.06) : (0.032 + rn() * 0.040);
        makeGroundedCobble(detailG, stoneMats[c % stoneMats.length], pt.x + (rn() - 0.5) * 0.14, pt.z + side * dist, rx, ry, rz, rn() * TAU, c * 3.1 + seed);
      }

      // 贴根枯草/水草细茎
      const grassMat = _wMat('mat_drift_grass', tier >= 2 ? 0x9c8e58 : 0x5c8442, weathering, {
        roughness: 0.85, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.05, side: T.DoubleSide
      });
      for (let g = 0; g < 6; g++) {
        const gu = 0.18 + rn() * 0.45;
        const pt = mainLog.curve.getPointAt(gu);
        const side = g % 2 === 0 ? 1 : -1;
        const gx = pt.x + (rn() - 0.5) * 0.12;
        const gz = pt.z + side * (rMainFn(gu) + 0.03 + rn() * 0.06);
        const gh = 0.16 + rn() * 0.18;
        buildOrganicTube(detailG, grassMat, [
          [gx, 0.004, gz],
          [gx + (rn() - 0.5) * 0.08, gh * 0.65, gz + side * 0.06],
          [gx + (rn() - 0.5) * 0.16, gh * 0.85, gz + side * 0.14],
        ], 0.005, 0.001, 3, 3);
      }

      HKP.bindColliders(root, dwColliders);
      root.userData.staticBoxes = dwColliders.map(c => ({
        x0: +(Math.min(c.a[0], c.b[0]) - c.radius).toFixed(4),
        x1: +(Math.max(c.a[0], c.b[0]) + c.radius).toFixed(4),
        y0: +(Math.min(c.a[1], c.b[1]) - c.radius).toFixed(4),
        y1: +(Math.max(c.a[1], c.b[1]) + c.radius).toFixed(4),
        z0: +(Math.min(c.a[2], c.b[2]) - c.radius).toFixed(4),
        z1: +(Math.max(c.a[2], c.b[2]) + c.radius).toFixed(4),
        tag: c.tag,
      }));
      root.userData.getWorldColliders = () => {
        root.updateMatrixWorld(true);
        const scl = new T.Vector3();
        root.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), scl);
        const rMul = Math.max(scl.x, scl.y, scl.z);
        return dwColliders.map(c => {
          const a = new T.Vector3(...c.a).applyMatrix4(root.matrixWorld);
          const b = new T.Vector3(...c.b).applyMatrix4(root.matrixWorld);
          return { type: 'capsule', tag: c.tag, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], radius: c.radius * rMul };
        });
      };
    } else if (variant === 'reedClump') {
      // 深埋根团已延伸至 y<0，跳过整株最低点贴地抬升，保持 y=0 名义根高与坡面齐平
      emitGroundSnap = false;
      // ==================== 2. 水岸芦苇丛（真实多枝羽状蓬松苇穗 + 分层弯折苇秆 + 3D带状拱叶 + 顶点波浪风场 + 共享风动材质缓存） ====================
      const _rbCache = _getVineStemWindMat._rbCache || (_getVineStemWindMat._rbCache = new Map());
      const _getRbWindMat = (key, spec) => {
        if (_rbCache.has(key)) return _rbCache.get(key);
        const m = HKP.makeToonMat(Object.assign({}, spec, { unique: true }));
        _injectVineWindShader(m, true, false, false, false);
        _rbCache.set(key, m);
        return m;
      };
      const stalkHex = tier === 0 ? 0x5c8442 : tier === 1 ? 0x768a46 : tier === 2 ? 0x9c884c : 0xb29860;
      const stalkMat = _getRbWindMat('reed_stalk_' + stalkHex, { color: stalkHex, gradientMap: toonRamp });
      const leafMat = _getRbWindMat('reed_leaf_vc', { vertexColors: true, side: T.DoubleSide, gradientMap: toonRamp });
      const plumeMat = _getRbWindMat('reed_plume_vc', { vertexColors: true, side: T.DoubleSide, gradientMap: toonRamp });

      // 湿润水岸淤泥苔藓根团：紧凑顶部 (0.26×0.24) + 向下收窄深埋裙根至 y=-0.285m 以下，
      // 在 35° 陡坡或低水位裸露沙洲上整个裙根都埋入坡体，彻底杜绝扁平泥饼悬空翘边。
      const mudMat = _wMat('mat_reed_mud', 0x4e483c, weathering, { roughness: 0.94, metalness: 0, rustWeight: 0, mossWeight: 0.46, stainWeight: 0.12, seed: seed + 13 });
      const buildReedRootClodGeo = () => {
        const RX = 0.26, RZ = 0.24;
        // 顶部微拱 -> 地表最宽裙沿 -> 下方向内收窄 -> 底心 y=-0.285m 闭合（水密）
        const rings = [
          [0.070, 0.10], [0.046, 0.19], [0.010, 0.255], [0.000, 0.260],
          [-0.060, 0.268], [-0.145, 0.205], [-0.225, 0.125],
        ];
        const segs = 10;
        const ph1 = rn() * TAU, ph2 = rn() * TAU, ph3 = rn() * TAU;
        const pos = [], uv = [], idx = [];
        pos.push(0, 0.078, 0); uv.push(0.5, 0.5);
        for (let ri = 0; ri < rings.length; ri++) {
          const ry = rings[ri][0], rr = rings[ri][1];
          for (let s = 0; s < segs; s++) {
            const ang = (s / segs) * TAU;
            const radialNoise = 1.0
              + Math.sin(ang * 2.0 + ph1) * 0.10
              + Math.cos(ang * 3.0 + ph2) * 0.07
              + Math.sin(ang * 5.0 + ph3) * 0.04;
            const yJit = ri < 3 ? Math.sin(ang * 3.0 + ph2) * 0.010 * (1 - ri / 3) : 0;
            pos.push(Math.cos(ang) * RX * (rr / 0.26) * radialNoise, ry + yJit, Math.sin(ang) * RZ * (rr / 0.26) * radialNoise);
            uv.push(0.5 + Math.cos(ang) * (rr / 0.26) * 0.5, 0.5 + Math.sin(ang) * (rr / 0.26) * 0.5);
          }
        }
        const bottomIdx = pos.length / 3;
        pos.push(0, -0.285, 0); uv.push(0.5, 0.5);
        // 顶扇
        for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
        // 侧环带
        for (let ri = 0; ri < rings.length - 1; ri++) {
          const rowA = 1 + ri * segs, rowB = 1 + (ri + 1) * segs;
          for (let s = 0; s < segs; s++) {
            const sn = (s + 1) % segs;
            idx.push(rowA + s, rowA + sn, rowB + sn, rowA + s, rowB + sn, rowB + s);
          }
        }
        // 底扇（封闭底面）
        const lastRow = 1 + (rings.length - 1) * segs;
        for (let s = 0; s < segs; s++) idx.push(bottomIdx, lastRow + s, lastRow + ((s + 1) % segs));
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        return geo;
      };
      mesh(buildReedRootClodGeo(), mudMat, detailG, false, true);
      // 伴生小卵石收紧并下沉入根团（sd = 0.10..0.20, y = -0.025），不再外扩成漂浮碎石圈
      const stoneMat = _wMat('mat_reed_stone', 0x7c7a72, weathering, { roughness: 0.88, metalness: 0, rustWeight: 0, mossWeight: 0.28, stainWeight: 0.15, seed: seed + 37 });
      for (let st = 0; st < 3; st++) {
        const sa = st * 2.08 + rn() * 0.45, sd = 0.10 + rn() * 0.10;
        const cobble = makeGroundedCobble(detailG, stoneMat, Math.cos(sa) * sd, Math.sin(sa) * sd, 0.07 + rn() * 0.055, 0.034 + rn() * 0.025, 0.06 + rn() * 0.045, rn() * TAU, st + seed);
        cobble.position.y = -0.025;
      }

      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const bladeAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };
      const plumeAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      const bladePal = (tier === 0
        ? [0x2e6434, 0x3e7a3c, 0x528e44, 0x6ca24e]
        : tier === 1
          ? [0x386636, 0x527a3c, 0x6e8c44, 0x8ea04e]
          : tier === 2
            ? [0x686a3a, 0x867e44, 0xa29250, 0xbaa45e]
            : [0x6e5e3e, 0x88744e, 0xa28c62, 0xb8a278]
      ).map(c => new T.Color(c));

      const plumeBaseCol = new T.Color(tier === 0 ? 0xb49c88 : tier === 1 ? 0xc2ab8e : tier === 2 ? 0xc8b48e : 0xbca886);
      const plumeTipCol  = new T.Color(tier === 0 ? 0xf6efe6 : tier === 1 ? 0xf8f0dc : tier === 2 ? 0xf2e4c4 : 0xe4d4b4);

      // 辅助：推入一条真 3D 拱弯双折面披针苇叶（带自然弧度与叶尖下垂，零僵硬平面条！）
      const pushCurvedReedLeaf = (basePt, dirX, dirZ, len, wBase, swayBase, colBase, colTip) => {
        const segs = 3;
        const px = -dirZ, pz = dirX;
        const wC = _calcWaveCoord(basePt);
        const rings = [];
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const out = len * (t * 0.86 + t * t * 0.14);
          const h = len * (Math.sin(t * Math.PI * 0.72) * 0.42 - t * t * 0.24);
          const w = wBase * (1 - t * 0.90) * (0.75 + Math.sin(t * Math.PI) * 0.35);
          const cx = basePt.x + dirX * out;
          const cy = Math.max(0.015, basePt.y + h);
          const cz = basePt.z + dirZ * out;
          const fold = w * 0.28; // V形叶脉微折，立体光影更逼真
          rings.push([
            new T.Vector3(cx - px * w, cy + fold, cz - pz * w),
            new T.Vector3(cx, cy, cz),
            new T.Vector3(cx + px * w, cy + fold, cz + pz * w),
          ]);
        }
        const pushTri = (a, b, c, tA, tB, tC) => {
          const e1 = b.clone().sub(a), e2 = c.clone().sub(a);
          const n = new T.Vector3().crossVectors(e1, e2);
          if (n.lengthSq() < 1e-8) n.set(0, 1, 0); else n.normalize();
          const pts = [[a, tA], [b, tB], [c, tC]];
          for (const [p, tt] of pts) {
            bladeAcc.pos.push(p.x, p.y, p.z);
            bladeAcc.norm.push(n.x, n.y, n.z);
            const cc = colBase.clone().lerp(colTip, tt);
            bladeAcc.col.push(cc.r, cc.g, cc.b);
            bladeAcc.sway.push(swayBase + tt * 0.24, wC);
            bladeAcc.pivot.push(basePt.x, basePt.y, basePt.z);
            bladeAcc.drop.push(0, 0, 0);
          }
        };
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs, t1 = (s + 1) / segs;
          const r0 = rings[s], r1 = rings[s + 1];
          // 左半叶面
          pushTri(r0[0], r0[1], r1[1], t0, t0, t1);
          pushTri(r0[0], r1[1], r1[0], t0, t1, t1);
          // 右半叶面
          pushTri(r0[1], r0[2], r1[2], t0, t0, t1);
          pushTri(r0[1], r1[2], r1[1], t0, t1, t1);
        }
      };

      // 辅助：推入一束真实羽状蓬松芦苇圆锥花序（8~10 根弧形分叉羽毛小穗顺风飘逸展开，彻底告别圆锥雪糕！）
      const pushFeatheryReedPlume = (tipPt, tang, windX, windZ, pLen, swayVal) => {
        const wC = _calcWaveCoord(tipPt);
        const frondN = 5;
        // 主花序中轴细梗
        const axisEnd = tipPt.clone().addScaledVector(tang, pLen * 0.85).add(new T.Vector3(windX * pLen * 0.35, pLen * 0.15, windZ * pLen * 0.35));
        _pushTaperedTube(stemAcc, new T.CatmullRomCurve3([tipPt, tipPt.clone().lerp(axisEnd, 0.5), axisEnd]), 3, 3, u => 0.0038 * (1 - u * 0.6), u => swayVal + u * 0.10, 1.0, true);

        const pushPlumeRibbon = (p0, p1, p2, wMax, c0, c1) => {
          const side = new T.Vector3().subVectors(p2, p0).cross(new T.Vector3(0, 1, 0));
          if (side.lengthSq() < 1e-6) side.set(1, 0, 0); else side.normalize();
          const up = new T.Vector3().crossVectors(side, new T.Vector3().subVectors(p2, p0)).normalize();
          // 交叉双羽片，无论从哪个角度看都蓬松柔和！
          for (const axis of [side, up]) {
            const mL = p1.clone().addScaledVector(axis, -wMax);
            const mR = p1.clone().addScaledVector(axis, wMax);
            const tris = [[p0, mL, p2], [p0, p2, mR]];
            for (const [a, b, c] of tris) {
              const n = new T.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
              if (n.lengthSq() < 1e-8) n.set(0, 1, 0); else n.normalize();
              const colMap = [[a, c0, 0], [b, c0.clone().lerp(c1, 0.55), 0.5], [c, c1, 1.0]];
              for (const [pt, cc, tt] of colMap) {
                plumeAcc.pos.push(pt.x, pt.y, pt.z);
                plumeAcc.norm.push(n.x, n.y, n.z);
                plumeAcc.col.push(cc.r, cc.g, cc.b);
                plumeAcc.sway.push(swayVal + tt * 0.14, wC);
                plumeAcc.pivot.push(tipPt.x, tipPt.y, tipPt.z);
                plumeAcc.drop.push(0, 0, 0);
              }
            }
          }
        };

        for (let f = 0; f < frondN; f++) {
          const fu = 0.06 + (f / (frondN - 1)) * 0.78;
          const anchor = tipPt.clone().lerp(axisEnd, fu);
          const fAng = f * 2.399 + rn() * 0.45;
          const fLen = pLen * (0.48 - fu * 0.24) * (0.85 + rn() * 0.30);
          const spread = 0.055 + (1 - fu) * 0.065;
          // 小穗顺着微风方向柔顺拂扬下垂
          const dx = Math.cos(fAng) * spread + windX * fLen * 0.75;
          const dz = Math.sin(fAng) * spread + windZ * fLen * 0.75;
          const mid = anchor.clone().add(new T.Vector3(dx * 0.55, fLen * 0.52, dz * 0.55));
          const end = anchor.clone().add(new T.Vector3(dx, fLen * 0.34 - (1 - fu) * 0.04, dz));
          const c0 = plumeBaseCol.clone().lerp(plumeTipCol, fu * 0.45);
          const c1 = plumeTipCol.clone().multiplyScalar(0.94 + rn() * 0.10);
          pushPlumeRibbon(anchor, mid, end, 0.014 + (1 - fu) * 0.010, c0, c1);
        }
      };

      const windDir = rn() * TAU;
      const windX = Math.cos(windDir), windZ = Math.sin(windDir);
      const count = tier >= 3 ? 14 : 18;

      for (let i = 0; i < count; i++) {
        const isOuterLow = i >= Math.floor(count * 0.72); // 外圈 28% 低矮拱弯苇丛裙摆
        const a = (i / count) * TAU + (rn() - 0.5) * 0.42;
        const rad = isOuterLow ? (0.28 + rn() * 0.26) : Math.pow(rn(), 0.70) * 0.40;
        const sx = Math.cos(a) * rad, sz = Math.sin(a) * rad;
        const h = isOuterLow
          ? (0.48 + rn() * 0.38)
          : (1.12 + rn() * 0.78) * (1 - rad * 0.30);
        const lean = (isOuterLow ? (0.34 + rn() * 0.24) : (0.18 + rn() * 0.28)) * (tier >= 3 ? 1.45 : 1.0);
        const la = isOuterLow ? (a + (rn() - 0.5) * 0.45) : (windDir + (rn() - 0.5) * 0.85);
        const isBroken = tier >= 3 && !isOuterLow && i % 4 === 0;

        const tx = Math.cos(la) * lean, tz = Math.sin(la) * lean;
        const sCrv = isBroken
          ? new T.CatmullRomCurve3([
              new T.Vector3(sx, 0, sz),
              new T.Vector3(sx + tx * 0.35, h * 0.48, sz + tz * 0.35),
              new T.Vector3(sx + tx * 0.55, h * 0.52, sz + tz * 0.55),
              new T.Vector3(sx + tx * 1.45, h * 0.22, sz + tz * 1.45),
            ])
          : new T.CatmullRomCurve3([
              new T.Vector3(sx, 0, sz),
              new T.Vector3(sx + tx * 0.22, h * 0.38, sz + tz * 0.22),
              new T.Vector3(sx + tx * 0.65, h * 0.76, sz + tz * 0.65),
              new T.Vector3(sx + tx, h, sz + tz),
            ]);

        const sSwayFn = u => Math.pow(u, 1.35) * (isOuterLow ? 0.24 : 0.42);
        const rBaseS = isOuterLow ? 0.0065 : (0.0095 + rn() * 0.003);
        _pushTaperedTube(stemAcc, sCrv, 3, 3, u => Math.max(0.0025, rBaseS * (1 - u * 0.65)), sSwayFn, 1.6, true);

        // 顶生羽状蓬松苇穗（非外圈矮枝且未折断时 78% 抽穗）
        if (!isOuterLow && !isBroken && rn() < 0.78) {
          const tip = sCrv.getPoint(0.99);
          const tang = sCrv.getTangent(0.99).normalize();
          const pLen = 0.24 + rn() * 0.16;
          pushFeatheryReedPlume(tip, tang, windX, windZ, pLen, sSwayFn(0.99));
        }

        // 每株沿苇秆节间生长 3~5 片真 3D 拱弯披针苇叶（形成饱满自然的水岸苇丛体量）
        const bladeN = isOuterLow ? 2 : (tier >= 3 ? 2 : 3);
        for (let b = 0; b < bladeN; b++) {
          const bu = 0.14 + (b / Math.max(1, bladeN)) * 0.66 + rn() * 0.05;
          const bp = sCrv.getPoint(clamp(bu, 0.12, 0.84));
          const ba = (isOuterLow ? a : windDir) + (b % 2 === 0 ? 1 : -1) * (0.45 + rn() * 0.85);
          const bl = (0.30 + rn() * 0.22) * (1.0 - bu * 0.22);
          const c0 = bladePal[clamp(Math.floor(rn() * 2), 0, bladePal.length - 1)];
          const c1 = bladePal[clamp(2 + Math.floor(rn() * 2), 0, bladePal.length - 1)];
          pushCurvedReedLeaf(bp, Math.cos(ba), Math.sin(ba), bl, 0.018 + rn() * 0.007, sSwayFn(bu), c0, c1);
        }
      }

      // 细小芦苇秆/叶不投影（保留岸石投影轮廓，省去 30 万级阴影面）
      _buildTubeAccMesh(stemAcc, stalkMat, bodyG, false);
      if (bladeAcc.pos.length > 0) {
        const bg = new T.BufferGeometry();
        bg.setAttribute('position', new T.Float32BufferAttribute(bladeAcc.pos, 3));
        bg.setAttribute('normal', new T.Float32BufferAttribute(bladeAcc.norm, 3));
        bg.setAttribute('color', new T.Float32BufferAttribute(bladeAcc.col, 3));
        bg.setAttribute('aSway', new T.Float32BufferAttribute(bladeAcc.sway, 2));
        bg.setAttribute('aPivot', new T.Float32BufferAttribute(bladeAcc.pivot, 3));
        bg.setAttribute('aDrop', new T.Float32BufferAttribute(bladeAcc.drop, 3));
        mesh(bg, leafMat, bodyG, false, true);
      }
      if (plumeAcc.pos.length > 0) {
        const pg = new T.BufferGeometry();
        pg.setAttribute('position', new T.Float32BufferAttribute(plumeAcc.pos, 3));
        pg.setAttribute('normal', new T.Float32BufferAttribute(plumeAcc.norm, 3));
        pg.setAttribute('color', new T.Float32BufferAttribute(plumeAcc.col, 3));
        pg.setAttribute('aSway', new T.Float32BufferAttribute(plumeAcc.sway, 2));
        mesh(pg, plumeMat, bodyG, false, true);
      }

      root.userData.colliders = [HKP.colliderCylinder('reed_trigger', [0, 0, 0], [0, 1.35, 0], 0.58, { kind: 'trigger' })];
      HKP.attachElectronicFX(root, {
        id: 'riverbankProps_reedClump',
      studioOnly: true,
        label: '水岸风浪拂苇',
        onTrigger(api) {
          api.state = 'wind_wave';
          api.statusText = '河面清风拂过芦苇丛，银白羽穗随风波浪倾伏';
          api.audioHint = 'reed_wind_rustle';
        },
        onReset() {},
        onUpdate() {}
      });
    } else if (variant === 'susukiClump') {
      // ==================== 3. 里山秋日芒草丛（实心拱弯芒秆 + V脊垂叶 + 立体蓬松多瓣银米羽穗 + GPU风浪伏倒） ====================
      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const leafAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      const stalkHex = tier === 0 ? 0x6a8646 : tier === 1 ? 0x9aa052 : tier === 2 ? 0xa48e4e : 0x827048;
      const _rbCache2 = _getVineStemWindMat._rbCache || (_getVineStemWindMat._rbCache = new Map());
      let stalkMat = _rbCache2.get('susuki_stalk_' + stalkHex);
      if (!stalkMat) {
        stalkMat = HKP.makeToonMat({ color: stalkHex, gradientMap: toonRamp, unique: true });
        _injectVineWindShader(stalkMat, true, false, false, false);
        _rbCache2.set('susuki_stalk_' + stalkHex, stalkMat);
      }

      // 底部高分段柔缓河岸土丘 + 贴地自然卵石
      const soilMat = _wMat('mat_susuki_soil', 0x5c5244, weathering, { roughness: 0.96, metalness: 0, rustWeight: 0, mossWeight: 0.30, stainWeight: 0.08, seed: seed + 13 });
      mesh(_buildOrganicMoundGeo(0.46, 0.075, 0.44, rn, 2, 8), soilMat, detailG, false, true);
      const stoneMat = _wMat('mat_susuki_stone', 0x7c7a72, weathering, { roughness: 0.88, metalness: 0, rustWeight: 0, mossWeight: 0.22, stainWeight: 0.14, seed: seed + 29 });
      for (let st = 0; st < 2; st++) {
        const sa = st * 3.1 + rn() * 0.5, sd = 0.22 + rn() * 0.26;
        makeGroundedCobble(detailG, stoneMat, Math.cos(sa) * sd, Math.sin(sa) * sd, 0.06 + rn() * 0.045, 0.03 + rn() * 0.02, 0.05 + rn() * 0.04, rn() * TAU, st + seed);
      }

      const bladeCols = (tier === 0 ? [0x58823c, 0x749a48, 0x92ad56] : tier === 1 ? [0x829446, 0xa8a654, 0xc4b668] : tier === 2 ? [0x928246, 0xae9654, 0x806c40] : [0x74623c, 0x8a7448, 0x625236]).map(c => new T.Color(c));
      const plumeCols = (tier === 0 ? [0xebe6d6, 0xf6f2e6, 0xdfd8c4] : tier === 1 ? [0xe8d9b8, 0xf5ebd2, 0xd8c69e] : tier === 2 ? [0xd6c4a0, 0xe4d4b4, 0xc0ac88] : [0xb4a282, 0xc4b494, 0x9c8c70]).map(c => new T.Color(c));

      const windA = rn() * TAU;
      const stalkN = tier >= 3 ? 7 : 9;
      const upWorld = new T.Vector3(0, 1, 0);

      for (let i = 0; i < stalkN; i++) {
        const a = (i / stalkN) * TAU + (rn() - 0.5) * 0.42;
        const rad = Math.pow(rn(), 0.65) * 0.32;
        const sx = Math.cos(a) * rad, sz = Math.sin(a) * rad;
        const h = (0.95 + rn() * 0.68) * (1 - rad * 0.35);
        const la = a * 0.55 + windA * 0.45 + (rn() - 0.5) * 0.7;
        const lean = (0.24 + rn() * 0.32) * (tier >= 3 ? 1.55 : 1.0);
        const isBroken = tier >= 3 && i % 4 === 0;

        const crv = isBroken
          ? new T.CatmullRomCurve3([
              new T.Vector3(sx, 0, sz),
              new T.Vector3(sx + Math.cos(la) * lean * 0.38, h * 0.46, sz + Math.sin(la) * lean * 0.38),
              new T.Vector3(sx + Math.cos(la) * lean * 1.15, h * 0.24, sz + Math.sin(la) * lean * 1.15),
            ])
          : new T.CatmullRomCurve3([
              new T.Vector3(sx, 0, sz),
              new T.Vector3(sx + Math.cos(la) * lean * 0.26, h * 0.42, sz + Math.sin(la) * lean * 0.26),
              new T.Vector3(sx + Math.cos(la) * lean * 0.70, h * 0.78, sz + Math.sin(la) * lean * 0.70),
              new T.Vector3(sx + Math.cos(la) * lean, h, sz + Math.sin(la) * lean),
            ]);
        const sSwayFn = u => Math.pow(u, 1.35) * 0.58;
        _pushTaperedTube(stemAcc, crv, 4, 3, u => (0.009 + rn() * 0.003) * (1 - u * 0.65), sSwayFn, 1.8, true);

        // 沿芒秆生出 2~3 条细长拱形 3D 折叶（实锚在芒秆上，随风同步摇曳！）
        const bladeN = 2 + (rn() > 0.65 ? 1 : 0);
        for (let b = 0; b < bladeN; b++) {
          const bu = 0.14 + b * 0.19 + rn() * 0.06;
          const bp = crv.getPoint(bu);
          const bAng = a + (b % 2 === 0 ? 0.8 : -0.8) + (rn() - 0.5) * 0.6;
          const bLen = 0.34 + rn() * 0.24;
          const bCol = bladeCols[(i + b) % bladeCols.length];
          const bDir1 = new T.Vector3(Math.cos(bAng) * 0.72, 0.68, Math.sin(bAng) * 0.72).normalize();
          const bMid = bp.clone().addScaledVector(bDir1, bLen * 0.52);
          const bTip = bMid.clone().add(new T.Vector3(Math.cos(bAng) * bLen * 0.56, -bLen * 0.18, Math.sin(bAng) * bLen * 0.56));
          const bSide = new T.Vector3(-Math.sin(bAng), 0, Math.cos(bAng));
          const w0 = 0.015, w1 = 0.010;
          const wC = _calcWaveCoord(bp);
          const bW = sSwayFn(bu);
          const noDrop = [0, 0, 0];
          const pL0 = bp.clone().addScaledVector(bSide, -w0), pR0 = bp.clone().addScaledVector(bSide, w0);
          const pL1 = bMid.clone().addScaledVector(bSide, -w1), pR1 = bMid.clone().addScaledVector(bSide, w1);
          _pushFacetTri(leafAcc, pL0, pL1, pR0, bCol, 0.94, bW, wC, bp, noDrop, 0.85);
          _pushFacetTri(leafAcc, pR0, pL1, pR1, bCol, 1.02, bW, wC, bp, noDrop, 0.85);
          _pushFacetTri(leafAcc, pL1, bTip, pR1, bCol, 1.06, bW, wC, bp, noDrop, 0.85);
        }

        // 顶端立体蓬松多瓣银米芒穗（5 瓣放射羽毛状穗尖，强风下少量芒絮可飘散！）
        if (!isBroken && rn() < 0.85) {
          const tip = crv.getPoint(1.0);
          const tipTan = crv.getTangent(1.0).normalize();
          const wC = _calcWaveCoord(tip);
          const bW = sSwayFn(1.0);
          const pCol = plumeCols[i % plumeCols.length];
          const sideA = new T.Vector3().crossVectors(upWorld, tipTan);
          if (sideA.lengthSq() < 1e-4) sideA.set(1, 0, 0); else sideA.normalize();
          const sideB = new T.Vector3().crossVectors(tipTan, sideA).normalize();
          for (let fr = 0; fr < 3; fr++) {
            const fa = (fr / 3) * TAU + i * 0.7;
            const spread = 0.22 + (fr % 2) * 0.14;
            const fDir = tipTan.clone().addScaledVector(sideA, Math.cos(fa) * spread).addScaledVector(sideB, Math.sin(fa) * spread).normalize();
            const fLen = (0.20 + rn() * 0.12) * (fr === 0 ? 1.15 : 0.92);
            const fW = 0.030 + rn() * 0.012;
            const fSide = new T.Vector3().crossVectors(fDir, upWorld);
            if (fSide.lengthSq() < 1e-4) fSide.set(1, 0, 0); else fSide.normalize();
            const fMid = tip.clone().addScaledVector(fDir, fLen * 0.45);
            const fEnd = tip.clone().addScaledVector(fDir, fLen);
            const dp = (fr === 4 && rn() < 0.45) ? [0.30 + rn() * 0.20, 14.0 + rn() * 10.0, rn()] : [0, 0, 0];
            _pushFacetTri(leafAcc, tip, fMid.clone().addScaledVector(fSide, -fW), fEnd, pCol, 0.96, bW, wC, tip, dp, 0.95);
            _pushFacetTri(leafAcc, tip, fEnd, fMid.clone().addScaledVector(fSide,  fW), pCol, 1.06, bW, wC, tip, dp, 0.95);
          }
        }
      }

      // 细小芦苇秆/叶不投影（保留岸石投影轮廓，省去 30 万级阴影面）
      _buildTubeAccMesh(stemAcc, stalkMat, bodyG, false);
      _buildHero3DLeafMesh(leafAcc, 'ginkgo', bodyG, false);

      root.userData.colliders = [HKP.colliderCylinder('susuki_trigger', [0, 0, 0], [0, 1.35, 0], 0.56, { kind: 'trigger' })];
      HKP.attachElectronicFX(root, {
        id: 'riverbankProps_susukiClump',
      studioOnly: true,
        label: '秋风拂动芒草浪',
        onTrigger(api) {
          api.state = 'wind_wave';
          api.statusText = '秋风吹过里山芒草丛，银白色羽穗随风起浪轻摆';
          api.audioHint = 'reed_wind_rustle';
        },
        onReset() {},
        onUpdate() {}
      });

    } else if (variant === 'wildRoseBush') {
      // ==================== 4. 水岸野蔷薇灌木（零西兰花绿球！15条喷泉拱形蔷薇蔓 + 羽状复叶 + 双层杯状重瓣野蔷薇花序 + 蔷薇红果） ====================
      const caneHex = tier >= 2 ? 0x5c4c3c : 0x485e36;
      const _rbCache3 = _getVineStemWindMat._rbCache || (_getVineStemWindMat._rbCache = new Map());
      let caneMat = _rbCache3.get('rose_cane_' + caneHex);
      if (!caneMat) {
        caneMat = HKP.makeToonMat({ color: caneHex, gradientMap: toonRamp, unique: true });
        _injectVineWindShader(caneMat, true, false, false, false);
        _rbCache3.set('rose_cane_' + caneHex, caneMat);
      }
      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const leafAcc = { pos: [], norm: [], col: [], sway: [], pivot: [], drop: [] };

      // 柔和贴地腐殖苔藓土床 + 河岸卵石
      const soilMat = _wMat('mat_rose_soil', 0x564c3e, weathering, { roughness: 0.96, metalness: 0, rustWeight: 0, mossWeight: 0.42, stainWeight: 0.08, seed: seed + 19 });
      mesh(_buildOrganicMoundGeo(0.48, 0.075, 0.45, rn, 3, 10), soilMat, detailG, false, true);
      const stoneMat = _wMat('mat_rose_stone', 0x807c74, weathering, { roughness: 0.88, metalness: 0, rustWeight: 0, mossWeight: 0.25, stainWeight: 0.14, seed: seed + 31 });
      for (let st = 0; st < 4; st++) {
        const sa = st * 1.58 + rn() * 0.45, sd = 0.28 + rn() * 0.24;
        makeGroundedCobble(detailG, stoneMat, Math.cos(sa) * sd, Math.sin(sa) * sd, 0.07 + rn() * 0.05, 0.036 + rn() * 0.025, 0.065 + rn() * 0.045, rn() * TAU, st + seed);
      }

      const roseLeafPal = (tier === 0
        ? [0x265832, 0x346e3c, 0x448646, 0x589c52, 0x74b460]
        : tier === 1
          ? [0x245030, 0x32663a, 0x427c44, 0x56924e, 0x6ea85c]
          : tier === 2
            ? [0x2c462a, 0x3e5c34, 0x54703e, 0x6e8248, 0x8c9252]
            : [0x3c3626, 0x50462e, 0x665838, 0x7a6842, 0x8e7a50]
      ).map(c => new T.Color(c));

      // 日式野蔷薇（ノイバラ）自然粉白/淡绯/奶油色系 + 暖金花蕊
      const rosePetalCols = [0xfff4f6, 0xfad2de, 0xf2a6be, 0xffe8ec, 0xe884a4].map(c => new T.Color(c));
      const stamenCol = new T.Color(0xf2be3c);
      const hipMat = _wMat('mat_rosehip', 0xb83828, weathering * 0.3, { roughness: 0.52, metalness: 0, rustWeight: 0, mossWeight: 0, stainWeight: 0.04 });
      const hipGeo = new T.SphereGeometry(0.015, 6, 5);
      hipGeo.scale(0.88, 1.25, 0.88);

      const roseDropFn = (isDry) => {
        if (rn() < (isDry ? 0.36 : 0.22)) return [isDry ? 0.24 : 0.32 + rn() * 0.22, 16.0 + rn() * 12.0, rn()];
        return [0, 0, 0];
      };

      const caneN = tier >= 3 ? 8 : 10;
      const upWorld = new T.Vector3(0, 1, 0);

      for (let i = 0; i < caneN; i++) {
        const isInner = i < 5;
        const a = (i / caneN) * TAU + (rn() - 0.5) * 0.36;
        const reach = isInner ? (0.34 + rn() * 0.22) : (0.58 + rn() * 0.34);
        const peakH = isInner ? (0.68 + rn() * 0.28) : (0.54 + rn() * 0.28);
        const endH = isInner ? (peakH * 0.82) : (peakH * (0.42 + rn() * 0.28)); // 外圈蔷薇蔓优雅拱垂！
        const isDeadCane = tier >= 3 && i % 3 === 0;
        const ca = Math.cos(a), sa = Math.sin(a);
        const baseOff = isInner ? 0.06 : 0.14;

        const cCrv = new T.CatmullRomCurve3([
          new T.Vector3(ca * baseOff, 0.015, sa * baseOff),
          new T.Vector3(ca * reach * 0.36, peakH * 0.78, sa * reach * 0.36),
          new T.Vector3(ca * reach * 0.72, peakH, sa * reach * 0.72),
          new T.Vector3(ca * reach, Math.max(0.12, endH), sa * reach),
        ]);
        const cSwayFn = u => Math.pow(u, 1.25) * 0.32;
        const rCFn = u => (isInner ? 0.013 : 0.011) * (1 - u * 0.68) + 0.003;
        _pushTaperedTube(stemAcc, cCrv, 5, 3, rCFn, cSwayFn, 1.8, true);

        if (isDeadCane) {
          _pushDeadSnagBranchTree(stemAcc, leafAcc, cCrv, rCFn, cSwayFn, roseLeafPal, {
            rn, species: 'bush', pickDropFn: roseDropFn, keepWitheredTuft: false
          });
          continue;
        }

        // 沿整条拱形蔷薇蔓从基部起密生 9~11 组纯 3D 三出羽状复叶（彻底消除底部光杆！）
        const leafNodes = tier >= 3 ? 4 : tier === 2 ? 5 : 7;
        for (let k = 0; k < leafNodes; k++) {
          const u = 0.09 + (k / Math.max(1, leafNodes - 1)) * 0.87;
          const pt = cCrv.getPoint(clamp(u, 0.08, 0.96));
          const tang = cCrv.getTangent(clamp(u, 0.08, 0.96)).normalize();
          const side = new T.Vector3().crossVectors(upWorld, tang);
          if (side.lengthSq() < 1e-4) side.set(1, 0, 0); else side.normalize();
          const sideSign = k % 2 === 0 ? 1 : -1;
          const lDir = tang.clone().multiplyScalar(0.42).addScaledVector(side, sideSign * 0.84).add(new T.Vector3(0, 0.22 + (rn() - 0.5) * 0.25, 0)).normalize();
          const face = upWorld.clone().lerp(lDir, 0.28).normalize();
          const sz = (0.140 + rn() * 0.067) * (1.10 - u * 0.24);
          const col = roseLeafPal[clamp(Math.floor(u * 2.5 + rn() * 2.5), 0, roseLeafPal.length - 1)].clone().multiplyScalar(0.88 + rn() * 0.18);
          _push3DRoseCompoundLeaf(leafAcc, pt, lDir, sz, col, face, cSwayFn(u), _calcWaveCoord(pt), roseDropFn(tier >= 3), 0.92);
          // 下中段及偶数节对侧补生复叶，形成饱满丰厚的灌木质感
          if ((u < 0.48 && k % 2 === 0) && tier < 3) {
            const lDir2 = tang.clone().multiplyScalar(0.32).addScaledVector(side, -sideSign * 0.80).add(new T.Vector3(0, 0.30, 0)).normalize();
            _push3DRoseCompoundLeaf(leafAcc, pt, lDir2, sz * 0.86, col.clone().multiplyScalar(0.90), face, cSwayFn(u), _calcWaveCoord(pt), [0, 0, 0], 0.85);
          }
        }

        // 在拱枝中后段生出 1~2 根短花枝，每枝顶着 2~3 朵自然簇生（伞房花序）的双层杯状野蔷薇！
        const sprayN = tier === 0 ? 2 : tier === 1 ? 2 : 1;
        for (let sp = 0; sp < sprayN; sp++) {
          if (tier >= 3 && (i + sp) % 2 === 1) continue;
          const su = sp === 0 ? (0.58 + rn() * 0.14) : (0.86 + rn() * 0.10);
          const sp0 = cCrv.getPoint(clamp(su, 0.52, 0.98));
          const bW = cSwayFn(su);
          const subFlowers = tier <= 1 ? (1 + (rn() > 0.55 ? 1 : 0)) : 1;
          for (let f = 0; f < subFlowers; f++) {
            const fa = a + (f - 1) * 1.15 + rn() * 0.5;
            const sLen = 0.055 + rn() * 0.045;
            const fPos = sp0.clone().add(new T.Vector3(Math.cos(fa) * sLen, 0.045 + rn() * 0.045, Math.sin(fa) * sLen));
            _pushTaperedTube(stemAcc, new T.CatmullRomCurve3([sp0, fPos]), 3, 3, u => 0.004 * (1 - u * 0.35), () => bW + 0.04, 1.0, true);
            const fNorm = new T.Vector3(Math.cos(fa) * 0.38, 0.88, Math.sin(fa) * 0.38).normalize();
            const pCol = rosePetalCols[(i + sp + f + seed) % rosePetalCols.length].clone().multiplyScalar(tier >= 3 ? 0.74 : 1.0);
            _push3DWildRoseBlossom(leafAcc, fPos, fNorm, 0.046 + rn() * 0.018, pCol, stamenCol, bW + 0.04, _calcWaveCoord(fPos), roseDropFn(tier >= 3), 0.95);
          }
          // T2/T3 秋末废土态结出点点红润野蔷薇果（rosehips）
          if (tier >= 2 && sp === 0 && rn() < 0.75) {
            const hp = mesh(hipGeo, hipMat, detailG, true, true);
            hp.position.copy(sp0).add(new T.Vector3(0, 0.025, 0));
          }
        }
      }

      // 贴地低矮外扩基生嫩枝裙摆（8 条贴近土丘向外拱展的短枝，彻底包覆根部形成真正蓬松的野生灌木丛！）
      const skirtN = tier >= 3 ? 4 : 6;
      for (let sk = 0; sk < skirtN; sk++) {
        const sa = (sk / skirtN) * TAU + 0.31 + (rn() - 0.5) * 0.35;
        const sReach = 0.38 + rn() * 0.24;
        const sPeak = 0.24 + rn() * 0.16;
        const sca = Math.cos(sa), ssa = Math.sin(sa);
        const sCrv = new T.CatmullRomCurve3([
          new T.Vector3(sca * 0.09, 0.015, ssa * 0.09),
          new T.Vector3(sca * sReach * 0.45, sPeak, ssa * sReach * 0.45),
          new T.Vector3(sca * sReach, 0.08 + rn() * 0.08, ssa * sReach),
        ]);
        const sSway = u => Math.pow(u, 1.3) * 0.22;
        _pushTaperedTube(stemAcc, sCrv, 4, 3, u => 0.008 * (1 - u * 0.65) + 0.0025, sSway, 1.2, true);
        const sLeaves = tier >= 3 ? 2 : 4;
        for (let k = 0; k < sLeaves; k++) {
          const u = 0.18 + (k / Math.max(1, sLeaves - 1)) * 0.78;
          const pt = sCrv.getPoint(clamp(u, 0.15, 0.96));
          const tang = sCrv.getTangent(clamp(u, 0.15, 0.96)).normalize();
          const side = new T.Vector3().crossVectors(upWorld, tang);
          if (side.lengthSq() < 1e-4) side.set(1, 0, 0); else side.normalize();
          const lDir = tang.clone().multiplyScalar(0.35).addScaledVector(side, (k % 2 === 0 ? 1 : -1) * 0.85).add(new T.Vector3(0, 0.28, 0)).normalize();
          const face = upWorld.clone().lerp(lDir, 0.25).normalize();
          const sz = (0.135 + rn() * 0.055) * (1.05 - u * 0.20);
          const col = roseLeafPal[clamp(Math.floor(rn() * 3), 0, roseLeafPal.length - 1)].clone().multiplyScalar(0.84 + rn() * 0.16);
          _push3DRoseCompoundLeaf(leafAcc, pt, lDir, sz, col, face, sSway(u), _calcWaveCoord(pt), [0, 0, 0], 0.90);
        }
      }

      _buildTubeAccMesh(stemAcc, caneMat, bodyG, true);
      _buildHero3DLeafMesh(leafAcc, 'bush', bodyG);

      root.userData.colliders = [HKP.colliderCylinder('rose_trigger', [0, 0, 0], [0, 1.15, 0], 0.66, { kind: 'trigger' })];
      HKP.attachElectronicFX(root, {
        id: 'riverbankProps_wildRoseBush',
      studioOnly: true,
        label: '微风拂落蔷薇花瓣',
        onTrigger(api) {
          api.state = 'wind_wave';
          api.statusText = '微风拂过拱形野蔷薇花丛，粉白重瓣轻颤飘落';
          api.audioHint = 'tree_wind_rustle';
        },
        onReset() {},
        onUpdate() {}
      });
    } else if (variant === 'lilyPadCluster') {
      // 3D 立体杯状睡莲叶簇 + 放射叶脉 + 水下弯曲叶柄 + 双层立体睡莲花冠（4 态风化演替）
      const padCount = opts.count ?? (tier >= 3 ? 2 : 4);
      const baseR = opts.padRadius ?? (0.16 + rn() * 0.06);
      const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
      const padAcc = { pos: [], col: [], idx: [] };
      const stemMat = HKP.makeWeatheredMat(0x3a5d34, { seed: seed + 17, weathering, style: 'wood', noSnow: true });
      const cCenter = new T.Color(tier >= 3 ? 0x5c6438 : 0x3b6e3c);
      const cMid    = new T.Color(tier >= 3 ? 0x76783e : (tier === 2 ? 0x5b823c : 0x4f8c44));
      const cRim    = new T.Color(tier >= 3 ? 0x8e7c44 : (tier === 2 ? 0x889444 : 0x6ea84c));

      const pushSculptedPad = (cx, cy, cz, rad, notchAng) => {
        const segU = 12, segR = 2;
        const span = TAU - (tier >= 3 ? 0.95 : 0.42);
        const startA = notchAng + (TAU - span) * 0.5;
        const baseIdx = padAcc.pos.length / 3;
        padAcc.pos.push(cx, cy - 0.004, cz);
        padAcc.col.push(cCenter.r, cCenter.g, cCenter.b);
        for (let r = 1; r <= segR; r++) {
          const frac = r / segR;
          for (let s = 0; s <= segU; s++) {
            const u = s / segU;
            const a = startA + u * span;
            const veinWave = Math.sin(u * Math.PI * 10) * 0.0025 * frac;
            const edgeCurl = (r === segR) ? (0.010 + (tier >= 2 ? 0.012 : 0)) : (frac * 0.005);
            const nibble = (tier >= 2 && s % 5 === 2 && r === segR) ? 0.86 : 1.0;
            const rr = rad * frac * nibble;
            const px = cx + Math.cos(a) * rr;
            const pz = cz + Math.sin(a) * rr * 0.92;
            const py = cy + edgeCurl + veinWave;
            padAcc.pos.push(px, py, pz);
            const col = cCenter.clone().lerp(cMid, Math.min(1, frac * 1.15)).lerp(cRim, Math.max(0, (frac - 0.55) * 2.2));
            padAcc.col.push(col.r, col.g, col.b);
          }
        }
        const stride = segU + 1;
        for (let s = 0; s < segU; s++) {
          padAcc.idx.push(baseIdx, baseIdx + 1 + s + 1, baseIdx + 1 + s);
        }
        for (let r = 0; r < segR - 1; r++) {
          const row0 = baseIdx + 1 + r * stride;
          const row1 = baseIdx + 1 + (r + 1) * stride;
          for (let s = 0; s < segU; s++) {
            padAcc.idx.push(row0 + s, row0 + s + 1, row1 + s, row0 + s + 1, row1 + s + 1, row1 + s);
          }
        }
      };

      const pushLotusFlower = (cx, cy, cz, fRad) => {
        const outerCol = new T.Color(0xec86a0);
        const innerCol = new T.Color(0xfbe8ee);
        const coreCol = new T.Color(0xf2b83e);
        const rings = [
          { n: 7, len: fRad, w: fRad * 0.42, tilt: 0.48, yOff: 0.008, col: outerCol },
          { n: 6, len: fRad * 0.78, w: fRad * 0.34, tilt: 0.88, yOff: 0.014, col: innerCol },
        ];
        const rot0 = rn() * TAU;
        for (const rg of rings) {
          for (let k = 0; k < rg.n; k++) {
            const a = rot0 + (k / rg.n) * TAU + (rg.n === 6 ? 0.25 : 0);
            const ca = Math.cos(a), sa = Math.sin(a);
            const pBase = padAcc.pos.length / 3;
            const rx = -sa * rg.w * 0.5, rz = ca * rg.w * 0.5;
            const midR = rg.len * 0.55, midY = rg.yOff + Math.sin(rg.tilt) * rg.len * 0.45;
            const tipR = rg.len * Math.cos(rg.tilt * 0.55), tipY = rg.yOff + Math.sin(rg.tilt) * rg.len;
            const pts = [
              [cx, cy + rg.yOff, cz],
              [cx + ca * midR + rx, cy + midY, cz + sa * midR + rz],
              [cx + ca * tipR, cy + tipY, cz + sa * tipR],
              [cx + ca * midR - rx, cy + midY, cz + sa * midR - rz],
            ];
            for (let pi = 0; pi < 4; pi++) {
              padAcc.pos.push(pts[pi][0], pts[pi][1], pts[pi][2]);
              const c = pi === 0 ? innerCol : rg.col;
              padAcc.col.push(c.r, c.g, c.b);
            }
            padAcc.idx.push(pBase, pBase + 1, pBase + 2, pBase, pBase + 2, pBase + 3);
          }
        }
        const stamen = mesh(new T.SphereGeometry(fRad * 0.22, 6, 4), HKP.makeToonMat({ color: coreCol.getHex(), gradientMap: toonRamp, noSnow: true }), detailG, false, true);
        stamen.position.set(cx, cy + 0.022, cz);
        stamen.scale.set(1, 0.75, 1);
      };

      for (let p = 0; p < padCount; p++) {
        const ang = (p / Math.max(1, padCount)) * TAU + (rn() - 0.5) * 0.55;
        const dist = p === 0 ? 0 : baseR * (1.22 + rn() * 0.75);
        const px = Math.cos(ang) * dist;
        const pz = Math.sin(ang) * dist;
        const py = 0.006 + p * 0.0025;
        const r = baseR * (p === 0 ? 1.0 : (0.64 + rn() * 0.30));
        pushSculptedPad(px, py, pz, r, rn() * TAU);
        const sCrv = new T.CatmullRomCurve3([
          V(px, py - 0.004, pz),
          V(px * 0.82 + (rn() - 0.5) * 0.05, -0.10, pz * 0.82 + (rn() - 0.5) * 0.05),
          V(px * 0.55, -0.24, pz * 0.55),
        ]);
        _pushTaperedTube(stemAcc, sCrv, 4, 3, () => 0.007, () => 0, 1.0, false);
        if (tier <= 2 && (p === 0 || (p === 1 && tier <= 1 && r > 0.14))) {
          pushLotusFlower(px + (rn() - 0.5) * r * 0.22, py + 0.006, pz + (rn() - 0.5) * r * 0.22, r * 0.44);
        }
      }

      if (padAcc.pos.length) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(padAcc.pos, 3));
        g.setAttribute('color', new T.Float32BufferAttribute(padAcc.col, 3));
        g.setIndex(padAcc.idx);
        g.computeVertexNormals();
        const padMat = HKP.makeToonMat({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide, noSnow: true });
        const pm = new T.Mesh(g, padMat);
        pm.castShadow = false;
        pm.receiveShadow = true;
        bodyG.add(pm);
      }
      _buildTubeAccMesh(stemAcc, stemMat, detailG, false);
      root.userData.hkGroundExempt = { reason: 'water_surface_mounted', note: '浮水睡莲叶簇' };
      root.userData.colliders = [HKP.colliderCylinder('lily_trigger', [0, -0.02, 0], [0, 0.08, 0], baseR * 2.2, { kind: 'trigger' })];
    }

    if (!Array.isArray(root.userData.colliders)) root.userData.colliders = [];
    if (variant !== 'lilyPadCluster' && emitGroundSnap) HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, detail: detailG }, 'foliage_erosion/riverbankProps', seed, weathering);
  }



  // 6. 自然山坡景观岩石（青苔巨石 / 塌方棱角巨岩）— 多球体精确碰撞簇（支持 climbable 可踩踏 / solid 实心）
  function buildLandscapeRocks(parent, opts = {}) {
    const variant = opts.variant || 'mossBoulder';
    const weathering = opts.weathering ?? 0.55;
    const seed = opts.seed ?? 101;
    const climbable = opts.climbable != null ? !!opts.climbable : (variant === 'mossBoulder');
    const isRubble = variant === 'rubbleStone';
    const sx = opts.sx ?? (isRubble ? 0.42 : (variant === 'landslideRock' ? 1.75 : 1.65));
    const sy = opts.sy ?? (isRubble ? 0.26 : (variant === 'landslideRock' ? 1.45 : 1.10));
    const sz = opts.sz ?? (isRubble ? 0.36 : (variant === 'landslideRock' ? 1.60 : 1.45));
    const rn = HKP.makeRng(seed * 911 + variant.length * 67);
    const root = HKP.createPropRoot(parent, opts, 'prop_landscapeRocks_' + variant, 'foliage_erosion/landscapeRocks');
    const rockG = group(root, 0, 0, 0, 'rock');
    const detailG = group(root, 0, 0, 0, 'detail');

    const baseHex = isRubble
      ? (seed % 2 === 0 ? 0x7c7b74 : 0x676964)
      : (variant === 'landslideRock'
        ? (weathering > 0.6 ? 0x57544f : 0x67645e)
        : (weathering > 0.6 ? 0x697062 : 0x7a8072));
    const rockMat = HKP.makeWeatheredMat
      ? HKP.makeWeatheredMat(baseHex, { seed, weathering, style: isRubble ? 'concrete' : 'stone' })
      : HKP.makeToonMat({ color: baseHex, gradientMap: toonRamp });

    const isChunky = variant === 'landslideRock' || isRubble;
    const geo = new T.IcosahedronGeometry(0.5, isChunky ? 1 : 2);
    const pos = geo.attributes.position;
    const v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n1 = Math.sin(v.x * 5.2 + seed) * Math.cos(v.y * 4.8 + seed * 0.7) * Math.sin(v.z * 5.6 - seed * 0.4);
      const n2 = Math.cos(v.x * 11.3 - seed * 1.3) * Math.sin(v.z * 9.7 + seed * 0.9);
      const amp = isChunky ? 0.24 : 0.15;
      const d = 1.0 + n1 * amp + n2 * (amp * 0.38);
      // 平底压实，避免悬空圆底
      const flatY = v.y < -0.18 ? -0.18 + (v.y + 0.18) * 0.35 : v.y;
      pos.setXYZ(i, v.x * sx * d, (flatY + 0.36) * sy * d, v.z * sz * d);
    }
    geo.computeVertexNormals();
    const rockMesh = new T.Mesh(geo, rockMat);
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    rockG.add(rockMesh);
    if (typeof outline === 'function' && typeof lineInk !== 'undefined') {
      outline(rockMesh, lineInk, isChunky ? 26 : 32);
    }

    // 青苔巨石顶部增加有机苔藓盖帽与小碎石点缀
    if (variant === 'mossBoulder') {
      const mossMat = HKP.makeToonMat({
        color: weathering > 0.65 ? 0x5c7f3b : 0x6c9144,
        gradientMap: toonRamp,
      });
      const mGeo = new T.SphereGeometry(0.42, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.48);
      mGeo.scale(sx * 0.88, sy * 0.42, sz * 0.84);
      const mMesh = new T.Mesh(mGeo, mossMat);
      mMesh.position.set(0, sy * 0.56, 0);
      mMesh.castShadow = false;
      mMesh.receiveShadow = true;
      detailG.add(mMesh);
    }

    // 先贴地校准，再严格按真实外包络生成 1+4 贴合多球体碰撞簇（绝不缩在石内、绝不穿出石底！）
    HKP.snapToGround(root, 0);
    root.updateMatrixWorld(true);
    const lb = new T.Box3().setFromObject(rockG);
    const bSize = new T.Vector3();
    const bCtr = new T.Vector3();
    lb.getSize(bSize);
    lb.getCenter(bCtr);
    const colKind = climbable ? 'climbable' : 'solid';
    // 中心穹顶球贴合岩顶，四周 4 枚侧翼球严密包覆 ±X/±Z 轮廓，且全部球底 >= lb.min.y（零下穿）
    const rCore = Math.max(0.24, Math.min(bSize.y * 0.49, Math.min(bSize.x, bSize.z) * 0.44));
    const cyCore = Math.max(lb.min.y + rCore, lb.max.y - rCore);
    const rSideX = Math.max(0.20, Math.min(bSize.y * 0.44, bSize.x * 0.34));
    const rSideZ = Math.max(0.20, Math.min(bSize.y * 0.44, bSize.z * 0.34));
    const offX = Math.max(0.08, bSize.x * 0.49 - rSideX);
    const offZ = Math.max(0.08, bSize.z * 0.49 - rSideZ);
    const cySideX = Math.max(lb.min.y + rSideX, lb.min.y + bSize.y * 0.46);
    const cySideZ = Math.max(lb.min.y + rSideZ, lb.min.y + bSize.y * 0.46);

    const cols = [
      { id: 'rock_core', kind: colKind, shape: 'sphere', center: [+bCtr.x.toFixed(4), +cyCore.toFixed(4), +bCtr.z.toFixed(4)], radius: +rCore.toFixed(4) },
      { id: 'rock_flank_a', kind: colKind, shape: 'sphere', center: [+(bCtr.x - offX).toFixed(4), +cySideX.toFixed(4), +bCtr.z.toFixed(4)], radius: +rSideX.toFixed(4) },
      { id: 'rock_flank_b', kind: colKind, shape: 'sphere', center: [+(bCtr.x + offX).toFixed(4), +cySideX.toFixed(4), +bCtr.z.toFixed(4)], radius: +rSideX.toFixed(4) },
      { id: 'rock_flank_c', kind: colKind, shape: 'sphere', center: [+bCtr.x.toFixed(4), +cySideZ.toFixed(4), +(bCtr.z - offZ).toFixed(4)], radius: +rSideZ.toFixed(4) },
      { id: 'rock_flank_d', kind: colKind, shape: 'sphere', center: [+bCtr.x.toFixed(4), +cySideZ.toFixed(4), +(bCtr.z + offZ).toFixed(4)], radius: +rSideZ.toFixed(4) },
    ];
    if (Math.max(bSize.x, bSize.z) >= 0.85) {
      const rDiag = Math.max(0.18, Math.min(rSideX, rSideZ) * 0.90);
      const dOffX = Math.max(0.08, bSize.x * 0.38 - rDiag * 0.45);
      const dOffZ = Math.max(0.08, bSize.z * 0.38 - rDiag * 0.45);
      const cyDiag = Math.max(lb.min.y + rDiag, lb.min.y + bSize.y * 0.42);
      const diagSigns = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (let di = 0; di < diagSigns.length; di++) {
        const [sxS, szS] = diagSigns[di];
        cols.push({
          id: 'rock_diag_' + di, kind: colKind, shape: 'sphere',
          center: [+(bCtr.x + sxS * dOffX).toFixed(4), +cyDiag.toFixed(4), +(bCtr.z + szS * dOffZ).toFixed(4)],
          radius: +rDiag.toFixed(4),
        });
      }
    }
    if (!opts.dynamicPickup) {
      root.userData.colliders = cols;
    }
    const res = HKP.finalizeProp(root, { rock: rockG, detail: detailG }, 'foliage_erosion/landscapeRocks', seed, weathering);
    // 若作为 Physics3D 可拾取动态刚体，不重复进入静态碰撞根列表，由 Physics3D.addBody 统一接管碰撞与拾取
    if (opts.dynamicPickup && Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS)) {
      const idx = window.__HIKARI_PROP_COLLIDER_ROOTS.indexOf(root);
      if (idx >= 0) window.__HIKARI_PROP_COLLIDER_ROOTS.splice(idx, 1);
    }
    return res;
  }

  // ==================== Class U 统一资产库：夏夜萤火虫群（粒子 + firefly_swarm 实光原子绑定） ====================
  function buildFireflySwarm(parent, opts = {}) {
    const variant = opts.variant || 'meadow';
    const seed = Number.isFinite(opts.seed) ? opts.seed : 271;
    const weathering = Number.isFinite(opts.weathering) ? opts.weathering : 0.5;
    const rn = HKP.makeRng(seed);
    const root = HKP.createPropRoot(parent, opts, opts.name || `夏夜萤火虫群_${variant}`, 'foliage_erosion/fireflySwarm');

    const presets = {
      meadow:     { count: 16, spread: [1.8, 1.1, 1.8], baseY: 0.75, bioMin: 0.00, bioMax: 0.16, driftAmp: 0.28, pointMul: 2.5 },
      canopy:     { count: 38, spread: [4.6, 3.0, 3.8], baseY: 1.80, bioMin: 0.00, bioMax: 0.20, driftAmp: 0.34, pointMul: 2.7 },
      ruinCorner: { count: 14, spread: [2.2, 1.6, 1.8], baseY: 1.05, bioMin: 0.00, bioMax: 0.30, driftAmp: 0.26, pointMul: 2.5 },
      caveSpores: { count: 28, spread: [3.4, 1.6, 3.2], baseY: 0.90, bioMin: 0.55, bioMax: 0.95, driftAmp: 0.24, pointMul: 2.6 },
    };
    const cfg = presets[variant] || presets.meadow;
    const anchors = Array.isArray(opts.anchors) && opts.anchors.length > 0 ? opts.anchors : null;
    const count = anchors ? anchors.length : Math.max(4, Math.min(180, Number(opts.count) || cfg.count));
    const spread = Array.isArray(opts.spread) ? opts.spread : cfg.spread;

    const ffPos = [];
    const ffSeed = [];
    const ffBio = [];
    let sumX = 0, sumY = 0, sumZ = 0;
    let anchorMinX = Infinity, anchorMinY = Infinity, anchorMinZ = Infinity;
    let anchorMaxX = -Infinity, anchorMaxY = -Infinity, anchorMaxZ = -Infinity;

    for (let i = 0; i < count; i++) {
      let fx, fy, fz, bio;
      if (anchors) {
        const a = anchors[i];
        if (Array.isArray(a)) {
          fx = Number(a[0]) || 0;
          fy = Number(a[1]) || 0;
          fz = Number(a[2]) || 0;
          bio = a[3] != null ? Number(a[3]) : (cfg.bioMin + rn() * (cfg.bioMax - cfg.bioMin));
        } else if (a && typeof a === 'object') {
          fx = Number(a.x) || 0;
          fy = Number(a.y) || 0;
          fz = Number(a.z) || 0;
          const aBio = (a.bio != null) ? a.bio : (a.b != null ? a.b : null);
          bio = (aBio != null && Number.isFinite(Number(aBio)))
            ? Number(aBio) : (cfg.bioMin + rn() * (cfg.bioMax - cfg.bioMin));
        } else {
          fx = 0; fy = 0; fz = 0;
          bio = cfg.bioMin + rn() * (cfg.bioMax - cfg.bioMin);
        }
      } else {
        fx = (rn() - 0.5) * spread[0];
        fy = cfg.baseY + (rn() - 0.5) * spread[1];
        fz = (rn() - 0.5) * spread[2];
        bio = cfg.bioMin + rn() * (cfg.bioMax - cfg.bioMin);
      }
      ffPos.push(fx, fy, fz);
      ffSeed.push(rn() * Math.PI * 2, 0.55 + rn() * 0.75, 0.68 + rn() * 0.62);
      ffBio.push(bio);
      sumX += fx; sumY += fy; sumZ += fz;
      if (fx < anchorMinX) anchorMinX = fx;
      if (fy < anchorMinY) anchorMinY = fy;
      if (fz < anchorMinZ) anchorMinZ = fz;
      if (fx > anchorMaxX) anchorMaxX = fx;
      if (fy > anchorMaxY) anchorMaxY = fy;
      if (fz > anchorMaxZ) anchorMaxZ = fz;
    }
    // Bounding-box centroid + coverage radius for anchor-driven swarms.
    const anchorCentroidX = anchors ? (anchorMinX + anchorMaxX) * 0.5 : 0;
    const anchorCentroidY = anchors ? (anchorMinY + anchorMaxY) * 0.5 : cfg.baseY;
    const anchorCentroidZ = anchors ? (anchorMinZ + anchorMaxZ) * 0.5 : 0;
    const anchorCoverRadius = anchors
      ? Math.hypot(anchorMaxX - anchorMinX, anchorMaxY - anchorMinY, anchorMaxZ - anchorMinZ) * 0.5
      : 0;

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(ffPos, 3));
    geo.setAttribute('aSeed', new T.Float32BufferAttribute(ffSeed, 3));
    geo.setAttribute('aBio', new T.Float32BufferAttribute(ffBio, 1));

    const timeUni = (typeof clockUniform !== 'undefined' && clockUniform) ? clockUniform : { value: 0.0 };
    const ownTime = (typeof clockUniform === 'undefined' || !clockUniform);
    const scaleUni = (typeof viewScale !== 'undefined' && viewScale) ? viewScale : { value: 4.5 };
    const opacityUni = { value: 0.0 };
    const scatterUni = { value: 0.0 };
    const driftAmp = cfg.driftAmp;
    const pointMul = cfg.pointMul;

    const mat = new T.ShaderMaterial({
      uniforms: {
        uTime: timeUni,
        uOpacity: opacityUni,
        uScale: scaleUni,
        uScatter: scatterUni,
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed;
        attribute float aBio;
        uniform float uTime, uScale, uScatter;
        varying float vPulse;
        varying float vBio;
        void main() {
          vec3 p = position;
          p.x += ${driftAmp.toFixed(2)} * sin(uTime * 0.46 * aSeed.y + aSeed.x);
          p.y += ${(driftAmp * 0.76).toFixed(2)} * cos(uTime * 0.64 * aSeed.y + aSeed.x * 1.3);
          p.z += ${(driftAmp * 0.90).toFixed(2)} * sin(uTime * 0.40 * aSeed.y + aSeed.x * 2.1);
          if (uScatter > 0.001) {
            vec3 outDir = normalize(vec3(cos(aSeed.x * 3.1), 0.35 + 0.45 * sin(aSeed.x * 5.7), sin(aSeed.x * 3.1)));
            p += outDir * uScatter * (0.95 + 0.55 * aSeed.z);
          }
          vPulse = 0.28 + 0.72 * pow(0.5 + 0.5 * sin(uTime * 1.75 * aSeed.z + aSeed.x), 2.0);
          vPulse = min(1.0, vPulse + uScatter * 0.45);
          vBio = aBio;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uScale * (${pointMul.toFixed(2)} * 0.36) * aSeed.z * (1.0 + uScatter * 0.20), 1.8, 7.2);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vPulse;
        varying float vBio;
        void main() {
          vec2 pc = gl_PointCoord - 0.5;
          float r2 = dot(pc, pc);
          // 精致微缩针尖亮芯 + 极薄轻柔呼吸晕，控制峰值避免过爆 Bloom 膨胀
          float core = exp(-r2 * 18.0);
          float halo = exp(-r2 * 4.4) * 0.26;
          float lit = (core + halo) * 0.80;
          vec3 ffCol = vec3(1.0, 0.96, 0.72);
          vec3 bioCol = vec3(0.40, 0.96, 0.84);
          vec3 col = mix(ffCol, bioCol, vBio);
          gl_FragColor = vec4(col, lit * vPulse * uOpacity);
        }
      `,
    });

    const pts = new T.Points(geo, mat);
    pts.name = `${root.name}_particles`;
    pts.renderOrder = 8;
    pts.frustumCulled = false;
    pts.userData.noBatch = true;
    pts.userData.noMerge = true;
    root.add(pts);
    root.userData.hkGroundExempt = { reason: 'airborne_particles', note: '空中悬浮萤火虫粒子群' };

    // 统一接入总览交互总线（严禁私自绑定 window pointerup/click）：点击惊散萤火虫并缓慢聚拢
    let scatterVel = 0;
    const triggerScatter = () => {
      scatterUni.value = Math.min(1.0, Math.max(scatterUni.value, 0.95));
      scatterVel = 0.28;
      if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
        window.showToast('轻触萤火虫群：点点萤光受惊四散，随后又在夜风中缓缓聚拢。', 2600);
      }
      return true;
    };
    if (opts.interactive !== false) {
      const hitR = anchors
        ? Math.max(0.75, Math.min(2.4, anchorCoverRadius * 1.1))
        : Math.max(0.75, Math.min(1.65, Math.max(spread[0], spread[2]) * 0.42));
      const hitSphere = new T.Mesh(
        new T.SphereGeometry(hitR, 8, 6),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
      );
      hitSphere.name = `${root.name}_hitProxy`;
      hitSphere.position.set(anchorCentroidX, anchorCentroidY, anchorCentroidZ);
      hitSphere.userData.allowTransparentRaycast = true;
      hitSphere.userData.__hkHitProxy = true;
      hitSphere.userData.noCollider = true;
      hitSphere.userData.ignoreBounds = true;
      hitSphere.userData.noBatch = true;
      hitSphere.userData.noMerge = true;
      root.add(hitSphere);
      if (typeof window !== 'undefined' && window.HKOverviewInteract && typeof window.HKOverviewInteract.registerClickTarget === 'function') {
        window.HKOverviewInteract.registerClickTarget(`firefly_${seed}_${variant}`, {
          label: opts.label || '夏夜萤火虫群',
          category: 'wildlife',
          objects: [hitSphere],
          onClick: triggerScatter,
        });
      }
    }

    // Phase 1 全局光效引擎接入（架构强制：萤火虫群必带原生领航实光，禁止 noLocalLight 旁路）：
    // 领航粒子按离地黄金高度带 [estFloorY + floorClearance, estFloorY + 1.25m] 优选并钳制，
    // 既杜绝贴地绿斑（D3），又彻底根治以往挑最高粒子导致光源悬空 >2m 照不到草地与道具的衰减失效。
    const boundLights = [];
    {
      const isCaveSpores = (variant === 'caveSpores');
      let minAnchorY = Infinity;
      for (let i = 0; i < count; i++) {
        if (ffPos[i * 3 + 1] < minAnchorY) minAnchorY = ffPos[i * 3 + 1];
      }
      const estFloorY = Number.isFinite(opts.floorY)
        ? Number(opts.floorY)
        : (Number.isFinite(minAnchorY) ? Math.min(0, minAnchorY - 0.25) : 0.0);
      const floorClearance = isCaveSpores ? 0.85 : 0.58;
      const targetLeadY = estFloorY + (isCaveSpores ? 1.05 : 0.92);
      const maxLeadY = estFloorY + (isCaveSpores ? 1.35 : 1.25);

      let leadIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < count; i++) {
        const py = ffPos[i * 3 + 1];
        const d = Math.abs(py - targetLeadY);
        if (d < bestDist) { bestDist = d; leadIdx = i; }
      }
      const clampedLeadY = count > 0
        ? Math.min(maxLeadY, Math.max(estFloorY + floorClearance, ffPos[leadIdx * 3 + 1]))
        : Math.min(maxLeadY, Math.max(estFloorY + floorClearance, cfg.baseY));
      const leadAnchor = count > 0
        ? [ffPos[leadIdx * 3], clampedLeadY, ffPos[leadIdx * 3 + 2]]
        : [0, clampedLeadY, 0];
      const leadSeed = count > 0
        ? [ffSeed[leadIdx * 3], ffSeed[leadIdx * 3 + 1], ffSeed[leadIdx * 3 + 2]]
        : [(seed * 1.6180339) % (Math.PI * 2), 0.82, 0.90];
      const safeIntensityScale = opts.intensityScale != null
        ? Math.max(0.85, Number(opts.intensityScale))
        : 1.0;

      if (typeof window !== 'undefined' && window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
        const lRef = window.HKLightingFX.registerEmitter(root, 'bio_firefly', {
          leadAnchor,
          leadSeed,
          driftAmp,
          floorY: estFloorY,
          floorClearance,
          seed,
          intensityScale: safeIntensityScale,
          color: opts.lightColor != null ? opts.lightColor : (isCaveSpores ? 0x64f0da : undefined),
          distance: opts.lightDistance != null ? Number(opts.lightDistance) : undefined,
          priority: opts.lightPriority != null ? Number(opts.lightPriority) : undefined,
          name: `${root.name}_leadLight`,
        });
        if (lRef) boundLights.push(lRef);
      } else if (typeof HKP.attachTypedLocalLight === 'function') {
        const lRef = HKP.attachTypedLocalLight(root, 'firefly_swarm', {
          pos: [leadAnchor[0], clampedLeadY, leadAnchor[2]],
          seed,
          intensityScale: safeIntensityScale,
          color: opts.lightColor != null ? opts.lightColor : (isCaveSpores ? 0x64f0da : undefined),
          distance: opts.lightDistance != null ? Number(opts.lightDistance) : undefined,
          priority: opts.lightPriority != null ? Number(opts.lightPriority) : undefined,
          name: `${root.name}_leadLight_fallback`,
        });
        if (lRef) boundLights.push(lRef);
      }
    }

    const prof = (typeof window !== 'undefined' && window.HKLightingFX && window.HKLightingFX.EMITTER_PROFILES && window.HKLightingFX.EMITTER_PROFILES.bio_firefly)
      || (HKP.LIGHT_PROFILES && HKP.LIGHT_PROFILES.firefly_swarm)
      || { rainDim: 0.28 };
    const rainDimVal = Number.isFinite(prof.rainDim) ? prof.rainDim : 0.28;
    let lastFfT = 0;
    const stepFireflies = (tSec) => {
      const nowT = Number(tSec) || 0;
      const dt = Math.min(0.05, Math.max(0.008, lastFfT > 0 ? (nowT - lastFfT) : 0.016));
      lastFfT = nowT;
      if (ownTime) timeUni.value = nowT;
      if (scatterUni.value > 0.001) {
        scatterUni.value = Math.max(0, scatterUni.value - dt * (scatterVel || 0.30));
      }
      const wx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
      const nMix = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : 0;
      const rainLvl = (wx && wx.uRainLevel) ? (Number(wx.uRainLevel.value) || 0) : 0;
      const wMode = (typeof window !== 'undefined' && window.WorldState && window.WorldState._weatherMode) || 'clear';
      const isSnow = (wMode === 'snow' || wMode === 'snowAfter');
      const isCaveSpore = (variant === 'caveSpores');
      // 真实生态规律：雨天/暴雨/雪天室外萤火虫完全躲藏消失（地下溶洞发光孢子不受雨影响）
      let rainDim = 1.0;
      if (!isCaveSpore) {
        if (isSnow || wMode === 'rain' || wMode === 'storm') rainDim = 0.0;
        else if (rainLvl > 0.03) rainDim = Math.max(0.0, 1.0 - rainLvl * 3.5);
      }
      const isStudio = (typeof window !== 'undefined') && !!(window.__HK_STUDIO_MODE || window.__hkStudio);
      let target = nMix > 0.22 ? Math.min(1.0, (nMix - 0.22) / 0.52) * 0.94 * rainDim : 0.0;
      if (isStudio && target < 0.65) target = 0.65;
      if (target <= 0.001 && rainDim === 0.0) {
        mat.uniforms.uOpacity.value = 0.0;
        pts.visible = false;
        return;
      }
      pts.visible = true;
      opacityUni.value += (target - opacityUni.value) * 0.10;
    };

    if (typeof animators !== 'undefined' && Array.isArray(animators)) {
      animators.push(stepFireflies);
    } else if (typeof window !== 'undefined' && Array.isArray(window.animators)) {
      window.animators.push(stepFireflies);
    }

    root.userData.colliders = [];
    root.userData.boundLights = boundLights;
    root.userData.triggerScatter = triggerScatter;
    return HKP.finalizeProp(
      root,
      { particles: pts },
      'foliage_erosion/fireflySwarm',
      seed,
      weathering
    );
  }

  // ==================== Class V 统一资产库：水下冷青蓝荧光水草丛（3D V脊带叶 + 卵石固着根 + 夜晚荧光微泡与水底透光） ====================
  function buildBioWaterweed(parent, opts = {}) {
    const seed = Number.isFinite(opts.seed) ? opts.seed : 781;
    const variant = (opts.variant === 'fanFrond' || opts.variant === 'driftingCurtain') ? opts.variant : 'kelpRibbon';
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.35);
    const sc = opts.scale != null ? Number(opts.scale) : 1.0;
    const rn = HKP.makeRng(seed + 59);

    const root = HKP.createPropRoot(parent, opts, opts.name || `荧光水草_${variant}`, 'foliage_erosion/bioWaterweed');
    const holdfastG = group(root, 0, 0, 0, 'bw_holdfast');
    const frondsG = group(root, 0, 0, 0, 'bw_fronds');
    const sporesG = group(root, 0, 0, 0, 'bw_spores');

    // 1) 水底卵石与暗泥固着基座（确保零悬空扎根河床）
    const pebbleMat = HKP.makeWeatheredMat(0x3a4644, { seed: seed + 3, weathering: 0.72, style: 'stone', noSnow: true });
    const siltMat = HKP.makeWeatheredMat(0x2d3a36, { seed: seed + 7, weathering: 0.75, style: 'soil', noSnow: true });
    const siltPad = mesh(new T.CylinderGeometry(0.24 * sc, 0.34 * sc, 0.06 * sc, 10), siltMat, holdfastG, false, true);
    siltPad.position.y = 0.025 * sc;
    const pebbleCount = 5;
    for (let i = 0; i < pebbleCount; i++) {
      const a = (i / pebbleCount) * TAU + (rn() - 0.5) * 0.45;
      const rr = (0.08 + rn() * 0.16) * sc;
      const pb = ellipsoid(holdfastG, pebbleMat, Math.cos(a) * rr, 0.032 * sc, Math.sin(a) * rr,
        (0.06 + rn() * 0.05) * sc, (0.032 + rn() * 0.022) * sc, (0.05 + rn() * 0.04) * sc, smoothStone);
      pb.rotation.set((rn() - 0.5) * 0.3, rn() * TAU, (rn() - 0.5) * 0.3);
    }

    // 2) 多株 3D V脊波浪水草叶带（白天深青绿，夜晚叶脉与叶梢亮起冷青蓝自发光）
    const bladeCount = opts.count != null ? Math.max(5, Math.min(20, Number(opts.count))) : (variant === 'driftingCurtain' ? 13 : (variant === 'fanFrond' ? 11 : 12));
    const maxH = (opts.height != null ? Number(opts.height) : (variant === 'driftingCurtain' ? 1.18 : 0.92)) * sc;
    const cRoot = new T.Color(0x0a2825);
    const cMid = new T.Color(0x155048);
    const cTip = new T.Color(0x54f0d2);
    const bPos = [], bCol = [], bUv = [], bIdx = [];

    const pushRibbonBlade = (ox, oz, yaw, len, halfW, leanDist, waveFreq, waveAmp, phase) => {
      const segs = 10;
      const baseV = bPos.length / 3;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const rx = -sy, rz = cy; // 叶宽横轴
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const y = 0.03 * sc + t * len;
        const sway = Math.sin(t * Math.PI * waveFreq + phase) * waveAmp * t * sc;
        const drift = leanDist * Math.pow(t, 1.45) * sc;
        const cx = ox + cy * drift + rx * sway;
        const cz = oz + sy * drift + rz * sway;
        // 叶宽随高度先微展后尖削
        const w = halfW * sc * Math.sin(Math.pow(t, 0.65) * Math.PI * 0.92 + 0.14) * (1.0 - 0.25 * t);
        const ridge = 0.012 * sc * (1.0 - t * 0.65); // 中心 V 脊立体折痕
        const col = t < 0.45
          ? cRoot.clone().lerp(cMid, t / 0.45)
          : cMid.clone().lerp(cTip, (t - 0.45) / 0.55);
        const colMid = col.clone().lerp(cTip, 0.25 + 0.35 * t);

        // 左缘、中脊、右缘 3 顶点（uv.y = 叶片高度，用于叶根暗→叶尖柔亮的自发光渐变）
        bPos.push(cx - rx * w, y, cz - rz * w);
        bCol.push(col.r, col.g, col.b);
        bUv.push(0.0, t);
        bPos.push(cx + cy * ridge, y, cz + sy * ridge);
        bCol.push(colMid.r, colMid.g, colMid.b);
        bUv.push(0.5, t);
        bPos.push(cx + rx * w, y, cz + rz * w);
        bCol.push(col.r, col.g, col.b);
        bUv.push(1.0, t);
      }
      for (let s = 0; s < segs; s++) {
        const r0 = baseV + s * 3;
        const r1 = baseV + (s + 1) * 3;
        bIdx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        bIdx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      }
    };

    for (let i = 0; i < bladeCount; i++) {
      const ang = (i / bladeCount) * TAU + (rn() - 0.5) * 0.45;
      const rr = (0.02 + rn() * 0.18) * sc;
      const ox = Math.cos(ang) * rr;
      const oz = Math.sin(ang) * rr;
      const len = maxH * (0.58 + rn() * 0.46);
      const halfW = (variant === 'kelpRibbon' ? 0.042 : (variant === 'driftingCurtain' ? 0.036 : 0.026)) * (0.85 + rn() * 0.35);
      const lean = variant === 'driftingCurtain' ? (0.42 + rn() * 0.26) : (0.14 + rn() * 0.16);
      const yaw = variant === 'driftingCurtain' ? ((rn() - 0.5) * 0.55) : ang;
      pushRibbonBlade(ox, oz, yaw, len, halfW, lean, 1.35 + rn() * 0.8, 0.065 + rn() * 0.04, rn() * TAU);

      // fanFrond 羽状分枝：沿主茎两侧补小侧叶
      if (variant === 'fanFrond') {
        for (let k = 0; k < 2; k++) {
          const subYaw = yaw + (k === 0 ? 0.65 : -0.65);
          pushRibbonBlade(ox, oz, subYaw, len * (0.55 + k * 0.18), halfW * 0.72, lean * 1.15, 1.6, 0.045, rn() * TAU);
        }
      }
    }

    const bladeGeo = new T.BufferGeometry();
    bladeGeo.setAttribute('position', new T.Float32BufferAttribute(bPos, 3));
    bladeGeo.setAttribute('color', new T.Float32BufferAttribute(bCol, 3));
    bladeGeo.setAttribute('uv', new T.Float32BufferAttribute(bUv, 2));
    bladeGeo.setIndex(bIdx);
    bladeGeo.computeVertexNormals();

    // 垂直自发光渐变贴图：严格 pow(v, 2.8) 的叶尖集中曲线 —— 底部 60% 几乎不发光，
    // 仅最后 25% 叶尖呈宝石般清透翡翠微亮（Canvas 顶部对应 uv.y=1 叶尖）。
    let weedGradTex = null;
    if (typeof document !== 'undefined') {
      if (!window.__hkBioWeedGradTexV3) {
        const gcv = document.createElement('canvas'); gcv.width = 8; gcv.height = 128;
        const gctx = gcv.getContext('2d');
        if (gctx) {
          const gg = gctx.createLinearGradient(0, 0, 0, 128);
          for (let s = 0; s <= 8; s++) {
            const v = 1 - s / 8;
            const c = Math.round(255 * Math.pow(v, 2.8));
            gg.addColorStop(s / 8, `rgb(${c},${c},${c})`);
          }
          gctx.fillStyle = gg; gctx.fillRect(0, 0, 8, 128);
          const gt = new T.CanvasTexture(gcv);
          gt.colorSpace = T.SRGBColorSpace;
          gt.wrapS = T.ClampToEdgeWrapping;
          gt.wrapT = T.ClampToEdgeWrapping;
          window.__hkBioWeedGradTexV3 = gt;
        }
      }
      weedGradTex = window.__hkBioWeedGradTexV3 || null;
    }

    const bladeMat = new T.MeshStandardMaterial({
      vertexColors: true,
      emissive: new T.Color(0x2ee2cc),
      emissiveMap: weedGradTex,
      emissiveIntensity: 0.10,
      roughness: 0.52,
      metalness: 0.04,
      side: T.DoubleSide,
      toneMapped: true,
    });
    const bladeMesh = new T.Mesh(bladeGeo, bladeMat);
    bladeMesh.castShadow = false;
    bladeMesh.receiveShadow = true;
    bladeMesh.userData.noBatch = true;
    bladeMesh.userData.noMerge = true;
    frondsG.add(bladeMesh);

    // 3) 真 3D 上升荧光微泡（沿水草立体水柱缓升，任意视角均有真实 3D 视差；夜间渐亮、白天近隐）。
    //    底部不保留任何 2D 发光圆片，只保留真实 3D 球体微泡。
    const bubbleMat = new T.MeshBasicMaterial({
      color: 0x7df5e8,
      transparent: true,
      opacity: 0.03,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });
    const bubbles = [];
    const bGeo = new T.SphereGeometry(1, 7, 6);
    const bubblesMesh = new T.InstancedMesh(bGeo, bubbleMat, 16);
    const bubbleM4 = new T.Matrix4();
    for (let bi = 0; bi < 16; bi++) {
      const bR = (0.005 + rn() * 0.0105) * sc * (bi < 4 ? 1.35 : 1.0);
      const bAng = rn() * TAU;
      const bRad = Math.sqrt(rn()) * 0.30 * sc;
      const bx = Math.cos(bAng) * bRad;
      const bz = Math.sin(bAng) * bRad;
      const by0 = (0.08 + rn() * 0.90) * maxH;
      bubbles.push({
        i: bi, bR, bx, bz, y: by0, ph: rn() * TAU,
        spd: 0.07 + rn() * 0.09,
        sway: 0.022 + rn() * 0.032,
        hMax: maxH * (1.02 + rn() * 0.20),
      });
      bubbleM4.makeScale(bR, bR, bR);
      bubbleM4.setPosition(bx, by0, bz);
      bubblesMesh.setMatrixAt(bi, bubbleM4);
    }
    bubblesMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    bubblesMesh.instanceMatrix.needsUpdate = true;
    bubblesMesh.frustumCulled = false;
    bubblesMesh.userData.noBatch = true;
    bubblesMesh.userData.noMerge = true;
    bubblesMesh.userData.noCollider = true;
    bubblesMesh.userData.ignoreBounds = true;
    sporesG.add(bubblesMesh);

    // 水流摇曳 + 真实 3D 河床柔光（向 16 槽 HKBio3DLights 注册，点亮周围真实鹅卵石/沙床/桥墩）
    const bioLightAnchor = group(root, 0, 0.28 * sc, 0, 'bw_bioLightAnchor');
    let bwPh = (seed * 0.91) % TAU;
    let bioGlowK = 0;
    let bioPulse = 0.86;
    const bioLightId = `foliage_erosion:bioWaterweed:${seed}`;
    const registerBioWaterLight = () => {
      if (typeof window === 'undefined') return;
      const reg = (window.HKBio3DLights && typeof window.HKBio3DLights.register === 'function')
        ? window.HKBio3DLights
        : ((window.HKUnderwaterBioLights && typeof window.HKUnderwaterBioLights.register === 'function')
          ? window.HKUnderwaterBioLights : null);
      if (!reg) return;
      try {
        reg.register(bioLightId, bioLightAnchor, {
          color: [0.14, 0.88, 0.84],
          radius: 1.75 * sc,
          intensity: 1.0,
          getIntensity: () => 0.48 * bioGlowK * bioPulse,
          maxDistance: 48,
        });
      } catch (_e) {}
    };
    registerBioWaterLight();
    root.userData.update = (dt) => {
      const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      bwPh += stepDt * 1.35;
      frondsG.rotation.z = Math.sin(bwPh * 0.85) * 0.065;
      frondsG.rotation.x = Math.cos(bwPh * 0.62) * 0.045;

      const wx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
      const uNight = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : 0;
      const isStudio = (typeof window !== 'undefined') && !!(window.__HK_STUDIO_MODE || window.__hkStudio);
      const nMix = isStudio ? 0.90 : Math.max(0, Math.min(1, (uNight - 0.10) / 0.45));
      const glowK = (() => {
        const t = Math.max(0, Math.min(1, (nMix - 0.18) / 0.60));
        return t * t * (3 - 2 * t);
      })();
      const pulse = 0.84 + 0.16 * Math.sin(bwPh * 1.1);
      bioGlowK = glowK;
      bioPulse = pulse;

      // 白天 emissiveIntensity 严格为 0.0（自然水草）；夜间仅叶尖沿真实 3D 叶片轮廓泛出翡翠微光
      bladeMat.emissiveIntensity = 0.88 * glowK * pulse;
      // 夜间细腻微泡渐亮、白天近隐
      bubbleMat.opacity = (0.025 + 0.62 * glowK) * (0.84 + 0.16 * pulse);
      registerBioWaterLight();

      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        b.y += stepDt * b.spd;
        if (b.y > b.hMax) b.y = 0.05 * sc;
        const swirl = bwPh * 1.15 + b.ph;
        bubbleM4.makeScale(b.bR, b.bR, b.bR);
        bubbleM4.setPosition(
          b.bx + Math.sin(swirl) * b.sway * sc,
          b.y,
          b.bz + Math.cos(swirl * 0.86) * b.sway * sc
        );
        bubblesMesh.setMatrixAt(b.i, bubbleM4);
      }
      bubblesMesh.instanceMatrix.needsUpdate = true;
    };

    root.userData.glowBudget = {
      maxBladeEmissive: 0.88,
      maxHaloOpacity: 0.0,
      hasVerticalBillboard: false,
      toneMapped: true,
    };
    root.userData.hkGroundExempt = { reason: 'underwater_riverbed', note: '水下荧光水草丛' };
    root.userData.__hkDynamicParts = [frondsG, bubblesMesh];
    root.userData.colliders = [
      HKP.colliderCylinder('waterweed_trigger', [0, 0, 0], [0, maxH * 0.75, 0], 0.34 * sc, { kind: 'trigger' }),
    ];
    return HKP.finalizeProp(root, { holdfast: holdfastG, fronds: frondsG, spores: sporesG }, 'foliage_erosion/bioWaterweed', seed, weathering);
  }

  // ==================== Class W 统一资产库：水面夜光睡莲（3D 杯状叶脉浮叶 + 3层重瓣立体莲花 + 荧光花蕊与水面柔光） ====================
  function buildBioWaterLily(parent, opts = {}) {
    const seed = Number.isFinite(opts.seed) ? opts.seed : 793;
    const variant = opts.variant === 'amberDew' ? 'amberDew' : 'moonLotus';
    const isAmber = variant === 'amberDew';
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.25);
    const sc = opts.scale != null ? Number(opts.scale) : 1.0;
    const rn = HKP.makeRng(seed + 83);

    const root = HKP.createPropRoot(parent, opts, opts.name || `夜光睡莲_${variant}`, 'foliage_erosion/bioWaterLily');
    const padsG = group(root, 0, 0, 0, 'bwl_pads');
    const blossomG = group(root, 0, 0, 0, 'bwl_blossom');
    const stemsG = group(root, 0, 0, 0, 'bwl_stems');

    const padCount = opts.count != null ? Math.max(2, Math.min(7, Number(opts.count))) : 4;
    const baseR = (opts.padRadius != null ? Number(opts.padRadius) : 0.19) * sc;
    const padAcc = { pos: [], col: [], idx: [] };
    const stemAcc = { pos: [], norm: [], uv: [], sway: [], idx: [] };
    const stemMat = HKP.makeWeatheredMat(0x2e5236, { seed: seed + 11, weathering, style: 'wood', noSnow: true });
    const cCenter = new T.Color(0x285c44);
    const cMid = new T.Color(0x3a7a54);
    const cRim = new T.Color(isAmber ? 0x6ea660 : 0x56a68c);

    const pushPad = (cx, cy, cz, rad, notchAng) => {
      const segU = 22, segR = 3;
      const span = TAU - 0.44;
      const startA = notchAng + (TAU - span) * 0.5;
      const baseIdx = padAcc.pos.length / 3;
      padAcc.pos.push(cx, cy - 0.004, cz);
      padAcc.col.push(cCenter.r, cCenter.g, cCenter.b);
      for (let r = 1; r <= segR; r++) {
        const frac = r / segR;
        for (let s = 0; s <= segU; s++) {
          const u = s / segU;
          const a = startA + u * span;
          const vein = Math.sin(u * Math.PI * 12) * 0.0028 * frac * sc;
          const curl = (r === segR ? 0.012 : frac * 0.005) * sc;
          const rr = rad * frac;
          padAcc.pos.push(cx + Math.cos(a) * rr, cy + curl + vein, cz + Math.sin(a) * rr * 0.94);
          const col = cCenter.clone().lerp(cMid, Math.min(1, frac * 1.15)).lerp(cRim, Math.max(0, (frac - 0.55) * 2.2));
          padAcc.col.push(col.r, col.g, col.b);
        }
      }
      const stride = segU + 1;
      for (let s = 0; s < segU; s++) padAcc.idx.push(baseIdx, baseIdx + 1 + s + 1, baseIdx + 1 + s);
      for (let r = 0; r < segR - 1; r++) {
        const row0 = baseIdx + 1 + r * stride;
        const row1 = baseIdx + 1 + (r + 1) * stride;
        for (let s = 0; s < segU; s++) {
          padAcc.idx.push(row0 + s, row0 + s + 1, row1 + s, row0 + s + 1, row1 + s + 1, row1 + s);
        }
      }
    };

    const petalMat = new T.MeshStandardMaterial({
      color: isAmber ? 0xf7e6c4 : 0xdbf8f6,
      emissive: new T.Color(isAmber ? 0xffbc58 : 0x3ae2d8),
      emissiveIntensity: 0.12,
      roughness: 0.36,
      side: T.DoubleSide,
      toneMapped: true,
    });
    const stamenMat = new T.MeshStandardMaterial({
      color: isAmber ? 0xffdc7a : 0x7ef2ea,
      emissive: new T.Color(isAmber ? 0xffb448 : 0x35d8cc),
      emissiveIntensity: 0.12,
      roughness: 0.42,
      toneMapped: true,
    });

    const addGlowingLotus = (cx, cy, cz, fRad) => {
      const pPos = [], pIdx = [];
      const rings = [
        { n: 8, len: fRad * 1.05, w: fRad * 0.44, tilt: 0.36, yOff: 0.008 },
        { n: 7, len: fRad * 0.86, w: fRad * 0.38, tilt: 0.72, yOff: 0.015 },
        { n: 6, len: fRad * 0.64, w: fRad * 0.30, tilt: 1.08, yOff: 0.022 },
      ];
      const rot0 = rn() * TAU;
      for (const rg of rings) {
        for (let k = 0; k < rg.n; k++) {
          const a = rot0 + (k / rg.n) * TAU + rg.n * 0.21;
          const ca = Math.cos(a), sa = Math.sin(a);
          const rx = -sa * rg.w * 0.5, rz = ca * rg.w * 0.5;
          const pBase = pPos.length / 3;
          const midR = rg.len * 0.54, midY = rg.yOff + Math.sin(rg.tilt) * rg.len * 0.48;
          const tipR = rg.len * Math.cos(rg.tilt * 0.52), tipY = rg.yOff + Math.sin(rg.tilt) * rg.len;
          pPos.push(cx, cy + rg.yOff, cz);
          pPos.push(cx + ca * midR + rx, cy + midY, cz + sa * midR + rz);
          pPos.push(cx + ca * tipR, cy + tipY, cz + sa * tipR);
          pPos.push(cx + ca * midR - rx, cy + midY, cz + sa * midR - rz);
          pIdx.push(pBase, pBase + 1, pBase + 2, pBase, pBase + 2, pBase + 3);
        }
      }
      const pGeo = new T.BufferGeometry();
      pGeo.setAttribute('position', new T.Float32BufferAttribute(pPos, 3));
      pGeo.setIndex(pIdx);
      pGeo.computeVertexNormals();
      const pm = new T.Mesh(pGeo, petalMat);
      pm.userData.noBatch = true;
      pm.userData.noMerge = true;
      blossomG.add(pm);

      const core = mesh(new T.SphereGeometry(fRad * 0.24, 10, 8), stamenMat, blossomG, false, false);
      core.position.set(cx, cy + 0.028 * sc, cz);
      core.scale.set(1, 0.78, 1);
      core.userData.noBatch = true;
      core.userData.noMerge = true;
    };

    for (let p = 0; p < padCount; p++) {
      const ang = (p / Math.max(1, padCount)) * TAU + (rn() - 0.5) * 0.50;
      const dist = p === 0 ? 0 : baseR * (1.28 + rn() * 0.65);
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const py = 0.008 + p * 0.0025;
      const r = baseR * (p === 0 ? 1.0 : (0.68 + rn() * 0.28));
      pushPad(px, py, pz, r, rn() * TAU);
      const sCrv = new T.CatmullRomCurve3([
        V(px, py - 0.005, pz),
        V(px * 0.80, -0.14 * sc, pz * 0.80),
        V(px * 0.55, -0.34 * sc, pz * 0.55),
      ]);
      _pushTaperedTube(stemAcc, sCrv, 6, 4, () => 0.007 * sc, () => 0, 1.0, false);
      if (p === 0 || (p === 2 && padCount >= 4)) {
        addGlowingLotus(px + (rn() - 0.5) * r * 0.16, py + 0.006, pz + (rn() - 0.5) * r * 0.16, r * 0.52);
      }
    }

    if (padAcc.pos.length) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(padAcc.pos, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(padAcc.col, 3));
      g.setIndex(padAcc.idx);
      g.computeVertexNormals();
      const padMat = HKP.makeToonMat({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide, noSnow: true });
      const pm = new T.Mesh(g, padMat);
      pm.receiveShadow = true;
      padsG.add(pm);
    }
    _buildTubeAccMesh(stemAcc, stemMat, stemsG, false);

    // 水面发光仅由 3D 莲花花瓣/花蕊自发光与真实 3D 河床受光表达：
    // 底部不贴任何 2D 平面光斑圆片。
    let wlPh = (seed * 1.17) % TAU;
    let bioNight = 0;
    let bioPulse = 0.86;
    const bioLightId = `foliage_erosion:bioWaterLily:${seed}`;
    const registerBioLilyLight = () => {
      if (typeof window === 'undefined' || !window.HKUnderwaterBioLights
        || typeof window.HKUnderwaterBioLights.register !== 'function') return;
      try {
        window.HKUnderwaterBioLights.register(bioLightId, root, {
          color: isAmber ? [1.0, 0.72, 0.28] : [0.42, 0.86, 1.0],
          radius: 0.85 * sc,
          intensity: 1.0,
          getIntensity: () => 0.30 * bioNight * bioPulse,
          maxDistance: 48,
        });
      } catch (_e) {}
    };
    registerBioLilyLight();
    root.userData.update = (dt) => {
      wlPh += Math.min(0.05, Math.max(0.001, dt || 0.016)) * 1.25;
      const wx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
      const uNight = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : 0;
      const isStudio = (typeof window !== 'undefined') && !!(window.__HK_STUDIO_MODE || window.__hkStudio);
      const nMix = isStudio ? 0.90 : Math.max(0, Math.min(1, (uNight - 0.12) / 0.45));
      const pulse = 0.86 + 0.14 * Math.sin(wlPh);
      bioNight = nMix;
      bioPulse = pulse;
      petalMat.emissiveIntensity = (0.04 + 0.34 * nMix) * pulse;
      stamenMat.emissiveIntensity = (0.04 + 0.34 * nMix) * pulse;
      registerBioLilyLight();
    };

    root.userData.hkGroundExempt = { reason: 'water_surface_mounted', note: '浮水夜光睡莲簇' };
    root.userData.colliders = [HKP.colliderCylinder('biolily_trigger', [0, -0.02, 0], [0, 0.10, 0], baseR * 2.2, { kind: 'trigger' })];
    return HKP.finalizeProp(root, { pads: padsG, blossom: blossomG, stems: stemsG }, 'foliage_erosion/bioWaterLily', seed, weathering);
  }

  HKP.registerPack({
    id: 'foliage_erosion',
    label: '废土生态侵蚀包',
    description: '光坂町默认常驻画风基因：攀墙/悬垂藤蔓（含花簇垂藤）、地表草蕨野花灌木、荧光菌菇群、荧光水草、夜光睡莲、夏夜萤火虫群、英雄树种、水岸自然小件与自然岩石',
    defaultEnabled: true,
    items: [
      {
        id: 'wallVinesAndIvy', fnName: 'buildWallVinesAndIvy', label: '攀墙与悬垂藤蔓类',
        variants: ['wallClimber', 'hangingCurtain', 'cornerWrap', 'witheredLattice', 'blossomCascade'], approxSize: [1.45, 2.35, 0.45],
        parts: ['stems', 'rootlets', 'leaves', 'flowers'], mountType: 'wall',
        usageNote: '512 手绘透明叶片图集 + 3D 柔弧弯曲叶面 + 镂空真叶影 + GPU 天气风动循环动画；blossomCascade 支持自定义 points 攀墙/电线垂花藤。',
      },
      {
        id: 'groundFlora', fnName: 'buildGroundFlora', label: '地表植被类（灌木 / 蕨类 / 野草 / 蒲公英 / 青苔 / 野花丛）',
        variants: ['wildShrub', 'fern', 'grassTuft', 'dandelion', 'moss', 'wildflowerMeadow'], approxSize: [0.90, 0.56, 0.90],
        parts: ['stems', 'foliage', 'blossoms'], mountType: 'ground',
        usageNote: '512 地表植被手绘透明图集 + 一体板根有机土床 + 3D 曲率蕨叶/V脊草叶/飘散蒲公英绒球/孢子苔毯/野花草丛 + GPU 七天气风动。',
      },
      {
        id: 'bioMushrooms', fnName: 'buildBioMushrooms', label: '幽微荧光菌菇群',
        variants: ['cluster', 'shelfBracket', 'bellLantern', 'sporeLog'], approxSize: [0.64, 0.42, 0.56],
        parts: ['mossBase', 'stems', 'caps', 'spores'], mountType: 'ground',
        usageNote: '支持 mode: bio（洞穴/桥底/阴湿墙角荧光态·自动绑定 LIGHT_PROFILES.bio_mushroom 实光与飘浮孢子）与 mode: normal（户外普通野生菌·无荧光·完整积雪 v2.0 联动）。',
      },
      {
        id: 'bioWaterweed', fnName: 'buildBioWaterweed', label: '水下冷青蓝荧光水草丛',
        variants: ['kelpRibbon', 'fanFrond', 'driftingCurtain'], approxSize: [0.76, 1.05, 0.76],
        parts: ['holdfast', 'fronds', 'spores'], mountType: 'ground',
        usageNote: '卵石固着根基 + 多株 3D V脊波浪水草叶带 + 水流摇曳 + 夜间叶尖 pow(v,2.8) 翡翠自发光与 3D 上升荧光微泡，并向 16 槽 3D 河床受光注册表投射真实柔光（无 2D 平面光斑/圆盘），全实例一致性零分槽割裂。',
      },
      {
        id: 'bioWaterLily', fnName: 'buildBioWaterLily', label: '水面夜光睡莲簇',
        variants: ['moonLotus', 'amberDew'], approxSize: [0.84, 0.16, 0.84],
        parts: ['pads', 'blossom', 'stems'], mountType: 'water',
        usageNote: '3D 杯状叶脉浮叶 + 水下弯曲叶柄 + 三层重瓣立体莲花 + 夜晚荧光花蕊与真实 3D 河床受光（无 2D 水面发光圆盘）。',
      },
      {
        id: 'fireflySwarm', fnName: 'buildFireflySwarm', label: '夏夜萤火虫群（含配套微光与点击惊散交互）',
        variants: ['meadow', 'canopy', 'ruinCorner', 'caveSpores'], approxSize: [1.8, 1.4, 1.8],
        parts: ['particles'], mountType: 'ground',
        usageNote: '统一夏夜萤火虫与荧光孢子资产：GPU 缓漂闪烁粒子 + 自动绑定 LIGHT_PROFILES.firefly_swarm 暖黄绿漂移实光，接入 HKOverviewInteract 点击惊散与缓慢聚拢。',
      },
      {
        id: 'heroTrees', fnName: 'buildHeroTrees', label: '英雄树种（古银杏 / 苍松 / 枯死老树 / 老樱树 / 红枫）',
        variants: ['ginkgo', 'pine', 'deadTree', 'sakura', 'autumnMaple'], approxSize: [2.6, 3.8, 2.6],
        parts: ['trunk', 'branches', 'canopy', 'fallenLeaves', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '全套随机形态与 4 级生态枯荣演替：双层水彩云团叶冠+扇形银杏叶簇、日式苍松、雷击枯树，支持微风摇曳与点击飘落 3D 落叶。',
      },
      {
        id: 'riverbankProps', fnName: 'buildRiverbankProps', label: '水岸自然小件（漂流木 / 芦苇丛 / 芒草丛 / 野蔷薇灌木 / 睡莲叶簇）',
        variants: ['driftwood', 'reedClump', 'susukiClump', 'wildRoseBush', 'lilyPadCluster'], approxSize: [1.7, 1.3, 0.8],
        parts: ['body', 'detail'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { driftwood: 'ground', reedClump: 'ground', susukiClump: 'ground', wildRoseBush: 'ground', lilyPadCluster: 'water' },
        usageNote: '非线性尖削断梢漂流木、水岸芦苇丛/芒草丛/野蔷薇灌木，以及 3D 杯状睡莲叶与双层水莲花簇。',
      },
      {
        id: 'landscapeRocks', fnName: 'buildLandscapeRocks', label: '自然景观岩石（青苔巨石 / 塌方棱角巨岩）',
        variants: ['mossBoulder', 'landslideRock', 'rubbleStone'], approxSize: [1.7, 1.2, 1.5],
        parts: ['rock', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '多球体 sphere 精确贴合碰撞簇，支持 climbable（可踩踏眺望）与 solid（实心阻挡）两种物理语义。',
      },
    ],
  }, { buildWallVinesAndIvy, buildGroundFlora, buildBioMushrooms, buildBioWaterweed, buildBioWaterLily, buildFireflySwarm, buildHeroTrees, buildRiverbankProps, buildLandscapeRocks });
})();
