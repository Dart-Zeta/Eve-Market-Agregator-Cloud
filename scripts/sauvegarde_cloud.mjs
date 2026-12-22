// Check an encrypted backup with the private key file, offline.
// node scripts/sauvegarde_cloud.mjs ema-sauvegarde-AAAA-MM-JJ.json cles-cloud.env
// Add --restaurer to write missing files to the Blob store of BLOB_READ_WRITE_TOKEN. Existing files are never replaced.
import {readFileSync} from 'node:fs'
import {createDecipheriv} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
const [file,keyFile,option]=process.argv.slice(2)
if(!file||!keyFile){console.log('Indiquer la sauvegarde puis le fichier de cle.');process.exit(2)}
const backup=JSON.parse(readFileSync(file,'utf8')),env=readFileSync(keyFile,'utf8')
const keys=[...env.matchAll(/^EMA_DATA_KEY(?:_V2)?=([0-9a-f]{64})\s*$/gim)].map(m=>Buffer.from(m[1],'hex'))
if(backup.format!=='ema-backup-1'||!keys.length){console.log('Sauvegarde ou cle non reconnue.');process.exit(2)}
function readable(path,value){
 return keys.some(key=>{try{
  const b=Buffer.from(value,'base64url'),d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
  d.setAAD(Buffer.from(path));d.setAuthTag(b.subarray(-16));JSON.parse(Buffer.concat([d.update(b.subarray(12,-16)),d.final()]));return true
 }catch{return false}})
}
const bad=backup.files.filter(([path,value])=>!readable(path,value))
console.log('Fichiers :',backup.files.length,'· lisibles :',backup.files.length-bad.length,'· date :',backup.date)
if(bad.length){console.log('Restauration refusee : certains fichiers demandent une autre cle.');process.exit(1)}
if(option==='--restaurer'){
 const web=createRequire(new URL('../web/package.json',import.meta.url)),{put}=await import(pathToFileURL(web.resolve('@vercel/blob')).href)
 let done=0,kept=0
 for(const [path,value] of backup.files){
  try{await put(path,value,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/octet-stream'});done++}
  catch(e){if(!/already exists/i.test(e.message))throw e;kept++}
 }
 console.log('Restaures :',done,'· deja presents, inchanges :',kept)
}
