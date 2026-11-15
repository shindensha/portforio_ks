<?php
/**
 * Site-wide motion (design §7.2.8): F03 custom cursor, F04 loading screen and page
 * transitions. "WP-NECO → 動きの設定" (`neco_manage_settings`).
 *
 * - Cursor: only with a fine pointer that can hover; the system cursor stays (or comes back) on
 *   links, buttons and text fields so their cues are kept; touch and keyboard are unaffected.
 * - Loading: optional; logo, spinner or bar without a percentage. It is removed when the page is
 *   ready, on error or after the time limit (1.5 s by default), whichever comes first, and never
 *   blocks focus or the pointer. Omitted with reduced motion.
 * - Page transitions: cross-document View Transitions (fade / slide); browsers without support
 *   navigate normally. Off with reduced motion.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Core\Security\Sanitizer;

defined( 'ABSPATH' ) || exit;

/**
 * Site motion settings and output.
 */
final class SiteMotion {

	public const OPTION = 'neco_motion_site';
	public const PAGE   = 'wp-neco-motion';
	public const ACTION = 'neco_motion_site';

	/**
	 * Module URL (for the cursor script).
	 *
	 * @var string
	 */
	private string $url;

	/**
	 * Constructor.
	 *
	 * @param string $url Module URL.
	 */
	public function __construct( string $url ) {
		$this->url = $url;
	}

	/**
	 * Attach hooks.
	 */
	public function hooks(): void {
		if ( is_admin() ) {
			add_action( 'admin_menu', array( $this, 'menu' ), 25 );
			add_action( 'admin_post_' . self::ACTION, array( $this, 'save' ) );
			return;
		}
		add_action( 'wp_head', array( $this, 'head' ), 30 );
		add_action( 'wp_body_open', array( $this, 'loader' ), 1 );
		add_action( 'wp_enqueue_scripts', array( $this, 'cursor' ) );
	}

	/**
	 * Settings with defaults.
	 *
	 * @return array{cursor:string,cursorColor:string,cursorSize:int,hideSystem:bool,loader:string,loaderColor:string,loaderBg:string,loaderMax:int,loaderOnce:bool,transition:string}
	 */
	public static function settings(): array {
		$raw = get_option( self::OPTION, array() );
		$raw = is_array( $raw ) ? $raw : array();
		return array(
			'cursor'      => Sanitizer::enum( $raw['cursor'] ?? 'off', array( 'off', 'dot', 'ring', 'dot-ring', 'blend' ) ) ?? 'off',
			'cursorColor' => Sanitizer::color( $raw['cursorColor'] ?? '' ) ?? 'var(--wp--preset--color--accent-1, #0f6b5c)',
			'cursorSize'  => (int) ( Sanitizer::number(
				$raw['cursorSize'] ?? 32,
				array(
					'min'     => 8,
					'max'     => 120,
					'integer' => true,
				)
			) ?? 32 ),
			'hideSystem'  => ! empty( $raw['hideSystem'] ),
			'loader'      => Sanitizer::enum( $raw['loader'] ?? 'off', array( 'off', 'logo', 'spinner', 'bar', 'dots', 'ring', 'gradient' ) ) ?? 'off',
			'loaderColor' => Sanitizer::color( $raw['loaderColor'] ?? '' ) ?? 'var(--wp--preset--color--accent-1, #0f6b5c)',
			'loaderBg'    => Sanitizer::color( $raw['loaderBg'] ?? '' ) ?? 'var(--wp--preset--color--base, #fff)',
			'loaderMax'   => (int) ( Sanitizer::number(
				$raw['loaderMax'] ?? 1500,
				array(
					'min'     => 300,
					'max'     => 5000,
					'integer' => true,
				)
			) ?? 1500 ),
			'loaderOnce'  => ! isset( $raw['loaderOnce'] ) || ! empty( $raw['loaderOnce'] ),
			'transition'  => Sanitizer::enum( $raw['transition'] ?? 'off', array_merge( array( 'off' ), array_keys( self::TRANSITIONS ) ) ) ?? 'off',
		);
	}

	/**
	 * Page transitions: label, the old page leaving and the new page coming in (keyframes), and
	 * the two durations in ms. Cross-document View Transitions animate snapshots of the pages,
	 * so these never touch the page's own layout.
	 */
	public const TRANSITIONS = array(
		'fade'        => array( 'フェード', 'to{opacity:0}', 'from{opacity:0}', 280, 360 ),
		'slide'       => array( '少しスライド（上へ）', 'to{opacity:0;transform:translateY(-24px)}', 'from{opacity:0;transform:translateY(24px)}', 280, 360 ),
		'zoom'        => array( '少しズーム', 'to{opacity:0;transform:scale(.98)}', 'from{opacity:0;transform:scale(1.02)}', 280, 360 ),
		'slide-left'  => array( '横に流れる', 'to{opacity:0;transform:translateX(-60px)}', 'from{opacity:0;transform:translateX(60px)}', 300, 420 ),
		'push'        => array( '押し出す（横）', 'to{transform:translateX(-100%)}', 'from{transform:translateX(100%)}', 520, 520 ),
		'cover-up'    => array( '下から重なる', 'to{opacity:.6;transform:scale(.96)}', 'from{transform:translateY(100%)}', 560, 560 ),
		'zoom-out'    => array( '奥へ遠ざかる', 'to{opacity:0;transform:scale(.88)}', 'from{opacity:0;transform:scale(1.08)}', 380, 460 ),
		'blur'        => array( 'ぼかして切り替え', 'to{opacity:0;filter:blur(12px)}', 'from{opacity:0;filter:blur(12px)}', 340, 420 ),
		'wipe'        => array( 'ワイプ（左から）', 'to{opacity:1}', 'from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}', 600, 600 ),
		'circle'      => array( '円が広がる', 'to{opacity:1}', 'from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(75% at 50% 50%)}', 650, 650 ),
		'flip'        => array( 'くるっと回る（3D）', 'to{opacity:0;transform:perspective(1400px) rotateY(-70deg)}', 'from{opacity:0;transform:perspective(1400px) rotateY(70deg)}', 360, 440 ),
		'curtain'     => array( 'カーテン（上から下りる）', 'to{opacity:1}', 'from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}', 620, 620 ),
	);

	/**
	 * CSS of a page transition.
	 *
	 * @param string $name Transition.
	 */
	public static function transition_css( string $name ): string {
		[ , $out, $in, $out_ms, $in_ms ] = self::TRANSITIONS[ $name ];
		// Effects that reveal the new page over the old one keep the old one still underneath.
		$over = str_contains( $in, 'clip-path' ) || in_array( $name, array( 'cover-up' ), true );
		return '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}'
			. '@keyframes neco-vt-out{' . $out . '}@keyframes neco-vt-in{' . $in . '}'
			. '::view-transition-old(root){animation:neco-vt-out ' . $out_ms . 'ms cubic-bezier(.33,1,.68,1) both}'
			. '::view-transition-new(root){animation:neco-vt-in ' . $in_ms . 'ms cubic-bezier(.33,1,.68,1) both' . ( $over ? ';z-index:1' : '' ) . '}'
			. ( 'flip' === $name ? '::view-transition-group(root){animation-duration:' . ( $out_ms + $in_ms ) . 'ms}::view-transition-new(root){animation-delay:' . (int) ( $out_ms * 0.6 ) . 'ms}' : '' )
			. '}';
	}

	/**
	 * CSS for the cursor, loading screen and transitions.
	 */
	public function head(): void {
		$s   = self::settings();
		$css = '';
		if ( 'off' !== $s['transition'] && isset( self::TRANSITIONS[ $s['transition'] ] ) ) {
			$css .= self::transition_css( $s['transition'] );
		}
		if ( 'off' !== $s['loader'] ) {
			$css .= '.neco-loader{position:fixed;inset:0;z-index:99999;display:none;place-items:center;background:' . $s['loaderBg'] . ';pointer-events:none;transition:opacity .35s ease,visibility .35s}'
				. '.neco-loader.is-done{opacity:0;visibility:hidden}'
				. '.neco-loader__spinner{width:42px;height:42px;border:3px solid color-mix(in srgb,' . $s['loaderColor'] . ' 25%,transparent);border-top-color:' . $s['loaderColor'] . ';border-radius:50%;animation:neco-spin .8s linear infinite}'
				. '.neco-loader__bar{position:absolute;top:0;left:0;height:3px;width:100%;background:' . $s['loaderColor'] . ';transform-origin:left;animation:neco-bar 1.2s ease-in-out infinite}'
				. '.neco-loader__logo{max-width:min(40vw,200px);max-height:30vh;animation:neco-pulse 1.4s ease-in-out infinite}'
				// Dots, dual ring and conic gradient: adapted from the MIT-licensed css-animation-creator skill
				// (onewave-ai/claude-skills, Copyright (c) 2025 OneWave AI); see docs/provenance.md.
				. '.neco-loader__dots{display:flex;gap:8px}.neco-loader__dots i{width:10px;height:10px;border-radius:50%;background:' . $s['loaderColor'] . ';animation:neco-dot 1.4s ease-in-out infinite both}.neco-loader__dots i:nth-child(1){animation-delay:-.32s}.neco-loader__dots i:nth-child(2){animation-delay:-.16s}'
				. '.neco-loader__ring{width:46px;height:46px;border-radius:50%;border:3px solid transparent;border-top-color:' . $s['loaderColor'] . ';border-bottom-color:' . $s['loaderColor'] . ';animation:neco-spin 1s cubic-bezier(.5,0,.5,1) infinite}'
				. '.neco-loader__gradient{width:46px;height:46px;border-radius:50%;background:conic-gradient(from 0deg,transparent,' . $s['loaderColor'] . ');-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));animation:neco-spin .9s linear infinite}'
				. '@keyframes neco-dot{0%,80%,100%{transform:scale(0);opacity:.5}40%{transform:scale(1);opacity:1}}'
				. '@keyframes neco-spin{to{transform:rotate(1turn)}}@keyframes neco-bar{0%{transform:scaleX(0)}60%{transform:scaleX(.8)}100%{transform:scaleX(1);opacity:0}}@keyframes neco-pulse{50%{opacity:.55}}'
				. '@media (prefers-reduced-motion:reduce){.neco-loader{display:none}}';
		}
		if ( 'off' !== $s['cursor'] ) {
			$size = $s['cursorSize'];
			$css .= '@media (hover:hover) and (pointer:fine){'
				. '.neco-cursor{position:fixed;top:0;left:0;z-index:100000;pointer-events:none;opacity:0;transition:opacity .2s ease}'
				. '.neco-cursor.is-on{opacity:1}'
				. '.neco-cursor__dot{position:fixed;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:' . $s['cursorColor'] . '}'
				. '.neco-cursor__ring{position:fixed;width:' . $size . 'px;height:' . $size . 'px;margin:-' . ( $size / 2 ) . 'px 0 0 -' . ( $size / 2 ) . 'px;border:2px solid ' . $s['cursorColor'] . ';border-radius:50%;transition:scale .2s ease,background-color .2s ease}'
				. '.neco-cursor.is-link .neco-cursor__ring{scale:1.6;background:color-mix(in srgb,' . $s['cursorColor'] . ' 15%,transparent)}'
				. '.neco-cursor.is-text{opacity:0}'
				. '.neco-cursor.is-blend .neco-cursor__ring{border:0;background:#fff;mix-blend-mode:difference}'
				. ( $s['hideSystem'] ? 'html.has-neco-cursor,html.has-neco-cursor body{cursor:none}html.has-neco-cursor :is(a,button,input,select,textarea,label,summary,[role=button],[contenteditable]){cursor:revert}' : '' )
				. '}';
		}
		if ( '' !== $css ) {
			printf( "<style id=\"neco-site-motion\">%s</style>\n", $css ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- values validated above.
		}
	}

	/**
	 * Loading screen markup and its small inline script (runs before the content).
	 */
	public function loader(): void {
		$s = self::settings();
		if ( 'off' === $s['loader'] ) {
			return;
		}
		$inner = '<span class="neco-loader__spinner"></span>';
		if ( 'dots' === $s['loader'] ) {
			$inner = '<span class="neco-loader__dots"><i></i><i></i><i></i></span>';
		} elseif ( 'ring' === $s['loader'] || 'gradient' === $s['loader'] ) {
			$inner = '<span class="neco-loader__' . $s['loader'] . '"></span>';
		} elseif ( 'bar' === $s['loader'] ) {
			$inner = '<span class="neco-loader__bar"></span>';
		} elseif ( 'logo' === $s['loader'] ) {
			$logo_id = (int) get_theme_mod( 'custom_logo' );
			$logo    = $logo_id ? wp_get_attachment_image_url( $logo_id, 'medium' ) : get_site_icon_url( 192 );
			if ( $logo ) {
				$inner = '<img class="neco-loader__logo" src="' . esc_url( $logo ) . '" alt="">';
			}
		}
		printf( '<div class="neco-loader" aria-hidden="true">%s</div>', $inner ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
		$script = sprintf(
			'(function(){var l=document.currentScript.previousElementSibling,o=%1$s,k="neco-loaded";if(!l)return;try{if(o&&sessionStorage.getItem(k)){l.remove();return}}catch(e){}var d=false;function done(){if(d)return;d=true;l.classList.add("is-done");try{sessionStorage.setItem(k,"1")}catch(e){}setTimeout(function(){l.remove()},400)}if(matchMedia("(prefers-reduced-motion: reduce)").matches){l.remove();return}document.addEventListener("DOMContentLoaded",done,{once:true});addEventListener("load",done,{once:true});addEventListener("error",done,{once:true});setTimeout(done,%2$d);l.style.display="grid"})();',
			$s['loaderOnce'] ? 'true' : 'false',
			$s['loaderMax']
		);
		wp_print_inline_script_tag( $script );
	}

	/**
	 * Cursor script (a small module, only when enabled).
	 */
	public function cursor(): void {
		$s = self::settings();
		if ( 'off' === $s['cursor'] ) {
			return;
		}
		wp_enqueue_script_module( 'neco-cursor', $this->url . 'assets/cursor.js', array(), NECO_VERSION );
		add_action(
			'wp_footer',
			static function () use ( $s ): void {
				printf(
					'<div class="neco-cursor%1$s" aria-hidden="true" data-mode="%2$s">%3$s</div>',
					'blend' === $s['cursor'] ? ' is-blend' : '',
					esc_attr( $s['cursor'] ),
					( in_array( $s['cursor'], array( 'dot', 'dot-ring' ), true ) ? '<span class="neco-cursor__dot"></span>' : '' ) . ( 'dot' !== $s['cursor'] ? '<span class="neco-cursor__ring"></span>' : '' )
				);
			}
		);
	}

	/**
	 * Menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( '動きの設定', 'wp-neco' ), __( '動きの設定', 'wp-neco' ), 'neco_manage_settings', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Save.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( self::ACTION );
		$text = static fn( string $key ): string => isset( $_POST[ $key ] ) ? sanitize_text_field( wp_unslash( $_POST[ $key ] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified above.
		update_option(
			self::OPTION,
			array(
				'cursor'      => $text( 'cursor' ),
				'cursorColor' => $text( 'cursorColor' ),
				'cursorSize'  => (int) $text( 'cursorSize' ),
				'hideSystem'  => '' !== $text( 'hideSystem' ),
				'loader'      => $text( 'loader' ),
				'loaderColor' => $text( 'loaderColor' ),
				'loaderBg'    => $text( 'loaderBg' ),
				'loaderMax'   => (int) $text( 'loaderMax' ),
				'loaderOnce'  => '' !== $text( 'loaderOnce' ),
				'transition'  => $text( 'transition' ),
			),
			true
		);
		wp_safe_redirect( add_query_arg( 'neco_saved', '1', admin_url( 'admin.php?page=' . self::PAGE ) ) );
		exit;
	}

	/**
	 * Select field.
	 *
	 * @param string               $name    Name.
	 * @param string               $value   Current value.
	 * @param array<string,string> $options Options.
	 */
	private static function select( string $name, string $value, array $options ): string {
		$html = '<select name="' . esc_attr( $name ) . '" id="neco-' . esc_attr( $name ) . '">';
		foreach ( $options as $key => $label ) {
			$html .= '<option value="' . esc_attr( $key ) . '"' . selected( $value, $key, false ) . '>' . esc_html( $label ) . '</option>';
		}
		return $html . '</select>';
	}

	/**
	 * Render the screen.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		$s    = self::settings();
		$rows = array(
			array(
				__( 'ページの切り替え', 'wp-neco' ),
				self::select(
					'transition',
					$s['transition'],
					array_merge(
						array( 'off' => __( 'なし', 'wp-neco' ) ),
						array_map( static fn( array $t ): string => __( $t[0], 'wp-neco' ), self::TRANSITIONS ) // phpcs:ignore WordPress.WP.I18n.NonSingularStringLiteralText -- labels of the table above.
					)
				) . '<p class="description">' . esc_html__( 'サイト内のリンクで移動するとき、ページを滑らかに切り替えます（対応ブラウザーのみ。動きを減らす設定の閲覧者には使いません）。', 'wp-neco' ) . '</p>',
			),
			array(
				__( 'カスタムカーソル（F03）', 'wp-neco' ),
				self::select(
					'cursor',
					$s['cursor'],
					array(
						'off'      => __( 'なし', 'wp-neco' ),
						'dot'      => __( '点', 'wp-neco' ),
						'ring'     => __( '輪', 'wp-neco' ),
						'dot-ring' => __( '点と輪', 'wp-neco' ),
						'blend'    => __( '反転する円', 'wp-neco' ),
					)
				) . ' <label>' . esc_html__( '大きさ', 'wp-neco' ) . ' <input type="number" name="cursorSize" min="8" max="120" value="' . esc_attr( (string) $s['cursorSize'] ) . '"> px</label>'
					. ' <label>' . esc_html__( '色', 'wp-neco' ) . ' <input type="text" name="cursorColor" class="regular-text" value="' . esc_attr( $s['cursorColor'] ) . '" placeholder="#0f6b5c"></label>'
					. '<p><label><input type="checkbox" name="hideSystem" value="1"' . checked( $s['hideSystem'], true, false ) . '> ' . esc_html__( '通常のカーソルを隠す（リンク・ボタン・入力欄では通常のカーソルに戻ります）', 'wp-neco' ) . '</label></p>'
					. '<p class="description">' . esc_html__( 'マウスなど細かく指せる装置でだけ表示します。タッチ操作・キーボード操作には影響しません。入力欄の上では非表示になります。', 'wp-neco' ) . '</p>',
			),
			array(
				__( 'ローディング（F04）', 'wp-neco' ),
				self::select(
					'loader',
					$s['loader'],
					array(
						'off'      => __( 'なし', 'wp-neco' ),
						'logo'     => __( 'ロゴ（サイトのロゴ／アイコン）', 'wp-neco' ),
						'spinner'  => __( '回転するインジケーター', 'wp-neco' ),
						'bar'      => __( '上部のバー', 'wp-neco' ),
						'dots'     => __( '3つの点', 'wp-neco' ),
						'ring'     => __( '二重リング', 'wp-neco' ),
						'gradient' => __( 'グラデーションの輪', 'wp-neco' ),
					)
				) . ' <label>' . esc_html__( '上限時間', 'wp-neco' ) . ' <input type="number" name="loaderMax" min="300" max="5000" step="100" value="' . esc_attr( (string) $s['loaderMax'] ) . '"> ms</label>'
					. ' <label>' . esc_html__( '色', 'wp-neco' ) . ' <input type="text" name="loaderColor" value="' . esc_attr( $s['loaderColor'] ) . '"></label>'
					. ' <label>' . esc_html__( '背景', 'wp-neco' ) . ' <input type="text" name="loaderBg" value="' . esc_attr( $s['loaderBg'] ) . '"></label>'
					. '<p><label><input type="checkbox" name="loaderOnce" value="1"' . checked( $s['loaderOnce'], true, false ) . '> ' . esc_html__( '最初に開いたページだけ表示する', 'wp-neco' ) . '</label></p>'
					. '<p class="description">' . esc_html__( '準備ができたとき、エラーのとき、上限時間のいずれか早いときに消えます。演出の完了を待って本文を遅らせることはなく、操作も妨げません。進み具合の割合は表示しません。', 'wp-neco' ) . '</p>',
			),
		);
		echo '<div class="wrap"><h1>' . esc_html__( '動きの設定', 'wp-neco' ) . '</h1>';
		if ( current_user_can( 'neco_edit_site_design' ) && class_exists( \WPNeco\Modules\Studio\DesignStudio::class ) ) {
			printf(
				'<div class="notice notice-info inline"><p>%s <a href="%s">%s</a></p></div>',
				esc_html__( 'カーソル・読み込み表示・ページの切り替えは、デザインスタジオでもプレビューを見ながら変更できます。', 'wp-neco' ),
				esc_url( admin_url( 'admin.php?page=' . \WPNeco\Modules\Studio\DesignStudio::PAGE . '#field=studio.site.cursor' ) ),
				esc_html__( 'デザインスタジオを開く', 'wp-neco' )
			);
		}
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( self::ACTION );
		echo '<input type="hidden" name="action" value="' . esc_attr( self::ACTION ) . '"><table class="form-table" role="presentation"><tbody>';
		foreach ( $rows as $row ) {
			echo '<tr><th scope="row">' . esc_html( $row[0] ) . '</th><td>' . $row[1] . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.
		}
		echo '</tbody></table>';
		submit_button();
		echo '</form></div>';
	}
}
