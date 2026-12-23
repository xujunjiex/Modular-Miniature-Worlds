/**
 * core/engine/post_bloom.js — Native Zero-Dependency HDR Selective Bloom (HKPostBloom)
 * =============================================================================
 * One-frame HDR pipeline using built-in THREE only:
 *   scene -> HalfFloat WebGLRenderTarget (MSAA 4x on WebGL2)
 *         -> half-res bright extraction (threshold > 1.0, HDR linear, no tone map)
 *         -> 2-pass separable 9-tap gaussian blur
 *         -> full-screen additive composite (+ tone mapping / sRGB output)
 *
 * Tier policy: high = ON by default, medium/low = OFF. A manual HUD toggle is
 * persisted to localStorage('hk_bloom_enabled') and respected across tier changes.
 * Disabled path = zero FBO allocation / zero extra pass (direct render only).
 */
(function installHKPostBloom(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  if (global.HKPostBloom && global.HKPostBloom.__hkPostBloom) {
    HKRuntime.postBloom = global.HKPostBloom;
    return;
  }

  const STORAGE_KEY = 'hk_bloom_enabled';
  const CFG = Object.freeze({
    threshold: 1.18,
    strength: 0.34,
    radius: 1.25,
    sceneSamples: 4,
    blurPasses: 2,
    blurTaps: 9,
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
  function _readStoredToggle() {
    try {
      if (global.localStorage && typeof global.localStorage.getItem === 'function') {
        const v = global.localStorage.getItem(STORAGE_KEY);
        if (v === '1' || v === 'true') return true;
        if (v === '0' || v === 'false') return false;
      }
    } catch (_e) {}
    return null;
  }
  function _writeStoredToggle(v) {
    try {
      if (global.localStorage && typeof global.localStorage.setItem === 'function') {
        global.localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
      }
    } catch (_e) {}
  }

  const _stored = _readStoredToggle();
  let _manual = _stored !== null;
  let _tier = _currentTier();
  let _enabled = _stored !== null ? _stored : (_tier === 'high');

  // GPU pipeline state (lazily allocated only when enabled for the first time).
  let _T = null;
  let _sceneRT = null;
  let _brightRT = null;
  let _blurRT_A = null;
  let _blurRT_B = null;
  let _quadScene = null;
  let _quadCam = null;
  let _quadMesh = null;
  let _extractMat = null;
  let _blurMat = null;
  let _compositeMat = null;
  let _sizeW = 0;
  let _sizeH = 0;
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

  function _disposeTargets() {
    for (const rt of [_sceneRT, _brightRT, _blurRT_A, _blurRT_B]) {
      try { if (rt && typeof rt.dispose === 'function') rt.dispose(); } catch (_e) {}
    }
    _sceneRT = _brightRT = _blurRT_A = _blurRT_B = null;
    _sizeW = 0;
    _sizeH = 0;
  }

  function _ensurePipeline(renderer, w, h) {
    const T = _getTHREE();
    if (!T || !renderer) return false;
    if (_renderer && _renderer !== renderer) {
      _disposeTargets();
    }
    _renderer = renderer;
    if (!_T) _T = T;
    if (!_quadScene) {
      _quadScene = new T.Scene();
      _quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      _quadMesh = new T.Mesh(new T.PlaneGeometry(2, 2), null);
      _quadMesh.frustumCulled = false;
      _quadScene.add(_quadMesh);
      _extractMat = new T.ShaderMaterial({
        uniforms: { tScene: { value: null }, uThreshold: { value: CFG.threshold } },
        vertexShader: VERT,
        fragmentShader: EXTRACT_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      _blurMat = new T.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, uDir: { value: new T.Vector2(0, 0) } },
        vertexShader: VERT,
        fragmentShader: BLUR_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      _compositeMat = new T.ShaderMaterial({
        uniforms: { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: CFG.strength } },
        vertexShader: VERT,
        fragmentShader: COMPOSITE_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: true,
      });
    }
    if (w <= 0 || h <= 0) return false;
    if (_sceneRT && w === _sizeW && h === _sizeH) return true;
    _disposeTargets();
    const isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
    // WebGL2: use 4x MSAA on the HalfFloat scene RT when the driver exposes RGBA16F
    // multisampling; otherwise fall back to 0 (some Intel/D3D11 ANGLE builds report
    // MAX_SAMPLES = 0 for RGBA16F and stall if a multisampled FBO is forced).
    let samples = 0;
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
    const mk = (tw, th, withDepth, msaa) => new T.WebGLRenderTarget(tw, th, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.HalfFloatType,
      depthBuffer: !!withDepth,
      stencilBuffer: false,
      samples: msaa ? samples : 0,
    });
    _sceneRT = mk(w, h, true, true);
    const bw = Math.max(1, Math.floor(w / 2));
    const bh = Math.max(1, Math.floor(h / 2));
    _brightRT = mk(bw, bh, false, false);
    _blurRT_A = mk(bw, bh, false, false);
    _blurRT_B = mk(bw, bh, false, false);
    _sizeW = w;
    _sizeH = h;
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

  function isEnabled() { return !!_enabled; }

  function setEnabled(bool, isManual) {
    _enabled = !!bool;
    if (isManual) {
      _manual = true;
      _writeStoredToggle(_enabled);
    }
    return _enabled;
  }

  function syncQualityTier(tier) {
    if (tier === 'low' || tier === 'medium' || tier === 'high') _tier = tier;
    if (!_manual) _enabled = (_tier === 'high');
    return _enabled;
  }

  function getConfig() {
    return Object.assign({}, CFG, { enabled: !!_enabled, tier: _tier, manual: _manual });
  }

  function render(renderer, scene, cam, renderSceneFn) {
    const runScene = () => {
      if (typeof renderSceneFn === 'function') return renderSceneFn();
      if (renderer && scene && cam) return renderer.render(scene, cam);
      return undefined;
    };
    // Disabled path: zero FBO allocation, zero extra pass.
    if (!_enabled) return runScene();
    const T = _getTHREE();
    if (!T || !renderer || typeof renderer.setRenderTarget !== 'function' ||
        typeof T.WebGLRenderTarget !== 'function' || typeof T.HalfFloatType === 'undefined') {
      return runScene();
    }
    const size = _getBufferSize(renderer);
    if (!_ensurePipeline(renderer, size.w, size.h)) return runScene();

    const prevTarget = (typeof renderer.getRenderTarget === 'function') ? renderer.getRenderTarget() : null;
    const prevAutoClear = renderer.autoClear;

    // 1) Scene -> HDR linear render target (MSAA on WebGL2). Scene background/alpha is preserved.
    renderer.autoClear = true;
    renderer.setRenderTarget(_sceneRT);
    if (typeof renderer.clear === 'function') renderer.clear(true, true, true);
    runScene();
    // Guard: some render paths may reset the target internally; re-render into sceneRT if so.
    if (typeof renderer.getRenderTarget === 'function' && renderer.getRenderTarget() !== _sceneRT) {
      renderer.setRenderTarget(_sceneRT);
      runScene();
    }

    // 2) Bright extraction at half resolution.
    _extractMat.uniforms.tScene.value = _sceneRT.texture;
    _extractMat.uniforms.uThreshold.value = CFG.threshold;
    _drawQuad(renderer, _extractMat, _brightRT);

    // 3) Separable 9-tap gaussian blur (H then V) with pixel-accurate half-res texel step.
    const bw = _brightRT.width || Math.max(1, Math.floor(size.w / 2));
    const bh = _brightRT.height || Math.max(1, Math.floor(size.h / 2));
    const rad = CFG.radius;
    _blurMat.uniforms.tDiffuse.value = _brightRT.texture;
    _blurMat.uniforms.uDir.value.set(rad / bw, 0);
    _drawQuad(renderer, _blurMat, _blurRT_A);
    _blurMat.uniforms.tDiffuse.value = _blurRT_A.texture;
    _blurMat.uniforms.uDir.value.set(0, rad / bh);
    _drawQuad(renderer, _blurMat, _blurRT_B);

    // 4) Full-screen additive composite + tone mapping / sRGB output (to the previous target).
    _compositeMat.uniforms.tScene.value = _sceneRT.texture;
    _compositeMat.uniforms.tBloom.value = _blurRT_B.texture;
    _compositeMat.uniforms.uStrength.value = CFG.strength;
    renderer.setRenderTarget(prevTarget);
    _quadMesh.material = _compositeMat;
    renderer.render(_quadScene, _quadCam);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    return undefined;
  }

  function dispose() {
    _disposeTargets();
    for (const m of [_extractMat, _blurMat, _compositeMat]) {
      try { if (m && typeof m.dispose === 'function') m.dispose(); } catch (_e) {}
    }
    if (_quadMesh && _quadMesh.geometry) {
      try { if (typeof _quadMesh.geometry.dispose === 'function') _quadMesh.geometry.dispose(); } catch (_e) {}
    }
    _quadScene = null; _quadCam = null; _quadMesh = null;
    _extractMat = _blurMat = _compositeMat = null;
    _renderer = null;
  }

  const api = {
    __hkPostBloom: true,
    isEnabled,
    setEnabled,
    syncQualityTier,
    getConfig,
    render,
    dispose,
  };

  global.HKPostBloom = api;
  HKRuntime.postBloom = api;
})(typeof window !== 'undefined' ? window : globalThis);
