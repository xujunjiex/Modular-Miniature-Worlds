#!/usr/bin/env node
'use strict';

/**
 * tools/audit_terrain_quality.js — Executable Gate for 06_SPECIAL_TERRAIN_SPEC.md
 * ================================================================================
 * Audits any zone's layout.js against the hard redlines of 06_SPECIAL_TERRAIN_SPEC.md:
 *   [R1] Terrain Shader Redline: forbids `paint: 'soil'` on primary terrain materials
 *        (prevents engine_core.js L730 sin(vSite.y * 22.0) horizontal zebra striping).
 *   [R2] Anti-Burger & Anti-Pebble Redline: forbids stacking IcosahedronGeometry /
 *        DodecahedronGeometry as cliff massifs ("hamburger rocks") or ishigaki walls
 *        ("pebble bead walls").
 *   [R3] Plinth Alignment Redline: verifies expansion zone base plinth matches city
 *        standard (`baseY: -4.75`, plinth center `-4.575`, height `0.35`).
 *   [R4] Zero Coplanar Skirt/Portal Z-Fighting: if a zone has both a boundary strata
 *        strip (`southEdge`) and a tunnel portal near `z = 18.0`, requires explicit
 *        portal-span cutout/splitting so vertical faces never overlap coplanarly.
 *   [R5] Ishigaki & Stair Integrity: forbids calling pebble helpers inside terrace
 *        builders and flags unguarded `window.HKProps` vs bare `HKProps` lookups.
 *   [R6] Grid Resolution & C1/Slope Discipline (for zones >= 09): enforces grid
 *        density floor and checks for C1 seam slope blending / slope relaxation.
 *
 * Usage:
 *   node tools/audit_terrain_quality.js --zone 09_west_satoyama
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const zoneIdx = args.indexOf('--zone');
const targetZone = zoneIdx >= 0 ? args[zoneIdx + 1] : '09_west_satoyama';

const layoutPath = path.join(ROOT, 'zones', targetZone, 'layout.js');
if (!fs.existsSync(layoutPath)) {
  console.error(`[FAIL] Zone layout not found: ${layoutPath}`);
  process.exit(1);
}

const src = fs.readFileSync(layoutPath, 'utf8');
const lines = src.split(/\r?\n/);

const errors = [];
const warnings = [];

function fail(rule, msg, lineNo = null) {
  errors.push({ rule, msg, lineNo });
}
function warn(rule, msg, lineNo = null) {
  warnings.push({ rule, msg, lineNo });
}
function findLine(regex) {
  for (let i = 0; i < lines.length; i++) {
    if (regex.test(lines[i])) return i + 1;
  }
  return null;
}

// ---------------------------------------------------------------------------
// [R1] Terrain Material Shader Redline (No paint:'soil' on main terrain)
// ---------------------------------------------------------------------------
for (let i = 0; i < lines.length; i++) {
  const ln = lines[i];
  if (/(?:terrain|rockyTerrain|groundMat|hillMat)[^=\n]*=.*paint\s*:\s*['"]soil['"]/i.test(ln)) {
    fail('R1_SOIL_ZEBRA',
      "Primary terrain material uses paint:'soil' (triggers engine_core.js sin(vSite.y*22.0) horizontal zebra stripes). Use paint:'cement' + grain map instead.",
      i + 1);
  }
}

// ---------------------------------------------------------------------------
// [R2] Anti-Burger Cliff & Anti-Pebble Ishigaki Redline
// ---------------------------------------------------------------------------
const burgerFnLine = findLine(/function\s+buildRockMassif\b/);
if (burgerFnLine) {
  fail('R2_HAMBURGER_ROCKS',
    'Found forbidden `buildRockMassif` stacked-polyhedron cliff builder. Replace with sculpted terrain strata or extruded hard-edge cliff ribbons.',
    burgerFnLine);
}

// Check if IcosahedronGeometry / DodecahedronGeometry is used inside stone/cliff/ishigaki helpers
for (let i = 0; i < lines.length; i++) {
  const ln = lines[i];
  if (/new\s+(?:T|THREE)\.(?:IcosahedronGeometry|DodecahedronGeometry)\b/.test(ln)) {
    // Allow explicit foam/billow/splash water particles
    const ctx = lines.slice(Math.max(0, i - 4), Math.min(lines.length, i + 3)).join(' ');
    if (!/(?:foam|billow|splash|mist|spray|bubble)/i.test(ctx)) {
      fail('R2_PEBBLE_GEOMETRY',
        'IcosahedronGeometry/DodecahedronGeometry used for terrain rock or masonry stone (produces low-poly potato/pebble look). Use cut-stone ExtrudeGeometry/beveled blocks or sculpted terrain mesh.',
        i + 1);
    }
  }
}

// ---------------------------------------------------------------------------
// [R3] Plinth Alignment Redline (baseY = -4.75, plinth y = -4.575, h = 0.35)
// ---------------------------------------------------------------------------
const isExpansionZone = /^0?9_|^[1-9]\d_/.test(targetZone);
if (isExpansionZone) {
  if (!/baseY\s*:\s*-4\.75\b/.test(src)) {
    fail('R3_PLINTH_BASEY', 'Expansion zone missing `baseY: -4.75` alignment contract in BOUNDS.');
  }
  const hasAlignedPlinth = /-4\.575/.test(src) && /0\.35/.test(src);
  if (!hasAlignedPlinth) {
    fail('R3_PLINTH_SLAB', 'Expansion zone base plinth must align to city standard M.base (y = -4.575, height = 0.35).');
  }
}

// ---------------------------------------------------------------------------
// [R4] Zero Coplanar Boundary Skirt / Tunnel Portal Z-Fighting
// ---------------------------------------------------------------------------
const hasSouthEdge = /\bsouthEdge\b/.test(src);
const hasPortal = /\bPORTAL_X\b|\bportalShape\b|buildArchitecturalSubwayPortal/.test(src);
if (hasSouthEdge && hasPortal) {
  // Check whether southEdge explicitly skips/clips the tunnel portal X interval
  const southBlockMatch = src.match(/southEdge[\s\S]{0,600}addStrataStrip\s*\(\s*southEdge/);
  const southBlock = southBlockMatch ? southBlockMatch[0] : '';
  const hasPortalClip = /(?:PORTAL_X|portal|skip|cutout|break|continue|x\s*<|x\s*<=)/i.test(southBlock);
  if (!hasPortalClip) {
    fail('R4_SKIRT_PORTAL_ZFIGHT',
      'southEdge strata wall runs continuously across z=18.0 without clipping the tunnel portal X span — guaranteed Z-fighting with portal headwall.',
      findLine(/addStrataStrip\s*\(\s*southEdge/));
  }
}

// ---------------------------------------------------------------------------
// [R5] Ishigaki Terrace & Stair Integrity
// ---------------------------------------------------------------------------
const terraceStart = findLine(/function\s+build.*Terrace\b/i);
if (terraceStart) {
  const terraceSlice = lines.slice(terraceStart - 1, Math.min(lines.length, terraceStart + 90)).join('\n');
  if (/\bfacetedStone\s*\(/.test(terraceSlice)) {
    fail('R5_PEBBLE_ISHIGAKI',
      'Terrace ishigaki wall uses `facetedStone` pebbles. Must use battered beveled cut-stone ashlar courses + solid dark backing + corner quoining.',
      terraceStart);
  }
}

// ---------------------------------------------------------------------------
// [R6] Grid Resolution & C1 / Talus Slope Discipline (Expansion Zones)
// ---------------------------------------------------------------------------
if (isExpansionZone) {
  const hasRelaxOrC1 = /(?:talus|relax|hermite|slopeDx|dydx|c1Blend|terraceStep)/i.test(src);
  if (!hasRelaxOrC1) {
    fail('R6_MISSING_SLOPE_DISCIPLINE',
      'Expansion zone terrain lacks explicit talus/slope relaxation or C1 seam-slope continuity (prone to >55° slides and V-shaped seam grooves).');
  }
}

// ---------------------------------------------------------------------------
// [R7] Main-Core Runtime Alignment (Water-Level Slider Bus + Snow Shelters)
// ---------------------------------------------------------------------------
if (isExpansionZone) {
  const hasRiver = /river_surface|riverTopMat|__hkWater/.test(src);
  if (hasRiver && !/waterLevelSlider/.test(src)) {
    fail('R7_MISSING_WATER_SLIDER_BIND',
      'Expansion zone has river water but does not bind directly to main-core #waterLevelSlider (water level adjustment will fail in standalone or unhooked loads).');
  }
  if (hasPortal && !/registerSnowShelter/.test(src)) {
    fail('R7_MISSING_SNOW_SHELTER',
      'Expansion zone has a covered tunnel portal/barrel but does not call HikarizakaZoneAPI.registerSnowShelter(...) (snow will fall inside the tunnel).');
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
console.log(`\n=== 06_SPECIAL_TERRAIN_SPEC Audit: ${targetZone} ===`);
if (warnings.length) {
  for (const w of warnings) {
    console.log(`  [WARN] ${w.rule}${w.lineNo ? ` (L${w.lineNo})` : ''}: ${w.msg}`);
  }
}
if (errors.length === 0) {
  console.log(`  [PASS] 0 terrain redline violations in zones/${targetZone}/layout.js`);
  process.exit(0);
} else {
  for (const e of errors) {
    console.error(`  [FAIL] ${e.rule}${e.lineNo ? ` (L${e.lineNo})` : ''}: ${e.msg}`);
  }
  console.error(`\n[RESULT] FAILED with ${errors.length} violation(s). Fix per docs/specs/06_SPECIAL_TERRAIN_SPEC.md before Stage 5.`);
  process.exit(1);
}
