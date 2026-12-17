const byId=id=>document.getElementById(id);
let activeCourse=null,advanceBusy=false;
function node(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;}
function status(s){byId('libraryStatus').textContent=s;}
async function api(action,body){
const r=await authorizedFetch('/api/course?action='+action,{method:body?'POST':'GET',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
const j=await r.json();if(!r.ok)throw Error(j.error||'Course request failed.');return j;
}
async function detail(id){
activeCourse=id;try{
const r=await authorizedFetch('/api/course?action=detail&id='+encodeURIComponent(id)),data=await r.json();if(!r.ok)throw Error(data.error);
if(['complete','failed','cancelled','paused','uploading'].includes(data.course.state))activeCourse=null;
const area=byId('courseDetail');area.replaceChildren(node('h2',data.course.title),node('p','Status · '+data.course.state+' · '+data.metrics.completed+' / '+data.metrics.total+' jobs complete'));
for(const action of ['pause','resume','cancel']){
if(action==='pause'&&!['queued','running'].includes(data.course.state)||action==='resume'&&!['paused','failed'].includes(data.course.state)||action==='cancel'&&['complete','cancelled'].includes(data.course.state))continue;
const b=node('button',action);b.className='soft';b.onclick=async()=>{try{await api('control',{id,action});await detail(id);await list();}catch(e){status(e.message);}};area.append(b);
}
const del=node('button','Delete course');del.className='soft';del.onclick=async()=>{if(!confirm('Permanently delete this course and its stored file?'))return;try{await api('delete',{id});area.replaceChildren();await list();}catch(e){status(e.message);}};area.append(del);
for(const j of data.jobs.filter(j=>j.stage==='lesson').sort((a,b)=>Number(a.job_key.split(':')[1])-Number(b.job_key.split(':')[1]))){
const row=node('details');row.append(node('summary',j.job_key+' · '+j.state));
if(j.error)row.append(node('p',j.error));
if(j.output?.lesson){
row.append(node('h3',j.output.lesson.title),node('p',j.output.lesson.intro));
const open=node('button','Open visual tutor');open.className='primary';open.onclick=()=>{try{sessionStorage.setItem('sz_open_lesson',JSON.stringify(j.output.lesson));location.href='/';}catch{status('Unable to open this lesson in the tutor.');}};row.append(open);
for(const s of j.output.lesson.steps)row.append(node('h4',s.title),node('p',s.text));
const p=data.progress.find(p=>p.section_key===j.job_key);
if(p)row.append(node('p','Review suggestion · '+p.review.reason));
for(const correct of [true,false]){const b=node('button',correct?'I understood':'Review needed');b.className='soft';b.onclick=async()=>{try{await api('practice',{id,section:j.job_key,correct});await detail(id);}catch(e){status(e.message);}};row.append(b);}
}
area.append(row);
}
}catch(e){status(e.message);}
}
async function list(){
try{
const {courses}=await api('list'),area=byId('courseList');area.replaceChildren(node('h2','Your courses'));
for(const c of courses){const b=node('button',c.title+' · '+c.state);b.className='courseItem';b.onclick=()=>detail(c.id);area.append(b);}
}catch(e){status(e.message);}
}
async function init(){
const hash=new URLSearchParams(location.hash.slice(1));
if(hash.has('access_token')){
saveSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_at:Number(hash.get('expires_at'))||Math.floor(Date.now()/1000)+Number(hash.get('expires_in')||3600)});
history.replaceState(null,'',location.pathname);
}
try{await courseConfig();const s=await refreshSession();byId('login').hidden=!!s;byId('workspace').hidden=!s;if(s){await list();const id=new URLSearchParams(location.search).get('course');if(id)await detail(id);}}
catch(e){status(e.message);}
}
byId('loginForm').onsubmit=async e=>{
e.preventDefault();try{
const c=await courseConfig(),r=await fetch(c.url+'/auth/v1/otp?redirect_to='+encodeURIComponent(location.origin+'/courses.html'),{method:'POST',headers:{apikey:c.anon,'content-type':'application/json'},body:JSON.stringify({email:byId('email').value,create_user:true})});
if(!r.ok)throw Error('Could not send sign-in link.');status('Check your email for the sign-in link.');
}catch(e){status(e.message);}
};
byId('courseForm').onsubmit=async e=>{
e.preventDefault();const file=byId('courseFile').files[0];if(!file)return;
const button=e.currentTarget.querySelector('button');button.disabled=true;
try{
await uploadCourse(file,'',status);
status('Course queued. Processing starts when the worker runs.');byId('courseFile').value='';await list();
}catch(e){status(e.message);}finally{button.disabled=false;}
};
byId('refresh').onclick=list;
byId('signout').onclick=()=>{sessionStorage.removeItem('sz_session');byId('workspace').hidden=true;byId('login').hidden=false;status('Signed out on this tab.');};
init();

setInterval(async()=>{
if(!activeCourse||advanceBusy||document.visibilityState!=='visible')return;
const id=activeCourse;advanceBusy=true;
try{
await api('advance',{id});
if(activeCourse===id)await detail(id);
}catch(e){status(e.message);}finally{advanceBusy=false;}
},20000);
