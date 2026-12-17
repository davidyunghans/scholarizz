import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve('public');
if(fs.existsSync('.env')) for(const line of fs.readFileSync('.env','utf8').split('\n')) {const m=line.match(/^([A-Z_]+)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^["']|["']$/g,'');}
import {handle} from './lib/tutor.js';
import narration from './api/narration.js';
import {courseApi} from './lib/course/api.js';
import {gateTutor,securityError} from './lib/course/security.js';
http.createServer(async(req,res)=>{
if(new URL(req.url,'http://localhost').pathname==='/api/course')return courseApi(req,res);
if(new URL(req.url,'http://localhost').pathname==='/api/narration'){
res.status=n=>{res.statusCode=n;return res;};res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};res.send=data=>res.end(data);return narration(req,res);
}
if(new URL(req.url,'http://localhost').pathname==='/api/tutor'&&req.method==='POST'){
try{await gateTutor(req);}catch(e){return securityError(res,e);}
}
if(new URL(req.url,'http://localhost').pathname.startsWith('/api/'))return handle(req,res);
const url=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
if(!file.startsWith(root+path.sep)) {res.writeHead(403);return res.end();}
fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream'});res.end(data);});
}).listen(process.env.PORT||3000,'127.0.0.1',()=>console.log('Scholarizz running on http://localhost:'+(process.env.PORT||3000)));
