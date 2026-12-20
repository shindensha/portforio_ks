/**
 * WP-NECO シェアボタン — services and their order (same as the server).
 */
export const SERVICES = [ 'x', 'facebook', 'hatena', 'line', 'copy' ] as const;
export type Service = ( typeof SERVICES )[ number ];

/**
 * Keep known services once, in the order given.
 * @param list
 */
export function cleanServices( list: unknown ): Service[] {
	const out: Service[] = [];
	for ( const item of Array.isArray( list ) ? list : [] ) {
		if (
			( SERVICES as readonly string[] ).includes( item ) &&
			! out.includes( item )
		) {
			out.push( item );
		}
	}
	return out;
}

/**
 * Turn a service on or off. A service turned on goes after the nearest service that comes
 * before it in the default order, so the order chosen for the others is kept.
 * @param list
 * @param service
 * @param on
 */
export function toggleService(
	list: Service[],
	service: Service,
	on: boolean
): Service[] {
	if ( ! on ) {
		return list.filter( ( item ) => item !== service );
	}
	if ( list.includes( service ) ) {
		return list;
	}
	const before = SERVICES.slice( 0, SERVICES.indexOf( service ) )
		.reverse()
		.find( ( item ) => list.includes( item ) );
	const at = before ? list.indexOf( before ) + 1 : 0;
	return [ ...list.slice( 0, at ), service, ...list.slice( at ) ];
}

/**
 * Move a service one place up (-1) or down (+1).
 * @param list
 * @param service
 * @param step
 */
export function moveService(
	list: Service[],
	service: Service,
	step: -1 | 1
): Service[] {
	const index = list.indexOf( service );
	const to = index + step;
	if ( index < 0 || to < 0 || to >= list.length ) {
		return list;
	}
	const next = [ ...list ];
	next.splice( index, 1 );
	next.splice( to, 0, service );
	return next;
}
