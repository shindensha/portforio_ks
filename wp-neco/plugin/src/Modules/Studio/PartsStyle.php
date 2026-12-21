<?php
/**
 * Parts design (design S4 / C5): the look of headings, quotes, tables, cards, images, form
 * fields and text selection, chosen in the design studio ("ボタンと部品") and stored in
 * neco_site.design.*. The CSS is printed on public pages and in the editor canvas, so both
 * show the same parts. Every value is validated again here before it is written as CSS.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Security\Sanitizer;
use WPNeco\Core\Settings\Store;

defined( 'ABSPATH' ) || exit;

/**
 * CSS of the parts design.
 */
final class PartsStyle {

	/** Heading decorations (H2, H3 and H4 each choose one). */
	public const HEADINGS = array( 'none', 'underline', 'two-tone', 'double', 'bar', 'bar-band', 'band', 'fill', 'marker', 'stripe', 'dot', 'number' );

	/**
	 * Attach hooks.
	 */
	public function hooks(): void {
		add_action( 'wp_enqueue_scripts', array( $this, 'print' ), 30 );
		add_action( 'enqueue_block_assets', array( $this, 'print' ), 30 );
	}

	/**
	 * Values with validation.
	 *
	 * @return array<string,string>
	 */
	public static function values(): array {
		$site   = get_option( Store::SITE_OPTION, array() );
		$design = is_array( $site ) && isset( $site['design'] ) && is_array( $site['design'] ) ? $site['design'] : array();
		$enum   = static fn( string $key, array $options, string $fallback ): string => Sanitizer::enum( $design[ $key ] ?? $fallback, $options ) ?? $fallback;
		$length = static function ( string $key, int $max ) use ( $design ): string {
			return isset( $design[ $key ] ) ? (string) Sanitizer::length(
				$design[ $key ],
				array(
					'units' => array( 'px' ),
					'min'   => 0,
					'max'   => $max,
				)
			) : '';
		};
		return array(
			'heading'   => $enum( 'headingStyle', self::HEADINGS, 'none' ),
			'heading3'  => $enum( 'heading3Style', self::HEADINGS, 'none' ),
			'heading4'  => $enum( 'heading4Style', self::HEADINGS, 'none' ),
			'quote'     => $enum( 'quoteStyle', array( 'default', 'bar', 'box', 'large' ), 'default' ),
			'table'     => $enum( 'tableStyle', array( 'default', 'stripe', 'border', 'minimal' ), 'default' ),
			'card'      => $enum( 'cardStyle', array( 'default', 'shadow', 'border', 'flat' ), 'default' ),
			'image'     => $length( 'imageRadius', 48 ),
			'form'      => $length( 'formRadius', 32 ),
			'hover'     => $enum( 'buttonHover', array( 'none', 'lift', 'press', 'glow', 'shine', 'underline' ), 'none' ),
			'selection' => isset( $design['selectionColor'] ) ? (string) Sanitizer::color( $design['selectionColor'] ) : '',
		);
	}

	/**
	 * CSS for the chosen parts ('' when nothing is chosen).
	 */
	public static function css(): string {
		$v      = self::values();
		$accent = 'var(--wp--preset--color--accent-1, currentColor)';
		$soft   = 'var(--wp--preset--color--base-2, #f6f6f6)';
		$line   = 'var(--wp--preset--color--border, #ddd)';
		$scope  = ':where(.wp-site-blocks, .editor-styles-wrapper, .is-root-container)';
		$css    = '';
		foreach ( array(
			2 => $v['heading'],
			3 => $v['heading3'],
			4 => $v['heading4'],
		) as $level => $kind ) {
			$css .= self::heading( $level, $kind, $scope, $accent, $soft, $line );
		}
		switch ( $v['quote'] ) {
			case 'bar':
				$css .= "{$scope} .wp-block-quote{padding-left:1em;border-left:4px solid {$accent}}";
				break;
			case 'box':
				$css .= "{$scope} .wp-block-quote{padding:1em 1.25em;border:0;background:{$soft};border-radius:var(--wp--custom--radius--m,8px)}";
				break;
			case 'large':
				$css .= "{$scope} .wp-block-quote{position:relative;padding-top:1.4em;border:0}{$scope} .wp-block-quote::before{content:\"\\201C\";position:absolute;top:-.1em;left:0;font-size:3em;line-height:1;color:{$accent};font-family:serif}";
				break;
		}
		switch ( $v['table'] ) {
			case 'stripe':
				$css .= "{$scope} .wp-block-table tbody tr:nth-child(odd){background:{$soft}}";
				break;
			case 'border':
				$css .= "{$scope} .wp-block-table :is(td,th){border:1px solid {$line}}";
				break;
			case 'minimal':
				$css .= "{$scope} .wp-block-table :is(td,th){border:0;border-bottom:1px solid {$line}}";
				break;
		}
		switch ( $v['card'] ) {
			case 'shadow':
				$css .= "{$scope} .wp-block-neco-card{border:0;box-shadow:var(--wp--preset--shadow--m,0 8px 24px rgba(0,0,0,.12))}";
				break;
			case 'border':
				$css .= "{$scope} .wp-block-neco-card{box-shadow:none;border:1px solid {$line}}";
				break;
			case 'flat':
				$css .= "{$scope} .wp-block-neco-card{box-shadow:none;border:0;background:{$soft}}";
				break;
		}
		if ( '' !== $v['image'] ) {
			$css .= "{$scope} :is(.wp-block-image img,.wp-block-gallery img,.wp-block-media-text__media img){border-radius:{$v['image']}}";
		}
		if ( '' !== $v['form'] ) {
			$css .= "{$scope} :is(input:not([type=checkbox]):not([type=radio]),select,textarea){border-radius:{$v['form']}}";
		}
		// Site-wide hover of buttons (design C5). Blocks with their own hover effect keep it.
		$button = ':where(.wp-element-button,.wp-block-button__link):not(:where([class*="neco-hv-"] *, [class*="neco-hv-"]))';
		switch ( $v['hover'] ) {
			case 'lift':
				$css .= "{$button}{transition:translate .2s ease,box-shadow .2s ease}{$button}:is(:hover,:focus-visible){translate:0 -3px;box-shadow:0 8px 18px -8px rgba(0,0,0,.35)}";
				break;
			case 'press':
				$css .= "{$button}{transition:scale .16s cubic-bezier(.34,1.56,.64,1)}{$button}:hover{scale:1.03}{$button}:active{scale:.96}";
				break;
			case 'glow':
				$css .= "{$button}{transition:box-shadow .25s ease}{$button}:is(:hover,:focus-visible){box-shadow:0 0 0 1px color-mix(in srgb,{$accent} 40%,transparent),0 0 22px 4px color-mix(in srgb,{$accent} 45%,transparent)}";
				break;
			case 'shine':
				$css .= "{$button}{position:relative;overflow:hidden}{$button}::after{content:\"\";position:absolute;inset:-10% auto -10% 0;width:45%;background:linear-gradient(105deg,transparent,rgba(255,255,255,.45),transparent);translate:-130% 0;pointer-events:none}{$button}:is(:hover,:focus-visible)::after{translate:260% 0;transition:translate .8s cubic-bezier(.22,1,.36,1)}";
				break;
			case 'underline':
				$css .= "{$button}:is(:hover,:focus-visible){text-decoration:underline;text-underline-offset:.2em}";
				break;
		}
		if ( 'none' !== $v['hover'] ) {
			$css .= "@media (prefers-reduced-motion:reduce){{$button},{$button}::after{transition:none!important;translate:none!important;scale:none!important}}";
		}
		if ( '' !== $v['selection'] ) {
			$css .= "::selection{background:{$v['selection']};color:var(--wp--preset--color--base,#fff)}";
		}
		return $css;
	}

	/**
	 * CSS of one heading level's decoration. Heading blocks anywhere, and the headings written
	 * straight into the post content (older posts and classic content, which have no block
	 * class). Headings with a block style of their own keep it.
	 *
	 * @param int    $level  2–4.
	 * @param string $kind   One of HEADINGS.
	 * @param string $scope  Page / editor scope.
	 * @param string $accent Accent color.
	 * @param string $soft   Soft background.
	 * @param string $line   Line color.
	 */
	private static function heading( int $level, string $kind, string $scope, string $accent, string $soft, string $line ): string {
		$h   = "{$scope} :is(h{$level}.wp-block-heading,.wp-block-post-content>h{$level}):not([class*=\"is-style-\"])";
		$pad = 'var(--wp--custom--radius--s,4px)';
		switch ( $kind ) {
			case 'underline':
				return "{$h}{padding-bottom:.35em;border-bottom:2px solid {$accent}}";
			case 'two-tone':
				return "{$h}{padding-bottom:.4em;background:linear-gradient({$accent},{$accent}) left bottom/4em 3px no-repeat,linear-gradient({$line},{$line}) left bottom/100% 3px no-repeat}";
			case 'double':
				return "{$h}{padding:.4em 0;border-top:2px solid {$accent};border-bottom:2px solid {$accent}}";
			case 'bar':
				return "{$h}{padding-left:.6em;border-left:5px solid {$accent}}";
			case 'bar-band':
				return "{$h}{padding:.45em .7em;border-left:5px solid {$accent};background:{$soft};border-radius:0 {$pad} {$pad} 0}";
			case 'band':
				return "{$h}{padding:.45em .7em;background:{$soft};border-radius:{$pad}}";
			case 'fill':
				return "{$h}{padding:.5em .8em;background:{$accent};color:var(--wp--preset--color--base,#fff);border-radius:{$pad}}{$h} a{color:inherit}";
			case 'marker':
				return "{$h}{text-decoration:underline;text-decoration-color:color-mix(in srgb,{$accent} 32%,transparent);text-decoration-thickness:.42em;text-underline-offset:-.22em;text-decoration-skip-ink:none}";
			case 'stripe':
				return "{$h}{padding-bottom:.55em;background:repeating-linear-gradient(-45deg,{$accent} 0 2px,transparent 2px 5px) left bottom/100% 6px no-repeat}";
			case 'dot':
				return "{$h}::before{content:\"\";display:inline-block;width:.5em;height:.5em;margin-right:.45em;vertical-align:.12em;border-radius:50%;background:{$accent}}";
			case 'number':
				// H2 counts through the page; H3 and H4 start again after each heading one level up.
				$reset = 2 === $level ? $scope : "{$scope} :is(h" . ( $level - 1 ) . '.wp-block-heading,.wp-block-post-content>h' . ( $level - 1 ) . ')';
				return "{$reset}{counter-reset:neco-h{$level}}{$h}{counter-increment:neco-h{$level}}{$h}::before{content:counter(neco-h{$level},decimal-leading-zero);margin-right:.5em;color:{$accent};font-variant-numeric:tabular-nums}";
		}
		return '';
	}

	/**
	 * Print the CSS (public pages and the editor canvas).
	 */
	public function print(): void {
		if ( 'enqueue_block_assets' === current_filter() && ! is_admin() ) {
			return;
		}
		$css = self::css();
		if ( '' === $css ) {
			return;
		}
		wp_register_style( 'neco-parts', false, array(), NECO_VERSION );
		wp_enqueue_style( 'neco-parts' );
		wp_add_inline_style( 'neco-parts', $css );
	}
}
