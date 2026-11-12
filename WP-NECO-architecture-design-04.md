# WP-NECO 詳細設計書 04 — テーマ＋専用プラグイン

**作成日** 2026年11月10日（JST）
**改訂1** 2026年11月10日：`WP-NECO-decisions.md` の回答（D-01〜D-36）と、`plugin/` に追加された開発フォルダー（テスト一式、Midashi Designs、PLaMo 3 8B ローカル起動用ファイル）を反映。推奨案と異なる回答は D-05（ブロック名を `neco/*` に改名）、D-15・D-16（初版で全エフェクト・全ブロックを目指す）、D-33（プラグイン必須）、D-30（販売は Square を想定）。
**改訂2** 2026年11月10日：D-37〜D-40 の回答を反映（8B 高品質モードを追加、ローカル Git リポジトリ、旧コンテンツの変換ツールとシーン用投稿タイプを廃止）。
**改訂3** 2026年11月10日：会話と要約3本を照合し、追加11機能の受入条件、サポート・コメント対策、更新と発売の安全条件を具体化。動作環境と運用上の未決事項は §14.4 に追記。
**改訂4** 2026年11月12日：ユーザーの方針（全機能を完成させてから販売準備・SEO・コード監査を行う）に合わせ、マイルストーンの M3 以降を組み替え（§13.4）。M3 はテーマの機能に関する項目だけの「初版の機能完成」とし、M2 と並行していた発売準備（旧 RC）を、M3 完了後に行う **M4「発売準備・監査」** とした。購入ID・更新配布・保証・サポート窓口・Feedback・SEO の点検・コード監査は M4。M0〜M2 は変更なし。

**基準資料** `wordpress-theme-development-spec.md`（以下「仕様メモ」）、`WP-NECO-design-addendum-2026-11-10.md`（以下「追補02」）、`WP-NECO-design-addendum-03.md`（以下「追補03」）、`plugin/` 内の既存資産（§1）と [参照チャット「WordPressテーマの不満点整理」](chatgpt-conversation://6af12e09-ef4c-83ee-937e-3de86c71bd6c)
**目的** 3つの資料で「方針」「提案」とされた内容を、実装に着手できる粒度のアーキテクチャ、データモデル、モジュール仕様、移行手順、セキュリティ設計、開発工程に落とし込む。ユーザーの判断が必要な事項は別ファイル **WP-NECO-decisions.md** にまとめる（§14）。

**資料の使い分け**　ユーザーが回答した判断事項を優先し、実装と受入判定は本書の最新版を参照する。仕様メモ・追補02・追補03は背景、候補一覧、当時の提案の参照元とする。

| 記号 | 意味 |
| --- | --- |
| **【確定】** | 既存資料で方針として決まっている事項 |
| **【設計】** | 本書で具体化した設計（判断がない限りこの内容で進める） |
| **【推奨】** | 選択肢があり、本書が推奨する案（判断済みの項目は【確定 D-xx】に置き換えた） |
| **【要検証】** | 試作・実機・公式資料での確認が必要 |
| `D-xx` | `WP-NECO-decisions.md` の判断事項番号 |

---

## 目次

1. 既存プラグインの棚卸し結果（コード調査）
2. 全体アーキテクチャ
3. 動作環境と技術選定
4. テーマ設計（WP-NECO Theme）
5. 専用プラグイン設計（WP-NECO Core とモジュール基盤）
6. 設定レジストリ・継承モデル・CSS出力
7. モジュール別詳細設計
8. 既存プラグインの統合・移行手順
9. データモデル一覧
10. REST API・権限設計
11. セキュリティ・プライバシー設計
12. 性能設計
13. 開発体制・品質保証・リリース工程
14. 判断が必要な事項（別ファイル）
15. 付録（命名規則、スキーマ例）
16. 参照要件と受入シナリオ

---

## 1. 既存プラグインの棚卸し結果（コード調査）

仕様メモ§5では既存の自作プラグインを4種としていたが、`plugin/` フォルダーには配布ZIP6点と、開発フォルダー（改訂1で追加）が入っている。開発フォルダーで新たに確認したのは、Midashi Designs（7点目）と PLaMo 3 Translate 8B のローカル起動用ファイル。ソースを読んだ結果を以下にまとめる。

| 開発フォルダー | 中身 |
| --- | --- |
| `WP Suzaku Box/` | Suzaku の開発版。`tests/`（Node・ブラウザ検証、フィクスチャ、結果JSON）、旧版ZIP（1.12.0〜1.16.1）、`.git/`（Git履歴あり） |
| `wp_tablexcel/` | Tablexcel の開発版。`tests/`（モデル単体、E2E、操作、スクロール）、`tools/`（パッケージ作成、WordPress Playground）、`TESTING.md`（WP 7.1.3/PHP 8.3 と WP 6.3/PHP 7.4 で検証済み） |
| `WP_parallax/` `wp_3dan/` | 配布ZIPと同じソース（テストなし） |
| `midashi_JP/` | **Midashi Designs 2.0.0**（見出しデザイン30種のブロック。後述 #7） |
| `PLaMo3/` | **PLaMo 3 Translate 8B（Q4_K_M）をPCで動かす起動スクリプト**（`llama-server` を Vulkan で `127.0.0.1:18763` に起動）とチャットテンプレート、ライセンス。スクリプトが参照する `runtime/`（llama-server）・`web/`（翻訳画面）・モデル本体（.gguf）は入っていない（後述 #8） |
| HTML-NE | 元ソースはなし（ユーザー確認済み）。実行ファイルの `resources/app.asar` 内のJSが唯一のソース |

### 1.1 一覧

| # | 名称／版 | 仕様メモ上の対応 | 種別 | 動作要件 | 保存形式 | 統合先モジュール |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Parallax Studio** 1.0.0 | MOD-01 パララックス | WPプラグイン（独自エディター） | WP 6.0+ / PHP 7.4+ | CPT `pxs_scene` ＋ post meta `_pxs_scene`（JSON、`version:1`）。呼び出しはショートコード `[parallax_scene id]` と動的ブロック `parallax-studio/scene` | Motion |
| 2 | **Suzaku Shaped Cover** 1.16.1 | MOD-03 写真＋文字 | WPプラグイン（4ブロック） | WP 6.2+ / PHP 7.4+ | 静的保存ブロック `suzaku/shaped-cover`（79属性）、`suzaku/split-cover`（55）、`suzaku/image-text-box`（51）、`suzaku/pinned-box`（44）。旧保存形式の deprecated を v11〜v14 分保持 | Blocks（＋Motion） |
| 3 | **Tablexcel** 1.2.1 | MOD-02 Excel風表 | WPプラグイン（1ブロック） | WP 6.3+ / PHP 7.4+ | 静的保存ブロック `tablexcel/table`。属性 `data`（object）・`caption`・`headerRow` と保存HTMLの両方に内容を持つ。`core/table` からの変換あり | Table |
| 4 | **PLaMo 3 Translation Drafts** 1.0.0 | MOD-04 多言語化 | WPプラグイン | WP 6.9+ / PHP 7.4+ / **Polylang 3.7+ 必須** / Chrome・Edge（WebGPU） | 翻訳結果は通常の投稿（下書き）。翻訳関係は **Polylang** が保持。REST `plamo3-drafts/v1/posts/{id}` | Translate |
| 5 | **Quick Inserter 3段** 1.0.0 | （資料に記載なし） | WPプラグイン（エディターUI拡張） | WP 6.2+ / PHP 7.4+ | option `qi3dan_fixed_blocks`（固定4枠） | Studio |
| 6 | **HTML-NE** 1.5.0 | （資料に記載なし） | **Windows用デスクトップアプリ**（Electron、Monaco Editor、jQuery 4同梱） | Windows 10/11 x64 | `.htmlne` プロジェクトファイル、AppData の settings.json。AI相談は Gemini API（無料枠のみ） | Studio（機能移植）。デスクトップ版は製品と別扱い【D-09 確定】 |
| 7 | **Midashi Designs** 2.0.0 | （資料に記載なし） | WPプラグイン（1ブロック＋設定画面） | WP 6.2+ / PHP 7.4+ | ブロック `midashi-designs/design-heading`（save は null の動的ブロック）、ショートコード `[mjh_heading]`、option `mjh_options`（キーカラー・サブカラー・アニメーション既定）。30デザイン、8カラーテーマ、自動連番、登場アニメーション7種 | Blocks（見出し）＋Motion |
| 8 | **PLaMo 3 Translate 8B ローカル起動** | 仕様メモ MOD-04 の「PCで実行」に相当 | Windows用起動スクリプト（llama-server、Vulkan GPU） | Windows、GPU（Vulkan） | なし（ローカルHTTPサーバーとして翻訳画面を提供） | Translate の任意エンジン「高品質モード」【確定 D-37】 |

### 1.2 資料との相違点・設計に影響する発見

| # | 発見 | 影響と本書での扱い |
| --- | --- | --- |
| F-1 | **翻訳は「利用者のPCアプリ」ではなく「編集者のブラウザ内（wllama＋WebGPU、WASM）」で推論している。** モデル（Q4_0、約548MB）はブラウザがHugging Faceの公式配布元から取得し、サイトデータにキャッシュする。 | 仕様メモ I18N-01 の「PCアプリとWordPressを接続（Application Passwords）」は現行方式では不要。PCへのインストールなしで動く利点が大きいため、ブラウザ実行を継続する【確定 D-11】。 |
| F-2 | **翻訳の言語管理・URL・言語切替・hreflang は Polylang に依存。** 自前の対応表は持っていない。 | 仕様メモ I18N-03/06 を自前で作ると工数が大きい。初版は Polylang アダプター経由とし、将来の差し替えに備えて抽象化する【確定 D-10】。 |
| F-3 | 翻訳対象は core ブロックのみ。独自ブロック（Suzaku・Tablexcel・パララックス）は「未対応のカスタムブロック」として原文のまま。インライン装飾で区切られた文はテキストノード単位で訳すため文脈が切れる。 | Translate モジュールで「翻訳可能属性の宣言」と「インライン装飾を保ったままの文単位翻訳」を追加する（§7.5）。 |
| F-4 | Parallax Studio は **Google Fonts を CDN（fonts.googleapis.com）から直接読み込む**。フォント一覧は独自定義（`pxs_fonts` フィルター）。 | 追補03のフォント方針（WordPress側からの配信を優先）と不一致。Fonts モジュールへ集約し、ローカル配信を既定にする【確定 D-23】。 |
| F-5 | Parallax Studio の全画面表示は `template_include` で独自PHPテンプレートに差し替えている。 | ブロックテーマでは、テーマのブロックテンプレート「キャンバス（ヘッダー・フッターなし）」に置き換える。 |
| F-6 | スクロール演出の実行エンジンが3系統ある（Parallax Studio `frontend.js`、Suzaku `view.js`、今後の共通エフェクト）。 | 共通 Motion ランタイムへ段階的に統合する（§7.2）。初期は既存ランタイムを包んで動かし、表示の一致を確認してから置き換える。 |
| F-7 | Suzaku の README は 2,000項目超の Node テストに言及しているが、配布ZIPに `tests/` は含まれない。 | 【改訂1】開発フォルダー `WP Suzaku Box/tests/` と `wp_tablexcel/tests/` で確認できた。統合後の回帰テストの土台として取り込む（§13.3）。Parallax Studio・Quick Inserter・PLaMo 3 Drafts・Midashi Designs にはテストがないため、統合時に新規作成する。 |
| F-8 | Suzaku の色属性は HEX 直書き（例 `buttonColor`）。テーマのトークンを参照できない。 | 統合時に `var:preset|color|slug` 形式も受け付けるよう拡張し、既存のHEX値はそのまま保持（§8.2）。 |
| F-9 | Tablexcel は属性と保存HTMLの両方にセル内容を持つ。サーバー側でHTMLだけ翻訳すると、エディターで開いたときにブロック検証エラーになる。 | 翻訳結果の適用はブラウザ側で `wp.blocks` を使って行い、属性→保存HTMLを再生成する方式にする（§7.5.6）。 |
| F-10 | 作者表記が「Suzaku」「Tablexcel」等で、Suzaku は Shape Divider App の操作を参考にした独自実装と記載。PLaMo の同梱物に wllama 開発ビルドと公開WebGPUデモのMIT部分を含む。HTML-NE は Electron / Chromium / Monaco / jQuery のライセンスを同梱。 | 【改訂1】ユーザー回答：全点をユーザーがAIに作らせたもの。第三者コードの混入は未確認。→ M0 に**コード出所監査**（§13.6）を追加し、問題のある箇所は機能を保ったまま書き直す。作者表記は統合時に WP-NECO に統一。参考：Suzaku の形状データは 1440×120 座標の単純な直線・曲線パスで、コード上に Shape Divider App への参照はない（初回の簡易確認。監査で確定する）。 |
| F-11 | Parallax Studio の資産が大きい：登場・退出アニメーション60種以上、ループ35種以上、背景切替28種、端末別レイアウト、Undo/Redo、スナップ。 | 追補02 §2 の「35エフェクト」の多くはこの定義（`presets.js`）を流用できる。共通エフェクト辞書の初期データにする。 |
| F-12 | HTML-NE の「要素検証 → CSSに書き込み」「Flex/グラデーション生成」「アニメーション生成」「AI相談（挿入前確認・取り消し）」は、仕様メモ§4のCSSインスペクター／ページ別CSS、追補02 §8 の Assist と機能が重なる。 | WP内で再実装する際のUI仕様の参考にする（§7.1.8）。デスクトップアプリは製品と別扱い【確定 D-09】。元ソースがないため、移植は `app.asar` 内のJSを読んで仕様を把握し、WP用に新規に書く。 |
| F-13 | 既存プラグインはすべて**ビルド不要の素のJS**（`wp.element.createElement`）。 | ビルド環境を導入する【確定 D-03】。 |
| F-15 | 【改訂1】Midashi Designs は見出し装飾30種、キーカラー／サブカラーの独自設定、登場アニメーション7種を持つ。 | 色はテーマのトークン（accent-1/accent-2）に統合し、独自の色設定画面は Global Styles に一本化。登場アニメーションは Motion のエフェクト辞書へ移す。テーマのブロックスタイル（見出し）と役割が重なるため、見出し装飾はこのブロックに集約する（§4.6）。 |
| F-16 | 【改訂1】PLaMo 3 は2系統ある：①ブラウザ内の 0.8B（WordPressプラグイン）、②PC上の llama-server で動く 8B（起動スクリプト）。②は `runtime/`・`web/`・モデル本体がフォルダーに無く、WordPressとの連携部分もない。 | 翻訳の実行方式は①に確定（D-11）。②は「高品質モード」の任意エンジンとして扱う【確定 D-37】。`runtime/`・`web/` は存在しないため（D-37 回答）、M2 で WordPress 連携込みで作り直す（§7.5.11）。 |
| F-14 | 既存コードのセキュリティ実装は概ね良好（nonce＋権限確認、入力の許可リスト検証、`$wpdb->prepare`、`unfiltered_html` を持たないユーザーへの `wp_kses_post`、翻訳グループのCASロック）。 | 共通基盤（Sanitizer、REST基底クラス、ロック）に昇格させて全モジュールで再利用する。 |

### 1.3 再利用する資産

| 資産 | 出所 | 再利用先 |
| --- | --- | --- |
| サニタイズ関数群（`num/in/slug/color/gradient/url/bgval`） | `PXS_Data` | Core `Sanitizer`（型付き設定値の検証） |
| アニメーション辞書（登場・退出・ループ・背景切替） | `presets.js`、`frontend.css` | Motion のエフェクト辞書・プリセット初期データ |
| 端末別レイアウトの継承（未調整項目は大きい画面の値を継承） | `sanitize_box`、Parallax エディター | 設定レジストリの端末別継承ルール（§6.2） |
| 形状プリセット、背景モード（単色・グラデ・2色パターン）、タイピング、ピン止め | Suzaku `design.js` | Blocks 共通デザインパネル、Motion エフェクト |
| Excel風の範囲選択・結合・IME対応・TSV貼り付け | Tablexcel `model.js` / `editor.js` | Table モジュール本体 |
| ブロック解析と文字列抽出（`WP_HTML_Tag_Processor`、保護タグ） | PLaMo `Content` | Translate の抽出器 |
| 翻訳グループのCASロック（options の一意キー） | PLaMo `acquire_lock` | Core `Lock` サービス（翻訳ジョブ、プリセット適用、更新処理） |
| 3段クイックインサーター | Quick Inserter | Studio の挿入UI拡張 |
| 要素検証・CSS書き戻し・AI提案の挿入前確認 | HTML-NE | Studio インスペクター、Assist のUI仕様 |

---

## 2. 全体アーキテクチャ

### 2.1 配布単位

【確定 D-04・D-33】**テーマ1本＋専用プラグイン1本（内部はモジュール式）。テーマはプラグイン必須**。製品内の独自機能・ブロックの表示名はすべて「WP-NECO 〇〇」に統一する（D-05 回答）。

| 配布物 | スラッグ（仮） | 役割 |
| --- | --- | --- |
| WP-NECO Theme | `wp-neco` | ブロックテーマ。テンプレート、テンプレートパーツ、`theme.json`（デザイントークン）、スタイルバリエーション、基本パターン、日本語タイポグラフィ、標準ブロックの外観 |
| WP-NECO（専用プラグイン） | `wp-neco-core`（表示名 WP-NECO） | モジュール基盤＋13モジュール（Studio / Motion / Blocks / Table / Translate / Fonts / Assist / Layout / Ads / Feedback / AntiSpam / Updater / Code）。テーマを変えても残るべき機能とデータを持つ |
| （製品外）HTML-NE | — | 製品とは別扱い。機能だけを Studio に移植【確定 D-09】 |

**公式サイトの責務【設計】**　販売・購入資格、更新配布、Feedback 受付、非公開の脆弱性窓口、購入者フォーラムを公式側で運用する。導入先の WordPress には管理画面の入口と必要な連携のみを置く（§7.10・§7.12・§7.14）。

**責務分割の原則【設計】**

1. **コンテンツに埋め込まれるもの（ブロック、エフェクト、表、翻訳、広告枠、フォント設定）はプラグイン側**。テーマを変えてもデータと表示が残る。
2. **サイトの見た目の初期値（テンプレート、トークンの初期値、パターン）はテーマ側**。
3. 【改訂1・D-33】**テーマはプラグイン必須**。テンプレート・パーツ・パターンで NECO ブロックを自由に使ってよい。プラグイン非有効時の扱いは §4.8（致命的エラーを出さず、有効化を促す）。
4. プラグインは他のブロックテーマでも動作させる（コンテンツをテーマ変更後も残すため）。テーマ固有の機能（ヘッダー挙動、ページ単位のヘッダー表示切替など）は「WP-NECO Theme 使用時のみ」と管理画面に明示する。

### 2.2 レイヤー構成

```
┌───────────────────────────────────────────────────────────────────────┐
│ 編集UI層（管理画面・ブロックエディター・サイトエディター）            │
│  Studio: 設定検索 / 要素→設定 / インスペクター / デュアルプレビュー /  │
│          ドラッグ調整 / プリセットライブラリ / ページCSS / ガイド      │
│  Motion: エフェクトパネル / タイムライン                              │
│  Assist: 相談・操作ガイド・診断・変更提案パネル                        │
├───────────────────────────────────────────────────────────────────────┤
│ ブロック層                                                             │
│  core/* の拡張（属性追加・パネル追加・render_block での出力付加）      │
│  neco/* ブロック（既存プラグインのブロックも neco/* に改名して収容）  │
├───────────────────────────────────────────────────────────────────────┤
│ 共通サービス層（WP-NECO Core）                                         │
│  ModuleManager / SettingsRegistry / Resolver / TokenBridge /           │
│  StyleCompiler / AssetManager / PresetStore / ConditionEngine /        │
│  Sanitizer / Caps / RestBase / SafeHttp / Lock / Migrator / Exporter / │
│  Logger / I18n                                                         │
├───────────────────────────────────────────────────────────────────────┤
│ WordPress 標準                                                         │
│  theme.json・Global Styles・Font Library・Block API・Interactivity API・│
│  Script Modules・Abilities API・Command Palette・Revisions・REST・Cron  │
├───────────────────────────────────────────────────────────────────────┤
│ 外部（任意・利用者が選択）                                             │
│  Polylang / Hugging Face（PLaMoモデル取得）/ AI API・Ollama /          │
│  Adobe Fonts 等 / Cloudflare Turnstile / 公式更新サーバー              │
└───────────────────────────────────────────────────────────────────────┘
公開ページ：保存済みHTML＋使用中の機能のCSS/JS。サーバー側の外部通信は公開ページの描画経路から分離する（§11.2）。
```

### 2.3 公開ページの描画フロー【設計】

ブロックテーマではテンプレートのブロック描画が `wp_head` より前に実行される。これを利用し、**描画中に「使われた機能」を収集し、head で必要なCSSだけを出力**する。

```
template-loader
  └ get_the_block_template_html()            ← ブロック描画（render_block フィルター群）
       ├ Motion: necoFx 属性 → class / data-* / CSS変数を付加、使用エフェクトを記録
       ├ Blocks/Table: 使用ブロックを記録（block.json の style は WP が自動で必要分のみ読込）
       ├ Fonts: 使用フォントファミリー・ウェイトを記録
       ├ StyleCompiler: ブロック固有スタイル（necoId 単位）を Style Engine に登録
       ├ Ads: 自動挿入（the_content 優先度 8 で仮想ブロックを挿入）
       └ Layout: ページ設定によりヘッダー等のテンプレートパーツを抑止
  └ wp_head
       ├ AssetManager: 記録された機能のCSS（エフェクト別チャンク）を出力
       └ Fonts: 使用分の @font-face / 外部プロジェクトのタグ
  └ wp_footer
       └ 使用機能の Script Module（motion core＋使用エフェクトのみ）
```

---

## 3. 動作環境と技術選定

### 3.1 動作環境

| 項目 | 推奨 | 理由・代替 |
| --- | --- | --- |
| WordPress 最低版 | **7.1**【確定 D-01】 | レスポンシブスタイル、`theme.json` のブレークポイント設定、Tabs、状態別スタイルが標準で使える |
| PHP | **M0 の主検証環境は 8.3 を暫定採用**【設計】。発売時の最低版は D-41 で再決定 | D-02 の 8.1 は 2025年12月31日に PHP 公式のサポートが終了。発売時はセキュリティサポート中の系列を対象にする。[PHP サポート終了一覧](https://www.php.net/eol.php)・[サポート中の系列](https://www.php.net/supported-versions.php) |
| ブラウザ（公開側） | 最新2版の Chrome / Edge / Safari / Firefox、iOS Safari、Android Chrome | 動きは段階的強化。非対応ブラウザでも本文と画像が表示されること |
| ブラウザ（編集側） | 同上。**翻訳は WebGPU 対応の Chrome / Edge**（現行と同じ） | Safari・Firefox は翻訳不可と明示（CPU推論のフォールバックは速度の検証後に判断） |
| マルチサイト | 初版は「サイト単位で有効化」に対応。ネットワーク一括設定は後続【確定 D-34】 | |
| サーバー | 一般的な国内レンタルサーバー（PHP-FPM、MySQL 8 / MariaDB 10.6+） | 長時間処理・常駐プロセスを前提にしない |

### 3.2 技術選定【設計】

| 領域 | 採用 | 備考 |
| --- | --- | --- |
| テーマ形式 | ブロックテーマ（`theme.json` v3） | クラシックテーマ互換は対象外 |
| JSビルド | `@wordpress/scripts`（webpack）＋ TypeScript【確定 D-03】 | ブロックは `block.json`＋`render.php`／静的保存。既存の素のJSは段階的にTS化 |
| フロント実行 | **Script Modules**（`wp_register_script_module`）＋ **Interactivity API** | ライトボックス、モーダル、タブ、アコーディオン、カルーセル等の状態を持つUI |
| スクロール演出 | 自前の軽量ランタイム（IntersectionObserver＋単一 rAF ループ）。CSS Scroll-driven Animations は対応ブラウザでのみ使用 | GSAP 等の外部ライブラリは使わない（ライセンス・サイズ・依存の管理のため）。必要が生じたら再検討 |
| CSS | CSS カスタムプロパティ＋低詳細度（`:where()`）。**公開側の自製CSSは `@layer` に入れない**【確定 D-13】 | WordPress コアのブロックCSSはレイヤー外。レイヤー内のCSSはレイヤー外に詳細度に関係なく負けるため、自製CSSをレイヤー化すると上書きできなくなる |
| PHP構成 | 名前空間 `WPNeco\`、PSR-4（Composer の autoload を同梱、依存パッケージは最小限） | 依存を入れる場合は名前空間の書き換え（Strauss 等）を行い他プラグインとの衝突を防ぐ |
| 文字列 | `wp-neco` テキストドメイン、日本語を原文とし、英語訳を同梱 | 仕様メモ UX-07 |
| 編集UIのコマンド | WordPress Command Palette（`@wordpress/commands`） | 設定検索をコマンドパレットにも統合 |
| AI操作の登録 | Abilities API（6.9+） | Assist が呼べる操作を権限付きで登録 |
| コードエディター | WordPress 同梱の CodeMirror（`wp_enqueue_code_editor`）【確定 D-21】 | |

---

## 4. テーマ設計（WP-NECO Theme）

### 4.1 ディレクトリ構成

```
wp-neco/
├─ style.css                 テーマヘッダー（下記）
├─ theme.json                デザイントークン・設定・既定スタイル
├─ functions.php             require のみ（ロジックは inc/）
├─ screenshot.png
├─ readme.txt
├─ inc/
│  ├─ setup.php              theme supports、エディタースタイル、テキストドメイン
│  ├─ assets.php             基礎CSS、ブロック別CSS（wp_enqueue_block_style）
│  ├─ block-styles.php       register_block_style（ボックス、見出し、ボタン等）
│  ├─ patterns.php           パターンカテゴリ、プラグイン依存パターンの条件登録
│  └─ compat.php             プラグインの有無・版の判定、未有効時の案内（§4.8）、互換性警告
│                            ※ページ単位の表示切替とテーマの更新処理はプラグイン側に置く（D-33）
├─ templates/
│  ├─ index.html  home.html  front-page.html  single.html  page.html
│  ├─ archive.html  category.html  tag.html  author.html  search.html  404.html
│  ├─ page-canvas.html       ヘッダー・フッターなし（Parallax 全画面の代替）
│  ├─ page-wide.html         全幅コンテンツ
│  ├─ page-sidebar.html      サイドバー付き
│  ├─ single-sidebar.html
│  └─ page-landing.html      LP用（最小ヘッダー）
├─ parts/
│  ├─ header.html  header-transparent.html  header-minimal.html  header-centered.html
│  ├─ footer.html  footer-minimal.html  footer-columns.html
│  ├─ sidebar.html  post-meta.html  comments.html  breadcrumbs.html
├─ patterns/                 PHPパターン（後述 §4.5）
├─ styles/                   スタイルバリエーション
│  ├─ neco.json（既定） corporate.json  editorial.json  mono.json  dark.json  warm.json
│  ├─ colors/*.json          配色だけのパーシャル（部分適用用）
│  ├─ typography/*.json      文字だけのパーシャル
│  └─ blocks/*.json          セクションスタイル（ブロック単位の配色セット）
├─ assets/
│  ├─ css/ base.css  prose-ja.css  editor.css  blocks/core-*.css
│  ├─ images/  （サンプル画像は再配布可能なもののみ）
│  └─ fonts/   （同梱しない方針。§4.7）
└─ languages/
```

**style.css ヘッダー例（PHP は M0 の暫定値）**

```css
/*
Theme Name: WP-NECO
Theme URI: https://example.com/wp-neco/
Description: Natural Editing, Creative Output.
Version: 1.0.0
Requires at least: 7.1
Tested up to: 7.1
Requires PHP: 8.3
License: GNU General Public License v2 or later
Text Domain: wp-neco
Update URI: https://updates.example.com/wp-neco
NECO Requires Core: 1.0.0
*/
```

`NECO Requires Core`（独自ヘッダー、`extra_theme_headers` で読取）で、必要なプラグイン版を宣言する。プラグイン側は `NECO Requires Theme` を持ち、互換表（§13.5）と組み合わせて警告を出す。

### 4.2 theme.json のトークン設計【設計】

**色（`settings.color.palette`）** — 意味で命名し、スタイルバリエーションで値だけ差し替える。

| slug | 用途 |
| --- | --- |
| `base` / `base-2` / `base-3` | 背景（地・面・強調面） |
| `contrast` / `contrast-2` / `contrast-3` | 文字（本文・補助・無効） |
| `accent-1` / `accent-2` / `accent-3` | ブランド色・リンク・ボタン |
| `border` | 罫線 |
| `success` / `warning` / `danger` / `info` | 状態色（ボックス、フォーム、表） |

`settings.color.custom` は有効のまま（個別指定可）。**個別指定した値はトークン変更の影響を受けない**（仕様メモ§8.1 の例「アクセント色を変えても個別指定の表は維持」を満たす）。

**余白（`settings.spacing.spacingSizes`）** — 2xs〜3xl の9段階を `clamp()` の流体値で定義。`defaultSpacingSizes: false`。

**文字サイズ（`settings.typography.fontSizes`）** — xs〜4xl、`fluid` 有効。和文本文の基準は 16px（スマホ）〜17px（PC）。

**`settings.custom`（`--wp--custom--*` として出力）**

```jsonc
"custom": {
  "radius":   { "none": "0", "s": "4px", "m": "8px", "l": "16px", "pill": "9999px" },
  "shadow":   { "s": "...", "m": "...", "l": "..." },          // shadow.presets と併用
  "motion":   { "duration": { "fast": "200ms", "base": "400ms", "slow": "800ms" },
                "easing":   { "out": "cubic-bezier(.22,1,.36,1)", "inOut": "cubic-bezier(.65,0,.35,1)" },
                "reveal":   { "distance": "24px", "start": "85%" } },
  "header":   { "height": "72px", "heightMobile": "56px", "shrinkHeight": "56px" },
  "layout":   { "gutter": "clamp(16px, 4vw, 40px)" },
  "neco":     { "schema": 1 }
}
```

**ブレークポイント** — 7.1 の `theme.json` ブレークポイント設定を使う。値はモバイル ≤ 781px、タブレット 782〜1023px、PC ≥ 1024px（WordPress コアの既存の境界 781/782 に揃える）【確定 D-12】。

**レイアウト** — `contentSize: 760px`（記事の読みやすさ）、`wideSize: 1200px`。

### 4.3 日本語タイポグラフィ（`prose-ja.css`）【設計】

- 本文 `line-height: 1.85`、見出し `1.4`、`letter-spacing: .03em`（本文）。
- `line-break: strict`、`word-break: normal`、`overflow-wrap: anywhere`（URL のはみ出し防止）。
- 見出しは `font-feature-settings: "palt"` を既定。本文は既定なし（読みやすさ優先）。
- 和欧間スペースは CSS `text-autospace` を対応ブラウザで有効化（段階的強化）【要検証】。
- 既定フォントはシステムフォントスタック（外部通信なし）。Webフォントは Fonts モジュール／Font Library で追加（§7.6）。
- 縦書きの機能 CSS（`writing-mode: vertical-rl`・`text-orientation: mixed`）は Blocks が担当する。テーマの日本語タイポグラフィと組み合わせて検証する（§7.3.5）。

### 4.4 テンプレートとテンプレートパーツの方針

- ヘッダーパーツは4種を同梱し、Layout モジュール（§7.8）のヘッダー設定（固定・縮小・透明→通常・スマホ時の非表示）は **パーツ内の最上位グループブロックに属性として保存**する。プラグインがない場合は通常のヘッダーとして表示される。
- パンくずは `parts/breadcrumbs.html` に動的ブロック `neco/breadcrumbs`（プラグイン）を配置する。
- ページ単位のヘッダー/ロゴ/フッター表示切替（追補03 F11）は §7.8.3。

### 4.5 パターン（テーマ同梱分）

| カテゴリ | 例 | プラグイン依存 |
| --- | --- | --- |
| ヒーロー | 画像＋見出し＋ボタン（Cover）、分割、動画背景 | なし（core のみ）。拡張版は Blocks 側 |
| 記事装飾 | ポイントボックス、注意ボックス、Q&A、手順、比較表（core/table） | なし |
| 企業サイト | 会社概要、サービス3カラム、実績グリッド、沿革、CTA、料金表、お問い合わせ導線 | なし |
| ブログ | 著者ボックス、関連記事（Query Loop）、カテゴリー一覧 | なし |
| 記事一覧 | カード／リスト／グリッド（Query Loop） | なし（F07 の自動作成は Layout 側） |
| NECO拡張 | シェイプカバー、ピン止め、表、見出しデザイン、エフェクト付きギャラリー | **あり**（プラグイン必須のため常に登録。テーマ側のパターンも NECO ブロックを自由に使う） |

ブロック単位のプリセット（追補02 §5）はテーマのパターンではなく **プラグインの PresetStore**（§7.1.6）で管理する。テーマのパターンは「ページの骨組み」、プリセットは「選択中のブロックに適用する見た目・効果」と役割を分ける。

### 4.6 ブロックスタイル（`register_block_style`）

- `core/group`：ポイント、注意、警告、成功、引用風、カード、枠線のみ
- `core/heading`：テーマ側は「標準」「下線」の2種だけにし、装飾見出しは WP-NECO 見出しデザイン（`neco/heading`、Midashi Designs の30デザイン）に集約する（F-15）
- `core/button`：塗り、枠線、テキスト、矢印付き、丸
- `core/list`：チェック、番号丸、矢印（List の拡張は Blocks 側でアイコン選択を追加）
- `core/image`：角丸、影、枠、ポラロイド
- `core/table`：ストライプ、罫線なし、コンパクト

すべて CSS カスタムプロパティ参照で記述し、トークン変更に追従する。

### 4.7 フォントの同梱

日本語Webフォントは容量が大きく、書体ごとにライセンス確認が必要なため **テーマには同梱しない**【設計】。スタイルバリエーションで Noto Sans JP 等を指定する場合は、Font Library でのインストールを案内する（プラグイン有効時はワンクリック）。

### 4.8 プラグイン必須の扱い【確定 D-33】

| 場面 | 動作 |
| --- | --- |
| テーマ有効化時にプラグインが未導入 | 管理画面に「WP-NECO プラグインを有効にしてください」を表示し、同梱ZIPのインストール画面へ案内（テーマZIPと同じ購入ダウンロードに含める） |
| プラグイン非有効のまま公開ページが表示された | 致命的エラーを出さない。NECO ブロックはコアの仕様で「未対応ブロック」となり、静的保存ブロックは保存HTMLのまま、動的ブロックは何も出力しない。テンプレートは表示できる範囲で表示 |
| プラグインの版がテーマの要求（`NECO Requires Core`）より古い | 管理画面で警告し、更新を案内 |
| テーマの更新 | プラグインの Updater モジュールが `update_themes_{hostname}` でテーマも更新する。テーマ側にアップデーターは置かない |

プラグイン必須にしたことで、テーマ内の二重実装（ページ表示切替の簡易版、テーマ用アップデーター、プラグイン有無によるパターンの出し分け）をなくす。

---

## 5. 専用プラグイン設計（WP-NECO Core とモジュール基盤）

### 5.1 ディレクトリ構成

```
wp-neco-core/
├─ wp-neco-core.php           プラグインヘッダー、定数、autoload、Plugin::boot()
├─ uninstall.php              既定ではデータを残す（§9.4）
├─ composer.json / vendor/    autoload のみ
├─ src/
│  ├─ Plugin.php
│  ├─ Core/
│  │  ├─ ModuleManager.php    モジュールの検出・依存解決・有効化
│  │  ├─ Module.php           抽象基底（register / boot / activate / deactivate / uninstall）
│  │  ├─ Settings/ Registry.php  Resolver.php  Store.php  Schema.php
│  │  ├─ Tokens/ TokenBridge.php  （theme.json ⇔ NECO設定の橋渡し）
│  │  ├─ Style/ StyleCompiler.php  StableId.php
│  │  ├─ Assets/ AssetManager.php  UsageCollector.php
│  │  ├─ Presets/ PresetStore.php  PresetValidator.php
│  │  ├─ Conditions/ ConditionEngine.php
│  │  ├─ Security/ Caps.php  Sanitizer.php  Kses.php  Secrets.php
│  │  ├─ Rest/ BaseController.php
│  │  ├─ Http/ SafeHttp.php
│  │  ├─ Lock/ Lock.php
│  │  ├─ Migrate/ Migrator.php  migrations/*.php
│  │  ├─ Export/ Exporter.php  Importer.php
│  │  ├─ Log/ Logger.php
│  │  └─ Compat/ ThemeCompat.php  LegacyPlugins.php
│  └─ Modules/
│     ├─ Studio/  Motion/  Blocks/  Table/  Translate/  Fonts/  Assist/
│     ├─ Layout/  Ads/  Feedback/  AntiSpam/  Updater/  Code/
├─ modules/<id>/module.json  blocks/<name>/block.json …（ビルド成果物）
├─ packages/                  JSソース（TypeScript）
│  ├─ data/        設定ストア、レジストリクライアント
│  ├─ components/  共通UI（端末別入力、単位付き数値、トークン選択、適用範囲バッジ）
│  ├─ motion/      公開側ランタイム（script module）
│  ├─ editor-*/    各モジュールのエディター拡張
├─ data/
│  ├─ registry/*.json         設定定義（§6.1）
│  ├─ effects/*.json          エフェクト定義（§7.2.2）
│  ├─ presets/*.json          同梱プリセット（読み取り専用）
│  └─ synonyms-ja.json        検索用の同義語辞書
├─ build/
└─ languages/
```

### 5.2 モジュール基盤【設計】

**module.json（例：Motion）**

```json
{
  "id": "motion",
  "name": "Motion",
  "label": "動き・エフェクト",
  "version": "1.0.0",
  "schema": 1,
  "requires": ["core"],
  "optional": ["fonts"],
  "defaultEnabled": true,
  "capabilities": ["neco_edit_effects"],
  "rest": ["neco/v1/motion"],
  "cron": [],
  "externalHosts": [],
  "settings": "data/registry/motion.json",
  "assets": { "editor": ["motion-editor"], "front": "on-demand" }
}
```

**ライフサイクル**

| 段階 | 処理 | 無効モジュール |
| --- | --- | --- |
| `plugins_loaded` | ModuleManager が module.json を読み、有効一覧（option `neco_modules`）と依存を解決 | 読込のみ。クラスは autoload されない |
| `register()` | ブロック・CPT・設定・Ability の登録 | **実行しない**（RESTルート、Ajax、Cron、アセット、外部通信のすべてが存在しない：追補03 §03.4.1） |
| `boot()` | フック登録 | 実行しない |
| `activate()/deactivate()` | Cron登録/解除、権限付与、マイグレーション | deactivate 時に Cron を解除し、データは保持 |

**依存の扱い** — 必須依存が無効なら有効化できない（UIで理由を表示）。任意依存は `is_module_active()` で分岐する。無効化しようとしているモジュールに依存するデータ（例：Motion 無効時の necoFx 属性）がある場合は、影響件数を表示して確認を取る。

**管理画面** — 「WP-NECO → モジュール」で一覧・有効/無効・依存・外部通信先・使用中データ件数を表示。

### 5.3 共通サービス一覧

| サービス | 責務 | 主なAPI |
| --- | --- | --- |
| SettingsRegistry | 設定定義の登録・検索・メタデータ提供（§6.1） | `register( array $def )`, `get( $id )`, `search( $q )` |
| Resolver | 継承階層をたどって値と出所を返す（§6.2） | `resolve( $id, Context $ctx ): Resolved` |
| TokenBridge | `theme.json` のトークンと NECO 設定を対応づけ。テーマ変更時の再対応 | `token( 'color.accent-1' )`, `to_css_var()` |
| StyleCompiler | ブロック・ページ単位のCSSを Style Engine 経由で生成し、出所マップ（編集画面専用）を作る | `add_block_rules( $necoId, $rules, $source )` |
| StableId | ブロックの永続ID `necoId` の発行・重複解消（§6.4） | JS: `useNecoId()` |
| AssetManager / UsageCollector | 描画中に使用機能を収集し、必要なCSS/JSのみ読込 | `use( 'effect:mask-shape' )` |
| PresetStore | 同梱（JSONファイル）とユーザー（CPT）のプリセットを統合 | `list( filter )`, `get`, `save`, `apply_preview` |
| ConditionEngine | 表示条件・広告ルール・テンプレート条件の評価（投稿タイプ、タクソノミー、ログイン、言語、端末、日時） | `evaluate( array $rule, Context )` |
| Sanitizer | 型別の検証（length/color/gradient/url/enum/slug/css 等）。`PXS_Data` のヘルパーを一般化 | `sanitize( $type, $value, $spec )` |
| Caps | 独自権限の定義とロール割当（§10.2） | `can( 'neco_manage_ads' )` |
| Secrets | APIキー等の暗号化保存（§11.4） | `put`, `get`, `mask` |
| SafeHttp | WP-NECO が発行するサーバー側外部通信の共通窓口。許可ポリシー、タイムアウト、サイズ上限、機密を除いたログ | `get( $url, $policy )` |
| Lock | options の一意キーを使った CAS リース（PLaMo 実装の一般化） | `acquire( $key, $ttl )` |
| Migrator | スキーマ版の管理と段階的移行、失敗時のロールバック | `run()` |
| Exporter / Importer | 設定・プリセット・トークン・翻訳対応の入出力（ZIP/JSON）。秘密情報は除外 | |

---

## 6. 設定レジストリ・継承モデル・CSS出力

仕様メモ§4・§8.1、追補02 §6「共通仕様」の中核。**検索・インスペクター・直接編集・ガイド・Assist がすべて同じ設定定義を参照する**。

### 6.1 設定定義のスキーマ【設計】

```jsonc
{
  "id": "header.height",                 // 一意。ドット区切り
  "label": "ヘッダーの高さ",
  "labelEn": "Header height",
  "description": "ヘッダー全体の高さです。ロゴやメニューが収まらない場合は自動で広がります。",
  "group": "header",                     // 検索結果・パネルの分類
  "level": "basic",                      // basic | advanced | expert（段階表示）
  "type": "length",                      // length | color | enum | boolean | number | font | shadow | gradient | css | object
  "units": ["px", "rem", "vh"],
  "min": 32, "max": 240,
  "default": "var(--wp--custom--header--height)",
  "scopes": ["site", "template", "page"],   // 編集できる層（§6.2）
  "responsive": true,                    // 端末別の上書き可否
  "storage": {
    "site":     "globalStyles:settings.custom.header.height",
    "template": "blockAttr:core/template-part[slug=header]#necoHeader.height",
    "page":     "postMeta:_neco_page.header.height"
  },
  "css": {
    "var": "--neco-header-height",
    "selectors": [".neco-header"],
    "properties": ["min-height"]
  },
  "appliesTo": { "blocks": ["core/template-part"], "parts": ["header"] },
  "search": {
    "synonyms": ["ヘッダー 高さ", "ヘッダーの余白", "上の帯", "メニュー 高さ", "header height"],
    "cssNames": ["height", "min-height"]
  },
  "help": "manual/header#height",
  "since": "1.0.0",
  "module": "layout"
}
```

- 定義はモジュールごとの JSON（`data/registry/*.json`）に置き、PHP と JS の両方で読み込む。
- **ブロックの属性で持つ設定**も同じ形式で登録し、`storage` に `blockAttr:<blockName>#<attrPath>` を書く。これにより「この見出しブロックの余白」を検索・インスペクターから辿れる。
- 検索インデックスは JS 側で起動時に構築（ラベル・同義語・CSS名・説明を対象に、日本語は文字 bi-gram、英数字は前方一致）。数百件規模なら外部ライブラリなしで十分。

### 6.2 継承階層【設計】

| 優先度（低→高） | 層 | 保存場所 | 例 |
| --- | --- | --- | --- |
| 1 | テーマ既定 | `theme.json`（テーマ） | ボタン色 = accent-1 |
| 2 | スタイルバリエーション／名前付きデザインプリセット | Global Styles（`wp_global_styles`） | 「コーポレート」配色 |
| 3 | サイト共通（ユーザー変更） | Global Styles のユーザー層 ＋ option `neco_site` | ヘッダー高さ 80px |
| 4 | テンプレート／パーツ | テンプレート内のブロック属性 | ヘッダー（透明）パーツの高さ |
| 5 | ページ／投稿 | post meta `_neco_page`（JSON） | このページだけヘッダー非表示 |
| 6 | ブロック | ブロック属性（`neco` 名前空間の属性、core の `style`） | この見出しだけ余白 0 |
| 各層内 | 端末別上書き | 各層の値を `{ "base": v, "tablet": v, "mobile": v }` で保持 | |

**端末別の解決順** — `mobile → tablet → base`（未設定は大きい画面の値を継承。Parallax Studio の既存挙動と同じ）。7.1 の core レスポンシブスタイルを使うブロック支援（spacing 等）は core の保存形式に従い、NECO 独自属性のみ上記形式とする。

**Resolver の戻り値**

```ts
type Resolved = {
  value: string;                 // 最終値
  layer: 'theme'|'variation'|'site'|'template'|'page'|'block';
  device: 'base'|'tablet'|'mobile';
  source: { postId?: number; templateId?: string; necoId?: string; settingId: string };
  overridden: Array<{ layer: string; device: string; value: string }>; // 負けた値（インスペクター表示用）
};
```

インスペクターの「個別指定を解除すると共通値（青）に戻る」（仕様メモ CSS-02）は `overridden[0]` を表示することで実現する。

### 6.3 CSS出力の規則【設計】

| 層 | 出力方法 | セレクター |
| --- | --- | --- |
| テーマ既定〜サイト共通 | Global Styles（`--wp--preset--*`、`--wp--custom--*`）。NECO 独自のサイト設定も `settings.custom.neco.*` に書き、core の仕組みで出力 | `:root`、`body` |
| テンプレート／パーツ | パーツ内ブロックの属性 → StyleCompiler | `.neco-b-{necoId}` |
| ページ | `_neco_page` → `<style id="neco-page">` | `body.neco-page-{postId}` は使わず、`:root` の変数上書き＋該当ブロック |
| ブロック | StyleCompiler → Style Engine の `block-supports` コンテキストに登録（core と同じ出力位置） | `.neco-b-{necoId}`（詳細度 0,1,0。メディアクエリで端末別） |
| ページCSS（ユーザー記述） | `_neco_page_css`（post meta）→ 該当ページのみ `<style id="neco-page-css">` | ユーザー記述 |
| 要素CSS（ユーザー記述） | ブロック属性 `necoCss` → `.neco-b-{necoId}` にスコープして出力（`&` ネストで記述） | |

**原則**
- 自製CSSは `:where()` で詳細度を下げ、値は CSS 変数経由にする（上書き可能性を保つ）。
- `!important` は使わない。インスペクターも `!important` の付与を提案しない（仕様メモ§4.2）。
- **出所マップ**：StyleCompiler は編集画面用に `{ selector, property, settingId, layer, ref }` の配列を生成し、エディターにだけ渡す（公開HTMLには出さない）。インスペクターはこれで「NECO が出したCSSの出所」を確定的に表示する。

### 6.4 ブロックの永続ID（necoId）【設計】

追補02 §1 の要検証事項「`clientId` は永続でない」への対応。

- NECO の設定を持つブロック（core 拡張含む）に属性 `necoId`（8文字、英数字）を追加する。**設定を初めて付けたときに発行**（すべてのブロックには付けない）。
- エディターで `core/block-editor` の変更を購読し、**同一投稿内で重複した necoId（複製・コピー＆ペースト・パターン挿入）を検出したら後から現れた方を再発行**する。
- 再利用ブロック（同期パターン）内は、パターンIDと組み合わせてスコープする（`.neco-b-{patternId}-{necoId}`）【要検証】。
- タイムラインやホットスポットの参照は necoId で行い、参照先が消えたら「孤立参照」として警告する（追補02 §10.2-4）。

---

## 7. モジュール別詳細設計

各モジュールは「目的 / 対応要件 / 構成 / データ / UI / 公開側 / 権限 / 受入条件」の順に記す。

### 7.1 Studio（編集体験）

**対応要件** 仕様メモ UX-01〜07、CSS-01〜03、追補02 §6（1・2・4・5・9）、Quick Inserter、HTML-NE の要素検証。

#### 7.1.1 設定検索（UX-01）

- 入口：①ブロックエディター／サイトエディターのツールバーの「🐾 設定を探す」、② Command Palette（Ctrl/⌘+K）への統合、③管理画面「WP-NECO → 設定」の検索欄。
- 結果の各行：設定名、所属（例「サイト共通 › ヘッダー」）、編集できる層のバッジ、現在値、「開く」。
- 「開く」の動作：設定の `storage` に応じて、Global Styles パネル／ページ設定パネル／該当ブロックを選択してサイドバーの該当パネルを開き、該当コントロールをハイライトする。
- 文脈フィルター：ブロック選択中は、そのブロックに適用される設定を上位に表示する。
- 0件時：同義語辞書にない言い回しを匿名で記録（**サイト内のみ**、送信しない）し、管理者が同義語に追加できるようにする。

#### 7.1.2 要素から設定へ（UX-01、追補02 §6-1）

- 投稿・サイトエディターでブロックを選ぶと、サイドバー上部に「このブロックに関係する設定」タブを追加し、レジストリの `appliesTo` に一致する設定を、層ごとに表示する。
- テンプレートパーツ（ヘッダー等）を選択した場合も同じ。
- 公開ページ閲覧時（ログイン中・権限あり）は管理バーの「🐾 この要素を調べる」で要素選択モードになり、選んだ要素の necoId／ブロック名から該当する編集画面へ遷移する。

#### 7.1.3 インスペクター（CSS-01〜02）

| 表示 | 取得方法 |
| --- | --- |
| 計算値 | `getComputedStyle`（エディター iframe 内） |
| 候補宣言・採用/上書き/継承 | 同一オリジンのスタイルシートを走査し、`element.matches(selector)` で一致する規則を収集。オリジン・`!important`・レイヤー・詳細度・記述順で並べ、採用規則を判定 |
| NECO の出所 | StyleCompiler の出所マップと照合（確定表示） |
| 第三者CSS | 読み取り専用の「候補」として表示。別オリジン・動的挿入・疑似要素・状態で特定できない場合は「確認不能」と明示（仕様メモ§4.1 要検証） |
| 日本語の理由 | 規則エンジンで生成（例「`.header .button` の方が詳細度が高いため、後から読み込まれた `.button` より優先されています」） |

- 「この設定を編集」「個別指定を解除して共通値へ戻す」ボタン。操作は通常の Undo 履歴に載せる。
- 受入条件は仕様メモ§4.2 の受入条件案（`.header .button` と `.button` の例ほか）をそのまま採用。

#### 7.1.4 デュアルプレビュー（UX-04、追補02 §6-5）

- 実装方式【設計】：エディターキャンバスの横に、**同じブロックストアを参照する読み取り専用のプレビュー（`BlockPreview` 相当）を幅 390px で表示**する。未保存の変更が即時に反映される。
- 表示切替：「PC＋スマホ」「スマホのみ」「オフ」。編集中の主キャンバスは core のビューポート切替（7.1）も併用できる。
- 選択同期：主キャンバスで選んだブロックをプレビュー側でも枠表示（`data-block` の clientId で対応）。
- 端末差分表示：選択ブロックの設定のうち、端末別上書きがある項目にバッジ「スマホで上書き中」を表示し、PCへの影響の有無を示す。
- 配置：右側にスマホ表示を常設（主キャンバスとサイドバーの間）【確定 D-18】。試作で操作性を確認する。
- 重い場合はプレビュー側の更新を 300ms デバウンスし、ドラッグ中は停止する（仕様メモ PERF-02）。
- 言語切替（I18N-07）：Translate 有効時、プレビュー側だけ翻訳ページの内容に切り替える。

#### 7.1.5 ドラッグ調整（UX-03、追補03 F10）

- 対象：余白（padding/margin）、ブロックの幅、`neco/container` の列比率・ギャップ、画像の高さ。
- ハンドル操作 ↔ サイドバーの数値入力は同じ属性を更新する。Shift で 10 単位、Alt で 1px 単位。キーボード：ハンドルにフォーカスして矢印キー。
- スナップ：スペーシングトークンの値に吸着（トークン参照のまま保存）。
- 端末別：現在のビューポートが「スマホ」の場合はスマホ用の値に保存する（バッジ表示）。

#### 7.1.6 プリセット（UX-02、追補02 §5）

**2種類を区別する**【設計】

| 種別 | 対象 | 保存先 | 適用 |
| --- | --- | --- | --- |
| デザインプリセット（サイト） | 配色・文字・余白・角丸・影・ヘッダー | Global Styles のパーシャル（`styles/colors/*.json` 等の同梱分）＋ユーザー保存分（CPT `neco_preset`、`kind: site`） | 部分適用（配色だけ等）、差分表示、Global Styles リビジョンで戻す |
| ブロックプリセット | 選択ブロックのレイアウト・見た目・効果・タイムライン | 同梱 JSON（読み取り専用）＋ CPT `neco_preset`（`kind: block`） | 対応ブロックに部分適用。内容（文章・画像・リンク）は保持 |

**ブロックプリセットのデータ**（付録 §15.3 にスキーマ）
- `targets`：適用可能なブロック名
- `parts`：適用する項目の分類（`layout` / `style` / `effects` / `timeline` / `structure`）
- `roles`：構造を含むプリセットで、子ブロックの役割（`image` / `heading` / `body` / `button`）→ 差し替え時に内容を移す
- `inherit`：`site`（トークン参照を維持）／`fixed`（プリセット固有の値）
- `requires`：必要なモジュール・ブロック
- `schema`：版

**UI**：サイドバー「プリセット」タブ。サムネイル（静止画）＋ホバーでアニメーション再生、PC/スマホ切替、適用前の差分（「変更される項目：角丸、影、ホバー拡大」）、適用後は通常の設定として編集可能。マイプリセットへの保存は「現在の設定から保存 → 含める項目を選択」。

#### 7.1.7 クイックインサーター（Quick Inserter 統合）

- 既存の「横4×縦3、上段固定4枠＋使用頻度順」を「WP-NECO クイック挿入」として Studio の設定に移す。保存先は `neco_site.studio.quickInserter.fixed`（旧 option は引き継がない：D-40）。
- 追加：NECO のブロックプリセットを候補に含めるかの設定。

#### 7.1.8 ページCSS・要素CSS（CSS-03、HTML-NE 機能の取り込み）

- ページCSS：ページ設定パネルの「このページのCSS」。要素CSS：ブロックの「高度な設定 › このブロックのCSS」（`&` で自身を指す）。
- エディター：CodeMirror（D-21）、構文検査、`@import` と外部 `url()` は保存時に拒否（許可ドメインを設定で追加可能）、下書きプレビュー、リビジョン（post meta の履歴を最大20件保持）。
- 権限：`neco_edit_custom_css`（既定は管理者のみ。§10.2）。
- HTML-NE から移植する補助UI：要素検証で変えた値を「CSSに書き込み」、Flexbox ジェネレーター、グラデーションジェネレーター、数値のホイール調整、カラーピッカー、class/id 一覧からのルール挿入。

#### 7.1.9 日本語ガイド・猫ナビ（UX-07、追補02 §7）

- 初回起動ツアー（5ステップ）、ブロックごとの「やってみよう」課題、設定項目の `help` リンク。
- 猫キャラクターは表示ON/OFF可能。ガイドの内容は JSON（`data/guides/*.json`）で管理し、手順の各ステップは「対象（設定ID／ブロック）」「説明」「完了条件」で定義する（Assist の操作ガイドと共用）。

#### 7.1.10 品質チェック（追補02 §6-9）

公開前チェックパネル：コントラスト不足（WCAG 2.2 AA）、代替テキスト未設定、見出しレベルの飛び、スマホでの横はみ出し候補（プレビューの scrollWidth 検査）、重いエフェクトの数、未使用フォント。

---

### 7.2 Motion（動き・エフェクト）

**対応要件** 仕様メモ MOD-01、追補02 §1・§2・§6-8、追補03 F01・F03・F04・F06・F08。

#### 7.2.1 エフェクトの3層モデル

| 層 | 内容 | 実装 |
| --- | --- | --- |
| static（静的加工） | マスク（テキスト/シェイプ）、デュオトーン（core 優先）、ブレンド、フィルター、グラデーションオーバーレイ、ガラス、グロー、グレイン | CSS のみ。JS 不要 |
| interact（操作トリガー） | hover / focus / click / tap：ズーム、画像切替、フリップ、3Dチルト、レンズ、マグネティック、クリック波紋、ライトボックス、ツールチップ | CSS（`:hover` は `@media (hover:hover)` 内、同等の `:focus-visible`）＋必要なものだけ Interactivity API |
| anim（時間・スクロール） | inview（フェード・スライド・マスクリビール・スタッガー・テキスト分割）、scroll（パララックス・スクロールズーム・スティッキー・スクロール連動動画）、load（F01）、loop（ふわふわ等） | Motion ランタイム |

#### 7.2.2 エフェクト定義（辞書）

```jsonc
// data/effects/reveal.fade-up.json
{
  "id": "reveal.fade-up",
  "layer": "anim",
  "label": "下からフェードイン",
  "category": "表示タイミング",
  "triggers": ["inview", "load", "scroll"],
  "targets": ["*"],                        // 対応ブロック（* は core 含む全ブロック）
  "params": {
    "duration": { "type": "ms", "default": "token:motion.duration.base", "min": 0, "max": 5000 },
    "delay":    { "type": "ms", "default": 0 },
    "distance": { "type": "length", "default": "token:motion.reveal.distance" },
    "easing":   { "type": "easing", "default": "token:motion.easing.out" },
    "split":    { "type": "enum", "options": ["none", "chars", "words", "lines"], "default": "none" },
    "stagger":  { "type": "ms", "default": 50 }
  },
  "css": "effects/reveal.css",            // チャンク単位
  "js": null,                              // ランタイム標準機能で足りる
  "reducedMotion": "fade-only",            // none | fade-only | static
  "cost": 1,                               // 重さ（品質チェック用）
  "source": "pxs:fade-up"                  // 既存資産の出所
}
```

初期データは Parallax Studio の `presets.js`（登場/退出60種超、ループ35種超、背景切替28種）、Suzaku（タイピング、ピン止め、ホバーぼかし）、Midashi Designs（文字と装飾が別々に動く登場7種）から生成する。

**初版の範囲【確定 D-15】**：追補02 §2 の35候補を全件計画に載せ、既存資産にない効果も含め、初版からできる限り多く実装する。出荷範囲は §13.4 の受入結果で判断する。追加の候補（スクロールテリング、横スクロール、アニメーショングラデーション、粒子・3D背景、追補03 F01/F03/F04/F08）も、初版の開発期間内で可能な限り含める。実装順は §13.4 のマイルストーンに従う（共通基盤 → 既存資産の移植 → 新規効果）。35候補と辞書IDの対応表を M0 で作り、進捗管理に使う。

#### 7.2.3 ブロックへの付与（necoFx 属性）

- `blocks.registerBlockType` フィルターで、対象ブロックに `necoFx`（object）と `necoId` を追加する。
- **保存HTMLは変更しない**【設計】。公開時に `render_block` フィルターで `WP_HTML_Tag_Processor` を使い、ブロックの最外要素へ `class="neco-fx neco-b-xxxx"`、`data-neco-fx="reveal.fade-up"`、CSS 変数（`--neco-dur` 等）を付加する。
  - 利点：①静的保存ブロックに検証エラーが起きない、② Motion を無効にすれば公開側の効果も完全に消え、内容は通常表示される（追補03「無効化が公開側にも反映」）、③仕様変更時に保存済み投稿の書き換えが不要。
  - エディターでは `editor.BlockListBlock` フィルターで同じ class／変数を付け、プレビュー再生する。
- 属性の例：

```jsonc
"necoFx": {
  "v": 1,
  "static":  { "mask": { "type": "shape", "shape": "blob-1" }, "blend": "multiply" },
  "interact": [
    { "id": "i1", "trigger": "hover", "effect": "hover.zoom", "params": { "scale": 1.08 } },
    { "id": "i2", "trigger": "click", "effect": "click.lightbox" }
  ],
  "anim": [
    { "id": "a1", "trigger": "inview", "effect": "reveal.fade-up", "params": { "delay": 120 } },
    { "id": "a2", "trigger": "scroll", "effect": "scroll.parallax", "params": { "y": 30 } }
  ],
  "devices": { "mobile": { "off": ["a2"] } },
  "reduced": "auto"
}
```

#### 7.2.4 transform の競合回避【設計】

追補02 §2 の要検証「複数の `transform` が互いを上書き」への対策。

- CSS の個別変形プロパティ（`translate` / `scale` / `rotate`）を層ごとに割り当てる：
  - `translate`：anim（リビール・パララックス）
  - `scale`：interact（ホバーズーム）
  - `rotate`：loop・チルト
  - `transform`：ユーザー／ブロック本来のスタイル用に空けておく
- 同じプロパティを使う効果が重なる場合は CSS 変数の合成（`translate: calc(var(--neco-rv-y) + var(--neco-px-y))` 等）で加算する。
- マスク・フィルターは、効果ごとに適用先（外側ラッパー／画像要素）を辞書で指定し、ぼかしとマスクが同じ要素で衝突しないようにする。

#### 7.2.5 公開側ランタイム（`@neco/motion`、Script Module）

| 項目 | 設計 |
| --- | --- |
| サイズ目標 | コア 8KB（gzip）以下、エフェクト別チャンク各 2KB 以下【仮】 |
| 起動 | 本文は静止状態で表示する。対象の演出が初期化できた場合にだけ対象要素へ演出状態を付け、終了・異常時は解除する。スクリプト取得失敗、初期化失敗、途中停止のいずれでも本文と操作を復帰できること |
| inview | IntersectionObserver（`rootMargin` はトークン `motion.reveal.start`）。一度だけ再生が既定 |
| scroll | passive の scroll リスナー＋単一 `requestAnimationFrame` ループ。画面外の要素は計算しない。CSS Scroll-driven Animations 対応ブラウザでは CSS 実装に切替（段階的強化）【要検証】 |
| 動きの軽減 | `prefers-reduced-motion: reduce` で `reducedMotion` 指定に従う（フェードのみ／静止） |
| 履歴復元 | bfcache・履歴移動時は表示済みで復元（Suzaku 1.13〜1.14 の実装知見を移植） |
| 固定ヘッダー | `--neco-header-offset` を全演出で参照（Parallax の「上部オフセット」、Suzaku の「固定ヘッダーの高さ」を統一） |
| 管理バー | ログイン時の管理バー高さを自動加算（Suzaku の実装を移植） |

#### 7.2.6 タイムライン（追補02 §1 段階3、追補03 F01/F06）

- タイムラインの適用範囲は、ページ全体（F01・時間）、`neco/hero` のスライド内（F06・時間）、`neco/scroll-scene`（スクロール進行度）。各トラックは `necoFx.anim[].timeline` に `start`・`end` を持ち、時間はミリ秒、スクロールは 0〜100% で保存する。「直前と同時」「直前の後」の参照先はブロックIDとエフェクトIDの組で表す。同一タイムライン内で参照を解決し、参照切れ・循環を保存前に検知する。
- F01 は演出の初期化が完了した時点から再生を始める。画像など全リソースの取得完了や F04 の終了を待たず、本文を操作できる状態を保つ。エディターで開始順・遅延・長さ・イージングを調整し、個別またはまとめて再生確認できる。
- UI：エディター下部のドッキングパネル（独自ポータル。core に下部スロットがないため）【確定 D-17】。WordPress の更新で編集画面のDOM構造が変わったときに壊れないよう、配置はエディターのレイアウト領域の外側（`body` 直下のポータル）に置き、エディター本体の高さを CSS 変数で縮める方式にする。ブロック別トラック、再生ヘッド、開始・終了バー、「直前と同時／直前の後」、秒⇔％の切替、プレビュー再生。キャンバスは通常静止。
- 設定パネルとタイムラインは同じ属性を編集（双方向同期）。
- タイムラインの内容は「タイムラインプリセット」として保存可能（`parts: ["timeline"]`）。

#### 7.2.7 全体管理（追補02 §6-8）

管理画面「WP-NECO → 動き」：既定の速度・イージング・開始位置（トークン編集）、モバイル時の一括簡略化、動き軽減時の挙動、使用中エフェクトの一覧と使用ページ数、一括置換（例：全ページの fade-up を fade に）。

#### 7.2.8 カーソル・ローディング・パラパラ（F03・F04・F08）— M3

- F03 カスタムカーソル：サイト設定。`@media (pointer: fine)` のときのみ。リンク・入力欄では標準カーソルの手がかりを維持。
- F04 ローディング：任意で有効化し、読み込み状態をロゴ・画像・インジケーターで表示。進捗を測れないときは割合を表示しない。準備完了、異常、上限時間（既定 1.5 秒）のいずれかで解除し、演出を完走させるために本文を遅らせない。キーボードのフォーカスやポインターを遮らず、動き軽減時は静止表示または省略する。
- F08 フレームアニメーション：ブロック `neco/frames`。連番画像をメディアから選択、fps、ループ、トリガー（auto/hover/scroll）。最初のフレームを `<img>` として保存（静止画代替）。

#### 7.2.9 受入条件

- 1枚の画像に「円形マスク＋ホバー拡大＋クリックでライトボックス＋スクロールでフェード」を重ねても干渉しない。
- Motion 無効化後、公開ページに NECO の Motion CSS/JS が1バイトも読み込まれず、内容は表示される。
- JS 無効、`prefers-reduced-motion`、タッチ端末、キーボード操作で本文と操作が成立する。
- 複製・Undo・再保存・パターン挿入で necoId が重複しない。

---

### 7.3 Blocks（独自ブロック・core 拡張）

**対応要件** 追補02 §3、MOD-03（Suzaku）、追補03 F02・F06・F07・F09。

#### 7.3.1 ブロック一覧と初版案

**命名【確定 D-05】**：すべてのブロックを `neco/*` に統一し、表示名は「WP-NECO 〇〇」とする。「Excel」「Suzaku」「Midashi」等の旧名称は製品内に残さない（コード、CSSクラス、ショートコード、option、メタキー、REST名前空間、テキストドメインを含む）。既存プラグインは一般公開しておらず利用者はユーザー本人のみのため、旧名称との互換層・変換ツールは作らない（D-40）。

**初版の範囲【確定 D-16】**：追補02 §3 の25候補を全件計画に載せ、初版からできるだけ多く実装する。下表の「段階」は §13.4 の内部マイルストーンで、発売時の収録可否ではない。

| ブロック名（新） | 表示名 | 概要 | 出所（旧名） | 保存方式 | 段階 |
| --- | --- | --- | --- | --- | --- |
| `neco/shaped-cover` | WP-NECO シェイプカバー | 形状境界・背景パララックス・ホバー | Suzaku `suzaku/shaped-cover` | 静的 | M1 |
| `neco/split-cover` | WP-NECO スプリット | 画像と文章の50/50 | Suzaku `suzaku/split-cover` | 静的 | M1 |
| `neco/image-text-box` | WP-NECO 画像＋文章ボックス | 画像と文章パネルの重ね配置 | Suzaku `suzaku/image-text-box` | 静的 | M1 |
| `neco/pinned` | WP-NECO ピン止め | 登場・中間・退出のピン止め演出 | Suzaku `suzaku/pinned-box` | 静的 | M1 |
| `neco/table` | WP-NECO テーブル | 範囲選択・結合・配色の表 | Tablexcel `tablexcel/table` | 静的 | M1 |
| `neco/heading` | WP-NECO 見出しデザイン | 30デザイン・自動連番・登場アニメーション | Midashi `midashi-designs/design-heading` | 動的 | M1 |
| `neco/container` | WP-NECO コンテナ | Flex/Grid、ドラッグ比率、Bento バリエーション | 新規 | 静的（構造のみ）＋スタイルは render 時 | M1 |
| `neco/layer` | WP-NECO レイヤー | 重ね合わせ・位置指定 | 新規（Parallax のキャンバス知見） | 同上 | M1 |
| `neco/card` | WP-NECO カード | 画像・本文・ボタン、ホバー変形 | 新規 | 静的 | M1 |
| `neco/hero` | WP-NECO ヒーロー | スライド（F06）。スライド内タイムラインは M2 | 新規 | 静的＋動的部分 | M1 |
| `neco/hero-slide` | WP-NECO ヒーロースライド | ヒーロー内でのみ挿入できる子ブロック | 新規 | 静的 | M1 |
| `neco/breadcrumbs` | WP-NECO パンくず | | 新規 | 動的 | M1 |
| `neco/smart-embed` | WP-NECO 埋め込み | URL 自動判別（F02、core/embed を優先） | 新規 | 動的 | M1 |
| `neco/language-switcher` | WP-NECO 言語切替 | | 新規 | 動的 | M2 |
| `neco/scroll-scene` | WP-NECO スクロールシーン | パララックスシーンの後継 | 新規 | 動的（子は静的） | M2 |
| `neco/marquee` | WP-NECO マーキー | 横スクロール文字・画像 | Parallax の要素 | 静的 | M2 |
| `neco/shape` | WP-NECO シェイプ | SVG 図形・波形 | Suzaku の形状 | 静的 | M2 |
| `neco/section` | WP-NECO セクション | 背景・動画・子ブロックの一体管理 | 新規 | 静的 | M2 |
| `neco/gallery` | WP-NECO ギャラリー | Masonry・スライダー・拡大 | 新規 | 静的＋Interactivity | M2 |
| `neco/before-after` | WP-NECO ビフォーアフター | 画像比較 | 新規 | 静的＋Interactivity | M2 |
| `neco/hotspot` | WP-NECO ホットスポット | 画像上の説明マーカー | 新規 | 静的＋Interactivity | M2 |
| `neco/slider` | WP-NECO スライダー | スライダー/カルーセル | 新規 | 静的＋Interactivity | M2 |
| `neco/flip-card` | WP-NECO インタラクティブカード | 表裏切替・展開 | 新規 | 静的＋Interactivity | M2 |
| `neco/modal` | WP-NECO モーダル | ポップアップ | 新規 | 静的＋Interactivity | M2 |
| `neco/timeline` | WP-NECO タイムライン | 年表・沿革 | 新規 | 静的 | M2 |
| `neco/compare` | WP-NECO 比較表 | 商品・料金の比較レイアウト | 新規 | 静的 | M2 |
| `neco/post-cards` | WP-NECO 投稿カード | 動的コンテンツカード（Query Loop のバリエーションを優先） | 新規 | 動的 | M2 |
| `neco/filter-list` | WP-NECO 絞り込み一覧 | カテゴリー等で絞り込み | 新規 | 動的＋Interactivity | M3 |
| `neco/ad-slot` | WP-NECO 広告枠 | | 新規 | 動的 | M3 |
| `neco/chart` | WP-NECO グラフ | 表の範囲から生成 | 新規 | 動的（SVG をサーバー生成） | M3 |
| `neco/steps` | WP-NECO ステップ | 手順に合わせて内容を切替 | 新規 | 静的＋Interactivity | M3 |
| `neco/video` | WP-NECO インタラクティブ動画 | 指定時点で説明・ボタン | 新規 | 静的＋Interactivity | M3 |
| `neco/calculator` | WP-NECO シミュレーター | 入力に応じて結果を更新 | 新規 | 静的＋Interactivity | M3 |
| `neco/conditional` | WP-NECO 条件付き表示 | 言語・ログイン・画面幅 | 新規 | 動的 | M3 |
| `neco/dynamic-field` | WP-NECO 動的データ | 投稿情報・カスタムフィールド | 新規 | 動的（Block Bindings を優先） | M3 |
| `neco/frames` | WP-NECO パラパラ | フレームアニメーション（F08） | 新規 | 静的 | M3 |
| `neco/panorama` | WP-NECO 360度ビューア | パノラマ画像 | 新規 | 静的＋Interactivity | M3 |

ショートコードは原則として提供しない（ブロックのみ）。`[neco_heading]` を残すかは §8.4 の通り実装時に判断する。

#### 7.3.2 core ブロックの拡張方針（追補02 §3「使い分け案」）

| core ブロック | 拡張 |
| --- | --- |
| Group | ブロックスタイル（ボックス類）、`necoFx`、端末別表示切替、背景モード（Suzaku のグラデ・2色パターン） |
| Image | `necoFx`（マスク・ホバー・ライトボックス拡張：ギャラリー送り、キャプション表示） |
| Heading / Paragraph | `necoFx`（テキストマスク・テキストアニメーション・タイピング）、縦書きトグル（F09、§7.3.5） |
| Button | `necoFx`（ホバー・クリック効果）、アイコン |
| List | アイコン選択 |
| Cover | `necoFx`、パララックス強度 |
| Embed | F02（下記） |
| Query Loop | F07（Layout §7.8.4） |
| Accordion / Tabs（core） | 外観のブロックスタイルのみ。独自実装しない |

#### 7.3.3 共通デザインパネル

独自ブロックと拡張対象の core ブロックで、サイドバーのタブ構成を統一する：**「デザイン」「配置」「動き」「高度な設定」**（Suzaku の3タブ構成を拡張）。各コントロールは `@neco/components` の共通部品（端末別入力、トークン選択、単位付き数値、適用範囲バッジ）を使う。

#### 7.3.4 F02 URL 自動判別埋め込み

- 入力欄に URL を貼ると、①core の oEmbed で対応済みならそれを使う、②NECO の追加プロバイダー（許可リスト）で判定、③いずれでもなければリンクカード（OGP取得）またはプレーンリンク。
- 表示オプション：幅・比率、遅延読み込み、**クリック後に読み込む（ファサード）**。ファサード時は外部通信をクリックまで行わない（プライバシー）。
- oEmbed は編集時に対応する提供元の公式エンドポイントで取得し、許可された表示情報のみを保存する。未知のサイトに対する自動 discovery は行わない。OGP 取得は公開URL専用の SafeHttp ポリシー（§11.3）を使い、結果を transient に 24 時間キャッシュする（応答上限 512KB）。公開時は保存済みの情報か通常リンクで表示する。
- ファサードの初期表示には外部のサムネイル・スクリプト・iframe を含めない。ラベル付きの操作で読み込み、利用できない場合は元URLへのリンクを表示する。

#### 7.3.5 縦書き編集（F09）— M2

- 標準エディターの段落・見出しに「書字方向」を追加する。既定は横書き。縦書きは `necoWritingMode: "vertical-rl"` として保存し、公開描画で専用クラスを付ける。段落と見出しのタグ・見出しレベルを保つ。スタイルは Blocks 側で持ち、テーマ変更後もプラグイン有効時に適用する。
- 縦書き設定時はエディター内で縦組みを表示する。日本語 IME・キャレット操作・選択に問題がある環境では、書字方向の設定を維持したまま横書きの入力表示へ切り替えられるようにする。狭い幅では本文全体を画面外にはみ出させず、必要に応じて対象ブロックの範囲内でスクロールできる。
- 【要検証】句読点・括弧・禁則と、既存書式を含む選択・コピー・Undo・再編集を実機で確認する。縦中横・ルビの編集 UI と専用編集モードは試作結果を見て追加範囲を決める。

---

### 7.4 Table（Excel風表）

**対応要件** MOD-02、追補02 §3-19（グラフ）。

- Tablexcel 1.2.1 を「WP-NECO テーブル」（`neco/table`）として移植。上限（200行×50列、セル20,000文字、貼り付け2MB）は維持。既存の `wp_tablexcel/tests/`（モデル単体・E2E・操作・スクロール）を新ブロック名に合わせて移植し、回帰テストにする。
- 追加機能（段階）：

| 機能 | 内容 | 保存形式への影響 | 段階 |
| --- | --- | --- | --- |
| トークン連携 | セル色の選択肢にテーマのパレットを表示、`var:preset` で保存 | 保存形式 v1 に最初から含める | M1 |
| 表スタイル | ブロックスタイル（ストライプ・罫線なし・コンパクト・見出し列強調） | class のみ | M1 |
| 見出し列・スコープ | 先頭列見出し、`scope` 属性、キャプションの位置 | 保存形式 v1 に最初から含める | M1 |
| スマホのカード表示 | 横スクロール（現行）／カード（各行をカード化し見出しを `data-label` で表示） | 保存形式 v1 に最初から含める | M2 |
| CSV 読込・書出 | ツールバーから | なし | M2 |
| 翻訳 | セル文字列を翻訳対象として宣言（§7.5.4） | なし | M2 |
| 並べ替え・絞り込み（閲覧側） | 任意。Interactivity API | 公開JS追加（使用時のみ） | M3 |
| グラフ生成 | 範囲を選んで `neco/chart` を挿入し、表の necoId＋範囲で参照 | 新ブロック | M3 |

- 旧 Tablexcel の保存形式は引き継がない（§8.1）。`neco/table` の保存形式 v1 の公開後は、保存HTMLを変える変更に必ず deprecated を追加する。

---

### 7.5 Translate（多言語化）

**対応要件** MOD-04、仕様メモ§6（I18N-01〜07）、追補02 §3-23。

#### 7.5.1 方式の整理

| 項目 | 現行（PLaMo 3 Translation Drafts） | WP-NECO 初版 |
| --- | --- | --- |
| 推論の場所 | 編集者のブラウザ（wllama＋WebGPU） | **同じ**【確定 D-11】。加えて、PC 上の 8B ローカルサーバーを「高品質モード」として任意で使える【確定 D-37】（§7.5.11） |
| モデル取得 | ブラウザが Hugging Face の公式配布元から取得しキャッシュ | 同じ。初回に利用条件（PLaMo Community License）の確認画面を表示 |
| 言語・対応表・URL | Polylang | **Polylang アダプター**【確定 D-10】。インターフェースを抽象化。購入前の案内に「Polylang（無料版）が必要」「翻訳は Chrome・Edge、翻訳中はタブを開いたまま」を明記 |
| 単位 | 1記事ずつ | 1記事＋**一括ジョブ**（サイト全体・投稿タイプ・カテゴリ単位） |
| 対象ブロック | core のみ | core＋NECO ブロック＋宣言した独自ブロック |
| 文の単位 | テキストノード単位 | **インライン装飾を保持した文単位**（失敗時はノード単位にフォールバック） |
| 再翻訳 | なし（既存の翻訳があれば編集リンク） | 原文の変更ブロックだけを再翻訳候補にし、人の修正を保護 |

#### 7.5.2 構成

```
[編集者のブラウザ]                                   [WordPress]
 ┌ 翻訳パネル（投稿エディター）                      ┌ REST neco/v1/translate/*
 ├ 一括翻訳画面（管理画面）                          ├ Extractor（ブロック解析・分節）
 ├ Worker: wllama + WebGPU（PLaMo 0.8B Q4_0）         ├ JobStore（ジョブ・項目・リース）
 ├ Applier: wp.blocks で属性・保存HTMLを再生成      ├ Memory（翻訳メモリ・人手修正の保護）
 └ Wake Lock / 進捗 / 再開                           ├ Validator（構造の同一性検査）
                                                    ├ LanguageAdapter（Polylang 実装）
                                                    └ LinkResolver（内部リンクの言語解決）
```

#### 7.5.3 データ

| テーブル／保存先 | 主な列 | 用途 |
| --- | --- | --- |
| `{prefix}neco_tr_jobs` | id, scope(json), source_lang, target_langs(json), status, created_by, created_at, updated_at | 一括ジョブ |
| `{prefix}neco_tr_items` | id, job_id, post_id, target_lang, source_hash, status(pending/leased/done/failed/skipped), lease_until, lease_token, attempts, error, result_post_id | 項目単位の進捗・再開・リース |
| `{prefix}neco_tr_memory` | id, src_hash, src_lang, tgt_lang, src_text, tgt_text, origin(machine/human), post_id, updated_at | 翻訳メモリ。差分再翻訳と人手修正の保護 |
| post meta `_neco_tr_source` | 原文ID、原文の source_hash、ブロック単位のハッシュ一覧 | 原文更新の検出 |
| option `neco_tr_glossary` | 用語、言語、訳語、翻訳禁止フラグ | 用語集（I18N-02） |

カスタムテーブルは Migrator で作成・版管理する（`dbDelta`）。

#### 7.5.4 翻訳可能属性の宣言（I18N-02）

```php
WPNeco\Translate\register_translatable( 'neco/shaped-cover', [
  'attributes' => [ 'heading' => 'rich', 'body' => 'rich', 'buttonText' => 'text',
                    'backgroundAlt' => 'text', 'foregroundAlt' => 'text' ],
  'innerHtml'  => false,   // 保存HTMLは属性から再生成するため直接は訳さない
] );
WPNeco\Translate\register_translatable( 'neco/table', [
  'attributes' => [ 'caption' => 'text', 'data.cells[*].v' => 'text' ],   // パスは実データ構造に合わせて確定
  'innerHtml'  => false,
] );
```

- 宣言のない独自ブロックは従来どおりスキップし、件数をパネルに表示する。
- 画像の代替テキストは**翻訳対象にする**（現行は原文のまま。アクセシビリティとSEOのため変更を推奨）。
- `neco/heading` は見出し本文・ラベルを翻訳対象にする。
- スクロールシーン（`neco/scroll-scene`）は子ブロックが通常のブロックのため、追加の処理なしで翻訳対象になる（旧 Parallax Studio のような別投稿のシーンは作らない）。

#### 7.5.5 文単位の翻訳（インライン装飾の保持）

1. Extractor が段落等の rich text を `<1>…</1>` のような番号付きプレースホルダーに置換して1文として渡す（例：「詳しくは<1>こちら</1>をご覧ください」）。
2. 訳文のタグの集合・入れ子が原文と一致すれば復元。一致しなければその文だけテキストノード単位で再翻訳（現行方式）。
3. URL、数値、コード、ショートコード、`<|plamo:` を含む文字列は保護（現行の保護規則を継承）。
4. 用語集はプロンプトの文脈として与え、翻訳禁止語はプレースホルダーで保護。

PLaMo 0.8B がプレースホルダーを保持できるかは【要検証】。保持率が低ければ、既定をノード単位にして文単位はオプションにする。

#### 7.5.6 翻訳結果の適用（ブラウザ側）【設計】

静的保存ブロックは属性と保存HTMLの整合が必要なため（F-9）、

1. ブラウザが原文の `post_content` を `wp.blocks.parse()` で読む（ブロックのJSが読み込まれた投稿エディター／一括翻訳画面で実行）。
2. 翻訳可能属性・テキストを訳文に置換し、`wp.blocks.serialize()` で保存HTMLを再生成する。
3. サーバーの Validator が、原文と訳文を `parse_blocks` で比較し、**ブロック名・木構造・翻訳対象外の属性が同一**であること、`unfiltered_html` を持たないユーザーなら `wp_kses_post` を通ることを確認してから保存する。
4. LinkResolver が内部リンクを翻訳先言語の対応投稿へ書き換える（未翻訳ならリンクを保留リストに入れ、対応投稿ができた時点で再解決：I18N-03）。

#### 7.5.7 一括翻訳ジョブ（I18N-04）

- 管理画面「WP-NECO → 翻訳 → 一括翻訳」で範囲（投稿タイプ、カテゴリ、公開状態、更新日）と翻訳先言語を選び、ジョブを作成。
- ブラウザがワーカーとして `POST /translate/jobs/{id}/lease` で次の項目をリース（有効期限5分、Lock サービス）、翻訳・適用して `POST /translate/items/{id}/complete`。
- タブを閉じる・PC がスリープしてもリース期限切れで別セッションが再開できる。Screen Wake Lock API でスリープを抑止（対応ブラウザ）。
- 同じ原文・言語の重複作成は、Polylang の対応表と `source_hash` で防止（現行の「同じ言語の記事が既にあれば作らない」を継承）。
- 失敗項目だけ再試行、理由（モデル読込失敗、構造不一致、権限、ロック中）を表示。

#### 7.5.8 原文更新と再翻訳（I18N-05）

- 原文保存時にブロック単位のハッシュを計算し、翻訳先に変更のあるブロックを「更新候補」として表示。
- 翻訳先で人が編集したブロックは翻訳メモリで `origin=human` になり、**自動置換しない**。差分（原文の変更前後／現在の訳文／新しい機械訳）を並べ、適用を選ばせる。

#### 7.5.9 言語切替・SEO（I18N-06）

- URL・hreflang・サイトマップ・言語別メニューは Polylang の機能を使う。NECO は `neco/language-switcher` ブロック（デザイン統一版）を提供し、データは LanguageAdapter から取得。
- 下書きの翻訳は hreflang に含まれない（Polylang 既定の挙動を受入テストで確認）。

#### 7.5.11 高品質モード（PLaMo 3 8B ローカルサーバー）【確定 D-37】

| 項目 | 設計 |
| --- | --- |
| 位置づけ | 任意。既定はブラウザ内の 0.8B。翻訳パネル・一括翻訳画面で「エンジン：標準（ブラウザ）／高品質（PCの 8B）」を選ぶ |
| PC側 | 既存の起動スクリプト（`llama-server`、Vulkan、`127.0.0.1:18763`、PLaMo 用チャットテンプレート）を土台に、`runtime/`（llama.cpp 公式リリースの `llama-server`）とモデル（Hugging Face の公式配布元から利用者が取得）を揃える導入手順・起動ツールを作る。`web/`（独自の翻訳画面）は不要（翻訳画面は WordPress 側） |
| 接続 | WordPress の編集画面（ブラウザ）から `http://127.0.0.1:18763` の OpenAI 互換 API へ直接接続。サーバーは経由しない（§11.3 と同じ方針）。`--cors-origins` に WordPress 管理画面のオリジンを指定する必要があるため、起動ツールでサイトURLを設定させる |
| 共通化 | 0.8B と同じ分節・プレースホルダー・用語集・Validator・ジョブ管理を使い、推論部分だけを `TranslationEngine` インターフェースで差し替える |
| 検証 | 0.8B と 8B の品質（人手評価）・速度・必要メモリを代表ページで比較し、案内文（推奨GPU・メモリ）に反映【要検証】。HTTPS の管理画面から `127.0.0.1` への接続可否（ブラウザのローカルネットワークアクセス制限）を Chrome・Edge で確認【要検証】 |
| ライセンス | 8B も PLaMo Community License。モデルは同梱せず、導入時に条件を表示 |

#### 7.5.10 受入条件

仕様メモ I18N-02〜05 の受入条件案に加え：
- シェイプカバー・テーブル・見出しデザイン・パララックスを含むページを翻訳し、翻訳先をエディターで開いてブロック検証エラーが出ない。
- 一括ジョブの途中でタブを閉じ、別PCから再開して、完了済み項目を再生成しない。

---

### 7.6 Fonts（統合フォントマネージャー）

**対応要件** 追補03 §03.2。

| 項目 | 設計 |
| --- | --- |
| ローカル書体（Google Fonts・持ち込み） | WordPress Font Library（`wp_font_family` / `wp_font_face`）を使い、二重管理しない |
| 外部サービス | option `neco_font_sources`：`[{ id, provider: adobe|fontplus|morisawa|css, projectId|url, families: [{ name, cssFamily, weights }], domains, enabled }]` |
| プロバイダーアダプター | `head_tags( $families_used )`、`editor_tags()`、`families()`、`supports_subset` 等を実装。Adobe は公式の埋め込み（Webプロジェクトのスタイルシート）を出力。配信ファイルの抽出・再ホストは行わない |
| 適用 | サイト既定（本文・見出し）＝ Global Styles、ブロック種類ごとの既定＝ Global Styles のブロック単位、個別＝ブロックの `fontFamily` |
| 使用分のみ読込 | UsageCollector がページ描画中に使われた family/weight を収集し、ローカル書体はその @font-face だけ出力。外部プロジェクト単位の配信は「プロジェクト全体が読み込まれる」と管理画面に明示 |
| フォールバック | すべての family に代替スタック（和文ゴシック/明朝/丸ゴ/等幅の4系統）を自動付加 |
| プレビュー | 和欧混植・数字・約物・縦書きのサンプル文、実ブロックへの即時反映 |
| 診断 | `document.fonts` で読込状態を表示。文字単位の実使用書体は「確認不能（開発者ツールで確認）」と表示（追補03 §03.2.3） |
| パララックス・見出しデザイン | 独自のフォント一覧（旧 `pxs_fonts`）を廃止し、Fonts の登録書体から選ぶ。Google からの直接読込は既定で無効、明示的に選んだときだけ有効【確定 D-23】 |
| 外部サービスの初版 | Adobe Fonts を先行。FONTPLUS・Morisawa Fonts は契約条件の確認後【確定 D-26】 |
| 削除 | 使用箇所（投稿・テンプレート・プリセット）を検索して表示し、代替書体を選んでから削除 |

---

### 7.7 Assist（AI連携）

**対応要件** 仕様メモ§7、追補02 §8・§9、追補03 §03.4.2。**モデルは同梱せず、学習もしない**【確定】。

#### 7.7.1 構成

```
Assist パネル（エディター） ── モード：相談 / 操作ガイド / CSS・レスポンシブ診断 / 編集支援
   │
   ├─ ContextBuilder（選択ブロック＋親、設定値、Resolver結果、インスペクター結果、端末幅、トークン、使えるプリセット、ガイド辞書の検索結果）
   ├─ ToolRegistry（Abilities API）
   │    neco/get-block-context   neco/diagnose-css   neco/search-settings
   │    neco/list-presets        neco/propose-changes（変更案を返すだけ。適用しない）
   ├─ ProviderAdapter
   │    OpenAI / Anthropic / Gemini      ── サーバー経由（REST neco/v1/assist/chat、キーはサーバー保管）【確定 D-24】
   │    Ollama 等ローカル                 ── ブラウザから直接（http://localhost:11434 等）【要検証】
   └─ ChangeApplier（変更案 → 差分表示 → 承認 → 通常の setAttributes / Global Styles 更新 → Undo 可能）
```

**初版の範囲【確定 D-24】**：4接続先（OpenAI、Anthropic、Gemini、Ollama 等のローカルLLM）すべてに対応。機能は「相談・操作ガイド・CSS／レスポンシブ診断」の読み取り系。変更案の提示と適用（§7.7.2）は M3 以降。Gemini は HTML-NE と同様に無料枠でも使えるが、無料枠では入力がサービス改善に使われる場合があることを送信前の同意画面に表示する。

#### 7.7.2 変更案のフォーマット（モデル出力をそのまま実行しない）— M3 以降

```jsonc
{
  "summary": "カードの余白を狭め、画像を角丸にしてホバーで拡大します",
  "changes": [
    { "target": { "necoId": "k3f9a2b1" }, "setting": "block.spacing.padding", "device": "base", "value": "var:preset|spacing|s" },
    { "target": { "necoId": "p0q8m1c4" }, "setting": "block.border.radius",  "device": "base", "value": "var(--wp--custom--radius--l)" },
    { "target": { "necoId": "p0q8m1c4" }, "effect": { "add": { "trigger": "hover", "effect": "hover.zoom", "params": { "scale": 1.06 } } } }
  ]
}
```

- ChangeApplier が、対象の存在、設定IDがレジストリにあること、型・範囲（Sanitizer）、利用者の権限を検証する。通らない変更は表示だけして適用不可にする。
- PHP・JS・任意CSSの生成物を直接実行・保存する機能は提供しない（要素CSSへの提案は、CSS編集権限を持つ利用者がエディターに挿入して自分で保存する形）。

#### 7.7.3 接続・データ送信

| 項目 | 設計 |
| --- | --- |
| キー設定 | `neco_manage_assist`（管理者）のみ。Secrets で暗号化保存、表示はマスク |
| 利用 | `neco_use_assist`（既定：編集者以上）。モード別に権限を分けられる |
| 送信前確認 | 送信内容のプレビュー（選択ブロック・設定値・スクリーンショット有無）。初回は送信先と利用料が利用者の契約に依存する旨の同意 |
| 送信しないもの | APIキー、パスワード、Cookie、非公開投稿の全文（選択範囲を除く）、ユーザー情報 |
| 上限 | 1リクエストの入力文字数、1時間あたり回数（サイト設定）、タイムアウト 60 秒 |
| 失敗時 | 未設定・失効・上限・タイムアウトを区別して表示。編集・公開は通常どおり続行可能 |
| モデル一覧 | 各事業者のモデル一覧APIから取得し、画像入力・ツール呼び出し・構造化出力の可否を表示。モデル名はコードに固定しない |
| 履歴 | ブラウザのセッション内のみ（最大20往復、HTML-NE と同じ方針）。サーバーに会話は保存しない |

---

### 7.8 Layout（ヘッダー・ヒーロー・ページ表示・記事一覧）

**対応要件** 追補02 §6-2・6-6・6-7、追補03 F06・F07・F10・F11。

#### 7.8.1 コンテナとドラッグ配置（F10）

- `neco/container`：`display`（flex/grid）、方向、折返し、列テンプレート（比率：`fr` で保存）、ギャップ、整列、端末別。分割線のドラッグで比率変更（Studio §7.1.5）、最小幅の設定で「スマホのはみ出し」を防ぐ。
- `neco/layer`：重ね合わせは子に `position` 情報（%基準の x/y/w、z）を持たせ、**DOM順＝読み上げ順・フォーカス順**を保つ。重なり順の変更は z だけを変える（追補03 §03.3.1）。
- Bento は `neco/container` のバリエーション（グリッドのセル結合プリセット）。

#### 7.8.2 ヒーロー（F06）

- `neco/hero`：スライド（子ブロック `neco/hero-slide`）を持ち、スライド内の要素は `necoFx.anim[].timeline`（時間）で登場順を制御、スライド間の切替は hero 側の設定（フェード・スライド・自動再生・間隔）。
- 停止ボタン（自動再生時は必須表示、WCAG 2.2.2）、動き軽減時は1枚目を静止表示、スマホ用画像・配置。
- パララックス・背景動画は Motion と Suzaku の背景モードを共用。

#### 7.8.3 ページ単位の表示切替（F11）

- post meta `_neco_page.display = { header: inherit|show|hide, logo: inherit|show|hide, nav: inherit|show|hide, footer: inherit|show|hide, title: inherit|show|hide, transparentHeader: inherit|on|off }`。
- 解決順：ページ設定 → テンプレートの既定 → サイト既定。`header: hide` のとき logo/nav は無視（UIで灰色表示）。
- 実装：`render_block_core/template-part` フィルターで、該当パーツ（`area: header/footer`）を出力しない、またはパーツ内の対象ブロック（Site Logo / Navigation）を抑止する。
- ヘッダーを隠したページで導線がなくなる場合、品質チェックで警告。

#### 7.8.4 記事一覧の自動作成（F07）

- 「WP-NECO → 記事一覧を作成」：①固定ページを作り Query Loop パターンを配置する方式、②投稿アーカイブ（`home.html` / `archive.html`）の外観を変更する方式、を選択。
- ページ方式では最初に下書きを作り、固定ページ ID をサイト単位で `neco_site` に保存する。再実行時は同じページを開き、置換前のプレビューを提示して、管理対象の Query Loop にだけ変更を反映する。ページが削除済み、または管理対象のブロックを利用者が外した場合は、再作成・再配置を明示的に選ぶまで変更しない。
- 外観：カード構成（サムネイル・カテゴリ・日付・抜粋の表示）、グリッド列数（端末別）、カテゴリ等の絞り込み条件、並べ替え、ページ送り、0件時の表示をパネルで編集し、Query Loop の属性と子ブロックに反映する。閲覧者による動的な絞り込みは M3 の `neco/filter-list` で扱う。

#### 7.8.5 ヘッダー・フッタービルダー（追補02 §6-6）

- 初版：パーツ4種＋ヘッダー設定（固定、スクロールで縮小、透明→通常、スマホで上スクロール時のみ表示、高さ）。設定はヘッダーパーツ最上位グループの属性 `necoHeader` に保存し、公開側は小さなスクリプト（使用時のみ）で状態クラスを切り替え。
- 後続：配置のドラッグ編集、メガメニュー、言語別ナビ、条件付きヘッダー（ConditionEngine）。

---

### 7.9 Ads（広告）

**対応要件** 追補03 F05、§03.3.1、§03.4.1（広告コード）。

| 項目 | 設計 |
| --- | --- |
| データ | 非公開CPT `neco_ad`：名前、種別（`adsense` 構造化入力／`html` 任意コード）、コード、表示端末、有効/無効、ラベル表示（「広告」「PR」）、変更履歴（リビジョン） |
| 登録権限 | `neco_manage_ads` = 管理者かつ `unfiltered_html` を持つユーザーのみ（マルチサイトではスーパー管理者）【確定 D-27】 |
| 自動挿入の既定 | 無効。有効化時の初期値は「最初の H2 の前に1つ、上限3つ、間隔は段落5つ以上」【確定 D-27】 |
| 配置権限 | `neco_place_ads` = 編集者以上（ブロック `neco/ad-slot` で広告IDを選ぶだけ。コードは触れない） |
| 手動配置 | `neco/ad-slot`（動的ブロック、属性は `adId` のみ）。広告の無効化・削除は即時に公開側へ反映 |
| 自動挿入 | ルール（ConditionEngine）：投稿タイプ・カテゴリ・タグ・個別除外、位置（最初の段落後／各 H2 直前／n 番目の H2 直前／末尾）、最大数、最小間隔（段落数）、手動配置がある記事では自動挿入しない（既定） |
| 自動挿入の実装 | `the_content` 優先度 8（`do_blocks` の前）で `parse_blocks` し、**最上位のブロック列**にのみ `<!-- wp:neco/ad-slot {"adId":N,"auto":true} /-->` を仮想挿入。保存データは書き換えない。メインクエリの単一投稿のみ、フィード・REST・抜粋・プレビュー（設定で可）は除外 |
| 出力 | `<div class="neco-ad" data-ad="N"><span class="neco-ad__label">広告</span>…</div>`。CLS 対策として最小高さを設定可能 |
| プレビュー | エディターではコードを実行せずプレースホルダー表示（外部通信なし） |
| 監査 | 登録・変更・削除をログ（ユーザー・日時・差分のハッシュ） |

---

### 7.10 Feedback（不具合報告・改善要望）— M4【改訂4】

【改訂4】導入サイト側のフォームと公式の受付 API・保管・削除窓口が一体で、テーマの機能ではなくサポート体制に属するため、M4（発売準備・監査）で公式側と合わせて作る。

「WP-NECO → サポート」に不具合・改善要望のフォームを置く。初版の入力欄は種別、要約、発生条件、再現手順、期待した結果。使い方の質問には公開 FAQ を案内し、購入者フォーラムへのリンクは開設時に表示する。脆弱性報告は非公開窓口へ案内する（§11.7）。

| 項目 | 設計 |
| --- | --- |
| 権限 | `neco_send_feedback` を持つログイン済み利用者（既定は管理者）。REST の認可と nonce をサーバーで確認し、サイト・送信者・受付側で送信量と本文サイズを制限 |
| 診断情報 | 既定オフ。WP-NECO・テーマ・WordPress・PHP の版、有効モジュール、ブラウザを許可リスト化。有効プラグイン名は個別に追加できる。サイト URL、ログ、画面画像、鍵・Cookie・トークンは診断の自動収集対象から外す。添付ファイルは後続 |
| 確認 | 公式の宛先、送信する全項目を表示する。自由記入欄に含まれる機密情報を確認して除去できるよう、編集可能なプレビューにする。入力・診断の変更後は再確認と明示同意が必要。送信前でも報告文をコピーできる |
| 送信と再試行 | `POST /neco/v1/feedback` から SafeHttp で公式の HTTPS 受付 API に送る。プレビュー時に確定した内容を再検証し、明示操作の都度送信する。タイムアウト時は入力を画面に残し、内容が同じ手動再試行では同じ冪等キーを使う。受付側はキーと内容を照合し、同じ報告には同じ受付番号を返す |
| 受付と保存 | 受理時は受付番号を表示する。導入サイト側に送信本文・診断の履歴を作らない。公式側では報告を非公開で保管し、閲覧者、削除窓口、保存期間を発売前に決める。サポート履歴・修正通知は後続 |

**受入条件**　診断オフ時は診断項目が通信に含まれず、送信操作まで外部通信が発生しない。受付後の応答消失と再試行を再現し、報告が一件に留まることを確認する。受付停止中も報告文をコピーでき、管理画面の編集や公開表示を継続できる。

### 7.11 AntiSpam（コメントスパム対策）— M3

プラグイン側で WordPress 標準コメントを補助する。モジュールが有効なら基本防御はサイト内で完結する。標準の承認設定・コメント禁止設定・既存プラグインが決めた厳しい扱いは維持する。

| 段階 | 処理 |
| --- | --- |
| 対象 | `wp-comments-post.php` の標準フォーム投稿と、core REST のコメント新規作成。編集者向けの注釈、ピンバック・トラックバック、既存コメントの更新は別の経路として扱う |
| 保存前の制限 | 標準フォームは `pre_comment_on_post`、REST は対象の新規作成処理に限って `rest_request_before_callbacks` で、共通のレート制限を1回実施する。上限超過時は再試行の目安を示し、コメントを保存せず 429 を返す。モジュール独自の外部検証より先に処理する |
| 送信元と保存 | サイト単位・短い時間窓で、ログイン済みはユーザー単位、ゲストは信頼できる送信元を基にしたサイト別 HMAC で集計する。共有回線を考慮して閾値を試作する。転送ヘッダーは明示設定した信頼済みプロキシ経由のみ参照。カウンターの更新は並行送信でも原子的に行い、永続オブジェクトキャッシュの有無で判定を変えない |
| 判定 | ハニーポット、送信の速さ、URL 数、禁止語、短時間の同文をスコア化。キャッシュ済みフォーム、JS 無効や REST クライアントによるフォーム項目の欠落、自動入力や速い入力を考慮し、単独の弱い兆候で拒否しない。語句・リンク・頻度の閾値は日本語と英語の実例で調整 |
| 振り分け | `pre_comment_approved` で通常処理・承認待ち・スパム隔離を適用する。core の拒否・保留・スパムを承認へ変更しない。スコアは保存するコメントの状態に反映し、自動削除は既定オフ |
| モデレーション | WordPress のコメント一覧で理由コードを確認し、権限を持つ担当者が復元・承認できる。IP、トークン、コメント本文は判定理由のメタに複製しない |
| Turnstile | 初版の任意連携・既定オフ【確定 D-28】。標準フォームで利用し、Secret は Secrets に保持する。サーバーの Siteverify で成功・想定ホスト・アクションを確認し、無効・期限切れなら再入力を案内する。障害や、ウィジェットを利用できない対応経路では承認待ちに回す。Siteverify に任意の `remoteip` は送らない |

WordPress のフォームと REST ではコメント作成経路が異なる。両経路で早期の制限と最終状態を別々に検証する。[WordPress 標準フォーム処理](https://developer.wordpress.org/reference/functions/wp_handle_comment_submission/)・[REST コメント作成](https://developer.wordpress.org/reference/classes/wp_rest_comments_controller/create_item/)・[コメント承認フィルター](https://developer.wordpress.org/reference/hooks/pre_comment_approved/)・[Turnstile Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

**受入条件**　ゲスト・ログイン済み、共有回線、キャッシュ有無、JS 無効、フォームと REST、同時投稿、リンク付きの正当な投稿、Turnstile 障害、誤判定の復元を確認する。WordPress のコメント承認制を維持し、モジュール停止で判定フック・ウィジェット・外部通信が解除されることを確認する。

### 7.12 Updater（公式更新・購入ID）— M4【改訂4】

仕様メモ LIC-01/02、追補03 §03.4.3。【改訂4】販売・配布の基盤として M4 で実装する。M3 までの機能は購入ID・更新の有無に依存させない（下表「利用とサービスの分離」）。

| 項目 | 設計 |
| --- | --- |
| 更新確認 | `Update URI` ヘッダー＋ `update_plugins_{hostname}` / `update_themes_{hostname}`。12時間ごと、失敗時は指数バックオフ |
| 購入ID | 「WP-NECO → ライセンス」で登録。登録済みサイトの資格確認には購入ID、製品版と D-36 で確定した最小限のサイト識別子を送る。未登録時は資格確認を行わない。互換性は署名済みメタデータと手元の WP・PHP・製品版で判定 |
| 利用とサービスの分離 | 購入ID未登録・期限切れ・認証サーバー停止でも、**インストール済みの全機能は動作**し、公開ページは影響を受けない。更新とサポートの資格表示だけが変わる |
| 真正性 | 配布物の署名済みマニフェストに製品スラッグ、版、互換性条件、ZIP の SHA-256・サイズ、有効期限・鍵IDを含める。Ed25519 署名とマニフェストの対象を同梱公開鍵で検証し、取得した ZIP のハッシュとサイズも展開前に照合する |
| 鍵運用 | ローテーション用の公開鍵を重ねて同梱する。配布サーバーに署名用秘密鍵を置かない。鍵の保管者、失効、初期インストールの信頼の起点、鍵漏えい時の代替配布経路は M4 開始前に決める（D-30） |
| 互換性判定 | 署名済みメタデータに `requires_theme` / `requires_core` / `requires_wp` / `requires_php` を含める。現在と更新後の組み合わせを確認し、安全に順次更新できる経路を案内する。中間の組み合わせが成立しない場合は自動更新を止め、検証済みの移行・復旧手順を案内する |
| 表示 | 保証期限、対応環境、配布履歴、再取得条件（仕様メモ LIC-01） |
| テーマの更新 | プラグインの Updater がテーマの更新も担当する（テーマはプラグイン必須のため、テーマ側にアップデーターを置かない：D-33） |
| 販売との連携【改訂1】 | 販売は Square を想定（D-30、ユーザー回答）。Square は決済の仕組みで、購入IDの発行・更新ファイルの配布・資格の確認は行わないため、**購入IDの発行と更新配布は別に用意する必要がある**。候補：署名を検証した Square の Webhook または公式 API で支払い完了を確認し、公式サービス用の推測困難な購入資格情報を発行する。方式は `D-30` の続きとして発売前に決める。プラグイン側は「購入IDを登録し、配布サーバーに照会する」インターフェースだけを先に作り、販売方式に依存しない形にする |
| 更新保証の表示【改訂1】 | 「製品の終了日＋購入日からの最低保証期間」の方式（D-29）。配布サーバーが返す `support_until` を表示する |

公式更新では `upgrader_pre_download` の段階で対象を限定し、WP-NECO 側で ZIP を一時ファイルに取得する。検証成功時はそのファイルのパス、失敗時は `WP_Error` を返して展開を止める。他製品の更新は WordPress に委ねる。期限切れの情報、意図しない旧版、別製品のパッケージを拒否し、失敗時は一時ファイルを削除する。[WordPress のパッケージ取得処理](https://developer.wordpress.org/reference/classes/wp_upgrader/download_package/)

**受入条件**　テーマとプラグインの各更新について、改変・検証不能・通信停止・非互換・更新中断を確認する。更新前のコードとデータの復旧手順を M4 で試し、書き換えたデータ形式が旧版で読めない場合はバックアップからの復旧を案内する。

### 7.13 Code（HTML-NE との関係）

【確定 D-09】

- **WP内に移植する機能**：要素検証→CSS書き戻し、Flex／グラデーション生成、CSS数値のホイール調整、class/id 一覧、AI相談の「挿入前確認・取り消し・生成後の変更検出」→ Studio §7.1.8 と Assist に統合。
- **デスクトップアプリ**：WordPress テーマ・プラグインの配布物には含めない（容量 170MB 超、Windows 限定、Electron の更新・脆弱性対応が別途必要）。製品とは別扱い。
- **移植の進め方**：HTML-NE は元ソースがない（D-08 回答）。`resources/app.asar` を展開してJSを読み、操作仕様（画面・手順・取り消しの単位）を文書化してから、WP用に TypeScript で新規に書く。コードの流用はしない（出所監査 §13.6 の対象を減らすため）。

---

### 7.14 Community（公式サイトの購入者フォーラム）

【確定 D-31】公式サイトに bbPress 等で設置する。テーマとプラグインの発売工程から分け、開設時期と担当は D-42 で決める。当面の工程は初版以降の開設を基準とする。

- 公開領域はマニュアル、FAQ、既知の問題、重要なセキュリティ告知。購入者領域は質問、一般的な改善提案、作品紹介を扱い、開設時に投稿の通報・審査・削除、登録・投稿の制限を用意する。
- 公式アカウントに購入資格をひも付ける。閲覧・投稿の認可は公式サイト側で行い、検索結果・フィード・REST・キャッシュにも同じ公開範囲を適用する。購入資格の失効時は会員領域へのアクセスだけに反映する。
- 開設時はファイル添付とプリセット配布を後続扱いとする。提供時は添付の実体・サイズ・閲覧権限、プリセットのスキーマ・版互換性と素材の権利を確認する（§9.5）。
- 開設判定では未ログイン・有効な会員・失効済み会員・モデレーターの閲覧と操作を確認する。非公開の脆弱性窓口はフォーラムと独立して案内する（§11.7）。

---

## 8. 既存プラグインの統合・移行手順

### 8.1 共通方針【改訂1：D-05・D-06 確定】

既存7点は一般公開しておらず、利用者はユーザー本人のみ（D-05・D-06 回答）。そのため、**製品には旧名称との互換層を入れない**。

1. **すべて改名する**：ブロック名 → `neco/*`、ショートコード → `neco_*`、option・メタキー → `neco_*`・`_neco_*`、REST → `neco/v1`、テキストドメイン → `wp-neco`、CSSクラス → `neco-*`、表示名 → 「WP-NECO 〇〇」。作者表記も WP-NECO に統一。
2. **保存形式は新しく作り直してよい**：旧版の deprecated（Suzaku の v11〜v14 など）は引き継がない。新ブロックの初版を「保存形式 v1」とし、以後の変更から deprecated を積む。
3. **単体版の開発は止める**【確定 D-06】。統合版の有効化時に旧プラグインが有効なら「旧プラグインを無効化してください」と表示するだけにする（併存検出の切替機能は作らない）。
4. **変換ツールは作らない**【確定 D-40】：旧プラグインを使ったサイトには新テーマを導入しないため、旧コンテンツの変換は不要。旧プラグインのコードは「機能と検証観点の仕様書」として扱う。

### 8.2 Suzaku Shaped Cover → WP-NECO シェイプカバー ほか3ブロック

| 手順 | 内容 |
| --- | --- |
| 1 | `WP Suzaku Box/` のソースとテストを `legacy/` に取り込み（参照用）、新ブロック `neco/shaped-cover` `neco/split-cover` `neco/image-text-box` `neco/pinned` を TypeScript で作る。属性名は整理し直す（例：色は `var:preset|color|slug` を受け付ける形式で最初から設計） |
| 2 | 共通デザイン（`design.js` / `editor-design.js`）は `@neco/components` の共通パネルで置き換える |
| 3 | タイピング・ピン止め・ホバー・スクロール表示・背景パララックスは Motion のエフェクトとして実装し、ブロック固有のランタイム（`view.js`）は持たない |
| 4 | Suzaku のテスト（`tests/*.cjs`：ピン止めの中間演出、パララックス、履歴復元、文字のみ、間隔計算など）を新ブロック向けに書き直し、同じ観点の検証項目を維持する |
| 5 | 翻訳可能属性を宣言（§7.5.4） |

### 8.3 Tablexcel → WP-NECO テーブル

§7.4 の通り。`neco/table` として作り直し、`wp_tablexcel/tests/` を移植する。`core/table` からの変換は維持。

### 8.4 Midashi Designs → WP-NECO 見出しデザイン

| 手順 | 内容 |
| --- | --- |
| 1 | `neco/heading` として作り直す（30デザイン、H2〜H4、自動連番、任意番号・ラベル） |
| 2 | キーカラー／サブカラーとカラーテーマ8種は、テーマのトークン（accent-1 / accent-2）とスタイルバリエーションに統合。独自の設定画面「設定 > 見出しデザイン」は廃止し、Global Styles で設定する |
| 3 | 登場アニメーション7種（文字と装飾が別々に動く）は Motion のエフェクトとして辞書に登録し、他のブロックでも使えるようにする |
| 4 | `core/heading` からの変換、`core/heading` への戻し変換を用意（目次プラグインやSEOとの互換のため、出力は通常の `h2`〜`h4` 要素） |
| 5 | ショートコード `[neco_heading]` は互換のために残すか、ブロックのみにするかを実装時に判断（新規利用者には不要。ブロックのみを推奨） |

### 8.5 Parallax Studio → Motion（標準エディターへの一本化）

【確定 D-22】最終的に**すべての機能を標準エディターに集める**。旧専用エディターは既存サイトの参照用とする。WP-NECO では代表シーンを標準エディターで再現し、操作・表示の同等性を確認する【確定 D-40】。

| 段階 | 内容 | 受入条件 |
| --- | --- | --- |
| M-1 受け皿 | `neco/scroll-scene`（スクロールシーン）、`neco/layer`、`neco/marquee`、`neco/shape` と Motion のエフェクト（登場・退出60種超、ループ35種超、背景切替28種、パララックス）を実装 | Parallax Studio の機能一覧（README の主な機能）をすべて標準エディターで再現できる |
| M-2 タイムライン | §7.2.6 の下部パネル。スクロール進行度（%）での表示区間、背景切替マーカー、端末別レイアウト | Parallax の「タイムラインで表示範囲をバー調整」「背景の切替位置をマーカーで調整」が同等に行える |
| M-3 再現確認 | 変換ツールは作らない（D-40）。代わりに、Parallax Studio の初期シーンと代表的なシーン数点を標準エディター（`neco/scroll-scene`＋子ブロック＋`necoFx`）で作り直し、旧版と並べて表示・動きを比較する。対応表（text→heading/paragraph、image→image、video→video、marquee→`neco/marquee`、shape→`neco/shape`、layout→`neco/layer`、enter/exit/loop/parallax→`necoFx`、backgrounds→シーン背景）は機能の網羅確認に使う | 旧版の機能一覧のすべてに対応する設定がある。差異を一覧化して解消 |
| M-4 全画面 | `template_include` による全画面テンプレートは使わず、テーマの `page-canvas.html` を使う | |
| M-5 シーン用の投稿タイプ | 作らない。シーンはすべて投稿本文のブロックとして保存する（旧 CPT `pxs_scene` とショートコードは製品に含めない） | |

### 8.6 Quick Inserter → WP-NECO クイック挿入

Studio の機能として作り直す（§7.1.7）。設定値は引き継がない（D-40）。

### 8.7 PLaMo 3 Translation Drafts → WP-NECO 翻訳

- REST は `neco/v1/translate` に一本化（旧 `plamo3-drafts/v1` は残さない）。
- Polylang 前提は維持。Polylang 未導入時は Translate モジュールを「依存不足」として有効化不可にし、導入手順を表示。
- 既存の翻訳下書きは Polylang の対応表にあるため、そのまま使える。

### 8.8 モジュール停止時の公開表示

| モジュール | 停止時の公開側 |
| --- | --- |
| Motion | 演出なしで内容を表示（`necoFx` は render 時付加のため自動で消える）。`neco/scroll-scene` は子ブロックを縦に並べた通常表示になる |
| Blocks | 静的保存のHTMLは残るが、専用CSS・JSがなくなり崩れる。→ **停止しても基礎CSSだけは読み込む「表示維持モード」**を既定にする |
| Table | HTMLは残る。横スクロールCSSは表示維持モードで維持 |
| Translate | 翻訳済み投稿は通常の投稿として残る（Polylang が管理） |
| Ads | 広告枠は出力されない |
| Fonts | 外部プロジェクトのタグが消え、代替書体で表示 |
| AntiSpam | WordPress と他の有効なプラグインの承認・判定に戻る。既存の隔離状態は WordPress に残る |
| Feedback | 管理画面のフォーム・送信経路を外す。公式側に受付済みの報告は公式の保存方針に従う |

「表示維持モード」は §5.2 の「無効モジュールは何も読み込まない」原則の例外として、**公開用CSSのみ**を読み込む（REST・JS・外部通信はなし）。

---

## 9. データモデル一覧

### 9.1 オプション

| キー | 内容 | autoload |
| --- | --- | --- |
| `neco_modules` | 有効モジュールと版 | yes |
| `neco_site` | テーマ外のサイト設定（Studio・Motion・Layout 等のサイト既定）。JSON、`schema` 付き | yes（小さく保つ） |
| `neco_schema_versions` | モジュール別スキーマ版 | yes |
| `neco_font_sources` | 外部フォント接続 | no |
| `neco_tr_glossary` | 用語集 | no |
| `neco_ads_rules` | 広告自動挿入ルール | no |
| `neco_spam` | スパム対策設定 | no |
| `neco_license` | 購入ID（暗号化）、資格状態キャッシュ | no |
| `neco_secrets` | 暗号化済みの秘密情報（APIキー、Turnstile Secret） | no |
| `neco_lock_*` | Lock サービスのリース | no |

### 9.2 投稿タイプ

| CPT | 公開 | 用途 |
| --- | --- | --- |
| `neco_preset` | 非公開 | ユーザー保存のプリセット（`kind`: site/block/timeline）。本文に JSON |
| `neco_ad` | 非公開 | 広告 |
| `wp_font_family` / `wp_font_face` | core | ローカル書体 |

### 9.3 メタ・カスタムテーブル

| キー／テーブル | 内容 |
| --- | --- |
| post meta `_neco_page` | ページ単位設定（表示切替、トークン上書き、フォント上書き）。`register_post_meta` で REST 公開（`edit_post` 権限） |
| post meta `_neco_page_css` | ページCSS（＋リビジョン） |
| post meta `_neco_tr_source` | 翻訳元とハッシュ |
| comment meta `_neco_spam_reasons` | 判定ルールのコード・版・記録時刻。コメントに関連付け、§11.6 の期限で削除 |
| `{prefix}neco_spam_limits` | サイト単位の短期カウンター。期限付き識別子、時間窓、回数のみ。外部キャッシュに依存しない |
| `{prefix}neco_tr_jobs` / `neco_tr_items` / `neco_tr_memory` | 翻訳（§7.5.3） |
| `{prefix}neco_log` | 監査ログ（広告・CSS・設定の重要変更、更新）。保持期限付き |

### 9.4 アンインストール

既定は**データを保持**（再インストール時に復元できるため）。「WP-NECO → ツール → すべてのデータを削除」で明示的に削除し、エクスポートを先に促す【確定 D-35】。

### 9.5 エクスポート／インポート

- 対象：トークン（Global Styles のユーザー層）、`neco_site`、プリセット、広告（コードを含めるかは選択）、用語集、フォント接続（**キー・契約情報は除外**）、翻訳メモリ。
- 形式：ZIP（`manifest.json` に製品版・スキーマ版・含有物、各データJSON、プリセットの画像）。
- インポートは ZIP の展開先外への書込・シンボリックリンク・過大サイズを拒否し、各データをスキーマ検証してから反映。未知の効果・未登録の書体・存在しないメディアは一覧で警告（追補02 §5 保存仕様）。

---

## 10. REST API・権限設計

### 10.1 エンドポイント一覧（`neco/v1`）

| ルート | メソッド | 権限 | 説明 |
| --- | --- | --- | --- |
| `/settings/registry` | GET | `edit_posts` | 設定定義（編集画面用） |
| `/settings/resolve` | POST | `edit_post`（対象） | 値と出所の解決 |
| `/site` | GET/POST | `neco_manage_settings` | サイト設定 |
| `/modules` | GET/POST | `manage_options` | モジュール一覧・有効化 |
| `/presets` | GET/POST | GET:`edit_posts` / POST:`neco_manage_presets` | プリセット |
| `/presets/{id}` | GET/PUT/DELETE | 同上（作成者は自分のものを編集可） | |
| `/fonts/sources` | GET/POST | `neco_manage_fonts` | 外部フォント接続 |
| `/translate/prepare/{postId}` | GET | `edit_post`＋`create_posts` | 分節と翻訳先候補 |
| `/translate/drafts/{postId}` | POST | 同上 | 翻訳下書きの作成（Validator） |
| `/translate/jobs` | GET/POST | `neco_translate_bulk` | 一括ジョブ |
| `/translate/jobs/{id}/lease` | POST | 同上 | 項目のリース |
| `/translate/items/{id}/complete` | POST | 同上＋項目の `edit_post` | 結果の保存 |
| `/assist/chat` | POST | `neco_use_assist` | クラウドAIへの中継 |
| `/assist/providers` | GET/POST | GET:`neco_use_assist` / POST:`neco_manage_assist` | 接続設定（キーは返さない） |
| `/ads` | GET/POST | GET:`neco_place_ads`（名前とIDのみ）/ POST:`neco_manage_ads` | 広告 |
| `/embed/resolve` | POST | `edit_posts` | URL 判別・OGP（SafeHttp） |
| `/feedback` | POST | `neco_send_feedback` | 確認済みの報告のみ送信（§7.10）。受付番号または再試行可否を返す |
| `/license` | GET/POST | `manage_options` | 購入ID |
| `/export` / `/import` | POST | `manage_options` | 入出力 |

**共通規則【設計】**：すべてのルートに `permission_callback`（`__return_true` 禁止）と `args` スキーマ（型・範囲・列挙）を定義。応答は必要な項目だけ。秘密情報は決して返さない。`BaseController` で強制する。

### 10.2 独自権限とロール割当（初期値）

| 権限 | 管理者 | 編集者 | 投稿者 | 寄稿者 | 納品先編集者【確定 D-19】 |
| --- | --- | --- | --- | --- | --- |
| `neco_manage_settings`（サイト設定・モジュール） | ✓ | | | | |
| `neco_edit_site_design`（Global Styles・ヘッダー設定） | ✓ | | | | |
| `neco_edit_custom_css`（ページ・要素CSS） | ✓ | | | | |
| `neco_manage_presets`（プリセット作成・共有） | ✓ | ✓ | | | |
| `neco_edit_effects`（ブロックにエフェクト付与） | ✓ | ✓ | ✓ | ✓ | |
| `neco_manage_fonts` | ✓ | | | | |
| `neco_manage_ads`（＋`unfiltered_html` 必須） | ✓ | | | | |
| `neco_place_ads` | ✓ | ✓ | | | |
| `neco_translate`（1記事） | ✓ | ✓ | ✓（自分の記事） | | |
| `neco_translate_bulk` | ✓ | ✓ | | | |
| `neco_use_assist` | ✓ | ✓ | 設定次第 | | 設定次第 |
| `neco_manage_assist` | ✓ | | | | |
| `neco_send_feedback` | ✓ | | | | |
| `neco_manage_spam`（サイト全体のスパム設定） | ✓ | | | | |
| `moderate_comments`（判定理由の確認・隔離からの復元。対象の `edit_comment` も必要） | ✓ | ✓ | | | |

- 納品先編集者は、制作者が指定した投稿のテキスト・画像フィールドのみ編集できる（D-19）。ブロックロックと `contentOnly` は操作 UI に使い、サーバーでは保存前に公開済み・保存済みの構造と比較して、許可した変更だけを受理する。ブロックの追加・削除・並べ替え・型変更、スタイル・効果・CSS・同期パターンやテンプレートの変更を拒否する。許可設定自体は制作者だけが更新できる。
- core REST、オートセーブ・リビジョン復元、対応する他の保存入口でも同じ制約を確認する。制約を共通適用できない入口は当該ロールの権限から外す。§13.3 のテストには、許可された内容の保存と権限外の保存拒否を両方含める。
- 権限は `map_meta_cap` で対象（投稿・プリセット）ごとに判定する。

---

## 11. セキュリティ・プライバシー設計

追補03 §03.4 の対策表を前提にする。M0 で、権限変更、外部通信、任意コード・ファイルの受入、更新配布を横断してレビューする。一般の投稿者、納品先編集者、訪問者、公式サービスをそれぞれ別の権限・信頼境界として扱う。

### 11.1 入力から出力までの規則

| 経路 | 入力時 | 保存時 | 出力時 |
| --- | --- | --- | --- |
| ブロック属性（NECO） | REST/エディターから受けた値を Sanitizer で型検証（render 時にも再検証） | — | `WP_HTML_Tag_Processor` の `set_attribute`（自動エスケープ）、CSS 値は Sanitizer の CSS 型（`url(`・`expression`・`;`・`}` を拒否） |
| ページ・要素CSS | `neco_edit_custom_css` 権限、`</style` を拒否、`@import`・外部 `url()` を拒否（許可リスト外） | post meta | `<style>` 内に出力（`wp_strip_all_tags` 相当で `<` を除去） |
| 広告コード | 管理者かつ `neco_manage_ads`＋`unfiltered_html`。登録・編集・復元・インポートの全経路で判定 | 非公開 CPT（リビジョン） | 任意コードは意図した公開枠だけで実行。管理画面とプレビューにはプレースホルダーを出力 |
| 翻訳結果 | Validator（構造一致）＋ `unfiltered_html` なしなら `wp_kses_post` | 投稿 | core の通常出力 |
| プリセット・インポート | スキーマ検証、文字列は kses、URL は `esc_url_raw` | CPT | 適用時に再検証 |
| AI 出力 | 構造化変更案のみ受理、ChangeApplier で検証 | 通常の属性として | 同上 |

### 11.2 外部通信の一覧

管理画面では送信主体・目的・宛先・送信項目・有効状態を表示する。WP-NECO が発行するサーバー側の通信は SafeHttp を通す。ブラウザからの通信と WordPress コア・他プラグイン自身の通信は別に扱う。

| モジュール | 宛先・送信主体 | 契機 | 送るデータ | 既定 |
| --- | --- | --- | --- | --- |
| Updater | 公式更新サーバー（サーバー） | 12時間ごと・手動 | 登録時のみ購入ID・サイト識別子・製品版で資格確認（§7.12） | 公式更新のみ。資格確認は登録後 |
| Translate | Hugging Face のモデル配布先／任意の PLaMo 3 8B ローカルサーバー（編集者のブラウザ） | モデル取得／高品質モードの実行 | モデル取得に本文を送らない。ローカル実行は翻訳対象の文章を送信 | 操作時 |
| Assist | 設定した AI 事業者（サーバー）／Ollama 等（編集者のブラウザ） | 送信ボタン | 確認した文脈。クラウドの場合は認証用のキー | 設定・操作時 |
| Fonts | Adobe 等（閲覧者のブラウザ）／ローカル配信用の取得元（登録時の取得経路） | ページ表示／書体登録 | 書体要求と接続情報。外部直配信では閲覧者の IP 等が配信元に渡る | ローカル配信を優先 |
| Embed | 対応先・OGP（編集時のサーバー）／埋め込み先（閲覧者のブラウザ） | URL 入力／閲覧者の操作 | 対象 URL、閲覧者の操作後は提供元への接続情報 | ファサード既定オン |
| Ads | 登録された広告事業者（閲覧者のブラウザ） | 有効な広告枠の表示 | 登録コードと事業者に依存。適用する表示・同意条件を発売前に確認 | 自動挿入オフ |
| AntiSpam | Cloudflare（閲覧者のブラウザとサーバー） | 対象コメントフォーム表示／コメント送信 | ウィジェットへの接続情報。サーバー検証はトークンと Secret | オフ |
| Feedback | 公式受付 API（サーバー） | 送信ボタン | 確認・同意した報告、冪等キー | 手動 |

公開ページの描画経路では WP-NECO からサーバー側の外部通信を行わない。コメント送信や更新確認は独立したリクエストで行う。

### 11.3 SafeHttp のポリシー

- 既知サービスはモジュールごとの HTTPS 許可ホスト・ポートを使う。認証付き通信はリダイレクト禁止。OGP のように公開 URL を扱う機能は専用ポリシーとし、認証情報や Cookie を渡さない。
- `wp_safe_remote_request` 系を使い、接続先は公開ネットワークに限定する。リダイレクトは各遷移先で同じ許可条件を確認し、上限は 3 回。TLS 検証を有効にし、タイムアウト、応答サイズ、想定する形式の上限を用途別に設ける。固定宛先の大容量 ZIP には専用上限を使う。[WordPress の安全な HTTP リクエスト](https://developer.wordpress.org/reference/functions/wp_safe_remote_request/)
- ローカル LLM と PLaMo 3 8B は編集者のブラウザから接続する（§7.5.11・§7.7）。ローカル接続の許可はサーバー側のポリシーから分離する。
- 応答本文・認証ヘッダー・資格情報を含む URL はログへ保存しない。失敗時は機能ごとに定めた復帰経路を使う。

### 11.4 秘密情報（Secrets）

- `sodium_crypto_secretbox` で暗号化して option に保存。暗号鍵は `wp-config.php` の定数 `NECO_SECRET_KEY`（未定義時は `AUTH_KEY`＋`SECURE_AUTH_SALT` から導出し、管理画面で定数の設定を推奨表示）【確定 D-25】。
- DB が漏えいしても鍵が別にあれば復号できない、というのが目的。サーバー全体が侵害された場合は保護できない旨を文書化。
- エクスポート・診断・ログ・REST 応答に含めない（BaseController と Exporter で除外キーを強制）。M0 で Sodium の利用可否を検査し、利用できない環境では暗号化が必要な設定・連携を停止して管理画面に理由を表示する。公式更新は署名検証できる場合にだけ実行する。

### 11.5 品質ゲート

- M0 から静的解析、依存監査、権限・外部通信テストを CI に組み込む。配布候補を対象に、人による更新・広告・保存・認可のレビューと、追補03 §03.4.4 に定める発売前検査を実施する。
- 権限表（§10.2）を基に、未ログイン・購読者を含め、対象別の認可と無効モジュールのルート・Cron・通信の停止を確認する。停止時の公開用 CSS の扱いは §8.8 に従う。
- 未解消の重大な脆弱性、認可テストの失敗、公式更新の真正性検証・復旧の失敗は発売を止める。M4 の発売判定記録に対象バージョン、検証結果、残課題、担当を残す（§13.4）。

### 11.6 プライバシー

- WordPress のプライバシーポリシー案内（`wp_add_privacy_policy_content`）に有効な機能の文案を追加する。機能別に送信先、保存目的、保存期間、閲覧・削除権限を記載する。
- AntiSpam の送信元識別子は暫定で最長24時間、判定理由は最長30日。期限切れのデータは集計・表示から外し、定期処理で削除する。モジュール停止時に短期カウンターと削除待ちの判定理由を消去する。コメント本体の保持・削除は WordPress のモデレーション方針に従う。
- コメントにひも付く判定理由は WordPress の個人データのエクスポート・削除に対応する。Feedback の受付済みデータは公式側の削除窓口で扱う（§7.10）。期間と削除手順は M4 で実測・確認する。

### 11.7 脆弱性の受付と修正

- ログインや購入資格に依存しない非公開の報告窓口を設け、公式サイトと管理画面から案内する。受付担当、代替窓口、一次応答・対応の目標は発売前に決める。
- 受付後は限定された担当者が影響するバージョンと重大度を確認し、修正、回帰検証、署名付き更新の配布、利用者への通知を行う。報告者と公開時期を調整し、セキュリティ告知に対象版、修正版、利用者の対応を示す。
- M4 で、模擬報告の受付から修正版の配布・告知までを通して確認する。

---

## 12. 性能設計

### 12.1 予算（暫定値。試作で確定）【仮】

| 項目 | 目標 |
| --- | --- |
| テーマの基礎CSS（gzip） | ≤ 15KB（ブロック別CSSは使用時のみ） |
| NECO 機能を使っていないページの追加JS | **0 バイト** |
| NECO 機能を使っていないページの追加CSS | **0 バイト**（表示維持モードの対象ブロックがない場合） |
| Motion ランタイム コア（gzip） | ≤ 8KB、エフェクト別 ≤ 2KB |
| エディター起動時の追加JS（gzip） | ≤ 250KB（Studio/Motion の基本）。インスペクター・タイムライン・コードエディター・Assist・翻訳は開いたときに遅延読込 |
| 翻訳モデル | 初回のみ約548MB（ブラウザキャッシュ）。管理画面で容量と削除方法を表示 |
| Core Web Vitals | 代表デモで LCP ≤ 2.5s、INP ≤ 200ms、CLS ≤ 0.1（モバイル、実測） |

### 12.2 手段

- AssetManager による使用分のみの読込（§2.3）、エフェクトCSSのチャンク化、`wp_enqueue_block_style` によるブロック別CSS。
- 公開側JSは Script Module（`type=module`、遅延実行）。
- スクロール処理は単一 rAF、画面外スキップ、`will-change` は再生中のみ付与。
- 画像：`fetchpriority="high"` をヒーローの最初の画像に自動付与、それ以外は `loading="lazy"`（core の挙動を尊重）。
- フォント：使用分のみ、`font-display: swap`、重要書体の preload は効果を計測して採用（追補03）。
- 計測：同一環境で公開側・編集側を別々に計測（仕様メモ PERF の要検証）。CI で Lighthouse CI を代表ページに対して実行し、予算超過で警告。

---

## 13. 開発体制・品質保証・リリース工程

### 13.1 リポジトリ構成（モノレポ）

```
wp-neco/                 （非公開。この PC のローカル Git リポジトリ【確定 D-38】。場所は A:\Document\WP NECO\wp-neco。リモートなしのため、バックアップは別途）
├─ theme/                テーマ
├─ plugin/               専用プラグイン
├─ packages/             共有JS（@neco/components, @neco/data, @neco/motion …）
├─ legacy/               既存7点の原本とテスト（参照用・読み取り専用。配布物には含めない）
├─ tests/
│  ├─ php/               PHPUnit（WP テストスイート）
│  ├─ e2e/               Playwright（wp-env 上）
│  ├─ js/                Jest
│  └─ fixtures/          旧保存形式のブロック、シーンJSON、翻訳サンプル
├─ tools/                ビルド・署名・リリース・互換表生成
└─ docs/                 本書を含む設計資料、マニュアル原稿
```

### 13.2 開発環境

- `@wordpress/env`（Docker）で WordPress 7.1 系の最新パッチと暫定の PHP 8.3 を組み合わせ、Polylang を自動導入する。M4 では、確定した最低版の組み合わせと発売時のサポート対象の新しい組み合わせを確認する（D-41）。
- Node LTS、Composer。

### 13.3 テスト方針

| 種別 | 対象 |
| --- | --- |
| 単体（PHP） | Sanitizer、Resolver、StyleCompiler、ConditionEngine、Extractor/Validator、広告挿入、スパム判定 |
| 単体（JS） | 設定検索、necoId 重複解消、ChangeApplier、タイムライン計算、Motion の合成 |
| ブロック互換 | 全ブロックの保存形式フィクスチャを読み込み→再保存→差分なし（Suzaku の `verify.cjs` の手法を全ブロックへ拡張）。旧プラグインの保存形式は引き継がないため、新ブロックの v1 からフィクスチャを積み上げる |
| 既存テストの移植 | `legacy/` の Suzaku（ピン止め・パララックス・履歴復元・文字のみ・間隔計算）と Tablexcel（モデル単体・E2E・操作・スクロール）の検証観点を新ブロックのテストに移す |
| E2E | 編集→保存→公開→再編集の往復（追補03 P1 の判定材料）、デュアルプレビュー、プリセット適用、翻訳（WebGPU が使えるランナーで）、権限マトリクス |
| 視覚回帰 | 代表ページの PC/スマホのスクリーンショット比較 |
| アクセシビリティ | axe による自動検査＋キーボード操作の手動チェックリスト |
| 性能 | Lighthouse CI（§12） |
| セキュリティ | PHPCS+WPCS、PHPStan、ESLint、Composer/npm audit、Plugin Check、リリース候補で OWASP ZAP（追補03） |

### 13.4 開発マイルストーンとリリース【改訂1・改訂4】

D-15・D-16 の回答（候補のエフェクト・ブロックを初版からできるだけ多く）と、D-36 の回答（まずテーマの完成を最優先）に合わせ、旧 P0〜P3 を「初版までの内部マイルストーン」に組み替えた。

【改訂4】**全機能を完成させてから、販売準備・SEO・コード監査を行う。** M3 はテーマの機能に関する項目だけの「初版の機能完成」とし、購入ID・更新配布・保証・サポート窓口など機能にかかわらない項目は、M3 完了後の **M4「発売準備・監査」** にまとめた（旧 RC。M2 と並行して進める扱いをやめた）。**初版の発売は M4 完了後**とする。M3 までに M4 の作業は行わないが、判断事項（D-29・D-30・D-36・D-41・D-42）の回答は M4 開始前までに順次もらう。M3 までの機能は、購入ID・更新・公式サイトの有無に依存しない作りを保つ（§7.12）。

| 段階 | 主な成果物 | 完了条件 |
| --- | --- | --- |
| **M0 基盤** | 非公開リポジトリ、ビルド、CI、コード出所監査（§13.6）、ModuleManager、SettingsRegistry/Resolver、StyleCompiler、necoId、Sanitizer/Caps/RestBase/SafeHttp/Lock/Secrets、Migrator、テーマの骨組み（theme.json トークン・テンプレート・パーツ）、エフェクト辞書と35候補の対応表 | 監査で問題のあるコードを特定済み。権限表・外部通信一覧・設定定義の例がそろう。空のモジュールを有効・無効にしてREST・アセットが出入りすることをテストで確認 |
| **M1 既存機能の作り直し＋制作体験の核** | §7.3.1 の M1 ブロック（Suzaku・Tablexcel・Midashi の後継含む）、Motion ランタイムと既存資産由来のエフェクト（Parallax・Suzaku・Midashi）、Studio（設定検索・要素→設定・簡易インスペクター・ドラッグ調整・クイック挿入）、Layout（F06/F10/F11/F07）、Fonts（Font Library 経路・持ち込み）、Embed（F02） | M1 対象の後継機能で移植したテストに合格。編集→保存→公開→再編集の往復、モバイル、フォールバック、未使用アセットの抑制を確認 |
| **M2 初版の主要機能** | §7.3.1 の M2 ブロック、35エフェクト候補のうち M1 未着手分を優先度順に実装、タイムラインUI、scroll-scene と代表シーンの再現確認、デュアルプレビュー、ブロックプリセット60点前後、ページCSS・要素CSS、Translate（文単位・独自ブロック・一括ジョブ）、Table 拡張、F01・F09、Adobe Fonts、Assist（読み取り系・4接続先）、納品先編集者ロール | 代表シーンを標準エディターで再現できる（D-22・D-40）。縦書き・翻訳・納品先編集者の保存が受入条件を満たす |
| **M3 初版の機能完成**【改訂4】 | テーマの機能に関する残り全部：§7.3.1 の M3 ブロック、エフェクト・ブロック候補の未完了分の継続、F03/F04/F08（§7.2.8）、広告（手動＋自動挿入、F05・§7.9）、AntiSpam（Turnstile 任意、§7.11）、品質チェック（§7.1.10）、日本語ガイド・猫ナビ（§7.1.9）、M1・M2 で残った機能の仕上げ | 各機能の受入結果（§16）を確認し、広告と AntiSpam の失敗時・復元時の試験を通す。初版に収録する機能を確定（機能凍結）し、未完了分を初版以降へ回すかを決める |
| **M4 発売準備・監査**【改訂4】（M3 完了後） | **販売・配布**：Updater（公式配布・署名・更新確認・復旧、§7.12）、購入IDと資格確認、販売基盤（D-30）、更新保証の表示（D-29）、互換表（§13.5）／**サポート**：Feedback（不具合報告と公式の受付 API、§7.10）、公式の報告受付と非公開の脆弱性窓口（§11.7）、マニュアル・FAQ／**SEO**：テーマ出力の点検（見出し構造、メタ情報、構造化データ、多言語の hreflang・サイトマップ（§7.5.9）、表示速度）と公式サイトの整備／**監査**：コード出所の再監査（§13.6）、セキュリティ検査（PHPCS+WPCS、PHPStan、Plugin Check、依存監査、権限マトリクス、OWASP ZAP）、性能（Lighthouse CI、§12.1 の予算）、アクセシビリティ、確定した最低版の動作環境での検証（D-41）／**発売判定**（§11.5・§11.7） | 購入→購入ID→更新・復旧、報告受付→修正→告知を通しで確認。監査の重大な指摘を解消し、§16 の受入結果、初版で提供する機能、残課題を発売判定記録に残す |
| **初版以降** | Assist の編集支援（変更案の適用）、FONTPLUS・Morisawa、条件付きテンプレート、詳細な広告ルール、Akismet、公式フォーラム（開設時期は D-42）、マルチサイトのネットワーク設定 | 互換性を保って追加 |

D-15・D-16 の全候補は実装計画に残す。初版の収録範囲は制作体験の試作結果と受入状況から M3 の完了時に決める（M4 では機能を追加せず、監査の指摘への修正だけを行う）。具体的な期間は M1 の実績を基に見積もる。

### 13.6 コード出所監査（M0）【改訂1】

D-07 の回答（全点をAIで作成。第三者コードの混入は未確認）を受けて追加。

| 対象 | 確認内容 | 問題があった場合 |
| --- | --- | --- |
| 全7点の JS / PHP / CSS | 既知のOSS・公開コードとの一致検索（ライセンス検出ツール＋特徴的な関数・コメント・定数での検索）。ライセンス表記のないコピーがないか | 機能を保ったまま書き直す（D-07 回答）。今回は全ブロックを作り直すため、新コードは監査済みの設計書と仕様から書く |
| Suzaku の形状データ | SVG パスが Shape Divider App 等の素材と一致しないか | 形状を独自に描き直す |
| PLaMo 3 Drafts の同梱物 | wllama 3.12.0 開発ビルドと公開WebGPUデモの入手元、版、ライセンス全文、改変の有無 | 公式リリース版に置き換え、ライセンス全文と著作権表示を同梱。出所が確認できない部分は削除して書き直す |
| HTML-NE | Monaco・jQuery・Electron 以外の同梱物（`app.asar` 内の依存） | 製品外のため参考扱い。移植するのは仕様のみ（§7.13） |
| PLaMo 3 モデル | PLaMo Community License の条件（商用利用の登録、表示義務） | 製品にモデルを同梱しない方式を維持し、利用者に条件を表示 |

監査結果は `docs/provenance.md` に記録し、配布物の `licenses/` に第三者ライセンスをまとめる。この監査の目的は「第三者の権利を侵害していないか（ライセンス違反のコードが混じっていないか）」の確認で、有償製品として必要なもの。一方、自社コードの権利を主張することは想定しないため、AI生成コードの著作権について専門家への確認は行わない【確定 D-39】。

### 13.5 互換表とバージョン規則

- テーマ・プラグインとも SemVer。メジャー同士で互換を保証（Theme 1.x ⇔ Core 1.x）。
- 互換表（`compat.json`）をビルド時に生成し、更新メタデータと管理画面の両方で使う。
- データ形式を変える変更は Migrator のマイグレーションを必ず伴い、ダウングレード時の扱い（読み取り専用で開く等）を明記。

---

## 14. 判断が必要な事項

判断事項は、記入できる形式で別ファイル **`WP-NECO-decisions.md`** にまとめた。本文中の `D-xx` はそのファイルの番号を指す。

### 14.1 決定済み（改訂1で反映）

| 区分 | 決定内容 |
| --- | --- |
| 動作環境・技術 | WP 7.1+（D-01）、PHP の当初判断は 8.1+（D-02、発売時の対応版は D-41 で再決定）、`@wordpress/scripts`＋TS（D-03）、ブレークポイント 781/1023（D-12）、`@layer` 不使用（D-13）、CodeMirror（D-21） |
| 構成・命名 | プラグイン1本＋モジュール（D-04）、**全ブロックを `neco/*`・表示名「WP-NECO 〇〇」に改名**（D-05）、単体版は開発停止（D-06）、仮スラッグで着手（D-14）、**テーマはプラグイン必須**（D-33） |
| 既存資産 | HTML-NE は機能のみ移植（D-09）、Parallax の専用エディターは標準エディターへ一本化（D-22）、Google Fonts は既定でローカル配信（D-23） |
| 範囲 | **全エフェクト・全ブロックを初版からできるだけ多く**（D-15・D-16）、タイムラインは下部パネル（D-17）、スマホ表示は右常設（D-18）、納品先編集者ロールを作る（D-19）、プリセット60点前後から（D-20） |
| 翻訳 | Polylang 依存（D-10）、ブラウザ実行（D-11） |
| 外部連携 | Assist は4接続先・読み取り系から（D-24）、鍵は wp-config 定数推奨（D-25）、Adobe Fonts 先行（D-26）、広告は既定無効・管理者のみ登録（D-27）、Turnstile 任意（D-28） |
| 販売・運用 | 保証は「終了日＋最低保証期間」（D-29）、販売は Square を想定（D-30）、フォーラムは公式サイト上（D-31）、無料版なし（D-32）、マルチサイトはサイト単位（D-34）、データは既定で保持（D-35） |

### 14.2 未決（`WP-NECO-decisions.md` §7 に追加）

| # | 内容 | 期限 |
| --- | --- | --- |
| D-07（続き） | 出所監査の結果を受けた書き直し範囲 | M0 完了時 |
| D-29（続き） | 価格・税表示、最低保証期間の長さ、保証の対象 | 発売前 |
| D-30（続き） | 決済と購入資格・更新配布の連携方式、署名鍵の保管・失効・復旧手順 | M4 開始前 |
| D-36 | 自社所有／クライアントサイトの判定 | 発売前（テーマ完成を優先） |


### 14.3 決定済み（改訂2で反映）

| # | 決定 |
| --- | --- |
| D-37 | PLaMo 3 8B を「高品質モード」として任意で使えるようにする（§7.5.11） |
| D-38 | この PC のローカル Git リポジトリ（`A:\Document\WP NECO\wp-neco`） |
| D-39 | AI生成コードの権利の専門家確認は行わない（第三者コードの出所監査は実施） |
| D-40 | 旧プラグインのコンテンツ変換ツールは作らない（旧プラグインを使ったサイトには新テーマを導入しない） |

---

### 14.4 改訂3で追加した確認事項

| # | 内容 | 期限 |
| --- | --- | --- |
| D-41 | PHP の発売時最低版。M0 の暫定検証は PHP 8.3 | M0 の対応環境・配布ヘッダー確定前 |
| D-42 | 公式サイト側の担当・受付体制、保存期間、フォーラムの開設時期 | M4 開始前。フォーラム固有の運用条件は開設前 |
| §7.3.5・§7.11 | 縦書きの入力互換性、スパム判定の閾値と短期保持の実測 | 各機能の受入前 |

---

## 15. 付録

### 15.1 命名規則

| 対象 | 規則 | 例 |
| --- | --- | --- |
| PHP 名前空間 | `WPNeco\<Module>\` | `WPNeco\Motion\Renderer` |
| 関数（グローバル） | `neco_` | `neco_is_module_active()` |
| option / meta | `neco_` / `_neco_` | `neco_site`, `_neco_page` |
| ブロック | `neco/<name>` | `neco/container` |
| ブロック属性（core 拡張） | `neco` 接頭辞 | `necoId`, `necoFx`, `necoCss` |
| CSS クラス | `neco-` ＋ BEM | `neco-card__media` |
| CSS 変数 | `--neco-` | `--neco-header-height` |
| REST | `neco/v1` | |
| フック | `neco/` 区切り | `apply_filters( 'neco/motion/effects', $defs )` |
| テキストドメイン | `wp-neco` | |
| JS パッケージ | `@neco/*` | `@neco/components` |

### 15.2 ページ設定（`_neco_page`）のスキーマ

```jsonc
{
  "schema": 1,
  "display": { "header": "inherit", "logo": "inherit", "nav": "inherit", "footer": "inherit",
               "title": "inherit", "transparentHeader": "inherit" },
  "tokens":  { "color.accent-1": "#d94f30" },       // このページだけのトークン上書き
  "fonts":   { "body": null, "heading": "adobe:xxxx/futura-pt" },
  "motion":  { "disableAll": false },
  "layout":  { "contentWidth": null }
}
```

### 15.3 ブロックプリセットのスキーマ

```jsonc
{
  "schema": 1,
  "id": "neco.card.hover-lift",
  "name": "浮き上がるカード",
  "category": ["カード", "ホバー"],
  "description": "ホバーで少し浮き上がり、影が濃くなります。",
  "targets": ["neco/card", "core/group"],
  "parts": ["style", "effects"],
  "inherit": "site",
  "style":   { "border": { "radius": "var(--wp--custom--radius--l)" }, "shadow": "var:preset|shadow|s" },
  "effects": { "interact": [ { "trigger": "hover", "effect": "hover.lift", "params": { "y": -6 } } ] },
  "roles":   null,
  "requires": { "modules": ["motion"], "blocks": [] },
  "media":   [],
  "thumbnail": "presets/thumbs/card-hover-lift.webp",
  "since": "1.0.0"
}
```

### 15.4 自動挿入される広告のマークアップ（仮想）

```html
<!-- wp:neco/ad-slot {"adId":12,"auto":true,"rule":"before-h2-1"} /-->
```

### 15.5 翻訳ジョブ項目の状態遷移

```
pending ──lease──▶ leased ──complete──▶ done
   ▲                 │  └─fail(retryable)──▶ pending（attempts+1、上限3）
   │                 └─lease 期限切れ──────▶ pending
   └──────────── failed（上限超過・構造不一致）── 手動再試行 ──┘
skipped：対象外（翻訳済み・権限なし・非対応ブロックのみ）
```

---

## 16. 参照要件と受入シナリオ

追補03 §03.3 の実装希望を、実装箇所と完了判定に対応付ける。M1 以降、代表ページで「編集 → 保存 → 公開 → 再編集」を通す。制作中に見つかった問題は操作手順、端末・ブラウザ、期待結果と実際の結果、優先度を記録し、次の試作に反映する。

| 要件 | 実装箇所・段階 | 受入時に確認する操作 |
| --- | --- | --- |
| F01 ページ登場 | §7.2.5〜7.2.6・M2 | ページの見出し・画像・セクションを指定順に再生し、再編集で順序が復元される。JS の失敗や動き軽減時にも本文が読める |
| F02 統合埋め込み | §7.3.4・M1 | 対応・非対応・取得失敗の各 URL を貼り付ける。ファサードは操作まで提供元と通信せず、失敗時は元 URL を開ける |
| F03 カスタムカーソル | §7.2.8・M3 | PC でカーソルを変更してもリンク・入力欄を識別でき、タッチ・キーボードで通常の操作ができる |
| F04 ローディング | §7.2.8・M3 | 低速回線と取得失敗で上限時間内に表示が解除され、本文操作を遮らない |
| F05 広告 | §7.9・M3 | 名前付き広告を手動配置し、見出しルールを設定する。除外条件、上限・間隔、手動枠との重複、権限の違いを確認する |
| F06 ヒーロー | §7.8.2・M1、タイムラインは M2 | 文字・画像・ボタンを持つスライドを編集し、端末別表示、停止、動き軽減時の静止表示を確認する |
| F07 記事一覧 | §7.8.4・M1 | 下書きを作成し、カード・並び順・絞り込み・0件時の表示を変更する。再実行で重複や手動編集の上書きが起きない |
| F08 フレームアニメーション | §7.2.8・M3 | 連番画像の速度とループを調整し、スクリプト停止や動き軽減時は静止画で表示する |
| F09 縦書き | §7.3.5・M2 | 日本語 IME で段落と見出しを入力し、選択・Undo・保存・再編集・狭い画面での表示を確認する |
| F10 自由配置・比率調整 | §7.1.5・§7.8.1・M1 | ドラッグ、数値入力、キーボードで同じ配置を作り、取り消し・端末別継承・DOM の読み順を確認する |
| F11 ヘッダー・ロゴ切替 | §7.8.3・M1 | 継承・表示・非表示を切り替え、個別ページだけに反映されることと設定解除後の復帰を確認する |

上記に加え、設定を探す → 対象要素を選ぶ → 適用元を確認する → スマホだけ調整する → プリセットとして再利用する、という一連の操作を試す（仕様メモ §3〜4、追補02 §5〜6）。フォントはプレビューと公開表示、外部書体の失敗時の代替を確認する（§7.6）。購入後の機能は §7.10〜§7.12・§7.14 と §11.7 の受入条件に従う。

**次の作業**　M0 で作成済みのローカルリポジトリと `legacy/` の参照資産を使い、PHP の対応下限、コード出所監査、共通基盤とテーマ骨組みの順に進める。
