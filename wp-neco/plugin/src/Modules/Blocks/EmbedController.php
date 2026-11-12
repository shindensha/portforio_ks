<?php
/**
 * POST neco/v1/embed/resolve — works out how to show a pasted URL (F02, design §7.3.4).
 *
 * Runs while editing only. The result is stored in the block's attributes, so public pages
 * never contact a third party from the server.
 *
 * kind: youtube | vimeo   → iframe built from the video id (privacy-enhanced domain), facade by default
 *       oembed            → another oEmbed provider supported by WordPress. Its display markup is
 *                           fetched here, cleaned (OEmbedHtml) and stored in the block; public
 *                           pages show the stored markup behind a click-to-load facade
 *       card              → link card from the page's Open Graph tags
 *       link              → plain link (nothing usable found, or the request failed)
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

use WPNeco\Core\Http\SafeHttp;
use WPNeco\Core\Rest\BaseController;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * POST neco/v1/embed/resolve — works out how to show a pasted URL (F02, design §7.3.4).
 */
final class EmbedController extends BaseController {

	public const CACHE_TTL = DAY_IN_SECONDS;

	/** Cache key prefix. Bumped when the stored result format changes (v2: oEmbed markup). */
	public const CACHE_PREFIX = 'neco_embed2_';

	/**
	 * Http.
	 *
	 * @var SafeHttp
	 */
	private SafeHttp $http;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param SafeHttp $http Outbound HTTP gateway.
	 */
	public function __construct( SafeHttp $http ) {
		$this->http = $http;
	}

	/**
	 * Register this controller’s REST routes.
	 */
	public function register_routes(): void {
		$this->route(
			'/embed/resolve',
			WP_REST_Server::CREATABLE,
			array( $this, 'resolve' ),
			$this->require_cap( 'edit_posts' ),
			array(
				'url' => array(
					'type'      => 'string',
					'format'    => 'uri',
					'required'  => true,
					'maxLength' => 2000,
				),
			)
		);
	}

	/**
	 * Resolve an allowed URL into a cached embed or link card response.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array<string,mixed>
	 */
	public function resolve( WP_REST_Request $request ): array {
		$url = esc_url_raw( trim( (string) $request['url'] ), array( 'http', 'https' ) );
		if ( '' === $url ) {
			return self::link( (string) $request['url'] );
		}
		$cached = get_transient( self::CACHE_PREFIX . md5( $url ) );
		if ( is_array( $cached ) ) {
			return $cached;
		}
		$result = self::video( $url ) ?? $this->oembed( $url ) ?? $this->card( $url ) ?? self::link( $url );
		set_transient( self::CACHE_PREFIX . md5( $url ), $result, self::CACHE_TTL );
		return $result;
	}

	/**
	 * YouTube / Vimeo: id from the URL itself, no request needed.
	 *
	 * @param string $url URL to process.
	 * @return array<string,mixed>|null
	 */
	public static function video( string $url ): ?array {
		if ( preg_match( '~^https?://(?:www\.|m\.)?(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})~', $url, $m ) ) {
			return array(
				'kind'     => 'youtube',
				'url'      => $url,
				'videoId'  => $m[1],
				'provider' => 'YouTube',
				'title'    => '',
			);
		}
		if ( preg_match( '~^https?://(?:www\.|player\.)?vimeo\.com/(?:video/)?([0-9]{6,12})~', $url, $m ) ) {
			return array(
				'kind'     => 'vimeo',
				'url'      => $url,
				'videoId'  => $m[1],
				'provider' => 'Vimeo',
				'title'    => '',
			);
		}
		return null;
	}

	/**
	 * Other providers WordPress already knows (no discovery on arbitrary sites).
	 *
	 * @param string $url URL to process.
	 * @return array<string,mixed>|null
	 */
	private function oembed( string $url ): ?array {
		$oembed   = _wp_oembed_get_object();
		$provider = $oembed->get_provider( $url, array( 'discover' => false ) );
		if ( ! $provider ) {
			return null;
		}
		$data = $oembed->get_data( $url, array( 'discover' => false ) );
		$html = $data ? OEmbedHtml::from_data( $data, $url ) : '';
		if ( '' === $html ) {
			return null; // Nothing displayable: try a link card, then a plain link.
		}
		$is_video = $data && 'video' === ( $data->type ?? '' ) && false !== stripos( $html, '<iframe' );
		return array(
			'kind'        => 'oembed',
			'url'         => $url,
			'provider'    => $data && isset( $data->provider_name ) ? mb_substr( sanitize_text_field( (string) $data->provider_name ), 0, 100 ) : (string) wp_parse_url( $url, PHP_URL_HOST ),
			'title'       => $data && isset( $data->title ) ? mb_substr( sanitize_text_field( (string) $data->title ), 0, 200 ) : '',
			'html'        => $html,
			'oembedType'  => $is_video ? 'video' : 'rich',
			'aspectRatio' => $is_video ? OEmbedHtml::ratio( (int) ( $data->width ?? 0 ), (int) ( $data->height ?? 0 ) ) : '16/9',
		);
	}

	/**
	 * Link card from Open Graph / title tags. The request goes through SafeHttp (HTTPS,
	 * public addresses only, size and redirect limits).
	 *
	 * @param string $url URL to process.
	 * @return array<string,mixed>|null
	 */
	private function card( string $url ): ?array {
		if ( 0 !== strpos( $url, 'https://' ) ) {
			return null;
		}
		$response = $this->http->request(
			'blocks',
			'GET',
			$url,
			array(
				'timeout'   => 8,
				'max_bytes' => 512 * KB_IN_BYTES,
				'redirects' => 3,
			)
		);
		if ( is_wp_error( $response ) || $response['status'] >= 400 || false === stripos( $response['headers']['content-type'] ?? '', 'html' ) ) {
			return null;
		}
		$meta = self::parse_meta( $response['body'] );
		if ( '' === $meta['title'] ) {
			return null;
		}
		return array(
			'kind'        => 'card',
			'url'         => $url,
			'title'       => $meta['title'],
			'description' => $meta['description'],
			'image'       => $meta['image'],
			'siteName'    => '' !== $meta['siteName'] ? $meta['siteName'] : (string) wp_parse_url( $url, PHP_URL_HOST ),
		);
	}

	/**
	 * Extract link card metadata from an HTML document.
	 *
	 * @param string $html Rendered HTML.
	 * @return array{title:string,description:string,image:string,siteName:string}
	 */
	public static function parse_meta( string $html ): array {
		$out       = array(
			'title'       => '',
			'description' => '',
			'image'       => '',
			'siteName'    => '',
		);
		$processor = new \WP_HTML_Tag_Processor( $html );
		$map       = array(
			'og:title'       => 'title',
			'og:description' => 'description',
			'description'    => 'description',
			'og:image'       => 'image',
			'og:site_name'   => 'siteName',
		);
		while ( $processor->next_tag( array( 'tag_name' => 'META' ) ) ) {
			$key     = strtolower( (string) ( $processor->get_attribute( 'property' ) ?? $processor->get_attribute( 'name' ) ?? '' ) );
			$content = $processor->get_attribute( 'content' );
			if ( isset( $map[ $key ] ) && is_string( $content ) && '' === $out[ $map[ $key ] ] ) {
				$out[ $map[ $key ] ] = $content;
			}
		}
		if ( '' === $out['title'] && preg_match( '~<title[^>]*>(.*?)</title>~is', $html, $m ) ) {
			$out['title'] = html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' );
		}
		$out['title']       = mb_substr( sanitize_text_field( $out['title'] ), 0, 200 );
		$out['description'] = mb_substr( sanitize_text_field( $out['description'] ), 0, 300 );
		$out['siteName']    = mb_substr( sanitize_text_field( $out['siteName'] ), 0, 100 );
		$out['image']       = 0 === strpos( $out['image'], 'https://' ) ? esc_url_raw( $out['image'] ) : '';
		return $out;
	}

	/**
	 * Build a link card fallback response.
	 *
	 * @param string $url URL to process.
	 * @return array<string,mixed>
	 */
	private static function link( string $url ): array {
		return array(
			'kind'  => 'link',
			'url'   => esc_url_raw( $url ),
			'title' => '',
		);
	}
}
