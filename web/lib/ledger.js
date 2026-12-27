import {taxes} from './esi.js'
import {holdings,joinRecord} from '../valuation.js'
// Values and ISK movements kept for the Finances screens.
// c.moves: journal entries other than market fees and executions, {ref,date,kind,amount}. No text and no party: they can name other players.
// c.days: [[day,{m,a,b,i,o}]]. m: last valuation of the day. a, b: wallet before the first and after the last journal entry of the day.
// m.l: [[place,stock,on sale,held by buy orders]], without PLEX. Place 0: the smallest ones together.
// f: sell orders of the first reading of each week, {at,o:[[item,place,left,price,end]]}, to compare a forecast with what was sold.
// One more number when CCP answered: pace of the market for this item and place. m: number of the market method, for the comparison made later.
// i, o: executions received and paid according to the journal.
// c.worth: [[day,record]], quantities and market prices of each day, see valuation.js.
// c.known: [[from,to]] periods, in milliseconds, whose journal was read without a gap.
const day=86400000,plex=44992,mostPlaces=60,mostOffers=300
export const dayOf=t=>new Date(t).toISOString().slice(0,10)
export function forgetLedger(c){delete c.moves;delete c.days;delete c.worth;delete c.known;delete c.week}
// CCP gives 30 days. The oldest one can be cut, so it is left out.
const firstFull=at=>Date.parse(dayOf(at-30*day))+day
export function readJournal(c,snap,accepted,own){
 if(!accepted.has('wallet/journal'))return {moves:[],days:[]}
 const from=firstFull(snap.started),known=c.known||[],last=known.at(-1)
 // Without new data the previous reading is still complete.
 if(snap.journal||last)c.known=last&&last[1]>=from?[...known.slice(0,-1),[last[0],Math.max(last[1],snap.started)]]:snap.journal?[...known,[from,snap.started]]:known
 const list=(snap.journal||[]).map(x=>({...x,at:Date.parse(x.date)})).sort((x,y)=>x.at-y.at||Number(x.ref)-Number(y.ref)),days=new Map(),mine=new Set(own)
 for(const x of list){
  if(x.at<from)continue
  const k=dayOf(x.at);let d=days.get(k)
  if(!d)days.set(k,d={i:0,o:0})
  if(x.balance!=null){d.a??=x.balance-x.amount;d.b=x.balance}
  if(x.kind==='market_transaction'){if(x.amount>0)d.i+=x.amount;else d.o+=x.amount}
 }
 // Between two characters of the profile: a transfer, neither income nor expense.
 const inside=([x,y])=>x!==y&&mine.has(x)&&mine.has(y)
 const moves=list.filter(x=>!taxes.has(x.kind)&&x.kind!=='market_transaction').map(({ref,date,kind,amount,sides})=>({ref,date,kind:inside(sides)?'own_transfer':kind,amount}))
 return {moves,days:[...days]}
}
// Everything needed to value a character was read, and nothing just failed.
const complete=(c,snap)=>!!snap.prices&&Object.keys(snap.prices).length>0&&c.balance!=null&&['wallet','orders','assets'].every(r=>c.esi?.[r]?.expires)&&!snap.failures.some(f=>/^esi_(wallet|orders|assets)_[^_]+$/.test(f))
export const heldOn=(c,snap,open,stock)=>complete(c,snap)?holdings(snap.started,open,stock,snap.prices):null
// Wallet, ISK held by buy orders, items on sale and stock, at CCP's average price. Null when one of them was never read or just failed.
export function valuation(c,snap,open,stock){
 const p=snap.prices
 if(!complete(c,snap))return null
 const m={at:snap.started,w:c.balance,e:0,o:0,s:0,p:0,u:0}
 const places=new Map(),at=(place,n,v)=>{const x=places.get(place)||[0,0,0];x[n]+=v;places.set(place,x)}
 const add=(key,type,quantity,place)=>{if(!quantity)return;const price=p[type];if(price==null){m.u++;return}m[key]+=price*quantity;if(type===plex)m.p+=price*quantity;else at(place,key==='s'?0:1,price*quantity)}
 for(const r of open)if(r.buy){m.e+=r.escrow||0;at(r.location,2,r.escrow||0)}else add('o',r.type,r.left,r.location)
 for(const [type,place,quantity,copies=0] of stock){add('s',type,quantity-copies,place);if(copies)m.u++}
 for(const k of ['e','o','s','p'])m[k]=Math.round(m[k]*100)/100
 const all=[...places].map(([place,v])=>[place,...v.map(Math.round)]).filter(x=>x[1]||x[2]||x[3]).sort((x,y)=>y[1]+y[2]+y[3]-x[1]-x[2]-x[3]),rest=all.slice(mostPlaces)
 m.l=rest.length?[...all.slice(0,mostPlaces),[0,...[1,2,3].map(n=>rest.reduce((v,x)=>v+x[n],0))]]:all
 return m
}
const weekOf=at=>Math.floor((at/day+3)/7)
// Sell orders whose market is read before the weekly record, whatever the player sold: the largest ones.
export function largest(c,snap){
 if(!snap.open||c.week===weekOf(snap.started))return []
 const groups=new Map(),key=r=>r.type+'|'+r.location
 for(const r of snap.open)if(!r.buy&&r.left>0&&r.region){
  const g=groups.get(key(r))||{type:r.type,place:r.location,region:r.region,price:Infinity,own:[],value:0}
  g.price=Math.min(g.price,r.price);g.own.push(r.ref);g.value+=r.left*r.price;groups.set(key(r),g)
 }
 return [...groups.values()].sort((x,y)=>y.value-x.value).slice(0,40)
}
// Once a week, counted from Monday, and only with a new list of orders.
export function offers(c,snap,accepted,open){
 const week=weekOf(snap.started),market=new Map((snap.market||[]).map(x=>[x.type+'|'+x.place,x.pace]))
 if(!accepted.has('orders')||!snap.open||c.week===week)return null
 c.week=week
 const list=open.filter(r=>!r.buy&&r.left>0).map(r=>[r.type,r.location,r.left,r.price,r.days?Date.parse(r.date)+r.days*day:0,...(market.has(r.type+'|'+r.location)?[market.get(r.type+'|'+r.location)]:[])])
 return {at:snap.started,m:2,o:list.sort((x,y)=>y[2]*y[3]-x[2]*x[3]).slice(0,mostOffers)}
}
export function joinDay(old,add){
 const out={...old,...add}
 if(old?.m&&add.m&&old.m.at>add.m.at)out.m=old.m
 if(old?.f)out.f=old.f
 return out
}
export function mergeLedger(c,snap,accepted,own){
 const {moves,days}=readJournal(c,snap,accepted,own)
 if(moves.length)c.moves=[...new Map([...(c.moves||[]),...moves].map(m=>[m.ref,m])).values()]
 const open=(c.rows||[]).filter(r=>r.mode==='open'),m=valuation(c,snap,open,c.stock||[]),f=offers(c,snap,accepted,open),all=new Map(c.days||[])
 for(const [k,v] of [...days,...m||f?[[dayOf(snap.started),{...m&&{m},...f&&{f}}]]:[]])all.set(k,joinDay(all.get(k),v))
 if(all.size)c.days=[...all].sort((x,y)=>x[0]<y[0]?-1:1)
 const held=heldOn(c,snap,open,c.stock||[]);if(!held)return
 const today=dayOf(snap.started),worth=new Map(c.worth||[]);worth.set(today,joinRecord(worth.get(today),held))
 c.worth=[...worth].sort((x,y)=>x[0]<y[0]?-1:1)
}
