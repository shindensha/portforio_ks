import * as element from '@wordpress/element';
import * as components from '@wordpress/components';
import {createPortal} from 'react-dom';
import cover from '../block.json';
import split from '../split/block.json';
import box from '../image-text-box/block.json';
import pinned from '../pinned/block.json';

const definitions = {};
const schemas = [cover,split,box,pinned];
const el = element.createElement;
function wrapper(props) {
  const name=props.className.startsWith('sbx-')?cover.name:props.className.startsWith('suzaku-split')?split.name:props.className.startsWith('spn-')?pinned.name:box.name;
  return {...props,className:'wp-block-'+name.replace('/','-')+' '+props.className};
}
function RichText({tagName='div',value,onChange,placeholder,...props}) {
  return el(tagName,{...props,contentEditable:true,suppressContentEditableWarning:true,'aria-label':placeholder,
    onInput:event=>onChange(event.currentTarget.innerHTML),dangerouslySetInnerHTML:{__html:value||placeholder||''}});
}
RichText.Content=({tagName='div',value,...props})=>el(tagName,{...props,dangerouslySetInnerHTML:{__html:value||''}});
window.wp={element,components,i18n:{__:text=>text},blocks:{registerBlockType:(name,definition)=>{definitions[name]=definition;}},
  blockEditor:{useBlockProps:Object.assign(wrapper,{save:wrapper}),RichText,
    InspectorControls:({children})=>createPortal(children,document.getElementById('settings')),
    BlockControls:()=>null,AlignmentToolbar:()=>null,MediaUploadCheck:({children})=>children,
    MediaUpload:({render})=>render({open:()=>{}})}
};
async function boot() {
  await import('../design.js'); await import('../editor-design.js');
  await import('../index.js'); await import('../split/index.js'); await import('../image-text-box/index.js'); await import('../pinned/index.js');
  function Editor() {
    const [index,setIndex]=element.useState(0);
    const [width,setWidth]=element.useState('100%');
    const [states,setStates]=element.useState(schemas.map(schema=>({...Object.fromEntries(Object.entries(schema.attributes).map(([key,value])=>[key,value.default])),
      foregroundUrl:'/tests/sample.svg',imageUrl:'/tests/sample.svg',backgroundColor:'#172f42',panelBackgroundColor:'#f2eee8',backgroundMode:'gradient',backgroundColor2:'#558d96',shape:'wave',shapeHeight:150,heading:'写真と言葉を、心地よく。',body:'幅広の画面でも、スマートフォンでも。境界線と色を合わせて、印象に残るセクションをつくります。',buttonText:'詳しく見る'})));
    const a=states[index];
    return el(element.Fragment,{},
      el('header',{className:'demo-toolbar'},el('strong',{},'Suzaku '+cover.version+' · 設定UIプレビュー'),
        el('label',{},'ブロック ',el('select',{value:index,onChange:event=>setIndex(Number(event.target.value))},schemas.map((s,i)=>el('option',{value:i,key:i},s.title)))),
        el('label',{},'表示幅 ',el('select',{value:width,onChange:event=>setWidth(event.target.value)},[['100%','PC（全幅）'],['390px','スマホ（390px）'],['768px','タブレット（768px）']].map(([v,l])=>el('option',{key:v,value:v},l))))),
      el('div',{className:'demo-canvas',style:{width}},el(definitions[schemas[index].name].edit,{attributes:a,setAttributes:next=>setStates(old=>old.map((item,i)=>i===index?{...item,...next}:item))})),
      el('details',{className:'demo-values'},el('summary',{},'保存予定の設定'),el('pre',{},JSON.stringify(a,null,2)))
    );
  }
  element.createRoot(document.getElementById('root')).render(el(Editor));
}
boot().catch(error=>{document.getElementById('root').textContent=error.stack;});
