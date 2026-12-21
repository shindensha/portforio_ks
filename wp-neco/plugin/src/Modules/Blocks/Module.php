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
		'table'         => 'table',
		'ad-slot'       => 'ads',
		'share-buttons' => 'article',
		'balloon'       => 'article',
		'author-box'    => 'article',
	);

	/** Core blocks that accept a vertical writing direction (F09). */
	public const WRITING_MODE_BLOCKS = array( 'core/paragraph', 'core/heading' );

	/** Standard blocks that can frame the images of their boxes ("枠の中の画像をそろえる"). */
	public const BOX_MEDIA_BLOCKS = array( 'core/group', 'core/columns' );

	/** 均等割り付け: text blocks and the containers whose texts follow. */
	public const JUSTIFY_BLOCKS = array( 'core/paragraph', 'core/list', 'core/quote', 'core/verse', 'core/details', 'core/group', 'core/column', 'core/columns', 'core/media-text', 'core/cover' );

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
		add_filter( 'render_block', array( $this, 'render_box_media' ), 10, 2 );
		add_filter( 'render_block', array( $this, 'render_stack_mobile' ), 10, 2 );
		add_filter( 'render_block', array( $this, 'render_justify' ), 10, 2 );
		$this->plugin->assets()->register_feature(
			'blocks:justify',
			array(
				'style'   => $this->url() . 'assets/justify.css',
				'version' => NECO_VERSION,
			)
		);
		$this->plugin->assets()->register_feature(
			'blocks:stack-mobile',
			array(
				'style'   => $this->url() . 'assets/stack-mobile.css',
				'version' => NECO_VERSION,
			)
		);
		$this->plugin->assets()->register_feature(
			'blocks:box-media',
			array(
				'style'   => $this->url() . 'assets/box-media.css',
				'version' => NECO_VERSION,
			)
		);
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
					'toc'       => array(
						'auto'      => Toc::settings()['auto'],
						'postTypes' => Toc::settings()['postTypes'],
					),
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
			wp_enqueue_style( 'neco-blocks-box-media', $this->url() . 'assets/box-media.css', array(), NECO_VERSION );
			wp_enqueue_style( 'neco-blocks-stack-mobile', $this->url() . 'assets/stack-mobile.css', array(), NECO_VERSION );
			wp_enqueue_style( 'neco-blocks-justify', $this->url() . 'assets/justify.css', array(), NECO_VERSION );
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
		if ( in_array( $name, self::JUSTIFY_BLOCKS, true ) && ! isset( $args['attributes']['necoJustify'] ) ) {
			$args['attributes']                = isset( $args['attributes'] ) && is_array( $args['attributes'] ) ? $args['attributes'] : array();
			$args['attributes']['necoJustify'] = array( 'type' => 'boolean' );
		}
		if ( 'core/group' === $name && ! isset( $args['attributes']['necoStackMobile'] ) ) {
			$args['attributes']                    = isset( $args['attributes'] ) && is_array( $args['attributes'] ) ? $args['attributes'] : array();
			$args['attributes']['necoStackMobile'] = array( 'type' => 'boolean' );
		}
		if ( in_array( $name, self::BOX_MEDIA_BLOCKS, true ) && ! isset( $args['attributes']['necoBoxMedia'] ) ) {
			$args['attributes']                 = isset( $args['attributes'] ) && is_array( $args['attributes'] ) ? $args['attributes'] : array();
			$args['attributes']['necoBoxMedia'] = array( 'type' => 'object' );
		}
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
	 * Class and variables of "枠の中の画像をそろえる" for a frame setting (shared with the editor's
	 * preview: packages/blocks-editor/src/box-media.tsx).
	 *
	 * @param mixed $setting necoBoxMedia attribute.
	 * @return array{0:string,1:string}|null Class and style, or null when off.
	 */
	public static function box_media_style( $setting ): ?array {
		if ( ! is_array( $setting ) || empty( $setting['on'] ) ) {
			return null;
		}
		$ratios = array( 'auto', '16/9', '4/3', '1/1', '3/4' );
		$ratio  = in_array( $setting['ratio'] ?? '4/3', $ratios, true ) ? (string) ( $setting['ratio'] ?? '4/3' ) : '4/3';
		$fit    = 'cover' === ( $setting['fit'] ?? 'contain' ) ? 'cover' : 'contain';
		$frame  = 'auto' === $ratio ? ( 'cover' === $fit ? 'auto' : '4 / 3' ) : str_replace( '/', ' / ', $ratio );
		$style  = '--neco-box-ratio:' . $frame . ';--neco-box-fit:' . $fit . ';';
		$bg     = (string) ( $setting['bg'] ?? '' );
		if ( '' !== $bg && preg_match( '/^(#[0-9a-f]{3,8}|rgba?\([0-9.,%\s\/]+\)|var\(--[a-z0-9-]+\))$/i', $bg ) ) {
			$style .= '--neco-box-bg:' . $bg . ';';
		}
		return array( 'has-box-media', $style );
	}

	/**
	 * "枠の中の画像をそろえる" on groups and columns: class and variables added when rendering.
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function render_box_media( $html, array $block ): string {
		$html = (string) $html;
		if ( '' === $html || ! in_array( $block['blockName'] ?? '', self::BOX_MEDIA_BLOCKS, true ) ) {
			return $html;
		}
		$frame = self::box_media_style( $block['attrs']['necoBoxMedia'] ?? null );
		if ( ! $frame ) {
			return $html;
		}
		$processor = new \WP_HTML_Tag_Processor( $html );
		if ( ! $processor->next_tag() ) {
			return $html;
		}
		$processor->add_class( $frame[0] );
		$style = (string) $processor->get_attribute( 'style' );
		$processor->set_attribute( 'style', ( '' !== $style ? rtrim( $style, '; ' ) . ';' : '' ) . $frame[1] );
		$this->plugin->assets()->use( 'blocks:box-media' );
		return $processor->get_updated_html();
	}

	/**
	 * 均等割り付け: class added when rendering (the saved HTML is not changed).
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function render_justify( $html, array $block ): string {
		$html = (string) $html;
		if ( '' === $html || empty( $block['attrs']['necoJustify'] ) || ! in_array( (string) ( $block['blockName'] ?? '' ), self::JUSTIFY_BLOCKS, true ) ) {
			return $html;
		}
		$processor = new \WP_HTML_Tag_Processor( $html );
		if ( ! $processor->next_tag() ) {
			return $html;
		}
		$processor->add_class( 'neco-justify' );
		$this->plugin->assets()->use( 'blocks:justify' );
		return $processor->get_updated_html();
	}

	/**
	 * "スマホでは縦に並べる" on a 横並び / グリッド group: class added when rendering.
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function render_stack_mobile( $html, array $block ): string {
		$html = (string) $html;
		if ( '' === $html || 'core/group' !== ( $block['blockName'] ?? '' ) || empty( $block['attrs']['necoStackMobile'] ) ) {
			return $html;
		}
		$layout = (array) ( $block['attrs']['layout'] ?? array() );
		$type   = (string) ( $layout['type'] ?? '' );
		if ( 'grid' !== $type && ! ( 'flex' === $type && 'vertical' !== ( $layout['orientation'] ?? '' ) ) ) {
			return $html;
		}
		$processor = new \WP_HTML_Tag_Processor( $html );
		if ( ! $processor->next_tag() ) {
			return $html;
		}
		$processor->add_class( 'neco-stack-sp' );
		$this->plugin->assets()->use( 'blocks:stack-mobile' );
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
		SceneStudio::hooks();
		Interactive::hooks();
		Toc::hooks();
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
		$dirs    = glob( NECO_DIR . 'build/blocks/*/block.json' );
		$folders = array_map( static fn( string $file ): string => basename( dirname( $file ) ), is_array( $dirs ) ? $dirs : array() );
		// Registration order is the order inside each inserter category.
		$order = array_flip( array_merge( ...array_values( array_column( self::CATEGORIES, 'blocks' ) ) ) );
		usort(
			$folders,
			static function ( string $a, string $b ) use ( $order ): int {
				$position = ( $order[ $a ] ?? PHP_INT_MAX ) <=> ( $order[ $b ] ?? PHP_INT_MAX );
				return 0 !== $position ? $position : strcmp( $a, $b );
			}
		);
		return $folders;
	}

	/**
	 * Inserter categories of the WP-NECO blocks, by kind, with the blocks of each in the order
	 * they are shown (blocks are registered in this order). "neco" stays for compatibility.
	 */
	public const CATEGORIES = array(
		'neco-layout'      => array(
			'title'  => 'WP-NECO：レイアウト',
			'blocks' => array( 'section', 'container', 'card', 'image-text-box', 'split-cover', 'shaped-cover', 'shape', 'layer', 'layer-item', 'pinned' ),
		),
		'neco-hero'        => array(
			'title'  => 'WP-NECO：ヒーロー・演出',
			'blocks' => array( 'hero', 'hero-slide', 'scene', 'scroll-scene', 'marquee', 'frames' ),
		),
		'neco-text'        => array(
			'title'  => 'WP-NECO：見出し・説明',
			'blocks' => array( 'heading', 'caption-box', 'toc', 'share-buttons', 'balloon', 'author-box', 'steps', 'step', 'timeline', 'timeline-item' ),
		),
		'neco-media'       => array(
			'title'  => 'WP-NECO：画像・動画',
			'blocks' => array( 'gallery', 'slider', 'before-after', 'hotspot', 'panorama', 'video', 'smart-embed' ),
		),
		'neco-data'        => array(
			'title'  => 'WP-NECO：表・データ',
			'blocks' => array( 'table', 'compare', 'compare-column', 'chart', 'calculator', 'post-cards', 'filter-list', 'dynamic-field' ),
		),
		'neco-interactive' => array(
			'title'  => 'WP-NECO：開閉・切り替え',
			'blocks' => array( 'modal', 'flip-card', 'conditional', 'tabs', 'tab' ),
		),
		'neco-site'        => array(
			'title'  => 'WP-NECO：サイト・ナビ・広告',
			'blocks' => array( 'mega-menu', 'language-switcher', 'breadcrumbs', 'floating-cta', 'ad-slot' ),
		),
	);

	/**
	 * WP-NECO categories at the top of the inserter, one per kind of block.
	 *
	 * @param array<int,array<string,mixed>> $categories Categories.
	 * @return array<int,array<string,mixed>>
	 */
	public static function category( array $categories ): array {
		$existing = array_column( $categories, 'slug' );
		$add      = array();
		foreach ( self::CATEGORIES as $slug => $category ) {
			if ( ! in_array( $slug, $existing, true ) ) {
				$add[] = array(
					'slug'  => $slug,
					// phpcs:ignore WordPress.WP.I18n.NonSingularStringLiteralText -- titles listed above.
					'title' => __( $category['title'], 'wp-neco' ),
					'icon'  => null,
				);
			}
		}
		if ( ! in_array( 'neco', $existing, true ) ) {
			$add[] = array(
				'slug'  => 'neco',
				'title' => __( 'WP-NECO：その他', 'wp-neco' ),
				'icon'  => null,
			);
		}
		return array_merge( $add, $categories );
	}
}
