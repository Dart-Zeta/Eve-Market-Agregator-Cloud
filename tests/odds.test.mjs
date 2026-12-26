import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const odds=new Function(fs.readFileSync(new URL('../web/odds.js',import.meta.url),'utf8')+';return odds')()
// Invented traders: real chances known, so the forecast can be compared with what they sell next. No real data.
const day=864e5,T0=Date.UTC(2026,0,1),iso=t=>new Date(t).toISOString()
function rng(s){let a=s*7919+13|0;const f=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const e=()=>-Math.log(1-f());return{f,e,g:()=>Math.sqrt(2*e())*Math.cos(6.2831853*f())}}
function trader(seed,kind,shock,hist,now=120){
 const R=rng(seed),K={unique:[300,.012,1,1],rare:[300,.012,1,1],mixed:[120,.03,3,1],fast:[25,.1,10,1],small:[25,.012,1,1],stacks:[60,.02,1,1000]}[kind],[n,base,copies,size]=K,since=T0+(now-hist)*day
 const wk=Array.from({length:60},()=>Math.exp(R.g()*shock-shock*shock/2)),f=t=>wk[Math.floor((t+70)/7)]
 const orders=[],trades=[],live=[];let ref=0,uid=1e6
 for(let i=0;i<n;i++){const h=base*(.4+.3*(i%6))*Math.exp(R.g()*.8),v=Math.exp(18+R.g()*1.2)/size
  for(let c=0;c<copies;c++){let t=-60+R.f()*80
   while(t<now+31){
    const type=(kind==='unique'?uid++*6+(i%6):i+6),end0=t+90,cancel=t+R.e()/.004,stop0=Math.min(end0,cancel);let left=size,x=t,touch=[[t,v]],nt=t+R.e()*20;const sales=[]
    const lot=size>1?Math.ceil(size*.1):1
    while(left>0&&x<stop0){const step=Math.min(stop0,x+1);if(R.f()<1-Math.exp(-h*f(x)*(step-x)*size/lot)){const s=x+R.f()*(step-x),q=Math.min(left,lot);left-=q;sales.push([s,q])}x=step}
    const stop=left===0?sales.at(-1)[0]:stop0
    // EMA only sees the changes made after the first import, and the last one before
    while(nt<stop){touch.push([nt,v]);nt+=R.e()*20}
    const upto=touch.filter(p=>p[0]<=now),sinceD=now-hist,before=upto.filter(p=>p[0]<sinceD),seen=[...before.slice(-1),...upto.filter(p=>p[0]>=sinceD)]
    if(t<=now&&seen.length&&stop>now-120){
     const alive=stop>now,ls=sales.filter(s=>s[0]<=now).reduce((a,s)=>a+s[1],0),last=seen.at(-1),r={mode:alive?'open':'closed',ref:String(++ref),character:1,type,location:1,total:size,left:size-ls,price:v,date:iso(T0+last[0]*day),days:90,was:seen.slice(0,-1).map(p=>[iso(T0+p[0]*day),v])}
     if(!alive){if(left>0)r.state=stop0===end0?'expired':'cancelled';if(left===0)r.exec=[iso(T0+stop*day),0];if(stop>sinceD)r.gone=T0+Math.min(now,Math.ceil(stop))*day}
     // The game gives a new full duration to nobody: the end stays 90 days after the start.
     r.days=Math.max(1,90-(last[0]-t))
     orders.push(r)
     if(alive)live.push({type,left:size-ls,total:size,net:v,until:end0-now,sales:sales.filter(s=>s[0]>now&&s[0]<=now+30)})
    }
    for(const [s,q] of sales)if(s<=now&&s>now-hist-30)trades.push({character:1,type,location:1,total:q,price:v,date:iso(T0+s*day)})
    t=stop+R.f()*4
   }}}
 return {orders,trades,live,at:T0+now*day,since:()=>since,category:t=>t%6}
}

const at=T0+120*day,since=()=>at-60*day,category=t=>t%6,one=(x={})=>({mode:'closed',character:1,type:7,location:1,total:1,left:0,price:1e6,date:iso(at-20*day),days:90,exec:[iso(at-10*day),0],...x}),deal=(x={})=>({character:1,type:7,location:1,total:1,price:1e6,date:iso(at-10*day),...x}),learn=(orders,trades)=>odds.learn({orders,trades,at,since,category})
const live=(n,x={})=>Array.from({length:n},()=>({type:7,left:1,total:1,net:1e6,until:60,...x}))
const learnt=learn(Array.from({length:10},()=>one()),Array.from({length:10},()=>deal()))
test('combined forecast: no data, nothing sold, no order',()=>{
 assert.equal(learn([],[]),null)
 assert.equal(learn([one({mode:'open',left:1})],[]),null)
 // A sale without any order of the player is not a sale from an order.
 assert.equal(learn([one()],[deal({type:9})]),null)
 const none=odds.play(null,live(3));assert.equal(none.range[90].high,0);assert.equal(none.sold.length,3)
 assert.deepEqual(odds.play(learnt,[]).range[30],{low:0,mid:0,high:0})
})
test('combined forecast: same data, same figures, in order and never above the orders',()=>{
 const a=odds.play(learnt,live(20)),b=odds.play(learnt,live(20));assert.deepEqual(a,b)
 a.range.forEach((r,n)=>{assert(r.low<=r.mid&&r.mid<=r.high&&r.high<=20e6);if(n)assert(r.low>=a.range[n-1].low&&r.mid>=a.range[n-1].mid&&r.high>=a.range[n-1].high)})
})
test('combined forecast: waiting, expired and cancelled orders lower the chance',()=>{
 const sold=Array.from({length:10},()=>one()),deals=Array.from({length:10},()=>deal()),base=learnt.of(7).chance
 for(const x of [{state:'expired',left:1,exec:null,date:iso(at-100*day),gone:at-5*day},{state:'cancelled',left:1,exec:null,date:iso(at-50*day),gone:at-5*day},{mode:'open',left:1,exec:null,date:iso(at-50*day)}])assert(learn([...sold,...Array.from({length:10},()=>one(x))],deals).of(7).chance<base*.7,JSON.stringify(x))
 // Without the time it left, only the days until its last change are sure: a cancelled order counts less.
 const known=learn([...sold,one({state:'cancelled',left:1,exec:null,date:iso(at-50*day),gone:at-5*day})],deals).days,unknown=learn([...sold,one({state:'cancelled',left:1,exec:null,date:iso(at-50*day)})],deals).days
 assert(known>unknown+40)
})
test('combined forecast: end of the order, parts of an order, one huge order',()=>{
 assert(odds.play(learnt,live(20,{until:2})).range[30].mid<odds.play(learnt,live(20)).range[30].mid*.6)
 const cut=odds.play(learnt,live(20,{until:2}));assert.deepEqual(cut.range[90],cut.range[10])
 const parts=learn([one({total:100})],Array.from({length:10},(_,n)=>deal({total:10,date:iso(at-(19-n)*day)})));assert(Math.abs(parts.of(7).lot-.1)<.001)
 const sure=learn(Array.from({length:200},(_,n)=>one({date:iso(at-(n%50+10)*day),exec:[iso(at-n%50*day),0]})),Array.from({length:200},(_,n)=>deal({date:iso(at-(n%50)*day)}))),same=odds.play(sure,live(40)).range[10],huge=odds.play(sure,[...live(39),...live(1,{net:39e6})]).range[10],wide=r=>(r.high-r.low)/r.mid
 assert(wide(huge)>wide(same)*1.5)
})
test('combined forecast: a price changed often keeps the first date',()=>{
 const was=[[iso(at-50*day),1e6]],often=learn([one({was})],[deal()]),once=learn([one()],[deal()]);assert(often.days>once.days+25)
})
test('combined forecast: right on invented traders, about 8 times out of 10 inside the range',()=>{
 let inside=0,all=0;const gap=[]
 for(const kind of ['rare','mixed','stacks'])for(let seed=0;seed<12;seed++){
  const w=trader(seed,kind,.2,60),p=odds.play(odds.learn(w),w.live).range[30],real=w.live.reduce((v,o)=>v+o.net*o.sales.reduce((a,x)=>a+x[1],0),0)
  all++;if(real>=p.low&&real<=p.high)inside++;gap.push(p.mid/real)
 }
 gap.sort((a,b)=>a-b);assert(inside/all>=.6,inside+'/'+all);assert(gap[gap.length>>1]>.8&&gap[gap.length>>1]<1.25,String(gap[gap.length>>1]))
})
test('combined forecast: the range follows its past results',()=>{
 const good={low:80,mid:100,high:120,real:110},bad={...good,real:160}
 assert.equal(odds.widen([bad,bad,bad]),odds.widen([]));assert(odds.widen([bad,bad,bad,bad])>odds.widen([good,good,good,good]));assert(odds.widen(Array(5).fill({...good,real:9999}))<=3)
})
