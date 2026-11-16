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
		$types      = array_values( array_intersect( (array) ( $scope['post_types'] ?? array( 'post' ) ), get_post_types( array( 'show_in_rest' => true ) ) ) );
		$statuses   = array_values( array_intersect( (array) ( $scope['statuses'] ?? array( 'publish' ) ), array( 'publish', 'draft', 'pending', 'private', 'future' ) ) );
		$args       = array(
			'post_type'      => $types ? $types : array( 'post' ),
			'post_status'    => $statuses ? $statuses : array( 'publish' ),
			'posts_per_page' => 100,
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
		$now = current_time( 'mysql', true );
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
		$job_id        = (int) $wpdb->insert_id;
		$count         = 0;
		$args['paged'] = 1;
		do {
			$posts = get_posts( $args );
			foreach ( $posts as $post_id ) {
				$translations = Languages::translations( (int) $post_id );
				$source       = get_post( (int) $post_id );
				$type         = $source ? get_post_type_object( $source->post_type ) : null;
				if ( ! $source || ! $type || ! current_user_can( 'edit_post', $source->ID ) || ! current_user_can( $type->cap->create_posts ) ) {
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
			$page_count = count( $posts );
			++$args['paged'];
		} while ( 100 === $page_count );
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
		if ( get_current_user_id() !== (int) $job['created_by'] && ! current_user_can( 'edit_others_posts' ) ) {
			return new WP_Error( 'neco_forbidden', __( 'このジョブを確認する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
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
	 * @param int    $job_id Job id.
	 * @param string $key    Lease key made by the translating screen (kept as the lease token, so
	 *                       the screen does not depend on reading it back from the response).
	 *                       A key is made here when none (or an invalid one) is given.
	 * @return array<string,mixed>|null|WP_Error Item, or null when nothing is left.
	 */
	public static function lease( int $job_id, string $key = '' ) {
		global $wpdb;
		$job = self::summary( $job_id );
		if ( is_wp_error( $job ) ) {
			return $job;
		}
		$lock  = Plugin::instance()->lock();
		$lease = $lock->acquire( 'translate-job-' . $job_id, 30 );
		if ( null === $lease ) {
			return new WP_Error( 'neco_locked', __( 'ほかの画面が項目を取得中です。少し待って再試行します。', 'wp-neco' ), array( 'status' => 409 ) );
		}
		try {
			$items = Schema::table( 'items' );
			$now   = current_time( 'mysql', true );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Expired leases are persistent job state.
			$wpdb->query(
				$wpdb->prepare( "UPDATE {$items} SET status = 'failed', lease_token = '', error = %s WHERE job_id = %d AND status = 'leased' AND lease_until <= %s AND attempts >= %d", __( '受付期限切れの試行回数が上限に達しました。再試行してください。', 'wp-neco' ), $job_id, $now, self::MAX_ATTEMPTS ) // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Fixed plugin table name.
			);
			$row = $wpdb->get_row( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
				$wpdb->prepare( "SELECT * FROM {$items} WHERE job_id = %d AND ( status = 'pending' OR ( status = 'leased' AND lease_until < %s ) ) ORDER BY id ASC LIMIT 1", $job_id, $now ), // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name.
				ARRAY_A
			);
			if ( ! $row ) {
				$open = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$items} WHERE job_id = %d AND status IN ('pending','leased')", $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
				if ( 0 === $open ) {
					// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Persist completion of the uncached custom job queue.
					$wpdb->update(
						Schema::table( 'jobs' ),
						array(
							'status'     => 'done',
							'updated_at' => $now,
						),
						array( 'id' => $job_id )
					); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
				} else {
					return new WP_Error( 'neco_locked', __( 'ほかの画面で処理中です。受付期限後に再開できます。', 'wp-neco' ), array( 'status' => 409 ) );
				}
				return null;
			}
			$source = get_post( (int) $row['post_id'] );
			$type   = $source ? get_post_type_object( $source->post_type ) : null;
			if ( ! $source || ! $type || ! current_user_can( 'edit_post', $source->ID ) || ! current_user_can( $type->cap->create_posts ) ) {
				return new WP_Error( 'neco_forbidden', __( 'この原文を翻訳する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			$token = preg_match( '/^[A-Za-z0-9_-]{16,64}$/', $key ) ? $key : wp_generate_password( 32, false, false );
			// Only when the item is still free (pending or expired): two requests can never both
			// take it, whatever happens to the lock.
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Lease state of the uncached custom job queue.
			$taken = $wpdb->query(
				$wpdb->prepare(
					"UPDATE {$items} SET status = 'leased', lease_token = %s, lease_until = %s, source_hash = %s, attempts = %d WHERE id = %d AND ( status = 'pending' OR ( status = 'leased' AND lease_until < %s ) )", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Fixed plugin table name.
					$token,
					gmdate( 'Y-m-d H:i:s', time() + self::LEASE_SECONDS ),
					Hashes::source( $source ),
					(int) $row['attempts'] + 1,
					(int) $row['id'],
					$now
				)
			);
			if ( 1 !== (int) $taken ) {
				return new WP_Error( 'neco_locked', __( 'ほかの画面が項目を取得中です。少し待って再試行します。', 'wp-neco' ), array( 'status' => 409 ) );
			}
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
	 * Leased item by id and token. An expired lease still belongs to its screen until another
	 * screen leases the item again (which changes the token): a long translation that passed
	 * the deadline can still be saved, a screen that was taken over cannot.
	 *
	 * @param int    $item_id Item.
	 * @param string $token   Lease token.
	 * @return array<string,mixed>|WP_Error
	 */
	private static function leased( int $item_id, string $token ) {
		global $wpdb;
		$items = Schema::table( 'items' );
		$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$items} WHERE id = %d", $item_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- custom table.
		if ( ! $row || 'leased' !== $row['status'] || '' === $token || ! hash_equals( (string) $row['lease_token'], $token ) ) {
			return self::lease_error( $row, $token );
		}
		return $row;
	}

	/**
	 * Why a screen no longer holds an item (shown to the user, so a report tells the cause).
	 *
	 * @param array<string,mixed>|null $row   Item row.
	 * @param string                   $token Token the screen sent.
	 */
	private static function lease_error( ?array $row, string $token ): WP_Error {
		if ( ! $row ) {
			$message = __( 'この項目が見つかりません（ジョブが削除された可能性があります）。', 'wp-neco' );
		} elseif ( 'done' === $row['status'] ) {
			$message = __( 'この項目はすでに翻訳済みです（下書きは保存されています）。', 'wp-neco' );
		} elseif ( 'leased' !== $row['status'] ) {
			$message = sprintf(
				/* translators: 1: status, 2: attempt */
				__( 'この項目の受付は取り消されています（状態：%1$s、%2$d 回目の受付）。「失敗した項目を再試行」でやり直せます。', 'wp-neco' ),
				'failed' === $row['status'] ? __( '失敗', 'wp-neco' ) : __( '待機中', 'wp-neco' ),
				(int) $row['attempts']
			);
		} else {
			$message = sprintf(
				/* translators: 1: attempt, 2: key sent by the screen (start), 3: key recorded (start) */
				__( 'この項目はほかの画面（またはこの画面で前に始めた実行）が引き継ぎました（%1$d 回目の受付。この画面の合言葉：%2$s、記録：%3$s）。この画面の翻訳は保存しません。', 'wp-neco' ),
				(int) $row['attempts'],
				'' === $token ? __( '空', 'wp-neco' ) : substr( $token, 0, 6 ) . '…',
				'' === (string) $row['lease_token'] ? __( '空', 'wp-neco' ) : substr( (string) $row['lease_token'], 0, 6 ) . '…'
			);
		}
		return new WP_Error( 'neco_tr_lease', $message, array( 'status' => 409 ) );
	}

	/**
	 * Extend the lease of an item while its translation is running (called about every minute
	 * by the translating screen).
	 *
	 * @param int    $item_id Item.
	 * @param string $token   Lease token.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function renew( int $item_id, string $token ) {
		global $wpdb;
		$row = self::leased( $item_id, $token );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$until = gmdate( 'Y-m-d H:i:s', time() + self::LEASE_SECONDS );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Lease state of the uncached custom job queue.
		$updated = $wpdb->query(
			$wpdb->prepare( 'UPDATE ' . Schema::table( 'items' ) . " SET lease_until = %s WHERE id = %d AND status = 'leased' AND lease_token = %s", $until, $item_id, $token ) // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- Fixed plugin table name.
		);
		if ( ! $updated ) {
			return self::lease_error( null, $token );
		}
		return array( 'leaseUntil' => $until );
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
		$lock  = Plugin::instance()->lock();
		$lease = $lock->acquire( 'translate-item-' . $item_id, 30 );
		if ( null === $lease ) {
			return new WP_Error( 'neco_locked', __( 'この項目を保存中です。少し待って再試行してください。', 'wp-neco' ), array( 'status' => 409 ) );
		}
		try {
			return self::complete_item( $item_id, $token, $payload );
		} finally {
			$lock->release( 'translate-item-' . $item_id, $lease );
		}
	}

	/**
	 * Save one item while its completion lock is held.
	 *
	 * @param int    $item_id Item ID.
	 * @param string $token Lease token.
	 * @param array  $payload Translation payload.
	 * @return array|WP_Error
	 */
	private static function complete_item( int $item_id, string $token, array $payload ) {
		global $wpdb;
		$row = self::leased( $item_id, $token );
		if ( is_wp_error( $row ) ) {
			// The same save sent again (a retried request): already saved by this screen.
			$done = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . Schema::table( 'items' ) . ' WHERE id = %d', $item_id ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.NotPrepared -- custom table.
			if ( $done && 'done' === $done['status'] && '' !== $token && hash_equals( (string) $done['lease_token'], $token ) && (int) $done['result_post_id'] > 0 ) {
				return array(
					'postId'   => (int) $done['result_post_id'],
					'created'  => false,
					'editUrl'  => (string) get_edit_post_link( (int) $done['result_post_id'], 'raw' ),
					'pending'  => 0,
					'repeated' => true,
				);
			}
			return $row;
		}
		$source = get_post( (int) $row['post_id'] );
		if ( ! $source || ! current_user_can( 'edit_post', $source->ID ) ) {
			return self::fail( $item_id, $token, __( '原文を編集する権限がないか、原文が見つかりません。', 'wp-neco' ), true );
		}
		if ( ! hash_equals( (string) $row['source_hash'], Hashes::source( $source ) ) ) {
			self::fail( $item_id, $token, __( '原文が更新されています。最新の原文でジョブを作成し直してください。', 'wp-neco' ), true );
			return new WP_Error( 'neco_tr_source_changed', __( '翻訳開始後に原文が更新されたため、保存を中止しました。', 'wp-neco' ), array( 'status' => 409 ) );
		}
		$result = Drafts::save( $source, (string) $row['target_lang'], $payload );
		if ( is_wp_error( $result ) ) {
			self::fail( $item_id, $token, $result->get_error_message(), 'neco_tr_structure' !== $result->get_error_code() );
			return $result;
		}
		$wpdb->update( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
			Schema::table( 'items' ),
			array(
				// The token is kept so that the same save sent again is answered with this result.
				'status'         => 'done',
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
	 * @param bool   $permanent   Do not retry.
	 * @return WP_Error|array<string,mixed>
	 */
	public static function fail( int $item_id, string $token, string $error, bool $permanent = false ) {
		global $wpdb;
		$row = self::leased( $item_id, $token );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$status = $permanent || (int) $row['attempts'] >= self::MAX_ATTEMPTS ? 'failed' : 'pending';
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
		$job = self::summary( $job_id );
		if ( is_wp_error( $job ) ) {
			return $job;
		}
		$wpdb->query( $wpdb->prepare( 'UPDATE ' . Schema::table( 'items' ) . " SET status = 'pending', attempts = 0, error = NULL WHERE job_id = %d AND status = 'failed'", $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.NotPrepared -- custom table.
		$wpdb->update( Schema::table( 'jobs' ), array( 'status' => 'open' ), array( 'id' => $job_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- custom table.
		return self::summary( $job_id );
	}
}
