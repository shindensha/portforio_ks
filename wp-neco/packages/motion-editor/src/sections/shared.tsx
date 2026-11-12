/**
 * Shared pieces of the motion panel sections.
 */
import { __ } from '@wordpress/i18n';
import { ToggleControl } from '@wordpress/components';
import {
	effectsFor,
	isMobileOff,
	setItem,
	setMobileOff,
	type FxAttr,
	type FxItem,
	type Group,
} from '../fx';

export interface SectionProps {
	clientId: string;
	blockName: string;
	fx: FxAttr | undefined;
	onChange: ( fx: FxAttr | undefined ) => void;
}

export const FILTER_LABELS: Record< string, string > = {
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

export const MASK_LABELS: Record< string, string > = {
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

export const BLEND_LABELS: Record< string, string > = {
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

export function effectOptions( prefix: string, blockName: string ) {
	return effectsFor( prefix, blockName ).map( ( effect ) => ( {
		value: effect.id,
		label: effect.category
			? `${ effect.label }（${ effect.category }）`
			: effect.label,
	} ) );
}

export function numberOr( value: unknown, fallback: number ): number {
	return typeof value === 'number' && Number.isFinite( value )
		? value
		: fallback;
}

/**
 * Parameter update and the "not on phones" switch, shared by every section.
 *
 * @param props Section props.
 */
export function useSectionHelpers( props: SectionProps ) {
	const { fx, onChange } = props;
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
	return { update, mobileToggle };
}
