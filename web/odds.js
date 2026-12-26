// Combined forecast method: the chance that each sell order is sold, learnt from the player's own orders, then a range drawn at random.
// Pure calculations, no page and no text, so that they can be tried on invented traders (tests/odds.test.mjs).
const odds=(()=>{
 const day=86400000,longest=90
 // Settings of the method. usual: widening tried on invented traders, for a range right about 8 times out of 10. least: days looked at even if EMA saw the orders for less. credit: sales a category needs to count half on its own.
 const least=14,credit=5,draws=2000,work=400000,smallest=.05,usual=1.15
 // Stirling's series, after moving the argument up where it is precise.
 function lgamma(x){let s=0;while(x<8){s-=Math.log(x);x++}const y=1/(x*x);return s+(x-.5)*Math.log(x)-x+.9189385332046727+(1/12-y*(1/360-y/1260))/x}
 // Same data, same figures: the draws always start from the same number.
 function dice(seed){
  let a=seed>>>0
  const flat=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
  const wait=()=>-Math.log(1-flat()),bell=()=>Math.sqrt(2*wait())*Math.cos(2*Math.PI*flat())
  function gamma(k){
   if(k<1)return gamma(k+1)*Math.pow(1-flat(),1/k)
   const d=k-1/3,c=1/Math.sqrt(9*d)
   for(;;){const x=bell(),v=(1+c*x)**3;if(v>0&&Math.log(1-flat())<.5*x*x+d-d*v+d*Math.log(v))return d*v}
  }
  return {flat,wait,bell,gamma}
 }
 // Life of a sell order as EMA knows it. CCP restarts the date at each change of price: the oldest date seen is kept.
 // The end of a cancelled order is the import that saw it leave; without it, only the time until its last change is sure.
 function life(o){
  const at=Date.parse(o.date),steps=[[at,o.price],...(o.was||[]).map(([d,p])=>[Date.parse(d),p])],limit=o.days?at+o.days*day:Infinity
  const start=Math.min(...steps.map(s=>s[0]))
  let end
  if(o.mode==='open')end=limit
  else if(o.left===0)end=o.exec?Date.parse(o.exec[0]):o.gone||at
  else if(o.state==='expired')end=Math.min(limit,o.gone||Infinity)
  else end=Math.min(limit,o.gone||at)
  return {o,start,end:Math.max(start,end),prices:steps.map(s=>s[1]),key:o.character+'|'+o.type+'|'+o.location}
 }
 // orders, trades: sell side only. since(character): first import, before which dates are not sure. category(type).
 // Chance per day = sales / days on sale, so an order that waits, expires or is cancelled counts too.
 function learn({orders,trades,at,since,category}){
  const types=new Map(),cats=new Map(),lives=new Map(),from=id=>Math.max(at-longest*day,Math.min(since(id)??at,at-least*day)),all={e:0,x:0,n:0}
  const of=(map,k)=>{let v=map.get(k);if(!v)map.set(k,v={e:0,x:0,n:0});return v}
  for(const o of orders){
   const l=life(o);if(l.start>at)continue
   if(!lives.has(l.key))lives.set(l.key,[]);lives.get(l.key).push(l)
   const days=(Math.min(l.end,at)-Math.max(l.start,from(o.character)))/day
   if(days>0)for(const s of [of(types,o.type),of(cats,category(o.type)),all])s.x+=days
  }
  const weeks=[]
  for(const r of trades){
   const t=Date.parse(r.date);if(t>at||t<from(r.character))continue
   // A sale at another price was made straight to a buyer, without any order of the player.
   let best=null,gap=.2
   for(const l of lives.get(r.character+'|'+r.type+'|'+r.location)||[])if(l.start<=t+5000&&t<=l.end+5000)for(const p of l.prices){const g=Math.abs(r.price-p)/p;if(g<gap||!best&&g<=gap){gap=g;best=l}}
   if(!best)continue
   const part=Math.min(1,r.total/best.o.total),w=Math.floor((at-t)/day/7);weeks[w]=(weeks[w]||0)+part
   for(const s of [of(types,r.type),of(cats,category(r.type)),all]){s.e+=part;s.n++}
  }
  if(!all.e||!all.x)return null
  const mean=all.e/all.x,base=c=>{const s=cats.get(c);return s?(s.e+credit)/(s.x+credit/mean):mean}
 // Part of an order that one sale takes: that of the item, else of its category, else of everything.
  const lotOf=type=>{const own=types.get(type),near=own?.n?own:cats.get(category(type))?.n?cats.get(category(type)):all;return Math.max(smallest,near.e/near.n)}
  // How different the items of this player are from each other. Read from the items themselves, or a long wait would count twice.
  const seen=[...types].map(([k,s])=>[s.n,s.x*base(category(k))/lotOf(k)]).filter(s=>s[1]>0);let a=1,b=1,best=-Infinity
  if(seen.length>=10&&all.n>=5)for(const k of [.3,.5,.8,1.2,2,3,5,9])for(let m=.6;m<4;m*=1.15){
   const r=k/m;let v=0;for(const [e,u] of seen)v+=lgamma(k+e)-lgamma(k)+k*Math.log(r)-(k+e)*Math.log(r+u)
   if(v>best){best=v;a=k;b=r}
  }
  // Swing from one week to the next, beyond pure chance. Under four full weeks, a usual value.
  const known=Math.floor((at-Math.min(...[...new Set(orders.map(o=>o.character))].map(from)))/day/7),list=Array.from({length:Math.min(8,known)},(_,n)=>weeks[n]||0)
  let swing=.3
  if(list.length>=4){const m=list.reduce((v,x)=>v+x,0)/list.length,size=all.e/all.n,spread=list.reduce((v,x)=>v+(x-m)**2,0)/(list.length-1);if(m)swing=Math.sqrt(Math.log(1+Math.min(1,Math.max(0,(spread-m*size)/m**2))))}
  // Doubt on the whole level: the weeks looked at may have been good or bad ones, and the sales may be few.
  const doubt=Math.sqrt(swing**2/Math.max(1,(at-Math.min(...orders.map(o=>from(o.character))))/day/7)+1/all.n)
  return {at,swing,doubt,sales:all.n,days:all.x,
   // chance: per day, for a whole order. shape and scale: number of sales per day, and how sure it is.
   of(type){
    const s=types.get(type)||{x:0,n:0},lot=lotOf(type),h=base(category(type))/lot,shape=a+s.n,scale=h/(b+s.x*h)
    return {chance:shape*scale*lot,shape,scale,lot,sales:s.n,days:s.x}
   },
   // Categories with enough sales to compare them: days that an order waits, on average.
   paces:()=>[...cats].filter(([,s])=>s.n>=5).map(([c,s])=>[c,s.x/s.e]).sort((x,y)=>x[1]-y[1])}
 }
 // Plays the coming days many times. orders: {type,left,total,net,until}. Money received each day: 1 chance out of 10 to do worse, the middle, 1 out of 10 to do better.
 function play(model,orders,{seed=2027,wide=usual,most=draws}={}){
  const times=Math.max(300,Math.min(most,Math.floor(work/Math.max(1,orders.length)))),r=dice(seed),groups=new Map()
  orders.forEach((o,n)=>{if(!groups.has(o.type))groups.set(o.type,[]);groups.get(o.type).push(n)})
  const sold=orders.map(()=>[0,0,0,0]),paid=Array.from({length:longest+1},()=>new Float64Array(times)),marks=o=>[7,30,longest,Math.min(longest,o.until)]
  const items=[...groups].map(([type,list])=>({k:model?.of(type),list})),ends=orders.map(marks)
  if(model)for(let n=0;n<times;n++){
   // Good and bad weeks strike every order together. time[d]: days that count, after d days.
   const time=[0],level=Math.exp(model.doubt*r.bell()-model.doubt**2/2);let f=level
   for(let d=0;d<longest;d++){if(d%7===0)f=level*Math.exp(model.swing*r.bell()-model.swing**2/2);time.push(time[d]+f)}
   for(const {k,list} of items){
    const chance=r.gamma(k.shape)*k.scale
    for(const i of list){
     const o=orders[i],size=o.total*k.lot;let left=o.left,u=0,d=0
     while(left>1e-9){
      u+=r.wait()/chance
      while(d<longest&&time[d+1]<u)d++
      if(d>=longest)break
      const t=d+(u-time[d])/(time[d+1]-time[d]);if(t>o.until)break
      const q=Math.min(left,size);left-=q;paid[Math.min(longest,Math.ceil(t))][n]+=q*o.net
      for(let m=0;m<4;m++)if(t<=ends[i][m])sold[i][m]+=q
     }
    }
   }
  }
  // A total never goes down with time, and never above the value of all the orders.
  const total=new Float64Array(times),out=[],whole=orders.reduce((v,o)=>v+o.left*o.net,0);let least=0,top=0
  for(let d=0;d<=longest;d++){
   for(let n=0;n<times;n++)total[n]+=paid[d][n]
   const sorted=Float64Array.from(total).sort(),at=q=>sorted[Math.round(q*(times-1))],mid=at(.5)
   out.push({low:least=Math.max(least,mid-(mid-at(.1))*wide),mid,high:top=Math.max(top,Math.min(whole,mid+(at(.9)-mid)*wide))})
  }
  return {times,range:out,sold:sold.map(x=>{const [week,month,quarter,end]=x.map(v=>v/times);return {7:week,30:month,90:quarter,end}})}
 }
 // Half width needed for the range to hold eight past results out of ten. checks: {low,mid,high,real}.
 function widen(checks){
  if(checks.length<4)return usual
  const need=checks.map(c=>c.real>=c.mid?(c.real-c.mid)/Math.max(1,c.high-c.mid):(c.mid-c.real)/Math.max(1,c.mid-c.low)).sort((x,y)=>x-y)
  return Math.min(3,Math.max(usual,need[Math.ceil(need.length*.8)-1]))
 }
 return {learn,play,widen,longest}
})()
