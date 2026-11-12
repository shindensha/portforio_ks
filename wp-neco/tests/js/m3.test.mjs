import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../../packages/blocks/shared/expr.ts';
import { contrast, required, parseColor, headingSkips } from '../../packages/studio-editor/src/quality.ts';

for ( const [ formula, expected ] of [
 [ 'round(price * qty * 1.1)', 3300 ], [ '(2+3)*4', 20 ], [ '2^3^2', 512 ],
 [ '-2^2', -4 ], [ 'round(1.234,2)', 1.23 ], [ 'if(qty>=3,100,200)', 100 ],
 [ 'max(1,4,2)+min(2,5)', 6 ], [ 'sqrt(16)+abs(-3)', 7 ], [ 'floor(2.9)+ceil(2.1)', 5 ],
 [ '10%3', 1 ],
] ) test( `calculator formula: ${ formula }`, () => assert.equal( evaluate( formula, { price: 1000, qty: 3 } ), expected ) );
for ( const formula of [ 'missing + 1', '1 / 0', 'sqrt(-1)', 'alert(1)', 'constructor(1)', 'window.location', '1;2', '1 + (2' ] ) {
 test( `calculator rejects invalid formula: ${ formula }`, () => assert.equal( evaluate( formula, {} ), null ) );
}
test( 'WCAG contrast extremes and identical colors', () => {
 assert.equal( contrast( [ 0, 0, 0 ], [ 255, 255, 255 ] ), 21 );
 assert.equal( contrast( [ 120, 120, 120 ], [ 120, 120, 120 ] ), 1 );
} );
test( 'large text has the lower WCAG threshold', () => {
 assert.equal( required( { fontSize: '24px', fontWeight: '400' } ), 3 );
 assert.equal( required( { fontSize: '19px', fontWeight: '700' } ), 3 );
 assert.equal( required( { fontSize: '16px', fontWeight: '400' } ), 4.5 );
 assert.deepEqual( parseColor( 'rgba(10, 20, 30, 0.5)' ), [ 10, 20, 30, .5 ] );
} );
test( 'heading checks report the block that skips a level', () => {
 const issues = headingSkips( [ { level: 2, clientId: 'a', text: 'A' }, { level: 4, clientId: 'b', text: 'B' } ] );
 assert.equal( issues.length, 1 ); assert.equal( issues[0].clientId, 'b' );
} );
