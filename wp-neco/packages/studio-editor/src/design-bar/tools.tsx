/**
 * Built-in tools of the design bar (design S1 / E1): colour, spacing, text and shape.
 *
 * Every tool writes the same block attributes as the sidebar controls (core `style.*`,
 * preset slugs, `necoSize` for tablet / phone values), so the sidebar, the drag handles and
 * the bar always agree. Values picked from the theme stay token references.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	ColorPalette,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useSettings } from '@wordpress/block-editor';
import { getBlockSupport, getBlockType } from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import {
	changesFor,
	put,
	specsFor,
	storedValue,
	type HeightTarget,
	type SizeKey,
	type Spec,
} from '../drag/model';
import { notifyChange } from './notify';
import { canOffset, saveOffset } from '../drag/offset';
import { heightTarget, NO_MARGIN_TOP } from '../drag/supports';
import { canvas, commit, measureTokens } from '../drag/handles';
import { SpaceSlider } from '../drag/space-slider';
import type {
	EditDevice,
	EditState,
} from '../../../editor-core/src/editing-context';

export interface ToolContext {
	clientId: string;
	blockName: string;
	attributes: Record< string, any >;
	setAttributes: ( changes: Record< string, unknown > ) => void;
	device: EditDevice;
	editState: EditState;
}

export interface DesignTool {
	name: string;
	label: string;
	icon: any;
	order: number;
	/** Wider popover (galleries). */
	wide?: boolean;
	/** Tools usable in the "ホバー" state. */
	hover?: boolean;
	/** Sidebar panels with the detailed controls ("サイドバーで詳しく設定"). */
	panel?: string[];
	available?: ( ctx: ToolContext ) => boolean;
	render: ( ctx: ToolContext ) => any;
}

/* ------------------------------------------------------------------ helpers */

function Chips( {
	options,
	value,
	onChange,
	label,
}: {
	options: Array< { value: string | undefined; label: string } >;
	value: string | undefined;
	onChange: ( value: string | undefined ) => void;
	label: string;
} ) {
	return (
		<div className="neco-bar-field">
			<span className="neco-bar-field__label">{ label }</span>
			<div className="neco-bar-chips" role="group" aria-label={ label }>
				{ options.map( ( option ) => (
					<button
						key={ option.value ?? '' }
						type="button"
						className={
							'neco-bar-chip' +
							( option.value === value ? ' is-selected' : '' )
						}
						aria-pressed={ option.value === value }
						onClick={ () => onChange( option.value ) }
					>
						{ option.label }
					</button>
				) ) }
			</div>
		</div>
	);
}

function Note( { children }: { children: any } ) {
	return <p className="neco-bar-note">{ children }</p>;
}

function presetValues( raw: any ): any[] {
	if ( Array.isArray( raw ) ) {
		return raw;
	}
	if ( raw && typeof raw === 'object' ) {
		return [
			...( raw.custom || [] ),
			...( raw.theme || [] ),
			...( raw.default || [] ),
		];
	}
	return [];
}

/**
 * `var:preset|color|slug` → the palette colour, so ColorPalette can mark it.
 * @param value
 * @param palette
 */
function colorValue( value: string | undefined, palette: any[] ): string {
	const match = /^var:preset\|color\|(.+)$/.exec( value || '' );
	if ( match ) {
		return (
			palette.find( ( item ) => item.slug === match[ 1 ] )?.color ?? ''
		);
	}
	return value || '';
}

function colorSupport( name: string ): { text: boolean; background: boolean } {
	const support = getBlockSupport( name, 'color' ) as any;
	if ( ! support ) {
		return { text: false, background: false };
	}
	return {
		text: support === true || support.text !== false,
		background: support === true || support.background !== false,
	};
}

/* ------------------------------------------------------------------ colour */

function ColorTool( ctx: ToolContext ) {
	const [ rawPalette ] = useSettings( 'color.palette' ) as [ any ];
	const palette = presetValues( rawPalette );
	const { attributes, setAttributes, editState, blockName } = ctx;
	const support = colorSupport( blockName );

	if ( editState === 'hover' ) {
		const fx = attributes.necoFx || {};
		const hover = fx.static?.hover || {};
		const setHover = ( part: string, color?: string ) => {
			const slug = palette.find( ( item ) => item.color === color )?.slug;
			let stored: string | undefined = color || undefined;
			if ( color && slug ) {
				stored = `var:preset|color|${ slug }`;
			}
			const next = put( fx, [ 'static', 'hover', part ], stored );
			const keys = Object.keys( next ).filter( ( key ) => key !== 'v' );
			setAttributes( {
				necoFx: keys.length ? { ...next, v: 1 } : undefined,
			} );
		};
		const parts: Array< [ string, string ] > = [
			[ 'text', __( '文字の色（ホバー時）', 'wp-neco' ) ],
			[ 'background', __( '背景の色（ホバー時）', 'wp-neco' ) ],
			[ 'border', __( '枠線の色（ホバー時）', 'wp-neco' ) ],
		];
		return (
			<div className="neco-bar-tool">
				{ parts.map( ( [ part, label ] ) => (
					<div key={ part } className="neco-bar-field">
						<span className="neco-bar-field__label">{ label }</span>
						<ColorPalette
							colors={ palette }
							value={ colorValue( hover[ part ], palette ) }
							onChange={ ( color?: string ) =>
								setHover( part, color )
							}
						/>
					</div>
				) ) }
				<Note>
					{ __(
						'マウスを重ねたときとキーボードで選んだときの色です。キャンバスはホバーした見た目で表示しています。',
						'wp-neco'
					) }
				</Note>
			</div>
		);
	}

	const style = attributes.style || {};
	const setColor = (
		attr: 'textColor' | 'backgroundColor',
		path: string[],
		color?: string
	) => {
		const slug = palette.find( ( item ) => item.color === color )?.slug;
		const nextStyle = put(
			style,
			path,
			slug || ! color ? undefined : color
		);
		setAttributes( {
			[ attr ]: slug || undefined,
			style: Object.keys( nextStyle ).length ? nextStyle : undefined,
		} );
	};
	const current = ( attr: string, path: string[] ) => {
		const slug = attributes[ attr ];
		if ( slug ) {
			return palette.find( ( item ) => item.slug === slug )?.color ?? '';
		}
		return colorValue(
			path.reduce( ( v: any, k ) => v?.[ k ], style ),
			palette
		);
	};
	return (
		<div className="neco-bar-tool">
			{ support.text && (
				<div className="neco-bar-field">
					<span className="neco-bar-field__label">
						{ __( '文字の色', 'wp-neco' ) }
					</span>
					<ColorPalette
						colors={ palette }
						value={ current( 'textColor', [ 'color', 'text' ] ) }
						onChange={ ( color?: string ) =>
							setColor( 'textColor', [ 'color', 'text' ], color )
						}
					/>
				</div>
			) }
			{ support.background && (
				<div className="neco-bar-field">
					<span className="neco-bar-field__label">
						{ __( '背景の色', 'wp-neco' ) }
					</span>
					<ColorPalette
						colors={ palette }
						value={ current( 'backgroundColor', [
							'color',
							'background',
						] ) }
						onChange={ ( color?: string ) =>
							setColor(
								'backgroundColor',
								[ 'color', 'background' ],
								color
							)
						}
					/>
				</div>
			) }
			{ ctx.device !== 'base' && (
				<Note>
					{ __(
						'色はすべての画面で共通です。スマホだけの値は「余白」で設定できます。',
						'wp-neco'
					) }
				</Note>
			) }
		</div>
	);
}

/* ------------------------------------------------------------------ spacing */

const SPACING_ROWS: Array< { label: string; keys: SizeKey[] } > = [
	{ label: '前のブロックとの余白', keys: [ 'marginTop' ] },
	{ label: '次のブロックとの余白', keys: [ 'marginBottom' ] },
	{ label: '内側の余白（上下）', keys: [ 'paddingTop', 'paddingBottom' ] },
	{ label: '内側の余白（左右）', keys: [ 'paddingLeft', 'paddingRight' ] },
	{ label: '列の間隔', keys: [ 'gap' ] },
];

function specsOf( name: string ): Spec[] {
	const support = ( path: string ) =>
		Boolean( getBlockSupport( name, path ) );
	return specsFor( name, {
		padding: support( 'spacing.padding' ),
		margin: support( 'spacing.margin' ),
		marginTopAny: ! NO_MARGIN_TOP.includes( name ),
	} );
}

/**
 * Store one value for several sizes as a single undo step.
 *
 * @param clientId Block.
 * @param specs    Sizes.
 * @param device   Device.
 * @param value    Value (undefined removes it).
 */
function commitMany(
	clientId: string,
	specs: Spec[],
	device: EditDevice,
	value: string | undefined
): void {
	const editor = select( 'core/block-editor' ) as any;
	const before = editor.getBlockAttributes( clientId ) || {};
	let attributes = { ...before };
	const changes: Record< string, unknown > = {};
	for ( const spec of specs ) {
		const next = changesFor( attributes, spec, device, value );
		Object.assign( changes, next );
		attributes = { ...attributes, ...next };
	}
	const neco = ( window as any ).neco;
	if (
		( device !== 'base' ||
			specs.some( ( spec ) => spec.path[ 0 ] === 'necoSize' ) ) &&
		! neco?.isValidNecoId?.( attributes.necoId ) &&
		neco?.generateNecoId
	) {
		// Values kept in the block's size rules are printed for its stable class.
		changes.necoId = neco.generateNecoId();
	}
	( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
		clientId,
		changes
	);
	notifyChange( clientId, __( '余白', 'wp-neco' ), before );
}

function SpacingTool( ctx: ToolContext ) {
	const [ rawSizes ] = useSettings( 'spacing.spacingSizes' ) as [ any ];
	const sizes = presetValues( rawSizes ).filter( ( item ) => item?.slug );
	const specs = specsOf( ctx.blockName );
	const options = [
		{ value: undefined, label: __( 'なし', 'wp-neco' ) },
		...sizes.map( ( item ) => ( {
			value: `var:preset|spacing|${ item.slug }`,
			label: String( item.name || item.slug ),
		} ) ),
	];
	const rows = SPACING_ROWS.map( ( row ) => ( {
		...row,
		specs: specs.filter( ( spec ) => row.keys.includes( spec.key ) ),
	} ) ).filter( ( row ) => row.specs.length );
	if ( ! rows.length ) {
		return (
			<div className="neco-bar-tool">
				<Note>
					{ __(
						'このブロックには余白の設定がありません。',
						'wp-neco'
					) }
				</Note>
			</div>
		);
	}
	return (
		<div className="neco-bar-tool">
			{ rows.map( ( row ) => {
				const values = row.specs.map( ( spec ) =>
					storedValue( ctx.attributes, spec, ctx.device )
				);
				const same = values.every( ( value ) => value === values[ 0 ] );
				const chips = (
					<Chips
						key={ row.label }
						label={ row.label }
						options={ options }
						value={ same ? values[ 0 ] : '__mixed' }
						onChange={ ( value ) =>
							commitMany(
								ctx.clientId,
								row.specs,
								ctx.device,
								value
							)
						}
					/>
				);
				if ( row.keys[ 0 ] !== 'marginTop' ) {
					return chips;
				}
				return (
					<div key={ row.label } className="neco-bar-space">
						{ chips }
						<SpaceSlider
							clientId={ ctx.clientId }
							spec={ row.specs[ 0 ] }
							device={ ctx.device }
							value={ values[ 0 ] }
							tokens={ measureTokens( canvas().doc, rawSizes ) }
							label={ __( '細かく決める（px）', 'wp-neco' ) }
						/>
					</div>
				);
			} ) }
			{ ctx.device !== 'base' && (
				<Note>
					{ sprintf(
						/* translators: %s: device */
						__(
							'%sだけの値です。「なし」を選ぶとPCの値に戻ります。',
							'wp-neco'
						),
						ctx.device === 'mobile'
							? __( 'スマホ', 'wp-neco' )
							: __( 'タブレット', 'wp-neco' )
					) }
				</Note>
			) }
			<Note>
				{ __(
					'細かい値は、キャンバスのハンドルをドラッグして調整できます。',
					'wp-neco'
				) }
			</Note>
		</div>
	);
}

/* ------------------------------------------------------------------ text */

function TypeTool( ctx: ToolContext ) {
	const [ rawSizes ] = useSettings( 'typography.fontSizes' ) as [ any ];
	const sizes = presetValues( rawSizes ).filter( ( item ) => item?.slug );
	const { attributes, setAttributes, blockName } = ctx;
	const style = attributes.style || {};
	const typography = getBlockSupport( blockName, 'typography' ) as any;
	const canSize = Boolean( typography?.fontSize );
	const canLine = Boolean( typography?.lineHeight );
	const canWeight = Boolean( typography?.__experimentalFontWeight );
	const hasAlignAttr = Boolean(
		( getBlockType( blockName ) as any )?.attributes?.textAlign
	);
	const canAlign = hasAlignAttr || Boolean( typography?.textAlign );
	const setStyle = (
		path: string[],
		value: string | Record< string, string > | undefined
	) => {
		const next = put( style, path, value );
		setAttributes( {
			style: Object.keys( next ).length ? next : undefined,
		} );
	};
	if ( ! canSize && ! canLine && ! canWeight && ! canAlign ) {
		return (
			<div className="neco-bar-tool">
				<Note>
					{ __(
						'このブロックには文字の設定がありません。',
						'wp-neco'
					) }
				</Note>
			</div>
		);
	}
	return (
		<div className="neco-bar-tool">
			{ canSize && sizes.length > 0 && (
				<Chips
					label={ __( '文字の大きさ', 'wp-neco' ) }
					value={ attributes.fontSize }
					options={ [
						{ value: undefined, label: __( '標準', 'wp-neco' ) },
						...sizes.map( ( item ) => ( {
							value: String( item.slug ),
							label: String( item.name || item.slug ),
						} ) ),
					] }
					onChange={ ( slug ) => {
						const next = put(
							style,
							[ 'typography', 'fontSize' ],
							undefined
						);
						setAttributes( {
							fontSize: slug,
							style: Object.keys( next ).length
								? next
								: undefined,
						} );
					} }
				/>
			) }
			{ canWeight && (
				<Chips
					label={ __( '太さ', 'wp-neco' ) }
					value={ style.typography?.fontWeight }
					options={ [
						{ value: undefined, label: __( '標準', 'wp-neco' ) },
						{ value: '300', label: __( '細め', 'wp-neco' ) },
						{ value: '500', label: __( 'やや太', 'wp-neco' ) },
						{ value: '700', label: __( '太字', 'wp-neco' ) },
					] }
					onChange={ ( value ) =>
						setStyle( [ 'typography', 'fontWeight' ], value )
					}
				/>
			) }
			{ canLine && (
				<Chips
					label={ __( '行の間隔', 'wp-neco' ) }
					value={ style.typography?.lineHeight }
					options={ [
						{ value: undefined, label: __( '標準', 'wp-neco' ) },
						{ value: '1.3', label: __( '詰める', 'wp-neco' ) },
						{ value: '1.6', label: __( 'ふつう', 'wp-neco' ) },
						{ value: '2', label: __( 'ゆったり', 'wp-neco' ) },
					] }
					onChange={ ( value ) =>
						setStyle( [ 'typography', 'lineHeight' ], value )
					}
				/>
			) }
			{ canAlign && (
				<Chips
					label={ __( '揃え', 'wp-neco' ) }
					value={
						hasAlignAttr
							? attributes.textAlign
							: style.typography?.textAlign
					}
					options={ [
						{ value: undefined, label: __( '標準', 'wp-neco' ) },
						{ value: 'left', label: __( '左', 'wp-neco' ) },
						{ value: 'center', label: __( '中央', 'wp-neco' ) },
						{ value: 'right', label: __( '右', 'wp-neco' ) },
					] }
					onChange={ ( value ) =>
						hasAlignAttr
							? setAttributes( { textAlign: value } )
							: setStyle( [ 'typography', 'textAlign' ], value )
					}
				/>
			) }
			{ ctx.device !== 'base' && (
				<Note>
					{ __(
						'文字の設定はすべての画面で共通です（文字の大きさは画面幅に合わせて自動で調整されます）。',
						'wp-neco'
					) }
				</Note>
			) }
		</div>
	);
}

/* ------------------------------------------------------------------ shape */

/* ------------------------------------------------------------------ height */

/** Inner blocks whose height is their parent's (the parent block name). */
const HEIGHT_FROM_PARENT: Record< string, string > = {
	'neco/hero-slide': 'neco/hero',
};

/**
 * The parent that owns the height of the selected block, as a tool context.
 *
 * @param ctx Tool context of the selected block.
 */
export function heightOwner(
	ctx: ToolContext
): { ctx: ToolContext; target: HeightTarget } | null {
	const parentName = HEIGHT_FROM_PARENT[ ctx.blockName ];
	if ( ! parentName ) {
		return null;
	}
	const editor = select( 'core/block-editor' ) as any;
	const parentId = editor.getBlockParentsByBlockName(
		ctx.clientId,
		parentName,
		true
	)?.[ 0 ];
	const target = parentId ? heightTarget( parentName ) : null;
	if ( ! parentId || ! target ) {
		return null;
	}
	return {
		target,
		ctx: {
			...ctx,
			clientId: parentId,
			blockName: parentName,
			attributes: editor.getBlockAttributes( parentId ) || {},
		},
	};
}

const HEIGHTS: Array< [ string | undefined, string ] > = [
	[ undefined, __( '自動（中身に合わせる）', 'wp-neco' ) ],
	[ '100svh', __( '画面の高さいっぱい（100%）', 'wp-neco' ) ],
	[
		'calc(100svh - var(--wp--custom--header--height))',
		__( 'ヘッダーを除いた画面いっぱい', 'wp-neco' ),
	],
	[ '75svh', __( '画面の 3/4', 'wp-neco' ) ],
	[ '50svh', __( '画面の半分', 'wp-neco' ) ],
];

/**
 * Height of the block: automatic, or a share of the screen height (100% for a hero
 * header). The same storage as the bottom drag handle, for the device being edited.
 *
 * @param props
 * @param props.ctx
 * @param props.target
 */
function HeightChoice( {
	ctx,
	target,
}: {
	ctx: ToolContext;
	target: HeightTarget;
} ) {
	const spec = specsFor( ctx.blockName, {
		padding: false,
		margin: false,
		minHeight: target,
	} )[ 0 ];
	if ( ! spec || spec.hideOn?.includes( ctx.device ) ) {
		return null;
	}
	const current = storedValue( ctx.attributes, spec, ctx.device );
	const pxOnly =
		Boolean( spec.numeric ) && ( ctx.device === 'base' || spec.mobilePath );
	return (
		<div className="neco-bar-field">
			<span className="neco-bar-field__label">
				{ __( '高さ', 'wp-neco' ) }
			</span>
			<div className="neco-bar-chips">
				{ HEIGHTS.map( ( [ value, label ] ) => (
					<button
						key={ value ?? 'auto' }
						type="button"
						className={
							'neco-bar-chip' +
							( current === value ? ' is-selected' : '' )
						}
						aria-pressed={ current === value }
						disabled={ pxOnly && Boolean( value ) }
						onClick={ () =>
							commit( ctx.clientId, spec, ctx.device, value )
						}
					>
						{ label }
					</button>
				) ) }
			</div>
			<Note>
				{ pxOnly
					? __(
							'このブロックの高さは px で保存します。ブロックの下端のつまみをドラッグして決めてください。',
							'wp-neco'
					  )
					: __(
							'ブロックの下端のつまみをドラッグしても、高さを伸ばせます。スマホを選んでいるときは、スマホだけの高さになります。',
							'wp-neco'
					  ) }
			</Note>
		</div>
	);
}

const CORNERS: Array< [ string, string ] > = [
	[ 'topLeft', '左上' ],
	[ 'topRight', '右上' ],
	[ 'bottomLeft', '左下' ],
	[ 'bottomRight', '右下' ],
];

function ShapeTool( ctx: ToolContext ) {
	const [ rawShadows ] = useSettings( 'shadow.presets' ) as [ any ];
	const shadows = presetValues( rawShadows ).filter( ( item ) => item?.slug );
	const { attributes, setAttributes, blockName } = ctx;
	const style = attributes.style || {};
	const border =
		( getBlockSupport( blockName, '__experimentalBorder' ) as any ) ||
		( getBlockSupport( blockName, 'border' ) as any );
	const canRadius = Boolean( border?.radius );
	const canShadow = Boolean( getBlockSupport( blockName, 'shadow' ) );
	const setStyle = (
		path: string[],
		value: string | Record< string, string > | undefined
	) => {
		const next = put( style, path, value );
		setAttributes( {
			style: Object.keys( next ).length ? next : undefined,
		} );
	};
	const offsetOk = canOffset( ctx.clientId );
	const height = heightTarget( blockName );
	// A hero's slide fills the hero: its "高さ" is the hero's own.
	const owner = heightOwner( ctx );
	const offset = attributes.necoFx?.static?.offset || {};
	if ( ! canRadius && ! canShadow && ! offsetOk && ! height && ! owner ) {
		return (
			<div className="neco-bar-tool">
				<Note>
					{ __(
						'このブロックには角丸・影の設定がありません。グループで囲むと設定できます。',
						'wp-neco'
					) }
				</Note>
			</div>
		);
	}
	const radius =
		typeof style.border?.radius === 'string'
			? style.border.radius
			: undefined;
	const corners =
		style.border?.radius && typeof style.border.radius === 'object'
			? ( style.border.radius as Record< string, string > )
			: null;
	return (
		<div className="neco-bar-tool">
			{ height && <HeightChoice ctx={ ctx } target={ height } /> }
			{ ! height && owner && (
				<HeightChoice ctx={ owner.ctx } target={ owner.target } />
			) }
			{ canRadius && (
				<Chips
					label={ __( '角の丸み', 'wp-neco' ) }
					value={ radius }
					options={ [
						{ value: undefined, label: __( 'なし', 'wp-neco' ) },
						{ value: '4px', label: __( '小', 'wp-neco' ) },
						{ value: '8px', label: __( '中', 'wp-neco' ) },
						{ value: '16px', label: __( '大', 'wp-neco' ) },
						{ value: '24px', label: __( '特大', 'wp-neco' ) },
						{ value: '9999px', label: __( '丸', 'wp-neco' ) },
					] }
					onChange={ ( value ) =>
						setStyle( [ 'border', 'radius' ], value )
					}
				/>
			) }
			{ canRadius && (
				<ToggleControl
					__nextHasNoMarginBottom
					className="neco-bar-corners-toggle"
					label={ __( '角ごとに変える', 'wp-neco' ) }
					checked={ Boolean( corners ) }
					onChange={ ( on: boolean ) => {
						if ( on ) {
							const v = radius || '0px';
							setStyle( [ 'border', 'radius' ], {
								topLeft: v,
								topRight: v,
								bottomRight: v,
								bottomLeft: v,
							} );
						} else {
							setStyle(
								[ 'border', 'radius' ],
								corners?.topLeft || undefined
							);
						}
					} }
				/>
			) }
			{ canRadius && corners && (
				<div className="neco-bar-corners">
					{ CORNERS.map( ( [ key, label ] ) => (
						<TextControl
							key={ key }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							type="number"
							min={ 0 }
							label={ label }
							value={ parseFloat( corners[ key ] || '0' ) || 0 }
							onChange={ ( next: string ) => {
								const n = Math.max( 0, Number( next ) || 0 );
								setStyle( [ 'border', 'radius' ], {
									...corners,
									[ key ]: `${ n }px`,
								} );
							} }
						/>
					) ) }
				</div>
			) }
			{ canRadius && (
				<Note>
					{ __(
						'ブロックの左上の丸いつまみをドラッグすると、四隅がそろって変わります。角ごとに違う丸みにするときは「角ごとに変える」をオンにして、数値（px）を入れてください。',
						'wp-neco'
					) }
				</Note>
			) }
			{ canShadow && shadows.length > 0 && (
				<Chips
					label={ __( '影', 'wp-neco' ) }
					value={ style.shadow }
					options={ [
						{ value: undefined, label: __( 'なし', 'wp-neco' ) },
						...shadows.map( ( item ) => ( {
							value: `var:preset|shadow|${ item.slug }`,
							label: String( item.name || item.slug ),
						} ) ),
					] }
					onChange={ ( value ) => setStyle( [ 'shadow' ], value ) }
				/>
			) }
			{ offsetOk && (
				<div className="neco-bar-field">
					<span className="neco-bar-field__label">
						{ __( '位置と重なり（コンテナの中）', 'wp-neco' ) }
					</span>
					<div className="neco-bar-chips">
						<button
							type="button"
							className="neco-bar-chip"
							onClick={ () =>
								saveOffset( ctx.clientId, {
									z: Math.min( 50, ( offset.z || 0 ) + 1 ),
								} )
							}
						>
							{ __( '前面へ', 'wp-neco' ) }
						</button>
						<button
							type="button"
							className="neco-bar-chip"
							onClick={ () =>
								saveOffset( ctx.clientId, {
									z: Math.max( -50, ( offset.z || 0 ) - 1 ),
								} )
							}
						>
							{ __( '背面へ', 'wp-neco' ) }
						</button>
						<button
							type="button"
							className="neco-bar-chip"
							disabled={ ! offset.x && ! offset.y && ! offset.z }
							onClick={ () =>
								saveOffset( ctx.clientId, {
									x: undefined,
									y: undefined,
									z: undefined,
								} )
							}
						>
							{ __( '元の位置に戻す', 'wp-neco' ) }
						</button>
					</div>
					<Note>
						{ sprintf(
							/* translators: 1: x offset, 2: y offset, 3: stacking order */
							__(
								'ずらし：横 %1$dpx・縦 %2$dpx、重なり順 %3$d。ブロックの上の「✥」をドラッグして動かせます（スマホでは元の位置に表示）。',
								'wp-neco'
							),
							offset.x || 0,
							offset.y || 0,
							offset.z || 0
						) }
					</Note>
				</div>
			) }
		</div>
	);
}

/* ------------------------------------------------------------------ list */

export const BUILT_IN_TOOLS: DesignTool[] = [
	{
		name: 'color',
		panel: [
			'.color-block-support-panel',
			'.block-editor-panel-color-gradient-settings',
		],
		label: __( '色', 'wp-neco' ),
		icon: 'art',
		order: 10,
		hover: true,
		available: ( ctx ) => {
			const support = colorSupport( ctx.blockName );
			return (
				support.text ||
				support.background ||
				( ctx.editState === 'hover' &&
					Boolean( ( window as any ).necoMotion ) )
			);
		},
		render: ( ctx ) => <ColorTool { ...ctx } />,
	},
	{
		name: 'spacing',
		panel: [ '.neco-size-panel', '.dimensions-block-support-panel' ],
		label: __( '余白', 'wp-neco' ),
		icon: 'image-flip-vertical',
		order: 20,
		available: ( ctx ) => specsOf( ctx.blockName ).length > 0,
		render: ( ctx ) => <SpacingTool { ...ctx } />,
	},
	{
		name: 'type',
		panel: [ '.typography-block-support-panel' ],
		label: __( '文字', 'wp-neco' ),
		icon: 'editor-textcolor',
		order: 30,
		available: ( ctx ) =>
			Boolean( getBlockSupport( ctx.blockName, 'typography' ) ),
		render: ( ctx ) => <TypeTool { ...ctx } />,
	},
	{
		name: 'shape',
		panel: [
			'.border-block-support-panel',
			'.block-editor-hooks__border-controls',
		],
		label: __( '形', 'wp-neco' ),
		icon: 'marker',
		order: 40,
		available: ( ctx ) => {
			const border =
				( getBlockSupport(
					ctx.blockName,
					'__experimentalBorder'
				) as any ) ||
				( getBlockSupport( ctx.blockName, 'border' ) as any );
			return (
				Boolean( border?.radius ) ||
				Boolean( getBlockSupport( ctx.blockName, 'shadow' ) ) ||
				canOffset( ctx.clientId ) ||
				Boolean( heightTarget( ctx.blockName ) ) ||
				Boolean( heightOwner( ctx ) )
			);
		},
		render: ( ctx ) => <ShapeTool { ...ctx } />,
	},
];

/**
 * A spacing value is stored for the phone or tablet (badge "スマホで上書き中").
 * @param attributes
 * @param device
 */
export function hasDeviceOverride(
	attributes: Record< string, any >,
	device: EditDevice
): boolean {
	return (
		device !== 'base' &&
		Boolean(
			attributes.necoSize?.[ device ] &&
				Object.keys( attributes.necoSize[ device ] ).length
		)
	);
}

export function ClearOverride( { ctx }: { ctx: ToolContext } ) {
	return (
		<Button
			variant="link"
			size="small"
			onClick={ () => {
				const next = { ...( ctx.attributes.necoSize || {} ) };
				delete next[ ctx.device ];
				ctx.setAttributes( {
					necoSize: Object.keys( next ).length ? next : undefined,
				} );
			} }
		>
			{ __( '上書きを外す', 'wp-neco' ) }
		</Button>
	);
}
