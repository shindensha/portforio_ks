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
	var __ = i18n.__;
	var legacyDefaultBody =
		'ここに紹介文や説明文を入力できます。画像と文章を組み合わせて、内容を分かりやすく伝えられます。';
	var version18Attributes = {
		imageUrl: { type: 'string', default: '' },
		imageId: { type: 'number' },
		imageAlt: { type: 'string', default: '' },
		imagePosition: { type: 'string', default: '50% 50%' },
		heading: { type: 'string', default: 'セクションタイトル' },
		body: { type: 'string', default: legacyDefaultBody },
		buttonText: { type: 'string', default: '詳しく見る' },
		buttonUrl: { type: 'string', default: '' },
		imageSide: { type: 'string', default: 'left' },
		mobileOrder: { type: 'string', default: 'image-first' },
		imageWidth: { type: 'number', default: 48 },
		imageHeight: { type: 'number', default: 380 },
		panelGap: { type: 'number', default: 28 },
		mobileGap: { type: 'number', default: 20 },
		panelMinHeight: { type: 'number', default: 280 },
		panelPadding: { type: 'number', default: 48 },
		verticalAlign: { type: 'string', default: 'center' },
		textAlign: { type: 'string', default: 'left' },
		panelBackgroundColor: { type: 'string', default: '#ffffff' },
		textColor: { type: 'string', default: '#17212b' },
		buttonColor: { type: 'string', default: '#17212b' },
		buttonTextColor: { type: 'string', default: '#ffffff' },
		borderRadius: { type: 'number', default: 0 },
		panelShadow: { type: 'boolean', default: true },
		animateOnScroll: { type: 'boolean', default: false },
		animationDuration: { type: 'number', default: 900 },
		animationDistance: { type: 'number', default: 64 },
		animationTiming: { type: 'number', default: 50 },
	};

	var colors = [
		{ name: __('白', 'suzaku-shaped-cover'), color: '#ffffff' },
		{ name: __('生成り', 'suzaku-shaped-cover'), color: '#f2eee8' },
		{ name: __('濃紺', 'suzaku-shaped-cover'), color: '#17212b' },
		{ name: __('黒', 'suzaku-shaped-cover'), color: '#000000' },
		{ name: __('オリーブ', 'suzaku-shaped-cover'), color: '#8a9031' },
		{ name: __('朱', 'suzaku-shaped-cover'), color: '#c84332' },
	];

	function classes(attributes) {
		return [
			'suzaku-image-text-box',
			'sitb-image-' + attributes.imageSide,
			'sitb-mobile-' + attributes.mobileOrder,
			attributes.panelOverlap > 0 && !attributes.fullWidthTextPanel ? 'has-sitb-overlap' : '',
			attributes.mobilePanelOverlap > 0 && !attributes.fullWidthTextPanel ? 'has-sitb-mobile-overlap' : '',
			attributes.customTextPanelWidth && !attributes.fullWidthTextPanel ? 'has-sitb-custom-text-width' : '',
			attributes.fullWidthTextPanel ? 'has-sitb-full-width-panel' : '',
			attributes.imageOnTop ? 'has-sitb-image-on-top' : '',
			attributes.panelShadow ? 'has-sitb-shadow' : '',
			attributes.panelParallax ? 'has-sitb-panel-parallax' : '',
			attributes.animateOnScroll ? 'has-side-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function variables(attributes) {
		var result = {
			'--sitb-image-width': attributes.imageWidth + '%',
			'--sitb-image-height': attributes.imageHeight + 'px',
			'--sitb-panel-gap': attributes.panelGap + 'px',
			'--sitb-mobile-gap': attributes.mobileGap + 'px',
			'--sitb-panel-overlap': attributes.panelOverlap + 'px',
			'--sitb-mobile-panel-overlap': attributes.mobilePanelOverlap + 'px',
			'--sitb-panel-offset-y': attributes.panelVerticalOffset + 'px',
			'--sitb-mobile-panel-offset-y': attributes.mobilePanelVerticalOffset + 'px',
			'--sitb-panel-min-height': attributes.panelMinHeight + 'px',
			'--sitb-panel-padding': attributes.panelPadding + 'px',
			'--sitb-panel-background': attributes.panelBackgroundColor,
			'--sitb-text-color': attributes.textColor,
			'--sitb-button-color': attributes.buttonColor,
			'--sitb-button-text-color': attributes.buttonTextColor,
			'--sitb-image-position': attributes.imagePosition,
			'--sitb-vertical-align': attributes.verticalAlign,
			'--sitb-text-align': attributes.textAlign,
			'--sitb-radius': attributes.borderRadius + 'px',
			'--sitb-animation-duration': attributes.animationDuration + 'ms',
			'--sitb-animation-distance': attributes.animationDistance + 'px',
		};
		if (attributes.customTextPanelWidth && !attributes.fullWidthTextPanel) {
			result['--sitb-text-panel-width'] = attributes.textPanelWidth + '%';
		}
		return result;
	}

	function imagePicker(attributes, setAttributes) {
		return el(
			MediaUploadCheck,
			{},
			el(MediaUpload, {
				allowedTypes: ['image'],
				value: attributes.imageId,
				onSelect: function (media) {
					setAttributes({
						imageUrl: media.url,
						imageId: media.id,
						imageAlt: media.alt || '',
					});
				},
				render: function (obj) {
					return el(
						Button,
						{ variant: attributes.imageUrl ? 'secondary' : 'primary', onClick: obj.open },
						attributes.imageUrl ? __('画像を変更', 'suzaku-shaped-cover') : __('画像を選択', 'suzaku-shaped-cover'),
					);
				},
			}),
		);
	}

	function ImagePanel(attributes, setAttributes, isEditor) {
		return el(
			'div',
			{ className: 'sitb-image-panel' },
			attributes.imageUrl
				? el('img', {
						className: 'sitb-image',
						src: attributes.imageUrl,
						alt: attributes.imageAlt || '',
					})
				: el('div', { className: 'sitb-image-placeholder' }, isEditor ? imagePicker(attributes, setAttributes) : null),
			isEditor && attributes.imageUrl
				? el('div', { className: 'sitb-image-action' }, imagePicker(attributes, setAttributes))
				: null,
		);
	}

	function TextPanel(attributes, setAttributes, isEditor) {
		var heading = isEditor
			? el(RichText, {
					tagName: 'p',
					className: 'sitb-heading',
					value: attributes.heading,
					placeholder: __('タイトルを入力', 'suzaku-shaped-cover'),
					onChange: function (value) {
						setAttributes({ heading: value });
					},
				})
			: el(RichText.Content, {
					tagName: 'p',
					className: 'sitb-heading',
					value: attributes.heading,
				});
		var body = isEditor
			? el(
					'div',
					{ className: 'sitb-body-field' },
					el(
						'span',
						{ className: 'sitb-body-label' },
						__('説明文（空欄の場合は表示されません）', 'suzaku-shaped-cover'),
					),
					el(RichText, {
						tagName: 'div',
						className: 'sitb-body',
						value: attributes.body,
						placeholder: __('ここをクリックして説明文を入力', 'suzaku-shaped-cover'),
						onChange: function (value) {
							setAttributes({ body: value });
						},
					}),
				)
			: attributes.body
				? el(RichText.Content, {
						tagName: 'div',
						className: 'sitb-body',
						value: attributes.body,
					})
				: null;
		var button = attributes.buttonText
			? el(
					'a',
					{
						className: 'sitb-button',
						href: isEditor ? undefined : attributes.buttonUrl || '#',
						onClick: isEditor
							? function (event) {
									event.preventDefault();
								}
							: undefined,
					},
					isEditor
						? el(RichText, {
								tagName: 'span',
								value: attributes.buttonText,
								placeholder: __('ボタン文字', 'suzaku-shaped-cover'),
								onChange: function (value) {
									setAttributes({ buttonText: value });
								},
							})
						: el(RichText.Content, { tagName: 'span', value: attributes.buttonText }),
				)
			: null;

		return el('div', { className: 'sitb-text-panel' }, el('div', { className: 'sitb-copy' }, heading, body, button));
	}

	function version18Classes(attributes) {
		return [
			'suzaku-image-text-box',
			'sitb-image-' + attributes.imageSide,
			'sitb-mobile-' + attributes.mobileOrder,
			attributes.panelShadow ? 'has-sitb-shadow' : '',
			attributes.animateOnScroll ? 'has-side-reveal' : '',
		]
			.filter(Boolean)
			.join(' ');
	}

	function version18Variables(attributes) {
		return {
			'--sitb-image-width': attributes.imageWidth + '%',
			'--sitb-image-height': attributes.imageHeight + 'px',
			'--sitb-panel-gap': attributes.panelGap + 'px',
			'--sitb-mobile-gap': attributes.mobileGap + 'px',
			'--sitb-panel-min-height': attributes.panelMinHeight + 'px',
			'--sitb-panel-padding': attributes.panelPadding + 'px',
			'--sitb-panel-background': attributes.panelBackgroundColor,
			'--sitb-text-color': attributes.textColor,
			'--sitb-button-color': attributes.buttonColor,
			'--sitb-button-text-color': attributes.buttonTextColor,
			'--sitb-image-position': attributes.imagePosition,
			'--sitb-vertical-align': attributes.verticalAlign,
			'--sitb-text-align': attributes.textAlign,
			'--sitb-radius': attributes.borderRadius + 'px',
			'--sitb-animation-duration': attributes.animationDuration + 'ms',
			'--sitb-animation-distance': attributes.animationDistance + 'px',
		};
	}

	function version18TextPanel(attributes) {
		var button = attributes.buttonText
			? el(
					'a',
					{ className: 'sitb-button', href: attributes.buttonUrl || '#' },
					el(RichText.Content, { tagName: 'span', value: attributes.buttonText }),
				)
			: null;

		return el(
			'div',
			{ className: 'sitb-text-panel' },
			el(
				'div',
				{ className: 'sitb-copy' },
				el(RichText.Content, {
					tagName: 'p',
					className: 'sitb-heading',
					value: attributes.heading,
				}),
				el(RichText.Content, {
					tagName: 'div',
					className: 'sitb-body',
					value: attributes.body,
				}),
				button,
			),
		);
	}

	function version18Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: version18Classes(a),
			style: version18Variables(a),
			'data-animation-timing': a.animationTiming,
		});

		return el('section', blockProps, ImagePanel(a, null, false), version18TextPanel(a));
	}

	var version112Attributes = {
		imageUrl: {
			type: 'string',
			default: '',
		},
		imageId: {
			type: 'number',
		},
		imageAlt: {
			type: 'string',
			default: '',
		},
		imagePosition: {
			type: 'string',
			default: '50% 50%',
		},
		heading: {
			type: 'string',
			default: 'セクションタイトル',
		},
		body: {
			type: 'string',
			source: 'html',
			selector: '.sitb-body',
			default: '',
		},
		buttonText: {
			type: 'string',
			default: '詳しく見る',
		},
		buttonUrl: {
			type: 'string',
			default: '',
		},
		imageSide: {
			type: 'string',
			default: 'left',
		},
		mobileOrder: {
			type: 'string',
			default: 'image-first',
		},
		imageWidth: {
			type: 'number',
			default: 48,
		},
		customTextPanelWidth: {
			type: 'boolean',
			default: false,
		},
		textPanelWidth: {
			type: 'number',
			default: 60,
		},
		fullWidthTextPanel: {
			type: 'boolean',
			default: false,
		},
		imageHeight: {
			type: 'number',
			default: 380,
		},
		panelGap: {
			type: 'number',
			default: 28,
		},
		mobileGap: {
			type: 'number',
			default: 20,
		},
		panelOverlap: {
			type: 'number',
			default: 0,
		},
		mobilePanelOverlap: {
			type: 'number',
			default: 0,
		},
		panelVerticalOffset: {
			type: 'number',
			default: 0,
		},
		mobilePanelVerticalOffset: {
			type: 'number',
			default: 0,
		},
		imageOnTop: {
			type: 'boolean',
			default: false,
		},
		panelMinHeight: {
			type: 'number',
			default: 280,
		},
		panelPadding: {
			type: 'number',
			default: 48,
		},
		verticalAlign: {
			type: 'string',
			default: 'center',
		},
		textAlign: {
			type: 'string',
			default: 'left',
		},
		panelBackgroundColor: {
			type: 'string',
			default: '#ffffff',
		},
		textColor: {
			type: 'string',
			default: '#17212b',
		},
		buttonColor: {
			type: 'string',
			default: '#17212b',
		},
		buttonTextColor: {
			type: 'string',
			default: '#ffffff',
		},
		borderRadius: {
			type: 'number',
			default: 0,
		},
		panelShadow: {
			type: 'boolean',
			default: true,
		},
		animateOnScroll: {
			type: 'boolean',
			default: false,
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
		panelParallax: {
			type: 'boolean',
			default: false,
		},
		imageScrollSpeed: {
			type: 'number',
			default: 80,
		},
		textScrollSpeed: {
			type: 'number',
			default: 110,
		},
		parallaxMaxOffset: {
			type: 'number',
			default: 120,
		},
	};
	var version112Supports = {
		align: ['wide', 'full'],
		anchor: true,
		html: false,
		spacing: {
			margin: true,
			padding: true,
		},
	};
	function version112Save(props) {
		var a = props.attributes;
		var blockProps = useBlockProps.save({
			className: classes(a),
			style: variables(a),
			'data-animation-timing': a.animationTiming,
			'data-panel-parallax': a.panelParallax ? 'true' : undefined,
			'data-image-scroll-speed': a.panelParallax ? a.imageScrollSpeed : undefined,
			'data-text-scroll-speed': a.panelParallax ? a.textScrollSpeed : undefined,
			'data-parallax-max-offset': a.panelParallax ? a.parallaxMaxOffset : undefined,
		});

		return el('section', blockProps, ImagePanel(a, null, false), TextPanel(a, null, false));
	}

	function currentVariables(a) {
		var result = variables(a);
		result['--sitb-panel-background'] = window.SuzakuDesign.background(a, a.panelBackgroundColor);
		return result;
	}

	function currentClasses(a) {
		return classes(a) + ' has-suzaku-design' + (a.typingAnimation ? ' has-suzaku-typing' : '');
	}

	registerBlockType('suzaku/image-text-box', {
		edit: function (props) {
			var a = props.attributes;
			var set = props.setAttributes;
			var blockProps = useBlockProps({
				className: currentClasses(a) + ' is-editor-preview',
				style: currentVariables(a),
				'data-typing-target': a.typingAnimation ? a.typingTarget : undefined,
				'data-typing-speed': a.typingAnimation ? a.typingSpeed : undefined,
				'data-typing-timing': a.typingAnimation ? a.typingTiming : undefined,
				'data-animation-timing': a.animationTiming,
				'data-panel-parallax': a.panelParallax ? 'true' : undefined,
				'data-image-scroll-speed': a.panelParallax ? a.imageScrollSpeed : undefined,
				'data-text-scroll-speed': a.panelParallax ? a.textScrollSpeed : undefined,
				'data-parallax-max-offset': a.panelParallax ? a.parallaxMaxOffset : undefined,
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
				),
				el(
					InspectorControls,
					{},
					el(
						PanelBody,
						{ title: __('画像', 'suzaku-shaped-cover'), initialOpen: true, 'data-suzaku-tab': 'design' },
						imagePicker(a, set),
						a.imageUrl &&
							el(
								Button,
								{
									isDestructive: true,
									variant: 'link',
									onClick: function () {
										set({ imageUrl: '', imageId: undefined, imageAlt: '' });
									},
								},
								__('画像を削除', 'suzaku-shaped-cover'),
							),
						el(TextControl, {
							label: __('代替テキスト', 'suzaku-shaped-cover'),
							value: a.imageAlt,
							onChange: function (value) {
								set({ imageAlt: value });
							},
						}),
						el(SelectControl, {
							label: __('画像の表示位置', 'suzaku-shaped-cover'),
							value: a.imagePosition,
							options: [
								{ label: __('中央', 'suzaku-shaped-cover'), value: '50% 50%' },
								{ label: __('上', 'suzaku-shaped-cover'), value: '50% 0%' },
								{ label: __('下', 'suzaku-shaped-cover'), value: '50% 100%' },
								{ label: __('左', 'suzaku-shaped-cover'), value: '0% 50%' },
								{ label: __('右', 'suzaku-shaped-cover'), value: '100% 50%' },
							],
							onChange: function (value) {
								set({ imagePosition: value });
							},
						}),
					),
					el(
						PanelBody,
						{ title: __('画像の配置とサイズ', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'layout' },
						el(SelectControl, {
							label: __('PCでの画像位置', 'suzaku-shaped-cover'),
							value: a.imageSide,
							options: [
								{ label: __('左', 'suzaku-shaped-cover'), value: 'left' },
								{ label: __('右', 'suzaku-shaped-cover'), value: 'right' },
							],
							onChange: function (value) {
								set({ imageSide: value });
							},
						}),
						el(SelectControl, {
							label: __('スマホでの並び順', 'suzaku-shaped-cover'),
							value: a.mobileOrder,
							options: [
								{ label: __('画像→文章', 'suzaku-shaped-cover'), value: 'image-first' },
								{ label: __('文章→画像', 'suzaku-shaped-cover'), value: 'text-first' },
							],
							onChange: function (value) {
								set({ mobileOrder: value });
							},
						}),
						(!a.customTextPanelWidth || a.fullWidthTextPanel) &&
							el(RangeControl, {
								label: __('画像幅（PC）', 'suzaku-shaped-cover'),
								value: a.imageWidth,
								min: 30,
								max: 70,
								step: 1,
								onChange: function (value) {
									set({ imageWidth: value });
								},
							}),
						el(RangeControl, {
							label: __('画像の高さ', 'suzaku-shaped-cover'),
							value: a.imageHeight,
							min: 180,
							max: 800,
							step: 10,
							onChange: function (value) {
								set({ imageHeight: value });
							},
						}),
					),
					el(
						PanelBody,
						{ title: __('背景と文字色', 'suzaku-shaped-cover'), initialOpen: true, 'data-suzaku-tab': 'design' },
						el(window.SuzakuEditor.BackgroundControls, {
							attributes: a,
							setAttributes: set,
							colors: colors,
							colorKey: 'panelBackgroundColor',
							fallback: '#ffffff',
						}),
						el('p', {}, __('文字色', 'suzaku-shaped-cover')),
						el(ColorPalette, {
							colors: colors,
							value: a.textColor,
							onChange: function (value) {
								set({ textColor: value || '#17212b' });
							},
						}),
					),
					el(
						PanelBody,
						{
							title: __('パネルのサイズと余白', 'suzaku-shaped-cover'),
							initialOpen: false,
							'data-suzaku-tab': 'layout',
						},
						el(ToggleControl, {
							label: __('文章パネルを全幅背景として表示する（PC）', 'suzaku-shaped-cover'),
							help: __(
								'色付きパネルを全幅にし、その上へ写真を重ねます。文章は写真の横へ自動配置されます。',
								'suzaku-shaped-cover',
							),
							checked: a.fullWidthTextPanel,
							onChange: function (value) {
								set({ fullWidthTextPanel: value });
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
						el(RangeControl, {
							label: __('内側の余白', 'suzaku-shaped-cover'),
							value: a.panelPadding,
							min: 16,
							max: 120,
							step: 4,
							onChange: function (value) {
								set({ panelPadding: value });
							},
						}),
						el(RangeControl, {
							label: __('文章パネルの最小高さ', 'suzaku-shaped-cover'),
							value: a.panelMinHeight,
							min: 160,
							max: 700,
							step: 10,
							onChange: function (value) {
								set({ panelMinHeight: value });
							},
						}),
						el(RangeControl, {
							label: __('画像との間隔（PC）', 'suzaku-shaped-cover'),
							value: a.panelGap,
							min: 0,
							max: 120,
							step: 4,
							onChange: function (value) {
								set({ panelGap: value });
							},
						}),
						el(RangeControl, {
							label: __('画像との間隔（スマホ）', 'suzaku-shaped-cover'),
							value: a.mobileGap,
							min: 0,
							max: 80,
							step: 4,
							onChange: function (value) {
								set({ mobileGap: value });
							},
						}),
						!a.fullWidthTextPanel &&
							el(ToggleControl, {
								label: __('文章パネルの横幅を個別指定する（PC）', 'suzaku-shaped-cover'),
								checked: a.customTextPanelWidth,
								onChange: function (value) {
									set({ customTextPanelWidth: value });
								},
							}),
						a.customTextPanelWidth &&
							!a.fullWidthTextPanel &&
							el(RangeControl, {
								label: __('文章パネルの横幅（PC）', 'suzaku-shaped-cover'),
								value: a.textPanelWidth,
								help: __('参考画像に近い比率は60%前後です。重なり量と併用できます。', 'suzaku-shaped-cover'),
								min: 40,
								max: 75,
								step: 1,
								onChange: function (value) {
									set({ textPanelWidth: value });
								},
							}),
					),
					el(
						PanelBody,
						{ title: __('重ね方と位置', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'layout' },
						!a.fullWidthTextPanel &&
							el(RangeControl, {
								label: __('文章パネルを画像に重ねる量（PC）', 'suzaku-shaped-cover'),
								value: a.panelOverlap,
								help: __('0で重なりなし。数値を増やすと文章パネルだけが画像側へ重なります。', 'suzaku-shaped-cover'),
								min: 0,
								max: 240,
								step: 4,
								onChange: function (value) {
									set({ panelOverlap: value });
								},
							}),
						!a.fullWidthTextPanel &&
							el(RangeControl, {
								label: __('文章パネルを画像に重ねる量（スマホ）', 'suzaku-shaped-cover'),
								value: a.mobilePanelOverlap,
								min: 0,
								max: 160,
								step: 4,
								onChange: function (value) {
									set({ mobilePanelOverlap: value });
								},
							}),
						el(RangeControl, {
							label: __('文章パネルの上下位置（PC）', 'suzaku-shaped-cover'),
							value: a.panelVerticalOffset,
							help: __('マイナスで上、プラスで下へ移動します。', 'suzaku-shaped-cover'),
							min: -200,
							max: 200,
							step: 4,
							onChange: function (value) {
								set({ panelVerticalOffset: value });
							},
						}),
						el(RangeControl, {
							label: __('文章パネルの上下位置（スマホ）', 'suzaku-shaped-cover'),
							value: a.mobilePanelVerticalOffset,
							help: __('マイナスで上、プラスで下へ移動します。', 'suzaku-shaped-cover'),
							min: -120,
							max: 120,
							step: 4,
							onChange: function (value) {
								set({ mobilePanelVerticalOffset: value });
							},
						}),
						!a.fullWidthTextPanel &&
							el(ToggleControl, {
								label: __('重なった部分で画像を手前に表示する', 'suzaku-shaped-cover'),
								help: __('オフでは文章パネルが手前、オンでは画像が手前になります。', 'suzaku-shaped-cover'),
								checked: a.imageOnTop,
								onChange: function (value) {
									set({ imageOnTop: value });
								},
							}),
					),
					el(
						PanelBody,
						{ title: __('角丸と影', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'design' },
						el(RangeControl, {
							label: __('角丸', 'suzaku-shaped-cover'),
							value: a.borderRadius,
							min: 0,
							max: 48,
							step: 2,
							onChange: function (value) {
								set({ borderRadius: value });
							},
						}),
						el(ToggleControl, {
							label: __('画像と文章パネルに影を付ける', 'suzaku-shaped-cover'),
							checked: a.panelShadow,
							onChange: function (value) {
								set({ panelShadow: value });
							},
						}),
					),
					el(
						PanelBody,
						{ title: __('ボタン', 'suzaku-shaped-cover'), initialOpen: false, 'data-suzaku-tab': 'design' },
						el(TextControl, {
							label: __('ボタン文字（空欄で非表示）', 'suzaku-shaped-cover'),
							value: a.buttonText,
							onChange: function (value) {
								set({ buttonText: value });
							},
						}),
						el(TextControl, {
							label: __('リンクURL', 'suzaku-shaped-cover'),
							value: a.buttonUrl,
							type: 'url',
							onChange: function (value) {
								set({ buttonUrl: value });
							},
						}),
						el('p', {}, __('ボタンの背景色', 'suzaku-shaped-cover')),
						el(ColorPalette, {
							colors: colors,
							value: a.buttonColor,
							onChange: function (value) {
								set({ buttonColor: value || '#17212b' });
							},
						}),
						el('p', {}, __('ボタンの文字色', 'suzaku-shaped-cover')),
						el(ColorPalette, {
							colors: colors,
							value: a.buttonTextColor,
							onChange: function (value) {
								set({ buttonTextColor: value || '#ffffff' });
							},
						}),
					),
					el(
						PanelBody,
						{
							title: __('スクロールアニメーション', 'suzaku-shaped-cover'),
							initialOpen: false,
							'data-suzaku-tab': 'motion',
						},
						el(ToggleControl, {
							label: __('画像と文章を左右からフェードイン', 'suzaku-shaped-cover'),
							checked: a.animateOnScroll,
							onChange: function (value) {
								set({ animateOnScroll: value });
							},
						}),
						a.animateOnScroll &&
							el(RangeControl, {
								label: __('アニメーション時間', 'suzaku-shaped-cover'),
								value: a.animationDuration,
								min: 300,
								max: 3000,
								step: 100,
								onChange: function (value) {
									set({ animationDuration: value });
								},
							}),
						a.animateOnScroll &&
							el(RangeControl, {
								label: __('移動距離', 'suzaku-shaped-cover'),
								value: a.animationDistance,
								min: 20,
								max: 200,
								step: 4,
								onChange: function (value) {
									set({ animationDistance: value });
								},
							}),
						a.animateOnScroll &&
							el(RangeControl, {
								label: __('開始タイミング', 'suzaku-shaped-cover'),
								value: a.animationTiming,
								help: __('数値を小さくすると早く表示されます。', 'suzaku-shaped-cover'),
								min: 0,
								max: 100,
								step: 5,
								onChange: function (value) {
									set({ animationTiming: value });
								},
							}),
						el(ToggleControl, {
							label: __('画像と文章パネルのスクロール速度を変える', 'suzaku-shaped-cover'),
							help: __('100%が通常速度です。100%未満はゆっくり、100%超は速く動きます。', 'suzaku-shaped-cover'),
							checked: a.panelParallax,
							onChange: function (value) {
								set({ panelParallax: value });
							},
						}),
						a.panelParallax &&
							el(RangeControl, {
								label: __('画像のスクロール速度', 'suzaku-shaped-cover'),
								value: a.imageScrollSpeed,
								min: 50,
								max: 150,
								step: 5,
								onChange: function (value) {
									set({ imageScrollSpeed: value });
								},
							}),
						a.panelParallax &&
							el(RangeControl, {
								label: __('文章パネルのスクロール速度', 'suzaku-shaped-cover'),
								value: a.textScrollSpeed,
								min: 50,
								max: 150,
								step: 5,
								onChange: function (value) {
									set({ textScrollSpeed: value });
								},
							}),
						a.panelParallax &&
							el(RangeControl, {
								label: __('最大移動量', 'suzaku-shaped-cover'),
								value: a.parallaxMaxOffset,
								help: __('画面端付近で動きすぎないよう、上下移動の上限を指定します。', 'suzaku-shaped-cover'),
								min: 20,
								max: 240,
								step: 10,
								onChange: function (value) {
									set({ parallaxMaxOffset: value });
								},
							}),
					),
					el(window.SuzakuEditor.TypingControls, { attributes: a, setAttributes: set, 'data-suzaku-tab': 'motion' }),
				),
				el('section', blockProps, ImagePanel(a, set, true), TextPanel(a, set, true)),
			);
		},

		save: function (props) {
			var a = props.attributes;
			var blockProps = useBlockProps.save({
				className: currentClasses(a),
				style: currentVariables(a),
				'data-typing-target': a.typingAnimation ? a.typingTarget : undefined,
				'data-typing-speed': a.typingAnimation ? a.typingSpeed : undefined,
				'data-typing-timing': a.typingAnimation ? a.typingTiming : undefined,
				'data-animation-timing': a.animationTiming,
				'data-panel-parallax': a.panelParallax ? 'true' : undefined,
				'data-image-scroll-speed': a.panelParallax ? a.imageScrollSpeed : undefined,
				'data-text-scroll-speed': a.panelParallax ? a.textScrollSpeed : undefined,
				'data-parallax-max-offset': a.panelParallax ? a.parallaxMaxOffset : undefined,
			});

			return el('section', blockProps, ImagePanel(a, null, false), TextPanel(a, null, false));
		},

		deprecated: [
			{ save: version112Save },
			{
				attributes: version18Attributes,
				migrate: function (attributes) {
					return Object.assign({}, attributes, {
						body: attributes.body === legacyDefaultBody ? '' : attributes.body,
						panelOverlap: 0,
						mobilePanelOverlap: 0,
						panelVerticalOffset: 0,
						mobilePanelVerticalOffset: 0,
						customTextPanelWidth: false,
						textPanelWidth: 60,
						fullWidthTextPanel: false,
						imageOnTop: false,
						panelParallax: false,
						imageScrollSpeed: 80,
						textScrollSpeed: 110,
						parallaxMaxOffset: 120,
					});
				},
				save: version18Save,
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
					};
					return Array.isArray(migrated)
						? [Object.assign({}, defaults, migrated[0]), migrated[1]]
						: Object.assign({}, defaults, migrated);
				},
			});
		}),
	});
})(window.wp.blocks, window.wp.blockEditor, window.wp.components, window.wp.element, window.wp.i18n);
