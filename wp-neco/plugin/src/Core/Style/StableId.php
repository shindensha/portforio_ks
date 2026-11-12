<?php
/**
 * Persistent block ids (necoId) — design §6.4.
 *
 * The editor clientId only lives for one editor session, so blocks that carry WP-NECO settings get
 * a short stable id. The editor issues it and resolves duplicates; the server validates it,
 * exposes the attribute to every block type and adds the matching class when rendering.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Style;

use WPNeco\Core\Security\Sanitizer;
use WP_HTML_Tag_Processor;

defined( 'ABSPATH' ) || exit;

/**
 * Persistent block ids (necoId) — design §6.4.
 */
final class StableId {

	public const ATTRIBUTE    = 'necoId';
	public const CLASS_PREFIX = 'neco-b-';

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'register_block_type_args', array( $this, 'add_attribute' ), 10, 2 );
		add_filter( 'render_block', array( $this, 'add_class' ), 9, 2 );
	}

	/**
	 * Declare the attribute on the server so dynamic blocks and ServerSideRender accept it.
	 *
	 * @param array<string,mixed> $args Arguments for this operation.
	 * @param string              $name Block name.
	 * @return array<string,mixed>
	 */
	public function add_attribute( array $args, string $name = '' ): array {
		if ( ! isset( $args['attributes'] ) || ! is_array( $args['attributes'] ) ) {
			$args['attributes'] = array();
		}
		if ( ! isset( $args['attributes'][ self::ATTRIBUTE ] ) ) {
			$args['attributes'][ self::ATTRIBUTE ] = array( 'type' => 'string' );
		}
		// Effects are declared by core, not by the Motion module, so the attribute survives
		// editing while Motion is switched off.
		if ( ! isset( $args['attributes']['necoFx'] ) ) {
			$args['attributes']['necoFx'] = array( 'type' => 'object' );
		}
		// Tablet / mobile sizes from drag adjustment (F10, design §7.1.5), printed by DeviceSizes.
		if ( ! isset( $args['attributes']['necoSize'] ) ) {
			$args['attributes']['necoSize'] = array( 'type' => 'object' );
		}
		// Header behaviour lives on the header part's top-level group (design §7.8.5).
		if ( 'core/group' === $name && ! isset( $args['attributes']['necoHeader'] ) ) {
			$args['attributes']['necoHeader'] = array( 'type' => 'object' );
		}
		return $args;
	}

	/**
	 * Add "neco-b-{id}" to the block's outermost element. Saved markup is never changed.
	 *
	 * @param string              $html Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function add_class( string $html, array $block ): string {
		$id = self::from_attrs( $block['attrs'] ?? array() );
		if ( '' === $id || '' === $html ) {
			return $html;
		}
		$processor = new WP_HTML_Tag_Processor( $html );
		if ( $processor->next_tag() ) {
			$processor->add_class( self::class_name( $id ) );
			return $processor->get_updated_html();
		}
		return $html;
	}

	/**
	 * Read and validate a stable identifier from block attributes.
	 *
	 * @param mixed $attrs Block attributes.
	 */
	public static function from_attrs( $attrs ): string {
		if ( ! is_array( $attrs ) || ! isset( $attrs[ self::ATTRIBUTE ] ) ) {
			return '';
		}
		return (string) ( Sanitizer::id( $attrs[ self::ATTRIBUTE ] ) ?? '' );
	}

	/**
	 * Build the CSS class for a stable block identifier.
	 *
	 * @param string $id Identifier to look up.
	 */
	public static function class_name( string $id ): string {
		return self::CLASS_PREFIX . $id;
	}

	/**
	 * Build the CSS selector for a stable block identifier.
	 *
	 * @param string $id Identifier to look up.
	 */
	public static function selector( string $id ): string {
		return '.' . self::class_name( $id );
	}

	/**
	 * New id: 8 characters, lowercase letters and digits, starting with a letter.
	 */
	public static function generate(): string {
		$alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
		$id       = $alphabet[ random_int( 0, 25 ) ];
		for ( $i = 0; $i < 7; $i++ ) {
			$id .= $alphabet[ random_int( 0, 35 ) ];
		}
		return $id;
	}
}
