import { test } from 'node:test';
import assert from 'node:assert/strict';
import { problems } from '../../packages/code-editor/src/check.ts';

for ( const [ name, css ] of [
 [ 'escaped import', String.raw`@\69mport "https://blocked.invalid/a.css";` ],
 [ 'escaped url function', String.raw`.a{background:u\72l(https://blocked.invalid/a.png)}` ],
 [ 'escaped protocol-relative URL', String.raw`.a{background:url(\2f\2f blocked.invalid/a.png)}` ],
 [ 'second image-set source', '.a{background:image-set("/ok.png" 1x,"https://blocked.invalid/a.png" 2x)}' ],
 [ 'nested image-set candidate', '.a{background:image-set(linear-gradient(rgb(0,0,0),white) 1x,"https://blocked.invalid/a.png" 2x)}' ],
 [ 'prefixed image-set', '.a{background:-webkit-image-set("/ok.png" 1x,"https://blocked.invalid/a.png" 2x)}' ],
 [ 'escaped expression', String.raw`.a{width:e\78pression(alert(1))}` ],
] ) {
 test( `CSS policy rejects ${ name }`, () => assert.ok( problems( css, [ 'site.example.test' ] ).length ) );
}

test( 'allowed CSS keeps strings, local URLs and an explicitly allowed CDN', () => {
 assert.deepEqual( problems( '.a{background:url(/a.png)}', [] ), [] );
 assert.deepEqual( problems( '.a::after{content:"{ }"}', [] ), [] );
 assert.deepEqual( problems( '.a{background:url(https://cdn.example.test/a.png)}', [ 'cdn.example.test' ] ), [] );
} );
