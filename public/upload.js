// Signed, private uploads. Each storage object stays below the free-tier limit.
async function uploadCourse(file,instruction='',onProgress=()=>{}){
async function post(action,body){
const r=await authorizedFetch('/api/course?action='+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const j=await r.json();if(!r.ok)throw Error(j.error||'Course request failed.');return j;
}
const init=await post('init',{name:file.name,size:file.size,instruction});
try{
for(let i=0;i<init.partCount;i++){
onProgress('Uploading part '+(i+1)+' of '+init.partCount+'…');
const signed=await post('part',{id:init.id,index:i});
const chunk=file.slice(i*init.partSize,Math.min(file.size,(i+1)*init.partSize));
const r=await fetch(signed.uploadUrl,{method:'PUT',headers:{'content-type':'application/octet-stream'},body:chunk});
if(!r.ok)throw Error('Upload failed at part '+(i+1)+'. Check storage limits and retry.');
}
onProgress('Verifying upload…');await post('finish',{id:init.id});return init.id;
}catch(e){throw Error(e.message+' The incomplete upload is in your library.');}
}
