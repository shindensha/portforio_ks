/** Browser regressions for cascade explanations and live reduced-motion changes. No WP data is changed. */
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { launch, runner } from './lib.mjs';

const root = new URL( '../../', import.meta.url );
const read = ( file ) => readFileSync( new URL( file, root ), 'utf8' );
const inspector = ts.transpileModule(
	read( 'packages/studio-editor/src/inspector.ts' ).replace(
		/^export /gm,
		''
	) + '\nwindow.necoAudit = { analyze };',
	{
		compilerOptions: {
			target: ts.ScriptTarget.ES2020,
			module: ts.ModuleKind.None,
		},
	}
).outputText;
const runtime = read( 'plugin/build/motion-runtime.js' );
const css = read( 'plugin/modules/motion/assets/core.css' );
const t = runner( 'WP-NECO browser regressions' );
const browser = await launch();

try {
	const page = await browser.newPage();
	for ( const [ label, html, property, expected ] of [
		[
			'later normal layer beats specificity',
			'<style>@layer first,second; @layer first{#x.a{color:red}} @layer second{.a{color:green}}</style><p id="x" class="a">text</p>',
			'color',
			'green',
		],
		[
			'important layers reverse priority',
			'<style>@layer first,second; @layer first{.a{color:red!important}} @layer second{#x.a{color:green!important}}</style><p id="x" class="a">text</p>',
			'color',
			'red',
		],
		[
			'statement order precedes block order',
			'<style>@layer second,first; @layer first{.a{color:red}} @layer second{#x.a{color:green}}</style><p id="x" class="a">text</p>',
			'color',
			'red',
		],
		[
			'nested layers have their own order',
			'<style>@layer outer{ @layer first,second; @layer first{#x{color:red}} @layer second{.a{color:green}} }</style><p id="x" class="a">text</p>',
			'color',
			'green',
		],
		[
			'anonymous layers are distinct',
			'<style>@layer{#x{color:red}} @layer{.a{color:green}}</style><p id="x" class="a">text</p>',
			'color',
			'green',
		],
		[
			'unlayered normal beats layers',
			'<style>@layer first{#x{color:red}} .a{color:green}</style><p id="x" class="a">text</p>',
			'color',
			'green',
		],
		[
			'disabled sheet is ignored',
			'<style id="off">#x{color:red}</style><p id="x">text</p>',
			'color',
			null,
		],
		[
			'physical and logical declaration order',
			'<style>#x{margin-block-start:11px;margin-top:22px}</style><p id="x">text</p>',
			'margin-top',
			'22px',
		],
		[
			'logical declaration after shorthand',
			'<style>#x{margin:22px;margin-block-start:11px}</style><p id="x">text</p>',
			'margin-top',
			'11px',
		],
		[
			'logical inline important beats sheet important',
			'<style>#x{margin-top:22px!important}</style><p id="x" style="margin-block-start:11px!important">text</p>',
			'margin-top',
			'11px',
		],
		[
			'container query is an unconfirmed candidate',
			'<style>@container (min-width:1px){#x{color:green}} #x{color:red}</style><p id="x">text</p>',
			'color',
			null,
		],
	] ) {
		await page.setContent( html );
		if ( label === 'disabled sheet is ignored' ) {
			await page.evaluate( () => {
				document.querySelector( '#off' ).sheet.disabled = true;
			} );
		}
		await page.addScriptTag( { content: inspector } );
		const result = await page.evaluate( ( property ) => {
			const analysis = window.necoAudit.analyze(
				document.querySelector( '#x' ),
				property
			);
			return {
				value: analysis.winner?.value ?? null,
				computed: analysis.computed,
			};
		}, property );
		t.check(
			`inspector: ${ label } (${ result.computed })`,
			result.value,
			expected
		);
	}
	await page.close();

	const context = await browser.newContext( {
		viewport: { width: 1280, height: 800 },
		reducedMotion: 'no-preference',
	} );
	const motion = await context.newPage();
	const scenes =
		'<section class="neco-fx neco-sc-blur-reveal" data-neco-sr=\'{"start":0,"distance":40}\'><div class="neco-cover__content">body</div></section>' +
		'<section class="neco-fx" data-neco-px=\'{"y":100}\'>parallax</section>' +
		'<section class="neco-fx neco-pin" data-neco-pin=\'{"enter":"fade","enterRatio":20,"middle":"stay","middleRatio":60,"exit":"fade","exitRatio":20,"strength":50}\'><div class="neco-pinned__stage"><div class="neco-pinned__content">pinned body</div></div></section><div style="height:2000px"></div>';
	await motion.setContent( scenes );
	await motion.addStyleTag( { content: css } );
	t.check(
		'motion: pin remains static before runtime initializes',
		await motion.$eval(
			'.neco-pinned__stage',
			( el ) => getComputedStyle( el ).position
		),
		'static'
	);
	await motion.addScriptTag( { type: 'module', content: runtime } );
	await motion.waitForFunction(
		() =>
			document
				.querySelector( '[data-neco-px]' )
				.style.getPropertyValue( '--neco-px-y' ) !== ''
	);
	t.check(
		'motion: scroll reveal armed before preference change',
		await motion.$eval( '.neco-sc-blur-reveal', ( el ) =>
			el.classList.contains( 'is-neco-sr' )
		),
		true
	);
	await motion.emulateMedia( { reducedMotion: 'reduce' } );
	await motion.waitForFunction(
		() =>
			! document
				.querySelector( '.neco-sc-blur-reveal' )
				.classList.contains( 'is-neco-sr' )
	);
	t.check(
		'motion: hidden body restored on preference change',
		await motion.$eval(
			'.neco-cover__content',
			( el ) => getComputedStyle( el ).opacity
		),
		'1'
	);
	t.check(
		'motion: pinned body restored on preference change',
		await motion.$eval(
			'.neco-pinned__content',
			( el ) => getComputedStyle( el ).opacity
		),
		'1'
	);
	await motion.evaluate( () => scrollTo( 0, 300 ) );
	await motion.waitForTimeout( 100 );
	t.check(
		'motion: parallax remains stopped after scrolling',
		await motion.$eval( '[data-neco-px]', ( el ) =>
			el.style.getPropertyValue( '--neco-px-y' )
		),
		''
	);
	await context.close();

	for ( const simplify of [ false, true ] ) {
		const phone = await browser.newContext( {
			viewport: { width: 390, height: 844 },
			isMobile: true,
			hasTouch: true,
		} );
		const p = await phone.newPage();
		await p.setContent(
			`<meta name="viewport" content="width=device-width,initial-scale=1"><script type="application/json" id="wp-script-module-data-@neco/motion/runtime">{"simplifyMobile":${ simplify }}</script>` +
				scenes.replace(
					'data-neco-sr=',
					'data-neco-off="sr" data-neco-sr='
				)
		);
		await p.addStyleTag( { content: css } );
		await p.addScriptTag( { type: 'module', content: runtime } );
		await p.waitForTimeout( 100 );
		t.check(
			`motion: mobile ${
				simplify ? 'simplification' : 'effect off'
			} keeps scroll reveal static`,
			await p.$eval( '.neco-sc-blur-reveal', ( el ) =>
				el.classList.contains( 'is-neco-sr' )
			),
			false
		);
		if ( simplify ) {
			t.check(
				'motion: mobile simplification keeps pin static',
				await p.$eval( '.neco-pin', ( el ) =>
					el.classList.contains( 'is-neco-pinned' )
				),
				false
			);
			t.check(
				'motion: simplified pin has no extra scroll length',
				await p.$eval( '.neco-pin', ( el ) =>
					Math.round( el.getBoundingClientRect().height )
				),
				844
			);
		}
		await phone.close();
	}
} catch ( error ) {
	t.ok( 'suite completed without exception', false );
	throw error;
} finally {
	await browser.close();
	t.done();
}
