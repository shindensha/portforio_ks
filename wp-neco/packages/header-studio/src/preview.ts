/**
 * ヘッダー・フッタースタジオ — the preview page (the site opened with ?neco_hs_preview=1
 * inside the studio). It takes the unsaved settings from the studio, asks the server for the
 * header, footer and CSS made from them, and swaps them in place.
 */
import apiFetch from '@wordpress/api-fetch';

type Settings = {
	header?: { enabled?: boolean };
	footer?: { enabled?: boolean };
} & Record< string, unknown >;

const PARAM = 'neco_hs_preview';
const parentWindow = window.parent !== window ? window.parent : null;

function post( message: Record< string, unknown > ) {
	parentWindow?.postMessage(
		{ source: 'neco-hs-preview', ...message },
		window.location.origin
	);
}

function styleTag(): HTMLStyleElement {
	let tag = document.getElementById(
		'neco-header-studio-inline-css'
	) as HTMLStyleElement | null;
	if ( ! tag ) {
		tag = document.createElement( 'style' );
		tag.id = 'neco-header-studio-inline-css';
		document.head.appendChild( tag );
	}
	return tag;
}

function swap(
	area: 'header' | 'footer' | 'bar',
	html: string,
	enabled: boolean
) {
	const slot = document.querySelector< HTMLElement >(
		`[data-neco-hs-slot="${ area }"]`
	);
	if ( ! slot ) {
		return;
	}
	const original = document.querySelector< HTMLElement >(
		`[data-neco-hs-original="${ area }"]`
	);
	slot.innerHTML = html;
	slot.style.display = enabled ? 'contents' : 'none';
	if ( original ) {
		original.style.display = enabled ? 'none' : 'contents';
	}
}

let seq = 0;
let last: Settings | null = null;
let timer = 0;
async function render( settings: Settings ) {
	const id = ++seq;
	try {
		const result = await apiFetch< {
			header: string;
			footer: string;
			bar?: string;
			css: string;
		} >( {
			path: '/wp-neco/v1/header-studio/render',
			method: 'POST',
			data: { settings, context: ( window as any ).necoHsContext || {} },
		} );
		if ( id !== seq ) {
			return;
		}
		const y = window.scrollY;
		styleTag().textContent = result.css;
		swap( 'header', result.header, settings.header?.enabled !== false );
		swap( 'footer', result.footer, settings.footer?.enabled !== false );
		swap( 'bar', result.bar || '', true );
		( window as any ).necoHsRuntime?.init();
		window.scrollTo( 0, y );
		post( { type: 'rendered' } );
	} catch ( error ) {
		post( { type: 'error', message: ( error as Error )?.message || '' } );
	}
}

window.addEventListener( 'message', ( event: MessageEvent ) => {
	if (
		event.origin !== window.location.origin ||
		! event.data ||
		typeof event.data !== 'object'
	) {
		return;
	}
	const data = event.data as {
		type?: string;
		settings?: Settings;
		to?: string;
		state?: string;
		scroll?: boolean;
	};
	if ( data.type === 'neco-hs-replay' && last ) {
		window.clearTimeout( timer );
		const settings = last;
		timer = window.setTimeout( () => render( settings ), 30 );
	} else if ( data.type === 'neco-hs-update' && data.settings ) {
		window.clearTimeout( timer );
		const settings = data.settings;
		last = settings;
		timer = window.setTimeout( () => render( settings ), 120 );
	} else if ( data.type === 'neco-hs-state' ) {
		// The studio shows the bar as it looks at the top of the page or after scrolling.
		if ( data.state === 'scrolled' ) {
			document.documentElement.dataset.necoHsState = 'scrolled';
		} else {
			delete document.documentElement.dataset.necoHsState;
			if ( data.scroll ) {
				window.scrollTo( { top: 0 } );
			}
		}
		window.dispatchEvent( new window.Event( 'scroll' ) );
	} else if ( data.type === 'neco-hs-scroll' ) {
		const footer = document.querySelector( '.neco-hf, footer' );
		window.scrollTo( {
			top:
				data.to === 'footer' && footer
					? document.documentElement.scrollHeight
					: 0,
			behavior: 'smooth',
		} );
	}
} );

// Links keep the preview on, and the studio learns which page is shown.
document.addEventListener(
	'click',
	( event ) => {
		const link = ( event.target as HTMLElement )?.closest?.(
			'a[href]'
		) as HTMLAnchorElement | null;
		if ( ! link || link.target === '_blank' || event.defaultPrevented ) {
			return;
		}
		let url: URL;
		try {
			url = new URL( link.href, window.location.href );
		} catch {
			return;
		}
		if (
			url.origin !== window.location.origin ||
			url.pathname.startsWith( '/wp-admin' )
		) {
			event.preventDefault();
			return;
		}
		if (
			url.hash &&
			url.pathname === window.location.pathname &&
			! url.searchParams.has( PARAM )
		) {
			return;
		}
		url.searchParams.set( PARAM, '1' );
		link.href = url.toString();
	},
	true
);

post( { type: 'ready', url: window.location.href } );
