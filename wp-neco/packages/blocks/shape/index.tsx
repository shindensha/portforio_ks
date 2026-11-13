/**
 * WP-NECO シェイプ (neco/shape) — a decorative SVG shape (wave, mountain, curve…). The SVG is
 * saved in the markup, so the shape needs no CSS mask or JavaScript.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	SHAPES,
	boundary,
	colorCss,
	spacingVars,
	type ShapeType,
} from '../shared/design';
import { SpacingControls, ColorField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

const W = 1440;

/**
 * SVG path of the shape filled below the edge profile (0 = top of the box).
 *
 * @param type   Shape type.
 * @param repeat Repetitions across the width.
 * @param invert Fill above the edge instead.
 */
export function shapePath(
	type: ShapeType,
	repeat: number,
	invert: boolean
): string {
	const steps = 96 * Math.max( 1, repeat );
	const points: string[] = [];
	for ( let i = 0; i <= steps; i++ ) {
		const t = i / steps;
		const local = ( t * repeat ) % 1 || ( t === 1 ? 1 : 0 );
		const y = boundary( type, local ) * 100;
		points.push( `${ ( t * W ).toFixed( 1 ) },${ y.toFixed( 2 ) }` );
	}
	return invert
		? `M0,0 L${ points.join( ' L' ) } L${ W },0 Z`
		: `M0,100 L${ points.join( ' L' ) } L${ W },100 Z`;
}

function Shape( { attributes }: { attributes: any } ) {
	const type = SHAPES.some( ( s ) => s.value === attributes.shape )
		? ( attributes.shape as ShapeType )
		: 'wave';
	return (
		<svg
			className="neco-shape__svg"
			viewBox={ `0 0 ${ W } 100` }
			preserveAspectRatio="none"
			aria-hidden={ attributes.label ? undefined : 'true' }
			role={ attributes.label ? 'img' : undefined }
			aria-label={ attributes.label || undefined }
			focusable="false"
		>
			<path
				d={ shapePath(
					type === 'none' ? 'wave' : type,
					Math.max(
						1,
						Math.min( 8, Number( attributes.repeat ) || 1 )
					),
					Boolean( attributes.invert )
				) }
				fill="currentColor"
			/>
		</svg>
	);
}

function props( attributes: any ) {
	return {
		className:
			[
				attributes.flip ? 'is-flipped' : '',
				Object.keys( spacingVars( attributes.spacing ) ).length
					? 'has-spacing'
					: '',
			]
				.filter( Boolean )
				.join( ' ' ) || undefined,
		style: {
			...spacingVars( attributes.spacing ),
			'--neco-shape-height': `${ attributes.height }px`,
			'--neco-shape-height-mobile': `${
				attributes.mobileHeight || Math.round( attributes.height * 0.6 )
			}px`,
			color: colorCss( attributes.color, 'currentColor' ),
		} as Record< string, string >,
	};
}

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( props( attributes ) );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'シェイプ', 'wp-neco' ) }>
					<SpacingControls
						value={ attributes.spacing }
						onChange={ ( spacing ) => setAttributes( { spacing } ) }
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '形', 'wp-neco' ) }
						value={ attributes.shape }
						options={ SHAPES.filter( ( s ) => s.value !== 'none' ) }
						onChange={ ( shape: string ) =>
							setAttributes( { shape } )
						}
					/>
					<ColorField
						label={ __( '色', 'wp-neco' ) }
						value={ attributes.color }
						onChange={ ( color: string ) =>
							setAttributes( { color } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '高さ（PC、px）', 'wp-neco' ) }
						min={ 8 }
						max={ 600 }
						value={ attributes.height }
						onChange={ ( height?: number ) =>
							setAttributes( { height: height ?? 120 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '高さ（スマホ、px）', 'wp-neco' ) }
						help={ __( '0 のときは PC の60%です。', 'wp-neco' ) }
						min={ 0 }
						max={ 600 }
						value={ attributes.mobileHeight }
						onChange={ ( mobileHeight?: number ) =>
							setAttributes( { mobileHeight: mobileHeight ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '繰り返し', 'wp-neco' ) }
						min={ 1 }
						max={ 8 }
						value={ attributes.repeat }
						onChange={ ( repeat?: number ) =>
							setAttributes( { repeat: repeat ?? 1 } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '左右を反転', 'wp-neco' ) }
						checked={ attributes.flip }
						onChange={ ( flip: boolean ) =>
							setAttributes( { flip } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '上下を反転（上側を塗る）', 'wp-neco' ) }
						checked={ attributes.invert }
						onChange={ ( invert: boolean ) =>
							setAttributes( { invert } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '代替テキスト（任意）', 'wp-neco' ) }
						help={ __(
							'意味のある図形のときだけ入力します。空なら装飾として読み上げません。',
							'wp-neco'
						) }
						value={ attributes.label }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<Shape attributes={ attributes } />
			</div>
		</>
	);
}

function Save( { attributes }: any ) {
	return (
		<div { ...useBlockProps.save( props( attributes ) ) }>
			<Shape attributes={ attributes } />
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
