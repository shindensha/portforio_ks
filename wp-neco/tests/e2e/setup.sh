#!/usr/bin/env bash
# Creates or updates the public fixture pages used by the end-to-end checks.
# Each fixture tests/fixtures/<name>.html becomes the page /wp-neco-<name>/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
wp() { bash "$ROOT/tools/wp-local.sh" "$@"; }

for file in "$ROOT"/tests/fixtures/*.html; do
  name="$(basename "$file" .html)"
  slug="wp-neco-${name}"
  id="$(wp post list --post_type=page --name="$slug" --field=ID --post_status=any | head -1 | tr -d '\r')"
  if [ -n "$id" ]; then
    wp post update "$id" "tests/fixtures/${name}.html" --post_status=publish >/dev/null
    echo "updated  /${slug}/ (#${id})"
  else
    id="$(wp post create "tests/fixtures/${name}.html" --post_type=page --post_status=publish --post_title="WP-NECO ${name}" --post_name="$slug" --porcelain | tr -d '\r')"
    echo "created  /${slug}/ (#${id})"
  fi
done
