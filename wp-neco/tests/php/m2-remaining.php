<?php
/** M2 follow-up acceptance: links, scene rendering and user site presets. @package WPNeco */

use WPNeco\Modules\Translate\LinkResolver;
use WPNeco\Modules\Studio\Presets;

$pass = 0; $fail = 0; $ids = array(); $users = array();
$check = static function ( string $label, bool $value ) use ( &$pass, &$fail ): void {
	if ( $value ) { ++$pass; } else { ++$fail; echo "  FAIL  {$label}\n"; }
};
$admin = (int) get_users( array( 'role' => 'administrator', 'fields' => 'ID', 'number' => 1 ) )[0];
wp_set_current_user( $admin );
$make = static function ( string $lang, string $content = '' ) use ( &$ids ): int {
	$id = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'M2 remaining ' . wp_generate_password( 8, false ), 'post_content' => $content ) );
	$ids[] = $id; pll_set_post_language( $id, $lang ); return $id;
};
$scene = static function ( array $attrs ): string {
	return render_block( array( 'blockName' => 'neco/scroll-scene', 'attrs' => $attrs, 'innerBlocks' => array(), 'innerHTML' => '<p>Scene body</p>', 'innerContent' => array( '<p>Scene body</p>' ) ) );
};
try {
	$source = $make( 'ja' ); $target = $make( 'en' );
	pll_save_post_translations( array( 'ja' => $source, 'en' => $target ) );
	$source_url = get_permalink( $source ); $target_url = get_permalink( $target );
	$relative = wp_make_link_relative( $source_url );
	// From home_url('/base/'), one '..' returns to the site's home even on subdirectory installs.
	$relative_to_home = '../' . substr( $source_url, strlen( trailingslashit( home_url() ) ) );
	foreach ( array( $source_url, $relative, $relative_to_home, preg_replace( '#^https?:#', '', $source_url ) ) as $url ) {
		[ $out, $pending ] = LinkResolver::resolve( '<p><a href="' . esc_attr( $url ) . '#detail">Link</a></p>', 'en', home_url( '/base/' ) );
		$check( 'translated link: ' . $url, str_contains( $out, wp_make_link_relative( $target_url ) . '#detail' ) && ! $pending );
	}
	[ $out ] = LinkResolver::resolve( '<a href = "' . $relative . '">Link</a>', 'en', home_url( '/' ) );
	$check( 'HTML links allow whitespace around equals', str_contains( $out, wp_make_link_relative( $target_url ) ) );
	[ $out ] = LinkResolver::resolve( '<a href="' . esc_attr( $source_url . '?campaign=neco#detail' ) . '">Link</a>', 'en' );
	$check( 'translated links retain non-routing query parameters', str_contains( html_entity_decode( $out ), 'campaign=neco' ) && str_contains( $out, '#detail' ) );
	$block = serialize_block( array( 'blockName' => 'neco/shaped-cover', 'attrs' => array( 'buttonUrl' => $relative, 'links' => array( $source_url ) ), 'innerBlocks' => array(), 'innerHTML' => '', 'innerContent' => array() ) );
	[ $out ] = LinkResolver::resolve( $block, 'en' ); $attrs = parse_blocks( $out )[0]['attrs'];
	$check( 'custom block button URL is translated', $attrs['buttonUrl'] === wp_make_link_relative( $target_url ) );
	$check( 'nested URL arrays are translated', $attrs['links'][0] === $target_url );
	[ $out ] = LinkResolver::resolve( '<a href="https://external.invalid/a">External</a><a href="#anchor">Anchor</a>', 'en' );
	$check( 'external links and same-page fragments remain', str_contains( $out, 'https://external.invalid/a' ) && str_contains( $out, 'href="#anchor"' ) );
	$late_source = $make( 'ja' ); $waiting = array();
	for ( $i = 0; $i < 51; ++$i ) {
		$id = $make( 'en', '<a href="' . esc_url( get_permalink( $late_source ) ) . '">Pending</a>' );
		update_post_meta( $id, LinkResolver::PENDING_META, array( $late_source ) );
		update_post_meta( $id, LinkResolver::BASE_META, home_url( '/' ) ); $waiting[] = $id;
	}
	$late_target = $make( 'en' ); pll_save_post_translations( array( 'ja' => $late_source, 'en' => $late_target ) );
	LinkResolver::settle( $late_target );
	$resolved = array_filter( $waiting, static fn( int $id ): bool => str_contains( (string) get_post_field( 'post_content', $id ), get_permalink( $late_target ) ) );
	$check( 'all 51 pending drafts resolve after their target translation appears', count( $resolved ) === 51 );

	$html = $scene( array( 'lengthMobile' => 350, 'backgrounds' => array( array( 'kind' => 'image', 'url' => home_url( '/image.jpg' ), 'mobileUrl' => home_url( '/phone.jpg' ) ) ) ) );
	$check( 'image backgrounds retain the mobile scene length', str_contains( $html, '--neco-scene-length-mobile:350vh' ) );
	$check( 'image backgrounds render their mobile source', str_contains( $html, 'srcset="' . home_url( '/phone.jpg' ) . '"' ) );
	$html = $scene( array( 'backgrounds' => array( array( 'kind' => 'gradient', 'gradient' => 'linear-gradient(red,blue);background:url(https://external.invalid/tracker)' ) ) ) );
	$check( 'gradient backgrounds cannot inject extra declarations', ! str_contains( $html, 'external.invalid' ) );
	$html = $scene( array( 'backgrounds' => array( array( 'kind' => 'gradient', 'gradient' => 'linear-gradient(red,blue)' ) ) ) );
	$check( 'valid gradient backgrounds remain', str_contains( $html, 'background:linear-gradient(red,blue)' ) );
	$patterns = WP_Block_Patterns_Registry::get_instance();
	foreach ( array( 'parallax-initial', 'scene-story', 'scene-chapters' ) as $slug ) {
		$check( 'scene pattern registered: ' . $slug, $patterns->is_registered( 'wp-neco/' . $slug ) );
	}
	$server = rest_get_server();
	$preset = array( 'name' => 'M2 user site preset', 'kind' => 'site', 'parts' => array( 'style' ), 'site' => array( 'styles' => array( 'blocks' => array( 'core/paragraph' => array( 'color' => array( 'text' => '#112233' ) ) ) ) ) );
	$request = new WP_REST_Request( 'POST', '/neco/v1/presets' ); $request->set_param( 'preset', $preset );
	$response = $server->dispatch( $request ); $saved = $response->get_data();
	if ( ! empty( $saved['postId'] ) ) $ids[] = $saved['postId'];
	$check( 'administrator can save a site preset with block styles', $response->get_status() === 200 && ( $saved['site']['styles']['blocks']['core/paragraph']['color']['text'] ?? '' ) === '#112233' );
	$editor = wp_insert_user( array( 'user_login' => 'm2_remaining_' . wp_generate_password( 8, false ), 'user_pass' => wp_generate_password( 24 ), 'role' => 'editor' ) ); $users[] = $editor;
	wp_set_current_user( $editor ); $request = new WP_REST_Request( 'POST', '/neco/v1/presets' ); $request->set_param( 'preset', $preset );
	$check( 'editors cannot save site design presets', $server->dispatch( $request )->get_status() === 403 );
} finally {
	wp_set_current_user( $admin ); foreach ( $ids as $id ) wp_delete_post( $id, true );
	foreach ( $users as $id ) { require_once ABSPATH . 'wp-admin/includes/user.php'; wp_delete_user( $id ); }
}
echo "WP-NECO M2 remaining checks: {$pass} passed, {$fail} failed\n";
if ( $fail ) exit( 1 );
