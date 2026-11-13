/**
 * Editor display mode (design S4 / E7): "かんたん" shows the WP-NECO design bar and the
 * basic settings; "詳細" shows everything. Kept per user (core/preferences, saved with the
 * user's other editor preferences); client editors start in "かんたん".
 *
 * "かんたん" hides — never removes — the controls listed in the roadmap's decision table
 * (2026-11-12). Values already set stay on the block and come back with "詳細":
 * - core settings turned off through `blockEditor.useSetting.before` (font family, letter
 *   spacing, text case and decoration, writing mode, minimum height, aspect ratio, sticky
 *   position, border style and width, duotone, element colours of links / headings /
 *   buttons, child sizing);
 * - the block's "高度な設定" (HTML anchor, extra CSS class, and WP-NECO's CSS inspector and
 *   block CSS) and the lock button, hidden by the class neco-ui-easy;
 * - WP-NECO's click / scroll / special effect sections and the timeline (they read the mode).
 */
import { addFilter } from '@wordpress/hooks';
import { dispatch, select, subscribe, useSelect } from '@wordpress/data';

export type UiMode = 'easy' | 'detail';

const SCOPE = 'neco';
const KEY = 'uiMode';

/** Settings switched off in "かんたん" (setting path → value meaning "not offered"). */
const EASY_OFF: Record< string, unknown > = {
	'typography.customFontFamily': false,
	'typography.fontFamilies': [],
	'typography.letterSpacing': false,
	'typography.textTransform': false,
	'typography.textDecoration': false,
	'typography.writingMode': false,
	'typography.fontStyle': false,
	'dimensions.minHeight': false,
	'dimensions.aspectRatio': false,
	'dimensions.aspectRatios': [],
	'position.sticky': false,
	'border.style': false,
	'border.width': false,
	'color.duotone': [],
	'color.customDuotone': false,
	'color.link': false,
	'color.heading': false,
	'color.button': false,
	'color.caption': false,
	'layout.allowSizingOnChildren': false,
	'layout.allowCustomContentAndWideSize': false,
};

function defaultMode(): UiMode {
	return ( window as any ).necoEditor?.defaultUiMode === 'easy'
		? 'easy'
		: 'detail';
}

export function getUiMode(): UiMode {
	const value = ( select( 'core/preferences' ) as any )?.get?.( SCOPE, KEY );
	return value === 'easy' || value === 'detail' ? value : defaultMode();
}

export function setUiMode( mode: UiMode ): void {
	( dispatch( 'core/preferences' ) as any )?.set?.( SCOPE, KEY, mode );
	// Settings are read through the block editor settings; touching them makes the
	// inspector read them again right away.
	( dispatch( 'core/block-editor' ) as any )?.updateSettings?.( {
		necoUiMode: mode,
	} );
}

export function useUiMode(): UiMode {
	return useSelect( () => getUiMode(), [] );
}

/** Start the mode handling once per page (several bundles import this file). */
export function startUiMode(): void {
	const w = window as any;
	if ( w.__necoUiMode ) {
		return;
	}
	w.__necoUiMode = true;
	addFilter(
		'blockEditor.useSetting.before',
		'neco/ui-mode',
		( value: unknown, path: string ) =>
			getUiMode() === 'easy' && path in EASY_OFF
				? EASY_OFF[ path ]
				: value
	);
	let last = '';
	subscribe( () => {
		const mode = getUiMode();
		if ( mode !== last ) {
			last = mode;
			document.body.classList.toggle( 'neco-ui-easy', mode === 'easy' );
		}
	} );
}
