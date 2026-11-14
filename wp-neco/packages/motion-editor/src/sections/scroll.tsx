/**
 * Motion panel section "Scroll" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import {
	Notice,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { effectsFor, getItem, setItem } from '../fx';
import { useSectionHelpers, type SectionProps } from './shared';

export function ScrollSection( props: SectionProps ) {
	const { clientId, blockName, fx, onChange } = props;
	// Sticky keeps a block on screen only while its parent is still in view, so a block that
	// is alone in its parent (or the last one there) has no room to stay.
	const room = useSelect(
		( select: any ) => {
			const editor = select( 'core/block-editor' );
			const parent = editor.getBlockRootClientId( clientId );
			if ( ! parent ) {
				return 'ok';
			}
			const siblings: string[] = editor.getBlockOrder( parent );
			if ( siblings.length <= 1 ) {
				return 'alone';
			}
			return siblings[ siblings.length - 1 ] === clientId ? 'last' : 'ok';
		},
		[ clientId ]
	);
	const { update, mobileToggle } = useSectionHelpers( props );
	const parallax = getItem( fx, 'parallax' );
	const bgParallax = getItem( fx, 'bgParallax' );
	const sticky = getItem( fx, 'sticky' );
	const isCover = blockName === 'core/cover';

	return (
		<>
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( 'スクロールに合わせて', 'wp-neco' ) }
				</h3>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'パララックス', 'wp-neco' ) }
					help={ __(
						'プラスはページより速く、マイナスはゆっくり動きます。',
						'wp-neco'
					) }
					checked={ parallax?.effect === 'scroll.parallax' }
					onChange={ ( on: boolean ) =>
						onChange(
							setItem(
								fx,
								'parallax',
								on
									? {
											effect: 'scroll.parallax',
											trigger: 'scroll',
											params: { y: 40 },
									  }
									: null
							)
						)
					}
				/>
				{ effectsFor( 'scroll.zoom', blockName ).length > 0 && (
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'スクロールで拡大（ズーム）', 'wp-neco' ) }
						help={ __(
							'パララックスと同時には使えません（切り替わります）。',
							'wp-neco'
						) }
						checked={ parallax?.effect === 'scroll.zoom' }
						onChange={ ( on: boolean ) =>
							onChange(
								setItem(
									fx,
									'parallax',
									on
										? {
												effect: 'scroll.zoom',
												trigger: 'scroll',
												params: { to: 1.2 },
										  }
										: null
								)
							)
						}
					/>
				) }
				{ parallax?.effect === 'scroll.zoom' && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '通り過ぎるまでの拡大率', 'wp-neco' ) }
						value={ parallax.params?.to ?? 1.2 }
						min={ 0.5 }
						max={ 3 }
						step={ 0.05 }
						onChange={ ( to?: number ) =>
							update( 'parallax', parallax, { to: to ?? 1.2 } )
						}
					/>
				) }
				{ parallax && (
					<>
						{ (
							[
								[
									'y',
									__( '縦の移動量（px）', 'wp-neco' ),
									-400,
									400,
									1,
								],
								[
									'x',
									__( '横の移動量（px）', 'wp-neco' ),
									-400,
									400,
									1,
								],
								[
									'rotate',
									__( '回転（度）', 'wp-neco' ),
									-360,
									360,
									1,
								],
								[
									'scale',
									__( '拡大縮小（%）', 'wp-neco' ),
									-90,
									200,
									1,
								],
							] as Array<
								[ string, string, number, number, number ]
							>
						 ).map( ( [ key, label, min, max, step ] ) => (
							<RangeControl
								key={ key }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ label }
								value={ parallax.params?.[ key ] ?? 0 }
								min={ min }
								max={ max }
								step={ step }
								onChange={ ( value?: number ) =>
									update( 'parallax', parallax, {
										[ key ]: value ?? 0,
									} )
								}
							/>
						) ) }
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '透明度の変化', 'wp-neco' ) }
							value={ parallax.params?.opacity ?? 'none' }
							options={ [
								{
									value: 'none',
									label: __( 'なし', 'wp-neco' ),
								},
								{
									value: 'in',
									label: __( '入るときに現れる', 'wp-neco' ),
								},
								{
									value: 'out',
									label: __( '出るときに消える', 'wp-neco' ),
								},
								{
									value: 'inout',
									label: __( '両方', 'wp-neco' ),
								},
							] }
							onChange={ ( opacity: string ) =>
								update( 'parallax', parallax, { opacity } )
							}
						/>
						{ mobileToggle( 'parallax' ) }
					</>
				) }
				{ isCover && (
					<>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'背景画像をゆっくり動かす',
								'wp-neco'
							) }
							checked={ Boolean( bgParallax ) }
							onChange={ ( on: boolean ) =>
								onChange(
									setItem(
										fx,
										'bgParallax',
										on
											? {
													effect: 'scroll.bg-parallax',
													trigger: 'scroll',
													params: { strength: 25 },
											  }
											: null
									)
								)
							}
						/>
						{ bgParallax && (
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '動きの強さ', 'wp-neco' ) }
								value={ bgParallax.params?.strength ?? 25 }
								min={ 0 }
								max={ 100 }
								onChange={ ( strength?: number ) =>
									update( 'bgParallax', bgParallax, {
										strength: strength ?? 25,
									} )
								}
							/>
						) }
					</>
				) }
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'スクロールしても画面に留める（スティッキー）',
						'wp-neco'
					) }
					help={ __(
						'外側のブロック（セクションなど）の中で、その終わりまで画面の上に留まります。ページ全体で留めたいときは、いちばん外側のブロックに付けてください。',
						'wp-neco'
					) }
					checked={ Boolean( sticky ) }
					onChange={ ( on: boolean ) =>
						onChange(
							setItem(
								fx,
								'sticky',
								on
									? {
											effect: 'scroll.sticky',
											trigger: 'scroll',
											params: {},
									  }
									: null
							)
						)
					}
				/>
				{ sticky && room !== 'ok' && (
					<Notice status="warning" isDismissible={ false }>
						{ room === 'alone'
							? __(
									'このブロックは外側のブロックの中に1つだけなので、留まる余地がありません。外側のブロックに付けるか、後ろに内容を追加してください。',
									'wp-neco'
							  )
							: __(
									'このブロックは外側のブロックの最後にあるため、ほとんど留まりません。前のほうへ移すか、外側のブロックに付けてください。',
									'wp-neco'
							  ) }
					</Notice>
				) }
				{ sticky && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '上からの位置（px）', 'wp-neco' ) }
						value={
							sticky.params?.offset
								? parseFloat( sticky.params.offset )
								: 0
						}
						min={ 0 }
						max={ 400 }
						onChange={ ( value?: number ) =>
							update( 'sticky', sticky, {
								offset: `${ value ?? 0 }px`,
							} )
						}
					/>
				) }
			</div>
		</>
	);
}
