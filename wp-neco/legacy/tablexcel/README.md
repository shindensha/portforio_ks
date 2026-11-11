# Tablexcel

WordPressのブロックエディターに、Excelのようなセル範囲選択と表編集を追加するプラグインです。

## インストール

`dist/tablexcel-1.2.1.zip` をWordPress管理画面の「プラグイン → 新規プラグインを追加 → プラグインのアップロード」からインストールし、有効化します。
投稿・固定ページで「Tablexcel テーブル」ブロックを追加してください。

必要環境はWordPress 6.3以降・PHP 7.4以降です。サーバー側でのビルドは不要です。
1.0.0・1.1.0・1.2.0から更新する場合もZIPをアップロードし、既存プラグインの置き換えを選択してください。
1.2.1では、Flex／Grid内にある大きい表がスマホ幅で見切れる問題を修正しました。既存の表の再保存は不要です。
詳しい操作方法・制限は [プラグインの説明](tablexcel/readme.txt) を参照してください。

## 機能

- ドラッグ、Shift＋クリック、Shift＋矢印でセル範囲を選択。行・列単位の選択にも対応。
- セル結合・解除。結合時は元の文字を改行して保持。
- 背景色・文字色をセル単位／範囲単位に指定。
- 列見出しの右端・行番号の下端をドラッグしてリサイズ。
- 行・列の挿入・削除、Excel形式のテキスト貼り付け、太字・配置。
- フォントサイズ（8〜96px）、斜字、上揃え・上下中央揃え・下揃えをセル・範囲に指定。
- スマホでは表の領域だけ横スクロール。閲覧画面はJavaScript不要。
- 標準テーブルブロックからの変換。
- 日本語の変換を保つ入力、矢印キーのセル移動、表の幅に合うブロック、サイズ変更中のpx表示。

Gutenberg用の独立したブロックです。クラシックエディターのツールバーは拡張しません。
数式計算・飛び飛びのセル選択・リッチテキスト装飾は対象外です。

## 開発

ソースは `tablexcel/` 内で完結しています。`model.js` は純粋なデータ操作、`editor.js` はWordPressのReactを使うUIです。
表は投稿本文に静的HTMLとして保存し、セル内容はReactでエスケープします。独自のDBテーブル・REST API・管理画面は作りません。
WordPressの [ブロック登録](https://developer.wordpress.org/block-editor/getting-started/fundamentals/registration-of-a-block/) と [block.json](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) に従って登録します。

```sh
node --test tests/model.test.cjs
node --check tablexcel/assets/editor.js
pnpm install
pnpm dev
pnpm test:e2e
pnpm test:interaction
pnpm test:scroll
pnpm package
```

`pnpm dev` は [WordPress公式Playground](https://developer.wordpress.org/playground/handbook/guides/programmatic-playground-cli/) をローカルの9400番ポートで起動します。
ネットワーク接続は開発環境の取得時に必要です。プラグインの利用時には不要です。

ブラウザー検証はインストール済みのGoogle Chromeを使用します。Edgeを使用する場合は `TABLEXCEL_BROWSER=msedge` を指定してください。
`TABLEXCEL_WP`・`TABLEXCEL_PHP`・`TABLEXCEL_PORT` で検証環境を変更できます。E2Eテストの接続先は `TABLEXCEL_URL` で変更できます。
`test:scroll` は単独でCSS・タッチ操作を検証し、`TABLEXCEL_URL` を指定すると実際のWordPress公開画面も検証します。
検証結果は [TESTING.md](TESTING.md) を参照してください。
