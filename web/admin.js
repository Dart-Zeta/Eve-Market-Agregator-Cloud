// Administration. Names and visits of each account, but no order, price, balance or token.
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
 $('dialogText').textContent=text;$('dialogCancel').textContent=t('Annuler');$('dialogOk').textContent=t('Réinitialiser l’historique')
 box.returnValue='';box.showModal();$('dialogCancel').focus()
 return new Promise(done=>{box.onclose=()=>done(box.returnValue==='ok')})
}
const day=v=>v?new Date(v).toLocaleString(localeOf(lang),{timeZone:'UTC',dateStyle:'short',timeStyle:'short'})+' EVE Time':'—'
async function readPlayers(){
 const all=[];let cursor=null,unreadable=0
 do{const part=await api('admin-players',{cursor});all.push(...part.players);unreadable+=part.unreadable;cursor=part.next}while(cursor)
 return {all,unreadable}
}
async function showPlayers(){
 const {all,unreadable}=await readPlayers()
 const title=p=>p.accounts.map(a=>a.label).join(' · ')||'—',number=v=>v.toLocaleString(localeOf(lang))
 all.sort((a,b)=>(b.seen||0)-(a.seen||0)||title(a).localeCompare(title(b),lang))
 $('playersCount').textContent=t('Joueurs')+' : '+number(all.length)+' · '+t('Personnages')+' : '+number(all.reduce((n,p)=>n+p.accounts.reduce((m,a)=>m+a.characters.length,0),0))+(unreadable?' · '+t('Non valide')+' : '+unreadable:'')
 $('players').replaceChildren()
 for(const p of all){
  const block=node($('players'),'article',''),head=node(block,'div','');head.className='row'
  node(head,'h3',title(p))
  const b=node(head,'button',t('Réinitialiser l’historique'));b.className='danger'
  b.onclick=async()=>{
   const names=p.accounts.flatMap(a=>a.characters.map(c=>c.name)).join(', ')
   if(await confirmReset(title(p)+'\n'+names+'\n'+t('Lignes d’historique')+' : '+number(p.lines)+'\n\n'+t('Effacer les exécutions, les ordres clôturés et les frais enregistrés pour ce joueur ? Cette action est irréversible. Ses personnages, ordres en cours, stocks et soldes sont conservés. Le prochain import ne récupérera que les données récentes encore fournies par CCP.')))
    run(async()=>{await api('admin-reset',{ref:p.ref,confirm:true});await showPlayers();return t('Historique réinitialisé.')})
  }
  const facts=node(block,'p','');facts.className='facts'
  for(const [name,value] of [['Connexions',number(p.signins)+(p.signinsFrom?' ('+t('depuis le')+' '+new Date(p.signinsFrom).toLocaleDateString(localeOf(lang),{timeZone:'UTC'})+')':'')],['Dernière connexion',day(p.seen)],['Sessions ouvertes',number(p.sessions)],['Lignes d’historique',number(p.lines)],...(p.reset?[['Dernière réinitialisation',day(p.reset)]]:[])]){
   const s=node(facts,'span',t(name)+' : ');node(s,'b',value)
  }
  for(const a of p.accounts){
   const box=node(block,'div','');box.className='pilot';node(box,'b',a.label)
   for(const c of a.characters)node(box,'p',c.name+' · '+c.cid+' · '+t('Dernier import')+' : '+day(c.synced&&c.synced*1000)+(c.status?' · '+t({transfer:'Personnage transféré. Accès suspendu.',revoked:'Autorisation à renouveler',partial:'Import incomplet'}[c.status]||c.status):''))
  }
 }
}
// The address keeps the open menu after a reload.
async function show(){
 const p=await api('profile'),system=location.hash==='#system'
 if(p.lang)lang=p.lang
 document.documentElement.lang=lang
 document.querySelectorAll('[data-i]').forEach(n=>n.textContent=t(n.dataset.i))
 $('menu').setAttribute('aria-label',t('Menu'))
 for(const [id,on] of [['goPlayers',!system],['goSystem',system]])if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')
 $('screenTitle').textContent=t(system?'Système':'Comptes connectés')
 await(system?showSystem():showPlayers())
 $('playersView').hidden=system;$('systemView').hidden=!system
}
$('goPlayers').onclick=()=>{location.hash='#accounts'}
$('goSystem').onclick=()=>{location.hash='#system'}
window.onhashchange=()=>run(show)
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
 const {all}=await readPlayers(),order=Object.keys(results),accounts=[]
 for(const p of all)for(const a of p.accounts){
  const states=a.characters.map(c=>c.auto||'none')
  accounts.push({a,states,state:order.find(k=>states.includes(k))})
 }
 accounts.sort((x,y)=>order.indexOf(x.state)-order.indexOf(y.state)||x.a.label.localeCompare(y.a.label,lang))
 // An account the player switched off is not expected.
 const n=accounts.filter(x=>x.state==='updated').length,expected=accounts.filter(x=>x.state!=='off').length
 $('autoCount').textContent=t('Comptes importés')+' : '+n.toLocaleString(localeOf(lang))+' / '+expected.toLocaleString(localeOf(lang))
 $('autoWrap').hidden=!accounts.length
 const head=$('autoAccounts').tHead.rows[0],body=$('autoAccounts').tBodies[0];head.replaceChildren();body.replaceChildren()
 for(const k of ['Compte','Personnages','Statut'])node(head,'th',t(k))
 for(const {a,states,state} of accounts){
  const tr=node(body,'tr',''),cells=[a.label,a.characters.map((c,i)=>c.name+' : '+t(results[states[i]])).join(' · '),t(results[state])]
  cells.forEach((v,i)=>{node(tr,'td',v).dataset.label=t(['Compte','Personnages','Statut'][i])})
 }
}
$('autoSave').onclick=()=>run(async()=>{await api('admin-auto',{on:$('autoOn').checked,days:Number($('autoDays').value)});await showSystem();return t('Réglages enregistrés.')})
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
