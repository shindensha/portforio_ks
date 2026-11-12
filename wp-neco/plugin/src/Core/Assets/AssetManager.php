<?php
/**
 * Loads front-end CSS and script modules only for features that were actually used
 * while the page was rendered (design §2.3, §12).
 *
 * Modules register features ("effect:reveal", "block:hero" ...) with their files.
 * Renderers call use() when they output something that needs a feature. In block themes
 * blocks render before wp_head, so styles requested during rendering still land in the head.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Assets;

defined( 'ABSPATH' ) || exit;

/**
 * Loads front-end assets only for features used by the current request.
 */
final class AssetManager {

	/**
	 * Features.
	 *
	 * @var array<string,array{style:string,module:string,deps:string[],version:string}>
	 */
	private array $features = array();

	/**
	 * Used.
	 *
	 * @var array<string,bool>
	 */
	private array $used = array();

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_used' ), 15 );
		add_action( 'wp_footer', array( $this, 'enqueue_used' ), 1 );
	}

	/**
	 * Register an asset feature and its dependencies.
	 *
	 * @param string              $key Feature key, e.g. "effect:reveal".
	 * @param array<string,mixed> $args style: URL of a CSS file, module: URL of a script module, deps: other feature keys, version: cache-busting string.
	 */
	public function register_feature( string $key, array $args ): void {
		if ( ! preg_match( '/^[a-z0-9]+(?::[a-z0-9._-]+)+$/', $key ) ) {
			return;
		}
		$this->features[ $key ] = array(
			'style'   => isset( $args['style'] ) && is_string( $args['style'] ) ? $args['style'] : '',
			'module'  => isset( $args['module'] ) && is_string( $args['module'] ) ? $args['module'] : '',
			'deps'    => isset( $args['deps'] ) && is_array( $args['deps'] ) ? array_values( array_filter( $args['deps'], 'is_string' ) ) : array(),
			'version' => isset( $args['version'] ) && is_string( $args['version'] ) ? $args['version'] : NECO_VERSION,
		);
	}

	/**
	 * Mark a feature as used on the current page. Unknown features are ignored.
	 *
	 * @param string $key Storage or property key.
	 */
	public function use( string $key ): void {
		if ( ! isset( $this->features[ $key ] ) || isset( $this->used[ $key ] ) ) {
			return;
		}
		$this->used[ $key ] = false; // Not enqueued yet.
		foreach ( $this->features[ $key ]['deps'] as $dep ) {
			$this->use( $dep );
		}
		// Rendering after the head was printed: enqueue right away so the footer picks it up.
		if ( did_action( 'wp_enqueue_scripts' ) ) {
			$this->enqueue_used();
		}
	}

	/**
	 * Check whether the feature is used by this request.
	 *
	 * @param string $key Storage or property key.
	 */
	public function is_used( string $key ): bool {
		return isset( $this->used[ $key ] );
	}

	/**
	 * Return the asset feature keys used by this request.
	 *
	 * @return string[]
	 */
	public function used(): array {
		return array_keys( $this->used );
	}

	/**
	 * Enqueue assets for the features used by this request.
	 */
	public function enqueue_used(): void {
		foreach ( $this->used as $key => $done ) {
			if ( $done ) {
				continue;
			}
			$feature = $this->features[ $key ];
			$handle  = 'neco-' . str_replace( array( ':', '.' ), '-', $key );
			if ( '' !== $feature['style'] ) {
				wp_enqueue_style( $handle, $feature['style'], array(), $feature['version'] );
			}
			if ( '' !== $feature['module'] && function_exists( 'wp_enqueue_script_module' ) ) {
				wp_enqueue_script_module( '@neco/' . str_replace( ':', '/', $key ), $feature['module'], array(), $feature['version'] );
			}
			$this->used[ $key ] = true;
		}
	}
}
