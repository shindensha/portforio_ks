/**
 * One control per field of the design studio, chosen by the field's studio.control.
 * Values written are the ones the server accepts (Changeset::sanitize): theme presets stay
 * references (`var:preset|…`), lengths carry their unit, durations end in "ms".
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	ColorPalette,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { cssValue } from './css';
import type { Field, StudioData, Token } from './types';

interface Props {
	field: Field;
	value: unknown;
	tokens: StudioData[ 'tokens' ];
	onChange: ( value: unknown ) => void;
}

function presetOptions(
	list: Token[],
	kind: string,
	describe: ( token: Token ) => string
) {
	return [
		{ value: '', label: __( '— 選んでください —', 'wp-neco' ) },
		...list.map( ( token ) => ( {
			value: `var:${ kind }|${ token.slug }`,
			label: describe( token ),
		} ) ),
	];
}

/**
 * Palette colour of a stored value, so the swatch shows as selected.
 * @param value
 * @param palette
 */
function swatchValue( value: unknown, palette: Token[] ): string {
	const match = /^var:preset\|color\|(.+)$/.exec( String( value ?? '' ) );
	if ( match ) {
		return (
			palette.find( ( item ) => item.slug === match[ 1 ] )?.color ?? ''
		);
	}
	return typeof value === 'string' ? value : '';
}

function LengthControl( { field, value, onChange }: Props ) {
	const units = field.spec.units?.length ? field.spec.units : [ 'px' ];
	const text = typeof value === 'string' ? value : '';
	const match = /^(-?[0-9.]+)([a-z%]*)$/.exec( text );
	const number = match ? match[ 1 ] : '';
	const unit =
		match && units.includes( match[ 2 ] ) ? match[ 2 ] : units[ 0 ];
	return (
		<div className="neco-studio-length">
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				type="number"
				label={ field.label }
				hideLabelFromVision
				value={ number }
				placeholder={ text && ! match ? text : '' }
				step={ unit === 'em' ? 0.01 : 1 }
				onChange={ ( next: string ) =>
					next !== '' && onChange( `${ next }${ unit }` )
				}
			/>
			{ units.length > 1 ? (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '単位', 'wp-neco' ) }
					hideLabelFromVision
					value={ unit }
					options={ units.map( ( item ) => ( {
						value: item,
						label: item,
					} ) ) }
					onChange={ ( next: string ) =>
						number !== '' && onChange( `${ number }${ next }` )
					}
				/>
			) : (
				<span className="neco-studio-length__unit">{ unit }</span>
			) }
		</div>
	);
}

export function FieldControl( props: Props ) {
	const { field, value, tokens, onChange } = props;
	const control = field.studio.control;
	const labels = field.studio.labels || {};

	switch ( control ) {
		case 'palette-color':
			return (
				<div className="neco-studio-color">
					<ColorPalette
						colors={ tokens.palette.map( ( item ) => ( {
							name: item.name || item.slug,
							color: item.color || '',
						} ) ) }
						value={ typeof value === 'string' ? value : '' }
						clearable={ false }
						onChange={ ( color?: string ) =>
							color && onChange( color )
						}
					/>
				</div>
			);
		case 'color':
			return (
				<ColorPalette
					colors={ tokens.palette.map( ( item ) => ( {
						name: item.name || item.slug,
						color: item.color || '',
					} ) ) }
					value={ swatchValue( value, tokens.palette ) }
					clearable={ false }
					onChange={ ( color?: string ) => {
						if ( ! color ) {
							return;
						}
						const slug = tokens.palette.find(
							( item ) => item.color === color
						)?.slug;
						onChange( slug ? `var:preset|color|${ slug }` : color );
					} }
				/>
			);
		case 'font-family':
			return (
				<>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ field.label }
						hideLabelFromVision
						value={ String( value ?? '' ) }
						options={ presetOptions(
							tokens.fonts,
							'preset|font-family',
							( token ) => token.name || token.slug
						) }
						onChange={ ( next: string ) =>
							next && onChange( next )
						}
					/>
					<p
						className="neco-studio-sample"
						style={ { fontFamily: cssValue( value ) || undefined } }
					>
						{ __( 'あいうえお 永遠 Aa 123', 'wp-neco' ) }
					</p>
				</>
			);
		case 'font-size':
			return (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ field.label }
					hideLabelFromVision
					value={ String( value ?? '' ) }
					options={ [
						...presetOptions(
							tokens.sizes,
							'preset|font-size',
							( token ) =>
								`${ token.name || token.slug }（${
									token.size
								}）`
						),
						// A size from the brand kit's sliders (not a theme size).
						...( typeof value === 'string' &&
						value &&
						! value.startsWith( 'var:' )
							? [
									{
										value,
										label: sprintf(
											/* translators: %s: CSS size */
											__( 'カスタム（%s）', 'wp-neco' ),
											value
										),
									},
							  ]
							: [] ),
					] }
					onChange={ ( next: string ) => next && onChange( next ) }
				/>
			);
		case 'shadow-preset':
			return (
				<div className="neco-studio-shadow">
					<span
						className="neco-studio-shadow__sample"
						style={ { boxShadow: String( value || 'none' ) } }
						aria-hidden="true"
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ field.label }
						hideLabelFromVision
						value={ String( value ?? '' ) }
						placeholder="0 4px 12px rgba(0,0,0,.1)"
						onChange={ ( next: string ) =>
							next && onChange( next )
						}
					/>
				</div>
			);
		case 'spacing':
			return (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ field.label }
					hideLabelFromVision
					value={ String( value ?? '' ) }
					options={ presetOptions(
						tokens.spacing,
						'preset|spacing',
						( token ) => token.name || token.slug
					) }
					onChange={ ( next: string ) => next && onChange( next ) }
				/>
			);
		case 'radius-token':
			return (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ field.label }
					hideLabelFromVision
					value={ String( value ?? '' ) }
					options={ presetOptions(
						tokens.radius,
						'custom|radius',
						( token ) => `${ token.slug }（${ token.value }）`
					) }
					onChange={ ( next: string ) => next && onChange( next ) }
				/>
			);
		case 'length':
			return <LengthControl { ...props } />;
		case 'number':
			return (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ field.label }
					hideLabelFromVision
					value={
						value === undefined || value === null || value === ''
							? undefined
							: Number( value )
					}
					min={ field.spec.min ?? 0 }
					max={ field.spec.max ?? 10 }
					step={ 0.05 }
					onChange={ ( next?: number ) =>
						next !== undefined && onChange( String( next ) )
					}
				/>
			);
		case 'ms':
			return (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ field.label }
					hideLabelFromVision
					value={ parseInt( String( value ?? '' ), 10 ) || undefined }
					min={ field.spec.min ?? 0 }
					max={ field.spec.max ?? 3000 }
					step={ 50 }
					onChange={ ( next?: number ) =>
						next !== undefined && onChange( `${ next }ms` )
					}
				/>
			);
		case 'boolean':
			return (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ field.label }
					checked={ Boolean( value ) }
					onChange={ ( next: boolean ) => onChange( next ) }
				/>
			);
		case 'enum':
			return (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ field.label }
					hideLabelFromVision
					value={ String( value ?? '' ) }
					options={ ( field.spec.options || [] ).map(
						( option ) => ( {
							value: option,
							label: labels[ option ] ?? option,
						} )
					) }
					onChange={ ( next: string ) => onChange( next ) }
				/>
			);
	}
	return null;
}

/**
 * Short human form of a value for the list of changes.
 *
 * @param field  Field.
 * @param value  Value.
 * @param tokens Theme presets.
 */
export function describeValue(
	field: Field,
	value: unknown,
	tokens: StudioData[ 'tokens' ]
): string {
	if ( value === undefined || value === null || value === '' ) {
		return __( 'テーマの既定', 'wp-neco' );
	}
	if ( typeof value === 'boolean' ) {
		return value ? __( 'オン', 'wp-neco' ) : __( 'オフ', 'wp-neco' );
	}
	const text = String( value );
	const match = /^var:(preset|custom)\|([a-z-]+)\|(.+)$/.exec( text );
	if ( match ) {
		const list: Token[] =
			{
				color: tokens.palette,
				'font-family': tokens.fonts,
				'font-size': tokens.sizes,
				spacing: tokens.spacing,
				radius: tokens.radius,
			}[ match[ 2 ] ] || [];
		const token = list.find( ( item ) => item.slug === match[ 3 ] );
		return token?.name || match[ 3 ];
	}
	return field.studio.labels?.[ text ] ?? text;
}
