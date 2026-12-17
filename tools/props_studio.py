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
from runtime_manifest import CORE_PHYSICS_FILES, CORE_RUNTIME_FILES, get_studio_script_groups, load_prop_manifest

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
    <button class="btn" data-weather="sunshower">🌦️ 太阳雨</button>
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
  <button class="btn" id="colliderToggle" title="快捷键 B：实时预览 3D 碰撞盒（橙=实心 / 青蓝=真中空墙 / 翠绿=动态门 / 灰=开门放行）">📦 碰撞盒(B)</button>
  <button class="btn" id="snowToggle" title="手动切换积雪覆盖">❄️ 雪</button>
</div>
<aside id="sidebar" class="panel">
  <div class="hd">
    <h1>🎨 光坂町公共资产工坊</h1>
    <span class="badge" id="studioCount">0 包</span>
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

STUDIO_ENGINE_JS = r"""
window.HIKARI_PROP_STUDIO_MODE = true;
'use strict';
const { THREE: T, OrbitControls, RoundedBoxGeometry } = DioramaThree;
const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);
const V = (x, y, z) => new T.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let _rngSeed = 42;
function random() { _rngSeed = (_rngSeed * 16807) % 2147483647; return (_rngSeed - 1) / 2147483646; }
function range(a, b) { return a + (b - a) * random(); }
function pick(arr) { return arr[Math.floor(random() * arr.length)]; }

const viewport = document.getElementById('viewport');
const scene = new T.Scene();
scene.background = new T.Color(0xe6e4d6);
const camera = new T.OrthographicCamera(-12, 12, 12, -12, 0.1, 200);
camera.position.set(16, 11.5, 18);
camera.zoom = 6.0;

const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.NeutralToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.095;
controls.minZoom = 0.8;
controls.maxZoom = 36;
controls.maxPolarAngle = Math.PI * 0.62;

const sun = new T.DirectionalLight(0xffe8b6, 2.30);
sun.position.set(-4, 18, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 50 });
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.03;
const sky = new T.HemisphereLight(0xeffdff, 0x89aba3, 1.55);
const bounce = new T.DirectionalLight(0xbceaf4, 0.55);
bounce.position.set(9, 8, -7);
scene.add(sky, sun, sun.target, bounce);

const toonRamp = new T.DataTexture(new Uint8Array([73, 99, 143, 189, 226, 255]), 6, 1, T.RedFormat);
toonRamp.minFilter = toonRamp.magFilter = T.NearestFilter;
toonRamp.needsUpdate = true;

const globalSnowUniform = { value: 0.0 };
const globalWeatherUniforms = {
  uWindTime:     { value: 0.0 },
  uWindStrength: { value: 0.15 },
  uRainLevel:    { value: 0.0 },
  uWetness:      { value: 0.0 },
  uWindDir:      { value: new T.Vector2(0.92, 0.39) },
  uSnowCover:    globalSnowUniform,
  uStudioSnow:   globalSnowUniform,
  uNightMix:     { value: 0.0 },
};
// 光坂町全场景轻量积雪规范 v2.0：统一片元/顶点积雪注入器（光照前混合、晴雨零开销早退、双面法线翻转、冷蓝暗部修正）
const HK_SNOW_SOLID_PARAMS   = { value: new T.Vector3(0.42, 0.95, 0.30) }; // (slopeThresh, maxCover, noiseBreakup)
const HK_SNOW_FOLIAGE_PARAMS = { value: new T.Vector3(0.56, 0.76, 0.44) }; // 叶片/蕨类保留55-70%原色，只在上表面形成自然雪簇
function applyHKSnowV2Shader(shader, isFoliage = false, extraFragCommon = '', extraColorChunk = '') {
  shader.uniforms.uSnowCover = globalSnowUniform;
  shader.uniforms.uWetness = globalWeatherUniforms.uWetness;
  shader.uniforms.uSnowParams = isFoliage ? HK_SNOW_FOLIAGE_PARAMS : HK_SNOW_SOLID_PARAMS;
  if (!shader.vertexShader.includes('varying vec3 vWorldPos;')) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldNorm;\nvarying vec3 vWorldPos;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 hkWn = objectNormal;
#ifdef USE_INSTANCING
  hkWn = mat3(instanceMatrix) * hkWn;
#endif
vWorldNorm = normalize(mat3(modelMatrix) * hkWn);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 hkWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  hkWp = instanceMatrix * hkWp;
#endif
vWorldPos = (modelMatrix * hkWp).xyz;`);
  }
  if (!shader.fragmentShader.includes('float hkSnowNoise')) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uSnowCover;
uniform float uWetness;
uniform vec3 uSnowParams;
varying vec3 vWorldNorm;
varying vec3 vWorldPos;
${extraFragCommon}
float hkSnowNoise(vec3 p) {
  float n1 = sin(p.x * 4.6 + sin(p.z * 4.1 + p.y * 2.4)) * cos(p.z * 4.9 - cos(p.x * 3.8));
  float n2 = sin(p.x * 15.2 + p.z * 13.4 + p.y * 7.5) * cos(p.z * 14.8 - p.x * 12.6);
  return (n1 * 0.62 + n2 * 0.38) * 0.5 + 0.5;
}
float hkSnowSparkle(vec3 p) {
  vec3 q = floor(p * 42.0);
  float h = fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  return step(0.974, h);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${extraColorChunk}
float hkSnAmt = 0.0;
if (uWetness > 0.01) {
  diffuseColor.rgb *= mix(1.0, 0.78, uWetness * 0.72);
}
if (uSnowCover > 0.01) {
  vec3 hkNW = normalize(vWorldNorm);
  if (!gl_FrontFacing) hkNW = -hkNW;
  float hkSnN = hkSnowNoise(vWorldPos);
  float hkThresh = mix(0.84, uSnowParams.x, uSnowCover);
  float hkSnEdge = hkNW.y + (hkSnN - 0.5) * uSnowParams.z;
  hkSnAmt = smoothstep(hkThresh, hkThresh + 0.09, hkSnEdge) * smoothstep(0.01, 0.28, uSnowCover) * uSnowParams.y;
  vec3 hkSnowAlbedo = mix(vec3(0.85, 0.91, 0.98), vec3(0.95, 0.98, 1.0), smoothstep(0.45, 0.95, hkNW.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, hkSnowAlbedo, hkSnAmt);
}`)
      .replace('#include <opaque_fragment>', `if (hkSnAmt > 0.05) {
  float hkLum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
  // 校正雪面冷白平衡（抑制暖黄日光把白雪染成米黄色），并给阴影雪面添一缕二次元冷天蓝
  outgoingLight *= mix(vec3(1.0), vec3(0.91, 0.97, 1.07), hkSnAmt * 0.62);
  float hkShadowBand = (1.0 - smoothstep(0.18, 0.72, hkLum)) * smoothstep(0.02, 0.22, hkLum);
  outgoingLight += vec3(0.032, 0.068, 0.145) * hkSnAmt * hkShadowBand;
  if (uSnowCover > 0.15 && hkSnAmt > 0.45 && hkLum > 0.32) {
    float hkGlint = hkSnowSparkle(vWorldPos) * smoothstep(0.32, 0.85, hkLum);
    outgoingLight += vec3(0.20, 0.29, 0.42) * hkGlint * hkSnAmt * uSnowCover;
  }
}
#include <opaque_fragment>`);
  }
}
const WorldState = {
  weather: 'clear',
  rainLevel: 0.0,
  wetness: 0.0,
  windStrength: 0.15,
  snowLevel: 0.0,
  stormFlash: 0.0,
};
window.WorldState = WorldState;
window.HKWeatherUniforms = globalWeatherUniforms;
const lineInk = new T.LineBasicMaterial({ color: 0x3b4440, transparent: true, opacity: 0.62 });
const crackInk = new T.LineBasicMaterial({ color: 0x4b4a42, transparent: true, opacity: 0.55 });
const smoothStone = new T.SphereGeometry(1, 12, 9);
const pebbleShape = new T.IcosahedronGeometry(1, 1);

function toon(color, options = {}) {
  const mat = new T.MeshToonMaterial({
    color,
    gradientMap: toonRamp,
    side: options.side != null ? options.side : T.FrontSide,
    transparent: !!options.transparent,
    opacity: options.opacity != null ? options.opacity : 1.0,
  });
  if (options.noSnow) mat.userData.noSnow = true;
  if (!options.noSnow) {
    mat.onBeforeCompile = (shader) => {
      applyHKSnowV2Shader(shader, options.side === T.DoubleSide);
    };
    mat.customProgramCacheKey = () => (options.side === T.DoubleSide ? 'hikari_snow_v2_leaf' : 'hikari_snow_v2_solid');
  }
  return mat;
}

const M = {
  base: toon(0x525750), soil: toon(0x73634b), earth: toon(0x887c62), slab: toon(0xb5b7ac),
  concrete: toon(0x9ea299), mortar: toon(0x8d9087), broken: toon(0x8c8d84), dust: toon(0xa69c84),
  asphalt: toon(0x5d6464), cold: toon(0x889493), dark: toon(0x2f3534), rubber: toon(0x363b3a),
  steel: toon(0x7d8684), rust: toon(0x8b5339), red: toon(0xb64b3c), coral: toon(0xd1613b),
  yellow: toon(0xdcb44e), cream: toon(0xeae2cd), paper: toon(0xddd3b8), wood: toon(0x8d6947),
  oak: toon(0xa68056), root: toon(0x6d543c), rootDark: toon(0x4f3c2b), brick: toon(0x9c553f),
  pane: toon(0x6e8b92), glass: toon(0xaac0c4, { transparent: true, opacity: 0.55 }),
};

function group(parent, x = 0, y = 0, z = 0, name = '') {
  const g = new T.Group(); g.position.set(x, y, z); if (name) g.name = name;
  if (parent) parent.add(g); return g;
}
function mesh(geo, mat, parent, cast = true, recv = true) {
  const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv;
  if (parent) parent.add(m); return m;
}
function outline(obj, mat = lineInk, threshold = 27) {
  if (!obj || !obj.geometry) return obj;
  const e = new T.LineSegments(new T.EdgesGeometry(obj.geometry, threshold), mat);
  e.raycast = () => {};
  obj.add(e);
  return obj;
}
function box(parent, mat, x, y, z, w, h, d, ink = false) {
  const m = mesh(new T.BoxGeometry(w, h, d), mat, parent, true, true);
  m.position.set(x, y, z);
  if (ink) outline(m);
  return m;
}
function rounded(parent, mat, x, y, z, w, h, d, r = 0.04) {
  const rr = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const geo = RoundedBoxGeometry ? new RoundedBoxGeometry(w, h, d, 2, rr) : new T.BoxGeometry(w, h, d);
  const m = mesh(geo, mat, parent, true, true);
  m.position.set(x, y, z);
  outline(m, lineInk, 34);
  return m;
}
function ellipsoid(parent, mat, x, y, z, rx, ry, rz, geo = smoothStone) {
  const m = mesh(geo, mat, parent, true, true);
  m.position.set(x, y, z); m.scale.set(rx, ry, rz); return m;
}
function cylinder(parent, mat, from, to, r, sides = 8) {
  const a = V(...from), b = V(...to), dir = b.clone().sub(a), len = Math.max(0.001, dir.length());
  const m = mesh(new T.CylinderGeometry(r, r, len, sides), mat, parent, true, true);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  return m;
}
function torus(parent, mat, x, y, z, r, tube, seg = 24) {
  const m = mesh(new T.TorusGeometry(r, tube, 8, seg), mat, parent, true, true);
  m.position.set(x, y, z); return m;
}
function curve(parent, mat, pts, r, steps = 16, sides = 6) {
  const c = new T.CatmullRomCurve3(pts.map(p => V(...p)));
  return mesh(new T.TubeGeometry(c, steps, r, sides, false), mat, parent, true, true);
}
function taper(parent, mat, pts, radii, opts = {}) {
  const c = new T.CatmullRomCurve3(pts.map(p => V(...p)));
  const r = Array.isArray(radii) ? radii[Math.floor(radii.length / 2)] : (radii || 0.02);
  return mesh(new T.TubeGeometry(c, opts.steps || 14, r, opts.sides || 6, false), mat, parent, true, true);
}
function imageTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; return tx;
}
function plaque(parent, w, h, x, y, z, tex, transparent = false) {
  const m = mesh(new T.PlaneGeometry(w, h), new T.MeshToonMaterial({ map: tex, gradientMap: toonRamp, transparent, side: T.DoubleSide }), parent, false, true);
  m.position.set(x, y, z); return m;
}
function buildLatheBottle(parent, matBody, x, y, z, opts = {}) {
  const r = opts.r || 0.048, h = opts.h || 0.27;
  const pts = [
    new T.Vector2(0, 0), new T.Vector2(r * 0.92, 0), new T.Vector2(r, h * 0.06),
    new T.Vector2(r, h * 0.56), new T.Vector2(r * 0.86, h * 0.68), new T.Vector2(r * 0.36, h * 0.80),
    new T.Vector2(r * 0.34, h * 0.96), new T.Vector2(r * 0.40, h), new T.Vector2(0, h),
  ];
  const g = group(parent, x, y, z);
  const bm = mesh(new T.LatheGeometry(pts, 14), matBody, g, true, true);
  outline(bm, lineInk, 44);
  if (opts.labelMat) mesh(new T.CylinderGeometry(r * 1.02, r * 1.02, h * 0.28, 14, 1, true), opts.labelMat, g, false, false).position.y = h * 0.34;
  if (opts.capMat) mesh(new T.CylinderGeometry(r * 0.39, r * 0.39, h * 0.07, 12), opts.capMat, g, true, false).position.y = h * 0.99;
  return g;
}
function buildHollowBucket(parent, matOuter, opts = {}) {
  const rBot = opts.rBot || 0.125, rTop = opts.rTop || 0.165, h = opts.h || 0.28, thick = opts.thick || 0.012;
  const pts = [
    new T.Vector2(0, 0), new T.Vector2(rBot, 0), new T.Vector2(rTop, h),
    new T.Vector2(rTop - thick, h), new T.Vector2(rBot - thick, thick), new T.Vector2(0, thick),
  ];
  const bm = mesh(new T.LatheGeometry(pts, 18), matOuter, parent, true, true);
  outline(bm, lineInk, 42);
  if (opts.rimMat) torus(parent, opts.rimMat, 0, h, 0, rTop - thick * 0.4, thick * 0.7, 18).rotation.x = Math.PI / 2;
  return bm;
}
"""

STUDIO_UI_JS = r"""
(function initStandalonePropStudioUI() {
  'use strict';
  // 展示转盘与比例圆环
  const plinthMat = toon(0xd8d5c8);
  const rimMat = toon(0x8a918b);
  const plinth = new T.Mesh(new T.CylinderGeometry(2.35, 2.52, 0.22, 48), plinthMat);
  plinth.position.set(0, -0.11, 0); plinth.receiveShadow = true; scene.add(plinth);
  const ringBase = new T.Mesh(new T.CylinderGeometry(2.54, 2.60, 0.05, 48), rimMat);
  ringBase.position.set(0, -0.22, 0); ringBase.receiveShadow = true; scene.add(ringBase);
  const rMat = new T.LineBasicMaterial({ color: 0x62736d, transparent: true, opacity: 0.35 });
  for (const rad of [0.5, 1.0, 1.5, 2.0]) {
    const pts = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU; pts.push(new T.Vector3(Math.cos(a) * rad, 0.003, Math.sin(a) * rad)); }
    scene.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), rMat));
  }
  scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints([
    V(-2.1, 0.004, 0), V(2.1, 0.004, 0), V(0, 0.004, -2.1), V(0, 0.004, 2.1)
  ]), rMat));

  const holder = new T.Group();
  scene.add(holder);

  const packs = HKProps.listPacks();
  const flatItems = [];
  for (const p of packs) {
    for (const it of p.items) flatItems.push({ packId: p.id, propId: it.id, pack: p, item: it });
  }
  const isLocalServer = !!window.HIKARI_PROP_STUDIO_LOCAL;
  const st = {
    packId: flatItems[0] ? flatItems[0].packId : '',
    propId: flatItems[0] ? flatItems[0].propId : '',
    variant: (flatItems[0] && flatItems[0].item.variants && flatItems[0].item.variants[0]) || 'default',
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

  if (isLocalServer) {
    const backBtn = document.createElement('a');
    backBtn.className = 'btn';
    backBtn.href = '/';
    backBtn.textContent = '🗺️ 返回主场景';
    backBtn.style.textDecoration = 'none';
    document.getElementById('envBar').prepend(backBtn);
    document.getElementById('hint').textContent = '本地独立公共资产库展厅（60fps 独立页面 · 与主世界 100% 同源）：←/→ 快速切换资产 · 拖拽旋转滚轮缩放 · 右上角实时试昼夜与积雪';
  }

  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  function curFlatIdx() { return flatItems.findIndex(x => x.packId === st.packId && x.propId === st.propId); }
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

  // 1. 左侧目录 DOM 仅首次构建一次，后续切换资产/改参数绝不重建 DOM、绝不重置滚动条
  const packListEl = document.getElementById('packList');
  const itemEls = new Map();
  const packSections = new Map();

  function buildCatalogOnce() {
    document.getElementById('studioCount').textContent = `${packs.length} 包 · ${flatItems.length} 族`;
    packListEl.innerHTML = packs.map(p => `
      <div class="pack" data-pack-box="${esc(p.id)}">
        <div class="pack-h" data-toggle-pack="${esc(p.id)}">
          <span><span class="p-arrow">▾</span> ${esc(p.label)} <span style="opacity:.65;font-weight:600;">(${p.items.length}族)</span></span>
          ${isLocalServer ? `<label class="exp-lbl" style="display:flex;align-items:center;gap:4px;font-size:10.5px;font-weight:600;cursor:pointer;" title="勾选导出此资产包"><input type="checkbox" class="exp-cb" data-pack="${esc(p.id)}" checked> 导出</label>` : ''}
        </div>
        <div class="pack-l" data-pack-list="${esc(p.id)}">
          ${p.items.map(it => `<div class="item" data-p="${esc(p.id)}" data-i="${esc(it.id)}">
            <span class="item-name">${esc(it.label)}</span>
            <span class="item-tag">${it.variants && it.variants.length > 1 ? it.variants.length + '变体' : '基础款'}</span>
          </div>`).join('')}
        </div>
      </div>`).join('');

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
      itemEls.set(key, el);
      el.addEventListener('click', () => {
        // 用户直接点击目录项：绝不滚动目录，原位切换高亮
        selectItem(el.dataset.p, el.dataset.i, false);
      });
    });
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
        // 仅当目标项超出可视区域时微调滚动，绝不跳回顶部
        const listRect = packListEl.getBoundingClientRect();
        const itemRect = el.getBoundingClientRect();
        if (itemRect.top < listRect.top + 8 || itemRect.bottom > listRect.bottom - 8) {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    }
    _activeItemEl = el;
    const fIdx = curFlatIdx();
    document.getElementById('navIdx').textContent = `${fIdx + 1} / ${flatItems.length}`;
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

  // --- 3D 碰撞盒实时可视化预览（支持 B 键开关与开门/开盖动态跟随） ---
  let showColliders = false;
  function refreshColliderOverlay() {
    const oldC = holder.getObjectByName('__hk_collider_debug');
    if (oldC) {
      holder.remove(oldC);
      oldC.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    }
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
    if (!showColliders || !HKProps.buildColliderDebugGroup) return;
    holder.updateMatrixWorld(true);
    const dbg = HKProps.buildColliderDebugGroup(st.currentRoot);
    // 将世界空间盒转入 holder 局部空间，确保旋转展台时同步转动
    const invH = new T.Matrix4().copy(holder.matrixWorld).invert();
    dbg.applyMatrix4(invH);
    holder.add(dbg);
  }
  function toggleColliders() {
    showColliders = !showColliders;
    const btn = document.getElementById('colliderToggle');
    if (btn) {
      btn.classList.toggle('on', showColliders);
      btn.textContent = showColliders ? '📦 碰撞: 开(B)' : '📦 碰撞盒(B)';
    }
    refreshColliderOverlay();
    // Studio uses exact per-primitive 3D colliders via HKProps.buildColliderDebugGroup (no duplicate world-AABB overlay)
  }
  document.getElementById('colliderToggle')?.addEventListener('click', toggleColliders);

  function rebuild(reframe) {
    while (holder.children.length) {
      const ch = holder.children[0]; holder.remove(ch);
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
    if (!b3.isEmpty()) {
      b3.getSize(sz); b3.getCenter(ctr);
      let exactMinY = Infinity;
      res.root.traverse(ch => {
        if (ch.isMesh && ch.geometry && ch.geometry.attributes.position) {
          const p = ch.geometry.attributes.position;
          const e = ch.matrixWorld.elements;
          for (let i = 0; i < p.count; i++) {
            const wy = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
            if (wy < exactMinY) exactMinY = wy;
          }
        }
      });
      res.root.position.x -= ctr.x;
      res.root.position.z -= ctr.z;
      const baseLift = (st.variant === 'pendantLamp' || (res.meta && res.meta.mountType === 'ceiling')) ? 1.18 : 0.0;
      res.root.position.y -= (isFinite(exactMinY) ? exactMinY : b3.min.y) - baseLift;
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
    refreshColliderOverlay();
    if (window.HKWorldUnifier) window.HKWorldUnifier.syncScene(scene, st.currentRoot);
    if (reframe) {
      const isCeil = (st.variant === 'pendantLamp' || (res.meta && res.meta.mountType === 'ceiling'));
      const maxD = Math.max(sz.x, sz.y, sz.z, isCeil ? 1.85 : 0.48);
      controls.target.set(0, isCeil ? 1.15 : Math.max(0.18, sz.y * 0.46), 0);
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
        const wl = curItem.wearLevel || ((st.propId === 'guardrail' || st.propId === 'parkBench' || st.propId === 'chainFence' || st.propId === 'streetPost') ? 'L3' : 'L2');
        const mt = curItem.mountType || 'ground';
        const mtLbl = { ground: '地面贴地 (y=0)', wall: '壁挂贴墙 (z=0)', ceiling: '吊顶悬挂 (y=0)', surface: '台面摆放 (y=0)' }[mt] || mt;
        if (wl === 'L1') {
          const isDirty = st.weathering >= 0.5;
          return `<div>
            <div class="lbl"><span>L1 贴图做旧 (2 态) · ${mtLbl}</span><span id="wVal">${isDirty ? '废土脏污裂纹态' : '日常轻旧态'}</span></div>
            <div class="chips" id="wearTierBar">
              <button class="chip ${!isDirty ? 'active' : ''}" data-w="0.12" data-t="0">日常态</button>
              <button class="chip ${isDirty ? 'active' : ''}" data-w="0.88" data-t="3">废土脏污</button>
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
    document.getElementById('btnElTrigger')?.addEventListener('click', () => { if (st.currentElectronic) { st.currentElectronic.trigger(); syncElUI(); if (showColliders) refreshColliderOverlay(); } });
    document.getElementById('btnElReset')?.addEventListener('click', () => { if (st.currentElectronic) { st.currentElectronic.reset(); syncElUI(); if (showColliders) refreshColliderOverlay(); } });
    insBody.querySelectorAll('.rng-it').forEach(rng => {
      rng.addEventListener('input', () => {
        const id = rng.dataset.id;
        const v = Number(rng.value) / 100;
        st.openValues[id] = v;
        const it = st.currentInteractables.find(x => x.id === id);
        if (it) it.setValue(v);
        const pct = insBody.querySelector(`.it-pct[data-id="${id}"]`);
        if (pct) pct.textContent = Math.round(v * 100) + '%';
        if (showColliders) refreshColliderOverlay();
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
    if (!flatItems.length) return;
    const idx = (curFlatIdx() + delta + flatItems.length) % flatItems.length;
    const next = flatItems[idx];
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
  document.getElementById('btnFit').addEventListener('click', () => rebuild(true));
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
    else if (e.key === 'b' || e.key === 'B') { e.preventDefault(); toggleColliders(); }
    else if (e.key === 'Escape') { document.getElementById('ingestBackdrop').classList.remove('open'); }
  });

  document.querySelectorAll('#envBar [data-env]').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('#envBar [data-env]').forEach(b => b.classList.remove('on'));
    btn.classList.add('on');
    const mode = btn.dataset.env;
    document.body.classList.toggle('night', mode === 'night');
    if (mode === 'day') {
      scene.background.setHex(0xe6e4d6); sun.color.setHex(0xffe8b6); sun.intensity = 2.3; sun.position.set(-4, 18, 14);
      sky.color.setHex(0xeffdff); sky.groundColor.setHex(0x89aba3); sky.intensity = 1.55;
    } else if (mode === 'dusk') {
      scene.background.setHex(0xd6a682); sun.color.setHex(0xff9c5a); sun.intensity = 2.1; sun.position.set(-16, 7, 10);
      sky.color.setHex(0xffcca2); sky.groundColor.setHex(0x5d5668); sky.intensity = 1.15;
    } else {
      scene.background.setHex(0x101c24); sun.color.setHex(0x8bb6db); sun.intensity = 0.85; sun.position.set(10, 14, -10);
      sky.color.setHex(0x3a546e); sky.groundColor.setHex(0x162228); sky.intensity = 0.65;
    }
  }));
  // --- 光坂町主场景同源 7 种天气系统（与 WorldState / HKWeatherUniforms 实时联动） ---
  let curEnvMode = 'day';
  let manualSnowOverride = null; // null 表示跟随天气，boolean 表示手动覆盖
  let weatherMode = 'clear';
  const envPresets = {
    day:   { bg: 0xe6e4d6, sunCol: 0xffe8b6, sunI: 2.30, sunPos: [-4, 18, 14],  skyCol: 0xeffdff, gndCol: 0x89aba3, skyI: 1.55 },
    dusk:  { bg: 0xd6a682, sunCol: 0xff9c5a, sunI: 2.10, sunPos: [-16, 7, 10],  skyCol: 0xffcca2, gndCol: 0x5d5668, skyI: 1.15 },
    night: { bg: 0x101c24, sunCol: 0x8bb6db, sunI: 0.85, sunPos: [10, 14, -10], skyCol: 0x3a546e, gndCol: 0x162228, skyI: 0.65 },
  };
  const weatherTargets = {
    clear:     { rain: 0.00, wind: 0.16, snow: 0.00, snowGround: 0.00, wet: 0.00, bgTint: 0xffffff, sunMul: 1.00 },
    rain:      { rain: 1.00, wind: 0.38, snow: 0.00, snowGround: 0.00, wet: 0.85, bgTint: 0xdbe3e6, sunMul: 0.72 },
    sunshower: { rain: 0.48, wind: 0.26, snow: 0.00, snowGround: 0.00, wet: 0.45, bgTint: 0xf7f2e4, sunMul: 0.94 },
    storm:     { rain: 1.50, wind: 0.82, snow: 0.00, snowGround: 0.00, wet: 1.00, bgTint: 0xbac5ce, sunMul: 0.56 },
    windy:     { rain: 0.00, wind: 1.00, snow: 0.00, snowGround: 0.00, wet: 0.00, bgTint: 0xf2eee4, sunMul: 0.95 },
    snow:      { rain: 0.00, wind: 0.28, snow: 1.00, snowGround: 0.82, wet: 0.15, bgTint: 0xe6eff5, sunMul: 0.86 },
    snowAfter: { rain: 0.00, wind: 0.14, snow: 0.00, snowGround: 1.00, wet: 0.20, bgTint: 0xf2f7fc, sunMul: 1.08 },
  };

  function applyStudioLighting(flashBoost = 0) {
    const ep = envPresets[curEnvMode] || envPresets.day;
    const wt = weatherTargets[weatherMode] || weatherTargets.clear;
    const bgC = new T.Color(ep.bg).multiply(new T.Color(wt.bgTint));
    if (flashBoost > 0.01) bgC.lerp(new T.Color(0xdcebf7), flashBoost * 0.55);
    scene.background.copy(bgC);
    sun.color.setHex(ep.sunCol);
    if (curEnvMode === 'day' && (weatherMode === 'snow' || weatherMode === 'snowAfter')) {
      sun.color.lerp(new T.Color(0xf4f8ff), 0.52);
    }
    sun.intensity = ep.sunI * wt.sunMul + flashBoost * 1.4;
    sun.position.set(ep.sunPos[0], ep.sunPos[1], ep.sunPos[2]);
    sky.color.setHex(ep.skyCol);
    sky.groundColor.setHex(ep.gndCol);
    sky.intensity = ep.skyI * (0.85 + wt.sunMul * 0.15) + flashBoost * 0.6;
    if (globalWeatherUniforms.uNightMix) {
      globalWeatherUniforms.uNightMix.value = curEnvMode === 'night' ? 1.0 : (curEnvMode === 'dusk' ? 0.55 : 0.0);
    }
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
    applyStudioLighting(0);
  }
  window.setStudioWeather = setStudioWeather;

  document.querySelectorAll('#weatherBar [data-weather]').forEach(btn => {
    btn.addEventListener('click', () => setStudioWeather(btn.dataset.weather));
  });

  // Override envBar clicks to keep weather tint in sync
  document.querySelectorAll('#envBar [data-env]').forEach(btn => btn.addEventListener('click', () => {
    curEnvMode = btn.dataset.env;
    applyStudioLighting(0);
  }));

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
  buildCatalogOnce();
  if (flatItems.length) selectItem(flatItems[0].packId, flatItems[0].propId, false);

  let last = performance.now();
  let wxClock = 0;
  let stormNextFlash = 2.6;
  function loop(now) {
    window.__HIKARI_FRAME_ID = (window.__HIKARI_FRAME_ID || 0) + 1;
    const dt = Math.min(0.05, (now - last) * 0.001); last = now;
    wxClock += dt;

    // 1) 平滑更新 WorldState 与全局 Shader 天气 Uniforms
    const wt = weatherTargets[weatherMode] || weatherTargets.clear;
    const lerpK = Math.min(1, dt * 3.2);
    WorldState.rainLevel    = WorldState.rainLevel    + (wt.rain - WorldState.rainLevel) * lerpK;
    WorldState.windStrength = WorldState.windStrength + (wt.wind - WorldState.windStrength) * lerpK;
    WorldState.snowLevel    = WorldState.snowLevel    + (wt.snow - WorldState.snowLevel) * lerpK;
    WorldState.wetness      = WorldState.wetness      + (wt.wet  - WorldState.wetness) * lerpK;

    const snowGoal = manualSnowOverride === null ? wt.snowGround : (manualSnowOverride ? 1.0 : 0.0);
    globalSnowUniform.value = globalSnowUniform.value + (snowGoal - globalSnowUniform.value) * Math.min(1, dt * 2.6);
    syncSnowBtnUI();

    globalWeatherUniforms.uWindTime.value = wxClock;
    globalWeatherUniforms.uWindStrength.value = WorldState.windStrength;
    globalWeatherUniforms.uRainLevel.value = WorldState.rainLevel;
    globalWeatherUniforms.uWetness.value = WorldState.wetness;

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

    if (st.currentUpdate) {
      st.currentUpdate(dt);
    }
    const _isFP = !!(window.__hkFP && window.__hkFP.active);
    const _activeCam = _isFP ? window.__hkFP.fpCamera : camera;
    if (_isFP) {
      window.__hkFP.update(dt, wxClock);
    } else {
      if (st.autoSpin) holder.rotation.y += dt * 0.55;
      controls.update();
    }
    if (showColliders && st.currentRoot && st.currentRoot.userData && Array.isArray(st.currentRoot.userData.colliders)) {
      const cols = st.currentRoot.userData.colliders;
      st.currentRoot.updateMatrixWorld(true);
      const re = st.currentRoot.matrixWorld.elements;
      let sig = String(cols.length) + ':' + Math.round(re[0]*1000) + ',' + Math.round(re[1]*1000) + ',' + Math.round(re[2]*1000)
        + ',' + Math.round(re[5]*1000) + ',' + Math.round(re[6]*1000) + ',' + Math.round(re[10]*1000)
        + ',' + Math.round(re[12]*1000) + ',' + Math.round(re[13]*1000) + ',' + Math.round(re[14]*1000);
      for (let i = 0; i < cols.length; i++) {
        const nd = cols[i] && (cols[i].node || cols[i].bindTo);
        if (nd && nd.matrixWorld) {
          const e = nd.matrixWorld.elements;
          sig += '|' + Math.round(e[0]*1000) + ',' + Math.round(e[1]*1000) + ',' + Math.round(e[2]*1000)
            + ',' + Math.round(e[5]*1000) + ',' + Math.round(e[6]*1000) + ',' + Math.round(e[10]*1000)
            + ',' + Math.round(e[12]*1000) + ',' + Math.round(e[13]*1000) + ',' + Math.round(e[14]*1000);
        }
      }
      if (sig !== st._lastColSig) {
        st._lastColSig = sig;
        refreshColliderOverlay();
      }
    }
    if (window.HKWorldUnifier) {
      window.HKWorldUnifier.tick(dt, _activeCam, _isFP);
      if (!document.getElementById('hkUnifiedRuntimeCard') || (st._uTelT = (st._uTelT || 0) + dt) >= 0.25) {
        st._uTelT = 0;
        let uCard = document.getElementById('hkUnifiedRuntimeCard');
        if (!uCard) {
          const anchor = document.getElementById('colliderInfo')?.parentElement?.parentElement || document.getElementById('insBody');
          if (anchor) {
            uCard = document.createElement('div');
            uCard.id = 'hkUnifiedRuntimeCard';
            uCard.style.cssText = 'margin:8px 0 6px;padding:7px 8px;border-radius:8px;background:rgba(30,90,72,0.07);border:1px solid rgba(30,90,72,0.22);font-size:11px;line-height:1.5;color:inherit;';
            anchor.appendChild(uCard);
          }
        }
        if (uCard) {
          const us = window.HKWorldUnifier.getStats();
          const ls = window.HKLightBudgetGovernor ? window.HKLightBudgetGovernor.getStats() : null;
          const kVer = (window.HKPhysicsKernel && window.HKPhysicsKernel.VERSION) || '1.2.0';
          const specOk = !ls || (ls.rectAreaLights === 0 && ls.lowDecayLights === 0);
          const flBadge = ls && ls.flashlightPinned ? '🔦手电置顶' : '手电待机';
          uCard.innerHTML =
            `<div style="font-weight:700;display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">` +
            `<span>🧩 v3.1 主场景同源底层</span>` +
            `<span style="font-size:10px;opacity:.8;">K${kVer} · U${window.HKWorldUnifier.VERSION}</span></div>` +
            `<div>宽相 <b>SpatialHash2D(4m)</b>：精确 <b>${us.hkPropExact}</b> · 动态 <b>${us.hkPropDynamic}</b> · 桶 <b>${us.spatialBuckets || 0}</b></div>` +
            (ls ? `<div>灯光预算：<b>${ls.activeCount}/${ls.maxActive}</b>（总局部灯 ${ls.totalLocalLights} · ${flBadge} · Δ≤${ls.maxDeltaObserved.toFixed(3)}）</div>` +
                  `<div>05 物理光红线：${specOk ? '<b style="color:#1b7a4b;">✅ 0 RectArea / 0 低decay</b>' : `<b style="color:#c62828;">❌ 异常(${ls.rectAreaLights}面光/${ls.lowDecayLights}低decay)</b>`}</div>` : '');
        }
      }
    }
    renderer.render(scene, _activeCam);
    requestAnimationFrame(loop);
  }
  let ptrDownPos = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { ptrDownPos = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (window.__hkFP && window.__hkFP.active) return;
    if (!ptrDownPos || !st.currentElectronic) return;
    const dx = e.clientX - ptrDownPos[0], dy = e.clientY - ptrDownPos[1];
    ptrDownPos = null;
    if (dx * dx + dy * dy <= 25) {
      let hitTag = null;
      if (st.currentRoot) {
        const rect = renderer.domElement.getBoundingClientRect();
        const ndc = new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        const rc = new T.Raycaster();
        rc.setFromCamera(ndc, camera);
        const hits = rc.intersectObject(st.currentRoot, true);
        for (const h of hits) {
          let o = h.object;
          while (o && o !== st.currentRoot) {
            if (o.userData && o.userData.interactTag) { hitTag = o.userData.interactTag; break; }
            o = o.parent;
          }
          if (hitTag) break;
        }
      }
      st.currentElectronic.trigger(hitTag ? { tag: hitTag } : undefined);
      if (window.__syncElectronicUI) window.__syncElectronicUI();
      if (showColliders) refreshColliderOverlay();
    }
  });
  window.scene = scene;
  window.__hkStudio = {
    THREE: T, scene, camera, controls, renderer, holder,
    getRoot: () => st.currentRoot,
    getElectronic: () => st.currentElectronic,
    refreshColliders: () => { if (showColliders) refreshColliderOverlay(); },
  };
  requestAnimationFrame(loop);
})();
"""


def render_local_props_studio_html() -> str:
    """供本地 dev_server 提供的独立 60fps 公共资产库展厅页面 (/props)，直接加载磁盘 12 独立包 + 公共运行时 + Mode B 第一人称。"""
    manifest = load_manifest()
    groups = get_studio_script_groups(manifest)
    core_pre_tags = "".join(f'<script src="/{rf}"></script>\n' for rf in groups["core_pre"])
    pre_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["runtime_pre"])
    pack_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["packs"])
    post_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["runtime_post"])
    post_world_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["post_world"])
    studio_tags = "\n".join(f'<script src="/{rf}"></script>' for rf in groups["studio_only"])
    return (
        STUDIO_HTML_HEAD
        + '<script src="/core/three_bundle.js"></script>\n'
        + "<script>\nwindow.HIKARI_PROP_STUDIO_LOCAL = true;\n"
        + STUDIO_ENGINE_JS
        + "\n</script>\n"
        + core_pre_tags
        + pre_tags + "\n"
        + pack_tags + "\n"
        + post_tags + "\n"
        + post_world_tags + "\n"
        + "<script>\n"
        + STUDIO_UI_JS
        + "\n</script>\n"
        + studio_tags + "\n</body>\n</html>\n"
    )


def export_prop_studio_html(pack_ids: list, out_path: Path) -> dict:
    manifest = load_manifest()
    all_packs = manifest.get("packs", [])
    if not pack_ids or pack_ids == ["all"]:
        selected = list(all_packs)
        selected_ids = None
    else:
        wanted = set(pack_ids)
        selected = [p for p in all_packs if p["id"] in wanted]
        if not selected:
            raise SystemExit(f"[ERROR] 未匹配到任何资产包: {pack_ids}")
        selected_ids = [p["id"] for p in selected]
    groups = get_studio_script_groups(manifest, selected_ids=selected_ids)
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
        read_rel("core/three_bundle.js"),
        "\n</script>\n<script>\n// === [STUDIO_READONLY_ENGINE] ===\n",
        STUDIO_ENGINE_JS,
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

    for rf in groups["post_world"]:
        parts.append(f"\n<script>\n// === [CORE_POST_WORLD:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")

    parts.append(
        "\n<script>\n// === [STUDIO_READONLY_UI] ===\n"
        + STUDIO_UI_JS
        + "\n</script>\n"
    )
    for rf in groups["studio_only"]:
        parts.append(f"\n<script>\n// === [STUDIO_ONLY_RUNTIME:{rf}] ===\n" + read_rel(rf).rstrip() + "\n</script>\n")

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
    ap.add_argument("--packs", type=str, default="all", help="导出的资产包 ID，逗号分隔或 all")
    ap.add_argument("--out", type=Path, help="输出单 HTML 路径")
    ap.add_argument("--ingest", type=Path, help="交回的完整资产库工坊 HTML（带 SHA-256 验签）")
    ap.add_argument("--ingest-slots", type=Path, help="交回的精简 SLOT:PROP_PACK 片段文件")
    ap.add_argument("--allow-core-diff", action="store_true", help="忽略只读区 SHA-256 报警（慎用）")
    args = ap.parse_args()

    if args.export is not None:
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
