<?php
/**
 * Posts without a featured image: use the first image of the content, a chosen image, or the
 * bundled 「NO IMAGE」 picture. Only on the public site (the editor, admin screens and the REST
 * API keep showing the real featured image). On a post's own page the fallback is not shown at
 * the top of the post; it is still used for cards, lists, related posts and the SNS image.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

defined( 'ABSPATH' ) || exit;

/**
 * Featured image fallback.
 */
final class Thumbnail {

	public const BUILTIN = 'data/noimage.svg';

	/** @var array<int,int> First image per post. */
	private static array $first = array();

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'post_thumbnail_id', array( self::class, 'thumbnail_id' ), 10, 2 );
		add_filter( 'post_thumbnail_html', array( self::class, 'html' ), 10, 5 );
	}

	/**
	 * Whether the fallback may be used in this request.
	 */
	public static function active(): bool {
		if ( is_admin() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || wp_doing_ajax() ) {
			return false;
		}
		$s = Settings::get()['noImage'];
		return $s['firstImage'] || 'none' !== $s['mode'];
	}

	/**
	 * The stored featured image id (without filters).
	 *
	 * @param int $post_id Post.
	 */
	private static function own( int $post_id ): int {
		return (int) get_post_meta( $post_id, '_thumbnail_id', true );
	}

	/**
	 * The first image of a post's content (an image from the media library).
	 *
	 * @param string $content Content.
	 */
	public static function first_image( string $content ): int {
		$found = array();
		if ( preg_match( '/<!--\s+wp:(?:image|neco\/[a-z-]+)\s+(\{[^>]*?"id":\s*(\d+)[^>]*?\})\s+\/?-->/', $content, $block, PREG_OFFSET_CAPTURE ) ) {
			$found[ $block[0][1] ] = (int) $block[2][0];
		}
		if ( preg_match( '/<img\b[^>]*\bclass=(["\'])[^"\']*\bwp-image-(\d+)\b/i', $content, $img, PREG_OFFSET_CAPTURE ) ) {
			$found[ $img[0][1] ] = (int) $img[2][0];
		}
		if ( ! $found ) {
			return 0;
		}
		ksort( $found );
		foreach ( $found as $id ) {
			if ( $id > 0 && wp_attachment_is_image( $id ) ) {
				return $id;
			}
		}
		return 0;
	}

	/**
	 * `post_thumbnail_id`: the first image or the chosen 「NO IMAGE」 image.
	 *
	 * @param int|false        $id   Featured image id.
	 * @param \WP_Post|int|null $post Post.
	 * @return int|false
	 */
	public static function thumbnail_id( $id, $post = null ) {
		if ( $id || ! self::active() ) {
			return $id;
		}
		$post = get_post( $post );
		if ( ! $post instanceof \WP_Post || 'attachment' === $post->post_type ) {
			return $id;
		}
		$s = Settings::get()['noImage'];
		if ( $s['firstImage'] ) {
			if ( ! isset( self::$first[ $post->ID ] ) ) {
				self::$first[ $post->ID ] = self::first_image( (string) $post->post_content );
			}
			if ( self::$first[ $post->ID ] ) {
				return self::$first[ $post->ID ];
			}
		}
		if ( 'custom' === $s['mode'] && $s['image'] && wp_attachment_is_image( $s['image'] ) ) {
			return $s['image'];
		}
		return $id;
	}

	/**
	 * `post_thumbnail_html`: the bundled picture, and no fallback at the top of the post's own page.
	 *
	 * @param string       $html    HTML.
	 * @param int          $post_id Post.
	 * @param int|false    $image   Image id.
	 * @param string|int[] $size    Size.
	 * @param string|array $attr    Attributes.
	 */
	public static function html( $html, $post_id = 0, $image = 0, $size = 'post-thumbnail', $attr = '' ): string {
		$html    = (string) $html;
		$post_id = (int) $post_id;
		if ( ! self::active() || ! $post_id || self::own( $post_id ) ) {
			return $html;
		}
		if ( is_singular() && get_queried_object_id() === $post_id ) {
			return '';
		}
		if ( '' !== $html || 'builtin' !== Settings::get()['noImage']['mode'] || 'attachment' === get_post_type( $post_id ) ) {
			return $html;
		}
		return self::builtin_html( $size, $attr );
	}

	/**
	 * The bundled 「NO IMAGE」 picture.
	 *
	 * @param string|int[] $size Size.
	 * @param string|array $attr Attributes.
	 */
	public static function builtin_html( $size = 'post-thumbnail', $attr = '' ): string {
		$name  = is_array( $size ) ? implode( 'x', array_map( 'intval', $size ) ) : (string) $size;
		$attr  = wp_parse_args( $attr );
		$class = 'attachment-' . $name . ' size-' . $name . ' wp-post-image neco-noimage';
		if ( ! empty( $attr['class'] ) ) {
			$class .= ' ' . $attr['class'];
		}
		$out = array(
			'src'      => (string) apply_filters( 'neco_noimage_url', NECO_URL . self::BUILTIN ),
			'class'    => trim( $class ),
			'alt'      => (string) ( $attr['alt'] ?? '' ),
			'width'    => '1200',
			'height'   => '675',
			'loading'  => (string) ( $attr['loading'] ?? 'lazy' ),
			'decoding' => 'async',
		);
		if ( ! empty( $attr['style'] ) ) {
			$out['style'] = (string) $attr['style'];
		}
		$html = '<img';
		foreach ( $out as $name => $value ) {
			$html .= ' ' . $name . '="' . ( 'src' === $name ? esc_url( $value ) : esc_attr( $value ) ) . '"';
		}
		return $html . '>';
	}
}
