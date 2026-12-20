<?php
/**
 * SEO・計測 settings: the site-wide choices (option `neco_seo`), the inserted code (option
 * `neco_code_insert`) and each page's own choices (`_neco_page` → `seo`).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Seo;

use WPNeco\Core\Settings\Store;

defined( 'ABSPATH' ) || exit;

/**
 * Settings.
 */
final class Settings {

	public const OPTION      = 'neco_seo';
	public const CODE_OPTION = 'neco_code_insert';

	/** Archives that can be kept out of search results. */
	public const NOINDEX = array( 'date', 'author', 'tag', 'paged', 'attachment' );

	/** Places code can be inserted, in page order. */
	public const CODE_PLACES = array( 'analytics', 'head', 'bodyOpen', 'footer' );

	public const DEVICES = array( 'all', 'pc', 'mobile' );

	/**
	 * Site-wide SEO settings with defaults.
	 *
	 * @return array{meta:bool,ogp:bool,schema:bool,breadcrumbs:bool,homeDescription:string,ogImage:int,twitterCard:string,twitterSite:string,orgType:string,orgName:string,logo:int,noindex:string[]}
	 */
	public static function get(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean settings (also used when saving).
	 *
	 * @param array<string,mixed> $raw Raw values.
	 * @return array{meta:bool,ogp:bool,schema:bool,breadcrumbs:bool,homeDescription:string,ogImage:int,twitterCard:string,twitterSite:string,orgType:string,orgName:string,logo:int,noindex:string[]}
	 */
	public static function clean( array $raw ): array {
		$flag = static fn( string $key ): bool => array_key_exists( $key, $raw ) ? (bool) $raw[ $key ] : true;
		$site = ltrim( trim( sanitize_text_field( (string) ( $raw['twitterSite'] ?? '' ) ) ), '@' );
		return array(
			'meta'            => $flag( 'meta' ),
			'ogp'             => $flag( 'ogp' ),
			'schema'          => $flag( 'schema' ),
			'breadcrumbs'     => $flag( 'breadcrumbs' ),
			'homeDescription' => mb_substr( trim( (string) preg_replace( '/\s+/u', ' ', sanitize_textarea_field( (string) ( $raw['homeDescription'] ?? '' ) ) ) ), 0, 400 ),
			'ogImage'         => absint( $raw['ogImage'] ?? 0 ),
			'twitterCard'     => 'summary' === ( $raw['twitterCard'] ?? '' ) ? 'summary' : 'summary_large_image',
			'twitterSite'     => preg_match( '/^[A-Za-z0-9_]{1,15}$/', $site ) ? $site : '',
			'orgType'         => 'Person' === ( $raw['orgType'] ?? '' ) ? 'Person' : 'Organization',
			'orgName'         => mb_substr( trim( sanitize_text_field( (string) ( $raw['orgName'] ?? '' ) ) ), 0, 200 ),
			'logo'            => absint( $raw['logo'] ?? 0 ),
			'noindex'         => array_values( array_intersect( self::NOINDEX, array_map( 'strval', (array) ( $raw['noindex'] ?? array() ) ) ) ),
		);
	}

	/**
	 * Inserted code with defaults. Code is kept exactly as entered (only `neco_insert_code`, which
	 * requires unfiltered_html, can save it).
	 *
	 * @return array{excludeAdmins:bool,places:array<string,array{code:string,device:string}>}
	 */
	public static function code(): array {
		$raw = get_option( self::CODE_OPTION, array() );
		return self::code_clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean inserted code settings (the code itself is kept as entered).
	 *
	 * @param array<string,mixed> $raw Raw settings.
	 * @return array{excludeAdmins:bool,places:array<string,array{code:string,device:string}>}
	 */
	public static function code_clean( array $raw ): array {
		$out = array(
			'excludeAdmins' => array_key_exists( 'excludeAdmins', $raw ) ? (bool) $raw['excludeAdmins'] : true,
			'places'        => array(),
		);
		foreach ( self::CODE_PLACES as $place ) {
			$item                    = isset( $raw['places'][ $place ] ) && is_array( $raw['places'][ $place ] ) ? $raw['places'][ $place ] : array();
			$out['places'][ $place ] = array(
				'code'   => trim( (string) ( $item['code'] ?? '' ) ),
				'device' => in_array( $item['device'] ?? 'all', self::DEVICES, true ) ? (string) ( $item['device'] ?? 'all' ) : 'all',
			);
		}
		return $out;
	}

	/**
	 * A page's own SEO choices (`_neco_page` → `seo`).
	 *
	 * @param int $post_id Post id.
	 * @return array{title:string,description:string,noindex:bool,ogImage:int}
	 */
	public static function page( int $post_id ): array {
		$meta = $post_id ? get_post_meta( $post_id, Store::PAGE_META, true ) : array();
		$seo  = is_array( $meta ) && isset( $meta['seo'] ) && is_array( $meta['seo'] ) ? $meta['seo'] : array();
		return array(
			'title'       => (string) ( $seo['title'] ?? '' ),
			'description' => (string) ( $seo['description'] ?? '' ),
			'noindex'     => ! empty( $seo['noindex'] ),
			'ogImage'     => absint( $seo['ogImage'] ?? 0 ),
		);
	}

	/**
	 * Name of an active SEO plugin that already writes these tags, or ''. While one is active the
	 * module leaves meta, OGP and structured data to it (code insertion still works).
	 */
	public static function other_plugin(): string {
		$known = array(
			'WPSEO_VERSION'              => 'Yoast SEO',
			'RANK_MATH_VERSION'          => 'Rank Math',
			'AIOSEO_VERSION'             => 'All in One SEO',
			'SEOPRESS_VERSION'           => 'SEOPress',
			'THE_SEO_FRAMEWORK_VERSION'  => 'The SEO Framework',
			'SLIM_SEO_VER'               => 'Slim SEO',
			'SQ_VERSION'                 => 'Squirrly SEO',
		);
		foreach ( $known as $constant => $name ) {
			if ( defined( $constant ) ) {
				return $name;
			}
		}
		return (string) apply_filters( 'neco_seo_other_plugin', '' );
	}
}
