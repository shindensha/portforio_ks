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
	 * @return array{cursor:string,cursorColor:string,cursorSize:int,cursorHover:string,hideSystem:bool,loader:string,loaderColor:string,loaderBg:string,loaderMax:int,loaderOnce:bool,transition:string,transitionSpeed:string,transitionBack:bool,transitionHeader:bool}
	 */
	public static function settings(): array {
		$raw = get_option( self::OPTION, array() );
		$raw = is_array( $raw ) ? $raw : array();
		// On / off settings: true / false from this screen, "on" / "off" from the design studio.
		$flag = static fn( $value, bool $fallback ): bool => null === $value ? $fallback : in_array( $value, array( true, 1, '1', 'on', 'true' ), true );
		return array(
			'cursor'           => Sanitizer::enum( $raw['cursor'] ?? 'off', array_merge( array( 'off', 'dot', 'ring', 'dot-ring', 'blend' ), array_keys( self::CURSOR_SHAPES ) ) ) ?? 'off',
			'cursorColor'      => Sanitizer::color( $raw['cursorColor'] ?? '' ) ?? 'var(--wp--preset--color--accent-1, #0f6b5c)',
			'cursorSize'       => (int) ( Sanitizer::number(
				$raw['cursorSize'] ?? 32,
				array(
					'min'     => 8,
					'max'     => 120,
					'integer' => true,
				)
			) ?? 32 ),
			'cursorHover'      => Sanitizer::enum( $raw['cursorHover'] ?? 'none', array( 'none', 'grow', 'fill' ) ) ?? 'none',
			'hideSystem'       => $flag( $raw['hideSystem'] ?? null, false ),
			'loader'           => Sanitizer::enum( $raw['loader'] ?? 'off', array_merge( array( 'off', 'logo', 'spinner', 'bar', 'dots', 'ring', 'gradient' ), self::SKILL_LOADERS ) ) ?? 'off',
			'loaderColor'      => Sanitizer::color( $raw['loaderColor'] ?? '' ) ?? 'var(--wp--preset--color--accent-1, #0f6b5c)',
			'loaderBg'         => Sanitizer::color( $raw['loaderBg'] ?? '' ) ?? 'var(--wp--preset--color--base, #fff)',
			'loaderMax'        => (int) ( Sanitizer::number(
				$raw['loaderMax'] ?? 1500,
				array(
					'min'     => 300,
					'max'     => 5000,
					'integer' => true,
				)
			) ?? 1500 ),
			'loaderOnce'       => ! isset( $raw['loaderOnce'] ) || ! empty( $raw['loaderOnce'] ),
			'transition'       => Sanitizer::enum( $raw['transition'] ?? 'off', array_merge( array( 'off' ), array_keys( self::TRANSITIONS ) ) ) ?? 'off',
			'transitionSpeed'  => Sanitizer::enum( $raw['transitionSpeed'] ?? 'normal', array_keys( self::SPEEDS ) ) ?? 'normal',
			'transitionBack'   => $flag( $raw['transitionBack'] ?? null, true ),
			'transitionHeader' => $flag( $raw['transitionHeader'] ?? null, false ),
		);
	}

	/**
	 * Cursor shapes drawn for WP-NECO (100 × 100, the pointer at the center), used as a CSS mask
	 * filled with the cursor color: a cherry blossom (five notched petals) and one petal.
	 */
	public const CURSOR_SHAPES = array(
		'sakura' => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g id="p"><path d="M50 50C40 44 30 31 37 14Q41 6 47 9L50 15L53 9Q59 6 63 14C70 31 60 44 50 50Z"/></g><use href="#p" transform="rotate(72 50 50)"/><use href="#p" transform="rotate(144 50 50)"/><use href="#p" transform="rotate(216 50 50)"/><use href="#p" transform="rotate(288 50 50)"/></svg>',
		'petal'  => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 95C25 80 14 47 29 17Q35 5 43 9L50 19L57 9Q65 5 71 17C86 47 75 80 50 95Z" transform="rotate(-24 50 50)"/></svg>',
	);

	/** Speed of a page transition: name → factor on its durations (larger = slower). */
	public const SPEEDS = array(
		'fast'    => 0.75,
		'normal'  => 1.0,
		'slow'    => 1.5,
		'slower'  => 2.0,
		'slowest' => 2.75,
	);

	/**
	 * Loading screens adapted from MIT-licensed Skills (see docs/provenance.md):
	 * bounce / orbit / stroke from dylantarre/animation-principles (loaders-spinners: squash
	 * and stretch with a staggered bounce, a true circular orbit with a pulsing glow, an SVG
	 * stroke-dashoffset arc); skeleton / spring from dembrandt/dembrandt-skills
	 * (loading-states-and-perceived-performance: a shimmering skeleton of the page, a
	 * spring-eased rotation).
	 */
	public const SKILL_LOADERS = array( 'bounce', 'orbit', 'stroke', 'skeleton', 'spring' );

	/**
	 * Page transitions: label, the old page leaving and the new page coming in (keyframes), and
	 * the two durations in ms. Cross-document View Transitions animate snapshots of the pages,
	 * so these never touch the page's own layout.
	 */
	public const TRANSITIONS = array(
		'fade'       => array( 'フェード', 'to{opacity:0}', 'from{opacity:0}', 280, 360 ),
		'slide'      => array( '少しスライド（上へ）', 'to{opacity:0;transform:translateY(-24px)}', 'from{opacity:0;transform:translateY(24px)}', 280, 360 ),
		'zoom'       => array( '少しズーム', 'to{opacity:0;transform:scale(.98)}', 'from{opacity:0;transform:scale(1.02)}', 280, 360 ),
		'slide-left' => array( '横に流れる', 'to{opacity:0;transform:translateX(-60px)}', 'from{opacity:0;transform:translateX(60px)}', 300, 420 ),
		'push'       => array( '押し出す（横）', 'to{transform:translateX(-100%)}', 'from{transform:translateX(100%)}', 520, 520 ),
		'cover-up'   => array( '下から重なる', 'to{opacity:.6;transform:scale(.96)}', 'from{transform:translateY(100%)}', 560, 560 ),
		'zoom-out'   => array( '奥へ遠ざかる', 'to{opacity:0;transform:scale(.88)}', 'from{opacity:0;transform:scale(1.08)}', 380, 460 ),
		'blur'       => array( 'ぼかして切り替え', 'to{opacity:0;filter:blur(12px)}', 'from{opacity:0;filter:blur(12px)}', 340, 420 ),
		'wipe'       => array( 'ワイプ（左から）', 'to{opacity:1}', 'from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}', 600, 600 ),
		'circle'     => array( '円が広がる', 'to{opacity:1}', 'from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(75% at 50% 50%)}', 650, 650 ),
		'flip'       => array( 'くるっと回る（3D）', 'to{opacity:0;transform:perspective(1400px) rotateY(-70deg)}', 'from{opacity:0;transform:perspective(1400px) rotateY(70deg)}', 360, 440 ),
		'curtain'    => array( 'カーテン（上から下りる）', 'to{opacity:1}', 'from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}', 620, 620 ),
	);

	/**
	 * CSS of a page transition.
	 *
	 * @param string $name Transition.
	 * @param string $speed Timing preset.
	 * @param bool   $back Whether navigation is backwards.
	 * @param bool   $header Whether the header stays visible.
	 */
	public static function transition_css( string $name, string $speed = 'normal', bool $back = false, bool $header = false ): string {
		[ , $out, $in, $out_ms, $in_ms ] = self::TRANSITIONS[ $name ];
		$k                               = self::SPEEDS[ $speed ] ?? 1.0;
		$out_ms                          = (int) round( $out_ms * $k );
		$in_ms                           = (int) round( $in_ms * $k );
		// Effects that reveal the new page over the old one keep the old one still underneath.
		$over = str_contains( $in, 'clip-path' ) || in_array( $name, array( 'cover-up' ), true );
		$ease = 'cubic-bezier(.33,1,.68,1)';
		$css  = '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}'
			. '@keyframes neco-vt-out{' . $out . '}@keyframes neco-vt-in{' . $in . '}'
			. '::view-transition-old(root){animation:neco-vt-out ' . $out_ms . 'ms ' . $ease . ' both}'
			. '::view-transition-new(root){animation:neco-vt-in ' . $in_ms . 'ms ' . $ease . ' both' . ( $over ? ';z-index:1' : '' ) . '}'
			. ( 'flip' === $name ? '::view-transition-group(root){animation-duration:' . ( $out_ms + $in_ms ) . 'ms}::view-transition-new(root){animation-delay:' . (int) ( $out_ms * 0.6 ) . 'ms}' : '' );
		// Going back (browser back / forward): the same motion played the other way (adapted
		// from the directional navigation of the MIT-licensed view-transitions skill,
		// itallstartedwithaidea/agent-skills). The type "back" is set by the small script below.
		if ( $back && ! $over ) {
			$css .= 'html:active-view-transition-type(back)::view-transition-old(root){animation:neco-vt-in ' . $out_ms . 'ms ' . $ease . ' reverse both}'
				. 'html:active-view-transition-type(back)::view-transition-new(root){animation:neco-vt-out ' . $in_ms . 'ms ' . $ease . ' reverse both}';
		}
		// The header stays where it is while the page changes (a shared element across the two
		// pages, as in the same skill): it gets its own name, so it is not part of "root".
		if ( $header ) {
			$css .= '.neco-hs__bar,.wp-site-blocks>header.wp-block-template-part:first-child{view-transition-name:neco-header}'
				. '::view-transition-group(neco-header){animation-duration:' . $in_ms . 'ms;z-index:2}';
		}
		return $css . '}';
	}

	/**
	 * Script that marks a back / forward navigation as the transition type "back" (both pages).
	 */
	public static function back_script(): string {
		return '(function(){function back(a){try{var n=window.navigation;if(!n||!a||a.navigationType!=="traverse")return false;var f=a.from&&a.from.index,t=a.entry&&a.entry.index;return typeof f==="number"&&typeof t==="number"&&t<f}catch(e){return false}}'
			. 'addEventListener("pagereveal",function(e){if(e.viewTransition&&window.navigation&&back(navigation.activation))e.viewTransition.types.add("back")});'
			. 'addEventListener("pageswap",function(e){if(e.viewTransition&&back(e.activation))e.viewTransition.types.add("back")})})();';
	}

	/**
	 * CSS for the cursor, loading screen and transitions.
	 */
	public function head(): void {
		$s   = self::settings();
		$css = '';
		if ( 'off' !== $s['transition'] && isset( self::TRANSITIONS[ $s['transition'] ] ) ) {
			$css .= self::transition_css( $s['transition'], $s['transitionSpeed'], $s['transitionBack'], $s['transitionHeader'] );
			if ( $s['transitionBack'] ) {
				wp_print_inline_script_tag( self::back_script() );
			}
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
				// bounce / orbit / stroke: adapted from the MIT-licensed loaders-spinners skill
				// (dylantarre/animation-principles, Copyright (c) 2024 Dylan Tarre).
				. '.neco-loader__bounce{display:flex;align-items:flex-end;gap:10px;height:42px}.neco-loader__bounce i{width:12px;height:12px;border-radius:50%;background:' . $s['loaderColor'] . ';transform-origin:50% 100%;animation:neco-bounce .62s cubic-bezier(.33,0,.66,1) infinite alternate}.neco-loader__bounce i:nth-child(2){animation-delay:.12s}.neco-loader__bounce i:nth-child(3){animation-delay:.24s}'
				. '@keyframes neco-bounce{0%{transform:translateY(0) scale(1.25,.75)}18%{transform:translateY(-4px) scale(.95,1.08)}100%{transform:translateY(-26px) scale(.92,1.1)}}'
				. '.neco-loader__orbit{position:relative;width:52px;height:52px;border-radius:50%;box-shadow:inset 0 0 0 2px color-mix(in srgb,' . $s['loaderColor'] . ' 18%,transparent);animation:neco-spin 1.1s linear infinite}.neco-loader__orbit::before{content:"";position:absolute;top:-5px;left:50%;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:' . $s['loaderColor'] . ';animation:neco-glow 1.4s ease-in-out infinite}'
				. '@keyframes neco-glow{50%{box-shadow:0 0 14px 4px color-mix(in srgb,' . $s['loaderColor'] . ' 55%,transparent)}}'
				. '.neco-loader__stroke{width:48px;height:48px;animation:neco-spin 1.4s linear infinite}.neco-loader__stroke circle{fill:none;stroke:' . $s['loaderColor'] . ';stroke-width:4;stroke-linecap:round;stroke-dasharray:1 150;stroke-dashoffset:0;animation:neco-dash 1.4s ease-in-out infinite}'
				. '@keyframes neco-dash{0%{stroke-dasharray:1 150;stroke-dashoffset:0}50%{stroke-dasharray:90 150;stroke-dashoffset:-35}100%{stroke-dasharray:90 150;stroke-dashoffset:-124}}'
				// skeleton / spring: adapted from the MIT-licensed loading-states-and-perceived-performance
				// skill (dembrandt/dembrandt-skills, Copyright (c) 2026 Dembrandt).
				. '.neco-loader__skeleton{display:grid;gap:14px;width:min(560px,82vw)}.neco-loader__skeleton i{display:block;height:14px;border-radius:7px;background:color-mix(in srgb,' . $s['loaderColor'] . ' 10%,transparent) linear-gradient(90deg,transparent 0,color-mix(in srgb,#fff 55%,transparent) 50%,transparent 100%) 0 0/200% 100% no-repeat;animation:neco-shimmer 1.5s ease-in-out infinite}'
				. '.neco-loader__skeleton i:nth-child(1){height:120px;border-radius:12px}.neco-loader__skeleton i:nth-child(2){width:60%;height:22px}.neco-loader__skeleton i:nth-child(4){width:88%}.neco-loader__skeleton i:nth-child(5){width:70%}'
				. '@keyframes neco-shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}'
				. '.neco-loader__spring{width:42px;height:42px;border:3px solid color-mix(in srgb,' . $s['loaderColor'] . ' 20%,transparent);border-top-color:' . $s['loaderColor'] . ';border-right-color:' . $s['loaderColor'] . ';border-radius:50%;animation:neco-spin .9s cubic-bezier(.4,0,.2,1) infinite}'
				. '@media (prefers-reduced-motion:reduce){.neco-loader{display:none}}';
		}
		if ( 'off' !== $s['cursor'] ) {
			$size = $s['cursorSize'];
			$css .= '@media (hover:hover) and (pointer:fine){'
				. '.neco-cursor{position:fixed;top:0;left:0;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s ease}'
				// In the top layer (popover) the browser's popover look is removed.
				. '.neco-cursor[popover]{inset:0 auto auto 0;width:0;height:0;margin:0;padding:0;border:0;background:none;overflow:visible;color:inherit}.neco-cursor[popover]::backdrop{display:none}'
				. '.neco-cursor.is-on{opacity:1}'
				. '.neco-cursor__dot{position:fixed;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:' . $s['cursorColor'] . '}'
				. '.neco-cursor__ring{position:fixed;width:' . $size . 'px;height:' . $size . 'px;margin:-' . ( $size / 2 ) . 'px 0 0 -' . ( $size / 2 ) . 'px;box-sizing:border-box;border:2px solid ' . $s['cursorColor'] . ';border-radius:50%;transition:scale .2s ease,background-color .2s ease}'
				// Over links: nothing (default), a little larger, or filled — never moved.
				. ( 'grow' === $s['cursorHover'] ? '.neco-cursor.is-link .neco-cursor__ring{scale:1.35}.neco-cursor.is-link .neco-cursor__dot{scale:.6}' : '' )
				. ( 'fill' === $s['cursorHover'] ? '.neco-cursor.is-link .neco-cursor__ring{background:color-mix(in srgb,' . $s['cursorColor'] . ' 22%,transparent)}.neco-cursor.is-link .neco-cursor__dot{scale:1.5}' : '' )
				. '.neco-cursor.is-text{opacity:0}'
				. '.neco-cursor.is-blend .neco-cursor__ring{border:0;background:#fff;mix-blend-mode:difference}'
				// Drawn shapes (桜の花・花びら): the shape masks a square of the cursor color.
				. self::cursor_shape_css( $s['cursor'], $size, $s['cursorColor'], $s['cursorHover'] )
				// Replacing the system cursor: hidden everywhere (links and buttons too); text fields keep
				// their caret, where the custom cursor steps aside.
				. ( $s['hideSystem'] ? 'html.has-neco-cursor,html.has-neco-cursor *{cursor:none!important}html.has-neco-cursor :is(input:not([type=button],[type=submit],[type=reset],[type=checkbox],[type=radio],[type=range],[type=color],[type=file]),textarea,select,[contenteditable]:not([contenteditable=false])){cursor:auto!important}' : '' )
				. '}';
		}
		if ( '' !== $css ) {
			printf( "<style id=\"neco-site-motion\">%s</style>\n", $css ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- values validated above.
		}
	}

	/**
	 * CSS of a drawn cursor shape (empty for the other cursors).
	 *
	 * @param string $cursor Cursor.
	 * @param int    $size   Size (px).
	 * @param string $color  Color.
	 * @param string $hover  Over links: none / grow / fill.
	 */
	public static function cursor_shape_css( string $cursor, int $size, string $color, string $hover ): string {
		if ( ! isset( self::CURSOR_SHAPES[ $cursor ] ) ) {
			return '';
		}
		$mask = 'url("data:image/svg+xml,' . rawurlencode( self::CURSOR_SHAPES[ $cursor ] ) . '") center/contain no-repeat';
		$css  = '.neco-cursor__shape{position:fixed;width:' . $size . 'px;height:' . $size . 'px;margin:-' . ( $size / 2 ) . 'px 0 0 -' . ( $size / 2 ) . 'px;background:' . $color . ';-webkit-mask:' . $mask . ';mask:' . $mask . ';transition:scale .2s ease,rotate .4s ease}';
		if ( 'petal' === $cursor ) {
			// A petal sways a little, as if falling (not with reduced motion).
			$css .= '@media (prefers-reduced-motion:no-preference){.neco-cursor__shape{animation:neco-petal 2.6s ease-in-out infinite alternate}}@keyframes neco-petal{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}';
		}
		if ( 'grow' === $hover ) {
			$css .= '.neco-cursor.is-link .neco-cursor__shape{scale:1.35}';
		} elseif ( 'fill' === $hover ) {
			// "中を塗る" has nothing to fill on a solid shape: the flower turns a fifth instead.
			$css .= '.neco-cursor.is-link .neco-cursor__shape{rotate:72deg;scale:1.1}';
		}
		return $css;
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
		} elseif ( 'bounce' === $s['loader'] ) {
			$inner = '<span class="neco-loader__bounce"><i></i><i></i><i></i></span>';
		} elseif ( 'orbit' === $s['loader'] || 'spring' === $s['loader'] ) {
			$inner = '<span class="neco-loader__' . $s['loader'] . '"></span>';
		} elseif ( 'stroke' === $s['loader'] ) {
			$inner = '<svg class="neco-loader__stroke" viewBox="0 0 50 50"><circle cx="25" cy="25" r="20"/></svg>';
		} elseif ( 'skeleton' === $s['loader'] ) {
			$inner = '<span class="neco-loader__skeleton"><i></i><i></i><i></i><i></i><i></i></span>';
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
					isset( self::CURSOR_SHAPES[ $s['cursor'] ] )
						? '<span class="neco-cursor__shape"></span>'
						: ( in_array( $s['cursor'], array( 'dot', 'dot-ring' ), true ) ? '<span class="neco-cursor__dot"></span>' : '' ) . ( 'dot' !== $s['cursor'] ? '<span class="neco-cursor__ring"></span>' : '' )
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
				'cursor'           => $text( 'cursor' ),
				'cursorColor'      => $text( 'cursorColor' ),
				'cursorSize'       => (int) $text( 'cursorSize' ),
				'cursorHover'      => $text( 'cursorHover' ),
				'hideSystem'       => '' !== $text( 'hideSystem' ),
				'loader'           => $text( 'loader' ),
				'loaderColor'      => $text( 'loaderColor' ),
				'loaderBg'         => $text( 'loaderBg' ),
				'loaderMax'        => (int) $text( 'loaderMax' ),
				'loaderOnce'       => '' !== $text( 'loaderOnce' ),
				'transition'       => $text( 'transition' ),
				'transitionSpeed'  => $text( 'transitionSpeed' ),
				'transitionBack'   => '' !== $text( 'transitionBack' ),
				'transitionHeader' => '' !== $text( 'transitionHeader' ),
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
				) . ' <label>' . esc_html__( '速さ', 'wp-neco' ) . ' ' . self::select(
					'transitionSpeed',
					$s['transitionSpeed'],
					array(
						'fast'    => __( '速い', 'wp-neco' ),
						'normal'  => __( '標準', 'wp-neco' ),
						'slow'    => __( 'ゆっくり（1.5倍）', 'wp-neco' ),
						'slower'  => __( 'もっとゆっくり（2倍）', 'wp-neco' ),
						'slowest' => __( 'とてもゆっくり（2.75倍）', 'wp-neco' ),
					)
				) . '</label>'
					. '<p><label><input type="checkbox" name="transitionBack" value="1"' . checked( $s['transitionBack'], true, false ) . '> ' . esc_html__( 'ブラウザーの「戻る」で移動するときは逆向きに動かす', 'wp-neco' ) . '</label></p>'
					. '<p><label><input type="checkbox" name="transitionHeader" value="1"' . checked( $s['transitionHeader'], true, false ) . '> ' . esc_html__( 'ヘッダーは動かさず、本文だけを切り替える', 'wp-neco' ) . '</label></p>'
					. '<p class="description">' . esc_html__( 'サイト内のリンクで移動するとき、ページを滑らかに切り替えます（対応ブラウザーのみ。動きを減らす設定の閲覧者には使いません）。', 'wp-neco' ) . '</p>',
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
						'sakura'   => __( '桜の花', 'wp-neco' ),
						'petal'    => __( '桜の花びら', 'wp-neco' ),
					)
				) . ' <label>' . esc_html__( '大きさ', 'wp-neco' ) . ' <input type="number" name="cursorSize" min="8" max="120" value="' . esc_attr( (string) $s['cursorSize'] ) . '"> px</label>'
					. ' <label>' . esc_html__( '色', 'wp-neco' ) . ' <input type="text" name="cursorColor" class="regular-text" value="' . esc_attr( $s['cursorColor'] ) . '" placeholder="#0f6b5c"></label>'
					. ' <label>' . esc_html__( 'リンクの上', 'wp-neco' ) . ' ' . self::select(
						'cursorHover',
						$s['cursorHover'],
						array(
							'none' => __( '変えない', 'wp-neco' ),
							'grow' => __( '少し大きく', 'wp-neco' ),
							'fill' => __( '中を塗る', 'wp-neco' ),
						)
					) . '</label>'
					. '<p><label><input type="checkbox" name="hideSystem" value="1"' . checked( $s['hideSystem'], true, false ) . '> ' . esc_html__( '通常のカーソルを隠して、カスタムカーソルに置き換える（文字の入力欄だけは通常のカーソル）', 'wp-neco' ) . '</label></p>'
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
						'bounce'   => __( '跳ねる3つの点', 'wp-neco' ),
						'orbit'    => __( '円を回る光る点', 'wp-neco' ),
						'stroke'   => __( '伸び縮みする線の輪', 'wp-neco' ),
						'spring'   => __( 'バネのように回るインジケーター', 'wp-neco' ),
						'skeleton' => __( '下書き表示（光が走るスケルトン）', 'wp-neco' ),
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
