/**
 * Accessibility check with axe-core (design §13.3) on representative public pages, PC and
 * mobile widths. Fails on serious or critical violations.
 *
 *   node tests/e2e/a11y.mjs        (after tests/e2e/setup.sh created the fixture pages)
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { BASE, launch, runner } from './lib.mjs';

const require = createRequire( import.meta.url );
const axeSource = readFileSync( require.resolve( 'axe-core/axe.min.js' ), 'utf8' );
const PAGES = [ '/', '/wp-neco-motion-demo/', '/?s=neco' ];
const VIEWPORTS = [
	{ name: 'PC', width: 1280, height: 900 },
	{ name: 'mobile', width: 390, height: 844 },
];

const t = runner( 'WP-NECO accessibility (axe)' );
const browser = await launch();
try {
	for ( const viewport of VIEWPORTS ) {
		const context = await browser.newContext( { viewport: { width: viewport.width, height: viewport.height } } );
		const page = await context.newPage();
		for ( const path of PAGES ) {
			await page.goto( BASE + path, { waitUntil: 'load' } );
			await page.addScriptTag( { content: axeSource } );
			const violations = await page.evaluate( async () => {
				const result = await window.axe.run( document, { resultTypes: [ 'violations' ] } );
				return result.violations
					.filter( ( v ) => v.impact === 'serious' || v.impact === 'critical' )
					.map( ( v ) => `${ v.id } (${ v.nodes.length }): ${ v.nodes[ 0 ]?.target?.join( ' ' ) }` );
			} );
			t.check( `${ viewport.name } ${ path }: no serious violations`, violations, [] );
		}
		await context.close();
	}
} catch ( error ) {
	t.ok( `suite completed without exception: ${ error.message }`, false );
} finally {
	await browser.close();
	t.done();
}
