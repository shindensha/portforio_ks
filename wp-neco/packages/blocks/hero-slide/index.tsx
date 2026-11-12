/**
 * WP-NECO スライド (neco/hero-slide) — one slide of the hero (F06).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	MediaUpload,
	MediaUploadCheck,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	Button,
	ColorPalette,
	FocalPointPicker,
	PanelBody,
	RangeControl,
	SelectControl,
} from '@wordpress/components';
import metadata from './block.json';

const POSITIONS = [
	'top left',
	'top center',
	'top right',
	'center left',
	'center center',
	'center right',
	'bottom left',
	'bottom center',
	'bottom right',
];

const POSITION_LABEL: Record< string, string > = {
	'top left': '左上',
	'top center': '上',
	'top right': '右上',
	'center left': '左',
	'center center': '中央',
	'center right': '右',
	'bottom left': '左下',
	'bottom center': '下',
	'bottom right': '右下',
};

function focal( point: any ): string {
	return `${ Math.round( ( point?.x ?? 0.5 ) * 100 ) }% ${ Math.round(
		( point?.y ?? 0.5 ) * 100
	) }%`;
}

function slideStyle( attributes: any ): Record< string, string > {
	const style: Record< string, string > = {
		'--neco-overlay-color': attributes.overlayColor || '#000000',
		'--neco-overlay-opacity': String( attributes.overlayOpacity ?? 0.35 ),
		'--neco-focal': focal( attributes.focalPoint ),
	};
	// Only when set, so slides saved before the mobile settings keep the same markup.
	if ( attributes.mobileFocalPoint && attributes.mobileMediaUrl ) {
		style[ '--neco-focal-mobile' ] = focal( attributes.mobileFocalPoint );
	}
	return style;
}

function positionClass( attributes: any ): string {
	const base = `is-position-${ String(
		attributes.contentPosition || 'center center'
	).replace( ' ', '-' ) }`;
	const mobile = POSITIONS.includes( attributes.mobileContentPosition )
		? ` is-mobile-position-${ String(
				attributes.mobileContentPosition
		  ).replace( ' ', '-' ) }`
		: '';
	return base + mobile;
}

function Media( { attributes }: { attributes: any } ) {
	if ( attributes.mediaType === 'video' && attributes.mediaUrl ) {
		return (
			<video
				className="neco-hero-slide__media"
				src={ attributes.mediaUrl }
				autoPlay
				muted
				loop
				playsInline
				aria-hidden="true"
			/>
		);
	}
	if ( attributes.mediaType === 'image' && attributes.mediaUrl ) {
		return (
			<picture className="neco-hero-slide__picture">
				{ attributes.mobileMediaUrl && (
					<source
						media="(max-width: 781px)"
						srcSet={ attributes.mobileMediaUrl }
					/>
				) }
				<img
					className={ `neco-hero-slide__media${
						attributes.mediaId
							? ` wp-image-${ attributes.mediaId }`
							: ''
					}` }
					src={ attributes.mediaUrl }
					alt=""
				/>
			</picture>
		);
	}
	return null;
}

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		className: `neco-hero-slide ${ positionClass( attributes ) }`,
		style: slideStyle( attributes ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-hero-slide__content' },
		{
			template: [
				[
					'core/heading',
					{ level: 2, placeholder: __( '見出しを入力', 'wp-neco' ) },
				],
				[
					'core/paragraph',
					{ placeholder: __( '説明文を入力', 'wp-neco' ) },
				],
				[
					'core/buttons',
					{},
					[
						[
							'core/button',
							{ placeholder: __( 'ボタン', 'wp-neco' ) },
						],
					],
				],
			],
		}
	);

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '背景', 'wp-neco' ) }>
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image', 'video' ] }
							value={ attributes.mediaId }
							onSelect={ ( media: any ) =>
								setAttributes( {
									mediaId: media.id,
									mediaUrl: media.url,
									mediaType:
										media.type === 'video'
											? 'video'
											: 'image',
								} )
							}
							render={ ( { open }: any ) => (
								<div className="neco-hero-slide__media-control">
									<Button
										variant="secondary"
										onClick={ open }
									>
										{ attributes.mediaUrl
											? __( '背景を変更', 'wp-neco' )
											: __(
													'背景の画像・動画を選ぶ',
													'wp-neco'
											  ) }
									</Button>
									{ attributes.mediaUrl && (
										<Button
											variant="link"
											isDestructive
											onClick={ () =>
												setAttributes( {
													mediaId: 0,
													mediaUrl: '',
													mediaType: '',
												} )
											}
										>
											{ __( '外す', 'wp-neco' ) }
										</Button>
									) }
								</div>
							) }
						/>
					</MediaUploadCheck>
					{ attributes.mediaType === 'image' &&
						attributes.mediaUrl && (
							<FocalPointPicker
								__nextHasNoMarginBottom
								label={ __(
									'画像の中心（切り抜かれても残る位置）',
									'wp-neco'
								) }
								url={ attributes.mediaUrl }
								value={ attributes.focalPoint }
								onChange={ ( focalPoint: any ) =>
									setAttributes( { focalPoint } )
								}
							/>
						) }
					{ attributes.mediaType === 'image' && (
						<MediaUploadCheck>
							<MediaUpload
								allowedTypes={ [ 'image' ] }
								value={ attributes.mobileMediaId }
								onSelect={ ( media: any ) =>
									setAttributes( {
										mobileMediaId: media.id,
										mobileMediaUrl: media.url,
									} )
								}
								render={ ( { open }: any ) => (
									<div className="neco-hero-slide__media-control">
										<Button
											variant="secondary"
											onClick={ open }
										>
											{ attributes.mobileMediaUrl
												? __(
														'スマホ用の画像を変更',
														'wp-neco'
												  )
												: __(
														'スマホ用の画像を選ぶ（任意）',
														'wp-neco'
												  ) }
										</Button>
										{ attributes.mobileMediaUrl && (
											<Button
												variant="link"
												isDestructive
												onClick={ () =>
													setAttributes( {
														mobileMediaId: 0,
														mobileMediaUrl: '',
													} )
												}
											>
												{ __( '外す', 'wp-neco' ) }
											</Button>
										) }
									</div>
								) }
							/>
						</MediaUploadCheck>
					) }
					{ attributes.mediaType === 'image' &&
						attributes.mobileMediaUrl && (
							<FocalPointPicker
								__nextHasNoMarginBottom
								label={ __(
									'スマホ用の画像の中心',
									'wp-neco'
								) }
								url={ attributes.mobileMediaUrl }
								value={
									attributes.mobileFocalPoint || {
										x: 0.5,
										y: 0.5,
									}
								}
								onChange={ ( mobileFocalPoint: any ) =>
									setAttributes( { mobileFocalPoint } )
								}
							/>
						) }
				</PanelBody>
				<PanelBody
					title={ __( '重ねる色', 'wp-neco' ) }
					initialOpen={ false }
				>
					<ColorPalette
						value={ attributes.overlayColor }
						onChange={ ( overlayColor?: string ) =>
							setAttributes( {
								overlayColor: overlayColor || '#000000',
							} )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '濃さ', 'wp-neco' ) }
						value={ attributes.overlayOpacity }
						min={ 0 }
						max={ 0.9 }
						step={ 0.05 }
						onChange={ ( overlayOpacity?: number ) =>
							setAttributes( {
								overlayOpacity: overlayOpacity ?? 0.35,
							} )
						}
					/>
				</PanelBody>
				<PanelBody
					title={ __( '文字の位置', 'wp-neco' ) }
					initialOpen={ Boolean( attributes.mobileContentPosition ) }
				>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '位置', 'wp-neco' ) }
						value={ attributes.contentPosition }
						options={ POSITIONS.map( ( value ) => ( {
							value,
							label: POSITION_LABEL[ value ],
						} ) ) }
						onChange={ ( contentPosition: string ) =>
							setAttributes( { contentPosition } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						className="neco-hero-slide__mobile-position"
						label={ __( 'スマホでの位置', 'wp-neco' ) }
						help={ __(
							'画面幅781px以下で使います。エディター上部のプレビューを「モバイル」にすると確認できます。',
							'wp-neco'
						) }
						value={ attributes.mobileContentPosition || '' }
						options={ [
							{
								value: '',
								label: __( 'PCと同じ', 'wp-neco' ),
							},
							...POSITIONS.map( ( value ) => ( {
								value,
								label: POSITION_LABEL[ value ],
							} ) ),
						] }
						onChange={ ( mobileContentPosition: string ) =>
							setAttributes( { mobileContentPosition } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<Media attributes={ attributes } />
				<span className="neco-hero-slide__overlay" aria-hidden="true" />
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

function Save( { attributes }: any ) {
	const blockProps = useBlockProps.save( {
		className: `neco-hero-slide ${ positionClass( attributes ) }`,
		style: slideStyle( attributes ),
	} );
	const innerBlocksProps = useInnerBlocksProps.save( {
		className: 'neco-hero-slide__content',
	} );
	return (
		<div { ...blockProps }>
			<Media attributes={ attributes } />
			<span className="neco-hero-slide__overlay" aria-hidden="true" />
			<div { ...innerBlocksProps } />
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
