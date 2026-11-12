/**
 * "サイドバーで詳しく" (design S1 / E1): open the block settings sidebar at the panel that
 * holds the detailed controls of a design bar tool and flash it, so the eye finds it.
 *
 * Panels are found by their class (independent of the interface language). The block
 * inspector shows its panels on tabs ("設定" / "スタイル"); when the panel is not on the
 * shown tab, the other tabs are tried. A closed panel is opened.
 */
import { dispatch, select } from '@wordpress/data';
import { flash } from '../data';

export function openBlockSettings(): void {
	try {
		if ( select( 'core/edit-post' ) ) {
			( dispatch( 'core/edit-post' ) as any ).openGeneralSidebar(
				'edit-post/block'
			);
			return;
		}
	} catch {
		// Not the post editor.
	}
	try {
		if ( select( 'core/edit-site' ) ) {
			( dispatch( 'core/edit-site' ) as any ).openGeneralSidebar(
				'edit-site/block-inspector'
			);
		}
	} catch {
		// Neither editor: nothing to open.
	}
}

function sidebar(): HTMLElement | null {
	return document.querySelector< HTMLElement >(
		'.block-editor-block-inspector'
	);
}

function find( selectors: string[] ): HTMLElement | null {
	const root = sidebar();
	if ( ! root ) {
		return null;
	}
	for ( const selector of selectors ) {
		const found = root.querySelector< HTMLElement >( selector );
		if ( found ) {
			return found;
		}
	}
	return null;
}

function wait( ms: number ): Promise< void > {
	return new Promise( ( resolve ) => window.setTimeout( resolve, ms ) );
}

/**
 * Open the sidebar and highlight the first panel matching one of the selectors.
 *
 * @param selectors CSS selectors of the panel, most specific first.
 */
export async function revealInSidebar( selectors: string[] ): Promise< void > {
	openBlockSettings();
	let panel: HTMLElement | null = null;
	for ( let i = 0; i < 10 && ! sidebar(); i++ ) {
		await wait( 60 );
	}
	panel = find( selectors );
	if ( ! panel ) {
		const tabs = Array.from(
			sidebar()?.querySelectorAll< HTMLElement >( '[role="tab"]' ) || []
		);
		for ( const tab of tabs ) {
			if ( tab.getAttribute( 'aria-selected' ) === 'true' ) {
				continue;
			}
			tab.click();
			await wait( 80 );
			panel = find( selectors );
			if ( panel ) {
				break;
			}
		}
	}
	if ( ! panel ) {
		return;
	}
	const body = panel.matches( '.components-panel__body' )
		? panel
		: panel.closest< HTMLElement >( '.components-panel__body' );
	if ( body && ! body.classList.contains( 'is-opened' ) ) {
		body
			.querySelector< HTMLElement >( '.components-panel__body-toggle' )
			?.click();
		await wait( 80 );
	}
	flash( panel );
}
