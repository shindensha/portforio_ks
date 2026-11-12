<?php
/**
 * Language-specific navigation (design §7.8.5 "言語別ナビ"): a Navigation block can name a
 * navigation menu per Polylang language (attribute necoLanguageRefs: slug => wp_navigation id).
 * On public pages the menu of the current language replaces the default one.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

defined( 'ABSPATH' ) || exit;

/**
 * Language navigation.
 */
final class LanguageNav {

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'register_block_type_args', array( self::class, 'attribute' ), 10, 2 );
		add_filter( 'render_block_data', array( self::class, 'swap' ), 6 );
	}

	/**
	 * Declare necoLanguageRefs on core/navigation.
	 *
	 * @param array<string,mixed> $args Block type args.
	 * @param string              $name Block name.
	 * @return array<string,mixed>
	 */
	public static function attribute( array $args, string $name ): array {
		if ( 'core/navigation' === $name ) {
			$args['attributes']['necoLanguageRefs'] = array(
				'type'    => 'object',
				'default' => array(),
			);
		}
		return $args;
	}

	/**
	 * Use the menu of the current language.
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @return array<string,mixed>
	 */
	public static function swap( array $block ): array {
		if ( 'core/navigation' !== ( $block['blockName'] ?? '' ) || empty( $block['attrs']['necoLanguageRefs'] ) || ! function_exists( 'pll_current_language' ) ) {
			return $block;
		}
		$lang = (string) pll_current_language( 'slug' );
		$ref  = (int) ( $block['attrs']['necoLanguageRefs'][ $lang ] ?? 0 );
		if ( $ref && 'wp_navigation' === get_post_type( $ref ) && 'publish' === get_post_status( $ref ) ) {
			$block['attrs']['ref'] = $ref;
		}
		return $block;
	}
}
