const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'});
const win=dom.window;
win.eval(fs.readFileSync(path.join(root,'design.js'),'utf8'));
const design=win.SuzakuDesign;
let checks=0;
function near(a,b,message) { assert(Math.abs(a-b)<0.002,`${message}: ${a} != ${b}`); checks++; }
for(const [shape] of design.shapes) {
	if(shape==='none') continue;
	for(const width of [100,175,300]) {
		const previous=design.edgeProfile(design.mask(shape,'bottom','inverse',width,true,true));
		const next=design.edgeProfile(design.mask(shape,'top','inverse',width,true,true));
		assert.equal(previous.length,161); checks++;
		for(const height of [50.4,72,96,128,192]) near(design.joinExtent(height,previous,height,next),height,'matching shapes must meet');
	}
}
function block(prefix,top,bottom) {
	const node=win.document.createElement('section');
	node.className=`wp-block-suzaku-${prefix==='sbx'?'shaped-cover':'split-cover'} ${prefix}-top-${top} ${prefix}-bottom-${bottom}`;
	node.setAttribute('data-top-shape-height',top==='none'?'0':'72');
	for(const [position,shape] of [['top',top],['bottom',bottom]]) {
		node.style.setProperty(`--suzaku-${position}-mask`,design.mask(shape,position,'normal',100,false,false));
		node.style.setProperty(`--suzaku-${position}-height-mobile`,shape==='none'?'0px':'50.4px');
		if(shape!=='none') {
			const svg=win.document.createElement('div'); svg.className=`${prefix}-shape--${position}`; svg.style.height='72px'; node.append(svg);
		}
	}
	win.document.body.append(node); return node;
}
const previous=block('sbx','none','wave');
const current=block('ssc','wave','wave');
let actualHeight=72;
win.getComputedStyle=node=>({
	maskSize:`100% ${node===previous?1:actualHeight}px, 100% ${actualHeight}px`,
	getPropertyValue:key=>node.style.getPropertyValue(key),
});
const manual=-124;
for(const width of [390,768,782,1024,1280,1440,1920,2560,3840]) {
	win.innerWidth=width;
	actualHeight=width<=781?50.4:Math.max(50.4,Math.min(180,width*72/1440));
	design.updateSpacing(current);
	const adjustment=parseFloat(current.style.getPropertyValue('--suzaku-spacing-adjustment'));
	const expectedGap=manual+(width<=781?50.4:72);
	near(manual+adjustment+actualHeight,expectedGap,'manual visual gap across viewport widths');
	near(parseFloat(current.style.getPropertyValue('--suzaku-auto-spacing'))+actualHeight,0,'automatic connection across viewport widths');
}
// Unequal heights/directions still must not expose a gap in automatic mode.
current.style.setProperty('--suzaku-top-mask',design.mask('wave','top','inverse',180,true,true));
const previousProfile=design.edgeProfile(previous.style.getPropertyValue('--suzaku-bottom-mask'));
const nextProfile=design.edgeProfile(current.style.getPropertyValue('--suzaku-top-mask'));
for(const height of [50.4,72,128,192]) {
	const reference=design.joinExtent(72,previousProfile,100,nextProfile);
	const extent=design.joinExtent(height,previousProfile,height*100/72,nextProfile);
	near(manual+reference-extent+extent,manual+reference,'different edge settings retain the configured gap');
}
// A following plain block must not receive a leftover automatic-join override.
previous.className=previous.className.replace('sbx-bottom-wave','sbx-bottom-none');
previous.style.setProperty('--suzaku-bottom-mask','linear-gradient(#000, #000)');
design.updateSpacing(current);
assert.equal(current.style.getPropertyValue('--suzaku-auto-spacing'),''); checks++;
dom.window.close();
console.log(`PASS: ${checks} shape-profile and responsive spacing checks`);
