import {authenticate,rpc} from './platform.js';
export async function gateTutor(req){
if(process.env.SCHOLARIZZ_REQUIRE_AUTH!=='true')return;
const owner=await authenticate(req);
const limit=Math.max(1,Math.min(10000,Number(process.env.COURSE_DAILY_REQUESTS||100)||100));
if(!await rpc('sz_take_request',{p_owner:owner,p_limit:limit}))throw Object.assign(Error('Daily request limit reached.'),{status:429});
}
export function securityError(res,e){
res.writeHead(e.status||500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.status?e.message:'Request failed.'}));
}
