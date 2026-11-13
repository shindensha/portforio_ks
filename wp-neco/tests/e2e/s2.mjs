/** S2: real controls, request failures, isolated previews, sharing and publication. */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, wpEval } from './wp.mjs';
const t = runner('WP-NECO S2 browser checks');
const browser = await launch();
const backup = wpEval(
	String.raw`$c=new WPNeco\Modules\Studio\Changeset(WPNeco\Plugin::instance()->registry(),WPNeco\Plugin::instance()->store());if($c->active())throw new RuntimeException('Existing draft; use a clean disposable site.');$s=WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles(wp_get_theme(),true);echo base64_encode(serialize(array('style'=>$s['ID'],'content'=>get_post($s['ID'])->post_content,'site'=>get_option('neco_site',null),'motion'=>get_option('neco_motion_site',null))));`,
);
try {
	const context = await browser.newContext({
		viewport: { width: 1500, height: 1000 },
	});
	await context.addCookies(adminCookies());
	const page = await context.newPage();
	context.setDefaultTimeout(15000);
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	const preview = page.frameLocator('iframe[title="サイトのプレビュー"]');
	const field = (id) => page.locator(`[data-field="${id}"]`);
	const api = (path, method = 'GET', data) =>
		page.evaluate(
			async ({ path, method, data }) =>
				window.wp.apiFetch({
					path: '/neco/v1/studio' + path,
					method,
					...(data ? { data } : {}),
				}),
			{ path, method, data },
		);
	const waitPreview = async () => {
		await page.waitForFunction(() =>
			(() => {
				const f = document.querySelector('iframe');
				return (
					f?.contentWindow?.necoStudioPreview &&
					f.contentWindow.location.href === f.src
				);
			})(),
		);
		await preview
			.locator('#neco-studio-instant')
			.waitFor({ state: 'attached' });
	};
	const color = async (p, slug = 'accent-1') =>
		p.locator('html').evaluate(
			(el, slug) =>
				getComputedStyle(el)
					.getPropertyValue('--wp--preset--color--' + slug)
					.trim(),
			slug,
		);
	const waitColor = async (value, slug = 'accent-1') => {
		await page.waitForFunction(
			({ value, slug }) => {
				const doc = document.querySelector('iframe')?.contentDocument;
				return (
					doc &&
					doc.defaultView
						.getComputedStyle(doc.documentElement)
						.getPropertyValue('--wp--preset--color--' + slug)
						.trim() === value
				);
			},
			{ value, slug },
		);
	};
	const saved = () =>
		page.getByText('下書きに保存しました', { exact: true }).waitFor();
	await page.goto(`${BASE}/wp-admin/admin.php?page=neco-design-studio`);
	await page.locator('.neco-studio').waitFor();
	await waitPreview();
	const data = await api('');
	t.check('all 90 studio controls are exposed', data.fields.length, 90);
	t.ok(
		'opening the studio creates an empty private draft',
		data.draft.id && Object.keys(data.draft.changes).length === 0,
	);
	const original = data.fields.find(
		(f) => f.id === 'studio.palette.accent-1',
	).value;
	const anon = await browser.newContext();
	const publicPage = await anon.newPage();
	await publicPage.goto(BASE);
	t.check(
		'initial preview matches the published palette',
		await color(preview),
		original,
	);
	await page.locator('.neco-studio__sections').getByRole('button', { name: /^色/ }).click();
	await field('studio.palette.accent-1')
		.locator('.components-circular-option-picker__option[aria-label="背景"]')
		.click();
	await waitColor('#ffffff');
	t.check(
		'palette changes reach the preview before publication',
		await color(preview),
		'#ffffff',
	);
	await saved();
	t.check(
		'autosave stores the new draft value',
		(await api('')).draft.changes['studio.palette.accent-1'],
		'#ffffff',
	);
	const saveRoute = '**/wp-json/neco/v1/studio/draft*';
	let releaseSave;
	const gate = new Promise((resolve) => {
		releaseSave = resolve;
	});
	let queuedRequests = 0;
	await page.route(saveRoute, async (route) => {
		if (route.request().method() === 'POST') {
			queuedRequests++;
			if (queuedRequests === 1) await gate;
		}
		await route.continue();
	});
	const firstRequest = page.waitForRequest(
		(req) => req.method() === 'POST' && req.url().includes('/studio/draft'),
	);
	await field('studio.palette.accent-1')
		.locator('.components-circular-option-picker__option[aria-label="文字"]')
		.click();
	await firstRequest;
	await field('studio.palette.accent-1')
		.locator('.components-circular-option-picker__option[aria-label="背景"]')
		.click();
	await page.waitForTimeout(950);
	t.check(
		'autosaves wait for an in-flight save before sending the next value',
		queuedRequests,
		1,
	);
	releaseSave();
	await saved();
	await page.unroute(saveRoute);
	t.check(
		'queued autosaves retain the latest value',
		(await api('')).draft.changes['studio.palette.accent-1'],
		'#ffffff',
	);

	await publicPage.reload();
	t.check(
		'autosave leaves the public page unchanged',
		await color(publicPage),
		original,
	);
	await page.reload();
	await page.locator('.neco-studio').waitFor();
	await waitPreview();
	await waitColor('#ffffff');
	await page.locator('.neco-studio__sections').getByRole('button', { name: /^色/ }).click();
	t.check(
		'reopening restores the saved draft preview',
		await color(preview),
		'#ffffff',
	);
	await field('studio.palette.accent-1')
		.getByRole('button', { name: '元に戻す', exact: true })
		.click();
	await waitColor(original);
	await saved();
	t.check(
		'reverting a previously saved value restores the true baseline',
		await color(preview),
		original,
	);
	await page.getByRole('button', { name: 'スマホ', exact: true }).click();
	t.check(
		'phone preview is 390 pixels',
		await page.locator('iframe').evaluate((el) => el.contentWindow.innerWidth),
		390,
	);
	await page.getByRole('button', { name: 'タブレット', exact: true }).click();
	t.check(
		'tablet preview is 820 pixels',
		await page.locator('iframe').evaluate((el) => el.contentWindow.innerWidth),
		820,
	);
	await page.getByRole('button', { name: 'PC', exact: true }).click();
	const choices = await page
		.getByRole('combobox', { name: 'ページ', exact: true })
		.locator('option')
		.evaluateAll((els) => els.map((x) => x.value));
	for (const type of [
		'front',
		'post',
		'page',
		'archive',
		'search',
		'notFound',
	]) {
		t.ok(`${type} preview has a representative URL`, choices.includes(type));
		await page
			.getByRole('combobox', { name: 'ページ', exact: true })
			.selectOption(type);
		await waitPreview();
		t.ok(`${type} preview renders`, await preview.locator('body').isVisible());
	}
	await page
		.getByRole('combobox', { name: 'ページ', exact: true })
		.selectOption('front');
	await waitPreview();
	const variants = page.getByRole('combobox', {
		name: 'スタイルの見本',
		exact: true,
	});
	const dark = await variants
		.locator('option')
		.evaluateAll(
			(els) => els.find((x) => x.textContent.includes('ダーク'))?.value,
		);
	t.ok('dark style is available', dark);
	await variants.selectOption(dark);
	await waitPreview();
	t.check(
		'dark variation changes the preview palette',
		await color(preview, 'base'),
		'#15171a',
	);
	await publicPage.reload();
	t.check(
		'variation selection leaves the public page unchanged',
		await color(publicPage),
		original,
	);
	await variants.selectOption('');
	await waitPreview();
	const guestToggle = page.getByLabel('ログアウト時の表示', { exact: true });
	await guestToggle.check();
	await page.waitForFunction(
		() =>
			new URL(document.querySelector('iframe').src).searchParams.get(
				'neco_guest',
			) === '1',
	);
	await waitPreview();
	t.check(
		'guest mode removes the logged-in preview identity',
		await preview.locator('body.logged-in').count(),
		0,
	);
	await guestToggle.uncheck();
	await page.waitForFunction(
		() =>
			!new URL(document.querySelector('iframe').src).searchParams.has(
				'neco_guest',
			),
	);
	await waitPreview();
	t.check(
		'leaving guest mode restores editor identity only inside the preview',
		await preview.locator('body.logged-in').count(),
		1,
	);
	if (data.languages.length) {
		const language =
			data.languages.find((l) => l.slug !== 'ja') || data.languages[0];
		await page
			.getByRole('combobox', { name: '言語', exact: true })
			.selectOption(language.slug);
		await waitPreview();
		t.ok(
			'language selection renders the matching document language',
			(await preview.locator('html').getAttribute('lang'))
				.toLowerCase()
				.startsWith(language.slug),
		);
		await page
			.getByRole('combobox', { name: '言語', exact: true })
			.selectOption('');
		await waitPreview();
	}

	await page.getByRole('button', { name: '要素から選ぶ', exact: true }).click();
	await preview.locator('main h1,main h2,main p').first().click();
	await field('studio.type.bodyFont').waitFor();
	t.ok(
		'picking text opens the type section',
		(await page.locator('[data-field="studio.typography.bodyFont"]').count()) >
			0 || (await page.locator('[data-field^="studio.type."]').count()) > 0,
	);
	const search = page.getByRole('searchbox', {
		name: '設定を探す',
		exact: true,
	});
	await search.fill('アクセント1');
	await field('studio.palette.accent-1').waitFor();
	t.check(
		'search filters studio fields',
		await page.locator('[data-field]').count(),
		1,
	);
	await search.fill('');
	await page
		.getByRole('button', { name: /^色(?: |$)/ })
		.first()
		.click();
	await field('studio.palette.accent-1')
		.locator('.components-circular-option-picker__option[aria-label="背景"]')
		.click();
	await saved();
	await page.getByRole('button', { name: '共有リンク', exact: true }).click();
	const shareDialog = page.getByRole('dialog', {
		name: '共有リンク',
		exact: true,
	});
	await shareDialog
		.getByRole('button', { name: 'リンクを発行', exact: true })
		.click();
	const linkInput = shareDialog.getByRole('textbox', {
		name: 'リンク（コピーして送ってください）',
		exact: true,
	});
	await linkInput.waitFor();
	const url = await linkInput.inputValue();
	await publicPage.goto(url);
	t.check(
		'anonymous shared preview renders the draft',
		await color(publicPage),
		'#ffffff',
	);
	const variantUrl = new URL(url);
	variantUrl.searchParams.set('neco_variant', dark);
	await publicPage.goto(variantUrl.href);
	t.check(
		'shared variation retains the dark background while applying draft colors',
		await color(publicPage, 'base'),
		'#15171a',
	);
	t.check(
		'shared variation retains the edited accent',
		await color(publicPage),
		'#ffffff',
	);
	await publicPage.goto(url);

	const response = await anon.request.get(`${BASE}/wp-json/neco/v1/studio`);
	t.check(
		'shared viewer still cannot read the editing API',
		response.status(),
		401,
	);
	await shareDialog
		.getByRole('button', { name: 'リンクを止める', exact: true })
		.click();
	await publicPage.reload();
	t.check(
		'revoked link returns to the published appearance',
		await color(publicPage),
		original,
	);
	await shareDialog.locator('.components-modal__header button').click();
	await shareDialog.waitFor({ state: 'hidden' });
	const shared = await api('/share', 'POST', { days: 1 });
	wpEval(
		`update_post_meta(${
			data.draft.id
		},'_neco_share',array('hash'=>hash('sha256','${new URL(
			shared.url,
		).searchParams.get('neco_share')}'),'expires'=>time()-1));`,
	);
	await publicPage.goto(shared.url);
	t.check(
		'expired link returns to the published appearance',
		await color(publicPage),
		original,
	);
	let publishCalls = 0,
		shareCalls = 0;
	const draftRoute = '**/wp-json/neco/v1/studio/draft*';
	await page.route(draftRoute, (route) =>
		route.request().method() === 'POST'
			? route.fulfill({
					status: 503,
					contentType: 'application/json',
					body: JSON.stringify({
						code: 'test_save_failure',
						message: 'S2 fixture save failure',
						data: { status: 503 },
					}),
			  })
			: route.continue(),
	);
	await page.route('**/wp-json/neco/v1/studio/publish*', (route) => {
		publishCalls++;
		return route.continue();
	});
	await page.route('**/wp-json/neco/v1/studio/share*', (route) => {
		if (route.request().method() === 'POST') shareCalls++;
		return route.continue();
	});
	await field('studio.palette.accent-1')
		.locator('.components-circular-option-picker__option[aria-label="文字"]')
		.click();
	await page
		.getByText('下書きを保存できませんでした', { exact: true })
		.waitFor();
	await page.getByRole('button', { name: '公開…', exact: true }).click();
	const publishDialog = page.getByRole('dialog', {
		name: '変更を公開',
		exact: true,
	});
	await publishDialog
		.getByRole('button', { name: '今すぐ公開', exact: true })
		.click();
	await publishDialog.getByText(/下書きを保存できませんでした/).waitFor();
	t.check('failed saving prevents publishing a stale draft', publishCalls, 0);
	await publishDialog
		.getByRole('button', { name: 'やめる', exact: true })
		.click();
	await page.getByRole('button', { name: /^共有リンク/ }).click();
	await shareDialog
		.getByRole('button', { name: /リンクを発行|新しいリンクを発行/ })
		.click();
	await shareDialog.getByText(/下書きを保存できませんでした/).waitFor();
	t.check('failed saving prevents issuing a stale share link', shareCalls, 0);
	await shareDialog.locator('.components-modal__header button').click();
	await shareDialog.waitFor({ state: 'hidden' });
	await page.unroute(draftRoute);
	await field('studio.palette.accent-1')
		.locator('.components-circular-option-picker__option[aria-label="背景"]')
		.click();
	await saved();
	await page.getByRole('button', { name: '公開…', exact: true }).click();
	await publishDialog
		.getByRole('button', { name: '今すぐ公開', exact: true })
		.click();
	await page
		.locator('.neco-studio__notice')
		.getByText('公開しました。', { exact: true })
		.waitFor();
	await page.getByRole('button', { name: '変更 0件', exact: true }).waitFor();
	await publicPage.goto(BASE);
	t.check(
		'explicit publication changes the public appearance',
		await color(publicPage),
		'#ffffff',
	);
	t.check('design studio operations have no JavaScript errors', errors, []);
	await anon.close();
	await context.close();
} finally {
	await browser.close();
	wpEval(
		String.raw`$b=unserialize(base64_decode('${backup}'));$p=WPNeco\Plugin::instance();(new WPNeco\Modules\Studio\Changeset($p->registry(),$p->store()))->discard();wp_update_post(array('ID'=>$b['style'],'post_content'=>wp_slash($b['content'])));foreach(array('neco_site'=>'site','neco_motion_site'=>'motion')as$key=>$label){if($b[$label]===null)delete_option($key);else update_option($key,$b[$label]);}wp_clean_theme_json_cache();`,
	);
	t.done();
}
