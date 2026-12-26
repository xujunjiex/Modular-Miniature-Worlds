/**
 * core/engine/weather_fx.js — Atmospheric Lit Rain Curtain & Splash System
 * =============================================================================
 * Phase 4 Pillar 4 + Batch A rain overhaul:
 *   1) 1-Draw-Call Multi-Layer Velocity-Aligned Slanted Rain Curtain
 *      (InstancedMesh, 3 depth/speed layers, pre-baked 128x128 soft anti-aliased
 *       streak DataTexture with mipmaps, screen-space >=1.45px minimum width with
 *       energy-conserving alpha attenuation, CPU-integrated fall phase + wind drift
 *       so the shader never multiplies uTime by speed, linear sky/moon tint plus
 *       local lamp scattering, and clean clipping at HKShelterMap roof heights)
 *   2) 1-Draw-Call Ground, Roof & Water Raindrop Splash Rings
 *      (InstancedMesh, animated expanding rings snapped to exposed surfaceY
 *       via HKShelterMap.sampleSurfaceY, catching local lamp warmth at night)
 *
 * Drizzle (rain ~0.45, storm 0) and thunderstorm (rain 1.0, storm 1.0) are
 * explicitly separated in particle count, speed, slant, thickness, alpha and
 * splash activity.
 */
(function () {
  if (typeof window === 'undefined' || window.HKWeatherFX) return;

  const MAX_STREAKS = 1200;
  const MAX_SPLASHES = 210;
  const RAIN_TOP_Y = 14.5;
  const RAIN_FLOOR_Y = -2.2; // wrapping floor; real ground fade uses uRainFloorY
  const MIN_STREAK_PX = 1.45;
  const STREAK_TEX_SIZE = 128;

  let _initialized = false;
  let _active = false;
  let _root = null;
  let _rainMesh = null;
  let _rainMat = null;
  let _rainTex = null;
  let _splashMesh = null;
  let _splashMat = null;
  let _splashSeeds = null;
  let _splashAttrPos = null;
  let _splashAttrParam = null;
  let _rainVolume = { cx: 0, cz: 0, sx: 26, sz: 26 };
  let _splashTickAccum = 0;
  // CPU-integrated rain state (never uTime * speed in the shader)
  let _rainFallPhase = 0;
  let _rainDriftX = 0;
  let _rainDriftZ = 0;
  let _rainFloorY = -0.35;
  let _rainFloorAt = -1;
  let _rainFloorKey = '';

  function _getQualityTier() {
    try {
      if (window.HKQuality && typeof window.HKQuality.getTier === 'function') {
        return window.HKQuality.getTier() || 'medium';
      }
    } catch (_e) {}
    return 'medium';
  }

  function _getLightUniforms() {
    if (window.HKWaterSystem && typeof window.HKWaterSystem.getSharedUniforms === 'function') {
      return window.HKWaterSystem.getSharedUniforms();
    }
    if (window.HKWeatherUniforms && window.HKWeatherUniforms.uSceneLightPos && window.HKWeatherUniforms.uSceneLightCol) {
      return {
        uWaterLightPos: window.HKWeatherUniforms.uSceneLightPos,
        uWaterLightCol: window.HKWeatherUniforms.uSceneLightCol,
      };
    }
    return null;
  }

  function _getActiveCamera() {
    let cam = null;
    try {
      if (window.__hkBinocularActive && window.__hkBinoCamera) cam = window.__hkBinoCamera;
    } catch (_e) {}
    if (!cam) {
      try { if (typeof camera !== 'undefined' && camera) cam = camera; } catch (_e) {}
    }
    if (!cam && window.HKOverviewCamera && window.HKOverviewCamera.camera) cam = window.HKOverviewCamera.camera;
    if (!cam && window.__hkStudio && window.__hkStudio.camera) cam = window.__hkStudio.camera;
    return cam || null;
  }

  function _getActiveCameraZoom() {
    const cam = _getActiveCamera();
    const z = cam && Number.isFinite(Number(cam.zoom)) ? Number(cam.zoom) : 1.0;
    return Math.max(0.38, Math.min(1.0, 1.0 / Math.sqrt(Math.max(0.7, z))));
  }

  function _getViewportHeight() {
    let vh = 0;
    try { if (typeof window !== 'undefined' && window.innerHeight > 0) vh = window.innerHeight; } catch (_e) {}
    if (!vh) {
      try {
        if (typeof document !== 'undefined' && document.documentElement) vh = document.documentElement.clientHeight || 0;
      } catch (_e) {}
    }
    return vh > 0 ? vh : 720;
  }

  // Minimum world-space streak width that still covers >= 1.45 CSS pixels.
  function _computeMinWorldWidth(cam) {
    if (!cam || !cam.isOrthographicCamera) return 0.0;
    const top = Number(cam.top), bottom = Number(cam.bottom);
    const zoom = Number(cam.zoom);
    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return 0.0;
    const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1.0;
    const span = Math.abs(top - bottom) / (z * _getViewportHeight());
    return Number.isFinite(span) && span > 0 ? span * MIN_STREAK_PX : 0.0;
  }

  function _computeActiveVolume() {
    let cx = 0, cz = 0, sx = 24, sz = 24;
    const sm = window.HKShelterMap;
    // Full-world overview: expand rain box to cover the visible camera width.
    // P0-5: no fixed 72m ceiling — up to 220m for the full city, scaling with zone span.
    const cam = _getActiveCamera();
    let viewW = 0, viewH = 0;
    if (cam && cam.isOrthographicCamera && Number.isFinite(Number(cam.zoom))) {
      const z = Math.max(0.05, Number(cam.zoom) || 1);
      viewW = Math.abs((Number(cam.right) || 0) - (Number(cam.left) || 0)) / z;
      viewH = Math.abs((Number(cam.top) || 0) - (Number(cam.bottom) || 0)) / z;
    }
    let maxSpan = 180;
    const smReady = !!(sm && typeof sm.isReady === 'function' && sm.isReady());
    let b = null, bSpanX = 0, bSpanZ = 0;
    if (smReady) {
      b = sm.getBounds();
      bSpanX = Math.max(8, b.spanX);
      bSpanZ = Math.max(8, b.spanZ);
      maxSpan = Math.max(72, Math.min(220, Math.max(bSpanX, bSpanZ) * 1.25));
    }
    const wantSpan = Math.max(34, Math.min(maxSpan, Math.max(viewW, viewH) * 1.32));
    if (smReady) {
      // Single-zone view (<= 36m): cover entire zone cleanly.
      // Full 8-zone world: expand dynamically around OrbitControls target.
      if (bSpanX <= 36 && bSpanZ <= 36) {
        cx = (b.minX + b.maxX) * 0.5;
        cz = (b.minZ + b.maxZ) * 0.5;
        sx = bSpanX;
        sz = bSpanZ;
      } else {
        const tgt = (typeof controls !== 'undefined' && controls && controls.target) ? controls.target : null;
        cx = tgt ? tgt.x : (b.minX + b.maxX) * 0.5;
        cz = tgt ? tgt.z : (b.minZ + b.maxZ) * 0.5;
        sx = wantSpan;
        sz = wantSpan;
      }
    } else if (typeof controls !== 'undefined' && controls && controls.target) {
      cx = controls.target.x;
      cz = controls.target.z;
    }
    _rainVolume.cx = cx;
    _rainVolume.cz = cz;
    _rainVolume.sx = sx;
    _rainVolume.sz = sz;
    return _rainVolume;
  }

  // Adaptive ground fade height: sample real terrain/roof surfaces; fallback to shelters.
  function _resolveRainFloorY(vol) {
    const key = `${Math.round(vol.cx * 0.5)}:${Math.round(vol.cz * 0.5)}:${Math.round(vol.sx)}:${Math.round(vol.sz)}`;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (_rainFloorKey === key && (now - _rainFloorAt) < 900) return _rainFloorY;
    _rainFloorKey = key;
    _rainFloorAt = now;
    const sm = window.HKShelterMap;
    let floor = null;
    if (sm && sm.isReady()) {
      const pts = [[0, 0], [-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38], [0, 0.42], [0.42, 0]];
      for (let i = 0; i < pts.length; i++) {
        try {
          const sy = sm.sampleSurfaceY(vol.cx + pts[i][0] * vol.sx, vol.cz + pts[i][1] * vol.sz);
          if (Number.isFinite(sy) && sy > -3.0 && sy < 12.0) {
            if (floor === null || sy < floor) floor = sy;
          }
        } catch (_e) {}
      }
    }
    if (floor === null) floor = 0.0;
    _rainFloorY = Math.max(-2.6, Math.min(3.6, floor));
    return _rainFloorY;
  }

  // ---------------------------------------------------------------------------
  // Pre-baked 128x128 soft anti-aliased rain streak atlas.
  //   - soft horizontal Gaussian falloff (no hard line edges)
  //   - warm bright droplet head near the bottom
  //   - airy dissolving tail towards the top
  // LinearMipmapLinearFilter + ClampToEdgeWrapping for smooth distant streaks.
  // ---------------------------------------------------------------------------
  function _buildRainStreakTexture(T) {
    if (_rainTex) return _rainTex;
    const S = STREAK_TEX_SIZE;
    const data = new Uint8Array(S * S * 4);
    const clamp01 = (v) => (v < 0 ? 0 : (v > 1 ? 1 : v));
    let ptr = 0;
    for (let y = 0; y < S; y++) {
      const v = y / (S - 1); // 0 = bottom (droplet head), 1 = top (dissolving tail)
      const headC = 0.15, headW = 0.10;
      const head = Math.exp(-Math.pow((v - headC) / headW, 2));
      const tail = v > headC ? Math.pow(Math.max(0, 1 - (v - headC) / (1 - headC)), 1.55) : 0;
      const below = v < headC ? Math.pow(clamp01(v / headC), 1.25) : 1;
      const vProfile = clamp01((head * 0.95 + tail * 0.82) * below);
      // Width: brighter/rounder at the droplet head, airy and slightly narrower along the tail.
      const sigma = 0.070 + 0.060 * head + 0.030 * (1 - v);
      for (let x = 0; x < S; x++) {
        const dx = (x / (S - 1) - 0.5) * 2;
        const gauss = Math.exp(-(dx * dx) / (2 * sigma * sigma));
        const a = clamp01(vProfile * gauss);
        // Gentle warm tint at the head ("温润雨滴微亮")
        const warm = 1.0 - 0.10 * head;
        data[ptr++] = Math.round(255 * warm);
        data[ptr++] = Math.round(255 * (0.985 - 0.03 * head));
        data[ptr++] = Math.round(255 * (0.955 - 0.06 * head));
        data[ptr++] = Math.round(255 * a);
      }
    }
    const tex = new T.DataTexture(data, S, S, T.RGBAFormat, T.UnsignedByteType);
    tex.name = 'hk_rain_streak_atlas';
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter || T.LinearFilter;
    tex.generateMipmaps = !!T.LinearMipmapLinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;
    _rainTex = tex;
    return tex;
  }

  function _buildRainCurtain(T) {
    const baseGeom = new T.PlaneGeometry(1, 1);
    const instGeom = new T.InstancedBufferGeometry();
    instGeom.index = baseGeom.index;
    instGeom.attributes.position = baseGeom.attributes.position;
    instGeom.attributes.uv = baseGeom.attributes.uv;
    baseGeom.dispose();

    const aSeed = new Float32Array(MAX_STREAKS * 4);
    const aStyle = new Float32Array(MAX_STREAKS * 4);

    // Deterministic seeded PRNG for consistent visual density across runs
    let seed = 133742;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < MAX_STREAKS; i++) {
      const o = i * 4;
      aSeed[o] = rand();     // normX
      aSeed[o + 1] = rand(); // normZ
      aSeed[o + 2] = rand(); // phaseY
      const rLayer = rand();
      const layer = rLayer < 0.28 ? 0 : (rLayer < 0.80 ? 1 : 2);
      aSeed[o + 3] = layer;

      if (layer === 0) {
        // Far rain-mist curtain: slightly wider, very soft, low alpha
        aStyle[o] = 0.017 + rand() * 0.009;     // base width (m)
        aStyle[o + 1] = 0.72 + rand() * 0.38;   // length (m)
        aStyle[o + 2] = 0.94 + rand() * 0.12;   // relative fall speed (drizzle 6.9-7.8 / storm 11.5-13.0 m/s)
        aStyle[o + 3] = 0.44 + rand() * 0.18;   // alpha mul
      } else if (layer === 1) {
        // Mid main rain streaks: fine and continuous
        aStyle[o] = 0.018 + rand() * 0.009;
        aStyle[o + 1] = 0.95 + rand() * 0.40;
        aStyle[o + 2] = 0.98 + rand() * 0.12;   // drizzle 7.2-8.1 / storm 12.0-13.5 m/s
        aStyle[o + 3] = 0.68 + rand() * 0.20;
      } else {
        // Near glinting raindrop streaks that catch warm lamp/sign light
        aStyle[o] = 0.024 + rand() * 0.014;
        aStyle[o + 1] = 1.30 + rand() * 0.48;
        aStyle[o + 2] = 1.02 + rand() * 0.13;   // drizzle 7.5-8.45 / storm 12.5-14.1 m/s
        aStyle[o + 3] = 0.86 + rand() * 0.14;
      }
    }

    instGeom.setAttribute('aSeed', new T.InstancedBufferAttribute(aSeed, 4));
    instGeom.setAttribute('aStyle', new T.InstancedBufferAttribute(aStyle, 4));
    instGeom.instanceCount = MAX_STREAKS;

    const wu = window.HKWeatherUniforms || {};
    const lu = _getLightUniforms();
    const dummyLightPos = [];
    const dummyLightCol = [];
    for (let li = 0; li < 6; li++) {
      dummyLightPos.push(new T.Vector4(0, -999, 0, 1));
      dummyLightCol.push(new T.Vector4(0, 0, 0, 0));
    }

    const fallbackTex = wu.uShelterMap ? wu.uShelterMap.value : new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat);

    _rainMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.DoubleSide,
      blending: T.NormalBlending,
      uniforms: {
        uRainLevel: wu.uRainLevel || { value: 0 },
        uStormIntensity: wu.uStormIntensity || { value: 0 },
        uNightMix: wu.uNightMix || { value: 0 },
        uSunsetK: wu.uSunsetK || { value: 0 },
        uWindDir: wu.uWindDir || { value: new T.Vector2(0.92, 0.39) },
        uWindStrength: wu.uWindStrength || { value: 0.25 },
        uSkyRefl: (typeof globalSkyRefl !== 'undefined' && globalSkyRefl) ? globalSkyRefl : { value: new T.Color(0x9ab8d4) },
        uSunCol: (typeof globalSunCol !== 'undefined' && globalSunCol) ? globalSunCol : { value: new T.Color(0xffe8b6) },
        uStormFlash: { value: 0 },
        uRainVolume: { value: new T.Vector4(0, 0, 26, 26) },
        uShelterMap: wu.uShelterMap || { value: fallbackTex },
        uShelterBounds: wu.uShelterBounds || { value: new T.Vector4(-20, -20, 0.025, 0.025) },
        uHasShelterMap: wu.uHasShelterMap || { value: 0.0 },
        uLightPos: lu ? lu.uWaterLightPos : { value: dummyLightPos },
        uLightCol: lu ? lu.uWaterLightCol : { value: dummyLightCol },
        uZoomScale: { value: 1.0 },
        uRainTex: { value: _buildRainStreakTexture(T) },
        uMinWorldWidth: { value: 0.0 },
        uRainFallPhase: { value: 0.0 },
        uRainDriftXZ: { value: new T.Vector2(0, 0) },
        uRainFloorY: { value: -0.35 },
      },
      vertexShader: `
        attribute vec4 aSeed;
        attribute vec4 aStyle;
        uniform float uRainLevel;
        uniform float uStormIntensity;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform vec4 uRainVolume;
        uniform float uZoomScale;
        uniform float uMinWorldWidth;
        uniform float uRainFallPhase;
        uniform vec2 uRainDriftXZ;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vAlphaMul;
        varying float vLayer;

        void main() {
          vUv = uv;
          float rainK = clamp(uRainLevel, 0.0, 1.0);
          float stormK = clamp(uStormIntensity, 0.0, 1.0);
          float layer = aSeed.w;
          vLayer = layer;
          vAlphaMul = aStyle.w;

          float fallSpan = ${ (RAIN_TOP_Y - RAIN_FLOOR_Y).toFixed(2) };
          // CPU-integrated fall displacement; no uTime * speed anywhere.
          float fallProg = fract(aSeed.z + (uRainFallPhase * aStyle.z) / fallSpan);
          float y = ${ RAIN_TOP_Y.toFixed(2) } - fallProg * fallSpan;

          float slant = clamp(0.04 + 0.24 * clamp(uWindStrength, 0.0, 1.5) + 0.16 * stormK, 0.0, 0.5);
          vec2 wDir = normalize(uWindDir + vec2(0.0001, 0.0));
          vec3 fallAxis = normalize(vec3(wDir.x * slant, -1.0, wDir.y * slant));

          vec2 boxSpan = max(uRainVolume.zw, vec2(8.0));
          // CPU-integrated horizontal drift; no uTime * windStrength anywhere.
          vec2 driftXZ = wDir * (slant * (${ RAIN_TOP_Y.toFixed(2) } - y)) + uRainDriftXZ;
          vec2 normPos = fract(aSeed.xy + (driftXZ - uRainVolume.xy) / boxSpan);
          vec2 worldXZ = uRainVolume.xy + (normPos - 0.5) * boxSpan;
          vec3 centerW = vec3(worldXZ.x, y, worldXZ.y);

          vec3 toCam = normalize(cameraPosition - centerW);
          vec3 sideAxis = cross(fallAxis, toCam);
          float sLen = length(sideAxis);
          sideAxis = (sLen > 0.001) ? (sideAxis / sLen) : vec3(1.0, 0.0, 0.0);

          // Layer styling: far mist widest/softest, mid fine, near crisp glint.
          float layerWidthMul = (layer < 0.5) ? 1.35 : ((layer < 1.5) ? 1.0 : 0.86);
          float layerLenMul = (layer < 0.5) ? 1.14 : ((layer < 1.5) ? 1.0 : 1.10);
          float physW = aStyle.x * layerWidthMul * (0.80 + 0.30 * stormK) * (0.96 + 0.08 * rainK) * uZoomScale * 0.88;

          // Screen-space minimum pixel width guard (at least 1.45px wide). When the authored
          // physical width is thinner than the minimum, spread the ribbon wider and attenuate
          // alpha by physW/finalW to conserve luminous energy (zero aliased broken dashes).
          // Drizzle never collapses below 0.72 alpha compensation (keeps fine rain readable yet soft).
          float minW = max(0.0001, uMinWorldWidth);
          float finalW = max(physW, minW);
          float widthComp = pow(clamp(physW / finalW, 0.0, 1.0), mix(0.68, 0.44, stormK));
          vAlphaMul *= max(widthComp, 0.72);

          float h = aStyle.y * layerLenMul * (0.76 + 0.30 * rainK + 0.38 * stormK);
          vec3 worldPos = centerW + sideAxis * (position.x * finalW) - fallAxis * (position.y * h);
          vWorldPos = worldPos;

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uRainLevel;
        uniform float uStormIntensity;
        uniform float uNightMix;
        uniform float uSunsetK;
        uniform vec3 uSkyRefl;
        uniform vec3 uSunCol;
        uniform float uStormFlash;
        uniform sampler2D uShelterMap;
        uniform vec4 uShelterBounds;
        uniform float uHasShelterMap;
        uniform sampler2D uRainTex;
        uniform float uRainFloorY;
        uniform vec4 uLightPos[6];
        uniform vec4 uLightCol[6];
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vAlphaMul;
        varying float vLayer;

        void main() {
          if (uRainLevel < 0.01) discard;

          // Soft pre-baked streak atlas: horizontal Gaussian + rounded droplet head + airy tail.
          float shape = texture2D(uRainTex, vUv).a;
          if (shape < 0.012) discard;

          float rainK = clamp(uRainLevel, 0.0, 1.0);
          float stormK = clamp(uStormIntensity, 0.0, 1.0);

          // World shelter heightmap clipping: ZERO indoor / under-roof / under-bridge rain!
          float shelterVis = 1.0;
          if (uHasShelterMap > 0.5) {
            vec2 sUv = (vWorldPos.xz - uShelterBounds.xy) * uShelterBounds.zw;
            if (sUv.x >= 0.0 && sUv.x <= 1.0 && sUv.y >= 0.0 && sUv.y <= 1.0) {
              vec4 sh = texture2D(uShelterMap, sUv);
              if (sh.r > 0.008) {
                float roofY = mix(-2.0, 18.0, sh.r);
                shelterVis *= smoothstep(roofY - 0.04, roofY + 0.36, vWorldPos.y);
              }
              float underCan = sh.g * (1.0 - smoothstep(4.2, 6.2, vWorldPos.y));
              shelterVis *= mix(1.0, 0.45, underCan);
            }
          }
          // Adaptive ground fade (uRainFloorY) + widened high-altitude fade (no hard cut line).
          float yFade = smoothstep(uRainFloorY - 0.10, uRainFloorY + 0.38, vWorldPos.y)
                      * (1.0 - smoothstep(10.5, 14.5, vWorldPos.y));
          shelterVis *= yFade;
          if (shelterVis < 0.015) discard;

          // 24h atmospheric rain color
          vec3 dayCol = mix(vec3(0.90, 0.95, 1.00), uSkyRefl * 1.18, 0.35);
          vec3 duskCol = mix(vec3(0.78, 0.74, 0.88), uSunCol, 0.32);
          vec3 nightCol = vec3(0.58, 0.76, 0.96);
          vec3 baseCol = mix(mix(dayCol, duskCol, uSunsetK), nightCol, uNightMix);
          baseCol = mix(baseCol, mix(vec3(0.66, 0.76, 0.88), vec3(0.56, 0.70, 0.88), uNightMix), stormK * 0.50);
          baseCol += vec3(0.45, 0.52, 0.65) * uStormFlash * (0.75 + 0.45 * stormK);

          // Local lamp scattering: warm golden/amber/crimson glow from signals, lamps & signs
          vec3 localGlow = vec3(0.0);
          float localBoost = 0.0;
          for (int i = 0; i < 6; i++) {
            float lInt = uLightCol[i].w;
            if (lInt > 0.01) {
              vec3 d = vWorldPos - uLightPos[i].xyz;
              float range = max(2.2, uLightPos[i].w);
              float d2 = d.x * d.x + d.z * d.z + d.y * d.y * 0.42;
              float att = exp(-d2 / (range * range * 0.36)) * lInt;
              localGlow += uLightCol[i].rgb * att;
              localBoost += att;
            }
          }

          // Three-layer depth behaviour
          float layerFar = 1.0 - step(0.5, vLayer);
          float layerNear = step(1.5, vLayer);
          float layerMid = 1.0 - layerFar - layerNear;
          float localGain = layerFar * 0.30 + layerMid * 0.90 + layerNear * 1.35;
          vec3 finalCol = baseCol + localGlow * mix(0.35, 1.15, uNightMix) * localGain;

          float layerAlpha = layerFar * mix(0.40, 0.62, stormK)
                           + layerMid * mix(0.76, 0.95, stormK)
                           + layerNear * mix(0.90, 1.10, stormK);
          float baseAlpha = mix(0.56, 0.44, uNightMix) * vAlphaMul * layerAlpha * (0.85 + 0.15 * rainK + 0.25 * stormK);
          float finalAlpha = clamp((baseAlpha + localBoost * mix(0.14, 0.42, uNightMix) * localGain) * shape * shelterVis, 0.0, mix(0.58, 0.80, stormK));
          if (finalAlpha < 0.01) discard;

          gl_FragColor = vec4(finalCol, finalAlpha);
        }
      `,
    });

    _rainMesh = new T.Mesh(instGeom, _rainMat);
    _rainMesh.name = 'hk_weather_rain_curtain';
    _rainMesh.frustumCulled = false;
    _rainMesh.renderOrder = 22;
    _rainMesh.userData.isWeatherFx = true;
    return _rainMesh;
  }

  function _buildSplashRings(T) {
    const baseGeom = new T.PlaneGeometry(1, 1);
    baseGeom.rotateX(-Math.PI * 0.5);
    const instGeom = new T.InstancedBufferGeometry();
    instGeom.index = baseGeom.index;
    instGeom.attributes.position = baseGeom.attributes.position;
    instGeom.attributes.uv = baseGeom.attributes.uv;
    baseGeom.dispose();

    const posArr = new Float32Array(MAX_SPLASHES * 3);
    const paramArr = new Float32Array(MAX_SPLASHES * 3); // x: phase0, y: lifePeriod, z: maxRadius
    _splashSeeds = new Array(MAX_SPLASHES);

    for (let i = 0; i < MAX_SPLASHES; i++) {
      _splashSeeds[i] = {
        cycleIdx: -1,
        phase0: Math.random(),
        period: 0.22 + Math.random() * 0.16,
        // Delicate miniature droplet splash radius (4.5-8.5cm, soft ring ripple for drizzle & river surfaces)
        radius: 0.045 + Math.random() * 0.040,
      };
      posArr[i * 3] = 0;
      posArr[i * 3 + 1] = -999;
      posArr[i * 3 + 2] = 0;
      paramArr[i * 3] = _splashSeeds[i].phase0;
      paramArr[i * 3 + 1] = _splashSeeds[i].period;
      paramArr[i * 3 + 2] = _splashSeeds[i].radius;
    }

    _splashAttrPos = new T.InstancedBufferAttribute(posArr, 3);
    _splashAttrPos.setUsage(T.DynamicDrawUsage);
    _splashAttrParam = new T.InstancedBufferAttribute(paramArr, 3);

    instGeom.setAttribute('aSplashPos', _splashAttrPos);
    instGeom.setAttribute('aSplashParam', _splashAttrParam);
    instGeom.instanceCount = MAX_SPLASHES;

    const wu = window.HKWeatherUniforms || {};
    const lu = _getLightUniforms();
    const dummyLightPos = [];
    const dummyLightCol = [];
    for (let li = 0; li < 6; li++) {
      dummyLightPos.push(new T.Vector4(0, -999, 0, 1));
      dummyLightCol.push(new T.Vector4(0, 0, 0, 0));
    }

    _splashMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.DoubleSide,
      blending: T.NormalBlending,
      uniforms: {
        uTime: wu.uWindTime || { value: 0 },
        uRainLevel: wu.uRainLevel || { value: 0 },
        uStormIntensity: wu.uStormIntensity || { value: 0 },
        uNightMix: wu.uNightMix || { value: 0 },
        uSkyRefl: (typeof globalSkyRefl !== 'undefined' && globalSkyRefl) ? globalSkyRefl : { value: new T.Color(0x9ab8d4) },
        uLightPos: lu ? lu.uWaterLightPos : { value: dummyLightPos },
        uLightCol: lu ? lu.uWaterLightCol : { value: dummyLightCol },
      },
      vertexShader: `
        attribute vec3 aSplashPos;
        attribute vec3 aSplashParam;
        uniform float uTime;
        varying vec2 vUv;
        varying float vAge;
        varying vec3 vWorldPos;

        void main() {
          vUv = uv;
          float period = max(0.15, aSplashParam.y);
          float age = fract(aSplashParam.x + uTime / period);
          vAge = age;
          float r = aSplashParam.z * (0.28 + 0.72 * sqrt(age));
          vec3 wp = aSplashPos + vec3(position.x * r * 2.0, 0.0, position.z * r * 2.0);
          vWorldPos = wp;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uRainLevel;
        uniform float uStormIntensity;
        uniform float uNightMix;
        uniform vec3 uSkyRefl;
        uniform vec4 uLightPos[6];
        uniform vec4 uLightCol[6];
        varying vec2 vUv;
        varying float vAge;
        varying vec3 vWorldPos;

        void main() {
          if (uRainLevel < 0.01 || vWorldPos.y < -10.0) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float dist = length(p);
          if (dist > 1.0) discard;

          // Delicate miniature raindrop splash crown + gossamer fading ripple (NO bold white O stickers!)
          float ringR = mix(0.18, 0.88, vAge);
          float ringW = mix(0.11, 0.055, vAge);
          float ring = smoothstep(ringW, 0.0, abs(dist - ringR)) * (1.0 - vAge * 0.72);
          float pop = (1.0 - smoothstep(0.0, 0.36, vAge)) * exp(-dist * dist * 16.0);
          float env = smoothstep(0.0, 0.06, vAge) * pow(1.0 - vAge, 1.55);
          float shape = (ring * 0.38 + pop * 0.92) * env;
          if (shape < 0.015) discard;

          float stormK = clamp(uStormIntensity, 0.0, 1.0);
          vec3 baseCol = mix(mix(vec3(0.76, 0.86, 0.94), uSkyRefl * 1.05, 0.45), vec3(0.34, 0.50, 0.72), uNightMix);
          vec3 localGlow = vec3(0.0);
          float localBoost = 0.0;
          for (int i = 0; i < 6; i++) {
            float lInt = uLightCol[i].w;
            if (lInt > 0.01) {
              vec3 d = vWorldPos - uLightPos[i].xyz;
              float range = max(2.2, uLightPos[i].w);
              float att = exp(-dot(d, d) / (range * range * 0.42)) * lInt;
              localGlow += uLightCol[i].rgb * att;
              localBoost += att;
            }
          }
          vec3 col = baseCol + localGlow * mix(0.30, 1.15, uNightMix);
          float alpha = clamp((mix(0.30, 0.24, uNightMix) + localBoost * 0.22) * shape
                            * (0.45 + 0.55 * uRainLevel) * mix(0.85, 1.25, stormK), 0.0, 0.48);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    _splashMesh = new T.Mesh(instGeom, _splashMat);
    _splashMesh.name = 'hk_weather_rain_splashes';
    _splashMesh.frustumCulled = false;
    _splashMesh.renderOrder = 21;
    _splashMesh.userData.isWeatherFx = true;
    return _splashMesh;
  }

  function _placeSplash(i, vol) {
    const sm = window.HKShelterMap;
    const arr = _splashAttrPos.array;
    let placed = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const rx = vol.cx + (Math.random() - 0.5) * vol.sx * 0.92;
      const rz = vol.cz + (Math.random() - 0.5) * vol.sz * 0.92;
      if (sm && sm.isReady()) {
        const sy = sm.sampleSurfaceY(rx, rz);
        if (sy > -3.5 && sy < 16.0) {
          // Slight random skip under dense tree canopy
          const can = sm.sampleCanopy(rx, rz);
          if (can > 0.55 && Math.random() < 0.55) continue;
          arr[i * 3] = rx;
          arr[i * 3 + 1] = sy + 0.032;
          arr[i * 3 + 2] = rz;
          placed = true;
          break;
        }
      } else {
        arr[i * 3] = rx;
        arr[i * 3 + 1] = 0.04;
        arr[i * 3 + 2] = rz;
        placed = true;
        break;
      }
    }
    if (!placed) {
      arr[i * 3 + 1] = -999;
    }
  }

  function init(parentGroup) {
    if (_initialized) return true;
    const T = (typeof THREE !== 'undefined') ? THREE : (window.THREE || null);
    const host = parentGroup || (typeof effects !== 'undefined' && effects) || (typeof scene !== 'undefined' && scene);
    if (!T || !host) return false;

    _root = new T.Group();
    _root.name = 'hk_weather_fx_root';
    _root.visible = false;
    _root.userData.isWeatherFx = true;

    _buildRainCurtain(T);
    _buildSplashRings(T);
    _root.add(_rainMesh, _splashMesh);
    host.add(_root);

    _initialized = true;
    _active = true;
    return true;
  }

  function tick(dt, time, state) {
    if (!_initialized) {
      if (!init()) return;
    }
    const cdt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
    const rainLvl = Math.max(0, Math.min(1, state && state.rainLevel != null ? Number(state.rainLevel) : 0));
    if (rainLvl < 0.015) {
      if (_root) _root.visible = false;
      return;
    }
    const stormLvl = Math.max(0, Math.min(1, state && state.stormIntensity != null ? Number(state.stormIntensity) : 0));
    _root.visible = true;

    const vol = _computeActiveVolume();
    const tier = _getQualityTier();
    const streakCap = tier === 'low' ? 420 : (tier === 'high' ? MAX_STREAKS : 840);
    const splashCap = tier === 'low' ? 60 : (tier === 'high' ? MAX_SPLASHES : 150);

    // Particle count mapping:
    //   drizzle (rain 0.45, storm 0) -> ~52% of cap (~437 of 840 on medium)
    //   thunderstorm (rain 1.0, storm 1) -> 100% of cap
    const drizzleFrac = Math.max(0.0, Math.min(1.0, (rainLvl / 0.45) * 0.52));
    const activeFrac = Math.max(0.0, Math.min(1.0, drizzleFrac + (1.0 - drizzleFrac) * stormLvl));
    const activeStreaks = Math.max(16, Math.min(streakCap, Math.round(streakCap * activeFrac)));

    // Splash activity: drizzle 65% (>=75 visible on medium), thunderstorm 100%.
    const splashDrizzle = Math.max(0.0, Math.min(1.0, (rainLvl / 0.45) * 0.65));
    const splashFrac = Math.max(0.0, Math.min(1.0, splashDrizzle + (1.0 - splashDrizzle) * stormLvl));
    const activeSplashes = Math.max(8, Math.min(splashCap, Math.round(splashCap * splashFrac)));

    _rainMesh.geometry.instanceCount = activeStreaks;
    if (_splashMesh) _splashMesh.geometry.instanceCount = activeSplashes;

    // CPU integration of fall phase & wind drift (frame-rate independent, no fast-forward jumps).
    const windStrength = Math.max(0, Math.min(1.5, state && state.windStrength != null ? Number(state.windStrength) : 0.15));
    let wdx = state && state.windDirX != null ? Number(state.windDirX) : NaN;
    let wdz = state && state.windDirZ != null ? Number(state.windDirZ) : NaN;
    if (!Number.isFinite(wdx) || !Number.isFinite(wdz)) {
      const ws = (typeof WorldState !== 'undefined' && WorldState) || window.WorldState || null;
      if (ws && ws.windDir) { wdx = Number(ws.windDir.x); wdz = Number(ws.windDir.y); }
      else { wdx = 0.92; wdz = 0.39; }
    }
    const wl = Math.hypot(wdx, wdz) || 1;
    wdx /= wl; wdz /= wl;
    const fallSpeedBase = 7.35 + stormLvl * 4.9; // drizzle ~7.35 m/s, storm ~12.25 m/s (per-particle rel. speed 0.94-1.15)
    _rainFallPhase += fallSpeedBase * cdt;
    const driftSpeed = 0.45 + windStrength * 0.8;
    _rainDriftX += wdx * driftSpeed * cdt;
    _rainDriftZ += wdz * driftSpeed * cdt;

    const floorY = _resolveRainFloorY(vol);
    const cam = _getActiveCamera();
    const minWorldW = _computeMinWorldWidth(cam);

    if (_rainMat && _rainMat.uniforms) {
      _rainMat.uniforms.uRainVolume.value.set(vol.cx, vol.cz, vol.sx, vol.sz);
      _rainMat.uniforms.uStormFlash.value = (state && state.stormFlash) ? Number(state.stormFlash) : 0;
      _rainMat.uniforms.uZoomScale.value = _getActiveCameraZoom();
      _rainMat.uniforms.uMinWorldWidth.value = minWorldW;
      _rainMat.uniforms.uRainFallPhase.value = _rainFallPhase;
      _rainMat.uniforms.uRainDriftXZ.value.set(_rainDriftX, _rainDriftZ);
      _rainMat.uniforms.uRainFloorY.value = floorY;
      const lu = _getLightUniforms();
      if (lu) {
        _rainMat.uniforms.uLightPos = lu.uWaterLightPos;
        _rainMat.uniforms.uLightCol = lu.uWaterLightCol;
      }
    }
    if (_splashMat && _splashMat.uniforms) {
      const lu = _getLightUniforms();
      if (lu) {
        _splashMat.uniforms.uLightPos = lu.uWaterLightPos;
        _splashMat.uniforms.uLightCol = lu.uWaterLightCol;
      }
    }
    if (_splashMesh && _splashSeeds) {
      _splashTickAccum += cdt;
      if (_splashTickAccum >= 0.032) {
        _splashTickAccum = 0;
        let dirtyPos = false;
        for (let i = 0; i < activeSplashes; i++) {
          const s = _splashSeeds[i];
          const cyc = Math.floor(s.phase0 + (time || 0) / s.period);
          if (cyc !== s.cycleIdx) {
            s.cycleIdx = cyc;
            _placeSplash(i, vol);
            dirtyPos = true;
          }
        }
        if (dirtyPos && _splashAttrPos) _splashAttrPos.needsUpdate = true;
      }
    }
  }

  window.HKWeatherFX = {
    init,
    tick,
    isActive() { return _active; },
    getStats() {
      return {
        initialized: _initialized,
        active: _active,
        visible: !!(_root && _root.visible),
        streaks: _rainMesh ? _rainMesh.geometry.instanceCount : 0,
        splashes: _splashMesh ? _splashMesh.geometry.instanceCount : 0,
        rainFallPhase: _rainFallPhase,
        rainDriftXZ: { x: _rainDriftX, z: _rainDriftZ },
        rainFloorY: _rainFloorY,
      };
    },
  };
})();
