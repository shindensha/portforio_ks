<?php
/**
 * Motion module — 動き・エフェクト.
 *
 * - Effect dictionary and its REST route (editor).
 * - necoFx → classes / data / CSS variables at render time (Renderer).
 * - Front-end runtime (script module) and stylesheets, loaded only on pages that use them.
 * - Editor panel "動き・エフェクト" for every block.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

use WPNeco\Core\Compat\ThemeCompat;
use WPNeco\Core\Module as BaseModule;
use WPNeco\Core\Settings\Context;

defined( 'ABSPATH' ) || exit;

/**
 * Motion module — 動き・エフェクト.
 */
final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-motion-editor';
	public const RUNTIME_ID    = '@neco/motion/runtime';

	/**
	 * Effects.
	 *
	 * @var EffectRegistry|null
	 */
	private ?EffectRegistry $effects = null;
	/**
	 * Fx.
	 *
	 * @var Fx|null
	 */
	private ?Fx $fx = null;

	/**
	 * Return the motion effect registry.
	 */
	public function effects(): EffectRegistry {
		if ( null === $this->effects ) {
			$this->effects = new EffectRegistry( NECO_DIR . 'data/effects/' );
		}
		return $this->effects;
	}

	/**
	 * Return the motion attribute normalizer.
	 */
	public function fx(): Fx {
		if ( null === $this->fx ) {
			$this->fx = new Fx( $this->effects() );
		}
		return $this->fx;
	}

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		$assets  = $this->plugin->assets();
		$base    = $this->url() . 'assets/';
		$version = NECO_VERSION;

		$assets->register_feature(
			'motion:base',
			array(
				'style'   => $base . 'core.css',
				'version' => $version,
			)
		);
		$assets->register_feature(
			'motion:runtime',
			array(
				'module'  => NECO_URL . 'build/motion-runtime.js',
				'version' => $this->runtime_version(),
			)
		);
		$assets->register_feature(
			'motion:reveal',
			array(
				'style'   => $base . 'reveal.css',
				'deps'    => array( 'motion:base', 'motion:runtime' ),
				'version' => $version,
			)
		);
		$assets->register_feature(
			'motion:loop',
			array(
				'style'   => $base . 'loop.css',
				'deps'    => array( 'motion:base', 'motion:runtime' ),
				'version' => $version,
			)
		);
		$assets->register_feature(
			'motion:scroll',
			array(
				'deps'    => array( 'motion:base', 'motion:runtime' ),
				'version' => $version,
			)
		);
		$assets->register_feature(
			'motion:interact',
			array(
				'style'   => $this->url() . 'assets/interact.css',
				'deps'    => array( 'motion:base', 'motion:runtime' ),
				'version' => NECO_VERSION,
			)
		);
		$assets->register_feature(
			'motion:special',
			array(
				'style'   => $this->url() . 'assets/special.css',
				'deps'    => array( 'motion:base', 'motion:runtime' ),
				'version' => NECO_VERSION,
			)
		);
		$assets->register_feature(
			'motion:static',
			array(
				'style'   => $base . 'static.css',
				'version' => $version,
			)
		);
	}

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		( new Renderer( $this->fx(), $this->plugin->assets() ) )->hooks();
		( new SiteMotion( $this->url() ) )->hooks();
		( new PageImages() )->hooks();
		add_action( 'wp_head', array( self::class, 'print_wait' ), 1 );

		add_action(
			'rest_api_init',
			function (): void {
				( new EffectsController( $this->effects() ) )->register_routes();
			}
		);

		add_filter( 'script_module_data_' . self::RUNTIME_ID, array( $this, 'runtime_data' ) );
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_canvas_styles' ) );
	}

	/**
	 * Settings the runtime needs. Printed as JSON next to the module, only when it is used.
	 *
	 * @param array<string,mixed> $data Data to process.
	 * @return array<string,mixed>
	 */
	public function runtime_data( array $data ): array {
		$resolved               = $this->plugin->resolver()->resolve( 'motion.reduceOnMobile', new Context() );
		$data['simplifyMobile'] = ! empty( $resolved['value'] );
		$data['mobileMax']      = 781;
		$data['revealStart']    = 85;
		return $data;
	}

	/**
	 * Blocks with an entrance stay hidden from the first paint until the runtime has taken
	 * them over, so they do not show, vanish and then come in. The runtime is a module and
	 * starts after the first paint; it removes the class when it has set every block up.
	 * Without the runtime (blocked script, error) the blocks show after 4 seconds; visitors
	 * who prefer reduced motion are never held back.
	 */
	public static function print_wait(): void {
		if ( is_admin() ) {
			return;
		}
		echo '<style id="neco-motion-wait">.neco-motion-wait .neco-rv:not(.is-neco-in){opacity:0!important}</style>' . "\n";
		echo '<script id="neco-motion-wait-js">' . self::wait_script() . '</script>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- fixed script.
	}

	/**
	 * The small script of print_wait() (separate so tests can read it).
	 */
	public static function wait_script(): string {
		return '(function(d,w){if(w.matchMedia&&w.matchMedia("(prefers-reduced-motion: reduce)").matches){return;}var h=d.documentElement;h.classList.add("neco-motion-wait");w.setTimeout(function(){h.classList.remove("neco-motion-wait");},4000);})(document,window);';
	}

	/**
	 * Return the motion runtime cache version.
	 */
	private function runtime_version(): string {
		$asset = NECO_DIR . 'build/motion-runtime.asset.php';
		if ( is_readable( $asset ) ) {
			$info = require $asset;
			if ( is_array( $info ) && isset( $info['version'] ) ) {
				return (string) $info['version'];
			}
		}
		return NECO_VERSION;
	}

	/**
	 * Editor panel and the dictionary it needs.
	 */
	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/motion-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script(
			self::EDITOR_HANDLE,
			NECO_URL . 'build/motion-editor.js',
			$asset['dependencies'] ?? array(),
			$asset['version'] ?? NECO_VERSION,
			true
		);
		if ( is_readable( NECO_DIR . 'build/motion-editor.css' ) ) {
			wp_enqueue_style( self::EDITOR_HANDLE, NECO_URL . 'build/motion-editor.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );

		// The effect gallery draws live samples in the editor screen itself (outside the canvas).
		$base = $this->url() . 'assets/';
		wp_enqueue_style( 'neco-motion-ui-base', $base . 'core.css', array(), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-ui-reveal', $base . 'reveal.css', array( 'neco-motion-ui-base' ), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-ui-loop', $base . 'loop.css', array( 'neco-motion-ui-base' ), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-ui-interact', $base . 'interact.css', array( 'neco-motion-ui-base' ), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-ui-static', $base . 'static.css', array(), NECO_VERSION );

		$effects = array();
		foreach ( $this->effects()->all() as $effect ) {
			if ( 'ready' !== $effect['status'] ) {
				continue;
			}
			$effects[] = array(
				'id'            => $effect['id'],
				'label'         => $effect['label'],
				'category'      => $effect['category'],
				'targets'       => $effect['targets'],
				'flags'         => $effect['flags'] ?? array(),
				'cost'          => (int) ( $effect['cost'] ?? 1 ),
				'reducedMotion' => $effect['reducedMotion'],
				'params'        => $effect['params'],
			);
		}
		$data = array(
			'canEdit'     => current_user_can( 'neco_edit_effects' ),
			'effects'     => $effects,
			'easings'     => $this->effects()->easings(),
			'filters'     => array_keys( Fx::FILTERS ),
			'masks'       => Fx::MASKS,
			'dividers'    => Fx::DIVIDERS,
			'blends'      => Fx::BLEND,
			'splitBlocks' => Fx::SPLIT_BLOCKS,
			'neco'        => ThemeCompat::is_neco_theme(),
		);
		wp_add_inline_script( self::EDITOR_HANDLE, 'window.necoMotion = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}

	/**
	 * Effect styles inside the editor canvas (an iframe), so the preview matches the public page.
	 */
	public function enqueue_canvas_styles(): void {
		if ( ! is_admin() ) {
			return;
		}
		$base = $this->url() . 'assets/';
		wp_enqueue_style( 'neco-motion-base', $base . 'core.css', array(), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-reveal', $base . 'reveal.css', array( 'neco-motion-base' ), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-loop', $base . 'loop.css', array( 'neco-motion-base' ), NECO_VERSION );
		wp_enqueue_style( 'neco-motion-static', $base . 'static.css', array(), NECO_VERSION );
		// Hover looks, so "ホバー" in the design bar and the effect gallery preview show them in the canvas.
		wp_enqueue_style( 'neco-motion-interact', $base . 'interact.css', array( 'neco-motion-base' ), NECO_VERSION );
	}

	/**
	 * Return the motion asset usage collector.
	 *
	 * @return array<string,int>
	 */
	public function usage(): array {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$count = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_status NOT IN ('trash','auto-draft','inherit') AND post_content LIKE %s",
				'%' . $wpdb->esc_like( '"necoFx"' ) . '%'
			)
		);
		return array( __( 'エフェクトを使っている投稿・テンプレート', 'wp-neco' ) => $count );
	}
}
