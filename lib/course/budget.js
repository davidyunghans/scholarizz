export function sectionLimit(){
const n=Number(process.env.COURSE_MAX_SECTIONS||200);
return Number.isInteger(n)&&n>0?Math.min(n,1000):200;
}
export function dailySections(){
const n=Number(process.env.COURSE_DAILY_SECTIONS||20);
return Number.isInteger(n)&&n>0?Math.min(n,1000):20;
}
