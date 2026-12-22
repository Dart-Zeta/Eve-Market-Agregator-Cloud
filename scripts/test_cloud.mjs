import fs from 'node:fs'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const code=fs.readFileSync(new URL('../web/api/ema.js',import.meta.url),'utf8')
const db=new Map()
process.env.EMA_CLIENT_ID='sample'
process.env.EMA_DATA_KEY=randomBytes(32).toString('hex')
const src=code.replace(/^import .* from '@vercel\/blob'.*$/m,'const {get,put,head}=globalThis.mock').replace(/^import .* from 'jose'.*$/m,'const createRemoteJWKSet=()=>null').replace('async function exchange(params){','async function exchange(params){ return {cid:params.code==="second"?2:1,owner:"owner",name:"pilot",refresh:"private",access:"private"};')+'\nexport {dispatch,open,seal,hash}'
globalThis.mock={head:async()=>({etag:'t'}),get:async k=>db.has(k)?{blob:{etag:'t'},statusCode:200,stream:db.get(k)}:null,put:async(k,v,o)=>{assert.equal(o.access,'private');assert(!v.includes('private'));assert.equal(o.ifMatch,db.has(k)?'t':undefined);db.set(k,v);return {etag:'t'}}}
const {dispatch,open,seal,hash}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
async function login(token='',code='test'){
 const {url,nonce,state}=await dispatch('start',{lang:'fr',label:token?'Alt':undefined},token)
 assert.equal(new URL(url).searchParams.get('redirect_uri'),'https://eve-market-aggregator-cloud.vercel.app/callback')
 await assert.rejects(dispatch('finish',{code,state:'wrong',nonce},token))
 return dispatch('finish',{code,state,nonce},token)
}
const {token}=await login()
const {ticket}=await login(token,'second')
const result=await dispatch('confirm',{ticket},token)
assert.equal(result.accounts.length,2)
assert(!JSON.stringify(result).includes('private'))
await dispatch('language',{lang:'it'},token)
await dispatch('logout',{},token)
await assert.rejects(dispatch('profile',{},token))
assert.equal((await login()).lang,'it')
assert.equal((await login('','second')).accounts.length,2)
console.log('OK: PKCE callback, state, accounts, profile persistence, logout (mock services)')
const fresh=await login()
globalThis.fetch=async url=>{
 const data=url.endsWith('/wallet')?1234:url.endsWith('/orders')?Array.from({length:3501},(_,i)=>({order_id:i+1,type_id:34,location_id:60003760,volume_total:5,volume_remain:1,issued:'2026-01-01',price:1})):[]
 return Response.json(data)
}
const synced=await dispatch('sync',{id:fresh.accounts[0].characters[0].id},fresh.token)
assert.equal(synced.accounts[0].characters[0].balance,1234)
const first=await dispatch('orders',{},fresh.token)
assert.equal(first.next,3500)
assert.equal((await dispatch('orders',{offset:first.next},fresh.token)).rows.length,1)
globalThis.fetch=async url=>url.endsWith('/orders')?new Response(null,{status:429}):Response.json(url.endsWith('/wallet')?2500:[])
assert.equal((await dispatch('sync',{id:fresh.accounts[0].characters[0].id},fresh.token)).accounts[0].characters[0].failures.includes('esi_orders_429'),true)
assert.equal((await dispatch('orders',{},fresh.token)).rows.length,3500)
console.log('OK: sync, pagination, ESI failure and retained data')
const entries=[...db.keys()].filter(k=>k.startsWith('v2/'))
assert.equal(entries.length,1)
assert.ok(db.get(entries[0]).length<150000)
const normalSet=db.set.bind(db)
let failures=0
db.set=(k,v)=>{
 if(failures++===0)throw new Error('test outage')
 return normalSet(k,v)
}
assert.equal((await dispatch('language',{lang:'de'},fresh.token)).lang,'de')
assert.equal(failures,2)
let writes=0
db.set=(k,v)=>{writes++;normalSet(k,v);throw new Error('connection lost after write')}
assert.equal((await dispatch('language',{lang:'ru'},fresh.token)).lang,'ru')
assert.equal(writes,1)
db.set=normalSet
console.log('OK: compression, retry after outage, lost confirmation')
let raced=false
db.set=(k,v)=>{
 if(!raced){raced=true;throw Error('interrupted')}
 return normalSet(k,v)
}
globalThis.fetch=async url=>Response.json(url.endsWith('/wallet')?400:[])
const updated=await dispatch('sync',{id:fresh.accounts[0].characters[0].id},fresh.token)
assert.equal(updated.accounts[0].characters[0].balance,400)
assert.equal((await dispatch('profile',{},fresh.token)).lang,'ru')
console.log('OK: sync after write failure')
const uid=open('session',fresh.token).uid
const path='v2/'+hash(uid)+'.bin',old='profiles/'+uid
const legacy=seal(old,open(path,db.get(path)))
db.delete(path);db.set(old,legacy)
assert.equal((await dispatch('profile',{},fresh.token)).lang,'ru')
await dispatch('language',{lang:'fr'},fresh.token)
assert.equal(db.get(old),legacy)
assert.equal((await dispatch('profile',{},fresh.token)).lang,'fr')
assert.equal((await dispatch('orders',{},fresh.token)).rows.length,0)
const raceToken=(await login()).token
let race=true
db.set=(k,v)=>{
 if(race){
  race=false
  const winner=open(k,db.get(k))
  winner.lang='de'
  normalSet(k,seal(k,winner))
  throw new Error('Precondition failed')
 }
 return normalSet(k,v)
}
await dispatch('logout',{},raceToken)
assert.equal((await dispatch('profile',{},fresh.token)).lang,'de')
await assert.rejects(dispatch('profile',{},raceToken))
assert.equal(db.get(old),legacy)
db.set=normalSet
console.log('OK: legacy migration, session revocation and concurrent language change')
// Two independent logins before linking the second character.
db.clear()
const primary=await login()
const secondary=await login('','second')
const secondaryKey='v2/'+hash(open('session',secondary.token).uid)+'.bin'
const saved=db.get(secondaryKey)
const begin=await dispatch('start',{lang:'fr',account:primary.accounts[0].id},primary.token)
const link=await dispatch('finish',{code:'second',nonce:begin.nonce,state:begin.state},primary.token)
assert.equal(link.external,true)
assert.equal((await dispatch('confirm',{ticket:link.ticket},primary.token)).error,'link_changed')
await assert.rejects(dispatch('confirm',{ticket:link.ticket,syncOnly:true},secondary.token))
const grouped=await dispatch('confirm',{ticket:link.ticket,syncOnly:true},primary.token)
assert.equal(grouped.accounts[0].characters.length,2)
assert.equal(db.get(secondaryKey),saved)
assert.equal((await login('','second')).accounts[0].characters.length,1)
assert.equal((await login()).accounts[0].characters.length,2)
db.clear()
const pilot=await login()
const attempt=await dispatch('start',{lang:'fr',label:pilot.accounts[0].label},pilot.token)
const duplicate=await dispatch('finish',{code:'second',nonce:attempt.nonce,state:attempt.state},pilot.token)
assert.equal(duplicate.reuse,true)
const merged=await dispatch('confirm',{ticket:duplicate.ticket},pilot.token)
assert.equal(merged.accounts.length,1)
assert.equal(merged.accounts[0].characters.length,2)
console.log('OK: independent accounts, explicit consent, wrong session rejected, duplicate account name')
let attempts=0,limit=1
globalThis.fetch=async url=>{
 if(url.endsWith('/orders')){
  if(++attempts<=limit)return new Response(null,{status:504,headers:{'Retry-After':'0'}})
  return Response.json([{order_id:12,type_id:34,location_id:60003760,volume_total:5,volume_remain:1,issued:'2026-01-01',price:1}])
 }
 return Response.json(url.endsWith('/wallet')?limit*100:[])
}
const syncOne=async()=> (await dispatch('sync',{id:pilot.accounts[0].characters[0].id},pilot.token)).accounts[0].characters[0]
const recovered=await syncOne()
assert.equal(attempts,2)
assert.equal(recovered.status,'')
attempts=0;limit=3
const partial=await syncOne()
assert.equal(attempts,3)
assert.equal(partial.balance,300)
assert.deepEqual(partial.failures,['esi_orders_504'])
assert.equal(partial.synced,recovered.synced)
assert.equal((await dispatch('orders',{},pilot.token)).rows.length,1)
assert.equal((await syncOne()).status,'')
console.log('OK: 504, retry, retained open orders, updated balance, recovery')
