<?php
/**
 * Stand-alone checks for sliders made in シーンスタジオ: cleaning and markup.
 * Run: php tests/php-standalone/scene-slider.php [out.html]
 */

define( 'ABSPATH', __DIR__ . '/' );
$failures = 0;
function check( string $name, bool $ok, string $detail = '' ): void {
	global $failures;
	echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
	if ( ! $ok ) {
		++$failures;
	}
}
require __DIR__ . '/wp-stubs.php';
require __DIR__ . '/../../plugin/src/Modules/Blocks/SceneStudio.php';
use WPNeco\Modules\Blocks\SceneStudio;

$img    = static fn( string $c ): string => "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='500'%3E%3Crect width='800' height='500' fill='%23" . $c . "'/%3E%3C/svg%3E";
$layer  = static fn( string $id, string $text, float $x, array $in ): array => array(
	'id'   => $id,
	'type' => 'heading',
	'text' => $text,
	'pc'   => array(
		'x'    => $x,
		'y'    => 30,
		'w'    => 40,
		'size' => 48,
	),
	'in'   => $in,
);
$slider = SceneStudio::sanitize(
	array(
		'kind'   => 'slider',
		'slider' => array(
			'transition' => 'bogus',
			'speed'      => 400,
			'interval'   => 2000,
			'autoplay'   => true,
			'height'     => '60vh',
		),
		'slides' => array(
			array(
				'id'     => 'one',
				'bg'     => array(
					'kind' => 'image',
					'url'  => $img( 'd33' ),
				),
				'layers' => array( $layer( 'a', '一枚目', 10, array( 'effect' => 'bounce-in', 'at' => 0, 'dur' => 20 ) ) ),
			),
			array(
				'id'     => 'two',
				'bg'     => array(
					'kind'  => 'color',
					'color' => '#3a3',
				),
				'layers' => array( $layer( 'b', '二枚目', 55, array( 'effect' => 'clip-circle', 'at' => 10, 'dur' => 20 ) ) ),
			),
			array(
				'id'     => 'three',
				'layers' => array( $layer( 'c', '三枚目', 30, array( 'effect' => 'fade', 'at' => 0, 'dur' => 10 ) ) ),
			),
		),
	)
);
check( 'slider kept with its slides', 'slider' === $slider['kind'] && 3 === count( $slider['slides'] ) );
check( 'unknown transition becomes fade', 'fade' === $slider['slider']['transition'] );
check( 'interval is at least 1.5 s', 2000 === $slider['slider']['interval'] );
check( 'standard-editor entrances are allowed (bounce-in, clip-circle)', 'bounce-in' === $slider['slides'][0]['layers'][0]['in']['effect'] && 'clip-circle' === $slider['slides'][1]['layers'][0]['in']['effect'] );
check( 'slide without background has none', null === $slider['slides'][2]['bg'] );

$html = SceneStudio::render( $slider, 'class="wp-block-neco-scene is-slider alignfull"', array( 'height' => '480px' ) );
check( 'slider markup with settings for the runtime', str_contains( $html, 'data-neco-studio-slider="{&quot;transition&quot;:&quot;fade&quot;,&quot;speed&quot;:400,&quot;interval&quot;:2000' ) );
check( 'block height overrides the studio height (PC and phone)', str_contains( $html, '--neco-slider-h:480px;--neco-slider-h-sp:480px' ) );
check( 'three slides, the first active', 3 === substr_count( $html, 'class="neco-ssl__slide' ) && str_contains( $html, 'neco-ssl__slide is-active' ) );
check( 'arrows, dots and pause (hidden until the runtime runs)', str_contains( $html, 'neco-ssl__arrow is-prev" aria-label="前のスライド" hidden' ) && 3 === substr_count( $html, 'class="neco-ssl__dot"' ) && str_contains( $html, 'neco-ssl__pause' ) );
check( 'carousel semantics', str_contains( $html, 'role="region" aria-roledescription="スライダー"' ) && str_contains( $html, 'aria-roledescription="スライド" aria-label="2 / 3"' ) );
$plain = SceneStudio::render( $slider, 'class="wp-block-neco-scene is-slider"' );
check( 'without a block height the studio height is used', str_contains( $plain, '--neco-slider-h:60vh;--neco-slider-h-sp:60vh' ) );

if ( isset( $argv[1] ) ) {
	file_put_contents( $argv[1], $html );
}
echo $failures ? "\n{$failures} failed\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
