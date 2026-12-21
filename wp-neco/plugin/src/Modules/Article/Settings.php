<?php
/**
 * 記事まわり settings (`neco_article`): the image used when a post has no featured image,
 * related posts and share buttons. Everything is off until it is switched on.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

use WPNeco\Core\Settings\Store;

defined( 'ABSPATH' ) || exit;

/**
 * Settings.
 */
final class Settings {

	public const OPTION = 'neco_article';

	/** Share services, in their default order. */
	public const SERVICES = array( 'x', 'facebook', 'hatena', 'line', 'copy' );

	/**
	 * Settings with defaults.
	 *
	 * @return array<string,mixed>
	 */
	public static function get(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean settings.
	 *
	 * @param array<string,mixed> $raw Raw.
	 * @return array{noImage:array{mode:string,image:int,firstImage:bool},related:array<string,mixed>,share:array<string,mixed>,views:array<string,mixed>,pr:array<string,mixed>,author:array<string,mixed>}
	 */
	public static function clean( array $raw ): array {
		$no      = is_array( $raw['noImage'] ?? null ) ? $raw['noImage'] : array();
		$related = is_array( $raw['related'] ?? null ) ? $raw['related'] : array();
		$share   = is_array( $raw['share'] ?? null ) ? $raw['share'] : array();
		$views   = is_array( $raw['views'] ?? null ) ? $raw['views'] : array();
		$pr      = is_array( $raw['pr'] ?? null ) ? $raw['pr'] : array();
		$author  = is_array( $raw['author'] ?? null ) ? $raw['author'] : array();
		$text    = static function ( $value, string $fallback, int $max = 60 ): string {
			$value = trim( sanitize_text_field( (string) $value ) );
			return mb_substr( '' !== $value ? $value : $fallback, 0, $max );
		};
		$enum    = static fn( $value, array $options, string $fallback ): string => in_array( $value, $options, true ) ? (string) $value : $fallback;
		$types   = static function ( $value ): array {
			if ( ! is_array( $value ) ) {
				return array( 'post' );
			}
			return array_values( array_unique( array_filter( array_map( 'sanitize_key', $value ) ) ) );
		};
		$services = array();
		foreach ( is_array( $share['services'] ?? null ) ? $share['services'] : self::SERVICES as $service ) {
			if ( in_array( $service, self::SERVICES, true ) && ! in_array( $service, $services, true ) ) {
				$services[] = $service;
			}
		}
		return array(
			'noImage' => array(
				'mode'       => $enum( $no['mode'] ?? '', array( 'none', 'builtin', 'custom' ), 'none' ),
				'image'      => max( 0, (int) ( $no['image'] ?? 0 ) ),
				'firstImage' => ! empty( $no['firstImage'] ),
			),
			'related' => array(
				'auto'          => ! empty( $related['auto'] ),
				'postTypes'     => isset( $related['postTypes'] ) ? $types( $related['postTypes'] ) : array( 'post' ),
				'title'         => $text( $related['title'] ?? '', __( '関連記事', 'wp-neco' ) ),
				'by'            => $enum( $related['by'] ?? '', array( 'both', 'category', 'tag' ), 'both' ),
				'count'         => max( 1, min( 12, (int) ( $related['count'] ?? 6 ) ) ),
				'columns'       => max( 1, min( 6, (int) ( $related['columns'] ?? 3 ) ) ),
				'columnsMobile' => max( 1, min( 3, (int) ( $related['columnsMobile'] ?? 1 ) ) ),
				'fill'          => array_key_exists( 'fill', $related ) ? (bool) $related['fill'] : true,
				'showDate'      => array_key_exists( 'showDate', $related ) ? (bool) $related['showDate'] : true,
				'showExcerpt'   => ! empty( $related['showExcerpt'] ),
			),
			'share'   => array(
				'auto'      => ! empty( $share['auto'] ),
				'postTypes' => isset( $share['postTypes'] ) ? $types( $share['postTypes'] ) : array( 'post' ),
				'position'  => $enum( $share['position'] ?? '', array( 'bottom', 'top', 'both' ), 'bottom' ),
				'services'  => $services,
				'style'     => $enum( $share['style'] ?? '', array( 'color', 'outline', 'icon' ), 'color' ),
				'title'     => mb_substr( trim( sanitize_text_field( (string) ( $share['title'] ?? __( 'この記事をシェアする', 'wp-neco' ) ) ) ), 0, 60 ),
			),
			'views'   => array(
				'enabled'   => ! empty( $views['enabled'] ),
				'postTypes' => isset( $views['postTypes'] ) ? $types( $views['postTypes'] ) : array( 'post' ),
				'column'    => array_key_exists( 'column', $views ) ? (bool) $views['column'] : true,
			),
			'pr'      => array(
				'mode'      => $enum( $pr['mode'] ?? '', array( 'off', 'all', 'chosen' ), 'off' ),
				'postTypes' => isset( $pr['postTypes'] ) ? $types( $pr['postTypes'] ) : array( 'post' ),
				'label'     => mb_substr( trim( sanitize_text_field( (string) ( $pr['label'] ?? __( 'PR', 'wp-neco' ) ) ) ), 0, 20 ),
				'text'      => $text( $pr['text'] ?? '', __( '当ページのリンクには広告が含まれています。', 'wp-neco' ), 200 ),
				'style'     => $enum( $pr['style'] ?? '', array( 'box', 'line', 'small' ), 'box' ),
			),
			'author'  => array(
				'auto'      => ! empty( $author['auto'] ),
				'postTypes' => isset( $author['postTypes'] ) ? $types( $author['postTypes'] ) : array( 'post' ),
				'title'     => mb_substr( trim( sanitize_text_field( (string) ( $author['title'] ?? __( 'この記事を書いた人', 'wp-neco' ) ) ) ), 0, 60 ),
				'showBio'   => array_key_exists( 'showBio', $author ) ? (bool) $author['showBio'] : true,
				'showSns'   => array_key_exists( 'showSns', $author ) ? (bool) $author['showSns'] : true,
				'showPosts' => array_key_exists( 'showPosts', $author ) ? (bool) $author['showPosts'] : true,
			),
		);
	}

	/**
	 * Whether a page turned a feature off (`_neco_page` → `article`).
	 *
	 * @param int    $post_id Post.
	 * @param string $key     noRelated | noShare | pr | noPr | noAuthor.
	 */
	public static function page_off( int $post_id, string $key ): bool {
		$meta = get_post_meta( $post_id, Store::PAGE_META, true );
		return is_array( $meta ) && ! empty( $meta['article'][ $key ] );
	}

	/**
	 * Whether automatic output applies to the content being filtered: the main post of a
	 * single page of one of the chosen types (not excerpts, feeds, or other posts' content).
	 *
	 * @param string[] $types Post types.
	 */
	public static function main_content( array $types ): bool {
		if ( ! $types || is_admin() || is_feed() || doing_filter( 'get_the_excerpt' ) || doing_action( 'wp_head' ) || ! is_singular( $types ) || is_front_page() ) {
			return false;
		}
		$id = (int) get_the_ID();
		return $id && get_queried_object_id() === $id && ! post_password_required( $id );
	}
}
