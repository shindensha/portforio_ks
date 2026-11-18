/** Exercise the four presentation examples with the editor's actual design bar. */
import assert from 'node:assert/strict';
import { BASE, launch } from './lib.mjs';
import { adminCookies, openEditor, wp } from './wp.mjs';

const browser = await launch();
let post;
try {
	const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
	await ctx.addCookies(adminCookies());
	await ctx.addInitScript(() => localStorage.setItem('neco-design-bar', 'on'));
	post = wp('post', 'create', '--post_type=page', '--post_status=draft', '--post_title=Plain language acceptance', '--porcelain');
	const page = await ctx.newPage();
	await openEditor(page, BASE + '/wp-admin/post.php?post=' + post + '&action=edit');
	const ids = await page.evaluate(async () => {
		const make = wp.blocks.createBlock;
		const para = text => make('core/paragraph', { content: text });
		const card = text => make('core/group', { className: 'is-style-neco-card' }, [para(text)]);
		const first = card('First'), second = card('Second');
		const row = make('core/columns', { style: { spacing: { blockGap: { top: 'var:preset|spacing|m', left: 'var:preset|spacing|m' } } } },
			[first, second].map(block => make('core/column', {}, [block])));
		const hero = make('neco/hero', {}, [make('neco/hero-slide', {}, [para('Heading')])]);
		const body = para('Body');
		wp.data.dispatch('core/block-editor').insertBlocks([hero, row, body]);
		await wp.data.dispatch('core/editor').savePost();
		return Object.fromEntries(Object.entries({first, second, row, hero, body}).map(([key, block]) => [key, block.clientId]));
	});
	const snapshot = () => page.evaluate(ids => Object.fromEntries(Object.entries(ids).map(([key, id]) =>
		[key, wp.data.select('core/block-editor').getBlockAttributes(id)])), ids);
	const bar = page.getByRole('toolbar', { name: 'デザインバー（WP-NECO）' });
	const field = page.getByRole('textbox', { name: 'どう直したいですか？' });
	for (const [block, phrase, target, verify] of [
		['second', 'スマホだけ、カード同士のすき間を少し詰めて。文字はそのまま', 'row', a => assert(a.necoSize.mobile.blockGap)],
		['second', 'カードの中をゆったりさせて', 'second', a => assert(a.style.spacing.padding.top)],
		['body', 'ヒーローを画面の高さの3分の2くらいに', 'hero', a => assert.equal(a.minHeight, '66.7svh')],
		['body', '本文は親幅いっぱい、最大720px', 'body', a => assert.deepEqual(a.necoSize.base, { width: '100%', maxWidth: '720px' })],
	]) {
		await page.evaluate(id => wp.data.dispatch('core/block-editor').selectBlock(id), ids[block]);
		if (!await field.isVisible()) await bar.getByRole('button', { name: '一言で直す', exact: true }).click();
		const before = await snapshot();
		const propose = async () => {
			await field.fill(phrase);
			await field.press('Enter');
			await page.getByRole('button', { name: '適用する', exact: true }).waitFor();
		};
		await propose();
		const preview = await snapshot();
		verify(preview[target]);
		for (const key of Object.keys(ids).filter(key => key !== target)) assert.deepEqual(preview[key], before[key]);
		await page.getByRole('button', { name: 'やめる', exact: true }).click();
		// The store represents removed optional keys with undefined.
		assert.equal(JSON.stringify(await snapshot()), JSON.stringify(before));
		await propose();
		await page.getByRole('button', { name: '適用する', exact: true }).click();
		verify((await snapshot())[target]);
		await page.getByRole('button', { name: '取り消す', exact: true }).click();
		assert.equal(JSON.stringify(await snapshot()), JSON.stringify(before));
		console.log('PASS', phrase);
	}
} finally {
	await browser.close();
	if (post) wp('post', 'delete', post, '--force');
}
