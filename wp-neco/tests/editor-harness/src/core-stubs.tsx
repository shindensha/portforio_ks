/**
 * Minimal stand-ins for the core blocks used by WP-NECO templates. They only need to be
 * editable enough for the interaction tests; markup follows core's class names.
 */
import { registerBlockType } from '@wordpress/blocks';
import {
	InnerBlocks,
	RichText,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';

const text = ( name: string, tag: string, extra: Record< string, any > = {} ) =>
	registerBlockType( name, {
		apiVersion: 3,
		title: name,
		category: 'text',
		attributes: {
			content: { type: 'string', default: '' },
			level: { type: 'number', default: 2 },
			text: { type: 'string', default: '' },
		},
		supports: { className: true },
		edit: ( { attributes, setAttributes }: any ) => (
			<RichText
				{ ...useBlockProps() }
				tagName={ ( name === 'core/heading'
					? `h${ attributes.level }`
					: tag ) as any }
				value={ attributes.content || attributes.text }
				onChange={ ( content: string ) => setAttributes( { content } ) }
				placeholder={ name }
			/>
		),
		save: () => null,
		...extra,
	} as any );

const container = ( name: string, tag = 'div', extra: any = {} ) =>
	registerBlockType( name, {
		apiVersion: 3,
		title: name,
		category: 'design',
		attributes: {},
		supports: { className: true },
		edit: () => {
			const Tag = tag as any;
			return <Tag { ...useInnerBlocksProps( useBlockProps() ) } />;
		},
		save: () => <InnerBlocks.Content />,
		...extra,
	} as any );

export function registerCoreStubs() {
	text( 'core/paragraph', 'p' );
	text( 'core/heading', 'h2' );
	text( 'core/list-item', 'li' );
	text( 'core/button', 'a' );
	container( 'core/group', 'div', {
		attributes: { layout: { type: 'object' } },
		supports: {
			className: true,
			spacing: { margin: true, padding: true },
			__experimentalBorder: { radius: true },
		},
		// Layout classes as WordPress's layout support adds them (is-layout-flex / -grid).
		edit: ( { attributes }: any ) => {
			const type = attributes.layout?.type;
			const props = useBlockProps( {
				className:
					type === 'flex' || type === 'grid'
						? `is-layout-${ type }`
						: undefined,
			} );
			return <div { ...useInnerBlocksProps( props ) } />;
		},
	} );
	container( 'core/list', 'ul' );
	container( 'core/buttons' );
	registerBlockType( 'core/image', {
		apiVersion: 3,
		title: 'core/image',
		category: 'media',
		attributes: { url: { type: 'string', default: '' } },
		edit: ( { attributes }: any ) => (
			<figure { ...useBlockProps() }>
				<img src={ attributes.url } alt="" />
			</figure>
		),
		save: () => null,
	} as any );
	// Same attribute shape as core/table (head/body/foot rows of cells).
	registerBlockType( 'core/table', {
		apiVersion: 3,
		title: 'core/table',
		category: 'text',
		attributes: {
			head: { type: 'array', default: [] },
			body: { type: 'array', default: [] },
			foot: { type: 'array', default: [] },
			caption: { type: 'string', default: '' },
		},
		edit: ( { attributes }: any ) => (
			<figure { ...useBlockProps( { className: 'wp-block-table' } ) }>
				<table>
					<tbody>
						{ [ ...attributes.head, ...attributes.body ].map(
							( row: any, r: number ) => (
								<tr key={ r }>
									{ row.cells.map( ( c: any, i: number ) => (
										<td key={ i }>{ String( c.content ) }</td>
									) ) }
								</tr>
							)
						) }
					</tbody>
				</table>
			</figure>
		),
		save: () => null,
	} as any );
}
