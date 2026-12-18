import {randomUUID} from 'node:crypto';
import {config,request,rest,rpc,authenticate,requireWorker,bucket,maxBytes,extensions,objectPath,limitGuest} from './platform.js';
import {guestFromRequest,guestCookie,checkOrigin,rateKey} from './guest.js';
import {tick,processClaim} from './worker.js';
import {nextReview} from './adaptation.js';
import {summarizeJobs} from './metrics.js';
import {partBytes,partCount,partPath,partSize} from './uploads.js';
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
const c=config();
// Verify connectivity without reading any student records.
try{
await rest('sz_courses?select=id&limit=0');
const auth=await fetch(c.url+'/auth/v1/settings',{headers:{apikey:c.anon},signal:AbortSignal.timeout(8000)});
if(!auth.ok)throw Error('Invalid public key.');
}catch{fail('Course platform connection failed. Check Supabase configuration.',503);}
return send(res,200,{url:c.url,anon:c.anon});
}
if(action==='guest'&&req.method==='POST'){
 checkOrigin(req);
 const secret=config().service,existing=guestFromRequest(req,secret);
 if(existing)return send(res,200,{ok:true});
 const owner=await rpc('sz_guest_create',{p_key:rateKey(req,secret,'create')});
 if(!owner)fail('Guest workspace limit reached. Try again tomorrow.',429);
 res.setHeader('Set-Cookie',guestCookie(owner,secret,req.headers.host));
 return send(res,200,{ok:true});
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
await limitGuest(req,'upload',10);
const name=String(body.name||'').slice(0,180),ext=name.split('.').pop().toLowerCase(),size=Number(body.size);
if(!extensions.has(ext)||!Number.isSafeInteger(size)||size<1||size>maxBytes)fail('Choose a supported file up to 500 MB.');
const active=await rest('sz_courses?owner_id=eq.'+owner+'&state=in.(uploading,queued,running,paused)&select=id&limit=10');
if(active.length>=10)fail('Too many active courses.',429);
const course=randomUUID(),path=owner+'/'+course+'/original.'+ext,count=partCount(size);
const instruction=String(body.instruction||'').slice(0,2000);
await rest('sz_courses',{method:'POST',body:{id:course,owner_id:owner,title:name,object_path:path,file_size:size,chunk_count:count,instruction}});
return send(res,200,{id:course,partSize:partBytes,partCount:count});
}
if(action==='part'){
const course=await owned(body.id,owner);
if(course.state!=='uploading')fail('Course is not uploading.',409);
const count=course.chunk_count||1,index=Number(body.index);
if(!Number.isInteger(index)||index<0||index>=count)fail('Invalid part.');
const path=partPath(course.object_path,count,index);
const signed=await request('/storage/v1/object/upload/sign/'+bucket+'/'+objectPath(path),{method:'POST',body:{}});
const token=new URL(signed.url||signed.signedURL,'https://storage.invalid').searchParams.get('token');
if(!token)fail('Storage signing failed.',502);
return send(res,200,{uploadUrl:config().url+'/storage/v1/object/upload/sign/'+bucket+'/'+objectPath(path)+'?token='+encodeURIComponent(token)});
}
if(action==='finish'){
const course=await owned(body.id,owner);
if(course.state!=='uploading')return send(res,200,{state:course.state});
const count=course.chunk_count||1;
for(let i=0;i<count;i++){
const file=await request('/storage/v1/object/authenticated/'+bucket+'/'+objectPath(partPath(course.object_path,count,i)),{method:'HEAD',raw:true});
const size=Number(file.headers.get('content-length'));
const expected=count===1?Number(course.file_size):partSize(Number(course.file_size),i);
if(size!==expected)fail('Upload part size could not be verified.');
}
if(!await rpc('sz_start',{p_course:course.id,p_owner:owner}))fail('Unable to start course.',409);
return send(res,200,{state:'queued'});
}
if(action==='advance'){
await limitGuest(req,'advance',1000);
const course=await owned(body.id,owner);
await rpc('sz_reconcile',{});
const [job]=await rpc('sz_claim_course',{p_course:course.id,p_owner:owner});
return send(res,200,await processClaim(job));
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
await request('/storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:Array.from({length:course.chunk_count||1},(_,i)=>partPath(course.object_path,course.chunk_count||1,i))}});
await rest('sz_courses?id=eq.'+course.id+'&owner_id=eq.'+owner,{method:'DELETE'});
return send(res,200,{ok:true});
}
fail('Unknown action.',404);
}catch(e){return send(res,e.status||500,{error:e.status?e.message:'Course service failed.'});}
}
