<?php
/**
 * Collects the font families a page uses: block attributes during rendering plus every font
 * family referenced in Global Styles (site defaults, elements, per-block styles).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Fonts;

defined( 'ABSPATH' ) || exit;

/**
 * Collects font presets referenced by rendered blocks and global styles.
 */
final class UsageCollector {

	/**
	 * Slugs.
	 *
	 * @var array<string,true> Preset slugs used by rendered blocks.
	 */
	private array $slugs = array();

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'render_block_data', array( $this, 'collect' ) );
	}

	/**
	 * Track font presets used by the rendered block.
	 *
	 * @param array<string,mixed> $block Block being processed.
	 * @return array<string,mixed>
	 */
	public function collect( array $block ): array {
		$attrs = $block['attrs'] ?? array();
		if ( ! empty( $attrs['fontFamily'] ) && is_string( $attrs['fontFamily'] ) ) {
			$this->slugs[ $attrs['fontFamily'] ] = true;
		}
		$style = $attrs['style']['typography']['fontFamily'] ?? '';
		if ( is_string( $style ) && '' !== $style ) {
			foreach ( self::slugs_in( $style ) as $slug ) {
				$this->slugs[ $slug ] = true;
			}
		}
		return $block;
	}

	/**
	 * Preset slugs referenced in a value (var:preset|font-family|x or the CSS variable form).
	 *
	 * @param string $value Value to process.
	 * @return string[]
	 */
	public static function slugs_in( string $value ): array {
		preg_match_all( '/(?:var:preset\|font-family\||--wp--preset--font-family--)([a-z0-9-]+)/', $value, $m );
		return $m[1];
	}

	/**
	 * Return font preset slugs referenced by global styles.
	 *
	 * @return string[] Slugs referenced anywhere in Global Styles.
	 */
	public static function global_slugs(): array {
		$styles = function_exists( 'wp_get_global_styles' ) ? wp_get_global_styles() : array();
		$out    = array();
		array_walk_recursive(
			$styles,
			static function ( $value ) use ( &$out ): void {
				if ( is_string( $value ) ) {
					foreach ( self::slugs_in( $value ) as $slug ) {
						$out[ $slug ] = true;
					}
				}
			}
		);
		return array_keys( $out );
	}

	/**
	 * Return the available font presets indexed by slug.
	 *
	 * @return array<string,array{slug:string,name:string,fontFamily:string,origin:string,faces:int}>
	 */
	public static function families(): array {
		$settings = wp_get_global_settings( array( 'typography', 'fontFamilies' ) );
		$out      = array();
		foreach ( is_array( $settings ) ? $settings : array() as $origin => $list ) {
			foreach ( is_array( $list ) ? $list : array() as $family ) {
				if ( empty( $family['slug'] ) ) {
					continue;
				}
				$out[ $family['slug'] ] = array(
					'slug'       => (string) $family['slug'],
					'name'       => (string) ( $family['name'] ?? $family['slug'] ),
					'fontFamily' => (string) ( $family['fontFamily'] ?? '' ),
					'origin'     => (string) $origin,
					'faces'      => isset( $family['fontFace'] ) && is_array( $family['fontFace'] ) ? count( $family['fontFace'] ) : 0,
				);
			}
		}
		return $out;
	}

	/**
	 * Return the font families used by this request.
	 *
	 * @return array<string,true> Lower-case first family names of the used presets.
	 */
	public function used_family_names(): array {
		$slugs = array_unique( array_merge( array_keys( $this->slugs ), self::global_slugs() ) );
		// phpcs:ignore PHPCompatibility.Extensions.RemovedExtensions.famRemoved -- Calls our font catalogue method, not the removed FAM extension.
		$families = self::families();
		$out      = array();
		foreach ( $slugs as $slug ) {
			if ( isset( $families[ $slug ] ) ) {
				$first = trim( explode( ',', $families[ $slug ]['fontFamily'] )[0], "\"' " );
				if ( '' !== $first ) {
					$out[ strtolower( $first ) ] = true;
				}
			}
		}
		return $out;
	}

	/**
	 * Posts and templates whose content refers to a font preset (for the delete check).
	 *
	 * @param string $slug Registered slug.
	 */
	public static function usage_count( string $slug ): int {
		global $wpdb;
		$like1 = '%' . $wpdb->esc_like( '"fontFamily":"' . $slug . '"' ) . '%';
		$like2 = '%' . $wpdb->esc_like( 'font-family|' . $slug ) . '%';
		$like3 = '%' . $wpdb->esc_like( 'font-family--' . $slug ) . '%';
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- counted on demand on the admin screen only.
		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_status NOT IN ('trash','auto-draft') AND post_type NOT IN ('revision','wp_font_family','wp_font_face') AND (post_content LIKE %s OR post_content LIKE %s OR post_content LIKE %s)",
				$like1,
				$like2,
				$like3
			)
		);
	}
}
