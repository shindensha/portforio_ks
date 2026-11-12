<?php
/**
 * Language data for WP-NECO (design §7.5.1, §7.5.9): an adapter over the multilingual plugin.
 * Initial implementation: Polylang (D-10). Without it there is a single language.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\I18n;

defined( 'ABSPATH' ) || exit;

/**
 * Languages of the site and of the current page.
 */
final class Languages {

	/**
	 * Whether a multilingual plugin WP-NECO supports is active.
	 */
	public static function available(): bool {
		return function_exists( 'pll_languages_list' ) && function_exists( 'pll_the_languages' );
	}

	/**
	 * Languages for a switcher on the current page.
	 *
	 * @param bool $hide_untranslated Leave out languages without a translation of this page.
	 * @return array<int,array{slug:string,name:string,locale:string,url:string,current:bool,translated:bool}>
	 */
	public static function for_current_page( bool $hide_untranslated = false ): array {
		if ( ! self::available() ) {
			return array();
		}
		$raw = pll_the_languages(
			array(
				'raw'                    => 1,
				'hide_if_empty'          => 0,
				'hide_if_no_translation' => $hide_untranslated ? 1 : 0,
			)
		);
		$out = array();
		foreach ( is_array( $raw ) ? $raw : array() as $language ) {
			if ( ! is_array( $language ) || empty( $language['slug'] ) ) {
				continue;
			}
			$out[] = array(
				'slug'       => (string) $language['slug'],
				'name'       => (string) ( $language['name'] ?? $language['slug'] ),
				'locale'     => (string) ( $language['locale'] ?? '' ),
				'url'        => (string) ( $language['url'] ?? '' ),
				'current'    => ! empty( $language['current_lang'] ),
				'translated' => empty( $language['no_translation'] ),
			);
		}
		return $out;
	}

	/**
	 * Language slugs of the site.
	 *
	 * @return string[]
	 */
	public static function slugs(): array {
		return self::available() ? array_map( 'strval', (array) pll_languages_list( array( 'fields' => 'slug' ) ) ) : array();
	}

	/**
	 * Language slug of a post ('' when unknown).
	 *
	 * @param int $post_id Post id.
	 */
	public static function of_post( int $post_id ): string {
		return function_exists( 'pll_get_post_language' ) ? (string) pll_get_post_language( $post_id, 'slug' ) : '';
	}

	/**
	 * Translations of a post: language slug => post id.
	 *
	 * @param int $post_id Post id.
	 * @return array<string,int>
	 */
	public static function translations( int $post_id ): array {
		return function_exists( 'pll_get_post_translations' ) ? array_map( 'intval', (array) pll_get_post_translations( $post_id ) ) : array();
	}

	/**
	 * Default language slug.
	 */
	public static function default_language(): string {
		return function_exists( 'pll_default_language' ) ? (string) pll_default_language( 'slug' ) : '';
	}
}
