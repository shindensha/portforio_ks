#!/usr/bin/env bash
# Runs a command with a file-backed cache on the disposable WordPress acceptance site.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
php_command="${NECO_PHP:-php}"
"$php_command" "$root/tests/ci/persistent-cache-install.php"
trap '"$php_command" "$root/tests/ci/persistent-cache-install.php" remove' EXIT
"$@"
