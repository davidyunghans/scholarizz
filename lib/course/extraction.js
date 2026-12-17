import {inflateRawSync} from 'node:zlib';
import {extname} from 'node:path';
function entities(s){return s.replace(/&#x([\da-f]+);|&#(\d+);|&(amp|lt|gt|quot|apos);/gi,(_,hex,dec,n)=>{
if(hex||dec){const v=parseInt(hex||dec,hex?16:10);return v<=0x10ffff?String.fromCodePoint(v):'';}
return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[n.toLowerCase()];
});}
function zipText(bytes,kind){
let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50){end=i;break;}
if(end<0)throw Error('Invalid Office archive.');
let pos=bytes.readUInt32LE(end+16),count=bytes.readUInt16LE(end+10),expanded=0;const parts=[];
if(count>15000)throw Error('Too many archive entries.');
for(let i=0;i<count;i++){
if(pos+46>bytes.length||bytes.readUInt32LE(pos)!==0x02014b50)throw Error('Invalid archive directory.');
const method=bytes.readUInt16LE(pos+10),size=bytes.readUInt32LE(pos+20),unpacked=bytes.readUInt32LE(pos+24),n=bytes.readUInt16LE(pos+28),extra=bytes.readUInt16LE(pos+30),comment=bytes.readUInt16LE(pos+32),offset=bytes.readUInt32LE(pos+42);
const name=bytes.subarray(pos+46,pos+46+n).toString();pos+=46+n+extra+comment;
if(!(kind==='pptx'?/^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/.test(name):name==='word/document.xml'))continue;
expanded+=unpacked;if(expanded>64*1024*1024||offset+30>bytes.length)throw Error('Office document exceeds extraction limits.');
const start=offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28);
const compressed=bytes.subarray(start,start+size);
const data=method===0?compressed:method===8?inflateRawSync(compressed,{maxOutputLength:Math.max(1,unpacked)}):null;
if(!data)throw Error('Unsupported archive compression.');
const xml=data.toString(),texts=[...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>entities(m[1].replace(/<[^>]*>/g,'')));
parts.push({location:name,text:texts.join(' ')});
}
parts.sort((a,b)=>{const num=s=>Number(s.match(/(\d+)\.xml$/)?.[1]||0);return num(a.location)-num(b.location)||Number(a.location.includes('notesSlides'))-Number(b.location.includes('notesSlides'));});
return parts;
}
export async function extractBatch(bytes,filename,start=0,batch=50){
const ext=extname(filename).toLowerCase();let pages;
if(ext==='.pdf'){
const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs');
const doc=await pdf.getDocument({data:new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength),isEvalSupported:false,useSystemFonts:true}).promise;
try{
const end=Math.min(doc.numPages,start+batch),elements=[];
for(let i=start+1;i<=end;i++){const page=await doc.getPage(i),text=await page.getTextContent();elements.push({location:'Page '+i,text:text.items.map(x=>x.str||'').join(' ')});page.cleanup();}
return {elements,next:end<doc.numPages?end:null,total:doc.numPages};
}finally{await doc.destroy();}
}
if(ext==='.pptx'||ext==='.docx'){
pages=zipText(bytes,ext.slice(1)).map(p=>({...p,location:p.location.replace('ppt/slides/slide','Slide ').replace('ppt/notesSlides/notesSlide','Notes ').replace('.xml','')}));
}else{
const text=bytes.toString('utf8');pages=[];for(let i=0;i<text.length;i+=12000)pages.push({location:'Text section '+(pages.length+1),text:text.slice(i,i+12000)});
}
const end=Math.min(pages.length,start+batch);
return {elements:pages.slice(start,end),next:end<pages.length?end:null,total:pages.length};
}
