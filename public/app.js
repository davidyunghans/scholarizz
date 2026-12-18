const $=id=>document.getElementById(id);
let playbackTimer;
let provider=localStorage.getItem('provider')||'gpt',history=[],current=null,index=0,playing=false,epoch=0,request=null,recognition;
const holding=document.createElement('div');holding.hidden=true;holding.append($('boardTemplate').content.cloneNode(true));document.body.append(holding);
const boardPane=holding.querySelector('.boardPane');let activeGuide=null;
const welcome=$('messages').firstElementChild.cloneNode(true);
function parkBoard(){if(activeGuide){activeGuide.textContent='✎ Open visual guide';activeGuide=null;}holding.append(boardPane);}
function mountBoard(lesson,button){halt();parkBoard();current=lesson;index=0;button.after(boardPane);activeGuide=button;button.textContent='✎ Visual guide';draw();}
const ns='http://www.w3.org/2000/svg';
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function svg(tag,attrs={},text){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!=null)e.textContent=text;return e;}
function wrap(text,max=33){const lines=[];let line='';for(const word of String(text).split(/\s+/)){if(line&&(line+' '+word).length>max){lines.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)lines.push(line);return lines.slice(0,7);}
function draw(animate=false){
const board=$('canvas');board.replaceChildren(svg('rect',{x:0,y:0,width:600,height:420,fill:'#0d1110'}));
if(!current){board.append(svg('text',{x:300,y:207,'text-anchor':'middle',fill:'#88829f','font-size':18},'Your tutor’s drawings appear here'));$('boardCount').textContent='Ready';return;}
const step=current.steps[index]||{}, drawing=step.drawing||{}, label=drawing.label||current.visual?.labels?.[index]||step.title||current.title;
const group=svg('g',{class:'drawin'});board.append(group);
group.append(svg('text',{x:30,y:35,fill:'#a9c66c','font-size':13,'font-weight':700,'letter-spacing':2},'STEP '+(index+1)));
group.append(svg('text',{x:30,y:68,fill:'#f0f1df','font-size':22,'font-weight':700},String(step.title||'Solution').slice(0,45)));
const shapes=Array.isArray(drawing.shapes)?drawing.shapes.slice(0,12):[];
if(shapes.length){
for(const s of shapes){const clamp=(v,max)=>Math.max(0,Math.min(max,Number(v)||0));const x=clamp(s.x,550)+20,y=clamp(s.y,300)+85,w=clamp(s.width,560-x),h=clamp(s.height,395-y);const palette={'#6651d4':'#d5ed79','#21876a':'#67d6b1','#d78b32':'#ffc46b','#c45274':'#ff92ae','#37314d':'#e1e5d7'};const color=palette[s.color]||'#d5ed79';
if(s.type==='rect')group.append(svg('rect',{x,y,width:w,height:h,rx:5,fill:color+'20',stroke:color,'stroke-width':3}));
if(s.type==='circle')group.append(svg('circle',{cx:x,cy:y,r:Math.min(clamp(s.radius,70),x-5,595-x,y-80,410-y),fill:color+'20',stroke:color,'stroke-width':3}));
if(s.type==='line')group.append(svg('line',{x1:x,y1:y,x2:clamp(s.x2,560)+20,y2:clamp(s.y2,310)+85,stroke:color,'stroke-width':3,'stroke-linecap':'round'}));
if(s.type==='text')group.append(svg('text',{x,y,fill:color,'font-size':18,'font-weight':600},String(s.text||'').slice(0,45)));
}
}else{
const lines=wrap(label,32);const start=185-(lines.length-1)*14;
lines.forEach((line,i)=>group.append(svg('text',{x:300,y:start+i*32,'text-anchor':'middle',fill:'#d5ed79','font-size':27,'font-weight':650},line)));
group.append(svg('path',{d:'M 90 235 Q 300 249 510 235',fill:'none',stroke:'#9bbd5d','stroke-width':3,'stroke-linecap':'round'}));
const note=wrap(step.text||'',48);note.forEach((line,i)=>group.append(svg('text',{x:300,y:285+i*22,'text-anchor':'middle',fill:'#c8cbbd','font-size':16},line)));
}
if(animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
const items=[...group.children];const duration=Math.max(1400,Math.min(6500,(step.text||'').split(/\s+/).length*330));
items.forEach((node,i)=>{
const delay=Math.round(i*duration/Math.max(1,items.length));
if(typeof node.getTotalLength==='function'&&node.getAttribute('stroke')){
try{const length=node.getTotalLength();node.style.strokeDasharray=String(length);node.animate([{strokeDashoffset:length,opacity:.25},{strokeDashoffset:0,opacity:1}],{duration:Math.max(450,duration/items.length*1.8),delay,fill:'both',easing:'ease-out'});}catch{}
}else if(node.animate){node.animate([{opacity:0},{opacity:1}],{duration:350,delay,fill:'both'});}
});
}
$('boardCount').textContent=(index+1)+' / '+current.steps.length;
$('boardNote').textContent=step.text||'';
$('prev').disabled=index===0;$('next').disabled=index>=current.steps.length-1;
}
function addMessage(role,text){$('messages').querySelector('.welcome')?.remove();const box=el('div','bubble '+role);if(role==='assistant')box.append(el('div','speaker','✦  SCHOLARIZZ TUTOR'));box.append(el('div','',text));$('messages').append(box);box.scrollIntoView({block:'start',behavior:'smooth'});return box;}
function halt(){epoch++;clearTimeout(playbackTimer);cancelVideo();playing=false;window.speechSynthesis?.cancel();$('play').textContent='▶ Play lesson';}
// Voice lists may populate asynchronously, especially in Safari.
let narrationVoices=[];
function refreshNarrationVoices(){narrationVoices=window.speechSynthesis?.getVoices()||[];}
refreshNarrationVoices();
window.speechSynthesis?.addEventListener('voiceschanged',refreshNarrationVoices);
function australianVoice(){
 const australian=narrationVoices.filter(v=>/^en[-_]AU$/i.test(v.lang));
 const female=/\b(karen|matilda|catherine|hayley|nicole|samantha|susan|jane|jennifer|female|woman|zira)\b/i;
 const male=/\b(daniel|lee|james|david|gordon|oliver|mark|male|man)\b/i;
 return australian.find(v=>female.test(v.name))||australian.find(v=>/google.*australian/i.test(v.name))||australian.find(v=>!male.test(v.name))||null;
}
function speak(text,done){
if(!('speechSynthesis'in window)||!$('autoSpeak').checked){playbackTimer=setTimeout(done,Math.max(2000,text.split(/\s+/).length*340));return;}
const u=new SpeechSynthesisUtterance(text);u.lang='en-AU';const voice=australianVoice();if(voice)u.voice=voice;u.rate=.95;
u.onend=()=>done();u.onerror=()=>{if(playing){playing=false;$('play').textContent='▶ Play lesson';}};
window.speechSynthesis.speak(u);
}
function play(){if(!current)return;halt();playing=true;const token=epoch;$('play').textContent='Ⅱ Pause';
function advance(){if(!playing||token!==epoch)return;draw(true);const s=current.steps[index];const next=()=>{if(!playing||token!==epoch)return;if(index<current.steps.length-1){index++;advance();}else{playing=false;$('play').textContent='▶ Replay';}};speak(s.title+'. '+s.text,next);}
advance();}
$('play').onclick=()=>{if(playing){halt();return;}if(current&&index===current.steps.length-1)index=0;play();};
$('stop').onclick=halt;
$('prev').onclick=()=>{halt();if(current){index=Math.max(0,index-1);draw();}};
$('next').onclick=()=>{halt();if(current){index=Math.min(current.steps.length-1,index+1);draw();}};
$('question').addEventListener('focus',halt);
$('question').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('ask').requestSubmit();}});
function writeAnswer(data){
const box=addMessage('assistant','');
box.lastElementChild.remove();
box.append(el('h2','answerTitle',data.title||'Study lesson'));
if(data.intro)box.append(el('p','lessonIntro',data.intro));
if(data.comparison){
const c=data.comparison,names=(c.providers||[]).map(p=>p==='claude'?'Claude':'GPT');
const summary=c.extractive?'Notes from available material · AI synthesis unavailable.':c.local?'Calculated locally.':names.length===2?(c.synthesized?'GPT and Claude drafts compared.':'GPT and Claude drafts collected.'):names.length?'Tutor: '+names[0]+'.':'';
if(summary)box.append(el('div','providerNotice',summary));
}
const sections=el('div','lessonSections');
(data.steps||[]).forEach((step,i)=>{
const section=el('section','lessonSection'),content=el('div');
section.append(el('span','stepBadge',i+1));content.append(el('h3','',step.title||'Step '+(i+1)),el('p','',step.text||''));section.append(content);sections.append(section);
});box.append(sections);
if(data.answer)box.append(el('div','result','Answer · '+data.answer));
const guide=el('button','guideBtn','✎ Visual lesson');guide.type='button';guide.onclick=()=>{if(activeGuide!==guide)mountBoard(data,guide);boardPane.scrollIntoView({block:'center',behavior:'smooth'});play();};box.append(guide);
mountBoard(data,guide);
if(localStorage.getItem('autoAudio')!=='off')play();
renderPractice(box,data);
renderResources(box,data);
return box;
}
function normalizeAnswer(value){return String(value).trim().toLowerCase().replace(/[−–]/g,'-').replace(/^x\s*=\s*/,'').replace(/\s+/g,'').replace(/[.!]$/,'');}
function renderPractice(box,data){
const questions=Array.isArray(data.practice)?data.practice.filter(q=>q&&q.question&&Array.isArray(q.answers)&&q.answers.length).slice(0,5):[];
if(!questions.length)return;
const panel=el('section','practice');panel.append(el('h3','','Check your understanding'),el('p','','Try a question and use the feedback to learn.'));
questions.forEach((q,i)=>{
const item=el('div','practiceItem'),label=el('label','',String(i+1)+'. '+q.question),input=el('input');input.type='text';input.placeholder='Your answer';input.setAttribute('aria-label',q.question);label.append(input);
const actions=el('div','practiceActions'),check=el('button','primary','Check answer'),hint=el('button','soft','Hint'),reveal=el('button','soft','Show answer'),feedback=el('div','practiceFeedback');feedback.setAttribute('role','status');
for(const b of [check,hint,reveal])b.type='button';
function verify(){const v=normalizeAnswer(input.value);if(!v){feedback.textContent='Enter an answer first.';return;}const correct=q.answers.some(a=>normalizeAnswer(a)===v);feedback.textContent=correct?'Correct! '+(q.explanation||''): 'Not quite. Try again'+(q.hint?' or use the hint.':'.');}
check.onclick=verify;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();verify();}};hint.onclick=()=>{feedback.textContent=q.hint||'Review the steps above and try again.';};reveal.onclick=()=>{feedback.textContent='Answer: '+q.answers[0]+'. '+(q.explanation||'');};
actions.append(check,hint,reveal);item.append(label,actions,feedback);panel.append(item);
});box.append(panel);
}
function renderResources(box,data){
const panel=el('details','lessonResources'),links=[...(data.sources||[]),...(data.comparison?.studyLinks||[])];
if(!links.length)return;panel.append(el('summary','','Sources and further learning'));
for(const s of links){try{const u=new URL(s.url);if(!['https:','http:'].includes(u.protocol))continue;const p=el('p'),a=el('a','',s.title||u.hostname);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';p.append(a);panel.append(p);}catch{}}
box.append(panel);
}
async function queueAttachments(question){
try{await ensureWorkspace();}catch(e){$('message').textContent=e.message;return;}
halt();request?.abort();
const selected=attachments.slice(),status=$('message'),submit=$('ask').querySelector('[type=submit]');submit.disabled=true;
try{
const ids=[];
for(const a of selected){const id=await uploadCourse(a.file,question,s=>status.textContent=a.name+' · '+s);ids.push({id,name:a.name});}
addMessage('user',question+'\n▤ '+selected.map(a=>a.name).join(', '));$('question').value='';attachments=[];showAttachments();status.textContent='';
const box=addMessage('assistant','Your materials are queued for a researched study guide.');
const area=el('div','resources');box.append(area);
for(const item of ids){
const row=el('div','researchTopic'),label=el('p','',item.name+' · Queued');row.append(label);
const link=el('a','','Open course library ↗');link.href='/courses.html?course='+encodeURIComponent(item.id);row.append(link);area.append(row);
watchCourse(item.id,label,row);
}
}catch(e){status.textContent=e.message;}finally{submit.disabled=false;}
}
async function watchCourse(id,label,row){
try{
const advance=await authorizedFetch('/api/course?action=advance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id})});
if(!advance.ok)throw Error('Worker could not advance.');
const r=await authorizedFetch('/api/course?action=detail&id='+encodeURIComponent(id)),j=await r.json();if(!r.ok)return;
label.textContent=j.course.title+' · '+j.course.state+' · '+j.metrics.completed+'/'+j.metrics.total+' jobs';
if(j.course.state==='complete'||j.course.state==='failed'||j.course.state==='cancelled'){
const first=j.jobs.find(x=>x.stage==='lesson'&&x.output?.lesson);
if(first){const b=el('button','soft','Open first visual lesson');b.onclick=()=>writeAnswer(first.output.lesson);row.append(b);}return;
}
if(row.isConnected)setTimeout(()=>watchCourse(id,label,row),15000);
}catch(e){if(row.isConnected){label.textContent='Processing paused: '+e.message;const retry=el('button','soft','Retry processing');retry.onclick=()=>{retry.remove();watchCourse(id,label,row);};row.append(retry);}}
}
async function ask(q){
if(loadingFiles)return;q=q.trim();if(!q&&!attachments.length)return;if(!q)q='Break down this course material into an easy study guide, with key concepts, worked examples, practice questions and learning resources.';
if(attachments.length)return queueAttachments(q);
halt();request?.abort();const controller=new AbortController();request=controller;
addMessage('user',q+(attachments.length?'\n▤ '+attachments.map(a=>a.name).join(', '):''));$('question').value='';$('message').textContent='Tutor is researching and building your lesson…';
try{
const r=await authorizedFetch('/api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({question:q,provider,files:attachments.map(a=>({name:a.name,pdf:a.pdf,text:a.sections?(a.sections[a.section]||'')+(a.sections.length>1?'\n[Section '+(a.section+1)+' of '+a.sections.length+']':''):undefined})),history:history.slice(-6).map(h=>({question:h.question,title:h.title,answer:h.answer,steps:h.lesson?.steps?.map(s=>({title:s.title,text:String(s.text||'').slice(0,500)})).slice(0,8)}))})});
let data;try{data=await r.json();}catch{throw Error('Tutor service is unavailable. Please try again.');}
if(!r.ok){const error=Error(data.error||'Tutor request failed.');error.status=r.status;throw error;}
if(!Array.isArray(data.steps)||!data.steps.length)throw Error('The tutor returned an incomplete lesson. Try again.');
if(controller.signal.aborted)return;
history.push({question:q,title:data.title,answer:data.answer,lesson:data});
$('message').textContent='';writeAnswer(data);
}catch(e){if(e.name!=='AbortError'){
if(!$('question').value)$('question').value=q;
if(e.status===402||/credits|insufficient.quota|billing/i.test(e.message)){
$('message').textContent='';const box=addMessage('assistant',e.message+' Check provider billing, then retry.');
const link=el('a','billingLink','Open provider billing ↗');link.href=/Claude/i.test(e.message)?'https://console.anthropic.com/settings/billing':'https://platform.openai.com/settings/organization/billing/';link.target='_blank';link.rel='noopener noreferrer';box.append(link);
}else{$('message').textContent=e.message;addMessage('assistant','I couldn’t prepare that lesson. Your question is ready to retry.');}
}}
finally{if(request===controller)request=null;}
}
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value);};
function bindSuggestions(){for(const q of ['Solve 2x + 3 = 11','Explain the water cycle','How do I find the area of a triangle?']){const b=el('button','suggestion',q);b.onclick=()=>ask(q);$('suggestions').append(b);}}
bindSuggestions();
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
$('mic').onclick=()=>{halt();if(!SpeechRecognition){$('message').textContent='Voice input is unavailable in this browser. Type your question instead.';return;}if(recognition){recognition.stop();return;}recognition=new SpeechRecognition();recognition.lang='en-US';recognition.onresult=e=>{$('question').value=e.results[0][0].transcript;};recognition.onend=()=>{recognition=null;$('mic').textContent='♩ Speak';};recognition.onerror=e=>{$('message').textContent='Microphone: '+e.error;};try{recognition.start();$('mic').textContent='■ Stop';}catch{recognition=null;}};
function dialog(title){$('dialogBody').replaceChildren(el('h3','',title));$('dialog').showModal();}
$('close').onclick=()=>$('dialog').close();
async function settings(){dialog('Tutor settings');const body=$('dialogBody');body.append(el('p','','Choose your preferred AI provider. Scholarizz automatically tries the other configured provider if the preferred one fails.'));const select=el('select');for(const [v,t] of [['gpt','OpenAI GPT'],['claude','Anthropic Claude']]){const o=el('option','',t);o.value=v;select.append(o);}select.value=provider;select.onchange=()=>{provider=select.value;localStorage.setItem('provider',provider);updateTag();};body.append(select);try{const s=await(await fetch('/api/status')).json();body.append(el('p','','OpenAI: '+(s.gpt?'configured':'key needed')+' · Claude: '+(s.claude?'configured':'key needed')));}catch{}}
function updateTag(){$('modeltag').textContent=provider==='claude'?'Claude Tutor':'GPT Tutor';}
$('settings').onclick=settings;$('mobileSettings').onclick=settings;updateTag();
$('historyBtn').onclick=()=>{dialog('Lesson history');if(!history.length)$('dialogBody').append(el('p','','Your lessons will appear here during this session.'));history.forEach(h=>{const b=el('button','soft historyitem',h.title);b.onclick=()=>{halt();addMessage('user',h.question);writeAnswer(h.lesson);$('dialog').close();};$('dialogBody').append(b);});};
$('studio').onclick=()=>{halt();request?.abort();attachments=[];showAttachments();parkBoard();current=null;index=0;$('messages').replaceChildren(welcome.cloneNode(true));bindSuggestions();$('question').value='';$('message').textContent='';$('question').focus();};
$('autoSpeak').checked=localStorage.getItem('autoAudio')!=='off';$('autoSpeak').onchange=()=>{localStorage.setItem('autoAudio',$('autoSpeak').checked?'on':'off');if(!$('autoSpeak').checked)halt();};draw();$('prev').disabled=$('next').disabled=true;


// Render the board into a narrated, downloadable lesson video.
let videoJob=null,videoUrl=null;
function cancelVideo(){if(videoJob){videoJob.abort();videoJob=null;}}
function svgImage(){
const xml=new XMLSerializer().serializeToString($('canvas'));
return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Could not render the board.'));image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);});
}
$('cancelVideo').onclick=cancelVideo;
$('makeVideo').onclick=async()=>{
if(!current||videoJob)return;
if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){$('videoStatus').textContent='Video export is unavailable in this browser. Try Chrome.';return;}
halt();const lesson=current,controller=new AbortController();videoJob=controller;
const signal=controller.signal;const originalIndex=index;
$('makeVideo').disabled=true;$('cancelVideo').hidden=false;
$('videoStatus').textContent='Preparing narrated audio…';
let context,stream,recorder,source,frame,output;
try{
context=new AudioContext();await context.resume();
const destination=context.createMediaStreamDestination();
const audio=[];
for(const step of lesson.steps){
const r=await authorizedFetch('/api/narration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:step.title+'. '+step.text}),signal});
if(!r.ok){let msg;try{msg=(await r.json()).error;}catch{}throw Error(msg||'Narration service unavailable.');}
audio.push(await context.decodeAudioData(await r.arrayBuffer()));
}
if(signal.aborted)throw Error('Cancelled');
const images=[];
for(let i=0;i<lesson.steps.length;i++){index=i;draw();images.push(await svgImage());}
const canvas=document.createElement('canvas');canvas.width=960;canvas.height=760;const ctx=canvas.getContext('2d');
stream=canvas.captureStream(30);for(const track of destination.stream.getAudioTracks())stream.addTrack(track);
const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
if(!mime)throw Error('This browser cannot record lesson videos.');
recorder=new MediaRecorder(stream,{mimeType:mime});const chunks=[];
recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
const finished=new Promise(resolve=>{recorder.onstop=()=>resolve(new Blob(chunks,{type:mime.split(';')[0]}));});
const duration=audio.reduce((sum,a)=>sum+a.duration+.35,0);
const starts=[];let elapsed=0;for(const a of audio){starts.push(elapsed);elapsed+=a.duration+.35;}
function paint(){
const t=Math.min(duration,Math.max(0,context.currentTime-startTime));
let scene=starts.length-1;while(scene>0&&t<starts[scene])scene--;
const local=t-starts[scene],progress=Math.min(1,local/Math.min(2.5,audio[scene].duration*.65));
ctx.fillStyle='#0d1110';ctx.fillRect(0,0,960,760);
ctx.save();ctx.beginPath();ctx.rect(0,0,960*progress,672);ctx.clip();ctx.drawImage(images[scene],0,0,960,672);ctx.restore();
if(progress<1){ctx.fillStyle='#d5ed79';ctx.beginPath();ctx.arc(Math.max(8,960*progress-8),110+progress*410,7,0,Math.PI*2);ctx.fill();}
ctx.fillStyle='#191f19';ctx.fillRect(0,672,960,88);ctx.fillStyle='#e5ebd6';ctx.font='20px sans-serif';
const caption=lesson.steps[scene].title;ctx.fillText('Scholarizz  •  '+caption.slice(0,65),24,705);
ctx.fillStyle='#d5ed79';ctx.fillRect(0,748,960*(t/duration),12);
frame=requestAnimationFrame(paint);
}
source=context.createBufferSource();
const combined=context.createBuffer(1,Math.ceil(duration*context.sampleRate),context.sampleRate);
for(let i=0;i<audio.length;i++){const a=audio[i],channel=a.getChannelData(0);const offset=Math.floor(starts[i]*context.sampleRate);combined.copyToChannel(channel,0,offset);}
source.buffer=combined;source.connect(destination);
const startTime=context.currentTime;
paint();recorder.start();source.start();
$('videoStatus').textContent='Rendering narrated video in real time…';
await new Promise((resolve,reject)=>{source.onended=resolve;signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true});});
cancelAnimationFrame(frame);recorder.stop();output=await finished;
if(signal.aborted)throw Error('Cancelled');
if(videoUrl)URL.revokeObjectURL(videoUrl);videoUrl=URL.createObjectURL(output);
const video=$('lessonVideo');video.src=videoUrl;video.hidden=false;
const link=$('downloadVideo');link.href=videoUrl;link.download='scholarizz-lesson.'+(mime.includes('mp4')?'mp4':'webm');link.hidden=false;
$('videoStatus').textContent='Narrated lesson video is ready.';
}catch(e){$('videoStatus').textContent=signal.aborted?'Video generation cancelled.':e.message;}
finally{
if(frame)cancelAnimationFrame(frame);
try{source?.stop();}catch{}
if(recorder?.state==='recording')recorder.stop();
stream?.getTracks().forEach(t=>t.stop());if(context&&context.state!=='closed')await context.close();
if(current===lesson){index=originalIndex;draw();}
if(videoJob===controller)videoJob=null;
$('makeVideo').disabled=false;$('cancelVideo').hidden=true;
}
};

// Keep the surface responsive without moving the conversation.
const chatSurface=document.querySelector('.chat');
if(matchMedia('(pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
let pending=0,point;
chatSurface.addEventListener('pointermove',e=>{point=[e.clientX,e.clientY];if(pending)return;pending=requestAnimationFrame(()=>{const r=chatSurface.getBoundingClientRect();chatSurface.style.setProperty('--glow-x',(point[0]-r.left)+'px');chatSurface.style.setProperty('--glow-y',(point[1]-r.top)+'px');pending=0;});});
}
$('question').addEventListener('input',()=>{const q=$('question');q.style.height='auto';q.style.height=Math.min(160,q.scrollHeight)+'px';});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open)halt();});

try{
const saved=sessionStorage.getItem('sz_open_lesson');
if(saved){sessionStorage.removeItem('sz_open_lesson');const lesson=JSON.parse(saved);if(Array.isArray(lesson.steps)&&lesson.steps.length)writeAnswer(lesson);}
}catch{}

try{
const hash=new URLSearchParams(location.hash.slice(1));
if(hash.has('access_token')){
saveSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_at:Number(hash.get('expires_at'))||Math.floor(Date.now()/1000)+Number(hash.get('expires_in')||3600)});
window.history.replaceState(null,'',location.pathname);
}
const pending=sessionStorage.getItem('sz_pending_question');
if(pending){$('question').value=pending;sessionStorage.removeItem('sz_pending_question');}
}catch{}
