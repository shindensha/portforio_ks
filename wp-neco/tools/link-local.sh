#!/usr/bin/env bash
# Link the theme and plugin from this repository into the local test site (directory junctions).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$ROOT/.env.local" ] && . "$ROOT/.env.local"
SITE_PATH="${NECO_LOCAL_SITE_PATH:-$HOME/Local Sites/tst/app/public}"
link() {
  local target="$1" link="$2"
  if [ -e "$link" ]; then echo "exists: $link"; return; fi
  if command -v cygpath >/dev/null 2>&1 && command -v cmd >/dev/null 2>&1; then
    cmd //c mklink //J "$(cygpath -w "$link")" "$(cygpath -w "$target")"
  else
    mkdir -p "$(dirname "$link")"
    ln -s "$target" "$link"
  fi
}
link "$ROOT/plugin" "$SITE_PATH/wp-content/plugins/wp-neco-core"
link "$ROOT/theme"  "$SITE_PATH/wp-content/themes/wp-neco"
