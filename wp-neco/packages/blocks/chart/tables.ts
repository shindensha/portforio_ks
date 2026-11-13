/**
 * Tables on the page that a chart can use: WP-NECO テーブル (neco/table) and the standard
 * table block (core/table). Pure functions so they can be tested without the editor.
 */

export interface TableBlockLike {
	clientId: string;
	name: string;
	attributes: Record< string, any >;
	innerBlocks?: TableBlockLike[];
}

export interface PageTable {
	clientId: string;
	necoId: string;
	kind: 'neco' | 'core';
	label: string;
	rows: string[][];
}

const plain = ( value: unknown ): string =>
	String( value ?? '' )
		.replace( /<br\s*\/?>/gi, ' ' )
		.replace( /<[^>]+>/g, '' )
		.replace( /&nbsp;/g, ' ' )
		.replace( /&amp;/g, '&' )
		.replace( /&lt;/g, '<' )
		.replace( /&gt;/g, '>' )
		.replace( /&quot;/g, '"' )
		.replace( /&#0?39;/g, "'" )
		.trim();

/**
 * Cell texts of a table block, row by row.
 *
 * @param block neco/table or core/table block.
 */
export function rowsOf( block: TableBlockLike ): string[][] {
	const a = block.attributes || {};
	if ( block.name === 'neco/table' ) {
		const cells = Array.isArray( a.data?.cells ) ? a.data.cells : [];
		return cells.map( ( row: any[] ) =>
			( Array.isArray( row ) ? row : [] ).map( ( cell: any ) =>
				cell && typeof cell === 'object' ? plain( cell.text ) : ''
			)
		);
	}
	if ( block.name === 'core/table' ) {
		return [ 'head', 'body', 'foot' ].flatMap( ( part ) =>
			( Array.isArray( a[ part ] ) ? a[ part ] : [] ).map( ( row: any ) =>
				( Array.isArray( row?.cells ) ? row.cells : [] ).map(
					( cell: any ) => plain( cell?.content )
				)
			)
		);
	}
	return [];
}

/**
 * All usable tables in document order.
 *
 * @param blocks Blocks of the editor (with inner blocks).
 */
export function findTables( blocks: TableBlockLike[] ): PageTable[] {
	const out: PageTable[] = [];
	let nNeco = 0;
	let nCore = 0;
	const walk = ( list: TableBlockLike[] ) => {
		for ( const block of list || [] ) {
			if ( block.name === 'neco/table' || block.name === 'core/table' ) {
				const kind = block.name === 'neco/table' ? 'neco' : 'core';
				const index = kind === 'neco' ? ++nNeco : ++nCore;
				const rows = rowsOf( block );
				const caption = plain( block.attributes?.caption );
				const first = ( rows[ 0 ] || [] )
					.filter( Boolean )
					.slice( 0, 3 )
					.join( ' / ' );
				const name =
					kind === 'neco' ? 'WP-NECO テーブル' : '表ブロック';
				out.push( {
					clientId: block.clientId,
					necoId:
						typeof block.attributes?.necoId === 'string'
							? block.attributes.necoId
							: '',
					kind,
					label: `${ name } ${ index }：${
						caption || first || '（空の表）'
					}`,
					rows,
				} );
			}
			walk( block.innerBlocks || [] );
		}
	};
	walk( blocks );
	return out;
}

const column = ( letters: string ): number =>
	letters
		.toUpperCase()
		.split( '' )
		.reduce( ( n, ch ) => n * 26 + ( ch.charCodeAt( 0 ) - 64 ), 0 ) - 1;

/**
 * Part of the rows, for a range such as "A1:C6" (same rules as the server).
 *
 * @param rows  Table rows.
 * @param range Range text; anything else returns all rows.
 */
export function applyRange( rows: string[][], range: string ): string[][] {
	const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec( ( range || '' ).trim() );
	if ( ! m ) {
		return rows;
	}
	const c1 = column( m[ 1 ] );
	const c2 = column( m[ 3 ] );
	const r1 = Number( m[ 2 ] ) - 1;
	const r2 = Number( m[ 4 ] ) - 1;
	return rows
		.slice( Math.min( r1, r2 ), Math.max( r1, r2 ) + 1 )
		.map( ( row ) =>
			row.slice( Math.min( c1, c2 ), Math.max( c1, c2 ) + 1 )
		);
}

/**
 * Rows as CSV with every field quoted (the server reads it with str_getcsv).
 *
 * @param rows Table rows.
 */
export function toCsv( rows: string[][] ): string {
	return rows
		.map( ( row ) =>
			row
				.map(
					( cell ) =>
						`"${ String( cell )
							.replace( /[\r\n\t]+/g, ' ' )
							.replace( /"/g, '""' ) }"`
				)
				.join( ',' )
		)
		.join( '\n' );
}

/** A new necoId (same format as the editor's ids). */
export function newNecoId(): string {
	const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
	const bytes = new Uint8Array( 8 );
	globalThis.crypto.getRandomValues( bytes );
	let id = alphabet[ bytes[ 0 ] % 26 ];
	for ( let i = 1; i < 8; i++ ) {
		id += alphabet[ bytes[ i ] % 36 ];
	}
	return id;
}
