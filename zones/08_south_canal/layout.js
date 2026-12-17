(function build_08_south_canal() {
  'use strict';
  const BOUNDS = { x: [-7.25, 19.50], z: [18.00, 32.00] };
  const zoneRoot = group(world, 0, 0, 0, '南侧运河废墟_静态');
  const zoneDyn = group(world, 0, 0, 0, '南侧运河废墟_动态');
  staticRoots.push(zoneRoot);

  // 1) 标准微缩剖面基底与主街标高地面（对齐 streetY = 0.055, baseY = -4.75）
  box(zoneRoot, M.base, 6.12, -4.575, 25.00, 26.75, 0.35, 14.00, true);
  box(zoneRoot, M.soil, 6.12, -2.21, 25.00, 26.35, 4.38, 13.60, false);
  box(zoneRoot, M.asphalt, 6.12, 0.0, 25.00, 26.75, 0.11, 14.00, true);

  // 2) 通过 HikarizakaZoneAPI 注册第一人称漫游范围、地面高度与碰撞体（同时同步至 Physics3D 与 HK.Collide）
  if (window.HikarizakaZoneAPI) {
    HikarizakaZoneAPI.registerWalkBounds(BOUNDS);
    HikarizakaZoneAPI.registerFloorHeight(BOUNDS, (x, z, curY) => 0.08);
    // 示例：HikarizakaZoneAPI.registerStaticBoxes([{ x0: ..., x1: ..., y0: 0, y1: 3.2, z0: ..., z1: ... }]);
    // 示例：HikarizakaZoneAPI.registerSnowShelter({ x0: ..., x1: ..., y0: 0, y1: 3.5, z0: ..., z1: ... });
    // 示例：HikarizakaZoneAPI.onWildlifeReady(({ HK, wildlifeRoot, EnvState, hitMeshes, dynamicAgents, HKAnimalCtx }) => { ... });
  }

  // TODO: 在此 IIFE 内继续扩建「南侧运河废墟」的昭和废土建筑、道具、植被、碰撞体、交互与本区专属小动物
  // 严禁在 IIFE 外声明顶层 const/let/var/function，严禁添加夜晚人类供电照明！
})();
