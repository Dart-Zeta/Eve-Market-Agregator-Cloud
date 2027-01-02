// Administration. Names and visits of each account, but no order, price, balance or token of a player. The screens on trial (trials.js) show the administrator's own.
const $=id=>document.getElementById(id)
let lang=Object.hasOwn(labels,sessionStorage.lang)?sessionStorage.lang:'fr'
const t=k=>texts[lang][k]||k
const node=(parent,tag,value)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e}
async function api(action,params={}){
 const r=await fetch('/api/ema?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params)})
 const d=await r.json().catch(()=>({}))
 if(r.ok&&!d.error)return d
 throw Error(r.status===403?'Accès réservé à l’administrateur.':'Connexion impossible',{cause:d.error||r.status})
}
async function run(fn){
 document.querySelector('section').inert=true;clearTimeout(fading)
 $('status').className='';$('status').textContent=t('En cours…')
 try{$('status').textContent=await fn()||''}
 catch(e){$('status').className='error';$('status').textContent=t(e.message)+(e.cause?' ['+e.cause+']':'')}
 document.querySelector('section').inert=false
 if(!$('status').className)fading=setTimeout(()=>{$('status').textContent=''},8000)
}
let fading
$('statusClose').onclick=()=>{$('status').textContent='';$('status').className=''}
function confirmReset(text){
 const box=$('dialog')
 $('dialogText').textContent=text;$('dialogCancel').hidden=false;$('dialogOk').className='danger';$('dialogCancel').textContent=t('Annuler');$('dialogOk').textContent=t('Réinitialiser l’historique')
 box.returnValue='';box.showModal();$('dialogCancel').focus()
 return new Promise(done=>{box.onclose=()=>done(box.returnValue==='ok')})
}
// An explanation, with one button to close it.
function tell(text){$('dialogText').textContent=text;$('dialogCancel').hidden=true;$('dialogOk').className='';$('dialogOk').textContent=t('Fermer');$('dialog').onclose=null;$('dialog').showModal()}
const day=v=>v?new Date(v).toLocaleString(localeOf(lang),{timeZone:'UTC',dateStyle:'short',timeStyle:'short'})+' EVE Time':'—'
// everyone: with the administrators, for the report of the daily import.
async function readPlayers(everyone=false){
 const all=[];let cursor=null,unreadable=0
 do{const part=await api('admin-players',{cursor,everyone});all.push(...part.players);unreadable+=part.unreadable;cursor=part.next}while(cursor)
 return {all,unreadable}
}
// Lines left open, kept when the list is read again.
const opened=new Set()
// Public corporation of each character, by CCP id. Null: CCP gave no answer.
const corporations=new Map()
let players=null,order={by:3,way:-1},reading=0
const title=p=>p.accounts.map(a=>a.label).join(' · ')||'—',peopleOf=p=>p.accounts.flatMap(a=>a.characters)
// Corporations of a player, the one with most characters first.
function firms(p){
 const n=new Map();for(const c of peopleOf(p)){const x=corporations.get(c.cid);if(x)n.set(x,(n.get(x)||0)+1)}
 return [...n].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],lang)).map(([x])=>x)
}
// New players: signed in for the first time since the administrator last opened this list. The server keeps that date, for the computer and the phone.
// The tab remembers it for half an hour after the list is left, so that a reload keeps the marks.
let newFrom=null,newFirst=false
const isNew=p=>newFrom!=null&&p.joined>newFrom
addEventListener('pagehide',()=>{if(newFrom!=null&&!$('playersView').hidden)sessionStorage.newFrom=newFrom+':'+Date.now()})
async function showPlayers(){
 // Written before the list is read: who signs in meanwhile is shown now and at the next opening, never missed.
 const [from,left]=(sessionStorage.newFrom||'').split(':').map(Number),keep=newFrom??(left>Date.now()-1800000?from:null)
 newFrom=(await api('admin-look',{keep})).from;sessionStorage.newFrom=newFrom+':'+Date.now()
 players=await readPlayers();drawPlayers()
 readCorporations(++reading)
}
// The list does not wait for CCP, and stays usable without its answer.
async function readCorporations(turn){
 const ids=[...new Set(players.all.flatMap(p=>peopleOf(p).map(c=>c.cid)))].filter(x=>!corporations.get(x))
 for(let n=0;n<ids.length;n+=500){
  const part=ids.slice(n,n+500);let got={}
  try{got=(await api('admin-corporations',{ids:part})).corporations}catch{}
  for(const x of part)corporations.set(x,got[x]||null)
  if(turn!==reading)return
 }
 if(ids.length)drawPlayers()
}
function drawPlayers(){
 const {all,unreadable}=players,number=v=>v.toLocaleString(localeOf(lang)),imported=p=>Math.max(0,...peopleOf(p).map(c=>c.synced||0))*1000
 // What each column is sorted on. Nothing known: last, both ways.
 const keys=[p=>title(p),p=>firms(p).join(' · ')||null,p=>peopleOf(p).length,p=>p.seen||null,p=>p.signins,p=>p.sessions,p=>p.lines,p=>imported(p)||null],key=keys[order.by]
 const fresh=all.filter(isNew).length;if(!fresh)newFirst=false
 all.sort((a,b)=>{if(newFirst&&isNew(a)!==isNew(b))return isNew(a)?-1:1;const x=key(a),y=key(b);return (x==null)-(y==null)||(x==null?0:order.way*(typeof x==='string'?x.localeCompare(y,lang,{sensitivity:'base',numeric:true}):x-y))||title(a).localeCompare(title(b),lang)})
 $('playersCount').textContent=t('Joueurs')+' : '+number(all.length)+' · '+t('Personnages')+' : '+number(all.reduce((n,p)=>n+p.accounts.reduce((m,a)=>m+a.characters.length,0),0))+(unreadable?' · '+t('Non valide')+' : '+unreadable:'')
 $('playersNew').replaceChildren()
 if(newFrom!=null){
  const text=t(fresh?'Nouveaux joueurs depuis le {date} : {n}':'Aucun nouveau joueur depuis le {date}.').replace('{date}',day(newFrom)).replace('{n}',number(fresh)),e=node($('playersNew'),fresh?'button':'p',text)
  if(fresh){e.type='button';e.className='secondary';e.title=t('Les afficher en premier');e.setAttribute('aria-pressed',String(newFirst));e.onclick=()=>{newFirst=!newFirst;pages.first('players');drawPlayers();$('playersNew').firstChild.focus()}}
 }
 const names=['Compte','Corporation','Personnages','Dernière connexion','Connexions','Sessions ouvertes','Lignes d’historique','Dernier import'],head=$('playerRows').tHead.rows[0],body=$('playerRows').tBodies[0]
 const states={transfer:'Personnage transféré. Accès suspendu.',revoked:'Autorisation à renouveler',partial:'Import incomplet'}
 head.replaceChildren();body.replaceChildren()
 const sortOn=i=>{order={by:i,way:order.by===i?-order.way:i<2?1:-1};pages.first('players');drawPlayers()},pick=$('playersSort')
 names.forEach((k,i)=>{
  const th=node(head,'th',''),on=order.by===i;th.className=i===2||i>3&&i<7?'num':'';if(on)th.setAttribute('aria-sort',order.way===1?'ascending':'descending')
  const b=node(th,'button',t(k)+(on?order.way===1?' ↑':' ↓':''));b.type='button';b.onclick=()=>{sortOn(i);head.cells[i].firstChild.focus()}
 });node(head,'th','')
 // On a phone the lines are cards without a header.
 pick.replaceChildren(...names.map((k,i)=>new Option(t(k),i)));pick.value=order.by;pick.onchange=()=>sortOn(+pick.value)
 for(const p of pages.show($('playersPages'),'players',all,drawPlayers)){
  const tr=node(body,'tr',''),people=peopleOf(p),corps=firms(p),asked=people.some(c=>corporations.has(c.cid)),more=node(body,'tr','');more.hidden=!opened.has(title(p));more.className='more'
  const cells=[title(p),corps.length?corps.slice(0,2).join(' · ')+(corps.length>2?' + '+number(corps.length-2):''):asked?'—':'…',number(people.length),day(p.seen),number(p.signins),number(p.sessions),number(p.lines),day(imported(p))]
  cells.forEach((v,i)=>{const td=node(tr,'td',v);td.dataset.label=t(names[i]);td.className=head.cells[i].className;if(i===1&&corps.length)td.title=corps.join('\n');if(!i&&isNew(p))node(td,'span',t('Nouveau')).className='fresh'})
  // The worst state of the characters stays visible when the line is closed.
  const state=Object.keys(states).find(k=>people.some(c=>c.status===k));if(state)node(tr.lastChild,'span',t(states[state])).className='warn'
  const last=node(tr,'td',''),open=node(last,'button',t('Détail'));open.className='secondary';open.setAttribute('aria-expanded',String(!more.hidden));open.setAttribute('aria-label',t('Détail')+' : '+title(p))
  open.onclick=()=>{more.hidden=!more.hidden;open.setAttribute('aria-expanded',String(!more.hidden));if(more.hidden)opened.delete(title(p));else opened.add(title(p))}
  const box=node(more,'td','');box.colSpan=names.length+1
  for(const a of p.accounts){
   node(box,'b',a.label)
   for(const c of a.characters)node(box,'p',c.name+(corporations.get(c.cid)?' · '+corporations.get(c.cid):'')+' · '+c.cid+' · '+t('Dernier import')+' : '+day(c.synced&&c.synced*1000)+(c.status?' · '+t(states[c.status]||c.status):''))
  }
  const row=node(box,'div','');row.className='row'
  node(row,'p',[p.signinsFrom&&t('Connexions')+' '+t('depuis le')+' '+new Date(p.signinsFrom).toLocaleDateString(localeOf(lang),{timeZone:'UTC'}),p.reset&&t('Dernière réinitialisation')+' : '+day(p.reset)].filter(Boolean).join(' · '))
  const b=node(row,'button',t('Réinitialiser l’historique'));b.className='danger'
  b.onclick=async()=>{
   if(await confirmReset(title(p)+'\n'+people.map(c=>c.name).join(', ')+'\n'+t('Lignes d’historique')+' : '+number(p.lines)+'\n\n'+t('Effacer les exécutions, les ordres clôturés et les frais enregistrés pour ce joueur ? Cette action est irréversible. Ses personnages, ordres en cours, stocks et soldes sont conservés. Le prochain import ne récupérera que les données récentes encore fournies par CCP.')))
    run(async()=>{await api('admin-reset',{ref:p.ref,confirm:true});await showPlayers();return t('Historique réinitialisé.')})
  }
 }
}
// The address keeps the open menu after a reload.
async function show(){
 const p=await api('profile'),view={'#system':'system','#usage':'usage','#functions':'functions','#languages':'languages','#restock':'restock','#selling':'selling'}[location.hash]||'players',trial=trials.names.includes(view)
 if(p.lang)lang=p.lang
 document.documentElement.lang=lang
 document.querySelectorAll('[data-i]').forEach(n=>n.textContent=t(n.dataset.i))
 $('menu').setAttribute('aria-label',t('Menu'))
 for(const [id,on] of [['goPlayers',view==='players'],['goUsage',view==='usage'],['goFunctions',view==='functions'],['goLanguages',view==='languages'],['goSystem',view==='system'],['goRestock',view==='restock'],['goSelling',view==='selling']])if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')
 menu.draw();$('screenTitle').textContent=t({system:'Système',usage:'Fréquentation',functions:'Fonctions utilisées',languages:'Langues',players:'Comptes connectés',...(trial&&{[view]:trials.title(view)})}[view]);$('trialView').hidden=$('trialInfo').hidden=!trial;if(!trial)trials.leave()
 for(const v of ['players','usage','functions','languages','system'])$(v+'View').hidden=v!==view
 await({system:showSystem,usage:usage.show,functions:showFunctions,languages:showLanguages,players:showPlayers}[view]||(()=>trials.show(view,p)))()
}
$('goPlayers').onclick=()=>{location.hash='#accounts'}
$('goUsage').onclick=()=>{location.hash='#usage'}
$('goFunctions').onclick=()=>{location.hash='#functions'}
$('goLanguages').onclick=()=>{location.hash='#languages'}
$('goSystem').onclick=()=>{location.hash='#system'}
$('goRestock').onclick=()=>{location.hash='#restock'}
$('goSelling').onclick=()=>{location.hash='#selling'}
trials.start()
window.onhashchange=()=>run(show)
// A table that can be sorted, one line per row. columns: name, what it is sorted on, text; the first ones, up to "texts", are words. Nothing known: last, both ways.
function grid(name,columns,rows,order,texts,ties,off,draw){
 const key=columns[order.by][1],table=$(name+'Rows'),head=table.tHead.rows[0],body=table.tBodies[0],pick=$(name+'sSort');head.replaceChildren();body.replaceChildren()
 rows.sort((a,b)=>{const x=key(a),y=key(b);return (x==null)-(y==null)||(x==null?0:order.way*(typeof x==='string'?x.localeCompare(y,lang,{sensitivity:'base',numeric:true}):x-y))||ties(a,b)})
 const sortOn=i=>{order.way=order.by===i?-order.way:i<texts?1:-1;order.by=i;pages.first(name+'s');draw()}
 columns.forEach(([k],i)=>{
  const th=node(head,'th',''),on=order.by===i;th.className=i<texts?'':'num';if(on)th.setAttribute('aria-sort',order.way===1?'ascending':'descending')
  const b=node(th,'button',t(k)+(on?order.way===1?' ↑':' ↓':''));b.type='button';b.onclick=()=>{sortOn(i);head.cells[i].firstChild.focus()}
 })
 // On a phone the lines are cards without a header.
 pick.replaceChildren(...columns.map(([k],i)=>new Option(t(k),i)));pick.value=order.by;pick.onchange=()=>sortOn(+pick.value)
 for(const r of pages.show($(name+'sPages'),name+'s',rows,draw)){const tr=node(body,'tr','');tr.className=off(r)?'off':'';columns.forEach(([k,,write],i)=>{const v=write(r),td=node(tr,'td',v instanceof Node?'':v);if(v instanceof Node)td.append(v);td.className=i<texts?'':'num';td.dataset.label=t(k)})}
}
// Use of each screen and function by the players, the most used first. Those nobody uses stay in the list: that is what it is for.
let used=null
const usedOrder={by:2,way:-1}
async function showFunctions(){used=await api('admin-functions');drawFunctions()}
function drawFunctions(){
 $('functionsNone').hidden=!!used.spans;$('functionsBody').hidden=!used.spans;if(!used.spans)return
 const span=+$('functionsSpan').value,{active,list}=used.spans[span],number=v=>v.toLocaleString(localeOf(lang)),percent=v=>v.toLocaleString(localeOf(lang),{style:'percent',maximumFractionDigits:0}),dayMs=86400000
 // A trend needs a whole earlier period.
 const compared=used.since&&Date.parse(used.since)<=Date.parse(used.today)-(2*span-1)*dayMs
 $('functionsSince').textContent=(used.since?t('Mesuré depuis le')+' '+new Date(used.since).toLocaleDateString(localeOf(lang),{timeZone:'UTC'})+' · EVE Time':t('Aucune mesure pour le moment.'))+' · '+t('Joueurs actifs')+' : '+number(active)
 const none={players:0,computer:0,phone:0,before:0},rows=Object.entries(functions).map(([key,name],i)=>{const x=list[key]||none,all=x.computer+x.phone;return {...x,name:t(name),kind:t(i<functionScreens?'Écran':'Action'),all,part:active?x.players/active:null,trend:compared&&x.before?all/x.before-1:null}})
 // Ties: the most used first, then by name.
 const columns=[['Fonction',r=>r.name,r=>r.name],['Type',r=>r.kind,r=>r.kind],['Utilisations',r=>r.all,r=>number(r.all)],['Joueurs',r=>r.players,r=>number(r.players)],['Part des joueurs actifs',r=>r.part,r=>r.part==null?'—':percent(r.part)],['Ordinateur',r=>r.computer,r=>number(r.computer)],['Smartphone',r=>r.phone,r=>number(r.phone)],['Tendance',r=>r.trend,r=>r.trend==null?'—':(r.trend>=0?'+':'−')+percent(Math.abs(r.trend))]]
 grid('function',columns,rows,usedOrder,2,(a,b)=>b.all-a.all||b.players-a.players||a.name.localeCompare(b.name,lang),r=>!r.all,drawFunctions)
}
$('functionsSpan').onchange=()=>drawFunctions()
// Languages chosen by the players, the most used first. A language nobody uses stays in the list.
let spoken=null
const spokenOrder={by:1,way:-1}
async function showLanguages(){spoken=(await api('admin-languages')).list;drawLanguages()}
function drawLanguages(){
 const number=v=>v.toLocaleString(localeOf(lang)),percent=v=>v==null?'—':v.toLocaleString(localeOf(lang),{style:'percent',maximumFractionDigits:1})
 const all=Object.values(spoken).reduce((n,x)=>n+x[0],0),active=Object.values(spoken).reduce((n,x)=>n+x[1],0),rows=Object.entries(spoken).map(([code,[n,m]])=>({name:labels[code],n,m,part:all?n/all:null,share:active?m/active:null}))
 $('languagesCount').textContent=t('Joueurs')+' : '+number(all)+' · '+t('Joueurs actifs')+' : '+number(active)
 const columns=[['Langue',r=>r.name,r=>r.name],['Joueurs',r=>r.n,r=>number(r.n)],['Part des joueurs',r=>r.part,r=>percent(r.part)],['Joueurs actifs',r=>r.m,r=>number(r.m)],['Part des joueurs actifs',r=>r.share,r=>percent(r.share)]]
 grid('language',columns,rows,spokenOrder,1,(a,b)=>b.n-a.n||b.m-a.m||a.name.localeCompare(b.name,lang),r=>!r.n,drawLanguages)
}
async function showSystem(){
 const s=await api('admin-status'),number=v=>(v??0).toLocaleString(localeOf(lang))
 $('totals').replaceChildren()
 for(const [name,value] of [['Joueurs',number(s.players)],['Personnages',number(s.characters)],['Stockage',s.storage==='postgres'?'PostgreSQL':'Vercel Blob'],['Taille',(s.bytes/1048576).toLocaleString(localeOf(lang),{maximumFractionDigits:1})+' MB'],
  ...(s.legacy?[['Anciennes copies',number(s.legacy)]]:[]),['Nouvelle clé de chiffrement',t({active:'Active',absent:'Absente',invalid:'Non valide'}[s.keys.v2])],
  ['Import automatique',t(!s.auto.configured?'Non configuré':s.auto.on?'Activé':'Désactivé')],['Région',s.region],['Version',s.commit]]){
  const box=node($('totals'),'div','');node(box,'span',t(name));node(box,'b',value)
 }
 $('tools').hidden=false;$('reseal').hidden=s.keys.v2!=='active';$('migrate').hidden=s.storage!=='postgres'
 if(s.events){
  $('events').hidden=false;$('lines').replaceChildren()
  for(const e of s.events){const tr=node($('lines'),'tr','');for(const v of [e.day,e.code,number(e.n)])node(tr,'td',v)}
  if(!s.events.length)node(node($('lines'),'tr',''),'td',t('Aucun incident enregistré'))
 }
 $('mapSet').hidden=!s.map.adjustable;$('mapItems').replaceChildren(...Array.from({length:s.map.most},(_,n)=>new Option(n+1,n+1)));$('mapItems').value=s.map.items
 await showAuto(s.auto)
}
// One line per EVE account. The worst result of its characters gives its status.
const results={failed:'En échec',left:'Non traité, faute de temps',revoked:'Autorisation à renouveler',transfer:'Personnage transféré',partial:'Import incomplet',updated:'Import terminé',current:'Déjà à jour',inactive:'Joueur inactif depuis plus de 60 jours',none:'Pas encore traité',off:'Import désactivé par le joueur'}
async function showAuto(auto){
 $('auto').hidden=!auto.adjustable||!auto.configured
 if($('auto').hidden)return
 if(!$('autoDays').options.length)for(let n=1;n<=28;n++)$('autoDays').add(new Option(n,n))
 $('autoOn').checked=auto.on;$('autoDays').value=auto.days
 const run=auto.run
 $('autoLast').textContent=t('Dernier passage')+' : '+(run?day(run.started)+(run.finished?'':' · '+t('Interrompu')):t('Jamais'))
 $('autoNext').textContent=t('Prochain passage')+' : '+(auto.next?new Date(auto.next).toLocaleDateString(localeOf(lang),{timeZone:'UTC'})+' · 04:00–05:00 EVE Time':'—')
 const {all}=await readPlayers(true),order=Object.keys(results),accounts=[]
 for(const p of all)for(const a of p.accounts){
  const states=a.characters.map(c=>c.auto||'none')
  accounts.push({a,states,state:order.find(k=>states.includes(k))})
 }
 accounts.sort((x,y)=>order.indexOf(x.state)-order.indexOf(y.state)||x.a.label.localeCompare(y.a.label,lang))
 // An account the player switched off is not expected.
 const n=accounts.filter(x=>x.state==='updated').length,expected=accounts.filter(x=>x.state!=='off').length
 $('autoCount').textContent=t('Comptes importés')+' : '+n.toLocaleString(localeOf(lang))+' / '+expected.toLocaleString(localeOf(lang))
 $('autoWrap').hidden=!accounts.length
 drawAuto(accounts)
}
function drawAuto(accounts){
 const head=$('autoAccounts').tHead.rows[0],body=$('autoAccounts').tBodies[0];head.replaceChildren();body.replaceChildren()
 for(const k of ['Compte','Personnages','Statut'])node(head,'th',t(k))
 for(const {a,states,state} of pages.show($('autoPages'),'auto',accounts,()=>drawAuto(accounts))){
  const tr=node(body,'tr',''),cells=[a.label,a.characters.map((c,i)=>c.name+' : '+t(results[states[i]])).join(' · '),t(results[state])]
  cells.forEach((v,i)=>{node(tr,'td',v).dataset.label=t(['Compte','Personnages','Statut'][i])})
 }
}
$('autoSave').onclick=()=>run(async()=>{await api('admin-auto',{on:$('autoOn').checked,days:Number($('autoDays').value)});await showSystem();return t('Réglages enregistrés.')})
$('mapSave').onclick=()=>run(async()=>{await api('admin-map',{items:Number($('mapItems').value)});await showSystem();return t('Réglages enregistrés.')})
// Back to the player screen just left.
if(/^[a-z]+$/.test(sessionStorage.screen||''))$('back').href='/#'+sessionStorage.screen
$('backup').onclick=()=>run(async()=>{
 const files=[];let cursor=null,unreadable=0
 do{const part=await api('admin-backup',{cursor});files.push(...part.items);unreadable+=part.unreadable||0;cursor=part.next}while(cursor)
 const date=new Date().toISOString(),url=URL.createObjectURL(new Blob([JSON.stringify({format:'ema-backup-1',date,files})],{type:'application/json'})),a=document.createElement('a')
 a.href=url;a.download='ema-sauvegarde-'+date.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
 return t('Terminé.')+' '+t('Stockage')+' : '+files.length+(unreadable?' ('+t('Non valide')+' : '+unreadable+')':'')
})
$('reseal').onclick=()=>run(async()=>{
 let cursor=null,n=0
 do{const part=await api('admin-reseal',{cursor});n+=part.changed+(part.database||0);cursor=part.next}while(cursor)
 return t('Terminé.')+' '+n
})
$('migrate').onclick=()=>run(async()=>{const r=await api('admin-migrate');await showSystem();return t('Terminé.')+' '+r.copied+(r.unreadable?' ('+t('Non valide')+' : '+r.unreadable+')':'')})
run(show)
