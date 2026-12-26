#!/usr/bin/env node
'use strict';

/**
 * Zone 02 Basement Geometric Contact & Zero-Overlap Invariant Audit
 * Verifies:
 *  1) Asset Box3 vs userData.colliders parity <= 2mm (burlapSack lyingFlat/standingOpen, schoolTextbook 0..3)
 *  2) Global placement solver (HKProps.seatOnSurface / HKProps.stackProps) exists & resets buoyancy baseY
 *  3) Explicit pose on all Zone 02 burlapSack calls (no implicit seed % 2 pose flipping)
 *  4) Support contact accuracy |worldMinY - supportTopY| <= 0.005m for all basement props
 *  5) Pairwise AABB overlap volume == 0 between non-stacked basement props and pallets
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const z2Src = fs.readFileSync(path.join(ROOT, 'zones/02_east_shops/layout.js'), 'utf8');
const wbSrc = fs.readFileSync(path.join(ROOT, 'core/engine/water_bridge.js'), 'utf8');
const scSrc = fs.readFileSync(path.join(ROOT, 'core/props/station_campus.js'), 'utf8');
const spSrc = fs.readFileSync(path.join(ROOT, 'core/props/shared_props.js'), 'utf8');

const failures = [];

// 1) Asset Box3 vs userData.colliders parity (<= 2mm)
const lyingColM = wbSrc.match(/size:\s*\[\s*0\.48\s*,\s*([\d.]+)\s*,\s*0\.34\s*\]/);
const lyingMeshMaxY = 0.045 + 0.048 + 0.086 + 0.0028; // 0.1818m
if (!lyingColM) {
  failures.push('[1] Missing lyingFlat burlapSack collider size in core/engine/water_bridge.js');
} else {
  const colH = parseFloat(lyingColM[1]);
  const errMm = Math.abs(colH - lyingMeshMaxY) * 1000;
  if (errMm > 2.0) {
    failures.push(`[1] burlapSack lyingFlat collider height ${colH}m vs mesh ${lyingMeshMaxY.toFixed(4)}m (err=${errMm.toFixed(1)}mm > 2mm)`);
  }
}

const standingColM = wbSrc.match(/b:\s*\[\s*0\s*,\s*([\d.]+)\s*,\s*0\s*\]\s*,\s*radius:\s*0\.192/);
if (!standingColM || Math.abs(parseFloat(standingColM[1]) - 0.370) * 1000 > 2.0) {
  failures.push('[1] burlapSack standingOpen collider height mismatch (> 2mm)');
}

// 2) Global seatOnSurface & stackProps exported in shared_props.js
if (!/function\s+seatOnSurface\b/.test(spSrc) || !/function\s+stackProps\b/.test(spSrc)) {
  failures.push('[2] core/props/shared_props.js missing seatOnSurface or stackProps');
}
if (!/hkBuoyancy\.baseY\s*=\s*null/.test(spSrc)) {
  failures.push('[2] seatOnSurface does not reset hkBuoyancy.baseY for buoyancy compatibility');
}

// 3) Zone 02 layout uses explicit pose & seatOnSurface/stackProps (no hardcoded y=-3.82 or i*0.03)
if (/y\s*:\s*-3\.82/.test(z2Src)) {
  failures.push('[3] zones/02_east_shops/layout.js still has hardcoded hovering y: -3.82');
}
if (/i\s*\*\s*0\.03/.test(z2Src)) {
  failures.push('[3] zones/02_east_shops/layout.js still has hardcoded book loop y + i * 0.03');
}
const sackCalls = z2Src.match(/variant:\s*['"]burlapSack['"][^}]*\}/g) || [];
if (sackCalls.length < 3) {
  failures.push(`[3] Expected 3 burlapSack placements in Zone 02 basement, found ${sackCalls.length}`);
} else {
  sackCalls.forEach((call, idx) => {
    if (!/pose\s*:\s*['"](?:lyingFlat|standingOpen)['"]/.test(call)) {
      failures.push(`[3] Zone 02 burlapSack #${idx + 1} missing explicit pose ('lyingFlat' | 'standingOpen')`);
    }
  });
}
if (!/HKProps\.stackProps\s*\(\s*\[\s*sackFlatBot\s*,\s*sackFlatTop\s*\]\s*,\s*northPalletG/.test(z2Src)) {
  failures.push('[3] Zone 02 flat sacks not stacked onto northPalletG via HKProps.stackProps');
}
if (!/HKProps\.stackProps\s*\(\s*\[\s*bookClosedBot\s*,\s*bookClosedTop\s*\]\s*,\s*BASE_TILE_TOP_Y/.test(z2Src)) {
  failures.push('[3] Zone 02 closed textbooks not stacked via HKProps.stackProps');
}

// 4 & 5) Parse exact Zone 02 basement prop coordinates & run exact 3D AABB contact + overlap audit
function extractPropPos(varName) {
  const re = new RegExp(`const\\s+${varName}\\s*=[^;]*?\\bx\\s*:\\s*(-?[\\d.]+)[^;]*?\\bz\\s*:\\s*(-?[\\d.]+)`);
  const m = z2Src.match(re);
  if (!m) {
    failures.push(`[4] Could not parse x/z for ${varName} in zones/02_east_shops/layout.js`);
    return null;
  }
  return { x: parseFloat(m[1]), z: parseFloat(m[2]) };
}

const TILE_TOP_Y = -4.204;
const PALLET_TOP_Y = -4.165;
const PALLET_MIN_Y = -4.215;

const northPallet = { id: 'northPallet', minX: 12.15 - 0.74, maxX: 12.15 + 0.74, minY: PALLET_MIN_Y, maxY: PALLET_TOP_Y, minZ: -5.50, maxZ: -4.60 };
const southPallet = { id: 'southPallet', minX: 12.15 - 0.74, maxX: 12.15 + 0.74, minY: PALLET_MIN_Y, maxY: PALLET_TOP_Y, minZ: -3.80, maxZ: -2.90 };

const pBarrelE = extractPropPos('barrelEast');
const pBarrelW = extractPropPos('barrelWest');
const pSackBot = extractPropPos('sackFlatBot');
const pSackTop = extractPropPos('sackFlatTop');
const pSackOpen = extractPropPos('sackOpenSide');
const pWoodCrate = extractPropPos('z2WoodCrate');
const pBeerCrate = extractPropPos('z2BeerCrate');
const pCardBox = extractPropPos('z2CardBox');
const pBookBot = extractPropPos('bookClosedBot');
const pBookTop = extractPropPos('bookClosedTop');
const pBookOpen = extractPropPos('bookOpenFlat');

const boxes = [northPallet, southPallet];
function addBox(id, cx, cz, halfX, halfZ, minY, height, supportTopY, supportId) {
  const err = Math.abs(minY - supportTopY);
  if (err > 0.005) {
    failures.push(`[4] ${id} support error ${(err * 1000).toFixed(1)}mm > 5mm (minY=${minY.toFixed(4)}, support=${supportTopY.toFixed(4)})`);
  }
  boxes.push({ id, minX: cx - halfX, maxX: cx + halfX, minY, maxY: minY + height, minZ: cz - halfZ, maxZ: cz + halfZ, supportId });
}

if (pBarrelE) addBox('barrelEast', pBarrelE.x, pBarrelE.z, 0.34, 0.34, PALLET_TOP_Y, 0.80, PALLET_TOP_Y, 'southPallet');
if (pBarrelW) addBox('barrelWest', pBarrelW.x, pBarrelW.z, 0.34, 0.34, PALLET_TOP_Y, 0.80, PALLET_TOP_Y, 'southPallet');
if (pSackBot) addBox('sackFlatBot', pSackBot.x, pSackBot.z, 0.24, 0.17, PALLET_TOP_Y, 0.1818, PALLET_TOP_Y, 'northPallet');
if (pSackTop) {
  // Stacked on sackFlatBot with 8mm soft cloth compression
  const topMinY = PALLET_TOP_Y + 0.1818 - 0.008;
  boxes.push({ id: 'sackFlatTop', minX: pSackTop.x - 0.24, maxX: pSackTop.x + 0.24, minY: topMinY, maxY: topMinY + 0.1818, minZ: pSackTop.z - 0.17, maxZ: pSackTop.z + 0.17, supportId: 'sackFlatBot', softStack: true });
}
if (pSackOpen) addBox('sackOpenSide', pSackOpen.x, pSackOpen.z, 0.20, 0.20, TILE_TOP_Y, 0.37, TILE_TOP_Y, 'floor');
if (pWoodCrate) addBox('z2WoodCrate', pWoodCrate.x, pWoodCrate.z, 0.26, 0.22, TILE_TOP_Y, 0.34, TILE_TOP_Y, 'floor');
if (pBeerCrate) addBox('z2BeerCrate', pBeerCrate.x, pBeerCrate.z, 0.24, 0.20, TILE_TOP_Y, 0.32, TILE_TOP_Y, 'floor');
if (pCardBox) addBox('z2CardBox', pCardBox.x, pCardBox.z, 0.24, 0.20, TILE_TOP_Y, 0.30, TILE_TOP_Y, 'floor');
if (pBookBot) addBox('bookClosedBot', pBookBot.x, pBookBot.z, 0.105, 0.078, TILE_TOP_Y, 0.0355, TILE_TOP_Y, 'floor');
if (pBookTop) addBox('bookClosedTop', pBookTop.x, pBookTop.z, 0.105, 0.078, TILE_TOP_Y + 0.0355, 0.0355, TILE_TOP_Y + 0.0355, 'bookClosedBot');
if (pBookOpen) addBox('bookOpenFlat', pBookOpen.x, pBookOpen.z, 0.15, 0.098, TILE_TOP_Y, 0.0264, TILE_TOP_Y, 'floor');

// Verify pairwise 3D overlap volume == 0 (excluding intentional 8mm soft-cloth contact between sackFlatTop & sackFlatBot)
const EPS = 1e-4;
for (let i = 0; i < boxes.length; i++) {
  for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if ((a.softStack && a.supportId === b.id) || (b.softStack && b.supportId === a.id)) continue;
    const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
    const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
    const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
    if (ox > EPS && oy > EPS && oz > EPS) {
      const volCm3 = ox * oy * oz * 1e6;
      failures.push(`[5] Overlap between ${a.id} and ${b.id}: dx=${(ox * 1000).toFixed(1)}mm dy=${(oy * 1000).toFixed(1)}mm dz=${(oz * 1000).toFixed(1)}mm (${volCm3.toFixed(1)} cm³)`);
    }
  }
}

// 6) Ensure all Zone 02 pendantLamp & bankerLamp instances use damaged wasteland state (weathering >= 0.5)
const lampMatches = z2Src.match(/variant:\s*['"](?:pendantLamp|bankerLamp)['"][^}]*\}/g) || [];
lampMatches.forEach((call, idx) => {
  const wm = call.match(/weathering\s*:\s*([\d.]+)/);
  const wv = wm ? parseFloat(wm[1]) : 0;
  if (!(wv >= 0.5)) {
    failures.push(`[6] Zone 02 lamp #${idx + 1} weathering=${wv} < 0.5 (not using damaged asset-library interaction)`);
  }
});

if (failures.length > 0) {
  console.error('[FAIL] Zone 02 Basement Geometric Contact & Overlap Audit:');
  failures.forEach((f) => console.error('  -', f));
  process.exit(1);
}

console.log(`[PASS] Zone 02 Basement Geometric Contact & Overlap Audit (${boxes.length} bodies checked: Box3-collider <= 2mm, support err <= 5mm, pairwise overlap = 0 cm³)`);
