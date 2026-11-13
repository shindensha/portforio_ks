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
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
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

/**
 * Background slideshow: several images that cross-fade behind the slide's content.
 * @param root0
 * @param root0.attributes
 */
function BackgroundShow( { attributes }: { attributes: any } ) {
	const list: Array< { id?: number; url: string } > = (
		attributes.backgrounds || []
	).filter( ( item: any ) => item && item.url );
	return (
		<div
			className="neco-hero-slide__bgshow"
			data-neco-interval={ attributes.bgInterval || 5000 }
			style={
				{
					'--neco-bg-interval': `${
						attributes.bgInterval || 5000
					}ms`,
				} as any
			}
			aria-hidden="true"
		>
			{ list.map( ( item, i ) => (
				<img
					key={ `${ item.url }-${ i }` }
					className={ `neco-hero-slide__media${
						i === 0 ? ' is-active' : ''
					}${ item.id ? ` wp-image-${ item.id }` : '' }` }
					src={ item.url }
					alt=""
				/>
			) ) }
		</div>
	);
}

function Media( { attributes }: { attributes: any } ) {
	if (
		attributes.mediaType !== 'video' &&
		( attributes.backgrounds || [] ).length > 1
	) {
		return <BackgroundShow attributes={ attributes } />;
	}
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

/**
 * Background in the editor: the image is drawn as a CSS background, so the editor's image
 * handling (lazy loading, responsive sources, image resets of the canvas) cannot leave a
 * broken image there. The saved markup (Media) is unchanged.
 *
 * @param props
 * @param props.attributes
 * @param props.preview
 */
function EditorMedia( {
	attributes,
	preview = false,
}: {
	attributes: any;
	preview?: boolean;
} ) {
	const show = ( attributes.backgrounds || [] ).filter(
		( item: any ) => item && item.url
	);
	const [ index, setIndex ] = useState( 0 );
	const imagesKey = show.map( ( item: any ) => item.url ).join( '\n' );
	useEffect( () => {
		setIndex( 0 );
		if (
			! preview ||
			show.length < 2 ||
			window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
		) {
			return;
		}
		const timer = window.setInterval(
			() => setIndex( ( current ) => ( current + 1 ) % show.length ),
			Math.max( 2000, Number( attributes.bgInterval ) || 5000 )
		);
		return () => window.clearInterval( timer );
	}, [ preview, imagesKey, attributes.bgInterval, show.length ] );
	const url =
		attributes.mediaType !== 'video' && show.length > 1
			? show[ 0 ].url
			: attributes.mediaUrl;
	if ( attributes.mediaType === 'video' && attributes.mediaUrl ) {
		return <Media attributes={ attributes } />;
	}
	if ( ! url ) {
		return null;
	}
	if ( attributes.mediaType !== 'video' && show.length > 1 ) {
		return (
			<div className="neco-hero-slide__bgshow" aria-hidden="true">
				{ show.map( ( item: any, i: number ) => (
					<span
						key={ `${ item.url }-${ i }` }
						className={ `neco-hero-slide__media neco-hero-slide__editor-bg${
							i === index ? ' is-active' : ''
						}` }
						style={ {
							backgroundImage: `url(${ JSON.stringify(
								new window.URL( item.url, window.location.href )
									.href
							) })`,
							backgroundSize: 'cover',
							backgroundPosition: 'var(--neco-focal, 50% 50%)',
						} }
					/>
				) ) }
			</div>
		);
	}
	// The editor canvas is a separate document; a relative address would be read against
	// it, so it is made absolute against the editor screen first.
	let absolute = String( url );
	try {
		absolute = new window.URL( absolute, window.location.href ).href;
	} catch {
		// Keep the stored address.
	}
	return (
		<span
			className="neco-hero-slide__media neco-hero-slide__editor-bg"
			style={ {
				backgroundImage: `url(${ JSON.stringify( absolute ) })`,
				backgroundSize: 'cover',
				backgroundPosition: 'var(--neco-focal, 50% 50%)',
				backgroundRepeat: 'no-repeat',
			} }
			aria-hidden="true"
		/>
	);
}

function Edit( { attributes, setAttributes, isSelected }: any ) {
	const [ preview, setPreview ] = useState( false );
	useEffect( () => {
		if ( ! isSelected ) {
			setPreview( false );
		}
	}, [ isSelected ] );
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
									backgrounds: [],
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
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image' ] }
							multiple
							gallery
							value={ ( attributes.backgrounds || [] ).map(
								( item: any ) => item.id
							) }
							onSelect={ ( media: any[] ) => {
								const images = Array.isArray( media )
									? media
									: [];
								setAttributes( {
									backgrounds: images.map(
										( item: any ) => ( {
											id: item.id,
											url: item.url,
										} )
									),
									...( images.length
										? {
												mediaType: 'image',
												mediaId: images[ 0 ].id,
												mediaUrl: images[ 0 ].url,
										  }
										: {} ),
								} );
							} }
							render={ ( { open }: any ) => (
								<div className="neco-hero-slide__media-control">
									<Button
										variant="secondary"
										onClick={ open }
									>
										{ ( attributes.backgrounds || [] )
											.length > 1
											? __(
													'スライドショーの画像を変更',
													'wp-neco'
											  )
											: __(
													'複数の画像で背景をスライドショーにする',
													'wp-neco'
											  ) }
									</Button>
									{ ( attributes.backgrounds || [] ).length >
										0 && (
										<Button
											variant="link"
											isDestructive
											onClick={ () =>
												setAttributes( {
													backgrounds: [],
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
					{ ( attributes.backgrounds || [] ).length > 1 && (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'編集画面でスライドショーをプレビュー',
								'wp-neco'
							) }
							checked={ preview }
							onChange={ setPreview }
						/>
					) }
					{ ( attributes.backgrounds || [] ).length > 1 && (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'画像を切り替える間隔（秒）',
								'wp-neco'
							) }
							help={ __(
								'2枚以上選ぶと、文字はそのままで背景だけが順に切り替わります（ゆっくり拡大しながらフェード）。動きを減らす設定の閲覧者には1枚目だけを表示します。',
								'wp-neco'
							) }
							value={ ( attributes.bgInterval || 5000 ) / 1000 }
							min={ 2 }
							max={ 20 }
							step={ 0.5 }
							onChange={ ( seconds?: number ) =>
								setAttributes( {
									bgInterval: Math.round(
										( seconds || 5 ) * 1000
									),
								} )
							}
						/>
					) }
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
				<EditorMedia attributes={ attributes } preview={ preview } />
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
