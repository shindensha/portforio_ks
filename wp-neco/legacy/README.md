# legacy — 既存プラグインの原本

統合前の既存7点の原本。**参照専用**（機能と検証観点の仕様書として扱う）。ここのコードは製品に直接は含めず、設計書に沿って `theme/`・`plugin/` に作り直す（D-05・D-40）。第三者コードの出所監査（設計書 §13.6）の対象。

取り込み日：2026年11月10日。取り込み元は `A:\Document\WP NECO\plugin\`。`node_modules`・`.git`・`dist`・テスト結果・ZIP は除外。

| フォルダー | 元 | 版 | 統合先 | 備考 |
| --- | --- | --- | --- | --- |
| `suzaku-shaped-cover/` | `plugin/WP Suzaku Box/` | 1.16.1 | `neco/shaped-cover` ほか3ブロック | `tests/`（Node・ブラウザ検証、旧版フィクスチャ）あり。元フォルダーの `.git` は壊れていて履歴は読めない |
| `tablexcel/` | `plugin/wp_tablexcel/` | 1.2.1 | `neco/table` | `tests/`・`tools/`・`TESTING.md` あり |
| `parallax-studio/` | `plugin/WP_parallax/` | 1.0.0 | Motion・`neco/scroll-scene` | テストなし |
| `quick-inserter-3dan/` | `plugin/wp_3dan/` | 1.0.0 | Studio（クイック挿入） | テストなし |
| `midashi-designs/` | `plugin/midashi_JP/` | 2.0.0 | `neco/heading` | テストなし。`demo.html` あり |
| `plamo3-drafts/` | `plugin/plamo3-drafts.zip` | 1.0.0 | Translate | 開発フォルダーなし（ZIPから展開）。wllama（WASM）同梱 |
| `plamo3-local-8b/` | `plugin/PLaMo3/` | — | Translate 高品質モード（D-37） | 起動スクリプトとチャットテンプレート、ライセンスのみ。`runtime/`・`web/`・モデルは存在しない |
| `html-ne/` | `plugin/HTML-NE-1.5.0-Windows-x64.zip` | 1.5.0 | Studio（機能のみ移植、D-09） | 説明書・更新履歴・ライセンスのみ。元ソースなし。実行ファイル（175MB）は取り込まない |
