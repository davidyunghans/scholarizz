import {createHash} from 'node:crypto';
import {rest} from './platform.js';
// Exact allowlist prevents private lecture titles or student text entering shared storage.
const publicTopics=new Set(['linear equations','quadratic equations','derivatives','limits','cellular respiration','photosynthesis','water cycle','newton laws of motion','probability basics','fractions','area of a triangle']);
export function publicTopicKey(topic){
const normalized=String(topic).trim().toLowerCase();
return publicTopics.has(normalized)?createHash('sha256').update('public-research-v1:'+normalized).digest('hex'):null;
}
export async function cachedResearch(topic){
const key=publicTopicKey(topic);if(!key||!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY||!process.env.SUPABASE_ANON_KEY)return null;
try{const [row]=await rest('sz_knowledge?topic_hash=eq.'+key+'&expires_at=gt.'+encodeURIComponent(new Date().toISOString()));return row?.evidence||null;}catch{return null;}
}
export async function saveResearch(topic,result){
const key=publicTopicKey(topic);if(!key||result.status!=='supported'||!process.env.SUPABASE_URL)return;
try{await rest('sz_knowledge?on_conflict=topic_hash',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:{topic_hash:key,evidence:result,expires_at:new Date(Date.now()+86400000).toISOString()}});}catch{}
}
