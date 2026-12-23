import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './world.mjs'
import {randomUUID} from 'node:crypto'
world.owner.a=randomUUID()
import {store} from '../web/lib/store.js'
const handler=(await import('../web/api/ema.js')).default,cron=(await import('../web/api/cron.js')).default,usage=(await import('../web/api/usage.js')).default
if(store.close){test.after(()=>store.close());await store.saveSetting('run',null);await store.saveSetting('auto',{})}
console.warn=console.log=()=>{}
const host='eve-market-aggregator-cloud.vercel.app'
async function call(action,body={},{headers={},method='POST',to=handler}={}){
 const out={status:200,headers:{}}
 const res={setHeader:(k,v)=>{out.headers[k]=v},status(s){out.status=s;return this},json(x){out.body=x},end(){}}
 await to({method,query:{action},body,headers:{origin:'https://'+host,host,'content-type':'application/json','x-real-ip':'9.9.9.9',...headers}},res)
 return out
}
test('protected cookie, never in the answer',async()=>{
 const s=(await call('start',{lang:'fr'})).body,r=await call('finish',{code:'a',state:s.state,nonce:s.nonce})
 const cookie=r.headers['Set-Cookie']
 assert.match(cookie,/^__Host-ema=.+; Path=\/; Secure; HttpOnly; SameSite=Lax/)
 assert.equal(r.body.token,undefined)
 const mine={headers:{cookie:'x=1; '+cookie.split(';')[0]}}
 assert.equal((await call('profile',{},mine)).body.accounts.length,1)
 assert.match((await call('logout',{},mine)).headers['Set-Cookie'],/Max-Age=0/)
 assert.equal((await call('profile',{},mine)).status,403)
})
test('a refused request never signs the player out',async()=>{
 world.owner.b=randomUUID()
 const s=(await call('start',{lang:'fr'})).body,r=await call('finish',{code:'b',state:s.state,nonce:s.nonce}),cookie=r.headers['Set-Cookie'].split(';')[0]
 for(const o of [{method:'GET'},{headers:{origin:'https://evil.example'}},{}]){
  const x=await call('admin-status',{},{...o,headers:{cookie,...o.headers}})
  assert.equal(x.status,403);assert.equal(x.headers['Set-Cookie'],undefined)
 }
 assert.match((await call('profile',{},{headers:{cookie:cookie.slice(0,-4)+'AAAA'}})).headers['Set-Cookie'],/Max-Age=0/)
})
test('refused requests',async()=>{
 assert.deepEqual((await call('profile')).body,{})
 assert.equal((await call('health',{},{method:'GET'})).status,403)
 assert.equal((await call('profile',{},{headers:{origin:'https://evil.example'}})).status,403)
 assert.equal((await call('profile',{},{headers:{'content-type':'text/plain'}})).status,400)
 assert.equal((await call('profile',{x:'y'.repeat(10001)})).status,400)
 assert.equal((await call('orders')).status,403)
 let last;for(let n=0;n<7;n++)last=await call('delete',{},{headers:{'x-real-ip':'8.8.8.8'}})
 assert.equal(last.status,429)
})
test('daily task needs its secret',async()=>{
 for(const authorization of [undefined,'Bearer x'])assert.equal((await call('',{},{to:cron,method:'GET',headers:{authorization}})).status,404)
 assert.equal((await call('',{},{to:cron,method:'GET',headers:{authorization:'Bearer sample-cron-secret-0123'}})).status,200)
 // The hourly figures use the same secret and never import.
 for(const authorization of [undefined,'Bearer x'])assert.equal((await call('',{},{to:usage,method:'GET',headers:{authorization}})).status,404)
 const n=world.calls.length;assert.equal((await call('',{},{to:usage,method:'GET',headers:{authorization:'Bearer sample-cron-secret-0123'}})).status,200);assert.equal(world.calls.length,n)
})
