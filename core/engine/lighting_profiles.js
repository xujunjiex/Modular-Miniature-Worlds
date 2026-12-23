/**
 * core/engine/lighting_profiles.js — HKLightingProfiles SSOT (v1.0.0)
 * =============================================================================
 * Single source of truth for every authored local emitter profile shared by
 * HKProps.LIGHT_PROFILES, HKLightingFX.EMITTER_PROFILES and split/preview builds.
 * Physical redlines: decay >= 1.5 on every profile, spot penumbra >= 0.85.
 * Aliases (`firefly_swarm`, `warm_window`, `electric_spark`) point at the exact
 * same frozen object so no subsystem can drift numerically.
 */
(function installHKLightingProfiles(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  // Idempotent registration (manifest runtimePre + CORE_ENGINE_FILES may both load it).
  if (global.HKLightingProfiles && typeof global.HKLightingProfiles === 'object') {
    HKRuntime.lightingProfiles = global.HKLightingProfiles;
    return;
  }

  const freezeProf = (p) => Object.freeze(p);

  const P = {};

  P.bio_firefly = freezeProf({
    color: 0xe6ff7a,
    distance: 3.20,
    decay: 1.75,
    maxIntensity: 1.15,
    priority: 2,
    mode: 'lead_firefly',
    freq: 1.75,
    minMul: 0.45,
    drift: 0.28,
    floorClearance: 0.58,
    rainDim: 0.28,
    penumbra: 0.90,
    spotPenumbra: 0.90,
  });

  P.bio_mushroom = freezeProf({
    color: 0x3ef5dc,
    distance: 4.80,
    decay: 1.65,
    maxIntensity: 2.60,
    priority: 2,
    mode: 'breathe',
    freq: 1.05,
    minMul: 0.80,
    drift: 0.0,
    floorClearance: 0.32,
    rainDim: 1.0,
    penumbra: 0.88,
    spotPenumbra: 0.88,
  });

  P.cave_ambient_bio = freezeProf({
    color: 0x3ef5dc,
    distance: 8.50,
    decay: 1.55,
    maxIntensity: 5.20,
    priority: 3,
    mode: 'breathe',
    freq: 0.72,
    minMul: 0.88,
    drift: 0.0,
    floorClearance: 0.35,
    rainDim: 1.0,
    penumbra: 0.88,
    spotPenumbra: 0.88,
  });

  P.bio_fish = freezeProf({
    color: 0x52fff0,
    distance: 3.40,
    decay: 1.60,
    maxIntensity: 2.20,
    priority: 1,
    mode: 'breathe',
    freq: 1.85,
    minMul: 0.72,
    drift: 0.0,
    floorClearance: 0.0,
    rainDim: 1.0,
    penumbra: 0.88,
    spotPenumbra: 0.88,
  });

  P.fixture_warm = freezeProf({
    color: 0xffbe6b,
    distance: 5.20,
    decay: 1.65,
    maxIntensity: 2.20,
    priority: 2,
    mode: 'steady',
    freq: 0.0,
    minMul: 1.0,
    drift: 0.0,
    floorClearance: 0.0,
    rainDim: 1.0,
    penumbra: 0.90,
    spotPenumbra: 0.90,
  });

  P.fixture_point = freezeProf({
    color: 0xffd7a8,
    distance: 5.50,
    decay: 1.65,
    maxIntensity: 2.30,
    priority: 2,
    mode: 'steady',
    freq: 0.0,
    minMul: 1.0,
    drift: 0.0,
    floorClearance: 0.0,
    rainDim: 1.0,
    penumbra: 0.90,
    spotPenumbra: 0.90,
  });

  P.fixture_spot = freezeProf({
    color: 0xffd28a,
    distance: 9.00,
    decay: 1.60,
    maxIntensity: 3.20,
    priority: 2,
    mode: 'steady',
    freq: 0.0,
    minMul: 1.0,
    drift: 0.0,
    floorClearance: 0.0,
    rainDim: 1.0,
    spotAngle: Math.PI * 0.42,
    penumbra: 0.90,
    spotPenumbra: 0.90,
  });

  P.ambient_warm = freezeProf({
    color: 0xffcf88,
    distance: 5.0,
    decay: 2.0,
    maxIntensity: 1.55,
    priority: 2,
    mode: 'steady',
    freq: 0.0,
    minMul: 1.0,
    drift: 0.0,
    floorClearance: 0.0,
    rainDim: 1.0,
    penumbra: 0.88,
    spotPenumbra: 0.88,
  });

  P.spark_arc = freezeProf({
    color: 0x8ce2ff,
    distance: 2.20,
    decay: 2.0,
    maxIntensity: 2.10,
    priority: 2,
    mode: 'spark',
    freq: 46.0,
    minMul: 0.25,
    drift: 0.0,
    floorClearance: 0.0,
    rainDim: 1.0,
    penumbra: 0.88,
    spotPenumbra: 0.88,
  });

  // Compatibility aliases MUST reference the exact same frozen object.
  P.firefly_swarm = P.bio_firefly;
  P.warm_window = P.fixture_warm;
  P.electric_spark = P.spark_arc;

  const PROFILES = Object.freeze(P);
  global.HKLightingProfiles = PROFILES;
  HKRuntime.lightingProfiles = PROFILES;
})(typeof window !== 'undefined' ? window : globalThis);
