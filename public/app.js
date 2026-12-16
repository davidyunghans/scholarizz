const $=id=>document.getElementById(id);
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
function draw(){
const board=$('canvas');board.replaceChildren();
if(!current){board.append(svg('text',{x:300,y:207,'text-anchor':'middle',fill:'#88829f','font-size':18},'Your tutor’s drawings appear here'));$('boardCount').textContent='Ready';return;}
const step=current.steps[index]||{}, drawing=step.drawing||{}, label=drawing.label||current.visual?.labels?.[index]||step.title||current.title;
const group=svg('g',{class:'drawin'});board.append(group);
group.append(svg('text',{x:30,y:35,fill:'#7868b5','font-size':13,'font-weight':700,'letter-spacing':2},'STEP '+(index+1)));
group.append(svg('text',{x:30,y:68,fill:'#30264d','font-size':22,'font-weight':700},String(step.title||'Solution').slice(0,45)));
const shapes=Array.isArray(drawing.shapes)?drawing.shapes.slice(0,12):[];
if(shapes.length){
for(const s of shapes){const clamp=(v,max)=>Math.max(0,Math.min(max,Number(v)||0));const x=clamp(s.x,550)+20,y=clamp(s.y,300)+85,w=clamp(s.width,560-x),h=clamp(s.height,395-y);const color=['#6651d4','#21876a','#d78b32','#c45274','#37314d'].includes(s.color)?s.color:'#6651d4';
if(s.type==='rect')group.append(svg('rect',{x,y,width:w,height:h,rx:5,fill:color+'20',stroke:color,'stroke-width':3}));
if(s.type==='circle')group.append(svg('circle',{cx:x,cy:y,r:Math.min(clamp(s.radius,70),x-5,595-x,y-80,410-y),fill:color+'20',stroke:color,'stroke-width':3}));
if(s.type==='line')group.append(svg('line',{x1:x,y1:y,x2:clamp(s.x2,560)+20,y2:clamp(s.y2,310)+85,stroke:color,'stroke-width':3,'stroke-linecap':'round'}));
if(s.type==='text')group.append(svg('text',{x,y,fill:color,'font-size':18,'font-weight':600},String(s.text||'').slice(0,45)));
}
}else{
const lines=wrap(label,32);const start=185-(lines.length-1)*14;
lines.forEach((line,i)=>group.append(svg('text',{x:300,y:start+i*32,'text-anchor':'middle',fill:'#5940bd','font-size':27,'font-weight':650},line)));
group.append(svg('path',{d:'M 90 235 Q 300 249 510 235',fill:'none',stroke:'#b6a6f1','stroke-width':3,'stroke-linecap':'round'}));
const note=wrap(step.text||'',48);note.forEach((line,i)=>group.append(svg('text',{x:300,y:285+i*22,'text-anchor':'middle',fill:'#554e6b','font-size':16},line)));
}
$('boardCount').textContent=(index+1)+' / '+current.steps.length;
$('boardNote').textContent=step.text||'';
$('prev').disabled=index===0;$('next').disabled=index>=current.steps.length-1;
}
function addMessage(role,text){$('messages').querySelector('.welcome')?.remove();const box=el('div','bubble '+role);if(role==='assistant')box.append(el('div','speaker','✦  SCHOLARIZZ TUTOR'));box.append(el('div','',text));$('messages').append(box);$('messages').scrollTop=$('messages').scrollHeight;return box;}
function halt(){epoch++;playing=false;window.speechSynthesis?.cancel();$('play').textContent='▶ Play lesson';}
function speak(text,done){if(!('speechSynthesis'in window)){done?.();return;}const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.95;u.onend=()=>done?.();u.onerror=()=>done?.();window.speechSynthesis.speak(u);}
function play(){if(!current)return;halt();playing=true;const token=epoch;$('play').textContent='Ⅱ Pause';
function advance(){if(!playing||token!==epoch)return;draw();const s=current.steps[index];const next=()=>{if(!playing||token!==epoch)return;if(index<current.steps.length-1){index++;advance();}else{playing=false;$('play').textContent='▶ Replay';}};speak(s.title+'. '+s.text,next);}
advance();}
$('play').onclick=()=>{if(playing){halt();return;}if(current&&index===current.steps.length-1)index=0;play();};
$('stop').onclick=halt;
$('prev').onclick=()=>{halt();if(current){index=Math.max(0,index-1);draw();}};
$('next').onclick=()=>{halt();if(current){index=Math.min(current.steps.length-1,index+1);draw();}};
$('question').addEventListener('focus',halt);
$('question').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('ask').requestSubmit();}});
function writeAnswer(data){
const box=addMessage('assistant',data.intro||data.title);
box.append(el('div','answerTitle',data.title));
const list=el('ol','answerSteps');
for(const step of data.steps){const li=el('li');li.append(el('strong','',step.title+' — '),document.createTextNode(step.text||''));list.append(li);}box.append(list);
if(data.answer)box.append(el('div','result','Answer: '+data.answer));
if(Array.isArray(data.sources))for(const s of data.sources){try{const u=new URL(s.url);if(!['https:','http:'].includes(u.protocol))continue;const a=el('a','',s.title||u.hostname);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';const line=el('div');line.append(a);box.append(line);}catch{}}
const guide=el('button','guideBtn','✎ Open visual guide');guide.type='button';guide.onclick=()=>{if(activeGuide===guide){halt();parkBoard();return;}mountBoard(data,guide);};box.append(guide);
mountBoard(data,guide);
if(localStorage.getItem('autoAudio')!=='off')play();
return box;
}
async function ask(q){
q=q.trim();if(!q)return;halt();request?.abort();const controller=new AbortController();request=controller;
addMessage('user',q);$('question').value='';$('message').textContent='Tutor is writing your answer…';
try{
const r=await fetch('/api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({question:q,provider,history:history.slice(-6)})});
let data;try{data=await r.json();}catch{throw Error('Tutor service is unavailable. Please try again.');}
if(!r.ok)throw Error(data.error||'Tutor request failed.');
if(!Array.isArray(data.steps)||!data.steps.length)throw Error('The tutor returned an incomplete lesson. Try again.');
if(controller.signal.aborted)return;
history.push({question:q,title:data.title,answer:data.answer,lesson:data});
$('message').textContent='';writeAnswer(data);
}catch(e){if(e.name!=='AbortError'){$('message').textContent=e.message;addMessage('assistant','I couldn’t prepare that lesson. Please try again.');}}
finally{if(request===controller)request=null;}
}
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value);};
function bindSuggestions(){for(const q of ['Solve 2x + 3 = 11','Explain the water cycle','How do I find the area of a triangle?']){const b=el('button','suggestion',q);b.onclick=()=>ask(q);$('suggestions').append(b);}}
bindSuggestions();
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
$('mic').onclick=()=>{halt();if(!SpeechRecognition){$('message').textContent='Voice input is unavailable in this browser. Type your question instead.';return;}if(recognition){recognition.stop();return;}recognition=new SpeechRecognition();recognition.lang='en-US';recognition.onresult=e=>{$('question').value=e.results[0][0].transcript;};recognition.onend=()=>{recognition=null;$('mic').textContent='♩ Speak';};recognition.onerror=e=>{$('message').textContent='Microphone: '+e.error;};try{recognition.start();$('mic').textContent='■ Stop';}catch{recognition=null;}};
function dialog(title){$('dialogBody').replaceChildren(el('h3','',title));$('dialog').showModal();}
$('close').onclick=()=>$('dialog').close();
async function settings(){dialog('Tutor settings');const body=$('dialogBody');body.append(el('p','','Choose your AI provider.'));const select=el('select');for(const [v,t] of [['gpt','OpenAI GPT'],['claude','Anthropic Claude']]){const o=el('option','',t);o.value=v;select.append(o);}select.value=provider;select.onchange=()=>{provider=select.value;localStorage.setItem('provider',provider);updateTag();};body.append(select);try{const s=await(await fetch('/api/status')).json();body.append(el('p','','OpenAI: '+(s.gpt?'configured':'key needed')+' · Claude: '+(s.claude?'configured':'key needed')));}catch{}}
function updateTag(){$('modeltag').textContent=provider==='claude'?'Claude Tutor':'GPT Tutor';}
$('settings').onclick=settings;$('mobileSettings').onclick=settings;updateTag();
$('historyBtn').onclick=()=>{dialog('Lesson history');if(!history.length)$('dialogBody').append(el('p','','Your lessons will appear here during this session.'));history.forEach(h=>{const b=el('button','soft historyitem',h.title);b.onclick=()=>{halt();addMessage('user',h.question);writeAnswer(h.lesson);$('dialog').close();};$('dialogBody').append(b);});};
$('studio').onclick=()=>{halt();request?.abort();parkBoard();current=null;index=0;$('messages').replaceChildren(welcome.cloneNode(true));bindSuggestions();$('question').value='';$('message').textContent='';$('question').focus();};
$('autoSpeak').checked=localStorage.getItem('autoAudio')!=='off';$('autoSpeak').onchange=()=>{localStorage.setItem('autoAudio',$('autoSpeak').checked?'on':'off');if(!$('autoSpeak').checked)halt();};draw();$('prev').disabled=$('next').disabled=true;

