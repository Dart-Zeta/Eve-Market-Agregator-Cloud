import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto'
import {keys} from './config.js'
export const id=()=>randomBytes(32).toString('base64url')
export const hash=x=>createHash('sha256').update(x).digest('base64url')
export function requireOk(ok,status=400){if(!ok)throw Object.assign(new Error('Rejected'),{status})}
export const fail=reason=>Object.assign(new Error(reason),{reason})
export const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export const chars=d=>d.accounts.flatMap(a=>a.characters)
export const identityOf=c=>hash(JSON.stringify([c.cid,c.owner]))
// AES-256-GCM. The purpose (storage path or token kind) is authenticated.
export function seal(purpose,data){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',keys[0],iv)
 c.setAAD(Buffer.from(purpose))
 return Buffer.concat([iv,c.update(JSON.stringify(data)),c.final(),c.getAuthTag()]).toString('base64url')
}
export function openWith(key,purpose,value){
 const b=Buffer.from(value,'base64url'),d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
 d.setAAD(Buffer.from(purpose));d.setAuthTag(b.subarray(-16))
 return JSON.parse(Buffer.concat([d.update(b.subarray(12,-16)),d.final()]))
}
export function open(purpose,value){
 for(const key of keys){
  let o
  try{o=openWith(key,purpose,value)}catch{continue}
  requireOk(!o.until||o.until>Date.now(),403)
  return o
 }
 requireOk(false,403)
}
