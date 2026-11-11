/**
 * Block inspector panel "設定と適用元（WP-NECO）":
 * - settings related to the selected block (design §7.1.2)
 * - simple CSS inspector: computed value, winning rule and why (§7.1.3)
 */
import { __ } from '@wordpress/i18n';
import { Button, PanelBody, SelectControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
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
											onClick={ openPageSettings }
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
			</div>
		</PanelBody>
	);
}
