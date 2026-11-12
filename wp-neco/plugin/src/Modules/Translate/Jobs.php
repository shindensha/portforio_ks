<?php
/**
 * Bulk translation jobs (design §7.5.7): items are leased by a browser for 5 minutes, so a
 * closed tab or a sleeping PC lets another session continue. Completed items are never redone.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\I18n\Languages;
use WPNeco\Plugin;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Job and item storage.
 */
final class Jobs {

	public const LEASE_SECONDS = 300;
	public const MAX_ATTEMPTS  = 3;

	/**
	 * Create a job and its items. Posts that already have a translation in a target language
	 * (Polylang) get no item for it.
	 *
	 * @param array<string,mixed> $scope        post_types, categories, statuses, modified_after.
	 * @param string[]            $target_langs Target languages.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function create( array $scope, array $target_langs ) {
		global $wpdb;
		$source_lang  = Languages::default_language();
		$target_langs = array_values( array_intersect( Languages::slugs(), $target_langs ) );
		$target_langs = array_values( array_diff( $target_langs, array( $source_lang ) ) );
		if ( ! $target_langs ) {
			return new WP_Error( 'neco_tr_lang', __( '翻訳先の言語を選んでください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$types    = array_values( array_intersect( (array) ( $scope['post_types'] ?? array( 'post' ) ), get_post_types( array( 'show_in_rest' => true ) ) ) );
		$statuses = array_values( array_intersect( (array) ( $scope['statuses'] ?? array( 'publish' ) ), array( 'publish', 'draft', 'pending', 'private', 'future' ) ) );
		$args     = array(
			'post_type'      => $types ? $types : array( 'post' ),
			'post_status'    => $statuses ? $statuses : array( 'publish' ),
			'posts_per_page' => 2000,
			'fields'         => 'ids',
			'lang'           => $source_lang,
			'orderby'        => 'date',
			'order'          => 'DESC',
		);
		$categories = array_filter( array_map( 'intval', (array) ( $scope['categories'] ?? array() ) ) );
		if ( $categories ) {
			$args['category__in'] = $categories;
		}
		if ( ! empty( $scope['modified_after'] ) && preg_match( '/^\d{4}-\d{2}-\d{2}$/', (string) $scope['modified_after'] ) ) {
			$args['date_query'] = array(
				array(
					'column' => 'post_modified',
					'after'  => (string) $scope['modified_after'],
				),
			);
		}
		$posts = get_posts( $args );
		$now   = current_time( 'mysql', true );
		$wpdb->insert( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery -- custom table.
			Schema::table( 'jobs' ),
			array(
				'scope'        => (string) wp_json_encode( $scope ),
				'source_lang'  => $source_lang,
				'target_langs' => (string) wp_json_encode( $target_langs ),
				'status'       => 'open',
				'created_by'   => get_current_user_id(),
				'created_at'   => $now,
				'updated_at'   => $now,
			)
		);
		$job_id = (int) $wpdb->insert_id;
		$count  = 0;
		foreach ( $posts as $post_id ) {
			$translations = Languages::translations( (int) $post_id );
			$source       = get_post( (int) $post_id );
			if ( ! $source ) {
				continue;
			}
			foreach ( $target_langs as $lang ) {
				if ( ! empty( $translations[ $lang ] ) ) {
					continue; // Already translated: never duplicated.
				}
				$wpdb->insert( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery -- custom table.
					Schema::table( 'items' ),
					array(
						'job_id'      => $job_id,
						'post_id'     => (int) $post_id,
						'target_lang' => $lang,
						'source_hash' => Hashes::source( $source ),
						'status'      => 'pending',
					)
				);
				++$count;
			}
		}
		Plugin::instance()->logger()->log(
			'translate.job',
			array(
				'job'   => $job_id,
				'items' => $count,
			)
		);
		return self::summary( $job_id );
	}

	/**
	 * Job with item counts.
	 *
	 * @param int $job_id Job id.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function summary( int $job_id ) {
		global $wpdb;
		$jobs = Schema::table( 'jobs' );
		$job  = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$jobs} WHERE id = %d", $job_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
		if ( ! $job ) {
			return new WP_Error( 'neco_not_found', __( 'ジョブが見つかりません。', 'wp-neco' ), array( 'status' => 404 ) );
		}
		$items  = Schema::table( 'items' );
		$counts = $wpdb->get_results( $wpdb->prepare( "SELECT status, COUNT(*) AS n FROM {$items} WHERE job_id = %d GROUP BY status", $job_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
		$by     = array(
			'pending' => 0,
			'leased'  => 0,
			'done'    => 0,
			'failed'  => 0,
			'skipped' => 0,
		);
		foreach ( (array) $counts as $row ) {
			$by[ $row['status'] ] = (int) $row['n'];
		}
		$failed = $wpdb->get_results( $wpdb->prepare( "SELECT id, post_id, target_lang, error FROM {$items} WHERE job_id = %d AND status = 'failed' LIMIT 100", $job_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
		return array(
			'id'          => (int) $job['id'],
			'status'      => (string) $job['status'],
			'sourceLang'  => (string) $job['source_lang'],
			'targetLangs' => json_decode( (string) $job['target_langs'], true ),
			'createdAt'   => mysql_to_rfc3339( (string) $job['created_at'] ),
			'counts'      => $by,
			'failed'      => array_map(
				static fn( $row ) => array(
					'id'    => (int) $row['id'],
					'post'  => (int) $row['post_id'],
					'title' => get_the_title( (int) $row['post_id'] ),
					'lang'  => (string) $row['target_lang'],
					'error' => (string) $row['error'],
				),
				(array) $failed
			),
		);
	}

	/**
	 * Recent jobs.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function recent(): array {
		global $wpdb;
		$jobs = Schema::table( 'jobs' );
		$ids  = $wpdb->get_col( "SELECT id FROM {$jobs} ORDER BY id DESC LIMIT 20" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
		return array_values( array_filter( array_map( static fn( $id ) => self::summary( (int) $id ), (array) $ids ), static fn( $job ) => ! is_wp_error( $job ) ) );
	}

	/**
	 * Lease the next item of a job (pending, or leased but expired).
	 *
	 * @param int $job_id Job id.
	 * @return array<string,mixed>|null|WP_Error Item, or null when nothing is left.
	 */
	public static function lease( int $job_id ) {
		global $wpdb;
		$lock  = Plugin::instance()->lock();
		$lease = $lock->acquire( 'translate-job-' . $job_id, 30 );
		if ( null === $lease ) {
			return new WP_Error( 'neco_locked', __( 'ほかの画面が項目を取得中です。少し待って再試行します。', 'wp-neco' ), array( 'status' => 409 ) );
		}
		try {
			$items = Schema::table( 'items' );
			$now   = current_time( 'mysql', true );
			$row   = $wpdb->get_row( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
				$wpdb->prepare( "SELECT * FROM {$items} WHERE job_id = %d AND ( status = 'pending' OR ( status = 'leased' AND lease_until < %s ) ) ORDER BY id ASC LIMIT 1", $job_id, $now ), // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name.
				ARRAY_A
			);
			if ( ! $row ) {
				$open = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$items} WHERE job_id = %d AND status IN ('pending','leased')", $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
				if ( 0 === $open ) {
					$wpdb->update( Schema::table( 'jobs' ), array( 'status' => 'done', 'updated_at' => $now ), array( 'id' => $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
				}
				return null;
			}
			$token = wp_generate_password( 32, false, false );
			$wpdb->update( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
				$items,
				array(
					'status'      => 'leased',
					'lease_token' => $token,
					'lease_until' => gmdate( 'Y-m-d H:i:s', time() + self::LEASE_SECONDS ),
					'attempts'    => (int) $row['attempts'] + 1,
				),
				array( 'id' => (int) $row['id'] )
			);
			return array(
				'id'         => (int) $row['id'],
				'postId'     => (int) $row['post_id'],
				'targetLang' => (string) $row['target_lang'],
				'token'      => $token,
				'attempt'    => (int) $row['attempts'] + 1,
			);
		} finally {
			$lock->release( 'translate-job-' . $job_id, $lease );
		}
	}

	/**
	 * Leased item by id and token.
	 *
	 * @param int    $item_id Item.
	 * @param string $token   Lease token.
	 * @return array<string,mixed>|WP_Error
	 */
	private static function leased( int $item_id, string $token ) {
		global $wpdb;
		$items = Schema::table( 'items' );
		$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$items} WHERE id = %d", $item_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
		if ( ! $row || 'leased' !== $row['status'] || ! hash_equals( (string) $row['lease_token'], $token ) ) {
			return new WP_Error( 'neco_tr_lease', __( 'この項目の受付期限が切れました（別の画面が引き継いだ可能性があります）。', 'wp-neco' ), array( 'status' => 409 ) );
		}
		return $row;
	}

	/**
	 * Save the translation of a leased item.
	 *
	 * @param int                 $item_id Item.
	 * @param string              $token   Lease token.
	 * @param array<string,mixed> $payload Translation (see Drafts::save()).
	 * @return array<string,mixed>|WP_Error
	 */
	public static function complete( int $item_id, string $token, array $payload ) {
		global $wpdb;
		$row = self::leased( $item_id, $token );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$source = get_post( (int) $row['post_id'] );
		if ( ! $source || ! current_user_can( 'edit_post', $source->ID ) ) {
			return self::fail( $item_id, $token, __( '原文を編集する権限がないか、原文が見つかりません。', 'wp-neco' ), true );
		}
		$result = Drafts::save( $source, (string) $row['target_lang'], $payload );
		if ( is_wp_error( $result ) ) {
			self::fail( $item_id, $token, $result->get_error_message(), 'neco_tr_structure' !== $result->get_error_code() );
			return $result;
		}
		$wpdb->update( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
			Schema::table( 'items' ),
			array(
				'status'         => 'done',
				'lease_token'    => '',
				'error'          => null,
				'result_post_id' => (int) $result['postId'],
			),
			array( 'id' => $item_id )
		);
		return $result;
	}

	/**
	 * Record a failure. Items are retried up to three times unless the error is final.
	 *
	 * @param int    $item_id Item.
	 * @param string $token   Lease token.
	 * @param string $error   Reason shown to the user.
	 * @param bool   $final   Do not retry.
	 * @return WP_Error|array<string,mixed>
	 */
	public static function fail( int $item_id, string $token, string $error, bool $final = false ) {
		global $wpdb;
		$row = self::leased( $item_id, $token );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$status = $final || (int) $row['attempts'] >= self::MAX_ATTEMPTS ? 'failed' : 'pending';
		$wpdb->update( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
			Schema::table( 'items' ),
			array(
				'status'      => $status,
				'lease_token' => '',
				'error'       => mb_substr( sanitize_text_field( $error ), 0, 500 ),
			),
			array( 'id' => $item_id )
		);
		return array( 'status' => $status );
	}

	/**
	 * Put the failed items of a job back in the queue.
	 *
	 * @param int $job_id Job id.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function retry_failed( int $job_id ) {
		global $wpdb;
		$wpdb->query( $wpdb->prepare( 'UPDATE ' . Schema::table( 'items' ) . " SET status = 'pending', attempts = 0, error = NULL WHERE job_id = %d AND status = 'failed'", $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.NotPrepared -- custom table.
		$wpdb->update( Schema::table( 'jobs' ), array( 'status' => 'open' ), array( 'id' => $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
		return self::summary( $job_id );
	}
}
