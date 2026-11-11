/**
 * Saved markup (format v1): plain semantic table, no front-end JavaScript.
 * Any change to this output needs a deprecation entry once v1 is published.
 */
import { useBlockProps } from '@wordpress/block-editor';
import { colorCss, normalize, type Cell } from './model';

export function cellStyle(
	x: Cell
): Record< string, string | number | undefined > {
	return {
		backgroundColor: colorCss( x.bg ),
		color: colorCss( x.color ),
		textAlign: x.align !== 'left' ? x.align : undefined,
		fontWeight: x.bold ? 700 : undefined,
		fontSize: x.fontSize || undefined,
		fontStyle: x.italic ? 'italic' : undefined,
		verticalAlign: x.vAlign !== 'middle' ? x.vAlign : undefined,
	};
}

export default function Save( { attributes }: any ) {
	const data = normalize( attributes.data );
	const width = data.widths.reduce( ( a, b ) => a + b, 0 );
	const { caption, headerRow, headerColumn } = attributes;
	const blockProps = useBlockProps.save( {
		className:
			caption && attributes.captionPosition === 'top'
				? 'has-caption-top'
				: undefined,
	} );
	return (
		<figure { ...blockProps }>
			<div
				className="neco-table__scroll"
				role="region"
				tabIndex={ 0 }
				aria-label={ caption || '表（横にスクロールできます）' }
			>
				<table
					className="neco-table__table"
					style={ { width, minWidth: width } }
				>
					{ caption ? (
						<caption className="neco-table__caption">
							{ caption }
						</caption>
					) : null }
					<colgroup>
						{ data.widths.map( ( w, c ) => (
							<col key={ c } style={ { width: w } } />
						) ) }
					</colgroup>
					{ /* One row group: merged cells may cross the header row. */ }
					<tbody>
						{ data.cells.map( ( row, r ) => (
							<tr
								key={ r }
								style={ { height: data.heights[ r ] } }
							>
								{ row.map( ( x, c ) => {
									if ( ! x ) {
										return null;
									}
									const inHeaderRow = headerRow && r === 0;
									const inHeaderCol =
										! inHeaderRow &&
										headerColumn &&
										c === 0;
									let scope: string | undefined;
									if ( inHeaderRow ) {
										scope =
											x.colspan > 1 ? 'colgroup' : 'col';
									} else if ( inHeaderCol ) {
										scope =
											x.rowspan > 1 ? 'rowgroup' : 'row';
									}
									const Tag = scope ? 'th' : 'td';
									return (
										<Tag
											key={ c }
											rowSpan={
												x.rowspan > 1
													? x.rowspan
													: undefined
											}
											colSpan={
												x.colspan > 1
													? x.colspan
													: undefined
											}
											scope={ scope }
											style={ cellStyle( x ) }
										>
											{ x.text }
										</Tag>
									);
								} ) }
							</tr>
						) ) }
					</tbody>
				</table>
			</div>
		</figure>
	);
}
