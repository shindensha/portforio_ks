<?php
/**
 * Conditional header and footer (design §7.8.5): rules choose another template part of the
 * same area when their conditions match the request (first match wins). The template itself
 * is not changed; only the part that renders in the header / footer slot.
 * A page can also choose its own header / footer part (post meta, editor panel).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

defined( 'ABSPATH' ) || exit;

/**
 * Header / footer part rules.
 */
final class PartRules {

	public const OPTION = 'neco_part_rules';
	public const AREAS  = array( 'header', 'footer' );
	public const META   = array(
		'header' => '_neco_header_part',
		'footer' => '_neco_footer_part',
	);

	/**
	 * Area of each template part (theme//slug => area).
	 *
	 * @var array<string,string>
	 */
	private static array $areas = array();

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'render_block_data', array( self::class, 'swap' ), 5 );
		add_action( 'init', array( self::class, 'register_meta' ) );
	}

	/**
	 * Page-level choice of the header / footer part (editable by editors of the page).
	 */
	public static function register_meta(): void {
		foreach ( self::META as $meta ) {
			register_post_meta(
				'',
				$meta,
				array(
					'type'              => 'string',
					'single'            => true,
					'default'           => '',
					'show_in_rest'      => true,
					'sanitize_callback' => 'sanitize_title',
					'auth_callback'     => static fn( $allowed, $key, $post_id ): bool => current_user_can( 'edit_post', (int) $post_id ),
				)
			);
		}
	}

	/**
	 * Saved rules.
	 *
	 * @return array<string,array<int,array{when:array<string,mixed>,part:string}>>
	 */
	public static function rules(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean rules (the settings screen, backups). Rules marked for deletion are dropped.
	 *
	 * @param array<string,mixed> $raw Raw rules.
	 * @return array<string,array<int,array{when:array<string,mixed>,part:string}>>
	 */
	public static function clean( array $raw ): array {
		$out = array();
		foreach ( self::AREAS as $area ) {
			$out[ $area ] = array();
			foreach ( array_slice( (array) ( $raw[ $area ] ?? array() ), 0, 30 ) as $rule ) {
				if ( ! is_array( $rule ) || ! empty( $rule['delete'] ) ) {
					continue;
				}
				$part = sanitize_title( (string) ( $rule['part'] ?? '' ) );
				if ( '' !== $part ) {
					$out[ $area ][] = array(
						'when' => ConditionEngine::sanitize( (array) ( $rule['when'] ?? array() ) ),
						'part' => $part,
					);
				}
			}
		}
		return $out;
	}

	/**
	 * Template parts of an area (slug => title).
	 *
	 * @param string $area Area.
	 * @return array<string,string>
	 */
	public static function parts( string $area ): array {
		$out = array();
		foreach ( get_block_templates( array( 'area' => $area ), 'wp_template_part' ) as $part ) {
			$out[ $part->slug ] = $part->title ? $part->title : $part->slug;
		}
		return $out;
	}

	/**
	 * Area of a template part block.
	 *
	 * @param array<string,mixed> $attrs Attributes.
	 */
	private static function area( array $attrs ): string {
		if ( ! empty( $attrs['area'] ) && is_string( $attrs['area'] ) ) {
			return $attrs['area'];
		}
		$slug = (string) ( $attrs['slug'] ?? '' );
		if ( '' === $slug ) {
			return '';
		}
		$id = ( is_string( $attrs['theme'] ?? null ) ? $attrs['theme'] : get_stylesheet() ) . '//' . $slug;
		if ( ! isset( self::$areas[ $id ] ) ) {
			$part               = get_block_template( $id, 'wp_template_part' );
			self::$areas[ $id ] = $part && is_string( $part->area ) ? $part->area : '';
		}
		return self::$areas[ $id ];
	}

	/**
	 * Replace the header / footer part when the page or a rule asks for another one.
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @return array<string,mixed>
	 */
	public static function swap( array $block ): array {
		if ( 'core/template-part' !== ( $block['blockName'] ?? '' ) || is_admin() || wp_is_serving_rest_request() ) {
			return $block;
		}
		$attrs = (array) ( $block['attrs'] ?? array() );
		$area  = self::area( $attrs );
		if ( ! in_array( $area, self::AREAS, true ) ) {
			return $block;
		}
		$target = '';
		if ( is_singular() ) {
			$target = (string) get_post_meta( (int) get_queried_object_id(), self::META[ $area ], true );
		}
		if ( '' === $target ) {
			foreach ( self::rules()[ $area ] as $rule ) {
				if ( ConditionEngine::matches( $rule['when'] ) ) {
					$target = $rule['part'];
					break;
				}
			}
		}
		if ( '' === $target || ( $attrs['slug'] ?? '' ) === $target ) {
			return $block;
		}
		// Only parts of the same area of the active theme (or saved customizations of it).
		if ( ! isset( self::parts( $area )[ $target ] ) ) {
			return $block;
		}
		$block['attrs']['slug']  = $target;
		$block['attrs']['theme'] = get_stylesheet();
		$block['attrs']['area']  = $area;
		return $block;
	}
}
