<?php
/**
 * WP-NECO's REST answers are never cached on the way: they carry work state (translation leases,
 * settings) for the signed-in editor. Some hosts cache dynamic responses with a reverse proxy
 * (nginx); "X-Accel-Expires: 0" tells such a proxy not to keep the answer, and Cache-Control
 * covers other caches and CDNs.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * Adds no-cache headers to neco/v1 responses.
 */
final class NoCache {

	/** Hook in. */
	public static function hooks(): void {
		add_filter( 'rest_post_dispatch', array( self::class, 'headers' ), 10, 3 );
	}

	/**
	 * Headers for a response of a neco/v1 route.
	 *
	 * @param mixed            $response Response.
	 * @param mixed            $server   Server.
	 * @param \WP_REST_Request $request  Request.
	 * @return mixed
	 */
	public static function headers( $response, $server, $request ) {
		if ( ! $response instanceof \WP_HTTP_Response || ! is_object( $request ) || ! method_exists( $request, 'get_route' ) ) {
			return $response;
		}
		if ( ! str_starts_with( (string) $request->get_route(), '/neco/v1/' ) ) {
			return $response;
		}
		$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0, private' );
		$response->header( 'Pragma', 'no-cache' );
		$response->header( 'Expires', '0' );
		$response->header( 'X-Accel-Expires', '0' );
		return $response;
	}
}
