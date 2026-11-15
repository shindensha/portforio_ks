/**
 * Editor controls shared by the cover-type blocks: colour (theme palette first, stored as a
 * preset reference), fill, edge shape, media and spacing.
 */
import { __ } from '@wordpress/i18n';
import {
	MediaUpload,
	MediaUploadCheck,
	useSettings,
} from '@wordpress/block-editor';
import {
	BaseControl,
	Button,
	ColorPalette,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import {
	SHAPES,
	fill as toFill,
	shape as toShape,
	type Fill,
	type Shape,
} from './design';
import { EDGE_SHAPES } from './edge-shapes.ts';

type Palette = Array< { name: string; slug: string; color: string } >;

export function usePalette(): Palette {
	const [ theme, custom, defaults ] = useSettings(
		'color.palette.theme',
		'color.palette.custom',
		'color.palette.default'
	);
	return [
		...( ( theme as Palette ) || [] ),
		...( ( custom as Palette ) || [] ),
		...( ( defaults as Palette ) || [] ),
	];
}

export function ColorField( {
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
} ) {
	const palette = usePalette();
	const id = useInstanceId( ColorField, 'neco-color' );
	const preset = /^var:preset\|color\|(.+)$/.exec( value || '' );
	const hex = preset
		? palette.find( ( c ) => c.slug === preset[ 1 ] )?.color
		: value || undefined;
	return (
		<BaseControl
			__nextHasNoMarginBottom
			id={ String( id ) }
			label={ label }
		>
			<ColorPalette
				colors={ palette }
				value={ hex }
				onChange={ ( next?: string ) => {
					if ( ! next ) {
						onChange( '' );
						return;
					}
					const match = palette.find(
						( c ) => c.color.toLowerCase() === next.toLowerCase()
					);
					onChange(
						match ? `var:preset|color|${ match.slug }` : next
					);
				} }
			/>
		</BaseControl>
	);
}

export function FillControls( {
	value,
	onChange,
	label,
}: {
	value: unknown;
	onChange: ( f: Fill ) => void;
	label?: string;
} ) {
	const f = toFill( value );
	const set = ( patch: Partial< Fill > ) => onChange( { ...f, ...patch } );
	return (
		<>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ label ?? __( '背景の種類', 'wp-neco' ) }
				value={ f.mode }
				options={ [
					{ value: 'solid', label: __( '単色', 'wp-neco' ) },
					{
						value: 'gradient',
						label: __( 'グラデーション', 'wp-neco' ),
					},
					{ value: 'pattern', label: __( '2色パターン', 'wp-neco' ) },
				] }
				onChange={ ( mode: string ) =>
					set( { mode: mode as Fill[ 'mode' ] } )
				}
			/>
			<ColorField
				label={ __( '色1', 'wp-neco' ) }
				value={ f.color }
				onChange={ ( color ) => set( { color } ) }
			/>
			{ f.mode !== 'solid' && (
				<ColorField
					label={ __( '色2', 'wp-neco' ) }
					value={ f.color2 }
					onChange={ ( color2 ) => set( { color2 } ) }
				/>
			) }
			{ f.mode === 'gradient' && (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'グラデーションの形', 'wp-neco' ) }
					value={ f.gradient }
					options={ [
						{ value: 'linear', label: __( '線形', 'wp-neco' ) },
						{ value: 'radial', label: __( '放射状', 'wp-neco' ) },
					] }
					onChange={ ( gradient: string ) =>
						set( { gradient: gradient as Fill[ 'gradient' ] } )
					}
				/>
			) }
			{ f.mode === 'pattern' && (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'パターン', 'wp-neco' ) }
					value={ f.pattern }
					options={ [
						{ value: 'split', label: __( '2色分割', 'wp-neco' ) },
						{
							value: 'stripes',
							label: __( 'ストライプ', 'wp-neco' ),
						},
						{
							value: 'checker',
							label: __( '市松模様', 'wp-neco' ),
						},
					] }
					onChange={ ( pattern: string ) =>
						set( { pattern: pattern as Fill[ 'pattern' ] } )
					}
				/>
			) }
			{ f.mode !== 'solid' &&
				! ( f.mode === 'gradient' && f.gradient === 'radial' ) &&
				f.pattern !== 'checker' && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '角度', 'wp-neco' ) }
						value={ f.angle }
						min={ 0 }
						max={ 360 }
						onChange={ ( angle?: number ) =>
							set( { angle: angle ?? 135 } )
						}
					/>
				) }
			{ f.mode === 'pattern' && f.pattern === 'split' && (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '境目（%）', 'wp-neco' ) }
					value={ f.split }
					min={ 0 }
					max={ 100 }
					onChange={ ( split?: number ) =>
						set( { split: split ?? 50 } )
					}
				/>
			) }
			{ f.mode === 'pattern' && f.pattern !== 'split' && (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '模様の大きさ（px）', 'wp-neco' ) }
					value={ f.size }
					min={ 8 }
					max={ 200 }
					onChange={ ( size?: number ) =>
						set( { size: size ?? 32 } )
					}
				/>
			) }
		</>
	);
}

export function ShapeControls( {
	label,
	value,
	onChange,
}: {
	label: string;
	value: unknown;
	onChange: ( s: Shape ) => void;
} ) {
	const s = toShape( value );
	const set = ( patch: Partial< Shape > ) => onChange( { ...s, ...patch } );
	return (
		<fieldset className="neco-shape-controls">
			<legend>{ label }</legend>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '形', 'wp-neco' ) }
				value={ s.type }
				options={ SHAPES }
				onChange={ ( type: string ) =>
					set( { type: type as Shape[ 'type' ] } )
				}
			/>
			{ s.type !== 'none' && (
				<>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '高さ（幅1440pxのとき）', 'wp-neco' ) }
						value={ s.height }
						min={ 0 }
						max={ 500 }
						onChange={ ( height?: number ) =>
							set( { height: height ?? 72 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'スマホの高さ', 'wp-neco' ) }
						help={ __( '0 のときは PC の 70%', 'wp-neco' ) }
						value={ s.mobileHeight }
						min={ 0 }
						max={ 500 }
						onChange={ ( mobileHeight?: number ) =>
							set( { mobileHeight: mobileHeight ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '横幅（%）', 'wp-neco' ) }
						value={ s.width }
						min={ 100 }
						max={ 300 }
						onChange={ ( width?: number ) =>
							set( { width: width ?? 100 } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '左右反転', 'wp-neco' ) }
						checked={ s.flip }
						onChange={ ( flip: boolean ) => set( { flip } ) }
					/>
					{ ! EDGE_SHAPES.some( ( e ) => e.name === s.type ) && (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( '上下反転', 'wp-neco' ) }
							checked={ s.invert }
							onChange={ ( invert: boolean ) =>
								set( { invert } )
							}
						/>
					) }
				</>
			) }
		</fieldset>
	);
}

export function MediaField( {
	label,
	value,
	onChange,
	allowedTypes = [ 'image' ],
}: {
	label: string;
	value: any;
	onChange: ( m: { id: number; url: string; alt: string } | null ) => void;
	allowedTypes?: string[];
} ) {
	const id = useInstanceId( MediaField, 'neco-media' );
	return (
		<BaseControl
			__nextHasNoMarginBottom
			id={ String( id ) }
			label={ label }
		>
			<MediaUploadCheck>
				<MediaUpload
					allowedTypes={ allowedTypes }
					value={ value?.id }
					onSelect={ ( m: any ) =>
						onChange( { id: m.id, url: m.url, alt: m.alt || '' } )
					}
					render={ ( { open }: any ) => (
						<div className="neco-media-field">
							{ value?.url &&
								allowedTypes.includes( 'image' ) && (
									<img src={ value.url } alt="" />
								) }
							<Button variant="secondary" onClick={ open }>
								{ value?.url
									? __( '置き換え', 'wp-neco' )
									: __( '選択', 'wp-neco' ) }
							</Button>
							{ value?.url && (
								<Button
									variant="tertiary"
									isDestructive
									onClick={ () => onChange( null ) }
								>
									{ __( '削除', 'wp-neco' ) }
								</Button>
							) }
						</div>
					) }
				/>
			</MediaUploadCheck>
		</BaseControl>
	);
}

export function SpacingControls( {
	value,
	onChange,
}: {
	value: any;
	onChange: ( v: any ) => void;
} ) {
	const manual =
		value &&
		( typeof value.desktop === 'number' ||
			typeof value.mobile === 'number' );
	return (
		<>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( '前のブロックとの間隔を手動で決める', 'wp-neco' ) }
				help={ __(
					'オフのとき、形のある境界どうしは隙間なく連結します。',
					'wp-neco'
				) }
				checked={ !! manual }
				onChange={ ( on: boolean ) =>
					onChange( on ? { desktop: 0, mobile: 0 } : undefined )
				}
			/>
			{ manual && (
				<>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'PC（px）', 'wp-neco' ) }
						value={ value.desktop ?? 0 }
						min={ -500 }
						max={ 500 }
						onChange={ ( desktop?: number ) =>
							onChange( { ...value, desktop: desktop ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'スマホ（px）', 'wp-neco' ) }
						value={ value.mobile ?? 0 }
						min={ -500 }
						max={ 500 }
						onChange={ ( mobile?: number ) =>
							onChange( { ...value, mobile: mobile ?? 0 } )
						}
					/>
				</>
			) }
		</>
	);
}

/**
 * Compact builders for the many simple settings of the cover-type blocks.
 * @param a
 * @param setAttributes
 */
export function useFields( a: any, setAttributes: ( v: any ) => void ) {
	const set = ( key: string ) => ( value: unknown ) =>
		setAttributes( { [ key ]: value } );
	const range = (
		key: string,
		label: string,
		min: number,
		max: number,
		fallback: number,
		help?: string
	) => (
		<RangeControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ label }
			help={ help }
			value={ a[ key ] }
			min={ min }
			max={ max }
			onChange={ ( v?: number ) =>
				setAttributes( { [ key ]: v ?? fallback } )
			}
		/>
	);
	const select = (
		key: string,
		label: string,
		options: Array< { value: string; label: string } >
	) => (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ label }
			value={ a[ key ] }
			options={ options }
			onChange={ set( key ) }
		/>
	);
	const toggle = ( key: string, label: string, help?: string ) => (
		<ToggleControl
			__nextHasNoMarginBottom
			label={ label }
			help={ help }
			checked={ !! a[ key ] }
			onChange={ set( key ) }
		/>
	);
	const ALIGN = [
		{ value: 'left', label: __( '左', 'wp-neco' ) },
		{ value: 'center', label: __( '中央', 'wp-neco' ) },
		{ value: 'right', label: __( '右', 'wp-neco' ) },
	];
	return { set, range, select, toggle, ALIGN };
}
