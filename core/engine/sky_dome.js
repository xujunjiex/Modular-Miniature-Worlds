/**
 * core/engine/sky_dome.js — True 3D World-Space Procedural Anime Sky Dome
 * =============================================================================
 * Replaces the flat 2D screen-space #hkNightSkyBackdrop canvas wallpaper with a
 * real 1-draw-call 3D world-space sky shader that rotates, pitches, and zooms
 * authentically in 3D space with the camera (works for both Orthographic and
 * Perspective cameras via exact viewMatrix world-basis ray reconstruction):
 *   - 24h atmospheric scattering dome (day cerulean / dusk rose-gold toward
 *     real uSunDir / moonlit midnight sapphire / brooding rain-storm slate)
 *   - Real 3D Moon disc + lunar corona & 3D Sun aureole in celestial space
 *   - True 3D perspective-foreshortened multi-layer drifting cloud strata +
 *     subtle lower mist abyss beneath the floating miniature diorama
 *   - True 3D spherical starfield & tilted Milky Way band (zero UV seams,
 *     occluded naturally by drifting 3D clouds and rain overcast)
 *   - Distant misty 3D azimuth ridge/horizon silhouette for instant spatial depth
 */
(function () {
  if (typeof window === 'undefined' || window.HKSkyDome) return;

  let _initialized = false;
  let _active = false;
  let _mesh = null;
  let _mat = null;

  function init(targetScene) {
    if (_initialized) return true;
    const T = (typeof THREE !== 'undefined') ? THREE : (window.THREE || null);
    const scn = targetScene || (typeof scene !== 'undefined' && scene) || null;
    if (!T || !scn) return false;
    if (window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio') {
      return false;
    }

    const wu = window.HKWeatherUniforms || {};
    const geom = new T.PlaneGeometry(2, 2);

    _mat = new T.ShaderMaterial({
      depthTest: true,
      depthWrite: false,
      transparent: false,
      fog: false,
      side: T.FrontSide,
      uniforms: {
        uTime: wu.uWindTime || { value: 0 },
        uNightK: wu.uNightMix || { value: 0 },
        uSunsetK: wu.uSunsetK || { value: 0 },
        uRainLevel: wu.uRainLevel || { value: 0 },
        uSnowLevel: { value: 0 },
        uStormFlash: { value: 0 },
        uWindDir: wu.uWindDir || { value: new T.Vector2(0.92, 0.39) },
        uWindStrength: wu.uWindStrength || { value: 0.2 },
        uSunDir: (typeof globalSunDir !== 'undefined' && globalSunDir) ? globalSunDir : { value: new T.Vector3(0.42, 0.82, 0.38) },
        uSunCol: (typeof globalSunCol !== 'undefined' && globalSunCol) ? globalSunCol : { value: new T.Color(0xffe8b6) },
        uSkyRefl: (typeof globalSkyRefl !== 'undefined' && globalSkyRefl) ? globalSkyRefl : { value: new T.Color(0xcde2ec) },
        uAspect: { value: 1.6 },
        uZoomFov: { value: 1.0 },
        uLowQuality: wu.uLowQuality || { value: 0 },
      },
      vertexShader: `
        varying vec2 vNdc;
        void main() {
          vNdc = position.xy;
          // Render strictly at far plane behind all 3D scene geometry
          gl_Position = vec4(position.xy, 0.99998, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNightK;
        uniform float uSunsetK;
        uniform float uRainLevel;
        uniform float uSnowLevel;
        uniform float uStormFlash;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        uniform vec3 uSkyRefl;
        uniform float uAspect;
        uniform float uZoomFov;
        uniform float uLowQuality;
        varying vec2 vNdc;

        float sdHash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.53);
          return fract(p.x * p.y);
        }

        vec3 sdHash33(vec3 p) {
          p = fract(p * vec3(0.1031, 0.1030, 0.0973));
          p += dot(p, p.yxz + 33.33);
          return fract((p.xxy + p.yxx) * p.zyx);
        }

        float sdNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(sdHash21(i), sdHash21(i + vec2(1.0, 0.0)), u.x),
            mix(sdHash21(i + vec2(0.0, 1.0)), sdHash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float sdFbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          v += a * sdNoise2(p); p = rot * p * 2.04 + vec2(3.1, 1.7); a *= 0.50;
          v += a * sdNoise2(p); p = rot * p * 2.02 + vec2(5.4, 2.9); a *= 0.50;
          if (uLowQuality < 0.5) {
            v += a * sdNoise2(p); p = rot * p * 2.03 + vec2(1.9, 6.2); a *= 0.50;
            v += a * sdNoise2(p);
          }
          return v;
        }

        // True 3D spherical Voronoi star layer anchored permanently in world celestial coordinates
        vec3 sdStarLayer(vec3 dir, float scale, float density, float time, float twinkleAmp) {
          vec3 p = dir * scale;
          vec3 cell = floor(p);
          vec3 f = fract(p) - 0.5;
          vec3 h = sdHash33(cell);
          if (h.x < density) return vec3(0.0);
          vec3 starOff = (h - 0.5) * 0.54;
          vec3 diff = f - starOff;
          float d2 = dot(diff, diff);
          float size = mix(0.032, 0.072, pow(h.y, 1.8));
          float core = exp(-d2 / (size * size));
          // Delicate 4-point cross diffraction sparkle on bright hero stars in 3D tangent plane
          float crossGlow = 0.0;
          if (h.x > density + (1.0 - density) * 0.65) {
            float ax = exp(-abs(diff.x) * 26.0) * exp(-abs(diff.y) * 5.5) * exp(-abs(diff.z) * 5.5);
            float ay = exp(-abs(diff.y) * 26.0) * exp(-abs(diff.x) * 5.5) * exp(-abs(diff.z) * 5.5);
            crossGlow = (ax + ay) * 0.55;
          }
          float tw = 0.55 + 0.45 * sin(time * (1.3 + h.z * 2.9) + h.x * 62.83);
          float bright = smoothstep(density, 1.0, h.x);
          vec3 tint = mix(vec3(0.76, 0.90, 1.0), vec3(1.0, 0.93, 0.78), smoothstep(0.60, 0.94, h.z));
          return tint * (core + crossGlow) * bright * mix(1.0, tw, twinkleAmp);
        }

        void main() {
          // 1) Reconstruct true 3D world-space camera ray from Three.js viewMatrix
          //    Orbiting, tilting, or zooming rotates & tilts the entire 3D sky, horizon, moon, stars & clouds!
          vec3 camRight   = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp      = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 camForward = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);

          float fovScale = 0.46 * uZoomFov;
          vec3 rayDir = normalize(
            camForward
            + camRight * (vNdc.x * uAspect * fovScale)
            + camUp * (vNdc.y * fovScale)
          );

          // Gentle diorama altitude horizon offset so isometric ~25 deg downward cameras see
          // both the starry upper vault + 3D perspective cloud strata AND the misty cloud-sea below!
          float elev = clamp(rayDir.y + 0.28, -1.0, 1.0);
          float upK = clamp(elev, 0.0, 1.0);
          float downK = clamp(-elev, 0.0, 1.0);
          float az = atan(rayDir.z, rayDir.x);

          // 2) 24h Sky Palette (Day / Dusk / Night + Overcast Rain/Snow modulation)
          float rainK = clamp(uRainLevel, 0.0, 1.0);
          float overcastK = clamp(rainK * 0.92 + uSnowLevel * 0.55, 0.0, 1.0);

          // Clear Day (Makoto Shinkai cerulean zenith -> crisp luminous azure horizon)
          vec3 dayZenith  = vec3(0.24, 0.52, 0.86);
          vec3 dayMid     = vec3(0.46, 0.72, 0.94);
          vec3 dayHoriz   = vec3(0.84, 0.93, 0.98);
          vec3 dayAbyss   = vec3(0.62, 0.78, 0.89);

          // Dusk / Golden Hour (cobalt-violet zenith -> rose-apricot sunset horizon)
          vec3 duskZenith = vec3(0.14, 0.19, 0.42);
          vec3 duskMid    = vec3(0.46, 0.34, 0.54);
          vec3 duskHoriz  = vec3(0.95, 0.60, 0.44);
          vec3 duskAbyss  = vec3(0.24, 0.22, 0.38);

          // Clear Night (velvety midnight sapphire zenith -> luminous indigo-periwinkle horizon)
          vec3 nightZenith = vec3(0.035, 0.065, 0.165);
          vec3 nightMid    = vec3(0.075, 0.135, 0.295);
          vec3 nightHoriz  = vec3(0.165, 0.255, 0.445);
          vec3 nightAbyss  = vec3(0.045, 0.080, 0.175);

          vec3 zenithCol = mix(mix(dayZenith, duskZenith, uSunsetK), nightZenith, uNightK);
          vec3 midCol    = mix(mix(dayMid, duskMid, uSunsetK), nightMid, uNightK);
          vec3 horizCol  = mix(mix(dayHoriz, duskHoriz, uSunsetK), nightHoriz, uNightK);
          vec3 abyssCol  = mix(mix(dayAbyss, duskAbyss, uSunsetK), nightAbyss, uNightK);

          // Overcast rain/storm shifts sky toward moody slate-indigo with lower horizon contrast
          vec3 rainZenith = mix(vec3(0.22, 0.29, 0.38), vec3(0.035, 0.055, 0.115), uNightK);
          vec3 rainMid    = mix(vec3(0.32, 0.40, 0.49), vec3(0.065, 0.105, 0.195), uNightK);
          vec3 rainHoriz  = mix(vec3(0.46, 0.54, 0.62), vec3(0.115, 0.175, 0.295), uNightK);
          vec3 rainAbyss  = mix(vec3(0.26, 0.34, 0.42), vec3(0.035, 0.060, 0.125), uNightK);

          zenithCol = mix(zenithCol, rainZenith, overcastK);
          midCol    = mix(midCol, rainMid, overcastK);
          horizCol  = mix(horizCol, rainHoriz, overcastK);
          abyssCol  = mix(abyssCol, rainAbyss, overcastK);

          // Smooth vertical dome gradient
          vec3 skyCol = mix(horizCol, midCol, smoothstep(0.0, 0.34, upK));
          skyCol = mix(skyCol, zenithCol, smoothstep(0.26, 0.82, upK));
          // Below horizon: dreamy atmospheric abyss blending gently into scene fog tone
          skyCol = mix(skyCol, mix(abyssCol, uSkyRefl * 0.72, 0.25), smoothstep(0.0, 0.38, downK));

          // 3) Real 3D Sun Aureole (Day/Dusk) & Real 3D Moon + Lunar Corona (Night)
          vec3 sunD = normalize(uSunDir);
          float sunDot = max(dot(rayDir, sunD), 0.0);
          float dayVis = (1.0 - uNightK) * (1.0 - overcastK * 0.85);
          // Warm directional sunset/sunlight glow anchored in real 3D azimuth
          float sunGlow = pow(sunDot, 5.0) * (0.24 + 0.55 * uSunsetK) + pow(sunDot, 42.0) * 0.38;
          skyCol += mix(uSunCol, vec3(1.0, 0.76, 0.48), uSunsetK) * sunGlow * dayVis * smoothstep(-0.18, 0.12, elev);

          // Real 3D Celestial Moon (anchored in sky dome so orbiting brings it smoothly across the sky!)
          vec3 moonDir = normalize(vec3(-0.34, 0.02, -0.94));
          float moonDot = dot(rayDir, moonDir);
          float moonVis = smoothstep(0.22, 0.78, uNightK) * (1.0 - overcastK * 0.86);
          if (moonVis > 0.01) {
            float lunarHalo = pow(max(moonDot, 0.0), 8.0) * 0.26 + pow(max(moonDot, 0.0), 52.0) * 0.48;
            float moonDisc = smoothstep(0.9984, 0.9992, moonDot);
            float maria = 0.86 + 0.14 * sdNoise2(rayDir.xy * 45.0 + 2.3);
            skyCol += vec3(0.44, 0.66, 0.96) * lunarHalo * moonVis;
            skyCol = mix(skyCol, vec3(0.97, 0.98, 1.0) * maria, moonDisc * moonVis * 0.94);
          }

          // 4) True 3D Celestial Starfield & Tilted Milky Way (ZERO screen-sticking!)
          float nightStarVis = smoothstep(0.28, 0.82, uNightK) * (1.0 - overcastK * 0.96) * smoothstep(-0.08, 0.14, elev);
          if (nightStarVis > 0.01) {
            // Tilted 3D Milky Way galactic band
            vec3 mwAxis = normalize(vec3(0.36, 0.84, -0.41));
            float mwBand = exp(-pow(dot(rayDir, mwAxis) * 3.8, 2.0));
            float mwCloud = sdFbm(vec2(az * 2.2, elev * 4.0) + vec2(1.7, 3.1));
            skyCol += vec3(0.22, 0.34, 0.62) * mwBand * (0.30 + 0.70 * mwCloud) * nightStarVis * 0.42;

            vec3 stars = sdStarLayer(rayDir, 38.0, 0.74, uTime, 0.78) * 1.45;
            if (uLowQuality < 0.5) {
              stars += sdStarLayer(rayDir, 76.0, 0.70, uTime * 0.8 + 1.9, 0.58) * 0.85;
            }
            skyCol += stars * nightStarVis;
          }

          // 5) True 3D Perspective-Foreshortened Cloud Dome (recedes into horizon!)
          float cloudHorizonFade = smoothstep(0.01, 0.24, upK);
          float cloudAlpha = 0.0;
          if (cloudHorizonFade > 0.01) {
            vec2 domeUv = rayDir.xz / (upK + 0.22);
            vec2 windShift = normalize(uWindDir + vec2(0.0001, 0.0)) * (uTime * (0.018 + uWindStrength * 0.032));
            float c1 = sdFbm(domeUv * 0.68 - windShift);
            float c2 = sdFbm(domeUv * 1.42 - windShift * 1.65 + vec2(4.3, 2.1));
            float rawCloud = c1 * 0.68 + c2 * 0.32;
            float threshLow  = mix(0.50, 0.24, overcastK);
            float threshHigh = mix(0.76, 0.64, overcastK);
            cloudAlpha = smoothstep(threshLow, threshHigh, rawCloud) * cloudHorizonFade * mix(0.58, 0.90, overcastK);

            // Cloud shading: bright top/sun-rim vs cool indigo shadow belly
            float cloudLit = smoothstep(0.34, 0.72, c2);
            vec3 cDayLit   = vec3(0.97, 0.98, 1.00);
            vec3 cDayShad  = vec3(0.62, 0.74, 0.88);
            vec3 cDuskLit  = vec3(1.00, 0.72, 0.56);
            vec3 cDuskShad = vec3(0.32, 0.27, 0.44);
            vec3 cNightLit = vec3(0.28, 0.42, 0.66);
            vec3 cNightShad= vec3(0.07, 0.11, 0.22);
            vec3 cRainLit  = mix(vec3(0.46, 0.54, 0.62), vec3(0.14, 0.21, 0.34), uNightK);
            vec3 cRainShad = mix(vec3(0.24, 0.30, 0.38), vec3(0.04, 0.07, 0.14), uNightK);

            vec3 cLit  = mix(mix(mix(cDayLit, cDuskLit, uSunsetK), cNightLit, uNightK), cRainLit, overcastK);
            vec3 cShad = mix(mix(mix(cDayShad, cDuskShad, uSunsetK), cNightShad, uNightK), cRainShad, overcastK);
            vec3 cloudCol = mix(cShad, cLit, cloudLit);
            // Lunar / solar rim glow on cloud edges
            cloudCol += vec3(0.42, 0.62, 0.95) * pow(max(moonDot, 0.0), 8.0) * moonVis * 0.45;
            cloudCol += vec3(1.0, 0.72, 0.45) * pow(sunDot, 6.0) * dayVis * (0.20 + 0.55 * uSunsetK);
            // Lightning flash sheet illumination inside storm clouds
            cloudCol += vec3(0.65, 0.76, 0.96) * uStormFlash * (0.45 + 0.55 * c2);

            // Fade clouds smoothly into distant horizon haze so there is ZERO hard edge
            skyCol = mix(skyCol, cloudCol, cloudAlpha);
          }

          // 6) Distant 3D Azimuth Mountain / Sea-Mist Silhouette Band (gives unmistakable 3D spatial depth!)
          float ridgeH = 0.024
            + 0.022 * sin(az * 3.0 + 0.8)
            + 0.015 * sin(az * 7.0 - 1.4)
            + 0.008 * cos(az * 13.0 + 2.2);
          float inRidge = (1.0 - smoothstep(ridgeH - 0.014, ridgeH + 0.018, elev)) * smoothstep(-0.22, -0.02, elev);
          vec3 ridgeCol = mix(horizCol * 0.76, abyssCol * 1.12, 0.55);
          skyCol = mix(skyCol, ridgeCol, inRidge * (0.36 + 0.14 * overcastK));

          // 7) Subtle Dreamy Lower Cloud-Sea Mist below the floating miniature diorama
          if (downK > 0.01) {
            vec2 seaUv = rayDir.xz / (downK + 0.35);
            vec2 seaShift = normalize(uWindDir + vec2(0.0001, 0.0)) * (uTime * 0.012);
            float seaMist = sdFbm(seaUv * 0.55 - seaShift);
            float seaK = smoothstep(0.32, 0.78, seaMist) * smoothstep(0.0, 0.25, downK) * (1.0 - smoothstep(0.35, 0.85, downK));
            vec3 mistCol = mix(horizCol * 0.88, vec3(0.16, 0.26, 0.44), uNightK);
            skyCol = mix(skyCol, mistCol, seaK * mix(0.28, 0.18, uNightK));
          }

          // Global storm lightning sky glow
          skyCol += vec3(0.28, 0.36, 0.52) * uStormFlash * 0.55;

          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
    });

    _mesh = new T.Mesh(geom, _mat);
    _mesh.name = 'hk_3d_sky_dome';
    _mesh.frustumCulled = false;
    _mesh.renderOrder = -1000;
    _mesh.userData.isSkyBackdrop = true;
    _mesh.userData.ignoreDepthPass = true;
    _mesh.userData.ignoreShelterMap = true;
    _mesh.userData.noBatch = true;
    _mesh.userData.noMerge = true;
    scn.add(_mesh);

    // Hide legacy 2D screen-space canvas backdrop so it never wastes CPU or overlaps
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      const oldCv = document.getElementById('hkNightSkyBackdrop');
      if (oldCv && oldCv.style) {
        oldCv.style.display = 'none';
        oldCv.style.opacity = '0';
      }
    }

    _initialized = true;
    _active = true;
    return true;
  }

  function tick(cam) {
    if (!_active || !_mat || !_mat.uniforms) return;
    const c = cam || (typeof camera !== 'undefined' && camera) || null;
    if (c) {
      let aspect = 1.6;
      if (c.isOrthographicCamera && c.top !== c.bottom) {
        aspect = Math.abs((c.right - c.left) / (c.top - c.bottom));
      } else if (Number.isFinite(c.aspect) && c.aspect > 0) {
        aspect = c.aspect;
      } else if (typeof window !== 'undefined' && window.innerHeight > 0) {
        aspect = window.innerWidth / window.innerHeight;
      }
      _mat.uniforms.uAspect.value = aspect;
      const z = Number.isFinite(c.zoom) ? c.zoom : 1.0;
      // Smooth telephoto FOV narrowing when zooming into close-ups
      _mat.uniforms.uZoomFov.value = Math.max(0.58, Math.min(1.12, 1.0 / (0.85 + 0.15 * Math.max(0.5, z))));
    }
    const ws = (typeof WorldState !== 'undefined' && WorldState) || window.WorldState || null;
    if (ws) {
      _mat.uniforms.uSnowLevel.value = Number(ws.snowLevel) || 0;
      _mat.uniforms.uStormFlash.value = Number(ws.stormFlash) || 0;
    }
  }

  window.HKSkyDome = {
    init,
    tick,
    isActive() { return _active; },
    getMesh() { return _mesh; },
  };
})();
