/**
 * WP-NECO シェアボタン — 「コピー」 copies the page URL and says so in the status line.
 * @param text
 */
async function copy( text: string ): Promise< boolean > {
	try {
		if ( navigator.clipboard && window.isSecureContext ) {
			await navigator.clipboard.writeText( text );
			return true;
		}
	} catch {
		// Fall back below.
	}
	const field = document.createElement( 'textarea' );
	field.value = text;
	field.setAttribute( 'readonly', '' );
	field.style.position = 'fixed';
	field.style.opacity = '0';
	document.body.appendChild( field );
	field.select();
	let done = false;
	try {
		done = document.execCommand( 'copy' );
	} catch {
		done = false;
	}
	field.remove();
	return done;
}

document.addEventListener( 'click', async ( event ) => {
	const button = ( event.target as Element | null )?.closest?.(
		'[data-neco-share-copy]'
	) as HTMLButtonElement | null;
	if ( ! button ) {
		return;
	}
	event.preventDefault();
	const url = button.getAttribute( 'data-neco-share-copy' ) || location.href;
	const ok = await copy( url );
	const box = button.closest( '.wp-block-neco-share-buttons' );
	const status = box?.querySelector(
		'.neco-share__status'
	) as HTMLElement | null;
	button.classList.toggle( 'is-copied', ok );
	if ( status ) {
		status.textContent =
			( ok ? status.dataset.copied : status.dataset.failed ) || '';
		window.setTimeout( () => {
			status.textContent = '';
			button.classList.remove( 'is-copied' );
		}, 2400 );
	}
} );
