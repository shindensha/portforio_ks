/**
 * ContextBuilder (design §7.7.1): what the editor can tell the AI about the selection. Every
 * section is shown to the user before sending and can be left out. Nothing here reads keys,
 * cookies, user information or other posts.
 */
import { select } from '@wordpress/data';
import {
	blockSources,
	guideFor,
	presetsFor,
	relatedSettings,
} from './extra-context';

export interface ContextSection {
	id: string;
	label: string;
	text: string;
	/** Included by default. */
	on: boolean;
}

export interface Finding {
	level: 'warn' | 'info';
	text: string;
}

type Attrs = Record< string, unknown >;

interface BlockLike {
	clientId: string;
	name: string;
	attributes: Attrs;
	innerBlocks: BlockLike[];
}

const SECRET =
	/(secret|password|passwd|token|api[_-]?key|authorization|cookie|nonce)/i;
const STYLE_PROPS = [
	'display',
	'position',
	'box-sizing',
	'width',
	'max-width',
	'min-width',
	'height',
	'margin',
	'padding',
	'font-family',
	'font-size',
	'line-height',
	'letter-spacing',
	'writing-mode',
	'flex-direction',
	'flex-wrap',
	'justify-content',
	'align-items',
	'gap',
	'grid-template-columns',
	'overflow-x',
	'transform',
	'z-index',
	'color',
	'background-color',
];

function canvasDoc(): Document {
	const frame = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	return frame?.contentDocument || document;
}

/**
 * Attributes without long text and without anything that looks like a secret.
 *
 * @param attrs Block attributes.
 * @param limit Characters kept from each string.
 */
export function cleanAttributes( attrs: Attrs, limit = 300 ): Attrs {
	const out: Attrs = {};
	for ( const [ key, value ] of Object.entries( attrs || {} ) ) {
		if ( SECRET.test( key ) || value === undefined ) {
			continue;
		}
		out[ key ] = cleanValue( value, limit, 0 );
	}
	return out;
}

function cleanValue( value: unknown, limit: number, depth: number ): unknown {
	if ( typeof value === 'string' ) {
		const plain = value.replace( /<[^>]*>/g, '' );
		return plain.length > limit ? plain.slice( 0, limit ) + '…' : plain;
	}
	if ( depth > 4 ) {
		return '…';
	}
	if ( Array.isArray( value ) ) {
		const items = value
			.slice( 0, 20 )
			.map( ( v ) => cleanValue( v, limit, depth + 1 ) );
		return value.length > 20 ? [ ...items, '…' ] : items;
	}
	if ( value && typeof value === 'object' ) {
		const out: Attrs = {};
		for ( const [ k, v ] of Object.entries( value as Attrs ) ) {
			if ( ! SECRET.test( k ) ) {
				out[ k ] = cleanValue( v, limit, depth + 1 );
			}
		}
		return out;
	}
	return value;
}

function outline( block: BlockLike, depth: number, lines: string[] ): void {
	if ( lines.length > 60 || depth > 4 ) {
		return;
	}
	const id = ( block.attributes?.necoId as string ) || '';
	lines.push(
		`${ '  '.repeat( depth ) }- ${ block.name }${ id ? ` (#${ id })` : '' }`
	);
	for ( const inner of block.innerBlocks || [] ) {
		outline( inner, depth + 1, lines );
	}
}

/**
 * The selected block's element in the canvas.
 *
 * @param clientId Block client id.
 */
export function selectedElement( clientId: string ): HTMLElement | null {
	return canvasDoc().getElementById( `block-${ clientId }` );
}

/**
 * Computed styles of the element, as CSS text.
 *
 * @param el Element.
 */
function computed( el: HTMLElement ): string {
	const view = el.ownerDocument.defaultView;
	if ( ! view ) {
		return '';
	}
	const style = view.getComputedStyle( el );
	return STYLE_PROPS.map(
		( p ) => `${ p }: ${ style.getPropertyValue( p ) };`
	).join( '\n' );
}

/**
 * Local layout checks at the current canvas width: content wider than the screen, fixed
 * widths, very small text. Shown even without AI.
 *
 * @param el Element.
 */
export function diagnose( el: HTMLElement | null ): Finding[] {
	if ( ! el ) {
		return [];
	}
	const doc = el.ownerDocument;
	const view = doc.defaultView;
	if ( ! view ) {
		return [];
	}
	const width = doc.documentElement.clientWidth;
	const findings: Finding[] = [];
	const nodes = [
		el,
		...Array.from( el.querySelectorAll< HTMLElement >( '*' ) ),
	].slice( 0, 400 );
	const describe = ( node: HTMLElement ) => {
		const cls = Array.from( node.classList )
			.filter( ( c ) => ! c.startsWith( 'is-' ) )
			.slice( 0, 2 )
			.join( '.' );
		return `${ node.tagName.toLowerCase() }${ cls ? '.' + cls : '' }`;
	};
	let small = 0;
	for ( const node of nodes ) {
		const rect = node.getBoundingClientRect();
		const style = view.getComputedStyle( node );
		if ( rect.width > 0 && rect.right > width + 1 ) {
			findings.push( {
				level: 'warn',
				text: `${ describe(
					node
				) } が画面幅（${ width }px）から ${ Math.round(
					rect.right - width
				) }px はみ出しています。`,
			} );
		}
		if (
			node.scrollWidth > node.clientWidth + 1 &&
			[ 'hidden', 'clip' ].includes( style.overflowX )
		) {
			findings.push( {
				level: 'info',
				text: `${ describe(
					node
				) } の中身が幅に収まらず、一部が隠れています（overflow: ${
					style.overflowX
				}）。`,
			} );
		}
		const inline = node.style.width || node.style.minWidth;
		if ( /px$/.test( inline ) && parseFloat( inline ) > width ) {
			findings.push( {
				level: 'warn',
				text: `${ describe(
					node
				) } に固定幅 ${ inline } が指定されています（画面幅 ${ width }px）。`,
			} );
		}
		if (
			node.childNodes.length &&
			Array.from( node.childNodes ).some(
				( c ) => c.nodeType === 3 && ( c.textContent || '' ).trim()
			) &&
			parseFloat( style.fontSize ) < 12
		) {
			small++;
		}
		if ( findings.length > 30 ) {
			break;
		}
	}
	if ( small ) {
		findings.push( {
			level: 'info',
			text: `12px より小さい文字が ${ small } か所あります。スマホでは読みにくくなります。`,
		} );
	}
	return findings;
}

/**
 * Build the context sections for the current selection.
 *
 * @param mode     Assist mode.
 * @param question
 */
export async function buildContext(
	mode: string,
	question = ''
): Promise< {
	sections: ContextSection[];
	findings: Finding[];
} > {
	const be = select( 'core/block-editor' ) as any;
	const ed = select( 'core/editor' ) as any;
	const sections: ContextSection[] = [];
	const width = canvasDoc().documentElement.clientWidth;
	const device =
		( ed?.getDeviceType?.() as string | undefined ) ||
		(
			select( 'core/edit-post' ) as any
		 )?.__experimentalGetPreviewDeviceType?.() ||
		'Desktop';
	sections.push( {
		id: 'page',
		label: 'ページの情報',
		text: [
			`投稿タイプ: ${ ed?.getCurrentPostType?.() || '' }`,
			`状態: ${ ed?.getEditedPostAttribute?.( 'status' ) || '' }`,
			`タイトル: ${ String(
				ed?.getEditedPostAttribute?.( 'title' ) || ''
			).slice( 0, 120 ) }`,
			`プレビュー: ${ device }（キャンバス幅 ${ width }px）`,
		].join( '\n' ),
		on: true,
	} );

	const clientId = be?.getSelectedBlockClientId?.() as string | null;
	let findings: Finding[] = [];
	if ( clientId ) {
		const block = be.getBlock( clientId ) as BlockLike | null;
		if ( block ) {
			const parents = ( be.getBlockParents( clientId ) as string[] ).map(
				( id ) => be.getBlockName( id ) as string
			);
			const attrs = cleanAttributes( block.attributes );
			const necoCss = String( block.attributes?.necoCss || '' );
			delete attrs.necoCss;
			sections.push( {
				id: 'block',
				label: '選択中のブロックと設定値',
				text: [
					`ブロック: ${ block.name }`,
					parents.length
						? `親: ${ parents.join( ' > ' ) }`
						: '親: なし（最上位）',
					`設定値: ${ JSON.stringify( attrs, null, 1 ) }`,
				].join( '\n' ),
				on: true,
			} );
			if ( block.innerBlocks?.length ) {
				const lines: string[] = [];
				outline( block, 0, lines );
				sections.push( {
					id: 'outline',
					label: '中のブロックの構成',
					text: lines.join( '\n' ),
					on: true,
				} );
			}
			if ( necoCss ) {
				sections.push( {
					id: 'elementCss',
					label: '要素CSS',
					text: necoCss.slice( 0, 4000 ),
					on: true,
				} );
			}
			const el = selectedElement( clientId );
			if ( el ) {
				sections.push( {
					id: 'computed',
					label: '計算済みスタイル（インスペクター）',
					text: computed( el ),
					on: mode === 'diagnose',
				} );
				findings = diagnose( el );
				if ( findings.length ) {
					sections.push( {
						id: 'findings',
						label: 'はみ出し等の検出結果',
						text: findings
							.map( ( f ) => `- ${ f.text }` )
							.join( '\n' ),
						on: true,
					} );
				}
			}
		}
	}
	const meta = ed?.getEditedPostAttribute?.( 'meta' ) as Attrs | undefined;
	const pageCss = String( meta?._neco_page_css || '' );
	if ( pageCss ) {
		sections.push( {
			id: 'pageCss',
			label: 'ページCSS',
			text: pageCss.slice( 0, 6000 ),
			on: mode === 'diagnose',
		} );
	}
	// Related settings (guide), presets for the block and where its settings come from.
	const related = relatedSettings( question );
	if ( related ) {
		sections.push( related );
	}
	if ( clientId ) {
		const block = be.getBlock( clientId ) as BlockLike | null;
		if ( block ) {
			const guide = guideFor( block.name );
			if ( guide ) {
				guide.on = mode === 'guide';
				sections.push( guide );
			}
			const sources = blockSources( block.attributes || {} );
			if ( sources ) {
				sections.push( sources );
			}
			const usable = await presetsFor( block.name );
			if ( usable ) {
				usable.on = mode !== 'diagnose';
				sections.push( usable );
			}
		}
	}
	return { sections, findings };
}

/**
 * Context text from the chosen sections.
 *
 * @param sections Sections.
 * @param chosen   Ids of included sections.
 */
export function contextText(
	sections: ContextSection[],
	chosen: Record< string, boolean >
): string {
	return sections
		.filter( ( s ) => chosen[ s.id ] )
		.map( ( s ) => `■ ${ s.label }\n${ s.text }` )
		.join( '\n\n' );
}
