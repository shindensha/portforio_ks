<?php
/**
 * The single gateway for server-side outbound requests made by WP-NECO (design §11.3).
 *
 * - Only hosts declared in the calling module's module.json (externalHosts) are reachable.
 * - HTTPS only, private/loopback addresses rejected (wp_safe_remote_request).
 * - Timeouts, response size and redirects are capped.
 * - A disabled module cannot make requests.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Http;

use WPNeco\Core\Log\Logger;
use WPNeco\Core\ModuleManager;
use WP_Error;
use WpOrg\Requests\Iri;

defined( 'ABSPATH' ) || exit;

/**
 * The single gateway for server-side outbound requests made by WP-NECO (design §11.3).
 */
final class SafeHttp {

	/**
	 * Modules.
	 *
	 * @var ModuleManager
	 */
	private ModuleManager $modules;
	/**
	 * Logger.
	 *
	 * @var Logger
	 */
	private Logger $logger;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param ModuleManager $modules Module manager.
	 * @param Logger        $logger Audit logger.
	 */
	public function __construct( ModuleManager $modules, Logger $logger ) {
		$this->modules = $modules;
		$this->logger  = $logger;
	}

	/**
	 * Send an HTTP request after validating the destination and policy.
	 *
	 * @param string              $module Module id making the request.
	 * @param string              $method GET or POST.
	 * @param string              $url Absolute https URL.
	 * @param array<string,mixed> $args headers, body, timeout (s), max_bytes, redirects. Redirects are followed only for GET without custom headers or a body.
	 * @return array{status:int,headers:array<string,string>,body:string}|WP_Error
	 */
	public function request( string $module, string $method, string $url, array $args = array() ) {
		$method = strtoupper( $method );
		if ( ! in_array( $method, array( 'GET', 'POST' ), true ) ) {
			return new WP_Error( 'neco_http_method', __( '許可されていない通信方法です。', 'wp-neco' ) );
		}
		if ( ! $this->modules->is_active( $module ) || ! $this->modules->is_enabled( $module ) ) {
			return new WP_Error( 'neco_http_module_off', __( 'モジュールが無効のため通信できません。', 'wp-neco' ) );
		}

		$timeout   = isset( $args['timeout'] ) ? max( 1, min( 60, (int) $args['timeout'] ) ) : 10;
		$max_bytes = isset( $args['max_bytes'] ) ? max( 1024, min( 8 * MB_IN_BYTES, (int) $args['max_bytes'] ) ) : MB_IN_BYTES;
		$headers   = isset( $args['headers'] ) && is_array( $args['headers'] ) ? $args['headers'] : array();
		$body      = $args['body'] ?? null;
		$redirects = 'GET' === $method && ! $headers && null === $body ? max( 0, min( 3, (int) ( $args['redirects'] ?? 0 ) ) ) : 0;

		for ( $hop = 0; ; ++$hop ) {
			$host = $this->validate_target( $module, $url );
			if ( is_wp_error( $host ) ) {
				return $host;
			}
			$response = wp_safe_remote_request(
				$url,
				array(
					'method'              => $method,
					'timeout'             => $timeout,
					'redirection'         => 0,
					'limit_response_size' => $max_bytes,
					'reject_unsafe_urls'  => true,
					'sslverify'           => true,
					'headers'             => $headers,
					'body'                => $body,
					'user-agent'          => 'WP-NECO/' . NECO_VERSION,
				)
			);
			$status   = wp_remote_retrieve_response_code( $response );

			$this->logger->log(
				'http.request',
				array(
					'module' => $module,
					'method' => $method,
					'host'   => $host,
					'status' => is_wp_error( $response ) ? $response->get_error_code() : $status,
				)
			);
			if ( is_wp_error( $response ) ) {
				return $response;
			}

			$location = wp_remote_retrieve_header( $response, 'location' );
			if ( 0 === $redirects || '' === $location || ! in_array( (int) $status, array( 301, 302, 303, 307, 308 ), true ) ) {
				break;
			}
			if ( $hop >= $redirects ) {
				return new WP_Error( 'neco_http_redirect_limit', __( 'リダイレクトの上限を超えました。', 'wp-neco' ) );
			}
			$target = is_string( $location ) ? Iri::absolutize( $url, $location ) : false;
			if ( ! $target ) {
				return new WP_Error( 'neco_http_url', __( 'リダイレクト先の URL が無効です。', 'wp-neco' ) );
			}
			$url = (string) $target;
		}

		$headers = array();
		foreach ( wp_remote_retrieve_headers( $response ) as $name => $value ) {
			$headers[ strtolower( (string) $name ) ] = is_array( $value ) ? implode( ', ', $value ) : (string) $value;
		}
		return array(
			'status'  => (int) $status,
			'headers' => $headers,
			'body'    => (string) wp_remote_retrieve_body( $response ),
		);
	}

	/**
	 * Validate the URL, allowed host and resolved IP addresses.
	 *
	 * @param string $module Module identifier.
	 * @param string $url URL to process.
	 * @return string|WP_Error The approved host, or an error before any HTTP request is sent.
	 */
	private function validate_target( string $module, string $url ) {
		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) || empty( $parts['host'] ) || 'https' !== strtolower( $parts['scheme'] ?? '' ) || isset( $parts['user'] ) || isset( $parts['pass'] ) || 443 !== ( $parts['port'] ?? 443 ) || preg_match( '/[\x00-\x20\\\\]/', $url ) ) {
			return new WP_Error( 'neco_http_url', __( 'ポート 443 の HTTPS URL のみ通信できます。', 'wp-neco' ) );
		}
		$host = strtolower( $parts['host'] );
		if ( ! $this->host_allowed( $module, $host ) ) {
			$this->logger->log(
				'http.blocked',
				array(
					'module' => $module,
					'host'   => $host,
				)
			);
			return new WP_Error( 'neco_http_host', __( 'このモジュールに許可されていない通信先です。', 'wp-neco' ) );
		}
		if ( ! $this->is_public_host( $host ) ) {
			return new WP_Error( 'neco_http_address', __( '公開ネットワークの通信先のみ使用できます。', 'wp-neco' ) );
		}
		return $host;
	}

	/**
	 * Check that a host resolves exclusively to public IP addresses.
	 *
	 * @param string $host Destination host.
	 */
	private function is_public_host( string $host ): bool {
		if ( filter_var( $host, FILTER_VALIDATE_IP ) ) {
			return false !== filter_var( $host, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE );
		}
		if ( ! preg_match( '/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/D', $host ) ) {
			return false;
		}
		$ipv4 = gethostbynamel( $host );
		// phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- Resolver warnings are suppressed; a failed lookup is rejected immediately below.
		$ipv6 = @dns_get_record( $host, DNS_AAAA );
		if ( ! $ipv4 || false === $ipv6 ) {
			return false;
		}
		foreach ( array_merge( $ipv4, array_column( $ipv6, 'ipv6' ) ) as $ip ) {
			if ( false === filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Exact host match, or "*.example.com" wildcard declared in module.json.
	 *
	 * @param string $module Module identifier.
	 * @param string $host Destination host.
	 */
	public function host_allowed( string $module, string $host ): bool {
		$manifest = $this->modules->manifest( $module );
		if ( null === $manifest ) {
			return false;
		}
		/**
		 * Filters the hosts a module may contact. Used for user-configured endpoints
		 * (for example an update server) that cannot be known in module.json.
		 *
		 * @param string[] $hosts  Allowed hosts.
		 * @param string   $module Module id.
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- Preserve the public slash-namespaced hook API.
		$allowed = (array) apply_filters( 'neco/http/allowed_hosts', $manifest['externalHosts'], $module );
		foreach ( $allowed as $pattern ) {
			if ( ! is_string( $pattern ) || '' === $pattern ) {
				continue;
			}
			$pattern = strtolower( $pattern );
			// "*": any host. The public-address, HTTPS and port checks in validate_target() still apply.
			if ( '*' === $pattern || $pattern === $host ) {
				return true;
			}
			if ( 0 === strpos( $pattern, '*.' ) ) {
				$suffix = substr( $pattern, 1 );
				if ( strlen( $host ) > strlen( $suffix ) && substr( $host, -strlen( $suffix ) ) === $suffix ) {
					return true;
				}
			}
		}
		return false;
	}
}
