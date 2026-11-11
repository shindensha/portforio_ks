// Reuse the real WordPress parser, save renderer and standard support filters.
require('./verify.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const B=require('@wordpress/blocks');
const {JSDOM}=require('jsdom');
const name='suzaku/shaped-cover';
const current=B.getBlockType(name);
const oldMeta=JSON.parse(fs.readFileSync('tests/fixtures/cover-1.13.2.json','utf8'));
let checks=0;
const scenarios=[{}, {foregroundUrl:'https://example.test/photo.jpg',backgroundUrl:'https://example.test/background.jpg',shape:'wave',topShape:'curve',manualSpacing:true,desktopSpacing:-124}, {textAlign:'right',mobileTextAlign:'left',writingMode:'vertical-rl',scrollReveal:true,entranceAnimation:'fade-sides',buttonText:'詳しく',buttonUrl:'https://example.test/'}];
B.unregisterBlockType(name);
const register=window.wp.blocks.registerBlockType;
window.wp.blocks.registerBlockType=(key,settings)=>B.registerBlockType(key,{...oldMeta,...settings});
vm.runInThisContext(fs.readFileSync('tests/fixtures/cover-1.13.2.js','utf8'));
const old=B.getBlockType(name);
const fixtures=scenarios.map(override=>{
	const block=B.createBlock(name,override);
	return {attributes:block.attributes,markup:B.getSaveContent(old,block.attributes),serialized:B.serialize(block)};
});
B.unregisterBlockType(name); B.registerBlockType(name,current); window.wp.blocks.registerBlockType=register;
for(const fixture of fixtures) {
	const a=B.createBlock(name,fixture.attributes).attributes;
	assert.equal(B.getSaveContent(current,a),fixture.markup,'image + text markup must remain compatible with 1.13.2'); checks++;
	assert.equal(B.parse(fixture.serialized)[0].isValid,true); checks++;
}
let gallery=[];
for(const textAlign of ['left','center','right']) for(const mobileTextAlign of ['left','center','right']) for(const writingMode of ['horizontal-tb','vertical-rl','vertical-lr']) {
	const a=B.createBlock(name,{contentLayout:'text-only',textAlign,mobileTextAlign,writingMode,heading:'文字のみのカバー',body:'コンテナ全体の文字を配置できます。',foregroundUrl:'https://example.test/photo.jpg',backgroundUrl:'https://example.test/background.jpg',buttonText:'詳しく見る',backgroundMode:'gradient',backgroundColor:'#172f42',backgroundColor2:'#558d96',shape:'wave'}).attributes;
	const markup=B.getSaveContent(current,a);
	const fragment=JSDOM.fragment(markup);
	assert.equal(fragment.querySelector('.sbx-media-column'),null); checks++;
	assert.equal(fragment.querySelector('.sbx-foreground-placeholder'),null); checks++;
	assert.equal(fragment.querySelector('.sbx-foreground'),null); checks++;
	assert(fragment.querySelector('.sbx-background'),'background media must remain available'); checks++;
	assert(fragment.querySelector('.sbx-text-only .sbx-text-column')); checks++;
	assert.equal(fragment.querySelector('section').style.getPropertyValue('--sbx-text-align'),textAlign); checks++;
	assert.equal(fragment.querySelector('section').style.getPropertyValue('--sbx-mobile-text-align'),mobileTextAlign); checks++;
	const serialized=B.serialize(B.createBlock(name,a));
	const parsed=B.parse(serialized)[0];
	assert.equal(parsed.isValid,true); checks++;
	assert.equal(parsed.attributes.contentLayout,'text-only'); checks++;
	assert.equal(parsed.attributes.foregroundUrl,a.foregroundUrl,'switching layout preserves the reusable photo'); checks++;
	assert.equal(parsed.attributes.textAlign,textAlign); checks++;
	assert.equal(parsed.attributes.mobileTextAlign,mobileTextAlign); checks++;
	const restored=JSDOM.fragment(B.getSaveContent(current,{...a,contentLayout:'image-text'}));
	assert(restored.querySelector('.sbx-foreground')); checks++;
	if(textAlign===mobileTextAlign && writingMode==='horizontal-tb') {
		gallery.push(B.getSaveContent(current,{...a,backgroundUrl:'',heading:textAlign==='left'?'左揃えのカバー':textAlign==='right'?'右揃えのカバー':'中央揃えのカバー',minHeight:360}));
	}
}
const base=B.createBlock(name,{contentLayout:'text-only',foregroundUrl:'https://example.test/photo.jpg'}).attributes;
const edit=current.edit({attributes:base,setAttributes:()=>{}});
function walk(node,fn) {if(!node||typeof node!=='object')return;if(Array.isArray(node)){node.forEach(n=>walk(n,fn));return;}fn(node);walk(node.props?.children,fn);}
let media=0,mobileControls=0;
walk(edit,node=>{if(node.props?.className==='sbx-media-column')media++;if(node.props?.label==='スマホの文字揃え')mobileControls++;});
assert.equal(media,0); checks++;
assert.equal(mobileControls,1); checks++;
fs.writeFileSync('tests/text-only.html',`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>文字のみ・配置確認</title><link rel="stylesheet" href="/design.css"><link rel="stylesheet" href="/style.css"><style>body{margin:0;background:#eef2f4;font:16px system-ui,sans-serif}.sbx-cover{margin:0}.test-header{padding:18px;background:#fff}.test-header a{margin-right:20px}</style><body><div class="test-header">文字のみのカバー / 左・中央・右揃え <a href="/tests/navigation-away.html">別ページへ</a></div>${gallery.join('')}<script src="/design.js"></script><script src="/view.js"></script></body></html>`);
console.log(`PASS: ${checks} text-only, alignment and 1.13.2 compatibility checks`);
