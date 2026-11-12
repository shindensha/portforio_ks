/**
 * Timeline model (design §7.2.6). Pure functions shared by the timeline panel and tests.
 *
 * A track is one entrance effect (necoFx.anim reveal item) of one block, with
 *   timeline: { scope, start, end, rel?, ref? }
 * - scope "page" (F01) and "hero" (inside a hero slide, F06): start / end in milliseconds.
 * - scope "scene" (neco/scroll-scene): start / end in scroll percent (0–100).
 * - rel "with" / "after" places the track at the start / end of the track it refers to
 *   (ref = { block: necoId, fx: effect id }). The resolved start / end are stored too, so the
 *   server and the runtime never need to resolve references.
 */

export type Scope = 'page' | 'hero' | 'scene';
export type Relation = 'none' | 'with' | 'after';

export interface TimelineValue {
	scope: Scope;
	start: number;
	end: number;
	rel?: Relation;
	ref?: { block: string; fx: string };
	/** Scene only: follow the scroll ("scrub", default) or play over time ("time"). */
	mode?: 'scrub' | 'time';
	/** Scene only: scroll percent where the exit (reverse) starts. */
	out?: number | null;
}

export interface Track {
	key: string; // `${necoId}:${fxId}`
	necoId: string;
	fxId: string;
	label: string;
	timeline: TimelineValue;
}

export const LIMITS: Record<
	Scope,
	{ max: number; min: number; step: number }
> = {
	page: { max: 20000, min: 50, step: 50 },
	hero: { max: 20000, min: 50, step: 50 },
	scene: { max: 100, min: 1, step: 1 },
};

export function keyOf( necoId: string, fxId: string ): string {
	return `${ necoId }:${ fxId }`;
}

export function clamp( value: number, scope: Scope ): number {
	return Math.min( LIMITS[ scope ].max, Math.max( 0, Math.round( value ) ) );
}

export interface Problem {
	key: string;
	kind: 'missing' | 'cycle';
}

/**
 * Resolve relations in list order. Returns new tracks with absolute start / end and the
 * problems found (references to tracks that do not exist, cycles). A track with a problem
 * keeps its stored start / end.
 *
 * @param tracks Tracks of one timeline.
 */
export function resolve( tracks: Track[] ): {
	tracks: Track[];
	problems: Problem[];
} {
	const byKey = new Map( tracks.map( ( track ) => [ track.key, track ] ) );
	const resolved = new Map< string, TimelineValue >();
	const problems: Problem[] = [];
	const visiting = new Set< string >();

	const visit = ( track: Track ): TimelineValue => {
		const done = resolved.get( track.key );
		if ( done ) {
			return done;
		}
		const value = track.timeline;
		if ( ! value.rel || value.rel === 'none' || ! value.ref ) {
			resolved.set( track.key, value );
			return value;
		}
		if ( visiting.has( track.key ) ) {
			problems.push( { key: track.key, kind: 'cycle' } );
			resolved.set( track.key, value );
			return value;
		}
		const target = byKey.get( keyOf( value.ref.block, value.ref.fx ) );
		if ( ! target ) {
			problems.push( { key: track.key, kind: 'missing' } );
			resolved.set( track.key, value );
			return value;
		}
		visiting.add( track.key );
		const base = visit( target );
		visiting.delete( track.key );
		const length = Math.max(
			LIMITS[ value.scope ].min,
			value.end - value.start
		);
		const start = clamp(
			value.rel === 'with' ? base.start : base.end,
			value.scope
		);
		const next = {
			...value,
			start,
			end: clamp( start + length, value.scope ),
		};
		resolved.set( track.key, next );
		return next;
	};

	tracks.forEach( visit );
	const unique = problems.filter(
		( problem, i ) =>
			problems.findIndex( ( other ) => other.key === problem.key ) === i
	);
	return {
		tracks: tracks.map( ( track ) => ( {
			...track,
			timeline: resolved.get( track.key ) ?? track.timeline,
		} ) ),
		problems: unique,
	};
}

/**
 * Move a track (keeps its length) or one of its edges. Moving a related track turns the
 * relation off (it is placed by hand from then on).
 *
 * @param value Timeline value.
 * @param part  What is dragged.
 * @param delta Change in ms or %.
 */
export function drag(
	value: TimelineValue,
	part: 'move' | 'start' | 'end',
	delta: number
): TimelineValue {
	const { min } = LIMITS[ value.scope ];
	const length = value.end - value.start;
	let start = value.start;
	let end = value.end;
	if ( part === 'move' ) {
		start = clamp( value.start + delta, value.scope );
		end = clamp( start + length, value.scope );
		start = end - length < 0 ? 0 : end - length;
	} else if ( part === 'start' ) {
		start = Math.min(
			clamp( value.start + delta, value.scope ),
			end - min
		);
	} else {
		end = Math.max( clamp( value.end + delta, value.scope ), start + min );
	}
	return {
		...value,
		start: Math.max( 0, start ),
		end,
		rel: 'none',
		ref: undefined,
	};
}

/**
 * Snap to the step of the scope (Shift: 10 steps).
 *
 * @param value Value.
 * @param scope Scope.
 * @param big   Larger step.
 */
export function snapValue( value: number, scope: Scope, big = false ): number {
	const step = LIMITS[ scope ].step * ( big ? 10 : 1 );
	return Math.round( value / step ) * step;
}

/**
 * Total length shown on the ruler.
 * @param tracks
 * @param scope
 */
export function rulerMax( tracks: Track[], scope: Scope ): number {
	if ( scope === 'scene' ) {
		return 100;
	}
	const last = Math.max(
		0,
		...tracks.map( ( track ) => track.timeline.end )
	);
	return Math.max( 2000, Math.ceil( ( last + 500 ) / 1000 ) * 1000 );
}

export function format(
	value: number,
	scope: Scope,
	unit: 'ms' | 's' = 's'
): string {
	if ( scope === 'scene' ) {
		return `${ Math.round( value ) }%`;
	}
	return unit === 's'
		? `${ ( value / 1000 ).toFixed( 2 ) }s`
		: `${ Math.round( value ) }ms`;
}

/**
 * data-neco-tl of a scene entrance: "start end mode [out]" (mode "s" scrub / "t" time).
 *
 * @param value Timeline value (scope "scene").
 */
export function sceneData( value: TimelineValue ): string {
	const parts = [
		value.start,
		value.end,
		value.mode === 'time' ? 't' : 's',
	].map( String );
	if ( typeof value.out === 'number' && value.out >= value.end ) {
		parts.push( String( Math.min( 100, value.out ) ) );
	}
	return parts.join( ' ' );
}
