/**
 * Design bar tool "画像" (design S1 / E1: image blocks get image-specific operations):
 * replace the image, alternative text, crop (aspect ratio and fit), focal point and filter.
 *
 * - core/image: aspect ratio and fit use the block's own `aspectRatio` / `scale`; the focal
 *   point is stored in `necoFx.static.focal` (object-position, printed by the Motion module).
 * - core/cover and core/media-text: their own `focalPoint` attribute.
 * - Filter: `necoFx.static.filter` (the same looks as the sidebar's "見た目の加工").
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	FocalPointPicker,
	TextareaControl,
} from '@wordpress/components';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { put } from '../drag/model';
import type { DesignTool, ToolContext } from './tools';

export const IMAGE_BLOCKS = [ 'core/image', 'core/cover', 'core/media-text' ];

const ATTR: Record<
	string,
	{ id: string; url: string; alt: string; focal?: string }
> = {
	'core/image': { id: 'id', url: 'url', alt: 'alt' },
	'core/cover': { id: 'id', url: 'url', alt: 'alt', focal: 'focalPoint' },
	'core/media-text': {
		id: 'mediaId',
		url: 'mediaUrl',
		alt: 'mediaAlt',
		focal: 'focalPoint',
	},
};

const RATIOS: Array< [ string | undefined, string ] > = [
	[ undefined, '元のまま' ],
	[ '1', '正方形' ],
	[ '4/3', '4:3' ],
	[ '3/2', '3:2' ],
	[ '16/9', '16:9' ],
	[ '3/4', '縦 3:4' ],
	[ '9/16', '縦 9:16' ],
];

const FILTER_LABELS: Record< string, string > = {
	grayscale: 'モノクロ',
	sepia: 'セピア',
	vintage: 'ヴィンテージ',
	soft: 'ソフト',
	bright: '明るく',
	dark: '暗く',
	contrast: 'くっきり',
	vivid: '鮮やか',
	muted: '落ち着いた色',
	cool: '寒色寄り',
	warm: '暖色寄り',
};

function Chip( {
	selected,
	onClick,
	children,
}: {
	selected: boolean;
	onClick: () => void;
	children: any;
} ) {
	return (
		<button
			type="button"
			className={ 'neco-bar-chip' + ( selected ? ' is-selected' : '' ) }
			aria-pressed={ selected }
			onClick={ onClick }
		>
			{ children }
		</button>
	);
}

function setFx(
	ctx: ToolContext,
	path: string[],
	value: unknown
): Record< string, unknown > {
	const next = put( ctx.attributes.necoFx || {}, path, value );
	const keys = Object.keys( next ).filter( ( key ) => key !== 'v' );
	return { necoFx: keys.length ? { ...next, v: 1 } : undefined };
}

function ImageTool( ctx: ToolContext ) {
	const { attributes, setAttributes, blockName } = ctx;
	const map = ATTR[ blockName ];
	const url = attributes[ map.url ] as string | undefined;
	const motion = ( window as any ).necoMotion;
	const filters: string[] = ( motion?.filters || [] ).filter(
		( slug: string ) => FILTER_LABELS[ slug ]
	);
	const fx = attributes.necoFx || {};
	const focal = map.focal ? attributes[ map.focal ] : fx.static?.focal;

	return (
		<div className="neco-bar-tool">
			<div className="neco-bar-field">
				<span className="neco-bar-field__label">
					{ __( '画像', 'wp-neco' ) }
				</span>
				<MediaUploadCheck>
					<MediaUpload
						allowedTypes={ [ 'image' ] }
						value={ attributes[ map.id ] }
						onSelect={ ( media: any ) =>
							setAttributes( {
								[ map.id ]: media.id,
								[ map.url ]: media.url,
								[ map.alt ]:
									media.alt || attributes[ map.alt ] || '',
							} )
						}
						render={ ( { open }: { open: () => void } ) => (
							<Button
								variant="secondary"
								size="compact"
								onClick={ open }
							>
								{ url
									? __( '画像を差し替える', 'wp-neco' )
									: __( '画像を選ぶ', 'wp-neco' ) }
							</Button>
						) }
					/>
				</MediaUploadCheck>
			</div>
			<TextareaControl
				__nextHasNoMarginBottom
				label={ __( '代替テキスト（画像の説明）', 'wp-neco' ) }
				help={ __(
					'画像が見えない人に読み上げられます。飾りだけの画像なら空にします。',
					'wp-neco'
				) }
				rows={ 2 }
				value={ attributes[ map.alt ] || '' }
				onChange={ ( alt: string ) =>
					setAttributes( { [ map.alt ]: alt } )
				}
			/>
			{ blockName === 'core/image' && (
				<>
					<div className="neco-bar-field">
						<span className="neco-bar-field__label">
							{ __( '切り抜き（縦横比）', 'wp-neco' ) }
						</span>
						<div className="neco-bar-chips">
							{ RATIOS.map( ( [ value, label ] ) => (
								<Chip
									key={ value ?? 'auto' }
									selected={
										( attributes.aspectRatio ||
											undefined ) === value
									}
									onClick={ () =>
										setAttributes( {
											aspectRatio: value,
											scale: value
												? attributes.scale || 'cover'
												: attributes.scale,
										} )
									}
								>
									{ label }
								</Chip>
							) ) }
						</div>
					</div>
					{ attributes.aspectRatio && (
						<div className="neco-bar-field">
							<span className="neco-bar-field__label">
								{ __( '収め方', 'wp-neco' ) }
							</span>
							<div className="neco-bar-chips">
								<Chip
									selected={
										( attributes.scale || 'cover' ) ===
										'cover'
									}
									onClick={ () =>
										setAttributes( { scale: 'cover' } )
									}
								>
									{ __(
										'枠いっぱい（はみ出しを切る）',
										'wp-neco'
									) }
								</Chip>
								<Chip
									selected={ attributes.scale === 'contain' }
									onClick={ () =>
										setAttributes( { scale: 'contain' } )
									}
								>
									{ __( '全体を見せる', 'wp-neco' ) }
								</Chip>
							</div>
						</div>
					) }
				</>
			) }
			{ url && ( map.focal || motion ) && (
				<FocalPointPicker
					__nextHasNoMarginBottom
					label={ __( '見せたい位置（焦点）', 'wp-neco' ) }
					help={ __(
						'切り抜かれたときに、この位置が残るようにします。',
						'wp-neco'
					) }
					url={ url }
					value={ focal || { x: 0.5, y: 0.5 } }
					onChange={ ( value: { x: number; y: number } ) =>
						setAttributes(
							map.focal
								? { [ map.focal ]: value }
								: setFx( ctx, [ 'static', 'focal' ], value )
						)
					}
				/>
			) }
			{ filters.length > 0 && (
				<div className="neco-bar-field">
					<span className="neco-bar-field__label">
						{ __( 'フィルター', 'wp-neco' ) }
					</span>
					<div className="neco-bar-chips">
						<Chip
							selected={ ! fx.static?.filter }
							onClick={ () =>
								setAttributes(
									setFx(
										ctx,
										[ 'static', 'filter' ],
										undefined
									)
								)
							}
						>
							{ __( 'なし', 'wp-neco' ) }
						</Chip>
						{ filters.map( ( slug ) => (
							<Chip
								key={ slug }
								selected={ fx.static?.filter === slug }
								onClick={ () =>
									setAttributes(
										setFx(
											ctx,
											[ 'static', 'filter' ],
											slug
										)
									)
								}
							>
								{ FILTER_LABELS[ slug ] }
							</Chip>
						) ) }
					</div>
				</div>
			) }
		</div>
	);
}

export const imageTool: DesignTool = {
	name: 'image',
	label: __( '画像', 'wp-neco' ),
	icon: 'format-image',
	order: 5,
	panel: [ '.block-editor-block-inspector .components-panel__body' ],
	available: ( ctx ) => IMAGE_BLOCKS.includes( ctx.blockName ),
	render: ( ctx ) => <ImageTool { ...ctx } />,
};
