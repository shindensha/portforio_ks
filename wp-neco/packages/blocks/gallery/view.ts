/**
 * Gallery lightbox: opens the clicked image in a dialog with previous / next.
 */
import { openLightbox } from '../shared/lightbox';

document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-gallery.has-lightbox' )
	.forEach( ( gallery ) => {
		const links = Array.from(
			gallery.querySelectorAll< HTMLAnchorElement >(
				'.neco-gallery__link'
			)
		);
		const items = links.map( ( link ) => {
			const img = link.querySelector( 'img' );
			return {
				src: link.href,
				alt: img?.alt || '',
				caption:
					link.parentElement?.querySelector( 'figcaption' )
						?.textContent || '',
			};
		} );
		links.forEach( ( link, index ) =>
			link.addEventListener( 'click', ( event ) => {
				if ( event.metaKey || event.ctrlKey || event.shiftKey ) {
					return;
				}
				event.preventDefault();
				openLightbox( items, index, link );
			} )
		);
	} );
