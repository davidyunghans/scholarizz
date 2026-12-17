import {randomUUID} from 'node:crypto';
import {config,request,rest,rpc,authenticate,requireWorker,bucket,maxBytes,extensions,objectPath} from './platform.js';
import {tick} from './worker.js';
import {nextReview} from './adaptation.js';
import {summarizeJobs} from './metrics.js';
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
function fail(message,status=400){throw Object.assign(Error(message),{status});}
function id(value){if(!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value||''))fail('Invalid course ID.');return value;}
async function bodyOf(req){
if(req.body!==undefined)return typeof req.body==='string'?JSON.parse(req.body):req.body;
let s='';for await(const c of req){s+=c;if(s.length>10000)fail('Request too large.',413);}return s?JSON.parse(s):{};
}
async function owned(course,owner){
const [row]=await rest('sz_courses?id=eq.'+id(course)+'&owner_id=eq.'+owner);
if(!row)fail('Course not found.',404);return row;
}
export async function courseApi(req,res){
try{
const url=new URL(req.url,'http://localhost'),action=url.searchParams.get('action');
if(action==='config'&&req.method==='GET'){
const c=config();return send(res,200,{url:c.url,anon:c.anon});
}
if(action==='tick'&&['POST','GET'].includes(req.method)){
requireWorker(req);return send(res,200,await tick());
}
const owner=await authenticate(req);
if(action==='list'&&req.method==='GET'){
return send(res,200,{courses:await rest('sz_courses?owner_id=eq.'+owner+'&order=created_at.desc&select=id,title,state,file_size,created_at&limit=100')});
}
if(action==='detail'&&req.method==='GET'){
const course=await owned(url.searchParams.get('id'),owner);
const jobs=await rest('sz_jobs?course_id=eq.'+course.id+'&select=job_key,stage,state,attempts,error,output&order=created_at.asc&limit=2000');
const progress=await rest('sz_learning?course_id=eq.'+course.id);
return send(res,200,{course:{id:course.id,title:course.title,state:course.state},jobs,metrics:summarizeJobs(jobs),progress:progress.map(p=>({...p,review:nextReview(p.attempts,p.correct)}))});
}
if(req.method!=='POST')fail('Method not allowed.',405);
const body=await bodyOf(req);
if(action==='init'){
const name=String(body.name||'').slice(0,180),ext=name.split('.').pop().toLowerCase(),size=Number(body.size);
if(!extensions.has(ext)||!Number.isSafeInteger(size)||size<1||size>maxBytes)fail('Choose a supported file up to 200 MB.');
const active=await rest('sz_courses?owner_id=eq.'+owner+'&state=in.(uploading,queued,running,paused)&select=id&limit=10');
if(active.length>=10)fail('Too many active courses.',429);
const course=randomUUID(),path=owner+'/'+course+'/original.'+ext;
const signed=await request('/storage/v1/object/upload/sign/'+bucket+'/'+objectPath(path),{method:'POST',body:{}});
const token=new URL(signed.url||signed.signedURL,'https://storage.invalid').searchParams.get('token');
if(!token)fail('Storage signing failed.',502);
await rest('sz_courses',{method:'POST',body:{id:course,owner_id:owner,title:name,object_path:path,file_size:size}});
const c=config();
return send(res,200,{id:course,uploadUrl:c.url+'/storage/v1/object/upload/sign/'+bucket+'/'+objectPath(path)+'?token='+encodeURIComponent(token)});
}
if(action==='finish'){
const course=await owned(body.id,owner);
if(course.state!=='uploading')return send(res,200,{state:course.state});
const file=await request('/storage/v1/object/authenticated/'+bucket+'/'+objectPath(course.object_path),{method:'HEAD',raw:true});
const size=Number(file.headers.get('content-length'));
if(!size||size!==Number(course.file_size))fail('Upload size could not be verified.');
if(!await rpc('sz_start',{p_course:course.id,p_owner:owner}))fail('Unable to start course.',409);
return send(res,200,{state:'queued'});
}
if(action==='control'){
if(!['pause','resume','cancel'].includes(body.action))fail('Invalid action.');
if(!await rpc('sz_control',{p_course:id(body.id),p_owner:owner,p_action:body.action}))fail('Course cannot be changed.',409);
return send(res,200,{ok:true});
}
if(action==='practice'){
if(typeof body.correct!=='boolean'||!/^section:\d+$/.test(body.section||''))fail('Invalid practice result.');
if(!await rpc('sz_practice',{p_course:id(body.id),p_owner:owner,p_section:body.section,p_correct:body.correct}))fail('Section not found.',404);
return send(res,200,{ok:true});
}
if(action==='delete'){
const course=await owned(body.id,owner);
await request('/storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:[course.object_path]}});
await rest('sz_courses?id=eq.'+course.id+'&owner_id=eq.'+owner,{method:'DELETE'});
return send(res,200,{ok:true});
}
fail('Unknown action.',404);
}catch(e){return send(res,e.status||500,{error:e.status?e.message:'Course service failed.'});}
}
