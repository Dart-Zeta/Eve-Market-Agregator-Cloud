// Player page. Texts come from texts.js, data from /api/ema. The session cookie is not readable here.
const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search),callback=location.pathname==='/callback'
if(callback)history.replaceState(null,'','/')
for(const k of ['emaPlayer'])sessionStorage.removeItem(k) // left by the previous version
let lang=(Object.hasOwn(labels,sessionStorage.lang)?sessionStorage.lang:null)||Object.keys(labels).find(l=>l.split('-')[0]===navigator.language.split('-')[0])||'en'
let profile=null, busy=false
// Nothing is known before the first answer: neither the sign-in screen nor the profile is shown.
let loading=true, failed=false
const demo=window.emaDemo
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
let book=null,page=0,sortBy='date',direction=-1,feesPage=0,feesPushed=false
// One address per screen, so the browser's back button and the administration return to it.
const screens={open:['goOpen','Ordres en cours'],all:['goAll','Tous les ordres'],trades:['goTrades','Exécutions'],stock:['goStock','Stocks'],accounts:['goAccounts','Comptes EVE']}
let screen='open',feesOpen=false
function readAddress(){
 const [name,sub]=location.hash.slice(1).split('/')
 screen=Object.hasOwn(screens,name)?name:'open'
 feesOpen=sub==='fees'
}
readAddress()
const size=50
let serverStock=false
const filters=['side','period','state','find']
// Ticked categories and items. Null means all, including what a later import brings.
const picked={category:null,itemType:null}
const textSort=(a,b)=>a.localeCompare(b,lang,{numeric:true,sensitivity:'base'})
function fromUTC(period,now=new Date()){
 const y=now.getUTCFullYear(),m=now.getUTCMonth(),d=now.getUTCDate()
 if(period==='day')return Date.UTC(y,m,d)
 if(period==='week')return Date.UTC(y,m,d-(now.getUTCDay()+6)%7)
 if(period==='month')return Date.UTC(y,m,1)
 if(period==='year')return Date.UTC(y,0,1)
 return 0
}
// Search ignores case and accents.
const plain=x=>x.toLocaleLowerCase(lang).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function resetFilters(){
 for(const id of ['accounts','characters',...filters])$(id).value=''
 for(const id in picked){picked[id]=null;closePanel(id)}
 page=0
}
function switchScreen(){
 const manage=screen==='accounts'
 document.body.classList.toggle('connected',!!profile||loading||failed)
 $('book').hidden=manage||!book
 $('management').hidden=!manage
 $('screenTitle').textContent=t(screens[screen][1])
 if(profile)sessionStorage.screen=screen
 $('menu').setAttribute('aria-label',t('Menu'))
 for(const [name,[id]] of Object.entries(screens))if(name===screen)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')
}
// Public names, in English for every language: local catalogue first, then CCP names, kept in this browser.
let catalogue={types:{},cats:{},stations:{}},catalogueReady=false,known={}
if(!demo)try{known=JSON.parse(localStorage.emaNames||'{}')}catch{}
async function loadCatalogue(){
 if(catalogueReady)return
 const get=async(name,empty)=>{try{const r=await fetch('/catalogue/'+name+'.json');if(r.ok)return await r.json()}catch{}return empty}
 const [words,stations]=await Promise.all([get('en',{types:{},cats:{}}),get('stations',{})])
 catalogueReady=Object.keys(words.types).length>0&&Object.keys(stations).length>0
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
 if(missing.length&&!demo)try{localStorage.emaNames=JSON.stringify(known)}catch{}
 data.types={};data.places={}
 for(const x of types){const c=catalogue.types[x];data.types[x]=c?[c[0],c[1],catalogue.cats[c[1]]||'']:[known[x]||'#'+x,null,'']}
 for(const x of places)data.places[x]=catalogue.stations[x]||known[x]||'#'+x
 data.ready=!types.size||[...types].some(x=>catalogue.types[x]||known[x])
}
async function loadBook(){
 const extras=await api('extras')
 for(let next=extras.next;next!=null;){const part=await api('extras',{from:next});for(const f of part.fees)extras.fees.push(f);next=part.next}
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
 const data={rows,fees:extras.fees,clients:{}}
 for(let from=0;from!=null;){const part=await api('clients',{from});for(const [c,n,...who] of part.clients)(data.clients[c]??=[])[n]=who;from=part.next}
 // Assets use the same table: total is the quantity held.
 for(const [character,type,location,quantity] of extras.stock)rows.push({mode:'stock',ref:'',character,date:'',buy:false,type,location,total:quantity,left:0,price:0})
 await nameEverything(data)
 book=data
 page=0
 renderBook()
}
function partialMessage(c){
 const keys={orders:'Ordres en cours',orders_history:'Ordres clôturés',wallet_transactions:'Exécutions',wallet:'Portefeuille',wallet_journal:'Taxes et frais',assets:'Stocks'}
 return c.name+' · '+t('Import incomplet')+' · '+c.failures.map(x=>t(keys[x.slice(4,x.lastIndexOf('_'))]||'Données à vérifier dans Comptes EVE')+' ['+x+']').join(', ')
}
// Amounts are rounded for display only. A small unit price keeps its decimals, or it would mislead.
const exact=v=>v.toLocaleString(lang,{maximumFractionDigits:2,useGrouping:'always'})
const count=v=>v.toLocaleString(lang,{useGrouping:'always'})
function amount(v,unit){
 const size=Math.abs(v),digits=unit&&size<10?2:0,show=x=>x.toLocaleString(lang,{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:'always'})
 return size&&size<(digits?0.005:0.5)?'< '+show(digits?0.01:1):show(v)
}
const stateNames={open:'En cours',done:'Entièrement exécuté',cancelled:'Annulé',expired:'Expiré',unknown:'Clôturé, issue inconnue'}
function stateOf(r){
 // An open order past its duration left the market after the last import.
 if(r.mode==='open')return r.days&&Date.parse(r.date)+r.days*86400000<Date.now()?'unknown':'open'
 return r.left===0?'done':['cancelled','expired'].includes(r.state)?r.state:'unknown'
}
// One line per order. CCP refreshes the two lists at different times: a known outcome wins.
function ordersOf(rows){
 const all=new Map()
 for(const r of rows)if(r.mode==='open'||r.mode==='closed'){
  const key=r.character+'/'+r.ref,x={...r,state:stateOf(r)},known=all.get(key)
  if(!known||(r.mode==='closed'?x.state!=='unknown':known.state==='unknown'))all.set(key,x)
 }
 return [...all.values()]
}
const itemFilter=()=>['side','find'].some(id=>$(id).value.trim())||Object.values(lists).some(l=>l.length&&!l.every(i=>i.on))
// Clients of a line: one per person, largest quantity first. Null when no client is known.
const clientCache=new WeakMap()
function clientsOf(r){
 if(clientCache.has(r))return clientCache.get(r)
 const list=book.clients[r.character]||[],people=new Map(),done=r.total-r.left
 let known=0
 for(const [n,quantity,guess] of r.mode==='trades'?(r.client==null?[]:[[r.client,r.total,0]]):r.clients||[]){
  const who=n==null?null:list[n]
  if(!who)continue
  const x=people.get(who[0])||{name:who[1]||'#'+who[0],corporation:who[3]||'',quantity:0,guess:false}
  x.quantity+=quantity;x.guess||=!!guess;known+=quantity
  people.set(who[0],x)
 }
 const out={people:[...people.values()].sort((a,b)=>b.quantity-a.quantity),missing:Math.max(0,done-known),done}
 clientCache.set(r,out)
 return out
}
function clientCell(td,r){
 const {people:[first,...others],missing,done}=r.clients
 if(!first){td.textContent=done?t('Non déterminé'):'—';return}
 const guess=[first,...others].some(x=>x.guess),name=first.name+(others.length?' + '+count(others.length):'')
 td.textContent=''
 if(others.length||missing||guess){
  const b=node(td,'button',name,()=>ask([r.item+' · '+t('Clients'),...r.clients.people.map(x=>x.name+(x.corporation&&x.corporation!==x.name?' · '+x.corporation:'')+'\n'+t('Quantité')+' : '+count(x.quantity)+(x.guess?' · '+t('estimé'):'')),
   ...(missing?[t('Non déterminé')+'\n'+t('Quantité')+' : '+count(missing)]:[]),
   ...(guess?[t('Estimé : CCP ne relie pas les transactions aux ordres. EMA a retenu l’ordre le plus proche.')]:[])].join('\n\n'),{notice:true}))
  b.className='link'
 }else td.textContent=name
 node(td,'span',[first.corporation!==first.name&&first.corporation,guess&&t('estimé')].filter(Boolean).join(' · '))
}
function chosenPeople(){
 const people=new Map()
 for(const a of profile.accounts)for(const c of a.characters)
  if((!$('accounts').value||a.id==$('accounts').value)&&(!$('characters').value||c.id==$('characters').value))
   people.set(c.id,{...c,account:a.label})
 return people
}
// CCP does not link a fee to an item or a place: fees only follow the character and period filters.
function chosenFees(people,start){return book.fees.filter(f=>f.amount<0&&people.has(f.character)&&Date.parse(f.date)>=start)}
function renderTotals(trades,people,start){
 const box=$('totals');box.replaceChildren();box.hidden=screen==='stock'
 if(box.hidden)return
 const sum=side=>trades.reduce((v,r)=>v+(r.buy===side?r.value:0),0)
 const buy=sum(true),sell=sum(false),fees=chosenFees(people,start).reduce((v,f)=>v-f.amount,0),partial=itemFilter()
 function card(cls,name,icon,value,detail){
  const el=node(box,'div','');el.className=cls
  const head=node(el,'p',t(name));head.className='row';node(head,'i',icon).setAttribute('aria-hidden','true')
  const b=node(el,'b',value==null?'—':amount(value));if(value!=null){b.title=exact(value);node(b,'small','ISK')}
  node(el,'span',t(detail))
  return el
 }
 card('buy','Total des achats','↙',buy,'Achats effectivement réalisés')
 card('sell','Total des ventes','↗',sell,'Ventes effectivement réalisées')
 const el=card('fee','Frais et taxes','−',fees,partial?'Tous objets et lieux':'Prélèvements réels du journal')
 // The CCP journal starts later than the transactions: say so, the net gain is then too high.
 const first=(rows)=>{const m=new Map();for(const r of rows)if(people.has(r.character)&&!(m.get(r.character)<=r.date))m.set(r.character,r.date);return m}
 const known=first(book.fees),used=first(trades),sold=new Set(trades.filter(r=>!r.buy).map(r=>r.character))
 const late=[...used].filter(([c,d])=>known.has(c)&&Date.parse(known.get(c))-Date.parse(d)>86400000).map(([c])=>c)
 // A sale carries a tax, so a seller without any fee is a gap. Immediate purchases carry none.
 const absent=[...sold].filter(c=>!known.has(c)),names=l=>l.map(c=>people.get(c).name).join(', '),note=x=>{node(el,'span',x).className='note'}
 if(absent.length)note(t('Frais absents pour')+' '+names(absent))
 if(late.length)note(t('Frais disponibles depuis le')+' '+new Date(late.map(c=>known.get(c)).sort().at(-1)).toLocaleDateString(lang,{timeZone:'UTC'})+(late.length<people.size?' · '+names(late):''))
 if(!fees&&!absent.length&&!late.length)note(t('Aucun prélèvement enregistré'))
 const link=node(el,'button',t('Voir les prélèvements')+' →');link.className='link';link.id='showFees'
 link.onclick=()=>{feesPage=0;feesPushed=true;location.hash=screen+'/fees'}
 const net=card('net','Gain net','±',partial?null:sell-buy-fees,partial?'Non calculable avec ce filtre : les frais ne sont pas liés à un objet.':'Ventes − achats − frais et taxes')
 if(!partial&&sell-buy-fees<0)net.classList.add('loss')
 net.title=t('Un stock acheté et pas encore vendu compte comme une dépense.')
}
// Counters of the orders listed, all pages included.
function renderCounters(rows,all){
 const box=$('counters');box.replaceChildren();box.hidden=!['open','all'].includes(screen)
 if(box.hidden)return
 const tile=(cls,name,value,title)=>{const el=node(box,'div','');el.className=cls;node(el,'span',t(name));node(el,'b',value);if(title)el.title=title}
 const some=test=>count(rows.filter(test).length),places=[...new Set(rows.map(r=>r.location))].map(x=>book.places[x]||'#'+x),names=[...new Map(rows.map(r=>[r.character,r.person])).values()]
 tile('','Ordres',count(rows.length)+(rows.length<all?' / '+count(all):''))
 tile('buy','Achats',some(r=>r.buy));tile('sell','Ventes',some(r=>!r.buy))
 tile('','dont exécutions partielles',some(r=>r.left>0&&r.left<r.total))
 tile('','Personnages',count(names.length),names.join('\n'));tile('','Hubs',count(places.length),places.sort(textSort).slice(0,40).join('\n')+(places.length>40?'\n…':''))
}
// Multiple selection: a button and a panel of check boxes. lists holds what each panel can show now.
const lists={category:[],itemType:[]},words={category:['Toutes les catégories','Catégories','Aucune catégorie sélectionnée'],itemType:['Tous les objets','Objets','Aucun objet sélectionné']}
let everything={category:[],itemType:[]}
function choices(id,all,visible){
 everything[id]=all.map(i=>i.id)
 lists[id]=visible.map(i=>({...i,on:!picked[id]||picked[id].has(i.id)}))
 const on=lists[id].filter(i=>i.on),[every,some,none]=words[id]
 $(id).textContent=on.length===lists[id].length?t(every):!on.length?t(none):on.length===1?on[0].name:t(some)+' : '+count(on.length)
}
function closePanel(id,focus){
 if($(id+'Panel').hidden)return
 $(id+'Panel').hidden=true;$(id).setAttribute('aria-expanded','false');if(focus)$(id).focus()
}
function pick(id,ids,on){
 const now=picked[id]||new Set(everything[id])
 for(const x of ids)if(on)now.add(x);else now.delete(x)
 picked[id]=everything[id].every(x=>now.has(x))?null:now
 page=0;renderBook()
 for(const box of $(id+'Panel').querySelectorAll('input[type=checkbox]'))box.checked=!picked[id]||picked[id].has(+box.value)
}
function openPanel(id){
 const panel=$(id+'Panel');panel.replaceChildren()
 const top=node(panel,'div','');top.className='row'
 const shown=()=>{const x=plain(find.value.trim());return lists[id].filter(i=>!x||plain(i.name).includes(x))}
 node(top,'button',t('Tout sélectionner'),()=>pick(id,shown().map(i=>i.id),true))
 node(top,'button',t('Tout désélectionner'),()=>pick(id,shown().map(i=>i.id),false))
 const find=node(panel,'input','');find.type='search';find.autocomplete='off';find.placeholder=t('Rechercher');find.setAttribute('aria-label',t('Rechercher'))
 const box=node(panel,'div','');box.className='ticks'
 const fill=()=>{
  box.replaceChildren()
  for(const i of shown()){
   const line=node(box,'label',''),tick=node(line,'input','');tick.type='checkbox';tick.value=i.id;tick.checked=i.on
   tick.onchange=()=>pick(id,[i.id],tick.checked);line.append(i.name)
  }
  if(!box.childElementCount)node(box,'p',t('Aucun résultat'))
 }
 find.oninput=fill;fill()
 panel.hidden=false;$(id).setAttribute('aria-expanded','true')
 // Opens towards the inside of the window.
 panel.classList.toggle('left',$(id).getBoundingClientRect().left+panel.offsetWidth>innerWidth-12)
 find.focus()
}
for(const id in picked){
 $(id).onclick=()=>{if($(id+'Panel').hidden)openPanel(id);else closePanel(id)}
 $(id).parentNode.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$(id+'Panel').hidden){e.preventDefault();closePanel(id,true)}})
 document.addEventListener('pointerdown',e=>{if(!$(id).parentNode.contains(e.target))closePanel(id)})
 $(id).parentNode.addEventListener('focusout',e=>{if(e.relatedTarget&&!$(id).parentNode.contains(e.relatedTarget))closePanel(id)})
}
const feeNames={brokers_fee:'Courtage et modifications d’ordres',transaction_tax:'Taxes de vente',market_provider_tax:'Taxe du fournisseur de marché',market_security_tax:'Taxe de sécurité du marché (SCC)'}
function table(id,columns){
 const row=$(id).tHead.rows[0],body=$(id).tBodies[0];row.replaceChildren();body.replaceChildren()
 for(const [name,cls,other] of columns)node(row,'th',t(name)+(cls?' · ISK':'')).className=cls||other||''
 return cells=>{const tr=node(body,'tr','');cells.forEach(([value,...details],i)=>{const td=node(tr,'td',value);td.dataset.label=t(columns[i][0]);td.className=columns[i][1]||columns[i][2]||'';for(const d of details)if(d)node(td,'span',d)});return tr}
}
function renderFees(){
 const box=$('fees')
 if(!feesOpen||!profile||!book||screen==='accounts'||screen==='stock'){if(box.open)box.close();return}
 const people=chosenPeople(),rows=chosenFees(people,fromUTC($('period').value)).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0)
 const text=id=>$(id).selectedOptions[0]?.textContent
 $('feesScope').textContent=[text('accounts'),text('characters'),text('period'),t('Tous objets et lieux')].join(' · ')+'. '+t('Seuls les débits sont comptés. Les cumuls couvrent toutes les pages.')
 const type=table('feeTypes',[['Nature'],['Prélèvements','','num'],['Cumul','num']])
 for(const [kind,name] of Object.entries(feeNames)){
  const own=rows.filter(f=>f.kind===kind),total=own.reduce((v,f)=>v-f.amount,0)
  type([[t(name),kind],[count(own.length)],[amount(total)]]).lastChild.title=exact(total)
 }
 const pages=Math.max(1,Math.ceil(rows.length/size));feesPage=Math.min(feesPage,pages-1)
 const line=table('feeRows',[['Date'],['Personnage'],['Nature'],['Débit','num']]),days=new Intl.DateTimeFormat(lang,{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'})
 for(const f of rows.slice(feesPage*size,(feesPage+1)*size)){
  const person=people.get(f.character),at=new Date(f.date)
  line([[days.format(at),at.toISOString().slice(11,19)+' EVE Time'],[person.name,person.account],[t(feeNames[f.kind]||f.kind),f.kind+' · ID '+f.ref,f.note],[amount(-f.amount)]]).lastChild.title=exact(-f.amount)
 }
 $('feesPager').hidden=pages===1;$('feesNo').textContent=(feesPage+1)+' / '+pages
 $('feesPrev').disabled=!feesPage;$('feesNext').disabled=feesPage===pages-1
 if(!box.open)box.showModal()
}
function renderBook(){
 if(!profile||screen==='accounts'||!book)return
 const people=chosenPeople(),trade=screen==='trades',stock=screen==='stock',every=screen==='all'
 const types=new Map(),cats=new Map()
 for(const [id,[name,cat,category]] of Object.entries(book.types)){
  types.set(+id,{id:+id,name,cat:cat??0,category})
  cats.set(cat??0,{id:cat??0,name:cat==null?t('Sans catégorie'):category||'#'+cat})
 }
 for(const r of book.rows)if(!types.has(r.type))types.set(r.type,{id:r.type,name:'#'+r.type,cat:0,category:''})
 const byName=(a,b)=>textSort(a.name,b.name)
 const allTypes=[...types.values()].sort(byName),allCats=[...cats.values()].sort(byName)
 choices('category',allCats,allCats)
 choices('itemType',allTypes,allTypes.filter(i=>!picked.category||picked.category.has(i.cat)))
 const wanted=new Set(lists.itemType.filter(i=>i.on).map(i=>i.id))
 const start=fromUTC($('period').value),side=$('side').value,search=plain($('find').value.trim()),state=$('state').value
 function select(list,mode){
  const out=[]
  for(const r of list){
   const person=people.get(r.character),item=types.get(r.type)
   if(!person||mode!=='stock'&&(Date.parse(r.date)<start||(side&&r.buy!==(side==='buy'))))continue
   if(!wanted.has(r.type))continue
   const place=book.places[r.location]||'#'+r.location
   const clients=mode==='stock'?null:clientsOf(r)
   if(search&&!plain([item.name,r.type,item.category,place,r.location,person.name,person.account,r.ref,...(clients?clients.people.flatMap(x=>[x.name,x.corporation]):[])].join(' ')).includes(search))continue
   const quantity=mode==='open'?r.left:r.total-r.left
   out.push({...r,person:person.name,account:person.account,item:item.name,category:item.category,place,quantity,value:quantity*r.price,clients,client:clients?.people[0]?.name||''})
  }
  return out
 }
 const orders=book.orders??=ordersOf(book.rows),trades=select(book.trades??=book.rows.filter(r=>r.mode==='trades'),'trades')
 const source=trade?book.trades:stock?book.rows.filter(r=>r.mode==='stock'):every?orders:orders.filter(r=>r.state==='open')
 const rows=(trade?trades:select(source,screen)).filter(r=>!every||!state||r.state===state)
 renderTotals(trades,people,start)
 $('stateFilter').hidden=!every
 $('side').disabled=$('period').disabled=stock
 $('basis').textContent=stock?'':t(trade?'Date et prix de chaque transaction':'Date d’émission et prix de l’ordre')+' · EVE Time'
 const rest=side=>amount(rows.reduce((v,r)=>v+(r.buy===side?r.value:0),0))
 $('remaining').textContent=''
 if(screen==='open'){
  $('remaining').append(t('Valeur restante')+' · ISK : ');node($('remaining'),'span',t('Achats')+' '+rest(true)).className='buy'
  $('remaining').append(' · ');node($('remaining'),'span',t('Ventes')+' '+rest(false)).className='sell'
 }
 const own=source.filter(r=>people.has(r.character))
 renderCounters(rows,own.length)
 $('matches').hidden=!$('counters').hidden;$('matches').textContent=count(rows.length)+' / '+count(own.length)
 const warnings=[]
 if(!book.ready)warnings.push(t('Catalogue indisponible'))
 for(const person of people.values())if(person.status==='partial')warnings.push(partialMessage(person));if([...people.values()].some(p=>p.status&&p.status!=='partial'))warnings.push(t('Données à vérifier dans Comptes EVE'))
 $('orderWarning').hidden=!warnings.length;$('orderWarning').textContent=warnings.join(' · ')
 const columns=stock?[['item','Type d’objet'],['person','Personnage'],['place','Lieu'],['quantity','Quantité']]:[['date',trade?'Date':'Émission'],['buy','Sens'],['item','Type d’objet'],['person','Personnage'],['place','Lieu'],
  ...(every?[['stateName','État']]:[]),['quantity',trade?'Quantité':every?'Exécuté / initial':'Restant / initial'],['price','Prix unitaire'],['value',screen==='open'?'Valeur restante':'Montant'],['client','Client']]
 if(every)for(const r of rows)r.stateName=t(stateNames[r.state])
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
  if(stock){cell(count(r.quantity),'','num');continue}
  if(every)cell(r.stateName)
  cell(count(r.quantity)+(trade?'':' / '+count(r.total)),'','num')
  cell(amount(r.price,true),'','num').title=exact(r.price)
  cell(amount(r.value),'','num').title=exact(r.value)
  clientCell(cell('','','client'),r)
 }
 $('empty').hidden=rows.length>0;$('empty').replaceChildren()
 if(!rows.length){
  const none=Object.keys(lists).find(id=>lists[id].length&&!lists[id].some(i=>i.on)),chosen=['characters','accounts'].find(id=>$(id).value)
  node($('empty'),'p',none?t(words[none][2]):own.length?t('Aucun résultat avec ces filtres'):t({open:'Aucun ordre en cours',all:'Aucun ordre enregistré',trades:'Aucune exécution enregistrée',stock:'Aucun stock enregistré'}[screen])+(chosen?' · '+$(chosen).selectedOptions[0].textContent:''))
  if(none||own.length)node($('empty'),'button',t('Réinitialiser'),()=>$('reset').click())
  else if(screen==='open'&&book.trades.some(r=>people.has(r.character)))node($('empty'),'button',t('Voir les exécutions'),()=>{location.hash='trades'})
 }
 $('pager').hidden=pages===1
 $('pageNo').textContent=(page+1)+' / '+pages
 $('prev').disabled=!page;$('next').disabled=page===pages-1
 document.querySelector('#book .gridWrap').scrollTop=0
}
for(const [name,[id]] of Object.entries(screens))$(id).onclick=()=>{location.hash=name}
window.onhashchange=()=>{const before=screen;readAddress();if(before!==screen)page=0;draw()}
$('retry').onclick=()=>location.reload()
function closeFees(){
 if(!feesOpen)return
 if(feesPushed)history.back()
 else{history.replaceState(null,'','#'+screen);readAddress();draw()}
 feesPushed=false
}
$('feesClose').onclick=closeFees
$('fees').addEventListener('cancel',e=>{e.preventDefault();closeFees()})
$('feesPrev').onclick=()=>{feesPage--;renderFees()}
$('feesNext').onclick=()=>{feesPage++;renderFees()}
$('reset').onclick=()=>{resetFilters();draw()}
$('prev').onclick=()=>{page--;renderBook()}
$('next').onclick=()=>{page++;renderBook()}
let typing
for(const key of filters)$(key).addEventListener(key==='find'?'input':'change',()=>{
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
 $('login').hidden=!!profile||loading||failed;$('retry').hidden=!(failed||profile&&!book&&!busy);$('admin').hidden=!profile?.admin;$('profile').hidden=!profile
 switchScreen()
 $('list').replaceChildren()
 if(!profile)return
 options('accounts','Tous les comptes',profile.accounts)
 const visible=profile.accounts.filter(a=>!$('accounts').value||a.id==$('accounts').value)
 options('characters','Tous les personnages',visible.flatMap(a=>a.characters))
 renderBook();renderFees()
 if(screen!=='accounts')return
 const shown=visible.flatMap(a=>a.characters).filter(c=>(!$('characters').value||c.id==$('characters').value)&&c.balance!=null)
 $('wallet').textContent='';if(shown.length){const v=shown.reduce((v,c)=>v+c.balance,0);$('wallet').append(t('Portefeuille total')+' : ');node($('wallet'),'b',amount(v)+' ISK').title=exact(v)}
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
    const line=node(el,'p','')
    for(const [k,v] of [['Stocks','assets'],['Achats','buy'],['Ventes','sell']]){if(line.childNodes.length)line.append('  ·  ');node(line,'span',t(k)+' '+(c.counts?.[v]==null?'—':count(c.counts[v]))).className=v}
    node(el,'p',t('Portefeuille')+' '+(c.balance==null?'—':amount(c.balance))+' ISK').title=c.balance==null?'':exact(c.balance)
    if(c.synced)node(el,'p',t('Dernier import')+' · '+new Date(c.synced*1000).toLocaleString(lang,{timeZone:'UTC'})+' EVE Time')
   }
   if(c.status==='partial')node(el,'p',partialMessage(c));else if(c.status)node(el,'p',t({transfer:'Personnage transféré. Accès suspendu.',revoked:'Autorisation expirée. Ajoutez à nouveau ce personnage.',error:'Échec ESI. Dernières données conservées.'}[c.status]))
   if(!['transfer','revoked'].includes(c.status))node(el,'button',t('Import des données'),()=>run(async()=>{await api('sync',{id:c.id});await loadBook()}))
   if(!c.current)node(el,'button',t('Retirer'),async()=>{if(await ask(c.name+'\n\n'+t('Retirer ce personnage et son historique de ce profil ? Cette action est irréversible.'),{danger:true}))run(async()=>{await api('unlink',{id:c.id});await loadBook()})})
  }
  node(block,'button',t('Ajouter un personnage'),()=>start({account:a.id}))
 }
}
function clearSession(){
 book=null;resetFilters();delete sessionStorage.screen
 if($('fees').open)$('fees').close()
 history.replaceState(null,'','/');readAddress()
 for(const key of ['lines','itemType','category','itemTypePanel','categoryPanel','counters','columns','matches','basis','remaining','wallet','orderWarning'])$(key).replaceChildren()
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
 if(demo)return received(await demo(action,params),action)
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
 return received(d,action)
}
async function received(d,action){
 if(d.accounts){
  lang=d.lang;profile=d;loading=failed=false
  if(!book)draw() // the menu does not wait for the orders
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
 return [t('Import terminé.'),...notes].join(' ')
})
$('logoutAll').onclick=()=>run(async()=>{await api('logout-all');clearSession()})
$('remove').onclick=async()=>{
 if(await ask(t('Supprimer définitivement le profil et tout son historique ? Exportez d’abord vos données si vous souhaitez les garder.'),{danger:true}))run(async()=>{await api('delete',{confirm:true});clearSession();return t('Terminé.')})
}
$('privacy').onclick=()=>ask(['EMA enregistre le nom, l’identifiant et l’autorisation de lecture de vos personnages, leurs soldes, ordres, transactions, frais de marché et stocks. Aucun mot de passe n’est demandé ni conservé.',
 'Pour chaque transaction, EMA conserve aussi le nom public et la corporation du client ou du vendeur, chiffrés. Vous seul les voyez dans EMA.',
 'Ces données servent uniquement à afficher votre suivi commercial. Elles ne sont ni vendues, ni montrées aux autres joueurs.',
 'L’administrateur du site voit le nom des comptes et des personnages, les connexions et la date des mises à jour. Il peut effacer un historique. Ses écrans n’affichent ni ordres, ni prix, ni soldes.',
 'Elles sont stockées à Francfort, en Allemagne. L’hébergeur, Vercel, est une société américaine.',
 'Un seul cookie, indispensable à la connexion, est utilisé. Il expire après huit heures.',
 'Un import automatique régulier peut lire vos personnages si vous avez utilisé EMA au cours des 60 derniers jours.',
 'Vous pouvez exporter vos données, retirer un personnage ou supprimer votre compte à tout moment depuis « Comptes EVE ». La suppression retire aussi l’autorisation chez CCP.'].map(t).join('\n\n'),{notice:true})
const whoIs=(r,n)=>n==null?null:book.clients[r.character]?.[n]||null
$('export').onclick=()=>run(async()=>{
 await loadBook()
 const characters=all().map(({id,cid,name,balance,synced})=>({id,cid,name,balance,synced}))
 const file={format:'ema-export-1',date:new Date().toISOString(),accounts:profile.accounts.map(a=>({label:a.label,characters:a.characters.map(c=>c.cid)})),characters,
  rows:book.rows.filter(r=>r.mode!=='stock').map(({client,clients,...r})=>({...r,...(client!=null&&whoIs(r,client)?{who:whoIs(r,client)}:{}),...(clients?{clients:clients.map(([n,quantity,guess])=>({who:whoIs(r,n),quantity,estimated:!!guess}))}:{}),item:book.types[r.type]?.[0],place:book.places[r.location]})),fees:book.fees,stock:book.rows.filter(r=>r.mode==='stock').map(r=>({character:r.character,type:r.type,item:book.types[r.type]?.[0],location:r.location,quantity:r.total}))}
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
   const rows=data.rows.filter(r=>r.character===old.id&&['trades','closed'].includes(r.mode)).map(({mode,ref,date,buy,type,location,total,left,price,state,was,range,who})=>({mode,ref,date,buy,type,location,total,left,price,state,was,range,who:who?.[1]&&who[3]?who:undefined}))
   for(let n=0;n<rows.length;n+=2000)total+=(await api('restore',{id:c.id,rows:rows.slice(n,n+2000)})).restored
  }
  await loadBook()
  return t('Lignes restaurées')+' : '+count(total)
 })
}
$('accounts').onchange=()=>{page=0;$('characters').value='';draw()};$('characters').onchange=()=>{page=0;draw()}
$('lang').onchange=e=>{if(profile)run(()=>api('language',{lang:e.target.value}));else{lang=e.target.value;$('status').textContent='';draw()}}
draw()
run(async()=>{
 if(!callback){
  try{await api('profile')}catch(e){failed=!e.expected;throw e}
  finally{loading=false}
  return
 }
 try{await signedIn()}finally{loading=false}
})
async function signedIn(){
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
  history.replaceState(null,'','#accounts');readAddress()
  if(d.reuse&&!await ask(t('Ce compte existe déjà. Y ajouter le personnage ?')+'\n'+d.name+' → '+d.label))return
  if(d.external){
   if(!await ask(d.name+' → '+d.label+'\n\n'+t('Ce personnage a déjà un profil. Synchroniser ses données ici sans fusionner les profils ? La connexion avec ce personnage continuera d’ouvrir son profil initial.')))return
  }else if(!await ask(t('Confirmer le rattachement')+'\n'+d.name+' → '+d.label+'\n\n'+t('Chaque personnage lié donne accès à tout le profil. Autorisez uniquement vos propres personnages chez CCP.')))return
  d=await api('confirm',{ticket:d.ticket,syncOnly:!!d.external})
 }
 $('accounts').value='';$('characters').value=''
 if(d.added){await api('sync',{id:d.added});await loadBook()}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
