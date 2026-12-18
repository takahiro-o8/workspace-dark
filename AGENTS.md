# Workspace Dark & Sheet Row Focus

**作業の前に、次の順に読む**（取得できなければそうオーナーに報告し、読んだと言わない）:
1. このファイル（開発ルールとこのリポジトリ固有の事項）
2. このリポジトリの [README.md](README.md)・[docs/TODO.md](docs/TODO.md)・[docs/SPEC.md](docs/SPEC.md)・[docs/DEVLOG.md](docs/DEVLOG.md)（最新数件）・[docs/DECISIONS.md](docs/DECISIONS.md)（関係する所）

方針：オーナーの既存 Android アプリ開発（`takahiro-o8/android-tools`）と運用・資料構成を揃えつつ、Chrome ユーザースクリプトとして極力簡素に保つ。

## 優先順位
1. オーナーの最新の明示的な指示
2. このファイルのルールと [docs/SPEC.md](docs/SPEC.md)
3. 過去の記録（[docs/DEVLOG.md](docs/DEVLOG.md)・古い ADR）。経緯として読むが、現行の根拠にしない

## 言語
会話・UI・文書・コミットメッセージ・ツール実行の説明はすべて日本語。固有名詞・コード・コマンド・URL など英語が必要な箇所だけ除く。

## 開発はオーナーの明示的な GO を受けてから
- スクリプト本体やテストの編集・コミット・Push は、対象を示した着手の指示（「GO」「開発して」「実装して」「開始」など）を受けてから始める。不具合報告・要望・質問への回答だけでは始めない。「調べて」「よく調べて」は調査の指示であり GO ではない（原因と直し方を報告して GO を待つ）。着手の意思がはっきりしなければ確認する。
- GO 前にしてよいこと：調査、コード・ログの読み取り、質問、仕様の提案、仕様書・TODO・判断記録・作業ログの更新。
- GO を受けたら、その範囲を実装・ローカル検証・GitHub への Push（Tampermonkey 配布反映）まで進める。別件の GO は流用しない。
- 「止めて」「開発まだ」と言われたらすぐ止め、再開は新しい GO を待つ。誤って着手したときは、どこまで進んだかを正確に伝える。
- 実装の前に、決まっていない重要な仕様は選択肢を示して質問する。自明なことは聞かない。

## 開始と終了・引き継ぎ
- 次の開発者（人・AI を問わず、前の会話を知らない）が GitHub だけを見て続きができるようにする。チャットや個人メモにしか無い情報は存在しないものとして扱う。
- 開始時：上記の資料と `main` の最新コミットを確認する（`git fetch`・`git pull --ff-only` 相当）。
- 運用は原則 `main` 一本で直接開発する。履歴を書き換えたり強制 Push しない。
- 終了時：決めたこと・やったこと・確認結果・未確認事項を `docs/`（`SPEC.md`・`TODO.md`・`DEVLOG.md`・`DECISIONS.md`）へ記録して Push する。
- 報告では「ローカルテスト合格」と「実機 Chrome で動作確認済み」を明確に区別し、確かめた範囲だけを書く。
- 鍵・パスワード・トークン・メールアドレス・メール本文・氏名・物件名・スプレッドシート ID などの個人データは、コード・テスト・資料・コミット・チャットに一切残さない。

## 資料の基本セット（既存 Android アプリ群と統一）
- `README.md`：何をするスクリプトか、入れ方、操作方法
- `AGENTS.md`：読む順・開発ルール・このリポジトリ固有の事項
- 各 AI の入口ファイル `CLAUDE.md`・`GEMINI.md`・`.github/copilot-instructions.md`：同じ文面で読む順だけを書く（ルールは書き足さない）
- `docs/SPEC.md`：今の仕様（機能・設定・設計・制約）
- `docs/TODO.md`：残作業（済んだものは消す。通常の実機確認待ちは列挙せず、開発上の残件や再開時の注意点だけ書く）
- `docs/DEVLOG.md`：作業ログ（新しい順）
- `docs/DECISIONS.md`：判断の記録（ADR 形式、新しい判断は末尾へ追記）

## このリポジトリ固有の事項
- **利用環境**：Intel Mac / macOS Tahoe / Chrome（常に最新） / Tampermonkey。オーナーの Mac にローカルフォルダ・ローカルファイルを一切作らない。
- **配布方式**：公開リポジトリ `takahiro-o8/workspace-dark` の `main` 上の単一ファイル [workspace-dark.user.js](workspace-dark.user.js) を Tampermonkey が直接インストール・自動更新する（GitHub Actions は使わない）。
  - Raw URL：`https://raw.githubusercontent.com/takahiro-o8/workspace-dark/main/workspace-dark.user.js`
- **版数更新の必須ルール**：`workspace-dark.user.js` を変更して Push するときは、**毎回必ずヘッダーの `@version` をインクリメントする**（上げないと Tampermonkey が更新を検知しない）。
- **簡素な技術構成**：ビルドツール・外部ライブラリ不使用。Trusted Types 違反 API（`innerHTML`・`outerHTML`・`insertAdjacentHTML` 等）は一切使わない。
- **ローカル検証コマンド**（変更後に毎回実行）：
  ```bash
  node --check workspace-dark.user.js && node --test tests/workspace-dark.test.js
  ```
- **再発防止の設計上の注意**（詳細は [docs/DECISIONS.md](docs/DECISIONS.md)）：
  - **白四角・白丸塗り潰しの防止**：背景色を持つ親コンテナに `filter: brightness(0) invert(...)` を当てると背景ごと白く塗り潰される。`filter` は必ず `background-color: transparent` を保証したアイコン要素本体に 1 回だけ当てる。
  - **2 重反転の防止**：要素本体に `filter` を当てた場合、その `::before` / `::after` には `filter: none !important; background-color: transparent !important; opacity: 1 !important;` を明示して 2 重反転とホバーリップルの白潰れを防ぐ。
  - **Gmail の行ホバーアイコン・チェックボックス**：`tr.zA ul.bqY li.bqX`（アーカイブ・削除・未読・スヌーズ）と `.T-Jo`（チェックボックス）は要素本体にアイコン画像があり、`::before` はホバー丸リップル用。
  - **画像・原色保護**：Sheets / Docs の Canvas フックでは `drawImage` を素通しにする。Slides の SVG 色変換では `<image>` に触らない。Gmail 本文（`.a3s`）内の `img` / `picture` / `video` とマルチカラーロゴは原色維持する。
  - **ルーラー**：Docs / Slides のルーラーは最上位コンテナだけを 1 回反転する（内部子要素を重ねて反転しない）。
  - **Sheets 行強調**：シートのデータ・書式には一切触れず、画面上の `position: fixed` 半透明オーバーレイ（`pointer-events: none`）だけで描画する。
