/**
 * WP-NECO ふきだし (neco/balloon) — editor. The people come from 「WP-NECO → ふきだし」
 * (window.necoSpeakers). The chosen person's name and icon are also kept in the block, so the
 * balloon still shows them if the person is deleted later.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	MediaUpload,
	MediaUploadCheck,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	Button,
	ExternalLink,
	PanelBody,
	SelectControl,
	TextControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import metadata from './block.json';
import './style.css';

interface Speaker {
	id: string;
	name: string;
	image: number;
	url: string;
	shape: 'circle' | 'square';
	position: 'left' | 'right';
	color: string;
}

const COLORS = [
	{ value: '', label: __( '登録した色', 'wp-neco' ) },
	{ value: 'gray', label: __( 'グレー', 'wp-neco' ) },
	{ value: 'blue', label: __( '青', 'wp-neco' ) },
	{ value: 'green', label: __( '緑', 'wp-neco' ) },
	{ value: 'red', label: __( '赤', 'wp-neco' ) },
	{ value: 'yellow', label: __( '黄', 'wp-neco' ) },
	{ value: 'white', label: __( '白（枠線）', 'wp-neco' ) },
];

const TEMPLATE: any[] = [
	[ 'core/paragraph', { placeholder: __( 'セリフを入力', 'wp-neco' ) } ],
];

function speakers(): { list: Speaker[]; manage: string } {
	const data = ( window as any ).necoSpeakers || {};
	return {
		list: Array.isArray( data.list ) ? data.list : [],
		manage: data.manage || '',
	};
}

function Edit( { attributes, setAttributes }: any ) {
	const { list, manage } = speakers();
	const speaker = list.find( ( s ) => s.id === attributes.speaker );
	const name: string = speaker ? speaker.name : attributes.name || '';
	const imageId = speaker ? speaker.image : attributes.image;
	const storedUrl = useSelect(
		( select: any ) =>
			! speaker && attributes.image
				? select( 'core' ).getMedia( attributes.image )?.media_details
						?.sizes?.thumbnail?.source_url ||
				  select( 'core' ).getMedia( attributes.image )?.source_url
				: '',
		[ speaker, attributes.image ]
	);
	const url = speaker ? speaker.url : storedUrl;
	const position =
		attributes.position || ( speaker ? speaker.position : 'left' );
	const color = attributes.color || ( speaker ? speaker.color : 'gray' );
	const shape = speaker ? speaker.shape : 'circle';

	const blockProps = useBlockProps( {
		className: `neco-balloon is-${ position } is-${ attributes.bubble } is-color-${ color } is-shape-${ shape }`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-balloon__bubble' },
		{ template: TEMPLATE, templateLock: false }
	);

	const pick = ( id: string ) => {
		const chosen = list.find( ( s ) => s.id === id );
		setAttributes(
			chosen
				? { speaker: id, name: chosen.name, image: chosen.image }
				: { speaker: '' }
		);
	};

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						icon="arrow-left-alt"
						label={ __( 'アイコンを左に', 'wp-neco' ) }
						isPressed={ position === 'left' }
						onClick={ () => setAttributes( { position: 'left' } ) }
					/>
					<ToolbarButton
						icon="arrow-right-alt"
						label={ __( 'アイコンを右に', 'wp-neco' ) }
						isPressed={ position === 'right' }
						onClick={ () => setAttributes( { position: 'right' } ) }
					/>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( '話す人', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '話す人', 'wp-neco' ) }
						value={ speaker ? speaker.id : '' }
						options={ [
							{
								value: '',
								label: __(
									'登録しない（ここで指定）',
									'wp-neco'
								),
							},
							...list.map( ( s ) => ( {
								value: s.id,
								label: s.name,
							} ) ),
						] }
						onChange={ pick }
					/>
					{ ! list.length && (
						<p className="neco-balloon__help">
							{ __(
								'話す人がまだ登録されていません。',
								'wp-neco'
							) }
						</p>
					) }
					{ manage && (
						<p>
							<ExternalLink href={ manage }>
								{ __(
									'話す人を登録・変更する（WP-NECO → ふきだし）',
									'wp-neco'
								) }
							</ExternalLink>
						</p>
					) }
					{ attributes.speaker && ! speaker && (
						<p className="neco-balloon__help">
							{ __(
								'この人は登録から削除されたため、ブロックに残っている名前とアイコンで表示しています。',
								'wp-neco'
							) }
						</p>
					) }
					{ ! speaker && (
						<>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '名前', 'wp-neco' ) }
								value={ attributes.name }
								onChange={ ( value: string ) =>
									setAttributes( { name: value } )
								}
							/>
							<MediaUploadCheck>
								<MediaUpload
									allowedTypes={ [ 'image' ] }
									value={ attributes.image }
									onSelect={ ( media: any ) =>
										setAttributes( { image: media.id } )
									}
									render={ ( { open }: any ) => (
										<p>
											<Button
												variant="secondary"
												onClick={ open }
											>
												{ attributes.image
													? __(
															'アイコンを変更',
															'wp-neco'
													  )
													: __(
															'アイコンを選ぶ',
															'wp-neco'
													  ) }
											</Button>
										</p>
									) }
								/>
							</MediaUploadCheck>
						</>
					) }
				</PanelBody>
				<PanelBody title={ __( '見た目', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'アイコンの位置', 'wp-neco' ) }
						value={ attributes.position }
						options={ [
							{
								value: '',
								label: __( '登録した向き', 'wp-neco' ),
							},
							{ value: 'left', label: __( '左', 'wp-neco' ) },
							{ value: 'right', label: __( '右', 'wp-neco' ) },
						] }
						onChange={ ( value: string ) =>
							setAttributes( { position: value } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ふきだしの形', 'wp-neco' ) }
						value={ attributes.bubble }
						options={ [
							{
								value: 'speech',
								label: __( '話す（しっぽ）', 'wp-neco' ),
							},
							{
								value: 'think',
								label: __( '考える（丸）', 'wp-neco' ),
							},
						] }
						onChange={ ( value: string ) =>
							setAttributes( { bubble: value } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ふきだしの色', 'wp-neco' ) }
						value={ attributes.color }
						options={ COLORS }
						onChange={ ( value: string ) =>
							setAttributes( { color: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div className="neco-balloon__speaker">
					<div className="neco-balloon__icon">
						{ url ? (
							<img
								className="neco-balloon__img"
								src={ url }
								alt=""
							/>
						) : (
							<span
								className="neco-balloon__initial"
								aria-hidden="true"
							>
								{ name
									? Array.from( String( name ) )[ 0 ]
									: '?' }
							</span>
						) }
					</div>
					{ name && (
						<span className="neco-balloon__name">{ name }</span>
					) }
					{ ! name && ! imageId && (
						<span className="neco-balloon__name">
							{ __( '（話す人を選ぶ）', 'wp-neco' ) }
						</span>
					) }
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
