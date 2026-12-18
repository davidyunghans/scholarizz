import {gateTutor,securityError} from '../lib/course/security.js';
export default async function narration(req,res){
try{if(req.method==='POST')await gateTutor(req);}catch(e){return securityError(res,e);}
return generateNarration(req,res);
}
async function generateNarration(req,res){
if(req.method!=='POST'){res.status(405).json({error:'POST required'});return;}
if(!process.env.OPENAI_API_KEY){res.status(503).json({error:'OpenAI audio is not configured.'});return;}
try{
let body=req.body;
if(typeof body==='string')body=JSON.parse(body);
if(!body){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>5000){res.status(413).json({error:'Text too long'});return;}}body=JSON.parse(raw);}
const text=body?.text;
if(typeof text!=='string'||!text.trim()||text.length>2500){res.status(400).json({error:'Invalid narration text'});return;}
const response=await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers:{authorization:'Bearer '+process.env.OPENAI_API_KEY,'content-type':'application/json'},body:JSON.stringify({model:'gpt-4o-mini-tts',voice:'nova',input:text,response_format:'mp3',instructions:'Use a natural Australian English female voice. Speak clearly, warmly and at a steady teaching pace.'})});
if(!response.ok){res.status(502).json({error:'Narration provider unavailable.'});return;}
res.setHeader('Content-Type','audio/mpeg');res.setHeader('Cache-Control','no-store');res.status(200).send(Buffer.from(await response.arrayBuffer()));
}catch{res.status(502).json({error:'Could not generate narration.'});}
}
