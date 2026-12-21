<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of the link card lookup of 「WP-NECO 埋め込み」:
 * pages in Shift_JIS / EUC-JP, file cards (PDF …) and the order of the page's meta tags.
 * php tests/php-standalone/link-card.php
 *
 * WP_HTML_Tag_Processor is replaced by a small stand-in that walks <meta> tags.
 */

namespace WPNeco\Core\Rest {
	/** Stand-in for the REST base class (only what the class definition needs). */
	abstract class BaseController {
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'DAY_IN_SECONDS', 86400 );
	define( 'HOUR_IN_SECONDS', 3600 );
	define( 'KB_IN_BYTES', 1024 );
	require __DIR__ . '/wp-stubs.php';
	require __DIR__ . '/../../plugin/src/Modules/Blocks/EmbedController.php';

	/** Walks <meta> tags (enough for parse_meta()). */
	final class WP_HTML_Tag_Processor {
		private array $tags = array();
		private int $at     = -1;
		public function __construct( string $html ) {
			preg_match_all( '~<meta\s([^>]*)>~i', $html, $m );
			foreach ( $m[1] as $attrs ) {
				preg_match_all( '~([a-z:-]+)\s*=\s*"([^"]*)"~i', $attrs, $a, PREG_SET_ORDER );
				$tag = array();
				foreach ( $a as $pair ) {
					$tag[ strtolower( $pair[1] ) ] = html_entity_decode( $pair[2], ENT_QUOTES, 'UTF-8' );
				}
				$this->tags[] = $tag;
			}
		}
		public function next_tag( $q = null ): bool {
			return isset( $this->tags[ ++$this->at ] );
		}
		public function get_attribute( string $name ) {
			return $this->tags[ $this->at ][ $name ] ?? null;
		}
	}
	function wp_parse_url( $url, $component = -1 ) {
		return parse_url( $url, $component );
	}

	use WPNeco\Modules\Blocks\EmbedController as E;

	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}

	/* ---------- character sets ---------- */
	$utf8 = '<html><head><meta charset="Shift_JIS"><title>猫のしっぽ｜ねこ通信</title><meta property="og:description" content="①～⑩の髙橋さん"></head></html>';
	$sjis = mb_convert_encoding( $utf8, 'SJIS-win', 'UTF-8' );
	check( 'Shift_JIS page (meta charset) read as UTF-8', str_contains( E::to_utf8( $sjis, 'text/html' ), '猫のしっぽ｜ねこ通信' ) && str_contains( E::to_utf8( $sjis, 'text/html' ), '①～⑩の髙橋さん' ) );
	$meta = E::parse_meta( E::to_utf8( $sjis, 'text/html' ) );
	check( 'Shift_JIS page gives a card', '猫のしっぽ｜ねこ通信' === $meta['title'] && '①～⑩の髙橋さん' === $meta['description'], json_encode( $meta, JSON_UNESCAPED_UNICODE ) );
	$euc_src = '<html><head><title>天気予報・東京</title></head></html>';
	$euc     = mb_convert_encoding( $euc_src, 'eucJP-win', 'UTF-8' );
	check( 'EUC-JP page (charset in the header)', '天気予報・東京' === E::parse_meta( E::to_utf8( $euc, 'text/html; charset=EUC-JP' ) )['title'] );
	check( 'EUC-JP page without a charset (guessed)', str_contains( E::to_utf8( mb_convert_encoding( '<title>北海道の旅行記と写真</title>', 'eucJP-win', 'UTF-8' ), 'text/html' ), '北海道の旅行記と写真' ) );
	check( 'Shift_JIS without a charset (guessed)', str_contains( E::to_utf8( mb_convert_encoding( '<title>日本語のページです</title>', 'SJIS-win', 'UTF-8' ), 'text/html' ), '日本語のページです' ) );
	check( 'http-equiv charset', str_contains( E::to_utf8( mb_convert_encoding( '<meta http-equiv="Content-Type" content="text/html; charset=shift_jis"><title>お知らせ</title>', 'SJIS-win', 'UTF-8' ) ), 'お知らせ' ) );
	check( 'UTF-8 page untouched', '<title>こんにちは</title>' === E::to_utf8( '<title>こんにちは</title>', 'text/html; charset=UTF-8' ) );
	check( 'broken bytes in a UTF-8 page dropped', mb_check_encoding( E::to_utf8( "<title>ok\xff\xfe</title>", 'text/html; charset=utf-8' ), 'UTF-8' ) );

	/* ---------- meta tags ---------- */
	$m = E::parse_meta( '<meta name="description" content="普通の説明"><meta name="twitter:title" content="Twitter のタイトル"><meta property="og:description" content="OG の説明"><title>title タグ</title><meta name="twitter:image" content="https://cdn.example.jp/t.jpg">' );
	check( 'Open Graph first, then Twitter, then description / <title>', 'Twitter のタイトル' === $m['title'] && 'OG の説明' === $m['description'] && 'https://cdn.example.jp/t.jpg' === $m['image'], json_encode( $m, JSON_UNESCAPED_UNICODE ) );
	$m = E::parse_meta( '<meta property="og:title" content=""><title>空の OG は飛ばす</title><meta property="og:image" content="http://insecure.example/a.jpg">' );
	check( 'empty tags skipped, http images dropped', '空の OG は飛ばす' === $m['title'] && '' === $m['image'] );

	/* ---------- files ---------- */
	$f = E::file_card( 'https://www.city.example.lg.jp/files/2026/%E6%A1%88%E5%86%85.pdf' );
	check( 'PDF by extension: name, type, site', is_array( $f ) && 'card' === $f['kind'] && '案内.pdf' === $f['title'] && 'PDF' === $f['fileType'] && 'PDF ファイル' === $f['description'] && 'www.city.example.lg.jp' === $f['siteName'], json_encode( $f, JSON_UNESCAPED_UNICODE ) );
	check( 'Excel / Word by extension', 'Excel' === E::file_card( 'https://example.jp/a/b.XLSX?x=1' )['fileType'] && 'Word' === E::file_card( 'https://example.jp/a.docx' )['fileType'] );
	check( 'PDF by Content-Type', 'PDF' === ( E::file_card( 'https://example.jp/download?id=3', 'application/pdf' )['fileType'] ?? '' ) );
	check( 'not a file', null === E::file_card( 'https://example.jp/post/' ) && null === E::file_card( 'https://example.jp/a.png', 'image/png' ) );

	echo $failures ? "\n$failures FAILED\n" : "\nall link card checks passed\n";
	exit( $failures ? 1 : 0 );
}
