import pg from 'pg'
import {open,seal,hash,requireOk,fail,chars,identityOf} from './util.js'
import {mergeMeta,past,forgetHistory,forgetCharacters,outdated,labelled,compared} from './rows.js'
import {admins} from './config.js'
import {gzipSync,gunzipSync} from 'node:zlib'
import {readJournal,valuation,heldOn,offers,joinDay,dayOf} from './ledger.js'
import {joinRecord} from '../valuation.js'
import {pendingOf,number,carry,link,linkVersion} from './clients.js'
import {blobStore,backupPage,pack} from './blobstore.js'
import {feedback,feedbackSchema} from './feedback.js'

// One line per order and transaction. Names, CCP identifiers, tokens and sessions stay encrypted in doc.
// CCP descriptions of fees can hold names, so ema_fees.note is encrypted too.
// Clients are other players: names and ids are encrypted, lines only hold a position in that list.
const schema=`
create table if not exists ema_profiles(k text primary key,doc text not null,seen timestamptz not null default now());
create table if not exists ema_identities(h text primary key,k text not null,uid text not null);
create index if not exists ema_identities_k on ema_identities(k);
create table if not exists ema_removed(h text primary key,at timestamptz not null default now());
create table if not exists ema_rows(k text not null references ema_profiles on delete cascade,c int not null,mode text not null,ref text not null,
 date text not null,buy boolean not null,type int not null,location bigint not null,total bigint not null,remaining bigint not null,price double precision not null,extra jsonb,
 primary key(k,c,mode,ref));
create table if not exists ema_fees(k text not null references ema_profiles on delete cascade,c int not null,ref text not null,date text not null,kind text not null,amount double precision not null,primary key(k,c,ref));
create table if not exists ema_stock(k text not null references ema_profiles on delete cascade,c int not null,type int not null,location bigint not null,quantity bigint not null,primary key(k,c,type,location));
create table if not exists ema_clients(k text not null references ema_profiles on delete cascade,c int not null,value text not null,primary key(k,c));
create table if not exists ema_moves(k text not null references ema_profiles on delete cascade,c int not null,ref text not null,date text not null,kind text not null,amount double precision not null,primary key(k,c,ref));
create table if not exists ema_days(k text not null references ema_profiles on delete cascade,c int not null,day date not null,value text not null,primary key(k,c,day));
create table if not exists ema_worth(k text not null references ema_profiles on delete cascade,c int not null,day date not null,value bytea not null,primary key(k,c,day));
create table if not exists ema_extra(k text not null references ema_profiles on delete cascade,c int not null,kind text not null,value bytea not null,primary key(k,c,kind));
create table if not exists ema_events(day date not null default current_date,code text not null,n int not null default 1,primary key(day,code));
create table if not exists ema_settings(name text primary key,value text not null);
create table if not exists ema_functions(day date not null,name text not null,phone boolean not null,own boolean not null,n int not null,primary key(day,name,phone,own));
create table if not exists ema_usage(day date primary key,registered int,active int,accounts int,characters int,signed int not null default 0);
-- The same daily figures for the players alone, since batch 28. ema_usage counted the administrators too: it is kept, no longer written, and read for the older days only.
create table if not exists ema_visits(day date primary key,registered int,active int,accounts int,characters int,signed int not null default 0,signins int,measured timestamptz);
do $$ begin
 if not exists(select from information_schema.columns where table_schema=current_schema() and table_name='ema_fees' and column_name='note') then alter table ema_fees add column note text; end if;
 if not exists(select from information_schema.columns where table_schema=current_schema() and table_name='ema_stock' and column_name='copies') then alter table ema_stock add column copies bigint; end if;
 if not exists(select from information_schema.columns where table_schema=current_schema() and table_name='ema_usage' and column_name='measured') then alter table ema_usage add column measured timestamptz; end if;
 if not exists(select from information_schema.columns where table_schema=current_schema() and table_name='ema_usage' and column_name='signins') then alter table ema_usage add column signins int; end if;
end $$;
`
const isAdmin=d=>chars(d).some(c=>admins.has(c.cid))
// Tables holding lines of a character: they leave with it.
const own=['ema_rows','ema_fees','ema_stock','ema_clients','ema_moves','ema_days','ema_worth','ema_extra']
const stockOf=s=>[s.type,Number(s.location),Number(s.quantity),...(Number(s.copies)?[Number(s.copies)]:[])]
const rowOf=x=>({mode:x.mode,ref:x.ref,character:x.c,date:x.date,buy:x.buy,type:x.type,location:Number(x.location),total:Number(x.total),left:Number(x.remaining),price:x.price,...x.extra})
export function pgStore(connectionString){
 const pool=new pg.Pool({connectionString,max:3,idleTimeoutMillis:5000,connectionTimeoutMillis:8000})
 pool.on('error',()=>console.warn('EMA database idle'))
 let prepared
 const prepare=()=>prepared??=tx(async q=>{await q('select pg_advisory_xact_lock(7203141)');await q(schema+feedbackSchema)},true).catch(e=>{prepared=null;throw e})
 async function tx(work,raw){
  if(!raw)await prepare()
  let db
  try{db=await pool.connect()}catch{throw fail('storage_connect')}
  try{
   await db.query('begin')
   const out=await work((text,values)=>db.query(text,values))
   await db.query('commit')
   return out
  }catch(e){
   await db.query('rollback').catch(()=>{})
   if(e.reason||e.status)throw e
   console.warn('EMA database',e.code||'error')
   throw fail('storage_database')
  }finally{db.release()}
 }
 const keyOf=uid=>hash(uid),purpose=k=>'pg/'+k
 const light=d=>({...d,accounts:d.accounts.map(a=>({...a,characters:a.characters.map(({rows,fees,stock,clients,moves,days,worth,nest,rivals,...c})=>c)}))})
 const save=(q,k,d)=>q('update ema_profiles set doc=$2,seen=now() where k=$1',[k,seal(purpose(k),light(d))])
 async function insertRows(q,k,c,rows,replace){
  // Large first synchronisations go in slices to bound memory.
  let added=0
  for(let n=0;n<rows.length;n+=5000){
   const part=new Map(rows.slice(n,n+5000).map(r=>[r.mode+r.ref,r]))
   const list=[...part.values()].map(({mode,ref,date,buy,type,location,total,left,price,character,...extra})=>({mode,ref,date,buy,type,location,total,remaining:left,price,extra:Object.keys(extra).length?extra:null}))
   added+=(await q(`insert into ema_rows select $1,$2,x.* from jsonb_to_recordset($3::jsonb) as x(mode text,ref text,date text,buy boolean,type int,location bigint,total bigint,remaining bigint,price double precision,extra jsonb)
    on conflict(k,c,mode,ref) do ${replace?'update set date=excluded.date,buy=excluded.buy,type=excluded.type,location=excluded.location,total=excluded.total,remaining=excluded.remaining,price=excluded.price,extra=excluded.extra':'nothing'}`,[k,c,JSON.stringify(list)])).rowCount
  }
  return added
 }
 const sealNote=(k,note)=>note?seal('fee/'+k,{note}):null
 const openNote=(k,v)=>{if(!v)return {};try{return {note:open('fee/'+k,v).note}}catch{return {}}}
 const feeOf=f=>({ref:f.ref,date:f.date,kind:f.kind,amount:f.amount,...openNote(f.k,f.note)})
 async function insertFees(q,k,c,fees){
  for(let n=0;n<fees.length;n+=5000){
   const part=[...new Map(fees.slice(n,n+5000).map(f=>[f.ref,f])).values()].map(({ref,date,kind,amount,note})=>({ref,date,kind,amount,note:sealNote(k,note)}))
   await q(`insert into ema_fees(k,c,ref,date,kind,amount,note) select $1,$2,x.* from jsonb_to_recordset($3::jsonb) as x(ref text,date text,kind text,amount double precision,note text)
    on conflict(k,c,ref) do update set note=excluded.note where ema_fees.note is null and excluded.note is not null`,[k,c,JSON.stringify(part)])
  }
 }
 async function insertStock(q,k,c,stock){
  await q('delete from ema_stock where k=$1 and c=$2',[k,c])
  await q('insert into ema_stock(k,c,type,location,quantity,copies) select $1,$2,x.* from jsonb_to_recordset($3::jsonb) as x(type int,location bigint,quantity bigint,copies bigint)',[k,c,JSON.stringify(stock.map(([type,location,quantity,copies])=>({type,location,quantity,copies})))])
 }
 const readClients=async(q,k,c)=>{const r=await q('select value from ema_clients where k=$1 and c=$2',[k,c]);return r.rowCount?open('clients/'+k,r.rows[0].value).list:[]}
 const saveClients=(q,k,c,list)=>q('insert into ema_clients values($1,$2,$3) on conflict(k,c) do update set value=excluded.value',[k,c,seal('clients/'+k,{list})])
 const knownClients=async(q,k,c,trades)=>new Map((await q("select ref,(extra->>'client')::int n from ema_rows where k=$1 and c=$2 and mode='trades' and ref=any($3::text[]) and extra ? 'client'",[k,c,trades.map(t=>t.ref)])).rows.map(r=>[r.ref,r.n]))
 async function numbered(q,k,c,trades,people){
  const before=await readClients(q,k,c),{list,trades:out}=number(before,trades,people,await knownClients(q,k,c,trades))
  if(JSON.stringify(before)!==JSON.stringify(list))await saveClients(q,k,c,list)
  return out
 }
 // Movements: the kind can change when a character joins the profile. Daily values hold balances, so they are encrypted.
 async function insertMoves(q,k,c,moves){
  for(let n=0;n<moves.length;n+=5000)await q(`insert into ema_moves select $1,$2,x.* from jsonb_to_recordset($3::jsonb) as x(ref text,date text,kind text,amount double precision)
   on conflict(k,c,ref) do update set kind=excluded.kind where ema_moves.kind<>excluded.kind`,[k,c,JSON.stringify([...new Map(moves.slice(n,n+5000).map(m=>[m.ref,m])).values()])])
 }
 const openDay=(k,v)=>open('day/'+k,v)
 const saveDays=(q,k,c,days)=>q('insert into ema_days select $1,$2,x.* from jsonb_to_recordset($3::jsonb) as x(day date,value text) on conflict(k,c,day) do update set value=excluded.value',[k,c,JSON.stringify(days.map(([day,v])=>({day,value:seal('day/'+k,v)})))])
 async function mergeDays(q,k,c,days){
  if(!days.length)return
  const old=new Map((await q('select day::text,value from ema_days where k=$1 and c=$2 and day=any($3::date[])',[k,c,days.map(d=>d[0])])).rows.map(r=>[r.day,openDay(k,r.value)]))
  for(const [day,v] of days)old.set(day,joinDay(old.get(day),v))
  await saveDays(q,k,c,[...old])
 }
 // One sealed and compressed record per day. It is binary: a third smaller than text.
 const sealWorth=(k,r)=>Buffer.from(seal('worth/'+k,gzipSync(JSON.stringify(r)).toString('base64')),'base64url'),openWorth=(k,b)=>JSON.parse(gunzipSync(Buffer.from(open('worth/'+k,b.toString('base64url')),'base64')))
 const saveWorth=(q,k,c,day,r)=>q('insert into ema_worth values($1,$2,$3,$4) on conflict(k,c,day) do update set value=excluded.value',[k,c,day,sealWorth(k,r)])
 // One sealed and compressed block per character and kind, replaced as a whole. nest: ships and containers. rivals: cheapest competitor of each open sell order.
 const sealPart=(k,x)=>Buffer.from(seal('extra/'+k,gzipSync(JSON.stringify(x)).toString('base64')),'base64url'),openPart=(k,b)=>JSON.parse(gunzipSync(Buffer.from(open('extra/'+k,b.toString('base64url')),'base64')))
 const savePart=(q,k,c,kind,x)=>q('insert into ema_extra values($1,$2,$3,$4) on conflict(k,c,kind) do update set value=excluded.value',[k,c,kind,sealPart(k,x)])
 const readPart=async(q,k,c,kind)=>{const r=(await q('select value from ema_extra where k=$1 and c=$2 and kind=$3',[k,c,kind])).rows[0];return r&&openPart(k,r.value)}
 // Written only when something changed.
 const changePart=async(q,k,c,kind,change)=>{const old=await readPart(q,k,c,kind),now=change(old);if(JSON.stringify(old)!==JSON.stringify(now))await savePart(q,k,c,kind,now)}
 // Only the items of the lines just received can change. Without them, every order is linked again.
 async function relink(q,k,c,incoming){
  if(incoming&&!incoming.length)return
  const r=await q('select * from ema_rows where k=$1 and c=$2 and ($3::int[] is null or type=any($3::int[]))',[k,c,incoming&&[...new Set(incoming.map(r=>r.type))]])
  const changed=link(r.rows.map(rowOf)).map(({mode,ref,clients,exec})=>({mode,ref,clients,exec}))
  for(let n=0;n<changed.length;n+=5000)await q(`update ema_rows r set extra=case when x.clients is null then r.extra-'clients'-'exec' else coalesce(r.extra,'{}')||jsonb_build_object('clients',x.clients,'exec',x.exec) end
   from jsonb_to_recordset($3::jsonb) as x(mode text,ref text,clients jsonb,exec jsonb) where r.k=$1 and r.c=$2 and r.mode=x.mode and r.ref=x.ref`,[k,c,JSON.stringify(changed.slice(n,n+5000))])
 }
 // Copy a profile from the previous storage, compare, and leave the source untouched.
 async function importProfile(q,uid){
  const k=keyOf(uid)
  if((await q('select 1 from ema_removed where h=$1',['profile/'+k])).rowCount)return false
  const d=await blobStore.load(uid).catch(e=>{if(e.status===403)return null;throw e})
  if(!d)return false
  const made=await q('insert into ema_profiles(k,doc) values($1,$2) on conflict do nothing',[k,seal(purpose(k),light(d))])
  if(!made.rowCount)return true
  for(const c of chars(d)){
   const rows=[...new Map((c.rows||[]).map(r=>[r.mode+r.ref,r])).values()]
   await insertRows(q,k,c.id,rows,false)
   if(c.fees?.length)await insertFees(q,k,c.id,c.fees)
   if(c.stock?.length)await insertStock(q,k,c.id,c.stock)
   if(c.clients?.length)await saveClients(q,k,c.id,c.clients)
   if(c.moves?.length)await insertMoves(q,k,c.id,c.moves)
   if(c.days?.length)await saveDays(q,k,c.id,c.days)
   for(const [day,r] of c.worth||[])await saveWorth(q,k,c.id,day,r)
   for(const kind of ['nest','rivals'])if(c[kind]?.length)await savePart(q,k,c.id,kind,c[kind])
   const {rows:[got]}=await q('select count(*)::int n,coalesce(sum(total),0)::text t,coalesce(sum(remaining),0)::text r from ema_rows where k=$1 and c=$2',[k,c.id])
   const sum=f=>rows.reduce((v,r)=>v+BigInt(r[f]),0n).toString()
   if(got.n!==rows.length||got.t!==sum('total')||got.r!==sum('left'))throw fail('storage_import')
  }
  return true
 }
 async function locked(q,uid,fresh){
  const k=keyOf(uid),find=()=>q('select doc from ema_profiles where k=$1 for update',[k])
  let r=await find()
  if(!r.rowCount){
   if(!await importProfile(q,uid)){
    requireOk(fresh,403)
    await q('insert into ema_profiles(k,doc) values($1,$2) on conflict do nothing',[k,seal(purpose(k),light(fresh))])
   }
   r=await find()
  }
  return {k,d:open(purpose(k),r.rows[0].doc)}
 }
 async function identity(c){
  const h=identityOf(c)
  return tx(async q=>{
   const r=await q('select uid from ema_identities where h=$1',[h])
   if(r.rowCount)return open('identity/'+h,r.rows[0].uid).uid
   if((await q('select 1 from ema_removed where h=$1',[h])).rowCount)return null
   const uid=await blobStore.identity(c)
   if(!uid||!await importProfile(q,uid))return null
   await q('insert into ema_identities values($1,$2,$3) on conflict do nothing',[h,keyOf(uid),seal('identity/'+h,{uid})])
   return uid
  })
 }
 const store={
  kind:'postgres',identity,
  claim:(c,uid)=>tx(async q=>{
   const h=identityOf(c)
   await q('insert into ema_identities values($1,$2,$3) on conflict do nothing',[h,keyOf(uid),seal('identity/'+h,{uid})])
   return open('identity/'+h,(await q('select uid from ema_identities where h=$1',[h])).rows[0].uid).uid
  }),
  load:uid=>tx(async q=>{
   const k=keyOf(uid),r=await q('select doc from ema_profiles where k=$1',[k])
   return r.rowCount?open(purpose(k),r.rows[0].doc):(await locked(q,uid)).d
  }),
  update:(uid,change,fresh)=>tx(async q=>{
   const {k,d}=await locked(q,uid,fresh),before=d.seen,times=d.signins||0,out=change(d)
   // First sign-in of the day: one more in the daily count, which holds no player reference. Administrators are not counted.
   const visit=d.seen!==before&&!isAdmin(d)
   if(visit&&dayOf(d.seen)!==dayOf(before||0))await q('insert into ema_visits(day,signed) values($1,1) on conflict(day) do update set signed=ema_visits.signed+1',[dayOf(d.seen)])
   // Every sign-in of the day. On the day this count starts, the players already seen count once each.
   if(visit&&(d.signins||0)>times)await q('update ema_visits set signins=greatest(coalesce(signins,signed-$2)+1,signed) where day=$1',[dayOf(d.seen),dayOf(d.seen)!==dayOf(before||0)?1:0])
   if(out!==false)await save(q,k,d)
   // Rows of an unlinked character leave with it.
   for(const table of own)await q('delete from '+table+' where k=$1 and not c=any($2::int[])',[k,chars(d).map(c=>c.id)])
   return {d,out}
  }),
  saveSync:(uid,cid,snap,guard)=>tx(async q=>{
   const {k,d}=await locked(q,uid)
   guard(d)
   const c=chars(d).find(x=>x.id===cid);requireOk(c,403)
   if(outdated(c,snap))return {d}
   const accepted=mergeMeta(c,snap)
   const refs=[...(snap.open||[]),...(snap.closed||[])].map(r=>r.ref)
   const before=refs.length?(await q("select * from ema_rows where k=$1 and c=$2 and mode in('open','closed') and ref=any($3::text[])",[k,cid,refs])).rows.map(rowOf):[]
   const market=carry(before,snap.open||[],accepted.found),closed=carry(before,snap.closed||[],undefined,snap.started),trades=await numbered(q,k,cid,snap.trades||[],snap.people)
   if(accepted.has('orders')&&snap.open){
    const still=snap.open.map(r=>r.ref)
    // An order that left the market stays in the history, even if CCP never gives its outcome.
    await q(`insert into ema_rows select k,c,'closed',ref,date,buy,type,location,total,remaining,price,coalesce(extra,'{}')||jsonb_build_object('state','unknown','gone',$4::bigint)
     from ema_rows where k=$1 and c=$2 and mode='open' and not ref=any($3::text[]) on conflict do nothing`,[k,cid,still,snap.started])
    await q("delete from ema_rows where k=$1 and c=$2 and (mode='open' or mode='closed' and extra->>'state'='unknown' and ref=any($3::text[]))",[k,cid,still])
    await insertRows(q,k,cid,market,true)
   }
   await insertRows(q,k,cid,[...closed,...trades],true)
   await relink(q,k,cid,c.linked===linkVersion?[...market,...closed,...trades]:null)
   c.linked=linkVersion
   if(snap.fees?.length)await insertFees(q,k,cid,snap.fees)
   if(accepted.has('assets')&&snap.stock)await insertStock(q,k,cid,snap.stock)
   if(accepted.has('assets')&&snap.nest)await changePart(q,k,cid,'nest',old=>labelled(snap,old))
   const {moves,days}=readJournal(c,snap,accepted,chars(d).map(x=>x.cid)),listed=(await q("select * from ema_rows where k=$1 and c=$2 and mode='open'",[k,cid])).rows.map(rowOf)
   const stocked=(await q('select * from ema_stock where k=$1 and c=$2',[k,cid])).rows.map(stockOf),m=valuation(c,snap,listed,stocked),held=heldOn(c,snap,listed,stocked),f=offers(c,snap,accepted,listed)
   await insertMoves(q,k,cid,moves)
   await mergeDays(q,k,cid,days)
   if(m||f)await mergeDays(q,k,cid,[[dayOf(snap.started),{...m&&{m},...f&&{f}}]])
   if(held){
    const today=dayOf(snap.started),old=(await q('select value from ema_worth where k=$1 and c=$2 and day=$3',[k,cid,today])).rows[0]
    await saveWorth(q,k,cid,today,joinRecord(old&&openWorth(k,old.value),held))
   }
   await save(q,k,d)
   return {d}
  }),
  addRows:(uid,cid,rows,guard)=>tx(async q=>{
   const {k,d}=await locked(q,uid);guard(d)
   requireOk(chars(d).some(x=>x.id===cid),403)
   const all=[...rows.filter(r=>r.mode!=='trades'),...await numbered(q,k,cid,rows.filter(r=>r.mode==='trades'))]
   const out=await insertRows(q,k,cid,all,false)
   if(out)await relink(q,k,cid,all)
   return {d,out}
  }),
  // CCP ids whose name and corporation are to be read: new transactions and earlier failures.
  unnamed:(uid,cid,trades)=>tx(async q=>{
   const k=keyOf(uid),known=await knownClients(q,k,cid,trades)
   return [...new Set([...pendingOf(await readClients(q,k,cid)),...trades.filter(t=>t.who!=null&&!known.has(t.ref)).map(t=>t.who)])]
  }),
  clients:uid=>tx(async q=>{const k=keyOf(uid);return Object.fromEntries((await q('select c,value from ema_clients where k=$1',[k])).rows.map(r=>[r.c,open('clients/'+k,r.value).list]))}),
  page:(uid,d,from,limit)=>tx(async q=>{
   const at=from?String(from).split('|'):[-1,'','']
   requireOk(at.length===3&&Number.isSafeInteger(Number(at[0])))
   const r=await q('select * from ema_rows where k=$1 and (c,mode,ref)>($2,$3,$4) order by c,mode,ref limit $5',[keyOf(uid),Number(at[0]),at[1],at[2],limit])
   const last=r.rows.at(-1)
   // Keyset pages stay valid while another device synchronises.
   return {rows:r.rows.map(rowOf),
    next:r.rowCount===limit?[last.c,last.mode,last.ref].join('|'):null,version:''}
  }),
  extras:(uid,d,from,limit)=>tx(async q=>{
   const at=from?String(from).split('|'):[-1,'']
   requireOk(at.length===2&&Number.isSafeInteger(Number(at[0])))
   const k=keyOf(uid),fees=await q('select * from ema_fees where k=$1 and (c,ref)>($2,$3) order by c,ref limit $4',[k,Number(at[0]),at[1],limit]),last=fees.rows.at(-1)
   const stock=from?{rows:[]}:await q('select * from ema_stock where k=$1',[k])
   return {fees:fees.rows.map(f=>({character:f.c,...feeOf(f)})),next:fees.rowCount===limit?last.c+'|'+last.ref:null,stock:stock.rows.map(s=>[s.c,...stockOf(s)]),...(!from&&{rivals:(await q("select c,value from ema_extra where k=$1 and kind='rivals'",[k])).rows.flatMap(x=>openPart(k,x.value).map(y=>[x.c,...y]))})}
  }),
  // Ships and containers of some characters, with their contents: [character, holders, lines], see nest() in esi.js.
  nests:(uid,ids)=>tx(async q=>{const k=keyOf(uid);return (await q("select c,value from ema_extra where k=$1 and kind='nest' and c=any($2::int[]) order by c",[k,ids])).rows.map(x=>[x.c,...openPart(k,x.value)])}),
  // Open sell orders with the time of their last comparison, and the cheapest competitors just read: {character: {order: [price, time]}}.
  selling:uid=>tx(async q=>{
   const k=keyOf(uid),at=new Map((await q("select c,value from ema_extra where k=$1 and kind='rivals'",[k])).rows.flatMap(x=>openPart(k,x.value).map(y=>[x.c+'/'+y[0],y[2]])))
   return (await q("select * from ema_rows where k=$1 and mode='open' and not buy",[k])).rows.map(rowOf).map(r=>({...r,compared:at.get(r.character+'/'+r.ref)||0}))
  }),
  // Numbers of the open orders of the whole profile, both sides.
  standing:uid=>tx(async q=>(await q("select ref from ema_rows where k=$1 and mode='open'",[keyOf(uid)])).rows.map(r=>r.ref)),
  // What the open orders are about: [type, place, buy].
  offers:uid=>tx(async q=>(await q("select * from ema_rows where k=$1 and mode='open'",[keyOf(uid)])).rows.map(rowOf).map(r=>[r.type,r.location,r.buy])),
  saveRivals:(uid,found,guard)=>tx(async q=>{
   const {k,d}=await locked(q,uid);guard(d)
   for(const c of chars(d))if(found[c.id]){
    const open=(await q("select ref from ema_rows where k=$1 and c=$2 and mode='open' and not buy order by ref",[k,c.id])).rows.map(r=>r.ref)
    await changePart(q,k,c.id,'rivals',old=>compared(old,open,found[c.id]))
   }
  }),
  ledger:(uid,d,from,limit)=>tx(async q=>{
   const at=from?String(from).split('|'):[-1,'']
   requireOk(at.length===2&&Number.isSafeInteger(Number(at[0])))
   const k=keyOf(uid),r=await q('select c,ref,date,kind,amount from ema_moves where k=$1 and (c,ref)>($2,$3) order by c,ref limit $4',[k,Number(at[0]),at[1],limit]),last=r.rows.at(-1)
   const days=from?[]:(await q('select c,day::text,value from ema_days where k=$1 order by c,day',[k])).rows
   return {moves:r.rows.map(m=>[m.c,m.date,m.kind,m.amount]),next:r.rowCount===limit?last.c+'|'+last.ref:null,days:days.map(x=>[x.c,x.day,openDay(k,x.value)])}
  }),
  // Quantities and market prices of each day, see valuation.js.
  worth:(uid,ids,from)=>tx(async q=>{
   const k=keyOf(uid)
   return (await q('select day::text,c,value from ema_worth where k=$1 and c=any($2::int[]) and ($3::text=$4 or day::text>=$3) order by day,c',[k,ids,from,''])).rows.map(x=>[x.day,x.c,openWorth(k,x.value)])
  }),
  // change(record) writes prices into it, and answers false when there was nothing to write.
  fillWorth:(uid,days,change,guard)=>tx(async q=>{
   const {k,d}=await locked(q,uid);guard(d)
   for(const x of (await q('select day::text,c,value from ema_worth where k=$1 and day=any($2::date[])',[k,days])).rows){const r=openWorth(k,x.value);if(change(r))await saveWorth(q,k,x.c,x.day,r)}
  }),
  async forget(uid,c){
   // The previous copy goes first: a failure keeps the link and can be repeated.
   await blobStore.forget(uid,c)
   const h=identityOf(c)
   await tx(async q=>{
    await q('delete from ema_identities where h=$1 and k=$2',[h,keyOf(uid)])
    await q('insert into ema_removed values($1) on conflict do nothing',[h])
   })
  },
  async remove(uid,people){
   await blobStore.remove(uid,people)
   const k=keyOf(uid)
   await tx(async q=>{
    await q('insert into ema_removed values($1) on conflict do nothing',['profile/'+k])
    await q('delete from ema_identities where k=$1',[k])
    await q('delete from ema_profiles where k=$1',[k])
   })
  },
  async *profiles(){
   const {rows}=await tx(q=>q('select distinct on(k) h,uid from ema_identities order by k,h'))
   for(const r of rows){let uid;try{uid=open('identity/'+r.h,r.uid).uid}catch{continue}yield uid}
  },
  async erase(uid,account,guard){
   // The previous copy goes first: a failure can be repeated.
   await blobStore.eraseCopy(uid,(await store.load(uid)).accounts.find(a=>a.id===account)?.characters.map(c=>c.cid)||[])
   return tx(async q=>{
    const {k,d}=await locked(q,uid);guard(d)
    const a=d.accounts.find(a=>a.id===account);requireOk(a,403)
    const ids=forgetCharacters(a.characters)
    for(const table of own)await q('delete from '+table+' where k=$1 and c=any($2::int[])',[k,ids])
    await save(q,k,d)
    return {d}
   })
  },
  // ref designates one profile for resetHistory. It never leaves the server unsealed.
  players:cursor=>tx(async q=>{
   const r=await q('select k,doc,(select count(*)::int from ema_rows r where r.k=p.k and mode=any($2)) lines from ema_profiles p where k>$1 order by k limit 50',[String(cursor||''),past])
   const items=[];let unreadable=0
   for(const x of r.rows)try{items.push({ref:x.k,d:open(purpose(x.k),x.doc),lines:x.lines})}catch{unreadable++}
   return {items,unreadable,next:r.rowCount===50?r.rows.at(-1).k:null}
  }),
  resetHistory:k=>tx(async q=>{
   const r=await q('select doc from ema_profiles where k=$1 for update',[k])
   requireOk(r.rowCount)
   const d=open(purpose(k),r.rows[0].doc)
   forgetHistory(d)
   await q('delete from ema_rows where k=$1 and mode=any($2)',[k,past])
   await q('delete from ema_fees where k=$1',[k])
   for(const table of ['ema_clients','ema_moves','ema_days','ema_worth'])await q('delete from '+table+' where k=$1',[k])
   await q("update ema_rows set extra=extra-'clients'-'exec' where k=$1 and extra ? 'clients'",[k])
   await save(q,k,d)
  }),
  stats:()=>tx(async q=>{
   const one=async s=>(await q(s)).rows[0]
   return {...await one('select count(*)::int players from ema_profiles'),...await one('select count(*)::int characters from ema_identities'),...await one('select count(*)::int lines from ema_rows'),
    ...await one('select pg_database_size(current_database())::float8 bytes'),events:(await q('select day::text,code,n from ema_events where day>current_date-14 order by day desc,n desc limit 100')).rows}
  }),
  // Figures of the day for the administrator, players only. Kept for 400 days.
  measure:()=>tx(async q=>{
   const now=Date.now(),today=dayOf(now),n={registered:0,active:0,accounts:0,characters:0,signed:0}
   for(let from='';;){
    const {rows}=await q('select k,doc from ema_profiles where k>$1 order by k limit 200',[from])
    for(const x of rows){
     let d;try{d=open(purpose(x.k),x.doc)}catch{n.registered++;continue}
     if(isAdmin(d))continue
     n.registered++
     n.accounts+=d.accounts.length;n.characters+=chars(d).length
     if(d.seen>now-30*86400000)n.active++
     if(d.seen&&dayOf(d.seen)===today)n.signed++
    }
    if(rows.length<200)break
    from=rows.at(-1).k
   }
   // The sign-ins made before the first measure of the day are not lost, and a removed profile does not lower the count.
   await q(`insert into ema_visits(day,registered,active,accounts,characters,signed,signins,measured) values($1,$2,$3,$4,$5,$6,$6,$7) on conflict(day) do update
    set registered=excluded.registered,active=excluded.active,accounts=excluded.accounts,characters=excluded.characters,signed=greatest(ema_visits.signed,excluded.signed),signins=greatest(ema_visits.signins,ema_visits.signed,excluded.signed),measured=excluded.measured`,[today,n.registered,n.active,n.accounts,n.characters,n.signed,new Date(now).toISOString()])
   await q('delete from ema_visits where day<$1::date-400',[today])
  }),
  usage:()=>tx(async q=>{
   const today=dayOf(Date.now())
   const {since,measured}=(await q('select min(day)::text since,max(measured) measured from ema_visits')).rows[0]
   const days=(await q('select day::text,registered,active,accounts,characters,signed,signins from ema_visits where day>$1::date-92 and day<=$1::date order by day',[today])).rows
   // Days measured before batch 28 counted the administrators too. They are taken out when read, nothing is rewritten. A character is there from its first recorded day,
   // and an administrator is supposed to sign in every day. The total of sign-ins cannot be split: "mixed" says so.
   const old=(await q('select day::text,registered,active,accounts,characters,signed,signins from ema_usage where day<$2::date and day>$1::date-92 order by day',[today,since||today])).rows
   if(!old.length)return {since,measured:measured&&measured.getTime(),days}
   const masters=[]
   for(let from='';;){
    const {rows}=await q('select k,doc from ema_profiles where k>$1 order by k limit 200',[from])
    for(const x of rows){
     let d;try{d=open(purpose(x.k),x.doc)}catch{continue}
     if(!isAdmin(d))continue
     const first=new Map((await q('select c,min(day)::text as day from ema_days where k=$1 group by c',[x.k])).rows.map(r=>[r.c,r.day])),start=[...first.values()].sort()[0]
     masters.push(d.accounts.map(a=>a.characters.map(c=>{const day=first.get(c.id);return !day||day===start?'':day})))
    }
    if(rows.length<200)break
    from=rows.at(-1).k
   }
   const less=(v,n)=>v==null?v:Math.max(0,v-n),sum=of=>masters.reduce((n,m)=>n+of(m),0)
   return {since:old[0].day,measured:measured&&measured.getTime(),mixed:since,days:[...old.map(o=>{
    const here=c=>c<=o.day,accounts=sum(m=>m.filter(a=>a.some(here)).length),characters=sum(m=>m.flat().filter(here).length)
    return {...o,registered:less(o.registered,masters.length),active:less(o.active,masters.length),accounts:less(o.accounts,accounts),characters:less(o.characters,characters),signed:less(o.signed,masters.length)}
   }),...days]}
  }),
  // Use of the screens and functions by the players, administrators left out. The daily totals hold no player reference; the profile keeps, encrypted, the last day of use of each one.
  use:(uid,items,guard)=>tx(async q=>{
   const {k,d}=await locked(q,uid);guard(d)
   if(isAdmin(d))return
   const today=Math.floor(Date.now()/86400000),sums=new Map();let changed=false
   d.used??={}
   for(const [name,phone,n] of items){const last=d.used[name]??=[0,0],slot=phone?1:0;if(last[slot]!==today){last[slot]=today;changed=true}const key=name+'|'+phone;sums.set(key,(sums.get(key)||0)+n)}
   if(changed)await save(q,k,d)
   // Always in the same order, so that two players never wait for each other.
   const list=[...sums].sort().map(([key,n])=>({name:key.split('|')[0],phone:key.endsWith('true'),n}))
   await q(`insert into ema_functions select $1,x.name,x.phone,false,x.n from jsonb_to_recordset($2::jsonb) as x(name text,phone boolean,n int)
    on conflict(day,name,phone,own) do update set n=ema_functions.n+excluded.n`,[dayOf(Date.now()),JSON.stringify(list)])
  }),
  // For the administrator: the last 7, 30 and 90 days, today included. The lines "own" of the administrators, written before batch 23, are left out.
  functions:()=>tx(async q=>{
   const today=dayOf(Date.now()),last=Math.floor(Date.now()/86400000),spans={}
   await q('delete from ema_functions where day<$1::date-400',[today])
   for(const n of [7,30,90]){
    spans[n]={active:0,list:{}}
    for(const r of (await q(`select name,coalesce(sum(n) filter(where not phone and day>$1::date-$2::int),0)::float8 computer,coalesce(sum(n) filter(where phone and day>$1::date-$2::int),0)::float8 phone,
     coalesce(sum(n) filter(where day<=$1::date-$2::int),0)::float8 before from ema_functions where not own and day>$1::date-2*$2::int and day<=$1::date group by name`,[today,n])).rows)spans[n].list[r.name]={players:0,computer:r.computer,phone:r.phone,before:r.before}
   }
   for(let from='';;){
    const {rows}=await q('select k,doc from ema_profiles where k>$1 order by k limit 200',[from])
    for(const x of rows){
     let d;try{d=open(purpose(x.k),x.doc)}catch{continue}
     if(isAdmin(d))continue
     const used=Object.entries(d.used||{}).map(([name,days])=>[name,Math.max(...days)]),seen=Math.max(Math.floor((d.seen||0)/86400000),...used.map(u=>u[1]))
     for(const n in spans){
      if(seen>last-n)spans[n].active++
      for(const [name,at] of used)if(at>last-n&&spans[n].list[name])spans[n].list[name].players++
     }
    }
    if(rows.length<200)break
    from=rows.at(-1).k
   }
   return {since:(await q('select min(day)::text since from ema_functions where not own')).rows[0].since,today,spans}
  }),
  event:code=>tx(q=>q('insert into ema_events(code) values($1) on conflict(day,code) do update set n=ema_events.n+1',[String(code).slice(0,60)])).catch(()=>{}),
  // Copies every profile of the previous storage. Safe to repeat.
  async migrate(){
   let copied=0,unreadable=0
   for await(const uid of blobStore.profiles(()=>unreadable++)){
    const d=await blobStore.load(uid)
    await store.load(uid).catch(e=>{if(e.status!==403)throw e})
    for(const c of chars(d))if(c.owner)await identity(c)
    copied++
   }
   return {copied,unreadable}
  },
  async reseal(){
   let changed=0
   const all=await tx(q=>q('select k from ema_profiles'))
   for(const {k} of all.rows)await tx(async q=>{
    const r=await q('select doc from ema_profiles where k=$1 for update',[k])
    if(r.rowCount){await save(q,k,open(purpose(k),r.rows[0].doc));changed++}
    for(const x of (await q('select c,value from ema_clients where k=$1 for update',[k])).rows)await saveClients(q,k,x.c,open('clients/'+k,x.value).list)
    const days=(await q('select c,day::text,value from ema_days where k=$1 for update',[k])).rows
    for(const c of new Set(days.map(x=>x.c)))await saveDays(q,k,c,days.filter(x=>x.c===c).map(x=>[x.day,openDay(k,x.value)]))
    for(const x of (await q('select c,day::text,value from ema_worth where k=$1 for update',[k])).rows)await saveWorth(q,k,x.c,x.day,openWorth(k,x.value))
    for(const x of (await q('select c,kind,value from ema_extra where k=$1 for update',[k])).rows)await savePart(q,k,x.c,x.kind,openPart(k,x.value))
    const notes=(await q('select k,c,ref,note from ema_fees where k=$1 and note is not null',[k])).rows.map(f=>({c:f.c,ref:f.ref,note:sealNote(k,openNote(k,f.note).note)})).filter(f=>f.note)
    for(let n=0;n<notes.length;n+=5000)await q('update ema_fees f set note=x.note from jsonb_to_recordset($2::jsonb) as x(c int,ref text,note text) where f.k=$1 and f.c=x.c and f.ref=x.ref',[k,JSON.stringify(notes.slice(n,n+5000))])
   })
   await tx(async q=>{for(const r of (await q('select h,uid from ema_identities for update')).rows){await q('update ema_identities set uid=$2 where h=$1',[r.h,seal('identity/'+r.h,open('identity/'+r.h,r.uid))]);changed++}})
   await tx(async q=>{for(const r of (await q('select name,value from ema_settings for update')).rows)await q('update ema_settings set value=$2 where name=$1',[r.name,seal('setting/'+r.name,open('setting/'+r.name,r.value))])})
   await store.feedback.reseal()
   return {changed}
  },
  feedback:feedback(tx,keyOf),
  // Site settings and the report of the last automatic import. Null when never saved.
  setting:name=>tx(async q=>{const r=await q('select value from ema_settings where name=$1',[name]);return r.rowCount?open('setting/'+name,r.rows[0].value).value:null}),
  saveSetting:(name,value)=>tx(q=>q('insert into ema_settings values($1,$2) on conflict(name) do update set value=excluded.value',[name,seal('setting/'+name,{value})])),
  // Same file format as the Blob store, so one tool checks and restores both.
  // Steps: profiles (p), character links (i), feedback (f), then files never copied here (b).
  async backup(cursor){
   const [,step,at]=/^([pifb]):([A-Za-z0-9_-]*)$/.exec(cursor||'p:')||[];requireOk(step)
   if(step==='p')return tx(async q=>{
    const items=[];let last=at,size=0,unreadable=0
    while(size<1500000&&items.length<50){
     const r=await q('select k,doc from ema_profiles where k>$1 order by k limit 1',[last])
     if(!r.rowCount)return {items,unreadable,next:'i:'}
     const k=r.rows[0].k;let d
     // One damaged profile never blocks the others, but it is reported.
     try{d=open(purpose(k),r.rows[0].doc)}catch{unreadable++;last=k;continue}
     const lines=await q('select * from ema_rows where k=$1 order by c,mode,ref',[k]),fees=await q('select * from ema_fees where k=$1',[k]),stock=await q('select * from ema_stock where k=$1',[k]),clients=await q('select c,value from ema_clients where k=$1',[k]),moves=await q('select * from ema_moves where k=$1',[k]),days=await q('select c,day::text,value from ema_days where k=$1 order by day',[k]),worth=await q('select c,day::text,value from ema_worth where k=$1 order by day',[k]),parts=await q('select c,kind,value from ema_extra where k=$1',[k])
     for(const c of chars(d)){
      c.rows=lines.rows.filter(x=>x.c===c.id).map(rowOf)
      c.fees=fees.rows.filter(f=>f.c===c.id).map(feeOf)
      const own=clients.rows.find(x=>x.c===c.id);if(own)c.clients=open('clients/'+k,own.value).list
      c.stock=stock.rows.filter(x=>x.c===c.id).map(stockOf)
      c.moves=moves.rows.filter(x=>x.c===c.id).map(({ref,date,kind,amount})=>({ref,date,kind,amount}))
      c.days=days.rows.filter(x=>x.c===c.id).map(x=>[x.day,openDay(k,x.value)])
      c.worth=worth.rows.filter(x=>x.c===c.id).map(x=>[x.day,openWorth(k,x.value)])
      for(const x of parts.rows)if(x.c===c.id)c[x.kind]=openPart(k,x.value)
     }
     const path='v2/'+k+'.bin',value=seal(path,pack(d))
     if(items.length&&size+value.length>2500000)break
     items.push([path,value]);size+=value.length;last=k
    }
    return {items,unreadable,next:'p:'+last}
   })
   if(step==='i')return tx(async q=>{
    const r=await q('select h,uid from ema_identities where h>$1 order by h limit 2000',[at])
    return {items:r.rows.map(x=>['identity/'+x.h,x.uid]),next:r.rowCount===2000?'i:'+r.rows.at(-1).h:'f:'}
   })
   if(step==='f'){requireOk(/^\d*$/.test(at));const {items,last}=await tx(q=>store.feedback.backup(q,at||0));return {items,next:last?'f:'+last:'b:'}}
   const known=new Set(await tx(async q=>[...(await q('select k from ema_profiles')).rows.map(x=>'v2/'+x.k+'.bin'),
    ...(await q('select h from ema_identities')).rows.map(x=>'identity/'+x.h),
    ...(await q('select h from ema_removed')).rows.map(x=>x.h.startsWith('profile/')?'v2/'+x.h.slice(8)+'.bin':'identity/'+x.h)]))
   const part=await backupPage(at,p=>known.has(p.startsWith('profiles/')?'v2/'+keyOf(p.slice(9))+'.bin':p))
   return {items:part.items,next:part.next?'b:'+part.next:null}
  },
  close:()=>pool.end()
 }
 return store
}
