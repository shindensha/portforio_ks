/**
 * WP-NECO タブ (neco/tabs) — editor. The tab bar shows the titles of the inner 「タブの中身」
 * blocks; the chosen tab's title is edited in the bar and only its content is shown below.
 * Selecting a block inside another tab switches to that tab.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType, createBlock } from '@wordpress/blocks';
import {
	InnerBlocks,
	InspectorControls,
	RichText,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import metadata from './block.json';
import './style.css';
import './editor.css';

const TEMPLATE: any[] = [
	[ 'neco/tab', { title: __( 'タブ 1', 'wp-neco' ) } ],
	[ 'neco/tab', { title: __( 'タブ 2', 'wp-neco' ) } ],
];

function Edit( { attributes, setAttributes, clientId }: any ) {
	const [ active, setActive ] = useState( 0 );
	const { tabs, selectedIndex } = useSelect(
		( select: any ) => {
			const editor = select( blockEditorStore );
			const children = editor.getBlocks( clientId ) as any[];
			const selected = editor.getSelectedBlockClientId();
			let index = -1;
			if ( selected ) {
				const path = [
					selected,
					...editor.getBlockParents( selected ),
				];
				index = children.findIndex( ( child ) =>
					path.includes( child.clientId )
				);
			}
			return { tabs: children, selectedIndex: index };
		},
		[ clientId ]
	);
	const { insertBlock, updateBlockAttributes } = useDispatch(
		blockEditorStore
	) as any;

	// Follow the selection into another tab.
	useEffect( () => {
		if ( selectedIndex >= 0 ) {
			setActive( selectedIndex );
		}
	}, [ selectedIndex ] );
	const current = Math.min( active, Math.max( 0, tabs.length - 1 ) );

	const blockProps = useBlockProps( {
		className: `neco-tabs is-tabs-${ attributes.tabStyle } is-justify-${ attributes.justify }`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{
			className: 'neco-tabs__panels',
			'data-active': current + 1,
		},
		{
			template: TEMPLATE,
			allowedBlocks: [ 'neco/tab' ],
			renderAppender: false,
		}
	);

	const add = () => {
		insertBlock(
			createBlock( 'neco/tab', {
				/* translators: %d: tab number */
				title: sprintf( __( 'タブ %d', 'wp-neco' ), tabs.length + 1 ),
			} ),
			tabs.length,
			clientId,
			false
		);
		setActive( tabs.length );
	};

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'タブ', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '見た目', 'wp-neco' ) }
						value={ attributes.tabStyle }
						options={ [
							{
								value: 'underline',
								label: __( '下線', 'wp-neco' ),
							},
							{ value: 'box', label: __( '箱', 'wp-neco' ) },
							{ value: 'pill', label: __( '丸', 'wp-neco' ) },
						] }
						onChange={ ( tabStyle: string ) =>
							setAttributes( { tabStyle } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'タブの並べ方', 'wp-neco' ) }
						value={ attributes.justify }
						options={ [
							{
								value: 'start',
								label: __( '左寄せ', 'wp-neco' ),
							},
							{ value: 'center', label: __( '中央', 'wp-neco' ) },
							{
								value: 'stretch',
								label: __( '均等に広げる', 'wp-neco' ),
							},
						] }
						onChange={ ( justify: string ) =>
							setAttributes( { justify } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __(
							'タブ全体の名前（読み上げ用・任意）',
							'wp-neco'
						) }
						value={ attributes.label }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div className="neco-tabs__list" role="tablist">
					{ tabs.map( ( tab: any, i: number ) =>
						i === current ? (
							<RichText
								key={ tab.clientId }
								tagName="div"
								role="tab"
								aria-selected="true"
								className="neco-tabs__tab"
								allowedFormats={ [] }
								withoutInteractiveFormatting
								placeholder={ __( 'タブの見出し', 'wp-neco' ) }
								value={ tab.attributes.title }
								onChange={ ( title: string ) =>
									updateBlockAttributes( tab.clientId, {
										title,
									} )
								}
							/>
						) : (
							<button
								key={ tab.clientId }
								type="button"
								role="tab"
								aria-selected="false"
								className="neco-tabs__tab"
								onClick={ () => setActive( i ) }
							>
								{ tab.attributes.title ||
									sprintf(
										/* translators: %d: tab number */
										__( 'タブ %d', 'wp-neco' ),
										i + 1
									) }
							</button>
						)
					) }
					<Button
						className="neco-tabs__add"
						icon="plus"
						label={ __( 'タブを追加', 'wp-neco' ) }
						onClick={ add }
					/>
				</div>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
