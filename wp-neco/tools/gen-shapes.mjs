/**
 * Edge shapes (masks) for the header / footer studio and the cover blocks.
 *
 * A shape is drawn for a BOTTOM edge in a 1440 × 100 box: filled (black) = the part of the
 * block that stays, empty = cut away. Each path may be partly transparent (layered shapes).
 * Top edges and mirrored shapes are made from the same paths by the users of the data.
 *
 * Built-in shapes are written here; the owner's shapes come from design/shapes/*.svg (listed in
 * design/shapes/shapes.json). SVGs are reduced to their paths: only path / polygon / rect with
 * fill, opacity and fill-rule are kept; anything else (images, text, transforms, filters …)
 * stops the build.
 *
 * Writes plugin/data/shapes.json (PHP) and packages/blocks/shared/edge-shapes.ts (blocks).
 * Run: node tools/gen-shapes.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL( '../', import.meta.url );
const W = 1440;

// Built-in shapes, as the part that stays (above the line). Layered ones: the top layer is
// solid, lower layers are partly transparent.
const zig = () => {
	let d = 'M0,0 L0,60';
	for ( let x = 0; x < W; x += 80 ) {
		d += ` L${ x + 40 },100 L${ x + 80 },60`;
	}
	return d + ` L${ W },0 Z`;
};
const BUILT_IN = [
	{ name: 'wave', label: '波', paths: [ { d: 'M0,62 C300,24 560,22 820,54 C1060,84 1260,86 1440,56 L1440,0 L0,0 Z' } ] },
	{
		name: 'waves',
		label: '重なる波',
		paths: [
			{ d: 'M0,72 C240,60 470,58 720,72 C960,86 1200,88 1440,74 L1440,0 L0,0 Z', opacity: 0.35 },
			{ d: 'M0,54 C190,72 380,76 580,58 C780,40 980,36 1180,54 C1300,64 1390,64 1440,60 L1440,0 L0,0 Z', opacity: 0.5 },
			{ d: 'M0,34 C160,14 330,12 500,32 C680,54 860,58 1040,38 C1200,20 1340,18 1440,28 L1440,0 L0,0 Z' },
		],
	},
	{ name: 'curve', label: 'カーブ', paths: [ { d: 'M0,0 Q720,130 1440,0 Z' } ] },
	{
		name: 'curves',
		label: '重なるカーブ',
		paths: [
			{ d: 'M0,36 Q720,136 1440,36 L1440,0 L0,0 Z', opacity: 0.35 },
			{ d: 'M0,16 Q720,104 1440,16 L1440,0 L0,0 Z', opacity: 0.5 },
			{ d: 'M0,0 Q720,64 1440,0 Z' },
		],
	},
	{ name: 'slant', label: '斜め', paths: [ { d: 'M0,0 L1440,0 L0,100 Z' } ] },
	{
		name: 'slants',
		label: '重なる斜め',
		paths: [
			{ d: 'M0,100 L1440,42 L1440,0 L0,0 Z', opacity: 0.35 },
			{ d: 'M0,82 L1440,20 L1440,0 L0,0 Z', opacity: 0.5 },
			{ d: 'M0,64 L1440,0 L0,0 Z' },
		],
	},
	{ name: 'triangle', label: '三角', paths: [ { d: 'M0,0 L720,96 L1440,0 Z' } ] },
	{
		name: 'triangles',
		label: '重なる三角',
		paths: [
			{ d: 'M0,40 L720,100 L1440,40 L1440,0 L0,0 Z', opacity: 0.35 },
			{ d: 'M0,20 L720,82 L1440,20 L1440,0 L0,0 Z', opacity: 0.5 },
			{ d: 'M0,0 L720,62 L1440,0 Z' },
		],
	},
	// A pattern: keeps its proportions on narrow screens (see keep / focus below).
	{ name: 'zigzag', label: 'ギザギザ', paths: [ { d: zig() } ], keep: true, focus: 0.5 },
];

/** Paths of an SVG file (black = stays). */
function readSvg( file ) {
	const svg = readFileSync( file, 'utf8' );
	for ( const bad of [ '<image', '<text', '<use', '<filter', '<mask', '<clipPath', 'transform=', '<script', 'href=', '<linearGradient', '<radialGradient' ] ) {
		if ( svg.includes( bad ) ) {
			throw new Error( `${ file }: ${ bad } is not allowed in a shape` );
		}
	}
	const box = /viewBox="([\d.\s-]+)"/.exec( svg )?.[ 1 ].trim().split( /\s+/ ).map( Number );
	if ( ! box || box[ 3 ] !== 100 ) {
		throw new Error( `${ file }: the box must be 100 high (viewBox="0 0 1440 100")` );
	}
	// Class rules of the <style> block: opacity / fill-opacity / fill-rule.
	const classes = {};
	const style = /<style[^>]*>([\s\S]*?)<\/style>/.exec( svg )?.[ 1 ] || '';
	for ( const [ , selectors, body ] of style.matchAll( /([^{}]+)\{([^}]*)\}/g ) ) {
		for ( const sel of selectors.split( ',' ).map( ( s ) => s.trim().replace( /^\./, '' ) ) ) {
			classes[ sel ] = { ...( classes[ sel ] || {} ) };
			for ( const decl of body.split( ';' ) ) {
				const [ k, v ] = decl.split( ':' ).map( ( x ) => x?.trim() );
				if ( k ) {
					classes[ sel ][ k ] = v;
				}
			}
		}
	}
	const paths = [];
	const attr = ( tag, name ) => new RegExp( `\\s${ name }="([^"]*)"` ).exec( tag )?.[ 1 ];
	for ( const [ tag, kind ] of svg.matchAll( /<(path|polygon|rect)\b[^>]*>/g ) ) {
		const props = {};
		for ( const c of ( attr( tag, 'class' ) || '' ).split( /\s+/ ).filter( Boolean ) ) {
			Object.assign( props, classes[ c ] || {} );
		}
		for ( const k of [ 'opacity', 'fill-opacity', 'fill-rule', 'fill' ] ) {
			const v = attr( tag, k );
			if ( v !== undefined ) {
				props[ k ] = v;
			}
		}
		if ( props.fill === 'none' ) {
			continue;
		}
		let d = '';
		if ( kind === 'path' ) {
			d = attr( tag, 'd' );
		} else if ( kind === 'polygon' ) {
			const n = ( attr( tag, 'points' ) || '' ).trim().split( /[\s,]+/ ).map( Number );
			for ( let i = 0; i < n.length; i += 2 ) {
				d += `${ i ? 'L' : 'M' }${ n[ i ] },${ n[ i + 1 ] } `;
			}
			d += 'Z';
		} else {
			const [ x, y, w, h ] = [ 'x', 'y', 'width', 'height' ].map( ( k ) => Number( attr( tag, k ) || 0 ) );
			d = `M${ x },${ y } H${ x + w } V${ y + h } H${ x } Z`;
		}
		if ( ! d || ! /^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]+$/.test( d ) ) {
			throw new Error( `${ file }: unexpected path data` );
		}
		const opacity = Number( props.opacity ?? 1 ) * Number( props[ 'fill-opacity' ] ?? 1 );
		const path = { d: d.replace( /\s+/g, ' ' ).trim() };
		if ( opacity < 1 ) {
			path.opacity = Math.round( opacity * 1000 ) / 1000;
		}
		if ( props[ 'fill-rule' ] === 'evenodd' ) {
			path.rule = 'evenodd';
		}
		paths.push( path );
	}
	if ( ! paths.length ) {
		throw new Error( `${ file }: no paths` );
	}
	// Wider drawings are cut to the 1440 box (what lies outside is never shown).
	return { width: box[ 2 ], paths };
}

const list = JSON.parse( readFileSync( new URL( 'design/shapes/shapes.json', root ), 'utf8' ) );
const shapes = [ ...BUILT_IN.map( ( s ) => ( { ...s, source: 'built-in' } ) ) ];
for ( const item of list.shapes ) {
	const { paths } = readSvg( new URL( `design/shapes/${ item.file }`, root ) );
	const shape = { name: item.name, label: item.label, paths, source: 'owner' };
	// keep: the drawing is a pattern (stars, paws …) that must not be squeezed on a narrow
	// screen: it keeps its proportions and shows the part around focus (0 left … 1 right).
	if ( item.keep ) {
		shape.keep = true;
		shape.focus = Math.min( 1, Math.max( 0, Number( item.focus ?? 0.5 ) ) );
	}
	shapes.push( shape );
}

writeFileSync(
	new URL( 'plugin/data/shapes.json', root ),
	JSON.stringify( { note: 'Generated by tools/gen-shapes.mjs. A shape is a bottom edge in a 1440 × 100 box; filled = stays.', width: W, shapes }, null, '\t' ) + '\n'
);
writeFileSync(
	new URL( 'packages/blocks/shared/edge-shapes.ts', root ),
	'/* Generated by tools/gen-shapes.mjs — do not edit by hand. */\n/* eslint-disable */\n' +
		'export interface EdgePath { d: string; opacity?: number; rule?: string }\n' +
		'export const EDGE_SHAPES: Array< { name: string; label: string; paths: EdgePath[]; keep?: boolean; focus?: number } > = ' +
		JSON.stringify( shapes.filter( ( s ) => s.source === 'owner' ).map( ( { name, label, paths, keep, focus } ) => ( { name, label, paths, keep, focus } ) ), null, '\t' ) +
		';\n'
);
// Cover blocks: kept shapes are sized by their height (proportions kept) where the block is
// narrower than the drawing, and show the part around their focus. CSS only (the saved markup
// already carries is-top-<shape> / is-bottom-<shape>).
const kept = shapes.filter( ( s ) => s.keep && s.source === 'owner' );
let css = '/* Generated by tools/gen-shapes.mjs — do not edit by hand. */\n';
for ( const s of kept ) {
	for ( const edge of [ 'top', 'bottom' ] ) {
		css += `.neco-shaped.is-${ edge }-${ s.name } { --neco-${ edge }-mw: max(100%, calc(var(--neco-${ edge }) * ${ W / 100 })); --neco-${ edge }-mx: ${ Math.round( s.focus * 100 ) }%; }\n`;
	}
}
writeFileSync( new URL( 'packages/blocks/shared/shape-keep.css', root ), css );
console.log( `${ shapes.length } shapes (${ list.shapes.length } from design/shapes)` );
