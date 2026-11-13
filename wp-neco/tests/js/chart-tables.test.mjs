import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../packages/blocks/chart/tables.ts';

const block = ( clientId, name, attributes, innerBlocks = [] ) => ( { clientId, name, attributes, innerBlocks } );

test( 'findTables lists WP-NECO tables and table blocks, nested, in order', () => {
	const list = T.findTables( [
		block( 'a', 'neco/table', { data: { cells: [ [ { text: '<b>月</b>' }, { text: '売上' } ] ] } } ),
		block( 'g', 'core/group', {}, [ block( 'b', 'core/table', { necoId: 'abc12345', head: [ { cells: [ { content: 'A&amp;B' } ] } ], body: [ { cells: [ { content: '1' } ] } ] } ) ] ),
	] );
	assert.deepEqual( list.map( ( t ) => [ t.clientId, t.kind, t.necoId ] ), [ [ 'a', 'neco', '' ], [ 'b', 'core', 'abc12345' ] ] );
	assert.deepEqual( list[ 0 ].rows, [ [ '月', '売上' ] ] );
	assert.deepEqual( list[ 1 ].rows, [ [ 'A&B' ], [ '1' ] ] );
	assert.match( list[ 0 ].label, /^WP-NECO テーブル 1：月 \/ 売上$/ );
} );

test( 'applyRange and toCsv', () => {
	const rows = [ [ 'a', 'b', 'c' ], [ '1', '2,5', '3' ], [ 'x"y', '5', '6' ] ];
	assert.deepEqual( T.applyRange( rows, 'B1:C2' ), [ [ 'b', 'c' ], [ '2,5', '3' ] ] );
	assert.deepEqual( T.applyRange( rows, 'C2:B1' ), [ [ 'b', 'c' ], [ '2,5', '3' ] ] );
	assert.deepEqual( T.applyRange( rows, '' ), rows );
	assert.equal( T.toCsv( [ [ '2,5', 'x"y' ] ] ), '"2,5","x""y"' );
	assert.match( T.newNecoId(), /^[a-z][a-z0-9]{7}$/ );
} );
