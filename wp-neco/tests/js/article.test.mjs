import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SERVICES, cleanServices, moveService, toggleService } from '../../packages/blocks/share-buttons/model.ts';
import * as S from '../../packages/header-studio/src/schema.ts';

const read = ( rel ) => readFileSync( new URL( '../../' + rel, import.meta.url ), 'utf8' );

test( 'share buttons: the editor knows the server services, in the same order', () => {
	const php = read( 'plugin/src/Modules/Article/Settings.php' );
	const line = php.split( '\n' ).find( ( l ) => l.includes( 'const SERVICES' ) );
	assert.deepEqual( [ ...line.matchAll( /'([a-z]+)'/g ) ].map( ( m ) => m[ 1 ] ), [ ...SERVICES ] );
	const block = JSON.parse( read( 'packages/blocks/share-buttons/block.json' ) );
	assert.deepEqual( block.attributes.services.default, [ ...SERVICES ] );
} );

test( 'share buttons: services cleaned, toggled and moved', () => {
	assert.deepEqual( cleanServices( [ 'line', 'myspace', 'x', 'line' ] ), [ 'line', 'x' ] );
	assert.deepEqual( cleanServices( 'x' ), [] );
	assert.deepEqual( toggleService( [ 'line', 'x' ], 'facebook', true ), [ 'line', 'x', 'facebook' ] );
	assert.deepEqual( toggleService( [ 'line', 'copy' ], 'x', true ), [ 'x', 'line', 'copy' ] );
	assert.deepEqual( toggleService( [ 'x', 'copy' ], 'x', false ), [ 'copy' ] );
	assert.deepEqual( toggleService( [ 'x' ], 'x', true ), [ 'x' ] );
	assert.deepEqual( moveService( [ 'x', 'line', 'copy' ], 'copy', -1 ), [ 'x', 'copy', 'line' ] );
	assert.deepEqual( moveService( [ 'x', 'line' ], 'x', -1 ), [ 'x', 'line' ] );
} );

test( 'post cards: the related source is a block attribute the render uses', () => {
	const block = JSON.parse( read( 'packages/blocks/post-cards/block.json' ) );
	assert.deepEqual( block.attributes.source.enum, [ 'latest', 'related' ] );
	assert.equal( block.attributes.source.default, 'latest' );
	const render = read( 'packages/blocks/post-cards/render.php' );
	assert.match( render, /Related::ids\(/ );
	assert.doesNotMatch( render, /has_post_thumbnail/, 'cards use the thumbnail fallback' );
} );

test( 'bottom bar: kinds, icons and the limit match the server', () => {
	const php = read( 'plugin/src/Modules/Layout/HeaderStudioSettings.php' );
	const list = ( name ) => [ ...php.split( '\n' ).find( ( l ) => l.includes( `const ${ name }` ) ).matchAll( /'([a-z]+)'/g ) ].map( ( m ) => m[ 1 ] );
	assert.deepEqual( S.BAR_KINDS.map( ( [ k ] ) => k ), list( 'BAR_KINDS' ) );
	assert.deepEqual( S.BAR_ICONS.map( ( [ k ] ) => k ), list( 'BAR_ICONS' ) );
	assert.match( php, new RegExp( `BAR_MAX\\s*=\\s*${ S.BAR_MAX };` ) );
	const render = read( 'plugin/src/Modules/Layout/HeaderStudioRender.php' );
	for ( const [ icon ] of S.BAR_ICONS ) {
		assert.match( render, new RegExp( `'${ icon }'\\s*=> '<` ), `icon ${ icon } is drawn` );
	}
	const defaults = JSON.parse( read( 'plugin/data/header-studio-defaults.json' ) );
	assert.ok( defaults.footer.mobileBar.tabs.length <= S.BAR_MAX );
	assert.equal( defaults.footer.mobileBar.show, false );
} );

test( 'new options are in the backup, internal ones are not', () => {
	const php = read( 'plugin/src/Core/Admin/Backup.php' );
	for ( const cls of [ 'HeaderStudioSettings', 'PartRules', 'Toc', 'ArticleSettings', 'SeoSettings', 'AutoInsert', 'AutoAds', 'InFeed' ] ) {
		assert.match( php, new RegExp( `${ cls }::(OPTION|CODE_OPTION)` ), cls );
	}
	assert.doesNotMatch( php, /neco_secrets|Secrets::/ );
} );
