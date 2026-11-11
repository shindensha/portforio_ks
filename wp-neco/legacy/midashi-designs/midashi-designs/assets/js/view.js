/**
 * Midashi Designs — front-end animation trigger.
 *
 * html に .mjh-js を付けてアニメーションを待機状態にし、
 * 見出しが画面に入ったら .is-inview を付与して再生します。
 */
( function () {
	'use strict';

	var root = document.documentElement;
	var reduce = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	/**
	 * 「一文字ずつ」用にテキストを1文字ごとの span に分割する。
	 * strong / em などの子要素は保ったまま、テキストノードだけを分割します。
	 */
	function split( wrap ) {
		var text = wrap.querySelector( '.mjh-heading__text' );
		if ( ! text || text.classList.contains( 'is-split' ) ) {
			return;
		}

		var heading = wrap.querySelector( '.mjh-heading' );
		var label = ( text.textContent || '' ).replace( /\s+/g, ' ' ).trim();
		var index = 0;

		function walk( node ) {
			Array.prototype.slice.call( node.childNodes ).forEach( function ( child ) {
				if ( child.nodeType === 3 ) {
					var frag = document.createDocumentFragment();
					Array.from( child.nodeValue ).forEach( function ( ch ) {
						if ( /\s/.test( ch ) ) {
							frag.appendChild( document.createTextNode( ch ) );
							return;
						}
						var span = document.createElement( 'span' );
						span.className = 'mjh-char';
						span.style.setProperty( '--i', index++ );
						span.textContent = ch;
						frag.appendChild( span );
					} );
					node.replaceChild( frag, child );
				} else if ( child.nodeType === 1 && child.tagName !== 'BR' ) {
					walk( child );
				}
			} );
		}

		walk( text );
		text.classList.add( 'is-split' );

		if ( heading && label ) {
			heading.setAttribute( 'aria-label', label );
			text.setAttribute( 'aria-hidden', 'true' );
		}
	}

	window.MJH = window.MJH || {};
	window.MJH.split = split;

	if ( reduce || ! ( 'IntersectionObserver' in window ) ) {
		return;
	}

	root.classList.add( 'mjh-js' );

	function init() {
		var items = document.querySelectorAll( '.mjh-anim' );
		if ( ! items.length ) {
			return;
		}

		var observer = new IntersectionObserver( function ( entries ) {
			entries.forEach( function ( entry ) {
				if ( entry.isIntersecting ) {
					entry.target.classList.add( 'is-inview' );
					observer.unobserve( entry.target );
				}
			} );
		}, { rootMargin: '0px 0px -8% 0px', threshold: 0.2 } );

		Array.prototype.forEach.call( items, function ( item ) {
			if ( item.classList.contains( 'mjh-anim-chars' ) ) {
				split( item );
			}
			observer.observe( item );
		} );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
