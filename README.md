# Workspace Dark & Sheet Row Focus

Gmail・Google スプレッドシート・Google ドキュメント・Google スライドのダークグレーテーマと、Google スプレッドシートの選択行強調表示を提供する Tampermonkey 用ユーザースクリプトです。

Mac 上にローカルフォルダやローカルファイルを一切置かず、GitHub の URL から直接インストール・更新できます。

## 主な機能

- **ダークグレー基調（`#17181b`〜`#282b30`）**
  - **Gmail**：公式テーマ設定に依存せず、UI 全体・作成欄・HTMLメール本文をダーク化（写真・ロゴは原色保持）
  - **Google スプレッドシート**：Canvas 2D 描画フックにより、白背景・黒文字・罫線だけをダーク化し、セルの着色・条件付き書式・画像は極力維持
  - **Google ドキュメント**：Canvas 2D 描画フックにより白紙・黒文字をダーク化（文書内の画像は原色保持）
  - **Google スライド**：UI・余白・スピーカーノートに加え、スライド本体（SVG）もダーク化（画像は原色保持）
- **スプレッドシートの選択行強調表示**
  - 選択中セルの行に半透明の横帯を重ねて表示（基本は行のみ。メニューから列強調も ON 可能）
  - シートのデータや書式は一切変更しないため、共有シートでも他人に影響しません
- **印刷時の自動解除**
  - 印刷プレビュー・印刷時は自動で元のライト表示に戻ります

## 入れ方（Mac / Chrome・ローカルファイル不要）

1. Chrome ウェブストアから **Tampermonkey** を追加する
2. Chrome で `chrome://extensions` を開き、Tampermonkey の **「詳細」** → **「ユーザー スクリプトを許可する」** を ON にする（ON 後、一度 Tampermonkey 自体を OFF→ON すると確実です）
3. Chrome で下の URL を開き、表示された Tampermonkey の画面で **「インストール」** を押す

- インストール用 URL:
  https://raw.githubusercontent.com/takahiro-o8/workspace-dark/main/workspace-dark.user.js

## 操作方法

- **ショートカット**
  - `Option + Shift + D`：表示中サービスのダークモード ON / OFF
  - `Option + Shift + R`：（スプレッドシートのみ）選択行の強調表示 ON / OFF
- **Tampermonkey メニュー**
  - ツールバーの Tampermonkey アイコンから、サービスごとのダークモード ON/OFF、選択行・選択列の強調表示、スライド本体ダーク化の ON/OFF を切り替えられます。
- **更新**
  - Tampermonkey の自動更新、またはダッシュボードの「アップデートを確認」から最新版を取り込めます。
- **アイコンの赤い数字バッジを消す設定（任意）**
  1. Tampermonkey アイコン → **「ダッシュボード」** → **「設定」** タブを開く
  2. **「設定モード（Config Mode）」** を **「初心者（Beginner）」** または **「上級者（Advanced）」** に変更
  3. **「アイコンバッジ情報（Icon Badge Info）」** を **「オフ（Off）」** に変更

## 開発・テスト

ビルドツールや外部ライブラリは不要です。Node.js 標準機能のみで検証できます。

```bash
node --check workspace-dark.user.js
node --test tests/workspace-dark.test.js
```
