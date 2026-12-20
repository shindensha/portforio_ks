<?php
/**
 * 目次 (neco/toc): the list is built from the headings of the rendered page content, so it
 * always matches the page. The block prints a marker that is replaced here; with 「自動で入れる」
 * the list is placed before the first heading of posts that have enough headings. Headings get
 * an id (existing ids are kept) and a scroll margin so a fixed header does not cover them.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Core\Settings\Store;

defined( 'ABSPATH' ) || exit;

/**
 * Table of contents.
 */
final class Toc {

	public const OPTION = 'neco_toc';
	public const MARKER = '<!--neco-toc-list-->';
	public const PAGE   = 'wp-neco-toc';

	/** Headings with this class (or the classes in the settings) are left out. */
	public const EXCLUDE_CLASS = 'neco-toc-exclude';

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'the_content', array( self::class, 'filter' ), 20 );
		if ( is_admin() ) {
			add_action( 'admin_menu', array( self::class, 'menu' ), 46 );
			add_action( 'admin_post_neco_toc', array( self::class, 'save' ) );
		}
	}

	/**
	 * Settings with defaults.
	 *
	 * @return array{auto:bool,postTypes:string[],min:int,maxLevel:int,title:string,collapsible:bool,open:bool,numbered:bool,offset:int,exclude:string,more:int}
	 */
	public static function settings(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean settings.
	 *
	 * @param array<string,mixed> $raw Raw.
	 * @return array{auto:bool,postTypes:string[],min:int,maxLevel:int,title:string,collapsible:bool,open:bool,numbered:bool,offset:int,exclude:string,more:int}
	 */
	public static function clean( array $raw ): array {
		$title   = trim( sanitize_text_field( (string) ( $raw['title'] ?? '' ) ) );
		$classes = preg_split( '/[\s,]+/', (string) ( $raw['exclude'] ?? '' ) );
		$exclude = implode( ' ', array_unique( array_filter( array_map( 'sanitize_html_class', is_array( $classes ) ? $classes : array() ) ) ) );
		return array(
			'auto'        => ! empty( $raw['auto'] ),
			'postTypes'   => isset( $raw['postTypes'] ) ? array_values( array_map( 'sanitize_key', (array) $raw['postTypes'] ) ) : array( 'post' ),
			'min'         => max( 1, min( 20, (int) ( $raw['min'] ?? 3 ) ) ),
			'maxLevel'    => max( 2, min( 6, (int) ( $raw['maxLevel'] ?? 3 ) ) ),
			'title'       => '' !== $title ? mb_substr( $title, 0, 60 ) : __( '目次', 'wp-neco' ),
			'collapsible' => array_key_exists( 'collapsible', $raw ) ? (bool) $raw['collapsible'] : true,
			'open'        => array_key_exists( 'open', $raw ) ? (bool) $raw['open'] : true,
			'numbered'    => ! empty( $raw['numbered'] ),
			'offset'      => max( 0, min( 400, (int) ( $raw['offset'] ?? 80 ) ) ),
			'exclude'     => $exclude,
			'more'        => max( 0, min( 30, (int) ( $raw['more'] ?? 0 ) ) ),
		);
	}

	/**
	 * Headings of the content (h2 … hN), with ids added where missing.
	 *
	 * @param string   $content   HTML.
	 * @param int      $max_level Deepest level listed.
	 * @param string[] $exclude   Classes that leave a heading out.
	 * @return array{0:string,1:array<int,array{level:int,id:string,text:string}>} Content with ids, headings.
	 */
	public static function headings( string $content, int $max_level, array $exclude ): array {
		$items = array();
		$used  = array();
		if ( preg_match_all( '/\sid=(["\'])([^"\']+)\1/', $content, $ids ) ) {
			$used = array_fill_keys( $ids[2], true );
		}
		$count   = 0;
		$exclude = array_merge( array( self::EXCLUDE_CLASS ), $exclude );
		$content = (string) preg_replace_callback(
			'/<h([2-6])(\s[^>]*)?>(.*?)<\/h\1>/is',
			static function ( array $m ) use ( &$items, &$used, &$count, $max_level, $exclude ): string {
				$level = (int) $m[1];
				$attrs = (string) ( $m[2] ?? '' );
				if ( $level > $max_level ) {
					return $m[0];
				}
				$classes = preg_match( '/\sclass=(["\'])([^"\']*)\1/i', $attrs, $c ) ? preg_split( '/\s+/', trim( $c[2] ) ) : array();
				if ( array_intersect( $exclude, (array) $classes ) ) {
					return $m[0];
				}
				$text = trim( (string) preg_replace( '/\s+/u', ' ', html_entity_decode( wp_strip_all_tags( $m[3] ), ENT_QUOTES, 'UTF-8' ) ) );
				if ( '' === $text ) {
					return $m[0];
				}
				if ( preg_match( '/\sid=(["\'])([^"\']+)\1/i', $attrs, $found ) ) {
					$id = $found[2];
				} else {
					do {
						$id = 'toc-' . ( ++$count );
					} while ( isset( $used[ $id ] ) );
					$used[ $id ] = true;
					$attrs      .= ' id="' . esc_attr( $id ) . '"';
				}
				$items[] = array(
					'level' => $level,
					'id'    => $id,
					'text'  => $text,
				);
				return '<h' . $level . $attrs . '>' . $m[3] . '</h' . $level . '>';
			},
			$content
		);
		return array( $content, $items );
	}

	/**
	 * Nested list of the headings. With $more, only the first $more top-level items show
	 * at first; a 「すべて表示」 button shows the rest.
	 *
	 * @param array<int,array{level:int,id:string,text:string}> $items Headings.
	 * @param int                                               $more  Top-level items shown at first (0: all).
	 */
	public static function list_html( array $items, int $more = 0 ): string {
		$html  = '';
		$stack = array();
		$top   = 0;
		foreach ( $items as $item ) {
			$level = $item['level'];
			if ( ! $stack ) {
				$html   .= '<ol class="neco-toc__list">';
				$stack[] = $level;
			} elseif ( $level > end( $stack ) ) {
				$html   .= '<ol class="neco-toc__sub">';
				$stack[] = $level;
			} else {
				while ( count( $stack ) > 1 && $level < end( $stack ) ) {
					$html .= '</li></ol>';
					array_pop( $stack );
				}
				$html .= '</li>';
			}
			$over = false;
			if ( 1 === count( $stack ) ) {
				++$top;
				$over = $more > 0 && $top > $more;
			}
			$html .= '<li class="neco-toc__item is-level-' . $level . ( $over ? ' is-more' : '' ) . '"><a href="#' . esc_attr( rawurlencode( $item['id'] ) ) . '">' . esc_html( $item['text'] ) . '</a>';
		}
		while ( $stack ) {
			$html .= '</li></ol>';
			array_pop( $stack );
		}
		if ( $more > 0 && $top > $more ) {
			/* translators: %d: number of items */
			$html .= '<button type="button" class="neco-toc__more" aria-expanded="false" data-neco-toc-more>' . esc_html( sprintf( __( 'すべて表示（全 %d 項目）', 'wp-neco' ), $top ) ) . '</button>';
			self::more_script();
		}
		return $html;
	}

	/**
	 * The script of the 「すべて表示」 button (printed once, in the footer).
	 */
	private static function more_script(): void {
		static $done = false;
		if ( $done || ! function_exists( 'add_action' ) ) {
			return;
		}
		$done = true;
		add_action(
			'wp_footer',
			static function (): void {
				wp_print_inline_script_tag( 'document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-neco-toc-more]");if(!b){return;}var n=b.closest(".wp-block-neco-toc");if(n){n.classList.add("is-expanded");}b.setAttribute("aria-expanded","true");b.hidden=true;var f=n&&n.querySelector(".neco-toc__list > .is-more a");if(f){f.focus();}});', array( 'id' => 'neco-toc-more' ) );
			}
		);
	}

	/**
	 * Inner markup of a table of contents (title + list), the list replaced later.
	 *
	 * @param string $title       Title.
	 * @param bool   $collapsible Can be closed.
	 * @param bool   $open        Open at first.
	 * @param string $list        List HTML (or the marker).
	 */
	public static function inner( string $title, bool $collapsible, bool $open, string $list ): string {
		if ( $collapsible ) {
			return '<details class="neco-toc__details"' . ( $open ? ' open' : '' ) . '><summary class="neco-toc__title">' . esc_html( $title ) . '</summary><div class="neco-toc__body">' . $list . '</div></details>';
		}
		return ( '' !== $title ? '<p class="neco-toc__title">' . esc_html( $title ) . '</p>' : '' ) . '<div class="neco-toc__body">' . $list . '</div>';
	}

	/**
	 * Fill the block's list, or insert the list automatically (the_content, after blocks render).
	 *
	 * @param string $content Content.
	 */
	public static function filter( $content ): string {
		$content = (string) $content;
		if ( doing_filter( 'get_the_excerpt' ) || is_feed() ) {
			return str_contains( $content, self::MARKER ) ? self::remove_blocks( $content ) : $content;
		}
		$settings = self::settings();
		$exclude  = '' !== $settings['exclude'] ? explode( ' ', $settings['exclude'] ) : array();
		if ( str_contains( $content, self::MARKER ) ) {
			return self::fill( $content, $exclude );
		}
		if ( ! self::auto_applies( $settings ) ) {
			return $content;
		}
		[ $with_ids, $items ] = self::headings( $content, $settings['maxLevel'], $exclude );
		if ( count( $items ) < $settings['min'] ) {
			return $content;
		}
		$box = '<nav class="wp-block-neco-toc is-auto' . ( $settings['numbered'] ? ' is-numbered' : '' ) . '" aria-label="' . esc_attr( $settings['title'] ) . '">' . self::inner( $settings['title'], $settings['collapsible'], $settings['open'], self::list_html( $items, $settings['more'] ) ) . '</nav>';
		self::use_style( $settings['offset'] );
		$first = $items[0]['id'];
		$at    = preg_match( '/<h[2-6][^>]*\sid=(["\'])' . preg_quote( $first, '/' ) . '\1/i', $with_ids, $m, PREG_OFFSET_CAPTURE ) ? $m[0][1] : 0;
		return substr( $with_ids, 0, $at ) . $box . substr( $with_ids, $at );
	}

	/**
	 * Replace each block marker with the list (each block keeps its own depth).
	 *
	 * @param string   $content Content.
	 * @param string[] $exclude Excluded classes.
	 */
	private static function fill( string $content, array $exclude ): string {
		$settings = self::settings();
		self::use_style( $settings['offset'] );
		$max = 2;
		if ( preg_match_all( '/data-neco-toc-level="([2-6])"/', $content, $levels ) ) {
			$max = max( array_map( 'intval', $levels[1] ) );
		}
		[ $content, $items ] = self::headings( $content, $max, $exclude );
		$more                = $settings['more'];
		return (string) preg_replace_callback(
			'/(<nav\b[^>]*data-neco-toc-level="([2-6])"[^>]*>)(.*?)' . preg_quote( self::MARKER, '/' ) . '(.*?<\/nav>)/s',
			static function ( array $m ) use ( $items, $more ): string {
				$own = array_values( array_filter( $items, static fn( array $item ): bool => $item['level'] <= (int) $m[2] ) );
				if ( ! $own ) {
					return '';
				}
				return $m[1] . $m[3] . self::list_html( $own, $more ) . $m[4];
			},
			$content
		);
	}

	/**
	 * Remove table-of-contents blocks (excerpts and feeds).
	 *
	 * @param string $content Content.
	 */
	private static function remove_blocks( string $content ): string {
		return (string) preg_replace( '/<nav\b[^>]*data-neco-toc-level="[2-6]"[^>]*>.*?' . preg_quote( self::MARKER, '/' ) . '.*?<\/nav>/s', '', $content );
	}

	/**
	 * Whether the automatic table of contents applies to the current content.
	 *
	 * @param array<string,mixed> $settings Settings.
	 */
	public static function auto_applies( array $settings ): bool {
		if ( ! $settings['auto'] || ! is_singular( $settings['postTypes'] ) || is_front_page() ) {
			return false;
		}
		$id = (int) get_the_ID();
		if ( ! $id || get_queried_object_id() !== $id || post_password_required( $id ) ) {
			return false;
		}
		$meta = get_post_meta( $id, Store::PAGE_META, true );
		return ! ( is_array( $meta ) && ! empty( $meta['toc']['off'] ) );
	}

	/**
	 * The block stylesheet (also for the automatic list) and the scroll offset.
	 *
	 * @param int $offset Pixels kept above a heading after jumping.
	 */
	private static function use_style( int $offset ): void {
		static $done = false;
		if ( $done ) {
			return;
		}
		$done   = true;
		$handle = function_exists( 'generate_block_asset_handle' ) ? generate_block_asset_handle( 'neco/toc', 'style' ) : 'neco-toc-style';
		if ( wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
			wp_add_inline_style( $handle, ':root{--neco-toc-offset:' . (int) $offset . 'px}' );
		}
	}

	/**
	 * Menu.
	 */
	public static function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( '目次', 'wp-neco' ), __( '目次', 'wp-neco' ), 'neco_manage_settings', self::PAGE, array( self::class, 'render' ) );
	}

	/**
	 * Save.
	 */
	public static function save(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_toc' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$raw = array(
			'auto'        => ! empty( $_POST['auto'] ),
			'postTypes'   => isset( $_POST['postTypes'] ) ? array_map( 'sanitize_key', (array) wp_unslash( $_POST['postTypes'] ) ) : array(),
			'min'         => isset( $_POST['min'] ) ? absint( $_POST['min'] ) : 3,
			'maxLevel'    => isset( $_POST['maxLevel'] ) ? absint( $_POST['maxLevel'] ) : 3,
			'title'       => isset( $_POST['title'] ) ? sanitize_text_field( wp_unslash( $_POST['title'] ) ) : '',
			'collapsible' => ! empty( $_POST['collapsible'] ),
			'open'        => ! empty( $_POST['open'] ),
			'numbered'    => ! empty( $_POST['numbered'] ),
			'offset'      => isset( $_POST['offset'] ) ? absint( $_POST['offset'] ) : 80,
			'exclude'     => isset( $_POST['exclude'] ) ? sanitize_text_field( wp_unslash( $_POST['exclude'] ) ) : '',
			'more'        => isset( $_POST['more'] ) ? absint( $_POST['more'] ) : 0,
		);
		// phpcs:enable
		update_option( self::OPTION, self::clean( $raw ), true );
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1' ) );
		exit;
	}

	/**
	 * Render the settings screen.
	 */
	public static function render(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		$s     = self::settings();
		$check = static fn( string $name, bool $on, string $label ): string => '<label><input type="checkbox" name="' . esc_attr( $name ) . '" value="1"' . checked( $on, true, false ) . '> ' . esc_html( $label ) . '</label>';
		echo '<div class="wrap"><h1>' . esc_html__( '目次', 'wp-neco' ) . '</h1>';
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( '目次は、ブロック「WP-NECO 目次」を置いた場所に表示されます。「自動で入れる」をオンにすると、ブロックを置いていない記事にも、最初の見出しの前に自動で入ります（記事のデータは書き換えません）。ページごとに「目次を自動で入れない」も選べます（編集画面の右側「目次（WP-NECO）」）。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_toc' );
		echo '<input type="hidden" name="action" value="neco_toc"><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '自動で入れる', 'wp-neco' ) . '</th><td>' . $check( 'auto', $s['auto'], __( '見出しのある記事に目次を自動で入れる', 'wp-neco' ) ) . '<p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.
		foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
			if ( 'attachment' === $type->name ) {
				continue;
			}
			echo '<label style="margin-right:1em"><input type="checkbox" name="postTypes[]" value="' . esc_attr( $type->name ) . '"' . checked( in_array( $type->name, $s['postTypes'], true ), true, false ) . '> ' . esc_html( $type->label ) . '</label>';
		}
		echo '</p><p><label>' . esc_html__( '見出しが', 'wp-neco' ) . ' <input type="number" name="min" min="1" max="20" value="' . esc_attr( (string) $s['min'] ) . '"> ' . esc_html__( '個以上あるときだけ', 'wp-neco' ) . '</label></p></td></tr>';
		echo '<tr><th><label for="neco-toc-title">' . esc_html__( 'タイトル', 'wp-neco' ) . '</label></th><td><input id="neco-toc-title" name="title" class="regular-text" value="' . esc_attr( $s['title'] ) . '"></td></tr>';
		echo '<tr><th>' . esc_html__( '表示する見出し', 'wp-neco' ) . '</th><td><select name="maxLevel">';
		foreach ( array( 2, 3, 4, 5, 6 ) as $level ) {
			/* translators: %d: heading level */
			echo '<option value="' . esc_attr( (string) $level ) . '"' . selected( $s['maxLevel'], $level, false ) . '>' . esc_html( 2 === $level ? __( 'H2 だけ', 'wp-neco' ) : sprintf( __( 'H2 〜 H%d', 'wp-neco' ), $level ) ) . '</option>';
		}
		echo '</select></td></tr>';
		echo '<tr><th>' . esc_html__( '見た目', 'wp-neco' ) . '</th><td>' . $check( 'collapsible', $s['collapsible'], __( '開閉できるようにする', 'wp-neco' ) ) . '<br>' . $check( 'open', $s['open'], __( '最初は開いておく', 'wp-neco' ) ) . '<br>' . $check( 'numbered', $s['numbered'], __( '番号を付ける（1. 1-1. …）', 'wp-neco' ) ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.
		echo '<tr><th><label for="neco-toc-more">' . esc_html__( '長い目次の省略', 'wp-neco' ) . '</label></th><td><label>' . esc_html__( '大見出し（いちばん上の段）を最初は', 'wp-neco' ) . ' <input id="neco-toc-more" type="number" name="more" min="0" max="30" value="' . esc_attr( (string) $s['more'] ) . '" style="width:5em"> ' . esc_html__( '個まで表示する', 'wp-neco' ) . '</label><p class="description">' . esc_html__( '残りは「すべて表示」のボタンで開きます。0 のときは省略しません。ブロック「WP-NECO 目次」にも使われます。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-toc-offset">' . esc_html__( '移動したときの上の余白', 'wp-neco' ) . '</label></th><td><input id="neco-toc-offset" type="number" name="offset" min="0" max="400" value="' . esc_attr( (string) $s['offset'] ) . '"> px<p class="description">' . esc_html__( '目次から見出しへ移動したとき、固定ヘッダーに隠れないよう、この分だけ上をあけます。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-toc-exclude">' . esc_html__( '除外するクラス', 'wp-neco' ) . '</label></th><td><input id="neco-toc-exclude" name="exclude" class="regular-text code" value="' . esc_attr( $s['exclude'] ) . '"><p class="description">' . esc_html__( 'このクラスが付いた見出しは目次に載せません（スペース区切りで複数可）。「neco-toc-exclude」はいつでも使えます。見出しブロックの「高度な設定 → 追加 CSS クラス」に入れてください。', 'wp-neco' ) . '</p></td></tr>';
		echo '</tbody></table>';
		submit_button();
		echo '</form></div>';
	}
}
