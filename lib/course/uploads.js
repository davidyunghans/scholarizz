// Logical files are split into private storage objects below Supabase's 50 MB Free limit.
export const partBytes=20*1024*1024;
export const maxBytes=500*1024*1024;
export function partCount(size){return Math.ceil(size/partBytes);}
export function partPath(path,count,index){
if(!Number.isInteger(index)||index<0||index>=count)throw Error('Invalid part.');
return count===1?path:path+'.part-'+String(index).padStart(4,'0');
}
export function partSize(size,index){return Math.min(partBytes,size-index*partBytes);}
