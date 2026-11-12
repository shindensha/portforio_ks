# WP-NECO M1 残項目の実装（2026-11-12）

[M1 検査報告書](m1-audit-2026-11-11.md) の「残る設計との差分」7件を実装した。**この段階では受入検査・合格判定は行っていない。** 検査は別途実施する（下の「検査で確認してほしいこと」を参照）。

## 実装した内容

| 設計 | 実装 | 主なファイル |
| --- | --- | --- |
| §7.8.4・F07 記事一覧：投稿アーカイブ方式、端末別の列数 | 管理画面「記事一覧」に「② 投稿アーカイブの見た目を変える」タブを追加。`home` / `archive` テンプレートの記事一覧（`inherit` のクエリーループ）だけを管理対象のループに置き換え、テンプレートのカスタマイズ（`wp_template`）として保存する。再実行は管理対象だけを更新。サイトエディターで編集済みのテンプレートや、管理対象を外したテンプレートは、明示的に選ぶまで変更しない。「テーマの既定に戻す」で WP-NECO が管理するカスタマイズだけを削除。件数・並び順はアーカイブのメインクエリーに反映。列数はPC・タブレット（自動／1〜4）・スマホ（自動／1〜2）を選べ、両方式で使える。列数指定の CSS は使用ページだけ読み込む | `plugin/src/Modules/Layout/PostListArchive.php`、`PostList.php`、`PostListScreen.php`、`Module.php`、`plugin/modules/layout/assets/post-list.css` |
| §7.1.5・§7.8.1・F10 ドラッグ調整 | 選択中のブロックに、余白（padding 4辺・margin 上下）、画像の幅・高さ、カラムの幅、コンテナの列の間隔のハンドルを表示（キャンバス外のオーバーレイで、ブロックのマークアップと読み順は変えない）。ドラッグはスペーシングトークンに吸着してトークン参照のまま保存、Shift で10単位、Alt で1px。キーボードは矢印で前後のトークン、Shift で10、Alt で1、Delete で解除。確定はドラッグ終了時の1回だけなので取り消しは1段。PCの値はブロック自身の属性（サイドバーの寸法と同じ属性）に保存し、プレビューがタブレット・モバイルのときは `necoSize[device]` に保存（バッジ表示）。サイドバー「サイズ（WP-NECO）」で同じ値を数値入力・解除できる。ブロックツールバーでハンドルの表示を切り替え可能 | `packages/studio-editor/src/drag/*`、`plugin/src/Core/Style/DeviceSizes.php`、`packages/editor-core/src/neco-id.ts`、`StableId.php` |
| §7.1.1–7.1.3 Studio | 設定検索の各結果に現在値と層（このページ／テンプレート／サイト共通／テーマの既定）を表示。「開く」でページ設定パネルの該当コントロールをハイライトしてフォーカス。公開ページの管理バーに「🐾 この要素を調べる」を追加し、クリックした要素の編集画面へ移動（本文のブロックは投稿エディターで選択状態にする。ヘッダー・フッターはテンプレートパーツ、その他はテンプレートのサイトエディター）。インスペクターに「WP-NECO の出所」（このブロックの個別指定の属性名と値、端末別の値）と「個別指定を解除して共通値へ戻す」（取り消し1段）を追加 | `packages/studio-editor/src/search-panel.tsx`、`data.ts`、`block-panel.tsx`、`select-from-url.ts`、`plugin/src/Modules/Studio/Module.php`、`plugin/modules/studio/assets/pick.*` |
| §7.3.4・F02 汎用 oEmbed | 編集時に WordPress が知っている提供元の公式エンドポイントだけで取得（discovery なし）し、表示用のマークアップを許可リストで清浄化して属性に保存。公開時は取得せず、保存済みマークアップを毎回同じ規則で再清浄化（スクリプト・イベント属性の除去、iframe は HTTPS かつ元URLまたは提供元エンドポイントのサイトのみ）。既定はファサードで、マークアップは不活性な `<template>` に入れ、クリックまで提供元と通信しない。外部サムネイルは初期表示に含めない。保存済みマークアップがない旧ブロックは公開ページでリンク表示とし、エディターで再取得ボタンを出す | `plugin/src/Modules/Blocks/OEmbedHtml.php`、`EmbedController.php`、`packages/blocks/smart-embed/*` |
| §7.8.2 ヒーローのスマホ配置 | スライドに「スマホでの位置」（`mobileContentPosition`、既定は PC と同じ）と、スマホ用画像の焦点（`mobileFocalPoint`）を追加。未設定のスライドは保存マークアップが変わらない。位置の CSS をクラスの完全一致に書き換え、スマホ用クラスが PC の規則に一致しないようにした | `packages/blocks/hero-slide/*`、`packages/blocks/hero/style.css` |
| §7.8.3 表示切替のテンプレート既定値 | 表示切替6項目に template 層を追加（`neco_templates[slug].display.*`）。解決順はページ → テンプレート → サイト → 既定。公開時は表示中のテンプレートの ID を文脈に渡す。サイトエディターでテンプレートを開くと「このテンプレートの表示（WP-NECO）」パネルで設定でき、REST `neco/v1/template`（サイトのデザイン権限）で保存する | `plugin/data/registry/*.json`、`Store.php`、`Resolver.php`、`SiteController.php`、`Display.php`、`packages/layout-editor/src/index.tsx` |
| §11.5・§13.2–13.3 品質ゲート | GitHub Actions を追加：TypeScript・ESLint・ビルド差分・JS 単体・PHP 構文・PHPCS（WPCS、PHPCompatibilityWP）・PHPStan（レベル5）、npm / Composer の依存監査、WordPress 7.1.4 × PHP 8.2 / 8.3 での PHP 検査（PHPUnit から既存の検査スクリプトを実行）・モジュール切替・E2E・axe による a11y 検査 | `.github/workflows/wp-neco.yml`、`composer.json`、`phpcs.xml.dist`、`phpstan.neon.dist`、`phpunit.xml.dist`、`tests/phpunit/*`、`tests/ci/*`、`tests/e2e/a11y.mjs` |

## 実装中に追加・更新したテスト（参考）

途中まで実行した結果。最終状態での全件実行はしていない。

- PHP Layout：テンプレート既定値（層の優先順、REST の権限）、端末別列数、アーカイブ方式（作成・更新・編集済みの保護・置換・既定に戻す・メインクエリー・権限）を追加し、107件合格を確認
- PHP Blocks：汎用 oEmbed（編集時の取得と清浄化、公開時に通信しないこと、改ざんされた属性の再清浄化、旧ブロックのリンク表示）を追加し、88件合格を確認。端末別サイズ（DeviceSizes）を追加したが、最終修正後は未実行
- JS：ドラッグ調整のモデル（吸着、キー操作、保存先、解除）5件合格
- 既存の E2E は変更前の環境で213件合格。今回の機能の E2E は未追加

## 検査で確認してほしいこと

- F07：管理画面からのアーカイブ方式の確認画面・適用・既定に戻す、サイトエディターで見た結果、ブログのトップとカテゴリー一覧の表示、端末別列数の実表示
- F10：各ハンドルのドラッグ・キーボード操作、トークン吸着、Shift / Alt、取り消し1段、タブレット・スマホ表示での端末別保存とバッジ、公開ページでの端末別の値（インライン style からの移し替えを含む）、サイドバー数値入力との一致
- Studio：検索結果の現在値、ハイライト、管理バーからの要素選択（本文・ヘッダー・フッター・その他）、出所表示と解除
- F02：実在の提供元（SoundCloud、Spotify、X 等）での取得とファサード、JS 無効時のリンク、旧ブロックの再取得
- ヒーロー：スマホでの位置・焦点の表示、既存スライドの保存形式が変わらないこと
- F11：テンプレートパネルからの設定と公開表示、ページ設定・サイト設定との優先順
- CI：初回実行で PHPCS・PHPStan の既存コードへの指摘が出る可能性がある（基準の調整または修正が必要）
- 視覚回帰・Lighthouse CI・複数ブラウザーは未導入
