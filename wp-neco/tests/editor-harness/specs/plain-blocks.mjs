// 一言で直す on real WP-NECO blocks (registered from their block.json): the colour of a
// シェイプカバー (its own text / overlay / button colours), the WP-NECO 見出し (its new colour
// setting), the text inside a ヒーロー, and 全幅 — applied, saved, parsed back as valid, and
// shown on the canvas.
import { open, check } from '../lib.mjs';

const { browser, page, errors } = await open( [
	[ 'neco/shaped-cover', { heading: 'ようこそ' } ],
	[ 'neco/heading', { content: '選ばれる理由' } ],
	[ 'neco/hero', {} ],
] );
await page.waitForTimeout( 400 );

// Same environment as the design bar tool (makeEnv), selected block by index.
const run = ( index, text ) =>
	page.evaluate(
		( [ index, text ] ) => {
			const h = window.harness;
			const editor = h.select( 'core/block-editor' );
			const blocks = editor.getBlocks();
			const nodes = {};
			const walk = ( list, parent ) =>
				list.forEach( ( b ) => {
					nodes[ b.clientId ] = { clientId: b.clientId, name: b.name, attributes: b.attributes, parent, children: b.innerBlocks.map( ( c ) => c.clientId ) };
					walk( b.innerBlocks, b.clientId );
				} );
			walk( blocks );
			const tree = { selected: blocks[ index ].clientId, nodes, roots: blocks.map( ( b ) => b.clientId ) };
			const env = h.makeEnv( [], [], [ { slug: 'base', name: 'Base', color: '#ffffff' }, { slug: 'contrast', name: 'Contrast', color: '#111111' } ] );
			const plan = h.plain.plan( text, tree, env );
			const patches = h.plain.patches( plan.changes, tree, env );
			h.dispatch( 'core/block-editor' ).updateBlockAttributes( Object.keys( patches ), patches, true );
			const after = h.select( 'core/block-editor' ).getBlocks();
			const html = h.serialize( after );
			const back = h.parse( html );
			const flat = ( list ) => list.flatMap( ( b ) => [ b, ...flat( b.innerBlocks ) ] );
			return {
				changes: plan.changes.map( ( c ) => ( { key: c.key, target: c.target, after: c.after, n: c.clientIds.length } ) ),
				rest: plan.rest,
				notes: plan.notes,
				attrs: after[ index ].attributes,
				valid: flat( back ).every( ( b ) => b.isValid ),
				html,
			};
		},
		[ index, text ]
	);

let r = await run( 0, '文字を赤くして' );
check( 'シェイプカバー「文字を赤くして」: one change to its own text colour', r.changes.length === 1 && r.changes[ 0 ].key === 'textColor' && r.attrs.textColor === '#d32f2f', JSON.stringify( r.changes ) + JSON.stringify( r.notes ) );
check( 'シェイプカバー: saved and parsed back as valid', r.valid );
const shown = await page.evaluate( () => {
	const el = document.querySelector( '.wp-block-neco-shaped-cover' );
	const text = el && [ ...el.querySelectorAll( '*' ) ].find( ( e ) => e.textContent.trim() === 'ようこそ' && ! e.children.length );
	return text ? getComputedStyle( text ).color : null;
} );
check( 'シェイプカバー: the heading is drawn red on the canvas', shown === 'rgb(211, 47, 47)', String( shown ) );
r = await run( 0, '背景を黒っぽく' );
check( 'シェイプカバー「背景を黒っぽく」: overlay colour', r.attrs.overlayColor === '#111111', JSON.stringify( r.changes ) );
r = await run( 0, 'ボタンの文字を白く' );
check( 'シェイプカバー「ボタンの文字を白く」: button text colour', r.attrs.buttonTextColor === '#ffffff', JSON.stringify( r.changes ) );
r = await run( 0, '全幅表示にして' );
check( 'シェイプカバー「全幅表示にして」: align full', r.attrs.align === 'full' && r.valid, JSON.stringify( { c: r.changes, n: r.notes } ) );
check( 'シェイプカバー: saved with the alignfull class', /<section class="wp-block-neco-shaped-cover alignfull /.test( r.html ), r.html.slice( 0, 200 ) );

r = await run( 1, '文字を赤くして' );
check( 'WP-NECO 見出し「文字を赤くして」: through its colour setting', r.changes.length === 1 && r.attrs.style?.color?.text === '#d32f2f', JSON.stringify( r ) );
check( 'WP-NECO 見出し: saved and parsed back as valid', r.valid );
const headingColor = await page.evaluate( () => getComputedStyle( document.querySelector( '.wp-block-neco-heading' ) ).color );
check( 'WP-NECO 見出し: drawn red on the canvas', headingColor === 'rgb(211, 47, 47)', headingColor );

r = await run( 2, '文字を白くして' );
check( 'ヒーロー (no text colour of its own): its slide gets the colour (the text inside inherits it)', r.changes.length === 1 && r.changes[ 0 ].n === 1 && /の中/.test( r.changes[ 0 ].target ), JSON.stringify( { c: r.changes, n: r.notes } ) );
const slide = await page.evaluate( () => getComputedStyle( document.querySelector( '.wp-block-neco-hero-slide, .wp-block-neco-hero [class*="hero-slide"]' ) || document.body ).color );
check( 'ヒーロー: the slide is drawn white on the canvas', slide === 'rgb(255, 255, 255)', slide );
check( 'ヒーロー: still valid after the change', r.valid );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
