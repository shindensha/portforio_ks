# コード出所監査の記録（設計書 §13.6）

目的は「第三者のコードや素材が、ライセンス表示なしで混じっていないか」の確認。`legacy/` の既存7点が対象。`theme/`・`plugin/`・`packages/` の新規コードは、設計書をもとに新しく書いたもので、`legacy/` からのコピーは行っていない。

## 第1回（2026年11月11日）— 機械的な走査

実施内容

1. ライセンス・著作権表記の検索（`copyright`、`license`、`@license`、`MIT`、`Apache`）
2. コード内の外部URLの抽出
3. 圧縮済み・同梱ライブラリの検出（1行が2,000文字を超えるファイル）
4. 出典を示す語の検索（`github.com`、`stackoverflow`、`codepen`、`adapted from`、`based on`、`ported from`、`animate.css`、`easings.net`）

### 結果

| 対象 | 第三者コード | 根拠・状況 | 対応 |
| --- | --- | --- | --- |
| suzaku-shaped-cover | 見つからず | 圧縮ファイルなし、出典を示す記述なし。形状は 1440×120 座標の直線・3次ベジェのパス（波・山・斜め）で、数値は単純。外部URLは SVG 名前空間と GPL のみ | 新ブロックでは形状を新しく定義する（M1）。README の「Shape Divider App の操作を参考」は操作感の参考であり、コード上の参照はない |
| tablexcel | 見つからず | 外部URLなし（GPL のみ）。CDN・API なし | 対応不要 |
| parallax-studio | **要確認 1件** | 外部URLは YouTube／Vimeo の埋め込みと Google Fonts。出典表記はない。ただし登場アニメーションの名前（`bounce-in`、`jack-in-the-box`、`roll-in`、`puff-in`、`tracking-out` など）が、公開されているアニメーション集（Animate.css＝MIT、Animista 等）の命名と似ている。キーフレームの中身が一致するかは未照合 | WP-NECO ではキーフレームを設計書の仕様から新しく書く（M1）。名前は効果の内容を表す一般的な語のため、辞書IDとしては継続使用。旧 `frontend.css` は製品に含めない |
| quick-inserter-3dan | 見つからず | 外部URLなし | 対応不要 |
| midashi-designs | 見つからず | 外部URLなし | 対応不要 |
| plamo3-drafts | **第三者コードあり（表示あり）** | `assets/wllama.mjs`（約329KB、圧縮済み）と `assets/wllama.wasm`（約9.2MB）。先頭コメントに「MIT-licensed wllama 3.12.0 library segment from the PLaMo 3 Translate WebGPU demo」とあり、`LICENSE-wllama.txt`（MIT、© 2024 Xuan Son NGUYEN）と `LICENSE-llama.cpp.txt` を同梱。モデルは Hugging Face の公式配布元の固定リビジョンを参照 | **M2 で公式リリース版に置き換える。** 現在のファイルは「公開デモから取り出した一部」で、公式リリースと同一かを確認できない。wllama の公式配布物（npm）から取得し、版・取得元・ハッシュをここに記録、ライセンス全文を `plugin/licenses/` に置く → **2026-11-12 対応済み**（下の「wllama の取得記録」） |
| plamo3-local-8b | モデルのライセンスのみ | `LICENSE-ja.txt`／`LICENSE-en.txt`（PLaMo Community License）、チャットテンプレート。実行ファイルとモデルは無い | 高品質モード（D-37）では llama.cpp 公式リリースの `llama-server` を利用者が取得する手順にする。チャットテンプレートはモデル配布物の一部のため、モデルと一緒に取得させる → **2026-11-12 導入ツールを作成**（`plugin/modules/translate/local-8b/`）。llama.cpp は GitHub の最新リリース、モデルは Hugging Face の公式配布元から利用者の PC が取得し、配布元が公表する SHA-256 と照合する。チャットテンプレートは配布元にあればそれを使い、なければ旧フォルダーの llama.cpp 用テンプレート（利用者作成）を予備として使う。製品にはモデル・実行ファイルを含めない |
| html-ne | 対象外（製品に含めない） | 同梱：Electron、Chromium、Monaco Editor、jQuery（各ライセンス文書あり）。元ソースなし | 仕様だけを参考にして WP 用に新規に書く（D-09）。`app.asar` 内の依存関係の確認は、機能を移植する M2 の前に行う |

### 判断が必要な点

- 現時点で、製品の出荷を止めるような問題は見つかっていない。
- Parallax Studio のキーフレームの照合は行わない方針を提案する。理由：WP-NECO では全エフェクトのCSSを新しく書くため、旧キーフレームは製品に入らない。

## 今後の記録欄

| 日付 | 対象 | 内容 |
| --- | --- | --- |
| （M1） | Motion のキーフレーム | 新規に作成したことの記録 |
| 2026-11-12 | wllama | 公式 npm リリースに置き換え済み（下の「wllama の取得記録」） |
| （M2） | HTML-NE の `app.asar` | 依存関係の一覧 |
| 2026-11-12 | 効果・アニメーションの追加（MIT の Skills から翻案） | 下の「Skills から翻案した効果（2026-11-12）」 |
| 2026-11-17 | ページの切り替え・ローディングの追加（MIT の Skills から翻案） | 下の「Skills から翻案した効果：ページの切り替え・ローディング（2026-11-17）」 |
| （RC） | 配布ZIP | 同梱物とライセンスの最終確認 |

## 第三者ライブラリ（M2 で追加）

| ライブラリ | 場所 | ライセンス | 用途・扱い |
| --- | --- | --- | --- |
| wllama 3.13.0（公式 npm リリース）＋ llama.cpp b12211-7d7f028（WebAssembly、wllama に内蔵） | `plugin/modules/translate/vendor/wllama/` | MIT（`LICENSE-wllama.txt`、`LICENSE-llama.cpp.txt`。同じ文書を `plugin/licenses/` にも置く） | ブラウザー内での翻訳推論（設計書 §7.5.1、D-11）。公式配布物を改変せずに同梱し、WP-NECO 側のコードは新規に書いた（旧「PLaMo 3 Translation Drafts」のプラグインコードは流用していない）。 |
| PLaMo 3 Translate（0.8B / 8B） | 同梱しない | PLaMo Community License | モデルは利用者のブラウザー（0.8B）または PC（8B）が公式の配布元から取得する。初回に利用条件の確認画面を表示する。 |

## wllama の取得記録（2026-11-12）

M1 時点の「PLaMo 3 Translate WebGPU デモから取り出した 3.12.0 開発ビルド」を、公式 npm リリースに置き換えた。

| 項目 | 内容 |
| --- | --- |
| パッケージ | `@wllama/wllama` 3.13.0（npm、2026-11-08 公開、license: MIT） |
| 取得元 | `https://registry.npmjs.org/@wllama/wllama/-/wllama-3.13.0.tgz` |
| tarball の integrity（npm 公表値） | `sha512-ZvoRdQAn+E+18EvQ9qS036gudiI9rbZRBJgG/qNICPPwrA0Y6SMMdbziz/j7K/0WxcbJlhaRraVIYsnEy732NA==` |
| tarball の SHA-256 | `a9eaac205ff9a1d6fdbea395a48652bd5febc56511a7b66b736d862bf726d2d5` |
| `wllama.js` | tarball の `package/esm/index.js`（内容は変更なし。以前は `wllama.mjs` に改名していたが、`.mjs` を JavaScript として返さないサーバーで読み込めないため、2026-11-16 に拡張子を `.js` に戻した）。SHA-256 `fffd95c16ca191f31f4303664a05189c43d0cb20c52b67276c04e8857b138b64`。Worker のコードは内蔵（別ファイル不要） |
| `wllama.wasm` | tarball の `package/esm/wasm/wllama.wasm`。SHA-256 `79ac5be917b71d50571a4f584436a9f6baf6b6e57719d094ed8bd950e9a65780` |
| 内蔵の llama.cpp | `LIBLLAMA_VERSION = "b12211-7d7f028"`。WASM に `plamo3` のモデル定義が含まれることを確認 |
| ライセンス | `LICENSE-wllama.txt` は tarball の `package/LICENCE`（MIT、© 2024 Xuan Son NGUYEN）。llama.cpp は npm パッケージにライセンス文書が含まれないため、llama.cpp 公式リポジトリの MIT ライセンス（© 2023-2026 The ggml authors）を `LICENSE-llama.cpp.txt` として置く |
| API の照合 | WP-NECO が使う `new Wllama({ default: wasmUrl }, { allowOffline, logger })`、`LoggerWithoutDebug`、`setCompat`、`loadModelFromUrl`（`n_ctx`・`n_parallel`・`ctx_shift`・`signal`・`progressCallback`）、`createCompletion`（`abortSignal`）、`exit` が 3.13.0 の型定義にあることを確認 |

`vendor/` は `.gitignore` の対象だが、`plugin/modules/translate/vendor/` だけを例外にして Git に含める。更新するときは同じ手順で取得し、この表を書き換える。

## Skills から翻案した効果（2026-11-12）

Web 上で公開されている Claude 向け Skills のうち、効果・アニメーションを扱い、商用利用と再配布を認める MIT ライセンスのものを2件取得し、その技法を WP-NECO の効果として書き直した。Skill の文書やコードをそのまま同梱してはいない（値・セレクター・変数名は WP-NECO の効果エンジン〈`--neco-*` 変数、`tools/gen-motion-css.js`〉に合わせて新たに書いた）。MIT の条件に従い、著作権表示と許諾表示を `plugin/licenses/` に置き、該当する CSS の先頭にも出所を書いた。辞書（`plugin/data/effects/*.json`）の `source` 欄にも出所を記録した。

| 取得元 | ライセンス | 取得した版 | 使った Skill | 許諾表示 |
| --- | --- | --- | --- | --- |
| [iart-ai/web-animation-skills](https://github.com/iart-ai/web-animation-skills) | MIT（© 2026 iart.ai） | commit `ed3a045192679b24d32090ee7a983871311ababd`（2026-11-11） | `micro-interaction`（押し込みのスプリング曲線、`@property` で角度を登録した回転グラデーション枠）、`glassmorphism`（縁の反射、ホバーで濃くなるガラス、光の走査、透明度を減らす設定への対応） | `plugin/licenses/iart-web-animation-skills.txt` |
| [onewave-ai/claude-skills](https://github.com/onewave-ai/claude-skills) | MIT（© 2025 OneWave AI） | commit `b2267d9171af4f56848d82992381b20b89b44056`（2026-10-19） | `css-animation-creator`（keyframe-library・micro-interactions・loading-animations の各参考資料） | `plugin/licenses/onewave-claude-skills.txt` |

ライセンスは各リポジトリの `LICENSE`（raw.githubusercontent.com から取得）で確認した。同じ検索で見つかった `greensock/gsap-skills` は GSAP 本体に依存するため使わなかった。

### 追加した効果（26件＋ローディング3種）

| 効果 ID | 種類 | 出所 | 実装場所 |
| --- | --- | --- | --- |
| `reveal.slide-up` / `slide-down` / `slide-left` / `slide-right` | 入場 | onewave-ai `css-animation-creator`（slideIn*） | `tools/gen-motion-css.js` → `reveal.css` |
| `reveal.glass-in` | 入場 | iart-ai `glassmorphism` | 同上 |
| `reveal.spring-in` | 入場 | iart-ai `micro-interaction`（press の曲線） | 同上 |
| `reveal.rubber-in` / `reveal.drop-in` | 入場 | onewave-ai `css-animation-creator`（rubberBand / bounce） | 同上 |
| `loop.ping` / `scale-dot` / `shimmer` / `stripes` | ループ | onewave-ai `css-animation-creator`（loading-animations） | `tools/gen-motion-css.js` → `loop.css` |
| `loop.rubber-band` / `flash` / `flip-x-loop` | ループ | onewave-ai `css-animation-creator`（keyframe-library） | 同上 |
| `loop.nudge` / `loop.gradient-spin` | ループ | iart-ai `micro-interaction` | 同上 |
| `hover.glow` / `gradient-border` / `underline` / `fill` / `icon-spin` | ホバー | onewave-ai `css-animation-creator`（micro-interactions） | `interact.css`、`Fx::CSS_HOVERS`、`Renderer`、エディターの `fx.ts`・`panel.tsx` |
| `hover.press` | ホバー・押下 | iart-ai `micro-interaction` | 同上 |
| `hover.glass-frost` / `hover.shine-sweep` | ホバー | iart-ai `glassmorphism` | 同上 |
| すりガラスの「縁の光」（`static.glass` の追加設定） | 見た目 | iart-ai `glassmorphism` | `static.css`、`Fx::static_looks`、`Renderer` |
| ローディング（F04）の「3つの点」「二重リング」「グラデーションの輪」 | サイト設定 | onewave-ai `css-animation-creator`（loading-animations） | `SiteMotion.php` |

どの効果も、視差効果を減らす設定（`prefers-reduced-motion`）では動きを止め、ホバーの見た目はキーボードのフォーカスでも同じように出る。ガラス系は `prefers-reduced-transparency` で不透明な背景に切り替える。

`css-animation-creator` のキーフレーム名（rubberBand、flash、slideInUp など）は Animate.css（MIT、© Daniel Eden）で広く使われている名前と同じだが、WP-NECO の実装は名前と動きの考え方を参考にしただけで、Animate.css のコードは使っていない（キーフレームの値は WP-NECO のループ変数に合わせて新たに書いた）。

## Skills から翻案した効果：ページの切り替え・ローディング（2026-11-17）

ページの切り替え（トランジション）と読み込み表示（ローディング）を扱う Claude 向け Skills のうち、MIT ライセンスのものを3件取得し、技法を WP-NECO の「動きの設定」（`plugin/src/Modules/Motion/SiteMotion.php`）として書き直した。Skill の文書やコード（React・Next.js 向けの例など）はそのまま同梱していない。ライセンスは各リポジトリの `LICENSE`（raw.githubusercontent.com から取得）で確認し、著作権表示と許諾表示を `plugin/licenses/` に置いた。該当する CSS の近くにも出所を書いた。

| 取得元 | ライセンス | 取得した版 | 使った Skill | 許諾表示 |
| --- | --- | --- | --- | --- |
| [itallstartedwithaidea/agent-skills](https://github.com/itallstartedwithaidea/agent-skills) | MIT（© 2026 itallstartedwithaidea） | commit `7a04ccbde5f96d4bfe99a15a7e6fd96a7a0d4cd6`（2026-04-12） | `web-frontend/view-transitions`（戻る・進むで向きを変える方向付きの切り替え、ページをまたぐ共有要素） | `plugin/licenses/itallstartedwithaidea-agent-skills.txt` |
| [dylantarre/animation-principles](https://github.com/dylantarre/animation-principles) | MIT（© 2024 Dylan Tarre） | commit `83597134ba8ff59838270f94d7ac7282ffa3b54d`（2025-12-30） | `07-by-ui-element/loaders-spinners`（つぶれと伸び・順にずらす跳ね、円軌道と光の脈動、SVG の stroke-dashoffset） | `plugin/licenses/dylantarre-animation-principles.txt` |
| [dembrandt/dembrandt-skills](https://github.com/dembrandt/dembrandt-skills) | MIT（© 2026 Dembrandt） | commit `66d033183cba0c25461134102eea088e20bc814e`（2026-11-13） | `loading-states-and-perceived-performance`（光が走るスケルトン画面、バネのような加減速の回転） | `plugin/licenses/dembrandt-skills.txt` |

### 追加した効果

| 効果 | 種類 | 出所 | 実装場所 |
| --- | --- | --- | --- |
| 「戻る」で移動するときは逆向きに動かす（`transitionBack`） | ページの切り替え | itallstartedwithaidea `view-transitions`（directional navigation）。Cross-document View Transitions の `pageswap`・`pagereveal` で、履歴をさかのぼる移動に型 `back` を付ける | `SiteMotion::transition_css()`・`back_script()` |
| ヘッダーは動かさず本文だけ切り替える（`transitionHeader`） | ページの切り替え | 同上（shared element transition：ヘッダーに `view-transition-name` を付けて root から外す） | `SiteMotion::transition_css()` |
| ローディング「跳ねる3つの点」（`bounce`）・「円を回る光る点」（`orbit`）・「伸び縮みする線の輪」（`stroke`） | 読み込み表示 | dylantarre `loaders-spinners` | `SiteMotion::head()`・`loader()` |
| ローディング「下書き表示（光が走るスケルトン）」（`skeleton`）・「バネのように回るインジケーター」（`spring`） | 読み込み表示 | dembrandt `loading-states-and-perceived-performance` | 同上 |

同じ検索で見つかった `vercel-labs/agent-skills` の `react-view-transitions` は、MIT の表記が SKILL.md の中だけでリポジトリに LICENSE ファイルが見当たらず、React の `<ViewTransition>` 前提でもあるため使わなかった。どの効果も、動きを減らす設定（`prefers-reduced-motion`）の閲覧者には使わない。

## 形（マスク）とパターンの出所（2026-11-15）

| 対象 | 出所 | ライセンス・扱い |
| --- | --- | --- |
| 形5種（スウッシュ・重なるスウッシュ・流れ星・ねこの足跡・ジグソーパズル） | サイトのオーナーが WP-NECO のために描いて提供した SVG（`design/shapes/`） | WP-NECO の一部として配布（プラグインと同じ GPL-2.0-or-later） |
| ほかの形（波・カーブ・斜め・三角・ギザギザとその重なり） | WP-NECO で作成（`tools/gen-shapes.mjs`） | 同上 |
| テーマのブロックパターン17種・プレースホルダー画像 | WP-NECO で作成（`tools/patterns-def.mjs`、`theme/assets/images/placeholder.svg`） | 同上 |
| `@wordpress/block-library` | WordPress（npm） | GPL-2.0-or-later。パターンの書き出しと検査に使う開発用の依存で、配布物には含めない |
