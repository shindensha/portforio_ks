// Theme block patterns: every file in theme/patterns parses into blocks the editor accepts
// (the real core blocks from @wordpress/block-library and the WP-NECO blocks they use), and
// the header names a registered category.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const root = path.resolve( here, '../..' );
const dir = path.join( root, 'theme/patterns' );
const categories = [ ...readFileSync( path.join( root, 'theme/inc/patterns.php' ), 'utf8' ).matchAll( /'(neco-[a-z-]+)'\s*=>/g ) ].map( ( m ) => m[ 1 ] );

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage();
const errors = [];
page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
await page.goto( 'file://' + path.join( here, 'patterns.html' ) );
await page.waitForFunction( () => window.necoPatterns );

const files = readdirSync( dir ).filter( ( f ) => f.endsWith( '.php' ) );
check( 'at least 15 theme patterns', files.length >= 15, String( files.length ) );
const slugs = new Set();
for ( const file of files ) {
	const src = readFileSync( path.join( dir, file ), 'utf8' );
	const head = /\/\*\*([\s\S]*?)\*\//.exec( src )?.[ 1 ] || '';
	const field = ( name ) => new RegExp( ` \\* ${ name }: (.+)` ).exec( head )?.[ 1 ]?.trim() || '';
	const markup = src.slice( src.indexOf( '?>' ) + 2 ).replaceAll( '<?php echo esc_url( get_theme_file_uri() ); ?>', 'https://example.test/wp-content/themes/wp-neco' );
	const result = await page.evaluate( ( m ) => window.necoPatterns.check( m ), markup );
	check( `${ file }: blocks are valid`, result.count > 0 && result.invalid.length === 0, result.invalid.join( '\n' ) );
	const cats = field( 'Categories' ).split( ',' ).map( ( c ) => c.trim() );
	check( `${ file }: title, slug and known categories`, !! field( 'Title' ) && field( 'Slug' ).startsWith( 'wp-neco/' ) && cats.every( ( c ) => categories.includes( c ) ), field( 'Categories' ) );
	slugs.add( field( 'Slug' ) );
	check( `${ file }: no PHP besides the theme address`, ( src.match( /<\?php/g ) || [] ).length - 1 === ( src.match( /get_theme_file_uri/g ) || [] ).length );
}
check( 'slugs are unique', slugs.size === files.length );
check( 'no errors while checking', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
