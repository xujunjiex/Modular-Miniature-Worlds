#!/usr/bin/env python3
"""
props_studio.py — 光坂町独立公共资产库工坊导出与 3 道门禁合入工具 (v1.0)
职责（两阶段工作流的 Stage 1）：
  1. --export [--packs all | pack1,pack2] [--out path]
     脱离大场景，单独导出轻量可双击运行的 3D 公共资产库工坊单 HTML（dist/prop_studio_*.html）：
       - 只读同源渲染内核（离线 Three.js + toon() + 墨线 + 24h 昼夜/积雪试光 + HKProps 注册表 + 3D 转盘展厅 UI），
         附带 HIKARI_PROP_STUDIO_SHA256 只读区指纹防私改；
       - 可编辑插槽：SLOT:PROP_MANIFEST + 每个选中包的 SLOT:PROP_PACK:<pack_id> + SLOT:NEW_PROP_PACK；
       - 供外部网页 AI 大幅精修现有基础资产精细度，或在新建场景前提前扩充独立基础资产。
  2. --ingest <full.html> / --ingest-slots <patch.txt>
     双模式交回并安全合入本地主资产库 core/props/：
       - 模式 B（完整 HTML）先校验 HIKARI_PROP_STUDIO_SHA256 防篡改引擎/UI；
       - 门禁 1：node --check 全量 JS 语法校验；
       - 门禁 2：真实 Three.js 无头冒烟测试（逐包/逐资产/全变体/双 seed 真实构建，校验非空包围盒与 propSource）；
       - 门禁 3：05_SPECIAL_LIGHTING_SPEC.md 受控物理光照门禁（严禁假光锥与 RectAreaLight，强制 decay>=1.5，T3 废土态默认断电熄灯）；
       - 自动备份旧版至 core/props/.backups/<timestamp>/，按包精准合并进 core/props/<pack>.js 与 manifest.json，
         绝不冲掉未导出的其他资产包。
"""
import argparse
import datetime
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from runtime_manifest import (
    CORE_PHYSICS_FILES,
    CORE_RUNTIME_FILES,
    get_studio_script_groups,
    load_prop_manifest,
    load_wildlife_manifest,
)

ROOT = Path(__file__).resolve().parent.parent
PROPS_DIR = ROOT / "core" / "props"
MANIFEST_PATH = PROPS_DIR / "manifest.json"


def load_manifest() -> dict:
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def compute_studio_readonly_sha256(html_text: str) -> str:
    """将所有可编辑资产库插槽与指纹注释替换为固定占位符后计算只读内核 SHA-256。"""
    norm = html_text.replace("\r\n", "\n")
    norm = re.sub(r"\n?<!-- HIKARI_PROP_STUDIO_SHA256: [0-9a-f]{64} -->\n?", "\n", norm)

    norm = re.sub(
        r"<!-- === \[SLOT:PROP_MANIFEST_START\] === -->.*?<!-- === \[SLOT:PROP_MANIFEST_END\] === -->",
        "<!-- === [SLOT:PROP_MANIFEST_START] === -->\n__PROP_MANIFEST__\n<!-- === [SLOT:PROP_MANIFEST_END] === -->",
        norm,
        flags=re.S,
    )
    norm = re.sub(
        r"// === \[SLOT:PROP_PACK_START:([A-Za-z0-9_\-]+)\] ===.*?// === \[SLOT:PROP_PACK_END:\1\] ===",
        r"// === [SLOT:PROP_PACK_START:\1] ===\n__PROP_PACK_\1__\n// === [SLOT:PROP_PACK_END:\1] ===",
        norm,
        flags=re.S,
    )
    norm = re.sub(
        r"// === \[SLOT:NEW_PROP_PACK_START\] ===.*?// === \[SLOT:NEW_PROP_PACK_END\] ===",
        "// === [SLOT:NEW_PROP_PACK_START] ===\n__NEW_PROP_PACK__\n// === [SLOT:NEW_PROP_PACK_END] ===",
        norm,
        flags=re.S,
    )
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


STUDIO_HTML_HEAD = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>光坂町 · 公共资产库独立 3D 工坊 (HKProps Studio)</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; background: #e8e5d8; color: #24332f; }
  body.night { background: #101920; color: #e2eeea; }
  #viewport { position: fixed; inset: 0; }
  .panel {
    position: fixed; z-index: 20; display: flex; flex-direction: column; border-radius: 14px; overflow: hidden;
    background: rgba(246,243,233,0.94); border: 1px solid rgba(52,72,66,0.22);
    box-shadow: 0 12px 34px rgba(18,28,25,0.20); backdrop-filter: blur(10px);
  }
  body.night .panel { background: rgba(16,26,32,0.92); border-color: rgba(155,212,200,0.22); }
  #sidebar { top: 12px; left: 12px; bottom: 12px; width: 312px; }
  #inspector { top: 60px; right: 12px; width: 312px; max-height: calc(100vh - 108px); }
  #inspector.collapsed .ins-body { display: none; }
  .hd { flex-shrink: 0; padding: 10px 13px; border-bottom: 1px solid rgba(52,72,66,0.14); display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .hd h1, .hd h2 { font-size: 13.5px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badge { flex-shrink: 0; font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(47,108,90,0.16); color: #245748; white-space: nowrap; }
  body.night .badge { background: rgba(110,200,175,0.20); color: #9ce6d0; }
  .nav-bar { flex-shrink: 0; padding: 8px 12px; border-bottom: 1px solid rgba(52,72,66,0.12); display: flex; align-items: center; justify-content: space-between; gap: 6px; background: rgba(255,255,255,0.45); }
  body.night .nav-bar { background: rgba(22,36,44,0.55); border-color: rgba(155,212,200,0.12); }
  .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .btn { padding: 5px 9px; border-radius: 7px; border: 1px solid rgba(52,72,66,0.24); background: rgba(255,255,255,0.78); color: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; }
  .btn:hover { background: rgba(255,255,255,0.96); }
  body.night .btn { background: rgba(30,48,56,0.82); border-color: rgba(155,212,200,0.22); }
  body.night .btn:hover { background: rgba(40,62,72,0.95); }
  .btn.on, .btn.primary { background: #2f6c5a; color: #f6f3e6; border-color: transparent; }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .packlist { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 10px 12px; display: flex; flex-direction: column; gap: 7px; overscroll-behavior: contain; }
  .pack { flex-shrink: 0; border: 1px solid rgba(52,72,66,0.16); border-radius: 9px; overflow: hidden; background: rgba(255,255,255,0.50); }
  body.night .pack { border-color: rgba(155,212,200,0.16); background: rgba(16,28,34,0.48); }
  .pack-h { padding: 6px 9px; font-size: 11.5px; font-weight: 800; background: rgba(47,108,90,0.10); display: flex; justify-content: space-between; align-items: center; gap: 6px; cursor: pointer; user-select: none; }
  .pack-h:hover { background: rgba(47,108,90,0.16); }
  .pack-l { padding: 4px 5px; display: flex; flex-direction: column; gap: 2px; }
  .pack-l.collapsed { display: none; }
  .item { flex-shrink: 0; padding: 6px 8px; border-radius: 6px; font-size: 11.5px; line-height: 1.35; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 8px; border: 1px solid transparent; user-select: none; }
  .item:hover { background: rgba(47,108,90,0.11); }
  .item.active { background: rgba(235,176,42,0.28); border-color: rgba(214,148,18,0.82); font-weight: 700; }
  .item-name { min-width: 0; }
  .item-tag { flex-shrink: 0; white-space: nowrap; font-size: 10px; opacity: 0.68; padding: 1px 5px; border-radius: 999px; background: rgba(52,72,66,0.08); }
  body.night .item-tag { background: rgba(155,212,200,0.12); }
  .foot { flex-shrink: 0; padding: 9px 10px; border-top: 1px solid rgba(52,72,66,0.14); background: rgba(255,255,255,0.52); display: flex; flex-direction: column; gap: 6px; }
  body.night .foot { background: rgba(20,34,42,0.65); border-color: rgba(155,212,200,0.14); }
  .ins-body { overflow-y: auto; padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 10px; overscroll-behavior: contain; }
  .lbl { font-size: 11px; font-weight: 800; opacity: 0.85; display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; }
  .chip { padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; cursor: pointer; border: 1px solid rgba(52,72,66,0.24); background: rgba(255,255,255,0.75); color: inherit; }
  body.night .chip { background: rgba(28,44,52,0.82); border-color: rgba(155,212,200,0.22); color: #cde2dc; }
  body.night .chip:hover { background: rgba(42,68,78,0.92); }
  body.night .chip.active { background: #2d8a68; border-color: #62d8aa; color: #ffffff; font-weight: 700; box-shadow: 0 0 0 1px rgba(98,216,170,0.35); }
  body.night .seg button.on { background: #2d8a68; color: #ffffff; font-weight: 700; }
  .chip.active { background: #2f6c5a; color: #f6f3e6; border-color: transparent; }
  .inp { padding: 4px 6px; border-radius: 6px; border: 1px solid rgba(52,72,66,0.26); background: rgba(255,255,255,0.88); color: inherit; font-size: 11.5px; width: 76px; }
  body.night .inp { background: rgba(14,24,30,0.88); border-color: rgba(155,212,200,0.22); }
  .ta { width: 100%; min-height: 110px; resize: vertical; padding: 7px 9px; border-radius: 8px; border: 1px solid rgba(52,72,66,0.24); background: rgba(255,255,255,0.90); color: inherit; font: 11px/1.45 ui-monospace, Consolas, monospace; }
  body.night .ta { background: rgba(10,18,24,0.88); border-color: rgba(155,212,200,0.22); }
  .log { font: 10.5px/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; word-break: break-all; padding: 6px 8px; border-radius: 7px; background: rgba(20,32,29,0.08); max-height: 100px; overflow-y: auto; }
  .log.ok { border-left: 3px solid #2f6c5a; }
  .log.err { border-left: 3px solid #c94c40; color: #b53428; }
  body.night .log { background: rgba(6,14,20,0.72); }
  body.night .log.err { color: #ff9c92; }
  .code { font-family: ui-monospace, Consolas, monospace; font-size: 10.5px; line-height: 1.45; padding: 7px 8px; border-radius: 7px; background: rgba(20,32,29,0.08); word-break: break-all; user-select: text; }
  body.night .code { background: rgba(6,14,20,0.7); }
  .link { color: #2b6f5c; font-weight: 700; text-decoration: underline; cursor: pointer; font-size: 11px; }
  body.night .link { color: #7cd4ba; }
  #envBar {
    position: fixed; top: 12px; right: 12px; z-index: 21; display: flex; gap: 6px; padding: 6px 8px; border-radius: 12px;
    background: rgba(246,243,233,0.92); border: 1px solid rgba(52,72,66,0.20); box-shadow: 0 8px 24px rgba(0,0,0,0.16);
  }
  body.night #envBar { background: rgba(16,26,32,0.90); border-color: rgba(155,212,200,0.22); }
  #envBar .btn { padding: 4px 7px; font-size: 11px; }
  #weatherBar {
    position: fixed; bottom: 38px; left: 332px; right: 332px; z-index: 20;
    display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; pointer-events: none;
  }
  #weatherBar .wx-inner {
    pointer-events: auto; display: flex; flex-wrap: wrap; justify-content: center; gap: 4px;
    padding: 4px 6px; border-radius: 11px;
    background: rgba(246,243,233,0.92); border: 1px solid rgba(52,72,66,0.20);
    box-shadow: 0 8px 24px rgba(18,28,25,0.14); backdrop-filter: blur(8px);
  }
  body.night #weatherBar .wx-inner { background: rgba(16,26,32,0.90); border-color: rgba(155,212,200,0.22); }
  #weatherBar .btn { padding: 3px 7px; font-size: 11px; border-radius: 7px; }
  @media (max-width: 1100px) {
    #sidebar { width: 256px; }
    #inspector { width: 278px; }
    #weatherBar { left: 270px; right: 292px; }
    #hint { max-width: calc(100vw - 564px); overflow: hidden; text-overflow: ellipsis; }
  }
  #hint {
    position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 19; pointer-events: none;
    padding: 5px 14px; border-radius: 999px; font-size: 11.5px; font-weight: 700; white-space: nowrap;
    background: rgba(20,32,36,0.86); color: #eef7f4; border: 1px solid rgba(255,209,102,0.45);
  }
  #ingestBackdrop {
    position: fixed; inset: 0; z-index: 40; background: rgba(12,20,22,0.45); backdrop-filter: blur(4px);
    display: none; align-items: center; justify-content: center; padding: 16px;
  }
  #ingestBackdrop.open { display: flex; }
  #ingestModal {
    width: 480px; max-width: 100%; border-radius: 14px; overflow: hidden;
    background: rgba(248,245,237,0.98); border: 1px solid rgba(52,72,66,0.26);
    box-shadow: 0 18px 50px rgba(0,0,0,0.30); display: flex; flex-direction: column;
  }
  body.night #ingestModal { background: rgba(18,28,35,0.98); border-color: rgba(155,212,200,0.24); }
</style>
</head>
<body>
<div id="viewport"></div>
<div id="weatherBar" title="光坂町主场景同源 7 种天气（统一风向行波、雨雪粒子、湿润与积雪）">
  <div class="wx-inner">
    <button class="btn on" data-weather="clear">☀️ 晴朗</button>
    <button class="btn" data-weather="rain">🌧️ 细雨</button>
    <button class="btn" data-weather="storm">⛈️ 雷暴</button>
    <button class="btn" data-weather="windy">🌬️ 强风</button>
    <button class="btn" data-weather="snow">❄️ 飘雪</button>
    <button class="btn" data-weather="snowAfter">⛄ 雪后</button>
  </div>
</div>
<div id="envBar">
  <button class="btn on" data-env="day">☀️ 昼</button>
  <button class="btn" data-env="dusk">🌇 昏</button>
  <button class="btn" data-env="night">🌙 夜</button>
  <button class="btn on" id="refWallToggle" title="仅用于工坊预览参考，不会写入资产本身">🧱 墙</button>
  <button class="btn" id="waterStageToggle" title="切换工坊光学水池（联动底部「🌊 河道水位」滑块，预览木舟/酒窖/鱼类等水位响应）">🌊 水池</button>
  <button class="btn" id="colliderToggle" title="快捷键 B：实时预览 3D 碰撞盒（橙=实心 / 青蓝=真中空墙 / 翠绿=动态门 / 灰=开门放行）">📦 碰撞盒(B)</button>
  <button class="btn" id="snowToggle" title="手动切换积雪覆盖">❄️ 雪</button>
  <a class="btn" id="exportPanelLink" href="/export" target="_blank" style="text-decoration:none;display:none;" title="打开零 WebGL 轻量模块/资产单 HTML 勾选导出面板">📤 导出HTML</a>
</div>
<aside id="sidebar" class="panel">
  <div class="hd">
    <h1>🎨 光坂町公共资产工坊</h1>
    <span class="badge" id="studioCount">0 包</span>
  </div>
  <div id="studioTabBar" style="display:flex;gap:5px;padding:6px 10px;border-bottom:1px solid rgba(52,72,66,0.14);">
    <button class="btn on" id="tabPropsBtn" style="flex:1;justify-content:center;">📦 静态资产库</button>
    <button class="btn" id="tabWildlifeBtn" style="flex:1;justify-content:center;">🐾 动物动作库</button>
  </div>
  <div id="studioScopeBanner" style="display:none;padding:6px 10px;background:rgba(47,108,90,0.12);border-bottom:1px solid rgba(47,108,90,0.22);font-size:11px;align-items:center;justify-content:space-between;gap:6px;">
    <span id="studioScopeText" style="font-weight:700;color:#214e40;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
    <button class="btn" id="studioScopeClearBtn" style="padding:2px 7px;font-size:10.5px;white-space:nowrap;">🌐 全部资产</button>
  </div>
  <div id="studioFilterBar" style="padding:6px 10px;border-bottom:1px solid rgba(52,72,66,0.12);display:flex;flex-direction:column;gap:5px;">
    <input id="studioSearchInput" type="search" placeholder="🔍 搜索资产名 / ID / 所属包…" style="width:100%;box-sizing:border-box;padding:5px 8px;border-radius:7px;border:1px solid rgba(52,72,66,0.22);background:rgba(255,255,255,0.82);font-size:11.5px;color:#253a34;outline:none;" />
    <div id="studioGroupTabs" style="display:flex;gap:4px;">
      <button class="btn on" data-groupby="pack" style="flex:1;justify-content:center;padding:3px 6px;font-size:10.5px;">📦 按类型</button>
      <button class="btn" data-groupby="zone" style="flex:1;justify-content:center;padding:3px 6px;font-size:10.5px;">🗺️ 按模块</button>
      <button class="btn" data-groupby="trait" style="flex:1;justify-content:center;padding:3px 6px;font-size:10.5px;">🎛️ 按属性</button>
    </div>
  </div>
  <div class="nav-bar">
    <div class="row">
      <button class="btn" id="btnPrev" title="快捷键 ← / ↑">◀ 上一个</button>
      <span id="navIdx" style="font-size:11.5px;font-weight:800;min-width:44px;text-align:center;">0 / 0</span>
      <button class="btn" id="btnNext" title="快捷键 → / ↓">下一个 ▶</button>
    </div>
    <div class="row">
      <button class="btn" id="btnSpin" title="开关自动旋转">🔄</button>
      <button class="btn" id="btnFit" title="居中适配镜头">🎯</button>
    </div>
  </div>
  <div class="packlist" id="packList"></div>
  <div class="packlist" id="wildlifeList" style="display:none;"></div>
  <div class="foot" id="localFooter" style="display:none;"></div>
</aside>
<aside id="inspector" class="panel">
  <div class="hd" style="cursor:pointer;" id="insHeader" title="点击折叠/展开属性面板">
    <h2 id="insTitle">资产详情</h2>
    <div class="row" style="flex-wrap:nowrap;">
      <span class="badge" id="insSize">0×0×0 m</span>
      <span id="insArrow" style="font-size:12px;opacity:.7;">▾</span>
    </div>
  </div>
  <div class="ins-body" id="insBody"></div>
</aside>
<div id="ingestBackdrop">
  <div id="ingestModal">
    <div class="hd">
      <h2>📥 合并外部 AI 交回的公共资产库</h2>
      <button class="btn" id="btnCloseIngest">✕ 关闭</button>
    </div>
    <div style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
      <div style="font-size:11.5px;opacity:.85;line-height:1.45;">
        自动执行 3 道门禁（JS 语法 + 真实 Three.js 全变体冒烟 + 零通电光源红线），校验通过后自动备份旧库到 <code>core/props/.backups/</code> 再按包精准合并。
      </div>
      <label style="font-size:11.5px;display:flex;gap:6px;align-items:center;"><input type="radio" name="ingM" value="slots" checked> 模式 A：贴回 SLOT:PROP_PACK 片段（推荐）</label>
      <label style="font-size:11.5px;display:flex;gap:6px;align-items:center;"><input type="radio" name="ingM" value="html"> 模式 B：完整资产库工坊 HTML（SHA-256 验签）</label>
      <input type="file" id="ingFile" accept=".html,.js,.txt,.md" style="font-size:11.5px;">
      <textarea class="ta" id="ingText" placeholder="在此粘贴外部 AI 交回的 SLOT:PROP_PACK:<id> / SLOT:PROP_MANIFEST / SLOT:NEW_PROP_PACK，或上方选择文件..."></textarea>
      <label id="ingDiffRow" style="font-size:11px;display:none;gap:6px;align-items:center;"><input type="checkbox" id="ingDiff"> 忽略只读区 SHA-256 告警（慎用）</label>
      <button class="btn primary" id="btnDoIng">📥 执行 3 道门禁校验并合入主资产库</button>
      <div id="ingLog"></div>
    </div>
  </div>
</div>
<div id="hint">独立资产库工坊（与主世界 100% 同源 Three.js + toon 管线）：←/→ 切资产 · 左键旋转 · 滚轮缩放 · 右键平移</div>
"""

STUDIO_UI_JS = r"""
(function initStandalonePropStudioUI() {
  'use strict';
  // 展示转盘与比例圆环（收纳至 plinthGroup，切换凹陷水池时隐藏实体转盘杜绝遮挡水下鱼群/埋住白鹭）
  const plinthGroup = new T.Group();
  plinthGroup.name = 'StudioPlinthGroup';
  scene.add(plinthGroup);
  const plinthMat = toon(0xd8d5c8);
  const rimMat = toon(0x8a918b);
  const plinth = new T.Mesh(new T.CylinderGeometry(2.35, 2.52, 0.22, 48), plinthMat);
  plinth.position.set(0, -0.11, 0); plinth.receiveShadow = true; plinthGroup.add(plinth);
  const ringBase = new T.Mesh(new T.CylinderGeometry(2.54, 2.60, 0.05, 48), rimMat);
  ringBase.position.set(0, -0.22, 0); ringBase.receiveShadow = true; plinthGroup.add(ringBase);
  // Studio display plinth footprint collider (registered by the studio host itself; core collider registry keeps ZERO hardcoded boxes)
  (function registerStudioPlinthCollider() {
    const plinthBox = { x0: -2.35, x1: 2.35, y0: -0.22, y1: 0.0, z0: -2.35, z1: 2.35 };
    const arr = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes)) ? window.Physics3D.staticBoxes : null;
    const za = window.HKRuntime && window.HKRuntime.zoneAssembly;
    if (za && typeof za.registerStaticBox === 'function' && arr) {
      const res = za.registerStaticBox(arr, plinthBox, { role: 'arch_floor' });
      if (res && res.ok) return;
    }
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBoxes === 'function') {
      window.HikarizakaZoneAPI.registerStaticBoxes([plinthBox], { blockWildlife: false });
      return;
    }
    if (arr) arr.push(plinthBox);
  })();
  const rMat = new T.LineBasicMaterial({ color: 0x62736d, transparent: true, opacity: 0.35 });
  for (const rad of [0.5, 1.0, 1.5, 2.0]) {
    const pts = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU; pts.push(new T.Vector3(Math.cos(a) * rad, 0.003, Math.sin(a) * rad)); }
    plinthGroup.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), rMat));
  }
  plinthGroup.add(new T.LineSegments(new T.BufferGeometry().setFromPoints([
    V(-2.1, 0.004, 0), V(2.1, 0.004, 0), V(0, 0.004, -2.1), V(0, 0.004, 2.1)
  ]), rMat));

  // 统一工坊光学水体舞台（100% 复用主世界 HKProps.Water 三渲二物理光学水体 Shader + 实时联动「🌊 河道水位」滑块）
  const WATER_AUTO_PROPS = new Set(['woodenRowboat', 'cellarBarrelStack', 'cellarOakBarrel']);
  const propWaterStage = {
    group: new T.Group(),
    surfMesh: null,
    sideMesh: null,
    rimMesh: null,
    manualOverride: null, // null=auto | true=force on | false=force off
    active: false,
    radius: 2.12,
  };
  propWaterStage.group.name = 'StudioPropOpticalWaterStage';
  propWaterStage.group.visible = false;
  scene.add(propWaterStage.group);

  function ensurePropWaterMeshes() {
    if (propWaterStage.surfMesh) return;
    const W = window.HKProps && window.HKProps.Water;
    const R = propWaterStage.radius;
    const surfMat = (W && typeof W.createSurfaceMaterial === 'function')
      ? W.createSurfaceMaterial('open', { shape: 1, width: R * 2, depth: R * 2, dirty: 0.16, opacity: 0.84, waveAmp: 0.006 })
      : new T.MeshToonMaterial({ color: 0x4ca6b8, transparent: true, opacity: 0.65, depthWrite: false });
    const surf = new T.Mesh(new T.PlaneGeometry(R * 2, R * 2, 24, 24), surfMat);
    surf.rotation.x = -Math.PI * 0.5;
    surf.renderOrder = 4;
    propWaterStage.surfMesh = surf;
    propWaterStage.group.add(surf);

    const sideMat = (W && typeof W.createSideMaterial === 'function')
      ? W.createSideMaterial({ dirty: 0.18, opacity: 0.52 })
      : new T.MeshToonMaterial({ color: 0x3b8698, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false });
    const side = new T.Mesh(new T.CylinderGeometry(R, R, 1.0, 48, 1, true), sideMat);
    side.renderOrder = 3;
    propWaterStage.sideMesh = side;
    propWaterStage.group.add(side);

    // 剖面透明水位刻度外环，清晰标示水位升降
    const rim = new T.Mesh(
      new T.TorusGeometry(R + 0.015, 0.014, 8, 48),
      new T.MeshBasicMaterial({ color: 0x5aaec0, transparent: true, opacity: 0.55 })
    );
    rim.rotation.x = Math.PI * 0.5;
    propWaterStage.rimMesh = rim;
    propWaterStage.group.add(rim);
  }

  function syncPropWaterStage() {
    if (st.activeTab === 'wildlife') {
      propWaterStage.group.visible = false;
      propWaterStage.active = false;
      return;
    }
    const autoOn = WATER_AUTO_PROPS.has(st.propId);
    const shouldShow = propWaterStage.manualOverride === null ? autoOn : !!propWaterStage.manualOverride;
    propWaterStage.active = shouldShow;
    const btn = document.getElementById('waterStageToggle');
    if (btn) btn.classList.toggle('on', shouldShow);
    if (!shouldShow) {
      propWaterStage.group.visible = false;
      return;
    }
    ensurePropWaterMeshes();
    const W = window.HKProps && window.HKProps.Water;
    const wl = (W && typeof W.getWaterLevel === 'function') ? W.getWaterLevel() : ((window.WorldState && window.WorldState.waterLevel) || 0.24);
    const h = Math.max(0.012, wl);
    propWaterStage.group.visible = true;
    propWaterStage.surfMesh.position.y = h;
    propWaterStage.sideMesh.scale.y = h;
    propWaterStage.sideMesh.position.y = h * 0.5;
    propWaterStage.rimMesh.position.y = h;
  }

  const waterBtnEl = document.getElementById('waterStageToggle');
  if (waterBtnEl) {
    waterBtnEl.addEventListener('click', () => {
      if (st.activeTab === 'wildlife') return;
      propWaterStage.manualOverride = !propWaterStage.active;
      syncPropWaterStage();
    });
  }

  const holder = new T.Group();
  scene.add(holder);
  const wildlifeHolder = new T.Group();
  wildlifeHolder.name = 'StudioWildlifeHolder';
  wildlifeHolder.visible = false;
  scene.add(wildlifeHolder);

  const packs = HKProps.listPacks();
  const flatItems = [];
  for (const p of packs) {
    for (const it of p.items) flatItems.push({ packId: p.id, propId: it.id, pack: p, item: it });
  }
  const zoneUsageList = Array.isArray(window.HIKARI_ZONE_ASSET_USAGE) ? window.HIKARI_ZONE_ASSET_USAGE : [];
  const isLocalServer = !!window.HIKARI_PROP_STUDIO_LOCAL;

  // 解析单区筛选 (?zone=01_core_street) / 指定资产筛选 (?items=pack/id,...&wildlife=key,...) / 导出内嵌筛选
  const _urlParams = new URLSearchParams(location.search || '');
  const _initFilter = window.HIKARI_STUDIO_INITIAL_FILTER || null;
  const _scopeState = {
    zoneIds: (_urlParams.get('zone') || '').split(',').map(s => s.trim()).filter(Boolean),
    itemKeys: new Set(((_urlParams.get('items') || '').split(',').map(s => s.trim()).filter(Boolean))
      .concat(_initFilter && Array.isArray(_initFilter.items) ? _initFilter.items : [])),
    wildlifeKeys: new Set(((_urlParams.get('wildlife') || '').split(',').map(s => s.trim()).filter(Boolean))
      .concat(_initFilter && Array.isArray(_initFilter.wildlife) ? _initFilter.wildlife : [])),
    title: (_initFilter && _initFilter.title) || '',
    groupBy: 'pack',
    search: '',
  };
  if (_scopeState.zoneIds.length && zoneUsageList.length) {
    const zNames = [];
    for (const zid of _scopeState.zoneIds) {
      const zu = zoneUsageList.find(z => z.id === zid);
      if (!zu) continue;
      zNames.push(`${String(zu.num || '').padStart(2, '0')}·${zu.name.split('（')[0].split('・')[0]}`);
      for (const fk of (zu.propFamilies || [])) _scopeState.itemKeys.add(fk);
      for (const wk of (zu.wildlifeSpawns || [])) _scopeState.wildlifeKeys.add(wk);
    }
    if (zNames.length && !_scopeState.title) _scopeState.title = `📍 ${zNames.join(' + ')}`;
  }
  const _hasScopedFilter = () => (_scopeState.zoneIds.length > 0 || _scopeState.itemKeys.size > 0 || _scopeState.wildlifeKeys.size > 0);
  function getVisibleFlatItems() {
    const q = (_scopeState.search || '').trim().toLowerCase();
    return flatItems.filter(x => {
      const fullKey = `${x.packId}/${x.propId}`;
      if (_scopeState.itemKeys.size > 0 && !_scopeState.itemKeys.has(fullKey)) return false;
      if (_scopeState.zoneIds.length > 0 && _scopeState.itemKeys.size === 0) return false;
      if (q) {
        const hay = `${x.item.label || ''} ${x.propId} ${x.packId} ${x.pack.label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
  const _initialVisibleProps = getVisibleFlatItems();
  const _firstItem = _initialVisibleProps[0] || flatItems[0] || null;
  const st = {
    packId: _firstItem ? _firstItem.packId : '',
    propId: _firstItem ? _firstItem.propId : '',
    variant: (_firstItem && _firstItem.item.variants && _firstItem.item.variants[0]) || 'default',
    seed: 101,
    bioMode: 'bio',
    bioSpecies: 'auto',
    weathering: 0.38,
    damageMode: 'auto',
    openAmount: 0,
    openValues: {},
    currentSetOpen: null,
    currentInteractables: [],
    currentElectronic: null,
    currentUpdate: null,
    autoSpin: false,
    hiddenParts: new Set(),
    collapsedPacks: new Set(),
    exportPacks: new Set(packs.map(p => p.id)),
    lastParts: [],
    lastSize: [0, 0, 0],
    currentPartsMap: {},
    copied: false,
    showIngest: false,
    ingestMode: 'slots',
    ingestText: '',
    ingestFile: 'prop_studio_patch.txt',
    allowDiff: false,
    busy: false,
    lastMsg: null,
  };

  {
    const backBtn = document.createElement('a');
    backBtn.className = 'btn';
    backBtn.id = 'backToWorldBtn';
    if (isLocalServer && _scopeState.zoneIds.length) {
      backBtn.href = '/?zones=' + encodeURIComponent(_scopeState.zoneIds.join(','));
      backBtn.textContent = '🗺️ 返回当前模块';
    } else {
      backBtn.href = isLocalServer ? '/' : 'hikarizaka_world_merged.html';
      backBtn.textContent = '🗺️ 返回主场景';
    }
    backBtn.style.textDecoration = 'none';
    document.getElementById('envBar').prepend(backBtn);
    if (isLocalServer) {
      document.getElementById('hint').textContent = '本地独立公共资产库展厅（60fps 独立页面 · 与主世界 100% 同源）：←/→ 快速切换资产 · 拖拽旋转滚轮缩放 · 右上角实时试昼夜与积雪';
    }
  }

  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  function curFlatIdx() {
    const vis = getVisibleFlatItems();
    const list = vis.length ? vis : flatItems;
    return list.findIndex(x => x.packId === st.packId && x.propId === st.propId);
  }
  function curMeta() {
    const curPack = packs.find(p => p.id === st.packId) || packs[0];
    const curItem = curPack && (curPack.items.find(i => i.id === st.propId) || curPack.items[0]);
    return { curPack, curItem };
  }
  function buildSnippet(curItem) {
    if (!curItem) return '';
    const modePart = curItem.id === 'bioMushrooms' ? `mode: '${st.bioMode}', ${st.bioMode === 'normal' && st.bioSpecies !== 'auto' ? `species: '${st.bioSpecies}', ` : ''}` : '';
    const dmgPart = ((curItem.id === 'guardrail' || curItem.id === 'parkBench' || curItem.id === 'chainFence' || curItem.id === 'streetPost') && st.damageMode && st.damageMode !== 'auto') ? `damageMode: '${st.damageMode}', ` : '';
    return `const { root, parts } = HKProps.${curItem.fnName}(zoneRoot, { x: 0, y: 0.055, z: 0, ${st.variant !== 'default' ? `variant: '${st.variant}', ` : ''}${modePart}${dmgPart}seed: ${st.seed}, weathering: ${Number(st.weathering).toFixed(2)} });`;
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a'); a.href = url; a.download = filename || '';
    document.body.appendChild(a); a.click(); a.remove();
  }

  // 1. 左侧目录 DOM 支持多维分类（按类型包 / 按场景模块 / 按属性）与单区/关键词筛选
  const packListEl = document.getElementById('packList');
  const itemEls = new Map();
  const packSections = new Map();

  function _propTraitGroup(entry) {
    const it = entry.item || {};
    const mt = it.mountType || 'ground';
    const pid = entry.packId || '';
    if (pid === 'water_facilities' || it.id === 'woodenRowboat' || it.id === 'cellarBarrelStack' || it.id === 'cellarOakBarrel') return { id: 'trait_water', label: '🌊 水体与河岸设施' };
    if (pid === 'foliage_erosion') return { id: 'trait_foliage', label: '🌿 植物、藤蔓与地貌' };
    if (mt === 'wall' || mt === 'ceiling' || mt === 'hanging') return { id: 'trait_mounted', label: '🧱 壁挂 / 吊装 / 悬空件' };
    if (mt === 'surface') return { id: 'trait_surface', label: '🍽️ 桌面 / 台面小组件' };
    return { id: 'trait_ground', label: '🏗️ 地面设施、建筑与家具' };
  }

  function updateScopeBannerUI() {
    const banner = document.getElementById('studioScopeBanner');
    const txt = document.getElementById('studioScopeText');
    const clrBtn = document.getElementById('studioScopeClearBtn');
    const grpTabs = document.getElementById('studioGroupTabs');
    if (!banner || !txt) return;
    if (_hasScopedFilter()) {
      const pCnt = getVisibleFlatItems().length;
      const wCnt = typeof getVisibleWlItems === 'function' ? getVisibleWlItems().length : 0;
      const label = _scopeState.title || `🎯 已筛选资产`;
      txt.textContent = `${label}（${pCnt}族静态 · ${wCnt}组动物）`;
      banner.style.display = 'flex';
      if (clrBtn) clrBtn.style.display = isLocalServer ? 'inline-flex' : 'none';
    } else {
      banner.style.display = 'none';
    }
    if (grpTabs) {
      grpTabs.querySelectorAll('[data-groupby]').forEach(b => {
        b.classList.toggle('on', b.dataset.groupby === _scopeState.groupBy);
      });
    }
  }

  function buildCatalogOnce() {
    itemEls.clear();
    packSections.clear();
    const vis = getVisibleFlatItems();
    const activePackIds = new Set(vis.map(x => x.packId));
    document.getElementById('studioCount').textContent = `${activePackIds.size} 包 · ${vis.length} 族`;

    let groups = [];
    if (_scopeState.groupBy === 'zone' && zoneUsageList.length) {
      const assigned = new Set();
      for (const zu of zoneUsageList) {
        const fset = new Set(zu.propFamilies || []);
        const items = vis.filter(x => fset.has(`${x.packId}/${x.propId}`));
        if (!items.length) continue;
        items.forEach(x => assigned.add(`${x.packId}/${x.propId}`));
        groups.push({
          id: `zone_${zu.id}`,
          label: `${String(zu.num || '').padStart(2, '0')} · ${zu.name.split('（')[0].split('・')[0]}`,
          exportPackId: null,
          items,
        });
      }
      const rest = vis.filter(x => !assigned.has(`${x.packId}/${x.propId}`));
      if (rest.length) {
        groups.push({ id: 'zone_unassigned', label: '📦 通用 / 尚未布景资产', exportPackId: null, items: rest });
      }
    } else if (_scopeState.groupBy === 'trait') {
      const map = new Map();
      for (const x of vis) {
        const tg = _propTraitGroup(x);
        if (!map.has(tg.id)) map.set(tg.id, { id: tg.id, label: tg.label, exportPackId: null, items: [] });
        map.get(tg.id).items.push(x);
      }
      groups = Array.from(map.values());
    } else {
      for (const p of packs) {
        const items = vis.filter(x => x.packId === p.id);
        if (!items.length) continue;
        groups.push({ id: p.id, label: p.label, exportPackId: p.id, items });
      }
    }

    if (!groups.length) {
      packListEl.innerHTML = '<div style="padding:14px;font-size:12px;opacity:.7;text-align:center;">未匹配到静态资产</div>';
      updateScopeBannerUI();
      return;
    }

    packListEl.innerHTML = groups.map(g => {
      const isCol = st.collapsedPacks.has(g.id);
      return `
      <div class="pack" data-pack-box="${esc(g.id)}">
        <div class="pack-h" data-toggle-pack="${esc(g.id)}">
          <span><span class="p-arrow">${isCol ? '▸' : '▾'}</span> ${esc(g.label)} <span style="opacity:.65;font-weight:600;">(${g.items.length}族)</span></span>
          ${(isLocalServer && g.exportPackId) ? `<label class="exp-lbl" style="display:flex;align-items:center;gap:4px;font-size:10.5px;font-weight:600;cursor:pointer;" title="勾选导出此资产包"><input type="checkbox" class="exp-cb" data-pack="${esc(g.exportPackId)}" ${st.exportPacks.has(g.exportPackId) ? 'checked' : ''}> 导出</label>` : ''}
        </div>
        <div class="pack-l${isCol ? ' collapsed' : ''}" data-pack-list="${esc(g.id)}">
          ${g.items.map(x => `<div class="item" data-p="${esc(x.packId)}" data-i="${esc(x.propId)}">
            <span class="item-name">${esc(x.item.label)}</span>
            <span class="item-tag">${x.item.variants && x.item.variants.length > 1 ? x.item.variants.length + '变体' : '基础款'}</span>
          </div>`).join('')}
        </div>
      </div>`;
    }).join('');

    packListEl.querySelectorAll('.pack').forEach(box => {
      const pid = box.dataset.packBox;
      const hd = box.querySelector('.pack-h');
      const arrow = box.querySelector('.p-arrow');
      const list = box.querySelector('.pack-l');
      packSections.set(pid, { box, hd, arrow, list });
      hd.addEventListener('click', () => {
        const collapsed = list.classList.toggle('collapsed');
        if (collapsed) st.collapsedPacks.add(pid); else st.collapsedPacks.delete(pid);
        arrow.textContent = collapsed ? '▸' : '▾';
      });
    });

    packListEl.querySelectorAll('.exp-lbl').forEach(el => el.addEventListener('click', e => e.stopPropagation()));
    packListEl.querySelectorAll('.exp-cb').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) st.exportPacks.add(cb.dataset.pack); else st.exportPacks.delete(cb.dataset.pack);
      syncFooterButtons();
    }));

    packListEl.querySelectorAll('.item').forEach(el => {
      const key = `${el.dataset.p}::${el.dataset.i}`;
      if (!itemEls.has(key)) itemEls.set(key, el);
      el.addEventListener('click', () => {
        selectItem(el.dataset.p, el.dataset.i, false);
      });
    });
    syncActiveInCatalog(false);
    updateScopeBannerUI();
  }

  let _activeItemEl = null;
  function syncActiveInCatalog(scrollIntoView) {
    const key = `${st.packId}::${st.propId}`;
    const el = itemEls.get(key) || null;
    if (_activeItemEl && _activeItemEl !== el) _activeItemEl.classList.remove('active');
    if (el) {
      el.classList.add('active');
      if (scrollIntoView) {
        const sec = packSections.get(st.packId);
        if (sec && sec.list.classList.contains('collapsed')) {
          sec.list.classList.remove('collapsed');
          st.collapsedPacks.delete(st.packId);
          sec.arrow.textContent = '▾';
        }
        const listRect = packListEl.getBoundingClientRect();
        const itemRect = el.getBoundingClientRect();
        if (itemRect.top < listRect.top + 8 || itemRect.bottom > listRect.bottom - 8) {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    }
    _activeItemEl = el;
    const vis = getVisibleFlatItems();
    const list = vis.length ? vis : flatItems;
    const fIdx = curFlatIdx();
    document.getElementById('navIdx').textContent = `${Math.max(1, fIdx + 1)} / ${list.length}`;
  }

  // --- 工坊预览参考墙/屋檐（仅在预览墙面/垂帘资产时显示，绝不污染资产本体） ---
  let showRefWall = true;
  let lastRefOffset = new T.Vector3();

  function updateRefWall(packId, propId, variant, rootPos) {
    const oldW = holder.getObjectByName('studio_ref_wall');
    if (oldW) holder.remove(oldW);
    const isShelfMushroom = (packId === 'foliage_erosion' && propId === 'bioMushrooms' && variant === 'shelfBracket');
    const isWallProp = (packId === 'foliage_erosion' && propId === 'wallVinesAndIvy') || isShelfMushroom;
    const btn = document.getElementById('refWallToggle');
    if (btn) btn.style.display = isWallProp ? '' : 'none';
    if (!isWallProp || !showRefWall) return;

    const studioRefWallGroup = new T.Group();
    studioRefWallGroup.name = 'studio_ref_wall';
    if (rootPos) {
      lastRefOffset.copy(rootPos);
      studioRefWallGroup.position.copy(rootPos);
    } else {
      studioRefWallGroup.position.copy(lastRefOffset);
    }

    const wallMat = HKProps.makeWeatheredMat(0xd6d1c2, { seed: 404, weathering: 0.35, style: 'concrete' });
    const trimMat = HKProps.makeWeatheredMat(0x6e6659, { seed: 405, weathering: 0.40, style: 'concrete' });
    const eaveMat = HKProps.makeWeatheredMat(0x5b4a39, { seed: 406, weathering: 0.35, style: 'wood' });

    if (isShelfMushroom) {
      const pierMat = HKProps.makeWeatheredMat(0x8a8f86, { seed: 412, weathering: 0.55, style: 'concrete' });
      const mossTrimMat = HKProps.makeWeatheredMat(0x526149, { seed: 413, weathering: 0.50, style: 'concrete' });
      const pW = 1.05, pH = 0.92, pT = 0.22;
      const pMesh = box(studioRefWallGroup, pierMat, 0, pH * 0.5 - 0.04, -pT * 0.5 - 0.008, pW, pH, pT);
      outline(pMesh, lineInk, 38);
      box(studioRefWallGroup, mossTrimMat, 0, 0.05, -pT * 0.5 - 0.002, pW + 0.04, 0.10, pT + 0.03);
      box(studioRefWallGroup, trimMat, 0, pH - 0.01, -pT * 0.5 - 0.004, pW + 0.05, 0.06, pT + 0.04);
    } else if (variant === 'cornerWrap') {
      const wingW = 1.65, wallH = 2.68, wallT = 0.22;
      const gR = new T.Group();
      gR.rotation.y = Math.PI * 0.25;
      const mR = box(gR, wallMat, wingW * 0.5, wallH * 0.5, -wallT * 0.5 - 0.015, wingW, wallH, wallT);
      outline(mR, lineInk, 38);
      box(gR, trimMat, wingW * 0.5, wallH + 0.04, -wallT * 0.5 - 0.015, wingW + 0.04, 0.08, wallT + 0.06);
      studioRefWallGroup.add(gR);

      const gL = new T.Group();
      gL.rotation.y = -Math.PI * 0.25;
      const mL = box(gL, wallMat, -wingW * 0.5, wallH * 0.5, -wallT * 0.5 - 0.015, wingW, wallH, wallT);
      outline(mL, lineInk, 38);
      box(gL, trimMat, -wingW * 0.5, wallH + 0.04, -wallT * 0.5 - 0.015, wingW + 0.04, 0.08, wallT + 0.06);
      studioRefWallGroup.add(gL);
    } else if (variant === 'hangingCurtain') {
      const wallW = 2.6, wallH = 2.55;
      const wMesh = box(studioRefWallGroup, wallMat, 0, wallH * 0.5, -0.22, wallW, wallH, 0.16);
      outline(wMesh, lineInk, 38);
      const beam = box(studioRefWallGroup, eaveMat, 0, 2.24, -0.02, wallW + 0.18, 0.12, 0.34);
      outline(beam, lineInk, 38);
      box(studioRefWallGroup, trimMat, 0, 2.35, 0.02, wallW + 0.28, 0.10, 0.48);
    } else {
      const wallW = 3.2, wallH = 2.68;
      const wMesh = box(studioRefWallGroup, wallMat, 0, wallH * 0.5, -0.13, wallW, wallH, 0.22);
      outline(wMesh, lineInk, 38);
      box(studioRefWallGroup, trimMat, 0, wallH + 0.04, -0.12, wallW + 0.08, 0.08, 0.28);
      box(studioRefWallGroup, trimMat, 0, 0.12, -0.11, wallW + 0.04, 0.24, 0.26);
    }
    holder.add(studioRefWallGroup);
  }

  document.getElementById('refWallToggle').addEventListener('click', (e) => {
    showRefWall = !showRefWall;
    e.target.classList.toggle('on', showRefWall);
    e.target.textContent = showRefWall ? '🧱 墙' : '🧱 无墙';
    if (st.packId && st.propId) updateRefWall(st.packId, st.propId, st.variant, null);
  });

  // --- 3D 碰撞盒实时信息（[B] 统一线框叠加由 HKColliderRegistry 全局接管） ---
  function isColliderOn() {
    return !!(window.HKColliderRegistry && typeof window.HKColliderRegistry.isVisible === 'function' && window.HKColliderRegistry.isVisible());
  }
  function refreshColliderOverlay() {
    const infoEl = document.getElementById('colliderInfo');
    if (!st.currentRoot || !HKProps.computePropColliders) {
      if (infoEl) infoEl.textContent = '无碰撞数据';
      return;
    }
    const meta = HKProps.computePropColliders(st.currentRoot);
    st.colliderMeta = { source: meta.source, count: meta.items.length };
    if (infoEl) {
      const sc = { obb: 0, capsule: 0, cylinder: 0, sphere: 0 };
      if (HKProps.inferColliderShape) {
        for (const it of meta.items) {
          const sh = HKProps.inferColliderShape(it);
          if (sc[sh] != null) sc[sh]++;
        }
      }
      const parts = [];
      if (sc.obb) parts.push(`${sc.obb}OBB`);
      if (sc.capsule) parts.push(`${sc.capsule}胶囊`);
      if (sc.cylinder) parts.push(`${sc.cylinder}圆柱`);
      if (sc.sphere) parts.push(`${sc.sphere}球`);
      const detail = parts.length ? ` · ${parts.join('/')}` : '';
      infoEl.textContent = meta.source === 'explicit'
        ? `✅ 显式精雕碰撞（${meta.items.length}件${detail}）`
        : `⚠️ 自动兜底碰撞（${meta.items.length}件${detail} · 待精雕）`;
    }
  }
  function toggleColliders() {
    if (window.HKColliderRegistry && typeof window.HKColliderRegistry.toggle === 'function') window.HKColliderRegistry.toggle();
    refreshColliderOverlay();
  }

  function rebuild(reframe) {
    while (holder.children.length) {
      const ch = holder.children[0];
      if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.disposeProp === 'function') {
        window.HKRuntime.lifecycle.disposeProp(ch);
      }
      if (ch.parent) ch.parent.remove(ch);
      ch.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
    holder.rotation.set(0, 0, 0);
    st.currentPartsMap = {};
    if (!st.packId || !st.propId) return;
    const buildOpts = {
      variant: st.variant === 'default' ? undefined : st.variant,
      seed: Number(st.seed) || 101,
      weathering: Number(st.weathering),
    };
    if (st.propId === 'bioMushrooms') { buildOpts.mode = st.bioMode; if (st.bioMode === 'normal' && st.bioSpecies !== 'auto') buildOpts.species = st.bioSpecies; }
    if ((st.propId === 'guardrail' || st.propId === 'parkBench' || st.propId === 'chainFence' || st.propId === 'streetPost') && st.damageMode && st.damageMode !== 'auto') { buildOpts.damageMode = st.damageMode; }
    const res = HKProps.buildById(st.packId, st.propId, holder, buildOpts);
    st.currentRoot = res ? res.root : null;
    st.currentSetOpen = (res && res.root && res.root.userData && typeof res.root.userData.setOpen === 'function') ? res.root.userData.setOpen : null;
    st.currentInteractables = (res && res.root && res.root.userData && Array.isArray(res.root.userData.interactables)) ? res.root.userData.interactables : [];
    st.currentElectronic = (res && res.root && res.root.userData && res.root.userData.electronicInteract) ? res.root.userData.electronicInteract : null;
    st.currentUpdate = (res && res.root && res.root.userData && typeof res.root.userData.update === 'function') ? res.root.userData.update : null;
    for (const it of st.currentInteractables) {
      if (st.openValues[it.id] !== undefined) it.setValue(st.openValues[it.id]);
    }
    holder.updateMatrixWorld(true);
    const b3 = new T.Box3().setFromObject(res.root);
    const sz = new T.Vector3(), ctr = new T.Vector3();
    let exactMinY = Infinity, exactMaxY = -Infinity;
    if (!b3.isEmpty()) {
      b3.getSize(sz); b3.getCenter(ctr);
      res.root.traverse(ch => {
        if (ch.isMesh && ch.geometry && ch.geometry.attributes.position) {
          const p = ch.geometry.attributes.position;
          const e = ch.matrixWorld.elements;
          for (let i = 0; i < p.count; i++) {
            const wy = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
            if (wy < exactMinY) exactMinY = wy;
            if (wy > exactMaxY) exactMaxY = wy;
          }
        }
      });
      res.root.position.x -= ctr.x;
      res.root.position.z -= ctr.z;
      const allowSubGround = !!(res.root.userData && res.root.userData.allowSubGround) || !!(res.meta && res.meta.allowSubGround);
      if (allowSubGround) {
        // 路表/河床向下延伸的资产（井筒 / 系泊桩）保持 y=0 基准面，不按最低地下顶点抬升成凸墩/悬空桩
        res.root.position.y = 0;
      } else {
        const baseLift = (st.variant === 'pendantLamp' || (res.meta && res.meta.mountType === 'ceiling')) ? 1.18 : 0.0;
        res.root.position.y -= (isFinite(exactMinY) ? exactMinY : b3.min.y) - baseLift;
      }
      // CRITICAL: sync matrixWorld AFTER centering/grounding so collider debug wireframes match meshes 1:1!
      holder.updateMatrixWorld(true);
    }
    st.lastSize = [Number(sz.x.toFixed(2)), Number(sz.y.toFixed(2)), Number(sz.z.toFixed(2))];
    st.currentPartsMap = res.parts || {};
    st.lastParts = Object.keys(st.currentPartsMap).filter(k => st.currentPartsMap[k] && st.currentPartsMap[k].isObject3D);
    for (const [k, o] of Object.entries(st.currentPartsMap)) if (o && o.isObject3D) o.visible = !st.hiddenParts.has(k);
    const pbEl = document.getElementById('partBar');
    if (pbEl) {
      pbEl.innerHTML = st.lastParts.map(k => `<label style="display:flex;align-items:center;gap:4px;font-size:11px;padding:2px 6px;border-radius:6px;background:rgba(47,108,90,0.09);cursor:pointer;"><input type="checkbox" data-k="${esc(k)}" ${!st.hiddenParts.has(k) ? 'checked' : ''}><code>${esc(k)}</code></label>`).join('');
      pbEl.querySelectorAll('input').forEach(cb => cb.onchange = () => {
        const k = cb.dataset.k;
        if (cb.checked) st.hiddenParts.delete(k); else st.hiddenParts.add(k);
        const obj = st.currentPartsMap[k];
        if (obj && obj.isObject3D) obj.visible = cb.checked;
      });
    }
    document.getElementById('insSize').textContent = `${st.lastSize[0]}×${st.lastSize[1]}×${st.lastSize[2]} m`;
    updateRefWall(st.packId, st.propId, st.variant, res.root.position);
    propWaterStage.manualOverride = null;
    syncPropWaterStage();
    refreshColliderOverlay();
    if (window.HKColliderRegistry && typeof window.HKColliderRegistry.refresh === 'function' && isColliderOn()) window.HKColliderRegistry.refresh();
    if (reframe) {
      const isCeil = (st.variant === 'pendantLamp' || (res.meta && res.meta.mountType === 'ceiling'));
      const allowSubGroundFrame = !!(res.root.userData && res.root.userData.allowSubGround) || !!(res.meta && res.meta.allowSubGround);
      const frameTopY = allowSubGroundFrame ? Math.max(0.08, isFinite(exactMaxY) ? exactMaxY : 0.2) : sz.y;
      const maxD = Math.max(sz.x, allowSubGroundFrame ? frameTopY : sz.y, sz.z, isCeil ? 1.85 : 0.48);
      controls.target.set(0, isCeil ? 1.15 : (allowSubGroundFrame ? frameTopY * 0.46 : Math.max(0.18, sz.y * 0.46)), 0);
      camera.position.set(16, 11.5, 18);
      camera.zoom = clamp(14.5 / maxD, 2.0, 28.0);
      camera.updateProjectionMatrix();
      controls.update();
    }
  }

  // 2. 右侧属性检视器（仅切资产或变体时重建，调 seed/weathering/parts/复制全部原位更新）
  function renderInspector() {
    const { curPack, curItem } = curMeta();
    if (!curItem) return;
    document.getElementById('insTitle').textContent = curItem.label;
    document.getElementById('insSize').textContent = `${st.lastSize[0]}×${st.lastSize[1]}×${st.lastSize[2]} m`;
    const variants = (curItem.variants && curItem.variants.length) ? curItem.variants : ['default'];
    const insBody = document.getElementById('insBody');
    insBody.innerHTML = `
      ${variants.length > 1 ? `
        <div>
          <div class="lbl"><span>变体切换 (variant)</span><span>${variants.length} 种</span></div>
          <div class="chips" id="varBar">${variants.map(v => `<button class="chip ${st.variant === v ? 'active' : ''}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>
        </div>` : ''}
      ${curItem.id === 'bioMushrooms' ? `
        <div>
          <div class="lbl"><span>生态状态 (mode)</span><span>${st.bioMode === 'bio' ? '洞穴/桥底·不覆雪' : '户外野生·支持积雪'}</span></div>
          <div class="chips" id="bioModeBar">
            <button class="chip ${st.bioMode === 'bio' ? 'active' : ''}" data-m="bio">✨ 荧光菌</button>
            <button class="chip ${st.bioMode === 'normal' ? 'active' : ''}" data-m="normal">🍄 普通野生菌</button>
          </div>
        </div>
        ${st.bioMode === 'normal' ? `
        <div>
          <div class="lbl"><span>野生菌物种 (species)</span><span>6 种形态</span></div>
          <div class="chips" id="bioSpeciesBar">
            <button class="chip ${st.bioSpecies === 'auto' ? 'active' : ''}" data-sp="auto">🎲 随种子</button>
            <button class="chip ${st.bioSpecies === 'amanita' ? 'active' : ''}" data-sp="amanita">红伞毒蝇伞</button>
            <button class="chip ${st.bioSpecies === 'porcini' ? 'active' : ''}" data-sp="porcini">敦实牛肝菌</button>
            <button class="chip ${st.bioSpecies === 'chanterelle' ? 'active' : ''}" data-sp="chanterelle">金黄鸡油菌</button>
            <button class="chip ${st.bioSpecies === 'morel' ? 'active' : ''}" data-sp="morel">蜂窝羊肚菌</button>
            <button class="chip ${st.bioSpecies === 'shiitake' ? 'active' : ''}" data-sp="shiitake">野生香菇</button>
            <button class="chip ${st.bioSpecies === 'inkcap' ? 'active' : ''}" data-sp="inkcap">奶油鬼伞</button>
          </div>
        </div>` : ''}` : ''}
      <div>
        <div class="lbl"><span>随机种子 (seed)</span></div>
        <div class="row" style="justify-content:space-between;">
          <input class="inp" id="inpSeed" type="number" value="${st.seed}">
          <button class="btn" id="btnRand" style="flex:1;">🎲 随机程序化生成</button>
        </div>
      </div>
      ${(() => {
        const rawWl = curItem.wearLevel;
        const wearStates = typeof curItem.wearStates === 'number' ? curItem.wearStates : null;
        const wl = rawWl || (wearStates === 0 || wearStates === 1 ? 'none' : (wearStates === 2 ? 'L1' : ((st.propId === 'guardrail' || st.propId === 'parkBench' || st.propId === 'chainFence' || st.propId === 'streetPost') ? 'L3' : 'L2')));
        const mt = curItem.mountType || 'ground';
        const mtLbl = { ground: '地面贴地 (y=0)', wall: '壁挂贴墙 (z=0)', ceiling: '吊顶悬挂 (y=0)', surface: '台面摆放 (y=0)' }[mt] || mt;
        if (wl === 'none') {
          return `<div><div class="lbl"><span>放置对齐规范</span><span>${mtLbl}</span></div></div>`;
        }
        if (wl === 'L1') {
          const isDirty = st.weathering >= 0.5;
          return `<div>
            <div class="lbl"><span>状态切换 (2 态) · ${mtLbl}</span><span id="wVal">${isDirty ? '废土旧化态' : '日常完好态'}</span></div>
            <div class="chips" id="wearTierBar">
              <button class="chip ${!isDirty ? 'active' : ''}" data-w="0.12" data-t="0">日常完好</button>
              <button class="chip ${isDirty ? 'active' : ''}" data-w="0.88" data-t="3">废土旧化</button>
            </div>
          </div>`;
        }
        const tLbls = wl === 'L3'
          ? ['Tier 0 · 崭新完好','Tier 1 · 日常轻旧','Tier 2 · 重度半损','Tier 3 · 废土毁坏']
          : ['Tier 0 · 原厂完好','Tier 1 · 日常轻旧','Tier 2 · 重度旧化','Tier 3 · 废土重锈'];
        const btnLbls = wl === 'L3' ? ['完好','轻旧','半损','废土毁坏'] : ['完好','轻旧','重度旧化','废土重锈'];
        return `<div>
          <div class="lbl"><span>${wl} 材质做旧 (4 态) · ${mtLbl}</span><span id="wVal">${tLbls[HKProps.getWearTier(st.weathering)]}</span></div>
          <div class="chips" id="wearTierBar">
            ${[0.08, 0.38, 0.68, 0.95].map((v, t) => `<button class="chip ${HKProps.getWearTier(st.weathering) === t ? 'active' : ''}" data-w="${v}" data-t="${t}">${btnLbls[t]}</button>`).join('')}
          </div>
        </div>`;
      })()}
      ${(st.propId === 'guardrail' || st.propId === 'parkBench' || st.propId === 'chainFence' || st.propId === 'streetPost') ? `<div>
        <div class="lbl"><span>损毁形态（AI 可显式指定）</span><span>${esc(st.damageMode)}</span></div>
        <div class="chips" id="dmgModeBar">
          ${(st.propId === 'guardrail' ? [
            { id: 'auto', lbl: '自动随机' },
            { id: 'dent', lbl: '中段撞凹' },
            { id: 'lean', lbl: '单柱歪斜' },
            { id: 'brokenMid', lbl: '中段撞断' },
            { id: 'uprooted', lbl: '根部弯倒' },
            { id: 'shearedCollapse', lbl: '剪断塌落' },
            { id: 'cantilever', lbl: '断柱悬臂' },
          ] : st.propId === 'parkBench' ? [
            { id: 'auto', lbl: '自动随机' },
            { id: 'looseSlats', lbl: '单端脱钉' },
            { id: 'snappedCenter', lbl: '座板砸断' },
            { id: 'strippedRuin', lbl: '腐朽空架' },
            { id: st.variant === 'concreteBase' ? 'crackedPier' : 'overturned', lbl: st.variant === 'concreteBase' ? '墩裂臂弯' : '整椅翻倒' },
          ] : st.propId === 'chainFence' ? [
            { id: 'auto', lbl: '按档位默认' },
            { id: 'meshBreach', lbl: '1·破洞(杆断/存)' },
            { id: 'bentMidPost', lbl: '2·中柱内弯' },
            { id: 'topBarSnap', lbl: '3·顶杆断裂' },
            { id: 'sideCollapse', lbl: '4·端柱剪塌' },
            { id: 'curbBreach', lbl: '5·崩墙掀网' },
          ] : [
            { id: 'auto', lbl: '按档位默认' },
            { id: 'leaning', lbl: '1·整杆倾斜' },
            { id: 'bentNeck', lbl: '2·中段折弯' },
            { id: 'headDamage', lbl: '3·顶部歪损' },
            { id: 'snappedPole', lbl: '4·齐根折倒' },
            { id: 'strippedRuin', lbl: '5·牌罩脱落' },
          ]).map(m => `<button class="chip ${st.damageMode === m.id ? 'active' : ''}" data-dm="${m.id}">${m.lbl}</button>`).join('')}
        </div>
      </div>` : ''}
      ${st.currentElectronic ? `<div style="background:rgba(196,130,38,0.09);border:1px solid rgba(196,130,38,0.28);border-radius:8px;padding:7px 8px;">
        <div class="lbl" style="margin-bottom:4px;"><span>⚡ ${esc(st.currentElectronic.label)}</span><span id="elClicks" style="font-size:10px;opacity:.75;">已点击 ${st.currentElectronic.clickCount} 次</span></div>
        <div id="elStatus" style="font-size:11px;line-height:1.4;color:#2c3430;margin-bottom:6px;">${esc(st.currentElectronic.statusText)}</div>
        <div style="display:flex;gap:6px;">
          <button class="btn" id="btnElTrigger" style="flex:1;padding:5px 8px;font-size:11.5px;">⚡ 点击交互（也可直接点模型）</button>
          <button class="chip" id="btnElReset" style="padding:4px 8px;">↺ 重置</button>
        </div>
      </div>` : ''}
      ${st.currentInteractables.length ? `<div>
        <div class="lbl"><span>🚪 可交互组件 (${st.currentInteractables.length})</span><span style="opacity:.65;font-size:10px;">interactables</span></div>
        <div id="interactList" style="display:flex;flex-direction:column;gap:6px;">
          ${st.currentInteractables.map(it => {
            const typeMap = { detachable: '可拆卸组件', slide: '固定轨道', hinge: '铰链开合', pickup: '可拾取道具', rotate: '旋转联动' };
            const badge = typeMap[it.type] || '可交互';
            const val = Math.round(((st.openValues[it.id] !== undefined ? st.openValues[it.id] : it.value) || 0) * 100);
            return `<div style="background:rgba(47,108,90,0.06);border-radius:7px;padding:5px 7px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;margin-bottom:3px;">
                <span>${esc(it.label)} <span style="font-size:9.5px;padding:1px 5px;border-radius:4px;background:rgba(47,108,90,0.16);color:#1f4e40;">${badge}</span></span>
                <span class="it-pct" data-id="${esc(it.id)}">${val}%</span>
              </div>
              <input type="range" class="rng-it" data-id="${esc(it.id)}" min="0" max="100" value="${val}" style="width:100%;accent-color:#2f6c5a;margin:0;">
            </div>`;
          }).join('')}
        </div>
      </div>` : ''}
      <div>
        <div class="lbl"><span>parts 可拆部件显隐</span><span class="link" id="btnAllParts">全显</span></div>
        <div class="chips" id="partBar">${st.lastParts.map(k => `<label style="display:flex;align-items:center;gap:4px;font-size:11px;padding:2px 6px;border-radius:6px;background:rgba(47,108,90,0.09);cursor:pointer;">
          <input type="checkbox" data-k="${esc(k)}" ${!st.hiddenParts.has(k) ? 'checked' : ''}><code>${esc(k)}</code>
        </label>`).join('')}</div>
      </div>
      <div style="font-size:10.5px;opacity:.88;line-height:1.45;">
        <div>来源：<code>${esc(curPack.id)}/${esc(curItem.id)}</code></div>
        <div style="margin-top:2px;">碰撞：<span id="colliderInfo">${st.colliderMeta ? (st.colliderMeta.source === 'explicit' ? `✅ 显式精雕碰撞（${st.colliderMeta.count} 件）` : `⚠️ 自动兜底碰撞（${st.colliderMeta.count} 件）`) : '加载中'}</span></div>
        ${curItem.usageNote ? `<div style="margin-top:2px;">${esc(curItem.usageNote)}</div>` : ''}
      </div>
      <div class="code" id="codeSnippet">${esc(buildSnippet(curItem))}</div>
      <button class="btn" id="btnCopy">📋 复制调用代码</button>
    `;

    const syncSnippet = () => {
      const el = document.getElementById('codeSnippet');
      if (el) el.textContent = buildSnippet(curItem);
      const cp = document.getElementById('btnCopy');
      if (cp) cp.textContent = '📋 复制调用代码';
    };

    const syncElUI = () => {
      if (!st.currentElectronic) return;
      const sEl = document.getElementById('elStatus');
      const cEl = document.getElementById('elClicks');
      if (sEl) sEl.textContent = st.currentElectronic.statusText + (st.currentElectronic.audioHint && st.currentElectronic.audioHint !== 'none' ? `  [${st.currentElectronic.audioHint}]` : '');
      if (cEl) cEl.textContent = `已点击 ${st.currentElectronic.clickCount} 次`;
    };
    window.__syncElectronicUI = syncElUI;
    document.getElementById('btnElTrigger')?.addEventListener('click', () => { if (st.currentElectronic) { st.currentElectronic.trigger(); syncElUI(); refreshColliderOverlay(); if (window.HKColliderRegistry && typeof window.HKColliderRegistry.refresh === 'function' && isColliderOn()) window.HKColliderRegistry.refresh(); } });
    document.getElementById('btnElReset')?.addEventListener('click', () => { if (st.currentElectronic) { st.currentElectronic.reset(); syncElUI(); refreshColliderOverlay(); if (window.HKColliderRegistry && typeof window.HKColliderRegistry.refresh === 'function' && isColliderOn()) window.HKColliderRegistry.refresh(); } });
    insBody.querySelectorAll('.rng-it').forEach(rng => {
      rng.addEventListener('input', () => {
        const id = rng.dataset.id;
        const v = Number(rng.value) / 100;
        st.openValues[id] = v;
        const it = st.currentInteractables.find(x => x.id === id);
        if (it) it.setValue(v);
        const pct = insBody.querySelector(`.it-pct[data-id="${id}"]`);
        if (pct) pct.textContent = Math.round(v * 100) + '%';
        refreshColliderOverlay();
      });
    });
    insBody.querySelectorAll('#varBar .chip').forEach(el => el.addEventListener('click', () => {
      st.variant = el.dataset.v;
      st.hiddenParts.clear();
      st.damageMode = 'auto';
      st.openAmount = 0;
      st.openValues = {};
      rebuild(true);
      renderInspector();
    }));
    insBody.querySelectorAll('#bioModeBar .chip').forEach(el => el.addEventListener('click', () => {
      st.bioMode = el.dataset.m;
      rebuild(false);
      renderInspector();
    }));
    insBody.querySelectorAll('#bioSpeciesBar .chip').forEach(el => el.addEventListener('click', () => {
      st.bioSpecies = el.dataset.sp;
      rebuild(false);
      renderInspector();
    }));
    document.getElementById('inpSeed')?.addEventListener('change', e => {
      st.seed = parseInt(e.target.value, 10) || 1;
      rebuild(false);
      syncSnippet();
    });
    document.getElementById('btnRand')?.addEventListener('click', () => {
      st.seed = Math.floor(1 + Math.random() * 9999);
      const inp = document.getElementById('inpSeed');
      if (inp) inp.value = String(st.seed);
      rebuild(false);
      syncSnippet();
    });
    insBody.querySelectorAll('#dmgModeBar .chip').forEach(el => el.addEventListener('click', () => {
      st.damageMode = el.dataset.dm;
      if (st.damageMode !== 'auto') {
        const isT2 = (st.damageMode === 'dent' || st.damageMode === 'lean' || st.damageMode === 'looseSlats' || st.damageMode === 'bentMidPost' || st.damageMode === 'leaning');
        st.weathering = isT2 ? 0.68 : 0.95;
      }
      rebuild(false);
      renderInspector();
    }));
    insBody.querySelectorAll('#wearTierBar .chip').forEach(el => el.addEventListener('click', () => {
      st.weathering = parseFloat(el.dataset.w);
      st.damageMode = 'auto';
      rebuild(false);
      renderInspector();
    }));
    document.getElementById('btnAllParts')?.addEventListener('click', () => {
      st.hiddenParts.clear();
      for (const o of Object.values(st.currentPartsMap)) if (o && o.isObject3D) o.visible = true;
      insBody.querySelectorAll('#partBar input').forEach(cb => { cb.checked = true; });
    });
    insBody.querySelectorAll('#partBar input').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) st.hiddenParts.delete(cb.dataset.k); else st.hiddenParts.add(cb.dataset.k);
      const o = st.currentPartsMap[cb.dataset.k];
      if (o) o.visible = cb.checked;
    }));
    document.getElementById('btnCopy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(buildSnippet(curItem));
        const cp = document.getElementById('btnCopy');
        if (cp) cp.textContent = '✅ 已复制调用代码';
      } catch (_e) {}
    });
  }

  function selectItem(packId, propId, scrollIntoView) {
    st.packId = packId;
    st.propId = propId;
    const pk = packs.find(x => x.id === packId);
    const it = pk && pk.items.find(x => x.id === propId);
    st.variant = (it && it.variants && it.variants[0]) || 'default';
    st.hiddenParts.clear();
    rebuild(true);
    syncActiveInCatalog(!!scrollIntoView);
    renderInspector();
  }

  function stepItem(delta) {
    if (st.activeTab === 'wildlife') {
      stepWildlife(delta);
      return;
    }
    const vis = getVisibleFlatItems();
    const list = vis.length ? vis : flatItems;
    if (!list.length) return;
    const idx = (Math.max(0, curFlatIdx()) + delta + list.length) % list.length;
    const next = list[idx];
    selectItem(next.packId, next.propId, true);
  }

  // 3. 固定顶部导航与右侧折叠绑定
  document.getElementById('btnPrev').addEventListener('click', () => stepItem(-1));
  document.getElementById('btnNext').addEventListener('click', () => stepItem(1));
  document.getElementById('btnSpin').addEventListener('click', (e) => {
    st.autoSpin = !st.autoSpin;
    e.currentTarget.classList.toggle('on', st.autoSpin);
    e.currentTarget.textContent = st.autoSpin ? '⏸' : '🔄';
  });
  document.getElementById('btnFit').addEventListener('click', () => {
    if (st.activeTab === 'wildlife') frameCurrentWildlife();
    else rebuild(true);
  });
  document.getElementById('insHeader').addEventListener('click', () => {
    const col = document.getElementById('inspector').classList.toggle('collapsed');
    document.getElementById('insArrow').textContent = col ? '▸' : '▾';
  });

  // 4. 本地服务底部导出/合入快捷栏（弹窗式合入，不挤占左侧目录）
  const localFooterEl = document.getElementById('localFooter');
  function syncFooterButtons() {
    const btnSel = document.getElementById('btnExpSel');
    if (btnSel) btnSel.textContent = `📤 导出已勾 ${st.exportPacks.size} 包`;
    const btnAll = document.getElementById('btnSelAllPacks');
    if (btnAll) btnAll.textContent = st.exportPacks.size === packs.length ? '清空' : '全选';
  }
  function setFootLog(msg) {
    const el = document.getElementById('footLog');
    if (!el) return;
    if (!msg) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="log ${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</div>`
      + (msg.downloadUrl ? `<div style="margin-top:4px;"><a class="link" href="${esc(msg.downloadUrl)}" download="${esc(msg.filename || '')}">⬇ 再次下载 ${esc(msg.filename || '')}</a></div>` : '');
  }
  if (isLocalServer) {
    localFooterEl.style.display = 'flex';
    localFooterEl.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <span style="font-size:11px;font-weight:800;opacity:.82;">独立导出 / 合并主库</span>
        <span class="link" id="btnSelAllPacks">清空</span>
      </div>
      <div class="row">
        <button class="btn primary" id="btnExpSel" style="flex:1;">📤 导出已勾 ${packs.length} 包</button>
        <button class="btn" id="btnOpenIngest">📥 合入主库</button>
      </div>
      <div id="footLog"></div>
    `;
    document.getElementById('btnSelAllPacks').addEventListener('click', () => {
      const checkAll = st.exportPacks.size !== packs.length;
      st.exportPacks.clear();
      if (checkAll) packs.forEach(p => st.exportPacks.add(p.id));
      packListEl.querySelectorAll('.exp-cb').forEach(cb => { cb.checked = checkAll; });
      syncFooterButtons();
    });
    const doExport = async (packList) => {
      const btn = document.getElementById('btnExpSel');
      if (btn) btn.disabled = true;
      setFootLog({ ok: true, text: '正在导出独立资产库工坊...' });
      try {
        const r = await fetch('/api/props/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ packs: packList }) });
        const d = await r.json();
        if (!r.ok || !d.ok) setFootLog({ ok: false, text: d.error || '导出失败' });
        else {
          setFootLog({ ok: true, text: `已导出 ${d.distRelPath} (${d.lines} 行)`, downloadUrl: d.downloadUrl, filename: d.filename });
          triggerDownload(d.downloadUrl, d.filename);
        }
      } catch (err) { setFootLog({ ok: false, text: String(err) }); }
      finally { if (btn) btn.disabled = false; }
    };
    document.getElementById('btnExpSel').addEventListener('click', () => doExport(st.exportPacks.size ? Array.from(st.exportPacks) : ['all']));

    const backdrop = document.getElementById('ingestBackdrop');
    const ingTextEl = document.getElementById('ingText');
    const ingDiffRow = document.getElementById('ingDiffRow');
    const ingLogEl = document.getElementById('ingLog');
    document.getElementById('btnOpenIngest').addEventListener('click', () => backdrop.classList.add('open'));
    document.getElementById('btnCloseIngest').addEventListener('click', () => backdrop.classList.remove('open'));
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.classList.remove('open'); });
    document.querySelectorAll('input[name=ingM]').forEach(r => r.addEventListener('change', () => {
      st.ingestMode = r.value;
      ingDiffRow.style.display = st.ingestMode === 'html' ? 'flex' : 'none';
    }));
    document.getElementById('ingFile').addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      st.ingestFile = f.name;
      st.ingestText = await f.text();
      ingTextEl.value = st.ingestText;
      if (f.name.endsWith('.html') && st.ingestText.includes('HIKARI_PROP_STUDIO_SHA256')) {
        st.ingestMode = 'html';
        const rad = document.querySelector('input[name=ingM][value=html]');
        if (rad) rad.checked = true;
        ingDiffRow.style.display = 'flex';
      }
    });
    ingTextEl.addEventListener('input', e => { st.ingestText = e.target.value; });
    document.getElementById('ingDiff').addEventListener('change', e => { st.allowDiff = e.target.checked; });
    document.getElementById('btnDoIng').addEventListener('click', async () => {
      const btn = document.getElementById('btnDoIng');
      btn.disabled = true;
      ingLogEl.innerHTML = '<div class="log ok">正在执行 3 道门禁（语法 + Three.js 冒烟 + 零电灯红线）...</div>';
      try {
        const r = await fetch('/api/props/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: st.ingestMode, content: st.ingestText, sourceName: st.ingestFile, allowCoreDiff: st.allowDiff }) });
        const d = await r.json();
        if (!r.ok || !d.ok) ingLogEl.innerHTML = `<div class="log err">${esc(d.error || '门禁未通过')}</div>`;
        else {
          ingLogEl.innerHTML = `<div class="log ok">${esc(`合入成功！更新包：${(d.updatedPacks || []).join(', ')}\n备份：${d.backupDir}\n${d.log || ''}`)}</div>
            <div style="margin-top:6px;"><button class="btn primary" id="btnReloadAfterIng">🔄 刷新展厅加载最新资产</button></div>`;
          document.getElementById('btnReloadAfterIng')?.addEventListener('click', () => window.location.reload());
        }
      } catch (err) { ingLogEl.innerHTML = `<div class="log err">${esc(String(err))}</div>`; }
      finally { btn.disabled = false; }
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); stepItem(-1); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); stepItem(1); }
    else if (e.key === 'Escape') { document.getElementById('ingestBackdrop').classList.remove('open'); }
  });

  // --- 光坂町主场景同源 7 种天气系统（与 WorldState / HKWeatherUniforms / envDirector 实时联动） ---
  let curEnvMode = 'day';
  let manualSnowOverride = null; // null 表示跟随天气，boolean 表示手动覆盖
  let weatherMode = 'clear';
  const envDirector = (window.HKRuntime && window.HKRuntime.envDirector) || null;
  const envPresets = (envDirector && envDirector.PRESETS) || { day: {}, dusk: {}, night: {} };
  const weatherTargets = (envDirector && envDirector.WEATHER_TARGETS) || { clear: {} };

  function applyStudioLighting(flashBoost = 0) {
    const ed = window.HKRuntime && window.HKRuntime.envDirector;
    if (!ed || typeof ed.applyStudioPreset !== 'function') return;
    ed.applyStudioPreset(curEnvMode, {
      sun, sky, bounce, renderer, scene,
      weather: weatherTargets[weatherMode] || weatherTargets.clear,
      flashBoost,
    });
  }

  function setEnvMode(mode) {
    curEnvMode = envPresets[mode] ? mode : 'day';
    document.body.classList.toggle('night', curEnvMode === 'night');
    document.querySelectorAll('#envBar [data-env]').forEach(b => b.classList.toggle('on', b.dataset.env === curEnvMode));
    applyStudioLighting(0);
  }

  // 展台轻量天气粒子：斜落雨丝 + 飘雪片 + 强风翻飞落叶
  const wxGroup = new T.Group();
  wxGroup.name = 'studio_weather_fx';
  scene.add(wxGroup);

  const rainCnt = 140;
  const rainArr = new Float32Array(rainCnt * 6);
  const rainSeeds = [];
  for (let i = 0; i < rainCnt; i++) {
    rainSeeds.push({ x: (Math.random() - 0.5) * 9, y: Math.random() * 6.5, z: (Math.random() - 0.5) * 9, spd: 8.5 + Math.random() * 4.5, len: 0.22 + Math.random() * 0.16 });
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainArr, 3));
  const rainMat = new T.LineBasicMaterial({ color: 0xdff6f8, transparent: true, opacity: 0.0, depthWrite: false });
  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  wxGroup.add(rainLines);

  const snowCnt = 140;
  const snowArr = new Float32Array(snowCnt * 3);
  const snowSeeds = [];
  for (let i = 0; i < snowCnt; i++) {
    snowSeeds.push({ x: (Math.random() - 0.5) * 9, y: Math.random() * 6.5, z: (Math.random() - 0.5) * 9, ph: Math.random() * Math.PI * 2, spd: 0.8 + Math.random() * 0.9 });
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.BufferAttribute(snowArr, 3));
  const snowMat = new T.PointsMaterial({ color: 0xf7fbff, size: 0.085, transparent: true, opacity: 0.0, depthWrite: false });
  const snowPoints = new T.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  wxGroup.add(snowPoints);

  const leafFxCnt = 16;
  const _lfShape = new T.Shape();
  _lfShape.moveTo(0, -0.045);
  _lfShape.bezierCurveTo(0.036, -0.028, 0.040, 0.020, 0, 0.052);
  _lfShape.bezierCurveTo(-0.040, 0.020, -0.036, -0.028, 0, -0.045);
  const leafFxGeo = new T.ShapeGeometry(_lfShape, 6);
  const leafFxMat = new T.MeshBasicMaterial({ color: 0xb8743a, side: T.DoubleSide, transparent: true, opacity: 0.0 });
  const leafFxList = [];
  for (let i = 0; i < leafFxCnt; i++) {
    const m = new T.Mesh(leafFxGeo, leafFxMat);
    m.userData = { x: (Math.random() - 0.5) * 8, y: 0.4 + Math.random() * 4.2, z: (Math.random() - 0.5) * 8, ph: Math.random() * 6.28, spd: 2.2 + Math.random() * 2.2 };
    m.visible = false;
    wxGroup.add(m);
    leafFxList.push(m);
  }

  function syncSnowBtnUI() {
    const btn = document.getElementById('snowToggle');
    const on = globalSnowUniform.value >= 0.45;
    btn.classList.toggle('on', on);
    btn.textContent = on ? '❄️ 积雪' : '❄️ 雪';
  }

  function setStudioWeather(w) {
    weatherMode = weatherTargets[w] ? w : 'clear';
    WorldState.weather = weatherMode;
    manualSnowOverride = null;
    document.querySelectorAll('#weatherBar [data-weather]').forEach(b => b.classList.toggle('on', b.dataset.weather === weatherMode));
    if (window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.publishFrame === 'function') {
      const wt = weatherTargets[weatherMode] || weatherTargets.clear;
      const ep = envPresets[curEnvMode] || envPresets.day || {};
      window.HKRuntime.envDirector.publishFrame({
        time: (window.HKRuntime && window.HKRuntime.uniformBus && window.HKRuntime.uniformBus.getState().time) || 0,
        windStrength: typeof wt.wind === 'number' ? wt.wind : 0.15,
        rainLevel: typeof wt.rain === 'number' ? wt.rain : 0,
        wetness: typeof wt.wet === 'number' ? wt.wet : 0,
        snowCover: typeof wt.snowGround === 'number' ? wt.snowGround : 0,
        nightK: typeof ep.nightK === 'number' ? ep.nightK : 0,
        sunsetK: typeof ep.sunsetK === 'number' ? ep.sunsetK : 0,
        waterLevel: WorldState.waterLevel,
        season: WorldState.season || 'summer',
      });
    }
    applyStudioLighting(0);
  }
  window.setStudioWeather = setStudioWeather;
  window.setEnvMode = setEnvMode;

  document.querySelectorAll('#weatherBar [data-weather]').forEach(btn => {
    btn.addEventListener('click', () => setStudioWeather(btn.dataset.weather));
  });

  // Single canonical envBar listener routed through HKRuntime.envDirector
  document.querySelectorAll('#envBar [data-env]').forEach(btn => btn.addEventListener('click', () => setEnvMode(btn.dataset.env)));
  setEnvMode('day');

  document.getElementById('snowToggle').addEventListener('click', () => {
    const on = globalSnowUniform.value < 0.5;
    manualSnowOverride = on;
    globalSnowUniform.value = on ? 1.0 : 0.0;
    syncSnowBtnUI();
  });

  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    const asp = w / h, vis = Math.max(24, 30 / asp);
    camera.left = -vis * asp * 0.5; camera.right = vis * asp * 0.5;
    camera.top = vis * 0.5; camera.bottom = -vis * 0.5;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe(viewport);
  resize();
  // ============================================================================
  // 🐾 Tab 2: 动物动作资产库（与主世界 100% 同源 core/wildlife/species/*.js）
  // ============================================================================
  st.activeTab = 'props';
  const wlManifest = window.HIKARI_WILDLIFE_MANIFEST || { packs: [], actionLabels: {}, movementModes: {} };
  const wlPacks = Array.isArray(wlManifest.packs) ? wlManifest.packs : [];
  const wlActionLabels = wlManifest.actionLabels || {};
  const wlFlatItems = [];
  for (const p of wlPacks) {
    for (const it of (p.items || [])) {
      wlFlatItems.push({ packId: p.id, pack: p, item: it, spawnKey: it.spawnKey });
    }
  }
  const wlState = {
    spawnKey: wlFlatItems[0] ? wlFlatItems[0].spawnKey : '',
    animators: [],
    envState: {
      mode: 'auto', activeId: null, lockedAction: null, actionSeq: 0,
      weather: 'clear', time: 'day', hour: 13.5, needShelter: false, debugBounds: false
    },
    currentEntities: [],
    hitTargets: [],
    toastText: '',
    host: null,
    waterVisual: null,
    hasWireZap: false,
  };
  const wlListEl = document.getElementById('wildlifeList');
  const wlItemEls = new Map();

  function getVisibleWlItems() {
    const q = (_scopeState.search || '').trim().toLowerCase();
    return wlFlatItems.filter(x => {
      if (_scopeState.wildlifeKeys.size > 0 && !_scopeState.wildlifeKeys.has(x.spawnKey)) return false;
      if (_scopeState.zoneIds.length > 0 && _scopeState.wildlifeKeys.size === 0) return false;
      if (q) {
        const hay = `${x.item.label || ''} ${x.spawnKey} ${x.pack.label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
  const _initVisWl = getVisibleWlItems();
  if (_initVisWl.length && (!wlState.spawnKey || !_initVisWl.some(x => x.spawnKey === wlState.spawnKey))) {
    wlState.spawnKey = _initVisWl[0].spawnKey;
  }

  function buildWildlifeCatalogOnce() {
    if (!wlListEl) return;
    wlItemEls.clear();
    if (!wlPacks.length) {
      wlListEl.innerHTML = '<div style="padding:12px;font-size:12px;opacity:.7;">当前未加载动物动作包。</div>';
      return;
    }
    const modeTag = { ground_waypoints: '地面路点', water_zone: '水域游动', air_perch: '空中栖息' };
    const vis = getVisibleWlItems();
    let groups = [];
    if (_scopeState.groupBy === 'zone' && zoneUsageList.length) {
      for (const zu of zoneUsageList) {
        const wset = new Set(zu.wildlifeSpawns || []);
        const items = vis.filter(x => wset.has(x.spawnKey));
        if (!items.length) continue;
        groups.push({ id: `wlz_${zu.id}`, label: `${String(zu.num || '').padStart(2, '0')} · ${zu.name.split('（')[0].split('・')[0]}`, items });
      }
    } else if (_scopeState.groupBy === 'trait') {
      const mMap = new Map();
      for (const x of vis) {
        const m = x.item.movementMode || 'ground_waypoints';
        const lbl = modeTag[m] || m;
        if (!mMap.has(m)) mMap.set(m, { id: `wlm_${m}`, label: lbl, items: [] });
        mMap.get(m).items.push(x);
      }
      groups = Array.from(mMap.values());
    } else {
      for (const p of wlPacks) {
        const items = vis.filter(x => x.packId === p.id);
        if (!items.length) continue;
        groups.push({ id: p.id, label: p.label, items });
      }
    }

    if (!groups.length) {
      wlListEl.innerHTML = '<div style="padding:14px;font-size:12px;opacity:.7;text-align:center;">当前场景未声明动物或无匹配结果</div>';
      updateScopeBannerUI();
      return;
    }

    wlListEl.innerHTML = groups.map(g => `
      <div class="pack" data-wl-pack="${esc(g.id)}">
        <div class="pack-h" data-wl-toggle="${esc(g.id)}">
          <span><span class="p-arrow">▾</span> 🐾 ${esc(g.label)} <span style="opacity:.65;font-weight:600;">(${g.items.length}组)</span></span>
        </div>
        <div class="pack-l">
          ${g.items.map(x => `<div class="item${x.spawnKey === wlState.spawnKey ? ' active' : ''}" data-spawn="${esc(x.spawnKey)}">
            <span class="item-name">${esc(x.item.label)}</span>
            <span class="item-tag">${esc(modeTag[x.item.movementMode] || x.item.movementMode || '动物')}</span>
          </div>`).join('')}
        </div>
      </div>`).join('');

    wlListEl.querySelectorAll('.pack').forEach(box => {
      const hd = box.querySelector('.pack-h');
      const arrow = box.querySelector('.p-arrow');
      const list = box.querySelector('.pack-l');
      hd.addEventListener('click', () => {
        const col = list.classList.toggle('collapsed');
        arrow.textContent = col ? '▸' : '▾';
      });
    });
    wlListEl.querySelectorAll('.item').forEach(el => {
      const sk = el.dataset.spawn;
      if (!wlItemEls.has(sk)) wlItemEls.set(sk, el);
      el.addEventListener('click', () => selectWildlife(sk, false));
    });
    updateScopeBannerUI();
  }

  function clearWildlifeStage() {
    wlState.animators.length = 0;
    wlState.currentEntities = [];
    wlState.hitTargets = [];
    wlState.host = null;
    wlState.waterVisual = null;
    wlState.hasWireZap = false;
    while (wildlifeHolder.children.length) {
      const ch = wildlifeHolder.children[0];
      wildlifeHolder.remove(ch);
      ch.traverse(o => {
        if (o.geometry && o.geometry.dispose && o.geometry !== (window.HKWildlife && window.HKWildlife.kit && window.HKWildlife.kit.sphere)) {
          try { o.geometry.dispose(); } catch (_) {}
        }
      });
    }
    wildlifeHolder.rotation.set(0, 0, 0);
  }

  function triggerStudioWireZap(hitPt) {
    const pt = hitPt || V(0, 1.32, 0);
    if (wlState.host && wlState.host.StudioVFX && typeof wlState.host.StudioVFX.spawnElectricSparks === 'function') {
      wlState.host.StudioVFX.spawnElectricSparks(pt.x, pt.y, pt.z, 24);
    }
    if (typeof SFX !== 'undefined' && SFX && typeof SFX.electricZap === 'function') {
      try { SFX.electricZap(pt); } catch (_) {}
    }
    for (const ent of wlState.currentEntities) {
      if (ent && typeof ent.zapNearest === 'function') ent.zapNearest(pt);
      if (ent && typeof ent.onWireZap === 'function') ent.onWireZap();
    }
    wlState.toastText = '⚡ 电线迸出高压电火花，触电/惊飞麻雀！（与主场景 100% 同步）';
    const box = document.getElementById('wlToastBox');
    if (box) { box.style.display = 'block'; box.className = 'log ok'; box.textContent = wlState.toastText; }
  }

  function addStudioHabitatStage(habitat, spawnKey, host) {
    const habGroup = new T.Group();
    habGroup.name = 'StudioHabitatRef';
    const isWaterHab = (habitat === 'water' || habitat === 'waterfowl' || habitat === 'amphibian');
    // 水生/水禽/涉禽使用「真凹陷剖面水池 + 主世界同源 HKProps.Water 光学水体」，彻底隐藏实体转盘，绝不遮鱼埋鸟！
    plinthGroup.visible = !isWaterHab;

    if (isWaterHab) {
      const bedY = host.bedY;
      const basinR = 2.08;
      // 1) 由 host.studioBedAt(x, z) 逐顶点直接生成的连续高低斜坡河床（视觉地形 === 物理高度 0.000mm 误差，绝不穿模！）
      const radialSegs = 22, angularSegs = 48;
      const bedPositions = [];
      const bedColors = [];
      const bedIndices = [];
      const cDeep = new T.Color(0x5e6e65);
      const cMid  = new T.Color(0x88816a);
      const cDry  = new T.Color(0xb4aa8e);
      const cTmp  = new T.Color();
      const pushVert = (vx, vz) => {
        const vy = host.studioBedAt(vx, vz);
        bedPositions.push(vx, vy, vz);
        const hU = clamp((vy - (-0.52)) / 0.56, 0, 1);
        if (hU < 0.5) cTmp.copy(cDeep).lerp(cMid, hU * 2);
        else cTmp.copy(cMid).lerp(cDry, (hU - 0.5) * 2);
        bedColors.push(cTmp.r, cTmp.g, cTmp.b);
      };
      pushVert(0, 0);
      for (let ri = 1; ri <= radialSegs; ri++) {
        const rad = (ri / radialSegs) * basinR;
        for (let ai = 0; ai < angularSegs; ai++) {
          const ang = (ai / angularSegs) * TAU;
          pushVert(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
      }
      for (let ai = 0; ai < angularSegs; ai++) {
        const nextAi = (ai + 1) % angularSegs;
        bedIndices.push(0, 1 + nextAi, 1 + ai);
      }
      for (let ri = 1; ri < radialSegs; ri++) {
        const ringA = 1 + (ri - 1) * angularSegs;
        const ringB = 1 + ri * angularSegs;
        for (let ai = 0; ai < angularSegs; ai++) {
          const nextAi = (ai + 1) % angularSegs;
          const a = ringA + ai, b = ringA + nextAi;
          const c = ringB + ai, d = ringB + nextAi;
          bedIndices.push(a, b, d, a, d, c);
        }
      }
      const bedGeo = new T.BufferGeometry();
      bedGeo.setAttribute('position', new T.Float32BufferAttribute(bedPositions, 3));
      bedGeo.setAttribute('color', new T.Float32BufferAttribute(bedColors, 3));
      bedGeo.setIndex(bedIndices);
      bedGeo.computeVertexNormals();
      const bedMesh = new T.Mesh(bedGeo, new T.MeshToonMaterial({ color: 0xffffff, vertexColors: true }));
      bedMesh.name = 'StudioRiverbedHeightfield';
      bedMesh.receiveShadow = true;
      habGroup.add(bedMesh);

      // 外圈剖面底裙（openEnded=true 仅做侧面外裙，绝不与河床顶面产生 Z-fighting 闪烁！）
      const skirtH = 0.68;
      const skirtGeo = new T.CylinderGeometry(basinR, basinR + 0.10, skirtH, 48, 1, true);
      const skirtPos = skirtGeo.attributes.position;
      for (let vi = 0; vi < skirtPos.count; vi++) {
        const vy = skirtPos.getY(vi);
        if (vy > 0) {
          skirtPos.setY(vi, host.studioBedAt(skirtPos.getX(vi), skirtPos.getZ(vi)));
        } else {
          skirtPos.setY(vi, bedY - 0.14);
        }
      }
      skirtGeo.computeVertexNormals();
      const skirtMesh = new T.Mesh(skirtGeo, toon(0x7d7664));
      skirtMesh.receiveShadow = true;
      habGroup.add(skirtMesh);
      const bottomCap = new T.Mesh(new T.CircleGeometry(basinR + 0.10, 48), toon(0x6d6656));
      bottomCap.rotation.x = Math.PI * 0.5;
      bottomCap.position.y = bedY - 0.14;
      habGroup.add(bottomCap);

      // 河底鹅卵石（全部同步注册至 HK.Collide + STATIC_OBSTACLES，鸭/小鸭/白鹭/鱼/蝾螈真实绕行零穿模！）
      const pebbleMatA = toon(0x6d746e);
      const pebbleMatB = toon(0x8e8674);
      const pebCoords = [
        [ 0.92,  0.62, 0.16], [ 0.78, -0.78, 0.18],
        [-0.55,  0.98, 0.15], [-0.52, -0.95, 0.15],
      ];
      const regObs = [];
      pebCoords.forEach(([px, pz, pr], idx) => {
        const py = host.studioBedAt(px, pz);
        const stMesh = new T.Mesh(new T.SphereGeometry(pr, 10, 8), idx % 2 ? pebbleMatA : pebbleMatB);
        stMesh.scale.set(1.22, 0.48, 1.0);
        stMesh.position.set(px, py + pr * 0.24, pz);
        stMesh.receiveShadow = true;
        stMesh.castShadow = true;
        habGroup.add(stMesh);
        regObs.push({ x: px, z: pz, r: pr * 1.18, y0: py - 0.05, y1: py + pr * 0.78, label: 'studio_pebble_' + idx });
      });
      if (typeof host.registerStudioObstacles === 'function') host.registerStudioObstacles(regObs);

      // 2) 主世界同源 HKProps.Water 三渲二物理光学水体（焦散/波光/昼夜天光反射 + 透明剖面水柱 + 动物游动波纹直连！）
      const W = window.HKProps && window.HKProps.Water;
      const waterR = basinR - 0.03;
      const surfMat = (W && typeof W.createSurfaceMaterial === 'function')
        ? W.createSurfaceMaterial('open', { shape: 1, width: waterR * 2, depth: waterR * 2, dirty: 0.12, opacity: 0.80, waveAmp: 0.006 })
        : new T.MeshToonMaterial({ color: 0x52a8bc, transparent: true, opacity: 0.62, depthWrite: false });
      const surfMesh = new T.Mesh(new T.PlaneGeometry(waterR * 2, waterR * 2, 24, 24), surfMat);
      surfMesh.name = 'StudioWildlifeOpticalWater';
      surfMesh.rotation.x = -Math.PI * 0.5;
      surfMesh.renderOrder = 4;
      habGroup.add(surfMesh);
      if (typeof host.bindWaterShaderMat === 'function') host.bindWaterShaderMat(surfMat, 0, 0);

      const sideMat = (W && typeof W.createSideMaterial === 'function')
        ? W.createSideMaterial({ dirty: 0.16, opacity: 0.46 })
        : new T.MeshToonMaterial({ color: 0x3f8c9e, transparent: true, opacity: 0.40, side: T.DoubleSide, depthWrite: false });
      const sideMesh = new T.Mesh(new T.CylinderGeometry(waterR, waterR, 1.0, 48, 1, true), sideMat);
      sideMesh.renderOrder = 3;
      habGroup.add(sideMesh);

      wlState.waterVisual = { surfMesh, sideMesh, bedY, usesOpticalShader: !!(W && typeof W.createSurfaceMaterial === 'function') };
      const syncWlWater = () => {
        const wy = host.getStudioWaterY();
        const colH = Math.max(0.008, wy - bedY);
        surfMesh.position.y = wy;
        surfMesh.visible = (wy - bedY) > 0.015;
        sideMesh.scale.y = colH;
        sideMesh.position.y = bedY + colH * 0.5;
        sideMesh.visible = (wy - bedY) > 0.025;
      };
      syncWlWater();
      wlState.animators.push(() => syncWlWater());

      // 3) 翡翠翠鸟专属：河床直立老化系泊木桩 + 麻绳缠圈（脚爪精准踩在木桩顶端，彻底消灭浮空！）
      if (spawnKey === 'kingfisher') {
        const pAnchor = host.studioAnchors['pond.perch'] || { x: 0, y: 0.62, z: -0.45 };
        const postH = pAnchor.y - bedY;
        const postG = new T.Group();
        postG.name = 'StudioKingfisherPerchPost';
        const postMesh = new T.Mesh(new T.CylinderGeometry(0.058, 0.072, postH, 12), toon(0x634b37));
        postMesh.position.set(pAnchor.x, bedY + postH * 0.5, pAnchor.z);
        postMesh.castShadow = true; postMesh.receiveShadow = true;
        postG.add(postMesh);
        for (let ri = 0; ri < 3; ri++) {
          const rope = new T.Mesh(new T.TorusGeometry(0.064, 0.011, 7, 16), toon(0xb8a06e));
          rope.rotation.x = Math.PI * 0.5;
          rope.position.set(pAnchor.x, pAnchor.y - 0.14 - ri * 0.024, pAnchor.z);
          postG.add(rope);
        }
        habGroup.add(postG);
      }

      // 4) 河畔蜻蜓专属：3 株挺水芦苇秆（蜻蜓停落锚点清晰可见）
      if (spawnKey === 'dragonfly' && Array.isArray(host.studioReedPerches)) {
        const reedMat = toon(0x557b45);
        const headMat = toon(0x6a4932);
        for (const rp of host.studioReedPerches) {
          const rh = rp.y - bedY;
          const stalk = new T.Mesh(new T.CylinderGeometry(0.008, 0.015, rh, 8), reedMat);
          stalk.position.set(rp.x, bedY + rh * 0.5, rp.z);
          habGroup.add(stalk);
          const tip = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.085, 8), headMat);
          tip.position.set(rp.x, rp.y - 0.04, rp.z);
          habGroup.add(tip);
        }
      }
    } else if (habitat === 'wire' && host.studioWire) {
      const poleMat = toon(0x5b4636);
      for (const sx of [-1.75, 1.75]) {
        const pole = new T.Mesh(new T.CylinderGeometry(0.035, 0.045, 1.65, 10), poleMat);
        pole.position.set(sx, 0.825, 0); pole.castShadow = true; habGroup.add(pole);
      }
      const wireGeo = new T.TubeGeometry(host.studioWire, 24, 0.013, 6, false);
      const wireMesh = new T.Mesh(wireGeo, toon(0x282624));
      habGroup.add(wireMesh);
      // 可点击高压电线隐形碰撞管（与主世界点击电线触发电击麻雀 100% 同步！）
      const wireHit = new T.Mesh(
        new T.TubeGeometry(host.studioWire, 24, 0.16, 8, false),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
      );
      wireHit.name = 'StudioWireZapHit';
      habGroup.add(wireHit);
      wlState.hasWireZap = true;
      wlState.hitTargets.push({ obj: wireHit, onHit: (hit) => triggerStudioWireZap(hit && hit.point) });
    } else if (habitat === 'cave') {
      const rockMat = toon(0x4a494d);
      const arch = new T.Mesh(new T.BoxGeometry(1.8, 0.22, 1.2), rockMat);
      arch.position.set(0, 1.66, 0); arch.castShadow = true; habGroup.add(arch);
      for (const sx of [-0.78, 0.78]) {
        const pil = new T.Mesh(new T.CylinderGeometry(0.11, 0.15, 1.66, 10), rockMat);
        pil.position.set(sx, 0.83, -0.35); habGroup.add(pil);
      }
    }
    wildlifeHolder.add(habGroup);
  }

  function curWildlifeEntry() {
    return wlFlatItems.find(x => x.spawnKey === wlState.spawnKey) || wlFlatItems[0] || null;
  }

  function frameCurrentWildlife() {
    const entry = curWildlifeEntry();
    if (!entry) return;
    const it = entry.item;
    const targetY = (typeof it.studioTargetY === 'number') ? it.studioTargetY : 0.30;
    const camDist = (typeof it.studioCamDist === 'number') ? it.studioCamDist : 2.0;
    controls.target.set(0, targetY, 0);
    camera.position.set(16, 11.5, 18);
    camera.zoom = clamp(14.5 / Math.max(0.85, camDist), 2.2, 24.0);
    camera.updateProjectionMatrix();
    controls.update();
  }

  function triggerWildlifeAction(actionId, isInteract) {
    const ent = wlState.currentEntities[0];
    if (!ent) return;
    if (!actionId || actionId === '__auto__') {
      wlState.envState.mode = 'auto';
      wlState.envState.activeId = null;
      wlState.envState.lockedAction = null;
    } else {
      wlState.envState.mode = 'manual';
      wlState.envState.activeId = ent.id;
      wlState.envState.lockedAction = actionId;
      wlState.envState.actionSeq = (wlState.envState.actionSeq || 0) + 1;
      if (isInteract && typeof ent.interact === 'function') {
        try { ent.interact(); } catch (_) {}
      }
    }
    renderWildlifeInspector();
  }

  function renderWildlifeInspector() {
    const entry = curWildlifeEntry();
    if (!entry) return;
    const it = entry.item;
    const ent = wlState.currentEntities[0];
    const modeDesc = (wlManifest.movementModes && wlManifest.movementModes[it.movementMode]) || it.movementMode;
    const loopActs = (ent && Array.isArray(ent.loopActions) && ent.loopActions.length) ? ent.loopActions : (it.loopActions || []);
    const intActs = (ent && Array.isArray(ent.interactActions) && ent.interactActions.length) ? ent.interactActions : (it.interactActions || []);
    const isAuto = wlState.envState.mode === 'auto';
    const curLocked = wlState.envState.lockedAction;
    document.getElementById('insTitle').textContent = '🐾 ' + it.label;
    document.getElementById('insSize').textContent = entry.pack.label;
    const insBody = document.getElementById('insBody');
    insBody.innerHTML = `
      <div>
        <div class="lbl"><span>生态运动合同</span><span>${esc(it.movementMode)}</span></div>
        <div style="font-size:11px;line-height:1.45;opacity:.85;padding:6px 8px;border-radius:8px;background:rgba(47,108,90,0.08);">${esc(modeDesc)}</div>
      </div>
      <div>
        <div class="lbl"><span>动作播放模式</span><span id="wlLiveState">${isAuto ? '自动随机生态' : ('锁定：' + esc(wlActionLabels[curLocked] || curLocked || ''))}</span></div>
        <div class="row">
          <button class="btn ${isAuto ? 'on primary' : ''}" id="wlBtnAuto" style="flex:1;justify-content:center;">🤖 自动随机生态</button>
          <button class="btn" id="wlBtnInteract" style="flex:1;justify-content:center;">⚡ 点击互动测试</button>
        </div>
        ${wlState.hasWireZap ? `<div class="row" style="margin-top:5px;"><button class="btn" id="wlBtnWireZap" style="flex:1;justify-content:center;">⚡ 点击电线触发电击火花</button></div>` : ''}
        ${wlState.waterVisual ? `<div style="margin-top:5px;font-size:10.5px;opacity:.78;">💡 拖动底部「🌊 河道水位」滑块（0.02~0.42m）可实时测试枯水搁浅/上岸与丰水浮游</div>` : ''}
      </div>
      <div>
        <div class="lbl"><span>循环随机动作 (loopActions)</span><span>${loopActs.length} 种</span></div>
        <div class="chips" id="wlLoopBar">${loopActs.map(a => `<button class="chip ${!isAuto && curLocked === a ? 'active' : ''}" data-act="${esc(a)}">${esc(wlActionLabels[a] || a)}</button>`).join('')}</div>
      </div>
      <div>
        <div class="lbl"><span>交互触发动作 (interactActions)</span><span>${intActs.length} 种</span></div>
        <div class="chips" id="wlInteractBar">${intActs.map(a => `<button class="chip ${!isAuto && curLocked === a ? 'active' : ''}" data-act="${esc(a)}">${esc(wlActionLabels[a] || a)}</button>`).join('')}</div>
      </div>
      ${wlState.toastText ? `<div class="log ok" id="wlToastBox">${esc(wlState.toastText)}</div>` : '<div id="wlToastBox" style="display:none;"></div>'}
      <div>
        <div class="lbl"><span>区块声明片段 (zone.meta.json)</span><button class="btn" id="wlCopyBtn" style="padding:2px 7px;font-size:10.5px;">📋 复制</button></div>
        <pre style="margin:0;padding:7px 8px;border-radius:8px;font-size:10.5px;background:rgba(30,45,42,0.08);overflow:auto;white-space:pre-wrap;">"wildlifeSpawns": ["${esc(it.spawnKey)}"]\n// 所属物种包：${esc(entry.pack.file)}</pre>
      </div>
    `;
    document.getElementById('wlBtnAuto').onclick = () => triggerWildlifeAction('__auto__', false);
    const wireZapBtn = document.getElementById('wlBtnWireZap');
    if (wireZapBtn) wireZapBtn.onclick = () => triggerStudioWireZap();
    document.getElementById('wlBtnInteract').onclick = () => {
      if (ent && typeof ent.interact === 'function') {
        try { ent.interact(); } catch (_) {}
      } else if (intActs.length) {
        triggerWildlifeAction(intActs[0], true);
      }
    };
    insBody.querySelectorAll('#wlLoopBar .chip').forEach(btn => {
      btn.onclick = () => triggerWildlifeAction(btn.dataset.act, false);
    });
    insBody.querySelectorAll('#wlInteractBar .chip').forEach(btn => {
      btn.onclick = () => triggerWildlifeAction(btn.dataset.act, true);
    });
    document.getElementById('wlCopyBtn').onclick = () => {
      try { navigator.clipboard.writeText(`"${it.spawnKey}"`); } catch (_) {}
    };
  }

  let _activeWlEl = null;
  function selectWildlife(spawnKey, scrollIntoView) {
    if (!window.HKWildlife || !wlFlatItems.length) return;
    const entry = wlFlatItems.find(x => x.spawnKey === spawnKey) || wlFlatItems[0];
    wlState.spawnKey = entry.spawnKey;
    wlState.toastText = '';
    wlState.envState.mode = 'auto';
    wlState.envState.activeId = null;
    wlState.envState.lockedAction = null;

    clearWildlifeStage();
    const host = window.HKWildlife.createStudioHost({
      scene,
      stageRoot: wildlifeHolder,
      EnvState: wlState.envState,
      animators: wlState.animators,
      habitat: entry.item.habitat || 'ground',
      spawnKey: entry.spawnKey,
      showToast: (msg) => {
        wlState.toastText = String(msg || '');
        const box = document.getElementById('wlToastBox');
        if (box) { box.style.display = 'block'; box.className = 'log ok'; box.textContent = wlState.toastText; }
      },
    });
    wlState.host = host;
    addStudioHabitatStage(entry.item.habitat || 'ground', entry.spawnKey, host);

    try {
      const built = window.HKWildlife.spawnActor(entry.spawnKey);
      const list = Array.isArray(built) ? built : (built ? [built] : []);
      wlState.currentEntities = list;
      const addHS = window.HKWildlife.kit && window.HKWildlife.kit.addHitSphere;
      for (const ent of list) {
        if (Array.isArray(ent.hitMembers) && ent.hitMembers.length) {
          for (const hm of ent.hitMembers) if (hm && hm.obj) wlState.hitTargets.push({ obj: hm.obj, onHit: hm.onHit });
        } else if (ent.root && typeof ent.interact === 'function' && addHS) {
          const hs = addHS(ent.root, 0.36, 0, ent.targetOffsetY || 0.16, 0);
          wlState.hitTargets.push({ obj: hs, onHit: () => ent.interact() });
        }
      }
      // Run one initial tick so rigged meshes settle onto exact ground/water/wire posture immediately
      for (let i = 0; i < wlState.animators.length; i++) {
        try { wlState.animators[i](wxClock + 0.016); } catch (_) {}
      }
    } catch (err) {
      console.error('[StudioWildlife] spawn failed:', entry.spawnKey, err);
    }

    const el = wlItemEls.get(entry.spawnKey) || null;
    if (_activeWlEl && _activeWlEl !== el) _activeWlEl.classList.remove('active');
    if (el) {
      el.classList.add('active');
      if (scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    _activeWlEl = el;
    const idx = wlFlatItems.findIndex(x => x.spawnKey === entry.spawnKey);
    document.getElementById('navIdx').textContent = `${idx + 1} / ${wlFlatItems.length}`;
    frameCurrentWildlife();
    renderWildlifeInspector();
  }

  function stepWildlife(delta) {
    const vis = getVisibleWlItems();
    const list = vis.length ? vis : wlFlatItems;
    if (!list.length) return;
    const cur = Math.max(0, list.findIndex(x => x.spawnKey === wlState.spawnKey));
    const next = list[(cur + delta + list.length) % list.length];
    selectWildlife(next.spawnKey, true);
  }

  function switchStudioTab(tab) {
    const nextTab = (tab === 'wildlife') ? 'wildlife' : 'props';
    st.activeTab = nextTab;
    const isWl = (nextTab === 'wildlife');
    document.getElementById('tabPropsBtn').classList.toggle('on', !isWl);
    document.getElementById('tabWildlifeBtn').classList.toggle('on', isWl);
    packListEl.style.display = isWl ? 'none' : '';
    if (wlListEl) wlListEl.style.display = isWl ? '' : 'none';
    holder.visible = !isWl;
    wildlifeHolder.visible = isWl;
    const refBtn = document.getElementById('refWallToggle');
    const waterBtn = document.getElementById('waterStageToggle');
    const colBtn = document.getElementById('colliderToggle');
    if (refBtn) refBtn.style.display = isWl ? 'none' : '';
    if (waterBtn) waterBtn.style.display = isWl ? 'none' : '';
    if (colBtn) colBtn.style.display = isWl ? 'none' : '';
    if (localFooterEl && isLocalServer) localFooterEl.style.display = isWl ? 'none' : 'flex';
    if (isWl) {
      propWaterStage.group.visible = false;
      const visWl = getVisibleWlItems();
      const wlList = visWl.length ? visWl : wlFlatItems;
      document.getElementById('studioCount').textContent = `${new Set(wlList.map(x => x.packId)).size} 物种包 · ${wlList.length} 组`;
      const pickKey = (wlState.spawnKey && wlList.some(x => x.spawnKey === wlState.spawnKey)) ? wlState.spawnKey : (wlList[0] && wlList[0].spawnKey);
      if (pickKey) selectWildlife(pickKey, false);
    } else {
      clearWildlifeStage();
      plinthGroup.visible = true;
      const visP = getVisibleFlatItems();
      const pList = visP.length ? visP : flatItems;
      document.getElementById('studioCount').textContent = `${new Set(pList.map(x => x.packId)).size} 包 · ${pList.length} 族`;
      const idx = curFlatIdx();
      document.getElementById('navIdx').textContent = `${Math.max(1, idx + 1)} / ${pList.length}`;
      rebuild(true);
      renderInspector();
    }
  }

  // 绑定搜索框、多维分类切换与清除单区筛选按钮
  const _searchInp = document.getElementById('studioSearchInput');
  if (_searchInp) {
    _searchInp.addEventListener('input', () => {
      _scopeState.search = _searchInp.value || '';
      buildCatalogOnce();
      buildWildlifeCatalogOnce();
    });
  }
  document.querySelectorAll('#studioGroupTabs [data-groupby]').forEach(btn => {
    btn.addEventListener('click', () => {
      _scopeState.groupBy = btn.dataset.groupby || 'pack';
      buildCatalogOnce();
      buildWildlifeCatalogOnce();
    });
  });
  const _clrScopeBtn = document.getElementById('studioScopeClearBtn');
  if (_clrScopeBtn) {
    _clrScopeBtn.addEventListener('click', () => {
      if (isLocalServer) { location.href = '/studio'; return; }
      _scopeState.zoneIds = [];
      _scopeState.itemKeys.clear();
      _scopeState.wildlifeKeys.clear();
      _scopeState.title = '';
      buildCatalogOnce();
      buildWildlifeCatalogOnce();
    });
  }
  // 若仅筛选了动物且没有静态资产，自动切到动物 Tab
  if (_hasScopedFilter() && getVisibleFlatItems().length === 0 && getVisibleWlItems().length > 0) {
    setTimeout(() => switchStudioTab('wildlife'), 0);
  }

  document.getElementById('tabPropsBtn').addEventListener('click', () => switchStudioTab('props'));
  const _expLink = document.getElementById('exportPanelLink');
  if (_expLink && (location.protocol === 'http:' || location.protocol === 'https:') && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    _expLink.style.display = 'inline-flex';
  }
  document.getElementById('tabWildlifeBtn').addEventListener('click', () => switchStudioTab('wildlife'));

  // Direct click interaction on 3D animal in Wildlife Studio tab
  const _wlRay = new T.Raycaster();
  const _wlPtr = new T.Vector2();
  let _wlDownX = 0, _wlDownY = 0;
  viewport.addEventListener('pointerdown', (e) => { _wlDownX = e.clientX; _wlDownY = e.clientY; }, { passive: true });
  viewport.addEventListener('pointerup', (e) => {
    if (st.activeTab !== 'wildlife' || e.button !== 0) return;
    if (Math.hypot(e.clientX - _wlDownX, e.clientY - _wlDownY) > 6) return;
    if (!wlState.hitTargets.length) return;
    const rect = renderer.domElement.getBoundingClientRect();
    _wlPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _wlPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _wlRay.setFromCamera(_wlPtr, camera);
    const hits = _wlRay.intersectObjects(wlState.hitTargets.map(h => h.obj), false);
    if (hits.length) {
      const target = wlState.hitTargets.find(h => h.obj === hits[0].object);
      if (target && typeof target.onHit === 'function') target.onHit(hits[0]);
    }
  });

  buildCatalogOnce();
  buildWildlifeCatalogOnce();
  if (flatItems.length) selectItem(flatItems[0].packId, flatItems[0].propId, false);
  try {
    const _usp = new URLSearchParams(window.location.search || '');
    if (_usp.get('tab') === 'wildlife') {
      const _sp = _usp.get('spawn');
      if (_sp) wlState.spawnKey = _sp;
      switchStudioTab('wildlife');
    }
  } catch (_) {}

  window.__hkStudioResize = resize;
  let wxClock = 0;
  let stormNextFlash = 2.6;
  let lastStudioNow = 0;
  function studioTick(now) {
    if (typeof now !== 'number' || !Number.isFinite(now)) now = performance.now();
    if (!lastStudioNow || now < lastStudioNow) lastStudioNow = now - 16;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastStudioNow) * 0.001));
    lastStudioNow = now;
    wxClock += dt;

    // 1) 平滑更新 WorldState 与全局 Shader 天气 Uniforms (unified envDirector -> uniformBus)
    const wt = weatherTargets[weatherMode] || weatherTargets.clear;
    const lerpK = Math.min(1, dt * 3.2);
    WorldState.rainLevel    = WorldState.rainLevel    + ((wt.rain != null ? wt.rain : 0) - WorldState.rainLevel) * lerpK;
    WorldState.windStrength = WorldState.windStrength + ((wt.wind != null ? wt.wind : 0.15) - WorldState.windStrength) * lerpK;
    WorldState.snowLevel    = WorldState.snowLevel    + ((wt.snow != null ? wt.snow : 0) - WorldState.snowLevel) * lerpK;
    WorldState.wetness      = WorldState.wetness      + ((wt.wet != null ? wt.wet : 0) - WorldState.wetness) * lerpK;
    WorldState.snowDepth    = globalSnowUniform.value;

    const snowGoal = manualSnowOverride === null ? (wt.snowGround || 0) : (manualSnowOverride ? 1.0 : 0.0);
    globalSnowUniform.value = globalSnowUniform.value + (snowGoal - globalSnowUniform.value) * Math.min(1, dt * 2.6);
    syncSnowBtnUI();

    if (window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.publishFrame === 'function') {
      const ep = envPresets[curEnvMode] || envPresets.day || {};
      const _sunLen = Math.hypot(sun.position.x, sun.position.y, sun.position.z) || 1;
      window.HKRuntime.envDirector.publishFrame({
        time: wxClock,
        windStrength: WorldState.windStrength,
        rainLevel: WorldState.rainLevel,
        wetness: WorldState.wetness,
        snowCover: globalSnowUniform.value,
        nightK: typeof ep.nightK === 'number' ? ep.nightK : 0,
        sunsetK: typeof ep.sunsetK === 'number' ? ep.sunsetK : 0,
        season: WorldState.season || 'summer',
        waterLevel: WorldState.waterLevel,
        sunDir: { x: sun.position.x / _sunLen, y: sun.position.y / _sunLen, z: sun.position.z / _sunLen },
        sunCol: (sun.color && typeof sun.color.getHex === 'function') ? sun.color.getHex() : (ep.sunColor || 0xffe8b6),
        skyRefl: (scene.fog && scene.fog.color && typeof scene.fog.color.getHex === 'function') ? scene.fog.color.getHex() : (ep.fogColor || 0xcde2ec),
        playerPos: { x: 0, y: 0, z: 0 },
        playerVel: { x: 0, y: 0, z: 0 },
      });
    }

    // 2) 雷暴闪电柔和瞬闪
    if (weatherMode === 'storm') {
      stormNextFlash -= dt;
      if (stormNextFlash <= 0) {
        WorldState.stormFlash = 1.0;
        stormNextFlash = 3.2 + Math.random() * 4.5;
      }
    }
    if (WorldState.stormFlash > 0.01) {
      WorldState.stormFlash = Math.max(0, WorldState.stormFlash - dt * 5.2);
      applyStudioLighting(WorldState.stormFlash);
      if (WorldState.stormFlash <= 0.01) applyStudioLighting(0);
    }

    // 3) 更新雨丝 / 飘雪 / 阵风飞叶粒子
    rainMat.opacity = Math.min(0.58, WorldState.rainLevel * 0.42);
    rainLines.visible = WorldState.rainLevel > 0.02;
    if (rainLines.visible) {
      const slantX = 0.65 + WorldState.windStrength * 2.2;
      for (let i = 0; i < rainCnt; i++) {
        const s = rainSeeds[i];
        s.y -= s.spd * dt * (0.85 + WorldState.rainLevel * 0.25);
        s.x += slantX * dt;
        if (s.y < 0.02 || s.x > 4.6) { s.y = 6.2 + Math.random() * 0.8; s.x = (Math.random() - 0.5) * 9 - 1.0; s.z = (Math.random() - 0.5) * 9; }
        const k = i * 6;
        rainArr[k] = s.x; rainArr[k + 1] = s.y; rainArr[k + 2] = s.z;
        rainArr[k + 3] = s.x - slantX * 0.032; rainArr[k + 4] = s.y + s.len; rainArr[k + 5] = s.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    snowMat.opacity = WorldState.snowLevel * 0.90;
    snowPoints.visible = WorldState.snowLevel > 0.02;
    if (snowPoints.visible) {
      for (let i = 0; i < snowCnt; i++) {
        const s = snowSeeds[i];
        s.y -= s.spd * dt;
        s.x += (Math.sin(wxClock * 1.4 + s.ph) * 0.45 + WorldState.windStrength * 0.9) * dt;
        s.z += Math.cos(wxClock * 1.1 + s.ph) * 0.25 * dt;
        if (s.y < 0.05) { s.y = 6.4; s.x = (Math.random() - 0.5) * 9; s.z = (Math.random() - 0.5) * 9; }
        const k = i * 3;
        snowArr[k] = s.x; snowArr[k + 1] = s.y; snowArr[k + 2] = s.z;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    const windFxK = Math.max(0, (WorldState.windStrength - 0.55) / 0.45);
    leafFxMat.opacity = windFxK * 0.85;
    for (let i = 0; i < leafFxCnt; i++) {
      const m = leafFxList[i];
      m.visible = windFxK > 0.04;
      if (!m.visible) continue;
      const d = m.userData;
      d.x += d.spd * (0.7 + WorldState.windStrength * 1.4) * dt;
      d.y += Math.sin(wxClock * 3.8 + d.ph) * 0.55 * dt - 0.32 * dt;
      d.z += Math.cos(wxClock * 2.4 + d.ph) * 0.45 * dt;
      if (d.x > 4.6 || d.y < 0.05) { d.x = -4.6; d.y = 0.8 + Math.random() * 3.8; d.z = (Math.random() - 0.5) * 6; }
      m.position.set(d.x, d.y, d.z);
      m.rotation.set(wxClock * 4.2 + d.ph, wxClock * 3.1 + d.ph, wxClock * 2.5);
    }

    // 4) 实时同步静态水体舞台水位 & 动物动作库帧更新
    if (st.activeTab === 'props') {
      syncPropWaterStage();
    }
    if (st.activeTab === 'wildlife' && wlState.animators.length) {
      wlState.envState.weather = weatherMode;
      wlState.envState.time = curEnvMode;
      wlState.envState.hour = curEnvMode === 'night' ? 22.0 : (curEnvMode === 'dusk' ? 17.5 : 13.5);
      wlState.envState.needShelter = (weatherMode === 'rain' || weatherMode === 'storm' || weatherMode === 'snow');
      for (let i = 0; i < wlState.animators.length; i++) {
        try { wlState.animators[i](wxClock); } catch (_) {}
      }
      if (st.autoSpin) wildlifeHolder.rotation.y += dt * 0.55;
    } else if (st.autoSpin) {
      holder.rotation.y += dt * 0.55;
    }
    return true;
  }
  window.__hkStudioTick = studioTick;
  window.scene = scene;
  window.__hkStudio = {
    THREE: T, scene, camera, controls, renderer, holder, wildlifeHolder, plinthGroup,
    getRoot: () => st.currentRoot,
    getElectronic: () => st.currentElectronic,
    getActiveTab: () => st.activeTab,
    switchTab: switchStudioTab,
    selectItem,
    selectWildlife,
    triggerWildlifeAction,
    triggerWireZap: triggerStudioWireZap,
    getWildlifeEntities: () => wlState.currentEntities,
    getWaterStageState: () => ({
      plinthVisible: plinthGroup.visible,
      propWaterActive: propWaterStage.active,
      propWaterY: propWaterStage.surfMesh ? propWaterStage.surfMesh.position.y : null,
      wlWaterVisual: wlState.waterVisual ? {
        visible: wlState.waterVisual.surfMesh.visible,
        y: wlState.waterVisual.surfMesh.position.y,
        bedY: wlState.waterVisual.bedY,
        usesOpticalShader: wlState.waterVisual.usesOpticalShader,
        isLowWater: wlState.host && wlState.host.studioWater ? wlState.host.studioWater.isLowWater() : null,
      } : null,
    }),
    refreshColliders: () => {
      refreshColliderOverlay();
      if (window.HKColliderRegistry && typeof window.HKColliderRegistry.refresh === 'function' && isColliderOn()) window.HKColliderRegistry.refresh();
    },
  };
})();
"""


def compute_zone_asset_usage() -> list:
    """扫描所有 zones/*/layout.js 与 zone.meta.json，计算各区实际使用的静态资产族与动物刷点清单。"""
    manifest = load_manifest()
    fn_to_key = {}
    for p in manifest.get("packs", []):
        for it in p.get("items", []):
            fn = it.get("fnName") or it.get("fn", "").split("(")[0].replace("HKProps.", "").strip()
            if fn:
                fn_to_key[fn] = f"{p['id']}/{it['id']}"
    zones_dir = ROOT / "zones"
    out = []
    if not zones_dir.exists():
        return out
    for zdir in sorted(zones_dir.iterdir()):
        if not zdir.is_dir():
            continue
        mp = zdir / "zone.meta.json"
        lp = zdir / "layout.js"
        if not mp.exists():
            continue
        try:
            meta = json.loads(mp.read_text(encoding="utf-8"))
        except Exception:
            continue
        code = lp.read_text(encoding="utf-8") if lp.exists() else ""
        used_families = []
        for fn, fkey in fn_to_key.items():
            if f"HKProps.{fn}" in code or (fn == "buildGuardrail" and "buildGuardrailUnit" in code):
                used_families.append(fkey)
        out.append({
            "id": meta.get("id", zdir.name),
            "num": meta.get("num", 99),
            "name": meta.get("name", zdir.name),
            "color": meta.get("color", "#7ec88b"),
            "templateOnly": bool(meta.get("templateOnly", False)),
            "propPacks": meta.get("propPacks", []),
            "propFamilies": used_families,
            "wildlifeSpawns": meta.get("wildlifeSpawns", []),
        })
    out.sort(key=lambda x: (x.get("num", 99), x.get("id", "")))
    return out


def render_local_props_studio_html() -> str:
    """供本地 dev_server 提供的统一 60fps 公共资产工坊页面 (/studio)：静态资产库(12包) + 动物动作库(7物种包)。"""
    manifest = load_manifest()
    wl_manifest = load_wildlife_manifest()
    zone_usage = compute_zone_asset_usage()
    groups = get_studio_script_groups(manifest, include_wildlife=True)
    core_pre_tags = "".join(f'<script src="/{rf}"></script>\n' for rf in groups["core_pre"])
    pre_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["runtime_pre"])
    pack_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["packs"])
    post_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["runtime_post"])
    wildlife_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups.get("wildlife", []))
    post_world_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["post_world"])
    studio_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["studio_only"])
    return (
        STUDIO_HTML_HEAD
        + '<script src="/core/engine/three_bundle.js"></script>\n'
        + "<script>\nwindow.HIKARI_PROP_STUDIO_LOCAL = true;\n"
        + "window.HIKARI_PROP_STUDIO_MODE = true;\n"
        + "window.HIKARI_STAGE_CONFIG = { kind: 'studio', viewportId: 'viewport' };\n"
        + f"window.HIKARI_WILDLIFE_MANIFEST = {json.dumps(wl_manifest, ensure_ascii=False)};\n"
        + f"window.HIKARI_ZONE_ASSET_USAGE = {json.dumps(zone_usage, ensure_ascii=False)};\n"
        + "</script>\n"
        + core_pre_tags
        + pre_tags + "\n"
        + pack_tags + "\n"
        + post_tags + "\n"
        + wildlife_tags + "\n"
        + post_world_tags + "\n"
        + "<script>\n"
        + STUDIO_UI_JS
        + "\n</script>\n"
        + "".join(f'<script src="/{rf}"></script>\n' for rf in groups.get("render_loop", []))
        + studio_tags + "\n</body>\n</html>\n"
    )


def export_prop_studio_html(
    pack_ids: list,
    out_path: Path,
    include_wildlife: bool = False,
    wildlife_pack_ids: list = None,
    filter_items: list = None,
    filter_wildlife: list = None,
    scope_title: str = "",
) -> dict:
    manifest = load_manifest()
    wl_manifest = load_wildlife_manifest()
    zone_usage = compute_zone_asset_usage()
    all_packs = manifest.get("packs", [])
    clean_items = [str(x).strip() for x in (filter_items or []) if str(x).strip()]
    clean_wl = [str(x).strip() for x in (filter_wildlife or []) if str(x).strip()]
    if clean_wl:
        include_wildlife = True
        if not wildlife_pack_ids:
            needed_wl_packs = []
            wl_set_req = set(clean_wl)
            for wp in wl_manifest.get("packs", []):
                if any(it.get("spawnKey") in wl_set_req for it in wp.get("items", [])):
                    needed_wl_packs.append(wp["id"])
            if needed_wl_packs:
                wildlife_pack_ids = needed_wl_packs
    if clean_items and (not pack_ids or pack_ids == ["auto"]):
        inferred = []
        for fk in clean_items:
            pid = fk.split("/")[0]
            if pid and pid not in inferred:
                inferred.append(pid)
        pack_ids = inferred or ["all"]
    if not pack_ids or pack_ids == ["all"]:
        selected = list(all_packs)
        selected_ids = None
    else:
        wanted = set(pack_ids)
        selected = [p for p in all_packs if p["id"] in wanted]
        if not selected:
            raise SystemExit(f"[ERROR] 未匹配到任何资产包: {pack_ids}")
        selected_ids = [p["id"] for p in selected]
    groups = get_studio_script_groups(
        manifest,
        selected_ids=selected_ids,
        include_wildlife=include_wildlife,
        wildlife_pack_ids=wildlife_pack_ids,
    )
    if include_wildlife and wildlife_pack_ids:
        wl_set = set(wildlife_pack_ids)
        wl_manifest = dict(wl_manifest, packs=[p for p in wl_manifest.get("packs", []) if p["id"] in wl_set])
    elif not include_wildlife:
        wl_manifest = {"packs": [], "actionLabels": {}, "movementModes": {}}
    file_to_pack = {p["file"]: p for p in all_packs}
    selected = [file_to_pack[rf] for rf in groups["packs"] if rf in file_to_pack]

    def read_rel(rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    ai_guide = (
        "<!--\n"
        "============================================================================\n"
        "  光坂町 (Hikarizaka) 独立公共资产库工坊 v3.0 (外部网页 AI 精修/扩充专用)\n"
        "  编辑规则（完整细则见 SPEC_PROPS_V3.md）：\n"
        "    1. 严禁修改只读内核与展厅 UI（受底部 HIKARI_PROP_STUDIO_SHA256 锁定）。\n"
        "    2. 仅编辑 SLOT:PROP_MANIFEST、各包的 SLOT:PROP_PACK:<pack_id> 以及可选的 SLOT:NEW_PROP_PACK。\n"
        "    3. 统一构建契约：{ variant, seed, weathering, openAmount } -> { root, parts, propSource, seed, weathering }，\n"
        "       按 mountType (ground/surface/wall/ceiling) 精确对齐，支持 T0~T3 四级做旧与全阶段随机贴图种子。\n"
        "    4. 【精细度与 9 条工程红线】新增或精修资产必须达到 v3.0 标尺：\n"
        "       - LatheGeometry 严格自底向上绕序、容器与井口真中空双壁厚、圆弧支承精确几何贴合；\n"
        "       - 物理光照边界：严禁假光锥，必须 decay >= 1.5；单向灯具/发光箱强制定向 SpotLight；T3 废土态默认断电熄灯；\n"
        "       - 摇晃/交互整机共享单枢轴，全轮式道具支持真实物理滚动 (id:'roll')，听筒支持实时动态软线。\n"
        "    5. 交回方式：推荐仅贴回修改后的 SLOT 区块（模式 A），也可交回完整单 HTML（模式 B）。\n"
        "============================================================================\n"
        "-->\n"
    )

    parts = [
        ai_guide,
        STUDIO_HTML_HEAD,
        "<script>\n",
        read_rel("core/engine/three_bundle.js"),
        "\n</script>\n",
        "<script>window.HIKARI_PROP_STUDIO_MODE = true; window.HIKARI_STAGE_CONFIG = { kind: 'studio', viewportId: 'viewport' };\n"
        + f"window.HIKARI_WILDLIFE_MANIFEST = {json.dumps(wl_manifest, ensure_ascii=False)};\n"
        + f"window.HIKARI_ZONE_ASSET_USAGE = {json.dumps(zone_usage, ensure_ascii=False)};\n"
        + (f"window.HIKARI_STUDIO_INITIAL_FILTER = {json.dumps({'items': clean_items, 'wildlife': clean_wl, 'title': scope_title or ''}, ensure_ascii=False)};\n" if (clean_items or clean_wl) else "")
        + "</script>\n",
        "<script>\n// === [STUDIO_READONLY_ENGINE] ===\n",
    ]
    for rf in groups["core_pre"]:
        parts.append(f"\n// === [CORE:{rf}] ===\n")
        parts.append(read_rel(rf))
    for rf in groups["runtime_pre"]:
        parts.append(f"\n// === [PROP_RUNTIME_PRE:{rf}] ===\n")
        parts.append(read_rel(rf))
    parts.extend([
        "\n</script>\n",
        "\n<!-- === [SLOT:PROP_MANIFEST_START] === -->\n",
        '<script id="slot-prop-manifest" type="application/json">\n',
        json.dumps(selected, ensure_ascii=False, indent=2),
        "\n</script>\n",
        "<!-- === [SLOT:PROP_MANIFEST_END] === -->\n",
    ])

    for p in selected:
        code = read_rel(p["file"]).rstrip()
        parts.append(
            f"\n<script>\n"
            f"// === [SLOT:PROP_PACK_START:{p['id']}] ===\n"
            f"{code}\n"
            f"// === [SLOT:PROP_PACK_END:{p['id']}] ===\n"
            f"</script>\n"
        )

    parts.append(
        "\n<script>\n"
        "// === [SLOT:NEW_PROP_PACK_START] ===\n"
        "// （可选）如需新增全新公共资产包，请在此调用 HKProps.registerPack({...}, {...}) 并同步追加至上方 #slot-prop-manifest。\n"
        "// === [SLOT:NEW_PROP_PACK_END] ===\n"
        "</script>\n"
    )

    for rf in groups["runtime_post"]:
        parts.append(f"\n<script>\n// === [PROP_RUNTIME_POST:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")

    for rf in groups.get("wildlife", []):
        parts.append(f"\n<script>\n// === [WILDLIFE:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")

    for rf in groups["post_world"]:
        parts.append(f"\n<script>\n// === [CORE_POST_WORLD:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")

    parts.append(
        "\n<script>\n// === [STUDIO_READONLY_UI] ===\n"
        + STUDIO_UI_JS
        + "\n</script>\n"
    )
    for rf in groups["studio_only"]:
        parts.append(f"\n<script>\n// === [STUDIO_ONLY_RUNTIME:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")
    for rf in groups.get("render_loop", []):
        parts.append(f"\n<script>\n// === [CORE:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")

    body_without_hash = "".join(parts) + "</body>\n</html>\n"
    ro_hash = compute_studio_readonly_sha256(body_without_hash)
    final_html = "".join(parts) + f"<!-- HIKARI_PROP_STUDIO_SHA256: {ro_hash} -->\n</body>\n</html>\n"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(final_html, encoding="utf-8")
    lines = len(final_html.splitlines())
    ids = [p["id"] for p in selected]
    print(f"[PROP_STUDIO] 已导出独立公共资产库工坊 -> {out_path} ({lines} lines | packs={ids})")
    return {"outPath": out_path, "lines": lines, "packs": ids, "sha256": ro_hash}


def _check_js_syntax(code: str, label: str):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
        tf.write(code)
        tpath = Path(tf.name)
    try:
        r = subprocess.run(["node", "--check", str(tpath)], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f"[ERROR] {label} JS 语法错误，已拒绝合入：\n{r.stderr}")
    finally:
        tpath.unlink(missing_ok=True)


def _run_three_smoke_gate(candidate_packs: dict, new_pack_code: str = "") -> dict:
    """门禁 2 & 3：真实 Three.js 全量构建冒烟测试 + 05_SPECIAL_LIGHTING_SPEC.md 受控物理光照门禁。"""
    manifest = load_manifest()
    all_pack_codes = [("__hk_physics_kernel__", (ROOT / rf).read_text(encoding="utf-8")) for rf in CORE_PHYSICS_FILES]
    for rf in manifest.get("runtimePre", []):
        all_pack_codes.append((rf, (ROOT / rf).read_text(encoding="utf-8")))
    for p in manifest.get("packs", []):
        pid = p["id"]
        if pid in candidate_packs:
            all_pack_codes.append((pid, candidate_packs[pid]))
        else:
            all_pack_codes.append((pid, (ROOT / p["file"]).read_text(encoding="utf-8")))
    for pid, code in candidate_packs.items():
        if not any(x[0] == pid for x in all_pack_codes):
            all_pack_codes.append((pid, code))
    if new_pack_code.strip():
        all_pack_codes.append(("__new_prop_pack__", new_pack_code))
    for rf in manifest.get("runtimePost", []):
        all_pack_codes.append((rf, (ROOT / rf).read_text(encoding="utf-8")))

    payload = {
        "rootDir": str(ROOT),
        "packCodes": all_pack_codes,
    }
    runner_js = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const payload = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const rootDir = payload.rootDir;
const { createHKThreeSandbox, runBundleInSandbox } = require(path.join(rootDir, 'tools/hk_node_sandbox.js'));
const sandbox = createHKThreeSandbox({ rootDir });
runBundleInSandbox(sandbox, payload.packCodes);
const summary = vm.runInContext(`(() => {
  const packs = HKProps.listPacks();
  let variants = 0, meshes = 0, interactCount = 0, elecCount = 0;
  const manifestOut = [];
  for (const p of packs) {
    const itemsOut = [];
    for (const it of p.items) {
      const vars = (it.variants && it.variants.length) ? it.variants : ['default'];
      for (const v of vars) {
        for (const [seed, w] of [[101, 0.12], [777, 0.88]]) {
          const holder = new T.Group();
          const res = HKProps.buildById(p.id, it.id, holder, { variant: v === 'default' ? undefined : v, seed, weathering: w });
          if (!res || !res.root) throw new Error('Missing root: ' + p.id + '/' + it.id);
          let mCnt = 0;
          res.root.traverse(o => {
            if (o.isMesh) {
              mCnt++;
              if (o.geometry && o.geometry.type === 'ConeGeometry' && o.material && o.material.blending === T.AdditiveBlending) {
                throw new Error('REDLINE VIOLATION: fake additive cone in ' + p.id + '/' + it.id + ':' + v);
              }
            }
            if (o.isLight) {
              if (o.isRectAreaLight) throw new Error('REDLINE VIOLATION: RectAreaLight in ' + p.id + '/' + it.id);
              if (o.decay != null && o.decay < 1.5) throw new Error('REDLINE VIOLATION: non-physical light decay < 1.5 in ' + p.id + '/' + it.id + ':' + v);
              if (w >= 0.80 && o.intensity > 0.001) throw new Error('REDLINE VIOLATION: T3 light must default OFF in ' + p.id + '/' + it.id + ':' + v + ' (intensity=' + o.intensity + ')');
            }
          });
          if (mCnt === 0) throw new Error('Zero meshes in ' + p.id + '/' + it.id + ':' + v);
          meshes += mCnt;
          const inters = res.root.userData && res.root.userData.interactables;
          if (Array.isArray(inters)) {
            for (const ctrl of inters) {
              if (typeof ctrl.setValue === 'function') { ctrl.setValue(0); ctrl.setValue(0.5); ctrl.setValue(1); ctrl.setValue(0); }
              interactCount++;
            }
          }
          const elec = res.root.userData && (res.root.userData.electronic || res.root.userData.electronicInteract);
          if (elec) {
            if (typeof elec.trigger === 'function') elec.trigger();
            if (typeof res.root.userData.update === 'function') res.root.userData.update(0.016);
            if (typeof elec.reset === 'function') elec.reset();
            elecCount++;
          }
        }
        variants++;
      }
      itemsOut.push({
        id: it.id,
        fn: 'HKProps.' + it.fnName + '(parent, opts)',
        label: it.label,
        variants: it.variants || ['default'],
        parts: it.parts || [],
      });
    }
    manifestOut.push({
      id: p.id, label: p.label, file: 'core/props/' + p.id + '.js',
      defaultEnabled: p.defaultEnabled !== false, description: p.description || '',
      items: itemsOut,
    });
  }
  // Deferred mount check + broken lamp causal redline check + phoneBooth hollow door collider check
  const testHost = new T.Group();
  for (const [pk, id] of [['street_municipal', 'parkBench'], ['street_municipal', 'vendingMachine'], ['vehicles_mobility', 'bicycle']]) {
    const elevated = HKProps.buildById(pk, id, testHost, { x: 10, y: 2.5, z: -4, ry: Math.PI / 2, seed: 303, weathering: 0.4 });
    const eb = HKProps.exactWorldBounds(elevated.root);
    if (Math.abs(elevated.root.position.y - 2.5) > 0.01 || Math.abs(eb.minY - 2.5) > 0.03) {
      throw new Error('DEFERRED MOUNT VIOLATION (' + pk + '/' + id + '): y=' + elevated.root.position.y + ', minY=' + eb.minY);
    }
  }
  for (const dm of ['snappedPole', 'bentNeck', 'strippedRuin']) {
    const deadLamp = HKProps.buildById('street_municipal', 'streetPost', testHost, { variant: 'streetLamp', damageMode: dm, seed: 555, weathering: 0.90 });
    let lCnt = 0;
    deadLamp.root.traverse(o => { if (o.isLight) lCnt++; });
    if (lCnt > 0 || deadLamp.root.userData.electronic || deadLamp.root.userData.electronicInteract) {
      throw new Error('CAUSAL REDLINE VIOLATION: dead/broken streetLamp (' + dm + ') must NOT have light or electronic FX!');
    }
  }
  const pbClosed = HKProps.buildById('street_municipal', 'phoneBooth', testHost, { variant: 'greenGlass', openAmount: 0.0, seed: 401, weathering: 0.8 });
  const pbOpen   = HKProps.buildById('street_municipal', 'phoneBooth', testHost, { variant: 'greenGlass', openAmount: 0.85, seed: 401, weathering: 0.8 });
  const cClosed = HKProps.getWorldColliderBoxes(pbClosed.root);
  const cOpen   = HKProps.getWorldColliderBoxes(pbOpen.root);
  const dClosed = cClosed.find(b => b.id === 'door');
  const dOpen   = cOpen.find(b => b.id === 'door');
  if (cClosed.length < 5 || cOpen.length !== cClosed.length || !dClosed || !dOpen || dClosed.center.distanceTo(dOpen.center) < 0.40) {
    throw new Error('HOLLOW COLLIDER VIOLATION: phoneBooth door must stay solid and swing clear of doorway, got ' + cClosed.length + '/' + cOpen.length);
  }
  return { packs: packs.length, items: HKProps.CATALOG.length, variants, meshes, interactCount, elecCount, manifestOut };
})()`, sandbox);
process.stdout.write(JSON.stringify(summary));
"""
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as pf, \
         tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as rf:
        pf.write(json.dumps(payload, ensure_ascii=False))
        rf.write(runner_js)
        ppath, rpath = Path(pf.name), Path(rf.name)
    try:
        r = subprocess.run(["node", str(rpath), str(ppath)], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f"[ERROR] 公共资产库 Three.js 冒烟/红线门禁未通过，已拒绝合入：\n{r.stderr or r.stdout}")
        return json.loads(r.stdout)
    finally:
        ppath.unlink(missing_ok=True)
        rpath.unlink(missing_ok=True)


def ingest_prop_studio(text: str, source_name: str, verify_readonly: bool = True, allow_core_diff: bool = False) -> dict:
    # 1. 完整 HTML 模式先验签 SHA-256
    if verify_readonly:
        m_hash = re.search(r"<!-- HIKARI_PROP_STUDIO_SHA256: ([0-9a-f]{64}) -->", text)
        if m_hash:
            expected = m_hash.group(1)
            actual = compute_studio_readonly_sha256(text)
            if actual != expected:
                if not allow_core_diff:
                    raise SystemExit(
                        f"[SECURITY/REDLINE] 检测到独立资产库工坊的只读引擎/UI 被篡改！\n"
                        f"  文件: {source_name}\n  期望: {expected}\n  实际: {actual}\n"
                        f"  已拒绝入库（如确需忽略请传 --allow-core-diff）。"
                    )
                print("[WARN] 已按 --allow-core-diff 放行只读区 SHA-256 差异")

    # 2. 提取所有 SLOT:PROP_PACK:<id> 与可选 SLOT:NEW_PROP_PACK
    candidate_packs = {}
    for m in re.finditer(
        r"// === \[SLOT:PROP_PACK_START:([A-Za-z0-9_\-]+)\] ===\s*\n(.*?)\n// === \[SLOT:PROP_PACK_END:\1\] ===",
        text,
        flags=re.S,
    ):
        pid = m.group(1).strip()
        code = m.group(2).strip() + "\n"
        _check_js_syntax(code, f"SLOT:PROP_PACK:{pid}")
        candidate_packs[pid] = code

    new_pack_code = ""
    m_new = re.search(
        r"// === \[SLOT:NEW_PROP_PACK_START\] ===\s*\n(.*?)\n// === \[SLOT:NEW_PROP_PACK_END\] ===",
        text,
        flags=re.S,
    )
    if m_new:
        stripped_lines = [ln for ln in m_new.group(1).splitlines() if ln.strip() and not ln.strip().startswith("//")]
        if stripped_lines:
            new_pack_code = m_new.group(1).strip() + "\n"
            _check_js_syntax(new_pack_code, "SLOT:NEW_PROP_PACK")
            m_pid = re.search(r"id\s*:\s*['\"]([A-Za-z0-9_\-]+)['\"]", new_pack_code)
            if not m_pid:
                raise SystemExit("[ERROR] SLOT:NEW_PROP_PACK 中未找到 HKProps.registerPack({ id: '...' }) 声明")
            new_pid = m_pid.group(1)
            candidate_packs[new_pid] = new_pack_code
            new_pack_code = ""

    if not candidate_packs:
        raise SystemExit(f"[ERROR] 未在 {source_name} 中找到任何 SLOT:PROP_PACK:<pack_id> 或有效的 SLOT:NEW_PROP_PACK")

    # 3. 真实 Three.js 全变体冒烟 + 零电灯红线门禁
    gate = _run_three_smoke_gate(candidate_packs)
    print(f"[GATE PASS] 真实 Three.js 冒烟通过: {gate['packs']} 包 / {gate['items']} 族 / {gate['variants']} 变体 / {gate['meshes']} Meshes (零通电光源)")

    # 4. 自动备份旧版至 core/props/.backups/<timestamp>/
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    bdir = PROPS_DIR / ".backups" / ts
    bdir.mkdir(parents=True, exist_ok=True)
    if MANIFEST_PATH.exists():
        shutil.copy2(MANIFEST_PATH, bdir / "manifest.json")
    for pid in candidate_packs:
        old_file = PROPS_DIR / f"{pid}.js"
        if old_file.exists():
            shutil.copy2(old_file, bdir / f"{pid}.js")

    # 5. 写入更新后的资产包文件，并按真实注册结果同步 manifest.json（不冲掉未导出的其他包）
    for pid, code in candidate_packs.items():
        (PROPS_DIR / f"{pid}.js").write_text(code, encoding="utf-8")
        print(f"[PROP_INGEST] 已更新主资产包 -> core/props/{pid}.js")

    manifest = load_manifest()
    prev_enabled = {p["id"]: p.get("defaultEnabled", True) for p in manifest.get("packs", [])}
    merged_packs = []
    for p in gate["manifestOut"]:
        p = dict(p)
        if p["id"] in prev_enabled:
            p["defaultEnabled"] = prev_enabled[p["id"]]
        merged_packs.append(p)
    manifest["packs"] = merged_packs
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[PROP_INGEST] 已同步 core/props/manifest.json（旧版已备份至 core/props/.backups/{ts}/）")
    return {
        "updatedPacks": list(candidate_packs.keys()),
        "backupDir": f"core/props/.backups/{ts}",
        "gate": {k: gate[k] for k in ("packs", "items", "variants", "meshes")},
    }


def main():
    ap = argparse.ArgumentParser(description="光坂町独立公共资产库工坊导出与门禁合入工具 (v1.0)")
    ap.add_argument("--export", nargs="?", const="__ALL__", default=None, help="导出独立公共资产库工坊单 HTML（可选 all 或包 ID 逗号列表）")
    ap.add_argument("--export-wildlife", nargs="?", const="__ALL__", default=None, help="导出含动物动作库的工坊单 HTML（可选 all 或物种包 ID 逗号列表）")
    ap.add_argument("--packs", type=str, default="all", help="导出的资产包 ID，逗号分隔或 all")
    ap.add_argument("--out", type=Path, help="输出单 HTML 路径")
    ap.add_argument("--ingest", type=Path, help="交回的完整资产库工坊 HTML（带 SHA-256 验签）")
    ap.add_argument("--ingest-slots", type=Path, help="交回的精简 SLOT:PROP_PACK 片段文件")
    ap.add_argument("--allow-core-diff", action="store_true", help="忽略只读区 SHA-256 报警（慎用）")
    args = ap.parse_args()

    if args.export_wildlife is not None:
        wspec = args.export_wildlife.strip()
        wpids = None if wspec in ("__ALL__", "", "all") else [s.strip() for s in wspec.split(",") if s.strip()]
        tag = "all" if wpids is None else "_".join(wpids[:2])
        out_path = args.out or (ROOT / "dist" / f"wildlife_studio_{tag}.html")
        export_prop_studio_html(["all"], out_path, include_wildlife=True, wildlife_pack_ids=wpids)
    elif args.export is not None:
        export_spec = args.packs if args.export in ("__ALL__", "", "all") else args.export
        spec = export_spec.strip()
        pids = ["all"] if spec in ("", "all") else [s.strip() for s in spec.split(",") if s.strip()]
        tag = "all" if pids == ["all"] else ("_".join(pids) if len(pids) <= 2 else f"{len(pids)}packs")
        out_path = args.out or (ROOT / "dist" / f"prop_studio_{tag}.html")
        export_prop_studio_html(pids, out_path)
    elif args.ingest:
        ingest_prop_studio(args.ingest.read_text(encoding="utf-8"), args.ingest.name, verify_readonly=True, allow_core_diff=args.allow_core_diff)
    elif args.ingest_slots:
        ingest_prop_studio(args.ingest_slots.read_text(encoding="utf-8"), args.ingest_slots.name, verify_readonly=False, allow_core_diff=True)
    else:
        ap.print_help()


if __name__ == "__main__":
    main()
