( function ( blocks, element, components, blockEditor, i18n ) {
	'use strict';

	var el = element.createElement;
	var useState = element.useState;
	var registerBlockType = blocks.registerBlockType;
	var InspectorControls = blockEditor.InspectorControls;
	var BlockControls = blockEditor.BlockControls;
	var RichText = blockEditor.RichText;
	var useBlockProps = blockEditor.useBlockProps;
	var PanelBody = components.PanelBody;
	var Button = components.Button;
	var ButtonGroup = components.ButtonGroup;
	var ToolbarGroup = components.ToolbarGroup;
	var ToolbarButton = components.ToolbarButton;
	var ColorPalette = components.ColorPalette;
	var BaseControl = components.BaseControl;
	var SelectControl = components.SelectControl;
	var TextControl = components.TextControl;
	var __ = i18n.__;

	var settings = window.mjhSettings || {};
	var globalKey = settings.keyColor || '#2563eb';
	var globalSub = settings.subColor || '#06b6d4';
	var globalAnim = settings.animation || 'none';
	var animationLabels = settings.animations || { none: 'なし' };

	var categories = [
		{ value: 'all', name: 'すべて' },
		{ value: 'shape', name: '図形' },
		{ value: 'number', name: 'ナンバー' },
		{ value: 'line', name: 'ライン' },
		{ value: 'box', name: 'ボックス' }
	];

	var designs = [
		{ value: 'left-line', name: '左ライン', cat: 'line' },
		{ value: 'underline', name: 'アクセント下線', cat: 'line' },
		{ value: 'double-line', name: 'ダブルライン', cat: 'line' },
		{ value: 'modern-frame', name: 'モダンフレーム', cat: 'box' },
		{ value: 'ribbon', name: 'リボン', cat: 'box' },
		{ value: 'brackets', name: 'ブラケット', cat: 'box' },
		{ value: 'dot-line', name: 'ドットライン', cat: 'line' },
		{ value: 'corner', name: 'コーナー', cat: 'box' },
		{ value: 'center-line', name: 'センターライン', cat: 'line' },
		{ value: 'level-label', name: 'レベルラベル', cat: 'number' },
		{ value: 'circle-accent', name: 'サークル 〇', cat: 'shape', isNew: true },
		{ value: 'ring-number', name: 'リングナンバー', cat: 'number', isNew: true, counted: true },
		{ value: 'triangle', name: 'トライアングル △', cat: 'shape', isNew: true },
		{ value: 'diamond', name: 'ダイヤモンド ◇', cat: 'shape', isNew: true },
		{ value: 'square-stack', name: 'スクエア □', cat: 'shape', isNew: true },
		{ value: 'hexagon-number', name: 'ヘキサゴン ⬡', cat: 'number', isNew: true, counted: true },
		{ value: 'big-number', name: 'ビッグナンバー', cat: 'number', isNew: true, counted: true },
		{ value: 'step-label', name: 'ステップ', cat: 'number', isNew: true, counted: true, label: 'STEP' },
		{ value: 'shapes-trio', name: '○△□ ジオメトリック', cat: 'shape', isNew: true },
		{ value: 'slash', name: 'スラッシュ', cat: 'shape', isNew: true },
		{ value: 'stripe-band', name: 'ストライプ', cat: 'line', isNew: true },
		{ value: 'gradient-band', name: 'グラデーション', cat: 'box', isNew: true },
		{ value: 'neo-brutal', name: 'ネオブルータル', cat: 'box', isNew: true },
		{ value: 'glow-line', name: 'グローライン', cat: 'line', isNew: true },
		{ value: 'orbit', name: 'オービット', cat: 'shape', isNew: true },
		{ value: 'tag-number', name: 'タグナンバー', cat: 'number', isNew: true, counted: true, label: 'POINT' },
		{ value: 'frame-offset', name: 'オフセット枠', cat: 'box', isNew: true },
		{ value: 'chapter', name: 'チャプター', cat: 'number', isNew: true, counted: true, label: 'CHAPTER' },
		{ value: 'bubble', name: '吹き出し', cat: 'box', isNew: true },
		{ value: 'marker', name: 'マーカー', cat: 'line', isNew: true }
	];

	var themes = [
		{ name: 'オーシャン', key: '#2563eb', sub: '#06b6d4' },
		{ name: 'サンセット', key: '#f43f5e', sub: '#f59e0b' },
		{ name: 'フォレスト', key: '#15803d', sub: '#a3e635' },
		{ name: 'グレープ', key: '#7c3aed', sub: '#ec4899' },
		{ name: 'シトラス', key: '#ea580c', sub: '#facc15' },
		{ name: 'ミント', key: '#0d9488', sub: '#5eead4' },
		{ name: 'ネイビーゴールド', key: '#1e3a8a', sub: '#d4a017' },
		{ name: 'モノトーン', key: '#1f2937', sub: '#9ca3af' }
	];

	var colors = [
		{ name: 'ブルー', color: '#2563eb' },
		{ name: 'スカイ', color: '#0284c7' },
		{ name: 'シアン', color: '#06b6d4' },
		{ name: 'ティール', color: '#0f766e' },
		{ name: 'グリーン', color: '#16a34a' },
		{ name: 'ライム', color: '#a3e635' },
		{ name: 'イエロー', color: '#facc15' },
		{ name: 'アンバー', color: '#d97706' },
		{ name: 'オレンジ', color: '#ea580c' },
		{ name: 'ローズ', color: '#e11d48' },
		{ name: 'ピンク', color: '#ec4899' },
		{ name: 'パープル', color: '#7c3aed' },
		{ name: 'ネイビー', color: '#1e3a8a' },
		{ name: 'チャコール', color: '#334155' }
	];

	function findDesign( value ) {
		for ( var i = 0; i < designs.length; i++ ) {
			if ( designs[ i ].value === value ) {
				return designs[ i ];
			}
		}
		return designs[ 0 ];
	}

	function HeadingIcon() {
		return el(
			'svg',
			{ width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', xmlns: 'http://www.w3.org/2000/svg' },
			el( 'path', { d: 'M5 5v14M5 12h9M14 5v14', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' } ),
			el( 'circle', { cx: 19.5, cy: 7.5, r: 2.5, stroke: 'currentColor', strokeWidth: 1.5 } ),
			el( 'path', { d: 'M19.5 13l3 5h-6z', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' } )
		);
	}

	/** Inner parts shared by the block and the picker previews. */
	function headingParts( numProps, textNode ) {
		return [
			el( 'span', { key: 'a', className: 'mjh-deco mjh-deco--a', 'aria-hidden': true } ),
			el( 'span', { key: 'b', className: 'mjh-deco mjh-deco--b', 'aria-hidden': true } ),
			el( 'span', Object.assign( { key: 'n', className: 'mjh-heading__num', 'aria-hidden': true }, numProps ) ),
			textNode
		];
	}

	function DesignPicker( props ) {
		var catState = useState( 'all' );
		var cat = catState[ 0 ];
		var setCat = catState[ 1 ];
		var previewStyle = { '--mjh-accent': props.accent, '--mjh-sub': props.sub };

		return el(
			BaseControl,
			{ label: __( 'デザイン', 'midashi-designs' ), className: 'mjh-design-control' },
			el(
				'div',
				{ className: 'mjh-design-tabs' },
				categories.map( function ( item ) {
					return el( Button, {
						key: item.value,
						className: 'mjh-design-tab' + ( cat === item.value ? ' is-active' : '' ),
						onClick: function () { setCat( item.value ); }
					}, item.name );
				} )
			),
			el(
				'div',
				{ className: 'mjh-design-picker' },
				designs.filter( function ( item ) {
					return cat === 'all' || item.cat === cat;
				} ).map( function ( item ) {
					return el(
						Button,
						{
							key: item.value,
							className: 'mjh-design-option' + ( props.value === item.value ? ' is-selected' : '' ),
							onClick: function () { props.onChange( item.value ); },
							'aria-pressed': props.value === item.value,
							label: item.name
						},
						el(
							'div',
							{ className: 'mjh-design-option__preview', 'aria-hidden': true },
							el(
								'div',
								{
									className: 'mjh-heading-wrap mjh-style-' + item.value + ( item.counted ? ' mjh-counted' : '' ),
									'data-level': 'H2',
									style: previewStyle
								},
								el( 'div', { className: 'mjh-heading' },
									headingParts( { 'data-num': '01' }, el( 'span', { key: 't', className: 'mjh-heading__text' }, '見出し' ) )
								)
							)
						),
						el( 'span', { className: 'mjh-design-option__name' },
							item.name,
							item.isNew ? el( 'em', { className: 'mjh-new-badge' }, 'NEW' ) : null
						)
					);
				} )
			)
		);
	}

	function ThemePicker( props ) {
		return el(
			'div',
			{ className: 'mjh-theme-picker' },
			themes.map( function ( theme ) {
				var active = props.accent === theme.key && props.sub === theme.sub;
				return el( Button, {
					key: theme.name,
					className: 'mjh-theme-option' + ( active ? ' is-selected' : '' ),
					label: theme.name,
					showTooltip: true,
					onClick: function () { props.onChange( theme ); }
				}, el( 'span', {
					className: 'mjh-theme-swatch',
					style: { background: 'linear-gradient(135deg,' + theme.key + ' 50%,' + theme.sub + ' 50%)' }
				} ) );
			} )
		);
	}

	registerBlockType( 'midashi-designs/design-heading', {
		apiVersion: 2,
		title: __( 'デザイン見出し', 'midashi-designs' ),
		description: __( '30種類の装飾・キーカラー・自動連番・登場アニメーションに対応したH2・H3・H4見出しです。', 'midashi-designs' ),
		category: 'design',
		icon: HeadingIcon,
		keywords: [ __( '見出し', 'midashi-designs' ), __( 'heading', 'midashi-designs' ), __( '装飾', 'midashi-designs' ), __( 'アニメーション', 'midashi-designs' ) ],
		attributes: {
			content: { type: 'string', default: '' },
			level: { type: 'number', default: 2 },
			design: { type: 'string', default: 'left-line' },
			accentColor: { type: 'string', default: '' },
			subColor: { type: 'string', default: '' },
			animation: { type: 'string', default: '' },
			number: { type: 'string', default: '' },
			numberLabel: { type: 'string', default: '' }
		},
		supports: { anchor: true, customClassName: true, html: false },

		edit: function ( props ) {
			var attributes = props.attributes;
			var setAttributes = props.setAttributes;
			var replayState = useState( 0 );
			var replay = replayState[ 0 ];
			var setReplay = replayState[ 1 ];

			var level = attributes.level || 2;
			var design = attributes.design || 'left-line';
			var designInfo = findDesign( design );
			var accentColor = attributes.accentColor || '';
			var subColor = attributes.subColor || '';
			var resolvedAccent = accentColor || globalKey;
			var resolvedSub = subColor || globalSub;
			var animation = attributes.animation || '';
			var resolvedAnim = animation || globalAnim;
			var tagName = 'h' + level;

			var className = 'mjh-heading-wrap mjh-style-' + design;
			if ( designInfo.counted ) {
				className += ' mjh-counted';
			}
			if ( resolvedAnim && resolvedAnim !== 'none' ) {
				className += ' mjh-anim mjh-anim-' + resolvedAnim + ' is-inview';
			}

			var style = {};
			if ( accentColor ) {
				style[ '--mjh-accent' ] = accentColor;
			}
			if ( subColor ) {
				style[ '--mjh-sub' ] = subColor;
			}

			var blockProps = useBlockProps( {
				className: className,
				style: style,
				'data-level': 'H' + level
			} );

			var numProps = {};
			if ( designInfo.counted && attributes.number ) {
				numProps[ 'data-num' ] = attributes.number;
			}
			if ( designInfo.counted && attributes.numberLabel ) {
				numProps[ 'data-label' ] = attributes.numberLabel;
			}

			var animOptions = [ {
				label: __( 'サイト設定に従う', 'midashi-designs' ) + '（' + ( animationLabels[ globalAnim ] || globalAnim ) + '）',
				value: ''
			} ];
			Object.keys( animationLabels ).forEach( function ( key ) {
				animOptions.push( { label: animationLabels[ key ], value: key } );
			} );

			var colorDefaultNote = function ( isSet ) {
				return isSet ? __( '個別に指定中', 'midashi-designs' ) : __( 'サイトのキーカラー設定を使用中', 'midashi-designs' );
			};

			return el(
				element.Fragment,
				null,
				el(
					BlockControls,
					null,
					el(
						ToolbarGroup,
						{ label: __( '見出しレベル', 'midashi-designs' ) },
						[ 2, 3, 4 ].map( function ( item ) {
							return el( ToolbarButton, {
								key: item,
								label: 'H' + item,
								text: 'H' + item,
								isPressed: level === item,
								onClick: function () { setAttributes( { level: item } ); }
							} );
						} )
					)
				),
				el(
					InspectorControls,
					null,
					el(
						PanelBody,
						{ title: __( '見出し設定', 'midashi-designs' ), initialOpen: true },
						el( BaseControl, { label: __( '見出しレベル', 'midashi-designs' ) },
							el( ButtonGroup, { className: 'mjh-level-picker' },
								[ 2, 3, 4 ].map( function ( item ) {
									return el( Button, {
										key: item,
										variant: level === item ? 'primary' : 'secondary',
										onClick: function () { setAttributes( { level: item } ); }
									}, 'H' + item );
								} )
							)
						),
						el( DesignPicker, {
							value: design,
							accent: resolvedAccent,
							sub: resolvedSub,
							onChange: function ( value ) { setAttributes( { design: value } ); }
						} )
					),
					designInfo.counted ? el(
						PanelBody,
						{ title: __( 'ナンバー', 'midashi-designs' ), initialOpen: true },
						el( TextControl, {
							label: __( '番号', 'midashi-designs' ),
							help: __( '空欄で自動連番（01, 02…）。H2ごと・H3ごとにリセットされます。「A」「Q」なども入力できます。', 'midashi-designs' ),
							value: attributes.number,
							maxLength: 8,
							onChange: function ( value ) { setAttributes( { number: value } ); }
						} ),
						designInfo.label ? el( TextControl, {
							label: __( 'ラベル', 'midashi-designs' ),
							help: __( '空欄で「', 'midashi-designs' ) + designInfo.label + __( '」。', 'midashi-designs' ),
							value: attributes.numberLabel,
							placeholder: designInfo.label,
							maxLength: 16,
							onChange: function ( value ) { setAttributes( { numberLabel: value } ); }
						} ) : null
					) : null,
					el(
						PanelBody,
						{ title: __( 'カラー', 'midashi-designs' ), initialOpen: true },
						el( BaseControl, { label: __( 'カラーテーマ', 'midashi-designs' ) },
							el( ThemePicker, {
								accent: accentColor,
								sub: subColor,
								onChange: function ( theme ) { setAttributes( { accentColor: theme.key, subColor: theme.sub } ); }
							} )
						),
						el( BaseControl, { label: __( 'キーカラー', 'midashi-designs' ), help: colorDefaultNote( !! accentColor ) },
							el( ColorPalette, {
								colors: colors,
								value: accentColor || undefined,
								onChange: function ( value ) { setAttributes( { accentColor: value || '' } ); },
								disableCustomColors: false,
								clearable: true
							} )
						),
						el( BaseControl, { label: __( 'サブカラー', 'midashi-designs' ), help: colorDefaultNote( !! subColor ) },
							el( ColorPalette, {
								colors: colors,
								value: subColor || undefined,
								onChange: function ( value ) { setAttributes( { subColor: value || '' } ); },
								disableCustomColors: false,
								clearable: true
							} )
						),
						( accentColor || subColor ) ? el( Button, {
							variant: 'secondary',
							isSmall: true,
							onClick: function () { setAttributes( { accentColor: '', subColor: '' } ); }
						}, __( 'サイトのキーカラーに戻す', 'midashi-designs' ) ) : null
					),
					el(
						PanelBody,
						{ title: __( '登場アニメーション', 'midashi-designs' ), initialOpen: true },
						el( SelectControl, {
							label: __( 'アニメーション', 'midashi-designs' ),
							help: __( '文字と装飾が別々のタイミング・動きで登場します。公開ページでは画面に入ったときに再生されます。', 'midashi-designs' ),
							value: animation,
							options: animOptions,
							onChange: function ( value ) {
								setAttributes( { animation: value } );
								setReplay( replay + 1 );
							}
						} ),
						el( Button, {
							variant: 'secondary',
							disabled: resolvedAnim === 'none',
							onClick: function () { setReplay( replay + 1 ); }
						}, __( '▶ プレビュー再生', 'midashi-designs' ) )
					)
				),
				el(
					'div',
					blockProps,
					el(
						tagName,
						{ className: 'mjh-heading', key: 'replay-' + replay },
						headingParts( numProps, el( RichText, {
							key: 't',
							tagName: 'span',
							className: 'mjh-heading__text',
							value: attributes.content,
							allowedFormats: [ 'core/bold', 'core/italic', 'core/strikethrough' ],
							onChange: function ( value ) { setAttributes( { content: value } ); },
							placeholder: __( '見出しを入力…', 'midashi-designs' )
						} ) )
					)
				)
			);
		},

		save: function () {
			return null;
		}
	} );
} )( window.wp.blocks, window.wp.element, window.wp.components, window.wp.blockEditor, window.wp.i18n );
