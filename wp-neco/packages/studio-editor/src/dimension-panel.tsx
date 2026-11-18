/**
 * 「寸法」 panel (presentation release §2): width, maximum width, height and minimum
 * height of any block in one place, per device.
 *
 * - Presets (自動 / 半分 / 画面いっぱい …) fill a number + unit field; the unit is kept
 *   as written (no conversion when the panel opens).
 * - Units per property: px / % / vw for widths, px / % / svh for heights (vh, dvh, rem in
 *   「単位をすべて表示」).
 * - Explicit 0, 「自動」 (auto) and 「指定なし」 (unset) are different values.
 * - Each row says where its value comes from: サイト共通 / PCの設定を使用 / スマホで個別指定,
 *   and an individual tablet / phone value can be removed.
 * - The value set and the size measured on the canvas are shown side by side; a fixed
 *   height whose content overflows suggests 「最小の高さ」 instead.
 * - 「CSSで見る」 shows the rule that will be printed. Nothing is added to saved HTML: the
 *   values are stored in necoSize (PC values of blocks without a core setting in "base")
 *   and printed as rules for the block's stable class by DeviceSizes.php.
 */
import { __, sprintf } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment, useEffect, useState } from '@wordpress/element';
import { InspectorControls } from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { dispatch, select } from '@wordpress/data';
import { specsFor } from './drag/model';
import { supportsFor } from './drag/supports';
import { blockElement, canvas } from './drag/handles';
import {
	cssOf,
	DEVICE_LABEL,
	effective,
	readOwn,
	supportsProperty,
	validValue,
	writeValue,
	type PlainEnv,
	type PlainNode,
	type PropKey,
} from './design-bar/plain';
import { useEditDevice } from '../../editor-core/src/editing-context';

type Row = 'width' | 'maxWidth' | 'minHeight' | 'height';

const ROWS: Array< {
	key: Row;
	label: string;
	help: string;
	presets: Array< [ string, string | undefined ] >;
	units: string[];
	more: string[];
} > = [
	{
		key: 'width',
		label: __( '幅', 'wp-neco' ),
		help: __( '外枠の幅。% は親ブロックに対する割合です。', 'wp-neco' ),
		presets: [
			[ __( '自動', 'wp-neco' ), 'auto' ],
			[ __( '半分', 'wp-neco' ), '50%' ],
			[ __( '親いっぱい', 'wp-neco' ), '100%' ],
		],
		units: [ 'px', '%', 'vw' ],
		more: [ 'rem', 'em' ],
	},
	{
		key: 'maxWidth',
		label: __( '最大幅', 'wp-neco' ),
		help: __(
			'幅を「親いっぱい」にして最大幅を決めると、大きな画面でも読みやすくなります。',
			'wp-neco'
		),
		presets: [
			[ __( '制限なし', 'wp-neco' ), 'none' ],
			[ '720px', '720px' ],
			[ '1200px', '1200px' ],
		],
		units: [ 'px', '%', 'vw' ],
		more: [ 'rem', 'em' ],
	},
	{
		key: 'minHeight',
		label: __( '高さ（最小）', 'wp-neco' ),
		help: __(
			'中身が増えると自然に伸びます。ふつうはこちらを使います。',
			'wp-neco'
		),
		presets: [
			[ __( '半分', 'wp-neco' ), '50svh' ],
			[ __( '3分の2', 'wp-neco' ), '66.7svh' ],
			[ __( '画面いっぱい', 'wp-neco' ), '100svh' ],
		],
		units: [ 'px', '%', 'svh' ],
		more: [ 'vh', 'dvh', 'rem', 'em' ],
	},
	{
		key: 'height',
		label: __( '高さ（固定）', 'wp-neco' ),
		help: __(
			'中身が多いとはみ出します。はみ出すときは「最小の高さ」をおすすめします。',
			'wp-neco'
		),
		presets: [
			[ __( '自動', 'wp-neco' ), 'auto' ],
			[ __( '半分', 'wp-neco' ), '50svh' ],
			[ __( '画面いっぱい', 'wp-neco' ), '100svh' ],
		],
		units: [ 'px', '%', 'svh' ],
		more: [ 'vh', 'dvh', 'rem', 'em' ],
	},
];

/** Blocks laid out by their parent or sized by their text only. */
const SKIP = [
	'core/button',
	'core/list-item',
	'core/spacer',
	'core/separator',
	'core/navigation-link',
	'core/navigation-submenu',
	'core/social-link',
	'core/freeform',
	'core/missing',
	'core/html',
	'core/shortcode',
	'neco/hero-slide',
	'neco/layer-item',
];

const TEXT = [ 'core/paragraph', 'core/heading', 'core/list', 'neco/heading' ];

const env: PlainEnv = {
	spacing: [],
	fontSizes: [],
	specs: ( name, attributes ) =>
		specsFor( name, supportsFor( name, attributes ) ),
};

function split(
	value: string | undefined
): { number: string; unit: string } | null {
	const match = /^(\d+(?:\.\d+)?)([a-z%]*)$/.exec( value || '' );
	return match ? { number: match[ 1 ], unit: match[ 2 ] || 'px' } : null;
}

function useMeasured( clientId: string, key: Row, tick: unknown ) {
	const [ size, setSize ] = useState< { px?: number; overflow?: boolean } >(
		{}
	);
	useEffect( () => {
		const element = blockElement( clientId );
		if ( ! element ) {
			setSize( {} );
			return;
		}
		const measure = () => {
			const rect = element.getBoundingClientRect();
			setSize( {
				px: Math.round(
					key === 'width' || key === 'maxWidth'
						? rect.width
						: rect.height
				),
				overflow:
					key === 'height' &&
					element.scrollHeight > element.clientHeight + 1,
			} );
		};
		measure();
		const observer = new window.ResizeObserver( measure );
		observer.observe( element );
		if ( element.parentElement ) {
			observer.observe( element.parentElement );
		}
		return () => observer.disconnect();
	}, [ clientId, key, tick ] );
	return size;
}

function outline( clientId: string, on: boolean ) {
	const { doc } = canvas();
	const id = 'neco-dimension-focus';
	doc.getElementById( id )?.remove();
	if ( on && doc.head ) {
		const style = doc.createElement( 'style' );
		style.id = id;
		style.textContent = `#block-${ CSS.escape(
			clientId
		) }{outline:2px solid #f0a020!important;outline-offset:0;}`;
		doc.head.appendChild( style );
	}
}

function DimensionRow( {
	node,
	row,
	device,
	allUnits,
}: {
	node: PlainNode;
	row: ( typeof ROWS )[ number ];
	device: 'base' | 'tablet' | 'mobile';
	allUnits: boolean;
} ) {
	const own = readOwn( env, node, row.key, device );
	const now = effective( env, node, row.key, device );
	const parsed = split( own ?? now.value );
	const [ number, setNumber ] = useState( parsed?.number ?? '' );
	const [ unit, setUnit ] = useState( parsed?.unit ?? row.units[ 0 ] );
	const [ error, setError ] = useState( '' );
	const [ css, setCss ] = useState( false );
	const measured = useMeasured( node.clientId, row.key, own );
	useEffect( () => {
		const next = split( own ?? now.value );
		setNumber( next?.number ?? '' );
		if ( next ) {
			setUnit( next.unit );
		}
		setError( '' );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- follow stored values.
	}, [ own, now.value, device ] );

	const store = ( value: string | undefined, key: PropKey = row.key ) => {
		if ( ! validValue( key, value ) ) {
			setError(
				__(
					'この値は使えません（0以上の数と、この欄で選べる単位）。',
					'wp-neco'
				)
			);
			return;
		}
		setError( '' );
		const attributes =
			( select( 'core/block-editor' ) as any ).getBlockAttributes(
				node.clientId
			) || {};
		const patch: Record< string, unknown > = writeValue(
			env,
			{ ...node, attributes },
			key,
			device,
			value
		);
		const neco = ( window as any ).neco;
		if (
			patch.necoSize &&
			! neco?.isValidNecoId?.( attributes.necoId ) &&
			neco?.generateNecoId
		) {
			patch.necoId = neco.generateNecoId();
		}
		( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
			node.clientId,
			patch
		);
	};

	const commitInput = () => {
		const raw = number.trim().normalize( 'NFKC' ).toLowerCase();
		if ( ! raw ) {
			return;
		}
		let value = raw;
		if ( /^\d+(?:\.\d+)?$/.test( raw ) ) {
			value = Number( raw ) === 0 ? '0' : raw + unit;
		}
		if ( value !== own ) {
			store( value );
		}
	};
	const units = allUnits ? [ ...row.units, ...row.more ] : row.units;
	if ( parsed && ! units.includes( parsed.unit ) ) {
		units.push( parsed.unit );
	}
	const keyword = ( own ?? now.value ) && ! parsed ? own ?? now.value : null;
	const sourceLabel =
		now.source === 'own'
			? sprintf(
					/* translators: %s: device */
					__( '%sで個別指定', 'wp-neco' ),
					DEVICE_LABEL[ device ]
			  )
			: {
					tablet: __( 'タブレットの設定を使用', 'wp-neco' ),
					pc: __( 'PCの設定を使用', 'wp-neco' ),
					site: __( 'サイト共通', 'wp-neco' ),
			  }[ now.source ];

	return (
		<div
			className="neco-dim__row"
			onFocus={ () => outline( node.clientId, true ) }
			onBlur={ () => outline( node.clientId, false ) }
		>
			<div className="neco-dim__head">
				<span className="neco-dim__label">{ row.label }</span>
				<span className={ `neco-dim__source is-${ now.source }` }>
					{ sourceLabel }
				</span>
			</div>
			<div className="neco-bar-chips">
				{ row.presets.map( ( [ label, value ] ) => (
					<button
						key={ label }
						type="button"
						className={ `neco-bar-chip${
							own === value ? ' is-selected' : ''
						}` }
						onClick={ () => store( value ) }
					>
						{ label }
					</button>
				) ) }
			</div>
			<div className="neco-dim__field">
				<input
					type="text"
					aria-label={ sprintf(
						/* translators: %s: property */
						__( '%sの数値', 'wp-neco' ),
						row.label
					) }
					placeholder={ keyword ? String( keyword ) : '—' }
					value={ number }
					onChange={ ( event ) => setNumber( event.target.value ) }
					onKeyDown={ ( event ) => {
						if ( event.key === 'Enter' ) {
							commitInput();
						}
					} }
					onBlur={ commitInput }
				/>
				<SelectControl
					__nextHasNoMarginBottom
					hideLabelFromVision
					label={ __( '単位', 'wp-neco' ) }
					value={ unit }
					options={ units.map( ( value ) => ( {
						label: value,
						value,
					} ) ) }
					onChange={ ( value: string ) => {
						setUnit( value );
						if (
							/^\d+(?:\.\d+)?$/.test( number ) &&
							Number( number ) !== 0
						) {
							store( `${ Number( number ) }${ value }` );
						}
					} }
				/>
				{ own !== undefined && (
					<Button
						size="small"
						variant="tertiary"
						onClick={ () => store( undefined ) }
						label={
							device === 'base'
								? __( '指定を外す', 'wp-neco' )
								: __(
										'個別の指定を外す（大きい画面の設定に戻す）',
										'wp-neco'
								  )
						}
						showTooltip
					>
						{ __( '外す', 'wp-neco' ) }
					</Button>
				) }
			</div>
			{ error && (
				<p className="neco-dim__error" role="alert">
					{ error }
				</p>
			) }
			<p className="neco-dim__measure">
				{ sprintf(
					/* translators: 1: value set, 2: measured px */
					__( '設定：%1$s ／ 実際：%2$s', 'wp-neco' ),
					own ?? now.value ?? __( '指定なし', 'wp-neco' ),
					measured.px !== undefined ? `${ measured.px }px` : '—'
				) }{ ' ' }
				<button
					type="button"
					className="neco-quick__css-toggle"
					aria-expanded={ css }
					onClick={ () => setCss( ! css ) }
				>
					{ __( 'CSSで見る', 'wp-neco' ) }
				</button>
			</p>
			{ css && (
				<pre className="neco-quick__css">
					{ cssOf(
						{
							id: 'dim',
							clientIds: [ node.clientId ],
							target: '',
							key: row.key,
							property: row.label,
							device,
							before: undefined,
							beforeLabel: '',
							source: now.source,
							sourceLabel: '',
							after: own ?? now.value,
							afterLabel: '',
							reason: '',
						},
						[]
					) }
				</pre>
			) }
			{ measured.overflow && own && (
				<p className="neco-dim__warn">
					{ __(
						'中身が固定の高さからはみ出しています。',
						'wp-neco'
					) }{ ' ' }
					<Button
						variant="link"
						onClick={ () => {
							const value = own;
							store( undefined, 'height' );
							window.setTimeout(
								() => store( value, 'minHeight' ),
								0
							);
						} }
					>
						{ __( '「最小の高さ」に切り替える', 'wp-neco' ) }
					</Button>
				</p>
			) }
			<p className="neco-bar-note">{ row.help }</p>
		</div>
	);
}

function DimensionPanel( props: any ) {
	const device = useEditDevice();
	const [ allUnits, setAllUnits ] = useState( false );
	const node: PlainNode = {
		clientId: props.clientId,
		name: props.name,
		attributes: props.attributes || {},
		children: [],
	};
	const rows = ROWS.filter(
		( row ) =>
			supportsProperty( env, node, row.key ) &&
			! (
				TEXT.includes( props.name ) &&
				row.key !== 'width' &&
				row.key !== 'maxWidth'
			) &&
			! (
				row.key === 'minHeight' &&
				! env
					.specs( node.name, node.attributes )
					.some( ( spec ) => spec.key === 'minHeight' )
			)
	);
	if ( ! rows.length ) {
		return null;
	}
	const parent = (
		select( 'core/block-editor' ) as any
	 ).getBlockRootClientId( props.clientId );
	return (
		<PanelBody
			title={ __( '寸法（幅・高さ）', 'wp-neco' ) }
			initialOpen={ false }
			className="neco-dim"
		>
			<p className="neco-dim__device">
				{ sprintf(
					/* translators: %s: device */
					__( '編集中の画面：%s', 'wp-neco' ),
					DEVICE_LABEL[ device ]
				) }
				{ device !== 'base' &&
					__(
						'（ここで決めた値はこの画面だけに効きます）',
						'wp-neco'
					) }
			</p>
			{ rows.map( ( row ) => (
				<DimensionRow
					key={ `${ row.key }-${ device }` }
					node={ node }
					row={ row }
					device={ device }
					allUnits={ allUnits }
				/>
			) ) }
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( '単位をすべて表示（vh・dvh・rem）', 'wp-neco' ) }
				checked={ allUnits }
				onChange={ setAllUnits }
			/>
			<p className="neco-bar-note">
				{ __(
					'余白の名前：内側の余白（パディング）＝枠と中身の間／外側の余白（マージン）＝前後のブロックとの間／子要素の間隔（ギャップ）＝中に並ぶブロック同士の間。カードの間を変えたいときは、カードを並べている親ブロックを選びます。',
					'wp-neco'
				) }
			</p>
			{ parent && (
				<Button
					variant="secondary"
					size="compact"
					onClick={ () =>
						( dispatch( 'core/block-editor' ) as any ).selectBlock(
							parent
						)
					}
				>
					{ __( '親ブロックを選ぶ', 'wp-neco' ) }
				</Button>
			) }
		</PanelBody>
	);
}

const withDimensionPanel = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		if ( ! props.isSelected || SKIP.includes( props.name ) ) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				<InspectorControls>
					<DimensionPanel { ...props } />
				</InspectorControls>
			</Fragment>
		);
	},
	'withNecoDimensionPanel'
);

export function startDimensionPanel(): void {
	addFilter(
		'editor.BlockEdit',
		'neco/dimension-panel',
		withDimensionPanel,
		21
	);
}
