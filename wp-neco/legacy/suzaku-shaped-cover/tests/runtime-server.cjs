const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const root=path.resolve(__dirname,'..');
http.createServer((req,res)=>{
	const target=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
	if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()) {res.writeHead(404);res.end();return;}
	const type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'};
	res.setHeader('Content-Type',type[path.extname(target)]||'application/octet-stream');
	fs.createReadStream(target).pipe(res);
}).listen(8765,'127.0.0.1',()=>console.log('Runtime tests at http://127.0.0.1:8765/tests/runtime-after.html'));
