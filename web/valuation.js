// Mark to market of the stock: rules shared by the server and the demonstration page. No import, no network, no storage.
// Record of a day and a character: {at, u, left, l}. u: lines without any price at CCP. left: value of the smallest lines, not followed one by one.
// l: [item, place, in stock, on sale, CCP average, Jita, orders in Jita, best buyer in Jita, local, local orders, best local buyer].
// Prices are the cheapest sell order. Null number of orders: not read. Zero: read, and nobody sells there.
export const jita=60003760,plexItem=44992,mostLines=300
// Far from CCP's average price, a sell order says nothing about the value: often a single seller.
export const odd=(price,average)=>average>0&&(price>average*3||price<average/3)
const day=86400000,keyOf=l=>l[0]+'|'+l[1]
// open: orders of the character. stock: [item, place, quantity, blueprint copies among them]. prices: CCP averages.
export function holdings(at,open,stock,prices){
 const all=new Map(),out={at,u:0,left:0,l:[]}
 const add=(type,place,held,sale)=>{
  if(!(held+sale))return
  const p=prices[type];if(p==null){out.u++;return}
  const k=type+'|'+place,x=all.get(k)||[type,place,0,0,Number(p.toPrecision(6)),null,null,null,null,null,null];x[2]+=held;x[3]+=sale;all.set(k,x)
 }
 for(const [type,place,quantity,copies=0] of stock)add(type,place,quantity-copies,0)
 for(const r of open)if(!r.buy)add(r.type,r.location,0,r.left)
 const list=[...all.values()].sort((x,y)=>(y[2]+y[3])*y[4]-(x[2]+x[3])*x[4])
 out.l=list.slice(0,mostLines);out.left=Math.round(list.slice(mostLines).reduce((v,x)=>v+(x[2]+x[3])*x[4],0))
 return out
}
// A second import on the same day brings the new quantities and keeps the prices already read.
export function joinRecord(old,add){
 if(!old)return add
 if(old.at>add.at)return old
 const read=new Map(old.l.map(l=>[keyOf(l),l]))
 return {...add,l:add.l.map(l=>{const o=read.get(keyOf(l));return o?[...l.slice(0,5),...o.slice(5)]:l})}
}
export const unread=l=>l[6]==null||l[9]==null
// The sums below are exact: value of today = value of the day before + price effect + quantity effect + characters measured for the first time.
// records: [[day,character,record]] sorted by day. Those before "from" only give the starting point.
// Every pair of numbers holds [at the Jita price, at the local price].
export function study(records,from=''){
 const days=[],now=new Map(),types=new Map(),lastJita=new Map(),lastLocal=new Map(),average=new Map()
 let held=new Map(),before=new Map()
 const fresh=(map,k,today)=>{const x=map.get(k);return x&&today-x[1]<=7*day?x[0]:null}
 for(let n=0;n<records.length;){
  const date=records[n][0],today=Date.parse(date),joined=new Set(),direct=new Set(),sites=new Map()
  for(;n<records.length&&records[n][0]===date;n++){
   const [,c,r]=records[n];if(!now.has(c))joined.add(c)
   now.set(c,r)
   for(const l of r.l){
    average.set(l[0],l[4])
    if(l[6]>0&&!odd(l[5],l[4])){lastJita.set(l[0],[l[5],today]);direct.add(l[0])}
    if(l[9]!=null)sites.set(keyOf(l),l)
    if(l[9]>0&&!odd(l[8],l[4]))lastLocal.set(keyOf(l),[l[8],today])
   }
  }
  const total=new Map(),first=new Map()
  for(const [c,r] of now)for(const l of r.l){const k=keyOf(l),q=l[2]+l[3];total.set(k,(total.get(k)||0)+q);if(joined.has(c))first.set(k,(first.get(k)||0)+q)}
  const priceOf=k=>{
   const [type]=k.split('|').map(Number),center=fresh(lastJita,type,today)??average.get(type),site=sites.get(k)
   // Nobody sells there: the Jita price stands for the local one.
   return [center,site&&(site[9]===0||odd(site[8],site[4]))?center:fresh(lastLocal,k,today)??center]
  }
  const x={day:date,value:[0,0],price:[0,0],quantity:[0,0],joined:[0,0]},prices=new Map(),start=!days.length&&date>=from,counted=date>=from
  // From the first day shown, everything held is the starting point.
  for(const k of new Set([...held.keys(),...total.keys()])){
   const p=priceOf(k),old=before.get(k)||p,q=total.get(k)||0,was=held.get(k)||0,come=first.get(k)||0,type=Number(k.split('|')[0])
   prices.set(k,p)
   if(!counted)continue
   let y=types.get(type);if(!y)types.set(type,y={type,quantity:0,value:[0,0],first:null,price:[0,0],moved:[0,0]})
   for(const m of [0,1]){
    x.value[m]+=q*p[m]
    if(start)continue
    const dp=was*(p[m]-old[m]),dq=(q-was-come)*p[m]
    x.price[m]+=dp;x.quantity[m]+=dq;x.joined[m]+=come*p[m];y.price[m]+=dp;y.moved[m]+=dq
   }
  }
  if(counted){
   const sums=new Map();for(const [k,q] of total){const type=Number(k.split('|')[0]),s=sums.get(type)||[0,0,0],p=prices.get(k);s[0]+=q;s[1]+=q*p[0];s[2]+=q*p[1];sums.set(type,s)}
   for(const y of types.values()){const s=sums.get(y.type)||[0,0,0];y.quantity=s[0];y.value=[s[1],s[2]];if(!y.first&&s[0])y.first=[s[1]/s[0],s[2]/s[0]];y.exact=direct.has(y.type)}
   days.push(x)
  }
  held=total;before=prices
  for(const [k,q] of held)if(!q)held.delete(k)
 }
 // Gap between the two markets on the latest day, one line per item and place. Only prices read there and in Jita.
 const gaps=[],seen=new Map();let alone=0,strange=0,late=0,kept=0,left=0,unpriced=0
 for(const r of now.values()){left+=r.left;unpriced+=r.u;for(const l of r.l){const s=seen.get(keyOf(l));if(s){s.q+=l[2]+l[3];if(unread(s.l)&&!unread(l))s.l=l}else seen.set(keyOf(l),{q:l[2]+l[3],l})}}
 for(const {q,l} of seen.values()){
  kept++
  if(unread(l)){late++;continue}
  const wrong=l[6]>0&&odd(l[5],l[4])||l[9]>0&&odd(l[8],l[4]);if(wrong)strange++
  if(l[1]===jita||l[0]===plexItem)continue
  if(!l[9]){alone++;continue}
  if(l[6]>0&&!wrong)gaps.push({type:l[0],place:l[1],quantity:q,local:l[8],jita:l[5],orders:l[9]})
 }
 return {days,types:[...types.values()],gaps,alone,strange,late,kept,left,unpriced,characters:[...now.keys()]}
}
