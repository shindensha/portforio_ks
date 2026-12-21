/**
 * ヘッダー・フッタースタジオ — front behaviour: the bar on scroll (fixed, colors, shrink,
 * hide), reading progress, the header area's scroll effect, the phone menu, dropdowns,
 * the notice, back-to-top and the footer coming in.
 *
 * init() can run again (the studio preview swaps the markup), so every listener is
 * removed by the cleanup of the previous run.
 */

type Data = {
	mode?: string;
	solidAfter?: number;
	progress?: boolean;
	bp?: number;
	/** The menu panel also opens on PC (as a side drawer). */
	pcDrawer?: boolean;
};

const reduced = () =>
	window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

let cleanup: Array< () => void > = [];

function on< K extends keyof WindowEventMap >(
	target: Window,
	type: K,
	fn: ( e: WindowEventMap[ K ] ) => void,
	opts?: AddEventListenerOptions
): void;
function on(
	target: EventTarget,
	type: string,
	fn: ( e: any ) => void,
	opts?: AddEventListenerOptions
): void;
function on(
	target: EventTarget,
	type: string,
	fn: ( e: any ) => void,
	opts?: AddEventListenerOptions
) {
	target.addEventListener( type, fn, opts );
	cleanup.push( () => target.removeEventListener( type, fn, opts ) );
}

function adminBarOffset(): number {
	const bar = document.getElementById( 'wpadminbar' );
	if ( ! bar ) {
		return 0;
	}
	const style = window.getComputedStyle( bar );
	if ( style.position !== 'fixed' ) {
		return Math.max( 0, bar.offsetHeight - window.scrollY );
	}
	return bar.offsetHeight;
}

function header( root: HTMLElement ) {
	let data: Data = {};
	try {
		data = JSON.parse( root.dataset.necoHs || '{}' );
	} catch {
		data = {};
	}
	const bar = root.querySelector< HTMLElement >( '.neco-hs__bar' );
	if ( ! bar ) {
		return;
	}
	const mode = data.mode || 'sticky';
	const solidAfter = Number( data.solidAfter ?? 40 );
	const hero = root.querySelector< HTMLElement >( '.neco-hs__hero' );
	const progress = root.querySelector< HTMLElement >( '.neco-hs__progress' );
	const toggle =
		root.querySelector< HTMLButtonElement >( '.neco-hs__toggle' );
	const panel = root.querySelector< HTMLElement >( '.neco-hs__panel' );

	// Title one letter after another.
	const title = root.querySelector< HTMLElement >( '.neco-hs__title' );
	if (
		title &&
		root.classList.contains( 'title-split' ) &&
		! title.classList.contains( 'is-split' ) &&
		! reduced()
	) {
		const text = title.textContent || '';
		title.setAttribute( 'aria-label', text );
		title.textContent = '';
		Array.from( text ).forEach( ( ch, i ) => {
			const span = document.createElement( 'span' );
			span.className = 'neco-hs-ch';
			span.setAttribute( 'aria-hidden', 'true' );
			span.style.setProperty( '--ci', String( i ) );
			span.textContent = ch;
			title.appendChild( span );
		} );
		title.classList.add( 'is-split' );
	}

	// Space kept under a fixed bar (measured at rest, so shrinking does not move the page).
	const measure = () => {
		if ( ! root.classList.contains( 'is-scrolled' ) ) {
			root.style.setProperty(
				'--hs-bar-space',
				`${ bar.offsetHeight }px`
			);
			// Pinned sections (horizontal scroll, sticky, scenes) start below a fixed bar, so
			// their tops are not hidden under it. Measured at rest, so it does not change while
			// the bar shrinks or hides.
			const fixed = window.getComputedStyle( bar ).position === 'fixed';
			document.documentElement.style.setProperty(
				'--neco-header-offset',
				`${ Math.round(
					adminBarOffset() + ( fixed ? bar.offsetHeight : 0 )
				) }px`
			);
		}
		root.style.setProperty( '--hs-top', `${ adminBarOffset() }px` );
	};

	let lastY = window.scrollY;
	let ticking = false;
	const update = () => {
		ticking = false;
		const y = Math.max( 0, window.scrollY );
		// The studio preview can ask for the scrolled look without scrolling.
		const forced =
			document.documentElement.dataset.necoHsState === 'scrolled';
		root.classList.toggle( 'is-scrolled', forced || y > solidAfter );
		if ( mode === 'smart' || mode === 'hide' ) {
			const past = y > Math.max( solidAfter, bar.offsetHeight );
			if ( forced || root.classList.contains( 'is-panel-open' ) ) {
				root.classList.remove( 'is-hidden' );
			} else if ( mode === 'smart' ) {
				if ( Math.abs( y - lastY ) > 4 ) {
					root.classList.toggle( 'is-hidden', past && y > lastY );
				}
			} else {
				root.classList.toggle( 'is-hidden', past );
			}
		}
		if ( Math.abs( y - lastY ) > 4 ) {
			lastY = y;
		}
		if ( progress ) {
			const max =
				document.documentElement.scrollHeight - window.innerHeight;
			root.style.setProperty(
				'--hs-read',
				String( max > 0 ? Math.min( 1, y / max ) : 0 )
			);
		}
		if ( hero && ! reduced() ) {
			const h = hero.offsetHeight || 1;
			root.style.setProperty(
				'--hs-p',
				String( Math.min( 1, y / h ).toFixed( 4 ) )
			);
		}
		if ( document.getElementById( 'wpadminbar' ) ) {
			root.style.setProperty( '--hs-top', `${ adminBarOffset() }px` );
		}
	};
	const request = () => {
		if ( ! ticking ) {
			ticking = true;
			window.requestAnimationFrame( update );
		}
	};
	on( window, 'scroll', request, { passive: true } );
	on( window, 'resize', () => {
		measure();
		request();
		if (
			panel &&
			! data.pcDrawer &&
			window.innerWidth > Number( data.bp || 1024 ) &&
			root.classList.contains( 'is-panel-open' )
		) {
			close( false );
		}
	} );
	measure();
	update();
	if ( typeof ResizeObserver !== 'undefined' ) {
		const ro = new ResizeObserver( measure );
		ro.observe( bar );
		cleanup.push( () => ro.disconnect() );
	}

	// Dropdowns and the phone menu's sub menus.
	root.querySelectorAll< HTMLButtonElement >(
		'.neco-hs__sub-toggle'
	).forEach( ( button ) => {
		on( button, 'click', ( e: Event ) => {
			e.preventDefault();
			const li = button.closest( 'li' );
			if ( ! li ) {
				return;
			}
			const open = ! li.classList.contains( 'is-open' );
			li.parentElement
				?.querySelectorAll( ':scope > li.is-open' )
				.forEach( ( other ) => {
					if ( other !== li ) {
						other.classList.remove( 'is-open' );
						other
							.querySelector( '.neco-hs__sub-toggle' )
							?.setAttribute( 'aria-expanded', 'false' );
					}
				} );
			li.classList.toggle( 'is-open', open );
			button.setAttribute( 'aria-expanded', String( open ) );
		} );
	} );
	on( document, 'click', ( e: Event ) => {
		const target = e.target as Node;
		root.querySelectorAll( '.neco-hs__menu > li.is-open' ).forEach(
			( li ) => {
				if ( ! li.contains( target ) ) {
					li.classList.remove( 'is-open' );
					li
						.querySelector( '.neco-hs__sub-toggle' )
						?.setAttribute( 'aria-expanded', 'false' );
				}
			}
		);
	} );

	// Phone menu.
	let closeTimer = 0;
	const focusables = () =>
		panel
			? Array.from(
					panel.querySelectorAll< HTMLElement >(
						'a[href], button, input'
					)
			  ).filter( ( el ) => el.offsetParent !== null )
			: [];
	const open = () => {
		if ( ! panel || ! toggle ) {
			return;
		}
		window.clearTimeout( closeTimer );
		panel.hidden = false;
		// Next frame, so the start state is painted before the transition.
		void panel.offsetWidth;
		root.classList.add( 'is-panel-open' );
		root.classList.remove( 'is-hidden' );
		toggle.setAttribute( 'aria-expanded', 'true' );
		toggle.setAttribute( 'aria-label', toggle.dataset.labelClose || '' );
		const text = toggle.querySelector( '.neco-hs__toggle-text' );
		if ( text ) {
			text.textContent = 'CLOSE';
		}
		document.documentElement.classList.add( 'neco-hs-lock' );
		document.documentElement.style.overflow = 'hidden';
		window.setTimeout(
			() => focusables()[ 0 ]?.focus( { preventScroll: true } ),
			60
		);
	};
	const close = ( returnFocus = true ) => {
		if ( ! panel || ! toggle || panel.hidden ) {
			return;
		}
		root.classList.remove( 'is-panel-open' );
		toggle.setAttribute( 'aria-expanded', 'false' );
		toggle.setAttribute( 'aria-label', toggle.dataset.labelOpen || '' );
		const text = toggle.querySelector( '.neco-hs__toggle-text' );
		if ( text ) {
			text.textContent = 'MENU';
		}
		document.documentElement.classList.remove( 'neco-hs-lock' );
		document.documentElement.style.overflow = '';
		closeTimer = window.setTimeout(
			() => {
				panel.hidden = true;
			},
			reduced() ? 0 : 600
		);
		if ( returnFocus ) {
			toggle.focus( { preventScroll: true } );
		}
	};
	// Language dropdowns (<details>): one open at a time, closed by a click outside or Escape.
	const langs = Array.from(
		root.querySelectorAll< HTMLDetailsElement >( '.neco-hs__lang' )
	);
	if ( langs.length ) {
		langs.forEach( ( item ) =>
			on( item, 'toggle', () => {
				if ( item.open ) {
					langs.forEach( ( other ) => {
						if ( other !== item ) {
							other.open = false;
						}
					} );
				}
			} )
		);
		on( document, 'click', ( e: Event ) => {
			langs.forEach( ( item ) => {
				if ( item.open && ! item.contains( e.target as Node ) ) {
					item.open = false;
				}
			} );
		} );
		on( document, 'keydown', ( e: KeyboardEvent ) => {
			if ( e.key !== 'Escape' ) {
				return;
			}
			langs.forEach( ( item ) => {
				if ( item.open ) {
					item.open = false;
					item.querySelector( 'summary' )?.focus();
				}
			} );
		} );
	}
	if ( toggle && panel ) {
		on( toggle, 'click', () =>
			root.classList.contains( 'is-panel-open' ) ? close() : open()
		);
		on( panel, 'click', ( e: Event ) => {
			const target = e.target as HTMLElement;
			if ( target === panel ) {
				close();
			} else if (
				target.closest( 'a[href]' ) &&
				! target.closest( '.neco-hs__sub-toggle' )
			) {
				close( false );
			}
		} );
		on( document, 'keydown', ( e: KeyboardEvent ) => {
			if ( ! root.classList.contains( 'is-panel-open' ) ) {
				return;
			}
			if ( e.key === 'Escape' ) {
				e.preventDefault();
				close();
				return;
			}
			if ( e.key === 'Tab' ) {
				const list = [ toggle, ...focusables() ];
				const first = list[ 0 ];
				const last = list[ list.length - 1 ];
				const active = root.ownerDocument
					.activeElement as HTMLElement | null;
				if ( e.shiftKey && active === first ) {
					e.preventDefault();
					last.focus();
				} else if ( ! e.shiftKey && active === last ) {
					e.preventDefault();
					first.focus();
				} else if ( active && ! list.includes( active ) ) {
					e.preventDefault();
					first.focus();
				}
			}
		} );
		cleanup.push( () => {
			document.documentElement.classList.remove( 'neco-hs-lock' );
			document.documentElement.style.overflow = '';
			window.clearTimeout( closeTimer );
		} );
	}

	// Search as an icon: a modal <dialog> over the whole screen (Escape and the focus return
	// come with the dialog itself).
	const searchButton = root.querySelector< HTMLButtonElement >(
		'.neco-hs__search-btn'
	);
	const searchDialog = root.querySelector< HTMLDialogElement >(
		'.neco-hs__search-full'
	);
	if ( searchButton && searchDialog ) {
		on( searchButton, 'click', () => {
			if ( typeof searchDialog.showModal !== 'function' ) {
				return;
			}
			searchDialog.showModal();
			searchDialog
				.querySelector< HTMLInputElement >( 'input[type="search"]' )
				?.focus();
		} );
		on( searchDialog, 'click', ( e: Event ) => {
			const target = e.target as HTMLElement;
			if (
				target === searchDialog ||
				target.closest( '.neco-hs__search-close' )
			) {
				searchDialog.close();
			}
		} );
		cleanup.push( () => {
			if ( searchDialog.open ) {
				searchDialog.close();
			}
		} );
	}

	// Notice.
	const notice = root.querySelector< HTMLElement >( '.neco-hs__notice' );
	if ( notice ) {
		const key = `neco-hs-notice-${ notice.dataset.necoNotice || '' }`;
		let dismissed = false;
		try {
			dismissed = window.localStorage.getItem( key ) === '1';
		} catch {
			dismissed = false;
		}
		if ( dismissed && ! root.closest( '[data-neco-hs-preview]' ) ) {
			notice.remove();
			measure();
		}
		const button = notice.querySelector( '.neco-hs__notice-close' );
		if ( button ) {
			on( button, 'click', () => {
				try {
					window.localStorage.setItem( key, '1' );
				} catch {
					// Storage may be blocked; hiding for this page view is enough.
				}
				notice.remove();
				root.style.removeProperty( '--hs-bar-space' );
				measure();
			} );
		}
	}
}

function footer( root: HTMLElement ) {
	const top = root.querySelector< HTMLAnchorElement >( '.neco-hf__top' );
	if ( top ) {
		const ring = top.classList.contains( 'is-progress' );
		const show = () => {
			top.classList.toggle(
				'is-visible',
				window.scrollY > Math.min( 400, window.innerHeight * 0.6 )
			);
			// 読み進めた量の輪: how far down the page is (0…1).
			if ( ring ) {
				const max =
					document.documentElement.scrollHeight - window.innerHeight;
				top.style.setProperty(
					'--hf-read',
					( max > 0
						? Math.min( 1, window.scrollY / max )
						: 0
					).toFixed( 3 )
				);
			}
		};
		on( window, 'scroll', show, { passive: true } );
		show();
		on( top, 'click', ( e: Event ) => {
			e.preventDefault();
			window.scrollTo( {
				top: 0,
				behavior: reduced() ? 'auto' : 'smooth',
			} );
			const target = document.querySelector< HTMLElement >(
				'.neco-hs__logo, a, button'
			);
			target?.focus( { preventScroll: true } );
		} );
	}
	const animated = root.classList.contains( 'has-anim' );
	if (
		animated &&
		! reduced() &&
		typeof IntersectionObserver !== 'undefined'
	) {
		root.classList.add( 'is-anim-ready' );
		const io = new IntersectionObserver(
			( entries ) => {
				if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
					root.classList.add( 'is-in' );
					io.disconnect();
				}
			},
			{ rootMargin: '0px 0px -10% 0px' }
		);
		io.observe( root );
		cleanup.push( () => io.disconnect() );
	}
}

/**
 * スマホ下部の固定バー: the menu button opens the studio header's menu, 検索 shows a search
 * field above the bar, 目次 jumps to the page's table of contents (hidden when there is none)
 * and トップへ scrolls to the top.
 * @param bar
 */
function bottomBar( bar: HTMLElement ) {
	const button = ( kind: string ) =>
		bar.querySelector< HTMLButtonElement >( `[data-mbar="${ kind }"]` );
	const hide = ( kind: string ) => {
		const item = button( kind )?.closest( 'li' );
		if ( item ) {
			item.hidden = true;
		}
	};
	const toc = () =>
		document.querySelector< HTMLElement >( '.wp-block-neco-toc' );
	if ( button( 'toc' ) && ! toc() ) {
		hide( 'toc' );
	}
	const toggle = () =>
		document.querySelector< HTMLButtonElement >( '.neco-hs__toggle' );
	const menu = button( 'menu' );
	if ( menu ) {
		const target = toggle();
		if ( ! target ) {
			hide( 'menu' );
		} else {
			const sync = () =>
				menu.setAttribute(
					'aria-expanded',
					target.getAttribute( 'aria-expanded' ) === 'true'
						? 'true'
						: 'false'
				);
			const mo = new MutationObserver( sync );
			mo.observe( target, {
				attributes: true,
				attributeFilter: [ 'aria-expanded' ],
			} );
			cleanup.push( () => mo.disconnect() );
			sync();
		}
	}
	const visible = Array.from(
		bar.querySelectorAll< HTMLElement >( '.neco-mbar__item' )
	).filter( ( item ) => ! item.hidden ).length;
	bar
		.querySelector< HTMLElement >( '.neco-mbar__list' )
		?.style.setProperty( '--mbar-n', String( Math.max( 1, visible ) ) );
	const form = bar.querySelector< HTMLFormElement >( '.neco-mbar__search' );
	const search = button( 'search' );
	const closeSearch = ( focus = false ) => {
		if ( form && ! form.hidden ) {
			form.hidden = true;
			search?.setAttribute( 'aria-expanded', 'false' );
			if ( focus ) {
				search?.focus();
			}
		}
	};
	on( bar, 'click', ( event: Event ) => {
		const target = ( event.target as Element | null )?.closest?.(
			'[data-mbar]'
		) as HTMLButtonElement | null;
		if ( ! target ) {
			return;
		}
		const kind = target.dataset.mbar;
		const smooth: ScrollBehavior = reduced() ? 'auto' : 'smooth';
		if ( kind !== 'search' ) {
			closeSearch();
		}
		if ( kind === 'top' ) {
			window.scrollTo( { top: 0, behavior: smooth } );
		} else if ( kind === 'toc' ) {
			const box = toc();
			if ( box ) {
				const details = box.querySelector( 'details' );
				if ( details ) {
					details.open = true;
				}
				box.scrollIntoView( { behavior: smooth, block: 'start' } );
				box.querySelector< HTMLElement >( 'a, summary' )?.focus( {
					preventScroll: true,
				} );
			}
		} else if ( kind === 'menu' ) {
			toggle()?.click();
		} else if ( kind === 'search' && form ) {
			const open = form.hidden;
			form.hidden = ! open;
			target.setAttribute( 'aria-expanded', open ? 'true' : 'false' );
			if ( open ) {
				form.querySelector< HTMLInputElement >( 'input' )?.focus();
			}
		}
	} );
	on( document, 'keydown', ( event: Event ) => {
		if ( ( event as KeyboardEvent ).key === 'Escape' ) {
			closeSearch( true );
		}
	} );
}

export function init() {
	cleanup.forEach( ( fn ) => fn() );
	cleanup = [];
	document.querySelectorAll< HTMLElement >( '.neco-hs' ).forEach( header );
	document.querySelectorAll< HTMLElement >( '.neco-hf' ).forEach( footer );
	document
		.querySelectorAll< HTMLElement >( '[data-neco-mbar]' )
		.forEach( bottomBar );
}

( window as any ).necoHsRuntime = { init };

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', init );
} else {
	init();
}
