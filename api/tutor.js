import {handle} from '../lib/tutor.js';
import {gateTutor,securityError} from '../lib/course/security.js';
export default async function tutor(req,res){
try{if(req.method==='POST')await gateTutor(req);return await handle(req,res);}catch(e){return securityError(res,e);}
}
