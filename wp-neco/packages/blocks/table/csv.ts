/**
 * CSV import / export for WP-NECO テーブル (design §7.4, M2). RFC 4180: comma separated,
 * fields with commas, quotes or line breaks are quoted, quotes doubled. A UTF-8 BOM is
 * accepted on import and written on export so spreadsheet apps read Japanese correctly.
 */
import type { TableData } from './model';

// Same limits as model.ts (kept here so the parser has no runtime dependency).
export const MAX_ROWS = 200;
export const MAX_COLS = 50;
export const MAX_TEXT = 20000;

/**
 * Parse CSV text into rows of strings.
 *
 * @param input CSV text.
 */
export function parseCSV( input: string ): string[][] {
	const text = input.replace( /^\uFEFF/, '' );
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	let i = 0;
	while ( i < text.length ) {
		const ch = text[ i ];
		if ( quoted ) {
			if ( ch === '"' ) {
				if ( text[ i + 1 ] === '"' ) {
					field += '"';
					i += 2;
					continue;
				}
				quoted = false;
				i++;
				continue;
			}
			field += ch;
			i++;
			continue;
		}
		if ( ch === '"' && field === '' ) {
			quoted = true;
			i++;
			continue;
		}
		if ( ch === ',' ) {
			row.push( field );
			field = '';
			i++;
			continue;
		}
		if ( ch === '\r' || ch === '\n' ) {
			row.push( field );
			rows.push( row );
			row = [];
			field = '';
			i += ch === '\r' && text[ i + 1 ] === '\n' ? 2 : 1;
			continue;
		}
		field += ch;
		i++;
	}
	if ( field !== '' || row.length ) {
		row.push( field );
		rows.push( row );
	}
	return rows;
}

/**
 * Rows of equal length from CSV text, ready to paste into a new table. Throws "EMPTY" or
 * "IMPORT_LIMIT" (more than 200 rows or 50 columns).
 *
 * @param input CSV text.
 */
export function csvRows( input: string ): string[][] {
	const rows = parseCSV( input );
	if ( ! rows.length ) {
		throw new Error( 'EMPTY' );
	}
	const width = Math.max( ...rows.map( ( row ) => row.length ) );
	if ( rows.length > MAX_ROWS || width > MAX_COLS ) {
		throw new Error( 'IMPORT_LIMIT' );
	}
	return rows.map( ( row ) =>
		Array.from( { length: width }, ( _, c ) =>
			( row[ c ] ?? '' ).slice( 0, MAX_TEXT )
		)
	);
}

function quote( value: string ): string {
	return /[",\r\n]/.test( value )
		? `"${ value.replace( /"/g, '""' ) }"`
		: value;
}

/**
 * CSV text of the table. Merged cells keep their text in the top-left position; the other
 * covered positions are empty.
 *
 * @param data Table data.
 * @param bom  Prefix a UTF-8 byte order mark.
 */
export function toCSV( data: TableData, bom = true ): string {
	const grid = data.cells.map( ( row ) =>
		row.map( ( x ) => ( x ? x.text : '' ) )
	);
	return (
		( bom ? '﻿' : '' ) +
		grid.map( ( row ) => row.map( quote ).join( ',' ) ).join( '\r\n' ) +
		'\r\n'
	);
}
