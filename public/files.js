// Extract Office documents locally. PDF pages are sent as documents to the selected AI providers.
let attachments=[];
const maxUploadBytes=100*1024*1024;
const maxFileBytes=50*1024*1024;
const sectionSize=55000;
let loadingFiles=false,pdfLibrary;
async function pdfText(file,status){
if(!pdfLibrary){
pdfLibrary=import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs').then(lib=>{lib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';return lib;}).catch(e=>{pdfLibrary=null;throw Error('Could not load the PDF reader. Check your connection or use a smaller PDF.');});
}
const lib=await pdfLibrary;
const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
try{
if(doc.numPages>2000)throw Error('PDF exceeds the 2,000-page limit.');
const pages=[];let length=0,readable=0;
for(let page=1;page<=doc.numPages;page++){
status.textContent='Reading '+file.name+' · page '+page+' of '+doc.numPages;
const p=await doc.getPage(page),content=await p.getTextContent();
const text='[Page '+page+']\n'+content.items.map(x=>x.str||'').join(' ');
readable+=content.items.map(x=>x.str||'').join('').trim().length;length+=text.length;if(length>5000000)throw Error('PDF text exceeds the 5 million character limit. Split the document.');
pages.push(text);p.cleanup();
}
if(!readable)throw Error('This PDF appears scanned. Run OCR before uploading.');return pages.join('\n\n');
}finally{await doc.destroy();}
}
function splitSections(text){
const sections=[];let rest=text;
while(rest.length>sectionSize){let cut=rest.lastIndexOf('\n',sectionSize);if(cut<sectionSize*.7)cut=rest.lastIndexOf(' ',sectionSize);if(cut<sectionSize*.7)cut=sectionSize;sections.push(rest.slice(0,cut));rest=rest.slice(cut).trimStart();}
if(rest)sections.push(rest);return sections;
}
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
if(count>15000)throw Error('Office file contains too many entries.');
const parts=[];
for(let i=0;i<count;i++){
if(pos+46>bytes.length||view.getUint32(pos,true)!==0x02014b50)throw Error('Invalid Office archive.');
const method=view.getUint16(pos+10,true),size=view.getUint32(pos+20,true),expanded=view.getUint32(pos+24,true),n=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true),offset=view.getUint32(pos+42,true);
const name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+n));pos+=46+n+extra+comment;
if(kind==='pptx'?/^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/.test(name):name==='word/document.xml'){
total+=expanded;if(total>64*1024*1024)throw Error('Expanded document is too large.');
if(offset+30>bytes.length||view.getUint32(offset,true)!==0x04034b50)throw Error('Invalid Office entry.');
const start=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
let data=bytes.slice(start,start+size);
if(method===8){if(!('DecompressionStream'in window))throw Error('Office files require a newer browser.');const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));const reader=stream.getReader();let length=0,chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>expanded||length>64*1024*1024){await reader.cancel();throw Error('Expanded document is too large.');}chunks.push(value);}data=new Uint8Array(length);let at=0;for(const c of chunks){data.set(c,at);at+=c.length;}}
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
attachments.forEach((a,i)=>{
const chip=document.createElement('span');chip.className='fileChip';chip.append(document.createTextNode('▤ '+a.name));
if(a.sections?.length>1){
const select=document.createElement('select');select.setAttribute('aria-label','Section of '+a.name);
a.sections.forEach((_,n)=>{const opt=document.createElement('option');opt.value=n;opt.textContent='Section '+(n+1)+' / '+a.sections.length;select.append(opt);});
select.value=String(a.section||0);select.onchange=()=>{a.section=Number(select.value);};chip.append(select);
}
const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove '+a.name);remove.onclick=()=>{attachments.splice(i,1);showAttachments();};chip.append(remove);area.append(chip);
});
}
async function addFiles(files){
if(loadingFiles)return;loadingFiles=true;
const status=document.getElementById('message'),submit=document.querySelector('#ask [type=submit]');submit.disabled=true;
try{
for(const file of files){
try{
if(attachments.length>=3)throw Error('Attach up to three files per message.');
if(file.size>maxFileBytes)throw Error('Each file must be 50 MB or less.');
if(attachments.reduce((n,a)=>n+a.size,0)+file.size>maxUploadBytes)throw Error('Attachments must total 100 MB or less.');
const ext=file.name.split('.').pop().toLowerCase();let item={name:file.name,size:file.size},text;
status.textContent='Reading '+file.name+'…';
if(ext==='pdf'){
// Small PDFs retain diagrams. Larger PDFs are read locally in sections.
const pdfBytes=attachments.reduce((n,a)=>n+(a.pdf?Math.ceil(a.pdf.length*.75):0),0);
if(file.size+pdfBytes<=2500000){
item.pdf=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});
}else text=await pdfText(file,status);
}else if(ext==='pptx'||ext==='docx'){text=await officeParts(await file.arrayBuffer(),ext);}
else if(ext==='txt'||ext==='md'){text=await file.text();}
else throw Error('Choose a PDF, PPTX, DOCX, TXT, or MD file.');
if(text!==undefined){
if(!text.trim())throw Error('No readable text found. Scanned PDFs may need OCR first.');
if(text.length>5000000)throw Error('Document text exceeds 5 million characters. Split the file.');
item.sections=splitSections(text);item.section=0;
}
attachments.push(item);showAttachments();status.textContent=item.sections?.length>1?'Choose a section on the file chip to study.':'';
}catch(e){status.textContent=e.message||'Could not read this file.';}
}
}finally{loadingFiles=false;submit.disabled=false;}
}
document.getElementById('attach').onclick=()=>document.getElementById('fileInput').click();
document.getElementById('fileInput').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
const composerForm=document.getElementById('ask');
composerForm.addEventListener('dragover',e=>{e.preventDefault();composerForm.classList.add('dragging');});
composerForm.addEventListener('dragleave',e=>{if(!composerForm.contains(e.relatedTarget))composerForm.classList.remove('dragging');});
composerForm.addEventListener('drop',e=>{e.preventDefault();composerForm.classList.remove('dragging');addFiles([...e.dataTransfer.files]);});
