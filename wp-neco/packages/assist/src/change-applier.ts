/**
 * ChangeApplier (design §7.7.2): the AI's change proposal is never run as code. Each change is
 * checked — the target block exists (by necoId), the setting is an allowed appearance path or
 * a known WP-NECO effect, and the value is a plain CSS value or token — before the user can
 * apply it with normal block attribute updates. Applied changes can be undone.
 */
import { dispatch, select } from '@wordpress/data';

export interface Change {
	target?: { necoId?: string };
	attr?: string;
	value?: unknown;
	effect?: {
		add?: {
			trigger?: string;
			effect?: string;
			params?: Record< string, unknown >;
		};
	};
}

export interface Checked {
	change: Change;
	clientId: string | null;
	blockTitle: string;
	baseline?: string;
	label: string;
	ok: boolean;
	reason: string;
}

export interface Proposal {
	summary: string;
	changes: Checked[];
}

const STYLE_ROOTS = [
	'color',
	'spacing',
	'border',
	'typography',
	'shadow',
	'dimensions',
];
const PLAIN_ATTRS = [ 'textAlign', 'align' ];
const EFFECT_PREFIXES = [ 'reveal.', 'loop.', 'hover.', 'scroll.' ];
const TRIGGERS = [ 'inview', 'load', 'visible', 'hover', 'scroll', 'click' ];

/**
 * The JSON proposal in an answer (```json … ``` or the first {...} block).
 *
 * @param text Answer text.
 */
export function extract(
	text: string
): { summary?: string; changes?: Change[] } | null {
	const fenced = text.match( /```(?:json)?\s*([\s\S]*?)```/ );
	const raw = fenced
		? fenced[ 1 ]
		: text.slice( text.indexOf( '{' ), text.lastIndexOf( '}' ) + 1 );
	if ( ! raw.trim() ) {
		return null;
	}
	try {
		const data = JSON.parse( raw );
		return data && typeof data === 'object' && Array.isArray( data.changes )
			? data
			: null;
	} catch {
		return null;
	}
}

function safeValue( value: unknown ): boolean {
	if ( typeof value === 'number' || typeof value === 'boolean' ) {
		return Number.isFinite( value as number ) || typeof value === 'boolean';
	}
	if ( typeof value === 'string' ) {
		return (
			value.length <= 200 &&
			! /[<>{};\\]|url\s*\(|expression|javascript:/i.test( value )
		);
	}
	if ( value && typeof value === 'object' && ! Array.isArray( value ) ) {
		return (
			Object.entries( value as object ).length <= 8 &&
			Object.values( value as object ).every( safeValue )
		);
	}
	return false;
}

function findByNecoId( necoId: string ): string | null {
	const be = select( 'core/block-editor' ) as any;
	let found: string | null = null;
	const walk = ( blocks: any[] ) =>
		blocks.forEach( ( b ) => {
			if ( ! found && b.attributes?.necoId === necoId ) {
				found = b.clientId;
			}
			walk( b.innerBlocks || [] );
		} );
	walk( be.getBlocks() );
	return found;
}

function fingerprint( clientId: string | null, change: Change ): string {
	const attrs =
		clientId &&
		( select( 'core/block-editor' ) as any ).getBlockAttributes( clientId );
	if ( ! attrs ) {
		return 'missing';
	}
	const key = change.effect?.add
		? 'necoFx'
		: String( change.attr ).split( '.' )[ 0 ];
	return JSON.stringify( [ attrs.necoId, attrs[ key ] ] );
}

export function stillCurrent( item: Checked ): boolean {
	return Boolean(
		item.ok &&
			item.clientId &&
			item.baseline === fingerprint( item.clientId, item.change )
	);
}

/**
 * Validate a proposal against the editor's blocks, the allowed settings and the effects.
 *
 * @param data         Parsed proposal.
 * @param data.summary
 * @param data.changes
 */
export function check( data: {
	summary?: string;
	changes?: Change[];
} ): Proposal {
	const effects: any[] = ( window as any ).necoMotion?.effects || [];
	const changes = ( data.changes || [] )
		.slice( 0, 30 )
		.map( ( change ): Checked => {
			const necoId = String( change.target?.necoId || '' );
			const clientId = necoId ? findByNecoId( necoId ) : null;
			const name = clientId
				? ( select( 'core/block-editor' ) as any ).getBlockName(
						clientId
				  )
				: '';
			const blockTitle = name
				? ( select( 'core/blocks' ) as any ).getBlockType( name )
						?.title || name
				: necoId;
			const fail = ( reason: string, label = '' ): Checked => ( {
				change,
				clientId,
				blockTitle,
				label,
				ok: false,
				reason,
			} );
			if ( ! clientId ) {
				return fail( '対象のブロックが見つかりません。' );
			}
			if ( change.effect?.add ) {
				const add = change.effect.add;
				const def = effects.find( ( e ) => e.id === add.effect );
				const label = `動き：${ def?.label || add.effect }`;
				if (
					! def ||
					! EFFECT_PREFIXES.some( ( p ) =>
						String( add.effect ).startsWith( p )
					)
				) {
					return fail( 'この動きは使えません。', label );
				}
				if (
					! def.targets.includes( '*' ) &&
					! def.targets.includes( name )
				) {
					return fail( 'このブロックには使えない動きです。', label );
				}
				if ( add.trigger && ! TRIGGERS.includes( add.trigger ) ) {
					return fail( 'きっかけの指定が正しくありません。', label );
				}
				if ( add.params && ! safeValue( add.params ) ) {
					return fail( '設定値が正しくありません。', label );
				}
				return {
					change,
					clientId,
					blockTitle,
					label,
					baseline: fingerprint( clientId, change ),
					ok: true,
					reason: '',
				};
			}
			const attr = String( change.attr || '' );
			const parts = attr.split( '.' );
			const allowed =
				( parts[ 0 ] === 'style' &&
					STYLE_ROOTS.includes( parts[ 1 ] ) &&
					parts.length <= 5 &&
					parts.every( ( p ) => /^[A-Za-z]+$/.test( p ) ) ) ||
				PLAIN_ATTRS.includes( attr );
			const label = `${ attr } → ${ JSON.stringify( change.value ) }`;
			if ( ! allowed ) {
				return fail(
					'変更できない項目です（文章・画像・リンクなどは変更しません）。',
					label
				);
			}
			if ( ! safeValue( change.value ) ) {
				return fail( '値が正しくありません。', label );
			}
			const type = ( select( 'core/blocks' ) as any ).getBlockType(
				name
			);
			if (
				PLAIN_ATTRS.includes( attr ) &&
				! type?.attributes?.[ attr ] &&
				! type?.supports?.[ attr ]
			) {
				return fail( 'このブロックにはない項目です。', label );
			}
			return {
				change,
				clientId,
				blockTitle,
				label,
				baseline: fingerprint( clientId, change ),
				ok: true,
				reason: '',
			};
		} );
	return { summary: String( data.summary || '' ), changes };
}

function setPath(
	obj: Record< string, any >,
	path: string[],
	value: unknown
): Record< string, any > {
	const [ head, ...rest ] = path;
	const copy = { ...( obj || {} ) };
	copy[ head ] = rest.length
		? setPath( copy[ head ] || {}, rest, value )
		: value;
	return copy;
}

/**
 * Apply the chosen valid changes; returns the previous attributes for undo.
 *
 * @param items Checked changes to apply.
 */
export function apply(
	items: Checked[]
): Record< string, Record< string, unknown > > {
	const be = select( 'core/block-editor' ) as any;
	const before: Record< string, Record< string, unknown > > = {};
	if ( ! items.every( stillCurrent ) ) {
		return before;
	}
	const next: Record< string, Record< string, any > > = {};
	for ( const item of items ) {
		if ( ! item.ok || ! item.clientId ) {
			continue;
		}
		const id = item.clientId;
		const attrs = next[ id ] || { ...be.getBlockAttributes( id ) };
		if ( ! before[ id ] ) {
			const current = be.getBlockAttributes( id ) || {};
			before[ id ] = {
				style: current.style,
				necoFx: current.necoFx,
				textAlign: current.textAlign,
				align: current.align,
			};
		}
		if ( item.change.effect?.add ) {
			const add = item.change.effect.add;
			const fx = attrs.necoFx || { v: 1 };
			const list = add.effect!.startsWith( 'hover.' )
				? 'interact'
				: 'anim';
			const group = add.effect!.split( '.' )[ 0 ];
			const items2 = ( fx[ list ] || [] ).filter(
				( x: any ) => String( x.effect ).split( '.' )[ 0 ] !== group
			);
			items2.push( {
				id:
					{ reveal: 'rv', loop: 'lp', hover: 'hv', scroll: 'px' }[
						group
					] || group,
				trigger:
					add.trigger ||
					{ hover: 'hover', scroll: 'scroll', loop: 'visible' }[
						group
					] ||
					'inview',
				effect: add.effect,
				params: add.params || {},
			} );
			attrs.necoFx = { ...fx, v: 1, [ list ]: items2 };
		} else {
			const path = String( item.change.attr ).split( '.' );
			Object.assign( attrs, setPath( attrs, path, item.change.value ) );
		}
		next[ id ] = attrs;
	}
	const editor = dispatch( 'core/block-editor' ) as any;
	const patches = Object.fromEntries(
		Object.entries( next ).map( ( [ id, attrs ] ) => [
			id,
			{
				style: attrs.style,
				necoFx: attrs.necoFx,
				textAlign: attrs.textAlign,
				align: attrs.align,
			},
		] )
	);
	editor.updateBlockAttributes( Object.keys( patches ), patches, true );
	return before;
}

/**
 * Restore the attributes saved before applying.
 *
 * @param before Previous attributes by block.
 */
export function undo(
	before: Record< string, Record< string, unknown > >
): void {
	const editor = dispatch( 'core/block-editor' ) as any;
	Object.entries( before ).forEach( ( [ id, attrs ] ) =>
		editor.updateBlockAttributes( id, attrs )
	);
}
