<?php
/**
 * Interactivity API for the interactive M2 blocks (design §2.2, §7.3.1 "静的＋Interactivity"):
 * gallery, before-after, hotspot, slider, flip-card and modal.
 *
 * The saved markup of the blocks does not change (no block validation errors, no
 * deprecations). When a block is rendered, this class adds the Interactivity directives and
 * the controls that only make sense with JavaScript (buttons, the range input, the dialog).
 * Those controls carry `hidden` until the store hydrates the block (`context.ready`), and the
 * content stays readable without JavaScript.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

use WP_HTML_Tag_Processor;

defined( 'ABSPATH' ) || exit;

/**
 * Adds Interactivity directives at render time.
 */
final class Interactive {

	/**
	 * Attach the render filters.
	 */
	public static function hooks(): void {
		add_filter( 'render_block_neco/gallery', array( self::class, 'gallery' ), 10, 2 );
		add_filter( 'render_block_neco/before-after', array( self::class, 'before_after' ), 10, 2 );
		add_filter( 'render_block_neco/hotspot', array( self::class, 'hotspot' ), 10, 2 );
		add_filter( 'render_block_neco/slider', array( self::class, 'slider' ), 10, 2 );
		add_filter( 'render_block_neco/flip-card', array( self::class, 'flip_card' ), 10, 2 );
		add_filter( 'render_block_neco/modal', array( self::class, 'modal' ), 10, 2 );
		add_filter( 'render_block_neco/calculator', array( self::class, 'client_values' ), 10, 2 );
		add_filter( 'render_block_neco/frames', array( self::class, 'client_values' ), 10, 2 );
	}

	/**
	 * Preserve saved fallback values whose derived state exists only in JavaScript.
	 *
	 * @param string $html Saved HTML.
	 * @param array  $block Parsed block.
	 * @return string
	 */
	public static function client_values( string $html, array $block ): string {
		$tags = new WP_HTML_Tag_Processor( $html );
		while ( $tags->next_tag() ) {
			if ( 'neco/calculator' === ( $block['blockName'] ?? '' ) ) {
				$value = $tags->get_attribute( 'data-wp-text' );
				if ( in_array( $value, array( 'state.result', 'state.inputValue' ), true ) ) {
					$tags->remove_attribute( 'data-wp-text' );
					$tags->set_attribute( 'data-wp-watch', 'callbacks.' . ( 'state.result' === $value ? 'renderResult' : 'renderInput' ) );
				}
			} elseif ( 'state.src' === $tags->get_attribute( 'data-wp-bind--src' ) ) {
				$tags->remove_attribute( 'data-wp-bind--src' );
				$tags->set_attribute( 'data-wp-watch', 'callbacks.renderFrame' );
			}
		}
		return $tags->get_updated_html();
	}

	/**
	 * Context attribute value.
	 *
	 * @param array<string,mixed> $context Context.
	 */
	private static function context( array $context ): string {
		return (string) wp_json_encode( $context, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE );
	}

	/**
	 * Add the store namespace, context and directives to the wrapper (first tag).
	 *
	 * @param string               $html       Block HTML.
	 * @param string               $store      Store namespace.
	 * @param array<string,mixed>  $context    Context.
	 * @param array<string,string> $directives Extra wrapper attributes.
	 */
	private static function wrap( string $html, string $store, array $context, array $directives = array() ): string {
		$tags = new WP_HTML_Tag_Processor( $html );
		if ( ! $tags->next_tag() ) {
			return $html;
		}
		$tags->set_attribute( 'data-wp-interactive', $store );
		$tags->set_attribute( 'data-wp-context', self::context( $context ) );
		$tags->set_attribute( 'data-wp-class--is-neco-ready', 'context.ready' );
		foreach ( $directives as $name => $value ) {
			$tags->set_attribute( $name, $value );
		}
		return $tags->get_updated_html();
	}

	/**
	 * Insert markup before the closing tag of the wrapper.
	 *
	 * @param string $html   Block HTML.
	 * @param string $insert Markup.
	 */
	private static function append( string $html, string $insert ): string {
		$html = rtrim( $html );
		$pos  = strrpos( $html, '</' );
		return false === $pos ? $html . $insert : substr( $html, 0, $pos ) . $insert . substr( $html, $pos );
	}

	/**
	 * Gallery: links open the lightbox.
	 *
	 * @param string              $html  Block HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public static function gallery( string $html, array $block ): string {
		unset( $block );
		$slider = false !== strpos( $html, 'is-layout-slider' );
		if ( false === strpos( $html, 'has-lightbox' ) && ! $slider ) {
			return $html;
		}
		if ( $slider ) {
			// 横スライド: previous / next under the row.
			$html = self::append(
				$html,
				sprintf(
					'<div class="neco-gallery__nav" hidden data-wp-bind--hidden="!context.ready"><button type="button" class="neco-gallery__prev" aria-label="%1$s" data-wp-on--click="actions.scroll">‹</button><button type="button" class="neco-gallery__next" aria-label="%2$s" data-wp-on--click="actions.scroll">›</button></div>',
					esc_attr__( '前の画像', 'wp-neco' ),
					esc_attr__( '次の画像', 'wp-neco' )
				)
			);
		}
		$html  = self::wrap( $html, 'neco/gallery', array( 'ready' => false ), array( 'data-wp-init' => 'callbacks.init' ) );
		$tags  = new WP_HTML_Tag_Processor( $html );
		$index = 0;
		while ( $tags->next_tag( array( 'class_name' => 'neco-gallery__link' ) ) ) {
			$tags->set_attribute( 'data-wp-context', self::context( array( 'index' => $index++ ) ) );
			$tags->set_attribute( 'data-wp-on--click', 'actions.open' );
		}
		return $tags->get_updated_html();
	}

	/**
	 * Before / after: a range input over the images moves the boundary.
	 *
	 * @param string              $html  Block HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public static function before_after( string $html, array $block ): string {
		if ( false === strpos( $html, 'neco-ba__after' ) || false === strpos( $html, '<img' ) ) {
			return $html;
		}
		$pos      = max( 0, min( 100, (int) ( $block['attrs']['position'] ?? 50 ) ) );
		$vertical = 'vertical' === ( $block['attrs']['orientation'] ?? 'horizontal' );
		$html     = self::wrap(
			$html,
			'neco/before-after',
			array(
				'pos'       => $pos,
				'posCss'    => $pos . '%',
				'valueText' => $pos . '%',
				'ready'     => false,
			),
			array(
				'data-wp-init'                 => 'callbacks.init',
				'data-wp-style----neco-ba-pos' => 'context.posCss',
			)
		);
		$range    = sprintf(
			'<input type="range" class="neco-ba__range" min="0" max="100" step="1" value="%1$d" aria-label="%2$s"%3$s hidden data-wp-bind--hidden="!context.ready" data-wp-bind--value="context.pos" data-wp-bind--aria-valuetext="context.valueText" data-wp-on--input="actions.move"><span class="neco-ba__handle" aria-hidden="true" hidden data-wp-bind--hidden="!context.ready"></span>',
			$pos,
			esc_attr__( '比較の境目の位置', 'wp-neco' ),
			$vertical ? ' aria-orientation="vertical"' : ''
		);
		return self::append( $html, $range );
	}

	/**
	 * Hotspots: each marker becomes a button that toggles its explanation.
	 *
	 * @param string              $html  Block HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public static function hotspot( string $html, array $block ): string {
		unset( $block );
		if ( false === strpos( $html, 'neco-hotspot__spot' ) ) {
			return $html;
		}
		$base  = wp_unique_id( 'neco-hotspot-' );
		$index = 0;
		// Marker span → keep (shown without JS) and add a button next to it. The marker's
		// attributes vary by version (data-index was added later; attribute order may
		// differ), so they are read one by one instead of matched as a fixed string.
		$html = (string) preg_replace_callback(
			'#<span((?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*(?:="[^"]*")?)*)\s*></span>(\s*)<span class="neco-hotspot__content">(\s*<strong class="neco-hotspot__title">(.*?)</strong>)?#s',
			static function ( array $m ) use ( $base, &$index ): string {
				$attrs = self::marker_attributes( $m[1] );
				if ( null === $attrs ) {
					return $m[0];
				}
				$i     = $index++;
				$id    = $base . '-' . $i;
				$title = wp_strip_all_tags( html_entity_decode( $m[4] ?? '', ENT_QUOTES ) );
				$label = $attrs['data-label'] ?? (string) ( $i + 1 );
				return sprintf(
					'<span%1$s data-wp-bind--hidden="context.ready"></span><button type="button" class="neco-hotspot__button" aria-controls="%2$s" aria-expanded="false" aria-label="%3$s" hidden data-wp-context="%4$s" data-wp-bind--hidden="!context.ready" data-wp-bind--aria-expanded="state.isOpen" data-wp-on--click="actions.toggle">%5$s</button>%6$s<span class="neco-hotspot__content" id="%2$s" data-wp-context="%4$s" data-wp-bind--hidden="state.isClosed">%7$s',
					$m[1],
					esc_attr( $id ),
					esc_attr( ( $i + 1 ) . '. ' . $title ),
					esc_attr( self::context( array( 'i' => $i ) ) ),
					esc_html( html_entity_decode( $label, ENT_QUOTES ) ),
					$m[2],
					$m[3] ?? ''
				);
			},
			$html
		);
		return self::wrap(
			$html,
			'neco/hotspot',
			array(
				'open'  => -1,
				'ready' => false,
			),
			array(
				'data-wp-init'        => 'callbacks.init',
				'data-wp-on--keydown' => 'actions.keydown',
			)
		);
	}

	/**
	 * Attributes of a hotspot marker span, or null when the span is not a marker (or was
	 * already turned into one with a button).
	 *
	 * @param string $raw Attribute string of the span.
	 * @return array<string,string>|null
	 */
	public static function marker_attributes( string $raw ): ?array {
		preg_match_all( '#([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:="([^"]*)")?#', $raw, $found, PREG_SET_ORDER );
		$attrs = array();
		foreach ( $found as $attr ) {
			$attrs[ strtolower( $attr[1] ) ] = $attr[2] ?? '';
		}
		$classes = preg_split( '/\s+/', trim( $attrs['class'] ?? '' ) );
		if ( ! in_array( 'neco-hotspot__marker', $classes, true ) || isset( $attrs['data-wp-bind--hidden'] ) ) {
			return null;
		}
		return $attrs;
	}

	/**
	 * Slider: previous / next, one dot per page, autoplay with a pause button.
	 *
	 * @param string              $html  Block HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public static function slider( string $html, array $block ): string {
		$tags = new WP_HTML_Tag_Processor( $html );
		if ( ! $tags->next_tag() ) {
			return $html;
		}
		$options = json_decode( (string) $tags->get_attribute( 'data-neco-slider' ), true );
		if ( ! is_array( $options ) || ( isset( $block['innerBlocks'] ) && count( $block['innerBlocks'] ) < 2 ) ) {
			return $html;
		}
		$context  = array(
			'ready'     => false,
			'page'      => 0,
			'pageCount' => 1,
			'paused'    => ! empty( $options['autoplay'] ) ? false : true,
			'hold'      => false,
			'autoplay'  => ! empty( $options['autoplay'] ),
			'interval'  => max( 1, (float) ( $options['interval'] ?? 5 ) ),
			'loop'      => ! empty( $options['loop'] ),
			'visible'   => true,
		);
		$html     = self::wrap(
			$html,
			'neco/slider',
			$context,
			array(
				'data-wp-init'             => 'callbacks.init',
				'data-wp-on--pointerenter' => 'actions.holdOn',
				'data-wp-on--pointerleave' => 'actions.holdOff',
				'data-wp-on--focusin'      => 'actions.holdOn',
				'data-wp-on--focusout'     => 'actions.focusOut',
				'data-wp-watch'            => 'callbacks.autoplay',
			)
		);
		$controls = '<div class="neco-slider__controls" hidden data-wp-bind--hidden="!context.ready">';
		if ( ! empty( $options['arrows'] ) ) {
			$controls .= sprintf( '<button type="button" class="neco-slider__button is-prev" aria-label="%s" data-wp-on--click="actions.prev" data-wp-bind--disabled="state.atStart">‹</button>', esc_attr__( '前へ', 'wp-neco' ) );
		}
		if ( ! empty( $options['dots'] ) ) {
			$controls .= '<ul class="neco-slider__dots"><template data-wp-each--item="state.pages"><li><button type="button" class="neco-slider__dot" data-wp-bind--aria-label="state.dotLabel" data-wp-bind--aria-current="state.isCurrent" data-wp-on--click="actions.goTo"></button></li></template></ul>';
		}
		if ( ! empty( $options['arrows'] ) ) {
			$controls .= sprintf( '<button type="button" class="neco-slider__button is-next" aria-label="%s" data-wp-on--click="actions.next" data-wp-bind--disabled="state.atEnd">›</button>', esc_attr__( '次へ', 'wp-neco' ) );
		}
		if ( ! empty( $options['autoplay'] ) ) {
			$controls .= '<button type="button" class="neco-slider__button is-pause" data-wp-on--click="actions.togglePause" data-wp-bind--aria-pressed="context.paused" data-wp-bind--aria-label="state.pauseLabel" data-wp-text="state.pauseText"></button>';
		}
		$controls .= '</div><p class="screen-reader-text" aria-live="polite" data-wp-text="state.status"></p>';
		$html      = self::append( $html, $controls );
		// The track handles arrow keys.
		$tags = new WP_HTML_Tag_Processor( $html );
		if ( $tags->next_tag( array( 'class_name' => 'neco-slider__track' ) ) ) {
			$tags->set_attribute( 'data-wp-on--keydown', 'actions.keydown' );
			$tags->set_attribute( 'data-wp-on--scroll', 'actions.scrolled' );
			$html = $tags->get_updated_html();
		}
		return $html;
	}

	/**
	 * Flip / expand card: a button on each face toggles the card; the hidden face is inert.
	 *
	 * @param string              $html  Block HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public static function flip_card( string $html, array $block ): string {
		if ( false === strpos( $html, 'neco-flip-card__front' ) || false === strpos( $html, 'neco-flip-card__back' ) ) {
			return $html;
		}
		$attrs  = $block['attrs'] ?? array();
		$expand = 'expand' === ( $attrs['mode'] ?? 'flip' );
		$label  = (string) ( $attrs['toggleLabel'] ?? '' );
		$label  = '' !== $label ? $label : __( '詳しく見る', 'wp-neco' );
		$id     = wp_unique_id( 'neco-flip-' );
		$html   = self::wrap(
			$html,
			'neco/flip-card',
			array(
				'flipped' => false,
				'hover'   => false,
				'expand'  => $expand,
				'ready'   => false,
			),
			array(
				'data-wp-init'              => 'callbacks.init',
				'data-wp-class--is-flipped' => 'context.flipped',
				'data-wp-on--pointerenter'  => 'actions.hoverOn',
				'data-wp-on--pointerleave'  => 'actions.hoverOff',
			)
		);
		$open   = sprintf(
			'<button type="button" class="neco-flip-card__toggle" hidden data-wp-bind--hidden="!context.ready" data-wp-on--click="actions.open"%1$s>%2$s</button>',
			$expand ? ' aria-controls="' . esc_attr( $id ) . '" aria-expanded="false" data-wp-bind--aria-expanded="context.flipped"' : '',
			esc_html( $label )
		);
		$close  = $expand ? '' : sprintf( '<button type="button" class="neco-flip-card__toggle" hidden data-wp-bind--hidden="!context.ready" data-wp-on--click="actions.close">%s</button>', esc_html__( '表に戻る', 'wp-neco' ) );

		$tags = new WP_HTML_Tag_Processor( $html );
		while ( $tags->next_tag() ) {
			if ( $tags->has_class( 'neco-flip-card__front' ) ) {
				$tags->set_attribute( 'data-wp-bind--inert', 'state.frontInert' );
			} elseif ( $tags->has_class( 'neco-flip-card__back' ) ) {
				$tags->set_attribute( 'data-wp-bind--inert', 'state.backInert' );
				if ( $expand && ! $tags->get_attribute( 'id' ) ) {
					$tags->set_attribute( 'id', $id );
				}
				break;
			}
		}
		$html = $tags->get_updated_html();
		// Put the buttons at the end of each face (the faces are the first two inner groups).
		$html = self::insert_into_class( $html, 'neco-flip-card__front', $open );
		if ( '' !== $close ) {
			$html = self::insert_into_class( $html, 'neco-flip-card__back', $close );
		}
		return $html;
	}

	/**
	 * Insert markup at the end of the first element with a class (matching nested <div>s).
	 *
	 * @param string $html   HTML.
	 * @param string $class_name Class name.
	 * @param string $insert Markup.
	 */
	private static function insert_into_class( string $html, string $class_name, string $insert ): string {
		if ( ! preg_match( '#<(div|section|article)\b[^>]*class="[^"]*\b' . preg_quote( $class_name, '#' ) . '\b[^"]*"[^>]*>#', $html, $m, PREG_OFFSET_CAPTURE ) ) {
			return $html;
		}
		$tag   = $m[1][0];
		$start = $m[0][1] + strlen( $m[0][0] );
		$depth = 1;
		$pos   = $start;
		while ( $depth > 0 && preg_match( '#<(/?)' . $tag . '\b[^>]*>#', $html, $t, PREG_OFFSET_CAPTURE, $pos ) ) {
			$depth += '/' === $t[1][0] ? -1 : 1;
			$pos    = $t[0][1] + ( 0 === $depth ? 0 : strlen( $t[0][0] ) );
		}
		return 0 === $depth ? substr( $html, 0, $pos ) . $insert . substr( $html, $pos ) : $html;
	}

	/**
	 * Modal: the label becomes a button and the content a native <dialog>.
	 * Without JavaScript the dialog content is shown in place (noscript style).
	 *
	 * @param string              $html  Block HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public static function modal( string $html, array $block ): string {
		if ( false === strpos( $html, 'neco-modal__dialog' ) ) {
			return $html;
		}
		$id       = wp_unique_id( 'neco-modal-' );
		$backdrop = ! empty( $block['attrs']['closeOnBackdrop'] );
		// Label <span> → <button>.
		$html = (string) preg_replace(
			'#<span class="neco-modal__open">(.*?)</span>#s',
			'<button type="button" class="neco-modal__open" aria-haspopup="dialog" aria-controls="' . esc_attr( $id ) . '" data-wp-on--click="actions.open">$1</button>',
			$html,
			1
		);
		// Content <div> → <dialog> (the matching closing tag is the last </div> before the wrapper's).
		$open = strpos( $html, '<div class="neco-modal__dialog">' );
		if ( false === $open ) {
			return $html;
		}
		$wrapper_close = strrpos( $html, '</div>' );
		$inner_close   = false !== $wrapper_close ? strrpos( substr( $html, 0, $wrapper_close ), '</div>' ) : false;
		if ( false === $inner_close || $inner_close < $open ) {
			return $html;
		}
		$has_title = (bool) preg_match( '#<h2 class="neco-modal__title">#', $html );
		$dialog    = sprintf(
			'<dialog class="neco-modal__dialog" id="%1$s"%2$s data-wp-on--click="actions.backdrop" data-wp-on--close="actions.closed"><button type="button" class="neco-modal__close" aria-label="%3$s" data-wp-on--click="actions.close">×</button>',
			esc_attr( $id ),
			$has_title ? ' aria-labelledby="' . esc_attr( $id ) . '-title"' : ' aria-label="' . esc_attr( wp_strip_all_tags( (string) ( $block['attrs']['buttonText'] ?? '' ) ) ) . '"',
			esc_attr__( '閉じる', 'wp-neco' )
		);
		$html      = substr( $html, 0, $inner_close ) . '</dialog>' . substr( $html, $inner_close + 6 );
		$html      = substr_replace( $html, $dialog, $open, strlen( '<div class="neco-modal__dialog">' ) );
		if ( $has_title ) {
			$html = (string) preg_replace( '#<h2 class="neco-modal__title">#', '<h2 class="neco-modal__title" id="' . esc_attr( $id ) . '-title">', $html, 1 );
		}
		static $noscript = false;
		if ( ! $noscript ) {
			$noscript = true;
			$html    .= '<noscript><style>.wp-block-neco-modal .neco-modal__dialog{display:block;position:static;margin:1rem 0}.wp-block-neco-modal .neco-modal__open,.wp-block-neco-modal .neco-modal__close{display:none}</style></noscript>';
		}
		return self::wrap(
			$html,
			'neco/modal',
			array(
				'backdrop' => $backdrop,
				'ready'    => false,
			),
			array( 'data-wp-init' => 'callbacks.init' )
		);
	}
}
