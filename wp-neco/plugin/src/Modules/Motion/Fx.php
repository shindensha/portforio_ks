<?php
/**
 * Validation of the necoFx block attribute (design §7.2.3).
 *
 * Stored shape (schema 1):
 *   {
 *     "v": 1,
 *     "anim":     [ { "id": "a1", "trigger": "inview|load|visible|scroll", "effect": "reveal.fade-up", "params": {...} } ],
 *     "interact": [ { "id": "i1", "trigger": "hover", "effect": "hover.zoom", "params": {...} } ],
 *     "static":   { "blend": "multiply", "filter": "sepia", "glow": {...}, "overlay": {...}, "mask": {...} },
 *     "devices":  { "mobile": { "off": [ "a1" ] } }
 *   }
 *
 * normalize() returns one entry per effect group (reveal, loop, parallax, hover, static), because
 * the groups compose through separate CSS variables and a second effect of the same group would
 * overwrite the first. Anything unknown or invalid is dropped.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

use WPNeco\Core\Security\Sanitizer;

defined( 'ABSPATH' ) || exit;

/**
 * Validation of the necoFx block attribute (design §7.2.3).
 */
final class Fx {

	public const SCHEMA = 1;

	public const BLEND = array( 'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'soft-light', 'hard-light', 'difference', 'exclusion', 'luminosity' );

	/** Filter presets: slug => CSS filter value. */
	public const FILTERS = array(
		'grayscale' => 'grayscale(1)',
		'sepia'     => 'sepia(0.75)',
		'vintage'   => 'sepia(0.35) contrast(1.08) saturate(0.85) brightness(1.04)',
		'soft'      => 'blur(2px)',
		'blur'      => 'blur(6px)',
		'bright'    => 'brightness(1.18)',
		'dark'      => 'brightness(0.62)',
		'contrast'  => 'contrast(1.3)',
		'vivid'     => 'saturate(1.6)',
		'muted'     => 'saturate(0.55)',
		'cool'      => 'hue-rotate(-12deg) saturate(1.1)',
		'warm'      => 'sepia(0.2) saturate(1.2) hue-rotate(-6deg)',
		'invert'    => 'invert(1)',
	);

	/** Shape masks: slug => clip-path. */
	public const MASKS = array(
		'circle'   => 'circle(50% at 50% 50%)',
		'ellipse'  => 'ellipse(50% 50% at 50% 50%)',
		'rounded'  => 'inset(0 round 12%)',
		'arch'     => 'inset(0 round 50% 50% 0 0)',
		'pill'     => 'inset(0 round 9999px)',
		'triangle' => 'polygon(50% 0, 100% 100%, 0 100%)',
		'diamond'  => 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
		'pentagon' => 'polygon(50% 0, 100% 38%, 82% 100%, 18% 100%, 0 38%)',
		'hexagon'  => 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)',
		'octagon'  => 'polygon(30% 0, 70% 0, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0 70%, 0 30%)',
		'star'     => 'polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
		'heart'    => 'polygon(50% 18%, 61% 6%, 76% 2%, 90% 8%, 98% 22%, 98% 38%, 90% 54%, 50% 96%, 10% 54%, 2% 38%, 2% 22%, 10% 8%, 24% 2%, 39% 6%)',
		'blob'     => 'polygon(48% 2%, 70% 6%, 88% 20%, 98% 42%, 94% 66%, 80% 86%, 56% 98%, 32% 94%, 12% 80%, 2% 58%, 6% 32%, 22% 12%)',
		'wave'     => 'polygon(0 6%, 12% 0, 25% 5%, 38% 0, 50% 5%, 62% 0, 75% 5%, 88% 0, 100% 6%, 100% 94%, 88% 100%, 75% 95%, 62% 100%, 50% 95%, 38% 100%, 25% 95%, 12% 100%, 0 94%)',
		'slant'    => 'polygon(0 0, 100% 8%, 100% 100%, 0 92%)',
	);

	/** Blocks whose text can be split into characters or words. */
	public const SPLIT_BLOCKS = array( 'core/heading', 'core/paragraph', 'core/post-title', 'core/site-title', 'core/site-tagline', 'core/quote', 'core/pullquote', 'core/verse', 'neco/heading', 'neco/shaped-cover', 'neco/split-cover', 'neco/image-text-box', 'neco/pinned' );

	/** Blocks whose direct children can appear one after another. */
	public const STAGGER_BLOCKS = array( 'core/group', 'core/columns', 'core/gallery', 'core/buttons', 'core/list', 'core/post-template', 'core/social-links', 'neco/container' );

	/** Default effect ids per group (the editor uses the same ids). */
	/**
	 * Hover looks drawn by interact.css alone (adapted from MIT-licensed skills, see docs/provenance.md).
	 */
	public const CSS_HOVERS = array( 'glow', 'gradient-border', 'underline', 'fill', 'press', 'icon-spin', 'glass-frost', 'shine-sweep' );

	public const GROUP_IDS = array(
		'reveal'     => 'rv',
		'loop'       => 'lp',
		'parallax'   => 'px',
		'bgParallax' => 'bg',
		'sticky'     => 'st',
		'hover'      => 'hv',
		'blurReveal' => 'sr',
		'pin'        => 'pn',
		'click'      => 'ck',
		'count'      => 'ct',
		'special'    => 'sp',
	);

	/** Shaped edges: SVG paths in a 1440 × 100 box (drawn as a mask; the filled part is the shape). */
	public const DIVIDERS = array(
		'wave'     => 'M0 60 C240 100 480 100 720 60 S1200 20 1440 60 V100 H0Z',
		'curve'    => 'M0 100 Q720 0 1440 100Z',
		'tilt'     => 'M0 100 L1440 0 V100Z',
		'triangle' => 'M0 100 L720 0 L1440 100Z',
		'zigzag'   => 'M0 100 L0 60 L120 20 L240 60 L360 20 L480 60 L600 20 L720 60 L840 20 L960 60 L1080 20 L1200 60 L1320 20 L1440 60 V100Z',
		'arch'     => 'M0 100 V40 Q720 -40 1440 40 V100Z',
		'steps'    => 'M0 100 V70 H360 V40 H720 V70 H1080 V40 H1440 V100Z',
	);

	/** Effects of the "special" group (one per block): SVG drawing, marquee, scroll video, horizontal section. */
	public const SPECIAL = array( 'svg.line-draw', 'text.marquee', 'scroll.video', 'scroll.horizontal' );

	/** Entrances whose CSS lives in a block style (text and decoration or image and text move separately). */
	public const BLOCK_REVEALS = array( 'heading', 'cover' );

	public const PIN_ENTER  = array( 'none', 'fade', 'zoom-in', 'zoom-out', 'up', 'down', 'left', 'right', 'blur' );
	public const PIN_MIDDLE = array( 'stay', 'zoom-in', 'zoom-out', 'up', 'down', 'left', 'right', 'rotate', 'blur' );

	public const TRIGGERS_REVEAL = array( 'inview', 'load', 'slide', 'scene' );

	/**
	 * Effects.
	 *
	 * @var EffectRegistry
	 */
	private EffectRegistry $effects;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param EffectRegistry $effects Effect definitions.
	 */
	public function __construct( EffectRegistry $effects ) {
		$this->effects = $effects;
	}

	/**
	 * Normalize and validate the supplied values.
	 *
	 * @param mixed  $raw Attribute value.
	 * @param string $block_name Block the effects belong to.
	 * @return array<string,mixed> Normalized groups. Empty when there is nothing to apply.
	 */
	public function normalize( $raw, string $block_name = '' ): array {
		if ( ! is_array( $raw ) ) {
			return array();
		}
		$out = array();

		$mobile_off = array();
		if ( isset( $raw['devices']['mobile']['off'] ) && is_array( $raw['devices']['mobile']['off'] ) ) {
			foreach ( $raw['devices']['mobile']['off'] as $id ) {
				$clean = Sanitizer::id( $id );
				if ( null !== $clean ) {
					$mobile_off[ $clean ] = true;
				}
			}
		}

		foreach ( array( 'anim', 'interact' ) as $list ) {
			if ( empty( $raw[ $list ] ) || ! is_array( $raw[ $list ] ) ) {
				continue;
			}
			foreach ( array_slice( $raw[ $list ], 0, 12 ) as $item ) {
				$entry = $this->item( $item, $block_name );
				if ( null === $entry || isset( $out[ $entry['group'] ] ) ) {
					continue; // One effect per group.
				}
				$entry['mobileOff']     = isset( $mobile_off[ $entry['id'] ] );
				$out[ $entry['group'] ] = $entry;
			}
		}

		if ( isset( $raw['static'] ) && is_array( $raw['static'] ) ) {
			$static = $this->static_looks( $raw['static'] );
			if ( $static ) {
				$out['static'] = $static;
			}
		}
		return $out;
	}

	/**
	 * Timeline of an entrance (design §7.2.6): scope page / hero in ms, scene in %.
	 * Resolved start / end are stored by the editor; relations are kept for the editor only.
	 *
	 * @param mixed $raw Raw timeline.
	 * @return array{scope:string,start:int,end:int}|null
	 */
	public static function timeline( $raw ): ?array {
		if ( ! is_array( $raw ) ) {
			return null;
		}
		$scope = Sanitizer::enum( $raw['scope'] ?? '', array( 'page', 'hero', 'scene' ) );
		if ( null === $scope ) {
			return null;
		}
		$max   = 'scene' === $scope ? 100 : 20000;
		$start = (int) ( Sanitizer::number(
			$raw['start'] ?? 0,
			array(
				'min'     => 0,
				'max'     => $max,
				'integer' => true,
			)
		) ?? 0 );
		$end   = (int) ( Sanitizer::number(
			$raw['end'] ?? $start,
			array(
				'min'     => 0,
				'max'     => $max,
				'integer' => true,
			)
		) ?? $start );
		if ( $end <= $start ) {
			$end = min( $max, $start + ( 'scene' === $scope ? 10 : 600 ) );
		}
		$out = array(
			'scope' => $scope,
			'start' => $start,
			'end'   => $end,
		);
		if ( 'scene' === $scope ) {
			// Scroll-linked (default) or played over time; optional exit percent.
			$out['mode'] = 'time' === ( $raw['mode'] ?? '' ) ? 'time' : 'scrub';
			$exit        = isset( $raw['out'] ) && is_numeric( $raw['out'] ) ? (int) $raw['out'] : null;
			$out['out']  = null !== $exit && $exit >= $end ? min( 100, $exit ) : null;
		}
		return $out;
	}

	/**
	 * Normalize one effect against its registry definition.
	 *
	 * @param mixed  $item Item to process.
	 * @param string $block_name Registered block name.
	 * @return array<string,mixed>|null
	 */
	private function item( $item, string $block_name ): ?array {
		if ( ! is_array( $item ) || ! isset( $item['effect'] ) || ! is_string( $item['effect'] ) ) {
			return null;
		}
		$effect_id = $item['effect'];
		// Text effects are entrance effects with a fixed way of splitting the text.
		$aliases = array(
			'text.typing'       => 'reveal.typewriter',
			'text.split-reveal' => 'reveal.fade-up',
		);
		$alias   = $aliases[ $effect_id ] ?? null;
		$effect  = $this->effects->get( $alias ?? $effect_id );
		if ( null === $effect || 'ready' !== $effect['status'] ) {
			return null;
		}
		if ( ! $this->targets( $effect, $block_name ) ) {
			return null;
		}
		$params = isset( $item['params'] ) && is_array( $item['params'] ) ? $item['params'] : array();
		$prefix = strtok( $effect['id'], '.' );
		$key    = substr( $effect['id'], strlen( $prefix ) + 1 );
		$id     = Sanitizer::id( $item['id'] ?? '' ) ?? self::GROUP_IDS[ self::group_of( $prefix, $key ) ] ?? $prefix;

		// Block entrances (heading: text and decoration, cover: image and text) are reveal effects too.
		if ( in_array( $prefix, self::BLOCK_REVEALS, true ) ) {
			$key    = $prefix . '-' . $key;
			$prefix = 'reveal';
		}

		if ( 'text.count-up' === $effect_id ) {
			return array(
				'group'    => 'count',
				'id'       => Sanitizer::id( $item['id'] ?? '' ) ?? 'ct',
				'key'      => 'count-up',
				'effect'   => $effect,
				'duration' => (int) ( Sanitizer::number(
					$params['duration'] ?? 1600,
					array(
						'min'     => 200,
						'max'     => 10000,
						'integer' => true,
					)
				) ?? 1600 ),
			);
		}

		if ( in_array( $effect_id, self::SPECIAL, true ) ) {
			return $this->special( $effect_id, $effect, $params, Sanitizer::id( $item['id'] ?? '' ) ?? 'sp' );
		}

		switch ( $prefix ) {
			case 'click':
				return array(
					'group'  => 'click',
					'id'     => $id,
					'key'    => $key,
					'effect' => $effect,
				);

			case 'reveal':
				$trigger = Sanitizer::enum( $item['trigger'] ?? 'inview', self::TRIGGERS_REVEAL ) ?? 'inview';
				$split   = Sanitizer::enum( $params['split'] ?? 'none', array( 'none', 'chars', 'words' ) ) ?? 'none';
				if ( 'text.split-reveal' === $effect_id && 'none' === $split ) {
					$split = 'chars';
				}
				if ( 'heading-chars' === $key ) {
					$split = 'chars';
				}
				foreach ( $effect['flags'] ?? array() as $flag ) {
					if ( 'split:chars' === $flag ) {
						$split = 'chars-inline'; // Typewriter: characters appear in place.
					} elseif ( 'split:children' === $flag ) {
						$split = 'children';
					}
				}
				if ( 'children' === $split ) {
					if ( '' !== $block_name && ! in_array( $block_name, self::STAGGER_BLOCKS, true ) ) {
						$split = 'none';
					}
				} elseif ( 'none' !== $split && '' !== $block_name && ! in_array( $block_name, self::SPLIT_BLOCKS, true ) ) {
					$split = 'none';
				}
				return array(
					'group'    => 'reveal',
					'id'       => $id,
					'key'      => $key,
					'effect'   => $effect,
					'trigger'  => $trigger,
					'duration' => Sanitizer::number(
						$params['duration'] ?? null,
						array(
							'min'     => 0,
							'max'     => 20000,
							'integer' => true,
						)
					),
					'delay'    => Sanitizer::number(
						$params['delay'] ?? null,
						array(
							'min'     => 0,
							'max'     => 20000,
							'integer' => true,
						)
					),
					'distance' => isset( $params['distance'] ) ? Sanitizer::length(
						$params['distance'],
						array(
							'units' => array( 'px', 'rem', 'em', '%', 'vh', 'vw' ),
							'min'   => -2000,
							'max'   => 2000,
						)
					) : null,
					'easing'   => isset( $params['easing'] ) ? Sanitizer::easing( $params['easing'] ) : null,
					'split'    => $split,
					'timeline' => self::timeline( $item['timeline'] ?? null ),
					'stagger'  => Sanitizer::number(
						$params['stagger'] ?? null,
						array(
							'min'     => 0,
							'max'     => 2000,
							'integer' => true,
						)
					),
				);

			case 'loop':
				return array(
					'group'    => 'loop',
					'id'       => $id,
					'key'      => $key,
					'effect'   => $effect,
					'duration' => Sanitizer::number(
						$params['duration'] ?? null,
						array(
							'min'     => 100,
							'max'     => 60000,
							'integer' => true,
						)
					),
					'delay'    => Sanitizer::number(
						$params['delay'] ?? null,
						array(
							'min'     => 0,
							'max'     => 20000,
							'integer' => true,
						)
					),
					'strength' => Sanitizer::number(
						$params['strength'] ?? null,
						array(
							'min' => 0,
							'max' => 5,
						)
					),
					'easing'   => isset( $params['easing'] ) ? Sanitizer::easing( $params['easing'] ) : null,
				);

			case 'scroll':
				if ( 'zoom' === $key ) {
					// Scroll zoom is a parallax that only scales: from 100% to "to" while passing.
					$to = (float) ( Sanitizer::number(
						$params['to'] ?? 1.2,
						array(
							'min' => 0.5,
							'max' => 3,
						)
					) ?? 1.2 );
					return array(
						'group'  => 'parallax',
						'id'     => $id,
						'key'    => 'parallax',
						'effect' => $effect,
						'values' => array(
							'x'       => 0.0,
							'y'       => 0.0,
							'rotate'  => 0.0,
							'scale'   => round( ( $to - 1 ) * 100, 2 ),
							'opacity' => 'none',
						),
					);
				}
				if ( 'parallax' === $key ) {
					$values = array();
					foreach ( array(
						'x'      => 400,
						'y'      => 400,
						'rotate' => 1440,
						'scale'  => 500,
					) as $axis => $limit ) {
						$values[ $axis ] = (float) ( Sanitizer::number(
							$params[ $axis ] ?? 0,
							array(
								'min' => -$limit,
								'max' => $limit,
							)
						) ?? 0 );
					}
					$values['opacity'] = Sanitizer::enum( $params['opacity'] ?? 'none', array( 'none', 'in', 'out', 'inout' ) ) ?? 'none';
					return array(
						'group'  => 'parallax',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'values' => $values,
					);
				}
				if ( 'bg-parallax' === $key ) {
					return array(
						'group'    => 'bgParallax',
						'id'       => $id,
						'key'      => $key,
						'effect'   => $effect,
						'strength' => (float) ( Sanitizer::number(
							$params['strength'] ?? 25,
							array(
								'min' => 0,
								'max' => 100,
							)
						) ?? 25 ),
					);
				}
				if ( 'blur-reveal' === $key ) {
					return array(
						'group'    => 'blurReveal',
						'id'       => $id,
						'key'      => $key,
						'effect'   => $effect,
						'blur'     => (float) ( Sanitizer::number(
							$params['blur'] ?? 8,
							array(
								'min' => 0,
								'max' => 40,
							)
						) ?? 8 ),
						'start'    => (float) ( Sanitizer::number(
							$params['start'] ?? 80,
							array(
								'min' => 0,
								'max' => 100,
							)
						) ?? 80 ),
						'distance' => (float) ( Sanitizer::number(
							$params['distance'] ?? 40,
							array(
								'min' => 5,
								'max' => 100,
							)
						) ?? 40 ),
					);
				}
				if ( 'pin' === $key ) {
					$ratio = static fn( $v, int $d ): int => (int) ( Sanitizer::number(
						$v ?? $d,
						array(
							'min'     => 0,
							'max'     => 100,
							'integer' => true,
						)
					) ?? $d );
					return array(
						'group'          => 'pin',
						'id'             => $id,
						'key'            => $key,
						'effect'         => $effect,
						'distance'       => (int) ( Sanitizer::number(
							$params['distance'] ?? 240,
							array(
								'min'     => 100,
								'max'     => 1000,
								'integer' => true,
							)
						) ?? 240 ),
						'distanceMobile' => (int) ( Sanitizer::number(
							$params['distanceMobile'] ?? 160,
							array(
								'min'     => 100,
								'max'     => 1000,
								'integer' => true,
							)
						) ?? 160 ),
						'pinOnMobile'    => false !== ( $params['pinOnMobile'] ?? true ),
						'enter'          => Sanitizer::enum( $params['enter'] ?? 'fade', self::PIN_ENTER ) ?? 'fade',
						'enterRatio'     => $ratio( $params['enterRatio'] ?? null, 20 ),
						'middle'         => Sanitizer::enum( $params['middle'] ?? 'stay', self::PIN_MIDDLE ) ?? 'stay',
						'middleRatio'    => $ratio( $params['middleRatio'] ?? null, 60 ),
						'exit'           => Sanitizer::enum( $params['exit'] ?? 'fade', self::PIN_ENTER ) ?? 'fade',
						'exitRatio'      => $ratio( $params['exitRatio'] ?? null, 20 ),
						'strength'       => $ratio( $params['strength'] ?? null, 50 ),
						'mediaOnly'      => true === ( $params['mediaOnly'] ?? false ),
					);
				}
				if ( 'sticky' === $key ) {
					return array(
						'group'  => 'sticky',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'offset' => isset( $params['offset'] ) ? Sanitizer::length(
							$params['offset'],
							array(
								'units' => array( 'px', 'rem', 'vh' ),
								'min'   => 0,
								'max'   => 1000,
							)
						) : null,
					);
				}
				return null;

			case 'hover':
				$defaults = array(
					'zoom' => 1.08,
					'lift' => -6,
				);
				if ( 'blur-reveal' === $key ) {
					return array(
						'group'  => 'hover',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'scale'  => null,
						'lift'   => null,
						'blur'   => (float) ( Sanitizer::number(
							$params['blur'] ?? 10,
							array(
								'min' => 0,
								'max' => 40,
							)
						) ?? 10 ),
					);
				}
				if ( 'tilt' === $key ) {
					return array(
						'group'  => 'hover',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'scale'  => null,
						'lift'   => null,
						'tilt'   => (float) ( Sanitizer::number(
							$params['max'] ?? 10,
							array(
								'min' => 1,
								'max' => 30,
							)
						) ?? 10 ),
					);
				}
				if ( 'lens' === $key ) {
					return array(
						'group'  => 'hover',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'scale'  => null,
						'lift'   => null,
						'lens'   => array(
							'zoom' => (float) ( Sanitizer::number(
								$params['zoom'] ?? 2,
								array(
									'min' => 1.5,
									'max' => 5,
								)
							) ?? 2 ),
							'size' => (int) ( Sanitizer::number(
								$params['size'] ?? 160,
								array(
									'min'     => 60,
									'max'     => 400,
									'integer' => true,
								)
							) ?? 160 ),
						),
					);
				}
				if ( 'magnetic' === $key ) {
					return array(
						'group'    => 'hover',
						'id'       => $id,
						'key'      => $key,
						'effect'   => $effect,
						'scale'    => null,
						'lift'     => null,
						'magnetic' => (float) ( Sanitizer::number(
							$params['strength'] ?? 0.35,
							array(
								'min' => 0.05,
								'max' => 1,
							)
						) ?? 0.35 ),
					);
				}
				if ( 'flip' === $key ) {
					return array(
						'group'  => 'hover',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'scale'  => null,
						'lift'   => null,
						'axis'   => Sanitizer::enum( $params['axis'] ?? 'y', array( 'x', 'y' ) ) ?? 'y',
					);
				}
				if ( 'swap' === $key ) {
					$url = Sanitizer::url( $params['url'] ?? '' );
					if ( null === $url || '' === $url ) {
						return null;
					}
					return array(
						'group'  => 'hover',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'scale'  => null,
						'lift'   => null,
						'url'    => $url,
						'alt'    => (string) ( Sanitizer::text( $params['alt'] ?? '', array( 'maxLength' => 200 ) ) ?? '' ),
					);
				}
				if ( 'tooltip' === $key ) {
					$text = (string) ( Sanitizer::text( $params['text'] ?? '', array( 'maxLength' => 200 ) ) ?? '' );
					if ( '' === $text ) {
						return null;
					}
					return array(
						'group'    => 'hover',
						'id'       => $id,
						'key'      => $key,
						'effect'   => $effect,
						'scale'    => null,
						'lift'     => null,
						'text'     => $text,
						'position' => Sanitizer::enum( $params['position'] ?? 'top', array( 'top', 'bottom' ) ) ?? 'top',
					);
				}
				if ( in_array( $key, self::CSS_HOVERS, true ) ) {
					// CSS-only hover looks (interact.css); some take an accent colour.
					$color = isset( $params['color'] ) && '' !== $params['color'] ? Sanitizer::color( $params['color'] ) : null;
					return array(
						'group'  => 'hover',
						'id'     => $id,
						'key'    => $key,
						'effect' => $effect,
						'scale'  => null,
						'lift'   => null,
						'css'    => true,
						'color'  => $color,
					);
				}
				if ( ! isset( $defaults[ $key ] ) ) {
					return null;
				}
				return array(
					'group'  => 'hover',
					'id'     => $id,
					'key'    => $key,
					'effect' => $effect,
					'scale'  => 'zoom' === $key ? (float) ( Sanitizer::number(
						$params['scale'] ?? $defaults['zoom'],
						array(
							'min' => 0.5,
							'max' => 2,
						)
					) ?? $defaults['zoom'] ) : null,
					'lift'   => 'lift' === $key ? (float) ( Sanitizer::number(
						$params['lift'] ?? $defaults['lift'],
						array(
							'min' => -60,
							'max' => 60,
						)
					) ?? $defaults['lift'] ) : null,
				);
		}
		return null;
	}

	/**
	 * Normalize an effect of the "special" group.
	 *
	 * @param string              $effect_id Effect id.
	 * @param array<string,mixed> $effect    Definition.
	 * @param array<string,mixed> $params    Parameters.
	 * @param string              $id        Item id.
	 * @return array<string,mixed>
	 */
	private function special( string $effect_id, array $effect, array $params, string $id ): array {
		$base = array(
			'group'  => 'special',
			'id'     => $id,
			'key'    => substr( $effect_id, strpos( $effect_id, '.' ) + 1 ),
			'effect' => $effect,
		);
		switch ( $effect_id ) {
			case 'svg.line-draw':
				return $base + array(
					'duration' => (int) ( Sanitizer::number(
						$params['duration'] ?? 1800,
						array(
							'min'     => 200,
							'max'     => 20000,
							'integer' => true,
						)
					) ?? 1800 ),
					'mode'     => Sanitizer::enum( $params['mode'] ?? 'inview', array( 'inview', 'scroll' ) ) ?? 'inview',
				);
			case 'text.marquee':
				return $base + array(
					'speed'     => (int) ( Sanitizer::number(
						$params['speed'] ?? 80,
						array(
							'min'     => 5,
							'max'     => 2000,
							'integer' => true,
						)
					) ?? 80 ),
					'gap'       => (int) ( Sanitizer::number(
						$params['gap'] ?? 48,
						array(
							'min'     => 0,
							'max'     => 600,
							'integer' => true,
						)
					) ?? 48 ),
					'direction' => Sanitizer::enum( $params['direction'] ?? 'left', array( 'left', 'right' ) ) ?? 'left',
					'pause'     => true === ( $params['pauseOnHover'] ?? false ),
				);
			case 'scroll.video':
				return $base + array(
					'length' => (int) ( Sanitizer::number(
						$params['length'] ?? 200,
						array(
							'min'     => 100,
							'max'     => 1000,
							'integer' => true,
						)
					) ?? 200 ),
				);
			default: // scroll.horizontal.
				// Card width (PC px / phone % of the screen); 0 = the blocks keep their own width.
				return $base + array(
					'mobile'      => true === ( $params['mobile'] ?? false ),
					'width'       => (int) ( Sanitizer::number(
						$params['width'] ?? 0,
						array(
							'min'     => 0,
							'max'     => 1200,
							'integer' => true,
						)
					) ?? 0 ),
					'widthMobile' => (int) ( Sanitizer::number(
						$params['widthMobile'] ?? 80,
						array(
							'min'     => 40,
							'max'     => 100,
							'integer' => true,
						)
					) ?? 80 ),
				);
		}
	}

	/**
	 * Return the group containing the requested effect.
	 *
	 * @param string $prefix Prefix.
	 * @param string $key Storage or property key.
	 */
	private static function group_of( string $prefix, string $key ): string {
		switch ( $prefix ) {
			case 'reveal':
			case 'heading':
			case 'cover':
				return 'reveal';
			case 'loop':
				return 'loop';
			case 'hover':
				return 'hover';
			case 'click':
				return 'click';
			case 'scroll':
				$map = array(
					'bg-parallax' => 'bgParallax',
					'sticky'      => 'sticky',
					'blur-reveal' => 'blurReveal',
					'pin'         => 'pin',
				);
				return $map[ $key ] ?? 'parallax';
		}
		return 'reveal';
	}

	/**
	 * Return the permitted targets for the supplied effect.
	 *
	 * @param array<string,mixed> $effect Effect definition.
	 * @param string              $block_name Registered block name.
	 */
	private function targets( array $effect, string $block_name ): bool {
		$targets = $effect['targets'] ?? array( '*' );
		return in_array( '*', $targets, true ) || '' === $block_name || in_array( $block_name, $targets, true );
	}

	/**
	 * Normalize the static appearance effects.
	 *
	 * @param array<string,mixed> $raw Untrusted input value.
	 * @return array<string,mixed>
	 */
	private function static_looks( array $raw ): array {
		$out = array();

		$blend = Sanitizer::enum( $raw['blend'] ?? '', self::BLEND );
		if ( null !== $blend && 'normal' !== $blend ) {
			$out['blend'] = $blend;
		}

		$filter = Sanitizer::enum( $raw['filter'] ?? '', array_keys( self::FILTERS ) );
		if ( null !== $filter ) {
			$out['filter'] = self::FILTERS[ $filter ];
		}

		if ( isset( $raw['glow'] ) && is_array( $raw['glow'] ) ) {
			$size = Sanitizer::number(
				$raw['glow']['size'] ?? 12,
				array(
					'min'     => 1,
					'max'     => 80,
					'integer' => true,
				)
			);
			if ( null !== $size && $size > 0 ) {
				$out['glow'] = array(
					'size'  => $size . 'px',
					'color' => isset( $raw['glow']['color'] ) ? ( Sanitizer::color( $raw['glow']['color'] ) ?? 'currentColor' ) : 'currentColor',
				);
			}
		}

		if ( isset( $raw['overlay'] ) && is_array( $raw['overlay'] ) ) {
			$background = Sanitizer::sanitize( 'background', $raw['overlay']['gradient'] ?? '' );
			if ( is_string( $background ) && '' !== $background ) {
				$out['overlay'] = array(
					'background' => $background,
					'opacity'    => (float) ( Sanitizer::number(
						$raw['overlay']['opacity'] ?? 0.5,
						array(
							'min' => 0,
							'max' => 1,
						)
					) ?? 0.5 ),
				);
			}
		}

		if ( isset( $raw['textMask'] ) && is_array( $raw['textMask'] ) ) {
			$gradient = Sanitizer::gradient( $raw['textMask']['gradient'] ?? '' );
			if ( null !== $gradient && '' !== $gradient ) {
				$out['textMask'] = $gradient;
			}
		}

		if ( isset( $raw['glass'] ) && is_array( $raw['glass'] ) ) {
			$out['glass'] = array(
				'blur'  => (int) ( Sanitizer::number(
					$raw['glass']['blur'] ?? 12,
					array(
						'min'     => 0,
						'max'     => 40,
						'integer' => true,
					)
				) ?? 12 ),
				'alpha' => (float) ( Sanitizer::number(
					$raw['glass']['alpha'] ?? 0.35,
					array(
						'min' => 0,
						'max' => 1,
					)
				) ?? 0.35 ),
				// Specular edge highlight (glassmorphism skill, see docs/provenance.md).
				'edge'  => true === ( $raw['glass']['edge'] ?? false ),
			);
		}

		// Focal point of an image block (design bar "画像"): object-position of the image.
		if ( isset( $raw['focal'] ) && is_array( $raw['focal'] ) ) {
			$x = Sanitizer::number(
				$raw['focal']['x'] ?? null,
				array(
					'min' => 0,
					'max' => 1,
				)
			);
			$y = Sanitizer::number(
				$raw['focal']['y'] ?? null,
				array(
					'min' => 0,
					'max' => 1,
				)
			);
			if ( null !== $x && null !== $y ) {
				$out['focal'] = round( $x * 100, 1 ) . '% ' . round( $y * 100, 1 ) . '%';
			}
		}

		// Free placement inside a container (design E3): offset in px and stacking order.
		if ( isset( $raw['offset'] ) && is_array( $raw['offset'] ) ) {
			$offset = array();
			foreach ( array(
				'x' => 2000,
				'y' => 2000,
				'z' => 50,
			) as $axis => $limit ) {
				$value = Sanitizer::number(
					$raw['offset'][ $axis ] ?? null,
					array(
						'min'     => -$limit,
						'max'     => $limit,
						'integer' => true,
					)
				);
				if ( null !== $value && 0 !== (int) $value ) {
					$offset[ $axis ] = (int) $value;
				}
			}
			if ( $offset ) {
				$out['offset'] = $offset;
			}
		}

		// Colours while hovered / focused (design bar "ホバー" state).
		if ( isset( $raw['hover'] ) && is_array( $raw['hover'] ) ) {
			$hover = array();
			foreach ( array( 'text', 'background', 'border' ) as $part ) {
				$color = isset( $raw['hover'][ $part ] ) ? Sanitizer::color( $raw['hover'][ $part ] ) : null;
				if ( null !== $color ) {
					$hover[ $part ] = $color;
				}
			}
			if ( $hover ) {
				$out['hover'] = $hover;
			}
		}

		if ( isset( $raw['grain'] ) && is_array( $raw['grain'] ) ) {
			$out['grain'] = (float) ( Sanitizer::number(
				$raw['grain']['opacity'] ?? 0.18,
				array(
					'min' => 0.02,
					'max' => 0.8,
				)
			) ?? 0.18 );
		}

		if ( isset( $raw['layered'] ) && is_array( $raw['layered'] ) ) {
			$out['layered'] = array(
				'offset' => (int) ( Sanitizer::number(
					$raw['layered']['offset'] ?? 16,
					array(
						'min'     => -80,
						'max'     => 80,
						'integer' => true,
					)
				) ?? 16 ),
				'color'  => isset( $raw['layered']['color'] ) ? ( Sanitizer::color( $raw['layered']['color'] ) ?? 'currentColor' ) : 'currentColor',
				'blend'  => Sanitizer::enum( $raw['layered']['blend'] ?? 'normal', self::BLEND ) ?? 'normal',
			);
		}

		// Two-colour pattern background (dots, stripes, grid, checks, diagonal).
		if ( isset( $raw['pattern'] ) && is_array( $raw['pattern'] ) ) {
			$kind = Sanitizer::enum( $raw['pattern']['kind'] ?? '', array( 'dots', 'stripes', 'grid', 'checks', 'diagonal', 'waves' ) );
			if ( null !== $kind ) {
				$out['pattern'] = array(
					'kind' => $kind,
					'a'    => Sanitizer::color( $raw['pattern']['a'] ?? '' ) ?? 'rgba(0,0,0,0.08)',
					'b'    => Sanitizer::color( $raw['pattern']['b'] ?? '' ) ?? 'transparent',
					'size' => (int) ( Sanitizer::number(
						$raw['pattern']['size'] ?? 24,
						array(
							'min'     => 4,
							'max'     => 200,
							'integer' => true,
						)
					) ?? 24 ),
				);
			}
		}

		// Shaped edge (top / bottom) drawn with an SVG mask in the given colour.
		if ( isset( $raw['divider'] ) && is_array( $raw['divider'] ) ) {
			$shape = Sanitizer::enum( $raw['divider']['shape'] ?? '', array_keys( self::DIVIDERS ) );
			if ( null !== $shape ) {
				$out['divider'] = array(
					'shape'    => $shape,
					'position' => Sanitizer::enum( $raw['divider']['position'] ?? 'bottom', array( 'top', 'bottom', 'both' ) ) ?? 'bottom',
					'color'    => Sanitizer::color( $raw['divider']['color'] ?? '' ) ?? 'var(--wp--preset--color--base, #fff)',
					'height'   => (int) ( Sanitizer::number(
						$raw['divider']['height'] ?? 60,
						array(
							'min'     => 10,
							'max'     => 300,
							'integer' => true,
						)
					) ?? 60 ),
					'flip'     => true === ( $raw['divider']['flip'] ?? false ),
				);
			}
		}

		if ( isset( $raw['mask'] ) && is_array( $raw['mask'] ) ) {
			$shape = Sanitizer::enum( $raw['mask']['shape'] ?? '', array_keys( self::MASKS ) );
			if ( null !== $shape ) {
				$out['mask'] = self::MASKS[ $shape ];
			}
		}
		return $out;
	}
}
