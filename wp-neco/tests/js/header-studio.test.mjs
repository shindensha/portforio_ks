import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../../packages/header-studio/src/model.ts';
import * as S from '../../packages/header-studio/src/schema.ts';

const defaults = JSON.parse( readFileSync( new URL( '../../plugin/data/header-studio-defaults.json', import.meta.url ) ) );
const presets = JSON.parse( readFileSync( new URL( '../../plugin/data/header-studio-presets.json', import.meta.url ) ) ).presets;
const php = readFileSync( new URL( '../../plugin/src/Modules/Layout/HeaderStudioSettings.php', import.meta.url ), 'utf8' );

test( 'every field of the panels is a setting', () => {
	for ( const path of S.ALL_PATHS ) {
		assert.notEqual( M.getAt( defaults, path ), undefined, path );
	}
} );

test( 'choices offered by the panels are the ones the server accepts', () => {
	for ( const section of [ ...S.HEADER, ...S.FOOTER ] ) {
		for ( const field of section.fields ) {
			if ( ! field.options || field.path.endsWith( 'weight' ) || field.path.endsWith( 'Weight' ) ) {
				continue;
			}
			const line = php.split( '\n' ).find( ( l ) => l.includes( `'${ field.path }'` ) && l.includes( 'array(' ) );
			assert.ok( line, `no server list for ${ field.path }` );
			for ( const [ value ] of field.options ) {
				assert.ok( line.includes( `'${ value }'` ), `${ field.path }: ${ value }` );
			}
		}
	}
} );

test( 'ranges of the panels stay inside the server limits', () => {
	for ( const section of [ ...S.HEADER, ...S.FOOTER ] ) {
		for ( const field of section.fields.filter( ( f ) => f.type === 'range' ) ) {
			const m = php.match( new RegExp( `'${ field.path.replace( /\./g, '\\.' ) }'\\s*=> array\\( ([\\d.]+), ([\\d.]+) \\)` ) );
			assert.ok( m, `no server range for ${ field.path }` );
			assert.ok( field.min >= Number( m[ 1 ] ) && field.max <= Number( m[ 2 ] ), field.path );
		}
	}
} );

test( 'setAt copies only the way to the value', () => {
	const next = M.setAt( defaults, 'header.menu.fontSize', 18 );
	assert.equal( next.header.menu.fontSize, 18 );
	assert.equal( defaults.header.menu.fontSize, 14 );
	assert.equal( next.footer, defaults.footer );
	assert.notEqual( next.header, defaults.header );
} );

test( 'a preset changes the look and keeps the content', () => {
	const mine = M.setAt( M.setAt( M.setAt( defaults, 'header.enabled', true ), 'header.menu.items', [ M.newItem( '独自', '/mine/' ) ] ), 'header.height', 150 );
	const blueprint = presets.find( ( p ) => p.name === 'blueprint' );
	const next = M.applyPreset( mine, defaults, blueprint.settings );
	assert.equal( next.header.hero.shape, 'waves' );
	assert.equal( next.header.height, 80, 'look settings not in the preset go back to the defaults' );
	assert.equal( next.header.enabled, true );
	assert.deepEqual( next.header.menu.items, [ M.newItem( '独自', '/mine/' ) ] );
	assert.deepEqual( next.footer.groups, defaults.footer.groups );
} );

test( 'move, preview url, fit', () => {
	assert.deepEqual( M.move( [ 1, 2, 3 ], 2, -1 ), [ 1, 3, 2 ] );
	assert.deepEqual( M.move( [ 1, 2, 3 ], 0, -1 ), [ 1, 2, 3 ] );
	assert.equal( M.previewUrl( 'https://ex.com/about/?a=1#x', 'p' ), 'https://ex.com/about/?a=1&p=1#x' );
	assert.equal( M.previewUrl( '/about/', 'p' ), '/about/?p=1' );
	assert.equal( M.fit( 683, 1366 ), 0.5 );
	assert.equal( M.fit( 2000, 390 ), 1 );
} );
