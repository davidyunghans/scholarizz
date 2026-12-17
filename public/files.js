// Extract Office documents locally. PDF pages are sent as documents to the selected AI providers.
let attachments=[];
const maxUploadBytes=2.5*1024*1024;
function xmlText(xml){
const doc=new DOMParser().parseFromString(xml,'application/xml');
return [...doc.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).filter(Boolean).join('\n');
}
async function officeParts(buffer,kind){
const bytes=new Uint8Array(buffer),view=new DataView(buffer);
let end=-1;
for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(view.getUint32(i,true)===0x06054b50){end=i;break;}}
if(end<0)throw Error('Invalid Office file.');
let pos=view.getUint32(end+16,true),count=view.getUint16(end+10,true),total=0;
if(count>5000)throw Error('Office file contains too many entries.');
const parts=[];
for(let i=0;i<count;i++){
if(pos+46>bytes.length||view.getUint32(pos,true)!==0x02014b50)throw Error('Invalid Office archive.');
const method=view.getUint16(pos+10,true),size=view.getUint32(pos+20,true),expanded=view.getUint32(pos+24,true),n=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true),offset=view.getUint32(pos+42,true);
const name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+n));pos+=46+n+extra+comment;
if(kind==='pptx'?/^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/.test(name):name==='word/document.xml'){
total+=expanded;if(total>12*1024*1024)throw Error('Expanded document is too large.');
if(offset+30>bytes.length||view.getUint32(offset,true)!==0x04034b50)throw Error('Invalid Office entry.');
const start=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
let data=bytes.slice(start,start+size);
if(method===8){if(!('DecompressionStream'in window))throw Error('Office files require a newer browser.');const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));const reader=stream.getReader();let length=0,chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>expanded||length>12*1024*1024){await reader.cancel();throw Error('Expanded document is too large.');}chunks.push(value);}data=new Uint8Array(length);let at=0;for(const c of chunks){data.set(c,at);at+=c.length;}}
else if(method!==0)throw Error('Unsupported Office compression.');
const text=xmlText(new TextDecoder().decode(data));if(text)parts.push({name,text});
}
}
parts.sort((a,b)=>{
if(kind==='pptx'){const num=n=>Number(n.match(/(\d+)\.xml$/)?.[1]||0);return num(a.name)-num(b.name)||Number(a.name.includes('notesSlides'))-Number(b.name.includes('notesSlides'));}
return a.name.localeCompare(b.name,undefined,{numeric:true});
});
return parts.map(p=>(kind==='pptx'?'['+p.name.split('/').pop().replace('.xml','')+']\n':'')+p.text).join('\n\n');
}
function showAttachments(){
const area=document.getElementById('attachments');area.replaceChildren();
attachments.forEach((a,i)=>{const chip=document.createElement('span');chip.className='fileChip';chip.append(document.createTextNode('▤ '+a.name));const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove '+a.name);remove.onclick=()=>{attachments.splice(i,1);showAttachments();};chip.append(remove);area.append(chip);});
}
async function addFiles(files){
const status=document.getElementById('message');
for(const file of files){
try{
if(attachments.length>=3)throw Error('Attach up to three files per message.');
if(attachments.reduce((n,a)=>n+a.size,0)+file.size>maxUploadBytes)throw Error('Attachments must total 2.5 MB or less.');
const ext=file.name.split('.').pop().toLowerCase();let item={name:file.name,size:file.size};
if(ext==='pdf'){
const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});item.pdf=data;
}else if(ext==='pptx'||ext==='docx'){item.text=await officeParts(await file.arrayBuffer(),ext);}
else if(ext==='txt'||ext==='md'){item.text=await file.text();}
else throw Error('Choose a PDF, PPTX, DOCX, TXT, or MD file.');
if(item.text){if(!item.text.trim())throw Error('No readable text found.');if(item.text.length>60000){item.text=item.text.slice(0,60000);item.truncated=true;}}
attachments.push(item);showAttachments();status.textContent=item.truncated?'Long file shortened to its first 60,000 characters.':'';
}catch(e){status.textContent=e.message||'Could not read this file.';}
}
}
document.getElementById('attach').onclick=()=>document.getElementById('fileInput').click();
document.getElementById('fileInput').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
const composerForm=document.getElementById('ask');
composerForm.addEventListener('dragover',e=>{e.preventDefault();composerForm.classList.add('dragging');});
composerForm.addEventListener('dragleave',e=>{if(!composerForm.contains(e.relatedTarget))composerForm.classList.remove('dragging');});
composerForm.addEventListener('drop',e=>{e.preventDefault();composerForm.classList.remove('dragging');addFiles([...e.dataTransfer.files]);});
