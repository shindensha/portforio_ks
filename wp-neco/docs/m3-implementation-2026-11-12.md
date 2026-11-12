# WP-NECO M3 の実装（2026-11-12）

追加検査の結果・修正・残課題は [M3 検査・設計照合](m3-audit-2026-11-12.md) を参照。この文書は検査前の実装記録。

設計書 §16（改訂4）の **M3 初版の機能完成** を実装した。ブランチは `feat/wp-neco-m3`（`feat/wp-neco-m2-remaining` から分岐）。**この段階では検査・合格判定は行っていない。** 確認したのは TypeScript の型検査・ESLint（変更したパッケージ）・本番ビルド・PHP の構文検査だけ。

M3 完了時に行う「機能凍結（初版に収録する機能の確定）」は、検査の結果を見て決める。

## 実装した内容

| 設計 | 実装 | 主なファイル |
| --- | --- | --- |
| 35候補・辞書の未完了分（§7.2） | ホバー：ズームレンズ、吸い寄せ（マグネティック）、表裏をめくる（タップ・フォーカスでも）。特別な動き（1ブロック1つ）：SVG ラインドロー（見えたとき／スクロール連動）、見出し・段落の常時横スクロール、スクロール連動動画、横スクロールセクション（スマホは既定で通常表示）。静的加工：2色パターン背景6種、境界線の形7種。デュオトーンは WordPress 標準機能（状態 `core`） | `plugin/src/Modules/Motion/Fx.php`・`Renderer.php`、`packages/motion/src/special.ts`、`plugin/modules/motion/assets/{special,interact,static}.css`、`packages/motion-editor/src/{fx.ts,panel.tsx}` |
| F03・F04・ページ遷移（§7.2.8） | 「WP-NECO → 動きの設定」：カスタムカーソル（点・輪・点と輪・反転、細かく指せる装置だけ、リンク・入力欄では標準の手がかり）、ローディング（ロゴ・インジケーター・バー、準備完了・エラー・上限時間で解除、操作を妨げない、最初のページだけも可）、ページの切り替え（View Transitions） | `plugin/src/Modules/Motion/SiteMotion.php`、`plugin/modules/motion/assets/cursor.js` |
| §7.3.1 M3 ブロック | パラパラ（F08）、360度ビューア（WebGL）、ステップ（＋項目）、インタラクティブ動画、シミュレーター（eval を使わない式評価）、グラフ（表の necoId＋範囲または CSV から SVG、読み上げ用の表）、絞り込み一覧、条件付き表示、動的データ（＋ Block Bindings ソース `neco/post-data`）、広告枠 | `packages/blocks/{frames,panorama,steps,step,video,calculator,chart,filter-list,conditional,dynamic-field,ad-slot}/`、`packages/blocks/shared/expr.ts`、`plugin/src/Modules/Blocks/{Chart,PostData}.php` |
| F05 広告（§7.9） | 非公開 CPT `neco_ad`（設定は本文の JSON でリビジョンに残る）、AdSense の構造化入力と広告コード、表示端末・ラベル・最小の高さ。登録は `neco_manage_ads`（unfiltered_html を持つ管理者）、配置は `neco_place_ads`。エディターではコードを実行しない。自動挿入（既定は無効、初期値は最初の H2 の前・上限3・段落5つ以上）：投稿タイプ・カテゴリー・タグ・除外・位置・上限・間隔・手動配置の除外。`the_content` 優先度 8 で最上位ブロックへ仮想挿入。監査ログ | `plugin/src/Modules/Ads/*` |
| AntiSpam（§7.11） | フォームと REST で1回ずつの送信回数制限（原子的なカウンター、信頼済みプロキシ）、ハニーポット・署名付き入力時刻・リンク数・禁止語・連投の点数化、厳しくする方向だけの振り分け、理由コードの保存と一覧表示、任意の Turnstile（Siteverify でホスト名・用途を照合、障害時は承認待ち） | `plugin/src/Modules/AntiSpam/*` |
| 品質チェック（§7.1.10） | 公開前チェック（サイドバーと公開前パネル）：コントラスト（WCAG 2.2 AA）、代替テキスト、見出しレベルの飛び、スマホ幅 390px でのはみ出し候補、動きの量、使っていない書体 | `packages/studio-editor/src/quality*.ts(x)` |
| 日本語ガイド・猫ナビ（§7.1.9） | 初回ツアー（5手順、ハイライトと完了条件）、ブロックごとの「やってみよう」、表示 ON/OFF、利用者ごとの進み具合（ユーザーメタ `neco_guide`）、設定の説明。内容は `data/guides/*.json`、AIアシストの操作ガイドと共用 | `packages/studio-editor/src/guide.tsx`、`plugin/data/guides/`、`Studio/Module.php` |
| Assist 編集支援（§7.7.2） | 「編集支援」モード：AI は変更案の JSON を返すだけ。エディターで対象・項目・値を検証し、選んだ変更だけを通常の属性更新で適用（元に戻せる）。Abilities API に `neco/search-settings`・`neco/list-presets`・`neco/propose-changes`（確認のみ）を登録 | `packages/assist/src/{change-applier.ts,proposal.tsx}`、`plugin/src/Modules/Assist/Abilities.php` |

## 初版以降に回すもの（M3 では作らない）

- 設計書で「初版以降」とされているもの：FONTPLUS・Morisawa、条件付きテンプレート、詳細な広告ルール、Akismet 連携、公式フォーラム、マルチサイトのネットワーク設定
- M4 の項目：Updater・購入ID・Feedback・公式の受付・SEO の点検・コード監査（設計書 改訂4）
- 360度ビューアのホットスポット、グラフの凡例クリックでの表示切替、絞り込み一覧のページ送り（必要なら初版以降）

## 開発環境の注意

M2 の記録と同じく、Linux では `node node_modules/typescript/bin/tsc --noEmit -p .`、`NODE_ENV=production WP_EXPERIMENTAL_MODULES=true node node_modules/webpack/bin/webpack.js --config webpack.config.js --mode production`、`node node_modules/@wordpress/scripts/scripts/lint-js.js <パス>` で実行した。

## 検査で確認してほしいこと

- エフェクト：レンズ・吸い寄せ・めくり（タッチ・キーボード）、SVG 描画、常時横スクロール（読み上げで重複しないこと）、スクロール動画（キーフレーム間隔の短い動画で滑らかか）、横スクロール（スマホ・リサイズ）、パターン・境界線、動きを減らす設定・JS 無効
- F03・F04：カーソルがリンク・入力欄の手がかりを妨げないこと、タッチで出ないこと。ローディングが低速回線・取得失敗で上限時間内に消え、操作を遮らないこと（F04 の受入条件）
- M3 ブロック：保存・再編集でブロック検証エラーが出ないこと、キーボード・スクリーンリーダー、JS 無効時の表示、グラフの表からの更新と範囲指定、シミュレーターの式の誤り表示、条件付き表示とページキャッシュ、動的データの非公開メタの非表示
- 広告：名前付き広告の手動配置、自動挿入の各位置・除外・上限・間隔・手動配置との重複、権限の違い（編集者はコードに触れない）、無効化・削除の即時反映、エディターで外部通信がないこと（F05 の受入条件）
- AntiSpam：ゲスト・ログイン済み、共有回線、キャッシュ有無、JS 無効、フォームと REST、同時投稿、リンク付きの正当な投稿、Turnstile 障害、誤判定の復元、モジュール停止でフック・ウィジェット・通信が解除されること（§7.11 の受入条件）
- 公開前チェック・猫ナビ：判定の誤検出、ツアーの完了条件、進み具合の保存、猫の非表示
- 編集支援：変更案の検証（不正な項目・値・存在しない necoId の拒否）、適用と元に戻す、取り消し
- 全体：PHPCS・PHPStan・既存の PHP／E2E 検査の回帰、モジュール切替（Ads・AntiSpam・Motion を止めたときに何も残らないこと）
