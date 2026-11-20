<?php
/**
 * Translatable attributes of blocks (design §7.5.4, I18N-02).
 *
 * Core blocks are handled from their attribute definitions in the browser (rich text and text
 * sourced from the saved HTML, plus alt text and captions). Blocks whose text lives in plain
 * attributes declare them here. Blocks without a declaration are skipped and counted.
 *
 * Paths: "heading" (top-level attribute), "data.cells[*][*].text" (wildcards over arrays).
 * Types: "rich" (inline markup kept with placeholders) or "text".
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

defined( 'ABSPATH' ) || exit;

/**
 * Registry of translatable block attributes.
 */
final class Translatable {

	/**
	 * Declarations: block name => { attributes: path => type, innerHtml: bool }.
	 *
	 * @var array<string,array{attributes:array<string,string>,innerHtml:bool}>
	 */
	private static array $blocks = array();

	/**
	 * Declare the translatable attributes of a block.
	 *
	 * @param string              $block_name Block name.
	 * @param array<string,mixed> $args       attributes (path => rich|text), innerHtml (bool).
	 */
	public static function register( string $block_name, array $args ): void {
		$attributes = array();
		foreach ( (array) ( $args['attributes'] ?? array() ) as $path => $type ) {
			if ( is_string( $path ) && preg_match( '/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+|\[\*\])*(\.[A-Za-z0-9_]+)*$/', $path ) ) {
				$attributes[ $path ] = 'rich' === $type ? 'rich' : 'text';
			}
		}
		self::$blocks[ $block_name ] = array(
			'attributes' => $attributes,
			'innerHtml'  => ! empty( $args['innerHtml'] ),
		);
	}

	/**
	 * WP-NECO blocks shipped with the plugin.
	 */
	public static function register_defaults(): void {
		$defaults = array(
			'neco/shaped-cover'   => array(
				'heading'       => 'rich',
				'body'          => 'rich',
				'buttonText'    => 'text',
				'backgroundAlt' => 'text',
				'foregroundAlt' => 'text',
			),
			'neco/split-cover'    => array(
				'heading'    => 'rich',
				'body'       => 'rich',
				'buttonText' => 'text',
				'mediaAlt'   => 'text',
			),
			'neco/image-text-box' => array(
				'heading'  => 'rich',
				'body'     => 'rich',
				'imageAlt' => 'text',
			),
			'neco/pinned'         => array(
				'heading'  => 'rich',
				'body'     => 'rich',
				'mediaAlt' => 'text',
			),
			'neco/heading'        => array(
				'content' => 'rich',
				'label'   => 'text',
			),
			'neco/table'          => array(
				'caption'               => 'text',
				'data.cells[*][*].text' => 'text',
			),
			'neco/smart-embed'    => array( 'caption' => 'text' ),
			'neco/modal'          => array(
				'buttonText' => 'rich',
				'title'      => 'text',
			),
			'neco/flip-card'      => array( 'toggleLabel' => 'text' ),
			'neco/floating-cta'   => array(
				'label'      => 'text',
				'closeLabel' => 'text',
			),
			'neco/before-after'   => array(
				'beforeLabel' => 'text',
				'afterLabel'  => 'text',
				'beforeAlt'   => 'text',
				'afterAlt'    => 'text',
			),
			'neco/hotspot'        => array(
				'mediaAlt'       => 'text',
				'spots[*].title' => 'text',
				'spots[*].text'  => 'text',
			),
			'neco/gallery'        => array(
				'images[*].alt'     => 'text',
				'images[*].caption' => 'text',
			),
			'neco/timeline-item'  => array( 'date' => 'rich' ),
			'neco/compare-column' => array( 'badge' => 'text' ),
			'neco/shape'          => array( 'label' => 'text' ),
			'neco/slider'         => array( 'label' => 'text' ),
			'neco/post-cards'     => array( 'emptyText' => 'text' ),
			'neco/breadcrumbs'    => array( 'homeLabel' => 'text' ),
			// M3 blocks.
			'neco/steps'          => array(
				'nextLabel' => 'text',
				'prevLabel' => 'text',
			),
			'neco/step'           => array( 'title' => 'rich' ),
			'neco/video'          => array(
				'caption'            => 'rich',
				'cues[*].title'      => 'text',
				'cues[*].text'       => 'text',
				'cues[*].buttonText' => 'text',
			),
			'neco/calculator'     => array(
				'note'                       => 'rich',
				'inputs[*].label'            => 'text',
				'inputs[*].suffix'           => 'text',
				'inputs[*].options[*].label' => 'text',
				'outputs[*].label'           => 'text',
				'outputs[*].prefix'          => 'text',
				'outputs[*].suffix'          => 'text',
			),
			'neco/frames'         => array( 'alt' => 'text' ),
			'neco/panorama'       => array(
				'alt'     => 'text',
				'caption' => 'rich',
			),
			// The CSV data of a chart is not translated (labels and numbers share cells);
			// translate a chart that uses a table by translating the table.
			'neco/chart'          => array(
				'title' => 'text',
				'unit'  => 'text',
			),
			'neco/dynamic-field'  => array(
				'prefix'   => 'text',
				'suffix'   => 'text',
				'fallback' => 'text',
			),
			'neco/mega-menu'      => array( 'label' => 'rich' ),
			// Blocks without own text: declared so they are not reported as skipped.
			'neco/filter-list'    => array(),
			'neco/conditional'    => array(),
			'neco/ad-slot'        => array(),
		);
		foreach ( $defaults as $name => $attributes ) {
			self::register( $name, array( 'attributes' => $attributes ) );
		}
		/**
		 * Other plugins and themes declare their blocks here (or call
		 * WPNeco\Translate\register_translatable()).
		 */
		do_action( 'neco_register_translatable' );
	}

	/**
	 * All declarations (for the editor and the validator).
	 *
	 * @return array<string,array{attributes:array<string,string>,innerHtml:bool}>
	 */
	public static function all(): array {
		return self::$blocks;
	}

	/**
	 * Top-level attribute names a translation may change for a block.
	 *
	 * @param string $block_name Block name.
	 * @return string[]
	 */
	public static function top_level( string $block_name ): array {
		$names = array();
		foreach ( array_keys( self::$blocks[ $block_name ]['attributes'] ?? array() ) as $path ) {
			$names[] = (string) preg_split( '/[.[]/', $path )[0];
		}
		return array_values( array_unique( $names ) );
	}
}
