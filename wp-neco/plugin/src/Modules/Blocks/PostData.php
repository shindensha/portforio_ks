<?php
/**
 * Post data for WP-NECO 動的データ (neco/dynamic-field) and the Block Bindings source
 * "neco/post-data" (design §7.3.1: Block Bindings first). Only public data is exposed:
 * protected meta (leading "_") and posts the visitor cannot read return "".
 *
 * Binding example (paragraph): {"metadata":{"bindings":{"content":{"source":"neco/post-data","args":{"field":"modified","format":"Y.m.d"}}}}}
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Field values of a post.
 */
final class PostData {

	public const FIELDS = array( 'title', 'date', 'modified', 'author', 'excerpt', 'categories', 'tags', 'comments', 'reading', 'words', 'meta', 'permalink' );

	/**
	 * Register the Block Bindings source.
	 */
	public static function register_source(): void {
		if ( ! function_exists( 'register_block_bindings_source' ) ) {
			return;
		}
		register_block_bindings_source(
			'neco/post-data',
			array(
				'label'              => __( 'WP-NECO 投稿データ', 'wp-neco' ),
				'get_value_callback' => static function ( array $args, $block ): ?string {
					$post_id = (int) ( $block->context['postId'] ?? get_the_ID() );
					$value   = self::value( $post_id, (string) ( $args['field'] ?? 'title' ), (string) ( $args['key'] ?? '' ), (string) ( $args['format'] ?? '' ) );
					return '' === $value ? null : $value;
				},
				'uses_context'       => array( 'postId', 'postType' ),
			)
		);
	}

	/**
	 * Value of a field ("" when unavailable).
	 *
	 * @param int    $post_id Post id.
	 * @param string $field   Field.
	 * @param string $key     Meta key (field "meta").
	 * @param string $format  Date format, or "number" for meta numbers.
	 */
	public static function value( int $post_id, string $field, string $key = '', string $format = '' ): string {
		$post = get_post( $post_id );
		if ( ! $post || ! in_array( $field, self::FIELDS, true ) ) {
			return '';
		}
		if ( 'publish' !== $post->post_status && ! current_user_can( 'read_post', $post_id ) ) {
			return '';
		}
		if ( post_password_required( $post ) && in_array( $field, array( 'excerpt', 'meta', 'words', 'reading' ), true ) ) {
			return '';
		}
		$format = sanitize_text_field( $format );
		switch ( $field ) {
			case 'title':
				return wp_strip_all_tags( get_the_title( $post ) );
			case 'date':
				return (string) get_the_date( '' !== $format ? $format : '', $post );
			case 'modified':
				return (string) get_the_modified_date( '' !== $format ? $format : '', $post );
			case 'author':
				return (string) get_the_author_meta( 'display_name', (int) $post->post_author );
			case 'excerpt':
				return wp_strip_all_tags( get_the_excerpt( $post ) );
			case 'categories':
			case 'tags':
				$terms = get_the_terms( $post, 'categories' === $field ? 'category' : 'post_tag' );
				return is_array( $terms ) ? implode( '、', wp_list_pluck( $terms, 'name' ) ) : '';
			case 'comments':
				return (string) get_comments_number( $post );
			case 'words':
				return number_format_i18n( mb_strlen( preg_replace( '/\s+/u', '', wp_strip_all_tags( strip_shortcodes( $post->post_content ) ) ) ) );
			case 'reading':
				// About 500 Japanese characters per minute.
				return (string) max( 1, (int) ceil( mb_strlen( preg_replace( '/\s+/u', '', wp_strip_all_tags( strip_shortcodes( $post->post_content ) ) ) ) / 500 ) );
			case 'permalink':
				return (string) get_permalink( $post );
			default: // meta.
				$key = sanitize_key( $key );
				if ( '' === $key || is_protected_meta( $key, 'post' ) ) {
					return '';
				}
				$value = get_post_meta( $post_id, $key, true );
				if ( ! is_scalar( $value ) ) {
					return '';
				}
				$value = wp_strip_all_tags( (string) $value );
				return 'number' === $format && is_numeric( $value ) ? number_format_i18n( (float) $value ) : $value;
		}
	}
}
