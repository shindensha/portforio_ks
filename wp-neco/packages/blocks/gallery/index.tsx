/**
 * WP-NECO ギャラリー (neco/gallery) — images in masonry, a grid, justified rows or a
 * horizontal slider, with an optional lightbox (view.ts). Without JavaScript every image links
 * to its full size.
 *
 * Images are shown whole by default (nothing is cut). A frame (aspect ratio, or a height for
 * the slider) is optional; inside it the image is either shown whole with a colored margin
 * ("contain") or cut to fill ("cover").
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useSettings,
} from '@wordpress/block-editor';
import {
	ColorPalette,
	PanelBody,
	Placeholder,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { presetToCss } from '../container/shared';
import { MediaList, type ImageItem } from '../shared/media-list';
import { deprecated } from './deprecated';
import metadata from './block.json';
import './style.css';

const RATIOS = [ 'auto', '1/1', '4/3', '3/2', '16/9', '3/4', '2/3' ];

/**
 * Whether images sit in a frame (and "contain" / "cover" applies).
 * @param a
 */
export function framed( a: any ): boolean {
	if ( a.layout === 'grid' ) {
		return a.ratio !== 'auto';
	}
	if ( a.layout === 'slider' ) {
		return a.ratio !== 'auto' || ( a.height ?? 0 ) > 0;
	}
	return false;
}

function props( a: any ) {
	const frame = framed( a );
	const style: Record< string, string > = {
		'--neco-gallery-columns': String( a.columns ),
		'--neco-gallery-columns-mobile': String( a.columnsMobile ),
		'--neco-gallery-gap': presetToCss( a.gap ),
	};
	if (
		a.ratio !== 'auto' &&
		( a.layout === 'grid' || a.layout === 'slider' )
	) {
		style[ '--neco-gallery-ratio' ] = a.ratio.replace( '/', ' / ' );
	}
	if ( a.layout === 'slider' && ( a.height ?? 0 ) > 0 ) {
		style[ '--neco-gallery-h' ] = `${ Math.round( a.height ) }px`;
		if ( ( a.heightMobile ?? 0 ) > 0 ) {
			style[ '--neco-gallery-h-sp' ] = `${ Math.round(
				a.heightMobile
			) }px`;
		}
	}
	if ( a.layout === 'justified' ) {
		style[ '--neco-gallery-row-h' ] = `${ Math.round(
			a.rowHeight || 240
		) }px`;
	}
	if ( frame && a.fit !== 'cover' && a.frameBg ) {
		style[ '--neco-gallery-bg' ] = a.frameBg;
	}
	return {
		className: [
			`is-layout-${ a.layout }`,
			a.lightbox ? 'has-lightbox' : '',
			frame ? 'has-frame' : '',
			frame ? `is-fit-${ a.fit === 'cover' ? 'cover' : 'contain' }` : '',
			a.layout === 'slider' && ( a.height ?? 0 ) > 0 ? 'has-height' : '',
			a.layout === 'slider' && a.peek ? 'has-peek' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style,
	};
}

/**
 * Width ÷ height of an image (justified rows grow each image by it).
 *
 * @param image Image.
 */
function ratioOf( image: ImageItem ): string | undefined {
	if ( ! image.width || ! image.height ) {
		return undefined;
	}
	return String( Math.round( ( image.width / image.height ) * 1000 ) / 1000 );
}

function Items( { a, editing }: { a: any; editing?: boolean } ) {
	const images: ImageItem[] = Array.isArray( a.images ) ? a.images : [];
	return (
		<ul
			className="neco-gallery__list"
			aria-label={
				a.layout === 'slider'
					? '画像の一覧（横にスクロールできます）'
					: undefined
			}
			tabIndex={ a.layout === 'slider' ? 0 : undefined }
		>
			{ images.map( ( image, i ) => {
				const img = (
					<img
						src={ image.url }
						alt={ image.alt }
						width={ image.width || undefined }
						height={ image.height || undefined }
						loading="lazy"
						className={
							image.id ? `wp-image-${ image.id }` : undefined
						}
					/>
				);
				const r = ratioOf( image );
				return (
					<li
						className="neco-gallery__item"
						key={ `${ image.id }-${ i }` }
						style={
							r
								? ( { '--neco-r': r } as Record<
										string,
										string
								  > )
								: undefined
						}
					>
						<figure className="neco-gallery__figure">
							{ a.lightbox && ! editing ? (
								<a
									className="neco-gallery__link"
									href={ image.full || image.url }
									data-neco-index={ i }
								>
									{ img }
								</a>
							) : (
								img
							) }
							{ a.showCaptions && image.caption && (
								<figcaption className="neco-gallery__caption">
									{ image.caption }
								</figcaption>
							) }
						</figure>
					</li>
				);
			} ) }
		</ul>
	);
}

const HELP: Record< string, string > = {
	masonry: __(
		'石積み：画像を切り抜かず、列ごとにすき間なく上から詰めます。縦横比の違う画像が多いときに向いています。',
		'wp-neco'
	),
	grid: __(
		'グリッド：同じ幅の列に並べます。最初は画像全体をそのまま見せます。「画像の縦横比」を選ぶと、同じ大きさの枠にそろえます。',
		'wp-neco'
	),
	justified: __(
		'行そろえ：画像を切り抜かず、縦横比を保ったまま1行の高さをそろえて並べます（写真ギャラリーでよく使われる並べ方）。',
		'wp-neco'
	),
	slider: __(
		'横スライド：1行に並べ、横にスクロールや前後ボタンで送ります。「一度に見せる枚数」の枚数がちょうど画面に入ります。',
		'wp-neco'
	),
};

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( props( a ) );
	const [ palette ] = useSettings( 'color.palette' );
	const images: ImageItem[] = Array.isArray( a.images ) ? a.images : [];
	const list = (
		<MediaList
			items={ images }
			onChange={ ( next ) => setAttributes( { images: next } ) }
		/>
	);
	const frame = framed( a );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '画像', 'wp-neco' ) }>
					{ list }
				</PanelBody>
				<PanelBody title={ __( '並べ方', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'レイアウト', 'wp-neco' ) }
						value={ a.layout }
						options={ [
							{
								value: 'masonry',
								label: __( '石積み（Masonry）', 'wp-neco' ),
							},
							{
								value: 'grid',
								label: __( 'グリッド', 'wp-neco' ),
							},
							{
								value: 'justified',
								label: __( '行そろえ', 'wp-neco' ),
							},
							{
								value: 'slider',
								label: __( '横スライド', 'wp-neco' ),
							},
						] }
						onChange={ ( layout: string ) =>
							setAttributes( { layout } )
						}
					/>
					<p className="components-base-control__help">
						{ HELP[ a.layout ] }
					</p>
					{ a.layout === 'justified' ? (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '行の高さ（px）', 'wp-neco' ) }
							help={ __(
								'目安の高さです。行の幅に合わせて少し前後します。スマホでは 6 割の高さになります。',
								'wp-neco'
							) }
							min={ 100 }
							max={ 600 }
							step={ 10 }
							value={ a.rowHeight }
							onChange={ ( rowHeight?: number ) =>
								setAttributes( { rowHeight: rowHeight ?? 240 } )
							}
						/>
					) : (
						<>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={
									a.layout === 'slider'
										? __(
												'一度に見せる枚数（PC）',
												'wp-neco'
										  )
										: __( '列数（PC）', 'wp-neco' )
								}
								min={ 1 }
								max={ 6 }
								value={ a.columns }
								onChange={ ( columns?: number ) =>
									setAttributes( { columns: columns ?? 3 } )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={
									a.layout === 'slider'
										? __(
												'一度に見せる枚数（スマホ）',
												'wp-neco'
										  )
										: __( '列数（スマホ）', 'wp-neco' )
								}
								min={ 1 }
								max={ 3 }
								value={ a.columnsMobile }
								onChange={ ( columnsMobile?: number ) =>
									setAttributes( {
										columnsMobile: columnsMobile ?? 2,
									} )
								}
							/>
						</>
					) }
					{ a.layout === 'slider' && (
						<>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '高さ（px、PC）', 'wp-neco' ) }
								help={ __(
									'0 にすると画像に合わせます（画像全体が画面の高さの 75% までに収まります）。',
									'wp-neco'
								) }
								min={ 0 }
								max={ 1000 }
								step={ 10 }
								value={ a.height }
								onChange={ ( height?: number ) =>
									setAttributes( { height: height ?? 0 } )
								}
							/>
							{ a.height > 0 && (
								<RangeControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __(
										'高さ（px、スマホ）',
										'wp-neco'
									) }
									help={ __(
										'0 にすると、PC の高さを画面の幅の 75% までに抑えて使います。',
										'wp-neco'
									) }
									min={ 0 }
									max={ 800 }
									step={ 10 }
									value={ a.heightMobile }
									onChange={ ( heightMobile?: number ) =>
										setAttributes( {
											heightMobile: heightMobile ?? 0,
										} )
									}
								/>
							) }
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'次の画像を少し見せる',
									'wp-neco'
								) }
								help={ __(
									'右端に次の画像の一部を見せて、横に送れることを伝えます。',
									'wp-neco'
								) }
								checked={ !! a.peek }
								onChange={ ( peek: boolean ) =>
									setAttributes( { peek } )
								}
							/>
						</>
					) }
					{ ( a.layout === 'grid' || a.layout === 'slider' ) && (
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '画像の縦横比', 'wp-neco' ) }
							value={ a.ratio }
							options={ RATIOS.map( ( value ) => ( {
								value,
								label:
									value === 'auto'
										? __( '画像のまま', 'wp-neco' )
										: value.replace( '/', ':' ),
							} ) ) }
							onChange={ ( ratio: string ) =>
								setAttributes( { ratio } )
							}
						/>
					) }
					{ frame && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '画像の収め方', 'wp-neco' ) }
								value={ a.fit }
								options={ [
									{
										value: 'contain',
										label: __(
											'画像全体を見せる（余白を入れる）',
											'wp-neco'
										),
									},
									{
										value: 'cover',
										label: __(
											'枠いっぱい（はみ出しは切り取る）',
											'wp-neco'
										),
									},
								] }
								onChange={ ( fit: string ) =>
									setAttributes( { fit } )
								}
							/>
							{ a.fit !== 'cover' && (
								<div className="neco-gallery__bg-setting">
									<span className="components-base-control__label">
										{ __( '余白の色', 'wp-neco' ) }
									</span>
									<ColorPalette
										colors={ ( palette as any[] ) ?? [] }
										value={ a.frameBg || undefined }
										onChange={ ( frameBg?: string ) =>
											setAttributes( {
												frameBg: frameBg ?? '',
											} )
										}
										clearable
									/>
								</div>
							) }
						</>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'クリックで拡大表示', 'wp-neco' ) }
						checked={ a.lightbox }
						onChange={ ( lightbox: boolean ) =>
							setAttributes( { lightbox } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'キャプションを表示', 'wp-neco' ) }
						checked={ a.showCaptions }
						onChange={ ( showCaptions: boolean ) =>
							setAttributes( { showCaptions } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ images.length ? (
					<>
						<Items a={ a } editing />
						{ a.layout === 'slider' && (
							<div className="neco-gallery__nav">
								{ [ -1, 1 ].map( ( dir ) => (
									<button
										key={ dir }
										type="button"
										className={
											dir < 0
												? 'neco-gallery__prev'
												: 'neco-gallery__next'
										}
										aria-label={
											dir < 0
												? __( '前の画像', 'wp-neco' )
												: __( '次の画像', 'wp-neco' )
										}
										onClick={ ( event ) => {
											const row = (
												event.currentTarget as HTMLElement
											 )
												.closest(
													'.wp-block-neco-gallery'
												)
												?.querySelector< HTMLElement >(
													'.neco-gallery__list'
												);
											if ( row ) {
												// One page: the shown images move out exactly.
												const gap =
													parseFloat(
														getComputedStyle( row )
															.columnGap
													) || 0;
												row.scrollBy( {
													left:
														dir *
														( row.clientWidth +
															gap ),
													behavior: 'smooth',
												} );
											}
										} }
									>
										{ dir < 0 ? '‹' : '›' }
									</button>
								) ) }
							</div>
						) }
					</>
				) : (
					<Placeholder
						icon="format-gallery"
						label={ __( 'WP-NECO ギャラリー', 'wp-neco' ) }
						instructions={ __(
							'メディアライブラリから画像を選んでください。',
							'wp-neco'
						) }
					>
						{ list }
					</Placeholder>
				) }
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div { ...useBlockProps.save( props( a ) ) }>
			<Items a={ a } />
		</div>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: Save,
	deprecated: deprecated as any,
} );
