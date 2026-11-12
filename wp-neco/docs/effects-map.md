# エフェクト候補と辞書IDの対応表

追補02 §2 の35候補と、エフェクト辞書（`plugin/data/effects/*.json`）のIDの対応。進捗管理に使う（設計書 §7.2.2）。

- 辞書は `node tools/gen-effects-seed.js` で生成する。現在 177 件（登場・退出 65、ループ 36、背景切替 28、スクロール 8、テキスト 4、見出し 7、静的加工 12、操作 10、ページほか 7）。
- 状態：`planned`＝定義のみ／`ready`＝CSS・JS 実装済み。M1 終了時点で dictionary 上の ready は 126 件、M2 で 12 件を追加（`node tools/gen-motion-css.js` が更新。M2 の追加分は同スクリプトの ready 一覧に登録済み）。
- M2 で追加した効果の実装：静的加工は `modules/motion/assets/static.css`、操作系は `interact.css` とランタイム（チルト・波紋・ライトボックス・カウントアップ・タッチのツールチップ）、スクロールズームはパララックスの拡大として出力。
- 「既存資産」は、動きの仕様の参考にできる旧プラグインの機能。コードは流用せず新しく書く。

## 35候補

| # | 候補 | 辞書ID | 層 | 既存資産 | 実装段階 | 状態 |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | テキストマスク | `static.text-mask` | static | — | M2 | ready |
| 02 | シェイプマスク | `static.shape-mask` | static | Suzaku の形状 | M1 | ready |
| 03 | デュオトーン | `static.duotone`（標準機能を使用） | static | core | M1 | 標準機能（core のデュオトーン） |
| 04 | ブレンドモード | `static.blend` | static | Parallax | M1 | ready |
| 05 | 画像フィルター | `static.filter` | static | Parallax | M1 | ready |
| 06 | グラデーションオーバーレイ | `static.gradient-overlay` | static | Suzaku | M1 | ready |
| 07 | ガラスエフェクト | `static.glass` | static | — | M2 | ready |
| 08 | グロー・ネオン | `static.glow` | static | Parallax | M1 | ready |
| 09 | グレイン・ノイズ | `static.grain` | static | — | M2 | ready |
| 10 | 画像の重なり・透過合成 | `static.layered` | static | — | M2 | ready |
| 11 | ライトボックス | `click.lightbox` | interact | core | M2 | ready |
| 12 | ホバーズーム | `hover.zoom` | interact | — | M1 | ready |
| 13 | ホバー画像切替 | `hover.swap` | interact | — | M2 | ready |
| 14 | フリップカード | `hover.flip` | interact | — | M2 | ブロック `neco/flip-card` で提供 |
| 15 | 3Dチルト | `hover.tilt` | interact | — | M2 | ready |
| 16 | 画像ズームレンズ | `hover.lens` | interact | — | M3 | ready |
| 17 | Before / After | （ブロック `neco/before-after`） | — | — | M2 | — |
| 18 | ホットスポット | （ブロック `neco/hotspot`） | — | — | M2 | — |
| 19 | マグネティック | `hover.magnetic` | interact | — | M3 | ready |
| 20 | クリックエフェクト | `click.ripple` | interact | — | M2 | ready |
| 21 | フェード・スライドリビール | `reveal.fade`、`reveal.fade-up` ほか `reveal.*` 65種 | anim | Parallax | M1 | ready |
| 22 | マスクリビール | `reveal.mask`（＋ Parallax のマスク／ワイプ系 `reveal.*`） | anim | Parallax | M1 | ready |
| 23 | スタッガー | `reveal.stagger`（＋各 `reveal.*` の `stagger`） | anim | Parallax | M1 | ready |
| 24 | スクロールズーム | `scroll.zoom` | anim | Parallax | M2 | ready |
| 25 | スティッキー演出 | `scroll.sticky`、`scroll.pin` | anim | Suzaku（ピン止め） | M1 | ready |
| 26 | テキストアニメーション | `text.split-reveal`、`text.typing` | anim | Parallax、Suzaku | M1 | ready |
| 27 | SVGラインドロー | `svg.line-draw` | anim | — | M3 | ready |
| 28 | 数値カウントアップ | `text.count-up` | anim | — | M2 | ready |
| 29 | スクロール連動動画 | `scroll.video` | anim | — | M3 | ready |
| 30 | ページトランジション | `page.transition` | anim | — | M3 | planned |
| 31 | アコーディオン | （core の Accordion を使用） | — | core | M1 | — |
| 32 | タブ切替 | （core の Tabs を使用） | — | core | M1 | — |
| 33 | モーダル表示 | （ブロック `neco/modal`） | — | — | M2 | — |
| 34 | カルーセル・スライダー | （ブロック `neco/slider`） | — | — | M2 | — |
| 35 | ツールチップ・ポップオーバー | `hover.tooltip` | interact | — | M2 | ready |

## 35候補以外で辞書に入れたもの

| 辞書ID | 内容 | 既存資産 | 実装段階 |
| --- | --- | --- | --- |
| `loop.*`（36種） | 表示中の動き（ふわふわ・振り子・鼓動 など） | Parallax | M1 |
| `transition.*`（背景の切り替え） | スクロールシーン・ヒーローの背景切替 | Parallax | M2：ヒーローはフェード・スライド・ズームイン/アウト・ぼかし・ワイプ・円形を実装。スクロールシーンの背景切替は28種すべてをブロックの設定（`bgTransition`、背景ごとの `transition`）で実装（辞書の項目は参照用で、`necoFx` からは使わない） |
| `scroll.parallax` | 要素のパララックス（縦・横・回転・拡縮・不透明度） | Parallax | M1 |
| `scroll.bg-parallax` | 背景画像のパララックス | Suzaku | M1 |
| `scroll.blur-reveal`、`hover.blur-reveal` | 背景をぼかして文字を表示 | Suzaku | M1 |
| `scroll.horizontal` | 横スクロールセクション | — | M3（ready） |
| `text.marquee` | 常時横スクロール | Parallax | M2（ブロック `neco/marquee` で提供） |
| `heading.*`（7種） | 見出しの文字と装飾が別々に動く登場 | Midashi | M1 |
| `static.shape-divider`、`static.pattern-bg` | 境界線の形状、2色パターン背景 | Suzaku | M1 |
| `hover.lift` | ホバーで浮き上がる | — | M1 |
| `page.load-sequence` | F01 ページ読み込み時の登場（タイムラインの scope: page） | — | M2・ready |
| `page.cursor`、`page.loader` | F03 カーソル、F04 ローディング | — | M3 |

## M3 で追加したもの（2026-11-12）

- ホバー：`hover.lens`（ズームレンズ）、`hover.magnetic`（吸い寄せ）、`hover.flip`（中の1つ目と2つ目を表裏としてめくる。タップ・フォーカスでも反応）
- 特別な動き（1ブロックに1つ）：`svg.line-draw`（見えたとき／スクロール連動）、`text.marquee`（見出し・段落を常時横スクロール）、`scroll.video`（スクロールで動画を再生位置ごと動かす）、`scroll.horizontal`（縦スクロールで中のブロックを横に流す。スマホは既定で通常表示）
- 静的な加工：`static.pattern-bg`（2色パターン6種）、`static.shape-divider`（境界線の形7種）
- `static.duotone` は WordPress 標準のデュオトーン（画像・カバーのブロック設定）を使う（状態 `core`）
- `page.cursor`・`page.loader`・`page.transition` はブロックではなくサイト設定（状態 `site`、「WP-NECO → 動きの設定」）

## MIT の Skills から翻案したもの（2026-11-12）

出所・ライセンスの詳細は [provenance.md](provenance.md) の「Skills から翻案した効果」と `plugin/CREDITS.md` を参照。

| 種類 | 辞書 ID |
| --- | --- |
| 入場（8） | `reveal.slide-up` `reveal.slide-down` `reveal.slide-left` `reveal.slide-right` `reveal.glass-in` `reveal.spring-in` `reveal.rubber-in` `reveal.drop-in` |
| ループ（9） | `loop.ping` `loop.scale-dot` `loop.rubber-band` `loop.flash` `loop.nudge` `loop.flip-x-loop` `loop.shimmer` `loop.stripes` `loop.gradient-spin` |
| ホバー（8） | `hover.glow` `hover.gradient-border` `hover.underline` `hover.fill` `hover.press` `hover.icon-spin` `hover.glass-frost` `hover.shine-sweep` |
| 見た目の追加設定 | `static.glass` の「縁の光」 |
| サイト設定（F04） | ローディングの「3つの点」「二重リング」「グラデーションの輪」 |
