/**
 * WP-NECO テーブル (neco/table). Registered by the Table module.
 */
import { createBlock, registerBlockType } from '@wordpress/blocks';
import metadata from './block.json';
import Edit from './edit';
import Save from './save';
import * as M from './model';
import './style.css';
import './editor.css';

type CoreCell = {
	content?: unknown;
	rowspan?: string | number;
	colspan?: string | number;
	align?: string;
};
type CoreSection = Array< { cells?: CoreCell[] } >;

function coreRows( source: any ): CoreSection {
	return [
		...( source.head || [] ),
		...( source.body || [] ),
		...( source.foot || [] ),
	];
}

/**
 * core/table cell HTML → plain text (line breaks kept).
 * @param html
 */
function decode( html: unknown ): string {
	const doc = new window.DOMParser().parseFromString(
		String( html ?? '' ).replace( /<br\s*\/?\s*>/gi, '\n' ),
		'text/html'
	);
	return doc.body.textContent || '';
}

function escapeHtml( text: string ): string {
	return text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /\n/g, '<br>' );
}

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: Save,
		example: {
			attributes: {
				headerRow: true,
				data: M.paste( M.create( 3, 3 ), { r: 0, c: 0 }, [
					[ 'プラン', '月額', '容量' ],
					[ 'ライト', '500円', '10GB' ],
					[ 'スタンダード', '1,200円', '100GB' ],
				] ),
			},
		},
		transforms: {
			from: [
				{
					type: 'block',
					blocks: [ 'core/table' ],
					isMatch: ( source: any ) => {
						try {
							M.fromRows(
								coreRows( source ).map( ( row ) =>
									( row.cells || [] ).map( ( x ) => ( {
										rowspan: Number( x.rowspan ) || 1,
										colspan: Number( x.colspan ) || 1,
									} ) )
								)
							);
							return true;
						} catch {
							return false;
						}
					},
					transform: ( source: any ) => {
						const data = M.fromRows(
							coreRows( source ).map( ( row ) =>
								( row.cells || [] ).map( ( x ) => ( {
									text: decode( x.content ),
									rowspan: Number( x.rowspan ) || 1,
									colspan: Number( x.colspan ) || 1,
									align: x.align as M.Align,
								} ) )
							)
						);
						return createBlock( 'neco/table', {
							data,
							caption: decode( source.caption ),
							headerRow: !! source.head?.length,
						} );
					},
				},
			],
			to: [
				{
					type: 'block',
					blocks: [ 'core/table' ],
					transform: ( attributes: any ) => {
						const data = M.normalize( attributes.data );
						const rows = data.cells.map( ( row ) => ( {
							cells: row
								.filter( ( x ): x is M.Cell => !! x )
								.map( ( x ) => ( {
									content: escapeHtml( x.text ),
									tag: 'td',
									rowspan:
										x.rowspan > 1
											? String( x.rowspan )
											: undefined,
									colspan:
										x.colspan > 1
											? String( x.colspan )
											: undefined,
									align:
										x.align !== 'left'
											? x.align
											: undefined,
								} ) ),
						} ) );
						const head = attributes.headerRow
							? rows.slice( 0, 1 ).map( ( row ) => ( {
									cells: row.cells.map( ( x ) => ( {
										...x,
										tag: 'th',
									} ) ),
							  } ) )
							: [];
						return createBlock( 'core/table', {
							head,
							body: attributes.headerRow ? rows.slice( 1 ) : rows,
							caption: escapeHtml( attributes.caption || '' ),
						} );
					},
				},
			],
		},
	} as any
);
