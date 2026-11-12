/**
 * WP-NECO ホットスポット (neco/hotspot) — numbered markers on an image that open a short
 * explanation. Markers are saved as an ordered list after the image, so the reading order is
 * the marker order; without JavaScript the explanations are listed under the image.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	Placeholder,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { colorCss } from '../shared/design';
import { ColorField, MediaField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

interface Spot {
	x: number;
	y: number;
	title: string;
	text: string;
}

function marker( style: string, index: number ): string {
	if ( style === 'plus' ) {
		return '+';
	}
	return style === 'number' ? String( index + 1 ) : '';
}

function Body( { a, editing }: { a: any; editing?: boolean } ) {
	const spots: Spot[] = Array.isArray( a.spots ) ? a.spots : [];
	return (
		<>
			{ a.mediaUrl && (
				<img
					className={ `neco-hotspot__image${
						a.mediaId ? ` wp-image-${ a.mediaId }` : ''
					}` }
					src={ a.mediaUrl }
					alt={ a.mediaAlt }
				/>
			) }
			<ol className="neco-hotspot__spots">
				{ spots.map( ( spot, i ) => (
					<li
						key={ i }
						className="neco-hotspot__spot"
						style={
							{
								'--x': `${ spot.x }%`,
								'--y': `${ spot.y }%`,
							} as Record< string, string >
						}
					>
						<span
							className="neco-hotspot__marker"
							data-label={ marker( a.markerStyle, i ) }
							aria-hidden="true"
						/>
						<span className="neco-hotspot__content">
							<strong className="neco-hotspot__title">
								{ spot.title ||
									( editing
										? sprintf(
												/* translators: %d: marker number */
												__( 'マーカー %d', 'wp-neco' ),
												i + 1
										  )
										: '' ) }
							</strong>
							{ spot.text && (
								<span className="neco-hotspot__text">
									{ spot.text }
								</span>
							) }
						</span>
					</li>
				) ) }
			</ol>
		</>
	);
}

function props( a: any ) {
	return {
		className: [
			`is-marker-${ a.markerStyle }`,
			a.listOnMobile ? 'has-mobile-list' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			'--neco-hotspot-color': colorCss( a.markerColor, '#0f6b5c' ),
		} as Record< string, string >,
	};
}

function Edit( { attributes: a, setAttributes }: any ) {
	const spots: Spot[] = Array.isArray( a.spots ) ? a.spots : [];
	const setSpots = ( next: Spot[] ) => setAttributes( { spots: next } );
	const update = ( i: number, patch: Partial< Spot > ) =>
		setSpots(
			spots.map( ( s, j ) => ( j === i ? { ...s, ...patch } : s ) )
		);
	const blockProps = useBlockProps( {
		...props( a ),
		className: `${ props( a ).className } is-editing`,
		onClick: ( event: React.MouseEvent< HTMLElement > ) => {
			const target = event.target as HTMLElement;
			if (
				! target.classList.contains( 'neco-hotspot__image' ) ||
				! event.altKey
			) {
				return;
			}
			const rect = target.getBoundingClientRect();
			setSpots( [
				...spots,
				{
					x:
						Math.round(
							( ( event.clientX - rect.left ) / rect.width ) *
								1000
						) / 10,
					y:
						Math.round(
							( ( event.clientY - rect.top ) / rect.height ) *
								1000
						) / 10,
					title: '',
					text: '',
				},
			] );
		},
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '画像', 'wp-neco' ) }>
					<MediaField
						label={ __( '画像', 'wp-neco' ) }
						value={ { id: a.mediaId, url: a.mediaUrl } }
						onChange={ ( m ) =>
							setAttributes( {
								mediaId: m?.id || 0,
								mediaUrl: m?.url || '',
								mediaAlt: m?.alt || '',
							} )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '代替テキスト', 'wp-neco' ) }
						value={ a.mediaAlt }
						onChange={ ( mediaAlt: string ) =>
							setAttributes( { mediaAlt } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( 'マーカー', 'wp-neco' ) }>
					<p className="description">
						{ __(
							'Alt キーを押しながら画像をクリックすると、その位置にマーカーを追加します。読み上げはこの一覧の順です。',
							'wp-neco'
						) }
					</p>
					{ spots.map( ( spot, i ) => (
						<div className="neco-hotspot__editor-item" key={ i }>
							<strong>
								{ sprintf(
									/* translators: %d: marker number */
									__( 'マーカー %d', 'wp-neco' ),
									i + 1
								) }
							</strong>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '見出し', 'wp-neco' ) }
								value={ spot.title }
								onChange={ ( title: string ) =>
									update( i, { title } )
								}
							/>
							<TextareaControl
								__nextHasNoMarginBottom
								label={ __( '説明', 'wp-neco' ) }
								value={ spot.text }
								onChange={ ( text: string ) =>
									update( i, { text } )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '横の位置（%）', 'wp-neco' ) }
								min={ 0 }
								max={ 100 }
								step={ 0.5 }
								value={ spot.x }
								onChange={ ( x?: number ) =>
									update( i, { x: x ?? 50 } )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '縦の位置（%）', 'wp-neco' ) }
								min={ 0 }
								max={ 100 }
								step={ 0.5 }
								value={ spot.y }
								onChange={ ( y?: number ) =>
									update( i, { y: y ?? 50 } )
								}
							/>
							<Button
								variant="link"
								isDestructive
								onClick={ () =>
									setSpots(
										spots.filter( ( _, j ) => j !== i )
									)
								}
							>
								{ __( 'このマーカーを削除', 'wp-neco' ) }
							</Button>
						</div>
					) ) }
					<Button
						variant="secondary"
						onClick={ () =>
							setSpots( [
								...spots,
								{ x: 50, y: 50, title: '', text: '' },
							] )
						}
					>
						{ __( 'マーカーを追加', 'wp-neco' ) }
					</Button>
				</PanelBody>
				<PanelBody
					title={ __( '表示', 'wp-neco' ) }
					initialOpen={ false }
				>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'マーカーの形', 'wp-neco' ) }
						value={ a.markerStyle }
						options={ [
							{ value: 'number', label: __( '番号', 'wp-neco' ) },
							{ value: 'dot', label: __( '点', 'wp-neco' ) },
							{ value: 'plus', label: __( 'プラス', 'wp-neco' ) },
						] }
						onChange={ ( markerStyle: string ) =>
							setAttributes( { markerStyle } )
						}
					/>
					<ColorField
						label={ __( 'マーカーの色', 'wp-neco' ) }
						value={ a.markerColor }
						onChange={ ( markerColor: string ) =>
							setAttributes( { markerColor } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'スマホでは説明を画像の下に一覧で表示',
							'wp-neco'
						) }
						checked={ a.listOnMobile }
						onChange={ ( listOnMobile: boolean ) =>
							setAttributes( { listOnMobile } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<figure { ...blockProps }>
				{ a.mediaUrl ? (
					<Body a={ a } editing />
				) : (
					<Placeholder
						icon="location"
						label={ __( 'WP-NECO ホットスポット', 'wp-neco' ) }
						instructions={ __(
							'サイドバーで画像を選んでください。',
							'wp-neco'
						) }
					/>
				) }
			</figure>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<figure { ...useBlockProps.save( props( a ) ) }>
			<Body a={ a } />
		</figure>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
