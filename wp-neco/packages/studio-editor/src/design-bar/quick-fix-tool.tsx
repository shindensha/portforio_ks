/**
 * Design bar tool "一言で直す" (design S4 / E6, presentation release §3).
 *
 * Type what you want ("スマホだけ、カード同士のすき間を少し詰めて。文字はそのまま") and see
 * the change proposals before applying them: each names its target block (it may be the
 * parent or the sibling cards of the selected block), the property, the device, the value
 * before and where it comes from, the new value and the reason. The checked proposals are
 * tried on the canvas at once (the targets are outlined); "やめる" or closing restores the
 * blocks, "適用する" stores them in one dispatch, so one undo puts everything back.
 *
 * Sizes, devices and targets are read by plain.ts; the other phrases (colour, shadow,
 * motion, mood…) by the dictionary of quick-fix.ts on the selected block. Questions such as
 * "スマホで予約ボタンが見つけやすいか" are answered with a check of the page (no AI needed);
 * phrases neither understands can be handed to the AI assistant (Assist).
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button, CheckboxControl, TextControl } from '@wordpress/components';
import { useSettings } from '@wordpress/block-editor';
import { getBlockType } from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { combined, interpret, type Proposal } from './quick-fix';
import {
	cssOf,
	DEVICE_LABEL,
	patches,
	plan,
	type PlainChange,
	type PlainEnv,
	type PlainPlan,
	type PlainTree,
	type PropKey,
} from './plain';
import { specsFor } from '../drag/model';
import { supportsFor } from '../drag/supports';
import {
	blockElement,
	canvas,
	measureFontTokens,
	measureTokens,
} from '../drag/handles';
import { chooseDevice } from '../../../editor-core/src/editing-context';
import type { DesignTool, ToolContext } from './tools';

const EXAMPLES = [
	'スマホだけ、カード同士のすき間を少し詰めて。文字はそのまま',
	'カードの中をゆったりさせて',
	'ヒーローを画面の高さの3分の2くらいに',
	'本文は親幅いっぱい、最大720px',
	'スマホで予約ボタンが見つけやすいか',
	'文字を赤くして',
	'全幅表示にして',
	'背景をアクセントカラーに',
	'もう少し大きく、角を丸く',
	'ふわっと出して',
];

export function list( raw: any ): any[] {
	if ( Array.isArray( raw ) ) {
		return raw;
	}
	return raw
		? [
				...( raw.custom || [] ),
				...( raw.theme || [] ),
				...( raw.default || [] ),
		  ]
		: [];
}

function askAssist( text: string ): void {
	( window as any ).__necoAssistAsk = text;
	window.dispatchEvent(
		new window.CustomEvent( 'neco-assist-ask', { detail: { text } } )
	);
	try {
		( dispatch( 'core/interface' ) as any ).enableComplementaryArea(
			'core',
			'neco-assist/neco-assist'
		);
	} catch {
		// The assistant is not available here.
	}
}

/**
 * The page as a tree for plain.ts.
 * @param selected
 */
export function readTree( selected: string ): PlainTree {
	const editor = select( 'core/block-editor' ) as any;
	const nodes: PlainTree[ 'nodes' ] = {};
	const walk = ( blocks: any[], parent?: string ) => {
		for ( const block of blocks ) {
			nodes[ block.clientId ] = {
				clientId: block.clientId,
				name: block.name,
				attributes: block.attributes || {},
				parent,
				children: ( block.innerBlocks || [] ).map(
					( child: any ) => child.clientId
				),
			};
			walk( block.innerBlocks || [], block.clientId );
		}
	};
	const blocks = editor.getBlocks() || [];
	walk( blocks );
	return {
		selected,
		nodes,
		roots: blocks.map( ( block: any ) => block.clientId ),
	};
}

const MEASURE: Partial<
	Record< PropKey, ( style: CSSStyleDeclaration ) => string >
> = {
	gap: ( style ) => style.rowGap || style.columnGap,
	padding: ( style ) => style.paddingTop,
	margin: ( style ) => style.marginTop,
	fontSize: ( style ) => style.fontSize,
};

function measure( clientId: string, key: PropKey ): number | undefined {
	const element = blockElement( clientId );
	const read = MEASURE[ key ];
	if ( ! element || ! read ) {
		return undefined;
	}
	const view = element.ownerDocument.defaultView;
	if ( ! view ) {
		return undefined;
	}
	let value = parseFloat( read( view.getComputedStyle( element ) ) );
	if ( key === 'gap' && ! value && element.children.length > 1 ) {
		// Stacked children: the space is the second child's top margin.
		value = parseFloat(
			view.getComputedStyle( element.children[ 1 ] as Element ).marginTop
		);
	}
	return Number.isFinite( value ) ? value : undefined;
}

/**
 * Tokens measured on the canvas and block capabilities for plain.ts.
 *
 * @param spacing   Spacing sizes from the editor settings.
 * @param fontSizes Font sizes from the editor settings.
 * @param palette
 */
export function makeEnv(
	spacing: any,
	fontSizes: any,
	palette?: any
): PlainEnv {
	const { doc } = canvas();
	return {
		spacing: measureTokens( doc, list( spacing ) ),
		fontSizes: measureFontTokens( doc, list( fontSizes ) ),
		specs: ( name, attributes ) =>
			specsFor( name, supportsFor( name, attributes ) ),
		title: ( name ) => ( getBlockType( name ) as any )?.title || name,
		measure,
		palette: list( palette ).filter(
			( item: any ) => item && item.slug && typeof item.color === 'string'
		),
		blockInfo: ( name ) => {
			const type: any = getBlockType( name );
			const color: any = type?.supports?.color;
			return {
				color: color
					? {
							// Core's default for "color: true" or an object without "text": text is on.
							text: color === true || color.text !== false,
							background:
								color === true || color.background !== false,
					  }
					: false,
				align: type?.supports?.align,
				attributes: type?.attributes,
			};
		},
	};
}

/**
 * Outline the blocks being changed while their proposals are shown.
 * @param ids
 */
export function useOutline( ids: string[] ) {
	const key = ids.join( ',' );
	useEffect( () => {
		const { doc } = canvas();
		if ( ! ids.length || ! doc.head ) {
			return;
		}
		const style = doc.createElement( 'style' );
		style.setAttribute( 'data-neco-quick-target', '' );
		style.textContent =
			ids.map( ( id ) => `#block-${ CSS.escape( id ) }` ).join( ',' ) +
			'{outline:2px dashed var(--wp-admin-theme-color,#3858e9)!important;outline-offset:2px;}';
		doc.head.appendChild( style );
		return () => style.remove();
		// eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the ids.
	}, [ key ] );
}

export function withStableIds(
	byBlock: Record< string, Record< string, unknown > >
): Record< string, Record< string, unknown > > {
	const neco = ( window as any ).neco;
	const editor = select( 'core/block-editor' ) as any;
	const out: Record< string, Record< string, unknown > > = {};
	for ( const [ id, patch ] of Object.entries( byBlock ) ) {
		const attributes = editor.getBlockAttributes( id ) || {};
		out[ id ] =
			patch.necoSize &&
			! neco?.isValidNecoId?.( attributes.necoId ) &&
			neco?.generateNecoId
				? { ...patch, necoId: neco.generateNecoId() }
				: patch;
	}
	return out;
}

/**
 * Updates several blocks in one action (one undo step).
 * @param byBlock
 * @param persistent
 */
export function updateAll(
	byBlock: Record< string, Record< string, unknown > >,
	persistent: boolean
): void {
	const store = dispatch( 'core/block-editor' ) as any;
	const ids = Object.keys( byBlock );
	if ( ! ids.length ) {
		return;
	}
	if ( ! persistent ) {
		store.__unstableMarkNextChangeAsNotPersistent?.( {
			history: 'ignore',
		} );
	}
	if ( persistent ) {
		// End the ignored preview before updating the same attribute keys.
		store.__unstableMarkLastChangeAsPersistent?.();
	}
	store.updateBlockAttributes( ids, byBlock, true );
}

function ChangeRow( {
	change,
	checked,
	onChange,
	tokens,
	radio,
}: {
	change: PlainChange;
	checked: boolean;
	onChange: ( on: boolean ) => void;
	tokens: PlainEnv[ 'spacing' ];
	radio: boolean;
} ) {
	const [ css, setCss ] = useState( false );
	return (
		<div className={ `neco-quick__change${ checked ? ' is-on' : '' }` }>
			<label className="neco-quick__head" htmlFor={ change.id }>
				<input
					id={ change.id }
					type={ radio ? 'radio' : 'checkbox' }
					checked={ checked }
					onChange={ ( event ) => onChange( event.target.checked ) }
				/>
				<span>
					<strong>{ change.target }</strong>
					{ ' › ' }
					{ change.property }
					<span
						className={ `neco-quick__device is-${ change.device }` }
					>
						{ DEVICE_LABEL[ change.device ] }
					</span>
				</span>
			</label>
			<div className="neco-quick__diff">
				<span className="neco-quick__before">
					{ change.beforeLabel }
					<small>（{ change.sourceLabel }）</small>
				</span>
				<span aria-hidden="true">→</span>
				<span className="screen-reader-text">
					{ __( 'から', 'wp-neco' ) }
				</span>
				<span className="neco-quick__after">{ change.afterLabel }</span>
			</div>
			<p className="neco-quick__reason">{ change.reason }</p>
			<button
				type="button"
				className="neco-quick__css-toggle"
				aria-expanded={ css }
				onClick={ () => setCss( ! css ) }
			>
				{ css
					? __( 'CSSを閉じる', 'wp-neco' )
					: __( 'CSSで見る', 'wp-neco' ) }
			</button>
			{ css && (
				<pre className="neco-quick__css">
					{ cssOf( change, change.key === 'fontSize' ? [] : tokens ) }
				</pre>
			) }
		</div>
	);
}

function QuickFix( ctx: ToolContext ) {
	const [ fontSizes, spacing, palette, shadows ] = useSettings(
		'typography.fontSizes',
		'spacing.spacingSizes',
		'color.palette',
		'shadow.presets'
	) as any[];
	const [ text, setText ] = useState( '' );
	const [ result, setResult ] = useState< {
		plan: PlainPlan;
		proposals: Proposal[];
		unknown: string[];
	} | null >( null );
	const [ chosen, setChosen ] = useState< Record< string, boolean > >( {} );
	const [ canUndo, setCanUndo ] = useState( false );
	const [ done, setDone ] = useState< string | null >( null );
	const hasAssist = Boolean( ( window as any ).necoAssist );
	const box = useRef< HTMLDivElement >( null );
	useEffect( () => {
		box.current?.querySelector< HTMLInputElement >( 'input' )?.focus();
	}, [] );

	const env = useMemo< PlainEnv >(
		() => makeEnv( spacing, fontSizes, palette ),
		[ spacing, fontSizes, palette ]
	);

	/*
	 * Trying the proposals: the chosen changes are shown on the canvas without an undo
	 * step; "やめる" or closing puts the blocks back, "適用する" keeps them as one step.
	 */
	const original = useRef< Record< string, Record< string, any > > >( {} );
	const tree = useRef< PlainTree | null >( null );
	const tried = useRef< Record< string, Record< string, unknown > > >( {} );
	const restore = () => {
		const editor = select( 'core/block-editor' ) as any;
		const back: Record< string, Record< string, unknown > > = {};
		let conflict = false;
		for ( const [ id, preview ] of Object.entries( tried.current ) ) {
			const live = editor.getBlockAttributes( id );
			if ( ! live ) {
				conflict = true;
				continue;
			}
			for ( const [ key, value ] of Object.entries( preview ) ) {
				if (
					JSON.stringify( live[ key ] ) !== JSON.stringify( value )
				) {
					conflict = true;
					continue;
				}
				( back[ id ] ||= {} )[ key ] = original.current[ id ]?.[ key ];
			}
		}
		if ( Object.keys( back ).length ) {
			updateAll( back, false );
		}
		tried.current = {};
		return ! conflict;
	};
	const resetConflict = () => {
		setCanUndo( false );
		setResult( null );
		setDone(
			__(
				'対象が更新されました。現在の状態から変更案を作り直してください。',
				'wp-neco'
			)
		);
	};

	const picked = ( current = result, map = chosen ) => {
		if ( ! current ) {
			return {
				changes: [] as PlainChange[],
				proposals: [] as Proposal[],
			};
		}
		return {
			changes: current.plan.changes.filter(
				( change ) => map[ change.id ]
			),
			proposals: current.proposals.filter(
				( _, i ) => map[ `legacy-${ i }` ]
			),
		};
	};

	const compute = ( current = result, map = chosen ) => {
		const { changes, proposals } = picked( current, map );
		const byBlock =
			tree.current && changes.length
				? patches( changes, tree.current, env )
				: {};
		if ( proposals.length ) {
			const base = original.current[ ctx.clientId ] || {};
			byBlock[ ctx.clientId ] = {
				...( byBlock[ ctx.clientId ] || {} ),
				...combined( proposals, {
					...base,
					...( byBlock[ ctx.clientId ] || {} ),
				} ),
			};
		}
		return withStableIds( byBlock );
	};

	useEffect( () => {
		if ( ! result ) {
			return;
		}
		if ( ! restore() ) {
			resetConflict();
			return;
		}
		const byBlock = compute();
		if ( Object.keys( byBlock ).length ) {
			tried.current = byBlock;
			updateAll( byBlock, false );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- re-run on a new choice.
	}, [ result, chosen ] );
	// Closing the popover puts the blocks back.
	// eslint-disable-next-line react-hooks/exhaustive-deps -- run once, on close.
	useEffect(
		() => () => {
			restore();
		},
		[]
	);

	const targets = result
		? Array.from(
				new Set(
					picked().changes.flatMap( ( change ) => change.clientIds )
				)
		  )
		: [];
	useOutline( targets );

	const run = ( value = text ) => {
		restore();
		// Finish pending typing/insertion before previewing a separate user action.
		( dispatch( 'core' ) as any ).__unstableCreateUndoLevel?.();
		setDone( null );
		tree.current = readTree( ctx.clientId );
		original.current = Object.fromEntries(
			Object.values( tree.current.nodes ).map( ( node ) => [
				node.clientId,
				node.attributes,
			] )
		);
		const next = plan( value, tree.current, env, {
			device: ctx.device,
		} );
		const legacy = next.rest.length
			? interpret( next.rest.join( '、' ), {
					name: ctx.blockName,
					attributes: original.current[ ctx.clientId ] || {},
					tokens: {
						fontSizes: list( fontSizes ),
						spacing: list( spacing ),
						palette: list( palette ),
						shadows: list( shadows ),
					},
			  } )
			: { proposals: [], unknown: [] };
		const map: Record< string, boolean > = {};
		for ( const change of next.changes ) {
			map[ change.id ] = ! change.optional;
		}
		legacy.proposals.forEach( ( _, i ) => {
			map[ `legacy-${ i }` ] = true;
		} );
		setResult( {
			plan: next,
			proposals: legacy.proposals,
			unknown: legacy.unknown,
		} );
		setChosen( map );
	};

	const close = () => {
		restore();
		setResult( null );
	};

	const apply = () => {
		if ( ! result ) {
			return;
		}
		if ( ! restore() ) {
			resetConflict();
			return;
		}
		const byBlock = compute();
		updateAll( byBlock, true );
		setCanUndo( true );
		const count = Object.keys( byBlock ).length;
		setResult( null );
		setText( '' );
		setDone(
			sprintf(
				/* translators: %d: number of blocks */
				__(
					'%dブロックに適用しました。取り消し（Ctrl+Z）1回で全部戻せます。',
					'wp-neco'
				),
				count
			)
		);
	};

	const choose = ( change: PlainChange, on: boolean ) => {
		const next = { ...chosen };
		if ( change.group && on ) {
			for ( const other of result?.plan.changes || [] ) {
				if ( other.group === change.group ) {
					next[ other.id ] = false;
				}
			}
		}
		next[ change.id ] = on;
		setChosen( next );
	};

	const anyChosen = Object.values( chosen ).some( Boolean );
	const device = result?.plan.device;
	const hasProposals =
		result &&
		( result.plan.changes.length > 0 || result.proposals.length > 0 );

	return (
		<div className="neco-bar-tool neco-quick" ref={ box }>
			<form
				onSubmit={ ( event ) => {
					event.preventDefault();
					run();
				} }
			>
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'どう直したいですか？', 'wp-neco' ) }
					placeholder={ __(
						'例：スマホだけ、カード同士のすき間を少し詰めて',
						'wp-neco'
					) }
					value={ text }
					onChange={ setText }
				/>
			</form>
			{ ! result && (
				<div className="neco-bar-chips">
					{ EXAMPLES.map( ( example ) => (
						<button
							key={ example }
							type="button"
							className="neco-bar-chip"
							onClick={ () => {
								setText( example );
								run( example );
							} }
						>
							{ example }
						</button>
					) ) }
				</div>
			) }
			{ done && (
				<p className="neco-quick__done" role="status">
					{ done }{ ' ' }
					{ canUndo && (
						<Button
							variant="link"
							onClick={ () => {
								( dispatch( 'core/editor' ) as any )?.undo?.();
								setCanUndo( false );
								setDone( __( '元に戻しました。', 'wp-neco' ) );
							} }
						>
							{ __( '取り消す', 'wp-neco' ) }
						</Button>
					) }
				</p>
			) }
			{ result && result.plan.keeps.length > 0 && (
				<ul className="neco-quick__keeps">
					{ result.plan.keeps.map( ( keep ) => (
						<li key={ keep }>✓ { keep }</li>
					) ) }
				</ul>
			) }
			{ result && hasProposals && (
				<div
					className="neco-bar-field"
					role="group"
					aria-label={ __( '変更の提案', 'wp-neco' ) }
				>
					<span className="neco-bar-field__label">
						{ __(
							'この変更をします（ページで試し中・点線が対象）',
							'wp-neco'
						) }
					</span>
					{ result.plan.changes.map( ( change ) => (
						<ChangeRow
							key={ change.id }
							change={ change }
							checked={ Boolean( chosen[ change.id ] ) }
							onChange={ ( on ) => choose( change, on ) }
							tokens={ env.spacing }
							radio={ Boolean( change.group ) }
						/>
					) ) }
					{ result.proposals.map( ( proposal, i ) => (
						<CheckboxControl
							key={ proposal.label + i }
							__nextHasNoMarginBottom
							label={ proposal.label }
							checked={ Boolean( chosen[ `legacy-${ i }` ] ) }
							onChange={ ( on: boolean ) =>
								setChosen( {
									...chosen,
									[ `legacy-${ i }` ]: on,
								} )
							}
						/>
					) ) }
					{ device && device !== 'base' && device !== ctx.device && (
						<Button
							variant="link"
							onClick={ () => chooseDevice( device ) }
						>
							{ sprintf(
								/* translators: %s: device */
								__( '%sの表示で確かめる', 'wp-neco' ),
								DEVICE_LABEL[ device ]
							) }
						</Button>
					) }
					<div className="neco-bar-chips">
						<Button
							variant="primary"
							size="compact"
							disabled={ ! anyChosen }
							onClick={ apply }
						>
							{ __( '適用する', 'wp-neco' ) }
						</Button>
						<Button
							variant="tertiary"
							size="compact"
							onClick={ close }
						>
							{ __( 'やめる', 'wp-neco' ) }
						</Button>
					</div>
				</div>
			) }
			{ result && result.plan.notes.length > 0 && (
				<ul className="neco-quick__notes">
					{ result.plan.notes.map( ( note ) => (
						<li key={ note }>{ note }</li>
					) ) }
				</ul>
			) }
			{ result && ! hasProposals && result.unknown.length === 0 && (
				<div className="neco-bar-chips">
					<Button variant="tertiary" size="compact" onClick={ close }>
						{ __( '閉じる', 'wp-neco' ) }
					</Button>
				</div>
			) }
			{ result && result.unknown.length > 0 && (
				<div className="neco-bar-field">
					<p className="neco-bar-note">
						{ sprintf(
							/* translators: %s: phrases */
							__( 'わからなかった言い回し：%s', 'wp-neco' ),
							result.unknown.join( '、' )
						) }
					</p>
					{ hasAssist && (
						<Button
							variant="secondary"
							size="compact"
							onClick={ () => askAssist( text ) }
						>
							{ __( 'AI アシストに相談する', 'wp-neco' ) }
						</Button>
					) }
				</div>
			) }
			<p className="neco-bar-note">
				{ __(
					'対象（カードの並び・ヒーロー・本文・ボタン…）、端末（スマホだけ…）、数値（720px・画面の3分の2）、色（赤く・赤字・#ff0000・アクセントカラー）、幅の種類（全幅・幅広・標準の幅）、変えない所（文字はそのまま・色はそのまま）を言葉で指定できます。ひらがなや言い換え（すきま・よはく・センタリング・フォントの色…）も読み取ります。角・影・動きも直せます。適用前に変更前→変更後を確認でき、取り消し1回で戻せます。',
					'wp-neco'
				) }
			</p>
		</div>
	);
}

export const quickTool: DesignTool = {
	name: 'quick',
	label: __( '一言で直す', 'wp-neco' ),
	icon: 'format-chat',
	order: 2,
	wide: true,
	render: ( ctx ) => <QuickFix { ...ctx } />,
};
