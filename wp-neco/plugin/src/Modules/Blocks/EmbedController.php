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

	/** Cache key prefix. Bumped when the stored result format changes (v2: oEmbed markup, v3: file cards and failure reasons). */
	public const CACHE_PREFIX = 'neco_embed3_';

	/**
	 * Http.
	 *
	 * @var SafeHttp
	 */
	private SafeHttp $http;

	/**
	 * Why the last link card lookup failed (blocked | unreachable | notHtml | noTitle).
	 *
	 * @var string
	 */
	private string $reason = '';

	/** File types shown as a file card without fetching them. */
	public const FILES = array(
		'pdf'  => 'PDF',
		'doc'  => 'Word',
		'docx' => 'Word',
		'xls'  => 'Excel',
		'xlsx' => 'Excel',
		'ppt'  => 'PowerPoint',
		'pptx' => 'PowerPoint',
		'zip'  => 'ZIP',
		'csv'  => 'CSV',
	);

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
				'url'     => array(
					'type'      => 'string',
					'format'    => 'uri',
					'required'  => true,
					'maxLength' => 2000,
				),
				'refresh' => array(
					'type'    => 'boolean',
					'default' => false,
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
		$cached = empty( $request['refresh'] ) ? get_transient( self::CACHE_PREFIX . md5( $url ) ) : false;
		if ( is_array( $cached ) ) {
			return $cached;
		}
		$this->reason = '';
		$result       = self::video( $url ) ?? self::file_card( $url ) ?? $this->oembed( $url ) ?? $this->card( $url ) ?? self::link( $url, $this->reason );
		// A failed lookup is kept for an hour only, so a site that was down can be tried again.
		set_transient( self::CACHE_PREFIX . md5( $url ), $result, 'link' === $result['kind'] ? HOUR_IN_SECONDS : self::CACHE_TTL );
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
	 * public addresses only, size and redirect limits). Pages in Shift_JIS / EUC-JP are
	 * converted to UTF-8 first; a PDF or other file found on the way gets a file card.
	 *
	 * @param string $url URL to process.
	 * @return array<string,mixed>|null
	 */
	private function card( string $url ): ?array {
		if ( 0 !== strpos( $url, 'https://' ) ) {
			$this->reason = 'unreachable';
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
		if ( is_wp_error( $response ) ) {
			$this->reason = 'unreachable';
			return null;
		}
		if ( $response['status'] >= 400 ) {
			$this->reason = 'blocked';
			return null;
		}
		$type = strtolower( (string) ( $response['headers']['content-type'] ?? '' ) );
		if ( false === strpos( $type, 'html' ) ) {
			$file = self::file_card( $url, $type );
			if ( null === $file ) {
				$this->reason = 'notHtml';
			}
			return $file;
		}
		$meta = self::parse_meta( self::to_utf8( (string) $response['body'], $type ) );
		if ( '' === $meta['title'] ) {
			$this->reason = 'noTitle';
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
	 * A card for a file (PDF, Word, Excel …): its name and type, without opening it. From
	 * the URL's extension, or from the Content-Type of a response.
	 *
	 * @param string $url  URL.
	 * @param string $type Content-Type ('' to go by the extension only).
	 * @return array<string,mixed>|null
	 */
	public static function file_card( string $url, string $type = '' ): ?array {
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );
		$ext  = strtolower( pathinfo( $path, PATHINFO_EXTENSION ) );
		$kind = self::FILES[ $ext ] ?? '';
		if ( '' === $kind && '' !== $type ) {
			$by_type = array(
				'application/pdf' => 'PDF',
				'msword'          => 'Word',
				'wordprocessing'  => 'Word',
				'ms-excel'        => 'Excel',
				'spreadsheet'     => 'Excel',
				'ms-powerpoint'   => 'PowerPoint',
				'presentation'    => 'PowerPoint',
				'application/zip' => 'ZIP',
				'text/csv'        => 'CSV',
			);
			foreach ( $by_type as $needle => $label ) {
				if ( false !== strpos( $type, $needle ) ) {
					$kind = $label;
					break;
				}
			}
		}
		if ( '' === $kind ) {
			return null;
		}
		$name = rawurldecode( basename( $path ) );
		$name = '' !== $name ? $name : (string) wp_parse_url( $url, PHP_URL_HOST );
		return array(
			'kind'        => 'card',
			'url'         => $url,
			'title'       => mb_substr( sanitize_text_field( $name ), 0, 200 ),
			/* translators: %s: file type such as PDF */
			'description' => sprintf( __( '%s ファイル', 'wp-neco' ), $kind ),
			'image'       => '',
			'siteName'    => (string) wp_parse_url( $url, PHP_URL_HOST ),
			'fileType'    => $kind,
		);
	}

	/**
	 * The page as UTF-8: the charset from the Content-Type header or the page's own
	 * <meta charset> / http-equiv tag; without one, a guess among UTF-8, Shift_JIS and EUC-JP.
	 *
	 * @param string $body         Response body.
	 * @param string $content_type Content-Type header.
	 */
	public static function to_utf8( string $body, string $content_type = '' ): string {
		$charset = '';
		if ( preg_match( '~charset\s*=\s*["\']?([a-z0-9_.:-]+)~i', $content_type, $m ) ) {
			$charset = $m[1];
		} elseif ( preg_match( '~<meta[^>]+charset\s*=\s*["\']?([a-z0-9_.:-]+)~i', substr( $body, 0, 4096 ), $m ) ) {
			$charset = $m[1];
		}
		$charset = strtolower( $charset );
		$names   = array(
			'shift_jis'   => 'SJIS-win',
			'shift-jis'   => 'SJIS-win',
			'sjis'        => 'SJIS-win',
			'x-sjis'      => 'SJIS-win',
			'windows-31j' => 'SJIS-win',
			'cp932'       => 'SJIS-win',
			'ms932'       => 'SJIS-win',
			'euc-jp'      => 'eucJP-win',
			'x-euc-jp'    => 'eucJP-win',
			'eucjp'       => 'eucJP-win',
			'iso-2022-jp' => 'ISO-2022-JP-MS',
		);
		if ( isset( $names[ $charset ] ) ) {
			return (string) mb_convert_encoding( $body, 'UTF-8', $names[ $charset ] );
		}
		if ( ( '' === $charset || 'utf-8' === $charset || 'utf8' === $charset ) && mb_check_encoding( $body, 'UTF-8' ) ) {
			return $body;
		}
		if ( '' === $charset ) {
			$guess = mb_detect_encoding( $body, array( 'UTF-8', 'SJIS-win', 'eucJP-win' ), true );
			if ( is_string( $guess ) && 'UTF-8' !== $guess ) {
				return (string) mb_convert_encoding( $body, 'UTF-8', $guess );
			}
		}
		// Unknown or mislabelled: drop the bytes that are not UTF-8.
		return (string) mb_convert_encoding( $body, 'UTF-8', 'UTF-8' );
	}

	/**
	 * Extract link card metadata from an HTML document. Open Graph first, then Twitter cards,
	 * then the plain description and <title>.
	 *
	 * @param string $html Rendered HTML.
	 * @return array{title:string,description:string,image:string,siteName:string}
	 */
	public static function parse_meta( string $html ): array {
		$found     = array();
		$processor = new \WP_HTML_Tag_Processor( $html );
		while ( $processor->next_tag( array( 'tag_name' => 'META' ) ) ) {
			$key     = strtolower( (string) ( $processor->get_attribute( 'property' ) ?? $processor->get_attribute( 'name' ) ?? '' ) );
			$content = $processor->get_attribute( 'content' );
			if ( '' !== $key && is_string( $content ) && '' !== trim( $content ) && ! isset( $found[ $key ] ) ) {
				$found[ $key ] = $content;
			}
		}
		$pick = static function ( array $keys ) use ( $found ): string {
			foreach ( $keys as $key ) {
				if ( isset( $found[ $key ] ) ) {
					return (string) $found[ $key ];
				}
			}
			return '';
		};
		$out = array(
			'title'       => $pick( array( 'og:title', 'twitter:title' ) ),
			'description' => $pick( array( 'og:description', 'twitter:description', 'description' ) ),
			'image'       => $pick( array( 'og:image', 'og:image:secure_url', 'twitter:image', 'twitter:image:src' ) ),
			'siteName'    => $pick( array( 'og:site_name', 'application-name' ) ),
		);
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
	 * @param string $url    URL to process.
	 * @param string $reason Why no card could be made (shown in the editor).
	 * @return array<string,mixed>
	 */
	private static function link( string $url, string $reason = '' ): array {
		return array(
			'kind'   => 'link',
			'url'    => esc_url_raw( $url ),
			'title'  => '',
			'reason' => $reason,
		);
	}
}
