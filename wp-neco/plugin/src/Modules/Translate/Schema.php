<?php
/**
 * Translate tables (design §7.5.3): jobs, items (progress, leases) and translation memory.
 * Created with dbDelta; the version is kept in neco_tr_db_version.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

defined( 'ABSPATH' ) || exit;

/**
 * Translate tables.
 */
final class Schema {

	public const VERSION = 1;
	public const OPTION  = 'neco_tr_db_version';

	/**
	 * Table names.
	 *
	 * @param string $name jobs | items | memory.
	 */
	public static function table( string $name ): string {
		global $wpdb;
		return $wpdb->prefix . 'neco_tr_' . $name;
	}

	/**
	 * Create or upgrade the tables when needed (admin, cron, CLI and REST requests of editors).
	 */
	public static function maybe_install(): void {
		if ( (int) get_option( self::OPTION, 0 ) >= self::VERSION ) {
			return;
		}
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$charset = $wpdb->get_charset_collate();
		$jobs    = self::table( 'jobs' );
		$items   = self::table( 'items' );
		$memory  = self::table( 'memory' );
		dbDelta(
			"CREATE TABLE {$jobs} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				scope longtext NOT NULL,
				source_lang varchar(20) NOT NULL DEFAULT '',
				target_langs text NOT NULL,
				status varchar(20) NOT NULL DEFAULT 'open',
				created_by bigint(20) unsigned NOT NULL DEFAULT 0,
				created_at datetime NOT NULL,
				updated_at datetime NOT NULL,
				PRIMARY KEY  (id),
				KEY status (status)
			) {$charset};"
		);
		dbDelta(
			"CREATE TABLE {$items} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				job_id bigint(20) unsigned NOT NULL,
				post_id bigint(20) unsigned NOT NULL,
				target_lang varchar(20) NOT NULL,
				source_hash char(40) NOT NULL DEFAULT '',
				status varchar(20) NOT NULL DEFAULT 'pending',
				lease_until datetime NULL DEFAULT NULL,
				lease_token varchar(64) NOT NULL DEFAULT '',
				attempts smallint(5) unsigned NOT NULL DEFAULT 0,
				error text NULL,
				result_post_id bigint(20) unsigned NOT NULL DEFAULT 0,
				PRIMARY KEY  (id),
				KEY job_status (job_id, status),
				KEY post_lang (post_id, target_lang)
			) {$charset};"
		);
		dbDelta(
			"CREATE TABLE {$memory} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				src_hash char(40) NOT NULL,
				src_lang varchar(20) NOT NULL,
				tgt_lang varchar(20) NOT NULL,
				src_text longtext NOT NULL,
				tgt_text longtext NOT NULL,
				origin varchar(10) NOT NULL DEFAULT 'machine',
				post_id bigint(20) unsigned NOT NULL DEFAULT 0,
				updated_at datetime NOT NULL,
				PRIMARY KEY  (id),
				UNIQUE KEY src (src_hash, src_lang, tgt_lang, post_id),
				KEY post (post_id)
			) {$charset};"
		);
		update_option( self::OPTION, self::VERSION, false );
	}
}
