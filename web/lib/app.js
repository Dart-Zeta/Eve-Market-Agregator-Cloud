import {origin,client,admins,keyState,cronSecret,release,functions} from './config.js'
import {store} from './store.js'
import {resealPage} from './blobstore.js'
import {id,hash,requireOk,fail,chars,seal,open} from './util.js'
import {login,scopes,exchange,revoke} from './sso.js'
import {download,due,pauseOf,resolve,whois,averages,locate,liquidity,bookOf,curveOf,marketOf} from './esi.js'
import {largest,dayOf} from './ledger.js'
import {regionOf} from './places.js'
import {study,unread,jita,amarr,plexItem} from '../valuation.js'
import {plan,shown,readAuto,saveAuto,maxDays,again} from './auto.js'
// Most items the map links to their places with pictures. The administrator can change it, for every player.
const mapUsual=8,mapMost=12,fitsMap=n=>Number.isInteger(n)&&n>=1&&n<=mapMost
async function mapItems(){const n=store.setting?await store.setting('map').catch(()=>null):null;return fitsMap(n)?n:mapUsual}
const session=28800000,pageSize=12000,feePage=10000,clientPage=20000
const label=x=>{requireOk(typeof x==='string'&&x.trim()&&x.trim().length<=40);return x.trim()}
// The last four came with batch 5. They are kept in "tongue", so that an earlier version of the page still finds a language it knows.
const recent=['is','nl','ko','ja','pl'],tongues=['en','fr','it','de','es','ru','pt','zh-CN',...recent],language=x=>{requireOk(tongues.includes(x));return x}
const speak=(d,x)=>{delete d.tongue;d.lang=x;if(recent.includes(x)){d.lang='en';d.tongue=x};return d}
// A name of the IANA list. None means EVE Time.
const zoneKnown=x=>{if(typeof x!=='string'||!/^[A-Za-z0-9_+/-]{1,64}$/.test(x))return false;try{new Intl.DateTimeFormat('en',{timeZone:x});return true}catch{return false}}
const same=(a,b)=>a.cid===b.cid&&a.owner===b.owner
function profile(d,current){
 // news: last release read. since: without one, the previous sign-in, where the list of changes starts.
 return {lang:d.tongue||d.lang,feedback:!!store.feedback,prefs:d.prefs||{},places:d.places||{},news:d.news??null,since:d.news==null?d.since??d.seen??0:null,admin:admins.has(chars(d).find(c=>c.id===current)?.cid),accounts:d.accounts.map(a=>({id:a.id,label:a.label,characters:a.characters.map(({id,cid,name,balance,counts,synced,failures,status,esi,looks,off,areas,known})=>({id,cid,name,balance,counts,synced,failures,status,off:!!off,known:known||[],areas:Object.entries(areas||{}).map(([place,[region,system]])=>[Number(place),region,system]),fresh:looks?.[0]||0,stocked:esi?.assets?.v?esi.assets.at:null,ordered:esi?.orders?.expires?[esi.orders.at,esi.orders.expires]:null,current:id===current}))}))}
}
// An EVE account holds three characters at most. CCP never says which account a character belongs to: the player does.
const full=a=>a.characters.filter(c=>c.status!=='transfer').length>=3
const unused=(d,name)=>{let x=name;for(let n=2;d.accounts.some(a=>a.label===x);n++)x=name+' '+n;return x}
// Add the character to the profile. Pure, so it can run again after a conflict.
function attach(d,info){
 const c=info.c
 if(info.account!=null&&info.destination&&!d.accounts.some(a=>a.id===info.account&&a.label===info.destination))return {error:'link_changed'}
 let person=chars(d).find(x=>same(x,c))
 if(!person){
  let a=d.accounts.find(x=>x.id===info.account)
  if(a&&full(a))return {error:'link_changed'}
  if(!a){
   const name=info.title||c.name
   if(d.accounts.some(x=>x.label===name))return {error:'account_name'}
   a={label:name,id:d.next++,characters:[]};d.accounts.push(a)
  }
  person={id:d.next++};a.characters.push(person)
 }
 Object.assign(person,c,{status:''});delete person.refused
 return {added:person.id}
}
// CCP may refuse an authorisation for a moment only: the automatic import asks again each day, for a week after the first refusal.
const refusedFor=7.5*86400000,trial=c=>!c.refused||Date.now()-c.refused<refusedFor
// Returns {state} when done (updated, partial or current), or {error}: why nothing new could be read.
export async function syncCharacter(uid,cid,guard=()=>{},manual=false){
 let c=chars(await store.load(uid)).find(x=>x.id===cid)
 requireOk(c,403)
 if(!c.refresh)return {error:c.status==='transfer'?'transfer':'invalid_grant'}
 if(!due(c))return {state:'current'}
 if(pauseOf(c)>Date.now())return {error:'esi_limited'}
 const at=(d,change)=>{guard(d);const x=chars(d).find(x=>x.id===cid);requireOk(x,403);return change(x)}
 let auth
 try{auth=await exchange({grant_type:'refresh_token',refresh_token:c.refresh})}
 catch(e){
  if(e.reason==='invalid_grant'){
   // Another device may just have replaced this token: keep the newer one.
   const used=c.refresh
   await store.update(uid,d=>at(d,x=>{if(x.refresh!==used||x.status==='revoked'&&x.refused)return false;x.status='revoked';x.refused??=Date.now()}))
  }
  return {error:e.reason||'refresh_failed'}
 }
 if(!same(auth,c)){
  await store.update(uid,d=>{const x=chars(d).find(x=>x.id===cid);if(x){delete x.refresh;x.status='transfer'}d.sessions={}})
  requireOk(false,403)
 }
 if(auth.refresh!==c.refresh||c.status==='revoked'){
  // Accepted again: the warning goes, even when the reading that follows fails.
  const {d}=await store.update(uid,d=>at(d,x=>{x.refresh=auth.refresh;if(x.status==='revoked')x.status='';delete x.refused}))
  c=chars(d).find(x=>x.id===cid)
 }
 const snap={...await download(c,auth.access),manual}
 if(snap.failures.length){console.warn('EMA partial',snap.failures.join(','));for(const f of snap.failures)await store.event(f)}
 if(snap.seen){snap.areas=await locate(snap.seen,c.areas);delete snap.seen}
 const unnamed=await store.unnamed(uid,cid,snap.trades||[])
 // Without an answer the import continues: the client is kept and its name is asked again next time.
 if(unnamed.length)snap.people=await whois(unnamed)
 snap.prices=await averages()
 // Never a reason to fail: without an answer, the weekly record keeps the player's own sales only.
 const main=largest(c,snap);if(main.length)snap.market=await liquidity(main,6000)
 await store.saveSync(uid,cid,snap,guard)
 return {state:snap.failures.length?'partial':'updated'}
}
// Prices of the day for what the players hold: the cheapest sell order in the station of the item, in Jita and in Amarr, read together.
// Only an item type and a region are sent to CCP. The largest values come first, and one answer serves every player.
// What could not be read before "until" keeps CCP's average price, and is asked again at the next call. Returns the number of lines left.
const forge=10000002,domain=10000043
export async function quote(uids,until,guard=()=>{}){
 const days=[...new Set([dayOf(Date.now()-7200000),dayOf(Date.now())])],wanted=new Map(),found=new Map(),owners=[]
 for(const uid of uids){
  let d;try{d=await store.load(uid)}catch{continue}
  const areas=new Map(chars(d).flatMap(c=>Object.entries(c.areas||{}).map(([place,[region]])=>[Number(place),region]))),region=place=>regionOf(place)||areas.get(place)
  let any=false
  for(const [day,,r] of await store.worth(uid,chars(d).map(c=>c.id),days[0]))if(days.includes(day))for(const l of r.l)if(unread(l)){
   any=true;const value=(l[2]+l[3])*l[4]
   for(const x of new Set([[6,forge],[9,region(l[1])],[12,domain]].filter(([n])=>l[n]==null).map(([,area])=>marketOf(l[0],area))))if(x){const k=x+'/'+l[0];wanted.set(k,Math.max(value,wanted.get(k)||0))}
  }
  if(any)owners.push([uid,region])
 }
 const queue=[...wanted].sort((x,y)=>y[1]-x[1]).map(x=>x[0])
 await Promise.all(Array.from({length:12},async()=>{for(let k;Date.now()<until&&(k=queue.shift());){const [region,type]=k.split('/').map(Number),book=await bookOf(region,type);if(book)found.set(k,book)}}))
 let left=0
 for(const [uid,region] of owners)try{
  let mine=0
  await store.fillWorth(uid,days,r=>{
   let any=false
   for(const l of r.l)if(unread(l)){
    const look=(n,area,place)=>{
     if(l[n+1]!=null)return
     // A place in space or an unknown structure has no public market.
     const book=area?found.get(marketOf(l[0],area)+'/'+l[0]):new Map();if(!book)return
     const [sell=null,orders=0,buy=null]=book.get(l[0]===plexItem?0:place)||[];l[n]=sell;l[n+1]=orders;l[n+2]=buy&&Number(buy.toPrecision(5));any=true
    }
    look(5,forge,jita);look(8,region(l[1]),l[1]);look(11,domain,amarr);if(unread(l))mine++
   }
   return any
  },guard)
  left+=mine
 }catch(e){console.warn('EMA prices',e.reason||'failed')}
 return left
}
// Cheapest competitor of every open sell order read since its last comparison: same item, same station, whatever the profile owns left out.
// Only an item type and a region are sent to CCP, the largest values first. A market read less than 5 minutes ago serves again, and counts as read with the import.
// Returns the number of orders left, asked again after the next import.
export async function compare(uids,until,guard=()=>{}){
 const wanted=new Map(),found=new Map(),owners=[]
 for(const uid of uids){
  let d,all;try{d=await store.load(uid);all=await store.selling(uid)}catch{continue}
  const people=new Map(chars(d).map(c=>[c.id,c])),areas=new Map(chars(d).flatMap(c=>Object.entries(c.areas||{}).map(([place,[region]])=>[Number(place),region])))
  const list=all.map(r=>({...r,ordered:people.get(r.character)?.esi?.orders?.at||0})).filter(r=>r.compared<r.ordered).map(r=>({...r,key:marketOf(r.type,r.region||regionOf(r.location)||areas.get(r.location))+'/'+r.type}))
  for(const r of list)if(!r.key.startsWith('undefined'))wanted.set(r.key,Math.max(r.left*r.price,wanted.get(r.key)||0))
  if(list.length)owners.push([uid,list,new Set(all.map(r=>r.ref))])
 }
 const queue=[...wanted].sort((x,y)=>y[1]-x[1]).map(x=>x[0])
 await Promise.all(Array.from({length:12},async()=>{for(let k;Date.now()<until&&(k=queue.shift());){const book=await bookOf(...k.split('/').map(Number));if(book)found.set(k,book)}}))
 let left=0
 for(const [uid,list,own] of owners)try{
  const out={}
  for(const r of list){
   const book=found.get(r.key),known=!r.key.startsWith('undefined');if(known&&!book){left++;continue}
   const place=r.type===plexItem?0:r.location,there=book?.get(place)
   // A player structure CCP lists no order for: its market is not public.
   const price=!known||!there&&place>1e12?-1:(there?.[3]||[]).reduce((low,[x,ref])=>own.has(ref)||low&&low<=x?low:x,0)
   ;(out[r.character]??={})[r.ref]=[price,Math.max(book?.at||0,r.ordered)]
  }
  if(Object.keys(out).length)await store.saveRivals(uid,out,guard)
 }catch(e){console.warn('EMA competitors',e.reason||'failed')}
 return left
}
// The market around the items asked by the advice on open orders and by the trial screens of the administration: [type, place, buy, own price or 0].
// Answers, in the same order, null when nothing could be read, or {best, ahead, orders, sell, open, at}: best price of the others on that side, quantity and number
// of their orders with a better price than the own one, their lowest sell price. open is false where CCP lists no order at all, as in a private structure.
const marketItems=list=>{const whole=x=>Number.isSafeInteger(x)&&x>0;return Array.isArray(list)&&list.length<=100&&list.every(x=>Array.isArray(x)&&x.length===4&&whole(x[0])&&x[0]<2147483648&&whole(x[1])&&typeof x[2]==='boolean'&&Number.isFinite(x[3])&&x[3]>=0)}
export async function around(uid,d,list,until){
 const own=new Set(await store.standing(uid)),areas=new Map(chars(d).flatMap(c=>Object.entries(c.areas||{}).map(([place,[region]])=>[Number(place),region])))
 const key=([type,place])=>{const area=marketOf(type,regionOf(place)||areas.get(place));return area&&area+'/'+type},found=new Map(),queue=[...new Set(list.map(key).filter(Boolean))]
 await Promise.all(Array.from({length:12},async()=>{for(let k;Date.now()<until&&(k=queue.shift());){const book=await bookOf(...k.split('/').map(Number));if(book)found.set(k,book)}}))
 return list.map(x=>{
  const [type,place,buy,price]=x,k=key(x),book=found.get(k);if(k&&!book)return null
  const there=book?.get(type===plexItem?0:place),others=n=>(there?.[n]||[]).filter(o=>!own.has(o[1])),side=others(buy?4:3),pick=(a,way)=>a.length?a.reduce((v,o)=>way*o[0]>way*v?o[0]:v,a[0][0]):0
  const better=price?side.filter(o=>buy?o[0]>price:o[0]<price):[]
  return {best:pick(side,buy?1:-1),ahead:better.reduce((n,o)=>n+o[2],0),orders:better.length,sell:pick(others(3),-1),open:!!k&&(!!there||place<1e12),at:book?.at||0}
 })
}
export async function dispatch(action,p,token){
 let uid,current,d
 const guard=x=>{requireOk(x.sessions[hash(token)]>Date.now()&&chars(x).some(c=>c.id===current&&c.status!=='transfer'),403)}
 if(token)try{
  const s=open('session',token);uid=s.uid;current=s.current
  if(action==='names'){
   requireOk(Array.isArray(p.ids)&&p.ids.length<=1000&&p.ids.every(x=>Number.isSafeInteger(x)&&x>0&&x<100000000))
   return {names:await resolve([...new Set(p.ids)])}
  }
  d=await store.load(uid)
  guard(d)
 }catch(e){
  // Only a dead session clears the cookie, never a refused request.
  if(e.status===403)e.session=true
  throw e
 }
 if(action==='start'){
  let account=null,title=null
  if(token){
   if(p.account!=null){requireOk(d.accounts.some(a=>a.id===p.account));account=p.account}
   else if(p.label!=null)title=label(p.label)
  }
  const state=id(),verifier=id()
  const nonce=seal('attempt',{state,verifier,account,title,lang:language(p.lang),bind:hash(token),until:Date.now()+600000})
  const q=new URLSearchParams({response_type:'code',client_id:client,redirect_uri:origin+'/callback',scope:scopes.join(' '),state,code_challenge:hash(verifier),code_challenge_method:'S256'})
  return {state,nonce,url:login+'/v2/oauth/authorize?'+q}
 }
 if(action==='finish'){
  if(!p.nonce)return {error:'browser'}
  const pending=open('attempt',p.nonce)
  requireOk(pending.bind===hash(token)&&pending.state===p.state)
  if(p.denied)return {error:'denied'}
  requireOk(typeof p.code==='string'&&p.code.length)
  const {access,...c}=await exchange({grant_type:'authorization_code',code:p.code,code_verifier:pending.verifier})
  const info={c,account:pending.account,title:pending.title}
  if(token){
   const existing=d.accounts.find(a=>a.characters.some(x=>same(x,c)))
   // Without a chosen name, the character's name is used and never joins another account by accident.
   if(!existing&&info.account==null&&!info.title)info.title=unused(d,c.name)
   let target=existing||d.accounts.find(a=>a.id===info.account||a.label===info.title),refused
   // No room left in the account asked for: the character gets an account of its own, and the page says so.
   if(!existing&&target&&full(target)){refused=target.label;target=undefined;info.account=null;info.title=unused(d,c.name)}
   const reuse=!!target&&!existing&&info.account===null
   if(target)info.account=target.id
   const owner=await store.identity(c)
   info.external=!!owner&&owner!==uid
   info.destination=target?.label||info.title
   return {ticket:seal('confirm',{...info,bind:hash(token),until:Date.now()+180000}),name:c.name,label:info.destination,external:info.external,reuse,...(refused&&{full:refused})}
  }
  // The identity is reserved first: two simultaneous logins share one profile.
  uid=await store.identity(c)||await store.claim(c,id())
  let session_,added
  const until=Date.now()+session
  const {d:saved}=await store.update(uid,x=>{
   if(!x.accounts.length){x.news??=release;x.joined??=Date.now()}
   else if(x.news==null)x.since??=x.seen||0
   const r=attach(x,info.account==null?{c}:info)
   if(r.error)throw fail(r.error)
   added=current=r.added
   session_??=seal('session',{uid,current,until})
   // Counted once, even when a write is confirmed late and runs again.
   if(!x.sessions[hash(session_)]){x.signins=(x.signins||0)+1;x.signinsFrom??=Date.now()}
   x.sessions=Object.fromEntries(Object.entries(x.sessions).filter(([,v])=>v>Date.now()).slice(-15))
   x.sessions[hash(session_)]=until
   x.seen=Date.now()
  },speak({accounts:[],sessions:{},next:1},pending.lang))
  return {...profile(saved,current),token:session_,added}
 }
 requireOk(token,403)
 if(action==='confirm'){
  const info=open('confirm',p.ticket)
  requireOk(info.bind===hash(token),403)
  const owner=await store.identity(info.c)
  if((!!owner&&owner!==uid)!==!!info.external||info.external&&p.syncOnly!==true)return {error:'link_changed'}
  const check=attach(structuredClone(d),info)
  if(check.error)return check
  if(!owner&&await store.claim(info.c,uid)!==uid)return {error:'link_changed'}
  const {d:saved,out}=await store.update(uid,x=>{guard(x);const r=attach(x,info);if(r.error)throw fail(r.error);return r})
  return {...profile(saved,current),added:out.added}
 }
 if(action==='logout'){await store.update(uid,x=>{delete x.sessions[hash(token)]});return {end:true}}
 if(action==='logout-all'){await store.update(uid,x=>{x.sessions={}});return {end:true}}
 if(action==='language')return profile((await store.update(uid,x=>{guard(x);speak(x,language(p.lang))})).d,current)
 if(action==='prefs'){
  // Display choices of the player: time zone, method of the forecast (own sales, market or combined; market alone was a yes or no before batch 21), blocks of the Stock screen (EVE categories, -1 for the total) and of Valorisation (worthShown, worthSpots), places of the advice (tipSpots), rows per page and main hubs of the profit centres. A list the page does not send stays as it is.
  requireOk((p.zone==null||zoneKnown(p.zone))&&(p.market==null||typeof p.market==='boolean')&&(p.forecast==null||['own','market','combined'].includes(p.forecast)))
  const numbers=(x,low,high)=>Array.isArray(x)&&x.length<=100&&x.every(n=>Number.isSafeInteger(n)&&n>=low&&n<high)
  requireOk([10,50,100].includes(p.rows)&&[p.hubs,p.worthSpots,p.tipSpots].every(x=>x==null||numbers(x,1,Infinity))&&(p.blocks===null||numbers(p.blocks,-1,1000000))&&(p.worthShown==null||numbers(p.worthShown,0,1000000)))
  const {d:saved}=await store.update(uid,x=>{guard(x);const lists=Object.fromEntries(['hubs','worthShown','worthSpots','tipSpots'].map(k=>[k,p[k]===undefined?x.prefs?.[k]:p[k]]).filter(l=>l[1]).map(([k,l])=>[k,[...new Set(l)]])),zone=p.zone===undefined?x.prefs?.zone:p.zone,was=x.prefs?.forecast||(x.prefs?.market?'market':'own'),way=p.forecast??(p.market?'market':p.market===false&&was==='market'?'own':was);x.prefs={blocks:p.blocks&&[...new Set(p.blocks)],rows:p.rows,...lists,...zone&&{zone},...way!=='own'&&{forecast:way},...way==='market'&&{market:true}}})
  return {prefs:saved.prefs}
 }
 if(action==='places'){
  // Names the player gives to player structures. Kept in the sealed profile, for this player only. No name: back to the original one.
  const list=Object.entries(p.places&&typeof p.places==='object'&&!Array.isArray(p.places)?p.places:requireOk(false)).map(([id,name])=>{
   requireOk(/^\d{13,16}$/.test(id)&&Number.isSafeInteger(+id)&&+id>1e12&&(name==null||typeof name==='string'&&name.length<=200))
   const clean=(name||'').replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/g,' ').trim();requireOk(name==null||clean.length>0&&clean.length<=60)
   return [id,clean]
  })
  requireOk(list.length>0&&list.length<=200)
  return profile((await store.update(uid,x=>{
   guard(x);const places={...x.places};for(const [id,name] of list)if(name)places[id]=name;else delete places[id]
   requireOk(Object.keys(places).length<=200);x.places=places
  })).d,current)
 }
 if(action==='rename'){
  const name=label(p.label)
  const {d:saved}=await store.update(uid,x=>{
   guard(x)
   const a=x.accounts.find(a=>a.id===p.account);requireOk(a)
   if(x.accounts.some(b=>b!==a&&b.label===name))throw fail('account_name')
   a.label=name
  })
  return profile(saved,current)
 }
 if(action==='auto-character'){
  // Import wanted or not by the player, automatic and on demand. Off is stored, on is the absence of the mark.
  requireOk(typeof p.on==='boolean')
  const {d:saved}=await store.update(uid,x=>{
   guard(x)
   const c=chars(x).find(c=>c.id===p.id);requireOk(c)
   if(p.on)delete c.off;else c.off=true
  })
  return profile(saved,current)
 }
 if(action==='orders'){
  const {rows,next,version}=await store.page(uid,d,p.from??null,pageSize)
  return {rows,next,version}
 }
 if(action==='prices')return {prices:await averages()}
 if(action==='market'){
  const whole=x=>Number.isSafeInteger(x)&&x>0
  requireOk(Array.isArray(p.items)&&p.items.length<=20&&p.items.every(x=>whole(x?.type)&&whole(x.place)&&whole(x.region)&&x.region>=10000000&&x.region<20000000&&x.price>0&&Array.isArray(x.own)&&x.own.length<=400&&x.own.every(r=>typeof r==='string'&&r.length<=20)))
  return {market:await liquidity(p.items)}
 }
 if(action==='news'){
  requireOk(Number.isSafeInteger(p.last)&&p.last>0&&p.last<=release)
  await store.update(uid,x=>{guard(x);if(x.news>=p.last)return false;x.news=p.last;delete x.since})
  return {}
 }
 if(action==='used'){
  // Screens and functions used since the last message: a name of the list, on the phone view or not, how many times.
  requireOk(Array.isArray(p.items)&&p.items.length>0&&p.items.length<=2*functions.length&&p.items.every(x=>Array.isArray(x)&&x.length===3&&functions.includes(x[0])&&typeof x[1]==='boolean'&&Number.isSafeInteger(x[2])&&x[2]>0&&x[2]<=1000))
  await store.use?.(uid,p.items,guard)
  return {}
 }
 if(action.startsWith('feedback')){
  // Read by every signed-in player. "heard": last time this profile opened the list.
  requireOk(store.feedback)
  const master=admins.has(chars(d).find(c=>c.id===current)?.cid)
  if(action==='feedback-news')return {unread:await store.feedback.news(uid,d.heard)}
  if(action==='feedback'){
   const from=p.from??0;requireOk(Number.isSafeInteger(from)&&from>=0&&[10,50,100].includes(p.size??10))
   const {read,...list}=await store.feedback.list(uid,from,p.size??10,p.lang==null?null:language(p.lang))
   if(!from)await store.update(uid,x=>{guard(x);x.heard=read})
   return list
  }
  if(action==='feedback-write'){await store.feedback.write(uid,master,p);return {}}
  if(action==='feedback-vote'){await store.feedback.vote(uid,p);return {}}
  if(action==='feedback-delete'){await store.feedback.remove(uid,master,p);return {}}
  if(action==='feedback-name'){requireOk(!master&&p.name!=null);return {name:await store.feedback.rename(uid,p.name)}}
 }
 if(action==='extras'){const part=await store.extras(uid,d,p.from??null,feePage);return p.from==null?{...part,mapItems:await mapItems()}:part}
 if(action==='ledger')return store.ledger(uid,d,p.from??null,feePage)
 if(action==='worth'){
  // Valuation of the stock of some characters over 7, 30 or 90 days, or since the first record (0).
  const own=new Set(chars(d).map(c=>c.id));requireOk([0,7,30,90].includes(p.days)&&Array.isArray(p.characters)&&p.characters.length<=own.size&&p.characters.every(x=>own.has(x)))
  // Items and places chosen on the screen. None: everything.
  const chosen=x=>x==null||Array.isArray(x)&&x.length<=5000&&x.every(n=>Number.isSafeInteger(n)&&n>0);requireOk(chosen(p.types)&&chosen(p.places))
  const back=n=>dayOf(Date.now()-n*86400000)
  return study(await store.worth(uid,p.characters,p.days?back(p.days+7):''),p.days?back(p.days):'',{types:p.types,places:p.places})
 }
 if(action==='rivals-read'){const left=await compare([uid],Date.now()+45000,guard);return {left,rivals:(await store.extras(uid,await store.load(uid),null,1)).rivals}}
 if(action==='order-prices'){
  // Advice on open orders: only for what the player has an open order on. Anything else gets no answer, so nobody can read CCP's market through EMA.
  requireOk(marketItems(p.items));const own=new Set((await store.offers(uid)).map(x=>x.join()))
  const asked=p.items.filter(x=>own.has(x.slice(0,3).join())),found=asked.length?await around(uid,d,asked,Date.now()+45000):[],by=new Map(asked.map((x,n)=>[x,found[n]]))
  return {market:p.items.map(x=>by.get(x)??null)}
 }
 if(action==='nests')return {nests:await store.nests(uid,chars(d).map(c=>c.id))}
 if(action==='worth-read')return {left:await quote([uid],Date.now()+45000,guard)}
 if(action==='price-history'){
  // As the Price History screen of the game: by region, never by station.
  const whole=x=>Number.isSafeInteger(x)&&x>0;requireOk(whole(p.type)&&p.type<2147483648&&(p.place==null||whole(p.place)))
  const local=p.place==null?null:regionOf(p.place)||chars(d).map(c=>c.areas?.[p.place]?.[0]).find(Boolean),regions=[...new Set([marketOf(p.type,forge),...local?[marketOf(p.type,local)]:[]])]
  const [names,...lists]=await Promise.all([resolve(regions),...regions.map(r=>curveOf(r,p.type))])
  return {curves:regions.map((r,n)=>({region:r,name:names[r]||'#'+r,days:lists[n]}))}
 }
 if(action==='clients'){
  const all=Object.entries(await store.clients(uid,d)).flatMap(([c,list])=>list.map((x,n)=>[Number(c),n,...x.slice(0,4)])),start=p.from??0
  requireOk(Number.isSafeInteger(start)&&start>=0)
  return {clients:all.slice(start,start+clientPage),next:start+clientPage<all.length?start+clientPage:null}
 }
 if(action==='sync'){
  const {error,state}=await syncCharacter(uid,p.id,guard,true)
  if(error)return {error}
  return {...profile(await store.load(uid),current),state}
 }
 if(action==='move'){
  // To another account of the profile, or to a new one (account null). The character keeps its number, so all its history follows.
  requireOk(p.account===null||Number.isSafeInteger(p.account))
  const {d:saved}=await store.update(uid,x=>{
   guard(x)
   const from=x.accounts.find(a=>a.characters.some(c=>c.id===p.id));requireOk(from)
   const c=from.characters.find(c=>c.id===p.id)
   let to
   if(p.account===null){requireOk(from.characters.length>1);to={label:unused(x,c.name),id:x.next++,characters:[]};x.accounts.push(to)}
   else{to=x.accounts.find(a=>a.id===p.account);requireOk(to&&to!==from);if(full(to))throw fail('account_full')}
   from.characters=from.characters.filter(y=>y!==c);to.characters.push(c)
   x.accounts=x.accounts.filter(a=>a.characters.length)
  })
  return profile(saved,current)
 }
 if(action==='unlink'){
  const c=chars(d).find(x=>x.id===p.id)
  requireOk(c&&c.id!==current)
  await store.forget(uid,c)
  const {d:saved}=await store.update(uid,x=>{
   guard(x)
   for(const a of x.accounts)a.characters=a.characters.filter(y=>y.id!==c.id)
   x.accounts=x.accounts.filter(a=>a.characters.length)
  })
  await revoke(c.refresh)
  return profile(saved,current)
 }
 if(action==='erase'){
  // Data of every character of one account. The account, its names and its authorisations stay.
  requireOk(p.confirm===true&&d.accounts.some(a=>a.id===p.account))
  return profile((await store.erase(uid,p.account,guard)).d,current)
 }
 if(action==='delete'){
  requireOk(p.confirm===true)
  const people=chars(d)
  await store.remove(uid,people)
  await Promise.all(people.map(c=>revoke(c.refresh)))
  return {end:true}
 }
 if(action==='restore'){
  // Lines of the player's own export. Existing lines always win.
  const text=(x,re)=>{requireOk(typeof x==='string'&&re.test(x));return x}
  const number=(x,max=1e15)=>{requireOk(typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max);return x}
  const whole=(x,max)=>{requireOk(Number.isSafeInteger(number(x,max)));return x}
  const day=x=>{requireOk(!Number.isNaN(Date.parse(x)));return text(x,/^\d{4}-\d\d-\d\d(T[\d:.]+Z)?$/)}
  const name=x=>{requireOk(typeof x==='string'&&x.length>0&&x.length<=100);return x}
  const who=x=>{requireOk(Array.isArray(x)&&x.length===4);return [whole(x[0]),name(x[1]),whole(x[2]),name(x[3])]}
  const was=x=>{requireOk(Array.isArray(x)&&x.length<=100);return x.map(v=>{requireOk(Array.isArray(v)&&v.length===2);return [day(v[0]),number(v[1])]})}
  requireOk(Array.isArray(p.rows)&&p.rows.length<=3000)
  const rows=p.rows.map(r=>{requireOk(r&&typeof r==='object');return {mode:text(r.mode,/^(trades|closed)$/),ref:text(r.ref,/^\d{1,20}$/),date:day(r.date),buy:r.buy===true,type:whole(r.type,2147483647),location:whole(r.location),total:whole(r.total),left:whole(r.left),price:number(r.price),...(r.mode==='closed'&&r.state!=null?{state:text(r.state,/^(cancelled|expired|unknown)$/)}:{}),
   ...(r.mode==='closed'&&r.was!=null?{was:was(r.was)}:{}),...(r.mode==='closed'&&r.range!=null?{range:text(r.range,/^[a-z0-9]{1,12}$/)}:{}),...(r.mode==='trades'&&r.who!=null?{who:who(r.who)}:{})}})
  return {restored:(await store.addRows(uid,p.id,rows,guard)).out||0}
 }
 if(action.startsWith('admin-')){
  requireOk(admins.has(chars(d).find(c=>c.id===current)?.cid),403)
  if(action==='admin-status')return {...await store.stats(),storage:store.kind,keys:keyState,auto:{configured:cronSecret.length>=16,adjustable:!!store.setting,...await shown()},map:{adjustable:!!store.setting,items:await mapItems(),most:mapMost},region:process.env.VERCEL_REGION||'',commit:(process.env.VERCEL_GIT_COMMIT_SHA||'').slice(0,7)}
  if(action==='admin-players'){
   // Names and visits only: no order, price, balance or token. The profiles of the administrators are left out, except for the report of the daily import (everyone).
   const {items,unreadable,next}=await store.players(p.cursor),results=(await readAuto()).run?.results||{}
   return {unreadable,next,players:items.filter(({d})=>p.everyone===true||!chars(d).some(c=>admins.has(c.cid))).map(({ref,d,lines})=>({ref:seal('admin-player',{ref,until:Date.now()+3600000}),lines,signins:d.signins||0,signinsFrom:d.signinsFrom||null,seen:d.seen||null,joined:d.joined||null,reset:d.reset||null,
    sessions:Object.values(d.sessions).filter(v=>v>Date.now()).length,
    accounts:d.accounts.map(a=>({label:a.label,characters:a.characters.map(({id,cid,name,synced,status})=>({cid,name,synced:synced||null,status:status||'',auto:results[ref]?.[id]||null}))}))}))}
  }
  if(action==='admin-look'){
   // Opening of the list of players, kept in the administrator's own profile. from: a player who joined after it is new.
   // at: last reading of the list. A reading within half an hour, or a page just reloaded (keep), stays on the same reference.
   requireOk(p.keep==null||Number.isSafeInteger(p.keep)&&p.keep>0)
   const {d:saved}=await store.update(uid,x=>{
    guard(x);const now=Date.now(),was=x.look
    x.look={at:now,from:!was?now:p.keep!=null&&p.keep<=was.at?p.keep:now-was.at<1800000?was.from:was.at}
   })
   return {from:saved.look.from}
  }
  if(action==='admin-usage'){
   if(!store.usage)return {now:Date.now(),days:null}
   await store.measure()
   return {now:Date.now(),...await store.usage()}
  }
  if(action==='admin-functions')return store.functions?store.functions():{since:null,spans:null}
  if(action==='admin-languages'){
   // Totals only: players per language, all of them and those seen within 30 days. The profiles of the administrators are left out.
   const list=Object.fromEntries(tongues.map(x=>[x,[0,0]])),from=Date.now()-30*86400000;let cursor=null
   do{
    const page=await store.players(cursor)
    for(const {d} of page.items)if(!chars(d).some(c=>admins.has(c.cid))){const n=list[d.tongue||d.lang]||list.en;n[0]++;if(d.seen>from)n[1]++}
    cursor=page.next
   }while(cursor)
   return {list}
  }
  if(action==='admin-auto'){
   requireOk(store.setting&&typeof p.on==='boolean'&&Number.isInteger(p.days)&&p.days>=1&&p.days<=maxDays)
   await saveAuto({on:p.on,days:p.days})
   console.log('EMA admin automatic import',p.on?'on':'off',p.days)
   return {auto:await shown()}
  }
  if(action==='admin-map'){
   requireOk(store.setting&&fitsMap(p.items))
   await store.saveSetting('map',p.items);console.log('EMA admin map items',p.items)
   return {items:await mapItems()}
  }
  if(action==='admin-corporations'){
   // Public names, read from CCP when the administrator opens the list. Nothing is stored.
   requireOk(Array.isArray(p.ids)&&p.ids.length<=500&&p.ids.every(x=>Number.isSafeInteger(x)&&x>0))
   const found=p.ids.length?await whois([...new Set(p.ids)]):{}
   return {corporations:Object.fromEntries(Object.entries(found).filter(([,x])=>x?.[2]).map(([cid,x])=>[cid,x[2]]))}
  }
  if(action==='admin-market'){
   // Trial screens. The administrator's own items and orders only: nothing about a player is read or sent back.
   requireOk(marketItems(p.items))
   return {market:p.items.length?await around(uid,d,p.items,Date.now()+45000):[]}
  }
  if(action==='admin-reset'){
   requireOk(p.confirm===true&&typeof p.ref==='string')
   await store.resetHistory(open('admin-player',p.ref).ref)
   console.log('EMA admin history reset')
   return {done:true}
  }
  if(action==='admin-backup')return store.backup(p.cursor)
  if(action==='admin-reseal'){
   requireOk(keyState.v2==='active')
   const blob=await resealPage(p.cursor)
   return blob.next||store.kind==='blob'?blob:{...blob,database:(await store.reseal()).changed}
  }
  if(action==='admin-migrate'){requireOk(store.kind==='postgres');return store.migrate()}
 }
 requireOk(action==='profile',403)
 return profile(d,current)
}
// Automatic import: accounts used in the last 60 days, characters not read for 20 hours.
export async function daily(budget=240000){
 // Measured even when the automatic import is off. A failure never stops the import.
 await store.measure?.().catch(e=>console.warn('EMA usage',e.reason||'failed'))
 const {on,run:last,due:now,retry,cycle}=await plan()
 if(!now)return {skipped:on?'not_due':'off'}
 const stop=Date.now()+budget,done={updated:0,partial:0,current:0,failed:0,revoked:0,transfer:0,inactive:0,off:0,left:0,unreadable:0}
 const run={started:Date.now(),finished:null,cycle,results:{}}
 await store.saveSetting?.('run',run)
 const all=[]
 for await(const uid of store.profiles())all.push(uid)
 all.sort(()=>Math.random()-.5)
 let refused=false
 for(const uid of all){
  let d
  try{d=await store.load(uid)}catch{done.unreadable++;continue}
  const ref=hash(uid),before=retry&&last.results[ref]||{},results=run.results[ref]={}
  const seen=d.seen||Math.max(0,...Object.values(d.sessions),...chars(d).map(c=>(c.synced||0)*1000))
  for(const c of chars(d)){
   const state=before[c.id]&&![...again,'off','revoked'].includes(before[c.id])?before[c.id]:await one(uid,c,seen)
   results[c.id]=state;done[state]++
  }
 }
 // Market prices once every character is read, so that they never delay an import.
 done.uncompared=await compare(all,Math.min(Math.max(stop,Date.now())+12000,stop+15000)).catch(()=>-1)
 done.unpriced=await quote(all,Math.min(Math.max(stop,Date.now())+25000,stop+35000)).catch(()=>-1)
 await store.saveSetting?.('run',{...run,finished:Date.now(),pending:refused||Object.values(run.results).some(r=>Object.values(r).some(x=>again.includes(x)))})
 return done
 async function one(uid,c,seen){
  if(c.off)return 'off'
  if(!c.refresh||c.status==='transfer')return 'transfer'
  if(c.status==='revoked'&&!trial(c))return 'revoked'
  if(seen<Date.now()-60*86400000)return 'inactive'
  if(c.status!=='revoked'&&(c.synced||0)*1000>Date.now()-20*3600000)return 'current'
  if(Date.now()>stop)return 'left'
  try{
   const {state,error}=await syncCharacter(uid,c.id)
   if(error==='invalid_grant')refused=true
   return state||({invalid_grant:'revoked',transfer:'transfer'}[error]||'failed')
  }catch(e){return e.status===403?'transfer':'failed'}
 }
}
