# 作業ログ

## 2026-12-18: 引き継ぎ資料の整備（既存 Android アプリ群と構成を統一）
- オーナー指示により、別の AI でも GitHub だけを見て続きの開発ができるよう資料の基本セットを整備
- 追加・更新ファイル：`AGENTS.md`・`CLAUDE.md`・`GEMINI.md`・`.github/copilot-instructions.md`・`docs/SPEC.md`・`docs/TODO.md`・`docs/DEVLOG.md`・`docs/DECISIONS.md`、`README.md`（Tampermonkey バッジ非表示手順を実機日本語 UI に合わせて更新）
- Antigravity のプロジェクトリソースへ `takahiro-o8/workspace-dark` を紐づけ

## 2026-12-17: v0.1.8 — Gmail メール行ホバーアイコンとチェックボックスを要素本体反転へ修正
- 実機報告「メール横のアーカイブや削除アイコンが見えないまま」への対応（コミット `07763fa`）
- 原因：`tr.zA ul.bqY li.bqX` および `.T-Jo` はアイコン画像が要素本体にあり `::before` はホバー丸リップル用だったため、`::before` 向け `filter` が効いていなかった。またチェックボックスは選択済み（`.T-Jo-Jp`）を除外していた
- 対応：
  - `li.bqX`・`.T-Jo`（未選択・選択済み両方）・左ナビの `.aAu`・メニュー内 `.J-N-JX` を「背景透明＋要素本体へ 1 回だけ `filter`、`::before` / `::after` は `filter: none`＋背景透明」へ統一し、2 重反転と白丸塗り潰しを防止
  - メール行左端のドラッグ用ドット（`tr.zA .oZ-x3::before`）を明色化
- ローカル検証：`node --check workspace-dark.user.js && node --test tests/workspace-dark.test.js` 全 9 件合格
- 未確認（実機）：`v0.1.8` 反映後の Gmail メール行ホバーアイコン・チェックボックス・左ナビ `+` の表示

## 2026-12-17: v0.1.7 — Gmail ドロップダウンメニューとメール詳細ヘッダーアイコンを修正
- 実機報告「このメニューも見えない」への対応（コミット `38a8a99`）
- `[role="menu"]` / `.J-M` の文字色・区切り線・ホバー色・アイコン反転、およびメール詳細ヘッダーアイコン（`.hk` / `.gK`）を修正
- ローカル検証：構文チェック・単体テスト全 9 件合格

## 2026-12-17: v0.1.6 — Gmail 受信トレイ行ホバー・チェックボックス・左メニューアイコン調整
- 実機報告「メールの横のゴミ箱マークなどが極端にみづらい」への初回対応（コミット `6276c70`）
- 受信トレイ行のホバーアクション・チェックボックス・左ナビアイコン向けの CSS を追加（その後 `v0.1.8` で要素本体反転方式へ改善）
- ローカル検証：構文チェック・単体テスト全 9 件合格

## 2026-12-17: v0.1.5 — @noframes 追加・Sheets セルメモ吹き出しと要約ボタン周囲の白縁修正
- コミット `6a57c60`
- `@noframes` を追加し、Gmail 内部 iframe での重複起動（Tampermonkey バッジ `3`→`1`）を解消。`README.md` にバッジ完全非表示手順を追記
- Sheets のセルメモ吹き出し（`.cell-note-content` / `.waffle-note-editor` 等）と数式バー要約ボタン周囲（`#formula-bar-name-box-wrapper` / `.FormulaBarContainerGeminiSummarizeButton`）をダーク化
- ローカル検証：構文チェック・単体テスト全 9 件合格

## 2026-12-17: v0.1.4 — Gmail 返信バー白塗り・Sheets 白丸アイコン・スクロールバー・名前ボックス修正
- コミット `2ff60e1`
- 背景色付き親コンテナ（`.a8X` / `.wG` / `.J-Z-I` / `.ajT`・`#docs-header .docs-icon-img` 等）への過剰な `filter` を撤去し、Gmail 返信ツールバーの白長方形バグおよび Sheets タイトル横フォルダ白丸バグを解消
- `::-webkit-scrollbar-track` / `corner` 追加、Sheets 名前ボックス外側テーブル・ラッパー対応
- ローカル検証：構文チェック・単体テスト全 9 件合格

## 2026-12-17: v0.1.1〜v0.1.3 — 4 サービス実機確認に基づく視覚修正
- `v0.1.1`（`b7234b7`）：ツールバー白ボタン潰れ解消、Docs / Slides ルーラー 1 階層反転、`applyLightChromePatch`（GM3 白／薄青 UI 自動補正）導入、Slides サムネイル SVG 対応、Gmail 返信外枠調整
- `v0.1.2`（`e60776f`）：Gmail `[role="main"]` 全域の白カード（Gemini 要約カード・下部返信バー・ラベル等）対応、`brightenDescendants` に単色 SVG アイコン明色化を追加、Slides 右バー文字・最下端白帯・左サムネイル白枠を修正
- `v0.1.3`（`060005a`）：Gmail 要約内添付チップ対応、Sheets 名前ボックス・スクロールバー調整
- 実機確認状況：Docs と Slides はほぼ問題ない状態に到達、Sheets は Canvas ダーク化・色セル保持・選択行強調が良好に動作

## 2026-12-17: v0.1.0 — 初版リリース
- コミット `087b021`
- Public リポジトリ `takahiro-o8/workspace-dark` を作成し、`workspace-dark.user.js`・`tests/workspace-dark.test.js`・`README.md` を公開
- Canvas 2D 描画フック（Sheets / Docs）、SVG 色変換（Slides）、CSS＋DOM 補正（Gmail）、スプレッドシート選択行オーバーレイ、印刷時自動解除を実装
- ローカル検証：構文チェック・単体テスト合格
