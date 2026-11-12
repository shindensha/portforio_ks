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
| `wllama.mjs` | tarball の `package/esm/index.js` をそのまま改名。SHA-256 `fffd95c16ca191f31f4303664a05189c43d0cb20c52b67276c04e8857b138b64`。Worker のコードは内蔵（別ファイル不要） |
| `wllama.wasm` | tarball の `package/esm/wasm/wllama.wasm`。SHA-256 `79ac5be917b71d50571a4f584436a9f6baf6b6e57719d094ed8bd950e9a65780` |
| 内蔵の llama.cpp | `LIBLLAMA_VERSION = "b12211-7d7f028"`。WASM に `plamo3` のモデル定義が含まれることを確認 |
| ライセンス | `LICENSE-wllama.txt` は tarball の `package/LICENCE`（MIT、© 2024 Xuan Son NGUYEN）。llama.cpp は npm パッケージにライセンス文書が含まれないため、llama.cpp 公式リポジトリの MIT ライセンス（© 2023-2026 The ggml authors）を `LICENSE-llama.cpp.txt` として置く |
| API の照合 | WP-NECO が使う `new Wllama({ default: wasmUrl }, { allowOffline, logger })`、`LoggerWithoutDebug`、`setCompat`、`loadModelFromUrl`（`n_ctx`・`n_parallel`・`ctx_shift`・`signal`・`progressCallback`）、`createCompletion`（`abortSignal`）、`exit` が 3.13.0 の型定義にあることを確認 |

`vendor/` は `.gitignore` の対象だが、`plugin/modules/translate/vendor/` だけを例外にして Git に含める。更新するときは同じ手順で取得し、この表を書き換える。
