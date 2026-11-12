<?php
/**
 * Uninstall handler.
 *
 * Data is kept by default (design §9.4, D-35). It is removed only when the site owner
 * explicitly asked for it via "WP-NECO → ツール → すべてのデータを削除", which sets the flag below.
 *
 * @package WPNeco
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

if ( ! get_option( 'neco_delete_data_on_uninstall' ) ) {
	return;
}

global $wpdb;

// Options owned by WP-NECO. A one-time uninstall needs an uncached prefix lookup.
// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- No option API lists names by prefix; delete_option() handles cache invalidation below.
$neco_options = $wpdb->get_col(
	$wpdb->prepare(
		"SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s",
		$wpdb->esc_like( 'neco_' ) . '%'
	)
);
foreach ( $neco_options as $neco_option ) {
	delete_option( $neco_option );
}

// Custom tables (fixed names).
foreach ( array( 'neco_log', 'neco_tr_jobs', 'neco_tr_items', 'neco_tr_memory' ) as $neco_table ) {
	$wpdb->query( 'DROP TABLE IF EXISTS `' . $wpdb->prefix . $neco_table . '`' ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.DirectDatabaseQuery.SchemaChange -- One-time uninstall of a fixed plugin table; no result is cached.
}

// Short-lived AntiSpam markers and stored spam reasons (design §11.7).
// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- one-time uninstall.
$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s", $wpdb->esc_like( '_transient_neco_dup_' ) . '%', $wpdb->esc_like( '_transient_timeout_neco_dup_' ) . '%' ) );
delete_metadata( 'comment', 0, '_neco_spam', '', true );
wp_clear_scheduled_hook( 'neco_antispam_cleanup' );

// User settings of WP-NECO (agreement to send data to an AI provider).
delete_metadata( 'user', 0, '_neco_assist_consent', '', true );

// Roles added by WP-NECO.
remove_role( 'neco_client_editor' );

// Capabilities.
foreach ( wp_roles()->roles as $neco_role_name => $neco_role ) {
	$neco_role_object = get_role( $neco_role_name );
	if ( ! $neco_role_object ) {
		continue;
	}
	foreach ( array_keys( $neco_role['capabilities'] ) as $neco_cap ) {
		if ( 0 === strpos( $neco_cap, 'neco_' ) ) {
			$neco_role_object->remove_cap( $neco_cap );
		}
	}
}
