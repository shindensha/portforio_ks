/**
 * WP-NECO タブ: switching tabs (click, ← → Home End), opening the tab that holds what the
 * browser's find in page found (`beforematch`), and opening the tab named in the URL (#id of
 * the panel or of something inside it).
 */

function setup( root: HTMLElement ) {
	const tabs = Array.from(
		root.querySelectorAll< HTMLButtonElement >(
			':scope > .neco-tabs__list > [role="tab"]'
		)
	);
	const panels = tabs.map( ( tab ) =>
		document.getElementById( tab.getAttribute( 'aria-controls' ) || '' )
	);

	const select = ( index: number, focus: boolean ) => {
		tabs.forEach( ( tab, i ) => {
			const on = i === index;
			tab.setAttribute( 'aria-selected', on ? 'true' : 'false' );
			tab.tabIndex = on ? 0 : -1;
			const panel = panels[ i ];
			if ( ! panel ) {
				return;
			}
			if ( on ) {
				panel.removeAttribute( 'hidden' );
			} else {
				panel.setAttribute( 'hidden', 'until-found' );
			}
		} );
		if ( focus ) {
			tabs[ index ]?.focus();
		}
	};

	tabs.forEach( ( tab, i ) => {
		tab.addEventListener( 'click', () => select( i, false ) );
		tab.addEventListener( 'keydown', ( event: KeyboardEvent ) => {
			const last = tabs.length - 1;
			const next: Record< string, number > = {
				ArrowRight: i === last ? 0 : i + 1,
				ArrowLeft: i === 0 ? last : i - 1,
				Home: 0,
				End: last,
			};
			if ( event.key in next ) {
				event.preventDefault();
				select( next[ event.key ], true );
			}
		} );
	} );

	panels.forEach( ( panel, i ) => {
		panel?.addEventListener( 'beforematch', () => select( i, false ) );
	} );

	const fromHash = () => {
		const id = decodeURIComponent( window.location.hash.slice( 1 ) );
		const target = id ? document.getElementById( id ) : null;
		if ( ! target ) {
			return;
		}
		const index = panels.findIndex(
			( panel ) =>
				panel && ( panel === target || panel.contains( target ) )
		);
		if ( index >= 0 ) {
			select( index, false );
			target.scrollIntoView();
		}
	};
	fromHash();
	window.addEventListener( 'hashchange', fromHash );
}

document.querySelectorAll< HTMLElement >( '[data-neco-tabs]' ).forEach( setup );
export {};
