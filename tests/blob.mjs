// In-memory store with the conditional rules of Vercel Blob: weak ETag on get, strong on put.
import {createHash} from 'node:crypto'
export const files=new Map(),ops={get:0,head:0,put:0,del:0,list:0}
export const faults={put:null,del:null}
class BlobPreconditionFailedError extends Error{}
const tag=v=>'"'+createHash('md5').update(v).digest('hex')+'"'
export async function get(path){ops.get++;const v=files.get(path);return v===undefined?null:{statusCode:200,stream:v,blob:{etag:'W/'+tag(v)}}}
export async function head(path){ops.head++;if(!files.has(path))throw Error('not found');return {etag:tag(files.get(path))}}
export async function put(path,v,o){
 ops.put++
 if(o.access!=='private')throw Error('public')
 const mode=faults.put&&await faults.put(path,v)
 if(mode==='outage')throw Error('service down')
 if(o.ifMatch){if(!files.has(path)||o.ifMatch!==tag(files.get(path)))throw new BlobPreconditionFailedError('Precondition failed: ETag mismatch.')}
 else if(files.has(path))throw Error('This blob already exists, use allowOverwrite')
 files.set(path,v)
 if(mode==='lost')throw Error('connection lost')
 return {etag:tag(v)}
}
export async function del(path){ops.del++;if(faults.del?.(path))throw Error('service down');files.delete(path)}
export async function list({prefix=''}={}){ops.list++;return {blobs:[...files].filter(([k])=>k.startsWith(prefix)).map(([pathname,v])=>({pathname,size:v.length})),hasMore:false}}
