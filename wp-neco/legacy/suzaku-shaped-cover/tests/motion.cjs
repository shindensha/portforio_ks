const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
require('./verify.cjs');
const B = require('@wordpress/blocks');
const configs = [['cover',''], ['split','split/'], ['box','image-text-box/']];
let checks = 0;
const markup = {};
const samples = [];
function check(value, message) { assert(value, message); checks++; }
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.forEach(n => walk(n, fn));
  fn(node); walk(node.props?.children, fn);
}
for (const [label, dir] of configs) {
  const schema = JSON.parse(fs.readFileSync(dir+'block.json','utf8'));
  const type = B.getBlockType(schema.name);
  B.unregisterBlockType(schema.name);
  const register = window.wp.blocks.registerBlockType;
  const oldMeta = JSON.parse(fs.readFileSync(`tests/fixtures/${label}-1.14.0.json`,'utf8'));
  window.wp.blocks.registerBlockType = (name, settings) => B.registerBlockType(name,{...oldMeta,...settings});
  vm.runInThisContext(fs.readFileSync(`tests/fixtures/${label}-1.14.0.js`,'utf8'));
  const old = B.getBlockType(schema.name);
  const fixtures = [{}, {contentLayout:'text-only',textAlign:'right',writingMode:'vertical-rl',foregroundUrl:'/tests/sample.svg',imageUrl:'/tests/sample.svg',backgroundMode:'two-tone',animateOnScroll:true,entranceAnimation:'fade-sides'}].map(a=>{
    const block=B.createBlock(schema.name,a);
    return {a:block.attributes,html:B.getSaveContent(old,block.attributes),serialized:B.serialize(block)};
  });
  B.unregisterBlockType(schema.name); B.registerBlockType(schema.name,type);
  window.wp.blocks.registerBlockType=register;
  for (const fixture of fixtures) {
    check(B.getSaveContent(type,B.createBlock(schema.name,fixture.a).attributes)===fixture.html, label+' default markup unchanged');
    check(B.parse(fixture.serialized)[0].isValid,label+' 1.14.0 compatibility');
  }
  for (const typingTarget of ['heading','body','both']) for (const writingMode of ['horizontal-tb','vertical-rl','vertical-lr']) {
    const a={typingAnimation:true,typingTarget,typingSpeed:55,typingTiming:35,writingMode,heading:'がか\u3099👍🏽👩‍👩‍👧‍👦🇯🇵',body:'本文<strong>太字</strong><br><a href="#target">リンク</a>',buttonText:'詳しく見る',imageUrl:'/tests/sample.svg',foregroundUrl:'/tests/sample.svg'};
    const block=B.createBlock(schema.name,a);
    const html=B.getSaveContent(type,block.attributes);
    const parsed=B.parse(B.serialize(block))[0];
    check(parsed.isValid,label+' typing round trip');
    check(parsed.attributes.typingTarget===typingTarget,label+' target retained');
    const section=JSDOM.fragment(html).querySelector('section');
    check(section.classList.contains('has-suzaku-typing'),label+' typing class');
    check(section.dataset.typingSpeed==='55' && section.dataset.typingTiming==='35',label+' speed and timing');
    if (typingTarget==='both' && writingMode==='horizontal-tb') markup[label]=html;
  }
  const edit=type.edit({attributes:B.createBlock(schema.name,{typingAnimation:true}).attributes,setAttributes:()=>{}});
  let control;
  walk(edit,n=>{if(n.type===window.SuzakuEditor.TypingControls)control=n;});
  check(control?.props['data-suzaku-tab']==='motion',label+' typing in motion tab');
  const controls=window.SuzakuEditor.TypingControls(control.props);
  const labels=[]; walk(controls,n=>{if(n.props?.label) labels.push(n.props.label);});
  check(labels.includes('1文字の時間（ミリ秒）') && labels.includes('タイピングの対象'),label+' typing controls available');
  samples.push(B.getSaveContent(type,B.createBlock(schema.name,{typingAnimation:true,typingSpeed:70,heading:schema.title+'のタイピング',body:'見出しから本文へ、1文字ずつ表示します。<strong>強調</strong>や改行も使えます。',imageUrl:'/tests/sample.svg',foregroundUrl:'/tests/sample.svg',buttonText:'詳しく見る',backgroundColor:'#172f42',panelBackgroundColor:'#f2eee8',backgroundMode:'gradient',backgroundColor2:label==='cover'?'#558d96':'#f6c17f',animateOnScroll:false}).attributes));
}
const cover=B.getBlockType('suzaku/shaped-cover');
for(const contentLayout of ['image-text','text-only']) for (const scrollReveal of [false,true]) for(const fixedBackgroundAll of [false,true]) for(const hoverMobileMode of ['always','scroll']) {
  const block=B.createBlock(cover.name,{hoverReveal:true,hoverBlur:14,hoverMobileMode,typingAnimation:true,contentLayout,scrollReveal,fixedBackgroundAll,backgroundUrl:'/tests/sample.svg',foregroundUrl:'/tests/sample.svg',buttonText:'詳細'});
  const html=B.getSaveContent(cover,block.attributes);
  const section=JSDOM.fragment(html).querySelector('section');
  check(B.parse(B.serialize(block))[0].isValid,'hover/typing/scroll/layout round trip');
  check(section.tabIndex===0 && section.classList.contains('has-hover-reveal'),'hover keyboard access');
  check(section.style.getPropertyValue('--sbx-hover-blur')==='14px','hover blur retained');
  check(section.classList.contains('has-hover-mobile-scroll')===(hoverMobileMode==='scroll'),'mobile mode retained');
}

const source=fs.readFileSync('view.js','utf8');
function page(label='cover', options={}) {
  const css=['design.css','style.css','split/style.css','image-text-box/style.css'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
  const dom=new JSDOM(`<!doctype html><style>${css}</style>${options.html||markup[label]}`,{runScripts:'outside-only',url:'https://example.test/'});
  const win=dom.window, block=win.document.querySelector('section');
  const prefix={cover:'sbx',split:'ssc',box:'sitb'}[label];
  let top=options.top??100, now=0, nextId=1, hovered=false;
  const timers=new Map(), frames=new Map(), changes=[];
  Object.defineProperty(win.performance,'getEntriesByType',{value:()=>[{type:options.history?'back_forward':'navigate'}]});
  win.innerHeight=900; win.innerWidth=options.width || (options.mobile?390:1280);
  win.matchMedia=q=>({matches:q.includes('reduced-motion')?Boolean(options.reduced):q.includes('hover')?!options.mobile:false,addEventListener:(name,fn)=>{if(q.includes('reduced-motion'))changes.push(fn);}});
  if(options.noSegmenter) win.Intl.Segmenter=undefined;
  win.SuzakuDesign={observeWidth(){}};
  win.Date.now=()=>now;
  win.requestAnimationFrame=fn=>{const id=nextId++;frames.set(id,fn);return id;};
  win.cancelAnimationFrame=id=>frames.delete(id);
  win.setTimeout=(fn,delay)=>{const id=nextId++;timers.set(id,{fn,due:now+delay});return id;};
  win.clearTimeout=id=>timers.delete(id);
  block.getBoundingClientRect=()=>({top,bottom:top+600,height:600});
  const matches=block.matches.bind(block);
  block.matches=s=>s===':hover'?hovered:matches(s);
  const original=block.innerHTML;
  win.eval(source);
  const p={win,block,prefix,original,frames,timers,
    position(value){top=value;},
    flush(){const f=[...frames.values()];frames.clear();f.forEach(fn=>fn());},
    advance(ms){const end=now+ms;let loop=0;while(true){const sorted=[...timers].sort((a,b)=>a[1].due-b[1].due);if(!sorted.length||sorted[0][1].due>end)break;const [id,t]=sorted[0];timers.delete(id);now=t.due;t.fn();if(++loop>5000)throw Error('timer loop');}now=end;},
    hover(value){hovered=value;block.dispatchEvent(new win.Event(value?'mouseenter':'mouseleave'));},
    focus(){block.dispatchEvent(new win.FocusEvent('focusin',{bubbles:true}));},
    chars(){return [...block.querySelectorAll('.suzaku-typing-char')];},
    hidden(){return this.chars().filter(n=>!n.classList.contains('is-typed')).length;},
    restore(){win.dispatchEvent(new win.PageTransitionEvent('pageshow',{persisted:true}));},
    reduce(){changes.forEach(fn=>fn({matches:true}));},
    close(){dom.window.close();}
  };
  return p;
}
for(const label of ['cover','split','box']) {
  const p=page(label,{top:1200}); p.flush();
  check(p.hidden()>0,label+' waits offscreen');
  check(p.block.textContent===JSDOM.fragment(markup[label]).textContent,label+' full accessible text is preserved');
  check(!p.block.querySelector('[aria-live]'),label+' no per-character announcements');
  p.position(100); p.win.dispatchEvent(new p.win.Event('scroll')); p.flush();
  const hidden=p.hidden();check(hidden>0,label+' starts progressively');p.advance(200);
  check(p.hidden()<hidden && p.hidden()>0,label+' characters appear over time');
  check(p.block.querySelector('strong') && p.block.querySelector('a[href="#target"]'),label+' rich text and links preserved');
  p.advance(12000); check(p.chars().length===0,label+' completes and unwraps spans');
  check(p.block.innerHTML===p.original,label+' original markup restored');
  p.close();
  for (const mode of ['reduced','history']) {
    const q=page(label,{[mode]:true});q.flush();check(q.chars().length===0,label+' '+mode+' immediately readable');q.close();
  }
  const r=page(label);r.flush();r.advance(50);r.restore();
  check(r.chars().length===0 && r.block.innerHTML===r.original,label+' Back completes interrupted typing');r.close();
  const s=page(label);s.flush();s.focus();check(s.chars().length===0,label+' focus reveals full linked text');s.close();
}
for (const noSegmenter of [false,true]) {
  const p=page('cover',{noSegmenter});
  check(p.block.querySelector('.sbx-heading').children.length===5,'Unicode graphemes intact (fallback='+noSegmenter+')');p.close();
}
const hoverHtml=B.getSaveContent(cover,B.createBlock(cover.name,{typingAnimation:true,hoverReveal:true,hoverMobileMode:'scroll',backgroundUrl:'/tests/sample.svg',heading:'マウスを重ねると、言葉が現れます。',body:'PCはホバー、スマホはスクロールで、文字とボタンを表示します。',buttonText:'詳しく見る',contentLayout:'text-only'}).attributes);
const hover=page('cover',{html:hoverHtml});hover.flush();
check(hover.hidden()===hover.chars().length,'hover waits for pointer');hover.hover(true);
check(hover.hidden()<hover.chars().length,'hover starts typing');hover.hover(false);
check(hover.chars().length===0,'leaving hover completes text for repeat hover');hover.close();
const phone=page('cover',{html:hoverHtml,mobile:true});phone.flush();
check(phone.hidden()<phone.chars().length,'touch starts without hover');phone.restore();check(phone.chars().length===0,'touch history readable');phone.close();
for(const typingAnimation of [false,true]) {
  const html=B.getSaveContent(cover,B.createBlock(cover.name,{hoverReveal:true,hoverMobileMode:'scroll',typingAnimation,heading:'スマホのスクロール表示',buttonText:'詳細'}).attributes);
  for(const options of [{mobile:true},{width:390}]) {
    const p=page('cover',{html,top:1200,...options});p.flush();
    check(p.block.classList.contains('is-hover-mobile-ready'),'mobile scroll prepares fade');
    check(!p.block.classList.contains('is-hover-mobile-revealed'),'mobile scroll waits offscreen');
    if(typingAnimation)check(p.hidden()===p.chars().length,'mobile typing waits for fade');
    p.position(650);p.win.dispatchEvent(new p.win.Event('scroll'));p.flush();
    check(p.block.classList.contains('is-hover-mobile-revealed'),'mobile scroll fades at viewport threshold');
    if(typingAnimation)check(p.hidden()<p.chars().length,'mobile typing starts with fade');
    p.position(1200);p.win.dispatchEvent(new p.win.Event('scroll'));p.flush();
    check(p.block.classList.contains('is-hover-mobile-revealed'),'mobile fade plays once');p.close();
  }
  for(const mode of ['history','reduced']) {
    const p=page('cover',{html,top:1200,mobile:true,[mode]:true});p.flush();
    check(!p.block.classList.contains('is-hover-mobile-ready'),'mobile '+mode+' keeps content visible');p.close();
  }
  const p=page('cover',{html,top:1200,mobile:true});p.flush();p.restore();
  check(p.block.classList.contains('is-hover-mobile-revealed'),'mobile Back immediately completes fade');p.close();
  const q=page('cover',{html,top:1200,mobile:true});q.flush();q.focus();
  check(q.block.classList.contains('is-hover-mobile-revealed'),'mobile keyboard focus reveals fade');q.close();
}
const reduced=page();reduced.flush();reduced.reduce();check(reduced.chars().length===0,'changing reduced motion finishes typing');reduced.close();
const snapshot=page();snapshot.flush();snapshot.win.dispatchEvent(new snapshot.win.PageTransitionEvent('pagehide',{persisted:true}));
check(snapshot.chars().length===0,'pagehide stores fully readable typing snapshot');snapshot.close();
const watchdog=page();watchdog.flush();for(const [id,t] of watchdog.timers) if(t.due<1000)watchdog.timers.delete(id);
watchdog.advance(13000);check(watchdog.chars().length===0,'watchdog completes stalled typing');watchdog.close();
const longHtml=B.getSaveContent(cover,B.createBlock(cover.name,{typingAnimation:true,typingSpeed:150,heading:'長'.repeat(200),body:'文'.repeat(200)}).attributes);
const long=page('cover',{html:longHtml});long.flush();long.advance(12100);check(long.chars().length===0,'long text completes within 12 seconds');long.close();
for(const scrollReveal of [false,true]) {
  const html=B.getSaveContent(cover,B.createBlock(cover.name,{typingAnimation:true,scrollReveal,entranceAnimation:'fade-sides',heading:'フェードとタイピング',body:'同じブロックで併用できます。'}).attributes);
  const p=page('cover',{html,top:1200});p.flush();
  check(p.hidden()===p.chars().length,'typing waits for entrance/scroll effect');
  p.position(100);p.win.dispatchEvent(new p.win.Event('scroll'));p.flush();
  check(p.block.classList.contains('is-side-revealed') && p.hidden()<p.chars().length,'entrance/scroll and typing run together');
  p.restore();check(p.chars().length===0,'combined effects restore full text');p.close();
}
const css=['design.css','style.css','split/style.css','image-text-box/style.css'].map(f=>`<link rel="stylesheet" href="/${f}">`).join('');
fs.writeFileSync('tests/motion.html',`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Suzaku 1.15.0 アニメーション確認</title>${css}<style>body{margin:0;font:16px system-ui,sans-serif;background:#edf0f3}header{padding:18px;background:white}header a{margin:0 12px}.suzaku-image-text-box{max-width:1200px;margin:40px auto}.wp-block-suzaku-shaped-cover,.wp-block-suzaku-split-cover{margin:0}</style><body><header>Suzaku 1.15.0 · アニメーション確認 <a href="/tests/navigation-away.html">別ページへ</a> <a href="#hover-demo">ホバー演出へ</a></header>${samples.join('')}${hoverHtml.replace('<section ', '<section id="hover-demo" ')}<script src="/design.js"></script><script src="/view.js"></script></body></html>`);
console.log(`PASS: ${checks} typing, hover, Unicode, history and 1.14.0 compatibility checks`);
