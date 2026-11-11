const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.resolve(root, process.argv[2] || 'view.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const sharedCss = fs.readFileSync(path.join(root, 'design.css'), 'utf8');

function page({ reducedMotion = false, scrollReveal = false, mobile = false, navigation = 'navigate', legacyBack = false, timingThrows = false } = {}) {
	const dom = new JSDOM(`<!doctype html><style>${css}\n${sharedCss}
	.sbx-media-column, .sbx-text-column { opacity: 1; }</style>
	<section class="wp-block-suzaku-shaped-cover sbx-cover has-suzaku-design has-side-reveal${scrollReveal ? ' has-scroll-reveal' : ''}"
	data-animation-timing="50" ${scrollReveal ? 'data-scroll-effect="true" style="--sbx-scroll-blur:10px"' : ''}>
	<div class="sbx-media-column">写真</div><div class="sbx-text-column"><div class="sbx-copy">テキスト</div></div>
	</section>`, { runScripts: 'outside-only', url: 'https://example.test/' });
	const win = dom.window;
	const block = win.document.querySelector('section');
	const frames = new Map();
	const timers = new Map();
	const intersections = [];
	const layouts = [];
	let nextId = 0;
	let top = 1400;
	win.innerHeight = mobile ? 844 : 1000;
	win.innerWidth = mobile ? 390 : 1280;
	Object.defineProperty(win.performance, 'getEntriesByType', {configurable:true,value:()=>{
		if(timingThrows) throw new Error('Timing API unavailable');
		return [{type:navigation}];
	}});
	Object.defineProperty(win.performance, 'navigation', {configurable:true,value:{type:legacyBack?2:0}});
	win.matchMedia = () => ({ matches: reducedMotion });
	win.SuzakuDesign = { observeWidth() {} };
	win.requestAnimationFrame = callback => { const id = nextId++; frames.set(id, callback); return id; };
	win.cancelAnimationFrame = id => frames.delete(id);
	win.setTimeout = (callback, delay) => { const id = nextId++; timers.set(id, {callback, delay}); return id; };
	win.clearTimeout = id => timers.delete(id);
	win.IntersectionObserver = class {
		constructor(callback) { this.callback = callback; intersections.push(this); }
		observe() {} disconnect() {}
	};
	win.ResizeObserver = class {
		constructor(callback) { this.callback = callback; layouts.push(this); }
		observe() {} disconnect() {}
	};
	Object.defineProperty(win, 'visualViewport', {value: new win.EventTarget(), configurable: true});
	block.getBoundingClientRect = () => ({ top, height: 600, bottom: top + 600 });
	win.eval(source);
	return {
		win, block, frames,
		position(value) { top = value; },
		flush() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(0)); },
		settle(delay) { for (const [id, timer] of [...timers]) { if (timer.delay <= delay) { timers.delete(id); timer.callback(); } } },
		intersect() { intersections.forEach(observer => observer.callback([{target: block, isIntersecting: true}])); },
		layout() { layouts.forEach(observer => observer.callback([{target: win.document.documentElement}])); },
		show(persisted) { win.dispatchEvent(new win.PageTransitionEvent('pageshow', { persisted })); },
		scroll() { win.dispatchEvent(new win.Event('scroll')); },
		visible() { return win.getComputedStyle(block.querySelector('.sbx-text-column')).opacity === '1'; },
		close() { dom.window.close(); },
	};
}

const tests = [
	['normal entrance still waits for its trigger', () => {
		const p = page();
		p.flush(); assert.equal(p.visible(), false);
		p.position(400); p.scroll(); p.flush(); assert.equal(p.visible(), true);
		p.close();
	}],
	['cached history restoration refreshes without a scroll event', () => {
		const p = page(); p.flush();
		p.position(0); p.show(true);
		assert.equal(p.visible(), true);
		p.close();
	}],
	['a cancelled frame cannot leave updates locked after returning', () => {
		const p = page();
		p.frames.clear(); // A pending frame did not run before the page was suspended.
		p.show(true); p.flush();
		assert.equal(p.visible(), true); // History traversal restores readable content immediately.
		p.position(0); p.scroll(); p.flush();
		assert.equal(p.visible(), true);
		p.close();
	}],
	['a retained pending frame is replaced by exactly one fresh frame', () => {
		const p = page();
		p.position(0); p.show(true);
		assert.equal(p.frames.size, 1);
		assert.equal(p.visible(), true);
		p.close();
	}],
	['non-cached history also handles scroll restoration after pageshow', () => {
		const p = page(); p.flush();
		p.show(false);
		p.position(0); // Browsers can restore persisted scroll state after pageshow.
		p.flush(); assert.equal(p.visible(), true);
		p.close();
	}],
	['already revealed content stays visible on repeated returns', () => {
		const p = page(); p.position(0); p.flush();
		p.position(1400); p.show(true); p.flush(); p.show(true); p.flush();
		assert.equal(p.visible(), true);
		p.close();
	}],
	['combined text/blur and entrance effects recover together', () => {
		const p = page({ scrollReveal: true }); p.flush();
		p.position(-200); p.show(true); p.flush();
		assert.equal(p.visible(), true);
		assert.equal(p.block.style.getPropertyValue('--sbx-copy-opacity'), '1.000');
		p.close();
	}],
	['reduced-motion content remains visible with no scheduled animation', () => {
		const p = page({ reducedMotion: true, scrollReveal: true });
		p.show(true); assert.equal(p.visible(), true);
		assert.equal(p.block.style.getPropertyValue('--sbx-copy-opacity'), '1');
		assert.equal(p.frames.size, 0);
		p.close();
	}],
	['mobile non-cached return can restore scroll after the first frame', () => {
		const p = page({mobile:true,scrollReveal:true}); p.flush(); p.show(false); p.flush();
		p.position(-100); p.settle(150); p.flush();
		assert.equal(p.visible(),true);
		assert.equal(p.block.style.getPropertyValue('--sbx-copy-opacity'),'1.000');
		p.close();
	}],
	['mobile layout shift triggers entrance without a scroll event', () => {
		const p = page({mobile:true}); p.flush(); p.show(false); p.flush();
		p.position(100); p.layout(); p.flush(); assert.equal(p.visible(),true); p.close();
	}],
	['intersection updates recover independently of scroll events', () => {
		const p = page({mobile:true}); p.flush();
		p.position(100); p.intersect(); p.flush(); assert.equal(p.visible(),true); p.close();
	}],
	['mobile visual viewport restoration resumes pending updates', () => {
		const p = page({mobile:true}); p.frames.clear(); p.position(100);
		p.win.visualViewport.dispatchEvent(new p.win.Event('resize'));
		p.flush(); assert.equal(p.visible(),true); p.close();
	}],
	['document resume recovers a frozen mobile page', () => {
		const p = page({mobile:true}); p.frames.clear(); p.position(100);
		p.win.document.dispatchEvent(new p.win.Event('resume'));
		p.flush(); assert.equal(p.visible(),true); p.close();
	}],
	['returning from a hidden tab rechecks the visible document', () => {
		const p = page({mobile:true}); p.frames.clear(); p.position(100);
		Object.defineProperty(p.win.document,'visibilityState',{value:'visible',configurable:true});
		p.win.document.dispatchEvent(new p.win.Event('visibilitychange'));
		p.flush(); assert.equal(p.visible(),true); p.close();
	}],
	['image loading after history restoration recalculates text effects', () => {
		const p = page({mobile:true,scrollReveal:true}); p.flush(); p.show(false); p.flush();
		const image=p.win.document.createElement('img'); p.win.document.body.prepend(image);
		p.position(-100); image.dispatchEvent(new p.win.Event('load'));
		p.flush(); assert.equal(p.visible(),true);
		assert.equal(p.block.style.getPropertyValue('--sbx-copy-opacity'),'1.000'); p.close();
	}],
	['fresh mobile Back reload is readable before pageshow or any animation frame', () => {
		const p=page({mobile:true,scrollReveal:true,navigation:'back_forward'});
		p.frames.clear(); assert.equal(p.visible(),true);
		assert.equal(p.win.getComputedStyle(p.block.querySelector('.sbx-copy')).opacity,'1');
		assert(p.win.document.documentElement.classList.contains('suzaku-history-restored')); p.close();
	}],
	['legacy history timing still restores visibility when modern timing fails', () => {
		const p=page({mobile:true,scrollReveal:true,legacyBack:true,timingThrows:true});
		assert.equal(p.visible(),true); p.close();
	}],
	['pagehide stores a visible snapshot without waiting for resume callbacks', () => {
		const p=page({mobile:true,scrollReveal:true}); p.flush(); assert.equal(p.visible(),false);
		p.win.dispatchEvent(new p.win.PageTransitionEvent('pagehide',{persisted:true}));
		p.frames.clear(); assert.equal(p.visible(),true);
		assert.equal(p.win.getComputedStyle(p.block.querySelector('.sbx-copy')).opacity,'1'); p.close();
	}],
	['restored scroll effects cannot hide the text again after the viewport moves', () => {
		const p=page({mobile:true,scrollReveal:true,navigation:'back_forward'}); p.flush();
		p.position(3000); p.scroll(); p.flush(); p.show(false); p.settle(500); p.flush();
		assert.equal(p.block.style.getPropertyValue('--sbx-copy-opacity'),'1.000');
		assert.equal(p.visible(),true); p.close();
	}],
	['history CSS clears paused transition and transform state', () => {
		const p=page({mobile:true,scrollReveal:true}); p.flush();
		const column=p.block.querySelector('.sbx-text-column');
		column.style.cssText='opacity:0;transform:translateX(64px);transition:opacity 100000ms';
		p.show(true); p.frames.clear();
		assert.equal(p.win.getComputedStyle(column).opacity,'1');
		assert.equal(p.win.getComputedStyle(column).transform,'none');
		assert.equal(p.win.getComputedStyle(column).transition,'none'); p.close();
	}],
	['content inserted by a navigation plugin also inherits history visibility', () => {
		const p=page({mobile:true,scrollReveal:true}); p.flush(); p.show(true);
		const copy=p.block.cloneNode(true); copy.classList.remove('is-side-revealed');
		copy.style.setProperty('--sbx-copy-opacity','.06'); p.win.document.body.append(copy);
		assert.equal(p.win.getComputedStyle(copy.querySelector('.sbx-text-column')).opacity,'1');
		assert.equal(p.win.getComputedStyle(copy.querySelector('.sbx-copy')).opacity,'1'); p.close();
	}],
	['popstate restores readable content even when scroll callbacks never run', () => {
		const p=page({mobile:true,scrollReveal:true}); p.flush();
		p.win.dispatchEvent(new p.win.PopStateEvent('popstate')); p.frames.clear();
		assert.equal(p.visible(),true);
		assert.equal(p.win.getComputedStyle(p.block.querySelector('.sbx-copy')).opacity,'1'); p.close();
	}],
];

let failures = 0;
for (const [name, test] of tests) {
	try { test(); console.log('PASS:', name); }
	catch (error) { failures++; console.error('FAIL:', name, error.message); }
}
if (failures) process.exitCode = 1;
else console.log(`PASS: ${tests.length} history navigation regression scenarios`);
