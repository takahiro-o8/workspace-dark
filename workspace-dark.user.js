// ==UserScript==
// @name         Workspace Dark & Sheet Row Focus
// @namespace    https://github.com/takahiro-o8/workspace-dark
// @version      0.1.8
// @description  Gmail・Google スプレッドシート・ドキュメント・スライドのダークグレーテーマと、スプレッドシート選択行の強調表示
// @author       takahiro-o8
// @match        https://mail.google.com/*
// @match        https://docs.google.com/spreadsheets/*
// @match        https://docs.google.com/document/*
// @match        https://docs.google.com/presentation/*
// @run-at       document-start
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_addStyle
// @grant        unsafeWindow
// @downloadURL  https://raw.githubusercontent.com/takahiro-o8/workspace-dark/main/workspace-dark.user.js
// @updateURL    https://raw.githubusercontent.com/takahiro-o8/workspace-dark/main/workspace-dark.user.js
// ==/UserScript==

(function (globalScope) {
  'use strict';

  // =========================================================================
  // 1. 定数・ダークグレー配色パレット
  // =========================================================================

  const STORAGE_KEY = 'wd_settings_v1';

  const DEFAULT_SETTINGS = {
    sites: {
      gmail: true,
      sheets: true,
      docs: true,
      slides: true,
    },
    slidesContentDark: true,
    sheetRowHighlight: true,
    sheetColHighlight: false,
  };

  const PALETTE = {
    bgBase: '#17181b',       // 本文・シート背景
    bgSurface: '#1f2125',    // ツールバー・ヘッダー・サイドバー
    bgElevated: '#282b30',   // 入力欄・メニュー・ダイアログ
    bgHover: '#30343b',      // ホバー
    bgSelected: '#273549',   // 選択行・選択項目
    border: '#363a42',       // UI境界線
    gridLine: '#2d3139',     // シート罫線
    textPrimary: '#e4e6eb',  // 主文字
    textSecondary: '#a6acb8',// 副文字
    accent: '#8ab4f8',       // リンク・アクセント
  };

  const NAMED_COLORS = {
    transparent: [0, 0, 0, 0],
    white: [255, 255, 255, 1],
    black: [0, 0, 0, 1],
    gray: [128, 128, 128, 1],
    grey: [128, 128, 128, 1],
    silver: [192, 192, 192, 1],
    lightgray: [211, 211, 211, 1],
    lightgrey: [211, 211, 211, 1],
    darkgray: [169, 169, 169, 1],
    darkgrey: [169, 169, 169, 1],
    dimgray: [105, 105, 105, 1],
    dimgrey: [105, 105, 105, 1],
    whitesmoke: [245, 245, 245, 1],
    snow: [255, 250, 250, 1],
    ivory: [255, 255, 240, 1],
    beige: [245, 245, 220, 1],
    red: [255, 0, 0, 1],
    green: [0, 128, 0, 1],
    blue: [0, 0, 255, 1],
    yellow: [255, 255, 0, 1],
    orange: [255, 165, 0, 1],
    purple: [128, 0, 128, 1],
    navy: [0, 0, 128, 1],
    teal: [0, 128, 128, 1],
    maroon: [128, 0, 0, 1],
    olive: [128, 128, 0, 1],
    cyan: [0, 255, 255, 1],
    magenta: [255, 0, 255, 1],
  };

  // =========================================================================
  // 2. サービス判定 & 色変換エンジン（純粋関数・キャッシュ付き）
  // =========================================================================

  function detectService(loc) {
    if (!loc || !loc.hostname) return null;
    const host = String(loc.hostname).toLowerCase();
    const path = String(loc.pathname || '').toLowerCase();
    if (host === 'mail.google.com') return 'gmail';
    if (host === 'docs.google.com') {
      if (path.startsWith('/spreadsheets')) return 'sheets';
      if (path.startsWith('/document')) return 'docs';
      if (path.startsWith('/presentation')) return 'slides';
    }
    return null;
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function parseCssColor(input) {
    if (typeof input !== 'string') return null;
    const s = input.trim().toLowerCase();
    if (!s || s === 'none' || s === 'inherit' || s === 'initial' || s === 'unset' || s === 'currentcolor') {
      return null;
    }

    if (NAMED_COLORS[s]) {
      const [r, g, b, a] = NAMED_COLORS[s];
      return { r, g, b, a };
    }

    if (s[0] === '#') {
      const hex = s.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
        if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) || Number.isNaN(a)) return null;
        return { r, g, b, a };
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) || Number.isNaN(a)) return null;
        return { r, g, b, a };
      }
      return null;
    }

    // rgb(...) / rgba(...)（カンマ区切り・スペース/スラッシュ区切り両対応）
    const rgbMatch = s.match(/^rgba?\(\s*([^)]+)\s*\)$/);
    if (rgbMatch) {
      const parts = rgbMatch[1].split(/[\s,/]+/).filter(Boolean);
      if (parts.length < 3 || parts.length > 4) return null;

      const parseChannel = (token) => {
        if (token.endsWith('%')) {
          const pct = parseFloat(token.slice(0, -1));
          return Number.isNaN(pct) ? NaN : clamp(Math.round((pct / 100) * 255), 0, 255);
        }
        const num = parseFloat(token);
        return Number.isNaN(num) ? NaN : clamp(Math.round(num), 0, 255);
      };

      const r = parseChannel(parts[0]);
      const g = parseChannel(parts[1]);
      const b = parseChannel(parts[2]);
      let a = 1;
      if (parts.length === 4) {
        a = parts[3].endsWith('%')
          ? parseFloat(parts[3].slice(0, -1)) / 100
          : parseFloat(parts[3]);
      }
      if ([r, g, b, a].some((n) => Number.isNaN(n))) return null;
      return { r, g, b, a: clamp(a, 0, 1) };
    }

    return null;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case rn:
          h = (gn - bn) / d + (gn < bn ? 6 : 0);
          break;
        case gn:
          h = (bn - rn) / d + 2;
          break;
        default:
          h = (rn - gn) / d + 4;
          break;
      }
      h *= 60;
    }

    return { h, s, l };
  }

  function hslToRgb(h, s, l) {
    const hn = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = l - c / 2;
    let r1 = 0;
    let g1 = 0;
    let b1 = 0;

    if (hn < 60) {
      r1 = c; g1 = x; b1 = 0;
    } else if (hn < 120) {
      r1 = x; g1 = c; b1 = 0;
    } else if (hn < 180) {
      r1 = 0; g1 = c; b1 = x;
    } else if (hn < 240) {
      r1 = 0; g1 = x; b1 = c;
    } else if (hn < 300) {
      r1 = x; g1 = 0; b1 = c;
    } else {
      r1 = c; g1 = 0; b1 = x;
    }

    return {
      r: clamp(Math.round((r1 + m) * 255), 0, 255),
      g: clamp(Math.round((g1 + m) * 255), 0, 255),
      b: clamp(Math.round((b1 + m) * 255), 0, 255),
    };
  }

  function formatColor(r, g, b, a) {
    if (a >= 0.999) {
      return `rgb(${r}, ${g}, ${b})`;
    }
    const alpha = Math.round(a * 1000) / 1000;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function formatNeutralDark(lightness, alpha) {
    // わずかに寒色寄りのダークグレー（#17181b 系）で目に優しいトーンを作る
    const rgb = hslToRgb(220, 0.08, clamp(lightness, 0.04, 0.92));
    return formatColor(rgb.r, rgb.g, rgb.b, alpha);
  }

  const colorCache = new Map();
  const MAX_COLOR_CACHE = 4096;

  /**
   * 見た目優先のダークグレー変換（無彩色はダークパレットへ、有彩色は色相を維持）
   * @param {string} input CSS色文字列
   * @param {'fill'|'stroke'|'text'|'border'} kind 用途
   * @returns {string} 変換後の色文字列（対象外はそのまま返す）
   */
  function transformColor(input, kind) {
    if (typeof input !== 'string') return input;
    const cacheKey = `${kind}|${input}`;
    const cached = colorCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const parsed = parseCssColor(input);
    if (!parsed || parsed.a === 0) {
      return input;
    }

    const { r, g, b, a } = parsed;
    const { h, s, l } = rgbToHsl(r, g, b);
    const isNeutral = s <= 0.14;
    let result = input;

    if (isNeutral) {
      if (kind === 'fill') {
        if (l >= 0.96) {
          // 純白〜極明背景 → ベースダークグレー (#17181b 付近)
          result = formatNeutralDark(0.10, a);
        } else if (l >= 0.84) {
          // 薄いグレー（ヘッダー・交互行など）→ 少し明るいサーフェス (#1e2026〜#292c34)
          const t = (0.96 - l) / 0.12; // 0..1
          result = formatNeutralDark(0.12 + t * 0.06, a);
        } else if (l >= 0.50) {
          // 中間グレー背景 → 暗めのグレー域
          const t = (0.84 - l) / 0.34;
          result = formatNeutralDark(0.19 + t * 0.12, a);
        } else if (l <= 0.12) {
          // 意図的な黒背景は黒寄りを維持
          result = formatNeutralDark(0.06, a);
        } else {
          // すでに暗いグレー背景はそのまま維持
          result = input;
        }
      } else if (kind === 'text') {
        if (l <= 0.45) {
          // 黒〜濃灰文字 → 読みやすいオフホワイト〜明灰へ反転
          const t = l / 0.45; // 0(黒)..1(濃灰)
          result = formatNeutralDark(0.91 - t * 0.13, a);
        } else if (l < 0.72) {
          // 中間グレー文字（プレースホルダ等）→ 暗背景上で視認できる明るさへ
          result = formatNeutralDark(0.70, a);
        } else {
          // すでに明るい白系文字（濃い色セル上の白文字など）はそのまま保護
          result = input;
        }
      } else {
        // stroke / border（グリッド線・罫線・カーソル線）
        if (l >= 0.72) {
          // 明るいグレーのグリッド線 → 控えめなダーク罫線
          const t = (1 - l) / 0.28; // 0(白)..1(0.72)
          result = formatNeutralDark(0.17 + t * 0.10, a);
        } else if (l <= 0.28) {
          // ユーザーが描いた黒罫線・入力カーソル・下線 → 明るいグレー/オフホワイト
          const t = l / 0.28;
          result = formatNeutralDark(0.86 - t * 0.20, a);
        } else {
          // 中間グレーの線
          result = formatNeutralDark(0.50, a);
        }
      }
    } else {
      // 有彩色：色相 h を厳密に維持して意味（赤＝警告、緑＝完了、青＝選択等）を壊さない
      if (kind === 'fill') {
        // 黄色(#ff0)・シアン(#0ff)・ライム(#0f0)等は HSL の l=0.5 でも非常に眩しいため相対輝度も見る
        const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        if (l >= 0.82) {
          // パステル系（条件付き書式の薄赤・薄緑・薄黄、選択ヘッダーの薄青など）
          // 色相を保ったまま落ち着いた暗いティントへ変換
          const t = (l - 0.82) / 0.18; // 0..1
          const nextL = 0.28 - t * 0.08; // 0.20..0.28
          const nextS = clamp(s * 0.72, 0.26, 0.62);
          const rgb = hslToRgb(h, nextS, nextL);
          result = formatColor(rgb.r, rgb.g, rgb.b, a);
        } else if (l >= 0.68 || luma >= 0.65) {
          // 明るいセル塗りつぶし・蛍光色（黄色等）→ 色相を保ったまま白文字が読める暗さへ調整
          const targetL = luma >= 0.65 && l < 0.68 ? 0.30 : clamp(0.34 + (0.82 - l) * 0.4, 0.28, 0.42);
          const nextS = clamp(s * 0.78, 0.30, 0.72);
          const rgb = hslToRgb(h, nextS, targetL);
          result = formatColor(rgb.r, rgb.g, rgb.b, a);
        } else {
          // 濃い〜中明度のセル着色はそのまま維持
          result = input;
        }
      } else if (kind === 'text') {
        if (l < 0.62) {
          // 暗い青リンクや濃赤文字などが暗背景に沈まないよう明度を引き上げる
          const nextL = clamp(0.66 + (0.62 - l) * 0.14, 0.66, 0.76);
          const nextS = clamp(s, 0.45, 0.90);
          const rgb = hslToRgb(h, nextS, nextL);
          result = formatColor(rgb.r, rgb.g, rgb.b, a);
        } else {
          result = input;
        }
      } else {
        // stroke / border（選択枠の青、色付き罫線など）
        if (l < 0.52) {
          const nextL = clamp(0.60 + (0.52 - l) * 0.15, 0.58, 0.70);
          const rgb = hslToRgb(h, clamp(s, 0.45, 0.92), nextL);
          result = formatColor(rgb.r, rgb.g, rgb.b, a);
        } else if (l >= 0.84) {
          const rgb = hslToRgb(h, clamp(s * 0.75, 0.25, 0.60), 0.38);
          result = formatColor(rgb.r, rgb.g, rgb.b, a);
        } else {
          result = input;
        }
      }
    }

    if (colorCache.size >= MAX_COLOR_CACHE) {
      colorCache.clear();
    }
    colorCache.set(cacheKey, result);
    return result;
  }

  // =========================================================================
  // 3. Canvas 2D 描画フック（Sheets / Docs の見た目優先ダークモード）
  // =========================================================================

  /**
   * 指定の Canvas2D プロトタイプへ非破壊フックを張る（単体テスト可能）
   */
  function hookCanvasPrototype(proto, isEnabledFn) {
    if (!proto || proto.__wdHooked) return false;

    const fillDesc = Object.getOwnPropertyDescriptor(proto, 'fillStyle');
    const strokeDesc = Object.getOwnPropertyDescriptor(proto, 'strokeStyle');
    if (!fillDesc || !strokeDesc || !fillDesc.set || !strokeDesc.set) {
      return false;
    }

    const origFillGet = fillDesc.get;
    const origFillSet = fillDesc.set;
    const origStrokeGet = strokeDesc.get;
    const origStrokeSet = strokeDesc.set;

    const origSave = proto.save;
    const origRestore = proto.restore;
    const origFillRect = proto.fillRect;
    const origFill = proto.fill;
    const origFillText = proto.fillText;
    const origStrokeRect = proto.strokeRect;
    const origStroke = proto.stroke;
    const origStrokeText = proto.strokeText;

    const stateMap = new WeakMap();
    function getState(ctx) {
      let st = stateMap.get(ctx);
      if (!st) {
        st = {
          fill: origFillGet ? origFillGet.call(ctx) : '#000000',
          stroke: origStrokeGet ? origStrokeGet.call(ctx) : '#000000',
          stack: [],
        };
        stateMap.set(ctx, st);
      }
      return st;
    }

    Object.defineProperty(proto, 'fillStyle', {
      configurable: true,
      enumerable: true,
      get() {
        return getState(this).fill;
      },
      set(val) {
        const st = getState(this);
        st.fill = val;
        origFillSet.call(this, val);
      },
    });

    Object.defineProperty(proto, 'strokeStyle', {
      configurable: true,
      enumerable: true,
      get() {
        return getState(this).stroke;
      },
      set(val) {
        const st = getState(this);
        st.stroke = val;
        origStrokeSet.call(this, val);
      },
    });

    if (origSave) {
      proto.save = function () {
        const st = getState(this);
        st.stack.push({ fill: st.fill, stroke: st.stroke });
        return origSave.apply(this, arguments);
      };
    }

    if (origRestore) {
      proto.restore = function () {
        const st = getState(this);
        const prev = st.stack.pop();
        if (prev) {
          st.fill = prev.fill;
          st.stroke = prev.stroke;
        }
        return origRestore.apply(this, arguments);
      };
    }

    function withFill(ctx, kind, fn, args) {
      if (!isEnabledFn()) return fn.apply(ctx, args);
      const st = getState(ctx);
      const raw = st.fill;
      if (typeof raw !== 'string') return fn.apply(ctx, args);
      const mapped = transformColor(raw, kind);
      if (mapped === raw) return fn.apply(ctx, args);
      origFillSet.call(ctx, mapped);
      try {
        return fn.apply(ctx, args);
      } finally {
        origFillSet.call(ctx, raw);
      }
    }

    function withStroke(ctx, kind, fn, args) {
      if (!isEnabledFn()) return fn.apply(ctx, args);
      const st = getState(ctx);
      const raw = st.stroke;
      if (typeof raw !== 'string') return fn.apply(ctx, args);
      const mapped = transformColor(raw, kind);
      if (mapped === raw) return fn.apply(ctx, args);
      origStrokeSet.call(ctx, mapped);
      try {
        return fn.apply(ctx, args);
      } finally {
        origStrokeSet.call(ctx, raw);
      }
    }

    if (origFillRect) {
      proto.fillRect = function (x, y, w, h) {
        // 極細の矩形（入力カーソル・下線・罫線など）は stroke 扱いで視認性を確保
        const isThinLine = Math.abs(w) <= 3 || Math.abs(h) <= 3;
        return withFill(this, isThinLine ? 'stroke' : 'fill', origFillRect, arguments);
      };
    }

    if (origFill) {
      proto.fill = function () {
        return withFill(this, 'fill', origFill, arguments);
      };
    }

    if (origFillText) {
      proto.fillText = function () {
        return withFill(this, 'text', origFillText, arguments);
      };
    }

    if (origStrokeRect) {
      proto.strokeRect = function () {
        return withStroke(this, 'stroke', origStrokeRect, arguments);
      };
    }

    if (origStroke) {
      proto.stroke = function () {
        return withStroke(this, 'stroke', origStroke, arguments);
      };
    }

    if (origStrokeText) {
      proto.strokeText = function () {
        return withStroke(this, 'text', origStrokeText, arguments);
      };
    }

    // drawImage は一切ラップしない（写真・画像を原色維持）
    proto.__wdHooked = true;
    return true;
  }

  // =========================================================================
  // 4. スプレッドシート選択行（＋任意で列）ハイライトの矩形計算（純粋関数）
  // =========================================================================

  /**
   * 複数の .active-cell-border 要素の矩形を統合し、グリッド表示範囲内に収まるハイライト座標を返す
   */
  function computeSelectionOverlay(borderRects, gridRect) {
    if (!gridRect || gridRect.width <= 0 || gridRect.height <= 0) return null;
    if (!Array.isArray(borderRects) || borderRects.length === 0) return null;

    let minLeft = Infinity;
    let minTop = Infinity;
    let maxRight = -Infinity;
    let maxBottom = -Infinity;
    let validCount = 0;

    for (const r of borderRects) {
      if (!r) continue;
      const w = typeof r.width === 'number' ? r.width : r.right - r.left;
      const h = typeof r.height === 'number' ? r.height : r.bottom - r.top;
      if (w <= 0 && h <= 0) continue;
      // 画面外に大きく飛ばされた非表示要素を除外
      if (r.right < -500 || r.bottom < -500) continue;
      if (r.left < minLeft) minLeft = r.left;
      if (r.top < minTop) minTop = r.top;
      if (r.right > maxRight) maxRight = r.right;
      if (r.bottom > maxBottom) maxBottom = r.bottom;
      validCount++;
    }

    if (validCount === 0) return null;

    const selWidth = Math.max(0, maxRight - minLeft);
    const selHeight = Math.max(0, maxBottom - minTop);
    if (selWidth < 2 && selHeight < 2) return null;

    // 選択矩形がグリッド表示領域と重なっていなければ非表示
    const rowTop = Math.max(minTop, gridRect.top);
    const rowBottom = Math.min(maxBottom, gridRect.bottom);
    const colLeft = Math.max(minLeft, gridRect.left);
    const colRight = Math.min(maxRight, gridRect.right);

    const rowVisible = rowBottom - rowTop >= 2;
    const colVisible = colRight - colLeft >= 2;
    if (!rowVisible && !colVisible) return null;

    return {
      row: rowVisible
        ? {
            left: gridRect.left,
            top: rowTop,
            width: gridRect.width,
            height: rowBottom - rowTop,
          }
        : null,
      col: colVisible
        ? {
            left: colLeft,
            top: gridRect.top,
            width: colRight - colLeft,
            height: gridRect.height,
          }
        : null,
    };
  }

  /**
   * 白・極明グレー・Google GM3 の極薄青サーフェス（#edf2fa / #f0f4f9 等）かどうかを判定
   */
  function isBrightSurfaceColor(input) {
    const parsed = parseCssColor(input);
    if (!parsed || parsed.a <= 0.5) return false;
    const { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);
    if (s <= 0.16 && l >= 0.86) return true;
    if (h >= 195 && h <= 240 && s <= 0.65 && l >= 0.90) return true;
    return false;
  }

  // Node.js からの単体テスト用に純粋関数をエクスポート
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      DEFAULT_SETTINGS,
      PALETTE,
      detectService,
      parseCssColor,
      rgbToHsl,
      hslToRgb,
      transformColor,
      isBrightSurfaceColor,
      hookCanvasPrototype,
      computeSelectionOverlay,
    };
  }

  // ブラウザ環境でなければここで終了
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // =========================================================================
  // 5. ブラウザ実行部：設定・状態管理
  // =========================================================================

  const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const service = detectService(window.location);
  if (!service) return;

  function loadSettings() {
    try {
      const raw = typeof GM_getValue === 'function' ? GM_getValue(STORAGE_KEY, null) : null;
      if (!raw || typeof raw !== 'object') {
        return {
          ...DEFAULT_SETTINGS,
          sites: { ...DEFAULT_SETTINGS.sites },
        };
      }
      return {
        sites: {
          ...DEFAULT_SETTINGS.sites,
          ...(raw.sites || {}),
        },
        slidesContentDark:
          typeof raw.slidesContentDark === 'boolean'
            ? raw.slidesContentDark
            : DEFAULT_SETTINGS.slidesContentDark,
        sheetRowHighlight:
          typeof raw.sheetRowHighlight === 'boolean'
            ? raw.sheetRowHighlight
            : DEFAULT_SETTINGS.sheetRowHighlight,
        sheetColHighlight:
          typeof raw.sheetColHighlight === 'boolean'
            ? raw.sheetColHighlight
            : DEFAULT_SETTINGS.sheetColHighlight,
      };
    } catch {
      return {
        ...DEFAULT_SETTINGS,
        sites: { ...DEFAULT_SETTINGS.sites },
      };
    }
  }

  function saveSettings(next) {
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(STORAGE_KEY, next);
      }
    } catch {
      // ストレージ書き込み失敗時はメモリ上の状態を維持
    }
  }

  const settings = loadSettings();
  let isPrinting = false;

  function isDarkActive() {
    return !isPrinting && Boolean(settings.sites[service]);
  }

  // Sheets / Docs は document-start で即座に Canvas フックを張る
  if (service === 'sheets' || service === 'docs') {
    if (pageWindow.CanvasRenderingContext2D && pageWindow.CanvasRenderingContext2D.prototype) {
      hookCanvasPrototype(pageWindow.CanvasRenderingContext2D.prototype, isDarkActive);
    }
    if (pageWindow.OffscreenCanvasRenderingContext2D && pageWindow.OffscreenCanvasRenderingContext2D.prototype) {
      hookCanvasPrototype(pageWindow.OffscreenCanvasRenderingContext2D.prototype, isDarkActive);
    }
  }

  // =========================================================================
  // 6. サービス別スタイルシート（ダークグレー基調・印刷時は自動解除）
  // =========================================================================

  const COMMON_CSS = `
@media screen {
  html[data-wd-dark="on"] {
    color-scheme: dark !important;
    background-color: ${PALETTE.bgBase} !important;
  }
  html[data-wd-dark="on"] body {
    background-color: ${PALETTE.bgBase} !important;
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] ::-webkit-scrollbar {
    width: 10px !important;
    height: 10px !important;
    background-color: ${PALETTE.bgBase} !important;
  }
  html[data-wd-dark="on"] ::-webkit-scrollbar-track,
  html[data-wd-dark="on"] ::-webkit-scrollbar-corner {
    background-color: ${PALETTE.bgBase} !important;
  }
  html[data-wd-dark="on"] ::-webkit-scrollbar-thumb {
    background-color: #3c4049 !important;
    border-radius: 6px !important;
    border: 2px solid ${PALETTE.bgBase} !important;
  }
  html[data-wd-dark="on"] ::-webkit-scrollbar-thumb:hover {
    background-color: #4f5561 !important;
  }
}

/* スプレッドシート行・列ハイライト帯 */
#wd-sheet-row-highlight,
#wd-sheet-col-highlight {
  position: fixed !important;
  pointer-events: none !important;
  z-index: 25 !important;
  box-sizing: border-box !important;
  display: none;
}
html[data-wd-dark="on"] #wd-sheet-row-highlight,
html[data-wd-dark="on"] #wd-sheet-col-highlight {
  background-color: rgba(138, 180, 248, 0.13) !important;
  border-color: rgba(138, 180, 248, 0.42) !important;
}
html:not([data-wd-dark="on"]) #wd-sheet-row-highlight,
html:not([data-wd-dark="on"]) #wd-sheet-col-highlight {
  background-color: rgba(26, 115, 232, 0.09) !important;
  border-color: rgba(26, 115, 232, 0.35) !important;
}
#wd-sheet-row-highlight {
  border-top: 1px solid !important;
  border-bottom: 1px solid !important;
}
#wd-sheet-col-highlight {
  border-left: 1px solid !important;
  border-right: 1px solid !important;
}

@media print {
  #wd-sheet-row-highlight,
  #wd-sheet-col-highlight,
  #wd-toast {
    display: none !important;
  }
}

/* さりげない通知トースト */
#wd-toast {
  position: fixed !important;
  right: 18px !important;
  bottom: 18px !important;
  z-index: 2147483647 !important;
  padding: 8px 14px !important;
  border-radius: 8px !important;
  background-color: #282b30 !important;
  color: #e4e6eb !important;
  border: 1px solid #444954 !important;
  font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif !important;
  font-size: 13px !important;
  line-height: 1.4 !important;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45) !important;
  pointer-events: none !important;
  opacity: 0;
  transition: opacity 0.18s ease !important;
}
#wd-toast[data-visible="true"] {
  opacity: 1 !important;
}
`;

  const DOCS_SUITE_SHARED_CSS = `
@media screen {
  /* ヘッダー・メニューバー・ツールバー共通（Sheets / Docs / Slides） */
  html[data-wd-dark="on"] #docs-chrome,
  html[data-wd-dark="on"] #docs-header,
  html[data-wd-dark="on"] #docs-titlebar-container,
  html[data-wd-dark="on"] .docs-titlebar-buttons,
  html[data-wd-dark="on"] #docs-menubar,
  html[data-wd-dark="on"] #docs-toolbar-wrapper,
  html[data-wd-dark="on"] .docs-main-toolbars,
  html[data-wd-dark="on"] #docs-primary-toolbars,
  html[data-wd-dark="on"] .docs-companion-app-switcher-container,
  html[data-wd-dark="on"] .companion-collapser-button-container {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }

  html[data-wd-dark="on"] #docs-toolbar-wrapper {
    background-color: ${PALETTE.bgElevated} !important;
    border-radius: 20px !important;
    border: 1px solid ${PALETTE.border} !important;
  }

  /* タイトル入力欄 */
  html[data-wd-dark="on"] .docs-title-input,
  html[data-wd-dark="on"] .docs-title-input-label {
    background-color: transparent !important;
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .docs-title-input:focus {
    background-color: ${PALETTE.bgElevated} !important;
    border-color: ${PALETTE.accent} !important;
  }

  /* ツールバー内ボタンの白背景を透明化し、白アイコン・白文字の潰れを解消 */
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-combo-button,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-select,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .docs-toolbar-button,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-outer-box,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-inner-box,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-outer-box,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-inner-box,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-combo-button-outer-box,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-combo-button-inner-box,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-caption,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-dropdown,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-combo-button-caption,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-combo-button-dropdown,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .docs-toolbar-button-label,
  html[data-wd-dark="on"] #docs-toolbar-wrapper [role="button"],
  html[data-wd-dark="on"] #docs-toolbar-wrapper [role="combobox"],
  html[data-wd-dark="on"] #docs-toolbar-wrapper [role="listbox"],
  html[data-wd-dark="on"] #docs-toolbar-wrapper button,
  html[data-wd-dark="on"] .docs-main-toolbars .goog-toolbar-button,
  html[data-wd-dark="on"] .docs-main-toolbars .goog-toolbar-menu-button,
  html[data-wd-dark="on"] .docs-main-toolbars .goog-toolbar-combo-button {
    background-color: transparent !important;
    background-image: none !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }

  /* ツールバー内のモード切替・折りたたみボタン等 */
  html[data-wd-dark="on"] #docs-toolbar-mode-switcher,
  html[data-wd-dark="on"] .docs-toolbar-mode-switcher,
  html[data-wd-dark="on"] #docs-toolbar-collapse-button,
  html[data-wd-dark="on"] .companion-collapser-button-container button,
  html[data-wd-dark="on"] .companion-collapser-button-container [role="button"] {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }

  /* メニュー項目・ツールバーボタンのホバー／選択状態 */
  html[data-wd-dark="on"] .menu-button {
    background-color: transparent !important;
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .menu-button:hover,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-hover,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-hover,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-combo-button-hover,
  html[data-wd-dark="on"] #docs-toolbar-wrapper [role="button"]:hover {
    background-color: ${PALETTE.bgHover} !important;
  }
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-checked,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-active,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-open {
    background-color: ${PALETTE.bgSelected} !important;
  }
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-separator {
    border-left-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-disabled,
  html[data-wd-dark="on"] #docs-toolbar-wrapper [aria-disabled="true"] {
    opacity: 0.42 !important;
  }

  /* ツールバー内の黒アイコンを見やすく反転（色スウォッチ・カラーバーは保護） */
  html[data-wd-dark="on"] .docs-icon-img:not(.docs-icon-color-keep),
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-button-inner-box svg,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .goog-toolbar-menu-button-inner-box svg,
  html[data-wd-dark="on"] .docs-gm .docs-icon-img-container .docs-icon-img,
  html[data-wd-dark="on"] .companion-collapser-button-container svg,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .ita-kd-img,
  html[data-wd-dark="on"] #docs-toolbar-wrapper .ita-kd-icon-button span {
    background-color: transparent !important;
    filter: brightness(0) invert(0.88) !important;
  }
  /* 共有ボタンの文字と地球アイコンを明るくする */
  html[data-wd-dark="on"] #docs-titlebar-share-client-button,
  html[data-wd-dark="on"] #docs-titlebar-share-client-button *,
  html[data-wd-dark="on"] .docs-titlebar-share-client-button,
  html[data-wd-dark="on"] .docs-titlebar-share-client-button * {
    color: ${PALETTE.textPrimary} !important;
    fill: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .goog-colormenubutton-indicator,
  html[data-wd-dark="on"] [class*="color-indicator"],
  html[data-wd-dark="on"] .docs-material-colorpalette-cell,
  html[data-wd-dark="on"] .goog-palette-cell {
    filter: none !important;
  }

  /* ツールバー内入力（フォントサイズ・ズーム等） */
  html[data-wd-dark="on"] #docs-toolbar-wrapper input,
  html[data-wd-dark="on"] .goog-toolbar-combo-button-input {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }

  /* ルーラー（Docs / Slides 共通：最上位コンテナのみ1回反転して目盛り・数字・青マーカーを維持） */
  html[data-wd-dark="on"] #kix-ruler,
  html[data-wd-dark="on"] #kix-vertical-ruler-container,
  html[data-wd-dark="on"] .kix-vertical-ruler-container,
  html[data-wd-dark="on"] #sketchy-horizontal-ruler,
  html[data-wd-dark="on"] #sketchy-vertical-ruler,
  html[data-wd-dark="on"] .docs-horizontal-ruler,
  html[data-wd-dark="on"] .docs-vertical-ruler {
    filter: invert(0.89) hue-rotate(180deg) !important;
  }

  /* ドロップダウンメニュー・コンテキストメニュー・ダイアログ */
  html[data-wd-dark="on"] .goog-menu,
  html[data-wd-dark="on"] .docs-menu,
  html[data-wd-dark="on"] .modal-dialog,
  html[data-wd-dark="on"] .modal-dialog-content,
  html[data-wd-dark="on"] .modal-dialog-title,
  html[data-wd-dark="on"] .modal-dialog-buttons,
  html[data-wd-dark="on"] .docs-findinput-container,
  html[data-wd-dark="on"] .docs-docos-activitybox,
  html[data-wd-dark="on"] .docos-docoview-tesla-conflict,
  html[data-wd-dark="on"] .docs-explore-sidebar,
  html[data-wd-dark="on"] .docs-sidebar-container {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .goog-menuitem,
  html[data-wd-dark="on"] .goog-menuitem-content,
  html[data-wd-dark="on"] .goog-menuitem-accel {
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .goog-menuitem-highlight,
  html[data-wd-dark="on"] .goog-menuitem:hover {
    background-color: ${PALETTE.bgHover} !important;
  }
  html[data-wd-dark="on"] .goog-menuseparator {
    border-top-color: ${PALETTE.border} !important;
  }

  /* 編集エリア・ワークスペース背景 */
  html[data-wd-dark="on"] #docs-editor-container,
  html[data-wd-dark="on"] #docs-editor,
  html[data-wd-dark="on"] .kix-appview-editor,
  html[data-wd-dark="on"] #workspace-container {
    background-color: ${PALETTE.bgBase} !important;
  }
}
`;

  const SHEETS_CSS = `
@media screen {
  /* 数式バー・名前ボックス・要約ボタン（外側テーブル・ラッパー含む） */
  html[data-wd-dark="on"] #formula-bar,
  html[data-wd-dark="on"] #formula-bar-wrapper,
  html[data-wd-dark="on"] #formula-bar-container,
  html[data-wd-dark="on"] #formula-bar-name-box-wrapper,
  html[data-wd-dark="on"] .formula-bar-with-name-box-wrapper,
  html[data-wd-dark="on"] .FormulaBarContainerFormulaBarWrapperWithSummarizeButton,
  html[data-wd-dark="on"] .FormulaBarContainerSummarizeButtonRight,
  html[data-wd-dark="on"] .formula-bar-separator-container,
  html[data-wd-dark="on"] .name-box-menu-separator-container,
  html[data-wd-dark="on"] #formula-bar-dragger,
  html[data-wd-dark="on"] .waffle-formula-bar,
  html[data-wd-dark="on"] .formula-bar-container,
  html[data-wd-dark="on"] #docs-chrome table,
  html[data-wd-dark="on"] #docs-chrome tr,
  html[data-wd-dark="on"] #docs-chrome td,
  html[data-wd-dark="on"] #t-formula-bar-input-container,
  html[data-wd-dark="on"] .formula-bar-separator,
  html[data-wd-dark="on"] #t-name-box-wrapper,
  html[data-wd-dark="on"] #t-name-box-wrapper > div,
  html[data-wd-dark="on"] #t-name-box,
  html[data-wd-dark="on"] #t-name-box-dropdown,
  html[data-wd-dark="on"] .waffle-name-box-container,
  html[data-wd-dark="on"] .waffle-name-box-menu-button,
  html[data-wd-dark="on"] .cell-input,
  html[data-wd-dark="on"] .waffle-name-box {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
    box-shadow: none !important;
  }
  html[data-wd-dark="on"] .FormulaBarContainerGeminiSummarizeButton,
  html[data-wd-dark="on"] .FormulaBarContainerGeminiSummarize {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border: 1px solid ${PALETTE.border} !important;
    box-shadow: none !important;
  }
  html[data-wd-dark="on"] .FormulaBarContainerGeminiSummarizeButton:hover {
    background-color: ${PALETTE.bgHover} !important;
  }
  html[data-wd-dark="on"] #t-name-box-wrapper *,
  html[data-wd-dark="on"] .waffle-name-box-container *,
  html[data-wd-dark="on"] #formula-bar-name-box-wrapper * {
    border-color: ${PALETTE.border} !important;
    box-shadow: none !important;
  }
  html[data-wd-dark="on"] #t-name-box-wrapper input {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] #t-name-box-wrapper [role="button"],
  html[data-wd-dark="on"] #t-name-box-wrapper button {
    background-color: transparent !important;
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] #t-formula-bar-input,
  html[data-wd-dark="on"] .cell-input[contenteditable="true"] {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    caret-color: ${PALETTE.textPrimary} !important;
  }

  /* セルのメモ（ノート）・コメント吹き出し */
  html[data-wd-dark="on"] .cell-note-content,
  html[data-wd-dark="on"] .waffle-note-editor,
  html[data-wd-dark="on"] .waffle-note-editor-container,
  html[data-wd-dark="on"] .waffle-cell-note,
  html[data-wd-dark="on"] .cell-comment,
  html[data-wd-dark="on"] .waffle-note-editor textarea,
  html[data-wd-dark="on"] .cell-note-content textarea {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.55) !important;
  }

  /* グリッド周囲・スクロールバー余白・シートタブバー */
  html[data-wd-dark="on"] #waffle-grid-container,
  html[data-wd-dark="on"] .grid-container,
  html[data-wd-dark="on"] .waffle-borderless-embedded-grid-container,
  html[data-wd-dark="on"] .native-scrollbar,
  html[data-wd-dark="on"] .native-scrollbar-ltr,
  html[data-wd-dark="on"] .native-scrollbar-y,
  html[data-wd-dark="on"] .native-scrollbar-x,
  html[data-wd-dark="on"] .grid-shim-end-ltr,
  html[data-wd-dark="on"] .grid-shim-end-rtl,
  html[data-wd-dark="on"] .grid-shim-bottom,
  html[data-wd-dark="on"] .grid-bottom-bar,
  html[data-wd-dark="on"] .docs-sheet-container,
  html[data-wd-dark="on"] .docs-sheet-container-bar {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
    color-scheme: dark !important;
  }
  html[data-wd-dark="on"] .native-scrollbar,
  html[data-wd-dark="on"] .native-scrollbar > div {
    background-color: ${PALETTE.bgBase} !important;
    color-scheme: dark !important;
  }
  html[data-wd-dark="on"] .native-scrollbar::-webkit-scrollbar,
  html[data-wd-dark="on"] .native-scrollbar::-webkit-scrollbar-track,
  html[data-wd-dark="on"] .native-scrollbar::-webkit-scrollbar-corner {
    background-color: ${PALETTE.bgBase} !important;
  }
  html[data-wd-dark="on"] .native-scrollbar::-webkit-scrollbar-thumb {
    background-color: #3c4049 !important;
  }
  html[data-wd-dark="on"] .docs-sheet-tab {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textSecondary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .docs-sheet-active-tab {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.accent} !important;
  }
  html[data-wd-dark="on"] .docs-sheet-tab-name {
    color: inherit !important;
  }

  /* 右サイドバー（条件付き書式・グラフエディタ・ピボット等） */
  html[data-wd-dark="on"] .waffle-sidebar-container,
  html[data-wd-dark="on"] .waffle-sidebar-content,
  html[data-wd-dark="on"] .waffle-sidebar-title {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .waffle-sidebar-container input,
  html[data-wd-dark="on"] .waffle-sidebar-container select,
  html[data-wd-dark="on"] .waffle-sidebar-container textarea {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
}
`;

  const DOCS_CSS = `
@media screen {
  /* 左アウトラインパネル・折りたたみ丸ボタン */
  html[data-wd-dark="on"] .kix-outlines-widget,
  html[data-wd-dark="on"] .navigation-widget,
  html[data-wd-dark="on"] .navigation-widget-content,
  html[data-wd-dark="on"] .left-sidebar-container,
  html[data-wd-dark="on"] .left-sidebar-container-content {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .left-sidebar-container button,
  html[data-wd-dark="on"] .left-sidebar-container [role="button"],
  html[data-wd-dark="on"] .outline-refresh-collapsed-button,
  html[data-wd-dark="on"] .navigation-widget-hat-close-button {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .navigation-item-content,
  html[data-wd-dark="on"] .navigation-widget-header {
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .navigation-item:hover {
    background-color: ${PALETTE.bgHover} !important;
  }
  /* Canvas ページの影と枠をダーク背景になじませる */
  html[data-wd-dark="on"] .kix-page-paginated {
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.55) !important;
    border: 1px solid ${PALETTE.border} !important;
  }
  /* ページレス／キャンバス背景のチラつき防止 */
  html[data-wd-dark="on"] .kix-canvas-tile-content {
    background-color: ${PALETTE.bgBase} !important;
  }
}
`;

  const SLIDES_CSS = `
@media screen {
  /* スライドショーボタン */
  html[data-wd-dark="on"] #punch-start-presentation-left,
  html[data-wd-dark="on"] #punch-start-presentation-right,
  html[data-wd-dark="on"] .punch-start-presentation-container,
  html[data-wd-dark="on"] #punch-start-presentation-container {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }

  /* 左フィルムストリップ・下部バー・スピーカーノート・最下端バー */
  html[data-wd-dark="on"] #filmstrip,
  html[data-wd-dark="on"] .punch-filmstrip,
  html[data-wd-dark="on"] .punch-filmstrip-scroll,
  html[data-wd-dark="on"] .punch-filmstrip-controls,
  html[data-wd-dark="on"] #filmstrip-controls,
  html[data-wd-dark="on"] #speakernotes-workspace,
  html[data-wd-dark="on"] #speakernotes-dragger,
  html[data-wd-dark="on"] .punch-speakernotes-dragger,
  html[data-wd-dark="on"] #speakernotes,
  html[data-wd-dark="on"] .punch-viewer-speakernotes-text-body,
  html[data-wd-dark="on"] .punch-viewer-speakernotes-panel,
  html[data-wd-dark="on"] #punch-bottom-bar,
  html[data-wd-dark="on"] .punch-theme-sidebar,
  html[data-wd-dark="on"] .punch-sidebar-panel {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .punch-filmstrip-thumbnail-background,
  html[data-wd-dark="on"] .punch-filmstrip-thumbnail {
    background-color: ${PALETTE.bgBase} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .punch-filmstrip-controls svg,
  html[data-wd-dark="on"] #filmstrip-controls svg,
  html[data-wd-dark="on"] .punch-filmstrip-controls .docs-icon-img {
    filter: brightness(0) invert(0.85) !important;
  }
  html[data-wd-dark="on"] .punch-filmstrip-thumbnail-pagenumber {
    color: ${PALETTE.textSecondary} !important;
  }
  html[data-wd-dark="on"] .punch-viewer-speakernotes-text-body-scrollable,
  html[data-wd-dark="on"] #speakernotes svg text {
    color: ${PALETTE.textPrimary} !important;
    fill: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] #workspace {
    background-color: ${PALETTE.bgBase} !important;
  }
  html[data-wd-dark="on"] .punch-viewer-svgpage-svgcontainer {
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6) !important;
  }
}
`;

  const GMAIL_CSS = `
@media screen {
  /* Gmail 全体シェル・ヘッダー・左ナビ・右サイドパネル */
  html[data-wd-dark="on"] body,
  html[data-wd-dark="on"] .wl,
  html[data-wd-dark="on"] .bkK,
  html[data-wd-dark="on"] .nH,
  html[data-wd-dark="on"] .aeN,
  html[data-wd-dark="on"] .aqn,
  html[data-wd-dark="on"] .bAw,
  html[data-wd-dark="on"] header[role="banner"],
  html[data-wd-dark="on"] [role="navigation"],
  html[data-wd-dark="on"] [role="complementary"] {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textPrimary} !important;
  }

  /* 検索バー */
  html[data-wd-dark="on"] form[role="search"],
  html[data-wd-dark="on"] form[role="search"] input,
  html[data-wd-dark="on"] [role="search"] input {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] form[role="search"] input::placeholder {
    color: ${PALETTE.textSecondary} !important;
  }

  /* 作成ボタン（アイコンも明るく） */
  html[data-wd-dark="on"] [role="button"][gh="cm"],
  html[data-wd-dark="on"] .T-I-KE {
    background-color: #2b3c54 !important;
    color: #e8f0fe !important;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35) !important;
  }
  html[data-wd-dark="on"] [role="button"][gh="cm"]::before,
  html[data-wd-dark="on"] .T-I-KE::before,
  html[data-wd-dark="on"] [role="button"][gh="cm"] svg,
  html[data-wd-dark="on"] .T-I-KE svg {
    filter: brightness(0) invert(0.92) !important;
  }

  /* メイン領域・受信トレイ一覧 */
  html[data-wd-dark="on"] [role="main"],
  html[data-wd-dark="on"] .AO,
  html[data-wd-dark="on"] .Tm,
  html[data-wd-dark="on"] .aeF,
  html[data-wd-dark="on"] .Cp,
  html[data-wd-dark="on"] table[role="grid"] {
    background-color: ${PALETTE.bgBase} !important;
    color: ${PALETTE.textPrimary} !important;
  }

  /* 既読スレッド行 */
  html[data-wd-dark="on"] tr.zA.yO {
    background-color: #191b1f !important;
    color: ${PALETTE.textSecondary} !important;
    box-shadow: inset 0 -1px 0 ${PALETTE.border} !important;
  }
  /* 未読スレッド行（少し明るくして既読と一目で区別） */
  html[data-wd-dark="on"] tr.zA.zE {
    background-color: #22252b !important;
    color: ${PALETTE.textPrimary} !important;
    box-shadow: inset 0 -1px 0 ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] tr.zA:hover {
    background-color: ${PALETTE.bgHover} !important;
  }
  html[data-wd-dark="on"] tr.zA.x7 {
    background-color: ${PALETTE.bgSelected} !important;
  }
  html[data-wd-dark="on"] tr.zA span,
  html[data-wd-dark="on"] tr.zA .y2,
  html[data-wd-dark="on"] tr.zA .bog {
    color: inherit !important;
  }

  /* カテゴリタブ（メイン・プロモーション・ソーシャル等） */
  html[data-wd-dark="on"] .aKh,
  html[data-wd-dark="on"] [role="tablist"],
  html[data-wd-dark="on"] [role="tab"] {
    background-color: ${PALETTE.bgSurface} !important;
    color: ${PALETTE.textSecondary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] [role="tab"][aria-selected="true"] {
    color: ${PALETTE.accent} !important;
  }

  /* 左メニューのリンク・ラベル */
  html[data-wd-dark="on"] [role="navigation"] a,
  html[data-wd-dark="on"] [role="navigation"] span,
  html[data-wd-dark="on"] .TO .nU > .n0,
  html[data-wd-dark="on"] .TN .nU > .n0 {
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .aim .ain,
  html[data-wd-dark="on"] .TO.nZ {
    background-color: ${PALETTE.bgSelected} !important;
  }
  html[data-wd-dark="on"] .TO:hover {
    background-color: ${PALETTE.bgHover} !important;
  }

  /* メール詳細・件名・ヘッダー・本文・折りたたみスレッド・ラベルチップ */
  html[data-wd-dark="on"] .h7,
  html[data-wd-dark="on"] .adn,
  html[data-wd-dark="on"] .gs,
  html[data-wd-dark="on"] .gE,
  html[data-wd-dark="on"] .ha,
  html[data-wd-dark="on"] .hP,
  html[data-wd-dark="on"] .gD,
  html[data-wd-dark="on"] .go,
  html[data-wd-dark="on"] .g3,
  html[data-wd-dark="on"] .iA,
  html[data-wd-dark="on"] .kv,
  html[data-wd-dark="on"] .kQ,
  html[data-wd-dark="on"] .ii.gt,
  html[data-wd-dark="on"] .a3s {
    background-color: ${PALETTE.bgBase} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  /* 折りたたみスレッドのプレビュー文・件数丸バッジ・ラベルチップ */
  html[data-wd-dark="on"] .iA.g6,
  html[data-wd-dark="on"] .kv .g2 {
    color: ${PALETTE.textSecondary} !important;
  }
  html[data-wd-dark="on"] .adx,
  html[data-wd-dark="on"] .hN,
  html[data-wd-dark="on"] .hO {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  /* 下部の「全員に返信 / 返信 / 転送」バー */
  html[data-wd-dark="on"] .amn,
  html[data-wd-dark="on"] .nr,
  html[data-wd-dark="on"] .bkH,
  html[data-wd-dark="on"] .bkI,
  html[data-wd-dark="on"] .bkG,
  html[data-wd-dark="on"] .ams {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .ams:hover {
    background-color: ${PALETTE.bgHover} !important;
  }
  html[data-wd-dark="on"] .ams::before,
  html[data-wd-dark="on"] .amn svg,
  html[data-wd-dark="on"] .ade svg,
  html[data-wd-dark="on"] .adF svg,
  html[data-wd-dark="on"] .hB,
  html[data-wd-dark="on"] .hA,
  html[data-wd-dark="on"] .T-KT::before {
    filter: brightness(0) invert(0.85) !important;
  }

  html[data-wd-dark="on"] .a3s a,
  html[data-wd-dark="on"] [role="main"] a {
    color: ${PALETTE.accent} !important;
  }
  /* 引用文・省略展開の「...」ボタン */
  html[data-wd-dark="on"] .gmail_quote,
  html[data-wd-dark="on"] blockquote {
    color: ${PALETTE.textSecondary} !important;
    border-left-color: #4a505c !important;
  }
  html[data-wd-dark="on"] .ajR {
    background-color: ${PALETTE.bgElevated} !important;
    border-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] .ajR img,
  html[data-wd-dark="on"] .ajT {
    background-color: transparent !important;
    filter: brightness(0) invert(0.85) !important;
  }

  /* メール作成ウィンドウ・返信カード（外枠の白ラッパー含む） */
  html[data-wd-dark="on"] [role="dialog"],
  html[data-wd-dark="on"] .AD,
  html[data-wd-dark="on"] .M9,
  html[data-wd-dark="on"] .aoP,
  html[data-wd-dark="on"] .aO7,
  html[data-wd-dark="on"] .iN,
  html[data-wd-dark="on"] .Ar.Au,
  html[data-wd-dark="on"] .ip.iq,
  html[data-wd-dark="on"] .gA.gt,
  html[data-wd-dark="on"] .gB,
  html[data-wd-dark="on"] .adB,
  html[data-wd-dark="on"] .et,
  html[data-wd-dark="on"] .aC3,
  html[data-wd-dark="on"] .aC2,
  html[data-wd-dark="on"] .HE,
  html[data-wd-dark="on"] .HM,
  html[data-wd-dark="on"] .aSt,
  html[data-wd-dark="on"] .aX,
  html[data-wd-dark="on"] .az6,
  html[data-wd-dark="on"] .wO.nr,
  html[data-wd-dark="on"] .Ap,
  html[data-wd-dark="on"] .Am.Al.editable,
  html[data-wd-dark="on"] [role="textbox"][contenteditable="true"],
  html[data-wd-dark="on"] .aoD,
  html[data-wd-dark="on"] .az9,
  html[data-wd-dark="on"] .aoI,
  html[data-wd-dark="on"] .aDh,
  html[data-wd-dark="on"] .btC,
  html[data-wd-dark="on"] .gU {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
    caret-color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .M9,
  html[data-wd-dark="on"] .ip.iq {
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.45) !important;
    border: 1px solid ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] [role="dialog"] input,
  html[data-wd-dark="on"] [role="dialog"] textarea,
  html[data-wd-dark="on"] .M9 input,
  html[data-wd-dark="on"] .M9 textarea {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
  }
  /* 返信・作成欄の送信ボタン・下部ツールバーアイコン（背景付き親コンテナにはfilterをかけない） */
  html[data-wd-dark="on"] .btC .T-I-atl,
  html[data-wd-dark="on"] .T-I.J-J5-Ji.aoO {
    background-color: #2b4c7e !important;
    color: #e8f0fe !important;
    border-color: #3d649e !important;
  }
  html[data-wd-dark="on"] .btC .aaA,
  html[data-wd-dark="on"] .btC .og,
  html[data-wd-dark="on"] .btC .wG .J-Z-I-J6-H,
  html[data-wd-dark="on"] .btC .a8X [role="button"]::before,
  html[data-wd-dark="on"] .btC .a8X .aaA,
  html[data-wd-dark="on"] .btC svg,
  html[data-wd-dark="on"] .aDh .aaA,
  html[data-wd-dark="on"] .aDh .og,
  html[data-wd-dark="on"] .aDh svg,
  html[data-wd-dark="on"] .gU .aaA,
  html[data-wd-dark="on"] .gU .og,
  html[data-wd-dark="on"] .gU svg,
  html[data-wd-dark="on"] .M9 .gK .J-JN-M-I-Jm,
  html[data-wd-dark="on"] .M9 .J-JN-M-I-JG {
    background-color: transparent !important;
    filter: brightness(0) invert(0.86) !important;
  }

  /* メニュー・ドロップダウン・ツールバー */
  html[data-wd-dark="on"] [role="menu"],
  html[data-wd-dark="on"] [role="listbox"],
  html[data-wd-dark="on"] .J-M,
  html[data-wd-dark="on"] .aBS {
    background-color: ${PALETTE.bgElevated} !important;
    color: ${PALETTE.textPrimary} !important;
    border-color: ${PALETTE.border} !important;
    box-shadow: 0 4px 18px rgba(0, 0, 0, 0.55) !important;
  }
  html[data-wd-dark="on"] [role="menu"] *,
  html[data-wd-dark="on"] [role="listbox"] *,
  html[data-wd-dark="on"] .J-M *,
  html[data-wd-dark="on"] .J-N,
  html[data-wd-dark="on"] .J-N-Jz,
  html[data-wd-dark="on"] [role="menuitem"],
  html[data-wd-dark="on"] [role="menuitemcheckbox"],
  html[data-wd-dark="on"] [role="menuitemradio"],
  html[data-wd-dark="on"] [role="option"] {
    color: ${PALETTE.textPrimary} !important;
  }
  html[data-wd-dark="on"] .J-N-JE,
  html[data-wd-dark="on"] [role="menuitem"][aria-disabled="true"] {
    opacity: 0.45 !important;
  }
  html[data-wd-dark="on"] .J-Kh,
  html[data-wd-dark="on"] [role="menu"] [role="separator"],
  html[data-wd-dark="on"] .J-M hr {
    border-color: ${PALETTE.border} !important;
    border-top-color: ${PALETTE.border} !important;
    background-color: ${PALETTE.border} !important;
  }
  html[data-wd-dark="on"] [role="menuitem"]:hover,
  html[data-wd-dark="on"] [role="menuitemcheckbox"]:hover,
  html[data-wd-dark="on"] [role="menuitemradio"]:hover,
  html[data-wd-dark="on"] [role="option"]:hover,
  html[data-wd-dark="on"] .J-N-JT {
    background-color: ${PALETTE.bgHover} !important;
  }
  html[data-wd-dark="on"] [role="menu"] .J-N-JX,
  html[data-wd-dark="on"] [role="menu"] .J-N-Jz::before,
  html[data-wd-dark="on"] [role="menu"] svg,
  html[data-wd-dark="on"] .J-M .J-N-JX,
  html[data-wd-dark="on"] .J-M .J-N-Jz::before,
  html[data-wd-dark="on"] .J-M svg {
    background-color: transparent !important;
    filter: brightness(0) invert(0.88) !important;
    opacity: 0.92 !important;
  }
  html[data-wd-dark="on"] [role="menu"] .J-N-JX::before,
  html[data-wd-dark="on"] [role="menu"] .J-N-JX::after,
  html[data-wd-dark="on"] .J-M .J-N-JX::before,
  html[data-wd-dark="on"] .J-M .J-N-JX::after {
    background-color: transparent !important;
    filter: none !important;
    opacity: 1 !important;
  }

  /* アイコン類（背景付きコンテナを避け、アイコン本体のみ明色化） */
  html[data-wd-dark="on"] .asf,
  html[data-wd-dark="on"] .ar8,
  html[data-wd-dark="on"] .ar9,
  html[data-wd-dark="on"] .ase,
  html[data-wd-dark="on"] .asb,
  html[data-wd-dark="on"] .T-I-ax7 .T-I-J3,
  html[data-wd-dark="on"] header[role="banner"] svg,
  html[data-wd-dark="on"] [role="navigation"] .qj,
  html[data-wd-dark="on"] [role="navigation"] .n6 .J-Ke::before,
  html[data-wd-dark="on"] [role="navigation"] .aAu,
  html[data-wd-dark="on"] [role="navigation"] .CL::before,
  html[data-wd-dark="on"] [role="navigation"] .CJ::before,
  html[data-wd-dark="on"] [role="navigation"] svg,
  html[data-wd-dark="on"] .G-Ni .T-I-J3,
  html[data-wd-dark="on"] .G-asx,
  html[data-wd-dark="on"] .amI,
  html[data-wd-dark="on"] .amJ,
  html[data-wd-dark="on"] .adj,
  html[data-wd-dark="on"] .amF,
  html[data-wd-dark="on"] .hk img,
  html[data-wd-dark="on"] .hk svg,
  html[data-wd-dark="on"] .gK .T-I-J3,
  html[data-wd-dark="on"] .gK img,
  html[data-wd-dark="on"] .gK svg,
  html[data-wd-dark="on"] .ac2::before,
  html[data-wd-dark="on"] tr.zA .oZ-x3::before {
    background-color: transparent !important;
    filter: brightness(0) invert(0.86) !important;
  }
  html[data-wd-dark="on"] [role="navigation"] .aAu::before,
  html[data-wd-dark="on"] [role="navigation"] .aAu::after {
    background-color: transparent !important;
    filter: none !important;
    opacity: 1 !important;
  }

  /* メール行＆ツールバーのチェックボックス（未選択・選択済みともに本体1回反転） */
  html[data-wd-dark="on"] tr.zA .oZ-jc.T-Jo,
  html[data-wd-dark="on"] .G-tF .T-Jo,
  html[data-wd-dark="on"] tr.zA [role="checkbox"],
  html[data-wd-dark="on"] .G-tF [role="checkbox"] {
    background-color: transparent !important;
    filter: brightness(0) invert(0.88) !important;
    opacity: 0.9 !important;
  }
  html[data-wd-dark="on"] tr.zA .oZ-jc.T-Jo::before,
  html[data-wd-dark="on"] tr.zA .oZ-jc.T-Jo::after,
  html[data-wd-dark="on"] .G-tF .T-Jo::before,
  html[data-wd-dark="on"] .G-tF .T-Jo::after,
  html[data-wd-dark="on"] tr.zA [role="checkbox"]::before,
  html[data-wd-dark="on"] tr.zA [role="checkbox"]::after,
  html[data-wd-dark="on"] .G-tF [role="checkbox"]::before,
  html[data-wd-dark="on"] .G-tF [role="checkbox"]::after {
    background-color: transparent !important;
    filter: none !important;
    opacity: 1 !important;
  }

  /* 受信トレイ行のホバーアクション（アーカイブ・ゴミ箱・未読/既読・スヌーズ：本体にアイコン画像があるため本体を1回反転） */
  html[data-wd-dark="on"] tr.zA ul.bqY li.bqX,
  html[data-wd-dark="on"] tr.zA .bqX {
    background-color: transparent !important;
    filter: brightness(0) invert(0.90) !important;
    opacity: 0.88 !important;
  }
  html[data-wd-dark="on"] tr.zA ul.bqY li.bqX::before,
  html[data-wd-dark="on"] tr.zA ul.bqY li.bqX::after,
  html[data-wd-dark="on"] tr.zA .bqX::before,
  html[data-wd-dark="on"] tr.zA .bqX::after {
    background-color: transparent !important;
    filter: none !important;
    opacity: 1 !important;
  }
  html[data-wd-dark="on"] tr.zA ul.bqY li.bqX:hover,
  html[data-wd-dark="on"] tr.zA .bqX:hover {
    background-color: rgba(0, 0, 0, 0.14) !important;
    border-radius: 50% !important;
    filter: brightness(0) invert(1) !important;
    opacity: 1 !important;
  }
  html[data-wd-dark="on"] tr.zA ul.bqY li.bqX:hover::before,
  html[data-wd-dark="on"] tr.zA ul.bqY li.bqX:hover::after,
  html[data-wd-dark="on"] tr.zA .bqX:hover::before,
  html[data-wd-dark="on"] tr.zA .bqX:hover::after {
    background-color: transparent !important;
    filter: none !important;
    opacity: 1 !important;
  }

  /* 画像・ロゴ・動画は原色維持 */
  html[data-wd-dark="on"] .a3s img,
  html[data-wd-dark="on"] .a3s picture,
  html[data-wd-dark="on"] .a3s video {
    filter: none !important;
  }
}
`;

  function injectStyles() {
    let css = COMMON_CSS;
    if (service === 'sheets') css += DOCS_SUITE_SHARED_CSS + SHEETS_CSS;
    else if (service === 'docs') css += DOCS_SUITE_SHARED_CSS + DOCS_CSS;
    else if (service === 'slides') css += DOCS_SUITE_SHARED_CSS + SLIDES_CSS;
    else if (service === 'gmail') css += GMAIL_CSS;

    if (typeof GM_addStyle === 'function') {
      GM_addStyle(css);
    } else {
      const style = document.createElement('style');
      style.id = 'wd-injected-style';
      style.textContent = css;
      (document.head || document.documentElement).appendChild(style);
    }
  }

  // =========================================================================
  // 7. DOM 色補正（Gmail HTMLメール本文 & Google スライド本体 SVG）
  // =========================================================================

  function applyGmailBodyDark(enabled) {
    const containers = document.querySelectorAll('.a3s, .ii.gt');
    for (const container of containers) {
      const nodes = container.querySelectorAll('*');
      for (const el of nodes) {
        const tag = el.tagName;
        if (tag === 'IMG' || tag === 'VIDEO' || tag === 'PICTURE' || tag === 'SVG' || tag === 'CANVAS') {
          continue;
        }
        if (enabled) {
          // 背景色（インライン style または bgcolor 属性）
          const origBg = el.getAttribute('data-wd-orig-bg');
          const rawBg =
            origBg !== null
              ? origBg || el.getAttribute('data-wd-orig-bgcolor') || ''
              : el.style.backgroundColor || el.getAttribute('bgcolor') || '';
          if (rawBg) {
            if (origBg === null) {
              el.setAttribute('data-wd-orig-bg', el.style.backgroundColor || '');
              if (el.hasAttribute('bgcolor')) {
                el.setAttribute('data-wd-orig-bgcolor', el.getAttribute('bgcolor') || '');
              }
            }
            const nextBg = transformColor(rawBg, 'fill');
            if (nextBg !== rawBg) {
              el.style.setProperty('background-color', nextBg, 'important');
              if (el.hasAttribute('bgcolor')) el.removeAttribute('bgcolor');
            }
          }

          // 文字色（インライン style または font[color] 属性）
          const origColor = el.getAttribute('data-wd-orig-color');
          const rawColor =
            origColor !== null
              ? origColor || el.getAttribute('data-wd-orig-attr-color') || ''
              : el.style.color || el.getAttribute('color') || '';
          if (rawColor) {
            if (origColor === null) {
              el.setAttribute('data-wd-orig-color', el.style.color || '');
              if (el.hasAttribute('color')) {
                el.setAttribute('data-wd-orig-attr-color', el.getAttribute('color') || '');
              }
            }
            const nextColor = transformColor(rawColor, 'text');
            if (nextColor !== rawColor) {
              el.style.setProperty('color', nextColor, 'important');
              if (el.hasAttribute('color')) el.removeAttribute('color');
            }
          }

          // 枠線色
          const origBorder = el.getAttribute('data-wd-orig-border');
          const rawBorder = origBorder !== null ? origBorder : el.style.borderColor;
          if (rawBorder) {
            if (origBorder === null) {
              el.setAttribute('data-wd-orig-border', el.style.borderColor || '');
            }
            const nextBorder = transformColor(rawBorder, 'border');
            if (nextBorder !== rawBorder) {
              el.style.setProperty('border-color', nextBorder, 'important');
            }
          }
        } else {
          if (el.hasAttribute('data-wd-orig-bg')) {
            const v = el.getAttribute('data-wd-orig-bg');
            if (v) el.style.backgroundColor = v;
            else el.style.removeProperty('background-color');
            el.removeAttribute('data-wd-orig-bg');
          }
          if (el.hasAttribute('data-wd-orig-bgcolor')) {
            el.setAttribute('bgcolor', el.getAttribute('data-wd-orig-bgcolor') || '');
            el.removeAttribute('data-wd-orig-bgcolor');
          }
          if (el.hasAttribute('data-wd-orig-color')) {
            const v = el.getAttribute('data-wd-orig-color');
            if (v) el.style.color = v;
            else el.style.removeProperty('color');
            el.removeAttribute('data-wd-orig-color');
          }
          if (el.hasAttribute('data-wd-orig-attr-color')) {
            el.setAttribute('color', el.getAttribute('data-wd-orig-attr-color') || '');
            el.removeAttribute('data-wd-orig-attr-color');
          }
          if (el.hasAttribute('data-wd-orig-border')) {
            const v = el.getAttribute('data-wd-orig-border');
            if (v) el.style.borderColor = v;
            else el.style.removeProperty('border-color');
            el.removeAttribute('data-wd-orig-border');
          }
        }
      }
    }
  }

  function applySlidesSvgDark(enabled) {
    const svgs = document.querySelectorAll(
      '#workspace svg, .punch-viewer-svgpage svg, #filmstrip svg, .punch-filmstrip svg, .punch-filmstrip-thumbnail-svg svg'
    );
    for (const svg of svgs) {
      const elements = svg.querySelectorAll('path, rect, polygon, circle, ellipse, line, polyline, text, tspan');
      for (const el of elements) {
        const tag = el.tagName.toLowerCase();
        const isTextNode =
          tag === 'text' ||
          tag === 'tspan' ||
          Boolean(el.closest('g[id*="paragraph"], g[class*="text"], .sketchy-text-content-text'));

        if (enabled) {
          const origFill = el.getAttribute('data-wd-orig-fill');
          const rawFill =
            origFill !== null
              ? origFill || el.getAttribute('data-wd-orig-style-fill') || ''
              : el.getAttribute('fill') || el.style.fill || '';
          if (rawFill && rawFill !== 'none' && !rawFill.startsWith('url(')) {
            if (origFill === null) {
              el.setAttribute('data-wd-orig-fill', el.getAttribute('fill') || '');
              el.setAttribute('data-wd-orig-style-fill', el.style.fill || '');
            }
            const nextFill = transformColor(rawFill, isTextNode ? 'text' : 'fill');
            if (nextFill !== rawFill) {
              el.style.setProperty('fill', nextFill, 'important');
            }
          }

          const origStroke = el.getAttribute('data-wd-orig-stroke');
          const rawStroke =
            origStroke !== null
              ? origStroke || el.getAttribute('data-wd-orig-style-stroke') || ''
              : el.getAttribute('stroke') || el.style.stroke || '';
          if (rawStroke && rawStroke !== 'none' && !rawStroke.startsWith('url(')) {
            if (origStroke === null) {
              el.setAttribute('data-wd-orig-stroke', el.getAttribute('stroke') || '');
              el.setAttribute('data-wd-orig-style-stroke', el.style.stroke || '');
            }
            const nextStroke = transformColor(rawStroke, 'stroke');
            if (nextStroke !== rawStroke) {
              el.style.setProperty('stroke', nextStroke, 'important');
            }
          }
        } else {
          if (el.hasAttribute('data-wd-orig-fill')) {
            const sf = el.getAttribute('data-wd-orig-style-fill');
            if (sf) el.style.fill = sf;
            else el.style.removeProperty('fill');
            el.removeAttribute('data-wd-orig-fill');
            el.removeAttribute('data-wd-orig-style-fill');
          }
          if (el.hasAttribute('data-wd-orig-stroke')) {
            const ss = el.getAttribute('data-wd-orig-style-stroke');
            if (ss) el.style.stroke = ss;
            else el.style.removeProperty('stroke');
            el.removeAttribute('data-wd-orig-stroke');
            el.removeAttribute('data-wd-orig-style-stroke');
          }
        }
      }
    }
  }

  /**
   * 難読化クラス名の GM3 白UI（ツールバー内ボタン・フローティングバー・Gmail要約カード＆返信バー等）を補正
   */
  function applyLightChromePatch(enabled) {
    if (!enabled) {
      const patched = document.querySelectorAll(
        '[data-wd-orig-ui-bg], [data-wd-orig-ui-color], [data-wd-orig-ui-filter]'
      );
      for (const el of patched) {
        if (el.hasAttribute('data-wd-orig-ui-bg')) {
          const v = el.getAttribute('data-wd-orig-ui-bg');
          if (v) el.style.backgroundColor = v;
          else el.style.removeProperty('background-color');
          el.removeAttribute('data-wd-orig-ui-bg');
        }
        if (el.hasAttribute('data-wd-orig-ui-color')) {
          const v = el.getAttribute('data-wd-orig-ui-color');
          if (v) el.style.color = v;
          else el.style.removeProperty('color');
          el.removeAttribute('data-wd-orig-ui-color');
        }
        if (el.hasAttribute('data-wd-orig-ui-filter')) {
          const v = el.getAttribute('data-wd-orig-ui-filter');
          if (v) el.style.filter = v;
          else el.style.removeProperty('filter');
          el.removeAttribute('data-wd-orig-ui-filter');
        }
      }
      return;
    }

    const skipSelector =
      'canvas, svg, img, video, picture, .docs-material-colorpalette, .docs-material-colorpalette *, .goog-palette, .goog-palette *, .goog-colormenubutton-indicator, [class*="color-indicator"], [class*="swatch"], #kix-ruler, #kix-ruler *, #kix-vertical-ruler-container, #kix-vertical-ruler-container *, .kix-vertical-ruler-container, .kix-vertical-ruler-container *, #sketchy-horizontal-ruler, #sketchy-horizontal-ruler *, #sketchy-vertical-ruler, #sketchy-vertical-ruler *, .docs-horizontal-ruler, .docs-horizontal-ruler *, .docs-vertical-ruler, .docs-vertical-ruler *, .punch-viewer-svgpage, .punch-viewer-svgpage *, #wd-toast, #wd-sheet-row-highlight, #wd-sheet-col-highlight';

    function brightenDescendants(root) {
      const targets = [
        root,
        ...root.querySelectorAll(
          'span, div, p, li, a, label, button, [role="button"], h1, h2, h3, h4, strong, b, small'
        ),
      ];
      for (const node of targets) {
        if (node.hasAttribute('data-wd-orig-ui-color')) continue;
        if (node.matches(skipSelector)) continue;
        if (service === 'gmail' && node.closest('.a3s')) continue;

        const ncs = window.getComputedStyle(node);
        // 濃い有彩色ボタン（リマインダー設定など）の内部は元の配色を維持
        const bgParsed = parseCssColor(ncs.backgroundColor);
        if (bgParsed && bgParsed.a > 0.5) {
          const bgHsl = rgbToHsl(bgParsed.r, bgParsed.g, bgParsed.b);
          if (bgHsl.s > 0.25 && bgHsl.l < 0.78) continue;
        }

        const cParsed = parseCssColor(ncs.color);
        if (!cParsed || cParsed.a === 0) continue;
        const cHsl = rgbToHsl(cParsed.r, cParsed.g, cParsed.b);
        if (cHsl.s <= 0.18 && cHsl.l <= 0.48) {
          node.setAttribute('data-wd-orig-ui-color', node.style.color || '');
          node.style.setProperty('color', PALETTE.textPrimary, 'important');
        } else if (cHsl.s > 0.18 && cHsl.l < 0.50) {
          node.setAttribute('data-wd-orig-ui-color', node.style.color || '');
          node.style.setProperty('color', transformColor(ncs.color, 'text'), 'important');
        }
      }

      // 単色の暗い SVG アイコンも明るくする（マルチカラーロゴは保護）
      const svgs = root.querySelectorAll('svg');
      for (const svg of svgs) {
        if (svg.hasAttribute('data-wd-orig-ui-filter')) continue;
        if (service === 'gmail' && svg.closest('.a3s')) continue;
        const scs = window.getComputedStyle(svg);
        const fills = new Set();
        for (const p of svg.querySelectorAll('path, circle, rect, polygon')) {
          const f = p.getAttribute('fill');
          if (f && f !== 'none' && f !== 'currentColor') fills.add(f.toLowerCase());
        }
        // 2色以上のカラフルアイコン（Google/PDF/Drive等）は原色維持
        if (fills.size >= 2) continue;
        const sampleColor = fills.size === 1 ? [...fills][0] : scs.fill || scs.color;
        const parsed = parseCssColor(sampleColor);
        if (parsed && parsed.a > 0.2) {
          const hsl = rgbToHsl(parsed.r, parsed.g, parsed.b);
          if (hsl.s <= 0.22 && hsl.l <= 0.48) {
            svg.setAttribute('data-wd-orig-ui-filter', svg.style.filter || '');
            svg.style.setProperty('filter', 'brightness(0) invert(0.86)', 'important');
          }
        }
      }
    }

    function patchBrightElement(el, targetBg) {
      el.setAttribute('data-wd-orig-ui-bg', el.style.backgroundColor || '');
      el.style.setProperty('background-color', targetBg, 'important');
      brightenDescendants(el);
    }

    let candidates;
    if (service === 'gmail') {
      candidates = document.querySelectorAll(
        '[role="main"] div, [role="main"] section, [role="main"] button, [role="main"] [role="button"], [role="main"] span, [role="main"] a, .M9, .M9 *, .aoP, .aoP *, .ip.iq, .ip.iq *, .gA.gt, .gA.gt *, [role="dialog"] *'
      );
    } else {
      candidates = document.querySelectorAll(
        '#docs-chrome > div, #docs-chrome table, #docs-chrome tr, #docs-chrome td, #docs-chrome button, #docs-chrome [role="button"], #docs-chrome [role="combobox"], #docs-chrome [role="listbox"], #docs-chrome [role="toolbar"] *, #formula-bar *, #formula-bar-wrapper *, #waffle-grid-container > div, #waffle-grid-container .native-scrollbar, #waffle-grid-container .native-scrollbar *, #docs-editor-container button, #docs-editor-container [role="button"], #docs-editor-container [role="toolbar"], #docs-editor-container [role="toolbar"] *, #docs-editor-container [role="region"], #docs-editor-container [role="complementary"], .companion-collapser-button-container, .companion-collapser-button-container *, .docs-companion-app-switcher-container, .docs-companion-app-switcher-container *, #t-name-box-wrapper, #t-name-box-wrapper *, .left-sidebar-container *'
      );
    }

    for (const el of candidates) {
      if (!(el instanceof Element)) continue;
      if (el.hasAttribute('data-wd-orig-ui-bg')) continue;
      if (el.matches(skipSelector)) continue;
      if (service === 'gmail' && (el.matches('.a3s') || el.closest('.a3s'))) continue;

      const cs = window.getComputedStyle(el);
      if (!isBrightSurfaceColor(cs.backgroundColor)) continue;

      const insideToolbar = service !== 'gmail' && Boolean(el.closest('#docs-toolbar-wrapper'));
      const targetBg = insideToolbar
        ? 'transparent'
        : service === 'gmail' && el.tagName === 'A'
          ? PALETTE.bgSurface
          : PALETTE.bgElevated;
      patchBrightElement(el, targetBg);
    }

    // Slides / Docs / Sheets のフローティングバー・下部チップ・セルメモ吹き出し等を補完
    if (service === 'slides' || service === 'docs' || service === 'sheets') {
      const floatingRoots = document.querySelectorAll(
        'body > div, #docs-editor-container > div, #workspace-container > div, #speakernotes-workspace, #filmstrip'
      );
      for (const root of floatingRoots) {
        if (root.matches(skipSelector) || root.id === 'docs-chrome' || root.id === 'docs-editor') continue;
        const nodes = [root, ...root.querySelectorAll('div, textarea, button, [role="button"]')];
        for (const el of nodes) {
          if (el.hasAttribute('data-wd-orig-ui-bg') || el.matches(skipSelector)) continue;
          const cs = window.getComputedStyle(el);
          if (!isBrightSurfaceColor(cs.backgroundColor)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 16 || r.height < 12) continue;
          if (r.width > window.innerWidth * 0.85 && r.height > 120) continue;
          patchBrightElement(el, PALETTE.bgElevated);
        }
      }
    }
  }

  // =========================================================================
  // 8. スプレッドシート選択行ハイライト（基本は行のみ）
  // =========================================================================

  let rowOverlayEl = null;
  let colOverlayEl = null;
  let highlightRafId = 0;

  function ensureHighlightElements() {
    if (!document.body) return false;
    if (!rowOverlayEl) {
      rowOverlayEl = document.createElement('div');
      rowOverlayEl.id = 'wd-sheet-row-highlight';
      document.body.appendChild(rowOverlayEl);
    }
    if (!colOverlayEl) {
      colOverlayEl = document.createElement('div');
      colOverlayEl.id = 'wd-sheet-col-highlight';
      document.body.appendChild(colOverlayEl);
    }
    return true;
  }

  function hideSheetHighlights() {
    if (rowOverlayEl) rowOverlayEl.style.display = 'none';
    if (colOverlayEl) colOverlayEl.style.display = 'none';
  }

  function findSheetGridRect() {
    // 最大の可視 canvas をグリッド領域として採用
    const canvases = document.querySelectorAll('#waffle-grid-container canvas, canvas');
    let bestRect = null;
    let bestArea = 0;
    for (const c of canvases) {
      const r = c.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea && r.width > 120 && r.height > 80) {
        bestArea = area;
        bestRect = r;
      }
    }
    if (bestRect) return bestRect;
    const container = document.querySelector('#waffle-grid-container, .grid-container');
    return container ? container.getBoundingClientRect() : null;
  }

  function collectSelectionBorderRects() {
    const rects = [];
    const borders = document.querySelectorAll('.active-cell-border');
    for (const el of borders) {
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) rects.push(r);
    }
    if (rects.length > 0) return rects;

    // フォールバック：selection クラス要素
    const selections = document.querySelectorAll('.selection');
    for (const el of selections) {
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 2 && r.height > 2) rects.push(r);
    }
    return rects;
  }

  function updateSheetHighlightsNow() {
    highlightRafId = 0;
    if (service !== 'sheets') return;
    if (isPrinting || (!settings.sheetRowHighlight && !settings.sheetColHighlight)) {
      hideSheetHighlights();
      return;
    }
    if (!ensureHighlightElements()) return;

    const gridRect = findSheetGridRect();
    const borderRects = collectSelectionBorderRects();
    const overlay = computeSelectionOverlay(borderRects, gridRect);

    if (!overlay) {
      hideSheetHighlights();
      return;
    }

    if (settings.sheetRowHighlight && overlay.row) {
      rowOverlayEl.style.left = `${overlay.row.left}px`;
      rowOverlayEl.style.top = `${overlay.row.top}px`;
      rowOverlayEl.style.width = `${overlay.row.width}px`;
      rowOverlayEl.style.height = `${overlay.row.height}px`;
      rowOverlayEl.style.display = 'block';
    } else {
      rowOverlayEl.style.display = 'none';
    }

    if (settings.sheetColHighlight && overlay.col) {
      colOverlayEl.style.left = `${overlay.col.left}px`;
      colOverlayEl.style.top = `${overlay.col.top}px`;
      colOverlayEl.style.width = `${overlay.col.width}px`;
      colOverlayEl.style.height = `${overlay.col.height}px`;
      colOverlayEl.style.display = 'block';
    } else {
      colOverlayEl.style.display = 'none';
    }
  }

  function scheduleSheetHighlightUpdate() {
    if (highlightRafId) return;
    highlightRafId = window.requestAnimationFrame(updateSheetHighlightsNow);
  }

  function initSheetHighlightWatcher() {
    if (service !== 'sheets') return;
    const events = ['mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'wheel', 'resize'];
    for (const ev of events) {
      window.addEventListener(ev, scheduleSheetHighlightUpdate, { passive: true, capture: true });
    }
    window.addEventListener('scroll', scheduleSheetHighlightUpdate, { passive: true, capture: true });

    const observer = new MutationObserver(() => {
      scheduleSheetHighlightUpdate();
    });
    const startObserve = () => {
      const root = document.querySelector('#waffle-grid-container') || document.body;
      if (!root) return;
      observer.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['style', 'class'],
      });
      scheduleSheetHighlightUpdate();
    };
    if (document.body) startObserve();
    else document.addEventListener('DOMContentLoaded', startObserve, { once: true });
  }

  // =========================================================================
  // 9. UI反映・再描画・メニュー・ショートカット・トースト通知
  // =========================================================================

  let toastTimer = 0;
  function showToast(message) {
    if (!document.body) return;
    let toast = document.getElementById('wd-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'wd-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.setAttribute('data-visible', 'true');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.setAttribute('data-visible', 'false');
    }, 1600);
  }

  let domScanTimer = 0;
  let isApplyingDomPass = false;
  function runDomColorPass() {
    if (isApplyingDomPass) return;
    isApplyingDomPass = true;
    try {
      const dark = isDarkActive();
      if (service === 'gmail') {
        applyGmailBodyDark(dark);
      } else if (service === 'slides') {
        applySlidesSvgDark(dark && settings.slidesContentDark);
      }
      applyLightChromePatch(dark);
    } finally {
      isApplyingDomPass = false;
    }
  }

  function scheduleDomColorPass() {
    if (domScanTimer || isApplyingDomPass) return;
    domScanTimer = window.setTimeout(() => {
      domScanTimer = 0;
      runDomColorPass();
    }, 120);
  }

  function triggerCanvasRedraw() {
    if (service === 'sheets' || service === 'docs') {
      try {
        pageWindow.dispatchEvent(new Event('resize'));
      } catch {
        // 無視
      }
    }
  }

  function applyCurrentState() {
    const root = document.documentElement;
    if (root) {
      root.setAttribute('data-wd-dark', isDarkActive() ? 'on' : 'off');
    }
    runDomColorPass();
    if (service === 'sheets') {
      scheduleSheetHighlightUpdate();
    }
    triggerCanvasRedraw();
  }

  let menuIds = [];
  function rebuildMenu() {
    if (typeof GM_registerMenuCommand !== 'function') return;
    if (typeof GM_unregisterMenuCommand === 'function') {
      for (const id of menuIds) {
        try {
          GM_unregisterMenuCommand(id);
        } catch {
          // 無視
        }
      }
    }
    menuIds = [];

    const serviceNames = {
      gmail: 'Gmail',
      sheets: 'スプレッドシート',
      docs: 'ドキュメント',
      slides: 'スライド',
    };
    const label = serviceNames[service] || service;
    const darkOn = Boolean(settings.sites[service]);

    menuIds.push(
      GM_registerMenuCommand(
        `${label} ダークモード：${darkOn ? 'ON' : 'OFF'} (⌥⇧D)`,
        () => toggleDarkMode()
      )
    );

    if (service === 'sheets') {
      menuIds.push(
        GM_registerMenuCommand(
          `選択行の強調表示：${settings.sheetRowHighlight ? 'ON' : 'OFF'} (⌥⇧R)`,
          () => toggleRowHighlight()
        )
      );
      menuIds.push(
        GM_registerMenuCommand(
          `選択列の強調表示：${settings.sheetColHighlight ? 'ON' : 'OFF'}`,
          () => {
            settings.sheetColHighlight = !settings.sheetColHighlight;
            saveSettings(settings);
            scheduleSheetHighlightUpdate();
            rebuildMenu();
            showToast(`選択列の強調表示：${settings.sheetColHighlight ? 'ON' : 'OFF'}`);
          }
        )
      );
    }

    if (service === 'slides') {
      menuIds.push(
        GM_registerMenuCommand(
          `スライド本体のダーク化：${settings.slidesContentDark ? 'ON' : 'OFF'}`,
          () => {
            settings.slidesContentDark = !settings.slidesContentDark;
            saveSettings(settings);
            applyCurrentState();
            rebuildMenu();
            showToast(`スライド本体ダーク化：${settings.slidesContentDark ? 'ON' : 'OFF'}`);
          }
        )
      );
    }
  }

  function toggleDarkMode() {
    settings.sites[service] = !settings.sites[service];
    saveSettings(settings);
    applyCurrentState();
    rebuildMenu();
    showToast(`ダークモード：${settings.sites[service] ? 'ON' : 'OFF'}`);
  }

  function toggleRowHighlight() {
    settings.sheetRowHighlight = !settings.sheetRowHighlight;
    saveSettings(settings);
    scheduleSheetHighlightUpdate();
    rebuildMenu();
    showToast(`選択行の強調表示：${settings.sheetRowHighlight ? 'ON' : 'OFF'}`);
  }

  // キーボードショートカット（Option + Shift + D / Option + Shift + R）
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyD') {
        e.preventDefault();
        toggleDarkMode();
      } else if (service === 'sheets' && e.code === 'KeyR') {
        e.preventDefault();
        toggleRowHighlight();
      }
    },
    true
  );

  // 印刷時は自動でライト表示へ戻し、終了後に復帰
  window.addEventListener('beforeprint', () => {
    isPrinting = true;
    applyCurrentState();
  });
  window.addEventListener('afterprint', () => {
    isPrinting = false;
    applyCurrentState();
  });

  // 初期化（document-start の時点で属性・CSSを即適用して白フラッシュを最小化）
  injectStyles();
  if (document.documentElement) {
    document.documentElement.setAttribute('data-wd-dark', isDarkActive() ? 'on' : 'off');
  }
  rebuildMenu();

  const onReady = () => {
    applyCurrentState();
    initSheetHighlightWatcher();

    const bodyObserver = new MutationObserver(() => {
      scheduleDomColorPass();
    });
    if (document.body) {
      bodyObserver.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: service === 'slides',
        attributeFilter: service === 'slides' ? ['fill', 'stroke', 'style'] : undefined,
      });
    }
    scheduleDomColorPass();
    // 初期遅延生成されるツールバー・フローティングバー向けに追従再スキャン
    window.setTimeout(scheduleDomColorPass, 900);
    window.setTimeout(scheduleDomColorPass, 2500);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady, { once: true });
  } else {
    onReady();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
