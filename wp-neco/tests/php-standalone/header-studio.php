<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for ヘッダー・フッタースタジオ: cleaning of the
 * settings, the header / footer markup and the CSS made from the settings.
 * Run: php tests/php-standalone/header-studio.php [out-dir]
 * With out-dir, sample pages (one per preset and situation) are written for the browser checks.
 */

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
function sanitize_key( $s ) {
	return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $s ) );
}
function wp_parse_url( $url, $component = -1 ) {
	return parse_url( (string) $url, $component );
}
function untrailingslashit( $s ) {
	return rtrim( (string) $s, '/\\' );
}
require __DIR__ . '/../../plugin/src/Modules/Layout/HeaderStudioSettings.php';
require __DIR__ . '/../../plugin/src/Modules/Layout/HeaderStudioRender.php';
require __DIR__ . '/../../plugin/src/Modules/Layout/HeaderStudio.php';
use WPNeco\Modules\Layout\HeaderStudioSettings as S;
use WPNeco\Modules\Layout\HeaderStudioRender as R;

// ---------- Cleaning ----------
$defaults = S::defaults();
$clean    = S::clean( array() );
check( 'defaults load', isset( $defaults['header']['menu']['items'] ) && isset( $defaults['footer']['groups'] ) );
check( 'clean([]) keeps the defaults', $clean['header']['height'] === 80 && $clean['header']['scroll']['mode'] === 'sticky' && $clean['footer']['copyright'] === '© {year} {site}' );
check( 'studio is off until switched on', false === $clean['header']['enabled'] && false === $clean['footer']['enabled'] );

$dirty = S::clean(
	array(
		'header' => array(
			'enabled'  => 'false',
			'height'   => 9999,
			'layout'   => 'evil',
			'bg'       => 'red;}body{display:none',
			'text'     => '#123456',
			'blur'     => '12',
			'menu'     => array(
				'letterSpacing' => '0.123456',
				'hover'         => 'flip',
				'items'         => array(
					array( 'label' => '<b>会社</b>', 'url' => 'javascript:alert(1)', 'lang' => 'JA!', 'children' => array( array( 'label' => '沿革', 'url' => '/history/', 'children' => array( array( 'label' => 'deep', 'url' => '/x/' ) ) ) ) ),
					array( 'label' => '', 'url' => '/no-label/' ),
					'not-an-item',
				),
			),
			'hero'     => array(
				'gradient'  => 'linear-gradient(red, url(http://x))',
				'bgType'    => 'gradient',
				'frontTitle' => "<script>x</script>ようこそ\n",
			),
			'notice'   => array( 'text' => '<i>お知らせ</i>', 'show' => 1 ),
			'scroll'   => array( 'solidAfter' => -50 ),
		),
		'footer' => array(
			'enabled' => 'on',
			'text'    => 'expression(alert(1))',
			'about'   => "1行目\n<script>2行目</script>",
			'groups'  => array( array( 'title' => 'A', 'items' => array( array( 'label' => 'x', 'url' => '/x/' ) ) ), 'bad' ),
		),
		'sns'    => array( array( 'service' => 'x', 'url' => 'https://x.com/neco' ), array( 'service' => 'myspace', 'url' => 'https://m' ) ),
	)
);
check( 'bool "false" is false', false === $dirty['header']['enabled'] );
check( 'bool "on" is true', true === $dirty['footer']['enabled'] );
check( 'numbers are clamped', 240 === $dirty['header']['height'] && 0 === $dirty['header']['scroll']['solidAfter'] );
check( 'numbers from strings', 12 === $dirty['header']['blur'] );
check( 'floats are rounded', 0.123 === $dirty['header']['menu']['letterSpacing'] );
check( 'unknown choices fall back', 'logo-left' === $dirty['header']['layout'] );
check( 'known choices stay', 'flip' === $dirty['header']['menu']['hover'] );
check( 'colors with CSS in them are dropped', '' === $dirty['header']['bg'] && '' === $dirty['footer']['text'] );
check( 'header text color is a color, not free text', '#123456' === $dirty['header']['text'] );
check( 'gradients with url() fall back', $defaults['header']['hero']['gradient'] === $dirty['header']['hero']['gradient'] );
check( 'texts are plain', 'xようこそ' === $dirty['header']['hero']['frontTitle'] || 'ようこそ' === $dirty['header']['hero']['frontTitle'], $dirty['header']['hero']['frontTitle'] );
check( 'notice text is plain text', 'お知らせ' === $dirty['header']['notice']['text'] );
$items = $dirty['header']['menu']['items'];
check( 'menu items without a label are dropped', 1 === count( $items ) );
check( 'menu label is plain', '会社' === $items[0]['label'] );
check( 'javascript: links are dropped', '' === $items[0]['url'] );
check( 'language code is a key', 'ja' === $items[0]['lang'] );
check( 'one level of sub items', 1 === count( $items[0]['children'] ) && array() === $items[0]['children'][0]['children'] );
check( 'footer groups are cleaned', 1 === count( $dirty['footer']['groups'] ) && 'x' === $dirty['footer']['groups'][0]['items'][0]['label'] );
check( 'about keeps lines without tags', "1行目\n2行目" === $dirty['footer']['about'] );
check( 'unknown SNS are dropped', 1 === count( $dirty['sns'] ) && 'https://x.com/neco' === $dirty['sns'][0]['url'] );
check( 'unknown keys are not stored', ! array_key_exists( 'evil', $dirty['header'] ) );
check( 'color helper', '#fff' === S::color( '#fff' ) && 'var(--wp--preset--color--base)' === S::color( 'var(--wp--preset--color--base)' ) && 'rgba(0,0,0,.5)' === S::color( 'rgba(0,0,0,.5)' ) && '' === S::color( 'url(x)' ) );

// Every preset cleans to itself (its values are valid).
foreach ( S::presets() as $preset ) {
	$applied = S::clean( array_replace_recursive( $defaults, $preset['settings'] ) );
	$lost    = array();
	$walk    = static function ( $over, $got, $path ) use ( &$walk, &$lost ) {
		foreach ( $over as $k => $v ) {
			if ( is_array( $v ) && ! array_is_list( $v ) ) {
				$walk( $v, $got[ $k ] ?? array(), "$path.$k" );
			} elseif ( ( $got[ $k ] ?? null ) != $v ) { // phpcs:ignore Universal.Operators.StrictComparisons -- 1 vs 1.0.
				$lost[] = "$path.$k";
			}
		}
	};
	$walk( $preset['settings'], $applied, '' );
	check( "preset {$preset['name']} keeps all its values", ! $lost, implode( ', ', $lost ) );
}

// ---------- Markup ----------
$on                      = $clean;
$on['header']['enabled'] = true;
$on['footer']['enabled'] = true;
$on['sns']               = array(
	array(
		'service' => 'x',
		'url'     => 'https://x.com/neco',
	),
	array(
		'service' => 'instagram',
		'url'     => '',
	),
);
$on['header']['menu']['items'][1]['children'] = array(
	array(
		'label'    => '沿革',
		'url'      => '/about/history/',
		'lang'     => '',
		'children' => array(),
	),
);
$on['header']['menu']['items'][] = array(
	'label'    => 'English',
	'url'      => '/en/',
	'lang'     => 'en',
	'children' => array(),
);
$page = array(
	'title'       => '私たちについて',
	'subtitle'    => '小さな会社です',
	'featured'    => '',
	'isFront'     => false,
	'url'         => '/about/?neco_hs_preview=1',
	'home'        => '/',
	'siteName'    => 'NECO <Site>',
	'tagline'     => 'ねこのサイト',
	'logoUrl'     => '',
	'lang'        => 'ja',
	'languages'   => array(),
	'breadcrumbs' => array(
		array(
			'label' => 'HOME',
			'url'   => '/',
		),
		array(
			'label' => '私たちについて',
			'url'   => '',
		),
	),
	'year'        => '2026',
);
$html = R::header( $on, $page );
check( 'header element with settings classes', str_contains( $html, '<header class="neco-hs neco-hs--logo-left is-menu-right is-scroll-sticky' ) );
check( 'header carries runtime data', str_contains( $html, 'data-neco-hs="{&quot;mode&quot;:&quot;sticky&quot;' ) );
check( 'current page is marked', (bool) preg_match( '#<a href="/about/" aria-current="page" data-label="私たちについて">#u', $html ) );
check( 'sub menu with a toggle', str_contains( $html, 'class="has-sub"' ) && str_contains( $html, 'neco-hs__sub-toggle' ) && str_contains( $html, '/about/history/' ) );
check( 'items of another language are hidden', ! str_contains( $html, '/en/' ) );
check( 'site name is escaped', str_contains( $html, 'NECO &lt;Site&gt;' ) && ! str_contains( $html, 'NECO <Site>' ) );
check( 'header area on a page', str_contains( $html, 'has-hero' ) && str_contains( $html, '<h1 class="neco-hs__title">私たちについて</h1>' ) && str_contains( $html, 'neco-hs__subtitle' ) );
check( 'transparent over the header area', str_contains( $html, ' is-overlay' ) );
check( 'header area: masked surface, no painted shape', str_contains( $html, ' has-shape' ) && str_contains( $html, '<div class="neco-hs__hero-surface"><div class="neco-hs__hero-bg">' ) && ! str_contains( $html, '<svg class="neco-hs__shape"' ) );
check( 'no accent layer without an accent color', ! str_contains( $html, 'neco-hs__hero-accent' ) && ! str_contains( $html, ' has-accent' ) );
check( 'breadcrumbs after the header', (bool) preg_match( '#</header><nav class="neco-hs__crumbs is-right"#', $html ) && str_contains( $html, '<li aria-current="page">私たちについて</li>' ) );
check( 'phone menu starts hidden', str_contains( $html, 'id="neco-hs-panel" role="dialog" aria-modal="true"' ) && str_contains( $html, ' hidden><div class="neco-hs__panel-inner">' ) );
check( 'phone menu items are numbered for the stagger', str_contains( $html, 'style="--i:0"' ) && str_contains( $html, 'style="--i:2"' ) );
check( 'toggle controls the panel', str_contains( $html, 'aria-controls="neco-hs-panel"' ) && str_contains( $html, 'aria-expanded="false"' ) );
check( 'SNS without URL are skipped', str_contains( $html, 'https://x.com/neco' ) && ! str_contains( $html, 'aria-label="Instagram"' ) );

$front = R::header( $on, array_merge( $page, array( 'isFront' => true ) ) );
check( 'no header area on the front page with "pages"', ! str_contains( $front, 'neco-hs__hero' ) && ! str_contains( $front, ' is-overlay' ) && str_contains( $front, ' is-front' ) );
// Over a hero block at the top of the page.
$tpl_front = '<!-- wp:template-part {"slug":"header","area":"header"} /-->' . "\n" . '<!-- wp:group {"tagName":"main"} --><main class="wp-block-group"><!-- wp:post-content {"align":"full"} /--></main><!-- /wp:group -->';
$tpl_page  = '<!-- wp:template-part {"slug":"header"} /--><!-- wp:group {"tagName":"main"} --><main><!-- wp:post-title {"level":1} /--><!-- wp:post-content /--></main><!-- /wp:group -->';
$hero_post = "\n<!-- wp:neco/hero {\"minHeight\":\"80vh\"} -->\n<div class=\"wp-block-neco-hero\"></div>\n<!-- /wp:neco/hero -->\n<!-- wp:paragraph --><p>本文</p><!-- /wp:paragraph -->";
check( 'starts with a hero: hero block first, nothing above the content', \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( $hero_post, $tpl_front ) && \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( '<!-- wp:cover {"url":"/a.jpg"} -->', $tpl_front ) );
check( 'not a hero: title in the template, other first block, classic content, no block template', ! \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( $hero_post, $tpl_page ) && ! \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( '<!-- wp:paragraph --><p>a</p><!-- /wp:paragraph --><!-- wp:neco/hero /-->', $tpl_front ) && ! \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( '<p>classic</p>', $tpl_front ) && ! \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( $hero_post, '' ) && ! \WPNeco\Modules\Layout\HeaderStudio::starts_with_hero( '<!-- wp:neco/hero-slide /-->', $tpl_front ) );
$no_area                           = $on;
$no_area['header']['hero']['show'] = 'none';
check( 'block hero: off by default', ! str_contains( R::header( $no_area, array_merge( $page, array( 'blockHero' => true ) ) ), ' is-overlay' ) );
check( 'block hero setting kept by the cleaner', true === S::clean( array( 'header' => array( 'overlayBlockHero' => 1 ) ) )['header']['overlayBlockHero'] && false === S::clean( array() )['header']['overlayBlockHero'] );
$no_area['header']['overlayBlockHero'] = true;
$over                                  = R::header( $no_area, array_merge( $page, array( 'blockHero' => true ) ) );
check( 'block hero: header lies over it', str_contains( $over, ' is-overlay is-overlay-block' ) && ! str_contains( $over, 'neco-hs__hero' ) );
check( 'block hero: not on pages without one', ! str_contains( R::header( $no_area, $page ), ' is-overlay' ) );
check( 'block hero: header area pages keep their own overlay', ! str_contains( R::header( array_merge( $on, array( 'header' => array_merge( $on['header'], array( 'overlayBlockHero' => true ) ) ) ), array_merge( $page, array( 'blockHero' => true ) ) ), 'is-overlay-block' ) );
$over_css = R::css( $no_area );
check( 'block hero: the bar height reaches the page', str_contains( $over_css, 'body:has(.neco-hs.is-overlay-block){--neco-hs-over:' . (int) $no_area['header']['height'] . 'px}' ) && ! str_contains( R::css( $on ), '--neco-hs-over' ) );
$on2                                 = $on;
$on2['header']['hero']['show']       = 'all';
$on2['header']['hero']['frontTitle'] = 'ようこそ';
$front2                              = R::header( $on2, array_merge( $page, array( 'isFront' => true ) ) );
check( 'front title replaces the site name', str_contains( $front2, '<h1 class="neco-hs__title">ようこそ</h1>' ) && str_contains( $front2, 'ねこのサイト' ) );
check( 'no breadcrumbs on the front page', ! str_contains( $front2, 'neco-hs__crumbs' ) );

$on3                                   = $on;
$on3['header']['notice']['show']       = true;
$on3['header']['notice']['text']       = '年末年始の休業';
$on3['header']['cta']['show']          = true;
$on3['header']['search']               = true;
$on3['header']['hero']['bgType']       = 'image';
$on3['header']['hero']['image']        = '/img/hero.jpg';
$on3['header']['logo']['source']       = 'custom';
$on3['header']['logo']['url']          = '/img/logo.png';
$on3['header']['scroll']['progress']   = true;
$html3                                 = R::header( $on3, $page );
check( 'notice bar inside the bar, with close', str_contains( $html3, '<div class="neco-hs__bar"><div class="neco-hs__notice" data-neco-notice="' ) && str_contains( $html3, 'neco-hs__notice-close' ) );
check( 'button, search and progress', str_contains( $html3, 'neco-hs__cta is-fill' ) && str_contains( $html3, 'role="search"' ) && str_contains( $html3, 'neco-hs__progress' ) );
check( 'background image with its overlay', str_contains( $html3, '<img class="neco-hs__hero-img" src="/img/hero.jpg" alt="" decoding="async" fetchpriority="high"><span class="neco-hs__hero-overlay"></span>' ) );
check( 'no overlay on a color background', ! str_contains( $html, 'neco-hs__hero-overlay' ) );
check( 'custom logo image', str_contains( $html3, '<img class="neco-hs__logo-img" src="/img/logo.png" alt="NECO &lt;Site&gt;">' ) );
check( 'phone menu shows the button', 2 === substr_count( $html3, 'neco-hs__cta is-fill' ) );
$feat = R::header( $on3, array_merge( $page, array( 'featured' => '/img/featured.jpg' ) ) );
check( 'featured image replaces the background', str_contains( $feat, 'src="/img/featured.jpg"' ) );

$foot = R::footer( $on, $page );
check( 'footer element with classes', str_contains( $foot, '<footer class="neco-hf neco-hf--columns menu-columns' ) && str_contains( $foot, ' has-shape' ) );
check( 'copyright placeholders', str_contains( $foot, '© 2026 NECO &lt;Site&gt;' ) );
check( 'footer groups with titles', str_contains( $foot, '<p class="neco-hf__title">メニュー</p>' ) );
check( 'footer: masked background and back to top', str_contains( $foot, '<div class="neco-hf__bg"></div>' ) && ! str_contains( $foot, 'neco-hf__shape' ) && str_contains( $foot, 'class="neco-hf__top is-circle icon-chevron size-m pos-right"' ) );
$row                            = $on;
$row['footer']['menuDisplay']   = 'row';
check( 'row display has no group titles', ! str_contains( R::footer( $row, $page ), 'neco-hf__title' ) );

// ---------- Shapes (masks) ----------
$all = S::shapes();
check( 'built-in and owner shapes', 14 === count( $all ) && isset( $all['swoosh'], $all['swoosh-layers'], $all['shooting-star'], $all['paws'], $all['puzzle'], $all['triangles'] ) );
foreach ( $all as $name => $shape ) {
	$svg = R::shape_svg( $name );
	check( "shape $name", str_starts_with( $svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 100" preserveAspectRatio="none"><path d="M' ) && substr_count( $svg, '<path' ) === count( $shape['paths'] ) );
}
check( 'layered shapes keep their transparency', str_contains( R::shape_svg( 'waves' ), 'fill-opacity="0.35"' ) && str_contains( R::shape_svg( 'swoosh-layers' ), 'fill-opacity="0.25"' ) );
check( 'no shape draws nothing', '' === R::shape_svg( 'none' ) && 'none' === R::shape_mask( 'none' ) );
// Pattern shapes keep their proportions on narrow screens (no squeezing), around their focus.
[ $w, $x ] = R::shape_fit( 'paws', false, 'var(--hs-shape-h)' );
check( 'paws: keeps its proportions (14.4 : 1) where the area is narrower', 'max(100%, calc(var(--hs-shape-h) * 14.4))' === $w && '85%' === $x, "$w $x" );
check( 'paws mirrored: the focus is mirrored', '15%' === R::shape_fit( 'paws', true, 'var(--hs-shape-h)' )[1] );
check( 'stars and puzzle keep their proportions too', str_starts_with( R::shape_fit( 'shooting-star', false, 'h' )[0], 'max(' ) && str_starts_with( R::shape_fit( 'puzzle', false, 'h' )[0], 'max(' ) && str_starts_with( R::shape_fit( 'zigzag', false, 'h' )[0], 'max(' ) );
check( 'smooth shapes (wave, curve, swoosh) still stretch to the width', array( '100%', '0%' ) === R::shape_fit( 'wave', false, 'h' ) && array( '100%', '0%' ) === R::shape_fit( 'curve', false, 'h' ) && array( '100%', '0%' ) === R::shape_fit( 'swoosh', false, 'h' ) );
check( 'mirrored shape', str_contains( R::shape_svg( 'wave', true ), '<g transform="translate(1440 0) scale(-1 1)">' ) );
check( 'top edge is upside down', str_contains( R::shape_svg( 'wave', false, true ), '<g transform="translate(0 100) scale(1 -1)">' ) );
$mask = R::shape_mask( 'paws' );
check( 'mask is a CSS image without breaking characters', str_starts_with( $mask, 'url("data:image/svg+xml,%3Csvg' ) && ! preg_match( '/[;{}<>]/', $mask ) );
check( 'unknown shape falls back', 'wave' === S::clean( array( 'header' => array( 'hero' => array( 'shape' => '../evil' ) ) ) )['header']['hero']['shape'] );
check( 'owner shape accepted', 'paws' === S::clean( array( 'footer' => array( 'shape' => 'paws' ) ) )['footer']['shape'] );

// Accent color.
$acc                                       = $on;
$acc['header']['hero']['accent']           = '#ffcc00';
$acc['header']['hero']['accentWidth']      = 14;
$acc['footer']['shapeAccent']              = '#ff3366';
$acc_html                                  = R::header( $acc, $page );
check( 'accent layer under the header edge', str_contains( $acc_html, ' has-accent' ) && str_contains( $acc_html, '<div class="neco-hs__hero"><span class="neco-hs__hero-accent" aria-hidden="true"></span><div class="neco-hs__hero-surface">' ) );
check( 'accent layer on the footer edge', str_contains( R::footer( $acc, $page ), '<span class="neco-hf__accent" aria-hidden="true"></span><div class="neco-hf__bg">' ) );
$acc_css = R::css( $acc );
check( 'accent css', str_contains( $acc_css, '--hs-accent:#ffcc00;--hs-accent-w:14px;' ) && str_contains( $acc_css, '--hf-accent:#ff3366;--hf-accent-w:10px;' ) );
check( 'shape masks in css (footer upside down)', str_contains( $acc_css, '--hs-shape-mask:url("data:image/svg+xml,' ) && str_contains( $acc_css, '--hf-shape-mask:url("data:image/svg+xml,' ) && str_contains( rawurldecode( $acc_css ), 'scale(1 -1)' ) );
$flat                            = $on;
$flat['header']['hero']['shape'] = 'none';
check( 'no shape: no height, no mask', str_contains( R::css( $flat ), '--hs-shape-h:0px;--hs-shape-mask:none;' ) && ! str_contains( R::header( $flat, $page ), ' has-shape' ) );

// ---------- CSS ----------
$css = R::css( $on );
check( 'css variables', str_contains( $css, '--hs-bar-h:80px;' ) && str_contains( $css, '--hs-hero-h:56vh;' ) && str_contains( $css, '--hf-bg:#0e1a2b;' ) );
check( 'phone breakpoint', str_contains( $css, '@media (max-width:1024px)' ) && str_contains( $css, '@media (min-width:1025px)' ) );
check( 'opacity as rgba', str_contains( $css, '--hs-s-bg:rgba(255,255,255,0.95);' ) );
check( 'alpha of a variable', 'color-mix(in srgb, var(--x) 40%, transparent)' === R::alpha( 'var(--x)', 40 ) );
$empty                       = $on;
$empty['header']['scroll']['scrolledBg'] = '';
$empty['footer']['bg']                   = '';
$css2                                    = R::css( $empty );
check( 'empty colors fall back', str_contains( $css2, '--hs-s-bg:var(--hs-bg);' ) && str_contains( $css2, '--hf-bg:#1e1e1e;' ) );
$bad                       = $on;
$bad['header']['hero']['gradient'] = 'linear-gradient(red,blue)}</style><script>';
check( 'css cannot break out', ! str_contains( R::css( $bad ), '</style' ) && ! str_contains( R::css( $bad ), '}<' ) );

// ---------- Entrances, layered shapes, legacy values ----------
check( 'entrances from the standard table', count( S::entrances() ) >= 70 && isset( S::entrances()['bounce-in-up'], S::entrances()['clip-right'], S::entrances()['tracking-in'] ) );
$anim = S::clean(
	array(
		'header' => array(
			'barAnimation' => 'flip-x',
			'hero'         => array( 'titleAnimation' => 'zoom', 'titleDuration' => 99999 ),
			'mobile'       => array( 'itemAnimation' => 'fade' ),
		),
		'footer' => array( 'animation' => 'stagger' ),
	)
);
check( 'old "zoom" becomes zoom-in', 'zoom-in' === $anim['header']['hero']['titleAnimation'] );
check( 'old footer "stagger" becomes fade-up one by one', 'fade-up' === $anim['footer']['animation'] && true === $anim['footer']['stagger'] );
check( 'old phone "fade" keeps the items together', 'fade' === $anim['header']['mobile']['itemAnimation'] && false === $anim['header']['mobile']['itemStagger'] );
check( 'bar entrance kept, speed clamped', 'flip-x' === $anim['header']['barAnimation'] && 4000 === $anim['header']['hero']['titleDuration'] );
check( 'unknown entrance falls back', 'fade-up' === S::clean( array( 'header' => array( 'hero' => array( 'titleAnimation' => 'evil;}' ) ) ) )['header']['hero']['titleAnimation'] );
$v = R::entrance_vars( 'bounce-in-up' );
check( 'entrance vars: start state and easing', str_contains( $v, '--in-name:neco-hs-in;' ) && str_contains( $v, '--in-o:0;' ) && str_contains( $v, '--in-t:translate(0,120px);' ) && str_contains( $v, '--in-ease:cubic-bezier(.34,1.56,.64,1);' ) );
check( 'entrance vars: 3D and origin', str_contains( R::entrance_vars( 'door-left' ), 'perspective(800px) rotateY(-90deg)' ) && str_contains( R::entrance_vars( 'door-left' ), '--in-origin:0 50%;' ) );
check( 'entrance vars: clip', str_contains( R::entrance_vars( 'clip-right' ), '--in-clip:inset(0 100% 0 0);--in-clip-to:inset(0 0 0 0);' ) );
check( 'entrance vars: letter spacing', str_contains( R::entrance_vars( 'tracking-in' ), '--in-name:neco-hs-in-ls;' ) && str_contains( R::entrance_vars( 'tracking-in' ), '--in-ls:0.5em;' ) );
check( 'no entrance', '--in-name:none;' === R::entrance_vars( 'none' ) );
$cssa = R::css( $anim );
check( 'entrance css for title, bar, phone items, footer', str_contains( $cssa, '.neco-hs .neco-hs__hero-body{--in-name:neco-hs-in;' ) && str_contains( $cssa, '--in-dur:4000ms}' ) && str_contains( $cssa, '.neco-hs .neco-hs__bar{--in-name:neco-hs-in;' ) && str_contains( $cssa, '.neco-hf{--in-name:neco-hs-in;' ) );
foreach ( array( 'curves', 'slants', 'triangles' ) as $shape ) {
	check( "layered $shape (3 layers)", 3 === substr_count( R::shape_svg( $shape ), '<path' ) );
}
check( 'layered shapes are accepted', 'triangles' === S::clean( array( 'header' => array( 'hero' => array( 'shape' => 'triangles' ) ) ) )['header']['hero']['shape'] );
$cls = R::header( array_replace_recursive( $on, array( 'header' => array( 'barAnimation' => 'fade-down', 'hero' => array( 'titleSplit' => true ) ) ) ), $page );
check( 'classes for the entrances', str_contains( $cls, ' title-anim' ) && str_contains( $cls, ' title-split' ) && str_contains( $cls, ' has-bar-anim' ) && str_contains( $cls, ' has-item-anim' ) && str_contains( $cls, ' items-stagger' ) );
check( 'footer entrance classes', str_contains( R::footer( $anim, $page ), ' has-anim is-stagger' ) );
check( 'nine presets', count( S::presets() ) >= 9 );

// ---------- Button colors follow the header text ----------
$btn                          = $on;
$btn['header']['cta']['show'] = true;
$btn['header']['cta']['color'] = '';
$btn['header']['cta']['style'] = 'outline';
check( 'outline button without a color follows the text color', str_contains( R::css( $btn ), '--hs-cta-text:currentColor;' ) );
$btn['header']['cta']['style'] = 'fill';
check( 'filled button without a color has white text', str_contains( R::css( $btn ), '--hs-cta-text:#ffffff;' ) );
foreach ( S::presets() as $preset ) {
	$cta = $preset['settings']['header']['cta'] ?? array();
	if ( 'outline' === ( $cta['style'] ?? '' ) ) {
		check( "preset {$preset['name']}: outline button follows the text", '' === ( $cta['color'] ?? null ) );
	}
}

// ---------- Sample pages for the browser checks ----------
// ---------- Edge shapes on wide screens: the height follows the width (proportions kept) ----------
check( 'shape height follows wide screens, with a limit', 'clamp(80px, calc(100vw * 80 / 1440), 160px)' === R::shape_height( 'wave', 80, true, 200 ) );
check( 'shape height can stay fixed', '80px' === R::shape_height( 'wave', 80, false, 200 ) && '0px' === R::shape_height( 'none', 80, true, 200 ) );
check( 'by default header and footer shapes follow the width', true === $clean['header']['hero']['shapeScale'] && true === $clean['footer']['shapeScale'] && str_contains( R::css( $on ), '--hs-shape-h:clamp(' ) && str_contains( R::css( $on ), '--hf-shape-h:clamp(' ) );

// ---------- Phone menu: items per screen, search, spacing, covering; back-to-top variants ----------
$ex                                    = $on;
$ex['header']['menu']['items'][]       = array( 'label' => 'PCだけの項目', 'url' => '/pc/', 'lang' => '', 'show' => 'pc', 'children' => array() );
$ex['header']['menu']['items'][]       = array( 'label' => 'スマホだけの項目', 'url' => '/sp/', 'lang' => '', 'show' => 'sp', 'children' => array() );
$ex['header']['menu']['items'][]       = array( 'label' => '不正な値', 'url' => '/x/', 'lang' => '', 'show' => 'evil', 'children' => array() );
$ex['header']['mobile']['showSearch']  = true;
$ex['header']['mobile']['itemGap']     = 24;
$ex['header']['mobile']['cover']       = 'full';
$ex['header']['mobile']['panel']       = 'slide-down';
$ex['footer']['backToTop']             = array( 'show' => true, 'style' => 'progress', 'icon' => 'double', 'size' => 'l', 'position' => 'left', 'label' => 'TOP', 'bg' => '#0e6e5c', 'color' => '#ffffff' );
$ex                                    = S::clean( $ex );
check( 'menu items keep where they show (pc / sp), anything else is "all"', array( 'pc', 'sp', 'all' ) === array_slice( array_column( $ex['header']['menu']['items'], 'show' ), -3 ) );
$html  = R::header( $ex, $page );
$desk  = substr( $html, 0, strpos( $html, 'neco-hs__panel' ) );
$phone = substr( $html, strpos( $html, 'neco-hs__panel' ) );
check( 'PC menu: PC-only item, no phone-only item', str_contains( $desk, 'PCだけの項目' ) && ! str_contains( $desk, 'スマホだけの項目' ) );
check( 'phone menu: phone-only item, no PC-only item', str_contains( $phone, 'スマホだけの項目' ) && ! str_contains( $phone, 'PCだけの項目' ) );
check( 'phone menu: site search when chosen', str_contains( $phone, 'neco-hs__psearch' ) && str_contains( $phone, 'name="s"' ) );
check( 'phone menu: no search unless chosen', ! str_contains( R::header( $on, $page ), 'neco-hs__psearch' ) );
check( 'phone menu: covering and spacing', str_contains( $html, 'panel-cover-full' ) && str_contains( R::css( $ex ), '--hs-panel-gap:24px' ) );
$top = R::back_to_top( $ex['footer']['backToTop'] );
check( 'back-to-top: shape, mark, size and place as classes', str_contains( $top, 'is-progress icon-double size-l pos-left' ) && str_contains( $top, 'neco-hf__top-ring' ) );
$ex2                                = $ex;
$ex2['footer']['backToTop']['style'] = 'vertical';
check( 'back-to-top: own words on the vertical tab', str_contains( R::back_to_top( S::clean( $ex2 )['footer']['backToTop'] ), '>TOP</span>' ) );
$bad = $ex;
$bad['footer']['backToTop']['style'] = 'evil';
$bad['header']['mobile']['cover']    = 'evil';
$bad = S::clean( $bad );
check( 'unknown back-to-top / covering values fall back', 'circle' === $bad['footer']['backToTop']['style'] && 'content' === $bad['header']['mobile']['cover'] );

// ---------- 言語の切り替え ----------
$langs = array(
	array( 'slug' => 'ja', 'name' => '日本語', 'locale' => 'ja', 'url' => '/ja/page/', 'current' => true, 'translated' => true ),
	array( 'slug' => 'en', 'name' => 'English', 'locale' => 'en_US', 'url' => '/en/page/', 'current' => false, 'translated' => true ),
	array( 'slug' => 'zh', 'name' => '中文', 'locale' => 'zh_CN', 'url' => '/zh/', 'current' => false, 'translated' => false ),
);
$lh   = S::clean( array( 'header' => array( 'language' => true ) ) )['header'];
check( 'language switcher: dropdown by default, untranslated → home, phone button on', 'dropdown' === $lh['langStyle'] && 'home' === $lh['langUntranslated'] && true === $lh['langMobileBar'] );
check( 'language switcher: unknown style falls back', 'dropdown' === S::clean( array( 'header' => array( 'langStyle' => 'flags' ) ) )['header']['langStyle'] );
[ $bar, $phone ] = R::languages( $lh, $langs );
check( 'dropdown: details with the current language name and a globe', str_contains( $bar, '<details class="neco-hs__lang is-dropdown">' ) && str_contains( $bar, '<span>日本語</span>' ) && str_contains( $bar, 'viewBox' ), $bar );
check( 'dropdown: every language listed, current marked, hreflang from the locale', 3 === substr_count( $bar, '<li' ) && str_contains( $bar, 'aria-current="true"' ) && str_contains( $bar, 'hreflang="en-US"' ) && str_contains( $bar, 'is-untranslated' ), $bar );
check( 'phone menu lists the language names', str_contains( $phone, 'neco-hs__plangs' ) && str_contains( $phone, '>English<' ) && str_contains( $phone, '>中文<' ) );
[ $code ] = R::languages( array_merge( $lh, array( 'langStyle' => 'code', 'langHideCurrent' => true ) ), $langs );
check( 'code style without the current language: EN / ZH', str_contains( $code, 'neco-hs__langs is-code' ) && ! str_contains( $code, '>JA<' ) && str_contains( $code, '>EN<' ), $code );
[ $hidden ] = R::languages( array_merge( $lh, array( 'langStyle' => 'name', 'langUntranslated' => 'hide' ) ), $langs );
check( 'untranslated language hidden when asked', ! str_contains( $hidden, '中文' ) && str_contains( $hidden, 'English' ), $hidden );
[ $globe ] = R::languages( array_merge( $lh, array( 'langStyle' => 'globe' ) ), $langs );
check( 'globe style shows the current code', str_contains( $globe, 'is-globe' ) && str_contains( $globe, 'neco-hs__lang-code">JA<' ) );
check( 'one language only: nothing shown', array( '', '' ) === R::languages( $lh, array( $langs[0] ) ) );
$lon                         = S::clean( array( 'header' => array( 'enabled' => true, 'language' => true ) ) );
$lpage                       = array( 'title' => 'ページ', 'home' => '/', 'siteName' => 'サイト', 'languages' => $langs );
$lhtml                       = R::header( $lon, $lpage );
check( 'header: language dropdown in the tools, compact button for phones, list in the phone menu', str_contains( $lhtml, 'neco-hs__tools"><details class="neco-hs__lang is-dropdown"' ) && str_contains( $lhtml, 'neco-hs__lang-sp' ) && str_contains( $lhtml, 'neco-hs__plangs' ), $lhtml );
check( 'phone CSS shows the compact language button', str_contains( R::css( $lon ), '.neco-hs .neco-hs__lang-sp{display:block}' ) );

// Readable sub menu / language list text.
check( 'readable: dark background with the default dark text → white text', '#ffffff' === R::readable( '#1c1c1c', '#1e1e1e' ) );
check( 'readable: light background with white text → dark text', '#1e1e1e' === R::readable( '#fff6f9', '#ffffff' ) );
check( 'readable: a readable choice is kept', '#ff3366' === R::readable( '#ffffff', '#ff3366' ) || '#1e1e1e' === R::readable( '#ffffff', '#ff3366' ) );
check( 'readable: good contrast kept as chosen', '#f1f3f7' === R::readable( '#0b0d12', '#f1f3f7' ) );
check( 'readable: non-hex colours are left as they are', 'currentColor' === R::readable( 'rgba(0,0,0,.8)', 'currentColor' ) );
$dark                                   = $lon;
$dark['header']['menu']['dropdownBg']   = '#1c1c1c';
check( 'css: dark sub menu background gets readable text', str_contains( R::css( $dark ), '--hs-dd-text:#ffffff' ), R::css( $dark ) );

// PC drawer (ドロワーメニュー) and the panel extras.
$dr = S::clean(
	array(
		'header' => array(
			'enabled' => true,
			'drawer'  => array(
				'pc'      => 'replace',
				'side'    => 'evil',
				'width'   => 9999,
				'tel'     => array( 'label' => '<b>お電話</b>', 'number' => '03-1234-5678<script>' ),
				'contact' => array( 'label' => 'お問い合わせ', 'url' => 'javascript:alert(1)' ),
				'note'    => "平日 9〜18時\n<script>x</script>",
			),
		),
	)
);
check( 'drawer: choices / width / text cleaned', 'replace' === $dr['header']['drawer']['pc'] && 'right' === $dr['header']['drawer']['side'] && 640 === $dr['header']['drawer']['width'] && 'お電話' === $dr['header']['drawer']['tel']['label'] && '03-1234-5678' === $dr['header']['drawer']['tel']['number'] && '' === $dr['header']['drawer']['contact']['url'], json_encode( $dr['header']['drawer'], JSON_UNESCAPED_UNICODE ) );
check( 'drawer: off by default, nothing added', 'off' === $clean['header']['drawer']['pc'] && ! str_contains( R::header( $on3, $page ), 'has-pc-drawer' ) && ! str_contains( R::header( $on3, $page ), 'neco-hs__extra' ) );
check( 'drawer off: PC hides the panel as before', str_contains( R::css( $on3 ), '{.neco-hs .neco-hs__panel{display:none!important}}' ) );
$dhtml = R::header( $dr, $page );
check( 'drawer: classes and runtime flag', str_contains( $dhtml, 'has-pc-drawer drawer-pc-replace drawer-side-right' ) && str_contains( $dhtml, '&quot;pcDrawer&quot;:true' ), $dhtml );
check( 'drawer: contact without a safe link is left out', ! str_contains( $dhtml, 'neco-hs__contact' ) );
check( 'drawer: note escaped with line breaks', str_contains( $dhtml, '平日 9〜18時<br />' ) && ! str_contains( $dhtml, '<script>x' ) );
$dcss = R::css( $dr );
check( 'drawer: PC CSS shows the button and keeps the panel', str_contains( $dcss, '.neco-hs.has-pc-drawer .neco-hs__toggle{display:inline-flex}' ) && ! str_contains( $dcss, '.neco-hs__panel{display:none!important}' ) && str_contains( $dcss, '--hs-drawer-w:640px' ) );
$dr['header']['drawer']['contact']['url'] = '/contact/';
check( 'drawer: contact button in the panel', str_contains( R::header( $dr, $page ), '<a class="neco-hs__contact" href="/contact/">' ) );

// ---------- スマホ下部の固定バー ----------
check( 'bar: off by default, no markup or CSS', false === $clean['footer']['mobileBar']['show'] && '' === R::bottom_bar( $on3, $page ) && ! str_contains( R::css( $on3 ), '.neco-mbar{' ) );
check( 'bar: default buttons', array( 'link', 'search', 'toc', 'top', 'menu' ) === array_column( $clean['footer']['mobileBar']['tabs'], 'kind' ) );
$bar = S::clean(
	array(
		'header' => array( 'enabled' => true ),
		'footer' => array(
			'mobileBar' => array(
				'show'   => '1',
				'height' => 999,
				'tabs'   => array(
					array( 'kind' => 'link', 'icon' => 'phone', 'label' => '<b>電話</b>', 'url' => 'tel:0312345678' ),
					array( 'kind' => 'link', 'icon' => 'home', 'label' => '悪い', 'url' => 'javascript:alert(1)' ),
					array( 'kind' => 'evil', 'icon' => 'evil', 'label' => 'x' ),
					array( 'kind' => 'search', 'icon' => 'search', 'label' => '検索' ),
					array( 'kind' => 'toc', 'icon' => 'toc', 'label' => '目次' ),
					array( 'kind' => 'menu', 'icon' => 'menu', 'label' => 'メニュー' ),
					array( 'kind' => 'top', 'icon' => 'up', 'label' => '6つ目' ),
				),
			),
		),
	)
);
$tabs = $bar['footer']['mobileBar']['tabs'];
check( 'bar: unsafe link dropped, unknown kind becomes a link without address (dropped), max 5', 5 === count( $tabs ) && 'tel:0312345678' === $tabs[0]['url'] && '電話' === $tabs[0]['label'] && ! in_array( 'javascript:alert(1)', array_column( $tabs, 'url' ), true ), json_encode( $tabs, JSON_UNESCAPED_UNICODE ) );
check( 'bar: height clamped', 88 === $bar['footer']['mobileBar']['height'] );
$bhtml = R::bottom_bar( $bar, $page );
check( 'bar: markup with buttons and search form', str_contains( $bhtml, '<nav class="neco-mbar has-labels has-border"' ) && str_contains( $bhtml, 'href="tel:0312345678"' ) && str_contains( $bhtml, 'data-mbar="search" aria-expanded="false" aria-controls="neco-mbar-search"' ) && str_contains( $bhtml, '<form id="neco-mbar-search"' ) && str_contains( $bhtml, '--mbar-n:5' ), $bhtml );
$bar_nohead                              = $bar;
$bar_nohead['header']['enabled']         = false;
check( 'bar: menu button left out without the studio header', ! str_contains( R::bottom_bar( $bar_nohead, $page ), 'data-mbar="menu"' ) && str_contains( R::bottom_bar( $bar_nohead, $page ), '--mbar-n:4' ) );
$bcss = R::css( $bar );
check( 'bar: shown up to the breakpoint, room kept for it', str_contains( $bcss, '@media (max-width:' . $bar['header']['mobile']['breakpoint'] . 'px){.neco-mbar{display:block}' ) && str_contains( $bcss, 'padding-bottom:calc(88px' ) && str_contains( $bcss, ':is(.neco-hf__top,.wp-block-neco-floating-cta){margin-bottom:calc(88px' ) );


// ---------- ページタイトルエリアの飾り・検索の形・重なるときのロゴ・RSS ----------
$plain = R::header( $on, $page );
check( 'deco: nothing extra by default', ! str_contains( $plain, 'neco-hs__hero-layer' ) && ! str_contains( $plain, 'neco-hs__hero-pattern' ) && ! str_contains( $plain, 'hero-pat-' ) && ! str_contains( $plain, 'hero-filter-' ) );
$deco = S::clean(
	array_replace_recursive(
		$on,
		array(
			'header' => array(
				'hero' => array(
					'bgType'         => 'image',
					'imageFilter'    => 'mono',
					'layerGradient'  => 'linear-gradient(180deg, #000000, #0e4ea3)',
					'layerOpacity'   => 150,
					'pattern'        => 'dots',
					'patternColor'   => '#ffcc00',
					'patternOpacity' => 40,
					'patternSize'    => 2,
					'patternWeight'  => 3,
				),
			),
		)
	)
);
$dhtml = R::header( $deco, $page );
$dcss  = R::css( $deco );
check( 'deco: classes and layers', str_contains( $dhtml, ' hero-filter-mono' ) && str_contains( $dhtml, ' hero-pat-dots' ) && str_contains( $dhtml, '<span class="neco-hs__hero-layer" aria-hidden="true"></span><span class="neco-hs__hero-pattern" aria-hidden="true"></span>' ), $dhtml );
check( 'deco: values clamped and printed as vars', 100 === $deco['header']['hero']['layerOpacity'] && 4 === $deco['header']['hero']['patternSize'] && str_contains( $dcss, '--hs-layer:linear-gradient(180deg, #000000, #0e4ea3)' ) && str_contains( $dcss, '--hs-layer-o:1' ) && str_contains( $dcss, '--hs-pat-c:#ffcc00' ) && str_contains( $dcss, '--hs-pat-o:0.4' ) && str_contains( $dcss, '--hs-pat-s:4px' ) && str_contains( $dcss, '--hs-pat-w:3px' ), $dcss );
$dcolor                                  = $deco;
$dcolor['header']['hero']['bgType']      = 'color';
check( 'deco: the filter only applies to an image background', ! str_contains( R::header( $dcolor, $page ), 'hero-filter-' ) && str_contains( R::header( $dcolor, $page ), ' hero-pat-dots' ) );
$bad = S::clean( array( 'header' => array( 'hero' => array( 'layerGradient' => 'url(https://evil.example/x.png)', 'pattern' => 'evil', 'imageFilter' => 'evil' ) ) ) );
check( 'deco: url() layer and unknown choices are dropped', '' === $bad['header']['hero']['layerGradient'] && 'none' === $bad['header']['hero']['pattern'] && 'none' === $bad['header']['hero']['imageFilter'] );
check( 'search: a field by default', 'field' === $clean['header']['searchStyle'] );
$sfield                       = $on;
$sfield['header']['search']   = true;
$sicon                        = $sfield;
$sicon['header']['searchStyle'] = 'icon';
check( 'search: field style keeps the inline form', str_contains( R::header( $sfield, $page ), '<form class="neco-hs__search"' ) && ! str_contains( R::header( $sfield, $page ), 'neco-hs-search' ) );
$shtml = R::header( $sicon, $page );
check( 'search: icon style opens a dialog', str_contains( $shtml, '<button type="button" class="neco-hs__search-btn" aria-haspopup="dialog" aria-controls="neco-hs-search"' ) && str_contains( $shtml, '<dialog class="neco-hs__search-full" id="neco-hs-search"' ) && str_contains( $shtml, 'neco-hs__search-close' ) && str_contains( $shtml, '<form class="neco-hs__search-big"' ) && ! str_contains( $shtml, '<form class="neco-hs__search"' ), $shtml );
$lover                               = $on;
$lover['header']['logo']['overlayUrl'] = 'https://example.com/white.png';
$lhtml                               = R::header( $lover, $page );
check( 'logo: another logo while overlaid', str_contains( $lhtml, ' has-logo-over' ) && str_contains( $lhtml, '<img class="neco-hs__logo-img neco-hs__logo-over" src="https://example.com/white.png" alt="" aria-hidden="true">' ) && ! str_contains( $plain, 'has-logo-over' ) );
check( 'logo: javascript: overlay logo dropped', '' === S::clean( array( 'header' => array( 'logo' => array( 'overlayUrl' => 'javascript:alert(1)' ) ) ) )['header']['logo']['overlayUrl'] );
$rss = S::clean( array( 'sns' => array( array( 'service' => 'rss', 'url' => 'https://example.com/feed/' ) ) ) );
check( 'sns: RSS kept', 1 === count( $rss['sns'] ) && 'rss' === $rss['sns'][0]['service'] );
check( 'sns: RSS link with a label', str_contains( R::sns( $rss['sns'], 'neco-hs__sns' ), 'aria-label="RSS"' ) && str_contains( R::sns( $rss['sns'], 'neco-hs__sns' ), 'https://example.com/feed/' ) );

$out = $argv[1] ?? '';
if ( '' !== $out ) {
	@mkdir( $out, 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
	$css_file = realpath( __DIR__ . '/../../plugin/modules/layout/assets/header-studio.css' );
	$body     = str_repeat( '<p style="margin:0 auto;max-width:760px;padding:12px 0;line-height:2">本文のダミーです。スクロールの確認用に長く続きます。</p>', 80 );
	$write    = static function ( string $name, array $settings, array $context ) use ( $out, $css_file, $body ) {
		$html = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $name . '</title>'
			. '<link rel="stylesheet" href="file://' . $css_file . '"><style id="neco-header-studio-inline-css">' . R::css( $settings ) . '</style>'
			. '<style>body{margin:0;font-family:sans-serif;background:repeating-linear-gradient(45deg,#fff 0 14px,#f2f4f8 14px 28px)}</style></head><body>'
			. R::header( $settings, $context ) . '<main id="main" style="padding:0 24px">' . ( str_contains( $name, 'bar' ) ? '<nav class="wp-block-neco-toc" style="margin:600px 0 0"><details open><summary>目次</summary><ol><li><a href="#a">見出し</a></li></ol></details></nav>' : '' ) . $body . '</main>' . R::footer( $settings, $context ) . R::bottom_bar( $settings, $context )
			. '</body></html>';
		file_put_contents( $out . '/' . $name . '.html', $html ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
	};
	$write( 'default', $on3, $page );
	$write( 'langs', $lon, $lpage );
	$lcode                           = $lon;
	$lcode['header']['langStyle']    = 'code';
	$write( 'langs-code', $lcode, $lpage );
	$write( 'langs-dark', $dark, $lpage );
	foreach ( S::presets() as $preset ) {
		$s                      = S::clean( array_replace_recursive( $on, $preset['settings'] ) );
		$s['header']['enabled'] = true;
		$s['footer']['enabled'] = true;
		$s['sns']               = $on['sns'];
		$write( 'preset-' . $preset['name'], $s, $page );
	}
	$smart                                     = $on;
	$smart['header']['scroll']['mode']         = 'smart';
	$smart['header']['scroll']['hideAnimation'] = 'fade';
	$smart['header']['mobile']['panel']        = 'circle';
	$smart['header']['mobile']['toggleStyle']  = 'text';
	$write( 'smart', $smart, $page );
	$static                                    = $on;
	$static['header']['scroll']['mode']        = 'static';
	$static['header']['overlayHero']           = false;
	$static['header']['logo']['tone']          = 'black';
	$static['header']['logo']['source']        = 'custom';
	$static['header']['logo']['url']           = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='40'%3E%3Crect width='160' height='40' fill='%23d33'/%3E%3C/svg%3E";
	$static['header']['notice']['show']        = true;
	$static['header']['notice']['text']        = 'お知らせ';
	$write( 'static', $static, $page );
	$left                                      = $on;
	$left['header']['hero']['titleAlign']      = 'left';
	$left['header']['hero']['titleAnimation']  = 'bounce-in-up';
	$left['header']['hero']['titleSplit']      = true;
	$left['header']['width']                   = 'content';
	$left['header']['barAnimation']            = 'fade-down';
	$left['header']['mobile']['itemAnimation'] = 'clip-right';
	$left['header']['hero']['bgType']          = 'gradient';
	$left['header']['hero']['shape']           = 'slants';
	$left['footer']['animation']               = 'zoom-in-up';
	$left['footer']['stagger']                 = true;
	$write( 'left', $left, $page );
	$mask                                    = $on;
	$mask['header']['hero']['shape']         = 'paws';
	$mask['header']['hero']['shapeHeight']   = 110;
	$mask['header']['hero']['accent']        = '#ffcc00';
	$mask['header']['hero']['accentWidth']   = 14;
	$mask['header']['hero']['bgType']        = 'gradient';
	$mask['footer']['shape']                 = 'puzzle';
	$mask['footer']['shapeHeight']           = 90;
	$mask['footer']['shapeAccent']           = '#ff3366';
	$mask['footer']['animation']             = 'none';
	$write( 'mask', $mask, $page );
	$dpage                                = $deco;
	$dpage['header']['hero']['bgType']    = 'gradient';
	$dpage['header']['hero']['layerOpacity'] = 50;
	$dpage['header']['hero']['patternSize'] = 18;
	$write( 'deco', $dpage, $page );
	foreach ( array( 'stripes', 'cross', 'grid', 'lines-h', 'lines-v', 'check' ) as $pat ) {
		$dp                                  = $dpage;
		$dp['header']['hero']['pattern']     = $pat;
		$dp['header']['hero']['layerGradient'] = '';
		$write( 'deco-' . $pat, $dp, $page );
	}
	$swrite                                    = $sicon;
	$swrite['header']['logo']['overlayUrl']    = 'data:image/svg+xml,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40"><rect width="160" height="40" fill="#ffffff"/></svg>' );
	$swrite['header']['logo']['source']        = 'custom';
	$swrite['header']['logo']['url']           = 'data:image/svg+xml,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40"><rect width="160" height="40" fill="#d63638"/></svg>' );
	$swrite['sns'][]                           = array( 'service' => 'rss', 'url' => 'https://example.com/feed/' );
	$swrite['header']['sns']                   = true;
	$write( 'search-icon', $swrite, $page );
	$write( 'mobile-extras', $ex, $page );
	$drawer                                    = $on;
	$drawer['header']['drawer']['pc']          = 'replace';
	$drawer['header']['drawer']['side']        = 'left';
	$drawer['header']['drawer']['width']       = 420;
	$drawer['header']['drawer']['tel']         = array( 'label' => 'お電話でのお問い合わせ', 'number' => '03-1234-5678' );
	$drawer['header']['drawer']['contact']     = array( 'label' => 'お問い合わせ', 'url' => '/contact/' );
	$drawer['header']['drawer']['note']        = "平日 9〜18時\n土日祝はお休みです";
	$drawer['header']['mobile']['showSearch']  = true;
	$write( 'drawer', $drawer, $page );
	$dbutton                                   = $on;
	$dbutton['header']['drawer']['pc']         = 'button';
	$write( 'drawer-button', $dbutton, $page );
	$mbar                                 = $on;
	$mbar['footer']['mobileBar']['show']  = true;
	$mbar['footer']['mobileBar']['accent'] = '#d63638';
	$write( 'mobile-bar', $mbar, $page );
	// Over a hero block at the top of the content.
	$over_s = $no_area;
	$over_c = array_merge( $page, array( 'blockHero' => true ) );
	$hero   = '<div class="wp-block-post-content"><div class="wp-block-neco-hero"><div class="neco-hero__slides"><div class="neco-hero-slide" style="background:#264653;--neco-hero-min-height:70vh"><div class="neco-hero-slide__content"><h2 id="hero-title" style="margin:0;color:#fff">ヒーローの見出し</h2></div></div></div></div><p style="max-width:760px;margin:24px auto">ヒーローの下の本文です。</p></div>';
	$html   = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>over-hero</title>'
		. '<link rel="stylesheet" href="file://' . $css_file . '"><link rel="stylesheet" href="file://' . realpath( __DIR__ . '/../../packages/blocks/hero/style.css' ) . '"><style id="neco-header-studio-inline-css">' . R::css( $over_s ) . '</style>'
		. '<style>body{margin:0;font-family:sans-serif}</style></head><body>'
		. R::header( $over_s, $over_c ) . '<main id="main">' . $hero . $body . '</main></body></html>';
	file_put_contents( $out . '/over-hero.html', $html ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
	echo "pages written to $out\n";
}

echo $failures ? "\n$failures FAILED\n" : "\nall header studio checks passed\n";
exit( $failures ? 1 : 0 );
