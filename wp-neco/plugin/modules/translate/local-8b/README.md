# WP-NECO 翻訳「高品質モード」（PLaMo 3 Translate 8B）

編集者の PC で PLaMo 3 Translate 8B を動かし、WordPress の翻訳画面からブラウザーで直接接続して翻訳します（設計書 §7.5.11、D-37）。WordPress のサーバーは経由しません。既定の「標準（ブラウザー内の 0.8B）」より高品質ですが、PC の性能が必要です。

## 必要なもの

- Windows 10/11（Vulkan 対応の GPU）、macOS（Apple シリコン）、Linux（x86_64、Vulkan）
- メモリ 16GB 以上を推奨（モデルは約 5GB）。推奨 GPU・メモリは検証後に更新します
- インターネット接続（導入時のみ）

## 導入

1. このフォルダーを PC の任意の場所に置きます（WordPress の管理画面からダウンロードできます）。
2. 導入ツールを実行します。
   - Windows：フォルダーで PowerShell を開き `powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1`
   - macOS / Linux：`sh setup-unix.sh`
3. ツールは次を行います。
   - llama.cpp の公式リリース（GitHub `ggml-org/llama.cpp` の最新版）から `llama-server` を `runtime/` に取得
   - PLaMo 3 Translate 8B（GGUF、既定は Q4_K_M）を Hugging Face の公式配布元から `model/` に取得。**PLaMo Community License への同意が必要です**
   - どのファイルも SHA-256 を配布元の公表値と照合（一致しなければ削除して中止）
   - 翻訳に使う WordPress 管理画面のオリジン（例：`https://example.com`）を `neco-8b.conf` に保存
4. 配布元やモデルの量子化を変える場合：Windows は `-Repo` / `-Quant`、macOS / Linux は環境変数 `NECO_8B_REPO` / `NECO_8B_QUANT`。

## 使い方

1. サーバーを起動します。Windows：`start-windows.cmd` をダブルクリック。macOS / Linux：`sh start-unix.sh`。翻訳中は画面を開いたままにします。
2. WordPress の「WP-NECO → 翻訳 → 高品質モード」で「使う」を有効にし、URL を `http://127.0.0.1:18763` にします。
3. 翻訳パネル・一括翻訳でエンジン「高品質（PC の 8B）」を選びます。

## 補足

- サーバーは `127.0.0.1` だけで待ち受け、ほかの PC からは接続できません。
- llama.cpp の版によって使えるオプションが違うため、起動ツールは対応しているオプションだけを付けます。接続元（CORS）を絞るオプションがない版では、その旨を表示します。
- HTTPS の管理画面から `http://127.0.0.1` への接続は、ブラウザーのローカルネットワークアクセスの設定で確認を求められることがあります（Chrome・Edge）。許可してください。
- `chat_template.jinja` は、配布元にチャットテンプレートがない場合に使う予備です（PLaMo の翻訳書式に合わせた llama.cpp 用のテンプレート）。
- 取得したファイルの版とハッシュは `runtime/VERSION.txt` に記録されます。
