/**
 * WP-NECO シーン: the stage sticks while the scene's tall box passes the screen; the
 * position (0…100 %) switches the backgrounds and sets each layer's look with the same
 * function the studio preview uses. With reduced motion, or "スマホでは省略" on phones, the
 * scene does not run and the layers stay a normal column.
 */
import { layerState, type Layer } from '../../scene-studio/src/model';
import { bgState, playVideo, switchBackground } from '../shared/scene-bg';

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const mobile = window.matchMedia( '(max-width: 781px)' );

interface Item {
	el: HTMLElement;
	layer: Pick< Layer, 'in' | 'out' | 'parallax' >;
	last: string;
}

const scenes = Array.from(
	document.querySelectorAll< HTMLElement >(
		'.wp-block-neco-scene[data-neco-studio-scene]'
	)
).map( ( el ) => ( {
	el,
	items: Array.from(
		el.querySelectorAll< HTMLElement >( '.neco-ss__layer[data-ss]' )
	).map( ( layerEl ): Item => {
		let data: any = {};
		try {
			data = JSON.parse( layerEl.dataset.ss || '{}' );
		} catch {
			data = {};
		}
		return {
			el: layerEl,
			layer: {
				in: data.in ?? null,
				out: data.out ?? null,
				parallax: Number( data.px ) || 0,
			},
			last: '',
		};
	} ),
} ) );

function active( scene: HTMLElement ): boolean {
	return (
		! reduce.matches &&
		! ( mobile.matches && scene.classList.contains( 'is-simplify-mobile' ) )
	);
}

function paint( item: Item, p: number, running: boolean ): void {
	const s = running
		? layerState( item.layer as Layer, p )
		: {
				opacity: 1,
				transform: '',
				filter: '',
				clipPath: '',
				letterSpacing: '',
				gone: false,
		  };
	const key = `${ s.opacity }|${ s.transform }|${ s.filter }|${ s.clipPath }|${ s.letterSpacing }`;
	if ( key === item.last ) {
		return;
	}
	item.last = key;
	const st = item.el.style;
	st.opacity = s.opacity === 1 ? '' : String( s.opacity );
	st.transform = s.transform;
	st.filter = s.filter;
	st.clipPath = s.clipPath;
	st.letterSpacing = s.letterSpacing;
	st.visibility = s.gone ? 'hidden' : '';
}

let frame = 0;
function update(): void {
	frame = 0;
	const vh = window.innerHeight || 1;
	for ( const { el, items } of scenes ) {
		const running = el.classList.contains( 'is-neco-running' );
		if ( ! running ) {
			continue;
		}
		const rect = el.getBoundingClientRect();
		if ( rect.bottom < -vh || rect.top > vh * 2 ) {
			continue;
		}
		const distance = Math.max( 1, rect.height - vh );
		const progress = Math.min( 1, Math.max( 0, -rect.top / distance ) );
		const p = Math.round( progress * 1000 ) / 10;
		switchBackground( el, p );
		el.dataset.necoProgress = String( p / 100 );
		el.style.setProperty( '--neco-scene-progress', String( p / 100 ) );
		items.forEach( ( item ) => paint( item, p, true ) );
	}
}

function schedule(): void {
	if ( ! frame ) {
		frame = window.requestAnimationFrame( update );
	}
}

function setup(): void {
	for ( const { el, items } of scenes ) {
		const run = active( el );
		el.classList.toggle( 'is-neco-running', run );
		const bgs = bgState( el );
		if ( bgs ) {
			if ( ! run ) {
				++bgs.token;
				bgs.current = 0;
				bgs.nodes.forEach( ( node, i ) => {
					node.classList.toggle( 'is-active', i === 0 );
					node.classList.remove( 'is-leaving', 'is-on-top' );
					node.style.animationName = '';
					playVideo( node, false );
				} );
			} else {
				playVideo( bgs.nodes[ bgs.current ], true );
			}
		}
		if ( ! run ) {
			items.forEach( ( item ) => paint( item, 100, false ) );
		}
	}
	update();
}

if ( scenes.length ) {
	setup();
	window.addEventListener( 'scroll', schedule, { passive: true } );
	window.addEventListener( 'resize', schedule );
	mobile.addEventListener?.( 'change', setup );
	reduce.addEventListener?.( 'change', setup );
	window.addEventListener( 'pageshow', setup );
}

export {};
