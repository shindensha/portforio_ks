<?php
/**
 * WP-NECO スクロールシーン — server render (design §7.2.6, §7.3.1).
 *
 * The scene is a tall box (length = scroll distance in vh) with a sticky stage that holds the
 * child blocks. view.ts writes the scroll progress (0…1) to --neco-scene-progress and
 * data-neco-progress; the Motion runtime plays child effects whose timeline is in scroll %.
 * Without JavaScript, with reduced motion, or with "simplify on mobile" on phones, the stage
 * is not sticky and every child is shown in its final state.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 */

defined( 'ABSPATH' ) || exit;

$neco_length = max( 100, min( 2000, (int) ( $attributes['length'] ?? 300 ) ) );
$neco_mobile = (int) ( $attributes['lengthMobile'] ?? 0 );
$neco_mobile = $neco_mobile > 0 ? max( 100, min( 2000, $neco_mobile ) ) : $neco_length;
$neco_height = (string) ( $attributes['stageHeight'] ?? '100svh' );
if ( ! preg_match( '/^\d+(\.\d+)?(px|vh|svh|dvh|lvh|rem|%)$/', $neco_height ) ) {
	$neco_height = '100svh';
}
$neco_classes = array( 'is-stage-' . ( 'center' === ( $attributes['stageAlign'] ?? 'top' ) ? 'center' : 'top' ) );
if ( ! empty( $attributes['simplifyMobile'] ) ) {
	$neco_classes[] = 'is-simplify-mobile';
}
if ( ! empty( $attributes['showProgress'] ) ) {
	$neco_classes[] = 'has-progress';
}
if ( ! empty( $attributes['stack'] ) ) {
	$neco_classes[] = 'is-stacked';
}
// Backgrounds that switch along the scroll (design §8.5). The first one is shown without JS.
$neco_bg_transitions = array( 'none', 'fade', 'crossfade-zoom', 'zoom-in', 'zoom-out', 'blur', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'push-up', 'push-down', 'push-left', 'push-right', 'wipe-up', 'wipe-down', 'wipe-left', 'wipe-right', 'circle', 'diamond', 'curtain', 'split', 'diagonal', 'blinds', 'rotate-zoom', 'flip', 'iris-out', 'fade-black' );
$neco_bg_transition  = in_array( $attributes['bgTransition'] ?? 'fade', $neco_bg_transitions, true ) ? (string) ( $attributes['bgTransition'] ?? 'fade' ) : 'fade';
$neco_bg_duration    = max( 0, min( 3000, (int) ( $attributes['bgDuration'] ?? 800 ) ) );
$neco_color          = static function ( $value ): string {
	$value = trim( (string) $value );
	return preg_match( '/^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s\/deg]+\)|var\(--[a-z0-9-]+\)|[a-z]+)$/i', $value ) ? $value : '';
};
$neco_gradient       = static function ( $value ): string {
	$value = trim( (string) $value );
	if ( ! preg_match( '/^(repeating-)?(linear|radial|conic)-gradient\(/i', $value ) || preg_match( '/url\s*\(|[;{}<>"\\\\]|expression/i', $value ) ) {
		return '';
	}
	return $value;
};
$neco_bgs            = array();
$neco_bg_list        = array_values( array_filter( array_slice( is_array( $attributes['backgrounds'] ?? null ) ? $attributes['backgrounds'] : array(), 0, 12 ), 'is_array' ) );
usort(
	$neco_bg_list,
	static function ( array $a, array $b ): int {
		return (int) ( $a['start'] ?? 0 ) <=> (int) ( $b['start'] ?? 0 );
	}
);
foreach ( $neco_bg_list as $neco_bg ) {
	$neco_kind   = in_array( $neco_bg['kind'] ?? '', array( 'color', 'gradient', 'image', 'video' ), true ) ? $neco_bg['kind'] : 'color';
	$neco_motion = in_array( $neco_bg['motion'] ?? '', array( 'zoom', 'kenburns', 'parallax' ), true ) ? $neco_bg['motion'] : 'none';
	$neco_start  = max( 0, min( 100, (int) ( $neco_bg['start'] ?? 0 ) ) );
	$neco_style  = '';
	$neco_media  = '';
	if ( 'color' === $neco_kind ) {
		$neco_style = $neco_color( $neco_bg['color'] ?? '' );
	} elseif ( 'gradient' === $neco_kind ) {
		$neco_style = $neco_gradient( $neco_bg['gradient'] ?? '' );
	} else {
		$neco_url          = esc_url( (string) ( $neco_bg['url'] ?? '' ) );
		$neco_media_mobile = esc_url( (string) ( $neco_bg['mobileUrl'] ?? '' ) );
		$neco_focal        = preg_match( '/^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/', (string) ( $neco_bg['focal'] ?? '' ) ) ? (string) $neco_bg['focal'] : '50% 50%';
		if ( '' !== $neco_url && 'image' === $neco_kind ) {
			$neco_media = sprintf(
				'<picture>%1$s<img class="neco-scene__bg-media" src="%2$s" alt="" loading="%3$s" decoding="async" style="object-position:%4$s"></picture>',
				'' !== $neco_media_mobile ? '<source media="(max-width: 781px)" srcset="' . $neco_media_mobile . '">' : '',
				$neco_url,
				$neco_bgs ? 'lazy' : 'eager',
				esc_attr( $neco_focal )
			);
		} elseif ( '' !== $neco_url ) {
			$neco_media = sprintf(
				'<video class="neco-scene__bg-media" muted loop playsinline preload="metadata" data-src="%1$s"%2$s></video>',
				$neco_url,
				'' !== $neco_media_mobile ? ' data-src-mobile="' . $neco_media_mobile . '"' : ''
			);
		}
	}
	$neco_overlay = $neco_color( $neco_bg['overlay'] ?? '' );
	// Optional transition / duration of this background (else the scene's).
	$neco_own = '';
	if ( in_array( $neco_bg['transition'] ?? '', $neco_bg_transitions, true ) ) {
		$neco_own .= ' data-transition="' . esc_attr( (string) $neco_bg['transition'] ) . '"';
	}
	if ( isset( $neco_bg['duration'] ) && is_numeric( $neco_bg['duration'] ) ) {
		$neco_own .= ' data-duration="' . max( 0, min( 3000, (int) $neco_bg['duration'] ) ) . '"';
	}
	$neco_bgs[] = sprintf(
		'<div class="neco-scene__bg is-motion-%1$s%2$s" data-start="%3$d"%4$s%7$s>%5$s%6$s</div>',
		esc_attr( $neco_motion ),
		$neco_bgs ? '' : ' is-active',
		$neco_start,
		'' !== $neco_style ? ' style="background:' . esc_attr( $neco_style ) . '"' : '',
		$neco_media,
		'' !== $neco_overlay ? '<span class="neco-scene__bg-overlay" style="background:' . esc_attr( $neco_overlay ) . '"></span>' : '',
		$neco_own
	);
}
if ( $neco_bgs ) {
	$neco_classes[] = 'has-backgrounds';
}

$neco_wrapper = get_block_wrapper_attributes(
	array(
		'class' => implode( ' ', $neco_classes ),
		'style' => sprintf( '--neco-scene-length:%dvh;--neco-scene-length-mobile:%dvh;--neco-scene-stage:%s;--neco-bg-dur:%dms', $neco_length, $neco_mobile, $neco_height, $neco_bg_duration ),
	)
);
printf(
	'<section %1$s data-neco-scene="1" data-neco-bg-transition="%4$s"><div class="neco-scene__stage">%5$s%2$s</div>%3$s</section>',
	$neco_wrapper, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	$content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered inner blocks.
	! empty( $attributes['showProgress'] ) ? '<span class="neco-scene__progress" aria-hidden="true"></span>' : '',
	esc_attr( $neco_bg_transition ),
	$neco_bgs ? '<div class="neco-scene__bgs" aria-hidden="true">' . implode( '', $neco_bgs ) . '</div>' : '' // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts above.
);
