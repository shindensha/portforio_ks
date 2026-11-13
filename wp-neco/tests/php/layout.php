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

$site_before          = get_option( 'neco_site', null );
$show_on_front_before = get_option( 'show_on_front' );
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

/* ------------------------------------------------------------------ F11 template defaults (page → template → site) */

$templates_before = get_option( 'neco_templates', null );
$store            = Plugin::instance()->store();
$tpl_page         = $make_page( 'neco display template', array() );
$tpl_post         = wp_insert_post(
	array(
		'post_type'    => 'post',
		'post_status'  => 'publish',
		'post_title'   => 'neco display template post',
		'post_content' => "<!-- wp:paragraph -->\n<p>投稿の本文</p>\n<!-- /wp:paragraph -->",
	)
);
$created[]        = $tpl_post;

$check( 'template: write default', $store->write( 'page.display.footer', 'template', 'hide', 0, get_stylesheet() . '//page' ), true );
$check( 'template: stored per slug', get_option( 'neco_templates' )['page']['display']['footer'] ?? null, 'hide' );
$check( 'template: read by slug or id', $store->read( 'page.display.footer', 'template', 0, 'page' ), 'hide' );
$ok( 'template: invalid slug refused', is_wp_error( $store->write( 'page.display.footer', 'template', 'hide', 0, '../x' ) ) );
$ok( 'template: unknown scope still refused', is_wp_error( $store->write( 'header.heightMobile', 'template', '60px', 0, 'page' ) ) );

$html = $fetch( $tpl_page );
$ok( 'template: page template hides footer', false === strpos( $html, 'neco-footer' ) && false !== strpos( $html, '本文の段落' ) );
$ok( 'template: other templates unaffected', false !== strpos( $fetch( $tpl_post ), 'neco-footer' ) );

update_post_meta( $tpl_page, '_neco_page', array( 'display' => array( 'footer' => 'show' ) ) );
$ok( 'template: page override wins over template', false !== strpos( $fetch( $tpl_page ), 'neco-footer' ) );
delete_post_meta( $tpl_page, '_neco_page' );

// Template beats the site default; removing the template default brings the site value back.
$site_now            = get_option( 'neco_site', array() );
$site_now            = is_array( $site_now ) ? $site_now : array();
$site_now['display'] = array( 'title' => 'hide' );
update_option( 'neco_site', $site_now );
$store->write( 'page.display.title', 'template', 'show', 0, 'page' );
$ok( 'template: template beats site default', false !== strpos( $fetch( $tpl_page ), 'neco display template</h1>' ) );
$resolved = Plugin::instance()->resolver()->resolve( 'page.display.title', new \WPNeco\Core\Settings\Context( array( 'post_id' => $tpl_page, 'template_id' => get_stylesheet() . '//page' ) ) );
$check( 'template: resolver reports template layer', array( $resolved['layer'], $resolved['source']['templateId'] ?? '' ), array( 'template', get_stylesheet() . '//page' ) );
$check( 'template: inherit removes the default', $store->write( 'page.display.title', 'template', 'inherit', 0, 'page' ), true );
$ok( 'template: site default back after reset', false === strpos( $fetch( $tpl_page ), 'neco display template</h1>' ) );
if ( null === $site_before ) {
	delete_option( 'neco_site' );
} else {
	update_option( 'neco_site', $site_before );
}

// REST: administrators (site design) can read and write; editors cannot.
$request = new WP_REST_Request( 'POST', '/neco/v1/template' );
$request->set_body_params( array( 'template' => 'archive', 'id' => 'page.display.header', 'value' => 'hide' ) );
$response = rest_get_server()->dispatch( $request );
$check( 'template rest: admin saves', $response->get_status(), 200 );
$check( 'template rest: response values', (array) ( $response->get_data()['values'] ?? array() ), array( 'page.display.header' => 'hide' ) );
$request = new WP_REST_Request( 'GET', '/neco/v1/template' );
$request->set_query_params( array( 'template' => get_stylesheet() . '//archive' ) );
$check( 'template rest: read back by id', (array) ( rest_get_server()->dispatch( $request )->get_data()['values'] ?? array() ), array( 'page.display.header' => 'hide' ) );
$request = new WP_REST_Request( 'POST', '/neco/v1/template' );
$request->set_body_params( array( 'template' => 'archive', 'id' => 'page.display.header', 'reset' => true ) );
$check( 'template rest: reset', (array) ( rest_get_server()->dispatch( $request )->get_data()['values'] ?? array( 'x' ) ), array() );
$editor_id = wp_insert_user( array( 'user_login' => 'neco_tpl_editor_' . wp_generate_password( 4, false ), 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $editor_id );
$request = new WP_REST_Request( 'POST', '/neco/v1/template' );
$request->set_body_params( array( 'template' => 'archive', 'id' => 'page.display.header', 'value' => 'hide' ) );
$ok( 'template rest: editor cannot save', 200 !== rest_get_server()->dispatch( $request )->get_status() );
wp_set_current_user( (int) $admins[0] );
require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $editor_id );

if ( null === $templates_before ) {
	delete_option( 'neco_templates' );
} else {
	update_option( 'neco_templates', $templates_before );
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
$existing_parts = get_posts( array(
	'post_type' => 'wp_template_part', 'name' => 'header', 'posts_per_page' => 1,
	'tax_query' => array( array( 'taxonomy' => 'wp_theme', 'field' => 'name', 'terms' => get_stylesheet() ) ),
) );
$part_before = $existing_parts ? $existing_parts[0] : null;
if ( $part_before ) {
	$part_id = $part_before->ID;
	wp_update_post( array( 'ID' => $part_id, 'post_content' => wp_slash( $custom ) ) );
} else {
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

}

$html = $fetch( $plain );
$ok( 'header: sticky class', false !== strpos( $html, 'neco-header--sticky' ) );
$ok( 'header: shrink class', false !== strpos( $html, 'neco-header--shrink' ) );
$ok( 'header: hide-on-scroll class', false !== strpos( $html, 'neco-header--hide-on-scroll' ) );
$ok( 'header: data for runtime', false !== strpos( $html, 'data-neco-header="sticky shrink hide-mobile"' ) );
$ok( 'header: assets loaded', false !== strpos( $html, 'layout/assets/header.css' ) );

update_post_meta( $plain, '_neco_page', array( 'display' => array( 'transparentHeader' => 'on' ) ) );
$ok( 'header: page adds transparency', false !== strpos( $fetch( $plain ), 'neco-header--transparent' ) );
if ( $part_before ) {
	wp_update_post( array( 'ID' => $part_id, 'post_content' => wp_slash( $part_before->post_content ) ) );
} else {
	wp_delete_post( $part_id, true );
}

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

// Per-device columns: classes on the post template, and their stylesheet only where used.
$state_now = PostList::state();
$check( 'post list columns: automatic by default', PostList::grid_classes( $state_now['options'] ), '' );
PostList::apply( array_merge( $state_now['options'], array( 'columns' => 4, 'columnsTablet' => 2, 'columnsMobile' => 1 ) ) );
$content = get_post( $new_id )->post_content;
$ok( 'post list columns: tablet and mobile classes', false !== strpos( $content, '"className":"neco-post-grid neco-cols-t-2 neco-cols-m-1"' ) && false !== strpos( $content, '"columnCount":4' ) );
$check( 'post list columns: round trip', serialize_blocks( parse_blocks( $content ) ), $content );
$html = $fetch( $new_id );
$ok( 'post list columns: rendered classes', 1 === preg_match( '/class="[^"]*wp-block-post-template[^"]*neco-cols-t-2 neco-cols-m-1/', $html ) || 1 === preg_match( '/class="[^"]*neco-post-grid neco-cols-t-2 neco-cols-m-1[^"]*wp-block-post-template/', $html ) );
$ok( 'post list columns: stylesheet loaded', false !== strpos( $html, 'layout/assets/post-list.css' ) );
$ok( 'post list columns: no stylesheet elsewhere', false === strpos( $fetch( $plain ), 'layout/assets/post-list.css' ) );
$check( 'post list columns: mobile clamped to 2', PostList::sanitize_options( array( 'columnsMobile' => 4 ) )['columnsMobile'], 2 );
$check( 'post list columns: diff label', array_column( PostList::diff( PostList::sanitize_options( array() ), PostList::sanitize_options( array( 'columnsTablet' => 2 ) ) ), 'to' ), array( '2' ) );

/* ------------------------------------------------------------------ F07 ② post archives */

use WPNeco\Modules\Layout\PostListArchive;

$archive_ids = static function (): array {
	return get_posts( array( 'post_type' => 'wp_template', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'name__in' => array( 'home', 'archive' ), 'tax_query' => array( array( 'taxonomy' => 'wp_theme', 'field' => 'name', 'terms' => get_stylesheet() ) ) ) );
};
foreach ( $archive_ids() as $id ) {
	wp_delete_post( $id, true ); // Start from the theme templates.
}
$check( 'archive: theme templates first', array( PostListArchive::status( 'home' ), PostListArchive::status( 'archive' ) ), array( 'theme', 'theme' ) );

$result = PostListArchive::apply( array( 'columns' => 2, 'columnsMobile' => 1, 'perPage' => 2, 'order' => 'title-asc', 'excerpt' => false, 'date' => true, 'thumbnail' => true, 'terms' => true, 'empty' => 'アーカイブは空です' ), array( 'home', 'archive' ) );
$check( 'archive: created both', $result, array( 'home' => 'create', 'archive' => 'create' ) );
$check( 'archive: status ok', array( PostListArchive::status( 'home' ), PostListArchive::status( 'archive' ) ), array( 'ok', 'ok' ) );
$home = get_block_template( get_stylesheet() . '//home', 'wp_template' );
$ok( 'archive: saved as a customized template', $home && 'custom' === $home->source );
$ok( 'archive: theme parts kept', false !== strpos( $home->content, 'wp:template-part {"slug":"header"' ) && false !== strpos( $home->content, '記事一覧</h1>' ) );
$ok( 'archive: loop inherits the main query', false !== strpos( $home->content, '"inherit":true' ) && false !== strpos( $home->content, '"columnCount":2' ) );
$check( 'archive: one loop', substr_count( $home->content, '<!-- wp:query ' ), 1 );
$ok( 'archive: excerpt removed, empty text set', false === strpos( $home->content, 'wp:post-excerpt' ) && false !== strpos( $home->content, 'アーカイブは空です' ) );
$archive = get_block_template( get_stylesheet() . '//archive', 'wp_template' );
$ok( 'archive: archive template title and description kept', false !== strpos( $archive->content, 'wp:query-title' ) && false !== strpos( $archive->content, 'wp:term-description' ) );

// The main query of the blog home follows the order and count.
$posts = array();
foreach ( array( 'neco archive c', 'neco archive a', 'neco archive b' ) as $title ) {
	$posts[] = wp_insert_post( array( 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => $title ) );
}
$created = array_merge( $created, $posts );
$query   = new WP_Query();
add_filter( 'neco_test_main_query', '__return_true' );
$main = static function ( WP_Query $q ) {
	$GLOBALS['wp_the_query'] = $q;
	$q->parse_query( array() );
	$q->is_home = true;
	PostListArchive::pre_get_posts( $q );
	return array( $q->get( 'posts_per_page' ), $q->get( 'orderby' ), $q->get( 'order' ) );
};
$saved_main = $GLOBALS['wp_the_query'];
$check( 'archive: main query count and order', $main( $query ), array( 2, 'title', 'ASC' ) );
$GLOBALS['wp_the_query'] = $saved_main;
update_option( 'show_on_front', 'posts' );
$response = wp_remote_get( add_query_arg( 'neco_nocache', wp_generate_password( 6, false ), home_url( '/' ) ), array( 'timeout' => 20 ) );
$html     = is_wp_error( $response ) ? '' : (string) wp_remote_retrieve_body( $response );
$ok( 'archive: home renders the managed grid', false !== strpos( $html, 'neco-cols-m-1' ) && false !== strpos( $html, 'neco-post-card' ) );
$titles = preg_match_all( '~<h2[^>]*wp-block-post-title[^>]*>.*?</h2>~s', $html, $m ) ? array_map( 'wp_strip_all_tags', $m[0] ) : array();
$sorted = $titles;
natcasesort( $sorted );
$check( 'archive: two posts per page', count( $titles ), 2 );
$check( 'archive: title order', $titles, array_values( $sorted ) );

// The user edits the template in the site editor; re-applying keeps their edit.
wp_update_post( array( 'ID' => $home->wp_id, 'post_content' => wp_slash( str_replace( '記事一覧</h1>', '最新の記事</h1>', $home->content ) ) ) );
$result = PostListArchive::apply( array_merge( PostListArchive::state()['options'], array( 'columns' => 3 ) ), array( 'home' ) );
$check( 'archive: update only the managed loop', $result, array( 'home' => 'update' ) );
$content = get_post( $home->wp_id )->post_content;
$ok( 'archive: user heading kept', false !== strpos( $content, '最新の記事</h1>' ) );
$ok( 'archive: columns updated', false !== strpos( $content, '"columnCount":3' ) && false === strpos( $content, '"columnCount":2' ) );

// A template customized in the site editor (not by WP-NECO) is not touched without the explicit choice.
PostListArchive::reset( 'archive' );
$check( 'archive: reset removes the customization', get_block_template( get_stylesheet() . '//archive', 'wp_template' )->source, 'theme' );
$custom_archive = wp_insert_post(
	array(
		'post_type'    => 'wp_template',
		'post_status'  => 'publish',
		'post_name'    => 'archive',
		'post_title'   => 'Archive',
		'post_content' => '<!-- wp:paragraph --><p>自作のアーカイブ</p><!-- /wp:paragraph -->' . "\n\n" . '<!-- wp:query {"query":{"inherit":true,"perPage":5}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-title /--><!-- /wp:post-template --></div><!-- /wp:query -->',
	)
);
wp_set_object_terms( $custom_archive, get_stylesheet(), 'wp_theme' );
$check( 'archive: user customization detected', PostListArchive::status( 'archive' ), 'customized' );
$check( 'archive: skipped without the choice', PostListArchive::apply( PostListArchive::state()['options'], array( 'archive' ) ), array( 'archive' => 'skip-customized' ) );
$ok( 'archive: customized template untouched', false !== strpos( get_post( $custom_archive )->post_content, '"perPage":5' ) );
$check( 'archive: replaced with the choice', PostListArchive::apply( PostListArchive::state()['options'], array( 'archive' ), true ), array( 'archive' => 'replace' ) );
$content = get_post( $custom_archive )->post_content;
$ok( 'archive: user paragraph kept after replace', false !== strpos( $content, '自作のアーカイブ' ) && false === strpos( $content, '"perPage":5' ) );
$check( 'archive: reset refused for unmanaged', is_wp_error( PostListArchive::reset( 'home2' ) ), true );

// Editors without theme options cannot change templates.
$editor_id = wp_insert_user( array( 'user_login' => 'neco_arch_editor_' . wp_generate_password( 4, false ), 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $editor_id );
$ok( 'archive: editor refused', is_wp_error( PostListArchive::apply( PostListArchive::state()['options'], array( 'home' ) ) ) );
wp_set_current_user( (int) $admins[0] );
wp_delete_user( $editor_id );

foreach ( $archive_ids() as $id ) {
	wp_delete_post( $id, true );
}
update_option( 'show_on_front', $show_on_front_before );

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
