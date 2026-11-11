#!/usr/bin/env bash
# Run WP-CLI against the local test site (Local by Flywheel).
# Override the defaults with environment variables or a .env.local file at the repo root.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$ROOT/.env.local" ] && . "$ROOT/.env.local"
LOCAL_APPDATA="${NECO_LOCAL_APPDATA:-$HOME/AppData/Roaming/Local}"
SITE_ID="${NECO_LOCAL_SITE_ID:-2g8RcUzeL}"
SITE_PATH="${NECO_LOCAL_SITE_PATH:-$HOME/Local Sites/tst/app/public}"
PHP_BIN="${NECO_LOCAL_PHP:-$(command -v php || true)}"
PHP_BIN="${PHP_BIN:-$LOCAL_APPDATA/lightning-services/php-8.2.29+0/bin/win64/php.exe}"
PHP_INI="${NECO_LOCAL_PHP_INI:-$LOCAL_APPDATA/run/$SITE_ID/conf/php/php.ini}"
WP_CLI="${NECO_LOCAL_WPCLI:-$HOME/AppData/Local/Programs/Local/resources/extraResources/bin/wp-cli/wp-cli.phar}"
ARGS=()
for a in "$@"; do
  # Resolve repo-relative file arguments to Windows paths so WP-CLI can read them from the site directory.
  if [ -f "$ROOT/$a" ]; then
    if command -v cygpath >/dev/null 2>&1; then ARGS+=("$(cygpath -w "$ROOT/$a")"); else ARGS+=("$ROOT/$a"); fi
  else
    ARGS+=("$a")
  fi
done
cd "$SITE_PATH"
# An executable WP-CLI adapter can run the same checks inside Docker or another local runtime.
if [ -n "${NECO_LOCAL_WP_COMMAND:-}" ]; then
  exec "$NECO_LOCAL_WP_COMMAND" "${ARGS[@]}"
fi
PHP_ARGS=()
[ ! -f "$PHP_INI" ] || PHP_ARGS+=( -c "$PHP_INI" )
# Local's php.ini lists an imagick extension that the CLI build does not ship; hide that startup notice.
"$PHP_BIN" "${PHP_ARGS[@]}" -d display_startup_errors=0 -d error_log= "$WP_CLI" "${ARGS[@]}" 2>&1 | sed '/php_imagick/d; /^$/d'
exit "${PIPESTATUS[0]}"
