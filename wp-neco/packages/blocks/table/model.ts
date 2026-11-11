/**
 * WP-NECO テーブル — immutable table model (save format v1).
 *
 * The grid is rows × columns. A merged cell is stored at its top-left position with rowspan /
 * colspan; the positions it covers hold null. Every function returns a new object.
 * Erasable TypeScript only, so Node runs the unit tests on this file directly.
 */

export const MAX_ROWS = 200;
export const MAX_COLS = 50;
export const MAX_TEXT = 20000;
export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 96;
export const DEFAULT_WIDTH = 160;
export const DEFAULT_HEIGHT = 44;

export type Align = 'left' | 'center' | 'right';
export type VAlign = 'top' | 'middle' | 'bottom';

export interface Cell {
	text: string;
	rowspan: number;
	colspan: number;
	/** '' (theme default), '#rrggbb' or 'var:preset|color|<slug>'. */
	bg: string;
	color: string;
	align: Align;
	bold: boolean;
	/** 0 = theme default. */
	fontSize: number;
	italic: boolean;
	vAlign: VAlign;
}

export interface TableData {
	version: 1;
	cells: Array< Array< Cell | null > >;
	widths: number[];
	heights: number[];
}

export interface Point {
	r: number;
	c: number;
}

export interface Box {
	r0: number;
	c0: number;
	r1: number;
	c1: number;
}

export interface Anchor extends Point {
	cell: Cell;
}

export type Axis = 'row' | 'col';

const ALIGNS: Align[] = [ 'left', 'center', 'right' ];
const VALIGNS: VAlign[] = [ 'top', 'middle', 'bottom' ];

function clamp(
	value: unknown,
	min: number,
	max: number,
	fallback: number
): number {
	const n = Number( value );
	if ( value === null || value === '' || ! Number.isFinite( n ) ) {
		return fallback;
	}
	return Math.min( max, Math.max( min, Math.round( n ) ) );
}

/**
 * Theme palette reference or a 6-digit hex colour; anything else is dropped.
 * @param value
 */
export function color( value: unknown ): string {
	if ( typeof value !== 'string' ) {
		return '';
	}
	if ( /^#[0-9a-f]{6}$/i.test( value ) ) {
		return value.toLowerCase();
	}
	return /^var:preset\|color\|[a-z0-9-]{1,64}$/.test( value ) ? value : '';
}

/**
 * CSS value for a stored colour.
 * @param value
 */
export function colorCss( value: string ): string | undefined {
	if ( ! value ) {
		return undefined;
	}
	const preset = /^var:preset\|color\|([a-z0-9-]+)$/.exec( value );
	return preset ? `var(--wp--preset--color--${ preset[ 1 ] })` : value;
}

function fontSize( value: unknown ): number {
	return typeof value === 'number' && value !== 0
		? clamp( value, MIN_FONT_SIZE, MAX_FONT_SIZE, 0 )
		: 0;
}

export function cell( value?: unknown ): Cell {
	const x = ( value && typeof value === 'object' ? value : {} ) as Record<
		string,
		unknown
	>;
	return {
		text: typeof x.text === 'string' ? x.text.slice( 0, MAX_TEXT ) : '',
		rowspan: 1,
		colspan: 1,
		bg: color( x.bg ),
		color: color( x.color ),
		align: ALIGNS.includes( x.align as Align )
			? ( x.align as Align )
			: 'left',
		bold: x.bold === true,
		fontSize: fontSize( x.fontSize ),
		italic: x.italic === true,
		vAlign: VALIGNS.includes( x.vAlign as VAlign )
			? ( x.vAlign as VAlign )
			: 'middle',
	};
}

export function create( rows = 5, cols = 4 ): TableData {
	const nr = clamp( rows, 1, MAX_ROWS, 5 );
	const nc = clamp( cols, 1, MAX_COLS, 4 );
	return {
		version: 1,
		cells: Array.from( { length: nr }, () =>
			Array.from( { length: nc }, () => cell() )
		),
		widths: Array( nc ).fill( DEFAULT_WIDTH ),
		heights: Array( nr ).fill( DEFAULT_HEIGHT ),
	};
}

const clampWidth = ( v: unknown ) => clamp( v, 48, 1200, DEFAULT_WIDTH );
const clampHeight = ( v: unknown ) => clamp( v, 28, 800, DEFAULT_HEIGHT );

/**
 * Repairs any stored value into a valid table (spans inside the grid, no overlaps).
 * @param raw
 */
export function normalize( raw: unknown ): TableData {
	const input = raw as {
		cells?: unknown;
		widths?: unknown[];
		heights?: unknown[];
	};
	if (
		! input ||
		! Array.isArray( input.cells ) ||
		! input.cells.length ||
		! Array.isArray( input.cells[ 0 ] ) ||
		! input.cells[ 0 ].length
	) {
		return create();
	}
	const rows = input.cells as unknown[];
	const nr = Math.min( rows.length, MAX_ROWS );
	const nc = Math.min( ( rows[ 0 ] as unknown[] ).length, MAX_COLS );
	const out = create( nr, nc );
	const taken = Array.from( { length: nr }, () => Array( nc ).fill( false ) );
	for ( let r = 0; r < nr; r++ ) {
		for ( let c = 0; c < nc; c++ ) {
			if ( taken[ r ][ c ] ) {
				continue;
			}
			const source = Array.isArray( rows[ r ] )
				? ( rows[ r ] as unknown[] )[ c ]
				: null;
			const src = ( source || {} ) as Record< string, unknown >;
			const next = cell( source );
			let rs = clamp( src.rowspan || 1, 1, nr - r, 1 );
			let cs = clamp( src.colspan || 1, 1, nc - c, 1 );
			for ( let y = r; y < r + rs; y++ ) {
				for ( let x = c; x < c + cs; x++ ) {
					if ( taken[ y ][ x ] ) {
						rs = 1;
						cs = 1;
					}
				}
			}
			next.rowspan = rs;
			next.colspan = cs;
			for ( let y = r; y < r + rs; y++ ) {
				for ( let x = c; x < c + cs; x++ ) {
					taken[ y ][ x ] = true;
					out.cells[ y ][ x ] = y === r && x === c ? next : null;
				}
			}
		}
	}
	out.widths = out.widths.map( ( _, c ) =>
		clampWidth( Array.isArray( input.widths ) ? input.widths[ c ] : null )
	);
	out.heights = out.heights.map( ( _, r ) =>
		clampHeight(
			Array.isArray( input.heights ) ? input.heights[ r ] : null
		)
	);
	return out;
}

export function clone( data: TableData ): TableData {
	return {
		version: 1,
		cells: data.cells.map( ( row ) =>
			row.map( ( x ) => ( x ? { ...x } : null ) )
		),
		widths: data.widths.slice(),
		heights: data.heights.slice(),
	};
}

export function anchors( data: TableData ): Anchor[] {
	const out: Anchor[] = [];
	data.cells.forEach( ( row, r ) =>
		row.forEach( ( x, c ) => {
			if ( x ) {
				out.push( { r, c, cell: x } );
			}
		} )
	);
	return out;
}

/**
 * The cell that covers a grid position (itself or the merged cell over it).
 * @param data
 * @param row
 * @param col
 */
export function owner( data: TableData, row: number, col: number ): Anchor {
	const r0 = clamp( row, 0, data.cells.length - 1, 0 );
	const c0 = clamp( col, 0, data.widths.length - 1, 0 );
	const here = data.cells[ r0 ][ c0 ];
	if ( here ) {
		return { r: r0, c: c0, cell: here };
	}
	for ( let r = r0; r >= 0; r-- ) {
		for ( let c = c0; c >= 0; c-- ) {
			const x = data.cells[ r ][ c ];
			if ( x && r + x.rowspan > r0 && c + x.colspan > c0 ) {
				return { r, c, cell: x };
			}
		}
	}
	return { r: r0, c: c0, cell: cell() };
}

function touches( box: Box, r: number, c: number, x: Cell ): boolean {
	return (
		r <= box.r1 &&
		r + x.rowspan - 1 >= box.r0 &&
		c <= box.c1 &&
		c + x.colspan - 1 >= box.c0
	);
}

/**
 * Rectangle from a to b, grown until no merged cell is cut.
 * @param data
 * @param a
 * @param b
 */
export function range( data: TableData, a: Point, b: Point = a ): Box {
	const lastRow = data.cells.length - 1;
	const lastCol = data.widths.length - 1;
	const ar = clamp( a.r, 0, lastRow, 0 );
	const ac = clamp( a.c, 0, lastCol, 0 );
	const br = clamp( b.r, 0, lastRow, 0 );
	const bc = clamp( b.c, 0, lastCol, 0 );
	const box: Box = {
		r0: Math.min( ar, br ),
		c0: Math.min( ac, bc ),
		r1: Math.max( ar, br ),
		c1: Math.max( ac, bc ),
	};
	const list = anchors( data );
	let grown = true;
	while ( grown ) {
		grown = false;
		for ( const { r, c, cell: x } of list ) {
			if ( ! touches( box, r, c, x ) ) {
				continue;
			}
			const r1 = Math.max( box.r1, r + x.rowspan - 1 );
			const c1 = Math.max( box.c1, c + x.colspan - 1 );
			const r0 = Math.min( box.r0, r );
			const c0 = Math.min( box.c0, c );
			if (
				r0 !== box.r0 ||
				c0 !== box.c0 ||
				r1 !== box.r1 ||
				c1 !== box.c1
			) {
				Object.assign( box, { r0, c0, r1, c1 } );
				grown = true;
			}
		}
	}
	return box;
}

export function selected( data: TableData, box: Box ): Anchor[] {
	return anchors( data ).filter( ( { r, c, cell: x } ) =>
		touches( box, r, c, x )
	);
}

export type CellPatch = Partial< Omit< Cell, 'rowspan' | 'colspan' > > &
	Record< string, unknown >;

export function patch(
	data: TableData,
	box: Box,
	props: CellPatch
): TableData {
	const out = clone( data );
	for ( const { r, c } of selected( data, box ) ) {
		const x = out.cells[ r ][ c ] as Cell;
		if ( typeof props.text === 'string' ) {
			x.text = props.text.slice( 0, MAX_TEXT );
		}
		if ( 'bg' in props ) {
			x.bg = color( props.bg );
		}
		if ( 'color' in props ) {
			x.color = color( props.color );
		}
		if ( ALIGNS.includes( props.align as Align ) ) {
			x.align = props.align as Align;
		}
		if ( typeof props.bold === 'boolean' ) {
			x.bold = props.bold;
		}
		if ( 'fontSize' in props ) {
			x.fontSize = fontSize( props.fontSize );
		}
		if ( typeof props.italic === 'boolean' ) {
			x.italic = props.italic;
		}
		if ( VALIGNS.includes( props.vAlign as VAlign ) ) {
			x.vAlign = props.vAlign as VAlign;
		}
	}
	return out;
}

/**
 * Merges a range; the texts are joined with line breaks (refused above MAX_TEXT).
 * @param data
 * @param input
 */
export function merge( data: TableData, input: Box ): TableData {
	const box = range(
		data,
		{ r: input.r0, c: input.c0 },
		{ r: input.r1, c: input.c1 }
	);
	const out = clone( data );
	const first = { ...( out.cells[ box.r0 ][ box.c0 ] as Cell ) };
	first.text = selected( data, box )
		.map( ( x ) => x.cell.text )
		.filter( Boolean )
		.join( '\n' );
	if ( first.text.length > MAX_TEXT ) {
		throw new Error( 'MERGE_TEXT_LIMIT' );
	}
	first.rowspan = box.r1 - box.r0 + 1;
	first.colspan = box.c1 - box.c0 + 1;
	for ( let r = box.r0; r <= box.r1; r++ ) {
		for ( let c = box.c0; c <= box.c1; c++ ) {
			out.cells[ r ][ c ] = null;
		}
	}
	out.cells[ box.r0 ][ box.c0 ] = first;
	return out;
}

/**
 * Unmerges every merged cell in the range; each piece keeps the style, text stays top-left.
 * @param data
 * @param box
 */
export function split( data: TableData, box: Box ): TableData {
	const out = clone( data );
	for ( const { r, c, cell: x } of selected( data, box ) ) {
		for ( let y = r; y < r + x.rowspan; y++ ) {
			for ( let z = c; z < c + x.colspan; z++ ) {
				out.cells[ y ][ z ] = cell( {
					...x,
					text: y === r && z === c ? x.text : '',
				} );
			}
		}
	}
	return out;
}

function place( out: TableData, r: number, c: number, x: Cell ): void {
	for ( let y = r; y < r + x.rowspan; y++ ) {
		for ( let z = c; z < c + x.colspan; z++ ) {
			out.cells[ y ][ z ] = null;
		}
	}
	out.cells[ r ][ c ] = { ...x };
}

/**
 * Inserts an empty row/column before index `at`. A merge crossing it grows.
 * @param data
 * @param axis
 * @param at
 */
export function insert( data: TableData, axis: Axis, at: number ): TableData {
	const isRow = axis === 'row';
	const length = isRow ? data.heights.length : data.widths.length;
	if ( length >= ( isRow ? MAX_ROWS : MAX_COLS ) ) {
		return data;
	}
	const index = clamp( at, 0, length, length );
	const out = create(
		data.heights.length + ( isRow ? 1 : 0 ),
		data.widths.length + ( isRow ? 0 : 1 )
	);
	out.widths = data.widths.slice();
	out.heights = data.heights.slice();
	if ( isRow ) {
		out.heights.splice( index, 0, DEFAULT_HEIGHT );
	} else {
		out.widths.splice( index, 0, DEFAULT_WIDTH );
	}
	for ( const { r, c, cell: x } of anchors( data ) ) {
		const pos = isRow ? r : c;
		const span = isRow ? x.rowspan : x.colspan;
		const next = { ...x };
		if ( pos < index && pos + span > index ) {
			if ( isRow ) {
				next.rowspan++;
			} else {
				next.colspan++;
			}
		}
		place(
			out,
			r + ( isRow && r >= index ? 1 : 0 ),
			c + ( ! isRow && c >= index ? 1 : 0 ),
			next
		);
	}
	return out;
}

/**
 * Removes rows/columns. A merge keeps its content while part of it survives.
 * @param data
 * @param axis
 * @param start
 * @param count
 */
export function remove(
	data: TableData,
	axis: Axis,
	start: number,
	count = 1
): TableData {
	const isRow = axis === 'row';
	const length = isRow ? data.heights.length : data.widths.length;
	const from = clamp( start, 0, length - 1, 0 );
	const n = clamp( count, 1, length - from, 1 );
	if ( length - n < 1 ) {
		return data;
	}
	const out = create(
		data.heights.length - ( isRow ? n : 0 ),
		data.widths.length - ( isRow ? 0 : n )
	);
	out.widths = data.widths.slice();
	out.heights = data.heights.slice();
	( isRow ? out.heights : out.widths ).splice( from, n );
	for ( const { r, c, cell: x } of anchors( data ) ) {
		const pos = isRow ? r : c;
		const span = isRow ? x.rowspan : x.colspan;
		const overlap = Math.max(
			0,
			Math.min( pos + span, from + n ) - Math.max( pos, from )
		);
		if ( overlap === span ) {
			continue;
		}
		const next = { ...x };
		if ( isRow ) {
			next.rowspan = span - overlap;
		} else {
			next.colspan = span - overlap;
		}
		const moved = pos < from ? pos : Math.max( from, pos - n );
		place( out, isRow ? moved : r, isRow ? c : moved, next );
	}
	return out;
}

export function resize(
	data: TableData,
	axis: Axis,
	index: number,
	value: number
): TableData {
	const list = axis === 'row' ? data.heights : data.widths;
	if ( index < 0 || index >= list.length ) {
		return data;
	}
	const out = clone( data );
	if ( axis === 'row' ) {
		out.heights[ index ] = clampHeight( value );
	} else {
		out.widths[ index ] = clampWidth( value );
	}
	return out;
}

/**
 * Tab-separated text as Excel and Google Sheets copy it (quoted fields may hold tabs/newlines).
 * @param input
 */
export function parseTSV( input: string ): string[][] {
	const text = String( input ).replace( /\r\n?/g, '\n' );
	const rows: string[][] = [ [] ];
	let value = '';
	let quoted = false;
	let fieldStart = true;
	for ( let i = 0; i < text.length; i++ ) {
		const ch = text[ i ];
		if ( ch === '"' && ( quoted || fieldStart ) ) {
			if ( quoted && text[ i + 1 ] === '"' ) {
				value += '"';
				i++;
			} else {
				quoted = ! quoted;
			}
			fieldStart = false;
			continue;
		}
		if ( ! quoted && ( ch === '\t' || ch === '\n' ) ) {
			rows[ rows.length - 1 ].push( value.slice( 0, MAX_TEXT ) );
			value = '';
			fieldStart = true;
			if ( ch === '\n' ) {
				if ( rows.length >= MAX_ROWS && i !== text.length - 1 ) {
					throw new Error( 'TOO_MANY_ROWS' );
				}
				rows.push( [] );
			}
			if ( rows[ rows.length - 1 ].length > MAX_COLS ) {
				throw new Error( 'TOO_MANY_COLUMNS' );
			}
			continue;
		}
		value += ch;
		fieldStart = false;
	}
	rows[ rows.length - 1 ].push( value.slice( 0, MAX_TEXT ) );
	const last = rows[ rows.length - 1 ];
	if (
		text.endsWith( '\n' ) &&
		rows.length > 1 &&
		last.length === 1 &&
		last[ 0 ] === ''
	) {
		rows.pop();
	}
	if ( rows.some( ( row ) => row.length > MAX_COLS ) ) {
		throw new Error( 'TOO_MANY_COLUMNS' );
	}
	return rows;
}

/**
 * Pastes a text matrix at a position; the grid grows and merges in the way are split.
 * @param data
 * @param start
 * @param matrix
 */
export function paste(
	data: TableData,
	start: Point,
	matrix: string[][]
): TableData {
	if (
		! Array.isArray( matrix ) ||
		! matrix.length ||
		matrix.some( ( row ) => ! Array.isArray( row ) )
	) {
		throw new Error( 'INVALID_PASTE' );
	}
	const nr = start.r + matrix.length;
	const nc = start.c + Math.max( ...matrix.map( ( row ) => row.length ) );
	if ( nr > MAX_ROWS || nc > MAX_COLS ) {
		throw new Error( 'PASTE_LIMIT' );
	}
	let out = clone( data );
	while ( out.heights.length < nr ) {
		out = insert( out, 'row', out.heights.length );
	}
	while ( out.widths.length < nc ) {
		out = insert( out, 'col', out.widths.length );
	}
	out = split( out, { r0: start.r, c0: start.c, r1: nr - 1, c1: nc - 1 } );
	matrix.forEach( ( row, r ) =>
		row.forEach( ( value, c ) => {
			( out.cells[ start.r + r ][ start.c + c ] as Cell ).text = String(
				value
			).slice( 0, MAX_TEXT );
		} )
	);
	return out;
}

export function copy( data: TableData, box: Box ): string {
	const quote = ( value: string ) =>
		/[\t\n\r"]/.test( value )
			? `"${ value.replace( /"/g, '""' ) }"`
			: value;
	const lines: string[] = [];
	for ( let r = box.r0; r <= box.r1; r++ ) {
		const values: string[] = [];
		for ( let c = box.c0; c <= box.c1; c++ ) {
			values.push( quote( data.cells[ r ][ c ]?.text ?? '' ) );
		}
		lines.push( values.join( '\t' ) );
	}
	return lines.join( '\n' );
}

/**
 * A, B, … Z, AA, AB …
 * @param index
 */
export function columnName( index: number ): string {
	let value = '';
	let n = index + 1;
	while ( n > 0 ) {
		n--;
		value = String.fromCharCode( 65 + ( n % 26 ) ) + value;
		n = Math.floor( n / 26 );
	}
	return value;
}

export interface ImportCell extends Partial< Cell > {
	text?: string;
}

/**
 * Builds a table from rows of cells with spans (core/table import).
 * @param rows
 */
export function fromRows( rows: ImportCell[][] ): TableData {
	if ( ! Array.isArray( rows ) || ! rows.length || rows.length > MAX_ROWS ) {
		throw new Error( 'IMPORT_LIMIT' );
	}
	const taken = rows.map( () => Array( MAX_COLS ).fill( false ) );
	const planned: Anchor[] = [];
	let width = 1;
	rows.forEach( ( row, r ) => {
		if ( ! Array.isArray( row ) ) {
			throw new Error( 'INVALID_IMPORT' );
		}
		let c = 0;
		for ( const source of row ) {
			while ( c < MAX_COLS && taken[ r ][ c ] ) {
				c++;
			}
			const rs = clamp( source.rowspan || 1, 1, rows.length - r, 1 );
			const cs = clamp( source.colspan || 1, 1, MAX_COLS + 1, 1 );
			if ( c + cs > MAX_COLS ) {
				throw new Error( 'IMPORT_LIMIT' );
			}
			for ( let y = r; y < r + rs; y++ ) {
				for ( let x = c; x < c + cs; x++ ) {
					if ( taken[ y ][ x ] ) {
						throw new Error( 'IMPORT_OVERLAP' );
					}
					taken[ y ][ x ] = true;
				}
			}
			planned.push( {
				r,
				c,
				cell: { ...cell( source ), rowspan: rs, colspan: cs },
			} );
			width = Math.max( width, c + cs );
			c += cs;
		}
	} );
	const out = create( rows.length, width );
	for ( const { r, c, cell: x } of planned ) {
		place( out, r, c, x );
	}
	return out;
}
