/**
 * WP-NECO スライド (neco/hero-slide) — one slide of the hero (F06).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	MediaUpload,
	useSettings,
	MediaUploadCheck,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	Button,
	ColorPalette,
	FocalPointPicker,
	GradientPicker,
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
	// Decoration (also only when set).
	if ( attributes.layerGradient ) {
		style[ '--neco-layer' ] = attributes.layerGradient;
		style[ '--neco-layer-o' ] = String( attributes.layerOpacity ?? 0.6 );
	}
	if ( attributes.pattern ) {
		style[ '--neco-pat-c' ] = attributes.patternColor || '#ffffff';
		style[ '--neco-pat-o' ] = String( attributes.patternOpacity ?? 0.25 );
		style[ '--neco-pat-s' ] = `${ attributes.patternSize ?? 8 }px`;
		style[ '--neco-pat-w' ] = `${ attributes.patternWeight ?? 2 }px`;
	}
	return style;
}

const FILTERS: Array< [ string, string ] > = [
	[ '', 'なし' ],
	[ 'mono', '白黒' ],
	[ 'sepia', 'セピア' ],
	[ 'soft', 'ぼかす' ],
	[ 'vivid', '鮮やかに' ],
	[ 'light', '明るく淡く' ],
];

const PATTERNS: Array< [ string, string ] > = [
	[ '', 'なし' ],
	[ 'dots', 'ドット' ],
	[ 'stripes', '斜線' ],
	[ 'cross', '斜めの格子' ],
	[ 'grid', '方眼' ],
	[ 'lines-h', '横線' ],
	[ 'lines-v', '縦線' ],
	[ 'check', 'チェック' ],
];

/**
 * Classes of the decoration (filter, gradient layer, pattern); "" when none is set.
 * @param attributes
 */
function decoClass( attributes: any ): string {
	let out = '';
	if ( attributes.imageFilter ) {
		out += ` is-filter-${ attributes.imageFilter }`;
	}
	if ( attributes.layerGradient ) {
		out += ' has-layer';
	}
	if ( attributes.pattern ) {
		out += ` has-pat-${ attributes.pattern }`;
	}
	return out;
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
 */
function EditorMedia( { attributes }: { attributes: any } ) {
	const show = ( attributes.backgrounds || [] ).filter(
		( item: any ) => item && item.url
	);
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

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		className: `neco-hero-slide ${ positionClass(
			attributes
		) }${ decoClass( attributes ) }`,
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
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image' ] }
							multiple
							gallery
							value={ ( attributes.backgrounds || [] ).map(
								( item: any ) => item.id
							) }
							onSelect={ ( media: any[] ) =>
								setAttributes( {
									backgrounds: ( media || [] ).map(
										( item: any ) => ( {
											id: item.id,
											url: item.url,
										} )
									),
								} )
							}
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
					title={ __( '模様・重ねる層', 'wp-neco' ) }
					initialOpen={ false }
				>
					<Decoration
						attributes={ attributes }
						setAttributes={ setAttributes }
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
				<EditorMedia attributes={ attributes } />
				<span className="neco-hero-slide__overlay" aria-hidden="true" />
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

/**
 * The decoration panel: image filter, a gradient layer and a pattern.
 * @param root0
 * @param root0.attributes
 * @param root0.setAttributes
 */
function Decoration( { attributes, setAttributes }: any ) {
	const [ gradients ] = useSettings( 'color.gradients' );
	return (
		<>
			{ attributes.mediaType && (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '画像・動画のフィルター', 'wp-neco' ) }
					value={ attributes.imageFilter || '' }
					options={ FILTERS.map( ( [ value, label ] ) => ( {
						value,
						label,
					} ) ) }
					onChange={ ( imageFilter: string ) =>
						setAttributes( { imageFilter } )
					}
				/>
			) }
			<p className="components-base-control__help">
				{ __(
					'下から 画像 → 重ねる色 → グラデーション → 模様 の順に重なります。',
					'wp-neco'
				) }
			</p>
			<GradientPicker
				value={ attributes.layerGradient || null }
				gradients={ ( gradients as any ) ?? [] }
				onChange={ ( layerGradient?: string ) =>
					setAttributes( { layerGradient: layerGradient || '' } )
				}
			/>
			{ attributes.layerGradient && (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'グラデーションの濃さ', 'wp-neco' ) }
					value={ attributes.layerOpacity ?? 0.6 }
					min={ 0 }
					max={ 1 }
					step={ 0.05 }
					onChange={ ( layerOpacity?: number ) =>
						setAttributes( { layerOpacity: layerOpacity ?? 0.6 } )
					}
				/>
			) }
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '模様', 'wp-neco' ) }
				value={ attributes.pattern || '' }
				options={ PATTERNS.map( ( [ value, label ] ) => ( {
					value,
					label,
				} ) ) }
				onChange={ ( pattern: string ) => setAttributes( { pattern } ) }
			/>
			{ attributes.pattern && (
				<>
					<ColorPalette
						value={ attributes.patternColor }
						onChange={ ( patternColor?: string ) =>
							setAttributes( {
								patternColor: patternColor || '#ffffff',
							} )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '模様の濃さ', 'wp-neco' ) }
						value={ attributes.patternOpacity ?? 0.25 }
						min={ 0 }
						max={ 1 }
						step={ 0.05 }
						onChange={ ( patternOpacity?: number ) =>
							setAttributes( {
								patternOpacity: patternOpacity ?? 0.25,
							} )
						}
					/>
					{ attributes.pattern !== 'check' && (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'線の太さ・点の大きさ（px）',
								'wp-neco'
							) }
							value={ attributes.patternWeight ?? 2 }
							min={ 1 }
							max={ 20 }
							onChange={ ( patternWeight?: number ) =>
								setAttributes( {
									patternWeight: patternWeight ?? 2,
								} )
							}
						/>
					) }
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '模様の間隔（px）', 'wp-neco' ) }
						value={ attributes.patternSize ?? 8 }
						min={ 4 }
						max={ 80 }
						onChange={ ( patternSize?: number ) =>
							setAttributes( { patternSize: patternSize ?? 8 } )
						}
					/>
				</>
			) }
		</>
	);
}

function Save( { attributes }: any ) {
	const blockProps = useBlockProps.save( {
		className: `neco-hero-slide ${ positionClass(
			attributes
		) }${ decoClass( attributes ) }`,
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
