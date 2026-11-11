<?php
/**
 * Layout module checks (M1: F11 page display, header behaviour, F07 post list).
 *
 *   bash tools/wp-local.sh eval-file tests/php/layout.php
 *
 * Changes made on the site (pages, a custom header part, options) are undone at the end.
 *
 * @package WPNeco
 */

use WPNeco\Modules\Layout\PostList;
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
$fetch     = static function ( int $id ): string {
	$response = wp_remote_get( add_query_arg( 'neco_nocache', wp_generate_password( 6, false ), get_permalink( $id ) ), array( 'timeout' => 20 ) );
	return is_wp_error( $response ) ? '' : (string) wp_remote_retrieve_body( $response );
};

$site_before = get_option( 'neco_site', null );
$admins      = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
wp_set_current_user( (int) $admins[0] );
$created = array();

/* ------------------------------------------------------------------ F11 page display */

$make_page = static function ( string $title, array $meta ) use ( &$created ): int {
	$id = wp_insert_post(
		array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_title'   => $title,
			'post_content' => "<!-- wp:paragraph -->\n<p>本文の段落</p>\n<!-- /wp:paragraph -->",
		)
	);
	if ( $meta ) {
		update_post_meta( $id, '_neco_page', $meta );
	}
	$created[] = $id;
	return $id;
};

$plain       = $make_page( 'neco display plain', array() );
$no_header   = $make_page( 'neco display no header', array( 'display' => array( 'header' => 'hide' ) ) );
$no_logo_nav = $make_page( 'neco display no logo', array( 'display' => array( 'logo' => 'hide', 'nav' => 'hide' ) ) );
$no_title    = $make_page( 'neco display no title', array( 'display' => array( 'title' => 'hide', 'footer' => 'hide' ) ) );
$transparent = $make_page( 'neco display transparent', array( 'display' => array( 'transparentHeader' => 'on' ) ) );

$html = $fetch( $plain );
$ok( 'plain: header part rendered', false !== strpos( $html, 'neco-header' ) );
$ok( 'plain: site title in header', false !== strpos( $html, 'wp-block-site-title' ) );
$ok( 'plain: page title shown', false !== strpos( $html, 'neco display plain</h1>' ) );
$ok( 'plain: footer rendered', false !== strpos( $html, 'neco-footer' ) );
$ok( 'plain: no header assets', false === strpos( $html, 'layout/assets/header.css' ) );

$html = $fetch( $no_header );
$ok( 'header hidden: no header part', false === strpos( $html, 'neco-header' ) );
$ok( 'header hidden: body class', 1 === preg_match( '/<body[^>]*class="[^"]*\bneco-no-header\b/', $html ) );
$ok( 'header hidden: content and footer still there', false !== strpos( $html, '本文の段落' ) && false !== strpos( $html, 'neco-footer' ) );

$html     = $fetch( $no_logo_nav );
$header   = preg_match( '/<header[^>]*>(.*?)<\/header>/s', $html, $m ) ? $m[1] : '';
$ok( 'logo/nav hidden: header still rendered', '' !== $header );
$ok( 'logo/nav hidden: no site title in header', false === strpos( $header, 'wp-block-site-title' ) );
$ok( 'logo/nav hidden: no navigation in header', false === strpos( $header, 'wp-block-navigation' ) );
$ok( 'logo/nav hidden: footer site title untouched', 1 === preg_match( '/<footer.*wp-block-site-title/s', $html ) );

$html = $fetch( $no_title );
$ok( 'title hidden: page title removed', false === strpos( $html, 'neco display no title</h1>' ) );
$ok( 'title hidden: footer removed', false === strpos( $html, 'neco-footer' ) );
$ok( 'title hidden: <title> element kept', false !== strpos( $html, '<title>neco display no title' ) );

$html = $fetch( $transparent );
$ok( 'transparent: body class', 1 === preg_match( '/<body[^>]*class="[^"]*\bneco-transparent-header\b/', $html ) );
$ok( 'transparent: header class', false !== strpos( $html, 'neco-header--transparent' ) );
$ok( 'transparent: header assets loaded', false !== strpos( $html, 'layout/assets/header.css' ) && false !== strpos( $html, 'build/layout-header.js' ) );

// Removing the override brings the site default back.
update_post_meta( $no_header, '_neco_page', array() );
$ok( 'reset: header back after removing the override', false !== strpos( $fetch( $no_header ), 'neco-header' ) );

// Site default: hide titles everywhere, then a page shows its own again.
$site            = is_array( $site_before ) ? $site_before : array();
$site['display'] = array( 'title' => 'hide' );
update_option( 'neco_site', $site );
$ok( 'site default: titles hidden', false === strpos( $fetch( $plain ), 'neco display plain</h1>' ) );
update_post_meta( $plain, '_neco_page', array( 'display' => array( 'title' => 'show' ) ) );
$ok( 'site default: page override wins', false !== strpos( $fetch( $plain ), 'neco display plain</h1>' ) );
if ( null === $site_before ) {
	delete_option( 'neco_site' );
} else {
	update_option( 'neco_site', $site_before );
}

/* ------------------------------------------------------------------ Page meta sanitizing (REST path) */

$clean = \WPNeco\Core\Settings\PageMeta::sanitize(
	array(
		'display' => array( 'header' => 'hide', 'logo' => 'explode', 'title' => 'inherit' ),
		'header'  => array( 'height' => array( 'base' => '90px', 'mobile' => '9999px' ) ),
		'future'  => array( 'kept' => true ),
	)
);
$check( 'meta: invalid and inherit values dropped', $clean['display'], array( 'header' => 'hide' ) );
$check( 'meta: height clamped', $clean['header']['height'], array( 'base' => '90px', 'mobile' => '240px' ) );
$check( 'meta: unknown keys kept for other modules', $clean['future'], array( 'kept' => true ) );

$request = new WP_REST_Request( 'POST', '/wp/v2/pages/' . $plain );
$request->set_body_params( array( 'meta' => array( '_neco_page' => array( 'display' => array( 'nav' => 'hide' ) ) ) ) );
$response = rest_get_server()->dispatch( $request );
$check( 'rest: editor can save page display', $response->get_status(), 200 );
$check( 'rest: saved value', get_post_meta( $plain, '_neco_page', true )['display'] ?? null, array( 'nav' => 'hide' ) );

wp_set_current_user( 0 );
$request = new WP_REST_Request( 'POST', '/wp/v2/pages/' . $plain );
$request->set_body_params( array( 'meta' => array( '_neco_page' => array( 'display' => array( 'header' => 'hide' ) ) ) ) );
$ok( 'rest: anonymous cannot save', 200 !== rest_get_server()->dispatch( $request )->get_status() );
wp_set_current_user( (int) $admins[0] );

/* ------------------------------------------------------------------ Header behaviour */

$theme_header = file_get_contents( get_template_directory() . '/parts/header.html' );
$custom       = str_replace(
	'<!-- wp:group {"className":"neco-header",',
	'<!-- wp:group {"className":"neco-header","necoHeader":{"sticky":true,"shrink":true,"hideOnScroll":"mobile"},',
	(string) $theme_header
);
$ok( 'fixture: custom header markup prepared', $custom !== $theme_header );
$part_id   = wp_insert_post(
	array(
		'post_type'    => 'wp_template_part',
		'post_status'  => 'publish',
		'post_name'    => 'header',
		'post_title'   => 'Header',
		'post_content' => $custom,
		'tax_input'    => array(
			'wp_theme'              => array( get_stylesheet() ),
			'wp_template_part_area' => array( 'header' ),
		),
	)
);
wp_set_object_terms( $part_id, get_stylesheet(), 'wp_theme' );
wp_set_object_terms( $part_id, 'header', 'wp_template_part_area' );

$html = $fetch( $plain );
$ok( 'header: sticky class', false !== strpos( $html, 'neco-header--sticky' ) );
$ok( 'header: shrink class', false !== strpos( $html, 'neco-header--shrink' ) );
$ok( 'header: hide-on-scroll class', false !== strpos( $html, 'neco-header--hide-on-scroll' ) );
$ok( 'header: data for runtime', false !== strpos( $html, 'data-neco-header="sticky shrink hide-mobile"' ) );
$ok( 'header: assets loaded', false !== strpos( $html, 'layout/assets/header.css' ) );

update_post_meta( $plain, '_neco_page', array( 'display' => array( 'transparentHeader' => 'on' ) ) );
$ok( 'header: page adds transparency', false !== strpos( $fetch( $plain ), 'neco-header--transparent' ) );
wp_delete_post( $part_id, true );

/* ------------------------------------------------------------------ F07 post list */

$state_before = PostList::state();
$page_id      = PostList::create(
	array(
		'title'   => 'neco 記事一覧テスト',
		'columns' => 3,
		'order'   => 'date-desc',
		'empty'   => 'まだありません',
		'excerpt' => true,
		'date'    => true,
	)
);
$ok( 'post list: page created', is_int( $page_id ) && $page_id > 0 );
$created[] = $page_id;
$page      = get_post( $page_id );
$check( 'post list: created as draft', $page->post_status, 'draft' );
$state = PostList::state();
$check( 'post list: page id stored', $state['pageId'], $page_id );
$ok( 'post list: managed block found', null !== PostList::find_managed( parse_blocks( $page->post_content ), $state['necoId'] ) );
$check( 'post list: status ok', PostList::status()['status'], 'ok' );

// Serialized markup survives a parse/serialize round trip (what the editor does).
$check( 'post list: markup round trip', serialize_blocks( parse_blocks( $page->post_content ) ), $page->post_content );
$ok( 'post list: grid columns', false !== strpos( $page->post_content, '"columnCount":3' ) );
$ok( 'post list: empty message', false !== strpos( $page->post_content, '<p>まだありません</p>' ) );

// The user adds their own content; applying new settings must keep it.
wp_update_post(
	array(
		'ID'           => $page_id,
		'post_content' => "<!-- wp:paragraph -->\n<p>ユーザーが書いた導入文</p>\n<!-- /wp:paragraph -->\n\n" . $page->post_content,
	)
);
$diff = PostList::diff( $state['options'], PostList::sanitize_options( array_merge( $state['options'], array( 'columns' => 2, 'excerpt' => false ) ) ) );
$check( 'post list: diff lists the changes', array_column( $diff, 'label' ), array( '列数', '抜粋' ) );
$result = PostList::apply( array_merge( $state['options'], array( 'columns' => 2, 'excerpt' => false ) ) );
$check( 'post list: apply succeeded', $result, true );
$content = get_post( $page_id )->post_content;
$ok( 'post list: user text kept', false !== strpos( $content, 'ユーザーが書いた導入文' ) );
$ok( 'post list: columns updated', false !== strpos( $content, '"columnCount":2' ) && false === strpos( $content, '"columnCount":3' ) );
$ok( 'post list: excerpt removed', false === strpos( $content, 'wp:post-excerpt' ) );
$check( 'post list: still one managed block', substr_count( $content, '<!-- wp:query ' ), 1 );
$check( 'post list: same page reused', PostList::state()['pageId'], $page_id );

// The user removes the managed block: nothing changes until they choose to re-insert.
wp_update_post(
	array(
		'ID'           => $page_id,
		'post_content' => "<!-- wp:paragraph -->\n<p>ユーザーが書いた導入文</p>\n<!-- /wp:paragraph -->",
	)
);
$check( 'post list: missing block detected', PostList::status()['status'], 'missing-block' );
$ok( 'post list: apply refused without the block', is_wp_error( PostList::apply( PostList::state()['options'] ) ) );
$check( 'post list: page untouched', get_post( $page_id )->post_content, "<!-- wp:paragraph -->\n<p>ユーザーが書いた導入文</p>\n<!-- /wp:paragraph -->" );
$check( 'post list: re-insert', PostList::reinsert( PostList::state()['options'] ), true );
$check( 'post list: ok after re-insert', PostList::status()['status'], 'ok' );

// Deleted page: nothing is recreated automatically.
wp_trash_post( $page_id );
$check( 'post list: trashed detected', PostList::status()['status'], 'trashed' );
$ok( 'post list: apply refused for trashed page', is_wp_error( PostList::apply( PostList::state()['options'] ) ) );
$new_id    = PostList::create( PostList::state()['options'] );
$created[] = $new_id;
$ok( 'post list: recreate makes a new page', is_int( $new_id ) && $new_id !== $page_id );

// Rendered page lists posts.
wp_update_post( array( 'ID' => $new_id, 'post_status' => 'publish' ) );
$html = $fetch( $new_id );
$ok( 'post list: renders post cards', false !== strpos( $html, 'neco-post-card' ) && false !== strpos( $html, 'wp-block-post-title' ) );

/* ------------------------------------------------------------------ Cleanup */

foreach ( array_unique( $created ) as $id ) {
	wp_delete_post( $id, true );
}
if ( null === $site_before ) {
	delete_option( 'neco_site' );
} else {
	update_option( 'neco_site', $site_before );
}

echo "\n";
foreach ( $neco_fail as $failure ) {
	echo "  FAIL  {$failure}\n";
}
printf( "WP-NECO Layout checks: %d passed, %d failed\n", $neco_pass, count( $neco_fail ) );
if ( $neco_fail ) {
	exit( 1 );
}
