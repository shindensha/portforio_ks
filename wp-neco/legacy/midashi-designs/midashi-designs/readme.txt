=== Midashi Designs ===
Contributors: midashi-designs
Tags: heading, block, gutenberg, design, japanese, animation
Requires at least: 6.2
Requires PHP: 7.4
Stable tag: 2.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

30種類のデザインから選べる、H2・H3・H4対応の見出しブロックです。キーカラー設定・自動連番・登場アニメーションに対応。

== Description ==

Midashi Designsは、ブロックエディターで使える見出し装飾プラグインです。

* 30種類の見出しデザイン（〇△□◇⬡などの図形、ナンバー入り、ライン、ボックス）
* デザイン選択はカテゴリ別タブ＋実物プレビュー
* キーカラー／サブカラーの2色構成。サイト全体の初期値は「設定 > 見出しデザイン」で変更
* 8種類のカラーテーマをワンクリック適用（ブロック単位でも上書き可）
* ナンバー系デザインは自動連番（H2ごと・H3ごとにリセット）。任意の番号やラベルも指定可
* 文字と装飾が別々に動く7種類の登場アニメーション（画面に入ったときに再生）
* prefers-reduced-motion（視差効果を減らす設定）ではアニメーションを無効化
* H2・H3・H4をワンクリックで切り替え／スマートフォン表示に対応
* アンカーと追加CSSクラス、ショートコードに対応

== Installation ==

1. WordPress管理画面の「プラグイン」→「新規プラグインを追加」→「プラグインのアップロード」を開きます。
2. midashi-designs.zipを選択してインストールします。
3. プラグインを有効化します。
4. 投稿・固定ページのブロック追加画面で「デザイン見出し」を検索します。
5. 「設定 > 見出しデザイン」でサイト全体のキーカラーとアニメーションの初期値を設定できます。

== Usage ==

右サイドバーの「見出し設定」でデザインを選び、「カラー」でテーマや色を、「登場アニメーション」で動きを選びます。ナンバー系デザインを選ぶと「ナンバー」パネルが表示されます。

ショートコード例:

[mjh_heading level="h2" design="ring-number" color="#2563eb" sub="#06b6d4" animation="draw"]見出しテキスト[/mjh_heading]

* color / sub … 省略するとサイトのキーカラー／サブカラー
* animation … none, fade, slide, draw, curtain, chars, zoom, pop（省略でサイト設定）
* number … 番号（省略で自動連番）
* label … ナンバーのラベル（step-label / tag-number / chapter）

designには次の値を指定できます:
left-line, underline, double-line, modern-frame, ribbon, brackets, dot-line, corner, center-line, level-label,
circle-accent, ring-number, triangle, diamond, square-stack, hexagon-number, big-number, step-label, shapes-trio, slash,
stripe-band, gradient-band, neo-brutal, glow-line, orbit, tag-number, frame-offset, chapter, bubble, marker

== Changelog ==

= 2.0.0 =
* 新デザイン20種類を追加（合計30種類）。
* キーカラー／サブカラーのサイト共通設定ページとカラーテーマを追加。
* 自動連番・任意番号・ラベルに対応。
* 文字と装飾が別々に動く登場アニメーションを7種類追加。
* デザインピッカーをカテゴリ別・実物プレビューに刷新。

= 1.0.0 =
* 初回リリース。
