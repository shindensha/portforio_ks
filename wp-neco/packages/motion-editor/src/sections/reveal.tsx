/**
 * Motion panel section "Reveal" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	ComboboxControl,
	RangeControl,
	SelectControl,
} from '@wordpress/components';
import { data, effectById, getItem, setItem } from '../fx';
import { previewReveal } from '../preview';
import {
	numberOr,
	effectOptions,
	useSectionHelpers,
	type SectionProps,
} from './shared';
import { GalleryButton } from '../gallery';

export function RevealSection( props: SectionProps ) {
	const { clientId, blockName, fx, onChange } = props;
	const { update, mobileToggle } = useSectionHelpers( props );
	const reveal = getItem( fx, 'reveal' );
	const canSplit = data.splitBlocks.includes( blockName );
	const revealDef = reveal ? effectById( reveal.effect ) : undefined;
	const revealSplitFixed = revealDef?.flags.some( ( flag ) =>
		flag.startsWith( 'split:' )
	);
	const revealChildren = revealDef?.flags.includes( 'split:children' );

	return (
		<>
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( '登場', 'wp-neco' ) }
				</h3>
				<GalleryButton
					kind="reveal"
					clientId={ props.clientId }
					blockName={ props.blockName }
					fx={ props.fx }
					onChange={ props.onChange }
				/>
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
		</>
	);
}
