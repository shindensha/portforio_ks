/**
 * Stand-alone block editor for interaction tests (no WordPress install needed).
 *
 * Bundles @wordpress/* from node_modules (no wp.* externals), registers small stand-ins
 * for the core blocks our templates use, then the real WP-NECO block sources.
 * Build: node node_modules/webpack/bin/webpack.js --config tests/editor-harness/webpack.config.js
 */
const fs = require( 'fs' );
const path = require( 'path' );

// node_modules holds several copies of some @wordpress packages (nested under others). The
// editor only works with one copy of each (private APIs, stores), so every import of a
// package resolves to its newest copy.
function dedupe() {
	const root = path.resolve( __dirname, '../../node_modules' );
	const found = {};
	const visit = ( dir, depth ) => {
		const scope = path.join( dir, '@wordpress' );
		if ( ! fs.existsSync( scope ) ) {
			return;
		}
		for ( const name of fs.readdirSync( scope ) ) {
			const pkgDir = path.join( scope, name );
			const file = path.join( pkgDir, 'package.json' );
			if ( fs.existsSync( file ) ) {
				const { version } = JSON.parse( fs.readFileSync( file, 'utf8' ) );
				const key = '@wordpress/' + name;
				const cmp = ( a, b ) => {
					const pa = a.split( /[.-]/ ).map( Number );
					const pb = b.split( /[.-]/ ).map( Number );
					for ( let i = 0; i < 3; i++ ) {
						if ( ( pa[ i ] || 0 ) !== ( pb[ i ] || 0 ) ) {
							return ( pa[ i ] || 0 ) - ( pb[ i ] || 0 );
						}
					}
					return 0;
				};
				if ( ! found[ key ] || cmp( version, found[ key ].version ) > 0 ) {
					found[ key ] = { version, dir: pkgDir };
				}
			}
			if ( depth < 2 && fs.existsSync( path.join( pkgDir, 'node_modules' ) ) ) {
				visit( path.join( pkgDir, 'node_modules' ), depth + 1 );
			}
		}
	};
	visit( root, 0 );
	return Object.fromEntries(
		Object.entries( found ).map( ( [ key, { dir } ] ) => [ key + '$', dir ] )
	);
}
process.env.WP_EXPERIMENTAL_MODULES = 'false';
const config = require( '@wordpress/scripts/config/webpack.config' );
const scriptConfig = Array.isArray( config ) ? config[ 0 ] : config;

module.exports = {
	...scriptConfig,
	mode: 'development',
	devtool: false,
	entry: {
		harness: path.resolve( __dirname, 'src/index.tsx' ),
		studio: path.resolve( __dirname, 'src/studio.tsx' ),
		'header-studio': path.resolve( __dirname, 'src/header-studio.tsx' ),
		patterns: path.resolve( __dirname, 'src/patterns.tsx' ),
		'front-steps': path.resolve( __dirname, 'src/front-steps.ts' ),
		'front-mega': path.resolve( __dirname, 'src/front-mega.ts' ),
		'site-builder': path.resolve( __dirname, 'src/site-builder.tsx' ),
		'front-hotspot': path.resolve( __dirname, 'src/front-hotspot.ts' ),
		'front-slider': path.resolve( __dirname, 'src/front-slider.ts' ),
	},
	output: { path: path.resolve( __dirname, 'dist' ), filename: '[name].js' },
	module: {
		...scriptConfig.module,
		// Some packages (block-library's dependencies) import without file extensions from .mjs.
		rules: [ ...scriptConfig.module.rules, { test: /\.m?js$/, resolve: { fullySpecified: false } } ],
	},
	plugins: scriptConfig.plugins.filter(
		( plugin ) =>
			! [ 'DependencyExtractionWebpackPlugin', 'CopyPlugin', 'RtlCssPlugin' ].includes( plugin.constructor.name )
	),
	optimization: { ...scriptConfig.optimization, minimize: false, splitChunks: false },
	performance: { hints: false },
	resolve: {
		...scriptConfig.resolve,
		alias: { ...( scriptConfig.resolve?.alias || {} ), ...dedupe(), react: path.resolve( __dirname, '../../node_modules/react' ), 'react-dom': path.resolve( __dirname, '../../node_modules/react-dom' ) },
	},
};
