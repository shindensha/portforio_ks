/**
 * WP-NECO 360度ビューア: renders an equirectangular image with WebGL (one full-screen quad;
 * the fragment shader turns each pixel into a view direction). Drag, arrow keys, +/- and
 * Ctrl+wheel move and zoom. Without WebGL the photo stays as a horizontally scrollable image.
 */
import {
	getContext,
	getElement,
	store,
	withScope,
} from '@wordpress/interactivity';

interface Context {
	yaw: number;
	pitch: number;
	fov: number;
	auto: boolean;
	ready: boolean;
}

const VERTEX = `attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}`;
const FRAGMENT = `precision highp float;varying vec2 v;uniform sampler2D t;uniform float yaw,pitch,f,aspect;
const float PI=3.14159265;
void main(){
vec3 d=normalize(vec3(v.x*f*aspect,v.y*f,-1.));
float cp=cos(pitch),sp=sin(pitch);d=vec3(d.x,d.y*cp-d.z*sp,d.y*sp+d.z*cp);
float cy=cos(yaw),sy=sin(yaw);d=vec3(d.x*cy-d.z*sy,d.y,d.x*sy+d.z*cy);
float lon=atan(d.x,-d.z);float lat=asin(clamp(d.y,-1.,1.));
gl_FragColor=texture2D(t,vec2(lon/(2.*PI)+.5,.5-lat/PI));}`;

interface Viewer {
	draw: () => void;
}
const viewers = new WeakMap< HTMLElement, Viewer >();

function viewerOf( root: HTMLElement | null | undefined ): Viewer | undefined {
	return root ? viewers.get( root ) : undefined;
}

function rootOf( el: Element | null | undefined ): HTMLElement | null {
	return el?.closest< HTMLElement >( '.wp-block-neco-panorama' ) || null;
}

function clampContext( c: Context ): void {
	c.pitch = Math.max( -85, Math.min( 85, c.pitch ) );
	c.fov = Math.max( 30, Math.min( 100, c.fov ) );
	c.yaw = ( ( ( ( c.yaw + 180 ) % 360 ) + 360 ) % 360 ) - 180;
}

function setup( root: HTMLElement, c: Context ): void {
	const view = root.querySelector< HTMLElement >( '.neco-pano__view' );
	const img = root.querySelector< HTMLImageElement >( '.neco-pano__img' );
	if ( ! view || ! img ) {
		return;
	}
	const canvas = document.createElement( 'canvas' );
	canvas.className = 'neco-pano__canvas';
	canvas.setAttribute( 'aria-hidden', 'true' );
	const gl = canvas.getContext( 'webgl', { antialias: true } );
	if ( ! gl ) {
		return; // Fallback: scrollable photo.
	}
	const compile = ( type: number, src: string ) => {
		const shader = gl.createShader( type )!;
		gl.shaderSource( shader, src );
		gl.compileShader( shader );
		return shader;
	};
	const program = gl.createProgram()!;
	gl.attachShader( program, compile( gl.VERTEX_SHADER, VERTEX ) );
	gl.attachShader( program, compile( gl.FRAGMENT_SHADER, FRAGMENT ) );
	gl.linkProgram( program );
	if ( ! gl.getProgramParameter( program, gl.LINK_STATUS ) ) {
		return;
	}
	gl.useProgram( program );
	const buffer = gl.createBuffer();
	gl.bindBuffer( gl.ARRAY_BUFFER, buffer );
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array( [ -1, -1, 1, -1, -1, 1, 1, 1 ] ),
		gl.STATIC_DRAW
	);
	const loc = gl.getAttribLocation( program, 'p' );
	gl.enableVertexAttribArray( loc );
	gl.vertexAttribPointer( loc, 2, gl.FLOAT, false, 0, 0 );
	const u = ( name: string ) => gl.getUniformLocation( program, name );

	const texture = gl.createTexture();
	const image = new Image();
	image.crossOrigin = 'anonymous';
	const draw = () => {
		const ratio = Math.min( 2, window.devicePixelRatio || 1 );
		const w = view.clientWidth;
		const h = view.clientHeight;
		if ( canvas.width !== w * ratio || canvas.height !== h * ratio ) {
			canvas.width = w * ratio;
			canvas.height = h * ratio;
		}
		gl.viewport( 0, 0, canvas.width, canvas.height );
		gl.uniform1f( u( 'yaw' ), ( c.yaw * Math.PI ) / 180 );
		gl.uniform1f( u( 'pitch' ), ( c.pitch * Math.PI ) / 180 );
		gl.uniform1f( u( 'f' ), Math.tan( ( c.fov * Math.PI ) / 360 ) );
		gl.uniform1f( u( 'aspect' ), w / Math.max( 1, h ) );
		gl.drawArrays( gl.TRIANGLE_STRIP, 0, 4 );
	};
	image.onload = withScope( () => {
		gl.bindTexture( gl.TEXTURE_2D, texture );
		gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE );
		gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE );
		gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR );
		gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR );
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RGB,
			gl.RGB,
			gl.UNSIGNED_BYTE,
			image
		);
		view.appendChild( canvas );
		viewers.set( root, { draw } );
		c.ready = true;
		draw();
		// Pointer drag.
		let drag: { x: number; y: number; yaw: number; pitch: number } | null =
			null;
		canvas.addEventListener( 'pointerdown', ( event ) => {
			drag = {
				x: event.clientX,
				y: event.clientY,
				yaw: c.yaw,
				pitch: c.pitch,
			};
			canvas.setPointerCapture( event.pointerId );
			c.auto = false;
		} );
		canvas.addEventListener(
			'pointermove',
			withScope( ( event: PointerEvent ) => {
				if ( ! drag ) {
					return;
				}
				const k = c.fov / view.clientHeight;
				c.yaw = drag.yaw - ( event.clientX - drag.x ) * k;
				c.pitch = drag.pitch + ( event.clientY - drag.y ) * k;
				clampContext( c );
				draw();
			} )
		);
		canvas.addEventListener( 'pointerup', () => ( drag = null ) );
		canvas.addEventListener(
			'wheel',
			withScope( ( event: WheelEvent ) => {
				if ( ! event.ctrlKey ) {
					return; // Plain wheel scrolls the page.
				}
				event.preventDefault();
				c.fov += event.deltaY * 0.05;
				clampContext( c );
				draw();
			} ),
			{ passive: false }
		);
		window.addEventListener( 'resize', draw );
		if (
			c.auto &&
			! window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
		) {
			const spin = withScope( () => {
				if ( c.auto && document.contains( root ) ) {
					c.yaw += 0.05;
					clampContext( c );
					draw();
					window.requestAnimationFrame( spin );
				}
			} );
			window.requestAnimationFrame( spin );
		}
	} );
	image.src = img.currentSrc || img.src;
}

function nudge(
	c: Context,
	root: HTMLElement | null,
	patch: Partial< Context >
) {
	c.auto = false;
	Object.assign( c, patch );
	clampContext( c );
	viewerOf( root )?.draw();
}

store( 'neco/panorama', {
	actions: {
		keydown( event: KeyboardEvent ) {
			const c = getContext< Context >();
			const step = event.shiftKey ? 30 : 10;
			const moves: Record< string, Partial< Context > > = {
				ArrowLeft: { yaw: c.yaw - step },
				ArrowRight: { yaw: c.yaw + step },
				ArrowUp: { pitch: c.pitch + step },
				ArrowDown: { pitch: c.pitch - step },
				'+': { fov: c.fov - 10 },
				'=': { fov: c.fov - 10 },
				'-': { fov: c.fov + 10 },
			};
			if ( c.ready && moves[ event.key ] ) {
				event.preventDefault();
				nudge( c, rootOf( getElement().ref ), moves[ event.key ] );
			}
		},
		zoomIn() {
			const c = getContext< Context >();
			nudge( c, rootOf( getElement().ref ), { fov: c.fov - 10 } );
		},
		zoomOut() {
			const c = getContext< Context >();
			nudge( c, rootOf( getElement().ref ), { fov: c.fov + 10 } );
		},
		reset() {
			const c = getContext< Context >();
			const root = rootOf( getElement().ref );
			let start = 0;
			try {
				start = JSON.parse( root?.dataset.wpContext || '{}' ).yaw || 0;
			} catch {}
			nudge( c, root, { yaw: start, pitch: 0, fov: 75 } );
		},
	},
	callbacks: {
		init() {
			setup( getElement().ref as HTMLElement, getContext< Context >() );
		},
	},
} );
