/**
 * Text options for the "文字" tab of the effect gallery (design S1 / E2): how the entrance
 * splits the text, number count-up and the always-scrolling text. The same attributes as the
 * sidebar sections are written.
 */
import { __ } from '@wordpress/i18n';
import { SelectControl, ToggleControl } from '@wordpress/components';
import { data, effectById, effectsFor, getItem, setItem } from '../fx';
import { useSectionHelpers, type SectionProps } from './shared';
import { SpecialSection } from './special';

export function TextSection( props: SectionProps ) {
	const { blockName, fx, onChange } = props;
	const { update } = useSectionHelpers( props );
	const reveal = getItem( fx, 'reveal' );
	const def = reveal ? effectById( reveal.effect ) : undefined;
	const splitFixed = def?.flags.some( ( flag ) =>
		flag.startsWith( 'split:' )
	);
	const canSplit = data.splitBlocks.includes( blockName );
	const canCount = effectsFor( 'text.count-up', blockName ).length > 0;

	return (
		<div className="neco-motion-panel__section">
			{ canSplit && reveal && ! splitFixed && (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '登場するときの文字の分け方', 'wp-neco' ) }
					help={ __(
						'リンクを含む文章は分けずに全体を動かします。',
						'wp-neco'
					) }
					value={ reveal.params?.split ?? 'none' }
					options={ [
						{
							value: 'none',
							label: __( '全体をまとめて', 'wp-neco' ),
						},
						{ value: 'chars', label: __( '1文字ずつ', 'wp-neco' ) },
						{ value: 'words', label: __( '単語ごと', 'wp-neco' ) },
					] }
					onChange={ ( split: string ) =>
						update( 'reveal', reveal, { split } )
					}
				/>
			) }
			{ canSplit && ! reveal && (
				<p className="components-base-control__help">
					{ __(
						'上の一覧から登場の動きを選ぶと、1文字ずつ・単語ごとに動かせます。',
						'wp-neco'
					) }
				</p>
			) }
			{ canCount && (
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
			<SpecialSection { ...props } only="text" />
		</div>
	);
}
