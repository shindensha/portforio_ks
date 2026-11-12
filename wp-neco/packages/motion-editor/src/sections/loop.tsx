/**
 * Motion panel section "Loop" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import { Button, ComboboxControl, RangeControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { effectById, getItem, setItem } from '../fx';
import { previewLoop } from '../preview';
import {
	effectOptions,
	numberOr,
	useSectionHelpers,
	type SectionProps,
} from './shared';
import { GalleryButton } from '../gallery';

export function LoopSection( props: SectionProps ) {
	const { clientId, blockName, fx, onChange } = props;
	const { update, mobileToggle } = useSectionHelpers( props );
	const loop = getItem( fx, 'loop' );
	const [ loopPreview, setLoopPreview ] = useState( false );

	return (
		<>
			<div className="neco-motion-panel__section">
				<h3 className="neco-motion-panel__heading">
					{ __( '表示中の動き', 'wp-neco' ) }
				</h3>
				<GalleryButton
					kind="loop"
					clientId={ props.clientId }
					blockName={ props.blockName }
					fx={ props.fx }
					onChange={ props.onChange }
				/>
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
		</>
	);
}
