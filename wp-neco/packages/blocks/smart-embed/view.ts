/**
 * Click-to-load video facade: the provider is contacted only after the visitor clicks.
 * Without JavaScript the facade is a normal link to the original page.
 */

function activate( link: HTMLAnchorElement ): void {
	const src = link.dataset.necoEmbedSrc;
	if (
		! src ||
		! /^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com)\//.test(
			src
		)
	) {
		return;
	}
	const frame = document.createElement( 'div' );
	frame.className = 'neco-embed__frame';
	const iframe = document.createElement( 'iframe' );
	iframe.src = src;
	iframe.title = link.dataset.necoEmbedTitle || '';
	iframe.allow =
		'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen';
	iframe.referrerPolicy = 'strict-origin-when-cross-origin';
	iframe.allowFullscreen = true;
	frame.appendChild( iframe );
	link.replaceWith( frame );
	iframe.focus();
}

document.addEventListener( 'click', ( event ) => {
	const link = (
		event.target as Element | null
	 )?.closest?.< HTMLAnchorElement >(
		'a.neco-embed__facade[data-neco-embed-src]'
	);
	if (
		! link ||
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey
	) {
		return;
	}
	event.preventDefault();
	activate( link );
} );

// The facade behaves like a button for keyboard users too (Space).
document.addEventListener( 'keydown', ( event ) => {
	const link = (
		event.target as Element | null
	 )?.closest?.< HTMLAnchorElement >(
		'a.neco-embed__facade[data-neco-embed-src]'
	);
	if ( link && event.key === ' ' ) {
		event.preventDefault();
		activate( link );
	}
} );
