/**
 * Change notices (design S3 / E8): a short message after a change made with the design bar
 * or the drag handles ("見出し：文字の大きさを変更しました"), with "取り消す". Notices replace
 * each other, so quick successive changes show one message.
 */
import { __, sprintf } from '@wordpress/i18n';
import { dispatch, select } from '@wordpress/data';

const ID = 'neco-design-change';

/**
 * Show the notice for a change of one block.
 *
 * @param clientId Block.
 * @param what     What changed ("文字の大きさ").
 */
export function notifyChange( clientId: string, what: string ): void {
	const editor = select( 'core/block-editor' ) as any;
	const name = editor.getBlockName( clientId );
	const type = name
		? ( select( 'core/blocks' ) as any ).getBlockType( name )
		: null;
	const title = type?.title || __( 'ブロック', 'wp-neco' );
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
