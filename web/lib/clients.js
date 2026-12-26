// Who bought or sold, and on which order. Pure functions shared by both storage engines.
// A character keeps one list of clients: [CCP id, name, corporation id, corporation name, failed lookups].
// A transaction holds a position in that list, so the corporation stays the one known at import.
const tries=5
export const pendingOf=list=>list.filter(x=>!x[1]&&(x[4]||0)<tries).map(x=>x[0])
// people: {id: [name, corporation, corporation name]}, or null when CCP does not know the id.
// Never changes its arguments: a storage conflict runs it again.
export function number(before,trades,people={},known=new Map()){
 const list=[...before],index=new Map(),keyOf=(id,corp)=>id+':'+(corp||0)
 list.forEach((x,n)=>{
  if(!x[1]&&Object.hasOwn(people,x[0]))x=list[n]=people[x[0]]?[x[0],...people[x[0]]]:[x[0],null,null,null,(x[4]||0)+1]
  if(!index.has(keyOf(x[0],x[2])))index.set(keyOf(x[0],x[2]),n)
 })
 const out=trades.map(({who,...t})=>{
  if(known.has(t.ref))return {...t,client:known.get(t.ref)}
  if(who==null)return t
  const x=Array.isArray(who)?who:people[who]?[who,...people[who]]:[who,null,null,null,people[who]===null?1:0],key=keyOf(x[0],x[2])
  if(!index.has(key)){index.set(key,list.length);list.push(x)}
  return {...t,client:index.get(key)}
 })
 return {list,trades:out}
}
// CCP only gives the last price and issue date of an order: the earlier ones seen by an import are kept in "was".
const versions=r=>[...(r.was||[]),[r.date,r.price]]
// found: when this import read the orders. An order never seen before keeps it in "first"; a known order keeps its own, or none.
// left: when this import read the finished orders. One that was open until then keeps it in "gone": CCP never says when an order was cancelled.
export function carry(before,orders,found,left){
 const old=new Map(),first=new Map(),gone=new Map()
 for(const r of before)if(r.gone)gone.set(r.ref,r.gone);else if(left&&r.mode==='open'&&!gone.has(r.ref))gone.set(r.ref,left)
 for(const r of before)if(r.mode!=='trades')first.set(r.ref,first.get(r.ref)??r.first)
 for(const r of before)if(r.mode!=='trades')old.set(r.ref,[...(old.get(r.ref)||[]),...versions(r)])
 return orders.map(r=>{
  const all=new Map((old.get(r.ref)||[]).map(v=>[v[0],v]));all.delete(r.date)
  const was=[...all.values()].sort((a,b)=>Date.parse(a[0])-Date.parse(b[0])).slice(-100)
  const seen=first.has(r.ref)?first.get(r.ref):found
  return {...r,...(was.length?{was}:{}),...(seen?{first:seen}:{}),...(r.mode==='closed'&&gone.has(r.ref)?{gone:gone.get(r.ref)}:{})}
 })
}
// CCP gives no link between a transaction and an order. It is deduced from item, side, place, price, dates and quantities.
// An order can be filled the moment it is placed, at a better price than its own: the date then decides.
// One possible order: certain. Otherwise the closest one, marked as estimated. Nothing fits: no client is written.
// Returns the orders whose link changed. clients: [position or null, quantity, estimated 0 or 1], largest first.
// exec: [date of the latest linked transaction, amount of all of them].
export const linkVersion=3,instant=5000
export function link(rows){
 const groups=new Map(),orders=new Map()
 const groupOf=r=>{const k=r.type+(r.buy?'b':'s');if(!groups.has(k))groups.set(k,{orders:[],trades:[]});return groups.get(k)}
 for(const r of rows){
  if(r.mode==='trades'){groupOf(r).trades.push({at:Date.parse(r.date),r});continue}
  let o=orders.get(r.ref)
  if(!o){orders.set(r.ref,o={r,copies:[],left:0,got:new Map(),guess:false,date:'',sum:0});groupOf(r).orders.push(o)}
  o.copies.push(r)
  if(r.total-r.left>=o.left){o.r=r;o.left=r.total-r.left}
 }
 for(const g of groups.values()){
  const open=g.orders.filter(o=>o.left>0)
  for(const o of open){
   o.steps=versions(o.r).map(([date,price])=>[Date.parse(date),price]).sort((a,b)=>a[0]-b[0])
   o.last=o.steps.at(-1)[0];o.end=o.r.days?o.last+o.r.days*86400000:Infinity
  }
  open.sort((a,b)=>a.last-b.last);g.trades.sort((a,b)=>a.at-b.at||(a.r.ref<b.r.ref?-1:1))
  const here=(o,t)=>o.r.location===t.r.location
  const fits=(o,t)=>{if(t.at>o.end)return false;const step=o.steps.findLast(s=>s[0]<=t.at);return !!step&&Math.abs(step[1]-t.r.price)<0.005}
  const give=(o,t,guess)=>{
   const n=t.r.client??null,x=o.got.get(n)||[n,0,0]
   x[1]+=t.r.total;if(guess)x[2]=1
   o.got.set(n,x);o.left-=t.r.total;o.sum+=t.r.total*t.r.price
   if(!o.date||Date.parse(o.date)<t.at)o.date=t.r.date
  }
  // Time between a transaction and the moment the order was placed or its price changed, when the price allows it.
  const gap=(o,t)=>Math.min(...o.steps.filter(s=>o.r.buy?t.r.price<=s[1]+0.005:t.r.price>=s[1]-0.005).map(s=>Math.abs(t.at-s[0])))
  const placed=(o,t)=>gap(o,t)<=instant
  const rest=[]
  for(const t of g.trades){
   const near=open.filter(o=>here(o,t)&&o.left>=t.r.total&&placed(o,t)).sort((a,b)=>gap(a,t)-gap(b,t))
   const same=near.length?near:open.filter(o=>here(o,t)&&fits(o,t)),able=same.filter(o=>o.left>=t.r.total)
   if(!able.length){for(const o of same)o.guess=true;rest.push(t);continue}
   if(able.length>1)for(const o of able)o.guess=true
   give(able[0],t)
  }
  for(const t of rest){
   const able=open.filter(o=>o.left>=t.r.total)
   // A buy order with a range is filled in other stations.
   const away=able.find(o=>o.r.range&&!here(o,t)&&(fits(o,t)||placed(o,t)))
   // Price changed between two imports: same place, before the last change, close price.
   const o=away||able.find(o=>here(o,t)&&t.at<o.last&&t.at>o.last-365*86400000&&Math.abs(o.r.price-t.r.price)<=o.r.price*0.1)
   if(o)give(o,t,true)
  }
 }
 const changed=[]
 for(const o of orders.values()){
  const clients=[...o.got.values()].map(x=>o.guess?[x[0],x[1],1]:x).sort((a,b)=>b[1]-a[1]),exec=[o.date,Math.round(o.sum*100)/100],text=JSON.stringify([clients,exec])
  for(const {clients:old,exec:was,...r} of o.copies)if(JSON.stringify([old||[],was||['',0]])!==text)changed.push(clients.length?{...r,clients,exec}:r)
 }
 return changed
}
