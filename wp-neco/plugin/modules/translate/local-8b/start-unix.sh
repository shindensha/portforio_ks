#!/bin/sh
# WP-NECO 翻訳「高品質モード」サーバーの起動（macOS / Linux）。setup-unix.sh の後に使います。
set -eu
cd "$(dirname "$0")"
[ -f neco-8b.conf ] || { echo '先に setup-unix.sh を実行してください。' >&2; exit 1; }
MODEL=$(sed -n 's/^MODEL=//p' neco-8b.conf)
TEMPLATE=$(sed -n 's/^TEMPLATE=//p' neco-8b.conf)
PORT=$(sed -n 's/^PORT=//p' neco-8b.conf)
ORIGINS=$(sed -n 's/^ORIGINS=//p' neco-8b.conf)
DEVICE=$(sed -n 's/^DEVICE=//p' neco-8b.conf)
SERVER=$(find runtime -type f -name llama-server | head -n 1)
[ -n "$SERVER" ] || { echo 'runtime/ に llama-server がありません。setup-unix.sh をやり直してください。' >&2; exit 1; }
chmod +x "$SERVER"
[ -f "$MODEL" ] || { echo "モデルがありません：$MODEL" >&2; exit 1; }
# Options differ between llama.cpp releases: optional ones are passed only when supported.
HELP=$("$SERVER" --help 2>&1 || true)
has() { printf '%s' "$HELP" | grep -q -- "$1"; }
set -- --model "$MODEL" --jinja --chat-template-file "$TEMPLATE" --alias plamo-3-translate \
	--ctx-size 16384 --parallel 1 --host 127.0.0.1 --port "$PORT"
for FLAG in --no-prefill-assistant --no-context-shift --offline --no-webui; do
	if has "$FLAG"; then set -- "$@" "$FLAG"; fi
done
if has --cors-origins; then
	set -- "$@" --cors-origins "$ORIGINS"
	if has --no-cors-credentials; then set -- "$@" --no-cors-credentials; fi
else
	echo '注意：この llama.cpp には接続元（CORS）を絞る設定がありません。サーバーはこの PC（127.0.0.1）からの接続だけを受け付けます。'
fi
[ -z "$DEVICE" ] || set -- "$@" --device "$DEVICE"
echo 'PLaMo 3 Translate 8B を起動しています。翻訳中はこの画面を開いたままにしてください（Ctrl+C で終了）。'
echo "接続先： http://127.0.0.1:$PORT　許可したオリジン： $ORIGINS"
exec "$SERVER" "$@"
