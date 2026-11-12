#!/bin/sh
# WP-NECO 翻訳「高品質モード」導入ツール（macOS / Linux）— 設計書 §7.5.11、D-37
#
# 1. llama.cpp の公式リリース（GitHub: ggml-org/llama.cpp）から llama-server を取得
#    macOS（Apple シリコン）：macos-arm64、Linux：ubuntu-vulkan-x64
# 2. PLaMo 3 Translate 8B（GGUF）を Hugging Face の公式配布元から取得（利用条件への同意が必要）
# 3. 翻訳に使う WordPress 管理画面のオリジンを設定（CORS）
# どのファイルも SHA-256 を配布元の公表値と照合します。必要なもの：curl、python3、unzip / tar
# 使い方：sh setup-unix.sh
set -eu
cd "$(dirname "$0")"
REPO="${NECO_8B_REPO:-pfnet/plamo-3-translate-8b-GGUF}"
QUANT="${NECO_8B_QUANT:-Q4_K_M}"
UA="wp-neco-local-8b-setup"

sha() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
check() { # file expected
	[ -n "$2" ] || { echo "配布元がハッシュを公表していないため $1 を検証できません。" >&2; exit 1; }
	if [ "$(sha "$1")" != "$2" ]; then rm -f "$1"; echo "ハッシュが一致しません：$1" >&2; exit 1; fi
}
json() { python3 -c "import json,sys; d=json.load(sys.stdin); $1"; }

case "$(uname -s)-$(uname -m)" in
	Darwin-arm64) PATTERN='bin-macos-arm64\.(zip|tar\.gz)$' ;;
	Linux-x86_64) PATTERN='bin-ubuntu-vulkan-x64\.(zip|tar\.gz)$' ;;
	*) echo "この環境（$(uname -s) $(uname -m)）用の llama.cpp は自動で取得できません。runtime/ に llama-server を置いてください。" >&2; exit 1 ;;
esac

echo '== 1/3 llama.cpp（公式リリース）を取得します'
REL=$(curl -fsSL -H "User-Agent: $UA" https://api.github.com/repos/ggml-org/llama.cpp/releases/latest)
LINE=$(printf '%s' "$REL" | json "
import re
for a in d.get('assets', []):
    if re.search(r'$PATTERN', a['name']):
        print(a['browser_download_url'], (a.get('digest') or '').replace('sha256:', ''), d['tag_name'], a['name']); break")
[ -n "$LINE" ] || { echo '対応する llama.cpp が最新リリースに見つかりません。' >&2; exit 1; }
set -- $LINE
ARCHIVE="runtime-download"
curl -fL -H "User-Agent: $UA" -o "$ARCHIVE" "$1"
check "$ARCHIVE" "$2"
rm -rf runtime && mkdir runtime
case "$4" in *.zip) unzip -q "$ARCHIVE" -d runtime ;; *) tar -xzf "$ARCHIVE" -C runtime ;; esac
rm -f "$ARCHIVE"
echo "$3 $4 sha256:$2" > runtime/VERSION.txt
echo "   llama.cpp $3 を runtime/ に置きました。"

echo '== 2/3 PLaMo 3 Translate 8B を取得します'
TREE=$(curl -fsSL -H "User-Agent: $UA" "https://huggingface.co/api/models/$REPO/tree/main")
MLINE=$(printf '%s' "$TREE" | json "
for f in d:
    if f['path'].endswith('$QUANT.gguf'):
        print(f['path'], f.get('lfs', {}).get('oid', ''), f.get('size', 0)); break")
[ -n "$MLINE" ] || { echo "$REPO に $QUANT の GGUF が見つかりません。" >&2; exit 1; }
set -- $MLINE
echo ''
echo 'PLaMo 3 Translate は「PLaMo Community License」で提供されています。'
echo "利用条件： https://huggingface.co/$REPO"
echo '商用利用には条件があります。必ず全文を読んでから同意してください。'
printf '利用条件に同意してモデルを取得しますか？（yes / no）: '
read ANSWER
[ "$ANSWER" = "yes" ] || { echo '中止しました。'; exit 1; }
mkdir -p model
MODEL="model/$(basename "$1")"
[ -f "$MODEL" ] || curl -fL -C - -H "User-Agent: $UA" -o "$MODEL" "https://huggingface.co/$REPO/resolve/main/$1"
check "$MODEL" "$2"
if printf '%s' "$TREE" | json "print(any(f['path']=='chat_template.jinja' for f in d))" | grep -q True; then
	curl -fsSL -o model/chat_template.jinja "https://huggingface.co/$REPO/resolve/main/chat_template.jinja"
else
	cp chat_template.jinja model/chat_template.jinja
fi
for NAME in LICENSE LICENSE-ja LICENSE.txt; do
	if printf '%s' "$TREE" | json "print(any(f['path']=='$NAME' for f in d))" | grep -q True; then
		curl -fsSL -o "model/$NAME" "https://huggingface.co/$REPO/resolve/main/$NAME"
	fi
done

echo '== 3/3 WordPress 管理画面のオリジンを設定します'
ORIGINS=""
while ! printf '%s' "$ORIGINS" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]{2,5})?(,https?://[A-Za-z0-9.-]+(:[0-9]{2,5})?)*$'; do
	printf '管理画面のオリジン（例：https://example.com 。複数はカンマ区切り）: '
	read ORIGINS
done
cat > neco-8b.conf <<CONF
MODEL=$MODEL
TEMPLATE=model/chat_template.jinja
PORT=18763
ORIGINS=$ORIGINS
DEVICE=
CONF
echo ''
echo '導入が終わりました。sh start-unix.sh でサーバーが起動します。'
echo 'WordPress の「WP-NECO → 翻訳 → 高品質モード」で「使う」を有効にしてください。'
