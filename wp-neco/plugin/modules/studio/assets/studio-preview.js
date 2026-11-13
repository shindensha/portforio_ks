/**
 * WP-NECO design studio — helper inside the previewed page (design S2 / C1, C2).
 *
 * - Applies the CSS the studio sends for instant feedback (before the draft is saved).
 * - Keeps the preview parameters when a link inside the page is followed.
 * - Reports the scroll position, and restores it after the studio reloads the page.
 * - "要素から設定へ": in pick mode, pointing shows an outline and a click tells the studio
 *   which section of settings belongs to the element (the page does not navigate).
 *
 * Messages are accepted only from the admin origin, and only while framed by it.
 */
( function () {
	'use strict';
	const config = window.necoStudioPreview || {};
	const origin = config.origin || '';
	if ( window.parent === window ) {
		return;
	}
	const style = document.createElement( 'style' );
	style.id = 'neco-studio-instant';
	let picking = false;
	let outline = null;

	function post( message ) {
		try {
			window.parent.postMessage( message, origin );
		} catch ( e ) {
			// Parent closed.
		}
	}

	function sectionOf( el ) {
		if ( ! el || ! el.closest ) {
			return 'color';
		}
		if (
			el.closest(
				'header, .neco-header, .wp-block-template-part.site-header, footer, .neco-footer'
			)
		) {
			return 'header';
		}
		if (
			el.closest(
				'.wp-element-button, .wp-block-button__link, button, input[type="submit"], figcaption'
			)
		) {
			return 'button';
		}
		if ( el.closest( 'h1, h2, h3, h4, h5, h6, p, li' ) ) {
			return 'type';
		}
		if (
			el.closest(
				'img, figure, .wp-block-group, .wp-block-columns, .wp-block-cover'
			)
		) {
			return 'shape';
		}
		return 'color';
	}

	function keepParams( url ) {
		try {
			const target = new URL( url, window.location.href );
			if ( target.origin !== window.location.origin ) {
				return null;
			}
			const current = new URL( window.location.href );
			( config.keep || [] ).forEach( function ( key ) {
				if ( current.searchParams.has( key ) ) {
					target.searchParams.set(
						key,
						current.searchParams.get( key )
					);
				}
			} );
			return target.toString();
		} catch ( e ) {
			return null;
		}
	}

	/*
	 * "ホバー状態で表示" (design C5): copies of the page's :hover rules that apply to the class
	 * neco-studio-hover, added to every button and link, so hover colours and effects can be
	 * compared side by side without the mouse.
	 */
	let hoverStyle = null;
	function mirror( rules, out ) {
		for ( let i = 0; i < rules.length; i++ ) {
			const rule = rules[ i ];
			if ( typeof rule.selectorText === 'string' ) {
				if ( rule.selectorText.indexOf( ':hover' ) !== -1 ) {
					out.push(
						rule.cssText.replace(
							rule.selectorText,
							rule.selectorText.replace(
								/:hover\b/g,
								'.neco-studio-hover'
							)
						)
					);
				}
			} else if ( rule.cssRules ) {
				const inner = [];
				mirror( rule.cssRules, inner );
				if ( inner.length ) {
					out.push(
						rule.cssText.slice( 0, rule.cssText.indexOf( '{' ) ) +
							'{' +
							inner.join( '\n' ) +
							'}'
					);
				}
			}
		}
	}
	function showHover( on ) {
		if ( on ) {
			const out = [];
			for ( let i = 0; i < document.styleSheets.length; i++ ) {
				const sheet = document.styleSheets[ i ];
				if ( hoverStyle && sheet.ownerNode === hoverStyle ) {
					continue;
				}
				try {
					mirror( sheet.cssRules, out );
				} catch ( e ) {
					// Cross-origin stylesheet.
				}
			}
			hoverStyle = hoverStyle || document.createElement( 'style' );
			hoverStyle.textContent = out.join( '\n' );
			document.head.appendChild( hoverStyle );
		}
		document
			.querySelectorAll(
				'a, button, .wp-element-button, .wp-block-button__link'
			)
			.forEach( function ( node ) {
				node.classList.toggle( 'neco-studio-hover', on );
				const block = node.closest( '.wp-block-button' );
				if ( block ) {
					block.classList.toggle( 'neco-studio-hover', on );
				}
			} );
	}

	window.addEventListener( 'message', function ( event ) {
		if (
			event.origin !== origin ||
			event.source !== window.parent ||
			! event.data ||
			typeof event.data !== 'object'
		) {
			return;
		}
		const data = event.data;
		if ( data.type === 'neco-studio-css' ) {
			style.textContent = String( data.css || '' );
			if ( ! style.parentNode ) {
				document.head.appendChild( style );
			}
		} else if ( data.type === 'neco-studio-scroll' ) {
			window.scrollTo( 0, Number( data.y ) || 0 );
		} else if ( data.type === 'neco-studio-hover' ) {
			showHover( Boolean( data.on ) );
		} else if ( data.type === 'neco-studio-pick' ) {
			picking = Boolean( data.on );
			document.documentElement.classList.toggle(
				'neco-studio-picking',
				picking
			);
			if ( ! picking && outline ) {
				outline.style.display = 'none';
			}
		}
	} );

	document.addEventListener(
		'click',
		function ( event ) {
			const target = event.target;
			if ( picking ) {
				event.preventDefault();
				event.stopPropagation();
				post( {
					type: 'neco-studio-picked',
					section: sectionOf( target ),
					tag:
						target && target.tagName
							? target.tagName.toLowerCase()
							: '',
				} );
				return;
			}
			const link =
				target && target.closest ? target.closest( 'a[href]' ) : null;
			if (
				! link ||
				link.target === '_blank' ||
				event.defaultPrevented
			) {
				return;
			}
			const next = keepParams( link.getAttribute( 'href' ) );
			if ( next ) {
				event.preventDefault();
				window.location.href = next;
			}
		},
		true
	);

	document.addEventListener(
		'mouseover',
		function ( event ) {
			if ( ! picking ) {
				return;
			}
			if ( ! outline ) {
				outline = document.createElement( 'div' );
				outline.style.cssText =
					'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #3858e9;border-radius:2px;background:rgba(56,88,233,.08);';
				document.body.appendChild( outline );
			}
			const rect = event.target.getBoundingClientRect();
			outline.style.display = 'block';
			outline.style.left = rect.left + 'px';
			outline.style.top = rect.top + 'px';
			outline.style.width = rect.width + 'px';
			outline.style.height = rect.height + 'px';
		},
		true
	);

	let timer = 0;
	window.addEventListener(
		'scroll',
		function () {
			window.clearTimeout( timer );
			timer = window.setTimeout( function () {
				post( { type: 'neco-studio-scrolled', y: window.scrollY } );
			}, 150 );
		},
		{ passive: true }
	);

	function ready() {
		post( { type: 'neco-studio-ready', url: window.location.href } );
	}
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', ready );
	} else {
		ready();
	}
} )();
