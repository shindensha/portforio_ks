/**
 * Build for WP-NECO.
 *
 * - Script build: editor scripts (classic scripts with wp.* externals) and block editor code.
 * - Module build: front-end script modules (Motion runtime, block view modules).
 *
 * Blocks live in packages/blocks/<name>/ with block.json, index.tsx and optional
 * render.php, style.css, view.ts. They are emitted to plugin/build/blocks/<name>/.
 */
const fs = require( 'fs' );
const path = require( 'path' );

process.env.WP_EXPERIMENTAL_MODULES = 'true';
const [ scriptConfig, moduleConfig ] = require( '@wordpress/scripts/config/webpack.config' );
const CopyPlugin = require( 'copy-webpack-plugin' );

const out = path.resolve( __dirname, 'plugin/build' );
const blocksDir = path.resolve( __dirname, 'packages/blocks' );

const blocks = fs.existsSync( blocksDir )
	? fs
			.readdirSync( blocksDir, { withFileTypes: true } )
			.filter( ( entry ) => entry.isDirectory() && fs.existsSync( path.join( blocksDir, entry.name, 'block.json' ) ) )
			.map( ( entry ) => entry.name )
	: [];

const scriptEntries = {
	'editor-core': path.resolve( __dirname, 'packages/editor-core/src/index.ts' ),
	'motion-editor': path.resolve( __dirname, 'packages/motion-editor/src/index.tsx' ),
	'studio-editor': path.resolve( __dirname, 'packages/studio-editor/src/index.tsx' ),
	'layout-editor': path.resolve( __dirname, 'packages/layout-editor/src/index.tsx' ),
	'blocks-editor': path.resolve( __dirname, 'packages/blocks-editor/src/index.ts' ),
	'code-editor': path.resolve( __dirname, 'packages/code-editor/src/index.tsx' ),
	'seo-editor': path.resolve( __dirname, 'packages/seo-editor/src/index.tsx' ),
	'article-editor': path.resolve( __dirname, 'packages/article-editor/src/index.tsx' ),
	'translate-editor': path.resolve( __dirname, 'packages/translate/src/editor.tsx' ),
	'translate-bulk': path.resolve( __dirname, 'packages/translate/src/bulk.tsx' ),
	'assist-editor': path.resolve( __dirname, 'packages/assist/src/index.tsx' ),
	'design-studio': path.resolve( __dirname, 'packages/design-studio/src/index.tsx' ),
	'scene-studio': path.resolve( __dirname, 'packages/scene-studio/src/index.tsx' ),
	'header-studio': path.resolve( __dirname, 'packages/header-studio/src/index.tsx' ),
	'header-studio-preview': path.resolve( __dirname, 'packages/header-studio/src/preview.ts' ),
	'site-builder': path.resolve( __dirname, 'packages/site-builder/src/index.tsx' ),
};
const moduleEntries = {
	'motion-runtime': path.resolve( __dirname, 'packages/motion/src/runtime.ts' ),
	'layout-header': path.resolve( __dirname, 'packages/layout-editor/src/header-runtime.ts' ),
	'header-studio-runtime': path.resolve( __dirname, 'packages/header-studio/src/runtime.ts' ),
};

for ( const name of blocks ) {
	const dir = path.join( blocksDir, name );
	for ( const file of [ 'index.tsx', 'index.ts' ] ) {
		if ( fs.existsSync( path.join( dir, file ) ) ) {
			scriptEntries[ `blocks/${ name }/index` ] = path.join( dir, file );
			break;
		}
	}
	for ( const file of [ 'view.ts', 'view.tsx' ] ) {
		if ( fs.existsSync( path.join( dir, file ) ) ) {
			moduleEntries[ `blocks/${ name }/view` ] = path.join( dir, file );
			break;
		}
	}
}

// Entries whose source does not exist yet are skipped, so the build works while packages are added.
const existing = ( entries ) =>
	Object.fromEntries( Object.entries( entries ).filter( ( [ , file ] ) => fs.existsSync( file ) ) );

module.exports = [
	{
		...scriptConfig,
		entry: existing( scriptEntries ),
		output: { ...scriptConfig.output, path: out },
		plugins: [
			...scriptConfig.plugins.filter( ( plugin ) => plugin.constructor.name !== 'CopyPlugin' ),
			blocks.length &&
				new CopyPlugin( {
					patterns: blocks.flatMap( ( name ) =>
						[ 'block.json', 'render.php' ]
							.filter( ( file ) => fs.existsSync( path.join( blocksDir, name, file ) ) )
							.map( ( file ) => ( {
								from: path.join( blocksDir, name, file ),
								to: path.join( out, 'blocks', name, file ),
							} ) )
					),
				} ),
		].filter( Boolean ),
	},
	{
		...moduleConfig,
		entry: existing( moduleEntries ),
		output: { ...moduleConfig.output, path: out },
	},
];
