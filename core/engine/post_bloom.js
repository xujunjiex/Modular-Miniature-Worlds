/**
 * core/engine/post_bloom.js — Native Zero-Dependency HDR Selective Bloom + Half-Res Bilateral GTAO (HKPostBloom)
 * =============================================================================
 * One-frame HDR pipeline using built-in THREE only:
 *   scene -> HalfFloat WebGLRenderTarget
 *         -> half-res bright extraction (threshold > 1.0, HDR linear, no tone map)
 *         -> 2-pass separable 9-tap gaussian blur
 *         -> full-screen additive composite (+ tone mapping / sRGB output)
 *
 * Optional half-res bilateral depth-only GTAO (zero extra scene draw calls):
 *   scene -> Color + DepthTexture (samples:0; NEVER DepthTexture on MSAA on ANGLE D3D11)
 *         -> half-res 8-tap golden-angle GTAO (ortho + perspective linear depth)
 *         -> 2-pass 5-tap depth-bilateral blur (keeps crisp architectural edges)
 *         -> single full-screen composite (cold multiplicative AO + Selective Bloom + FXAA 3.11 Console
 *            when hardware MSAA is absent + tone mapping / sRGB output)
 *
 * Tier policy:
 *   Bloom: high = ON by default, medium/low = OFF (persisted key 'hk_bloom_enabled').
 *   GTAO : high = ON by default, medium/low = OFF (persisted key 'hk_ao_enabled').
 * Both can be overridden manually; the manual override survives tier changes.
 * Bloom OFF + AO OFF = zero FBO allocation / zero extra pass (direct render only).
 */
(function installHKPostBloom(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  if (global.HKPostBloom && global.HKPostBloom.__hkPostBloom) {
    HKRuntime.postBloom = global.HKPostBloom;
    return;
  }

  const STORAGE_KEY = 'hk_bloom_enabled';
  const AO_STORAGE_KEY = 'hk_ao_enabled';
  const TILT_STORAGE_KEY = 'hk_tilt_shift_mode';
  const TILT_MODES = ['off', 'soft', 'mini'];
  const TILT_PRESETS = Object.freeze({
    soft: Object.freeze({ strength: 0.68, deadzone: 0.235, blurScale: 0.036, maxRadius: 0.019 }),
    mini: Object.freeze({ strength: 1.15, deadzone: 0.165, blurScale: 0.048, maxRadius: 0.029 }),
  });
  const CFG = Object.freeze({
    threshold: 1.18,
    strength: 0.34,
    radius: 1.25,
    sceneSamples: 4,
    blurPasses: 2,
    blurTaps: 9,
    // Half-resolution bilateral depth-only GTAO
    aoRadius: 0.58,
    aoBias: 0.045,
    aoBlurDepthScale: 2.8,
    aoStrengthDay: 0.48,
    aoStrengthNight: 0.30,
  });

  function _getTHREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }
  function _currentTier() {
    try {
      if (global.HKQuality && typeof global.HKQuality.getTier === 'function') return global.HKQuality.getTier();
    } catch (_e) {}
    return 'medium';
  }
  function _readStoredToggle(key) {
    try {
      if (global.localStorage && typeof global.localStorage.getItem === 'function') {
        const v = global.localStorage.getItem(key || STORAGE_KEY);
        if (v === '1' || v === 'true') return true;
        if (v === '0' || v === 'false') return false;
      }
    } catch (_e) {}
    return null;
  }
  function _writeStoredToggle(v, key) {
    try {
      if (global.localStorage && typeof global.localStorage.setItem === 'function') {
        global.localStorage.setItem(key || STORAGE_KEY, v ? '1' : '0');
      }
    } catch (_e) {}
  }
  function _currentNightMix() {
    try {
      const wu = global.HKWeatherUniforms;
      if (wu && wu.uNightMix) return Math.max(0, Math.min(1, Number(wu.uNightMix.value) || 0));
    } catch (_e) {}
    try {
      if (typeof globalNightK !== 'undefined' && globalNightK) {
        return Math.max(0, Math.min(1, Number(globalNightK.value) || 0));
      }
    } catch (_e) {}
    return 0;
  }
  function _clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function _normalizeTiltMode(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().toLowerCase();
    if (!s) return null;
    if (s === '0' || s === 'off' || s === 'false') return 'off';
    if (s === '1' || s === 'soft' || s === 'on' || s === 'true') return 'soft';
    if (s === '2' || s === 'mini' || s === 'strong') return 'mini';
    return null;
  }
  function _readInitialTiltMode() {
    try {
      const search = (global.location && global.location.search) || '';
      const fromUrl = _normalizeTiltMode(new URLSearchParams(search).get('tilt'));
      if (fromUrl) return fromUrl;
    } catch (_e) {}
    try {
      if (global.localStorage && typeof global.localStorage.getItem === 'function') {
        const stored = _normalizeTiltMode(global.localStorage.getItem(TILT_STORAGE_KEY));
        if (stored) return stored;
      }
    } catch (_e) {}
    return 'off';
  }
  function _tiltStoredManually() {
    try {
      return !!(global.localStorage && typeof global.localStorage.getItem === 'function' &&
        global.localStorage.getItem(TILT_STORAGE_KEY) !== null);
    } catch (_e) {}
    return false;
  }

  const _stored = _readStoredToggle(STORAGE_KEY);
  const _aoStored = _readStoredToggle(AO_STORAGE_KEY);
  let _manual = _stored !== null;
  let _manualAO = _aoStored !== null;
  let _tier = _currentTier();
  let _enabled = _stored !== null ? _stored : (_tier === 'high');
  let _aoEnabled = _aoStored !== null ? _aoStored : (_tier === 'high');
  let _tiltMode = _readInitialTiltMode();
  let _manualTilt = _tiltStoredManually();

  // GPU pipeline state (lazily allocated only when enabled for the first time).
  let _T = null;
  let _sceneRT = null;
  let _brightRT = null;
  let _blurRT_A = null;
  let _blurRT_B = null;
  let _aoRT_A = null;
  let _aoRT_B = null;
  let _tiltSpreadRT = null;
  let _tiltBokehRT = null;
  let _quadScene = null;
  let _quadCam = null;
  let _quadMesh = null;
  let _extractMat = null;
  let _blurMat = null;
  let _compositeMat = null;
  let _aoMat = null;
  let _bilateralMat = null;
  let _aoCompositeMat = null;
  let _tiltDilateMat = null;
  let _tiltBokehMat = null;
  let _sizeW = 0;
  let _sizeH = 0;
  let _pipeMode = '';
  let _renderer = null;

  const VERT = 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  const EXTRACT_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tScene;',
    'uniform float uThreshold;',
    'void main(){',
    '  vec4 s = texture2D(tScene, vUv);',
    '  float a = clamp(s.a, 0.0, 1.0);',
    '  vec3 c = a > 0.02 ? (s.rgb / a) * smoothstep(0.02, 0.20, a) : vec3(0.0);',
    '  float br = max(c.r, max(c.g, c.b));',
    '  float soft = smoothstep(uThreshold, uThreshold * 1.38, br);',
    '  gl_FragColor = vec4(max(c - vec3(uThreshold), vec3(0.0)) * soft, 1.0);',
    '}',
  ].join('\n');

  const BLUR_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tDiffuse;',
    'uniform vec2 uDir;',
    'void main(){',
    '  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.2270270270;',
    '  sum += (texture2D(tDiffuse, vUv + uDir * 1.0).rgb + texture2D(tDiffuse, vUv - uDir * 1.0).rgb) * 0.1945945946;',
    '  sum += (texture2D(tDiffuse, vUv + uDir * 2.0).rgb + texture2D(tDiffuse, vUv - uDir * 2.0).rgb) * 0.1216216216;',
    '  sum += (texture2D(tDiffuse, vUv + uDir * 3.0).rgb + texture2D(tDiffuse, vUv - uDir * 3.0).rgb) * 0.0540540541;',
    '  sum += (texture2D(tDiffuse, vUv + uDir * 4.0).rgb + texture2D(tDiffuse, vUv - uDir * 4.0).rgb) * 0.0162162162;',
    '  gl_FragColor = vec4(sum, 1.0);',
    '}',
  ].join('\n');

  // Shared premultiplied-alpha helpers + FXAA 3.11 Console (GLSL ES 1.00 safe).
  // Console FXAA: 4-corner luma gradient -> edge direction `dir` -> inner 2-tap
  // rgbA / outer 2-tap rgbB along the edge, clamped by [lMin, lMax] to avoid ringing.
  const FXAA_LIB_FRAG = [
    'vec3 straightFromScene(vec4 s){',
    '  float a = clamp(s.a, 0.0, 1.0);',
    '  return a > 0.002 ? s.rgb / a : vec3(0.0);',
    '}',
    'float lumaOf(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }',
    'vec3 fxaaSample(vec2 uv, vec3 fallback){',
    '  vec4 s = texture2D(tScene, clamp(uv, vec2(0.0), vec2(1.0)));',
    '  float a = clamp(s.a, 0.0, 1.0);',
    '  return a > 0.002 ? straightFromScene(s) : fallback;',
    '}',
    'vec3 fxaa311(vec3 center, vec2 uv){',
    '  float lM = lumaOf(center);',
    '  vec3 cNW = fxaaSample(uv + vec2(-uTexel.x,  uTexel.y), center);',
    '  vec3 cNE = fxaaSample(uv + vec2( uTexel.x,  uTexel.y), center);',
    '  vec3 cSW = fxaaSample(uv + vec2(-uTexel.x, -uTexel.y), center);',
    '  vec3 cSE = fxaaSample(uv + vec2( uTexel.x, -uTexel.y), center);',
    '  float lNW = lumaOf(cNW); float lNE = lumaOf(cNE);',
    '  float lSW = lumaOf(cSW); float lSE = lumaOf(cSE);',
    '  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));',
    '  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));',
    '  if (lMax - lMin < max(0.0312, lMax * 0.125)) return center;',
    '  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));',
    '  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);',
    '  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);',
    '  dir = clamp(dir * rcpDirMin, vec2(-8.0, -8.0), vec2(8.0, 8.0)) * uTexel;',
    '  vec3 rgbA = 0.5 * (fxaaSample(uv + dir * (1.0 / 3.0 - 0.5), center)',
    '                   + fxaaSample(uv + dir * (2.0 / 3.0 - 0.5), center));',
    '  vec3 rgbB = rgbA * 0.5 + 0.25 * (fxaaSample(uv - dir * 0.5, center)',
    '                                 + fxaaSample(uv + dir * 0.5, center));',
    '  float lB = lumaOf(rgbB);',
    '  return (lB < lMin || lB > lMax) ? rgbA : rgbB;',
    '}',
  ];

  const COMPOSITE_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tScene;',
    'uniform sampler2D tBloom;',
    'uniform float uStrength;',
    'uniform vec2 uTexel;',
    'uniform float uUseFxaa;',
    ...FXAA_LIB_FRAG,
    'void main(){',
    '  vec4 scene4 = texture2D(tScene, vUv);',
    '  float a = clamp(scene4.a, 0.0, 1.0);',
    '  vec3 straight = straightFromScene(scene4);',
    '  if (uUseFxaa > 0.5 && a > 0.002) straight = fxaa311(straight, vUv);',
    '  vec3 bloom = uStrength > 0.001 ? texture2D(tBloom, vUv).rgb * uStrength : vec3(0.0);',
    '  gl_FragColor = vec4(straight + bloom, 1.0);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '  vec3 mappedBase = gl_FragColor.rgb;',
    '  gl_FragColor = vec4(bloom, 1.0);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '  vec3 mappedBloom = gl_FragColor.rgb;',
    '  vec3 finalPremul = mappedBase * a + mappedBloom * (1.0 - a);',
    '  gl_FragColor = vec4(finalPremul, a);',
    '}',
  ].join('\n');

  // Half-res GTAO. Orthographic depth is LINEAR; perspective is non-linear.
  // Sky protection: depth >= 0.9992 passes straight through as AO = 1.0.
  const GTAO_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tDepth;',
    'uniform float uCamNear;',
    'uniform float uCamFar;',
    'uniform float uIsOrtho;',
    'uniform vec2 uOrthoSpan;',
    'uniform float uTanHalfFov;',
    'uniform float uAspect;',
    'uniform vec2 uDepthTexel;',
    'uniform float uRadius;',
    'uniform float uBias;',
    'float linearize(float d){',
    '  if (uIsOrtho > 0.5) return mix(uCamNear, uCamFar, d);',
    '  return (uCamNear * uCamFar) / max(1e-4, uCamFar - d * (uCamFar - uCamNear));',
    '}',
    'vec3 viewPos(vec2 uv, float d){',
    '  float z = linearize(d);',
    '  if (uIsOrtho > 0.5) return vec3((uv - 0.5) * uOrthoSpan, -z);',
    '  vec2 ndc = uv * 2.0 - 1.0;',
    '  return vec3(ndc.x * uAspect * uTanHalfFov * z, ndc.y * uTanHalfFov * z, -z);',
    '}',
    'vec3 viewNormal(vec2 uv, float d, vec3 pC){',
    '  vec2 dx = vec2(uDepthTexel.x, 0.0);',
    '  vec2 dy = vec2(0.0, uDepthTexel.y);',
    '  float dL = texture2D(tDepth, uv - dx).x;',
    '  float dR = texture2D(tDepth, uv + dx).x;',
    '  float dD = texture2D(tDepth, uv - dy).x;',
    '  float dU = texture2D(tDepth, uv + dy).x;',
    '  float zC = linearize(d);',
    '  vec3 pL = viewPos(uv - dx, dL);',
    '  vec3 pR = viewPos(uv + dx, dR);',
    '  vec3 pD = viewPos(uv - dy, dD);',
    '  vec3 pU = viewPos(uv + dy, dU);',
    '  // Pick the 1-ring neighbor per axis with the SMALLEST linear-depth delta so',
    '  // silhouette depth discontinuities flatten instead of producing black halos.',
    '  vec3 pX = (abs(linearize(dR) - zC) < abs(linearize(dL) - zC)) ? pR : pL;',
    '  vec3 pY = (abs(linearize(dU) - zC) < abs(linearize(dD) - zC)) ? pU : pD;',
    '  vec3 tx = pX - pC;',
    '  vec3 ty = pY - pC;',
    '  if (length(tx) < 1e-5 || length(ty) < 1e-5) return vec3(0.0, 0.0, 1.0);',
    '  vec3 n = cross(tx, ty);',
    '  float ln = length(n);',
    '  if (ln < 1e-7) return vec3(0.0, 0.0, 1.0);',
    '  return n / ln;',
    '}',
    'void main(){',
    '  float dC = texture2D(tDepth, vUv).x;',
    '  if (dC >= 0.9992) { gl_FragColor = vec4(1.0); return; }',
    '  vec3 pC = viewPos(vUv, dC);',
    '  vec3 n = viewNormal(vUv, dC, pC);',
    '  float zC = linearize(dC);',
    '  vec2 radiusUv;',
    '  if (uIsOrtho > 0.5) {',
    '    radiusUv = vec2(uRadius / max(uOrthoSpan.x, 1e-3), uRadius / max(uOrthoSpan.y, 1e-3));',
    '  } else {',
    '    float zz = max(zC, 0.05);',
    '    float thf = max(uTanHalfFov, 1e-3);',
    '    radiusUv = vec2(uRadius / (2.0 * zz * thf * max(uAspect, 1e-3)), uRadius / (2.0 * zz * thf));',
    '  }',
    '  radiusUv = min(radiusUv, vec2(0.25));',
    '  // Golden-angle rotating disk: 2 rings x 4 directions = 8 taps.',
    '  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;',
    '  float occ = 0.0;',
    '  for (int i = 0; i < 8; i++) {',
    '    float ring = (i < 4) ? 0.55 : 1.0;',
    '    float ang = rot + float(i) * 2.39996323;',
    '    vec2 uvS = vUv + vec2(cos(ang), sin(ang)) * radiusUv * ring;',
    '    if (uvS.x < 0.0 || uvS.x > 1.0 || uvS.y < 0.0 || uvS.y > 1.0) continue;',
    '    float dS = texture2D(tDepth, uvS).x;',
    '    if (dS >= 0.9992) continue;',
    '    vec3 v = viewPos(uvS, dS) - pC;',
    '    float dist = length(v);',
    '    if (dist < 1e-4) continue;',
    '    float cosA = dot(v / dist, n);',
    '    // Minimum-slope bias prevents flat-ground self-occlusion speckles.',
    '    float horizon = max(0.0, cosA - uBias / dist);',
    '    float atten = clamp(1.0 - dist / (uRadius * 1.6), 0.0, 1.0);',
    '    occ += horizon * atten;',
    '  }',
    '  float ao = clamp(1.0 - (occ / 8.0) * 1.10, 0.16, 1.0);',
    '  gl_FragColor = vec4(vec3(ao), 1.0);',
    '}',
  ].join('\n');

  // 5-tap depth-bilateral AO blur (horizontal then vertical).
  const BLUR_AO_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tAO;',
    'uniform sampler2D tDepth;',
    'uniform vec2 uDir;',
    'uniform float uCamNear;',
    'uniform float uCamFar;',
    'uniform float uIsOrtho;',
    'uniform float uDepthScale;',
    'float linearizeAO(float d){',
    '  if (uIsOrtho > 0.5) return mix(uCamNear, uCamFar, d);',
    '  return (uCamNear * uCamFar) / max(1e-4, uCamFar - d * (uCamFar - uCamNear));',
    '}',
    'void main(){',
    '  float z0 = linearizeAO(texture2D(tDepth, vUv).x);',
    '  float sum = texture2D(tAO, vUv).r;',
    '  float wsum = 1.0;',
    '  for (int i = 1; i <= 2; i++) {',
    '    vec2 o = uDir * float(i);',
    '    float wBase = (i == 1) ? 0.72 : 0.34;',
    '    float wP = wBase * exp(-abs(z0 - linearizeAO(texture2D(tDepth, vUv + o).x)) * uDepthScale);',
    '    sum += texture2D(tAO, vUv + o).r * wP;',
    '    wsum += wP;',
    '    float wN = wBase * exp(-abs(z0 - linearizeAO(texture2D(tDepth, vUv - o).x)) * uDepthScale);',
    '    sum += texture2D(tAO, vUv - o).r * wN;',
    '    wsum += wN;',
    '  }',
    '  gl_FragColor = vec4(vec3(sum / max(wsum, 1e-4)), 1.0);',
    '}',
  ].join('\n');

  // Single final composite for the AO path: FXAA 3.11 Console + cold multiplicative AO
  // + selective bloom + tone mapping / sRGB output.
  const AO_COMPOSITE_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tScene;',
    'uniform sampler2D tBloom;',
    'uniform sampler2D tAO;',
    'uniform vec2 uTexel;',
    'uniform float uBloomStrength;',
    'uniform float uAOStrength;',
    'uniform float uNightMix;',
    'uniform sampler2D tTilt;',
    'uniform vec2 uTiltTexel;',
    'uniform float uTiltEnabled;',
    'uniform float uUseFxaa;',
    ...FXAA_LIB_FRAG,
    'void main(){',
    '  vec4 sC = texture2D(tScene, vUv);',
    '  float a = clamp(sC.a, 0.0, 1.0);',
    '  vec3 straight = straightFromScene(sC);',
    '  if (uUseFxaa > 0.5 && a > 0.002) straight = fxaa311(straight, vUv);',
    '  if (uAOStrength > 0.001) {',
    '    float ao = clamp(texture2D(tAO, vUv).r, 0.0, 1.0);',
    '    vec3 tint = mix(vec3(0.46, 0.55, 0.68), vec3(0.24, 0.34, 0.54), clamp(uNightMix, 0.0, 1.0));',
    '    straight *= mix(tint, vec3(1.0), mix(1.0, ao, uAOStrength));',
    '  }',
    '  // Depth-driven tilt-shift bokeh: 4-tap diagonal micro-merge, then mix by coverage.',
    '  if (uTiltEnabled > 0.5) {',
    '    vec4 dreamy = texture2D(tTilt, vUv);',
    '    if (dreamy.a > 0.016) {',
    '      vec2 pen = vec2(0.863, -0.863) * uTiltTexel;',
    '      vec4 grain = texture2D(tTilt, vUv + pen) + texture2D(tTilt, vUv - pen)',
    '                 + texture2D(tTilt, vUv + pen * vec2(1.0, -1.0)) + texture2D(tTilt, vUv - pen * vec2(1.0, -1.0));',
    '      dreamy = mix(dreamy, grain * 0.25, 0.64);',
    '    }',
    '    straight = mix(straight, dreamy.rgb, clamp(dreamy.a, 0.0, 1.0));',
    '  }',
    '  vec3 bloom = vec3(0.0);',
    '  if (uBloomStrength > 0.001) bloom = texture2D(tBloom, vUv).rgb * uBloomStrength;',
    '  gl_FragColor = vec4(straight + bloom, 1.0);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '  vec3 mappedBase = gl_FragColor.rgb;',
    '  gl_FragColor = vec4(bloom, 1.0);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '  vec3 mappedBloom = gl_FragColor.rgb;',
    '  vec3 finalPremul = mappedBase * a + mappedBloom * (1.0 - a);',
    '  gl_FragColor = vec4(finalPremul, a);',
    '}',
  ].join('\n');

  // ---------------------------------------------------------------------------
  // Depth-driven tilt-shift miniature DoF (WebGL1/2-compatible GLSL ES 1.00).
  // Signed CoC: negative = foreground, positive = background. Shared focus math
  // is reused by the foreground dilation pass and the half-res bokeh pass.
  // ---------------------------------------------------------------------------
  const TILT_COMMON_FRAG = [
    'uniform sampler2D tDepth;',
    'uniform float uCamNear;',
    'uniform float uCamFar;',
    'uniform float uIsOrtho;',
    'uniform float uFocusDepth;',
    'uniform float uFocusSpan;',
    'uniform float uTiltLensX;',
    'uniform float uTiltStrength;',
    'uniform float uTiltDeadzone;',
    'uniform float uTiltBlurScale;',
    'uniform float uTiltMaxRadius;',
    'float linearizeTiltDepth(float d){',
    '  if (uIsOrtho > 0.5) return mix(uCamNear, uCamFar, d);',
    '  return (uCamNear * uCamFar) / max(1e-4, uCamFar - d * (uCamFar - uCamNear));',
    '}',
    'float sampleValidDepth(vec2 uv, float fallbackZ, out float valid){',
    '  float d = texture2D(tDepth, uv).x;',
    '  if (d >= 0.9992) { valid = 0.0; return fallbackZ; }',
    '  valid = 1.0;',
    '  return linearizeTiltDepth(d);',
    '}',
    '// Auto-focus on the actual geometry at screen center (0.5, 0.5) via 5-tap trimmed mean.',
    '// Prevents focus drift when OrbitControls.zoomToCursor or multi-level verticality leaves',
    '// controls.target floating in front of or behind the object drawn at screen center.',
    'float resolveCenterFocusZ(){',
    '  float v0, v1, v2, v3, v4;',
    '  float z0 = sampleValidDepth(vec2(0.50, 0.50), uFocusDepth, v0);',
    '  float z1 = sampleValidDepth(vec2(0.47, 0.50), uFocusDepth, v1);',
    '  float z2 = sampleValidDepth(vec2(0.53, 0.50), uFocusDepth, v2);',
    '  float z3 = sampleValidDepth(vec2(0.50, 0.47), uFocusDepth, v3);',
    '  float z4 = sampleValidDepth(vec2(0.50, 0.53), uFocusDepth, v4);',
    '  float vSum = v0 + v1 + v2 + v3 + v4;',
    '  if (vSum < 0.5) return uFocusDepth;',
    '  if (vSum > 4.5) {',
    '    float zMin = min(z0, min(min(z1, z2), min(z3, z4)));',
    '    float zMax = max(z0, max(max(z1, z2), max(z3, z4)));',
    '    return (z0 + z1 + z2 + z3 + z4 - zMin - zMax) / 3.0;',
    '  }',
    '  return (z0 * v0 + z1 * v1 + z2 * v2 + z3 * v3 + z4 * v4) / vSum;',
    '}',
    'float circleAt(vec2 uv, float focusZ){',
    '  float d = texture2D(tDepth, uv).x;',
    '  float linearZ = linearizeTiltDepth(d);',
    '  float span = max(uFocusSpan, 1e-4);',
    '  if (d >= 0.9992) linearZ = focusZ + span * 1.5;',
    '  float f = 0.827 * ((linearZ - focusZ) / span) + 0.173 * (uv.y - 0.5);',
    '  float a = max(0.0, abs(f) - uTiltDeadzone);',
    '  // Fast pow-free curve (~a^1.38) avoids ANGLE D3D11 fxc compile stalls & pow(0) NaN.',
    '  float r = min(uTiltMaxRadius, uTiltBlurScale * a * (0.62 + 0.38 * a)) * uTiltStrength;',
    '  return f < 0.0 ? -1.127 * r : 0.831 * r;',
    '}',
  ].join('\n');

  const TILT_DILATE_FRAG = [
    'varying vec2 vUv;',
    TILT_COMMON_FRAG,
    'void main(){',
    '  float focusZ = resolveCenterFocusZ();',
    '  vec2 dx = vec2(uTiltLensX, 1.0);',
    '  float spread = max(0.0, -circleAt(vUv, focusZ));',
    '  mat2 turn = mat2(-0.737368878, 0.675490294, -0.675490294, -0.737368878);',
    '  vec2 ray = vec2(0.0, 1.0);',
    '  for (int j = 0; j < 12; j++) {',
    '    float t = float(j) / 12.0;',
    '    float r = 0.0038 + 0.0241 * t * t;',
    '    float nearCoC = -circleAt(vUv + dx * ray * r, focusZ);',
    '    spread = max(spread, nearCoC * smoothstep(r * 0.39, r * 0.82, nearCoC));',
    '    ray = turn * ray;',
    '  }',
    '  gl_FragColor = vec4(spread * 28.0, 0.0, 0.0, 1.0);',
    '}',
  ].join('\n');

  const TILT_BOKEH_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tScene;',
    'uniform sampler2D tSpread;',
    'uniform float uTiltMoving;',
    'uniform float uTiltQuality;',
    'uniform float uNightMix;',
    TILT_COMMON_FRAG,
    'vec3 tiltStraight(vec4 s){',
    '  float a = clamp(s.a, 0.0, 1.0);',
    '  return a > 0.002 ? s.rgb / a : vec3(0.0);',
    '}',
    'void main(){',
    '  float focusZ = resolveCenterFocusZ();',
    '  vec3 base = tiltStraight(texture2D(tScene, vUv));',
    '  float here = circleAt(vUv, focusZ);',
    '  vec2 lens = vec2(uTiltLensX, 1.0);',
    '  float reach = max(abs(here), texture2D(tSpread, vUv).x / 28.0);',
    '  float sharp = smoothstep(0.00042, 0.00375, abs(here));',
    '  if (reach < 0.00045) { gl_FragColor = vec4(base, 0.0); return; }',
    '  // Fixed 2x2 interleaved disc phase: dense round highlights, zero temporal noise.',
    '  vec2 phase = mod(floor(gl_FragCoord.xy), vec2(2.0));',
    '  float rot = dot(phase, vec2(1.534, 3.124));',
    '  vec2 ray = vec2(sin(rot), cos(rot));',
    '  vec3 backdrop = here >= 0.0 ? base : vec3(0.0);',
    '  float farWeight = here >= 0.0 ? 1.0 : 0.0;',
    '  vec3 front = vec3(0.0);',
    '  float nearWeight = 0.0;',
    '  float area = 0.0;',
    '  float samples = uTiltMoving > 0.5 ? (uTiltQuality < 0.5 ? 10.0 : 12.0) : (uTiltQuality < 0.5 ? 14.0 : mix(16.0, 24.0, smoothstep(0.003, 0.018, reach)));',
    '  float count = ceil(samples);',
    '  mat2 turn = mat2(-0.737368878, 0.675490294, -0.675490294, -0.737368878);',
    '  for (int i = 0; i < 24; i++) {',
    '    if (float(i) >= count) break;',
    '    float rad = sqrt((float(i) + 0.317) / count);',
    '    float dist = rad * reach;',
    '    vec2 uv = vUv + lens * ray * dist;',
    '    float radius = circleAt(uv, focusZ);',
    '    float spread = max(0.00092, reach * (uTiltMoving > 0.5 ? 0.27 : 0.17));',
    '    float covered = smoothstep(dist - spread, dist + spread, -radius);',
    '    float near = radius < 0.0 ? covered : 0.0;',
    '    float back = here < 0.0 ? 1.0 - near : smoothstep(0.32 * dist, 0.91 * dist, radius);',
    '    vec3 c = tiltStraight(texture2D(tScene, uv));',
    '    float peak = max(c.r, max(c.g, c.b));',
    '    float key = 0.92 + smoothstep(0.45, 1.15, peak) * (0.45 + 1.85 * uNightMix);',
    '    float gain = near * min(5.0, reach * reach / (radius * radius + 0.0000006));',
    '    front += c * (key * gain);',
    '    nearWeight += key * gain;',
    '    area += gain;',
    '    float behind = radius < -0.00073 ? 0.0 : back * key;',
    '    backdrop += c * behind;',
    '    farWeight += behind;',
    '    ray = turn * ray;',
    '  }',
    '  vec3 farColour = farWeight < 0.01 ? base : backdrop / farWeight;',
    '  vec3 foreColour = nearWeight > 0.001 ? front / nearWeight : base;',
    '  float alpha = clamp(area / count, 0.0, 1.0);',
    '  if (here < -0.00039 && farWeight <= 0.01) alpha = 1.0;',
    '  float coverage = alpha + sharp * (1.0 - alpha);',
    '  vec3 colour = foreColour * alpha + farColour * (1.0 - alpha) * sharp;',
    '  gl_FragColor = vec4(colour / max(0.0001, coverage), coverage);',
    '}',
  ].join('\n');

  function _cameraParams(cam) {
    const near = cam && Number.isFinite(cam.near) ? cam.near : 0.1;
    const far = cam && Number.isFinite(cam.far) ? cam.far : 1000;
    const isOrtho = !!(cam && cam.isOrthographicCamera);
    let spanX = 1;
    let spanY = 1;
    if (isOrtho) {
      const zoom = Math.max(1e-4, Number(cam.zoom) || 1);
      const left = Number(cam.left), right = Number(cam.right), top = Number(cam.top), bottom = Number(cam.bottom);
      if (Number.isFinite(left) && Number.isFinite(right) && Number.isFinite(top) && Number.isFinite(bottom)) {
        spanX = Math.max(1e-4, (right - left) / zoom);
        spanY = Math.max(1e-4, (top - bottom) / zoom);
      }
    }
    const fov = cam && Number.isFinite(cam.fov) ? cam.fov : 60;
    const tanHalfFov = Math.tan((_clamp(fov, 1, 179) * Math.PI) / 360);
    const aspect = (cam && Number.isFinite(cam.aspect) && cam.aspect > 1e-4) ? cam.aspect : 1;
    return { near, far, isOrtho, spanX, spanY, tanHalfFov, aspect };
  }

  function _setCameraUniforms(mat, p) {
    if (!mat || !mat.uniforms) return;
    const u = mat.uniforms;
    if (u.uCamNear) u.uCamNear.value = p.near;
    if (u.uCamFar) u.uCamFar.value = p.far;
    if (u.uIsOrtho) u.uIsOrtho.value = p.isOrtho ? 1.0 : 0.0;
    if (u.uOrthoSpan && u.uOrthoSpan.value && typeof u.uOrthoSpan.value.set === 'function') {
      u.uOrthoSpan.value.set(p.spanX, p.spanY);
    }
    if (u.uTanHalfFov) u.uTanHalfFov.value = p.tanHalfFov;
    if (u.uAspect) u.uAspect.value = p.aspect;
  }

  function _tiltBaseUniforms(T) {
    return {
      tDepth: { value: null },
      uCamNear: { value: 0.1 },
      uCamFar: { value: 1000 },
      uIsOrtho: { value: 1 },
      uOrthoSpan: { value: new T.Vector2(1, 1) },
      uTanHalfFov: { value: 0.577 },
      uAspect: { value: 1 },
      uFocusDepth: { value: 1 },
      uFocusSpan: { value: 1 },
      uTiltLensX: { value: 1 },
      uTiltStrength: { value: TILT_PRESETS.soft.strength },
      uTiltDeadzone: { value: TILT_PRESETS.soft.deadzone },
      uTiltBlurScale: { value: TILT_PRESETS.soft.blurScale },
      uTiltMaxRadius: { value: TILT_PRESETS.soft.maxRadius },
    };
  }

  function _createMaterials(T) {
    if (_quadScene) return;
    _quadScene = new T.Scene();
    _quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    _quadMesh = new T.Mesh(new T.PlaneGeometry(2, 2), null);
    _quadMesh.frustumCulled = false;
    _quadScene.add(_quadMesh);
    const quadOpts = { vertexShader: VERT, depthTest: false, depthWrite: false };
    _extractMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: { tScene: { value: null }, uThreshold: { value: CFG.threshold } },
      fragmentShader: EXTRACT_FRAG,
      toneMapped: false,
    }));
    _blurMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: { tDiffuse: { value: null }, uDir: { value: new T.Vector2(0, 0) } },
      fragmentShader: BLUR_FRAG,
      toneMapped: false,
    }));
    _compositeMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uStrength: { value: CFG.strength },
        uTexel: { value: new T.Vector2(1, 1) },
        uUseFxaa: { value: 0 },
      },
      fragmentShader: COMPOSITE_FRAG,
      toneMapped: true,
    }));
    _aoMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: {
        tDepth: { value: null },
        uCamNear: { value: 0.1 },
        uCamFar: { value: 1000 },
        uIsOrtho: { value: 1 },
        uOrthoSpan: { value: new T.Vector2(1, 1) },
        uTanHalfFov: { value: 0.577 },
        uAspect: { value: 1 },
        uDepthTexel: { value: new T.Vector2(1, 1) },
        uRadius: { value: CFG.aoRadius },
        uBias: { value: CFG.aoBias },
      },
      fragmentShader: GTAO_FRAG,
      toneMapped: false,
    }));
    _bilateralMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: {
        tAO: { value: null },
        tDepth: { value: null },
        uDir: { value: new T.Vector2(0, 0) },
        uCamNear: { value: 0.1 },
        uCamFar: { value: 1000 },
        uIsOrtho: { value: 1 },
        uDepthScale: { value: CFG.aoBlurDepthScale },
      },
      fragmentShader: BLUR_AO_FRAG,
      toneMapped: false,
    }));
    _aoCompositeMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        tAO: { value: null },
        uTexel: { value: new T.Vector2(1, 1) },
        uBloomStrength: { value: 0 },
        uAOStrength: { value: 0 },
        uNightMix: { value: 0 },
        tTilt: { value: null },
        uTiltTexel: { value: new T.Vector2(1, 1) },
        uTiltEnabled: { value: 0 },
        uUseFxaa: { value: 0 },
      },
      fragmentShader: AO_COMPOSITE_FRAG,
      toneMapped: true,
    }));
    _tiltDilateMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: _tiltBaseUniforms(T),
      fragmentShader: TILT_DILATE_FRAG,
      toneMapped: false,
    }));
    _tiltBokehMat = new T.ShaderMaterial(Object.assign({}, quadOpts, {
      uniforms: Object.assign(_tiltBaseUniforms(T), {
        tScene: { value: null },
        tSpread: { value: null },
        uTiltMoving: { value: 0 },
        uTiltQuality: { value: 1 },
        uNightMix: { value: 0 },
      }),
      fragmentShader: TILT_BOKEH_FRAG,
      toneMapped: false,
    }));
  }

  function _disposeTargets() {
    for (const rt of [_sceneRT, _brightRT, _blurRT_A, _blurRT_B, _aoRT_A, _aoRT_B, _tiltSpreadRT, _tiltBokehRT]) {
      try {
        if (rt && rt.depthTexture && typeof rt.depthTexture.dispose === 'function') rt.depthTexture.dispose();
      } catch (_e) {}
      try { if (rt && typeof rt.dispose === 'function') rt.dispose(); } catch (_e) {}
    }
    _sceneRT = _brightRT = _blurRT_A = _blurRT_B = _aoRT_A = _aoRT_B = _tiltSpreadRT = _tiltBokehRT = null;
    _sizeW = 0;
    _sizeH = 0;
    _pipeMode = '';
  }

  function _ensurePipeline(renderer, w, h, aoWant, bloomWant, tiltWant, fxaaOnly) {
    const T = _getTHREE();
    if (!T || !renderer) return false;
    if (_renderer && _renderer !== renderer) _disposeTargets();
    _renderer = renderer;
    _T = T;
    _createMaterials(T);
    if (w <= 0 || h <= 0) return false;
    const depthMode = !!(aoWant || tiltWant);
    const useFastFxaa = !!(!depthMode && fxaaOnly);
    const modeKey = (depthMode ? 'DEPTH' : (useFastFxaa ? 'FXAA' : 'MSAA')) +
      (aoWant ? '|AO' : '|NA') + (bloomWant ? '|B' : '|NB') + (tiltWant ? '|T' : '|NT');
    if (_sceneRT && w === _sizeW && h === _sizeH && _pipeMode === modeKey) return true;
    _disposeTargets();

    const mk = (tw, th, withDepth, msaaSamples, type) => new T.WebGLRenderTarget(tw, th, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: type || T.HalfFloatType,
      depthBuffer: !!withDepth,
      stencilBuffer: false,
      samples: msaaSamples || 0,
    });

    if (depthMode) {
      // WebGL2 / ANGLE D3D11: DepthTexture MUST NOT be attached to a samples > 0 target.
      const depthTex = new T.DepthTexture(w, h, T.UnsignedIntType);
      depthTex.format = T.DepthFormat;
      depthTex.minFilter = T.NearestFilter;
      depthTex.magFilter = T.NearestFilter;
      depthTex.generateMipmaps = false;
      _sceneRT = new T.WebGLRenderTarget(w, h, {
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        format: T.RGBAFormat,
        type: T.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false,
        samples: 0,
        depthTexture: depthTex,
      });
      if (aoWant) {
        const aw = Math.max(1, Math.floor(w * 0.5));
        const ah = Math.max(1, Math.floor(h * 0.5));
        const mkAO = () => new T.WebGLRenderTarget(aw, ah, {
          minFilter: T.LinearFilter,
          magFilter: T.LinearFilter,
          format: T.RGBAFormat,
          type: T.UnsignedByteType,
          depthBuffer: false,
          stencilBuffer: false,
          samples: 0,
        });
        _aoRT_A = mkAO();
        _aoRT_B = mkAO();
      }
      if (tiltWant) {
        // 1/4-res foreground CoC dilation (8-bit is enough for the spread mask).
        const sw = Math.max(1, Math.floor(w * 0.25));
        const sh = Math.max(1, Math.floor(h * 0.25));
        _tiltSpreadRT = mk(sw, sh, false, 0, T.UnsignedByteType);
        // 1/2-res HDR bokeh keep (HalfFloat preserves night highlight energy).
        const bw = Math.max(1, Math.floor(w * 0.5));
        const bh = Math.max(1, Math.floor(h * 0.5));
        _tiltBokehRT = mk(bw, bh, false, 0, T.HalfFloatType);
      }
    } else if (useFastFxaa) {
      // Integrated-GPU fast FXAA 3.11 path: render to samples:0 HDR target (bypassing
      // expensive 4x hardware MSAA resolve on Intel UHD) and resolve via single FXAA pass.
      _sceneRT = mk(w, h, true, 0);
    } else {
      // Original MSAA 4x HDR path (no DepthTexture attached).
      let samples = 0;
      const isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
      if (isWebGL2) {
        try {
          const gl = renderer.getContext && renderer.getContext();
          let maxSupported = 0;
          if (gl && gl.RGBA16F != null && typeof gl.getInternalformatParameter === 'function') {
            const list = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
            for (let i = 0; list && i < list.length; i++) {
              const s = Number(list[i]);
              if (s > maxSupported) maxSupported = s;
            }
          }
          if (maxSupported >= 4) samples = 4;
          else if (maxSupported >= 2) samples = 2;
        } catch (_e) { samples = 0; }
      }
      _sceneRT = mk(w, h, true, samples);
    }

    if (bloomWant) {
      const bw = Math.max(1, Math.floor(w / 2));
      const bh = Math.max(1, Math.floor(h / 2));
      _brightRT = mk(bw, bh, false, 0);
      _blurRT_A = mk(bw, bh, false, 0);
      _blurRT_B = mk(bw, bh, false, 0);
    }
    _sizeW = w;
    _sizeH = h;
    _pipeMode = modeKey;
    return true;
  }

  function _getBufferSize(renderer) {
    const T = _getTHREE();
    let w = 0, h = 0;
    try {
      if (renderer && typeof renderer.getDrawingBufferSize === 'function' && T && T.Vector2) {
        const v = new T.Vector2();
        renderer.getDrawingBufferSize(v);
        w = Math.floor(v.x); h = Math.floor(v.y);
      }
    } catch (_e) {}
    if ((!w || !h) && renderer && renderer.domElement) {
      w = renderer.domElement.width || 0;
      h = renderer.domElement.height || 0;
    }
    return { w: Math.max(1, w || 1), h: Math.max(1, h || 1) };
  }

  function _drawQuad(renderer, material, target) {
    if (!_quadScene || !_quadMesh || !_quadCam) return;
    _quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(_quadScene, _quadCam);
  }

  function _supportsAO(renderer) {
    const T = _getTHREE();
    if (!renderer || !T || !T.DepthTexture || typeof T.WebGLRenderTarget !== 'function') return false;
    try {
      if (renderer.capabilities && renderer.capabilities.isWebGL2) return true;
      const gl = renderer.getContext && renderer.getContext();
      if (gl && typeof gl.getExtension === 'function' && gl.getExtension('WEBGL_depth_texture')) return true;
    } catch (_e) {}
    return false;
  }

  let _tmpFocus = null;
  function _computeFocusDepth(cam, opts, p) {
    if (!cam) return p.near;
    const optTarget = opts && opts.focusTarget;
    let focusTarget = (optTarget && typeof optTarget.x === 'number' && typeof optTarget.z === 'number') ? optTarget : null;
    if (!focusTarget && typeof controls !== 'undefined' && controls && controls.target &&
        typeof controls.target.x === 'number' && typeof controls.target.z === 'number') {
      focusTarget = controls.target;
    }
    if (!focusTarget) {
      const pl = (cam.position && typeof cam.position.length === 'function') ? Number(cam.position.length()) : p.near;
      return Math.max(p.near, Number.isFinite(pl) ? pl : p.near);
    }
    const T = _getTHREE();
    if (!T || !T.Vector3) return p.near;
    if (typeof cam.updateMatrixWorld === 'function') cam.updateMatrixWorld();
    if (!_tmpFocus) _tmpFocus = new T.Vector3();
    _tmpFocus.set(Number(focusTarget.x) || 0, Number(focusTarget.y) || 0, Number(focusTarget.z) || 0);
    if (cam.matrixWorldInverse) _tmpFocus.applyMatrix4(cam.matrixWorldInverse);
    return Math.max(p.near, -_tmpFocus.z);
  }

  function _computeFocusSpan(p, focusDepth) {
    // Keep a comfortable minimum depth-of-field span (~10m) at extreme close-up zoom
    // so the inspected subject at screen center stays crisply in focus across its body.
    if (p.isOrtho) return Math.max(10.0, p.spanY);
    return Math.max(10.0, 2 * Math.max(p.near, focusDepth) * p.tanHalfFov);
  }

  function _computeTiltLensX(p) {
    return p.isOrtho
      ? p.spanY / Math.max(1e-4, p.spanX)
      : 1 / Math.max(1e-4, p.aspect);
  }

  function _tiltQualityLevel() {
    const tier = _currentTier();
    return tier === 'low' ? 0 : (tier === 'high' ? 2 : 1);
  }

  function _setTiltFocusUniforms(mat, p, focusDepth, focusSpan, lensX, tilt) {
    if (!mat || !mat.uniforms) return;
    _setCameraUniforms(mat, p);
    const tClose = _clamp((focusSpan - 14.0) / (56.0 - 14.0), 0.0, 1.0);
    const closeK = 1.0 - (tClose * tClose * (3.0 - 2.0 * tClose));
    const effDeadzone = Math.max(0.0, tilt.deadzone - 0.021 * closeK);
    const effBlurScale = tilt.blurScale + 0.0121 * closeK;
    const u = mat.uniforms;
    if (u.uFocusDepth) u.uFocusDepth.value = focusDepth;
    if (u.uFocusSpan) u.uFocusSpan.value = focusSpan;
    if (u.uTiltLensX) u.uTiltLensX.value = lensX;
    if (u.uTiltStrength) u.uTiltStrength.value = tilt.strength;
    if (u.uTiltDeadzone) u.uTiltDeadzone.value = effDeadzone;
    if (u.uTiltBlurScale) u.uTiltBlurScale.value = effBlurScale;
    if (u.uTiltMaxRadius) u.uTiltMaxRadius.value = tilt.maxRadius;
  }

  function isEnabled() { return !!_enabled; }
  function isAOEnabled() { return !!_aoEnabled; }
  function getTiltMode() { return _tiltMode; }
  function isTiltEnabled() { return _tiltMode !== 'off'; }

  function setTiltMode(mode, isManual) {
    const next = _normalizeTiltMode(mode);
    if (!next) return _tiltMode;
    _tiltMode = next;
    if (isManual) {
      _manualTilt = true;
      try {
        if (global.localStorage && typeof global.localStorage.setItem === 'function') {
          global.localStorage.setItem(TILT_STORAGE_KEY, _tiltMode);
        }
      } catch (_e) {}
    }
    return _tiltMode;
  }

  function cycleTiltMode(isManual) {
    const idx = TILT_MODES.indexOf(_tiltMode);
    const next = TILT_MODES[(idx + 1) % TILT_MODES.length];
    return setTiltMode(next, isManual);
  }

  function setEnabled(bool, isManual) {
    _enabled = !!bool;
    if (isManual) {
      _manual = true;
      _writeStoredToggle(_enabled, STORAGE_KEY);
    }
    return _enabled;
  }

  function setAOEnabled(bool, isManual) {
    _aoEnabled = !!bool;
    if (isManual) {
      _manualAO = true;
      _writeStoredToggle(_aoEnabled, AO_STORAGE_KEY);
    }
    return _aoEnabled;
  }

  function syncQualityTier(tier) {
    if (tier === 'low' || tier === 'medium' || tier === 'high') _tier = tier;
    if (!_manual) _enabled = (_tier === 'high');
    if (!_manualAO) _aoEnabled = (_tier === 'high');
    return _enabled;
  }

  function getConfig() {
    return Object.assign({}, CFG, {
      enabled: !!_enabled,
      aoEnabled: !!_aoEnabled,
      tier: _tier,
      manual: _manual,
      manualAO: _manualAO,
      tiltMode: _tiltMode,
      tiltEnabled: _tiltMode !== 'off',
      manualTilt: _manualTilt,
      tilt: TILT_PRESETS[_tiltMode] || null,
    });
  }

  function getState() {
    const ns = _currentNightMix();
    return {
      enabled: !!_enabled,
      bloomEnabled: !!_enabled,
      aoEnabled: !!_aoEnabled,
      tier: _tier,
      manual: _manual,
      manualAO: _manualAO,
      nightMix: ns,
      aoStrength: CFG.aoStrengthDay + (CFG.aoStrengthNight - CFG.aoStrengthDay) * ns,
      tiltMode: _tiltMode,
      tiltEnabled: _tiltMode !== 'off',
      manualTilt: _manualTilt,
    };
  }

  function render(renderer, scene, cam, renderSceneFn, opts) {
    const o = (opts && typeof opts === 'object') ? opts : null;
    const runScene = () => {
      if (typeof renderSceneFn === 'function') return renderSceneFn();
      if (renderer && scene && cam) return renderer.render(scene, cam);
      return undefined;
    };
    const aoActive = !!(_aoEnabled && _supportsAO(renderer));
    // P0-2/P0-3: suppressTilt only affects this frame; the persisted mode is untouched.
    const tiltActive = !!(_tiltMode !== 'off' && !(o && o.suppressTilt) && _supportsAO(renderer));
    const fxaaActive = !!(o && o.forceFxaa);
    // Bloom OFF + AO OFF + Tilt OFF + FastFXAA OFF: zero FBO allocation, zero extra pass (direct render).
    if (!_enabled && !aoActive && !tiltActive && !fxaaActive) {
      if (_sceneRT || _brightRT || _blurRT_A || _blurRT_B || _aoRT_A || _aoRT_B || _tiltSpreadRT || _tiltBokehRT) _disposeTargets();
      return runScene();
    }
    const T = _getTHREE();
    if (!T || !renderer || typeof renderer.setRenderTarget !== 'function' ||
        typeof T.WebGLRenderTarget !== 'function' || typeof T.HalfFloatType === 'undefined') {
      return runScene();
    }
    const size = _getBufferSize(renderer);
    if (!_ensurePipeline(renderer, size.w, size.h, aoActive, _enabled, tiltActive, fxaaActive)) return runScene();

    const prevTarget = (typeof renderer.getRenderTarget === 'function') ? renderer.getRenderTarget() : null;
    const prevAutoClear = renderer.autoClear;

    // 1) Scene -> HDR linear render target (Color + DepthTexture when AO or Tilt is active).
    renderer.autoClear = true;
    renderer.setRenderTarget(_sceneRT);
    if (typeof renderer.clear === 'function') renderer.clear(true, true, true);
    runScene();
    // Guard: some render paths may reset the target internally; re-render into sceneRT if so.
    if (typeof renderer.getRenderTarget === 'function' && renderer.getRenderTarget() !== _sceneRT) {
      renderer.setRenderTarget(_sceneRT);
      runScene();
    }

    // 2) Half-res GTAO + 2-pass 5-tap bilateral depth-aware blur.
    const p = _cameraParams(cam);
    if (aoActive && _aoMat && _bilateralMat && _aoRT_A && _aoRT_B) {
      _aoMat.uniforms.tDepth.value = _sceneRT.depthTexture;
      _aoMat.uniforms.uDepthTexel.value.set(1 / size.w, 1 / size.h);
      _setCameraUniforms(_aoMat, p);
      _drawQuad(renderer, _aoMat, _aoRT_A);
      const aw = _aoRT_A.width || Math.max(1, Math.floor(size.w * 0.5));
      const ah = _aoRT_A.height || Math.max(1, Math.floor(size.h * 0.5));
      _bilateralMat.uniforms.tDepth.value = _sceneRT.depthTexture;
      _bilateralMat.uniforms.uDepthScale.value = CFG.aoBlurDepthScale;
      _setCameraUniforms(_bilateralMat, p);
      _bilateralMat.uniforms.tAO.value = _aoRT_A.texture;
      _bilateralMat.uniforms.uDir.value.set(1 / aw, 0);
      _drawQuad(renderer, _bilateralMat, _aoRT_B);
      _bilateralMat.uniforms.tAO.value = _aoRT_B.texture;
      _bilateralMat.uniforms.uDir.value.set(0, 1 / ah);
      _drawQuad(renderer, _bilateralMat, _aoRT_A);
    }

    // 2b) Depth-driven tilt-shift: 1/4-res foreground CoC dilation -> 1/2-res bokeh.
    if (tiltActive && _tiltDilateMat && _tiltBokehMat && _tiltSpreadRT && _tiltBokehRT && _sceneRT.depthTexture) {
      const focusDepth = _computeFocusDepth(cam, o, p);
      const focusSpan = _computeFocusSpan(p, focusDepth);
      const lensX = _computeTiltLensX(p);
      const tilt = TILT_PRESETS[_tiltMode] || TILT_PRESETS.soft;
      _setTiltFocusUniforms(_tiltDilateMat, p, focusDepth, focusSpan, lensX, tilt);
      _setTiltFocusUniforms(_tiltBokehMat, p, focusDepth, focusSpan, lensX, tilt);
      _tiltDilateMat.uniforms.tDepth.value = _sceneRT.depthTexture;
      _drawQuad(renderer, _tiltDilateMat, _tiltSpreadRT);
      _tiltBokehMat.uniforms.tDepth.value = _sceneRT.depthTexture;
      _tiltBokehMat.uniforms.tScene.value = _sceneRT.texture;
      _tiltBokehMat.uniforms.tSpread.value = _tiltSpreadRT.texture;
      _tiltBokehMat.uniforms.uTiltMoving.value = (o && o.moving) ? 1 : 0;
      _tiltBokehMat.uniforms.uTiltQuality.value = _tiltQualityLevel();
      _tiltBokehMat.uniforms.uNightMix.value = _currentNightMix();
      _drawQuad(renderer, _tiltBokehMat, _tiltBokehRT);
    }

    // 3) Half-res selective bloom extraction + separable blur (skipped entirely when bloom is OFF).
    if (_enabled && _extractMat && _blurMat && _brightRT && _blurRT_A && _blurRT_B) {
      _extractMat.uniforms.tScene.value = _sceneRT.texture;
      _extractMat.uniforms.uThreshold.value = CFG.threshold;
      _drawQuad(renderer, _extractMat, _brightRT);
      const bw = _brightRT.width || Math.max(1, Math.floor(size.w / 2));
      const bh = _brightRT.height || Math.max(1, Math.floor(size.h / 2));
      const rad = CFG.radius;
      _blurMat.uniforms.tDiffuse.value = _brightRT.texture;
      _blurMat.uniforms.uDir.value.set(rad / bw, 0);
      _drawQuad(renderer, _blurMat, _blurRT_A);
      _blurMat.uniforms.tDiffuse.value = _blurRT_A.texture;
      _blurMat.uniforms.uDir.value.set(0, rad / bh);
      _drawQuad(renderer, _blurMat, _blurRT_B);
    }

    // 4) Single final composite + tone mapping / sRGB output (to the previous target).
    renderer.setRenderTarget(prevTarget);
    if ((aoActive || tiltActive) && _aoCompositeMat) {
      const ns = _currentNightMix();
      const u = _aoCompositeMat.uniforms;
      const tiltOn = !!(tiltActive && _tiltBokehRT);
      u.tScene.value = _sceneRT.texture;
      u.tBloom.value = (_enabled && _blurRT_B) ? _blurRT_B.texture : _sceneRT.texture;
      u.tAO.value = (aoActive && _aoRT_A) ? _aoRT_A.texture : _sceneRT.texture;
      u.uTexel.value.set(1 / size.w, 1 / size.h);
      u.uBloomStrength.value = _enabled ? CFG.strength : 0;
      u.uAOStrength.value = aoActive ? (CFG.aoStrengthDay + (CFG.aoStrengthNight - CFG.aoStrengthDay) * ns) : 0;
      u.uNightMix.value = ns;
      u.tTilt.value = tiltOn ? _tiltBokehRT.texture : _sceneRT.texture;
      u.uTiltEnabled.value = tiltOn ? 1 : 0;
      // FXAA only compensates missing hardware MSAA (samples:0 depth path).
      u.uUseFxaa.value = (_sceneRT && _sceneRT.samples === 0) ? 1 : 0;
      const tw = (tiltOn && _tiltBokehRT.width) ? _tiltBokehRT.width : Math.max(1, Math.floor(size.w * 0.5));
      const th = (tiltOn && _tiltBokehRT.height) ? _tiltBokehRT.height : Math.max(1, Math.floor(size.h * 0.5));
      u.uTiltTexel.value.set(1 / tw, 1 / th);
      _quadMesh.material = _aoCompositeMat;
    } else {
      _compositeMat.uniforms.tScene.value = _sceneRT.texture;
      _compositeMat.uniforms.tBloom.value = _blurRT_B ? _blurRT_B.texture : _sceneRT.texture;
      _compositeMat.uniforms.uStrength.value = _enabled ? CFG.strength : 0;
      _compositeMat.uniforms.uTexel.value.set(1 / size.w, 1 / size.h);
      // Pure-Bloom MSAA 4x keeps its samples; FXAA only runs when hardware MSAA is absent.
      _compositeMat.uniforms.uUseFxaa.value = (_sceneRT && _sceneRT.samples === 0) ? 1 : 0;
      _quadMesh.material = _compositeMat;
    }
    renderer.render(_quadScene, _quadCam);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    return undefined;
  }

  function dispose() {
    _disposeTargets();
    for (const m of [_extractMat, _blurMat, _compositeMat, _aoMat, _bilateralMat, _aoCompositeMat, _tiltDilateMat, _tiltBokehMat]) {
      try { if (m && typeof m.dispose === 'function') m.dispose(); } catch (_e) {}
    }
    if (_quadMesh && _quadMesh.geometry) {
      try { if (typeof _quadMesh.geometry.dispose === 'function') _quadMesh.geometry.dispose(); } catch (_e) {}
    }
    _quadScene = null; _quadCam = null; _quadMesh = null;
    _extractMat = _blurMat = _compositeMat = _aoMat = _bilateralMat = _aoCompositeMat = _tiltDilateMat = _tiltBokehMat = null;
    _renderer = null;
  }

  const api = {
    __hkPostBloom: true,
    TILT_STORAGE_KEY,
    TILT_PRESETS,
    isEnabled,
    setEnabled,
    isAOEnabled,
    setAOEnabled,
    getTiltMode,
    isTiltEnabled,
    setTiltMode,
    cycleTiltMode,
    syncQualityTier,
    getConfig,
    getState,
    render,
    dispose,
  };

  global.HKPostBloom = api;
  HKRuntime.postBloom = api;
})(typeof window !== 'undefined' ? window : globalThis);
