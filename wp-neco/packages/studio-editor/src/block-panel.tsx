/**
 * Block inspector panel "設定と適用元（WP-NECO）":
 * - settings related to the selected block (design §7.1.2)
 * - simple CSS inspector: computed value, winning rule and why (§7.1.3)
 */
import { __ } from '@wordpress/i18n';
import { Button, PanelBody, SelectControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { dispatch, useSelect } from '@wordpress/data';
import { analyze, SOURCE_LABELS, type Analysis } from './inspector';
import { data, openPageSettings, targetOf } from './data';
import { SCOPE_LABELS } from './search';

const PROPERTIES: Array< { value: string; label: string } > = [
	{ value: 'margin-top', label: '外側の余白・上（margin-top）' },
	{ value: 'margin-bottom', label: '外側の余白・下（margin-bottom）' },
	{ value: 'padding-top', label: '内側の余白・上（padding-top）' },
	{ value: 'padding-bottom', label: '内側の余白・下（padding-bottom）' },
	{ value: 'padding-left', label: '内側の余白・左（padding-left）' },
	{ value: 'padding-right', label: '内側の余白・右（padding-right）' },
	{ value: 'color', label: '文字の色（color）' },
	{ value: 'background-color', label: '背景色（background-color）' },
	{ value: 'font-size', label: '文字の大きさ（font-size）' },
	{ value: 'line-height', label: '行の高さ（line-height）' },
	{ value: 'width', label: '幅（width）' },
	{ value: 'max-width', label: '最大幅（max-width）' },
	{ value: 'display', label: '表示方法（display）' },
	{ value: 'gap', label: '間隔（gap）' },
];

/**
 * Block attributes that set a property on this block only (the block layer, design §6.2).
 * The first path that has a value is the block's own setting.
 */
const OVERRIDES: Record< string, string[][] > = {
	'margin-top': [ [ 'style', 'spacing', 'margin', 'top' ] ],
	'margin-bottom': [ [ 'style', 'spacing', 'margin', 'bottom' ] ],
	'padding-top': [ [ 'style', 'spacing', 'padding', 'top' ] ],
	'padding-bottom': [ [ 'style', 'spacing', 'padding', 'bottom' ] ],
	'padding-left': [ [ 'style', 'spacing', 'padding', 'left' ] ],
	'padding-right': [ [ 'style', 'spacing', 'padding', 'right' ] ],
	color: [ [ 'style', 'color', 'text' ], [ 'textColor' ] ],
	'background-color': [
		[ 'style', 'color', 'background' ],
		[ 'backgroundColor' ],
	],
	'font-size': [ [ 'style', 'typography', 'fontSize' ], [ 'fontSize' ] ],
	'line-height': [ [ 'style', 'typography', 'lineHeight' ] ],
	width: [ [ 'width' ] ],
	gap: [ [ 'style', 'spacing', 'blockGap' ], [ 'gap' ] ],
};

/** Drag adjustment keys for device values (necoSize). */
const SIZE_KEY: Record< string, string > = {
	'margin-top': 'marginTop',
	'margin-bottom': 'marginBottom',
	'padding-top': 'paddingTop',
	'padding-bottom': 'paddingBottom',
	'padding-left': 'paddingLeft',
	'padding-right': 'paddingRight',
	width: 'width',
	gap: 'gap',
};

function dig( value: any, path: string[] ): unknown {
	return path.reduce(
		( current, key ) =>
			current && typeof current === 'object' ? current[ key ] : undefined,
		value
	);
}

function without( value: any, path: string[] ): any {
	const [ head, ...rest ] = path;
	if ( ! value || typeof value !== 'object' ) {
		return value;
	}
	const copy = { ...value };
	if ( ! rest.length ) {
		delete copy[ head ];
	} else {
		const child = without( copy[ head ], rest );
		if (
			child &&
			typeof child === 'object' &&
			! Object.keys( child ).length
		) {
			delete copy[ head ];
		} else {
			copy[ head ] = child;
		}
	}
	return copy;
}

interface Override {
	label: string;
	value: string;
}

/**
 * The block's own settings for a CSS property (PC attribute and device values).
 *
 * @param attributes Block attributes.
 * @param property   CSS property.
 */
function overridesFor(
	attributes: Record< string, any >,
	property: string
): Override[] {
	const out: Override[] = [];
	for ( const path of OVERRIDES[ property ] || [] ) {
		const value = dig( attributes, path );
		if ( value === undefined || value === null || value === '' ) {
			continue;
		}
		out.push( {
			label: path.join( '.' ),
			value:
				typeof value === 'object'
					? JSON.stringify( value )
					: String( value ),
		} );
	}
	const key = SIZE_KEY[ property ];
	for ( const device of [ 'tablet', 'mobile' ] ) {
		const value = key
			? attributes.necoSize?.[ device ]?.[ key ]
			: undefined;
		if ( typeof value === 'string' ) {
			out.push( { label: `necoSize.${ device }.${ key }`, value } );
		}
	}
	return out;
}

function canvasElement( clientId: string ): Element | null {
	const iframe = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const doc = iframe?.contentDocument ?? document;
	return doc.getElementById( `block-${ clientId }` );
}

function InspectorResult( { analysis }: { analysis: Analysis } ) {
	return (
		<div className="neco-inspector__result">
			<div className="neco-inspector__computed">
				<span>{ __( '実際の値', 'wp-neco' ) }</span>
				<code>{ analysis.computed || '—' }</code>
			</div>
			<p className="neco-inspector__reason">{ analysis.reason }</p>
			{ analysis.candidates.length > 0 && (
				<ol className="neco-inspector__candidates">
					{ analysis.candidates
						.slice( 0, 6 )
						.map( ( candidate, i ) => (
							<li
								key={ `${ candidate.order }-${ i }` }
								className={
									candidate === analysis.winner
										? 'is-winner'
										: 'is-candidate'
								}
							>
								<code>{ candidate.value }</code>
								{ candidate.important && (
									<span className="neco-inspector__flag">
										!important
									</span>
								) }
								<span className="neco-inspector__selector">
									{ candidate.selector }
								</span>
								<span className="neco-inspector__source">
									{ SOURCE_LABELS[ candidate.sourceKind ] }
									{ candidate.layer
										? `（レイヤー: ${ candidate.layer }）`
										: '' }
								</span>
								{ analysis.winner && i > 0 && (
									<span className="neco-inspector__state">
										{ __(
											'上書きされています',
											'wp-neco'
										) }
									</span>
								) }
							</li>
						) ) }
				</ol>
			) }
		</div>
	);
}

export function BlockPanel( {
	clientId,
	name,
}: {
	clientId: string;
	name: string;
} ) {
	const [ property, setProperty ] = useState( 'margin-top' );
	const [ analysis, setAnalysis ] = useState< Analysis | null >( null );
	const postType = useSelect(
		( select: any ) =>
			select( 'core/editor' )?.getCurrentPostType?.() ?? null,
		[]
	);
	const related = data.settings.filter(
		( def ) => def.appliesTo?.blocks?.includes( name )
	);
	const attributes = useSelect(
		( select: any ) =>
			select( 'core/block-editor' ).getBlockAttributes( clientId ) || {},
		[ clientId ]
	);
	const overrides = analysis ? overridesFor( attributes, property ) : [];
	const reset = () => {
		// One dispatch: one undo step.
		// Apply removals one after another on the same base so several paths under "style" combine.
		let style = attributes.style;
		let necoSize = attributes.necoSize;
		const next: Record< string, unknown > = {};
		for ( const path of OVERRIDES[ property ] || [] ) {
			const [ root, ...rest ] = path;
			if ( root === 'style' ) {
				style = without( style, rest );
				next.style =
					style && Object.keys( style ).length ? style : undefined;
			} else if ( dig( attributes, path ) !== undefined ) {
				next[ root ] = undefined;
			}
		}
		const key = SIZE_KEY[ property ];
		if ( key && necoSize ) {
			necoSize = without( without( necoSize, [ 'tablet', key ] ), [
				'mobile',
				key,
			] );
			next.necoSize =
				necoSize && Object.keys( necoSize ).length
					? necoSize
					: undefined;
		}
		( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
			clientId,
			next
		);
		window.setTimeout( () => run( property ), 100 );
	};

	const run = ( prop: string ) => {
		const el = canvasElement( clientId );
		setAnalysis( el ? analyze( el, prop ) : null );
	};

	return (
		<PanelBody
			title={ __( '設定と適用元（WP-NECO）', 'wp-neco' ) }
			initialOpen={ false }
			className="neco-block-panel"
		>
			{ related.length > 0 && (
				<div className="neco-block-panel__related">
					<h3>{ __( 'このブロックに関係する設定', 'wp-neco' ) }</h3>
					<ul>
						{ related.map( ( def ) => {
							const target = targetOf( def, postType );
							return (
								<li key={ def.id }>
									<span>{ def.label }</span>
									<span className="neco-search__badge">
										{ def.scopes
											.map(
												( s ) => SCOPE_LABELS[ s ] ?? s
											)
											.join( '・' ) }
									</span>
									{ target.kind === 'page' && (
										<Button
											variant="link"
											onClick={ () =>
												openPageSettings( def.id )
											}
										>
											{ __( '開く', 'wp-neco' ) }
										</Button>
									) }
									{ target.url && (
										<Button
											variant="link"
											href={ target.url }
											target="_blank"
										>
											{ __( '開く', 'wp-neco' ) }
										</Button>
									) }
								</li>
							);
						} ) }
					</ul>
				</div>
			) }
			<div className="neco-inspector">
				<h3>{ __( 'この値はどこから？', 'wp-neco' ) }</h3>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '調べる項目', 'wp-neco' ) }
					value={ property }
					options={ PROPERTIES }
					onChange={ ( value: string ) => {
						setProperty( value );
						run( value );
					} }
				/>
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => run( property ) }
				>
					{ __( '調べる', 'wp-neco' ) }
				</Button>
				{ analysis && <InspectorResult analysis={ analysis } /> }
				{ analysis &&
					analysis.computed &&
					( window as any ).necoCode && (
						<Button
							variant="tertiary"
							size="compact"
							className="neco-inspector__write"
							onClick={ () =>
								window.dispatchEvent(
									new window.CustomEvent( 'neco-write-css', {
										detail: {
											clientId,
											property,
											value: analysis.computed,
										},
									} )
								)
							}
						>
							{ __(
								'この値を「このブロックのCSS」に書き込む',
								'wp-neco'
							) }
						</Button>
					) }
				{ analysis && (
					<div className="neco-inspector__origin">
						<h4>{ __( 'WP-NECO の出所', 'wp-neco' ) }</h4>
						{ overrides.length ? (
							<>
								<ul>
									{ overrides.map( ( item ) => (
										<li key={ item.label }>
											{ __(
												'このブロックの個別指定',
												'wp-neco'
											) }
											：<code>{ item.label }</code> ={ ' ' }
											<code>{ item.value }</code>
										</li>
									) ) }
								</ul>
								<Button
									variant="secondary"
									size="compact"
									isDestructive
									onClick={ reset }
								>
									{ __(
										'個別指定を解除して共通値へ戻す',
										'wp-neco'
									) }
								</Button>
							</>
						) : (
							<p>
								{ __(
									'このブロックには個別指定がありません。値はテーマ・サイト共通のスタイルから来ています。',
									'wp-neco'
								) }
							</p>
						) }
					</div>
				) }
			</div>
		</PanelBody>
	);
}
