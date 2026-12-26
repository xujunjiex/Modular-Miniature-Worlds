// ============================================================================
// core/shared_props.js — 光坂町全局只读公共资产库注册内核 (HKProps v2.0)
// 设计铁律：
//   1. 按 6 大题材包拆分（core/props/<pack>.js），支持本地全量预览与单区按需勾选打包。
//   2. 默认产出「完整原厂基础款」+ 统一 seed 随机贴图 + weathering 做旧强度，
//      并返回 { root, parts, propSource, seed, weathering }；
//      允许各区与外部 AI 放宽自由魔改（拆件/扭曲/压埋/缠藤），自动保留 propSource 来源标记。
//   3. 严禁任何通电照明光源（仅 bioMushrooms 允许末日自然生物微光）。
// ============================================================================
(function initHikarizakaSharedPropsCore() {
  'use strict';

  const PACKS = new Map();       // packId -> { id, label, defaultEnabled, description, items: [] }
  const PACK_ORDER = [];         // [packId, ...]
  const BUILDERS = new Map();    // `${packId}/${propId}` -> { packId, meta, fn }
  const TEX_CACHE = new Map();   // key -> { mat, tex }
  // Semantic CanvasTexture cache for generic procedural surfaces only
  // (paint / metal / wood / concrete / plastic / fabric / rubber / glass / ...).
  // Custom printed textures (labels, signs, clocks, posters) keep exact content
  // keys in PRINT_CACHE so text can never bleed across assets.
  const _hkTexCache = new Map();
  const _WEATHERED_POOL = new Map(); // finalize-time pooled vertex-tinted weathered materials
  const MAX_CACHE = 4096;
  let _activeBuildSeed = null;
  let _cachedToonHookSnow = null;
  let _cachedToonHookNoSnow = null;
  let _cachedToonInit = false;

  function getCachedToonHook(noSnow) {
    if (!_cachedToonInit) {
      _cachedToonInit = true;
      if (typeof toon === 'function') {
        try {
          const s1 = toon(0xffffff, { noSnow: false });
          if (s1 && s1.onBeforeCompile) _cachedToonHookSnow = { fn: s1.onBeforeCompile, key: s1.customProgramCacheKey || (() => 'hikari_prop_snow_v1') };
          const s2 = toon(0xffffff, { noSnow: true });
          if (s2 && s2.onBeforeCompile) _cachedToonHookNoSnow = { fn: s2.onBeforeCompile, key: s2.customProgramCacheKey || (() => 'hikari_prop_nosnow_v1') };
        } catch (_e) {}
      }
    }
    return noSnow ? _cachedToonHookNoSnow : _cachedToonHookSnow;
  }

  function makeRng(seed) {
    let a = ((Number(seed) || 0) >>> 0) + 0x6d2b79f5;
    return function next() {
      a = Math.imul(a ^ (a >>> 15), a | 1);
      a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
      return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    const n = typeof hex === 'number' ? hex : parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function clamp255(v) { return Math.max(0, Math.min(255, Math.round(v))); }

  function rgbaStr(r, g, b, a) {
    return `rgba(${clamp255(r)},${clamp255(g)},${clamp255(b)},${a.toFixed(3)})`;
  }

  /**
   * 统一程序化三渲二做旧材质生成器（完全由 seed 与 weathering 驱动，可复现且带缓存）
   * @param {number|string} baseHex 基础色
   * @param {object} opts { seed, weathering, style, noSnow, side, transparent, opacity, alphaTest }
   */
  const HK_WEAR_TIER_VALS = [0.08, 0.38, 0.68, 0.95];
  function getWearTier(weathering) {
    const w = Math.max(0, Math.min(1, weathering == null ? 0.38 : Number(weathering)));
    if (w < 0.25) return 0;
    if (w < 0.55) return 1;
    if (w < 0.83) return 2;
    return 3;
  }
  function quantizeWeathering(weathering) {
    return HK_WEAR_TIER_VALS[getWearTier(weathering)];
  }

  function _markSharedCanvasTex(tex, semanticKey) {
    if (!tex) return tex;
    tex.userData = tex.userData || {};
    // resource_pool.js checks __hkSharedTexture; __hkSharedTex is the canonical
    // semantic-cache flag used by texture audits. Mark both so a single asset
    // cleanup can never dispose a cache-shared CanvasTexture.
    tex.userData.__hkSharedTex = true;
    tex.userData.__hkSharedTexture = true;
    if (semanticKey) tex.userData.__hkSemanticKey = semanticKey;
    return tex;
  }

  function makeWeatheredMat(baseHex, opts = {}) {
    // Semantic texture bucket: every caller seed collapses into one deterministic
    // slot per (style, wear-tier). Callers keep their exact baseHex through
    // material.color (baked into vertex colors by finalizeProp), so sharing the
    // neutral grayscale pattern cannot introduce any color cast. Per the cache
    // policy a style may use up to 4 seed buckets; one bucket maximizes boot,
    // VRAM and cross-asset batch reuse.
    const seedBucket = 1;
    let weathering = Math.max(0, Math.min(1, opts.weathering == null ? 0.35 : Number(opts.weathering)));
    const style = opts.style || 'paint'; // paint | metal | wood | concrete | plastic | cardboard | paper | mesh
    const noSnow = !!opts.noSnow;
    const side = opts.side != null ? opts.side : T.FrontSide;
    const weatheringTier = getWearTier(weathering);
    const texTier = weatheringTier <= 1 ? 1 : 2; // 2 pooled wear buckets (fresh-mid / heavy)
    const transparent = style === 'mesh' || !!opts.transparent;
    const alphaTest = transparent ? (opts.alphaTest != null ? opts.alphaTest : (style === 'mesh' ? 0.25 : 0)) : undefined;
    const opacity = transparent && opts.opacity != null ? opts.opacity : undefined;
    // Pixels depend ONLY on style + wear bucket. Material-only flags
    // (noSnow / side / transparent / alphaTest) must never split the shared
    // texture cache: one CanvasTexture per semantic bucket lets batch_static's
    // __hkMatDedupKey merge assets that previously had distinct map.uuid values.
    const texKey = `W|${style}|${texTier}|s${seedBucket}`;
    const buildWeatheredMat = (tx) => {
      const mat = makeToonMat({
        map: tx,
        color: baseHex,
        gradientMap: toonRamp,
        side,
        transparent,
        alphaTest,
        opacity,
        noSnow,
      });
      if (noSnow) mat.userData.noSnow = true;
      if (baseHex !== 0xffffff) mat.userData.__hkWeatheredTint = baseHex;
      mat.userData.__hkWeatheredTexKey = texKey;
      return mat;
    };
    const cachedTex = _hkTexCache.get(texKey);
    if (cachedTex) return buildWeatheredMat(cachedTex);
    weathering = texTier === 1 ? 0.22 : 0.82;

    // Neutral white/gray pattern texture shared by every baseHex of this
    // style/tier; per-prop base color is multiplied via material color and then
    // baked into vertex colors in finalizeProp so materials can be pooled.
    // Canonical tier inputs keep the pattern deterministic regardless of which
    // weathering value happened to populate the cache first.
    const canonicalTier = texTier === 1 ? 1 : 3;
    const rn = makeRng(seedBucket * 97 + style.length * 31 + HK_WEAR_TIER_VALS[canonicalTier] * 131 + canonicalTier * 17);
    const [br, bg, bb] = hexToRgb(0xffffff);
    // 128x128 程序化材质贴图叠加 paint_unified_v1 世界空间噪点，视觉细腻且显存与启动耗时降为 1/4
    const sz = 128;
    const cv = document.createElement('canvas');
    cv.width = sz;
    cv.height = sz;
    const g = cv.getContext('2d');

    // 基于 seed 的全阶段有机暖冷色偏 + 手绘笔触底纹（即便 T0 日常态也会随 seed 产生肉眼可辨的质感差异）
    const shift = (rn() - 0.5) * 20;
    const shiftCool = (rn() - 0.5) * 14;
    const r0 = clamp255(br + shift * 0.95);
    const g0 = clamp255(bg + shift * 0.65 + shiftCool * 0.35);
    const b0 = clamp255(bb - shift * 0.55 + shiftCool * 0.75);

    // 共享绘制：不规则手绘感锯齿剥落片/有机污斑（彻底告别椭圆波点！）
    const drawJaggedPatch = (cx, cy, rx, ry, fillCss, strokeCss = null, pts = 9) => {
      g.beginPath();
      const rot = rn() * Math.PI;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      for (let k = 0; k < pts; k++) {
        const ang = (k / pts) * TAU;
        const rad = 0.55 + rn() * 0.65;
        const lx = Math.cos(ang) * rx * rad;
        const ly = Math.sin(ang) * ry * rad;
        const px = cx + lx * cr - ly * sr;
        const py = cy + lx * sr + ly * cr;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = fillCss;
      g.fill();
      if (strokeCss) {
        g.strokeStyle = strokeCss;
        g.lineWidth = 1.1;
        g.stroke();
      }
    };

    // 共享绘制：无缝平铺纵向流痕（锈泪 / 雨渍）
    const drawDripStreak = (sx, sy, wTop, len, rC, gC, bC, alpha) => {
      const grad = g.createLinearGradient(sx, sy, sx, sy + len);
      grad.addColorStop(0.0, rgbaStr(rC, gC, bC, alpha));
      grad.addColorStop(0.35, rgbaStr(rC, gC, bC, alpha * 0.65));
      grad.addColorStop(1.0, rgbaStr(rC, gC, bC, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(sx - wTop * 0.5, sy);
      g.lineTo(sx + wTop * 0.5, sy);
      g.lineTo(sx + wTop * 0.18 + (rn() - 0.5) * 2.5, sy + len);
      g.lineTo(sx - wTop * 0.18 + (rn() - 0.5) * 2.5, sy + len);
      g.closePath();
      g.fill();
    };

    if (style === 'mesh') {
      g.clearRect(0, 0, sz, sz);
      g.strokeStyle = rgbaStr(r0, g0, b0, 0.92);
      g.lineWidth = 2.6;
      const step = 16;
      for (let i = -sz; i <= sz * 2; i += step) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + sz, sz); g.stroke();
        g.beginPath(); g.moveTo(i, sz); g.lineTo(i + sz, 0); g.stroke();
      }
      if (weathering > 0.05) {
        const spots = Math.floor(8 + weathering * 22);
        for (let i = 0; i < spots; i++) {
          g.fillStyle = rgbaStr(126, 76, 48, 0.25 + weathering * 0.45);
          g.fillRect(rn() * sz, rn() * sz, 6 + rn() * 14, 4 + rn() * 10);
        }
      }
    } else {
      g.fillStyle = `rgb(${r0},${g0},${b0})`;
      g.fillRect(0, 0, sz, sz);

      if (style === 'wood') {
        // 昭和风化木材：波形纤维木纹 + 节疤 + 纵向干裂细纹 + 柔和灰化水渍（零圆点！）
        const bands = 42 + Math.floor(rn() * 16);
        for (let i = 0; i < bands; i++) {
          const y0 = (i / bands) * sz;
          const dark = rn() < 0.58 ? -(10 + rn() * 16) : (6 + rn() * 10);
          g.strokeStyle = rgbaStr(r0 + dark, g0 + dark * 0.92, b0 + dark * 0.82, 0.18 + rn() * 0.18);
          g.lineWidth = 1.2 + rn() * 2.6;
          const freq = 0.015 + rn() * 0.02;
          const amp = 1.5 + rn() * 3.5;
          const ph = rn() * TAU;
          g.beginPath();
          for (let x = 0; x <= sz; x += 16) {
            const yy = y0 + Math.sin(x * freq + ph) * amp;
            if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
          }
          g.stroke();
        }
        // 细微木节疤（多层同心细弧）
        const knots = 1 + Math.floor(rn() * 2);
        for (let k = 0; k < knots; k++) {
          const kx = 24 + rn() * (sz - 48), ky = 20 + rn() * (sz - 40);
          for (let rStep = 0; rStep < 3; rStep++) {
            g.strokeStyle = rgbaStr(r0 - 42, g0 - 36, b0 - 30, (0.28 - rStep * 0.07) + weathering * 0.15);
            g.lineWidth = 1.1;
            g.beginPath();
            g.ellipse(kx, ky, 5 + rStep * 4.5, 2 + rStep * 1.8, (rn() - 0.5) * 0.18, 0, TAU);
            g.stroke();
          }
        }
        // 随风化加深的顺纹干裂细缝（手绘感深线 + 微弱浅亮边）
        if (weathering > 0.18) {
          const splits = Math.floor(4 + weathering * 18);
          for (let i = 0; i < splits; i++) {
            const sx = rn() * sz, sy = rn() * sz;
            const slen = 22 + rn() * (45 + weathering * 70);
            g.strokeStyle = rgbaStr(38, 30, 22, 0.28 + weathering * 0.36);
            g.lineWidth = 0.9 + rn() * 0.9;
            g.beginPath();
            g.moveTo(sx, sy);
            g.lineTo(sx + slen * 0.5, sy + (rn() - 0.5) * 2.2);
            g.lineTo(sx + slen, sy + (rn() - 0.5) * 3.0);
            g.stroke();
          }
        }
        // 边缘灰化与柔和潮湿暗晕（水平柔边渐变，绝不用圆形斑！）
        if (weathering > 0.25) {
          const wash = g.createLinearGradient(0, 0, 0, sz);
          wash.addColorStop(0.0, rgbaStr(76, 74, 64, weathering * 0.22));
          wash.addColorStop(0.5, rgbaStr(76, 74, 64, 0));
          wash.addColorStop(1.0, rgbaStr(56, 58, 44, weathering * 0.28));
          g.fillStyle = wash;
          g.fillRect(0, 0, sz, sz);
        }

      } else if (style === 'rubber') {
        // 昭和橡胶：哑光碳黑微粒 + 胎侧干裂细纹 + 灰白泥尘积纹（零圆点）
        for (let i = 0; i < 900; i++) {
          const d = (rn() - 0.5) * 20;
          g.fillStyle = rgbaStr(r0 + d, g0 + d, b0 + d, 0.16);
          g.fillRect(rn() * sz, rn() * sz, 1.5, 1.5);
        }
        // 细密压花横纹
        for (let y = 0; y < sz; y += 8) {
          g.fillStyle = rgbaStr(r0 - 12, g0 - 12, b0 - 10, 0.14);
          g.fillRect(0, y, sz, 2);
        }
        if (weathering > 0.15) {
          // 灰白泥尘柔晕
          for (let i = 0; i < Math.floor(4 + weathering * 10); i++) {
            const cx = rn() * sz, cy = rn() * sz, rad = 18 + rn() * 40;
            const rg = g.createRadialGradient(cx, cy, 1, cx, cy, rad);
            rg.addColorStop(0, rgbaStr(138, 132, 118, 0.14 + weathering * 0.22));
            rg.addColorStop(1, rgbaStr(138, 132, 118, 0));
            g.fillStyle = rg;
            g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
          }
          // 橡胶老化干裂细纹
          const cr = Math.floor(weathering * 18);
          for (let i = 0; i < cr; i++) {
            const x = rn() * sz, y = rn() * sz, len = 10 + rn() * 24;
            g.strokeStyle = rgbaStr(22, 22, 24, 0.42);
            g.lineWidth = 0.9;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + len * 0.5, y + (rn() - 0.5) * 4); g.lineTo(x + len, y + (rn() - 0.5) * 6); g.stroke();
          }
        }
      } else if (style === 'fabric') {
        // 昭和织物/旧皮革：细腻斜纹编织 + 柔和褶皱明暗 + 潮湿发黄水渍（零圆点）
        for (let i = 0; i < sz; i += 4) {
          g.fillStyle = rgbaStr(r0 - 10, g0 - 10, b0 - 8, 0.10);
          g.fillRect(0, i, sz, 1);
          g.fillRect(i, 0, 1, sz);
        }
        for (let i = 0; i < 6; i++) {
          const y0 = rn() * sz;
          const grd = g.createLinearGradient(0, y0 - 16, 0, y0 + 16);
          grd.addColorStop(0, rgbaStr(r0 - 24, g0 - 24, b0 - 20, 0));
          grd.addColorStop(0.5, rgbaStr(r0 - 24, g0 - 24, b0 - 20, 0.16));
          grd.addColorStop(1, rgbaStr(r0 - 24, g0 - 24, b0 - 20, 0));
          g.fillStyle = grd; g.fillRect(0, y0 - 16, sz, 32);
        }
        if (weathering > 0.18) {
          for (let i = 0; i < Math.floor(3 + weathering * 8); i++) {
            const cx = rn() * sz, cy = rn() * sz, rad = 20 + rn() * 44;
            const rg = g.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad);
            rg.addColorStop(0, rgbaStr(96, 84, 62, 0.10 + weathering * 0.18));
            rg.addColorStop(0.75, rgbaStr(82, 70, 50, 0.16 + weathering * 0.18));
            rg.addColorStop(1, rgbaStr(82, 70, 50, 0));
            g.fillStyle = rg; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
          }
        }
      } else if (style === 'glass') {
        // 断电旧玻璃：冷灰青/深墨绿底色 + 斜向微反光条 + 边缘积灰 + 高做旧蛛网裂纹（严禁自发光）
        const diag = g.createLinearGradient(0, 0, sz, sz);
        diag.addColorStop(0, rgbaStr(r0 + 22, g0 + 26, b0 + 24, 0.45));
        diag.addColorStop(0.45, rgbaStr(r0, g0, b0, 0.1));
        diag.addColorStop(0.52, rgbaStr(238, 246, 242, 0.28));
        diag.addColorStop(0.60, rgbaStr(r0 - 14, g0 - 10, b0 - 8, 0.25));
        diag.addColorStop(1, rgbaStr(r0 - 22, g0 - 18, b0 - 16, 0.55));
        g.fillStyle = diag; g.fillRect(0, 0, sz, sz);
        if (weathering > 0.20) {
          // 四周边缘积灰
          const eg = g.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.22, sz * 0.5, sz * 0.5, sz * 0.72);
          eg.addColorStop(0, rgbaStr(92, 90, 78, 0));
          eg.addColorStop(1, rgbaStr(82, 78, 66, weathering * 0.48));
          g.fillStyle = eg; g.fillRect(0, 0, sz, sz);
        }
        if (weathering > 0.55) {
          // 细锐裂纹线
          const cx = sz * (0.28 + rn() * 0.44), cy = sz * (0.28 + rn() * 0.44);
          const rays = 5 + Math.floor(rn() * 4);
          for (let r = 0; r < rays; r++) {
            const ang = (r / rays) * TAU + (rn() - 0.5) * 0.4;
            const len = 28 + rn() * 72;
            g.strokeStyle = rgbaStr(242, 248, 246, 0.55);
            g.lineWidth = 1.0;
            g.beginPath(); g.moveTo(cx, cy);
            g.lineTo(cx + Math.cos(ang) * len * 0.5, cy + Math.sin(ang) * len * 0.5 + (rn() - 0.5) * 6);
            g.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
            g.stroke();
          }
        }
      } else if (style === 'plastic') {
        // 昭和塑料：日晒泛白粉化晕染 + 浅色划痕 + 边角灰渍（绝不生铁锈）
        for (let i = 0; i < 400; i++) {
          const d = (rn() - 0.5) * 10;
          g.fillStyle = rgbaStr(r0 + d, g0 + d, b0 + d, 0.12);
          g.fillRect(rn() * sz, rn() * sz, 2, 2);
        }
        if (weathering > 0.15) {
          // 顶部日晒泛白粉化
          const sun = g.createLinearGradient(0, 0, 0, sz * 0.7);
          sun.addColorStop(0, rgbaStr(236, 232, 220, weathering * 0.32));
          sun.addColorStop(1, rgbaStr(236, 232, 220, 0));
          g.fillStyle = sun; g.fillRect(0, 0, sz, sz * 0.7);
          // 浅白刮痕
          const sc = Math.floor(4 + weathering * 16);
          for (let i = 0; i < sc; i++) {
            const x = rn() * sz, y = rn() * sz, ang = (rn() - 0.5) * 0.9, len = 12 + rn() * 32;
            g.strokeStyle = rgbaStr(242, 238, 228, 0.22 + weathering * 0.24);
            g.lineWidth = 0.9;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
          }
          // 底部灰尘渐变
          const dg = g.createLinearGradient(0, sz * 0.72, 0, sz);
          dg.addColorStop(0, rgbaStr(76, 72, 62, 0));
          dg.addColorStop(1, rgbaStr(72, 66, 56, weathering * 0.34));
          g.fillStyle = dg; g.fillRect(0, sz * 0.72, sz, sz * 0.28);
        }
      } else if (style === 'concrete') {
        // 昭和清水混凝土：细密骨料颗粒 + 模板接缝 + 纵向雨渍 + 贴底绒状青苔（绝无漂浮大绿椭圆！）+ 发丝裂纹
        for (let i = 0; i < 1100; i++) {
          const d = rn() < 0.52 ? -(10 + rn() * 18) : (8 + rn() * 14);
          g.fillStyle = rgbaStr(r0 + d, g0 + d, b0 + d * 0.95, 0.14 + rn() * 0.10);
          const ps = 1 + rn() * 2.1;
          g.fillRect(rn() * sz, rn() * sz, ps, ps);
        }
        // 柔和灰暗云纹水斑（大范围极低透明度柔晕，增加体块厚度感）
        for (let i = 0; i < 8; i++) {
          const cx = rn() * sz, cy = rn() * sz, rad = 30 + rn() * 55;
          const rg = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
          const dk = rn() < 0.6 ? -26 : 16;
          rg.addColorStop(0, rgbaStr(r0 + dk, g0 + dk, b0 + dk, 0.11 + weathering * 0.08));
          rg.addColorStop(1, rgbaStr(r0 + dk, g0 + dk, b0 + dk, 0));
          g.fillStyle = rg;
          g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
        // 纵向雨渍流痕
        const streaks = Math.floor(6 + weathering * 24);
        for (let i = 0; i < streaks; i++) {
          drawDripStreak(rn() * sz, rn() * sz * 0.35, 3 + rn() * 9, 36 + rn() * (sz * 0.65), 62, 66, 54, 0.14 + weathering * 0.22);
        }
        // 贴地毛细湿痕 + 细碎绒状青苔粒子（集中在底部与边缝，零大椭圆！）
        if (weathering > 0.20) {
          const dampH = sz * (0.22 + weathering * 0.24);
          const dg = g.createLinearGradient(0, sz - dampH, 0, sz);
          dg.addColorStop(0, rgbaStr(58, 66, 46, 0));
          dg.addColorStop(1, rgbaStr(52, 62, 40, 0.16 + weathering * 0.26));
          g.fillStyle = dg;
          g.fillRect(0, sz - dampH, sz, dampH);

          const mossClusters = Math.floor(weathering * 18);
          for (let m = 0; m < mossClusters; m++) {
            const mx = rn() * sz;
            const my = sz * (0.58 + rn() * 0.42);
            const dots = 10 + Math.floor(rn() * 14);
            for (let d = 0; d < dots; d++) {
              const ox = mx + (rn() - 0.5) * 26;
              const oy = my + (rn() - 0.5) * 16;
              const dr = 1.2 + rn() * 3.0;
              g.fillStyle = rgbaStr(68 + rn() * 24, 88 + rn() * 26, 46 + rn() * 18, 0.18 + weathering * 0.28);
              g.fillRect(ox, oy, dr, dr * (0.8 + rn() * 0.6));
            }
          }
        }
        // 锐利分叉混凝土发丝裂纹（深色裂口 + 0.8px 亮色受光边）
        if (weathering > 0.22) {
          const cCnt = Math.floor(2 + weathering * 5);
          for (let c = 0; c < cCnt; c++) {
            let cx = rn() * sz, cy = rn() * sz * 0.7;
            const pts = [[cx, cy]];
            for (let s = 0; s < 7; s++) { cx += (rn() - 0.5) * 22; cy += 7 + rn() * 16; pts.push([cx, cy]); }
            g.strokeStyle = rgbaStr(225, 224, 214, 0.22);
            g.lineWidth = 1.0;
            g.beginPath(); pts.forEach((p, idx) => idx === 0 ? g.moveTo(p[0] + 1, p[1]) : g.lineTo(p[0] + 1, p[1])); g.stroke();
            g.strokeStyle = rgbaStr(42, 44, 40, 0.34 + weathering * 0.30);
            g.lineWidth = 1.1;
            g.beginPath(); pts.forEach((p, idx) => idx === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])); g.stroke();
          }
        }

      } else if (style === 'cardboard' || style === 'paper') {
        for (let i = 0; i < 160; i++) {
          const d = rn() < 0.5 ? -16 : 12;
          g.fillStyle = rgbaStr(r0 + d, g0 + d, b0 + d, 0.14);
          g.fillRect(rn() * sz, rn() * sz, 3 + rn() * 9, 1.5);
        }
        if (style === 'paper') {
          g.fillStyle = rgbaStr(68, 62, 54, 0.55);
          g.fillRect(10, 10, sz - 20, 8);
          for (let row = 0; row < 10; row++) {
            const y = 26 + row * 9;
            g.fillStyle = rgbaStr(86, 78, 66, 0.42);
            g.fillRect(10, y, 36 + (row % 3) * 8, 3);
            g.fillRect(sz * 0.54, y, 32 + (row % 2) * 10, 3);
          }
        }
        const stains = Math.floor(2 + weathering * 10);
        for (let i = 0; i < stains; i++) {
          drawJaggedPatch(rn() * sz, rn() * sz, 8 + rn() * 14, 6 + rn() * 12, rgbaStr(118, 96, 68, 0.12 + weathering * 0.22));
        }

      } else {
        // ==================== paint / metal / plastic（护栏烤漆 & 铸铁构件高精手绘感做旧！） ====================
        // 1) 细腻底漆氧化微粒与轻微笔触感
        for (let i = 0; i < 650; i++) {
          const d = rn() < 0.5 ? -(8 + rn() * 12) : (6 + rn() * 10);
          g.fillStyle = rgbaStr(r0 + d, g0 + d, b0 + d * 0.95, 0.09 + rn() * 0.08);
          g.fillRect(rn() * sz, rn() * sz, 1 + rn() * 3.5, 1 + rn() * 2.0);
        }
        // 2) 柔和表面风化泛黄/灰尘云晕（消除塑料平板感）
        if (weathering > 0.15) {
          for (let i = 0; i < 6; i++) {
            const cx = rn() * sz, cy = rn() * sz, rad = 36 + rn() * 58;
            const rg = g.createRadialGradient(cx, cy, 4, cx, cy, rad);
            rg.addColorStop(0, rgbaStr(112, 98, 76, 0.08 + weathering * 0.11));
            rg.addColorStop(1, rgbaStr(112, 98, 76, 0));
            g.fillStyle = rg;
            g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
          }
        }
        // 3) 标志性纵向锈泪流痕（从顶部/接缝向下拖尾，真实日本户外铁件质感！）
        if (style !== 'plastic' && weathering > 0.18) {
          const drips = Math.floor(4 + weathering * (style === 'metal' ? 22 : 16));
          for (let i = 0; i < drips; i++) {
            const dx = rn() * sz;
            const dy = rn() * sz * 0.65;
            const wTop = 2.0 + rn() * (3.5 + weathering * 4.0);
            const len = 18 + rn() * (32 + weathering * 72);
            drawDripStreak(dx, dy, wTop, len, 134 + rn() * 24, 72 + rn() * 18, 40 + rn() * 14, 0.18 + weathering * 0.34);
          }
        }
        // 4) 锯齿状掉漆剥落片（带 1px 浅底漆翘边 + 深色铁锈/金属芯 + 周围细锈点，彻底告别大圆波点！）
        if (weathering > 0.20) {
          const flakeCount = Math.floor(weathering * (style === 'metal' ? 24 : style === 'plastic' ? 8 : 18));
          for (let i = 0; i < flakeCount; i++) {
            const fx = rn() * sz, fy = rn() * sz;
            const rx = 2.5 + rn() * (4.5 + weathering * 5.5);
            const ry = 1.6 + rn() * (3.2 + weathering * 4.0);
            const isRust = style !== 'plastic' && rn() < 0.78;
            // 外圈柔和锈晕
            if (isRust) {
              const halo = g.createRadialGradient(fx, fy, 1, fx, fy, Math.max(rx, ry) * 2.2);
              halo.addColorStop(0, rgbaStr(146, 82, 46, 0.20 + weathering * 0.24));
              halo.addColorStop(1, rgbaStr(146, 82, 46, 0));
              g.fillStyle = halo;
              g.fillRect(fx - rx * 2.5, fy - ry * 2.5, rx * 5, ry * 5);
            }
            // 锯齿剥落本体 + 浅色漆膜翘边
            const coreCss = isRust
              ? rgbaStr(92 + rn() * 34, 48 + rn() * 18, 28 + rn() * 12, 0.52 + weathering * 0.36)
              : rgbaStr(84, 86, 82, 0.42 + weathering * 0.30);
            const rimCss = style === 'paint' ? rgbaStr(Math.min(255, r0 + 28), Math.min(255, g0 + 26), Math.min(255, b0 + 22), 0.45) : null;
            drawJaggedPatch(fx, fy, rx, ry, coreCss, rimCss, 8);
            // 剥落边缘 3~5 颗微米级铁锈细点（破除生硬轮廓）
            if (isRust) {
              for (let sp = 0; sp < 4; sp++) {
                g.fillStyle = rgbaStr(118, 62, 34, 0.35 + rn() * 0.35);
                g.fillRect(fx + (rn() - 0.5) * rx * 2.8, fy + (rn() - 0.5) * ry * 2.8, 1.2 + rn() * 1.8, 1.2 + rn() * 1.6);
              }
            }
          }
        }
        // 5) 成束方向性刮擦细划痕（浅亮金属反光痕 + 微暗凹槽）
        if (weathering > 0.15) {
          const bundles = Math.floor(3 + weathering * 10);
          for (let b = 0; b < bundles; b++) {
            const x = rn() * sz, y = rn() * sz;
            const ang = (rn() - 0.5) * 0.55;
            const len = 14 + rn() * 34;
            const lines = 1 + Math.floor(rn() * 3);
            for (let l = 0; l < lines; l++) {
              const ox = (rn() - 0.5) * 4, oy = (rn() - 0.5) * 4;
              g.strokeStyle = rgbaStr(68, 56, 46, 0.22 + weathering * 0.24);
              g.lineWidth = 0.9;
              g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len); g.stroke();
              g.strokeStyle = rgbaStr(236, 232, 222, 0.24 + weathering * 0.18);
              g.lineWidth = 0.7;
              g.beginPath(); g.moveTo(x + ox, y + oy - 1); g.lineTo(x + ox + Math.cos(ang) * len, y + oy - 1 + Math.sin(ang) * len); g.stroke();
            }
          }
        }
        // 6) 底部/边缘泛灰积尘渐变
        if (weathering > 0.25) {
          const dustH = sz * 0.24;
          const dg = g.createLinearGradient(0, sz - dustH, 0, sz);
          dg.addColorStop(0, rgbaStr(84, 78, 66, 0));
          dg.addColorStop(1, rgbaStr(74, 66, 54, weathering * 0.26));
          g.fillStyle = dg;
          g.fillRect(0, sz - dustH, sz, dustH);
        }
      }
    }

        // 全阶段（含 T0）seed 驱动的柔和手绘水彩斑驳与微笔触，确保随机程序化生成在 0~3 阶段均生效
    if (style !== 'mesh') {
      const mottleCount = 4 + Math.floor(rn() * 4);
      for (let mi = 0; mi < mottleCount; mi++) {
        const mx = rn() * sz, my = rn() * sz, mr = sz * (0.14 + rn() * 0.22);
        const lum = (rn() - 0.5) * 28;
        const mg = g.createRadialGradient(mx, my, 1, mx, my, mr);
        mg.addColorStop(0, rgbaStr(clamp255(r0 + lum), clamp255(g0 + lum * 0.9), clamp255(b0 + lum * 0.8), 0.14 + rn() * 0.08));
        mg.addColorStop(1, rgbaStr(r0, g0, b0, 0));
        g.fillStyle = mg;
        g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      }
      const strokeCount = 5 + Math.floor(rn() * 5);
      for (let si = 0; si < strokeCount; si++) {
        const sx = rn() * sz, sy = rn() * sz;
        const sl = sz * (0.12 + rn() * 0.28);
        const sa = (rn() - 0.5) * 0.45;
        const dl = (rn() - 0.5) * 26;
        g.strokeStyle = rgbaStr(clamp255(r0 + dl), clamp255(g0 + dl), clamp255(b0 + dl), 0.10 + rn() * 0.08);
        g.lineWidth = 1.2 + rn() * 2.4;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + Math.cos(sa) * sl, sy + Math.sin(sa) * sl);
        g.stroke();
      }
    }

    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.name = `hkSurface_${style}_t${texTier}_s${seedBucket}`;
    _markSharedCanvasTex(tex, texKey);
    if (_hkTexCache.size >= MAX_CACHE) {
      const firstKey = _hkTexCache.keys().next().value;
      _hkTexCache.delete(firstKey);
    }
    _hkTexCache.set(texKey, tex);
    return buildWeatheredMat(tex);
  }

  /**
   * Zero-copy geometry wrapper for vertex-color baking: share the immutable source
   * BufferAttributes / index with the original geometry and only allocate the new
   * per-mesh color attribute. Avoids cloning megabytes of vertex data only to have
   * the source geometry discarded by the following merge pass.
   */
  function _shallowCloneGeometryForColor(geo) {
    const ng = new T.BufferGeometry();
    // Keep the authored geometry kind visible to post-finalize polish/QA code
    // (e.g. "CylinderGeometry" checks) without cloning any vertex buffer.
    if (geo.type) ng.type = geo.type;
    if (geo.parameters) ng.parameters = geo.parameters;
    if (geo.name) ng.name = geo.name;
    const attrs = geo.attributes || {};
    for (const k in attrs) {
      if (k === 'color') continue;
      ng.setAttribute(k, attrs[k]);
    }
    if (geo.index) ng.setIndex(geo.index);
    if (geo.morphAttributes) ng.morphAttributes = geo.morphAttributes;
    ng.morphTargetsRelative = !!geo.morphTargetsRelative;
    ng.groups = (geo.groups || []).map((gr) => ({ start: gr.start, count: gr.count, materialIndex: gr.materialIndex }));
    ng.drawRange.start = geo.drawRange.start;
    ng.drawRange.count = geo.drawRange.count;
    ng.boundingBox = geo.boundingBox ? geo.boundingBox.clone() : null;
    ng.boundingSphere = geo.boundingSphere ? geo.boundingSphere.clone() : null;
    ng.userData = Object.assign({}, geo.userData || {}, { __hkSharedGeoAttrs: true });
    return ng;
  }

  /**
   * Pool untextured opaque toon materials across every prop (including animated
   * ones — meshes/nodes stay untouched) by baking material.color into per-mesh
   * vertex colors and swapping to the shared vertex-color toon material.
   */
  const _TOON_VCOL_POOL = new Map();
  function _consolidateToonVertexColors(root) {
    if (!root || typeof root.traverse !== 'function') return 0;
    const tmp = new T.Color();
    let swapped = 0;
    root.traverse((mesh) => {
      if (!mesh || !mesh.isMesh || !mesh.geometry || Array.isArray(mesh.material)) return;
      const mat = mesh.material;
      if (!mat || !mat.isMeshToonMaterial) return;
      if (mat.map || mat.emissiveMap || mat.alphaMap || mat.aoMap || mat.lightMap) return;
      if (mat.transparent || mat.alphaTest) return;
      if (mat.userData && (mat.userData.__hkWeatheredTint != null || mat.userData.noColorBake)) return;
      if (mat.emissive && mat.emissive.getHex() !== 0) return;
      const pk = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
      if (pk !== 'paint_unified_v1') return;
      const o = mat.userData && mat.userData.__toonOpts;
      if (!o) return;
      const side = o.side != null ? o.side : mat.side;
      const noSnow = !!o.noSnow;
      const paint = o.paint || 'plain';
      const wind = Number(o.wind) || 0;
      const pKey = `${paint}|${wind}|${side}|${noSnow ? 1 : 0}`;
      let pooled = _TOON_VCOL_POOL.get(pKey);
      if (!pooled) {
        if (typeof toon !== 'function') return;
        pooled = toon(0xffffff, { paint, wind, vertices: true, side, noSnow, unique: true });
        if (!pooled) return;
        pooled.userData.__hkSharedMat = true;
        _TOON_VCOL_POOL.set(pKey, pooled);
      }
      const geo = mesh.geometry;
      if (!geo.attributes || !geo.attributes.position) return;
      const col = mat.color || null;
      const hex = col && typeof col.getHex === 'function' ? col.getHex() : 0xffffff;
      if (mat.vertexColors && hex === 0xffffff && geo.attributes.color) {
        if (mesh.material !== pooled) { mesh.material = pooled; swapped++; }
        return;
      }
      const ng = _shallowCloneGeometryForColor(geo);
      const pos = ng.attributes.position;
      const n = pos.count;
      const oldCol = ng.attributes.color;
      const arr = new Float32Array(n * 3);
      if (col && typeof col.r === 'number') tmp.copy(col); else tmp.setHex(0xffffff);
      const tr = tmp.r, tg = tmp.g, tb = tmp.b;
      if (oldCol && oldCol.itemSize >= 3) {
        for (let i = 0; i < n; i++) {
          arr[i * 3] = oldCol.getX(i) * tr;
          arr[i * 3 + 1] = oldCol.getY(i) * tg;
          arr[i * 3 + 2] = oldCol.getZ(i) * tb;
        }
      } else {
        for (let i = 0; i < n; i++) {
          arr[i * 3] = tr;
          arr[i * 3 + 1] = tg;
          arr[i * 3 + 2] = tb;
        }
      }
      ng.setAttribute('color', new T.BufferAttribute(arr, 3));
      mesh.geometry = ng;
      mesh.material = pooled;
      swapped++;
    });
    return swapped;
  }

  /**
   * finalizeProp-time consolidation: makeWeatheredMat materials carry a base
   * tint + shared neutral pattern texture. Bake the tint into per-mesh vertex
   * colors and swap to a single pooled vertex-colored material per pattern so
   * unique material / draw-call counts collapse without losing authored colors.
   */
  function _consolidateWeatheredMaterials(root) {
    if (!root || typeof root.traverse !== 'function') return 0;
    let swapped = 0;
    const tintColor = new T.Color();
    root.traverse((mesh) => {
      if (!mesh || !mesh.isMesh || !mesh.geometry || Array.isArray(mesh.material)) return;
      const mat = mesh.material;
      if (!mat || !mat.userData || mat.userData.__hkWeatheredTint == null) return;
      if (mat.userData.noColorBake) return;
      if (mat.emissiveMap || (mat.emissive && mat.emissive.getHex() !== 0)) return;
      if (mat.customDepthMaterial || mesh.customDepthMaterial) return;
      const tintHex = mat.userData.__hkWeatheredTint;
      const pooledKey = `W|${mat.map ? mat.map.uuid : ''}|${mat.side}|${mat.transparent ? 1 : 0}|${mat.alphaTest || 0}|${mat.opacity != null ? mat.opacity : 1}|${mat.userData.noSnow ? 1 : 0}`;
      let pooled = _WEATHERED_POOL.get(pooledKey);
      if (!pooled) {
        pooled = makeToonMat({
          map: mat.map || undefined,
          color: 0xffffff,
          vertexColors: true,
          gradientMap: toonRamp,
          side: mat.side,
          transparent: !!mat.transparent,
          alphaTest: mat.alphaTest || undefined,
          opacity: mat.opacity != null ? mat.opacity : undefined,
          noSnow: !!mat.userData.noSnow,
        });
        if (mat.userData.noSnow) pooled.userData.noSnow = true;
        pooled.userData.__hkWeatheredPooled = true;
        pooled.userData.__hkSharedMat = true;
        if (_WEATHERED_POOL.size < 2048) _WEATHERED_POOL.set(pooledKey, pooled);
      }
      const geo = mesh.geometry;
      if (!geo.attributes || !geo.attributes.position) {
        mesh.material = pooled;
        swapped++;
        return;
      }
      const ng = _shallowCloneGeometryForColor(geo);
      const pos = ng.attributes.position;
      const n = pos.count;
      const oldCol = ng.attributes.color;
      const arr = new Float32Array(n * 3);
      tintColor.setHex(tintHex);
      const tr = tintColor.r, tg = tintColor.g, tb = tintColor.b;
      if (oldCol && oldCol.itemSize >= 3) {
        for (let i = 0; i < n; i++) {
          arr[i * 3] = oldCol.getX(i) * tr;
          arr[i * 3 + 1] = oldCol.getY(i) * tg;
          arr[i * 3 + 2] = oldCol.getZ(i) * tb;
        }
      } else {
        for (let i = 0; i < n; i++) {
          arr[i * 3] = tr;
          arr[i * 3 + 1] = tg;
          arr[i * 3 + 2] = tb;
        }
      }
      ng.setAttribute('color', new T.BufferAttribute(arr, 3));
      mesh.geometry = ng;
      mesh.material = pooled;
      swapped++;
    });
    return swapped;
  }

  /**
   * 统一三渲二材质工厂：所有资产包材质 100% 经由 engine_core toon(color, opts) 的
   * paint_unified_v1 着色器（积雪/湿润/透明度/双面），同时精确保留调用方原有的
   * map / emissive / depthWrite / polygonOffset / alphaTest / vertexColors 等选项。
   * 支持 makeToonMat(color, opts) 与 makeToonMat(MeshToonMaterialSpecObject) 两种调用形态。
   */
  const _EXTRA_MAT_CACHE = new Map(); // stable map/extra material pool (≤4096)
  const _EXTRA_SAFE_KEYS = {
    color: 1, paint: 1, wind: 1, unique: 1, noSnow: 1, vertices: 1,
    side: 1, transparent: 1, opacity: 1, gradientMap: 1,
  };
  function makeToonMat(colorOrOpts, opts = {}) {
    let spec;
    let baseColor;
    if (colorOrOpts && typeof colorOrOpts === 'object') {
      spec = colorOrOpts;
      baseColor = (spec.color !== undefined && spec.color !== null) ? spec.color : 0xffffff;
    } else {
      spec = (opts && typeof opts === 'object') ? opts : {};
      if (colorOrOpts !== undefined && colorOrOpts !== null) baseColor = colorOrOpts;
      else baseColor = (spec.color !== undefined && spec.color !== null) ? spec.color : 0xffffff;
    }
    const noSnow = !!spec.noSnow;
    const transparent = !!spec.transparent;
    const opacityNum = Number(spec.opacity);
    const opacity = Number.isFinite(opacityNum) ? opacityNum : 1.0;
    const side = (spec.side !== undefined && spec.side !== null) ? spec.side : T.FrontSide;
    const paint = spec.paint || 'plain';
    let wind = (spec.wind !== undefined && spec.wind !== null && Number.isFinite(Number(spec.wind))) ? Number(spec.wind) : 0;
    const vertices = !!(spec.vertices || spec.vertexColors);
    // Default to the shared engine_core _toonMatCache. Materials with explicit
    // unique:true or independent emissive/animatable state stay private; static
    // texture/extra specs are pooled by stable extra key (same map => same mat).
    let _needUnique = Boolean(spec && spec.unique);
    let _hasExtra = false;
    if (spec && !_needUnique) {
      for (const k of Object.keys(spec)) {
        if (spec[k] === undefined) continue;
        if (k === 'emissive' || k === 'emissiveMap' || k === 'emissiveIntensity') { _needUnique = true; break; }
        if (!_EXTRA_SAFE_KEYS[k]) _hasExtra = true;
      }
    } else if (spec) {
      for (const k of Object.keys(spec)) {
        if (spec[k] === undefined) continue;
        if (!_EXTRA_SAFE_KEYS[k]) { _hasExtra = true; break; }
      }
    }
    let _extraKey = '';
    if (!_needUnique && _hasExtra) {
      const parts = [String(baseColor), paint, wind, vertices ? 1 : 0, side, noSnow ? 1 : 0, transparent ? 1 : 0, opacity];
      const keys = Object.keys(spec).sort();
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (_EXTRA_SAFE_KEYS[k]) continue;
        const v = spec[k];
        if (v === undefined) continue;
        if (v && typeof v === 'object') {
          if (v.isTexture) parts.push(`${k}=tex:${v.uuid || ''}`);
          else if (v.isColor && typeof v.getHex === 'function') parts.push(`${k}=c:${v.getHex()}`);
          else parts.push(`${k}=obj`);
        } else parts.push(`${k}=${String(v)}`);
      }
      _extraKey = parts.join('|');
      if (_EXTRA_MAT_CACHE.has(_extraKey)) return _EXTRA_MAT_CACHE.get(_extraKey);
    }
    const toonOpts = {
      paint,
      wind,
      vertices,
      side,
      noSnow,
      // Pooled extra-keyed materials bypass _toonMatCache to avoid cross-map clobbering.
      unique: _needUnique || _hasExtra,
      transparent,
      opacity,
    };
    // engine_core toon() unconditionally attaches paint_unified_v1 even when noSnow+plain+wind=0;
    // keep wind=0 so batchStatic() can merge untextured materials cleanly.
    let mat;
    if (typeof toon === 'function') {
      mat = toon(baseColor, toonOpts);
    } else {
      mat = new T.MeshToonMaterial({
        color: baseColor,
        gradientMap: toonRamp,
        vertexColors: vertices,
        side,
        transparent,
        opacity,
      });
    }
    const extra = {};
    for (const k of Object.keys(spec)) {
      if (k === 'color' || k === 'paint' || k === 'wind' || k === 'unique' || k === 'noSnow' || k === 'vertices' ||
          k === 'side' || k === 'transparent' || k === 'opacity' || k === 'gradientMap') continue;
      if (spec[k] === undefined) continue;
      extra[k] = spec[k];
    }
    if (Object.keys(extra).length) {
      if (typeof mat.setValues === 'function') mat.setValues(extra);
      else {
        for (const k of Object.keys(extra)) {
          if (k in mat) mat[k] = extra[k];
        }
      }
    }
    if (!mat.userData) mat.userData = {};
    if (noSnow) mat.userData.noSnow = true;
    if (_extraKey && !_EXTRA_MAT_CACHE.has(_extraKey)) {
      if (_EXTRA_MAT_CACHE.size >= 4096) {
        const first = _EXTRA_MAT_CACHE.keys().next().value;
        _EXTRA_MAT_CACHE.delete(first);
      }
      _EXTRA_MAT_CACHE.set(_extraKey, mat);
      mat.userData.__hkSharedMat = true;
    }
    return mat;
  }

  // Material.clone() drops custom onBeforeCompile / customProgramCacheKey; preserve the
  // unified paint_unified_v1 shader contract on every cloned toon material.
  function cloneToonMaterial(src) {
    if (!src || typeof src.clone !== 'function') return src;
    const c = src.clone();
    if (typeof src.onBeforeCompile === 'function') c.onBeforeCompile = src.onBeforeCompile;
    if (typeof src.customProgramCacheKey === 'function') c.customProgramCacheKey = src.customProgramCacheKey;
    // Clones are explicit independent dynamic materials: never pool/tint-bake them.
    if (c.userData) {
      delete c.userData.__hkWeatheredTint;
      delete c.userData.__hkWeatheredTexKey;
      c.userData.noColorBake = true;
    }
    return c;
  }

  const CANONICAL_MOUNT_TYPES = ['ground', 'surface', 'wall', 'ceiling', 'water'];
  function normalizeMountType(v) {
    return CANONICAL_MOUNT_TYPES.includes(v) ? v : 'ground';
  }

  function tagPropSource(node, propSource) {
    if (!node || !node.isObject3D) return;
    const zid = window.HIKARI_LOCAL_DEV ? window.__HIKARI_BUILDING_ZONE : null;
    node.traverse((ch) => {
      if (!ch.userData) ch.userData = {};
      if (propSource && !ch.userData.propSource) ch.userData.propSource = propSource;
      // Canonical per-node propType enables zone-level foliage/performance pooling
      // (e.g. zones/01_core_street Zone Vegetation Batcher) without re-deriving ancestry.
      if (propSource && !ch.userData.propType) ch.userData.propType = propSource;
      if (zid && !ch.userData.__hikariZoneId) ch.userData.__hikariZoneId = zid;
    });
  }

  function createPropRoot(parent, opts = {}, defaultName = '公共道具', propSource = '') {
    const root = new T.Group();
    root.name = opts.name || defaultName;
    if (!root.userData) root.userData = {};
    if (propSource) root.userData.propSource = propSource;
    // 构建期间暂存世界摆放参数、保持 root 在局部原点 (0,0,0) 未挂载，
    // 确保各包内部调用 snapToGround / snapToWall / snapToCeiling / _snapGroupToGround 时
    // 严格在局部原点空间对齐，绝不会被主世界高程 (y>0) 或旋转 (ry) 拖歪！
    root.userData.__hkDeferredMount = {
      parent: parent || null,
      x: opts.x || 0,
      y: opts.y || 0,
      z: opts.z || 0,
      rx: opts.rx || 0,
      ry: opts.ry || 0,
      rz: opts.rz || 0,
      rotOrder: opts.rotOrder || null,
      scale: opts.scale != null ? opts.scale : (opts.s != null ? opts.s : 1),
      skipWorldInteract: !!opts.skipWorldInteract,
    };
    if (window.HIKARI_LOCAL_DEV && window.__HIKARI_BUILDING_ZONE) {
      root.userData.__hikariZoneId = window.__HIKARI_BUILDING_ZONE;
    }
    return root;
  }

  function finalizeProp(root, parts, propSource, seed, weathering) {
    // 1) 将构建期 snapToGround/Wall/Ceiling 对 root.position 产生的局部校准偏移转入内部 alignG，
    //    保证 root 自身本地原点精准贴地/贴墙/贴顶，且所有 parts/interactables 局部坐标零破坏
    if (root.position.lengthSq() > 1e-10) {
      const alignG = new T.Group();
      alignG.name = '__hk_align';
      alignG.position.copy(root.position);
      while (root.children.length) alignG.add(root.children[0]);
      root.position.set(0, 0, 0);
      root.add(alignG);
    }
    // 2) 应用调用方传入的世界摆放坐标、旋转与缩放，再正式挂载至 parent
    const m = root.userData && root.userData.__hkDeferredMount;
    if (m) {
      delete root.userData.__hkDeferredMount;
      root.position.set(m.x, m.y, m.z);
      if (m.rotOrder) root.rotation.order = m.rotOrder;
      if (m.rx || m.ry || m.rz) root.rotation.set(m.rx, m.ry, m.rz, m.rotOrder || root.rotation.order);
      if (m.scale !== 1) root.scale.setScalar(m.scale);
      if (m.parent) m.parent.add(root);
    }
    // Pool weathered materials: shared neutral pattern texture + per-mesh baked
    // vertex-color tint (keeps authored base colors while collapsing material count).
    try { _consolidateWeatheredMaterials(root); } catch (_e) {}
    try { _consolidateToonVertexColors(root); } catch (_e) {}
    // Safe intra-prop sibling merge (same-material leaf meshes only) before tagging:
    // preserves all group/interactable/collider hierarchy and cuts duplicate DC.
    if (typeof __hkMergePropStaticSiblings === 'function') {
      try { __hkMergePropStaticSiblings(root); } catch (_e) {}
    }
    tagPropSource(root, propSource);
    // [Batch 3] Never spend shadow-map draws on transparent overlays (glass/spray/glow),
    // ink outlines, or tiny scatter props. LineSegments are always decorative ink.
    root.traverse((o) => {
      if (!o) return;
      if (o.isLine || o.isLineSegments) {
        o.castShadow = false;
        if (o.isLineSegments) {
          if (!o.userData) o.userData = {};
          o.userData.__hkOutlineLine = true;
        }
        return;
      }
      if (o.isSprite || o.isPoints) {
        o.castShadow = false;
        return;
      }
      if (o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (let mi = 0; mi < mats.length; mi++) {
          if (mats[mi] && mats[mi].transparent === true) { o.castShadow = false; break; }
        }
      }
    });
    // Micro props never cast shadows (avoids spending shadow-map draws on tiny scatter items).
    if (propSource === 'station_campus/uwabakiShoes' ||
        propSource === 'station_campus/campusStationery' ||
        propSource === 'containers_debris/debrisScatter' ||
        propSource === 'foliage_erosion/groundFlora') {
      root.traverse((o) => {
        if (o && (o.isMesh || o.isSprite || o.isPoints)) o.castShadow = false;
      });
    }
    // 严禁 batchStatic 抽离/合批 v3.0 公共资产内部网格：
    // 否则不透明门框/灯罩/机壳会被焊死到静态批次，而半透明玻璃/灯泡/聚光灯单独随交互旋转造成撕裂！
    root.userData.noMerge = true;
    root.userData.propSeed = seed;
    root.userData.propWeathering = weathering;
    // 3) 统一经由 HKRuntime.lifecycle 登记资产（双宿主唯一真源，去重、规范化 electronic 与 Class 54 门禁）
    if (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.lifecycle) {
      window.HKRuntime.lifecycle.registerProp(root, {
        propSource,
        skipWorldInteract: !!(m && m.skipWorldInteract),
      });
    } else if (root.userData.electronicInteract && !root.userData.electronic) {
      root.userData.electronic = root.userData.electronicInteract;
    }
    // 4) 可逆生命周期：dispose() 从父节点卸载、注销运行时/照明发射器并安全释放独占 GPU 资源
    const _dispose = function () {
      try {
        if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root);
      } catch (_e) {}
      try {
        if (window.HKRuntime && window.HKRuntime.lifecycle &&
            typeof window.HKRuntime.lifecycle.unregisterProp === 'function') {
          window.HKRuntime.lifecycle.unregisterProp(root);
        }
      } catch (_e) {}
      try {
        if (window.HKLightingFX && typeof window.HKLightingFX.disposeEmittersUnder === 'function') {
          window.HKLightingFX.disposeEmittersUnder(root);
        }
      } catch (_e) {}
      try {
        const rp = window.HKResourcePool || (window.HKRuntime && window.HKRuntime.resources);
        if (rp && typeof rp.disposeObjectTree === 'function') rp.disposeObjectTree(root);
      } catch (_e) {}
    };
    if (!root.userData) root.userData = {};
    root.userData.dispose = _dispose;
    return { root, parts, propSource, seed, weathering, dispose: _dispose };
  }

  // ==================== HKProps v3.2 多图元 3D 碰撞协议（OBB / 胶囊 / 圆柱 / 球体 + 实件跟随 + 展厅 B 键精准预览） ====================
  const COLLIDER_COLORS = {
    solid:       0xe88b2e,
    hollow_wall: 0x38b2d8,
    door:        0x2ec474,
    door_open:   0x8aa09a,
    climbable:   0xe6c844,
    trigger:     0x7cd458,
  };

  function getInteractableValue(root, id) {
    const list = root && root.userData && root.userData.interactables;
    if (!Array.isArray(list)) return 0;
    const found = list.find((x) => x && x.id === id);
    return found && Number.isFinite(found.value) ? found.value : 0;
  }

  function _toVec3Arr(p) {
    if (Array.isArray(p)) return [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0];
    if (p && typeof p === 'object') return [Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0];
    return [0, 0, 0];
  }

  function inferColliderShape(c) {
    if (!c || typeof c !== 'object') return 'none';
    if (c.kind === 'none') return 'none';
    const s = c.shape;
    if (s === 'obb' || s === 'box' || s === 'capsule' || s === 'cylinder' || s === 'sphere') {
      return s === 'box' ? 'obb' : s;
    }
    if (c.p0 && c.p1) return (c.radiusTop != null || c.radiusBottom != null) ? 'cylinder' : 'capsule';
    if (c.center && c.radius != null && c.height != null) return 'cylinder';
    if (c.center && c.radius != null) return 'sphere';
    return 'obb';
  }

  // 便捷构建器：按节点自身局部几何边界直接生成贴合 OBB（自动跟随该节点的任意 3D 旋转/倾斜/移动/掉落！）
  function colliderFromNode(node, opts = {}) {
    if (!node || !node.isObject3D) return null;
    node.updateMatrixWorld(true);
    const invNode = new T.Matrix4().copy(node.matrixWorld).invert();
    const mRel = new T.Matrix4();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const v = new T.Vector3();
    node.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.visible || !o.geometry.attributes || !o.geometry.attributes.position) return;
      mRel.multiplyMatrices(invNode, o.matrixWorld);
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mRel);
        if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
        if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
      }
    });
    if (!Number.isFinite(minX)) return null;
    const pad = opts.pad != null ? opts.pad : 0.004;
    const minT = opts.minThickness != null ? opts.minThickness : 0.016;
    if (maxX - minX < minT) { const cx = (minX + maxX) * 0.5; minX = cx - minT * 0.5; maxX = cx + minT * 0.5; }
    if (maxY - minY < minT) { const cy = (minY + maxY) * 0.5; minY = cy - minT * 0.5; maxY = cy + minT * 0.5; }
    if (maxZ - minZ < minT) { const cz = (minZ + maxZ) * 0.5; minZ = cz - minT * 0.5; maxZ = cz + minT * 0.5; }
    const entry = {
      id: opts.id || node.name || 'node_obb',
      kind: opts.kind || 'solid',
      shape: 'obb',
      box: [minX - pad, maxX + pad, minY - pad, maxY + pad, minZ - pad, maxZ + pad],
      node,
    };
    if (opts.linkedInteractable) entry.linkedInteractable = opts.linkedInteractable;
    if (opts.isDynamicBody) entry.isDynamicBody = true;
    if (opts._body) entry._body = opts._body;
    return entry;
  }

  function colliderCapsule(id, p0, p1, radius, opts = {}) {
    const entry = {
      id,
      kind: opts.kind || 'solid',
      shape: 'capsule',
      p0: _toVec3Arr(p0),
      p1: _toVec3Arr(p1),
      radius: Math.max(0.008, Number(radius) || 0.03),
    };
    if (opts.node) entry.node = opts.node;
    if (opts.linkedInteractable) entry.linkedInteractable = opts.linkedInteractable;
    if (opts.isDynamicBody) entry.isDynamicBody = true;
    if (opts._body) entry._body = opts._body;
    return entry;
  }

  function colliderCylinder(id, p0, p1, radius, opts = {}) {
    const entry = {
      id,
      kind: opts.kind || 'solid',
      shape: 'cylinder',
      p0: _toVec3Arr(p0),
      p1: _toVec3Arr(p1),
      radius: Math.max(0.008, Number(radius) || 0.05),
    };
    if (opts.radiusTop != null) entry.radiusTop = Math.max(0.004, Number(opts.radiusTop));
    if (opts.radiusBottom != null) entry.radiusBottom = Math.max(0.004, Number(opts.radiusBottom));
    if (opts.node) entry.node = opts.node;
    if (opts.linkedInteractable) entry.linkedInteractable = opts.linkedInteractable;
    if (opts.isDynamicBody) entry.isDynamicBody = true;
    if (opts._body) entry._body = opts._body;
    return entry;
  }

  function colliderSphere(id, center, radius, opts = {}) {
    const entry = {
      id,
      kind: opts.kind || 'solid',
      shape: 'sphere',
      center: _toVec3Arr(center),
      radius: Math.max(0.008, Number(radius) || 0.05),
    };
    if (opts.node) entry.node = opts.node;
    if (opts.linkedInteractable) entry.linkedInteractable = opts.linkedInteractable;
    if (opts.isDynamicBody) entry.isDynamicBody = true;
    if (opts._body) entry._body = opts._body;
    return entry;
  }

  function colliderFromCurve(ptsOrCurve, radius, opts = {}) {
    const baseId = opts.id || 'curve_seg';
    const segs = Math.max(1, opts.segments || 4);
    let pts = [];
    if (ptsOrCurve && typeof ptsOrCurve.getPoint === 'function') {
      for (let i = 0; i <= segs; i++) pts.push(_toVec3Arr(ptsOrCurve.getPoint(i / segs)));
    } else if (Array.isArray(ptsOrCurve)) {
      pts = ptsOrCurve.map(_toVec3Arr);
    }
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-4) continue;
      out.push(colliderCapsule(`${baseId}_${i}`, a, b, radius, opts));
    }
    return out;
  }

  // 便捷构建器：5 面真中空矩形容器（底板 + 四面薄壁 hollow_wall；默认顶面敞开，可设 openFront:true 给柜体/配电箱用！）
  function colliderHollowBox(prefix, x0, x1, y0, y1, z0, z1, opts = {}) {
    const wt = Math.max(0.012, opts.wallT ?? 0.024);
    const bt = Math.max(0.012, opts.bottomT ?? wt);
    const wallKind = opts.wallKind || 'hollow_wall';
    const baseKind = opts.baseKind || 'solid';
    const node = opts.node || null;
    const out = [];
    const push = (id, kind, box) => {
      if (box[1] - box[0] < 0.005 || box[3] - box[2] < 0.005 || box[5] - box[4] < 0.005) return;
      const e = { id: `${prefix}_${id}`, kind, shape: 'obb', box };
      if (node) e.node = node;
      out.push(e);
    };
    if (opts.hasBottom !== false) push('bottom', baseKind, [x0, x1, y0, Math.min(y1, y0 + bt), z0, z1]);
    if (opts.hasTop === true) push('top', baseKind, [x0, x1, Math.max(y0, y1 - bt), y1, z0, z1]);
    const wy0 = opts.hasBottom !== false ? Math.min(y1 - 0.006, y0 + bt) : y0;
    const wy1 = opts.hasTop === true ? Math.max(wy0 + 0.006, y1 - bt) : y1;
    if (opts.openBack !== true)  push('wall_back',  wallKind, [x0, x1, wy0, wy1, z0, Math.min(z1, z0 + wt)]);
    if (opts.openFront !== true) push('wall_front', wallKind, [x0, x1, wy0, wy1, Math.max(z0, z1 - wt), z1]);
    if (opts.openLeft !== true)  push('wall_left',  wallKind, [x0, Math.min(x1, x0 + wt), wy0, wy1, z0 + wt * 0.5, z1 - wt * 0.5]);
    if (opts.openRight !== true) push('wall_right', wallKind, [Math.max(x0, x1 - wt), x1, wy0, wy1, z0 + wt * 0.5, z1 - wt * 0.5]);
    return out;
  }

  // 便捷构建器：真中空圆形桶/涵管/井圈（底圆盘 + 沿圆周 N 段薄壁 hollow_wall OBB，支持上宽下窄锥桶斜倾！）
  function colliderHollowCylinder(prefix, cx, cz, rBot, rTop, y0, y1, opts = {}) {
    const segs = Math.max(6, Math.min(14, opts.segments || 10));
    const wt = Math.max(0.012, opts.wallT ?? 0.026);
    const bt = Math.max(0.012, opts.bottomT ?? 0.024);
    const wallKind = opts.wallKind || 'hollow_wall';
    const baseKind = opts.baseKind || 'solid';
    const node = opts.node || null;
    const out = [];
    if (opts.hasBottom !== false) {
      out.push(colliderCylinder(`${prefix}_bottom`, [cx, y0, cz], [cx, Math.min(y1, y0 + bt), cz], rBot, { kind: baseKind, node }));
    }
    const wy0 = opts.hasBottom !== false ? Math.min(y1 - 0.008, y0 + bt) : y0;
    const h = Math.max(0.01, y1 - wy0);
    const rMid = (rBot + rTop) * 0.5 - wt * 0.5;
    const dr = rTop - rBot;
    const slopeLen = Math.hypot(h, dr);
    const tilt = Math.atan2(dr, h); // 正值表示上口外扩
    const segW = 2 * Math.max(rBot, rTop) * Math.sin(Math.PI / segs) + 0.008;
    const yMid = (wy0 + y1) * 0.5;
    const qY = new T.Quaternion();
    const qTilt = new T.Quaternion();
    const q = new T.Quaternion();
    const axY = new T.Vector3(0, 1, 0);
    const axZ = new T.Vector3(0, 0, 1);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      qY.setFromAxisAngle(axY, -a);
      qTilt.setFromAxisAngle(axZ, -tilt);
      q.copy(qY).multiply(qTilt);
      const e = {
        id: `${prefix}_wall_${i}`,
        kind: wallKind,
        shape: 'obb',
        center: [cx + Math.cos(a) * rMid, yMid, cz + Math.sin(a) * rMid],
        size: [wt, slopeLen, segW],
        quat: [q.x, q.y, q.z, q.w],
      };
      if (node) e.node = node;
      out.push(e);
    }
    return out;
  }

  // 便捷构建器：任意 4 个 3D 角点贴合薄板 OBB（完美贴合梯形斗车斜壁、梯形超市车篮壁、斜塌铁丝网）
  function colliderQuadObb(id, pBL, pBR, pTL, pTR, thickness = 0.032, opts = {}) {
    const vBL = new T.Vector3(..._toVec3Arr(pBL));
    const vBR = new T.Vector3(..._toVec3Arr(pBR));
    const vTL = new T.Vector3(..._toVec3Arr(pTL));
    const vTR = new T.Vector3(..._toVec3Arr(pTR));
    const midL = vBL.clone().lerp(vTL, 0.5);
    const midR = vBR.clone().lerp(vTR, 0.5);
    const midB = vBL.clone().lerp(vBR, 0.5);
    const midT = vTL.clone().lerp(vTR, 0.5);
    const dx = midR.clone().sub(midL);
    const w = dx.length();
    if (w < 0.008) return null;
    const ux = dx.divideScalar(w);
    const dyRaw = midT.clone().sub(midB);
    const dyOrtho = dyRaw.clone().addScaledVector(ux, -dyRaw.dot(ux));
    const h = dyOrtho.length();
    if (h < 0.008) return null;
    const uy = dyOrtho.divideScalar(h);
    const uz = new T.Vector3().crossVectors(ux, uy).normalize();
    const m4 = new T.Matrix4().makeBasis(ux, uy, uz);
    const q = new T.Quaternion().setFromRotationMatrix(m4);
    const ctr = vBL.clone().add(vBR).add(vTL).add(vTR).multiplyScalar(0.25);
    const e = {
      id,
      kind: opts.kind || 'hollow_wall',
      shape: 'obb',
      center: [ctr.x, ctr.y, ctr.z],
      size: [w, h, Math.max(0.012, thickness)],
      quat: [q.x, q.y, q.z, q.w],
    };
    if (opts.node) e.node = opts.node;
    if (opts.linkedInteractable) e.linkedInteractable = opts.linkedInteractable;
    return e;
  }

  /**
   * 统一碰撞体绑定入口（单一真源，所有 12 包与 runtime 均通过 HKProps.bindColliders 调用）：
   * 将包内声明的 box/capsule/cylinder/frustum/tube/sphere 规格归一化为标准多图元碰撞体，
   * 写入 root.userData.colliders 并失效碰撞体缓存（引擎空闲/缓存路径同步刷新）。
   */
  function bindColliders(root, list) {
    if (!root || !Array.isArray(list)) return;
    const out = [];
    let seq = 0;
    const mapKind = (c) => {
      if (c.kind) return c.kind;
      const t = c.tag || '';
      if (t === 'ladder') return 'climbable';
      if (t === 'door' || t === 'lid') return 'door';
      if (t === 'trigger') return 'trigger';
      return 'solid';
    };
    for (const c of list) {
      if (!c || typeof c !== 'object') continue;
      if (c.shape === 'obb' || c.shape === 'capsule' || c.shape === 'cylinder' || c.shape === 'sphere') {
        out.push(c);
        continue;
      }
      const id = c.id || `${c.tag || 'col'}_${seq++}`;
      const kind = mapKind(c);
      const node = c.node || c.bindTo || null;
      const opts = node ? { kind, node } : { kind };
      const _copyExtra = (entry) => {
        if (c.swingPendulumId) entry.swingPendulumId = c.swingPendulumId;
        if (c.isSwingSeat) entry.isSwingSeat = true;
        if (c.isSwingChain) entry.isSwingChain = true;
        return entry;
      };
      if (c.type === 'box' && Array.isArray(c.center) && Array.isArray(c.size)) {
        const entry = {
          id, kind, shape: 'obb',
          center: [+c.center[0], +c.center[1], +c.center[2]],
          size: [Math.max(0.012, +c.size[0]), Math.max(0.012, +c.size[1]), Math.max(0.012, +c.size[2])],
        };
        if (Array.isArray(c.rotation) && c.rotation.length >= 3) entry.rot = [+c.rotation[0], +c.rotation[1], +c.rotation[2]];
        else if (Array.isArray(c.rot) && c.rot.length >= 3) entry.rot = [+c.rot[0], +c.rot[1], +c.rot[2]];
        if (node) entry.node = node;
        out.push(_copyExtra(entry));
      } else if (c.type === 'capsule' && c.a && c.b) {
        out.push(_copyExtra(colliderCapsule(id, c.a, c.b, c.radius ?? 0.04, opts)));
      } else if (c.type === 'cylinder' && c.a && c.b) {
        out.push(_copyExtra(colliderCylinder(id, c.a, c.b, c.radius ?? 0.05, opts)));
      } else if (c.type === 'frustum' && c.a && c.b) {
        const rA = c.rA ?? c.radiusBottom ?? c.radius ?? 0.05;
        const rB = c.rB ?? c.radiusTop ?? c.radius ?? 0.05;
        out.push(colliderCylinder(id, c.a, c.b, Math.max(rA, rB), {
          ...opts, radiusBottom: rA, radiusTop: rB,
        }));
      } else if (c.type === 'tube' && Array.isArray(c.points) && c.points.length >= 2) {
        const segs = colliderFromCurve(c.points, c.radius ?? 0.025, { ...opts, id });
        for (const s of segs) out.push(s);
      } else if (c.type === 'sphere' && c.center) {
        out.push(colliderSphere(id, c.center, c.radius ?? 0.05, opts));
      }
    }
    if (!root.userData) root.userData = {};
    root.userData.colliders = out;
    invalidateColliderCache(root);
  }

  function computePropColliders(root) {
    if (!root) return { source: 'none', items: [] };
    if (Array.isArray(root.userData && root.userData.colliders)) {
      return { source: 'explicit', items: root.userData.colliders };
    }
    // 兜底自动生成：按子 Mesh 自身局部边界生成贴合 OBB（绝不再压扁成膨胀外接立方体）
    root.updateMatrixWorld(true);
    const items = [];
    let idx = 0;
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.visible || o.userData.noCollide || o.userData.collide === 'none') return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.transparent) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      if (!bb || bb.isEmpty()) return;
      const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
      if (sx * sy * sz < 0.0015) return;
      items.push({
        id: `auto_${idx++}`,
        kind: o.userData.collide === 'trigger' ? 'trigger' : 'solid',
        shape: 'obb',
        box: [bb.min.x, bb.max.x, bb.min.y, bb.max.y, bb.min.z, bb.max.z],
        node: o,
        auto: true,
      });
    });
    return { source: 'auto_fallback', items };
  }

  const _wPos = new T.Vector3();
  const _wQuat = new T.Quaternion();
  const _wScale = new T.Vector3();
  const _lMat = new T.Matrix4();
  const _wMat = new T.Matrix4();
  const _lQuat = new T.Quaternion();
  const _lEuler = new T.Euler();
  const _lPos = new T.Vector3();
  const _lOne = new T.Vector3(1, 1, 1);
  const _upY = new T.Vector3(0, 1, 0);

  function _evalWorldCollider(c, refMat, root) {
    const shape = inferColliderShape(c);
    if (shape === 'none') return null;

    if (shape === 'obb') {
      let cx, cy, cz, hx, hy, hz;
      if (Array.isArray(c.box) && c.box.length >= 6) {
        cx = (c.box[0] + c.box[1]) * 0.5;
        cy = (c.box[2] + c.box[3]) * 0.5;
        cz = (c.box[4] + c.box[5]) * 0.5;
        hx = Math.max(0.005, (c.box[1] - c.box[0]) * 0.5);
        hy = Math.max(0.005, (c.box[3] - c.box[2]) * 0.5);
        hz = Math.max(0.005, (c.box[5] - c.box[4]) * 0.5);
      } else if (Array.isArray(c.center) && Array.isArray(c.size)) {
        cx = c.center[0]; cy = c.center[1]; cz = c.center[2];
        hx = Math.max(0.005, Math.abs(c.size[0]) * 0.5);
        hy = Math.max(0.005, Math.abs(c.size[1]) * 0.5);
        hz = Math.max(0.005, Math.abs(c.size[2]) * 0.5);
      } else {
        return null;
      }
      _lPos.set(cx, cy, cz);
      if (Array.isArray(c.quat) && c.quat.length === 4) {
        _lQuat.set(c.quat[0], c.quat[1], c.quat[2], c.quat[3]).normalize();
      } else if (Array.isArray(c.rot) && c.rot.length >= 3) {
        _lEuler.set(c.rot[0] || 0, c.rot[1] || 0, c.rot[2] || 0, 'XYZ');
        _lQuat.setFromEuler(_lEuler);
      } else {
        _lQuat.identity();
      }
      _lMat.compose(_lPos, _lQuat, _lOne);
      _wMat.multiplyMatrices(refMat, _lMat);
      _wMat.decompose(_wPos, _wQuat, _wScale);
      const whx = hx * Math.abs(_wScale.x);
      const why = hy * Math.abs(_wScale.y);
      const whz = hz * Math.abs(_wScale.z);
      const ux = new T.Vector3(1, 0, 0).applyQuaternion(_wQuat);
      const uy = new T.Vector3(0, 1, 0).applyQuaternion(_wQuat);
      const uz = new T.Vector3(0, 0, 1).applyQuaternion(_wQuat);
      const ex = Math.abs(ux.x) * whx + Math.abs(uy.x) * why + Math.abs(uz.x) * whz;
      const ey = Math.abs(ux.y) * whx + Math.abs(uy.y) * why + Math.abs(uz.y) * whz;
      const ez = Math.abs(ux.z) * whx + Math.abs(uy.z) * why + Math.abs(uz.z) * whz;
      return {
        shape: 'obb',
        id: c.id || '',
        kind: c.kind || 'solid',
        propRoot: root,
        center: _wPos.clone(),
        quat: _wQuat.clone(),
        hx: whx, hy: why, hz: whz,
        ux, uy, uz,
        x0: _wPos.x - ex, x1: _wPos.x + ex,
        y0: _wPos.y - ey, y1: _wPos.y + ey,
        z0: _wPos.z - ez, z1: _wPos.z + ez,
      };
    }

    refMat.decompose(_wPos, _wQuat, _wScale);
    const avgScale = (Math.abs(_wScale.x) + Math.abs(_wScale.y) + Math.abs(_wScale.z)) / 3;

    if (shape === 'capsule' || shape === 'cylinder') {
      let lp0, lp1;
      if (c.p0 && c.p1) {
        lp0 = new T.Vector3(..._toVec3Arr(c.p0));
        lp1 = new T.Vector3(..._toVec3Arr(c.p1));
      } else if (c.center && c.height != null) {
        const ctr = _toVec3Arr(c.center);
        const hh = Math.abs(Number(c.height)) * 0.5;
        const ax = c.axis || 'y';
        if (ax === 'x') { lp0 = new T.Vector3(ctr[0] - hh, ctr[1], ctr[2]); lp1 = new T.Vector3(ctr[0] + hh, ctr[1], ctr[2]); }
        else if (ax === 'z') { lp0 = new T.Vector3(ctr[0], ctr[1], ctr[2] - hh); lp1 = new T.Vector3(ctr[0], ctr[1], ctr[2] + hh); }
        else { lp0 = new T.Vector3(ctr[0], ctr[1] - hh, ctr[2]); lp1 = new T.Vector3(ctr[0], ctr[1] + hh, ctr[2]); }
      } else {
        return null;
      }
      const wp0 = lp0.applyMatrix4(refMat);
      const wp1 = lp1.applyMatrix4(refMat);
      const rBase = Math.max(0.005, (Number(c.radius) || 0.04) * avgScale);
      const rt = c.radiusTop != null ? Math.max(0.004, Number(c.radiusTop) * avgScale) : rBase;
      const rb = c.radiusBottom != null ? Math.max(0.004, Number(c.radiusBottom) * avgScale) : rBase;
      const rMax = Math.max(rt, rb);
      const capPad = shape === 'capsule' ? rMax : rMax;
      return {
        shape,
        id: c.id || '',
        kind: c.kind || 'solid',
        propRoot: root,
        p0: wp0, p1: wp1,
        radius: rMax,
        radiusTop: rt,
        radiusBottom: rb,
        x0: Math.min(wp0.x, wp1.x) - capPad, x1: Math.max(wp0.x, wp1.x) + capPad,
        y0: Math.min(wp0.y, wp1.y) - (shape === 'capsule' ? rMax : 0), y1: Math.max(wp0.y, wp1.y) + (shape === 'capsule' ? rMax : 0),
        z0: Math.min(wp0.z, wp1.z) - capPad, z1: Math.max(wp0.z, wp1.z) + capPad,
      };
    }

    if (shape === 'sphere') {
      if (!c.center) return null;
      const wc = new T.Vector3(..._toVec3Arr(c.center)).applyMatrix4(refMat);
      const wr = Math.max(0.006, (Number(c.radius) || 0.05) * avgScale);
      return {
        shape: 'sphere',
        id: c.id || '',
        kind: c.kind || 'solid',
        propRoot: root,
        center: wc,
        radius: wr,
        x0: wc.x - wr, x1: wc.x + wr,
        y0: wc.y - wr, y1: wc.y + wr,
        z0: wc.z - wr, z1: wc.z + wr,
      };
    }
    return null;
  }

  function _colliderNode(c) {
    if (!c) return null;
    if (c.node && c.node.isObject3D) return c.node;
    if (c.bindTo && c.bindTo.isObject3D) return c.bindTo;
    return null;
  }

  function _propHasDynamicCollider(items) {
    for (let i = 0; i < items.length; i++) {
      const c = items[i];
      if (c && (c.node || c.bindTo || c.linkedInteractable)) return true;
    }
    return false;
  }

  function _isNodeSkippedOrDetached(node, root) {
    if (!node || !node.isObject3D) return false;
    let cur = node;
    let attached = false;
    while (cur) {
      if (cur.userData && cur.userData.__hkSkipCollide) return true;
      if (cur === root) { attached = true; break; }
      cur = cur.parent;
    }
    return !attached;
  }

  function _isHeldOrSkipped(node) {
    if (!node || !node.isObject3D) return false;
    const heldSlot = window.__hkWorldRuntime && window.__hkWorldRuntime.heldSlot;
    let cur = node;
    while (cur) {
      if (heldSlot && cur === heldSlot) return true;
      if (cur.userData && (cur.userData.__hkHeld || cur.userData.__hkSkipCollide)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function invalidateColliderCache(root) {
    if (!root || !root.userData) return;
    root.userData.__hkStaticCols = null;
    root.userData.__hkStaticColsCount = 0;
    root.userData.__hkStaticPosKey = '';
    root.userData.__hkStaticColsSig = '';
    root.userData.__hkDynamicCols = null;
    root.userData.__hkDynamicColsCount = 0;
    root.userData.__hkDynamicColsSig = '';
    root.userData.__hkStaticColsRef = null;
    root.userData.__hkDynamicColsRef = null;
    root.userData.__hkFrameColsId = -1;
    root.userData.__hkFrameCols = null;
    root.userData.__hkStaticTrigs = null;
    root.userData.__hkWorldColSpan = null;
    try {
      if (typeof window !== 'undefined') {
        window.__HK_PROP_COLLIDER_GRID_VER = (Number(window.__HK_PROP_COLLIDER_GRID_VER) || 0) + 1;
        if (window.HK && window.HK.Collide && typeof window.HK.Collide.invalidatePropGrid === 'function') {
          window.HK.Collide.invalidatePropGrid();
        }
      }
    } catch (_e) {}
  }

  // 祖先链动态判定：父复合资产动画移动子资产/悬挂子件时，子碰撞体也必须逐帧跟随（不得被静态缓存冻死）
  function _nodeHasPropActivity(node) {
    const ud = node && node.userData;
    if (!ud) return false;
    if (typeof ud.update === 'function' || typeof ud.__streetTick === 'function' || typeof ud.__tabletopExtraTick === 'function') return true;
    if (ud.electronic || ud.electronicInteract || ud.electronicFX) return true;
    if (Array.isArray(ud.interactables) && ud.interactables.length > 0) return true;
    if (ud.__hkDynamicBody || ud.__hkPhysBody || ud.hkPortable) return true;
    return false;
  }

  function _hasAncestorPropActivity(root, includeSelf) {
    let cur = includeSelf ? root : (root && root.parent);
    while (cur) {
      if (_nodeHasPropActivity(cur)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function _syncWorldMatrices(root) {
    if (!root) return;
    if (typeof root.updateWorldMatrix === 'function') {
      root.updateWorldMatrix(true, true);
    } else {
      root.updateMatrixWorld(true);
    }
  }

  function _colliderWorldSig(root, items) {
    const rootE = root.matrixWorld && root.matrixWorld.elements ? root.matrixWorld.elements : null;
    let sig = String(items.length);
    if (rootE) {
      for (let i = 0; i < 16; i++) sig += ',' + Math.round(rootE[i] * 1000);
    }
    for (let i = 0; i < items.length; i++) {
      const c = items[i];
      if (!c) continue;
      const nd = _colliderNode(c);
      if (nd && nd.matrixWorld) {
        const e = nd.matrixWorld.elements;
        sig += '|' + Math.round(e[0] * 1000) + ',' + Math.round(e[1] * 1000) + ',' + Math.round(e[2] * 1000)
          + ',' + Math.round(e[4] * 1000) + ',' + Math.round(e[5] * 1000) + ',' + Math.round(e[6] * 1000)
          + ',' + Math.round(e[8] * 1000) + ',' + Math.round(e[9] * 1000) + ',' + Math.round(e[10] * 1000)
          + ',' + Math.round(e[12] * 1000) + ',' + Math.round(e[13] * 1000) + ',' + Math.round(e[14] * 1000);
      }
      if (c.disabled) sig += 'D';
    }
    return sig;
  }

  function getWorldColliders(root, out = []) {
    if (!root || !root.visible || !root.parent || _isHeldOrSkipped(root)) return out;
    const ud = root.userData || (root.userData = {});
    const frameId = (typeof window !== 'undefined' && window.__HIKARI_FRAME_ID) || 0;
    // 帧级快路径：同一渲染帧内未失效的道具直接复用已计算的碰撞体，避免每帧数百次 updateWorldMatrix + 字符串签名
    if (frameId > 0 && ud.__hkFrameColsId === frameId && ud.__hkFrameCols) {
      const fc = ud.__hkFrameCols;
      for (let i = 0; i < fc.length; i++) out.push(fc[i]);
      return out;
    }
    const { items } = computePropColliders(root);
    if (!items.length) {
      if (frameId > 0) { ud.__hkFrameColsId = frameId; ud.__hkFrameCols = []; }
      return out;
    }
    const isDynamic = _propHasDynamicCollider(items) || _nodeHasPropActivity(root) || _hasAncestorPropActivity(root, false) ||
      !!ud.electronic || !!ud.electronicInteract || !!ud.__hkDynamicBody || !!ud.detachables;
    _syncWorldMatrices(root);
    const sig = _colliderWorldSig(root, items);
    if (!isDynamic && ud.__hkStaticCols && ud.__hkStaticColsCount === items.length && ud.__hkStaticColsRef === items && ud.__hkStaticColsSig === sig) {
      const sc = ud.__hkStaticCols;
      if (frameId > 0) { ud.__hkFrameColsId = frameId; ud.__hkFrameCols = sc; }
      for (let i = 0; i < sc.length; i++) out.push(sc[i]);
      return out;
    }
    if (isDynamic && ud.__hkDynamicCols && ud.__hkDynamicColsCount === items.length && ud.__hkDynamicColsRef === items && ud.__hkDynamicColsSig === sig) {
      const fc = ud.__hkDynamicCols;
      if (frameId > 0) { ud.__hkFrameColsId = frameId; ud.__hkFrameCols = fc; }
      for (let i = 0; i < fc.length; i++) out.push(fc[i]);
      return out;
    }
    const alignNode = root.children.find((c) => c && c.name === '__hk_align') || root;
    const baseMat = alignNode.matrixWorld;
    const localOut = [];
    for (const c of items) {
      if (!c || c.kind === 'none' || c.kind === 'trigger') continue;
      const refNode = _colliderNode(c);
      if (refNode && _isNodeSkippedOrDetached(refNode, root)) continue;
      const refMat = refNode ? refNode.matrixWorld : baseMat;
      const wc = _evalWorldCollider(c, refMat, root);
      if (wc) { localOut.push(wc); out.push(wc); }
    }
    if (!isDynamic) {
      ud.__hkStaticCols = localOut;
      ud.__hkStaticColsCount = items.length;
      ud.__hkStaticColsRef = items;
      ud.__hkStaticColsSig = sig;
      ud.__hkStaticPosKey = `${root.position.x.toFixed(3)},${root.position.y.toFixed(3)},${root.position.z.toFixed(3)},${root.rotation.y.toFixed(3)}`;
    } else {
      ud.__hkDynamicCols = localOut;
      ud.__hkDynamicColsCount = items.length;
      ud.__hkDynamicColsRef = items;
      ud.__hkDynamicColsSig = sig;
    }
    if (frameId > 0) {
      ud.__hkFrameColsId = frameId;
      ud.__hkFrameColsCount = items.length;
      ud.__hkFrameCols = localOut;
    }
    return out;
  }

  function getWorldColliderBoxes(root, out = []) {
    return getWorldColliders(root, out);
  }

  function getWorldTriggers(root, out = []) {
    if (!root || !root.visible) return out;
    const { items } = computePropColliders(root);
    if (!items.length) return out;
    const ud = root.userData || (root.userData = {});
    if (ud.__hkStaticTrigs) {
      for (let i = 0; i < ud.__hkStaticTrigs.length; i++) out.push(ud.__hkStaticTrigs[i]);
      return out;
    }
    let hasTrig = false;
    for (let i = 0; i < items.length; i++) { if (items[i] && items[i].kind === 'trigger') { hasTrig = true; break; } }
    if (!hasTrig) { ud.__hkStaticTrigs = []; return out; }
    root.updateMatrixWorld(true);
    const alignNode = root.children.find((c) => c && c.name === '__hk_align') || root;
    const baseMat = alignNode.matrixWorld;
    const localOut = [];
    for (const c of items) {
      if (!c || c.kind !== 'trigger') continue;
      const refMat = (c.node && c.node.isObject3D) ? c.node.matrixWorld : baseMat;
      const wc = _evalWorldCollider(c, refMat, root);
      if (wc) { localOut.push(wc); out.push(wc); }
    }
    ud.__hkStaticTrigs = localOut;
    return out;
  }

  // [Slice 3] Exact local top-face ramp height for tilted climbable OBBs (e.g. sloped parkSlide chute)
  function _queryTiltedObbRampY(c, x, z, curY, maxStep, pad) {
    if (!c || !c.uy || !c.ux || !c.uz) return -Infinity;
    if (!(Math.abs(c.uy.y) < 0.995 && Math.abs(c.uy.y) > 0.25)) return -Infinity;
    const tx = c.center.x + c.uy.x * c.hy;
    const ty = c.center.y + c.uy.y * c.hy;
    const tz = c.center.z + c.uy.z * c.hy;
    let surfY = ty - ((x - tx) * c.uy.x + (z - tz) * c.uy.z) / c.uy.y;
    if (!Number.isFinite(surfY)) return -Infinity;
    surfY = Math.max(c.y0, Math.min(c.y1, surfY));
    const vx = x - c.center.x, vy = surfY - c.center.y, vz = z - c.center.z;
    const lx = vx * c.ux.x + vy * c.ux.y + vz * c.ux.z;
    const lz = vx * c.uz.x + vy * c.uz.y + vz * c.uz.z;
    if (Math.abs(lx) <= c.hx + pad && Math.abs(lz) <= c.hz + pad && surfY <= curY + maxStep) return surfY;
    return -Infinity;
  }

  function queryClimbableTopY(x, z, curY, maxStep, colliders) {
    let best = -Infinity;
    const pad = 0.06;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c || c.kind !== 'climbable') continue;
      if (c.y1 <= best) continue;
      const tiltedObb = c.shape === 'obb' && !!(c.uy && c.ux && c.uz) &&
        Math.abs(c.uy.y) < 0.995 && Math.abs(c.uy.y) > 0.25;
      // Tilted climbable OBBs are sampled by their exact local top plane, never rejected by peak c.y1
      if (!tiltedObb && c.shape !== 'sphere' && c.y1 > curY + maxStep) continue;
      if (x < c.x0 - pad || x > c.x1 + pad || z < c.z0 - pad || z > c.z1 + pad) continue;
      if (c.shape === 'obb') {
        if (tiltedObb) {
          const surfY = _queryTiltedObbRampY(c, x, z, curY, maxStep, pad);
          if (surfY > best) best = surfY;
        } else {
          const vx = x - c.center.x, vz = z - c.center.z;
          const lx = vx * c.ux.x + vz * c.ux.z;
          const lz = vx * c.uz.x + vz * c.uz.z;
          if (Math.abs(lx) <= c.hx + pad && Math.abs(lz) <= c.hz + pad) best = c.y1;
        }
      } else if (c.shape === 'cylinder' || c.shape === 'capsule') {
        const dx = c.p1.x - c.p0.x, dz = c.p1.z - c.p0.z;
        const l2 = dx * dx + dz * dz;
        const t = l2 > 1e-6 ? clamp(((x - c.p0.x) * dx + (z - c.p0.z) * dz) / l2, 0, 1) : 0;
        const cx = c.p0.x + dx * t, cz = c.p0.z + dz * t;
        const rad = (c.radius || 0.1) + pad;
        if ((x - cx) * (x - cx) + (z - cz) * (z - cz) <= rad * rad) best = c.y1;
      } else if (c.shape === 'sphere') {
        // [Class 41] 岩石球冠采用真实球面高度场 cy + sqrt(r^2 - d^2)，允许角色沿石头弧面平滑踩踏上顶！
        const rad = (c.radius || 0.1) + pad;
        const dx = x - c.center.x, dz = z - c.center.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= rad * rad) {
          const rRaw = Math.max(0.05, c.radius || 0.1);
          const domeH = Math.sqrt(Math.max(0, rRaw * rRaw - Math.min(d2, rRaw * rRaw)));
          const surfY = Math.min(c.y1, c.center.y + domeH);
          if (surfY <= curY + maxStep && surfY > best) best = surfY;
        }
      }
    }
    return best;
  }

  // 3D 线段对线段最近点（用于胶囊/圆柱与角色垂直胶囊的精确解算）
  function _closestPtSegSeg(p1, q1, p2, q2) {
    const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
    const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
    const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
    const a = d1x * d1x + d1y * d1y + d1z * d1z;
    const e = d2x * d2x + d2y * d2y + d2z * d2z;
    const f = d2x * rx + d2y * ry + d2z * rz;
    let s = 0, t = 0;
    if (a <= 1e-8 && e <= 1e-8) { s = 0; t = 0; }
    else if (a <= 1e-8) { s = 0; t = clamp(f / e, 0, 1); }
    else {
      const c = d1x * rx + d1y * ry + d1z * rz;
      if (e <= 1e-8) { t = 0; s = clamp(-c / a, 0, 1); }
      else {
        const b = d1x * d2x + d1y * d2y + d1z * d2z;
        const denom = a * e - b * b;
        s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
        else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
      }
    }
    return {
      s, t,
      c1x: p1.x + d1x * s, c1y: p1.y + d1y * s, c1z: p1.z + d1z * s,
      c2x: p2.x + d2x * t, c2y: p2.y + d2y * t, c2z: p2.z + d2z * t,
    };
  }

  // 主场景精确多图元碰撞推离：角色垂直胶囊 (ent.x, [py0, py1], ent.z) + 半径 r 对抗 OBB / 胶囊 / 圆柱 / 球体
  function resolveCircleAgainstColliders(ent, r, py0, py1, colliders) {
    let hit = false, hitNx = 0, hitNz = 0;
    const pTop = { x: ent.x, y: py1, z: ent.z };
    const pBot = { x: ent.x, y: py0, z: ent.z };

    for (const c of colliders) {
      // 可踩踏表面在迈步高度内 (<= 0.50m) 由 queryClimbableTopY 承托，绝不作水平墙阻挡玩家！
      if (c.kind === 'climbable' && (c.y1 <= py0 + 0.50 || c.shape === 'sphere')) continue;
      // [Slice 3] 倾斜可踩踏 OBB（滑梯滑道）按真实局部坡面高度判定，低处可直接踩上/滑下，绝不当作水平墙！
      if (c.kind === 'climbable' && c.shape === 'obb' && c.uy && c.ux && c.uz &&
          Math.abs(c.uy.y) < 0.995 && Math.abs(c.uy.y) > 0.25) {
        const rampY = queryClimbableTopY(ent.x, ent.z, py0, 0.50, [c]);
        if (Number.isFinite(rampY) && rampY <= py0 + 0.50) continue;
      }
      // 粗筛世界包围盒
      if (py1 <= c.y0 || py0 >= c.y1) continue;
      if (ent.x + r <= c.x0 || ent.x - r >= c.x1 || ent.z + r <= c.z0 || ent.z - r >= c.z1) continue;

      if (c.shape === 'obb') {
        // 沿角色高度采样 5 个点投影到 OBB 局部坐标求最近点，彻底杜绝旋转件 AABB 膨胀！
        let bestD2 = Infinity, bestQx = 0, bestQy = 0, bestQz = 0, bestSampleY = py0;
        let insideLocal = false, bestFacePen = Infinity, bestFaceAxis = null, bestFaceSign = 1;
        const SAMPLES = 5;
        for (let i = 0; i <= SAMPLES; i++) {
          const sy = py0 + (py1 - py0) * (i / SAMPLES);
          const vx = ent.x - c.center.x, vy = sy - c.center.y, vz = ent.z - c.center.z;
          const lx = vx * c.ux.x + vy * c.ux.y + vz * c.ux.z;
          const ly = vx * c.uy.x + vy * c.uy.y + vz * c.uy.z;
          const lz = vx * c.uz.x + vy * c.uz.y + vz * c.uz.z;
          const clx = clamp(lx, -c.hx, c.hx);
          const cly = clamp(ly, -c.hy, c.hy);
          const clz = clamp(lz, -c.hz, c.hz);
          const dlx = lx - clx, dly = ly - cly, dlz = lz - clz;
          const d2 = dlx * dlx + dly * dly + dlz * dlz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestSampleY = sy;
            bestQx = c.center.x + c.ux.x * clx + c.uy.x * cly + c.uz.x * clz;
            bestQy = c.center.y + c.ux.y * clx + c.uy.y * cly + c.uz.y * clz;
            bestQz = c.center.z + c.ux.z * clx + c.uy.z * cly + c.uz.z * clz;
            if (d2 <= 1e-8) {
              insideLocal = true;
              const px = c.hx - Math.abs(lx), py = c.hy - Math.abs(ly), pz = c.hz - Math.abs(lz);
              const axes = [
                { pen: px, ax: c.ux, sgn: lx >= 0 ? 1 : -1 },
                { pen: pz, ax: c.uz, sgn: lz >= 0 ? 1 : -1 },
                { pen: py, ax: c.uy, sgn: ly >= 0 ? 1 : -1 },
              ];
              for (const a of axes) {
                const hLen = Math.hypot(a.ax.x, a.ax.z);
                if (hLen > 0.25 && a.pen < bestFacePen) {
                  bestFacePen = a.pen; bestFaceAxis = a.ax; bestFaceSign = a.sgn;
                }
              }
            }
          }
        }
        if (bestD2 < r * r) {
          hit = true;
          if (!insideLocal && bestD2 > 1e-7) {
            const dx = ent.x - bestQx, dz = ent.z - bestQz;
            const hDist = Math.hypot(dx, dz);
            const dy = bestSampleY - bestQy;
            const d3 = Math.sqrt(bestD2);
            const push = r - d3;
            if (hDist > 1e-5) {
              const nx = dx / hDist, nz = dz / hDist;
              ent.x += nx * push; ent.z += nz * push;
              hitNx = nx; hitNz = nz;
            } else if (Math.abs(dy) < r) {
              ent.x += 0.02; hitNx = 1; hitNz = 0;
            }
          } else if (bestFaceAxis) {
            const hLen = Math.hypot(bestFaceAxis.x, bestFaceAxis.z) || 1;
            const nx = (bestFaceAxis.x * bestFaceSign) / hLen;
            const nz = (bestFaceAxis.z * bestFaceSign) / hLen;
            const push = bestFacePen + r;
            ent.x += nx * push; ent.z += nz * push;
            hitNx = nx; hitNz = nz;
          }
        }
      } else if (c.shape === 'capsule' || c.shape === 'cylinder') {
        pBot.x = ent.x; pBot.z = ent.z; pTop.x = ent.x; pTop.z = ent.z;
        const cp = _closestPtSegSeg(pBot, pTop, c.p0, c.p1);
        const radAtT = c.shape === 'cylinder'
          ? (c.radiusBottom + (c.radiusTop - c.radiusBottom) * cp.t)
          : c.radius;
        const dx = cp.c1x - cp.c2x, dy = cp.c1y - cp.c2y, dz = cp.c1z - cp.c2z;
        const sumR = r + radAtT;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < sumR * sumR) {
          // 圆柱端面外允许略微竖向净空
          if (c.shape === 'cylinder' && Math.abs(dy) > 0.08 && (cp.t <= 0.001 || cp.t >= 0.999)) continue;
          hit = true;
          const hDist = Math.hypot(dx, dz);
          const d3 = Math.sqrt(Math.max(1e-8, d2));
          const push = sumR - d3;
          if (hDist > 1e-5) {
            const nx = dx / hDist, nz = dz / hDist;
            ent.x += nx * push; ent.z += nz * push;
            hitNx = nx; hitNz = nz;
          } else {
            ent.x += push; hitNx = 1; hitNz = 0;
          }
        }
      } else if (c.shape === 'sphere') {
        const sy = clamp(c.center.y, py0, py1);
        const dx = ent.x - c.center.x, dy = sy - c.center.y, dz = ent.z - c.center.z;
        const sumR = r + c.radius;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < sumR * sumR) {
          hit = true;
          const hDist = Math.hypot(dx, dz);
          const d3 = Math.sqrt(Math.max(1e-8, d2));
          const push = sumR - d3;
          if (hDist > 1e-5) {
            const nx = dx / hDist, nz = dz / hDist;
            ent.x += nx * push; ent.z += nz * push;
            hitNx = nx; hitNz = nz;
          } else {
            ent.x += push; hitNx = 1; hitNz = 0;
          }
        }
      }
    }
    return { hit, nx: hitNx, nz: hitNz };
  }

  function _makeCapsuleLatheGeo(radius, segLen) {
    const half = segLen * 0.5;
    const pts = [];
    const capSteps = 5;
    for (let i = 0; i <= capSteps; i++) {
      const a = -Math.PI * 0.5 + (Math.PI * 0.5) * (i / capSteps);
      pts.push(new T.Vector2(Math.max(0.0005, Math.cos(a) * radius), -half + Math.sin(a) * radius));
    }
    for (let i = 0; i <= capSteps; i++) {
      const a = (Math.PI * 0.5) * (i / capSteps);
      pts.push(new T.Vector2(Math.max(0.0005, Math.cos(a) * radius), half + Math.sin(a) * radius));
    }
    return new T.LatheGeometry(pts, 14);
  }

  function _makeRingLine(radius, y, colHex, opacity) {
    const pts = [];
    const N = 20;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      pts.push(new T.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    const line = new T.Line(geo, new T.LineBasicMaterial({ color: colHex, transparent: true, opacity }));
    line.renderOrder = 26;
    return line;
  }

  // ==================== 跨资产组合事实源（SSOT：碰撞体继承 + 依赖声明 + 交互透传） ====================
  function recordSubAssetUse(parentRoot, packId, propId, variant) {
    if (!parentRoot || !parentRoot.userData) return;
    const key = `${packId}/${propId}:${variant || 'default'}`;
    if (!Array.isArray(parentRoot.userData.usedAssets)) parentRoot.userData.usedAssets = [];
    if (!parentRoot.userData.usedAssets.includes(key)) parentRoot.userData.usedAssets.push(key);
  }

  function inheritSubAssetColliders(parentRoot, childRoot, opts = {}) {
    if (!parentRoot || !childRoot) return [];
    const srcCols = (childRoot.userData && Array.isArray(childRoot.userData.colliders)) ? childRoot.userData.colliders : [];
    const prefix = opts.prefix || childRoot.name || 'sub';
    parentRoot.userData = parentRoot.userData || {};
    if (!Array.isArray(parentRoot.userData.colliders)) parentRoot.userData.colliders = [];
    // 同一子资产已由该父根接管时避免重复克隆重叠线框
    if (childRoot.userData && childRoot.userData.__hkInheritedColliderParent === parentRoot) {
      return [];
    }
    const added = [];
    for (let i = 0; i < srcCols.length; i++) {
      const oc = srcCols[i];
      if (!oc) continue;
      if (opts.skipTrigger && oc.kind === 'trigger') continue;
      const cloned = Object.assign({}, oc, {
        id: `${prefix}_${oc.id || i}`,
        node: oc.node || oc.bindTo || childRoot,
      });
      if (opts.isDynamicBody) {
        cloned.isDynamicBody = true;
        if (opts.body) cloned._body = opts.body;
      }
      parentRoot.userData.colliders.push(cloned);
      added.push(cloned);
    }
    // 已被父根继承的子资产不再作为独立碰撞根重复绘制/静态缓存冻结
    childRoot.userData = childRoot.userData || {};
    childRoot.userData.__hkInheritedColliderParent = parentRoot;
    const globalRoots = (typeof window !== 'undefined' && Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS))
      ? window.__HIKARI_PROP_COLLIDER_ROOTS
      : null;
    if (globalRoots) {
      let idx = globalRoots.indexOf(childRoot);
      while (idx !== -1) {
        globalRoots.splice(idx, 1);
        idx = globalRoots.indexOf(childRoot);
      }
    }
    invalidateColliderCache(parentRoot);
    // 同步透传子资产可交互部件（如 toolBox 铰链翻盖），确保在任何载具/组合场景中保持原生开合能力
    if (opts.inheritInteractables !== false && childRoot.userData && Array.isArray(childRoot.userData.interactables)) {
      for (const it of childRoot.userData.interactables) {
        if (it && it.node) {
          it.node.userData = it.node.userData || {};
          it.node.userData.fpInteractable = it;
        }
      }
      if (opts.mergeInteractables) {
        if (!Array.isArray(parentRoot.userData.interactables)) parentRoot.userData.interactables = [];
        for (const it of childRoot.userData.interactables) {
          if (it && !parentRoot.userData.interactables.includes(it)) {
            parentRoot.userData.interactables.push(it);
          }
        }
      }
    }
    if (opts.packId && opts.propId) {
      recordSubAssetUse(parentRoot, opts.packId, opts.propId, opts.variant);
    }
    return added;
  }

  function buildColliderDebugGroup(root) {
    const dbg = new T.Group();
    dbg.name = '__hk_collider_debug';
    if (!root || !root.visible || !root.parent || _isHeldOrSkipped(root)) {
      dbg.userData.colliderSource = 'held_or_hidden';
      dbg.userData.colliderCount = 0;
      dbg.userData.shapeStats = { obb: 0, capsule: 0, cylinder: 0, sphere: 0, none: 0 };
      return dbg;
    }
    const { source, items } = computePropColliders(root);
    dbg.userData.colliderSource = source;
    dbg.userData.colliderCount = items.length;
    const shapeStats = { obb: 0, capsule: 0, cylinder: 0, sphere: 0, none: 0 };
    if (!items.length) {
      dbg.userData.shapeStats = shapeStats;
      return dbg;
    }
    _syncWorldMatrices(root);
    const alignNode = root.children.find((c) => c && c.name === '__hk_align') || root;

    for (const c of items) {
      if (!c) continue;
      const refNode = _colliderNode(c);
      if (refNode && _isNodeSkippedOrDetached(refNode, root)) continue;
      const shape = inferColliderShape(c);
      if (shape === 'none') { shapeStats.none++; continue; }
      const isDisabled = false;
      const colHex = isDisabled ? COLLIDER_COLORS.door_open : (COLLIDER_COLORS[c.kind] || COLLIDER_COLORS.solid);
      const refMat = refNode ? refNode.matrixWorld : alignNode.matrixWorld;
      const wc = _evalWorldCollider(c, refMat, root);
      if (!wc) continue;
      shapeStats[wc.shape] = (shapeStats[wc.shape] || 0) + 1;

      const fillMat = new T.MeshBasicMaterial({
        color: colHex, transparent: true, opacity: isDisabled ? 0.08 : 0.22,
        depthWrite: false, side: T.DoubleSide,
      });
      const edgeOp = isDisabled ? 0.35 : 0.92;
      const edgeMat = new T.LineBasicMaterial({ color: colHex, transparent: true, opacity: edgeOp });

      if (wc.shape === 'obb') {
        const geo = new T.BoxGeometry(wc.hx * 2, wc.hy * 2, wc.hz * 2);
        const m = new T.Mesh(geo, fillMat);
        m.position.copy(wc.center);
        m.quaternion.copy(wc.quat);
        m.renderOrder = 25;
        const edge = new T.LineSegments(new T.EdgesGeometry(geo), edgeMat);
        edge.renderOrder = 26;
        m.add(edge);
        dbg.add(m);
      } else if (wc.shape === 'capsule') {
        const dir = wc.p1.clone().sub(wc.p0);
        const len = Math.max(0.002, dir.length());
        const geo = _makeCapsuleLatheGeo(wc.radius, len);
        const m = new T.Mesh(geo, fillMat);
        m.position.copy(wc.p0).lerp(wc.p1, 0.5);
        m.quaternion.setFromUnitVectors(_upY, dir.normalize());
        m.renderOrder = 25;
        // 清晰端环 + 4 条母线，避免密网干扰视线
        m.add(_makeRingLine(wc.radius, len * 0.5, colHex, edgeOp));
        m.add(_makeRingLine(wc.radius, -len * 0.5, colHex, edgeOp));
        const ribPts = [];
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) * 0.5;
          const rx = Math.cos(a) * wc.radius, rz = Math.sin(a) * wc.radius;
          ribPts.push(new T.Vector3(rx, -len * 0.5, rz), new T.Vector3(rx, len * 0.5, rz));
        }
        const ribs = new T.LineSegments(new T.BufferGeometry().setFromPoints(ribPts), edgeMat);
        ribs.renderOrder = 26;
        m.add(ribs);
        dbg.add(m);
      } else if (wc.shape === 'cylinder') {
        const dir = wc.p1.clone().sub(wc.p0);
        const len = Math.max(0.004, dir.length());
        const geo = new T.CylinderGeometry(wc.radiusTop, wc.radiusBottom, len, 16);
        const m = new T.Mesh(geo, fillMat);
        m.position.copy(wc.p0).lerp(wc.p1, 0.5);
        m.quaternion.setFromUnitVectors(_upY, dir.normalize());
        m.renderOrder = 25;
        const edge = new T.LineSegments(new T.EdgesGeometry(geo, 24), edgeMat);
        edge.renderOrder = 26;
        m.add(edge);
        dbg.add(m);
      } else if (wc.shape === 'sphere') {
        const geo = new T.SphereGeometry(wc.radius, 14, 10);
        const m = new T.Mesh(geo, fillMat);
        m.position.copy(wc.center);
        m.renderOrder = 25;
        const rXY = _makeRingLine(wc.radius, 0, colHex, edgeOp); rXY.rotation.x = Math.PI * 0.5;
        const rXZ = _makeRingLine(wc.radius, 0, colHex, edgeOp);
        const rYZ = _makeRingLine(wc.radius, 0, colHex, edgeOp); rYZ.rotation.z = Math.PI * 0.5;
        m.add(rXY, rXZ, rYZ);
        dbg.add(m);
      }
    }
    dbg.userData.shapeStats = shapeStats;
    return dbg;
  }

  // 构建手持物品真实绑定碰撞体的放置预览组（100% 复用 _evalWorldCollider 与 [B] 键图元约定）
  function buildBodyColliderPreviewGroup(body, fillMat, edgeMat) {
    const grp = new T.Group();
    grp.name = '__hk_body_preview_shapes';
    if (!body) return grp;

    const pivot = body.pivot || body.mesh;
    const mesh = body.mesh || pivot;
    const rawRefs = Array.isArray(body._colliderRefs) && body._colliderRefs.length
      ? body._colliderRefs
      : (mesh && mesh.userData && Array.isArray(mesh.userData.colliders) ? mesh.userData.colliders : []);
    const validCols = rawRefs.filter((c) => c && c.kind !== 'trigger' && inferColliderShape(c) !== 'none');

    let localMinY = Infinity;
    let builtCount = 0;
    const _addRing = (rad, yOff) => {
      const pts = [];
      const seg = 24;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pts.push(new T.Vector3(Math.cos(a) * rad, yOff, Math.sin(a) * rad));
      }
      const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), edgeMat);
      line.renderOrder = 999;
      return line;
    };

    if (validCols.length > 0 && pivot) {
      pivot.updateMatrixWorld(true);
      const invPivot = new T.Matrix4().copy(pivot.matrixWorld).invert();
      const relMat = new T.Matrix4();
      for (let i = 0; i < validCols.length; i++) {
        const c = validCols[i];
        const refNode = _colliderNode(c) || mesh || pivot;
        refNode.updateMatrixWorld(true);
        relMat.multiplyMatrices(invPivot, refNode.matrixWorld);
        const wc = _evalWorldCollider(c, relMat, pivot);
        if (!wc) continue;
        if (wc.y0 < localMinY) localMinY = wc.y0;
        if (wc.shape === 'obb') {
          const geo = new T.BoxGeometry(wc.hx * 2, wc.hy * 2, wc.hz * 2);
          const m = new T.Mesh(geo, fillMat);
          m.position.copy(wc.center);
          m.quaternion.copy(wc.quat);
          m.renderOrder = 998;
          const edge = new T.LineSegments(new T.EdgesGeometry(geo), edgeMat);
          edge.renderOrder = 999;
          m.add(edge);
          grp.add(m);
          builtCount++;
        } else if (wc.shape === 'cylinder') {
          const dir = wc.p1.clone().sub(wc.p0);
          const len = Math.max(0.004, dir.length());
          const rTop = Math.max(0.004, wc.radiusTop || wc.radius || 0.03);
          const rBot = Math.max(0.004, wc.radiusBottom || wc.radius || 0.03);
          const geo = new T.CylinderGeometry(rTop, rBot, len, 20);
          const m = new T.Mesh(geo, fillMat);
          m.position.copy(wc.p0).lerp(wc.p1, 0.5);
          m.quaternion.setFromUnitVectors(_upY, dir.normalize());
          m.renderOrder = 998;
          m.add(_addRing(rTop, len * 0.5));
          m.add(_addRing(rBot, -len * 0.5));
          const ribPts = [];
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI * 0.5;
            ribPts.push(
              new T.Vector3(Math.cos(a) * rBot, -len * 0.5, Math.sin(a) * rBot),
              new T.Vector3(Math.cos(a) * rTop, len * 0.5, Math.sin(a) * rTop)
            );
          }
          const ribs = new T.LineSegments(new T.BufferGeometry().setFromPoints(ribPts), edgeMat);
          ribs.renderOrder = 999;
          m.add(ribs);
          grp.add(m);
          builtCount++;
        } else if (wc.shape === 'capsule') {
          const dir = wc.p1.clone().sub(wc.p0);
          const len = Math.max(0.002, dir.length());
          const rad = Math.max(0.004, wc.radius || 0.03);
          const geo = _makeCapsuleLatheGeo(rad, len);
          const m = new T.Mesh(geo, fillMat);
          m.position.copy(wc.p0).lerp(wc.p1, 0.5);
          m.quaternion.setFromUnitVectors(_upY, dir.normalize());
          m.renderOrder = 998;
          m.add(_addRing(rad, len * 0.5));
          m.add(_addRing(rad, -len * 0.5));
          const ribPts = [];
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI * 0.5;
            const rx = Math.cos(a) * rad, rz = Math.sin(a) * rad;
            ribPts.push(new T.Vector3(rx, -len * 0.5, rz), new T.Vector3(rx, len * 0.5, rz));
          }
          const ribs = new T.LineSegments(new T.BufferGeometry().setFromPoints(ribPts), edgeMat);
          ribs.renderOrder = 999;
          m.add(ribs);
          grp.add(m);
          builtCount++;
        } else if (wc.shape === 'sphere') {
          const rad = Math.max(0.004, wc.radius || 0.03);
          const geo = new T.SphereGeometry(rad, 16, 12);
          const m = new T.Mesh(geo, fillMat);
          m.position.copy(wc.center);
          m.renderOrder = 998;
          const rXY = _addRing(rad, 0); rXY.rotation.x = Math.PI * 0.5;
          const rXZ = _addRing(rad, 0);
          const rYZ = _addRing(rad, 0); rYZ.rotation.z = Math.PI * 0.5;
          m.add(rXY, rXZ, rYZ);
          grp.add(m);
          builtCount++;
        }
      }
    }

    // Fallback: build directly from body.meta.shape (cylinder / sphere / box) — NEVER fake a box for a cylinder!
    if (builtCount === 0) {
      const m = body.meta || {};
      const shape = m.shape || 'box';
      const halfH = Math.max(0.01, m.halfH || m.hy || 0.06);
      const rad = Math.max(0.012, m.radius || m.halfX || m.hx || 0.04);
      localMinY = -halfH;
      if (shape === 'cylinder' || shape === 'cyl') {
        const geo = new T.CylinderGeometry(rad, rad, halfH * 2, 20);
        const meshCyl = new T.Mesh(geo, fillMat);
        meshCyl.renderOrder = 998;
        meshCyl.add(_addRing(rad, halfH));
        meshCyl.add(_addRing(rad, -halfH));
        const ribPts = [];
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI * 0.5;
          const rx = Math.cos(a) * rad, rz = Math.sin(a) * rad;
          ribPts.push(new T.Vector3(rx, -halfH, rz), new T.Vector3(rx, halfH, rz));
        }
        const ribs = new T.LineSegments(new T.BufferGeometry().setFromPoints(ribPts), edgeMat);
        ribs.renderOrder = 999;
        meshCyl.add(ribs);
        grp.add(meshCyl);
        builtCount = 1;
      } else if (shape === 'sphere') {
        localMinY = -rad;
        const geo = new T.SphereGeometry(rad, 16, 12);
        const meshSph = new T.Mesh(geo, fillMat);
        meshSph.renderOrder = 998;
        const rXY = _addRing(rad, 0); rXY.rotation.x = Math.PI * 0.5;
        const rXZ = _addRing(rad, 0);
        const rYZ = _addRing(rad, 0); rYZ.rotation.z = Math.PI * 0.5;
        meshSph.add(rXY, rXZ, rYZ);
        grp.add(meshSph);
        builtCount = 1;
      } else {
        const hx = Math.max(0.015, m.hx || m.halfX || m.radius || 0.04);
        const hz = Math.max(0.015, m.hz || m.halfZ || m.radius || 0.04);
        const geo = new T.BoxGeometry(hx * 2, halfH * 2, hz * 2);
        const meshBox = new T.Mesh(geo, fillMat);
        meshBox.renderOrder = 998;
        const edge = new T.LineSegments(new T.EdgesGeometry(geo), edgeMat);
        edge.renderOrder = 999;
        meshBox.add(edge);
        grp.add(meshBox);
        builtCount = 1;
      }
    }

    grp.userData.localMinY = isFinite(localMinY) ? localMinY : -((body.meta && body.meta.halfH) || 0.06);
    grp.userData.primitiveCount = builtCount;
    return grp;
  }

  function triggerWorldPropEntry(entry) {
    if (!entry || !entry.root) return null;
    const msgs = [];
    let audioHint = 'metal';
    if (entry.electronic && typeof entry.electronic.trigger === 'function') {
      const r = entry.electronic.trigger();
      if (r && r.statusText) msgs.push(r.statusText);
      if (r && r.audioHint) audioHint = r.audioHint;
    }
    if (entry.mechList && entry.mechList.length) {
      const ctrl = entry.mechList[entry.mechIndex % entry.mechList.length];
      entry.mechIndex = (entry.mechIndex + 1) % entry.mechList.length;
      const cur = Number.isFinite(ctrl.__hkCur) ? ctrl.__hkCur : (Number.isFinite(ctrl.value) ? ctrl.value : 0);
      const next = cur > 0.5 ? 0 : 1;
      ctrl.__hkCur = cur;
      ctrl.__hkTgt = next;
      msgs.push(`${ctrl.label || '机关'}：${next > 0.5 ? '已打开/取下' : '已合上/复原'}`);
    }
    return { text: msgs.join(' · ') || `互动了「${entry.label}」`, audioHint };
  }

  // ==================== 电子/电气交互辅助（提升至核心层，各资产包完全自包含） ====================
  function createSparkFx(parent, x, y, z) {
    const g = new T.Group();
    g.name = 'fx_sparks';
    g.position.set(x, y, z);
    g.visible = false;
    parent.add(g);
    const mat = new T.MeshBasicMaterial({ color: 0xffe478, transparent: true, opacity: 1 });
    const shards = [];
    for (let i = 0; i < 8; i++) {
      const m = new T.Mesh(new T.BoxGeometry(0.006, 0.006, 0.022), mat);
      g.add(m);
      shards.push({ m, vx: 0, vy: 0, vz: 0 });
    }
    let life = 0, maxLife = 0.36;
    return {
      group: g,
      burst(power = 1.0, colHex = 0xffe478) {
        mat.color.setHex(colHex);
        life = maxLife;
        g.visible = true;
        shards.forEach((s, i) => {
          const a = (i / shards.length) * Math.PI * 2 + Math.random() * 0.5;
          const spd = (0.35 + Math.random() * 0.65) * power;
          s.vx = Math.cos(a) * spd;
          s.vy = (0.25 + Math.random() * 0.85) * power;
          s.vz = (Math.sin(a) * 0.6 + 0.35) * spd;
          s.m.position.set(0, 0, 0);
          s.m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        });
      },
      update(dt) {
        if (life <= 0) return;
        life -= dt;
        if (life <= 0) { g.visible = false; return; }
        const k = life / maxLife;
        mat.opacity = Math.min(1, k * 1.4);
        for (const s of shards) {
          s.vy -= 2.4 * dt;
          s.m.position.x += s.vx * dt;
          s.m.position.y += s.vy * dt;
          s.m.position.z += s.vz * dt;
          s.m.scale.setScalar(0.4 + k * 0.8);
        }
      }
    };
  }

  // ==================== 统一规范定向聚光灯构造器（05_SPECIAL_LIGHTING_SPEC.md SSOT） ====================
  // 强制 decay=2.0、penumbra>=0.85、castShadow=true、256x256 阴影、注册 HKLightBudgetGovernor 并内置 T0-T3 昼/昏/夜曲线。
  function attachSpecSpotLight(parent, opts = {}) {
    const color = opts.color != null ? opts.color : 0xffe2a8;
    const distance = Math.min(Math.max(0.5, Number(opts.distance) || 4.8), 11.5);
    const angle = Math.min(Math.max(0.15, Number(opts.angle) || Math.PI * 0.34), Math.PI * 0.46);
    const penumbra = Math.min(1.0, Math.max(0.85, opts.penumbra != null ? Number(opts.penumbra) : 0.88));
    const maxIntensity = Math.min(Math.max(0, opts.maxIntensity != null ? Number(opts.maxIntensity) : 3.2), 22.0);
    const pos = Array.isArray(opts.pos) ? opts.pos : [0, 1, 0];
    const targetPos = Array.isArray(opts.targetPos) ? opts.targetPos : [0, 0, 0];

    const spot = new T.SpotLight(color, 0, distance, angle, penumbra, 2.0);
    spot.position.set(pos[0], pos[1], pos[2]);
    spot.castShadow = true;
    spot.shadow.mapSize.set(256, 256);
    spot.shadow.camera.near = opts.shadowNear != null ? Number(opts.shadowNear) : 0.10;
    spot.shadow.camera.far = distance + 0.5;
    spot.shadow.bias = opts.shadowBias != null ? Number(opts.shadowBias) : -0.003;
    spot.shadow.normalBias = opts.shadowNormalBias != null ? Number(opts.shadowNormalBias) : 0.016;
    spot.shadow.radius = opts.shadowRadius != null ? Number(opts.shadowRadius) : 3;
    if (opts.name) spot.name = opts.name;

    const tgt = new T.Object3D();
    tgt.position.set(targetPos[0], targetPos[1], targetPos[2]);
    if (parent && typeof parent.add === 'function') {
      parent.add(tgt);
      spot.target = tgt;
      parent.add(spot);
    } else {
      spot.target = tgt;
    }
    if (typeof window !== 'undefined' && window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.registerLight === 'function') {
      try { window.HKLightBudgetGovernor.registerLight(spot); } catch (_e) {}
    }
    const ctrl = {
      light: spot,
      target: tgt,
      maxIntensity,
      setPower(p) {
        const k = Math.max(0, Math.min(1, Number(p) || 0));
        spot.intensity = maxIntensity * k;
        return k;
      },
      computeEnvPower(tier = 0, mode = 'auto', t = 0) {
        if (mode === 'off') return 0;
        if (mode === 'on') return 1.0;
        if (tier >= 3) return 0;
        const nm = (typeof window !== 'undefined' && window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
          ? (Number(window.HKWeatherUniforms.uNightMix.value) || 0)
          : 0;
        if (nm <= 0.20) return 0;
        const ramp = Math.min(1.0, (nm - 0.20) / 0.55);
        if (tier === 2) {
          const dip = (Math.sin((t || 0) * 0.85) > 0.94) ? 0.38 : 1.0;
          return ramp * 0.72 * dip;
        }
        return ramp;
      },
    };
    return ctrl;
  }

  // ==================== 统一受管局部光源工厂（Gate L1 唯一合法入口） ====================
  // 统一强制 Spec 05 衰减下限（decay >= 1.5）并自动注册 HKLightBudgetGovernor，严禁资产与分区私建裸光源。
  function createManagedPointLight(color = 0xffffff, intensity = 0, distance = 5.0, decay = 2.0) {
    const safeDecay = Math.max(1.5, Number.isFinite(Number(decay)) ? Number(decay) : 2.0);
    const light = new T.PointLight(color, intensity, distance, safeDecay);
    light.userData = light.userData || {};
    light.userData.__hkManagedLight = true;
    if (typeof window !== 'undefined' && window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.registerLight === 'function') {
      try { window.HKLightBudgetGovernor.registerLight(light); } catch (_e) {}
    }
    return light;
  }

  function createManagedSpotLight(color = 0xffffff, intensity = 0, distance = 5.0, angle = Math.PI * 0.34, penumbra = 0.88, decay = 2.0) {
    const safeDecay = Math.max(1.5, Number.isFinite(Number(decay)) ? Number(decay) : 2.0);
    const light = new T.SpotLight(color, intensity, distance, angle, penumbra, safeDecay);
    light.userData = light.userData || {};
    light.userData.__hkManagedLight = true;
    if (typeof window !== 'undefined' && window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.registerLight === 'function') {
      try { window.HKLightBudgetGovernor.registerLight(light); } catch (_e) {}
    }
    return light;
  }

  // ==================== Class T 统一分层局部实光工厂（杜绝“只自发光不照亮周围”） ====================
  // 不同类型夜晚发光体拥有各自鲜明的色温、物理衰减半径与呼吸/闪烁波形，全部纳入 HKLightBudgetGovernor 管理。
  // Single source of truth: prefer core/engine/lighting_profiles.js (window.HKLightingProfiles).
  // Fallback mirrors the SSOT numerically 100% for standalone/offline prop bundles.
  const _HKLightingProfilesSSOT = (typeof window !== 'undefined' && window.HKLightingProfiles) ? window.HKLightingProfiles : null;
  const _LPFallback = {
    bio_firefly:    { color: 0xe6ff7a, distance: 3.20, decay: 1.75, maxIntensity: 1.15, priority: 2, mode: 'lead_firefly', freq: 1.75, minMul: 0.45, drift: 0.28, floorClearance: 0.58, rainDim: 0.28, penumbra: 0.90, spotPenumbra: 0.90 },
    bio_mushroom:   { color: 0x3ef5dc, distance: 4.80, decay: 1.65, maxIntensity: 2.60, priority: 2, mode: 'breathe', freq: 1.05, minMul: 0.80, drift: 0.0, floorClearance: 0.32, rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88 },
    cave_ambient_bio: { color: 0x3ef5dc, distance: 8.50, decay: 1.55, maxIntensity: 5.20, priority: 3, mode: 'breathe', freq: 0.72, minMul: 0.88, drift: 0.0, floorClearance: 0.35, rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88 },
    bio_fish:       { color: 0x52fff0, distance: 3.40, decay: 1.60, maxIntensity: 2.20, priority: 1, mode: 'breathe', freq: 1.85, minMul: 0.72, drift: 0.0, floorClearance: 0.0, rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88 },
    fixture_warm:   { color: 0xffbe6b, distance: 5.20, decay: 1.65, maxIntensity: 2.20, priority: 2, mode: 'steady', freq: 0.0, minMul: 1.00, drift: 0.0, floorClearance: 0.0, rainDim: 1.0, penumbra: 0.90, spotPenumbra: 0.90 },
    fixture_point:  { color: 0xffd7a8, distance: 5.50, decay: 1.65, maxIntensity: 2.30, priority: 2, mode: 'steady', freq: 0.0, minMul: 1.00, drift: 0.0, floorClearance: 0.0, rainDim: 1.0, penumbra: 0.90, spotPenumbra: 0.90 },
    fixture_spot:   { color: 0xffd28a, distance: 9.00, decay: 1.60, maxIntensity: 3.20, priority: 2, mode: 'steady', freq: 0.0, minMul: 1.00, drift: 0.0, floorClearance: 0.0, rainDim: 1.0, spotAngle: Math.PI * 0.42, penumbra: 0.90, spotPenumbra: 0.90 },
    ambient_warm:   { color: 0xffcf88, distance: 5.00, decay: 2.0, maxIntensity: 1.55, priority: 2, mode: 'steady', freq: 0.0, minMul: 1.00, drift: 0.0, floorClearance: 0.0, rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88 },
    spark_arc:      { color: 0x8ce2ff, distance: 2.20, decay: 2.0, maxIntensity: 2.10, priority: 2, mode: 'spark', freq: 46.0, minMul: 0.25, drift: 0.0, floorClearance: 0.0, rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88 },
  };
  _LPFallback.firefly_swarm = _LPFallback.bio_firefly;
  _LPFallback.warm_window = _LPFallback.fixture_warm;
  _LPFallback.electric_spark = _LPFallback.spark_arc;
  const LIGHT_PROFILES = _HKLightingProfilesSSOT || Object.freeze(_LPFallback);

  function attachTypedLocalLight(parent, profileType, opts = {}) {
    if (typeof window !== 'undefined' && window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
      return window.HKLightingFX.registerEmitter(parent, profileType, opts);
    }
    const prof = LIGHT_PROFILES[profileType] || LIGHT_PROFILES.bio_mushroom;
    const color = opts.color != null ? opts.color : prof.color;
    const distance = Math.min(Math.max(0.8, Number(opts.distance) || prof.distance), 6.5);
    const scaleI = opts.intensityScale != null ? Number(opts.intensityScale) : 1.0;
    const maxIntensity = Math.max(0, (opts.maxIntensity != null ? Number(opts.maxIntensity) : prof.maxIntensity) * scaleI);
    const pos = Array.isArray(opts.pos) ? opts.pos : [0, 0.22, 0];
    const seed = Number(opts.seed) || 1;
    const phase = (seed * 1.6180339) % (Math.PI * 2);
    const safeDecay = Math.max(1.5, Number.isFinite(Number(prof.decay)) ? Number(prof.decay) : 2.0);

    const light = new T.PointLight(color, 0, distance, safeDecay);
    light.position.set(pos[0], pos[1], pos[2]);
    light.castShadow = false;
    light.name = opts.name || `typedLight_${profileType}`;
    light.userData = light.userData || {};
    light.userData.lightProfile = profileType;
    light.userData.lightPriority = opts.priority != null ? Number(opts.priority) : prof.priority;
    if (parent && typeof parent.add === 'function') parent.add(light);
    if (typeof window !== 'undefined' && window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.registerLight === 'function') {
      try { window.HKLightBudgetGovernor.registerLight(light); } catch (_e) {}
    }

    const baseX = pos[0], baseY = pos[1], baseZ = pos[2];
    const updateFn = (tSec) => {
      const t = Number(tSec) || 0;
      const wx = (typeof window !== 'undefined') ? window.HKWeatherUniforms : null;
      const nMix = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : 0;
      const wMode = (typeof window !== 'undefined' && window.WorldState && window.WorldState._weatherMode) || 'clear';
      const rainK = (wMode === 'storm') ? Math.min(prof.rainDim, 0.15) : (wMode === 'rain' ? prof.rainDim : 1.0);
      const nightRamp = nMix > 0.22 ? Math.min(1.0, (nMix - 0.22) / 0.52) : 0.0;
      let wave = 1.0;
      if (prof.mode === 'breathe') {
        wave = prof.minMul + (1.0 - prof.minMul) * (0.5 + 0.5 * Math.sin(t * prof.freq + phase));
      } else if (prof.mode === 'twinkle') {
        const s = 0.5 + 0.5 * Math.sin(t * prof.freq + phase);
        wave = prof.minMul + (1.0 - prof.minMul) * (s * s);
        if (prof.drift) {
          light.position.set(
            baseX + prof.drift * Math.sin(t * 0.48 + phase),
            baseY + prof.drift * 0.65 * Math.cos(t * 0.66 + phase * 1.3),
            baseZ + prof.drift * Math.sin(t * 0.41 + phase * 2.1)
          );
        }
      } else if (prof.mode === 'spark') {
        wave = Math.sin(t * prof.freq + phase) > 0.2 ? 1.0 : prof.minMul;
      }
      light.intensity = maxIntensity * nightRamp * wave * rainK;
    };

    if (typeof animators !== 'undefined' && Array.isArray(animators)) {
      animators.push(updateFn);
    } else if (typeof window !== 'undefined' && Array.isArray(window.animators)) {
      window.animators.push(updateFn);
    }
    return { light, profile: profileType, maxIntensity, update: updateFn };
  }

  function attachElectronicFX(root, spec) {
    const apiCtrl = {
      id: spec.id || 'electronic',
      label: spec.label || '电子交互',
      clickCount: 0,
      state: spec.initialState || 'idle',
      statusText: spec.initialStatus || '待机（点击触发交互）',
      audioHint: spec.initialAudio || 'none',
      quickButtons: Array.isArray(spec.quickButtons) ? spec.quickButtons : [],
      trigger(hitCtx) {
        const ctx = (typeof hitCtx === 'string') ? { tag: hitCtx } : (hitCtx || {});
        const prevStatus = this.statusText;
        this.clickCount++;
        if (typeof spec.onTrigger === 'function') spec.onTrigger(this, ctx);
        if (typeof spec.onInteract === 'function') {
          try { spec.onInteract(ctx, this); } catch (_e) {}
          if (this.statusText === prevStatus || (this.statusText && this.statusText.includes('待机'))) {
            this.state = 'active';
            const tag = ctx.tag || '';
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
        this.statusText = spec.initialStatus || '待机（点击触发交互）';
        this.audioHint = spec.initialAudio || 'none';
        if (typeof spec.onReset === 'function') spec.onReset(this);
      },
      update(dt) {
        if (typeof spec.onUpdate === 'function') spec.onUpdate(dt, this);
      }
    };
    root.userData.electronicInteract = apiCtrl;
    root.userData.electronic = apiCtrl;
    const prevUpdate = root.userData.update;
    root.userData.update = (dt) => {
      if (prevUpdate) prevUpdate(dt);
      apiCtrl.update(dt);
    };
    return apiCtrl;
  }

  function _resolveItemFnName(it) {
    if (it && typeof it.fnName === 'string' && it.fnName) return it.fnName;
    const raw = it && typeof it.fn === 'string' ? it.fn : '';
    const m = raw.match(/HKProps\.(\w+)/);
    return m ? m[1] : undefined;
  }

  function resolveMountType(packId, propId, opts) {
    const rec = BUILDERS.get(`${packId}/${propId}`);
    const meta = rec && rec.meta;
    const variant = opts && opts.variant != null ? String(opts.variant) : '';
    let mt = null;
    if (meta && variant && meta.variantMountTypes && meta.variantMountTypes[variant]) {
      mt = meta.variantMountTypes[variant];
    }
    if (!mt && meta && meta.mountType) mt = meta.mountType;
    return normalizeMountType(mt || 'ground');
  }

  function registerPack(packMeta, buildersObj) {
    if (!packMeta || !packMeta.id) return;
    const packId = packMeta.id;
    const normalizedItems = (packMeta.items || []).map((it) => {
      const out = {
        ...it,
        fnName: _resolveItemFnName(it),
        packId,
        propSource: `${packId}/${it.id}`,
        mountType: normalizeMountType(it.mountType || 'ground'),
      };
      if (it.variantMountTypes && typeof it.variantMountTypes === 'object') {
        const vmt = {};
        for (const k of Object.keys(it.variantMountTypes)) {
          vmt[k] = normalizeMountType(it.variantMountTypes[k]);
        }
        out.variantMountTypes = vmt;
      }
      return out;
    });
    const rec = {
      id: packId,
      label: packMeta.label || packId,
      description: packMeta.description || '',
      defaultEnabled: packMeta.defaultEnabled !== false,
      items: normalizedItems,
    };
    if (!PACKS.has(packId)) PACK_ORDER.push(packId);
    PACKS.set(packId, rec);

    for (const item of normalizedItems) {
      const fnName = item.fnName;
      const fn = buildersObj && buildersObj[fnName];
      if (typeof fn === 'function') {
        const wrapped = (parent, opts = {}) => {
          const prevSeed = _activeBuildSeed;
          _activeBuildSeed = Number.isFinite(Number(opts && opts.seed)) ? Math.floor(Number(opts.seed)) : 101;
          try {
            return fn(parent, opts);
          } finally {
            _activeBuildSeed = prevSeed;
          }
        };
        const _builderKey = `${packId}/${item.id}`;
        let _directImpl = wrapped;
        const _makeDelegator = (implFn) => function canonicalPropBuilder(parent, opts = {}) {
          if (_activeBuildKeys.get(_builderKey)) {
            return implFn(parent, opts);
          }
          return api.buildById(packId, item.id, parent, opts);
        };
        let _directDelegator = _makeDelegator(wrapped);
        BUILDERS.set(_builderKey, { packId, meta: item, fn: (parent, opts) => _directImpl(parent, opts) });
        Object.defineProperty(api, fnName, {
          configurable: true,
          enumerable: true,
          get() { return _directDelegator; },
          set(fn) {
            if (typeof fn === 'function') {
              _directImpl = fn;
              _directDelegator = _makeDelegator(fn);
            }
          },
        });
      }
    }
  }

  function listPacks() {
    return PACK_ORDER.map((id) => PACKS.get(id)).filter(Boolean);
  }

  function getCatalog() {
    const out = [];
    for (const p of listPacks()) {
      for (const it of p.items) out.push(it);
    }
    return out;
  }

  const _activeBuildKeys = new Map();

  function reconcilePropContract(res, packId, propId, parent, opts = {}) {
    if (!res) return res;
    const propSource = `${packId}/${propId}`;
    const seed = Number.isFinite(Number(opts.seed)) ? Math.floor(Number(opts.seed)) : 101;
    const weathering = Number.isFinite(Number(opts.weathering)) ? Number(opts.weathering) : 0.35;
    let out = res;
    if (res.isObject3D) {
      out = { root: res, parts: {}, propSource, seed, weathering };
    } else if (typeof res === 'object') {
      if (!out.parts) out.parts = {};
      if (!out.propSource) out.propSource = propSource;
      if (out.seed === undefined) out.seed = seed;
      if (out.weathering === undefined) out.weathering = weathering;
    }
    const root = out && out.root;
    if (!root || !root.isObject3D) return out;
    const ud = root.userData || (root.userData = {});
    if (ud.__hkDeferredMount) {
      const m = ud.__hkDeferredMount;
      delete ud.__hkDeferredMount;
      root.position.set(m.x || 0, m.y || 0, m.z || 0);
      if (m.rx || m.ry || m.rz) root.rotation.set(m.rx || 0, m.ry || 0, m.rz || 0);
      if (m.scale != null && m.scale !== 1) root.scale.setScalar(m.scale);
      if (m.parent && !m.parent.children.includes(root)) m.parent.add(root);
    }
    if (parent && parent.isObject3D && !parent.children.includes(root) && !root.parent) {
      parent.add(root);
    }
    if (!ud.propSource) tagPropSource(root, propSource);
    ud.noMerge = true;
    if (ud.propSeed === undefined) ud.propSeed = out.seed;
    if (ud.propWeathering === undefined) ud.propWeathering = out.weathering;
    if (!Array.isArray(ud.colliders)) ud.colliders = [];
    // Bidirectional electronic <-> electronicInteract normalization
    if (ud.electronicInteract && !ud.electronic) ud.electronic = ud.electronicInteract;
    else if (ud.electronic && !ud.electronicInteract) ud.electronicInteract = ud.electronic;
    // Canonical mountType propagation (builder may override; otherwise resolve from pack item metadata + variant)
    if (!ud.mountType || !CANONICAL_MOUNT_TYPES.includes(ud.mountType)) {
      ud.mountType = resolveMountType(packId, propId, opts);
    }
    // Unified capability contract: canonical active protocol names stamped on every built prop
    if (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.protocols &&
        typeof window.HKRuntime.protocols.inspectAssetProtocols === 'function') {
      try {
        const inspected = window.HKRuntime.protocols.inspectAssetProtocols(root);
        ud.capabilities = Array.isArray(inspected && inspected.active) ? inspected.active.slice() : [];
      } catch (_capErr) {}
    }
    // Re-sync HKRuntime.lifecycle registration AFTER all runtimePost physics/interactables/update are attached
    if (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.lifecycle) {
      window.HKRuntime.lifecycle.registerProp(root, {
        propSource: ud.propSource,
        skipWorldInteract: !!opts.skipWorldInteract,
      });
    }
    ud.__hkContractVersion = 'v4.0';
    return out;
  }

  function baseBuildById(packId, propId, parent, opts = {}) {
    const rec = BUILDERS.get(`${packId}/${propId}`);
    if (!rec) throw new Error(`[HKProps] 未找到公共资产: ${packId}/${propId}`);
    const prevSeed = _activeBuildSeed;
    _activeBuildSeed = Number.isFinite(Number(opts.seed)) ? Math.floor(Number(opts.seed)) : 101;
    try {
      return rec.fn(parent, opts);
    } finally {
      _activeBuildSeed = prevSeed;
    }
  }

  function _makeCanonicalBuildById(innerFn) {
    const wrapped = function canonicalBuildById(packId, propId, parent, opts = {}) {
      const key = `${packId}/${propId}`;
      const prevDepth = _activeBuildKeys.get(key) || 0;
      _activeBuildKeys.set(key, prevDepth + 1);
      try {
        const res = innerFn.call(api, packId, propId, parent, opts);
        if (prevDepth === 0) {
          return reconcilePropContract(res, packId, propId, parent, opts);
        }
        return res;
      } finally {
        if (prevDepth === 0) _activeBuildKeys.delete(key);
        else _activeBuildKeys.set(key, prevDepth);
      }
    };
    wrapped.__hkInner = innerFn;
    return wrapped;
  }

  let _currentBuildById = _makeCanonicalBuildById(baseBuildById);

  // ==================== 统一昭和手绘印刷贴图池（缓存复用） ====================
  const PRINT_CACHE = new Map();
  function makePrintTex(cacheKey, w, h, drawFn) {
    const key = `${cacheKey}|${w}x${h}`;
    if (PRINT_CACHE.has(key)) return PRINT_CACHE.get(key);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    drawFn(g, w, h);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    _markSharedCanvasTex(tex, `P|${key}`);
    PRINT_CACHE.set(key, tex);
    return tex;
  }

  function makePrintMat(cacheKey, w, h, drawFn, opts = {}) {
    const noSnow = !!opts.noSnow;
    const side = opts.side != null ? opts.side : T.FrontSide;
    const matKey = `PRINT|${cacheKey}|${w}x${h}|${noSnow ? 1 : 0}|${side}|${opts.transparent ? 1 : 0}`;
    if (TEX_CACHE.has(matKey)) return TEX_CACHE.get(matKey).mat;
    const tex = makePrintTex(cacheKey, w, h, drawFn);
    const matOpts = { map: tex, gradientMap: toonRamp, side };
    if (opts.transparent) {
      matOpts.transparent = true;
      if (opts.alphaTest != null) matOpts.alphaTest = opts.alphaTest;
      if (opts.opacity != null) matOpts.opacity = opts.opacity;
    }
    const mat = makeToonMat({
      map: tex,
      color: 0xffffff,
      gradientMap: toonRamp,
      side,
      transparent: !!opts.transparent,
      alphaTest: opts.alphaTest,
      opacity: opts.opacity,
      noSnow,
    });
    if (noSnow) mat.userData.noSnow = true;
    mat.userData.__hkSharedMat = true;
    TEX_CACHE.set(matKey, { mat, tex });
    return mat;
  }

  // ==================== 全局精确世界顶点包围盒与四类挂载对齐工具 ====================
  function exactWorldBounds(obj) {
    obj.updateMatrixWorld(true);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      const e = o.matrixWorld.elements;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
        const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
        if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
      }
    });
    return { minX, maxX, minY, maxY, minZ, maxZ };
  }

  function exactWorldMinY(obj) {
    return exactWorldBounds(obj).minY;
  }

  function snapToGround(obj, targetMinY = 0) {
    obj.updateMatrixWorld(true);
    const my = exactWorldMinY(obj);
    if (Number.isFinite(my)) {
      obj.position.y += (targetMinY - my);
      obj.updateMatrixWorld(true);
    }
  }

  function snapToWall(obj, targetMinZ = 0) {
    const b = exactWorldBounds(obj);
    if (Number.isFinite(b.minZ)) {
      obj.position.z += (targetMinZ - b.minZ);
      obj.updateMatrixWorld(true);
    }
  }

  function snapToCeiling(obj, targetMaxY = 0) {
    const b = exactWorldBounds(obj);
    if (Number.isFinite(b.maxY)) {
      obj.position.y += (targetMaxY - b.maxY);
      obj.updateMatrixWorld(true);
    }
  }

  function _unwrapPropRoot(objOrHandle) {
    if (!objOrHandle) return null;
    return (objOrHandle.root && objOrHandle.root.isObject3D) ? objOrHandle.root : objOrHandle;
  }

  /**
   * 通用摆位期支撑面落位解算（按真实世界顶点 Box3 精确贴合支撑顶面，0 悬空 0 穿模）：
   * - surfaceOrY 可传精确世界 Y 数值，或直接传支撑物 Object3D / prop handle（自动取 exactWorldBounds.maxY）。
   * - 自动刷新浮力基准高度（buoy.baseY = null），确保与 HKRuntime.buoyancy 完全兼容。
   */
  function seatOnSurface(objOrHandle, surfaceOrY, opts = {}) {
    const obj = _unwrapPropRoot(objOrHandle);
    if (!obj) return null;
    let supportTopY = null;
    if (typeof surfaceOrY === 'number' && Number.isFinite(surfaceOrY)) {
      supportTopY = surfaceOrY;
    } else {
      const supObj = _unwrapPropRoot(surfaceOrY);
      if (supObj) {
        supObj.updateMatrixWorld(true);
        const sb = exactWorldBounds(supObj);
        if (Number.isFinite(sb.maxY)) supportTopY = sb.maxY;
      }
    }
    if (!Number.isFinite(supportTopY)) return null;
    const sinkBias = Number.isFinite(opts.sinkBias) ? Number(opts.sinkBias) : 0;
    obj.updateMatrixWorld(true);
    const b = exactWorldBounds(obj);
    if (Number.isFinite(b.minY)) {
      const deltaY = (supportTopY - sinkBias) - b.minY;
      if (Math.abs(deltaY) > 1e-6) {
        obj.position.y += deltaY;
        obj.updateMatrixWorld(true);
      }
    }
    const finalB = exactWorldBounds(obj);
    obj.userData = obj.userData || {};
    obj.userData.hkSeatedSupportY = supportTopY;
    if (obj.userData.hkBuoyancy) {
      obj.userData.hkBuoyancy.baseY = null;
      obj.userData.hkBuoyancy.baseWorldY = null;
    }
    invalidateColliderCache(obj);
    return { root: obj, bounds: finalB, supportTopY };
  }

  /**
   * 通用逐层堆叠解算（将 items[0] 落位到 baseSurfaceOrY，后续每件精确落位到前一件真实 Box3 顶面）：
   * - opts.sinkBias 仅作用于第 2 件及以上的柔软接触微压（刚体默认 0.000m，麻袋可用 0.006~0.008m）。
   */
  function stackProps(items, baseSurfaceOrY, opts = {}) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const results = [];
    const stackSink = Number.isFinite(opts.sinkBias) ? Number(opts.sinkBias) : 0;
    const baseSink = Number.isFinite(opts.baseSinkBias) ? Number(opts.baseSinkBias) : 0;
    let curSupport = baseSurfaceOrY;
    for (let i = 0; i < items.length; i++) {
      const res = seatOnSurface(items[i], curSupport, { sinkBias: i === 0 ? baseSink : stackSink });
      if (res) {
        results.push(res);
        curSupport = res.root;
      }
    }
    return results;
  }

  // ==================== 资产级原生浮力系统 (HKP.setBuoyancy + HKRuntime.buoyancy) ====================
  const _buoyantItems = [];
  const _waterVolumes = new Map();
  const _tmpBuoyWorld = new T.Vector3();
  const _tmpBuoyTargetWorld = new T.Vector3();
  const _tmpBuoyLocal = new T.Vector3();
  const _tmpBuoyBox = new T.Box3();
  let _lastBuoyElapsed = -1;

  function _markBuoyantNoBatchRecursive(obj) {
    if (!obj || typeof obj !== 'object') return;
    obj.userData = obj.userData || {};
    obj.userData.noBatch = true;
    obj.userData.dynamic = true;
    if (typeof obj.traverse === 'function') {
      obj.traverse(function (ch) {
        if (!ch) return;
        ch.userData = ch.userData || {};
        ch.userData.noBatch = true;
        ch.userData.dynamic = true;
      });
    }
  }

  function _installBuoyancyRuntime() {
    const rt = (window.HKRuntime = window.HKRuntime || {});
    if (rt.buoyancy && rt.waterField) return rt.buoyancy;

    // 全局水体场注册中心（单源 WorldState.waterY 驱动，各分区/室内积水只需注册空间水体域）
    const waterField = rt.waterField || {
      registerZone(id, queryFn) {
        if (!id || typeof queryFn !== 'function') return;
        _waterVolumes.set(id, queryFn);
      },
      unregisterZone(id) {
        _waterVolumes.delete(id);
      },
      sampleAt(wx, wz) {
        let best = null;
        _waterVolumes.forEach((fn) => {
          let r = null;
          try { r = fn(wx, wz); } catch (_e) { r = null; }
          if (r && typeof r.waterY === 'number' && Number.isFinite(r.waterY)) {
            if (!best || r.waterY > best.waterY) best = r;
          }
        });
        return best;
      },
      getZoneIds() {
        return Array.from(_waterVolumes.keys());
      },
    };
    rt.waterField = waterField;

    const sys = {
      register(root, spec) {
        if (!root || !spec || spec.enabled === false) return null;
        _markBuoyantNoBatchRecursive(root);
        const existing = _buoyantItems.find((e) => e.root === root);
        if (existing) {
          existing.spec = spec;
          return existing;
        }
        const entry = {
          root,
          spec,
          initialized: false,
          restX: 0,
          restY: 0,
          restZ: 0,
          restWorldX: 0,
          restWorldY: 0,
          restWorldZ: 0,
          restRx: 0,
          restRz: 0,
          measuredHeight: 0,
          curSub: 0,
        };
        _buoyantItems.push(entry);
        return entry;
      },
      registerWaterVolume(id, queryFn) {
        waterField.registerZone(id, queryFn);
      },
      getWaterSurfaceAt(wx, wz) {
        return waterField.sampleAt(wx, wz);
      },
      getItems() {
        return _buoyantItems.slice();
      },
      tick(elapsed) {
        const t = Number.isFinite(elapsed) ? elapsed : 0;
        const dt = (_lastBuoyElapsed >= 0 && t >= _lastBuoyElapsed) ? Math.min(0.1, t - _lastBuoyElapsed) : 0.016;
        _lastBuoyElapsed = t;
        const dampK = 1.0 - Math.exp(-dt * 6.5);

        for (let i = 0; i < _buoyantItems.length; i++) {
          const it = _buoyantItems[i];
          const root = it.root;
          const sp = it.spec;
          if (!root || !root.parent || !sp || sp.enabled === false) continue;

          if (!it.initialized) {
            it.restX = root.position.x;
            it.restY = root.position.y;
            it.restZ = root.position.z;
            it.restRx = root.rotation.x;
            it.restRz = root.rotation.z;
            if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);
            if (typeof root.getWorldPosition === 'function') {
              root.getWorldPosition(_tmpBuoyWorld);
              it.restWorldX = _tmpBuoyWorld.x;
              it.restWorldY = _tmpBuoyWorld.y;
              it.restWorldZ = _tmpBuoyWorld.z;
            } else {
              it.restWorldX = it.restX;
              it.restWorldY = it.restY;
              it.restWorldZ = it.restZ;
            }
            let h = Number.isFinite(sp.height) ? sp.height : 0.45;
            if (!Number.isFinite(sp.height) && typeof _tmpBuoyBox.setFromObject === 'function') {
              try {
                _tmpBuoyBox.setFromObject(root);
                if (!_tmpBuoyBox.isEmpty()) {
                  h = Math.max(0.05, _tmpBuoyBox.max.y - _tmpBuoyBox.min.y);
                }
              } catch (_e) {}
            }
            it.measuredHeight = h;
            it.initialized = true;
          }

          const surf = waterField.sampleAt(it.restWorldX, it.restWorldZ);
          const draft = Number.isFinite(sp.draft) ? sp.draft : 0.14;
          const floatWorldY = surf ? (surf.waterY - draft) : -9999;

          if (surf && floatWorldY > it.restWorldY + 0.004) {
            const targetSub = Math.max(0, Math.min(1, (floatWorldY - it.restWorldY) / 0.16));
            it.curSub += (targetSub - it.curSub) * dampK;
            const sub = it.curSub;

            const ph = sp.phase || 0;
            const freq = sp.freq || 1.4;
            const bobAmp = sp.bobAmp != null ? sp.bobAmp : 0.024;
            const tiltAmp = sp.tiltAmp != null ? sp.tiltAmp : 0.22; // 废土泡水倾覆感（约 10°–16°）
            const driftAmp = sp.driftAmp != null ? sp.driftAmp : 0.09;

            const bob = Math.sin(t * freq + ph) * bobAmp * sub;
            let desiredWorldY = floatWorldY + bob;
            const maxRise = Number.isFinite(sp.maxRise) ? sp.maxRise : 2.35;
            if (desiredWorldY > it.restWorldY + maxRise) desiredWorldY = it.restWorldY + maxRise;

            const propH = it.measuredHeight || 0.45;
            if (typeof surf.ceilingY === 'number' && Number.isFinite(surf.ceilingY)) {
              const maxAllowedY = surf.ceilingY - propH;
              if (desiredWorldY > maxAllowedY) desiredWorldY = Math.max(it.restWorldY, maxAllowedY);
            }

            // 废土泡水轻微横向漂移（严格钳位在水体室内边界内，杜绝穿墙）
            let desiredWorldX = it.restWorldX + Math.sin(t * (freq * 0.38) + ph * 1.7) * driftAmp * sub;
            let desiredWorldZ = it.restWorldZ + Math.cos(t * (freq * 0.31) + ph * 0.9) * driftAmp * sub;
            if (surf.bounds) {
              const pad = Number.isFinite(sp.radius) ? sp.radius : 0.34;
              if (Number.isFinite(surf.bounds.minX)) desiredWorldX = Math.max(surf.bounds.minX + pad, desiredWorldX);
              if (Number.isFinite(surf.bounds.maxX)) desiredWorldX = Math.min(surf.bounds.maxX - pad, desiredWorldX);
              if (Number.isFinite(surf.bounds.minZ)) desiredWorldZ = Math.max(surf.bounds.minZ + pad, desiredWorldZ);
              if (Number.isFinite(surf.bounds.maxZ)) desiredWorldZ = Math.min(surf.bounds.maxZ - pad, desiredWorldZ);
            }

            // 严格世界坐标 -> 父节点局部坐标换算（彻底修复非零父节点飞天错位）
            _tmpBuoyTargetWorld.set(desiredWorldX, desiredWorldY, desiredWorldZ);
            if (root.parent && typeof root.parent.worldToLocal === 'function') {
              _tmpBuoyLocal.copy(_tmpBuoyTargetWorld);
              root.parent.worldToLocal(_tmpBuoyLocal);
            } else {
              _tmpBuoyLocal.set(
                it.restX + (desiredWorldX - it.restWorldX),
                it.restY + (desiredWorldY - it.restWorldY),
                it.restZ + (desiredWorldZ - it.restWorldZ)
              );
            }

            root.position.x += (_tmpBuoyLocal.x - root.position.x) * dampK;
            root.position.y += (_tmpBuoyLocal.y - root.position.y) * dampK;
            root.position.z += (_tmpBuoyLocal.z - root.position.z) * dampK;

            // 废土泡水倾覆倾角：基础侧倾偏置 + 随波摇曳
            const listX = Math.sin(ph * 2.3) * tiltAmp * 0.55 * sub;
            const listZ = Math.cos(ph * 1.9) * tiltAmp * 0.55 * sub;
            const targetRx = it.restRx + listX + Math.sin(t * (freq * 0.72) + ph * 1.3) * (tiltAmp * 0.48) * sub;
            const targetRz = it.restRz + listZ + Math.cos(t * (freq * 0.60) + ph * 0.8) * (tiltAmp * 0.48) * sub;
            root.rotation.x += (targetRx - root.rotation.x) * dampK;
            root.rotation.z += (targetRz - root.rotation.z) * dampK;
          } else {
            // 退水平滑回落并在 < 0.8mm 时精准锁定原位
            it.curSub *= (1.0 - dampK);
            if (it.curSub < 0.005) it.curSub = 0;
            root.position.x = Math.abs(root.position.x - it.restX) < 0.0008 ? it.restX : (root.position.x + (it.restX - root.position.x) * dampK);
            root.position.y = Math.abs(root.position.y - it.restY) < 0.0008 ? it.restY : (root.position.y + (it.restY - root.position.y) * dampK);
            root.position.z = Math.abs(root.position.z - it.restZ) < 0.0008 ? it.restZ : (root.position.z + (it.restZ - root.position.z) * dampK);
            root.rotation.x = Math.abs(root.rotation.x - it.restRx) < 0.001 ? it.restRx : (root.rotation.x + (it.restRx - root.rotation.x) * dampK);
            root.rotation.z = Math.abs(root.rotation.z - it.restRz) < 0.001 ? it.restRz : (root.rotation.z + (it.restRz - root.rotation.z) * dampK);
          }
        }
      },
      get count() { return _buoyantItems.length; },
    };
    rt.buoyancy = sys;
    return sys;
  }
  _installBuoyancyRuntime();

  function setBuoyancy(root, opts = {}) {
    if (!root) return null;
    const seed = Number.isFinite(opts.seed) ? opts.seed : ((root.userData && root.userData.seed) || 101);
    const enabled = opts.enabled !== false;
    const spec = {
      enabled,
      buoyancyClass: opts.buoyancyClass || (enabled ? 'hollow_float' : 'heavy_sink'),
      draft: Number.isFinite(opts.draft) ? opts.draft : 0.14,
      bobAmp: Number.isFinite(opts.bobAmp) ? opts.bobAmp : 0.024,
      tiltAmp: Number.isFinite(opts.tiltAmp) ? opts.tiltAmp : 0.22,
      driftAmp: Number.isFinite(opts.driftAmp) ? opts.driftAmp : 0.09,
      freq: Number.isFinite(opts.freq) ? opts.freq : 1.40,
      maxRise: Number.isFinite(opts.maxRise) ? opts.maxRise : 2.35,
      height: Number.isFinite(opts.height) ? opts.height : undefined,
      radius: Number.isFinite(opts.radius) ? opts.radius : 0.32,
      phase: Number.isFinite(opts.phase) ? opts.phase : ((Math.abs(seed) * 1.37) % (Math.PI * 2)),
    };
    root.userData = root.userData || {};
    root.userData.hkBuoyancy = spec;
    if (enabled) {
      _markBuoyantNoBatchRecursive(root);
      _installBuoyancyRuntime().register(root, spec);
    }
    return spec;
  }

  const api = {
    version: '3.2',
    makeRng,
    getWearTier,
    quantizeWeathering,
    makeWeatheredMat,
    makeToonMat,
    cloneToonMaterial,
    makePrintTex,
    makePrintMat,
    exactWorldBounds,
    exactWorldMinY,
    snapToGround,
    snapToWall,
    snapToCeiling,
    createSparkFx,
    attachSpecSpotLight,
    createManagedPointLight,
    createManagedSpotLight,
    LIGHT_PROFILES,
    attachTypedLocalLight,
    seatOnSurface,
    stackProps,
    setBuoyancy,
    attachElectronicFX,
    triggerWorldPropEntry,
    inferColliderShape,
    colliderFromNode,
    colliderCapsule,
    colliderCylinder,
    colliderSphere,
    colliderFromCurve,
    colliderHollowBox,
    colliderHollowCylinder,
    colliderQuadObb,
    bindColliders,
    computePropColliders,
    getWorldColliders,
    getWorldColliderBoxes,
    invalidateColliderCache,
    getWorldTriggers,
    queryClimbableTopY,
    resolveCircleAgainstColliders,
    buildColliderDebugGroup,
    buildBodyColliderPreviewGroup,
    recordSubAssetUse,
    inheritSubAssetColliders,
    createPropRoot,
    finalizeProp,
    tagPropSource,
    registerPack,
    listPacks,
    getCatalog,
    reconcilePropContract,
    get CATALOG() { return getCatalog(); },
  };

  // SSOT 直接交互距离（拾取 / 连线听筒最大线长 / 直击开关共用，严禁各文件硬编码分叉！）
  api.INTERACT_REACH = 1.65;

  // SSOT 严格首命中（hits[0]）射线交互解析器：物理玻璃/闭合柜门/实心箱壁天然遮挡后方目标，彻底杜绝隔玻璃/背对门盲触发！
  api.resolveFirstHitInteraction = function resolveFirstHitInteraction(root, hits, maxReach) {
    if (!root || !Array.isArray(hits) || hits.length === 0) return null;
    const reach = (typeof maxReach === 'number' && maxReach > 0) ? maxReach : api.INTERACT_REACH;
    let firstHit = null;
    for (let i = 0; i < hits.length; i++) {
      let vis = true;
      for (let vp = hits[i].object; vp; vp = vp.parent) {
        if (!vp.visible) { vis = false; break; }
      }
      if (vis) { firstHit = hits[i]; break; }
    }
    if (!firstHit) return null;
    const hitObj = firstHit.object;
    const hitDist = firstHit.distance;
    const ud = root.userData || {};
    const tSim = null; // static-overview kernel: legacy dynamic tabletop hooks retired
    const el = ud.electronic || ud.electronicInteract || null;
    const interList = Array.isArray(ud.interactables) ? ud.interactables : [];

    // 1) Walk up ONLY from hits[0] (closest visible mesh) — glass/walls/closed doors strictly block anything behind them!
    let p = hitObj;
    while (p && p !== root.parent) {
      if (p.userData && p.userData.fpInteractable) {
        return { kind: 'hinge', interactable: p.userData.fpInteractable, label: p.userData.fpInteractable.label || '开关', distance: hitDist };
      }
      if (tSim && p.userData && p.userData.physBody && Array.isArray(tSim.bodies) && tSim.bodies.includes(p.userData.physBody)) {
        const body = p.userData.physBody;
        if (body.inContainer && typeof body.inContainer.isLidOpen === 'function' && !body.inContainer.isLidOpen()) return null;
        if (body.shelvedIn && typeof body.shelvedIn.requireDoorOpen === 'function' && !body.shelvedIn.requireDoorOpen()) return null;
        if (body.canPickup && hitDist > reach) return null;
        return { kind: 'pickup', body, label: body.label || body.variant || '物品', distance: hitDist };
      }
      if (p.userData && p.userData.interactTag && el && typeof el.trigger === 'function') {
        const tag = p.userData.interactTag;
        const qb = (el.quickButtons || []).find((b) => b.tag === tag);
        return { kind: 'electronicTag', tag, button: qb || null, label: qb ? qb.label : tag, distance: hitDist };
      }
      for (let ii = 0; ii < interList.length; ii++) {
        const cand = interList[ii];
        if (cand.modeAOnly) continue;
        if (typeof cand.requireParentOpen === 'function' && !cand.requireParentOpen()) continue;
        const cNode = cand.node || cand.pivot || cand.mesh || cand.target;
        if (cNode && p === cNode) {
          return { kind: 'interactable', interactable: cand, label: cand.label || cand.id, distance: hitDist };
        }
      }
      p = p.parent;
    }

    // 2) Fallback electronic trigger ONLY for pure single-body non-glass appliances (ZERO fallback on tagged/container/glass props!)
    if (el && typeof el.trigger === 'function' && !el.requireDirectTag && interList.length === 0 && !tSim) {
      let hasAnyTag = false;
      root.traverse((o) => { if (o.userData && o.userData.interactTag) hasAnyTag = true; });
      const mat = hitObj.material;
      const isGlass = mat && (mat.transparent === true && (mat.opacity == null || mat.opacity < 0.85));
      if (!hasAnyTag && !isGlass) {
        const firstBtn = (el.quickButtons && el.quickButtons[0]) || null;
        return { kind: 'electronicFallback', tag: firstBtn ? firstBtn.tag : null, button: firstBtn, label: firstBtn ? firstBtn.label : (el.title || '触发交互'), distance: hitDist };
      }
    }
    return null;
  };

  // SSOT 手持物品放置/装卸单一真源路由（HUD 提示与 [E] 执行共用，杜绝两套分叉）：
  // 1) 打开的便携嵌套子容器（如地面或车斗内的 toolBox）直接命中时优先回仓；
  // 2) 仅便携式工具箱（isPortableSlot）直接命中时允许槽位归位；普通抽屉/桌面/层板严禁预设槽位劫持！
  // 3) 载具装卸区/车身（直接按准星命中点挂载）；
  // 4) 准星精确射线命中任意水平承托面（桌面 / 抽屉底板 / 柜内层板 / 台面）→ surfacePlace 原位精确放置（不瞬移）；
  // 5) 其余情况安全轻放地面或从竖直墙面退步轻放。
  // Unified SurfaceRegion discovery & occupant collection for the static surface occupancy helper
  api.getBodyFootprintDims = function getBodyFootprintDims(body) {
    const m = (body && body.meta) || {};
    const hx = Math.max(0.015, m.hx || m.halfX || m.radius || 0.04);
    const hz = Math.max(0.015, m.hz || m.halfZ || m.radius || 0.04);
    const halfH = Math.max(0.01, m.halfH || m.hy || 0.06);
    return { w: hx * 2, d: hz * 2, h: halfH * 2, hx, hz, halfH };
  };

  api.getSurfaceRegions = function getSurfaceRegions(root) {
    if (!root || !root.userData) return [];
    const out = [];
    const seen = new Set();
    const tSim = null; // static-overview kernel: legacy dynamic tabletop hooks retired
    const itemsGroup = null;

    // 1) Collect authored surfaceRegions from root AND static mounted sub-furniture (e.g. cafeTable inside cafeDessertSet:comboScene)
    const walkStatic = (node) => {
      if (!node || node === itemsGroup) return;
      if (node !== root && node.userData && node.userData.physBody) return;
      const authored = node.userData && Array.isArray(node.userData.surfaceRegions) ? node.userData.surfaceRegions : null;
      if (authored) {
        for (let i = 0; i < authored.length; i++) {
          const r = authored[i];
          if (!r || seen.has(r)) continue;
          seen.add(r);
          if (!r.parentNode && node !== root) {
            out.push(Object.assign({}, r, { parentNode: node, _authored: true }));
          } else {
            out.push(r);
          }
        }
      }
      const ch = node.children || [];
      for (let i = 0; i < ch.length; i++) walkStatic(ch[i]);
    };
    walkStatic(root);

    // 2) Auto-derive enclosed regions from fixedSlots grouped by (parentNode, surfaceTopY) if not already authored
    const slots = Array.isArray(root.userData.fixedSlots) ? root.userData.fixedSlots : [];
    const groups = new Map();
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      if (!sl || sl.isPortableSlot) continue;
      const pNode = sl.parentNode || root;
      const yKey = Math.round((sl.surfaceTopY != null ? sl.surfaceTopY : (sl.localPos ? sl.localPos.y : 0)) * 50);
      const already = out.some((r) => (r.parentNode || root) === pNode && Math.abs((r.surfaceY || 0) - (sl.surfaceTopY || 0)) < 0.04);
      if (already) continue;
      const gKey = (pNode.uuid || 'root') + '_' + yKey;
      let g = groups.get(gKey);
      if (!g) {
        const isDr = /drawer|tray/i.test(sl.category || '') || /抽屉|托盘/.test(sl.label || '');
        g = {
          id: 'auto_reg_' + sl.id,
          label: sl.label ? sl.label.replace(/[左中右前后端]+[位槽\d]*$/, '') : (isDr ? '抽屉内' : '储物层板'),
          parentNode: pNode,
          surfaceY: (sl.surfaceTopY != null ? sl.surfaceTopY : (sl.localPos ? sl.localPos.y : 0)),
          minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity,
          clearH: sl.clearH != null ? sl.clearH : 0.35,
          wallPad: 0.006,
          itemGap: 0.006,
          isEnclosed: isDr,
          _autoDerived: true,
          obstacles: [],
          requireOpenFn: sl.requireOpenFn || (() => true),
        };
        groups.set(gKey, g);
      }
      const lx = sl.localPos ? sl.localPos.x : 0;
      const lz = sl.localPos ? sl.localPos.z : 0;
      const hx = sl.halfX || 0.14;
      const hz = sl.halfZ || 0.14;
      g.minX = Math.min(g.minX, lx - hx);
      g.maxX = Math.max(g.maxX, lx + hx);
      g.minZ = Math.min(g.minZ, lz - hz);
      g.maxZ = Math.max(g.maxZ, lz + hz);
      if (sl.clearH != null) g.clearH = Math.min(g.clearH, sl.clearH);
    }
    groups.forEach((g) => {
      if (isFinite(g.minX) && g.maxX > g.minX + 0.02) out.push(g);
    });
    return out;
  };

  // Helper: compute tight Box3 of a hit mesh in a given parentNode's local coordinates
  api.getObjectBoundsInNode = function getObjectBoundsInNode(obj, refNode) {
    if (!obj || !refNode || !obj.geometry) return null;
    const geom = obj.geometry;
    if (!geom.boundingBox) geom.computeBoundingBox();
    const bb = geom.boundingBox;
    if (!bb || bb.isEmpty()) return null;
    obj.updateMatrixWorld(true);
    refNode.updateMatrixWorld(true);
    const invRef = new T.Matrix4().copy(refNode.matrixWorld).invert();
    const rel = new T.Matrix4().multiplyMatrices(invRef, obj.matrixWorld);
    const outBox = new T.Box3();
    const corners = [
      new T.Vector3(bb.min.x, bb.min.y, bb.min.z),
      new T.Vector3(bb.min.x, bb.min.y, bb.max.z),
      new T.Vector3(bb.min.x, bb.max.y, bb.min.z),
      new T.Vector3(bb.min.x, bb.max.y, bb.max.z),
      new T.Vector3(bb.max.x, bb.min.y, bb.min.z),
      new T.Vector3(bb.max.x, bb.min.y, bb.max.z),
      new T.Vector3(bb.max.x, bb.max.y, bb.min.z),
      new T.Vector3(bb.max.x, bb.max.y, bb.max.z),
    ];
    for (let i = 0; i < 8; i++) {
      corners[i].applyMatrix4(rel);
      outBox.expandByPoint(corners[i]);
    }
    return outBox;
  };

  // Derive a strict SurfaceRegion directly from the hit horizontal slab mesh (prevents 0-mm overhang on shelves/tables without authored regions)
  api.deriveHitSurfaceRegion = function deriveHitSurfaceRegion(root, sHit, supportNode, isDrawerSurface, label) {
    if (!root || !sHit || !sHit.object) return null;
    const regNode = supportNode || root;
    const slab = api.getObjectBoundsInNode(sHit.object, regNode);
    if (!slab || slab.isEmpty()) return null;
    const w = slab.max.x - slab.min.x;
    const d = slab.max.z - slab.min.z;
    if (w < 0.035 || d < 0.035) return null;
    return {
      id: 'hit_slab_' + (sHit.object.uuid || 'mesh'),
      label: label || (isDrawerSurface ? '抽屉内' : (sHit.point.y > 0.65 ? '桌面/台面' : '层板/台面')),
      parentNode: regNode,
      surfaceY: slab.max.y,
      minX: slab.min.x,
      maxX: slab.max.x,
      minZ: slab.min.z,
      maxZ: slab.max.z,
      clearH: 1.5,
      wallPad: 0.006,
      itemGap: 0.008,
      isEnclosed: !!isDrawerSurface,
      _derivedFromHit: true,
      obstacles: [],
      requireOpenFn: () => true,
    };
  };

  // Extract static-collider obstacles & overhead headroom standing on a SurfaceRegion (books, side walls, dividers, vises, upper shelves)
  api.extractStaticSurfaceObstacles = function extractStaticSurfaceObstacles(root, region, hitObj, itemH) {
    if (!root || !region) return { obstacles: (region && region.obstacles) || [], clearH: (region && region.clearH) != null ? region.clearH : 1.5 };
    const baseObs = Array.isArray(region.obstacles) ? region.obstacles : [];
    const regNode = region.parentNode || root;
    const rawCols = (root.userData && Array.isArray(root.userData.colliders)) ? root.userData.colliders : [];
    const checkH = Math.max(0.08, itemH || 0.16);
    const cacheKey = `${region.id || 'reg'}|${regNode.uuid || 'r'}|${Math.round(region.surfaceY * 500)}|${Math.round(checkH * 100)}|${rawCols.length}`;
    if (root.userData && root.userData.__staticObsCache && root.userData.__staticObsCache.has(cacheKey)) {
      return root.userData.__staticObsCache.get(cacheKey);
    }

    root.updateMatrixWorld(true);
    regNode.updateMatrixWorld(true);
    const invNode = new T.Matrix4().copy(regNode.matrixWorld).invert();
    const invQuat = new T.Quaternion().setFromRotationMatrix(invNode);
    const alignNode = root.children.find((c) => c && c.name === '__hk_align') || root;

    const obstacles = baseObs.slice();
    let clearH = region.clearH != null ? region.clearH : 1.5;
    const sY = region.surfaceY;
    const minX = region.minX, maxX = region.maxX, minZ = region.minZ, maxZ = region.maxZ;
    const tmpP0 = new T.Vector3();
    const tmpP1 = new T.Vector3();
    const tmpC = new T.Vector3();
    const tmpQ = new T.Quaternion();
    const tmpFwd = new T.Vector3();

    for (let i = 0; i < rawCols.length; i++) {
      const c = rawCols[i];
      if (!c || c.disabled || c.isDynamicBody || c._body) continue;
      if (c.kind === 'trigger') continue;
      const refNode = _colliderNode(c);
      if (refNode && (refNode === hitObj || _isNodeSkippedOrDetached(refNode, root))) continue;
      const shape = inferColliderShape(c);
      if (shape === 'none') continue;
      const refMat = refNode ? refNode.matrixWorld : alignNode.matrixWorld;
      const wc = _evalWorldCollider(c, refMat, root);
      if (!wc) continue;

      // Transform collider bounds into regNode local coordinates
      let lx0, lx1, ly0, ly1, lz0, lz1, cx, cz, hx, hz, yaw = 0;
      if (wc.shape === 'obb') {
        tmpC.copy(wc.center).applyMatrix4(invNode);
        tmpQ.copy(invQuat).multiply(wc.quat);
        tmpFwd.set(1, 0, 0).applyQuaternion(tmpQ);
        yaw = Math.atan2(-tmpFwd.z, tmpFwd.x);
        const ax = new T.Vector3(1, 0, 0).applyQuaternion(tmpQ);
        const ay = new T.Vector3(0, 1, 0).applyQuaternion(tmpQ);
        const az = new T.Vector3(0, 0, 1).applyQuaternion(tmpQ);
        const ex = Math.abs(ax.x) * wc.hx + Math.abs(ay.x) * wc.hy + Math.abs(az.x) * wc.hz;
        const ey = Math.abs(ax.y) * wc.hx + Math.abs(ay.y) * wc.hy + Math.abs(az.y) * wc.hz;
        const ez = Math.abs(ax.z) * wc.hx + Math.abs(ay.z) * wc.hy + Math.abs(az.z) * wc.hz;
        cx = tmpC.x; cz = tmpC.z;
        lx0 = cx - ex; lx1 = cx + ex;
        ly0 = tmpC.y - ey; ly1 = tmpC.y + ey;
        lz0 = cz - ez; lz1 = cz + ez;
        // Use tighter rotated OBB half-extents when axis-aligned in Y, else local AABB extents
        if (Math.abs(ay.y) > 0.92) {
          hx = wc.hx; hz = wc.hz;
        } else {
          hx = ex; hz = ez; yaw = 0;
        }
      } else if (wc.shape === 'cylinder' || wc.shape === 'capsule') {
        tmpP0.copy(wc.p0).applyMatrix4(invNode);
        tmpP1.copy(wc.p1).applyMatrix4(invNode);
        const rad = wc.radius || Math.max(wc.radiusTop || 0, wc.radiusBottom || 0) || 0.03;
        const cap = wc.shape === 'capsule' ? rad : 0;
        lx0 = Math.min(tmpP0.x, tmpP1.x) - rad; lx1 = Math.max(tmpP0.x, tmpP1.x) + rad;
        ly0 = Math.min(tmpP0.y, tmpP1.y) - cap; ly1 = Math.max(tmpP0.y, tmpP1.y) + cap;
        lz0 = Math.min(tmpP0.z, tmpP1.z) - rad; lz1 = Math.max(tmpP0.z, tmpP1.z) + rad;
        cx = (lx0 + lx1) * 0.5; cz = (lz0 + lz1) * 0.5;
        hx = (lx1 - lx0) * 0.5; hz = (lz1 - lz0) * 0.5;
      } else if (wc.shape === 'sphere') {
        tmpC.copy(wc.center).applyMatrix4(invNode);
        const rad = wc.radius || 0.03;
        cx = tmpC.x; cz = tmpC.z; hx = rad; hz = rad;
        lx0 = cx - rad; lx1 = cx + rad;
        ly0 = tmpC.y - rad; ly1 = tmpC.y + rad;
        lz0 = cz - rad; lz1 = cz + rad;
      } else {
        continue;
      }

      // Skip colliders completely below or flush with the supporting surface
      if (ly1 <= sY + 0.010) continue;
      // Check XZ overlap with the surface region
      if (lx1 <= minX + 0.002 || lx0 >= maxX - 0.002 || lz1 <= minZ + 0.002 || lz0 >= maxZ - 0.002) continue;

      // Overhead shelf / top panel above the surface -> update clearH instead of blocking XZ
      if (ly0 >= sY + 0.045) {
        const covX = Math.min(lx1, maxX) - Math.max(lx0, minX);
        const covZ = Math.min(lz1, maxZ) - Math.max(lz0, minZ);
        if (covX > (maxX - minX) * 0.45 && covZ > (maxZ - minZ) * 0.45) {
          clearH = Math.min(clearH, ly0 - sY);
        }
        continue;
      }

      // Standing obstacle on this surface (books, dividers, vises, side/back walls intruding into slab)
      if (ly0 < sY + checkH && ly1 > sY + 0.012) {
        // Ignore full-slab enclosing walls that are outside the usable interior? No, if it intrudes into [minX,maxX]x[minZ,maxZ], block it!
        // Skip only if it covers >95% of the entire region (e.g. a coarse fallback outer hull collider)
        const ovX = Math.max(0, Math.min(lx1, maxX) - Math.max(lx0, minX));
        const ovZ = Math.max(0, Math.min(lz1, maxZ) - Math.max(lz0, minZ));
        if (ovX > (maxX - minX) * 0.94 && ovZ > (maxZ - minZ) * 0.94) continue;
        obstacles.push({ x: cx, z: cz, hx: Math.max(0.005, hx), hz: Math.max(0.005, hz), yaw });
      }
    }

    const res = { obstacles, clearH };
    if (root.userData) {
      if (!root.userData.__staticObsCache) root.userData.__staticObsCache = new Map();
      root.userData.__staticObsCache.set(cacheKey, res);
    }
    return res;
  };

  api.findSurfaceRegion = function findSurfaceRegion(root, worldPoint, preferredNode) {
    const T = window.THREE;
    if (!root || !worldPoint || !T) return null;
    const regions = api.getSurfaceRegions(root);
    if (regions.length === 0) return null;
    let best = null;
    let bestScore = Infinity;
    const invM = new T.Matrix4();
    const lp = new T.Vector3();
    for (let i = 0; i < regions.length; i++) {
      const r = regions[i];
      const pNode = r.parentNode || root;
      pNode.updateMatrixWorld(true);
      invM.copy(pNode.matrixWorld).invert();
      lp.copy(worldPoint).applyMatrix4(invM);
      const dy = Math.abs(lp.y - r.surfaceY);
      if (dy > 0.065) continue;
      const dxOut = Math.max(0, r.minX - lp.x, lp.x - r.maxX);
      const dzOut = Math.max(0, r.minZ - lp.z, lp.z - r.maxZ);
      if (dxOut > 0.05 || dzOut > 0.05) continue;
      const nodeBonus = (preferredNode && pNode === preferredNode) ? 0 : 0.04;
      const score = dy * 2.0 + Math.hypot(dxOut, dzOut) + nodeBonus;
      if (score < bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return best;
  };

  api.collectRegionOccupants = function collectRegionOccupants(tSim, region, excludeBody, root) {
    const T = window.THREE;
    if (!tSim || !Array.isArray(tSim.bodies) || !region || !T) return [];
    const regNode = region.parentNode || root || tSim.root;
    if (!regNode) return [];
    regNode.updateMatrixWorld(true);
    const invNode = new T.Matrix4().copy(regNode.matrixWorld).invert();
    const rootRef = root || tSim.root;
    if (rootRef) rootRef.updateMatrixWorld(true);
    const out = [];
    const wp = new T.Vector3();
    for (let i = 0; i < tSim.bodies.length; i++) {
      const o = tSim.bodies[i];
      if (!o || o === excludeBody || o.shattered) continue;
      const dims = api.getBodyFootprintDims(o);
      if (o.shelvedIn && o.shelvedIn.parentNode === regNode && o.shelvedIn.localPos) {
        const ly = o.shelvedIn.localPos.y - dims.halfH;
        if (Math.abs(ly - region.surfaceY) > 0.08) continue;
        out.push({
          x: o.shelvedIn.localPos.x,
          z: o.shelvedIn.localPos.z,
          hx: dims.hx,
          hz: dims.hz,
          yaw: (o.shelvedIn.homeYaw != null ? o.shelvedIn.homeYaw : (o.yaw || 0)),
        });
      } else if (rootRef && o.pos) {
        wp.copy(o.pos).applyMatrix4(rootRef.matrixWorld).applyMatrix4(invNode);
        const ly = wp.y - dims.halfH;
        if (Math.abs(ly - region.surfaceY) > 0.08) continue;
        if (wp.x < region.minX - 0.15 || wp.x > region.maxX + 0.15 || wp.z < region.minZ - 0.15 || wp.z > region.maxZ + 0.15) continue;
        out.push({
          x: wp.x,
          z: wp.z,
          hx: dims.hx,
          hz: dims.hz,
          yaw: o.yaw || 0,
        });
      }
    }
    return out;
  };

  api.resolveHeldPlacement = function resolveHeldPlacement(opts) {
    const { raycaster, playerPos, root, body, vSim, findBestFixedSlot, maxDist = 2.2 } = opts || {};
    const T = window.THREE;
    if (!raycaster || !body) return { kind: 'drop', allowed: true, label: '' };

    const isObjVisible = (obj) => {
      for (let p = obj; p; p = p.parent) { if (!p.visible) return false; }
      return true;
    };
    const isDescendantOf = (obj, ancestor) => {
      if (!obj || !ancestor) return false;
      for (let p = obj; p; p = p.parent) { if (p === ancestor) return true; }
      return false;
    };
    const hitVisible = (targetObj, skipItemsGroup = false) => {
      if (!targetObj) return null;
      const tSim = null;
      const itemsGroup = null;
      const hits = raycaster.intersectObject(targetObj, true);
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (h.distance > maxDist) break;
        if (!h.object || h.object.isSprite || h.object.isLine || h.object.isPoints || !isObjVisible(h.object)) continue;
        if (body.pivot && isDescendantOf(h.object, body.pivot)) continue;
        if (itemsGroup && isDescendantOf(h.object, itemsGroup)) continue;
        return h;
      }
      return null;
    };

    // Priority 1: Open portable / nested sub-container (e.g. toolBox on ground OR inside flatCart / wheelbarrow)
    const initSh = body.initShelvedIn;
    if (initSh && initSh.parentBoxBody && initSh.parentBoxBody.pivot) {
      const pBox = initSh.parentBoxBody;
      const openOk = !pBox.shattered && (!initSh.requireDoorOpen || initSh.requireDoorOpen());
      if (openOk) {
        const pHit = hitVisible(pBox.pivot, false);
        if (pHit) {
          return {
            kind: 'shelfHome',
            allowed: true,
            label: initSh.containerLabel || pBox.label || '工具箱',
            hitPoint: pHit.point,
            targetBox: pBox,
          };
        }
      }
    }

    // Priority 2: Portable molded toolbox slots ONLY (NEVER hijack drawers, desktops, shelves, or cabinets!)
    if (typeof findBestFixedSlot === 'function' && root && Array.isArray(root.userData && root.userData.fixedSlots)) {
      const hasPortable = root.userData.fixedSlots.some((s) => s && s.isPortableSlot);
      if (hasPortable && hitVisible(root, true)) {
        const slotInfo = findBestFixedSlot(root, body);
        if (slotInfo && slotInfo.slot && slotInfo.slot.isPortableSlot) {
          return {
            kind: 'fixedSlot',
            allowed: !!slotInfo.allowed,
            label: slotInfo.slot.label,
            slotInfo,
          };
        }
      }
    }

    // Priority 3: Vehicle cargo zone / vehicle hull ONLY (mounts at exact crosshair hitPoint)
    if (vSim && vSim.cargoZone && !vSim.tipped && Math.abs(vSim.tilt) <= 0.35) {
      const zHit = typeof vSim.raycastCargoZone === 'function' ? vSim.raycastCargoZone(raycaster, maxDist) : null;
      const hullHit = (!zHit && vSim.rollNode) ? hitVisible(vSim.rollNode, true) : null;
      const bestHitPt = zHit ? zHit.point : (hullHit ? hullHit.point : null);
      if (bestHitPt) {
        const allowed = typeof vSim.canAcceptBody === 'function' ? !!vSim.canAcceptBody(body) : true;
        return {
          kind: 'vehicleMount',
          allowed,
          label: vSim.label || '载具',
          hitPoint: bestHitPt,
        };
      }
    }

    // Priority 4: Unified SurfaceOccupancySolver placement on horizontal surfaces (drawers, shelves, counters, tabletops)
    if (root) {
      const sHit = hitVisible(root, true);
      if (sHit) {
        const n = sHit.face
          ? sHit.face.normal.clone().transformDirection(sHit.object.matrixWorld).normalize()
          : new T.Vector3(0, 1, 0);
        if (n.y > 0.55) {
          let supportNode = root;
          let requireDoorOpen = () => true;
          let isDrawerSurface = false;
          const slots = Array.isArray(root.userData && root.userData.fixedSlots) ? root.userData.fixedSlots : [];
          for (let p = sHit.object; p && p !== root; p = p.parent) {
            let matched = false;
            for (let si = 0; si < slots.length; si++) {
              const sl = slots[si];
              if (sl && sl.parentNode && sl.parentNode !== root && sl.parentNode === p) {
                supportNode = sl.parentNode;
                if (typeof sl.requireOpenFn === 'function') requireDoorOpen = sl.requireOpenFn;
                if (/drawer|tray/i.test(sl.category || '') || /抽屉|托盘/.test(sl.label || '')) {
                  isDrawerSurface = true;
                }
                matched = true;
                break;
              }
            }
            if (matched) break;
            if (p.name && /drawer|tray|pull/i.test(p.name)) {
              supportNode = p;
              isDrawerSurface = true;
              break;
            }
            if (p.userData && Array.isArray(p.userData.surfaceRegions) && p.userData.surfaceRegions.length > 0) {
              supportNode = p;
              break;
            }
          }
          if (!isDrawerSurface && slots.length > 0) {
            const wpTmp = new T.Vector3();
            for (let si = 0; si < slots.length; si++) {
              const sl = slots[si];
              if (!sl || (sl.parentNode && sl.parentNode !== root) || typeof sl.requireOpenFn !== 'function') continue;
              if (typeof sl.getWorldPos === 'function') {
                sl.getWorldPos(wpTmp);
                if (Math.abs(wpTmp.y - sHit.point.y) < 0.14 && Math.hypot(wpTmp.x - sHit.point.x, wpTmp.z - sHit.point.z) < 0.45) {
                  requireDoorOpen = sl.requireOpenFn;
                  break;
                }
              }
            }
          }

          let region = api.findSurfaceRegion(root, sHit.point, supportNode);
          const solver = null; // static-overview kernel: legacy SurfaceOccupancySolver retired
          const itemDims = api.getBodyFootprintDims(body);
          const tSim = null;

          let surfaceLabel = (region && region.label)
            ? region.label
            : (isDrawerSurface ? '抽屉内' : (sHit.point.y > 0.65 ? '桌面/台面' : (sHit.point.y > 0.18 ? '层板/台面' : '此处')));

          // Never bypass SurfaceOccupancySolver: derive a tight horizontal slab region directly from sHit.object if none authored
          if (!region) {
            region = api.deriveHitSurfaceRegion(root, sHit, supportNode, isDrawerSurface, surfaceLabel);
          }

          if (region && solver) {
            const regNode = region.parentNode || root;
            regNode.updateMatrixWorld(true);
            const invNode = new T.Matrix4().copy(regNode.matrixWorld).invert();
            const aimLocal = sHit.point.clone().applyMatrix4(invNode);

            // Clamp auto-derived slot regions to the actual hit slab bounds so legacy oversized slot halfZ can NEVER overhang shelf lips!
            let effRegion = region;
            if (region._autoDerived && sHit.object) {
              const slab = api.getObjectBoundsInNode(sHit.object, regNode);
              if (slab && !slab.isEmpty() && Math.abs(slab.max.y - region.surfaceY) < 0.04) {
                const cMinX = Math.max(region.minX, slab.min.x);
                const cMaxX = Math.min(region.maxX, slab.max.x);
                const cMinZ = Math.max(region.minZ, slab.min.z);
                const cMaxZ = Math.min(region.maxZ, slab.max.z);
                if (cMaxX > cMinX + 0.02 && cMaxZ > cMinZ + 0.02) {
                  effRegion = Object.assign({}, region, {
                    minX: cMinX, maxX: cMaxX, minZ: cMinZ, maxZ: cMaxZ,
                    wallPad: Math.max(0.006, region.wallPad || 0),
                  });
                }
              }
            }

            // Enrich region with static-mesh/collider obstacles (e.g. books on bookshelf, dividers, walls) & overhead headroom
            const staticEnv = api.extractStaticSurfaceObstacles(root, effRegion, sHit.object, itemDims.h);
            const solvedRegion = (staticEnv.obstacles.length !== (effRegion.obstacles || []).length || staticEnv.clearH < (effRegion.clearH != null ? effRegion.clearH : 1.5))
              ? Object.assign({}, effRegion, { obstacles: staticEnv.obstacles, clearH: staticEnv.clearH })
              : effRegion;

            const occupants = api.collectRegionOccupants(tSim, solvedRegion, body, root);
            const preferYaw = (opts && typeof opts.preferYaw === 'number') ? opts.preferYaw : (body.yaw || 0);
            const sol = solver.solvePlacement(
              solvedRegion,
              { w: itemDims.w, d: itemDims.d, h: itemDims.h, preferYaw },
              { x: aimLocal.x, z: aimLocal.z },
              occupants,
              { allowContinuousYaw: !solvedRegion.isEnclosed }
            );
            const finalSupportNode = regNode;
            if (typeof solvedRegion.requireOpenFn === 'function') requireDoorOpen = solvedRegion.requireOpenFn;
            if (solvedRegion.isEnclosed && (/drawer|抽屉/i.test(solvedRegion.id || '') || /抽屉/.test(solvedRegion.label || ''))) {
              isDrawerSurface = true;
            }

            // On open shelves/tabletops (not enclosed drawers), prevent teleporting far away across a row of static books when aiming at a blocked lip
            let rejectedFarJump = false;
            if (sol.ok && !solvedRegion.isEnclosed && staticEnv.obstacles.length > 0) {
              const jumpDist = Math.hypot(sol.x - aimLocal.x, sol.z - aimLocal.z);
              const maxLocalSlide = Math.max(0.24, Math.hypot(itemDims.w, itemDims.d) * 1.35);
              if (jumpDist > maxLocalSlide) {
                rejectedFarJump = true;
              }
            }

            if (!sol.ok || rejectedFarJump) {
              return {
                kind: 'surfacePlace',
                allowed: false,
                rejectReason: rejectedFarJump ? 'full' : (sol.reason || 'full'),
                clearH: sol.clearH != null ? sol.clearH : solvedRegion.clearH,
                itemH: itemDims.h,
                itemDims,
                region: solvedRegion,
                label: surfaceLabel,
                hitPoint: sHit.point.clone(),
                hitNormal: n,
                hitObject: sHit.object,
                supportNode: finalSupportNode,
                isDrawerSurface,
                requireDoorOpen,
              };
            }
            const solvedLocal = new T.Vector3(sol.x, solvedRegion.surfaceY, sol.z);
            const solvedWorld = solvedLocal.clone().applyMatrix4(regNode.matrixWorld);
            return {
              kind: 'surfacePlace',
              allowed: true,
              solvedLocalPos: solvedLocal,
              solvedWorldPos: solvedWorld,
              solvedYaw: sol.yaw,
              solveStrategy: sol.strategy,
              itemDims,
              region: solvedRegion,
              label: surfaceLabel,
              hitPoint: solvedWorld.clone(),
              hitNormal: n,
              hitObject: sHit.object,
              supportNode: finalSupportNode,
              isDrawerSurface,
              requireDoorOpen,
            };
          }

          return {
            kind: 'surfacePlace',
            allowed: false,
            rejectReason: 'too_large',
            itemDims,
            label: surfaceLabel,
            hitPoint: sHit.point.clone(),
            hitNormal: n,
            hitObject: sHit.object,
            supportNode,
            isDrawerSurface,
            requireDoorOpen,
          };
        }
        return {
          kind: 'drop',
          allowed: true,
          label: '',
          hitPoint: sHit.point.clone(),
          hitNormal: n,
          hitObject: sHit.object,
        };
      }
    }

    // Priority 5: Safe floor drop at crosshair floor intersection
    return { kind: 'drop', allowed: true, label: '' };
  };

  // ==========================================================================
  // 统一推倒 / 踢推行为与 HUD 文案单源真理 (SSOT: Prop Studio 与主世界 100% 共享)
  // 规则 1A/2A/3A：
  //   - 直立可倒件（水桶、保温杯、瓶罐、花盆、路障锥、垃圾桶、油桶等）直立时显示 [Q] 推倒；
  //   - 倒地后（worldUpY < 0.72 或 tilt > 0.7）切换为 [Q] 踢推，按 Q 继续沿视线踢推/滚动；
  //   - 扁平/球形/碎石/书报/工具类仅显示 [Q] 踢推；
  //   - 扶正统一用 [E] 拾取 + [E] 轻放。
  // ==========================================================================
  const _TIP_UP_VEC = new T.Vector3(0, 1, 0);
  const _TIP_QUAT = new T.Quaternion();
  const _TIP_NON_TIPPABLE_RE = /\b(?:rubble|rubbleStone|stone|rock|pebble|book|newspaper|magazine|sketchbook|paper|letter|plate|lid|pan|plank|board|mat|rug|towel|cloth|ball|sphere|watermelon|melon|wrench|hammer|screwdriver|ladle|card|coin|key)\b|柄杓|碎石|石块|石子|旧书|画册|素描|报纸|杂志|木板|盖子|桶盖|井盖|抹布|工具|扳手|通行卡|硬币/i;
  const _TIP_STATIC_STRUCT_RE = /\b(?:stoneLantern|torii|noticeBoard|coinTelescope|telescope|streetPost|signpost|tree|heroTrees|bench|benchWood|chozuya|shrine|bridge|building|wall|fence)\b|石灯笼|鸟居|公告栏|望远镜|电线杆|路牌|长椅|手水舍/i;
  const _TIP_UPRIGHT_RE = /\b(?:hollowBucket|utilityBins|bucket|thermos|bottlesAndCans|bottle|can|flask|mug|cup|flowerPot|potted|trafficCone|cone|trashBin|polyBin|oilDrum|barrel|jar|vase|stool)\b|水桶|塑料桶|保温杯|酒瓶|饮料|易拉罐|瓶|罐|花盆|盆栽|路障|锥桶|垃圾桶|油桶|木桶|花瓶|圆凳/i;

  api.classifyTipPushAction = function classifyTipPushAction(rootOrMesh, physOpt) {
    const obj = rootOrMesh || (physOpt && (physOpt.mesh || physOpt.obj)) || null;
    const ud = (obj && obj.userData) || {};
    const propSrc = String(ud.propSource || '');
    const nameStr = String((obj && obj.name) || (physOpt && (physOpt.label || physOpt.name)) || '');
    const combined = `${propSrc} ${nameStr}`;

    let tippable = false;
    if (physOpt && (physOpt.flatBody || (physOpt.meta && physOpt.meta.shape === 'sphere'))) {
      tippable = false;
    } else if (ud.flatBody === true || ud.hkFlatBody === true || ud.isStaticStructure === true) {
      tippable = false;
    } else if (_TIP_STATIC_STRUCT_RE.test(combined) && !ud.hkTippable && !ud.spillableContainer) {
      tippable = false;
    } else if (_TIP_NON_TIPPABLE_RE.test(combined) && !ud.hkTippable) {
      tippable = false;
    } else if (
      ud.hkTippable === true ||
      ud.spillableContainer ||
      (physOpt && physOpt.mode === 'tippable') ||
      (physOpt && physOpt.restEuler && Math.abs(physOpt.restEuler[0]) > 0.5) ||
      _TIP_UPRIGHT_RE.test(combined)
    ) {
      tippable = true;
    } else if (physOpt && physOpt.meta && typeof physOpt.meta.h === 'number' && typeof physOpt.meta.r === 'number') {
      tippable = physOpt.meta.h > physOpt.meta.r * 1.15 && physOpt.meta.h >= 0.10;
    } else {
      const sz = ud.__hkOrigSize || (physOpt && physOpt.hx != null ? { x: physOpt.hx * 2, y: physOpt.hy * 2, z: physOpt.hz * 2 } : null);
      if (sz && sz.y >= 0.12 && sz.y > Math.max(sz.x || 0, sz.z || 0) * 0.72) {
        tippable = true;
      }
    }

    let isTipped = false;
    if (physOpt && typeof physOpt.tilt === 'number') {
      isTipped = physOpt.tilt > 0.7 && !physOpt.isWheel;
    } else if (physOpt && physOpt.mode === 'tippable') {
      isTipped = !!(physOpt.tipped || (typeof physOpt.tipAngle === 'number' && physOpt.tipAngle > 0.7));
    } else if (obj && typeof obj.getWorldQuaternion === 'function') {
      obj.updateMatrixWorld(true);
      obj.getWorldQuaternion(_TIP_QUAT);
      const worldUpY = _TIP_UP_VEC.set(0, 1, 0).applyQuaternion(_TIP_QUAT).y;
      isTipped = worldUpY < 0.72;
    }

    let qVerb;
    if (physOpt && physOpt.isWheel) {
      qVerb = (physOpt.tilt > 0.7) ? '推滚/推倒' : '推动';
    } else if (!tippable || isTipped) {
      qVerb = '踢推';
    } else {
      qVerb = '推倒';
    }

    return {
      tippable,
      isTipped,
      qVerb,
      formatPickupLabel(name, extraSuffix = '') {
        return `[E] 拾取「${name}」  ·  [Q] ${qVerb}${extraSuffix || ''}`;
      },
      formatPushOnlyLabel(name, extraSuffix = '') {
        return `[Q] ${qVerb}「${name}」${extraSuffix || ''}`;
      },
    };
  };

  // --------------------------------------------------------------------------
  // Unified smooth mechanical tween entry (Class A anti-teleport SSOT)
  // Click / quick-button callbacks MUST route mechanical open/close through this
  // helper so every hinge / lid / slide / valve uses the shared cubic ease queue
  // in HKOverviewInteract.animateInteractable (0.45~0.65s) instead of jumping.
  // --------------------------------------------------------------------------
  api.tweenInteractable = function tweenInteractable(it, targetVal, opts) {
    if (!it || typeof it.setValue !== 'function') return null;
    const to = Number(targetVal);
    if (!Number.isFinite(to)) return null;
    const o = (typeof opts === 'number') ? { duration: opts } : Object.assign({}, opts || {});
    if (!Number.isFinite(o.duration)) {
      const isLid = it.id && String(it.id).toLowerCase().includes('lid');
      o.duration = isLid ? 0.65 : 0.50;
    }
    o.duration = Math.max(0.45, Math.min(0.65, o.duration));
    const OI = (typeof window !== 'undefined') ? window.HKOverviewInteract : null;
    if (OI && typeof OI.animateInteractable === 'function') {
      return OI.animateInteractable(it, to, o);
    }
    // Fallback only when the overview interaction kernel is not loaded.
    it._targetVal = to;
    try { it.setValue(to); } catch (_e) {}
    return null;
  };

  Object.defineProperty(api, 'buildById', {
    configurable: true,
    enumerable: true,
    get() { return _currentBuildById; },
    set(fn) {
      if (typeof fn === 'function') {
        _currentBuildById = _makeCanonicalBuildById(fn);
      }
    },
  });

  window.HKProps = api;
  window.HikarizakaProps = api;
})();
