/**
 * Motion shortcuts for the cover-type blocks: entrance, background parallax and blur reveal.
 * They write the necoFx attribute, which the Motion module renders.
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	Notice,
	PanelBody,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { getFx, motionActive, setFx } from './fx';

export function MotionPanel( {
	attributes,
	setAttributes,
	blurReveal = true,
}: any ) {
	const clientId = useSelect(
		( s: any ) => s( 'core/block-editor' ).getSelectedBlockClientId(),
		[]
	);
	if ( ! motionActive() ) {
		return (
			<PanelBody title={ __( '動き', 'wp-neco' ) } initialOpen={ false }>
				<Notice status="info" isDismissible={ false }>
					{ __(
						'動きを使うには、WP-NECO の設定で「モーション」モジュールを有効にしてください。',
						'wp-neco'
					) }
				</Notice>
			</PanelBody>
		);
	}
	const fx = attributes.necoFx;
	const write = ( slot: string, item: any ) =>
		setAttributes( { necoFx: setFx( fx, slot, item ) } );
	const reveal = getFx( fx, 'rv' );
	const bg = getFx( fx, 'bg' );
	const hover = getFx( fx, 'hv' );
	const scroll = getFx( fx, 'sr' );
	const entrance = reveal?.effect ?? '';
	return (
		<PanelBody title={ __( '動き', 'wp-neco' ) } initialOpen={ false }>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '登場アニメーション', 'wp-neco' ) }
				value={
					[
						'',
						'cover.side-in',
						'reveal.fade-up',
						'text.typing',
					].includes( entrance )
						? entrance
						: 'other'
				}
				options={ [
					{ value: '', label: __( 'なし', 'wp-neco' ) },
					{
						value: 'cover.side-in',
						label: __( '画像と文字が左右から現れる', 'wp-neco' ),
					},
					{
						value: 'reveal.fade-up',
						label: __( 'フェードアップ', 'wp-neco' ),
					},
					{
						value: 'text.typing',
						label: __( 'メインテキストをタイピング', 'wp-neco' ),
					},
					...( [
						'',
						'cover.side-in',
						'reveal.fade-up',
						'text.typing',
					].includes( entrance )
						? []
						: [
								{
									value: 'other',
									label: __(
										'「エフェクト」パネルで設定',
										'wp-neco'
									),
									disabled: true,
								},
						  ] ),
				] }
				onChange={ ( effect: string ) =>
					write(
						'rv',
						effect
							? {
									effect,
									trigger: reveal?.trigger ?? 'inview',
									params: {},
							  }
							: null
					)
				}
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( '背景画像のパララックス', 'wp-neco' ) }
				checked={ !! bg }
				onChange={ ( on: boolean ) =>
					write(
						'bg',
						on
							? {
									effect: 'scroll.bg-parallax',
									params: { strength: 25 },
							  }
							: null
					)
				}
			/>
			{ bg && (
				<Button
					variant="secondary"
					onClick={ () =>
						window.dispatchEvent(
							new window.CustomEvent( 'neco:preview-bg', {
								detail: {
									clientId,
									strength: Number(
										bg.params?.strength ?? 25
									),
								},
							} )
						)
					}
				>
					{ __( '背景パララックスを再生', 'wp-neco' ) }
				</Button>
			) }
			{ bg && (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '動きの強さ', 'wp-neco' ) }
					value={ Number( bg.params?.strength ?? 25 ) }
					min={ 0 }
					max={ 100 }
					onChange={ ( strength?: number ) =>
						write( 'bg', {
							effect: 'scroll.bg-parallax',
							params: { strength: strength ?? 25 },
						} )
					}
				/>
			) }
			{ blurReveal && (
				<>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'ホバーで背景をぼかして文字を表示',
							'wp-neco'
						) }
						help={ __(
							'スマホなどタッチ操作の端末では常に文字を表示します。',
							'wp-neco'
						) }
						checked={ hover?.effect === 'hover.blur-reveal' }
						onChange={ ( on: boolean ) =>
							write(
								'hv',
								on
									? {
											effect: 'hover.blur-reveal',
											trigger: 'hover',
											params: { blur: 10 },
									  }
									: null
							)
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'スクロールで背景をぼかして文字を表示',
							'wp-neco'
						) }
						checked={ !! scroll }
						onChange={ ( on: boolean ) =>
							write(
								'sr',
								on
									? {
											effect: 'scroll.blur-reveal',
											params: {
												blur: 10,
												start: 80,
												distance: 40,
											},
									  }
									: null
							)
						}
					/>
					{ scroll && (
						<>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'開始位置（画面の上から %）',
									'wp-neco'
								) }
								value={ Number( scroll.params?.start ?? 80 ) }
								min={ 0 }
								max={ 100 }
								onChange={ ( start?: number ) =>
									write( 'sr', {
										effect: 'scroll.blur-reveal',
										params: {
											...scroll.params,
											start: start ?? 80,
										},
									} )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'完了までの距離（画面の高さの %）',
									'wp-neco'
								) }
								value={ Number(
									scroll.params?.distance ?? 40
								) }
								min={ 5 }
								max={ 100 }
								onChange={ ( distance?: number ) =>
									write( 'sr', {
										effect: 'scroll.blur-reveal',
										params: {
											...scroll.params,
											distance: distance ?? 40,
										},
									} )
								}
							/>
						</>
					) }
				</>
			) }
		</PanelBody>
	);
}
