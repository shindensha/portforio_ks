/**
 * Inspector panel for block effects. Every control writes the necoFx attribute through the
 * helpers in fx.ts; validation happens again on the server when the block renders.
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	ColorPalette,
	ComboboxControl,
	GradientPicker,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	MediaUpload,
	MediaUploadCheck,
	useSettings,
} from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import {
	data,
	effectById,
	effectsFor,
	getItem,
	isMobileOff,
	setItem,
	setMobileOff,
	setStatic,
	type FxAttr,
	type FxItem,
	type Group,
} from './fx';
import { COLOR_HOVERS, SPECIAL } from './fx';
import { previewLoop, previewReveal } from './preview';

interface Props {
	clientId: string;
	blockName: string;
	fx: FxAttr | undefined;
	onChange: ( fx: FxAttr | undefined ) => void;
}

const FILTER_LABELS: Record< string, string > = {
	grayscale: 'モノクロ',
	sepia: 'セピア',
	vintage: 'ヴィンテージ',
	soft: 'ソフト',
	blur: 'ぼかし',
	bright: '明るく',
	dark: '暗く',
	contrast: 'コントラスト強',
	vivid: '鮮やか',
	muted: '落ち着いた色',
	cool: '寒色寄り',
	warm: '暖色寄り',
	invert: '反転',
};

const MASK_LABELS: Record< string, string > = {
	circle: '円',
	ellipse: '楕円',
	rounded: '角丸',
	arch: 'アーチ',
	pill: 'カプセル',
	triangle: '三角',
	diamond: 'ひし形',
	pentagon: '五角形',
	hexagon: '六角形',
	octagon: '八角形',
	star: '星',
	heart: 'ハート',
	blob: 'ゆるい丸',
	wave: '波',
	slant: '斜め',
};

const BLEND_LABELS: Record< string, string > = {
	normal: '通常',
	multiply: '乗算',
	screen: 'スクリーン',
	overlay: 'オーバーレイ',
	darken: '比較（暗）',
	lighten: '比較（明）',
	'color-dodge': '覆い焼き',
	'color-burn': '焼き込み',
	'soft-light': 'ソフトライト',
	'hard-light': 'ハードライト',
	difference: '差の絶対値',
	exclusion: '除外',
	luminosity: '輝度',
};

function effectOptions( prefix: string, blockName: string ) {
	return effectsFor( prefix, blockName ).map( ( effect ) => ( {
		value: effect.id,
		label: effect.category
			? `${ effect.label }（${ effect.category }）`
			: effect.label,
	} ) );
}

function numberOr( value: unknown, fallback: number ): number {
	return typeof value === 'number' && Number.isFinite( value )
		? value
		: fallback;
}

export function MotionPanel( { clientId, blockName, fx, onChange }: Props ) {
	const [ palette, gradients ] = useSettings(
		'color.palette',
		'color.gradients'
	) as [ any[] | undefined, any[] | undefined ];
	const [ loopPreview, setLoopPreview ] = useState( false );

	const reveal = getItem( fx, 'reveal' );
	const loop = getItem( fx, 'loop' );
	const parallax = getItem( fx, 'parallax' );
	const bgParallax = getItem( fx, 'bgParallax' );
	const sticky = getItem( fx, 'sticky' );
	const hover = getItem( fx, 'hover' );
	const special = getItem( fx, 'special' );
	const look = fx?.static || {};
	const canSplit = data.splitBlocks.includes( blockName );
	const isCover = blockName === 'core/cover';
	const hasAny = Boolean( fx );

	const update = (
		group: Group,
		item: FxItem | undefined,
		patch: Record< string, any >
	) => {
		if ( ! item ) {
			return;
		}
		onChange(
			setItem( fx, group, {
				...item,
				params: { ...( item.params || {} ), ...patch },
			} )
		);
	};

	const mobileToggle = ( group: Group ) => (
		<ToggleControl
			__nextHasNoMarginBottom
			label={ __( 'スマホでは使わない', 'wp-neco' ) }
			checked={ isMobileOff( fx, group ) }
			onChange={ ( off: boolean ) =>
				onChange( setMobileOff( fx, group, off ) )
			}
		/>
	);

	const revealDef = reveal ? effectById( reveal.effect ) : undefined;
	const revealSplitFixed = revealDef?.flags.some( ( flag ) =>
		flag.startsWith( 'split:' )
	);
	const revealChildren = revealDef?.flags.includes( 'split:children' );

	return (
		<PanelBody
			title={ __( '動き・エフェクト（WP-NECO）', 'wp-neco' ) }
			initialOpen={ hasAny }
			className="neco-motion-panel"
		>
			{ /* ---------- Entrance ---------- */ }
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( '登場', 'wp-neco' ) }
				</h3>
				<ComboboxControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '表示されるときの動き', 'wp-neco' ) }
					value={ reveal?.effect ?? '' }
					options={ [
						...effectOptions( 'heading.', blockName ),
						...effectOptions( 'cover.', blockName ),
						...effectOptions( 'reveal.', blockName ),
					] }
					onChange={ ( value?: string | null ) =>
						onChange(
							setItem(
								fx,
								'reveal',
								value
									? {
											effect: value,
											trigger:
												reveal?.trigger ?? 'inview',
											params: reveal?.params ?? {},
									  }
									: null
							)
						)
					}
				/>
				{ reveal && (
					<>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '開始のタイミング', 'wp-neco' ) }
							value={
								( reveal.trigger ?? 'inview' ) as
									| 'inview'
									| 'load'
							}
							options={ [
								{
									value: 'inview',
									label: __( '画面に入ったとき', 'wp-neco' ),
								},
								{
									value: 'load',
									label: __(
										'ページを開いたとき',
										'wp-neco'
									),
								},
							] }
							onChange={ ( trigger: string ) =>
								onChange(
									setItem( fx, 'reveal', {
										...reveal,
										trigger,
									} )
								)
							}
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '長さ（ミリ秒）', 'wp-neco' ) }
							value={
								reveal.timeline &&
								reveal.timeline.scope !== 'scene'
									? reveal.timeline.end -
									  reveal.timeline.start
									: reveal.params?.duration
							}
							initialPosition={ 800 }
							min={ 0 }
							max={ 5000 }
							step={ 50 }
							allowReset
							onChange={ ( duration?: number ) => {
								const tl = reveal.timeline;
								if ( tl && tl.scope !== 'scene' ) {
									// Same attribute as the timeline panel (two-way).
									onChange(
										setItem( fx, 'reveal', {
											...reveal,
											timeline: {
												...tl,
												end:
													tl.start +
													Math.max(
														50,
														duration ?? 800
													),
											},
										} )
									);
									return;
								}
								update( 'reveal', reveal, { duration } );
							} }
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'開始までの待ち時間（ミリ秒）',
								'wp-neco'
							) }
							value={
								reveal.timeline &&
								reveal.timeline.scope !== 'scene'
									? reveal.timeline.start
									: reveal.params?.delay
							}
							help={
								reveal.timeline
									? __(
											'タイムラインで管理しています。タイムラインの開始・長さと同じ値です。',
											'wp-neco'
									  )
									: undefined
							}
							initialPosition={ 0 }
							min={ 0 }
							max={ 5000 }
							step={ 50 }
							allowReset
							onChange={ ( delay?: number ) => {
								const tl = reveal.timeline;
								if ( tl && tl.scope !== 'scene' ) {
									const start = delay ?? 0;
									onChange(
										setItem( fx, 'reveal', {
											...reveal,
											timeline: {
												...tl,
												start,
												end:
													start +
													( tl.end - tl.start ),
												rel: 'none',
												ref: undefined,
											},
										} )
									);
									return;
								}
								update( 'reveal', reveal, { delay } );
							} }
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '移動の距離（px）', 'wp-neco' ) }
							value={
								reveal.params?.distance
									? parseFloat(
											String( reveal.params.distance )
									  )
									: undefined
							}
							initialPosition={ 24 }
							min={ 0 }
							max={ 300 }
							allowReset
							onChange={ ( value?: number ) =>
								update( 'reveal', reveal, {
									distance:
										typeof value === 'number'
											? `${ value }px`
											: undefined,
								} )
							}
						/>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'動きの変化（イージング）',
								'wp-neco'
							) }
							value={ reveal.params?.easing ?? '' }
							options={ [
								{ value: '', label: __( '標準', 'wp-neco' ) },
								...data.easings.map( ( easing ) => ( {
									value: easing.css,
									label: easing.label,
								} ) ),
							] }
							onChange={ ( easing: string ) =>
								update( 'reveal', reveal, {
									easing: easing || undefined,
								} )
							}
						/>
						{ canSplit && ! revealSplitFixed && (
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '文字の分け方', 'wp-neco' ) }
								help={ __(
									'リンクを含む文章は分けずに全体を動かします。',
									'wp-neco'
								) }
								value={ reveal.params?.split ?? 'none' }
								options={ [
									{
										value: 'none',
										label: __(
											'全体をまとめて',
											'wp-neco'
										),
									},
									{
										value: 'chars',
										label: __( '1文字ずつ', 'wp-neco' ),
									},
									{
										value: 'words',
										label: __( '単語ごと', 'wp-neco' ),
									},
								] }
								onChange={ ( split: string ) =>
									update( 'reveal', reveal, { split } )
								}
							/>
						) }
						{ revealChildren && (
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'順番に表示する間隔（ミリ秒）',
									'wp-neco'
								) }
								help={ __(
									'グループやカラムの中のブロックが、上から順に現れます。',
									'wp-neco'
								) }
								value={ reveal.params?.stagger }
								initialPosition={ 120 }
								min={ 0 }
								max={ 1000 }
								step={ 10 }
								allowReset
								onChange={ ( stagger?: number ) =>
									update( 'reveal', reveal, { stagger } )
								}
							/>
						) }
						{ canSplit &&
							! revealChildren &&
							( revealSplitFixed ||
								( reveal.params?.split &&
									reveal.params.split !== 'none' ) ) && (
								<RangeControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __(
										'1文字ごとの間隔（ミリ秒）',
										'wp-neco'
									) }
									value={ reveal.params?.stagger }
									initialPosition={
										revealSplitFixed ? 60 : 50
									}
									min={ 0 }
									max={ 500 }
									step={ 5 }
									allowReset
									onChange={ ( stagger?: number ) =>
										update( 'reveal', reveal, { stagger } )
									}
								/>
							) }
						{ mobileToggle( 'reveal' ) }
						<Button
							variant="secondary"
							size="compact"
							className="neco-motion-panel__play"
							onClick={ () =>
								previewReveal(
									clientId,
									numberOr( reveal.params?.duration, 800 ) +
										numberOr( reveal.params?.delay, 0 )
								)
							}
						>
							{ __( '動きを確認', 'wp-neco' ) }
						</Button>
					</>
				) }
			</div>

			{ /* ---------- Loop ---------- */ }
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( '表示中の動き', 'wp-neco' ) }
				</h3>
				<ComboboxControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'くり返す動き', 'wp-neco' ) }
					value={ loop?.effect ?? '' }
					options={ effectOptions( 'loop.', blockName ) }
					onChange={ ( value?: string | null ) =>
						onChange(
							setItem(
								fx,
								'loop',
								value
									? {
											effect: value,
											trigger: 'visible',
											params: loop?.params ?? {},
									  }
									: null
							)
						)
					}
				/>
				{ loop && (
					<>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '1回の長さ（ミリ秒）', 'wp-neco' ) }
							value={ loop.params?.duration }
							initialPosition={ numberOr(
								effectById( loop.effect )?.params?.duration
									?.default,
								3000
							) }
							min={ 200 }
							max={ 20000 }
							step={ 100 }
							allowReset
							onChange={ ( duration?: number ) =>
								update( 'loop', loop, { duration } )
							}
						/>
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '強さ', 'wp-neco' ) }
							value={ loop.params?.strength }
							initialPosition={ 1 }
							min={ 0 }
							max={ 3 }
							step={ 0.1 }
							allowReset
							onChange={ ( strength?: number ) =>
								update( 'loop', loop, { strength } )
							}
						/>
						{ mobileToggle( 'loop' ) }
						<Button
							variant="secondary"
							size="compact"
							className="neco-motion-panel__play"
							isPressed={ loopPreview }
							onClick={ () => {
								const next = ! loopPreview;
								setLoopPreview( next );
								previewLoop( clientId, next );
							} }
						>
							{ loopPreview
								? __( '確認を止める', 'wp-neco' )
								: __( '動きを確認', 'wp-neco' ) }
						</Button>
					</>
				) }
			</div>

			{ /* ---------- Hover ---------- */ }
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( 'マウスを重ねたとき', 'wp-neco' ) }
				</h3>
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

			{ /* ---------- Special (M3) ---------- */ }
			{ effectsFor( '', blockName ).some( ( e ) =>
				SPECIAL.includes( e.id )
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
								.filter( ( e ) => SPECIAL.includes( e.id ) )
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
												trigger:
													value.startsWith( 'scroll.' )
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
										label: __( '見えたときに描く', 'wp-neco' ),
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
									{ value: 'left', label: __( '左へ', 'wp-neco' ) },
									{ value: 'right', label: __( '右へ', 'wp-neco' ) },
								] }
								onChange={ ( direction: string ) =>
									update( 'special', special, { direction } )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __( 'マウスを重ねると止める', 'wp-neco' ) }
								checked={ Boolean( special.params?.pauseOnHover ) }
								onChange={ ( pauseOnHover: boolean ) =>
									update( 'special', special, { pauseOnHover } )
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
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( 'スマホでも横に流す', 'wp-neco' ) }
							checked={ Boolean( special.params?.mobile ) }
							onChange={ ( mobile: boolean ) =>
								update( 'special', special, { mobile } )
							}
						/>
					) }
				</div>
			) }

			{ /* ---------- Click ---------- */ }
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( 'クリックしたとき・数値', 'wp-neco' ) }
				</h3>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'クリックの動き', 'wp-neco' ) }
					value={ getItem( fx, 'click' )?.effect ?? '' }
					options={ [
						{ value: '', label: __( 'なし', 'wp-neco' ) },
						...effectOptions( 'click.', blockName ),
					] }
					onChange={ ( value: string ) =>
						onChange(
							setItem(
								fx,
								'click',
								value
									? {
											effect: value,
											trigger: 'click',
											params: {},
									  }
									: null
							)
						)
					}
				/>
				{ effectsFor( 'text.count-up', blockName ).length > 0 && (
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'数値をカウントアップ（表示されたとき）',
							'wp-neco'
						) }
						help={ __(
							'文中の数字が 0 から増えて表示されます。読み上げは最終的な数字です。',
							'wp-neco'
						) }
						checked={ Boolean( getItem( fx, 'count' ) ) }
						onChange={ ( on: boolean ) =>
							onChange(
								setItem(
									fx,
									'count',
									on
										? {
												effect: 'text.count-up',
												trigger: 'inview',
												params: {},
										  }
										: null
								)
							)
						}
					/>
				) }
			</div>

			{ /* ---------- Scroll ---------- */ }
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

			{ /* ---------- Look ---------- */ }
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
						{ value: 'stripes', label: __( 'ストライプ', 'wp-neco' ) },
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
							value={ ( look.divider.position ?? 'bottom' ) as any }
							options={ [
								{ value: 'bottom', label: __( '下', 'wp-neco' ) },
								{ value: 'top', label: __( '上', 'wp-neco' ) },
								{ value: 'both', label: __( '上下', 'wp-neco' ) },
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

			{ hasAny && (
				<Button
					variant="tertiary"
					isDestructive
					size="compact"
					onClick={ () => onChange( undefined ) }
				>
					{ __( 'このブロックのエフェクトをすべて外す', 'wp-neco' ) }
				</Button>
			) }
		</PanelBody>
	);
}
