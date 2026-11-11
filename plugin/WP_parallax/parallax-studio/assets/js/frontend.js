/**
 * Parallax Studio - スクロール連動ランタイム
 * エディタのプレビューでも manual モードで再利用されます。
 */
( function ( w, d ) {
	'use strict';

	var P = w.PXS_PRESETS || { enter: [], loop: [], bg: [], easing: [] };
	var EASE = {};
	var LOOP = {};
	var BG_OUT = {};
	var DESIGN = { desktop: 1440, tablet: 768, mobile: 375 };
	var BG_OUT_ON_TOP = { 'iris-out': true };

	P.easing.forEach( function ( e ) { EASE[ e[ 0 ] ] = e[ 2 ]; } );
	P.loop.forEach( function ( l ) { LOOP[ l[ 0 ] ] = { dur: l[ 2 ], ease: l[ 3 ] }; } );
	P.bg.forEach( function ( b ) { if ( b[ 2 ] ) { BG_OUT[ b[ 0 ] ] = b[ 2 ]; } } );

	var reducedMotion = !! ( w.matchMedia && w.matchMedia( '(prefers-reduced-motion: reduce)' ).matches );

	function clamp( v, a, b ) { return v < a ? a : v > b ? b : v; }
	function ease( k ) { return EASE[ k ] || 'ease'; }
	function deviceFor( width ) { return width <= 767 ? 'mobile' : width <= 1024 ? 'tablet' : 'desktop'; }

	/** CSS アニメーションを（再）再生する。 */
	function play( node, name, dur, easing, delay, reverse, onEnd ) {
		if ( node._pxsEnd ) {
			node.removeEventListener( 'animationend', node._pxsEnd );
			node._pxsEnd = null;
		}
		clearTimeout( node._pxsTimer );
		node.style.animation = 'none';
		void node.offsetWidth; // reflow で再始動させる
		node.style.animation = name + ' ' + dur + 'ms ' + easing + ' ' + delay + 'ms 1 ' + ( reverse ? 'reverse' : 'normal' ) + ' both';
		if ( onEnd ) {
			var done = false;
			var fin = function () {
				if ( done ) { return; }
				done = true;
				node.removeEventListener( 'animationend', h );
				node._pxsEnd = null;
				clearTimeout( node._pxsTimer );
				onEnd();
			};
			var h = function ( e ) { if ( e.target === node ) { fin(); } };
			node._pxsEnd = h;
			node.addEventListener( 'animationend', h );
			// animationend が来ない場合の保険
			node._pxsTimer = setTimeout( fin, dur + delay + 120 );
		}
	}

	function stop( node ) {
		if ( node._pxsEnd ) {
			node.removeEventListener( 'animationend', node._pxsEnd );
			node._pxsEnd = null;
		}
		clearTimeout( node._pxsTimer );
		node.style.animation = '';
	}

	/** テキストを1文字／1単語ずつ span に分割。 */
	function splitText( root, mode ) {
		var out = [];
		( function walk( n ) {
			Array.prototype.slice.call( n.childNodes ).forEach( function ( ch ) {
				if ( ch.nodeType === 3 ) {
					var t = ch.nodeValue;
					if ( ! t.trim() ) { return; }
					var frag = d.createDocumentFragment();
					var parts = mode === 'words' ? t.split( /(\s+)/ ) : Array.from( t );
					parts.forEach( function ( s ) {
						if ( ! s ) { return; }
						if ( /^\s+$/.test( s ) ) { frag.appendChild( d.createTextNode( s ) ); return; }
						var sp = d.createElement( 'span' );
						sp.className = 'pxs-ch';
						sp.textContent = s;
						frag.appendChild( sp );
						out.push( sp );
					} );
					n.replaceChild( frag, ch );
				} else if ( ch.nodeType === 1 && ! /^(BR|SCRIPT|STYLE|IMG|SVG)$/i.test( ch.tagName ) && ! ch.classList.contains( 'pxs-ch' ) ) {
					walk( ch );
				}
			} );
		} )( root );
		return out;
	}

	/** マーキー（常時スクロール）を計測して継ぎ目なくループさせる。 */
	function setupMarquee( node, mq, scale ) {
		var box = node.querySelector( '.pxs-marquee' );
		if ( ! box ) { return; }
		var track = box.querySelector( '.pxs-mq-track' );
		var groups = track.querySelectorAll( '.pxs-mq-group' );
		var group = groups[ 0 ];
		for ( var i = 1; i < groups.length; i++ ) { track.removeChild( groups[ i ] ); }
		if ( group._pxsBase == null ) { group._pxsBase = group.innerHTML; }
		group.innerHTML = group._pxsBase;

		var vertical = mq.dir === 'up' || mq.dir === 'down';
		var size = function ( el ) { return vertical ? el.offsetHeight : el.offsetWidth; };
		var boxSize = vertical ? ( box.clientHeight || node.clientHeight ) : ( box.clientWidth || node.clientWidth );
		var gs = size( group );
		var n = 1;
		while ( gs > 0 && gs < boxSize && n < 30 ) {
			group.insertAdjacentHTML( 'beforeend', group._pxsBase );
			gs = size( group );
			n++;
		}
		var clone = group.cloneNode( true );
		clone.setAttribute( 'aria-hidden', 'true' );
		track.appendChild( clone );
		var speed = Math.max( 1, ( mq.speed || 80 ) * ( scale || 1 ) );
		track.style.setProperty( '--mq-dur', Math.max( 0.5, gs / speed ) + 's' );

		if ( ! node._pxsMqImg ) {
			node._pxsMqImg = true;
			Array.prototype.forEach.call( group.querySelectorAll( 'img' ), function ( img ) {
				if ( ! img.complete ) {
					img.addEventListener( 'load', function () { setupMarquee( node, mq, scale ); }, { once: true } );
				}
			} );
		}
	}

	function loadIframe( root ) {
		Array.prototype.forEach.call( root.querySelectorAll( 'iframe[data-src]' ), function ( f ) {
			if ( ! f.getAttribute( 'src' ) ) { f.setAttribute( 'src', f.getAttribute( 'data-src' ) ); }
		} );
	}

	function playVideo( v ) {
		if ( ! v ) { return; }
		if ( v.getAttribute( 'data-src-mobile' ) && w.innerWidth <= 767 && ! v._pxsMob ) {
			v._pxsMob = true;
			v.src = v.getAttribute( 'data-src-mobile' );
		}
		if ( v.hasAttribute( 'data-autoplay' ) ) {
			v.muted = v.hasAttribute( 'muted' ) || v.muted;
			var p = v.play();
			if ( p && p.catch ) { p.catch( function () {} ); }
		}
	}
	function pauseVideo( v ) { if ( v && ! v.paused ) { v.pause(); } }

	/* ------------------------------------------------------------------
	 * 要素
	 * ------------------------------------------------------------------ */
	function El( scene, c, node ) {
		this.s = scene;
		this.c = c;
		this.node = node;
		this.anim = node.querySelector( '.pxs-anim' );
		this.loop = node.querySelector( '.pxs-loop' );
		this.content = node.querySelector( '.pxs-content' );
		this.video = node.querySelector( 'video' );
		this.state = 'out';
		this.scrubKey = null;
		this.chars = null;

		if ( scene.reduce ) {
			c.enter = Object.assign( {}, c.enter, { type: c.enter.type === 'none' ? 'none' : 'fade', mode: 'time', duration: 400, delay: 0, split: 'none' } );
			c.exit = Object.assign( {}, c.exit, { type: c.exit.type === 'none' ? 'none' : 'fade', mode: 'time', duration: 300, delay: 0 } );
			c.loop = Object.assign( {}, c.loop, { type: 'none' } );
		}
		if ( c.type === 'text' && c.enter.split && c.enter.split !== 'none' && c.enter.mode !== 'scroll' && c.enter.type !== 'none' ) {
			this.chars = splitText( this.content, c.enter.split );
		}
		node.classList.add( 'pxs-hidden' );
	}

	El.prototype.easingFor = function ( a ) {
		if ( /^typewriter/.test( a.type ) ) {
			var n = clamp( ( this.content.textContent || '' ).trim().length, 4, 80 );
			return 'steps(' + n + ', end)';
		}
		return ease( a.easing );
	};

	El.prototype.update = function ( pc ) {
		var c = this.c;
		var inRange = this.s.seen && pc >= c.start && pc <= c.end;
		var enterScroll = c.enter.mode === 'scroll' && c.enter.type !== 'none';
		var exitScroll = c.exit.mode === 'scroll' && c.exit.type !== 'none';

		if ( inRange ) {
			var xs = c.end - c.exit.length;
			var es = c.start + c.enter.length;
			if ( this.state !== 'in' ) { this.show( ! enterScroll ); }
			if ( exitScroll && pc > xs && c.exit.length > 0 ) {
				this.scrub( 'exit', ( pc - xs ) / c.exit.length );
			} else if ( enterScroll && pc < es && c.enter.length > 0 ) {
				this.scrub( 'enter', ( pc - c.start ) / c.enter.length );
			} else if ( this.scrubKey ) {
				this.scrubKey = null;
				stop( this.anim );
			}
		} else if ( this.state === 'in' ) {
			var before = pc < c.start || ! this.s.seen;
			if ( ( ! before && exitScroll ) || ( before && enterScroll ) ) {
				this.hide( false );
			} else {
				this.hide( true, before && c.exit.mode === 'scroll' );
			}
		}

		this.parallax( pc );
	};

	El.prototype.show = function ( animate ) {
		var c = this.c;
		var self = this;
		this.state = 'in';
		this.node.classList.remove( 'pxs-hidden' );
		this.startLoop();
		if ( this.video ) { playVideo( this.video ); }
		loadIframe( this.node );

		if ( ! animate || c.enter.type === 'none' ) {
			stop( this.anim );
			return;
		}
		this.anim.style.setProperty( '--d', ( c.enter.dist != null ? c.enter.dist : 60 ) + 'px' );
		if ( this.chars && this.chars.length ) {
			stop( this.anim );
			var ez = this.easingFor( c.enter );
			this.chars.forEach( function ( ch, i ) {
				ch.style.setProperty( '--d', ( c.enter.dist != null ? c.enter.dist : 60 ) + 'px' );
				play( ch, 'pxs-in-' + c.enter.type, c.enter.duration, ez, c.enter.delay + i * c.enter.stagger, false, i === self.chars.length - 1 ? function () {
					self.chars.forEach( function ( x ) { stop( x ); } );
				} : null );
			} );
		} else {
			play( this.anim, 'pxs-in-' + c.enter.type, c.enter.duration, this.easingFor( c.enter ), c.enter.delay, false, function () {
				if ( self.state === 'in' && ! self.scrubKey ) { stop( self.anim ); }
			} );
		}
	};

	/**
	 * @param {boolean} animate     退出アニメーションを再生するか
	 * @param {boolean} reverseEnter 退出の代わりに登場アニメーションを逆再生するか
	 */
	El.prototype.hide = function ( animate, reverseEnter ) {
		var self = this;
		var c = this.c;
		this.state = 'out';
		this.scrubKey = null;
		if ( this.chars ) { this.chars.forEach( function ( x ) { stop( x ); } ); }
		var a = reverseEnter ? c.enter : c.exit;
		var fin = function () {
			if ( self.state !== 'out' ) { return; }
			self.node.classList.add( 'pxs-hidden' );
			stop( self.anim );
			self.stopLoop();
			if ( self.video ) { pauseVideo( self.video ); }
		};
		if ( ! animate || a.type === 'none' ) { fin(); return; }
		this.anim.style.setProperty( '--d', ( a.dist != null ? a.dist : 60 ) + 'px' );
		play( this.anim, 'pxs-in-' + a.type, a.duration, this.easingFor( a ), a.delay, true, fin );
	};

	El.prototype.scrub = function ( which, t ) {
		var a = this.c[ which ];
		var key = which + ':' + a.type;
		t = clamp( t, 0, 1 );
		if ( this.scrubKey !== key ) {
			this.scrubKey = key;
			if ( this.chars ) { this.chars.forEach( function ( x ) { stop( x ); } ); }
			stop( this.anim );
			this.anim.style.setProperty( '--d', ( a.dist != null ? a.dist : 60 ) + 'px' );
			this.anim.style.animation = 'pxs-in-' + a.type + ' 1000ms ' + this.easingFor( a ) + ' 0ms 1 ' + ( which === 'exit' ? 'reverse' : 'normal' ) + ' both paused';
			this.anims = this.anim.getAnimations ? this.anim.getAnimations() : null;
		}
		if ( this.anims && this.anims.length ) {
			this.anims[ 0 ].currentTime = t * 1000;
		} else {
			this.anim.style.animationDelay = ( -t * 1000 ) + 'ms';
		}
	};

	El.prototype.startLoop = function () {
		var l = this.c.loop;
		if ( ! l || ! l.type || l.type === 'none' ) { return; }
		var def = LOOP[ l.type ] || { dur: 3000, ease: 'ease-in-out' };
		var dur = l.duration > 0 ? l.duration : def.dur;
		this.loop.style.setProperty( '--a', l.strength != null ? l.strength : 1 );
		if ( l.type === 'shine' ) {
			this.loop.classList.add( 'pxs-shine' );
			this.loop.style.setProperty( '--shine-dur', dur + 'ms' );
			return;
		}
		if ( this.loopOn ) { return; }
		this.loopOn = true;
		this.loop.style.animation = 'pxs-loop-' + l.type + ' ' + dur + 'ms ' + def.ease + ' ' + ( l.delay || 0 ) + 'ms infinite';
	};

	El.prototype.stopLoop = function () {
		this.loopOn = false;
		this.loop.style.animation = '';
		this.loop.classList.remove( 'pxs-shine' );
	};

	El.prototype.parallax = function ( pc ) {
		var px = this.c.parallax;
		if ( ! px ) { return; }
		var has = px.y || px.x || px.rotate || px.scale || ( px.opacity && px.opacity !== 'none' );
		if ( ! has ) { return; }
		var c = this.c;
		var span = Math.max( c.end - c.start, 0.0001 );
		var lp = clamp( ( pc - c.start ) / span, 0, 1 );
		var g = this.s.speed;
		var dy = ( 0.5 - lp ) * ( px.y || 0 ) / 100 * this.s.stageH * g;
		var dx = ( lp - 0.5 ) * ( px.x || 0 ) / 100 * this.s.stageW * g;
		var r = ( lp - 0.5 ) * ( px.rotate || 0 ) * g;
		var sc = Math.max( 0, 1 + ( lp - 0.5 ) * ( px.scale || 0 ) / 100 * g );
		this.node.style.transform = 'translate3d(' + dx.toFixed( 2 ) + 'px,' + dy.toFixed( 2 ) + 'px,0) rotate(' + r.toFixed( 2 ) + 'deg) scale(' + sc.toFixed( 4 ) + ')';
		if ( px.opacity && px.opacity !== 'none' ) {
			var o = 1;
			if ( px.opacity === 'in' ) { o = clamp( lp * 3, 0, 1 ); }
			if ( px.opacity === 'out' ) { o = clamp( ( 1 - lp ) * 3, 0, 1 ); }
			if ( px.opacity === 'inout' ) { o = clamp( Math.min( lp, 1 - lp ) * 4, 0, 1 ); }
			this.node.style.opacity = o.toFixed( 3 );
		}
	};

	El.prototype.reset = function () {
		this.state = 'out';
		this.scrubKey = null;
		stop( this.anim );
		this.stopLoop();
		if ( this.chars ) { this.chars.forEach( function ( x ) { stop( x ); } ); }
		this.node.classList.add( 'pxs-hidden' );
		this.node.style.transform = '';
		this.node.style.opacity = '';
		if ( this.video ) { pauseVideo( this.video ); }
	};

	/* ------------------------------------------------------------------
	 * シーン
	 * ------------------------------------------------------------------ */
	function Scene( root, opts ) {
		opts = opts || {};
		var self = this;
		this.root = root;
		this.manual = !! opts.manual;
		var cfgNode = root.querySelector( 'script.pxs-config' );
		this.cfg = opts.config || ( cfgNode ? JSON.parse( cfgNode.textContent ) : null );
		if ( ! this.cfg ) { return; }
		this.set = this.cfg.settings || {};
		this.stage = root.querySelector( '.pxs-stage' );
		this.reduce = ! this.manual && reducedMotion && this.set.reduceMotion !== false;
		this.speed = this.reduce ? 0 : ( this.set.speed != null ? this.set.speed : 1 );
		this.p = 0;
		this.target = 0;
		this.cur = -1;
		this.z = 1;
		this.seen = this.manual;
		this.device = opts.device || 'desktop';
		this.stageW = opts.stageW || 0;
		this.stageH = opts.stageH || 0;
		this.scale = opts.scale || 1;
		root.classList.add( 'pxs-js' );
		if ( this.reduce ) { root.classList.add( 'pxs-reduce' ); }

		this.els = [];
		( this.cfg.elements || [] ).forEach( function ( c ) {
			var n = root.querySelector( '[data-pxs-id="' + c.id + '"]' );
			if ( n ) { self.els.push( new El( self, JSON.parse( JSON.stringify( c ) ), n ) ); }
		} );

		this.bgNodes = Array.prototype.slice.call( root.querySelectorAll( '.pxs-bg' ) );
		this.bgs = ( this.cfg.backgrounds || [] ).map( function ( b, i ) {
			var n = self.bgNodes[ i ];
			return n ? { c: b, node: n, media: n.querySelector( '.pxs-bg-media' ), video: n.querySelector( 'video' ) } : null;
		} ).filter( Boolean );

		this.measure();
	}

	Scene.prototype.measure = function () {
		var root = this.root;
		var set = this.set;
		if ( ! this.manual ) {
			var ih = w.innerHeight;
			var bar = d.getElementById( 'wpadminbar' );
			var barH = ( bar && w.getComputedStyle( bar ).position === 'fixed' ) ? bar.offsetHeight : 0;
			this.offset = ( set.offset || 0 ) + barH;
			this.device = deviceFor( w.innerWidth );

			if ( set.fullWidth ) {
				// テーマ／コアのレイアウトCSSが !important で余白を指定する場合があるため important で上書き
				root.style.setProperty( 'max-width', 'none', 'important' );
				root.style.setProperty( 'width', d.documentElement.clientWidth + 'px', 'important' );
				root.style.setProperty( 'margin-left', '0px', 'important' );
				root.style.setProperty( 'margin-right', '0px', 'important' );
				var left = root.getBoundingClientRect().left;
				root.style.setProperty( 'margin-left', ( -left ) + 'px', 'important' );
			}
			this.stageH = Math.max( 100, ih - this.offset );
			this.stageW = root.clientWidth;
			var len = set.length;
			if ( this.device === 'tablet' ) { len = set.lengthTablet || set.length; }
			if ( this.device === 'mobile' ) { len = set.lengthMobile || set.lengthTablet || set.length; }
			this.dist = Math.max( 0, len / 100 * ih );
			root.style.height = ( this.stageH + this.dist ) + 'px';
			root.style.setProperty( '--pxs-stage-h', this.stageH + 'px' );
			root.style.setProperty( '--pxs-offset', this.offset + 'px' );
			this.scale = set.autoScale !== false ? this.stageW / DESIGN[ this.device ] : 1;
		}
		this.stage.style.setProperty( '--pxs-scale', this.scale.toFixed( 4 ) );

		var self = this;
		this.els.forEach( function ( e ) {
			if ( e.c.type === 'marquee' ) { setupMarquee( e.node, e.c.marquee || {}, self.scale ); }
		} );
	};

	/** スクロール位置から目標進捗を読み取り、ステージの固定を切り替える。 */
	Scene.prototype.read = function () {
		var r = this.root.getBoundingClientRect();
		var ih = w.innerHeight;
		var top = r.top - this.offset;
		this.target = this.dist > 0 ? clamp( -top / this.dist, 0, 1 ) : 0;

		var pin = top > 0 ? 'before' : ( -top >= this.dist ? 'after' : 'pinned' );
		if ( pin !== this.pin ) {
			this.pin = pin;
			this.root.classList.toggle( 'is-pinned', pin === 'pinned' );
			this.root.classList.toggle( 'is-after', pin === 'after' );
		}
		if ( pin === 'pinned' && ! this.set.fullWidth ) {
			this.stage.style.left = r.left + 'px';
			this.stage.style.width = r.width + 'px';
		} else if ( this.stage.style.width ) {
			this.stage.style.left = '';
			this.stage.style.width = '';
		}

		var visible = r.bottom > 0 && r.top < ih;
		this.root.classList.toggle( 'is-offscreen', ! visible );
		if ( r.top < ih * 0.8 && r.bottom > ih * 0.2 ) { this.seen = true; }
		if ( r.top >= ih ) { this.seen = false; }
		this.visible = visible;
	};

	/** 1フレーム進める。続きが必要なら true。 */
	Scene.prototype.step = function () {
		if ( ! this.manual ) { this.read(); }
		var sm = this.manual ? 0 : clamp( this.set.smooth || 0, 0, 0.95 );
		if ( sm > 0 && this.inited ) {
			this.p += ( this.target - this.p ) * ( 1 - sm );
			if ( Math.abs( this.target - this.p ) < 0.0002 ) { this.p = this.target; }
		} else {
			this.p = this.target;
		}
		this.render( this.p );
		this.inited = true;
		return this.p !== this.target;
	};

	Scene.prototype.render = function ( p ) {
		var pc = p * 100;
		var self = this;

		// 背景
		var idx = 0;
		for ( var i = 0; i < this.bgs.length; i++ ) {
			if ( this.bgs[ i ].c.start <= pc + 1e-6 ) { idx = i; }
		}
		if ( idx !== this.cur ) { this.switchBg( idx, this.cur !== -1 ); }
		this.bgs.forEach( function ( b, i ) {
			if ( i === self.cur || b.node.classList.contains( 'is-leaving' ) ) { self.bgMotion( b, p ); }
		} );

		// 要素
		this.els.forEach( function ( e ) { e.update( pc ); } );
	};

	Scene.prototype.bgMotion = function ( b, p ) {
		var m = b.c.motion;
		if ( ! m || m === 'none' || m === 'kenburns' || this.reduce ) { return; }
		var k = ( b.c.motionStrength != null ? b.c.motionStrength : 50 ) / 100;
		var t = '';
		if ( m === 'parallax' ) { t = 'translate3d(0,' + ( ( 0.5 - p ) * 20 * k ).toFixed( 3 ) + '%,0)'; }
		if ( m === 'drift' ) { t = 'translate3d(' + ( ( p - 0.5 ) * 12 * k ).toFixed( 3 ) + '%,' + ( ( 0.5 - p ) * 20 * k ).toFixed( 3 ) + '%,0)'; }
		if ( m === 'zoom-in' ) { t = 'scale(' + ( 1 + p * 0.5 * k ).toFixed( 4 ) + ')'; }
		if ( m === 'zoom-out' ) { t = 'scale(' + ( 1 + ( 1 - p ) * 0.5 * k ).toFixed( 4 ) + ')'; }
		b.media.style.transform = t;
	};

	Scene.prototype.switchBg = function ( idx, animate ) {
		var self = this;
		var next = this.bgs[ idx ];
		var prev = this.bgs[ this.cur ];
		this.cur = idx;
		if ( ! next ) { return; }
		var c = next.c;
		var tr = this.reduce ? 'fade' : ( c.transition || 'fade' );
		var dur = this.reduce ? 300 : ( c.duration != null ? c.duration : 1000 );
		var ez = ease( c.easing );
		var token = ( this.bgToken = ( this.bgToken || 0 ) + 1 );

		if ( prev && prev !== next ) {
			prev.node.classList.add( 'is-leaving' );
			prev.node.classList.remove( 'is-active' );
		}
		next.node.classList.remove( 'is-leaving' );
		next.node.classList.add( 'is-active' );
		next.node.classList.toggle( 'pxs-blinds', tr === 'blinds' );
		this.z++;
		next.node.style.zIndex = this.z;
		if ( prev && BG_OUT_ON_TOP[ tr ] ) { prev.node.style.zIndex = this.z + 1; }

		if ( next.video ) { playVideo( next.video ); }
		loadIframe( next.node );

		var cleanup = function () {
			if ( token !== self.bgToken ) { return; }
			self.bgs.forEach( function ( b, i ) {
				if ( i !== self.cur ) {
					b.node.classList.remove( 'is-leaving', 'is-active', 'pxs-blinds' );
					stop( b.node );
					if ( b.video ) { pauseVideo( b.video ); }
				}
			} );
			stop( next.node );
			next.node.classList.remove( 'pxs-blinds' );
		};

		if ( ! animate || tr === 'none' || dur <= 0 || ! prev ) {
			stop( next.node );
			cleanup();
			return;
		}
		play( next.node, 'pxs-bgin-' + tr, dur, ez, 0, false, cleanup );
		if ( prev && BG_OUT[ tr ] ) {
			play( prev.node, 'pxs-bgout-' + BG_OUT[ tr ], dur, ez, 0, false, null );
		}
	};

	/** エディタから進捗を指定（manual モード）。 */
	Scene.prototype.setProgress = function ( p ) {
		this.target = clamp( p, 0, 1 );
		this.p = this.target;
		this.render( this.p );
	};

	Scene.prototype.destroy = function () {
		this.els.forEach( function ( e ) { e.reset(); } );
		this.bgs.forEach( function ( b ) {
			stop( b.node );
			b.node.classList.remove( 'is-active', 'is-leaving', 'pxs-blinds' );
			b.node.style.zIndex = '';
			b.media.style.transform = '';
			if ( b.video ) { pauseVideo( b.video ); }
		} );
		var i = scenes.indexOf( this );
		if ( i > -1 ) { scenes.splice( i, 1 ); }
	};

	/* ------------------------------------------------------------------
	 * グローバルループ
	 * ------------------------------------------------------------------ */
	var scenes = [];
	var ticking = false;

	function frame() {
		ticking = false;
		var more = false;
		scenes.forEach( function ( s ) { if ( s.step() ) { more = true; } } );
		if ( more ) { request(); }
	}
	function request() {
		if ( ! ticking ) {
			ticking = true;
			w.requestAnimationFrame( frame );
		}
	}

	var lastW = w.innerWidth;
	var lastH = w.innerHeight;
	var rzTimer;
	function onResize() {
		clearTimeout( rzTimer );
		rzTimer = setTimeout( function () {
			// モバイルのアドレスバー伸縮による小さな高さ変化は無視
			var dw = Math.abs( w.innerWidth - lastW );
			var dh = Math.abs( w.innerHeight - lastH );
			if ( dw === 0 && dh < 120 && ( 'ontouchstart' in w ) ) { return; }
			lastW = w.innerWidth;
			lastH = w.innerHeight;
			scenes.forEach( function ( s ) { s.measure(); } );
			request();
		}, 120 );
	}

	function init( ctx ) {
		var list = ( ctx || d ).querySelectorAll( '.pxs-scene' );
		Array.prototype.forEach.call( list, function ( root ) {
			if ( root._pxs ) { return; }
			var s = new Scene( root );
			if ( ! s.cfg ) { return; }
			root._pxs = s;
			scenes.push( s );
		} );
		request();
	}

	w.addEventListener( 'scroll', request, { passive: true } );
	w.addEventListener( 'resize', onResize );
	w.addEventListener( 'load', function () {
		scenes.forEach( function ( s ) { s.measure(); } );
		request();
	} );

	if ( d.readyState === 'loading' ) {
		d.addEventListener( 'DOMContentLoaded', function () { init(); } );
	} else {
		init();
	}

	w.PXS = {
		init: init,
		Scene: Scene,
		play: play,
		stop: stop,
		ease: ease,
		loopDef: function ( k ) { return LOOP[ k ]; },
		setupMarquee: setupMarquee,
		splitText: splitText
	};
} )( window, document );
