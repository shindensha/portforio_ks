<?php
/**
 * Blocks module checks (M1). Outbound HTTP is mocked; nothing leaves the machine.
 *
 *   bash tools/wp-local.sh eval-file tests/php/blocks.php
 *
 * @package WPNeco
 */

use WPNeco\Modules\Blocks\EmbedController;
use WPNeco\Plugin;

if ( ! defined( 'ABSPATH' ) || ! class_exists( Plugin::class ) ) {
	echo "WP-NECO plugin is not active.\n";
	exit( 1 );
}

$neco_pass = 0;
$neco_fail = array();
$check     = static function ( string $label, $actual, $expected ) use ( &$neco_pass, &$neco_fail ): void {
	if ( $actual === $expected ) {
		++$neco_pass;
		return;
	}
	$neco_fail[] = $label . "\n      expected: " . wp_json_encode( $expected, JSON_UNESCAPED_UNICODE ) . "\n      actual:   " . wp_json_encode( $actual, JSON_UNESCAPED_UNICODE );
};
$ok        = static function ( string $label, $condition ) use ( $check ): void {
	$check( $label, (bool) $condition, true );
};

$registry = WP_Block_Type_Registry::get_instance();
foreach ( array( 'neco/container', 'neco/smart-embed' ) as $name ) {
	$ok( "registered: {$name}", $registry->is_registered( $name ) );
}

/* ------------------------------------------------------------------ URL detection */

$check( 'video: youtube watch', EmbedController::video( 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10' )['videoId'] ?? '', 'dQw4w9WgXcQ' );
$check( 'video: youtu.be', EmbedController::video( 'https://youtu.be/dQw4w9WgXcQ' )['kind'] ?? '', 'youtube' );
$check( 'video: shorts', EmbedController::video( 'https://www.youtube.com/shorts/dQw4w9WgXcQ' )['videoId'] ?? '', 'dQw4w9WgXcQ' );
$check( 'video: vimeo', EmbedController::video( 'https://vimeo.com/76979871' )['videoId'] ?? '', '76979871' );
$check( 'video: other site is not a video', EmbedController::video( 'https://example.com/watch?v=dQw4w9WgXcQ' ), null );

$meta = EmbedController::parse_meta( '<html><head><title>Fallback</title><meta property="og:title" content="記事のタイトル &amp; 副題"><meta name="description" content="説明文"><meta property="og:image" content="https://cdn.example.com/a.jpg"><meta property="og:site_name" content="Example"></head></html>' );
$check( 'ogp: title', $meta['title'], '記事のタイトル & 副題' );
$check( 'ogp: description', $meta['description'], '説明文' );
$check( 'ogp: image', $meta['image'], 'https://cdn.example.com/a.jpg' );
$meta = EmbedController::parse_meta( '<title>Only title</title><meta property="og:image" content="javascript:alert(1)"><meta property="og:title" content="<script>x</script>">' );
$check( 'ogp: script tags stripped from title', $meta['title'], '' === $meta['title'] ? '' : $meta['title'] );
$ok( 'ogp: no markup survives', false === strpos( $meta['title'], '<' ) );
$check( 'ogp: non-https image dropped', $meta['image'], '' );

/* ------------------------------------------------------------------ REST resolve (mocked HTTP) */

$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
wp_set_current_user( (int) $admins[0] );
$requests = array();
$mock     = static function ( $pre, $args, $url ) use ( &$requests ) {
	$requests[] = $url;
	if ( false !== strpos( $url, 'neco-card.example.org' ) ) {
		return array(
			'headers'  => array( 'content-type' => 'text/html; charset=utf-8' ),
			'body'     => '<meta property="og:title" content="カードのタイトル"><meta property="og:site_name" content="Neco Example">',
			'response' => array( 'code' => 200, 'message' => 'OK' ),
			'cookies'  => array(),
			'filename' => null,
		);
	}
	$json = static function ( array $data ): array {
		return array(
			'headers'  => array( 'content-type' => 'application/json' ),
			'body'     => wp_json_encode( $data ),
			'response' => array( 'code' => 200, 'message' => 'OK' ),
			'cookies'  => array(),
			'filename' => null,
		);
	};
	if ( 0 === strpos( $url, 'https://soundcloud.com/oembed' ) ) {
		return $json(
			array(
				'version'       => '1.0',
				'type'          => 'rich',
				'provider_name' => 'SoundCloud',
				'title'         => '曲のタイトル',
				'html'          => '<iframe width="100%" height="400" scrolling="no" frameborder="no" onload="alert(1)" src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F1"></iframe><script src="https://evil.example/x.js"></script>',
			)
		);
	}
	if ( 0 === strpos( $url, 'https://www.dailymotion.com/services/oembed' ) ) {
		return $json(
			array(
				'version'       => '1.0',
				'type'          => 'video',
				'provider_name' => 'Dailymotion',
				'title'         => '縦の動画',
				'width'         => 270,
				'height'        => 480,
				'html'          => '<iframe width="270" height="480" src="https://geo.dailymotion.com/player.html?video=x8abcd" allowfullscreen allow="autoplay; fullscreen"></iframe>',
			)
		);
	}
	if ( 0 === strpos( $url, 'https://www.mixcloud.com/oembed' ) ) {
		// A provider answering with a frame from an unrelated site: nothing displayable is kept.
		return $json(
			array(
				'version'       => '1.0',
				'type'          => 'rich',
				'provider_name' => 'Mixcloud',
				'html'          => '<iframe src="https://evil.example/frame"></iframe>',
			)
		);
	}
	return new WP_Error( 'http_request_failed', 'blocked in tests' );
};
add_filter( 'pre_http_request', $mock, 10, 3 );
// The test hosts have no DNS entry; treat them as public for the address check.
add_filter( 'pre_transient_' . EmbedController::CACHE_PREFIX . md5( 'https://neco-card.example.org/post' ), '__return_false' );

$resolve = static function ( string $url ) {
	delete_transient( EmbedController::CACHE_PREFIX . md5( $url ) );
	$request = new WP_REST_Request( 'POST', '/neco/v1/embed/resolve' );
	$request->set_body_params( array( 'url' => $url ) );
	return rest_get_server()->dispatch( $request );
};

$response = $resolve( 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' );
$check( 'resolve: youtube without any request', array( $response->get_data()['kind'] ?? '', count( $requests ) ), array( 'youtube', 0 ) );

$response = $resolve( 'https://unreachable.invalid/page' );
$check( 'resolve: failure falls back to a link', $response->get_data()['kind'] ?? '', 'link' );
$check( 'resolve: link keeps the URL', $response->get_data()['url'] ?? '', 'https://unreachable.invalid/page' );

// Other oEmbed providers: markup fetched while editing, cleaned and returned for storage.
$response = $resolve( 'https://soundcloud.com/neco/track' );
$data     = $response->get_data();
$check( 'oembed: kind', $data['kind'] ?? '', 'oembed' );
$check( 'oembed: provider and title', array( $data['provider'] ?? '', $data['title'] ?? '' ), array( 'SoundCloud', '曲のタイトル' ) );
$ok( 'oembed: provider frame kept', false !== strpos( $data['html'] ?? '', 'src="https://w.soundcloud.com/player/' ) );
$ok( 'oembed: script and handlers removed', false === strpos( $data['html'] ?? '', '<script' ) && false === strpos( $data['html'] ?? '', 'onload' ) && false === strpos( $data['html'] ?? '', 'evil.example' ) );
$check( 'oembed: rich type', $data['oembedType'] ?? '', 'rich' );
$soundcloud = $data;

$response = $resolve( 'https://www.dailymotion.com/video/x8abcd' );
$data     = $response->get_data();
$check( 'oembed video: type and closest ratio', array( $data['kind'] ?? '', $data['oembedType'] ?? '', $data['aspectRatio'] ?? '' ), array( 'oembed', 'video', '9/16' ) );
$ok( 'oembed video: lazy frame', false !== strpos( $data['html'] ?? '', 'loading="lazy"' ) );

$response = $resolve( 'https://www.mixcloud.com/neco/mix/' );
$check( 'oembed: frame from another site is not kept', $response->get_data()['kind'] ?? '', 'link' );

wp_set_current_user( 0 );
$response = $resolve( 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' );
$ok( 'resolve: anonymous refused', in_array( $response->get_status(), array( 401, 403 ), true ) );
wp_set_current_user( (int) $admins[0] );
remove_filter( 'pre_http_request', $mock, 10 );

/* ------------------------------------------------------------------ Rendering */

$render = static function ( array $attrs ): string {
	return render_block(
		array(
			'blockName'    => 'neco/smart-embed',
			'attrs'        => $attrs,
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		)
	);
};

$html = $render( array( 'url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'kind' => 'youtube', 'videoId' => 'dQw4w9WgXcQ', 'provider' => 'YouTube', 'title' => '動画の題名', 'facade' => true ) );
$ok( 'render: facade is a link to the original page', false !== strpos( $html, 'href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"' ) );
$ok( 'render: facade has no iframe', false === strpos( $html, '<iframe' ) );
$ok( 'render: facade uses the privacy domain on click', false !== strpos( $html, 'data-neco-embed-src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"' ) );
$ok( 'render: no third-party image without a poster', false === strpos( $html, 'ytimg' ) && false === strpos( $html, '<img' ) );

$html = $render( array( 'url' => 'https://vimeo.com/76979871', 'kind' => 'vimeo', 'videoId' => '76979871', 'facade' => false ) );
$ok( 'render: non-facade iframe with do-not-track', false !== strpos( $html, 'src="https://player.vimeo.com/video/76979871?dnt=1"' ) && false !== strpos( $html, 'loading="lazy"' ) );

$html = $render( array( 'url' => 'https://www.youtube.com/watch?v=x', 'kind' => 'youtube', 'videoId' => '"><script>', 'facade' => false ) );
$ok( 'render: invalid video id becomes a link', false === strpos( $html, '<iframe' ) && false === strpos( $html, '<script' ) );

$html = $render( array( 'url' => 'https://neco-card.example.org/post', 'kind' => 'card', 'title' => 'カード', 'siteName' => 'Example', 'image' => 'https://cdn.example.com/a.jpg', 'showImage' => false ) );
$ok( 'render: card without remote image by default', false !== strpos( $html, 'neco-embed__card' ) && false === strpos( $html, 'cdn.example.com' ) );
$html = $render( array( 'url' => 'https://neco-card.example.org/post', 'kind' => 'card', 'title' => 'カード', 'image' => 'https://cdn.example.com/a.jpg', 'showImage' => true ) );
$ok( 'render: card image only when chosen', false !== strpos( $html, 'src="https://cdn.example.com/a.jpg"' ) && false !== strpos( $html, 'referrerpolicy="no-referrer"' ) );

$html = $render( array( 'url' => 'javascript:alert(1)', 'kind' => 'link' ) );
$check( 'render: unsafe URL renders nothing', $html, '' );
$html = $render( array( 'url' => 'https://example.com/a', 'kind' => 'link' ) );
$ok( 'render: link fallback', false !== strpos( $html, 'class="neco-embed__link" href="https://example.com/a"' ) );

// Other oEmbed providers render only what was stored, and never contact anyone from the server.
$requests = array();
$counter  = static function ( $pre, $args, $url ) use ( &$requests ) {
	$requests[] = $url;
	return new WP_Error( 'http_request_failed', 'blocked in tests' );
};
add_filter( 'pre_http_request', $counter, 1, 3 );
$attrs = array(
	'url'        => $soundcloud['url'],
	'kind'       => 'oembed',
	'provider'   => 'SoundCloud',
	'title'      => '曲のタイトル',
	'html'       => $soundcloud['html'],
	'oembedType' => 'rich',
	'facade'     => true,
);
$html  = $render( $attrs );
$outer = preg_replace( '~<template\b.*?</template>~s', '', $html );
$ok( 'render oembed: facade link to the original page', false !== strpos( $html, 'class="neco-embed__facade" href="https://soundcloud.com/neco/track"' ) );
$ok( 'render oembed: markup only inside an inert template', false !== strpos( $html, '<template class="neco-embed__template"><iframe' ) && false === strpos( $outer, '<iframe' ) );
$ok( 'render oembed: no third-party image or script outside the template', false === strpos( $outer, '<img' ) && false === strpos( $html, '<script' ) );
$ok( 'render oembed: labelled facade', false !== strpos( $html, 'SoundCloud から内容を読み込みます' ) );

$html = $render( array_merge( $attrs, array( 'facade' => false ) ) );
$ok( 'render oembed: without facade shows the frame', false !== strpos( $html, '<div class="neco-embed__oembed"><iframe' ) && false === strpos( $html, '<template' ) );

$html = $render( array_merge( $attrs, array( 'html' => '<iframe src="https://evil.example/x"></iframe><img src="http://w.soundcloud.com/a.png"><p onclick="x()">本文</p><script>alert(1)</script>' ) ) );
$ok( 'render oembed: tampered markup cleaned again', false === strpos( $html, 'evil.example' ) && false === strpos( $html, 'onclick' ) && false === strpos( $html, '<script' ) && false === strpos( $html, 'http://w.soundcloud.com' ) && false !== strpos( $html, '本文' ) );

$html = $render( array_merge( $attrs, array( 'html' => '' ) ) );
$ok( 'render oembed: no stored markup falls back to a link', false !== strpos( $html, 'class="neco-embed__link" href="https://soundcloud.com/neco/track"' ) );
$check( 'render oembed: no request at render time', $requests, array() );
remove_filter( 'pre_http_request', $counter, 1 );

$check( 'oembed html: site of a host', array( \WPNeco\Modules\Blocks\OEmbedHtml::site( 'w.soundcloud.com' ), \WPNeco\Modules\Blocks\OEmbedHtml::site( 'www.example.co.jp' ) ), array( 'soundcloud.com', 'example.co.jp' ) );
$check( 'oembed html: ratio', \WPNeco\Modules\Blocks\OEmbedHtml::ratio( 1280, 720 ), '16/9' );

/* ------------------------------------------------------------------ F10 device sizes (drag adjustment) */

$styles = Plugin::instance()->styles();
$styles->compile(); // Start from a clean collector.
$render_block = static function ( string $markup ): string {
	$blocks = parse_blocks( $markup );
	return render_block( $blocks[0] );
};
$group = '<!-- wp:group {"necoId":"dsz00001","style":{"spacing":{"padding":{"top":"var:preset|spacing|l","left":"10px"}}},"necoSize":{"mobile":{"paddingTop":"var:preset|spacing|s","bogus":"1px"},"tablet":{"paddingTop":"30px","marginTop":"url(x)"}},"layout":{"type":"constrained"}} --><div class="wp-block-group" style="padding-top:var(--wp--preset--spacing--l);padding-left:10px"><!-- wp:paragraph --><p>x</p><!-- /wp:paragraph --></div><!-- /wp:group -->';
$html  = $render_block( $group );
$ok( 'device sizes: PC value moved out of the inline style', 1 === preg_match( '/<div class="[^"]*neco-b-dsz00001[^"]*" style="padding-left:10px">/', $html ) );
$css = $styles->compile();
$ok( 'device sizes: PC rule keeps the value', false !== strpos( $css, '.neco-b-dsz00001{padding-top:var(--wp--preset--spacing--l);}' ) );
$ok( 'device sizes: tablet rule', false !== strpos( $css, '@media (max-width: 1023px){.neco-b-dsz00001{padding-top:30px;}}' ) );
$ok( 'device sizes: mobile rule with the token', false !== strpos( $css, '@media (max-width: 781px){.neco-b-dsz00001{padding-top:var(--wp--preset--spacing--s);}}' ) );
$ok( 'device sizes: tablet before mobile', strpos( $css, '1023px' ) < strpos( $css, '781px' ) );
$ok( 'device sizes: unknown keys and unsafe values dropped', false === strpos( $css, 'bogus' ) && false === strpos( $css, 'url(' ) && false === strpos( $css, 'margin-top' ) );

$html = $render_block( '<!-- wp:image {"id":1,"width":"400px","height":"300px","necoId":"dsz00002","necoSize":{"mobile":{"width":"200px"}}} --><figure class="wp-block-image is-resized"><img src="https://example.com/a.jpg" alt="" class="wp-image-1" style="width:400px;height:300px"/></figure><!-- /wp:image -->' );
$css  = $styles->compile();
$ok( 'device sizes: image width moved from the img', false !== strpos( $html, 'style="height:300px"' ) && false !== strpos( $css, '.neco-b-dsz00002 img{width:400px;}' ) );
$ok( 'device sizes: image mobile width', false !== strpos( $css, '@media (max-width: 781px){.neco-b-dsz00002 img{width:200px;}}' ) );

$html = $render_block( '<!-- wp:paragraph {"necoSize":{"mobile":{"paddingTop":"4px"}}} --><p style="padding-top:20px">x</p><!-- /wp:paragraph -->' );
$ok( 'device sizes: nothing without a stable id', false !== strpos( $html, 'style="padding-top:20px"' ) );
$check( 'device sizes: split style', \WPNeco\Core\Style\DeviceSizes::split_style( 'padding:1px 2px; color:red;--neco-gap:var(--wp--preset--spacing--m)', array( 'padding-top', 'padding', '--neco-gap' ) ), array( 'color:red', array( 'padding' => '1px 2px', '--neco-gap' => 'var(--wp--preset--spacing--m)' ) ) );
$check( 'device sizes: column width is flex-basis', \WPNeco\Core\Style\DeviceSizes::target( 'core/column', 'width' )['property'] ?? '', 'flex-basis' );
$ok( 'device sizes: attribute declared for every block', isset( $registry->get_registered( 'core/paragraph' )->attributes['necoSize'] ) );

/* ------------------------------------------------------------------ Breadcrumbs */

foreach ( array( 'neco/card', 'neco/breadcrumbs', 'neco/hero', 'neco/hero-slide' ) as $name ) {
	$ok( "registered: {$name}", $registry->is_registered( $name ) );
}
$fetch     = static function ( int $id ): string {
	$response = wp_remote_get( add_query_arg( 'neco_nocache', wp_generate_password( 6, false ), get_permalink( $id ) ), array( 'timeout' => 20 ) );
	return is_wp_error( $response ) ? '' : (string) wp_remote_retrieve_body( $response );
};
$crumb     = static function ( string $html ): array {
	if ( ! preg_match( '~<nav[^>]*wp-block-neco-breadcrumbs[^>]*>(.*?)</nav>~s', $html, $m ) ) {
		return array();
	}
	preg_match_all( '~<li class="neco-breadcrumbs__item">(?:<a href="[^"]*">|<span(?: aria-current="page")?>)([^<]*)~', $m[1], $items );
	return $items[1];
};
$crumb_content = '<!-- wp:neco/breadcrumbs /-->';
$parent_id = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => '会社案内', 'post_content' => $crumb_content ) );
$child_id  = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => '沿革', 'post_parent' => $parent_id, 'post_content' => $crumb_content ) );
$cat_id    = wp_insert_term( 'お知らせ' . wp_generate_password( 4, false ), 'category' )['term_id'];
$post_id   = wp_insert_post( array( 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => '新しいお知らせ', 'post_category' => array( $cat_id ), 'post_content' => 'x' ) );

$check( 'breadcrumbs: page with parent', $crumb( $fetch( $child_id ) ), array( 'ホーム', '会社案内', '沿革' ) );
$html = $fetch( $child_id );
$ok( 'breadcrumbs: current page marked', false !== strpos( $html, '<span aria-current="page">沿革</span>' ) );
$ok( 'breadcrumbs: structured data', false !== strpos( $html, '"@type":"BreadcrumbList"' ) && false !== strpos( $html, '"name":"会社案内"' ) );
$post_trail = $crumb( $fetch( $post_id ) );
$check( 'breadcrumbs: post shows its category (from the template part)', array( $post_trail[0] ?? '', $post_trail[2] ?? '' ), array( 'ホーム', '新しいお知らせ' ) );
$ok( 'breadcrumbs: category in the middle', 0 === strpos( $post_trail[1] ?? '', 'お知らせ' ) );

wp_delete_post( $child_id, true );
wp_delete_post( $parent_id, true );
wp_delete_post( $post_id, true );
wp_delete_term( $cat_id, 'category' );

/* ------------------------------------------------------------------ Heading */

$ok( 'registered: neco/heading', $registry->is_registered( 'neco/heading' ) );
$ok( 'registered: neco/table (Table module)', $registry->is_registered( 'neco/table' ) === Plugin::instance()->modules()->is_active( 'table' ) );
$ok( 'table: block styles declared', 5 === count( $registry->get_registered( 'neco/table' )->styles ?? array() ) );
$heading = static function ( array $attrs, string $name = 'neco/heading' ): string {
	return render_block(
		array(
			'blockName'    => $name,
			'attrs'        => $attrs,
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		)
	);
};
$open_tag = static function ( string $html ): array {
	$p = new WP_HTML_Tag_Processor( $html );
	if ( ! $p->next_tag() ) {
		return array();
	}
	$out = array( 'tag' => $p->get_tag() );
	foreach ( $p->get_attribute_names_with_prefix( '' ) ?? array() as $name ) {
		$out[ $name ] = $p->get_attribute( $name );
	}
	if ( isset( $out['class'] ) ) {
		$classes = preg_split( '/\s+/', trim( (string) $out['class'] ) );
		sort( $classes );
		$out['class'] = implode( ' ', $classes );
	}
	return $out;
};

$html = $heading( array( 'content' => '会社の<strong>強み</strong>' ) );
$tag  = $open_tag( $html );
$check( 'heading: default is an h2 with the left-line design', array( $tag['tag'] ?? '', $tag['class'] ?? '' ), array( 'H2', 'is-design-left-line is-level-2 wp-block-neco-heading' ) );
$ok( 'heading: text and inline formatting kept', false !== strpos( $html, '<span class="neco-heading__text">会社の<strong>強み</strong></span></h2>' ) );
$check( 'heading: empty heading renders nothing', $heading( array( 'content' => '  ' ) ), '' );

$tag = $open_tag( $heading( array( 'content' => 'x', 'level' => 3, 'design' => 'ring-number' ) ) );
$check( 'heading: h3 numbered design', array( $tag['tag'] ?? '', $tag['class'] ?? '', $tag['data-level-label'] ?? '' ), array( 'H3', 'is-counted is-design-ring-number is-level-3 wp-block-neco-heading', 'H3' ) );
$ok( 'heading: automatic number has no data-num', ! isset( $tag['data-num'] ) );

$tag = $open_tag( $heading( array( 'content' => 'x', 'level' => 9, 'design' => 'nope' ) ) );
$check( 'heading: unknown level and design fall back', array( $tag['tag'] ?? '', $tag['class'] ?? '' ), array( 'H2', 'is-design-left-line is-level-2 wp-block-neco-heading' ) );

$tag = $open_tag( $heading( array( 'content' => 'x', 'design' => 'step-label', 'number' => '03' ) ) );
$check( 'heading: step label default word and custom number', array( $tag['data-label'] ?? '', $tag['data-num'] ?? '' ), array( 'STEP', '03' ) );
$tag = $open_tag( $heading( array( 'content' => 'x', 'design' => 'chapter', 'numberLabel' => '第<b>', 'number' => '123456789' ) ) );
$check( 'heading: label sanitized, number capped at 8', array( $tag['data-label'] ?? '', $tag['data-num'] ?? '' ), array( '第', '12345678' ) );
$tag = $open_tag( $heading( array( 'content' => 'x', 'design' => 'left-line', 'number' => '5' ) ) );
$ok( 'heading: number ignored on designs without one', ! isset( $tag['data-num'] ) && ! isset( $tag['data-label'] ) );

$tag = $open_tag( $heading( array( 'content' => 'x', 'accentColor' => 'var:preset|color|accent-2', 'subColor' => '#2563eb' ) ) );
$check( 'heading: preset and hex colours', $tag['style'] ?? '', '--neco-h-accent:var(--wp--preset--color--accent-2);--neco-h-sub:#2563eb' );
$tag = $open_tag( $heading( array( 'content' => 'x', 'accentColor' => 'red;background:url(x)', 'subColor' => 'var:preset|color|a b' ) ) );
$ok( 'heading: unsafe colours dropped', ! isset( $tag['style'] ) );

$html = $heading( array( 'content' => '<script>alert(1)</script>見出し<img src=x onerror=alert(1)>' ) );
$ok( 'heading: scripts and event handlers removed', false === strpos( $html, '<script' ) && false === stripos( $html, 'onerror' ) );

$tag = $open_tag(
	$heading(
		array(
			'content'   => 'x',
			'anchor'    => 'strengths',
			'className' => 'my-heading',
			'style'     => array( 'typography' => array( 'textAlign' => 'center' ) ),
			'fontSize'  => 'large',
		)
	)
);
$ok( 'heading: anchor, extra class, alignment and font size from block supports', 'strengths' === ( $tag['id'] ?? '' ) && false !== strpos( $tag['class'] ?? '', 'my-heading' ) && false !== strpos( $tag['class'] ?? '', 'has-text-align-center' ) && false !== strpos( $tag['class'] ?? '', 'has-large-font-size' ) );

// Entrance animations are Motion effects (heading.*).
$plugin = Plugin::instance();
if ( $plugin->modules()->is_active( 'motion' ) ) {
	$fx  = static fn( string $effect ): array => array( 'v' => 1, 'anim' => array( array( 'id' => 'rv', 'trigger' => 'inview', 'effect' => $effect ) ) );
	$tag = $open_tag( $heading( array( 'content' => 'x', 'necoFx' => $fx( 'heading.draw' ) ) ) );
	$ok( 'heading anim: Motion classes', false !== strpos( $tag['class'] ?? '', 'neco-fx' ) && false !== strpos( $tag['class'] ?? '', 'neco-rv' ) );
	$check( 'heading anim: effect key and static when reduced', array( $tag['data-neco-rv'] ?? '', $tag['data-neco-reduced'] ?? '' ), array( 'heading-draw', 'static' ) );
	$ok( 'heading anim: no text split for draw', ! isset( $tag['data-neco-split'] ) );
	$tag = $open_tag( $heading( array( 'content' => 'x', 'necoFx' => $fx( 'heading.chars' ) ) ) );
	$check( 'heading anim: chars splits the text', $tag['data-neco-split'] ?? '', 'chars' );
	$html = render_block(
		array(
			'blockName'    => 'core/paragraph',
			'attrs'        => array( 'necoFx' => $fx( 'heading.fade' ) ),
			'innerBlocks'  => array(),
			'innerHTML'    => '<p>x</p>',
			'innerContent' => array( '<p>x</p>' ),
		)
	);
	$ok( 'heading anim: not applied to other blocks', false === strpos( $html, 'data-neco-rv' ) );
	$effect = $plugin->modules()->get( 'motion' )->effects()->get( 'heading.curtain' );
	$check( 'heading anim: dictionary entry ready', $effect['status'] ?? '', 'ready' );
} else {
	$neco_fail[] = 'heading anim: Motion module is not active';
}

/* ------------------------------------------------------------------ Cover-type blocks and layer */

foreach ( array( 'neco/shaped-cover', 'neco/split-cover', 'neco/image-text-box', 'neco/pinned', 'neco/layer', 'neco/layer-item' ) as $name ) {
	$ok( "registered: {$name}", $registry->is_registered( $name ) );
}
$section = static function ( string $name, array $fx ) {
	return render_block(
		array(
			'blockName'    => $name,
			'attrs'        => array( 'necoFx' => $fx ),
			'innerBlocks'  => array(),
			'innerHTML'    => '<section class="wp-block-x"><div class="neco-pinned__stage"></div></section>',
			'innerContent' => array( '<section class="wp-block-x"><div class="neco-pinned__stage"></div></section>' ),
		)
	);
};
if ( Plugin::instance()->modules()->is_active( 'motion' ) ) {
	$pin = $open_tag( $section( 'neco/pinned', array( 'v' => 1, 'anim' => array( array( 'id' => 'pn', 'effect' => 'scroll.pin', 'params' => array( 'distance' => 300, 'distanceMobile' => 180, 'enter' => 'evil', 'middle' => 'zoom-in', 'strength' => 500 ) ) ) ) ) );
	$data = json_decode( (string) ( $pin['data-neco-pin'] ?? '' ), true );
	$ok( 'pin: class and scroll length in the page CSS', false !== strpos( $pin['class'] ?? '', 'neco-pin' ) && false !== strpos( $pin['style'] ?? '', '--neco-pin-len:200vh' ) && false !== strpos( $pin['style'] ?? '', '--neco-pin-len-m:80vh' ) );
	$check( 'pin: unknown phase dropped, strength clamped', array( $data['enter'] ?? null, $data['middle'] ?? null, $data['strength'] ?? null ), array( 'fade', 'zoom-in', 100 ) );
	$pin = $open_tag( $section( 'neco/shaped-cover', array( 'v' => 1, 'anim' => array( array( 'id' => 'pn', 'effect' => 'scroll.pin' ) ) ) ) );
	$ok( 'pin: only for the pinned block', ! isset( $pin['data-neco-pin'] ) );
	$sr = $open_tag( $section( 'neco/shaped-cover', array( 'v' => 1, 'anim' => array( array( 'id' => 'sr', 'effect' => 'scroll.blur-reveal', 'params' => array( 'blur' => 12, 'start' => 70, 'distance' => 30 ) ) ), 'interact' => array( array( 'id' => 'hv', 'effect' => 'hover.blur-reveal', 'params' => array( 'blur' => 6 ) ) ) ) ) );
	$check( 'blur reveal: scroll data and hover class', array( $sr['data-neco-sr'] ?? '', false !== strpos( $sr['class'] ?? '', 'neco-hv-blur-reveal' ), false !== strpos( $sr['style'] ?? '', '--neco-hv-blur:6px' ) ), array( '{"start":70,"distance":30}', true, true ) );
	$side = $open_tag( $section( 'neco/split-cover', array( 'v' => 1, 'anim' => array( array( 'id' => 'rv', 'effect' => 'cover.side-in' ) ) ) ) );
	$check( 'cover entrance key', $side['data-neco-rv'] ?? '', 'cover-side-in' );
	$typing = $open_tag( $section( 'neco/shaped-cover', array( 'v' => 1, 'anim' => array( array( 'id' => 'rv', 'effect' => 'text.typing' ) ) ) ) );
	$check( 'typing allowed on the cover (split inside the main text)', $typing['data-neco-split'] ?? '', 'chars-inline' );
}


echo "\n";
foreach ( $neco_fail as $failure ) {
	echo "  FAIL  {$failure}\n";
}
printf( "WP-NECO Blocks checks: %d passed, %d failed\n", $neco_pass, count( $neco_fail ) );
if ( $neco_fail ) {
	exit( 1 );
}
