export function summarizeJobs(jobs){
const stages={};let attempts=0,completed=0,failed=0;
for(const j of jobs){
const s=stages[j.stage]||={total:0,complete:0,failed:0};s.total++;
attempts+=Number(j.attempts)||0;
if(j.state==='complete'){s.complete++;completed++;}
if(j.state==='failed'){s.failed++;failed++;}
}
return {total:jobs.length,completed,failed,attempts,stages};
}
