/**
 * Seeing what WP-NECO changed (design S3 / E8).
 *
 * - Document panel "このページの WP-NECO の設定": every block that carries WP-NECO settings
 *   (effects and looks, phone / tablet sizes, block CSS, hover colours, focal point), grouped
 *   in a summary; a click selects the block.
 * - Quality marks while editing: the quality checks that point at a block (contrast, missing
 *   alternative text, skipped heading levels) run again 1.5 s after the content changes, and
 *   such blocks get a dotted outline in the canvas with the reason as a tooltip.
 */
import { __, sprintf } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { ToggleControl } from '@wordpress/components';
import { dispatch, select, subscribe, useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { staticChecks } from './quality-panel';
import type { Issue } from './quality';

/* ------------------------------------------------------------------ list */

function kindsOf( attributes: Record< string, any > ): string[] {
	const kinds: string[] = [];
	// Look settings of the block itself (what the design bar and the sidebar change).
	const style = attributes.style || {};
	if ( attributes.fontSize || style.typography?.fontSize ) {
		kinds.push( __( '文字の大きさ', 'wp-neco' ) );
	}
	if (
		attributes.textColor ||
		attributes.backgroundColor ||
		attributes.gradient ||
		style.color?.text ||
		style.color?.background
	) {
		kinds.push( __( '色', 'wp-neco' ) );
	}
	if (
		style.spacing?.padding ||
		style.spacing?.margin ||
		style.spacing?.blockGap
	) {
		kinds.push( __( '余白', 'wp-neco' ) );
	}
	if ( style.border?.radius || style.shadow ) {
		kinds.push( __( '角の丸み・影', 'wp-neco' ) );
	}
	const fx = attributes.necoFx;
	if ( fx?.anim?.length || fx?.interact?.length ) {
		kinds.push( __( '動き', 'wp-neco' ) );
	}
	if ( fx?.static?.hover ) {
		kinds.push( __( 'ホバー時の色', 'wp-neco' ) );
	}
	if ( fx?.static?.focal ) {
		kinds.push( __( '見せたい位置', 'wp-neco' ) );
	}
	const looks = Object.keys( fx?.static || {} ).filter(
		( key ) => ! [ 'hover', 'focal' ].includes( key )
	);
	if ( looks.length ) {
		kinds.push( __( '見た目の加工', 'wp-neco' ) );
	}
	if (
		attributes.necoSize &&
		Object.keys( attributes.necoSize ).some(
			( device ) =>
				Object.keys( attributes.necoSize[ device ] || {} ).length
		)
	) {
		kinds.push( __( '画面別のサイズ', 'wp-neco' ) );
	}
	if ( attributes.necoCss ) {
		kinds.push( __( 'ブロックの CSS', 'wp-neco' ) );
	}
	return kinds;
}

export function ChangesPanel() {
	const items = useSelect( ( s: any ) => {
		const editor = s( 'core/block-editor' );
		const out: Array< { id: string; title: string; kinds: string[] } > = [];
		for ( const id of editor.getClientIdsWithDescendants() as string[] ) {
			const kinds = kindsOf( editor.getBlockAttributes( id ) || {} );
			if ( kinds.length ) {
				const name = editor.getBlockName( id );
				out.push( {
					id,
					title:
						s( 'core/blocks' ).getBlockType( name )?.title || name,
					kinds,
				} );
			}
		}
		return out;
	}, [] );
	const marks = useMarksEnabled();
	const counts: Record< string, number > = {};
	for ( const item of items ) {
		for ( const kind of item.kinds ) {
			counts[ kind ] = ( counts[ kind ] || 0 ) + 1;
		}
	}
	return (
		<PluginDocumentSettingPanel
			name="neco-changes"
			title={ __( 'このページで変更した見た目', 'wp-neco' ) }
			className="neco-changes"
		>
			{ ! items.length ? (
				<p className="components-base-control__help">
					{ __(
						'まだ見た目や動きを変更したブロックはありません。',
						'wp-neco'
					) }
				</p>
			) : (
				<>
					<ul className="neco-changes__summary">
						{ Object.entries( counts ).map( ( [ kind, count ] ) => (
							<li key={ kind }>
								{ sprintf(
									/* translators: 1: kind of setting, 2: number of blocks */
									__( '%1$s %2$d', 'wp-neco' ),
									kind,
									count
								) }
							</li>
						) ) }
					</ul>
					<ul className="neco-changes__list">
						{ items.slice( 0, 80 ).map( ( item ) => (
							<li key={ item.id }>
								<button
									type="button"
									onClick={ () =>
										(
											dispatch(
												'core/block-editor'
											) as any
										 ).selectBlock( item.id )
									}
								>
									{ item.title }
									<span className="neco-changes__kinds">
										{ item.kinds.join( '・' ) }
									</span>
								</button>
							</li>
						) ) }
					</ul>
				</>
			) }
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __(
					'編集中に問題のあるブロックに印を付ける',
					'wp-neco'
				) }
				help={ __(
					'文字と背景のコントラスト不足、代替テキストの未入力、見出しレベルの飛びを、点線で示します。',
					'wp-neco'
				) }
				checked={ marks }
				onChange={ setMarksEnabled }
			/>
		</PluginDocumentSettingPanel>
	);
}

/* ------------------------------------------------------------------ marks */

const MARKS_KEY = 'neco-quality-marks';
let marksOn = ( () => {
	try {
		return window.localStorage.getItem( MARKS_KEY ) !== 'off';
	} catch {
		return true;
	}
} )();
let issues = new Map< string, Issue[] >();
const listeners = new Set< () => void >();

function emit(): void {
	listeners.forEach( ( listener ) => listener() );
}

function setMarksEnabled( on: boolean ): void {
	marksOn = on;
	try {
		window.localStorage.setItem( MARKS_KEY, on ? 'on' : 'off' );
	} catch {
		// Session only.
	}
	if ( ! on ) {
		issues = new Map();
	}
	emit();
	if ( on ) {
		schedule();
	}
}

function useMarksEnabled(): boolean {
	const [ on, setOn ] = useState( marksOn );
	useEffect( () => {
		const listener = () => setOn( marksOn );
		listeners.add( listener );
		return () => {
			listeners.delete( listener );
		};
	}, [] );
	return on;
}

function useIssues( clientId: string ): Issue[] {
	const [ list, setList ] = useState< Issue[] >(
		() => issues.get( clientId ) || []
	);
	useEffect( () => {
		const listener = () => setList( issues.get( clientId ) || [] );
		listeners.add( listener );
		return () => {
			listeners.delete( listener );
		};
	}, [ clientId ] );
	return list;
}

let timer = 0;
function schedule(): void {
	window.clearTimeout( timer );
	timer = window.setTimeout( () => {
		if ( ! marksOn ) {
			return;
		}
		const next = new Map< string, Issue[] >();
		try {
			for ( const issue of staticChecks() ) {
				if ( issue.clientId && issue.level !== 'info' ) {
					next.set( issue.clientId, [
						...( next.get( issue.clientId ) || [] ),
						issue,
					] );
				}
			}
		} catch {
			// The canvas may not be ready yet; the next change tries again.
		}
		issues = next;
		emit();
	}, 1500 );
}

const withQualityMark = createHigherOrderComponent(
	( BlockListBlock: any ) => ( props: any ) => {
		const list = useIssues( props.clientId );
		if ( ! list.length ) {
			return <BlockListBlock { ...props } />;
		}
		const level = list.some( ( issue ) => issue.level === 'error' )
			? 'error'
			: 'warning';
		return (
			<BlockListBlock
				{ ...props }
				wrapperProps={ {
					...( props.wrapperProps || {} ),
					'data-neco-issue': level,
					title: list.map( ( issue ) => issue.message ).join( '\n' ),
				} }
			/>
		);
	},
	'withNecoQualityMark'
);

/** Canvas style of the marks (the canvas is an iframe with its own styles). */
function ensureMarkStyle(): void {
	const frame = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const doc = frame?.contentDocument || document;
	if ( doc.getElementById( 'neco-quality-marks' ) ) {
		return;
	}
	const style = doc.createElement( 'style' );
	style.id = 'neco-quality-marks';
	style.textContent =
		'[data-neco-issue="error"]{outline:2px dotted rgba(214,54,56,.85);outline-offset:3px}' +
		'[data-neco-issue="warning"]{outline:2px dotted rgba(219,166,23,.9);outline-offset:3px}' +
		'[data-neco-issue].is-selected{outline-style:solid}';
	( doc.head || doc.documentElement ).appendChild( style );
}

export function startChangeViews(): void {
	addFilter( 'editor.BlockListBlock', 'neco/quality-mark', withQualityMark );
	let last: unknown = null;
	subscribe( () => {
		const blocks = ( select( 'core/block-editor' ) as any ).getBlocks();
		if ( blocks !== last ) {
			last = blocks;
			if ( marksOn ) {
				ensureMarkStyle();
				schedule();
			}
		}
	} );
}
