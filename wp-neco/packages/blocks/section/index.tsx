/**
 * WP-NECO セクション (neco/section) — one band of the page: background (colour, gradient,
 * image or video), overlay, content width, minimum height and vertical alignment together.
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
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import './style.css';

function props( a: any ) {
	const style: Record< string, string > = {};
	if ( a.minHeight ) {
		style[ '--neco-section-min-height' ] = a.minHeight;
	}
	if ( a.overlayOpacity > 0 ) {
		style[ '--neco-overlay-color' ] = a.overlayColor || '#000000';
		style[ '--neco-overlay-opacity' ] = String( a.overlayOpacity );
	}
	if ( a.mediaType ) {
		style[ '--neco-focal' ] = `${ Math.round(
			( a.focalPoint?.x ?? 0.5 ) * 100
		) }% ${ Math.round( ( a.focalPoint?.y ?? 0.5 ) * 100 ) }%`;
	}
	return {
		className: [
			`is-width-${ a.contentWidth }`,
			`is-valign-${ a.verticalAlign }`,
			a.mediaType && a.mediaUrl ? 'has-media' : '',
			a.fixedBackground && a.mediaType === 'image' ? 'is-fixed' : '',
			a.overlayOpacity > 0 ? 'has-overlay' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style,
	};
}

function Media( { a }: { a: any } ) {
	if ( ! a.mediaUrl ) {
		return null;
	}
	if ( a.mediaType === 'video' ) {
		return (
			<video
				className="neco-section__media"
				src={ a.mediaUrl }
				autoPlay
				muted
				loop
				playsInline
				aria-hidden="true"
			/>
		);
	}
	if ( a.mediaType === 'image' ) {
		return (
			<img
				className={ `neco-section__media${
					a.mediaId ? ` wp-image-${ a.mediaId }` : ''
				}` }
				src={ a.mediaUrl }
				alt=""
				loading="lazy"
			/>
		);
	}
	return null;
}

function Edit( { attributes: a, setAttributes }: any ) {
	const Tag = a.tagName || 'section';
	const blockProps = useBlockProps( props( a ) );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-section__inner' },
		{ template: [ [ 'core/heading', { level: 2 } ], [ 'core/paragraph' ] ] }
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '背景の画像・動画', 'wp-neco' ) }>
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image', 'video' ] }
							value={ a.mediaId }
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
								<div className="neco-section__media-control">
									<Button
										variant="secondary"
										onClick={ open }
									>
										{ a.mediaUrl
											? __( '背景を変更', 'wp-neco' )
											: __(
													'背景の画像・動画を選ぶ',
													'wp-neco'
											  ) }
									</Button>
									{ a.mediaUrl && (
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
					{ a.mediaType === 'image' && a.mediaUrl && (
						<>
							<FocalPointPicker
								__nextHasNoMarginBottom
								label={ __( '画像の中心', 'wp-neco' ) }
								url={ a.mediaUrl }
								value={ a.focalPoint }
								onChange={ ( focalPoint: any ) =>
									setAttributes( { focalPoint } )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'背景を固定（スクロールしても動かない）',
									'wp-neco'
								) }
								help={ __(
									'スマホと、動きを減らす設定の閲覧者には適用しません。',
									'wp-neco'
								) }
								checked={ a.fixedBackground }
								onChange={ ( fixedBackground: boolean ) =>
									setAttributes( { fixedBackground } )
								}
							/>
						</>
					) }
				</PanelBody>
				<PanelBody
					title={ __( '重ねる色', 'wp-neco' ) }
					initialOpen={ false }
				>
					<ColorPalette
						value={ a.overlayColor }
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
						min={ 0 }
						max={ 0.9 }
						step={ 0.05 }
						value={ a.overlayOpacity }
						onChange={ ( overlayOpacity?: number ) =>
							setAttributes( {
								overlayOpacity: overlayOpacity ?? 0,
							} )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( '配置', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '内容の幅', 'wp-neco' ) }
						value={ a.contentWidth }
						options={ [
							{
								value: 'content',
								label: __( '本文の幅', 'wp-neco' ),
							},
							{ value: 'wide', label: __( '幅広', 'wp-neco' ) },
							{ value: 'full', label: __( '全幅', 'wp-neco' ) },
						] }
						onChange={ ( contentWidth: string ) =>
							setAttributes( { contentWidth } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '最小の高さ', 'wp-neco' ) }
						help={ __(
							'例：60vh、480px。空なら内容に合わせます。',
							'wp-neco'
						) }
						value={ a.minHeight }
						onChange={ ( minHeight: string ) =>
							setAttributes( {
								minHeight:
									/^(\d+(\.\d+)?(px|rem|em|vh|svh|dvh|%)?)?$/.test(
										minHeight.trim()
									)
										? minHeight.trim()
										: a.minHeight,
							} )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'画面の高さいっぱい（100%）にする',
							'wp-neco'
						) }
						checked={ a.minHeight === '100svh' }
						onChange={ ( full: boolean ) =>
							setAttributes( { minHeight: full ? '100svh' : '' } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '縦の位置', 'wp-neco' ) }
						value={ a.verticalAlign }
						options={ [
							{ value: 'start', label: __( '上', 'wp-neco' ) },
							{ value: 'center', label: __( '中央', 'wp-neco' ) },
							{ value: 'end', label: __( '下', 'wp-neco' ) },
						] }
						onChange={ ( verticalAlign: string ) =>
							setAttributes( { verticalAlign } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'HTML 要素', 'wp-neco' ) }
						value={ a.tagName }
						options={ [
							'section',
							'div',
							'header',
							'footer',
							'aside',
						].map( ( value ) => ( {
							value,
							label: `<${ value }>`,
						} ) ) }
						onChange={ ( tagName: string ) =>
							setAttributes( { tagName } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<Tag { ...blockProps }>
				<Media a={ a } />
				<div { ...innerBlocksProps } />
			</Tag>
		</>
	);
}

function Save( { attributes: a }: any ) {
	const Tag = a.tagName || 'section';
	const blockProps = useBlockProps.save( props( a ) );
	const innerBlocksProps = useInnerBlocksProps.save( {
		className: 'neco-section__inner',
	} );
	return (
		<Tag { ...blockProps }>
			<Media a={ a } />
			<div { ...innerBlocksProps } />
		</Tag>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
