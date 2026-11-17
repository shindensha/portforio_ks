import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as D from '../../packages/blocks/shared/design.ts';
import * as M from '../../packages/header-studio/src/model.ts';
import { PATTERNS } from '../../tools/patterns-def.mjs';

const data = JSON.parse( readFileSync( new URL( '../../plugin/data/shapes.json', import.meta.url ) ) );
const list = JSON.parse( readFileSync( new URL( '../../design/shapes/shapes.json', import.meta.url ) ) );

test( 'the drawn shapes come from design/shapes with all their parts', () => {
	assert.equal( data.shapes.length, 14 );
	for ( const item of list.shapes ) {
		const shape = data.shapes.find( ( s ) => s.name === item.name );
		assert.ok( shape, item.name );
		const svg = readFileSync( new URL( `../../design/shapes/${ item.file }`, import.meta.url ), 'utf8' );
		assert.equal( shape.paths.length, ( svg.match( /<(path|polygon|rect)\b/g ) || [] ).length, item.name );
	}
	const layers = data.shapes.find( ( s ) => s.name === 'swoosh-layers' );
	assert.deepEqual( layers.paths.map( ( p ) => p.opacity ?? 1 ), [ 1, 0.5, 0.25 ] );
} );

test( 'studio and server draw the same mask', () => {
	const php = `define('ABSPATH','/');require 'tests/php-standalone/wp-stubs.php';require 'plugin/src/Modules/Layout/HeaderStudioSettings.php';require 'plugin/src/Modules/Layout/HeaderStudioRender.php';echo WPNeco\\Modules\\Layout\\HeaderStudioRender::shape_mask('paws', true, true);`;
	const out = spawnSync( 'php', [ '-r', php ], { encoding: 'utf8', cwd: new URL( '../../', import.meta.url ).pathname } );
	const server = decodeURIComponent( out.stdout.replace( /^url\("data:image\/svg\+xml,|"\)$/g, '' ) );
	const studio = decodeURIComponent( M.shapeMask( data.shapes.find( ( s ) => s.name === 'paws' ), true, true ).replace( /^url\("data:image\/svg\+xml,|"\)$/g, '' ) );
	assert.equal( studio, server );
} );

test( 'cover blocks offer the drawn shapes', () => {
	for ( const name of [ 'swoosh', 'swoosh-layers', 'shooting-star', 'paws', 'puzzle' ] ) {
		assert.ok( D.SHAPES.some( ( s ) => s.value === name ), name );
	}
	const bottom = decodeURIComponent( D.maskImage( D.shape( { type: 'puzzle', height: 80 } ), 'bottom' ) );
	assert.match( bottom, /viewBox="0 0 1440 100"/ );
	assert.doesNotMatch( bottom, /<g transform/ );
	const top = decodeURIComponent( D.maskImage( D.shape( { type: 'paws', height: 80, flip: true, width: 200 } ), 'top' ) );
	assert.match( top, /translate\(0 100\) scale\(1 -1\) translate\(1440 0\) scale\(-1 1\) translate\(-720 0\) scale\(2 1\)/ );
	// The drawn shapes keep the old shapes as they were.
	assert.match( decodeURIComponent( D.maskImage( D.shape( { type: 'wave', height: 80 } ), 'bottom' ) ), /viewBox="0 0 1000 100"/ );
} );

test( 'pattern definitions: unique slugs, known categories', () => {
	const cats = [ ...readFileSync( new URL( '../../theme/inc/patterns.php', import.meta.url ), 'utf8' ).matchAll( /'(neco-[a-z-]+)'\s*=>/g ) ].map( ( m ) => m[ 1 ] );
	assert.equal( new Set( PATTERNS.map( ( p ) => p.slug ) ).size, PATTERNS.length );
	for ( const p of PATTERNS ) {
		assert.ok( p.categories.every( ( c ) => cats.includes( c ) ), p.slug );
		assert.ok( p.title && p.description && p.blocks.length, p.slug );
	}
} );

test( 'pattern shapes (stars, paws, puzzle, zigzag) keep their proportions on narrow screens', () => {
	const keep = data.shapes.filter( ( s ) => s.keep ).map( ( s ) => s.name ).sort();
	assert.deepEqual( keep, [ 'paws', 'puzzle', 'shooting-star', 'zigzag' ] );
	for ( const s of data.shapes.filter( ( x ) => x.keep ) ) {
		assert.ok( s.focus >= 0 && s.focus <= 1, s.name );
	}
	// Smooth shapes still stretch to the width.
	assert.ok( ! data.shapes.find( ( s ) => s.name === 'wave' ).keep );
	assert.ok( ! data.shapes.find( ( s ) => s.name === 'swoosh' ).keep );
	// Cover blocks: CSS for both edges of each drawn pattern shape, sized by the edge height.
	const css = readFileSync( new URL( '../../packages/blocks/shared/shape-keep.css', import.meta.url ), 'utf8' );
	for ( const name of [ 'paws', 'puzzle', 'shooting-star' ] ) {
		for ( const edge of [ 'top', 'bottom' ] ) {
			assert.match( css, new RegExp( `\\.neco-shaped\\.is-${ edge }-${ name } \\{ --neco-${ edge }-mw: max\\(100%, calc\\(var\\(--neco-${ edge }\\) \\* 14\\.4\\)\\);` ), `${ name } ${ edge }` );
		}
	}
	const shape = readFileSync( new URL( '../../packages/blocks/shared/shape.css', import.meta.url ), 'utf8' );
	assert.match( shape, /^@import "\.\/shape-keep\.css";/ );
	assert.match( shape, /mask-size: var\(--neco-top-mw, 100%\)/ );
} );
