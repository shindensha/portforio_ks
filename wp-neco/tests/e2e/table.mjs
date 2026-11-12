/**
 * WP-NECO テーブル end-to-end checks. Ported from the Tablexcel suites (e2e, interaction,
 * scroll) to neco/table. Creates its own page and removes it.
 *
 *   node tests/e2e/table.mjs
 */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp } from './wp.mjs';

const t = runner( 'WP-NECO table e2e' );
const browser = await launch();
const cleanup = [];

const until = async ( fn, label, timeout = 5000 ) => {
	const end = Date.now() + timeout;
	let last;
	while ( Date.now() < end ) {
		last = await fn();
		if ( last ) {
			return last;
		}
		await new Promise( ( r ) => setTimeout( r, 50 ) );
	}
	throw new Error( `timed out: ${ label }` );
};

try {
	const context = await browser.newContext( { viewport: { width: 1440, height: 1000 } } );
	await context.addCookies( adminCookies() );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );

	const postId = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco table e2e', '--porcelain' );
	cleanup.push( postId );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.evaluate( () => {
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( window.wp.blocks.createBlock( 'neco/table' ) );
		window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock();
	} );

	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	const editor = canvas.locator( '.nt-editor' );
	const grid = canvas.locator( '.nt-grid-scroll' );
	const input = canvas.locator( '.nt-cell-input' );
	const cell = ( r, c ) => canvas.locator( `[data-nt-cell][data-row="${ r }"][data-col="${ c }"]` );
	const attributes = () =>
		page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlocks().find( ( b ) => b.name === 'neco/table' ).attributes );
	const data = async () => ( await attributes() ).data;
	const address = () => editor.locator( '.nt-address' ).textContent();
	const button = ( name ) => editor.getByRole( 'button', { name, exact: true } );
	const selectedCount = () => editor.locator( '.nt-cell.is-selected' ).count();
	const drag = async ( from, to ) => {
		const a = await from.boundingBox();
		const b = await to.boundingBox();
		await page.mouse.move( a.x + a.width / 2, a.y + a.height / 2 );
		await page.mouse.down();
		await page.mouse.move( b.x + b.width / 2, b.y + b.height / 2, { steps: 12 } );
		await page.mouse.up();
	};
	const paste = async ( text ) => {
		await input.focus();
		await input.evaluate( ( el, value ) => {
			const clipboard = new DataTransfer();
			clipboard.setData( 'text/plain', value );
			el.dispatchEvent( new ClipboardEvent( 'paste', { clipboardData: clipboard, bubbles: true, cancelable: true } ) );
		}, text );
	};
	const pickColor = async ( label, index ) => {
		await button( label ).click();
		const option = page.locator( '.nt-color-popover .components-circular-option-picker__option' ).nth( index );
		await option.waitFor( { timeout: 5000 } );
		await option.click();
		await page.keyboard.press( 'Escape' );
	};

	await editor.waitFor( { timeout: 15000 } );
	t.check( 'table: new table is 5 × 4', await editor.locator( '.nt-dimensions' ).textContent(), '5行 × 4列' );

	/* ---------------------------------------------------------------- editing */
	await cell( 0, 0 ).click();
	await editor.getByLabel( 'アクティブセルの内容' ).fill( '機能比較' );
	await cell( 0, 1 ).dblclick();
	await input.fill( '標準プラン' );
	await input.press( 'Enter' );
	t.check( 'edit: formula bar and double-click editing', [ ( await data() ).cells[ 0 ][ 0 ].text, ( await data() ).cells[ 0 ][ 1 ].text, await address() ], [ '機能比較', '標準プラン', 'B2' ] );

	/* ---------------------------------------------------------------- selection and formatting */
	await drag( cell( 1, 0 ), cell( 2, 2 ) );
	t.check( 'select: drag selects a 2 × 3 range', await selectedCount(), 6 );
	await pickColor( '背景色', 0 );
	await pickColor( '文字色', 1 );
	let d = await data();
	t.check( 'format: theme palette colours stored as presets', [ /^var:preset\|color\|/.test( d.cells[ 1 ][ 0 ].bg ), /^var:preset\|color\|/.test( d.cells[ 2 ][ 2 ].color ), d.cells[ 0 ][ 0 ].bg ], [ true, true, '' ] );
	t.check( 'format: preset colour shown through the CSS variable', ( await cell( 1, 0 ).getAttribute( 'style' ) ).includes( 'var(--wp--preset--color--' ), true );

	const fontSize = editor.getByLabel( 'フォントサイズ', { exact: true } );
	await fontSize.fill( '' );
	await fontSize.pressSequentially( '24' );
	await fontSize.press( 'Enter' );
	await button( '斜体' ).click();
	d = await data();
	t.check( 'format: font size and italic on the range', [ d.cells[ 1 ][ 0 ].fontSize, d.cells[ 2 ][ 2 ].italic, d.cells[ 0 ][ 0 ].fontSize, d.cells[ 0 ][ 0 ].italic ], [ 24, true, 0, false ] );
	await input.press( 'Control+i' );
	t.check( 'format: Ctrl+I toggles italic', ( await data() ).cells[ 2 ][ 2 ].italic, false );
	await input.press( 'Control+i' );
	await page.evaluate( () => {
		const block = window.wp.data.select( 'core/block-editor' ).getBlocks().find( ( b ) => b.name === 'neco/table' );
		const value = JSON.parse( JSON.stringify( block.attributes.data ) );
		value.heights[ 1 ] = 120;
		window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( block.clientId, { data: value } );
	} );
	const offsets = [];
	for ( const [ label, value ] of [ [ '上揃え', 'top' ], [ '上下中央揃え', 'middle' ], [ '下揃え', 'bottom' ] ] ) {
		await button( label ).click();
		d = await data();
		if ( d.cells[ 1 ][ 0 ].vAlign !== value || d.cells[ 2 ][ 2 ].vAlign !== value ) {
			t.check( `format: vertical align ${ value }`, d.cells[ 1 ][ 0 ].vAlign, value );
		}
		offsets.push( await cell( 1, 0 ).evaluate( ( td ) => td.querySelector( '.nt-cell-value' ).getBoundingClientRect().top - td.getBoundingClientRect().top ) );
	}
	t.check( 'format: three visible vertical positions', offsets[ 0 ] < offsets[ 1 ] && offsets[ 1 ] < offsets[ 2 ], true );

	await cell( 2, 2 ).click();
	await fontSize.fill( '18' );
	await fontSize.press( 'Enter' );
	await cell( 1, 0 ).click();
	await cell( 2, 2 ).click( { modifiers: [ 'Shift' ] } );
	await until( async () => ( await fontSize.getAttribute( 'placeholder' ) ) === '混在' && ( await fontSize.inputValue() ) === '', 'mixed font size' ).catch( () => {} );
	t.check( 'format: mixed font sizes shown as 混在', [ await fontSize.inputValue(), await fontSize.getAttribute( 'placeholder' ) ], [ '', '混在' ] );
	await fontSize.fill( '24' );
	await fontSize.press( 'Enter' );

	/* ---------------------------------------------------------------- merge */
	await button( 'セルを結合' ).click();
	d = await data();
	t.check( 'merge: 2 × 3 merged cell', [ d.cells[ 1 ][ 0 ].rowspan, d.cells[ 1 ][ 0 ].colspan, await cell( 1, 0 ).getAttribute( 'rowspan' ) ], [ 2, 3, '2' ] );
	await button( '結合を解除' ).click();
	d = await data();
	t.check( 'split: pieces keep the style', [ d.cells[ 2 ][ 2 ].fontSize, d.cells[ 2 ][ 2 ].italic, d.cells[ 2 ][ 2 ].vAlign, /^var:preset/.test( d.cells[ 2 ][ 2 ].bg ) ], [ 24, true, 'bottom', true ] );

	await cell( 0, 0 ).click();
	await cell( 1, 1 ).click( { modifiers: [ 'Shift' ] } );
	const shiftClick = await selectedCount();
	await input.press( 'Shift+ArrowRight' );
	t.check( 'select: Shift+click and Shift+arrow', [ shiftClick, await selectedCount() ], [ 4, 6 ] );

	/* ---------------------------------------------------------------- clipboard */
	await cell( 3, 0 ).click();
	await paste( '担当\t進捗\t備考\n日本語\t完了\t"複数行\nテキスト"\n追加行\t確認済み\tOK' );
	d = await data();
	t.check( 'paste: Excel TSV grows the table, quoted newlines kept', [ d.cells.length, d.cells[ 4 ][ 2 ].text ], [ 6, '複数行\nテキスト' ] );
	await cell( 3, 0 ).click();
	await cell( 3, 2 ).click( { modifiers: [ 'Shift' ] } );
	await paste( '一括入力' );
	t.check( 'paste: one value fills the range', ( await data() ).cells[ 3 ][ 2 ].text, '一括入力' );
	const copied = await input.evaluate( ( el ) => {
		const clipboard = new DataTransfer();
		el.dispatchEvent( new ClipboardEvent( 'copy', { clipboardData: clipboard, bubbles: true, cancelable: true } ) );
		return clipboard.getData( 'text/plain' );
	} );
	t.check( 'copy: range as TSV', copied, '一括入力\t一括入力\t一括入力' );
	await cell( 4, 3 ).dblclick();
	await input.fill( '取り消し対象' );
	await input.press( 'Escape' );
	t.check( 'edit: Escape cancels', ( await data() ).cells[ 4 ][ 3 ].text, '' );
	const beforeLimit = JSON.stringify( await attributes() );
	await paste( Array( 202 ).fill( 'x' ).join( '\n' ) );
	await editor.getByRole( 'alert' ).waitFor( { timeout: 5000 } );
	t.check( 'paste: oversized paste refused, data unchanged', JSON.stringify( await attributes() ), beforeLimit );

	/* ---------------------------------------------------------------- resize and structure */
	const colHandle = canvas.locator( '.nt-resize-col' ).first();
	let bb = await colHandle.boundingBox();
	await page.mouse.move( bb.x + bb.width / 2, bb.y + bb.height / 2 );
	await page.mouse.down();
	await page.mouse.move( bb.x + bb.width / 2 + 72, bb.y + bb.height / 2, { steps: 10 } );
	const feedback = await canvas.locator( '.nt-resize-feedback' ).textContent();
	await page.mouse.up();
	const rowHandle = canvas.locator( '.nt-resize-row' ).first();
	bb = await rowHandle.boundingBox();
	await page.mouse.move( bb.x + bb.width / 2, bb.y + bb.height / 2 );
	await page.mouse.down();
	await page.mouse.move( bb.x + bb.width / 2, bb.y + bb.height / 2 + 32, { steps: 10 } );
	await page.mouse.up();
	await colHandle.focus();
	await colHandle.press( 'ArrowRight' );
	d = await data();
	t.check( 'resize: drag column and row, keyboard step, live feedback', [ d.widths[ 0 ], d.heights[ 0 ], feedback, await canvas.locator( '.nt-resize-feedback' ).count() ], [ 240, 76, 'A列の幅: 232 px', 0 ] );

	await cell( 2, 0 ).click();
	await button( '下に行' ).click();
	const grown = ( await data() ).cells.length;
	await cell( 3, 0 ).click();
	await button( '選択行を削除' ).click();
	t.check( 'structure: insert and delete rows', [ grown, ( await data() ).cells.length ], [ 7, 6 ] );

	/* ---------------------------------------------------------------- keyboard and IME */
	await page.evaluate( () => {
		const blocks = window.wp.data.select( 'core/block-editor' ).getBlocks();
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( window.wp.blocks.createBlock( 'neco/table', { data: {} } ), blocks.length );
	} );
	const second = canvas.locator( '.nt-editor' ).nth( 1 );
	const cell2 = ( r, c ) => second.locator( `[data-nt-cell][data-row="${ r }"][data-col="${ c }"]` );
	const input2 = second.locator( '.nt-cell-input' );
	const data2 = () => page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlocks().filter( ( b ) => b.name === 'neco/table' )[ 1 ].attributes.data );
	const address2 = () => second.locator( '.nt-address' ).textContent();
	await cell2( 0, 0 ).click();
	const cdp = await context.newCDPSession( page );
	let composing = true;
	for ( const text of [ 'に', 'にほん', '日本' ] ) {
		await cdp.send( 'Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length } );
		const state = await input2.evaluate( ( el ) => [ el.value, el === el.ownerDocument.activeElement ] );
		const saved = ( await data2() ).cells?.[ 0 ]?.[ 0 ]?.text || '';
		composing = composing && state[ 0 ] === text && state[ 1 ] && saved === '';
	}
	t.check( 'IME: composition stays in the focused cell input, nothing written early', composing, true );
	await cdp.send( 'Input.insertText', { text: '日本' } );
	t.check( 'IME: committed text written to A1', ( await data2() ).cells[ 0 ][ 0 ].text, '日本' );
	// An Enter right after the conversion belongs to the IME and is ignored (50 ms guard).
	await page.waitForTimeout( 120 );
	await input2.press( 'Enter' );
	const moves = [];
	for ( const key of [ 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp' ] ) {
		await page.keyboard.press( key );
		moves.push( await address2() );
	}
	t.check( 'keys: four-way movement', moves, [ 'B2', 'B3', 'A3', 'A2' ] );
	await page.keyboard.press( 'ArrowRight' );
	await page.keyboard.type( 'entry' );
	await page.keyboard.press( 'Tab' );
	t.check( 'keys: typing starts editing, Tab commits and moves', [ ( await data2() ).cells[ 1 ][ 1 ].text, await address2() ], [ 'entry', 'C2' ] );
	await cell2( 2, 1 ).dblclick();
	await input2.fill( '行1' );
	await input2.press( 'Alt+Enter' );
	await page.keyboard.type( 'line2' );
	await input2.press( 'Tab' );
	t.check( 'keys: Alt+Enter inserts a line break', ( await data2() ).cells[ 2 ][ 1 ].text, '行1\nline2' );
	await cell2( 0, 0 ).click();
	await cdp.send( 'Input.imeSetComposition', { text: 'けんしょう', selectionStart: 5, selectionEnd: 5 } );
	await cell2( 0, 1 ).click();
	t.check( 'IME: leaving a composition commits only the original cell', [ ( await data2() ).cells[ 0 ][ 0 ].text, ( await data2() ).cells[ 0 ][ 1 ].text, await address2() ], [ 'けんしょう', '', 'B1' ] );
	await page.evaluate( () => {
		const block = window.wp.data.select( 'core/block-editor' ).getBlocks().filter( ( b ) => b.name === 'neco/table' )[ 1 ];
		const value = JSON.parse( JSON.stringify( block.attributes.data ) );
		value.cells[ 0 ][ 0 ] = { ...value.cells[ 0 ][ 0 ], rowspan: 2, colspan: 2 };
		value.cells[ 0 ][ 1 ] = null;
		value.cells[ 1 ][ 0 ] = null;
		value.cells[ 1 ][ 1 ] = null;
		window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( block.clientId, { data: value } );
	} );
	await cell2( 0, 0 ).click();
	const merged = [];
	for ( const key of [ 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp' ] ) {
		await page.keyboard.press( key );
		merged.push( await address2() );
	}
	t.check( 'keys: movement around a merged cell', merged, [ 'C1', 'C2', 'A1:B2', 'A3', 'B3', 'A1:B2' ] );
	await page.keyboard.press( 'Tab' );
	const tab = await address2();
	await page.keyboard.press( 'Shift+Tab' );
	t.check( 'keys: Tab skips covered positions', [ tab, await address2() ], [ 'C1', 'A1:B2' ] );
	await page.evaluate( () => {
		const blocks = window.wp.data.select( 'core/block-editor' ).getBlocks().filter( ( b ) => b.name === 'neco/table' );
		window.wp.data.dispatch( 'core/block-editor' ).removeBlock( blocks[ 1 ].clientId );
	} );

	/* ---------------------------------------------------------------- settings, save, reload */
	await cell( 0, 0 ).click();
	await cell( 0, 3 ).click( { modifiers: [ 'Shift' ] } );
	await button( '太字' ).click();
	await cell( 1, 0 ).click();
	await cell( 1, 1 ).click( { modifiers: [ 'Shift' ] } );
	await button( 'セルを結合' ).click();
	await editor.getByLabel( 'アクティブセルの内容' ).fill( 'セルの結合・配色' );
	await cell( 5, 3 ).click();
	await editor.getByLabel( 'アクティブセルの内容' ).fill( '<img src=x onerror=alert(1)>' );
	await page.evaluate( () => {
		const block = window.wp.data.select( 'core/block-editor' ).getBlocks().find( ( b ) => b.name === 'neco/table' );
		window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( block.clientId, {
			caption: '料金表 — 表の部分だけ横にスクロールできます',
			captionPosition: 'top',
			headerRow: true,
			headerColumn: true,
			className: 'is-style-stripes',
		} );
	} );
	const expected = JSON.stringify( await attributes() );
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
	await until( () => page.evaluate( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty() ), 'save', 20000 );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
	await canvas.locator( '.nt-editor' ).waitFor( { timeout: 15000 } );
	t.check( 'save: attributes identical after reload', JSON.stringify( await attributes() ), expected );
	t.check(
		'save: block valid after reload',
		await page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlocks().filter( ( b ) => ! b.isValid ).map( ( b ) => b.name ) ),
		[]
	);

	/* ---------------------------------------------------------------- conversions */
	const converted = await page.evaluate( () => {
		const { createBlock, switchToBlockType, serialize, parse } = window.wp.blocks;
		const source = createBlock( 'core/table', {
			head: [ { cells: [ { content: '<strong>見出し</strong>', tag: 'th' } ] } ],
			body: [ { cells: [ { content: 'A<br>B &amp; C', tag: 'td' } ] } ],
			caption: '説明',
		} );
		const result = switchToBlockType( source, 'neco/table' )?.[ 0 ];
		const back = result ? switchToBlockType( result, 'core/table' )?.[ 0 ] : null;
		return {
			texts: [ result?.attributes.data.cells[ 0 ][ 0 ].text, result?.attributes.data.cells[ 1 ][ 0 ].text, result?.attributes.headerRow, result?.attributes.caption ],
			valid: parse( serialize( [ result ] ) )[ 0 ].isValid,
			back: [ back?.name, String( back?.attributes.head?.[ 0 ]?.cells?.[ 0 ]?.content ), String( back?.attributes.body?.[ 0 ]?.cells?.[ 0 ]?.content ) ],
		};
	} );
	t.check( 'convert: from core/table keeps text, line breaks and header', converted.texts, [ '見出し', 'A\nB & C', true, '説明' ] );
	t.check( 'convert: converted block is valid', converted.valid, true );
	t.check( 'convert: back to core/table', converted.back, [ 'core/table', '見出し', 'A<br>B &amp; C' ] );

	/* ---------------------------------------------------------------- public page */
	const front = await browser.newContext( { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } );
	const fpage = await front.newPage();
	await fpage.goto( `${ BASE }/?page_id=${ postId }`, { waitUntil: 'load' } );
	const table = fpage.locator( '.wp-block-neco-table .neco-table__table' );
	await table.waitFor( { timeout: 10000 } );
	const layout = await fpage.evaluate( () => {
		const scroll = document.querySelector( '.neco-table__scroll' );
		scroll.scrollLeft = 100;
		return { viewport: innerWidth, page: document.documentElement.scrollWidth, wrapper: scroll.clientWidth, table: scroll.scrollWidth, moved: scroll.scrollLeft };
	} );
	t.check( 'front: table scrolls inside its frame, page does not', [ layout.page <= layout.viewport + 1, layout.table > layout.wrapper, layout.moved > 0 ], [ true, true, true ] );
	t.check( 'front: text is escaped (no injected image)', await fpage.locator( '.neco-table__table img' ).count(), 0 );
	const semantics = await fpage.evaluate( () => {
		const tableEl = document.querySelector( '.neco-table__table' );
		return {
			firstRow: [ ...tableEl.rows[ 0 ].cells ].map( ( c ) => `${ c.tagName }:${ c.getAttribute( 'scope' ) }` ),
			secondRow: [ ...tableEl.rows[ 1 ].cells ].slice( 0, 2 ).map( ( c ) => `${ c.tagName }:${ c.getAttribute( 'scope' ) ?? '' }:${ c.rowSpan }x${ c.colSpan }` ),
			caption: [ tableEl.caption?.textContent, getComputedStyle( tableEl.caption ).captionSide ],
			stripes: document.querySelector( '.wp-block-neco-table' ).classList.contains( 'is-style-stripes' ),
			region: document.querySelector( '.neco-table__scroll' ).getAttribute( 'aria-label' ),
		};
	} );
	t.check( 'front: header row cells are th scope=col', semantics.firstRow, [ 'TH:col', 'TH:col', 'TH:col', 'TH:col' ] );
	t.check( 'front: header-column cell (merged 1×2) is th scope=row', semantics.secondRow, [ 'TH:row:1x2', 'TD::1x1' ] );
	t.check( 'front: caption on top, style class, labelled scroll region', [ semantics.caption[ 1 ], semantics.stripes, semantics.region ], [ 'top', true, '料金表 — 表の部分だけ横にスクロールできます' ] );
	const styled = await fpage.evaluate( () => {
		const td = document.querySelector( '.neco-table__table tr:nth-child(3) td:nth-child(3)' );
		const cs = getComputedStyle( td );
		return [ cs.fontSize, cs.fontStyle, cs.verticalAlign, td.getAttribute( 'style' ).includes( 'var(--wp--preset--color--' ) ];
	} );
	t.check( 'front: cell styles and theme colours', styled, [ '24px', 'italic', 'bottom', true ] );
	await fpage.setViewportSize( { width: 1200, height: 900 } );
	const small = await fpage.evaluate( () => {
		const block = document.querySelector( '.wp-block-neco-table' );
		return { block: block.getBoundingClientRect().width, parent: block.parentElement.clientWidth };
	} );
	t.check( 'front: the table frame fits the table (not stretched)', small.block <= small.parent, true );
	await front.close();

	t.check( 'table: no JavaScript errors', errors, [] );
	await context.close();
} catch ( error ) {
	t.ok( 'suite completed without exception', false );
	throw error;
} finally {
	for ( const id of cleanup ) {
		try {
			wp( 'post', 'delete', id, '--force' );
		} catch {}
	}
	await browser.close();
	t.done();
}
