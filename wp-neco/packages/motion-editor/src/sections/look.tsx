/**
 * Motion panel section "Look" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import {
	ColorPalette,
	GradientPicker,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useSettings } from '@wordpress/block-editor';
import { data, setStatic } from '../fx';
import {
	FILTER_LABELS,
	MASK_LABELS,
	BLEND_LABELS,
	type SectionProps,
} from './shared';

export function LookSection( props: SectionProps ) {
	const { fx, onChange } = props;
	const [ palette, gradients ] = useSettings(
		'color.palette',
		'color.gradients'
	) as [ any[] | undefined, any[] | undefined ];
	const look = fx?.static || {};

	return (
		<>
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( '見た目の加工', 'wp-neco' ) }
				</h3>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'フィルター', 'wp-neco' ) }
					value={ look.filter ?? '' }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						...data.filters.map( ( slug ) => ( {
							value: slug,
							label: FILTER_LABELS[ slug ] ?? slug,
						} ) ),
					] }
					onChange={ ( filter: string ) =>
						onChange(
							setStatic( fx, { filter: filter || undefined } )
						)
					}
				/>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '形で切り抜く', 'wp-neco' ) }
					value={ look.mask?.shape ?? '' }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						...Object.keys( data.masks ).map( ( slug ) => ( {
							value: slug,
							label: MASK_LABELS[ slug ] ?? slug,
						} ) ),
					] }
					onChange={ ( shape: string ) =>
						onChange(
							setStatic( fx, {
								mask: shape ? { shape } : undefined,
							} )
						)
					}
				/>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '背景との合成', 'wp-neco' ) }
					value={ look.blend ?? 'normal' }
					options={ data.blends.map( ( blend ) => ( {
						value: blend,
						label: BLEND_LABELS[ blend ] ?? blend,
					} ) ) }
					onChange={ ( blend: string ) =>
						onChange(
							setStatic( fx, {
								blend: blend === 'normal' ? undefined : blend,
							} )
						)
					}
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '光らせる（グロー）', 'wp-neco' ) }
					checked={ Boolean( look.glow ) }
					onChange={ ( on: boolean ) =>
						onChange(
							setStatic( fx, {
								glow: on ? { size: 12 } : undefined,
							} )
						)
					}
				/>
				{ look.glow && (
					<>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '光の広がり（px）', 'wp-neco' ) }
							value={ look.glow.size ?? 12 }
							min={ 1 }
							max={ 60 }
							onChange={ ( size?: number ) =>
								onChange(
									setStatic( fx, {
										glow: {
											...look.glow,
											size: size ?? 12,
										},
									} )
								)
							}
						/>
						<ColorPalette
							colors={ palette ?? [] }
							value={ look.glow.color }
							onChange={ ( color?: string ) => {
								const slug = palette?.find(
									( item: any ) => item.color === color
								)?.slug;
								onChange(
									setStatic( fx, {
										glow: {
											...look.glow,
											color: slug
												? `var:preset|color|${ slug }`
												: color,
										},
									} )
								);
							} }
						/>
					</>
				) }
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __(
						'文字をグラデーションで塗る（テキストマスク）',
						'wp-neco'
					) }
					value={ look.textMask?.gradient ?? '' }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						...( gradients || [] ).map( ( item: any ) => ( {
							value: item.gradient,
							label: item.name,
						} ) ),
					] }
					onChange={ ( gradient: string ) =>
						onChange(
							setStatic( fx, {
								textMask: gradient ? { gradient } : undefined,
							} )
						)
					}
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'すりガラス（背景をぼかす）', 'wp-neco' ) }
					checked={ Boolean( look.glass ) }
					onChange={ ( on: boolean ) =>
						onChange(
							setStatic( fx, {
								glass: on
									? { blur: 12, alpha: 0.35 }
									: undefined,
							} )
						)
					}
				/>
				{ look.glass && (
					<>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'ぼかしの強さ（px）', 'wp-neco' ) }
							value={ look.glass.blur ?? 12 }
							min={ 0 }
							max={ 40 }
							onChange={ ( blur?: number ) =>
								onChange(
									setStatic( fx, {
										glass: {
											...look.glass,
											blur: blur ?? 12,
										},
									} )
								)
							}
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '白の濃さ', 'wp-neco' ) }
							value={ look.glass.alpha ?? 0.35 }
							min={ 0 }
							max={ 1 }
							step={ 0.05 }
							onChange={ ( alpha?: number ) =>
								onChange(
									setStatic( fx, {
										glass: {
											...look.glass,
											alpha: alpha ?? 0.35,
										},
									} )
								)
							}
						/>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( '縁の光（ガラスの反射）', 'wp-neco' ) }
							checked={ Boolean( look.glass.edge ) }
							onChange={ ( edge: boolean ) =>
								onChange(
									setStatic( fx, {
										glass: { ...look.glass, edge },
									} )
								)
							}
						/>
					</>
				) }
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'ざらつき（グレイン）', 'wp-neco' ) }
					checked={ Boolean( look.grain ) }
					onChange={ ( on: boolean ) =>
						onChange(
							setStatic( fx, {
								grain: on ? { opacity: 0.18 } : undefined,
							} )
						)
					}
				/>
				{ look.grain && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ざらつきの濃さ', 'wp-neco' ) }
						value={ look.grain.opacity ?? 0.18 }
						min={ 0.02 }
						max={ 0.8 }
						step={ 0.02 }
						onChange={ ( opacity?: number ) =>
							onChange(
								setStatic( fx, {
									grain: { opacity: opacity ?? 0.18 },
								} )
							)
						}
					/>
				) }
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '色をずらして重ねる', 'wp-neco' ) }
					checked={ Boolean( look.layered ) }
					onChange={ ( on: boolean ) =>
						onChange(
							setStatic( fx, {
								layered: on ? { offset: 16 } : undefined,
							} )
						)
					}
				/>
				{ look.layered && (
					<>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'ずらす量（px）', 'wp-neco' ) }
							value={ look.layered.offset ?? 16 }
							min={ -80 }
							max={ 80 }
							onChange={ ( offset?: number ) =>
								onChange(
									setStatic( fx, {
										layered: {
											...look.layered,
											offset: offset ?? 16,
										},
									} )
								)
							}
						/>
						<ColorPalette
							colors={ palette ?? [] }
							value={ look.layered.color }
							onChange={ ( color?: string ) => {
								const slug = palette?.find(
									( item: any ) => item.color === color
								)?.slug;
								onChange(
									setStatic( fx, {
										layered: {
											...look.layered,
											color: slug
												? `var:preset|color|${ slug }`
												: color,
										},
									} )
								);
							} }
						/>
					</>
				) }
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '2色パターンの背景', 'wp-neco' ) }
					value={ ( look.pattern?.kind ?? '' ) as any }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						{ value: 'dots', label: __( 'ドット', 'wp-neco' ) },
						{
							value: 'stripes',
							label: __( 'ストライプ', 'wp-neco' ),
						},
						{ value: 'diagonal', label: __( '斜線', 'wp-neco' ) },
						{ value: 'grid', label: __( '方眼', 'wp-neco' ) },
						{ value: 'checks', label: __( '市松', 'wp-neco' ) },
						{ value: 'waves', label: __( '波', 'wp-neco' ) },
					] }
					onChange={ ( kind: string ) =>
						onChange(
							setStatic( fx, {
								pattern: kind
									? { ...( look.pattern || {} ), kind }
									: undefined,
							} )
						)
					}
				/>
				{ look.pattern?.kind && (
					<>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '模様の大きさ（px）', 'wp-neco' ) }
							value={ look.pattern.size ?? 24 }
							min={ 4 }
							max={ 120 }
							onChange={ ( size?: number ) =>
								onChange(
									setStatic( fx, {
										pattern: { ...look.pattern, size },
									} )
								)
							}
						/>
						<ColorPalette
							colors={ palette ?? [] }
							value={ look.pattern.a }
							onChange={ ( a?: string ) =>
								onChange(
									setStatic( fx, {
										pattern: { ...look.pattern, a },
									} )
								)
							}
						/>
					</>
				) }
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '境界線の形', 'wp-neco' ) }
					value={ ( look.divider?.shape ?? '' ) as any }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						{ value: 'wave', label: __( '波', 'wp-neco' ) },
						{ value: 'curve', label: __( 'カーブ', 'wp-neco' ) },
						{ value: 'arch', label: __( 'アーチ', 'wp-neco' ) },
						{ value: 'tilt', label: __( '斜め', 'wp-neco' ) },
						{ value: 'triangle', label: __( '三角', 'wp-neco' ) },
						{ value: 'zigzag', label: __( 'ギザギザ', 'wp-neco' ) },
						{ value: 'steps', label: __( '階段', 'wp-neco' ) },
					] }
					onChange={ ( shape: string ) =>
						onChange(
							setStatic( fx, {
								divider: shape
									? { ...( look.divider || {} ), shape }
									: undefined,
							} )
						)
					}
				/>
				{ look.divider?.shape && (
					<>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '位置', 'wp-neco' ) }
							value={
								( look.divider.position ?? 'bottom' ) as any
							}
							options={ [
								{
									value: 'bottom',
									label: __( '下', 'wp-neco' ),
								},
								{ value: 'top', label: __( '上', 'wp-neco' ) },
								{
									value: 'both',
									label: __( '上下', 'wp-neco' ),
								},
							] }
							onChange={ ( position: string ) =>
								onChange(
									setStatic( fx, {
										divider: { ...look.divider, position },
									} )
								)
							}
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '高さ（px）', 'wp-neco' ) }
							value={ look.divider.height ?? 60 }
							min={ 10 }
							max={ 300 }
							onChange={ ( height?: number ) =>
								onChange(
									setStatic( fx, {
										divider: { ...look.divider, height },
									} )
								)
							}
						/>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( '左右を反転', 'wp-neco' ) }
							checked={ Boolean( look.divider.flip ) }
							onChange={ ( flip: boolean ) =>
								onChange(
									setStatic( fx, {
										divider: { ...look.divider, flip },
									} )
								)
							}
						/>
						<p className="components-base-control__help">
							{ __(
								'境界の色は、隣のセクションの背景色に合わせてください。',
								'wp-neco'
							) }
						</p>
						<ColorPalette
							colors={ palette ?? [] }
							value={ look.divider.color }
							onChange={ ( color?: string ) =>
								onChange(
									setStatic( fx, {
										divider: { ...look.divider, color },
									} )
								)
							}
						/>
					</>
				) }
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'グラデーションを重ねる', 'wp-neco' ) }
					checked={ Boolean( look.overlay ) }
					onChange={ ( on: boolean ) =>
						onChange(
							setStatic( fx, {
								overlay: on
									? {
											gradient:
												gradients?.[ 0 ]?.gradient ??
												'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.6) 100%)',
											opacity: 0.6,
									  }
									: undefined,
							} )
						)
					}
				/>
				{ look.overlay && (
					<>
						<GradientPicker
							value={ look.overlay.gradient ?? null }
							gradients={ gradients ?? [] }
							onChange={ ( gradient?: string ) =>
								onChange(
									setStatic( fx, {
										overlay: {
											...look.overlay,
											gradient: gradient ?? undefined,
										},
									} )
								)
							}
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '濃さ', 'wp-neco' ) }
							value={ look.overlay.opacity ?? 0.6 }
							min={ 0 }
							max={ 1 }
							step={ 0.05 }
							onChange={ ( opacity?: number ) =>
								onChange(
									setStatic( fx, {
										overlay: {
											...look.overlay,
											opacity: opacity ?? 0.6,
										},
									} )
								)
							}
						/>
					</>
				) }
			</div>
		</>
	);
}
