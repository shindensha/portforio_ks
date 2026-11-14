import { bgState, playVideo, switchBackground } from '../shared/scene-bg';

/**
 * Scroll scene: progress 0…1 while the scene's tall box passes the viewport. The value is
 * written to --neco-scene-progress / data-neco-progress and announced to listeners with the
 * "neco:scene-progress" event (the Motion runtime plays child timelines from it).
 * With reduced motion, or "simplify on mobile" on phones, the scene does not run.
 */
const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const mobile = window.matchMedia( '(max-width: 781px)' );

const scenes = Array.from(
	document.querySelectorAll< HTMLElement >(
		'.wp-block-neco-scroll-scene[data-neco-scene]'
	)
);

function active( scene: HTMLElement ): boolean {
	return (
		! reduce.matches &&
		! ( mobile.matches && scene.classList.contains( 'is-simplify-mobile' ) )
	);
}

let frame = 0;
function update(): void {
	frame = 0;
	const vh = window.innerHeight || 1;
	for ( const scene of scenes ) {
		if ( ! scene.classList.contains( 'is-neco-running' ) ) {
			continue;
		}
		const rect = scene.getBoundingClientRect();
		if ( rect.bottom < -vh || rect.top > vh * 2 ) {
			continue; // Far off screen: skip.
		}
		const distance = Math.max( 1, rect.height - vh );
		const progress = Math.min( 1, Math.max( 0, -rect.top / distance ) );
		const rounded = Math.round( progress * 1000 ) / 1000;
		switchBackground( scene, rounded * 100 );
		if ( scene.dataset.necoProgress !== String( rounded ) ) {
			scene.dataset.necoProgress = String( rounded );
			scene.style.setProperty(
				'--neco-scene-progress',
				String( rounded )
			);
			scene.dispatchEvent(
				new CustomEvent( 'neco:scene-progress', {
					detail: { progress: rounded },
				} )
			);
		}
	}
}

function schedule(): void {
	if ( ! frame ) {
		frame = window.requestAnimationFrame( update );
	}
}

function setup(): void {
	for ( const scene of scenes ) {
		const run = active( scene );
		scene.classList.toggle( 'is-neco-running', run );
		const bgs = bgState( scene );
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
			scene.dataset.necoProgress = '1';
			scene.style.setProperty( '--neco-scene-progress', '1' );
			scene.dispatchEvent(
				new CustomEvent( 'neco:scene-progress', {
					detail: { progress: 1 },
				} )
			);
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
	// History restore (bfcache): recompute.
	window.addEventListener( 'pageshow', setup );
}

export {};
