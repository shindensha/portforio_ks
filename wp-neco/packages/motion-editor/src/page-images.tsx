/**
 * 「ページ内の画像の効果」 in the document sidebar: hover / click (lightbox) / entrance effects for
 * every image of the page at once. Saved in the page settings (`_neco_page` → `images`); the
 * server adds them to each image block when the page renders (PageImages.php), an image's own
 * "動き" winning. The canvas previews them with the same rules.
 */
import { __, sprintf } from '@wordpress/i18n';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { SelectControl, ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import type { FxAttr } from './fx';

export interface PageImages {
	hover?: string;
	click?: string;
	reveal?: string;
}

export const SKIP_CLASS = 'neco-no-page-fx';

export const HOVER_OPTIONS = [
	{ value: '', label: __( 'なし', 'wp-neco' ) },
	{ value: 'zoom', label: __( 'ズーム（画像が少し大きくなる）', 'wp-neco' ) },
	{ value: 'lift', label: __( '浮き上がる', 'wp-neco' ) },
	{ value: 'tilt', label: __( '3Dチルト', 'wp-neco' ) },
	{ value: 'glow', label: __( '光彩', 'wp-neco' ) },
	{ value: 'shine-sweep', label: __( '光が走る', 'wp-neco' ) },
	{ value: 'lens', label: __( 'ズームレンズ（虫めがね）', 'wp-neco' ) },
];
export const REVEAL_OPTIONS = [
	{ value: '', label: __( 'なし', 'wp-neco' ) },
	{ value: 'fade', label: __( 'フェードイン', 'wp-neco' ) },
	{ value: 'fade-up', label: __( '下からフェードイン', 'wp-neco' ) },
	{ value: 'zoom-in', label: __( 'ズームイン', 'wp-neco' ) },
	{ value: 'blur-up', label: __( 'ぼかし＋下から', 'wp-neco' ) },
	{ value: 'clip-up', label: __( '下からワイプ', 'wp-neco' ) },
	{ value: 'mask-up', label: __( 'せり上がる（マスク）', 'wp-neco' ) },
];

const known = ( value: unknown, options: Array< { value: string } > ) =>
	typeof value === 'string' && options.some( ( o ) => o.value === value )
		? value
		: '';

/**
 * Clean setting, or null when nothing is chosen (same as PageImages::settings()).
 * @param raw
 */
export function pageImageSettings(
	raw: unknown
): Required< PageImages > | null {
	if ( ! raw || typeof raw !== 'object' ) {
		return null;
	}
	const r = raw as PageImages;
	const out = {
		hover: known( r.hover, HOVER_OPTIONS ),
		click: r.click === 'lightbox' ? 'lightbox' : '',
		reveal: known( r.reveal, REVEAL_OPTIONS ),
	};
	return out.hover || out.click || out.reveal ? out : null;
}

/**
 * The block's necoFx with the page effects added after its own (same rules as PageImages::apply(),
 * except links are judged by the block settings). Undefined when the setting does not apply.
 * @param settings
 * @param name
 * @param attributes
 * @param inGallery
 */
export function withPageImages(
	settings: Required< PageImages > | null,
	name: string,
	attributes: Record< string, any >,
	inGallery: boolean
): FxAttr | undefined {
	if ( ! settings || ( name !== 'core/image' && name !== 'core/gallery' ) ) {
		return undefined;
	}
	if (
		` ${ attributes?.className || '' } `.includes( ` ${ SKIP_CLASS } ` )
	) {
		return undefined;
	}
	const own: FxAttr = attributes?.necoFx || {};
	const anim = [ ...( own.anim || [] ) ];
	const interact = [ ...( own.interact || [] ) ];
	let added = false;
	if ( name === 'core/image' ) {
		if ( settings.reveal ) {
			anim.push( {
				id: 'prv',
				effect: `reveal.${ settings.reveal }`,
				trigger: 'inview',
				params: {},
			} as any );
			added = true;
		}
		if ( settings.hover ) {
			interact.push( {
				id: 'phv',
				effect: `hover.${ settings.hover }`,
				trigger: 'hover',
				params: {},
			} as any );
			added = true;
		}
	}
	const lightbox =
		name === 'core/gallery'
			? attributes?.linkTo !== 'attachment'
			: ! inGallery &&
			  ! attributes?.lightbox?.enabled &&
			  ! [ 'custom', 'attachment' ].includes(
					attributes?.linkDestination
			  );
	if ( settings.click === 'lightbox' && lightbox ) {
		anim.push( {
			id: 'pck',
			effect: 'click.lightbox',
			trigger: 'click',
			params: {},
		} as any );
		added = true;
	}
	return added ? { ...own, v: own.v || 1, anim, interact } : undefined;
}

/** The page setting being edited (for the canvas preview). */
export function usePageImages(): Required< PageImages > | null {
	return useSelect(
		( select: any ) =>
			pageImageSettings(
				select( 'core/editor' )?.getEditedPostAttribute?.( 'meta' )
					?._neco_page?.images
			),
		[]
	);
}

export function PageImagesPanel() {
	const postType = useSelect(
		( select: any ) => select( 'core/editor' )?.getCurrentPostType?.(),
		[]
	);
	const count = useSelect( ( select: any ) => {
		const store = select( 'core/block-editor' );
		const walk = ( blocks: any[] ): number =>
			blocks.reduce(
				( n, b ) =>
					n +
					( b.name === 'core/image' ? 1 : 0 ) +
					walk( b.innerBlocks || [] ),
				0
			);
		return walk( store?.getBlocks?.() || [] );
	}, [] );
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];
	if ( ! meta || ! ( '_neco_page' in meta ) ) {
		return null;
	}
	const page = ( meta._neco_page || {} ) as { images?: PageImages };
	const images: PageImages = page.images || {};
	const set = ( key: keyof PageImages, value: string ) =>
		setMeta( {
			...meta,
			_neco_page: { ...page, images: { ...images, [ key ]: value } },
		} );

	return (
		<PluginDocumentSettingPanel
			name="neco-page-images"
			title={ __( 'ページ内の画像の効果（WP-NECO）', 'wp-neco' ) }
			className="neco-page-images"
		>
			<p className="description">
				{ sprintf(
					/* translators: %d: number of images */
					__(
						'このページの画像（画像ブロック・ギャラリー、いま %d 枚）にまとめて効果を付けます。',
						'wp-neco'
					),
					count
				) }
			</p>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'マウスを乗せたとき', 'wp-neco' ) }
				value={ known( images.hover, HOVER_OPTIONS ) }
				options={ HOVER_OPTIONS }
				onChange={ ( value: string ) => set( 'hover', value ) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __(
					'クリックで拡大表示（ライトボックス）',
					'wp-neco'
				) }
				checked={ images.click === 'lightbox' }
				onChange={ ( on: boolean ) =>
					set( 'click', on ? 'lightbox' : '' )
				}
				help={ __(
					'ギャラリーは前後の画像に移れます。別ページへのリンクがある画像はリンクのままです。',
					'wp-neco'
				) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '画面に入ったとき', 'wp-neco' ) }
				value={ known( images.reveal, REVEAL_OPTIONS ) }
				options={ REVEAL_OPTIONS }
				onChange={ ( value: string ) => set( 'reveal', value ) }
			/>
			<p className="description">
				{ sprintf(
					/* translators: %s: CSS class name */
					__(
						'画像ごとに「動き」を設定した場合は、その画像の設定が優先されます。外したい画像は、ブロックの「高度な設定 → 追加 CSS クラス」に %s と入れてください。',
						'wp-neco'
					),
					SKIP_CLASS
				) }
			</p>
		</PluginDocumentSettingPanel>
	);
}
