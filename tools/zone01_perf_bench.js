/**
 * tools/zone01_perf_bench.js — 光坂町 1 区运行态性能诊断 + 单变量 A/B 原型实验脚本
 *
 * 使用方法（在已打开的 1 区浏览器页面按 F12 打开 Console，粘贴运行即可，约 8 秒出完整报告）：
 *   fetch('/tools/zone01_perf_bench.js').then(r => r.text()).then(eval);
 *
 * 全程非破坏性：每个 A/B 实验测完 120 帧后自动还原场景状态，并输出 Markdown 对比表至 Console。
 */
(async function runZone01PerfBench() {
  'use strict';
  const _scene = (typeof scene !== 'undefined' && scene) ? scene : window.scene;
  const _renderer = (typeof renderer !== 'undefined' && renderer) ? renderer : window.renderer;
  const _T = (typeof T !== 'undefined' && T) ? T : (window.THREE || window.T);

  if (!_scene || !_renderer || !_T) {
    console.error('[Z01Bench] 未找到全局 scene / renderer / THREE，请在 1 区预览页面运行。');
    return;
  }

  // 1) 源码加载来源核验（判断是 dev_server 实时源码还是静态导出 HTML）
  const liveScripts = Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src'));
  const isLiveDev = liveScripts.some(s => s && s.includes('/zones/01_core_street/layout.js'));
  console.log(`[Z01Bench] 运行模式: ${isLiveDev ? 'dev_server 实时多文件源码 (所改即所得)' : '静态打包 HTML (注意确认是否已重新导出 dist/)'}`);

  // 辅助：查找所属资产族
  function classifyMesh(m) {
    let cur = m;
    while (cur) {
      const pt = cur.userData && cur.userData.propType;
      if (pt === 'foliage_erosion/groundFlora') return 'groundFlora';
      if (pt === 'foliage_erosion/wallVinesAndIvy') return 'wallVinesAndIvy';
      if (pt === 'foliage_erosion/riverbankProps') return 'riverbankProps';
      if (pt) return '街景硬体(HKProps)';
      if (cur.name === 'vegetation') return '巨榕/主植被';
      if (cur.name === 'streetObjects') return '街景硬体(其他)';
      if (cur.name === 'ground') return '地形与水体';
      cur = cur.parent;
    }
    return '其他';
  }

  function countTris(geo) {
    if (!geo) return 0;
    if (geo.index) return Math.round(geo.index.count / 3);
    const pos = geo.attributes && geo.attributes.position;
    return pos ? Math.round(pos.count / 3) : 0;
  }

  function snapshotSceneBreakdown() {
    const buckets = {};
    const ensure = (k) => {
      if (!buckets[k]) buckets[k] = { meshes: 0, tris: 0, mats: new Set(), castShadow: 0, customDepth: 0, alphaTest: 0 };
      return buckets[k];
    };
    _scene.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      const b = ensure(classifyMesh(obj));
      b.meshes += 1;
      b.tris += countTris(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let hasAT = false;
      for (const mt of mats) {
        if (!mt) continue;
        b.mats.add(mt.uuid);
        if (mt.alphaTest > 0) hasAT = true;
      }
      if (obj.castShadow) b.castShadow += 1;
      if (obj.customDepthMaterial) b.customDepth += 1;
      if (hasAT) b.alphaTest += 1;
    });
    const out = {};
    for (const [k, v] of Object.entries(buckets)) {
      out[k] = {
        meshes: v.meshes,
        tris: v.tris,
        uniqueMats: v.mats.size,
        castShadow: v.castShadow,
        customDepth: v.customDepth,
        alphaTest: v.alphaTest,
      };
    }
    return out;
  }

  function measureFrames(frameCount = 120, warmup = 15) {
    return new Promise((resolve) => {
      const dts = [];
      let last = performance.now();
      let n = 0;
      function tick(now) {
        const dt = now - last;
        last = now;
        if (n >= warmup) dts.push(dt);
        n++;
        if (dts.length >= frameCount) {
          const sorted = dts.slice().sort((a, b) => a - b);
          const p50 = sorted[Math.floor(sorted.length * 0.50)];
          const p95 = sorted[Math.floor(sorted.length * 0.95)];
          const avg = dts.reduce((s, x) => s + x, 0) / dts.length;
          resolve({
            p50Ms: +p50.toFixed(2),
            p95Ms: +p95.toFixed(2),
            avgFps: +(1000 / Math.max(0.1, avg)).toFixed(1),
            calls: _renderer.info.render.calls,
            triangles: _renderer.info.render.triangles,
            geometries: _renderer.info.memory.geometries,
            textures: _renderer.info.memory.textures,
            programs: _renderer.info.programs ? _renderer.info.programs.length : -1,
          });
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  // 收集目标植被 Mesh（groundFlora + wallVinesAndIvy）
  const floraMeshes = [];
  _scene.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    const cat = classifyMesh(obj);
    if (cat === 'groundFlora' || cat === 'wallVinesAndIvy') {
      floraMeshes.push({ mesh: obj, cat });
    }
  });

  console.log(`[Z01Bench] 开始采集基线（120 帧）... 目标植被 Mesh 数: ${floraMeshes.length}`);
  const breakdown = snapshotSceneBreakdown();
  console.table(breakdown);
  const baseline = await measureFrames(120, 20);
  console.log('[Z01Bench] Baseline:', baseline);

  // ==================== 实验 A：关闭小型地被与藤蔓的 castShadow + customDepthMaterial ====================
  const savedA = floraMeshes.map(({ mesh }) => ({
    mesh,
    castShadow: mesh.castShadow,
    customDepthMaterial: mesh.customDepthMaterial,
  }));
  for (const s of savedA) {
    s.mesh.castShadow = false;
    s.mesh.customDepthMaterial = undefined;
  }
  const expA = await measureFrames(120, 15);
  console.log('[Z01Bench] Exp A (关闭小植被阴影与自定义深度材质):', expA);
  for (const s of savedA) {
    s.mesh.castShadow = s.castShadow;
    s.mesh.customDepthMaterial = s.customDepthMaterial;
  }

  // ==================== 实验 B：按同 Material 跨实例合批 BufferGeometry ====================
  function buildBatchedGroup(disableShadow) {
    _scene.updateMatrixWorld(true);
    const groupsByMat = new Map();
    const hidden = [];
    for (const { mesh } of floraMeshes) {
      if (!mesh.geometry || !mesh.material || Array.isArray(mesh.material)) continue;
      const g = mesh.geometry;
      const pos = g.attributes && g.attributes.position;
      if (!pos) continue;
      const key = mesh.material.uuid + '|' + (g.attributes.uv ? 'uv' : '') + '|' + (g.attributes.color ? 'c' : '') + '|' + (g.attributes.aSway ? 'sw' : '') + '|' + (g.attributes.aPivot ? 'pv' : '') + '|' + (g.attributes.aDrop ? 'dr' : '');
      if (!groupsByMat.has(key)) {
        groupsByMat.set(key, {
          mat: mesh.material,
          depthMat: disableShadow ? undefined : mesh.customDepthMaterial,
          castShadow: disableShadow ? false : mesh.castShadow,
          items: [],
        });
      }
      groupsByMat.get(key).items.push(mesh);
      hidden.push(mesh);
    }

    const batchRoot = new _T.Group();
    batchRoot.name = '__Z01_PERF_BATCH_PROTOTYPE';
    const vTmp = new _T.Vector3();
    const nTmp = new _T.Vector3();
    const nMat = new _T.Matrix3();

    for (const grp of groupsByMat.values()) {
      const sample = grp.items[0].geometry;
      const hasNorm = !!sample.attributes.normal;
      const hasUv = !!sample.attributes.uv;
      const hasCol = !!sample.attributes.color;
      const hasSway = !!sample.attributes.aSway;
      const hasPivot = !!sample.attributes.aPivot;
      const hasDrop = !!sample.attributes.aDrop;

      const posArr = [], normArr = [], uvArr = [], colArr = [], swayArr = [], pivotArr = [], dropArr = [], idxArr = [];
      let vOffset = 0;

      for (const m of grp.items) {
        const g = m.geometry;
        const p = g.attributes.position;
        const n = hasNorm ? g.attributes.normal : null;
        const uv = hasUv ? g.attributes.uv : null;
        const col = hasCol ? g.attributes.color : null;
        const sw = hasSway ? g.attributes.aSway : null;
        const pv = hasPivot ? g.attributes.aPivot : null;
        const dr = hasDrop ? g.attributes.aDrop : null;
        nMat.getNormalMatrix(m.matrixWorld);

        for (let i = 0; i < p.count; i++) {
          vTmp.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
          posArr.push(vTmp.x, vTmp.y, vTmp.z);
          if (n) { nTmp.fromBufferAttribute(n, i).applyMatrix3(nMat).normalize(); normArr.push(nTmp.x, nTmp.y, nTmp.z); }
          if (uv) uvArr.push(uv.getX(i), uv.getY(i));
          if (col) colArr.push(col.getX(i), col.getY(i), col.getZ(i));
          if (sw) swayArr.push(sw.getX(i), sw.getY(i), sw.getZ(i));
          if (pv) { vTmp.fromBufferAttribute(pv, i).applyMatrix4(m.matrixWorld); pivotArr.push(vTmp.x, vTmp.y, vTmp.z); }
          if (dr) dropArr.push(dr.getX(i), dr.getY(i), dr.getZ(i));
        }
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) idxArr.push(vOffset + g.index.getX(i));
        } else {
          for (let i = 0; i < p.count; i++) idxArr.push(vOffset + i);
        }
        vOffset += p.count;
      }

      const mg = new _T.BufferGeometry();
      mg.setAttribute('position', new _T.Float32BufferAttribute(posArr, 3));
      if (hasNorm) mg.setAttribute('normal', new _T.Float32BufferAttribute(normArr, 3));
      if (hasUv) mg.setAttribute('uv', new _T.Float32BufferAttribute(uvArr, 2));
      if (hasCol) mg.setAttribute('color', new _T.Float32BufferAttribute(colArr, 3));
      if (hasSway) mg.setAttribute('aSway', new _T.Float32BufferAttribute(swayArr, 3));
      if (hasPivot) mg.setAttribute('aPivot', new _T.Float32BufferAttribute(pivotArr, 3));
      if (hasDrop) mg.setAttribute('aDrop', new _T.Float32BufferAttribute(dropArr, 3));
      mg.setIndex(idxArr);

      const bm = new _T.Mesh(mg, grp.mat);
      bm.castShadow = grp.castShadow;
      bm.receiveShadow = true;
      if (grp.depthMat) bm.customDepthMaterial = grp.depthMat;
      batchRoot.add(bm);
    }

    for (const m of hidden) m.visible = false;
    _scene.add(batchRoot);
    return {
      batchCount: batchRoot.children.length,
      restore: () => {
        _scene.remove(batchRoot);
        batchRoot.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
        for (const m of hidden) m.visible = true;
      },
    };
  }

  const batchB = buildBatchedGroup(false);
  const expB = await measureFrames(120, 15);
  console.log(`[Z01Bench] Exp B (跨实例几何合批 -> ${batchB.batchCount} 个合批 Mesh):`, expB);
  batchB.restore();

  // ==================== 实验 C：关闭地被 alphaTest 隔离 Early-Z 过绘制成本 ====================
  const savedAT = [];
  const seenAT = new Set();
  for (const { mesh } of floraMeshes) {
    const mt = mesh.material;
    if (mt && !Array.isArray(mt) && mt.alphaTest > 0 && !seenAT.has(mt.uuid)) {
      seenAT.add(mt.uuid);
      savedAT.push({ mat: mt, alphaTest: mt.alphaTest });
      mt.alphaTest = 0;
      mt.needsUpdate = true;
    }
  }
  const expC = await measureFrames(120, 15);
  console.log('[Z01Bench] Exp C (关闭 alphaTest 隔离 Early-Z 过绘制):', expC);
  for (const s of savedAT) {
    s.mat.alphaTest = s.alphaTest;
    s.mat.needsUpdate = true;
  }

  // ==================== 实验 A+B 组合原型 ====================
  const batchAB = buildBatchedGroup(true);
  const expAB = await measureFrames(120, 15);
  console.log(`[Z01Bench] Exp A+B (去阴影 + 跨实例几何合批 -> ${batchAB.batchCount} 个合批 Mesh):`, expAB);
  batchAB.restore();

  const summary = {
    Baseline: baseline,
    'ExpA_去小植被阴影': expA,
    'ExpB_植被合批': expB,
    'ExpC_去alphaTest对照': expC,
    'ExpAB_去阴影+合批': expAB,
  };
  console.table(summary);

  const md = [
    '| 实验项 | Draw Calls | Triangles | Programs | P50 (ms) | P95 (ms) | Avg FPS |',
    '| :--- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...Object.entries(summary).map(([k, v]) => `| ${k} | ${v.calls} | ${v.triangles} | ${v.programs} | ${v.p50Ms} | ${v.p95Ms} | ${v.avgFps} |`),
  ].join('\n');
  console.log('\n===== 复制以下实测表发回给 Gemini =====\n' + md + '\n');
  window.__Z01_BENCH_REPORT = { isLiveDev, breakdown, summary, markdown: md };
  return window.__Z01_BENCH_REPORT;
})();
