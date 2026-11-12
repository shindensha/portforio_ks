/** S1: real design-bar controls, shared editing context, previews, persistence and Undo. */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp } from './wp.mjs';

const t = runner('WP-NECO S1 editor checks');
const browser = await launch();
let id;
try {
	const context = await browser.newContext({
		viewport: { width: 1500, height: 1000 },
	});
	await context.addCookies(adminCookies());
	await context.addInitScript(() => {
		localStorage.setItem('neco-design-bar', 'on');
		if (!localStorage.getItem('neco-dual-preview'))
			localStorage.setItem('neco-dual-preview', 'off');
	});
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	id = wp(
		'post',
		'create',
		'--post_type=page',
		'--post_status=publish',
		'--post_title=S1 editor fixture',
		'--porcelain',
	);
	await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
	const fixture = await page.evaluate(() => {
		const w = window.wp,
			b = w.blocks.createBlock;
		const heading = b('core/heading', { content: 'S1 heading' });
		const button = b('core/button', {
			text: 'S1 button',
			url: '#s1',
			style: { border: { radius: '0px' } },
		});
		const group = b(
			'core/group',
			{ style: { spacing: { padding: { top: '20px', bottom: '20px' } } } },
			[heading, b('core/buttons', {}, [button])],
		);
		w.data.dispatch('core/block-editor').resetBlocks([group]);
		w.data.dispatch('core/block-editor').selectBlock(group.clientId);
		return {
			group: group.clientId,
			heading: heading.clientId,
			button: button.clientId,
		};
	});
	const bar = page.getByRole('toolbar', { name: 'デザインバー（WP-NECO）' });
	await bar.waitFor();
	t.ok('design bar appears for a selected block', await bar.isVisible());
	const attrs = (clientId) =>
		page.evaluate(
			(id) => window.wp.data.select('core/block-editor').getBlockAttributes(id),
			clientId,
		);
	await bar.getByRole('button', { name: '余白', exact: true }).click();
	const row = page.getByRole('group', {
		name: '内側の余白（上下）',
		exact: true,
	});
	await row.waitFor();
	await row.locator('button').nth(2).click();
	const pc = await attrs(fixture.group);
	t.ok(
		'one spacing choice updates both vertical sides',
		pc.style.spacing.padding.top === pc.style.spacing.padding.bottom &&
			pc.style.spacing.padding.top.startsWith('var:preset|spacing|'),
	);
	await page.evaluate(() => window.wp.data.dispatch('core/editor').undo());
	t.check(
		'one Undo restores both spacing values',
		(await attrs(fixture.group)).style.spacing.padding,
		{ top: '20px', bottom: '20px' },
	);

	await page.keyboard.press('Escape');
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.heading,
	);
	await bar.getByRole('button', { name: '色', exact: true }).click();
	await page
		.locator('.neco-bar-popover .components-circular-option-picker')
		.first()
		.locator('button')
		.first()
		.click();
	t.ok(
		'heading color uses a core palette slug',
		typeof (await attrs(fixture.heading)).textColor === 'string',
	);
	await page.evaluate(() => window.wp.data.dispatch('core/editor').undo());
	await page.keyboard.press('Escape');
	await bar.getByRole('button', { name: '文字', exact: true }).click();
	await page
		.getByRole('group', { name: '文字の大きさ', exact: true })
		.locator('button')
		.nth(2)
		.click();
	t.ok(
		'type tool stores a font-size preset',
		typeof (await attrs(fixture.heading)).fontSize === 'string',
	);
	await page.evaluate(() => window.wp.data.dispatch('core/editor').undo());
	await page.keyboard.press('Escape');
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.button,
	);
	await bar.getByRole('button', { name: '形', exact: true }).click();
	await page
		.getByRole('group', { name: '角の丸み', exact: true })
		.getByRole('button', { name: '中', exact: true })
		.click();
	t.check(
		'shape tool updates the core border radius',
		(await attrs(fixture.button)).style.border.radius,
		'8px',
	);
	await page.evaluate(() => window.wp.data.dispatch('core/editor').undo());
	t.check(
		'one Undo restores the button radius',
		(await attrs(fixture.button)).style.border.radius,
		'0px',
	);
	await page.keyboard.press('Escape');
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.group,
	);
	await bar
		.getByRole('group', { name: '編集する画面' })
		.getByRole('button', { name: 'スマホ', exact: true })
		.click();
	t.check(
		'phone choice synchronizes the core preview',
		await page.evaluate(() =>
			window.wp.data.select('core/editor').getDeviceType(),
		),
		'Mobile',
	);
	t.check(
		'phone choice synchronizes the shared store',
		await page.evaluate(() =>
			window.wp.data.select('neco/editing-context').getDevice(),
		),
		'mobile',
	);
	await page.waitForFunction(
		() =>
			document
				.querySelector('iframe[name="editor-canvas"]')
				.getBoundingClientRect().width <= 781,
	);
	t.ok(
		'phone preview narrows the actual editor canvas',
		await page
			.locator('iframe[name="editor-canvas"]')
			.evaluate((el) => el.getBoundingClientRect().width <= 781),
	);
	await bar.getByRole('button', { name: '余白', exact: true }).click();
	await row.waitFor();
	await row.locator('button').nth(2).click();
	const mobile = await attrs(fixture.group);
	t.check('phone spacing keeps PC values', mobile.style.spacing.padding, {
		top: '20px',
		bottom: '20px',
	});
	t.ok(
		'phone spacing uses the same mobile attributes as drag controls',
		Boolean(mobile.necoSize?.mobile?.paddingTop) &&
			mobile.necoSize.mobile.paddingTop ===
				mobile.necoSize.mobile.paddingBottom,
	);
	await page.keyboard.press('Escape');
	await bar.getByRole('button', { name: '上書きを外す', exact: true }).click();
	t.ok(
		'clear override removes only the phone value',
		!(await attrs(fixture.group)).necoSize?.mobile,
	);
	await bar
		.getByRole('group', { name: '編集する画面' })
		.getByRole('button', { name: 'PC', exact: true })
		.click();
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.button,
	);
	const canvas = page.frameLocator('iframe[name="editor-canvas"]');
	await canvas.locator(`#block-${fixture.button}`).evaluate((el) => {
		const style = el.ownerDocument.createElement('style');
		style.textContent = `#${el.id} .wp-block-button__link:hover{border-top:7px solid rgb(11,22,33)}`;
		el.ownerDocument.head.appendChild(style);
	});
	await bar
		.getByRole('group', { name: '編集する状態' })
		.getByRole('button', { name: 'ホバー', exact: true })
		.click();
	t.check(
		'forced hover mirrors styles from the iframe realm',
		await canvas
			.locator(`#block-${fixture.button} .wp-block-button__link`)
			.evaluate((el) => getComputedStyle(el).borderTopWidth),
		'7px',
	);
	t.check(
		'hover state disables spacing',
		await bar
			.getByRole('button', { name: '余白', exact: true })
			.getAttribute('aria-disabled'),
		'true',
	);
	await bar.getByRole('button', { name: '色', exact: true }).click();
	const hoverPalette = page
		.locator('.neco-bar-popover .components-circular-option-picker')
		.nth(1);
	await hoverPalette.locator('button').first().click();
	const hoverColor = (await attrs(fixture.button)).necoFx?.static?.hover
		?.background;
	t.ok(
		'hover palette stores a token in hover settings',
		typeof hoverColor === 'string' &&
			hoverColor.startsWith('var:preset|color|'),
	);
	await page.keyboard.press('Escape');
	await bar
		.getByRole('group', { name: '編集する状態' })
		.getByRole('button', { name: '通常', exact: true })
		.click();
	t.ok(
		'normal state clears forced hover markers',
		(await canvas.locator('.is-neco-hover').count()) === 0,
	);
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.group,
	);
	await page.evaluate(() => window.wp.data.dispatch('core/editor').savePost());
	await page.waitForFunction(
		() =>
			!window.wp.data.select('core/editor').isSavingPost() &&
			!window.wp.data.select('core/editor').isEditedPostDirty(),
	);
	await bar.getByRole('button', { name: '動き', exact: true }).click();
	const cell = page.locator('.neco-gallery__cell').first();
	await cell.waitFor();
	const candidate = await cell.getAttribute('data-effect');
	const before = JSON.stringify(await attrs(fixture.group));
	const blockDOM = () =>
		canvas.locator(`#block-${fixture.group}`).evaluate((el) =>
			JSON.stringify({
				classes: el.className,
				style: el.getAttribute('style'),
				data: Array.from(el.attributes)
					.filter((a) => a.name.startsWith('data-neco-'))
					.map((a) => [a.name, a.value])
					.sort(),
			}),
		);
	const originalDOM = await blockDOM();
	await cell.locator('.neco-gallery__tile').hover();
	await page.waitForTimeout(180);
	t.check(
		'trying a candidate leaves block attributes unchanged',
		JSON.stringify(await attrs(fixture.group)),
		before,
	);
	t.check(
		'trying a candidate leaves the post clean',
		await page.evaluate(() =>
			window.wp.data.select('core/editor').isEditedPostDirty(),
		),
		false,
	);
	await page.mouse.move(5, 100);
	await page.waitForTimeout(100);
	t.check(
		'leaving a candidate restores classes, styles and data attributes',
		await blockDOM(),
		originalDOM,
	);
	await cell.locator('.neco-gallery__tile').evaluate((el) => el.focus());
	await page.keyboard.press('Escape');
	await page.waitForTimeout(240);
	t.check(
		'closing before the preview delay leaves no pending DOM change',
		await blockDOM(),
		originalDOM,
	);
	t.check(
		'closing a trial leaves attributes unchanged',
		JSON.stringify(await attrs(fixture.group)),
		before,
	);
	await bar.getByRole('button', { name: '動き', exact: true }).click();
	await cell.waitFor();
	await cell.locator('.neco-gallery__fav').click();
	await page
		.locator('.neco-gallery__filters')
		.getByRole('button', { name: 'お気に入り', exact: true })
		.click();
	t.ok(
		'favorite filter retains the marked candidate',
		(await page
			.locator(`.neco-gallery__cell[data-effect="${candidate}"]`)
			.count()) === 1,
	);
	const gallerySearch = page.getByRole('searchbox', { name: '動きを探す' });
	await gallerySearch.fill('zz-no-such-effect');
	t.check(
		'gallery search filters nonmatching effects',
		await page.locator('.neco-gallery__cell').count(),
		0,
	);
	await gallerySearch.fill('');
	await page
		.locator('.neco-gallery__filters')
		.getByRole('button', { name: 'おすすめ', exact: true })
		.click();
	await cell.locator('.neco-gallery__tile').click();
	t.check(
		'choosing a candidate stores its effect',
		(await attrs(fixture.group)).necoFx?.anim?.find((x) => x.id === 'rv')
			?.effect,
		candidate,
	);
	await page.evaluate(() => window.wp.data.dispatch('core/editor').undo());
	t.check(
		'one Undo removes the chosen effect',
		JSON.stringify(await attrs(fixture.group)),
		before,
	);
	await page.keyboard.press('Escape');
	await page.setViewportSize({ width: 800, height: 700 });
	await page.evaluate(() =>
		window.wp.data.dispatch('core/editor').setDeviceType('Mobile'),
	);
	await canvas
		.locator(`#block-${fixture.group}`)
		.evaluate((el) => (el.style.minHeight = '2000px'));
	await page.waitForTimeout(500);
	const placement = await page.evaluate(() => {
		const b = document.querySelector('.neco-bar').getBoundingClientRect();
		const f = document
			.querySelector('iframe[name="editor-canvas"]')
			.getBoundingClientRect();
		return {
			inside: b.top >= f.top && b.bottom <= f.bottom && b.right <= f.right,
			wrapped: b.height > 44,
			bar: b.toJSON(),
			frame: f.toJSON(),
			style: document.querySelector('.neco-bar').getAttribute('style'),
			device: window.wp.data.select('core/editor').getDeviceType(),
			boxSizing: getComputedStyle(document.querySelector('.neco-bar'))
				.boxSizing,
		};
	});
	if (!placement.inside || !placement.wrapped)
		console.log('S1 geometry', JSON.stringify(placement));
	t.ok(
		'long blocks keep the wrapped bar inside the visible canvas',
		placement.inside,
	);
	t.ok('the narrow viewport exercises a multiline bar', placement.wrapped);
	await canvas
		.locator(`#block-${fixture.group}`)
		.evaluate((el) => el.style.removeProperty('min-height'));
	await page.evaluate(() =>
		window.wp.data.dispatch('core/editor').setDeviceType('Desktop'),
	);
	await page.setViewportSize({ width: 1500, height: 1000 });
	await bar.locator('.neco-bar__close').click();
	t.ok('bar close hides the bar', (await bar.count()) === 0);
	t.check(
		'closing the bar persists the preference',
		await page.evaluate(() => localStorage.getItem('neco-design-bar')),
		'off',
	);
	await page.locator('body').press('Control+k');
	const search = page.getByPlaceholder(
		/コマンドや設定を検索|Search commands and settings/i,
	);
	await search.fill('デザインバーを表示');
	await page
		.getByRole('option', { name: /WP-NECO：デザインバーを表示/ })
		.click();
	t.ok('command palette can reopen the bar', await bar.isVisible());
	await page.evaluate(
		(id) =>
			window.wp.data
				.dispatch('core/block-editor')
				.setBlockEditingMode(id, 'contentOnly'),
		fixture.group,
	);
	await bar.waitFor({ state: 'hidden' });
	t.check('content-only blocks hide design controls', await bar.count(), 0);
	await page.evaluate(
		(id) =>
			window.wp.data
				.dispatch('core/block-editor')
				.setBlockEditingMode(id, 'default'),
		fixture.group,
	);
	await bar.waitFor();
	await page.evaluate(() => window.wp.data.dispatch('core/editor').savePost());
	await page.waitForFunction(
		() =>
			!window.wp.data.select('core/editor').isSavingPost() &&
			!window.wp.data.select('core/editor').isEditedPostDirty(),
	);
	await page.evaluate(
		(id) => window.wp.data.dispatch('core/block-editor').selectBlock(id),
		fixture.button,
	);
	await bar
		.getByRole('group', { name: '編集する状態' })
		.getByRole('button', { name: 'ホバー', exact: true })
		.click();
	await page.waitForTimeout(350);
	const hoverExpected = await canvas
		.locator(`#block-${fixture.button} .wp-block-button__link`)
		.evaluate((el) => getComputedStyle(el).backgroundColor);
	await bar.getByRole('button', { name: '動き', exact: true }).click();
	const hoverTile = page
		.locator('.neco-gallery__cell .neco-gallery__tile')
		.first();
	await hoverTile.hover();
	await page.waitForTimeout(180);
	await page.mouse.move(5, 100);
	await page.waitForTimeout(300);
	t.ok(
		'leaving a hover candidate preserves the forced hover state on the button',
		await canvas
			.locator(`#block-${fixture.button} .wp-block-button__link`)
			.evaluate((el) => el.classList.contains('is-neco-hover')),
	);
	t.check(
		'leaving a hover candidate preserves its saved hover color',
		await canvas
			.locator(`#block-${fixture.button} .wp-block-button__link`)
			.evaluate((el) => getComputedStyle(el).backgroundColor),
		hoverExpected,
	);
	await page.keyboard.press('Escape');

	const publicPage = await context.newPage();
	await publicPage.goto(`${BASE}/?page_id=${id}`);
	await publicPage.locator('.wp-block-button__link').hover();
	await publicPage.waitForTimeout(350);
	t.check(
		'saved hover color matches the public page',
		await publicPage
			.locator('.wp-block-button__link')
			.evaluate((el) => getComputedStyle(el).backgroundColor),
		hoverExpected,
	);
	await publicPage.close();
	await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
	const validity = await page.evaluate(() => {
		const blocks = window.wp.data.select('core/block-editor').getBlocks();
		const walk = (bs) =>
			bs.every((b) => b.isValid !== false && walk(b.innerBlocks));
		return walk(blocks);
	});
	t.ok(
		'saved design-bar settings reopen without block validation errors',
		validity,
	);
	await page.evaluate(() =>
		window.wp.data
			.dispatch('core/block-editor')
			.selectBlock(
				window.wp.data.select('core/block-editor').getBlocks()[0].clientId,
			),
	);
	await bar.waitFor();
	// Enabling dual mode through its persisted preference also tests a fresh editor session.
	await page.evaluate(() => localStorage.setItem('neco-dual-preview', 'dual'));
	await page.reload();
	await page.waitForSelector('iframe[name="editor-canvas"]');
	await page.evaluate(() =>
		window.wp.data
			.dispatch('core/block-editor')
			.selectBlock(
				window.wp.data.select('core/block-editor').getBlocks()[0].clientId,
			),
	);
	const phone = page.getByRole('button', {
		name: 'スマホの値を編集',
		exact: true,
	});
	await phone.waitFor();
	await phone.click();
	t.check(
		'clicking the phone preview selects mobile editing',
		await page.evaluate(() =>
			window.wp.data.select('neco/editing-context').getDevice(),
		),
		'mobile',
	);
	t.check(
		'dual preview preserves the PC canvas',
		await page.evaluate(() =>
			window.wp.data.select('core/editor').getDeviceType(),
		),
		'Desktop',
	);
	t.check('S1 editing has no JavaScript errors', errors, []);
	await context.close();
} catch (error) {
	console.error('S1 failure:', error.message);
	t.ok(`suite completed: ${error.message}`, false);
	throw error;
} finally {
	if (id) wp('post', 'delete', id, '--force');
	await browser.close();
	t.done();
}
