/**
 * Parallax Studio - 専用ビジュアルエディタ
 */
( function ( $ ) {
	'use strict';

	const B = window.PXS_EDITOR;
	const P = window.PXS_PRESETS;
	const R = window.PXS;
	if ( ! B || ! P || ! R ) { return; }
	const M = B.maps;

	const DEV = {
		desktop: { w: 1440, h: 810, label: 'PC', icon: 'desktop' },
		tablet: { w: 768, h: 1024, label: 'タブレット', icon: 'tablet' },
		mobile: { w: 375, h: 720, label: 'スマホ', icon: 'smartphone' },
	};
	const TYPE_LABEL = { text: 'テキスト', image: '画像', video: '動画', marquee: '横スクロール', shape: '図形' };
	const TYPE_ICON = { text: 'editor-paragraph', image: 'format-image', video: 'video-alt3', marquee: 'leftright', shape: 'marker' };
	const BG_TYPE = { color: '単色', gradient: 'グラデーション', image: '画像', video: '動画' };
	const GRADIENTS = [
		'linear-gradient(160deg, #0f172a 0%, #1e3a8a 100%)',
		'linear-gradient(160deg, #3b0764 0%, #be185d 100%)',
		'linear-gradient(135deg, #f97316 0%, #db2777 100%)',
		'linear-gradient(180deg, #022c22 0%, #059669 100%)',
		'linear-gradient(180deg, #fef3c7 0%, #fda4af 100%)',
		'linear-gradient(135deg, #e0f2fe 0%, #a5b4fc 100%)',
		'linear-gradient(180deg, #000000 0%, #434343 100%)',
		'radial-gradient(circle at 50% 30%, #312e81 0%, #020617 70%)',
		'radial-gradient(circle at 20% 80%, #f59e0b 0%, #7c2d12 60%, #1c1917 100%)',
		'conic-gradient(from 180deg at 50% 50%, #06b6d4, #8b5cf6, #ec4899, #06b6d4)',
	];

	/* ------------------------------------------------------------------
	 * ユーティリティ
	 * ------------------------------------------------------------------ */
	const h = ( s ) => String( s == null ? '' : s ).replace( /[&<>"']/g, ( c ) => ( { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ] ) );
	const lk = ( list, key ) => ( list || [] ).find( ( x ) => x[ 0 ] === key );
	const uid = ( p ) => p + Math.random().toString( 36 ).slice( 2, 7 ) + Date.now().toString( 36 ).slice( -4 );
	const clone = ( o ) => JSON.parse( JSON.stringify( o ) );
	const clamp = ( v, a, b ) => Math.min( b, Math.max( a, v ) );
	const rnd = ( v, n = 2 ) => Math.round( v * Math.pow( 10, n ) ) / Math.pow( 10, n );
	const isObj = ( v ) => v && typeof v === 'object' && ! Array.isArray( v );

	function deepMerge( a, b ) {
		const o = Object.assign( {}, a );
		Object.keys( b || {} ).forEach( ( k ) => {
			const bv = b[ k ];
			const av = a ? a[ k ] : undefined;
			o[ k ] = isObj( bv ) && isObj( av ) ? deepMerge( av, bv ) : bv;
		} );
		return o;
	}
	function getPath( obj, path ) {
		return path.split( '.' ).reduce( ( o, k ) => ( o == null ? undefined : o[ k ] ), obj );
	}
	function setPath( obj, path, v ) {
		const ks = path.split( '.' );
		let o = obj;
		for ( let i = 0; i < ks.length - 1; i++ ) {
			if ( o[ ks[ i ] ] == null ) { o[ ks[ i ] ] = /^\d+$/.test( ks[ i + 1 ] ) ? [] : {}; }
			o = o[ ks[ i ] ];
		}
		o[ ks[ ks.length - 1 ] ] = v;
	}
	function toHex( c ) {
		if ( /^#[0-9a-f]{6}$/i.test( c ) ) { return c; }
		if ( /^#[0-9a-f]{3}$/i.test( c ) ) { return '#' + c.slice( 1 ).split( '' ).map( ( x ) => x + x ).join( '' ); }
		const m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec( c || '' );
		if ( m ) { return '#' + [ m[ 1 ], m[ 2 ], m[ 3 ] ].map( ( x ) => ( '0' + ( +x ).toString( 16 ) ).slice( -2 ) ).join( '' ); }
		return '#000000';
	}

	/* ------------------------------------------------------------------
	 * 既定値
	 * ------------------------------------------------------------------ */
	const defAnim = ( type ) => ( { type, mode: 'time', duration: 900, delay: 0, easing: 'ease-out-cubic', length: 10, dist: 60, split: 'none', stagger: 50 } );
	function defEl( type ) {
		return {
			id: '', type, name: '', content: '', src: '', alt: '', poster: '', link: '', linkNew: false,
			video: { autoplay: true, loop: true, muted: true, controls: false },
			marquee: { items: [], dir: 'left', speed: 80, gap: 48, imgH: 140, pause: false },
			start: 0, end: 100,
			enter: defAnim( 'fade-up' ),
			exit: defAnim( 'fade' ),
			loop: { type: 'none', duration: 0, delay: 0, strength: 1 },
			parallax: { y: 0, x: 0, rotate: 0, scale: 0, opacity: 'none' },
			style: { color: '#ffffff', font: '', fw: '400', italic: false, lh: 1.5, ls: 0, align: 'left', vertical: false, orient: 'mixed', bg: '', pad: 0, radius: 0, bw: 0, bc: '#ffffff', shadow: 'none', tshadow: 'none', filter: 'none', blend: 'normal', opacity: 1, fit: 'cover' },
			layout: { desktop: { x: 10, y: 10, w: 40, h: 0, r: 0, fs: type === 'text' ? 32 : 24, hidden: false }, tablet: {}, mobile: {} },
			z: 1,
		};
	}
	function normEl( e ) {
		const o = deepMerge( defEl( e.type ), e );
		[ 'tablet', 'mobile' ].forEach( ( d ) => { if ( ! isObj( o.layout[ d ] ) ) { o.layout[ d ] = {}; } } );
		if ( ! Array.isArray( o.marquee.items ) ) { o.marquee.items = []; }
		return o;
	}
	function defBg() {
		return {
			id: uid( 'bg' ), type: 'color', color: '#1f2937', gradient: GRADIENTS[ 0 ], image: '', imageMobile: '', video: '', videoMobile: '', poster: '',
			size: 'cover', position: 'center center', overlay: '#000000', overlayOpacity: 0, start: 0,
			transition: 'fade', duration: 1000, easing: 'ease-in-out', motion: 'none', motionStrength: 50,
		};
	}

	const ADD = {
		heading: { label: '見出し', icon: 'heading', make: () => ( { type: 'text', name: '見出し', content: '見出しテキスト', style: { fw: '700', align: 'center', font: 'noto-sans-jp' }, layout: { desktop: { x: 20, y: 42, w: 60, fs: 64 }, mobile: { x: 5, w: 90, fs: 32 } }, enter: { type: 'fade-up' } } ) },
		text: { label: 'テキスト', icon: 'editor-paragraph', make: () => ( { type: 'text', name: 'テキスト', content: '<p>ここに文章を入力します。ダブルクリックで直接編集できます。</p>', style: { lh: 1.9 }, layout: { desktop: { x: 30, y: 42, w: 40, fs: 20 }, mobile: { x: 8, w: 84, fs: 16 } }, enter: { type: 'blur-up' } } ) },
		vertical: { label: '縦書き', icon: 'editor-textcolor', make: () => ( { type: 'text', name: '縦書き', content: '縦書きのテキスト', style: { vertical: true, font: 'shippori-mincho', ls: 0.15, lh: 1.8 }, layout: { desktop: { x: 46, y: 18, w: 8, h: 64, fs: 36 }, mobile: { x: 40, w: 20, fs: 28 } }, enter: { type: 'clip-down', duration: 1400 } } ) },
		image: { label: '画像', icon: 'format-image', media: 'image', make: () => ( { type: 'image', name: '画像', layout: { desktop: { x: 35, y: 25, w: 30 }, mobile: { x: 10, w: 80 } }, enter: { type: 'zoom-in' } } ) },
		video: { label: '動画', icon: 'video-alt3', media: 'video', make: () => ( { type: 'video', name: '動画', layout: { desktop: { x: 25, y: 20, w: 50 }, mobile: { x: 5, w: 90 } }, enter: { type: 'fade' } } ) },
		marquee: { label: '横スクロール文字', icon: 'leftright', make: () => ( { type: 'marquee', name: '横スクロール文字', marquee: { items: [ { type: 'text', text: 'PARALLAX STUDIO ✦ SCROLL STORY ✦' } ], dir: 'left', speed: 90 }, style: { fw: '800', font: 'montserrat' }, layout: { desktop: { x: 0, y: 78, w: 100, fs: 72 }, mobile: { fs: 40 } }, enter: { type: 'fade' } } ) },
		marqueeImg: { label: '横スクロール画像', icon: 'images-alt2', media: 'images', make: () => ( { type: 'marquee', name: '横スクロール画像', marquee: { items: [], dir: 'left', speed: 60, gap: 24, imgH: 240 }, layout: { desktop: { x: 0, y: 32, w: 100 }, mobile: {} }, enter: { type: 'fade' } } ) },
		shape: { label: '図形・ライン', icon: 'marker', make: () => ( { type: 'shape', name: '図形', style: { bg: '#ffffff' }, layout: { desktop: { x: 40, y: 50, w: 20, h: 0.5 } }, enter: { type: 'scale-x', duration: 1200 } } ) },
	};

	/* ------------------------------------------------------------------
	 * 状態
	 * ------------------------------------------------------------------ */
	const S = {
		title: B.title || '',
		scene: B.scene,
		device: 'desktop',
		sel: { k: 'scene' },
		ph: 0,
		tab: 'layout',
		dirty: false,
		live: false,
		hideOut: false,
		scale: 1,
		clip: null,
		playing: false,
		editing: null,
		rt: null,
	};
	S.scene.elements = ( S.scene.elements || [] ).map( normEl );
	S.scene.backgrounds = ( S.scene.backgrounds || [] ).map( ( b ) => deepMerge( defBg(), b ) );
	if ( ! S.scene.backgrounds.length ) { S.scene.backgrounds.push( defBg() ); }

	let undoStack = [];
	let redoStack = [];
	let lastSnap = JSON.stringify( S.scene );
	let histTimer = 0;

	const findEl = ( id ) => S.scene.elements.find( ( e ) => e.id === id );
	const findBg = ( id ) => S.scene.backgrounds.find( ( b ) => b.id === id );
	const selEl = () => ( S.sel.k === 'el' ? findEl( S.sel.id ) : null );
	const selBg = () => ( S.sel.k === 'bg' ? findBg( S.sel.id ) : null );
	const sortedEls = () => S.scene.elements.slice().sort( ( a, b ) => b.z - a.z );
	const maxZ = () => S.scene.elements.reduce( ( m, e ) => Math.max( m, e.z ), 0 );
	const elName = ( el ) => el.name || TYPE_LABEL[ el.type ];
	function sortBgs() {
		S.scene.backgrounds.sort( ( a, b ) => a.start - b.start );
		S.scene.backgrounds[ 0 ].start = 0;
	}
	function activeBgIndex( pc ) {
		let idx = 0;
		S.scene.backgrounds.forEach( ( b, i ) => { if ( b.start <= pc + 1e-6 ) { idx = i; } } );
		return idx;
	}

	function getL( el, dev = S.device ) {
		const L = el.layout;
		const o = Object.assign( {}, L.desktop );
		if ( dev !== 'desktop' ) {
			Object.assign( o, L.tablet || {} );
			if ( dev === 'mobile' ) { Object.assign( o, L.mobile || {} ); }
		}
		return o;
	}
	function setL( el, patch ) {
		Object.keys( patch ).forEach( ( k ) => { if ( typeof patch[ k ] === 'number' ) { patch[ k ] = rnd( patch[ k ], 2 ); } } );
		if ( S.device === 'desktop' ) {
			Object.assign( el.layout.desktop, patch );
		} else {
			el.layout[ S.device ] = Object.assign( {}, el.layout[ S.device ] || {}, patch );
		}
	}
	const hasOverride = ( el ) => S.device !== 'desktop' && Object.keys( el.layout[ S.device ] || {} ).length > 0;

	/* ------------------------------------------------------------------
	 * マークアップ（PHP の PXS_Render と同じ構造）
	 * ------------------------------------------------------------------ */
	function contentStyle( el ) {
		const s = el.style;
		const css = [];
		if ( el.type !== 'image' && el.type !== 'video' ) {
			if ( s.color ) { css.push( 'color:' + s.color ); }
			const f = lk( M.fonts, s.font );
			if ( f && f[ 2 ] ) { css.push( 'font-family:' + f[ 2 ] ); }
			css.push( 'font-weight:' + s.fw );
			if ( s.italic ) { css.push( 'font-style:italic' ); }
			css.push( 'line-height:' + s.lh );
			if ( s.ls ) { css.push( 'letter-spacing:' + s.ls + 'em' ); }
			css.push( 'text-align:' + s.align );
			if ( s.vertical ) { css.push( 'writing-mode:vertical-rl' ); css.push( 'text-orientation:' + s.orient ); }
			const ts = lk( M.textShadows, s.tshadow );
			if ( ts && ts[ 2 ] ) { css.push( 'text-shadow:' + ts[ 2 ] ); }
		}
		if ( s.bg ) { css.push( 'background:' + s.bg ); }
		if ( s.pad ) { css.push( 'padding:calc(' + s.pad + 'px * var(--pxs-scale,1))' ); }
		if ( s.radius ) { css.push( 'border-radius:calc(' + s.radius + 'px * var(--pxs-scale,1))' ); }
		if ( s.bw ) { css.push( 'border:calc(' + s.bw + 'px * var(--pxs-scale,1)) solid ' + ( s.bc || '#fff' ) ); }
		const sh = lk( M.shadows, s.shadow );
		if ( sh && sh[ 2 ] ) { css.push( 'box-shadow:' + sh[ 2 ] ); }
		const fl = lk( M.filters, s.filter );
		if ( fl && fl[ 2 ] ) { css.push( 'filter:' + fl[ 2 ] ); }
		if ( s.blend && s.blend !== 'normal' ) { css.push( 'mix-blend-mode:' + s.blend ); }
		if ( s.opacity < 1 ) { css.push( 'opacity:' + s.opacity ); }
		css.push( '--fit:' + s.fit );
		return css.join( ';' );
	}

	function embedUrl( url, o ) {
		let m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/.exec( url );
		if ( m ) {
			return 'https://www.youtube-nocookie.com/embed/' + m[ 1 ] + '?autoplay=' + ( o.autoplay ? 1 : 0 ) + '&mute=' + ( o.muted ? 1 : 0 ) + '&loop=' + ( o.loop ? 1 : 0 ) + '&playlist=' + m[ 1 ] + '&controls=' + ( o.controls ? 1 : 0 ) + '&playsinline=1&rel=0&modestbranding=1';
		}
		m = /vimeo\.com\/(?:video\/)?(\d+)/.exec( url );
		if ( m ) {
			return 'https://player.vimeo.com/video/' + m[ 1 ] + '?autoplay=' + ( o.autoplay ? 1 : 0 ) + '&muted=' + ( o.muted ? 1 : 0 ) + '&loop=' + ( o.loop ? 1 : 0 ) + ( o.controls ? '' : '&background=1' );
		}
		return '';
	}
	function videoHTML( url, poster, bg, fit, o ) {
		if ( ! url ) { return ''; }
		o = bg ? { autoplay: true, loop: true, muted: true, controls: false } : o;
		const em = embedUrl( url, o );
		if ( em ) {
			return `<div class="pxs-embed${ bg ? ' pxs-embed--bg' : '' }"><iframe src="${ h( em ) }" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" tabindex="-1"></iframe></div>`;
		}
		return `<video class="pxs-video" src="${ h( url ) }" muted loop playsinline autoplay${ poster ? ` poster="${ h( poster ) }"` : '' } style="object-fit:${ fit === 'contain' ? 'contain' : fit === 'fill' ? 'fill' : 'cover' }"></video>`;
	}
	function marqueeHTML( el ) {
		const m = el.marquee;
		let items = m.items.map( ( it ) => ( it.type === 'image'
			? ( it.src ? `<span class="pxs-mq-item pxs-mq-img"><img src="${ h( it.src ) }" alt=""></span>` : '' )
			: `<span class="pxs-mq-item pxs-mq-text">${ it.text }</span>` ) ).join( '' );
		if ( ! items ) { items = '<span class="pxs-mq-item pxs-mq-text">MARQUEE TEXT</span>'; }
		return `<div class="pxs-marquee pxs-mq-${ m.dir }${ m.pause ? ' pxs-mq-pause' : '' }" style="--mq-gap:${ m.gap };--mq-img:${ m.imgH };"><div class="pxs-mq-track"><div class="pxs-mq-group">${ items }</div></div></div>`;
	}
	function placeholder( icon, text ) {
		return `<div class="pxs-ed-ph"><span class="dashicons dashicons-${ icon }"></span><span>${ text }</span></div>`;
	}
	function elHTML( el, live ) {
		const L = getL( el );
		let style = `left:${ L.x }%;top:${ L.y }%;width:${ L.w }%;height:${ L.h > 0 ? L.h + '%' : 'auto' };--fs:${ L.fs };--r:${ L.r };z-index:${ el.z };`;
		if ( live && L.hidden ) { style += 'display:none;'; }
		const cls = `pxs-el pxs-el--${ el.type }${ L.hidden && ! live ? ' is-devhidden' : '' }${ live ? ' pxs-hidden' : '' }`;
		let c = '';
		switch ( el.type ) {
			case 'text': c = el.content || '<p class="pxs-ed-empty">（空のテキスト）</p>'; break;
			case 'image': c = el.src ? `<img src="${ h( el.src ) }" alt="${ h( el.alt ) }" draggable="false">` : placeholder( 'format-image', 'ダブルクリックで画像を選択' ); break;
			case 'video': c = el.src ? videoHTML( el.src, el.poster, false, el.style.fit, el.video ) : placeholder( 'video-alt3', 'ダブルクリックで動画を選択' ); break;
			case 'marquee': c = marqueeHTML( el ); break;
		}
		return `<div class="${ cls }" data-pxs-id="${ h( el.id ) }" style="${ style }"><div class="pxs-anim"><div class="pxs-loop"><div class="pxs-content" style="${ h( contentStyle( el ) ) }">${ c }</div></div></div></div>`;
	}
	function bgMediaStyle( bg ) {
		switch ( bg.type ) {
			case 'color': return `background:${ bg.color || 'transparent' };`;
			case 'gradient': return `background:${ bg.gradient };`;
			case 'image': {
				const img = S.device === 'mobile' && bg.imageMobile ? bg.imageMobile : bg.image;
				return img ? `background-image:url("${ encodeURI( img ) }");background-size:${ bg.size };background-position:${ bg.position };background-repeat:no-repeat;` : 'background:#222;';
			}
			case 'video': return `background-color:#000;${ bg.poster ? `background-image:url("${ encodeURI( bg.poster ) }");background-size:cover;background-position:center;` : '' }`;
		}
		return '';
	}
	function bgHTML( bg, i ) {
		const inner = bg.type === 'video' ? videoHTML( S.device === 'mobile' && bg.videoMobile ? bg.videoMobile : bg.video, bg.poster, true, bg.size ) : '';
		const ov = bg.overlayOpacity > 0 ? `<div class="pxs-bg-overlay" style="background:${ h( bg.overlay ) };opacity:${ bg.overlayOpacity }"></div>` : '';
		return `<div class="pxs-bg pxs-motion-${ bg.motion }" data-i="${ i }" data-bg="${ h( bg.id ) }"><div class="pxs-bg-media" style="${ h( bgMediaStyle( bg ) ) }">${ inner }</div>${ ov }</div>`;
	}
	function swatch( bg ) {
		switch ( bg.type ) {
			case 'color': return `background:${ bg.color }`;
			case 'gradient': return `background:${ bg.gradient }`;
			case 'image': return bg.image ? `background:#333 url("${ encodeURI( bg.image ) }") center/cover` : 'background:#333';
			case 'video': return bg.poster ? `background:#000 url("${ encodeURI( bg.poster ) }") center/cover` : 'background:#000';
		}
		return '';
	}

	/* ------------------------------------------------------------------
	 * 骨組み
	 * ------------------------------------------------------------------ */
	const $app = $( '#pxs-app' );
	$app.html( `
	<header class="pxs-top">
		<a class="pxs-icon-btn" href="${ h( B.listUrl ) }" title="シーン一覧へ戻る"><span class="dashicons dashicons-arrow-left-alt2"></span></a>
		<div class="pxs-brand"><span class="dashicons dashicons-images-alt2"></span>Parallax Studio</div>
		<input class="pxs-title" type="text" value="${ h( S.title ) }" placeholder="シーン名" aria-label="シーン名">
		<button type="button" class="pxs-sc" data-act="copy-sc" title="クリックでコピー">[parallax_scene id="${ B.postId }"]</button>
		<div class="pxs-devices" role="group" aria-label="表示デバイス">
			${ Object.keys( DEV ).map( ( d ) => `<button type="button" data-dev="${ d }" title="${ DEV[ d ].label }（${ DEV[ d ].w }×${ DEV[ d ].h }）"><span class="dashicons dashicons-${ DEV[ d ].icon }"></span><span class="pxs-dev-l">${ DEV[ d ].label }</span></button>` ).join( '' ) }
		</div>
		<div class="pxs-top-actions">
			<button type="button" class="pxs-icon-btn" data-act="undo" title="元に戻す (Ctrl+Z)"><span class="dashicons dashicons-undo"></span></button>
			<button type="button" class="pxs-icon-btn" data-act="redo" title="やり直す (Ctrl+Shift+Z)"><span class="dashicons dashicons-redo"></span></button>
			<button type="button" class="pxs-icon-btn" data-act="help" title="使い方・ショートカット"><span class="dashicons dashicons-editor-help"></span></button>
			<span class="pxs-save-status"></span>
			<button type="button" class="pxs-btn" data-act="preview"><span class="dashicons dashicons-visibility"></span>プレビュー</button>
			<button type="button" class="pxs-btn pxs-btn-primary" data-act="save"><span class="dashicons dashicons-saved"></span>保存</button>
		</div>
	</header>
	<div class="pxs-main">
		<aside class="pxs-left">
			<section class="pxs-panel">
				<h3>パーツを追加 <small>キャンバスへドラッグ</small></h3>
				<div class="pxs-palette">
					${ Object.keys( ADD ).map( ( k ) => `<div class="pxs-tile" draggable="true" data-add="${ k }" title="ドラッグして配置／クリックで中央に追加"><span class="dashicons dashicons-${ ADD[ k ].icon }"></span><span>${ ADD[ k ].label }</span></div>` ).join( '' ) }
				</div>
				<p class="pxs-hint">画像・動画ファイルをキャンバスへ直接ドロップしてもアップロードできます。</p>
			</section>
			<section class="pxs-panel pxs-panel-grow">
				<h3>レイヤー <small>ドラッグで重なり順</small></h3>
				<ul class="pxs-layers"></ul>
			</section>
			<section class="pxs-panel">
				<h3>背景 <button type="button" class="pxs-mini" data-act="bg-add">＋ 追加</button></h3>
				<ul class="pxs-bglist"></ul>
			</section>
			<button type="button" class="pxs-scene-btn" data-act="sel-scene"><span class="dashicons dashicons-admin-generic"></span>シーン設定（スクロール速度など）</button>
		</aside>
		<div class="pxs-center">
			<div class="pxs-canvas-wrap">
				<div class="pxs-texttools" hidden>
					<button type="button" data-cmd="bold" title="太字"><b>B</b></button>
					<button type="button" data-cmd="italic" title="斜体"><i>I</i></button>
					<button type="button" data-cmd="underline" title="下線"><u>U</u></button>
					<button type="button" data-cmd="strikeThrough" title="取り消し線"><s>S</s></button>
					<label class="pxs-tt-color" title="文字色"><span class="dashicons dashicons-art"></span><input type="color" data-cmd="foreColor" value="#ff3366"></label>
					<button type="button" data-cmd="createLink" title="リンク"><span class="dashicons dashicons-admin-links"></span></button>
					<button type="button" data-cmd="unlink" title="リンク解除"><span class="dashicons dashicons-editor-unlink"></span></button>
					<button type="button" data-cmd="removeFormat" title="書式クリア"><span class="dashicons dashicons-editor-removeformatting"></span></button>
					<button type="button" data-cmd="done" class="pxs-tt-done">完了</button>
				</div>
				<div class="pxs-holder">
					<div class="pxs-canvas pxs-ed-root">
						<div class="pxs-stage"><div class="pxs-bgs"></div><div class="pxs-els"></div></div>
						<div class="pxs-guides"></div>
					</div>
				</div>
				<div class="pxs-live-badge" hidden>アニメーション確認モード（キャンバスをクリックで編集に戻る）</div>
				<div class="pxs-drop-hint">ここにドロップ</div>
			</div>
			<div class="pxs-timeline"></div>
		</div>
		<aside class="pxs-right"><div class="pxs-insp"></div></aside>
	</div>
	<div class="pxs-toasts"></div>
	<div class="pxs-modal" hidden></div>
	` );

	const $canvas = $app.find( '.pxs-canvas' );
	const $holder = $app.find( '.pxs-holder' );
	const $wrap = $app.find( '.pxs-canvas-wrap' );
	const $stage = $canvas.find( '.pxs-stage' );
	const $bgs = $stage.find( '.pxs-bgs' );
	const $els = $stage.find( '.pxs-els' );
	const $guides = $canvas.find( '.pxs-guides' );
	const $tl = $app.find( '.pxs-timeline' );
	const $insp = $app.find( '.pxs-insp' );
	const $layers = $app.find( '.pxs-layers' );
	const $bglist = $app.find( '.pxs-bglist' );
	const $tt = $app.find( '.pxs-texttools' );
	const elNode = ( id ) => $els[ 0 ].querySelector( `[data-pxs-id="${ CSS.escape( id ) }"]` );

	/* ------------------------------------------------------------------
	 * 描画
	 * ------------------------------------------------------------------ */
	function fit() {
		const d = DEV[ S.device ];
		const w = $wrap[ 0 ].clientWidth - 48;
		const hh = $wrap[ 0 ].clientHeight - 48;
		S.scale = Math.max( 0.05, Math.min( w / d.w, hh / d.h, 1.25 ) );
		$holder.css( { width: d.w * S.scale, height: d.h * S.scale } );
		$canvas.css( { width: d.w, height: d.h, transform: `scale(${ S.scale })` } );
		$canvas[ 0 ].style.setProperty( '--inv', ( 1 / S.scale ).toFixed( 3 ) );
	}

	function renderCanvas() {
		if ( S.editing ) { return; }
		destroyLive();
		sortBgs();
		$bgs.html( S.scene.backgrounds.map( bgHTML ).join( '' ) );
		$els.html( S.scene.elements.map( ( e ) => elHTML( e, S.live ) ).join( '' ) );
		$stage[ 0 ].style.setProperty( '--pxs-scale', '1' );
		$canvas.css( 'background', S.scene.settings.stageBg || '#000' );
		$canvas.toggleClass( 'is-live', S.live ).toggleClass( 'hide-out', S.hideOut );
		$app.find( '.pxs-live-badge' ).prop( 'hidden', ! S.live );
		if ( S.live ) {
			S.rt = new R.Scene( $canvas[ 0 ], {
				manual: true,
				config: { settings: S.scene.settings, backgrounds: S.scene.backgrounds, elements: S.scene.elements },
				stageW: DEV[ S.device ].w,
				stageH: DEV[ S.device ].h,
				scale: 1,
				device: S.device,
			} );
			S.rt.setProgress( S.ph / 100 );
		} else {
			S.scene.elements.forEach( ( e ) => {
				if ( e.type === 'marquee' ) {
					const n = elNode( e.id );
					if ( n ) { R.setupMarquee( n, e.marquee, 1 ); }
				}
			} );
			updateCanvasState();
		}
	}
	function destroyLive() {
		if ( S.rt ) { S.rt.destroy(); S.rt = null; }
	}

	function updateCanvasState() {
		if ( S.live ) { if ( S.rt ) { S.rt.setProgress( S.ph / 100 ); } return; }
		const idx = activeBgIndex( S.ph );
		$bgs.children().each( function ( i ) {
			this.classList.toggle( 'is-active', i === idx );
			const v = this.querySelector( 'video' );
			if ( v ) { if ( i === idx ) { const p = v.play(); if ( p && p.catch ) { p.catch( () => {} ); } } else { v.pause(); } }
		} );
		S.scene.elements.forEach( ( e ) => {
			const n = elNode( e.id );
			if ( n ) { n.classList.toggle( 'is-out', S.ph < e.start || S.ph > e.end ); }
		} );
		updateSelection();
	}

	function updateSelection() {
		$els.find( '.pxs-ed-sel' ).remove();
		$els.find( '.is-selected' ).removeClass( 'is-selected' );
		const el = selEl();
		if ( ! el || S.live ) { return; }
		const n = elNode( el.id );
		if ( ! n ) { return; }
		n.classList.add( 'is-selected' );
		n.insertAdjacentHTML( 'beforeend', '<div class="pxs-ed-sel">' + [ 'nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w' ].map( ( d ) => `<i data-h="${ d }"></i>` ).join( '' ) + '</div>' );
	}

	function renderTimeline() {
		const ph = S.ph;
		const len = S.scene.settings.length;
		let ticks = '';
		for ( let i = 0; i <= 100; i += 5 ) {
			ticks += `<span class="pxs-tl-tick${ i % 10 === 0 ? ' major' : '' }" style="left:${ i }%">${ i % 10 === 0 ? `<em>${ i }</em>` : '' }</span>`;
		}
		const bgs = S.scene.backgrounds;
		const segs = bgs.map( ( b, i ) => {
			const end = i < bgs.length - 1 ? bgs[ i + 1 ].start : 100;
			const sel = S.sel.k === 'bg' && S.sel.id === b.id;
			return `<div class="pxs-tl-seg${ sel ? ' is-sel' : '' }" data-bg="${ h( b.id ) }" style="left:${ b.start }%;width:${ end - b.start }%;${ h( swatch( b ) ) }" title="背景 ${ i + 1 }"><span>${ i + 1 }</span></div>` +
				( i > 0 ? `<i class="pxs-tl-bgmark" data-bg="${ h( b.id ) }" style="left:${ b.start }%" title="ドラッグで切り替え位置を変更"></i>` : '' );
		} ).join( '' );
		const rows = sortedEls().map( ( el ) => {
			const span = Math.max( el.end - el.start, 0.0001 );
			const sel = S.sel.k === 'el' && S.sel.id === el.id;
			const enS = el.enter.mode === 'scroll' && el.enter.type !== 'none' ? `<b class="pxs-tl-en" style="width:${ Math.min( 100, el.enter.length / span * 100 ) }%"></b>` : '';
			const exS = el.exit.mode === 'scroll' && el.exit.type !== 'none' ? `<b class="pxs-tl-ex" style="width:${ Math.min( 100, el.exit.length / span * 100 ) }%"></b>` : '';
			return `<div class="pxs-tl-row${ sel ? ' is-sel' : '' }" data-el="${ h( el.id ) }">
				<div class="pxs-tl-label" data-el="${ h( el.id ) }"><span class="dashicons dashicons-${ TYPE_ICON[ el.type ] }"></span>${ h( elName( el ) ) }</div>
				<div class="pxs-tl-track"><div class="pxs-tl-bar t-${ el.type }" data-el="${ h( el.id ) }" style="left:${ el.start }%;width:${ el.end - el.start }%">${ enS }${ exS }<i class="pxs-tl-h" data-h="l"></i><i class="pxs-tl-h r" data-h="r"></i><span class="pxs-tl-bt">${ rnd( el.start, 1 ) }–${ rnd( el.end, 1 ) }%</span></div><div class="pxs-tl-ph" style="left:${ ph }%"></div></div>
			</div>`;
		} ).join( '' );

		$tl.html( `
			<div class="pxs-tl-top">
				<button type="button" class="pxs-btn pxs-btn-sm" data-act="play">${ S.playing ? '<span class="dashicons dashicons-controls-pause"></span>停止' : '<span class="dashicons dashicons-controls-play"></span>スクロール再生' }</button>
				<label class="pxs-tl-pos">位置 <input type="number" class="pxs-ph-input" min="0" max="100" step="0.5" value="${ rnd( ph, 1 ) }">%</label>
				<span class="pxs-tl-info">シーンの長さ：約 ${ rnd( len / 100, 1 ) } 画面分のスクロール</span>
				<label class="pxs-switch"><input type="checkbox" data-act="toggle-live" ${ S.live ? 'checked' : '' }><span></span>アニメーション確認</label>
				<label class="pxs-switch"><input type="checkbox" data-act="toggle-hideout" ${ S.hideOut ? 'checked' : '' }><span></span>範囲外の要素を隠す</label>
			</div>
			<div class="pxs-tl-body">
				<div class="pxs-tl-row pxs-tl-ruler"><div class="pxs-tl-label">スクロール位置</div><div class="pxs-tl-track" data-ruler="1">${ ticks }<div class="pxs-tl-ph" style="left:${ ph }%"><i></i></div></div></div>
				<div class="pxs-tl-row pxs-tl-bgrow"><div class="pxs-tl-label">背景</div><div class="pxs-tl-track">${ segs }<div class="pxs-tl-ph" style="left:${ ph }%"></div></div></div>
				${ rows || '<div class="pxs-tl-empty">要素を追加すると、ここに表示範囲のバーが並びます。バーをドラッグして「スクロールのどこで表示するか」を調整できます。</div>' }
			</div>` );
	}

	function renderLayers() {
		const list = sortedEls();
		if ( ! list.length ) {
			$layers.html( '<li class="pxs-empty">まだ要素がありません。<br>上のパーツをキャンバスへドラッグしてください。</li>' );
			return;
		}
		$layers.html( list.map( ( el ) => {
			const sel = S.sel.k === 'el' && S.sel.id === el.id;
			const L = getL( el );
			return `<li class="pxs-layer${ sel ? ' is-sel' : '' }" data-el="${ h( el.id ) }" draggable="true">
				<span class="dashicons dashicons-${ TYPE_ICON[ el.type ] }"></span>
				<span class="pxs-layer-name">${ h( elName( el ) ) }</span>
				${ L.hidden ? '<span class="pxs-badge">非表示</span>' : '' }
				${ hasOverride( el ) ? `<span class="pxs-badge pxs-badge-dev" title="${ DEV[ S.device ].label }用に個別調整あり">${ DEV[ S.device ].label }</span>` : '' }
				<button type="button" class="pxs-layer-del" data-act="del-el" data-id="${ h( el.id ) }" title="削除">×</button>
			</li>`;
		} ).join( '' ) );
	}

	function renderBgList() {
		$bglist.html( S.scene.backgrounds.map( ( b, i ) => {
			const sel = S.sel.k === 'bg' && S.sel.id === b.id;
			return `<li class="pxs-bgitem${ sel ? ' is-sel' : '' }" data-bg="${ h( b.id ) }"><span class="pxs-swatch" style="${ h( swatch( b ) ) }"></span><span class="pxs-bgitem-t">背景 ${ i + 1 }<small>${ BG_TYPE[ b.type ] }・${ rnd( b.start, 1 ) }% から</small></span></li>`;
		} ).join( '' ) );
	}

	function renderTop() {
		$app.find( '[data-dev]' ).each( function () { $( this ).toggleClass( 'is-on', this.getAttribute( 'data-dev' ) === S.device ); } );
		$app.find( '[data-act="undo"]' ).prop( 'disabled', ! undoStack.length && lastSnap === JSON.stringify( S.scene ) );
		$app.find( '[data-act="redo"]' ).prop( 'disabled', ! redoStack.length );
	}

	function renderAll() {
		fit();
		renderTop();
		renderCanvas();
		renderTimeline();
		renderLayers();
		renderBgList();
		renderInspector();
	}

	let pend = null;
	function schedule( o ) {
		pend = Object.assign( pend || {}, o );
		if ( schedule.raf ) { return; }
		schedule.raf = requestAnimationFrame( () => {
			schedule.raf = 0;
			const p = pend;
			pend = null;
			if ( p.canvas !== false ) { renderCanvas(); }
			if ( p.timeline !== false ) { renderTimeline(); }
			if ( p.layers !== false ) { renderLayers(); }
			if ( p.bgs !== false ) { renderBgList(); }
			if ( p.insp ) { renderInspector(); }
			renderTop();
		} );
	}

	function commit( o ) {
		S.dirty = true;
		$app.find( '.pxs-save-status' ).text( '未保存の変更があります' ).addClass( 'is-dirty' );
		schedule( o || {} );
		clearTimeout( histTimer );
		histTimer = setTimeout( pushHistory, 400 );
	}
	function pushHistory() {
		const snap = JSON.stringify( S.scene );
		if ( snap === lastSnap ) { return; }
		undoStack.push( lastSnap );
		if ( undoStack.length > 120 ) { undoStack.shift(); }
		lastSnap = snap;
		redoStack = [];
		renderTop();
	}
	function restore( snap ) {
		S.scene = JSON.parse( snap );
		if ( S.sel.k === 'el' && ! findEl( S.sel.id ) ) { S.sel = { k: 'scene' }; }
		if ( S.sel.k === 'bg' && ! findBg( S.sel.id ) ) { S.sel = { k: 'scene' }; }
		S.dirty = true;
		renderAll();
	}
	function undo() {
		if ( S.editing ) { finishTextEdit(); }
		clearTimeout( histTimer );
		pushHistory();
		if ( ! undoStack.length ) { return; }
		redoStack.push( lastSnap );
		lastSnap = undoStack.pop();
		restore( lastSnap );
	}
	function redo() {
		if ( ! redoStack.length ) { return; }
		undoStack.push( lastSnap );
		lastSnap = redoStack.pop();
		restore( lastSnap );
	}

	function select( sel ) {
		if ( S.editing ) { finishTextEdit(); }
		S.sel = sel;
		if ( sel.k === 'el' ) {
			const el = findEl( sel.id );
			if ( el && ( S.ph < el.start || S.ph > el.end ) ) { setPH( el.start + Math.min( 2, ( el.end - el.start ) / 2 ) ); }
		}
		if ( sel.k === 'bg' ) {
			const i = S.scene.backgrounds.findIndex( ( b ) => b.id === sel.id );
			if ( i > -1 && activeBgIndex( S.ph ) !== i ) { setPH( S.scene.backgrounds[ i ].start + 0.5 ); }
		}
		updateSelection();
		renderTimeline();
		renderLayers();
		renderBgList();
		renderInspector();
	}

	function setPH( v ) {
		S.ph = clamp( rnd( v, 2 ), 0, 100 );
		$tl.find( '.pxs-tl-ph' ).css( 'left', S.ph + '%' );
		const inp = $tl.find( '.pxs-ph-input' )[ 0 ];
		if ( inp && document.activeElement !== inp ) { inp.value = rnd( S.ph, 1 ); }
		updateCanvasState();
	}

	function toast( msg, type ) {
		const $t = $( `<div class="pxs-toast ${ type || '' }">${ h( msg ) }</div>` ).appendTo( $app.find( '.pxs-toasts' ) );
		setTimeout( () => $t.addClass( 'out' ), 2600 );
		setTimeout( () => $t.remove(), 3000 );
	}

	/* ------------------------------------------------------------------
	 * インスペクタ
	 * ------------------------------------------------------------------ */
	const optAttr = ( o ) => ( o.min != null ? ` min="${ o.min }"` : '' ) + ( o.max != null ? ` max="${ o.max }"` : '' ) + ` step="${ o.step || 1 }"`;
	const F = {
		num: ( label, k, v, o = {} ) => `<label class="pxs-f${ o.half ? ' half' : '' }"><span>${ label }</span><div class="pxs-f-in"><input type="number" data-k="${ k }" data-t="num" value="${ h( v ) }"${ optAttr( o ) }>${ o.unit ? `<em>${ o.unit }</em>` : '' }</div></label>`,
		range: ( label, k, v, o = {} ) => `<div class="pxs-f"><span>${ label }${ o.help ? `<i class="pxs-help" title="${ h( o.help ) }">?</i>` : '' }</span><div class="pxs-f-in pxs-range"><input type="range" data-k="${ k }" data-t="num" value="${ h( v ) }"${ optAttr( o ) }><input type="number" data-k="${ k }" data-t="num" value="${ h( v ) }"${ optAttr( o ) }>${ o.unit ? `<em>${ o.unit }</em>` : '' }</div></div>`,
		text: ( label, k, v, o = {} ) => `<label class="pxs-f${ o.half ? ' half' : '' }"><span>${ label }</span><div class="pxs-f-in"><input type="text" data-k="${ k }" data-t="text" value="${ h( v ) }" placeholder="${ h( o.ph || '' ) }"></div></label>`,
		area: ( label, k, v, o = {} ) => `<label class="pxs-f"><span>${ label }</span><textarea data-k="${ k }" data-t="text" rows="${ o.rows || 4 }" spellcheck="false">${ h( v ) }</textarea></label>`,
		select: ( label, k, v, opts, o = {} ) => {
			let html = '';
			if ( Array.isArray( opts ) ) {
				html = opts.map( ( x ) => `<option value="${ h( x[ 0 ] ) }"${ String( x[ 0 ] ) === String( v ) ? ' selected' : '' }>${ h( x[ 1 ] ) }</option>` ).join( '' );
			} else {
				html = Object.keys( opts ).map( ( g ) => g === '' ? opts[ g ].map( ( x ) => `<option value="${ h( x[ 0 ] ) }"${ x[ 0 ] === v ? ' selected' : '' }>${ h( x[ 1 ] ) }</option>` ).join( '' )
					: `<optgroup label="${ h( g ) }">${ opts[ g ].map( ( x ) => `<option value="${ h( x[ 0 ] ) }"${ x[ 0 ] === v ? ' selected' : '' }>${ h( x[ 1 ] ) }</option>` ).join( '' ) }</optgroup>` ).join( '' );
			}
			return `<label class="pxs-f${ o.half ? ' half' : '' }"><span>${ label }</span><div class="pxs-f-in"><select data-k="${ k }" data-t="${ o.num ? 'num' : 'text' }"${ o.rerender ? ' data-rerender="1"' : '' }>${ html }</select></div></label>`;
		},
		check: ( label, k, v, o = {} ) => `<label class="pxs-check${ o.half ? ' half' : '' }"><input type="checkbox" data-k="${ k }" data-t="check"${ v ? ' checked' : '' }${ o.rerender ? ' data-rerender="1"' : '' }><span>${ label }</span></label>`,
		color: ( label, k, v, o = {} ) => `<div class="pxs-f${ o.half ? ' half' : '' }"><span>${ label }</span><div class="pxs-f-in pxs-color"><input type="color" data-k="${ k }" data-t="text" value="${ toHex( v ) }"><input type="text" data-k="${ k }" data-t="text" value="${ h( v ) }" placeholder="${ o.ph || '#ffffff / rgba()' }"></div></div>`,
		seg: ( label, k, v, opts, o = {} ) => `<div class="pxs-f"><span>${ label }</span><div class="pxs-seg">${ opts.map( ( x ) => `<button type="button" data-seg="${ k }" data-v="${ h( x[ 0 ] ) }" class="${ String( x[ 0 ] ) === String( v ) ? 'is-on' : '' }"${ o.rerender ? ' data-rerender="1"' : '' } title="${ h( x[ 2 ] || x[ 1 ] ) }">${ x[ 1 ] }</button>` ).join( '' ) }</div></div>`,
		media: ( label, k, v, type ) => `<div class="pxs-f"><span>${ label }</span><div class="pxs-media">${ v ? ( type === 'video' ? `<div class="pxs-media-thumb is-video"><span class="dashicons dashicons-video-alt3"></span><small>${ h( v.split( '/' ).pop() ) }</small></div>` : `<div class="pxs-media-thumb" style="background-image:url('${ h( encodeURI( v ) ) }')"></div>` ) : '<div class="pxs-media-thumb is-empty">未選択</div>' }<div class="pxs-media-btns"><button type="button" class="pxs-btn pxs-btn-sm" data-act="media" data-k="${ k }" data-mtype="${ type }">${ v ? '変更' : '選択' }</button>${ v ? `<button type="button" class="pxs-btn pxs-btn-sm pxs-btn-ghost" data-act="media-clear" data-k="${ k }">削除</button>` : '' }</div></div></div>`,
		sec: ( title, body, o = {} ) => `<section class="pxs-sec"><h4>${ title }${ o.right || '' }</h4>${ body }</section>`,
		note: ( t ) => `<p class="pxs-note">${ t }</p>`,
	};

	const enterOptions = ( exit ) => {
		const g = { '': [ [ 'none', exit ? 'なし（すぐ消える）' : 'なし（すぐ表示）' ] ] };
		P.enter.forEach( ( a ) => { ( g[ a[ 3 ] ] = g[ a[ 3 ] ] || [] ).push( [ a[ 0 ], exit ? a[ 2 ] : a[ 1 ] ] ); } );
		return g;
	};
	const loopOptions = () => [ [ 'none', 'なし' ] ].concat( P.loop.map( ( l ) => [ l[ 0 ], l[ 1 ] ] ) );
	const easeOptions = () => P.easing.map( ( e ) => [ e[ 0 ], e[ 1 ] ] );
	const fwOptions = [ [ '100', '100 極細' ], [ '200', '200' ], [ '300', '300 細' ], [ '400', '400 標準' ], [ '500', '500' ], [ '600', '600' ], [ '700', '700 太字' ], [ '800', '800' ], [ '900', '900 極太' ] ];

	function renderInspector() {
		if ( S.sel.k === 'el' && selEl() ) { $insp.html( inspEl( selEl() ) ); return; }
		if ( S.sel.k === 'bg' && selBg() ) { $insp.html( inspBg( selBg() ) ); return; }
		$insp.html( inspScene() );
	}

	function inspScene() {
		const s = S.scene.settings;
		return `<div class="pxs-insp-head"><span class="dashicons dashicons-admin-generic"></span><strong>シーン設定</strong></div>
		<div class="pxs-insp-body" data-target="scene">
			${ F.sec( 'スクロール', [
				F.range( 'スクロールの長さ（PC）', 'length', s.length, { min: 50, max: 2000, step: 10, unit: 'vh', help: '画面の高さに対する長さ。300 = 3画面分スクロールするとシーンが終わります。長いほどゆっくり進みます。' } ),
				F.num( 'タブレット', 'lengthTablet', s.lengthTablet, { min: 0, max: 5000, step: 10, unit: 'vh', half: true } ),
				F.num( 'スマホ', 'lengthMobile', s.lengthMobile, { min: 0, max: 5000, step: 10, unit: 'vh', half: true } ),
				F.note( 'タブレット／スマホは 0 にするとPC（タブレット）の値を使います。' ),
				F.range( '慣性（なめらかさ）', 'smooth', s.smooth, { min: 0, max: 0.95, step: 0.01, help: '0 でスクロールに即追従。大きいほど動きが遅れてなめらかになります。' } ),
				F.range( 'パララックス強度', 'speed', s.speed, { min: 0, max: 3, step: 0.05, unit: '×', help: '全要素のパララックス移動量にかかる倍率です。' } ),
			].join( '' ) ) }
			${ F.sec( '表示', [
				F.check( '画面の横幅いっぱいに表示する', 'fullWidth', s.fullWidth ),
				F.num( '上部オフセット（固定ヘッダーの高さ）', 'offset', s.offset, { min: 0, max: 400, unit: 'px' } ),
				F.check( '文字サイズを画面幅に合わせて自動調整', 'autoScale', s.autoScale ),
				F.check( '「視差効果を減らす」OS設定を尊重する', 'reduceMotion', s.reduceMotion ),
				F.color( 'ステージの下地色', 'stageBg', s.stageBg ),
			].join( '' ) ) }
			${ F.sec( '設置方法', `<p class="pxs-note">固定ページ・投稿の本文に以下のショートコードを貼るか、ブロックエディタで「パララックスシーン」ブロックを追加してください。</p>
				<button type="button" class="pxs-sc pxs-sc-block" data-act="copy-sc">[parallax_scene id="${ B.postId }"]</button>
				<p class="pxs-note">テーマのヘッダー等を消して全画面で見せたい場合は、ページの「テンプレート」で <b>Parallax Studio キャンバス</b> を選択します。</p>` ) }
		</div>`;
	}

	function inspBg( bg ) {
		const i = S.scene.backgrounds.indexOf( bg );
		let typeFields = '';
		if ( bg.type === 'color' ) { typeFields = F.color( '背景色', 'color', bg.color ); }
		if ( bg.type === 'gradient' ) {
			typeFields = F.area( 'グラデーション（CSS）', 'gradient', bg.gradient, { rows: 2 } ) +
				`<div class="pxs-grads">${ GRADIENTS.map( ( g ) => `<button type="button" data-act="grad" data-v="${ h( g ) }" style="background:${ h( g ) }" title="${ h( g ) }"></button>` ).join( '' ) }</div>`;
		}
		if ( bg.type === 'image' ) {
			typeFields = F.media( '画像', 'image', bg.image, 'image' ) +
				F.media( 'スマホ用画像（任意）', 'imageMobile', bg.imageMobile, 'image' ) +
				F.select( 'サイズ', 'size', bg.size, [ [ 'cover', '画面を覆う（cover）' ], [ 'contain', '全体を表示（contain）' ], [ 'auto', '元のサイズ' ] ], { half: true } ) +
				F.select( '位置', 'position', bg.position, [ [ 'center center', '中央' ], [ 'center top', '上' ], [ 'center bottom', '下' ], [ 'left center', '左' ], [ 'right center', '右' ], [ 'left top', '左上' ], [ 'right top', '右上' ], [ 'left bottom', '左下' ], [ 'right bottom', '右下' ] ], { half: true } );
		}
		if ( bg.type === 'video' ) {
			typeFields = F.media( '動画ファイル', 'video', bg.video, 'video' ) +
				F.text( 'または動画URL（mp4 / YouTube / Vimeo）', 'video', bg.video, { ph: 'https://' } ) +
				F.media( 'スマホ用動画（任意・軽量版）', 'videoMobile', bg.videoMobile, 'video' ) +
				F.media( 'ポスター画像（読み込み中に表示）', 'poster', bg.poster, 'image' ) +
				F.note( '背景動画は自動的にミュート・ループ再生されます。' );
		}
		return `<div class="pxs-insp-head"><span class="pxs-swatch" style="${ h( swatch( bg ) ) }"></span><strong>背景 ${ i + 1 }</strong>
			<div class="pxs-insp-acts">${ S.scene.backgrounds.length > 1 ? '<button type="button" class="pxs-icon-btn" data-act="bg-del" title="この背景を削除"><span class="dashicons dashicons-trash"></span></button>' : '' }</div></div>
		<div class="pxs-insp-body" data-target="bg">
			${ F.sec( '種類', F.seg( '', 'type', bg.type, [ [ 'color', '単色' ], [ 'gradient', 'グラデ' ], [ 'image', '画像' ], [ 'video', '動画' ] ], { rerender: true } ) + typeFields ) }
			${ F.sec( '切り替え', [
				i === 0 ? F.note( '最初の背景はシーンの開始（0%）から表示されます。' ) : F.range( '切り替え位置', 'start', bg.start, { min: 0, max: 100, step: 0.5, unit: '%', help: 'スクロール位置がここに達するとこの背景に切り替わります。タイムラインのマーカーでも調整できます。' } ),
				F.select( '切り替えアニメーション', 'transition', bg.transition, P.bg.map( ( b ) => [ b[ 0 ], b[ 1 ] ] ) ),
				F.num( '時間', 'duration', bg.duration, { min: 0, max: 10000, step: 50, unit: 'ms', half: true } ),
				F.select( 'イージング', 'easing', bg.easing, easeOptions(), { half: true } ),
				i > 0 ? '<button type="button" class="pxs-btn pxs-btn-sm" data-act="bg-test"><span class="dashicons dashicons-controls-play"></span>切り替えを確認</button>' : '',
			].join( '' ) ) }
			${ F.sec( '背景の動き', [
				F.select( '動き', 'motion', bg.motion, [ [ 'none', 'なし（固定）' ], [ 'parallax', 'パララックス（スクロールで上下）' ], [ 'drift', '斜めに流れる' ], [ 'zoom-in', 'スクロールでズームイン' ], [ 'zoom-out', 'スクロールでズームアウト' ], [ 'kenburns', 'ケンバーンズ（常にゆっくりズーム）' ] ] ),
				F.range( '強さ', 'motionStrength', bg.motionStrength, { min: 0, max: 100 } ),
			].join( '' ) ) }
			${ F.sec( 'オーバーレイ（色を重ねる）', [
				F.color( '色', 'overlay', bg.overlay ),
				F.range( '濃さ', 'overlayOpacity', bg.overlayOpacity, { min: 0, max: 1, step: 0.01 } ),
			].join( '' ) ) }
		</div>`;
	}

	function animFields( a, prefix, isExit, el ) {
		const isTime = a.mode !== 'scroll';
		const none = a.type === 'none';
		return [
			F.select( 'アニメーション', prefix + '.type', a.type, enterOptions( isExit ), { rerender: true } ),
			none ? '' : F.seg( '再生方法', prefix + '.mode', a.mode, [ [ 'time', '時間で再生', '表示範囲に入った瞬間に、指定時間で再生します' ], [ 'scroll', 'スクロール連動', 'スクロール量に合わせて進みます（戻すと逆再生）' ] ], { rerender: true } ),
			none ? '' : ( isTime
				? F.num( '時間', prefix + '.duration', a.duration, { min: 0, max: 20000, step: 50, unit: 'ms', half: true } ) + F.num( '遅延', prefix + '.delay', a.delay, { min: 0, max: 20000, step: 50, unit: 'ms', half: true } )
				: F.range( 'スクロール量', prefix + '.length', a.length, { min: 0.5, max: 50, step: 0.5, unit: '%', help: isExit ? '表示終了位置の手前、この長さで退出します。' : '表示開始位置から、この長さで登場が完了します。' } ) ),
			none ? '' : F.select( 'イージング', prefix + '.easing', a.easing, easeOptions(), { half: true } ),
			none ? '' : F.num( '移動距離', prefix + '.dist', a.dist, { min: 0, max: 2000, step: 5, unit: 'px', half: true } ),
			( ! none && ! isExit && el.type === 'text' && isTime ) ? F.select( '文字ごとに', prefix + '.split', a.split, [ [ 'none', 'まとめて' ], [ 'chars', '1文字ずつ' ], [ 'words', '単語ずつ' ] ], { half: true, rerender: true } ) + ( a.split !== 'none' ? F.num( 'ずらす間隔', prefix + '.stagger', a.stagger, { min: 0, max: 2000, step: 10, unit: 'ms', half: true } ) : '' ) : '',
		].join( '' );
	}

	function inspEl( el ) {
		const L = getL( el );
		const dev = S.device;
		const tabs = [ [ 'layout', '配置' ], [ 'content', '内容' ], [ 'style', 'スタイル' ], [ 'anim', 'アニメ' ], [ 'scroll', 'パララックス' ] ];
		let body = '';

		if ( S.tab === 'layout' ) {
			const devNote = dev === 'desktop'
				? F.note( '<span class="dashicons dashicons-desktop"></span> PCの配置を編集中です。タブレット・スマホは上部のボタンで切り替えて個別に調整できます。' )
				: `<div class="pxs-devnote"><span class="dashicons dashicons-${ DEV[ dev ].icon }"></span><span><b>${ DEV[ dev ].label }</b>用の配置を編集中（未調整の項目は${ dev === 'mobile' ? 'タブレット／PC' : 'PC' }の値を継承）</span>${ hasOverride( el ) ? '<button type="button" class="pxs-btn pxs-btn-sm pxs-btn-ghost" data-act="reset-dev">個別調整をリセット</button>' : '' }</div>`;
			body = devNote + F.sec( '位置とサイズ', [
				F.num( 'X（左）', 'L.x', L.x, { step: 0.1, unit: '%', half: true } ),
				F.num( 'Y（上）', 'L.y', L.y, { step: 0.1, unit: '%', half: true } ),
				F.num( '幅', 'L.w', L.w, { min: 1, step: 0.1, unit: '%', half: true } ),
				F.num( '高さ（0=自動）', 'L.h', L.h, { min: 0, step: 0.1, unit: '%', half: true } ),
				F.num( '回転', 'L.r', L.r, { min: -360, max: 360, step: 1, unit: '°', half: true } ),
				( el.type === 'text' || el.type === 'marquee' ) ? F.num( '文字サイズ', 'L.fs', L.fs, { min: 4, max: 800, step: 1, unit: 'px', half: true } ) : '',
				`<div class="pxs-aligns">
					<button type="button" data-act="align" data-v="left" title="左端に揃える"><span class="dashicons dashicons-align-pull-left"></span></button>
					<button type="button" data-act="align" data-v="hcenter" title="左右中央"><span class="dashicons dashicons-align-center"></span></button>
					<button type="button" data-act="align" data-v="right" title="右端に揃える"><span class="dashicons dashicons-align-pull-right"></span></button>
					<button type="button" data-act="align" data-v="top" title="上端"><span class="dashicons dashicons-arrow-up-alt"></span></button>
					<button type="button" data-act="align" data-v="vcenter" title="上下中央"><span class="dashicons dashicons-minus"></span></button>
					<button type="button" data-act="align" data-v="bottom" title="下端"><span class="dashicons dashicons-arrow-down-alt"></span></button>
					<button type="button" data-act="align" data-v="full" title="画面いっぱい"><span class="dashicons dashicons-editor-expand"></span></button>
				</div>`,
				F.check( `${ DEV[ dev ].label }では非表示にする`, 'L.hidden', L.hidden ),
			].join( '' ) ) + F.sec( '表示範囲（スクロール位置）', [
				F.num( '開始', 'start', el.start, { min: 0, max: 100, step: 0.5, unit: '%', half: true } ),
				F.num( '終了', 'end', el.end, { min: 0, max: 100, step: 0.5, unit: '%', half: true } ),
				'<div class="pxs-row-btns"><button type="button" class="pxs-btn pxs-btn-sm pxs-btn-ghost" data-act="range-start">現在位置を開始に</button><button type="button" class="pxs-btn pxs-btn-sm pxs-btn-ghost" data-act="range-end">現在位置を終了に</button><button type="button" class="pxs-btn pxs-btn-sm pxs-btn-ghost" data-act="range-all">全体</button></div>',
			].join( '' ) ) + F.sec( 'その他', F.text( 'レイヤー名', 'name', el.name ) + F.num( '重なり順（大きいほど前面）', 'z', el.z, { min: 0, max: 9999 } ) );
		}

		if ( S.tab === 'content' ) {
			if ( el.type === 'text' ) {
				body = F.sec( 'テキスト', F.note( 'キャンバス上の文字を<b>ダブルクリック</b>すると直接編集できます（太字・色・リンクなども設定可能）。' ) + F.area( 'HTML', 'content', el.content, { rows: 6 } ) );
			}
			if ( el.type === 'image' ) {
				body = F.sec( '画像', F.media( '画像', 'src', el.src, 'image' ) + F.text( '代替テキスト（alt）', 'alt', el.alt ) + F.select( '表示方法（高さ指定時）', 'style.fit', el.style.fit, [ [ 'cover', 'トリミングして埋める' ], [ 'contain', '全体を収める' ], [ 'fill', '引き伸ばす' ] ] ) );
			}
			if ( el.type === 'video' ) {
				body = F.sec( '動画', [
					F.media( '動画ファイル', 'src', el.src, 'video' ),
					F.text( 'または動画URL（mp4 / YouTube / Vimeo）', 'src', el.src, { ph: 'https://www.youtube.com/watch?v=...' } ),
					F.media( 'ポスター画像', 'poster', el.poster, 'image' ),
					F.check( '表示されたら自動再生', 'video.autoplay', el.video.autoplay, { half: true } ),
					F.check( 'ループ', 'video.loop', el.video.loop, { half: true } ),
					F.check( 'ミュート', 'video.muted', el.video.muted, { half: true } ),
					F.check( 'コントロール表示', 'video.controls', el.video.controls, { half: true } ),
					F.select( '表示方法（高さ指定時）', 'style.fit', el.style.fit, [ [ 'cover', 'トリミングして埋める' ], [ 'contain', '全体を収める' ], [ 'fill', '引き伸ばす' ] ] ),
					F.note( '自動再生はブラウザの制限により「ミュート」時のみ確実に動作します。' ),
				].join( '' ) );
			}
			if ( el.type === 'marquee' ) {
				const m = el.marquee;
				const items = m.items.map( ( it, i ) => `<div class="pxs-mq-row">
					${ it.type === 'image' ? `<div class="pxs-media-thumb sm" style="background-image:url('${ h( encodeURI( it.src ) ) }')"></div><input type="text" data-k="marquee.items.${ i }.alt" data-t="text" value="${ h( it.alt ) }" placeholder="代替テキスト">` : `<input type="text" data-k="marquee.items.${ i }.text" data-t="text" value="${ h( it.text ) }">` }
					<button type="button" class="pxs-icon-btn" data-act="mq-up" data-i="${ i }" title="上へ"><span class="dashicons dashicons-arrow-up-alt2"></span></button>
					<button type="button" class="pxs-icon-btn" data-act="mq-del" data-i="${ i }" title="削除"><span class="dashicons dashicons-no-alt"></span></button>
				</div>` ).join( '' );
				body = F.sec( '流れる内容', ( items || F.note( 'まだ項目がありません。' ) ) + '<div class="pxs-row-btns"><button type="button" class="pxs-btn pxs-btn-sm" data-act="mq-add-text">＋ テキスト</button><button type="button" class="pxs-btn pxs-btn-sm" data-act="mq-add-img">＋ 画像（複数選択可）</button></div>' ) +
					F.sec( '流れ方', [
						F.seg( '方向', 'marquee.dir', m.dir, [ [ 'left', '← 左へ' ], [ 'right', '右へ →' ], [ 'up', '↑ 上へ' ], [ 'down', '↓ 下へ' ] ] ),
						F.range( '速さ', 'marquee.speed', m.speed, { min: 5, max: 600, step: 5, unit: 'px/秒' } ),
						F.range( '間隔', 'marquee.gap', m.gap, { min: 0, max: 400, step: 2, unit: 'px' } ),
						F.range( '画像の高さ', 'marquee.imgH', m.imgH, { min: 10, max: 1000, step: 5, unit: 'px' } ),
						F.check( 'マウスを乗せると一時停止', 'marquee.pause', m.pause ),
						F.note( '上下方向に流す場合は「配置」で高さを指定してください。' ),
					].join( '' ) );
			}
			if ( el.type === 'shape' ) {
				body = F.sec( '図形', F.note( '色・角丸・枠線は「スタイル」タブで設定します。細い高さにすると区切り線になります。' ) );
			}
			body += F.sec( 'リンク', F.text( 'リンクURL', 'link', el.link, { ph: 'https://' } ) + F.check( '新しいタブで開く', 'linkNew', el.linkNew ) );
		}

		if ( S.tab === 'style' ) {
			const st = el.style;
			const isText = el.type === 'text' || el.type === 'marquee';
			body = ( isText ? F.sec( '文字', [
				F.select( 'フォント', 'style.font', st.font, M.fonts.map( ( f ) => [ f[ 0 ], f[ 1 ] ] ) ),
				F.select( '太さ', 'style.fw', st.fw, fwOptions, { half: true } ),
				F.color( '文字色', 'style.color', st.color, { half: true } ),
				F.num( '行間', 'style.lh', st.lh, { min: 0.6, max: 4, step: 0.05, half: true } ),
				F.num( '字間', 'style.ls', st.ls, { min: -0.5, max: 2, step: 0.01, unit: 'em', half: true } ),
				F.seg( '揃え', 'style.align', st.align, [ [ 'left', '<span class="dashicons dashicons-editor-alignleft"></span>' ], [ 'center', '<span class="dashicons dashicons-editor-aligncenter"></span>' ], [ 'right', '<span class="dashicons dashicons-editor-alignright"></span>' ], [ 'justify', '<span class="dashicons dashicons-editor-justify"></span>' ] ] ),
				F.check( '斜体', 'style.italic', st.italic, { half: true } ),
				F.check( '縦書き', 'style.vertical', st.vertical, { half: true, rerender: true } ),
				st.vertical ? F.select( '縦書きの英数字', 'style.orient', st.orient, [ [ 'mixed', '横向き（標準）' ], [ 'upright', '正立（1文字ずつ縦）' ] ] ) : '',
				F.select( '文字の影', 'style.tshadow', st.tshadow, M.textShadows.map( ( f ) => [ f[ 0 ], f[ 1 ] ] ) ),
			].join( '' ) ) : '' ) + F.sec( 'ボックス', [
				F.color( '背景（色／グラデーション）', 'style.bg', st.bg, { ph: '空欄で透明' } ),
				F.num( '内側の余白', 'style.pad', st.pad, { min: 0, max: 400, unit: 'px', half: true } ),
				F.num( '角丸', 'style.radius', st.radius, { min: 0, max: 1000, unit: 'px', half: true } ),
				F.num( '枠線の太さ', 'style.bw', st.bw, { min: 0, max: 50, unit: 'px', half: true } ),
				F.color( '枠線の色', 'style.bc', st.bc, { half: true } ),
				F.select( '影', 'style.shadow', st.shadow, M.shadows.map( ( f ) => [ f[ 0 ], f[ 1 ] ] ), { half: true } ),
				F.select( 'フィルター', 'style.filter', st.filter, M.filters.map( ( f ) => [ f[ 0 ], f[ 1 ] ] ), { half: true } ),
				F.select( '合成モード', 'style.blend', st.blend, M.blends.map( ( b ) => [ b, b ] ), { half: true } ),
				F.range( '不透明度', 'style.opacity', st.opacity, { min: 0, max: 1, step: 0.01 } ),
			].join( '' ) );
		}

		if ( S.tab === 'anim' ) {
			body = F.sec( '登場アニメーション', animFields( el.enter, 'enter', false, el ), { right: '<button type="button" class="pxs-mini" data-act="test-enter"><span class="dashicons dashicons-controls-play"></span>試す</button>' } ) +
				F.sec( '退出アニメーション', animFields( el.exit, 'exit', true, el ), { right: '<button type="button" class="pxs-mini" data-act="test-exit"><span class="dashicons dashicons-controls-play"></span>試す</button>' } ) +
				F.sec( '表示中の動き（ループ）', [
					F.select( '動き', 'loop.type', el.loop.type, loopOptions(), { rerender: true } ),
					el.loop.type === 'none' ? '' : F.num( '1回の時間（0=標準）', 'loop.duration', el.loop.duration, { min: 0, max: 60000, step: 100, unit: 'ms', half: true } ) +
						F.num( '開始の遅れ', 'loop.delay', el.loop.delay, { min: 0, max: 20000, step: 100, unit: 'ms', half: true } ) +
						F.range( '強さ', 'loop.strength', el.loop.strength, { min: 0, max: 5, step: 0.1, unit: '×' } ),
				].join( '' ), { right: '<button type="button" class="pxs-mini" data-act="test-loop"><span class="dashicons dashicons-controls-play"></span>試す</button>' } ) +
				F.note( 'タイムライン上部の「アニメーション確認」をオンにすると、スクロール位置を動かしながら実際の動きを確認できます。' );
		}

		if ( S.tab === 'scroll' ) {
			const px = el.parallax;
			body = F.sec( 'スクロールに合わせて動かす', [
				F.note( '表示範囲の中央で「配置」の位置になり、そこから前後に動きます。' ),
				F.range( '縦の移動量', 'parallax.y', px.y, { min: -300, max: 300, step: 1, unit: '%', help: 'プラスでスクロールに合わせて上へ、マイナスで下へ動きます（画面の高さに対する%）。大きいほど手前にあるように見えます。' } ),
				F.range( '横の移動量', 'parallax.x', px.x, { min: -300, max: 300, step: 1, unit: '%', help: 'プラスで右へ、マイナスで左へ動きます（画面の幅に対する%）。' } ),
				F.range( '回転', 'parallax.rotate', px.rotate, { min: -1440, max: 1440, step: 5, unit: '°' } ),
				F.range( '拡大・縮小', 'parallax.scale', px.scale, { min: -100, max: 500, step: 1, unit: '%' } ),
				F.select( '不透明度の変化', 'parallax.opacity', px.opacity, [ [ 'none', 'なし' ], [ 'in', 'だんだん現れる' ], [ 'out', 'だんだん消える' ], [ 'inout', '現れて消える' ] ] ),
			].join( '' ) ) + F.sec( 'プリセット', `<div class="pxs-presets">
				${ [ [ '手前（速く上へ）', { y: 80 } ], [ '奥（ゆっくり上へ）', { y: 25 } ], [ '逆方向（下へ）', { y: -40 } ], [ '左へ流れる', { x: -60 } ], [ '右へ流れる', { x: 60 } ], [ '回転しながら', { rotate: 180, y: 30 } ], [ 'ズームアップ', { scale: 80 } ], [ '遠ざかる', { scale: -60, opacity: 'out' } ], [ 'リセット', { y: 0, x: 0, rotate: 0, scale: 0, opacity: 'none' } ] ]
					.map( ( p ) => `<button type="button" class="pxs-btn pxs-btn-sm pxs-btn-ghost" data-act="px-preset" data-v='${ h( JSON.stringify( p[ 1 ] ) ) }'>${ p[ 0 ] }</button>` ).join( '' ) }
			</div>` );
		}

		return `<div class="pxs-insp-head"><span class="dashicons dashicons-${ TYPE_ICON[ el.type ] }"></span><strong>${ h( elName( el ) ) }</strong>
			<div class="pxs-insp-acts">
				<button type="button" class="pxs-icon-btn" data-act="front" title="最前面へ"><span class="dashicons dashicons-arrow-up-alt"></span></button>
				<button type="button" class="pxs-icon-btn" data-act="back" title="最背面へ"><span class="dashicons dashicons-arrow-down-alt"></span></button>
				<button type="button" class="pxs-icon-btn" data-act="dup" title="複製 (Ctrl+D)"><span class="dashicons dashicons-admin-page"></span></button>
				<button type="button" class="pxs-icon-btn" data-act="del" title="削除 (Delete)"><span class="dashicons dashicons-trash"></span></button>
			</div></div>
			<div class="pxs-tabs">${ tabs.map( ( t ) => `<button type="button" data-tab="${ t[ 0 ] }" class="${ S.tab === t[ 0 ] ? 'is-on' : '' }">${ t[ 1 ] }</button>` ).join( '' ) }</div>
			<div class="pxs-insp-body" data-target="el">${ body }</div>`;
	}

	function inspTarget() {
		if ( S.sel.k === 'el' ) { return selEl(); }
		if ( S.sel.k === 'bg' ) { return selBg(); }
		return S.scene.settings;
	}

	function applyValue( k, v, src ) {
		const t = inspTarget();
		if ( ! t ) { return; }
		if ( k.indexOf( 'L.' ) === 0 ) {
			const el = selEl();
			setL( el, { [ k.slice( 2 ) ]: v } );
		} else {
			setPath( t, k, v );
		}
		// 付随処理
		if ( S.sel.k === 'el' ) {
			const el = selEl();
			if ( k === 'start' && el.end < el.start ) { el.end = el.start; }
			if ( k === 'end' && el.start > el.end ) { el.start = el.end; }
			if ( k === 'style.vertical' && v ) {
				const L = getL( el );
				if ( ! L.h ) { setL( el, { h: 60, w: Math.min( L.w, 12 ) } ); }
			}
			if ( k === 'enter.type' && /typewriter-v/.test( v ) && ! el.style.vertical ) { toast( '縦書き用のタイプライターです。スタイルで縦書きにすると自然です。' ); }
		}
		if ( S.sel.k === 'bg' && k === 'start' ) { sortBgs(); }
		$insp.find( `[data-k="${ k }"]` ).each( function () {
			if ( this === src ) { return; }
			if ( this.type === 'checkbox' ) { this.checked = !! v; } else if ( this.type === 'color' ) { if ( /^#/.test( v ) ) { this.value = toHex( v ); } } else { this.value = v; }
		} );
	}

	$insp.on( 'input change', '[data-k]', function ( e ) {
		const t = this.getAttribute( 'data-t' );
		if ( ! t ) { return; }
		if ( e.type === 'input' && ( this.tagName === 'SELECT' || this.type === 'checkbox' ) ) { return; }
		let v;
		if ( t === 'check' ) { v = this.checked; } else if ( t === 'num' ) { v = parseFloat( this.value ); if ( isNaN( v ) ) { return; } } else { v = this.value; }
		applyValue( this.getAttribute( 'data-k' ), v, this );
		commit( { insp: e.type === 'change' && this.hasAttribute( 'data-rerender' ) } );
	} );
	$insp.on( 'click', '[data-seg]', function () {
		const k = this.getAttribute( 'data-seg' );
		const v = this.getAttribute( 'data-v' );
		applyValue( k, v, this );
		$( this ).addClass( 'is-on' ).siblings().removeClass( 'is-on' );
		commit( { insp: this.hasAttribute( 'data-rerender' ) } );
	} );
	$insp.on( 'click', '[data-tab]', function () {
		S.tab = this.getAttribute( 'data-tab' );
		renderInspector();
	} );

	/* ------------------------------------------------------------------
	 * メディア
	 * ------------------------------------------------------------------ */
	function pickMedia( type, multiple, cb ) {
		if ( ! window.wp || ! wp.media ) { toast( 'メディアライブラリを読み込めませんでした', 'error' ); return; }
		const f = wp.media( {
			title: type === 'video' ? '動画を選択' : '画像を選択',
			library: { type },
			multiple: !! multiple,
			button: { text: 'これを使う' },
		} );
		f.on( 'select', () => {
			const sel = f.state().get( 'selection' ).toJSON();
			cb( multiple ? sel : sel[ 0 ] );
		} );
		f.open();
	}
	const attUrl = ( a ) => ( a.sizes && a.sizes.large ? a.sizes.large.url : a.url );

	function uploadFile( file ) {
		const fd = new FormData();
		fd.append( 'file', file, file.name );
		return fetch( B.restUrl + 'wp/v2/media', {
			method: 'POST',
			headers: { 'X-WP-Nonce': B.restNonce },
			body: fd,
			credentials: 'same-origin',
		} ).then( ( r ) => r.json().then( ( j ) => {
			if ( ! r.ok ) { throw new Error( j && j.message ? j.message : 'アップロードに失敗しました' ); }
			return j;
		} ) );
	}

	/* ------------------------------------------------------------------
	 * 要素操作
	 * ------------------------------------------------------------------ */
	function addElement( key, pos, extra ) {
		const def = ADD[ key ];
		if ( ! def ) { return null; }
		const e = normEl( deepMerge( def.make(), extra || {} ) );
		e.id = uid( 'e' );
		e.z = maxZ() + 1;
		e.start = Math.floor( S.ph );
		e.end = 100;
		if ( pos ) {
			const L = e.layout.desktop;
			L.x = rnd( clamp( pos.x - L.w / 2, -10, 100 ), 1 );
			L.y = rnd( clamp( pos.y - 5, -10, 100 ), 1 );
			if ( S.device !== 'desktop' ) {
				[ 'tablet', 'mobile' ].forEach( ( d ) => { delete e.layout[ d ].x; delete e.layout[ d ].y; } );
			}
		}
		S.scene.elements.push( e );
		S.sel = { k: 'el', id: e.id };
		S.tab = 'layout';
		commit( { insp: true } );

		if ( def.media === 'image' && ! e.src ) {
			pickMedia( 'image', false, ( a ) => { e.src = attUrl( a ); e.alt = a.alt || ''; if ( ! e.name || e.name === '画像' ) { e.name = a.title || '画像'; } commit( { insp: true } ); } );
		} else if ( def.media === 'video' && ! e.src ) {
			pickMedia( 'video', false, ( a ) => { e.src = a.url; commit( { insp: true } ); } );
		} else if ( def.media === 'images' && ! e.marquee.items.length ) {
			pickMedia( 'image', true, ( list ) => { list.forEach( ( a ) => e.marquee.items.push( { type: 'image', src: attUrl( a ), alt: a.alt || '', text: '' } ) ); commit( { insp: true } ); } );
		}
		return e;
	}

	function removeEl( id ) {
		S.scene.elements = S.scene.elements.filter( ( e ) => e.id !== id );
		if ( S.sel.k === 'el' && S.sel.id === id ) { S.sel = { k: 'scene' }; }
		commit( { insp: true } );
	}
	function duplicateEl( el, offset = true ) {
		const c = clone( el );
		c.id = uid( 'e' );
		c.z = maxZ() + 1;
		c.name = ( el.name || TYPE_LABEL[ el.type ] ) + ' のコピー';
		if ( offset ) { c.layout.desktop.x = rnd( c.layout.desktop.x + 2, 1 ); c.layout.desktop.y = rnd( c.layout.desktop.y + 2, 1 ); }
		S.scene.elements.push( c );
		S.sel = { k: 'el', id: c.id };
		commit( { insp: true } );
	}
	function reorderZ( list ) {
		const n = list.length;
		list.forEach( ( e, i ) => { e.z = n - i; } );
	}

	/* ------------------------------------------------------------------
	 * テキスト直接編集
	 * ------------------------------------------------------------------ */
	function startTextEdit( el ) {
		const n = elNode( el.id );
		if ( ! n ) { return; }
		const c = n.querySelector( '.pxs-content' );
		const empty = c.querySelector( '.pxs-ed-empty' );
		if ( empty ) { c.innerHTML = ''; }
		S.editing = el.id;
		n.classList.add( 'is-editing' );
		c.contentEditable = 'true';
		c.focus();
		try { document.execCommand( 'styleWithCSS', false, true ); } catch ( err ) { /* noop */ }
		const r = document.createRange();
		r.selectNodeContents( c );
		const s = window.getSelection();
		s.removeAllRanges();
		s.addRange( r );
		$tt.prop( 'hidden', false );
	}
	function finishTextEdit() {
		const id = S.editing;
		if ( ! id ) { return; }
		S.editing = null;
		$tt.prop( 'hidden', true );
		const el = findEl( id );
		const n = elNode( id );
		if ( el && n ) {
			const c = n.querySelector( '.pxs-content' );
			c.contentEditable = 'false';
			n.classList.remove( 'is-editing' );
			let html = c.innerHTML.replace( /<div class="pxs-ed-sel">[\s\S]*?<\/div>/g, '' ).trim();
			if ( html === '<br>' ) { html = ''; }
			if ( html !== el.content ) {
				el.content = html;
				commit( { insp: S.tab === 'content' } );
				return;
			}
		}
		renderCanvas();
	}
	$tt.on( 'mousedown', 'button, label', ( e ) => { if ( e.target.tagName !== 'INPUT' ) { e.preventDefault(); } } );
	$tt.on( 'click', 'button', function () {
		const cmd = this.getAttribute( 'data-cmd' );
		if ( cmd === 'done' ) { finishTextEdit(); return; }
		if ( cmd === 'createLink' ) {
			const url = window.prompt( 'リンク先URL', 'https://' );
			if ( url ) { document.execCommand( 'createLink', false, url ); }
			return;
		}
		document.execCommand( cmd, false, null );
	} );
	let savedRange = null;
	$tt.on( 'mousedown', 'input[type=color]', () => {
		const s = window.getSelection();
		savedRange = s.rangeCount ? s.getRangeAt( 0 ).cloneRange() : null;
	} );
	$tt.on( 'input change', 'input[type=color]', function () {
		const n = S.editing && elNode( S.editing );
		if ( ! n ) { return; }
		const c = n.querySelector( '.pxs-content' );
		c.focus();
		if ( savedRange ) { const s = window.getSelection(); s.removeAllRanges(); s.addRange( savedRange ); }
		document.execCommand( 'foreColor', false, this.value );
	} );

	/* ------------------------------------------------------------------
	 * キャンバス操作（選択・移動・リサイズ・ドロップ）
	 * ------------------------------------------------------------------ */
	function canvasPct( ev ) {
		const r = $canvas[ 0 ].getBoundingClientRect();
		return { x: ( ev.clientX - r.left ) / r.width * 100, y: ( ev.clientY - r.top ) / r.height * 100 };
	}
	function drag( onMove, onUp ) {
		let ended = false;
		const mv = ( ev ) => {
			// ボタンが離されているのに pointerup を取りこぼした場合はここで終了する
			if ( ev.buttons === 0 && ev.pointerType !== 'touch' ) { up( ev ); return; }
			onMove( ev );
		};
		const up = ( ev ) => {
			if ( ended ) { return; }
			ended = true;
			window.removeEventListener( 'pointermove', mv );
			window.removeEventListener( 'pointerup', up );
			window.removeEventListener( 'pointercancel', up );
			window.removeEventListener( 'mouseup', up );
			window.removeEventListener( 'blur', up );
			if ( onUp ) { onUp( ev ); }
		};
		window.addEventListener( 'pointermove', mv );
		window.addEventListener( 'pointerup', up );
		window.addEventListener( 'pointercancel', up );
		window.addEventListener( 'mouseup', up );
		window.addEventListener( 'blur', up );
	}

	function snapTargets( exceptId ) {
		const xs = [ 0, 50, 100 ];
		const ys = [ 0, 50, 100 ];
		const cr = $canvas[ 0 ].getBoundingClientRect();
		$els.children( '.pxs-el' ).each( function () {
			if ( this.getAttribute( 'data-pxs-id' ) === exceptId || this.classList.contains( 'is-out' ) ) { return; }
			const r = this.getBoundingClientRect();
			const l = ( r.left - cr.left ) / cr.width * 100;
			const t = ( r.top - cr.top ) / cr.height * 100;
			const w = r.width / cr.width * 100;
			const hh = r.height / cr.height * 100;
			xs.push( l, l + w / 2, l + w );
			ys.push( t, t + hh / 2, t + hh );
		} );
		return { xs, ys };
	}
	function snapAxis( pos, size, list, thr ) {
		let best = null;
		[ 0, size / 2, size ].forEach( ( off ) => {
			list.forEach( ( c ) => {
				const d = c - ( pos + off );
				if ( Math.abs( d ) < thr && ( best === null || Math.abs( d ) < Math.abs( best.d ) ) ) { best = { d, line: c }; }
			} );
		} );
		return best;
	}
	function showGuides( gx, gy ) {
		$guides.html( ( gx != null ? `<i class="gx" style="left:${ gx }%"></i>` : '' ) + ( gy != null ? `<i class="gy" style="top:${ gy }%"></i>` : '' ) );
	}

	$canvas.on( 'pointerdown', function ( e ) {
		if ( e.button !== 0 ) { return; }
		if ( S.live ) { setLive( false ); return; }
		const node = e.target.closest( '.pxs-el' );
		if ( S.editing ) {
			if ( node && node.getAttribute( 'data-pxs-id' ) === S.editing && ! e.target.closest( '.pxs-ed-sel i' ) ) { return; }
			finishTextEdit();
		}
		if ( ! node ) {
			if ( S.sel.k !== 'scene' ) {
				const idx = activeBgIndex( S.ph );
				select( { k: 'bg', id: S.scene.backgrounds[ idx ].id } );
			}
			return;
		}
		const id = node.getAttribute( 'data-pxs-id' );
		const el = findEl( id );
		if ( ! el ) { return; }
		e.preventDefault();
		if ( S.sel.k !== 'el' || S.sel.id !== id ) { select( { k: 'el', id } ); }

		const n = elNode( id );
		const handle = e.target.closest( '.pxs-ed-sel i' );
		const hd = handle ? handle.getAttribute( 'data-h' ) : null;
		const L0 = getL( el );
		const p0 = canvasPct( e );
		const cr = $canvas[ 0 ].getBoundingClientRect();
		const nr = n.getBoundingClientRect();
		const h0 = nr.height / cr.height * 100;
		const w0 = nr.width / cr.width * 100;
		const targets = snapTargets( id );
		const thr = 0.8;
		let moved = false;
		let patch = {};

		drag( ( ev ) => {
			const p = canvasPct( ev );
			const dx = p.x - p0.x;
			const dy = p.y - p0.y;
			if ( ! moved && Math.abs( dx ) < 0.15 && Math.abs( dy ) < 0.15 ) { return; }
			moved = true;
			const snap = ! ev.shiftKey && ! ev.altKey;
			let gx = null;
			let gy = null;
			if ( ! hd ) {
				let nx = L0.x + dx;
				let ny = L0.y + dy;
				if ( snap ) {
					const sx = snapAxis( nx, w0, targets.xs, thr );
					const sy = snapAxis( ny, h0, targets.ys, thr );
					if ( sx ) { nx += sx.d; gx = sx.line; }
					if ( sy ) { ny += sy.d; gy = sy.line; }
				}
				patch = { x: rnd( nx, 2 ), y: rnd( ny, 2 ) };
				n.style.left = patch.x + '%';
				n.style.top = patch.y + '%';
			} else {
				let x = L0.x;
				let y = L0.y;
				let w = w0;
				let hh = h0;
				const autoH = ! L0.h && ( el.type === 'image' || el.type === 'video' );
				if ( hd.indexOf( 'e' ) > -1 ) { w = Math.max( 1, w0 + dx ); }
				if ( hd.indexOf( 'w' ) > -1 ) { w = Math.max( 1, w0 - dx ); x = L0.x + ( w0 - w ); }
				if ( hd.indexOf( 's' ) > -1 ) { hh = Math.max( 0.3, h0 + dy ); }
				if ( hd.indexOf( 'n' ) > -1 ) { hh = Math.max( 0.3, h0 - dy ); y = L0.y + ( h0 - hh ); }
				if ( snap ) {
					if ( hd.indexOf( 'e' ) > -1 ) { const s = snapAxis( x + w, 0, targets.xs, thr ); if ( s ) { w += s.d; gx = s.line; } }
					if ( hd.indexOf( 'w' ) > -1 ) { const s = snapAxis( x, 0, targets.xs, thr ); if ( s ) { x += s.d; w -= s.d; gx = s.line; } }
					if ( hd.indexOf( 's' ) > -1 ) { const s = snapAxis( y + hh, 0, targets.ys, thr ); if ( s ) { hh += s.d; gy = s.line; } }
					if ( hd.indexOf( 'n' ) > -1 ) { const s = snapAxis( y, 0, targets.ys, thr ); if ( s ) { y += s.d; hh -= s.d; gy = s.line; } }
				}
				patch = { x: rnd( x, 2 ), w: rnd( w, 2 ) };
				const vert = hd.indexOf( 'n' ) > -1 || hd.indexOf( 's' ) > -1;
				if ( vert || ( ! autoH && L0.h ) ) { patch.y = rnd( y, 2 ); patch.h = rnd( hh, 2 ); }
				if ( ! vert && autoH ) { delete patch.h; }
				if ( ! vert && ! autoH && ! L0.h ) { delete patch.h; }
				n.style.left = patch.x + '%';
				n.style.width = patch.w + '%';
				if ( patch.y != null ) { n.style.top = patch.y + '%'; }
				if ( patch.h != null ) { n.style.height = patch.h + '%'; }
			}
			showGuides( gx, gy );
		}, () => {
			showGuides( null, null );
			if ( moved && Object.keys( patch ).length ) {
				setL( el, patch );
				commit( { insp: S.tab === 'layout' } );
			}
		} );
	} );

	$canvas.on( 'dblclick', '.pxs-el', function ( e ) {
		if ( S.live ) { return; }
		const el = findEl( this.getAttribute( 'data-pxs-id' ) );
		if ( ! el ) { return; }
		e.preventDefault();
		if ( el.type === 'text' ) { startTextEdit( el ); }
		if ( el.type === 'image' ) { pickMedia( 'image', false, ( a ) => { el.src = attUrl( a ); el.alt = a.alt || el.alt; commit( { insp: true } ); } ); }
		if ( el.type === 'video' ) { pickMedia( 'video', false, ( a ) => { el.src = a.url; commit( { insp: true } ); } ); }
		if ( el.type === 'marquee' ) { S.tab = 'content'; renderInspector(); }
	} );

	// パレット → キャンバス
	$app.on( 'dragstart', '.pxs-tile', function ( e ) {
		e.originalEvent.dataTransfer.setData( 'text/pxs-add', this.getAttribute( 'data-add' ) );
		e.originalEvent.dataTransfer.effectAllowed = 'copy';
	} );
	$app.on( 'click', '.pxs-tile', function () {
		addElement( this.getAttribute( 'data-add' ), { x: 50, y: 45 } );
	} );
	let dragDepth = 0;
	$wrap.on( 'dragenter', ( e ) => { e.preventDefault(); dragDepth++; $wrap.addClass( 'is-drop' ); } );
	$wrap.on( 'dragleave', () => { dragDepth = Math.max( 0, dragDepth - 1 ); if ( ! dragDepth ) { $wrap.removeClass( 'is-drop' ); } } );
	$wrap.on( 'dragover', ( e ) => { e.preventDefault(); e.originalEvent.dataTransfer.dropEffect = 'copy'; } );
	$wrap.on( 'drop', ( e ) => {
		e.preventDefault();
		dragDepth = 0;
		$wrap.removeClass( 'is-drop' );
		if ( S.live ) { setLive( false ); }
		const dt = e.originalEvent.dataTransfer;
		const pos = canvasPct( e.originalEvent );
		pos.x = clamp( pos.x, 0, 100 );
		pos.y = clamp( pos.y, 0, 100 );
		const key = dt.getData( 'text/pxs-add' );
		if ( key ) { addElement( key, pos ); return; }
		const files = Array.prototype.slice.call( dt.files || [] ).filter( ( f ) => /^(image|video)\//.test( f.type ) );
		if ( ! files.length ) { return; }
		files.forEach( ( f, i ) => {
			const isVid = /^video\//.test( f.type );
			toast( `「${ f.name }」をアップロード中…` );
			uploadFile( f ).then( ( j ) => {
				const url = j.source_url;
				const p = { x: pos.x + i * 2, y: pos.y + i * 2 };
				const el = addElement( isVid ? 'video' : 'image', p, isVid ? { src: url } : { src: ( j.media_details && j.media_details.sizes && j.media_details.sizes.large ? j.media_details.sizes.large.source_url : url ), alt: j.alt_text || '', name: ( j.title && j.title.raw ) || '画像' } );
				if ( el ) { toast( 'アップロードしました', 'ok' ); }
			} ).catch( ( err ) => toast( err.message, 'error' ) );
		} );
	} );

	/* ------------------------------------------------------------------
	 * レイヤー・背景リスト
	 * ------------------------------------------------------------------ */
	$layers.on( 'click', '.pxs-layer', function ( e ) {
		if ( e.target.closest( '[data-act]' ) ) { return; }
		select( { k: 'el', id: this.getAttribute( 'data-el' ) } );
	} );
	$layers.on( 'dblclick', '.pxs-layer-name', function () {
		const el = findEl( this.closest( '.pxs-layer' ).getAttribute( 'data-el' ) );
		const name = window.prompt( 'レイヤー名', elName( el ) );
		if ( name != null ) { el.name = name.slice( 0, 60 ); commit( { insp: true } ); }
	} );
	let dragLayer = null;
	$layers.on( 'dragstart', '.pxs-layer', function ( e ) { dragLayer = this.getAttribute( 'data-el' ); e.originalEvent.dataTransfer.setData( 'text/plain', dragLayer ); this.classList.add( 'is-drag' ); } );
	$layers.on( 'dragend', '.pxs-layer', function () { this.classList.remove( 'is-drag' ); $layers.find( '.is-over' ).removeClass( 'is-over' ); } );
	$layers.on( 'dragover', '.pxs-layer', function ( e ) { if ( dragLayer ) { e.preventDefault(); $layers.find( '.is-over' ).removeClass( 'is-over' ); this.classList.add( 'is-over' ); } } );
	$layers.on( 'drop', '.pxs-layer', function ( e ) {
		e.preventDefault();
		const target = this.getAttribute( 'data-el' );
		if ( ! dragLayer || target === dragLayer ) { return; }
		const list = sortedEls();
		const from = list.findIndex( ( x ) => x.id === dragLayer );
		const item = list.splice( from, 1 )[ 0 ];
		const to = list.findIndex( ( x ) => x.id === target );
		list.splice( to, 0, item );
		reorderZ( list );
		dragLayer = null;
		commit( { insp: true } );
	} );
	$bglist.on( 'click', '.pxs-bgitem', function () { select( { k: 'bg', id: this.getAttribute( 'data-bg' ) } ); } );

	/* ------------------------------------------------------------------
	 * タイムライン
	 * ------------------------------------------------------------------ */
	const trackPct = ( track, ev ) => {
		const r = track.getBoundingClientRect();
		return clamp( ( ev.clientX - r.left ) / r.width * 100, 0, 100 );
	};
	const step = ( v, ev ) => ( ev.shiftKey ? rnd( v, 1 ) : Math.round( v * 2 ) / 2 );

	$tl.on( 'pointerdown', '[data-ruler]', function ( e ) {
		e.preventDefault();
		const track = this;
		stopPlay();
		setPH( trackPct( track, e ) );
		drag( ( ev ) => setPH( trackPct( track, ev ) ) );
	} );
	$tl.on( 'pointerdown', '.pxs-tl-bar', function ( e ) {
		e.preventDefault();
		e.stopPropagation();
		const id = this.getAttribute( 'data-el' );
		const el = findEl( id );
		if ( ! el ) { return; }
		if ( S.sel.k !== 'el' || S.sel.id !== id ) {
			S.sel = { k: 'el', id };
			updateSelection();
			renderLayers();
			renderBgList();
			renderInspector();
			$tl.find( '.pxs-tl-row' ).removeClass( 'is-sel' ).filter( `[data-el="${ id }"]` ).addClass( 'is-sel' );
		}
		const bar = this;
		const track = bar.parentNode;
		const hd = e.target.getAttribute( 'data-h' );
		const p0 = trackPct( track, e );
		const s0 = el.start;
		const e0 = el.end;
		const span = e0 - s0;
		let moved = false;
		drag( ( ev ) => {
			const d = trackPct( track, ev ) - p0;
			if ( ! moved && Math.abs( d ) < 0.2 ) { return; }
			moved = true;
			if ( hd === 'l' ) { el.start = clamp( step( s0 + d, ev ), 0, el.end ); }
			else if ( hd === 'r' ) { el.end = clamp( step( e0 + d, ev ), el.start, 100 ); }
			else { el.start = clamp( step( s0 + d, ev ), 0, 100 - span ); el.end = rnd( el.start + span, 2 ); }
			bar.style.left = el.start + '%';
			bar.style.width = ( el.end - el.start ) + '%';
			const bt = bar.querySelector( '.pxs-tl-bt' );
			if ( bt ) { bt.textContent = rnd( el.start, 1 ) + '–' + rnd( el.end, 1 ) + '%'; }
			updateCanvasState();
		}, () => { if ( moved ) { commit( { canvas: false, insp: S.tab === 'layout' } ); } } );
	} );
	$tl.on( 'pointerdown', '.pxs-tl-bgmark', function ( e ) {
		e.preventDefault();
		e.stopPropagation();
		const bg = findBg( this.getAttribute( 'data-bg' ) );
		const track = this.parentNode;
		const mark = this;
		let moved = false;
		drag( ( ev ) => {
			moved = true;
			bg.start = clamp( step( trackPct( track, ev ), ev ), 0.5, 100 );
			mark.style.left = bg.start + '%';
		}, () => {
			if ( moved ) { sortBgs(); S.sel = { k: 'bg', id: bg.id }; commit( { insp: true } ); }
			else { select( { k: 'bg', id: bg.id } ); }
		} );
	} );
	$tl.on( 'click', '.pxs-tl-seg', function () { select( { k: 'bg', id: this.getAttribute( 'data-bg' ) } ); } );
	$tl.on( 'click', '.pxs-tl-label[data-el]', function () { select( { k: 'el', id: this.getAttribute( 'data-el' ) } ); } );
	$tl.on( 'change', '.pxs-ph-input', function () { setPH( parseFloat( this.value ) || 0 ); } );

	function setLive( on ) {
		if ( S.editing ) { finishTextEdit(); }
		S.live = !! on;
		if ( ! on ) { stopPlay(); }
		renderCanvas();
		$tl.find( '[data-act="toggle-live"]' ).prop( 'checked', S.live );
	}
	function togglePlay() {
		if ( S.playing ) { stopPlay(); return; }
		if ( ! S.live ) { setLive( true ); }
		if ( S.ph >= 99.9 ) { setPH( 0 ); }
		S.playing = true;
		const total = Math.max( 3000, S.scene.settings.length * 25 );
		let last = performance.now();
		const tick = ( t ) => {
			if ( ! S.playing ) { return; }
			const v = S.ph + ( t - last ) / total * 100;
			last = t;
			if ( v >= 100 ) { setPH( 100 ); stopPlay(); return; }
			setPH( v );
			S.raf = requestAnimationFrame( tick );
		};
		S.raf = requestAnimationFrame( tick );
		renderTimeline();
	}
	function stopPlay() {
		if ( ! S.playing ) { return; }
		S.playing = false;
		cancelAnimationFrame( S.raf );
		renderTimeline();
	}

	/* ------------------------------------------------------------------
	 * アニメーション試写
	 * ------------------------------------------------------------------ */
	function testAnim( which ) {
		const el = selEl();
		if ( ! el ) { return; }
		if ( S.live ) { setLive( false ); }
		if ( S.ph < el.start || S.ph > el.end ) { setPH( el.start + Math.min( 2, ( el.end - el.start ) / 2 ) ); }
		const n = elNode( el.id );
		if ( ! n ) { return; }
		const anim = n.querySelector( '.pxs-anim' );
		const lp = n.querySelector( '.pxs-loop' );
		if ( which === 'loop' ) {
			if ( el.loop.type === 'none' ) { toast( '動きが「なし」になっています' ); return; }
			if ( lp._testing ) { R.stop( lp ); lp.classList.remove( 'pxs-shine' ); lp._testing = false; return; }
			const def = R.loopDef( el.loop.type ) || { dur: 3000, ease: 'ease-in-out' };
			const dur = el.loop.duration || def.dur;
			lp.style.setProperty( '--a', el.loop.strength );
			if ( el.loop.type === 'shine' ) { lp.classList.add( 'pxs-shine' ); lp.style.setProperty( '--shine-dur', dur + 'ms' ); } else { lp.style.animation = `pxs-loop-${ el.loop.type } ${ dur }ms ${ def.ease } 0ms infinite`; }
			lp._testing = true;
			toast( 'もう一度「試す」を押すと停止します' );
			return;
		}
		const a = el[ which ];
		if ( a.type === 'none' ) { toast( 'アニメーションが「なし」になっています' ); return; }
		const ez = /^typewriter/.test( a.type ) ? `steps(${ clamp( n.textContent.trim().length, 4, 80 ) }, end)` : R.ease( a.easing );
		const dur = a.mode === 'scroll' ? Math.max( 600, a.duration ) : a.duration;
		anim.style.setProperty( '--d', a.dist + 'px' );
		if ( which === 'enter' && el.type === 'text' && a.split !== 'none' && a.mode !== 'scroll' ) {
			const chars = R.splitText( n.querySelector( '.pxs-content' ), a.split );
			chars.forEach( ( c, i ) => {
				c.style.setProperty( '--d', a.dist + 'px' );
				R.play( c, 'pxs-in-' + a.type, dur, ez, a.delay + i * a.stagger, false, i === chars.length - 1 ? () => setTimeout( renderCanvas, 400 ) : null );
			} );
			return;
		}
		R.play( anim, 'pxs-in-' + a.type, dur, ez, a.mode === 'scroll' ? 0 : a.delay, which === 'exit', () => setTimeout( () => R.stop( anim ), which === 'exit' ? 500 : 0 ) );
	}

	/* ------------------------------------------------------------------
	 * 保存・プレビュー
	 * ------------------------------------------------------------------ */
	function save() {
		if ( S.editing ) { finishTextEdit(); }
		const $b = $app.find( '[data-act="save"]' ).prop( 'disabled', true );
		$app.find( '.pxs-save-status' ).text( '保存中…' ).removeClass( 'is-dirty' );
		$.post( B.ajaxUrl, {
			action: 'pxs_save',
			nonce: B.saveNonce,
			post_id: B.postId,
			title: S.title,
			data: JSON.stringify( S.scene ),
		} ).done( ( r ) => {
			if ( r && r.success ) {
				S.dirty = false;
				$app.find( '.pxs-save-status' ).text( '保存しました（' + r.data.saved + '）' );
				toast( '保存しました', 'ok' );
			} else {
				const msg = r && r.data && r.data.message ? r.data.message : '保存に失敗しました';
				$app.find( '.pxs-save-status' ).text( msg ).addClass( 'is-dirty' );
				toast( msg, 'error' );
			}
		} ).fail( ( x ) => {
			const msg = x.responseJSON && x.responseJSON.data && x.responseJSON.data.message ? x.responseJSON.data.message : '保存に失敗しました（通信エラー）';
			$app.find( '.pxs-save-status' ).text( msg ).addClass( 'is-dirty' );
			toast( msg, 'error' );
		} ).always( () => $b.prop( 'disabled', false ) );
	}
	function preview() {
		if ( S.editing ) { finishTextEdit(); }
		const f = document.createElement( 'form' );
		f.method = 'post';
		f.action = B.previewUrl;
		f.target = 'pxs-preview-' + B.postId;
		const add = ( n, v ) => { const i = document.createElement( 'input' ); i.type = 'hidden'; i.name = n; i.value = v; f.appendChild( i ); };
		add( 'action', 'pxs_preview' );
		add( 'nonce', B.prevNonce );
		add( 'post_id', B.postId );
		add( 'data', JSON.stringify( S.scene ) );
		document.body.appendChild( f );
		f.submit();
		f.remove();
	}
	function copyShortcode() {
		const sc = `[parallax_scene id="${ B.postId }"]`;
		const done = () => toast( 'ショートコードをコピーしました', 'ok' );
		if ( navigator.clipboard && window.isSecureContext ) {
			navigator.clipboard.writeText( sc ).then( done, () => window.prompt( 'コピーしてください', sc ) );
		} else {
			window.prompt( 'コピーしてください', sc );
		}
	}
	function help() {
		$app.find( '.pxs-modal' ).prop( 'hidden', false ).html( `<div class="pxs-modal-box">
			<button type="button" class="pxs-icon-btn pxs-modal-x" data-act="close-modal"><span class="dashicons dashicons-no-alt"></span></button>
			<h2>使い方</h2>
			<ol>
				<li>左の「パーツを追加」からキャンバスへドラッグして配置します（画像・動画ファイルは直接ドロップでアップロード）。</li>
				<li>下のタイムラインのバーで「スクロールのどこからどこまで表示するか」を決めます。背景のマーカーで背景の切り替え位置を調整します。</li>
				<li>右のパネルで登場・退出・ループのアニメーション、パララックス（スクロール連動の動き）を設定します。</li>
				<li>上部の PC／タブレット／スマホ を切り替えると、そのデバイス用に位置や文字サイズを個別調整できます。</li>
				<li>保存したらショートコード <code>[parallax_scene id="${ B.postId }"]</code> を固定ページ・投稿に貼り付けます（ブロック「パララックスシーン」でも可）。</li>
			</ol>
			<h2>ショートカット</h2>
			<table>
				<tr><td>Ctrl + S</td><td>保存</td></tr>
				<tr><td>Ctrl + Z / Ctrl + Shift + Z</td><td>元に戻す / やり直す</td></tr>
				<tr><td>Ctrl + D</td><td>複製</td></tr>
				<tr><td>Ctrl + C / Ctrl + V</td><td>コピー / 貼り付け</td></tr>
				<tr><td>Delete</td><td>削除</td></tr>
				<tr><td>矢印キー（+Shift）</td><td>0.1%（1%）移動</td></tr>
				<tr><td>Shift を押しながらドラッグ</td><td>スナップ（吸着）を無効化</td></tr>
				<tr><td>Space</td><td>スクロール再生 / 停止</td></tr>
				<tr><td>Esc</td><td>テキスト編集を終了 / 選択解除</td></tr>
			</table>
		</div>` );
	}

	/* ------------------------------------------------------------------
	 * アクション
	 * ------------------------------------------------------------------ */
	function alignEl( el, v ) {
		const n = elNode( el.id );
		const cr = $canvas[ 0 ].getBoundingClientRect();
		const r = n.getBoundingClientRect();
		const w = r.width / cr.width * 100;
		const hh = r.height / cr.height * 100;
		const p = {};
		if ( v === 'left' ) { p.x = 0; }
		if ( v === 'hcenter' ) { p.x = ( 100 - w ) / 2; }
		if ( v === 'right' ) { p.x = 100 - w; }
		if ( v === 'top' ) { p.y = 0; }
		if ( v === 'vcenter' ) { p.y = ( 100 - hh ) / 2; }
		if ( v === 'bottom' ) { p.y = 100 - hh; }
		if ( v === 'full' ) { Object.assign( p, { x: 0, y: 0, w: 100, h: 100 } ); }
		setL( el, p );
		commit( { insp: true } );
	}

	$app.on( 'click', '[data-act]', function ( e ) {
		const act = this.getAttribute( 'data-act' );
		if ( this.type === 'checkbox' ) { return; }
		const el = selEl();
		const bg = selBg();
		switch ( act ) {
			case 'save': save(); break;
			case 'preview': preview(); break;
			case 'undo': undo(); break;
			case 'redo': redo(); break;
			case 'help': help(); break;
			case 'close-modal': $app.find( '.pxs-modal' ).prop( 'hidden', true ); break;
			case 'copy-sc': copyShortcode(); break;
			case 'sel-scene': select( { k: 'scene' } ); break;
			case 'play': togglePlay(); break;
			case 'del': if ( el ) { removeEl( el.id ); } break;
			case 'del-el': e.stopPropagation(); removeEl( this.getAttribute( 'data-id' ) ); break;
			case 'dup': if ( el ) { duplicateEl( el ); } break;
			case 'front': if ( el ) { el.z = maxZ() + 1; reorderZ( sortedEls() ); commit( { insp: true } ); } break;
			case 'back': if ( el ) { const l = sortedEls().filter( ( x ) => x !== el ); l.push( el ); reorderZ( l ); commit( { insp: true } ); } break;
			case 'align': if ( el ) { alignEl( el, this.getAttribute( 'data-v' ) ); } break;
			case 'reset-dev': if ( el ) { el.layout[ S.device ] = {}; commit( { insp: true } ); } break;
			case 'range-start': if ( el ) { el.start = Math.min( rnd( S.ph, 1 ), el.end ); commit( { insp: true } ); } break;
			case 'range-end': if ( el ) { el.end = Math.max( rnd( S.ph, 1 ), el.start ); commit( { insp: true } ); } break;
			case 'range-all': if ( el ) { el.start = 0; el.end = 100; commit( { insp: true } ); } break;
			case 'test-enter': testAnim( 'enter' ); break;
			case 'test-exit': testAnim( 'exit' ); break;
			case 'test-loop': testAnim( 'loop' ); break;
			case 'px-preset': if ( el ) { Object.assign( el.parallax, JSON.parse( this.getAttribute( 'data-v' ) ) ); commit( { insp: true } ); } break;
			case 'media': {
				const k = this.getAttribute( 'data-k' );
				const type = this.getAttribute( 'data-mtype' );
				const t = inspTarget();
				pickMedia( type, false, ( a ) => {
					setPath( t, k, type === 'video' || S.sel.k === 'bg' ? a.url : attUrl( a ) );
					if ( k === 'src' && el && a.alt && ! el.alt ) { el.alt = a.alt; }
					commit( { insp: true } );
				} );
				break;
			}
			case 'media-clear': setPath( inspTarget(), this.getAttribute( 'data-k' ), '' ); commit( { insp: true } ); break;
			case 'mq-add-text': if ( el ) { el.marquee.items.push( { type: 'text', text: 'TEXT ✦', src: '', alt: '' } ); commit( { insp: true } ); } break;
			case 'mq-add-img': if ( el ) { pickMedia( 'image', true, ( list ) => { list.forEach( ( a ) => el.marquee.items.push( { type: 'image', src: attUrl( a ), alt: a.alt || '', text: '' } ) ); commit( { insp: true } ); } ); } break;
			case 'mq-del': if ( el ) { el.marquee.items.splice( +this.getAttribute( 'data-i' ), 1 ); commit( { insp: true } ); } break;
			case 'mq-up': if ( el ) { const i = +this.getAttribute( 'data-i' ); if ( i > 0 ) { const it = el.marquee.items.splice( i, 1 )[ 0 ]; el.marquee.items.splice( i - 1, 0, it ); commit( { insp: true } ); } } break;
			case 'bg-add': {
				const nb = defBg();
				const last = S.scene.backgrounds[ S.scene.backgrounds.length - 1 ];
				let st = S.ph > last.start + 1 ? rnd( S.ph, 1 ) : rnd( last.start + ( 100 - last.start ) / 2, 1 );
				if ( st >= 100 ) { st = 99; }
				nb.start = st;
				nb.type = 'gradient';
				nb.gradient = GRADIENTS[ S.scene.backgrounds.length % GRADIENTS.length ];
				S.scene.backgrounds.push( nb );
				sortBgs();
				S.sel = { k: 'bg', id: nb.id };
				setPH( nb.start + 0.5 );
				commit( { insp: true } );
				break;
			}
			case 'bg-del':
				if ( bg && S.scene.backgrounds.length > 1 ) {
					S.scene.backgrounds = S.scene.backgrounds.filter( ( b ) => b !== bg );
					sortBgs();
					S.sel = { k: 'scene' };
					commit( { insp: true } );
				}
				break;
			case 'grad': if ( bg ) { bg.gradient = this.getAttribute( 'data-v' ); commit( { insp: true } ); } break;
			case 'bg-test':
				if ( bg ) {
					setLive( true );
					setPH( Math.max( 0, bg.start - 1 ) );
					setTimeout( () => setPH( bg.start + 0.5 ), 120 );
				}
				break;
		}
	} );
	$app.on( 'change', '[data-act="toggle-live"]', function () { setLive( this.checked ); } );
	$app.on( 'change', '[data-act="toggle-hideout"]', function () { S.hideOut = this.checked; $canvas.toggleClass( 'hide-out', S.hideOut ); } );
	$app.on( 'click', '[data-dev]', function () {
		if ( S.editing ) { finishTextEdit(); }
		S.device = this.getAttribute( 'data-dev' );
		renderAll();
	} );
	$app.on( 'input', '.pxs-title', function () { S.title = this.value; S.dirty = true; $app.find( '.pxs-save-status' ).text( '未保存の変更があります' ).addClass( 'is-dirty' ); } );
	$app.on( 'click', '.pxs-modal', function ( e ) { if ( e.target === this ) { this.hidden = true; } } );

	/* ------------------------------------------------------------------
	 * キーボード
	 * ------------------------------------------------------------------ */
	$( document ).on( 'keydown', ( e ) => {
		const tag = ( e.target.tagName || '' ).toLowerCase();
		const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
		const mod = e.ctrlKey || e.metaKey;
		const k = e.key.toLowerCase();
		if ( mod && k === 's' ) { e.preventDefault(); save(); return; }
		if ( e.key === 'Escape' ) {
			if ( S.editing ) { finishTextEdit(); return; }
			if ( ! $app.find( '.pxs-modal' ).prop( 'hidden' ) ) { $app.find( '.pxs-modal' ).prop( 'hidden', true ); return; }
			if ( ! typing ) { select( { k: 'scene' } ); }
			return;
		}
		if ( typing ) { return; }
		if ( mod && k === 'z' ) { e.preventDefault(); if ( e.shiftKey ) { redo(); } else { undo(); } return; }
		if ( mod && k === 'y' ) { e.preventDefault(); redo(); return; }
		if ( e.key === ' ' ) { e.preventDefault(); togglePlay(); return; }
		const el = selEl();
		if ( mod && k === 'v' && S.clip ) { e.preventDefault(); const c = normEl( clone( S.clip ) ); S.scene.elements.push( c ); c.id = uid( 'e' ); c.z = maxZ() + 1; c.layout.desktop.x += 2; c.layout.desktop.y += 2; S.sel = { k: 'el', id: c.id }; commit( { insp: true } ); return; }
		if ( ! el ) { return; }
		if ( mod && k === 'd' ) { e.preventDefault(); duplicateEl( el ); return; }
		if ( mod && k === 'c' ) { S.clip = clone( el ); toast( 'コピーしました' ); return; }
		if ( e.key === 'Delete' || e.key === 'Backspace' ) { e.preventDefault(); removeEl( el.id ); return; }
		const mv = { ArrowLeft: [ -1, 0 ], ArrowRight: [ 1, 0 ], ArrowUp: [ 0, -1 ], ArrowDown: [ 0, 1 ] }[ e.key ];
		if ( mv ) {
			e.preventDefault();
			const s = e.shiftKey ? 1 : 0.1;
			const L = getL( el );
			setL( el, { x: L.x + mv[ 0 ] * s, y: L.y + mv[ 1 ] * s } );
			commit( { insp: S.tab === 'layout', timeline: false, layers: false, bgs: false } );
		}
	} );

	window.addEventListener( 'beforeunload', ( e ) => {
		if ( S.dirty ) { e.preventDefault(); e.returnValue = ''; }
	} );
	let rzT;
	window.addEventListener( 'resize', () => { clearTimeout( rzT ); rzT = setTimeout( fit, 80 ); } );

	renderAll();
	requestAnimationFrame( fit );
}( jQuery ) );
