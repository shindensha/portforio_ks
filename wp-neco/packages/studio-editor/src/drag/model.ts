/**
 * Drag adjustment (F10, design §7.1.5) — what can be adjusted and where its value is stored.
 *
 * PC values are written to the block's own attributes (the same ones the sidebar's
 * Dimensions / size controls edit). Tablet and mobile values are written to
 * `necoSize[device]`, which the server turns into breakpoint rules (DeviceSizes.php).
 * Values are CSS lengths ("24px", "50%") or spacing token references
 * ("var:preset|spacing|m") — a value that snapped to a token stays a token reference.
 */

export type Device = 'base' | 'tablet' | 'mobile';

export type SizeKey =
	| 'paddingTop'
	| 'paddingRight'
	| 'paddingBottom'
	| 'paddingLeft'
	| 'marginTop'
	| 'marginBottom'
	| 'width'
	| 'height'
	| 'gap';

export interface Spec {
	key: SizeKey;
	/** Path of the PC value in the block attributes. */
	path: string[];
	/** Where the value applies: the block wrapper or the first image inside it. */
	target: 'wrapper' | 'img';
	unit: 'px' | '%';
	/** Snaps to spacing tokens (and stores token references). */
	tokens: boolean;
	axis: 'x' | 'y';
	/** Dragging toward this direction grows the value. */
	sign: 1 | -1;
	label: string;
	min: number;
	max: number;
}

/** A dragged size closer than this to a spacing token snaps to it (pixels). */
export const SNAP_DISTANCE = 6;

export interface Token {
	slug: string;
	name: string;
	px: number;
}

const PADDING: Array< [ SizeKey, string, 'x' | 'y', 1 | -1, string ] > = [
	[ 'paddingTop', 'top', 'y', 1, '上の内側の余白' ],
	[ 'paddingRight', 'right', 'x', -1, '右の内側の余白' ],
	[ 'paddingBottom', 'bottom', 'y', -1, '下の内側の余白' ],
	[ 'paddingLeft', 'left', 'x', 1, '左の内側の余白' ],
];

/**
 * Adjustable sizes of a block.
 *
 * @param name             Block name.
 * @param supports         Result of hasBlockSupport for spacing.padding / spacing.margin.
 * @param supports.padding
 * @param supports.margin
 */
export function specsFor(
	name: string,
	supports: { padding: boolean; margin: boolean }
): Spec[] {
	const specs: Spec[] = [];
	if ( supports.padding ) {
		for ( const [ key, side, axis, sign, label ] of PADDING ) {
			specs.push( {
				key,
				path: [ 'style', 'spacing', 'padding', side ],
				target: 'wrapper',
				unit: 'px',
				tokens: true,
				axis,
				sign,
				label,
				min: 0,
				max: 400,
			} );
		}
	}
	if ( supports.margin ) {
		specs.push(
			{
				key: 'marginTop',
				path: [ 'style', 'spacing', 'margin', 'top' ],
				target: 'wrapper',
				unit: 'px',
				tokens: true,
				axis: 'y',
				sign: -1,
				label: '上の外側の余白',
				min: 0,
				max: 400,
			},
			{
				key: 'marginBottom',
				path: [ 'style', 'spacing', 'margin', 'bottom' ],
				target: 'wrapper',
				unit: 'px',
				tokens: true,
				axis: 'y',
				sign: 1,
				label: '下の外側の余白',
				min: 0,
				max: 400,
			}
		);
	}
	if ( name === 'core/image' ) {
		specs.push(
			{
				key: 'width',
				path: [ 'width' ],
				target: 'img',
				unit: 'px',
				tokens: false,
				axis: 'x',
				sign: 1,
				label: '画像の幅',
				min: 16,
				max: 4000,
			},
			{
				key: 'height',
				path: [ 'height' ],
				target: 'img',
				unit: 'px',
				tokens: false,
				axis: 'y',
				sign: 1,
				label: '画像の高さ',
				min: 16,
				max: 4000,
			}
		);
	}
	if ( name === 'core/column' ) {
		specs.push( {
			key: 'width',
			path: [ 'width' ],
			target: 'wrapper',
			unit: '%',
			tokens: false,
			axis: 'x',
			sign: 1,
			label: '列の幅',
			min: 5,
			max: 100,
		} );
	}
	if ( name === 'neco/container' ) {
		specs.push( {
			key: 'gap',
			path: [ 'gap' ],
			target: 'wrapper',
			unit: 'px',
			tokens: true,
			axis: 'x',
			sign: 1,
			label: '列の間隔',
			min: 0,
			max: 200,
		} );
	}
	return specs;
}

export function dig( data: any, path: string[] ): unknown {
	let value = data;
	for ( const segment of path ) {
		if ( ! value || typeof value !== 'object' ) {
			return undefined;
		}
		value = value[ segment ];
	}
	return value;
}

/**
 * Immutable set. `undefined` removes the key and prunes empty objects.
 *
 * @param data  Object to change.
 * @param path  Key path.
 * @param value New value.
 */
export function put( data: any, path: string[], value: unknown ): any {
	const [ head, ...rest ] = path;
	const base = data && typeof data === 'object' ? { ...data } : {};
	if ( ! rest.length ) {
		if ( value === undefined ) {
			delete base[ head ];
		} else {
			base[ head ] = value;
		}
		return base;
	}
	const child = put( base[ head ], rest, value );
	if ( child && typeof child === 'object' && ! Object.keys( child ).length ) {
		delete base[ head ];
	} else {
		base[ head ] = child;
	}
	return base;
}

/**
 * Stored value for a device: PC from the block attribute, others from necoSize.
 *
 * @param attributes Block attributes.
 * @param spec       Size spec.
 * @param device     Device.
 */
export function storedValue(
	attributes: Record< string, any >,
	spec: Spec,
	device: Device
): string | undefined {
	const value =
		device === 'base'
			? dig( attributes, spec.path )
			: dig( attributes, [ 'necoSize', device, spec.key ] );
	if ( typeof value === 'number' ) {
		return spec.unit === '%' ? `${ value }%` : `${ value }px`;
	}
	return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * Attribute changes that store `value` (undefined removes it) for a device.
 *
 * @param attributes Block attributes.
 * @param spec       Size spec.
 * @param device     Device.
 * @param value      New value.
 */
export function changesFor(
	attributes: Record< string, any >,
	spec: Spec,
	device: Device,
	value: string | undefined
): Record< string, unknown > {
	if ( device === 'base' ) {
		const [ root, ...rest ] = spec.path;
		if ( ! rest.length ) {
			if ( spec.key === 'gap' && value === undefined ) {
				return { gap: 'var:preset|spacing|m' };
			}
			return { [ root ]: value };
		}
		const next = put( attributes[ root ], rest, value );
		return { [ root ]: Object.keys( next ).length ? next : undefined };
	}
	const next = put( attributes.necoSize, [ device, spec.key ], value );
	return { necoSize: Object.keys( next ).length ? next : undefined };
}

/**
 * Value to store for a dragged size: snapped to a token when close (unless Alt is held),
 * rounded to 10 with Shift, to 1 otherwise.
 *
 * @param spec            Size spec.
 * @param px              Raw size in pixels (percent for % specs).
 * @param tokens          Spacing tokens with their size in pixels.
 * @param modifiers       Pressed modifier keys.
 * @param modifiers.shift
 * @param modifiers.alt
 */
export function snap(
	spec: Spec,
	px: number,
	tokens: Token[],
	modifiers: { shift?: boolean; alt?: boolean } = {}
): { value: string; px: number; token?: Token } {
	const clamped = Math.min( spec.max, Math.max( spec.min, px ) );
	if ( spec.tokens && ! modifiers.alt && ! modifiers.shift ) {
		let best: Token | undefined;
		for ( const token of tokens ) {
			if (
				Math.abs( token.px - clamped ) <= SNAP_DISTANCE &&
				( ! best ||
					Math.abs( token.px - clamped ) <
						Math.abs( best.px - clamped ) )
			) {
				best = token;
			}
		}
		if ( best ) {
			return {
				value: `var:preset|spacing|${ best.slug }`,
				px: best.px,
				token: best,
			};
		}
	}
	const increment = modifiers.shift ? 10 : 1;
	const rounded = Math.round( clamped / increment ) * increment;
	return { value: `${ rounded }${ spec.unit }`, px: rounded };
}

/**
 * Keyboard step: arrows move to the next spacing token (or by 1 when the size has no
 * tokens); Shift moves by 10, Alt by 1 without snapping.
 *
 * @param spec            Size spec.
 * @param current         Current size in pixels (percent for % specs).
 * @param direction       +1 grows, -1 shrinks.
 * @param tokens          Spacing tokens.
 * @param modifiers       Pressed modifier keys.
 * @param modifiers.shift
 * @param modifiers.alt
 */
export function step(
	spec: Spec,
	current: number,
	direction: 1 | -1,
	tokens: Token[],
	modifiers: { shift?: boolean; alt?: boolean } = {}
): { value: string; px: number; token?: Token } {
	if (
		modifiers.shift ||
		modifiers.alt ||
		! spec.tokens ||
		! tokens.length
	) {
		const amount = modifiers.shift ? 10 : 1;
		return snap( spec, current + direction * amount, tokens, {
			alt: true,
		} );
	}
	const sorted = [ ...tokens ].sort( ( a, b ) => a.px - b.px );
	const next =
		direction > 0
			? sorted.find( ( token ) => token.px > current + 0.5 )
			: [ ...sorted ]
					.reverse()
					.find( ( token ) => token.px < current - 0.5 );
	if ( next ) {
		return {
			value: `var:preset|spacing|${ next.slug }`,
			px: next.px,
			token: next,
		};
	}
	if ( direction < 0 && current > 0 ) {
		return { value: `0${ spec.unit }`, px: 0 };
	}
	return snap( spec, current, tokens, { alt: true } );
}

/**
 * Human-readable value: token name and size, or the length.
 *
 * @param value  Stored value.
 * @param tokens Spacing tokens.
 */
export function describe( value: string | undefined, tokens: Token[] ): string {
	if ( ! value ) {
		return '';
	}
	const match = /^var:preset\|spacing\|([a-z0-9-]+)$/.exec( value );
	if ( match ) {
		const token = tokens.find( ( item ) => item.slug === match[ 1 ] );
		return token
			? `${ token.name }（${ Math.round( token.px ) }px）`
			: match[ 1 ];
	}
	return value;
}

/**
 * CSS form of a stored value, for live previews in the editor.
 * @param value
 */
export function cssValue( value: string ): string {
	const match = /^var:preset\|spacing\|([a-z0-9-]+)$/.exec( value );
	const slug = match?.[ 1 ].replace( /([0-9])([a-z])/g, '$1-$2' );
	return match ? `var(--wp--preset--spacing--${ slug })` : value;
}

export const CSS_PROPERTY: Record< SizeKey, string > = {
	paddingTop: 'padding-top',
	paddingRight: 'padding-right',
	paddingBottom: 'padding-bottom',
	paddingLeft: 'padding-left',
	marginTop: 'margin-top',
	marginBottom: 'margin-bottom',
	width: 'width',
	height: 'height',
	gap: '--neco-gap',
};

const BREAKPOINT: Record< 'tablet' | 'mobile', string > = {
	tablet: '(max-width: 1023px)',
	mobile: '(max-width: 781px)',
};

/**
 * Responsive editor rules shared by the main canvas and the phone preview.
 * @param clientId
 * @param attributes
 * @param specs
 */
export function deviceCss(
	clientId: string,
	attributes: Record< string, any >,
	specs: Spec[]
): string {
	return ( [ 'tablet', 'mobile' ] as const )
		.map( ( device ) => {
			const rules: Record< string, string[] > = {};
			for ( const spec of specs ) {
				const value = storedValue( attributes, spec, device );
				if ( ! value ) {
					continue;
				}
				let property = CSS_PROPERTY[ spec.key ];
				if ( spec.key === 'width' && spec.unit === '%' ) {
					property = 'flex-basis';
				}
				const selector =
					`#block-${ clientId }` +
					( spec.target === 'img' ? ' img' : '' );
				( rules[ selector ] ||= [] ).push(
					`${ property }: ${ cssValue( value ) } !important;`
				);
				if ( spec.key === 'gap' ) {
					rules[ selector ].push(
						`gap: ${ cssValue( value ) } !important;`
					);
				}
			}
			const body = Object.entries( rules )
				.map(
					( [ selector, declarations ] ) =>
						`${ selector } { ${ declarations.join( ' ' ) } }`
				)
				.join( ' ' );
			return body ? `@media ${ BREAKPOINT[ device ] } { ${ body } }` : '';
		} )
		.join( '\n' );
}
