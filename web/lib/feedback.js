import {open,seal,hash,requireOk,fail as failure} from './util.js'
// Answers to the player, not errors of the site: never counted among its errors.
const fail=reason=>Object.assign(failure(reason),{quiet:true})
// Feedback: topics visible to every signed-in player, answered by the administrators. PostgreSQL only.
// The page gets a chosen pseudonym, never a character name nor a number that designates the author.
export const kinds=['idea','problem','question'],perDay=5
export const languages=['fr','en','ru','zh-CN','pt','it','de','es','is','nl','ko','ja','pl']
export const feedbackSchema=`
create table if not exists ema_pens(k text primary key references ema_profiles on delete cascade,h text not null unique,value text not null);
create table if not exists ema_topics(id bigserial primary key,k text not null references ema_profiles on delete cascade,admin boolean not null,kind text not null,at timestamptz not null default now(),last timestamptz not null default now(),value text not null);
create index if not exists ema_topics_last on ema_topics(last desc,id desc);
create table if not exists ema_posts(id bigserial primary key,topic bigint not null references ema_topics on delete cascade,k text not null references ema_profiles on delete cascade,admin boolean not null,at timestamptz not null default now(),value text not null);
create index if not exists ema_posts_topic on ema_posts(topic,id);
create table if not exists ema_votes(k text not null references ema_profiles on delete cascade,topic bigint references ema_topics on delete cascade,post bigint references ema_posts on delete cascade,up boolean not null,check(num_nonnulls(topic,post)=1));
create unique index if not exists ema_votes_topic on ema_votes(topic,k) where topic is not null;
create unique index if not exists ema_votes_post on ema_votes(post,k) where post is not null;
create index if not exists ema_votes_k on ema_votes(k);
`
const sealed=text=>seal('feedback',{text}),plain=value=>open('feedback',value).text
// Free text: line breaks are the only control characters kept, and marks that turn or hide text are removed.
export function clean(x,least,most,lines){
 requireOk(typeof x==='string'&&x.length<=most*2)
 const text=x.normalize('NFC').replace(/\r\n?/g,'\n').replace(lines?/[^\P{C}\n]/gu:/\p{C}|\s+/gu,m=>!lines&&/\s/.test(m)?' ':'').replace(/\n{3,}/g,'\n\n').trim()
 requireOk([...text].length>=least&&[...text].length<=most)
 return text
}
// A message of the administrator in several languages: [{code,title,text}], the first one is the original. An answer has no title. A word can hold in one Chinese character.
// The original is also kept as an ordinary message, which any version of the site can read.
function several(list,titled){
 requireOk(Array.isArray(list)&&list.length>0&&list.length<=languages.length&&new Set(list.map(v=>v?.code)).size===list.length)
 const versions={};for(const v of list){requireOk(languages.includes(v?.code));versions[v.code]={...(titled?{title:clean(v.title,1,100)}:{}),text:clean(v.text,1,2000,true)}}
 return {...versions[list[0].code],versions}
}
// The version of the reader, else English, else the original. "original" only when it is another text.
function inLanguage({versions,...original},lang){
 const own=versions&&(versions[lang]||versions.en)||original
 return own.text===original.text&&own.title===original.title?original:{...own,original}
}
// Two pseudonyms that look the same are the same: case, accents and signs do not count. Names of the site and of CCP are refused.
const keyOfPen=pen=>pen.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
export function penOf(x){
 const pen=clean(x,3,20),key=keyOfPen(pen),words=pen.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').split(/[^\p{L}\p{N}]+/u)
 if(!/^[\p{L}\p{M}\p{N} _.'’-]+$/u.test(pen)||key.length<3||/admin|moderat|emacloud|dartofrez|dartzeta/.test(key)||words.some(w=>['ema','ccp','gm','dev'].includes(w))||['ema','ccp'].includes(key))throw fail('pen_refused')
 return pen
}
export const feedback=(tx,keyOf)=>{
 async function pen(q,k,wanted){
  const r=await q('select value from ema_pens where k=$1',[k]),mine=r.rowCount?plain(r.rows[0].value):null
  if(wanted==null)return mine
  const name=penOf(wanted),h=hash('pen/'+keyOfPen(name))
  if((await q('select 1 from ema_pens where h=$1 and k<>$2',[h,k])).rowCount)throw fail('pen_taken')
  await q('insert into ema_pens values($1,$2,$3) on conflict(k) do update set h=excluded.h,value=excluded.value',[k,h,sealed(name)])
  return name
 }
 const count=async(q,k,admin,since)=>(await q(admin?`select (select count(*) from ema_topics where at>$2 and k<>$1)::int+(select count(*) from ema_posts where at>$2 and k<>$1 and not admin)::int n`
  :'select count(*)::int n from ema_posts p join ema_topics t on t.id=p.topic where t.k=$1 and p.admin and p.k<>$1 and p.at>$2',[k,new Date(since||0).toISOString()])).rows[0].n
 return {
  // Messages not read yet: answers for a player, everything new for an administrator.
  news:(uid,admin,since)=>tx(q=>count(q,keyOf(uid),admin,since)),
  list:(uid,from,perPage,lang)=>tx(async q=>{
   const k=keyOf(uid),rows=(await q('select t.*,p.value pen from ema_topics t left join ema_pens p on p.k=t.k order by t.last desc,t.id desc limit $1 offset $2',[perPage+1,from])).rows,topics=rows.slice(0,perPage)
   const posts=(await q('select o.*,p.value pen from ema_posts o left join ema_pens p on p.k=o.k where topic=any($1::bigint[]) order by o.id',[topics.map(t=>t.id)])).rows
   // Thumbs: totals and the reader's own choice. Who voted never leaves the database.
   const votes=new Map((await q('select topic,post,(count(*) filter(where up))::int up,(count(*) filter(where not up))::int down,bool_or(up) filter(where k=$1) mine from ema_votes where topic=any($2::bigint[]) or post=any($3::bigint[]) group by topic,post',[k,topics.map(t=>t.id),posts.map(o=>o.id)])).rows.map(v=>[v.topic?'t'+v.topic:'p'+v.post,[v.up,v.down,v.mine]]))
   const show=(x,kind)=>({id:Number(x.id),admin:x.admin,name:x.admin||!x.pen?null:plain(x.pen),mine:x.k===k,at:x.at.getTime(),votes:votes.get(kind+x.id)||[0,0,null]})
   // The clock of the database, which also dates the messages.
   return {read:(await q('select now() at')).rows[0].at.getTime(),name:await pen(q,k),next:rows.length>perPage?from+perPage:null,topics:topics.map(t=>({...show(t,'t'),kind:t.kind,...inLanguage(open('feedback',t.value),lang),posts:posts.filter(o=>o.topic===t.id).map(o=>({...show(o,'p'),...inLanguage(open('feedback',o.value),lang)}))}))}
  }),
  // A new topic, or an answer in a topic: its author and the administrators only.
  write:(uid,admin,p)=>tx(async q=>{
   const k=keyOf(uid);await q('select pg_advisory_xact_lock(hashtext($1))',[k])
   // Several languages: the administrator only.
   requireOk(p.versions==null||admin)
   const value=p.versions!=null?several(p.versions,p.topic==null):{...(p.topic==null?{title:clean(p.title,3,100)}:{}),text:clean(p.text,3,2000,true)}
   if(!admin){
    if(await pen(q,k,p.name)==null)throw fail('pen_refused')
    const n=(await q("select (select count(*) from ema_topics where k=$1 and at>now()-interval '1 day')::int+(select count(*) from ema_posts where k=$1 and at>now()-interval '1 day')::int n",[k])).rows[0].n
    if(n>=perDay)throw fail('feedback_limit')
   }
   if(p.topic==null){
    requireOk(kinds.includes(p.kind))
    await q('insert into ema_topics(k,admin,kind,value) values($1,$2,$3,$4)',[k,admin,p.kind,seal('feedback',value)])
   }else{
    requireOk(Number.isSafeInteger(p.topic))
    const t=await q('select k from ema_topics where id=$1 for update',[p.topic]);if(!t.rowCount)throw fail('feedback_gone')
    requireOk(admin||t.rows[0].k===k)
    await q('insert into ema_posts(topic,k,admin,value) values($1,$2,$3,$4)',[p.topic,k,admin,seal('feedback',value)])
    await q('update ema_topics set last=now() where id=$1',[p.topic])
   }
  }),
  // Deleted for good: any message for an administrator, their own ones for a player.
  remove:(uid,admin,p)=>tx(async q=>{
   requireOk(Number.isSafeInteger(p.id)&&typeof p.answer==='boolean')
   const r=await q(`delete from ${p.answer?'ema_posts':'ema_topics'} where id=$1 and ($2 or k=$3)`,[p.id,admin,keyOf(uid)])
   if(!r.rowCount)throw fail('feedback_gone')
  }),
  // One thumb per player and message, up, down or none (null). Never on one's own message.
  vote:(uid,p)=>tx(async q=>{
   requireOk(Number.isSafeInteger(p.id)&&typeof p.answer==='boolean'&&(p.up===null||typeof p.up==='boolean'))
   const k=keyOf(uid),kind=p.answer?'post':'topic',m=await q(`select k from ema_${kind}s where id=$1 for key share`,[p.id]);if(!m.rowCount)throw fail('feedback_gone')
   requireOk(m.rows[0].k!==k)
   if(p.up===null)await q(`delete from ema_votes where ${kind}=$1 and k=$2`,[p.id,k])
   else await q(`insert into ema_votes(${kind},k,up) values($1,$2,$3) on conflict(${kind},k) where ${kind} is not null do update set up=excluded.up`,[p.id,k,p.up])
  }),
  rename:(uid,name)=>tx(q=>pen(q,keyOf(uid),name)),
  // Key replacement, then one page of the backup: table, line, sealed value.
  reseal:()=>tx(async q=>{for(const [table,key] of [['ema_pens','k'],['ema_topics','id'],['ema_posts','id']])for(const r of (await q(`select ${key} id,value from ${table} for update`)).rows)await q(`update ${table} set value=$2 where ${key}=$1`,[r.id,seal('feedback',open('feedback',r.value))])}),
  backup:async(q,from)=>{
   const pens=from?[]:(await q('select * from ema_pens')).rows.map(x=>['pen',x.k,x]),topics=from?[]:(await q('select * from ema_topics')).rows.map(x=>['topic',x.id,x]),posts=(await q('select * from ema_posts where id>$1 order by id limit 500',[from])).rows
   const votes=from?[]:(await q('select * from ema_votes')).rows,all='feedback/votes'
   return {items:[...(votes.length?[[all,seal(all,{value:votes})]]:[]),...[...pens,...topics,...posts.map(x=>['post',x.id,x])].map(([kind,id,x])=>{const path='feedback/'+kind+'/'+id;return [path,seal(path,{...x,value:open('feedback',x.value)})]})],last:posts.length===500?posts.at(-1).id:null}
  }
 }
}
