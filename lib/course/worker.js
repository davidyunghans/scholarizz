import {rest,rpc,downloadCourse} from './platform.js';
import {extractBatch} from './extraction.js';
import {planSections,sectionQuestion} from './curriculum.js';
import {validateLesson} from './scenes.js';
import {sectionLimit,dailySections} from './budget.js';
import {handle} from '../tutor.js';
const child=(key,stage,payload={})=>({key,stage,payload});
async function allJobs(course,stage){
const result=[];for(let offset=0;;offset+=500){
const rows=await rest('sz_jobs?course_id=eq.'+course+'&stage=eq.'+stage+'&state=eq.complete&order=created_at.asc&offset='+offset+'&limit=500');
result.push(...rows);if(rows.length<500)return result;
}
}
export async function execute(job){
const [course]=await rest('sz_courses?id=eq.'+job.course_id);
if(!course)throw Error('Course missing.');
if(job.stage==='extract'){
const start=job.payload.start||0,bytes=await downloadCourse(course);
const batch=await extractBatch(bytes,course.title,start);
return {output:{elements:batch.elements,total:batch.total},children:batch.next===null?[child('plan','plan')]:[child('extract:'+batch.next,'extract',{start:batch.next})]};
}
if(job.stage==='plan'){
const batches=await allJobs(course.id,'extract');
batches.sort((a,b)=>(a.payload.start||0)-(b.payload.start||0));
const sections=planSections(batches.flatMap(b=>b.output.elements||[]));
if(!sections.length)throw Error('No readable text. Scanned pages require OCR.');
if(sections.length>sectionLimit())throw Error('Course exceeds the configured section budget. Split the document.');
return {output:{sections:sections.map(({key,ordinal,title})=>({key,ordinal,title}))},children:sections.map(s=>child(s.key,'lesson',s))};
}
if(job.stage==='lesson'){
const section=job.payload;
let status=200,body;
await handle({url:'/api/tutor',method:'POST',body:{question:sectionQuestion(section,course.instruction),files:[{name:'section.txt',text:section.elements.map(e=>'['+e.location+']\n'+e.text).join('\n\n').slice(0,60000)}]}},{writeHead(s){status=s;},end(s){body=JSON.parse(s);}});
if(status!==200)throw Error(body?.error||'Lesson generation failed.');
return {output:{sectionKey:section.key,ordinal:section.ordinal,location:section.title,lesson:validateLesson(body)},children:[]};
}
throw Error('Unknown worker stage.');
}
export async function tick(){
await rpc('sz_reconcile',{});
const [job]=await rpc('sz_claim',{});
return processClaim(job);
}
export async function processClaim(job){
if(!job)return {idle:true};
if(job.stage==='lesson'&&!await rpc('sz_reserve_workspace',{p_job:job.id,p_token:job.lease_token,p_limit:dailySections()})){
await rpc('sz_defer',{p_job:job.id,p_token:job.lease_token});return {job:job.id,deferred:true};
}
try{
const {output,children}=await execute(job);
const committed=await rpc('sz_complete',{p_job:job.id,p_token:job.lease_token,p_output:output,p_children:children});
return {job:job.id,committed};
}catch(e){
await rpc('sz_fail',{p_job:job.id,p_token:job.lease_token,p_error:String(e.message||'Worker failed')});
return {job:job.id,failed:true};
}
}
