const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
require('./verify.cjs');
const B = require('@wordpress/blocks');
const meta = JSON.parse(fs.readFileSync('pinned/block.json','utf8'));
const register = window.wp.blocks.registerBlockType;
window.wp.blocks.registerBlockType=(name,settings)=>B.registerBlockType(name,{...meta,...settings});
vm.runInThisContext(fs.readFileSync('pinned/index.js','utf8'));
window.wp.blocks.registerBlockType=register;
const pin=B.getBlockType(meta.name), cover=B.getBlockType('suzaku/shaped-cover'), design=window.SuzakuDesign;
let checks=0;
function check(value,message) {assert(value,message);checks++;}
function near(actual,expected,message,tolerance=.002) {check(Math.abs(actual-expected)<tolerance,`${message}: ${actual} != ${expected}`);}
function save(type,attrs) {return B.getSaveContent(type,B.createBlock(type.name,attrs).attributes);}
for (const [label,dir] of [['cover',''],['split','split/'],['box','image-text-box/']]) {
  const name=JSON.parse(fs.readFileSync(dir+'block.json','utf8')).name, current=B.getBlockType(name);
  B.unregisterBlockType(name);
  const oldMeta=JSON.parse(fs.readFileSync(`tests/fixtures/${label}-1.15.0.json`,'utf8'));
  window.wp.blocks.registerBlockType=(key,settings)=>B.registerBlockType(key,{...oldMeta,...settings});
  vm.runInThisContext(fs.readFileSync(`tests/fixtures/${label}-1.15.0.js`,'utf8'));
  const old=B.getBlockType(name);
  const fixtures=[{}, {contentLayout:'text-only',typingAnimation:true,hoverReveal:true,hoverMobileMode:'scroll',scrollReveal:true,backgroundUrl:'/tests/sample.svg',foregroundUrl:'/tests/sample.svg',imageUrl:'/tests/sample.svg',fixedBackgroundAll:true,writingMode:'vertical-rl',entranceAnimation:'fade-sides',animateOnScroll:true}].map(a=>{const b=B.createBlock(name,a);return {a:b.attributes,html:B.getSaveContent(old,b.attributes),raw:B.serialize(b)};});
  B.unregisterBlockType(name); B.registerBlockType(name,current);window.wp.blocks.registerBlockType=register;
  fixtures.forEach(f=>{check(save(current,f.a)===f.html,label+' 1.15.0 markup unchanged');check(B.parse(f.raw)[0].isValid,label+' 1.15.0 parses');});
}
for (const contentMode of ['image-text','text-only','image-only']) for(const writingMode of ['horizontal-tb','vertical-rl','vertical-lr']) for(const textAlign of ['left','center','right']) for(const typingAnimation of [false,true]) {
  const block=B.createBlock(pin.name,{align:'full',anchor:'pin-example',className:'custom-pin',contentMode,writingMode,textAlign,typingAnimation,imageUrl:'/tests/sample.svg',imageAlt:'山と太陽',heading:'スクロール<strong>演出</strong>',body:'本文<br>改行も使えます。',buttonText:'詳細',buttonUrl:'https://example.test/',middleAnimation:'zoom-in'});
  const html=B.getSaveContent(pin,block.attributes), fragment=JSDOM.fragment(html), section=fragment.querySelector('section');
  check(B.parse(B.serialize(block))[0].isValid,'pin save/parse roundtrip');
  check(section.id==='pin-example' && section.classList.contains('custom-pin'),'pin supports anchor and class');
  check(Boolean(fragment.querySelector('.spn-image'))===(contentMode!=='text-only'),'pin media layout');
  check(Boolean(fragment.querySelector('.spn-copy'))===(contentMode!=='image-only'),'pin text layout');
  check(section.dataset.pinDistance==='240' && section.dataset.pinMobileDistance==='160','pin distances saved');
  check(!section.classList.contains('is-pin-ready') && !section.style.getPropertyValue('--spn-scene-opacity'),'pin readable without JS');
}
for(const phase of ['entrance','middle','exit']) for(const [type] of design.pinAnimations[phase]) {
  const attr=phase==='entrance'?'entranceAnimation':phase==='middle'?'middleAnimation':'exitAnimation';
  const a={entranceAnimation:'fade',middleAnimation:'none',exitAnimation:'fade',[attr]:type};
  const block=B.createBlock(pin.name,a);check(B.parse(B.serialize(block))[0].isValid,phase+'/'+type+' serialization');
  for(const p of [0,.1,.2,.20001,.5,.79999,.8,.9,1]) {
    const frame=design.pinFrame(a,p);
    check(Object.values(frame).every(v=>Number.isFinite(parseFloat(v))),phase+'/'+type+' finite frame');
    check(parseFloat(frame['--spn-scene-opacity'])>=0 && parseFloat(frame['--spn-scene-opacity'])<=1,'opacity bounds');
    check(parseFloat(frame['--spn-scene-scale'])>0,'positive scale');
  }
  for(const boundary of [.2,.8]) {
    const before=design.pinFrame(a,boundary-0.000001),after=design.pinFrame(a,boundary+0.000001);
    for(const key of Object.keys(before)) near(parseFloat(before[key]),parseFloat(after[key]),phase+'/'+type+' phase continuity',.005);
  }
}
near(parseFloat(design.pinFrame({middleAnimation:'none'},.5)['--spn-scene-opacity']),1,'middle visible');
near(parseFloat(design.pinFrame({middleAnimation:'none'},.3)['--spn-scene-scale']),parseFloat(design.pinFrame({middleAnimation:'none'},.7)['--spn-scene-scale']),'hold is stationary');
for(const viewport of [600,844,1080,1600]) for(const top of [-100000,-600,0,600,100000]) for(const strength of [0,5,25,60]) {
  const frame=design.backgroundParallaxFrame(top,600,viewport,strength),offset=parseFloat(frame['--sbx-parallax-y']),overscan=parseFloat(frame['--sbx-parallax-overscan']);
  check(Number.isFinite(offset) && overscan>=Math.abs(offset)+79.99,'parallax preserves image coverage including blur margin');
  if(strength===0)near(offset,0,'zero strength stationary');
}
for(const fixedBackgroundAll of [false,true]) for(const fixedBackgroundDesktop of [false,true]) for(const hoverReveal of [false,true]) {
  const block=B.createBlock(cover.name,{backgroundParallax:true,backgroundParallaxStrength:40,fixedBackgroundAll,fixedBackgroundDesktop,hoverReveal,backgroundUrl:'/tests/sample.svg'});
  const html=B.getSaveContent(cover,block.attributes), section=JSDOM.fragment(html).querySelector('section');
  check(B.parse(B.serialize(block))[0].isValid,'parallax/fixed/hover roundtrip');
  check(section.classList.contains('has-background-parallax') && !section.classList.contains('has-fixed-background-all') && !section.classList.contains('has-fixed-background-desktop'),'parallax wins over saved fixed flags');
  check(section.dataset.backgroundParallaxStrength==='40','parallax strength saved');
}
const pinHtml=save(pin,{align:'full',imageUrl:'/tests/sample.svg',heading:'ピン止めの物語',body:'スクロールで進む演出。',buttonText:'続きを読む',buttonUrl:'/tests/navigation-away.html'});
const coverHtml=save(cover,{backgroundParallax:true,backgroundUrl:'/tests/sample.svg',contentLayout:'text-only',heading:'背景が、少し遅れて動く。',body:'固定背景とは違う、ゆっくりとした奥行き。',backgroundBlur:2,minHeight:720,buttonText:'詳しく見る'});
function page(options={}) {
  const css=['design.css','style.css','pinned/style.css'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
  const pinMarkup=options.pin===false?'':save(pin,{align:'full',imageUrl:'/tests/sample.svg',heading:'ピン止めの物語',body:'スクロールで進む演出。',buttonText:'詳細',...options.pinAttrs});
  const dom=new JSDOM(`<!doctype html><style>${css}</style>${options.admin?'<div id="wpadminbar" style="position:fixed;height:32px"></div>':''}${options.clipped?'<main style="overflow:hidden">':''}${pinMarkup}${options.clipped?'</main>':''}${coverHtml}`,{runScripts:'outside-only',url:'https://example.test/'});
  const win=dom.window, block=win.document.querySelector('.spn-track'), coverBlock=win.document.querySelector('.sbx-cover');
  let pinTop=options.top??100, coverTop=options.coverTop??100,reduce=Boolean(options.reduced),next=0;
  const frames=new Map(),timers=new Map(),listeners=[];
  win.innerHeight=options.mobile?844:800;win.innerWidth=options.mobile?390:1280;
  Object.defineProperty(win.document.documentElement,'clientWidth',{get:()=>win.innerWidth-15});
  win.matchMedia=q=>({get matches(){return q.includes('reduced-motion')?reduce:false;},addEventListener:(event,fn)=>listeners.push(fn)});
  Object.defineProperty(win.performance,'getEntriesByType',{value:()=>[{type:options.history?'back_forward':'navigate'}]});
  win.CSS={supports:()=>options.sticky!==false};
  win.requestAnimationFrame=fn=>{const id=++next;frames.set(id,fn);return id;};win.cancelAnimationFrame=id=>frames.delete(id);
  win.setTimeout=fn=>{const id=++next;timers.set(id,fn);return id;};win.clearTimeout=id=>timers.delete(id);
  coverBlock.getBoundingClientRect=()=>({top:coverTop,height:600,bottom:coverTop+600,width:win.innerWidth});
  if(block) {
    const stage=block.querySelector('.spn-stage');
    stage.getBoundingClientRect=()=>({height:win.innerHeight-(parseFloat(block.style.getPropertyValue('--spn-top'))||0)});
    block.getBoundingClientRect=()=>{const h=stage.getBoundingClientRect().height+win.innerHeight*(Number(block.getAttribute(win.innerWidth<=781?'data-pin-mobile-distance':'data-pin-distance'))/100);return {top:pinTop,height:h,bottom:pinTop+h,width:win.innerWidth};};
  }
  if(options.admin)win.document.querySelector('#wpadminbar').getBoundingClientRect=()=>({height:32});
  win.eval(fs.readFileSync('design.js','utf8'));win.SuzakuDesign.observeWidth=()=>{};
  win.eval(fs.readFileSync('view.js','utf8'));
  return {win,block,coverBlock,frames,timers,
    position(value){pinTop=value;},coverPosition(value){coverTop=value;},
    flush(){const f=[...frames.values()];frames.clear();f.forEach(fn=>fn());},
    scroll(){win.dispatchEvent(new win.Event('scroll'));this.flush();},
    reduce(){reduce=true;listeners.forEach(fn=>fn({matches:true}));},
    close(){dom.window.close();}
  };
}
{
  const p=page();check(p.block.classList.contains('is-pin-ready'),'pin enables sticky track');
  check(p.block.style.getPropertyValue('--spn-screen-width')==='1265px','full width excludes scrollbar');
  const range=1920;
  for(const progress of [0,.1,.5,.9,1]) {
    p.position(-range*progress);p.scroll();
    near(Number(p.block.dataset.pinProgress),progress,'runtime pin progress');
    near(parseFloat(p.block.style.getPropertyValue('--spn-scene-opacity')),progress===0||progress===1?0:progress===.5?1:.5,'runtime phase opacity');
  }
  p.position(-range*.5);p.scroll();near(parseFloat(p.block.style.getPropertyValue('--spn-scene-opacity')),1,'reverse scroll restores middle');p.close();
}
for(const options of [{reduced:true},{mobile:true,pinAttrs:{pinOnMobile:false}},{sticky:false}]) {
  const p=page(options);p.flush();check(!p.block.classList.contains('is-pin-ready'),'pin fallback removes extra scroll space');p.close();
}
{
  const p=page({mobile:true});p.position(-844*1.6*.5);p.scroll();near(Number(p.block.dataset.pinProgress),.5,'mobile distance used');p.close();
}
{
  const p=page({admin:true,pinAttrs:{topOffset:40}});p.flush();near(parseFloat(p.block.style.getPropertyValue('--spn-top')),72,'admin bar and fixed header offsets');p.position(72-1920*.5);p.scroll();near(Number(p.block.dataset.pinProgress),.5,'offset-aware progress');p.close();
}
for(const fresh of [false,true]) {
  const p=page({history:fresh,top:-1900});p.flush();
  if(!fresh)p.win.dispatchEvent(new p.win.PageTransitionEvent('pagehide',{persisted:true}));
  near(parseFloat(p.block.style.getPropertyValue('--spn-scene-opacity')),1,'history restores readable pin');
  check(p.win.getComputedStyle(p.block.querySelector('.spn-scene')).opacity==='1','history CSS prevents hidden snapshot');
  p.position(-1920);p.scroll();near(parseFloat(p.block.style.getPropertyValue('--spn-scene-opacity')),1,'history scroll cannot hide content');p.close();
}
{
  const p=page();p.flush();const before=parseFloat(p.coverBlock.style.getPropertyValue('--sbx-parallax-y'));p.coverPosition(-200);p.scroll();
  check(parseFloat(p.coverBlock.style.getPropertyValue('--sbx-parallax-y'))>before,'background follows scroll at slower speed');
  p.reduce();check(!p.block.classList.contains('is-pin-ready'),'live reduced motion disables pin');near(parseFloat(p.coverBlock.style.getPropertyValue('--sbx-parallax-y')),0,'live reduced motion stops background');p.close();
}
{
  const p=page({pinAttrs:{typingAnimation:true}});p.flush();check(p.block.querySelectorAll('.suzaku-typing-char.is-typed').length===0,'typing waits for pin entrance');p.position(-192);p.scroll();check(p.block.querySelectorAll('.suzaku-typing-char.is-typed').length>0,'typing starts during pin entrance');p.block.dispatchEvent(new p.win.FocusEvent('focusin',{bubbles:true}));check(!p.block.querySelector('.suzaku-typing-char'),'pin keyboard focus completes typing');p.close();
}
const styles=['design.css','style.css','pinned/style.css'].map(f=>`<link rel="stylesheet" href="/${f}">`).join('');
{
  const p=page({clipped:true,top:-960});p.flush();
  check(p.block.classList.contains('has-pin-scroll-fallback'),'theme overflow wrapper uses fallback');
  near(parseFloat(p.block.style.getPropertyValue('--spn-stage-offset')),960,'fallback stage stays at viewport top');p.close();
}
const spacer=(label,height=80)=>`<div class="test-spacer" style="min-height:${height}vh"><div><p>Suzaku 1.16.0</p><h1>${label}</h1><p>スクロールして演出を確認します。</p><a href="/tests/navigation-away.html">別ページへ</a></div></div>`;
fs.writeFileSync('tests/pinned-parallax.html',`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Suzaku 1.16.0 ピン止め・パララックス</title>${styles}<style>body{margin:0;background:#edf0f3;font:16px system-ui,sans-serif}.test-spacer{display:grid;place-items:center;text-align:center;padding:32px}.test-spacer p{line-height:1.8}section{margin-block:0}a{color:inherit}</style><body>${spacer('スクロールで、画面いっぱいの物語へ。')}${pinHtml}${spacer('ピン止め終了・通常のスクロールへ',50)}${coverHtml}${spacer('パララックス確認・終了',100)}<script src="/design.js"></script><script src="/view.js"></script></body></html>`);
fs.writeFileSync('tests/pinned-contained.html',fs.readFileSync('tests/pinned-parallax.html','utf8').replace(pinHtml,`<main style="overflow:hidden">${pinHtml}</main>`));
console.log(`PASS: ${checks} pinned stages, parallax, history, reduced motion and 1.15.0 compatibility checks`);
