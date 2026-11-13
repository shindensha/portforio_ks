/** S1 additions: image controls, sidebar highlighting and scroll/text tabs. */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp, testImage } from './wp.mjs';
const t = runner('WP-NECO S1 additions');
const browser = await launch();
let id;
try {
	const c = await browser.newContext({
		viewport: { width: 1500, height: 1000 },
	});
	c.setDefaultTimeout(15000);
	await c.addCookies(adminCookies());
	await c.addInitScript(() => {
		localStorage.setItem('neco-design-bar', 'on');
		localStorage.setItem('neco-dual-preview', 'off');
	});
	const page = await c.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	id = wp(
		'post',
		'create',
		'--post_type=page',
		'--post_status=publish',
		'--post_title=S1 additional controls',
		'--porcelain',
	);
	const image = testImage();
	await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
	const fixture = await page.evaluate((url) => {
		const b = window.wp.blocks.createBlock;
		const heading = b('core/heading', { content: 'S1 123' });
		const image = b('core/image', {
			url,
			alt: 'S1 original',
			sizeSlug: 'large',
			linkDestination: 'none',
		});
		const group = b('core/group', {}, [heading, image]);
		window.wp.data.dispatch('core/block-editor').resetBlocks([group]);
		window.wp.data.dispatch('core/block-editor').selectBlock(image.clientId);
		return {
			image: image.clientId,
			heading: heading.clientId,
			group: group.clientId,
		};
	}, image);
	const bar = page.getByRole('toolbar', { name: 'デザインバー（WP-NECO）' });
	await bar.waitFor();
	const attrs = (clientId) =>
		page.evaluate(
			(id) => window.wp.data.select('core/block-editor').getBlockAttributes(id),
			clientId,
		);
	await bar.getByRole('button', { name: '画像', exact: true }).click();
	const pop = page.locator('.neco-bar-popover');
	await pop.getByRole('button', { name: '正方形', exact: true }).click();
	t.check(
		'image crop uses the core aspectRatio attribute',
		(await attrs(fixture.image)).aspectRatio,
		'1',
	);
	await pop.getByRole('button', { name: '全体を見せる', exact: true }).click();
	t.check(
		'image fit uses the core scale attribute',
		(await attrs(fixture.image)).scale,
		'contain',
	);
	await pop
		.getByRole('textbox', { name: '代替テキスト（画像の説明）', exact: true })
		.fill('S1 updated alternative');
	t.check(
		'image alt text updates the real block',
		(await attrs(fixture.image)).alt,
		'S1 updated alternative',
	);
	const inputs = pop.locator('.focal-point-picker__controls input');
	await inputs.nth(0).fill('75');
	await inputs.nth(0).press('Tab');
	await inputs.nth(1).fill('25');
	await inputs.nth(1).press('Tab');
	t.check(
		'focal point is stored as normalized coordinates',
		(await attrs(fixture.image)).necoFx?.static?.focal,
		{ x: 0.75, y: 0.25 },
	);
	await pop.getByRole('button', { name: 'モノクロ', exact: true }).click();
	t.check(
		'image filter shares the Motion attribute',
		(await attrs(fixture.image)).necoFx?.static?.filter,
		'grayscale',
	);
	await page.keyboard.press('Escape');
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.heading,
	);
	await bar.getByRole('button', { name: '文字', exact: true }).click();
	await page
		.getByRole('button', { name: 'サイドバーで詳しく設定 →', exact: true })
		.click();
	await page.locator('.block-editor-block-inspector .neco-flash').waitFor();
	t.ok(
		'details switches to and highlights the typography panel',
		await page
			.locator('.block-editor-block-inspector .neco-flash')
			.evaluate(
				(el) =>
					el.className.includes('typography') ||
					Boolean(el.closest('.block-editor-panel-typography')),
			),
	);
	await bar.getByRole('button', { name: '動き', exact: true }).click();
	const gallery = page.locator('.neco-gallery');
	t.check(
		'gallery has all five tabs',
		await gallery.getByRole('tab').count(),
		5,
	);
	await gallery.getByRole('tab', { name: /スクロール/ }).click();
	await gallery
		.getByRole('checkbox', { name: 'パララックス', exact: true })
		.check();
	t.ok(
		'scroll tab writes the real parallax effect',
		(await attrs(fixture.heading)).necoFx?.anim?.some(
			(e) => e.effect === 'scroll.parallax',
		),
	);
	await gallery.getByRole('tab', { name: /文字/ }).click();
	const tile = gallery.locator(
		'.neco-gallery__cell[data-effect="reveal.blur-in"]',
	);
	await tile.waitFor();
	const effect = await tile.getAttribute('data-effect');
	await tile.locator('.neco-gallery__tile').click();
	t.check(
		'text tab writes the selected entrance',
		(await attrs(fixture.heading)).necoFx?.anim?.find((e) => e.id === 'rv')
			?.effect,
		effect,
	);
	await gallery
		.getByRole('combobox', { name: '登場するときの文字の分け方', exact: true })
		.selectOption('chars');
	t.check(
		'text split controls share the sidebar values',
		(await attrs(fixture.heading)).necoFx?.anim?.find((e) => e.id === 'rv')
			?.params?.split,
		'chars',
	);
	await page.keyboard.press('Escape');
	await page.evaluate(() => window.wp.data.dispatch('core/editor').savePost());
	await page.waitForFunction(
		() =>
			!window.wp.data.select('core/editor').isSavingPost() &&
			!window.wp.data.select('core/editor').isEditedPostDirty(),
	);
	const publicPage = await c.newPage();
	await publicPage.goto(`${BASE}/?page_id=${id}`);
	t.check(
		'public focal position matches the selected point',
		await publicPage
			.locator('main .wp-block-image img')
			.evaluate((el) => getComputedStyle(el).objectPosition),
		'75% 25%',
	);
	await publicPage.close();
	await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
	t.ok(
		'new image and text settings reopen without validation errors',
		await page.evaluate(() => {
			const walk = (bs) =>
				bs.every((b) => b.isValid !== false && walk(b.innerBlocks));
			return walk(window.wp.data.select('core/block-editor').getBlocks());
		}),
	);
	t.check('new S1 controls have no JavaScript errors', errors, []);
	await c.close();
} finally {
	if (id) wp('post', 'delete', id, '--force');
	await browser.close();
	t.done();
}
