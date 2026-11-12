# M2 検査で残った項目の実装（2026-11-12）

[M2 検査・設計照合](m2-audit-2026-11-12.md) の「M2 完了までに残る項目」6件を実装した。ブランチは `feat/wp-neco-m2-remaining`（`fix/wp-neco-m2-audit-20261112` から分岐）。**この段階では検査・合格判定は行っていない。** 確認したのは TypeScript の型検査・ESLint（変更したパッケージ）・本番ビルド・PHP の構文検査・シェルスクリプトの構文検査だけ。

## 実装した内容

| 検査の指摘 | 実装 | 主なファイル |
| --- | --- | --- |
| 1. 標準翻訳が起動できる配布物になっていない | wllama を公式 npm リリース 3.13.0 に置き換え、Git に含めた（`.gitignore` の例外）。取得元・版・integrity・SHA-256・内蔵 llama.cpp の版（b12211）・WP-NECO が使う API の照合を provenance に記録。ライセンス文書を `plugin/licenses/` にも配置 | `plugin/modules/translate/vendor/wllama/`、`docs/provenance.md` |
| 2. 翻訳リンク解決が相対 URL と独自ブロックの URL 属性を扱わない | `href` の絶対・プロトコル相対・ルート相対・相対 URL を原文ページの URL を基準に解決。`url`・`href`・`link`・`buttonUrl` などのブロック属性（配列内を含む。画像・動画等の属性は除外）も訳文のページへ置換。相対で書かれたリンクはルート相対で残す。未解決のときは基準 URL も保存し、訳文ができたときに解決 | `plugin/src/Modules/Translate/LinkResolver.php`、`Drafts.php` |
| 3. スクロール範囲の補間・背景切替・代表シーン | シーン内の登場を開始〜終了%でスクロール位置に合わせて補間（戻すと逆再生。Web Animations で開始状態と終了状態を補間し、どの登場にも使える）。「時間で再生」との切替と「退出（%）」を追加。背景（単色・グラデーション・画像・動画、スマホ用、オーバーレイ、ズーム／ケンバーンズ／パララックス）を位置で切替え、切替演出28種（シーン既定と背景ごと）。タイムラインに背景マーカー（ドラッグ・矢印キー）とプレビュー位置での補間表示。中のブロックを重ねて表示するオプション。旧 Parallax Studio の初期シーンほか代表シーン3点をパターンとして登録し、機能の対応表を作成 | `packages/motion/src/scrub.ts`、`runtime.ts`、`packages/blocks/scroll-scene/*`、`packages/motion-editor/src/bg-markers.tsx`、`timeline-*.ts(x)`、`plugin/data/patterns/`、`ScenePatterns.php`、`docs/scene-reproduction.md` |
| 4. 8B 高品質モードの導入物がない | Windows／macOS／Linux 用の導入ツールと起動ツール。llama.cpp の公式リリース（GitHub の最新版）と PLaMo 3 Translate 8B（Hugging Face の公式配布元）を取得し、配布元が公表する SHA-256 と照合。利用条件への同意、CORS 用オリジンの設定。起動時は llama.cpp が対応するオプションだけを付ける。翻訳の管理画面に手順と ZIP ダウンロード | `plugin/modules/translate/local-8b/`、`BulkScreen.php` |
| 5. プリセットの不足 | マイプリセットに `kind: site`（現在のサイトのデザインを保存し、配色だけ等で部分適用）。サイトの適用前に変わる設定の一覧を表示。構成プリセット（`parts: structure`、`roles`）：中のブロックを並べ替え、画像・見出し・本文・ボタンを役割ごとに移し替え（行き場のない内容は末尾に残す）。同梱5点、マイプリセットにも保存可。適用前に選択ブロックの適用前・適用後を PC／スマホ幅で比較。動きのプリセットはホバーで再生。クイック挿入の最下段にプリセットを表示する設定 | `plugin/src/Modules/Studio/Presets.php`、`packages/studio-editor/src/presets.tsx`、`preset-structure.ts`、`preset-preview.tsx`、`site-presets.tsx`、`site-preset-model.ts`、`quick-inserter.tsx`、`plugin/data/presets/structure.json` |
| 6. Assist の文脈・方式の差異 | 文脈に「関連する設定」（設定の辞書を質問の語で検索し、現在値と適用元の層を付ける。ガイド辞書は M3 のため、それまでの操作ガイドの根拠）、「このブロックに使えるプリセット」、「設定の出所」を追加。AIアシストと翻訳のパネルを遅延読込（入口だけ先に読み込む）。ギャラリー・ビフォーアフター・ホットスポット・スライダー・フリップカード・モーダルの公開側を Interactivity API に移行。保存済み HTML は変えず、表示時にディレクティブと操作部品を追加（部品は準備完了まで hidden、JavaScript なしでも内容は読める） | `packages/assist/src/*`、`packages/translate/src/editor*.tsx`、`plugin/src/Modules/Blocks/Interactive.php`、`packages/blocks/{gallery,before-after,hotspot,slider,flip-card,modal}/view.ts` |

## 開発環境についての注意

リポジトリにコミットされている `node_modules/.bin` は Windows 用の起動スクリプトで、Linux では `npm run build` / `npx tsc` がそのままでは動かない（`npx` は別の版の TypeScript を取得してしまう）。今回は次のように実行した。

- 型検査：`node node_modules/typescript/bin/tsc --noEmit -p .`
- ビルド：`NODE_ENV=production WP_EXPERIMENTAL_MODULES=true node node_modules/webpack/bin/webpack.js --config webpack.config.js --mode production`
- ESLint：`node node_modules/@wordpress/scripts/scripts/lint-js.js <パス>`

## 検査で確認してほしいこと

- 翻訳：同梱 wllama 3.13.0 で PLaMo 3 0.8B が読み込め、訳文が以前と同等か（WebGPU・CPU）。相対リンク・ボタン等の URL 属性が訳文のページへ置換されること、未翻訳先の後日解決
- スクロールシーン：スクロール連動の補間と逆再生、分割文字、時間で再生・退出、背景の切替28種と背景の動き、マーカーのドラッグ、重ね表示、動きの削減時・スマホ簡略時の表示、代表シーンの旧版との比較（`docs/scene-reproduction.md` の手順）
- 8B 導入ツール：Windows（PowerShell 5.1／7）・macOS・Linux での導入と起動、llama.cpp の現行版のオプション、CORS、HTTPS 管理画面からの接続（ローカルネットワークアクセス）
- プリセット：構成プリセットの移し替え（画像・見出し・本文・ボタン、余りの扱い）と取り消し1段、比較プレビュー、サイト用マイプリセットの保存・部分適用・差分表示、クイック挿入のプリセット行（空の段落の置き換え、キーボード操作）
- Interactivity：6ブロックの操作（キーボード・スクリーンリーダー・タッチ）、JavaScript なし、既存コンテンツの表示が変わらないこと、ブロック検証エラーが出ないこと、1ページに同じブロックが複数ある場合
- Assist：関連する設定の検索結果が質問に合っているか、プリセット一覧・出所の内容、送信内容プレビューでの表示、遅延読込のパネル表示
- 全体：PHPCS・PHPStan・既存の PHP／E2E 検査の回帰（`Interactive.php` の正規表現が保存形式に依存する点を含む）
