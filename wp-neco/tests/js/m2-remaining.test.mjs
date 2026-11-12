import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collect, build, toStructure } from '../../packages/studio-editor/src/preset-structure.ts';
import { parseSceneTimeline, sceneLocal } from '../../packages/motion/src/scrub.ts';
import { diff, partial } from '../../packages/studio-editor/src/site-preset-model.ts';

const block = ( name, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks } );
const create = block;

test( 'structure presets retain list item children', () => {
 const list = block( 'core/list', {}, [ block( 'core/list-item', { content: 'Keep this item' } ) ] );
 const result = build( [ { name: 'core/list', role: 'body' } ], collect( [ list ] ), create );
 assert.equal( result[0].innerBlocks[0]?.attributes.content, 'Keep this item' );
} );
test( 'structure presets keep a quote and its body together without duplication', () => {
 const quote = block( 'core/quote', { citation: 'Author' }, [ block( 'core/paragraph', { content: 'Quoted text' } ) ] );
 const result = build( [ { name: 'core/paragraph', role: 'body' } ], collect( [ quote ] ), create );
 assert.equal( result.length, 1 );
 assert.equal( result[0].name, 'core/quote' );
 assert.equal( result[0].innerBlocks[0]?.attributes.content, 'Quoted text' );
} );
test( 'structure presets preserve unsupported content blocks', () => {
 const video = block( 'core/video', { src: '/movie.mp4' } );
 const result = build( [ { name: 'core/heading', role: 'heading' } ], collect( [ video ] ), create );
 assert.ok( result.some( b => b.name === 'core/video' && b.attributes.src === '/movie.mp4' ) );
} );
test( 'structure presets retain media-text media and nested content', () => {
 const media = block( 'core/media-text', { mediaId: 42, mediaUrl: '/photo.jpg' }, [ block( 'core/paragraph', { content: 'Photo story' } ) ] );
 const result = build( [ { name: 'core/image', role: 'image' } ], collect( [ media ] ), create );
 assert.equal( result[0].name, 'core/media-text' );
 assert.equal( result[0].attributes.mediaUrl, '/photo.jpg' );
 assert.equal( result[0].innerBlocks[0]?.attributes.content, 'Photo story' );
} );
test( 'saved structure presets omit text inside content-bearing nested blocks', () => {
 const list = block( 'core/list', {}, [ block( 'core/list-item', { content: 'Private list text' } ) ] );
 assert.equal( JSON.stringify( toStructure( [ list ] ) ).includes( 'Private list text' ), false );
} );
test( 'scene range moves forward, back and through its exit', () => {
 const tl = parseSceneTimeline( '20 40 s 60' );
 assert.deepEqual( [ 0, 20, 30, 40, 60, 70, 80, 30 ].map( p => sceneLocal( p, tl ) ), [ 0, 0, .5, 1, 1, .5, 0, .5 ] );
} );
test( 'scene range stays within the 0–100 percent scene', () => {
 const tl = parseSceneTimeline( '100 100' );
 assert.ok( tl.start < tl.end && tl.end <= 100 );
} );
test( 'site preset change list contains only values changed by the selected part', () => {
 const current = { settings: {}, styles: { color: { text: '#111' }, typography: { fontSize: '18px' } } };
 const variation = { styles: { color: { text: '#222' }, typography: { fontSize: '32px' } } };
 assert.deepEqual( diff( current, partial( variation, 'colors', current ) ), [ { path: 'styles.color.text', before: '#111', after: '#222' } ] );
} );
