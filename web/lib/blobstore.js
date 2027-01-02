import {isDeepStrictEqual} from 'node:util'
import {gzipSync,gunzipSync} from 'node:zlib'
import {get,put,head,del,list} from '@vercel/blob'
import {keys} from './config.js'
import {open,openWith,seal,hash,requireOk,fail,wait,chars,identityOf} from './util.js'
import {mergeMeta,mergeRows,past,forgetHistory,forgetCharacters,outdated,clientOf,numbered,relink,compared} from './rows.js'
import {pendingOf} from './clients.js'

const profilePath=uid=>'v2/'+hash(uid)+'.bin'
const legacyPath=uid=>'profiles/'+uid
const identityPath=c=>'identity/'+identityOf(c)
const heavy=[['rows','packed'],['fees','packedFees'],['stock','packedStock'],['clients','packedClients'],['moves','packedMoves'],['days','packedDays'],['worth','packedWorth'],['nest','packedNest'],['rivals','packedRivals']]
export async function raw(path){
 const r=await get(path,{access:'private',useCache:false})
 if(!r)return null
 requireOk(r.statusCode===200&&r.blob.etag,503)
 return {value:await new Response(r.stream).text(),etag:r.blob.etag}
}
// Read a whole version. Never pair a newer ETag with an older body.
async function read(path){
 const r=await raw(path)
 if(!r)return null
 const data=open(path,r.value)
 if(data.accounts)for(const c of chars(data))for(const [name,packed] of heavy)if(c[packed]){
  c[name]=JSON.parse(gunzipSync(Buffer.from(c[packed],'base64')).toString())
  delete c[packed]
 }
 delete data.packedRows
 let etag=r.etag
 if(path.startsWith('v2/')){
  // get() may return a weak ETag while put() requires the strong form.
  const meta=await head(path),norm=t=>t.replace(/^W\//,'').replaceAll('"','')
  if(norm(meta.etag)===norm(etag))etag=meta.etag
 }
 return {data,etag}
}
function kindOf(e){
 const text=(e.constructor?.name||'')+String(e.message)
 if(/precondition|etag|if.match/i.test(text))return 'conflict'
 if(/overwrite|already exists/i.test(text))return 'exists'
 if(/rate.limit|too many requests/i.test(text))return 'rate'
 if(/timeout|aborted/i.test(text))return 'timeout'
 if(/too large|too big|size limit/i.test(text))return 'size'
 if(/suspended/i.test(text))return 'suspended'
 return 'write'
}
async function putValue(path,value,etag){
 const r=await put(path,value,{access:'private',addRandomSuffix:false,contentType:'application/octet-stream',
  ...(etag?{allowOverwrite:true,ifMatch:etag}:{allowOverwrite:false})})
 return r.etag
}
export function pack(data){
 if(!data.accounts)return data
 return {...data,packedRows:1,accounts:data.accounts.map(a=>({...a,characters:a.characters.map(c=>{
  const out={...c}
  for(const [name,packed] of heavy)if(c[name]?.length){out[packed]=gzipSync(JSON.stringify(c[name])).toString('base64');delete out[name]}
  return out
 })}))}
}
async function write(path,data,etag){
 data=pack(data)
 try{return await putValue(path,seal(path,data),etag)}
 catch(e){
  const kind=kindOf(e)
  console.warn('EMA blob',kind,etag?'update':'create')
  throw fail('storage_'+kind)
 }
}
async function readProfile(uid){
 try{return await read(profilePath(uid))||await read(legacyPath(uid)).then(o=>o&&{data:o.data,etag:null})}
 catch{throw fail('storage_read')}
}
async function identity(c){return (await read(identityPath(c)))?.data.uid??null}
// Create-only. Returns the profile that owns the character, ours or the winner of a race.
async function claim(c,uid){
 for(let n=0;;n++){
  try{await write(identityPath(c),{uid});return uid}
  catch(e){
   const owner=await identity(c).catch(()=>null)
   if(owner)return owner
   if(n===2)throw e
   await wait(400*(n+1))
  }
 }
}
// change(d) runs again on the latest version after a conflict. It must depend on d only.
async function update(uid,change,fresh){
 const path=profilePath(uid)
 for(let n=0;;n++){
  const found=await readProfile(uid)
  requireOk(found||fresh,403)
  const d=found?.data||structuredClone(fresh),before=n?structuredClone(d):null
  const out=change(d)
  if(out===false||before&&isDeepStrictEqual(before,d)&&found?.etag)return {d,out}
  try{await write(path,d,found?.etag);return {d,out}}
  catch(e){
   if(n===4)throw e
   await wait(e.reason==='storage_conflict'?80+Math.random()*250*(n+1):500*(n+1))
  }
 }
}
const load=async uid=>{const r=await readProfile(uid);requireOk(r,403);return r.data}
export const blobStore={
 kind:'blob',identity,claim,load,update,
 async saveSync(uid,cid,snap,guard){
  return update(uid,d=>{guard(d);const c=chars(d).find(x=>x.id===cid);requireOk(c,403);if(outdated(c,snap))return false;mergeRows(c,snap,mergeMeta(c,snap),chars(d).map(x=>x.cid))})
 },
 async addRows(uid,cid,rows,guard){
  return update(uid,d=>{
   guard(d);const c=chars(d).find(x=>x.id===cid);requireOk(c,403)
   const known=new Set((c.rows||[]).map(r=>r.mode+r.ref)),extra=rows.filter(r=>!known.has(r.mode+r.ref))
   if(!extra.length)return false
   const added=[...extra.filter(r=>r.mode!=='trades'),...numbered(c,extra.filter(r=>r.mode==='trades'))].map(r=>({...r,character:cid}))
   const all=new Map([...(c.rows||[]),...added].map(r=>[r.mode+r.ref,r]))
   relink(all,added);c.rows=[...all.values()]
   return extra.length
  })
 },
 // CCP ids whose name and corporation are to be read: new transactions and earlier failures.
 async unnamed(uid,cid,trades){
  const c=chars(await load(uid)).find(x=>x.id===cid),known=clientOf(c?.rows||[])
  return [...new Set([...pendingOf(c?.clients||[]),...trades.filter(t=>t.who!=null&&!known.has(t.ref)).map(t=>t.who)])]
 },
 async clients(uid,d){return Object.fromEntries(chars(d).filter(c=>c.clients).map(c=>[c.id,c.clients]))},
 async page(uid,d,from,limit){
  const all=chars(d).flatMap(c=>c.rows||[]),start=from?Number(from):0
  requireOk(Number.isSafeInteger(start)&&start>=0)
  const last=all.at(-1)
  return {rows:all.slice(start,start+limit),next:start+limit<all.length?String(start+limit):null,version:hash(all.length+':'+last?.mode+last?.ref+chars(d).map(c=>c.synced))}
 },
 async extras(uid,d,from=null,limit=1e6){
  const all=chars(d).flatMap(c=>(c.fees||[]).map(f=>({...f,character:c.id}))),start=from?Number(from):0
  requireOk(Number.isSafeInteger(start)&&start>=0)
  return {fees:all.slice(start,start+limit),next:start+limit<all.length?String(start+limit):null,stock:start?[]:chars(d).flatMap(c=>(c.stock||[]).map(s=>[c.id,...s])),...(!start&&{rivals:chars(d).flatMap(c=>(c.rivals||[]).map(x=>[c.id,...x]))})}
 },
 // Ships and containers of some characters, with their contents: [character, holders, lines], see nest() in esi.js.
 async nests(uid,ids){return chars(await load(uid)).filter(c=>c.nest&&ids.includes(c.id)).map(c=>[c.id,...c.nest])},
 // Open sell orders with the time of their last comparison, and the cheapest competitors just read: {character: {order: [price, time]}}.
 async selling(uid){return chars(await load(uid)).flatMap(c=>{const at=new Map((c.rivals||[]).map(x=>[x[0],x[2]]));return (c.rows||[]).filter(r=>r.mode==='open'&&!r.buy).map(r=>({...r,character:c.id,compared:at.get(r.ref)||0}))})},
 // What the open orders are about: [type, place, buy].
 async offers(uid){return chars(await load(uid)).flatMap(c=>(c.rows||[]).filter(r=>r.mode==='open').map(r=>[r.type,r.location,r.buy]))},
 async standing(uid){return chars(await load(uid)).flatMap(c=>(c.rows||[]).filter(r=>r.mode==='open').map(r=>r.ref))},
 saveRivals:(uid,found,guard)=>update(uid,d=>{guard(d);for(const c of chars(d))if(found[c.id])c.rivals=compared(c.rivals,(c.rows||[]).filter(r=>r.mode==='open'&&!r.buy).map(r=>r.ref),found[c.id])}),
 async ledger(uid,d,from,limit){
  const all=chars(d).flatMap(c=>(c.moves||[]).map(m=>[c.id,m.date,m.kind,m.amount])),start=from?Number(from):0
  requireOk(Number.isSafeInteger(start)&&start>=0)
  return {moves:all.slice(start,start+limit),next:start+limit<all.length?String(start+limit):null,days:start?[]:chars(d).flatMap(c=>(c.days||[]).map(x=>[c.id,...x]))}
 },
 // Quantities and market prices of each day, see valuation.js.
 async worth(uid,ids,from){return chars(await load(uid)).filter(c=>ids.includes(c.id)).flatMap(c=>(c.worth||[]).filter(x=>x[0]>=from).map(x=>[x[0],c.id,x[1]])).sort((x,y)=>x[0]<y[0]?-1:x[0]>y[0]?1:0)},
 // change(record) writes prices into it, and answers false when there was nothing to write.
 fillWorth:(uid,days,change,guard)=>update(uid,d=>{guard(d);let any=false;for(const c of chars(d))for(const [day,r] of c.worth||[])if(days.includes(day)&&change(r))any=true;return any}),
 async forget(uid,c){if(await identity(c)===uid)await del(identityPath(c))},
 async remove(uid,people){
  // The profile goes last, so an interrupted deletion can be repeated.
  for(const c of people)await this.forget(uid,c)
  for(const path of [legacyPath(uid),profilePath(uid)])if(await raw(path))await del(path)
 },
 async *profiles(unreadable){
  // Only the stored uid opens a v2 record, so identities give the list.
  const seen=new Set()
  for await(const b of blobs('identity/')){
   const o=await read(b.pathname).catch(()=>null) // one unreadable file never blocks the others
   if(!o)unreadable?.(b.pathname)
   if(o&&!seen.has(o.data.uid)){seen.add(o.data.uid);yield o.data.uid}
  }
 },
 // ref designates one profile for resetHistory. It never leaves the server unsealed.
 async players(cursor){
  const all=[],items=[],start=Number(cursor||0);let unreadable=0
  requireOk(Number.isSafeInteger(start)&&start>=0)
  for await(const uid of this.profiles())all.push(uid)
  for(const uid of all.slice(start,start+20)){
   try{const d=await load(uid);items.push({ref:uid,d,lines:chars(d).flatMap(c=>c.rows||[]).filter(r=>past.includes(r.mode)).length})}catch{unreadable++}
  }
  return {items,unreadable,next:start+20<all.length?String(start+20):null}
 },
 erase:(uid,account,guard)=>update(uid,d=>{guard(d);const a=d.accounts.find(a=>a.id===account);requireOk(a,403);forgetCharacters(a.characters)}),
 // The copy left by the move to the database holds the same lines.
 async eraseCopy(uid,cids){
  if(await readProfile(uid))await update(uid,d=>{const own=chars(d).filter(c=>cids.includes(c.cid));if(!own.length)return false;forgetCharacters(own)})
 },
 resetHistory:uid=>update(uid,forgetHistory),
 async stats(){
  const out={files:0,bytes:0,characters:0,players:0,legacy:0}
  for await(const b of blobs()){
   out.files++;out.bytes+=b.size
   if(b.pathname.startsWith('identity/'))out.characters++
   if(b.pathname.startsWith('v2/'))out.players++
   if(b.pathname.startsWith('profiles/'))out.legacy++
  }
  return out
 },
 backup:cursor=>backupPage(cursor),
 async event(){}
}
export async function *blobs(prefix){
 let cursor
 do{const r=await list({prefix,cursor,limit:1000});yield* r.blobs;cursor=r.hasMore?r.cursor:null}while(cursor)
}
// Encrypted copies, never opened here. The backup is useless without the key.
export async function backupPage(cursor,skip=()=>false){
 const all=[]
 for await(const b of blobs())if(/^(v2|profiles|identity)\//.test(b.pathname)&&!skip(b.pathname))all.push(b)
 const items=[];let n=Number(cursor||0),size=0
 requireOk(Number.isSafeInteger(n)&&n>=0)
 for(;n<all.length&&items.length<200;n++){
  if(items.length&&size+all[n].size>2500000)break
  const r=await raw(all[n].pathname)
  if(r){items.push([all[n].pathname,r.value]);size+=r.value.length}
 }
 return {items,next:n<all.length?String(n):null,total:all.length}
}
// Rewrite one file at a time with the current key. Content is unchanged.
export async function resealPage(cursor){
 const all=[]
 for await(const b of blobs())if(/^(v2|profiles|identity)\//.test(b.pathname))all.push(b.pathname)
 let n=Number(cursor||0),changed=0
 requireOk(Number.isSafeInteger(n)&&n>=0)
 for(const stop=Math.min(all.length,n+10);n<stop;n++){
  const path=all[n],r=await raw(path)
  if(!r||opensWith(keys[0],path,r.value))continue
  const data=open(path,r.value)
  await putValue(path,seal(path,data),(await head(path)).etag)
  changed++
 }
 return {changed,next:n<all.length?String(n):null,total:all.length}
}
function opensWith(key,path,value){try{openWith(key,path,value);return true}catch{return false}}
