import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../packages/scene-studio/src/model.ts';

test( 'studio entrances include the standard editor entrances', () => {
	const keys = M.EFFECTS.map( ( [ k ] ) => k );
	for ( const k of [ 'bounce-in', 'flip-x', 'clip-circle', 'tracking-in', 'light-speed-in', 'spiral-in', 'slide-left-full' ] ) {
		assert.ok( keys.includes( k ), k );
	}
	assert.ok( keys.length >= 70 );
	// The first studio entrances keep their names and look.
	assert.equal( M.effectAt( 'slide-left', 0 ).transform, 'translate(80px, 0)' );
	assert.equal( M.effectAt( 'fade-up', 0 ).opacity, 0 );
} );

test( 'entrances move from their starting state to the normal state', () => {
	const start = M.effectAt( 'bounce-in', 0 );
	assert.equal( start.opacity, 0 );
	assert.match( start.transform, /scale\(0\.3, 0\.3\)/ );
	const end = M.effectAt( 'bounce-in', 1 );
	assert.deepEqual( [ end.opacity, end.transform, end.clipPath ], [ 1, '', '' ] );
	assert.equal( M.effectAt( 'clip-circle', 0 ).clipPath, 'circle(0% at 50% 50%)' );
	assert.equal( M.effectAt( 'clip-circle', 1 ).clipPath, '' );
	assert.match( M.effectAt( 'clip-circle', 0.5 ).clipPath, /^circle\([\d.]+% at 50% 50%\)$/ );
	assert.equal( M.effectAt( 'flip-down', 0.2 ).transformOrigin, '50% 0' );
	assert.match( M.effectAt( 'blur-in', 0 ).filter, /blur\(16px\)/ );
	const half = M.layerState( { in: { effect: 'fade', at: 10, dur: 20 }, out: null }, 20 );
	assert.ok( half.opacity > 0.3 && half.opacity < 1 );
} );

test( 'slider helpers', () => {
	const s = M.newSlider();
	assert.equal( s.kind, 'slider' );
	assert.equal( s.slides.length, 3 );
	const view = M.slideView( s, 1 );
	assert.equal( view.layers, s.slides[ 1 ].layers );
	assert.equal( view.backgrounds.length, 1 );
	assert.equal( M.previewAspect( '60vh', 'pc' ), '1440 / 540' );
	assert.equal( M.previewAspect( '480px', 'pc' ), '1440 / 480' );
	const n = M.normalize( { kind: 'slider', slides: [ { layers: [ { type: 'text' } ] } ], slider: { interval: 100 } } );
	assert.equal( n.slider.interval, 1500 );
	assert.equal( n.slides[ 0 ].layers[ 0 ].type, 'text' );
} );
