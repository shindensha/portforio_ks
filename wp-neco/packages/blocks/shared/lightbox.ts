/**
 * Accessible lightbox shared by the gallery (and image effects later): a modal <dialog> with
 * previous / next, Escape to close, focus returned to the opener. Arrow keys move between
 * images. Opens the full-size URL from data-neco-full.
 */
export interface LightboxItem {
	src: string;
	alt: string;
	caption: string;
}

let dialog: HTMLDialogElement | null = null;
let items: LightboxItem[] = [];
let index = 0;
let opener: HTMLElement | null = null;

function render(): void {
	if ( ! dialog ) {
		return;
	}
	const item = items[ index ];
	const img = dialog.querySelector( 'img' ) as HTMLImageElement;
	const caption = dialog.querySelector( 'figcaption' ) as HTMLElement;
	const count = dialog.querySelector(
		'.neco-lightbox__count'
	) as HTMLElement;
	img.src = item.src;
	img.alt = item.alt;
	caption.textContent = item.caption;
	caption.hidden = ! item.caption;
	count.textContent =
		items.length > 1 ? `${ index + 1 } / ${ items.length }` : '';
	dialog
		.querySelectorAll< HTMLButtonElement >( '.neco-lightbox__nav' )
		.forEach( ( button ) => ( button.hidden = items.length < 2 ) );
}

function build(): HTMLDialogElement {
	const el = document.createElement( 'dialog' );
	el.className = 'neco-lightbox';
	el.setAttribute( 'aria-label', '画像の拡大表示' );
	el.innerHTML =
		'<figure class="neco-lightbox__figure"><img alt=""><figcaption></figcaption></figure>' +
		'<p class="neco-lightbox__count" aria-live="polite"></p>' +
		'<button type="button" class="neco-lightbox__nav is-prev" aria-label="前の画像">‹</button>' +
		'<button type="button" class="neco-lightbox__nav is-next" aria-label="次の画像">›</button>' +
		'<button type="button" class="neco-lightbox__close" aria-label="閉じる">×</button>';
	el.querySelector( '.is-prev' )!.addEventListener( 'click', () =>
		step( -1 )
	);
	el.querySelector( '.is-next' )!.addEventListener( 'click', () =>
		step( 1 )
	);
	el.querySelector( '.neco-lightbox__close' )!.addEventListener(
		'click',
		() => el.close()
	);
	el.addEventListener( 'click', ( event ) => {
		if ( event.target === el ) {
			el.close();
		}
	} );
	el.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'ArrowLeft' ) {
			step( -1 );
		} else if ( event.key === 'ArrowRight' ) {
			step( 1 );
		}
	} );
	el.addEventListener( 'close', () => opener?.focus() );
	document.body.appendChild( el );
	return el;
}

function step( delta: number ): void {
	if ( items.length < 2 ) {
		return;
	}
	index = ( index + delta + items.length ) % items.length;
	render();
}

export function openLightbox(
	list: LightboxItem[],
	start: number,
	from: HTMLElement
): void {
	if ( ! list.length || typeof HTMLDialogElement === 'undefined' ) {
		return;
	}
	dialog = dialog || build();
	items = list;
	index = Math.max( 0, Math.min( start, list.length - 1 ) );
	opener = from;
	render();
	dialog.showModal();
	( dialog.querySelector( '.neco-lightbox__close' ) as HTMLElement ).focus();
}
