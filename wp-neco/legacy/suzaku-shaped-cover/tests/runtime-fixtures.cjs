const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const covers=JSON.parse(fs.readFileSync(path.join(__dirname,'site-covers.json'),'utf8')).map(html=>html
	.replace(/\bis-(?:side-revealed|animation-ready|scroll-ready)\b/g,'')
	.replace(/href="[^"]*"/g,'href="/tests/navigation-away.html"'));
const styles=['design.css','style.css','split/style.css','image-text-box/style.css'].map(file=>`<link rel="stylesheet" href="/${file}">`).join('');
const common=`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles}
<style>body{margin:0;background:#eef2f4;font:14px system-ui,sans-serif}.test-toolbar{position:fixed;inset:0 0 auto;z-index:100;padding:10px;background:#fff;display:flex;gap:12px;align-items:center;box-shadow:0 1px 4px #0002}.test-toolbar button{padding:9px;border:1px solid #adb7bf;border-radius:4px;background:#fff}.test-toolbar a{color:#246}.test-label{margin:0;padding:8px 16px;background:#e5edf3;color:#203c53}.sbx-cover{margin:0}.sbx-cover img{max-width:100%}</style>`;
for(const old of [false,true]) {
	fs.writeFileSync(path.join(__dirname,old?'runtime-before.html':'runtime-after.html'),`<!doctype html><html lang="ja">${common}<title>${old?'修正前':'修正後'}・履歴復元と間隔テスト</title><body>
<div class="test-toolbar"><button id="restore">遅い位置復元を再現</button><a href="/tests/navigation-away.html">別ページへ</a><span>${old?'v1.13.2':'修正版'}</span></div>
<div id="spacer" style="height:1400px"></div>${covers.join('')}
<script>window.addEventListener('scroll',function(event){if(document.body.dataset.restoring==='true'){event.stopImmediatePropagation();}},true);
document.getElementById('restore').addEventListener('click',function(){document.body.dataset.restoring='true';setTimeout(function(){document.getElementById('spacer').style.height='100px';document.body.dataset.restored='true';},450);});</script>
<script src="/design.js"></script><script src="/${old?'tests/fixtures/view-1.13.2.js':'view.js'}"></script></body></html>`);
}
fs.writeFileSync(path.join(__dirname,'navigation-away.html'),'<!doctype html><html lang="ja"><meta charset="utf-8"><title>別ページ</title><body><h1>戻る操作の確認用ページ</h1><p>ブラウザの戻るボタンで戻ります。</p></body></html>');
console.log('Created before/after fixtures using the published cover settings.');
