/**
 * Click-to-load facade: the provider is contacted only after the visitor clicks.
 * - Videos (YouTube / Vimeo): an iframe is built from data-neco-embed-src.
 * - Other oEmbed providers: the markup stored at edit time sits in an inert <template>
 *   next to the link and is inserted on click.
 * Without JavaScript the facade is a normal link to the original page.
 */

const SELECTOR =
	'a.neco-embed__facade[data-neco-embed-src], a.neco-embed__facade[data-neco-embed-template]';

function activateTemplate( link: HTMLAnchorElement ): void {
	const template = link.nextElementSibling;
	if ( ! ( template instanceof HTMLTemplateElement ) ) {
		return; // Keep the link: it still opens the original page.
	}
	const box = document.createElement( 'div' );
	box.className = 'neco-embed__oembed';
	box.appendChild( template.content.cloneNode( true ) );
	const frame = box.querySelector< HTMLElement >( 'iframe' );
	if ( frame && ! frame.title ) {
		frame.title = link.dataset.necoEmbedTitle || '';
	}
	template.remove();
	link.replaceWith( box );
	( frame || box ).setAttribute( 'tabindex', frame ? '0' : '-1' );
	( frame || box ).focus();
}

function activate( link: HTMLAnchorElement ): void {
	if ( link.dataset.necoEmbedTemplate ) {
		activateTemplate( link );
		return;
	}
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
	 )?.closest?.< HTMLAnchorElement >( SELECTOR );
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
	 )?.closest?.< HTMLAnchorElement >( SELECTOR );
	if ( link && event.key === ' ' ) {
		event.preventDefault();
		activate( link );
	}
} );
