// ============================================================================
// [MERGED EXTENSION D] 零侵入右侧「📍 主场景坐标 & 🔗 双向组件依赖」透视卡片
// ============================================================================
(function installAssetMetaInspector() {
  if (!window.HIKARI_PROP_STUDIO_MODE) return;

  let _manifestIndex = null;
  let _usedByIndex = null;

  function buildIndexes() {
    if (_manifestIndex) return;
    _manifestIndex = Object.create(null);
    _usedByIndex = Object.create(null);
    const el = document.getElementById('slot-prop-manifest');
    if (!el) return;
    try {
      const packs = JSON.parse(el.textContent);
      for (const p of packs) {
        for (const it of (p.items || [])) {
          _manifestIndex[it.id] = { ...it, packId: p.id, packLabel: p.label };
          if (Array.isArray(it.uses)) {
            for (const u of it.uses) {
              if (!u || !u.id || u.id === 'HKProps.Water') continue;
              if (!_usedByIndex[u.id]) _usedByIndex[u.id] = [];
              _usedByIndex[u.id].push({ id: it.id, label: it.label, count: u.count, role: u.role });
            }
          }
        }
      }
    } catch (e) {
      console.warn('[HKMetaInspector] manifest parse error:', e);
    }
  }

  function jumpToPropById(targetId) {
    const meta = _manifestIndex && _manifestIndex[targetId];
    if (!meta) return;
    // 在左侧目录中匹配目标条目并触发点击
    const items = Array.from(document.querySelectorAll('#packList .prop-item, #packList .item'));
    const hit = items.find(el => {
      const txt = (el.textContent || '').trim();
      return (el.dataset && (el.dataset.i === targetId || el.dataset.prop === targetId || el.dataset.id === targetId)) || txt.includes(meta.label);
    });
    if (hit) {
      hit.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      hit.click();
    }
  }

  function renderMetaCard() {
    buildIndexes();
    const insBody = document.getElementById('insBody');
    if (!insBody) return;
    // 从只读 UI 渲染的「来源: packId/propId」精确识别当前选中资产
    const txt = insBody.textContent || '';
    const m = txt.match(/来源[:：]\s*[a-zA-Z0-9_]+\/([a-zA-Z0-9_]+)/);
    if (!m) return;
    const propId = m[1];
    const meta = _manifestIndex[propId];
    if (!meta) return;

    const existing = document.getElementById('hkMetaCard');
    if (existing && existing.dataset.propId === propId) return;
    if (existing) existing.remove();

    const tierInfo = meta.tier === 'atomic'
      ? { badge: '🔩 可复用小组件 (atomic)', bg: 'rgba(56,142,120,0.14)', bd: 'rgba(56,142,120,0.38)', col: '#226b58' }
      : meta.tier === 'assembly'
      ? { badge: '🧩 大型组合资产组 (assembly)', bg: 'rgba(184,110,42,0.14)', bd: 'rgba(184,110,42,0.42)', col: '#8f4d14' }
      : { badge: '📦 场景主题单体 (prop)', bg: 'rgba(78,108,142,0.12)', bd: 'rgba(78,108,142,0.34)', col: '#2f4e73' };

    if (!document.getElementById('hkMetaCardStyle')) {
      const st = document.createElement('style');
      st.id = 'hkMetaCardStyle';
      st.textContent = `
        #hkMetaCard { margin-top:10px;padding:9px 10px;border-radius:10px;background:rgba(248,244,232,0.72);border:1px solid rgba(110,125,115,0.22);color:#2b312d;font-size:11px;line-height:1.45; }
        #hkMetaCard .hk-meta-row { padding:5px 7px;margin-bottom:4px;border-radius:7px;background:rgba(255,255,255,0.58);border:1px solid rgba(110,125,115,0.16);color:#2b312d; }
        #hkMetaCard .hk-meta-coord { font-family:monospace;font-size:10.5px;color:#2c5e56; }
        body.night #hkMetaCard { background:rgba(20,28,36,0.88);border-color:rgba(120,165,185,0.28);color:#dce6ec; }
        body.night #hkMetaCard .hk-meta-row { background:rgba(30,42,54,0.84);border-color:rgba(120,165,185,0.22);color:#e2ecf2; }
        body.night #hkMetaCard .hk-meta-coord { color:#7ee0c8; }
        body.night #hkMetaCard .hk-meta-badge { background:rgba(70,118,162,0.28) !important;border-color:rgba(125,175,220,0.45) !important;color:#b8dcff !important; }
      `;
      document.head.appendChild(st);
    }
    const card = document.createElement('div');
    card.id = 'hkMetaCard';
    card.dataset.propId = propId;

    // 1) 层级徽章 + 所属分类包
    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:7px;flex-wrap:wrap;';
    hdr.innerHTML = `<span class="hk-meta-badge" style="padding:2px 7px;border-radius:99px;font-weight:700;font-size:10.5px;background:${tierInfo.bg};border:1px solid ${tierInfo.bd};color:${tierInfo.col};">${tierInfo.badge}</span>`
      + `<span style="opacity:.72;font-size:10px;">${meta.packLabel || meta.packId}</span>`;
    card.appendChild(hdr);

    // 2) 主场景应用坐标
    if (Array.isArray(meta.placements) && meta.placements.length > 0) {
      const pSec = document.createElement('div');
      pSec.style.cssText = 'margin-bottom:7px;';
      const pTitle = document.createElement('div');
      pTitle.style.cssText = 'font-weight:700;margin-bottom:4px;font-size:11px;';
      pTitle.textContent = '📍 主场景落位坐标（光坂町）';
      pSec.appendChild(pTitle);

      meta.placements.forEach((pl) => {
        const row = document.createElement('div');
        row.className = 'hk-meta-row';
        const posStr = pl.pos ? `(${pl.pos[0].toFixed(2)}, ${pl.pos[1].toFixed(2)}, ${pl.pos[2].toFixed(2)})` : '';
        const rotStr = typeof pl.rotY === 'number' ? ` · ry=${pl.rotY.toFixed(2)}` : '';
        row.innerHTML = `<div style="font-weight:700;font-size:10.5px;">${pl.zone || '光坂町主场景'}</div>`
          + `<div class="hk-meta-coord">${posStr}${rotStr}</div>`
          + (pl.note ? `<div style="font-size:10px;opacity:.78;margin-top:2px;">${pl.note}</div>` : '');

        // 一键复制带真实坐标的主场景调用代码
        const fnName = meta.fnName || (meta.fn ? meta.fn.replace(/^HKProps\./, '').replace(/\(.*$/, '') : '');
        if (fnName && pl.pos) {
          const cpBtn = document.createElement('button');
          cpBtn.type = 'button';
          cpBtn.className = 'btn';
          cpBtn.style.cssText = 'margin-top:4px;padding:2px 7px;font-size:10px;';
          cpBtn.textContent = '📋 复制此坐标调用代码';
          cpBtn.addEventListener('click', () => {
            const vStr = pl.variant || (meta.variants && meta.variants[0]) || 'default';
            const snippet = `HKProps.${fnName}(zoneRoot, { x: ${pl.pos[0]}, y: ${pl.pos[1]}, z: ${pl.pos[2]}, ry: ${pl.rotY || 0}, variant: '${vStr}', seed: 101, weathering: 0.38 });`;
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(snippet).catch(() => {});
            }
            cpBtn.textContent = '✅ 已复制坐标代码';
            setTimeout(() => { cpBtn.textContent = '📋 复制此坐标调用代码'; }, 1400);
          });
          row.appendChild(cpBtn);
        }
        pSec.appendChild(row);
      });
      card.appendChild(pSec);
    }

    // 3) 包含 / 复用的小组件 (uses)
    if (Array.isArray(meta.uses) && meta.uses.length > 0) {
      const uSec = document.createElement('div');
      uSec.style.cssText = 'margin-bottom:7px;';
      uSec.innerHTML = '<div style="font-weight:700;margin-bottom:4px;font-size:11px;">🧩 内部复用组件（点击跳转预览）</div>';
      meta.uses.forEach((u) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:6px;padding:4px 6px;margin-bottom:3px;border-radius:6px;background:rgba(255,255,255,0.52);border:1px solid rgba(110,125,115,0.16);';
        const targetMeta = _manifestIndex[u.id];
        const left = document.createElement('div');
        left.style.cssText = 'flex:1;min-width:0;';
        const nameTxt = targetMeta ? targetMeta.label : u.id;
        left.innerHTML = `<div style="font-weight:700;font-size:10.5px;">${nameTxt} <span style="font-family:monospace;opacity:.75;">×${u.count || 1}</span></div>`
          + `<div style="font-size:10px;opacity:.78;">${u.variant ? '[' + u.variant + '] ' : ''}${u.role || ''}</div>`;
        row.appendChild(left);
        if (targetMeta) {
          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'btn';
          goBtn.style.cssText = 'padding:2px 6px;font-size:10px;white-space:nowrap;';
          goBtn.dataset.jumpId = u.id;
          goBtn.textContent = '查看 →';
          goBtn.addEventListener('click', () => jumpToPropById(u.id));
          row.appendChild(goBtn);
        }
        uSec.appendChild(row);
      });
      card.appendChild(uSec);
    }

    // 4) 被哪些上层资产复用 (usedBy)
    const usedBy = _usedByIndex[propId];
    if (Array.isArray(usedBy) && usedBy.length > 0) {
      const rSec = document.createElement('div');
      rSec.innerHTML = '<div style="font-weight:700;margin-bottom:4px;font-size:11px;">🔗 被以下上层资产复用（点击跳转）</div>';
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
      usedBy.forEach((pRef) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn';
        chip.style.cssText = 'padding:3px 7px;font-size:10.5px;';
        chip.dataset.jumpId = pRef.id;
        chip.textContent = `↗ ${pRef.label}`;
        chip.title = pRef.role || '';
        chip.addEventListener('click', () => jumpToPropById(pRef.id));
        wrap.appendChild(chip);
      });
      rSec.appendChild(wrap);
      card.appendChild(rSec);
    }

    insBody.appendChild(card);
  }

  function startObserver() {
    const insBody = document.getElementById('insBody');
    if (!insBody) return;
    let timer = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(renderMetaCard, 30);
    };
    const obs = new MutationObserver(schedule);
    obs.observe(insBody, { childList: true, subtree: true, characterData: true });
    schedule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver);
  else startObserver();
})();


// ============================================================================
// [MERGED EXTENSION E] 紧凑工坊 UI + 智能正交相机自动构图（零侵入只读内核）
// ============================================================================
(function installHKCompactUIAndAutoFrame() {
  'use strict';

  // 1) 注入紧凑化两侧面板与工具栏样式（不改只读 <style> 任何字节）
  function injectCompactStyles() {
    if (document.getElementById('hkCompactStudioStyle')) return;
    const style = document.createElement('style');
    style.id = 'hkCompactStudioStyle';
    style.textContent = `
      #viewport canvas { display: block; width: 100% !important; height: 100% !important; }
      #sidebar {
        top: 8px; left: 8px; bottom: 8px; width: 224px; border-radius: 10px;
      }
      #inspector {
        top: 44px; right: 8px; width: 232px; max-height: calc(100vh - 54px); border-radius: 10px;
      }
      .hd { padding: 6px 9px; gap: 5px; }
      .hd h1, .hd h2 { font-size: 11.5px; }
      .badge { font-size: 9.5px; padding: 1px 6px; }
      .nav-bar { padding: 4px 6px; gap: 3px; flex-wrap: nowrap; }
      .nav-bar .row { flex-wrap: nowrap; gap: 3px; }
      .nav-bar .btn { padding: 2px 4px; font-size: 9.5px; border-radius: 5px; }
      #navIdx { font-size: 9.5px !important; min-width: 28px !important; }
      .row { gap: 4px; }
      .btn { padding: 3px 6px; border-radius: 6px; font-size: 10.5px; }
      .ins-body .btn { white-space: normal; line-height: 1.25; text-align: center; }
      .packlist { padding: 6px 6px 8px; gap: 4px; scrollbar-width: thin; }
      .pack { border-radius: 7px; }
      .pack-h { padding: 4px 7px; font-size: 10.5px; gap: 4px; }
      .pack-l { padding: 3px 4px; gap: 2px; }
      .item { padding: 4px 6px; border-radius: 5px; font-size: 10.5px; line-height: 1.28; gap: 4px; }
      .item-tag { font-size: 9px; padding: 1px 4px; }
      .foot { padding: 6px 7px; gap: 4px; }
      .ins-body { padding: 7px 8px 9px; gap: 7px; scrollbar-width: thin; }
      .lbl { font-size: 10px; margin-bottom: 3px; }
      .chips { gap: 3px; }
      .chip { padding: 2px 6px; font-size: 10px; }
      .inp { padding: 3px 5px; font-size: 10.5px; width: 62px; }
      .code { font-size: 9.5px; line-height: 1.38; padding: 5px 6px; }
      .log { font-size: 9.5px; padding: 5px 6px; }
      #envBar {
        top: 8px; right: 8px; gap: 4px; padding: 4px 6px; border-radius: 9px;
      }
      #envBar .btn { padding: 2px 6px; font-size: 10px; }
      #weatherBar {
        bottom: 28px; left: 240px; right: 248px;
      }
      #weatherBar .wx-inner {
        padding: 3px 5px; gap: 3px; border-radius: 8px;
      }
      #weatherBar .btn { padding: 2px 5px; font-size: 10px; border-radius: 5px; }
      #hint {
        bottom: 6px; padding: 3px 10px; font-size: 10px;
      }
      #hkMetaCard {
        margin-top: 6px !important; padding: 6px 7px !important;
        border-radius: 8px !important; font-size: 10px !important; line-height: 1.36 !important;
      }
      .packlist::-webkit-scrollbar, .ins-body::-webkit-scrollbar { width: 4px; }
      .packlist::-webkit-scrollbar-thumb, .ins-body::-webkit-scrollbar-thumb {
        background: rgba(52,72,66,0.28); border-radius: 4px;
      }
      body.night .packlist::-webkit-scrollbar-thumb, body.night .ins-body::-webkit-scrollbar-thumb {
        background: rgba(155,212,200,0.28);
      }
      @media (max-width: 1100px) {
        #sidebar { width: 196px; }
        #inspector { width: 204px; }
        #weatherBar { left: 208px; right: 216px; }
        #hint { max-width: calc(100vw - 430px); }
      }
    `;
    document.head.appendChild(style);
  }
  injectCompactStyles();

  // 2) 智能正交相机自动构图：按 8 角点投影 + 安全视口精准适配极小/中型/大型资产
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP || typeof HKP.buildById !== 'function') return;

  // 0) 规范 04 §1.2：升级 attachElectronicFX，完整保留 quickButtons 独立交互按钮与 hitCtx.tag 部位热区直触！
  // 0a) 规范 01 §2.2：全局水柱流管材质强制 FrontSide 单面渲染（彻底杜绝双面透明网格重叠条纹伪影！）
  if (HKP.Water && typeof HKP.Water.createFlowMaterial === 'function' && !HKP.Water.createFlowMaterial.__hkFrontSidePatched) {
    const _origCreateFlow = HKP.Water.createFlowMaterial.bind(HKP.Water);
    HKP.Water.createFlowMaterial = function patchedCreateFlowMaterial(opts) {
      const m = _origCreateFlow(opts);
      if (m) m.side = T.FrontSide;
      return m;
    };
    HKP.Water.createFlowMaterial.__hkFrontSidePatched = true;
  }

  if (typeof HKP.attachElectronicFX === 'function' && !HKP.attachElectronicFX.__hkTagPatched) {
    HKP.attachElectronicFX = function patchedAttachElectronicFX(root, spec) {
      const apiCtrl = {
        id: spec.id || 'electronic',
        label: spec.label || '交互控制',
        quickButtons: Array.isArray(spec.quickButtons) ? spec.quickButtons : [],
        clickCount: 0,
        state: spec.initialState || 'idle',
        statusText: spec.initialStatus || '待机（请点击对应部位或下方专属按钮）',
        audioHint: spec.initialAudio || 'none',
        trigger(hitCtx) {
          this.clickCount++;
          const ctx = (typeof hitCtx === 'string') ? { tag: hitCtx } : (hitCtx || null);
          const prevStatus = this.statusText;
          if (typeof spec.onTrigger === 'function') spec.onTrigger(this, ctx);
          if (typeof spec.onInteract === 'function') {
            spec.onInteract(ctx || {}, this);
            if (this.statusText === prevStatus || (this.statusText && this.statusText.includes('待机'))) {
              this.state = 'active';
              const tag = (ctx && ctx.tag) || '';
              if (spec.id === 'parkSwing') {
                this.statusText = tag === 'rightSwing' ? '右秋千单摆摆动中' : '左秋千单摆摆动中';
              } else if (spec.id === 'stoneLantern') {
                this.statusText = (this.clickCount % 2 === 1) ? '火袋烛火已点亮' : '火袋烛火已熄灭';
              } else if (spec.id === 'emaRack') {
                this.statusText = '穿堂风拂过 · 绘马木牌摇曳';
              } else if (spec.id && spec.id.toLowerCase().includes('horn')) {
                this.statusText = tag === 'controlBox' ? '检修箱受击振动 · 信号检测' : '防灾广播号角声波播报中';
              } else {
                const qb = (this.quickButtons || []).find((b) => b.tag === tag);
                this.statusText = qb ? `已触发：${qb.label.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '')}` : `${this.label || '交互'}已激活`;
              }
            }
          }
          return { state: this.state, statusText: this.statusText, audioHint: this.audioHint, clickCount: this.clickCount };
        },
        reset() {
          this.clickCount = 0;
          this.state = spec.initialState || 'idle';
          this.statusText = spec.initialStatus || '待机';
          this.audioHint = spec.initialAudio || 'none';
          if (typeof spec.onReset === 'function') spec.onReset(this);
        },
        update(dt) {
          if (typeof spec.onUpdate === 'function') spec.onUpdate(dt, this);
        },
      };
      root.userData.electronicInteract = apiCtrl;
      root.userData.electronic = apiCtrl;
      const prevUpdate = root.userData.update;
      root.userData.update = (dt) => {
        if (prevUpdate) prevUpdate(dt);
        apiCtrl.update(dt);
      };
      return apiCtrl;
    };
    HKP.attachElectronicFX.__hkTagPatched = true;
  }


  try {
    if (typeof controls !== 'undefined' && controls) {
      controls.minZoom = 0.5;
      controls.maxZoom = 180;
    }
  } catch (_) {}

  const _corners = Array.from({ length: 8 }, () => new T.Vector3());
  const _camRight = new T.Vector3();
  const _camUp = new T.Vector3();
  const _center = new T.Vector3();
  const _size = new T.Vector3();
  const _dir = new T.Vector3();
  const _delta = new T.Vector3();

  function computeTightBox(root) {
    const b3 = new T.Box3();
    if (!root) return b3;
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.visible) return;
      if (o.isMesh && o.geometry) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const gb = o.geometry.boundingBox;
        if (gb && !gb.isEmpty()) {
          const tb = gb.clone().applyMatrix4(o.matrixWorld);
          b3.union(tb);
        }
      }
    });
    if (b3.isEmpty()) b3.setFromObject(root);
    return b3;
  }

  function hkAutoFrame(root, meta, variant) {
    if (!root || typeof camera === 'undefined' || typeof controls === 'undefined') return;
    if (!camera || !controls) return;
    const b3 = computeTightBox(root);
    if (b3.isEmpty()) return;

    b3.getCenter(_center);
    b3.getSize(_size);

    const mt = (meta && meta.variantMountTypes && variant && meta.variantMountTypes[variant])
      || (meta && meta.mountType)
      || 'ground';
    const maxHoriz = Math.max(_size.x, _size.z, 0.01);

    if (mt === 'wall') {
      _dir.set(0.38, 0.24, 0.89).normalize();
    } else if (_size.y < maxHoriz * 0.28) {
      _dir.set(0.50, 0.56, 0.66).normalize();
    } else {
      _dir.set(0.56, 0.35, 0.75).normalize();
    }

    const prevDamp = controls.enableDamping;
    controls.enableDamping = false;

    const camDist = 32;
    controls.target.copy(_center);
    camera.position.copy(_center).addScaledVector(_dir, camDist);
    camera.lookAt(_center);
    camera.updateMatrixWorld(true);

    _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

    const mn = b3.min, mx = b3.max;
    _corners[0].set(mn.x, mn.y, mn.z);
    _corners[1].set(mn.x, mn.y, mx.z);
    _corners[2].set(mn.x, mx.y, mn.z);
    _corners[3].set(mn.x, mx.y, mx.z);
    _corners[4].set(mx.x, mn.y, mn.z);
    _corners[5].set(mx.x, mn.y, mx.z);
    _corners[6].set(mx.x, mx.y, mn.z);
    _corners[7].set(mx.x, mx.y, mx.z);

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < 8; i++) {
      _delta.subVectors(_corners[i], _center);
      const u = _delta.dot(_camRight);
      const v = _delta.dot(_camUp);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const projW = Math.max(maxU - minU, 0.03);
    const projH = Math.max(maxV - minV, 0.03);

    const vpEl = document.getElementById('viewport');
    const vpW = (vpEl && vpEl.clientWidth) || window.innerWidth || 1280;
    const vpH = (vpEl && vpEl.clientHeight) || window.innerHeight || 800;
    const sbEl = document.getElementById('sidebar');
    const inEl = document.getElementById('inspector');
    const leftPad = sbEl ? Math.min(sbEl.getBoundingClientRect().right + 12, vpW * 0.35) : 16;
    const rightPad = inEl ? Math.min((vpW - inEl.getBoundingClientRect().left) + 12, vpW * 0.35) : 16;
    const usableW = Math.max(220, vpW - leftPad - rightPad);
    const usableH = Math.max(180, vpH - 104);

    const frustumW = Math.abs(camera.right - camera.left) || 24;
    const frustumH = Math.abs(camera.top - camera.bottom) || 24;

    const zoomX = (frustumW * (usableW / vpW) * 0.66) / projW;
    const zoomY = (frustumH * (usableH / vpH) * 0.64) / projH;
    const targetZoom = Math.max(0.8, Math.min(150, Math.min(zoomX, zoomY)));

    camera.zoom = targetZoom;

    const worldShiftY = (18 / vpH) * (frustumH / targetZoom);
    controls.target.addScaledVector(_camUp, -worldShiftY);
    camera.position.addScaledVector(_camUp, -worldShiftY);

    camera.updateProjectionMatrix();
    controls.update();
    controls.enableDamping = prevDamp;
  }

  let lastFramedKey = '';
  let forceNextFrame = false;
  let lastBuiltRoot = null;
  let lastBuiltMeta = null;
  let lastBuiltVariant = '';

  const origBuildById = HKP.buildById.bind(HKP);
  HKP.buildById = function patchedBuildById(packId, propId, parent, opts) {
    const res = origBuildById(packId, propId, parent, opts);
    const isStudioHolder = parent && typeof scene !== 'undefined' && parent.parent === scene;
    if (isStudioHolder && res && res.root) {
      const vStr = (opts && opts.variant) ? String(opts.variant) : '';
      const key = `${packId}|${propId}|${vStr}`;
      lastBuiltRoot = res.root;
      lastBuiltMeta = res.meta || null;
      lastBuiltVariant = vStr;
      const capRoot = res.root;
      const capMeta = res.meta || null;
      const keyChanged = (key !== lastFramedKey);
      const forced = forceNextFrame;
      if (keyChanged) lastFramedKey = key;
      forceNextFrame = false;
      queueMicrotask(() => {
        if (capRoot !== lastBuiltRoot) return;
        // 若只读 rebuild(true) 重置了固定镜头 (16, 11.5, 18)，或切换了资产/变体，或点了适配按钮，则执行智能构图
        const wasLegacyReset = typeof camera !== 'undefined' && camera &&
          Math.abs(camera.position.x - 16) < 0.01 &&
          Math.abs(camera.position.y - 11.5) < 0.01 &&
          Math.abs(camera.position.z - 18) < 0.01;
        if (keyChanged || forced || wasLegacyReset) {
          hkAutoFrame(capRoot, capMeta, vStr);
        }
        renderQuickButtonsForRoot(capRoot);
      });
    }
    return res;
  };

  function bindFitButton() {
    const btnFit = document.getElementById('btnFit');
    if (btnFit && !btnFit.dataset.hkSmartFit) {
      btnFit.dataset.hkSmartFit = '1';
      btnFit.addEventListener('click', () => {
        forceNextFrame = true;
      }, true);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindFitButton);
  else bindFitButton();

  window.__hkAutoFrame = () => hkAutoFrame(lastBuiltRoot, lastBuiltMeta, lastBuiltVariant);

  // 3) 3D 系绳/拾取道具拖拽控制器（遵循 04_SPECIAL_INTERACTION_SPEC：支持直接点击并拖拽水枪等系绳道具移动）
  const _dragRay = new T.Raycaster();
  const _dragNdc = new T.Vector2();
  const _dragPlane = new T.Plane();
  const _dragHit = new T.Vector3();
  const _dragWorld = new T.Vector3();
  let _draggingTether = null;

  function installTetheredDrag() {
    const vp = document.getElementById('viewport');
    const cvs = vp && vp.querySelector('canvas');
    if (!cvs || cvs.dataset.hkTetherDrag) return;
    cvs.dataset.hkTetherDrag = '1';

    function setNdc(e) {
      const r = cvs.getBoundingClientRect();
      _dragNdc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      _dragNdc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    }

    cvs.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !lastBuiltRoot || !lastBuiltRoot.userData) return;
      const list = lastBuiltRoot.userData.tetheredInteractables;
      if (!Array.isArray(list) || list.length === 0) return;
      if (typeof camera === 'undefined' || !camera) return;
      setNdc(e);
      _dragRay.setFromCamera(_dragNdc, camera);
      for (const item of list) {
        if (!item || !item.mesh) continue;
        const hits = _dragRay.intersectObject(item.mesh, true);
        if (hits.length > 0) {
          if (typeof item.isHeld === 'function' && !item.isHeld() && typeof item.pickup === 'function') {
            item.pickup();
          }
          item.mesh.getWorldPosition(_dragWorld);
          const camDir = new T.Vector3();
          camera.getWorldDirection(camDir);
          // 以略倾斜于地面的相机朝向平面拖拽，既能拉远也能微调高度
          _dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), _dragWorld);
          _draggingTether = item;
          if (typeof controls !== 'undefined' && controls) controls.enabled = false;
          cvs.style.cursor = 'grabbing';
          e.stopPropagation();
          e.preventDefault();
          return;
        }
      }
    }, true);

    window.addEventListener('pointermove', (e) => {
      if (!_draggingTether || !lastBuiltRoot || typeof camera === 'undefined' || !camera) return;
      setNdc(e);
      _dragRay.setFromCamera(_dragNdc, camera);
      if (_dragRay.ray.intersectPlane(_dragPlane, _dragHit)) {
        const localPt = lastBuiltRoot.worldToLocal(_dragHit.clone());
        if (typeof _draggingTether.moveTo === 'function') _draggingTether.moveTo(localPt);
      }
    });

    window.addEventListener('pointerup', () => {
      if (!_draggingTether) return;
      _draggingTether = null;
      if (typeof controls !== 'undefined' && controls) controls.enabled = true;
      cvs.style.cursor = '';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installTetheredDrag);
  else installTetheredDrag();
  setTimeout(installTetheredDrag, 300);


  // 4) 规范 04 §1.2：多交互部位独立按钮渲染 + 3D 部位热区直触（绝对禁止单按钮循环轮流触发！）
  function syncElectronicUI(el) {
    if (!el) return;
    const statusEl = document.getElementById('elStatus');
    const cntEl = document.getElementById('elCnt');
    if (statusEl) statusEl.textContent = el.statusText + (el.audioHint && el.audioHint !== 'none' ? ` [${el.audioHint}]` : '');
    if (cntEl) cntEl.textContent = `已交互 ${el.clickCount} 次`;
  }

  function renderQuickButtonsForRoot(root) {
    const btnEl = document.getElementById('btnElTrigger');
    if (!btnEl) return;
    const rowParent = btnEl.parentElement;
    if (!rowParent) return;
    let qbWrap = document.getElementById('hkQuickBtnWrap');
    if (qbWrap) qbWrap.remove();

    const el = root && root.userData && (root.userData.electronicInteract || root.userData.electronic);
    const qbs = el && Array.isArray(el.quickButtons) ? el.quickButtons : [];
    if (qbs.length > 0) {
      btnEl.style.display = 'none';
      qbWrap = document.createElement('div');
      qbWrap.id = 'hkQuickBtnWrap';
      qbWrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;flex:1;';
      for (const qb of qbs) {
        const b = document.createElement('button');
        b.className = 'btn';
        b.type = 'button';
        b.dataset.interactTag = qb.tag || '';
        b.style.cssText = 'flex:1 1 46%;padding:4px 6px;font-size:10.5px;font-weight:600;background:#fff7e6;border:1px solid #d49a4a;color:#5c3a14;border-radius:6px;cursor:pointer;';
        b.textContent = qb.label || qb.tag;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (el && typeof el.trigger === 'function') {
            el.trigger({ tag: qb.tag });
            syncElectronicUI(el);
          }
        });
        qbWrap.appendChild(b);
      }
      rowParent.insertBefore(qbWrap, btnEl);
    } else {
      btnEl.style.display = '';
    }
  }

  // 监听只读右侧面板重绘，确保 quickButtons 永不被覆盖
  const _elObs = new MutationObserver(() => {
    if (lastBuiltRoot && document.getElementById('btnElTrigger') && !document.getElementById('hkQuickBtnWrap')) {
      const el = lastBuiltRoot.userData && lastBuiltRoot.userData.electronicInteract;
      if (el && Array.isArray(el.quickButtons) && el.quickButtons.length > 0) {
        renderQuickButtonsForRoot(lastBuiltRoot);
      }
    }
  });
  const _obsTarget = document.getElementById('inspector') || document.body;
  if (_obsTarget) _elObs.observe(_obsTarget, { childList: true, subtree: true });

  // 3D 视口精准部位热区点击（拦截只读通用循环点击，仅触发被点中部件的 interactTag！）
  let _clickDownX = 0, _clickDownY = 0;
  function installDirectHotzoneClick() {
    const vp = document.getElementById('viewport');
    const cvs = vp && vp.querySelector('canvas');
    if (!cvs || cvs.dataset.hkHotzoneClick) return;
    cvs.dataset.hkHotzoneClick = '1';

    cvs.addEventListener('pointerdown', (e) => {
      _clickDownX = e.clientX; _clickDownY = e.clientY;
    }, true);

    cvs.addEventListener('click', (e) => {
      if (Math.hypot(e.clientX - _clickDownX, e.clientY - _clickDownY) > 6) return;
      if (!lastBuiltRoot || typeof camera === 'undefined' || !camera) return;
      const el = lastBuiltRoot.userData && lastBuiltRoot.userData.electronicInteract;
      if (!el || !Array.isArray(el.quickButtons) || el.quickButtons.length === 0) return;

      const r = cvs.getBoundingClientRect();
      _dragNdc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      _dragNdc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      _dragRay.setFromCamera(_dragNdc, camera);
      const hits = _dragRay.intersectObject(lastBuiltRoot, true);
      let foundTag = null;
      for (const h of hits) {
        let cur = h.object;
        while (cur && cur !== lastBuiltRoot.parent) {
          if (cur.userData && cur.userData.interactTag) {
            foundTag = cur.userData.interactTag;
            break;
          }
          cur = cur.parent;
        }
        if (foundTag) break;
      }
      // 阻止只读后缀触发无 tag 的旧循环逻辑！
      e.stopImmediatePropagation();
      if (foundTag) {
        el.trigger({ tag: foundTag });
        syncElectronicUI(el);
      }
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installDirectHotzoneClick);
  else installDirectHotzoneClick();
  setTimeout(installDirectHotzoneClick, 350);

})();

