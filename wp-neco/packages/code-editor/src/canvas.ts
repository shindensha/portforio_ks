/** Editor canvas document (iframe or the editor itself). */
export function canvasDoc(): Document {
	const frame = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	return frame?.contentDocument || document;
}

/**
 * Put CSS in a style element of the canvas (empty removes it).
 *
 * @param id  Style element id.
 * @param css CSS.
 */
export function previewStyle( id: string, css: string ): void {
	const doc = canvasDoc();
	let node = doc.getElementById( id );
	if ( ! css ) {
		node?.remove();
		return;
	}
	if ( ! node ) {
		node = doc.createElement( 'style' );
		node.id = id;
		( doc.head || doc.body ).appendChild( node );
	}
	node.textContent = css;
}
