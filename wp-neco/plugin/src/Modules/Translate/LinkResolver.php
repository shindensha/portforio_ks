<?php
/**
 * Internal links in a translation point to the translation of the linked page (design §7.5.6
 * step 4, I18N-03). Links to pages without a translation yet are kept and remembered; they are
 * rewritten when that translation is created.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\I18n\Languages;

defined( 'ABSPATH' ) || exit;

/**
 * Rewrites internal links of translated content.
 */
final class LinkResolver {

	public const PENDING_META = '_neco_tr_pending_links';

	/**
	 * Content with internal links resolved for a language; the unresolved target post ids.
	 *
	 * @param string $content Content.
	 * @param string $lang    Target language slug.
	 * @return array{0:string,1:int[]}
	 */
	public static function resolve( string $content, string $lang ): array {
		$home    = untrailingslashit( home_url() );
		$pending = array();
		$out     = preg_replace_callback(
			'/href=("|\')(' . preg_quote( $home, '/' ) . '[^"\']*)\1/i',
			static function ( array $m ) use ( $lang, &$pending ): string {
				$url  = html_entity_decode( $m[2] );
				$post = url_to_postid( $url );
				if ( ! $post ) {
					return $m[0];
				}
				$translations = Languages::translations( $post );
				if ( empty( $translations[ $lang ] ) ) {
					$pending[] = $post;
					return $m[0];
				}
				$fragment = (string) wp_parse_url( $url, PHP_URL_FRAGMENT );
				$target   = (string) get_permalink( $translations[ $lang ] ) . ( '' !== $fragment ? '#' . $fragment : '' );
				return 'href=' . $m[1] . esc_url( $target ) . $m[1];
			},
			$content
		);
		return array( is_string( $out ) ? $out : $content, array_values( array_unique( $pending ) ) );
	}

	/**
	 * A translation was created or updated: posts of the same language that link to its source
	 * get their links rewritten.
	 *
	 * @param int $post_id Saved translation.
	 */
	public static function settle( int $post_id ): void {
		$lang = Languages::of_post( $post_id );
		if ( '' === $lang ) {
			return;
		}
		$sources = array_values( array_diff( Languages::translations( $post_id ), array( $post_id ) ) );
		if ( ! $sources ) {
			return;
		}
		$waiting = get_posts(
			array(
				'post_type'      => 'any',
				'post_status'    => 'any',
				'posts_per_page' => 50,
				'meta_key'       => self::PENDING_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- small set of drafts.
				'fields'         => 'ids',
			)
		);
		foreach ( $waiting as $id ) {
			$targets = array_map( 'intval', (array) get_post_meta( $id, self::PENDING_META, true ) );
			if ( ! array_intersect( $targets, $sources ) || Languages::of_post( $id ) !== $lang ) {
				continue;
			}
			[ $content, $left ] = self::resolve( (string) get_post_field( 'post_content', $id ), $lang );
			remove_action( 'save_post', array( Module::class, 'on_save' ), 20 );
			wp_update_post(
				array(
					'ID'           => $id,
					'post_content' => wp_slash( $content ),
				)
			);
			add_action( 'save_post', array( Module::class, 'on_save' ), 20, 2 );
			if ( $left ) {
				update_post_meta( $id, self::PENDING_META, $left );
			} else {
				delete_post_meta( $id, self::PENDING_META );
			}
		}
	}
}
