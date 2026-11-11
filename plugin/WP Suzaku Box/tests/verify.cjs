const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createRequire} = require('node:module');
process.chdir(path.resolve(__dirname,'..'));
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url:'https://example.test'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','MutationObserver','DOMParser']) {
  Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true});
}
globalThis.requestAnimationFrame = fn => setTimeout(fn,0);
const blocks = require('@wordpress/blocks');
const element = require('@wordpress/element');
const hooks = createRequire(require.resolve('@wordpress/blocks'))('@wordpress/hooks');
const components = new Proxy({}, {get:(_,key)=>String(key)});
hooks.addFilter('blocks.registerBlockType','suzaku-test/supports', settings => ({...settings, attributes:{
  ...settings.attributes, align:{type:'string'}, anchor:{type:'string'}, style:{type:'object'}, className:{type:'string'}
}}));
hooks.addFilter('blocks.getSaveContent.extraProps','suzaku-test/supports', (props,type,a)=>({...props,
  id:a.anchor || undefined, className:[blocks.getBlockDefaultClassName(type.name),props.className,a.align&&'align'+a.align,a.className].filter(Boolean).join(' ')
}));
function RichText() {}
RichText.Content = ({tagName='div',value,...props}) => element.createElement(tagName,{...props,dangerouslySetInnerHTML:{__html:value||''}});
function useBlockProps(props) {return props;}
useBlockProps.save = blocks.__unstableGetBlockProps;
const blockEditor = {useBlockProps,RichText,InspectorControls:'InspectorControls',MediaUpload:'MediaUpload',MediaUploadCheck:'MediaUploadCheck',BlockControls:'BlockControls',AlignmentToolbar:'AlignmentToolbar'};
let schema, captured;
window.wp = {blocks:{...blocks,registerBlockType:(name,settings)=>{
  captured={...settings};
  return blocks.registerBlockType(name,{...schema,...settings});
}},element,components,blockEditor,i18n:{__:text=>text}};
function run(file) {vm.runInThisContext(fs.readFileSync(file,'utf8'),{filename:file});}
run('design.js'); run('editor-design.js');
window.SuzakuEditor.useShapePreview=()=>null;
const configs=[['cover',''],['split','split/'],['box','image-text-box/']];
let checks=0;
const output=[];
const gallery=[];
function visit(tree,fn) {
  if(!tree || typeof tree!=='object') return;
  if(Array.isArray(tree)) return tree.forEach(child=>visit(child,fn));
  fn(tree); visit(tree.props?.children,fn);
}
function controlKeys(tree) {
  const result = new Set();
  visit(tree,node=>{if(typeof node.props?.onChange==='function') {
    for(const match of String(node.props.onChange).matchAll(/set\(\s*\{\s*(\w+)\s*:/g)) result.add(match[1]);
  }});
  return result;
}
function readSchema(file) {return JSON.parse(fs.readFileSync(file,'utf8'));}
const originalConsole={log:console.log,warn:console.warn,error:console.error,groupCollapsed:console.groupCollapsed,groupEnd:console.groupEnd,info:console.info};
let diagnostics=[];
function quiet(fn) {
  for(const key of Object.keys(originalConsole)) console[key]=(...args)=>diagnostics.push(args);
  try {return fn();} finally {Object.assign(console,originalConsole);}
}
for(const [label,dir] of configs) {
  schema=readSchema(`tests/fixtures/${label}-1.12.json`);
  quiet(()=>run(`tests/fixtures/${label}-1.12.js`));
  const oldType=blocks.getBlockType(schema.name), oldSettings=captured;
  const scenarios=[{}, {align:'full',anchor:'example',className:'custom-class',heading:'編集した見出し',body:'本文<strong>強調</strong>',buttonText:'詳しく見る',buttonUrl:'https://example.test/article',backgroundUrl:'https://example.test/bg.webp',foregroundUrl:'https://example.test/photo.webp',imageUrl:'https://example.test/photo.webp',topShape:'wave',shape:'diagonal',topShapeDirection:'inverse',shapeDirection:'inverse',topShapeHeight:150,shapeHeight:120,manualSpacing:true,desktopSpacing:-40,mobileSpacing:16,scrollReveal:true,entranceAnimation:'fade-sides',animateOnScroll:true,panelParallax:true,panelOverlap:80,fullWidthTextPanel:true}];
  const fixtures=[];
  for(const overrides of scenarios) {
    const a=blocks.createBlock(schema.name,overrides).attributes;
    const variants=[{save:oldSettings.save},...(oldSettings.deprecated||[])];
    for(const [version,definition] of variants.entries()) {
      const versionSchema=definition.attributes||oldType.attributes;
      const attributes={...Object.fromEntries(Object.entries(versionSchema).filter(([,v])=>'default'in v).map(([k,v])=>[k,v.default])),...overrides};
      const comments=Object.fromEntries(Object.entries(attributes).filter(([key])=>!versionSchema[key]?.source));
      const markup=blocks.getSaveContent({...oldType,...definition},attributes);
      fixtures.push({a:attributes,version,markup,raw:`<!-- wp:${schema.name} ${JSON.stringify(comments)} -->\n${markup}\n<!-- /wp:${schema.name} -->`});
    }
  }
  const oldKeys=controlKeys(oldSettings.edit({attributes:{...scenarios[1],...blocks.createBlock(schema.name).attributes,...scenarios[1],foregroundUrl:'x',imageUrl:'x',backgroundUrl:'x',backgroundType:'image',manualSpacing:true,customTextPanelWidth:true,fullWidthTextPanel:false},setAttributes:()=>{}}));
  blocks.unregisterBlockType(schema.name);
  schema=readSchema(dir+'block.json');
  quiet(()=>run(dir+'index.js'));
  const type=blocks.getBlockType(schema.name), newSettings=captured;
  for(const fixture of fixtures) {
    // Every old save function is frozen, including the pre-existing historical saves.
    const matching=type.deprecated[fixture.version];
    const markup=blocks.getSaveContent({...type,...matching},fixture.a);
    assert.equal(markup,fixture.markup,`${label}: historical save ${fixture.version} changed`); checks++;
    const parsed=quiet(()=>blocks.parse(fixture.raw));
    assert.equal(parsed.length,1,`${label}: old block parse count`);
    assert.equal(parsed[0].isValid,true,`${label}: historical save ${fixture.version} fails migration`); checks++;
    const roundtrip=blocks.serialize(parsed);
    assert.equal(quiet(()=>blocks.parse(roundtrip))[0].isValid,true,`${label}: migrated block fails second parse`); checks++;
  }
  const attrs={...blocks.createBlock(schema.name).attributes,...scenarios[1],foregroundUrl:'x',imageUrl:'x',backgroundUrl:'x',manualSpacing:true,customTextPanelWidth:true,fullWidthTextPanel:false};
  const edit=newSettings.edit({attributes:attrs,setAttributes:()=>{}});
  const newKeys=controlKeys(edit);
  for(const key of oldKeys) {
    if(/^(topShape|shape)(Direction|Height)?$/.test(key) || key==='backgroundColor' || key==='panelBackgroundColor') continue;
    assert(newKeys.has(key),`${label}: existing control lost: ${key}`); checks++;
  }
  for(const mode of ['solid','gradient','two-tone']) for(const pattern of ['split','stripes','checkerboard']) {
    const block=blocks.createBlock(schema.name,{...scenarios[1],backgroundMode:mode,backgroundPattern:pattern,backgroundColor2:'#345abc',backgroundAngle:35,shape:'waves',shapeWidth:240,shapeInvert:true,topShape:'curve-asymmetric',topShapeFlip:true,shapeMobileHeight:64});
    assert.equal(quiet(()=>blocks.parse(blocks.serialize(block)))[0].isValid,true,`${label}: ${mode}/${pattern} roundtrip`); checks++;
  }
  const sample={foregroundUrl:'/tests/sample.svg',imageUrl:'/tests/sample.svg',heading:'写真と言葉を、心地よく。',body:'画面の幅に合わせて、境界線の高さも心地よく。色と形を組み合わせて、印象に残るセクションをつくります。',buttonText:'詳しく見る',backgroundMode:'gradient',backgroundColor:'#172f42',panelBackgroundColor:'#f2eee8',backgroundColor2:'#558d96',shape:'wave',shapeHeight:150,shapeMobileHeight:64,topShape:'none',topShapeHeight:150,align:'full'};
  if(label==='split') Object.assign(sample,{topShape:'wave',topShapeMobileHeight:64,backgroundColor:'#f2eee8',backgroundColor2:'#f6c17f',shape:'diagonal',shapeHeight:150,shapeMobileHeight:64});
  if(label==='box') Object.assign(sample,{backgroundMode:'two-tone',backgroundPattern:'stripes',backgroundPatternSize:40,backgroundColor2:'#ebe6db'});
  gallery.push(blocks.getSaveContent(type,blocks.createBlock(schema.name,sample).attributes));
  if(label==='cover') gallery.push(fixtures.find(item=>item.version===0&&item.a.shape==='diagonal').markup.replaceAll('https://example.test/bg.webp','/tests/sample.svg').replaceAll('https://example.test/photo.webp','/tests/sample.svg'));
  output.push({label,controlsPreserved:oldKeys.size,oldSaveVariants:fixtures.length,newSaveModes:9});
}
assert(window.SuzakuDesign.background({backgroundMode:'gradient',backgroundColor2:'url(https://bad.test)'},'#123456').includes('#c84332')); checks++;
const shape=window.SuzakuDesign.shapeVariables({shape:'wave',shapeHeight:144,topShape:'none',shapeMobileHeight:80},'sbx');
assert(shape['--suzaku-bottom-height-desktop'].includes('0.100000')); checks++;
assert.equal(shape['--suzaku-bottom-height-mobile'],'80px'); checks++;
assert.equal(shape['--suzaku-top-height-mobile'],'0px'); checks++;
fs.writeFileSync('tests/results.json',JSON.stringify({checks,blocks:output},null,2)+'\n');
fs.writeFileSync('tests/gallery.html',`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>境界線と背景・公開表示テスト</title><link rel="stylesheet" href="/design.css"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/split/style.css"><link rel="stylesheet" href="/image-text-box/style.css"><style>body{margin:0;background:#edf0f3;font:16px system-ui,sans-serif}.suzaku-image-text-box{margin:40px auto;max-width:1200px;padding:0 18px}.wp-block-suzaku-shaped-cover,.wp-block-suzaku-split-cover{margin:0}</style><body>${[gallery[0],gallery[2],gallery[3],gallery[1]].join('')}<script src="/design.js"></script><script src="/view.js"></script></body></html>`);
console.log(`PASS: ${checks} compatibility, roundtrip and control-preservation checks`,output);
