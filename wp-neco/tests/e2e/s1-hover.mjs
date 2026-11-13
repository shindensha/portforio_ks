/** CSS rules must retain their meaning when the canvas belongs to another window. */
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { launch, runner } from './lib.mjs';
const t = runner('WP-NECO S1 hover CSS checks');
const source = ts.transpileModule(
	readFileSync(
		new URL('../../packages/editor-core/src/hover-mirror.ts', import.meta.url),
		'utf8',
	),
	{
		compilerOptions: {
			target: ts.ScriptTarget.ES2022,
			module: ts.ModuleKind.ESNext,
		},
	},
).outputText;
const browser = await launch();
try {
	const page = await browser.newPage();
	const results = await page.evaluate(async (source) => {
		const url = URL.createObjectURL(
			new Blob([source], { type: 'text/javascript' }),
		);
		const { forceHover } = await import(url);
		URL.revokeObjectURL(url);
		const frame = document.createElement('iframe');
		document.body.append(frame);
		const doc = frame.contentDocument,
			el = doc.createElement('div');
		el.id = 'target';
		el.textContent = 'Hover';
		doc.body.append(el);
		const sheet = doc.createElement('style');
		sheet.textContent =
			'@layer base { #target:hover { color: rgb(1,2,3) } } @media (min-width: 50000px) { #target:hover { color: red } } @supports (not-a-property: no) { #target:hover { color: red } }';
		doc.head.append(sheet);
		const color = () => frame.contentWindow.getComputedStyle(el).color;
		forceHover(el, true);
		const realm = color() === 'rgb(1, 2, 3)';
		sheet.textContent = '#target:hover { color: rgb(4,5,6) }';
		forceHover(el, true);
		const text = color() === 'rgb(4, 5, 6)';
		sheet.sheet.insertRule('#target:hover { color: rgb(7,8,9) }', 1);
		forceHover(el, true);
		const cssom = color() === 'rgb(7, 8, 9)';
		sheet.sheet.insertRule('#target:hover::before { content: ":hover" }', 2);
		forceHover(el, true);
		const content =
			frame.contentWindow.getComputedStyle(el, '::before').content ===
			'":hover"';
		forceHover(el, true);
		const singleton = doc.querySelectorAll('#neco-hover-mirror').length === 1;
		const adopted = new frame.contentWindow.CSSStyleSheet();
		adopted.replaceSync('#target:hover { background-color: rgb(10,11,12) }');
		doc.adoptedStyleSheets = [adopted];
		forceHover(el, true);
		const adopt =
			frame.contentWindow.getComputedStyle(el).backgroundColor ===
			'rgb(10, 11, 12)';
		forceHover(el, false);
		const clear =
			!el.classList.contains('is-neco-hover') && color() !== 'rgb(7, 8, 9)';
		frame.remove();
		return {
			'iframe CSS, layer, media and supports conditions': realm,
			'stylesheet text changes with unchanged sheet count': text,
			'CSSOM updates with unchanged sheet count': cssom,
			'CSS declaration values remain unchanged': content,
			'one mirror per document': singleton,
			'adopted stylesheets': adopt,
			'restoration of the normal state': clear,
		};
	}, source);
	for (const [label, value] of Object.entries(results)) t.ok(label, value);
} finally {
	await browser.close();
	t.done();
}
