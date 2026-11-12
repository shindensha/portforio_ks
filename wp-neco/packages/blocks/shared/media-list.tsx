/**
 * Editor control for a list of images (gallery): add from the media library, reorder,
 * edit alt text and captions, remove.
 */
import { __ } from '@wordpress/i18n';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { Button, TextControl } from '@wordpress/components';

export interface ImageItem {
	id: number;
	url: string;
	alt: string;
	caption: string;
	width?: number;
	height?: number;
	full?: string;
}

export function fromMedia( media: any ): ImageItem {
	const large = media.sizes?.large || media.media_details?.sizes?.large;
	return {
		id: Number( media.id ) || 0,
		url: large?.url || large?.source_url || media.url,
		full: media.url,
		alt: media.alt || media.alt_text || '',
		caption:
			typeof media.caption === 'string'
				? media.caption
				: media.caption?.raw || '',
		width: large?.width || media.width,
		height: large?.height || media.height,
	};
}

export function MediaList( {
	items,
	onChange,
}: {
	items: ImageItem[];
	onChange: ( items: ImageItem[] ) => void;
} ) {
	const move = ( from: number, to: number ) => {
		if ( to < 0 || to >= items.length ) {
			return;
		}
		const next = [ ...items ];
		const [ item ] = next.splice( from, 1 );
		next.splice( to, 0, item );
		onChange( next );
	};
	const update = ( index: number, patch: Partial< ImageItem > ) =>
		onChange(
			items.map( ( item, i ) =>
				i === index ? { ...item, ...patch } : item
			)
		);
	return (
		<div className="neco-media-list">
			<MediaUploadCheck>
				<MediaUpload
					allowedTypes={ [ 'image' ] }
					multiple
					gallery
					value={ items.map( ( item ) => item.id ) }
					onSelect={ ( media: any ) =>
						onChange(
							( Array.isArray( media ) ? media : [ media ] ).map(
								( m: any ) => {
									const existing = items.find(
										( item ) => item.id === m.id
									);
									return existing || fromMedia( m );
								}
							)
						)
					}
					render={ ( { open }: any ) => (
						<Button variant="secondary" onClick={ open }>
							{ items.length
								? __( '画像を追加・並べ替え', 'wp-neco' )
								: __( '画像を選ぶ', 'wp-neco' ) }
						</Button>
					) }
				/>
			</MediaUploadCheck>
			{ items.map( ( item, index ) => (
				<div
					className="neco-media-list__item"
					key={ `${ item.id }-${ index }` }
				>
					<img src={ item.url } alt="" />
					<div className="neco-media-list__fields">
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '代替テキスト', 'wp-neco' ) }
							value={ item.alt }
							onChange={ ( alt: string ) =>
								update( index, { alt } )
							}
						/>
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'キャプション', 'wp-neco' ) }
							value={ item.caption }
							onChange={ ( caption: string ) =>
								update( index, { caption } )
							}
						/>
						<div className="neco-media-list__actions">
							<Button
								size="small"
								icon="arrow-up-alt2"
								label={ __( '前へ', 'wp-neco' ) }
								disabled={ index === 0 }
								onClick={ () => move( index, index - 1 ) }
							/>
							<Button
								size="small"
								icon="arrow-down-alt2"
								label={ __( '後ろへ', 'wp-neco' ) }
								disabled={ index === items.length - 1 }
								onClick={ () => move( index, index + 1 ) }
							/>
							<Button
								size="small"
								isDestructive
								variant="link"
								onClick={ () =>
									onChange(
										items.filter( ( _, i ) => i !== index )
									)
								}
							>
								{ __( '外す', 'wp-neco' ) }
							</Button>
						</div>
					</div>
				</div>
			) ) }
		</div>
	);
}
