import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partial } from '../../packages/studio-editor/src/site-preset-model.ts';
const current = { settings: { custom: { radius: { m: '8px' }, brand: { logo: 'keep' } } }, styles: { elements: { h1: { color: { text: 'red' }, typography: { fontSize: '40px' }, border: { radius: '4px', color: 'black' } } } } };
const variation = { title: 'Candidate', settings: { custom: { radius: { m: '20px' }, brand: { logo: 'replace' } } }, styles: { elements: { h1: { color: { text: 'blue' }, typography: { fontSize: '80px' }, border: { radius: '12px', color: 'green' } } } } };
test( 'colors-only application preserves nested typography and border geometry', () => {
 const out = partial( variation, 'colors', current );
 assert.equal( out.styles.elements.h1.color.text, 'blue' );
 assert.equal( out.styles.elements.h1.typography.fontSize, '40px' );
 assert.equal( out.styles.elements.h1.border.color, 'green' );
 assert.equal( out.styles.elements.h1.border.radius, '4px' );
 assert.equal( out.settings.custom.brand.logo, 'keep' );
} );
test( 'spacing-only application preserves nested colors and other custom tokens', () => {
 const out = partial( variation, 'spacing', current );
 assert.equal( out.settings.custom.radius.m, '20px' );
 assert.equal( out.settings.custom.brand.logo, 'keep' );
 assert.equal( out.styles.elements.h1.border.radius, '12px' );
 assert.equal( out.styles.elements.h1.border.color, 'black' );
} );
test( 'typography-only application updates nested heading typography', () => {
 const out = partial( variation, 'typography', current );
 assert.equal( out.styles.elements.h1.typography.fontSize, '80px' );
 assert.equal( out.styles.elements.h1.color.text, 'red' );
 assert.equal( current.styles.elements.h1.typography.fontSize, '40px' );
} );
