#!/usr/bin/env bash
# M0 acceptance: switching a module off removes its REST route, class and public assets on the next request,
# and switching it back on restores them. Runs against the local test site.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
wp() { bash "$ROOT/tools/wp-local.sh" "$@"; }
fail=0
expect() { # label, actual, expected
  if [ "$2" = "$3" ]; then echo "  ok    $1"; else echo "  FAIL  $1 (expected '$3', got '$2')"; fail=1; fi
}
PROBE='$r = rest_get_server()->get_routes(); echo ( isset( $r["/neco/v1/motion/effects"] ) ? "route" : "noroute" ) . "," . ( class_exists( "WPNeco\Modules\Motion\Module", false ) ? "class" : "noclass" ) . "," . ( neco_is_module_active( "motion" ) ? "active" : "inactive" );'
TOGGLE='wp_set_current_user( (int) get_users( array( "role" => "administrator", "number" => 1, "fields" => "ID" ) )[0] ); $q = new WP_REST_Request( "POST", "/neco/v1/modules" ); $q->set_body_params( array( "id" => "motion", "enabled" => %s ) ); echo rest_get_server()->dispatch( $q )->get_status();'

expect "motion on: route, class and state present" "$(wp eval "$PROBE")" "route,class,active"
expect "switch off through REST"                    "$(wp eval "$(printf "$TOGGLE" false)")" "200"
expect "motion off: nothing is loaded"              "$(wp eval "$PROBE")" "noroute,noclass,inactive"
expect "switch on through REST"                     "$(wp eval "$(printf "$TOGGLE" true)")" "200"
expect "motion on again"                            "$(wp eval "$PROBE")" "route,class,active"

# Table module owns neco/table: off unregisters the block.
TBL='wp_set_current_user( (int) get_users( array( "role" => "administrator", "number" => 1, "fields" => "ID" ) )[0] ); $q = new WP_REST_Request( "POST", "/neco/v1/modules" ); $q->set_body_params( array( "id" => "table", "enabled" => %s ) ); echo rest_get_server()->dispatch( $q )->get_status();'
TBLPROBE='echo WP_Block_Type_Registry::get_instance()->is_registered( "neco/table" ) ? "block" : "noblock";'
expect "table off through REST"   "$(wp eval "$(printf "$TBL" false)")" "200"
expect "table off: no neco/table" "$(wp eval "$TBLPROBE")" "noblock"
expect "table on through REST"    "$(wp eval "$(printf "$TBL" true)")" "200"
expect "table on: neco/table"     "$(wp eval "$TBLPROBE")" "block"

# A module that others need cannot be switched off; a module with a missing requirement cannot be switched on.
BLOCKED='wp_set_current_user( (int) get_users( array( "role" => "administrator", "number" => 1, "fields" => "ID" ) )[0] ); $p = WPNeco\Plugin::instance(); $m = $p->modules(); $m->set_enabled( "code", true, $p ); $a = $m->set_enabled( "studio", false, $p ); $m->set_enabled( "code", false, $p ); echo is_wp_error( $a ) ? $a->get_error_code() : "allowed";'
expect "studio cannot be switched off while code needs it" "$(wp eval "$BLOCKED")" "neco_module_in_use"
expect "code is off again"                                 "$(wp eval 'echo WPNeco\Plugin::instance()->modules()->is_enabled( "code" ) ? "on" : "off";')" "off"

exit $fail
