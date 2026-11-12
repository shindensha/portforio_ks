import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../packages/motion-editor/src/timeline-model.ts';

const track = ( id, timeline ) => ( { key: `${ id }:a1`, necoId: id, fxId: 'a1', label: id, timeline } );

test( 'relations resolve in order: with / after', () => {
	const { tracks, problems } = T.resolve( [
		track( 'b1', { scope: 'page', start: 200, end: 1000 } ),
		track( 'b2', { scope: 'page', start: 0, end: 500, rel: 'after', ref: { block: 'b1', fx: 'a1' } } ),
		track( 'b3', { scope: 'page', start: 0, end: 300, rel: 'with', ref: { block: 'b2', fx: 'a1' } } ),
	] );
	assert.deepEqual( problems, [] );
	assert.deepEqual( tracks.map( ( t ) => [ t.timeline.start, t.timeline.end ] ), [ [ 200, 1000 ], [ 1000, 1500 ], [ 1000, 1300 ] ] );
} );

test( 'missing references and cycles are reported, values kept', () => {
	const { tracks, problems } = T.resolve( [
		track( 'b1', { scope: 'page', start: 0, end: 400, rel: 'after', ref: { block: 'b2', fx: 'a1' } } ),
		track( 'b2', { scope: 'page', start: 0, end: 400, rel: 'after', ref: { block: 'b1', fx: 'a1' } } ),
		track( 'b3', { scope: 'page', start: 100, end: 400, rel: 'with', ref: { block: 'gone', fx: 'a1' } } ),
	] );
	assert.ok( problems.some( ( p ) => p.kind === 'cycle' ) );
	assert.ok( problems.some( ( p ) => p.key === 'b3:a1' && p.kind === 'missing' ) );
	assert.deepEqual( tracks[ 2 ].timeline.start, 100 );
} );

test( 'drag keeps length, edges keep a minimum, relation is dropped', () => {
	const value = { scope: 'scene', start: 20, end: 40, rel: 'after', ref: { block: 'x', fx: 'a1' } };
	assert.deepEqual( T.drag( value, 'move', 70 ), { scope: 'scene', start: 80, end: 100, rel: 'none', ref: undefined } );
	assert.equal( T.drag( value, 'start', 30 ).start, 39 );
	assert.equal( T.drag( value, 'end', -50 ).end, 21 );
	assert.equal( T.snapValue( 1234, 'page' ), 1250 );
	assert.equal( T.snapValue( 1234, 'page', true ), 1000 );
	assert.equal( T.rulerMax( [ track( 'a', { scope: 'page', start: 0, end: 2600 } ) ], 'page' ), 4000 );
} );
