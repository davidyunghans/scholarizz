const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};

function makeLinear(question){
const m=question.trim().match(/^(?:solve\s+)?(-?\d*)x\s*([+-])\s*(\d+)\s*=\s*(-?\d+)\s*[?.]?$/i);
if(!m)return null;
const a=m[1]===''?1:m[1]==='-'?-1:Number(m[1]), b=Number(m[3])*(m[2]==='+'?1:-1), c=Number(m[4]);
if(!a)return null;
const first=m[0].replace(/^solve\s+/i,''), middle=a+'x = '+(c-b), last='x = '+((c-b)/a);
return {title:'Solve a linear equation',intro:'We’ll isolate x by doing the same thing to both sides.',steps:[{title:'Start with the equation',text:'The equation is '+first+'.',drawing:{label:first}},{title:'Remove the constant',text:(b>=0?'Subtract ':'Add ')+Math.abs(b)+' on both sides to get '+middle+'.',drawing:{label:middle}},{title:'Isolate x',text:'Divide both sides by '+a+' to get '+last+'.',drawing:{label:last}},{title:'Check the solution',text:'Substitute '+((c-b)/a)+' for x in the original equation.',drawing:{label:a+' × '+((c-b)/a)+' '+(b>=0?'+':'−')+' '+Math.abs(b)+' = '+c}}],answer:last,visual:{type:'equation',labels:[first,middle,last]}};
}
function makeArithmetic(question){
const m=question.trim().match(/^(?:solve\s+)?(-?\d+(?:\.\d+)?)\s*([+\-*/×÷])\s*(-?\d+(?:\.\d+)?)\s*[?=]?$/i);
if(!m)return null;
const a=Number(m[1]),b=Number(m[3]),op=m[2];
const v=op==='+'?a+b:op==='-'?a-b:op==='*'||op==='×'?a*b:a/b;
if(!Number.isFinite(v))return {title:'Division by zero',intro:'Division by zero is undefined.',steps:[{title:'Check the divisor',text:'A number cannot be divided by zero.'}],answer:'Undefined',visual:{type:'concept',labels:['Division by zero','Undefined']}};
const symbol=({'*':'×','/':'÷'})[op]||op;
const expression=a+' '+symbol+' '+b;
const name=op==='+'?'Addition':op==='-'?'Subtraction':op==='*'||op==='×'?'Multiplication':'Division';
return {title:name+' explained',intro:'Let’s evaluate '+expression+'.',steps:[{title:'Identify the operation',text:'The symbol '+symbol+' means '+name.toLowerCase()+'.'},{title:'Calculate',text:expression+' = '+v+'.'},{title:'Check the result',text:'Use the inverse operation to verify your answer.'}],answer:String(v),visual:{type:'equation',labels:[expression+' = ?',String(v)]}};
}
export async function handle(req,res){
if(new URL(req.url,'http://localhost').pathname==='/api/status')return send(res,200,{gpt:!!process.env.OPENAI_API_KEY,claude:!!process.env.ANTHROPIC_API_KEY});
if(new URL(req.url,'http://localhost').pathname==='/api/tutor'&&req.method==='POST'){
try{
let body='';if(req.body!==undefined){body=typeof req.body==='string'?req.body:JSON.stringify(req.body);}else{for await(const chunk of req){body+=chunk;if(body.length>30000)return send(res,413,{error:'Question too long'});}}if(body.length>30000)return send(res,413,{error:'Question too long'});
const {question,provider='gpt',history=[]}=JSON.parse(body);
if(typeof question!=='string'||!question.trim())return send(res,400,{error:'Enter a question.'});
const arithmetic=makeLinear(question)||makeArithmetic(question);
if(arithmetic)return send(res,200,arithmetic);
const preferred=provider==='claude'?'claude':'gpt';
const keys={gpt:process.env.OPENAI_API_KEY,claude:process.env.ANTHROPIC_API_KEY};
const candidates=[preferred,preferred==='gpt'?'claude':'gpt'].filter(p=>keys[p]);
if(!candidates.length)return send(res,503,{error:'No AI provider is configured.'});
const prompt=`You are Scholarizz, a patient conversational homework tutor. Return only valid JSON with title, intro (a concise friendly response), steps (array of objects with title, text, drawing), answer, visual (object with type and labels), sources (array of title and url). Each step must explain the operation and include a drawing object with label (short equation or concept) and shapes (array of visual primitives). Shapes may be text {type:'text',x,y,text}, line {type:'line',x,y,x2,y2}, rect {type:'rect',x,y,width,height}, circle {type:'circle',x,y,radius}. Drawing coordinates are relative to a 560 by 310 area. Use colors from #6651d4, #21876a, #d78b32, #c45274, #37314d. Draw meaningful diagrams, number lines, shapes or annotated equations when useful. Keep text readable and avoid overlap. Use 2 to 5 steps. For follow-ups adapt to the conversation and the student's confusion. Never invent sources. Use web search when useful. Teach clearly and verify the answer.`;
const context=JSON.stringify({history:Array.isArray(history)?history.slice(-6).map(h=>({question:h.question,title:h.title,answer:h.answer})):[],question});
let lastError;
for(const candidate of candidates){
try{
const lesson=await generateLesson(candidate,keys[candidate],prompt,context);
return send(res,200,{...lesson,providerUsed:candidate,fallback:candidate!==preferred});
}catch(e){lastError=e;}
}
return send(res,lastError?.status||502,{error:lastError?.message||'All configured providers are unavailable.'});
}catch(e){return send(res,e.status||502,{error:e.message});}
}
return send(res,404,{error:'Endpoint not found'});
}

async function generateLesson(provider,key,prompt,context){
let response;
if(provider==='claude'){
response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.CLAUDE_MODEL||'claude-sonnet-4-5',max_tokens:2500,system:prompt,tools:[{type:'web_search_20250305',name:'web_search',max_uses:3}],messages:[{role:'user',content:context}]})});
}else{
response=await fetch('https://api.openai.com/v1/responses',{method:'POST',signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1',instructions:prompt,input:context,tools:[{type:'web_search_preview'}]})});
}
const data=await response.json();
if(!response.ok){
const quota=response.status===402||data.error?.code==='insufficient_quota'||/credits|quota|billing/i.test(data.error?.message||'');
const error=Error(quota?'The '+(provider==='gpt'?'OpenAI':'Claude')+' API account has no credits remaining.':(provider==='gpt'?'OpenAI':'Claude')+' is currently unavailable.');
error.status=quota?402:502;throw error;
}
const result=provider==='claude'?data.content?.filter(x=>x.type==='text').map(x=>x.text).join('\n'):data.output?.flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n');
const match=result?.match(/\{[\s\S]*\}/);
if(!match)throw Error('Could not read the lesson.');
const lesson=JSON.parse(match[0]);
if(!Array.isArray(lesson.steps)||!lesson.steps.length||!lesson.title)throw Error('Invalid lesson format');
return lesson;
}
