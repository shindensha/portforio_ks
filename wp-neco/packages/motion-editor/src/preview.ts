/**
 * Plays effects inside the editor canvas on request. The canvas stays still otherwise
 * (design §7.2.6: "編集キャンバスは通常静止し、再生ボタンでプレビュー").
 */

function canvasElement( clientId: string ): HTMLElement | null {
	const iframe = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const doc = iframe?.contentDocument ?? document;
	return doc.getElementById( `block-${ clientId }` );
}

const timers = new Map< string, number >();

export function previewReveal( clientId: string, totalMs: number ): void {
	const el = canvasElement( clientId );
	if ( ! el ) {
		return;
	}
	window.clearTimeout( timers.get( clientId ) );
	el.classList.remove( 'is-neco-in', 'is-neco-done' );
	el.classList.add( 'is-neco-armed' );
	// Read layout so the armed state is applied before the transition starts.
	void el.offsetWidth;
	requestAnimationFrame( () => {
		el.classList.add( 'is-neco-in' );
		timers.set(
			clientId,
			window.setTimeout(
				() => {
					el.classList.remove(
						'is-neco-armed',
						'is-neco-in',
						'is-neco-done'
					);
				},
				Math.min( totalMs, 20000 ) + 400
			)
		);
	} );
}

export function previewLoop( clientId: string, on: boolean ): void {
	const el = canvasElement( clientId );
	el?.classList.toggle( 'is-neco-visible', on );
}
