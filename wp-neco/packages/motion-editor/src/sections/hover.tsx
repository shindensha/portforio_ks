/**
 * Motion panel section "Hover" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	ColorPalette,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import {
	MediaUpload,
	MediaUploadCheck,
	useSettings,
} from '@wordpress/block-editor';
import { getItem, setItem, COLOR_HOVERS } from '../fx';
import { effectOptions, useSectionHelpers, type SectionProps } from './shared';
import { GalleryButton } from '../gallery';

export function HoverSection( props: SectionProps ) {
	const { blockName, fx, onChange } = props;
	const { update } = useSectionHelpers( props );
	const [ palette ] = useSettings( 'color.palette' ) as [ any[] | undefined ];
	const hover = getItem( fx, 'hover' );

	return (
		<>
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( 'マウスを重ねたとき', 'wp-neco' ) }
				</h3>
				<GalleryButton
					kind="hover"
					clientId={ props.clientId }
					blockName={ props.blockName }
					fx={ props.fx }
					onChange={ props.onChange }
				/>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'ホバーの動き', 'wp-neco' ) }
					value={ hover?.effect ?? '' }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						...effectOptions( 'hover.', blockName ),
					] }
					onChange={ ( value: string ) =>
						onChange(
							setItem(
								fx,
								'hover',
								value
									? {
											effect: value,
											trigger: 'hover',
											params: {},
									  }
									: null
							)
						)
					}
				/>
				{ hover?.effect === 'hover.zoom' && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '拡大率', 'wp-neco' ) }
						value={ hover.params?.scale }
						initialPosition={ 1.08 }
						min={ 1 }
						max={ 1.5 }
						step={ 0.01 }
						allowReset
						onChange={ ( scale?: number ) =>
							update( 'hover', hover, { scale } )
						}
					/>
				) }
				{ hover?.effect === 'hover.lift' && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '浮き上がる量（px）', 'wp-neco' ) }
						value={
							hover.params?.lift !== undefined
								? -hover.params.lift
								: undefined
						}
						initialPosition={ 6 }
						min={ 0 }
						max={ 40 }
						allowReset
						onChange={ ( value?: number ) =>
							update( 'hover', hover, {
								lift:
									typeof value === 'number'
										? -value
										: undefined,
							} )
						}
					/>
				) }
				{ hover?.effect === 'hover.tilt' && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '傾きの最大（度）', 'wp-neco' ) }
						value={ hover.params?.max }
						initialPosition={ 10 }
						min={ 1 }
						max={ 30 }
						allowReset
						onChange={ ( max?: number ) =>
							update( 'hover', hover, { max } )
						}
					/>
				) }
				{ hover?.effect === 'hover.lens' && (
					<>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '拡大率', 'wp-neco' ) }
							value={ hover.params?.zoom }
							initialPosition={ 2 }
							min={ 1.5 }
							max={ 5 }
							step={ 0.1 }
							allowReset
							onChange={ ( zoom?: number ) =>
								update( 'hover', hover, { zoom } )
							}
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'レンズの大きさ（px）', 'wp-neco' ) }
							value={ hover.params?.size }
							initialPosition={ 160 }
							min={ 60 }
							max={ 400 }
							step={ 10 }
							allowReset
							onChange={ ( size?: number ) =>
								update( 'hover', hover, { size } )
							}
						/>
					</>
				) }
				{ hover?.effect === 'hover.magnetic' && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '吸い寄せる強さ', 'wp-neco' ) }
						value={ hover.params?.strength }
						initialPosition={ 0.35 }
						min={ 0.05 }
						max={ 1 }
						step={ 0.05 }
						allowReset
						onChange={ ( strength?: number ) =>
							update( 'hover', hover, { strength } )
						}
					/>
				) }
				{ hover?.effect === 'hover.flip' && (
					<>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'めくる向き', 'wp-neco' ) }
							value={ hover.params?.axis ?? 'y' }
							options={ [
								{ value: 'y', label: __( '左右', 'wp-neco' ) },
								{ value: 'x', label: __( '上下', 'wp-neco' ) },
							] }
							onChange={ ( axis: string ) =>
								update( 'hover', hover, { axis } )
							}
						/>
						<p className="components-base-control__help">
							{ __(
								'中の1つ目のブロックが表、2つ目が裏になります。タッチでは軽く押すとめくれます。',
								'wp-neco'
							) }
						</p>
					</>
				) }
				{ hover?.effect === 'hover.swap' && (
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image' ] }
							onSelect={ ( media: any ) =>
								update( 'hover', hover, {
									url: media.url,
									alt: media.alt || '',
								} )
							}
							render={ ( { open }: any ) => (
								<div className="neco-motion-panel__swap">
									{ hover.params?.url && (
										<img src={ hover.params.url } alt="" />
									) }
									<Button
										variant="secondary"
										onClick={ open }
									>
										{ hover.params?.url
											? __(
													'切り替える画像を変更',
													'wp-neco'
											  )
											: __(
													'切り替える画像を選ぶ',
													'wp-neco'
											  ) }
									</Button>
								</div>
							) }
						/>
					</MediaUploadCheck>
				) }
				{ hover && COLOR_HOVERS.includes( hover.effect.slice( 6 ) ) && (
					<div className="neco-motion-panel__field">
						<p className="neco-motion-panel__label">
							{ __( '色（未指定はアクセント色）', 'wp-neco' ) }
						</p>
						<ColorPalette
							colors={ palette ?? [] }
							value={ hover.params?.color }
							onChange={ ( color?: string ) => {
								const slug = palette?.find(
									( item: any ) => item.color === color
								)?.slug;
								update( 'hover', hover, {
									color: slug
										? `var:preset|color|${ slug }`
										: color ?? '',
								} );
							} }
						/>
					</div>
				) }
				{ hover?.effect === 'hover.tooltip' && (
					<>
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'ツールチップの文', 'wp-neco' ) }
							value={ hover.params?.text ?? '' }
							onChange={ ( text: string ) =>
								update( 'hover', hover, { text } )
							}
						/>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '表示位置', 'wp-neco' ) }
							value={ hover.params?.position ?? 'top' }
							options={ [
								{ value: 'top', label: __( '上', 'wp-neco' ) },
								{
									value: 'bottom',
									label: __( '下', 'wp-neco' ),
								},
							] }
							onChange={ ( position: string ) =>
								update( 'hover', hover, { position } )
							}
						/>
					</>
				) }
			</div>
		</>
	);
}
