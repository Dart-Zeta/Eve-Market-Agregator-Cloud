import {isDeepStrictEqual} from 'node:util'
import {gzipSync,gunzipSync} from 'node:zlib'
import {get,put,head} from '@vercel/blob'
import {createRemoteJWKSet,jwtVerify} from 'jose'
import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto'

const origin='https://eve-market-aggregator-cloud.vercel.app'
const login='https://login.eveonline.com'
const client=process.env.EMA_CLIENT_ID
const key=Buffer.from(process.env.EMA_DATA_KEY||'','hex')
const scopes=['esi-assets.read_assets.v1','esi-markets.read_character_orders.v1','esi-wallet.read_character_wallet.v1']
const jwks=createRemoteJWKSet(new URL(login+'/oauth/jwks'))
const id=()=>randomBytes(32).toString('base64url')
const hash=x=>createHash('sha256').update(x).digest('base64url')
function requireOk(ok,status=400){if(!ok)throw Object.assign(new Error('Rejected'),{status})}
function seal(purpose,data){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
 c.setAAD(Buffer.from(purpose))
 return Buffer.concat([iv,c.update(JSON.stringify(data)),c.final(),c.getAuthTag()]).toString('base64url')
}
function open(purpose,value){
 try{
  const b=Buffer.from(value,'base64url'),d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
  d.setAAD(Buffer.from(purpose));d.setAuthTag(b.subarray(-16))
  const o=JSON.parse(Buffer.concat([d.update(b.subarray(12,-16)),d.final()]))
  requireOk(!o.until||o.until>Date.now(),403)
  return o
 }catch{requireOk(false,403)}
}
// Read a whole version. Never pair a newer ETag with an older body.
async function read(path){
 const r=await get(path,{access:'private',useCache:false})
 if(!r)return null
 requireOk(r.statusCode===200&&r.blob.etag,503)
 const record=open(path,await new Response(r.stream).text())
 if(record.packedRows===1){
  for(const c of record.accounts.flatMap(a=>a.characters)){
   if(c.packed){
    c.rows=JSON.parse(gunzipSync(Buffer.from(c.packed,'base64')).toString())
    delete c.packed
   }
  }
  delete record.packedRows
 }
 let etag=r.blob.etag
 if(path.startsWith('v2/')||path==='health/cas-v3'){
  const meta=await head(path)
  const norm=t=>t.replace(/^W\//,'').replaceAll('"','')
  if(norm(meta.etag)===norm(etag))etag=meta.etag
 }
 return {data:record,etag}
}
function storageKind(e){
 const name=e.constructor?.name||''
 const message=String(e.message)
 if(/precondition|etag|if.match/i.test(name+message))return 'conflict'
 if(/rate.limit|too many requests/i.test(name+message))return 'rate'
 if(/timeout|aborted/i.test(name+message))return 'timeout'
 if(/too large|too big|size limit/i.test(name+message))return 'size'
 if(/overwrite|already exists/i.test(message))return 'exists'
 if(/^[A-Za-z]+Error$/.test(name))return name
 return 'write'
}
async function write(path,data,etag){
 try{return await putRecord(path,data,etag)}
 catch(e){
  const kind=storageKind(e)
  console.warn('EMA blob',kind,etag?'update':'create')
  throw Object.assign(new Error('Storage'),{reason:'storage_'+kind})
 }
}
async function putRecord(path,data,etag){
 if(path.startsWith('v2/')||path.startsWith('profiles/')||path==='health/market-v2'&&data.accounts){
  data={...data,packedRows:1,accounts:data.accounts.map(a=>({...a,characters:a.characters.map(c=>{
   if(!c.rows?.length)return c
   const {rows,...rest}=c
   return {...rest,packed:gzipSync(JSON.stringify(rows)).toString('base64')}
  })}))}
 }
 const r=await put(path,seal(path,data),{access:'private',addRandomSuffix:false,contentType:'application/octet-stream',
  ...(etag?{allowOverwrite:true,ifMatch:etag}:{allowOverwrite:false})})
 return r.etag
}
async function exchange(params){
 const res=await fetch(login+'/v2/oauth/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
 body:new URLSearchParams({client_id:client,...params})})
 const data=await res.json()
 if(!res.ok)throw Object.assign(new Error('CCP'),{reason:['invalid_client','invalid_grant','invalid_scope','invalid_request'].includes(data.error)?data.error:'network'})
 const {payload:p}=await jwtVerify(data.access_token,jwks,{issuer:[login,login+'/','login.eveonline.com'],audience:client,algorithms:['RS256'],clockTolerance:5,requiredClaims:['sub','owner','name','exp','scp']})
 requireOk(Array.isArray(p.aud)&&p.aud.includes('EVE Online')&&/^CHARACTER:EVE:[1-9]\d+$/.test(p.sub)&&typeof p.owner==='string'&&p.owner.length&&typeof p.name==='string')
 if(!scopes.every(x=>(Array.isArray(p.scp)?p.scp:String(p.scp).split(' ')).includes(x)))throw Object.assign(new Error('Scopes'),{reason:'scope'})
 const refresh=data.refresh_token||params.refresh_token
 requireOk(refresh)
 return {name:p.name,cid:Number(p.sub.split(':')[2]),owner:p.owner,refresh,access:data.access_token}
}
const chars=d=>d.accounts.flatMap(a=>a.characters)
const indexPath=c=>'identity/'+hash(JSON.stringify([c.cid,c.owner]))
const label=x=>{requireOk(typeof x==='string'&&x.trim()&&x.length<=40);return x.trim()}
const language=x=>{requireOk(['en','fr','it','de','es','ru','pt','zh-CN'].includes(x));return x}
function profile(d,current){
 return {lang:d.lang,accounts:d.accounts.map(a=>({id:a.id,label:a.label,characters:a.characters.map(({id,cid,name,balance,counts,synced,failures,status})=>({id,cid,name,balance,counts,synced,failures,status,current:id===current}))}))}
}
async function dispatch(action,p,token){
 let uid,d,etag,current,previous,legacy=false
 const profilePath=user=>'v2/'+hash(user)+'.bin'
 async function load(user){
  uid=user
  let obj
  try{
   obj=await read(profilePath(uid))
   legacy=!obj
   if(legacy)obj=await read('profiles/'+uid)
  }catch{throw Object.assign(Error(),{reason:'storage_read'})}
  requireOk(obj,403);d=obj.data;etag=obj.etag;previous=structuredClone(d)
 }
 async function save(phase='profile'){
  const path=profilePath(uid)
  // First save copies the complete legacy record using create-only semantics.
  // Concurrent initializations must reconcile with the winning version.
  if(legacy){etag=null;legacy=false}
  for(let attempt=0;attempt<3;attempt++){
   try{
    etag=await write(path,d,etag)
    previous=structuredClone(d)
    return
   }catch(e){
    const reason=e.reason||'storage_write'
    if((!etag&&!previous)||attempt===2)throw Object.assign(e,{reason:reason+'_'+phase})
    await new Promise(resolve=>setTimeout(resolve,attempt?1800:550))
    const latest=await read(path).catch(()=>null)
    if(!latest)throw Object.assign(e,{reason:'storage_read_'+phase})
    if(isDeepStrictEqual(latest.data,d)){
     etag=latest.etag;previous=latest.data
     return
    }
    if(!isDeepStrictEqual(latest.data,previous)){
     // Sessions and preferences may change during a long ESI request.
     // Merge only this character, never replace a concurrent refresh.
     const prior=chars(previous).find(x=>x.id===p.id)
     const now=chars(latest.data).find(x=>x.id===p.id)
     if(action==='logout'&&previous.sessions[hash(token)]){
      previous=structuredClone(latest.data);d=latest.data
      delete d.sessions[hash(token)]
     }else if(action==='language'&&latest.data.sessions[hash(token)]>Date.now()&&latest.data.lang===previous.lang){
      previous=structuredClone(latest.data);d=latest.data;d.lang=language(p.lang)
     }else{
     if(!['sync','closed'].includes(action)||!prior||!now||
        !(latest.data.sessions[hash(token)]>Date.now())||!isDeepStrictEqual(prior,now))
      throw Object.assign(e,{reason:'storage_conflict_'+phase})
     const changed=chars(d).find(x=>x.id===p.id)
     previous=structuredClone(latest.data)
     d=latest.data
     Object.assign(now,changed)
     }
    }
    etag=latest.etag
   }
  }
 }
 if(token){
  const session=open('session',token)
  await load(session.uid)
  current=session.current
  requireOk(d.sessions[hash(token)]>Date.now()&&chars(d).some(c=>c.id===current&&c.status!=='transfer'),403)
 }
 if(action==='start'){
  let account=null,title=null
  if(token){
   if(p.account!=null){requireOk(d.accounts.some(a=>a.id===p.account));account=p.account}
   else title=label(p.label)
  }
  const state=id(),verifier=id()
  const nonce=seal('attempt',{state,verifier,account,title,lang:language(p.lang),bind:hash(token),until:Date.now()+600000})
  const q=new URLSearchParams({response_type:'code',client_id:client,redirect_uri:origin+'/callback',scope:scopes.join(' '),state,code_challenge:hash(verifier),code_challenge_method:'S256'})
  return {state,nonce,url:login+'/v2/oauth/authorize?'+q}
 }
 if(action==='finish'||action==='confirm'){
  let info
  if(action==='finish'){
   if(!p.nonce)return {error:'browser'}
   const pending=open('attempt',p.nonce)
   requireOk(pending.bind===hash(token)&&pending.state===p.state)
   if(p.denied)return {error:'denied'}
   requireOk(typeof p.code==='string'&&p.code.length)
   const {access,...c}=await exchange({grant_type:'authorization_code',code:p.code,code_verifier:pending.verifier})
   info={c,...pending,until:Date.now()+180000}
   if(token){
    const existing=d.accounts.find(a=>a.characters.some(x=>x.cid===c.cid&&x.owner===c.owner))
    const target=existing||d.accounts.find(a=>a.id===info.account||a.label===info.title)
    const reuse=!!target&&!existing&&info.account===null
    if(target)info.account=target.id
    const mapping=await read(indexPath(c))
    info.external=!!mapping&&mapping.data.uid!==uid
    info.destination=target?.label||info.title
    return {ticket:seal('confirm',info),name:c.name,label:info.destination,external:info.external,reuse}
   }
  }else{
   requireOk(token,403);info=open('confirm',p.ticket);requireOk(info.bind===hash(token),403)
  }
  const c=info.c,path=indexPath(c),index=await read(path)
  if(index){
   if(!token)await load(index.data.uid)
   else if((index.data.uid!==uid)!==!!info.external)return {error:'link_changed'}
  }else if(token&&info.external)return {error:'link_changed'}
  else if(!token){
   uid=id();d={accounts:[],lang:info.lang,sessions:{},next:1}
  }
  if(token&&info.external&&p.syncOnly!==true)return {error:'link_changed'}
  if(token&&info.account!=null&&!d.accounts.some(a=>a.id===info.account&&a.label===info.destination))return {error:'link_changed'}
  let person=chars(d).find(x=>x.cid===c.cid&&x.owner===c.owner)
  if(!person){
   let a=d.accounts.find(x=>x.id===info.account)
   if(!a){
    const name=info.title||c.name
    if(d.accounts.some(x=>x.label===name))return {error:'account_name'}
    a={label:name,id:d.next++,characters:[]};d.accounts.push(a)
   }
   person={id:d.next++};a.characters.push(person)
  }
  Object.assign(person,c,{status:''})
  if(!token){
   current=person.id
   const until=Date.now()+28800000
   token=seal('session',{uid,current,until})
   d.sessions=Object.fromEntries(Object.entries(d.sessions).filter(([,v])=>v>Date.now()).slice(-15))
   d.sessions[hash(token)]=until
  }
  const firstLogin=!index&&!etag
  if(!index&&!firstLogin)await write(path,{uid})
  await save()
  if(!index&&!etag)throw Error('Storage')
  if(firstLogin)await write(path,{uid})
  return {...profile(d,current),token,added:person.id}
 }
 requireOk(token,403)
 if(action==='logout'){delete d.sessions[hash(token)];await save();return {}}
 if(action==='language'){d.lang=language(p.lang);await save()}
 else if(action==='rename'){
  const a=d.accounts.find(x=>x.id===p.account);requireOk(a)
  const name=label(p.label);if(d.accounts.some(x=>x!==a&&x.label===name))return {error:'account_name'}
  a.label=name;await save()
 }else if(action==='orders')return orders(d,p.offset??0)
 else if(action==='sync'||action==='closed'){
  let c=chars(d).find(x=>x.id===p.id);requireOk(c&&c.refresh,403)
  try{
   const auth=await exchange({grant_type:'refresh_token',refresh_token:c.refresh})
   if(auth.owner!==c.owner||auth.cid!==c.cid){
    delete c.refresh;c.status='transfer';d.sessions={};await save();requireOk(false,403)
   }
   if(c.refresh!==auth.refresh){
    c.refresh=auth.refresh
    await save('refresh')
    c=chars(d).find(x=>x.id===p.id)
   }
   const snapshot=await download(c,auth.access)
   Object.assign(c,snapshot)
   c.status=c.failures.length?'partial':''
   if(!c.failures.length)c.synced=Math.floor(Date.now()/1000)
   else console.warn('EMA partial',c.failures.join(','))
  }catch(e){
   if(e.status===403||e.reason?.startsWith('storage_'))throw e
   c.status=e.reason==='invalid_grant'?'revoked':'error'
   await save('status')
   return {error:e.reason||'refresh_failed'}
  }
  await save('market')
 }else requireOk(action==='profile',403)
 return profile(d,current)
}
async function download(c,access){
 const headers={Authorization:'Bearer '+access,'X-Compatibility-Date':'2025-12-01','User-Agent':'EMA Cloud (https://eve-market-aggregator-cloud.vercel.app)'}
 const deadline=Date.now()+52000
 async function esi(path){
  const route=path.split('?')[0],tag='esi_'+route.replaceAll('/','_')+'_'
  for(let n=0;n<3;n++){
   const remaining=deadline-Date.now()
   if(remaining<500)throw Error(tag+'timeout')
   let res
   try{
    res=await fetch('https://esi.evetech.net/characters/'+c.cid+'/'+path,{headers,redirect:'error',signal:AbortSignal.timeout(Math.min(14000,remaining))})
    if(res.ok){
     const data=await res.json(),count=Number(res.headers.get('x-pages')||1)
     if((route==='wallet'?Number.isFinite(data):Array.isArray(data))&&Number.isInteger(count)&&count>=1)return [data,count]
     throw Error('format')
    }
   }catch{res=null}
   const status=res?.status||'timeout'
   await res?.body?.cancel()
   const retry=res?.headers.get('retry-after')
   const delay=retry?Number(retry)*1000:900*3**n+Math.random()*350
   if(n===2||![500,502,503,504,'timeout'].includes(status)||!Number.isFinite(delay)||delay<0||Date.now()+delay>=deadline)throw Error(tag+status)
   await new Promise(resolve=>setTimeout(resolve,delay))
  }
 }
 async function pages(path){
  const [rows,count]=await esi(path+'?page=1')
  for(let n=2;n<=count;n++){
   const [more,total]=await esi(path+'?page='+n)
   if(total!==count)throw Error('pagination')
   rows.push(...more)
  }
  return rows
 }
 async function trades(){
 const [transactions]=await esi('wallet/transactions')
 let before=Infinity,chunk=transactions
 while(chunk.length>=2500){
  const cursor=Math.min(...chunk.map(x=>x.transaction_id))
  requireOk(cursor<before);before=cursor
  ;[chunk]=await esi('wallet/transactions?from_id='+cursor)
  transactions.push(...chunk)
 }
 return transactions
 }
 const failures=[]
 async function readPart(path,task){
  try{return await task}
  catch(e){
   failures.push(/^esi_[a-z_]+_(?:[0-9]{3}|timeout)$/.test(e.message)?e.message:'esi_'+path.replaceAll('/','_')+'_incomplete')
   return null
  }
 }
 const [balance,active,closed,transactions,assets]=await Promise.all([
  readPart('wallet',esi('wallet').then(x=>x[0])),readPart('orders',esi('orders').then(x=>x[0])),
  readPart('orders/history',pages('orders/history')),readPart('wallet/transactions',trades()),readPart('assets',pages('assets'))
 ])
 const rows=new Map((c.rows||[]).filter(r=>active===null||r.mode!=='open').map(r=>[r.mode+r.ref,r]))
 for(const [mode,items] of [['open',active],['closed',closed],['trades',transactions]]){
  for(const x of items||[]){
   const trade=mode==='trades'
   if(x.is_corporation||(!trade&&x.is_corp)||trade&&x.is_personal===false)continue
   const ref=String(trade?x.transaction_id:x.order_id)
   rows.set(mode+ref,{mode,ref,character:c.id,date:trade?x.date:x.issued,buy:!!(trade?x.is_buy:x.is_buy_order),type:x.type_id,location:x.location_id,total:trade?x.quantity:x.volume_total,left:trade?0:x.volume_remain,price:trade?x.unit_price:x.price})
  }
 }
 const open=[...rows.values()].filter(r=>r.mode==='open')
 return {failures,balance:balance??c.balance??null,rows:[...rows.values()],counts:{assets:assets?.length??c.counts?.assets??null,
 buy:active===null?c.counts?.buy??null:open.filter(r=>r.buy).length,
 sell:active===null?c.counts?.sell??null:open.filter(r=>!r.buy).length}}
}
async function orders(d,offset){
 requireOk(Number.isSafeInteger(offset)&&offset>=0)
 const allRows=chars(d).flatMap(c=>c.rows||[])
 const rows=allRows.slice(offset,offset+3500),types={},places={}
 const next=offset+rows.length<allRows.length?offset+rows.length:null
 const ids=[...new Set(rows.flatMap(r=>[r.type,r.location]).filter(x=>x>0&&x<100000000))]
 const names=new Map()
 for(let n=0;n<ids.length;n+=500){
  try{
   const r=await fetch('https://esi.evetech.net/universe/names/',{method:'POST',headers:{'Content-Type':'application/json','User-Agent':'EMA Cloud (https://eve-market-aggregator-cloud.vercel.app)'},body:JSON.stringify(ids.slice(n,n+500)),signal:AbortSignal.timeout(6000)})
   if(r.ok)for(const e of await r.json())names.set(e.id,e.name)
  }catch{}
 }
 for(const r of rows){
  types[r.type]=[names.get(r.type)||'#'+r.type,null,'']
  places[r.location]=names.get(r.location)||'#'+r.location
 }
 return {rows,types,places,next,ready:!rows.length||names.size>0,missing:[]}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const ready=!!client&&key.length===32&&!!process.env.BLOB_READ_WRITE_TOKEN
 if(req.method==='GET'&&req.query.action==='health'){
  if(!ready)return res.status(503).json({ready:false})
  try{
   const path='health/probe-v1'
   let check=await read(path)
   if(!check){
    try{await write(path,{ok:true})}catch{}
    check=await read(path)
   }
   requireOk(check?.data.ok===true,503)
   const testPath='health/conditional-v2'
   let probe=await read(testPath)
   if(!probe){
    try{await write(testPath,{stage:1})}catch{}
    probe=await read(testPath)
   }
   if(probe?.data.stage===1){
    try{
     const updated=await write(testPath,{stage:2},probe.etag)
     await write(testPath,{stage:3},updated)
    }catch(e){return res.status(503).json({ready:false,storage:e.reason||'cas'})}
   }
   const large='health/market-v2'
   let step='init'
   try{
    let obj=await read(large)
    if(!obj){
     await write(large,{stage:1})
     obj=await read(large)
    }
    if(obj.data.stage===1){
     step='rows'
     const rows=Array.from({length:25000},(_,i)=>({mode:'trades',ref:String(i),character:1,date:new Date(1700000000000+i*5000).toISOString(),buy:i%2===0,type:i%150,location:60003760,total:i+1,left:0,price:i*2.35}))
     const tag=await write(large,{stage:2,accounts:[{characters:[{rows}]}]},obj.etag)
     step='check'
     requireOk((await read(large)).data.accounts[0].characters[0].rows.length===25000)
     step='reduce'
     await write(large,{stage:3},tag)
    }else if(obj.data.stage===2)await write(large,{stage:3},obj.etag)
   }catch(e){return res.status(503).json({step,error:e.reason||storageKind(e)})}
   const cas='health/cas-v3'
   let sample=await read(cas)
   if(!sample){
    try{await write(cas,{n:0})}catch{}
    sample=await read(cas)
   }
   for(let i=0;i<4&&sample.data.n<4;i++){
    try{await write(cas,{n:sample.data.n+1},sample.etag)}
    catch(e){return res.status(503).json({cas:e.reason,step:i})}
    sample=await read(cas)
   }
   const start=await dispatch('start',{lang:'fr'},'')
   const request=new URL(start.url)
   requireOk(request.searchParams.get('redirect_uri')===origin+'/callback'&&request.searchParams.get('client_id')===client)
   const keys=await fetch(login+'/oauth/jwks',{redirect:'error',signal:AbortSignal.timeout(7000)})
   if(!keys.ok||!(await keys.json()).keys.some(k=>k.kty==='RSA'))return res.status(503).json({ready:false,ccp:'unavailable'})
   return res.json({ready:true,callback:origin+'/callback',storage:'private',sso:'PKCE',updates:sample.data.n,marketProbe:true,ccpKeys:true,conditional:(await read(testPath))?.data.stage===3,scopes})
  }catch{return res.status(503).json({ready:false,storage:'unavailable'})}
 }
 try{
  requireOk(ready,503)
  requireOk(req.method==='POST'&&req.headers.origin===origin&&req.headers.host===origin.slice(8),403)
  requireOk(req.headers['content-type']?.startsWith('application/json')&&req.body&&JSON.stringify(req.body).length<8192)
  const auth=req.headers.authorization||''
  const token=auth.startsWith('Bearer ')?auth.slice(7):''
  const out=await dispatch(req.query.action,req.body,token)
  if(out.error)console.warn('EMA',out.error)
  res.json(out)
 }catch(e){
  if(e.reason){console.warn('EMA',e.reason);return res.json({error:e.reason})}
  console.warn('EMA request status',e.status||502)
  res.status([400,403,409,503].includes(e.status)?e.status:502).json({error:'network'})
 }
}
