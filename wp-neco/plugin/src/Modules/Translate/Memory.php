<?php
/**
 * Translation memory (design §7.5.3, §7.5.8): source segment → translation, with its origin.
 * Human edits made in the translated post are recorded as origin "human" and are never
 * replaced automatically.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

defined( 'ABSPATH' ) || exit;

/**
 * Translation memory table access.
 */
final class Memory {

	/**
	 * Hash of a source segment.
	 *
	 * @param string $text Source text.
	 */
	public static function hash( string $text ): string {
		return sha1( trim( $text ) );
	}

	/**
	 * Translations found for source segments.
	 *
	 * @param string[] $texts    Source segments.
	 * @param string   $src_lang Source language.
	 * @param string   $tgt_lang Target language.
	 * @return array<string,array{text:string,origin:string}> hash => translation.
	 */
	public static function lookup( array $texts, string $src_lang, string $tgt_lang ): array {
		global $wpdb;
		$hashes = array_values( array_unique( array_map( array( self::class, 'hash' ), array_slice( $texts, 0, 2000 ) ) ) );
		if ( ! $hashes ) {
			return array();
		}
		$table        = Schema::table( 'memory' );
		$placeholders = implode( ',', array_fill( 0, count( $hashes ), '%s' ) );
		// Human translations first, then the most recent.
		$rows = $wpdb->get_results( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
			$wpdb->prepare( // phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Two language placeholders plus one placeholder for each hash; arguments are built together below.
				"SELECT src_hash, tgt_text, origin FROM {$table} WHERE src_lang = %s AND tgt_lang = %s AND src_hash IN ({$placeholders}) ORDER BY origin = 'human' DESC, updated_at DESC", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- table name and placeholder list are built here.
				array_merge( array( $src_lang, $tgt_lang ), $hashes )
			),
			ARRAY_A
		);
		$out  = array();
		foreach ( (array) $rows as $row ) {
			if ( ! isset( $out[ $row['src_hash'] ] ) ) {
				$out[ $row['src_hash'] ] = array(
					'text'   => (string) $row['tgt_text'],
					'origin' => (string) $row['origin'],
				);
			}
		}
		return $out;
	}

	/**
	 * Store translated segments.
	 *
	 * @param array<int,array{source:string,target:string}> $pairs    Segments.
	 * @param string                                        $src_lang Source language.
	 * @param string                                        $tgt_lang Target language.
	 * @param int                                           $post_id  Translated post.
	 * @param string                                        $origin   machine | human.
	 */
	public static function store( array $pairs, string $src_lang, string $tgt_lang, int $post_id, string $origin = 'machine' ): void {
		global $wpdb;
		$table = Schema::table( 'memory' );
		$now   = current_time( 'mysql', true );
		foreach ( array_slice( $pairs, 0, 2000 ) as $pair ) {
			$source = (string) ( $pair['source'] ?? '' );
			$target = (string) ( $pair['target'] ?? '' );
			if ( '' === trim( $source ) || '' === trim( $target ) || strlen( $source ) > 20000 || strlen( $target ) > 40000 ) {
				continue;
			}
			$hash = self::hash( $source );
			// A machine translation never replaces a human one for the same post.
			$existing = $wpdb->get_var( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
				$wpdb->prepare( "SELECT origin FROM {$table} WHERE src_hash = %s AND src_lang = %s AND tgt_lang = %s AND post_id = %d", $hash, $src_lang, $tgt_lang, $post_id ) // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name.
			);
			if ( 'human' === $existing && 'machine' === $origin ) {
				continue;
			}
			$wpdb->replace( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Uncached custom translation memory writes.
				$table,
				array(
					'src_hash'   => $hash,
					'src_lang'   => $src_lang,
					'tgt_lang'   => $tgt_lang,
					'src_text'   => $source,
					'tgt_text'   => $target,
					'origin'     => 'human' === $origin ? 'human' : 'machine',
					'post_id'    => $post_id,
					'updated_at' => $now,
				),
				array( '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
			);
		}
	}
}
