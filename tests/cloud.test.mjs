import test,{beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {files,faults,ops} from './blob.mjs'
import {world,resetWorld,reply} from './world.mjs'
import {resetPause,stock,nest,whois} from '../web/lib/esi.js'
import {readJournal,valuation,joinDay,dayOf,offers} from '../web/lib/ledger.js'
import {carry,link,number} from '../web/lib/clients.js'
import {allow,limits} from '../web/lib/limit.js'
import {study,holdings,joinRecord,odd,mostLines} from '../web/valuation.js'
import {regionOf} from '../web/lib/places.js'
import {seal,open,openWith,hash,wait} from '../web/lib/util.js'
import {keys,keyState,release} from '../web/lib/config.js'
const {dispatch,daily,syncCharacter}=await import('../web/lib/app.js')
const {store}=await import('../web/lib/store.js')
const isPg=store.kind==='postgres'
const forgetRun=()=>store.saveSetting?.('run',null)
// Settings of a previous test run were written with another key.
if(isPg){await forgetRun();await store.saveSetting('auto',{})}
if(isPg)test.after(()=>store.close())
console.warn=()=>{}
beforeEach(()=>{files.clear();faults.put=faults.del=null;resetWorld();resetPause()})
const cid=(r,name)=>r.accounts.flatMap(a=>a.characters).find(c=>c.name===name)
async function login(code='a'){const s=await dispatch('start',{lang:'fr'},'');return dispatch('finish',{code,state:s.state,nonce:s.nonce},'')}
async function add(token,code,label){
 const s=await dispatch('start',{lang:'fr',label},token),t=await dispatch('finish',{code,state:s.state,nonce:s.nonce},token)
 return {ticket:t,result:t.error?t:await dispatch('confirm',{ticket:t.ticket,syncOnly:!!t.external},token)}
}
let serial=0
// PostgreSQL keeps data between tests, so each test uses its own owner marks.
const fresh=()=>{serial++;for(const p of 'abcd')world.owner[p]='o'+serial+p+randomBytes(4).toString('hex')}
const order=(n,x={})=>({order_id:n,type_id:34,location_id:60003760,volume_total:10,volume_remain:4,issued:'2026-12-01T10:00:00Z',price:2.5,is_buy_order:true,duration:90,...x})
const trade=(n,x={})=>({transaction_id:n,type_id:35,location_id:60003760,quantity:3,date:'2026-12-02T10:00:00Z',unit_price:7,is_buy:false,...x})
const market=()=>Object.assign(world.routes,{
 orders:()=>reply([order(1),order(2,{is_buy_order:false})],{expires:1200,etag:'"o1"'}),
 'orders/history':()=>reply([order(3,{state:'expired',volume_remain:0}),order(4,{state:'cancelled',volume_remain:10})],{expires:3600}),
 'wallet/transactions':()=>reply([trade(5),trade(6)],{expires:3600}),
 'wallet/journal':()=>reply([{id:7,date:'2026-12-02T10:00:00Z',ref_type:'transaction_tax',amount:-1.5,description:'Sales tax paid by Ana'},{id:8,date:'2026-12-02T10:00:00Z',ref_type:'player_donation',amount:99}],{expires:3600}),
 assets:()=>reply([{item_id:100,type_id:34,location_id:60003760,quantity:5},{item_id:101,type_id:35,location_id:100,quantity:2}],{expires:3600})})

const later=async(ms,work)=>{const now=Date.now;try{Date.now=()=>now()+ms;return await work()}finally{Date.now=now}}
test('sign-in: PKCE, state, profile persistence, no token sent to the page',async()=>{
 fresh()
 const s=await dispatch('start',{lang:'it'},''),q=new URL(s.url).searchParams
 await assert.rejects(dispatch('finish',{code:'a',state:'other',nonce:s.nonce},''))
 const r=await dispatch('finish',{code:'a',state:s.state,nonce:s.nonce},'')
 assert.equal(createHash('sha256').update(world.verifier).digest('base64url'),q.get('code_challenge'))
 assert.equal(r.lang,'it')
 assert(!JSON.stringify(r).includes('secret'))
 for(const v of files.values())assert(!v.includes('secret'))
 await dispatch('language',{lang:'de'},r.token)
 await dispatch('logout',{},r.token)
 await assert.rejects(dispatch('profile',{},r.token))
 assert.equal((await login()).lang,'de')
})
test('forecast choice: old and new forms',async()=>{
 fresh();const {token}=await login(),keep=async p=>(await dispatch('prefs',{rows:10,blocks:null,...p},token)).prefs?.forecast||(await dispatch('profile',{},token)).prefs?.forecast||'own'
 assert.equal(await keep({forecast:'combined'}),'combined');assert.equal((await dispatch('profile',{},token)).prefs.forecast,'combined')
 assert.equal(await keep({market:false}),'combined');assert.equal(await keep({market:true}),'market');assert.equal(await keep({market:false}),'own')
 await assert.rejects(dispatch('prefs',{rows:10,blocks:null,forecast:'x'},token),{status:400})
})
test('sign-in: invalid CCP tokens are refused',async()=>{
 fresh()
 for(const claims of [{iss:'https://evil.example'},{aud:'sample-client'},{aud:['EVE Online']},{exp:1},{scp:['x']},{sub:'CHARACTER:EVE:0'},{owner:null},{owner:''}]){
  world.claims=claims;await assert.rejects(login(),JSON.stringify(claims))
 }
 world.claims={};world.wrongKey=true;await assert.rejects(login())
 world.wrongKey=false;assert.ok((await login()).token)
})
test('two simultaneous first sign-ins share one profile',async()=>{
 fresh()
 const [x,y]=await Promise.all([login(),login()])
 await dispatch('language',{lang:'ru'},x.token)
 assert.equal((await dispatch('profile',{},y.token)).lang,'ru')
 if(!isPg)assert.equal([...files.keys()].filter(k=>k.startsWith('v2/')).length,1)
})
test('synchronisation: rows, fees, stock, every order',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id
 const r=await dispatch('sync',{id},token)
 assert.deepEqual(cid(r,'Ana').counts,{assets:2,buy:1,sell:1})
 const {rows}=await dispatch('orders',{},token)
 assert.deepEqual(rows.map(r=>r.ref).sort(),['1','2','3','4','5','6'])
 assert.equal(rows.find(r=>r.ref==='3').state,'expired');assert.equal(rows.find(r=>r.ref==='4').state,'cancelled')
 const extras=await dispatch('extras',{},token)
 assert.deepEqual(extras.fees.map(f=>[f.ref,f.amount]),[['7',-1.5]])
 assert.deepEqual(extras.stock.sort(),[[id,34,60003760,5],[id,35,60003760,2]])
})
test('CCP cache: no request before expiry, then If-None-Match',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id
 await dispatch('sync',{id},token)
 // wallet has no Expires header here, so a one minute minimum applies
 const n=world.calls.length,puts=ops.put
 await dispatch('sync',{id},token)
 assert.equal(world.calls.length,n);assert.equal(ops.put,puts)
 const now=Date.now
 try{
  Date.now=()=>now()+1300000
  world.routes.orders=({options})=>options.headers['If-None-Match']==='"o1"'?reply(null,{status:304,expires:1200}):assert.fail('no ETag')
  await dispatch('sync',{id},token)
  assert.deepEqual(world.calls.slice(n).map(c=>c.route).filter(r=>r!=='markets/prices/').sort(),['orders','wallet'])
  assert.equal((await dispatch('orders',{},token)).rows.filter(r=>r.mode==='open').length,2)
 }finally{Date.now=now}
})
test('420 and 429 stop every other request',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id
 world.routes.wallet=()=>reply({},{status:420,'x-esi-error-limit-reset':'30'})
 for(const r of ['orders','orders/history','wallet/transactions','wallet/journal','assets'])world.routes[r]=async()=>{await new Promise(r=>setTimeout(r,30));return reply([],{status:503})}
 const r=await dispatch('sync',{id},token)
 assert.equal(cid(r,'Ana').status,'partial')
 assert.equal(world.calls.length,6,'no retry during the pause')
 resetPause()
 assert.equal((await dispatch('sync',{id},token)).error,'esi_limited','the pause is stored')
 assert.equal(world.calls.length,6)
})
test('504: retry, partial result, previous data kept',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id
 world.routes.orders=({n})=>n<2?reply({},{status:504,'retry-after':'0'}):reply([order(1)])
 assert.equal(cid(await dispatch('sync',{id},token),'Ana').status,'')
 const now=Date.now
 try{
  Date.now=()=>now()+90000
  world.routes.orders=()=>reply({},{status:504,'retry-after':'0'})
  world.routes.wallet=()=>reply(777)
  const c=cid(await dispatch('sync',{id},token),'Ana')
  assert.deepEqual([c.balance,c.failures],[777,['esi_orders_504']])
  assert.equal((await dispatch('orders',{},token)).rows.filter(r=>r.mode==='open').length,1)
 }finally{Date.now=now}
})
test('transactions and pages are complete',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id
 world.routes['wallet/transactions']=({url})=>{const from=Number(url.searchParams.get('from_id')||99999);return reply(from===99999?Array.from({length:2500},(_,i)=>trade(5000-i)):[trade(2501),trade(2400)])}
 world.routes['orders/history']=({url})=>reply([order(9000+Number(url.searchParams.get('page')))],{'x-pages':'3'})
 await dispatch('sync',{id},token)
 const {rows}=await dispatch('orders',{},token)
 assert.equal(rows.filter(r=>r.mode==='trades').length,2501)
 assert.equal(rows.filter(r=>r.mode==='closed').length,3)
})
test('revoked character: precise error, other characters continue, new sign-in repairs',async()=>{
 fresh();market()
 const {token}=await login(),r=(await add(token,'b','Second')).result
 // A passing refusal of CCP: the next import repairs it without the player.
 world.revoked.add('b');assert.equal((await dispatch('sync',{id:cid(r,'Bo').id},token)).error,'invalid_grant');world.revoked.clear()
 assert.equal((await dispatch('sync',{id:cid(r,'Bo').id},token)).state,'updated');assert.equal(cid(await dispatch('profile',{},token),'Bo').status,'')
 const real=Date.now;Date.now=()=>real()+7200000
 try{
 world.revoked.add('b')
 assert.equal((await dispatch('sync',{id:cid(r,'Bo').id},token)).error,'invalid_grant')
 assert.equal((await dispatch('sync',{id:cid(r,'Ana').id},token)).error,undefined)
 assert.equal(cid(await dispatch('profile',{},token),'Bo').status,'revoked')
 world.revoked.clear()
 const s=await dispatch('start',{lang:'fr',account:r.accounts[1].id},token),t=await dispatch('finish',{code:'b',state:s.state,nonce:s.nonce},token)
 assert.equal(cid(await dispatch('confirm',{ticket:t.ticket},token),'Bo').status,'')
 }finally{Date.now=real}
})
test('transferred character closes every session',async()=>{
 fresh()
 const x=await login(),y=await login()
 world.owner.a='someone-else-'+randomBytes(4).toString('hex')
 await assert.rejects(dispatch('sync',{id:cid(x,'Ana').id},x.token),{status:403})
 for(const s of [x,y])await assert.rejects(dispatch('profile',{},s.token),{status:403})
 const z=await login()
 assert.equal((await dispatch('orders',{},z.token)).rows.length,0)
})
test('same character synchronised from two devices',async()=>{
 fresh();market()
 const x=await login(),y=await login(),id=cid(x,'Ana').id
 const r=await Promise.all([dispatch('sync',{id},x.token),dispatch('sync',{id},y.token),dispatch('language',{lang:'es'},y.token)])
 assert(r.every(x=>!x.error))
 const p=await dispatch('profile',{},x.token)
 assert.equal(p.lang,'es');assert.equal(cid(p,'Ana').counts.buy,1)
})
test('isolation between players, forged and missing tokens',async()=>{
 fresh();market()
 const x=await login(),y=await login('b')
 const idx=cid(x,'Ana').id
 await dispatch('sync',{id:idx},x.token)
 assert.equal((await dispatch('orders',{},y.token)).rows.length,0)
 await assert.rejects(dispatch('sync',{id:999},y.token))
 await assert.rejects(dispatch('profile',{},x.token.slice(0,-3)+'abc'))
 for(const action of ['profile','orders','extras','delete','admin-status','names'])await assert.rejects(dispatch(action,{ids:[],confirm:true},''),{status:403})
 await assert.rejects(dispatch('admin-status',{},y.token),{status:403})
 await assert.rejects(dispatch('admin-backup',{},y.token),{status:403})
})
test('character already in another profile: consent and separation',async()=>{
 fresh();market()
 const x=await login(),y=await login('b')
 await dispatch('sync',{id:cid(y,'Bo').id},y.token)
 const s=await dispatch('start',{lang:'fr',label:'Alt'},x.token),t=await dispatch('finish',{code:'b',state:s.state,nonce:s.nonce},x.token)
 assert.equal(t.external,true)
 assert.equal((await dispatch('confirm',{ticket:t.ticket},x.token)).error,'link_changed')
 await assert.rejects(dispatch('confirm',{ticket:t.ticket,syncOnly:true},y.token))
 const r=await dispatch('confirm',{ticket:t.ticket,syncOnly:true},x.token)
 assert.equal(r.accounts.length,2)
 assert.equal((await dispatch('orders',{},x.token)).rows.length,0,'nothing copied from the other profile')
 // Removing it here leaves the original profile reachable.
 await dispatch('unlink',{id:cid(r,'Bo').id},x.token)
 assert.equal((await dispatch('orders',{},(await login('b')).token)).rows.length,6)
})
test('duplicate account name is proposed, not refused',async()=>{
 fresh()
 const x=await login(),{ticket,result}=await add(x.token,'b','Ana')
 assert.equal(ticket.reuse,true);assert.equal(result.accounts.length,1);assert.equal(result.accounts[0].characters.length,2)
 await assert.rejects(dispatch('rename',{account:result.accounts[0].id,label:' '},x.token))
})
test('an EVE account holds three characters at most, and a character can change account',async()=>{
 fresh();market()
 const x=await login(),first=x.accounts[0].id,join=async(code,account)=>{const s=await dispatch('start',{lang:'fr',account},x.token),t=await dispatch('finish',{code,state:s.state,nonce:s.nonce},x.token);return {t,r:await dispatch('confirm',{ticket:t.ticket,syncOnly:!!t.external},x.token)}}
 await join('b',first);const three=await join('c',first);assert.equal(three.t.full,undefined);assert.equal(three.r.accounts[0].characters.length,3)
 const names=r=>r.accounts.map(a=>[a.label,a.characters.map(c=>c.name).join()])
 let {t,r}=await join('d',first);assert.equal(t.full,'Ana');assert.equal(t.label,'Di');assert.deepEqual(names(r),[['Ana','Ana,Bo,Cy'],['Di','Di']])
 // A renewal in a full account is not a new character.
 const again=await join('b',first);assert.equal(again.t.full,undefined);assert.deepEqual(names(again.r),names(r))
 const move=(name,account)=>dispatch('move',{id:cid(r,name).id,account},x.token)
 await assert.rejects(move('Di',first).then(v=>{if(v.error)throw Error(v.error)}))
 await dispatch('sync',{id:cid(r,'Bo').id},x.token);const lines=async()=>(await dispatch('orders',{},x.token)).rows.filter(l=>l.character===cid(r,'Bo').id).length,before=await lines();assert(before>0)
 assert.deepEqual(names(await move('Bo',r.accounts[1].id)),[['Ana','Ana,Cy'],['Di','Di,Bo']]);assert.equal(await lines(),before,'the history follows')
 for(const bad of [r.accounts[1].id,999,'1',undefined])await assert.rejects(move('Bo',bad))
 assert.deepEqual(names(await move('Bo',null)),[['Ana','Ana,Cy'],['Di','Di'],['Bo','Bo']])
 await assert.rejects(move('Bo',null));await assert.rejects(dispatch('move',{id:999,account:first},x.token))
 // An account left empty goes.
 assert.deepEqual(names(await move('Bo',first)),[['Ana','Ana,Cy,Bo'],['Di','Di']])
})
test('an account is added from the CCP sign-in alone',async()=>{
 fresh()
 const x=await login(),{ticket,result}=await add(x.token,'b')
 assert.equal(ticket.label,'Bo');assert.equal(ticket.reuse,false)
 assert.deepEqual(result.accounts.map(a=>a.label),['Ana','Bo'])
 await dispatch('rename',{account:result.accounts[1].id,label:'Cy'},x.token)
 const third=(await add(x.token,'c')).result
 assert.deepEqual(third.accounts.map(a=>[a.label,a.characters.length]),[['Ana',1],['Cy',1],['Cy 2',1]])
 assert.equal((await add(x.token,'c')).result.accounts.length,3,'known character renews its authorisation')
})
test('unlink removes data, revokes at CCP, protects the current character',async()=>{
 fresh();market()
 const x=await login(),{result}=await add(x.token,'b','Second'),b=cid(result,'Bo').id
 await dispatch('sync',{id:b},x.token)
 await assert.rejects(dispatch('unlink',{id:cid(result,'Ana').id},x.token))
 const p=await dispatch('unlink',{id:b},x.token)
 assert.equal(p.accounts.length,1);assert(world.revocations[0].startsWith('b.'))
 assert.equal((await dispatch('orders',{},x.token)).rows.length,0)
 assert.equal((await login('b')).accounts[0].characters.length,1,'new independent profile')
})
test('account deletion is complete and repeatable after an outage',async()=>{
 fresh();market()
 const x=await login();await dispatch('sync',{id:cid(x,'Ana').id},x.token)
 await assert.rejects(dispatch('delete',{},x.token))
 if(!isPg){
  faults.del=path=>path.startsWith('v2/')
  await assert.rejects(dispatch('delete',{confirm:true},x.token))
  faults.del=null
 }
 await dispatch('delete',{confirm:true},x.token)
 await assert.rejects(dispatch('profile',{},x.token),{status:403})
 assert.equal(files.size,0)
 assert.equal((await dispatch('orders',{},(await login()).token)).rows.length,0)
})
test('disconnect all devices',async()=>{
 fresh()
 const x=await login(),y=await login()
 await dispatch('logout-all',{},x.token)
 for(const s of [x,y])await assert.rejects(dispatch('profile',{},s.token))
})
test('restore an export: adds missing lines only, checks fields',async()=>{
 fresh();market()
 const x=await login(),id=cid(x,'Ana').id
 await dispatch('sync',{id},x.token)
 const row={mode:'trades',ref:'1000',date:'2025-01-01T00:00:00Z',buy:true,type:34,location:60003760,total:5,left:0,price:1}
 assert.equal((await dispatch('restore',{id,rows:[row,{...row,ref:'5',price:999}]},x.token)).restored,1)
 assert.equal((await dispatch('orders',{},x.token)).rows.find(r=>r.ref==='5').price,7)
 assert.equal((await dispatch('restore',{id,rows:[{...row,mode:'closed',ref:'1001',state:'cancelled'}]},x.token)).restored,1)
 assert.equal((await dispatch('orders',{},x.token)).rows.find(r=>r.ref==='1001').state,'cancelled')
 for(const bad of [{mode:'closed',state:'<b>'},{mode:'open'},{ref:'<b>'},{price:-1},{total:1.5},{date:'x'}])await assert.rejects(dispatch('restore',{id,rows:[{...row,...bad}]},x.token),JSON.stringify(bad))
})
test('item names: one unknown identifier does not lose the others',async()=>{
 fresh()
 const x=await login()
 world.routes['universe/names/']=({options})=>{const ids=JSON.parse(options.body);return ids.includes(666)?reply({},{status:404}):reply(ids.map(id=>({id,name:'N'+id})))}
 const {names}=await dispatch('names',{ids:[34,35,666,36]},x.token)
 assert.deepEqual(names,{34:'N34',35:'N35',36:'N36'})
})
test('average prices: read once, kept when CCP fails',async()=>{
 fresh()
 const x=await login(),read=async()=>(await dispatch('prices',{},x.token)).prices
 world.routes['markets/prices/']=()=>reply({},{status:503});assert.equal(await read(),null)
 world.routes['markets/prices/']=()=>reply([{type_id:34,average_price:3.9,adjusted_price:3},{type_id:35,adjusted_price:2}],{expires:3600})
 const good={34:3.9}
 await later(120000,async()=>{assert.deepEqual(await read(),good);await read();assert.equal(world.calls.filter(c=>c.route==='markets/prices/').length,2)})
 world.routes['markets/prices/']=()=>reply({},{status:503})
 await later(8000000,async()=>assert.deepEqual(await read(),good))
 await assert.rejects(dispatch('prices',{},''))
})
test('blueprint copies are counted apart; every order is linked again once',async()=>{
 fresh();market();publicNames()
 world.routes.assets=()=>reply([{item_id:1,type_id:34,location_id:60003760,quantity:5},{item_id:2,type_id:34,location_id:60003760,quantity:1,is_blueprint_copy:true},{item_id:3,type_id:35,location_id:60003760,quantity:1,is_blueprint_copy:true}],{expires:3600})
 world.routes['wallet/transactions']=()=>reply([trade(5,{type_id:34,unit_price:2.5,is_buy:true,client_id:700001})],{expires:3600})
 world.routes['orders/history']=()=>reply([],{expires:3600})
 const {token,...p}=await login(),id=cid(p,'Ana').id,uid=open('session',token).uid
 const done=await dispatch('sync',{id},token)
 assert.equal(done.state,'updated');assert.equal(cid(done,'Ana').counts.assets,3);assert(cid(done,'Ana').stocked>0);assert(!JSON.stringify(done).includes('etag'))
 assert.deepEqual((await dispatch('extras',{},token)).stock.sort((a,b)=>a[1]-b[1]),[[id,34,60003760,6,1],[id,35,60003760,1,1]])
 assert.equal((await dispatch('sync',{id},token)).state,'current')
 const linked=async()=>(await dispatch('orders',{},token)).rows.find(r=>r.ref==='1').clients
 assert.equal((await linked()).length,1)
 // Lines linked by an earlier version: an import that only brings the balance is enough.
 await store.update(uid,d=>{const c=d.accounts[0].characters[0];delete c.linked;for(const r of c.rows||[]){delete r.clients;delete r.exec}})
 if(isPg){const pg=(await import('pg')).default,db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();await db.query("update ema_rows set extra=extra-'clients'-'exec' where k=$1",[hash(uid)]);await db.end()}
 assert.equal(await linked(),undefined)
 await later(120000,()=>dispatch('sync',{id},token));assert.equal((await linked()).length,1)
})
test('last execution and real amount of an order',async()=>{
 const o=(ref,x={})=>({mode:'closed',ref,date:'2026-12-01T10:00:00Z',buy:true,type:34,location:1,total:5,left:0,price:27700,...x})
 const s=(ref,total,price,date='2026-12-01T10:00:00Z',x={})=>({mode:'trades',ref,date,buy:true,type:34,location:1,total,left:0,price,client:0,...x})
 const of=(...rows)=>Object.fromEntries(link(rows).map(r=>[r.ref,r.exec]))
 // Filled at once, partly at a better price: 4 x 27,700 + 1 x 27,000.
 assert.deepEqual(of(o('1'),s('a',4,27700),s('b',1,27000)),{1:['2026-12-01T10:00:00Z',137800]})
 assert.deepEqual(of(o('1'),s('b',2,27700,'2026-12-03T10:00:00Z'),s('a',2,27700,'2026-12-02T10:00:00Z')),{1:['2026-12-03T10:00:00Z',110800]},'latest date, partial link')
 assert.deepEqual(of(o('1'),s('a',5,1,'2026-12-02T10:00:00Z',{buy:false})),{},'no link')
 assert.deepEqual(link([o('1',{clients:[[0,5,0]]}),s('a',5,27700)]).map(r=>r.exec),[['2026-12-01T10:00:00Z',138500]],'linked by the earlier version')
 assert.deepEqual(link([o('1',{clients:[[0,5,0]],exec:['2026-12-01T10:00:00Z',138500]}),s('a',5,27700)]),[])
 // Stored, then found again by the page and after a restore.
 fresh();market();publicNames()
 world.routes['orders/history']=()=>reply([order(3,{state:'expired',volume_remain:0,price:3})],{expires:3600})
 world.routes['wallet/transactions']=()=>reply([trade(5,{type_id:34,unit_price:3,quantity:4,is_buy:true}),trade(6,{type_id:34,unit_price:3,quantity:6,is_buy:true,date:'2026-12-04T10:00:00Z'})],{expires:3600})
 const {token,...p}=await login(),id=cid(p,'Ana').id;await dispatch('sync',{id},token)
 const read=async()=>(await dispatch('orders',{},token)).rows.find(r=>r.mode==='closed'&&r.ref==='3').exec
 assert.deepEqual(await read(),['2026-12-04T10:00:00Z',30])
 await dispatch('restore',{id,rows:[{mode:'trades',ref:'9',date:'2026-12-06T10:00:00Z',buy:true,type:34,location:60003760,total:1,left:0,price:9}]},token);assert.deepEqual(await read(),['2026-12-04T10:00:00Z',30])
 const [at,next]=cid(await dispatch('profile',{},token),'Ana').ordered;assert(at<=Date.now()&&next>Date.now()+1100000)
})
test('a player erases the data of one account',async()=>{
 fresh();market();publicNames()
 const x=await login(),token=x.token,a=cid(x,'Ana').id
 const other=(await add(token,'b','Second')).result,b=cid(other,'Bo').id,mine=other.accounts.find(k=>k.characters.some(c=>c.id===a)).id
 const own=await dispatch('start',{lang:'fr',account:mine},token),t=await dispatch('finish',{code:'c',state:own.state,nonce:own.nonce},token),third=cid(await dispatch('confirm',{ticket:t.ticket,syncOnly:false},token),'Cy').id
 for(const id of [a,b,third])await dispatch('sync',{id},token)
 // The same character in the profile of another player keeps its own copy.
 const count=async()=>{const {rows}=await dispatch('orders',{},token),e=await dispatch('extras',{},token),n={};for(const c of [a,b,third])n[c]=[rows.filter(r=>r.character===c).length,e.fees.filter(f=>f.character===c).length,e.stock.filter(s=>s[0]===c).length];return n}
 const full=[6,1,2];assert.deepEqual(await count(),{[a]:full,[b]:full,[third]:full})
 await assert.rejects(dispatch('erase',{account:mine},token));await assert.rejects(dispatch('erase',{account:999,confirm:true},token));await assert.rejects(dispatch('erase',{account:mine,confirm:true},''))
 const y=await login('d');await assert.rejects(dispatch('erase',{account:mine+50,confirm:true},y.token))
 // An import already running brings nothing back.
 let release,reached;const hold=new Promise(r=>release=r),here=new Promise(r=>reached=r),orders=world.routes.orders
 const later_=Date.now;Date.now=()=>later_()+4000000
 try{
  world.routes.orders=async()=>{reached();await hold;return orders()}
  const running=dispatch('sync',{id:a},token);await here;await new Promise(r=>setTimeout(r,5))
  const done=await dispatch('erase',{account:mine,confirm:true},token);release();await running;world.routes.orders=orders
  assert.deepEqual(done.accounts.map(k=>k.characters.length).sort(),[1,2],'accounts stay')
  const seen=cid(await dispatch('profile',{},token),'Ana');assert.deepEqual([seen.balance,seen.counts,seen.synced,seen.ordered,seen.fresh,seen.stocked],[undefined,undefined,undefined,null,0,null])
  assert.deepEqual(await count(),{[a]:[0,0,0],[b]:full,[third]:[0,0,0]});assert.equal((await dispatch('clients',{},token)).clients.filter(c=>c[0]!==b).length,0)
  // The next import asks for everything again, without marks of new orders.
  const n=world.calls.length;assert.equal((await dispatch('sync',{id:a},token)).state,'updated')
  assert.equal(world.calls.slice(n).filter(c=>c.etag).length,0);assert.deepEqual((await count())[a],full)
  assert.equal((await dispatch('orders',{},token)).rows.filter(r=>r.character===a&&r.first).length,0)
 }finally{Date.now=later_}
 // An own export brings lines back.
 assert.equal((await dispatch('restore',{id:third,rows:[{mode:'trades',ref:'1',date:'2025-01-01T00:00:00Z',buy:true,type:34,location:60003760,total:5,left:0,price:1}]},token)).restored,1)
})
test('import switch of a character: default on, daily run, erase, other session',async()=>{
 fresh();market()
 const mark='S'+randomBytes(4).toString('hex'),x=await login(),token=x.token,other=(await add(token,'b',mark)).result,a=cid(x,'Ana').id,b=cid(other,'Bo').id
 const off=async()=>Object.fromEntries((await dispatch('profile',{},token)).accounts.flatMap(k=>k.characters).map(c=>[c.name,c.off]))
 assert.deepEqual(await off(),{Ana:false,Bo:false})
 for(const bad of [{id:b},{id:b,on:1},{id:b,on:'false'},{id:999,on:false}])await assert.rejects(dispatch('auto-character',bad,token))
 await assert.rejects(dispatch('auto-character',{id:b,on:false},''))
 // Another player holds no right on this character.
 const y=await login('d');await assert.rejects(dispatch('auto-character',{id:b,on:false},y.token))
 assert.equal(cid(await dispatch('auto-character',{id:b,on:false},token),'Bo').off,true);assert.deepEqual(await off(),{Ana:false,Bo:true})
 // The automatic import leaves it alone, the other character is read.
 let n=world.calls.length;await forgetRun();await daily()
 assert.equal(world.calls.slice(n).filter(c=>c.cid===90000002).length,0);assert(world.calls.slice(n).some(c=>c.cid===90000001))
 // Asked by name, it is read, and stays off.
 assert.equal((await dispatch('sync',{id:b},token)).state,'updated');assert.deepEqual(await off(),{Ana:false,Bo:true})
 const account=other.accounts.find(k=>k.characters.some(c=>c.id===b)).id
 await dispatch('erase',{account,confirm:true},token);assert.deepEqual(await off(),{Ana:false,Bo:true})
 assert.equal(cid(await dispatch('auto-character',{id:b,on:true},token),'Bo').off,false)
 n=world.calls.length;await forgetRun();await daily();assert(world.calls.slice(n).some(c=>c.cid===90000002))
 // Removed then added again: on.
 await dispatch('auto-character',{id:b,on:false},token);await dispatch('unlink',{id:b,confirm:true},token)
 await add(token,'b',mark);assert.deepEqual(await off(),{Ana:false,Bo:false})
})
test('a character is added only by the session that asked for it',async()=>{
 fresh()
 const x=await login(),y=await login('d'),s=await dispatch('start',{lang:'fr',label:'Second'},x.token)
 await assert.rejects(dispatch('finish',{code:'b',state:s.state,nonce:s.nonce},y.token))
 const s2=await dispatch('start',{lang:'fr',label:'Second'},x.token),t=await dispatch('finish',{code:'b',state:s2.state,nonce:s2.nonce},x.token)
 await assert.rejects(dispatch('confirm',{ticket:t.ticket,syncOnly:false},y.token));await assert.rejects(dispatch('confirm',{ticket:t.ticket,syncOnly:false},''))
 assert.equal((await dispatch('profile',{},y.token)).accounts.flatMap(k=>k.characters).length,1)
 assert.ok(cid(await dispatch('confirm',{ticket:t.ticket,syncOnly:false},x.token),'Bo'))
})
test('player structures: region from the own orders, system from public orders, nothing personal sent',async()=>{
 fresh();market()
 const place=1036000009314,other=1036000009315
 world.routes.orders=()=>reply([order(1,{location_id:place,region_id:10000002}),order(2,{location_id:other,region_id:10000002,type_id:35}),order(9)],{expires:1200})
 const seen=[];let known=false
 world.routes['markets/10000002/orders']=({url,options})=>{seen.push([url.search,options.headers?.Authorization]);return url.searchParams.get('type_id')==='34'?url.searchParams.get('page')==='1'?reply([{location_id:60003760,system_id:30000142}],{'x-pages':'2'}):reply([{location_id:place,system_id:30000144}],{'x-pages':'2'}):known?reply([{location_id:other,system_id:30000145}]):reply([])}
 const {token,...x}=await login(),id=cid(x,'Ana').id;assert.deepEqual(cid(x,'Ana').areas,[])
 assert.equal((await dispatch('sync',{id},token)).state,'updated')
 const areas=async()=>Object.fromEntries(cid(await dispatch('profile',{},token),'Ana').areas.map(([p,...a])=>[p,a]))
 assert.deepEqual(await areas(),{[place]:[10000002,30000144],[other]:[10000002,0]})
 assert.equal(seen.length,3);assert(seen.every(([q,auth])=>!auth&&/^\?order_type=all&type_id=\d+&page=\d$/.test(q)))
 // Not found: asked again the next day only. Found: never again.
 await later(3600000,()=>dispatch('sync',{id},token));assert.equal(seen.length,3)
 const now=Date.now;try{Date.now=()=>now()+90000000;const again=(await login()).token;known=true;await dispatch('sync',{id},again);assert.equal(seen.length,4)
  assert.deepEqual(cid(await dispatch('profile',{},again),'Ana').areas.find(a=>a[0]===other),[other,10000002,30000145])
  // A failure of CCP never fails the import.
  world.routes.orders=()=>reply([order(1,{location_id:place+5,region_id:10000043})],{expires:1200});world.routes['markets/10000043/orders']=()=>{throw Error('down')}
 }finally{Date.now=now}
 try{Date.now=()=>now()+180000000;const last=(await login()).token;assert.equal((await dispatch('sync',{id},last)).state,'updated')
  assert.deepEqual(cid(await dispatch('profile',{},last),'Ana').areas.find(a=>a[0]===place+5),[place+5,10000043,0])
  const account=(await dispatch('profile',{},last)).accounts[0].id;await dispatch('erase',{account,confirm:true},last);assert.deepEqual(cid(await dispatch('profile',{},last),'Ana').areas,[])
  // Its visits are in the future: the next tests must not meet this profile.
  await dispatch('delete',{confirm:true},last)
 }finally{Date.now=now}
})
test('languages added later leave a readable profile to an earlier version',async()=>{
 fresh()
 const x=await login();for(const lang of ['is','nl','ko','ja','pl'])assert.equal((await dispatch('language',{lang},x.token)).lang,lang)
 assert.equal((await login()).lang,'pl');assert.equal((await store.load(open('session',x.token).uid)).lang,'en')
 assert.equal((await dispatch('language',{lang:'it'},x.token)).lang,'it');await assert.rejects(dispatch('language',{lang:'ar'},x.token))
})
test('nested containers count at their place',()=>{
 assert.deepEqual(stock([{item_id:1,type_id:9,location_id:60,quantity:1},{item_id:2,type_id:8,location_id:1,quantity:1},{item_id:3,type_id:7,location_id:2,quantity:4}]),[[9,60,1],[8,60,1],[7,60,4]])
})
test('daily run: due characters only, inactive players skipped',async()=>{
 fresh();market()
 const x=await login(),{result}=await add(x.token,'b','Second')
 await dispatch('sync',{id:cid(result,'Ana').id},x.token)
 const before=world.calls.length
 await forgetRun();await daily()
 assert(world.calls.slice(before).filter(c=>c.cid===90000001).length===0)
 const p=await dispatch('profile',{},x.token)
 assert.ok(cid(p,'Bo').synced)
 const n=world.calls.length,now=Date.now
 try{Date.now=()=>now()+61*86400000;await forgetRun();await daily()}finally{Date.now=now}
 assert.equal(world.calls.length,n)
})
test('an order gone from the market stays in the history',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id
 await dispatch('sync',{id},token)
 const now=Date.now,rows=async()=>Object.fromEntries((await dispatch('orders',{},token)).rows.filter(r=>r.mode!=='trades').map(r=>[r.mode+r.ref,r.state||'']))
 try{
  Date.now=()=>now()+4000000
  world.routes.orders=()=>reply([order(1)],{expires:60})
  await dispatch('sync',{id},token)
  assert.deepEqual(await rows(),{open1:'',closed2:'unknown',closed3:'expired',closed4:'cancelled'})
  // CCP lists it again: the guess disappears.
  Date.now=()=>now()+8000000
  world.routes.orders=()=>reply([order(1),order(2)],{expires:60})
  await dispatch('sync',{id},token)
  assert.deepEqual(await rows(),{open1:'',open2:'',closed3:'expired',closed4:'cancelled'})
  // Then CCP gives the real outcome.
  Date.now=()=>now()+12000000
  world.routes.orders=()=>reply([order(1)],{expires:60})
  world.routes['orders/history']=()=>reply([order(2,{state:'expired',volume_remain:0})])
  await dispatch('sync',{id},token)
  assert.deepEqual(await rows(),{open1:'',closed2:'expired',closed3:'expired',closed4:'cancelled'})
 }finally{Date.now=now}
})
test('new orders: found since the previous import asked by the player',async()=>{
 fresh();market()
 const {token,...p}=await login(),id=cid(p,'Ana').id,{uid}=open('session',token),now=Date.now
 let n=0,list=[order(1)]
 world.routes.orders=()=>reply(list,{expires:60})
 const step=async work=>{const shift=++n*600000;Date.now=()=>now()+shift;await work();const fresh=cid(await dispatch('profile',{},token),'Ana').fresh;return (await dispatch('orders',{},token)).rows.filter(r=>r.mode==='open'&&r.first>fresh).map(r=>r.ref).sort().join()}
 const asked=()=>step(async()=>{await dispatch('sync',{id},token)}),automatic=()=>step(async()=>{await syncCharacter(uid,id)})
 try{
  assert.equal(await asked(),'')
  list=[order(1,{price:3,issued:'2026-12-02T10:00:00Z',volume_remain:1}),order(2)];assert.equal(await asked(),'2')
  assert.equal((await dispatch('sync',{id},token)).state,'current')
  assert.equal(cid(await dispatch('profile',{},token),'Ana').fresh>0,true)
  list=[order(1),order(2),order(5)];assert.equal(await automatic(),'2,5')
  // Seen by the automatic import first, still new at the next one asked by the player, then not.
  assert.equal(await asked(),'5')
  const works=world.routes.orders;world.routes.orders=()=>reply([],{status:500})
  assert.equal(await asked(),'5')
  world.routes.orders=works;assert.equal(await asked(),'')
  // An order that comes back is not new.
  list=[order(1)];await asked();list=[order(1),order(2)];assert.equal(await asked(),'')
 }finally{Date.now=now}
})
test('display choices follow the player',async()=>{
 fresh()
 const x=await login();assert.deepEqual(x.prefs,{})
 await dispatch('prefs',{blocks:[-1,6,6,25],rows:50},x.token)
 assert.deepEqual((await login()).prefs,{blocks:[-1,6,25],rows:50})
 assert.deepEqual((await dispatch('prefs',{blocks:null,rows:10},x.token)).prefs,{blocks:null,rows:10})
 // Hubs of the profit centres: kept when a page does not know them, removed by null.
 assert.deepEqual((await dispatch('prefs',{blocks:null,rows:10,hubs:[60003760,1035466617946,60003760]},x.token)).prefs,{blocks:null,rows:10,hubs:[60003760,1035466617946]})
 await dispatch('prefs',{blocks:null,rows:50},x.token);assert.deepEqual((await login()).prefs.hubs,[60003760,1035466617946])
 await dispatch('prefs',{blocks:null,rows:10,hubs:null},x.token);assert.equal((await login()).prefs.hubs??null,null)
 // Blocks of Valorisation: own choices, which a page that does not know them never erases.
 await dispatch('prefs',{blocks:[6],rows:10,worthShown:[7,7,0],worthSpots:[60003760,1035466617946],tipSpots:[60008494]},x.token);await dispatch('prefs',{blocks:[8],rows:10},x.token)
 let kept=(await login()).prefs;assert.deepEqual([kept.blocks,kept.worthShown,kept.worthSpots,kept.tipSpots],[[8],[7,0],[60003760,1035466617946],[60008494]])
 await dispatch('prefs',{blocks:null,rows:10,worthShown:null,worthSpots:null,tipSpots:null},x.token);kept=(await login()).prefs;assert.deepEqual(kept,{blocks:null,rows:10})
 for(const bad of [{worthShown:[-1]},{worthShown:'6'},{worthSpots:[0]},{tipSpots:[0]},{worthSpots:Array(101).fill(5)}])await assert.rejects(dispatch('prefs',{blocks:null,rows:10,...bad},x.token),{status:400})
 // Names of player structures: this profile only, cleaned, and removed on request.
 const name=places=>dispatch('places',{places},x.token),spot='1035466617946'
 assert.deepEqual((await name({[spot]:'  Mon \u202e\n <b>coffre</b> '})).places,{[spot]:'Mon <b>coffre</b>'});assert.deepEqual((await login()).places,{[spot]:'Mon <b>coffre</b>'})
 await name({1035466617947:'B'});assert.deepEqual((await name({[spot]:null})).places,{1035466617947:'B'})
 for(const bad of [null,[],{},'x',{60003760:'Jita'},{[spot]:''},{[spot]:'   '},{[spot]:'x'.repeat(61)},{[spot]:5},{__proto__x:'a'},Object.fromEntries(Array.from({length:200},(_,i)=>[1035466700000+i,'n']))])await assert.rejects(name(bad),{status:400})
 assert.deepEqual((await login()).places,{1035466617947:'B'});await assert.rejects(dispatch('places',{places:{[spot]:'A'}},'none'))
 for(const hubs of ['1',[0],[-1],[1.5],['60003760'],Array(101).fill(0).map((_,i)=>i+1)])await assert.rejects(dispatch('prefs',{blocks:null,rows:10,hubs},x.token))
 for(const bad of [{blocks:null,rows:20},{blocks:['6'],rows:10},{blocks:'6',rows:10},{blocks:[-2],rows:10},{blocks:Array(101).fill(6),rows:10},{rows:10}])await assert.rejects(dispatch('prefs',bad,x.token))
})
test('fees: security tax and description; an older reading is completed once',async()=>{
 fresh();market()
 const journal=note=>[{id:7,date:'2026-12-02T10:00:00Z',ref_type:'transaction_tax',amount:-1.5,...(note?{description:note}:{})},{id:9,date:'2026-12-02T10:00:00Z',ref_type:'market_security_tax',amount:-2}]
 world.routes['wallet/journal']=()=>reply(journal(),{expires:3600,etag:'"j"'})
 const {token,...p}=await login(),id=cid(p,'Ana').id,uid=open('session',token).uid
 await dispatch('sync',{id},token)
 const fees=async()=>(await dispatch('extras',{},token)).fees.sort((a,b)=>a.ref-b.ref)
 assert.deepEqual((await fees()).map(f=>[f.kind,f.note]),[['transaction_tax',undefined],['market_security_tax',undefined]])
 await store.update(uid,d=>{for(const r of ['orders/history','wallet/journal'])delete d.accounts[0].characters[0].esi[r].v})
 world.routes['wallet/journal']=({options})=>options.headers['If-None-Match']?assert.fail('ETag of the older format'):reply(journal('Tax'),{expires:3600})
 const n=world.calls.length
 await dispatch('sync',{id},token)
 assert.deepEqual(world.calls.slice(n).map(c=>c.route).sort(),['orders/history','wallet/journal'])
 assert.deepEqual((await fees()).map(f=>f.note),['Tax',undefined])
 await dispatch('sync',{id},token);assert.equal(world.calls.length,n+2)
 const d=await store.load(uid),a=await store.extras(uid,d,null,1),b=await store.extras(uid,d,a.next,1)
 assert.equal(a.fees.length+b.fees.length,2);assert.notEqual(a.fees[0].ref,b.fees[0].ref);assert.equal(b.stock.length,0)
})
// CCP public services: people 700xxx, corporations 800xxx, people 700003 is unknown to CCP.
const publicNames=()=>Object.assign(world.routes,{
 'universe/names/':({options})=>{const ids=JSON.parse(options.body);return ids.includes(700003)?reply({},{status:404}):reply(ids.map(id=>({id,name:(id>=800000?'Corp ':'Client ')+id,category:id>=800000?'corporation':'character'})))},
 'characters/affiliation/':({options})=>reply(JSON.parse(options.body).map(id=>({character_id:id,corporation_id:id+100000})))})
test('clients: name and corporation at import, on the transaction and on the order',async()=>{
 fresh();market();publicNames()
 const fill=(n,who,x={})=>trade(n,{type_id:34,unit_price:2.5,is_buy:true,client_id:who,...x})
 world.routes['orders/history']=()=>reply([order(3,{state:'expired',volume_remain:0,price:3})],{expires:3600})
 world.routes['wallet/transactions']=()=>reply([fill(5,700001),fill(6,700002,{quantity:2}),fill(7,700001,{quantity:1}),trade(8,{client_id:800009}),trade(9,{client_id:700003})],{expires:3600})
 const {token,...p}=await login(),id=cid(p,'Ana').id,uid=open('session',token).uid
 await dispatch('sync',{id},token)
 const read=async()=>{const {rows}=await dispatch('orders',{},token),{clients}=await dispatch('clients',{},token);return {rows,clients,name:n=>clients.find(c=>c[0]===id&&c[1]===n)?.slice(2),row:ref=>rows.find(r=>r.ref===ref)}}
 let x=await read()
 assert.deepEqual(x.name(x.row('5').client),[700001,'Client 700001',800001,'Corp 800001'])
 assert.deepEqual(x.name(x.row('8').client),[800009,'Corp 800009',800009,'Corp 800009'])
 assert.deepEqual(x.name(x.row('9').client),[700003,null,null,null])
 // Order 1: 6 of 10 bought, by two people. Order 2 is a sale without any matching transaction.
 assert.deepEqual(x.row('1').clients.map(([n,q,g])=>[x.name(n)[0],q,g]),[[700001,4,0],[700002,2,0]])
 assert.equal(x.row('2').clients,undefined);assert(!JSON.stringify(x.rows).includes('Client 7'))
 // Later the client has another corporation: the earlier transaction keeps the first one.
 world.routes['characters/affiliation/']=({options})=>reply(JSON.parse(options.body).map(id=>({character_id:id,corporation_id:800500})))
 world.routes['wallet/transactions']=()=>reply([fill(5,700001),fill(10,700001,{date:'2026-12-03T10:00:00Z',quantity:1})],{expires:3600})
 await later(4000000,()=>dispatch('sync',{id},token))
 x=await read();assert.equal(x.name(x.row('5').client)[2],800001);assert.equal(x.name(x.row('10').client)[2],800500)
 // The administration never shows them, an unlinked player never reads them.
 for(const a of ['admin-status','admin-players','admin-backup'])assert(!/Client 7|Corp 8|70000[123]/.test(JSON.stringify(await dispatch(a,{},token))),a)
 const y=await login('b');assert.deepEqual((await dispatch('clients',{},y.token)).clients,[])
 // Export then restoration in another profile keeps the clients.
 const who=x.name(x.row('5').client)
 const row={mode:'trades',ref:'5',date:'2026-12-02T10:00:00Z',buy:true,type:34,location:60003760,total:3,left:0,price:2.5,who},old={mode:'closed',ref:'1',date:'2026-12-01T10:00:00Z',buy:true,type:34,location:60003760,total:3,left:0,price:2.5}
 const idb=cid(y,'Bo').id
 assert.equal((await dispatch('restore',{id:idb,rows:[row,old]},y.token)).restored,2)
 const back=await dispatch('orders',{},y.token);assert.deepEqual(back.rows.find(r=>r.ref==='1').clients,[[0,3,0]])
 assert.deepEqual((await dispatch('clients',{},y.token)).clients,[[idb,0,...who]])
 for(const bad of [{who:['x','a',1,'b']},{who:[1,'a']},{who:[1,'',1,'b']}])await assert.rejects(dispatch('restore',{id:idb,rows:[{...row,...bad}]},y.token))
 // A history reset erases them, and the next import reads them again.
 // The administrator's own profile is not in the list: its reference is made here.
 const ref=seal('admin-player',{ref:isPg?hash(uid):uid,until:Date.now()+60000})
 await dispatch('admin-reset',{ref,confirm:true},token)
 x=await read();assert.deepEqual(x.clients,[]);assert(x.rows.every(r=>!r.clients))
 await dispatch('sync',{id},token);x=await read();assert.equal(x.row('1').clients.length,1)
})
test('clients: a failed lookup never fails the import and is asked again; older transactions are completed once',async()=>{
 fresh();market();publicNames()
 const names=world.routes['universe/names/']
 world.routes['universe/names/']=()=>reply({},{status:503})
 world.routes['wallet/transactions']=()=>reply([trade(5),trade(6)],{expires:3600,etag:'"t"'})
 const {token,...p}=await login(),id=cid(p,'Ana').id,uid=open('session',token).uid
 await dispatch('sync',{id},token)
 assert.deepEqual((await dispatch('clients',{},token)).clients,[])
 // Read by the previous version: everything is asked again, without ETag.
 await store.update(uid,d=>{delete d.accounts[0].characters[0].esi['wallet/transactions'].v})
 world.routes['wallet/transactions']=({options})=>options.headers['If-None-Match']?assert.fail('ETag of the older format'):reply([trade(5,{client_id:700001}),trade(6,{client_id:700001})],{expires:3600,etag:'"t"'})
 assert.equal(cid(await dispatch('sync',{id},token),'Ana').status,'')
 assert.deepEqual((await dispatch('clients',{},token)).clients,[[id,0,700001,null,null,null]])
 world.routes['universe/names/']=names
 world.routes['wallet/transactions']=()=>reply(null,{status:304,expires:3600})
 await later(4000000,()=>dispatch('sync',{id},token))
 assert.deepEqual((await dispatch('clients',{},token)).clients,[[id,0,700001,'Client 700001',800001,'Corp 800001']])
 const n=world.calls.length;await later(4200000,()=>dispatch('sync',{id},token))
 assert(world.calls.slice(n).every(c=>!/names|affiliation/.test(c.route)),'known clients are not asked again')
 assert.deepEqual(await whois([700001,700003]),{700001:['Client 700001',800001,'Corp 800001'],700003:null})
 if(isPg){
  const pg=(await import('pg')).default,db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect()
  const raw=JSON.stringify([(await db.query('select * from ema_clients where k=$1',[hash(uid)])).rows,(await db.query('select * from ema_rows where k=$1',[hash(uid)])).rows]);await db.end()
  assert(raw.includes('"client":0')&&!/700001|Corp|Client/.test(raw),'encrypted in the database')
  await store.reseal();assert.equal((await dispatch('clients',{},token)).clients.length,1)
 }
})
test('link between orders and transactions: certain, estimated, unknown',()=>{
 const o=(ref,x={})=>({mode:'closed',ref,date:'2026-12-01T10:00:00Z',buy:false,type:34,location:1,total:10,left:0,price:5,...x})
 const s=(ref,total,client,x={})=>({mode:'trades',ref,date:'2026-12-02T10:00:00Z',buy:false,type:34,location:1,total,left:0,price:5,client,...x})
 const of=(...rows)=>Object.fromEntries(link(rows).map(r=>[r.ref,r.clients]))
 assert.deepEqual(of(o('1'),s('a',4,0),s('b',6,1)),{1:[[1,6,0],[0,4,0]]})
 assert.deepEqual(of(o('1'),s('a',4)),{1:[[null,4,0]]},'transaction without client')
 // Nothing fits: other side, place, price, item, or before the issue date.
 for(const x of [{buy:true},{location:2},{price:6},{type:35},{date:'2025-11-30T10:00:00Z'}])assert.deepEqual(of(o('1'),s('a',4,0,x)),{},JSON.stringify(x))
 // Two identical orders: estimated. One finished before the other starts: certain.
 assert.deepEqual(of(o('1'),o('2'),s('a',10,0),s('b',10,1)),{1:[[0,10,1]],2:[[1,10,1]]})
 assert.deepEqual(of(o('1'),o('2',{date:'2026-12-03T10:00:00Z'}),s('a',10,0),s('b',10,1,{date:'2026-12-04T10:00:00Z'})),{1:[[0,10,0]],2:[[1,10,0]]})
 // Price changed: certain when an import saw the earlier price, estimated otherwise.
 const moved={date:'2026-12-05T10:00:00Z',price:4.9}
 const [after]=carry([o('1',{mode:'open',left:10})],[o('1',moved)])
 assert.deepEqual(after.was,[['2026-12-01T10:00:00Z',5]]);assert.deepEqual(carry([after],[o('1',moved)])[0].was,after.was)
 assert.deepEqual(of(after,s('a',10,0)),{1:[[0,10,0]]});assert.deepEqual(of(o('1',moved),s('a',10,0)),{1:[[0,10,1]]})
 assert.deepEqual(of(o('1',moved),s('a',10,0,{price:9})),{},'too far')
 // Filled when placed, at a better price than asked: certain, even one second early. Never at a worse price or later.
 const now={date:'2026-12-01T10:00:00Z'}
 assert.deepEqual(of(o('1',{buy:true}),s('a',10,0,{...now,buy:true,price:4})),{1:[[0,10,0]]});assert.deepEqual(of(o('1'),s('a',10,0,{date:'2026-12-01T09:59:59Z',price:6})),{1:[[0,10,0]]})
 assert.deepEqual(of(o('1',{buy:true}),s('a',10,0,{...now,buy:true,price:6})),{});assert.deepEqual(of(o('1',{buy:true}),s('a',10,0,{buy:true,price:4})),{})
 assert.deepEqual(of(o('1',{buy:true}),s('a',4,0,{...now,buy:true,price:4}),s('b',6,1,{buy:true})),{1:[[1,6,0],[0,4,0]]})
 assert.deepEqual(of(o('1'),o('2'),s('a',10,0,now),s('b',10,1,now)),{1:[[0,10,1]],2:[[1,10,1]]})
 // A buy order with a range is filled elsewhere.
 assert.deepEqual(of(o('1',{buy:true,range:'region'}),s('a',10,0,{buy:true,location:2})),{1:[[0,10,1]]})
 // Same order in both lists of CCP, unchanged result, and a client that no longer applies.
 assert.equal(link([o('1',{mode:'open',left:4}),o('1'),s('a',10,0)]).length,2)
 assert.deepEqual(link([o('1',{clients:[[0,10,0]],exec:['2026-12-02T10:00:00Z',50]}),s('a',10,0)]),[]);assert.deepEqual(of(o('1',{clients:[[0,10,0]]})),{1:undefined})
 const before=[[1,null,null,null,1]],trades=[{ref:'a',who:1}];number(before,trades,{1:['A',2,'B']})
 assert.deepEqual([before,trades],[[[1,null,null,null,1]],[{ref:'a',who:1}]],'arguments unchanged')
})
test('administration: figures only, no trading data',async()=>{
 fresh();market()
 const x=await login();await dispatch('sync',{id:cid(x,'Ana').id},x.token)
 const s=await dispatch('admin-status',{},x.token)
 assert(s.players>=1&&s.characters>=1);assert.equal(s.storage,store.kind)
 assert(!/Ana"|secret|60003760/.test(JSON.stringify(s)))
})
test('administration: accounts, sign-ins and history reset',async()=>{
 fresh();market()
 const a=await login();await login()
 const b=await login('b'),id=cid(b,'Bo').id;await login('b')
 await dispatch('sync',{id},b.token);await dispatch('sync',{id:cid(a,'Ana').id},a.token)
 const players=async()=>{const all=[];let cursor=null;do{const r=await dispatch('admin-players',{cursor},a.token);all.push(...r.players);cursor=r.next}while(cursor);return all}
 const find=(l,name)=>l.filter(p=>p.accounts.some(x=>x.characters.some(c=>c.name===name))).sort((p,q)=>q.seen-p.seen)[0]
 const list=await players(),bo=find(list,'Bo')
 assert(!find(list,'Ana')&&!JSON.stringify(list).includes('90000001'),'the administrator is not in the list')
 const everyone=[];let from=null;do{const r=await dispatch('admin-players',{cursor:from,everyone:true},a.token);everyone.push(...r.players);from=r.next}while(from)
 assert(find(everyone,'Ana'),'the report of the daily import keeps every account')
 assert.equal(bo.signins,2);assert.equal(bo.sessions,2);assert(bo.signinsFrom<=bo.seen);assert(bo.lines>=3)
 assert(!/secret|60003760|balance|price|owner|"uid"/.test(JSON.stringify(list)))
 await assert.rejects(dispatch('admin-players',{},b.token),{status:403})
 // Corporations: public names, administrator only, and an empty answer rather than an error when CCP fails.
 const ids=list.flatMap(p=>p.accounts.flatMap(x=>x.characters.map(c=>c.cid)))
 world.routes['characters/affiliation/']=({options})=>reply(JSON.parse(options.body).map(id=>({character_id:id,corporation_id:800500})))
 world.routes['universe/names/']=({options})=>reply(JSON.parse(options.body).map(id=>({id,name:'Corp '+id,category:id===800500?'corporation':'character'})))
 const firms=(await dispatch('admin-corporations',{ids},a.token)).corporations
 assert.deepEqual(new Set(Object.keys(firms).map(Number)),new Set(ids));assert(Object.values(firms).every(n=>n==='Corp 800500'))
 await assert.rejects(dispatch('admin-corporations',{ids},b.token),{status:403})
 for(const bad of [null,['1'],[0],Array(501).fill(1)])await assert.rejects(dispatch('admin-corporations',{ids:bad},a.token))
 world.routes['characters/affiliation/']=world.routes['universe/names/']=()=>reply({error:'down'},{status:503})
 assert.deepEqual((await dispatch('admin-corporations',{ids},a.token)).corporations,{})
 await assert.rejects(dispatch('admin-reset',{ref:bo.ref,confirm:true},b.token),{status:403})
 await assert.rejects(dispatch('admin-reset',{ref:bo.ref},a.token))
 await assert.rejects(dispatch('admin-reset',{ref:'AAAA',confirm:true},a.token))
 assert.equal((await dispatch('orders',{},b.token)).rows.length,6)
 await dispatch('admin-reset',{ref:bo.ref,confirm:true},a.token)
 assert.deepEqual((await dispatch('orders',{},b.token)).rows.map(r=>r.mode),['open','open'])
 const extras=await dispatch('extras',{},b.token);assert.equal(extras.fees.length,0);assert(extras.stock.length)
 assert.equal((await dispatch('orders',{},a.token)).rows.length,6,'other players are untouched')
 const after=find(await players(),'Bo');assert.equal(after.lines,0);assert(after.reset)
 // Only the erased routes are read again, without If-None-Match.
 const n=world.calls.length;assert(!(await dispatch('sync',{id},b.token)).error)
 const again=world.calls.slice(n).filter(c=>c.cid===90000002)
 assert.deepEqual(again.map(c=>c.route).sort(),['orders/history','wallet/journal','wallet/transactions']);assert(again.every(c=>!c.etag))
 assert.equal((await dispatch('orders',{},b.token)).rows.length,6)
})
test('administration: daily use, figures only',async()=>{
 fresh();market()
 const x=await login(),y=await login('c')
 await assert.rejects(dispatch('admin-usage',{},y.token),{status:403})
 if(!isPg)return assert.equal((await dispatch('admin-usage',{},x.token)).days,null)
 const last=async()=>{const r=await dispatch('admin-usage',{},x.token);assert(!/Ana|Cy|9000000|uid/.test(JSON.stringify(r)));return r.days.at(-1)}
 const real=Date.now,start=Math.floor(real()/86400000)*86400000+400*86400000
 const first=await last();assert(first.registered>=1&&first.active>=1&&first.accounts>=1&&first.characters>=first.accounts&&first.signed>=1&&first.signins>=first.signed)
 await login();assert.deepEqual(await last(),first,'an administrator is counted nowhere')
 await login('c');assert.deepEqual(await last(),{...first,signins:first.signins+1},'a second sign-in the same day adds to the total only')
 // The days measured with the administrators, before batch 28, are corrected when read and never rewritten.
 {const pg=(await import('pg')).default,db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect()
 const masters=async()=>{let n=[0,0,0],cursor=null;const plain=new Set();do{const r=await dispatch('admin-players',{cursor},x.token);for(const p of r.players)plain.add(p.accounts.flatMap(a=>a.characters.map(c=>c.cid)).join());cursor=r.next}while(cursor)
  cursor=null;do{const r=await dispatch('admin-players',{cursor,everyone:true},x.token);for(const p of r.players)if(!plain.has(p.accounts.flatMap(a=>a.characters.map(c=>c.cid)).join())){n[0]++;n[1]+=p.accounts.length;n[2]+=p.accounts.flatMap(a=>a.characters).length}cursor=r.next}while(cursor);return n}
 const [profiles,accounts,characters]=await masters();assert(profiles>=1)
 const line=(back,signins)=>db.query("insert into ema_usage(day,registered,active,accounts,characters,signed,signins) values((now() at time zone 'UTC')::date-$1::int,50,40,60,70,45,$2)",[back,signins])
 try{
  await line(2,null);await line(1,12);await line(0,99)
  const r=await dispatch('admin-usage',{},x.token);assert.equal(r.days.length,3);assert.equal(r.since,r.days[0].day);assert.equal(r.mixed,r.days[2].day)
  for(const [n,signins] of [[0,null],[1,12]]){const {day,...v}=r.days[n];assert.deepEqual(v,{registered:50-profiles,active:40-profiles,accounts:60-accounts,characters:70-characters,signed:45-profiles,signins})}
  assert.equal(r.days[2].signins,first.signins+1);assert.equal((await db.query('select sum(registered)::int n from ema_usage')).rows[0].n,150)
 }finally{await db.query('delete from ema_usage');await db.end()}}
 try{
  // Just before and just after midnight, EVE time. The administrator x never counts.
  Date.now=()=>start-1000;const z=await login('c');x.token=(await login()).token;assert.equal((await last()).signed,1);assert.equal((await last()).active,1)
  Date.now=()=>start+1000;await login('d');Date.now=()=>start+2000;await login('d');let d=await last();assert.equal(d.signed,1);assert.equal(d.signins,2);assert.equal(d.active,2)
  await dispatch('prefs',{rows:50,blocks:null,hubs:null},z.token);assert.equal((await last()).signins,2,'other changes of a profile are not sign-ins')
  Date.now=()=>start+3000;await login('c');d=await last();assert.equal(d.signed,2);assert.equal(d.signins,3)
  // A removed player lowers the totals, not the sign-ins already counted.
  Date.now=()=>start+4000;const gone=await login('d');await dispatch('delete',{confirm:true},gone.token);const after=await last()
  assert.equal(after.registered,d.registered-1);assert.equal(after.signed,2);assert.equal(after.signins,4)
  // Measured by the daily run even when the import is off. A day without a measure is absent.
  Date.now=()=>start+3*86400000;await store.saveSetting('auto',{on:false,days:1});assert.deepEqual(await daily(),{skipped:'off'})
  const {days,since}=await store.usage();assert.deepEqual(days.map(v=>v.day),[-1,0,3].map(n=>new Date(start+n*86400000).toISOString().slice(0,10)));assert(since<days[0].day||since===days[0].day);assert.equal(days.at(-1).signed,0);assert.equal(days.at(-1).signins,0)
 }finally{Date.now=real;await store.saveSetting('auto',{});await dispatch('delete',{confirm:true},(await login()).token)}
})
if(isPg)test('automatic import: switch, interval, report and retry',async()=>{
 fresh();market()
 let x=await login(),y=await login('c');const mark='M'+randomBytes(4).toString('hex');await add(y.token,'b',mark)
 await assert.rejects(dispatch('admin-auto',{on:false,days:1},y.token),{status:403})
 for(const bad of [{on:1,days:1},{on:true,days:0},{on:true,days:29},{on:true,days:1.5}])await assert.rejects(dispatch('admin-auto',bad,x.token))
 const report=async()=>{const out={};let cursor=null;do{const r=await dispatch('admin-players',{cursor},x.token);for(const p of r.players)for(const a of p.accounts)for(const c of a.characters)if(p.accounts.some(a=>a.label===mark))out[c.name]=c.auto;cursor=r.next}while(cursor);return out}
 const real=Date.now,noon=Math.floor(real()/86400000)*86400000+36*3600000,at=async d=>{Date.now=()=>noon+d*86400000;x=await login()}
 try{
  await forgetRun();await at(0)
  assert.equal((await dispatch('admin-auto',{on:false,days:3},x.token)).auto.next,null)
  assert.deepEqual(await daily(),{skipped:'off'})
  await dispatch('admin-auto',{on:true,days:3},x.token)
  const done=await daily();assert(done.updated>=1)
  assert.deepEqual(await report(),{Cy:'updated',Bo:'updated'})
  const s=(await dispatch('admin-status',{},x.token)).auto
  assert.equal(s.next,Math.floor(noon/86400000)*86400000+3*86400000);assert(s.run.finished);assert(!('results' in s.run))
  await at(1);assert.deepEqual(await daily(),{skipped:'not_due'})
  await at(3);world.routes.wallet=({cid})=>cid===90000003?reply({},{status:404}):null
  await daily();assert.equal((await report()).Cy,'partial')
  // Only what failed is read again the next day, then the interval counts from the first day.
  delete world.routes.wallet;await at(4)
  const n=world.calls.length;await daily()
  assert.equal((await report()).Cy,'updated');assert(world.calls.slice(n).every(c=>!c.cid||c.route.startsWith('markets/')||c.cid===90000003))
  await at(5);assert.deepEqual(await daily(),{skipped:'not_due'});await at(6);assert(!(await daily()).skipped)
  // An interrupted run is visible and done again.
  await store.saveSetting('run',{started:Date.now()-3600000,finished:null,cycle:Math.floor(Date.now()/86400000),results:{}})
  assert.equal((await dispatch('admin-status',{},x.token)).auto.run.finished,null)
  assert(!(await daily()).skipped);await at(7);assert.deepEqual(await daily(),{skipped:'not_due'})
  // Lack of time: the rest is read the next day.
  await at(9);await daily(-1);assert.equal((await report()).Cy,'left')
  await at(10);await daily();assert.equal((await report()).Cy,'updated')
  // Turned off by the player: said in the report, not a failure, so not asked again the next day.
  await at(20);y=await login('c');await dispatch('auto-character',{id:cid(y,'Cy').id,on:false},y.token);const m=world.calls.length
  assert((await daily()).off>=1);assert.equal((await report()).Cy,'off');assert(world.calls.slice(m).every(c=>!c.cid||c.cid!==90000003))
 }finally{Date.now=real;await forgetRun();await store.saveSetting('auto',{})}
})
const DAY=86400000
if(isPg)test('automatic import: a refused authorisation is tried again each day for a week',async()=>{
 fresh();market()
 const y=await login('c'),mark='R'+randomBytes(4).toString('hex'),bo=cid((await add(y.token,'b',mark)).result,'Bo').id,real=Date.now,noon=Math.floor(real()/DAY)*DAY+36*3600000
 const x=await login(),asked=()=>world.calls.filter(c=>c.cid===90000002).length
 let now;const at=async d=>{Date.now=()=>noon+d*DAY;now=await login('c')},status=async()=>cid(await dispatch('profile',{},now.token),'Bo').status
 try{
  await forgetRun();await at(0);await dispatch('admin-auto',{on:true,days:10},(await login()).token)
  world.revoked.add('b')
  for(const d of [0,1,7]){await at(d);assert.equal((await daily()).skipped,undefined,'day '+d);assert.equal(await status(),'revoked')}
  // Accepted again within the week: read without the player.
  world.revoked.clear();const n=asked();await at(7.2);await store.saveSetting('run',{...await store.setting('run'),cycle:0});await daily();assert.equal(await status(),'');assert(asked()>n)
  // Refused for more than a week: no more call for this character.
  world.revoked.add('b');await at(20);await daily();await at(28);await store.saveSetting('run',{...await store.setting('run'),cycle:0})
  world.revoked.clear();const m=asked();await daily();assert.equal(await status(),'revoked');assert.equal(asked(),m)
 }finally{Date.now=real;world.revoked.clear();await forgetRun();await store.saveSetting('auto',{})}
})
test('administration: players new since the last opening of the list',async()=>{
 fresh();const real=Date.now
 // Each test may leave players behind: only the one that joins here is followed.
 const list=async token=>{const all=[];let cursor=null;do{const r=await dispatch('admin-players',{cursor},token);all.push(...r.players);cursor=r.next}while(cursor);return all.filter(p=>p.accounts.some(a=>a.characters.some(c=>c.cid===90000003)))}
 let x=await login(),shift=0;const y=await login('c')
 try{
  Date.now=()=>real()+shift
  await assert.rejects(dispatch('admin-look',{},y.token),{status:403});await assert.rejects(dispatch('admin-look',{keep:'x'},x.token))
  shift=3600000;const first=(await dispatch('admin-look',{},x.token)).from,joined=(await list(x.token)).at(-1).joined;assert(joined>0&&joined<=real()+1000)
  shift+=600000;const soon=await dispatch('admin-look',{},x.token);assert.equal(soon.from,first,'the same reference for half an hour')
  shift+=7200000;const later=await dispatch('admin-look',{},x.token);assert(later.from>first)
  assert.equal((await dispatch('admin-look',{keep:first},x.token)).from,first,'a reloaded page keeps its marks')
  assert.notEqual((await dispatch('admin-look',{keep:real()+9e9},x.token)).from,real()+9e9)
  // A second sign-in does not make a player new.
  await login('c');assert.equal((await list(x.token)).at(-1).joined,joined)
 }finally{Date.now=real}
})
test('finances: movements, daily values and transfers inside the profile',async()=>{
 fresh();market();publicNames()
 const now=Date.now(),at=d=>new Date(now-d*DAY).toISOString()
 const entries=[
  {id:11,date:at(2),ref_type:'player_donation',amount:-100,balance:900,first_party_id:90000001,second_party_id:90000002,description:'Ana to Bo',reason:'secret'},
  {id:12,date:at(2),ref_type:'market_transaction',amount:50,balance:950},{id:13,date:at(1),ref_type:'market_transaction',amount:-20,balance:930},
  {id:14,date:at(1),ref_type:'market_escrow',amount:-30,balance:900},{id:15,date:at(1),ref_type:'transaction_tax',amount:-2,balance:898},{id:16,date:at(1),ref_type:'player_donation',amount:7,balance:905,first_party_id:5,second_party_id:90000001}]
 world.routes['wallet/journal']=()=>reply(entries,{expires:3600})
 world.routes.orders=()=>reply([order(1,{escrow:25}),order(2,{is_buy_order:false}),order(3,{is_buy_order:false,type_id:44992,volume_remain:2})],{expires:1200})
 world.routes['markets/prices/']=()=>reply([{type_id:34,average_price:10},{type_id:44992,average_price:1000}],{expires:3600})
 const {token,...p}=await login(),id=cid(p,'Ana').id
 await dispatch('sync',{id},token)
 let l=await dispatch('ledger',{},token)
 assert(!JSON.stringify(l).includes('Ana')&&!JSON.stringify(l).includes('secret'))
 assert.deepEqual(l.moves.map(m=>m.slice(2)).sort(),[['market_escrow',-30],['player_donation',-100],['player_donation',7]].sort())
 const day=n=>l.days.find(d=>d[1]===dayOf(now-n*DAY))[2]
 assert.deepEqual([day(2).a,day(2).b,day(2).i,day(2).o],[1000,950,50,0]);assert.deepEqual([day(1).a,day(1).b,day(1).i,day(1).o],[950,905,0,-20])
 const {at:when,l:spots,...m}=day(0).m;assert.deepEqual(m,{w:1000,e:25,o:2040,s:50,p:2000,u:1});assert.equal(spots.reduce((v,[,a,b,c])=>v+a+b+c,0),115);assert(spots.every(x=>x[0]>0));assert(when>=now)
 // The sell orders of the week, for the forecast.
 const f=l.days.filter(d=>d[2].f);assert.equal(f.length,1);assert.deepEqual(f[0][2].f.o.map(o=>o[0]).sort((a,b)=>a-b),[34,44992]);assert(f[0][2].f.o.every(o=>o.length===5&&o[2]>0&&o[4]>now))
 // Market fees stay where they were, and nowhere else.
 assert.deepEqual((await dispatch('extras',{},token)).fees.map(f=>f.kind),['transaction_tax'])
 const known=cid(await dispatch('profile',{},token),'Ana').known;assert.equal(known.length,1);assert.equal(new Date(known[0][0]).getUTCHours(),0)
 // The other character joins: the same entry becomes a transfer at the next reading. An earlier day keeps its valuation.
 const bo=(await add(token,'b','Second')).result
 await later(2*3600000,async()=>{await dispatch('sync',{id},token);l=await dispatch('ledger',{},token)})
 assert.deepEqual(l.moves.map(m=>m[2]).sort(),['market_escrow','own_transfer','player_donation'])
 // Same week, unless Monday came in between: still one list.
 assert.equal(l.days.filter(d=>d[2].f).length,Math.floor(((now+2*3600000)/DAY+3)/7)-Math.floor((now/DAY+3)/7)+1)
 // Without prices no value is written.
 resetPause();world.routes['markets/prices/']=()=>reply({},{status:503})
 await dispatch('sync',{id:cid(bo,'Bo').id},token)
 l=await dispatch('ledger',{},token);assert(l.days.filter(d=>d[0]===cid(bo,'Bo').id).every(d=>!d[2].m))
 // Another player sees nothing of it.
 const other=await login('c');assert.deepEqual(await dispatch('ledger',{},other.token),{moves:[],days:[],next:null})
 // Pages, copy of the database, then erasure.
 const parts=[];for(let from=null,n=0;n<9;n++){const x=await store.ledger(open('session',token).uid,await store.load(open('session',token).uid),from,2);parts.push(...x.moves);if(x.next==null)break;from=x.next}
 assert.equal(parts.length,l.moves.length)
 await dispatch('erase',{account:bo.accounts.find(a=>a.characters.some(c=>c.name==='Ana')).id,confirm:true},token)
 l=await dispatch('ledger',{},token);assert(!l.moves.some(m=>m[0]===id)&&!l.days.some(d=>d[0]===id))
 assert.deepEqual(cid(await dispatch('profile',{},token),'Ana').known,[])
})
test('time zone of a player: kept, checked, optional',async()=>{
 fresh();const {token}=await login(),save=async x=>(await dispatch('prefs',{rows:10,blocks:null,...x},token)).prefs.zone
 assert.equal(await save({}),undefined);assert.equal(await save({zone:'Europe/Paris'}),'Europe/Paris')
 // A page of the previous version does not send it: nothing is lost.
 assert.equal(await save({}),'Europe/Paris')
 for(const zone of ['Mars/Olympus','<b>',5,'x'.repeat(65),'../etc'])await assert.rejects(save({zone}))
 assert.equal((await dispatch('profile',{},token)).prefs.zone,'Europe/Paris');assert.equal(await save({zone:null}),undefined)
 // Method of the forecast: same rules, and off is the absence of the mark.
 const way=async x=>(await dispatch('prefs',{rows:10,blocks:null,...x},token)).prefs.market
 assert.deepEqual([await way({}),await way({market:true}),await way({}),await way({market:false}),await way({})],[undefined,true,true,undefined,undefined]);await assert.rejects(way({market:'yes'}))
})
test('use of the functions: totals without names, administrators not counted',async()=>{
 fresh();const boss=await login(),cy=await login('c'),di=await login('d'),used=(who,...items)=>dispatch('used',{items},who.token)
 for(const items of [[],[['nothing',false,1]],[['map',1,1]],[['map',false,0]],[['map',false,1.5]],[['map',false,1001]],[['map',false]],'map',Array(200).fill(['map',false,1])])await assert.rejects(dispatch('used',{items},cy.token))
 await assert.rejects(dispatch('used',{items:[['map',false,1]]},''));await assert.rejects(dispatch('admin-functions',{},cy.token),{status:403})
 if(!isPg){assert.deepEqual(await used(cy,['map',false,1]),{});return assert.equal((await dispatch('admin-functions',{},boss.token)).spans,null)}
 const read=async()=>{const x=await dispatch('admin-functions',{},boss.token);assert(!/Ana|Cy|Di|9000000|uid/.test(JSON.stringify(x)));return x},of=(x,n,name)=>x.spans[n].list[name]||{players:0,computer:0,phone:0,before:0}
 const start=await read(),was=name=>of(start,7,name)
 await used(cy,['map',false,2],['map',true,1],['forecast',false,1]);await used(cy,['map',false,3]);await used(di,['map',true,4]);await used(boss,['map',false,9],['zoom',false,1])
 let x=await read(),m=of(x,7,'map');assert.deepEqual([m.players-was('map').players,m.computer-was('map').computer,m.phone-was('map').phone],[2,5,5])
 // The administrator alone used it: written nowhere. Lines of an earlier version are not shown either.
 assert.deepEqual(of(x,7,'zoom'),was('zoom'));assert.equal((await store.load(open('session',boss.token).uid)).used,undefined);assert(!JSON.stringify(x).includes('own'));assert(x.spans[7].active>=2&&x.since)
 // The profile holds days only, and two messages of the same day write it once.
 const d=await store.load(open('session',cy.token).uid),today=Math.floor(Date.now()/DAY);assert.deepEqual(d.used,{map:[today,today],forecast:[today,0]})
 // Ten days later: out of the last 7 days, in the period before, still in the last 30.
 await later(10*DAY,async()=>{const s=await login();const y=await dispatch('admin-functions',{},s.token),m7=of(y,7,'map');assert.equal(m7.computer,0);assert.equal(m7.before,of(x,7,'map').computer+of(x,7,'map').phone);assert.equal(of(y,30,'map').computer,of(x,30,'map').computer);assert(of(y,30,'map').players>=2&&m7.players===0)})
 // A closed account leaves the players, not the totals.
 // The sign-in ten days later ended the older session of the administrator.
 boss.token=(await login()).token
 await dispatch('delete',{confirm:true},di.token);x=await read();assert.equal(of(x,7,'map').players,m.players-1);assert.equal(of(x,7,'map').phone,m.phone)
})
test('languages of the players: totals only, administrators left out',async()=>{
 fresh();const boss=await login(),read=async()=>(await dispatch('admin-languages',{},boss.token)).list,start=await read(),cy=await login('c'),di=await login('d')
 await assert.rejects(dispatch('admin-languages',{},cy.token),{status:403});assert.equal(Object.keys(start).length,13)
 const more=async()=>{const x=await read();return Object.fromEntries(Object.keys(x).filter(k=>x[k][0]!==start[k][0]||x[k][1]!==start[k][1]).map(k=>[k,[x[k][0]-start[k][0],x[k][1]-start[k][1]]]))}
 // The language of the sign-in page.
 assert.deepEqual(await more(),{fr:[2,2]})
 // The administrator's own choice moves nothing. Japanese is kept apart in the profile, with English beside it.
 await dispatch('language',{lang:'de'},boss.token);await dispatch('language',{lang:'ja'},cy.token);await dispatch('language',{lang:'it'},di.token);assert.deepEqual(await more(),{ja:[1,1],it:[1,1]})
 // Not back for 31 days: still counted, no longer active.
 await store.update(open('session',cy.token).uid,d=>{d.seen=Date.now()-31*DAY});assert.deepEqual(await more(),{ja:[1,0],it:[1,1]})
 // As many players as in the list of accounts, and nothing that names one.
 let n=0,cursor=null;do{const x=await dispatch('admin-players',{cursor},boss.token);n+=x.players.length;cursor=x.next}while(cursor)
 const list=await read();assert.equal(Object.values(list).reduce((v,x)=>v+x[0],0),n);assert(!/Ana|Cy|Di|9000000|uid|ref/.test(JSON.stringify(list)))
})
test('news: nothing for a new player, the previous sign-in for the others, then what was read',async()=>{
 fresh();const a=await login();let p=await dispatch('profile',{},a.token);assert.equal(p.news,release)
 // A player from before this release has no mark: the list starts at the sign-in before this one.
 const uid=open('session',a.token).uid,{d}=await store.update(uid,x=>{delete x.news;x.seen=1000}),again=await login()
 p=await dispatch('profile',{},again.token);assert.deepEqual([p.news,p.since],[null,1000]);assert(d)
 // Another sign-in without reading does not move the start.
 p=await dispatch('profile',{},(await login()).token);assert.deepEqual([p.news,p.since],[null,1000])
 for(const last of [0,release+1,'18',null])await assert.rejects(dispatch('news',{last},again.token))
 await dispatch('news',{last:release},again.token);await dispatch('news',{last:release-1},again.token)
 p=await dispatch('profile',{},again.token);assert.deepEqual([p.news,p.since],[release,null])
 await assert.rejects(dispatch('news',{last:release},''))
})
test('valuation rules: exact sums, new character, missing or odd prices',()=>{
 const J=60003760,A=60008494,X=1035466617946,near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' '+b)
 // One line: [item, place, stock, on sale, average, Jita, orders, buyer, local, orders, buyer].
 const l=(type,place,held,sale,avg,jp,jn,lp,ln,...am)=>[type,place,held,sale,avg,jp,jn,null,lp,ln,null,...am.length?[...am,null]:[]],first2=x=>x.map(v=>v.slice(0,2)),rec=(...x)=>({at:1,u:0,left:0,l:x})
 assert.deepEqual([odd(31,10),odd(30,10),odd(3,10),odd(4,10),odd(5,0)],[true,false,true,false,false])
 assert.deepEqual([J,A,60004588,X].map(regionOf),[10000002,10000043,10000030,undefined])
 // Orders and stock of the day: without blueprint copies nor purchases, one line per item and place, unknown price counted apart.
 const h=holdings(5,[{type:34,location:J,left:3,buy:false},{type:34,location:J,left:9,buy:true}],[[34,J,7,0],[34,A,2,0],[35,J,4,4],[36,J,1,0]],{34:10,35:5})
 assert.deepEqual([h.at,h.u,h.left,h.l.map(x=>x.slice(0,5))],[5,1,0,[[34,J,7,3,10],[34,A,2,0,10]]])
 const big=holdings(5,[],Array.from({length:mostLines+2},(_,n)=>[n+1,J,1,0]),Object.fromEntries(Array.from({length:mostLines+2},(_,n)=>[n+1,n+1])));assert.deepEqual([big.l.length,big.left],[mostLines,3])
 // Second import of the day: new quantities, same prices. An older reading never wins.
 const one=rec(l(34,J,5,0,10,11,4,11,4)),two={...rec(l(34,J,8,0,10,null,null,null,null,null,null)),at:2};assert.deepEqual(joinRecord(one,two).l,[l(34,J,8,0,10,11,4,11,4)]);assert.equal(joinRecord(two,one),two)
 const days=[['2026-12-01',1,rec(l(34,A,10,0,10,10,9,12,3))],['2026-12-02',1,rec(l(34,A,6,2,10,11,9,15,3))],
  // Another character comes in: outside the effects. The third day nobody sells there, the fourth the price is a mistake.
  ['2026-12-03',1,rec(l(34,A,8,0,10,11,9,null,0))],['2026-12-03',2,rec(l(35,X,5,0,100,90,9,null,0))],['2026-12-05',1,rec(l(34,A,8,0,10,12,9,900,1))]]
 const s=study(days);assert.deepEqual(s.days.map(d=>d.day),['2026-12-01','2026-12-02','2026-12-03','2026-12-05'])
 assert.deepEqual(first2(s.days.map(d=>d.value)),[[100,120],[88,120],[538,538],[546,546]]);assert.deepEqual(s.days[1].price,[10,30,null]);assert.deepEqual(s.days[1].quantity,[-22,-30,null]);assert.deepEqual(s.days[2].joined,[450,450,null])
 for(let n=1;n<s.days.length;n++)for(const m of [0,1]){const a=s.days[n-1],b=s.days[n];near(b.value[m],a.value[m]+b.price[m]+b.quantity[m]+b.joined[m])}
 for(const m of [0,1]){near(s.lines.reduce((v,t)=>v+t.price[m],0),s.days.reduce((v,d)=>v+d.price[m],0));near(s.lines.reduce((v,t)=>v+t.quantity*t.now[m],0),s.days.at(-1).value[m])}
 // The last word of the market on each line: an odd price is not one, nobody sells the other item there, and Amarr was never read.
 assert.deepEqual(s.lines.map(x=>[x.type,x.place,x.market,x.orders]),[[34,A,[12,null,null],[9,1,null]],[35,X,[90,null,null],[9,0,null]]])
 // The start may come before the period: same last day, effects of the period only.
 const cut=study(days,'2026-12-03');assert.deepEqual(cut.days.map(d=>d.day),['2026-12-03','2026-12-05']);assert.deepEqual(cut.days[0].price,[0,0,null]);assert.deepEqual(cut.days[1].value,s.days[3].value)
 // Amarr starts with its first reading, never mixed with the days before. Nobody sells there or odd price: the Jita price.
 const am=[['2026-12-01',1,rec(l(34,J,10,0,10,10,9,10,9),l(35,A,2,0,100,100,9,100,9))],['2026-12-02',1,rec(l(34,J,10,0,10,11,9,11,9,13,5),l(35,A,2,0,100,100,9,null,0,null,0))],
  ['2026-12-03',1,rec(l(34,J,12,0,10,11,9,11,9,14,5),l(35,A,2,0,100,100,9,900,1,900,1))],['2026-12-04',1,rec(l(34,J,12,0,10,11,9,11,9,null,0),l(35,A,2,0,100,100,9,120,4,120,4))]],a=study(am)
 assert.deepEqual(a.days.map(d=>d.value[2]),[null,330,368,372]);assert.deepEqual(a.days.map(d=>d.price[2]),[null,0,10,4]);assert.deepEqual(a.days.map(d=>d.quantity[2]),[null,0,28,0]);assert.equal(study(am,'2026-12-03').days[0].price[2],0)
 assert.deepEqual(a.lines.map(x=>[x.now[2],x.first[2],x.price[2],x.exact[2],x.market[2],x.orders[2]]),[[11,13,-26,false,null,0],[120,100,40,true,120,4]]);assert.equal(a.late,0)
 // Items and places kept: the parts add up to the whole, each day and at each price.
 for(const [x,y] of [[{types:[34]},{types:[35]}],[{places:[J]},{places:[A]}]]){const p=study(am,'',x),q=study(am,'',y);for(const k of ['value','price','quantity','joined'])a.days.forEach((d,n)=>d[k].forEach((v,m)=>v==null?assert.equal(p.days[n][k][m],null):near(p.days[n][k][m]+q.days[n][k][m],v)))}
 assert.deepEqual(study(am,'',{types:[]}).days.map(d=>d.value),[[0,0,null],[0,0,0],[0,0,0],[0,0,0]])
 // Gap: on the latest day, for what both characters hold there.
 const g=study([['2026-12-01',1,rec(l(34,A,10,0,10,10,9,12,3))],['2026-12-01',2,rec(l(34,A,1,1,10,10,9,12,3),l(44992,A,1,0,5e6,5e6,9,5e6,9),l(34,J,1,0,10,10,9,10,9))]]);assert.deepEqual([g.lines[0].type,g.lines[0].place,g.lines[0].quantity,g.lines[0].market,g.lines[0].orders],[34,A,12,[10,12,null],[9,3,null]])
 // Not read yet: CCP's average, and a line to read. An old price serves for a week.
 const w=study([['2026-12-01',1,rec(l(34,A,1,0,10,14,9,16,9))],['2026-12-04',1,rec(l(34,A,1,0,10,null,null,null,null))],['2026-12-20',1,rec(l(34,A,1,0,10,null,null,null,null))]]);assert.deepEqual(first2(w.days.map(d=>d.value)),[[14,16],[14,16],[10,10]]);assert.equal(w.late,1)
 assert.deepEqual(study([]).days,[])
})
test('valuation: prices of the day, owner only, price history, erasure',async()=>{
 fresh();const A=60008494,seen=[],sale=(order_id,price,location_id,is_buy_order=false)=>({order_id,price,location_id,is_buy_order})
 world.routes.orders=()=>reply([order(1),order(2,{is_buy_order:false})],{expires:1200});world.routes.assets=()=>reply([{item_id:100,type_id:34,location_id:A,quantity:5},{item_id:101,type_id:44992,location_id:A,quantity:2}])
 world.routes['markets/prices/']=()=>reply([{type_id:34,average_price:10},{type_id:44992,average_price:1000}],{expires:3600})
 const note=(f)=>x=>{seen.push([x.url.pathname+x.url.search,x.options.headers]);return f(x)}
 world.routes['markets/10000002/orders']=note(()=>reply([sale(1,12,60003760),sale(2,11,60003760),sale(3,1,60000000),sale(4,9,60003760,true)]));world.routes['markets/10000043/orders']=note(()=>reply([sale(5,14,A),sale(8,13,60008495)]))
 world.routes['markets/19000001/orders']=note(()=>reply([sale(6,1100,7),sale(7,1050,8)]))
 const {token,...p}=await login(),id=cid(p,'Ana').id,uid=open('session',token).uid,ask=(days=7,characters=[id],t=token)=>dispatch('worth',{days,characters},t)
 assert.deepEqual((await ask()).days,[]);await dispatch('sync',{id},token)
 let x=await ask();assert.equal(x.days.length,1);assert.deepEqual([x.late,x.days[0].value],[3,[2090,2090,null]])
 // The import does not wait for the prices: they come with a second call, and are read once.
 assert.equal(seen.length,0);assert.deepEqual(await dispatch('worth-read',{},token),{left:0});assert.equal(seen.length,3)
 x=await ask();assert.deepEqual([x.late,x.days[0].value],[0,[4*11+5*11+2*1050,4*11+5*14+2*1050,9*14+2*1050]]);assert.deepEqual(x.lines.filter(l=>l.type===34).map(l=>[l.place,l.quantity,l.market,l.orders]).sort((a,b)=>a[0]-b[0]),[[60003760,4,[11,11,14],[2,2,1]],[A,5,[11,14,14],[2,1,1]]])
 assert.deepEqual((await dispatch('worth',{days:7,characters:[id],types:[34],places:[A]},token)).days[0].value,[55,70,70]);for(const q of [{types:'34'},{types:[0]},{places:[1.5]},{types:Array(5001).fill(1)}])await assert.rejects(dispatch('worth',{days:7,characters:[id],...q},token),{status:400})
 await dispatch('worth-read',{},token);assert.equal(seen.length,3);assert(!/Authorization|90000001|Ana/.test(JSON.stringify(seen))&&seen.every(s=>/^\/markets\/\d+\/orders\?order_type=all&type_id=\d+&page=1$/.test(s[0])))
 // Same day, other quantity: the prices stay. The next day CCP does not answer: the last prices serve.
 world.routes.assets=()=>reply([{item_id:100,type_id:34,location_id:A,quantity:6},{item_id:101,type_id:44992,location_id:A,quantity:2}])
 await store.update(uid,d=>{for(const a of d.accounts)for(const c of a.characters)delete c.esi})
 resetPause();await dispatch('sync',{id},token);x=await ask();assert.deepEqual(x.days.map(d=>d.value[1]),[4*11+6*14+2*1050]);assert.equal(x.late,0)
 for(const r of ['10000002','10000043','19000001'])world.routes['markets/'+r+'/orders']=()=>reply({},{status:503})
 await later(DAY,async()=>{const t=(await login()).token;resetPause();await dispatch('sync',{id},t);assert.equal((await dispatch('worth-read',{},t)).left,3);x=await ask(7,[id],t);assert.equal(x.days.length,2);assert.equal(x.late,3);assert.deepEqual(x.days[1].value,x.days[0].value);assert.deepEqual(x.days[1].price,[0,0,0])
  world.routes['markets/10000002/orders']=()=>reply([sale(1,13,60003760)]);resetPause();assert.equal((await dispatch('worth-read',{},t)).left,3);x=await ask(7,[id],t);assert.deepEqual(x.lines.find(l=>l.place===60003760).orders,[1,1,null])})
 // Rights and forms.
 const other=await login('c');for(const list of [[],[cid(other,'Cy').id]])assert.deepEqual((await ask(0,list,other.token)).days,[]);await assert.rejects(ask(7,[999],other.token),{status:400});assert.deepEqual(await dispatch('worth-read',{},other.token),{left:0})
 // The sign-in of the next day ended the first session.
 const t=(await login()).token
 await assert.rejects(ask(8,[id],t),{status:400});await assert.rejects(ask(7,'x',t),{status:400});for(const a of ['worth','worth-read','price-history'])await assert.rejects(dispatch(a,{days:7,characters:[],type:34},''))
 // Price history, as in the game: by region, public, kept. A failure is not an empty history.
 let reads=0;world.routes['markets/10000002/history']=()=>{reads++;return reply([{date:'2026-12-01',average:5,lowest:4,highest:6,volume:7,order_count:1}])};world.routes['universe/names/']=({options})=>reply(JSON.parse(options.body).map(id=>({id,name:'R'+id})))
 const curve=(q)=>dispatch('price-history',q,t);let c=(await curve({type:34,place:A})).curves;assert.deepEqual(c.map(v=>[v.region,v.days]),[[10000002,[['2026-12-01',5,4,6,7]]],[10000043,[]]])
 await curve({type:34});assert.equal(reads,1);world.routes['markets/10000002/history']=()=>reply({},{status:503});assert.equal((await curve({type:35})).curves[0].days,null)
 for(const q of [{},{type:0},{type:'34'},{type:34,place:-1},{type:2147483648}])await assert.rejects(curve(q),{status:400})
 // Sealed in the storage, in the backup, and gone with the character's history.
 const parts=[];let cursor=null;do{const b=await dispatch('admin-backup',{cursor},t);parts.push(...b.items);cursor=b.next}while(cursor);assert(!JSON.stringify(parts).includes('"worth"'))
 await store.reseal?.();assert.equal((await ask(0,[id],t)).days.length,2)
 await dispatch('erase',{account:p.accounts[0].id,confirm:true},t);assert.deepEqual((await ask(0,[id],t)).days,[])
})
test('valuation: the daily run reads the prices after every import',async()=>{
 fresh();await forgetRun();market();world.routes['markets/prices/']=()=>reply([{type_id:34,average_price:3}],{expires:3600});const order=[]
 world.routes['markets/10000002/orders']=()=>{order.push('price');return reply([{order_id:1,price:4,location_id:60003760,is_buy_order:false}])};const assets=world.routes.assets;world.routes.assets=x=>{order.push('import');return assets(x)}
 const {token,...p}=await login(),id=cid(p,'Ana').id;await login('c');if(isPg)await store.saveSetting('auto',{on:true,days:1})
 const done=await daily();assert(done.updated>=2&&done.unpriced===0);assert(order.lastIndexOf('import')<order.indexOf('price')&&order.filter(x=>x==='price').length===1)
 const x=await dispatch('worth',{days:30,characters:[id]},token);assert.equal(x.late,0);assert.equal(x.days[0].value[0],(4+5)*4)
 // Nothing left to read: no call.
 world.routes['markets/10000002/orders']=()=>{throw Error('called')};assert.deepEqual(await dispatch('worth-read',{},token),{left:0});await forgetRun()
})
test('market liquidity: pace, own orders, PLEX, failures',async()=>{
 fresh();const {token}=await login(),when=n=>new Date(Date.now()-n*DAY).toISOString().slice(0,10),item={type:34,place:60003760,region:10000002,price:5,own:['1']}
 const ask=async items=>(await dispatch('market',{items},token)).market,sale=(order_id,price,location_id=60003760)=>({order_id,price,location_id,is_buy_order:false})
 let seen=[]
 world.routes['markets/10000002/history']=({url,options})=>{seen.push([url.search,options.headers]);return reply([{date:when(2),volume:9000},{date:when(3),volume:600},{date:when(4),volume:300},{date:when(50),volume:1e9}],{expires:3600})}
 // Mine, one cheaper, one at the same price, one dearer, one elsewhere: two rivals.
 world.routes['markets/10000002/orders']=()=>reply([sale(1,4),sale(2,4),sale(3,5),sale(4,6),sale(5,1,60008494)])
 // The best day counts as the second one: (600+600+300)/30 = 50 a day, half for sellers, shared by three.
 assert.deepEqual(await ask([item]),[{type:34,place:60003760,pace:8.333,volume:50,rivals:2}])
 // Kept: no new reading. Nothing about the player is sent.
 await ask([item]);assert.equal(seen.length,1);assert.equal(seen[0][0],'?type_id=34');assert(!JSON.stringify(seen).includes('Authorization'))
 // PLEX has one market, wherever the order is.
 world.routes['markets/19000001/history']=()=>reply([{date:when(2),volume:300}]);world.routes['markets/19000001/orders']=()=>reply([sale(9,1,7)])
 assert.deepEqual(await ask([{...item,type:44992}]),[{type:44992,place:60003760,pace:2.5,volume:10,rivals:1}])
 // An item never traded is an answer, a failure is not.
 world.routes['markets/10000003/history']=()=>reply([]);assert.deepEqual(await ask([{...item,region:10000003}]),[{type:34,place:60003760,pace:0,volume:0,rivals:0}])
 world.routes['markets/10000004/history']=()=>reply({},{status:429});assert.deepEqual(await ask([{...item,region:10000004}]),[])
 const calls=()=>world.calls.filter(c=>c.route.endsWith('/history')).length,before=calls();assert.deepEqual(await ask([{...item,region:10000005}]),[]);assert.equal(calls(),before)
 // That pause is only for the histories: the imports go on.
 market();assert(!(await dispatch('sync',{id:cid(await dispatch('profile',{},token),'Ana').id},token)).error)
 for(const bad of [{type:0},{region:5},{price:0},{own:[1]},{own:null}])await assert.rejects(ask([{...item,...bad}]))
 await assert.rejects(ask(Array(21).fill(item)));await assert.rejects(dispatch('market',{items:[item]},''))
 // Sixty histories a minute at most.
 resetPause();world.routes['markets/10000002/history']=()=>reply([]);const start=calls()
 for(let n=0;n<4;n++)await ask(Array(20).fill(0).map((_,i)=>({...item,type:1000+n*20+i})));assert.equal(calls()-start,60)
})
test('weekly forecast record: market pace of every item, whatever was sold',async()=>{
 fresh();market();const recent=new Date(Date.now()-DAY).toISOString()
 world.routes.orders=()=>reply([1,2,3].map(n=>order(n,{is_buy_order:false,type_id:33+n,region_id:10000002,issued:recent})),{expires:1200})
 world.routes['wallet/transactions']=()=>reply([...Array(10).keys()].map(n=>trade(50+n,{date:recent,type_id:36})),{expires:3600})
 const asked=[],day=new Date(Date.now()-2*DAY).toISOString().slice(0,10)
 world.routes['markets/10000002/history']=({url})=>{const type=+url.searchParams.get('type_id');asked.push(type);return type===35?reply({},{status:503}):reply([{date:day,volume:600}])}
 const {token,...p}=await login(),id=cid(p,'Ana').id;await dispatch('sync',{id},token)
 const f=(await dispatch('ledger',{},token)).days.find(d=>d[2].f)[2].f.o.sort((x,y)=>x[0]-y[0])
 // 34: market known. 35: CCP did not answer. 36: sold ten times, read all the same.
 assert.deepEqual(asked.sort(),[34,35,36]);assert.deepEqual(f.map(o=>o.length),[6,5,6]);assert.deepEqual(f[0].slice(5),[10])
 // Same week: the market is not read again.
 await later(2*3600000,()=>dispatch('sync',{id},token));assert(asked.length===3||new Date(Date.now()+2*3600000).getUTCDay()===1)
})
test('finances: values per place, weekly list of sell orders',()=>{
 const now=Date.UTC(2026,11,23,12),seen={expires:1},c={balance:5,esi:{wallet:seen,orders:seen,assets:seen}},snap={started:now,open:[],prices:{34:2},failures:[]},ok=new Set(['orders'])
 const many=valuation(c,snap,[],Array(70).fill(0).map((_,i)=>[34,i+1,i+1]));assert.equal(many.l.length,61);assert.deepEqual(many.l.at(-1),[0,2*55,0,0]);assert.equal(many.l.reduce((v,x)=>v+x[1],0),many.s)
 const row=(ref,buy,left,price)=>({ref,mode:'open',buy,type:34,location:7,left,price,date:new Date(now-DAY).toISOString(),days:90})
 const rows=[row('1',false,2,5),row('2',true,9,9),row('3',false,0,5),row('4',false,3,50)]
 assert.deepEqual(offers(c,snap,ok,rows),{at:now,m:2,o:[[34,7,3,50,now+89*DAY],[34,7,2,5,now+89*DAY]]})
 // Wednesday to Sunday: same week. Monday: a new one, only when the orders were read.
 assert.equal(offers(c,{...snap,started:now+4*DAY},ok,rows),null);assert.equal(offers(c,{...snap,started:now+5*DAY},new Set(),rows),null);assert(offers(c,{...snap,started:now+5*DAY},ok,rows))
 assert.deepEqual(joinDay({f:{at:1}},{m:{at:2},f:{at:2}}),{f:{at:1},m:{at:2}})
})
test('finances: gaps of the journal, cut day, failed reading',()=>{
 const now=Date.UTC(2026,11,23,12),ok=new Set(['wallet/journal']),c={}
 const read=(started,journal)=>readJournal(c,{started,journal},ok,[])
 read(now,[]);assert.deepEqual(c.known,[[Date.UTC(2026,10,24),now]])
 read(now+5*DAY,[]);assert.equal(c.known.length,1);assert.equal(c.known[0][1],now+5*DAY)
 // Unchanged at CCP: still complete.
 readJournal(c,{started:now+6*DAY},ok,[]);assert.equal(c.known[0][1],now+6*DAY)
 readJournal(c,{started:now+7*DAY},new Set(),[]);assert.equal(c.known[0][1],now+6*DAY)
 read(now+60*DAY,[]);assert.equal(c.known.length,2)
 const old={ref:'1',date:new Date(now-30*DAY).toISOString(),kind:'bounty',amount:1,balance:5,sides:[]}
 const cut=readJournal({},{started:now,journal:[old]},ok,[]);assert.equal(cut.days.length,0);assert.equal(cut.moves.length,1)
 const seen={expires:1},full={balance:5,esi:{wallet:seen,orders:seen,assets:seen}},snap={started:now,prices:{34:2},failures:[]}
 assert.equal(valuation(full,snap,[],[[34,1,3]]).s,6)
 assert.equal(valuation(full,{...snap,failures:['esi_assets_504']},[],[]),null)
 assert.equal(valuation(full,{...snap,failures:['esi_orders_history_504']},[],[]).w,5)
 assert.equal(valuation({...full,esi:{wallet:seen}},snap,[],[]),null)
 assert.deepEqual(joinDay({m:{at:2},b:1},{m:{at:1}}),{m:{at:2},b:1})
})
test('request limits',()=>{
 for(let n=0;n<limits.delete;n++)assert(allow('1.1.1.1','delete',1000))
 assert(!allow('1.1.1.1','delete',1000));assert(allow('2.2.2.2','delete',1000));assert(allow('1.1.1.1','delete',70000))
})
if(!isPg){
 test('storage outage, lost confirmation, conflict',async()=>{
  fresh()
  const x=await login()
  let n=0
  faults.put=()=>n++?null:'outage'
  assert.equal((await dispatch('language',{lang:'de'},x.token)).lang,'de')
  n=0;faults.put=()=>n++?null:'lost'
  assert.equal((await dispatch('language',{lang:'ru'},x.token)).lang,'ru')
  assert.equal(n,1,'a landed write is not repeated')
  faults.put=()=>'outage'
  await assert.rejects(dispatch('language',{lang:'fr'},x.token),{reason:'storage_write'})
  faults.put=null
  assert.equal((await dispatch('profile',{},x.token)).lang,'ru')
 })
 test('older formats are read; the old copy stays until deletion',async()=>{
  fresh()
  const x=await login(),uid=open('session',x.token).uid,path='v2/'+hash(uid)+'.bin',old='profiles/'+uid
  const d=open(path,files.get(path))
  d.accounts[0].characters[0].rows=[{mode:'closed',ref:'1',character:2,date:'2026-01-01',buy:true,type:34,location:1,total:5,left:5,price:1},{mode:'trades',ref:'2',character:2,date:'2026-01-01',buy:true,type:34,location:1,total:5,left:0,price:1}]
  const legacy=seal(old,d);files.delete(path);files.set(old,legacy)
  assert.equal((await dispatch('orders',{},x.token)).rows.length,2,'never executed order kept')
  await dispatch('language',{lang:'pt'},x.token)
  assert.equal(files.get(old),legacy);assert(files.has(path))
  await dispatch('delete',{confirm:true},x.token);assert.equal(files.size,0)
 })
 test('key replacement and encrypted backup',async()=>{
  fresh();market()
  const x=await login();await dispatch('sync',{id:cid(x,'Ana').id},x.token)
  const b=await dispatch('admin-backup',{},x.token)
  assert.equal(b.items.length,2);assert(!JSON.stringify(b).includes('accounts'))
  await assert.rejects(dispatch('admin-reseal',{},x.token))
  const next=randomBytes(32);keys.unshift(next);keyState.v2='active'
  try{
   assert.equal((await dispatch('admin-reseal',{},x.token)).changed,2)
   assert.equal((await dispatch('admin-reseal',{},x.token)).changed,0)
   for(const [path,v] of files)openWith(next,path,v)
   assert.equal((await dispatch('orders',{},x.token)).rows.length,6)
  }finally{keys.shift();keyState.v2='absent'}
 })
}else{
 test('existing profiles are copied to PostgreSQL, compared, source untouched',async()=>{
  fresh()
  const {blobStore}=await import('../web/lib/blobstore.js')
  const uid='legacy'+randomBytes(8).toString('hex'),c={id:2,cid:90000003,owner:world.owner.c,name:'Cy',refresh:'c.secret',status:''}
  await blobStore.claim(c,uid)
  const rows=Array.from({length:12500},(_,i)=>({mode:'trades',ref:String(i+1),character:2,date:'2026-01-01T00:00:00Z',buy:i%2===0,type:34,location:60003760,total:i+1,left:0,price:1.25}))
  await blobStore.update(uid,()=>{},{lang:'fr',sessions:{},next:3,accounts:[{id:1,label:'Cy',characters:[{...c,rows,balance:5}]}]})
  const before=new Map(files)
  const x=await login('c'),a=await dispatch('orders',{},x.token),b=await dispatch('orders',{from:a.next},x.token)
  assert.equal(a.rows.length+b.rows.length,12500);assert.equal(b.next,null)
  assert.equal(new Set([...a.rows,...b.rows].map(r=>r.ref)).size,12500)
  assert.deepEqual(files,before)
  await dispatch('delete',{confirm:true},x.token)
  assert.equal(files.size,0)
  assert.equal((await dispatch('orders',{},(await login('c')).token)).rows.length,0)
 })
 test('administration can copy everything, twice',async()=>{
  fresh()
  const {blobStore}=await import('../web/lib/blobstore.js')
  const x=await login()
  const c={id:2,cid:90000004,owner:world.owner.d,name:'Di',refresh:'d.secret'},uid='m'+randomBytes(8).toString('hex')
  await blobStore.claim(c,uid);await blobStore.update(uid,()=>{},{lang:'fr',sessions:{},next:3,accounts:[{id:1,label:'Di',characters:[c]}]})
  assert.equal((await dispatch('admin-migrate',{},x.token)).copied,1)
  assert.equal((await dispatch('admin-migrate',{},x.token)).copied,1)
 })
 test('the backup holds the database and can be restored to the first storage',async()=>{
  fresh();market()
  const {blobStore}=await import('../web/lib/blobstore.js')
  // More than one page of profiles, with letters, - and _ in the page marks.
  for(let n=0;n<51;n++)await store.update('p'+randomBytes(8).toString('hex'),()=>{},{lang:'fr',sessions:{},next:1,accounts:[]})
  // A profile that only exists in the previous storage must be in the backup too.
  const c={id:2,cid:90000004,owner:world.owner.d,name:'Di',refresh:'d.secret'},uid='m'+randomBytes(8).toString('hex')
  await blobStore.claim(c,uid);await blobStore.update(uid,()=>{},{lang:'fr',sessions:{},next:3,accounts:[{id:1,label:'Di',characters:[c]}]})
  const x=await login(),id=cid(x,'Ana').id;await dispatch('sync',{id},x.token)
  const items=[];let cursor=null
  do{const part=await dispatch('admin-backup',{cursor},x.token);items.push(...part.items);cursor=part.next}while(cursor)
  assert.equal(new Set(items.map(i=>i[0])).size,items.length)
  assert(!JSON.stringify(items).includes('accounts'))
  for(const [path,value] of files)assert(items.some(i=>i[0]===path&&i[1]===value))
  await assert.rejects(dispatch('admin-backup',{cursor:"x:'"},x.token))
  const db=await dispatch('orders',{},x.token),more=await dispatch('extras',{},x.token)
  files.clear();for(const [path,value] of items)files.set(path,value)
  const owner=await blobStore.identity({cid:90000001,owner:world.owner.a}),d=(await blobStore.load(owner))
  const page=await blobStore.page(owner,d,null,1000),extra=await blobStore.extras(owner,d),sort=a=>[...a].sort((p,q)=>JSON.stringify(p)<JSON.stringify(q)?-1:1)
  assert.equal(db.rows.length,6);assert(!JSON.stringify(items).includes('Sales tax'));assert.equal(more.fees[0].note,'Sales tax paid by Ana')
  const plain=r=>Object.fromEntries(Object.entries(r).sort())
  assert.deepEqual(sort(page.rows.map(plain)),sort(db.rows.map(plain)))
  assert.deepEqual(sort(extra.fees.map(plain)),sort(more.fees.map(plain)));assert.deepEqual(sort(extra.stock),sort(more.stock))
 })
 test('feedback: visible to all, written, answered and deleted by the right people only',async()=>{
  fresh()
  const adm=await login(),player=await login('b'),other=await login('c'),say=(who,p)=>dispatch('feedback-write',p,who.token),read=async who=>(await dispatch('feedback',{},who.token))
  for(const a of ['feedback','feedback-news','feedback-write','feedback-delete','feedback-name'])await assert.rejects(dispatch(a,{},''),{status:403},a)
  assert.equal(adm.admin,true);assert(!player.admin);assert.equal(player.feedback,true)
  const topic={kind:'idea',title:'<b>Titre</b>',text:'Bonjour\r\n<script>alert(1)</script>\u202e'}
  // A pseudonym is needed first; names of the site are refused, whatever the case, the accents and the signs.
  await assert.rejects(say(player,topic),{reason:'pen_refused'})
  for(const name of ['Admin','ADMINISTRATEUR','Âdmin 2','A.d.m.i.n','EMA','E M A','CCP Bob','Dart Ofrez','ab','x'.repeat(21),'a<b>c'])await assert.rejects(dispatch('feedback-name',{name},player.token),x=>x.reason==='pen_refused'||x.status===400,name)
  await dispatch('feedback-name',{name:'Vieux Loup'},player.token)
  for(const name of ['Vieux Loup','vieux-loup','VIEUX  LOUP'])await assert.rejects(dispatch('feedback-name',{name},other.token),{reason:'pen_taken'},name)
  await dispatch('feedback-name',{name:'Vieux loup'},player.token)
  await say(player,topic)
  for(const p of [{...topic,kind:'x'},{...topic,title:'ab'},{...topic,title:'x'.repeat(101)},{...topic,text:'x'.repeat(2001)},{...topic,text:' '},{...topic,text:5}])await assert.rejects(say(player,p),{status:400})
  let list=await read(other),x=list.topics.find(t=>t.name==='Vieux loup')
  assert.deepEqual([x.title,x.text,x.mine,x.admin],['<b>Titre</b>','Bonjour\n<script>alert(1)</script>',false,false])
  assert(!JSON.stringify(list).includes('"'+player.accounts[0].characters[0].name+'"'));assert(!/"k"|uid/.test(JSON.stringify(list)))
  assert.equal((await dispatch('feedback-news',{},adm.token)).unread>0,true);assert.equal((await dispatch('feedback-news',{},player.token)).unread,0)
  // Never opened: every message of the others. A new player sees them all.
  const never=(await dispatch('feedback-news',{},adm.token)).unread;assert(never>=1)
  // Another player can neither answer nor delete, nor pass for the administrator.
  await dispatch('feedback-name',{name:'Autre'},other.token)
  await assert.rejects(say(other,{topic:x.id,text:'Bonjour'}),{status:400})
  await assert.rejects(dispatch('feedback-delete',{id:x.id,answer:false},other.token),{reason:'feedback_gone'})
  await say(player,{topic:x.id,text:'Précision',admin:true});await say(adm,{topic:x.id,text:'Réponse'});await wait(5)
  x=(await read(player)).topics.find(t=>t.id===x.id)
  assert.deepEqual(x.posts.map(o=>[o.text,o.admin,o.name,o.mine]),[['Précision',false,'Vieux loup',true],['Réponse',true,null,false]])
  await assert.rejects(dispatch('feedback-delete',{id:x.posts[1].id,answer:true},player.token),{reason:'feedback_gone'})
  // Thumbs: one per player and message, changed or taken back, never on one's own message, totals only.
  const vote=(who,p)=>dispatch('feedback-vote',p,who.token),seen=async who=>{const t=(await read(who)).topics.find(t=>t.id===x.id);return [t.votes,t.posts[1].votes]}
  await assert.rejects(dispatch('feedback-vote',{id:x.id,answer:false,up:true},''),{status:403})
  await vote(other,{id:x.id,answer:false,up:true});await vote(other,{id:x.id,answer:false,up:true});await vote(adm,{id:x.id,answer:false,up:false});await vote(player,{id:x.posts[1].id,answer:true,up:true})
  assert.deepEqual(await seen(other),[[1,1,true],[1,0,null]]);assert.deepEqual(await seen(player),[[1,1,null],[1,0,true]]);assert.deepEqual(await seen(adm),[[1,1,false],[1,0,null]])
  await vote(other,{id:x.id,answer:false,up:false});assert.deepEqual((await seen(other))[0],[0,2,false]);await vote(other,{id:x.id,answer:false,up:null});assert.deepEqual((await seen(other))[0],[0,1,null])
  for(const [who,p] of [[player,{id:x.id,answer:false,up:true}],[adm,{id:x.posts[1].id,answer:true,up:true}],[other,{id:x.id,answer:false,up:1}],[other,{id:x.id,answer:false}],[other,{id:'1',answer:false,up:true}]])await assert.rejects(vote(who,p),{status:400})
  await assert.rejects(vote(other,{id:99999999,answer:true,up:true}),{reason:'feedback_gone'})
  // One message in several languages: the administrator only. Each reader gets their own, else English, else the original.
  const versions=[{code:'fr',title:'Titre fr',text:'Texte fr'},{code:'en',title:'Title en',text:'Text en'},{code:'zh-CN',title:'标题',text:'好'}],inLang=async(who,lang)=>(await dispatch('feedback',{lang},who.token)).topics.find(t=>t.admin)
  await assert.rejects(say(other,{kind:'idea',versions}),x=>x.status===400||x.reason==='pen_refused')
  for(const bad of [[],[versions[0],versions[0]],[{...versions[0],code:'xx'}],[{...versions[0],title:' '}],[{...versions[0],text:'x'.repeat(2001)}],[{...versions[0],title:'x'.repeat(101)}],{}])await assert.rejects(say(adm,{kind:'idea',versions:bad}),{status:400})
  await say(adm,{kind:'idea',versions});let y=await inLang(player,'zh-CN');assert.deepEqual([y.title,y.text,y.original],['标题','好',{title:'Titre fr',text:'Texte fr'}])
  assert.equal((await inLang(player,'de')).title,'Title en');y=await inLang(player,'fr');assert.deepEqual([y.title,y.original],['Titre fr',undefined]);assert(!JSON.stringify(y).includes('Title en'));await assert.rejects(dispatch('feedback',{lang:'xx'},player.token),{status:400})
  await say(adm,{topic:y.id,versions:versions.map(({code,text})=>({code,text}))});y=await inLang(other,'en');assert.deepEqual([y.posts[0].text,y.posts[0].original,y.posts[0].title],['Text en',{text:'Texte fr'},undefined])
  // Read once, then nothing new until the next message.
  await read(player);assert.equal((await dispatch('feedback-news',{},player.token)).unread,0)
  await read(player);await read(other);await read(adm);await wait(5);await say(adm,{topic:x.id,text:'Encore'})
  // An answer counts for every other player, not for its author.
  for(const [who,n] of [[player,1],[other,1],[adm,0]])assert.equal((await dispatch('feedback-news',{},who.token)).unread,n)
  // Five messages a day for a player, none counted for the administrator.
  for(let n=0;n<3;n++)await say(player,{topic:x.id,text:'Suite '+n})
  await assert.rejects(say(player,{topic:x.id,text:'De trop'}),{reason:'feedback_limit'})
  // Nothing readable in the database, everything in the backup and after a key replacement.
  const items=[];let cursor=null
  do{const part=await dispatch('admin-backup',{cursor},adm.token);items.push(...part.items);cursor=part.next}while(cursor)
  const saved=items.filter(i=>i[0].startsWith('feedback/')).map(([p,v])=>open(p,v));assert(saved.some(r=>r.value.title==='<b>Titre</b>'));assert.equal(saved.find(r=>Array.isArray(r.value)).value.length,2);assert(saved.some(r=>r.value.versions?.['zh-CN'].title==='标题'));assert(saved.some(r=>r.value.text==='Réponse'));assert(!JSON.stringify(items).includes('Titre'))
  await store.reseal();assert.equal((await read(adm)).topics.find(t=>t.id===x.id).posts.length,6)
  await dispatch('feedback-delete',{id:x.posts[0].id,answer:true},adm.token);assert.equal((await read(adm)).topics.find(t=>t.id===x.id).posts.length,5)
  await say(other,{kind:'question',title:'Une question',text:'Comment ?'});const q=(await read(other)).topics.find(t=>t.mine)
  await dispatch('feedback-delete',{id:q.id,answer:false},other.token);await assert.rejects(say(adm,{topic:q.id,text:'Trop tard'}),{reason:'feedback_gone'})
  // The messages leave with the profile.
  await dispatch('delete',{confirm:true},player.token);assert(!(await read(adm)).topics.some(t=>t.id===x.id))
  assert.equal((await dispatch('feedback-name',{name:'Vieux Loup'},other.token)).name,'Vieux Loup')
 })
}
test('containers: same totals as the stock, nested ships, names, owner only',async()=>{
 const A=60008494,S=1035466617946,item=(item_id,type_id,location_id,x={})=>({item_id,type_id,location_id,quantity:1,location_flag:'Hangar',...x})
 const list=[item(1e12+1,28606,A),item(1e12+2,2046,1e12+1,{location_flag:'LoSlot0'}),item(1e12+3,34,1e12+1,{quantity:9,location_flag:'Cargo'}),item(1e12+4,17366,1e12+1,{location_flag:'Cargo'}),item(1e12+5,35,1e12+4,{quantity:4}),item(1e12+6,35,1e12+4,{quantity:3}),
  item(1e12+7,34,A,{quantity:5}),item(1e12+8,34,A,{quantity:2}),item(1e12+9,995,S,{is_blueprint_copy:true}),item(1e12+10,995,S)]
 const [boxes,lines]=nest(list)
 assert.deepEqual(boxes,[[1e12+1,28606,0,A,0,''],[1e12+4,17366,1e12+1,A,0,'']])
 assert.deepEqual(lines,[[2046,1,1e12+1,1,0],[34,9,1e12+1,0,0],[35,7,1e12+4,0,0],[34,7,A,0,0],[995,1,S,0,1],[995,1,S,0,0]])
 // Per item and place, the sum is that of the stock.
 const place=new Map(boxes.map(b=>[b[0],b[3]])),sum=new Map(),plus=(type,at,n)=>sum.set(type+':'+at,(sum.get(type+':'+at)||0)+n)
 for(const b of boxes)plus(b[1],b[3],1);for(const [type,n,at] of lines)plus(type,place.get(at)??at,n)
 assert.deepEqual([...sum].sort(),stock(list).map(([type,at,n])=>[type+':'+at,n]).sort())
 // Two containers inside each other: nothing is lost and nothing turns for ever.
 assert.deepEqual(nest([item(1,2,2),item(2,3,1)])[0].map(b=>b[2]),[0,0])
 fresh();const asked=[],name=ids=>ids.map(id=>({item_id:id,name:id===1e12+4?'None':'Mon \u202eOrca <b>'}))
 let refuse=1e12+4;world.routes.assets=()=>reply(list);world.routes['assets/names']=({options})=>{const ids=JSON.parse(options.body);asked.push(ids);return ids.includes(refuse)?reply({},{status:404}):reply(name(ids))}
 const {token,...p}=await login(),id=cid(p,'Ana').id,read=async t=>(await dispatch('nests',{},t)).nests,sync=async()=>{await store.update(open('session',token).uid,d=>{for(const a of d.accounts)for(const c of a.characters)delete c.esi});resetPause();assert.equal((await dispatch('sync',{id},token)).state,'updated')}
 assert.deepEqual(await read(token),[]);await sync()
 // One number refused by CCP does not lose the other names.
 assert.equal(asked.length,3);let [[c,b,l]]=await read(token);assert.equal(c,id);assert.deepEqual(b.map(x=>x[5]),['Mon  Orca <b>','']);assert.equal(l.length,6)
 // Without an answer the former names stay.
 world.routes['assets/names']=()=>reply({},{status:503});await sync();assert.equal((await read(token))[0][1][0][5],'Mon  Orca <b>')
 const other=await login('c');assert.deepEqual(await read(other.token),[]);await assert.rejects(dispatch('nests',{},''))
 // Sealed in the storage and in the backup, readable after a key replacement, gone with the data of the account.
 // The whole name: four letters alone turn up by chance in 170 KB of sealed text, about one run in a hundred.
 const parts=[];let cursor=null;do{const x=await dispatch('admin-backup',{cursor},token);parts.push(...x.items);cursor=x.next}while(cursor);assert(!JSON.stringify(parts).includes('Orca <b>'))
 await store.reseal?.();assert.equal((await read(token))[0][1].length,2)
 await dispatch('erase',{account:p.accounts[0].id,confirm:true},token);assert.deepEqual(await read(token),[])
})
test('trial screens: market around the own orders, for the administrator only',async()=>{
 fresh();const J=60003760,S=1035466617946,line=(order_id,price,volume_remain,is_buy_order=false,location_id=J)=>({order_id,price,volume_remain,is_buy_order,location_id}),seen=[]
 world.routes.orders=({cid})=>reply(cid===90000001?[order(1,{is_buy_order:false}),order(2,{is_buy_order:true})]:[order(20,{is_buy_order:false})])
 world.routes['markets/10000002/orders']=({url,options})=>{seen.push([url.search,options.headers]);return reply([line(1,9,50),line(20,1,1),line(30,8,100),line(31,8.5,40),line(32,9.5,5),line(33,2,7,false,60000000),line(2,3,10,true),line(40,4,11,true),line(41,5,12,true),line(42,6,99,true,60000000)])}
 const {token,...p}=await login(),{result}=await add(token,'b','Second');for(const x of [cid(p,'Ana').id,cid(result,'Bo').id])await dispatch('sync',{id:x},token)
 seen.length=0
 const ask=items=>dispatch('admin-market',{items},token),{market:[sale,buy,plain,private_]}=await ask([[34,J,false,9],[34,J,true,3],[34,J,false,0],[34,S,false,9]])
 // The orders of both characters of the profile are left out. Only better prices of the same station are ahead.
 const {at,...rest}=sale;assert.deepEqual(rest,{best:8,ahead:140,orders:2,sell:8,open:true});assert(Math.abs(at-Date.now())<60000)
 assert.deepEqual([buy.best,buy.ahead,buy.orders,buy.sell],[5,23,2,8]);assert.deepEqual([plain.best,plain.ahead],[8,0]);assert.equal(private_.open,false);assert.equal(private_.best,0)
 assert.equal(seen.length,1);assert(!/Authorization|9000000|Ana/.test(JSON.stringify(seen)))
 assert.deepEqual(await ask([]),{market:[]})
 for(const bad of [null,[[34,J,false]],[['34',J,false,1]],[[34,J,1,1]],[[34,J,false,-1]],Array(101).fill([34,J,false,1])])await assert.rejects(ask(bad),{status:400})
 // Without an answer from CCP: null, never "no competitor".
 resetPause();world.routes['markets/10000002/orders']=()=>reply({},{status:503});assert.deepEqual(await ask([[34,J,false,9]]),{market:[null]})
 const other=await login('c');await assert.rejects(dispatch('admin-market',{items:[]},other.token),{status:403});await assert.rejects(dispatch('admin-market',{items:[]},''))
})
test('advice: a player gets the market of their own open orders, and of nothing else',async()=>{
 fresh();const J=60003760,A=60008494,asked=[]
 world.routes.orders=({cid})=>reply(cid===90000001?[order(1,{is_buy_order:false,location_id:J})]:cid===90000002?[order(2,{is_buy_order:true,location_id:J})]:[])
 world.routes['markets/10000002/orders']=({url})=>{asked.push(url.search);return reply([{order_id:30,price:8,volume_remain:100,is_buy_order:false,location_id:J},{order_id:31,price:4,volume_remain:7,is_buy_order:true,location_id:J}])}
 const {token,...p}=await login(),{result}=await add(token,'b','Second');for(const x of [cid(p,'Ana').id,cid(result,'Bo').id])await dispatch('sync',{id:x},token)
 resetPause();asked.length=0
 const ask=(items,who=token)=>dispatch('order-prices',{items},who)
 const {market:[sale,buy,place,type]}=await ask([[34,J,false,9],[34,J,true,3],[34,A,false,9],[35,J,false,9]])
 assert.deepEqual([sale.best,sale.ahead,buy.best,buy.ahead],[8,100,4,7]);assert.deepEqual([place,type],[null,null]);assert(asked.length>0&&asked.every(x=>!x.includes('type_id=35')))
 // Another player has no order there: no answer, and nothing asked from CCP.
 const other=await login('c'),n=asked.length;assert.deepEqual(await ask([[34,J,false,9]],other.token),{market:[null]});assert.equal(asked.length,n)
 for(const bad of [null,[[34,J,false]],[['34',J,false,1]],Array(101).fill([34,J,false,1])])await assert.rejects(ask(bad),{status:400})
 await assert.rejects(ask([],''),{status:403})
})
test('map: number of items linked to their places, 8 at first, set by the administrator',async()=>{
 fresh();const x=await login(),y=await login('c'),seen=async who=>(await dispatch('extras',{},who.token)).mapItems
 assert.equal(await seen(y),8);await assert.rejects(dispatch('admin-map',{items:5},y.token),{status:403})
 for(const items of [0,13,2.5,'5',null])await assert.rejects(dispatch('admin-map',{items},x.token),{status:400})
 if(!isPg){assert.equal((await dispatch('admin-status',{},x.token)).map.adjustable,false);return assert.rejects(dispatch('admin-map',{items:5},x.token),{status:400})}
 try{assert.deepEqual(await dispatch('admin-map',{items:12},x.token),{items:12});assert.equal(await seen(y),12);assert.deepEqual((await dispatch('admin-status',{},x.token)).map,{adjustable:true,items:12,most:12})
  await store.saveSetting('map',99);assert.equal(await seen(y),8)
 }finally{await store.saveSetting('map',8)}
})
test('competitors: cheapest order of the station, own orders left out, read with each import',async()=>{
 fresh();const S=1035466617946,seen=[],sale=(order_id,price,location_id=60003760,is_buy_order=false)=>({order_id,price,location_id,is_buy_order}),mine=(n,x)=>order(n,{is_buy_order:false,...x})
 // Mine: undercut, cheapest with an equal price beside, alone in its station, in a structure CCP lists, in one it does not, PLEX, a purchase.
 let list=[mine(1),mine(2,{type_id:35}),mine(3,{location_id:60008494}),mine(4,{location_id:S,region_id:10000002}),mine(5,{location_id:S+1,region_id:10000002}),mine(6,{type_id:44992}),order(7)]
 world.routes.orders=({cid})=>reply(cid===90000001?list:[mine(20,{price:1})]);world.routes['markets/10000043/orders']=()=>reply([sale(3,2.5,60008494)])
 let down=false
 world.routes['markets/10000002/orders']=({url,options})=>{if(!url.search.includes('=all'))return reply([]);seen.push([url.search,options.headers]);if(down)return reply({},{status:503});return reply(url.searchParams.get('type_id')==='34'?[sale(1,2.5),sale(20,1),sale(30,2.2),sale(31,2.1),sale(32,9,60003760,true),sale(33,0.5,60000000),sale(4,2.5,S),sale(34,3,S)]:[sale(2,2.5),sale(40,2.5)])}
 world.routes['markets/19000001/orders']=()=>reply([sale(50,2,7)])
 const {token,...p}=await login(),{result}=await add(token,'b','Second'),id=cid(p,'Ana').id,bo=cid(result,'Bo').id,ask=()=>dispatch('rivals-read',{},token),of=(r,c=id)=>Object.fromEntries(r.rivals.filter(x=>x[0]===c).map(x=>[x[1],x[2]]))
 assert.deepEqual(await ask(),{left:0,rivals:[]})
 for(const x of [id,bo])await dispatch('sync',{id:x},token)
 // The import does not wait for the prices. The character of the other account is not a competitor, though it is the cheapest.
 seen.length=0;let r=await ask();assert.equal(r.left,0);assert.deepEqual(of(r),{1:2.1,2:2.5,3:0,4:3,5:-1,6:2});assert.deepEqual(of(r,bo),{20:2.1})
 assert(!/Authorization|9000000|Ana/.test(JSON.stringify(seen)));assert(r.rivals.every(x=>Math.abs(x[3]-Date.now())<60000))
 // Read once for an import. The page finds the prices with the rest of its data.
 const n=seen.length;await ask();assert.equal(seen.length,n);assert.deepEqual((await dispatch('extras',{},token)).rivals.sort(),r.rivals.sort())
 // Next import, CCP does not answer: the former price stays with its time, and an order gone from the market leaves.
 const again=async()=>{await store.update(open('session',token).uid,d=>{for(const a of d.accounts)for(const c of a.characters)if(c.id===id)delete c.esi});resetPause();await wait(5);await dispatch('sync',{id},token)}
 const old=r.rivals.find(x=>x[1]==='1')[3];down=true;list=list.slice(0,2);await again();r=await ask();assert.equal(r.left,2);assert.deepEqual(of(r),{1:2.1,2:2.5,3:0,4:3,5:-1,6:2});assert.equal(r.rivals.find(x=>x[1]==='1')[3],old)
 down=false;resetPause();r=await ask();assert.equal(r.left,0);assert.deepEqual(of(r),{1:2.1,2:2.5});assert(r.rivals.find(x=>x[1]==='1')[3]>old)
 // Every page counts: the cheapest one can be on the last.
 world.routes['markets/10000002/orders']=({url})=>reply(url.searchParams.get('page')==='7'?[sale(60,1.5)]:[sale(1,2.5)],{'x-pages':'7'});await again();assert.equal(of(await ask())[1],1.5)
 const other=await login('c');assert.deepEqual((await dispatch('extras',{},other.token)).rivals,[]);await assert.rejects(dispatch('rivals-read',{},''))
 await store.reseal?.();assert.equal((await dispatch('extras',{},token)).rivals.length,3)
 await dispatch('erase',{account:p.accounts[0].id,confirm:true},token);assert.deepEqual((await dispatch('extras',{},token)).rivals.map(x=>x[0]),[bo])
})
test('competitors: the daily run reads them too, after every import',async()=>{
 fresh();await forgetRun();market();world.routes['markets/10000002/orders']=()=>reply([{order_id:2,price:2.5,location_id:60003760,is_buy_order:false},{order_id:9,price:2,location_id:60003760,is_buy_order:false}])
 const {token}=await login();if(isPg)await store.saveSetting('auto',{on:true,days:1})
 const done=await daily();assert.equal(done.uncompared,0);assert.deepEqual((await dispatch('extras',{},token)).rivals.map(x=>x.slice(1,3)),[['2',2]]);await forgetRun()
})
