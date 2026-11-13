/** S1 controls in both Site Editor entity types, with disposable entities. */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp, wpEval } from './wp.mjs';
const t = runner('WP-NECO S1 Site Editor checks');
const browser = await launch();
const ids = [];
try {
	const context = await browser.newContext({
		viewport: { width: 1500, height: 1000 },
	});
	await context.addCookies(adminCookies());
	await context.addInitScript(() => {
		localStorage.setItem('neco-design-bar', 'on');
		localStorage.setItem('neco-dual-preview', 'off');
	});
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	for (const type of ['wp_template', 'wp_template_part']) {
		const slug = `neco-s1-${type}-${Date.now()}`;
		const entity = JSON.parse(
			wpEval(
				`$id=wp_insert_post(array('post_type'=>'${type}','post_name'=>'${slug}','post_status'=>'publish','post_title'=>'S1 audit','post_content'=>'<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph --><p>S1 site editor</p><!-- /wp:paragraph --></div><!-- /wp:group -->'));wp_set_object_terms($id,get_stylesheet(),'wp_theme');${
					type === 'wp_template_part'
						? "wp_set_object_terms($id,'uncategorized','wp_template_part_area');"
						: ''
				}echo wp_json_encode(array('id'=>$id,'theme'=>get_stylesheet()));`,
			),
		);
		ids.push(entity.id);
		await openEditor(
			page,
			`${BASE}/wp-admin/site-editor.php?postId=${encodeURIComponent(
				entity.theme + '//' + slug,
			)}&postType=${type}&canvas=edit`,
		);
		const selected = await page.evaluate(() => {
			const ed = window.wp.data.select('core/block-editor');
			const block = ed.getBlocks()[0];
			window.wp.data.dispatch('core/block-editor').selectBlock(block.clientId);
			return block.clientId;
		});
		const bar = page.getByRole('toolbar', { name: 'デザインバー（WP-NECO）' });
		await bar.waitFor();
		t.ok(`${type}: design bar is visible`, await bar.isVisible());
		await bar.getByRole('button', { name: '余白', exact: true }).click();
		await page
			.getByRole('group', { name: '内側の余白（上下）', exact: true })
			.locator('button')
			.nth(2)
			.click();
		const value = await page.evaluate(
			(id) =>
				window.wp.data.select('core/block-editor').getBlockAttributes(id).style
					?.spacing?.padding,
			selected,
		);
		t.ok(
			`${type}: spacing updates the entity's selected block`,
			value?.top && value.top === value.bottom,
		);
		await page.keyboard.press('Escape');
		await bar.getByRole('button', { name: '詳しい設定（サイドバー）' }).click();
		t.ok(
			`${type}: details opens block settings`,
			(await page
				.getByRole('tab', { name: 'ブロック', exact: true })
				.getAttribute('aria-selected')) === 'true',
		);
		await page.evaluate(() => window.wp.data.dispatch('core/editor').undo());
	}
	t.check('Site Editor has no JavaScript errors', errors, []);
	await context.close();
} finally {
	for (const id of ids) wp('post', 'delete', String(id), '--force');
	await browser.close();
	t.done();
}
