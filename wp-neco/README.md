# WP-NECO（開発リポジトリ・非公開）

WordPress ブロックテーマ「WP-NECO」と専用プラグイン「WP-NECO」（モジュール式）の開発リポジトリ。

- 設計書：`../WP-NECO-architecture-design-04.md`（改訂3）
- 判断事項：`../WP-NECO-decisions.md`
- 元の仕様資料：`../wordpress-theme-development-spec.md`、`../WP-NECO-design-addendum-2026-11-10.md`、`../WP-NECO-design-addendum-03.md`

設計資料はリポジトリの1つ上のフォルダーにあり、ユーザーが直接編集する。このリポジトリには含めない。

## 構成（設計書 §13.1）

```
wp-neco/
├─ theme/      ブロックテーマ（M0 で作成）
├─ plugin/     専用プラグイン（M0 で作成）
├─ packages/   共有 JS（@neco/*）
├─ legacy/     既存7点の原本とテスト（参照用・読み取り専用・配布物に含めない）
├─ tests/      PHPUnit / Playwright / Jest / fixtures
├─ tools/      ビルド・署名・リリース
└─ docs/       開発用メモ（出所監査の記録など）
```

## 前提

- WordPress 7.1 以上（D-01）。M0 の PHP 検証は暫定で 8.3、発売時の最低版は D-41 で再確認
- `@wordpress/scripts` ＋ TypeScript（D-03）
- テーマはプラグイン必須（D-33）
- ブロックは `neco/*`、表示名は「WP-NECO 〇〇」（D-05）

## 進み具合

| 段階 | 状態 |
| --- | --- |
| M0 基盤 | 実装済み（2026-11-11）。CI は 2026-11-12 に設定（初回実行は未確認） |
| M1 既存機能の作り直し＋制作体験の核 | 主要機能を実装・検査済み（2026-11-11）。検査で残った設計との差分を 2026-11-12 に実装（未検査）。`docs/m1-audit-2026-11-11.md`、`docs/m1-implementation-2026-11-12.md` を参照 |
| M2 機能の拡充 | 主要機能を実装（2026-11-12、未検査）。`docs/m2-implementation-2026-11-12.md` を参照 |
| M3 初版の機能完成 | 主要機能を実装（2026-11-12、未検査）。`docs/m3-implementation-2026-11-12.md` を参照。検査後に機能凍結 |
| M4 発売準備・監査 | 未着手 |

M0 に含まれるもの：モジュール基盤（13モジュールの定義と有効・無効）、設定レジストリ・継承の解決・保存、型別サニタイザー、権限、秘密情報の暗号化、外部通信の窓口、ロック、マイグレーション、監査ログ、ブロックの永続ID（necoId）、CSS 出力、使用分だけのアセット読込、REST（modules / settings / site / motion/effects）、管理画面「WP-NECO」、テーマの骨組み（theme.json・テンプレート・パーツ・スタイル5種・ブロックスタイル）、エフェクト辞書（177件）、出所監査の第1回。

M1 に含まれるもの：
- Motion：ランタイム（登場・ループ・パララックス・背景パララックス・スクロールでのぼかし表示・ピン止めシーン）と既存資産由来のエフェクト（ready 126件、`docs/effects-map.md`）
- Studio：設定検索（現在値・層の表示、該当コントロールのハイライト）・要素→設定（公開ページの「この要素を調べる」を含む）・簡易インスペクター（出所表示・個別指定の解除）・ドラッグ調整（余白・幅・高さ・間隔、トークン吸着、端末別）・クイック挿入
- Layout：表示切替（F11、ページ → テンプレート → サイト）・ヘッダー挙動・記事一覧（F07 方式①固定ページ・方式②投稿アーカイブ、端末別の列数）
- ブロック（14種）：コンテナ（F10）、埋め込み（F02）、ヒーロー／スライド（F06）、カード、パンくず、見出しデザイン（Midashi 後継）、テーブル（Tablexcel 後継、Table モジュール）、シェイプカバー／スプリット／画像＋文章ボックス／ピン止め（Suzaku 後継）、レイヤー／レイヤー項目
- Fonts：WordPress フォントライブラリ経由（持ち込み含む）、Google Fonts の一覧は既定で非表示（D-23）、使用書体だけの @font-face 出力、和文の代替スタック自動付加、管理画面「フォント」（プレビュー・読込確認・使用箇所）

M2 に含まれるもの：縦書き（F09）、納品先編集者ロール、Table の CSV・スマホのカード表示、ページCSS・要素CSS、M2 ブロック14種（マーキー・ギャラリー・スライダー・比較表・言語切替・スクロールシーンほか）、デュアルプレビュー、タイムラインUI（F01）、35エフェクト候補の残り、プリセット60点、Translate（ブラウザ内の PLaMo 3・Polylang・一括ジョブ）、Adobe Fonts、Assist（読み取り系・OpenAI／Anthropic／Gemini／ローカルLLM）。

M3 に含まれるもの：エフェクトの残り（レンズ・吸い寄せ・めくり・SVG 描画・常時横スクロール・スクロール動画・横スクロール・パターン・境界線）、カスタムカーソル（F03）・ローディング（F04）・ページの切り替え、M3 ブロック（パラパラ F08・360度ビューア・ステップ・インタラクティブ動画・シミュレーター・グラフ・絞り込み一覧・条件付き表示・動的データ・広告枠）、広告（F05、手動・自動挿入）、スパム対策（Turnstile 任意）、公開前チェック、日本語ガイド・猫ナビ、AIアシストの編集支援（変更案の確認と適用）と Abilities API。

M1 で未対応（後続で対応）：ヒーローのエディター内スライド切替、要素ごとのタイムライン（M2）、画像＋文章ボックスの部品ごとのスクロール速度、Fonts のウェイト単位の絞り込みと外部サービス（Adobe Fonts は M2）。

## 開発の手順

Node.js 24 LTS を使用する。テーブルの単体テストは Node.js の TypeScript 読込機能を使う。別の OS で取得した `node_modules` は再利用せず、`npm ci` でロックファイルから依存関係を入れ直す。

```bash
npm ci               # 初回・依存関係の更新後（OS ごとのバイナリーと実行権限も復元）
npm run build        # plugin/build/ にエディター用スクリプトを出力
npm run typecheck    # TypeScript の型検査
npm run link:local   # ローカルのテストサイトに theme/ と plugin/ をリンク（初回のみ）
npm run test:php     # 基盤・Motion・Layout・Blocks・Fonts のサーバー側検査
npm run test:js      # テーブル・ドラッグ調整のモデル単体テスト（Node）
npm run test:e2e     # ブラウザー検査（headless Chrome。管理者セッションは WP-CLI で発行）
bash tests/module-toggle.sh   # モジュールの有効・無効で REST とクラスが出入りすることを確認
node tests/e2e/a11y.mjs       # axe によるアクセシビリティ検査（代表ページ、PC・スマホ幅）
composer install && composer lint:php && composer analyse   # PHPCS（WPCS）と PHPStan
NECO_WP_PATH=… NECO_WPCLI=… vendor/bin/phpunit             # PHP 検査を PHPUnit から実行
```

ローカルのテストサイトは Local の「tst」（WordPress 7.1.4 / PHP 8.2）。別の環境を使う場合は、リポジトリ直下に `.env.local` を作り、`tools/wp-local.sh` の先頭にある `NECO_LOCAL_*` を上書きする。

Linux / macOS では `NECO_LOCAL_SITE_PATH`、`NECO_LOCAL_PHP`、`NECO_LOCAL_WPCLI`（WP-CLI phar のパス）を指定できる。`NECO_LOCAL_PHP_INI` は必要な場合だけ指定する。Docker 等で WP-CLI を動かす場合は、実行可能なアダプターの絶対パスを `NECO_LOCAL_WP_COMMAND` に設定すると、WP-CLI の引数をそのまま渡す。`NECO_E2E_BASE` はサイトの URL、`NECO_E2E_CHROME` は Chrome / Chromium の実行ファイルを指定する。

## 補足

- プラグインとテーマのヘッダーは、テストサイトの PHP に合わせて `Requires PHP: 8.2` にしている（設計書の暫定値は 8.3）。発売時の最低版は D-41 で決める。
- Composer がこの PC にないため、autoload は `plugin/src/Autoloader.php`（PSR-4）で行っている。
- PHP テストは WP-CLI で動かす検査スクリプト。CI（`.github/workflows/wp-neco.yml`）では PHPUnit からこれらを実行する。視覚回帰・Lighthouse CI は未導入。
- 最新の M1 検査結果と設計との差分：[`docs/m1-audit-2026-11-11.md`](docs/m1-audit-2026-11-11.md)。`docs/acceptance-2026-11-11.md` は M0 時点の記録。

## クレジット

第三者の成果物（wllama、llama.cpp、効果の翻案元である iart-ai/web-animation-skills と onewave-ai/claude-skills。いずれも MIT）の著作権表示とライセンス全文は `plugin/CREDITS.md` と `plugin/licenses/` にあります。出所の詳細は [docs/provenance.md](docs/provenance.md) を参照してください。
