/**
 * Header behaviour on public pages (script module, loaded only when a header uses it).
 * - is-neco-scrolled after the page moves a little (shrink, transparent → solid, shadow)
 * - is-neco-hidden while scrolling down (hide on scroll), removed when scrolling up
 * - --neco-header-offset on <html> = height of a sticky header, used for anchors and
 *   sticky effects so they are not hidden under the header
 */

const header = document.querySelector< HTMLElement >( '[data-neco-header]' );

if ( header ) {
	const modes = ( header.dataset.necoHeader ?? '' ).split( ' ' );
	const sticky = modes.includes( 'sticky' );
	const hideMode = modes
		.find( ( mode ) => mode.startsWith( 'hide-' ) )
		?.slice( 5 );
	const mobileQuery = window.matchMedia( '(max-width: 781px)' );
	let lastY = window.scrollY;
	let lastHeight = header.getBoundingClientRect().height;
	let ticking = false;

	const setOffset = () => {
		if ( sticky ) {
			document.documentElement.style.setProperty(
				'--neco-header-offset',
				`${ Math.round( header.getBoundingClientRect().height ) }px`
			);
		}
	};

	const update = () => {
		ticking = false;
		const y = window.scrollY;
		header.classList.toggle( 'is-neco-scrolled', y > 8 );
		const hideActive =
			hideMode === 'all' ||
			( hideMode === 'mobile' && mobileQuery.matches );
		const height = header.getBoundingClientRect().height;
		// When the header itself changes size (shrink), the browser's scroll anchoring moves the
		// page by the same amount. Remove that part so only the visitor's scrolling counts.
		const delta = y - lastY - ( height - lastHeight );
		lastHeight = height;
		if ( hideActive ) {
			if ( delta > 4 && y > height ) {
				header.classList.add( 'is-neco-hidden' );
			} else if ( delta < -4 || y <= height ) {
				header.classList.remove( 'is-neco-hidden' );
			}
		} else {
			header.classList.remove( 'is-neco-hidden' );
		}
		lastY = y;
	};

	const onScroll = () => {
		if ( ! ticking ) {
			ticking = true;
			// setTimeout instead of requestAnimationFrame: state must not depend on painting.
			window.setTimeout( update, 16 );
		}
	};

	window.addEventListener( 'scroll', onScroll, { passive: true } );
	window.addEventListener( 'resize', setOffset, { passive: true } );
	if ( 'ResizeObserver' in window ) {
		new ResizeObserver( setOffset ).observe( header );
	}
	setOffset();
	update();
}
