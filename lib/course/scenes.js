export function validateLesson(lesson){
if(!lesson||typeof lesson.title!=='string'||!Array.isArray(lesson.steps)||!lesson.steps.length)throw Error('Invalid lesson output.');
return {...lesson,steps:lesson.steps.slice(0,12).map(s=>({title:String(s.title||'Step').slice(0,150),text:String(s.text||'').slice(0,4000),drawing:s.drawing||{label:s.title},sourceUrls:Array.isArray(s.sourceUrls)?s.sourceUrls.slice(0,4):[]}))};
}
