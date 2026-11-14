/**
 * WP-NECO シーン (neco/scene) — places a scene made in シーンスタジオ. The editor shows the
 * scene at a chosen scroll position (same drawing as the studio); editing happens in the
 * studio, opened from here.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType, registerBlockVariation } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	Placeholder,
	RangeControl,
	SelectControl,
	Spinner,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { useCallback, useEffect, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import {
	newSlider,
	normalize,
	previewAspect,
	slideView,
	type Scene,
} from '../../scene-studio/src/model';
import { Stage } from '../../scene-studio/src/stage';
import metadata from './block.json';
import './style.css';

const HEIGHT_OPTIONS = [
	{ value: '', label: 'スタジオの設定' },
	...[
		'100svh',
		'90svh',
		'80svh',
		'70svh',
		'60svh',
		'50svh',
		'480px',
		'360px',
	].map( ( h ) => ( {
		value: h,
		label: h.endsWith( 'svh' )
			? `画面の高さの ${ h.replace( 'svh', '%' ) }`
			: h,
	} ) ),
];

const studioUrl = ( id?: number ) =>
	`admin.php?page=wp-neco-scenes${ id ? `&scene=${ id }` : '' }`;

function Edit( { attributes: a, setAttributes }: any ) {
	const [ list, setList ] = useState< Array< {
		id: number;
		title: string;
		kind?: string;
	} > | null >( null );
	const [ slide, setSlide ] = useState( 0 );
	const [ scene, setScene ] = useState< Scene | null >( null );
	const [ missing, setMissing ] = useState( false );
	const [ p, setP ] = useState( 50 );
	const [ device, setDevice ] = useState< 'pc' | 'sp' >( 'pc' );
	const blockProps = useBlockProps();

	const loadList = useCallback( () => {
		apiFetch( { path: '/wp-neco/v1/scenes' } )
			.then( ( res: any ) => setList( res ) )
			.catch( () => setList( [] ) );
	}, [] );
	const loadScene = useCallback( () => {
		if ( ! a.sceneId ) {
			setScene( null );
			return;
		}
		apiFetch( { path: `/wp-neco/v1/scenes/${ a.sceneId }` } )
			.then( ( res: any ) => {
				setMissing( false );
				setScene( normalize( res.data ) );
			} )
			.catch( () => {
				setMissing( true );
				setScene( null );
			} );
	}, [ a.sceneId ] );
	useEffect( loadList, [ loadList ] );
	useEffect( loadScene, [ loadScene ] );
	// Coming back from the studio (another tab) shows the saved scene.
	useEffect( () => {
		const onFocus = () => {
			loadScene();
			loadList();
		};
		window.addEventListener( 'focus', onFocus );
		return () => window.removeEventListener( 'focus', onFocus );
	}, [ loadScene, loadList ] );

	const wantsSlider = a.listKind === 'slider' || scene?.kind === 'slider';
	const create = async () => {
		const res: any = await apiFetch( {
			path: '/wp-neco/v1/scenes',
			method: 'POST',
			data:
				a.listKind === 'slider'
					? {
							title: __( '新しいスライダー', 'wp-neco' ),
							data: newSlider(),
					  }
					: { title: __( '新しいシーン', 'wp-neco' ) },
		} );
		setAttributes( { sceneId: res.id } );
		window.open( studioUrl( res.id ), '_blank' );
	};
	const options = [
		{ value: '0', label: __( '（シーンを選ぶ）', 'wp-neco' ) },
		...( list || [] )
			.filter(
				( item ) =>
					! a.listKind ||
					( item.kind || 'scroll' ) === a.listKind ||
					item.id === a.sceneId
			)
			.map( ( item ) => ( {
				value: String( item.id ),
				label: `${ item.title }（${
					item.kind === 'slider'
						? __( 'スライダー', 'wp-neco' )
						: __( 'シーン', 'wp-neco' )
				}）`,
			} ) ),
	];
	const picker = (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={
				a.listKind === 'slider'
					? __( '表示するスライダー', 'wp-neco' )
					: __( '表示するシーン', 'wp-neco' )
			}
			value={ String( a.sceneId || 0 ) }
			options={ options }
			onChange={ ( v: string ) =>
				setAttributes( { sceneId: Number( v ) } )
			}
		/>
	);

	return (
		<>
			{ a.sceneId > 0 && (
				<BlockControls>
					<ToolbarGroup>
						<ToolbarButton
							icon="edit"
							label={ __( 'シーンスタジオで編集', 'wp-neco' ) }
							showTooltip
							onClick={ () =>
								window.open( studioUrl( a.sceneId ), '_blank' )
							}
						>
							{ __( 'シーンスタジオで編集', 'wp-neco' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			<InspectorControls>
				<PanelBody title={ __( 'シーン', 'wp-neco' ) }>
					{ list ? picker : <Spinner /> }
					<div className="neco-scene-block__links">
						{ a.sceneId > 0 && (
							<Button
								variant="secondary"
								href={ studioUrl( a.sceneId ) }
								target="_blank"
							>
								{ __( 'シーンスタジオで編集', 'wp-neco' ) }
							</Button>
						) }
						<Button variant="link" onClick={ create }>
							{ __( '新しいシーンを作る', 'wp-neco' ) }
						</Button>
					</div>
					{ scene?.kind === 'slider' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'エディターで見せるスライド',
									'wp-neco'
								) }
								value={ String( slide ) }
								options={ ( scene.slides || [] ).map(
									( _, i ) => ( {
										value: String( i ),
										label: `${ i + 1 }`,
									} )
								) }
								onChange={ ( v: string ) =>
									setSlide( Number( v ) )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '高さ（PC）', 'wp-neco' ) }
								help={ __(
									'「スタジオの設定」はシーンスタジオで決めた高さです。',
									'wp-neco'
								) }
								value={ a.height }
								options={ HEIGHT_OPTIONS }
								onChange={ ( height: string ) =>
									setAttributes( { height } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '高さ（スマホ）', 'wp-neco' ) }
								value={ a.heightMobile }
								options={ HEIGHT_OPTIONS }
								onChange={ ( heightMobile: string ) =>
									setAttributes( { heightMobile } )
								}
							/>
							<p className="components-base-control__help">
								{ __(
									'幅は、ブロックツールバーの「配置」で「全幅」（画面の端まで）・「幅広」・標準から選びます。',
									'wp-neco'
								) }
							</p>
						</>
					) }
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={
							scene?.kind === 'slider'
								? __( 'エディターで見せる時点（%）', 'wp-neco' )
								: __( 'エディターで見せる位置（%）', 'wp-neco' )
						}
						help={ __(
							'公開ページではスクロールに合わせて動きます。',
							'wp-neco'
						) }
						min={ 0 }
						max={ 100 }
						value={ p }
						onChange={ ( v?: number ) => setP( v ?? 0 ) }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'エディターでスマホの配置を見る',
							'wp-neco'
						) }
						checked={ device === 'sp' }
						onChange={ ( on: boolean ) =>
							setDevice( on ? 'sp' : 'pc' )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'スマホでは演出を省略し、通常表示にする',
							'wp-neco'
						) }
						checked={ a.simplifyMobile }
						onChange={ ( simplifyMobile: boolean ) =>
							setAttributes( { simplifyMobile } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '進み具合のバーを表示', 'wp-neco' ) }
						checked={ a.showProgress }
						onChange={ ( showProgress: boolean ) =>
							setAttributes( { showProgress } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ scene && scene.kind === 'slider' && (
					<Stage
						scene={ slideView(
							scene,
							Math.min( slide, ( scene.slides?.length || 1 ) - 1 )
						) }
						aspect={ previewAspect(
							( device === 'sp' &&
								( a.heightMobile ||
									scene.slider?.heightMobile ) ) ||
								a.height ||
								scene.slider?.height ||
								'70vh',
							device
						) }
						p={ p }
						device={ device }
					/>
				) }
				{ scene && scene.kind !== 'slider' && (
					<Stage scene={ scene } p={ p } device={ device } />
				) }
				{ ! scene && (
					<Placeholder
						icon="format-video"
						label={ __(
							'WP-NECO シーン（シーンスタジオ）',
							'wp-neco'
						) }
						instructions={
							missing
								? __(
										'選んでいたシーンが見つかりません。別のシーンを選んでください。',
										'wp-neco'
								  )
								: __(
										'シーンスタジオで作ったシーンを選ぶか、新しく作ります。文字・画像を自由な位置に置き、スクロールに合わせて登場させ、背景を切り替えられます。',
										'wp-neco'
								  )
						}
					>
						<div className="neco-scene-block__placeholder">
							{ list ? picker : <Spinner /> }
							<Button variant="primary" onClick={ create }>
								{ wantsSlider
									? __( '新しいスライダーを作る', 'wp-neco' )
									: __( '新しいシーンを作る', 'wp-neco' ) }
							</Button>
						</div>
					</Placeholder>
				) }
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );

registerBlockVariation( 'neco/scene', {
	name: 'studio-slider',
	title: __( 'WP-NECO スライダー（シーンスタジオ）', 'wp-neco' ),
	description: __(
		'シーンスタジオで作ったスライダーを表示します。スライドごとに背景・文字・画像・ボタンを自由に置き、10種類の切り替え方から選べます。',
		'wp-neco'
	),
	icon: 'slides',
	keywords: [ 'slider', 'スライダー', 'カルーセル', 'ヒーロー' ],
	attributes: { listKind: 'slider', align: 'full' },
	scope: [ 'inserter', 'transform' ],
	isActive: ( attributes: any ) => attributes.listKind === 'slider',
} );
