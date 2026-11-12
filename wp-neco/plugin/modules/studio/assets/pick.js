/**
 * WP-NECO 「🐾 この要素を調べる」 (design §7.1.2).
 *
 * Toggled from the admin bar. In pick mode, the element under the pointer is outlined;
 * clicking it opens the screen that edits it:
 * - a block in the page content → the post editor, with the block selected
 *   (by its necoId, or by block type and position);
 * - a block in the header / footer → the site editor for that template part;
 * - anything else in the template → the site editor for the current template.
 * Loaded only for logged-in users who can edit the page or the theme.
 */
( function () {
	'use strict';
	var config = window.necoPick || {};
	var active = false;
	var outline = null;
	var hint = null;

	function blockName( el ) {
		var classes = ( el.className && el.className.baseVal === undefined ? el.className : '' ).split( /\s+/ );
		for ( var i = 0; i < classes.length; i++ ) {
			var m = /^wp-block-([a-z0-9-]+)$/.exec( classes[ i ] );
			if ( m && ! /^(post-template|template-part)$/.test( m[ 1 ] ) ) {
				var name = m[ 1 ];
				if ( name.indexOf( 'neco-' ) === 0 ) {
					return 'neco/' + name.slice( 5 );
				}
				return 'core/' + name;
			}
		}
		return '';
	}

	function blockElement( el ) {
		while ( el && el !== document.body ) {
			if ( el.nodeType === 1 && ( blockName( el ) || /\bneco-b-[a-z0-9]+\b/.test( el.className ) ) ) {
				return el;
			}
			el = el.parentElement;
		}
		return null;
	}

	function targetUrl( el ) {
		var block = blockElement( el );
		if ( ! block ) {
			return config.templateUrl || '';
		}
		var part = block.closest( 'header.wp-block-template-part, footer.wp-block-template-part, .wp-block-template-part' );
		var content = block.closest( '.wp-block-post-content, .entry-content' );
		if ( content && config.postEditUrl ) {
			var url = new URL( config.postEditUrl, window.location.href );
			var id = /\bneco-b-([a-z0-9]+)\b/.exec( block.className );
			if ( id ) {
				url.searchParams.set( 'neco_select', id[ 1 ] );
			} else {
				var name = blockName( block );
				var same = Array.prototype.filter.call(
					content.querySelectorAll( '.wp-block-' + name.replace( /^core\//, '' ).replace( /^neco\//, 'neco-' ) ),
					function ( node ) {
						return blockName( node ) === name;
					}
				);
				url.searchParams.set( 'neco_block', name );
				url.searchParams.set( 'neco_nth', String( Math.max( 0, same.indexOf( block ) ) ) );
			}
			return url.toString();
		}
		if ( part && config.partUrl ) {
			var slug = part.tagName === 'HEADER' ? 'header' : part.tagName === 'FOOTER' ? 'footer' : '';
			if ( slug ) {
				return config.partUrl.replace( '%7Bpart%7D', slug ).replace( '{part}', slug );
			}
		}
		return config.templateUrl || '';
	}

	function place( el ) {
		if ( ! outline ) {
			return;
		}
		var block = el ? blockElement( el ) : null;
		if ( ! block ) {
			outline.style.display = 'none';
			return;
		}
		var r = block.getBoundingClientRect();
		outline.style.display = 'block';
		outline.style.left = r.left + 'px';
		outline.style.top = r.top + 'px';
		outline.style.width = r.width + 'px';
		outline.style.height = r.height + 'px';
		outline.setAttribute( 'data-label', blockName( block ) );
	}

	function onMove( event ) {
		place( event.target );
	}

	function onClick( event ) {
		if ( event.target.closest( '#wpadminbar' ) ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		var url = targetUrl( event.target );
		stop();
		if ( url ) {
			window.location.href = url;
		} else {
			window.alert( config.nothing || '' );
		}
	}

	function onKey( event ) {
		if ( event.key === 'Escape' ) {
			stop();
		}
	}

	function start() {
		active = true;
		outline = document.createElement( 'div' );
		outline.className = 'neco-pick__outline';
		hint = document.createElement( 'div' );
		hint.className = 'neco-pick__hint';
		hint.setAttribute( 'role', 'status' );
		hint.textContent = config.hint || '';
		document.body.appendChild( outline );
		document.body.appendChild( hint );
		document.documentElement.classList.add( 'neco-picking' );
		document.addEventListener( 'mousemove', onMove, true );
		document.addEventListener( 'click', onClick, true );
		document.addEventListener( 'keydown', onKey, true );
	}

	function stop() {
		active = false;
		document.documentElement.classList.remove( 'neco-picking' );
		document.removeEventListener( 'mousemove', onMove, true );
		document.removeEventListener( 'click', onClick, true );
		document.removeEventListener( 'keydown', onKey, true );
		if ( outline ) {
			outline.remove();
			outline = null;
		}
		if ( hint ) {
			hint.remove();
			hint = null;
		}
	}

	document.addEventListener( 'click', function ( event ) {
		var toggle = event.target.closest && event.target.closest( '#wp-admin-bar-neco-inspect > a' );
		if ( ! toggle ) {
			return;
		}
		event.preventDefault();
		if ( active ) {
			stop();
		} else {
			start();
		}
	} );
} )();
