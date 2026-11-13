/**
 * Builds the stand-alone block editor and runs the interaction specs.
 * npm run test:blocks-editor
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = path.resolve( here, '../..' );
const run = ( args, label ) => {
	console.log( `\n== ${ label }` );
	const r = spawnSync( process.execPath, args, { cwd: root, stdio: 'inherit' } );
	return r.status === 0;
};
let ok = run(
	[ 'node_modules/webpack/bin/webpack.js', '--config', 'tests/editor-harness/webpack.config.js', '--stats', 'errors-only' ],
	'build editor harness'
);
for ( const spec of readdirSync( path.join( here, 'specs' ) ).filter( ( f ) => f.endsWith( '.mjs' ) ).sort() ) {
	ok = run( [ path.join( here, 'specs', spec ) ], spec ) && ok;
}
console.log( ok ? '\nall editor specs passed' : '\nsome editor specs failed' );
process.exit( ok ? 0 : 1 );
