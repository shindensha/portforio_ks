#!/usr/bin/env bash
# CI: install WordPress (Japanese) with WP-CLI, link the theme and plugin, and write .env.local
# so the existing npm scripts (test:php, test:e2e) run against it.
#   WP_VERSION (default 7.1.4), WP_PATH, DB_HOST, SITE_URL
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WP_VERSION="${WP_VERSION:-7.1.4}"
WP_PATH="${WP_PATH:-$RUNNER_TEMP/wordpress}"
DB_HOST="${DB_HOST:-127.0.0.1}"
SITE_URL="${SITE_URL:-http://localhost:8080}"
WPCLI="${WPCLI:-$RUNNER_TEMP/wp-cli.phar}"

[ -f "$WPCLI" ] || curl -sSLo "$WPCLI" https://github.com/wp-cli/wp-cli/releases/download/v2.12.0/wp-cli-2.12.0.phar
wp() { php -d memory_limit=1G "$WPCLI" --allow-root --path="$WP_PATH" "$@"; }

mkdir -p "$WP_PATH"
wp core download --version="$WP_VERSION" --locale=ja --force
wp config create --dbname=wp --dbuser=wp --dbpass=wp --dbhost="$DB_HOST" --skip-check --force --extra-php <<'PHP'
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_LOG', true );
define( 'WP_DEBUG_DISPLAY', false );
PHP
wp core install --url="$SITE_URL" --title=tst --admin_user=admin --admin_password=admin --admin_email=admin@example.com --skip-email
wp rewrite structure '/%postname%/'

cat > "$ROOT/.env.local" <<ENV
NECO_LOCAL_SITE_PATH="$WP_PATH"
NECO_LOCAL_PHP="$(command -v php)"
NECO_LOCAL_WPCLI="$WPCLI"
NECO_LOCAL_PHP_INI="/nonexistent"
NECO_E2E_BASE="$SITE_URL"
export NECO_E2E_BASE WP_CLI_ALLOW_ROOT=1
ENV

bash "$ROOT/tools/link-local.sh"
wp theme activate wp-neco
wp plugin activate wp-neco-core
wp plugin install polylang --version=3.9.2 --activate
wp eval-file "$ROOT/tests/ci/setup-m2.php"

cat > "$RUNNER_TEMP/router.php" <<'PHP'
<?php
$root = $_SERVER['DOCUMENT_ROOT'];
$path = parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH );
if ( '/' !== $path && file_exists( $root . $path ) && ! is_dir( $root . $path ) ) {
	return false;
}
$_SERVER['SCRIPT_NAME'] = '/index.php';
require $root . '/index.php';
PHP
( cd "$WP_PATH" && PHP_CLI_SERVER_WORKERS=6 nohup php -S localhost:8080 -t . "$RUNNER_TEMP/router.php" > "$RUNNER_TEMP/php-server.log" 2>&1 & )
sleep 2
curl -sf -o /dev/null "$SITE_URL/" && echo "WordPress $WP_VERSION ready at $SITE_URL"
