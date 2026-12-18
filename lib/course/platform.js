// Server-only Supabase adapter. Never import into public/ or return the service key.
export const bucket='scholarizz-private';
import {maxBytes,partPath,partSize} from './uploads.js';
import {guestFromRequest,checkOrigin,rateKey} from './guest.js';
export {maxBytes};
export const extensions=new Set(['pdf','pptx','docx','txt','md']);
export function config(){
const url=process.env.SUPABASE_URL?.replace(/\/$/,''),service=process.env.SUPABASE_SERVICE_ROLE_KEY,anon=process.env.SUPABASE_ANON_KEY;
if(!url||!service||!anon)throw Object.assign(Error('Course platform is not configured.'),{status:503});
return {url,service,anon};
}
export async function request(path,{method='GET',body,token,headers={},raw=false}={}){
const c=config();
const response=await fetch(c.url+path,{method,signal:AbortSignal.timeout(45000),headers:{apikey:c.service,authorization:'Bearer '+c.service,...(body&&!(body instanceof Uint8Array)?{'content-type':'application/json'}:{}),...headers,...(token?{authorization:'Bearer '+token,apikey:c.anon}:{})},body:body==null?undefined:body instanceof Uint8Array?body:JSON.stringify(body)});
if(!response.ok)throw Object.assign(Error('Platform request failed ('+response.status+').'),{status:response.status===401?401:502});
if(raw)return response;
const text=await response.text();return text?JSON.parse(text):null;
}
export const rest=(table,options)=>request('/rest/v1/'+table,{...options,headers:{Prefer:'return=representation',...options?.headers}});
export const rpc=(name,body)=>request('/rest/v1/rpc/'+name,{method:'POST',body});
export const objectPath=p=>p.split('/').map(encodeURIComponent).join('/');
export async function authenticate(req){
 const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
 if(token){
  let user;
  try{user=await request('/auth/v1/user',{token});if(!user?.id)throw Error();}
  catch{throw Object.assign(Error('Your account session has expired.'),{status:401});}
  await rpc('sz_register_owner',{p_id:user.id});return user.id;
 }
 if(!['GET','HEAD'].includes(req.method))checkOrigin(req);
 const owner=guestFromRequest(req,config().service);
 if(!owner)throw Object.assign(Error('Start a private browser workspace.'),{status:401});
 return owner;
}
export function isGuest(req){return !req.headers.authorization&&!!guestFromRequest(req,config().service);}
export async function limitGuest(req,purpose,limit){
 if(!isGuest(req))return;
 const key=rateKey(req,config().service,purpose);
 const globalLimit={upload:50,tutor:500}[purpose];
 if(globalLimit&&!await rpc('sz_guest_rate',{p_key:'global:'+purpose,p_limit:globalLimit}))throw Object.assign(Error('Guest capacity reached for today.'),{status:429});
 if(!await rpc('sz_guest_rate',{p_key:key,p_limit:limit}))throw Object.assign(Error('Guest usage limit reached. Try again tomorrow.'),{status:429});
}
export function requireWorker(req){
const secret=process.env.COURSE_WORKER_SECRET;
if(!secret||req.headers.authorization!=='Bearer '+secret)throw Object.assign(Error('Unauthorized.'),{status:401});
}
export async function download(path){
const response=await request('/storage/v1/object/authenticated/'+bucket+'/'+objectPath(path),{raw:true});
if(Number(response.headers.get('content-length')||0)>maxBytes)throw Error('File exceeds size limit.');
const reader=response.body.getReader(),chunks=[];let size=0;
for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes){await reader.cancel();throw Error('File exceeds size limit.');}chunks.push(value);}
return Buffer.concat(chunks.map(c=>Buffer.from(c)));
}

// Assemble one logical document with bounded allocation and verify every part.
export async function downloadCourse(course){
const count=course.chunk_count||1;
if(count===1)return download(course.object_path);
const size=Number(course.file_size);
if(!Number.isSafeInteger(size)||size<1||size>maxBytes)throw Error('Invalid file size.');
const result=Buffer.allocUnsafe(size);let offset=0;
for(let i=0;i<count;i++){
const response=await request('/storage/v1/object/authenticated/'+bucket+'/'+objectPath(partPath(course.object_path,count,i)),{raw:true});
const reader=response.body.getReader(),end=offset+partSize(size,i);
for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>end){await reader.cancel();throw Error('Invalid part size.');}result.set(value,offset);offset+=value.length;}
if(offset!==end)throw Error('Incomplete file part.');
}
if(offset!==size)throw Error('Incomplete file.');
return result;
}
