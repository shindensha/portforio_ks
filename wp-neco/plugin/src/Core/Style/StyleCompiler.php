<?php
/**
 * Collects CSS for individual blocks and the current page and prints it with core's
 * block-supports styles (design §6.3).
 *
 * Rules use one class of specificity (.neco-b-{id}; outer margins from DeviceSizes use the
 * class twice, to win over core's layout spacing), never !important, and are grouped
 * by breakpoint. Every declaration is recorded in a source map that only the editor
 * receives, so the inspector can tell exactly which setting produced it.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Style;

use WPNeco\Core\Security\Sanitizer;

defined( 'ABSPATH' ) || exit;

/**
 * Compiles page and block CSS together with editor-only source metadata.
 */
final class StyleCompiler {

	public const STORE = 'block-supports';

	/** Breakpoints (D-12): mobile ≤ 781px, tablet 782–1023px. */
	public const MEDIA = array(
		'base'   => '',
		'tablet' => '@media (max-width: 1023px)',
		'mobile' => '@media (max-width: 781px)',
	);

	/**
	 * Rules.
	 *
	 * @var array<string,array<int,array{selector:string,declarations:array<string,string>,rules_group?:string}>>
	 */
	private array $rules = array();

	/**
	 * Source map.
	 *
	 * @var array<int,array<string,string>>
	 */
	private array $source_map = array();

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		// Core prints the block-supports store in the head for block themes (blocks render before wp_head).
		// wp_enqueue_stored_styles runs at 10; collect before core snapshots the store.
		add_action( 'wp_enqueue_scripts', array( $this, 'flush' ), 9 );
		add_action( 'wp_footer', array( $this, 'flush_late' ), 1 );
	}

	/**
	 * Add declarations for one block.
	 *
	 * @param string               $neco_id Stable block id.
	 * @param array<string,mixed>  $declarations property => value. Invalid pairs are dropped.
	 * @param array<string,string> $source settingId, layer, ref — for the editor's source map.
	 * @param string               $device base | tablet | mobile.
	 * @param string               $suffix Optional descendant/pseudo suffix, e.g. " > img" or ":hover".
	 */
	public function add_block_rules( string $neco_id, array $declarations, array $source = array(), string $device = 'base', string $suffix = '' ): void {
		$id = Sanitizer::id( $neco_id );
		if ( null === $id || ! isset( self::MEDIA[ $device ] ) ) {
			return;
		}
		if ( '' !== $suffix && ! preg_match( '/^[ >+~:.\[\]="\w()-]{1,80}$/', $suffix ) ) {
			return;
		}
		$this->add_rules( StableId::selector( $id ) . $suffix, $declarations, $source, $device );
	}

	/**
	 * Add declarations for a selector owned by WP-NECO (for example ":root" for page-level variables).
	 *
	 * @param string               $selector CSS selector.
	 * @param array<string,mixed>  $declarations CSS declarations.
	 * @param array<string,string> $source Setting source metadata.
	 * @param string               $device Device breakpoint.
	 */
	public function add_rules( string $selector, array $declarations, array $source = array(), string $device = 'base' ): void {
		if ( ! isset( self::MEDIA[ $device ] ) || ! preg_match( '/^[\w\s.#:>+~\[\]="()*-]{1,160}$/', $selector ) ) {
			return;
		}
		$clean = array();
		foreach ( $declarations as $property => $value ) {
			$property = Sanitizer::css_property( $property );
			$value    = Sanitizer::css_value( $value );
			if ( null !== $property && null !== $value ) {
				$clean[ $property ] = $value;
			}
		}
		if ( ! $clean ) {
			return;
		}
		$rule = array(
			'selector'     => $selector,
			'declarations' => $clean,
		);
		if ( '' !== self::MEDIA[ $device ] ) {
			$rule['rules_group'] = self::MEDIA[ $device ];
		}
		$this->rules[ $device ][] = $rule;

		foreach ( $clean as $property => $value ) {
			$this->source_map[] = array(
				'selector'  => $selector,
				'property'  => $property,
				'value'     => $value,
				'device'    => $device,
				'settingId' => isset( $source['settingId'] ) ? (string) $source['settingId'] : '',
				'layer'     => isset( $source['layer'] ) ? (string) $source['layer'] : '',
				'ref'       => isset( $source['ref'] ) ? (string) $source['ref'] : '',
			);
		}
	}

	/**
	 * Hand the collected rules to the Style Engine store that core prints.
	 */
	public function flush(): void {
		if ( ! $this->rules ) {
			return;
		}
		wp_style_engine_get_stylesheet_from_css_rules(
			$this->ordered_rules(),
			array(
				'context'  => self::STORE,
				'prettify' => false,
			)
		);
		$this->rules = array();
	}

	/**
	 * Rules added after the head was printed (late-rendered blocks) are printed inline in the footer.
	 */
	public function flush_late(): void {
		if ( ! $this->rules ) {
			return;
		}
		$css         = $this->compile();
		$this->rules = array();
		if ( '' !== $css ) {
			wp_register_style( 'neco-late', false, array(), NECO_VERSION );
			wp_add_inline_style( 'neco-late', $css );
			wp_enqueue_style( 'neco-late' );
		}
	}

	/**
	 * CSS for the collected rules without sending them anywhere (editor preview, tests).
	 */
	public function compile(): string {
		return $this->rules ? (string) wp_style_engine_get_stylesheet_from_css_rules( $this->ordered_rules(), array( 'prettify' => false ) ) : '';
	}

	/**
	 * Narrower overrides must follow wider rules, regardless of registration order.
	 */
	private function ordered_rules(): array {
		return array_merge( $this->rules['base'] ?? array(), $this->rules['tablet'] ?? array(), $this->rules['mobile'] ?? array() );
	}

	/**
	 * Source map for the editor. Never printed on public pages.
	 *
	 * @return array<int,array<string,string>>
	 */
	public function source_map(): array {
		return $this->source_map;
	}
}
