// Prices and lowest sale price of the trial screens of the administration. No browser, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const source=name=>fs.readFileSync(new URL('../web/'+name,import.meta.url),'utf8')
const page=new Function('localStorage','window','const $=()=>({}),t=x=>x,localeOf=x=>x;let lang="fr";'+source('book.js')+source('least.js')+source('trials.js')+';return {ticks,trials,least,profit,set:b=>{book=b}}')({},{emaDemo:true})
test('ticks: four significant digits, as in the game',()=>{
 const {up,over,under}=page.ticks
 assert.deepEqual([95e6,120e6,1000,1001,10,.05,5.1,999900,1e9].map(under),[94990000,119900000,999.9,1000,9.99,.04,5.09,999800,999900000])
 assert.deepEqual([95e6,9999,1000,4.05,.01].map(over),[95010000,10000,1001,4.06,.02])
 assert.deepEqual([123456,1000,1000.01,99995,5].map(up),[123500,1000,1001,100000,5])
 for(let i=0,v=.013;i<400;i++,v*=1.09){const x=up(v);assert(x>=v-1e-6&&under(x)<x&&over(x)>x&&under(over(x))===x,'step at '+v)}
})
test('lowest price of an item not on sale yet: every fee is covered, and the wanted gain',()=>{
 const now=Date.now(),date=d=>new Date(now-d*86400000).toISOString()
 page.set({rows:[{mode:'trades',ref:'1',character:1,date:date(5),buy:true,type:34,location:1,total:1000,left:0,price:100},{mode:'trades',ref:'2',character:1,date:date(3),buy:false,type:34,location:1,total:500,left:0,price:200},{mode:'closed',ref:'3',character:1,date:date(3),buy:false,type:34,location:1,total:500,left:0,price:200}],fees:[{character:1,date:date(3),kind:'transaction_tax',amount:-5000},{character:1,date:date(3),kind:'brokers_fee',amount:-2000}]})
 const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' / '+b),x=page.least.fresh(34,1,500)
 near(x.tax,.05);near(x.broker,.02);near(x.cost,100);near(x.min,100/(1-.05-.02*1.5))
 near(page.least.fresh(34,1,500,.1).min,110/(1-.05-.02*1.5))
 // One unit: both fees reach the minimum of 100 ISK.
 near(page.least.fresh(34,1,1).min,(100+200)/(1-.05))
 assert.equal(page.least.fresh(35,1,1),null);assert.equal(page.least.fresh(44992,1,1),null)
})
test('the player page never names the trial screens',()=>{
 for(const file of ['index.html','demo.html','app.js','mobile.js','news.js','functions.js','tips.js'])assert(!/trials|restock|admin-market/.test(source(file)),file)
})
