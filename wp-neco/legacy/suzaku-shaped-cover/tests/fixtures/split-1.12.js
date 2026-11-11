( function ( blocks, blockEditor, components, element, i18n ) {
	'use strict';

	var el = element.createElement;
	var Fragment = element.Fragment;
	var registerBlockType = blocks.registerBlockType;
	var useBlockProps = blockEditor.useBlockProps;
	var RichText = blockEditor.RichText;
	var InspectorControls = blockEditor.InspectorControls;
	var MediaUpload = blockEditor.MediaUpload;
	var MediaUploadCheck = blockEditor.MediaUploadCheck;
	var BlockControls = blockEditor.BlockControls;
	var AlignmentToolbar = blockEditor.AlignmentToolbar;
	var PanelBody = components.PanelBody;
	var Button = components.Button;
	var RangeControl = components.RangeControl;
	var SelectControl = components.SelectControl;
	var ToggleControl = components.ToggleControl;
	var TextControl = components.TextControl;
	var ColorPalette = components.ColorPalette;
	var ToolbarGroup = components.ToolbarGroup;
	var ToolbarButton = components.ToolbarButton;
	var __ = i18n.__;

	var colors = [
		{ name: __( '白', 'suzaku-shaped-cover' ), color: '#ffffff' },
		{ name: __( '生成り', 'suzaku-shaped-cover' ), color: '#f2eee8' },
		{ name: __( '濃紺', 'suzaku-shaped-cover' ), color: '#17212b' },
		{ name: __( '黒', 'suzaku-shaped-cover' ), color: '#000000' },
		{ name: __( '朱', 'suzaku-shaped-cover' ), color: '#c84332' }
	];

	function chooseImageButton( attributes, setAttributes, label ) {
		return el(
			MediaUploadCheck,
			{},
			el( MediaUpload, {
				allowedTypes: [ 'image' ],
				value: attributes.imageId,
				onSelect: function ( media ) {
					setAttributes( {
						imageUrl: media.url,
						imageId: media.id,
						imageAlt: media.alt || ''
					} );
				},
				render: function ( obj ) {
					return el( Button, { variant: 'secondary', onClick: obj.open }, label );
				}
			} )
		);
	}

	function classes( attributes ) {
		return [
			'suzaku-split-cover',
			'ssc-image-' + attributes.imageSide,
			'ssc-mobile-' + attributes.mobileOrder,
			'ssc-writing-' + attributes.writingMode,
			'ssc-top-' + attributes.topShape,
			'ssc-bottom-' + attributes.shape,
			'uses-ssc-shape-clip',
			attributes.entranceAnimation === 'fade-sides' ? 'has-side-reveal' : '',
			attributes.manualSpacing ? 'has-ssc-manual-spacing' : ''
		].filter( Boolean ).join( ' ' );
	}

	function shapeCuts( shape, direction ) {
		var data;
		if ( shape === 'wave' ) {
			data = { x: [ 0, 25, 50, 75, 100 ], cut: [ .68, .38, .58, .28, .52 ] };
		} else if ( shape === 'mountain' ) {
			data = { x: [ 0, 50, 100 ], cut: [ .2, .85, .2 ] };
		} else if ( shape === 'diagonal' ) {
			data = { x: [ 0, 100 ], cut: [ .8, .2 ] };
		} else {
			return null;
		}
		if ( direction === 'inverse' ) {
			data.cut = data.cut.slice().reverse();
		}
		return data;
	}

	function clipPoints( attributes ) {
		var top = shapeCuts( attributes.topShape, attributes.topShapeDirection );
		var bottom = shapeCuts( attributes.shape, attributes.shapeDirection );
		var points = [];
		var topHeight = attributes.topShape === 'none' ? 0 : attributes.topShapeHeight;
		var bottomHeight = attributes.shape === 'none' ? 0 : attributes.shapeHeight;

		if ( top ) {
			top.x.forEach( function ( x, index ) {
				points.push( x + '% ' + ( topHeight * ( 1 - top.cut[ index ] ) ).toFixed( 2 ) + 'px' );
			} );
		} else {
			points.push( '0% 0px', '100% 0px' );
		}
		if ( bottom ) {
			bottom.x.slice().reverse().forEach( function ( x, reverseIndex ) {
				var index = bottom.x.length - 1 - reverseIndex;
				points.push(
					x + '% calc(100% - ' + ( bottomHeight * bottom.cut[ index ] ).toFixed( 2 ) + 'px)'
				);
			} );
		} else {
			points.push( '100% 100%', '0% 100%' );
		}
		return points.join( ', ' );
	}

	function smoothBoundary( shape, direction, height, offset, reverse ) {
		var y;
		var points;
		if ( shape === 'wave' ) {
			y = direction === 'inverse'
				? [ .433, 0, .933, .317 ]
				: [ .317, .933, 0, .433 ];
			if ( reverse ) {
				return 'L 1000 ' + ( offset + height * y[ 3 ] ).toFixed( 2 ) +
					' C 653 ' + ( offset + height * y[ 2 ] ).toFixed( 2 ) +
					' 292 ' + ( offset + height * y[ 1 ] ).toFixed( 2 ) +
					' 0 ' + ( offset + height * y[ 0 ] ).toFixed( 2 );
			}
			return 'M 0 ' + ( offset + height * y[ 0 ] ).toFixed( 2 ) +
				' C 292 ' + ( offset + height * y[ 1 ] ).toFixed( 2 ) +
				' 653 ' + ( offset + height * y[ 2 ] ).toFixed( 2 ) +
				' 1000 ' + ( offset + height * y[ 3 ] ).toFixed( 2 );
		}
		if ( shape === 'mountain' ) {
			points = [ [ 0, .8 ], [ 500, .15 ], [ 1000, .8 ] ];
		} else if ( shape === 'diagonal' ) {
			points = direction === 'inverse'
				? [ [ 0, .8 ], [ 1000, .2 ] ]
				: [ [ 0, .2 ], [ 1000, .8 ] ];
		} else {
			points = [ [ 0, 0 ], [ 1000, 0 ] ];
		}
		if ( reverse ) {
			points = points.slice().reverse();
		}
		return points.map( function ( point, index ) {
			return ( index === 0 ? ( reverse ? 'L ' : 'M ' ) : 'L ' ) +
				point[ 0 ] + ' ' + ( offset + height * point[ 1 ] ).toFixed( 2 );
		} ).join( ' ' );
	}

	function smoothMask( attributes, totalHeight ) {
		var safeHeight = Math.max( totalHeight || attributes.minHeight || 560, 1 );
		var topHeight = attributes.topShape === 'none' ? 0 : attributes.topShapeHeight;
		var bottomHeight = attributes.shape === 'none' ? 0 : attributes.shapeHeight;
		var topPath = smoothBoundary(
			attributes.topShape,
			attributes.topShapeDirection,
			topHeight,
			0,
			false
		);
		var bottomPath = smoothBoundary(
			attributes.shape,
			attributes.shapeDirection,
			bottomHeight,
			safeHeight - bottomHeight,
			true
		);
		var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ' +
			safeHeight + '" preserveAspectRatio="none"><path fill="white" d="' +
			topPath + ' ' + bottomPath + ' Z"/></svg>';
		return 'url("data:image/svg+xml,' + encodeURIComponent( svg ) + '")';
	}

	function variables( attributes ) {
		return {
			'--ssc-min-height': attributes.minHeight + 'px',
			'--ssc-padding': attributes.textPadding + 'px',
			'--ssc-mobile-image-height': attributes.mobileImageHeight + 'px',
			'--ssc-background': attributes.backgroundColor,
			'--ssc-text': attributes.textColor,
			'--ssc-button': attributes.buttonColor,
			'--ssc-button-text': attributes.buttonTextColor,
			'--ssc-position': attributes.imagePosition,
			'--ssc-align': attributes.verticalAlign,
			'--ssc-text-align': attributes.textAlign,
			'--ssc-desktop-spacing': attributes.desktopSpacing + 'px',
			'--ssc-mobile-spacing': attributes.mobileSpacing + 'px',
			'--ssc-top-shape-height': ( attributes.topShape === 'none' ? 0 : attributes.topShapeHeight ) + 'px',
			'--ssc-bottom-shape-height': ( attributes.shape === 'none' ? 0 : attributes.shapeHeight ) + 'px',
			'--ssc-clip-points': clipPoints( attributes ),
			'--ssc-mask-image': smoothMask( attributes, attributes.minHeight ),
			'--ssc-animation-duration': attributes.animationDuration + 'ms',
			'--ssc-animation-distance': attributes.animationDistance + 'px'
		};
	}

	function ShapeDivider( attributes, position ) {
		var isTop = position === 'top';
		var shape = isTop ? attributes.topShape : attributes.shape;
		var direction = isTop ? attributes.topShapeDirection : attributes.shapeDirection;
		var color = isTop ? attributes.topShapeColor : attributes.shapeColor;
		var height = isTop ? attributes.topShapeHeight : attributes.shapeHeight;
		var isInverse = direction === 'inverse';
		var path;

		if ( shape === 'none' ) {
			return null;
		}
		if ( shape === 'wave' ) {
			path = isInverse
				? 'M0,0 L1440,0 L1440,62 C1120,2 760,120 0,34 Z'
				: 'M0,38 C420,112 940,-4 1440,52 L1440,120 L0,120 Z';
		} else if ( shape === 'mountain' ) {
			path = isInverse
				? 'M0,0 L1440,0 L1440,82 L720,18 L0,82 Z'
				: 'M0,86 L720,18 L1440,86 L1440,120 L0,120 Z';
		} else {
			path = isInverse
				? 'M0,0 L1440,0 L1440,82 L0,28 Z'
				: 'M0,82 L1440,28 L1440,120 L0,120 Z';
		}

		return el(
			'svg',
			{
				className: 'ssc-shape ssc-shape--' + shape + ' ssc-shape--' + position,
				viewBox: '0 0 1440 120',
				preserveAspectRatio: 'none',
				'aria-hidden': 'true',
				style: { height: height + 'px' }
			},
			el( 'path', { d: path, fill: color } )
		);
	}

	function ImagePanel( attributes, setAttributes, editor ) {
		if ( attributes.imageUrl ) {
			return el(
				'div',
				{ className: 'ssc-image-panel' },
				el( 'img', {
					className: 'ssc-image',
					src: attributes.imageUrl,
					alt: attributes.imageAlt || ''
				} ),
				editor && el(
					'div',
					{ className: 'ssc-image-action' },
					chooseImageButton(
						attributes,
						setAttributes,
						__( '画像を変更', 'suzaku-shaped-cover' )
					)
				)
			);
		}

		return el(
			'div',
			{ className: 'ssc-image-panel ssc-image-placeholder' },
			editor && chooseImageButton(
				attributes,
				setAttributes,
				__( '画像を選択', 'suzaku-shaped-cover' )
			)
		);
	}

	function TextPanel( attributes, setAttributes, editor ) {
		var heading = editor
			? el( RichText, {
				tagName: 'p',
				className: 'ssc-heading',
				value: attributes.heading,
				onChange: function ( value ) { setAttributes( { heading: value } ); },
				placeholder: __( 'メインテキストを入力…', 'suzaku-shaped-cover' )
			} )
			: el( RichText.Content, {
				tagName: 'p',
				className: 'ssc-heading',
				value: attributes.heading
			} );
		var body = editor
			? el( RichText, {
				tagName: 'p',
				className: 'ssc-body',
				value: attributes.body,
				onChange: function ( value ) { setAttributes( { body: value } ); },
				placeholder: __( '本文を入力…', 'suzaku-shaped-cover' )
			} )
			: el( RichText.Content, {
				tagName: 'p',
				className: 'ssc-body',
				value: attributes.body
			} );
		var button = attributes.buttonText
			? el(
				'a',
				{
					className: 'ssc-button',
					href: editor ? undefined : ( attributes.buttonUrl || '#' ),
					onClick: editor ? function ( event ) { event.preventDefault(); } : undefined
				},
				attributes.buttonText
			)
			: null;

		return el(
			'div',
			{ className: 'ssc-text-panel' },
			el( 'div', { className: 'ssc-copy' }, heading, body, button )
		);
	}

	function legacyClasses( attributes ) {
		return [
			'suzaku-split-cover',
			'ssc-image-' + attributes.imageSide,
			'ssc-mobile-' + attributes.mobileOrder,
			'ssc-writing-' + attributes.writingMode
		].join( ' ' );
	}

	function legacyVariables( attributes ) {
		return {
			'--ssc-min-height': attributes.minHeight + 'px',
			'--ssc-padding': attributes.textPadding + 'px',
			'--ssc-mobile-image-height': attributes.mobileImageHeight + 'px',
			'--ssc-background': attributes.backgroundColor,
			'--ssc-text': attributes.textColor,
			'--ssc-button': attributes.buttonColor,
			'--ssc-button-text': attributes.buttonTextColor,
			'--ssc-position': attributes.imagePosition,
			'--ssc-align': attributes.verticalAlign,
			'--ssc-text-align': attributes.textAlign
		};
	}

	function version12Classes( attributes ) {
		return [
			'suzaku-split-cover',
			'ssc-image-' + attributes.imageSide,
			'ssc-mobile-' + attributes.mobileOrder,
			'ssc-writing-' + attributes.writingMode,
			'ssc-top-' + attributes.topShape,
			'ssc-bottom-' + attributes.shape,
			attributes.manualSpacing ? 'has-ssc-manual-spacing' : ''
		].filter( Boolean ).join( ' ' );
	}

	function version13Classes( attributes ) {
		return [
			'suzaku-split-cover',
			'ssc-image-' + attributes.imageSide,
			'ssc-mobile-' + attributes.mobileOrder,
			'ssc-writing-' + attributes.writingMode,
			'ssc-top-' + attributes.topShape,
			'ssc-bottom-' + attributes.shape,
			'uses-ssc-shape-clip',
			attributes.manualSpacing ? 'has-ssc-manual-spacing' : ''
		].filter( Boolean ).join( ' ' );
	}

	function version12Variables( attributes ) {
		var variables = legacyVariables( attributes );
		variables['--ssc-desktop-spacing'] = attributes.desktopSpacing + 'px';
		variables['--ssc-mobile-spacing'] = attributes.mobileSpacing + 'px';
		return variables;
	}

	function version13Variables( attributes ) {
		var variables = version12Variables( attributes );
		variables['--ssc-top-shape-height'] =
			( attributes.topShape === 'none' ? 0 : attributes.topShapeHeight ) + 'px';
		variables['--ssc-bottom-shape-height'] =
			( attributes.shape === 'none' ? 0 : attributes.shapeHeight ) + 'px';
		variables['--ssc-clip-points'] = clipPoints( attributes );
		return variables;
	}

	function LegacyTextPanel( attributes ) {
		return el(
			'div',
			{ className: 'ssc-text-panel' },
			el(
				'div',
				{ className: 'ssc-copy' },
				el( RichText.Content, {
					tagName: 'h2',
					className: 'ssc-heading',
					value: attributes.heading
				} ),
				el( RichText.Content, {
					tagName: 'div',
					className: 'ssc-body',
					value: attributes.body
				} ),
				attributes.buttonText
					? el(
						'a',
						{
							className: 'ssc-button',
							href: attributes.buttonUrl || '#'
						},
						attributes.buttonText
					)
					: null
			)
		);
	}

	function Version12TextPanel( attributes ) {
		return el(
			'div',
			{ className: 'ssc-text-panel' },
			el(
				'div',
				{ className: 'ssc-copy' },
				el( RichText.Content, {
					tagName: 'p',
					className: 'ssc-heading',
					value: attributes.heading
				} ),
				el( RichText.Content, {
					tagName: 'div',
					className: 'ssc-body',
					value: attributes.body
				} ),
				attributes.buttonText
					? el(
						'a',
						{ className: 'ssc-button', href: attributes.buttonUrl || '#' },
						attributes.buttonText
					)
					: null
			)
		);
	}

	function legacySave( props ) {
		var a = props.attributes;
		var blockProps = useBlockProps.save( {
			className: legacyClasses( a ),
			style: legacyVariables( a )
		} );

		return el(
			'section',
			blockProps,
			ImagePanel( a, null, false ),
			LegacyTextPanel( a )
		);
	}

	function version12Save( props ) {
		var a = props.attributes;
		var blockProps = useBlockProps.save( {
			className: version12Classes( a ),
			style: version12Variables( a )
		} );

		return el(
			'section',
			blockProps,
			ShapeDivider( a, 'top' ),
			ImagePanel( a, null, false ),
			Version12TextPanel( a ),
			ShapeDivider( a, 'bottom' )
		);
	}

	function version13Save( props ) {
		var a = props.attributes;
		var blockProps = useBlockProps.save( {
			className: version13Classes( a ),
			style: version13Variables( a ),
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight
		} );

		return el(
			'section',
			blockProps,
			ShapeDivider( a, 'top' ),
			ImagePanel( a, null, false ),
			Version12TextPanel( a ),
			ShapeDivider( a, 'bottom' )
		);
	}

	function version14Save( props ) {
		var a = props.attributes;
		var blockProps = useBlockProps.save( {
			className: classes( a ),
			style: variables( a ),
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight
		} );

		return el(
			'section',
			blockProps,
			ShapeDivider( a, 'top' ),
			ImagePanel( a, null, false ),
			Version12TextPanel( a ),
			ShapeDivider( a, 'bottom' )
		);
	}

	function version15Save( props ) {
		var a = props.attributes;
		var blockProps = useBlockProps.save( {
			className: classes( a ),
			style: variables( a ),
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
			'data-animation-timing': a.animationTiming
		} );

		return el(
			'section',
			blockProps,
			ShapeDivider( a, 'top' ),
			ImagePanel( a, null, false ),
			Version12TextPanel( a ),
			ShapeDivider( a, 'bottom' )
		);
	}

	registerBlockType( 'suzaku/split-cover', {
		edit: function ( props ) {
			var a = props.attributes;
			var set = props.setAttributes;
			var blockProps = useBlockProps( {
				className: classes( a ) + ' is-editor-preview',
				style: variables( a ),
				'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
				'data-desktop-spacing': a.desktopSpacing,
				'data-mobile-spacing': a.mobileSpacing,
				'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
				'data-animation-timing': a.animationTiming
			} );

			return el(
				Fragment,
				{},
				el(
					BlockControls,
					{},
					el( AlignmentToolbar, {
						value: a.textAlign,
						onChange: function ( value ) { set( { textAlign: value || 'left' } ); }
					} ),
					el(
						ToolbarGroup,
						{},
						el( ToolbarButton, {
							icon: 'image-flip-horizontal',
							label: __( '画像と文章を入れ替え', 'suzaku-shaped-cover' ),
							onClick: function () {
								set( { imageSide: a.imageSide === 'left' ? 'right' : 'left' } );
							}
						} )
					)
				),
				el(
					InspectorControls,
					{},
					el(
						PanelBody,
						{ title: __( '画像', 'suzaku-shaped-cover' ), initialOpen: true },
						chooseImageButton(
							a,
							set,
							a.imageUrl
								? __( '画像を変更', 'suzaku-shaped-cover' )
								: __( '画像を選択', 'suzaku-shaped-cover' )
						),
						a.imageUrl && el(
							Button,
							{
								isDestructive: true,
								variant: 'link',
								onClick: function () { set( { imageUrl: '', imageId: 0, imageAlt: '' } ); }
							},
							__( '画像を削除', 'suzaku-shaped-cover' )
						),
						el( TextControl, {
							label: __( '表示位置（例: 50% 50%）', 'suzaku-shaped-cover' ),
							value: a.imagePosition,
							onChange: function ( value ) { set( { imagePosition: value } ); }
						} ),
						a.imageUrl && el( TextControl, {
							label: __( '代替テキスト', 'suzaku-shaped-cover' ),
							value: a.imageAlt,
							onChange: function ( value ) { set( { imageAlt: value } ); }
						} ),
						el( SelectControl, {
							label: __( 'PCでの画像位置', 'suzaku-shaped-cover' ),
							value: a.imageSide,
							options: [
								{ label: __( '左', 'suzaku-shaped-cover' ), value: 'left' },
								{ label: __( '右', 'suzaku-shaped-cover' ), value: 'right' }
							],
							onChange: function ( value ) { set( { imageSide: value } ); }
						} )
					),
					el(
						PanelBody,
						{ title: __( '文字', 'suzaku-shaped-cover' ), initialOpen: false },
						el( SelectControl, {
							label: __( '文字方向', 'suzaku-shaped-cover' ),
							value: a.writingMode,
							options: [
								{ label: __( '横書き', 'suzaku-shaped-cover' ), value: 'horizontal-tb' },
								{ label: __( '縦書き（右から左）', 'suzaku-shaped-cover' ), value: 'vertical-rl' },
								{ label: __( '縦書き（左から右）', 'suzaku-shaped-cover' ), value: 'vertical-lr' }
							],
							onChange: function ( value ) { set( { writingMode: value } ); }
						} ),
						el( SelectControl, {
							label: __( '上下位置', 'suzaku-shaped-cover' ),
							value: a.verticalAlign,
							options: [
								{ label: __( '上', 'suzaku-shaped-cover' ), value: 'flex-start' },
								{ label: __( '中央', 'suzaku-shaped-cover' ), value: 'center' },
								{ label: __( '下', 'suzaku-shaped-cover' ), value: 'flex-end' }
							],
							onChange: function ( value ) { set( { verticalAlign: value } ); }
						} ),
						el( TextControl, {
							label: __( 'ボタン文字', 'suzaku-shaped-cover' ),
							value: a.buttonText,
							onChange: function ( value ) { set( { buttonText: value } ); }
						} ),
						el( TextControl, {
							label: __( 'ボタンURL', 'suzaku-shaped-cover' ),
							type: 'url',
							value: a.buttonUrl,
							onChange: function ( value ) { set( { buttonUrl: value } ); }
						} )
					),
					el(
						PanelBody,
						{ title: __( '色', 'suzaku-shaped-cover' ), initialOpen: false },
						el( 'p', {}, __( '文章側の背景色', 'suzaku-shaped-cover' ) ),
						el( ColorPalette, {
							colors: colors,
							value: a.backgroundColor,
							onChange: function ( value ) { set( { backgroundColor: value || '#f2eee8' } ); }
						} ),
						el( 'p', {}, __( '文字色', 'suzaku-shaped-cover' ) ),
						el( ColorPalette, {
							colors: colors,
							value: a.textColor,
							onChange: function ( value ) { set( { textColor: value || '#17212b' } ); }
						} ),
						el( 'p', {}, __( 'ボタン色', 'suzaku-shaped-cover' ) ),
						el( ColorPalette, {
							colors: colors,
							value: a.buttonColor,
							onChange: function ( value ) { set( { buttonColor: value || '#17212b' } ); }
						} ),
						el( 'p', {}, __( 'ボタン文字色', 'suzaku-shaped-cover' ) ),
						el( ColorPalette, {
							colors: colors,
							value: a.buttonTextColor,
							onChange: function ( value ) { set( { buttonTextColor: value || '#ffffff' } ); }
						} )
					),
					el(
						PanelBody,
						{ title: __( '形状と連結', 'suzaku-shaped-cover' ), initialOpen: false },
						el( SelectControl, {
							label: __( '上端の形', 'suzaku-shaped-cover' ),
							value: a.topShape,
							options: [
								{ label: __( '四角', 'suzaku-shaped-cover' ), value: 'none' },
								{ label: __( '波型', 'suzaku-shaped-cover' ), value: 'wave' },
								{ label: __( '山型', 'suzaku-shaped-cover' ), value: 'mountain' },
								{ label: __( '斜め直線', 'suzaku-shaped-cover' ), value: 'diagonal' }
							],
							onChange: function ( value ) { set( { topShape: value } ); }
						} ),
						a.topShape !== 'none' && el( SelectControl, {
							label: __( '上端の向き', 'suzaku-shaped-cover' ),
							value: a.topShapeDirection,
							options: [
								{ label: __( '通常', 'suzaku-shaped-cover' ), value: 'normal' },
								{ label: __( '逆向き', 'suzaku-shaped-cover' ), value: 'inverse' }
							],
							onChange: function ( value ) { set( { topShapeDirection: value } ); }
						} ),
						a.topShape !== 'none' && el( RangeControl, {
							label: __( '上端の高さ', 'suzaku-shaped-cover' ),
							value: a.topShapeHeight,
							min: 24, max: 180,
							onChange: function ( value ) { set( { topShapeHeight: value } ); }
						} ),
						el( SelectControl, {
							label: __( '下端の形', 'suzaku-shaped-cover' ),
							value: a.shape,
							options: [
								{ label: __( '四角', 'suzaku-shaped-cover' ), value: 'none' },
								{ label: __( '波型', 'suzaku-shaped-cover' ), value: 'wave' },
								{ label: __( '山型', 'suzaku-shaped-cover' ), value: 'mountain' },
								{ label: __( '斜め直線', 'suzaku-shaped-cover' ), value: 'diagonal' }
							],
							onChange: function ( value ) { set( { shape: value } ); }
						} ),
						a.shape !== 'none' && el( SelectControl, {
							label: __( '下端の向き', 'suzaku-shaped-cover' ),
							value: a.shapeDirection,
							options: [
								{ label: __( '通常', 'suzaku-shaped-cover' ), value: 'normal' },
								{ label: __( '逆向き', 'suzaku-shaped-cover' ), value: 'inverse' }
							],
							onChange: function ( value ) { set( { shapeDirection: value } ); }
						} ),
						a.shape !== 'none' && el( RangeControl, {
							label: __( '下端の高さ', 'suzaku-shaped-cover' ),
							value: a.shapeHeight,
							min: 24, max: 180,
							onChange: function ( value ) { set( { shapeHeight: value } ); }
						} ),
						el( ToggleControl, {
							label: __( '前のブロックとの間隔を手動調整', 'suzaku-shaped-cover' ),
							checked: a.manualSpacing,
							onChange: function ( value ) { set( { manualSpacing: value } ); }
						} ),
						a.manualSpacing && el( RangeControl, {
							label: __( 'PCでの間隔（マイナスで重ねる）', 'suzaku-shaped-cover' ),
							value: a.desktopSpacing,
							min: -240, max: 160, step: 4,
							onChange: function ( value ) { set( { desktopSpacing: value } ); }
						} ),
						a.manualSpacing && el( RangeControl, {
							label: __( 'スマホでの間隔（マイナスで重ねる）', 'suzaku-shaped-cover' ),
							value: a.mobileSpacing,
							min: -240, max: 160, step: 4,
							onChange: function ( value ) { set( { mobileSpacing: value } ); }
						} )
					),
					el(
						PanelBody,
						{ title: __( 'サイズとスマホ表示', 'suzaku-shaped-cover' ), initialOpen: false },
						el( RangeControl, {
							label: __( 'PC最小高さ', 'suzaku-shaped-cover' ),
							value: a.minHeight,
							min: 320, max: 1000, step: 10,
							onChange: function ( value ) { set( { minHeight: value } ); }
						} ),
						el( RangeControl, {
							label: __( '文章内側の余白', 'suzaku-shaped-cover' ),
							value: a.textPadding,
							min: 16, max: 160, step: 4,
							onChange: function ( value ) { set( { textPadding: value } ); }
						} ),
						el( SelectControl, {
							label: __( 'スマホでの順序', 'suzaku-shaped-cover' ),
							value: a.mobileOrder,
							options: [
								{ label: __( '画像→文章', 'suzaku-shaped-cover' ), value: 'image-first' },
								{ label: __( '文章→画像', 'suzaku-shaped-cover' ), value: 'text-first' }
							],
							onChange: function ( value ) { set( { mobileOrder: value } ); }
						} ),
						el( RangeControl, {
							label: __( 'スマホの画像高さ', 'suzaku-shaped-cover' ),
							value: a.mobileImageHeight,
							min: 160, max: 700, step: 10,
							onChange: function ( value ) { set( { mobileImageHeight: value } ); }
						} )
					),
					el(
						PanelBody,
						{ title: __( '登場アニメーション', 'suzaku-shaped-cover' ), initialOpen: false },
						el( SelectControl, {
							label: __( 'アニメーション', 'suzaku-shaped-cover' ),
							value: a.entranceAnimation,
							options: [
								{ label: __( 'なし', 'suzaku-shaped-cover' ), value: 'none' },
								{ label: __( '画像と文字を左右からフェードイン', 'suzaku-shaped-cover' ), value: 'fade-sides' }
							],
							onChange: function ( value ) { set( { entranceAnimation: value } ); }
						} ),
						a.entranceAnimation === 'fade-sides' && el( RangeControl, {
							label: __( '開始の遅さ（大きいほど遅い）', 'suzaku-shaped-cover' ),
							value: a.animationTiming,
							min: 0, max: 100, step: 1,
							onChange: function ( value ) { set( { animationTiming: value } ); }
						} ),
						a.entranceAnimation === 'fade-sides' && el( RangeControl, {
							label: __( '移動距離', 'suzaku-shaped-cover' ),
							value: a.animationDistance,
							min: 16, max: 160, step: 4,
							onChange: function ( value ) { set( { animationDistance: value } ); }
						} ),
						a.entranceAnimation === 'fade-sides' && el( RangeControl, {
							label: __( '時間（ミリ秒）', 'suzaku-shaped-cover' ),
							value: a.animationDuration,
							min: 300, max: 2000, step: 50,
							onChange: function ( value ) { set( { animationDuration: value } ); }
						} )
					)
				),
				el(
					'section',
					blockProps,
					ShapeDivider( a, 'top' ),
					ImagePanel( a, set, true ),
					TextPanel( a, set, true ),
					ShapeDivider( a, 'bottom' )
				)
			);
		},

		save: function ( props ) {
			var a = props.attributes;
			var blockProps = useBlockProps.save( {
				className: classes( a ),
				style: variables( a ),
				'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
				'data-desktop-spacing': a.desktopSpacing,
				'data-mobile-spacing': a.mobileSpacing,
				'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
				'data-animation-timing': a.animationTiming
			} );

			return el(
				'section',
				blockProps,
				ShapeDivider( a, 'top' ),
				ImagePanel( a, null, false ),
				TextPanel( a, null, false ),
				ShapeDivider( a, 'bottom' )
			);
		},

		deprecated: [
			{
				save: version15Save
			},
			{
				save: version14Save
			},
			{
				save: version13Save
			},
			{
				save: version12Save
			},
			{
				save: legacySave
			}
		]
	} );
} )( window.wp.blocks, window.wp.blockEditor, window.wp.components, window.wp.element, window.wp.i18n );
