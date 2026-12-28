import {number,carry,link,linkVersion} from './clients.js'
import {mergeLedger,forgetLedger} from './ledger.js'
// What an administrator can erase: executions, closed orders and fees. Open orders, assets and balances stay.
export const past=['closed','trades']
export function forgetHistory(d){
 const at=Date.now()
 for(const a of d.accounts)for(const c of a.characters){
  if(c.rows)c.rows=c.rows.filter(r=>!past.includes(r.mode)).map(({clients,exec,...r})=>r)
  delete c.fees;delete c.clients;forgetLedger(c)
  // No ETag or expiry: the next update asks CCP for everything it still holds.
  // The date stops a request already running from bringing the old ETag back.
  c.esi={...c.esi}
  for(const r of ['orders/history','wallet/transactions','wallet/journal'])c.esi[r]={at}
 }
 d.reset=at
}
// What a player erases: everything read from CCP for the characters given. Returns their numbers.
const routes=['wallet','orders','orders/history','wallet/transactions','wallet/journal','assets']
export function forgetCharacters(people){
 const at=Date.now()
 for(const c of people){
  for(const k of ['rows','fees','stock','nest','rivals','clients','balance','counts','synced','looks','linked','areas'])delete c[k]
  forgetLedger(c)
  // As above. "erased" also refuses the lines of an import already running.
  c.esi={...(c.esi?.pause?{pause:c.esi.pause}:{}),...Object.fromEntries(routes.map(r=>[r,{at}]))}
  c.erased=at;c.failures=[]
  if(c.status==='partial')c.status=''
 }
 return people.map(c=>c.id)
}
export const outdated=(c,snap)=>(c.erased||0)>snap.started
// Merge rules shared by both storage engines.
// c.rows: open, closed and trades. c.fees: market fees and taxes. c.stock: [type, location, quantity, blueprint copies among them]. c.clients: see clients.js.
export function mergeMeta(c,snap){
 // A slower request never replaces a more recent reading of the same route.
 const newer=route=>(c.esi?.[route]?.at||0)<=snap.started
 const accepted=new Set(Object.keys(snap.routes).filter(newer))
 // Nothing is new at the first reading of a character's orders.
 accepted.found=c.esi?.orders?.expires?snap.started:undefined
 // Times of the last two imports asked by the player: an order found after the first of them is new.
 if(snap.manual&&accepted.has('orders'))c.looks=[c.looks?.[1]||0,snap.started]
 c.esi={...c.esi}
 for(const r of accepted)c.esi[r]=snap.routes[r]
 if(snap.pause)c.esi.pause=snap.pause
 if(accepted.has('wallet')&&snap.balance!==undefined)c.balance=snap.balance
 c.counts={assets:null,buy:null,sell:null,...c.counts}
 if(accepted.has('assets')&&snap.stock)c.counts.assets=snap.stock.reduce((n,[,,quantity,copies=0])=>n+(quantity>copies)+(copies>0),0)
 if(accepted.has('orders')&&snap.open)Object.assign(c.counts,{buy:snap.open.filter(r=>r.buy).length,sell:snap.open.filter(r=>!r.buy).length})
 if(snap.areas)c.areas=Object.fromEntries(Object.entries({...c.areas,...snap.areas}).slice(-300))
 c.failures=snap.failures
 c.status=snap.failures.length?'partial':'';delete c.refused
 if(!snap.failures.length)c.synced=Math.floor(Date.now()/1000)
 return accepted
}
// Ships and containers just read, with their names. A name CCP did not answer stays as it was.
export function labelled(snap,old){
 const [boxes,lines]=snap.nest,before=new Map((old?.[0]||[]).map(b=>[b[0],b[5]]))
 return [boxes.map(b=>[...b.slice(0,5),snap.labels?.[b[0]]??before.get(b[0])??'']),lines]
}
// Cheapest competitor of each open sell order: [order, price, time of the reading]. 0: nobody else sells there. -1: a place whose market CCP does not give.
// Only the orders still open are kept. found: {order: [price, time]}.
export const compared=(old,open,found)=>{const known=new Map((old||[]).map(([ref,...x])=>[ref,x]));return open.map(ref=>[ref,...found[ref]||known.get(ref)||[]]).filter(x=>x.length===3)}
// own: CCP ids of the characters of the profile.
export function mergeRows(c,snap,accepted,own){
 const replaceOpen=accepted.has('orders')&&snap.open
 const still=new Set(replaceOpen?snap.open.map(r=>r.ref):[]),before=c.rows||[]
 const rows=new Map(before.filter(r=>!replaceOpen||r.mode!=='open'&&!(r.state==='unknown'&&still.has(r.ref))).map(r=>[r.mode+r.ref,r]))
 // An order that left the market stays in the history, even if CCP never gives its outcome.
 if(replaceOpen)for(const r of before)if(r.mode==='open'&&!still.has(r.ref)&&!rows.has('closed'+r.ref))rows.set('closed'+r.ref,{...r,mode:'closed',state:'unknown',gone:snap.started})
 const incoming=[...carry(before,replaceOpen?snap.open:[],accepted.found),...carry(before,snap.closed||[],undefined,snap.started),...numbered(c,snap.trades||[],snap.people)]
 for(const r of incoming)rows.set(r.mode+r.ref,{...r,character:c.id})
 relink(rows,c.linked===linkVersion?incoming:null)
 c.linked=linkVersion
 c.rows=[...rows.values()]
 if(snap.fees?.length){
  const fees=new Map((c.fees||[]).map(f=>[f.ref,f]))
  for(const f of snap.fees)fees.set(f.ref,f)
  c.fees=[...fees.values()]
 }
 if(accepted.has('assets')&&snap.stock)c.stock=snap.stock
 if(accepted.has('assets')&&snap.nest)c.nest=labelled(snap,c.nest)
 mergeLedger(c,snap,accepted,own)
}
export const clientOf=rows=>new Map(rows.filter(r=>r.mode==='trades'&&r.client!=null).map(r=>[r.ref,r.client]))
export function numbered(c,trades,people){
 const {list,trades:out}=number(c.clients||[],trades,people,clientOf(c.rows||[]))
 if(list.length)c.clients=list
 return out
}
// Only the items of the lines just received can change. Without them, every order is linked again.
export function relink(rows,incoming){
 const types=incoming&&new Set(incoming.map(r=>r.type))
 for(const r of link([...rows.values()].filter(r=>!types||types.has(r.type))))rows.set(r.mode+r.ref,r)
}
