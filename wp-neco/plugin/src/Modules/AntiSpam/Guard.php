<?php
/**
 * Comment spam protection (design §7.11).
 *
 * - Rate limit: once per comment, before anything else — `pre_comment_on_post` for the
 *   standard form and `rest_request_before_callbacks` for core REST comment creation. Counters
 *   are per site and short time window, by user (logged in) or by a site-specific HMAC of the
 *   client address (guests). Forwarded headers are read only from explicitly trusted proxies.
 *   The counter is updated atomically in the options table, so the result does not depend on a
 *   persistent object cache. Over the limit: 429 with a retry hint, nothing saved.
 * - Scoring: honeypot, typing speed (signed form timestamp), number of links, banned words,
 *   the same text repeated shortly. A single weak signal never rejects a comment.
 * - Result: `pre_comment_approved` only makes it stricter (approve → hold → spam); core's
 *   decisions are kept. Reason codes (never IP, tokens or text) are stored as comment meta
 *   and shown in the comments list, where moderators can restore comments as usual.
 * - Turnstile (optional, off by default): standard form only; Siteverify checks success,
 *   hostname and action; no `remoteip`. Outages hold the comment for moderation.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\AntiSpam;

use WPNeco\Plugin;
use WP_Error;
use WP_REST_Request;

defined( 'ABSPATH' ) || exit;

/**
 * Comment guard.
 */
final class Guard {

	public const OPTION     = 'neco_antispam';
	public const META       = '_neco_spam';
	public const COUNTER    = 'neco_rl_';
	public const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
	public const DUPLICATE  = 'neco_dup_';

	/** Retention (design §11.7): sender identifiers at most 24 hours, reasons at most 30 days. */
	public const COUNTER_TTL = DAY_IN_SECONDS;
	public const REASON_TTL  = 30 * DAY_IN_SECONDS;

	/**
	 * Result of the current comment's checks (reasons and score).
	 *
	 * @var array{score:int,reasons:string[],hold:bool}|null
	 */
	private static ?array $result = null;

	/**
	 * Whether this form's verification service failed; consumed by score().
	 *
	 * @var bool
	 */
	private static bool $verification_unavailable = false;

	/**
	 * Attach hooks.
	 */
	public static function hooks(): void {
		add_action( 'comment_form_after_fields', array( self::class, 'fields' ) );
		add_action( 'comment_form_logged_in_after', array( self::class, 'fields' ) );
		add_action( 'pre_comment_on_post', array( self::class, 'form_gate' ), 1 );
		add_filter( 'rest_request_before_callbacks', array( self::class, 'rest_gate' ), 10, 3 );
		add_filter( 'preprocess_comment', array( self::class, 'score' ), 1 );
		add_filter( 'pre_comment_approved', array( self::class, 'decide' ), 99, 2 );
		add_action( 'comment_post', array( self::class, 'remember' ), 10, 1 );
		add_action( 'wp_enqueue_scripts', array( self::class, 'assets' ) );
		add_action( 'neco_antispam_cleanup', array( self::class, 'cleanup' ) );
		if ( ! wp_next_scheduled( 'neco_antispam_cleanup' ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', 'neco_antispam_cleanup' );
		}
		add_filter( 'wp_privacy_personal_data_exporters', array( self::class, 'register_exporter' ) );
		add_filter( 'wp_privacy_personal_data_erasers', array( self::class, 'register_eraser' ) );
		add_action( 'admin_init', array( self::class, 'privacy_policy' ) );
		if ( is_admin() ) {
			add_filter( 'manage_edit-comments_columns', array( self::class, 'column' ) );
			add_action( 'manage_comments_custom_column', array( self::class, 'column_value' ), 10, 2 );
		}
	}

	/**
	 * Settings with defaults.
	 *
	 * @return array{guestLimit:int,userLimit:int,window:int,minSeconds:int,maxLinks:int,words:string[],hold:int,spam:int,proxies:string[],turnstile:bool,siteKey:string}
	 */
	public static function settings(): array {
		$raw         = get_option( self::OPTION, array() );
		$raw         = is_array( $raw ) ? $raw : array();
		$word_parts  = preg_split( '/[\r\n,]+/', (string) ( $raw['words'] ?? '' ) );
		$proxy_parts = preg_split( '/[\s,]+/', (string) ( $raw['proxies'] ?? '' ) );
		return array(
			'guestLimit' => max( 1, min( 100, (int) ( $raw['guestLimit'] ?? 5 ) ) ),
			'userLimit'  => max( 1, min( 500, (int) ( $raw['userLimit'] ?? 20 ) ) ),
			'window'     => max( 60, min( 3600, (int) ( $raw['window'] ?? 600 ) ) ),
			'minSeconds' => max( 0, min( 60, (int) ( $raw['minSeconds'] ?? 4 ) ) ),
			'maxLinks'   => max( 0, min( 20, (int) ( $raw['maxLinks'] ?? 2 ) ) ),
			'words'      => array_values( array_filter( array_map( 'trim', is_array( $word_parts ) ? $word_parts : array() ) ) ),
			'hold'       => max( 1, min( 20, (int) ( $raw['hold'] ?? 3 ) ) ),
			'spam'       => max( 2, min( 30, (int) ( $raw['spam'] ?? 6 ) ) ),
			'proxies'    => array_values( array_filter( array_map( 'trim', is_array( $proxy_parts ) ? $proxy_parts : array() ), static fn( string $ip ): bool => (bool) filter_var( $ip, FILTER_VALIDATE_IP ) ) ),
			'turnstile'  => ! empty( $raw['turnstile'] ) && '' !== (string) ( $raw['siteKey'] ?? '' ) && Plugin::instance()->secrets()->has( 'antispam.turnstile' ),
			'siteKey'    => sanitize_text_field( (string) ( $raw['siteKey'] ?? '' ) ),
		);
	}

	/* ------------------------------------------------------------------ Form fields */

	/**
	 * Honeypot, signed timestamp and (optionally) the Turnstile widget.
	 */
	public static function fields(): void {
		$time = (string) time();
		printf(
			'<p class="neco-hp" aria-hidden="true"><label>%1$s<input type="text" name="neco_hp" value="" tabindex="-1" autocomplete="off"></label></p><input type="hidden" name="neco_ts" value="%2$s">',
			esc_html__( 'この欄は空のままにしてください', 'wp-neco' ),
			esc_attr( $time . '.' . self::sign( $time ) )
		);
		$settings = self::settings();
		if ( $settings['turnstile'] ) {
			printf( '<div class="cf-turnstile neco-turnstile" data-sitekey="%s" data-action="comment"></div>', esc_attr( $settings['siteKey'] ) );
		}
	}

	/**
	 * Styles (honeypot) and the Turnstile script on pages with comments.
	 */
	public static function assets(): void {
		if ( ! is_singular() || ! comments_open() ) {
			return;
		}
		wp_register_style( 'neco-antispam', false, array(), NECO_VERSION );
		wp_enqueue_style( 'neco-antispam' );
		wp_add_inline_style( 'neco-antispam', '.neco-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}.neco-turnstile{margin:1em 0}' );
		if ( self::settings()['turnstile'] ) {
			wp_enqueue_script( 'cf-turnstile', 'https://challenges.cloudflare.com/turnstile/v0/api.js', array(), null, array( 'strategy' => 'defer' ) ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the provider requires the unversioned URL.
		}
	}

	/**
	 * HMAC with a site-specific key.
	 *
	 * @param string $value Value.
	 */
	private static function sign( string $value ): string {
		return substr( hash_hmac( 'sha256', $value, wp_salt( 'nonce' ) . '|neco-antispam' ), 0, 24 );
	}

	/* ------------------------------------------------------------------ Rate limit */

	/**
	 * Client address, using forwarded headers only from trusted proxies.
	 *
	 * @param string[] $proxies Trusted proxies.
	 */
	public static function client_ip( array $proxies ): string {
		$remote = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
		if ( $proxies && in_array( $remote, $proxies, true ) && ! empty( $_SERVER['HTTP_X_FORWARDED_FOR'] ) ) {
			$chain = array_reverse( array_map( 'trim', explode( ',', sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_FORWARDED_FOR'] ) ) ) ) );
			foreach ( $chain as $ip ) {
				if ( filter_var( $ip, FILTER_VALIDATE_IP ) && ! in_array( $ip, $proxies, true ) ) {
					return $ip;
				}
			}
		}
		return $remote;
	}

	/**
	 * Count one comment for the sender; false when over the limit.
	 */
	public static function take(): bool {
		global $wpdb;
		$s      = self::settings();
		$user   = get_current_user_id();
		$who    = $user ? 'u' . $user : 'g' . substr( hash_hmac( 'sha256', self::client_ip( $s['proxies'] ), wp_salt( 'auth' ) . '|neco-rl' ), 0, 20 );
		$window = (int) floor( time() / $s['window'] );
		$name   = self::COUNTER . $window . '_' . $who;
		// One atomic statement: no race between parallel submissions, no object cache involved.
		$wpdb->query( $wpdb->prepare( "INSERT INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, '1', 'off') ON DUPLICATE KEY UPDATE option_value = option_value + 1", $name ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- atomic counter by design.
		$count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $name ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- read back the atomic counter.
		return $count <= ( $user ? $s['userLimit'] : $s['guestLimit'] );
	}

	/**
	 * Remove counters of past windows (daily).
	 */
	public static function cleanup(): void {
		global $wpdb;
		$s       = self::settings();
		$current = (int) floor( time() / $s['window'] );
		$names   = $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s LIMIT 5000", $wpdb->esc_like( self::COUNTER ) . '%' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- cleanup of counters.
		foreach ( $names as $name ) {
			if ( ! preg_match( '/^' . preg_quote( self::COUNTER, '/' ) . '(\d+)_/', $name, $m ) ) {
				continue;
			}
			// Past windows, and anything older than 24 hours even if the window setting changed.
			$started = (int) $m[1] * $s['window'];
			if ( (int) $m[1] < $current - 1 || time() - $started > self::COUNTER_TTL ) {
				$wpdb->delete( $wpdb->options, array( 'option_name' => $name ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- cleanup of counters.
			}
		}
		self::purge_reasons( false );
	}

	/**
	 * Delete stored reasons: only expired ones (30 days), or all of them.
	 *
	 * @param bool $all Delete every reason (module stopped / uninstall).
	 * @return int Deleted rows.
	 */
	public static function purge_reasons( bool $all ): int {
		global $wpdb;
		if ( $all ) {
			return (int) $wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->commentmeta} WHERE meta_key = %s", self::META ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- bulk purge.
		}
		$deleted = 0;
		$rows    = $wpdb->get_results( $wpdb->prepare( "SELECT meta_id, comment_id, meta_value FROM {$wpdb->commentmeta} WHERE meta_key = %s LIMIT 2000", self::META ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- batch of reason rows.
		foreach ( $rows as $row ) {
			if ( self::expired( maybe_unserialize( $row->meta_value ), (int) $row->comment_id ) ) {
				delete_metadata_by_mid( 'comment', (int) $row->meta_id );
				++$deleted;
			}
		}
		return $deleted;
	}

	/**
	 * Whether a stored reason is past its retention (older entries without a time use the
	 * comment date).
	 *
	 * @param mixed $meta       Stored reason.
	 * @param int   $comment_id Comment id.
	 */
	public static function expired( $meta, int $comment_id ): bool {
		$at = is_array( $meta ) && isset( $meta['at'] ) ? (int) $meta['at'] : 0;
		if ( ! $at ) {
			$comment = get_comment( $comment_id );
			$at      = $comment ? (int) strtotime( $comment->comment_date_gmt . ' UTC' ) : 0;
		}
		return ! $at || time() - $at > self::REASON_TTL;
	}

	/**
	 * The module is switched off: remove short-term counters, duplicate markers, reasons and
	 * the cleanup event (design §11.7).
	 */
	public static function purge_all(): void {
		global $wpdb;
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( self::COUNTER ) . '%' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- purge counters.
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s", $wpdb->esc_like( '_transient_' . self::DUPLICATE ) . '%', $wpdb->esc_like( '_transient_timeout_' . self::DUPLICATE ) . '%' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- purge duplicate markers.
		self::purge_reasons( true );
		wp_clear_scheduled_hook( 'neco_antispam_cleanup' );
		wp_cache_flush_group( 'transient' );
	}

	/* ------------------------------------------------------------------ Privacy */

	/**
	 * Personal data exporter registration.
	 *
	 * @param array<string,mixed> $exporters Exporters.
	 * @return array<string,mixed>
	 */
	public static function register_exporter( array $exporters ): array {
		$exporters['wp-neco-antispam'] = array(
			'exporter_friendly_name' => __( 'WP-NECO スパム判定の理由', 'wp-neco' ),
			'callback'               => array( self::class, 'export' ),
		);
		return $exporters;
	}

	/**
	 * Personal data eraser registration.
	 *
	 * @param array<string,mixed> $erasers Erasers.
	 * @return array<string,mixed>
	 */
	public static function register_eraser( array $erasers ): array {
		$erasers['wp-neco-antispam'] = array(
			'eraser_friendly_name' => __( 'WP-NECO スパム判定の理由', 'wp-neco' ),
			'callback'             => array( self::class, 'erase' ),
		);
		return $erasers;
	}

	/**
	 * Comments of an email address (one page).
	 *
	 * @param string $email Email.
	 * @param int    $page  Page.
	 * @return \WP_Comment[]
	 */
	private static function comments_of( string $email, int $page ): array {
		return get_comments(
			array(
				'author_email' => $email,
				'number'       => 100,
				'paged'        => max( 1, $page ),
				'meta_key'     => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- privacy request, bounded.
				'status'       => 'all',
			)
		);
	}

	/**
	 * Export the reasons stored for an email's comments.
	 *
	 * @param string $email Email.
	 * @param int    $page  Page.
	 * @return array{data:array<int,array<string,mixed>>,done:bool}
	 */
	public static function export( string $email, int $page = 1 ): array {
		$items    = array();
		$comments = self::comments_of( $email, $page );
		foreach ( $comments as $comment ) {
			$meta = get_comment_meta( (int) $comment->comment_ID, self::META, true );
			if ( ! is_array( $meta ) || self::expired( $meta, (int) $comment->comment_ID ) ) {
				continue;
			}
			$items[] = array(
				'group_id'    => 'wp-neco-antispam',
				'group_label' => __( 'WP-NECO スパム判定', 'wp-neco' ),
				'item_id'     => 'neco-spam-' . $comment->comment_ID,
				'data'        => array(
					array(
						'name'  => __( 'コメント', 'wp-neco' ),
						'value' => (string) $comment->comment_ID,
					),
					array(
						'name'  => __( '点数', 'wp-neco' ),
						'value' => (string) (int) ( $meta['score'] ?? 0 ),
					),
					array(
						'name'  => __( '理由', 'wp-neco' ),
						'value' => implode( ', ', array_map( 'strval', (array) ( $meta['reasons'] ?? array() ) ) ),
					),
				),
			);
		}
		return array(
			'data' => $items,
			'done' => count( $comments ) < 100,
		);
	}

	/**
	 * Erase the reasons stored for an email's comments.
	 *
	 * @param string $email Email.
	 * @param int    $page  Page.
	 * @return array{items_removed:bool,items_retained:bool,messages:string[],done:bool}
	 */
	public static function erase( string $email, int $page = 1 ): array {
		unset( $page );
		$removed  = false;
		$comments = self::comments_of( $email, 1 );
		foreach ( $comments as $comment ) {
			$removed = delete_comment_meta( (int) $comment->comment_ID, self::META ) || $removed;
		}
		return array(
			'items_removed'  => $removed,
			'items_retained' => false,
			'messages'       => array(),
			'done'           => count( $comments ) < 100,
		);
	}

	/**
	 * Text for the site's privacy policy guide.
	 */
	public static function privacy_policy(): void {
		if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
			return;
		}
		wp_add_privacy_policy_content(
			'WP-NECO スパム対策',
			'<p>' . esc_html__( 'コメントの送信回数を数えるため、ログイン中の利用者は利用者 ID、ゲストは IP アドレスからサイト固有の方法で作った識別子を、最長24時間保存します（IP アドレスそのものは保存しません）。スパム判定の理由（点数と理由の種類）はコメントにひも付けて最長30日保存し、その後自動で削除します。理由にはコメント本文・IP アドレス・確認用のトークンは含みません。Cloudflare Turnstile を有効にしている場合は、確認のため Cloudflare にトークンを送ります（IP アドレスは送りません）。', 'wp-neco' ) . '</p>'
		);
	}

	/**
	 * Standard form: rate limit, then Turnstile.
	 */
	public static function form_gate(): void {
		self::$result                   = null;
		self::$verification_unavailable = false;
		if ( ! self::take() ) {
			wp_die(
				esc_html__( '短い時間にコメントが続いたため、受け付けを一時停止しています。数分後にもう一度送信してください。', 'wp-neco' ),
				esc_html__( 'しばらくお待ちください', 'wp-neco' ),
				array(
					'response'  => 429,
					'back_link' => true,
				)
			);
		}
		$settings = self::settings();
		if ( ! $settings['turnstile'] ) {
			return;
		}
		$token = isset( $_POST['cf-turnstile-response'] ) ? sanitize_text_field( wp_unslash( $_POST['cf-turnstile-response'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified by Turnstile; core handles the comment form.
		$check = self::siteverify( $token );
		if ( false === $check ) {
			wp_die(
				esc_html__( '確認（Turnstile）が完了していないか、期限が切れました。前のページに戻り、確認をやり直してから送信してください。', 'wp-neco' ),
				esc_html__( '確認が必要です', 'wp-neco' ),
				array(
					'response'  => 403,
					'back_link' => true,
				)
			);
		}
		if ( null === $check ) {
			self::$verification_unavailable = true;
		}
	}

	/**
	 * Turnstile Siteverify: true on success, false when invalid, null when the service fails.
	 *
	 * @param string $token Response token.
	 */
	private static function siteverify( string $token ): ?bool {
		if ( '' === $token ) {
			return false;
		}
		$secret = (string) Plugin::instance()->secrets()->get( 'antispam.turnstile' );
		if ( '' === $secret ) {
			return null;
		}
		$response = Plugin::instance()->http()->request(
			'anti-spam',
			'POST',
			self::SITEVERIFY,
			array(
				'timeout' => 8,
				'body'    => array(
					'secret'   => $secret,
					'response' => $token,
				),
			)
		);
		if ( is_wp_error( $response ) || 200 !== $response['status'] ) {
			return null;
		}
		$data = json_decode( $response['body'], true );
		if ( ! is_array( $data ) ) {
			return null;
		}
		$host = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
		return ! empty( $data['success'] ) && strtolower( (string) ( $data['hostname'] ?? '' ) ) === $host && 'comment' === ( $data['action'] ?? '' );
	}

	/**
	 * REST: rate limit for core comment creation only.
	 *
	 * @param mixed           $response Response so far.
	 * @param array           $handler  Route handler.
	 * @param WP_REST_Request $request  Request.
	 * @return mixed
	 */
	public static function rest_gate( $response, $handler, $request ) {
		unset( $handler );
		if ( null !== $response || ! $request instanceof WP_REST_Request || 'POST' !== $request->get_method() || '/wp/v2/comments' !== $request->get_route() ) {
			return $response;
		}
		if ( ! self::take() ) {
			return new WP_Error(
				'neco_comment_rate_limited',
				__( '短い時間にコメントが続いたため、受け付けを一時停止しています。数分後にもう一度送信してください。', 'wp-neco' ),
				array(
					'status'      => 429,
					'retry_after' => self::settings()['window'],
				)
			);
		}
		return $response;
	}

	/* ------------------------------------------------------------------ Scoring */

	/**
	 * Score the comment (both paths). Pingbacks, trackbacks and notes are left alone.
	 *
	 * @param array<string,mixed> $data Comment data.
	 * @return array<string,mixed>
	 */
	public static function score( array $data ): array {
		// A rejected comment never reaches comment_post; do not reuse its score in a batch.
		self::$result = null;
		$type         = (string) ( $data['comment_type'] ?? 'comment' );
		if ( ! in_array( $type, array( '', 'comment' ), true ) ) {
			return $data;
		}
		$s                              = self::settings();
		$score                          = 0;
		$hold                           = self::$verification_unavailable;
		$reasons                        = $hold ? array( 'turnstile-unavailable' ) : array();
		self::$verification_unavailable = false;
		$text                           = (string) ( $data['comment_content'] ?? '' );
		$is_form                        = ! wp_is_serving_rest_request();
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- read-only signals of the core comment form.
		if ( $is_form ) {
			if ( ! empty( $_POST['neco_hp'] ) ) {
				$score    += 5;
				$reasons[] = 'honeypot';
			}
			$ts = isset( $_POST['neco_ts'] ) ? sanitize_text_field( wp_unslash( $_POST['neco_ts'] ) ) : '';
			if ( preg_match( '/^(\d+)\.([a-f0-9]{24})$/', $ts, $m ) && hash_equals( self::sign( $m[1] ), $m[2] ) ) {
				if ( time() - (int) $m[1] < $s['minSeconds'] ) {
					$score    += 2;
					$reasons[] = 'too-fast';
				}
			} elseif ( '' !== $ts ) {
				$score    += 2;
				$reasons[] = 'bad-token';
			} else {
				// Missing (cached form without the field, or a bot): weak signal only.
				++$score;
				$reasons[] = 'no-token';
			}
		}
		// phpcs:enable
		$links = preg_match_all( '#https?://|www\.#i', $text . ' ' . (string) ( $data['comment_author_url'] ?? '' ) );
		if ( $links > $s['maxLinks'] ) {
			$score    += $links > $s['maxLinks'] * 2 + 1 ? 4 : 2;
			$reasons[] = 'links';
		}
		$words = 0;
		foreach ( $s['words'] as $word ) {
			if ( '' !== $word && false !== mb_stripos( $text . ' ' . (string) ( $data['comment_author'] ?? '' ), $word ) ) {
				++$words;
			}
		}
		if ( $words ) {
			$score    += min( 6, $words * 3 );
			$reasons[] = 'words';
		}
		$hash = self::DUPLICATE . md5( mb_strtolower( preg_replace( '/\s+/u', '', $text ) ) );
		if ( mb_strlen( $text ) >= 8 ) {
			if ( get_transient( $hash ) ) {
				$score    += 3;
				$reasons[] = 'duplicate';
			}
			set_transient( $hash, 1, 10 * MINUTE_IN_SECONDS );
		}
		self::$result = array(
			'score'   => $score,
			'reasons' => array_values( array_unique( $reasons ) ),
			'hold'    => $hold,
		);
		return $data;
	}

	/**
	 * Stricter result only: approve → hold → spam. Core's decisions are kept.
	 *
	 * @param int|string|WP_Error $approved Core's decision.
	 * @param array<string,mixed> $data     Comment data.
	 * @return int|string|WP_Error
	 */
	public static function decide( $approved, array $data ) {
		unset( $data );
		if ( null === self::$result || is_wp_error( $approved ) || in_array( $approved, array( 'spam', 'trash' ), true ) ) {
			return $approved;
		}
		$s = self::settings();
		if ( self::$result['score'] >= $s['spam'] ) {
			return 'spam';
		}
		if ( self::$result['hold'] || self::$result['score'] >= $s['hold'] ) {
			return 0;
		}
		return $approved;
	}

	/**
	 * Store the reason codes and score (no IP, token or text).
	 *
	 * @param int $comment_id Comment id.
	 */
	public static function remember( int $comment_id ): void {
		if ( null === self::$result || ( ! self::$result['reasons'] && ! self::$result['score'] ) ) {
			self::$result = null;
			return;
		}
		update_comment_meta(
			$comment_id,
			self::META,
			array(
				'score'   => (int) self::$result['score'],
				'reasons' => self::$result['reasons'],
				'at'      => time(),
			)
		);
		self::$result = null;
	}

	/* ------------------------------------------------------------------ Moderation */

	/**
	 * Column in the comments list.
	 *
	 * @param array<string,string> $columns Columns.
	 * @return array<string,string>
	 */
	public static function column( array $columns ): array {
		$columns['neco_spam'] = __( 'スパム判定', 'wp-neco' );
		return $columns;
	}

	/**
	 * Column value: reason codes in words.
	 *
	 * @param string $column     Column.
	 * @param int    $comment_id Comment id.
	 */
	public static function column_value( string $column, int $comment_id ): void {
		if ( 'neco_spam' !== $column ) {
			return;
		}
		$meta = get_comment_meta( $comment_id, self::META, true );
		if ( ! is_array( $meta ) || self::expired( $meta, $comment_id ) ) {
			// Expired reasons are no longer shown (removed by the daily cleanup).
			echo '—';
			return;
		}
		$labels = array(
			'honeypot'              => __( '隠し欄に入力', 'wp-neco' ),
			'too-fast'              => __( '入力が速すぎる', 'wp-neco' ),
			'bad-token'             => __( 'フォームの確認値が不正', 'wp-neco' ),
			'no-token'              => __( 'フォームの確認値なし', 'wp-neco' ),
			'links'                 => __( 'リンクが多い', 'wp-neco' ),
			'words'                 => __( '禁止語を含む', 'wp-neco' ),
			'duplicate'             => __( '同じ内容が続いた', 'wp-neco' ),
			'turnstile-unavailable' => __( '確認サービスに接続できず保留', 'wp-neco' ),
		);
		$words  = array_map( static fn( string $code ): string => $labels[ $code ] ?? $code, (array) ( $meta['reasons'] ?? array() ) );
		/* translators: 1: score, 2: reasons */
		echo esc_html( sprintf( __( '点数 %1$d：%2$s', 'wp-neco' ), (int) ( $meta['score'] ?? 0 ), implode( '、', $words ) ) );
	}
}
