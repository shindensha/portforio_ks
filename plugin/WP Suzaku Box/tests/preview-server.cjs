const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const esbuild=require('esbuild');
const root=path.resolve(__dirname,'..');
const version=JSON.parse(fs.readFileSync(path.join(root,'block.json'),'utf8')).version;
fs.mkdirSync(path.join(__dirname,'preview'),{recursive:true});
esbuild.buildSync({entryPoints:[path.join(__dirname,'preview-entry.js')],bundle:true,outfile:path.join(__dirname,'preview/app.js'),format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"'},minify:true});
fs.writeFileSync(path.join(__dirname,'sample.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="960" height="680" viewBox="0 0 960 680"><rect width="960" height="680" fill="#ddd5c2"/><path d="M0 420L250 120 560 460 740 250 960 480V680H0Z" fill="#7b9581"/><path d="M0 560L260 400 600 540 960 420V680H0Z" fill="#375d58"/><circle cx="690" cy="155" r="60" fill="#f4bd6f"/></svg>');
const css=['tests/node_modules/@wordpress/components/build-style/style.css','design.css','style.css','split/style.css','image-text-box/style.css','pinned/style.css','editor.css','split/editor.css','image-text-box/editor.css','pinned/editor.css','editor-design.css'];
const html=`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Suzaku ${version} プレビュー</title>${css.map(file=>`<link rel="stylesheet" href="/${file}">`).join('')}<style>body{margin:0;background:#edf0f3;font:14px system-ui,sans-serif}.demo-toolbar{padding:16px 24px;background:#fff;border-bottom:1px solid #ddd;display:flex;gap:24px;align-items:center;min-height:64px}.demo-toolbar select{padding:6px;border:1px solid #bbb;border-radius:4px}.demo-canvas{max-width:100%;margin:40px auto;transition:width .2s}#root{margin-right:324px}#settings{position:fixed;right:0;top:0;width:320px;height:100vh;overflow:auto;background:#fff;border-left:1px solid #ddd}.demo-values{margin:24px;padding:12px;background:#fff}.demo-values pre{overflow:auto}.demo-canvas .wp-block-suzaku-image-text-box{padding:40px}.sbx-body,.ssc-body{max-width:45ch}@media(max-width:800px){#root{margin-right:0;padding-bottom:20px}#settings{position:relative;width:auto;height:auto}.demo-toolbar{flex-wrap:wrap}}</style><body><div id="root"></div><aside id="settings"></aside><script src="/tests/preview/app.js"></script></body></html>`;
http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/') {res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
}).listen(8765,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:8765'));
