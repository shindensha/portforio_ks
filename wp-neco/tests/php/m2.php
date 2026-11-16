<?php
/**
 * M2 regressions: content guards, CSS, presets, jobs and Assist without external API calls.
 *
 * @package WPNeco
 */

use WPNeco\Core\Security\ClientEditor;
use WPNeco\Modules\Code\CustomCss;
use WPNeco\Modules\Studio\Presets;
use WPNeco\Modules\Translate\Translatable;
use WPNeco\Modules\Translate\Validator;
use WPNeco\Modules\Translate\Jobs;
use WPNeco\Modules\Translate\Schema;
use WPNeco\Modules\Translate\Module as TranslateModule;
use WPNeco\Modules\Assist\Module as AssistModule;

$pass = 0;
$fail = 0;
$check = static function ( string $label, bool $value ) use ( &$pass, &$fail ): void {
	if ( $value ) { ++$pass; } else { ++$fail; echo "  FAIL  {$label}\n"; }
};
$block = static fn( string $name, array $attrs = array(), string $html = '' ): string => serialize_block( array( 'blockName' => $name, 'attrs' => $attrs, 'innerBlocks' => array(), 'innerHTML' => $html, 'innerContent' => array( $html ) ) );
$modules = get_option( 'neco_modules' );
$site = get_option( 'neco_site' );
$assist_settings = get_option( AssistModule::OPTION );
$consent_before = get_user_meta( (int) get_users( array( 'role' => 'administrator', 'fields' => 'ID', 'number' => 1 ) )[0], AssistModule::CONSENT, true );
$ids = array();
$users = array();
$jobs = array();
$category = 0;
$admin = (int) get_users( array( 'role' => 'administrator', 'fields' => 'ID', 'number' => 1 ) )[0];
wp_set_current_user( $admin );
$p = WPNeco\Plugin::instance();
foreach ( array( 'code', 'assist', 'translate' ) as $module_id ) {
	if ( 'translate' !== $module_id || WPNeco\Core\I18n\Languages::available() ) {
		$p->modules()->set_enabled( $module_id, true, $p );
	}
}
$p->modules()->load_enabled( $p );
Translatable::register_defaults();

try {
	foreach ( array(
		'escaped import' => '@\\69mport "https://blocked.invalid/a.css";',
		'escaped url function' => '.a{background:u\\72l(https://blocked.invalid/a.png)}',
		'escaped host' => '.a{background:url(\\2f\\2f blocked.invalid/a.png)}',
		'image-set second source' => '.a{background:image-set("/ok.png" 1x,"https://blocked.invalid/a.png" 2x)}',
		'nested image-set' => '.a{background:image-set(linear-gradient(rgb(0,0,0),white) 1x,"https://blocked.invalid/a.png" 2x)}',
		'webkit image-set' => '.a{background:-webkit-image-set("/ok.png" 1x,"https://blocked.invalid/a.png" 2x)}',
		'style close' => '</style><script>alert(1)</script>',
		'escaped expression' => '.a{width:e\\78pression(alert(1))}',
	) as $label => $css ) { $check( 'CSS refuses ' . $label, (bool) CustomCss::problems( $css ) ); }
	$check( 'CSS rejects browser backslash host confusion', ! CustomCss::url_allowed( 'https://blocked.invalid\\@cdn.example.test/a.png', array( 'cdn.example.test' ) ) );
	$check( 'CSS accepts same-site image', ! CustomCss::problems( '.a{background:url(/image.png)}' ) );
	$check( 'CSS accepts explicitly allowed host', ! CustomCss::problems( '.a{background:url(https://cdn.example.test/a.png)}', array( 'cdn.example.test' ) ) );
	$check( 'CSS accepts quoted braces', ! CustomCss::problems( '.a::after{content:"{ }"}' ) );
	$check( 'element CSS has a block scope', '.neco-b-12345678 { color:red; }' === CustomCss::scope( 'color:red;', '.neco-b-12345678' ) );

	$plain = $block( 'core/paragraph', array(), '<p>日本語</p>' );
	$text = $block( 'core/paragraph', array(), '<p>English</p>' );
	$check( 'client may edit text', null === ClientEditor::compare( $plain, $text ) );
	$check( 'client may add plain emphasis', null === ClientEditor::compare( $plain, $block( 'core/paragraph', array(), '<p><strong>English</strong></p>' ) ) );
	$check( 'client cannot add inline styles', null !== ClientEditor::compare( $plain, $block( 'core/paragraph', array(), '<p><span style="color:red">Text</span></p>' ) ) );
	$check( 'client cannot add inline classes', null !== ClientEditor::compare( $plain, $block( 'core/paragraph', array(), '<p><span class="hidden">Text</span></p>' ) ) );
	$check( 'client cannot change hidden attributes', null !== ClientEditor::compare( $plain, $block( 'core/paragraph', array(), '<p hidden>Text</p>' ) ) );
	$check( 'client cannot add blocks', null !== ClientEditor::compare( $plain, $plain . $plain ) );
	$attrs = array( 'data' => array( 'cells' => array( array( array( 'text' => '日本語', 'bg' => 'red' ) ) ), 'widths' => array( 100 ) ) );
	$translated = $attrs;
	$translated['data']['cells'][0][0]['text'] = 'English';
	$before = $block( 'neco/table', $attrs );
	$after = $block( 'neco/table', $translated );
	$check( 'client may edit table text', null === ClientEditor::compare( $before, $after ) );
	$check( 'translation may edit table text', null === Validator::problem( $before, $after ) );
	$translated['data']['widths'][0] = 900;
	$check( 'client cannot change table widths', null !== ClientEditor::compare( $before, $block( 'neco/table', $translated ) ) );
	$check( 'translation cannot change nested table settings', null !== Validator::problem( $before, $block( 'neco/table', $translated ) ) );
	$check( 'translation preserves paragraph tags', null !== Validator::problem( $plain, $block( 'core/paragraph', array(), '<h1>English</h1>' ) ) );
	$check( 'translation preserves link targets', null !== Validator::problem( $block( 'core/paragraph', array(), '<p><a href="/original">日本語</a></p>' ), $block( 'core/paragraph', array(), '<p><a href="https://blocked.invalid">English</a></p>' ) ) );
	$check( 'translation accepts text with preserved markup', null === Validator::problem( $plain, $text ) );
	$check( 'undeclared custom attributes stay unchanged', null !== Validator::problem( $block( 'example/custom', array( 'text' => 'A' ) ), $block( 'example/custom', array( 'text' => 'B' ) ) ) );

	$table_html = '<figure class="wp-block-neco-table"><table><tr><th scope="col">商品</th><th scope="col">価格</th></tr><tr><td>猫</td><td>100</td></tr></table></figure>';
	$cards = \WPNeco\Modules\Table\MobileCards::label( $table_html );
	$check( 'mobile table cards keep their table structure', false !== strpos( $cards, '<table>' ) && false !== strpos( $cards, 'is-mobile-cards' ) );
	$check( 'mobile table cards attach Japanese column labels', false !== strpos( $cards, 'data-label="商品"' ) && false !== strpos( $cards, 'data-label="価格"' ) );
	$fonts = \WPNeco\Modules\Fonts\Sources::parse( '@font-face{font-family:"sample-japanese";font-weight:400;}@font-face{font-family:"sample-japanese";font-weight:700;}' );
	$check( 'Adobe font CSS groups faces and weights', 1 === count( $fonts ) && array( 400, 700 ) === $fonts[0]['weights'] );
	$check( 'Adobe project IDs cannot inject URLs', ! \WPNeco\Modules\Fonts\Sources::valid_project( 'https://blocked.invalid/a.css' ) );

	$check( 'at least 60 bundled presets are usable', count( Presets::bundled() ) >= 60 );
	$check( 'five structure presets are usable', count( array_filter( Presets::bundled(), static fn( array $preset ): bool => in_array( 'structure', $preset['parts'], true ) ) ) >= 5 );
	$server = rest_get_server();
	$request = new WP_REST_Request( 'POST', '/neco/v1/presets' );
	$request->set_body_params( array( 'preset' => Presets::bundled()[0] ) );
	$response = $server->dispatch( $request );
	$preset_id = (int) ( $response->get_data()['preset']['postId'] ?? $response->get_data()['postId'] ?? 0 );
	if ( $preset_id ) { $ids[] = $preset_id; }
	$check( 'preset creation endpoint works', in_array( $response->get_status(), array( 200, 201 ), true ) && $preset_id > 0 );
	if ( $preset_id ) { $deleted = $server->dispatch( new WP_REST_Request( 'DELETE', '/neco/v1/presets/' . $preset_id ) ); $check( 'preset DELETE route is registered and usable', 200 === $deleted->get_status() ); if (200 !== $deleted->get_status()) { echo wp_json_encode($deleted->get_data())."\n"; } }

	$page = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'draft', 'post_title' => 'M2 guard test', 'post_content' => $plain ) );
	$ids[] = $page;
	$client = wp_insert_user( array( 'user_login' => 'neco_m2_client_' . wp_generate_password( 8, false ), 'user_pass' => wp_generate_password( 24 ), 'role' => ClientEditor::ROLE ) );
	if ( ! is_wp_error( $client ) ) {
		$users[] = $client;
		wp_set_current_user( $client );
		$check( 'client cannot edit unopened page', ! current_user_can( 'edit_post', $page ) );
		wp_set_current_user( $admin ); update_post_meta( $page, ClientEditor::META, true );
		wp_set_current_user( $client );
		$check( 'client can edit explicitly opened page', current_user_can( 'edit_post', $page ) );
		$check( 'client cannot grant editability', ! current_user_can( 'edit_post_meta', $page, ClientEditor::META ) );
		$check( 'client has no custom CSS capability', ! current_user_can( 'neco_edit_custom_css' ) );
		$check( 'client has no delete capability', ! current_user_can( 'delete_post', $page ) );
		$type_request = new WP_REST_Request( 'GET', '/wp/v2/types/page' ); $type_request->set_param( 'context', 'edit' );
		$check( 'client can read page type edit context', 200 === $server->dispatch( $type_request )->get_status() );
		foreach ( array( 'posts', 'pages' ) as $endpoint ) {
			$new = new WP_REST_Request( 'POST', '/wp/v2/' . $endpoint );
			$new->set_body_params( array( 'title' => 'Refused client creation', 'content' => $plain, 'status' => 'draft' ) );
			$check( 'client cannot create via REST ' . $endpoint, 403 === $server->dispatch( $new )->get_status() );
		}
		$check( 'client cannot create through wp_insert_post', 0 === wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'Refused client creation', 'post_content' => $plain ) ) );
	}
	wp_set_current_user( $admin );
	$code = $p->modules()->get( 'code' );
	if ( $code ) { $code->register_meta(); }
	for ( $i = 0; $i < 23; ++$i ) { update_post_meta( $page, '_neco_page_css', '.a { margin:' . $i . 'px; }' ); }
	$check( 'page CSS history retains 20 revisions', 20 === count( get_post_meta( $page, '_neco_page_css_history', true ) ) );
	$stored = get_post_meta( $page, '_neco_page_css', true );
	update_post_meta( $page, '_neco_page_css', wp_slash( '@\\69mport "https://blocked.invalid/x.css";' ) );
	$check( 'invalid CSS cannot replace saved CSS', $stored === get_post_meta( $page, '_neco_page_css', true ) );

	// Consent and quota with a browser-local provider: no outbound request is made.
	delete_user_meta( $admin, AssistModule::CONSENT );
	$usage = new WP_REST_Request( 'POST', '/neco/v1/assist/usage' ); $usage->set_body_params( array( 'provider' => 'ollama' ) );
	$check( 'Assist requires local-provider consent', 400 === $server->dispatch( $usage )->get_status() );
	update_user_meta( $admin, AssistModule::CONSENT, array( 'ollama' => time() ) );
	$config = is_array( $assist_settings ) ? $assist_settings : array(); $config['hourly'] = 2; update_option( AssistModule::OPTION, $config );
	$quota_key = 'neco_assist_q_' . $admin . '_' . gmdate( 'YmdH' ); delete_transient( $quota_key );
	$check( 'Assist accepts first local-provider use', 200 === $server->dispatch( $usage )->get_status() );
	$check( 'Assist accepts use up to the limit', 200 === $server->dispatch( $usage )->get_status() );
	$check( 'Assist rejects requests over quota', 429 === $server->dispatch( $usage )->get_status() );
	delete_transient( $quota_key );

	if ( WPNeco\Core\I18n\Languages::available() && in_array( 'en', WPNeco\Core\I18n\Languages::slugs(), true ) ) {
		Schema::maybe_install();
		$term = wp_insert_term( 'M2 audit ' . wp_generate_password( 8, false ), 'category' );
		$category = (int) $term['term_id'];
		$source_id = wp_insert_post( array( 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => 'M2 source', 'post_content' => $plain, 'post_category' => array( $category ) ) );
		$ids[] = $source_id; pll_set_post_language( $source_id, 'ja' );
		$job = Jobs::create( array( 'categories' => array( $category ) ), array( 'en' ) );
		$check( 'translation job has one pending item', ! is_wp_error( $job ) && 1 === $job['counts']['pending'] );
		if ( ! is_wp_error( $job ) ) {
			$job_id = $job['id']; $jobs[] = $job_id;
			$item = Jobs::lease( $job_id );
			$check( 'translation job leases its source', is_array( $item ) && $source_id === $item['postId'] );
			$busy = Jobs::lease( $job_id );
			$check( 'leased work is not falsely reported complete', is_wp_error( $busy ) && 'neco_locked' === $busy->get_error_code() );
			if ( is_array( $item ) ) {
				global $wpdb;
				$payload = array( 'title' => 'English title', 'content' => $text );
				$wpdb->update( Schema::table( 'items' ), array( 'lease_until' => '2000-01-01 00:00:00' ), array( 'id' => $item['id'] ) );
				$renewed = Jobs::renew( $item['id'], $item['token'] );
				$until   = $wpdb->get_var( $wpdb->prepare( 'SELECT lease_until FROM ' . Schema::table( 'items' ) . ' WHERE id = %d', $item['id'] ) );
				$check( 'a long translation renews its lease (even past the deadline, when nobody took over)', ! is_wp_error( $renewed ) && $until > gmdate( 'Y-m-d H:i:s' ) );
				$wpdb->update( Schema::table( 'items' ), array( 'lease_until' => '2000-01-01 00:00:00' ), array( 'id' => $item['id'] ) );
				$next = Jobs::lease( $job_id );
				$check( 'another session can resume an expired lease', is_array( $next ) && $item['token'] !== $next['token'] );
				$taken = Jobs::complete( $item['id'], $item['token'], $payload );
				$check( 'the screen that was taken over cannot save', is_wp_error( $taken ) && 'neco_tr_lease' === $taken->get_error_code() );
				$check( 'the screen that was taken over cannot renew', is_wp_error( Jobs::renew( $item['id'], $item['token'] ) ) );
				if ( is_array( $next ) ) {
					wp_update_post( array( 'ID' => $source_id, 'post_title' => 'Changed during translation' ) );
					$stale = Jobs::complete( $next['id'], $next['token'], $payload );
					$check( 'source update rejects stale translation result', is_wp_error( $stale ) && 'neco_tr_source_changed' === $stale->get_error_code() );
					Jobs::retry_failed( $job_id ); $fresh = Jobs::lease( $job_id );
					if ( is_array( $fresh ) ) {
						$saved = Jobs::complete( $fresh['id'], $fresh['token'], $payload );
						$check( 'resumed job creates a translation draft', ! is_wp_error( $saved ) && 'draft' === get_post_status( $saved['postId'] ) );
						if ( ! is_wp_error( $saved ) ) { $ids[] = $saved['postId']; }
						$again = Jobs::complete( $fresh['id'], $fresh['token'], $payload );
						$check( 'the same save sent again returns the saved draft (no second draft)', ! is_wp_error( $again ) && ! is_wp_error( $saved ) && ! empty( $again['repeated'] ) && $saved['postId'] === $again['postId'] );
						$check( 'a completed item cannot be saved with another token', is_wp_error( Jobs::complete( $fresh['id'], 'other-token', $payload ) ) );
						$empty = Jobs::create( array( 'categories' => array( $category ) ), array( 'en' ) );
						if ( ! is_wp_error( $empty ) ) { $jobs[] = $empty['id']; }
						$check( 'existing translation is not queued again', ! is_wp_error( $empty ) && 0 === array_sum( $empty['counts'] ) );
					}
				}
			}
		}
	} else { echo "  SKIP  Polylang ja/en integration (not configured)\n"; }
} finally {
	wp_set_current_user( $admin );
	foreach ( array_unique( $ids ) as $id ) { wp_delete_post( $id, true ); }
	if ( $category ) { wp_delete_term( $category, 'category' ); }
	require_once ABSPATH . 'wp-admin/includes/user.php';
	foreach ( $users as $id ) { wp_delete_user( $id ); }
	foreach ( $jobs as $id ) { $wpdb->delete( Schema::table( 'items' ), array( 'job_id' => $id ) ); $wpdb->delete( Schema::table( 'jobs' ), array( 'id' => $id ) ); }
	update_user_meta( $admin, AssistModule::CONSENT, $consent_before );
	update_option( AssistModule::OPTION, $assist_settings );
	update_option( 'neco_modules', $modules ); update_option( 'neco_site', $site );
}
echo "WP-NECO M2 checks: {$pass} passed, {$fail} failed\n";
if ( $fail ) { WP_CLI::halt( 1 ); }
