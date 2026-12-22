// Administration. Figures only: no player name, order or token reaches this page.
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
 for(const b of document.querySelectorAll('#tools button'))b.disabled=true
 $('status').className='';$('status').textContent=t('En cours…')
 try{$('status').textContent=await fn()||''}
 catch(e){$('status').className='error';$('status').textContent=t(e.message)+(e.cause?' ['+e.cause+']':'')}
 for(const b of document.querySelectorAll('#tools button'))b.disabled=false
}
async function show(){
 const p=await api('profile')
 if(p.lang)lang=p.lang
 document.documentElement.lang=lang
 document.querySelectorAll('[data-i]').forEach(n=>n.textContent=t(n.dataset.i))
 const s=await api('admin-status'),number=v=>(v??0).toLocaleString(lang)
 $('totals').replaceChildren()
 for(const [name,value] of [['Joueurs',number(s.players)],['Personnages',number(s.characters)],['Stockage',s.storage==='postgres'?'PostgreSQL':'Vercel Blob'],['Taille',(s.bytes/1048576).toLocaleString(lang,{maximumFractionDigits:1})+' MB'],
  ...(s.legacy?[['Anciennes copies',number(s.legacy)]]:[]),['Nouvelle clé de chiffrement',t({active:'Active',absent:'Absente',invalid:'Non valide'}[s.keys.v2])],
  ['Synchronisation quotidienne',t(s.cron?'Active':'Désactivée')],['Région',s.region],['Version',s.commit]]){
  const box=node($('totals'),'div','');node(box,'span',t(name));node(box,'b',value)
 }
 $('tools').hidden=false;$('reseal').hidden=s.keys.v2!=='active';$('migrate').hidden=s.storage!=='postgres'
 if(s.events){
  $('events').hidden=false;$('lines').replaceChildren()
  for(const e of s.events){const tr=node($('lines'),'tr','');for(const v of [e.day,e.code,number(e.n)])node(tr,'td',v)}
  if(!s.events.length)node(node($('lines'),'tr',''),'td',t('Aucun incident enregistré'))
 }
}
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
$('migrate').onclick=()=>run(async()=>{const r=await api('admin-migrate');await show();return t('Terminé.')+' '+r.copied+(r.unreadable?' ('+t('Non valide')+' : '+r.unreadable+')':'')})
run(show)
