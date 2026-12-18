# 判断の記録（ADR）

新しい判断は末尾に追記。過去の判断を覆すときは消さずに「置き換え: ADR-xxxx」と書く。

## ADR-0001 配布・運用方式は Tampermonkey ＋ Public GitHub 上の単一ユーザースクリプト（2026-12-17）
- 背景：Intel Mac（macOS Tahoe / Chrome 最新）で自分専用に運用したいが、Mac 上にローカルフォルダやローカルファイルを置かず、ファイル管理・更新を極力簡素にしたい。
- 選択肢：
  - (1) Tampermonkey ＋ GitHub 上の単一 `.user.js`（a: Public リポジトリ / b: Private Gist）
  - (2) Chrome 拡張（Manifest V3）をローカル展開（または Chrome ウェブストア限定公開）
- 決定：オーナー選択により **(1)-(a)（Tampermonkey ＋ Public リポジトリ `takahiro-o8/workspace-dark`）** を採用。
  - なお Gist API は統合トークンの権限外（`viewer.gists` 不可）だったこともあり、Public リポジトリ運用が自然かつ自動更新・履歴管理・テスト同梱に有利。
- 影響：ビルドツール・外部ライブラリを持たず、`workspace-dark.user.js` を更新するたびに必ず `@version` をインクリメントして `main` へ Push する。公開リポジトリのため、個人情報は一切含めない。

## ADR-0002 見た目優先のダークグレー配色と Canvas 2D フック / SVG 変換（2026-12-17）
- 背景：単純なページ全体 `filter: invert(1)` は写真・セル着色・条件付き書式の色味が破綻する。見た目優先で、ダークグレー基調（`#17181b`〜`#282b30`）かつドキュメント／スライド本体も暗くしたい。Gmail も公式ダークテーマに依存せずスクリプト単独で全体を暗くしたい。
- 決定：
  - **Sheets / Docs**：`@run-at document-start` で `CanvasRenderingContext2D.prototype` / `OffscreenCanvasRenderingContext2D.prototype` を非破壊フックし、無彩色の白背景・黒文字・罫線をダークパレットへ、有彩色は色相を保ったまま明度調整する。`drawImage` は素通しで画像を保護する。
  - **Slides**：UI に加え、本体・サムネイルの SVG 要素を色変換し、`<image>` は原色維持する。
  - **Gmail**：全体シェル・メール一覧・作成／返信欄・HTML メール本文（`.a3s`）・GM3 白カード（`applyLightChromePatch`）をスクリプト単独でダーク化する。
- 影響：Google のクラス名難読化に対抗するため、CSS に加えて計算済み背景色から白い GM3 UI を検出して補正する `applyLightChromePatch` を併用する。

## ADR-0003 スプレッドシート強調表示は非破壊オーバーレイ、基本は「選択行のみ」（2026-12-17）
- 背景：スプレッドシートで現在位置を見失わないようにしたいが、共有シートのデータや書式を書き換えてはならない。基本は行のみ強調したい。
- 決定：`.active-cell-border`（フォールバック `.selection`）と可視 Canvas の位置から矩形を計算し、`position: fixed`・`pointer-events: none` の半透明帯を重ねる。既定は行のみ ON、列はメニューから任意 ON とする。印刷時は自動非表示にする。
- 影響：シートデータ・書式への影響ゼロで動作する。矩形計算は純粋関数 `computeSelectionOverlay` として単体テストで保護する。

## ADR-0004 アイコン明色化の原則：透明背景＋要素本体 1 回反転（2026-12-17）
- 背景：`v0.1.3` で背景色付き親要素に `filter: brightness(0) invert(...)` を当てた結果、Gmail 返信バーに白長方形・Sheets フォルダアイコンに白丸塗り潰しが発生。また `v0.1.6` で `li.bqX::before` だけに `filter` を当てた結果、アイコン画像が要素本体側にある Gmail 行ホバーアイコン・チェックボックスに効かなかった。
- 決定：
  - `filter: brightness(0) invert(...)` は背景色付きコンテナには当てず、必ず `background-color: transparent !important` を指定したアイコン要素本体に **1 回だけ** 当てる。
  - 要素本体に `filter` を当てた場合、その `::before` / `::after` には `filter: none !important; background-color: transparent !important; opacity: 1 !important;` を明示して 2 重反転とホバーリップルの白ベタ潰れを防ぐ。
  - ホバー時の薄い白丸が必要な場合は、反転後を考慮して `background-color: rgba(0, 0, 0, 0.14)`（反転後に `rgba(255, 255, 255, 0.14)`）を使う。

## ADR-0005 @noframes の採用と Tampermonkey バッジ表示の扱い（2026-12-17）
- 背景：Gmail 内の隠し iframe でもスクリプトが重複起動し、Chrome ツールバーの Tampermonkey アイコンに赤い数字 `3` が表示されて目障りだった。
- 決定：メタデータに `@noframes` を追加し、トップフレームのみで起動させる（`3`→`1` へ軽減）。数字 `1` を含めた完全非表示は Tampermonkey の設定（設定のモード：上級者 → 操作メニュー → アイコン バッジの情報：オフ）で行う運用とし、手順を `README.md` に明記する。

## ADR-0006 引き継ぎ資料の基本セットを既存 Android アプリ群と統一（2026-12-18）
- 背景：別の AI や新しいチャットからでも会話履歴なしで継続開発できるようにしたい。オーナーの既存 Android アプリ開発（`takahiro-o8/android-tools`）と揃えられるところは揃える方針。
- 決定：`AGENTS.md`、同一文面の入口ファイル 3 種（`CLAUDE.md`・`GEMINI.md`・`.github/copilot-instructions.md`）、`docs/SPEC.md`・`docs/TODO.md`・`docs/DEVLOG.md`・`docs/DECISIONS.md` を整備する。ただし Android 固有のビルド・署名・CI 規定は混ぜず、本リポジトリ単体で完結・簡素に保つ。
