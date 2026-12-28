// Local demonstration of the whole site with fictitious pilots. Usage: node --import ./tests/hooks.mjs tests/server.mjs
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {world,pilots,reply} from './world.mjs'
import {extname} from 'node:path'
const port=Number(process.env.PORT||4173)
process.env.EMA_ORIGIN='http://localhost:'+port
const handler=(await import('../web/api/ema.js')).default
// The browser checks click much faster than a player: the limit itself is checked in tests/*.test.mjs.
const {limits}=await import('../web/lib/limit.js');limits.default=5000
const config=JSON.parse(await readFile(new URL('../web/vercel.json',import.meta.url)))
let slow=0,broken=false,extra=false
const many=Number(process.env.ROWS||60)
const purse=cid=>1234567.5+cid%10
const sold=cid=>Array.from({length:Math.min(many,2499)},(_,i)=>({transaction_id:cid*10000+i,type_id:34+i%3,location_id:60003760,quantity:1+i,date:new Date(Date.now()-i*3600000).toISOString(),unit_price:5.25,is_buy:i%3===0,client_id:700000+i%7}))
// Journal in agreement with the executions and the wallet: each line holds the balance after it.
function journal(cid){
 const now=new Date().toISOString(),old=new Date(Date.now()-7200500).toISOString()
 const list=[{id:cid,date:now,ref_type:'transaction_tax',amount:-321.5,description:'Sales tax'},{id:cid+1e9,date:now,ref_type:'brokers_fee',amount:-100},{id:cid+2e9,date:now,ref_type:'brokers_fee',amount:50},
  {id:cid+3e9,date:old,ref_type:'bounty_prizes',amount:1000},{id:cid+4e9,date:old,ref_type:'player_donation',amount:-500,first_party_id:cid,second_party_id:5},{id:cid+5e9,date:old,ref_type:'market_escrow',amount:-40},
  ...sold(cid).map(x=>({id:x.transaction_id+6e12,date:x.date,ref_type:'market_transaction',amount:x.quantity*x.unit_price*(x.is_buy?-1:1)}))].sort((x,y)=>Date.parse(y.date)-Date.parse(x.date)||y.id-x.id)
 let balance=purse(cid)
 return list.map(x=>{const line={...x,balance};balance-=x.amount;return line})
}
Object.assign(world.routes,{
 wallet:({cid})=>reply(purse(cid)),
 orders:({cid})=>reply(Array.from({length:extra&&cid%10===extra?6:4},(_,i)=>({order_id:cid*10+i,type_id:34+i%3,location_id:60003760,volume_total:i===1?1200:1000,volume_remain:400,issued:new Date().toISOString(),price:4.5+i,is_buy_order:i%2===0,duration:90}))),
 'orders/history':({cid})=>reply(['cancelled','expired','expired'].map((state,i)=>({order_id:cid*100+i,type_id:35,location_id:i===1?60003760:1035466617946,volume_total:10,volume_remain:[4,0,10][i],issued:new Date(Date.now()-(i===1?3*86400000:0)).toISOString(),price:i===1?5.25:9,is_buy_order:false,state}))),
 'wallet/transactions':({cid,url})=>reply(url.searchParams.has('from_id')?[]:sold(cid)),
 'wallet/journal':({cid})=>reply(journal(cid)),
 assets:()=>reply([{item_id:1,type_id:36,location_id:2,location_flag:'Cargo',quantity:77},{item_id:2,type_id:626,location_id:60003760,quantity:1,is_singleton:true},{item_id:6,type_id:626,location_id:60003760,quantity:1,is_singleton:true},{item_id:3,type_id:995,location_id:60003760,quantity:1},{item_id:4,type_id:995,location_id:60003760,quantity:3,is_blueprint_copy:true},{item_id:5,type_id:519,location_id:1035466617946,quantity:4}]),
 'assets/names':({options})=>reply(JSON.parse(options.body).map(id=>({item_id:id,name:id===2?'Vexor <b>Marchand</b>':'None'}))),
 'markets/prices/':()=>reply([{type_id:34,average_price:4},{type_id:36,average_price:70}],{expires:3600}),
 // Prices of the valuation only: the forecast asks for the sell orders alone and keeps its own checks.
 'markets/10000002/orders':({url})=>reply(url.searchParams.get('order_type')==='all'?[{order_id:99999991,location_id:60003760,price:url.searchParams.get('type_id')==='36'?80:5,is_buy_order:false}]:[]),
 'markets/10000043/orders':({url})=>reply(url.searchParams.get('type_id')==='36'?[1,2,3].map(n=>({order_id:n,location_id:60008494,price:87+n,is_buy_order:false})):[]),
 'characters/affiliation/':({options})=>reply(JSON.parse(options.body).map(id=>({character_id:id,corporation_id:800000+id%3}))),
 'universe/names/':({options})=>reply(JSON.parse(options.body).map(id=>({id,category:id>=800000&&id<900000?'corporation':'character',name:({34:'Tritanium',35:'Pyerite',36:'Mexallon',60003760:'Jita IV - Moon 4'})[id]||'Nom '+id})))
})
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.csv':'text/csv'}
http.createServer(async(req,res)=>{
 const url=new URL(req.url,process.env.EMA_ORIGIN)
 for(const h of config.headers[0].headers)res.setHeader(h.key,h.value)
 if(url.pathname==='/test'){const q=url.searchParams;if(q.has('slow'))slow=Number(q.get('slow'));if(q.has('extra'))extra=Number(q.get('extra'));if(q.has('broken'))broken=q.get('broken')==='1';if(q.has('revoke'))world.revoked.add(q.get('revoke'));if(q.has('hours')){const real=Date.now;Date.now=()=>real()+3600000*q.get('hours')};if(q.has('clear'))world.revoked.clear();return res.end(JSON.stringify({revocations:world.revocations.length}))}
 if(url.pathname==='/api/ema'){
  if(slow)await new Promise(r=>setTimeout(r,slow))
  if(broken){res.statusCode=502;return res.end('{}')}
  // The page may be left while a slow answer is prepared: that must not stop the server.
  let body='';try{for await(const x of req)body+=x}catch{return}
  req.query=Object.fromEntries(url.searchParams);try{req.body=JSON.parse(body||'{}')}catch{}
  res.status=s=>{res.statusCode=s;return res};res.json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
  return handler(req,res)
 }
 try{
  const path=url.pathname==='/'||url.pathname==='/callback'?'/index.html':url.pathname
  if(path.includes('..')||path.includes('node_modules'))throw 0
  const data=await readFile(new URL('../web'+path,import.meta.url))
  res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(data)
 }catch{res.statusCode=404;res.end()}
}).listen(port,()=>console.log('http://localhost:'+port,Object.keys(pilots).join(' ')))
