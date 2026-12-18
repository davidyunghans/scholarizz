import {createHmac,timingSafeEqual} from 'node:crypto';
const cookieName='__Host-sz_guest';
const localCookie='sz_guest';
const localHost=host=>/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host||'');
const lifetime=30*24*60*60;
const uuid=/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
function mac(secret,value){return createHmac('sha256',secret).update(value).digest('base64url');}
export function signGuest(id,secret,now=Math.floor(Date.now()/1000)){
 const payload=id+'.'+(now+lifetime);
 return payload+'.'+mac(secret,'guest-v1:'+payload);
}
export function verifyGuest(token,secret,now=Math.floor(Date.now()/1000)){
 if(!token||!secret)return null;
 const [id,expiry,sig,...extra]=token.split('.');
 if(extra.length||!uuid.test(id||'')||!/^\d+$/.test(expiry||'')||!sig)return null;
 const time=Number(expiry);if(!Number.isSafeInteger(time)||time<=now||time>now+lifetime+60)return null;
 const expected=Buffer.from(mac(secret,'guest-v1:'+id+'.'+expiry)),actual=Buffer.from(sig);
 return expected.length===actual.length&&timingSafeEqual(expected,actual)?id:null;
}
export function guestFromRequest(req,secret){
 const name=localHost(req.headers.host)?localCookie:cookieName;
 const value=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1);
 return verifyGuest(value,secret);
}
export function checkOrigin(req){
 const host=req.headers.host,origin=req.headers.origin;
 let valid=false;
 try{const u=new URL(origin);valid=!!host&&u.host===host&&(u.protocol==='https:'||u.protocol==='http:'&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host));}catch{}
 if(!valid||req.headers['sec-fetch-site']==='cross-site')throw Object.assign(Error('Request origin rejected.'),{status:403});
}
export function guestCookie(id,secret,host){
 const secure=localHost(host)?'':'; Secure';
 return (localHost(host)?localCookie:cookieName)+'='+signGuest(id,secret)+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+lifetime+secure;
}
export function rateKey(req,secret,purpose){
 const ip=process.env.VERCEL?String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0].trim():req.socket?.remoteAddress;
 if(!ip)throw Object.assign(Error('Unable to verify request network.'),{status:503});
 return mac(secret,'rate-v1:'+purpose+':'+ip);
}
