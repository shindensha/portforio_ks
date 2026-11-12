import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../packages/translate/src/segment.ts';

test( 'inline markup becomes numbered placeholders and comes back', () => {
	const seg = S.toSegment( '詳しくは<a href="/x">こちら</a>をご覧ください<br>次へ' );
	assert.equal( seg.text, '詳しくは<1>こちら</1>をご覧ください<2/>次へ' );
	assert.equal( S.restore( 'See <1>here</1> for details.<2/>Next', seg ), 'See <a href="/x">here</a> for details.<br>Next' );
} );

test( 'nesting, entities and protected strings', () => {
	const seg = S.toSegment( 'A &amp; <strong>B <em>C</em></strong> https://example.com/a?b=1 [gallery ids="1"] <code>x &lt; y</code>', [ 'WP-NECO' ] );
	assert.ok( seg.text.startsWith( 'A & <1>B <2>C</2></1> <3/> <4/> <5/>' ) );
	const restored = S.restore( 'A & <1>B <2>C</2></1> <3/> <4/> <5/>', seg );
	assert.equal( restored, 'A &amp; <strong>B <em>C</em></strong> https://example.com/a?b=1 [gallery ids="1"] <code>x &lt; y</code>' );
	const term = S.toSegment( 'WP-NECO を使う', [ 'WP-NECO' ] );
	assert.equal( term.text, '<1/> を使う' );
} );

test( 'broken placeholders are rejected (fallback to text nodes)', () => {
	const seg = S.toSegment( 'a <b>b</b> c' );
	assert.equal( S.restore( 'a b c', seg ), null, 'missing' );
	assert.equal( S.restore( 'a <1>b c', seg ), null, 'unclosed' );
	assert.equal( S.restore( 'a <1>b</1> <1>c</1>', seg ), null, 'duplicated' );
	assert.equal( S.restore( 'x < y <1>b</1>', seg ), 'x &lt; y <b>b</b>', 'text is escaped' );
	assert.deepEqual( seg.nodes, [ 'a ', 'b', ' c' ] );
} );

test( 'text detection and chunks', () => {
	assert.equal( S.hasText( S.toSegment( '<img src="a.png"> 123' ) ), false );
	assert.equal( S.hasText( S.toSegment( '本文' ) ), true );
	const long = 'あ。'.repeat( 400 );
	const parts = S.chunks( long, 100 );
	assert.ok( parts.every( ( p ) => Array.from( p ).length <= 100 ) );
	assert.equal( parts.join( '' ), long );
} );
