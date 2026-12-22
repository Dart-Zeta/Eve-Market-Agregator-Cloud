"""Generate the player page only. No configuration or secrets in the client."""
import json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from localweb import catalogue,LANGS
def read(name):return (root/name).read_text(encoding='utf8')
page=read('player.html')
page=page[:page.index('<form id="setup"')]+'<div hidden id="setup"></div>'+page[page.index('<div id="login"'):]
page=page.replace("$('setup').onsubmit="+page.split("$('setup').onsubmit=")[1].split('\n')[0],'')
for tag,path in [('JS','orders.js'),('CSS','orders.css'),('HTML','orders.html')]:
    page=page.replace('__ORDER_'+tag+'__',read(path))
texts=catalogue('player')
for line in read('scripts/preview.tsv').splitlines():
    for lang,val in zip(LANGS,line.split('|')):texts[lang][line.split('|')[0]]=val
page=page.replace('__LANGS__',json.dumps(LANGS)).replace('__TEXT__',json.dumps(texts)).replace('__READY__','true')
page=page.replace("fetch('/'+action", "fetch('/api/ema?action='+action")
page=page.replace('</button></div>\n<div id="profile"', '''</button><p><a href="/demo.html" data-i="Exemple"></a></p></div>
<div id="profile"''')
page=page.replace("sessionStorage.lang||","(Object.hasOwn(labels,sessionStorage.lang)?sessionStorage.lang:null)||")
page=page.replace("if(d.added){","if(d.added){")
assert '127.0.0.1' not in page and '/api/ema' in page and '/demo.html' in page
(root/'web/index.html').write_text(page,encoding='utf8')
page=page.replace("const data=await api('orders')","""const data=await api('orders')
 while(data.next!=null){
  const part=await api('orders',{offset:data.next})
  data.rows.push(...part.rows)
  Object.assign(data.types,part.types);Object.assign(data.places,part.places)
  data.next=part.next
 }""")
page=page.replace("const r=await fetch('/api/ema?", "let r;try{r=await fetch('/api/ema?").replace("body:JSON.stringify(params)})","body:JSON.stringify(params)})}catch{throw Object.assign(Error('Connexion impossible'),{reason:action+'_network'})}")
page=page.replace("if(!r.ok)throw Error(action==='finish'?invalid:r.status===400?'Vérifiez les champs':'Connexion impossible')","if(!r.ok)throw Object.assign(Error(r.status===400?'Vérifiez les champs':'Connexion impossible'),{reason:action+'_HTTP_'+r.status})")
page=page.replace("const key=reasons[d.error]||","const key=d.error.startsWith('esi_')?'Échec ESI. Dernières données conservées.':d.error.startsWith('storage_')?'Enregistrement du profil impossible. Réessayez.':reasons[d.error]||")
page=page.replace("if(d.error){","if(d.error){")
page=page.replace("+(e.reason?' ['+e.reason+']':'')", "+' ['+(e.reason||'interface_'+e.name)+']'")
page=page.replace("const reasons={","const reasons={account_name:'Nom de compte déjà utilisé.',link_changed:'Le rattachement a changé. Relancez l’ajout.',")
page=page.replace("if(!confirm(t('Confirmer le rattachement')", """if(d.reuse&&!confirm(t('Ce compte existe déjà. Y ajouter le personnage ?')+'\\n'+d.name+' → '+d.label))return
  if(d.external){
   if(!confirm(d.name+' → '+d.label+'\\n\\n'+t('Ce personnage a déjà un profil. Synchroniser ses données ici sans fusionner les profils ? La connexion avec ce personnage continuera d’ouvrir son profil initial.')))return
  }else if(!confirm(t('Confirmer le rattachement')""")
page=page.replace("api('confirm',{ticket:d.ticket})","api('confirm',{ticket:d.ticket,syncOnly:!!d.external})")
page=page.replace("if(!callback){if(token)await api('profile');return}","if(!callback){if(token)await api('profile');return}")
page=page.replace("if(c.synced){","if(c.synced||c.counts){").replace("(c.counts[v]||0)","(c.counts[v]??'—')").replace("c.balance.toLocaleString(lang,{minimumFractionDigits:2})","(c.balance==null?'—':c.balance.toLocaleString(lang,{minimumFractionDigits:2}))").replace("node(el,'p',t('Dernière mise à jour')","if(c.synced)node(el,'p',t('Dernière mise à jour')")
page=page.replace("if(c.status)node(el,", "if(c.status==='partial')node(el,'p',partialMessage(c));else if(c.status)node(el,")
page=page.replace("function renderBook(){", """function partialMessage(c){
 const keys={orders:'Ordres en cours',orders_history:'Ordres clôturés',wallet_transactions:'Exécutions',wallet:'Portefeuille',assets:'Stocks'}
 return c.name+' · '+t('Mise à jour incomplète')+' · '+c.failures.map(x=>t(keys[x.slice(4,x.lastIndexOf('_'))])+' ['+x+']').join(', ')
}
function renderBook(){""").replace("if([...people.values()].some(p=>p.status))","for(const person of people.values())if(person.status==='partial')warnings.push(partialMessage(person));if([...people.values()].some(p=>p.status&&p.status!=='partial'))")
(root/'web/index.html').write_text(page,encoding='utf8')
