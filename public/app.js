const $=id=>document.getElementById(id);
const sample={title:'Understanding linear equations',intro:'Solve 2x + 3 = 11 by isolating x.',steps:[{title:'Remove the constant',text:'Subtract 3 from both sides to get 2x = 8.'},{title:'Isolate the variable',text:'Divide both sides by 2 to get x = 4.'},{title:'Check your answer',text:'Substitute 4 for x. 2(4) + 3 = 11, so it works.'}],answer:'x = 4',visual:{type:'equation',labels:['2x + 3 = 11','2x = 8','x = 4']},caption:'Keep both sides balanced by performing the same operation on each side.'};
let current=sample,history=[],provider=localStorage.getItem('provider')||'gpt',recognition;
function element(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
function render(l){
current=l;$('lessonTitle').textContent=l.title;$('diagram').replaceChildren();$('stepList').replaceChildren();
const labels=Array.isArray(l.visual?.labels)?l.visual.labels:[];
labels.slice(0,5).forEach((s,i)=>{if(i)$('diagram').append(element('div','arrowdown','↓'));$('diagram').append(element('div',l.visual?.type==='equation'?'equation '+(i===0?'eqhi':'eqnum'):'concept',String(s)));});
if(!labels.length)$('diagram').append(element('div','concept',l.title));
$('caption').textContent=l.caption||l.intro||'Follow each step to build your understanding.';
(l.steps||[]).forEach((s,i)=>{const row=element('div','step'),body=element('div');body.append(element('b','',s.title),element('p','',s.text));row.append(element('span','num',i+1),body);$('stepList').append(row);});
if(l.answer){const row=element('div','step'),body=element('div');body.append(element('b','','Answer'),element('p','',l.answer));row.append(element('span','num','✓'),body);$('stepList').append(row);}
if(Array.isArray(l.sources))for(const s of l.sources){try{const u=new URL(s.url);if(!['https:','http:'].includes(u.protocol))continue;const a=element('a','',s.title||u.hostname);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';$('stepList').append(a,document.createElement('br'));}catch{}}
}
function stop(){window.speechSynthesis?.cancel();$('stop').hidden=true;}
$('stop').onclick=stop;
$('read').onclick=()=>{if(!('speechSynthesis'in window)){$('message').textContent='Speech playback is unavailable in this browser.';return;}stop();const u=new SpeechSynthesisUtterance([current.title,current.intro,...current.steps.map(s=>s.title+'. '+s.text),current.answer].filter(Boolean).join('. '));u.onend=u.onerror=()=>{$('stop').hidden=true;};$('stop').hidden=false;window.speechSynthesis.speak(u);};
$('interrupt').onclick=()=>{stop();$('question').placeholder='Ask a follow-up about this lesson…';$('question').focus();$('question').scrollIntoView({behavior:'smooth',block:'center'});};
$('ask').onsubmit=async e=>{e.preventDefault();stop();const q=$('question').value.trim();if(!q)return;const btn=e.currentTarget.querySelector('[type=submit]');btn.disabled=true;$('message').textContent='Preparing your lesson…';
try{
let lesson;
if(/^(solve\s*)?2\s*x\s*\+\s*3\s*=\s*11[?. ]*$/i.test(q))lesson=sample;
else{const r=await fetch('/api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,provider,history})});const data=await r.json();if(!r.ok)throw Error(data.error);lesson=data;}
history.push({question:q,title:lesson.title,answer:lesson.answer,lesson});render(lesson);$('message').textContent='Lesson ready. Select Listen for spoken guidance.';$('question').value='';
}catch(err){$('message').textContent=err.message;}finally{btn.disabled=false;}
};
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
$('mic').onclick=()=>{stop();if(!SpeechRecognition){$('message').textContent='Voice input is unavailable here. Try Chrome or type your question.';return;}if(recognition){recognition.stop();return;}recognition=new SpeechRecognition();recognition.lang='en-US';recognition.onresult=e=>{$('question').value=e.results[0][0].transcript;};recognition.onend=()=>{recognition=null;$('mic').textContent='♩   Speak question';};recognition.onerror=e=>{$('message').textContent='Microphone: '+e.error;};try{recognition.start();$('mic').textContent='■   Stop recording';}catch{recognition=null;}};
function dialog(title){$('dialogBody').replaceChildren(element('h3','',title));$('dialog').showModal();}
$('close').onclick=()=>$('dialog').close();
$('settings').onclick=async()=>{dialog('Tutor settings');const body=$('dialogBody');body.append(element('p','','Choose your AI provider. API keys are configured on the server.'));const select=element('select');for(const [v,t] of [['gpt','OpenAI GPT'],['claude','Anthropic Claude']]){const o=element('option','',t);o.value=v;select.append(o);}select.value=provider;select.onchange=()=>{provider=select.value;localStorage.setItem('provider',provider);};body.append(select);try{const s=await(await fetch('/api/status')).json();body.append(element('p','', 'OpenAI: '+(s.gpt?'connected':'key needed')+' · Claude: '+(s.claude?'connected':'key needed')));}catch{}};
$('historyBtn').onclick=()=>{dialog('Lesson history');if(!history.length)$('dialogBody').append(element('p','','Your completed lessons will appear here during this session.'));history.forEach(h=>{const b=element('button','soft historyitem',h.title);b.onclick=()=>{stop();render(h.lesson);$('dialog').close();};$('dialogBody').append(b);});};
$('studio').onclick=()=>{$('question').focus();window.scrollTo({top:0,behavior:'smooth'});};
render(sample);
