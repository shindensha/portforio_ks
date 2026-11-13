<?php
/** S2 acceptance: draft isolation, publication, scheduling, roles and sanitization. @package WPNeco */
use WPNeco\Modules\Studio\Changeset;
use WPNeco\Modules\Studio\DesignStudio;
use WPNeco\Plugin;
$pass  = 0;
$fail  = array();
$ids   = array();
$users = array();
$check = static function ( $label, $ok ) use ( &$pass, &$fail ) {
	if ( $ok ) {
		++$pass;
	} else {
		$fail[] = $label;
	}};
$admin = (int) get_users(
	array(
		'role'   => 'administrator',
		'number' => 1,
		'fields' => 'ID',
	)
)[0];
wp_set_current_user( $admin );
$p = Plugin::instance();
$c = new Changeset( $p->registry(), $p->store() );
if ( $c->active() ) {
	throw new RuntimeException( 'Run S2 checks on a disposable site without an existing studio draft.' );}
$styles           = WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles( wp_get_theme(), true );
$style_id         = (int) $styles['ID'];
$original_styles  = get_post( $style_id )->post_content;
$original_options = array();
foreach ( array( 'neco_site', 'neco_motion_site' )as$key ) {
	$original_options[ $key ] = get_option( $key, null );
}
$api = static function ( $method, $path, $body = array() ) {
	$r = new WP_REST_Request( $method, '/neco/v1/studio' . $path );
	$r->set_body_params( $body );
	return rest_get_server()->dispatch( $r );
};
try {
	$fields = $c->fields();
	$check( 'all 60 studio fields are registered', count( $fields ) === 60 );
	$check(
		'anonymous visitor cannot read studio API',
		( function () use ( $api ) {
			wp_set_current_user( 0 );
			return $api( 'GET', '' )->get_status() === 401;
		} )()
	);
	wp_set_current_user( $admin );
	$draft = $c->save( array( 'studio.palette.accent-1' => '#123456' ) );
	$ids[] = $draft->ID;
	$check( 'draft is private and remains a draft', $draft->post_type === Changeset::POST_TYPE && $draft->post_status === 'draft' && ! is_post_type_viewable( Changeset::POST_TYPE ) );
	$check( 'draft save leaves published Global Styles untouched', get_post( $style_id )->post_content === $original_styles );
	$read = $api( 'GET', '' )->get_data();
	$check( 'API returns the saved draft', ( (array) $read['draft']['changes'] )['studio.palette.accent-1'] === '#123456' );
	$check( 'button hover field is registered with a valid storage path', isset( $fields['studio.button.hoverBackground']['storage']['site'] ) );
	$check( 'invalid duration is rejected', Changeset::sanitize( $fields['motion.duration.base'], 'nonsense' ) === null );
	$check( 'boolean false remains false', Changeset::sanitize( $fields['motion.reduceOnMobile'], false ) === false );
	$check( 'string boolean is rejected', Changeset::sanitize( $fields['motion.reduceOnMobile'], 'false' ) === null );
	$bad = $c->clean(
		array(
			'studio.palette.accent-1' => 'red;}body{display:none',
			'unknown.setting'         => '#fff',
		)
	);
	$check( 'untrusted field names and injected values are rejected', ! $bad );
	$share = Changeset::share( $draft, 1 );
	$meta  = get_post_meta( $draft->ID, '_neco_share', true );
	$check( 'share token is hashed in storage', $meta['hash'] === hash( 'sha256', $share['token'] ) && ! str_contains( wp_json_encode( $meta ), $share['token'] ) );
	Changeset::unshare( $draft );
	$check( 'revoking sharing removes access metadata', Changeset::share_expires( $draft ) === 0 );
	$before    = count( wp_get_post_revisions( $style_id ) );
	$published = $c->publish( get_post( $draft->ID ) );
	$check( 'publish succeeds', true === $published );
	wp_clean_theme_json_cache();
	$value  = wp_get_global_settings( array( 'color', 'palette' ) );
	$accent = null;
	foreach ( ( $value['theme'] ?? array() )as$entry ) {
		if ( $entry['slug'] === 'accent-1' ) {
			$accent = $entry['color'];
		}
	}
	$check( 'published palette is visible through the WordPress API', $accent === '#123456' );
	$check( 'one Global Styles revision is added', count( wp_get_post_revisions( $style_id ) ) === $before + 1 );
	$check( 'published draft is finalized', get_post( $draft->ID )->post_status === 'publish' );
	$draft = $c->save( array( 'studio.palette.accent-1' => '#345678' ) );
	$check( 'a past schedule is rejected instead of publishing immediately', $api( 'POST', '/publish', array( 'at' => time() - 60 ) )->get_status() === 400 );
	$check( 'a near-future schedule is rejected instead of publishing immediately', $api( 'POST', '/publish', array( 'at' => time() + 20 ) )->get_status() === 400 );
	$ids[] = $draft->ID;
	$at    = time() + 3600;
	Changeset::schedule( $draft, $at );
	$check( 'scheduled draft remains future', get_post( $draft->ID )->post_status === 'future' );
	$check( 'scheduled post date matches the requested time', strtotime( get_post( $draft->ID )->post_date_gmt . ' UTC' ) === $at );
	$check( 'studio cron is scheduled for the specified time', wp_next_scheduled( Changeset::CRON, array( $draft->ID ) ) === $at );
	$check( 'WordPress core cannot finalize the draft before custom publication', ! wp_next_scheduled( 'publish_future_post', array( $draft->ID ) ) );
	$c->run_scheduled( $draft->ID );
	$check( 'scheduled changes are not applied before their due time', get_post( $draft->ID )->post_status === 'future' );
	global $wpdb;
	$wpdb->update(
		$wpdb->posts,
		array(
			'post_date_gmt' => gmdate( 'Y-m-d H:i:s', time() - 120 ),
			'post_date'     => get_date_from_gmt( gmdate( 'Y-m-d H:i:s', time() - 120 ) ),
		),
		array( 'ID' => $draft->ID )
	);
	clean_post_cache( $draft->ID );
	update_post_meta( $draft->ID, '_neco_scheduled', time() - 120 );
	$c->run_scheduled( $draft->ID );
	wp_clean_theme_json_cache();
	$check( 'scheduled publication finalizes the draft', get_post( $draft->ID )->post_status === 'publish' );
	$uid     = wp_insert_user(
		array(
			'user_login' => 's2_limited_' . wp_generate_password( 7, false ),
			'user_pass'  => wp_generate_password( 24 ),
			'role'       => 'editor',
		)
	);
	$users[] = $uid;
	$u       = new WP_User( $uid );
	$u->add_cap( Changeset::CAP );
	$u->add_cap( Changeset::OPTION_CAP, false );
	$draft = $c->save( array( 'page.display.header' => 'hide' ) );
	$ids[] = $draft->ID;
	wp_set_current_user( $uid );
	$check( 'limited editor cannot change option-backed fields', ! Changeset::can_edit( $fields['page.display.header'] ) );
	$check( 'limited editor can change Global Styles fields', Changeset::can_edit( $fields['studio.palette.accent-1'] ) );
	$res = $api( 'POST', '/draft', array( 'changes' => array( 'studio.palette.accent-1' => '#567890' ) ) );
	$check( 'editing allowed fields preserves read-only draft options', $res->get_status() === 200 && ( Changeset::changes( get_post( $draft->ID ) )['page.display.header'] ?? null ) === 'hide' );
	$check( 'read-only draft values cannot be overridden', $api( 'POST', '/draft', array( 'changes' => array( 'page.display.header' => 'show' ) ) )->get_status() === 403 );
	$check( 'limited editor cannot directly publish privileged draft', $api( 'POST', '/publish' )->get_status() === 403 );
	$check( 'limited editor cannot schedule privileged draft', $api( 'POST', '/publish', array( 'at' => time() + 3600 ) )->get_status() === 403 );
	wp_set_current_user( $admin );
	$c->discard();
	$check( 'discard removes the active draft and its scheduled event', ! get_post( $draft->ID ) && ! wp_next_scheduled( Changeset::CRON, array( $draft->ID ) ) );
} finally {
	wp_set_current_user( $admin );
	foreach ( $ids as$id ) {
		wp_clear_scheduled_hook( Changeset::CRON, array( $id ) );
		wp_clear_scheduled_hook( 'publish_future_post', array( $id ) );
		wp_delete_post( $id, true );
	}foreach ( $users as$id ) {
		require_once ABSPATH . 'wp-admin/includes/user.php';
		wp_delete_user( $id );}
	wp_update_post(
		array(
			'ID'           => $style_id,
			'post_content' => wp_slash( $original_styles ),
		)
	);
	foreach ( $original_options as$key => $value ) {
		if ( $value === null ) {
			delete_option( $key );
		} else {
			update_option( $key, $value );
		}
	}wp_clean_theme_json_cache();
}
foreach ( $fail as$label ) {
	echo "  FAIL  $label\n";
}printf( "WP-NECO S2 checks: %d passed, %d failed\n", $pass, count( $fail ) );
if ( $fail ) {
	exit( 1 );
}
