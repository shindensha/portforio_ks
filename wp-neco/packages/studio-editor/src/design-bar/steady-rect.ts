/**
 * The block's box without its own movement. While an effect plays on the block (the effect
 * gallery's hover preview, a loop), its transformed box moves; the strip follows the layout
 * box instead, so it stays still and the pointer does not slip off the card being previewed.
 *
 * @param element Block element in the canvas.
 */
export function steadyRect( element: HTMLElement ): {
	left: number;
	top: number;
	right: number;
	bottom: number;
} {
	const moving =
		element.classList.contains( 'is-neco-armed' ) ||
		( typeof element.getAnimations === 'function' &&
			element.getAnimations( { subtree: true } ).length > 0 ) ||
		( element.ownerDocument.defaultView?.getComputedStyle( element )
			.transform ?? 'none' ) !== 'none';
	if ( ! moving ) {
		return element.getBoundingClientRect();
	}
	let x = 0;
	let y = 0;
	let node: HTMLElement | null = element;
	while ( node ) {
		x += node.offsetLeft;
		y += node.offsetTop;
		node = node.offsetParent as HTMLElement | null;
	}
	const html = element.ownerDocument.documentElement;
	const box = html.getBoundingClientRect();
	// The canvas can be scaled (zoomed-out view).
	const scale = html.offsetWidth ? box.width / html.offsetWidth : 1;
	return {
		left: box.left + x * scale,
		top: box.top + y * scale,
		right: box.left + ( x + element.offsetWidth ) * scale,
		bottom: box.top + ( y + element.offsetHeight ) * scale,
	};
}
