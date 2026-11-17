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

## 追記：登場の動きのちらつき

登場の動きを付けたブロックが、ページを開いた直後にいったん表示され、そのあと隠れてから登場していた。動きのスクリプト（モジュール）は最初の描画のあとに動くため。

- `<head>` の先頭に小さなスタイルとスクリプトを出し（`Motion\Module::print_wait()`）、最初の描画から `.neco-rv`（登場の動きがあるブロック）を隠す（`html.neco-motion-wait`）。
- 動きのスクリプトはすべてのブロックの準備（開始の状態にする、または動かさないものはそのまま）を終えたところでこのクラスを外す（`runtime.ts` の `init()` の最後）。
- スクリプトが読み込めない・失敗したときは4秒後に外して表示する。JavaScript が無効なら何もしない（そのまま表示）。視差効果を減らす設定では隠さない。
- テスト：`tests/editor-harness/specs/reveal-wait.mjs`（スクリプトを遅れて読み込んでも最初から見えないこと、その後 0→1 に登場すること、動きのない段落はすぐ見えること、スクリプトなしで4秒後に表示、視差効果を減らす設定）。

## 追記：カードの画像の収め方とカードの幅

| 内容 | ファイル |
| --- | --- |
| カードに「画像の収め方」を追加。「画像全体を見せる（余白を入れる）」では、画像全体を縦横比の枠に収め（`object-fit: contain`）、足りないところを「余白の色」で埋める。「元の比率」のときは 4:3 の枠。縮小した画像でも枠の幅いっぱいに使う。新しい設定を使っていないカードの保存内容は変わらない | `packages/blocks/card/`（`mediaFit`・`mediaBg`） |
| コンテナ（グリッド）に「カードの幅で並べる」を追加。中の枠をすべて同じ幅にして、画面に入るだけ並べる（`repeat(auto-fill, minmax(min(100%, 幅), 1fr))`、幅を守るときは `repeat(auto-fit, min(100%, 幅))`＋左／中央）。オンの間は列の比率の欄とドラッグの境目を隠す。エディターでは「カードを追加」ボタンが列の外に出るので、公開ページと同じ並びで見える | `packages/blocks/container/`（`itemWidth`・`itemFit`） |
| コンテナに「枠の中の画像をそろえる」を追加（`boxMedia`・`boxMediaRatio`・`boxMediaFit`・`boxMediaBg`）。コンテナ・ベントの「カード」は WP-NECO カードではなくカード風のグループなので、カードの「画像の収め方」が出なかった。コンテナの設定として、中の枠それぞれの最初の画像（グループでもカードでも）を同じ枠にそろえる。中のカードに個別の設定があっても、コンテナの設定を優先する | `packages/blocks/container/` |
| 標準の「グループ」系（グリッド・横並び・縦積み）と「カラム」にも「枠の中の画像をそろえる」を追加（属性 `necoBoxMedia` = `{on, ratio, fit, bg}`）。保存HTMLは変えず、表示時に `has-box-media` クラスと変数を付ける（`Blocks\Module::render_box_media`、CSS は機能 `blocks:box-media`）。エディターではキャンバスに同じクラスを付けてその場で見せる | `packages/blocks-editor/src/box-media.tsx`・`plugin/src/Modules/Blocks/Module.php`・`plugin/modules/blocks/assets/box-media.css` |
| テスト：`tests/editor-harness/specs/card-media.mjs`（全体を見せる枠、元の比率で 4:3、まとめて設定で枠の高さと見出しの位置がそろう、幅 300px で並ぶ・中央、保存内容と読み直し、古いカードの保存内容が変わらない） | |
| 修正：「枠の中の画像をそろえる」が公開ページで効かない画像があった。画像ブロックで大きさを変えた画像や、画像ブロック自体の縦横比を指定した画像は、公開ページで img に `width`・`height`・`aspect-ratio`・`object-fit` がインラインで付き、枠の指定より優先されていた（高さが画像ごとに違い、収め方も切り取りのまま）。枠の指定を `!important` にし、エディターのリサイズ枠も枠に合わせる。カードの「画像全体を見せる」も同じ | `plugin/modules/blocks/assets/box-media.css`・`packages/blocks/container/style.css`・`packages/blocks/card/style.css` |
| 修正：デュアルプレビュー「PC＋スマホ」で、長いページが途中までしか出なかった。標準のブロックプレビューは高さ 2000px で打ち切り、残りを隠す。スマホ側ではこの上限を外し、ページ全体をスクロールして見られるようにした | `packages/studio-editor/src/editor.css` |
| 修正：横スクロールセクションで、画面の高さに入らないカード（大きな画像・低い画面・固定ヘッダー）の上下が切れていた。留まる領域をヘッダーの下の高さにし、カードの列が入らないときは列を縮小して収める（最小 50%、最初のカードの左端は本文の左端のまま、縮小後の長さで横の移動量を計算、画像の読み込みで高さが変わったら測り直す） | `packages/motion/src/special.ts`・`plugin/modules/motion/assets/special.css` |
| テスト：`box-media-core.mjs`（公開ページの HTML と WordPress の CSS で、大きさを変えた画像・縦横比を指定した画像も同じ 4:3 枠に収まる）、`dual-preview.mjs`（2000px を超えるページが最後まで表示され、スクロールできる）、`horizontal-cards.mjs`（高さ 500px の画面で背の高いカードが切れない・最初と最後のカードの位置） | |
| 修正：翻訳で「Failed to fetch dynamically imported module …/wllama.mjs」になり進めなかった。`.mjs` を JavaScript として返さない（または止める）サーバーがあり、ブラウザーがモジュールとして読み込めない。同梱の翻訳エンジンを `wllama.js` に改名（内容は同じ）し、それでも読み込めないときはファイルの中身を取得してメモリから読み込む。取得自体が止められているとき（403 など）は、HTTP の状態と確認すべき点（WAF・アップロード漏れ・CSP）を表示する | `packages/translate/src/engine.ts`（`loadWllama`）・`plugin/modules/translate/vendor/wllama/wllama.js`・`plugin/src/Modules/Translate/Module.php` |
| テスト：`wllama-load.mjs`（JavaScript として返すと読み込める、`application/octet-stream` で返すと報告どおりのエラーになることを確認したうえで読み込める、403 のときに状態つきの案内） | |
| 修正：一括翻訳で「この項目の受付期限が切れました」になり保存できなかった。各項目は5分の受付期限で取得するが、ブラウザーでの翻訳は長い記事だと5分を超え、期限切れとして保存を断っていた。翻訳中は1分ごとに受付期限を延長する（`POST /neco/v1/translate/items/{id}/renew`）。また、期限を過ぎても他の画面が引き継いでいなければ（受付の合言葉が変わっていなければ）保存を受け付ける。引き継がれた画面は延長も保存もできない。翻訳中は「（済んだ数 / 全体）」の進み具合を表示する | `plugin/src/Modules/Translate/Jobs.php`（`renew`・`leased`）・`RestController.php`・`packages/translate/src/bulk.tsx` |
| テスト：`tests/php-standalone/translate-lease.php`（期限後でも引き継がれていなければ延長・報告できる、延長は約5分、引き継がれた画面は延長・報告できない、空の合言葉・完了済みの項目は延長できない）。WordPress 上の `tests/php/m2.php` も新しい扱いに合わせて更新（この環境では WordPress を動かせないため未実行） | |
| 修正：一括翻訳で「この項目はほかの画面が引き継ぎました」になり保存できなかった。原因の候補：(1) 更新前の画面が別のタブで動き続け、同じ項目を取り合った、(2) 同じ画面で実行が二重に始まった、(3) 保存の要求が途中の中継で再送され、2回目が断られた。対策：ブラウザー内で一括翻訳を実行できるタブを1つに限る（Web Locks。ほかのタブでは「別のタブで一括翻訳を実行中です」）、同じ画面での二重実行を防ぐ、停止後は保存しない、保存済みの項目に同じ合言葉で保存が届いたら保存済みの下書きを返す（合言葉を完了後も保持）。エラーには項目の状態（引き継ぎ・何回目の受付／取り消し（失敗・待機中）／翻訳済み）と、翻訳中か保存時かを表示する | `packages/translate/src/bulk.tsx`（`holdTab`）・`plugin/src/Modules/Translate/Jobs.php`（`lease_error`・`complete_item`） |
| テスト：`translate-lease.php` に状態ごとのメッセージと再送された保存を追加、`wllama-load.mjs` に「2つ目のタブは実行できない・1つ目が終われば実行できる」を追加。`tests/php/m2.php` の「完了済みの項目は二度保存できない」を「同じ合言葉なら保存済みの下書きを返し、別の合言葉は断る」に変更（WordPress 上のテストは未実行） | |
| 修正：1回目の受付なのに「ほかの画面が引き継ぎました」になった（タブを1つにしても再発）。受付の合言葉はサーバーが作って応答で返していたため、応答が途中（キャッシュ・中継・セキュリティ機能など）で別のものに置き換わると、画面の合言葉と記録が食い違う。合言葉を画面側で作って受付の要求に添え（`POST …/jobs/{id}/lease` の `key`）、サーバーはそれをそのまま記録する。応答に自分の合言葉が返らなければ、キャッシュ等で応答が置き換わっていると判断して、/wp-json/ をキャッシュから外すよう案内する。受付の書き込みは「空いている項目だけ」を条件にした更新にし、ロックに関係なく二重に受け付けない。食い違いのメッセージには双方の合言葉の先頭6文字を出す | `packages/translate/src/bulk.tsx`・`plugin/src/Modules/Translate/Jobs.php`・`RestController.php` |
| テスト：`translate-lease.php` に、画面の合言葉がそのまま記録・返却される、古い読み取りでも取り直せない（合言葉・回数が変わらない）、食い違いの表示、不正な合言葉はサーバーで作り直す、を追加 | |
| 対策：受付の応答がキャッシュで置き換わっていることを確認（「サーバーの応答が、この画面の送った内容と食い違っています」が表示された）。WP-NECO の REST の応答（neco/v1）に、キャッシュさせないヘッダー（`Cache-Control: no-store, …, private`・`Pragma`・`Expires`・nginx の逆プロキシ用 `X-Accel-Expires: 0`）を付ける。一括翻訳の受付・延長・保存・失敗の要求は毎回違う URL（`_neco=` の一時的な値）にして、URL 単位のキャッシュからも答えられないようにする | `plugin/src/Core/Rest/NoCache.php`・`plugin/src/Plugin.php`・`packages/translate/src/bulk.tsx`（`fresh`） |
| 修正：横に流れるカードの不具合3点。(1) 低い画面で上端が切れる：ヘッダー・フッタースタジオの固定バーが自分の高さ（`--neco-header-offset`）を知らせておらず、留まる領域が画面の最上部（バーの下）に入っていた。固定バーの静止時の高さ＋管理バーを `<html>` に設定する（縮む・隠れる間も変えない）。ヘッダーが知らせないときは管理バーの高さ（`--wp-admin--admin-bar--height`）の下に留める。(2) 画像の縦横比がそろわない：動きの準備でカードを動く列（`.neco-hz__sticky > .neco-hz__track`）へ移すため、「枠の中の画像をそろえる」のセレクターが外れていた。動く列の中のカードにも同じ枠を当てる。パターン「スクロールで横に流れるカード」は最初から「枠の中の画像をそろえる」（4:3・全体を見せる）をオンにする。(3) 途中で次へ進む：横の移動量の進み具合を、画面の最上部ではなく留まる位置（ヘッダーの下）からの長さで計算する。留まる領域の大きさが変わったら（窓・ヘッダー）測り直す | `packages/header-studio/src/runtime.ts`・`plugin/modules/motion/assets/special.css`・`packages/motion/src/special.ts`・`plugin/modules/blocks/assets/box-media.css`・`packages/blocks/container/style.css`・`tools/patterns-def.mjs` |
| テスト：`horizontal-cards.mjs` に、公開ページと同じ条件（固定ヘッダー 72px、大きさの違う画像6枚、枠そろえオン、高さ 520px の窓）で、始め・途中・終わりのどこでもカードがヘッダーの下で画面内に収まる、動く列の中でも 4:3 の枠、6枚目が画面に入ってから次へ進む、を追加 | |
| 修正：更新しても直らない（前の版のファイルが使われ続ける）。プラグインの `modules/*/assets/` の CSS とヘッダーの動き（`build/header-studio-runtime.js`）などは、版を常にプラグインの版（`?ver=0.1.0`）で読み込んでいたため、更新後もブラウザーやサーバーのキャッシュが古いファイルを返していた。WP-NECO のファイルの版を「プラグインの版-ファイルの印（更新時刻と大きさ）」にする（`style_loader_src`・`script_loader_src`・`script_module_loader_src`）。ビルドの内容ハッシュが付いたファイルはそのまま。テーマの CSS も同じ方式にする | `plugin/src/Core/Assets/AssetVersion.php`・`plugin/src/Plugin.php`・`theme/inc/assets.php` |
| テスト：`tests/php-standalone/asset-version.php`（版に印が付く、ファイルが変わると版が変わる、http/https、ビルドのハッシュ・ほかのプラグイン・無いファイル・プラグイン外のパスはそのまま、ほかのクエリは残す） | |
| 追加：「横並び」「グリッド」（core/group の flex 横向き・grid）に「スマホでは縦に並べる」（属性 `necoStackMobile`）。保存HTMLは変えず、表示時に `neco-stack-sp` を付け、781px 以下で1列にする（機能 `blocks:stack-mobile`）。エディターのキャンバスにも同じクラスを付けるので、プレビュー「モバイル」で確かめられる。縦積みには出さない | `packages/blocks-editor/src/stack-mobile.tsx`・`plugin/modules/blocks/assets/stack-mobile.css`・`plugin/src/Modules/Blocks/Module.php` |
| 修正：模様のある形（流れ星・ねこの足跡・ジグソーパズル・ギザギザ）がスマホで横につぶれる。形は 1440×100 の絵を幅いっぱいに伸ばしていたため、幅の狭い画面では横に圧縮されていた。模様の形はデータに `keep`（縦横比を保つ）と `focus`（見せる位置、0 左〜1 右）を持たせ、幅が絵より狭いところでは高さに合わせた大きさ（`max(100%, 高さ×14.4)`）で、`focus` のあたりを切り出して見せる。ヘッダー・フッター（`--hs-shape-w`/`-x`、`--hf-shape-w`/`-x`、左右反転で `focus` も反転）とカバー系ブロック（`shape-keep.css`、保存済みのクラス `is-top-<形>`/`is-bottom-<形>` に当てる CSS のみで、保存内容は変えない）。波・カーブ・スウッシュなど模様のない形は今まで通り幅に合わせる | `design/shapes/shapes.json`・`tools/gen-shapes.mjs`・`plugin/src/Modules/Layout/HeaderStudioRender.php`・`plugin/modules/layout/assets/header-studio.css`・`packages/blocks/shared/shape.css`・`shape-keep.css` |
| テスト：`stack-mobile.mjs`（横並び・グリッドに設定が出て縦積みには出ない、属性、PC は横並びのまま・スマホ幅で1列、オフで属性が消える）、`header-studio.php`（模様の形は縦横比を保つ・反転で位置も反転・模様のない形は伸ばす）、`site-extras.php`（表示時のクラス・縦積みや設定なしはそのまま）、`shapes.test.mjs`（模様の形の一覧と focus、ブロック用 CSS） | |
| 修正：サーバーのキャッシュを止めても「サーバーの応答が、この画面の送った内容と食い違っています」が出た。これまでの症状（記録と応答の合言葉の食い違い、送った合言葉と応答の食い違い）は、応答の中の `token` という名前の値だけが途中で書き換えられていると考えると説明がつく（`token` を秘密の値として扱うセキュリティ機能など）。受付の応答には合言葉を入れず、画面の合言葉がそのまま記録されたかだけを返す（`keyAccepted`・`keyReceived`）。合言葉は `lease` という名前で送る（`token`・`key` も受け付ける）。受け取れていない場合と、記録できない（サーバー側が古い版）場合で、別のメッセージを出す | `plugin/src/Modules/Translate/RestController.php`・`packages/translate/src/bulk.tsx` |
| テスト：`translate-lease.php` に REST の受付（合言葉が記録され受け入れの報告がある、応答に合言葉が含まれない、`lease`／`token` での延長、合言葉なしは「受け取れていない」）を追加 | |
| 修正：メガメニューが開いたまま閉じない。JavaScript が動かないときの予備（マウスが乗っている／フォーカスがある間は開く）を、ブロックに付けた `is-neco-ready` で切っていたが、このクラスは Interactivity API が開閉のたびに書き直す class から消えてしまい、ボタンを押した後（フォーカスがボタンにある間）は予備の表示が常に効いていた。「動いている」印を `<html>` の `neco-mega-js` に移す。マウスを重ねて開くメニューでは、開いた直後（0.35 秒以内）のクリックで閉じないようにする | `packages/blocks/mega-menu/view.ts`・`style.css` |
| 追加：メガメニューの開閉ボタンの見た目（`buttonStyle`：文字だけ・下線・枠線・塗り（角丸）・塗り（丸いボタン）、`buttonIcon`：▼・∨・＋・≡・なし、`buttonSize`：小・中・大）。初期値ではクラスを足さないので、これまでに保存したブロックの内容は変わらない（ブロックの検証も通る）。印は CSS で描き、保存済みの「▾」はそのまま | `packages/blocks/mega-menu/` |
| テスト：`mega-menu.mjs`（公開ページの Interactivity API で、最初は閉じている、クリックで開いて同じボタンで閉じる、Esc・外側のクリックで閉じる、マウスを重ねると開き離れると閉じる、開いている間のクリックで閉じ再度開く、初期値の保存内容は以前と同じ、見た目の設定が保存され有効なブロックとして読み直せる、丸い塗り・大・＋が開いて×になる） | |
| 作り直し：ギャラリー。以前は (1) 画像を常に枠いっぱいに切り抜き（object-fit: cover）、(2) 横スライドの高さを決める手段がなく、列で最も縦長の画像に引っ張られ、(3) 横スライドの幅を「枚数＋0.35」で割っていたため1枚でも約1.35枚見えていた。新しい作り：最初は切り抜かずに全体を見せる。並べ方に「行そろえ」（各画像を幅÷高さの比で伸ばし、1行の高さをそろえる。`--neco-r` を各項目に保存）。横スライドは「一度に見せる枚数」ちょうど（`has-peek` で次の画像を少し見せるのは選択）、高さ（`height`・`heightMobile`、0 は画像に合わせて画面の高さの 75% まで）、前後ボタンは1画面分ずつ送る。枠（グリッド・横スライドの縦横比、横スライドの高さ）では「画像全体を見せる（余白の色 `frameBg`）」「枠いっぱい（切り取る）」を選ぶ（`fit`）。縦長の縦横比 3:4・2:3 を追加。以前に保存したギャラリーは `deprecated` で読み込み、縦横比を選んでいたものは切り抜き（`fit: cover`）を引き継ぐ。編集画面で保存し直すまでの公開ページでも、縦横比を選んでいたものは以前と同じ枠で表示する | `packages/blocks/gallery/`（`index.tsx`・`deprecated.tsx`・`style.css`・`view.ts`・`block.json`） |
| 修正：「スクロールで拡大（ズーム）」で、全幅のブロックが画面の右へはみ出してページが横に広がる。拡大を使うページでは、横方向のはみ出しを切る（`html:has(.neco-px-zoom)` に `overflow-x: clip`。sticky は壊れない）。画像・カバー・メディアとテキストは、ブロックの枠を保ち中の画像だけを拡大する（ホバーで拡大と同じ見せ方。`--neco-zoom-s`） | `plugin/src/Modules/Motion/Renderer.php`・`packages/motion/src/runtime.ts`・`plugin/modules/motion/assets/core.css` |
| テスト：`gallery.mjs`（初期は切り抜かない、グリッドの列と行、1:1 の枠いっぱい／全体を見せる＋余白の色、横スライド1枚はちょうど1枚、高さ 360px で2枚・全体を見せる、スマホでは画面の幅の 75% まで、次の画像を少し見せる、行そろえの縦横比・1行の高さ・幅いっぱい、以前のギャラリーが有効なブロックとして開き縦横比を引き継ぐ、保存し直す前の公開ページでも以前の枠）、`gallery-motion.mjs` の横スライドを「3枚ちょうど」に変更、`scroll-zoom.mjs`（拡大中もページが画面より広がらない・横にスクロールできない、画像ブロックは枠を保って中の画像が拡大） | |
| 追加：ページトップボタンの種類。形（`footer.backToTop.style`：丸・四角・角丸・文字付き・枠線の丸・枠線の四角・印だけ・縦書きの文字・読み進めた量の輪）、印（`icon`：∧・↑・︽・▲）、大きさ（`size`）、位置（`position`：右下・中央下・左下）、ボタンの文字（`label`）。読み進めた量の輪は、スクロールに合わせて `--hf-read` を更新する | `HeaderStudioSettings.php`・`HeaderStudioRender.php`（`back_to_top`）・`header-studio.css`・`packages/header-studio/src/runtime.ts`・`schema.ts` |
| 追加：スマホのメニュー。メニュー項目ごとに表示する画面（`show`：all・pc・sp。サブ項目も同じ）、サイト内検索（`header.mobile.showSearch`、メニューのいちばん上）、項目の上下の間隔（`itemGap`、px）、開いたときに覆う範囲（`cover`：メニューの部分だけ・外側を暗くする・画面全体） | 同上・`fields.tsx`（項目の「表示する画面」）・`model.ts` |
| テスト：`header-studio.php`（項目の表示先の保存と不正値、PC とスマホのメニューの出し分け、スマホの検索、覆う範囲と間隔、ページトップの形・印・大きさ・位置・文字、不正値の扱い）、`header-studio-front.mjs`（PC のメニューに PC だけの項目、左下・大・読み進めた量の輪、スマホのメニューにスマホだけの項目・検索・間隔 24px・画面全体を覆う、検索の送り先） | |
| 追加：ページの切り替えの速さ（`transitionSpeed`：速い 0.75倍・標準・ゆっくり 1.5倍・もっとゆっくり 2倍・とてもゆっくり 2.75倍。切り替えの時間すべてに掛ける） | `SiteMotion.php`（`SPEEDS`・`transition_css`）・`registry/studio.json` |
| 修正：カスタムカーソルがリンクや画像の上で別の場所へ飛び、大きくなる。位置を `transform: translate()` で、リンクの上の拡大を `scale` で付けていたため、拡大が位置にも掛かり（位置 × 1.6）飛んでいた。位置は `translate` プロパティにし、拡大と独立させる。リンクの上の変化は「変えない（標準）・少し大きく・中を塗る」から選ぶ（`cursorHover`）。「通常のカーソルを隠して置き換える」（`hideSystem`）はリンク・ボタンの上でも通常のカーソルを出さず、文字の入力欄だけ通常のカーソルに戻す | `plugin/modules/motion/assets/cursor.js`・`SiteMotion.php` |
| 追加：MIT の Skills から翻案した、ページの切り替え（「戻る」で逆向き、ヘッダーを動かさない）とローディング5種（跳ねる3つの点・円を回る光る点・伸び縮みする線の輪・バネのように回る・下書き表示）。出所とライセンスは `docs/provenance.md`・`plugin/CREDITS.md`・`plugin/licenses/` | `SiteMotion.php` |
| テスト：`site-extras.php`（速さで時間が変わる、くるっと回るの遅れも合わせる、戻るときの逆向き、ワイプ等は逆にしない、戻る判定のスクリプト、ヘッダーの名前、ローディング5種、ライセンス表示、デザインスタジオの項目）、`site-motion.mjs`（公開ページで、リンク・画像・ボタンの上でもカーソルがポインターから離れない〈修正前は約180px 離れた〉、「少し大きく」、通常のカーソルの置き換えと入力欄、標準では大きさも位置も変わらない、ローディング5種が表示され動く） | |
| 追加：カーソルの形「桜の花」「桜の花びら」。WP-NECO 用に描いた形（100×100、中心がポインターの位置）を CSS のマスクにして、カーソルの色で塗る。花びらは少し揺れる（動きを減らす設定では揺れない）。リンクの上は「少し大きく」で拡大、「中を塗る」では花が5分の1回転する | `SiteMotion.php`（`CURSOR_SHAPES`・`cursor_shape_css`）・`cursor.js`・`registry/studio.json` |
| 追加：ヘッダー・フッターの形の高さを広い画面に合わせる（`header.hero.shapeScale`・`footer.shapeScale`、既定オン。上限 `shapeScaleMax` は設定した高さの 100〜300%、既定 200%）。設定した高さを幅 1440px の画面での高さとし、それより広い画面では幅に比例して高くする（`clamp(高さ, 100vw × 高さ ÷ 1440, 上限)`、カバー系ブロックと同じ基準）。1920px のモニターでも形が横に引き伸ばされない。1440px 以下は設定した高さのまま | `HeaderStudioRender.php`（`shape_height`）・`HeaderStudioSettings.php`・`schema.ts` |
| テスト：`site-motion.mjs`（桜の花・花びらがポインターの位置に描かれ、リンクの上で回る）、`header-studio.php`（高さの式・固定にもできる・既定で合わせる）、`header-studio-front.mjs`（1920px でヘッダー 110px→約147px・フッター 90px→120px、1280px では 110px のまま） | |
