// 翻訳：訳文は原文の設定を保つ — with the real block definitions, a source that holds settings
// equal to their defaults, settings unknown to the current block version, and nested blocks
// (the "1-1" case) is translated; the server's structure check (emulated here: every
// attribute but the text paths must match) passes, and the editor's plain re-serialization —
// what was saved before the fix — is shown to fail it.
import { open, check } from '../lib.mjs';

const { browser, page, errors } = await open( [] );
const result = await page.evaluate( async () => {
	const h = window.harness;
	const blocks = { parse: h.parse, serialize: h.serialize, getBlockType: h.getBlockType };
	window.wp = { ...( window.wp || {} ), blocks };
	window.necoTranslate = {
		translatable: {
			'neco/shaped-cover': { attributes: { heading: 'rich', body: 'rich', buttonText: 'text' } },
		},
	};
	// Source as a site may hold it: saved by the editor, then with a default written out
	// (textColor) and a setting unknown to the current block version (oldSetting).
	const saved = h.serialize( [
		h.createBlock( 'core/group', { layout: { type: 'constrained' } }, [
			h.createBlock( 'neco/shaped-cover', { heading: 'ようこそ' } ),
			h.createBlock( 'core/paragraph', { content: '本文です' } ),
		] ),
	] );
	const source = saved
		.replace( '<!-- wp:group {', '<!-- wp:group {"oldSetting":"kept",' )
		.replace( '<!-- wp:neco/shaped-cover {', '<!-- wp:neco/shaped-cover {"textColor":"#ffffff",' );
	const flatValid = ( html ) => {
		const flat = ( list ) => list.flatMap( ( b ) => [ b, ...flat( b.innerBlocks ) ] );
		return flat( h.parse( html ) ).every( ( b ) => b.isValid );
	};
	if ( ! flatValid( source ) || source === saved ) {
		return { error: 'fixture is not valid: ' + source };
	}
	const engine = {
		load: async () => {},
		translate: async ( text ) => ( { 'ようこそ': 'Welcome', '本文です': 'This is the body' }[ text ] || text ),
	};
	const out = await h.translate.translatePost(
		{ title: 'タイトル', excerpt: '', content: source },
		{
			engine,
			source: 'ja',
			target: 'en',
			glossary: [],
			lookup: async () => ( {} ),
			signal: new AbortController().signal,
			progress: () => {},
		}
	);
	// What the old code saved: the editor's own serialization of the translated blocks.
	const parsed = h.parse( source );
	const cover = parsed[ 0 ].innerBlocks[ 0 ];
	cover.attributes.heading = 'Welcome';
	const old = h.serialize( parsed );
	return { content: out.content, old, source };
} );
if ( result.error ) {
	check( 'fixture', false, result.error );
	process.exit( 1 );
}

// Server check, emulated: block names, tree, and every non-text attribute must be equal.
const raw = ( html ) =>
	page.evaluate( ( html ) => {
		const re = /<!--\s+(\/)?wp:([a-z0-9\/-]+)\s+(\{[\s\S]*?\})?\s*(\/)?-->/g;
		const stack = [ { inner: [] } ];
		let m;
		while ( ( m = re.exec( html ) ) ) {
			const [ , close, name, json, selfClose ] = m;
			if ( close ) {
				const done = stack.pop();
				stack[ stack.length - 1 ].inner.push( done );
				continue;
			}
			const block = { name: name.includes( '/' ) ? name : 'core/' + name, attrs: json ? JSON.parse( json ) : {}, inner: [] };
			if ( selfClose ) {
				stack[ stack.length - 1 ].inner.push( block );
			} else {
				stack.push( block );
			}
		}
		return stack[ 0 ].inner;
	}, html );
const TEXT = { 'neco/shaped-cover': [ 'heading', 'body', 'buttonText' ], 'core/paragraph': [ 'content' ] };
const sorted = ( v ) => ( v && typeof v === 'object' && ! Array.isArray( v ) ? Object.fromEntries( Object.keys( v ).sort().map( ( k ) => [ k, sorted( v[ k ] ) ] ) ) : v );
function problem( a, b, path = '' ) {
	if ( a.length !== b.length ) {
		return `count ${ path }`;
	}
	for ( let i = 0; i < a.length; i++ ) {
		const where = path ? `${ path }-${ i + 1 }` : String( i + 1 );
		if ( a[ i ].name !== b[ i ].name ) {
			return `name ${ where }`;
		}
		const strip = ( attrs ) => {
			const copy = { ...attrs };
			( TEXT[ a[ i ].name ] || [] ).forEach( ( k ) => delete copy[ k ] );
			return JSON.stringify( sorted( copy ) );
		};
		if ( strip( a[ i ].attrs ) !== strip( b[ i ].attrs ) ) {
			return `翻訳対象でない設定が原文と違います（${ where } 番目のブロック）`;
		}
		const inner = problem( a[ i ].inner, b[ i ].inner, where );
		if ( inner ) {
			return inner;
		}
	}
	return null;
}
const src = await raw( result.source );
const oldProblem = problem( src, await raw( result.old ) );
check( 'before the fix: the editor re-serialization fails the server check (reproduced)', /翻訳対象でない設定が原文と違います/.test( oldProblem || '' ), String( oldProblem ) );
const newProblem = problem( src, await raw( result.content ) );
check( 'after the fix: the translation passes the server check', newProblem === null, String( newProblem ) + '\n' + result.content );
// (The harness's stand-in paragraph keeps its text in an attribute, so it is not translated
// here; the real paragraph block's text is HTML and is translated.)
check( 'the text is translated (cover heading, in its attribute and its saved HTML)', /"heading":"Welcome"/.test( result.content ) && /neco-cover__heading[^>]*>Welcome</.test( result.content ), result.content.slice( 0, 400 ) );
check( 'settings are kept: default colour, unknown setting', /"textColor":"#ffffff"/.test( result.content ) && /"oldSetting":"kept"/.test( result.content ) );
const back = await page.evaluate( ( html ) => {
	const flat = ( list ) => list.flatMap( ( b ) => [ b, ...flat( b.innerBlocks ) ] );
	return flat( window.harness.parse( html ) ).map( ( b ) => [ b.name, b.isValid ] );
}, result.content );
check( 'the translation opens in the editor without block errors', back.every( ( [ , valid ] ) => valid ), JSON.stringify( back ) );
check( 'no page errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
