/**
 * Motion panel section "Special" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import {
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { effectsFor, getItem, setItem, SPECIAL } from '../fx';
import { useSectionHelpers, type SectionProps } from './shared';

export function SpecialSection(
	props: SectionProps & {
		/** Only the special effects of one kind (design bar tabs "スクロール" / "文字"). */
		only?: 'scroll' | 'text';
	}
) {
	const { blockName, fx, onChange, only } = props;
	const { update } = useSectionHelpers( props );
	const special = getItem( fx, 'special' );
	const kinds = SPECIAL.filter(
		( id ) => ! only || id.startsWith( `${ only }.` )
	);

	return (
		<>
			{ effectsFor( '', blockName ).some( ( e ) =>
				kinds.includes( e.id )
			) && (
				<div className="neco-motion-panel__section">
					<h3 className="neco-motion-panel__heading">
						{ __( '特別な動き', 'wp-neco' ) }
					</h3>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '種類', 'wp-neco' ) }
						value={ special?.effect ?? '' }
						options={ [
							{ value: '', label: __( 'なし', 'wp-neco' ) },
							...effectsFor( '', blockName )
								.filter( ( e ) => kinds.includes( e.id ) )
								.map( ( e ) => ( {
									value: e.id,
									label: e.label,
								} ) ),
						] }
						onChange={ ( value: string ) =>
							onChange(
								setItem(
									fx,
									'special',
									value
										? {
												effect: value,
												trigger: value.startsWith(
													'scroll.'
												)
													? 'scroll'
													: 'inview',
												params: {},
										  }
										: null
								)
							)
						}
					/>
					{ special?.effect === 'svg.line-draw' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '描くタイミング', 'wp-neco' ) }
								value={ special.params?.mode ?? 'inview' }
								options={ [
									{
										value: 'inview',
										label: __(
											'見えたときに描く',
											'wp-neco'
										),
									},
									{
										value: 'scroll',
										label: __(
											'スクロールに合わせて描く',
											'wp-neco'
										),
									},
								] }
								onChange={ ( mode: string ) =>
									update( 'special', special, { mode } )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '描く時間（ミリ秒）', 'wp-neco' ) }
								value={ special.params?.duration }
								initialPosition={ 1800 }
								min={ 200 }
								max={ 8000 }
								step={ 100 }
								allowReset
								onChange={ ( duration?: number ) =>
									update( 'special', special, { duration } )
								}
							/>
							<p className="components-base-control__help">
								{ __(
									'中の SVG（図形ブロック・カスタム HTML など）の線を描くように表示します。',
									'wp-neco'
								) }
							</p>
						</>
					) }
					{ special?.effect === 'text.marquee' && (
						<>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '速さ（px／秒）', 'wp-neco' ) }
								value={ special.params?.speed }
								initialPosition={ 80 }
								min={ 5 }
								max={ 600 }
								allowReset
								onChange={ ( speed?: number ) =>
									update( 'special', special, { speed } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '流れる向き', 'wp-neco' ) }
								value={ special.params?.direction ?? 'left' }
								options={ [
									{
										value: 'left',
										label: __( '左へ', 'wp-neco' ),
									},
									{
										value: 'right',
										label: __( '右へ', 'wp-neco' ),
									},
								] }
								onChange={ ( direction: string ) =>
									update( 'special', special, { direction } )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'マウスを重ねると止める',
									'wp-neco'
								) }
								checked={ Boolean(
									special.params?.pauseOnHover
								) }
								onChange={ ( pauseOnHover: boolean ) =>
									update( 'special', special, {
										pauseOnHover,
									} )
								}
							/>
						</>
					) }
					{ special?.effect === 'scroll.video' && (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'再生に使うスクロールの長さ（画面の高さの %）',
								'wp-neco'
							) }
							value={ special.params?.length }
							initialPosition={ 200 }
							min={ 100 }
							max={ 1000 }
							step={ 50 }
							allowReset
							onChange={ ( length?: number ) =>
								update( 'special', special, { length } )
							}
						/>
					) }
					{ special?.effect === 'scroll.horizontal' && (
						<>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'カード1枚の幅（PC・px、0 は中身のまま）',
									'wp-neco'
								) }
								help={ __(
									'中のブロック（カード）を同じ幅にそろえて横に並べます。',
									'wp-neco'
								) }
								value={ special.params?.width ?? 0 }
								min={ 0 }
								max={ 1200 }
								step={ 10 }
								allowReset
								resetFallbackValue={ 0 }
								onChange={ ( width?: number ) =>
									update( 'special', special, {
										width: width ?? 0,
									} )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'カード1枚の幅（スマホ・画面の %）',
									'wp-neco'
								) }
								value={ special.params?.widthMobile ?? 80 }
								min={ 40 }
								max={ 100 }
								step={ 5 }
								onChange={ ( widthMobile?: number ) =>
									update( 'special', special, {
										widthMobile: widthMobile ?? 80,
									} )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'スマホでもスクロールで横に流す',
									'wp-neco'
								) }
								help={ __(
									'オフのとき、スマホでは指で横にスワイプして見るカードの列になります。',
									'wp-neco'
								) }
								checked={ Boolean( special.params?.mobile ) }
								onChange={ ( mobile: boolean ) =>
									update( 'special', special, { mobile } )
								}
							/>
						</>
					) }
				</div>
			) }
		</>
	);
}
