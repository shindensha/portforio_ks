<?php
/**
 * WP-NECO M0 checks. Runs inside the local test site:
 *
 *   bash tools/wp-local.sh eval-file tests/php/run.php
 *
 * A small assertion runner is used until PHPUnit is wired into CI.
 * Test data written to the database is removed at the end.
 *
 * @package WPNeco
 */

use WPNeco\Core\Security\Sanitizer;
use WPNeco\Core\Security\Secrets;
use WPNeco\Core\Settings\Context;
use WPNeco\Core\Settings\Location;
use WPNeco\Core\Style\StableId;
use WPNeco\Core\Style\StyleCompiler;
use WPNeco\Plugin;

if ( ! defined( 'ABSPATH' ) || ! class_exists( Plugin::class ) ) {
	echo "WP-NECO plugin is not active.\n";
	exit( 1 );
}

$neco_pass = 0;
$neco_fail = array();

$check = static function ( string $label, $actual, $expected ) use ( &$neco_pass, &$neco_fail ): void {
	if ( $actual === $expected ) {
		++$neco_pass;
		return;
	}
	$neco_fail[] = $label . "\n      expected: " . wp_json_encode( $expected, JSON_UNESCAPED_UNICODE ) . "\n      actual:   " . wp_json_encode( $actual, JSON_UNESCAPED_UNICODE );
};
$ok    = static function ( string $label, $condition ) use ( $check ): void {
	$check( $label, (bool) $condition, true );
};

$plugin = Plugin::instance();

/* ------------------------------------------------------------------ Sanitizer */

$check( 'length: number gets px', Sanitizer::length( 12 ), '12px' );
$check( 'length: unit kept', Sanitizer::length( '1.5rem' ), '1.5rem' );
$check( 'length: clamps to max', Sanitizer::length( '900px', array( 'max' => 240 ) ), '240px' );
$check( 'length: unit not in list', Sanitizer::length( '10vw', array( 'units' => array( 'px', 'rem' ) ) ), null );
$check( 'length: preset reference', Sanitizer::length( 'var:preset|spacing|m' ), 'var(--wp--preset--spacing--m)' );
$check( 'length: numeric preset slug matches Global Styles', Sanitizer::length( 'var:preset|spacing|2xl' ), 'var(--wp--preset--spacing--2-xl)' );
$check( 'length: stored preset references are normalized', Sanitizer::length( 'var(--wp--preset--spacing--2xl)' ), 'var(--wp--preset--spacing--2-xl)' );
$check( 'length: clamp()', Sanitizer::length( 'clamp(16px, 4vw, 40px)' ), 'clamp(16px, 4vw, 40px)' );
$check( 'length: rejects url()', Sanitizer::length( 'calc(1px + url(x))' ), null );
$check( 'length: rejects declaration break', Sanitizer::length( '1px; color:red' ), null );
$check( 'color: hex lowercased', Sanitizer::color( '#AABBCC' ), '#aabbcc' );
$check( 'color: rgba', Sanitizer::color( 'rgba(0, 0, 0, .5)' ), 'rgba(0, 0, 0, .5)' );
$check( 'color: preset', Sanitizer::color( 'var:preset|color|accent-1' ), 'var(--wp--preset--color--accent-1)' );
$check( 'color: rejects expression', Sanitizer::color( 'expression(alert(1))' ), null );
$check( 'color: rejects foreign var', Sanitizer::color( 'var(--evil)' ), null );
$check( 'gradient: linear', Sanitizer::gradient( 'linear-gradient(160deg, #0f172a 0%, #1e3a8a 100%)' ), 'linear-gradient(160deg, #0f172a 0%, #1e3a8a 100%)' );
$check( 'gradient: rejects url', Sanitizer::gradient( 'linear-gradient(url(x), red)' ), null );
$check( 'gradient: rejects unbalanced', Sanitizer::gradient( 'linear-gradient(red, blue))' ), null );
$check( 'url: https kept', Sanitizer::url( 'https://example.com/a.jpg' ), 'https://example.com/a.jpg' );
$check( 'url: javascript rejected', Sanitizer::url( 'javascript:alert(1)' ), null );
$check( 'enum: allowed', Sanitizer::enum( 'hide', array( 'inherit', 'show', 'hide' ) ), 'hide' );
$check( 'enum: not allowed', Sanitizer::enum( 'boom', array( 'inherit', 'show', 'hide' ) ), null );
$check( 'boolean: "false"', Sanitizer::boolean( 'false' ), false );
$check( 'number: clamp + integer', Sanitizer::number( '12.6', array( 'max' => 10, 'integer' => true ) ), 10 );
$check( 'number: rejects text', Sanitizer::number( 'abc' ), null );
$check( 'easing: cubic-bezier', Sanitizer::easing( 'cubic-bezier(.22,1,.36,1)' ), 'cubic-bezier(.22,1,.36,1)' );
$check( 'easing: rejects junk', Sanitizer::easing( 'ease; x' ), null );
$check( 'id: valid', Sanitizer::id( 'k3f9a2b1' ), 'k3f9a2b1' );
$check( 'id: rejects selector characters', Sanitizer::id( 'a{b}' ), null );
$check( 'css value: plain', Sanitizer::css_value( 'translate(0, 12px)' ), 'translate(0, 12px)' );
$check( 'css value: rejects block break', Sanitizer::css_value( 'red } body { display:none' ), null );
$check( 'css value: rejects url()', Sanitizer::css_value( 'url(https://x.test/a.png)' ), null );
$check( 'css value: rejects tag', Sanitizer::css_value( '</style><script>' ), null );
$check( 'css property: custom property', Sanitizer::css_property( '--neco-dur' ), '--neco-dur' );
$check( 'css property: rejects space', Sanitizer::css_property( 'color; x' ), null );
$check( 'font: quoted list', Sanitizer::font_family( '"Noto Sans JP", sans-serif' ), '"Noto Sans JP", sans-serif' );
$check( 'font: rejects unbalanced quote', Sanitizer::font_family( '"Noto Sans JP, serif' ), null );
$check(
	'responsive: keeps valid devices only',
	Sanitizer::sanitize_responsive( 'length', array( 'base' => '80px', 'mobile' => 'bad', 'tablet' => 64 ) ),
	array( 'base' => '80px', 'tablet' => '64px' )
);

/* ------------------------------------------------------------------ Location */

$location = Location::parse( 'postMeta:_neco_page.display.header' );
$ok( 'location: post meta parsed', $location && 'postMeta' === $location->kind && '_neco_page' === $location->target && array( 'display', 'header' ) === $location->path );
$check( 'location: foreign option rejected', Location::parse( 'option:siteurl' ), null );
$check( 'location: foreign meta rejected', Location::parse( 'postMeta:_edit_lock.x' ), null );
$ok( 'location: block attribute parsed', null !== Location::parse( 'blockAttr:core/group#necoHeader.height' ) );
$check( 'location: put/dig round trip', Location::dig( Location::put( array(), array( 'a', 'b' ), 5 ), array( 'a', 'b' ) ), 5 );
$check( 'location: removing last key removes parents', Location::put( array( 'a' => array( 'b' => 5 ) ), array( 'a', 'b' ), null ), array() );

/* ------------------------------------------------------------------ Registry + search */

$registry = $plugin->registry();
$ok( 'registry: core settings loaded', null !== $registry->get( 'header.height' ) );
$check( 'registry: rejects unknown type', $registry->register( array( 'id' => 'x.y', 'type' => 'nope' ) ), false );
$check( 'registry: rejects bad id', $registry->register( array( 'id' => 'X Y', 'type' => 'text' ) ), false );

$top = static function ( string $query ) use ( $registry ): string {
	$hits = $registry->search( $query );
	return $hits ? $hits[0]['id'] : '';
};
$check( 'search: 「ヘッダーの余白」 finds header height', $top( 'ヘッダーの余白' ), 'header.height' );
$check( 'search: 「ヘッダー 高さ」', $top( 'ヘッダー 高さ' ), 'header.height' );
$check( 'search: CSS name min-height', in_array( $top( 'min-height' ), array( 'header.height', 'header.heightMobile' ), true ), true );
$check( 'search: 「ヘッダーを消す」 finds page header display', $top( 'ヘッダーを消す' ), 'page.display.header' );
$check( 'search: full-width query normalised', $top( 'ＨＥＡＤＥＲ　ｈｅｉｇｈｔ' ), 'header.height' );
$check( 'search: nonsense has no hit', $registry->search( 'zzzzqqqq' ), array() );

/* ------------------------------------------------------------------ Store + Resolver */

$store    = $plugin->store();
$resolver = $plugin->resolver();
$post_id  = wp_insert_post(
	array(
		'post_type'   => 'page',
		'post_status' => 'draft',
		'post_title'  => 'neco test page',
	)
);
$ok( 'fixture: page created', $post_id > 0 );

$theme_default = $resolver->resolve( 'header.height' );
$check( 'resolver: theme layer by default', $theme_default['layer'] ?? '', 'theme' );
$check( 'resolver: unknown setting', $resolver->resolve( 'nope.nope' ), null );

$ok( 'store: invalid value rejected', is_wp_error( $store->write( 'page.display.header', 'page', 'explode', $post_id ) ) );
$ok( 'store: wrong scope rejected', is_wp_error( $store->write( 'header.heightMobile', 'page', '60px', $post_id ) ) );
$check( 'store: page value saved', $store->write( 'page.display.header', 'page', 'hide', $post_id ), true );
$page_resolved = $resolver->resolve( 'page.display.header', new Context( array( 'post_id' => $post_id ) ) );
$check( 'resolver: page layer wins', array( $page_resolved['layer'], $page_resolved['value'] ), array( 'page', 'hide' ) );
$check( 'resolver: theme value listed as overridden', $page_resolved['overridden'][0]['value'] ?? null, 'inherit' );
$check( 'resolver: other pages unaffected', $resolver->resolve( 'page.display.header', new Context( array( 'post_id' => 0 ) ) )['value'], 'inherit' );

$check( 'store: responsive page value saved', $store->write( 'header.height', 'page', array( 'base' => '96px', 'mobile' => '60px' ), $post_id ), true );
$check( 'resolver: base device', $resolver->resolve( 'header.height', new Context( array( 'post_id' => $post_id ) ) )['value'], '96px' );
$check( 'resolver: mobile override', $resolver->resolve( 'header.height', new Context( array( 'post_id' => $post_id, 'device' => 'mobile' ) ) )['value'], '60px' );
$tablet = $resolver->resolve( 'header.height', new Context( array( 'post_id' => $post_id, 'device' => 'tablet' ) ) );
$check( 'resolver: tablet falls back to base', array( $tablet['value'], $tablet['device'] ), array( '96px', 'base' ) );

$check( 'store: reset removes override', $store->write( 'page.display.header', 'page', null, $post_id ), true );
$check( 'resolver: back to theme after reset', $resolver->resolve( 'page.display.header', new Context( array( 'post_id' => $post_id ) ) )['layer'], 'theme' );

$site_before = get_option( 'neco_site', null );
$check( 'store: site option value saved', $store->write( 'motion.reduceOnMobile', 'site', true ), true );
$check( 'resolver: site layer', $resolver->resolve( 'motion.reduceOnMobile' )['layer'], 'site' );
$store->write( 'motion.reduceOnMobile', 'site', null );
$check( 'resolver: site reset', $resolver->resolve( 'motion.reduceOnMobile' )['layer'], 'theme' );
if ( null === $site_before ) {
	delete_option( 'neco_site' );
} else {
	update_option( 'neco_site', $site_before );
}

/* ------------------------------------------------------------------ Stable id + StyleCompiler */

$id = StableId::generate();
$ok( 'necoId: generated id is valid', 8 === strlen( $id ) && null !== Sanitizer::id( $id ) && ctype_alpha( $id[0] ) );

$html = render_block(
	array(
		'blockName'    => 'core/paragraph',
		'attrs'        => array( 'necoId' => 'abc12345' ),
		'innerBlocks'  => array(),
		'innerHTML'    => '<p>こんにちは</p>',
		'innerContent' => array( '<p>こんにちは</p>' ),
	)
);
$ok( 'necoId: class added on render', 1 === preg_match( '/^<p class="[^"]*\bneco-b-abc12345\b[^"]*">/', $html ) );
$html = render_block(
	array(
		'blockName'    => 'core/paragraph',
		'attrs'        => array( 'necoId' => 'a"><script>' ),
		'innerBlocks'  => array(),
		'innerHTML'    => '<p>x</p>',
		'innerContent' => array( '<p>x</p>' ),
	)
);
$ok( 'necoId: invalid id ignored', false === strpos( $html, 'neco-b-' ) && false === strpos( $html, 'script' ) );
$ok( 'necoId: attribute declared for server blocks', isset( WP_Block_Type_Registry::get_instance()->get_registered( 'core/paragraph' )->attributes['necoId'] ) );

$styles = new StyleCompiler();
$styles->add_block_rules( 'abc12345', array( 'padding' => '12px', 'color' => 'red } body{display:none' ), array( 'settingId' => 'block.spacing.padding', 'layer' => 'block' ) );
$styles->add_block_rules( 'abc12345', array( 'padding' => '4px' ), array(), 'mobile' );
$styles->add_block_rules( 'bad id', array( 'padding' => '1px' ) );
$map = $styles->source_map();
$css = $styles->compile();
$ok( 'styles: base rule', false !== strpos( $css, '.neco-b-abc12345{padding:12px;}' ) );
$ok( 'styles: mobile rule in media query', false !== strpos( $css, '@media (max-width: 781px){.neco-b-abc12345{padding:4px;}}' ) );
$ok( 'styles: unsafe declaration dropped', false === strpos( $css, 'display:none' ) );
$ok( 'styles: no !important', false === strpos( $css, '!important' ) );
$check( 'styles: source map records the setting', $map[0]['settingId'] ?? '', 'block.spacing.padding' );
$check( 'styles: source map size', count( $map ), 2 );

$styles = new StyleCompiler();
$styles->add_block_rules( 'abc12345', array( 'padding' => '4px', 'color' => 'red !important' ), array(), 'mobile' );
$styles->add_block_rules( 'abc12345', array( 'padding' => '8px' ), array(), 'tablet' );
$styles->add_block_rules( 'abc12345', array( 'padding' => '12px' ) );
$css = $styles->compile();
$base = strpos( $css, 'padding:12px;' );
$tablet = strpos( $css, 'padding:8px;' );
$mobile = strpos( $css, 'padding:4px;' );
$ok( 'styles: mobile overrides tablet and base in any registration order', false !== $base && false !== $tablet && false !== $mobile && $base < $tablet && $tablet < $mobile );
$ok( 'styles: !important declarations are rejected', false === strpos( $css, '!important' ) );

/* ------------------------------------------------------------------ Lock */

$lock  = $plugin->lock();
$lease = $lock->acquire( 'test-lock', 60 );
$ok( 'lock: acquired', is_string( $lease ) );
$check( 'lock: second acquire refused', $lock->acquire( 'test-lock', 60 ), null );
$lock->release( 'test-lock', 'wrong-token' );
$check( 'lock: wrong token cannot release', $lock->acquire( 'test-lock', 60 ), null );
$lock->release( 'test-lock', (string) $lease );
$lease2 = $lock->acquire( 'test-lock', 60 );
$ok( 'lock: free after release', is_string( $lease2 ) );
$lock->release( 'test-lock', (string) $lease2 );
$check( 'lock: invalid key refused', $lock->acquire( 'bad key!' ), null );

/* ------------------------------------------------------------------ Secrets */

$secrets = $plugin->secrets();
if ( $secrets->available() ) {
	$ok( 'secrets: stored', $secrets->put( 'test.key', 'sk-test-1234567890abcd' ) );
	$check( 'secrets: round trip', $secrets->get( 'test.key' ), 'sk-test-1234567890abcd' );
	$raw = wp_json_encode( get_option( Secrets::OPTION ) );
	$ok( 'secrets: not stored in plain text', false === strpos( $raw, 'sk-test' ) );
	$check( 'secrets: masked for display', $secrets->mask( 'test.key' ), str_repeat( '•', 8 ) . 'abcd' );
	$secrets->delete( 'test.key' );
	$check( 'secrets: deleted', $secrets->get( 'test.key' ), null );
	if ( array() === get_option( Secrets::OPTION ) ) {
		delete_option( Secrets::OPTION );
	}
} else {
	echo "  (secrets: encryption not available on this server — skipped)\n";
}
$check(
	'secrets: redaction of secret-looking keys',
	Secrets::redact( array( 'apiKey' => 'x', 'nested' => array( 'token' => 'y', 'name' => 'z' ) ) ),
	array( 'apiKey' => '[redacted]', 'nested' => array( 'token' => '[redacted]', 'name' => 'z' ) )
);

/* ------------------------------------------------------------------ SafeHttp (no request leaves the machine) */

$http = $plugin->http();
$r    = $http->request( 'motion', 'GET', 'https://example.com/' );
$check( 'http: host not declared by module is blocked', is_wp_error( $r ) ? $r->get_error_code() : 'sent', 'neco_http_host' );
$r = $http->request( 'motion', 'GET', 'http://example.com/' );
$check( 'http: plain http refused', is_wp_error( $r ) ? $r->get_error_code() : 'sent', 'neco_http_url' );
$r = $http->request( 'ads', 'GET', 'https://example.com/' );
$check( 'http: disabled module cannot send', is_wp_error( $r ) ? $r->get_error_code() : 'sent', 'neco_http_module_off' );
$r = $http->request( 'motion', 'DELETE', 'https://example.com/' );
$check( 'http: method refused', is_wp_error( $r ) ? $r->get_error_code() : 'sent', 'neco_http_method' );

$allow_http_fixture = static fn( array $hosts, string $module ): array => 'motion' === $module ? array( '1.1.1.1', '127.0.0.1' ) : $hosts;
$http_calls = array();
$redirect_to = '/final';
$mock_http = static function ( $preempt, array $args, string $url ) use ( &$http_calls, &$redirect_to ): array {
	$http_calls[] = array( $url, $args['redirection'] );
	$is_final = 'https://1.1.1.1/final' === $url;
	return array(
		'headers'  => $is_final ? array() : array( 'location' => $redirect_to ),
		'response' => array( 'code' => $is_final ? 200 : 302 ),
		'body'     => '',
	);
};
add_filter( 'neco/http/allowed_hosts', $allow_http_fixture, 10, 2 );
add_filter( 'pre_http_request', $mock_http, 10, 3 );
try {
	$r = $http->request( 'motion', 'GET', 'https://1.1.1.1/start', array( 'redirects' => 1 ) );
	$check( 'http: safe relative redirect is followed manually', is_wp_error( $r ) ? $r->get_error_code() : $r['status'], 200 );
	$check( 'http: WordPress does not follow redirects automatically', $http_calls, array( array( 'https://1.1.1.1/start', 0 ), array( 'https://1.1.1.1/final', 0 ) ) );
	$http_calls = array();
	$redirect_to = 'https://8.8.8.8/';
	$r = $http->request( 'motion', 'GET', 'https://1.1.1.1/start', array( 'redirects' => 1 ) );
	$check( 'http: redirect to an unlisted host is refused', is_wp_error( $r ) ? $r->get_error_code() : $r['status'], 'neco_http_host' );
	$r = $http->request( 'motion', 'GET', 'https://1.1.1.1/start', array( 'redirects' => 1, 'headers' => array( 'Authorization' => 'Bearer test' ) ) );
	$check( 'http: redirect with Authorization is not followed', is_wp_error( $r ) ? $r->get_error_code() : $r['status'], 302 );
	$redirect_to = 'http://1.1.1.1/final';
	$r = $http->request( 'motion', 'GET', 'https://1.1.1.1/start', array( 'redirects' => 1 ) );
	$check( 'http: redirect to HTTP is refused', is_wp_error( $r ) ? $r->get_error_code() : $r['status'], 'neco_http_url' );
	$r = $http->request( 'motion', 'GET', 'https://127.0.0.1/' );
	$check( 'http: allowlisted loopback is still refused', is_wp_error( $r ) ? $r->get_error_code() : $r['status'], 'neco_http_address' );
	$r = $http->request( 'motion', 'GET', 'https://1.1.1.1:8080/' );
	$check( 'http: non-HTTPS port is refused', is_wp_error( $r ) ? $r->get_error_code() : $r['status'], 'neco_http_url' );
	$check( 'http: only the three allowed initial requests reached the transport', count( $http_calls ), 3 );
} finally {
	remove_filter( 'pre_http_request', $mock_http, 10 );
	remove_filter( 'neco/http/allowed_hosts', $allow_http_fixture, 10 );
}

/* ------------------------------------------------------------------ REST: every route is protected */

$server = rest_get_server();
$routes = array_filter( $server->get_routes(), static fn( string $route ): bool => 0 === strpos( $route, '/neco/v1/' ), ARRAY_FILTER_USE_KEY );
$ok( 'rest: routes registered', count( $routes ) >= 5 );

wp_set_current_user( 0 );
foreach ( $routes as $route => $handlers ) {
	foreach ( $handlers as $handler ) {
		$ok( "rest: {$route} has a permission callback", isset( $handler['permission_callback'] ) && '__return_true' !== $handler['permission_callback'] );
		foreach ( array_keys( $handler['methods'] ) as $method ) {
			$test_route = preg_replace( '/\(\?P<[^>]+>[^)]+\)/', '1', $route );
			$response = $server->dispatch( new WP_REST_Request( $method, $test_route ) );
			$ok( "rest: anonymous {$method} {$route} is refused", in_array( $response->get_status(), array( 400, 401, 403 ), true ) && 200 !== $response->get_status() );
		}
	}
}

$subscriber = wp_insert_user(
	array(
		'user_login' => 'neco_test_subscriber',
		'user_pass'  => wp_generate_password( 24 ),
		'role'       => 'subscriber',
	)
);
if ( ! is_wp_error( $subscriber ) ) {
	wp_set_current_user( $subscriber );
	foreach ( array( '/neco/v1/modules', '/neco/v1/settings/registry', '/neco/v1/site', '/neco/v1/motion/effects' ) as $route ) {
		$check( "rest: subscriber GET {$route} is forbidden", $server->dispatch( new WP_REST_Request( 'GET', $route ) )->get_status(), 403 );
	}
}

$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
wp_set_current_user( (int) $admins[0] );
$check( 'rest: admin GET modules', $server->dispatch( new WP_REST_Request( 'GET', '/neco/v1/modules' ) )->get_status(), 200 );
$registry_response = $server->dispatch( new WP_REST_Request( 'GET', '/neco/v1/settings/registry' ) );
$ok( 'rest: registry returns definitions', count( $registry_response->get_data()['settings'] ?? array() ) >= 5 );
$effects_response = $server->dispatch( new WP_REST_Request( 'GET', '/neco/v1/motion/effects' ) );
$ok( 'rest: effect dictionary returned', count( $effects_response->get_data()['effects'] ?? array() ) > 100 );

$request = new WP_REST_Request( 'POST', '/neco/v1/modules' );
$request->set_body_params( array( 'id' => 'does-not-exist', 'enabled' => true ) );
$check( 'rest: unknown module', $server->dispatch( $request )->get_status(), 404 );
$request = new WP_REST_Request( 'POST', '/neco/v1/modules' );
$request->set_body_params( array( 'id' => 'code', 'enabled' => 'yes please' ) );
$check( 'rest: invalid argument type', $server->dispatch( $request )->get_status(), 400 );

$request = new WP_REST_Request( 'POST', '/neco/v1/settings/resolve' );
$request->set_body_params( array( 'ids' => array( 'header.height', 'page.display.header' ), 'postId' => $post_id, 'device' => 'mobile' ) );
$resolved = $server->dispatch( $request )->get_data();
$check( 'rest: resolve returns page value for mobile', $resolved['header.height']['value'] ?? null, '60px' );

/* ------------------------------------------------------------------ Modules */

$modules = $plugin->modules();
$ok( 'modules: 13 discovered', 13 === count( $modules->manifests() ) );
$ok( 'modules: disabled module is not loaded', ! $modules->is_active( 'ads' ) && ! class_exists( 'WPNeco\\Modules\\Ads\\Module', false ) );
$ok( 'modules: translate blocked without Polylang', function_exists( 'pll_languages_list' ) || is_wp_error( $modules->set_enabled( 'translate', true, $plugin ) ) );
$ok( 'modules: code needs studio', array() === $modules->blockers( 'code', array( 'studio' => true, 'code' => true ) ) && array() !== $modules->blockers( 'code', array( 'studio' => false, 'code' => true ) ) );

/* ------------------------------------------------------------------ Capabilities */

$ok( 'caps: administrator can manage settings', get_role( 'administrator' )->has_cap( 'neco_manage_settings' ) );
$ok( 'caps: editor cannot manage settings', ! get_role( 'editor' )->has_cap( 'neco_manage_settings' ) );
$ok( 'caps: editor can manage presets', get_role( 'editor' )->has_cap( 'neco_manage_presets' ) );
$ok( 'caps: contributor can add effects', get_role( 'contributor' )->has_cap( 'neco_edit_effects' ) );
$ok( 'caps: subscriber has no WP-NECO capability', ! array_filter( array_keys( get_role( 'subscriber' )->capabilities ), static fn( $cap ) => 0 === strpos( $cap, 'neco_' ) ) );

/* ------------------------------------------------------------------ Cleanup */

$navigation_html = do_blocks( '<!-- wp:navigation /-->' );
$check( 'navigation: page-list fallback is not a direct child UL of another UL', preg_match( '~<ul\b[^>]*>\s*<ul\b~', $navigation_html ), 0 );
$standalone_list = do_blocks( '<!-- wp:page-list /-->' );
$ok( 'navigation: standalone page list keeps its UL wrapper', 1 === preg_match( '~^\s*<ul\b~', $standalone_list ) );

wp_delete_post( $post_id, true );
if ( ! is_wp_error( $subscriber ) ) {
	require_once ABSPATH . 'wp-admin/includes/user.php';
	wp_delete_user( $subscriber );
}

echo "\n";
foreach ( $neco_fail as $failure ) {
	echo "  FAIL  {$failure}\n";
}
printf( "WP-NECO M0 checks: %d passed, %d failed\n", $neco_pass, count( $neco_fail ) );
if ( $neco_fail ) {
	exit( 1 );
}
