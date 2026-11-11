(function (blocks, blockEditor, components, element, i18n) {
	'use strict';

	var el = element.createElement;
	var Fragment = element.Fragment;
	var registerBlockType = blocks.registerBlockType;
	var useBlockProps = blockEditor.useBlockProps;
	var RichText = blockEditor.RichText;
	var InspectorControls = window.SuzakuEditor.Inspector;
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
	var ColorPalette = window.SuzakuEditor.CompactColorPalette;
	var ToolbarGroup = components.ToolbarGroup;
	var ToolbarButton = components.ToolbarButton;
	var __ = i18n.__;

	var colors = [
		{ name: __('黒', 'suzaku-shaped-cover'), color: '#000000' },
		{ name: __('濃紺', 'suzaku-shaped-cover'), color: '#101820' },
		{ name: __('白', 'suzaku-shaped-cover'), color: '#ffffff' },
		{ name: __('薄灰', 'suzaku-shaped-cover'), color: '#f5f5f5' },
		{ name: __('朱', 'suzaku-shaped-cover'), color: '#c84332' },
	];

	function mediaButton(label, value, onSelect, allowedTypes) {
		return el(
			MediaUploadCheck,
			{},
			el(MediaUpload, {
				onSelect: onSelect,
				allowedTypes: allowedTypes,
				value: value,
				render: function (obj) {
					return el(Button, { variant: 'secondary', onClick: obj.open }, label);
				},
			}),
		);
	}

	function removeButton(label, onClick) {
		return el(Button, { isDestructive: true, variant: 'link', onClick: onClick }, label);
	}

	function ShapeDivider(attributes, position) {
		var isTop = position === 'top';
		var shape = isTop ? attributes.topShape : attributes.shape;
		var direction = isTop ? attributes.topShapeDirection : attributes.shapeDirection;
		var color = isTop ? attributes.topShapeColor : attributes.shapeColor;
		var height = isTop ? attributes.topShapeHeight : attributes.shapeHeight;

		if (shape === 'none') {
			return null;
		}

		var isInverse = direction === 'inverse';
		var path;
		if (shape === 'wave') {
			path = isInverse
				? 'M0,0 L1440,0 L1440,62 C1120,2 760,120 0,34 Z'
				: 'M0,38 C420,112 940,-4 1440,52 L1440,120 L0,120 Z';
		} else if (shape === 'mountain') {
			path = isInverse ? 'M0,0 L1440,0 L1440,82 L720,18 L0,82 Z' : 'M0,86 L720,18 L1440,86 L1440,120 L0,120 Z';
		} else {
			path = isInverse ? 'M0,0 L1440,0 L1440,82 L0,28 Z' : 'M0,82 L1440,28 L1440,120 L0,120 Z';
		}

		return el(
			'svg',
			{
				className: 'sbx-shape sbx-shape--' + shape + ' sbx-shape--' + position,
				viewBox: '0 0 1440 120',
				preserveAspectRatio: 'none',
				'aria-hidden': 'true',
				style: { height: height + 'px' },
			},
			el('path', { d: path, fill: color }),
		);
	}

	function Background(attributes, editor) {
		editor = editor || attributes.editor;
		if (!attributes.backgroundUrl) {
			return editor ? el('div', { className: 'sbx-background sbx-background--placeholder' }) : null;
		}
		if (attributes.backgroundType === 'video') {
			return el('video', {
				className: 'sbx-background',
				src: attributes.backgroundUrl,
				poster: attributes.videoPosterUrl || undefined,
				autoPlay: !editor,
				muted: true,
				loop: true,
				playsInline: true,
				preload: 'metadata',
				'aria-hidden': 'true',
			});
		}
		return el('img', {
			className: 'sbx-background',
			src: attributes.backgroundUrl,
			alt: '',
			'aria-hidden': 'true',
		});
	}

	function Foreground(attributes, setAttributes, editor) {
		if (attributes.foregroundUrl) {
			return el(
				'div',
				{ className: 'sbx-foreground-wrap' },
				el('img', {
					className: 'sbx-foreground',
					src: attributes.foregroundUrl,
					alt: attributes.foregroundAlt || '',
				}),
				editor &&
					el(
						'div',
						{ className: 'sbx-media-actions' },
						mediaButton(
							__('写真を変更', 'suzaku-shaped-cover'),
							attributes.foregroundId,
							function (media) {
								setAttributes({
									foregroundUrl: media.url,
									foregroundId: media.id,
									foregroundAlt: media.alt || '',
								});
							},
							['image'],
						),
					),
			);
		}
		if (!editor) {
			return null;
		}
		return el(
			'div',
			{ className: 'sbx-foreground-placeholder' },
			mediaButton(
				__('前景の写真を選択', 'suzaku-shaped-cover'),
				0,
				function (media) {
					setAttributes({
						foregroundUrl: media.url,
						foregroundId: media.id,
						foregroundAlt: media.alt || '',
					});
				},
				['image'],
			),
		);
	}

	function Content(attributes, setAttributes, editor) {
		var heading = editor
			? el(RichText, {
					tagName: 'p',
					className: 'sbx-heading',
					value: attributes.heading,
					onChange: function (value) {
						setAttributes({ heading: value });
					},
					placeholder: __('メインテキストを入力…', 'suzaku-shaped-cover'),
				})
			: el(RichText.Content, {
					tagName: 'p',
					className: 'sbx-heading',
					value: attributes.heading,
				});
		var body = editor
			? el(RichText, {
					tagName: 'p',
					className: 'sbx-body',
					value: attributes.body,
					onChange: function (value) {
						setAttributes({ body: value });
					},
					placeholder: __('本文を入力…', 'suzaku-shaped-cover'),
				})
			: el(RichText.Content, {
					tagName: 'p',
					className: 'sbx-body',
					value: attributes.body,
				});
		var button = attributes.buttonText
			? el(
					'a',
					{
						className: 'sbx-button',
						href: editor ? undefined : attributes.buttonUrl || '#',
						onClick: editor
							? function (event) {
									event.preventDefault();
								}
							: undefined,
					},
					attributes.buttonText,
				)
			: null;

		return el('div', { className: 'sbx-copy' }, heading, body, button);
	}

	function shapeCuts(shape, direction) {
		var data;
		if (shape === 'wave') {
			data = { x: [0, 25, 50, 75, 100], cut: [0.68, 0.38, 0.58, 0.28, 0.52] };
		} else if (shape === 'mountain') {
			data = { x: [0, 50, 100], cut: [0.2, 0.85, 0.2] };
		} else if (shape === 'diagonal') {
			data = { x: [0, 100], cut: [0.8, 0.2] };
		} else {
			return null;
		}
		if (direction === 'inverse') {
			data.cut = data.cut.slice().reverse();
		}
		return data;
	}

	function clipPoints(attributes) {
		var top = shapeCuts(attributes.topShape, attributes.topShapeDirection);
		var bottom = shapeCuts(attributes.shape, attributes.shapeDirection);
		var points = [];
		var topHeight = attributes.topShape === 'none' ? 0 : attributes.topShapeHeight;
		var bottomHeight = attributes.shape === 'none' ? 0 : attributes.shapeHeight;

		if (top) {
			top.x.forEach(function (x, index) {
				points.push(x + '% ' + (topHeight * (1 - top.cut[index])).toFixed(2) + 'px');
			});
		} else {
			points.push('0% 0px', '100% 0px');
		}

		if (bottom) {
			bottom.x
				.slice()
				.reverse()
				.forEach(function (x, reverseIndex) {
					var index = bottom.x.length - 1 - reverseIndex;
					points.push(x + '% calc(100% - ' + (bottomHeight * bottom.cut[index]).toFixed(2) + 'px)');
				});
		} else {
			points.push('100% 100%', '0% 100%');
		}
		return points.join(', ');
	}

	function smoothBoundary(shape, direction, height, offset, reverse) {
		var y;
		var points;
		if (shape === 'wave') {
			y = direction === 'inverse' ? [0.433, 0, 0.933, 0.317] : [0.317, 0.933, 0, 0.433];
			if (reverse) {
				return (
					'L 1000 ' +
					(offset + height * y[3]).toFixed(2) +
					' C 653 ' +
					(offset + height * y[2]).toFixed(2) +
					' 292 ' +
					(offset + height * y[1]).toFixed(2) +
					' 0 ' +
					(offset + height * y[0]).toFixed(2)
				);
			}
			return (
				'M 0 ' +
				(offset + height * y[0]).toFixed(2) +
				' C 292 ' +
				(offset + height * y[1]).toFixed(2) +
				' 653 ' +
				(offset + height * y[2]).toFixed(2) +
				' 1000 ' +
				(offset + height * y[3]).toFixed(2)
			);
		}

		if (shape === 'mountain') {
			points = [
				[0, 0.8],
				[500, 0.15],
				[1000, 0.8],
			];
		} else if (shape === 'diagonal') {
			points =
				direction === 'inverse'
					? [
							[0, 0.8],
							[1000, 0.2],
						]
					: [
							[0, 0.2],
							[1000, 0.8],
						];
		} else {
			points = [
				[0, 0],
				[1000, 0],
			];
		}
		if (reverse) {
			points = points.slice().reverse();
		}
		return points
			.map(function (point, index) {
				return (
					(index === 0 ? (reverse ? 'L ' : 'M ') : 'L ') + point[0] + ' ' + (offset + height * point[1]).toFixed(2)
				);
			})
			.join(' ');
	}

	function smoothMask(attributes, totalHeight) {
		var safeHeight = Math.max(totalHeight || attributes.minHeight || 560, 1);
		var topHeight = attributes.topShape === 'none' ? 0 : attributes.topShapeHeight;
		var bottomHeight = attributes.shape === 'none' ? 0 : attributes.shapeHeight;
		var topPath = smoothBoundary(attributes.topShape, attributes.topShapeDirection, topHeight, 0, false);
		var bottomPath = smoothBoundary(
			attributes.shape,
			attributes.shapeDirection,
			bottomHeight,
			safeHeight - bottomHeight,
			true,
		);
		var svg =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ' +
			safeHeight +
			'" preserveAspectRatio="none"><path fill="white" d="' +
			topPath +
			' ' +
			bottomPath +
			' Z"/></svg>';
		return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
	}

	function blockVariables(attributes) {
		var backgroundImage = attributes.backgroundUrl
			? 'url("' + String(attributes.backgroundUrl).replace(/"/g, '%22') + '")'
			: 'none';
		return {
			'--sbx-min-height': attributes.minHeight + 'px',
			'--sbx-mobile-min-height': attributes.mobileMinHeight ? attributes.mobileMinHeight + 'px' : 'auto',
			'--sbx-content-width': attributes.contentWidth + 'px',
			'--sbx-gap': attributes.columnGap + 'px',
			'--sbx-media-width': attributes.mediaWidth + '%',
			'--sbx-overlay': attributes.overlayColor,
			'--sbx-overlay-opacity': attributes.overlayOpacity / 100,
			'--sbx-base-blur': attributes.backgroundBlur + 'px',
			'--sbx-scroll-blur': attributes.scrollBlur + 'px',
			'--sbx-dynamic-blur': '0px',
			'--sbx-bg-scale': '1.02',
			'--sbx-copy-opacity': attributes.scrollReveal ? '.06' : '1',
			'--sbx-copy-offset': attributes.scrollReveal ? '38px' : '0px',
			'--sbx-object-position': attributes.backgroundPosition,
			'--sbx-radius': attributes.foregroundRadius + 'px',
			'--sbx-vertical-align': attributes.verticalAlign,
			'--sbx-text-align': attributes.textAlign,
			'--sbx-mobile-text-align': attributes.mobileTextAlign,
			'--sbx-desktop-spacing': attributes.desktopSpacing + 'px',
			'--sbx-mobile-spacing': attributes.mobileSpacing + 'px',
			'--sbx-top-shape-height': (attributes.topShape === 'none' ? 0 : attributes.topShapeHeight) + 'px',
			'--sbx-bottom-shape-height': (attributes.shape === 'none' ? 0 : attributes.shapeHeight) + 'px',
			'--sbx-clip-points': clipPoints(attributes),
			'--sbx-mask-image': smoothMask(attributes, attributes.minHeight),
			'--sbx-animation-duration': attributes.animationDuration + 'ms',
			'--sbx-animation-distance': attributes.animationDistance + 'px',
			'--sbx-fixed-background-image': backgroundImage,
			'--sbx-button-color': attributes.buttonColor,
			'--sbx-button-text-color': attributes.buttonTextColor,
		};
	}

	function blockClasses(attributes) {
		return [
			'sbx-cover',
			'sbx-image-' + attributes.imageSide,
			'sbx-mobile-' + attributes.mobileOrder,
			'sbx-writing-' + attributes.writingMode,
			'sbx-top-' + attributes.topShape,
			'sbx-bottom-' + attributes.shape,
			'uses-sbx-shape-clip',
			attributes.fixedBackgroundAll && attributes.backgroundType === 'image' ? 'has-fixed-background-all' : '',
			attributes.fixedBackgroundDesktop && attributes.backgroundType === 'image' ? 'has-fixed-background-desktop' : '',
			attributes.entranceAnimation === 'fade-sides' ? 'has-side-reveal' : '',
			attributes.manualSpacing ? 'has-sbx-manual-spacing' : '',
			attributes.foregroundShadow ? 'has-foreground-shadow' : '',
			attributes.scrollReveal ? 'has-scroll-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function legacyBlockClasses(attributes) {
		return [
			'sbx-cover',
			'sbx-image-' + attributes.imageSide,
			'sbx-mobile-' + attributes.mobileOrder,
			attributes.foregroundShadow ? 'has-foreground-shadow' : '',
			attributes.scrollReveal ? 'has-scroll-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function version11BlockClasses(attributes) {
		return [
			'sbx-cover',
			'sbx-image-' + attributes.imageSide,
			'sbx-mobile-' + attributes.mobileOrder,
			'sbx-writing-' + attributes.writingMode,
			'sbx-top-' + attributes.topShape,
			'sbx-bottom-' + attributes.shape,
			attributes.foregroundShadow ? 'has-foreground-shadow' : '',
			attributes.scrollReveal ? 'has-scroll-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function version12BlockClasses(attributes) {
		return [
			'sbx-cover',
			'sbx-image-' + attributes.imageSide,
			'sbx-mobile-' + attributes.mobileOrder,
			'sbx-writing-' + attributes.writingMode,
			'sbx-top-' + attributes.topShape,
			'sbx-bottom-' + attributes.shape,
			attributes.manualSpacing ? 'has-sbx-manual-spacing' : '',
			attributes.foregroundShadow ? 'has-foreground-shadow' : '',
			attributes.scrollReveal ? 'has-scroll-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function version13BlockClasses(attributes) {
		return [
			'sbx-cover',
			'sbx-image-' + attributes.imageSide,
			'sbx-mobile-' + attributes.mobileOrder,
			'sbx-writing-' + attributes.writingMode,
			'sbx-top-' + attributes.topShape,
			'sbx-bottom-' + attributes.shape,
			'uses-sbx-shape-clip',
			attributes.manualSpacing ? 'has-sbx-manual-spacing' : '',
			attributes.foregroundShadow ? 'has-foreground-shadow' : '',
			attributes.scrollReveal ? 'has-scroll-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function version14BlockClasses(attributes) {
		return [
			'sbx-cover',
			'sbx-image-' + attributes.imageSide,
			'sbx-mobile-' + attributes.mobileOrder,
			'sbx-writing-' + attributes.writingMode,
			'sbx-top-' + attributes.topShape,
			'sbx-bottom-' + attributes.shape,
			'uses-sbx-shape-clip',
			attributes.entranceAnimation === 'fade-sides' ? 'has-side-reveal' : '',
			attributes.manualSpacing ? 'has-sbx-manual-spacing' : '',
			attributes.foregroundShadow ? 'has-foreground-shadow' : '',
			attributes.scrollReveal ? 'has-scroll-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function version12BlockVariables(attributes) {
		var variables = legacyBlockVariables(attributes);
		variables['--sbx-desktop-spacing'] = attributes.desktopSpacing + 'px';
		variables['--sbx-mobile-spacing'] = attributes.mobileSpacing + 'px';
		return variables;
	}

	function version13BlockVariables(attributes) {
		var variables = version12BlockVariables(attributes);
		variables['--sbx-top-shape-height'] = (attributes.topShape === 'none' ? 0 : attributes.topShapeHeight) + 'px';
		variables['--sbx-bottom-shape-height'] = (attributes.shape === 'none' ? 0 : attributes.shapeHeight) + 'px';
		variables['--sbx-clip-points'] = clipPoints(attributes);
		return variables;
	}

	function version14BlockVariables(attributes) {
		var variables = version13BlockVariables(attributes);
		variables['--sbx-mask-image'] = smoothMask(attributes, attributes.minHeight);
		variables['--sbx-animation-duration'] = attributes.animationDuration + 'ms';
		variables['--sbx-animation-distance'] = attributes.animationDistance + 'px';
		return variables;
	}

	function legacyBlockVariables(attributes) {
		return {
			'--sbx-min-height': attributes.minHeight + 'px',
			'--sbx-mobile-min-height': attributes.mobileMinHeight ? attributes.mobileMinHeight + 'px' : 'auto',
			'--sbx-content-width': attributes.contentWidth + 'px',
			'--sbx-gap': attributes.columnGap + 'px',
			'--sbx-media-width': attributes.mediaWidth + '%',
			'--sbx-overlay': attributes.overlayColor,
			'--sbx-overlay-opacity': attributes.overlayOpacity / 100,
			'--sbx-base-blur': attributes.backgroundBlur + 'px',
			'--sbx-scroll-blur': attributes.scrollBlur + 'px',
			'--sbx-dynamic-blur': '0px',
			'--sbx-bg-scale': '1.02',
			'--sbx-copy-opacity': attributes.scrollReveal ? '.06' : '1',
			'--sbx-copy-offset': attributes.scrollReveal ? '38px' : '0px',
			'--sbx-object-position': attributes.backgroundPosition,
			'--sbx-radius': attributes.foregroundRadius + 'px',
			'--sbx-vertical-align': attributes.verticalAlign,
			'--sbx-text-align': attributes.textAlign,
			'--sbx-mobile-text-align': attributes.mobileTextAlign,
		};
	}

	function LegacyContentH2(attributes) {
		return el(
			'div',
			{ className: 'sbx-copy' },
			el(RichText.Content, {
				tagName: 'h2',
				className: 'sbx-heading',
				value: attributes.heading,
			}),
			el(RichText.Content, {
				tagName: 'div',
				className: 'sbx-body',
				value: attributes.body,
			}),
			attributes.buttonText
				? el(
						'a',
						{
							className: 'sbx-button',
							href: attributes.buttonUrl || '#',
						},
						attributes.buttonText,
					)
				: null,
		);
	}

	function Version12Content(attributes) {
		return el(
			'div',
			{ className: 'sbx-copy' },
			el(RichText.Content, {
				tagName: 'p',
				className: 'sbx-heading',
				value: attributes.heading,
			}),
			el(RichText.Content, {
				tagName: 'div',
				className: 'sbx-body',
				value: attributes.body,
			}),
			attributes.buttonText
				? el('a', { className: 'sbx-button', href: attributes.buttonUrl || '#' }, attributes.buttonText)
				: null,
		);
	}

	function LegacyShapeDivider(attributes) {
		if (attributes.shape === 'none') {
			return null;
		}

		var isInverse = attributes.shapeDirection === 'inverse';
		var path;
		if (attributes.shape === 'wave') {
			path = isInverse
				? 'M0,0 L1440,0 L1440,62 C1120,2 760,120 0,34 Z'
				: 'M0,38 C420,112 940,-4 1440,52 L1440,120 L0,120 Z';
		} else {
			path = isInverse ? 'M0,0 L1440,0 L1440,82 L720,18 L0,82 Z' : 'M0,86 L720,18 L1440,86 L1440,120 L0,120 Z';
		}

		return el(
			'svg',
			{
				className: 'sbx-shape sbx-shape--' + attributes.shape,
				viewBox: '0 0 1440 120',
				preserveAspectRatio: 'none',
				'aria-hidden': 'true',
				style: { height: attributes.shapeHeight + 'px' },
			},
			el('path', { d: path, fill: attributes.shapeColor }),
		);
	}

	function legacySave(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: legacyBlockClasses(a),
			style: legacyBlockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
		});

		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, LegacyContentH2(a)),
			),
			LegacyShapeDivider(a),
		);
	}

	function version11Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: version11BlockClasses(a),
			style: legacyBlockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
		});

		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			ShapeDivider(a, 'top'),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, LegacyContentH2(a)),
			),
			ShapeDivider(a, 'bottom'),
		);
	}

	function version12Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: version12BlockClasses(a),
			style: version12BlockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
		});

		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			ShapeDivider(a, 'top'),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, Version12Content(a)),
			),
			ShapeDivider(a, 'bottom'),
		);
	}

	function version13Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: version13BlockClasses(a),
			style: version13BlockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
		});

		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			ShapeDivider(a, 'top'),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, Version12Content(a)),
			),
			ShapeDivider(a, 'bottom'),
		);
	}

	function version14Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: version14BlockClasses(a),
			style: version14BlockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
		});

		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			ShapeDivider(a, 'top'),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, Version12Content(a)),
			),
			ShapeDivider(a, 'bottom'),
		);
	}

	function version15Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: version14BlockClasses(a),
			style: version14BlockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
			'data-scroll-start': a.scrollEffectStart,
			'data-scroll-distance': a.scrollEffectDistance,
			'data-animation-timing': a.animationTiming,
		});

		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			ShapeDivider(a, 'top'),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, Version12Content(a)),
			),
			ShapeDivider(a, 'bottom'),
		);
	}

	var version112Attributes = {
		backgroundUrl: {
			type: 'string',
			default: '',
		},
		backgroundId: {
			type: 'number',
		},
		backgroundType: {
			type: 'string',
			default: 'image',
		},
		backgroundAlt: {
			type: 'string',
			default: '',
		},
		backgroundPosition: {
			type: 'string',
			default: '50% 50%',
		},
		fixedBackgroundDesktop: {
			type: 'boolean',
			default: false,
		},
		fixedBackgroundAll: {
			type: 'boolean',
			default: false,
		},
		foregroundUrl: {
			type: 'string',
			default: '',
		},
		foregroundId: {
			type: 'number',
		},
		foregroundAlt: {
			type: 'string',
			default: '',
		},
		heading: {
			type: 'string',
			default: '心を動かす、印象的な一枚を。',
		},
		body: {
			type: 'string',
			default: '背景と写真、そして言葉を重ねて、物語のあるカバーを作成できます。',
		},
		buttonText: {
			type: 'string',
			default: '',
		},
		buttonUrl: {
			type: 'string',
			default: '',
		},
		buttonColor: {
			type: 'string',
			default: '#ffffff',
		},
		buttonTextColor: {
			type: 'string',
			default: '#101820',
		},
		overlayColor: {
			type: 'string',
			default: '#101820',
		},
		overlayOpacity: {
			type: 'number',
			default: 45,
		},
		backgroundBlur: {
			type: 'number',
			default: 0,
		},
		scrollBlur: {
			type: 'number',
			default: 10,
		},
		scrollReveal: {
			type: 'boolean',
			default: false,
		},
		scrollEffectStart: {
			type: 'number',
			default: 0,
		},
		scrollEffectDistance: {
			type: 'number',
			default: 25,
		},
		shape: {
			type: 'string',
			default: 'none',
		},
		shapeDirection: {
			type: 'string',
			default: 'normal',
		},
		shapeColor: {
			type: 'string',
			default: '#ffffff',
		},
		shapeHeight: {
			type: 'number',
			default: 72,
		},
		topShape: {
			type: 'string',
			default: 'none',
		},
		topShapeDirection: {
			type: 'string',
			default: 'normal',
		},
		topShapeColor: {
			type: 'string',
			default: '#ffffff',
		},
		topShapeHeight: {
			type: 'number',
			default: 72,
		},
		minHeight: {
			type: 'number',
			default: 560,
		},
		contentWidth: {
			type: 'number',
			default: 1200,
		},
		columnGap: {
			type: 'number',
			default: 56,
		},
		mediaWidth: {
			type: 'number',
			default: 50,
		},
		imageSide: {
			type: 'string',
			default: 'left',
		},
		verticalAlign: {
			type: 'string',
			default: 'center',
		},
		textAlign: {
			type: 'string',
			default: 'left',
		},
		writingMode: {
			type: 'string',
			default: 'horizontal-tb',
		},
		entranceAnimation: {
			type: 'string',
			default: 'none',
		},
		animationDuration: {
			type: 'number',
			default: 900,
		},
		animationDistance: {
			type: 'number',
			default: 64,
		},
		animationTiming: {
			type: 'number',
			default: 50,
		},
		mobileOrder: {
			type: 'string',
			default: 'image-first',
		},
		mobileMinHeight: {
			type: 'number',
			default: 0,
		},
		mobileTextAlign: {
			type: 'string',
			default: 'center',
		},
		manualSpacing: {
			type: 'boolean',
			default: false,
		},
		desktopSpacing: {
			type: 'number',
			default: 0,
		},
		mobileSpacing: {
			type: 'number',
			default: 0,
		},
		foregroundRadius: {
			type: 'number',
			default: 16,
		},
		foregroundShadow: {
			type: 'boolean',
			default: true,
		},
		videoPosterUrl: {
			type: 'string',
			default: '',
		},
	};
	var version112Supports = {
		align: ['wide', 'full'],
		anchor: true,
		html: false,
		spacing: {
			margin: true,
		},
	};
	function version112Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: blockClasses(a),
			style: blockVariables(a),
			'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
			'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
			'data-desktop-spacing': a.desktopSpacing,
			'data-mobile-spacing': a.mobileSpacing,
			'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
			'data-scroll-start': a.scrollEffectStart,
			'data-scroll-distance': a.scrollEffectDistance,
			'data-animation-timing': a.animationTiming,
		});
		return el(
			'section',
			blockProps,
			Background(a, false),
			el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
			ShapeDivider(a, 'top'),
			el(
				'div',
				{ className: 'sbx-inner' },
				el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
				el('div', { className: 'sbx-text-column' }, Content(a, null, false)),
			),
			ShapeDivider(a, 'bottom'),
		);
	}

	function currentVariables(a) {
		var result = blockVariables(a);
		delete result['--sbx-mask-image'];
		delete result['--sbx-clip-points'];
		Object.assign(result, window.SuzakuDesign.shapeVariables(a, 'sbx'));
		result['--suzaku-background'] = window.SuzakuDesign.background(a, a.backgroundColor);
		if (a.hoverReveal) {
			result['--sbx-hover-blur'] = Math.max(0, Math.min(30, Number(a.hoverBlur) || 0)) + 'px';
		}
		if (a.contentLayout === 'text-only') {
			var alignments = { left: 'flex-start', center: 'center', right: 'flex-end' };
			result['--sbx-copy-justify'] = alignments[a.textAlign] || 'flex-start';
			result['--sbx-mobile-copy-justify'] = alignments[a.mobileTextAlign] || 'center';
		}
		return result;
	}

	function currentClasses(a) {
		var base = blockClasses(a);
		if (a.backgroundParallax && a.backgroundType === 'image') {
			base = base.replace(/\s?has-fixed-background-(all|desktop)/g, '');
		}
		return (
			base +
			' has-suzaku-design' +
			(a.typingAnimation ? ' has-suzaku-typing' : '') +
			(a.backgroundUrl ? '' : ' has-suzaku-color-background') +
			(a.contentLayout === 'text-only' ? ' sbx-text-only' : '') +
			(a.hoverReveal ? ' has-hover-reveal' : '') +
			(a.hoverReveal && a.hoverMobileMode === 'scroll' ? ' has-hover-mobile-scroll' : '') +
			(a.backgroundParallax && a.backgroundType === 'image' && a.backgroundUrl ? ' has-background-parallax' : '')
		);
	}

	registerBlockType('suzaku/shaped-cover', {
		edit: function (props) {
			var a = props.attributes;
			var set = props.setAttributes;
			var previewRef = window.SuzakuEditor.useShapePreview();
			var blockProps = useBlockProps({
				ref: previewRef,
				className: currentClasses(a) + ' is-editor-preview',
				tabIndex: a.hoverReveal ? 0 : undefined,
				style: currentVariables(a),
				'data-background-parallax-strength': a.backgroundParallax ? a.backgroundParallaxStrength : undefined,
				'data-typing-target': a.typingAnimation ? a.typingTarget : undefined,
				'data-typing-speed': a.typingAnimation ? a.typingSpeed : undefined,
				'data-typing-timing': a.typingAnimation ? a.typingTiming : undefined,
				'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
				'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
				'data-desktop-spacing': a.desktopSpacing,
				'data-mobile-spacing': a.mobileSpacing,
				'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
				'data-scroll-start': a.scrollEffectStart,
				'data-scroll-distance': a.scrollEffectDistance,
				'data-animation-timing': a.animationTiming,
			});

			return el(
				Fragment,
				{},
				el(
					BlockControls,
					{},
					el(AlignmentToolbar, {
						value: a.textAlign,
						onChange: function (value) {
							set({ textAlign: value || 'left' });
						},
					}),
					a.contentLayout !== 'text-only' &&
						el(
							ToolbarGroup,
							{},
							el(ToolbarButton, {
								icon: 'image-flip-horizontal',
								label: __('写真と文字を入れ替え', 'suzaku-shaped-cover'),
								onClick: function () {
									set({ imageSide: a.imageSide === 'left' ? 'right' : 'left' });
								},
							}),
						),
				),
				el(
					InspectorControls,
					{},
					el(
						PanelBody,
						{ title: __('背景色', 'suzaku-shaped-cover'), initialOpen: true, 'data-suzaku-tab': 'design' },
						el(window.SuzakuEditor.BackgroundControls, {
							attributes: a,
							setAttributes: set,
							colors: colors,
							colorKey: 'backgroundColor',
							fallback: '#101820',
						}),
					),
					el(
						PanelBody,
						{ title: __('背景画像・動画', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'design' },
						el(SelectControl, {
							label: __('背景の種類', 'suzaku-shaped-cover'),
							value: a.backgroundType,
							options: [
								{ label: __('画像', 'suzaku-shaped-cover'), value: 'image' },
								{ label: __('動画', 'suzaku-shaped-cover'), value: 'video' },
							],
							onChange: function (value) {
								set({ backgroundType: value });
							},
						}),
						mediaButton(
							a.backgroundUrl ? __('背景を変更', 'suzaku-shaped-cover') : __('背景を選択', 'suzaku-shaped-cover'),
							a.backgroundId,
							function (media) {
								var type = media.type === 'video' ? 'video' : 'image';
								set({
									backgroundUrl: media.url,
									backgroundId: media.id,
									backgroundType: type,
									backgroundAlt: media.alt || '',
								});
							},
							a.backgroundType === 'video' ? ['video'] : ['image'],
						),
						a.backgroundUrl &&
							removeButton(__('背景を削除', 'suzaku-shaped-cover'), function () {
								set({ backgroundUrl: '', backgroundId: 0 });
							}),
					),
					el(
						PanelBody,
						{
							title: __('背景メディアの位置と効果', 'suzaku-shaped-cover'),
							initialOpen: false,
							'data-suzaku-tab': 'design',
						},
						el(TextControl, {
							label: __('表示位置（例: 50% 50%）', 'suzaku-shaped-cover'),
							value: a.backgroundPosition,
							onChange: function (value) {
								set({ backgroundPosition: value });
							},
						}),
						a.backgroundType === 'image' &&
							el(ToggleControl, {
								label: __('PC・スマホともに背景を固定する', 'suzaku-shaped-cover'),
								checked: a.fixedBackgroundAll && !a.backgroundParallax,
								onChange: function (value) {
									set({
										fixedBackgroundAll: value,
										backgroundParallax: value ? false : a.backgroundParallax,
										fixedBackgroundDesktop: value ? false : a.fixedBackgroundDesktop,
									});
								},
							}),
						a.backgroundType === 'image' &&
							el(ToggleControl, {
								label: __('PC表示のみ背景を固定する', 'suzaku-shaped-cover'),
								help: __('スマホでは通常スクロールになります。', 'suzaku-shaped-cover'),
								checked: a.fixedBackgroundDesktop && !a.backgroundParallax,
								onChange: function (value) {
									set({
										fixedBackgroundDesktop: value,
										backgroundParallax: value ? false : a.backgroundParallax,
										fixedBackgroundAll: value ? false : a.fixedBackgroundAll,
									});
								},
							}),
						a.backgroundType === 'image' &&
							el(ToggleControl, {
								label: __('背景画像をパララックスで動かす', 'suzaku-shaped-cover'),
								help: __(
									'背景が通常よりゆっくりスクロールします。固定背景と切り替えて使用します。',
									'suzaku-shaped-cover',
								),
								checked: a.backgroundParallax,
								onChange: function (value) {
									set({
										backgroundParallax: value,
										fixedBackgroundAll: value ? false : a.fixedBackgroundAll,
										fixedBackgroundDesktop: value ? false : a.fixedBackgroundDesktop,
									});
								},
							}),
						a.backgroundType === 'image' &&
							a.backgroundParallax &&
							el(RangeControl, {
								label: __('パララックスの強さ', 'suzaku-shaped-cover'),
								value: a.backgroundParallaxStrength,
								min: 5,
								max: 60,
								step: 5,
								onChange: function (value) {
									set({ backgroundParallaxStrength: value });
								},
							}),
						el(RangeControl, {
							label: __('背景ぼかし', 'suzaku-shaped-cover'),
							value: a.backgroundBlur,
							min: 0,
							max: 30,
							onChange: function (value) {
								set({ backgroundBlur: value });
							},
						}),
						el('p', {}, __('オーバーレイ色', 'suzaku-shaped-cover')),
						el(ColorPalette, {
							colors: colors,
							value: a.overlayColor,
							onChange: function (value) {
								set({ overlayColor: value || '#101820' });
							},
						}),
						el(RangeControl, {
							label: __('オーバーレイ濃度', 'suzaku-shaped-cover'),
							value: a.overlayOpacity,
							min: 0,
							max: 100,
							onChange: function (value) {
								set({ overlayOpacity: value });
							},
						}),
						a.backgroundType === 'video' &&
							el(TextControl, {
								label: __('動画のポスター画像URL', 'suzaku-shaped-cover'),
								value: a.videoPosterUrl,
								type: 'url',
								onChange: function (value) {
									set({ videoPosterUrl: value });
								},
							}),
					),
					el(window.SuzakuEditor.ShapeControls, { attributes: a, setAttributes: set }),
					el(
						PanelBody,
						{
							title: __('表示モードと文字揃え', 'suzaku-shaped-cover'),
							initialOpen: true,
							'data-suzaku-tab': 'layout',
						},
						el(SelectControl, {
							label: __('表示モード', 'suzaku-shaped-cover'),
							value: a.contentLayout || 'image-text',
							options: [
								{ label: __('画像＋文字', 'suzaku-shaped-cover'), value: 'image-text' },
								{ label: __('文字のみ', 'suzaku-shaped-cover'), value: 'text-only' },
							],
							help: __(
								'文字のみでは前景画像を表示せず、コンテナ全体に文章を配置します。背景画像・動画も使用できます。',
								'suzaku-shaped-cover',
							),
							onChange: function (value) {
								set({ contentLayout: value });
							},
						}),
						el(SelectControl, {
							label: __('PCの文字揃え', 'suzaku-shaped-cover'),
							value: a.textAlign,
							options: [
								{ label: __('左揃え', 'suzaku-shaped-cover'), value: 'left' },
								{ label: __('中央揃え', 'suzaku-shaped-cover'), value: 'center' },
								{ label: __('右揃え', 'suzaku-shaped-cover'), value: 'right' },
							],
							onChange: function (value) {
								set({ textAlign: value });
							},
						}),
						a.contentLayout === 'text-only' &&
							el(SelectControl, {
								label: __('スマホの文字揃え', 'suzaku-shaped-cover'),
								value: a.mobileTextAlign,
								options: [
									{ label: __('左揃え', 'suzaku-shaped-cover'), value: 'left' },
									{ label: __('中央揃え', 'suzaku-shaped-cover'), value: 'center' },
									{ label: __('右揃え', 'suzaku-shaped-cover'), value: 'right' },
								],
								onChange: function (value) {
									set({ mobileTextAlign: value });
								},
							}),
					),
					a.contentLayout !== 'text-only' &&
						el(
							PanelBody,
							{ title: __('2カラムと写真', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'layout' },
							el(SelectControl, {
								label: __('PCでの写真位置', 'suzaku-shaped-cover'),
								value: a.imageSide,
								options: [
									{ label: __('左', 'suzaku-shaped-cover'), value: 'left' },
									{ label: __('右', 'suzaku-shaped-cover'), value: 'right' },
								],
								onChange: function (value) {
									set({ imageSide: value });
								},
							}),
							el(RangeControl, {
								label: __('写真カラム幅', 'suzaku-shaped-cover'),
								value: a.mediaWidth,
								min: 30,
								max: 70,
								onChange: function (value) {
									set({ mediaWidth: value });
								},
							}),
							el(RangeControl, {
								label: __('カラム間隔', 'suzaku-shaped-cover'),
								value: a.columnGap,
								min: 0,
								max: 120,
								onChange: function (value) {
									set({ columnGap: value });
								},
							}),
							el(RangeControl, {
								label: __('写真の角丸', 'suzaku-shaped-cover'),
								value: a.foregroundRadius,
								min: 0,
								max: 80,
								onChange: function (value) {
									set({ foregroundRadius: value });
								},
							}),
							el(ToggleControl, {
								label: __('写真に影を付ける', 'suzaku-shaped-cover'),
								checked: a.foregroundShadow,
								onChange: function (value) {
									set({ foregroundShadow: value });
								},
							}),
							a.foregroundUrl &&
								el(TextControl, {
									label: __('写真の代替テキスト', 'suzaku-shaped-cover'),
									value: a.foregroundAlt,
									onChange: function (value) {
										set({ foregroundAlt: value });
									},
								}),
							a.foregroundUrl &&
								removeButton(__('前景写真を削除', 'suzaku-shaped-cover'), function () {
									set({ foregroundUrl: '', foregroundId: 0, foregroundAlt: '' });
								}),
						),
					el(
						PanelBody,
						{ title: __('文字とボタン', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'design' },
						el(SelectControl, {
							label: __('文字方向', 'suzaku-shaped-cover'),
							value: a.writingMode,
							options: [
								{ label: __('横書き', 'suzaku-shaped-cover'), value: 'horizontal-tb' },
								{ label: __('縦書き（右から左）', 'suzaku-shaped-cover'), value: 'vertical-rl' },
								{ label: __('縦書き（左から右）', 'suzaku-shaped-cover'), value: 'vertical-lr' },
							],
							onChange: function (value) {
								set({ writingMode: value });
							},
						}),
						el(TextControl, {
							label: __('ボタン文字', 'suzaku-shaped-cover'),
							value: a.buttonText,
							onChange: function (value) {
								set({ buttonText: value });
							},
						}),
						el(TextControl, {
							label: __('ボタンURL', 'suzaku-shaped-cover'),
							type: 'url',
							value: a.buttonUrl,
							onChange: function (value) {
								set({ buttonUrl: value });
							},
						}),
						el('p', {}, __('ボタンの背景色', 'suzaku-shaped-cover')),
						el(ColorPalette, {
							colors: colors,
							value: a.buttonColor,
							onChange: function (value) {
								set({ buttonColor: value || '#ffffff' });
							},
						}),
						el('p', {}, __('ボタンの文字色', 'suzaku-shaped-cover')),
						el(ColorPalette, {
							colors: colors,
							value: a.buttonTextColor,
							onChange: function (value) {
								set({ buttonTextColor: value || '#101820' });
							},
						}),
						el(SelectControl, {
							label: __('上下位置', 'suzaku-shaped-cover'),
							value: a.verticalAlign,
							options: [
								{ label: __('上', 'suzaku-shaped-cover'), value: 'flex-start' },
								{ label: __('中央', 'suzaku-shaped-cover'), value: 'center' },
								{ label: __('下', 'suzaku-shaped-cover'), value: 'flex-end' },
							],
							onChange: function (value) {
								set({ verticalAlign: value });
							},
						}),
					),
					el(
						PanelBody,
						{ title: __('サイズとスマホ表示', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'layout' },
						el(RangeControl, {
							label: __('PC最小高さ', 'suzaku-shaped-cover'),
							value: a.minHeight,
							min: 320,
							max: 1000,
							step: 10,
							onChange: function (value) {
								set({ minHeight: value });
							},
						}),
						el(RangeControl, {
							label: __('コンテンツ最大幅', 'suzaku-shaped-cover'),
							value: a.contentWidth,
							min: 720,
							max: 1600,
							step: 10,
							onChange: function (value) {
								set({ contentWidth: value });
							},
						}),
						a.contentLayout !== 'text-only' &&
							el(SelectControl, {
								label: __('スマホでの順序', 'suzaku-shaped-cover'),
								value: a.mobileOrder,
								options: [
									{ label: __('写真→文字', 'suzaku-shaped-cover'), value: 'image-first' },
									{ label: __('文字→写真', 'suzaku-shaped-cover'), value: 'text-first' },
								],
								onChange: function (value) {
									set({ mobileOrder: value });
								},
							}),
						a.contentLayout !== 'text-only' &&
							el(SelectControl, {
								label: __('スマホの文字揃え', 'suzaku-shaped-cover'),
								value: a.mobileTextAlign,
								options: [
									{ label: __('左', 'suzaku-shaped-cover'), value: 'left' },
									{ label: __('中央', 'suzaku-shaped-cover'), value: 'center' },
									{ label: __('右', 'suzaku-shaped-cover'), value: 'right' },
								],
								onChange: function (value) {
									set({ mobileTextAlign: value });
								},
							}),
						el(RangeControl, {
							label: __('スマホ最小高さ（0で自動）', 'suzaku-shaped-cover'),
							value: a.mobileMinHeight,
							min: 0,
							max: 900,
							step: 10,
							onChange: function (value) {
								set({ mobileMinHeight: value });
							},
						}),
						el(ToggleControl, {
							label: __('前のブロックとの間隔を手動調整', 'suzaku-shaped-cover'),
							checked: a.manualSpacing,
							onChange: function (value) {
								set({ manualSpacing: value });
							},
						}),
						a.manualSpacing &&
							el(RangeControl, {
								label: __('PCでの間隔（マイナスで重ねる）', 'suzaku-shaped-cover'),
								help: __('幅1440pxを基準に、形状の高さが変わる分を自動補正します。', 'suzaku-shaped-cover'),
								value: a.desktopSpacing,
								min: -240,
								max: 160,
								step: 4,
								onChange: function (value) {
									set({ desktopSpacing: value });
								},
							}),
						a.manualSpacing &&
							el(RangeControl, {
								label: __('スマホでの間隔（マイナスで重ねる）', 'suzaku-shaped-cover'),
								value: a.mobileSpacing,
								min: -240,
								max: 160,
								step: 4,
								onChange: function (value) {
									set({ mobileSpacing: value });
								},
							}),
					),
					el(
						PanelBody,
						{ title: __('スクロール演出', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'motion' },
						el(ToggleControl, {
							label: __('スクロールで背景をぼかし、文字を表示', 'suzaku-shaped-cover'),
							checked: a.scrollReveal,
							onChange: function (value) {
								set({ scrollReveal: value });
							},
						}),
						a.scrollReveal &&
							el(RangeControl, {
								label: __('追加ぼかし量', 'suzaku-shaped-cover'),
								value: a.scrollBlur,
								min: 0,
								max: 30,
								onChange: function (value) {
									set({ scrollBlur: value });
								},
							}),
						a.scrollReveal &&
							el(RangeControl, {
								label: __('開始位置（マイナスで早める）', 'suzaku-shaped-cover'),
								help: __('0で画面中央よりやや下。マイナスほど画面下側で早く発火します。', 'suzaku-shaped-cover'),
								value: a.scrollEffectStart,
								min: -30,
								max: 50,
								step: 1,
								onChange: function (value) {
									set({ scrollEffectStart: value });
								},
							}),
						a.scrollReveal &&
							el(RangeControl, {
								label: __('完了までの距離（小さいほど速い）', 'suzaku-shaped-cover'),
								value: a.scrollEffectDistance,
								min: 10,
								max: 80,
								step: 1,
								onChange: function (value) {
									set({ scrollEffectDistance: value });
								},
							}),
					),
					el(
						PanelBody,
						{ title: __('登場アニメーション', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'motion' },
						el(SelectControl, {
							label: __('アニメーション', 'suzaku-shaped-cover'),
							value: a.entranceAnimation,
							options: [
								{ label: __('なし', 'suzaku-shaped-cover'), value: 'none' },
								{
									label:
										a.contentLayout === 'text-only'
											? __('文字をフェードイン', 'suzaku-shaped-cover')
											: __('画像と文字を左右からフェードイン', 'suzaku-shaped-cover'),
									value: 'fade-sides',
								},
							],
							onChange: function (value) {
								set({ entranceAnimation: value });
							},
						}),
						a.entranceAnimation === 'fade-sides' &&
							el(RangeControl, {
								label: __('開始の遅さ（大きいほど遅い）', 'suzaku-shaped-cover'),
								value: a.animationTiming,
								min: 0,
								max: 100,
								step: 1,
								onChange: function (value) {
									set({ animationTiming: value });
								},
							}),
						a.entranceAnimation === 'fade-sides' &&
							el(RangeControl, {
								label: __('移動距離', 'suzaku-shaped-cover'),
								value: a.animationDistance,
								min: 16,
								max: 160,
								step: 4,
								onChange: function (value) {
									set({ animationDistance: value });
								},
							}),
						a.entranceAnimation === 'fade-sides' &&
							el(RangeControl, {
								label: __('時間（ミリ秒）', 'suzaku-shaped-cover'),
								value: a.animationDuration,
								min: 300,
								max: 2000,
								step: 50,
								onChange: function (value) {
									set({ animationDuration: value });
								},
							}),
					),
					el(
						PanelBody,
						{ title: __('ホバー演出', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'motion' },
						el(ToggleControl, {
							label: __('ホバーで背景をぼかし、文字・ボタンを表示', 'suzaku-shaped-cover'),
							checked: a.hoverReveal,
							help: __(
								'PCではホバーまたはキーボードのフォーカスで表示します。スマホでの表示方法は下で選べます。編集画面では常時表示します。スクロールによるぼかし・文字表示より優先します。',
								'suzaku-shaped-cover',
							),
							onChange: function (value) {
								set({ hoverReveal: value });
							},
						}),
						a.hoverReveal &&
							el(RangeControl, {
								label: __('ホバー時の追加ぼかし量', 'suzaku-shaped-cover'),
								value: a.hoverBlur,
								min: 0,
								max: 30,
								step: 1,
								onChange: function (value) {
									set({ hoverBlur: value });
								},
							}),
						a.hoverReveal &&
							el(SelectControl, {
								label: __('スマホでの表示', 'suzaku-shaped-cover'),
								value: a.hoverMobileMode,
								options: [
									{ label: __('常時表示', 'suzaku-shaped-cover'), value: 'always' },
									{ label: __('スクロールでフェードイン', 'suzaku-shaped-cover'), value: 'scroll' },
								],
								help: __(
									'画面幅781px以下、またはホバー操作のない端末に適用します。フェードインは画面に入ると1回再生します。',
									'suzaku-shaped-cover',
								),
								onChange: function (value) {
									set({ hoverMobileMode: value });
								},
							}),
					),
					el(window.SuzakuEditor.TypingControls, { attributes: a, setAttributes: set, 'data-suzaku-tab': 'motion' }),
				),
				el(
					'section',
					blockProps,
					el(Background, Object.assign({}, a, { editor: true })),
					el('div', { className: 'sbx-overlay' }),

					ShapeDivider(a, 'top'),
					el(
						'div',
						{ className: 'sbx-inner' },
						a.contentLayout !== 'text-only' && el('div', { className: 'sbx-media-column' }, Foreground(a, set, true)),
						el('div', { className: 'sbx-text-column' }, Content(a, set, true)),
					),
					ShapeDivider(a, 'bottom'),
				),
			);
		},

		save: function (props) {
			var a = props.attributes;
			var blockProps = useBlockProps.save({
				className: currentClasses(a),
				tabIndex: a.hoverReveal ? 0 : undefined,
				style: currentVariables(a),
				'data-background-parallax-strength': a.backgroundParallax ? a.backgroundParallaxStrength : undefined,
				'data-typing-target': a.typingAnimation ? a.typingTarget : undefined,
				'data-typing-speed': a.typingAnimation ? a.typingSpeed : undefined,
				'data-typing-timing': a.typingAnimation ? a.typingTiming : undefined,
				'data-scroll-effect': a.scrollReveal ? 'true' : undefined,
				'data-manual-spacing': a.manualSpacing ? 'true' : undefined,
				'data-desktop-spacing': a.desktopSpacing,
				'data-mobile-spacing': a.mobileSpacing,
				'data-top-shape-height': a.topShape === 'none' ? 0 : a.topShapeHeight,
				'data-scroll-start': a.scrollEffectStart,
				'data-scroll-distance': a.scrollEffectDistance,
				'data-animation-timing': a.animationTiming,
			});
			return el(
				'section',
				blockProps,
				Background(a, false),
				el('div', { className: 'sbx-overlay', 'aria-hidden': 'true' }),
				ShapeDivider(a, 'top'),
				el(
					'div',
					{ className: 'sbx-inner' },
					a.contentLayout !== 'text-only' && el('div', { className: 'sbx-media-column' }, Foreground(a, null, false)),
					el('div', { className: 'sbx-text-column' }, Content(a, null, false)),
				),
				ShapeDivider(a, 'bottom'),
			);
		},

		deprecated: [
			{ save: version112Save },
			{
				save: version15Save,
			},
			{
				save: version14Save,
			},
			{
				save: version13Save,
			},
			{
				save: version12Save,
			},
			{
				save: version11Save,
			},
			{
				save: legacySave,
			},
		].map(function (version) {
			var migrate = version.migrate;
			return Object.assign({ attributes: version112Attributes, supports: version112Supports }, version, {
				migrate: function (attributes, innerBlocks) {
					var migrated = migrate ? migrate(attributes, innerBlocks) : attributes;
					var defaults = {
						backgroundMode: 'solid',
						backgroundColor2: '#c84332',
						backgroundGradientType: 'linear',
						backgroundAngle: 135,
						backgroundSplit: 50,
						backgroundPattern: 'split',
						backgroundPatternSize: 32,
						backgroundColor: '#101820',
						shapeResponsive: true,
						topShapeWidth: 100,
						topShapeMobileHeight: 0,
						topShapeFlip: false,
						topShapeInvert: false,
						shapeWidth: 100,
						shapeMobileHeight: 0,
						shapeFlip: false,
						shapeInvert: false,
					};
					return Array.isArray(migrated)
						? [Object.assign({}, defaults, migrated[0]), migrated[1]]
						: Object.assign({}, defaults, migrated);
				},
			});
		}),
	});
})(window.wp.blocks, window.wp.blockEditor, window.wp.components, window.wp.element, window.wp.i18n);
