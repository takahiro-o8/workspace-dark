'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const scriptPath = path.join(__dirname, '..', 'workspace-dark.user.js');
const {
  detectService,
  parseCssColor,
  rgbToHsl,
  transformColor,
  isBrightSurfaceColor,
  hookCanvasPrototype,
  computeSelectionOverlay,
} = require(scriptPath);

test('detectService: 対象4サービスと対象外URLを正しく判定する', () => {
  assert.equal(detectService({ hostname: 'mail.google.com', pathname: '/mail/u/0/' }), 'gmail');
  assert.equal(detectService({ hostname: 'docs.google.com', pathname: '/spreadsheets/d/abc/edit' }), 'sheets');
  assert.equal(detectService({ hostname: 'docs.google.com', pathname: '/document/d/abc/edit' }), 'docs');
  assert.equal(detectService({ hostname: 'docs.google.com', pathname: '/presentation/d/abc/edit' }), 'slides');
  assert.equal(detectService({ hostname: 'docs.google.com', pathname: '/forms/d/abc/edit' }), null);
  assert.equal(detectService({ hostname: 'example.com', pathname: '/' }), null);
});

test('parseCssColor: hex・rgb/rgba・スペース区切り・名前付き色をパースできる', () => {
  assert.deepEqual(parseCssColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseCssColor('#1a73e8'), { r: 26, g: 115, b: 232, a: 1 });
  assert.deepEqual(parseCssColor('rgb(10, 20, 30)'), { r: 10, g: 20, b: 30, a: 1 });
  assert.deepEqual(parseCssColor('rgba(10, 20, 30, 0.5)'), { r: 10, g: 20, b: 30, a: 0.5 });
  assert.deepEqual(parseCssColor('rgb(10 20 30 / 50%)'), { r: 10, g: 20, b: 30, a: 0.5 });
  assert.deepEqual(parseCssColor('white'), { r: 255, g: 255, b: 255, a: 1 });
  assert.equal(parseCssColor('none'), null);
  assert.equal(parseCssColor(null), null);
});

test('transformColor: 無彩色の背景・ヘッダー・文字・罫線を適切にダークグレー化する', () => {
  const bgWhite = parseCssColor(transformColor('#ffffff', 'fill'));
  const bgHeader = parseCssColor(transformColor('#f1f3f4', 'fill'));
  const bgWhiteHsl = rgbToHsl(bgWhite.r, bgWhite.g, bgWhite.b);
  const bgHeaderHsl = rgbToHsl(bgHeader.r, bgHeader.g, bgHeader.b);
  assert.ok(bgWhiteHsl.l < 0.14, `純白背景が十分に暗いこと: l=${bgWhiteHsl.l}`);
  assert.ok(bgHeaderHsl.l > bgWhiteHsl.l && bgHeaderHsl.l < 0.24, 'ヘッダー灰が背景よりわずかに明るい階調を保つこと');

  // 黒文字は明るいオフホワイトへ、白文字は保護
  const blackText = parseCssColor(transformColor('#000000', 'text'));
  assert.ok(rgbToHsl(blackText.r, blackText.g, blackText.b).l > 0.82);
  assert.equal(transformColor('#ffffff', 'text'), '#ffffff');

  // 薄いグリッド線は控えめダーク罫線、黒罫線は明るいグレーへ
  const gridLine = parseCssColor(transformColor('#e1e3e1', 'stroke'));
  const blackBorder = parseCssColor(transformColor('#000000', 'stroke'));
  assert.ok(rgbToHsl(gridLine.r, gridLine.g, gridLine.b).l < 0.30);
  assert.ok(rgbToHsl(blackBorder.r, blackBorder.g, blackBorder.b).l > 0.70);

  // 透明色はそのまま
  assert.equal(transformColor('rgba(255, 255, 255, 0)', 'fill'), 'rgba(255, 255, 255, 0)');
});

test('transformColor: 有彩色は色相を保ち、パステル/蛍光は暗トーン化・暗色文字は明度補正する', () => {
  // パステル赤 → 赤系色相のまま暗い赤
  const pastelRed = parseCssColor(transformColor('#f4cccc', 'fill'));
  const prHsl = rgbToHsl(pastelRed.r, pastelRed.g, pastelRed.b);
  assert.ok(prHsl.h < 25 || prHsl.h > 335, `赤の色相を維持すること: h=${prHsl.h}`);
  assert.ok(prHsl.l < 0.35, `パステル赤が暗く落ち着くこと: l=${prHsl.l}`);

  // 蛍光黄色 → 黄色相のまま白文字が読める暗さに落ちる
  const brightYellow = parseCssColor(transformColor('#ffff00', 'fill'));
  const byHsl = rgbToHsl(brightYellow.r, brightYellow.g, brightYellow.b);
  assert.ok(byHsl.h >= 45 && byHsl.h <= 75, `黄色の色相を維持すること: h=${byHsl.h}`);
  assert.ok(byHsl.l <= 0.40, `蛍光黄色が白文字とコントラストを取れる暗さになること: l=${byHsl.l}`);

  // 濃い赤セルは原色維持
  assert.equal(transformColor('#b71c1c', 'fill'), '#b71c1c');

  // 暗い青リンク文字 → 青色相のまま明度を引き上げ
  const darkBlueLink = parseCssColor(transformColor('#1155cc', 'text'));
  const dblHsl = rgbToHsl(darkBlueLink.r, darkBlueLink.g, darkBlueLink.b);
  assert.ok(dblHsl.h >= 200 && dblHsl.h <= 240, `青の色相を維持すること: h=${dblHsl.h}`);
  assert.ok(dblHsl.l >= 0.62, `暗青文字が読みやすく持ち上がること: l=${dblHsl.l}`);
});

test('hookCanvasPrototype: 描画用途ごとに色変換し、元色getter・save/restore・drawImageを壊さない', () => {
  const draws = [];
  class MockCtx {
    constructor() {
      this._fill = '#000000';
      this._stroke = '#000000';
      this._saved = [];
    }
    get fillStyle() { return this._fill; }
    set fillStyle(v) { this._fill = v; }
    get strokeStyle() { return this._stroke; }
    set strokeStyle(v) { this._stroke = v; }
    save() { this._saved.push([this._fill, this._stroke]); }
    restore() {
      const prev = this._saved.pop();
      if (prev) [this._fill, this._stroke] = prev;
    }
    fillRect(x, y, w, h) { draws.push({ op: 'fillRect', style: this._fill, w, h }); }
    fillText(t) { draws.push({ op: 'fillText', style: this._fill, t }); }
    strokeRect() { draws.push({ op: 'strokeRect', style: this._stroke }); }
    drawImage(img) { draws.push({ op: 'drawImage', img }); }
  }

  let enabled = true;
  assert.equal(hookCanvasPrototype(MockCtx.prototype, () => enabled), true);
  // 2重フックされないこと
  assert.equal(hookCanvasPrototype(MockCtx.prototype, () => enabled), false);

  const ctx = new MockCtx();

  // 白背景の塗りつぶし
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 200, 24);
  assert.equal(ctx.fillStyle, '#ffffff', 'getterは元のfillStyleを返すこと');
  assert.notEqual(draws[0].style, '#ffffff');

  // 黒文字描画
  ctx.fillStyle = '#000000';
  ctx.fillText('合計', 10, 18);
  const textRgb = parseCssColor(draws[1].style);
  assert.ok(rgbToHsl(textRgb.r, textRgb.g, textRgb.b).l > 0.80);

  // 極細の黒矩形（入力カーソル）は明るく変換される
  ctx.fillRect(10, 4, 1, 18);
  const caretRgb = parseCssColor(draws[2].style);
  assert.ok(rgbToHsl(caretRgb.r, caretRgb.g, caretRgb.b).l > 0.70);

  // save / restore の状態追跡
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.fillStyle = '#1155cc';
  ctx.restore();
  assert.equal(ctx.fillStyle, '#ffffff');

  // drawImage は素通し
  ctx.drawImage('photo.png');
  assert.equal(draws[3].img, 'photo.png');

  // OFF時はそのままの色で描画
  enabled = false;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 100, 20);
  assert.equal(draws[4].style, '#ffffff');
});

test('computeSelectionOverlay: 4辺のactive-cell-borderから行帯・列帯を正確に計算する', () => {
  const grid = { left: 46, top: 120, right: 1246, bottom: 820, width: 1200, height: 700 };
  const borders = [
    { left: 200, top: 300, right: 320, bottom: 302, width: 120, height: 2 }, // 上辺
    { left: 200, top: 322, right: 320, bottom: 324, width: 120, height: 2 }, // 下辺
    { left: 200, top: 300, right: 202, bottom: 324, width: 2, height: 24 },  // 左辺
    { left: 318, top: 300, right: 320, bottom: 324, width: 2, height: 24 },  // 右辺
    { left: -9999, top: -9999, right: -9997, bottom: -9997, width: 2, height: 2 }, // 隠し要素
  ];

  const overlay = computeSelectionOverlay(borders, grid);
  assert.ok(overlay);
  assert.deepEqual(overlay.row, { left: 46, top: 300, width: 1200, height: 24 });
  assert.deepEqual(overlay.col, { left: 200, top: 120, width: 120, height: 700 });

  // 縦にスクロールアウトした場合は行帯が消える（列は水平範囲内のため残る）
  const outOfRow = [{ left: 200, top: 900, right: 320, bottom: 924, width: 120, height: 24 }];
  const outOfRowOverlay = computeSelectionOverlay(outOfRow, grid);
  assert.ok(outOfRowOverlay);
  assert.equal(outOfRowOverlay.row, null);
  assert.ok(outOfRowOverlay.col);

  // 縦横ともにグリッド外へスクロールアウトした場合は null
  const outOfBoth = [{ left: 1500, top: 900, right: 1620, bottom: 924, width: 120, height: 24 }];
  assert.equal(computeSelectionOverlay(outOfBoth, grid), null);
});

test('isBrightSurfaceColor: 白・GM3薄青サーフェスのみ検出し、共有ボタンや青ボタンや透明色は除外する', () => {
  assert.equal(isBrightSurfaceColor('rgb(255, 255, 255)'), true);
  assert.equal(isBrightSurfaceColor('#f1f3f4'), true);
  assert.equal(isBrightSurfaceColor('#edf2fa'), true);
  assert.equal(isBrightSurfaceColor('#f0f4f9'), true);
  assert.equal(isBrightSurfaceColor('#c2e7ff'), false); // 共有ボタンの水色
  assert.equal(isBrightSurfaceColor('#0b57d0'), false); // 送信ボタンの青
  assert.equal(isBrightSurfaceColor('#1f2125'), false); // すでにダーク
  assert.equal(isBrightSurfaceColor('rgba(255, 255, 255, 0)'), false); // 透明
});

test('transformColor: 濃いグレー文字もダーク背景上で十分に明るく変換される', () => {
  const darkGrayText = parseCssColor(transformColor('#595959', 'text'));
  assert.ok(rgbToHsl(darkGrayText.r, darkGrayText.g, darkGrayText.b).l >= 0.78);
});

test('静的検証: Trusted Types違反APIを使わず、必須メタデータが揃っている', () => {
  const src = fs.readFileSync(scriptPath, 'utf8');
  assert.ok(!/\binnerHTML\b|\bouterHTML\b|\binsertAdjacentHTML\b|document\.write/.test(src));
  assert.match(src, /\/\/ @run-at\s+document-start/);
  assert.match(src, /\/\/ @noframes/);
  assert.match(src, /\/\/ @match\s+https:\/\/mail\.google\.com\/\*/);
  assert.match(src, /\/\/ @match\s+https:\/\/docs\.google\.com\/spreadsheets\/\*/);
  assert.match(src, /\/\/ @match\s+https:\/\/docs\.google\.com\/document\/\*/);
  assert.match(src, /\/\/ @match\s+https:\/\/docs\.google\.com\/presentation\/\*/);
  assert.match(src, /\/\/ @downloadURL\s+https:\/\/raw\.githubusercontent\.com\/takahiro-o8\/workspace-dark\/main\/workspace-dark\.user\.js/);
  assert.match(src, /\/\/ @updateURL\s+https:\/\/raw\.githubusercontent\.com\/takahiro-o8\/workspace-dark\/main\/workspace-dark\.user\.js/);
});
