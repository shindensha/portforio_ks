# 設定の場所の整理と横に流れるカード（2026-11-16）

## 設定の場所の整理

| 困っていたこと | 直したこと | ファイル |
| --- | --- | --- |
| ヘッダーバーの色の設定が2か所（「ヘッダーバー」と「スクロールしたとき」）にあり、プレビューがどちらの状態か分からない | 「スクロールした後の背景色・不透明度・文字色・影」を「ヘッダーバー」の欄の小見出しの下に移した。これらとスクロール時の設定を触るとプレビューがスクロールした後の見た目になり、「スクロールした後のヘッダーバーを表示中」と表示する（「ページの一番上の見た目に戻す」で戻る）。ほかのヘッダーの設定を触ると一番上の見た目に戻る。プレビューはスクロールせずに見た目だけを切り替える（`data-neco-hs-state`） | `packages/header-studio/src/schema.ts`・`index.tsx`・`preview.ts`・`runtime.ts` |
| 「枠線」のボタンの文字色が、ヘッダーの文字色を変えても白のまま | 「枠線」「文字だけ」のボタンは、ボタンの色・文字色が空のときヘッダーの文字色（スクロール後はその文字色）に合わせる。「塗り」は文字が白。ひな形「ダーク・ガラス風」「夕焼けグラデーション」のボタンは色を空にした | `HeaderStudioRender::css()`、`data/header-studio-presets.json` |
| サイトのフォントを変えるのに、フォント画面のほかにデザインスタジオやサイトエディター（有効化）を見る必要がある | 「WP-NECO → フォント」に「サイトのフォント」（本文・見出し）を追加。フォントライブラリでインストールしただけの書体も選べ、選ぶと有効化してから設定する（ユーザーのグローバルスタイルの `settings.typography.fontFamilies.custom` と `styles.typography.fontFamily`／`styles.elements.heading.typography.fontFamily`。デザインスタジオの「文字」と同じ値）。デザインスタジオの「文字」からはフォント画面へのリンク | `Fonts/SiteFonts.php`、`Fonts/FontsScreen.php`、`packages/design-studio/src/app.tsx` |
| デザインスタジオの「ヘッダーとフッター」の「ヘッダーの高さ」が、ヘッダー・フッタースタジオを使っていると効かない | スタジオのヘッダーを使っているときは、その欄を隠し、「ヘッダー・フッタースタジオで設定します」の案内とリンクを出す | `Studio/DesignStudio.php`（`elsewhere`）、`packages/design-studio/src/app.tsx` |
| デザインスタジオの「ページを移動するときの切り替え」が4種のまま（動きの設定は12種） | デザインスタジオの選択肢を動きの設定と同じ12種にした（同じ設定） | `data/registry/studio.json` |
| デザインスタジオを別の画面から特定のセクションで開けない | `&section=type` などで開く | `packages/design-studio/src/app.tsx` |

## スクロールで横に流れるカード

既存の動き「横スクロールセクション」（グループ・コンテナ・カラム・ギャラリー・セクションに付ける）を、カードの列に使いやすくした。

- 「カード1枚の幅（PC・px）」「カード1枚の幅（スマホ・画面の %）」を追加。中のブロックを同じ幅にそろえる（`--neco-hz-w`、`--neco-hz-w-sp`）。
- 最初のカードが本文の左端から始まるように、流れる列の左右に本文と同じ余白をとる。
- 元の並び方（グリッド・フレックス・カラム）に関係なく、流れる列は画面の幅いっぱいを使う（以前はグリッドのグループの中では1列分の幅に縮んでいた）。
- スマホ（スクロール連動を使わないとき）は、指で横にスワイプするカードの列（スクロールスナップ）にした。「スマホでもスクロールで横に流す」をオンにすると PC と同じ動き。
- パターン「スクロールで横に流れるカード」（見出し＋画像付きカード6枚）とプリセット「横に流れるカード（スクロール連動）」を追加。

ファイル：`Motion/Fx.php`、`Motion/Renderer.php`、`packages/motion-editor/src/fx.ts`・`sections/special.tsx`、`plugin/modules/motion/assets/special.css`、`tools/patterns-def.mjs`、`tools/gen-presets.py`。

## テスト

| テスト | 内容 |
| --- | --- |
| `tests/editor-harness/specs/horizontal-cards.mjs` | PC：カードが列に移る、幅 360px、最初のカードが本文の左端、スクロールで横に動く、最後に最後のカードが画面に入る。スマホ：スワイプの列・幅 80%、「スマホでも」で動きが付く |
| `tests/editor-harness/specs/header-studio-ui.mjs` | スクロールした後の色がヘッダーバーの欄にある、触るとプレビューがその状態になり表示が出る、戻すボタン |
| `tests/editor-harness/specs/header-studio-front.mjs` | スクロールせずにスクロールした後の見た目にできる・戻せる |
| `tests/php-standalone/header-studio.php` | 枠線のボタンが文字色に合わせる、塗りは白、ひな形 |
| `tests/php-standalone/site-extras.php` | サイトのフォント（書体名の読み取り、フォントライブラリの書体の有効化、本文・見出しの設定、テーマの標準に戻す、二重に有効化しない）、デザインスタジオと動きの設定の切り替えの一致 |
| `tests/editor-harness/specs/patterns.mjs` | 18種のパターン（横に流れるカードを含む）に壊れたブロックがない |
