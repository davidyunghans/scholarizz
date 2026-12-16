import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve('public');
if(fs.existsSync('.env')) for(const line of fs.readFileSync('.env','utf8').split('\n')) {const m=line.match(/^([A-Z_]+)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^["']|["']$/g,'');}
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
http.createServer(async(req,res)=>{
if(req.url==='/api/status')return send(res,200,{gpt:!!process.env.OPENAI_API_KEY,claude:!!process.env.ANTHROPIC_API_KEY});
if(req.url==='/api/tutor'&&req.method==='POST'){
try{
let body='';for await(const chunk of req){body+=chunk;if(body.length>30000)return send(res,413,{error:'Question too long'});}
const {question,provider='gpt',history=[]}=JSON.parse(body);
if(typeof question!=='string'||!question.trim())return send(res,400,{error:'Enter a question.'});
const key=provider==='claude'?process.env.ANTHROPIC_API_KEY:process.env.OPENAI_API_KEY;
if(!key)return send(res,503,{error:'Connect your provider API key on the server to answer custom questions.'});
const prompt='You are an inclusive patient tutor. Return only JSON with title, intro, steps (array of objects with title and text), answer, visual (object with type: equation or concept, labels: array of short strings), sources (array of objects with title and url). Teach clearly, show intermediate reasoning and adapt to follow-ups. Never invent sources. Use web search when available.';
const context=JSON.stringify({history:Array.isArray(history)?history.slice(-6):[],question});
let result;
if(provider==='claude'){
const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.CLAUDE_MODEL||'claude-sonnet-4-5',max_tokens:2500,system:prompt,tools:[{type:'web_search_20250305',name:'web_search',max_uses:3}],messages:[{role:'user',content:context}]})});
const j=await r.json();if(!r.ok)throw Error(j.error?.message||'Provider error');result=j.content.filter(x=>x.type==='text').map(x=>x.text).join('\n');
}else{
const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1',instructions:prompt,input:context,tools:[{type:'web_search_preview'}]})});
const j=await r.json();if(!r.ok)throw Error(j.error?.message||'Provider error');result=j.output?.flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n');
}
const match=result?.match(/\{[\s\S]*\}/);if(!match)throw Error('Could not read the lesson. Try again.');
const lesson=JSON.parse(match[0]);if(!Array.isArray(lesson.steps)||!lesson.title)throw Error('Invalid lesson format');return send(res,200,lesson);
}catch(e){return send(res,502,{error:e.message});}
}
const url=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
if(!file.startsWith(root+path.sep)) {res.writeHead(403);return res.end();}
fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream'});res.end(data);});
}).listen(process.env.PORT||3000,'127.0.0.1',()=>console.log('Scholarizz running on http://localhost:'+(process.env.PORT||3000)));
