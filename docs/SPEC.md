# 仕様書（SPEC）

## 概要
Intel Mac（macOS Tahoe / Chrome 最新）向けに、Google Workspace 4 サービスのダークグレーテーマと、Google スプレッドシートの選択行強調表示を提供する Tampermonkey 用ユーザースクリプト。

## 対象サービスと URL
- **Gmail**：`https://mail.google.com/*`
- **Google スプレッドシート**：`https://docs.google.com/spreadsheets/*`
- **Google ドキュメント**：`https://docs.google.com/document/*`
- **Google スライド**：`https://docs.google.com/presentation/*`
- `@noframes` を指定し、トップフレームでのみ動作させる（Gmail 等の隠し iframe での重複起動を防ぐ）。

## デザイン・配色方針
- **ダークグレー基調**（純黒は使わない）：
  - 本文・シート背景：`#17181b`
  - ツールバー・ヘッダー・サイドバー：`#1f2125`
  - 入力欄・メニュー・ダイアログ・カード：`#282b30`
  - ホバー：`#30343b`
  - 選択行・選択項目：`#273549`
  - 境界線：`#363a42` / シート罫線：`#2d3139`
  - 主文字：`#e4e6eb` / 副文字：`#a6acb8` / リンク・アクセント：`#8ab4f8`
- **見た目優先・原色保護**：
  - 写真・画像・マルチカラーアイコンは原色を維持する。
  - 有彩色（セル着色・条件付き書式・文字色・グラフ・枠線など）は色相を維持し、パステル／蛍光系背景は暗トーンへ、暗い有彩色文字は暗背景上で読める明度へ補正する。

## サービス別の仕組み
### Google スプレッドシート / Google ドキュメント
- `@run-at document-start` で `CanvasRenderingContext2D.prototype` と `OffscreenCanvasRenderingContext2D.prototype` に非破壊フックを張る。
- `fillRect`・`fill`・`fillText`・`strokeRect`・`stroke`・`strokeText` の直前だけ描画色を変換し、描画後に元の色へ戻す（`fillStyle` / `strokeStyle` の getter や `save()` / `restore()` の挙動を壊さない）。
- `drawImage` は一切ラップせず画像を原色維持する。
- 周囲の UI（ヘッダー・ツールバー・数式バー・名前ボックス・シートタブ・スクロールバー・メモ吹き出し・メニュー等）は CSS と `applyLightChromePatch`（難読化クラス名の白／薄青 GM3 UI 自動補正）でダーク化する。
- ルーラー（Docs）は最上位コンテナだけを 1 回反転し、目盛り・数字・青マーカーを維持する。

### Google スライド
- 周囲の UI（ツールバー・フィルムストリップ・スピーカーノート・下部バー・右側パネル等）は CSS ＋ `applyLightChromePatch` でダーク化する。
- スライド本体およびサムネイルの SVG 要素（`path`・`rect`・`polygon`・`text` 等）は `applySlidesSvgDark` で色変換し、`<image>` は原色を維持する。
- ルーラーは最上位コンテナだけを 1 回反転する。

### Gmail
- 公式ダークテーマに依存せず、スクリプト単独で全体シェル・検索バー・作成ボタン・左ナビ・受信トレイ一覧（既読／未読を明暗差で区別）・カテゴリタブ・メール詳細・折りたたみスレッド・返信／作成ウィンドウ・ドロップダウンメニュー・Gemini 要約カード等をダーク化する。
- HTML メール本文（`.a3s` / `.ii.gt`）は `applyGmailBodyDark` でインライン背景・文字・枠線色を変換し、`img` / `picture` / `video` は原色を維持する。
- アイコン類（ツールバー・メール行ホバーアクション・チェックボックス・左ナビ・メニュー内アイコン）は、透明背景のアイコン本体のみに 1 回だけ明色反転を適用する。

### スプレッドシート選択行（＋任意で列）の強調表示
- `.active-cell-border`（フォールバック `.selection`）と最大可視 Canvas の矩形から表示範囲を計算（純粋関数 `computeSelectionOverlay`）し、`position: fixed`・`pointer-events: none` の半透明帯を重ねて描画する。
- シートのデータ・書式は一切変更しない。
- 既定は**行強調 ON / 列強調 OFF**。列強調もメニューから任意に ON できる。

## 設定と操作
- 設定は `GM_getValue` / `GM_setValue`（キー `wd_settings_v1`）に保存。
  - サービスごとのダークモード ON/OFF（既定：全サービス ON）
  - スライド本体のダーク化 ON/OFF（既定：ON）
  - スプレッドシート行強調 ON/OFF（既定：ON）
  - スプレッドシート列強調 ON/OFF（既定：OFF）
- ショートカット：
  - `Option + Shift + D`：表示中サービスのダークモード ON/OFF
  - `Option + Shift + R`：（スプレッドシート）選択行強調 ON/OFF
- 印刷時（`beforeprint` / `afterprint` および `@media print`）：ダーク化とハイライト帯を自動解除し、印刷後に復元する。

## 主なファイル
- `workspace-dark.user.js`：スクリプト本体（純粋関数部分は Node.js からもエクスポート可能）
- `tests/workspace-dark.test.js`：Node.js 標準 `node:test` による単体テスト・静的検証（Trusted Types 違反 API 不使用・必須メタデータ確認含む）
- `README.md`：利用手順・操作方法
- `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` / `.github/copilot-instructions.md`：AI 引き継ぎ入口とルール
- `docs/SPEC.md`・`docs/TODO.md`・`docs/DEVLOG.md`・`docs/DECISIONS.md`：仕様・残作業・作業ログ・判断記録
