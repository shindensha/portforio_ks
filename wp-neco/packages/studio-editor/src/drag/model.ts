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

/** Where the height of a block is stored (see supports.ts heightTarget). */
export interface HeightTarget {
	path: string[];
	mobile?: string[];
	numeric?: boolean;
	hideOn?: Device[];
}

export type SizeKey =
	| 'paddingTop'
	| 'paddingRight'
	| 'paddingBottom'
	| 'paddingLeft'
	| 'marginTop'
	| 'marginBottom'
	| 'width'
	| 'height'
	| 'gap'
	| 'fontSize'
	| 'radius'
	| 'radiusTopRight'
	| 'radiusBottomRight'
	| 'radiusBottomLeft'
	| 'minHeight'
	| 'blockGap'
	| 'maxWidth';

export interface Spec {
	key: SizeKey;
	/** Path of the PC value in the block attributes. */
	path: string[];
	/** Where the value applies: the block wrapper or the first image inside it. */
	target: 'wrapper' | 'img';
	unit: 'px' | '%';
	/** Snaps to tokens (and stores token references). */
	tokens: boolean;
	/** Which tokens: spacing sizes (default) or font sizes. */
	tokenKind?: 'spacing' | 'fontSize';
	/** Only a PC value (no tablet / phone override). */
	baseOnly?: boolean;
	/** Phone value kept in the block's own attribute (e.g. a hero's mobileMinHeight). */
	mobilePath?: string[];
	/** The block's own attribute holds a number of pixels. */
	numeric?: boolean;
	/** Devices on which the handle is not shown. */
	hideOn?: Device[];
	/** Corner of a radius handle (drag: all corners; Alt: only this one). */
	corner?: 'topLeft' | 'topRight' | 'bottomRight' | 'bottomLeft';
	axis: 'x' | 'y';
	/** Dragging toward this direction grows the value. */
	sign: 1 | -1;
	label: string;
	min: number;
	max: number;
}

/**
 * Token reference stored for a size.
 *
 * @param spec Size spec.
 * @param slug Token slug.
 */
export function tokenRef( spec: Spec, slug: string ): string {
	return spec.tokenKind === 'fontSize'
		? `var:preset|font-size|${ slug }`
		: `var:preset|spacing|${ slug }`;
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
 * @param name                  Block name.
 * @param supports              Result of hasBlockSupport for spacing.padding / spacing.margin.
 * @param supports.padding
 * @param supports.margin
 * @param supports.fontSize
 * @param supports.radius
 * @param supports.blockGap
 * @param supports.gapAxis
 * @param supports.minHeight
 * @param supports.marginTopAny
 */
export function specsFor(
	name: string,
	supports: {
		padding: boolean;
		margin: boolean;
		fontSize?: boolean;
		radius?: boolean;
		blockGap?: boolean;
		gapAxis?: 'x' | 'y';
		minHeight?: HeightTarget | null;
		/** Offer the space above even without core's margin setting. */
		marginTopAny?: boolean;
	}
): Spec[] {
	const specs: Spec[] = [];
	// Height: the bottom handle stretches most blocks (minimum height).
	if ( supports.minHeight ) {
		specs.push( {
			key: 'minHeight',
			path: supports.minHeight.path,
			mobilePath: supports.minHeight.mobile,
			numeric: supports.minHeight.numeric,
			hideOn: supports.minHeight.hideOn,
			target: 'wrapper',
			unit: 'px',
			tokens: false,
			axis: 'y',
			sign: 1,
			label: '高さ（最小）',
			min: 0,
			max: 4000,
		} );
	}
	// S3: text size, corner radius and the gap between child blocks (design §E3).
	if ( supports.fontSize ) {
		specs.push( {
			key: 'fontSize',
			path: [ 'style', 'typography', 'fontSize' ],
			target: 'wrapper',
			unit: 'px',
			tokens: true,
			tokenKind: 'fontSize',
			axis: 'y',
			sign: 1,
			label: '文字の大きさ',
			min: 8,
			max: 200,
		} );
	}
	if ( supports.radius ) {
		// One handle for all four corners, inside the top-left corner (clear of the block
		// inserter "+" buttons). Different corners are set in the design bar 「形」.
		specs.push( {
			key: 'radius',
			path: [ 'style', 'border', 'radius' ],
			target: name === 'core/image' ? 'img' : 'wrapper',
			unit: 'px',
			tokens: false,
			axis: 'x',
			sign: 1,
			label: '角の丸み（四隅まとめて）',
			min: 0,
			max: 400,
			corner: 'topLeft',
		} );
	}
	if ( supports.blockGap ) {
		specs.push( {
			key: 'blockGap',
			path:
				name === 'core/columns'
					? [ 'style', 'spacing', 'blockGap', 'left' ]
					: [ 'style', 'spacing', 'blockGap' ],
			target: 'wrapper',
			unit: 'px',
			tokens: true,
			axis: supports.gapAxis ?? 'y',
			sign: 1,
			label: 'ブロックの間隔',
			min: 0,
			max: 300,
			baseOnly: true,
		} );
	}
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
	if ( ! supports.margin && supports.marginTopAny ) {
		// Blocks without core's margin setting: the space above is kept in the block's size
		// rules (necoSize.base.marginTop, printed by DeviceSizes).
		specs.push( {
			key: 'marginTop',
			path: [ 'necoSize', 'base', 'marginTop' ],
			target: 'wrapper',
			unit: 'px',
			tokens: true,
			axis: 'y',
			sign: -1,
			label: '前のブロックとの余白',
			min: 0,
			max: 400,
		} );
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
				label: '前のブロックとの余白',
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
				label: '次のブロックとの余白',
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
	if (
		device === 'base' &&
		spec.key === 'fontSize' &&
		typeof attributes.fontSize === 'string' &&
		attributes.fontSize
	) {
		return `var:preset|font-size|${ attributes.fontSize }`;
	}
	if ( device === 'mobile' && spec.mobilePath ) {
		const own = dig( attributes, spec.mobilePath );
		if ( typeof own === 'number' ) {
			return own > 0 ? `${ own }px` : undefined;
		}
		return typeof own === 'string' && own !== '' ? own : undefined;
	}
	let value =
		device === 'base'
			? dig( attributes, spec.path )
			: dig( attributes, [
					'necoSize',
					device,
					spec.corner ? 'radius' : spec.key,
			  ] );
	if ( spec.corner && value && typeof value === 'object' ) {
		value = ( value as Record< string, unknown > )[ spec.corner ];
	}
	if ( typeof value === 'number' ) {
		return spec.unit === '%' ? `${ value }%` : `${ value }px`;
	}
	return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * Attribute changes that store `value` (undefined removes it) for a device.
 *
 * @param attributes     Block attributes.
 * @param spec           Size spec.
 * @param device         Device.
 * @param value          New value.
 * @param options
 * @param options.single
 */
export function changesFor(
	attributes: Record< string, any >,
	spec: Spec,
	device: Device,
	value: string | undefined,
	options: { single?: boolean } = {}
): Record< string, unknown > {
	if ( spec.corner ) {
		if ( device !== 'base' ) {
			const sizes = put(
				attributes.necoSize,
				[ device, 'radius' ],
				value
			);
			return {
				necoSize: Object.keys( sizes ).length ? sizes : undefined,
			};
		}
		const current = attributes.style?.border?.radius;
		let radius: unknown = value;
		if ( options.single ) {
			const all =
				current && typeof current === 'object'
					? { ...current }
					: {
							topLeft: current,
							topRight: current,
							bottomRight: current,
							bottomLeft: current,
					  };
			all[ spec.corner ] = value;
			for ( const key of Object.keys( all ) ) {
				if ( all[ key ] === undefined || all[ key ] === null ) {
					delete all[ key ];
				}
			}
			radius = Object.keys( all ).length ? all : undefined;
		}
		const style = put( attributes.style, [ 'border', 'radius' ], radius );
		return { style: Object.keys( style ).length ? style : undefined };
	}
	// Heights kept in the block's own attributes (hero, section, covers) or core's minHeight.
	if (
		spec.key === 'minHeight' &&
		( device === 'base' || ( device === 'mobile' && spec.mobilePath ) )
	) {
		const path =
			device === 'base' ? spec.path : ( spec.mobilePath as string[] );
		let stored: unknown = value;
		if ( spec.numeric ) {
			const px = /^(\d+(?:\.\d+)?)px$/.exec( value || '' );
			stored = px ? Math.round( parseFloat( px[ 1 ] ) ) : 0;
		}
		const [ root, ...rest ] = path;
		if ( ! rest.length ) {
			return { [ root ]: stored };
		}
		const next = put( attributes[ root ], rest, stored );
		return { [ root ]: Object.keys( next ).length ? next : undefined };
	}
	if ( device === 'base' && spec.key === 'fontSize' ) {
		// A font size preset is stored as the block's fontSize slug, like the sidebar does.
		const match = /^var:preset\|font-size\|([a-z0-9-]+)$/.exec(
			value || ''
		);
		const style = put(
			attributes.style,
			[ 'typography', 'fontSize' ],
			match ? undefined : value
		);
		return {
			fontSize: match ? match[ 1 ] : undefined,
			style: Object.keys( style ).length ? style : undefined,
		};
	}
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
				value: tokenRef( spec, best.slug ),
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
			value: tokenRef( spec, next.slug ),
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
	const match = /^var:preset\|(?:spacing|font-size)\|([a-z0-9-]+)$/.exec(
		value
	);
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
	const match = /^var:preset\|(spacing|font-size)\|([a-z0-9-]+)$/.exec(
		value
	);
	const slug = match?.[ 2 ].replace( /([0-9])([a-z])/g, '$1-$2' );
	return match ? `var(--wp--preset--${ match[ 1 ] }--${ slug })` : value;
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
	fontSize: 'font-size',
	radius: 'border-radius',
	radiusTopRight: 'border-radius',
	radiusBottomRight: 'border-radius',
	radiusBottomLeft: 'border-radius',
	minHeight: 'min-height',
	blockGap: 'gap',
	maxWidth: 'max-width',
};

/**
 * Frame sizes kept in necoSize for any block (presentation release §2): PC values of
 * blocks without a core setting in "base", tablet / phone values per device.
 */
export const FRAME_KEYS = [
	'width',
	'maxWidth',
	'height',
	'minHeight',
	'blockGap',
] as const;

/** Blocks whose children are not stacked in normal flow (spaced with gap). */
const FLEX_BLOCKS = [
	'core/columns',
	'core/buttons',
	'core/social-links',
	'core/gallery',
	'neco/container',
];

/**
 * Whether the children of a block are stacked in normal flow (spaced with margins).
 * Mirrors DeviceSizes::is_flow().
 *
 * @param name       Block name.
 * @param attributes Block attributes.
 */
export function isFlow( name: string, attributes: Record< string, any > ) {
	if ( FLEX_BLOCKS.includes( name ) ) {
		return false;
	}
	const type = attributes?.layout?.type || 'default';
	return [ 'default', 'constrained', 'flow' ].includes( type );
}

function frameCss(
	clientId: string,
	attributes: Record< string, any >,
	handled: Set< string >,
	name?: string
): string {
	const sizes = attributes.necoSize;
	if ( ! sizes || typeof sizes !== 'object' ) {
		return '';
	}
	const flow = name ? isFlow( name, attributes ) : false;
	const out: string[] = [];
	for ( const device of [ 'base', 'tablet', 'mobile' ] as const ) {
		const values = sizes[ device ];
		if ( ! values || typeof values !== 'object' ) {
			continue;
		}
		const rules: string[] = [];
		for ( const key of FRAME_KEYS ) {
			const value = values[ key ];
			if (
				typeof value !== 'string' ||
				value === '' ||
				handled.has( `${ device }:${ key }` ) ||
				( device === 'base' && key === 'blockGap' )
			) {
				continue;
			}
			if ( key === 'blockGap' && flow ) {
				rules.push(
					`#block-${ clientId } > * + * { margin-block-start: ${ cssValue(
						value
					) } !important; }`
				);
				continue;
			}
			rules.push(
				`#block-${ clientId } { ${ CSS_PROPERTY[ key ] }: ${ cssValue(
					value
				) } !important; }`
			);
		}
		if ( ! rules.length ) {
			continue;
		}
		out.push(
			device === 'base'
				? rules.join( ' ' )
				: `@media ${ BREAKPOINT[ device ] } { ${ rules.join( ' ' ) } }`
		);
	}
	return out.join( '\n' );
}

/** Blocks whose text size gets a drag handle. */
export const TEXT_BLOCKS = [
	'core/paragraph',
	'core/heading',
	'core/list',
	'core/quote',
	'core/button',
	'core/pullquote',
	'neco/heading',
];

const BREAKPOINT: Record< 'tablet' | 'mobile', string > = {
	tablet: '(max-width: 1023px)',
	mobile: '(max-width: 781px)',
};

/**
 * Responsive editor rules shared by the main canvas and the phone preview.
 * @param clientId
 * @param attributes
 * @param specs
 * @param name
 */
export function deviceCss(
	clientId: string,
	attributes: Record< string, any >,
	specs: Spec[],
	name?: string
): string {
	const handled = new Set< string >();
	for ( const spec of specs ) {
		if ( spec.path[ 0 ] === 'necoSize' ) {
			handled.add( `base:${ spec.key }` );
		}
		if ( ! spec.baseOnly ) {
			handled.add( `tablet:${ spec.key }` );
			handled.add( `mobile:${ spec.key }` );
		}
	}
	// PC values kept in the block's size rules (necoSize.base: heights of blocks without
	// core's minimum height) come first, then the tablet / phone rules.
	const base = specs
		.filter( ( spec ) => spec.path[ 0 ] === 'necoSize' )
		.map( ( spec ) => {
			const value = storedValue( attributes, spec, 'base' );
			return value
				? `#block-${ clientId } { ${
						CSS_PROPERTY[ spec.key ]
				  }: ${ cssValue( value ) } !important; }`
				: '';
		} )
		.filter( Boolean )
		.join( ' ' );
	const devices = ( [ 'tablet', 'mobile' ] as const )
		.map( ( device ) => {
			const rules: Record< string, string[] > = {};
			for ( const spec of specs ) {
				if ( spec.baseOnly || spec.hideOn?.includes( device ) ) {
					continue;
				}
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
	const frame = frameCss( clientId, attributes, handled, name );
	return [ base, devices, frame ].filter( Boolean ).join( '\n' );
}
