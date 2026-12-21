<?php
/**
 * Tablet / mobile sizes set with drag adjustment (F10, design §7.1.5).
 *
 * The PC value stays in the block's own attribute (core block supports, image width…).
 * `necoSize` holds values for smaller screens:
 *   { "tablet": { "paddingTop": "var:preset|spacing|s" }, "mobile": { "width": "240px" } }
 * They are printed as breakpoint rules for the block's stable class (StyleCompiler).
 *
 * Core writes the PC value as an inline style, which a class rule cannot override. For the
 * properties that have a device value, the inline declaration is moved into a PC rule of the
 * same selector when rendering (saved markup is not changed), so the breakpoint rules that
 * follow it apply on smaller screens.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Style;

use WPNeco\Core\Security\Sanitizer;
use WP_HTML_Tag_Processor;

defined( 'ABSPATH' ) || exit;

/**
 * Tablet / mobile sizes set with drag adjustment (F10, design §7.1.5).
 */
final class DeviceSizes {

	public const ATTRIBUTE = 'necoSize';
	public const DEVICES   = array( 'tablet', 'mobile' );

	/**
	 * Styles.
	 *
	 * @var StyleCompiler
	 */
	private StyleCompiler $styles;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param StyleCompiler $styles CSS compiler.
	 */
	public function __construct( StyleCompiler $styles ) {
		$this->styles = $styles;
	}

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		// After StableId adds the block's class (priority 9).
		add_filter( 'render_block', array( $this, 'render' ), 10, 2 );
	}

	/**
	 * Where a size applies for a block type.
	 *
	 * @param string $block_name Registered block name.
	 * @param string $key Storage or property key.
	 * @return array{property:string,target:string,inline:string[]}|null target: "" (wrapper) or "img".
	 */
	public static function target( string $block_name, string $key ): ?array {
		$sides = array(
			'paddingTop'    => 'padding-top',
			'paddingRight'  => 'padding-right',
			'paddingBottom' => 'padding-bottom',
			'paddingLeft'   => 'padding-left',
			'marginTop'     => 'margin-top',
			'marginBottom'  => 'margin-bottom',
		);
		if ( isset( $sides[ $key ] ) ) {
			$shorthand = 0 === strpos( $key, 'padding' ) ? 'padding' : 'margin';
			return array(
				'property' => $sides[ $key ],
				'target'   => '',
				'inline'   => array( $sides[ $key ], $shorthand ),
			);
		}
		if ( 'core/image' === $block_name && in_array( $key, array( 'width', 'height' ), true ) ) {
			return array(
				'property' => $key,
				'target'   => 'img',
				'inline'   => array( $key ),
			);
		}
		if ( 'core/column' === $block_name && 'width' === $key ) {
			return array(
				'property' => 'flex-basis',
				'target'   => '',
				'inline'   => array( 'flex-basis' ),
			);
		}
		// S3: text size and corner radius per device.
		if ( 'fontSize' === $key ) {
			return array(
				'property' => 'font-size',
				'target'   => '',
				'inline'   => array( 'font-size' ),
			);
		}
		if ( 'minHeight' === $key ) {
			return array(
				'property' => 'min-height',
				'target'   => '',
				'inline'   => array( 'min-height' ),
			);
		}
		if ( 'radius' === $key ) {
			return array(
				'property' => 'border-radius',
				'target'   => 'core/image' === $block_name ? 'img' : '',
				'inline'   => array( 'border-radius' ),
			);
		}
		if ( 'neco/container' === $block_name && 'gap' === $key ) {
			return array(
				'property' => '--neco-gap',
				'target'   => '',
				'inline'   => array( '--neco-gap' ),
			);
		}
		// Presentation release §2: the frame of any block (width, maximum width, fixed
		// height) and the spacing between its children (blockGap of flex / grid layouts).
		$frame = array(
			'width'    => 'width',
			'maxWidth' => 'max-width',
			'height'   => 'height',
		);
		if ( isset( $frame[ $key ] ) ) {
			return array(
				'property' => $frame[ $key ],
				'target'   => '',
				'inline'   => array( $frame[ $key ] ),
			);
		}
		if ( 'blockGap' === $key && in_array( $block_name, array( 'core/group', 'core/columns', 'core/buttons', 'core/social-links', 'core/column' ), true ) ) {
			return array(
				'property' => 'gap',
				'target'   => '',
				'inline'   => array( 'gap' ),
			);
		}
		return null;
	}

	/**
	 * Keys that may hold a PC value in necoSize.base: blocks without a core setting for it.
	 */
	public const BASE_KEYS = array( 'minHeight', 'marginTop', 'width', 'maxWidth', 'height' );

	/**
	 * Keywords allowed for frame sizes besides lengths ("auto" keeps the natural size,
	 * "none" removes a maximum width).
	 *
	 * @param string $key   Storage key.
	 * @param mixed  $value Raw value.
	 */
	private static function keyword( string $key, $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = strtolower( trim( $value ) );
		if ( 'auto' === $value && in_array( $key, array( 'width', 'height', 'marginTop', 'marginBottom' ), true ) ) {
			return 'auto';
		}
		if ( 'none' === $value && 'maxWidth' === $key ) {
			return 'none';
		}
		return null;
	}

	/**
	 * Clean device values: device => key => CSS value.
	 *
	 * @param mixed  $raw Untrusted input value.
	 * @param string $block_name Registered block name.
	 * @return array<string,array<string,string>>
	 */
	public static function sanitize( $raw, string $block_name ): array {
		$out = array();
		if ( ! is_array( $raw ) ) {
			return $out;
		}
		// "base" holds PC values of blocks without a core setting for them (the height of
		// blocks without core's minimum height); it is printed before the device rules.
		foreach ( array_merge( array( 'base' ), self::DEVICES ) as $device ) {
			if ( empty( $raw[ $device ] ) || ! is_array( $raw[ $device ] ) ) {
				continue;
			}
			foreach ( $raw[ $device ] as $key => $value ) {
				if ( ! is_string( $key ) || null === self::target( $block_name, $key ) ) {
					continue;
				}
				// PC values here only for blocks without a core setting: the height, and the
				// space above (「前のブロックとの余白」).
				if ( 'base' === $device && ! in_array( $key, self::BASE_KEYS, true ) ) {
					continue;
				}
				if ( 'base' === $device && in_array( $block_name, array( 'core/image', 'core/column' ), true ) && in_array( $key, array( 'width', 'height' ), true ) ) {
					continue;
				}
				$keyword = self::keyword( $key, $value );
				if ( null !== $keyword ) {
					$out[ $device ][ $key ] = $keyword;
					continue;
				}
				// Sizes are never negative (only the outer margins may be).
				if ( is_string( $value ) && 0 === strpos( ltrim( $value ), '-' ) && 0 !== strpos( $key, 'margin' ) ) {
					continue;
				}
				$length = Sanitizer::length( $value, array( 'units' => array( 'px', 'rem', 'em', '%', 'vh', 'vw', 'svh', 'dvh' ) ) );
				if ( null !== $length ) {
					$out[ $device ][ $key ] = $length;
				}
			}
		}
		return $out;
	}

	/**
	 * Render the requested content.
	 *
	 * @param string              $html Rendered HTML.
	 * @param array<string,mixed> $block Block being processed.
	 */
	public function render( $html, array $block ): string {
		$html  = (string) $html;
		$attrs = $block['attrs'] ?? array();
		if ( '' === $html || empty( $attrs[ self::ATTRIBUTE ] ) ) {
			return $html;
		}
		$id = StableId::from_attrs( $attrs );
		if ( '' === $id ) {
			return $html;
		}
		$name   = (string) ( $block['blockName'] ?? '' );
		$values = self::sanitize( $attrs[ self::ATTRIBUTE ], $name );
		if ( ! $values ) {
			return $html;
		}

		// Properties with a device value, grouped by element.
		$by_target = array();
		foreach ( $values as $keys ) {
			foreach ( array_keys( $keys ) as $key ) {
				$target                         = self::target( $name, $key );
				$by_target[ $target['target'] ] = array_merge( $by_target[ $target['target'] ] ?? array(), $target['inline'] );
			}
		}

		// Move the PC inline declarations of those properties into a PC rule.
		$processor = new WP_HTML_Tag_Processor( $html );
		foreach ( array( '', 'img' ) as $target ) {
			if ( empty( $by_target[ $target ] ) ) {
				continue;
			}
			$found = 'img' === $target ? $processor->next_tag( array( 'tag_name' => 'IMG' ) ) : $processor->next_tag();
			if ( ! $found ) {
				continue;
			}
			$style = $processor->get_attribute( 'style' );
			if ( ! is_string( $style ) || '' === $style ) {
				continue;
			}
			[ $kept, $moved ] = self::split_style( $style, array_unique( $by_target[ $target ] ) );
			if ( $moved ) {
				$this->add( $id, $moved, 'base', 'img' === $target ? ' img' : '' );
				if ( '' === $kept ) {
					$processor->remove_attribute( 'style' );
				} else {
					$processor->set_attribute( 'style', $kept );
				}
			}
		}
		// Core font preset classes use !important. Move that PC preset to the same
		// responsive rule set, leaving saved markup and the preset reference intact.
		if ( in_array( 'font-size', $by_target[''] ?? array(), true ) && isset( $attrs['fontSize'] ) && is_string( $attrs['fontSize'] ) ) {
			$preset = Sanitizer::token_reference( 'var:preset|font-size|' . $attrs['fontSize'] );
			if ( null !== $preset ) {
				$processor = new WP_HTML_Tag_Processor( $processor->get_updated_html() );
				if ( $processor->next_tag() ) {
					$processor->remove_class( 'has-' . $attrs['fontSize'] . '-font-size' );
					$this->styles->add_block_rules(
						$id,
						array( 'font-size' => $preset ),
						array(
							'settingId' => 'studio.dragSize',
							'layer'     => 'block',
						)
					);
				}
			}
		}
		$html = $processor->get_updated_html();

		$flow = self::is_flow( $name, $attrs );
		foreach ( $values as $device => $keys ) {
			$rules = array();
			foreach ( $keys as $key => $value ) {
				if ( 'blockGap' === $key && $flow ) {
					// Stacked children are spaced with a top margin, not with gap.
					$this->styles->add_block_rules(
						$id,
						array( 'margin-block-start' => $value ),
						array(
							'settingId' => 'studio.dragSize',
							'layer'     => 'block',
						),
						$device,
						StableId::selector( $id ) . ' > * + *'
					);
					continue;
				}
				$target = self::target( $name, $key );
				$rules[ $target['target'] ][ $target['property'] ] = $value;
			}
			foreach ( $rules as $target => $declarations ) {
				$this->add( $id, $declarations, $device, 'img' === $target ? ' img' : '' );
			}
		}
		return $html;
	}

	/**
	 * Whether the children of a block are stacked in normal flow (spaced with margins).
	 *
	 * @param string              $name  Block name.
	 * @param array<string,mixed> $attrs Block attributes.
	 */
	public static function is_flow( string $name, array $attrs ): bool {
		if ( in_array( $name, array( 'core/columns', 'core/buttons', 'core/social-links', 'core/gallery', 'neco/container' ), true ) ) {
			return false;
		}
		$type = is_array( $attrs['layout'] ?? null ) ? (string) ( $attrs['layout']['type'] ?? 'default' ) : 'default';
		return in_array( $type, array( 'default', 'constrained', 'flow' ), true );
	}

	/**
	 * Add size rules for a block. Outer margins get a doubled class: the layout rules that
	 * space blocks (":root :where(.is-layout-constrained) > *", per-container gap rules) have
	 * the same weight as one class and can be printed later.
	 *
	 * @param string               $id           Stable id.
	 * @param array<string,string> $declarations Property => value.
	 * @param string               $device       Device.
	 * @param string               $suffix       Selector suffix (" img" or "").
	 */
	private function add( string $id, array $declarations, string $device, string $suffix ): void {
		$source  = array(
			'settingId' => 'studio.dragSize',
			'layer'     => 'block',
		);
		$margins = '' === $suffix ? array_intersect_key( $declarations, array_flip( array( 'margin-top', 'margin-bottom', 'margin', 'gap' ) ) ) : array();
		$rest    = array_diff_key( $declarations, $margins );
		if ( $rest ) {
			$this->styles->add_block_rules( $id, $rest, $source, $device, $suffix );
		}
		if ( $margins ) {
			$this->styles->add_block_rules( $id, $margins, $source, $device, StableId::selector( $id ) );
		}
	}

	/**
	 * Split an inline style into what stays inline and the declarations to move.
	 *
	 * @param string   $style Style.
	 * @param string[] $properties Properties.
	 * @return array{0:string,1:array<string,string>}
	 */
	public static function split_style( string $style, array $properties ): array {
		$kept  = array();
		$moved = array();
		foreach ( explode( ';', $style ) as $declaration ) {
			$declaration = trim( $declaration );
			if ( '' === $declaration || false === strpos( $declaration, ':' ) ) {
				continue;
			}
			[ $property, $value ] = array_map( 'trim', explode( ':', $declaration, 2 ) );
			if ( in_array( strtolower( $property ), $properties, true ) ) {
				$moved[ strtolower( $property ) ] = $value;
			} else {
				$kept[] = $property . ':' . $value;
			}
		}
		return array( implode( ';', $kept ), $moved );
	}
}
