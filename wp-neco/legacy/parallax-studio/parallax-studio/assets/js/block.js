/**
 * Parallax Studio - ブロック「パララックスシーン」
 */
( function ( wp ) {
	'use strict';
	if ( ! wp || ! wp.blocks ) { return; }
	var el = wp.element.createElement;
	var C = wp.components;
	var BE = wp.blockEditor || wp.editor;
	var data = window.PXS_BLOCK || { scenes: [], newUrl: '' };

	var icon = el( 'svg', { width: 24, height: 24, viewBox: '0 0 24 24' },
		el( 'path', { d: 'M3 5h18v3H3zM5 10h14v3H5zM7 15h10v4H7z', fill: 'currentColor', opacity: 0.9 } )
	);

	wp.blocks.registerBlockType( 'parallax-studio/scene', {
		apiVersion: 2,
		title: 'パララックスシーン',
		description: 'Parallax Studio で作成したシーンを表示します。',
		category: 'media',
		icon: icon,
		keywords: [ 'parallax', 'パララックス', 'スクロール', 'アニメーション' ],
		supports: { align: [ 'wide', 'full' ], html: false },
		attributes: {
			sceneId: { type: 'number', default: 0 },
			align: { type: 'string', default: 'full' }
		},
		edit: function ( props ) {
			var id = props.attributes.sceneId;
			var blockProps = BE.useBlockProps ? BE.useBlockProps( { className: 'pxs-block-ph' } ) : { className: 'pxs-block-ph' };
			var scene = data.scenes.filter( function ( s ) { return s.id === id; } )[ 0 ];
			var options = [ { value: 0, label: '— シーンを選択 —' } ].concat( data.scenes.map( function ( s ) {
				return { value: s.id, label: s.title + ( s.status !== 'publish' ? '（' + s.status + '）' : '' ) + ' #' + s.id };
			} ) );

			var select = el( C.SelectControl, {
				label: '表示するシーン',
				value: id,
				options: options,
				onChange: function ( v ) { props.setAttributes( { sceneId: parseInt( v, 10 ) || 0 } ); }
			} );

			return el( 'div', blockProps,
				el( BE.InspectorControls, null,
					el( C.PanelBody, { title: 'シーン', initialOpen: true },
						select,
						scene ? el( C.ExternalLink, { href: scene.editUrl }, 'パララックスエディタで編集' ) : null
					)
				),
				el( C.Placeholder, {
					icon: icon,
					label: 'パララックスシーン',
					instructions: scene
						? '「' + scene.title + '」を表示します。演出はページの表示（プレビュー）で確認できます。'
						: 'Parallax Studio で作成したシーンを選択してください。'
				},
					el( 'div', { style: { width: '100%', maxWidth: '420px' } },
						select,
						el( 'div', { style: { display: 'flex', gap: '12px', flexWrap: 'wrap' } },
							scene ? el( C.Button, { variant: 'primary', href: scene.editUrl, target: '_blank' }, 'エディタで編集' ) : null,
							el( C.Button, { variant: 'secondary', href: data.newUrl, target: '_blank' }, '新しいシーンを作成' )
						)
					)
				)
			);
		},
		save: function () { return null; }
	} );
} )( window.wp );
