import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../packages/blocks/table/csv.ts';
import * as M from '../../packages/blocks/table/model.ts';

test( 'parse quoted fields, line breaks, BOM and CRLF', () => {
	assert.deepEqual( C.parseCSV( '﻿a,"b,c","d""e"\r\n"改\n行",,x' ), [
		[ 'a', 'b,c', 'd"e' ],
		[ '改\n行', '', 'x' ],
	] );
	assert.deepEqual( C.parseCSV( 'a,b\n' ), [ [ 'a', 'b' ] ] );
} );

const fromCSV = ( text ) => {
	const rows = C.csvRows( text );
	return M.paste( M.create( rows.length, rows[ 0 ].length ), { r: 0, c: 0 }, rows );
};

test( 'import pads short rows and respects limits', () => {
	const data = fromCSV( 'プラン,月額\nライト' );
	assert.equal( data.cells.length, 2 );
	assert.equal( data.widths.length, 2 );
	assert.equal( data.cells[ 1 ][ 0 ].text, 'ライト' );
	assert.equal( data.cells[ 1 ][ 1 ].text, '' );
	assert.throws( () => C.csvRows( Array( 201 ).fill( 'a' ).join( '\n' ) ), /IMPORT_LIMIT/ );
} );

test( 'export round trip, merged cells keep text in the top-left', () => {
	let data = fromCSV( 'a,"b,1"\n"c\nd",e' );
	assert.deepEqual( C.parseCSV( C.toCSV( data ) ), [ [ 'a', 'b,1' ], [ 'c\nd', 'e' ] ] );
	data = M.merge( data, { r0: 0, c0: 0, r1: 0, c1: 1 } );
	assert.ok( C.parseCSV( C.toCSV( data ) )[ 0 ][ 0 ].startsWith( 'a' ) );
	assert.equal( C.parseCSV( C.toCSV( data ) )[ 0 ][ 1 ], '' );
	assert.equal( C.parseCSV( C.toCSV( data ) )[ 0 ].length, 2 );
} );
