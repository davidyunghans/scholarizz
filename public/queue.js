// Private, browser-local study queue. No course files are placed in a shared cache.
const queueDBName='scholarizz-private-study';
let queueDBPromise,queueRunning=false,queueAbort=null,queueActive=null;
function queueDB(){
if(!queueDBPromise)queueDBPromise=new Promise((resolve,reject)=>{
const r=indexedDB.open(queueDBName,1);
r.onupgradeneeded=()=>r.result.createObjectStore('jobs',{keyPath:'id'});
r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});return queueDBPromise;
}
async function queueStore(action,value){
const db=await queueDB();
return new Promise((resolve,reject)=>{
const tx=db.transaction('jobs',action==='getAll'?'readonly':'readwrite'),store=tx.objectStore('jobs'),r=store[action](value);
tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction failed.'));
});
}
async function changeJob(id,update){
const db=await queueDB();
return new Promise((resolve,reject)=>{
const tx=db.transaction('jobs','readwrite'),store=tx.objectStore('jobs'),r=store.get(id);let result;
r.onsuccess=()=>{if(!r.result)return;result=update(r.result);if(result)store.put(result);};
tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction failed.'));
});
}
function queueSections(text){
const result=[];let rest=text;
while(rest.length>12000){let cut=rest.lastIndexOf('\n',12000);if(cut<8500)cut=rest.lastIndexOf(' ',12000);if(cut<8500)cut=12000;result.push(rest.slice(0,cut));rest=rest.slice(cut).trimStart();}
if(rest.trim())result.push(rest);return result;
}
async function enqueueFiles(files){
const status=document.getElementById('queueStatus');
for(const file of files){
if(file.size>200*1024*1024){status.textContent=file.name+' exceeds the 200 MB queue limit.';continue;}
if(!/\.(pdf|pptx|docx|txt|md)$/i.test(file.name)){status.textContent='Unsupported file: '+file.name;continue;}
try{await queueStore('put',{id:crypto.randomUUID(),name:file.name,file,created:Date.now(),state:'pending',next:0,results:[]});}
catch{status.textContent='Browser storage is full or unavailable. Free space and retry.';break;}
}
await renderQueue();runQueue();
}
async function prepareQueueJob(job){
const ext=job.name.split('.').pop().toLowerCase();let text;
if(ext==='pdf')text=await pdfText(job.file,{set textContent(v){document.getElementById('queueStatus').textContent=v;}});
else if(ext==='pptx'||ext==='docx')text=await officeParts(await job.file.arrayBuffer(),ext);
else text=await job.file.text();
if(!text?.trim())throw Error('No readable text. Scanned PDFs require OCR.');
if(text.length>5000000)throw Error('Document exceeds the 5 million character limit. Split it first.');
job.sections=queueSections(text);job.file=null;job.state='running';
const saved=await changeJob(job.id,current=>current.state==='paused'?current:{...current,sections:job.sections,file:null,state:'running'});
return !!saved&&saved.state!=='paused';
}
async function processQueue(){
if(queueRunning)return;queueRunning=true;
try{
for(;;){
const jobs=(await queueStore('getAll')).sort((a,b)=>a.created-b.created);
const job=jobs.find(j=>['pending','running'].includes(j.state));if(!job)break;
queueActive=job.id;
try{
const started=await changeJob(job.id,j=>j.state==='paused'?j:{...j,state:'running'});
if(!started||started.state==='paused')continue;
job.state='running';await renderQueue();
if(!job.sections&&!await prepareQueueJob(job))continue;
for(;job.next<job.sections.length;){
const latest=(await queueStore('getAll')).find(j=>j.id===job.id);
if(!latest||latest.state==='paused')break;
queueAbort=new AbortController();
const r=await authorizedFetch('/api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},signal:queueAbort.signal,body:JSON.stringify({question:'Create a clear study guide for '+job.name+', section '+(job.next+1)+' of '+job.sections.length+'. Explain concepts, worked examples, and practice questions.',files:[{name:job.name+'.txt',text:job.sections[job.next]}]})});
const lesson=await r.json();if(!r.ok)throw Error(lesson.error||'Tutor request failed.');
// Recheck state before saving to respect a pause or removal during the request.
const after=(await queueStore('getAll')).find(j=>j.id===job.id);if(!after||after.state==='paused')break;
const saved=await changeJob(job.id,j=>{
if(j.state!=='running'||j.next!==job.next)return j;
return {...j,sections:job.sections,file:null,results:[...j.results,lesson],next:j.next+1};
});
if(!saved||saved.state!=='running'||saved.next===job.next)break;
job.next=saved.next;await renderQueue();
}
const latest=(await queueStore('getAll')).find(j=>j.id===job.id);
if(latest&&latest.state!=='paused'&&job.next>=job.sections.length){await changeJob(job.id,j=>j.state==='running'?{...j,state:'complete'}:j);}
}catch(e){
const latest=(await queueStore('getAll')).find(j=>j.id===job.id);
if(latest&&latest.state!=='paused'){await changeJob(job.id,j=>j.state==='paused'?j:{...j,state:'failed',error:e.message});}
}
queueAbort=null;queueActive=null;await renderQueue();
}
}finally{queueRunning=false;queueActive=null;}
}
function runQueue(){
if(navigator.locks){navigator.locks.request('scholarizz-study-worker',{ifAvailable:true},lock=>lock?processQueue():undefined).catch(()=>{});}
else processQueue().catch(()=>{});
}
async function renderQueue(){
const list=document.getElementById('queueList');if(!list)return;
try{
const jobs=(await queueStore('getAll')).sort((a,b)=>a.created-b.created);list.replaceChildren();
if(!jobs.length){list.append(el('p','','Your study queue is empty. Add a lecture to begin.'));return;}
for(const job of jobs){
const row=el('div','queueJob');row.append(el('strong','',job.name));
const total=job.sections?.length||0;
row.append(el('small','',job.state+' · '+job.next+(total?' / '+total+' sections':' · awaiting extraction')));
const progress=el('progress');progress.max=total||1;progress.value=job.next;row.append(progress);
if(job.error)row.append(el('p','',job.error));
const actions=el('div','queueActions');
const button=(label,fn)=>{const b=el('button','soft',label);b.onclick=fn;actions.append(b);};
if(['pending','running'].includes(job.state))button('Pause',async()=>{await changeJob(job.id,j=>({...j,state:'paused'}));if(queueActive===job.id)queueAbort?.abort();await renderQueue();});
if(['paused','failed'].includes(job.state))button('Resume',async()=>{await changeJob(job.id,j=>({...j,state:'pending',error:null}));await renderQueue();runQueue();});
if(job.results.length)button('View latest guide',()=>{document.getElementById('queueDialog').close();halt();writeAnswer(job.results[job.results.length-1]);});
if(job.results.length>1)button('Browse sections',()=>{const area=el('div','queueResults');job.results.forEach((lesson,i)=>{const b=el('button','soft','Section '+(i+1)+' · '+lesson.title);b.onclick=()=>{document.getElementById('queueDialog').close();halt();writeAnswer(lesson);};area.append(b);});row.append(area);});
button('Remove',async()=>{await queueStore('delete',job.id);if(queueActive===job.id)queueAbort?.abort();await renderQueue();});
row.append(actions);list.append(row);
}
}catch(e){document.getElementById('queueStatus').textContent=e.message||'Local storage unavailable.';}
}
document.getElementById('queueBtn').onclick=async()=>{document.getElementById('queueDialog').showModal();await renderQueue();};
document.getElementById('queueClose').onclick=()=>document.getElementById('queueDialog').close();
document.getElementById('queueAdd').onclick=()=>document.getElementById('queueInput').click();
document.getElementById('queueInput').onchange=e=>{enqueueFiles([...e.target.files]).catch(err=>{document.getElementById('queueStatus').textContent=err.message;});e.target.value='';};
window.addEventListener('focus',()=>{renderQueue();runQueue();});
renderQueue();runQueue();

// Retry acquiring the worker lock after another tab releases it.
setInterval(()=>{if(document.visibilityState==='visible'&&!queueRunning)runQueue();},15000);
