<?php
/**
 * Adds effect classes, data attributes and CSS variables to blocks when they render.
 *
 * Saved markup is never changed (design §7.2.3): switching the Motion module off removes every
 * effect from the public pages, and static blocks never fail block validation.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

use WPNeco\Core\Assets\AssetManager;
use WP_HTML_Tag_Processor;

defined( 'ABSPATH' ) || exit;

/**
 * Adds effect classes, data attributes and CSS variables to blocks when they render.
 */
final class Renderer {

	public const ATTRIBUTE = 'necoFx';

	/**
	 * Fx.
	 *
	 * @var Fx
	 */
	private Fx $fx;
	/**
	 * Assets.
	 *
	 * @var AssetManager
	 */
	private AssetManager $assets;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Fx           $fx Effect normalizer.
	 * @param AssetManager $assets Asset manager.
	 */
	public function __construct( Fx $fx, AssetManager $assets ) {
		$this->fx     = $fx;
		$this->assets = $assets;
	}

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'render_block', array( $this, 'render' ), 20, 2 );
	}

	/**
	 * Render the requested content.
	 *
	 * @param string              $html Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function render( string $html, array $block ): string {
		if ( '' === $html ) {
			return $html;
		}
		$fx   = $block['attrs'][ self::ATTRIBUTE ] ?? null;
		$page = PageImages::current();
		if ( null !== $page ) {
			// "ページ内の画像の効果": the page's effects added after the block's own.
			$fx = PageImages::apply( $block, $html, $page ) ?? $fx;
		}
		if ( empty( $fx ) ) {
			return $html;
		}
		$groups = $this->fx->normalize( $fx, (string) ( $block['blockName'] ?? '' ) );
		if ( ! $groups ) {
			return $html;
		}
		$output = self::output( $groups );

		$processor = new WP_HTML_Tag_Processor( $html );
		if ( ! $processor->next_tag() ) {
			return $html;
		}
		foreach ( $output['classes'] as $class ) {
			$processor->add_class( $class );
		}
		foreach ( $output['data'] as $name => $value ) {
			$processor->set_attribute( $name, $value );
		}
		if ( $output['style'] ) {
			$existing = $processor->get_attribute( 'style' );
			$existing = is_string( $existing ) ? rtrim( trim( $existing ), ';' ) : '';
			$processor->set_attribute( 'style', ( '' !== $existing ? $existing . ';' : '' ) . implode( ';', $output['style'] ) );
		}
		foreach ( $output['features'] as $feature ) {
			$this->assets->use( $feature );
		}
		$html  = $processor->get_updated_html();
		$hover = $groups['hover'] ?? null;
		if ( is_array( $hover ) && isset( $hover['url'] ) ) {
			// Hover image swap: a second image right after the first one, shown on hover / focus.
			$html = (string) preg_replace(
				'/(<img\b[^>]*>)/i',
				'$1<img class="neco-hv-swap__alt" src="' . esc_url( $hover['url'] ) . '" alt="' . esc_attr( $hover['alt'] ) . '" loading="lazy" decoding="async" aria-hidden="' . ( '' === $hover['alt'] ? 'true' : 'false' ) . '">',
				$html,
				1
			);
		}
		if ( is_array( $hover ) && isset( $hover['text'] ) ) {
			// Tooltip text is also available to screen readers (the bubble itself is CSS).
			$position = strrpos( $html, '</' );
			if ( false !== $position ) {
				$html = substr( $html, 0, $position ) . '<span class="screen-reader-text">（' . esc_html( $hover['text'] ) . '）</span>' . substr( $html, $position );
			}
		}
		return $html;
	}

	/**
	 * Classes, data attributes, inline variables and asset features for normalized groups.
	 * Shared with the editor preview through the REST/inline data so both render the same way.
	 *
	 * @param array<string,mixed> $groups From Fx::normalize().
	 * @return array{classes:string[],data:array<string,string>,style:string[],features:string[]}
	 */
	public static function output( array $groups ): array {
		$classes  = array( 'neco-fx' );
		$data     = array();
		$style    = array();
		$features = array();
		$off      = array();
		$motion   = false;
		$flags    = array();

		if ( isset( $groups['reveal'] ) ) {
			$reveal     = $groups['reveal'];
			$motion     = true;
			$classes[]  = 'neco-rv';
			$features[] = 'motion:reveal';
			$flags      = array_merge( $flags, $reveal['effect']['flags'] ?? array() );

			$data['data-neco-rv']      = $reveal['key'];
			$data['data-neco-reduced'] = $reveal['effect']['reducedMotion'];
			// Timeline (§7.2.6): page → plays on load, hero → when its slide is shown,
			// scene → at the scroll percent of the scene. Start / end replace delay / duration.
			$timeline = $reveal['timeline'] ?? null;
			if ( is_array( $timeline ) ) {
				$reveal['trigger'] = array(
					'page'  => 'load',
					'hero'  => 'slide',
					'scene' => 'scene',
				)[ $timeline['scope'] ];
				if ( 'scene' === $timeline['scope'] ) {
					$data['data-neco-tl'] = $timeline['start'] . ' ' . $timeline['end'] . ' ' . ( 'time' === ( $timeline['mode'] ?? 'scrub' ) ? 't' : 's' ) . ( isset( $timeline['out'] ) ? ' ' . (int) $timeline['out'] : '' );
				} else {
					$reveal['delay']    = $timeline['start'];
					$reveal['duration'] = max( 50, $timeline['end'] - $timeline['start'] );
				}
			}
			if ( 'inview' !== $reveal['trigger'] ) {
				$data['data-neco-trigger'] = $reveal['trigger'];
			}
			if ( 'none' !== $reveal['split'] ) {
				$data['data-neco-split'] = $reveal['split'];
			}
			if ( null !== $reveal['duration'] ) {
				$style[] = '--neco-rv-dur-user:' . $reveal['duration'] . 'ms';
			}
			if ( null !== $reveal['delay'] ) {
				$style[] = '--neco-rv-delay-user:' . $reveal['delay'] . 'ms';
			}
			if ( null !== $reveal['distance'] ) {
				$style[] = '--neco-rv-dist-user:' . $reveal['distance'];
			}
			if ( null !== $reveal['easing'] ) {
				$style[] = '--neco-rv-ease-user:' . $reveal['easing'];
			}
			$stagger = $reveal['stagger'];
			if ( null === $stagger ) {
				foreach ( $reveal['effect']['flags'] ?? array() as $flag ) {
					if ( 0 === strpos( $flag, 'stagger:' ) ) {
						$stagger = (int) substr( $flag, 8 );
					}
				}
			}
			if ( null !== $stagger ) {
				$style[] = '--neco-rv-stagger-user:' . $stagger . 'ms';
			}
			if ( $reveal['mobileOff'] ) {
				$off[] = 'rv';
			}
		}

		if ( isset( $groups['loop'] ) ) {
			$loop       = $groups['loop'];
			$motion     = true;
			$classes[]  = 'neco-lp';
			$features[] = 'motion:loop';
			$flags      = array_merge( $flags, $loop['effect']['flags'] ?? array() );

			$data['data-neco-lp'] = $loop['key'];
			$duration             = $loop['duration'] ?? (int) ( $loop['effect']['params']['duration']['default'] ?? 3000 );
			$style[]              = '--neco-lp-dur-user:' . (int) $duration . 'ms';
			if ( null !== $loop['delay'] ) {
				$style[] = '--neco-lp-delay-user:' . $loop['delay'] . 'ms';
			}
			if ( null !== $loop['strength'] ) {
				$style[] = '--neco-lp-k-user:' . self::number( (float) $loop['strength'] );
			}
			if ( null !== $loop['easing'] ) {
				$style[] = '--neco-lp-ease-user:' . $loop['easing'];
			}
			if ( $loop['mobileOff'] ) {
				$off[] = 'lp';
			}
		}

		if ( isset( $groups['parallax'] ) ) {
			$motion               = true;
			$features[]           = 'motion:scroll';
			$values               = $groups['parallax']['values'];
			$data['data-neco-px'] = (string) wp_json_encode(
				array(
					'x' => $values['x'],
					'y' => $values['y'],
					'r' => $values['rotate'],
					's' => $values['scale'],
					'o' => $values['opacity'],
				)
			);
			if ( $groups['parallax']['mobileOff'] ) {
				$off[] = 'px';
			}
			// スクロールで拡大: the page never grows sideways; images zoom inside their frame.
			if ( 'scroll.zoom' === ( $groups['parallax']['effect'] ?? '' ) ) {
				$classes[] = 'neco-px-zoom';
			}
		}

		if ( isset( $groups['bgParallax'] ) ) {
			$classes[]              = 'neco-sc-bgpx';
			$features[]             = 'motion:scroll';
			$data['data-neco-bgpx'] = self::number( $groups['bgParallax']['strength'] );
			if ( $groups['bgParallax']['mobileOff'] ) {
				$off[] = 'bgpx';
			}
		}

		if ( isset( $groups['sticky'] ) ) {
			$classes[]  = 'neco-sc-sticky';
			$features[] = 'motion:base';
			if ( null !== $groups['sticky']['offset'] ) {
				$style[] = '--neco-sticky-offset:' . $groups['sticky']['offset'];
			}
		}

		if ( isset( $groups['blurReveal'] ) ) {
			$sr                   = $groups['blurReveal'];
			$classes[]            = 'neco-sc-blur-reveal';
			$features[]           = 'motion:scroll';
			$style[]              = '--neco-sr-blur:' . self::number( $sr['blur'] ) . 'px';
			$data['data-neco-sr'] = (string) wp_json_encode(
				array(
					'start'    => $sr['start'],
					'distance' => $sr['distance'],
				)
			);
			if ( $sr['mobileOff'] ) {
				$off[] = 'sr';
			}
		}

		if ( isset( $groups['pin'] ) ) {
			$pin                   = $groups['pin'];
			$classes[]             = 'neco-pin';
			$features[]            = 'motion:scroll';
			$data['data-neco-pin'] = (string) wp_json_encode( array_diff_key( $pin, array_flip( array( 'group', 'id', 'key', 'effect', 'mobileOff' ) ) ) );
			// Reserve scroll lengths before initialization so reload/history restores keep their position.
			// The sticky stage is activated only when the runtime can run the scene.
			$style[] = '--neco-pin-len:' . max( 0, $pin['distance'] - 100 ) . 'vh';
			$style[] = '--neco-pin-len-m:' . ( $pin['pinOnMobile'] && ! $pin['mobileOff'] ? max( 0, $pin['distanceMobile'] - 100 ) : 0 ) . 'vh';
			if ( $pin['mobileOff'] ) {
				$off[] = 'pin';
			}
		}

		if ( isset( $groups['hover'] ) ) {
			$hover  = $groups['hover'];
			$motion = $motion || 'blur-reveal' !== $hover['key'];
			if ( isset( $hover['blur'] ) ) {
				$style[] = '--neco-hv-blur:' . self::number( $hover['blur'] ) . 'px';
			}
			$classes[]  = 'neco-hv-' . $hover['key'];
			$features[] = 'motion:base';
			if ( null !== $hover['scale'] ) {
				$style[] = '--neco-hv-scale:' . self::number( $hover['scale'] );
			}
			if ( null !== $hover['lift'] ) {
				$style[] = '--neco-hv-lift:' . self::number( $hover['lift'] ) . 'px';
			}
			if ( isset( $hover['tilt'] ) ) {
				$data['data-neco-tilt'] = self::number( $hover['tilt'] );
				$features[]             = 'motion:interact';
			}
			if ( isset( $hover['lens'] ) ) {
				$data['data-neco-lens'] = self::number( $hover['lens']['zoom'] );
				$style[]                = '--neco-lens-size:' . $hover['lens']['size'] . 'px';
				$features[]             = 'motion:interact';
			}
			if ( isset( $hover['magnetic'] ) ) {
				$data['data-neco-magnetic'] = self::number( $hover['magnetic'] );
				$features[]                 = 'motion:interact';
			}
			if ( isset( $hover['axis'] ) ) {
				$classes[]  = 'is-flip-' . $hover['axis'];
				$features[] = 'motion:interact';
			}
			if ( ! empty( $hover['css'] ) ) {
				$features[] = 'motion:interact';
				if ( ! empty( $hover['color'] ) ) {
					$style[] = '--neco-hv-color:' . $hover['color'];
				}
			}
			if ( isset( $hover['url'] ) || isset( $hover['text'] ) ) {
				$features[] = 'motion:interact';
			}
			if ( isset( $hover['text'] ) ) {
				$data['data-neco-tooltip']     = $hover['text'];
				$data['data-neco-tooltip-pos'] = $hover['position'];
			}
		}

		if ( isset( $groups['special'] ) ) {
			$special    = $groups['special'];
			$motion     = true;
			$classes[]  = 'neco-sp-' . $special['key'];
			$features[] = 'motion:special';
			switch ( $special['key'] ) {
				case 'line-draw':
					$data['data-neco-draw'] = $special['mode'];
					$style[]                = '--neco-draw-dur:' . $special['duration'] . 'ms';
					break;
				case 'marquee':
					$data['data-neco-marquee'] = (string) $special['speed'];
					$style[]                   = '--neco-mq-gap:' . $special['gap'] . 'px';
					if ( 'right' === $special['direction'] ) {
						$classes[] = 'is-mq-right';
					}
					if ( $special['pause'] ) {
						$classes[] = 'is-mq-pause';
					}
					break;
				case 'video':
					$data['data-neco-scroll-video'] = (string) $special['length'];
					break;
				default:
					$data['data-neco-horizontal'] = $special['mobile'] ? 'all' : 'desktop';
					if ( ! empty( $special['width'] ) ) {
						$style[] = '--neco-hz-w:' . (int) $special['width'] . 'px';
					}
					$style[] = '--neco-hz-w-sp:' . (int) ( $special['widthMobile'] ?? 80 ) . 'vw';
			}
			if ( $special['mobileOff'] ?? false ) {
				$off[] = 'sp';
			}
		}

		if ( isset( $groups['click'] ) ) {
			$classes[]  = 'neco-ck-' . $groups['click']['key'];
			$features[] = 'motion:interact';
			$motion     = $motion || 'ripple' === $groups['click']['key'];
		}

		if ( isset( $groups['count'] ) ) {
			$classes[]               = 'neco-ct';
			$data['data-neco-count'] = (string) $groups['count']['duration'];
			$features[]              = 'motion:interact';
		}

		if ( isset( $groups['static'] ) ) {
			$static     = $groups['static'];
			$features[] = 'motion:static';
			if ( isset( $static['blend'] ) ) {
				$classes[] = 'neco-st-blend';
				$style[]   = '--neco-blend:' . $static['blend'];
			}
			if ( isset( $static['filter'] ) ) {
				$classes[] = 'neco-st-filter';
				$style[]   = '--neco-st-filter:' . $static['filter'];
			}
			if ( isset( $static['glow'] ) ) {
				$classes[] = 'neco-st-glow';
				$style[]   = '--neco-glow-size:' . $static['glow']['size'];
				$style[]   = '--neco-glow-color:' . $static['glow']['color'];
			}
			if ( isset( $static['overlay'] ) ) {
				$classes[] = 'neco-st-overlay';
				$style[]   = '--neco-overlay:' . $static['overlay']['background'];
				$style[]   = '--neco-overlay-o:' . self::number( $static['overlay']['opacity'] );
			}
			if ( isset( $static['mask'] ) ) {
				$classes[] = 'neco-st-mask';
				$style[]   = '--neco-mask:' . $static['mask'];
			}
			if ( isset( $static['textMask'] ) ) {
				$classes[] = 'neco-st-textmask';
				$style[]   = '--neco-textmask:' . $static['textMask'];
			}
			if ( isset( $static['offset'] ) ) {
				$classes[] = 'neco-st-offset';
				foreach ( $static['offset'] as $axis => $value ) {
					$style[] = '--neco-o' . $axis . ':' . ( 'z' === $axis ? (int) $value : (int) $value . 'px' );
				}
			}
			if ( isset( $static['focal'] ) ) {
				$classes[] = 'neco-st-focal';
				$style[]   = '--neco-focal:' . $static['focal'];
			}
			if ( isset( $static['hover'] ) ) {
				foreach ( $static['hover'] as $part => $color ) {
					$classes[] = 'neco-hl-' . $part;
					$style[]   = '--neco-hl-' . $part . ':' . $color;
				}
			}
			if ( isset( $static['glass'] ) ) {
				$classes[] = 'neco-st-glass';
				$style[]   = '--neco-glass-blur:' . $static['glass']['blur'] . 'px';
				$style[]   = '--neco-glass-alpha:' . self::number( $static['glass']['alpha'] );
				if ( ! empty( $static['glass']['edge'] ) ) {
					$classes[] = 'is-glass-edge';
				}
			}
			if ( isset( $static['grain'] ) ) {
				$classes[] = 'neco-st-grain';
				$style[]   = '--neco-grain-o:' . self::number( $static['grain'] );
			}
			if ( isset( $static['pattern'] ) ) {
				$classes[] = 'neco-st-pattern';
				$classes[] = 'is-pattern-' . $static['pattern']['kind'];
				$style[]   = '--neco-pat-a:' . $static['pattern']['a'];
				$style[]   = '--neco-pat-b:' . $static['pattern']['b'];
				$style[]   = '--neco-pat-size:' . $static['pattern']['size'] . 'px';
			}
			if ( isset( $static['divider'] ) ) {
				$divider   = $static['divider'];
				$svg       = rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 100" preserveAspectRatio="none"><path d="' . Fx::DIVIDERS[ $divider['shape'] ] . '"/></svg>' );
				$classes[] = 'neco-st-divider';
				$classes[] = 'is-divider-' . $divider['position'];
				if ( $divider['flip'] ) {
					$classes[] = 'is-divider-flip';
				}
				$style[] = '--neco-div-mask:url("data:image/svg+xml,' . $svg . '")';
				$style[] = '--neco-div-color:' . $divider['color'];
				$style[] = '--neco-div-h:' . $divider['height'] . 'px';
			}
			if ( isset( $static['layered'] ) ) {
				$classes[] = 'neco-st-layered';
				$style[]   = '--neco-layer-offset:' . $static['layered']['offset'] . 'px';
				$style[]   = '--neco-layer-color:' . $static['layered']['color'];
				$style[]   = '--neco-layer-blend:' . $static['layered']['blend'];
			}
		}

		if ( $motion ) {
			$classes[] = 'neco-fx-m';
		}
		if ( in_array( 'transform', $flags, true ) ) {
			$classes[] = 'neco-fx-t';
		}
		if ( in_array( 'filter', $flags, true ) ) {
			$classes[] = 'neco-fx-f';
		}
		if ( $off ) {
			$data['data-neco-off'] = implode( ' ', array_unique( $off ) );
		}

		return array(
			'classes'  => array_values( array_unique( $classes ) ),
			'data'     => $data,
			'style'    => $style,
			'features' => array_values( array_unique( $features ) ),
		);
	}

	/**
	 * Format a numeric CSS value.
	 *
	 * @param float $value Value to process.
	 */
	private static function number( float $value ): string {
		return rtrim( rtrim( number_format( $value, 3, '.', '' ), '0' ), '.' );
	}
}
