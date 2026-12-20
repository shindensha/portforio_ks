<?php
/**
 * Ad store (design §7.9): private post type `neco_ad`. All settings of an ad are kept as JSON in
 * post_content so every change is a revision (変更履歴). Only `neco_manage_ads` (administrators
 * with unfiltered_html; super admins on multisite) can create, change or delete ads; placing an
 * ad (choosing its id in the ad-slot block) needs `neco_place_ads`.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

use WPNeco\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Ads.
 */
final class Ads {

	public const POST_TYPE = 'neco_ad';
	public const TYPES     = array( 'adsense', 'html' );
	public const DEVICES   = array( 'all', 'desktop', 'mobile' );
	public const LABELS    = array( 'ad', 'pr', 'none' );

	/**
	 * Publisher ids whose AdSense library is already on the page.
	 *
	 * @var array<string,bool>
	 */
	private static array $library = array();

	/**
	 * The AdSense library for a publisher is already on the page (auto ads loaded it).
	 *
	 * @param string $client Publisher id.
	 */
	public static function library_loaded( string $client ): void {
		self::$library[ $client ] = true;
	}

	/**
	 * Register the post type and capability mapping.
	 */
	public static function register(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'label'           => __( 'WP-NECO 広告', 'wp-neco' ),
				'public'          => false,
				'show_ui'         => false,
				'show_in_rest'    => false,
				'rewrite'         => false,
				'query_var'       => false,
				'supports'        => array( 'title', 'editor', 'revisions', 'author' ),
				'capability_type' => array( 'neco_ad', 'neco_ads' ),
				'map_meta_cap'    => false,
			)
		);
		add_filter( 'map_meta_cap', array( self::class, 'map_meta_cap' ), 10, 3 );
	}

	/**
	 * Every capability of the ad post type requires `neco_manage_ads`.
	 *
	 * @param string[] $caps Primitive caps.
	 * @param string   $cap  Requested cap.
	 * @param int      $user_id User being checked.
	 * @return string[]
	 */
	public static function map_meta_cap( array $caps, string $cap, int $user_id ): array {
		if ( preg_match( '/^(edit|read|delete|publish)_(others_|private_|published_)?neco_ads?$/', $cap ) || 'create_neco_ads' === $cap ) {
			// Primitive caps are not mapped recursively by WP_User::has_cap().
			return array_merge( array( 'neco_manage_ads' ), map_meta_cap( 'unfiltered_html', $user_id ) );
		}
		return $caps;
	}

	/**
	 * Settings of an ad with defaults.
	 *
	 * @param \WP_Post|int $post Ad post.
	 * @return array{id:int,name:string,enabled:bool,type:string,code:string,client:string,slot:string,format:string,devices:string,label:string,minHeight:int}|null
	 */
	public static function get( $post ): ?array {
		$post = get_post( $post );
		if ( ! $post || self::POST_TYPE !== $post->post_type || 'trash' === $post->post_status ) {
			return null;
		}
		$data = json_decode( (string) $post->post_content, true );
		$data = is_array( $data ) ? $data : array();
		return array(
			'id'        => (int) $post->ID,
			'name'      => (string) $post->post_title,
			'enabled'   => 'publish' === $post->post_status,
			'type'      => in_array( $data['type'] ?? '', self::TYPES, true ) ? (string) $data['type'] : 'html',
			'code'      => (string) ( $data['code'] ?? '' ),
			'client'    => preg_match( '/^ca-pub-\d{6,20}$/', (string) ( $data['client'] ?? '' ) ) ? (string) $data['client'] : '',
			'slot'      => preg_match( '/^\d{4,20}$/', (string) ( $data['slot'] ?? '' ) ) ? (string) $data['slot'] : '',
			'format'    => in_array( $data['format'] ?? 'auto', array( 'auto', 'fluid', 'rectangle', 'horizontal', 'vertical' ), true ) ? (string) ( $data['format'] ?? 'auto' ) : 'auto',
			'devices'   => in_array( $data['devices'] ?? 'all', self::DEVICES, true ) ? (string) ( $data['devices'] ?? 'all' ) : 'all',
			'label'     => in_array( $data['label'] ?? 'ad', self::LABELS, true ) ? (string) ( $data['label'] ?? 'ad' ) : 'ad',
			'minHeight' => max( 0, min( 1000, (int) ( $data['minHeight'] ?? 0 ) ) ),
		);
	}

	/**
	 * All ads (newest first).
	 *
	 * @param bool $enabled_only Only enabled ads.
	 * @return array<int,array<string,mixed>>
	 */
	public static function all( bool $enabled_only = false ): array {
		$posts = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => $enabled_only ? 'publish' : array( 'publish', 'draft' ),
				'posts_per_page' => 200, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- bounded admin list.
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);
		return array_values( array_filter( array_map( array( self::class, 'get' ), $posts ) ) );
	}

	/**
	 * Create or update an ad (caller checks `neco_manage_ads` and the nonce).
	 *
	 * @param int                 $id   Ad id (0 = new).
	 * @param array<string,mixed> $raw  Input.
	 * @return int|\WP_Error Ad id.
	 */
	public static function save( int $id, array $raw ) {
		$name = sanitize_text_field( (string) ( $raw['name'] ?? '' ) );
		if ( '' === $name ) {
			return new \WP_Error( 'neco_ad_name', __( '広告の名前を入力してください。', 'wp-neco' ) );
		}
		$type = in_array( $raw['type'] ?? '', self::TYPES, true ) ? (string) $raw['type'] : 'html';
		$data = array(
			'type'      => $type,
			// Code is stored as entered: only users with unfiltered_html can reach this.
			'code'      => 'html' === $type ? (string) ( $raw['code'] ?? '' ) : '',
			'client'    => sanitize_text_field( (string) ( $raw['client'] ?? '' ) ),
			'slot'      => sanitize_text_field( (string) ( $raw['slot'] ?? '' ) ),
			'format'    => sanitize_key( (string) ( $raw['format'] ?? 'auto' ) ),
			'devices'   => sanitize_key( (string) ( $raw['devices'] ?? 'all' ) ),
			'label'     => sanitize_key( (string) ( $raw['label'] ?? 'ad' ) ),
			'minHeight' => (int) ( $raw['minHeight'] ?? 0 ),
		);
		if ( 'adsense' === $type && ( ! preg_match( '/^ca-pub-\d{6,20}$/', $data['client'] ) || ! preg_match( '/^\d{4,20}$/', $data['slot'] ) ) ) {
			return new \WP_Error( 'neco_ad_adsense', __( 'AdSense のパブリッシャー ID（ca-pub-…）と広告ユニット ID（数字）を確認してください。', 'wp-neco' ) );
		}
		$post = array(
			'post_type'    => self::POST_TYPE,
			'post_title'   => $name,
			'post_status'  => empty( $raw['enabled'] ) ? 'draft' : 'publish',
			'post_content' => wp_slash( (string) wp_json_encode( $data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) ),
		);
		// Ad code is not filtered (kses would break it); the capability check above protects it.
		kses_remove_filters();
		if ( $id ) {
			$post['ID'] = $id;
			$result     = wp_update_post( $post, true );
		} else {
			$result = wp_insert_post( $post, true );
		}
		kses_init_filters();
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		Plugin::instance()->logger()->log(
			$id ? 'ads.update' : 'ads.create',
			array(
				'ad'      => (int) $result,
				'enabled' => ! empty( $raw['enabled'] ),
				'hash'    => substr( hash( 'sha256', (string) $post['post_content'] ), 0, 16 ),
			)
		);
		return (int) $result;
	}

	/**
	 * Delete an ad (immediately removed from public pages).
	 *
	 * @param int $id Ad id.
	 */
	public static function delete( int $id ): void {
		$ad = self::get( $id );
		if ( ! $ad ) {
			return;
		}
		wp_delete_post( $id, true );
		Plugin::instance()->logger()->log( 'ads.delete', array( 'ad' => $id ) );
	}

	/**
	 * Public markup of an ad, or "" when it is disabled or missing.
	 *
	 * @param int  $id   Ad id.
	 * @param bool $auto Inserted automatically.
	 */
	public static function markup( int $id, bool $auto = false ): string {
		$ad = self::get( $id );
		if ( ! $ad || ! $ad['enabled'] ) {
			return '';
		}
		if ( is_admin() || is_preview() || wp_is_serving_rest_request() ) {
			return '<div class="neco-ad-slot__placeholder">' . esc_html( $ad['name'] ) . '</div>';
		}
		if ( 'adsense' === $ad['type'] ) {
			if ( '' === $ad['client'] || '' === $ad['slot'] ) {
				return '';
			}
			$code = '';
			if ( empty( self::$library[ $ad['client'] ] ) ) {
				self::$library[ $ad['client'] ] = true;
				$code                          .= '<script async src="' . esc_url( 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' . $ad['client'] ) . '" crossorigin="anonymous"></script>'; // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedScript -- AdSense requires this tag in place.
			}
			$code .= sprintf(
				'<ins class="adsbygoogle" style="display:block" data-ad-client="%1$s" data-ad-slot="%2$s" data-ad-format="%3$s" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script>',
				esc_attr( $ad['client'] ),
				esc_attr( $ad['slot'] ),
				esc_attr( $ad['format'] )
			);
		} else {
			$code = $ad['code'];
			if ( '' === trim( $code ) ) {
				return '';
			}
		}
		$labels = array(
			'ad' => __( '広告', 'wp-neco' ),
			'pr' => 'PR',
		);
		return sprintf(
			'<div class="neco-ad is-device-%1$s%2$s" data-ad="%3$d"%4$s>%5$s%6$s</div>',
			esc_attr( $ad['devices'] ),
			$auto ? ' is-auto' : '',
			$ad['id'],
			$ad['minHeight'] ? ' style="min-height:' . (int) $ad['minHeight'] . 'px"' : '',
			isset( $labels[ $ad['label'] ] ) ? '<span class="neco-ad__label">' . esc_html( $labels[ $ad['label'] ] ) . '</span>' : '',
			$code
		);
	}
}
