/**
 * core/engine/weather_fx.js — Atmospheric Lit Rain Curtain & Splash System
 * =============================================================================
 * Phase 4 Pillar 4: Replaces flat 1px unlit LineBasicMaterial rain sticks with:
 *   1) 1-Draw-Call Multi-Layer Velocity-Aligned Slanted Rain Curtain
 *      (InstancedMesh, 3 depth/speed layers, soft tapered teardrop ribbons,
 *       world-space wrapped around active zone/camera target, dynamically lit
 *       by 24h sky + local lamps from HKWaterSystem uWaterLightPos/Col[4],
 *       and cleanly clipped at HKShelterMap roof heights — ZERO indoor rain!)
 *   2) 1-Draw-Call Ground, Roof & Water Raindrop Splash Rings
 *      (InstancedMesh, animated expanding rings snapped to exposed surfaceY
 *       via HKShelterMap.sampleSurfaceY, catching local lamp warmth at night)
 */
(function () {
  if (typeof window === 'undefined' || window.HKWeatherFX) return;

  const MAX_STREAKS = 960;
  const MAX_SPLASHES = 210;
  const RAIN_TOP_Y = 14.2;
  const RAIN_FLOOR_Y = -0.35;

  let _initialized = false;
  let _active = false;
  let _root = null;
  let _rainMesh = null;
  let _rainMat = null;
  let _splashMesh = null;
  let _splashMat = null;
  let _splashSeeds = null;
  let _splashAttrPos = null;
  let _splashAttrParam = null;
  let _rainVolume = { cx: 0, cz: 0, sx: 26, sz: 26 };
  let _splashTickAccum = 0;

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

  function _getActiveCameraZoom() {
    let cam = null;
    try {
      if (window.__hkBinocularActive && window.__hkBinoCamera) cam = window.__hkBinoCamera;
    } catch (_e) {}
    if (!cam) {
      try { if (typeof camera !== 'undefined' && camera) cam = camera; } catch (_e) {}
    }
    if (!cam && window.HKOverviewCamera && window.HKOverviewCamera.camera) cam = window.HKOverviewCamera.camera;
    if (!cam && window.__hkStudio && window.__hkStudio.camera) cam = window.__hkStudio.camera;
    const z = cam && Number.isFinite(Number(cam.zoom)) ? Number(cam.zoom) : 1.0;
    return Math.max(0.38, Math.min(1.0, 1.0 / Math.sqrt(Math.max(0.7, z))));
  }

  function _computeActiveVolume() {
    let cx = 0, cz = 0, sx = 24, sz = 24;
    const sm = window.HKShelterMap;
    if (sm && sm.isReady()) {
      const b = sm.getBounds();
      const bSpanX = Math.max(8, b.spanX);
      const bSpanZ = Math.max(8, b.spanZ);
      // Single-zone view (<= 34m): cover entire zone cleanly.
      // Full 8-zone world (> 34m): focus a 34m rain box around OrbitControls target.
      if (bSpanX <= 36 && bSpanZ <= 36) {
        cx = (b.minX + b.maxX) * 0.5;
        cz = (b.minZ + b.maxZ) * 0.5;
        sx = bSpanX;
        sz = bSpanZ;
      } else {
        const tgt = (typeof controls !== 'undefined' && controls && controls.target) ? controls.target : null;
        cx = tgt ? tgt.x : (b.minX + b.maxX) * 0.5;
        cz = tgt ? tgt.z : (b.minZ + b.maxZ) * 0.5;
        sx = 34.0;
        sz = 34.0;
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
      const layer = rLayer < 0.45 ? 0 : (rLayer < 0.85 ? 1 : 2);
      aSeed[o + 3] = layer;

      if (layer === 0) {
        // Fine atmospheric background drizzle
        aStyle[o] = 0.016 + rand() * 0.006;     // width (m)
        aStyle[o + 1] = 0.62 + rand() * 0.28;   // length (m)
        aStyle[o + 2] = 9.2 + rand() * 2.2;     // fall speed (m/s)
        aStyle[o + 3] = 0.52 + rand() * 0.22;   // alpha mul
      } else if (layer === 1) {
        // Mid-layer rain streaks
        aStyle[o] = 0.023 + rand() * 0.008;
        aStyle[o + 1] = 0.98 + rand() * 0.38;
        aStyle[o + 2] = 13.0 + rand() * 2.6;
        aStyle[o + 3] = 0.74 + rand() * 0.24;
      } else {
        // Crisp hero foreground streaks that catch warm lamp glints
        aStyle[o] = 0.031 + rand() * 0.010;
        aStyle[o + 1] = 1.38 + rand() * 0.46;
        aStyle[o + 2] = 16.0 + rand() * 2.8;
        aStyle[o + 3] = 0.90 + rand() * 0.18;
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
        uTime: wu.uWindTime || { value: 0 },
        uRainLevel: wu.uRainLevel || { value: 0 },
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
      },
      vertexShader: `
        attribute vec4 aSeed;
        attribute vec4 aStyle;
        uniform float uTime;
        uniform float uRainLevel;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform vec4 uRainVolume;
        uniform float uZoomScale;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vAlphaMul;
        varying float vLayer;

        void main() {
          vUv = uv;
          vAlphaMul = aStyle.w;
          vLayer = aSeed.w;

          float fallSpan = ${ (RAIN_TOP_Y - RAIN_FLOOR_Y).toFixed(2) };
          float speed = aStyle.z * (0.85 + 0.35 * uRainLevel);
          float slant = 0.14 + clamp(uWindStrength, 0.0, 1.5) * 0.22;
          vec2 wDir = normalize(uWindDir + vec2(0.0001, 0.0));
          vec3 fallAxis = normalize(vec3(wDir.x * slant, -1.0, wDir.y * slant));

          // Cyclic height in [RAIN_FLOOR_Y .. RAIN_TOP_Y]
          float fallProg = fract(aSeed.z + (uTime * speed) / fallSpan);
          float y = ${ RAIN_TOP_Y.toFixed(2) } - fallProg * fallSpan;

          // World-anchored XZ wrapping around active volume center (zero camera-pan drag!)
          vec2 boxSpan = max(uRainVolume.zw, vec2(8.0));
          vec2 driftXZ = wDir * (slant * (${ RAIN_TOP_Y.toFixed(2) } - y) + uTime * (0.45 + uWindStrength * 0.8));
          vec2 normPos = fract(aSeed.xy + (driftXZ - uRainVolume.xy) / boxSpan);
          vec2 worldXZ = uRainVolume.xy + (normPos - 0.5) * boxSpan;
          vec3 centerW = vec3(worldXZ.x, y, worldXZ.y);

          // Velocity-aligned cylindrical billboard: always faces camera around fallAxis
          vec3 toCam = normalize(cameraPosition - centerW);
          vec3 sideAxis = cross(fallAxis, toCam);
          float sLen = length(sideAxis);
          sideAxis = (sLen > 0.001) ? (sideAxis / sLen) : vec3(1.0, 0.0, 0.0);

          float w = aStyle.x * (0.88 + 0.25 * uRainLevel) * uZoomScale * 0.72;
          float h = aStyle.y * (0.78 + 0.36 * uRainLevel);

          // PlaneGeometry position.x in [-0.5..0.5], position.y in [-0.5..0.5]
          // -fallAxis points upward toward streak tail, +fallAxis points downward to droplet head
          vec3 worldPos = centerW + sideAxis * (position.x * w) - fallAxis * (position.y * h);
          vWorldPos = worldPos;

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uRainLevel;
        uniform float uNightMix;
        uniform float uSunsetK;
        uniform vec3 uSkyRefl;
        uniform vec3 uSunCol;
        uniform float uStormFlash;
        uniform sampler2D uShelterMap;
        uniform vec4 uShelterBounds;
        uniform float uHasShelterMap;
        uniform vec4 uLightPos[6];
        uniform vec4 uLightCol[6];
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vAlphaMul;
        varying float vLayer;

        void main() {
          if (uRainLevel < 0.01) discard;

          // Soft tapered teardrop profile: crisp glowing droplet head near vUv.y=0.14, airy fading tail upward
          float xDist = abs(vUv.x - 0.5) * 2.0;
          float across = exp(-xDist * xDist * 5.6);
          float headFade = smoothstep(0.0, 0.16, vUv.y);
          float tailFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.35);
          float shape = across * headFade * (0.32 + 0.95 * tailFade);
          if (shape < 0.02) discard;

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
              // Partial rain thinning directly underneath dense tree canopies
              float underCan = sh.g * (1.0 - smoothstep(4.2, 6.2, vWorldPos.y));
              shelterVis *= mix(1.0, 0.45, underCan);
            }
          }
          // Soft fade near ground floor & top ceiling
          float yFade = smoothstep(-0.25, 0.15, vWorldPos.y) * (1.0 - smoothstep(12.2, 14.0, vWorldPos.y));
          shelterVis *= yFade;
          if (shelterVis < 0.015) discard;

          // 24h atmospheric rain color (silvery blue-grey by day, rose-lilac dusk, moonlit sapphire-silver at night)
          vec3 dayCol = mix(vec3(0.78, 0.88, 0.96), uSkyRefl * 1.10, 0.45);
          vec3 duskCol = mix(vec3(0.78, 0.74, 0.88), uSunCol, 0.32);
          vec3 nightCol = vec3(0.58, 0.76, 0.96);
          vec3 baseCol = mix(mix(dayCol, duskCol, uSunsetK), nightCol, uNightMix);
          baseCol += vec3(0.45, 0.52, 0.65) * uStormFlash;

          // Local lamp scattering: rain streaks catch warm golden/amber/crimson glow passing near signals, lamps & shop signs!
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

          vec3 finalCol = baseCol + localGlow * mix(0.35, 1.15, uNightMix);
          float baseAlpha = mix(0.36, 0.33, uNightMix) * vAlphaMul * (0.48 + 0.52 * uRainLevel);
          float finalAlpha = clamp((baseAlpha + localBoost * mix(0.10, 0.36, uNightMix)) * shape * shelterVis, 0.0, 0.58);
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
        // Delicate miniature droplet splash radius (~2.6-4.6cm, NOT giant 12cm white O stickers!)
        radius: 0.026 + Math.random() * 0.020,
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

          // Delicate miniature raindrop splash crown + gossamer fading ripple (NO bold opaque white O stickers!)
          float ringR = mix(0.18, 0.88, vAge);
          float ringW = mix(0.11, 0.055, vAge);
          float ring = smoothstep(ringW, 0.0, abs(dist - ringR)) * (1.0 - vAge * 0.72);
          float pop = (1.0 - smoothstep(0.0, 0.36, vAge)) * exp(-dist * dist * 16.0);
          float env = smoothstep(0.0, 0.06, vAge) * pow(1.0 - vAge, 1.55);
          float shape = (ring * 0.38 + pop * 0.92) * env;
          if (shape < 0.015) discard;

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
          float alpha = clamp((mix(0.30, 0.24, uNightMix) + localBoost * 0.22) * shape * (0.45 + 0.55 * uRainLevel), 0.0, 0.44);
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
        if (sy > -0.15 && sy < 16.0) {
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
    const rainLvl = state && state.rainLevel != null ? Number(state.rainLevel) : 0;
    if (rainLvl < 0.015) {
      if (_root) _root.visible = false;
      return;
    }
    _root.visible = true;

    const vol = _computeActiveVolume();
    const tier = _getQualityTier();
    const streakCap = tier === 'low' ? 380 : (tier === 'high' ? MAX_STREAKS : 720);
    const splashCap = tier === 'low' ? 60 : (tier === 'high' ? MAX_SPLASHES : 150);
    const activeStreaks = Math.max(80, Math.min(streakCap, Math.round(streakCap * (0.38 + 0.62 * rainLvl))));
    const activeSplashes = Math.max(24, Math.min(splashCap, Math.round(splashCap * (0.35 + 0.65 * rainLvl))));
    _rainMesh.geometry.instanceCount = activeStreaks;
    if (_splashMesh) _splashMesh.geometry.instanceCount = activeSplashes;

    if (_rainMat && _rainMat.uniforms) {
      _rainMat.uniforms.uRainVolume.value.set(vol.cx, vol.cz, vol.sx, vol.sz);
      _rainMat.uniforms.uStormFlash.value = (state && state.stormFlash) ? Number(state.stormFlash) : 0;
      _rainMat.uniforms.uZoomScale.value = _getActiveCameraZoom();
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
      _splashTickAccum += Math.max(0.001, dt || 0.016);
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
      };
    },
  };
})();
