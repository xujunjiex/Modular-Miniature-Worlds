// ============================================================================
// 【全场景公共资产与物理规范中心 · DIORAMA GLOBAL STANDARDS】
// 所有后续新增或精修的水体、小动物资产必须严格调用本区规范接口，禁止各自敷衍手写！
//   1) window.DioramaWaterSpec   — 全场景统一水体规范 v2.0（河道/弹坑/降雨动态积水）
//   2) window.DioramaWildlifeKit — 全场景统一小动物建模与行为规范 v1.0（多部件骨骼+5态AI+天气避雨+交互）
// ============================================================================
window.DioramaWaterSpec = {
  SPEC: Object.freeze({
    version: '2.0',
    renderer: 'native waterSurface() — 24h太阳/晚霞/天光三渲二阶梯反射 + 动态焦散波纹 + 精确岸线泡沫',
    forbid: ['纯色平面贴图', '无动态波纹半透明圆片', '双层重叠水体接缝'],
    rainAccumulation: {
      stateSource: 'WorldState.puddleDepth (0..1)',
      fillDurationSec: { storm: 4.5, rain: 7.5, sunshower: 9.5 },
      evaporateDurationSec: { clear: 12.0 },
      behavior: '晴天干涸露底(暗泥洼+鹅卵石)，雨天自凹坑中心由内向外自然漫延扩张并抬升微水位'
    },
    riverContinuity: '主河道与东延河道必须共用单一连续水面网格与统一 riverUniforms，严禁拼接缝'
  }),
  pools: [],
  createStandardPool(poly, baseY, kind = 'pond', opts = {}) {
    const wMesh = waterSurface(poly, baseY, kind);
    const rec = { mesh: wMesh, baseY, kind, rainAccum: !!opts.rainAccum };
    this.pools.push(rec);
    if (opts.rainAccum) {
      let cx = 0, cz = 0;
      for (const [px, pz] of poly) { cx += px; cz += pz; }
      cx /= poly.length; cz /= poly.length;
      wMesh.geometry.translate(-cx, 0, -cz);
      wMesh.position.set(cx, baseY, cz);
      wMesh.visible = false;
      animators.push(() => {
        const d = (typeof WorldState !== 'undefined' && typeof WorldState.puddleDepth === 'number') ? WorldState.puddleDepth : 0;
        const active = d > 0.015;
        wMesh.visible = active;
        if (active) {
          const sc = 0.28 + 0.72 * Math.sqrt(d);
          wMesh.scale.set(sc, 1, sc);
          wMesh.position.y = baseY - 0.014 * (1 - d);
        }
      });
    }
    return wMesh;
  }
};

// 【全场景小动物动作库 1:1 代码映射 · DIORAMA_ACTION_LIBRARY (对应 wildlife_action_library.md)】
