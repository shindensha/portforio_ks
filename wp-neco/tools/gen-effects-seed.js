/**
 * Builds the initial effect dictionary (plugin/data/effects/*.json) from the legacy
 * Parallax Studio preset list plus the effects found in the other legacy plugins.
 *
 * The dictionary only describes effects (id, label, parameters, origin). Each entry starts
 * with status "planned"; it becomes "ready" when its CSS/JS has been written for WP-NECO.
 *
 * Usage: node tools/gen-effects-seed.js
 */
const fs = require( 'fs' );
const path = require( 'path' );
const vm = require( 'vm' );

const root = path.resolve( __dirname, '..' );
const outDir = path.join( root, 'plugin', 'data', 'effects' );

// The legacy file only assigns a plain object to window.PXS_PRESETS.
const sandbox = { window: {} };
vm.runInNewContext(
	fs.readFileSync( path.join( root, 'legacy/parallax-studio/parallax-studio/assets/js/presets.js' ), 'utf8' ),
	sandbox,
	{ timeout: 1000 }
);
const presets = sandbox.window.PXS_PRESETS;

const timing = {
	duration: { type: 'ms', default: 'token:motion.duration.slow', min: 0, max: 20000 },
	delay: { type: 'ms', default: 0, min: 0, max: 20000 },
	easing: { type: 'easing', default: 'token:motion.easing.out' },
};
const split = {
	split: { type: 'enum', options: [ 'none', 'chars', 'words', 'lines' ], default: 'none' },
	stagger: { type: 'ms', default: 50, min: 0, max: 2000 },
};

const files = {};
const add = ( file, def ) => {
	( files[ file ] = files[ file ] || [] ).push( { status: 'planned', targets: [ '*' ], cost: 1, ...def } );
};

// Entrance / exit (the exit plays the same keyframes in reverse).
for ( const [ key, enterLabel, exitLabel, group ] of presets.enter ) {
	add( 'reveal', {
		id: `reveal.${ key }`,
		layer: 'anim',
		label: enterLabel,
		labelExit: exitLabel,
		category: group,
		triggers: [ 'inview', 'load', 'scroll', 'timeline' ],
		params: { ...timing, distance: { type: 'length', default: 'token:motion.reveal.distance' }, ...split },
		reducedMotion: 'fade-only',
		source: `pxs:enter:${ key }`,
	} );
}

// Loops while visible.
for ( const [ key, label, duration, easing ] of presets.loop ) {
	if ( key === 'none' ) {
		continue;
	}
	add( 'loop', {
		id: `loop.${ key }`,
		layer: 'anim',
		label,
		category: 'ループ',
		triggers: [ 'visible' ],
		params: {
			duration: { type: 'ms', default: duration, min: 100, max: 60000 },
			delay: { type: 'ms', default: 0, min: 0, max: 20000 },
			strength: { type: 'number', default: 1, min: 0, max: 5 },
			easing: { type: 'easing', default: easing },
		},
		reducedMotion: 'static',
		source: `pxs:loop:${ key }`,
	} );
}

// Background transitions inside a scroll scene / hero.
for ( const [ key, label ] of presets.bg ) {
	add( 'scene-transition', {
		id: `transition.${ key }`,
		layer: 'anim',
		label,
		category: '背景の切り替え',
		triggers: [ 'scroll', 'timeline' ],
		targets: [ 'neco/scroll-scene', 'neco/hero' ],
		params: {
			duration: { type: 'ms', default: 1000, min: 0, max: 10000 },
			easing: { type: 'easing', default: 'ease-in-out' },
		},
		reducedMotion: 'fade-only',
		source: `pxs:bg:${ key }`,
	} );
}

// Easing presets become selectable values, not effects.
const easings = presets.easing.map( ( [ key, label, css ] ) => ( { id: key, label, css } ) );

// Effects from the other legacy plugins and the new ones planned in addendum 02 §2.
const scroll = [
	[ 'scroll.parallax', 'パララックス', { y: { type: 'number', default: 30, min: -400, max: 400 }, x: { type: 'number', default: 0, min: -400, max: 400 }, rotate: { type: 'number', default: 0, min: -1440, max: 1440 }, scale: { type: 'number', default: 0, min: -200, max: 500 }, opacity: { type: 'enum', options: [ 'none', 'in', 'out', 'inout' ], default: 'none' } }, 'pxs:parallax' ],
	[ 'scroll.bg-parallax', '背景パララックス', { strength: { type: 'number', default: 25, min: 0, max: 100 } }, 'suzaku:backgroundParallax' ],
	[ 'scroll.zoom', 'スクロールズーム', { from: { type: 'number', default: 1, min: 0.2, max: 3 }, to: { type: 'number', default: 1.2, min: 0.2, max: 3 } }, 'new:24' ],
	[ 'scroll.pin', 'ピン止め（登場・中間・退出）', { distance: { type: 'number', default: 240, min: 100, max: 1000 }, distanceMobile: { type: 'number', default: 160, min: 100, max: 1000 }, pinOnMobile: { type: 'boolean', default: true } }, 'suzaku:pinned-box' ],
	[ 'scroll.sticky', 'スティッキー演出', { offset: { type: 'length', default: '0px' } }, 'new:25' ],
	[ 'scroll.blur-reveal', 'スクロールで背景をぼかして文字を表示', { blur: { type: 'number', default: 8, min: 0, max: 40 }, start: { type: 'number', default: 80, min: 0, max: 100 }, distance: { type: 'number', default: 40, min: 5, max: 100 } }, 'suzaku:scrollBlur' ],
	[ 'scroll.video', 'スクロール連動動画', {}, 'new:29' ],
	[ 'scroll.horizontal', '横スクロールセクション', {}, 'new:extra' ],
];
for ( const [ id, label, params, source ] of scroll ) {
	add( 'scroll', { id, layer: 'anim', label, category: 'スクロール連動', triggers: [ 'scroll' ], params, reducedMotion: 'static', source, cost: 2 } );
}

const text = [
	[ 'text.typing', 'タイピング', { speed: { type: 'ms', default: 60, min: 10, max: 500 }, startDelay: { type: 'ms', default: 0 }, target: { type: 'enum', options: [ 'heading', 'body', 'both' ], default: 'heading' } }, 'suzaku:typingAnimation' ],
	[ 'text.split-reveal', 'テキストアニメーション（文字・単語ごと）', { ...timing, ...split }, 'new:26' ],
	[ 'text.count-up', '数値カウントアップ', { duration: { type: 'ms', default: 1600, min: 100, max: 20000 } }, 'new:28' ],
	[ 'text.marquee', '常時横スクロール', { speed: { type: 'number', default: 80, min: 5, max: 2000 }, gap: { type: 'number', default: 48, min: 0, max: 600 }, direction: { type: 'enum', options: [ 'left', 'right', 'up', 'down' ], default: 'left' }, pauseOnHover: { type: 'boolean', default: false } }, 'pxs:marquee' ],
];
for ( const [ id, label, params, source ] of text ) {
	add( 'text', { id, layer: 'anim', label, category: 'テキスト', triggers: [ 'inview', 'load' ], targets: [ 'core/heading', 'core/paragraph', 'neco/heading', 'neco/marquee' ], params, reducedMotion: 'static', source } );
}

// Decoration and text move separately (Midashi Designs).
const HEADING_LABELS = {
	fade: 'フェードアップ',
	slide: 'スライドクロス（装飾←／文字→）',
	draw: 'ドロー（線が伸びて文字が現れる）',
	curtain: 'カーテン（帯が横切って文字が出現）',
	chars: '一文字ずつ',
	zoom: 'ぼかしからズーム',
	pop: 'ポップ（文字の後に装飾が弾む）',
};
for ( const [ key, label ] of Object.entries( HEADING_LABELS ) ) {
	add( 'heading', { id: `heading.${ key }`, layer: 'anim', label: `見出し：${ label }`, category: '見出しデザイン', triggers: [ 'inview' ], targets: [ 'neco/heading' ], params: { ...timing }, reducedMotion: 'static', source: `midashi:${ key }` } );
}

const statics = [
	[ 'static.text-mask', 'テキストマスク', 'new:01' ],
	[ 'static.shape-mask', 'シェイプマスク', 'new:02' ],
	[ 'static.duotone', 'デュオトーン（標準機能を使用）', 'core:duotone' ],
	[ 'static.blend', 'ブレンドモード', 'pxs:style.blend' ],
	[ 'static.filter', '画像フィルター', 'pxs:style.filter' ],
	[ 'static.gradient-overlay', 'グラデーションオーバーレイ', 'suzaku:overlay' ],
	[ 'static.glass', 'ガラスエフェクト', 'new:07' ],
	[ 'static.glow', 'グロー・ネオン', 'pxs:style.tshadow' ],
	[ 'static.grain', 'グレイン・ノイズ', 'new:09' ],
	[ 'static.layered', '画像の重なり・透過合成', 'new:10' ],
	[ 'static.shape-divider', '境界線の形状', 'suzaku:shape' ],
	[ 'static.pattern-bg', '2色パターン背景', 'suzaku:backgroundPattern' ],
];
for ( const [ id, label, source ] of statics ) {
	add( 'static', { id, layer: 'static', label, category: '画像・文字加工', triggers: [], params: {}, reducedMotion: 'none', source, cost: 0 } );
}

const interact = [
	[ 'click.lightbox', 'ライトボックス', [ 'click' ], 'core:lightbox' ],
	[ 'hover.zoom', 'ホバーズーム', [ 'hover' ], 'new:12' ],
	[ 'hover.swap', 'ホバー画像切替', [ 'hover' ], 'new:13' ],
	[ 'hover.flip', 'フリップカード', [ 'hover', 'click' ], 'new:14' ],
	[ 'hover.tilt', '3Dチルト', [ 'hover' ], 'new:15' ],
	[ 'hover.lens', '画像ズームレンズ', [ 'hover' ], 'new:16' ],
	[ 'hover.magnetic', 'マグネティック', [ 'hover' ], 'new:19' ],
	[ 'hover.blur-reveal', 'ホバーで背景をぼかして文字を表示', [ 'hover' ], 'suzaku:hoverReveal' ],
	[ 'hover.lift', 'ホバーで浮き上がる', [ 'hover' ], 'new:extra' ],
	[ 'click.ripple', 'クリックエフェクト', [ 'click' ], 'new:20' ],
];
for ( const [ id, label, triggers, source ] of interact ) {
	add( 'interact', { id, layer: 'interact', label, category: 'ホバー・クリック', triggers, params: {}, reducedMotion: 'none', source } );
}

const page = [
	[ 'page.load-sequence', 'ページ読み込み時の登場（F01）', 'new:F01' ],
	[ 'page.transition', 'ページトランジション', 'new:30' ],
	[ 'page.cursor', 'カスタムカーソル（F03）', 'new:F03' ],
	[ 'page.loader', 'ローディングアニメーション（F04）', 'new:F04' ],
	[ 'svg.line-draw', 'SVGラインドロー', 'new:27' ],
	[ 'reveal.mask', 'マスクリビール', 'new:22' ],
	[ 'reveal.stagger', 'スタッガー（子要素を順に表示）', 'new:23' ],
];
for ( const [ id, label, source ] of page ) {
	add( 'page', { id, layer: 'anim', label, category: 'ページ・その他', triggers: [ 'load', 'inview' ], params: {}, reducedMotion: 'static', source } );
}

fs.mkdirSync( outDir, { recursive: true } );
let total = 0;
// Suzaku-based effects need the markup of the cover-type blocks.
const COVERS = [ 'neco/shaped-cover', 'neco/split-cover', 'neco/image-text-box', 'neco/pinned' ];
const patchDef = ( id, patch ) => {
	for ( const list of Object.values( files ) ) {
		for ( const effect of list ) {
			if ( effect.id === id ) {
				Object.assign( effect, patch );
			}
		}
	}
};
const PIN_ENTER = [ 'none', 'fade', 'zoom-in', 'zoom-out', 'up', 'down', 'left', 'right', 'blur' ];
patchDef( 'scroll.pin', {
	targets: [ 'neco/pinned' ],
	params: {
		distance: { type: 'number', default: 240, min: 100, max: 1000 },
		distanceMobile: { type: 'number', default: 160, min: 100, max: 1000 },
		pinOnMobile: { type: 'boolean', default: true },
		enter: { type: 'enum', options: PIN_ENTER, default: 'fade' },
		enterRatio: { type: 'number', default: 20, min: 0, max: 100 },
		middle: { type: 'enum', options: [ 'stay', 'zoom-in', 'zoom-out', 'up', 'down', 'left', 'right', 'rotate', 'blur' ], default: 'stay' },
		middleRatio: { type: 'number', default: 60, min: 0, max: 100 },
		exit: { type: 'enum', options: PIN_ENTER, default: 'fade' },
		exitRatio: { type: 'number', default: 20, min: 0, max: 100 },
		strength: { type: 'number', default: 50, min: 0, max: 100 },
		mediaOnly: { type: 'boolean', default: false },
	},
} );
patchDef( 'scroll.blur-reveal', { targets: [ 'neco/shaped-cover', 'core/cover' ] } );
patchDef( 'hover.blur-reveal', { targets: [ 'neco/shaped-cover', 'core/cover' ], params: { blur: { type: 'number', default: 10, min: 0, max: 40 } } } );
patchDef( 'scroll.bg-parallax', { targets: [ 'core/cover', 'core/group', ...COVERS ] } );
patchDef( 'text.typing', { targets: [ 'core/heading', 'core/paragraph', 'neco/heading', 'neco/marquee', ...COVERS ] } );
add( 'cover', {
	id: 'cover.side-in',
	layer: 'anim',
	label: '画像と文字が左右から現れる',
	category: 'カバー',
	triggers: [ 'inview', 'load' ],
	targets: COVERS.slice( 0, 3 ),
	params: { ...timing, distance: { type: 'number', default: 64, min: 0, max: 400 } },
	reducedMotion: 'static',
	source: 'suzaku:entranceAnimation',
} );

for ( const [ file, effects ] of Object.entries( files ) ) {
	fs.writeFileSync( path.join( outDir, `${ file }.json` ), JSON.stringify( { schema: 1, effects }, null, '\t' ) + '\n' );
	total += effects.length;
}
fs.writeFileSync( path.join( outDir, '_easings.json' ), JSON.stringify( { schema: 1, easings }, null, '\t' ) + '\n' );
console.log( `effects: ${ total }, easings: ${ easings.length }, files: ${ Object.keys( files ).length }` );
