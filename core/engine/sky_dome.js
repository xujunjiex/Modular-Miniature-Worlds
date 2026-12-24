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
 *   - Pre-baked 256x256 seamless cloud noise atlas (R/G/B/A = large soft FBM /
 *     medium fluffy FBM / detail curl wisps / soft veil) sampled 3x (2x on Low)
 *     for a painterly Ghibli / Shinkai cloud look at tiny iGPU cost
 *   - CPU-integrated cloud drift uniforms (uCloudOffset / uCloudOffset2): the
 *     shader NEVER multiplies uTime by wind speed, so the sky can never jump
 *     or fast-forward when the timeline is scrubbed/skipped
 *   - Explicit rain-vs-storm separation via uStormIntensity: soft silver-blue
 *     semi-overcast drizzle vs heavy low lead-indigo cumulonimbus with storm
 *     sheet lightning and a soft distant horizon rain veil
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
  let _cloudTex = null;
  const CLOUD_TEX_SIZE = 256;
  const CLOUD_OFFSET_PERIOD = 64.0;

  function _wrapOffset(v, period) {
    const p = period || CLOUD_OFFSET_PERIOD;
    return ((v % p) + p) % p;
  }

  // ---------------------------------------------------------------------------
  // Seamless periodic 256x256 RGBA cloud noise atlas (built once on CPU).
  // Every octave uses integer lattice periods so x/y wrap exactly at 1.0 ->
  // tiling is perfectly seamless under RepeatWrapping.
  // ---------------------------------------------------------------------------
  function _buildCloudTexture(T) {
    if (_cloudTex) return _cloudTex;
    const S = CLOUD_TEX_SIZE;
    const data = new Uint8Array(S * S * 4);

    const hash2 = (ix, iy, seed) => {
      let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1274126177);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967295;
    };
    // Precompute a 256x256 white-noise lattice once, then every octave samples it
    // with wrapped integer lattice indices (seamless + much faster than hashing per texel).
    const LATTICE = 128;
    const lattice = new Float32Array(LATTICE * LATTICE);
    for (let i = 0; i < LATTICE * LATTICE; i++) lattice[i] = hash2(i % LATTICE, (i / LATTICE) | 0, 7919);
    const smooth = (t) => t * t * (3 - 2 * t);
    const pnoise = (x, y, period, seed) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const tx = x - xi, ty = y - yi;
      const fx = tx * tx * (3 - 2 * tx), fy = ty * ty * (3 - 2 * ty);
      const p = Math.max(1, period | 0);
      const sx = (seed * 73) & 127, sy = (seed * 131) & 127;
      let x0 = xi % p; if (x0 < 0) x0 += p;
      let x1 = (xi + 1) % p; if (x1 < 0) x1 += p;
      let y0 = yi % p; if (y0 < 0) y0 += p;
      let y1 = (yi + 1) % p; if (y1 < 0) y1 += p;
      x0 = (x0 + sx) & 127; x1 = (x1 + sx) & 127;
      y0 = (y0 + sy) & 127; y1 = (y1 + sy) & 127;
      const r0 = y0 * LATTICE, r1 = y1 * LATTICE;
      const a = lattice[r0 + x0], b = lattice[r0 + x1];
      const c = lattice[r1 + x0], d = lattice[r1 + x1];
      const top = a + (b - a) * fx;
      const bot = c + (d - c) * fx;
      return top + (bot - top) * fy;
    };
    const fbm = (u, v, base, octaves, seed, gain) => {
      let amp = 1, sum = 0, norm = 0, freq = base | 0;
      const g = gain || 0.5;
      for (let o = 0; o < octaves; o++) {
        sum += amp * pnoise(u * freq, v * freq, freq, seed + o * 37);
        norm += amp;
        amp *= g;
        freq *= 2;
      }
      return sum / (norm || 1);
    };
    const clamp01 = (v) => (v < 0 ? 0 : (v > 1 ? 1 : v));

    // Evaluate the four FBM channels on a 128x128 periodic lattice, then bilinearly
    // upsample to 256x256 (periodic wrap) — same atlas size at ~4x lower startup cost.
    const B = 64;
    const chR = new Uint8Array(B * B);
    const chG = new Uint8Array(B * B);
    const chB = new Uint8Array(B * B);
    const chA = new Uint8Array(B * B);
    for (let y = 0; y < B; y++) {
      const v = y / B;
      for (let x = 0; x < B; x++) {
        const u = x / B;
        // R: big soft cloud bodies
        const rRaw = fbm(u, v, 3, 4, 11, 0.52);
        // G: medium fluffy cumulus puffs
        const gRaw = fbm(u, v, 6, 4, 211, 0.52);
        // B: fine curled wisps / edges (ridged nari detail)
        const bRaw = fbm(u, v, 11, 3, 509, 0.55);
        // A: very soft low-frequency mist veil
        const aRaw = fbm(u, v, 2, 2, 877, 0.5);
        const i = y * B + x;
        chR[i] = Math.round(clamp01((rRaw - 0.20) / 0.60) * 255);
        chG[i] = Math.round(clamp01((gRaw - 0.22) / 0.56) * 255);
        chB[i] = Math.round(clamp01(1 - Math.abs(bRaw * 2 - 1)) * 255);
        chA[i] = Math.round(clamp01((aRaw - 0.15) / 0.70) * 255);
      }
    }
    const sampleCh = (arr, u, v) => {
      const fx = u * B - 0.5, fy = v * B - 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const wx0 = ((x0 % B) + B) % B, wx1 = (wx0 + 1) % B;
      const wy0 = ((y0 % B) + B) % B, wy1 = (wy0 + 1) % B;
      const r0 = wy0 * B, r1 = wy1 * B;
      const a = arr[r0 + wx0], b = arr[r0 + wx1];
      const c = arr[r1 + wx0], d = arr[r1 + wx1];
      const top = a + (b - a) * tx;
      const bot = c + (d - c) * tx;
      return top + (bot - top) * ty;
    };
    let ptr = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++) {
        const u = x / S;
        data[ptr++] = Math.round(sampleCh(chR, u, v));
        data[ptr++] = Math.round(sampleCh(chG, u, v));
        data[ptr++] = Math.round(sampleCh(chB, u, v));
        data[ptr++] = Math.round(sampleCh(chA, u, v));
      }
    }

    const tex = new T.DataTexture(data, S, S, T.RGBAFormat, T.UnsignedByteType);
    tex.name = 'hk_sky_cloud_atlas';
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearFilter;
    tex.generateMipmaps = false;
    tex.flipY = false;
    tex.needsUpdate = true;
    _cloudTex = tex;
    return tex;
  }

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
        // uTime is ONLY used for star twinkle — never for cloud advection.
        uTime: wu.uWindTime || { value: 0 },
        uNightK: wu.uNightMix || { value: 0 },
        uSunsetK: wu.uSunsetK || { value: 0 },
        uRainLevel: wu.uRainLevel || { value: 0 },
        uSnowLevel: { value: 0 },
        uStormFlash: { value: 0 },
        uStormIntensity: wu.uStormIntensity || { value: 0 },
        uWindDir: wu.uWindDir || { value: new T.Vector2(0.92, 0.39) },
        uWindStrength: wu.uWindStrength || { value: 0.2 },
        uCloudOffset: { value: new T.Vector2(0, 0) },
        uCloudOffset2: { value: new T.Vector2(0, 0) },
        uCloudTex: { value: _buildCloudTexture(T) },
        uSunDir: (typeof globalSunDir !== 'undefined' && globalSunDir) ? globalSunDir : { value: new T.Vector3(0.42, 0.82, 0.38) },
        uSunCelestialDir: { value: new T.Vector3(0.60, 0.09, -0.80) },
        uMoonCelestialDir: { value: new T.Vector3(-0.60, -0.35, -0.71) },
        uMoonPhase: { value: 0.92 },
        uSiderealAngle: { value: 0.0 },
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
        uniform float uStormIntensity;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform vec2 uCloudOffset;
        uniform vec2 uCloudOffset2;
        uniform sampler2D uCloudTex;
        uniform vec3 uSunDir;
        uniform vec3 uSunCelestialDir;
        uniform vec3 uMoonCelestialDir;
        uniform float uMoonPhase;
        uniform float uSiderealAngle;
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
          vec3 camRight   = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp      = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 camForward = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);

          float fovScale = 0.46 * uZoomFov;
          vec3 rayDir = normalize(
            camForward
            + camRight * (vNdc.x * uAspect * fovScale)
            + camUp * (vNdc.y * fovScale)
          );

          float elev = clamp(rayDir.y + 0.28, -1.0, 1.0);
          float upK = clamp(elev, 0.0, 1.0);
          float downK = clamp(-elev, 0.0, 1.0);
          float az = atan(rayDir.z, rayDir.x);

          // 2) 24h Sky Palette + explicit drizzle-vs-storm separation
          float rainK = clamp(uRainLevel, 0.0, 1.0);
          float stormK = clamp(uStormIntensity, 0.0, 1.0);
          // Drizzle (rain ~0.45, storm 0) -> overcastK ~0.58 soft silver-blue half-cloudy sky;
          // Thunderstorm (rain 1.0, storm 1.0) -> overcastK ~0.96 heavy lead-indigo cumulonimbus.
          float overcastK = clamp(mix(clamp(rainK * 1.30, 0.0, 1.0), 0.96, stormK) + uSnowLevel * 0.55, 0.0, 1.0);

          // Clear Day (Makoto Shinkai cerulean zenith -> crisp luminous azure horizon)
          vec3 dayZenith  = vec3(0.24, 0.52, 0.86);
          vec3 dayMid     = vec3(0.46, 0.72, 0.94);
          vec3 dayHoriz   = vec3(0.84, 0.93, 0.98);
          vec3 dayAbyss   = vec3(0.62, 0.78, 0.89);

          // Dusk / Golden Hour
          vec3 duskZenith = vec3(0.14, 0.19, 0.42);
          vec3 duskMid    = vec3(0.46, 0.34, 0.54);
          vec3 duskHoriz  = vec3(0.95, 0.60, 0.44);
          vec3 duskAbyss  = vec3(0.24, 0.22, 0.38);

          // Clear Night
          vec3 nightZenith = vec3(0.035, 0.065, 0.165);
          vec3 nightMid    = vec3(0.075, 0.135, 0.295);
          vec3 nightHoriz  = vec3(0.165, 0.255, 0.445);
          vec3 nightAbyss  = vec3(0.045, 0.080, 0.175);

          vec3 zenithCol = mix(mix(dayZenith, duskZenith, uSunsetK), nightZenith, uNightK);
          vec3 midCol    = mix(mix(dayMid, duskMid, uSunsetK), nightMid, uNightK);
          vec3 horizCol  = mix(mix(dayHoriz, duskHoriz, uSunsetK), nightHoriz, uNightK);
          vec3 abyssCol  = mix(mix(dayAbyss, duskAbyss, uSunsetK), nightAbyss, uNightK);

          // Soft drizzle overcast: pale misty blue / silver, keeps gentle airy Japanese daylight
          vec3 softRainZenith = mix(mix(vec3(0.33, 0.46, 0.61), vec3(0.32, 0.33, 0.50), uSunsetK), vec3(0.055, 0.085, 0.155), uNightK);
          vec3 softRainMid    = mix(mix(vec3(0.47, 0.60, 0.73), vec3(0.44, 0.41, 0.57), uSunsetK), vec3(0.085, 0.13, 0.23), uNightK);
          vec3 softRainHoriz  = mix(mix(vec3(0.69, 0.80, 0.89), vec3(0.68, 0.63, 0.72), uSunsetK), vec3(0.16, 0.225, 0.35), uNightK);
          vec3 softRainAbyss  = mix(mix(vec3(0.42, 0.53, 0.65), vec3(0.38, 0.40, 0.54), uSunsetK), vec3(0.05, 0.08, 0.15), uNightK);

          // Thunderstorm: heavy low lead-grey indigo cumulonimbus
          vec3 stormZenith = mix(vec3(0.085, 0.105, 0.155), vec3(0.015, 0.02, 0.045), uNightK);
          vec3 stormMid    = mix(vec3(0.135, 0.165, 0.235), vec3(0.025, 0.035, 0.07), uNightK);
          vec3 stormHoriz  = mix(vec3(0.26, 0.30, 0.385), vec3(0.065, 0.09, 0.145), uNightK);
          vec3 stormAbyss  = mix(vec3(0.09, 0.115, 0.17), vec3(0.015, 0.02, 0.045), uNightK);

          vec3 rainZenith = mix(softRainZenith, stormZenith, stormK);
          vec3 rainMid    = mix(softRainMid, stormMid, stormK);
          vec3 rainHoriz  = mix(softRainHoriz, stormHoriz, stormK);
          vec3 rainAbyss  = mix(softRainAbyss, stormAbyss, stormK);

          zenithCol = mix(zenithCol, rainZenith, overcastK);
          midCol    = mix(midCol, rainMid, overcastK);
          horizCol  = mix(horizCol, rainHoriz, overcastK);
          abyssCol  = mix(abyssCol, rainAbyss, overcastK);

          vec3 skyCol = mix(horizCol, midCol, smoothstep(0.0, 0.34, upK));
          skyCol = mix(skyCol, zenithCol, smoothstep(0.26, 0.82, upK));
          skyCol = mix(skyCol, mix(abyssCol, uSkyRefl * 0.72, 0.25), smoothstep(0.0, 0.38, downK));

          // 3) True Dynamic 3D Celestial Sun & Moon (continuous 24h orbit + 3D sphere shading, ZERO static stickers!)
          vec3 sunD = normalize(uSunCelestialDir);
          float sunDot = dot(rayDir, sunD);
          float sunElev = clamp(sunD.y + 0.28, -0.5, 1.0);
          float sunAboveHoriz = smoothstep(-0.04, 0.06, sunElev);
          float sunHorizonFade = smoothstep(-0.06, 0.03, elev);
          float dayVis = sunAboveHoriz * (1.0 - overcastK * 0.84) * (1.0 - stormK * 0.35);
          float sunWarmK = clamp(1.0 - smoothstep(0.02, 0.32, sunElev), 0.0, 1.0);
          vec3 sunAtmosphereCol = mix(mix(vec3(1.00, 0.95, 0.84), vec3(1.00, 0.72, 0.44), sunWarmK), vec3(1.00, 0.48, 0.26), sunWarmK * sunWarmK * 0.72);

          if (sunAboveHoriz > 0.005) {
            float sPos = max(sunDot, 0.0);
            // Broad Rayleigh/Mie atmospheric aureole around the moving sun
            float broadGlow = pow(sPos, 4.5) * (0.24 + 0.52 * max(uSunsetK, sunWarmK * 0.85))
                            + pow(sPos, 28.0) * 0.42
                            + pow(sPos, 180.0) * 0.55;
            skyCol += sunAtmosphereCol * broadGlow * dayVis * smoothstep(-0.18, 0.10, elev);

            // Crisp analytic 3D solar disc (limb darkening + tangent-space anime diffraction glint)
            if (sunDot > 0.90) {
              vec3 sRefUp = abs(sunD.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
              vec3 sRight = normalize(cross(sRefUp, sunD));
              vec3 sUp    = cross(sunD, sRight);
              float rSun  = 0.032;
              vec2 sLoc   = vec2(dot(rayDir, sRight), dot(rayDir, sUp)) / rSun;
              float sR    = length(sLoc);
              float sAA   = max(0.018, fwidth(sR) * 1.4);
              float sDisc = 1.0 - smoothstep(1.0 - sAA, 1.0 + sAA, sR);
              // Subtle 4-point warm atmospheric glint in celestial tangent plane
              float glintH = exp(-abs(sLoc.y) * 5.2) * exp(-abs(sLoc.x) * 0.55);
              float glintV = exp(-abs(sLoc.x) * 6.5) * exp(-abs(sLoc.y) * 0.85);
              float glint  = (glintH * 0.22 + glintV * 0.14) * smoothstep(0.45, 1.2, sR) * (1.0 - overcastK * 0.92);
              skyCol += sunAtmosphereCol * glint * dayVis * sunHorizonFade;
              if (sDisc > 0.001) {
                float mu = sqrt(max(0.0, 1.0 - min(0.999, sR * sR)));
                float limb = pow(mu, 0.42);
                vec3 coreCol = mix(sunAtmosphereCol * 1.25, vec3(1.06, 1.03, 0.97), limb * (1.0 - sunWarmK * 0.42));
                skyCol = mix(skyCol, coreCol, sDisc * dayVis * sunHorizonFade);
              }
            }
          }

          // Dynamic 3D Orbiting Moon (true sphere normal + lunar phase terminator + spherical maria & craters!)
          vec3 moonD = normalize(uMoonCelestialDir);
          float moonDot = dot(rayDir, moonD);
          float moonElev = clamp(moonD.y + 0.28, -0.5, 1.0);
          float moonAboveHoriz = smoothstep(-0.04, 0.06, moonElev);
          float moonHorizonFade = smoothstep(-0.05, 0.03, elev);
          // Visible throughout night AND softly visible as pale twilight moon during dawn/dusk handoff
          float moonDayFade = mix(0.24, 1.0, smoothstep(0.08, 0.58, uNightK));
          float moonVis = moonAboveHoriz * moonDayFade * (1.0 - overcastK * 0.88) * (1.0 - stormK * 0.35);
          float moonWarmK = clamp(1.0 - smoothstep(0.02, 0.26, moonElev), 0.0, 1.0);
          vec3 moonTint = mix(vec3(0.93, 0.96, 1.00), vec3(1.00, 0.86, 0.68), moonWarmK * 0.72);

          if (moonVis > 0.005) {
            float mPos = max(moonDot, 0.0);
            vec3 haloTint = mix(vec3(0.46, 0.68, 0.96), vec3(0.88, 0.72, 0.56), moonWarmK * 0.65);
            float lunarHalo = pow(mPos, 9.0) * 0.22 + pow(mPos, 48.0) * 0.40 + pow(mPos, 240.0) * 0.32;
            skyCol += haloTint * lunarHalo * moonVis * smoothstep(-0.14, 0.08, elev);

            if (moonDot > 0.92) {
              vec3 mRefUp = abs(moonD.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
              vec3 mRight = normalize(cross(mRefUp, moonD));
              vec3 mUp    = cross(moonD, mRight);
              float rMoon = 0.036;
              vec2 mLoc   = vec2(dot(rayDir, mRight), dot(rayDir, mUp)) / rMoon;
              float mR    = length(mLoc);
              float mAA   = max(0.015, fwidth(mR) * 1.4);
              float mDisc = 1.0 - smoothstep(1.0 - mAA, 1.0 + mAA, mR);
              if (mDisc > 0.001) {
                float mZ = sqrt(max(0.0001, 1.0 - min(0.999, mR * mR)));
                vec3 mNorm = normalize(vec3(mLoc.x, mLoc.y, mZ));
                // Spherical selenographic UV (curves around the 3D lunar limb, locked permanently to the sphere)
                vec2 sphereUv = vec2(atan(mNorm.x, mNorm.z) / 3.14159, asin(clamp(mNorm.y, -1.0, 1.0)) / 1.57079);
                vec4 mTex1 = texture2D(uCloudTex, sphereUv * 1.15 + vec2(0.18, 0.34));
                vec4 mTex2 = texture2D(uCloudTex, sphereUv * 3.10 + vec2(0.62, 0.14));
                // Dark basaltic maria basins + subtle bright crater highlands
                float mariaMask = smoothstep(0.42, 0.66, mTex1.r * 0.68 + mTex1.g * 0.32);
                float craterRim = smoothstep(0.58, 0.82, mTex2.b) * 0.14 - smoothstep(0.30, 0.52, mTex2.g) * 0.08;
                float albedo = mix(0.64, 0.98, mariaMask) + craterRim;
                // Real 3D lunar phase terminator (waxing gibbous by default, gently cycles with day)
                vec3 mLightDir = normalize(vec3(cos(uMoonPhase), 0.24, sin(uMoonPhase)));
                float ndl = dot(mNorm, mLightDir);
                float litSide = pow(clamp(ndl * 0.96 + 0.06, 0.0, 1.0), 0.68);
                // Delicate earthshine on unlit crescent + soft limb glow
                float earthshine = mix(0.14, 0.06, uNightK) * (0.65 + 0.35 * mZ);
                vec3 litCol = moonTint * albedo * (0.12 + 0.96 * litSide);
                vec3 darkCol = mix(skyCol, vec3(0.14, 0.22, 0.38), 0.55) * (0.75 + 0.25 * albedo) + vec3(0.05, 0.08, 0.14) * earthshine;
                vec3 moonCol = mix(darkCol, litCol, smoothstep(-0.06, 0.14, ndl));
                // Subtle daytime atmospheric veil in front of pale morning/evening moon
                moonCol = mix(skyCol + moonCol * 0.62, moonCol, smoothstep(0.15, 0.65, uNightK));
                skyCol = mix(skyCol, moonCol, mDisc * moonVis * moonHorizonFade);
              }
            }
          }

          // 4) True 3D Celestial Starfield & Tilted Milky Way (slowly rotating with 24h sidereal sky!)
          float nightStarVis = smoothstep(0.28, 0.82, uNightK) * (1.0 - overcastK * 0.96) * smoothstep(-0.08, 0.14, elev);
          if (nightStarVis > 0.01) {
            float cs = cos(uSiderealAngle);
            float sn = sin(uSiderealAngle);
            // Rotate stars gently around tilted north celestial axis so night cosmos wheels with the moon
            vec3 starDir = vec3(rayDir.x * cs - rayDir.z * sn, rayDir.y, rayDir.x * sn + rayDir.z * cs);
            vec3 mwAxis = normalize(vec3(0.36, 0.84, -0.41));
            float mwBand = exp(-pow(dot(starDir, mwAxis) * 3.8, 2.0));
            float mwCloud = sdFbm(vec2(atan(starDir.z, starDir.x) * 2.2, elev * 4.0) + vec2(1.7, 3.1));
            skyCol += vec3(0.22, 0.34, 0.62) * mwBand * (0.30 + 0.70 * mwCloud) * nightStarVis * 0.42;

            vec3 stars = sdStarLayer(starDir, 38.0, 0.74, uTime, 0.78) * 1.45;
            if (uLowQuality < 0.5) {
              stars += sdStarLayer(starDir, 76.0, 0.70, uTime * 0.8 + 1.9, 0.58) * 0.85;
            }
            // Dim stars naturally right behind the moon disc
            float moonMask = 1.0 - smoothstep(0.9985, 0.9996, moonDot) * moonVis;
            skyCol += stars * nightStarVis * moonMask;
          }

          // 5) True 3D Perspective-Foreshortened Cloud Dome driven by pre-baked atlas + CPU drift
          float cloudHorizonFade = smoothstep(mix(0.01, 0.0, stormK), mix(0.24, 0.09, stormK), upK);
          float cloudAlpha = 0.0;
          float stormVeilK = 0.0;
          vec3 stormVeilCol = vec3(0.0);
          if (cloudHorizonFade > 0.01) {
            vec2 domeUv = rayDir.xz / (upK + 0.22);
            vec4 cA = texture2D(uCloudTex, domeUv * 0.60 - uCloudOffset);
            vec4 cB = texture2D(uCloudTex, domeUv * 1.28 - uCloudOffset2 + vec2(0.37, 0.61));
            float rawCloud = cA.r * 0.68 + cB.g * 0.32;
            float detail = cB.b;
            if (uLowQuality < 0.5) {
              vec4 cC = texture2D(uCloudTex, domeUv * 2.70 - uCloudOffset2 * 1.35 + vec2(0.13, 0.43));
              rawCloud = cA.r * 0.56 + cB.g * 0.26 + cC.g * 0.11 + cC.b * 0.07;
              detail = cC.b;
            }
            float threshLow  = mix(0.50, 0.24, overcastK) - stormK * 0.04;
            float threshHigh = mix(0.76, 0.64, overcastK) - stormK * 0.05;
            cloudAlpha = smoothstep(threshLow, threshHigh, rawCloud) * cloudHorizonFade * mix(0.58, 0.90, overcastK);

            float cloudLit = smoothstep(0.34, 0.72, cB.g * 0.62 + detail * 0.38);
            vec3 cDayLit   = vec3(0.97, 0.98, 1.00);
            vec3 cDayShad  = vec3(0.62, 0.74, 0.88);
            vec3 cDuskLit  = vec3(1.00, 0.72, 0.56);
            vec3 cDuskShad = vec3(0.32, 0.27, 0.44);
            vec3 cNightLit = vec3(0.28, 0.42, 0.66);
            vec3 cNightShad= vec3(0.07, 0.11, 0.22);
            vec3 cRainLit  = mix(mix(vec3(0.74, 0.81, 0.88), vec3(0.12, 0.18, 0.28), uNightK), vec3(0.25, 0.30, 0.39), stormK);
            vec3 cRainShad = mix(mix(vec3(0.49, 0.58, 0.68), vec3(0.04, 0.07, 0.13), uNightK), vec3(0.10, 0.13, 0.19), stormK);

            vec3 cLit  = mix(mix(mix(cDayLit, cDuskLit, uSunsetK), cNightLit, uNightK), cRainLit, overcastK);
            vec3 cShad = mix(mix(mix(cDayShad, cDuskShad, uSunsetK), cNightShad, uNightK), cRainShad, overcastK);
            vec3 cloudCol = mix(cShad, cLit, cloudLit);
            cloudCol += vec3(0.42, 0.62, 0.95) * pow(max(moonDot, 0.0), 8.0) * moonVis * 0.48;
            cloudCol += sunAtmosphereCol * pow(max(sunDot, 0.0), 6.0) * dayVis * (0.22 + 0.58 * max(uSunsetK, sunWarmK * 0.8));
            // Sheet lightning floods the storm cloud interior
            cloudCol += mix(vec3(0.65, 0.76, 0.96), vec3(0.84, 0.89, 1.0), stormK) * uStormFlash *
                        (0.45 + 0.55 * cloudLit + 0.30 * detail * stormK);

            skyCol = mix(skyCol, cloudCol, cloudAlpha);

            if (stormK > 0.001) {
              float band = smoothstep(0.0, 0.05, upK) * (1.0 - smoothstep(0.12, 0.48, upK));
              float veilTex = cA.a * 0.60 + cB.a * 0.40;
              stormVeilK = band * stormK * (0.34 + 0.30 * veilTex);
              stormVeilCol = mix(vec3(0.32, 0.38, 0.47), vec3(0.09, 0.13, 0.20), uNightK);
            }
          }

          // 6) Distant 3D Azimuth Mountain / Sea-Mist Silhouette Band
          float ridgeH = 0.024
            + 0.022 * sin(az * 3.0 + 0.8)
            + 0.015 * sin(az * 7.0 - 1.4)
            + 0.008 * cos(az * 13.0 + 2.2);
          float inRidge = (1.0 - smoothstep(ridgeH - 0.014, ridgeH + 0.018, elev)) * smoothstep(-0.22, -0.02, elev);
          vec3 ridgeCol = mix(horizCol * 0.76, abyssCol * 1.12, 0.55);
          skyCol = mix(skyCol, ridgeCol, inRidge * (0.36 + 0.14 * overcastK));

          // Distant soft rain veil hugging the storm horizon
          if (stormVeilK > 0.001) {
            skyCol = mix(skyCol, stormVeilCol, clamp(stormVeilK, 0.0, 0.62));
          }

          // 7) Subtle Dreamy Lower Cloud-Sea Mist below the floating miniature diorama
          if (downK > 0.01) {
            vec2 seaUv = rayDir.xz / (downK + 0.35);
            vec4 seaTex = texture2D(uCloudTex, seaUv * 0.42 - uCloudOffset * 0.55);
            float seaMist = seaTex.a * 0.60 + seaTex.r * 0.40;
            float seaK = smoothstep(0.32, 0.78, seaMist) * smoothstep(0.0, 0.25, downK) * (1.0 - smoothstep(0.35, 0.85, downK));
            vec3 mistCol = mix(horizCol * 0.88, vec3(0.16, 0.26, 0.44), uNightK);
            skyCol = mix(skyCol, mistCol, seaK * mix(0.28, 0.18, uNightK));
          }

          // Global storm lightning sky glow (faint broad sheet flash)
          skyCol += vec3(0.28, 0.36, 0.52) * uStormFlash * mix(0.55, 0.80, stormK);

          // Convert perceptual sRGB sky palette to linear working space; Three.js
          // #include <colorspace_fragment> encodes to sRGB only on screen output so
          // Low/Medium direct rendering and High HDR Bloom/GTAO match 1:1.
          gl_FragColor = vec4(pow(max(skyCol, vec3(0.0)), vec3(2.2)), 1.0);
          #include <colorspace_fragment>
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

  function tick(dt, cam) {
    if (!_active || !_mat || !_mat.uniforms) return;
    // Backwards compatible with legacy tick(camera) callers.
    if (dt && typeof dt === 'object' && !Number.isFinite(dt)) {
      if (cam === undefined) cam = dt;
      dt = 0.016;
    }
    const cdt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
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
      _mat.uniforms.uZoomFov.value = Math.max(0.58, Math.min(1.12, 1.0 / (0.85 + 0.15 * Math.max(0.5, z))));
    }

    const u = _mat.uniforms;
    const ws = (typeof WorldState !== 'undefined' && WorldState) || window.WorldState || null;
    if (ws) {
      u.uSnowLevel.value = Number(ws.snowLevel) || 0;
      u.uStormFlash.value = Number(ws.stormFlash) || 0;
      u.uStormIntensity.value = Number(ws.stormIntensity) || 0;
    } else if (u.uStormIntensity && window.HKWeatherUniforms && window.HKWeatherUniforms.uStormIntensity) {
      u.uStormIntensity.value = Number(window.HKWeatherUniforms.uStormIntensity.value) || 0;
    }

    // True continuous 24h celestial ephemeris for Sun & Moon (smooth East -> Vault -> West arc, zero jump!)
    const ts = (typeof TimeSystem !== 'undefined' && TimeSystem) || window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem) || null;
    let hour = 10.0;
    let dayNum = 1;
    if (ts) {
      const h = (typeof ts.getHour === 'function') ? ts.getHour() : ts.hour;
      if (Number.isFinite(h)) hour = ((h % 24) + 24) % 24;
      if (Number.isFinite(ts.day)) dayNum = ts.day;
    }
    const sunPhi = ((hour - 6.0) / 24.0) * Math.PI * 2.0;
    const sCos = Math.cos(sunPhi);
    const sSin = Math.sin(sunPhi);
    const sx = 0.62 * sCos;
    const sy = -0.25 + 0.29 * sSin;
    const sz = -0.74 - 0.16 * sSin;
    const sLen = Math.hypot(sx, sy, sz) || 1.0;
    u.uSunCelestialDir.value.set(sx / sLen, sy / sLen, sz / sLen);

    // Moon trails opposite the sun with a realistic ~5 deg orbital inclination & slight daily phase drift
    const moonPhi = sunPhi + Math.PI - 0.16;
    const mCos = Math.cos(moonPhi);
    const mSin = Math.sin(moonPhi);
    const mx = 0.62 * mCos;
    const my = -0.24 + 0.30 * mSin;
    const mz = -0.74 - 0.16 * mSin;
    const mLen = Math.hypot(mx, my, mz) || 1.0;
    u.uMoonCelestialDir.value.set(mx / mLen, my / mLen, mz / mLen);
    // Waxing gibbous (~0.92 rad -> ~80% illuminated 3D sphere) gently evolving across in-game days
    u.uMoonPhase.value = 0.92 + ((dayNum - 1) % 29) * 0.21;
    u.uSiderealAngle.value = (hour / 24.0) * Math.PI * 2.0 * 0.35;

    // CPU per-frame integration of cloud advection (never uTime * windSpeed in shader).
    let windX = 0.92, windY = 0.39;
    if (ws && ws.windDir) {
      windX = Number(ws.windDir.x); windY = Number(ws.windDir.y);
    } else if (u.uWindDir && u.uWindDir.value) {
      windX = Number(u.uWindDir.value.x); windY = Number(u.uWindDir.value.y);
    }
    if (!Number.isFinite(windX) || !Number.isFinite(windY)) { windX = 0.92; windY = 0.39; }
    const wl = Math.hypot(windX, windY) || 1;
    const nx = windX / wl, ny = windY / wl;
    const windStrength = ws && Number.isFinite(Number(ws.windStrength)) ? Number(ws.windStrength) : (Number(u.uWindStrength.value) || 0);
    const cloudSpeed = 0.006 + Math.max(0, windStrength) * 0.014;
    const o1 = u.uCloudOffset.value;
    o1.x = _wrapOffset(o1.x + nx * cloudSpeed * cdt);
    o1.y = _wrapOffset(o1.y + ny * cloudSpeed * cdt);
    const o2 = u.uCloudOffset2.value;
    o2.x = _wrapOffset(o2.x + nx * (cloudSpeed * 1.45) * cdt);
    o2.y = _wrapOffset(o2.y + ny * (cloudSpeed * 1.45) * cdt);
  }

  window.HKSkyDome = {
    init,
    tick,
    isActive() { return _active; },
    getMesh() { return _mesh; },
    getUniforms() { return _mat ? _mat.uniforms : null; },
  };
})();
