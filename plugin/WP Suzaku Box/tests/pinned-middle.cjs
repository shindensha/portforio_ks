const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
require('./pinned-parallax.cjs');
const B = require('@wordpress/blocks');
const pin=B.getBlockType('suzaku/pinned-box'), design=window.SuzakuDesign;
let checks=0;
function check(value,message) {assert(value,message);checks++;}
function near(actual,expected,message,tolerance=.002) {check(Math.abs(actual-expected)<tolerance,`${message}: ${actual} != ${expected}`);}
function save(a) {return B.getSaveContent(pin,B.createBlock(pin.name,a).attributes);}
for(const [label,dir] of [['cover',''],['split','split/'],['box','image-text-box/'],['pin','pinned/']]) {
  const meta=JSON.parse(fs.readFileSync(dir+'block.json','utf8')), current=B.getBlockType(meta.name);
  B.unregisterBlockType(meta.name);
  const oldMeta=JSON.parse(fs.readFileSync(`tests/fixtures/${label}-1.16.0.json`,'utf8'));
  const register=window.wp.blocks.registerBlockType;
  window.wp.blocks.registerBlockType=(name,settings)=>B.registerBlockType(name,{...oldMeta,...settings});
  vm.runInThisContext(fs.readFileSync(`tests/fixtures/${label}-1.16.0.js`,'utf8'));
  const old=B.getBlockType(meta.name);
  const fixtures=[{}, {align:'full',anchor:'old-block',contentMode:'image-text',contentLayout:'text-only',typingAnimation:true,hoverReveal:true,hoverMobileMode:'scroll',backgroundParallax:true,backgroundUrl:'/tests/sample.svg',foregroundUrl:'/tests/sample.svg',imageUrl:'/tests/sample.svg',middleAnimation:'left',writingMode:'vertical-rl',buttonText:'詳細'}].map(a=>{const block=B.createBlock(meta.name,a);return {a:block.attributes,raw:B.serialize(block),html:B.getSaveContent(old,block.attributes)};});
  B.unregisterBlockType(meta.name); B.registerBlockType(meta.name,current);window.wp.blocks.registerBlockType=register;
  for(const f of fixtures) {
    check(B.getSaveContent(current,B.createBlock(meta.name,f.a).attributes)===f.html,label+' 1.16.0 saved markup unchanged');
    check(B.parse(f.raw)[0].isValid,label+' 1.16.0 remains valid');
  }
}
for(const middleImageOnly of [false,true]) for(const contentMode of ['image-text','image-only','text-only']) for(const [middleAnimation] of design.pinAnimations.middle) {
  const block=B.createBlock(pin.name,{middleImageOnly,contentMode,middleAnimation,imageUrl:'/tests/sample.svg',heading:'静止する文字',buttonText:'詳細'});
  const parsed=B.parse(B.serialize(block))[0], section=JSDOM.fragment(B.getSaveContent(pin,block.attributes)).querySelector('section');
  check(parsed.isValid && parsed.attributes.middleImageOnly===middleImageOnly,'image-only option roundtrip');
  check(section.classList.contains('has-pin-image-only-middle')===middleImageOnly,'image-only class opt-in');
  check((section.dataset.pinMiddleImageOnly==='true')===middleImageOnly,'runtime opt-in saved');
}
for(const type of ['left','right','up','down']) for(const imageOnly of [false,true]) for(const strength of [0,25,100]) {
  const prefix=imageOnly?'--spn-image-':'--spn-scene-';
  const a={middleAnimation:type,middleImageOnly:imageOnly,entranceAnimation:'none',exitAnimation:'none',animationStrength:strength};
  let last;
  for(const p of [0,.1,.2,.3,.5,.7,.8,.9,1]) {
    const frame=design.pinFrame(a,p),scale=parseFloat(frame[prefix+'scale']);
    near(scale,1+.12*strength/100,'pan scale is constant before, during and after middle');
    const x=parseFloat(frame[prefix+'x']),y=parseFloat(frame[prefix+'y']);
    check((scale-1)*50+.001>=Math.abs(x) && (scale-1)*50+.001>=Math.abs(y),'pan keeps image edges covered');
    const movement=(type==='left'||type==='right')?x:y;
    if(last!==undefined)check(type==='left'||type==='up'?movement<=last:movement>=last,'pan follows its selected direction');
    last=movement;
    if(imageOnly)near(parseFloat(frame['--spn-scene-scale']),1,'pan does not scale copy');
  }
}
for(const [middleAnimation] of design.pinAnimations.middle) {
  for(const progress of [.25,.5,.75]) {
    const frame=design.pinFrame({middleAnimation,middleImageOnly:true},progress);
    for(const [key,value] of Object.entries({x:0,y:0,scale:1,rotate:0,blur:0}))near(parseFloat(frame['--spn-scene-'+key]),value,'middle copy stays stationary for '+middleAnimation);
    near(parseFloat(frame['--spn-scene-opacity']),1,'middle copy stays visible');
  }
  for(const boundary of [.2,.8]) {
    const a=design.pinFrame({middleAnimation,middleImageOnly:true},boundary-0.000001),b=design.pinFrame({middleAnimation,middleImageOnly:true},boundary+0.000001);
    for(const key of Object.keys(a))near(parseFloat(a[key]),parseFloat(b[key]),'image-only phase continuity',.005);
  }
}
for(const [entranceAnimation] of design.pinAnimations.entrance) for(const [exitAnimation] of design.pinAnimations.exit) for(const p of [.1,.9]) {
  const frame=design.pinFrame({middleAnimation:'zoom-in',middleImageOnly:true,entranceAnimation,exitAnimation},p);
  const edges=design.pinFrame({middleAnimation:'none',entranceAnimation,exitAnimation},p);
  for(const key of ['opacity','x','y','scale','rotate','blur'])near(parseFloat(frame['--spn-scene-'+key]),parseFloat(edges['--spn-scene-'+key]),'image-only preserves whole-scene entrance and exit');
}
function page({middleAnimation='left',middleImageOnly=true,history=false,reduced=false,clipped=false}={}) {
  const html=save({align:'full',middleAnimation,middleImageOnly,imageUrl:'/tests/sample.svg',heading:'文字は、その場に。',body:'背景画像だけがゆっくり動きます。',buttonText:'詳細'});
  const css=fs.readFileSync('pinned/style.css','utf8');
  const dom=new JSDOM(`<!doctype html><style>${css}</style>${clipped?'<main style="overflow:hidden">':''}${html}${clipped?'</main>':''}`,{runScripts:'outside-only',url:'https://example.test/'});
  const win=dom.window,b=win.document.querySelector('section'),stage=b.querySelector('.spn-stage');
  let top=0, id=0;
  const frames=new Map();
  win.innerHeight=800;win.innerWidth=1280;
  win.matchMedia=()=>({matches:reduced,addEventListener(){}});
  Object.defineProperty(win.performance,'getEntriesByType',{value:()=>[{type:history?'back_forward':'navigate'}]});
  win.CSS={supports:()=>true};win.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};win.cancelAnimationFrame=i=>frames.delete(i);
  win.setTimeout=()=>++id;win.clearTimeout=()=>{};
  b.getBoundingClientRect=()=>({top,height:2720,bottom:top+2720,width:1280});stage.getBoundingClientRect=()=>({height:800});
  win.eval(fs.readFileSync('design.js','utf8'));win.eval(fs.readFileSync('view.js','utf8'));
  return {win,b,
    progress(p){top=-1920*p;win.dispatchEvent(new win.Event('scroll'));const f=[...frames.values()];frames.clear();f.forEach(fn=>fn());},
    close(){dom.window.close();}
  };
}
for(const clipped of [false,true]) for(const middleAnimation of ['left','right','up','down','zoom-in','zoom-out']) {
  const p=page({middleAnimation,clipped});p.progress(.3);
  const first=parseFloat(p.b.style.getPropertyValue('--spn-image-scale')),x=parseFloat(p.b.style.getPropertyValue('--spn-image-x')),y=parseFloat(p.b.style.getPropertyValue('--spn-image-y'));
  p.progress(.7);
  near(parseFloat(p.b.style.getPropertyValue('--spn-scene-scale')),1,'runtime keeps text scale');
  near(parseFloat(p.b.style.getPropertyValue('--spn-scene-x')),0,'runtime keeps text x');
  near(parseFloat(p.b.style.getPropertyValue('--spn-scene-y')),0,'runtime keeps text y');
  const second=parseFloat(p.b.style.getPropertyValue('--spn-image-scale'));
  if(middleAnimation.startsWith('zoom'))check(middleAnimation==='zoom-in'?second>first:second<first,'runtime scales image only');
  else {near(first,second,'runtime pan scale constant');check(x!==parseFloat(p.b.style.getPropertyValue('--spn-image-x'))||y!==parseFloat(p.b.style.getPropertyValue('--spn-image-y')),'runtime image moves');}
  p.close();
}
for(const history of [false,true]) {
  const p=page({history});p.progress(.7);
  if(!history)p.win.dispatchEvent(new p.win.PageTransitionEvent('pagehide',{persisted:true}));
  near(parseFloat(p.b.style.getPropertyValue('--spn-image-scale')),1,'history resets image pose');
  near(parseFloat(p.b.style.getPropertyValue('--spn-image-x')),0,'history resets image translation');
  check(p.win.getComputedStyle(p.b.querySelector('.spn-image')).transform==='none','history CSS clears image transform');p.close();
}
const reduced=page({reduced:true});check(!reduced.b.classList.contains('is-pin-ready'),'reduced motion uses readable static layout');reduced.close();
const css=['design.css','pinned/style.css'].map(file=>`<link rel="stylesheet" href="/${file}">`).join('');
const sample=mode=>save({align:'full',imageUrl:'/tests/sample.svg',heading:'文字は、その場に。',body:mode==='left'?'画像だけが、拡大率を保ったまま左に移動します。':'画像だけが、ゆっくり拡大します。',buttonText:'詳細を見る',buttonUrl:'/tests/navigation-away.html',middleAnimation:mode,middleImageOnly:true});
fs.writeFileSync('tests/pinned-middle.html',`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Suzaku 1.16.1 中間アニメーション</title>${css}<style>body{margin:0;font:16px system-ui,sans-serif;background:#edf0f3}.spacer{min-height:80vh;display:grid;place-items:center;text-align:center;padding:32px}section{margin-block:0}</style><body><div class="spacer"><div><h1>画像だけ移動・文字は静止</h1><p>スクロールして確認します。</p></div></div>${sample('left')}<div class="spacer"><h1>次は、画像だけ拡大</h1></div>${sample('zoom-in')}<div class="spacer"><h1>検証終了</h1></div><script src="/design.js"></script><script src="/view.js"></script></body></html>`);
console.log(`PASS: ${checks} constant-scale pan, image-only middle, phase, history and 1.16.0 compatibility checks`);
