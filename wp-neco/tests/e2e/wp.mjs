/**
 * WP-CLI access and editor sign-in for end-to-end checks.
 * The admin session cookie is generated on the server with WP-CLI; no password is used.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BASE } from './lib.mjs';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );

export function wp( ...args ) {
	return execFileSync( 'bash', [ path.join( root, 'tools', 'wp-local.sh' ), ...args ], {
		cwd: root,
		encoding: 'utf8',
	} ).trim();
}

export function wpEval( code ) {
	return wp( 'eval', code );
}

/** Cookies that sign the first administrator in for one hour. */
export function adminCookies() {
	const json = wpEval( `
		$user = get_users( array( 'role' => 'administrator', 'number' => 1 ) )[0];
		$exp  = time() + HOUR_IN_SECONDS;
		echo wp_json_encode( array(
			array( 'name' => LOGGED_IN_COOKIE, 'value' => wp_generate_auth_cookie( $user->ID, $exp, 'logged_in' ), 'path' => COOKIEPATH ),
			array( 'name' => AUTH_COOKIE, 'value' => wp_generate_auth_cookie( $user->ID, $exp, 'auth' ), 'path' => ADMIN_COOKIE_PATH ),
			array( 'name' => AUTH_COOKIE, 'value' => wp_generate_auth_cookie( $user->ID, $exp, 'auth' ), 'path' => PLUGINS_COOKIE_PATH ),
		) );
	` );
	const host = new URL( BASE ).hostname;
	return JSON.parse( json ).map( ( cookie ) => ( { ...cookie, domain: host, httpOnly: true } ) );
}

/** Opens the block editor and waits until it is ready, with the welcome guide off. */
export async function openEditor( page, url ) {
	await page.goto( url, { waitUntil: 'domcontentloaded' } );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostId?.(), null, { timeout: 30000 } );
	await page.evaluate( () => {
		const prefs = window.wp.data.dispatch( 'core/preferences' );
		prefs.set( 'core/edit-post', 'welcomeGuide', false );
		prefs.set( 'core/edit-site', 'welcomeGuide', false );
		prefs.set( 'core', 'welcomeGuide', false );
	} );
	await page.waitForSelector( 'iframe[name="editor-canvas"]', { timeout: 30000 } );
	const guide = page.getByRole( 'dialog', { name: 'WP-NECO ガイド', exact: true } );
	if ( await guide.count() ) {
		await guide.getByRole( 'button', { name: '閉じる', exact: true } ).click();
	}
}

/** URL of a generated test image in the media library (created once with GD). */
export function testImage() {
	return wpEval( `
		$found = get_posts( array( 'post_type' => 'attachment', 'name' => 'neco-e2e-image', 'numberposts' => 1, 'fields' => 'ids' ) );
		if ( $found ) { echo wp_get_attachment_url( $found[0] ); return; }
		require_once ABSPATH . 'wp-admin/includes/image.php';
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		$im = imagecreatetruecolor( 1600, 1000 );
		for ( $x = 0; $x < 1600; $x += 80 ) { imagefilledrectangle( $im, $x, 0, $x + 40, 1000, imagecolorallocate( $im, 40 + intdiv( $x, 20 ), 90, 140 ) ); }
		imagefilledellipse( $im, 800, 500, 600, 500, imagecolorallocate( $im, 220, 140, 60 ) );
		$tmp = wp_tempnam( 'neco' );
		imagejpeg( $im, $tmp, 85 );
		$id = media_handle_sideload( array( 'name' => 'neco-e2e-image.jpg', 'tmp_name' => $tmp ), 0, 'neco e2e image' );
		wp_update_post( array( 'ID' => $id, 'post_name' => 'neco-e2e-image' ) );
		echo wp_get_attachment_url( $id );
	` );
}
