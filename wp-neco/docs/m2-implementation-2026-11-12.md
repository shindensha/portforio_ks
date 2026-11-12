# WP-NECO M2 の実装（2026-11-12）

追記：後続の[検査・設計照合](m2-audit-2026-11-12.md)で不具合と未完了項目が見つかった。以下は検査前の実装記録。

設計書 §16（改訂4）の **M2 初版の主要機能** を実装した。ブランチは `feat/wp-neco-m2`。**この段階では受入検査・合格判定は行っていない。** 確認したのは TypeScript の型検査・ESLint（新規パッケージ）・ビルド・PHP の構文検査（`php -l`）だけで、PHPUnit・E2E・実機での動作確認は未実施。検査は別途行う（下の「検査で確認してほしいこと」を参照）。

## 実装した内容

| 設計 | 実装 | 主なファイル |
| --- | --- | --- |
| F09 縦書き・D-19 納品先編集者ロール | 段落・見出しに「縦書き」（`necoWritingMode: vertical-rl`、編集中は横書きで入力する切替つき）。使用ページだけ `blocks:vertical` を読み込む。ロール `neco_client_editor` を追加（Caps VERSION 2）。制作者がページごとに「納品先が編集できる」を指定（`_neco_client_editable`）。納品先編集者は指定ページの文字・画像だけを編集でき（contentOnly）、保存時にブロックの構成・属性が変わっていないかをサーバーで検査して拒否する。メニュー「編集できるページ」 | `packages/blocks-editor/src/writing-mode.tsx`、`plugin/modules/blocks/assets/vertical.css`、`plugin/src/Core/Security/ClientEditor.php`、`packages/editor-core/src/client-editor.tsx` |
| Table 拡張 | CSV の読み込み・書き出し（引用符・改行を含むセルに対応）、スマホでの表示（横スクロール／カード）。カード表示は各セルに見出しを `data-label` で付ける | `packages/blocks/table/csv.ts`、`edit.tsx`、`plugin/src/Modules/Table/MobileCards.php` |
| §7.1.8 ページCSS・要素CSS | ページCSS（履歴20件）と要素CSS（`&` が選択ブロック自身）。権限 `neco_edit_custom_css`。`@import`・外部 `url()`（設定で許可したホストを除く）・`expression()`・`</style` 等を拒否し、保存時もサーバーで検査。CodeMirror、Alt＋ホイールでの数値調整、Flex／グラデーション／色の生成、class 一覧。設定画面「CSSツール」 | `plugin/src/Modules/Code/*`、`packages/code-editor/src/*` |
| §7.3.1 M2 ブロック | マーキー、シェイプ、セクション、ギャラリー（ライトボックス）、ビフォーアフター、ホットスポット、スライダー、フリップカード、モーダル、タイムライン（＋項目）、比較表（＋列）、投稿カード、言語切替（Polylang）、スクロールシーン（進捗を `--neco-scene-progress` と `neco:scene-progress` イベントで渡す） | `packages/blocks/*`、`plugin/src/Core/I18n/Languages.php` |
| デュアルプレビュー | PC 表示の横に 390px のスマホ表示を並べる（デュアル／スマホのみ／オフ）。選択ブロックの枠表示、スマホで上書き中の表示、ドラッグ中は更新を止める | `packages/studio-editor/src/dual-preview.tsx` |
| タイムラインUI・F01 | 下部ドックのタイムライン。ページ登場（load）、ヒーローのスライド内（スライド切替で再生）、スクロールシーン内（開始〜終了の進捗）の3範囲。ドラッグで開始・長さ、吸着、パネルの数値と双方向に同期 | `packages/motion-editor/src/timeline-*.ts(x)`、`plugin/src/Modules/Motion/Fx.php`、`Renderer.php`、`packages/motion/src/runtime.ts` |
| 35エフェクト候補の残り | 静的加工（テキストマスク・ガラス・粒子・重ね）、ホバー（入替・傾き・ツールチップ）、クリック（ライトボックス・波紋）、数値のカウントアップ、スクロールのズーム、ヒーローの切替（ズーム・ぼかし・ワイプ・円形）。辞書の状態を ready に更新 | `plugin/modules/motion/assets/*`、`packages/motion/src/runtime.ts`、`docs/effects-map.md` |
| プリセット | 同梱60点（レイアウト・見た目・動き 各20）、マイプリセット（CPT `neco_preset`、REST `/presets`）、差分を見てから適用、サイトのデザイン（スタイルバリエーションの部分適用） | `plugin/data/presets/*.json`、`plugin/src/Modules/Studio/Presets.php`、`packages/studio-editor/src/presets.tsx`、`site-presets.tsx` |
| §7.5 Translate | PLaMo 3 Translate 0.8B を編集者のブラウザで実行（wllama＋WebGPU、モデルは公式配布元から取得しブラウザにキャッシュ）、または編集者PCのローカルサーバー（8B）。文単位の分割、独自ブロックの翻訳対象宣言、用語集、翻訳メモリ、原文の変更検出と変更ブロックだけの再翻訳（人が直したブロックは保持）、Polylang の訳文の下書き作成とリンク解決、一括ジョブ（再開可能） | `plugin/src/Modules/Translate/*`、`packages/translate/src/*`、`plugin/modules/translate/vendor/wllama/`（MIT、`docs/provenance.md` に記録） |
| D-26 Adobe Fonts | プロジェクトID を登録し、キットの CSS から書体を読み取ってフォントの選択肢に追加。使用ページだけキットを読み込む。エディターでも表示 | `plugin/src/Modules/Fonts/Sources.php`、`FontsScreen.php`、`Module.php` |
| §7.7 Assist（読み取り系・4接続先） | 下記 | `plugin/src/Modules/Assist/*`、`packages/assist/src/*` |

### Assist の詳細

- 接続先：OpenAI・Anthropic・Gemini はサーバー経由（`POST neco/v1/assist/chat`）。Ollama 等はエディターのブラウザから直接（URL は 127.0.0.1／localhost のみ）。
- キー：`wp-config.php` の定数（`NECO_ASSIST_OPENAI_KEY` / `_ANTHROPIC_KEY` / `_GEMINI_KEY`）を優先し、なければ Secrets で暗号化保存。設定画面ではマスク表示のみ、REST・ブラウザ・ログには出さない。`NECO_SECRET_KEY` がないときは推奨の注意を表示（D-25）。
- モード：相談／操作ガイド／CSS・レスポンシブ診断。システムプロンプトはサーバーで定義し、ブラウザ接続でも同じものを使う。
- 文脈（ContextBuilder）：ページの種類・状態・タイトル・プレビュー幅、選択ブロックと親、設定値（長い文字列は切り詰め、秘密らしいキーは除外）、中のブロック構成、要素CSS、計算済みスタイル、ページCSS、はみ出し等の検出結果。送信前に全文をプレビューし、項目ごとに外せる。スクリーンショットは送らない。
- 診断モードは AI なしでも、選択ブロックのはみ出し・固定幅・隠れた内容・12px 未満の文字をその場で表示。
- 同意：接続先ごとに初回だけ同意（ユーザーメタ `_neco_assist_consent`、アンインストールで削除）。Gemini は無料枠設定時に「入力がサービス改善に使われる場合がある」旨を表示。
- 上限：1回の文字数（既定12,000、文脈・履歴を含む）、1時間あたりの回数（既定30、利用者ごと、ブラウザ接続も `/assist/usage` で数える）、タイムアウト60秒。未設定・キー無効・上限・タイムアウト・モデルなし・回答拒否を区別して表示。
- モデル一覧：各事業者のモデル一覧APIから取得して保存。Anthropic は API が返す対応状況（画像・ツール・構造化出力）を表示し、他は「?」。モデル名はコードに固定していない。
- 履歴：エディターを開いている間だけ（モードごと、最大20往復）。保存しない。
- 権限：利用 `neco_use_assist`、設定 `neco_manage_assist`。外部ホストは manifest の `externalHosts`（SafeHttp の許可リスト）に3つだけ登録。

## M3 以降に回したもの

- Assist の変更案の提示と適用（ChangeApplier、§7.7.2）と Abilities API へのツール登録（`neco/get-block-context` ほか）。M2 は読み取り系のみ
- Assist の文脈への「使えるプリセット」「ガイド辞書の検索結果」（ガイド辞書 `data/guides/*.json` は未作成）
- クイック挿入へのプリセットの表示、スクロールシーンの背景切替演出
- FONTPLUS・Morisawa Fonts（契約条件の確認後、D-26）

## 追加したテスト（未実行）

`npm run test:js` に table-csv、timeline-model、translate-segment を追加（既存の table-model、drag-model と合わせて実行される）。M2 の範囲では PHPUnit・E2E は追加していない。

## 検査で確認してほしいこと

- 縦書き：公開ページと編集中の表示、句読点・英数字の向き。納品先編集者：指定ページ以外が開けないこと、構成変更を含む保存の拒否、REST 直接の保存
- Table：CSV の往復、カード表示のスクリーンリーダーでの読み上げ
- CSSツール：拒否規則の網羅（エスケープ表記での回避を含む）、履歴、要素CSSのスコープ
- 新ブロック：キーボード操作（スライダー・モーダル・ホットスポット・ビフォーアフター）、JS 無効時、`prefers-reduced-motion`
- デュアルプレビュー・タイムライン：大きなページでの負荷、取り消しの段数
- 翻訳：WebGPU のない環境での案内、モデル取得の中断と再開、一括ジョブの再開、Polylang の言語リンク
- Adobe Fonts：無効なプロジェクトID、キット変更時の書体の更新
- Assist：各事業者の実キーでの送受信とモデル一覧、キー失効・上限・タイムアウトの表示、Ollama の CORS（`OLLAMA_ORIGINS`）、送信内容に秘密情報が含まれないこと、回数上限
- 全体：PHPCS・PHPStan・既存 E2E の回帰
