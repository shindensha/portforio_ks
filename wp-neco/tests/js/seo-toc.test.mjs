import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSeo, lengthState, snippet } from '../../packages/seo-editor/src/model.ts';
import { collectHeadings, numberItems } from '../../packages/blocks/toc/model.ts';

test( 'SEO panel: page settings cleaned like the server', () => {
	assert.deepEqual( cleanSeo( { title: '  t ', description: 'a\n\n b', noindex: false, ogImage: '0' } ), { title: 't', description: 'a b' } );
	assert.deepEqual( cleanSeo( { noindex: 1, ogImage: 12.7 } ), { noindex: true, ogImage: 12 } );
	assert.deepEqual( cleanSeo( null ), {} );
	assert.equal( cleanSeo( { description: 'あ'.repeat( 500 ) } ).description.length, 400 );
} );

test( 'SEO panel: description length advice and snippet', () => {
	assert.equal( lengthState( '' ), 'empty' );
	assert.equal( lengthState( 'あ'.repeat( 20 ) ), 'short' );
	assert.equal( lengthState( 'あ'.repeat( 100 ) ), 'good' );
	assert.equal( lengthState( 'あ'.repeat( 121 ) ), 'long' );
	assert.equal( snippet( 'あいうえお', 3 ), 'あいう…' );
	assert.equal( snippet( ' a  b ', 10 ), 'a b' );
} );

test( 'TOC preview: headings from core and WP-NECO blocks, nested, excluded', () => {
	const blocks = [
		{ name: 'core/heading', attributes: { level: 2, content: '<strong>A</strong>&amp;B' } },
		{ name: 'core/group', attributes: {}, innerBlocks: [ { name: 'neco/heading', attributes: { level: 3, content: 'C' } } ] },
		{ name: 'core/heading', attributes: { level: 4, content: 'D' } },
		{ name: 'core/heading', attributes: { level: 2, content: 'E', className: 'x neco-toc-exclude' } },
		{ name: 'core/heading', attributes: { level: 2, content: '  ' } },
		{ name: 'core/heading', attributes: { level: 2, content: 'F' } },
	];
	assert.deepEqual( collectHeadings( blocks, 3 ).map( ( i ) => i.text ), [ 'A&B', 'C', 'F' ] );
	assert.deepEqual( collectHeadings( blocks, 4 ).map( ( i ) => i.level ), [ 2, 3, 4, 2 ] );
	assert.deepEqual( numberItems( collectHeadings( blocks, 4 ) ), [ '1', '1-1', '1-1-1', '2' ] );
	assert.deepEqual( numberItems( [ { level: 3, text: 'a' }, { level: 2, text: 'b' }, { level: 3, text: 'c' } ] ), [ '1', '2', '3' ] );
} );
