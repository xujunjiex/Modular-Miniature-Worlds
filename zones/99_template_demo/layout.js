// ============================================================================
// Zones 99_template_demo — 零核心改动无限扩展模板（约 70 行教学样板）
// ----------------------------------------------------------------------------
// 新建区块只需复制本目录为 zones/<新ID>/，改 zone.meta.json 的 id/num/bounds，
// 在下方 IIFE 内用 HKProps.build* 摆放公共资产即可。
// 规则：
//   1) 严格 IIFE，禁止顶层 const/let/var/function 泄漏全局；
//   2) 地面/低墙等建筑外壳用 HKRuntime.zoneAssembly.registerStaticBox 自注册精确静态盒；
//   3) 所有道具统一调用 HKProps 原版资产（碰撞体 100% 自声明，禁止私写重复道具）；
//   4) templateOnly=true 的示例区会被 tools/merge.py 自动跳过，不进入 8 区主世界。
// ============================================================================
(() => {
  'use strict';

  const BOUNDS = { x: [-6, 6], z: [-6, 6] };
  const zoneRoot = group(world, 0, 0, 0, '99模板演示区_静态');

  // 1) 唯一地面石板（x/z -6..6，顶面 y=0.08）
  box(zoneRoot, M.slab, 0, 0.0, 0, 12, 0.16, 12, true);

  // 2) 唯一低墙（x -4..1，z -4.5，y 0.08..1.28）+ 精确静态碰撞盒自注册
  box(zoneRoot, M.concrete, -1.5, 0.68, -4.5, 5.0, 1.2, 0.25, true);
  const wallBox = { x0: -4.0, x1: 1.0, y0: 0.08, y1: 1.28, z0: -4.625, z1: -4.375 };
  const shellStaticBoxes = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes))
    ? window.Physics3D.staticBoxes : null;
  if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.registerStaticBox === 'function' && shellStaticBoxes) {
    window.HKRuntime.zoneAssembly.registerStaticBox(shellStaticBoxes, wallBox, { role: 'arch_wall' });
  } else if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBoxes === 'function') {
    window.HikarizakaZoneAPI.registerStaticBoxes([wallBox]);
  }

  // 3) 区块地面高程 / 漫游边界示例（按需保留即可）
  if (window.HikarizakaZoneAPI) {
    if (typeof window.HikarizakaZoneAPI.registerWalkBounds === 'function') window.HikarizakaZoneAPI.registerWalkBounds(BOUNDS);
    if (typeof window.HikarizakaZoneAPI.registerFloorHeight === 'function') window.HikarizakaZoneAPI.registerFloorHeight(BOUNDS, () => 0.08);
  }

  // 4) 4 个 HKProps 原版资产 + 2 株地面植被（全部自带显式多图元碰撞体）
  HKProps.buildPhoneBooth(zoneRoot, {
    variant: 'greenGlass', x: -3.2, y: 0.08, z: 1.8, ry: Math.PI * 0.5,
    seed: 901, weathering: 0.42, openAmount: 0.18, name: '模板公用电话亭',
  });
  HKProps.buildParkBench(zoneRoot, {
    variant: 'concreteBase', damageMode: 'intact', x: 1.9, y: 0.08, z: 2.4, ry: Math.PI,
    seed: 902, weathering: 0.40, name: '模板公园长椅',
  });
  HKProps.buildStreetPost(zoneRoot, {
    variant: 'streetLamp', x: 3.8, y: 0.08, z: -1.5, ry: -0.45,
    seed: 903, weathering: 0.35, name: '模板街灯立柱',
  });
  HKProps.buildUtilityBins(zoneRoot, {
    variant: 'trashBin', x: -0.4, y: 0.08, z: 3.2, ry: 0.25,
    seed: 904, weathering: 0.50, openAmount: 0, name: '模板铁皮垃圾桶',
  });
  HKProps.buildGroundFlora(zoneRoot, {
    variant: 'dandelion', x: -5.2, y: 0.08, z: -2.5, ry: 0.7,
    seed: 905, weathering: 0.40,
  });
  HKProps.buildGroundFlora(zoneRoot, {
    variant: 'grassTuft', x: 4.4, y: 0.08, z: 3.6, ry: 1.9,
    seed: 906, weathering: 0.42,
  });
})();
