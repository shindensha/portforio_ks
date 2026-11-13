/**
 * Change notices (design S3 / E8): a short message after a change made with the design bar
 * or the drag handles ("見出し：文字の大きさ m → l"), with "取り消す". Notices replace
 * each other, so quick successive changes show one message.
 */
import { __, sprintf } from '@wordpress/i18n';
import { dispatch, select } from '@wordpress/data';

const ID = 'neco-design-change';

/**
 * Readable names of the attributes the design tools change.
 */
const LABELS: Array< [ RegExp, string ] > = [
	[ /^fontSize$|^style\.typography\.fontSize$/, '文字の大きさ' ],
	[ /^style\.typography\.fontWeight$/, '文字の太さ' ],
	[ /^style\.typography\.lineHeight$/, '行の高さ' ],
	[ /^style\.typography\.letterSpacing$/, '文字間隔' ],
	[ /^style\.typography\.textAlign$|^textAlign$/, '揃え' ],
	[ /^textColor$|^style\.color\.text$/, '文字の色' ],
	[ /^backgroundColor$|^style\.color\.background$/, '背景の色' ],
	[ /^style\.spacing\.padding/, '内側の余白' ],
	[ /^style\.spacing\.margin/, '外側の余白' ],
	[ /^style\.spacing\.blockGap/, 'ブロックの間隔' ],
	[ /^style\.border\.radius/, '角の丸み' ],
	[ /^style\.shadow$/, '影' ],
	[ /^necoSize\./, '画面別のサイズ' ],
	[ /^necoFx\.static\.offset/, '位置' ],
	[ /^necoFx\.static\.focal/, '見せたい位置' ],
	[ /^necoFx\.static\.hover/, 'ホバー時の色' ],
	[ /^necoFx/, '動き・見た目' ],
	[ /^width$|^height$|^aspectRatio$|^scale$/, '画像の大きさ・切り抜き' ],
];

function leaves( value: unknown, path: string, out: Map< string, unknown > ) {
	if ( value && typeof value === 'object' && ! Array.isArray( value ) ) {
		for ( const [ key, child ] of Object.entries( value ) ) {
			leaves( child, path ? `${ path }.${ key }` : key, out );
		}
		return;
	}
	out.set( path, value );
}

function short( value: unknown ): string {
	if ( value === undefined || value === null || value === '' ) {
		return __( 'なし', 'wp-neco' );
	}
	if ( Array.isArray( value ) ) {
		return String( value.length );
	}
	const text = String( value );
	const match = /^var:(?:preset|custom)\|[a-z-]+\|(.+)$/.exec( text );
	return ( match ? match[ 1 ] : text ).slice( 0, 24 );
}

/**
 * "文字の大きさ M → L" for the first changed value, with the number of other changes.
 *
 * @param before Attributes before the change.
 * @param after  Attributes after the change.
 */
export function describeDiff(
	before: Record< string, any >,
	after: Record< string, any >
): string {
	const a = new Map< string, unknown >();
	const b = new Map< string, unknown >();
	leaves( before, '', a );
	leaves( after, '', b );
	const changed: string[] = [];
	for ( const key of new Set( [ ...a.keys(), ...b.keys() ] ) ) {
		if (
			JSON.stringify( a.get( key ) ) !== JSON.stringify( b.get( key ) ) &&
			LABELS.some( ( [ pattern ] ) => pattern.test( key ) )
		) {
			changed.push( key );
		}
	}
	if ( ! changed.length ) {
		return '';
	}
	const key = changed[ 0 ];
	const label = LABELS.find( ( [ pattern ] ) => pattern.test( key ) )?.[ 1 ];
	const text = /^necoFx(?!\.static\.(offset|focal))/.test( key )
		? String( label )
		: `${ label } ${ short( a.get( key ) ) } → ${ short( b.get( key ) ) }`;
	const others = new Set(
		changed
			.slice( 1 )
			.map(
				( k ) =>
					LABELS.find( ( [ pattern ] ) => pattern.test( k ) )?.[ 1 ]
			)
			.filter( ( l ) => l !== label )
	).size;
	return others
		? sprintf(
				/* translators: 1: first change, 2: number of other kinds of change */
				__( '%1$s ほか%2$d件', 'wp-neco' ),
				text,
				others
		  )
		: text;
}

/**
 * Show the notice for a change of one block.
 *
 * @param clientId Block.
 * @param what     What changed ("文字の大きさ").
 * @param before   Attributes before the change: the notice then shows "前 → 後".
 */
export function notifyChange(
	clientId: string,
	what: string,
	before?: Record< string, any >
): void {
	const editor = select( 'core/block-editor' ) as any;
	const name = editor.getBlockName( clientId );
	const type = name
		? ( select( 'core/blocks' ) as any ).getBlockType( name )
		: null;
	const title = type?.title || __( 'ブロック', 'wp-neco' );
	const diff = before
		? describeDiff( before, editor.getBlockAttributes( clientId ) || {} )
		: '';
	if ( diff ) {
		( dispatch( 'core/notices' ) as any ).createNotice(
			'info',
			sprintf(
				/* translators: 1: block name, 2: change ("文字の大きさ M → L") */
				__( '%1$s：%2$s', 'wp-neco' ),
				title,
				diff
			),
			{
				id: ID,
				type: 'snackbar',
				isDismissible: true,
				actions: [
					{
						label: __( '取り消す', 'wp-neco' ),
						onClick: () =>
							( dispatch( 'core/editor' ) as any )?.undo?.(),
					},
				],
			}
		);
		return;
	}
	( dispatch( 'core/notices' ) as any ).createNotice(
		'info',
		sprintf(
			/* translators: 1: block name, 2: what changed */
			__( '%1$s：%2$sを変更しました', 'wp-neco' ),
			title,
			what
		),
		{
			id: ID,
			type: 'snackbar',
			isDismissible: true,
			actions: [
				{
					label: __( '取り消す', 'wp-neco' ),
					onClick: () =>
						( dispatch( 'core/editor' ) as any )?.undo?.(),
				},
			],
		}
	);
}
