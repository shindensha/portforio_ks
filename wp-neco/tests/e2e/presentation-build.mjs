/** Site-builder acceptance: run against a disposable WP site with Studio enabled. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { BASE, launch } from './lib.mjs';
import { adminCookies, openEditor, wp } from './wp.mjs';

const browser = await launch();
const created = new Set();
try {
	const context = await browser.newContext();
	await context.addCookies(adminCookies());
	const page = await context.newPage();
	await page.goto(BASE + '/wp-admin/admin.php?page=neco-site-builder');
	await page.locator('.neco-sb').waitFor();
	const api = (op, data) => page.evaluate(({ op, data }) =>
		window.wp.apiFetch({ path: '/neco/v1/site-builder/' + op, method: 'POST', data }), { op, data });
	for (const [scope, count] of [['top', 1], ['full', 3]]) {
		const args = { request: randomUUID(), scope, sections: [],
			materials: { shopName: 'Acceptance shop', tagline: 'Welcome', intro: 'Our shop', phone: '0123456789' } };
		const incomplete = await api('plan', { ...args, materials: { ...args.materials, phone: '' } });
		assert(incomplete.missing.some(field => field.key === 'reserveUrl'));
		const build = await api('build', args);
		const ids = build.pages.map(p => p.id);
		ids.forEach(id => created.add(id));
		assert.equal(ids.length, count);
		assert.deepEqual((await api('build', args)).pages.map(p => p.id), ids);
		const apply = { request: args.request, publish: true, nav: true };
		const first = await api('apply', apply);
		created.add(first.nav.id);
		const second = await api('apply', apply);
		created.add(second.nav.id);
		assert.equal(first.nav.id, second.nav.id);
		for (const id of ids) {
			await openEditor(page, BASE + '/wp-admin/post.php?post=' + id + '&action=edit');
			await page.waitForFunction(() => window.wp.data.select('core/block-editor').getBlocks().length > 0);
			assert(await page.evaluate(() => {
				const editor = window.wp.data.select('core/block-editor');
				return editor.getClientIdsWithDescendants().every(key => editor.getBlock(key).isValid);
			}));
			for (const width of [1200, 390]) {
				await page.setViewportSize({width, height: 900});
				await page.goto(BASE + '/?page_id=' + id);
				const result = await page.evaluate(() => {
					const links = [...document.querySelectorAll('.wp-block-post-content .wp-block-button a')];
					return {
						phone: links.some(link => link.protocol === 'tel:'),
						broken: links.filter(link => link.pathname === location.pathname && link.hash && !document.getElementById(link.hash.slice(1))).map(link => link.hash),
						width: document.documentElement.scrollWidth,
					};
				});
				assert(result.phone);
				assert.deepEqual(result.broken, []);
				assert(result.width <= width);
			}
		}
		await page.goto(BASE + '/wp-admin/admin.php?page=neco-site-builder');
		await page.locator('.neco-sb').waitFor();
	}
	console.log('Single and multi-page creation, retry, editor validation and public layout passed.');
} finally {
	await browser.close();
	if (created.size) wp('post', 'delete', ...Array.from(created, String), '--force');
}
