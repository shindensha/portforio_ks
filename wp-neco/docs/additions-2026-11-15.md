# 追加・修正（2026-11-15 第3回）

| 項目 | 内容 | ファイル |
| --- | --- | --- |
| 形をマスク方式に | ヘッダーの下端・フッターの上端の形を、上から塗る方式から CSS マスクに変えた。形の外側は切り抜かれ、下のページの背景が見える。背景（色・グラデーション・画像）は「面」（`.neco-hs__hero-surface`、`.neco-hf__bg`）に入れて面だけをマスクするので、パララックスなどで画像が動いても形の線は動かない。形のデータは1か所（`plugin/data/shapes.json`）にまとめ、サーバー（CSS のデータ URI）と編集画面（絵で選ぶ欄）が同じ描き方をする。「下端の形の色」の設定はなくした | `tools/gen-shapes.mjs`、`HeaderStudioRender::shape_svg()/shape_mask()`、`header-studio.css`、`fields.tsx`（ShapeField） |
| オーナー作成の形5種 | `design/shapes/*.svg`（黒＝残る部分、下端用、1440×100）を取り込み、スウッシュ・重なるスウッシュ・流れ星・ねこの足跡・ジグソーパズルとして追加。SVG はパス（path・polygon・rect）と塗り・透明度だけを取り出し、それ以外（画像・文字・変形・フィルター等）があると生成を止める。幅 1626 で描かれた「重なるスウッシュ」は 1440 の枠で切り取った。形のあるカバーなどのブロック（`packages/blocks/shared/design.ts`）でも選べる（上端は上下逆さ、左右反転と横幅の伸縮に対応。「上下反転」はこれらの形では表示しない） | `design/shapes/`、`packages/blocks/shared/edge-shapes.ts`（生成） |
| 形のアクセントカラー | ヘッダー・フッターの形に2色目を付けられる。同じ形をアクセント色で描いた層を面の下に置き、面のマスクを太さの分だけずらして、形にそった帯として見せる | `header-studio.css`、`HeaderStudioRender` |
| AI 連携の手順 | 「AIアシスト」画面の先頭に、いまの状態（接続先・モデル・暗号化専用の鍵）と、AI の選び方・API キーの取り方（各社の画面へのリンク）・登録（wp-config の定数を含む）・モデル選び・上限・エディターでの使い方・うまくいかないときを表示 | `Assist/SettingsScreen::guide()` |
| ブロックパターン | テーマにパターン17種を追加（ヒーロー3・企業サイト9・記事装飾3・記事一覧2）。既存のブロック（標準ブロックと WP-NECO の投稿カード）とテーマのトークン・ブロックスタイルだけを使う。パターンは `tools/patterns-def.mjs` にブロックの木として書き、`tools/gen-patterns.mjs` がエディターと同じ書き出し処理（`@wordpress/block-library`、開発用）で `theme/patterns/*.php` を作る。生成後に読み直して、エディターが「壊れたブロック」と判定するものがないことを確かめる | `tools/patterns-def.mjs`、`tools/gen-patterns.mjs`、`theme/patterns/`、`theme/assets/images/placeholder.svg` |
| プリセット | 編集画面のプリセットを 60 → 80 種（レイアウト+4・見た目+8・動き+8）。既存の効果・トークンだけを使う | `tools/gen-presets.py` → `plugin/data/presets/*.json` |
| 配色パターン | テーマのスタイルの見本（配色）に6種を追加（フォレスト・オーシャン・さくら・シトラス・ミッドナイト・ラベンダー）。文字・補助の文字・アクセント1・アクセント2が背景に対して 4.5:1 以上になるようにした | `theme/styles/*.json` |
| ページトランジション | 4種 → 12種（横に流れる・押し出す・下から重なる・奥へ遠ざかる・ぼかし・ワイプ・円が広がる・くるっと回る・カーテンを追加）。ブラウザーのページ間 View Transitions で、ページの写しを動かすだけなのでページの作りには触れない。動きを減らす設定の閲覧者には使わない | `Motion/SiteMotion::TRANSITIONS / transition_css()` |

## テスト

| テスト | 内容 |
| --- | --- |
| `tests/php-standalone/header-studio.php` | 形のマスク（14種、透明度、反転、上下逆さ、データ URI に区切り文字が入らない、未知の形）、アクセントの層と CSS |
| `tests/php-standalone/site-extras.php` | ページトランジション12種の CSS、AI 連携の手順（状態・7つの手順・リンク・定数名）、パターンの PHP 構文、新しい配色のコントラスト |
| `tests/js/shapes.test.mjs` | SVG から取り込んだ形の部品数・透明度、編集画面とサーバーのマスクが同じ、ブロックの形（上端・反転・伸縮）、パターン定義 |
| `tests/editor-harness/specs/patterns.mjs` | テーマのパターン全部を標準ブロック込みで読み込み、壊れたブロックがないこと、カテゴリー・スラッグ |
| `tests/editor-harness/specs/header-studio-front.mjs` | マスクされた面、足跡の形、アクセントの帯、フッターの上下逆さのパズル（ページの縞模様が透けて見えることを画面写真でも確認） |
| `tests/editor-harness/specs/header-studio-ui.mjs` | 形を絵で選ぶ欄（15個）、アクセントカラーと太さ |

## ライセンス

今回は外部の Skills やコードは使っていない。形5種はサイトのオーナーが描いて提供したもの。`@wordpress/block-library`（GPL-2.0-or-later）はパターンを書き出すための開発用で、配布物には含めない。
