/** S2 preview isolation with an actual persistent object-cache drop-in. */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, wpEval } from './wp.mjs';
const t = runner('WP-NECO S2 persistent cache');
const browser = await launch();
let draft, fixture;
try {
	const setup = JSON.parse(
		wpEval(
			String.raw`if(!wp_using_ext_object_cache())throw new RuntimeException('Install the disposable persistent cache first.');wp_set_current_user((int)get_users(array('role'=>'administrator','number'=>1,'fields'=>'ID'))[0]);$p=WPNeco\Plugin::instance();$c=new WPNeco\Modules\Studio\Changeset($p->registry(),$p->store());if($c->active())throw new RuntimeException('Existing studio draft');$fields=$c->fields();$original=$c->current($fields['studio.palette.accent-1']);$fixture=wp_insert_post(array('post_type'=>'page','post_status'=>'publish','post_title'=>'S2 cache fixture','post_content'=>'<!-- wp:paragraph --><p>S2 cache</p><!-- /wp:paragraph -->'));$post=$c->save(array('studio.palette.accent-1'=>'#123456','page.display.header'=>'hide'));$share=WPNeco\Modules\Studio\Changeset::share($post,1);$variant='';foreach(WP_Theme_JSON_Resolver::get_style_variations()as$v)if(($v['title']??'')==='ダーク')$variant=sanitize_title((string)($v['slug']??$v['title']));wp_cache_set('s2-sentinel','persistent-ok','neco_test');echo wp_json_encode(array('id'=>$post->ID,'fixture'=>$fixture,'variant'=>$variant,'original'=>$original,'token'=>$share['token']));`,
		),
	);
	draft = setup.id;
	fixture = setup.fixture;
	t.check(
		'cache persists between separate WordPress processes',
		wpEval("echo wp_cache_get('s2-sentinel','neco_test');"),
		'persistent-ok',
	);
	const c = await browser.newContext();
	const publicPage = await c.newPage();
	await publicPage.goto(`${BASE}/?page_id=${fixture}`);
	const color = (p) =>
		p
			.locator('html')
			.evaluate((el) =>
				getComputedStyle(el)
					.getPropertyValue('--wp--preset--color--accent-1')
					.trim(),
			);
	t.check(
		'warm public cache has the published color',
		await color(publicPage),
		setup.original,
	);
	const shared = await c.newPage();
	const url = new URL(`${BASE}/?page_id=${fixture}`);
	url.searchParams.set('neco_studio', draft);
	url.searchParams.set('neco_share', setup.token);
	const response = await shared.goto(url.href);
	t.check(
		'shared preview returns normally with persistent caching',
		response.status(),
		200,
	);
	t.check('shared preview has draft colors', await color(shared), '#123456');
	t.check(
		'shared preview applies option-backed display changes',
		await shared.locator('.neco-header').count(),
		0,
	);
	url.searchParams.set('neco_variant', setup.variant);
	await shared.goto(url.href);
	t.check(
		'persistent cached preview retains dark variation colors',
		await shared
			.locator('html')
			.evaluate((el) =>
				getComputedStyle(el)
					.getPropertyValue('--wp--preset--color--base')
					.trim(),
			),
		'#15171a',
	);
	t.check(
		'persistent cached preview overlays only the edited accent',
		await color(shared),
		'#123456',
	);
	const during = await c.newPage();
	await during.goto(`${BASE}/?page_id=${fixture}`);
	t.check(
		'public page opened during a preview keeps its own color',
		await color(during),
		setup.original,
	);
	await publicPage.reload();
	t.check(
		'public cache is not contaminated after preview shutdown',
		await color(publicPage),
		setup.original,
	);
	const plain = await c.newPage();
	url.searchParams.delete('neco_share');
	await plain.goto(url.href);
	t.check(
		'draft ID without authorization does not apply changes',
		await color(plain),
		setup.original,
	);
	t.check(
		'preview handling retains unrelated persistent cache entries',
		wpEval("echo wp_cache_get('s2-sentinel','neco_test');"),
		'persistent-ok',
	);
	await c.close();
} finally {
	if (draft)
		wpEval(
			String.raw`wp_delete_post(${fixture},true);$p=WPNeco\Plugin::instance();(new WPNeco\Modules\Studio\Changeset($p->registry(),$p->store()))->discard();wp_cache_delete('s2-sentinel','neco_test');`,
		);
	await browser.close();
	t.done();
}
