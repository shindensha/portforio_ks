/**
 * Quick Inserter 3段
 *
 * ブロック追加パネル（クイックインサーター）を検知し、検索欄が空のときだけ
 * 標準の 3×2 の一覧を隠して、独自の 4×3 グリッドを表示する。
 *
 * ブロックの挿入はコア自身の仕組みに任せる：検索欄にブロック名を入れ、
 * 標準の候補ボタンをクリックする。これにより「空の段落を置き換える」
 * 「ブロック間に挿入する」「グループ内に追加する」などの挙動がコアと完全に一致する。
 */
( function ( wp, config ) {
	if ( ! wp || ! wp.data || ! wp.element || ! wp.blockEditor ) {
		return;
	}

	var select = wp.data.select;
	var el = wp.element.createElement;
	var BlockIcon = wp.blockEditor.BlockIcon;

	var STORE = 'core/block-editor';
	var COLS = 4;
	var TOTAL = 12;
	var MARK = 'data-qi3dan';
	var PANEL = '.block-editor-inserter__quick-inserter';
	var RESULTS = '.block-editor-inserter__quick-inserter-results';
	var SEARCH_INPUT = '.block-editor-inserter__search input';
	var NATIVE_ITEM = '.block-editor-block-types-list__item';

	var fixedIds = ( ( config && config.fixed ) || [] ).filter( Boolean ).slice( 0, COLS );
	var mounted = [];

	/* ---------- 挿入先（親ブロック）の推定 ---------- */

	function canvasDocuments() {
		var docs = [ document ];
		document.querySelectorAll( 'iframe' ).forEach( function ( frame ) {
			try {
				if ( frame.contentDocument ) {
					docs.push( frame.contentDocument );
				}
			} catch ( e ) {}
		} );
		return docs;
	}

	function guessRootClientId() {
		var be = select( STORE );

		// ブロック間の「＋」から開いた場合は挿入ポイントが表示されている。
		try {
			if ( be.isBlockInsertionPointVisible && be.isBlockInsertionPointVisible() ) {
				var point = be.getBlockInsertionPoint();
				if ( point ) {
					return point.rootClientId || null;
				}
			}
		} catch ( e ) {}

		// グループ等の末尾にあるアペンダーから開いた場合。
		var docs = canvasDocuments();
		for ( var i = 0; i < docs.length; i++ ) {
			var toggle = docs[ i ].querySelector(
				'.block-list-appender [aria-expanded="true"],' +
					'.block-editor-default-block-appender [aria-expanded="true"],' +
					'.block-editor-button-block-appender[aria-expanded="true"]'
			);
			if ( toggle ) {
				var block = toggle.closest( '[data-block]' );
				return block ? block.getAttribute( 'data-block' ) : null;
			}
		}

		// 空の段落横の「＋」など：選択中ブロックの親。
		var selected = be.getSelectedBlockClientId();
		return selected ? be.getBlockRootClientId( selected ) : null;
	}

	/* ---------- 表示するブロックの決定 ---------- */

	function getItems( rootClientId ) {
		var items = [];
		try {
			items = select( STORE ).getInserterItems( rootClientId ) || [];
		} catch ( e ) {
			items = [];
		}
		items = items.filter( function ( item ) {
			return ! item.isDisabled;
		} );

		var byId = {};
		items.forEach( function ( item ) {
			byId[ item.id ] = item;
		} );

		var fixed = [];
		fixedIds.forEach( function ( id ) {
			var item = byId[ id ];
			if ( item && fixed.indexOf( item ) === -1 ) {
				fixed.push( item );
			}
		} );

		// コアと同じく frecency（使用頻度＋最近使った度合い）の降順。同点は登録順。
		var rest = items
			.filter( function ( item ) {
				return fixed.indexOf( item ) === -1;
			} )
			.map( function ( item, index ) {
				return { item: item, index: index };
			} )
			.sort( function ( a, b ) {
				return ( b.item.frecency || 0 ) - ( a.item.frecency || 0 ) || a.index - b.index;
			} )
			.map( function ( entry ) {
				return entry.item;
			} );

		var restCount = fixed.length ? TOTAL - COLS : TOTAL;
		return { fixed: fixed, rest: rest.slice( 0, restCount ) };
	}

	/* ---------- コアの仕組みを使った挿入 ---------- */

	function nativeItemClass( id ) {
		// getBlockMenuDefaultClassName() と同じ規則。
		return 'editor-block-list-item-' + id.replace( /\//, '-' ).replace( /^core-/, '' );
	}

	function setReactInputValue( input, value ) {
		var desc = Object.getOwnPropertyDescriptor( window.HTMLInputElement.prototype, 'value' );
		desc.set.call( input, value );
		input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	}

	function insertViaNative( panel, item ) {
		var cls = nativeItemClass( item.id );
		var findNative = function () {
			var buttons = panel.querySelectorAll( NATIVE_ITEM );
			for ( var i = 0; i < buttons.length; i++ ) {
				if ( buttons[ i ].classList.contains( cls ) && ! buttons[ i ].closest( '.qi3dan-host' ) ) {
					return buttons[ i ];
				}
			}
			return null;
		};

		// 標準一覧にすでにあればそのままクリック。
		var direct = findNative();
		if ( direct ) {
			direct.click();
			return;
		}

		var input = panel.querySelector( SEARCH_INPUT );
		if ( ! input ) {
			return;
		}
		panel.classList.add( 'qi3dan-busy' );
		setReactInputValue( input, item.title );

		var started = Date.now();
		( function poll() {
			if ( ! panel.isConnected ) {
				return;
			}
			var button = findNative();
			if ( button ) {
				button.click();
				return;
			}
			if ( Date.now() - started > 2000 ) {
				// 見つからなければ検索結果をそのまま見せる。
				panel.classList.remove( 'qi3dan-busy' );
				input.focus();
				return;
			}
			setTimeout( poll, 40 );
		} )();
	}

	/* ---------- 描画 ---------- */

	function Item( props ) {
		var item = props.item;
		return el(
			'button',
			{
				type: 'button',
				className: 'block-editor-block-types-list__item qi3dan-item',
				title: item.title,
				onClick: function () {
					insertViaNative( props.panel, item );
				},
			},
			el(
				'span',
				{ className: 'block-editor-block-types-list__item-icon' },
				BlockIcon ? el( BlockIcon, { icon: item.icon, showColors: true } ) : null
			),
			el( 'span', { className: 'block-editor-block-types-list__item-title qi3dan-title' }, item.title )
		);
	}

	function Grid( props ) {
		return el(
			'div',
			{ className: 'qi3dan-grid' + ( props.modifier ? ' qi3dan-grid--' + props.modifier : '' ), role: 'list' },
			props.items.map( function ( item ) {
				return el( 'div', { key: item.id, role: 'listitem' }, el( Item, { item: item, panel: props.panel } ) );
			} )
		);
	}

	function Panel( props ) {
		return el(
			wp.element.Fragment,
			null,
			props.fixed.length ? el( Grid, { items: props.fixed, panel: props.panel, modifier: 'fixed' } ) : null,
			props.rest.length ? el( Grid, { items: props.rest, panel: props.panel } ) : null
		);
	}

	function renderInto( host, element ) {
		if ( wp.element.createRoot ) {
			var root = wp.element.createRoot( host );
			root.render( element );
			return function () {
				root.unmount();
			};
		}
		wp.element.render( element, host );
		return function () {
			wp.element.unmountComponentAtNode( host );
		};
	}

	/* ---------- パネルの拡張 ---------- */

	function syncMode( panel ) {
		var input = panel.querySelector( SEARCH_INPUT );
		panel.classList.toggle( 'qi3dan-on', ! input || input.value === '' );
	}

	function enhance( panel ) {
		panel.setAttribute( MARK, '1' );

		// 検索欄が無い＝候補が6個以下。標準表示のままで十分。
		var input = panel.querySelector( SEARCH_INPUT );
		if ( ! input ) {
			return;
		}

		var data = getItems( guessRootClientId() );
		if ( ! data.fixed.length && ! data.rest.length ) {
			return;
		}

		var host = document.createElement( 'div' );
		host.className = 'qi3dan-host';
		var results = panel.querySelector( RESULTS );
		if ( results && results.parentNode ) {
			results.parentNode.insertBefore( host, results );
		} else {
			var search = input.closest( '.block-editor-inserter__search' ) || input;
			search.parentNode.insertBefore( host, search.nextSibling );
		}

		panel.classList.add( 'qi3dan' );
		syncMode( panel );

		var resync = function () {
			setTimeout( function () {
				syncMode( panel );
			}, 0 );
		};
		panel.addEventListener( 'input', resync, true );
		panel.addEventListener( 'click', resync, true );
		panel.addEventListener( 'keyup', resync, true );

		mounted.push( {
			host: host,
			unmount: renderInto( host, el( Panel, { fixed: data.fixed, rest: data.rest, panel: panel } ) ),
		} );
	}

	var scheduled = false;
	function scan() {
		scheduled = false;
		document.querySelectorAll( PANEL + ':not([' + MARK + '])' ).forEach( function ( panel ) {
			try {
				enhance( panel );
			} catch ( e ) {
				// 失敗しても標準表示に戻すだけ。
				panel.classList.remove( 'qi3dan', 'qi3dan-on', 'qi3dan-busy' );
				window.console && console.error( '[Quick Inserter 3段]', e );
			}
		} );
		for ( var i = mounted.length - 1; i >= 0; i-- ) {
			if ( ! mounted[ i ].host.isConnected ) {
				try {
					mounted[ i ].unmount();
				} catch ( e ) {}
				mounted.splice( i, 1 );
			}
		}
	}

	wp.domReady( function () {
		new MutationObserver( function () {
			if ( ! scheduled ) {
				scheduled = true;
				window.requestAnimationFrame( scan );
			}
		} ).observe( document.body, { childList: true, subtree: true } );
		scan();
	} );
} )( window.wp, window.qi3danConfig );
