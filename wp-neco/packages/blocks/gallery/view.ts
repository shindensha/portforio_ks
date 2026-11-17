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
		/** 横スライド: scroll by one page. */
		scroll() {
			const button = getElement().ref as HTMLElement | null;
			const list = button
				?.closest( '.wp-block-neco-gallery' )
				?.querySelector< HTMLElement >( '.neco-gallery__list' );
			const dir = button?.classList.contains( 'neco-gallery__prev' )
				? -1
				: 1;
			if ( ! list ) {
				return;
			}
			// One page: the shown images move out exactly (the slides snap).
			const gap = parseFloat( getComputedStyle( list ).columnGap ) || 0;
			list.scrollBy( {
				left: dir * ( list.clientWidth + gap ),
				behavior: window.matchMedia(
					'(prefers-reduced-motion: reduce)'
				).matches
					? 'auto'
					: 'smooth',
			} );
		},
	},
	callbacks: {
		init() {
			getContext< { ready: boolean } >().ready = true;
		},
	},
} );
