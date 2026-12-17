// Stable, location-preserving section IDs make retries safe.
export function planSections(elements,maxChars=12000){
const sections=[];let current=[],size=0;
function flush(){if(!current.length)return;sections.push({key:'section:'+sections.length,ordinal:sections.length,title:current[0].location+' – '+current.at(-1).location,elements:current});current=[];size=0;}
for(const item of elements){
const text=String(item.text||'').trim();if(!text)continue;
for(let offset=0;offset<text.length;offset+=maxChars){
const part=text.slice(offset,offset+maxChars);
if(size+part.length>maxChars)flush();
current.push({location:item.location,text:part});size+=part.length;
}
}
flush();return sections;
}
export function sectionQuestion(section,instruction=""){
return (instruction ? 'Student request: '+String(instruction).slice(0,2000)+'\n' : '')+'Teach this section in simple language. Preserve original page references. Include key terms, worked examples, common mistakes, practice questions and answers. Section '+(section.ordinal+1)+'.';
}
