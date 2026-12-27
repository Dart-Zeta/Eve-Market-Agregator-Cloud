// Mark to market of the stock: rules shared by the server and the demonstration page. No import, no network, no storage.
// Record of a day and a character: {at, u, left, l}. u: lines without any price at CCP. left: value of the smallest lines, not followed one by one.
// l: [item, place, in stock, on sale, CCP average, Jita, orders in Jita, best buyer in Jita, local, local orders, best local buyer,
//     Amarr, orders in Amarr, best buyer in Amarr]. Records written before December 27, 2026 stop at the local buyer: no Amarr price was read.
// Prices are the cheapest sell order. Null number of orders: not read. Zero: read, and nobody sells there.
export const jita=60003760,amarr=60008494,plexItem=44992,mostLines=300
// Far from CCP's average price, a sell order says nothing about the value: often a single seller.
export const odd=(price,average)=>average>0&&(price>average*3||price<average/3)
const day=86400000,keyOf=l=>l[0]+'|'+l[1]
// open: orders of the character. stock: [item, place, quantity, blueprint copies among them]. prices: CCP averages.
export function holdings(at,open,stock,prices){
 const all=new Map(),out={at,u:0,left:0,l:[]}
 const add=(type,place,held,sale)=>{
  if(!(held+sale))return
  const p=prices[type];if(p==null){out.u++;return}
  const k=type+'|'+place,x=all.get(k)||[type,place,0,0,Number(p.toPrecision(6)),null,null,null,null,null,null,null,null,null];x[2]+=held;x[3]+=sale;all.set(k,x)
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
export const unread=l=>l[6]==null||l[9]==null||l[12]==null
// Where each price of a line is written, in the order used below: Jita, local market, Amarr.
const sites=[5,8,11]
// The sums below are exact: value of today = value of the day before + price effect + quantity effect + characters measured for the first time.
// records: [[day,character,record]] sorted by day. Those before "from" only give the starting point. only: items and places to keep, null for all.
// Every list of three numbers holds [at the Jita price, at the local price, at the Amarr price]. Null in Amarr before its first reading.
export function study(records,from='',only={}){
 const days=[],now=new Map(),lines=new Map(),lastJita=new Map(),lastLocal=new Map(),lastAmarr=new Map(),average=new Map(),begun=[true,true,false],started=[false,false,false]
 const types=only.types&&new Set(only.types),places=only.places&&new Set(only.places),wanted=l=>(!types||types.has(l[0]))&&(!places||places.has(l[1]))
 let held=new Map(),before=new Map()
 const fresh=(map,k,today)=>{const x=map.get(k);return x&&today-x[1]<=7*day?x[0]:null}
 for(let n=0;n<records.length;){
  const date=records[n][0],today=Date.parse(date),joined=new Set(),direct=[new Set(),new Set(),new Set()],local=new Map()
  for(;n<records.length&&records[n][0]===date;n++){
   const [,c,r]=records[n];if(!now.has(c))joined.add(c)
   if(r.l.some(l=>l[12]!=null))begun[2]=true
   now.set(c,{...r,l:r.l.filter(wanted)})
   for(const l of now.get(c).l){
    const k=keyOf(l),good=sites.map(x=>l[x+1]>0&&!odd(l[x],l[4]));average.set(l[0],l[4])
    if(good[0]){lastJita.set(l[0],[l[5],today]);direct[0].add(l[0])}
    if(l[9]!=null)local.set(k,l)
    if(good[1]){lastLocal.set(k,[l[8],today]);direct[1].add(k)}
    // Nobody sells there any more: an old price must not come back.
    if(good[2]){lastAmarr.set(l[0],[l[11],today]);direct[2].add(l[0])}else if(l[12]!=null)lastAmarr.delete(l[0])
   }
  }
  const total=new Map(),first=new Map()
  for(const [c,r] of now)for(const l of r.l){const k=keyOf(l),q=l[2]+l[3];total.set(k,(total.get(k)||0)+q);if(joined.has(c))first.set(k,(first.get(k)||0)+q)}
  const priceOf=k=>{
   const [type]=k.split('|').map(Number),center=fresh(lastJita,type,today)??average.get(type),site=local.get(k)
   // Nobody sells there: the Jita price stands for the other one.
   return [center,site&&(site[9]===0||odd(site[8],site[4]))?center:fresh(lastLocal,k,today)??center,fresh(lastAmarr,type,today)??center]
  }
  const counted=date>=from,zero=()=>begun.map(b=>b?0:null),x={day:date,value:zero(),price:zero(),quantity:zero(),joined:zero()},prices=new Map()
  // From the first day shown, everything held is the starting point.
  for(const k of new Set([...held.keys(),...total.keys()])){
   const p=priceOf(k),old=before.get(k)||p,q=total.get(k)||0,was=held.get(k)||0,come=first.get(k)||0,[type,place]=k.split('|').map(Number)
   prices.set(k,p)
   if(!counted)continue
   let y=lines.get(k);if(!y)lines.set(k,y={type,place,quantity:0,first:[null,null,null],now:[null,null,null],price:[0,0,0]})
   for(const m of [0,1,2])if(begun[m]){
    x.value[m]+=q*p[m]
    if(!started[m])continue
    const dp=was*(p[m]-old[m]);x.price[m]+=dp;x.quantity[m]+=(q-was-come)*p[m];x.joined[m]+=come*p[m];y.price[m]+=dp
   }
  }
  if(counted){
   for(const y of lines.values()){
    const k=y.type+'|'+y.place;y.quantity=total.get(k)||0;if(!y.quantity)continue
    y.now=prices.get(k).map((p,m)=>begun[m]?p:null);y.first=y.first.map((p,m)=>p??y.now[m]);y.exact=[direct[0].has(y.type),direct[1].has(k),direct[2].has(y.type)]
   }
   days.push(x);begun.forEach((b,m)=>{started[m]=b})
  }
  held=total;before=prices
  for(const [k,q] of held)if(!q)held.delete(k)
 }
 // What the market said at the latest reading of each line: sell orders (null: not read, zero: nobody sells) and price (null too when it is odd).
 const seen=new Map();let late=0,left=0,unpriced=0
 for(const r of now.values()){left+=r.left;unpriced+=r.u;for(const l of r.l){const o=seen.get(keyOf(l));if(!o||unread(o)&&!unread(l))seen.set(keyOf(l),l)}}
 for(const [k,l] of seen){
  if(unread(l))late++
  const y=lines.get(k);if(y){y.orders=sites.map(x=>l[x+1]??null);y.market=sites.map(x=>l[x+1]>0&&!odd(l[x],l[4])?l[x]:null)}
 }
 return {days,lines:[...lines.values()],late,left,unpriced,characters:[...now.keys()]}
}
