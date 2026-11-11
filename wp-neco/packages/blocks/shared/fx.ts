/**
 * Reading and writing Motion effects (the necoFx attribute) from block panels. A block offers
 * shortcuts to the effects that fit it; the Motion module renders them and the "エフェクト"
 * panel shows the same settings.
 */

export interface FxItem {
	id: string;
	trigger?: string;
	effect: string;
	params?: Record< string, unknown >;
}

export interface FxAttr {
	v?: number;
	anim?: FxItem[];
	interact?: FxItem[];
	[ key: string ]: unknown;
}

/**
 * Which slot an effect occupies (one effect per slot, same grouping as Fx::item()).
 * @param effect
 */
export function slotOf( effect: string ): string {
	if ( /^(reveal|text|heading|cover)\./.test( effect ) ) {
		return 'rv';
	}
	const fixed: Record< string, string > = {
		'scroll.parallax': 'px',
		'scroll.bg-parallax': 'bg',
		'scroll.sticky': 'st',
		'scroll.blur-reveal': 'sr',
		'scroll.pin': 'pn',
	};
	if ( fixed[ effect ] ) {
		return fixed[ effect ];
	}
	if ( effect.startsWith( 'hover.' ) ) {
		return 'hv';
	}
	return effect.startsWith( 'loop.' ) ? 'lp' : effect;
}

function listOf( slot: string ): 'anim' | 'interact' {
	return slot === 'hv' ? 'interact' : 'anim';
}

export function getFx(
	fx: FxAttr | undefined,
	slot: string
): FxItem | undefined {
	return ( fx?.[ listOf( slot ) ] || [] ).find(
		( item ) =>
			typeof item?.effect === 'string' && slotOf( item.effect ) === slot
	);
}

/**
 * Replaces the slot's effect (or removes it with null). Returns undefined when nothing is left.
 * @param fx
 * @param slot
 * @param item
 */
export function setFx(
	fx: FxAttr | undefined,
	slot: string,
	item: Omit< FxItem, 'id' > | null
): FxAttr | undefined {
	const key = listOf( slot );
	const list = ( fx?.[ key ] || [] ).filter(
		( entry ) => slotOf( entry.effect ) !== slot
	);
	if ( item ) {
		list.push( { id: slot, ...item } );
	}
	const next: FxAttr = { ...( fx || {} ), v: 1, [ key ]: list };
	if ( ! list.length ) {
		delete next[ key ];
	}
	return Object.keys( next ).some( ( k ) => k !== 'v' ) ? next : undefined;
}

export function motionActive(): boolean {
	return !! ( window as any ).necoMotion;
}
