(function (wp, design, editor) {
	'use strict';
	var el = wp.element.createElement;
	var C = wp.components;
	var E = wp.blockEditor;
	var __ = function (text) {
		return wp.i18n.__(text, 'suzaku-shaped-cover');
	};
	var colors = [
		{ name: __('白'), color: '#ffffff' },
		{ name: __('墨'), color: '#101820' },
		{ name: __('朱'), color: '#c84332' },
		{ name: __('青緑'), color: '#558d96' },
	];
	function classes(a) {
		return (
			'spn-track spn-content-' +
			a.contentMode +
			' spn-writing-' +
			a.writingMode +
			(a.typingAnimation ? ' has-suzaku-typing' : '') +
			(a.middleImageOnly ? ' has-pin-image-only-middle' : '')
		);
	}
	function variables(a) {
		return {
			'--spn-background': design.background(a, a.backgroundColor),
			'--spn-text': a.textColor,
			'--spn-overlay': a.overlayColor,
			'--spn-overlay-opacity': a.overlayOpacity / 100,
			'--spn-image-position': a.imagePosition,
			'--spn-content-width': a.contentWidth + 'px',
			'--spn-heading-size': a.headingSize + 'px',
			'--spn-mobile-heading-size': a.mobileHeadingSize + 'px',
			'--spn-align': a.textAlign,
			'--spn-vertical-align': a.verticalAlign,
			'--spn-button': a.buttonColor,
			'--spn-button-text': a.buttonTextColor,
			'--spn-distance': a.pinDistance,
			'--spn-mobile-distance': a.mobilePinDistance,
			'--spn-top': a.topOffset + 'px',
		};
	}
	function data(a) {
		return {
			'data-pin-distance': a.pinDistance,
			'data-pin-mobile-distance': a.mobilePinDistance,
			'data-pin-mobile': a.pinOnMobile ? 'true' : 'false',
			'data-pin-top': a.topOffset,
			'data-pin-entrance': a.entranceAnimation,
			'data-pin-middle': a.middleAnimation,
			'data-pin-middle-image-only': a.middleImageOnly ? 'true' : undefined,
			'data-pin-exit': a.exitAnimation,
			'data-pin-entrance-share': a.entranceShare,
			'data-pin-exit-share': a.exitShare,
			'data-pin-strength': a.animationStrength,
			'data-typing-target': a.typingAnimation ? a.typingTarget : undefined,
			'data-typing-speed': a.typingAnimation ? a.typingSpeed : undefined,
			'data-typing-timing': a.typingAnimation ? a.typingTiming : undefined,
		};
	}
	function content(a, set) {
		var editing = Boolean(set);
		function text(key, tag, label) {
			return editing
				? el(E.RichText, {
						tagName: tag,
						className: 'spn-' + key,
						value: a[key],
						placeholder: __(label),
						onChange: function (value) {
							var next = {};
							next[key] = value;
							set(next);
						},
					})
				: el(E.RichText.Content, { tagName: tag, className: 'spn-' + key, value: a[key] });
		}
		return el(
			'div',
			{ className: 'spn-stage' },
			el(
				'div',
				{ className: 'spn-scene' },
				a.contentMode !== 'text-only' &&
					a.imageUrl &&
					el('img', { className: 'spn-image', src: a.imageUrl, alt: a.imageAlt || '', decoding: 'async' }),
				a.contentMode !== 'image-only' && el('div', { className: 'spn-overlay', 'aria-hidden': 'true' }),
				a.contentMode !== 'image-only' &&
					el(
						'div',
						{ className: 'spn-copy' },
						text('heading', 'p', '見出しを入力…'),
						text('body', 'div', '本文を入力…'),
						a.buttonText &&
							el('a', { className: 'spn-button', href: editing ? undefined : a.buttonUrl || '#' }, a.buttonText),
					),
			),
		);
	}
	function panel(title, tab, children) {
		return el(C.PanelBody, { title: __(title), initialOpen: true, 'data-suzaku-tab': tab }, children);
	}
	function field(a, set, Component, label, key, extra) {
		return el(
			Component,
			Object.assign(
				{
					key: key,
					label: __(label),
					value: a[key],
					onChange: function (value) {
						var next = {};
						next[key] = value;
						set(next);
					},
				},
				extra || {},
			),
		);
	}
	function color(a, set, label, key) {
		return el(
			'div',
			{ key: key, className: 'spn-color-control' },
			el('p', {}, __(label)),
			field(a, set, editor.CompactColorPalette, label, key, { colors: colors, 'aria-label': __(label) }),
		);
	}
	wp.blocks.registerBlockType('suzaku/pinned-box', {
		edit: function (props) {
			var a = props.attributes,
				set = props.setAttributes;
			var preview = wp.element.useState(50),
				position = preview[0],
				setPosition = preview[1];
			var blockProps = E.useBlockProps(
				Object.assign(
					{
						className: classes(a) + ' is-editor-preview',
						style: Object.assign(variables(a), design.pinFrame(a, position / 100)),
					},
					data(a),
				),
			);
			return el(
				wp.element.Fragment,
				{},
				el(
					editor.Inspector,
					{},
					panel('背景と画像', 'design', [
						el(editor.BackgroundControls, {
							key: 'background',
							attributes: a,
							setAttributes: set,
							colorKey: 'backgroundColor',
							colors: colors,
							fallback: '#101820',
						}),
						el(
							E.MediaUploadCheck,
							{ key: 'media' },
							el(E.MediaUpload, {
								allowedTypes: ['image'],
								value: a.imageId,
								onSelect: function (media) {
									set({ imageUrl: media.url, imageId: media.id, imageAlt: media.alt || '' });
								},
								render: function (upload) {
									return el(
										C.Button,
										{ variant: 'secondary', onClick: upload.open },
										a.imageUrl ? __('画像を変更') : __('画像を選択'),
									);
								},
							}),
						),
						a.imageUrl &&
							el(
								C.Button,
								{
									key: 'remove',
									isDestructive: true,
									onClick: function () {
										set({ imageUrl: '', imageId: undefined, imageAlt: '' });
									},
								},
								__('画像を削除'),
							),
						field(a, set, C.TextControl, '画像の代替テキスト', 'imageAlt'),
						field(a, set, C.TextControl, '画像の表示位置（例: 50% 50%）', 'imagePosition'),
						color(a, set, 'オーバーレイ色', 'overlayColor'),
						field(a, set, C.RangeControl, 'オーバーレイ濃度', 'overlayOpacity', { min: 0, max: 100 }),
					]),
					panel('文字とボタン', 'design', [
						color(a, set, '文字色', 'textColor'),
						field(a, set, C.RangeControl, 'PCの見出しサイズ', 'headingSize', { min: 24, max: 120, step: 2 }),
						field(a, set, C.RangeControl, 'スマホの見出しサイズ', 'mobileHeadingSize', { min: 20, max: 72, step: 2 }),
						field(a, set, C.SelectControl, '文字方向', 'writingMode', {
							options: [
								{ label: __('横書き'), value: 'horizontal-tb' },
								{ label: __('縦書き（右から左）'), value: 'vertical-rl' },
								{ label: __('縦書き（左から右）'), value: 'vertical-lr' },
							],
						}),
						field(a, set, C.TextControl, 'ボタンの文字', 'buttonText'),
						field(a, set, C.TextControl, 'ボタンURL', 'buttonUrl'),
						color(a, set, 'ボタン背景色', 'buttonColor'),
						color(a, set, 'ボタン文字色', 'buttonTextColor'),
					]),
					panel('表示と配置', 'layout', [
						field(a, set, C.SelectControl, '表示内容', 'contentMode', {
							options: [
								{ label: __('画像＋文字'), value: 'image-text' },
								{ label: __('文字のみ'), value: 'text-only' },
								{ label: __('画像のみ'), value: 'image-only' },
							],
						}),
						field(a, set, C.RangeControl, '文字コンテナの幅', 'contentWidth', { min: 480, max: 1600, step: 20 }),
						field(a, set, C.SelectControl, '文字揃え', 'textAlign', {
							options: [
								{ label: __('左揃え'), value: 'left' },
								{ label: __('中央揃え'), value: 'center' },
								{ label: __('右揃え'), value: 'right' },
							],
						}),
						field(a, set, C.SelectControl, '上下の配置', 'verticalAlign', {
							options: [
								{ label: __('上'), value: 'start' },
								{ label: __('中央'), value: 'center' },
								{ label: __('下'), value: 'end' },
							],
						}),
						field(a, set, C.RangeControl, '固定ヘッダーの高さ（px）', 'topOffset', {
							min: 0,
							max: 160,
							step: 4,
							help: __('固定ヘッダーが重なる場合に調整します。WordPressの固定管理バーは自動で考慮します。'),
						}),
					]),
					panel('ピン止めの長さ', 'motion', [
						field(a, set, C.RangeControl, 'PCのスクロール距離（画面高さの%）', 'pinDistance', {
							min: 100,
							max: 600,
							step: 20,
							help: __('240で画面高さ2.4画面分、同じ場所に留まります。'),
						}),
						el(C.ToggleControl, {
							key: 'mobile',
							label: __('スマホでもピン止めする'),
							checked: a.pinOnMobile,
							onChange: function (value) {
								set({ pinOnMobile: value });
							},
						}),
						a.pinOnMobile &&
							field(a, set, C.RangeControl, 'スマホのスクロール距離（画面高さの%）', 'mobilePinDistance', {
								min: 100,
								max: 400,
								step: 20,
							}),
					]),
					panel('登場・中間・退出', 'motion', [
						field(a, set, C.SelectControl, '登場アニメーション', 'entranceAnimation', {
							options: design.pinAnimations.entrance.map(function (option) {
								return { value: option[0], label: __(option[1]) };
							}),
						}),
						field(a, set, C.SelectControl, '中間アニメーション', 'middleAnimation', {
							options: design.pinAnimations.middle.map(function (option) {
								return { value: option[0], label: __(option[1]) };
							}),
							help: __('上下左右への移動は、あらかじめ拡大した状態から拡大率を保って行います。'),
						}),
						el(C.ToggleControl, {
							key: 'middle-image-only',
							label: __('中間は画像だけを動かす'),
							checked: a.middleImageOnly,
							help: __(
								'文字・ボタンは中間で静止します。登場・退出は全体に適用します。画像がない場合、中間は静止します。',
							),
							onChange: function (value) {
								set({ middleImageOnly: value });
							},
						}),
						field(a, set, C.SelectControl, '退出アニメーション', 'exitAnimation', {
							options: design.pinAnimations.exit.map(function (option) {
								return { value: option[0], label: __(option[1]) };
							}),
						}),
						field(a, set, C.RangeControl, '登場に使う割合（%）', 'entranceShare', { min: 5, max: 40, step: 5 }),
						field(a, set, C.RangeControl, '退出に使う割合（%）', 'exitShare', {
							min: 5,
							max: 40,
							step: 5,
							help: __('残りの割合が中間です。中間を「そのまま留まる」にすると、完全に静止します。'),
						}),
						field(a, set, C.RangeControl, '動きの強さ', 'animationStrength', { min: 0, max: 100, step: 5 }),
						el(C.RangeControl, {
							key: 'preview',
							label: __('演出プレビュー（0〜100%）'),
							value: position,
							min: 0,
							max: 100,
							step: 1,
							onChange: setPosition,
							help: __('スクロール位置を動かして演出を確認できます。文章の編集は20〜80%で行ってください。'),
						}),
					]),
					el(editor.TypingControls, { attributes: a, setAttributes: set, 'data-suzaku-tab': 'motion' }),
				),
				el('section', blockProps, content(a, set)),
			);
		},
		save: function (props) {
			var a = props.attributes;
			var blockProps = E.useBlockProps.save(Object.assign({ className: classes(a), style: variables(a) }, data(a)));
			return el('section', blockProps, content(a, null));
		},
	});
})(window.wp, window.SuzakuDesign, window.SuzakuEditor);
