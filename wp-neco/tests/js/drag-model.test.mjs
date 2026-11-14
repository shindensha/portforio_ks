import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../packages/studio-editor/src/drag/model.ts';

const tokens = [
	{ slug: 's', name: 'S', px: 12 },
	{ slug: 'm', name: 'M', px: 24 },
	{ slug: 'l', name: 'L', px: 40 },
];

test( 'numeric spacing slugs use WordPress CSS variable names', () => {
	assert.equal( M.cssValue( 'var:preset|spacing|2xl' ), 'var(--wp--preset--spacing--2-xl)' );
	assert.equal( M.cssValue( 'var:preset|spacing|3xl' ), 'var(--wp--preset--spacing--3-xl)' );
} );
const specs = M.specsFor( 'core/group', { padding: true, margin: true } );
const top = specs.find( ( s ) => s.key === 'paddingTop' );

test( 'sizes offered per block type', () => {
	assert.deepEqual(
		specs.map( ( s ) => s.key ),
		[ 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginBottom' ]
	);
	assert.deepEqual( M.specsFor( 'core/image', { padding: false, margin: true } ).map( ( s ) => s.key ), [ 'marginTop', 'marginBottom', 'width', 'height' ] );
	assert.deepEqual( M.specsFor( 'core/column', { padding: true, margin: false } ).map( ( s ) => s.key ).slice( -1 ), [ 'width' ] );
	assert.deepEqual( M.specsFor( 'neco/container', { padding: false, margin: false } ).map( ( s ) => s.key ), [ 'gap' ] );
	assert.deepEqual( M.specsFor( 'core/paragraph', { padding: false, margin: false } ), [] );
} );

test( 'drag snaps to nearby spacing tokens and keeps the reference', () => {
	assert.deepEqual( M.snap( top, 22, tokens ), { value: 'var:preset|spacing|m', px: 24, token: tokens[ 1 ] } );
	assert.deepEqual( M.snap( top, 31, tokens ), { value: '31px', px: 31 } );
	assert.equal( M.snap( top, 22, tokens, { alt: true } ).value, '22px', 'Alt: no snapping' );
	assert.equal( M.snap( top, 26, tokens, { shift: true } ).value, '30px', 'Shift: steps of 10' );
	assert.equal( M.snap( top, -50, tokens, { alt: true } ).value, '0px', 'clamped to the minimum' );
	const width = M.specsFor( 'core/image', { padding: false, margin: false } )[ 0 ];
	assert.equal( M.snap( width, 23, tokens ).value, '23px', 'image width never snaps to spacing' );
} );

test( 'keyboard steps between tokens, Shift by 10, Alt by 1', () => {
	assert.equal( M.step( top, 12, 1, tokens ).value, 'var:preset|spacing|m' );
	assert.equal( M.step( top, 24, -1, tokens ).value, 'var:preset|spacing|s' );
	assert.equal( M.step( top, 12, -1, tokens ).value, '0px' );
	assert.equal( M.step( top, 40, 1, tokens ).value, '40px', 'stays at the largest token' );
	assert.equal( M.step( top, 24, 1, tokens, { shift: true } ).value, '34px' );
	assert.equal( M.step( top, 24, -1, tokens, { alt: true } ).value, '23px' );
} );

test( 'PC values go to the block attribute, devices to necoSize', () => {
	const attrs = { style: { spacing: { padding: { left: '8px' } }, color: { text: '#000' } } };
	const base = M.changesFor( attrs, top, 'base', 'var:preset|spacing|m' );
	assert.deepEqual( base, { style: { spacing: { padding: { left: '8px', top: 'var:preset|spacing|m' } }, color: { text: '#000' } } } );
	const mobile = M.changesFor( attrs, top, 'mobile', '4px' );
	assert.deepEqual( mobile, { necoSize: { mobile: { paddingTop: '4px' } } } );
	assert.equal( M.storedValue( { ...attrs, ...mobile }, top, 'mobile' ), '4px' );
	assert.equal( M.storedValue( { ...attrs, ...mobile }, top, 'tablet' ), undefined );
	// Removing the last device value removes the attribute.
	assert.deepEqual( M.changesFor( { necoSize: { mobile: { paddingTop: '4px' } } }, top, 'mobile', undefined ), { necoSize: undefined } );
	// Removing the PC value prunes empty objects but keeps the rest of the style.
	assert.deepEqual( M.changesFor( attrs, specs[ 3 ], 'base', undefined ), { style: { color: { text: '#000' } } } );
	const gap = M.specsFor( 'neco/container', { padding: false, margin: false } )[ 0 ];
	assert.deepEqual( M.changesFor( {}, gap, 'base', undefined ), { gap: 'var:preset|spacing|m' }, 'container gap falls back to its default' );
} );

test( 'descriptions and CSS form', () => {
	assert.equal( M.describe( 'var:preset|spacing|m', tokens ), 'M（24px）' );
	assert.equal( M.describe( '18px', tokens ), '18px' );
	assert.equal( M.cssValue( 'var:preset|spacing|l' ), 'var(--wp--preset--spacing--l)' );
} );

test( 'space above for every block and one radius handle', () => {
	const own = M.specsFor( 'core/paragraph', { padding: false, margin: false, marginTopAny: true } );
	assert.deepEqual( own.map( ( s ) => [ s.key, s.path.join( '.' ), s.label ] ), [ [ 'marginTop', 'necoSize.base.marginTop', '前のブロックとの余白' ] ] );
	assert.deepEqual( M.changesFor( {}, own[ 0 ], 'base', '24px' ), { necoSize: { base: { marginTop: '24px' } } } );
	const core = M.specsFor( 'core/group', { padding: false, margin: true, marginTopAny: true } );
	assert.deepEqual( core.map( ( s ) => s.path.join( '.' ) ), [ 'style.spacing.margin.top', 'style.spacing.margin.bottom' ] );
	const radius = M.specsFor( 'core/group', { padding: false, margin: false, radius: true } );
	assert.deepEqual( radius.map( ( s ) => s.key ), [ 'radius' ] );
	assert.deepEqual( M.changesFor( { style: { border: { radius: { topLeft: '4px', bottomRight: '20px' } } } }, radius[ 0 ], 'base', '12px' ), { style: { border: { radius: '12px' } } } );
} );
