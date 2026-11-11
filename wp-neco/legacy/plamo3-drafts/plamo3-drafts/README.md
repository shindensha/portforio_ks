# PLaMo 3 Translation Drafts

WordPressのブロックエディターで、PLaMo 3 Translate 0.8Bを使って翻訳記事の下書きを作成します。原文と下書きの言語・翻訳関係はPolylangで管理します。

## 動作環境

- WordPress 6.9 以降、PHP 7.4 以降、Polylang 3.7 以降
- HTTPSの管理画面。ローカル検証には http://127.0.0.1 または http://localhost も使えます。
- 編集者のPCに最新版のChromeまたはEdge。WebGPUと十分な空きメモリ・保存容量があるPCを推奨します。ブラウザによっては推論を開始できない場合があります。
- 初回のモデル取得にはインターネット接続が必要です。PFNの公式配布元から約548 MBをダウンロードし、ブラウザのサイトデータにキャッシュします。

## インストールと使い方

1. WordPressでPolylangを有効にして、原文と翻訳先の言語を追加します。
2. WordPressの「プラグイン → 新規プラグインを追加 → プラグインのアップロード」でZIPを選び、インストールして有効にします。
3. 投稿または固定ページの原文にPolylangで言語を設定し、保存します。
4. ブロックエディター右上の「PLaMo 3 翻訳」を開きます。ボタンが見当たらない場合は「⋮」メニューから開けます。翻訳先を選んで「翻訳下書きを作成」を押します。
5. 完了後に「翻訳記事を編集」を開き、訳文、リンクやレイアウトを確認して公開します。同じ言語の記事がすでに紐づいている場合は、その記事への編集リンクが表示されます。

## 翻訳する範囲

タイトル、抜粋、段落、見出し、リスト、表、引用、ボタンのラベル、標準の画像キャプションなどのテキストを対象にします。画像、画像の代替テキスト、リンク先、コード、ショートコード、未対応のカスタムブロックは原文の設定を引き継ぎます。太字やリンクで区切られた文章はテキスト部分ごとに翻訳するので、前後のつながりも校正してください。言語別のカテゴリ・タグやテーマ内の文字列はWordPress側で設定します。

記事の本文は編集者のブラウザで推論し、下書き保存時に訳文をWordPressに送ります。推論ライブラリはプラグインに同梱し、モデル本体は配布元から取得します。

## 使用しているソフトウェア

- [PLaMo 3 Translate 0.8B GGUF](https://huggingface.co/pfnet/plamo-3-translate-0.8b-GGUF)（Q4_0、PLaMo Community License）。サイト運営での利用条件は[モデルのライセンス案内](https://huggingface.co/pfnet/plamo-3-translate-0.8b-GGUF#license)を参照してください。
- [wllama](https://github.com/ngxson/wllama) 3.12.0の開発ビルドと [llama.cpp](https://github.com/ggml-org/llama.cpp) を同梱しています。PLaMo 3に対応する[公開WebGPUデモ](https://huggingface.co/spaces/tokinasin/plamo-3-translate-webgpu)のMITライセンス部分を使用しています。ライセンスはassets内にあります。
- プラグイン本体はGPL-2.0-or-laterです。
