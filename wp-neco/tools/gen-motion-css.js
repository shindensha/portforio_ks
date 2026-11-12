/**
 * Generates the Motion stylesheets for entrance (reveal) and loop effects and marks the
 * implemented effects as "ready" in the effect dictionary.
 *
 * Every effect is described here by the state it starts from (entrances) or by the
 * keyframes it cycles through (loops). The CSS only sets WP-NECO custom properties;
 * modules/motion/assets/core.css composes them into translate / scale / rotate / opacity,
 * so several effects on one block never overwrite each other (design §7.2.4).
 *
 * The values were written for WP-NECO from the effect names; they are not taken from the
 * legacy Parallax Studio stylesheet (see docs/provenance.md).
 *
 * Usage: node tools/gen-motion-css.js
 */
const fs = require( 'fs' );
const path = require( 'path' );

const root = path.resolve( __dirname, '..' );
const assets = path.join( root, 'plugin', 'modules', 'motion', 'assets' );
const dictDir = path.join( root, 'plugin', 'data', 'effects' );

const D = 'var(--neco-rv-dist)';
const D2 = `calc(${ D } * 2)`;
const D3 = `calc(${ D } * 3)`;
const D4 = `calc(${ D } * 4)`;
const neg = ( v ) => `calc(${ v } * -1)`;

const BACK = 'cubic-bezier(.34,1.56,.64,1)';
const ELASTIC = 'cubic-bezier(.5,1.9,.45,.8)';

/*
 * Entrance effects: starting state.
 * x, y: length/percentage   s, sx, sy: scale factors   r: z rotation
 * rx, ry: 3D rotation (needs transform)   skew: skewX (needs transform)
 * o: opacity   blur: length (needs filter)   ls: letter-spacing   clip / clipTo: clip-path from / to
 * origin: transform-origin   ease: default easing   split: default text splitting
 * keyframes: special entrances that need real keyframes instead of a transition
 */
const reveal = {
	fade: { o: 0 },
	'fade-up': { o: 0, y: D },
	'fade-down': { o: 0, y: neg( D ) },
	'fade-left': { o: 0, x: D },
	'fade-right': { o: 0, x: neg( D ) },
	'fade-up-big': { o: 0, y: D4 },
	'fade-down-big': { o: 0, y: neg( D4 ) },
	'fade-left-big': { o: 0, x: D4 },
	'fade-right-big': { o: 0, x: neg( D4 ) },
	'fade-up-left': { o: 0, x: D, y: D },
	'fade-up-right': { o: 0, x: neg( D ), y: D },

	'zoom-in': { o: 0, s: 0.6 },
	'zoom-in-big': { o: 0, s: 0.05 },
	'zoom-out': { o: 0, s: 1.4 },
	'zoom-out-big': { o: 0, s: 2.2 },
	'zoom-in-up': { o: 0, s: 0.6, y: D2 },
	'zoom-in-down': { o: 0, s: 0.6, y: neg( D2 ) },
	'zoom-in-left': { o: 0, s: 0.6, x: D2 },
	'zoom-in-right': { o: 0, s: 0.6, x: neg( D2 ) },
	'puff-in': { o: 0, s: 1.6, blur: '12px' },

	'flip-x': { o: 0, rx: '90deg' },
	'flip-y': { o: 0, ry: '90deg' },
	'flip-down': { o: 0, rx: '-90deg', origin: '50% 0' },
	'swing-in': { o: 0, rx: '-70deg', origin: '50% 0', ease: BACK },
	'door-left': { o: 0, ry: '-90deg', origin: '0 50%' },
	'rotate-in': { o: 0, r: '-180deg', s: 0.7 },
	'rotate-in-left': { o: 0, r: '-45deg', origin: '0 100%' },
	'rotate-in-right': { o: 0, r: '45deg', origin: '100% 100%' },
	'spiral-in': { o: 0, r: '-540deg', s: 0.05 },
	'roll-in': { o: 0, x: '-100%', r: '-120deg' },
	'jack-in-the-box': { o: 0, s: 0.1, r: '30deg', origin: '50% 100%', ease: BACK },

	'bounce-in': { o: 0, s: 0.3, ease: BACK },
	'bounce-in-up': { o: 0, y: D3, ease: BACK },
	'bounce-in-down': { o: 0, y: neg( D3 ), ease: BACK },
	'bounce-in-left': { o: 0, x: D3, ease: BACK },
	'bounce-in-right': { o: 0, x: neg( D3 ), ease: BACK },
	'elastic-in': { o: 0, sx: 0.4, sy: 1.4, ease: ELASTIC },
	'back-in-up': { o: 0, y: D4, s: 0.7, ease: BACK },
	'back-in-down': { o: 0, y: neg( D4 ), s: 0.7, ease: BACK },
	'light-speed-in': { o: 0, x: '100%', skew: '-30deg', ease: 'cubic-bezier(.16,1,.3,1)' },
	'skew-in': { o: 0, x: neg( D3 ), skew: '20deg' },
	'jelly-in': { o: 0, sx: 0.6, sy: 1.3, ease: ELASTIC },

	'blur-in': { o: 0, blur: '16px' },
	'blur-up': { o: 0, blur: '12px', y: D },
	'focus-in': { o: 0, blur: '12px', s: 1.08 },
	'tracking-in': { o: 0, ls: '0.5em', blur: '6px' },
	'tracking-out': { o: 0, ls: '1em' },
	typewriter: { o: 0, split: 'chars', ease: 'steps(1, end)', stagger: 60 },
	'typewriter-v': { o: 0, split: 'chars', ease: 'steps(1, end)', stagger: 60 },
	'glitch-in': { keyframes: 'glitch' },
	'flash-in': { keyframes: 'flash' },
	'pop-up': { o: 0, y: D, s: 0.8, ease: BACK },

	'clip-up': { clip: 'inset(100% 0 0 0)', clipTo: 'inset(0 0 0 0)' },
	'clip-down': { clip: 'inset(0 0 100% 0)', clipTo: 'inset(0 0 0 0)' },
	'clip-left': { clip: 'inset(0 0 0 100%)', clipTo: 'inset(0 0 0 0)' },
	'clip-right': { clip: 'inset(0 100% 0 0)', clipTo: 'inset(0 0 0 0)' },
	'clip-center-x': { clip: 'inset(0 50% 0 50%)', clipTo: 'inset(0 0 0 0)' },
	'clip-center-y': { clip: 'inset(50% 0 50% 0)', clipTo: 'inset(0 0 0 0)' },
	'clip-circle': { clip: 'circle(0% at 50% 50%)', clipTo: 'circle(75% at 50% 50%)' },
	'clip-diamond': { clip: 'polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)', clipTo: 'polygon(50% -50%, 150% 50%, 50% 150%, -50% 50%)' },
	'clip-diagonal': { clip: 'polygon(0 0, 0 0, 0 0)', clipTo: 'polygon(0 0, 200% 0, 0 200%)' },
	'mask-up': { y: '40%', clip: 'inset(0 0 100% 0)', clipTo: 'inset(0 0 0 0)' },
	'scale-x': { sx: 0, origin: '0 50%' },
	'scale-y': { sy: 0, origin: '50% 100%' },
	unfold: { clip: 'inset(50% 50% 50% 50%)', clipTo: 'inset(0 0 0 0)' },
	mask: { clip: 'inset(0 100% 0 0)', clipTo: 'inset(0 0 0 0)', s: 1.06 },
	// Children of a container appear one after another.
	stagger: { o: 0, y: D, split: 'children', stagger: 120 },

	/*
	 * Added 2026-11-12, adapted from the MIT-licensed skills listed in docs/provenance.md
	 * (iart-ai/web-animation-skills, onewave-ai/claude-skills). Values rewritten for this generator.
	 */
	// Full-distance slides without a fade (slideIn* of css-animation-creator).
	'slide-up': { y: '100%' },
	'slide-down': { y: '-100%' },
	'slide-left': { x: '100%' },
	'slide-right': { x: '-100%' },
	// Glass panel settling in: blur + slight lift and scale (glassmorphism entrance).
	'glass-in': { o: 0, y: D2, s: 0.96, blur: '10px', ease: 'cubic-bezier(.16,1,.3,1)' },
	// Press-style pop with the spring curve of micro-interaction.
	'spring-in': { o: 0, s: 0.85, ease: BACK },
	// Rubber band entrance (stretch then settle).
	'rubber-in': { o: 0, sx: 1.25, sy: 0.75, ease: ELASTIC },
	// Drop from above with a soft bounce.
	'drop-in': { o: 0, y: neg( D4 ), ease: BACK },
};

const k = ( v ) => `calc(${ v } * var(--neco-lp-k))`;

/*
 * Loop effects: keyframes on loop variables.
 * Keys: x, y (length) r, rx, ry, skew (angle) s, sx, sy (number) o (number) blur, glow (length) hue (angle).
 * dir: animation-direction, ease: default easing, origin, steps.
 */
const loop = {
	float: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { y: '0px' }, 100: { y: k( '-12px' ) } } },
	'float-x': { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { x: k( '-10px' ) }, 100: { x: k( '10px' ) } } },
	'float-diag': { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { x: '0px', y: '0px' }, 100: { x: k( '8px' ), y: k( '-10px' ) } } },
	drift: { ease: 'ease-in-out', frames: { 0: { x: '0px', y: '0px' }, 25: { x: k( '12px' ), y: k( '-8px' ) }, 50: { x: '0px', y: '0px' }, 75: { x: k( '-12px' ), y: k( '8px' ) }, 100: { x: '0px', y: '0px' } } },
	orbit: { ease: 'linear', frames: { 0: { x: k( '10px' ), y: '0px' }, 25: { x: '0px', y: k( '10px' ) }, 50: { x: k( '-10px' ), y: '0px' }, 75: { x: '0px', y: k( '-10px' ) }, 100: { x: k( '10px' ), y: '0px' } } },
	bob: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { y: '0px' }, 100: { y: k( '-4px' ) } } },
	sway: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { r: k( '-4deg' ) }, 100: { r: k( '4deg' ) } } },
	swing: { dir: 'alternate', ease: 'ease-in-out', origin: '50% 0', frames: { 0: { r: k( '-10deg' ) }, 100: { r: k( '10deg' ) } } },
	pendulum: { dir: 'alternate', ease: 'cubic-bezier(.45,.05,.55,.95)', origin: '50% 0', frames: { 0: { r: k( '-20deg' ) }, 100: { r: k( '20deg' ) } } },
	wave: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { skew: k( '-6deg' ) }, 100: { skew: k( '6deg' ) } } },
	'tilt-3d': { ease: 'ease-in-out', frames: { 0: { rx: '0deg', ry: '0deg' }, 25: { rx: k( '10deg' ), ry: k( '-10deg' ) }, 50: { rx: '0deg', ry: '0deg' }, 75: { rx: k( '-10deg' ), ry: k( '10deg' ) }, 100: { rx: '0deg', ry: '0deg' } } },
	'flip-loop': { ease: 'ease-in-out', frames: { 0: { ry: '0deg' }, 100: { ry: '360deg' } } },
	spin: { ease: 'linear', frames: { 0: { r: '0deg' }, 100: { r: '360deg' } } },
	'spin-reverse': { ease: 'linear', frames: { 0: { r: '0deg' }, 100: { r: '-360deg' } } },
	pulse: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { s: 1 }, 100: { s: `calc(1 + 0.06 * var(--neco-lp-k))` } } },
	heartbeat: { ease: 'ease-in-out', frames: { 0: { s: 1 }, 14: { s: `calc(1 + 0.12 * var(--neco-lp-k))` }, 28: { s: 1 }, 42: { s: `calc(1 + 0.12 * var(--neco-lp-k))` }, 70: { s: 1 }, 100: { s: 1 } } },
	breathe: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { s: 1, o: 0.85 }, 100: { s: `calc(1 + 0.03 * var(--neco-lp-k))`, o: 1 } } },
	'zoom-breath': { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { s: 1 }, 100: { s: `calc(1 + 0.1 * var(--neco-lp-k))` } } },
	'ken-burns': { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { s: 1, x: '0px', y: '0px' }, 100: { s: `calc(1 + 0.15 * var(--neco-lp-k))`, x: k( '-3%' ), y: k( '-2%' ) } } },
	squash: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { sx: 1, sy: 1 }, 100: { sx: `calc(1 + 0.1 * var(--neco-lp-k))`, sy: `calc(1 - 0.1 * var(--neco-lp-k))` } } },
	rubber: { ease: 'ease-in-out', frames: { 0: { sx: 1, sy: 1 }, 30: { sx: 1.25, sy: 0.75 }, 40: { sx: 0.75, sy: 1.25 }, 50: { sx: 1.15, sy: 0.85 }, 65: { sx: 0.95, sy: 1.05 }, 75: { sx: 1.05, sy: 0.95 }, 100: { sx: 1, sy: 1 } } },
	jello: { ease: 'ease-in-out', frames: { 0: { skew: '0deg' }, 22: { skew: k( '-12deg' ) }, 33: { skew: k( '6deg' ) }, 44: { skew: k( '-3deg' ) }, 55: { skew: k( '1.5deg' ) }, 66: { skew: '0deg' }, 100: { skew: '0deg' } } },
	wobble: { ease: 'ease-in-out', frames: { 0: { x: '0px', r: '0deg' }, 15: { x: k( '-12%' ), r: k( '-5deg' ) }, 30: { x: k( '9%' ), r: k( '3deg' ) }, 45: { x: k( '-6%' ), r: k( '-3deg' ) }, 60: { x: k( '4%' ), r: k( '2deg' ) }, 75: { x: k( '-2%' ), r: k( '-1deg' ) }, 100: { x: '0px', r: '0deg' } } },
	tada: { ease: 'ease-in-out', frames: { 0: { s: 1, r: '0deg' }, 10: { s: 0.92, r: k( '-3deg' ) }, 30: { s: 1.08, r: k( '3deg' ) }, 40: { s: 1.08, r: k( '-3deg' ) }, 50: { s: 1.08, r: k( '3deg' ) }, 60: { s: 1.08, r: k( '-3deg' ) }, 70: { s: 1, r: '0deg' }, 100: { s: 1, r: '0deg' } } },
	bounce: { ease: 'ease-in-out', frames: { 0: { y: '0px' }, 20: { y: '0px' }, 40: { y: k( '-18px' ) }, 50: { y: '0px' }, 60: { y: k( '-8px' ) }, 80: { y: '0px' }, 100: { y: '0px' } } },
	shake: { ease: 'ease-in-out', frames: { 0: { x: '0px' }, 10: { x: k( '-6px' ) }, 20: { x: k( '6px' ) }, 30: { x: k( '-6px' ) }, 40: { x: k( '6px' ) }, 50: { x: '0px' }, 100: { x: '0px' } } },
	'shake-y': { ease: 'ease-in-out', frames: { 0: { y: '0px' }, 10: { y: k( '-6px' ) }, 20: { y: k( '6px' ) }, 30: { y: k( '-6px' ) }, 40: { y: k( '6px' ) }, 50: { y: '0px' }, 100: { y: '0px' } } },
	jitter: { ease: 'linear', frames: { 0: { x: '0px', y: '0px' }, 25: { x: k( '1px' ), y: k( '-1px' ) }, 50: { x: k( '-1px' ), y: k( '1px' ) }, 75: { x: k( '1px' ), y: k( '1px' ) }, 100: { x: '0px', y: '0px' } } },
	flicker: { ease: 'linear', frames: { 0: { o: 1 }, 8: { o: 0.4 }, 10: { o: 1 }, 40: { o: 1 }, 42: { o: 0.6 }, 44: { o: 1 }, 100: { o: 1 } } },
	blink: { ease: 'steps(1, end)', frames: { 0: { o: 1 }, 50: { o: 0 }, 100: { o: 1 } } },
	'fade-pulse': { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { o: 1 }, 100: { o: 0.4 } } },
	glow: { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { glow: '0px' }, 100: { glow: k( '14px' ) } } },
	neon: { ease: 'linear', frames: { 0: { glow: k( '10px' ) }, 18: { glow: k( '10px' ) }, 20: { glow: '0px' }, 24: { glow: k( '10px' ) }, 54: { glow: k( '10px' ) }, 56: { glow: '0px' }, 58: { glow: k( '10px' ) }, 100: { glow: k( '10px' ) } } },
	hue: { ease: 'linear', frames: { 0: { hue: '0deg' }, 100: { hue: '360deg' } } },
	'blur-pulse': { dir: 'alternate', ease: 'ease-in-out', frames: { 0: { blur: '0px' }, 100: { blur: k( '4px' ) } } },
	shine: { ease: 'ease-in-out', shine: true, frames: {} },

	/*
	 * Added 2026-11-12, adapted from the MIT-licensed skills listed in docs/provenance.md
	 * (loading-animations / keyframe-library of onewave-ai css-animation-creator, micro-interaction of iart-ai).
	 */
	// Ping: grows and fades out, like a notification ring.
	ping: { ease: 'cubic-bezier(0,0,.2,1)', frames: { 0: { s: 1, o: 1 }, 75: { s: `calc(1 + 0.6 * var(--neco-lp-k))`, o: 0 }, 100: { s: `calc(1 + 0.6 * var(--neco-lp-k))`, o: 0 } } },
	// Scaling dots: shrinks and returns (use with a stagger delay on siblings).
	'scale-dot': { ease: 'ease-in-out', frames: { 0: { s: 0.4, o: 0.5 }, 40: { s: 1, o: 1 }, 80: { s: 0.4, o: 0.5 }, 100: { s: 0.4, o: 0.5 } } },
	// Rubber band (stretch horizontally, then vertically).
	'rubber-band': { ease: 'ease-in-out', frames: { 0: { sx: 1, sy: 1 }, 30: { sx: `calc(1 + 0.25 * var(--neco-lp-k))`, sy: `calc(1 - 0.25 * var(--neco-lp-k))` }, 40: { sx: `calc(1 - 0.25 * var(--neco-lp-k))`, sy: `calc(1 + 0.25 * var(--neco-lp-k))` }, 50: { sx: `calc(1 + 0.15 * var(--neco-lp-k))`, sy: `calc(1 - 0.15 * var(--neco-lp-k))` }, 65: { sx: 0.95, sy: 1.05 }, 75: { sx: 1.05, sy: 0.95 }, 100: { sx: 1, sy: 1 } } },
	// Flash: two quick blinks.
	flash: { ease: 'linear', frames: { 0: { o: 1 }, 25: { o: 0 }, 50: { o: 1 }, 75: { o: 0 }, 100: { o: 1 } } },
	// Nudge: a small push to the right and back (draws attention to an arrow or button).
	nudge: { ease: 'ease-in-out', frames: { 0: { x: '0px' }, 30: { x: k( '6px' ) }, 60: { x: '0px' }, 100: { x: '0px' } } },
	// Flip on the horizontal axis.
	'flip-x-loop': { ease: 'ease-in-out', frames: { 0: { rx: '0deg' }, 100: { rx: '360deg' } } },
	// The following use their own CSS below (not loop variables).
	shimmer: { ease: 'linear', custom: true, frames: {} },
	stripes: { ease: 'linear', custom: true, frames: {} },
	'gradient-spin': { ease: 'linear', custom: true, frames: {} },
};

const VAR = {
	x: '--neco-%-x', y: '--neco-%-y', s: '--neco-%-s', sx: '--neco-%-sx', sy: '--neco-%-sy',
	r: '--neco-%-r', rx: '--neco-%-rx', ry: '--neco-%-ry', skew: '--neco-%-skew', o: '--neco-%-o',
	blur: '--neco-%-blur', glow: '--neco-%-glow', hue: '--neco-%-hue',
};
const needsTransform = ( o ) => [ 'rx', 'ry', 'skew' ].some( ( key ) => key in o );
const needsFilter = ( o ) => [ 'blur', 'glow', 'hue' ].some( ( key ) => key in o );

/* ---------------------------------------------------------------- reveal.css */
let css = `/* Generated by tools/gen-motion-css.js — do not edit by hand. */\n\n`;
css += `/* Starting state of each entrance. Values are stored in --neco-f-* and applied by core.css. */\n`;
const sel = ( key ) => `[data-neco-rv="${ key }"]`;
const flags = {};
for ( const [ key, spec ] of Object.entries( reveal ) ) {
	const decl = [];
	for ( const prop of [ 'x', 'y', 's', 'sx', 'sy', 'r', 'rx', 'ry', 'skew', 'o', 'blur' ] ) {
		if ( prop in spec ) {
			decl.push( `--neco-f-${ prop }: ${ spec[ prop ] };` );
		}
	}
	if ( spec.ls ) {
		decl.push( `--neco-f-ls: ${ spec.ls };` );
	}
	if ( spec.clip ) {
		decl.push( `--neco-f-clip: ${ spec.clip };`, `--neco-t-clip: ${ spec.clipTo };` );
	}
	if ( spec.ease ) {
		decl.push( `--neco-rv-ease-default: ${ spec.ease };` );
	}
	if ( decl.length ) {
		css += `${ sel( key ) } { ${ decl.join( ' ' ) } }\n`;
	}
	if ( spec.origin ) {
		css += `${ sel( key ) }:not([data-neco-split]), ${ sel( key ) } .neco-rv-unit { transform-origin: ${ spec.origin }; }\n`;
	}
	flags[ `reveal.${ key }` ] = [
		needsTransform( spec ) && 'transform',
		needsFilter( spec ) && 'filter',
		spec.split && `split:${ spec.split }`,
		spec.keyframes && 'keyframes',
		spec.clip && 'clip',
	].filter( Boolean );
	if ( spec.stagger ) {
		flags[ `reveal.${ key }` ].push( `stagger:${ spec.stagger }` );
	}
}
css += `
/* Special entrances that use keyframes. */
@keyframes neco-rv-glitch {
	0% { opacity: 0; clip-path: inset(40% 0 45% 0); translate: -8px 0; }
	15% { opacity: 1; clip-path: inset(10% 0 70% 0); translate: 6px 0; }
	30% { clip-path: inset(70% 0 5% 0); translate: -4px 0; }
	45% { clip-path: inset(25% 0 40% 0); translate: 4px 0; }
	60% { clip-path: inset(0 0 0 0); translate: -2px 0; }
	100% { opacity: 1; clip-path: inset(0 0 0 0); translate: 0 0; }
}
@keyframes neco-rv-flash {
	0%, 50% { opacity: 0; }
	25%, 75%, 100% { opacity: 1; }
}
${ sel( 'glitch-in' ) }.is-neco-armed:not(.is-neco-in) { opacity: 0; }
${ sel( 'glitch-in' ) }.is-neco-in:not(.is-neco-done) { animation: neco-rv-glitch var(--neco-rv-dur) steps(8, end) var(--neco-rv-delay) both; }
${ sel( 'flash-in' ) }.is-neco-armed:not(.is-neco-in) { opacity: 0; }
${ sel( 'flash-in' ) }.is-neco-in:not(.is-neco-done) { animation: neco-rv-flash var(--neco-rv-dur) linear var(--neco-rv-delay) both; }
@media (prefers-reduced-motion: reduce) {
	${ sel( 'glitch-in' ) }.is-neco-in, ${ sel( 'flash-in' ) }.is-neco-in { animation: none; }
}

/* Vertical typewriter keeps the block's vertical writing mode. */
${ sel( 'typewriter-v' ) } { writing-mode: vertical-rl; }
`;
fs.mkdirSync( assets, { recursive: true } );
fs.writeFileSync( path.join( assets, 'reveal.css' ), css );

/* ---------------------------------------------------------------- loop.css */
let lcss = `/* Generated by tools/gen-motion-css.js — do not edit by hand. */\n\n`;
for ( const [ key, spec ] of Object.entries( loop ) ) {
	if ( spec.shine || spec.custom ) {
		continue;
	}
	lcss += `@keyframes neco-lp-${ key } {\n`;
	for ( const [ pct, values ] of Object.entries( spec.frames ) ) {
		const decl = Object.entries( values ).map( ( [ prop, value ] ) => `${ VAR[ prop ].replace( '%', 'lp' ) }: ${ value };` );
		lcss += `\t${ pct }% { ${ decl.join( ' ' ) } }\n`;
	}
	lcss += `}\n`;
	const decl = [ `--neco-lp-name: neco-lp-${ key };` ];
	if ( spec.dir ) {
		decl.push( `--neco-lp-dir: ${ spec.dir };` );
	}
	if ( spec.ease ) {
		decl.push( `--neco-lp-ease-default: ${ spec.ease };` );
	}
	lcss += `[data-neco-lp="${ key }"] { ${ decl.join( ' ' ) } }\n`;
	if ( spec.origin ) {
		lcss += `[data-neco-lp="${ key }"]:not([data-neco-rv]) { transform-origin: ${ spec.origin }; }\n`;
	}
	const used = Object.assign( {}, ...Object.values( spec.frames ) );
	flags[ `loop.${ key }` ] = [ needsTransform( used ) && 'transform', needsFilter( used ) && 'filter' ].filter( Boolean );
	lcss += '\n';
}
lcss += `/* Shine: a light band sweeps across the block. */
@keyframes neco-lp-shine {
	0% { translate: -120% 0; }
	60%, 100% { translate: 220% 0; }
}
[data-neco-lp="shine"] { position: relative; overflow: hidden; isolation: isolate; }
[data-neco-lp="shine"]::before {
	content: "";
	position: absolute;
	inset: -10% auto -10% 0;
	width: 40%;
	z-index: 2;
	background: linear-gradient(100deg, transparent 0%, rgba(255, 255, 255, calc(0.45 * var(--neco-lp-k, 1))) 50%, transparent 100%);
	pointer-events: none;
	translate: -120% 0;
}
[data-neco-lp="shine"].is-neco-visible::before {
	animation: neco-lp-shine var(--neco-lp-dur, 3000ms) var(--neco-lp-ease, ease-in-out) var(--neco-lp-delay, 0ms) infinite;
}
@media (prefers-reduced-motion: reduce) {
	[data-neco-lp="shine"].is-neco-visible::before { animation: none; }
}
`;
flags[ 'loop.shine' ] = [];

/* Effects adapted from MIT-licensed skills (docs/provenance.md). */
lcss += `
/* Shimmer: skeleton-style light band across the block background (loading-animations). */
@keyframes neco-lp-shimmer {
	0% { background-position: 150% 0; }
	100% { background-position: -50% 0; }
}
[data-neco-lp="shimmer"] {
	background-image: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, calc(0.5 * var(--neco-lp-k, 1))) 50%, transparent 100%);
	background-size: 200% 100%;
	background-repeat: no-repeat;
}
[data-neco-lp="shimmer"].is-neco-visible {
	animation: neco-lp-shimmer var(--neco-lp-dur, 1500ms) var(--neco-lp-ease, linear) var(--neco-lp-delay, 0ms) infinite;
}

/* Stripes: moving diagonal stripes over the block (progress-bar style). */
@keyframes neco-lp-stripes {
	0% { background-position: 0 0; }
	100% { background-position: 40px 0; }
}
[data-neco-lp="stripes"] {
	background-image: linear-gradient(45deg, rgba(255, 255, 255, calc(0.2 * var(--neco-lp-k, 1))) 25%, transparent 25%, transparent 50%, rgba(255, 255, 255, calc(0.2 * var(--neco-lp-k, 1))) 50%, rgba(255, 255, 255, calc(0.2 * var(--neco-lp-k, 1))) 75%, transparent 75%, transparent);
	background-size: 40px 40px;
}
[data-neco-lp="stripes"].is-neco-visible {
	animation: neco-lp-stripes var(--neco-lp-dur, 1000ms) var(--neco-lp-ease, linear) var(--neco-lp-delay, 0ms) infinite;
}

/* Gradient spin: a rotating conic gradient border (registered --angle technique of micro-interaction). */
@property --neco-lp-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes neco-lp-gradient-spin {
	to { --neco-lp-angle: 360deg; }
}
[data-neco-lp="gradient-spin"] {
	position: relative;
	isolation: isolate;
}
[data-neco-lp="gradient-spin"]::after {
	content: "";
	position: absolute;
	inset: 0;
	z-index: -1;
	padding: calc(2px * var(--neco-lp-k, 1));
	border-radius: inherit;
	background: conic-gradient(from var(--neco-lp-angle), var(--wp--preset--color--accent, #7c3aed), var(--wp--preset--color--primary, #06b6d4), var(--wp--preset--color--accent, #7c3aed));
	-webkit-mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
	mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
	pointer-events: none;
}
[data-neco-lp="gradient-spin"].is-neco-visible::after {
	animation: neco-lp-gradient-spin var(--neco-lp-dur, 3000ms) var(--neco-lp-ease, linear) var(--neco-lp-delay, 0ms) infinite;
}
@media (prefers-reduced-motion: reduce) {
	[data-neco-lp="shimmer"].is-neco-visible,
	[data-neco-lp="stripes"].is-neco-visible,
	[data-neco-lp="gradient-spin"].is-neco-visible::after { animation: none; }
}
`;
flags[ 'loop.shimmer' ] = [];
flags[ 'loop.stripes' ] = [];
flags[ 'loop.gradient-spin' ] = [];
fs.writeFileSync( path.join( assets, 'loop.css' ), lcss );

/* ---------------------------------------------------------------- dictionary status */
// Heading entrances: CSS in the neco/heading block style (text and decoration move separately).
const HEADING = [ 'fade', 'slide', 'draw', 'curtain', 'chars', 'zoom', 'pop' ].map( ( key ) => `heading.${ key }` );
const HOVER_SKILL = [ 'glow', 'gradient-border', 'underline', 'fill', 'press', 'icon-spin', 'glass-frost', 'shine-sweep' ];
const STATIC_WHEN_REDUCED = new Set( [ 'reveal.typewriter', 'reveal.typewriter-v', 'reveal.glitch-in', 'reveal.flash-in', 'text.typing', 'cover.side-in', ...HEADING ] );
const ready = new Set( [
	...Object.keys( reveal ).map( ( key ) => `reveal.${ key }` ),
	...Object.keys( loop ).map( ( key ) => `loop.${ key }` ),
	// Implemented in core.css / static.css / hover.css and the runtime.
	'scroll.parallax', 'scroll.bg-parallax', 'scroll.sticky',
	'hover.zoom', 'hover.lift',
	'static.blend', 'static.filter', 'static.glow', 'static.gradient-overlay', 'static.shape-mask',
	'text.typing', 'text.split-reveal',
	...HEADING,
	// Cover-type blocks (CSS in the block styles and core.css, pin and scroll reveal in the runtime).
	'cover.side-in', 'scroll.pin', 'scroll.blur-reveal', 'hover.blur-reveal',
	// M2: static.css / interact.css and the runtime; F01 is the page timeline.
	'static.text-mask', 'static.glass', 'static.grain', 'static.layered',
	'hover.swap', 'hover.tilt', 'hover.tooltip', 'click.lightbox', 'click.ripple',
	'scroll.zoom', 'text.count-up', 'page.load-sequence',
	// 2026-11-12: hover effects adapted from MIT-licensed skills (interact.css).
	...HOVER_SKILL.map( ( key ) => `hover.${ key }` ),
] );
let count = 0;
for ( const file of fs.readdirSync( dictDir ) ) {
	if ( file.startsWith( '_' ) ) {
		continue;
	}
	const full = path.join( dictDir, file );
	const data = JSON.parse( fs.readFileSync( full, 'utf8' ) );
	for ( const effect of data.effects ) {
		// Effects finished outside this generator (runtime, site settings, core) keep their status.
		if ( ready.has( effect.id ) ) {
			effect.status = 'ready';
		} else if ( ! [ 'ready', 'core', 'site' ].includes( effect.status ) ) {
			effect.status = 'planned';
		}
		// Effects that flicker or reveal text letter by letter stay fully static with reduced motion.
		if ( STATIC_WHEN_REDUCED.has( effect.id ) ) {
			effect.reducedMotion = 'static';
		}
		if ( flags[ effect.id ]?.length ) {
			effect.flags = flags[ effect.id ];
		} else if ( effect.id in flags ) {
			delete effect.flags;
		}
		if ( effect.status === 'ready' ) {
			count++;
		}
	}
	fs.writeFileSync( full, JSON.stringify( data, null, '\t' ) + '\n' );
}
console.log( `reveal: ${ Object.keys( reveal ).length }, loop: ${ Object.keys( loop ).length }, ready in dictionary: ${ count }` );
