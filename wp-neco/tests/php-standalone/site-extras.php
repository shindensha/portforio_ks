<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of: page transitions, the AI setup guide of the
 * AIアシスト screen, theme block patterns, the theme's color variations and "枠の中の画像をそろえる"
 * on standard blocks.
 * Run: php tests/php-standalone/site-extras.php
 */

namespace WPNeco {
	/** Stand-in for the plugin: no keys stored. */
	final class Plugin {
		public static function instance(): self {
			return new self();
		}
		public function secrets(): object {
			return new class() {
				public function has( string $key ): bool {
					return 'assist.gemini' === $key && ! empty( $GLOBALS['neco_test_gemini'] );
				}
				public function uses_dedicated_key(): bool {
					return false;
				}
			};
		}
	}
}

namespace WPNeco\Core {
	/** Stand-in for the module base class. */
	abstract class Module {
		/** @var object */
		public $plugin;
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
	require __DIR__ . '/wp-stubs.php';
	function home_url( $p = '' ) {
		return 'https://example.test' . $p;
	}
	function wp_parse_url( $url, $component = -1 ) {
		return parse_url( (string) $url, $component );
	}
	function esc_html_e( $s ) {
		echo htmlspecialchars( (string) $s, ENT_QUOTES );
	}
	require __DIR__ . '/../../plugin/src/Modules/Motion/SiteMotion.php';
	require __DIR__ . '/../../plugin/src/Modules/Assist/Providers.php';
	require __DIR__ . '/../../plugin/src/Modules/Assist/SettingsScreen.php';
	require __DIR__ . '/../../plugin/src/Modules/Fonts/SiteFonts.php';
	if ( ! function_exists( 'sanitize_key' ) ) {
		function sanitize_key( $s ) {
			return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $s ) );
		}
	}

	// ---------- Page transitions ----------
	$list = WPNeco\Modules\Motion\SiteMotion::TRANSITIONS;
	check( 'about ten page transitions', count( $list ) >= 10, (string) count( $list ) );
	check( 'the first ones keep their names', isset( $list['fade'], $list['slide'], $list['zoom'] ) );
	foreach ( $list as $name => $t ) {
		$css = WPNeco\Modules\Motion\SiteMotion::transition_css( $name );
		check( "transition $name", str_starts_with( $css, '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}' ) && str_contains( $css, '@keyframes neco-vt-out{' ) && str_contains( $css, '@keyframes neco-vt-in{' ) && substr_count( $css, '{' ) === substr_count( $css, '}' ) && '' !== $t[0] );
	}
	check( 'wipe keeps the old page under the new one', str_contains( WPNeco\Modules\Motion\SiteMotion::transition_css( 'wipe' ), 'z-index:1' ) );
	$sm = WPNeco\Modules\Motion\SiteMotion::class;
	check( 'speed: standard keeps the durations', str_contains( $sm::transition_css( 'fade' ), 'neco-vt-out 280ms' ) && str_contains( $sm::transition_css( 'fade' ), 'neco-vt-in 360ms' ) );
	check( 'speed: "slower" doubles them, "fast" shortens them', str_contains( $sm::transition_css( 'fade', 'slower' ), 'neco-vt-out 560ms' ) && str_contains( $sm::transition_css( 'fade', 'slower' ), 'neco-vt-in 720ms' ) && str_contains( $sm::transition_css( 'fade', 'fast' ), 'neco-vt-out 210ms' ) );
	check( 'speed: flip keeps its delay in step', str_contains( $sm::transition_css( 'flip', 'slow' ), 'animation-delay:324ms' ) );
	$back = $sm::transition_css( 'slide-left', 'normal', true );
	check( 'going back plays the motion the other way', str_contains( $back, 'html:active-view-transition-type(back)::view-transition-old(root){animation:neco-vt-in 300ms' ) && str_contains( $back, 'reverse both' ) && substr_count( $back, '{' ) === substr_count( $back, '}' ) );
	check( 'reveal effects (wipe…) are not reversed', ! str_contains( $sm::transition_css( 'wipe', 'normal', true ), 'active-view-transition-type' ) );
	check( 'the back script marks only history going back', str_contains( $sm::back_script(), 'navigationType!=="traverse"' ) && str_contains( $sm::back_script(), 'types.add("back")' ) && str_contains( $sm::back_script(), 'pagereveal' ) && str_contains( $sm::back_script(), 'pageswap' ) );
	$head = $sm::transition_css( 'fade', 'normal', false, true );
	check( 'header kept still: its own transition name', str_contains( $head, 'view-transition-name:neco-header' ) && str_contains( $head, '::view-transition-group(neco-header)' ) );
	check( 'five loaders adapted from Skills', array( 'bounce', 'orbit', 'stroke', 'skeleton', 'spring' ) === $sm::SKILL_LOADERS );
	foreach ( array( 'itallstartedwithaidea-agent-skills', 'dylantarre-animation-principles', 'dembrandt-skills' ) as $lic ) {
		$text = (string) @file_get_contents( __DIR__ . "/../../plugin/licenses/$lic.txt" );
		check( "license notice: $lic", str_contains( $text, 'MIT License' ) && str_contains( $text, 'Permission is hereby granted' ) && str_contains( $text, 'commit ' ) );
	}
	$registry2 = json_decode( (string) file_get_contents( __DIR__ . '/../../plugin/data/registry/studio.json' ), true );
	$ids       = array_column( $registry2['settings'], null, 'id' );
	check( 'design studio: speed, back, header, cursor hover and replace', isset( $ids['studio.site.transitionSpeed'], $ids['studio.site.transitionBack'], $ids['studio.site.transitionHeader'], $ids['studio.site.cursorHover'], $ids['studio.site.hideSystem'] ) && array_keys( $sm::SPEEDS ) === $ids['studio.site.transitionSpeed']['options'] );
	check( 'design studio: the new loaders are offered', array() === array_diff( $sm::SKILL_LOADERS, $ids['studio.site.loader']['options'] ) );

	// ---------- AI setup guide ----------
	$settings = array(
		'provider' => '',
		'models'   => array(
			'openai'    => '',
			'anthropic' => '',
			'gemini'    => '',
			'ollama'    => '',
		),
	);
	ob_start();
	WPNeco\Modules\Assist\SettingsScreen::guide( $settings, false );
	$html = (string) ob_get_clean();
	check( 'guide: nothing connected yet, steps open', str_contains( $html, '接続先（API キーまたはローカルLLM）を登録 <strong>（まだ）' ) && str_contains( $html, '<details open>' ) );
	foreach ( array( '使う AI を決める', 'API キーを取る', 'キーをこの画面に登録する', 'モデルを選ぶ', '使いすぎを防ぐ上限を決める', 'エディターで使う', 'うまくいかないとき' ) as $step ) {
		check( "guide step: $step", str_contains( $html, "<li><strong>$step</strong>" ) );
	}
	foreach ( array( 'https://platform.openai.com/api-keys', 'https://console.anthropic.com/settings/keys', 'https://aistudio.google.com/apikey', 'https://ollama.com/download' ) as $url ) {
		check( "guide link $url", str_contains( $html, 'href="' . $url . '" target="_blank" rel="noopener noreferrer"' ) );
	}
	check( 'guide: wp-config constant names', str_contains( $html, 'NECO_ASSIST_OPENAI_KEY' ) && str_contains( $html, 'NECO_SECRET_KEY' ) );
	check( 'guide: the site address for OLLAMA_ORIGINS', str_contains( $html, '<code>https://example.test</code>' ) );
	$GLOBALS['neco_test_gemini'] = true;
	$settings['provider']         = 'gemini';
	$settings['models']['gemini'] = 'gemini-model';
	ob_start();
	WPNeco\Modules\Assist\SettingsScreen::guide( $settings, false );
	$ready = (string) ob_get_clean();
	check( 'guide: ready state folds the steps', str_contains( $ready, '接続先を登録（いま：Google Gemini） <strong>（完了）' ) && str_contains( $ready, '<details>' ) && ! str_contains( $ready, '<details open>' ) );
	check( 'guide: encryption key is a recommendation', str_contains( $ready, '暗号化専用の鍵（NECO_SECRET_KEY）を設定 <strong>（推奨・任意）' ) );

	// ---------- Theme patterns ----------
	$files = glob( __DIR__ . '/../../theme/patterns/*.php' );
	check( 'theme patterns exist', count( $files ) >= 15 );
	foreach ( $files as $file ) {
		$out = shell_exec( 'php -l ' . escapeshellarg( $file ) . ' 2>&1' );
		check( 'php syntax ' . basename( $file ), str_contains( (string) $out, 'No syntax errors' ) );
	}

	// ---------- Site fonts ----------
	$F = WPNeco\Modules\Fonts\SiteFonts::class;
	check( 'font slug from both forms', 'noto-sans-jp' === $F::slug( 'var:preset|font-family|noto-sans-jp' ) && 'kaisei' === $F::slug( 'var(--wp--preset--font-family--kaisei)' ) && '' === $F::slug( 'Arial, sans-serif' ) );
	$entry = $F::entry(
		array( 'slug' => 'zen-maru', 'name' => 'Zen Maru Gothic', 'fontFamily' => '"Zen Maru Gothic", sans-serif' ),
		array( array( 'fontFamily' => 'Zen Maru Gothic', 'fontWeight' => '400', 'fontStyle' => 'normal', 'src' => 'https://example.test/zen.woff2' ), array( 'fontWeight' => '700' ) )
	);
	check( 'font library family becomes a theme.json entry (faces without files dropped)', 'zen-maru' === $entry['slug'] && 1 === count( $entry['fontFace'] ) && 'https://example.test/zen.woff2' === $entry['fontFace'][0]['src'] );
	$json = $F::apply(
		array(
			'version'  => 3,
			'settings' => array( 'typography' => array( 'fontFamilies' => array( 'custom' => array( array( 'slug' => 'kaisei', 'name' => 'Kaisei' ) ) ) ) ),
			'styles'   => array( 'color' => array( 'text' => '#111' ) ),
		),
		'zen-maru',
		'kaisei',
		array( $entry )
	);
	check( 'body and heading typefaces set', 'var:preset|font-family|zen-maru' === $json['styles']['typography']['fontFamily'] && 'var:preset|font-family|kaisei' === $json['styles']['elements']['heading']['typography']['fontFamily'] );
	check( 'chosen library family activated once, others kept', 2 === count( $json['settings']['typography']['fontFamilies']['custom'] ) && '#111' === $json['styles']['color']['text'] && true === $json['isGlobalStylesUserThemeJSON'] );
	$again = $F::apply( $json, '', 'kaisei', array( $entry ) );
	check( 'theme default removes the body choice; no double activation', ! isset( $again['styles']['typography']['fontFamily'] ) && 2 === count( $again['settings']['typography']['fontFamilies']['custom'] ) );

	// ---------- Design studio transitions = motion settings ----------
	$registry = json_decode( (string) file_get_contents( __DIR__ . '/../../plugin/data/registry/studio.json' ), true );
	$field    = array_values( array_filter( $registry['settings'], static fn( $f ) => 'studio.site.transition' === $f['id'] ) )[0];
	check( 'design studio offers the same page transitions', array_slice( $field['options'], 1 ) === array_keys( $list ) && count( $field['studio']['labels'] ) === count( $field['options'] ) );

	// ---------- Color variations ----------
	$lum = static function ( string $hex ): float {
		$c = array_map( static fn( $h ) => hexdec( $h ) / 255, str_split( ltrim( $hex, '#' ), 2 ) );
		$c = array_map( static fn( $v ) => $v <= 0.03928 ? $v / 12.92 : ( ( $v + 0.055 ) / 1.055 ) ** 2.4, $c );
		return 0.2126 * $c[0] + 0.7152 * $c[1] + 0.0722 * $c[2];
	};
	$ratio  = static fn( string $a, string $b ): float => ( max( $lum( $a ), $lum( $b ) ) + 0.05 ) / ( min( $lum( $a ), $lum( $b ) ) + 0.05 );
	$styles = glob( __DIR__ . '/../../theme/styles/*.json' );
	check( 'eleven color variations', count( $styles ) >= 11, (string) count( $styles ) );
	foreach ( array( 'forest', 'ocean', 'sakura', 'citrus', 'midnight', 'lavender' ) as $slug ) {
		$data = json_decode( (string) file_get_contents( __DIR__ . "/../../theme/styles/$slug.json" ), true );
		$p    = array_column( $data['settings']['color']['palette'], 'color', 'slug' );
		check( "$slug: all 14 colors", 14 === count( $p ) && ! empty( $data['title'] ) );
		check( "$slug: text and accents readable (4.5:1)", $ratio( $p['contrast'], $p['base'] ) >= 4.5 && $ratio( $p['contrast-2'], $p['base'] ) >= 4.5 && $ratio( $p['accent-1'], $p['base'] ) >= 4.5 && $ratio( $p['accent-2'], $p['base'] ) >= 4.5 );
	}

	// ---------- 枠の中の画像をそろえる (standard blocks) ----------
	if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
		/** Minimal stand-in: first tag, class and style. */
		final class WP_HTML_Tag_Processor {
			private string $html;
			private array $add  = array();
			private ?string $style = null;
			public function __construct( string $html ) {
				$this->html = $html;
			}
			public function next_tag(): bool {
				return (bool) preg_match( '/<[a-z]/i', $this->html );
			}
			public function add_class( string $c ): void {
				$this->add[] = $c;
			}
			public function get_attribute( string $n ) {
				return preg_match( '/^[^>]*?\\s' . $n . '="([^"]*)"/', $this->html, $m ) ? html_entity_decode( $m[1] ) : null;
			}
			public function set_attribute( string $n, string $v ): void {
				$this->style = $v;
			}
			public function get_updated_html(): string {
				$h = $this->html;
				if ( $this->add ) {
					$h = preg_replace( '/^([^>]*?\\sclass=")/', '$1' . implode( ' ', $this->add ) . ' ', $h, 1 );
				}
				if ( null !== $this->style ) {
					$v = htmlspecialchars( $this->style, ENT_QUOTES );
					$h = preg_match( '/^[^>]*?\\sstyle="/', $h ) ? preg_replace( '/^([^>]*?\\sstyle=")[^"]*/', '${1}' . $v, $h, 1 ) : preg_replace( '/^(<[a-z0-9]+)/i', '$1 style="' . $v . '"', $h, 1 );
				}
				return $h;
			}
		}
	}
	require __DIR__ . '/../../plugin/src/Modules/Blocks/Module.php';
	$box = WPNeco\Modules\Blocks\Module::class;
	check( 'box media: off without the setting', null === $box::box_media_style( null ) && null === $box::box_media_style( array( 'on' => false ) ) );
	$st = $box::box_media_style( array( 'on' => true ) );
	check( 'box media: 4:3 and whole image by default', 'has-box-media' === $st[0] && str_contains( $st[1], '--neco-box-ratio:4 / 3' ) && str_contains( $st[1], '--neco-box-fit:contain' ), $st[1] );
	$st = $box::box_media_style( array( 'on' => true, 'ratio' => 'auto', 'fit' => 'cover', 'bg' => '#ffeedd' ) );
	check( 'box media: original ratio with cover, color', str_contains( $st[1], '--neco-box-ratio:auto' ) && str_contains( $st[1], '--neco-box-fit:cover' ) && str_contains( $st[1], '--neco-box-bg:#ffeedd' ), $st[1] );
	$st = $box::box_media_style( array( 'on' => true, 'ratio' => '1;x', 'fit' => 'evil', 'bg' => 'red;background:url(x)' ) );
	check( 'box media: bad values fall back and are not output', str_contains( $st[1], '--neco-box-ratio:4 / 3' ) && str_contains( $st[1], '--neco-box-fit:contain' ) && ! str_contains( $st[1], 'url' ), $st[1] );
	$used   = array();
	$module = ( new ReflectionClass( $box ) )->newInstanceWithoutConstructor();
	$module->plugin = new class( $used ) {
		private array $used;
		public function __construct( array &$used ) {
			$this->used = &$used;
		}
		public function assets(): object {
			$used = &$this->used;
			return new class( $used ) {
				private array $u;
				public function __construct( array &$u ) {
					$this->u = &$u;
				}
				public function use( string $f ): void {
					$this->u[] = $f;
				}
			};
		}
	};
	$grid = '<div class="wp-block-group is-layout-grid" style="padding:10px"><figure class="wp-block-image"><img src="a.jpg"/></figure></div>';
	$out  = $module->render_box_media( $grid, array( 'blockName' => 'core/group', 'attrs' => array( 'necoBoxMedia' => array( 'on' => true, 'ratio' => '1/1' ) ) ) );
	check( 'grid: class and variables added to the wrapper', str_contains( $out, 'class="has-box-media wp-block-group' ) && str_contains( $out, 'style="padding:10px;--neco-box-ratio:1 / 1;--neco-box-fit:contain;"' ), $out );
	check( 'grid: the feature CSS is loaded', in_array( 'blocks:box-media', $used, true ) );
	check( 'grid without the setting: unchanged', $grid === $module->render_box_media( $grid, array( 'blockName' => 'core/group', 'attrs' => array() ) ) );
	check( 'other blocks: unchanged', $grid === $module->render_box_media( $grid, array( 'blockName' => 'core/cover', 'attrs' => array( 'necoBoxMedia' => array( 'on' => true ) ) ) ) );
	// スマホでは縦に並べる (row / grid groups).
	$row = '<div class="wp-block-group is-layout-flex"><div>a</div><div>b</div></div>';
	$out = $module->render_stack_mobile( $row, array( 'blockName' => 'core/group', 'attrs' => array( 'necoStackMobile' => true, 'layout' => array( 'type' => 'flex' ) ) ) );
	check( 'row with "stack on phones": class added and CSS loaded', str_contains( $out, 'class="neco-stack-sp wp-block-group' ) && in_array( 'blocks:stack-mobile', $used, true ), $out );
	check( 'grid with "stack on phones": class added', str_contains( $module->render_stack_mobile( $row, array( 'blockName' => 'core/group', 'attrs' => array( 'necoStackMobile' => true, 'layout' => array( 'type' => 'grid' ) ) ) ), 'neco-stack-sp' ) );
	check( 'vertical stack / no setting: unchanged', $row === $module->render_stack_mobile( $row, array( 'blockName' => 'core/group', 'attrs' => array( 'necoStackMobile' => true, 'layout' => array( 'type' => 'flex', 'orientation' => 'vertical' ) ) ) ) && $row === $module->render_stack_mobile( $row, array( 'blockName' => 'core/group', 'attrs' => array( 'layout' => array( 'type' => 'flex' ) ) ) ) );
	$args = $module->writing_mode_attribute( array( 'attributes' => array() ), 'core/columns' );
	check( 'columns: attribute declared', 'object' === ( $args['attributes']['necoBoxMedia']['type'] ?? '' ) );
	$args = $module->writing_mode_attribute( array( 'attributes' => array() ), 'core/group' );
	check( 'group: "stack on phones" attribute declared', 'boolean' === ( $args['attributes']['necoStackMobile']['type'] ?? '' ) );

	// 均等割り付け: class at render (paragraph, group), CSS loaded, attribute declared.
	$para = '<p class="has-large-font-size">文章</p>';
	$out  = $module->render_justify( $para, array( 'blockName' => 'core/paragraph', 'attrs' => array( 'necoJustify' => true ) ) );
	check( 'justify: paragraph gets the class, CSS loaded', str_contains( $out, 'class="neco-justify has-large-font-size"' ) && in_array( 'blocks:justify', $used, true ), $out );
	check( 'justify: group gets the class', str_contains( $module->render_justify( $row, array( 'blockName' => 'core/group', 'attrs' => array( 'necoJustify' => true ) ) ), 'neco-justify' ) );
	check( 'justify: off / other blocks unchanged', $para === $module->render_justify( $para, array( 'blockName' => 'core/paragraph', 'attrs' => array() ) ) && $para === $module->render_justify( $para, array( 'blockName' => 'core/button', 'attrs' => array( 'necoJustify' => true ) ) ) );
	$args = $module->writing_mode_attribute( array( 'attributes' => array() ), 'core/paragraph' );
	check( 'justify: attribute declared on paragraphs', 'boolean' === ( $args['attributes']['necoJustify']['type'] ?? '' ) );

	echo $failures ? "\n$failures FAILED\n" : "\nall site extra checks passed\n";
	exit( $failures ? 1 : 0 );
}
