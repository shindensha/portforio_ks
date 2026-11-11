<?php
/**
 * Plugin Name:       Midashi Designs
 * Description:       30種類のデザインから選べる、H2・H3・H4対応の見出しブロックです。キーカラー設定・自動連番・登場アニメーションに対応。
 * Version:           2.0.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            Midashi Designs
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       midashi-designs
 *
 * @package MidashiDesigns
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'MJH_VERSION', '2.0.0' );
define( 'MJH_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'MJH_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

/**
 * Return the heading designs (slug => label).
 *
 * @return array<string,string>
 */
function mjh_get_design_labels() {
	return array(
		'left-line'       => '左ライン',
		'underline'       => 'アクセント下線',
		'double-line'     => 'ダブルライン',
		'modern-frame'    => 'モダンフレーム',
		'ribbon'          => 'リボン',
		'brackets'        => 'ブラケット',
		'dot-line'        => 'ドットライン',
		'corner'          => 'コーナー',
		'center-line'     => 'センターライン',
		'level-label'     => 'レベルラベル',
		'circle-accent'   => 'サークルアクセント',
		'ring-number'     => 'リングナンバー',
		'triangle'        => 'トライアングル',
		'diamond'         => 'ダイヤモンド',
		'square-stack'    => 'スクエアスタック',
		'hexagon-number'  => 'ヘキサゴンナンバー',
		'big-number'      => 'ビッグナンバー',
		'step-label'      => 'ステップラベル',
		'shapes-trio'     => 'ジオメトリック',
		'slash'           => 'スラッシュ',
		'stripe-band'     => 'ストライプ',
		'gradient-band'   => 'グラデーション',
		'neo-brutal'      => 'ネオブルータル',
		'glow-line'       => 'グローライン',
		'orbit'           => 'オービット',
		'tag-number'      => 'タグナンバー',
		'frame-offset'    => 'オフセットフレーム',
		'chapter'         => 'チャプター',
		'bubble'          => '吹き出し',
		'marker'          => 'マーカー',
	);
}

/**
 * Return the allowed heading design slugs.
 *
 * @return string[]
 */
function mjh_get_designs() {
	return array_keys( mjh_get_design_labels() );
}

/**
 * Designs that display a number (auto counter or custom text).
 *
 * @return string[]
 */
function mjh_get_counted_designs() {
	return array( 'ring-number', 'hexagon-number', 'big-number', 'step-label', 'tag-number', 'chapter' );
}

/**
 * Entrance animations (slug => label).
 *
 * @return array<string,string>
 */
function mjh_get_animations() {
	return array(
		'none'    => 'なし',
		'fade'    => 'フェードアップ',
		'slide'   => 'スライドクロス（装飾←／文字→）',
		'draw'    => 'ドロー（線が伸びて文字が現れる）',
		'curtain' => 'カーテン（帯が横切って文字が出現）',
		'chars'   => '一文字ずつ',
		'zoom'    => 'ブラーズーム',
		'pop'     => 'ポップ（文字の後に装飾が弾む）',
	);
}

/**
 * Default plugin options.
 *
 * @return array
 */
function mjh_get_option_defaults() {
	return array(
		'key_color' => '#2563eb',
		'sub_color' => '#06b6d4',
		'animation' => 'none',
	);
}

/**
 * Saved plugin options merged with defaults.
 *
 * @return array
 */
function mjh_get_options() {
	$options = get_option( 'mjh_options', array() );
	if ( ! is_array( $options ) ) {
		$options = array();
	}
	return wp_parse_args( $options, mjh_get_option_defaults() );
}

/**
 * Sanitize a hexadecimal color. Returns '' when invalid.
 *
 * @param string $color Raw color value.
 * @return string
 */
function mjh_sanitize_color( $color ) {
	$color = sanitize_hex_color( (string) $color );
	return $color ? $color : '';
}

/**
 * Global CSS variables for the key colors.
 *
 * @return string
 */
function mjh_get_global_css() {
	$options = mjh_get_options();
	$key     = mjh_sanitize_color( $options['key_color'] );
	$sub     = mjh_sanitize_color( $options['sub_color'] );

	return sprintf(
		':root{--mjh-global-key:%s;--mjh-global-sub:%s;}',
		$key ? $key : '#2563eb',
		$sub ? $sub : '#06b6d4'
	);
}

/**
 * Build the heading markup used by the block and shortcode.
 *
 * @param array  $attributes Heading attributes.
 * @param string $content    Optional content passed by WordPress.
 * @param bool   $is_block   Whether block wrapper attributes should be added.
 * @return string
 */
function mjh_render_heading( $attributes, $content = '', $is_block = true ) {
	$options = mjh_get_options();

	$level = isset( $attributes['level'] ) ? (int) $attributes['level'] : 2;
	if ( ! in_array( $level, array( 2, 3, 4 ), true ) ) {
		$level = 2;
	}

	$design = isset( $attributes['design'] ) ? sanitize_key( $attributes['design'] ) : 'left-line';
	if ( ! in_array( $design, mjh_get_designs(), true ) ) {
		$design = 'left-line';
	}

	$animation = isset( $attributes['animation'] ) ? sanitize_key( $attributes['animation'] ) : '';
	if ( '' === $animation ) {
		$animation = sanitize_key( $options['animation'] );
	}
	if ( ! array_key_exists( $animation, mjh_get_animations() ) ) {
		$animation = 'none';
	}

	$accent = mjh_sanitize_color( isset( $attributes['accentColor'] ) ? $attributes['accentColor'] : '' );
	$sub    = mjh_sanitize_color( isset( $attributes['subColor'] ) ? $attributes['subColor'] : '' );

	$heading_text = isset( $attributes['content'] ) ? $attributes['content'] : $content;
	$heading_text = wp_kses( $heading_text, array( 'br' => array(), 'em' => array(), 'strong' => array(), 's' => array(), 'mark' => array() ) );

	$is_counted = in_array( $design, mjh_get_counted_designs(), true );

	$classes = array( 'mjh-heading-wrap', 'mjh-style-' . $design );
	if ( $is_counted ) {
		$classes[] = 'mjh-counted';
	}
	if ( 'none' !== $animation ) {
		$classes[] = 'mjh-anim';
		$classes[] = 'mjh-anim-' . $animation;
	}
	if ( ! empty( $attributes['className'] ) ) {
		$custom_classes = preg_split( '/\s+/', $attributes['className'] );
		foreach ( $custom_classes as $custom_class ) {
			$custom_class = sanitize_html_class( $custom_class );
			if ( $custom_class ) {
				$classes[] = $custom_class;
			}
		}
	}

	$style = '';
	if ( $accent ) {
		$style .= '--mjh-accent:' . $accent . ';';
	}
	if ( $sub ) {
		$style .= '--mjh-sub:' . $sub . ';';
	}

	$wrapper_attributes = array(
		'class'      => implode( ' ', array_unique( $classes ) ),
		'data-level' => 'H' . $level,
	);
	if ( $style ) {
		$wrapper_attributes['style'] = $style;
	}

	if ( ! $is_block && ! empty( $attributes['anchor'] ) ) {
		$wrapper_attributes['id'] = sanitize_title( $attributes['anchor'] );
	}

	if ( $is_block ) {
		$wrapper = get_block_wrapper_attributes( $wrapper_attributes );
	} else {
		$pairs = array();
		foreach ( $wrapper_attributes as $name => $value ) {
			$pairs[] = sprintf( '%s="%s"', esc_attr( $name ), esc_attr( $value ) );
		}
		$wrapper = implode( ' ', $pairs );
	}

	$num_attrs = '';
	if ( $is_counted ) {
		$number = isset( $attributes['number'] ) ? trim( sanitize_text_field( (string) $attributes['number'] ) ) : '';
		$label  = isset( $attributes['numberLabel'] ) ? trim( sanitize_text_field( (string) $attributes['numberLabel'] ) ) : '';
		if ( '' !== $number ) {
			$num_attrs .= sprintf( ' data-num="%s"', esc_attr( mb_substr( $number, 0, 8 ) ) );
		}
		if ( '' !== $label ) {
			$num_attrs .= sprintf( ' data-label="%s"', esc_attr( mb_substr( $label, 0, 16 ) ) );
		}
	}

	return sprintf(
		'<div %1$s><h%2$d class="mjh-heading"><span class="mjh-deco mjh-deco--a" aria-hidden="true"></span><span class="mjh-deco mjh-deco--b" aria-hidden="true"></span><span class="mjh-heading__num" aria-hidden="true"%4$s></span><span class="mjh-heading__text">%3$s</span></h%2$d></div>',
		$wrapper,
		$level,
		$heading_text,
		$num_attrs
	);
}

/**
 * Render callback for the dynamic block.
 *
 * @param array  $attributes Block attributes.
 * @param string $content    Saved block content.
 * @return string
 */
function mjh_render_block( $attributes, $content ) {
	return mjh_render_heading( $attributes, $content, true );
}

/**
 * Register block assets and the block itself.
 */
function mjh_register_block() {
	wp_register_script(
		'mjh-block-editor',
		MJH_PLUGIN_URL . 'assets/js/editor.js',
		array( 'wp-blocks', 'wp-element', 'wp-components', 'wp-block-editor', 'wp-i18n' ),
		MJH_VERSION,
		true
	);

	$options = mjh_get_options();
	wp_add_inline_script(
		'mjh-block-editor',
		'window.mjhSettings = ' . wp_json_encode(
			array(
				'keyColor'   => $options['key_color'],
				'subColor'   => $options['sub_color'],
				'animation'  => $options['animation'],
				'animations' => mjh_get_animations(),
			)
		) . ';',
		'before'
	);

	wp_register_script(
		'mjh-view',
		MJH_PLUGIN_URL . 'assets/js/view.js',
		array(),
		MJH_VERSION,
		false
	);

	wp_register_style(
		'mjh-heading-style',
		MJH_PLUGIN_URL . 'assets/css/style.css',
		array(),
		MJH_VERSION
	);
	wp_add_inline_style( 'mjh-heading-style', mjh_get_global_css() );

	wp_register_style(
		'mjh-heading-editor',
		MJH_PLUGIN_URL . 'assets/css/editor.css',
		array( 'mjh-heading-style' ),
		MJH_VERSION
	);

	register_block_type(
		'midashi-designs/design-heading',
		array(
			'api_version'     => 2,
			'editor_script'   => 'mjh-block-editor',
			'style'           => 'mjh-heading-style',
			'editor_style'    => 'mjh-heading-editor',
			'render_callback' => 'mjh_render_block',
			'attributes'      => array(
				'content'     => array(
					'type'    => 'string',
					'default' => '',
				),
				'level'       => array(
					'type'    => 'number',
					'default' => 2,
				),
				'design'      => array(
					'type'    => 'string',
					'default' => 'left-line',
				),
				'accentColor' => array(
					'type'    => 'string',
					'default' => '',
				),
				'subColor'    => array(
					'type'    => 'string',
					'default' => '',
				),
				'animation'   => array(
					'type'    => 'string',
					'default' => '',
				),
				'number'      => array(
					'type'    => 'string',
					'default' => '',
				),
				'numberLabel' => array(
					'type'    => 'string',
					'default' => '',
				),
			),
			'supports'        => array(
				'anchor'          => true,
				'customClassName' => true,
				'html'            => false,
			),
		)
	);
}
add_action( 'init', 'mjh_register_block' );

/**
 * Make the real heading styles available in the editor sidebar (design picker previews).
 */
function mjh_enqueue_editor_assets() {
	wp_enqueue_style( 'mjh-heading-style' );
	wp_enqueue_style( 'mjh-heading-editor' );
}
add_action( 'enqueue_block_editor_assets', 'mjh_enqueue_editor_assets' );

/**
 * Shortcode handler:
 * [mjh_heading level="h2" design="ring-number" color="#2563eb" sub="#06b6d4" animation="draw" number="" label=""]見出し[/mjh_heading]
 *
 * @param array|string $atts    Shortcode attributes.
 * @param string|null  $content Enclosed heading text.
 * @return string
 */
function mjh_heading_shortcode( $atts, $content = null ) {
	$atts = shortcode_atts(
		array(
			'level'     => 'h2',
			'design'    => 'left-line',
			'color'     => '',
			'sub'       => '',
			'animation' => '',
			'number'    => '',
			'label'     => '',
			'anchor'    => '',
		),
		$atts,
		'mjh_heading'
	);

	$level = (int) str_replace( 'h', '', strtolower( $atts['level'] ) );

	return mjh_render_heading(
		array(
			'content'     => do_shortcode( (string) $content ),
			'level'       => $level,
			'design'      => $atts['design'],
			'accentColor' => $atts['color'],
			'subColor'    => $atts['sub'],
			'animation'   => $atts['animation'],
			'number'      => $atts['number'],
			'numberLabel' => $atts['label'],
			'anchor'      => $atts['anchor'],
		),
		'',
		false
	);
}
add_shortcode( 'mjh_heading', 'mjh_heading_shortcode' );

/**
 * Front-end assets: stylesheet (also for shortcodes) and the animation trigger.
 */
function mjh_enqueue_front_assets() {
	wp_enqueue_style( 'mjh-heading-style' );
	wp_enqueue_script( 'mjh-view' );
}
add_action( 'wp_enqueue_scripts', 'mjh_enqueue_front_assets' );

/* ------------------------------------------------------------------
 * Settings page: 設定 > 見出しデザイン
 * ------------------------------------------------------------------ */

/**
 * Register the option.
 */
function mjh_register_settings() {
	register_setting(
		'mjh_settings',
		'mjh_options',
		array(
			'type'              => 'array',
			'sanitize_callback' => 'mjh_sanitize_options',
			'default'           => mjh_get_option_defaults(),
		)
	);
}
add_action( 'admin_init', 'mjh_register_settings' );

/**
 * Sanitize the options array.
 *
 * @param mixed $input Raw input.
 * @return array
 */
function mjh_sanitize_options( $input ) {
	$defaults = mjh_get_option_defaults();
	$input    = is_array( $input ) ? $input : array();

	$key       = mjh_sanitize_color( isset( $input['key_color'] ) ? $input['key_color'] : '' );
	$sub       = mjh_sanitize_color( isset( $input['sub_color'] ) ? $input['sub_color'] : '' );
	$animation = isset( $input['animation'] ) ? sanitize_key( $input['animation'] ) : 'none';

	return array(
		'key_color' => $key ? $key : $defaults['key_color'],
		'sub_color' => $sub ? $sub : $defaults['sub_color'],
		'animation' => array_key_exists( $animation, mjh_get_animations() ) ? $animation : 'none',
	);
}

/**
 * Add the settings page.
 */
function mjh_add_settings_page() {
	add_options_page(
		'見出しデザイン設定',
		'見出しデザイン',
		'manage_options',
		'midashi-designs',
		'mjh_render_settings_page'
	);
}
add_action( 'admin_menu', 'mjh_add_settings_page' );

/**
 * Link to settings from the plugins list.
 *
 * @param string[] $links Action links.
 * @return string[]
 */
function mjh_plugin_action_links( $links ) {
	array_unshift( $links, sprintf( '<a href="%s">設定</a>', esc_url( admin_url( 'options-general.php?page=midashi-designs' ) ) ) );
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'mjh_plugin_action_links' );

/**
 * Settings page assets.
 *
 * @param string $hook Current admin page.
 */
function mjh_admin_assets( $hook ) {
	if ( 'settings_page_midashi-designs' !== $hook ) {
		return;
	}

	wp_enqueue_style( 'wp-color-picker' );
	wp_enqueue_style( 'mjh-heading-style' );
	wp_enqueue_script( 'mjh-view' );
	wp_enqueue_script( 'wp-color-picker' );

	wp_add_inline_style(
		'mjh-heading-style',
		'.mjh-settings-gallery{display:grid;gap:22px 28px;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));margin-top:16px;max-width:1200px}'
		. '.mjh-settings-card{background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:6px 20px 18px;position:relative}'
		. '.mjh-settings-card__name{color:#646970;font-size:11px;letter-spacing:.04em;margin:10px 0 0}'
		. '.mjh-settings-card .mjh-heading-wrap{margin-block:1.1em .6em}'
		. '.mjh-settings-themes{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}'
		. '.mjh-settings-themes button{align-items:center;background:#fff;border:1px solid #c3c4c7;border-radius:999px;cursor:pointer;display:inline-flex;gap:6px;padding:4px 10px 4px 4px}'
		. '.mjh-settings-themes i{border-radius:50%;display:inline-block;height:20px;width:20px}'
	);

	wp_add_inline_script(
		'wp-color-picker',
		<<<'JS'
jQuery( function ( $ ) {
	var gallery = document.getElementById( 'mjh-gallery' );
	if ( ! gallery ) { return; }

	$( '.mjh-color-field' ).wpColorPicker( {
		change: function ( event, ui ) {
			gallery.style.setProperty( event.target.getAttribute( 'data-var' ), ui.color.toString() );
		}
	} );

	$( '.mjh-settings-themes button' ).on( 'click', function () {
		$( '#mjh-key-color' ).wpColorPicker( 'color', this.getAttribute( 'data-key' ) );
		$( '#mjh-sub-color' ).wpColorPicker( 'color', this.getAttribute( 'data-sub' ) );
	} );

	function play( anim ) {
		gallery.querySelectorAll( '.mjh-heading-wrap' ).forEach( function ( wrap ) {
			wrap.className = wrap.className.replace( /\bmjh-anim(-[a-z]+)?\b/g, '' ).replace( /\s+/g, ' ' ).trim();
			if ( anim && anim !== 'none' ) {
				void wrap.offsetWidth;
				wrap.classList.add( 'mjh-anim', 'mjh-anim-' + anim, 'is-inview' );
				if ( anim === 'chars' && window.MJH ) { window.MJH.split( wrap ); }
			}
		} );
	}

	$( '#mjh-animation' ).on( 'change', function () { play( this.value ); } );
	$( '#mjh-replay' ).on( 'click', function () { play( $( '#mjh-animation' ).val() ); } );
} );
JS
	);
}
add_action( 'admin_enqueue_scripts', 'mjh_admin_assets' );

/**
 * Render the settings page.
 */
function mjh_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	$options = mjh_get_options();
	$themes  = array(
		'オーシャン'     => array( '#2563eb', '#06b6d4' ),
		'サンセット'     => array( '#f43f5e', '#f59e0b' ),
		'フォレスト'     => array( '#15803d', '#a3e635' ),
		'グレープ'       => array( '#7c3aed', '#ec4899' ),
		'シトラス'       => array( '#ea580c', '#facc15' ),
		'ミント'         => array( '#0d9488', '#5eead4' ),
		'ネイビーゴールド' => array( '#1e3a8a', '#d4a017' ),
		'モノトーン'     => array( '#1f2937', '#9ca3af' ),
	);
	?>
	<div class="wrap">
		<h1>見出しデザイン設定</h1>
		<p>サイト全体で使うキーカラー・サブカラーと、登場アニメーションの初期値を設定します。ブロックごとに個別の色・アニメーションを指定した場合はそちらが優先されます。</p>

		<form method="post" action="options.php">
			<?php settings_fields( 'mjh_settings' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="mjh-key-color">キーカラー</label></th>
					<td>
						<input type="text" id="mjh-key-color" class="mjh-color-field" data-var="--mjh-global-key" name="mjh_options[key_color]" value="<?php echo esc_attr( $options['key_color'] ); ?>" data-default-color="#2563eb">
						<p class="description">ライン・図形・ナンバーなど、メインの装飾に使われる色です。</p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="mjh-sub-color">サブカラー</label></th>
					<td>
						<input type="text" id="mjh-sub-color" class="mjh-color-field" data-var="--mjh-global-sub" name="mjh_options[sub_color]" value="<?php echo esc_attr( $options['sub_color'] ); ?>" data-default-color="#06b6d4">
						<p class="description">グラデーションや重なる図形など、アクセントとして組み合わせる色です。</p>
					</td>
				</tr>
				<tr>
					<th scope="row">カラーテーマ</th>
					<td>
						<div class="mjh-settings-themes">
							<?php foreach ( $themes as $name => $pair ) : ?>
								<button type="button" data-key="<?php echo esc_attr( $pair[0] ); ?>" data-sub="<?php echo esc_attr( $pair[1] ); ?>">
									<i style="background:linear-gradient(135deg,<?php echo esc_attr( $pair[0] ); ?> 50%,<?php echo esc_attr( $pair[1] ); ?> 50%)"></i><?php echo esc_html( $name ); ?>
								</button>
							<?php endforeach; ?>
						</div>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="mjh-animation">登場アニメーション（初期値）</label></th>
					<td>
						<select id="mjh-animation" name="mjh_options[animation]">
							<?php foreach ( mjh_get_animations() as $slug => $label ) : ?>
								<option value="<?php echo esc_attr( $slug ); ?>" <?php selected( $options['animation'], $slug ); ?>><?php echo esc_html( $label ); ?></option>
							<?php endforeach; ?>
						</select>
						<button type="button" class="button" id="mjh-replay">プレビュー再生</button>
						<p class="description">ブロック側で「サイト設定に従う」を選んだ見出しに適用されます。</p>
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>

		<h2>デザイン一覧</h2>
		<div id="mjh-gallery" class="mjh-settings-gallery">
			<?php
			foreach ( mjh_get_design_labels() as $slug => $label ) {
				echo '<div class="mjh-settings-card"><p class="mjh-settings-card__name">' . esc_html( $slug . ' — ' . $label ) . '</p>';
				// Rendered with the plugin's own sanitized markup.
				echo mjh_render_heading( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
					array(
						'content'   => 'こだわりの見出しデザイン',
						'level'     => 3,
						'design'    => $slug,
						'animation' => $options['animation'],
					),
					'',
					false
				);
				echo '</div>';
			}
			?>
		</div>
	</div>
	<?php
}
