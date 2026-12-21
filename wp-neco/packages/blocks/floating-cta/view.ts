/**
 * 追従ボックス: shown once the page has been scrolled by `data-neco-show-after` px, hidden while
 * the footer is in view (`data-neco-hide-footer`), and gone after its close button is pressed
 * (for the rest of the visit in this tab when `data-neco-remember` names it). While hidden it
 * is `inert`, so keyboard and screen reader users do not land on it.
 */
const STORAGE = 'neco-fcta-closed:';

function remembered( key: string | null ): boolean {
	if ( ! key ) {
		return false;
	}
	try {
		return window.sessionStorage.getItem( STORAGE + key ) === '1';
	} catch {
		return false;
	}
}

function remember( key: string | null ): void {
	if ( ! key ) {
		return;
	}
	try {
		window.sessionStorage.setItem( STORAGE + key, '1' );
	} catch {
		// Storage blocked: closed for this page only.
	}
}

/**
 * The page footer: the last <footer> that is not inside a box (a box may sit in the footer).
 * @param box
 */
function footerOf( box: HTMLElement ): Element | null {
	const footers = Array.from( document.querySelectorAll( 'footer' ) ).filter(
		( f ) => ! box.contains( f )
	);
	return footers.length ? footers[ footers.length - 1 ] : null;
}

function setup( box: HTMLElement ): void {
	const key = box.dataset.necoRemember || null;
	if ( remembered( key ) ) {
		box.classList.add( 'is-closed' );
		box.setAttribute( 'inert', '' );
		return;
	}
	const after = Math.max( 0, Number( box.dataset.necoShowAfter ) || 0 );
	let footerSeen = false;
	let closed = false;

	const update = () => {
		const show = ! closed && window.scrollY >= after && ! footerSeen;
		box.classList.toggle( 'is-shown', show );
		if ( show ) {
			box.removeAttribute( 'inert' );
		} else {
			box.setAttribute( 'inert', '' );
		}
	};

	const footer = box.dataset.necoHideFooter ? footerOf( box ) : null;
	if ( footer && 'IntersectionObserver' in window ) {
		new IntersectionObserver( ( entries ) => {
			footerSeen = entries.some( ( e ) => e.isIntersecting );
			update();
		} ).observe( footer );
	}

	box.querySelector( '.neco-fcta__close' )?.addEventListener( 'click', () => {
		closed = true;
		remember( key );
		// Focus would be lost inside the hidden box: move it to the page.
		const active = box.ownerDocument.activeElement as HTMLElement | null;
		if ( active && box.contains( active ) ) {
			active.blur();
		}
		update();
		window.setTimeout( () => box.classList.add( 'is-closed' ), 350 );
	} );

	let ticking = false;
	window.addEventListener(
		'scroll',
		() => {
			if ( ticking ) {
				return;
			}
			ticking = true;
			window.requestAnimationFrame( () => {
				ticking = false;
				update();
			} );
		},
		{ passive: true }
	);
	update();
	// After the first state is drawn, so the box does not slide in on page load when it is
	// already due (e.g. reload in the middle of the page).
	window.requestAnimationFrame( () => box.classList.add( 'is-neco-ready' ) );
}

document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-floating-cta' )
	.forEach( setup );

export {};
