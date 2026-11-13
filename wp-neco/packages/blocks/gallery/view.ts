/**
 * Gallery lightbox (Interactivity API): the directives are added at render time by
 * WPNeco\Modules\Blocks\Interactive. A link opens the clicked image in a dialog with
 * previous / next; Ctrl / ⌘ / Shift-click still opens the file.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';
import { openLightbox } from '../shared/lightbox';

store( 'neco/gallery', {
	actions: {
		open( event: MouseEvent ) {
			if ( event.metaKey || event.ctrlKey || event.shiftKey ) {
				return;
			}
			const { ref } = getElement();
			const gallery = ref?.closest< HTMLElement >(
				'.wp-block-neco-gallery'
			);
			if ( ! gallery || ! ref ) {
				return;
			}
			event.preventDefault();
			const links = Array.from(
				gallery.querySelectorAll< HTMLAnchorElement >(
					'.neco-gallery__link'
				)
			);
			const items = links.map( ( link ) => ( {
				src: link.href,
				alt: link.querySelector( 'img' )?.alt || '',
				caption:
					link.parentElement?.querySelector( 'figcaption' )
						?.textContent || '',
			} ) );
			const { index } = getContext< { index: number } >();
			openLightbox( items, index, ref as HTMLElement );
		},
	},
	callbacks: {
		init() {
			getContext< { ready: boolean } >().ready = true;
		},
	},
} );
