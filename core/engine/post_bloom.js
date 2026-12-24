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
 *         -> single full-screen composite (cold multiplicative AO + Selective Bloom + light 5-tap FXAA
 *            + tone mapping / sRGB output)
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

  const _stored = _readStoredToggle(STORAGE_KEY);
  const _aoStored = _readStoredToggle(AO_STORAGE_KEY);
  let _manual = _stored !== null;
  let _manualAO = _aoStored !== null;
  let _tier = _currentTier();
  let _enabled = _stored !== null ? _stored : (_tier === 'high');
  let _aoEnabled = _aoStored !== null ? _aoStored : (_tier === 'high');

  // GPU pipeline state (lazily allocated only when enabled for the first time).
  let _T = null;
  let _sceneRT = null;
  let _brightRT = null;
  let _blurRT_A = null;
  let _blurRT_B = null;
  let _aoRT_A = null;
  let _aoRT_B = null;
  let _quadScene = null;
  let _quadCam = null;
  let _quadMesh = null;
  let _extractMat = null;
  let _blurMat = null;
  let _compositeMat = null;
  let _aoMat = null;
  let _bilateralMat = null;
  let _aoCompositeMat = null;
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

  const COMPOSITE_FRAG = [
    'varying vec2 vUv;',
    'uniform sampler2D tScene;',
    'uniform sampler2D tBloom;',
    'uniform float uStrength;',
    'void main(){',
    '  vec4 scene4 = texture2D(tScene, vUv);',
    '  float a = clamp(scene4.a, 0.0, 1.0);',
    '  vec3 straight = a > 0.002 ? (scene4.rgb / a) : vec3(0.0);',
    '  vec3 bloom = texture2D(tBloom, vUv).rgb * uStrength;',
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

  // Single final composite for the AO path: 5-tap FXAA + cold multiplicative AO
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
    'vec3 straightFromScene(vec4 s){',
    '  float a = clamp(s.a, 0.0, 1.0);',
    '  return a > 0.002 ? s.rgb / a : vec3(0.0);',
    '}',
    'float lumaOf(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }',
    'void main(){',
    '  vec4 sC = texture2D(tScene, vUv);',
    '  float a = clamp(sC.a, 0.0, 1.0);',
    '  vec3 straight = a > 0.002 ? sC.rgb / a : vec3(0.0);',
    '  // Lightweight 5-tap FXAA (center + 4 neighbours) compensates samples:0 edges.',
    '  vec3 cL = straightFromScene(texture2D(tScene, vUv - vec2(uTexel.x, 0.0)));',
    '  vec3 cR = straightFromScene(texture2D(tScene, vUv + vec2(uTexel.x, 0.0)));',
    '  vec3 cD = straightFromScene(texture2D(tScene, vUv - vec2(0.0, uTexel.y)));',
    '  vec3 cU = straightFromScene(texture2D(tScene, vUv + vec2(0.0, uTexel.y)));',
    '  float lC = lumaOf(straight);',
    '  float lL = lumaOf(cL);',
    '  float lR = lumaOf(cR);',
    '  float lD = lumaOf(cD);',
    '  float lU = lumaOf(cU);',
    '  float lMin = min(lC, min(min(lL, lR), min(lD, lU)));',
    '  float lMax = max(lC, max(max(lL, lR), max(lD, lU)));',
    '  float edge = lMax - lMin;',
    '  float edgeThr = max(0.06, lMax * 0.10);',
    '  if (edge > edgeThr) {',
    '    vec3 avg = (cL + cR + cD + cU) * 0.25;',
    '    float blend = clamp((edge - edgeThr) / max(lMax, 1e-3) * 0.55, 0.0, 0.46);',
    '    straight = mix(straight, avg, blend);',
    '  }',
    '  if (uAOStrength > 0.001) {',
    '    float ao = clamp(texture2D(tAO, vUv).r, 0.0, 1.0);',
    '    vec3 tint = mix(vec3(0.46, 0.55, 0.68), vec3(0.24, 0.34, 0.54), clamp(uNightMix, 0.0, 1.0));',
    '    straight *= mix(tint, vec3(1.0), mix(1.0, ao, uAOStrength));',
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
      uniforms: { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: CFG.strength } },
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
      },
      fragmentShader: AO_COMPOSITE_FRAG,
      toneMapped: true,
    }));
  }

  function _disposeTargets() {
    for (const rt of [_sceneRT, _brightRT, _blurRT_A, _blurRT_B, _aoRT_A, _aoRT_B]) {
      try {
        if (rt && rt.depthTexture && typeof rt.depthTexture.dispose === 'function') rt.depthTexture.dispose();
      } catch (_e) {}
      try { if (rt && typeof rt.dispose === 'function') rt.dispose(); } catch (_e) {}
    }
    _sceneRT = _brightRT = _blurRT_A = _blurRT_B = _aoRT_A = _aoRT_B = null;
    _sizeW = 0;
    _sizeH = 0;
    _pipeMode = '';
  }

  function _ensurePipeline(renderer, w, h, aoWant, bloomWant) {
    const T = _getTHREE();
    if (!T || !renderer) return false;
    if (_renderer && _renderer !== renderer) _disposeTargets();
    _renderer = renderer;
    _T = T;
    _createMaterials(T);
    if (w <= 0 || h <= 0) return false;
    const modeKey = (aoWant ? 'AO' : 'MSAA') + (bloomWant ? '|B' : '|N');
    if (_sceneRT && w === _sizeW && h === _sizeH && _pipeMode === modeKey) return true;
    _disposeTargets();

    const mk = (tw, th, withDepth, msaaSamples) => new T.WebGLRenderTarget(tw, th, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.HalfFloatType,
      depthBuffer: !!withDepth,
      stencilBuffer: false,
      samples: msaaSamples || 0,
    });

    if (aoWant) {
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

  function isEnabled() { return !!_enabled; }
  function isAOEnabled() { return !!_aoEnabled; }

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
    };
  }

  function render(renderer, scene, cam, renderSceneFn) {
    const runScene = () => {
      if (typeof renderSceneFn === 'function') return renderSceneFn();
      if (renderer && scene && cam) return renderer.render(scene, cam);
      return undefined;
    };
    const aoActive = !!(_aoEnabled && _supportsAO(renderer));
    // Bloom OFF + AO OFF: zero FBO allocation, zero extra pass (direct render).
    if (!_enabled && !aoActive) {
      if (_sceneRT || _brightRT || _blurRT_A || _blurRT_B || _aoRT_A || _aoRT_B) _disposeTargets();
      return runScene();
    }
    const T = _getTHREE();
    if (!T || !renderer || typeof renderer.setRenderTarget !== 'function' ||
        typeof T.WebGLRenderTarget !== 'function' || typeof T.HalfFloatType === 'undefined') {
      return runScene();
    }
    const size = _getBufferSize(renderer);
    if (!_ensurePipeline(renderer, size.w, size.h, aoActive, _enabled)) return runScene();

    const prevTarget = (typeof renderer.getRenderTarget === 'function') ? renderer.getRenderTarget() : null;
    const prevAutoClear = renderer.autoClear;

    // 1) Scene -> HDR linear render target (Color + DepthTexture when AO is active).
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
    if (aoActive && _aoCompositeMat) {
      const ns = _currentNightMix();
      const u = _aoCompositeMat.uniforms;
      u.tScene.value = _sceneRT.texture;
      u.tBloom.value = (_enabled && _blurRT_B) ? _blurRT_B.texture : _sceneRT.texture;
      u.tAO.value = _aoRT_A ? _aoRT_A.texture : _sceneRT.texture;
      u.uTexel.value.set(1 / size.w, 1 / size.h);
      u.uBloomStrength.value = _enabled ? CFG.strength : 0;
      u.uAOStrength.value = CFG.aoStrengthDay + (CFG.aoStrengthNight - CFG.aoStrengthDay) * ns;
      u.uNightMix.value = ns;
      _quadMesh.material = _aoCompositeMat;
    } else {
      _compositeMat.uniforms.tScene.value = _sceneRT.texture;
      _compositeMat.uniforms.tBloom.value = _blurRT_B ? _blurRT_B.texture : _sceneRT.texture;
      _compositeMat.uniforms.uStrength.value = _enabled ? CFG.strength : 0;
      _quadMesh.material = _compositeMat;
    }
    renderer.render(_quadScene, _quadCam);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    return undefined;
  }

  function dispose() {
    _disposeTargets();
    for (const m of [_extractMat, _blurMat, _compositeMat, _aoMat, _bilateralMat, _aoCompositeMat]) {
      try { if (m && typeof m.dispose === 'function') m.dispose(); } catch (_e) {}
    }
    if (_quadMesh && _quadMesh.geometry) {
      try { if (typeof _quadMesh.geometry.dispose === 'function') _quadMesh.geometry.dispose(); } catch (_e) {}
    }
    _quadScene = null; _quadCam = null; _quadMesh = null;
    _extractMat = _blurMat = _compositeMat = _aoMat = _bilateralMat = _aoCompositeMat = null;
    _renderer = null;
  }

  const api = {
    __hkPostBloom: true,
    isEnabled,
    setEnabled,
    isAOEnabled,
    setAOEnabled,
    syncQualityTier,
    getConfig,
    getState,
    render,
    dispose,
  };

  global.HKPostBloom = api;
  HKRuntime.postBloom = api;
})(typeof window !== 'undefined' ? window : globalThis);
