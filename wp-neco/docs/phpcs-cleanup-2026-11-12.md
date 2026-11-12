# PHPCS 解消と回帰検査（2026-11-12）

対象は M1 再検査後の `94225efc3b7d422e7b6f4c9e16e6512ff681b18c`。前回報告の PHPCS 655エラー・118警告を解消した。最新のローカル検査は **65ファイル、0エラー・0警告**。

## 修正内容

- クラス・関数・プロパティの DocBlock、実際の引数順に対応した型と説明、可変長引数の表記、配列・代入の整列を修正。
- 短縮三項演算子4箇所を明示的な条件式に変更。記事一覧の空値フォールバックと設定検索の同点時ソートは既存の動作を維持。
- パンくずの変数名に接頭辞を付け、埋め込みカードの画像 URL を HTML 出力箇所で `esc_url()` に通す。ビルドにコピーされる PHP も同期。
- `Caps::defaults()` と `grant_defaults()` に定義・登録される14権限を `WordPress.WP.Capabilities.custom_capabilities` に設定。未知の権限名の検査は継続する。
- PHPUnit の結果キャッシュを Git の管理対象から除外。

## 局所的な例外の根拠

WordPress / PHPCompatibilityWP のルールセットと対象ディレクトリーは維持した。新たな全体除外やベースラインは追加していない。必要な例外は該当行の sniff に限定し、コード内にも理由を記した。

| 箇所 | 根拠 |
| --- | --- |
| `Lock` の4クエリー | 所有トークンの一致を条件にした原子的なロック取得・更新・解除と、最新状態の読み取りが必要。Options API のキャッシュは使わない |
| アンインストールの2クエリー | 一度だけの接頭辞検索と固定の自前テーブルの削除。オプションの削除とキャッシュ無効化は `delete_option()` を使用 |
| マイグレーションの例外送出 | `throw new RuntimeException` がスキーマ変更と判定される誤検出。テーブル作成失敗を報告する行のみ除外 |
| Fonts の2メソッド呼び出し | 自前の `UsageCollector::families()` が削除済み FAM 拡張関数と判定される誤検出 |
| 公開フック3箇所 | `neco/loaded`、`neco/motion/effects`、`neco/http/allowed_hosts` の既存 API 名を維持 |
| DNS 問い合わせ | リゾルバー警告を抑え、失敗値は直後の条件分岐で通信拒否にする既存の防御処理を維持 |

コメントと位置情報を除いた PHP の構文木も比較した。実行コードの差分は、上記の明示的条件式・ソート比較・変数名・画像出力に対応する5ソースファイルに限定される。

## 検査結果

WordPress 7.1.4 / PHP 8.3.36 / Node.js 24.22.1 / Chromium 156、独立した一時サイトで実施。PHPCS 3.13.6 / WPCS 3.4.1 / PHPCompatibilityWP 2.1.8 / PHPStan 2.3.5 / PHPUnit 9.6.38 を使用。

| 検査 | 結果 |
| --- | --- |
| PHPCS / WordPress + PHPCompatibilityWP | 65ファイル、0エラー・0警告 |
| PHPStan | レベル5、0件 |
| PHP | 525項目合格（基盤150、Motion145、Layout107、Blocks100、Fonts23） |
| PHPUnit 9.6 | 5テスト・10アサーション合格。上記 PHP スクリプトを実行する CI ランナー |
| JS | 表14件、ドラッグ6件合格 |
| TypeScript / ESLint | 合格 |
| Build | 成功。コピー先 PHP 3ファイルを更新 |
| E2E | 224項目合格（回帰20、Motion27、editor21、Studio20、Blocks58、Table40、Covers27、M1追加11） |
| axe | PC/スマホの6画面合格。serious / critical 違反0件 |
| モジュール切替 | 11項目合格 |
| PHP 構文 / 差分空白検査 | 合格。ビルド済み PHP を含む |

前回の PHPCS 未合格という保留は、この修正で解消した。PHP 8.2・Safari/Firefox・Lighthouse・視覚回帰・外部依存監査については今回の結果に含めない。M1 の全環境・全操作の網羅合格を示すものではない。
