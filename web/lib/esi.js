import {origin} from './config.js'
import {requireOk,wait} from './util.js'
const base='https://esi.evetech.net/'
const agent={'User-Agent':'EMA-Cloud/1.0 ('+origin+')','X-Compatibility-Date':'2026-11-19'}
const routes=['wallet','orders','orders/history','wallet/transactions','wallet/journal','assets']
export const taxes=new Set(['brokers_fee','transaction_tax','market_provider_tax','market_security_tax'])
// These routes keep more than before: a character read by an older version is read again once.
const format={orders:4,'orders/history':4,'wallet/transactions':2,'wallet/journal':3,assets:3}
const knownOf=(c,route)=>{const k=c.esi?.[route];return format[route]&&k?.v!==format[route]?undefined:k}
// CCP blocks the whole application, so every request of this instance waits.
let pausedUntil=0
// For the checks: forget the pause and the prices kept in memory.
export const resetPause=()=>{pausedUntil=0;market={until:0,prices:null};histories.clear();offered.clear();historyPause=0;historyCalls=[];books.clear();curves.clear()}
export const due=c=>routes.some(r=>!(knownOf(c,r)?.expires>Date.now()))
export const pauseOf=c=>Math.max(pausedUntil,c.esi?.pause||0)
function limits(res){
 const reset=Number(res.headers.get('x-esi-error-limit-reset')),left=res.headers.get('x-esi-error-limit-remain')
 if([420,429].includes(res.status)){
  const after=Number(res.headers.get('retry-after'))
  pausedUntil=Math.max(pausedUntil,Date.now()+1000*Math.min(3600,after>0?after:reset>0?reset:60))
 }else if(left!==null&&Number(left)<10)pausedUntil=Math.max(pausedUntil,Date.now()+1000*Math.min(60,reset>0?reset:60))
}
export async function download(c,access){
 const deadline=Date.now()+45000,started=Date.now()
 async function esi(route,query='',etag){
  const tag='esi_'+route.replaceAll('/','_')+'_'
  for(let n=0;;n++){
   if(pausedUntil>Date.now())throw Error(tag+'limited')
   const remaining=deadline-Date.now()
   if(remaining<500)throw Error(tag+'timeout')
   let res,status='timeout',after=null
   try{
    res=await fetch(base+'characters/'+c.cid+'/'+route+query,{headers:{...agent,Authorization:'Bearer '+access,...(etag?{'If-None-Match':etag}:{})},redirect:'error',signal:AbortSignal.timeout(Math.min(14000,remaining))})
    status=res.status;after=res.headers.get('retry-after')
    limits(res)
    const until=Date.parse(res.headers.get('expires')||'')
    const meta={etag:res.headers.get('etag')||undefined,at:started,expires:Math.min(Date.now()+86400000,Math.max(until||0,Date.now()+60000))}
    if(status===304&&etag)return {same:true,meta:{...meta,etag}}
    if(res.ok){
     const data=await res.json(),pages=Number(res.headers.get('x-pages')||1)
     if((route==='wallet'?Number.isFinite(data):Array.isArray(data))&&Number.isInteger(pages)&&pages>=1)return {data,pages,meta}
     status='format'
    }else await res.body?.cancel()
   }catch{status='timeout'}
   if([420,429].includes(status))throw Error(tag+status)
   const delay=after!==null?Number(after)*1000:900*3**n+Math.random()*350
   if(n===2||![500,502,503,504,'timeout'].includes(status)||!Number.isFinite(delay)||delay<0||Date.now()+delay>=deadline)throw Error(tag+(status==='format'?'incomplete':status))
   await wait(delay)
  }
 }
 async function paged(route,etag){
  const first=await esi(route,'?page=1',etag)
  if(first.same)return first
  for(let n=2;n<=first.pages;n++){
   const more=await esi(route,'?page='+n)
   if(more.pages!==first.pages)throw Error('pagination')
   first.data.push(...more.data)
  }
  if(first.pages>1)delete first.meta.etag
  return first
 }
 async function history(route,etag){
  const first=await esi(route,'',etag)
  if(first.same)return first
  let before=Infinity,chunk=first.data
  if(chunk.length>=2500)delete first.meta.etag
  while(chunk.length>=2500){
   const cursor=Math.min(...chunk.map(x=>x.transaction_id))
   requireOk(cursor<before);before=cursor
   chunk=(await esi(route,'?from_id='+cursor)).data
   first.data.push(...chunk)
  }
  return first
 }
 const failures=[],snap={started,failures,routes:{}}
 const got={}
 await Promise.all(routes.map(async route=>{
  const known=knownOf(c,route)
  if(known?.expires>Date.now())return
  try{
   const r=await(route==='wallet/transactions'?history:['wallet','orders'].includes(route)?(p,e)=>esi(p,'',e):paged)(route,known?.etag)
   snap.routes[route]=format[route]?{...r.meta,v:format[route]}:r.meta
   if(!r.same)got[route]=r.data
  }catch(e){
   failures.push(/^esi_[a-z_]+_(?:[0-9]{3}|timeout|limited|incomplete)$/.test(e.message)?e.message:'esi_'+route.replaceAll('/','_')+'_incomplete')
  }
 }))
 if(pausedUntil>Date.now())snap.pause=pausedUntil
 const personal=x=>!x.is_corporation&&!x.is_corp&&x.is_personal!==false
 const order=mode=>x=>({mode,ref:String(x.order_id),date:x.issued,buy:!!x.is_buy_order,type:x.type_id,location:x.location_id,total:x.volume_total,left:x.volume_remain,price:x.price,
  ...(x.state?{state:x.state}:{}),...(x.duration!=null?{days:x.duration}:{}),...(x.region_id&&!x.state?{region:x.region_id}:{}),...(x.escrow?{escrow:x.escrow}:{}),...(x.is_buy_order&&x.range&&x.range!=='station'?{range:String(x.range)}:{})})
 if('wallet' in got)snap.balance=got.wallet
 if(got.orders)snap.open=got.orders.filter(personal).map(order('open'))
 if(got['orders/history'])snap.closed=got['orders/history'].filter(personal).map(order('closed'))
 // Orders in player structures: their region, and item types to look for the system in CCP's public orders.
 for(const x of [...(got.orders||[]),...(got['orders/history']||[])].filter(x=>personal(x)&&x.location_id>1e12&&x.region_id)){
  const area=(snap.seen??=new Map()).get(x.location_id)||{region:x.region_id,types:new Set()};area.types.add(x.type_id);snap.seen.set(x.location_id,area)
 }
 if(got['wallet/transactions'])snap.trades=got['wallet/transactions'].filter(personal).map(x=>({mode:'trades',ref:String(x.transaction_id),date:x.date,buy:!!x.is_buy,type:x.type_id,location:x.location_id,total:x.quantity,left:0,price:x.unit_price,...(x.client_id?{who:x.client_id}:{})}))
 if(got['wallet/journal'])snap.fees=got['wallet/journal'].filter(x=>taxes.has(x.ref_type)&&Number.isFinite(x.amount)).map(x=>({ref:String(x.id),date:x.date,kind:x.ref_type,amount:x.amount,...(typeof x.description==='string'&&x.description?{note:x.description.slice(0,300)}:{})}))
 if(got['wallet/journal'])snap.journal=got['wallet/journal'].filter(x=>Number.isFinite(x.amount)&&Number.isFinite(Date.parse(x.date))).map(x=>({ref:String(x.id),date:x.date,kind:/^[a-z0-9_]{1,60}$/.test(x.ref_type)?x.ref_type:'other',amount:x.amount,balance:Number.isFinite(x.balance)?x.balance:null,sides:[x.first_party_id,x.second_party_id]}))
 if(got.assets){snap.stock=stock(got.assets);snap.nest=nest(got.assets);snap.labels=await labels(snap.nest[0].map(b=>b[0]))}
 return snap
 // Names the player gave to ships and containers. An answer that is missing is left out: the former name stays.
 // One number CCP does not accept refuses the whole list, so split it to keep the others.
 async function labels(ids){
  const out={};let calls=0
  async function ask(part){
   if(!part.length||calls++>=16||pausedUntil>Date.now()||Date.now()>deadline-1000)return
   try{
    const r=await fetch(base+'characters/'+c.cid+'/assets/names',{method:'POST',headers:{...agent,Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(part),redirect:'error',signal:AbortSignal.timeout(6000)})
    limits(r)
    if(r.ok){for(const x of await r.json())if(typeof x.name==='string')out[x.item_id]=x.name==='None'?'':x.name.replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu,' ').trim().slice(0,100);return}
    await r.body?.cancel()
    if(![400,404].includes(r.status)||part.length===1)return
   }catch{return}
   const half=part.length>>1
   await ask(part.slice(0,half));await ask(part.slice(half))
  }
  for(let n=0;n<ids.length;n+=1000)await ask(ids.slice(n,n+1000))
  return out
 }
}
// Items in containers and ships count at the place that holds the container. Blueprint copies are counted apart: they have no market price.
export function stock(items){
 const parent=new Map(items.map(x=>[x.item_id,x])),sum=new Map(),copies=new Map()
 for(const x of items){
  let at=x
  for(let n=0;n<10&&parent.has(at.location_id);n++)at=parent.get(at.location_id)
  const k=x.type_id+':'+at.location_id
  sum.set(k,(sum.get(k)||0)+x.quantity)
  if(x.is_blueprint_copy)copies.set(k,(copies.get(k)||0)+x.quantity)
 }
 return [...sum].map(([k,q])=>[...k.split(':').map(Number),q,...(copies.has(k)?[copies.get(k)]:[])])
}
// Where each item is kept: [ships and containers that hold something, lines].
// A ship or container: [number, type, number of the one that holds it or 0, place, fitted, name]. A line: [type, quantity, number of the holder or place, fitted, blueprint copy].
// The place is that of stock() above, so both give the same totals.
const fittedIn=/^(Hi|Med|Lo|Rig|SubSystem|Service)Slot|^FighterTube/
export function nest(items){
 const all=new Map(items.map(x=>[x.item_id,x])),holders=new Set(items.map(x=>x.location_id).filter(x=>all.has(x))),boxes=[],lines=new Map()
 for(const x of items){
  let at=x,n=0
  for(;n<10&&all.has(at.location_id);n++)at=all.get(at.location_id)
  const fitted=all.has(x.location_id)&&fittedIn.test(x.location_flag||'')?1:0,inside=!all.has(at.location_id)&&n>0
  if(holders.has(x.item_id)){boxes.push([x.item_id,x.type_id,inside?x.location_id:0,at.location_id,fitted,'']);continue}
  const line=[x.type_id,0,inside?x.location_id:at.location_id,fitted,x.is_blueprint_copy?1:0],k=[line[0],...line.slice(2)].join()
  if(!lines.has(k))lines.set(k,line)
  lines.get(k)[1]+=x.quantity
 }
 return [boxes,[...lines.values()]]
}
// Solar system of player structures, without any permission: CCP's public orders of a region give it beside each place.
// Only a region and an item type are sent. seen: from download. known: {place: [region, system or 0, time of the search]}.
export async function locate(seen,known={}){
 const out={},end=Date.now()+9000;let calls=0
 for(const [place,{region,types}] of seen){
  const old=known[place]
  if(old?.[0]===region&&(old[1]||Date.now()-old[2]<86400000))continue
  let system=0,complete=true
  search:for(const type of [...types].slice(0,3))for(let page=1,pages=1;page<=Math.min(pages,3);page++){
   if(calls>=8||Date.now()>end||pausedUntil>Date.now()){complete=false;break search}
   calls++
   try{
    const r=await fetch(base+'markets/'+region+'/orders?order_type=all&type_id='+type+'&page='+page,{headers:agent,signal:AbortSignal.timeout(5000)})
    limits(r)
    if(!r.ok){await r.body?.cancel();complete=false;break}
    pages=Number(r.headers.get('x-pages')||1)
    system=(await r.json()).find(x=>x.location_id===place)?.system_id||0
    if(system)break search
   }catch{complete=false;break}
  }
  // An unfinished search is done again at the next reading, a complete one the next day.
  out[place]=[region,system||(old?.[0]===region?old[1]:0),complete?Date.now():0]
 }
 return out
}
const names=new Map()
// One unknown identifier makes CCP refuse the whole list, so split it to keep the others.
export async function resolve(ids){
 let calls=0
 async function ask(part){
  if(!part.length||calls++>=24||pausedUntil>Date.now())return
  try{
   const r=await fetch(base+'universe/names/',{method:'POST',headers:{...agent,'Content-Type':'application/json'},body:JSON.stringify(part),signal:AbortSignal.timeout(6000)})
   limits(r)
   if(r.ok){for(const e of await r.json())names.set(e.id,e.name);return}
   await r.body?.cancel()
   if(r.status!==404||part.length===1)return
  }catch{return}
  const half=part.length>>1
  await ask(part.slice(0,half));await ask(part.slice(half))
 }
 if(names.size>60000)names.clear()
 await ask(ids.filter(x=>!names.has(x)))
 return Object.fromEntries(ids.filter(x=>names.has(x)).map(x=>[x,names.get(x)]))
}
// Average price of every item, published by CCP for the whole game. Kept until CCP renews it, or longer when CCP fails.
let market={until:0,prices:null}
export async function averages(){
 if(market.until>Date.now()||pausedUntil>Date.now())return market.prices
 try{
  const r=await fetch(base+'markets/prices/',{headers:agent,signal:AbortSignal.timeout(10000)})
  limits(r)
  if(!r.ok)throw await r.body?.cancel()
  const prices={}
  for(const x of await r.json())if(x.average_price>0)prices[x.type_id]=x.average_price
  market={prices,until:Math.min(Date.now()+86400000,Math.max(Date.parse(r.headers.get('expires')||'')||0,Date.now()+600000))}
 }catch{market.until=Date.now()+60000}
 return market.prices
}
// Liquidity of items on their market, from CCP's public data: only a region and an item type are sent.
// Settings of the method, all in one place. half: part of the trades that serve sell orders, which CCP does not tell.
export const liquid={days:30,half:.5}
const plex=44992,plexRegion=19000001,histories=new Map(),offered=new Map()
// CCP allows about 100 histories a minute per address. A refusal here must not stop the imports.
let historyPause=0,historyCalls=[]
const keep=(map,k,v)=>{if(map.size>3000)map.delete(map.keys().next().value);map.set(k,v);return v}
// Items traded per day in a region. The best day counts as the second one, and a day without trade is not in CCP's list.
async function volume(region,type){
 const k=region+'/'+type,old=histories.get(k),now=Date.now()
 if(old?.until>now)return old.value
 historyCalls=historyCalls.filter(x=>x>now-60000)
 if(historyPause>now||historyCalls.length>=60)return null
 historyCalls.push(now)
 const r=await fetch(base+'markets/'+region+'/history?type_id='+type,{headers:agent,signal:AbortSignal.timeout(6000)})
 if([420,429,500].includes(r.status))historyPause=now+60000
 if(r.status===420)limits(r)
 if(r.status===404||r.status===400){await r.body?.cancel();return keep(histories,k,{value:0,until:now+3600000}).value}
 if(!r.ok){await r.body?.cancel();return null}
 const from=new Date(now-(liquid.days+1)*86400000).toISOString().slice(0,10),list=(await r.json()).filter(x=>x.date>from).map(x=>x.volume).sort((a,b)=>b-a)
 if(list.length>1)list[0]=list[1]
 return keep(histories,k,{value:list.reduce((v,x)=>v+x,0)/liquid.days,until:Math.min(now+86400000,Math.max(Date.parse(r.headers.get('expires')||'')||0,now+600000))}).value
}
// Public sell orders of an item in a region: [place, price, order].
async function sellers(region,type){
 const k=region+'/'+type,old=offered.get(k)
 if(old?.until>Date.now())return old.value
 const value=[]
 for(let page=1,pages=1;page<=Math.min(pages,3);page++){
  const r=await fetch(base+'markets/'+region+'/orders?order_type=sell&type_id='+type+'&page='+page,{headers:agent,signal:AbortSignal.timeout(6000)})
  limits(r)
  if(!r.ok){await r.body?.cancel();return null}
  pages=Number(r.headers.get('x-pages')||1)
  for(const x of await r.json())if(!x.is_buy_order)value.push([x.location_id,x.price,String(x.order_id)])
 }
 return keep(offered,k,{value,until:Date.now()+900000}).value
}
// Market of an item in a region, per place: [lowest sell price, number of sell orders, highest buy price, sell orders, buy orders], an order being [price, number, quantity left]. Null without an answer.
// "at" is the time of the reading. Every page is read: a missing one could hide the lowest price. CCP renews these orders every 5 minutes.
// PLEX has one market for the whole game: its only place is 0.
const books=new Map()
export async function bookOf(region,type){
 const k=region+'/'+type,old=books.get(k)
 if(old?.until>Date.now())return old.value
 if(pausedUntil>Date.now())return null
 const value=new Map();value.at=Date.now()
 try{
  for(let page=1,pages=1;page<=Math.min(pages,40);page++){
   const r=await fetch(base+'markets/'+region+'/orders?order_type=all&type_id='+type+'&page='+page,{headers:agent,signal:AbortSignal.timeout(8000)})
   limits(r)
   // An item CCP does not trade there: read, and nobody sells it.
   if([400,404].includes(r.status)){await r.body?.cancel();break}
   if(!r.ok){await r.body?.cancel();return null}
   pages=Number(r.headers.get('x-pages')||1)
   for(const x of await r.json()){
    const place=type===plex?0:x.location_id;let v=value.get(place);if(!v)value.set(place,v=[null,0,null,[],[]])
    const line=[x.price,String(x.order_id),x.volume_remain||0]
    if(x.is_buy_order){v[2]=Math.max(v[2]??0,x.price);v[4].push(line)}else{v[0]=Math.min(v[0]??Infinity,x.price);v[1]++;v[3].push(line)}
   }
  }
 }catch{return null}
 return keep(books,k,{value,until:Date.now()+300000}).value
}
export const marketOf=(type,region)=>type===plex?plexRegion:region
// Daily prices of an item in a region, as in the game: [day, average, lowest, highest, quantity]. Null without an answer.
const curves=new Map()
export async function curveOf(region,type){
 const k=region+'/'+type,now=Date.now(),old=curves.get(k)
 if(old?.until>now)return old.value
 historyCalls=historyCalls.filter(x=>x>now-60000)
 if(historyPause>now||pausedUntil>now||historyCalls.length>=60)return null
 historyCalls.push(now)
 try{
  const r=await fetch(base+'markets/'+region+'/history?type_id='+type,{headers:agent,signal:AbortSignal.timeout(8000)})
  if([420,429,500].includes(r.status))historyPause=now+60000
  if(r.status===420)limits(r)
  const none=[400,404].includes(r.status);if(none||!r.ok)await r.body?.cancel()
  if(!none&&!r.ok)return null
  const value=none?[]:(await r.json()).map(x=>[x.date,x.average,x.lowest,x.highest,x.volume])
  if(curves.size>300)curves.delete(curves.keys().next().value)
  curves.set(k,{value,until:now+3600000});return value
 }catch{return null}
}
// list: [{type,place,region,price,own}], own being the player's orders. Answers [{type,place,pace,volume,rivals}]: items one more seller can hope to sell per day.
// What could not be read in time is left out.
export async function liquidity(list,ms=10000){
 const end=Date.now()+ms,out=[],queue=[...list]
 const work=async()=>{
  for(let x;(x=queue.shift())&&Date.now()<end&&pausedUntil<=Date.now();)try{
   const region=x.type===plex?plexRegion:x.region,traded=await volume(region,x.type);if(traded==null)continue
   const orders=traded?await sellers(region,x.type):[];if(!orders)continue
   // PLEX is sold on one market for the whole game.
   const rivals=orders.filter(([place,price,ref])=>(x.type===plex||place===x.place)&&price<=x.price&&!x.own.includes(ref)).length
   out.push({type:x.type,place:x.place,pace:Number((traded*liquid.half/(1+rivals)).toPrecision(4)),volume:Math.round(traded*10)/10,rivals})
  }catch{}
 }
 await Promise.all([1,2,3,4].map(work))
 return out
}
// Public name and corporation of clients: {id: [name, corporation, corporation name]}, null when CCP does not know the id.
// An id left out was not read (pause, failure, lack of time): it is asked again at the next import.
const corporations=new Map()
export async function whois(ids){
 const until=Date.now()+15000,out={}
 let calls=0
 async function ask(path,part,take){
  if(!part.length||calls++>=60||pausedUntil>Date.now()||Date.now()>until)return
  try{
   const r=await fetch(base+path,{method:'POST',headers:{...agent,'Content-Type':'application/json'},body:JSON.stringify(part),signal:AbortSignal.timeout(6000)})
   limits(r)
   if(r.ok){const got=await r.json();for(const x of got)take(x);return}
   await r.body?.cancel()
   if(![400,404].includes(r.status))return
   if(part.length===1){out[part[0]]??=null;return}
  }catch{return}
  const half=part.length>>1
  await ask(path,part.slice(0,half),take);await ask(path,part.slice(half),take)
 }
 const each=async(path,all,take)=>{for(let n=0;n<all.length;n+=1000)await ask(path,all.slice(n,n+1000),take)}
 const people=new Map(),member=new Map()
 await each('universe/names/',ids,x=>{if(x.category==='character')people.set(x.id,x.name);else out[x.id]=[x.name,x.id,x.name]})
 await each('characters/affiliation/',[...people.keys()],x=>member.set(x.character_id,x.corporation_id))
 if(corporations.size>60000)corporations.clear()
 await each('universe/names/',[...new Set(member.values())].filter(x=>!corporations.has(x)),x=>corporations.set(x.id,x.name))
 for(const [id,corp] of member)if(people.has(id)&&corporations.has(corp))out[id]=[people.get(id),corp,corporations.get(corp)]
 return out
}
