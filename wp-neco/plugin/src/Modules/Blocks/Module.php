<?php
/**
 * Blocks module — WP-NECO blocks (design §7.3).
 *
 * Every block lives in build/blocks/<name>/ (block.json + built scripts). Blocks owned by
 * another module (for example the table) are registered by that module instead, so they
 * follow its on/off switch.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Blocks module — WP-NECO blocks (design §7.3).
 */
final class Module extends BaseModule {

	/** Block folder => module that registers it (when not this one). */
	public const OWNERS = array(
		'table'   => 'table',
		'ad-slot' => 'ads',
	);

	/** Core blocks that accept a vertical writing direction (F09). */
	public const WRITING_MODE_BLOCKS = array( 'core/paragraph', 'core/heading' );

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		add_action( 'init', array( $this, 'register_blocks' ) );
		add_action( 'init', array( PostData::class, 'register_source' ) );
		add_filter( 'block_categories_all', array( self::class, 'category' ) );
		add_action( 'enqueue_block_editor_assets', array( self::class, 'editor_previews' ) );
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_canvas_styles' ) );
		add_filter( 'register_block_type_args', array( self::class, 'writing_mode_attribute' ), 10, 2 );
		add_filter( 'render_block', array( $this, 'render_writing_mode' ), 10, 2 );
		$this->plugin->assets()->register_feature(
			'blocks:vertical',
			array(
				'style'   => $this->url() . 'assets/vertical.css',
				'version' => NECO_VERSION,
			)
		);
	}

	/**
	 * Editor extensions of core blocks (writing direction, …).
	 */
	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/blocks-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( 'neco-blocks-editor', NECO_URL . 'build/blocks-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_set_script_translations( 'neco-blocks-editor', 'wp-neco', NECO_DIR . 'languages' );
		// Data for the M3 blocks' editors (conditional display: languages and roles).
		$languages = array();
		if ( function_exists( 'pll_languages_list' ) ) {
			foreach ( (array) pll_languages_list( array( 'fields' => '' ) ) as $language ) {
				if ( is_object( $language ) ) {
					$languages[] = array(
						'slug' => (string) $language->slug,
						'name' => (string) $language->name,
					);
				}
			}
		}
		$roles = array();
		foreach ( wp_roles()->roles as $slug => $role ) {
			$roles[ $slug ] = translate_user_role( (string) $role['name'] );
		}
		wp_add_inline_script(
			'wp-blocks',
			'window.necoBlocks = ' . wp_json_encode(
				array(
					'languages' => $languages,
					'roles'     => $roles,
				),
				JSON_HEX_TAG | JSON_UNESCAPED_UNICODE
			) . ';',
			'before'
		);
	}

	/**
	 * Styles of the core block extensions inside the editor canvas.
	 */
	public function enqueue_canvas_styles(): void {
		if ( is_admin() ) {
			wp_enqueue_style( 'neco-blocks-vertical', $this->url() . 'assets/vertical.css', array(), NECO_VERSION );
		}
	}

	/**
	 * Declare necoWritingMode on paragraphs and headings (F09, design §7.3.5).
	 *
	 * @param array<string,mixed> $args Block type arguments.
	 * @param string              $name Block name.
	 * @return array<string,mixed>
	 */
	public static function writing_mode_attribute( array $args, string $name ): array {
		if ( in_array( $name, self::WRITING_MODE_BLOCKS, true ) && ! isset( $args['attributes']['necoWritingMode'] ) ) {
			$args['attributes']                    = isset( $args['attributes'] ) && is_array( $args['attributes'] ) ? $args['attributes'] : array();
			$args['attributes']['necoWritingMode'] = array(
				'type' => 'string',
				'enum' => array( 'vertical-rl' ),
			);
		}
		return $args;
	}

	/**
	 * Vertical paragraphs and headings get their class when rendering; the saved HTML is unchanged.
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function render_writing_mode( $html, array $block ): string {
		$html = (string) $html;
		if ( '' === $html || ! in_array( $block['blockName'] ?? '', self::WRITING_MODE_BLOCKS, true ) || 'vertical-rl' !== ( $block['attrs']['necoWritingMode'] ?? '' ) ) {
			return $html;
		}
		$processor = new \WP_HTML_Tag_Processor( $html );
		if ( ! $processor->next_tag() ) {
			return $html;
		}
		$processor->add_class( 'neco-vertical' );
		$this->plugin->assets()->use( 'blocks:vertical' );
		return $processor->get_updated_html();
	}

	/**
	 * Inspector pickers show real designs (the heading design list), so the block's front-end
	 * style is also needed outside the editor canvas.
	 */
	public static function editor_previews(): void {
		$handle = generate_block_asset_handle( 'neco/heading', 'style' );
		if ( wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
		}
	}

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		add_action( 'init', array( ScenePatterns::class, 'register' ), 20 );
		Interactive::hooks();
		add_action(
			'rest_api_init',
			function (): void {
				( new EmbedController( $this->plugin->http() ) )->register_routes();
			}
		);
	}

	/**
	 * Register the server-rendered content blocks.
	 */
	public function register_blocks(): void {
		foreach ( self::folders() as $folder ) {
			if ( isset( self::OWNERS[ $folder ] ) ) {
				continue;
			}
			register_block_type( NECO_DIR . 'build/blocks/' . $folder );
		}
	}

	/**
	 * Return the supported content block directories.
	 *
	 * @return string[] Built block folders.
	 */
	public static function folders(): array {
		$dirs = glob( NECO_DIR . 'build/blocks/*/block.json' );
		return array_map( static fn( string $file ): string => basename( dirname( $file ) ), is_array( $dirs ) ? $dirs : array() );
	}

	/**
	 * A "WP-NECO" category at the top of the inserter.
	 *
	 * @param array<int,array<string,mixed>> $categories Categories.
	 * @return array<int,array<string,mixed>>
	 */
	public static function category( array $categories ): array {
		foreach ( $categories as $category ) {
			if ( 'neco' === ( $category['slug'] ?? '' ) ) {
				return $categories;
			}
		}
		array_unshift(
			$categories,
			array(
				'slug'  => 'neco',
				'title' => 'WP-NECO',
				'icon'  => null,
			)
		);
		return $categories;
	}
}
