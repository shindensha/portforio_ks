(function (wp, design) {
	'use strict';
	var el = wp.element.createElement;
	var C = wp.components;
	var __ = function (text) {
		return wp.i18n.__(text, 'suzaku-shaped-cover');
	};

	function palette(label, value, key, set, colors, fallback) {
		return el(
			'div',
			{ className: 'suzaku-color-control' },
			el('p', { className: 'suzaku-control-label' }, label),
			el(CompactColorPalette, {
				colors: colors,
				value: value,
				'aria-label': label,
				onChange: function (next) {
					var change = {};
					change[key] = next || fallback;
					set(change);
				},
			}),
		);
	}

	function CompactColorPalette(props) {
		return el(C.Dropdown, {
			className: 'suzaku-color-dropdown',
			renderToggle: function (state) {
				return el(
					C.Button,
					{
						className: 'suzaku-color-trigger',
						onClick: state.onToggle,
						'aria-expanded': state.isOpen,
						'aria-label': props['aria-label'] || __('色を変更'),
					},
					el('span', {
						className: 'suzaku-color-chip',
						'aria-hidden': true,
						style: { background: design.background({}, props.value) },
					}),
					el('span', {}, props.value || __('色を選択')),
				);
			},
			renderContent: function () {
				return el('div', { className: 'suzaku-color-popover' }, el(C.ColorPalette, props));
			},
		});
	}

	function BackgroundControls(props) {
		var a = props.attributes;
		var set = props.setAttributes;
		var mode = a.backgroundMode || 'solid';
		var primary = a[props.colorKey];
		return el(
			'div',
			{ className: 'suzaku-background-controls' },
			el(C.SelectControl, {
				label: __('背景の塗り方'),
				value: mode,
				options: [
					{ label: __('単色'), value: 'solid' },
					{ label: __('グラデーション'), value: 'gradient' },
					{ label: __('2色パターン'), value: 'two-tone' },
				],
				onChange: function (value) {
					set({ backgroundMode: value });
				},
			}),
			el('div', {
				className: 'suzaku-background-swatch',
				role: 'img',
				'aria-label': __('背景色のプレビュー'),
				style: { background: design.background(a, primary) },
			}),
			palette(mode === 'solid' ? __('背景色') : __('色1'), primary, props.colorKey, set, props.colors, props.fallback),
			mode !== 'solid' && palette(__('色2'), a.backgroundColor2, 'backgroundColor2', set, props.colors, '#c84332'),
			mode === 'gradient' &&
				el(C.SelectControl, {
					label: __('グラデーションの種類'),
					value: a.backgroundGradientType,
					options: [
						{ label: __('線形'), value: 'linear' },
						{ label: __('放射状'), value: 'radial' },
					],
					onChange: function (value) {
						set({ backgroundGradientType: value });
					},
				}),
			mode === 'two-tone' &&
				el(C.SelectControl, {
					label: __('2色パターン'),
					value: a.backgroundPattern,
					options: [
						{ label: __('2色分割'), value: 'split' },
						{ label: __('ストライプ'), value: 'stripes' },
						{ label: __('市松模様'), value: 'checkerboard' },
					],
					onChange: function (value) {
						set({ backgroundPattern: value });
					},
				}),
			mode !== 'solid' &&
				(mode !== 'gradient' || a.backgroundGradientType !== 'radial') &&
				(mode !== 'two-tone' || a.backgroundPattern !== 'checkerboard') &&
				el(C.RangeControl, {
					label: __('角度（°）'),
					value: a.backgroundAngle,
					min: 0,
					max: 360,
					onChange: function (value) {
						set({ backgroundAngle: value });
					},
				}),
			mode === 'two-tone' &&
				(!a.backgroundPattern || a.backgroundPattern === 'split') &&
				el(C.RangeControl, {
					label: __('色の境目（%）'),
					value: a.backgroundSplit,
					min: 0,
					max: 100,
					onChange: function (value) {
						set({ backgroundSplit: value });
					},
				}),
			mode === 'two-tone' &&
				a.backgroundPattern &&
				a.backgroundPattern !== 'split' &&
				el(C.RangeControl, {
					label: __('模様の大きさ（px）'),
					value: a.backgroundPatternSize,
					min: 8,
					max: 200,
					onChange: function (value) {
						set({ backgroundPatternSize: value });
					},
				}),
		);
	}

	function ShapeControls(props) {
		var a = props.attributes;
		var set = props.setAttributes;
		function change(key, value) {
			var next = {};
			next[key] = value;
			set(next);
		}
		function edge(position) {
			var key = position === 'top' ? 'topShape' : 'shape';
			var shape = a[key];
			return el(
				'fieldset',
				{ className: 'suzaku-shape-settings', key: key },
				el('legend', {}, position === 'top' ? __('上端') : __('下端')),
				el(
					'div',
					{ className: 'suzaku-shape-grid' },
					design.shapes.map(function (item) {
						return el(
							C.Button,
							{
								key: item[0],
								className: 'suzaku-shape-choice',
								isPressed: shape === item[0],
								'aria-label': item[1],
								onClick: function () {
									change(key, item[0]);
								},
							},
							el('span', {
								className: 'suzaku-shape-icon',
								'aria-hidden': true,
								style: {
									WebkitMaskImage: design.mask(item[0], 'bottom', 'normal', 100, false, false),
									maskImage: design.mask(item[0], 'bottom', 'normal', 100, false, false),
								},
							}),
							__(item[1]),
						);
					}),
				),
				shape !== 'none' &&
					el(
						wp.element.Fragment,
						{},
						el('div', {
							className: 'suzaku-edge-preview',
							'aria-hidden': true,
							style: {
								WebkitMaskImage: design.mask(
									shape,
									position,
									a[key + 'Direction'],
									a[key + 'Width'],
									a[key + 'Flip'],
									a[key + 'Invert'],
								),
								maskImage: design.mask(
									shape,
									position,
									a[key + 'Direction'],
									a[key + 'Width'],
									a[key + 'Flip'],
									a[key + 'Invert'],
								),
							},
						}),
						el(C.RangeControl, {
							label: __('高さ（px / 基準幅1440px）'),
							value: a[key + 'Height'],
							min: 0,
							max: 500,
							onChange: function (value) {
								change(key + 'Height', value);
							},
						}),
						el(C.RangeControl, {
							label: __('スマホの高さ（px・0で自動）'),
							value: a[key + 'MobileHeight'],
							min: 0,
							max: 500,
							onChange: function (value) {
								change(key + 'MobileHeight', value);
							},
						}),
						el(C.RangeControl, {
							label: __('幅（%）'),
							value: a[key + 'Width'],
							min: 100,
							max: 300,
							help: __('大きくすると形状を横に広げて、中央を表示します。'),
							onChange: function (value) {
								change(key + 'Width', value);
							},
						}),
						el(C.SelectControl, {
							label: __('向き'),
							value: a[key + 'Direction'],
							options: [
								{ label: __('通常'), value: 'normal' },
								{ label: __('逆向き'), value: 'inverse' },
							],
							onChange: function (value) {
								change(key + 'Direction', value);
							},
						}),
						el(C.ToggleControl, {
							label: __('左右反転'),
							checked: a[key + 'Flip'],
							onChange: function (value) {
								change(key + 'Flip', value);
							},
						}),
						el(C.ToggleControl, {
							label: __('上下反転'),
							checked: a[key + 'Invert'],
							onChange: function (value) {
								change(key + 'Invert', value);
							},
						}),
					),
			);
		}
		return el(
			C.PanelBody,
			{ title: __('境界線の形状'), initialOpen: false },
			el(C.ToggleControl, {
				label: __('画面幅に合わせて高さを調整'),
				checked: a.shapeResponsive !== false,
				help: __('幅広画面では大きく、スマホでは控えめに表示します。オフでは指定pxで固定します。'),
				onChange: function (value) {
					set({ shapeResponsive: value });
				},
			}),
			el(
				C.TabPanel,
				{
					className: 'suzaku-edge-tabs',
					initialTabName: 'bottom',
					tabs: [
						{ name: 'bottom', title: __('下端') },
						{ name: 'top', title: __('上端') },
					],
				},
				function (tab) {
					return edge(tab.name);
				},
			),
			el(
				'p',
				{ className: 'suzaku-settings-help' },
				__('連結する上下端は、形・高さ・幅・反転を同じ値に揃えてください。'),
			),
		);
	}

	function TypingControls(props) {
		var a = props.attributes;
		var set = props.setAttributes;
		return el(
			C.PanelBody,
			{ title: __('タイピングアニメーション'), initialOpen: false, 'data-suzaku-tab': 'motion' },
			el(C.ToggleControl, {
				label: __('文字を1文字ずつ表示'),
				checked: a.typingAnimation,
				onChange: function (value) {
					set({ typingAnimation: value });
				},
			}),
			a.typingAnimation &&
				el(C.SelectControl, {
					label: __('タイピングの対象'),
					value: a.typingTarget,
					options: [
						{ label: __('見出しと本文'), value: 'both' },
						{ label: __('見出しのみ'), value: 'heading' },
						{ label: __('本文のみ'), value: 'body' },
					],
					onChange: function (value) {
						set({ typingTarget: value });
					},
				}),
			a.typingAnimation &&
				el(C.RangeControl, {
					label: __('1文字の時間（ミリ秒）'),
					value: a.typingSpeed,
					help: __('小さいほど速く表示します。長い文章も最長12秒で表示を完了します。'),
					min: 10,
					max: 150,
					step: 5,
					onChange: function (value) {
						set({ typingSpeed: value });
					},
				}),
			a.typingAnimation &&
				el(C.RangeControl, {
					label: __('タイピング開始の遅さ'),
					value: a.typingTiming,
					help: __('画面に入ると1回再生します。ホバー表示と併用するとマウスオーバー時に開始します。'),
					min: 0,
					max: 100,
					step: 5,
					onChange: function (value) {
						set({ typingTiming: value });
					},
				}),
		);
	}

	function Inspector(props) {
		var tabs = [
			{ name: 'design', title: __('デザイン') },
			{ name: 'layout', title: __('配置') },
			{ name: 'motion', title: __('動き') },
		];
		var children = wp.element.Children.toArray(props.children);
		return el(
			wp.blockEditor.InspectorControls,
			{},
			el(
				'div',
				{ className: 'suzaku-inspector' },
				el(C.TabPanel, { className: 'suzaku-settings-tabs', tabs: tabs }, function (tab) {
					return children.filter(function (panel) {
						return (panel.props['data-suzaku-tab'] || 'design') === tab.name;
					});
				}),
			),
		);
	}

	function useShapePreview() {
		var stop = wp.element.useRef(null);
		var previewNode = wp.element.useRef(null);
		wp.element.useEffect(function () {
			if (previewNode.current) {
				design.updateSpacing(previewNode.current);
			}
		});
		wp.element.useEffect(function () {
			return function () {
				if (stop.current) {
					stop.current();
				}
			};
		}, []);
		return wp.element.useCallback(function (node) {
			previewNode.current = node;
			if (stop.current) {
				stop.current();
				stop.current = null;
			}
			if (node) {
				stop.current = design.observeWidth(node);
			}
		}, []);
	}

	// Explicit snapshots are required: deprecated definitions do not inherit attributes/supports.
	window.SuzakuEditor = {
		Inspector: Inspector,
		ShapeControls: ShapeControls,
		BackgroundControls: BackgroundControls,
		CompactColorPalette: CompactColorPalette,
		useShapePreview: useShapePreview,
		TypingControls: TypingControls,
	};
})(window.wp, window.SuzakuDesign);
