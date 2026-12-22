// Player page. Texts come from texts.js, data from /api/ema. The session cookie is not readable here.
const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search),callback=location.pathname==='/callback'
if(callback)history.replaceState(null,'','/')
for(const k of ['emaPlayer'])sessionStorage.removeItem(k) // left by the previous version
let lang=(Object.hasOwn(labels,sessionStorage.lang)?sessionStorage.lang:null)||Object.keys(labels).find(l=>l.split('-')[0]===navigator.language.split('-')[0])||'en'
let profile=null, busy=false
const t=k=>texts[lang][k]||k, all=()=>profile.accounts.flatMap(a=>a.characters)
for(const [k,v] of Object.entries(labels))$('lang').add(new Option(v,k))
function node(parent,tag,value,click){
 const e=document.createElement(tag);e.textContent=value;parent.append(e)
 if(click){e.onclick=click;e.className='secondary'}
 return e
}
function options(id,key,items){
 const el=$(id),old=el.value
 el.setAttribute('aria-label',t(key));el.replaceChildren(new Option(t(key),''))
 for(const i of items)el.add(new Option(i.label||i.name,i.id))
 el.value=old; if(el.selectedIndex<0)el.selectedIndex=0
}
let book=null,mode='open',page=0,sortBy='date',direction=-1,manage=false
const size=50
let serverStock=false
const filters=['side','period','category','itemType','find']
const textSort=(a,b)=>a.localeCompare(b,lang,{numeric:true,sensitivity:'base'})
function fromUTC(period,now=new Date()){
 const y=now.getUTCFullYear(),m=now.getUTCMonth(),d=now.getUTCDate()
 if(period==='week')return Date.UTC(y,m,d-(now.getUTCDay()+6)%7)
 if(period==='month')return Date.UTC(y,m,1)
 if(period==='year')return Date.UTC(y,0,1)
 return 0
}
// Search ignores case and accents.
const plain=x=>x.toLocaleLowerCase(lang).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function resetFilters(){
 for(const id of ['accounts','characters',...filters])$(id).value=''
 page=0
}
function switchScreen(){
 document.body.classList.toggle('connected',!!profile)
 $('book').hidden=manage
 $('management').hidden=!manage
 $('screenTitle').textContent=t(manage?'Comptes EVE':'Ordres de marché')
 $('menu').setAttribute('aria-label',t('Menu'))
 for(const [id,on] of [['goOrders',!manage],['goAccounts',manage]])if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')
}
// Public names: local catalogue first, then CCP names, kept in this browser.
let catalogue={types:{},cats:{},stations:{}},catalogueLang=null,known={}
try{known=JSON.parse(localStorage.emaNames||'{}')}catch{}
async function loadCatalogue(){
 if(catalogueLang===lang)return
 catalogueLang=lang
 const get=async(name,empty)=>{try{const r=await fetch('/catalogue/'+name+'.json');if(r.ok)return await r.json()}catch{}return empty}
 const [words,stations]=await Promise.all([get(lang,{types:{},cats:{}}),Object.keys(catalogue.stations).length?catalogue.stations:get('stations',{})])
 catalogue={...words,stations}
}
async function nameEverything(data){
 await loadCatalogue()
 const types=new Set(),places=new Set()
 for(const r of data.rows){types.add(r.type);places.add(r.location)}
 const missing=[...[...types].filter(x=>!catalogue.types[x]),...[...places].filter(x=>!catalogue.stations[x]&&x<100000000)].filter(x=>!known[x])
 for(let n=0;n<missing.length;n+=700){
  try{Object.assign(known,(await api('names',{ids:missing.slice(n,n+700)})).names)}catch{break}
 }
 if(missing.length)try{localStorage.emaNames=JSON.stringify(known)}catch{}
 data.types={};data.places={}
 for(const x of types){const c=catalogue.types[x];data.types[x]=c?[c[0],c[1],catalogue.cats[c[1]]||'']:[known[x]||'#'+x,null,'']}
 for(const x of places)data.places[x]=catalogue.stations[x]||known[x]||'#'+x
 data.ready=!types.size||[...types].some(x=>catalogue.types[x]||known[x])
}
async function loadBook(){
 const extras=await api('extras')
 let rows
 for(let attempt=0;attempt<3;attempt++){
  let part=await api('orders'),version=part.version
  rows=[...part.rows]
  while(part.next!=null){
   part=await api('orders',{from:part.next})
   if(part.version!==version)break // changed on another device: start again
   for(const r of part.rows)rows.push(r)
  }
  if(part.version===version)break
 }
 const data={rows,fees:extras.fees}
 // Assets use the same table: total is the quantity held.
 for(const [character,type,location,quantity] of extras.stock)rows.push({mode:'stock',ref:'',character,date:'',buy:false,type,location,total:quantity,left:0,price:0})
 await nameEverything(data)
 book=data
 page=0
 renderBook()
}
function partialMessage(c){
 const keys={orders:'Ordres en cours',orders_history:'Ordres clôturés',wallet_transactions:'Exécutions',wallet:'Portefeuille',wallet_journal:'Taxes et frais',assets:'Stocks'}
 return c.name+' · '+t('Mise à jour incomplète')+' · '+c.failures.map(x=>t(keys[x.slice(4,x.lastIndexOf('_'))]||'Données à vérifier dans Comptes EVE')+' ['+x+']').join(', ')
}
const money=new Proxy({},{get:(_,k)=>k==='format'?v=>v.toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2}):undefined})
function stateOf(r){
 if(r.mode!=='closed'||!r.state)return ''
 return t(r.left===0?'Entièrement exécuté':r.state==='cancelled'?'Annulé':'Expiré')
}
function renderTotals(rows,people,start){
 const boxes=[]
 const sum=side=>rows.reduce((v,r)=>v+(r.buy===side?r.value:0),0)
 if(mode!=='stock')boxes.push(['Achats',sum(true)],['Ventes',sum(false)])
 // CCP does not link a fee to an item, so fees only follow the character and period filters.
 if(mode==='trades'&&!$('category').value&&!$('itemType').value&&!$('side').value&&!$('find').value)
  boxes.push(['Taxes et frais',book.fees.reduce((v,f)=>v+(people.has(f.character)&&Date.parse(f.date)>=start?f.amount:0),0)])
 const wallets=[...people.values()].filter(p=>p.balance!=null)
 if(wallets.length)boxes.push(['Portefeuille total',wallets.reduce((v,p)=>v+p.balance,0)])
 $('totals').replaceChildren()
 for(const [name,value] of boxes){const box=node($('totals'),'div','');node(box,'span',t(name)+' · ISK');node(box,'b',money.format(value))}
}
function renderBook(){
 if(!profile||manage||!book)return
 const people=new Map()
 for(const a of profile.accounts)for(const c of a.characters)
  if((!$('accounts').value||a.id==$('accounts').value)&&(!$('characters').value||c.id==$('characters').value))
   people.set(c.id,{...c,account:a.label})
 const types=new Map(),cats=new Map()
 for(const [id,[name,cat,category]] of Object.entries(book.types)){
  types.set(+id,{id,name,cat,category})
  if(cat!=null)cats.set(cat,{id:cat,name:category||'#'+cat})
 }
 for(const r of book.rows)if(!types.has(r.type))types.set(r.type,{id:r.type,name:'#'+r.type,category:''})
 const byName=(a,b)=>textSort(a.name,b.name)
 options('category','Toutes les catégories',[...cats.values()].sort(byName))
 options('itemType','Tous les objets',[...types.values()].filter(i=>!$('category').value||i.cat==$('category').value).sort(byName))
 const start=fromUTC($('period').value),side=$('side').value,search=plain($('find').value.trim())
 const groups={open:[],trades:[],closed:[],stock:[]}
 for(const r of book.rows){
  const person=people.get(r.character),item=types.get(r.type)
  if(!person||r.mode!=='stock'&&(Date.parse(r.date)<start||(side&&r.buy!==(side==='buy'))))continue
  if($('category').value&&item.cat!=$('category').value)continue
  if($('itemType').value&&r.type!=$('itemType').value)continue
  const place=book.places[r.location]||'#'+r.location
  if(search&&!plain([item.name,r.type,item.category,place,r.location,person.name,person.account,r.ref].join(' ')).includes(search))continue
  const quantity=r.mode==='open'?r.left:r.total-r.left
  groups[r.mode].push({...r,person:person.name,account:person.account,item:item.name,category:item.category,
   place,quantity,value:quantity*r.price})
 }
 for(const b of document.querySelectorAll('[data-mode]')){
  b.setAttribute('aria-pressed',String(mode===b.dataset.mode))
  b.querySelector('b').textContent=groups[b.dataset.mode].length.toLocaleString(lang)
 }
 const rows=groups[mode],trade=mode==='trades',stock=mode==='stock'
 renderTotals(rows,people,start)
 $('side').disabled=$('period').disabled=stock
 const basis=trade?'Date et prix de chaque transaction':'Date d’émission et prix de l’ordre'
 $('basis').textContent=stock?'':t(basis)+' · UTC'+(mode==='closed'?' · '+t('Exécution totale ou partielle'):'')
 $('matches').textContent=rows.length.toLocaleString(lang)+' / '+book.rows.filter(r=>r.mode===mode).length.toLocaleString(lang)
 const warnings=[]
 if(!book.ready)warnings.push(t('Catalogue indisponible'))
 for(const person of people.values())if(person.status==='partial')warnings.push(partialMessage(person));if([...people.values()].some(p=>p.status&&p.status!=='partial'))warnings.push(t('Données à vérifier dans Comptes EVE'))
 $('orderWarning').hidden=!warnings.length;$('orderWarning').textContent=warnings.join(' · ')
 const columns=(stock?[['item','Type d’objet'],['person','Personnage'],['place','Lieu'],['quantity','Quantité']]:[['date',trade?'Date':'Émission'],['buy','Sens'],['item','Type d’objet'],['person','Personnage'],['place','Lieu'],
  ['quantity',mode==='open'?'Restant / initial':trade?'Quantité':'Exécuté / initial'],['price','Prix unitaire'],['value',mode==='open'?'Valeur restante':'Montant']])
 if(!columns.some(([key])=>key===sortBy)){sortBy=stock?'item':'date';direction=stock?1:-1}
 $('columns').replaceChildren()
 for(const [key,label] of columns){
  const th=node($('columns'),'th','')
  if(['quantity','price','value'].includes(key))th.className='num'
  if(key===sortBy)th.setAttribute('aria-sort',direction===1?'ascending':'descending')
  const b=node(th,'button',t(label)+(['price','value'].includes(key)?' · ISK':'')+(key===sortBy?(direction===1?' ↑':' ↓'):''),()=>{
   direction=sortBy===key?-direction:1;sortBy=key;page=0;renderBook()
  })
  b.className=''
 }
 rows.sort((a,b)=>direction*(sortBy==='date'?Date.parse(a.date)-Date.parse(b.date):
  typeof a[sortBy]==='string'?textSort(a[sortBy],b[sortBy]):a[sortBy]-b[sortBy]))
 const pages=Math.max(1,Math.ceil(rows.length/size))
 page=Math.min(page,pages-1)
 const dates=new Intl.DateTimeFormat(lang,{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'})
 $('lines').replaceChildren()
 for(const r of rows.slice(page*size,(page+1)*size)){
  const tr=node($('lines'),'tr','');let column=0
  function cell(value,detail,cls=''){
   const td=node(tr,'td',value);td.className=cls;td.dataset.label=t(columns[column++][1])
   if(detail)node(td,'span',detail)
   return td
  }
  if(!stock){
  cell(dates.format(new Date(r.date)),new Date(r.date).toISOString().slice(11,19)).title='#'+r.ref
  cell(t(r.buy?'Achats':'Ventes'),'',r.buy?'buy':'sell')
  }
  cell(r.item,r.category).title='#'+r.type
  cell(r.person,r.account)
  cell(r.place).title='#'+r.location
  if(stock){cell(r.quantity.toLocaleString(lang),'','num');continue}
  cell(r.quantity.toLocaleString(lang)+(trade?'':' / '+r.total.toLocaleString(lang)),stateOf(r),'num')
  cell(money.format(r.price),'','num')
  cell(money.format(r.value),'','num')
 }
 $('empty').hidden=rows.length>0
 $('pager').hidden=pages===1
 $('pageNo').textContent=(page+1)+' / '+pages
 $('prev').disabled=!page;$('next').disabled=page===pages-1
 document.querySelector('.gridWrap').scrollTop=0
}
$('goOrders').onclick=()=>{manage=false;draw()}
$('goAccounts').onclick=()=>{manage=true;draw()}
$('reset').onclick=()=>{resetFilters();draw()}
$('prev').onclick=()=>{page--;renderBook()}
$('next').onclick=()=>{page++;renderBook()}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
 mode=b.dataset.mode;page=0;renderBook()
}
let typing
for(const key of filters)$(key).addEventListener(key==='find'?'input':'change',()=>{
 if(key==='category')$('itemType').value=''
 clearTimeout(typing)
 typing=setTimeout(()=>{page=0;renderBook()},key==='find'?180:0)
})
// One dialog for questions, names and notices. Resolves to null when cancelled.
function ask(text,{value,notice,danger}={}){
 const box=$('dialog'),input=$('dialogInput'),ok=$('dialogOk')
 $('dialogText').textContent=text
 input.hidden=value===undefined;input.value=value||''
 $('dialogCancel').hidden=!!notice
 $('dialogCancel').textContent=t('Annuler');ok.textContent=t(notice?'Fermer':'Confirmer');ok.className=danger?'danger':''
 box.returnValue='';box.showModal()
 return new Promise(done=>{box.onclose=()=>done(box.returnValue!=='ok'?null:value===undefined?true:input.value.trim()||null)})
}


function draw(){
 document.documentElement.lang=lang;document.title='EMA Cloud · '+t('Espace joueur')
 $('lang').value=lang;sessionStorage.lang=lang
 document.querySelectorAll('[data-i]').forEach(n=>n.textContent=t(n.dataset.i))
 $('login').hidden=!!profile;$('admin').hidden=!profile?.admin;$('profile').hidden=!profile
 switchScreen()
 $('list').replaceChildren()
 if(!profile)return
 options('accounts','Tous les comptes',profile.accounts)
 const visible=profile.accounts.filter(a=>!$('accounts').value||a.id==$('accounts').value)
 options('characters','Tous les personnages',visible.flatMap(a=>a.characters))
 renderBook()
 if(!manage)return
 for(const a of visible){
  const people=a.characters.filter(c=>!$('characters').value||c.id==$('characters').value)
  if(!people.length)continue
  const block=node($('list'),'article',''),row=node(block,'div','');row.className='row'
  node(row,'h3',a.label)
  node(row,'button',t('Renommer'),async()=>{const label=await ask(t('Nom du compte'),{value:a.label});if(label)run(()=>api('rename',{account:a.id,label}))})
  for(const c of people){
   const el=node(block,'div','');el.className='pilot'
   node(el,'b',(c.current?'● ':'')+c.name+' · '+c.cid)
   if(c.synced||c.counts){
    node(el,'p',[['Stocks','assets'],['Achats','buy'],['Ventes','sell']].map(([k,v])=>t(k)+' '+(c.counts?.[v]??'—')).join('  ·  '))
    node(el,'p',t('Portefeuille')+' '+(c.balance==null?'—':c.balance.toLocaleString(lang,{minimumFractionDigits:2}))+' ISK')
    if(c.synced)node(el,'p',t('Dernière mise à jour')+' · '+new Date(c.synced*1000).toLocaleString(lang,{timeZone:'UTC'})+' UTC')
   }
   if(c.status==='partial')node(el,'p',partialMessage(c));else if(c.status)node(el,'p',t({transfer:'Personnage transféré. Accès suspendu.',revoked:'Autorisation expirée. Ajoutez à nouveau ce personnage.',error:'Échec ESI. Dernières données conservées.'}[c.status]))
   if(!['transfer','revoked'].includes(c.status))node(el,'button',t('Mettre à jour'),()=>run(async()=>{await api('sync',{id:c.id});await loadBook()}))
   if(!c.current)node(el,'button',t('Retirer'),async()=>{if(await ask(c.name+'\n\n'+t('Retirer ce personnage et son historique de ce profil ? Cette action est irréversible.'),{danger:true}))run(async()=>{await api('unlink',{id:c.id});await loadBook()})})
  }
  node(block,'button',t('Ajouter un personnage'),()=>start({account:a.id}))
 }
}
function clearSession(){
 book=null;mode='open';manage=false;resetFilters()
 for(const key of ['lines','itemType','category','columns','matches','basis','orderWarning'])$(key).replaceChildren()
 profile=null;$('totals').replaceChildren();$('accounts').replaceChildren();$('characters').replaceChildren()}
const invalid='Réponse CCP non reconnue'
const reasons={account_name:'Nom de compte déjà utilisé.',link_changed:'Le rattachement a changé. Relancez l’ajout.',
 expired:'Demande expirée ou déjà utilisée. Relancez la connexion.',
 browser:'Reprenez la connexion dans le navigateur et l’onglet de départ.',
 denied:'Autorisation refusée chez CCP.',
 esi_limited:'CCP demande une pause. Réessayez dans quelques minutes.',
 invalid_grant:'Code CCP expiré ou déjà utilisé. Relancez la connexion.',
 invalid_client:'Vérifiez la configuration de l’application CCP.',
 invalid_scope:'Vérifiez les droits ESI accordés.',
 scope:'Vérifiez les droits ESI accordés.',
 keys:'Connexion au serveur CCP impossible. Réessayez.',
 network:'Connexion au serveur CCP impossible. Réessayez.',
 windows:'Windows ne peut pas protéger les données de connexion.',
 time:'Vérifiez l’heure du PC puis relancez la connexion.',
 signature:'Échec de la vérification du jeton CCP.'
}
function attemptKey(state){return 'emaSSO.'+state}
async function api(action,params={}){
 let r;try{r=await fetch('/api/ema?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params)})}catch{throw Object.assign(Error('Connexion impossible'),{reason:action+'_network'})}
 if(r.status===403){const had=!!profile;clearSession();throw Object.assign(Error('Session expirée'),{expected:had||action==='profile'})}
 if(r.status===429)throw Object.assign(Error('Trop de demandes. Patientez une minute.'),{expected:true})
 if(!r.ok)throw Object.assign(Error(r.status===400?'Vérifiez les champs':'Connexion impossible'),{reason:action+'_HTTP_'+r.status})
 const d=await r.json()
 if(d.error){
  const key=action==='sync'&&d.error==='invalid_grant'?'Autorisation EVE expirée ou révoquée. Utilisez « Ajouter un personnage » pour la renouveler.':reasons[d.error]?reasons[d.error]:d.error.startsWith('esi_')?'Échec ESI. Dernières données conservées.':d.error.startsWith('storage_')?'Enregistrement du profil impossible. Réessayez.':(/^http_/.test(d.error)?reasons.network:invalid)
  if(profile&&action==='sync'&&d.error==='invalid_grant')for(const c of all())if(c.id===params.id)c.status='revoked'
  throw Object.assign(Error(key),{reason:d.error,expected:['invalid_grant','esi_limited'].includes(d.error)})
 }
 if(d.accounts){
  lang=d.lang;profile=d
  if(!['rename','sync','unlink','confirm'].includes(action))await loadBook()
  draw()
 }
 return d
}
async function run(fn){
 if(busy)return
 busy=true;$('status').className='';$('status').textContent=t('En cours…')
 $('lang').disabled=true;document.querySelector('section').inert=true
 try{$('status').textContent=await fn()||''}
 catch(e){
  $('status').className='error'
  const text=Object.hasOwn(texts[lang],e.message)?t(e.message):t('Une erreur inattendue est survenue. Rechargez la page.')
  $('status').textContent=text+(e.expected?'':' ['+(e.reason||'interface')+']')
 }
 finally{busy=false;$('lang').disabled=false;document.querySelector('section').inert=false;draw()}
}
function start(data){run(async()=>{
 const d=await api('start',{lang,...data})
 for(const k of Object.keys(sessionStorage))if(k.startsWith('emaSSO.')&&Number(sessionStorage[k].split(':')[0])<Date.now()-600000)sessionStorage.removeItem(k)
 sessionStorage.setItem(attemptKey(d.state),Date.now()+':'+d.nonce)
 location.assign(d.url)
})}

$('sso').onclick=()=>start({})
$('logout').onclick=()=>run(async()=>{await api('logout');clearSession()})
// CCP asks which EVE account and character. The new account takes the character's name.
$('add').onclick=()=>start({})
// Every character is tried. One failure never stops the others.
$('sync').onclick=()=>run(async()=>{
 const notes=[]
 for(const c of [...all()]){
  if(c.status==='transfer')continue
  if(c.status==='revoked'){notes.push(c.name+' · '+t('Autorisation à renouveler'));continue}
  try{await api('sync',{id:c.id})}
  catch(e){
   if(!profile)throw e
   notes.push(c.name+' · '+(e.reason==='invalid_grant'?t('Autorisation à renouveler'):t(e.message)))
   if(e.reason==='esi_limited')break
  }
 }
 await loadBook()
 return [t('Mise à jour terminée.'),...notes].join(' ')
})
$('logoutAll').onclick=()=>run(async()=>{await api('logout-all');clearSession()})
$('remove').onclick=async()=>{
 if(await ask(t('Supprimer définitivement le profil et tout son historique ? Exportez d’abord vos données si vous souhaitez les garder.'),{danger:true}))run(async()=>{await api('delete',{confirm:true});clearSession();return t('Terminé.')})
}
$('privacy').onclick=()=>ask(['EMA enregistre le nom, l’identifiant et l’autorisation de lecture de vos personnages, leurs soldes, ordres, transactions, frais de marché et stocks. Aucun mot de passe n’est demandé ni conservé.',
 'Ces données servent uniquement à afficher votre suivi commercial. Elles ne sont ni vendues, ni montrées aux autres joueurs.',
 'L’administrateur du site voit le nom des comptes et des personnages, les connexions et la date des mises à jour. Il peut effacer un historique. Ses écrans n’affichent ni ordres, ni prix, ni soldes.',
 'Elles sont stockées à Francfort, en Allemagne. L’hébergeur, Vercel, est une société américaine.',
 'Un seul cookie, indispensable à la connexion, est utilisé. Il expire après huit heures.',
 'Une mise à jour quotidienne automatique peut lire vos personnages si vous avez utilisé EMA au cours des 60 derniers jours.',
 'Vous pouvez exporter vos données, retirer un personnage ou supprimer votre compte à tout moment depuis « Comptes EVE ». La suppression retire aussi l’autorisation chez CCP.'].map(t).join('\n\n'),{notice:true})
$('export').onclick=()=>run(async()=>{
 await loadBook()
 const characters=all().map(({id,cid,name,balance,synced})=>({id,cid,name,balance,synced}))
 const file={format:'ema-export-1',date:new Date().toISOString(),accounts:profile.accounts.map(a=>({label:a.label,characters:a.characters.map(c=>c.cid)})),characters,
  rows:book.rows.filter(r=>r.mode!=='stock').map(r=>({...r,item:book.types[r.type]?.[0],place:book.places[r.location]})),fees:book.fees,stock:book.rows.filter(r=>r.mode==='stock').map(r=>({character:r.character,type:r.type,item:book.types[r.type]?.[0],location:r.location,quantity:r.total}))}
 save('ema-export-'+file.date.slice(0,10)+'.json',JSON.stringify(file))
})
function save(name,text){
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
}
$('restore').onclick=()=>$('restoreFile').click()
$('restoreFile').onchange=e=>{
 const file=e.target.files[0];if(!file)return
 run(async()=>{
  let data
  try{data=JSON.parse(await file.text());if(data.format!=='ema-export-1'||!Array.isArray(data.rows))throw 0}catch{throw Object.assign(Error('Fichier non reconnu.'),{expected:true})}
  finally{e.target.value=''}
  let total=0
  for(const old of data.characters){
   const c=all().find(c=>c.cid===old.cid);if(!c)continue // only characters authorised in this profile
   const rows=data.rows.filter(r=>r.character===old.id&&['trades','closed'].includes(r.mode)).map(({mode,ref,date,buy,type,location,total,left,price})=>({mode,ref,date,buy,type,location,total,left,price}))
   for(let n=0;n<rows.length;n+=3000)total+=(await api('restore',{id:c.id,rows:rows.slice(n,n+3000)})).restored
  }
  await loadBook()
  return t('Lignes restaurées')+' : '+total.toLocaleString(lang)
 })
}
$('accounts').onchange=()=>{page=0;$('characters').value='';draw()};$('characters').onchange=()=>{page=0;draw()}
$('lang').onchange=e=>{if(profile)run(()=>api('language',{lang:e.target.value}));else{lang=e.target.value;$('status').textContent='';draw()}}
draw()
run(async()=>{
 if(!callback){await api('profile');return}
 const state=query.get('state')
 const nonce=sessionStorage.getItem(attemptKey(state))?.split(':')[1]
 sessionStorage.removeItem(attemptKey(state))
 if(!state)throw Error(query.get('error')==='access_denied'?reasons.denied:invalid)
 let d
 try{
  d=await api('finish',{code:query.get('code'),state,nonce,denied:query.get('error')==='access_denied'})
 }finally{
  if(!profile)await api('profile').catch(()=>{})
 }
 if(d.ticket){
  manage=true
  if(d.reuse&&!await ask(t('Ce compte existe déjà. Y ajouter le personnage ?')+'\n'+d.name+' → '+d.label))return
  if(d.external){
   if(!await ask(d.name+' → '+d.label+'\n\n'+t('Ce personnage a déjà un profil. Synchroniser ses données ici sans fusionner les profils ? La connexion avec ce personnage continuera d’ouvrir son profil initial.')))return
  }else if(!await ask(t('Confirmer le rattachement')+'\n'+d.name+' → '+d.label+'\n\n'+t('Chaque personnage lié donne accès à tout le profil. Autorisez uniquement vos propres personnages chez CCP.')))return
  d=await api('confirm',{ticket:d.ticket,syncOnly:!!d.external})
 }
 $('accounts').value='';$('characters').value=''
 if(d.added){await api('sync',{id:d.added});await loadBook()}
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
