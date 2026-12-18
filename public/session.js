// Shared browser session for the course library and tutor.
let platformConfig;
async function courseConfig(){
if(!platformConfig)platformConfig=fetch('/api/course?action=config').then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);return j;}).catch(e=>{platformConfig=null;throw e;});
return platformConfig;
}
function getSession(){try{return JSON.parse(sessionStorage.getItem('sz_session')||'null');}catch{return null;}}
function saveSession(s){sessionStorage.setItem('sz_session',JSON.stringify(s));}
async function refreshSession(){
const s=getSession();if(!s)return null;if(s.expires_at>Date.now()/1000+60)return s;
const c=await courseConfig();
const r=await fetch(c.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:c.anon,'content-type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});
if(!r.ok){sessionStorage.removeItem('sz_session');return null;}
const next=await r.json();saveSession(next);return next;
}
let guestReady;
async function ensureWorkspace(){
 const session=await refreshSession();
 if(session)return session;
 if(!guestReady){
  const start=async()=>{
   const r=await fetch('/api/course?action=guest',{method:'POST',credentials:'same-origin'});
   const j=await r.json();if(!r.ok)throw Error(j.error||'Could not start a private workspace.');
  };
  guestReady=(navigator.locks?navigator.locks.request('scholarizz-guest-session',start):start()).catch(e=>{guestReady=null;throw e;});
 }
 await guestReady;return null;
}
async function authorizedFetch(url,options={}){
 const session=await ensureWorkspace();
 const headers=new Headers(options.headers||{});if(session?.access_token)headers.set('authorization','Bearer '+session.access_token);
 return fetch(url,{...options,headers,credentials:'same-origin'});
}
