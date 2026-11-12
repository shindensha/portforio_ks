/**
 * Motion panel section "Click" (split from panel.tsx so the sidebar, the design bar and the
 * effect gallery share the same controls; design S1).
 */
import { __ } from '@wordpress/i18n';
import { SelectControl, ToggleControl } from '@wordpress/components';
import { effectsFor, getItem, setItem } from '../fx';
import { effectOptions, type SectionProps } from './shared';

export function ClickSection( props: SectionProps ) {
	const { blockName, fx, onChange } = props;

	return (
		<>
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
		</>
	);
}
