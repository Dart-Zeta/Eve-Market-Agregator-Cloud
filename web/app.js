// Player page. Texts come from texts.js, data from /api/ema. The session cookie is not readable here.
const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search),callback=location.pathname==='/callback'
if(callback)history.replaceState(null,'','/')
for(const k of ['emaPlayer'])sessionStorage.removeItem(k) // left by the previous version
// English first, whatever the browser speaks. A language already chosen here is kept.
const chosenLanguage=()=>{let x;try{x=localStorage.emaLang}catch{}x||=sessionStorage.lang;return Object.hasOwn(labels,x)?x:'en'}
let lang=chosenLanguage()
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
// Order of the two lists: open orders by latest execution, history by date of the order.
const sorting={open:{by:'last',way:-1},all:{by:'date',way:-1}}
let book=null,page=0,feesPage=0,feesPushed=false
// Name of the administrator's character in the game, public at their request.
const administrator='Dart Ofrez'
// Chat channel of the players, in the game. Its name is never translated.
const channel='EMA cloud'
// One address per screen, so the browser's back button and the administration return to it.
const screens={summary:['goSummary','Synthèse'],open:['goOpen','Ordres en cours'],all:['goAll','Historique'],analysis:['goAnalysis','Analyse'],ranking:['goRanking','Palmarès'],stock:['goStock','Mes stocks'],containers:['goContainers','Par rangement'],review:['goReview','Analyse du stock'],valuation:['goValuation','Valorisation'],map:['goMap','Carte'],balance:['goBalance','Bilan'],treasury:['goTreasury','Trésorerie'],centres:['goCentres','Centres de profit'],gains:['goGains','Bénéfice par objet'],forecast:['goForecast','Prévision'],accounts:['goAccounts','Comptes EVE'],about:['goAbout','À propos'],news:['goNews','Nouveautés'],feedback:['goFeedback','Feedback'],more:['goMore','Plus']}
let screen='summary',feesOpen=false
const isBrief=name=>name==='summary',onBook=['summary','open','all','analysis','ranking'],onFinance=['balance','treasury','centres','gains','forecast'],beta=['containers','gains']
// Today's sales first on the summary, everything elsewhere: each keeps its own choice of side and period.
const firstChoice=brief=>brief?{side:'sell',period:'day'}:{side:'',period:''}
let otherChoice=firstChoice(false)
// Until the player picks a period, the summary shows today when something was sold, the whole history otherwise.
let ownPeriod=false
const soldToday=people=>{const day=startOf('day');return (book.trades??=book.rows.filter(r=>r.mode==='trades')).some(r=>!r.buy&&people.has(r.character)&&Date.parse(r.date)>=day)}
function readAddress(){
 const [name,sub]=location.hash.slice(1).split('/')
 const before=screen
 // The list of the other screens only exists in the phone view.
 screen=Object.hasOwn(screens,name)&&(name!=='more'||!profile||phone.on())?name:'summary'
 if(isBrief(before)!==isBrief(screen))for(const id in otherChoice){const now=$(id).value;$(id).value=otherChoice[id];otherChoice[id]=now}
 feesOpen=sub==='fees'
}
for(const [id,x] of Object.entries(firstChoice(true)))$(id).value=x
readAddress()
// Display choices, saved in the profile: time zone, rows per page, and the blocks each screen shows: categories of Mes stocks (blocks) and of Valorisation (worthShown), places of Valorisation (worthSpots) and hubs of the profit centres (hubs).
const firstBlocks=[6,7,8,18,25]
// Older choices hold -1, the total, which always shows now. Without any category but the unknown one (0), the usual blocks come back.
const realBlocks=list=>{const own=(list||[]).filter(x=>x!==-1);return own.some(x=>x)?own:null}
const firstHubs=[60003760,60008494,60011866,60004588,60005686],display=['blocks','hubs','worthShown','worthSpots']
const usual={blocks:firstBlocks,hubs:firstHubs,worthShown:firstBlocks,worthSpots:firstHubs}
let prefs={rows:10,blocks:null,hubs:null,worthShown:null,worthSpots:null,zone:null,forecast:'own'},saving=0
function readPrefs(p){prefs={rows:p?.rows||10,blocks:realBlocks(p?.blocks),hubs:p?.hubs||null,worthShown:realBlocks(p?.worthShown),worthSpots:p?.worthSpots?.length?p.worthSpots:null,zone:p?.zone||null,forecast:p?.forecast||(p?.market?'market':'own')};setZone(prefs.zone);for(const id of display)picked[id]=new Set(prefs[id]||usual[id])}
function savePrefs(change){
 Object.assign(prefs,change);clearTimeout(saving)
 saving=setTimeout(async()=>{saving=0;try{await api('prefs',prefs)}catch(e){$('status').className='error';$('status').textContent=t(e.message)}},300)
}
const filters=['side','period','find','assetFind','worthFind','boxFind','boxName','gainFind','mapFind'],typedIn=['find','assetFind','worthFind','boxFind','boxName','gainFind','mapFind']
// Open orders: only those a competitor undercuts.
let behindOnly=false
// Ticked categories and items. Null means all, including what a later import brings.
const picked={characters:null,state:null,category:null,itemType:null,meta:null,place:null,assetCategory:null,assetGroup:null,assetMeta:null,assetPlace:null,mapCategory:null,mapItem:null,worthCategory:null,worthGroup:null,worthMeta:null,worthPlace:null,boxCategory:null,boxKind:null,boxPlace:null,gainCategory:null,...Object.fromEntries(display.map(id=>[id,new Set(usual[id])]))}
// CCP average prices, asked when the Stocks screen opens.
let prices=null,pricesAt=0,asking=false,assetPage=0,assetSort='value',assetDirection=-1
// Latest executions of the summary.
let tradesPage=0,forecastPage=0,tradesSort='date',tradesDirection=-1
const textSort=(a,b)=>a.localeCompare(b,lang,{numeric:true,sensitivity:'base'})
// Start of the current day, week, month or year in the zone of the player. 0: the whole history.
const startOf=(period,now=Date.now())=>period?zone.floor(period,now):0
// Search ignores case and accents.
const plain=x=>x.toLocaleLowerCase(lang).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function resetFilters(){
 for(const id of ['accounts',...filters])$(id).value=''
 for(const [id,x] of Object.entries(firstChoice(isBrief(screen))))$(id).value=x
 otherChoice=firstChoice(!isBrief(screen));ownPeriod=false
 // The choices of blocks and hubs are display choices, not filters.
 for(const id in picked){if(!display.includes(id))picked[id]=null;if(words[id])closePanel(id)}
 behindOnly=false;shelves.reset();for(const id in twins)closePanel(id);firstPages();ranking.clear()
}
// Back to the first page of every list.
function firstPages(){page=assetPage=tradesPage=forecastPage=0;ranking.first();pages.first()}
// A reset button is grey when the screen already shows its first choices.
const shownFilters={summary:['side','period','find','category','itemType','place'],open:['side','period','find','category','itemType','place'],all:['side','period','state','find','category','itemType','place'],analysis:['side','period','category','meta','place'],ranking:['period','find','category','itemType','place'],stock:['assetFind','assetCategory','assetGroup','assetMeta','assetPlace'],map:['mapCategory','mapItem','mapFind'],gains:['gainCategory','gainFind'],containers:['boxCategory','boxKind','boxFind','boxName','boxPlace'],valuation:['worthFind','worthCategory','worthGroup','worthMeta','worthPlace']}
function renderResets(){
 const first=firstChoice(isBrief(screen));if(isBrief(screen)&&profile&&book&&!soldToday(chosenPeople()))first.period=''
 const changed=['accounts','characters',...(shownFilters[screen]||[])].some(id=>Object.hasOwn(picked,id)?picked[id]:$(id).value!==(first[id]||''))||screen==='ranking'&&!!ranking.chosen()||screen==='open'&&behindOnly||screen==='containers'&&shelves.changed()
 for(const id of resets)$(id).disabled=!changed
 $('when').hidden=!isBrief(screen)&&screen!=='ranking';$('when').title=t('Période')+' · '+zone.label;$('periodZone').textContent=zone.label
 $('whenDay').setAttribute('aria-pressed',String($('period').value==='day'));$('whenAll').setAttribute('aria-pressed',String(!$('period').value))
}
function switchScreen(){
 if(screen==='more'&&profile&&!phone.on()||screen==='feedback'&&profile&&!feedback.allowed())screen='summary'
 const manage=screen==='accounts'
 document.body.classList.toggle('manage',manage)
 document.body.classList.toggle('connected',!!profile||loading||failed)
 $('book').hidden=!book||!onBook.includes(screen);$('summary').hidden=!isBrief(screen);$('ordersPart').hidden=!['open','all'].includes(screen);$('ranking').hidden=screen!=='ranking';$('side').parentNode.hidden=screen==='ranking';$('analysis').hidden=$('metaField').hidden=screen!=='analysis';$('totals').hidden=screen==='ranking';$('counters').hidden=['analysis','ranking'].includes(screen);$('itemTypeField').hidden=$('findField').hidden=screen==='analysis';$('blocksField').hidden=!book||screen!=='stock';$('worthShownField').hidden=$('worthSpotsField').hidden=!book||screen!=='valuation';$('assets').hidden=!book||screen!=='stock';$('mapView').hidden=!book||screen!=='map';$('valuation').hidden=!book||screen!=='valuation';$('review').hidden=!book||screen!=='review';$('containers').hidden=!book||screen!=='containers';$('behindField').hidden=screen!=='open'
 $('finance').hidden=!book||!onFinance.includes(screen);$('financeZone').hidden=zone===eveTime;for(const id of ['balanceMonth','cashStep','centreBy','horizon','gainPeriod'])if($('finance').hidden)$(id).hidden=true
 for(const el of document.querySelectorAll('.mapField'))el.hidden=$('mapView').hidden||el.id==='mapFindField'&&phone.device
 $('management').hidden=!manage;$('aboutScreen').hidden=screen!=='about';$('newsScreen').hidden=screen!=='news';$('feedbackScreen').hidden=screen!=='feedback';for(const id of ['accounts','charactersField'])$(id).hidden=['about','news','feedback'].includes(screen)
 $('screenTitle').textContent=t(screens[screen][1]);if(beta.includes(screen))node($('screenTitle'),'small',' (Beta)')
 if(profile)sessionStorage.screen=screen
 uses.screen(screen)
 $('menu').setAttribute('aria-label',t('Menu'))
 for(const [id,name] of [['mapIn','Zoomer'],['mapOut','Dézoomer'],['mapAll','Voir toute la carte']]){$(id).title=t(name);$(id).setAttribute('aria-label',t(name))}
 for(const [name,[id]] of Object.entries(screens))if(name===screen)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')
 menu.draw();feedback.frame();phone.frame()
}
// Public names, in English for every language: local catalogue first, then CCP names, kept in this browser.
let catalogue={types:{},groups:{},metas:{},cats:{},stations:{}},catalogueReady=false,known={}
if(!demo)try{known=JSON.parse(localStorage.emaNames||'{}')}catch{}
async function loadCatalogue(){
 if(catalogueReady)return
 const get=async(name,empty)=>{try{const r=await fetch('/catalogue/'+name+'.json');if(r.ok)return await r.json()}catch{}return empty}
 const [words,stations]=await Promise.all([get('en',{types:{},groups:{},metas:{},cats:{}}),get('stations',{})])
 catalogueReady=Object.keys(words.types).length>0&&Object.keys(stations).length>0
 catalogue={...words,stations}
}
// Player structures: CCP gives their name only with a permission EMA does not ask. The system or the region is sometimes known.
// The player may give them a name of their own, kept in the profile and seen by nobody else.
const isStructure=x=>x>1e12
// An item: name, category, name of the category, type, name of the type, meta group and its name.
function typeLine(x){
 const c=catalogue.types[x],[group,cat]=c&&catalogue.groups[c[1]]||['',null]
 return c?[c[0],cat,catalogue.cats[cat]||'',c[1],group,c[2]||0,catalogue.metas[c[2]]||'']:[known[x]||'#'+x,null,'',0,'',0,'']
}
const placeName=x=>catalogue.stations[x]||known[x]||(isStructure(x)?structureName(x):'#'+x)
function structureName(x){
 const [region,system]=book?.areas?.get(x)||[],where=known[system]||known[region]
 return (where?where+' · ':'')+(ownName(x)||t('Structure de joueur')+' …'+String(x).slice(-4))
}
const ownName=x=>profile?.places?.[x]||''
const canRename=x=>isStructure(x)&&!catalogue.stations[x]&&!known[x]
// Buttons that give a player structure the name its player wants, on every screen.
function renameTools(line,id,name){
 const act=(text,go)=>{const b=node(line,'button',t(text),go);b.type='button';b.className='secondary rename';b.setAttribute('aria-label',t(text)+' · '+name)}
 act('Renommer',()=>renamePlace(id));if(ownName(id))act('Nom d’origine',()=>run(()=>api('places',{places:{[id]:null}})))
}
async function renamePlace(x){const name=await ask(t('Votre nom pour cette structure. Vous seul le voyez.'),{value:ownName(x),max:60});if(name)await run(()=>api('places',{places:{[x]:name}}))}
const placeTitle=x=>'#'+x+(isStructure(x)&&!catalogue.stations[x]?'\n'+t(book?.areas?.get(x)?.[1]?'CCP ne donne pas le nom des structures de joueurs sans autorisation supplémentaire.':'Système inconnu : CCP ne donne ni le nom ni le système des structures de joueurs sans autorisation supplémentaire.'):'')
async function nameEverything(data){
 await loadCatalogue()
 const types=new Set(),places=new Set()
 data.areas=new Map()
 // The system found by one character serves the others of the profile.
 for(const [place,region,system] of all().flatMap(c=>c.areas||[]))if(!data.areas.get(place)?.[1])data.areas.set(place,[region,system])
 for(const area of data.areas.values())for(const x of area)if(x)places.add(x)
 for(const r of data.rows){types.add(r.type);places.add(r.location)}
 const missing=[...[...types].filter(x=>!catalogue.types[x]),...[...places].filter(x=>!catalogue.stations[x]&&x<100000000)].filter(x=>!known[x])
 for(let n=0;n<missing.length;n+=700){
  try{Object.assign(known,(await api('names',{ids:missing.slice(n,n+700)})).names)}catch{break}
 }
 if(missing.length&&!demo)try{localStorage.emaNames=JSON.stringify(known)}catch{}
 data.types={}
 for(const x of types)data.types[x]=typeLine(x)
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
 const data={rows,fees:extras.fees,clients:{},rivals:rivalMap(extras.rivals)}
 for(let from=0;from!=null;){const part=await api('clients',{from});for(const [c,n,...who] of part.clients)(data.clients[c]??=[])[n]=who;from=part.next}
 // Assets use the same table: total is the quantity held.
 for(const [character,type,location,quantity,copies=0] of extras.stock)for(const [n,copy] of [[quantity-copies,false],[copies,true]])if(n)rows.push({mode:'stock',ref:'',character,date:'',buy:false,type,location,total:n,left:0,price:0,copy})
 await nameEverything(data)
 book=data
 page=tradesPage=0;worth.stale()
 renderBook()
}
// Cheapest competitor of the open sell orders, read with each import: character/order => [price, time]. See compare() in lib/app.js.
const rivalMap=list=>new Map((list||[]).map(([c,ref,price,at])=>[c+'/'+ref,[price,at]]))
// The cheapest competitor beside an order: {rival, gap, part, at}, or {why} when there is no price to show.
// gap (ISK) and part (share of the own price) are the rival's price minus the player's: negative when the order is undercut.
function gapOf(r){
 if(r.buy)return {why:'Ordres de vente seulement'}
 const [rival,at]=book.rivals.get(r.character+'/'+r.ref)||[]
 if(rival==null)return {why:'Prix lu au prochain import',unread:true}
 return rival<0?{why:'CCP ne donne pas les prix de cette structure.',at}:!rival?{why:'Aucun concurrent dans cette station',alone:true,at}:{gap:Math.round((rival-r.price)*100)/100,part:rival/r.price-1,rival,at}
}
// From 10 to 1,000 ISK the cents count too when two prices are compared.
const priceOf=v=>v>=10&&v<1000?exact(v):amount(v,true)
const signedPrice=v=>(v>0?'+':v<0?'−':'')+(Math.abs(v)<1000?exact(Math.abs(v)):amount(Math.abs(v)))
// A gap too small for two decimals never reads as 0 %.
const signedPart=v=>{const x=Math.abs(v),tiny=v&&x<.0001;return (tiny?v>0?'< ':'> ':'')+(v>0?'+':v<0?'−':'')+new Intl.NumberFormat(localeOf(lang),{style:'percent',maximumFractionDigits:x<.1?2:0}).format(tiny?.0001:x)}
const gapTitle=x=>x.gap==null?t(x.why):t('Prix concurrent le plus bas')+' : '+exact(x.rival)+' ISK\n'+t('Écart')+' : '+signedPrice(x.gap)+' ISK\n'+t('Lu le')+' '+moment(x.at)
// After an import, in the background: several calls when there is much to read, as long as each one helps.
let comparing=false
async function readRivals(){
 if(comparing||demo||!profile)return
 comparing=true;const mine=profile,shown=()=>profile&&book&&screen==='open';if(shown())renderBook()
 try{for(let n=0,before=Infinity;n<5;n++){const {left,rivals}=await api('rivals-read');if(book&&profile===mine)book.rivals=rivalMap(rivals);if(!left||left>=before)break;before=left}}catch{}
 comparing=false;if(shown())renderBook()
}
function partialMessage(c){
 const keys={orders:'Ordres en cours',orders_history:'Ordres clôturés',wallet_transactions:'Transactions',wallet:'Portefeuille',wallet_journal:'Taxes et frais',assets:'Stocks'}
 return c.name+' · '+t('Import incomplet')+' · '+c.failures.map(x=>t(keys[x.slice(4,x.lastIndexOf('_'))]||'Données à vérifier dans Comptes EVE')+' ['+x+']').join(', ')
}
// Amounts are rounded for display only. A small unit price keeps its decimals, or it would mislead.
const exact=v=>v.toLocaleString(localeOf(lang),{maximumFractionDigits:2,useGrouping:'always'})
const count=v=>v.toLocaleString(localeOf(lang),{useGrouping:'always'})
function amount(v,unit){
 const size=Math.abs(v),digits=unit&&size<10?2:0,show=x=>x.toLocaleString(localeOf(lang),{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:'always'})
 return size&&size<(digits?0.005:0.5)?'< '+show(digits?0.01:1):show(v)
}
const stateNames={open:'En cours',done:'Entièrement exécuté',cancelled:'Annulé',expired:'Expiré',unknown:'Clôturé'}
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
// The summary shows sales first: its amounts ignore the side, or purchases and net gain would be missing.
const itemFilter=()=>(isBrief(screen)||screen==='ranking'?['find']:screen==='analysis'?['side']:['side','find']).some(id=>$(id).value.trim())||[lists.category,screen==='analysis'?lists.meta:lists.itemType,lists.place].some(l=>l.length&&!l.every(i=>i.on))
// Clients of a line: one per person, largest quantity first. Null when no client is known.
const clientCache=new WeakMap()
function clientsOf(r){
 if(clientCache.has(r))return clientCache.get(r)
 const list=book.clients[r.character]||[],people=new Map(),done=r.total-r.left
 let known=0,linked=0,guessed=false
 for(const [n,quantity,guess] of r.mode==='trades'?(r.client==null?[]:[[r.client,r.total,0]]):r.clients||[]){
  const who=n==null?null:list[n]
  linked+=quantity;guessed||=!!guess
  if(!who)continue
  const x=people.get(who[0])||{id:who[0],name:who[1]||'#'+who[0],corporation:who[3]||'',firm:who[2],quantity:0,guess:false}
  x.quantity+=quantity;x.guess||=!!guess;known+=quantity
  people.set(who[0],x)
 }
 const out={people:[...people.values()].sort((a,b)=>b.quantity-a.quantity),missing:Math.max(0,done-known),linked,guess:guessed,done}
 clientCache.set(r,out)
 return out
}
// Why: the order is older than the transactions CCP still gave, or none of them fits.
function whyUnknown(r){
 const since=firstTrade(r.character)
 return since&&r.date<since?t('Transactions disponibles depuis le')+' '+moment(since)+'. '+t('Cet ordre est plus ancien.'):t('Aucune transaction enregistrée ne correspond à cet ordre.')
}
function unknown(td,r,label,why){
 const b=node(td,'button',t(label),()=>ask(r.item+'\n\n'+why,{notice:true}));b.className='link quiet';b.title=why
 td.replaceChildren(b)
}
// Latest execution of an order: CCP gives none, it comes from the transactions linked to the order.
function executionCell(td,r){
 const {linked,done}=r.clients
 if(!done){td.textContent='—';return}
 const hourly=t('CCP actualise les transactions une fois par heure.')
 if(!r.exec){unknown(td,r,'Non déterminée',linked?t('Lancez un import pour calculer cette date.'):whyUnknown(r)+' '+hourly);return}
 const at=new Date(r.exec[0])
 td.textContent=zone.date(at);node(td,'span',zone.time(at,true));if(r.clients.guess)node(td,'span',t('estimé'))
 td.title=(linked<done?t('Une partie des exécutions n’a pas été identifiée : une plus récente peut exister.')+' ':'')+hourly
}
function clientCell(td,r){
 const {people:[first,...others],missing,done}=r.clients
 if(!first){
  if(!done){td.textContent='—';return}
  unknown(td,r,'Non déterminé',whyUnknown(r));return
 }
 const guess=[first,...others].some(x=>x.guess),name=first.name+(others.length?' + '+count(others.length):'')
 td.textContent=''
 if(others.length||missing||guess){
  const b=node(td,'button',name,()=>ask([r.item+' · '+t('Clients'),...r.clients.people.map(x=>x.name+(x.corporation&&x.corporation!==x.name?' · '+x.corporation:'')+'\n'+t('Quantité')+' : '+count(x.quantity)+(x.guess?' · '+t('estimé'):'')),
   ...(missing?[t('Non déterminé')+'\n'+t('Quantité')+' : '+count(missing)]:[]),
   ...(guess?[t('Estimé : CCP ne relie pas les transactions aux ordres. EMA a retenu l’ordre le plus proche.')]:[])].join('\n\n'),{notice:true}))
  b.className='link'
 }else td.textContent=name
 node(td,'span',[first.corporation!==first.name&&first.corporation,guess&&t('estimé')].filter(Boolean).join(' · '))
 if(missing)node(td,'span',t('Quantité identifiée')+' : '+count(done-missing)+' / '+count(done))
}
function firstTrade(character){
 if(!book.first){book.first=new Map();for(const r of book.rows)if(r.mode==='trades'&&!(book.first.get(r.character)<=r.date))book.first.set(r.character,r.date)}
 return book.first.get(character)
}
const stamp=(x,where=zone)=>where.date(x,{dateStyle:'short',timeStyle:'short'}),moment=(x,where=zone)=>stamp(x,where)+' '+where.label
// Date of the most recent reading and accounts it covers. Characters are read one after another, so an hour counts as one import.
// A character switched off is not expected: it is left out of the count and named after it.
function expected(people){const all=[...people.values()],on=all.filter(c=>!c.off);return on.length?on:all}
function renderReading(el,label,people,at,quiet){
 el.replaceChildren();el.hidden=!!demo
 const used=expected(people),last=Math.max(0,...used.map(c=>at(c)||0))
 if(demo)return
 if(!last){el.textContent=t('Aucun import');return}
 const accounts=new Map()
 for(const c of used)accounts.set(c.account,(accounts.get(c.account)??true)&&(at(c)||0)>=last-3600000)
 el.append(t(label)+' : '+moment(last)+' · ')
 const detail=[...people.values()].map(c=>c.name+' · '+(at(c)?moment(at(c)):t('Aucun import'))+(c.off?' · '+t('Import désactivé'):'')),b=node(el,'button',count([...accounts.values()].filter(Boolean).length)+'/'+count(accounts.size)+' '+t('comptes'),()=>ask([t(label),...detail].join('\n'),{notice:true}))
 b.className='link';b.title=detail.join('\n')
 const off=[...people.values()].filter(c=>c.off)
 if(off.length&&!quiet)el.append(' · '+t('Import désactivé')+' : '+off.slice(0,3).map(c=>c.name+(at(c)?' ('+zone.date(at(c),{dateStyle:'short'})+')':'')).join(', ')+(off.length>3?' + '+count(off.length-3):''))
}
const hour=x=>zone.time(x)+' '+zone.label
const lastImport=c=>c.synced&&c.synced*1000
function warningsOf(people){
 const out=[],read=[...people.values()].filter(p=>!p.off)
 if(!book.ready)out.push(t('Catalogue indisponible'))
 for(const person of read)if(person.status==='partial')out.push(partialMessage(person))
 if(read.some(p=>p.status&&!['partial','revoked'].includes(p.status)))out.push(t('Données à vérifier dans Comptes EVE'))
 return out
}
function chosenPeople(every=false){
 const people=new Map()
 for(const a of profile.accounts)for(const c of a.characters)
  if((!$('accounts').value||a.id==$('accounts').value)&&(every||!picked.characters||picked.characters.has(c.id)))
   people.set(c.id,{...c,account:a.label})
 return people
}
// CCP does not link a fee to an item or a place: fees only follow the character and period filters.
function chosenFees(people,start){return book.fees.filter(f=>f.amount<0&&people.has(f.character)&&Date.parse(f.date)>=start)}
// The CCP journal starts later than the transactions: say so, the net gain is then too high.
// [[text, time of the first fees, or 0 when there are none]].
function feeGaps(trades,people){
 const first=(rows)=>{const m=new Map();for(const r of rows)if(people.has(r.character)&&!(m.get(r.character)<=r.date))m.set(r.character,r.date);return m}
 const known=first(book.fees),used=first(trades),sold=new Set(trades.filter(r=>!r.buy&&people.has(r.character)).map(r=>r.character))
 const late=[...used].filter(([c,d])=>known.has(c)&&Date.parse(known.get(c))-Date.parse(d)>86400000).map(([c])=>c)
 // A sale carries a tax, so a seller without any fee is a gap. Immediate purchases carry none.
 const absent=[...sold].filter(c=>!known.has(c)),names=l=>l.map(c=>people.get(c).name).join(', ')
 return [absent.length&&[t('Frais absents pour')+' '+names(absent),0],late.length&&[t('Frais disponibles depuis le')+' '+zone.date(late.map(c=>known.get(c)).sort().at(-1),{dateStyle:'short'})+(late.length<people.size?' · '+names(late):''),Date.parse(late.map(c=>known.get(c)).sort().at(-1))]].filter(Boolean)
}
function renderTotals(trades,people,start){
 const box=$('totals');box.replaceChildren()
 const sum=side=>trades.reduce((v,r)=>v+(r.buy===side?r.value:0),0)
 const buy=sum(true),sell=sum(false),fees=chosenFees(people,start).reduce((v,f)=>v-f.amount,0),partial=itemFilter(),zero=partial&&screen==='analysis'
 function card(cls,name,icon,value,detail){
  const el=node(box,'div','');el.className=cls
  const head=node(el,'p',t(name));head.className='row';node(head,'i',icon).setAttribute('aria-hidden','true')
  const b=node(el,'b',value==null?'—':amount(value));if(value!=null){b.title=exact(value);node(b,'small','ISK')}
  node(el,'span',t(detail))
  return el
 }
 card('buy','Total des achats','↙',buy,'Achats effectivement réalisés')
 card('sell','Total des ventes','↗',sell,'Ventes effectivement réalisées')
 const el=card('fee','Frais et taxes','−',zero?0:fees,zero?'Non répartis avec ce filtre':partial?'Tous objets et lieux':'Prélèvements réels du journal')
 const gaps=feeGaps(trades,people),note=x=>{node(el,'span',x).className='note'}
 if(!zero)for(const [x] of gaps)note(x)
 if(!fees&&!gaps.length)note(t('Aucun prélèvement enregistré'))
 const link=node(el,'button',t('Voir les prélèvements')+' →');link.className='link';link.id='showFees'
 link.onclick=()=>{feesPage=0;feesPushed=true;location.hash=screen+'/fees'}
 // Analysis: the net gain is given without the fees, and a message above the charts says so.
 const gain=zero?sell-buy:partial?null:sell-buy-fees,net=card('net','Gain net','±',gain,zero?'Ventes − achats, hors frais':partial?'Non calculable avec ce filtre : les frais ne sont pas liés à un objet.':'Ventes − achats − frais et taxes');net.firstChild.append(info.point('net'))
 if(gain<0)net.classList.add('loss')
 net.title=t('Un stock acheté et pas encore vendu compte comme une dépense.')
 return gaps.find(([,late])=>late)?.[1]||0
}
// Counters of the orders listed, all pages included.
function renderCounters(rows,all,brief,both=rows,people){
 const box=$('counters');box.replaceChildren()
 const tile=(cls,name,value,title)=>{const el=node(box,'div','');el.className=cls;node(el,'span',t(name));node(el,'b',value);if(title)el.title=title}
 // On the summary, purchases and sales ignore the side, like the amounts above.
 const some=test=>count(rows.filter(test).length),among=test=>count(both.filter(test).length),places=[...new Set(rows.map(r=>r.location))].map(x=>placeName(x)),names=[...new Map(rows.map(r=>[r.character,r.person])).values()]
 tile(brief?'wide':'',brief?'Exécutions':'Ordres',count(rows.length)+(rows.length<all?' / '+count(all):''))
 tile('buy','Achats',among(r=>r.buy));tile('sell','Ventes',among(r=>!r.buy))
 if(brief)tile('','Clients',count(new Set(rows.flatMap(r=>r.clients.people.map(x=>x.id))).size))
 else tile('','dont exécutions partielles',some(r=>r.left>0&&r.left<r.total))
 tile('','Personnages',count(names.length)+(people?' / '+count(people.size):''),(people?t('Personnages avec une exécution dans la liste')+'\n':'')+names.join('\n'));tile('','Hubs',count(places.length),places.sort(textSort).slice(0,40).join('\n')+(places.length>40?'\n…':''))
}
// Multiple selection: a button and a panel of check boxes. lists holds what each panel can show now.
// Main trade stations, under the short name players use.
const hubs=[[60008494,'Amarr'],[60003760,'Jita'],[60011866,'Dodixie'],[60005686,'Hek'],[60004588,'Rens']]
function placeChoices(id,held){
 const others=[...held].filter(x=>!hubs.some(([hub])=>hub===x)).map(x=>({id:x,name:placeName(x),part:'Autres lieux'}))
 const vague=x=>x.name.startsWith('#')||isStructure(x.id)&&!book.areas.get(x.id)&&!ownName(x.id)
 others.sort((a,b)=>vague(a)-vague(b)||textSort(a.name,b.name))
 const items=[...hubs.map(([x,name])=>({id:x,name,part:'Hubs principaux',none:!held.has(x)})),...others]
 choices(id,items,items)
}
const placeWords=['Tous les lieux','Lieux','Aucun lieu sélectionné']
const itemWords=['Tous les objets','Objets','Aucun objet sélectionné'],categoryWords=['Toutes les catégories','Catégories','Aucune catégorie sélectionnée']
const metaWords=['Tous les méta-groupes','Méta-groupes','Aucun méta-groupe sélectionné']
const peopleWords=['Tous les personnages','Personnages','Aucun personnage sélectionné'],groupWords=['Tous les types','Types','Aucun type sélectionné']
const words={characters:peopleWords,state:['Tous les états','États','Aucun état sélectionné'],phoneWho:peopleWords,category:categoryWords,itemType:itemWords,assetCategory:categoryWords,assetGroup:groupWords,assetMeta:metaWords,meta:metaWords,place:placeWords,assetPlace:placeWords,mapCategory:categoryWords,mapItem:itemWords,worthCategory:categoryWords,worthGroup:groupWords,worthMeta:metaWords,worthPlace:placeWords,boxCategory:categoryWords,boxPlace:placeWords,gainCategory:categoryWords,blocks:['Toutes les catégories','Catégories affichées','Aucune catégorie affichée'],hubs:['Tous les lieux','Hubs affichés','Aucun hub affiché'],worthShown:['Toutes les catégories','Catégories affichées','Aucune catégorie affichée'],worthSpots:['Lieux affichés','Lieux affichés','Aucun lieu affiché']}
const lists=Object.fromEntries(Object.keys(words).map(id=>[id,[]])),everything={...lists},most=500
// Lists where only one line can be chosen.
const single=new Set(['mapItem'])
// The characters have two lists, one for each view, and one choice.
const twins={phoneWho:'characters'},sameAs=id=>twins[id]||id
// States of an order in the filter. An order closed with a result CCP has not given is in none of them: it shows when they are all chosen.
const states=[['open','En cours'],['done','Entièrement exécuté'],['cancelled','Annulé'],['expired','Expiré']]
function choices(id,all,visible){
 everything[id]=all.map(i=>i.id)
 lists[id]=visible.map(i=>({...i,on:!picked[sameAs(id)]||picked[sameAs(id)].has(i.id)}))
 const on=lists[id].filter(i=>i.on),[every,some,none]=words[id]
 $(id).textContent=on.length===lists[id].length?t(every):!on.length?t(none):on.length===1&&!display.includes(id)?on[0].name:t(some)+' : '+count(on.length)
}
function usualBlocks(id){picked[id]=new Set(usual[id]);savePrefs({[id]:null});if(book)renderBook()}
function closePanel(id,focus){
 if($(id+'Panel').hidden)return
 $(id+'Panel').hidden=true;$(id).setAttribute('aria-expanded','false');if(focus)$(id).focus()
 // Nothing left to show: the usual blocks come back.
 if(['blocks','worthShown'].includes(id)&&!realBlocks([...picked[id]])||id==='worthSpots'&&!picked[id].size)usualBlocks(id)
}
function pick(id,ids,on){
 const now=new Set(picked[sameAs(id)]||everything[id])
 for(const x of ids)if(on)now.add(x);else now.delete(x)
 picked[sameAs(id)]=!display.includes(id)&&everything[id].every(x=>now.has(x))?null:now
 if(display.includes(id))savePrefs({[id]:[...now]})
 firstPages();if(sameAs(id)==='characters')draw();else renderBook()
 for(const box of $(id+'Panel').querySelectorAll('input[type=checkbox]'))box.checked=!picked[sameAs(id)]||picked[sameAs(id)].has(+box.value)
}
// The name of an account chooses its characters: alone at first, then added or removed.
function pickAccount(id,name){
 const ids=lists[id].filter(i=>i.part===name).map(i=>i.id),now=picked.characters
 if(!now)picked.characters=new Set()
 pick(id,ids,!now||!ids.every(x=>now.has(x)))
}
// Characters of the chosen account, or of all of them on a phone, under the name of their account.
function peopleChoices(id,accounts){
 // A character that left the profile leaves the choice too.
 const known=new Set(all().map(c=>c.id)),now=picked.characters;if(now?.size&&![...now].some(x=>known.has(x)))picked.characters=null
 const items=accounts.flatMap(a=>a.characters.map(c=>({id:c.id,name:c.name,part:accounts.length>1?a.label:undefined})));choices(id,items,items)
}
function openPanel(id){
 const panel=$(id+'Panel');panel.replaceChildren()
 const one=single.has(id),top=node(panel,'div','');top.className='row';top.hidden=one
 const shown=()=>{const x=plain(find.value.trim());return lists[id].filter(i=>!x||plain(i.name).includes(x))}
 node(top,'button',t('Tout sélectionner'),()=>pick(id,shown().map(i=>i.id),true))
 node(top,'button',t('Tout désélectionner'),()=>pick(id,shown().map(i=>i.id),false))
 if(display.includes(id))node(top,'button',t(usual[id]===firstHubs?'Revenir aux 5 hubs':'Revenir aux catégories habituelles'),()=>{usualBlocks(id);closePanel(id,true)})
 const find=node(panel,'input','');find.type='search';find.autocomplete='off';find.placeholder=t('Rechercher');find.setAttribute('aria-label',t('Rechercher'))
 const box=node(panel,'div','');box.className='ticks'
 const only=x=>{picked[id]=x==null?null:new Set([x]);closePanel(id,true);renderBook()}
 const fill=()=>{
  box.replaceChildren()
  const found=shown();let part
  if(one&&picked[id])node(box,'button',t(words[id][0]),()=>only(null)).className='one'
  for(const i of found.slice(0,most)){
   if(one){const b=node(box,'button',i.name,()=>only(i.id));b.className='one';b.setAttribute('aria-pressed',String(!!picked[id]?.has(i.id)));continue}
   if(i.part!==part){part=i.part;if(sameAs(id)==='characters')node(node(box,'h4',''),'button',part,()=>pickAccount(id,i.part)).type='button';else node(box,'h4',t(part))}
   const line=node(box,'label',''),tick=node(line,'input','');tick.type='checkbox';tick.value=i.id;tick.checked=i.on
   tick.onchange=()=>pick(id,[i.id],tick.checked);line.append(i.name);if(i.none)line.className='none'
  }
  if(!found.length)node(box,'p',t('Aucun résultat'))
  // A long list is searched, not scrolled. The two buttons above still act on all of it.
  if(found.length>most)node(box,'p','+ '+count(found.length-most)+' · '+t('Rechercher'))
 }
 find.oninput=fill;fill()
 if(one)find.onkeydown=e=>{const first=shown()[0];if(e.key==='Enter'&&find.value.trim()&&first){e.preventDefault();only(first.id)}}
 panel.hidden=false;$(id).setAttribute('aria-expanded','true')
 // Opens towards the inside of the window.
 panel.classList.toggle('left',$(id).getBoundingClientRect().left+panel.offsetWidth>innerWidth-12)
 find.focus()
}
for(const id in words){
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
 if(!feesOpen||!profile||!book||!onBook.includes(screen)){if(box.open)box.close();return}
 const people=chosenPeople(),rows=chosenFees(people,startOf($('period').value)).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0)
 const text=id=>$(id).selectedOptions[0]?.textContent
 $('feesScope').textContent=[text('accounts'),$('characters').textContent,text('period'),t('Tous objets et lieux')].join(' · ')+'. '+t('Seuls les débits sont comptés. Les cumuls couvrent toutes les pages.')
 const type=table('feeTypes',[['Nature'],['Prélèvements','','num'],['Cumul','num']])
 for(const [kind,name] of Object.entries(feeNames)){
  const own=rows.filter(f=>f.kind===kind),total=own.reduce((v,f)=>v-f.amount,0)
  const line=type([[t(name)],[count(own.length)],[amount(total)]]);line.lastChild.title=exact(total);line.firstChild.title=kind
 }
 const size=feesSize;feesPage=turn('fees',feesPage,rows.length)
 const line=table('feeRows',[['Date'],['Personnage'],['Nature'],['Débit','num']])
 for(const f of rows.slice(feesPage*size,(feesPage+1)*size)){
  const person=people.get(f.character),at=f.date
  const tr=line([[zone.date(at),zone.time(at,true)+' '+zone.label],[person.name,person.account],[t(feeNames[f.kind]||f.kind),f.note],[amount(-f.amount)]])
  tr.lastChild.title=exact(-f.amount);tr.cells[2].title=f.kind+' · ID '+f.ref
 }
 if(!box.open)box.showModal()
}
// Page buttons and rows per page of a list. Returns the page to show.
const pagers={trades:['tradesPager','tradesPrev','tradesNo','tradesNext'],fees:['feesPager','feesPrev','feesNo','feesNext'],orders:['pager','prev','pageNo','next'],assets:['assetPager','assetPrev','assetNo','assetNext'],forecast:['forecastPager','forecastPrev','forecastNo','forecastNext'],who:['whoPager','whoPrev','whoNo','whoNext'],what:['whatPager','whatPrev','whatNo','whatNext']}
// The window of the fees has its own number of rows: ten, until the page is loaded again.
let feesSize=10
function turn(name,at,rows){
 const size=name==='fees'?feesSize:prefs.rows
 const [bar,back,no,on]=pagers[name],pages=Math.max(1,Math.ceil(rows/size)),now=Math.min(at,pages-1)
 $(bar).hidden=rows<=10;$(no).textContent=(now+1)+' / '+pages;$(back).disabled=!now;$(on).disabled=now===pages-1
 $(bar).querySelector('select').value=size
 $(bar).parentNode.classList.toggle('ten',size===10)
 return now
}
for(const [name,[bar]] of Object.entries(pagers))$(bar).querySelector('select').onchange=e=>{if(name==='fees'){feesSize=+e.target.value;feesPage=0;renderFees();return}savePrefs({rows:+e.target.value});firstPages();renderBook()}
pages.use({size:()=>prefs.rows,save(n){savePrefs({rows:n});firstPages()},short:()=>phone.on()})
// Item name of a list, followed by its copy button.
function named(cell,r){
 const b=node(cell,'b',r.item);b.append(copyButton(r.item));cell.firstChild.replaceWith(b);cell.title='#'+r.type
}
// Copies an item name, to paste it in the game's search.
function icon(path){
 const make=name=>document.createElementNS('http://www.w3.org/2000/svg',name),svg=make('svg'),line=make('path')
 svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');line.setAttribute('d',path);svg.append(line);return svg
}
function copyButton(name){
 const b=document.createElement('button'),sheet='M5.5 5.5h8v8h-8zM3 10.5H2.5v-8h8V3';b.type='button';b.className='copy';b.title=t('Copier le nom');b.setAttribute('aria-label',t('Copier le nom')+' : '+name);b.append(icon(sheet))
 b.onclick=async e=>{
  e.stopPropagation()
  try{await navigator.clipboard.writeText(name)}catch{$('status').className='error';$('status').textContent=t('Copie impossible dans ce navigateur.');return}
  b.classList.add('done');b.replaceChildren(icon('M3 8.5l3.2 3.2L13 4.8'));$('said').textContent=t('Nom copié')+' : '+name
  setTimeout(()=>{b.classList.remove('done');b.replaceChildren(icon(sheet));$('said').textContent=''},2000)
 }
 return b
}
// A line opened by a touch anywhere, with a copy button of its own beside the name: one button cannot hold another, so the first one lies under the text.
function tapLine(box,name,open,copy,cls='phoneLine'){
 const el=node(box,'div','');el.className=cls
 if(open){const b=node(el,'button','',open);b.type='button';b.className='cover';b.setAttribute('aria-label',name)}
 const title=node(node(el,'span',''),'b',name);if(copy)title.append(copyButton(copy===true?name:copy));node(el,'span','')
 return el
}
function renderBook(){
 if(isBrief(screen)&&profile&&book&&!ownPeriod)$('period').value=soldToday(chosenPeople())?'day':''
 renderResets()
 const none=!!profile&&!!book&&!!picked.characters&&!chosenPeople().size&&!['review','accounts','about','news','feedback','more'].includes(screen);document.body.classList.toggle('nobody',none);$('nobody').hidden=!none
 if(phone.shortScreen()&&none){phone.people();return}
 if(none&&screen!=='accounts')return
 if(!profile||['accounts','about','news','feedback'].includes(screen)||!book)return
 if(phone.shortScreen()){phone.render();return}
 if(screen==='stock'){renderAssets();return}
 if(screen==='map'){renderMap();return}
 if(screen==='review'){review.render(chosenPeople());return}
 if(screen==='containers'){shelves.render(chosenPeople());return}
 if(screen==='valuation'){worth.render(chosenPeople());return}
 if(onFinance.includes(screen)){finance.show(chosenPeople());return}
 const people=chosenPeople(),every=screen==='all',brief=isBrief(screen),charts=screen==='analysis'
 const types=new Map(),cats=new Map(),metas=new Map()
 // Items only held in stock have their own screen.
 const traded=book.traded??=new Set(book.rows.filter(r=>r.mode!=='stock').map(r=>r.type))
 for(const [id,[name,cat,category,,,meta,metaName]] of Object.entries(book.types)){
  if(!traded.has(+id))continue
  types.set(+id,{id:+id,name,cat:cat??0,category,meta:meta||0})
  metas.set(meta||0,{id:meta||0,name:metaName||t('Sans méta-groupe')})
  cats.set(cat??0,{id:cat??0,name:cat==null?t('Sans catégorie'):category||'#'+cat})
 }
 for(const r of book.rows)if(r.mode!=='stock'&&!types.has(r.type))types.set(r.type,{id:r.type,name:'#'+r.type,cat:0,category:'',meta:0})
 const byName=(a,b)=>textSort(a.name,b.name)
 const allTypes=[...types.values()].sort(byName),allCats=[...cats.values()].sort(byName),allMetas=[...metas.values()].sort(byName)
 choices('category',allCats,allCats)
 choices('itemType',allTypes,allTypes.filter(i=>!picked.category||picked.category.has(i.cat)))
 choices('meta',allMetas,allMetas)
 placeChoices('place',book.spots??=new Set(book.rows.filter(r=>r.mode!=='stock').map(r=>r.location)))
 // Item name, search and state are not on the analysis screen: they are ignored there.
 const wanted=new Set(charts?allTypes.filter(i=>(!picked.category||picked.category.has(i.cat))&&(!picked.meta||picked.meta.has(i.meta))).map(i=>i.id):lists.itemType.filter(i=>i.on).map(i=>i.id))
 const start=startOf($('period').value),side=$('side').value,search=charts?'':plain($('find').value.trim())
 function select(list,mode,way=side){
  const out=[]
  for(const r of list){
   const person=people.get(r.character),item=types.get(r.type)
   if(!person||Date.parse(r.date)<start||(way&&r.buy!==(way==='buy')))continue
   if(!wanted.has(r.type)||picked.place&&!picked.place.has(r.location))continue
   const place=placeName(r.location)
   const clients=clientsOf(r)
   if(search&&!plain([item.name,r.type,item.category,place,r.location,person.name,person.account,r.ref,...clients.people.flatMap(x=>[x.name,x.corporation])].join(' ')).includes(search))continue
   const quantity=mode==='open'?r.left:r.total-r.left
   // Every execution of the order is known: its real amount. Otherwise its own price, as CCP gives nothing better.
   const real=mode==='all'&&r.exec&&quantity>0&&clients.linked===quantity
   out.push({...r,real,last:mode!=='trades'&&r.exec?Date.parse(r.exec[0]):null,person:person.name,account:person.account,item:item.name,category:item.category,cat:item.cat,meta:item.meta,place,quantity,value:real?r.exec[1]:quantity*r.price,clients,client:clients.people[0]?.name||'',end:mode==='open'&&r.days?Date.parse(r.date)+r.days*86400000:0})
  }
  return out
 }
 const orders=book.orders??=ordersOf(book.rows),trades=select(book.trades??=book.rows.filter(r=>r.mode==='trades'),'trades',brief||screen==='ranking'?'':side)
 const source=every?orders:orders.filter(r=>r.state==='open')
 const late=screen==='ranking'?0:renderTotals(trades,people,start)
 const warnings=warningsOf(people)
 $('orderWarning').hidden=!warnings.length;$('orderWarning').textContent=warnings.join(' · ')
 if(brief){$('stateFilter').hidden=true;renderSummary(trades.filter(r=>!side||r.buy===(side==='buy')),book.trades.filter(r=>people.has(r.character)).length,people,trades);return}
 if(screen==='ranking'){
  $('stateFilter').hidden=true
  ranking.show(trades.filter(r=>!r.buy),book.trades.some(r=>people.has(r.character)&&!r.buy))
  return
 }
 if(charts){
  $('stateFilter').hidden=true
  const partial=itemFilter()
  analysis.show({trades,fees:partial?[]:chosenFees(people,start),partial,side,start,late:partial?0:late,categories:cats,own:book.trades.some(r=>people.has(r.character))})
  return
 }
 let rows=select(source,screen).filter(r=>!every||!picked.state||picked.state.has(states.findIndex(([x])=>x===r.state)))
 if(!every){
  for(const r of rows){r.rivalry=gapOf(r);r.gap=r.rivalry.part??null;r.least=least.of(r)}
  const behind=rows.filter(r=>r.gap<0),times=rows.map(r=>r.rivalry.at).filter(Boolean),unread=rows.filter(r=>r.rivalry.unread).length,b=$('behind')
  b.textContent=t('Dépassés seulement')+' : '+count(behind.length);b.setAttribute('aria-checked',String(behindOnly));b.disabled=!behindOnly&&!behind.length
  $('rivalRead').textContent=comparing?t('Lecture des prix du marché en cours…'):[times.length&&!demo&&t('Prix des concurrents lus')+' : '+moment(Math.max(...times)),unread&&t('Ordres de vente sans prix lu')+' : '+count(unread)].filter(Boolean).join(' · ')
  if(behindOnly)rows=behind
 }else $('rivalRead').textContent=''
 $('stateFilter').hidden=!every;const kinds=states.map(([,name],id)=>({id,name:t(name)}));choices('state',kinds,kinds)
 // The date follows the column: CCP moves it when the price of an order changes.
 const oldest=every&&rows.length?rows.reduce((v,r)=>r.date<v?r.date:v,rows[0].date):null
 $('oldest').hidden=!oldest;$('oldest').textContent=oldest?t('Ordre le plus ancien')+' : '+moment(oldest):''
 // CCP refreshes open orders every 20 minutes: the date is that of the list itself, not of the last import.
 renderReading($('lastImport'),'Ordres lus chez CCP',people,c=>c.ordered?.[0])
 const next=Math.max(0,...expected(people).map(c=>c.ordered?.[1]||0))
 $('nextRead').textContent=!demo&&next>Date.now()?t('Prochaine actualisation CCP')+' : '+hour(next):''
 $('basis').textContent=start?t('La période porte sur la date de l’ordre.'):''
 const rest=side=>amount(rows.reduce((v,r)=>v+(r.buy===side?r.value:0),0))
 $('remaining').textContent=''
 if(screen==='open'){
  $('remaining').append(t('Valeur restante')+' · ISK : ');node($('remaining'),'span',t('Achats')+' '+rest(true)).className='buy'
  $('remaining').append(' · ');node($('remaining'),'span',t('Ventes')+' '+rest(false)).className='sell'
 }
 const own=source.filter(r=>people.has(r.character))
 renderCounters(rows,own.length)
 const columns=[['date','Date de l’ordre'],['last','Dernière exécution'],['buy','Sens'],['item','Nom'],['person','Personnage'],['place','Lieu'],
  ...(every?[['stateName','État']]:[]),['quantity',every?'Exécuté / Initial':'Restant / Initial'],['price','Prix unitaire'],...(screen==='open'?[['gap','Prix concurrent']]:[]),['value',screen==='open'?'Valeur restante':'Montant'],...(screen==='open'?[['end','Temps restant']]:[]),['client','Client']]
 if(every)for(const r of rows)r.stateName=t(stateNames[r.state])
 const sorted=sorting[every?'all':'open']
 $('columns').replaceChildren()
 for(const [key,label] of columns){
  const th=node($('columns'),'th','')
  if(['quantity','price','gap','value','end'].includes(key))th.className='num'
  if(key===sorted.by)th.setAttribute('aria-sort',sorted.way===1?'ascending':'descending')
  const b=node(th,'button',t(label)+(['price','value'].includes(key)?' · ISK':'')+(key===sorted.by?(sorted.way===1?' ↑':' ↓'):''),()=>{
   sorted.way=sorted.by===key?-sorted.way:key==='last'?-1:1;sorted.by=key;page=0;renderBook()
  })
  b.className='';if(key==='gap')th.append(info.point('behind'));if(key==='price'&&!every){const low=node(th,'span',t('Prix minimum'));low.className='second';low.append(info.point('least'))}
 }
 // Orders without an execution stay last, both ways, the most recent first.
 const by=sorted.by
 rows.sort((a,b)=>['last','gap'].includes(by)&&(a[by]==null||b[by]==null)?(a[by]==null)-(b[by]==null)||Date.parse(b.date)-Date.parse(a.date):sorted.way*(by==='date'?Date.parse(a.date)-Date.parse(b.date):
  typeof a[by]==='string'?textSort(a[by],b[by]):a[by]-b[by]))
 $('linesOut').hidden=!every;if(every)outButton('linesOut',rows,()=>exportOrders(rows))
 const size=prefs.rows;page=turn('orders',page,rows.length)
 $('lines').replaceChildren()
 for(const r of rows.slice(page*size,(page+1)*size)){
  const tr=node($('lines'),'tr','');let column=0
  function cell(value,detail,cls=''){
   const td=node(tr,'td',value);td.className=cls;td.dataset.label=t(columns[column++][1])
   if(detail)node(td,'span',detail)
   return td
  }
  cell(zone.date(r.date),zone.time(r.date,true)).title='#'+r.ref
  executionCell(cell(''),r)
  const way=cell(t(r.buy?'Achats':'Ventes'),'',r.buy?'buy':'sell')
  // A sale found since the previous import asked by the player.
  if(!every&&isNew(r,people)){const mark=node(way,'span',t('Nouveau'));mark.className='new';mark.title=t('Vu pour la première fois le')+' '+moment(r.first)}
  named(cell(r.item,r.category),r)
  cell(r.person,r.account)
  cell(r.place).title=placeTitle(r.location)
  if(every){const td=cell(r.stateName);if(r.state==='unknown')td.title=t('CCP n’a pas encore donné le résultat de cet ordre.')}
  cell(count(r.quantity)+' / '+count(r.total),'','num amounts')
  const price=cell(priceOf(r.price),'','num'+(r.least?.low?' low':''));price.title=exact(r.price)
  if(!every&&r.least){
   price.title+='\n\n'+least.title(r.least);node(price,'span',t('Min.')+' '+least.text(r.least)).className='floor'
   if(r.least.low)node(price,'span',t('Sous le minimum')).className='least'
  }
  if(!every){const td=cell(r.gap==null?r.rivalry.alone?t('Aucun concurrent'):'—':priceOf(r.rivalry.rival),r.gap==null?'':signedPart(r.gap),'num gap'+(r.gap<0?' behind':r.rivalry.alone?' alone':''));td.title=gapTitle(r.rivalry);const where=r.gap<0&&least.against(r.least,r.rivalry.rival);if(where)node(td,'span',where).className='least'+(r.rivalry.rival<r.least.min?'':' fine')}
  cell(amount(r.value),'','num').title=exact(r.value)+(every&&r.quantity?'\n'+t(r.real?'Somme des transactions réelles':'Calculé au prix de l’ordre'):'')
  if(screen==='open')cell(r.end?remaining(r.end):'—','','num').title=r.end?moment(r.end):''
  clientCell(cell('','','client'),r)
 }
 $('empty').hidden=rows.length>0;$('empty').replaceChildren()
 if(!rows.length){
  const none=['category','itemType','place'].find(id=>lists[id].length&&!lists[id].some(i=>i.on)),chosen=picked.characters?$('characters').textContent:$('accounts').value&&$('accounts').selectedOptions[0].textContent
  node($('empty'),'p',none?t(words[none][2]):own.length?t('Aucun résultat avec ces filtres'):t({open:'Aucun ordre en cours',all:'Aucun ordre enregistré'}[screen])+(chosen?' · '+chosen:''))
  if(behindOnly&&!none&&own.length)$('empty').firstChild.textContent=t('Aucun ordre dépassé avec ces filtres')
  if(none||own.length)node($('empty'),'button',t('Réinitialiser les filtres'),resetAll)
  else if(screen==='open'&&orders.some(r=>people.has(r.character)))node($('empty'),'button',t('Voir tous les ordres'),()=>{location.hash='all'})
 }
 document.querySelector('#book .gridWrap').scrollTop=0
}
const isNew=(r,people)=>!r.buy&&!people.get(r.character).off&&r.first>people.get(r.character).fresh
// Summary: latest executions on the left, value of the stock on the right.
function renderSummary(rows,all,people,both){
 renderCounters(rows,all,true,both,people);renderCash(people);renderStockValue(people)
 renderReading($('tradesDate'),'Dernier import',people,lastImport)
 const columns=[['date','Date d’exécution'],['item','Nom'],['client','Client'],['value','Total']],head=$('trades').tHead.rows[0],body=$('trades').tBodies[0]
 head.replaceChildren();body.replaceChildren()
 for(const [key,label] of columns){
  const th=node(head,'th','');if(key==='value')th.className='num'
  if(key===tradesSort)th.setAttribute('aria-sort',tradesDirection===1?'ascending':'descending')
  node(th,'button',t(label)+(key==='value'?' · ISK':'')+(key===tradesSort?(tradesDirection===1?' ↑':' ↓'):''),()=>{tradesDirection=tradesSort===key?-tradesDirection:['date','value'].includes(key)?-1:1;tradesSort=key;tradesPage=0;renderBook()}).className=''
 }
 const newest=(a,b)=>Date.parse(b.date)-Date.parse(a.date)
 rows.sort((a,b)=>tradesSort==='date'?-tradesDirection*newest(a,b):tradesDirection*(tradesSort==='value'?a.value-b.value:textSort(a[tradesSort],b[tradesSort]))||newest(a,b))
 const size=prefs.rows
 tradesPage=turn('trades',tradesPage,rows.length)
 for(const r of rows.slice(tradesPage*size,(tradesPage+1)*size)){
  const tr=node(body,'tr','');let column=0
  const cell=(value,detail,cls='')=>{const td=node(tr,'td',value);td.className=cls;td.dataset.label=t(columns[column++][1]);if(detail)node(td,'span',detail);return td}
  const who=r.clients.people[0]
  cell(zone.date(r.date),zone.time(r.date,true)).title='#'+r.ref
  const name=cell(r.item,(hubs.find(([x])=>x===r.location)?.[1]||r.place)+' · '+r.person,'item');named(name,r)
  node(name.querySelector('b'),'small','× '+count(r.total));name.lastChild.title=r.place+' · '+r.person+' · '+r.account
  const firm=who&&who.corporation!==who.name?who.corporation:'',buyer=cell(who?who.name:t('Non déterminé'),firm,'client');if(firm)buyer.title=who.name+'\n'+firm
  cell(amount(r.value),t(r.buy?'Achat':'Vente'),'num '+(r.buy?'buy':'sell')).title=exact(r.value)+'\n'+t('Prix unitaire')+' : '+exact(r.price)
 }
 $('tradesWhole').hidden=ownPeriod||!rows.length||$('period').value==='day'
 const box=$('tradesEmpty');box.hidden=rows.length>0;box.replaceChildren()
 if(rows.length)return
 const none=['category','itemType','place'].find(id=>lists[id].length&&!lists[id].some(i=>i.on))
 const side=$('side').value,period=$('period').value,quiet=!none&&all&&!itemFilter()
 node(box,'p',t(none?words[none][2]:!all?'Aucune exécution enregistrée':quiet&&period==='day'?{sell:'Aucune vente aujourd’hui',buy:'Aucun achat aujourd’hui'}[side]||'Aucune exécution aujourd’hui':'Aucun résultat avec ces filtres'))
 if(!all)return
 // Nothing sold yet is ordinary at the start of a day: offer a wider view, not a reset.
 const change=(name,id,value)=>node(box,'button',t(name),()=>{$(id).value=value;if(id==='period')ownPeriod=true;tradesPage=0;renderBook()})
 if(quiet){
  if(side&&both.length)change('Achats et ventes','side','')
  if(period==='day')change('Semaine en cours','period','week')
  if(period)change('Tout l’historique','period','')
  else if(!both.length||!side)node(box,'button',t('Réinitialiser les filtres'),resetAll)
 }else node(box,'button',t('Réinitialiser les filtres'),resetAll)
}
// Balance of the characters: like the stock, it only follows the account and the character.
function renderCash(people){
 const box=$('cash'),all=[...people.values()],known=all.filter(c=>c.balance!=null),unread=all.filter(c=>c.balance==null),total=known.reduce((v,c)=>v+c.balance,0);box.replaceChildren()
 const b=node(box,'strong',known.length?amount(total):'—');b.title=(known.length?exact(total)+' ISK\n':'')+t('L’ISK bloqué dans vos ordres d’achat n’est pas compté.')
 if(unread.length&&known.length)node(box,'p',t('Solde inconnu pour')+' : '+unread.map(c=>c.name).join(', '))
 renderReading(node(box,'p',''),'Dernier import',people,lastImport,true)
}
// Balance and stock at CCP's average price, for the same characters. CCP gives no such total.
function worthOf(people,lines){
 const all=[...people.values()],known=all.filter(c=>c.balance!=null)
 return {known,unread:all.filter(c=>c.balance==null),cash:known.reduce((v,c)=>v+c.balance,0),stock:lines.reduce((v,r)=>v+(r.value||0),0),ready:known.length>0&&!!(prices||!lines.length)}
}
function renderWorth(people,lines){
 const box=$('worth'),{known,unread,cash,stock,ready}=worthOf(people,lines);box.replaceChildren()
 const b=node(box,'strong',ready?amount(cash+stock):'—');if(ready)b.title=exact(cash+stock)+' ISK'
 if(!prices&&lines.length)node(box,'p',t(asking?'En cours…':'Prix CCP indisponibles pour le moment.'))
 else if(ready)node(box,'p',t('Portefeuille')+' '+amount(cash)+' + '+t('Stock')+' '+amount(stock))
 if(unread.length&&known.length)node(box,'p',t('Solde inconnu pour')+' : '+unread.map(c=>c.name).join(', '))
 node(box,'p',t('Sans les objets en vente ni l’ISK bloqué dans les achats.'))
}
// Today's stock: it only follows the account and the character. Eight categories, then the others together.
function renderStockValue(people){
 loadPrices()
 const box=$('bars'),types=assetTypes(),lines=book.rows.filter(r=>r.mode==='stock'&&people.has(r.character)).map(r=>assetLine(r,types,people)),cats=new Map();box.replaceChildren();renderWorth(people,lines)
 if(!lines.length){node(box,'p',t('Aucun stock enregistré'));return}
 if(!prices){node(box,'p',t(asking?'En cours…':'Prix CCP indisponibles pour le moment.'));return}
 for(const r of lines)if(r.value){const c=cats.get(r.cat)||{ids:[r.cat],name:r.category,value:0};c.value+=r.value;cats.set(r.cat,c)}
 let list=[...cats.values()].sort((a,b)=>b.value-a.value);const total=list.reduce((v,c)=>v+c.value,0)
 if(list.length>9){const rest=list.slice(8);list=[...list.slice(0,8),{ids:rest.flatMap(c=>c.ids),name:t('Autres catégories')+' · '+count(rest.length),value:rest.reduce((v,c)=>v+c.value,0),rest:true}]}
 node(box,'span',t('Total des assets'));const sum=node(box,'strong',total?amount(total):'—');sum.title=total?exact(total):'';if(total)node(sum,'small','ISK')
 const share=v=>new Intl.NumberFormat(localeOf(lang),{style:'percent',maximumFractionDigits:0}).format(v),most=Math.max(...list.map(c=>c.value))
 for(const c of list){
  const b=node(box,'button','',()=>{
   for(const id of ['assetCategory','assetGroup','assetMeta','assetPlace'])picked[id]=null
   $('assetFind').value=''
   picked.assetCategory=new Set(c.ids);assetPage=0;location.hash='stock'
  }),part=c.value/total
  b.className='bar c'+(c.rest?'':c.ids[0]);b.title=c.name+' : '+exact(c.value)+' ISK\n'+t('Voir ces objets dans le stock')
  node(b,'b',c.name);node(b,'span',amount(c.value));node(b,'em',part<0.01?'< '+share(0.01):share(part))
  node(node(b,'i',''),'i','').style.width=Math.max(0.6,100*c.value/most)+'%'
 }
 const unpriced=lines.filter(r=>r.value==null).length
 node(box,'p',t('Valeur estimée au prix moyen de CCP')+(unpriced?'. '+t('Lignes sans prix')+' : '+count(unpriced):''))
 renderReading(node(box,'p',''),'Date de l’inventaire',people,c=>c.stocked,true)
}
// Whole days, then hours on the last day.
function remaining(end){
 const hours=Math.floor((end-Date.now())/3600000)
 const show=(v,unit)=>lang==='is'?count(v)+' '+(unit==='hour'?'klst.':v%10===1&&v%100!==11?'dagur':'dagar'):new Intl.NumberFormat(localeOf(lang),{style:'unit',unit,unitDisplay:'short'}).format(v)
 return hours>=24?show(Math.floor(hours/24),'day'):hours>=1?show(hours,'hour'):'< '+show(1,'hour')
}
async function loadPrices(){
 if(prices&&Date.now()-pricesAt<3600000||Date.now()-pricesAt<60000)return
 pricesAt=Date.now();asking=true
 try{prices=(await api('prices')).prices||prices}catch{}
 asking=false
 if(['summary','stock','containers','review','map'].includes(screen)&&profile&&book)renderBook()
}
const typeOf=(id,[name,cat,category,group,groupName,meta,metaName])=>({id,name,cat:cat??0,category:cat==null?t('Sans catégorie'):category||'#'+cat,group,groupName:groupName||'—',meta,metaName})
const assetTypes=()=>new Map(Object.entries(book.types).map(([id,x])=>[+id,typeOf(+id,x)]))
// A stock line as shown. Value is an estimate: CCP average price, never for a blueprint copy.
function assetLine(r,types,people){
 const i=types.get(r.type),person=people.get(r.character),price=r.copy?null:prices?.[r.type]??null
 return {type:r.type,location:r.location,copy:r.copy,item:i.name,meta:i.metaName||'',cat:i.cat,category:i.category,group:i.groupName,person:person.name,account:person.account,place:placeName(r.location),quantity:r.total,price,value:price==null?null:price*r.total}
}
function assetNotes(people,basis,date,warning){
 $(basis).textContent=prices?t('Valeur estimée au prix moyen de CCP'):t('Prix CCP indisponibles pour le moment.')
 renderReading($(date),'Date de l’inventaire',people,c=>c.stocked)
 const warnings=warningsOf(people);$(warning).hidden=!warnings.length;$(warning).textContent=warnings.join(' · ')
}
// From the analysis of the stock. who: one character, null for the chosen ones. place: the station to look at, null for the view of all their places.
// The former choice of characters comes back on return.
let visit=null
function visitMap(who,place,item=null){
 visit={characters:picked.characters,account:$('accounts').value,top:scrollY};if(who!=null)picked.characters=new Set([who]);picked.mapCategory=null;$('mapFind').value='';picked.mapItem=item==null?null:new Set([item])
 stockMap.aim(place);location.hash='map'
}
// The map is in view on arrival, with the top of the details on a phone. The way back returns to the line that was clicked.
function arrive(top){
 if(top!=null)scrollTo(0,top);else if(visit&&screen==='map')scrollTo(0,phone.on()?$('mapCanvas').getBoundingClientRect().top+scrollY-110:0)
}
function leaveMap(){
 if(visit&&screen==='review'){picked.characters=visit.characters;$('accounts').value=visit.account}
 visit=null;stockMap.aim()
}
$('mapReturn').onclick=()=>{location.hash='review'}
function renderMap(){
 $('mapReturn').hidden=!visit;$('mapReturn').textContent='← '+t('Analyse du stock')
 loadPrices()
 const people=chosenPeople(),types=assetTypes()
 assetNotes(people,'mapBasis','mapDate','mapWarning')
 const held=[...book.held??=new Set(book.rows.filter(r=>r.mode==='stock').map(r=>r.type))].map(x=>types.get(x)),sorted=list=>list.sort((a,b)=>textSort(a.name,b.name))
 const cats=sorted([...new Map(held.map(i=>[i.cat,{id:i.cat,name:i.category}])).values()]),items=sorted(held.filter(i=>!picked.mapCategory||picked.mapCategory.has(i.cat)))
 // An item outside the chosen categories is no longer chosen.
 if(picked.mapItem&&!items.some(i=>picked.mapItem.has(i.id)))picked.mapItem=null
 choices('mapCategory',cats,cats);choices('mapItem',items,items)
 const one=picked.mapItem&&[...picked.mapItem][0]
 // A free search, on a computer: every item whose name holds the words. Up to four, they are linked to their places on the map.
 const words=phone.device?[]:plain($('mapFind').value).split(/\s+/).filter(Boolean),hit=new Map(),fits=id=>{if(!hit.has(id))hit.set(id,words.every(w=>plain(types.get(id).name).includes(w)));return hit.get(id)}
 const rows=book.rows.filter(r=>r.mode==='stock'&&people.has(r.character)&&(one?r.type===one:!picked.mapCategory||picked.mapCategory.has(types.get(r.type).cat))&&(!words.length||fits(r.type)))
 const found=words.length?sorted([...new Set(rows.map(r=>r.type))].map(id=>types.get(id))):[]
 stockMap.show(rows.map(r=>assetLine(r,types,people)),one?types.get(one).name:null,!!picked.mapCategory||!!one||words.length>0,found.length&&found.length<5?found:null,found.length>4?t('Objets trouvés')+' : '+count(found.length)+'. '+t('Précisez le nom : à partir de 4 objets ou moins, leurs images sont reliées à leurs lieux.'):'')
 renderResets()
}
// Blocks of the stock: a quick way to the category filter, which they share. The first click keeps one category, the next ones add or remove.
function pickBlock(id,before,held){
 const now=new Set(id===-1?[]:held.filter(x=>before?.has(x)))
 if(id!==-1&&!now.delete(id))now.add(id)
 return !now.size||now.size===held.length?null:now
}
// One block: name, value and quantity of its lines. now: something is chosen. on: this block is part of it.
function stockBlock(box,{cls,name,list,id,now,on,off,title,ready,pick,quantity}){
 const sum=key=>list.reduce((v,r)=>v+(r[key]||0),0),el=node(box,'button','',()=>pick(id));el.type='button';el.dataset.cat=id;el.disabled=off
 el.className=cls+(list.length?'':' none')+(now?on?' on':' off':'');el.setAttribute('aria-pressed',String(on));if(!off)el.title=t(title)
 node(el,'span',name);// Nothing priced in a block: a dash, not a value of zero.
 const priced=ready&&(!list.length||list.some(r=>r.value!=null)),b=node(el,'b',priced?amount(sum('value')):'—');b.title=priced?exact(sum('value')):'';if(priced)node(b,'small','ISK')
 if(quantity)node(el,'span',t('Quantité')+' : '+count(sum('quantity')))
 return b
}
// The blocks are drawn again at each click: the focus and the sideways scroll stay.
function redraw(box,fill){
 const before=box.contains(document.activeElement)?document.activeElement.dataset.cat:null,left=box.scrollLeft;box.replaceChildren();fill()
 if(before!=null)box.querySelector('[data-cat="'+before+'"]')?.focus();box.scrollLeft=left
}
const addMore='Cliquez pour n’afficher que cette catégorie, puis sur d’autres blocs pour les ajouter ou les retirer.',addPlace='Cliquez pour n’afficher que ce lieu, puis sur d’autres blocs pour les ajouter ou les retirer.'
// Blocks of the places the player chose to show (picked[show]): the main hubs first, then the largest. One more holds every other place, so that the sum stays the total.
// They share the choice of the list "Hub" (picked[key]). all: lines before the filters, for the order. found: lines of every place.
function drawHubs(boxId,key,show,all,found){
 const held=new Set(all.map(x=>x.place)),sums=new Map();for(const x of all)sums.set(x.place,(sums.get(x.place)||0)+(x.value||0));placeChoices(show,held)
 const more=[...picked[show]].filter(x=>held.has(x)&&!hubs.some(([hub])=>hub===x)).sort((a,b)=>sums.get(b)-sums.get(a)||a-b)
 const seen=[...hubs.filter(([x])=>picked[show].has(x)).map(([x,name])=>[x,name,'h'+hubs.findIndex(([hub])=>hub===x)]),...more.map((x,n)=>[x,placeName(x),'p'+n%4])]
 const main=new Set(seen.map(([x])=>x)),others=[...held].filter(x=>!main.has(x)),now=picked[key],groups=[...[...main].filter(x=>held.has(x)),...(others.length?[0]:[])]
 const on=new Set(groups.filter(x=>!now||(x?now.has(x):others.some(y=>now.has(y)))))
 const choose=id=>{
  const next=pickBlock(id,now&&on,groups),rest=now&&on.has(0)&&id?others.filter(x=>now.has(x)):others
  picked[key]=next||rest.length<others.length?new Set([...next||groups].flatMap(x=>x?[x]:rest)):null;firstPages();renderBook()
 }
 redraw($(boxId),()=>{
  const lines=id=>found.filter(r=>id?r.place===id:!main.has(r.place)&&(!now||!on.has(0)||now.has(r.place)))
  ;[...seen,...others.length?[[0,t('Autres lieux'),'h5']]:[]].forEach(([id,name,cls])=>stockBlock($(boxId),{cls,name,list:lines(id),id,now:!!now,on:on.has(id),off:!groups.includes(id),title:addPlace,ready:true,pick:choose,quantity:true}))
 })
 $(boxId).hidden=false
}
// Name of an EVE category. 0: an item CCP does not describe.
const categoryName=x=>x?catalogue.cats[x]||Object.values(book.types).find(i=>i[1]===x)?.[2]||'#'+x:t('Sans catégorie')
// Blocks of Mes stocks: the total, always there, and the categories the player chose to show. ids: categories held. found: lines of every category, rows: those of the chosen ones.
// now: chosen categories, null for all. ready: the prices are known. all: name of the total. pick: called with a category, or -1 for the total.
function drawBlocks(boxId,{ids,found,rows,now,ready,all,pick}){
 const parts=blockChoices('blocks',ids)
 const box=$(boxId);box.hidden=false
 redraw(box,()=>{
  // The total counts every category, shown or not.
  const unpriced=ready?rows.filter(r=>r.value==null).length:0,b=stockBlock(box,{cls:'all',name:t(all),list:rows,id:-1,now:false,on:!now,title:'Afficher toutes les catégories',ready,pick})
  if(unpriced)b.title+='\n'+t('Lignes sans prix')+' : '+count(unpriced)
  for(const p of parts)if(picked.blocks.has(p.id))categoryBlock(box,p.id,found,now,!ids.includes(p.id),ready,pick)
 })
}
// List of the categories to show: those held, the usual ones and those already chosen.
function blockChoices(id,held){
 const parts=[...new Set([...held,...firstBlocks,...picked[id]])].map(id=>({id,name:categoryName(id)})).sort((a,b)=>textSort(a.name,b.name))
 choices(id,parts,parts);return parts
}
const categoryBlock=(box,id,found,now,off,ready,pick)=>stockBlock(box,{cls:'c'+id,name:categoryName(id),list:found.filter(r=>r.cat===id),id,now:!!now,on:!now||now.has(id),off,title:addMore,ready,pick,quantity:true})
// Blocks of Valorisation: the categories held that the player chose to show, the largest first. The order comes from the whole stock (all), so that no block moves when a filter changes.
// A hidden block changes neither the total nor the filter.
function drawCategories(boxId,show,{all,found,now,pick}){
 const box=$(boxId),more=$(boxId+'More'),sums=new Map();for(const x of all)if(x.quantity)sums.set(x.cat,(sums.get(x.cat)||0)+(x.value||0))
 blockChoices(show,sums.keys())
 const ids=[...sums].filter(([x])=>picked[show].has(x)).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(x=>x[0]);box.hidden=!ids.length
 redraw(box,()=>{for(const id of ids)categoryBlock(box,id,found,now,false,true,pick)})
 more.replaceChildren();more.hidden=!now
 if(now){const b=node(more,'button',t('Toutes les catégories'),()=>pick(-1));b.type='button';b.className='secondary'}
}
// Spreadsheets: every line the filters keep, on all the pages, in the order of the screen.
const outName=n=>t('Exporter (tableur)')+' : '+count(n)
function outButton(id,rows,run){const b=$(id);b.textContent=outName(rows.length);b.disabled=!rows.length;b.onclick=()=>saveSheet(b,run)}
async function saveSheet(button,run){
 button.disabled=true
 try{await run()}catch{ask(t('Le fichier n’a pas pu être créé.'),{notice:true})}
 button.disabled=false
}
// Name and content of a filter as the player set it. A choice gives the names ticked, not only their number.
function filterLine(id){
 const el=$(id),label=($(id+'Name')||el.closest('label')?.querySelector('[data-i]'))?.textContent||'',now=picked[id]
 return [label,Object.hasOwn(picked,id)?now?lists[id].filter(i=>now.has(i.id)).map(i=>i.name).join(', ')||t(words[id][2]):t(words[id][0]):el.tagName==='SELECT'?el.selectedOptions[0]?.textContent||'':el.value.trim()||'—']
}
async function sheetFile(name,title,columns,rows,used,notes=[]){
 const now=Date.now(),people=chosenPeople()
 const about=[[t(title)+' · EMA Cloud',''],[t('Date de l’export'),zone.date(now)+' '+zone.time(now)+' · '+zone.label],[t('Lignes'),count(rows.length)],[t('Personnages'),[...people.values()].map(p=>p.name+' ('+p.account+')').join(', ')],...used,...notes]
 save('ema-'+name+'-'+new Date((zone.serial(now)-25569)*86400000).toISOString().slice(0,10)+'.xlsx',await sheet.make([{name:t(title),columns,rows},{name:t('Filtres'),columns:[['','text',34],['','text',90]],rows:about,plain:true}]))
}
const inZone=name=>t(name)+' ('+zone.label+')',priced=name=>t(name)+' (ISK)'
function exportOrders(rows){
 const columns=[[inZone('Date de l’ordre'),'date',20],[inZone('Dernière exécution'),'date',20],[t('Sens'),'text',10],[t('État'),'text',20],[t('Nom'),'text',38],[t('Catégorie'),'text',18],[t('Personnage'),'text',22],[t('Compte'),'text',20],[t('Lieu'),'text',50],[t('Quantité exécutée'),'count',14],[t('Quantité initiale'),'count',14],[priced('Prix unitaire'),'isk',18],[priced('Montant'),'isk',20],[t('Clients'),'text',40]]
 return sheetFile('historique',screens.all[1],columns,rows.map(r=>[zone.serial(r.date),r.last?zone.serial(r.last):null,t(r.buy?'Achat':'Vente'),r.stateName,r.item,r.category,r.person,r.account,r.place,r.quantity,r.total,r.price,r.value,r.clients.people.map(c=>c.name+(c.guess?' ('+t('estimé')+')':'')).join(', ')]),
  ['period','side','state','category','itemType','place','find'].map(filterLine),[[t('Montant'),t('Somme des transactions réelles quand EMA les connaît toutes, sinon calcul au prix de l’ordre.')]])
}
function exportStock(rows,ids=[],used=ids.map(filterLine)){
 const columns=[[t('Nom'),'text',38],[t('Méta-groupe'),'text',16],[t('Catégorie'),'text',18],[t('Type d’objet'),'text',26],[t('Personnage'),'text',22],[t('Compte'),'text',20],[t('Lieu'),'text',50],[t('Quantité'),'count',14],[t('Copie de plan'),'text',16],[priced('Prix moyen de CCP'),'isk',20],[priced('Valeur'),'isk',20]]
 return sheetFile('stocks',screens.stock[1],columns,rows.map(r=>[r.item,r.meta,r.category,r.group,r.person,r.account,r.place,r.quantity,r.copy?t('Oui'):'',r.price,r.value]),used,[[t('Valeur'),t('Valeur estimée au prix moyen de CCP, sans les objets en vente. Une case vide : aucun prix connu.')]])
}
// Stock: CCP's inventory.
function renderAssets(){
 loadPrices()
 const people=chosenPeople(),types=assetTypes()
 const base=book.rows.filter(r=>r.mode==='stock'&&people.has(r.character)),held=book.held??=new Set(book.rows.filter(r=>r.mode==='stock').map(r=>r.type)),all=[...held].map(x=>types.get(x))
 const unique=(items,id,name)=>[...new Map(items.map(i=>[i[id],{id:i[id],name:i[name]}])).values()].sort((a,b)=>textSort(a.name,b.name))
 // Category limits the types. An item hidden this way keeps its own tick.
 const chosen=i=>!picked.assetCategory||picked.assetCategory.has(i.cat),ofGroup=i=>!picked.assetGroup||picked.assetGroup.has(i.group),inCat=all.filter(chosen),inGroup=inCat.filter(ofGroup)
 const metas=items=>unique(items,'meta','metaName').map(m=>m.id?m:{...m,name:t('Sans méta-groupe')})
 choices('assetCategory',unique(all,'cat','category'),unique(all,'cat','category'))
 choices('assetGroup',unique(all,'group','groupName'),unique(inCat,'group','groupName'))
 choices('assetMeta',metas(all),metas(inGroup))
 placeChoices('assetPlace',book.stores??=new Set(book.rows.filter(r=>r.mode==='stock').map(r=>r.location)))
 // Every word typed is in the name, in any order: "burst rash" finds the right module.
 const typed=plain($('assetFind').value).split(/\s+/).filter(Boolean),wanted=new Set(all.filter(i=>{const name=plain(i.name);return ofGroup(i)&&(!picked.assetMeta||picked.assetMeta.has(i.meta))&&typed.every(x=>name.includes(x))}).map(i=>i.id))
 // A block keeps its amount when its category is not chosen: every filter but the category.
 const found=base.filter(r=>wanted.has(r.type)&&(!picked.assetPlace||picked.assetPlace.has(r.location))).map(r=>assetLine(r,types,people)),rows=found.filter(chosen)
 const sum=(list,key)=>list.reduce((v,r)=>v+(r[key]||0),0)
 drawBlocks('assetBlocks',{ids:everything.assetCategory,found,rows,now:picked.assetCategory,ready:!!prices,all:'Total des assets',pick:id=>{picked.assetCategory=pickBlock(id,picked.assetCategory,everything.assetCategory);assetPage=0;renderBook()}})
 assetNotes(people,'assetBasis','assetDate','assetWarning')
 const columns=[['item','Nom'],['meta','Méta-groupe'],['category','Catégorie'],['group','Groupe'],['person','Personnage'],['place','Lieu'],['quantity','Quantité'],['value','Valeur']],head=$('assetRows').tHead.rows[0],body=$('assetRows').tBodies[0]
 head.replaceChildren();body.replaceChildren()
 for(const [key,label] of columns){
  const number=['quantity','value'].includes(key),th=node(head,'th','');if(number)th.className='num'
  if(key===assetSort)th.setAttribute('aria-sort',assetDirection===1?'ascending':'descending')
  node(th,'button',t(label)+(key==='value'?' · ISK':'')+(key===assetSort?(assetDirection===1?' ↑':' ↓'):''),()=>{assetDirection=assetSort===key?-assetDirection:number?-1:1;assetSort=key;assetPage=0;renderAssets()}).className=''
 }
 rows.sort((a,b)=>assetDirection*(['quantity','value'].includes(assetSort)?(a[assetSort]??-1)-(b[assetSort]??-1):textSort(a[assetSort],b[assetSort]))||textSort(a.item,b.item))
 outButton('assetOut',rows,()=>exportStock(rows,['assetCategory','assetGroup','assetMeta','assetFind','assetPlace']))
 const size=prefs.rows;assetPage=turn('assets',assetPage,rows.length)
 for(const r of rows.slice(assetPage*size,(assetPage+1)*size)){
  const tr=node(body,'tr','');let column=0
  const cell=(value,detail,cls='')=>{const td=node(tr,'td',value);td.className=cls;td.dataset.label=t(columns[column++][1]);if(detail)node(td,'span',detail);return td}
  named(cell(r.item,r.copy&&t('Copie de plan'),'item'),r)
  cell(r.meta||'—');cell(r.category);cell(r.group);cell(r.person,r.account);cell(r.place,'','place').title=placeTitle(r.location)
  cell(count(r.quantity),'','num');cell(r.value==null?'—':amount(r.value),'','num').title=r.value==null?'':exact(r.price)+' × '+count(r.quantity)
 }
 // With a name typed: total of every line found, on all the pages.
 const foot=$('assetRows').tFoot.rows[0];foot.replaceChildren();foot.hidden=!typed.length||!rows.length
 if(!foot.hidden){
  const add=(value,label,cls)=>{const td=node(foot,'td',value);td.className=cls;td.dataset.label=label;return td},priced=rows.filter(r=>r.value!=null),name=add(t('Total des lignes trouvées'),'','')
  name.colSpan=6;if(prices&&priced.length<rows.length)node(name,'span',t('Lignes sans prix')+' : '+count(rows.length-priced.length))
  add(count(sum(rows,'quantity')),t('Quantité'),'num');add(priced.length?amount(sum(priced,'value')):'—',t('Valeur'),'num').title=priced.length?exact(sum(priced,'value'))+' ISK':''
 }
 $('assetEmpty').hidden=rows.length>0;$('assetEmpty').replaceChildren()
 if(!rows.length){
  const none=['assetCategory','assetGroup','assetMeta','assetPlace'].find(id=>lists[id].length&&!lists[id].some(i=>i.on))
  node($('assetEmpty'),'p',t(none?words[none][2]:base.length?'Aucun résultat avec ces filtres':'Aucun stock enregistré'))
  if(none||base.length)node($('assetEmpty'),'button',t('Réinitialiser les filtres'),resetAll)
 }
}
$('assetPrev').onclick=()=>{assetPage--;renderAssets()}
$('assetNext').onclick=()=>{assetPage++;renderAssets()}
for(const [name,[id]] of Object.entries(screens))$(id).onclick=()=>{location.hash=name}
window.onhashchange=()=>{const before=screen,top=visit?.top;readAddress();if(before!==screen){finance.entered();phone.entered();if(screen==='containers')shelves.recall();feedback.entered();firstPages();for(const id in words)closePanel(id);if(before==='map')leaveMap();if(!['review','map'].includes(screen))review.all()}draw();if(before!==screen)arrive(before==='map'&&screen==='review'?top:null)}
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
$('prev').onclick=()=>{page--;renderBook()}
$('next').onclick=()=>{page++;renderBook()}
function resetAll(){resetFilters();draw()}
const resets=['reset','tradesReset','assetReset','analysisReset','rankingReset','mapReset','worthReset','boxReset','gainReset']
for(const id of resets)$(id).onclick=resetAll
$('behind').onclick=()=>{behindOnly=!behindOnly;firstPages();renderBook()}
for(const [id,period] of [['whenDay','day'],['whenAll','']])$(id).onclick=()=>{$('period').value=period;if(isBrief(screen))ownPeriod=true;tradesPage=0;renderBook()}
$('tradesPrev').onclick=()=>{tradesPage--;renderBook()}
$('tradesNext').onclick=()=>{tradesPage++;renderBook()}
let typing
for(const key of filters)$(key).addEventListener(typedIn.includes(key)?'input':'change',()=>{
 clearTimeout(typing);if(key==='period'&&isBrief(screen))ownPeriod=true
 typing=setTimeout(()=>{firstPages();renderBook()},typedIn.includes(key)?180:0)
})
// One dialog for questions, names and notices. Resolves to null when cancelled.
// value: a text to type. choices: a list of [value, text], the first one selected.
function ask(text,{value,notice,danger,max=40,choices}={}){
 const box=$('dialog'),input=$('dialogInput'),pick=$('dialogSelect'),ok=$('dialogOk')
 pick.hidden=!choices;pick.replaceChildren(...(choices||[]).map(([v,label])=>new Option(label,v)))
 $('dialogText').textContent=text
 input.maxLength=max;input.hidden=value===undefined;input.value=value||''
 $('dialogCancel').hidden=!!notice
 $('dialogCancel').textContent=t('Annuler');ok.textContent=t(notice?'Fermer':'Confirmer');ok.className=danger?'danger':''
 box.returnValue='';box.showModal()
 return new Promise(done=>{box.onclose=()=>done(box.returnValue!=='ok'?null:choices?pick.value:value===undefined?true:input.value.trim()||null)})
}


// On every screen: the characters CCP no longer lets EMA read. A character whose import is switched off waits for nothing.
function drawAccess(){
 const box=$('access'),lost=(profile?.accounts||[]).flatMap(a=>a.characters.filter(c=>c.status==='revoked'&&!c.off).map(c=>({...c,account:a.id})))
 box.replaceChildren();box.hidden=!lost.length;if(!lost.length)return
 node(box,'p',t('CCP refuse l’accès à ces personnages. Leurs données ne sont plus mises à jour.'))
 const row=node(box,'div','');row.className='row'
 for(const c of lost.slice(0,3)){const b=node(row,'button',t('Renouveler')+' : '+c.name);b.disabled=importing;b.onclick=()=>start({account:c.account})}
 if(lost.length>3){const b=node(row,'button','+ '+count(lost.length-3)+' · '+t('Comptes EVE'));b.className='secondary';b.onclick=()=>$('goAccounts').click()}
}
// A name of the game inside a sentence, with its copy button.
function mention(id,text,name){
 const [before,after='']=t(text).split('{nom}');$(id).replaceChildren(before);node($(id),'b',name).append(copyButton(name));$(id).append(after)
}
// The time of the game, whatever the zone chosen. The clock of the device can be wrong: the answers of EMA correct it.
const clock=(()=>{
 let shift=0,next=0
 function draw(){
  clearTimeout(next);const now=Date.now()+shift
  for(const id of ['eveClock','phoneClock']){$(id).textContent=new Date(now).toISOString().slice(11,16)+' EVE Time';$(id).title=new Intl.DateTimeFormat(localeOf(lang),{dateStyle:'full',timeZone:'UTC'}).format(now)}
  if(!document.hidden)next=setTimeout(draw,60050-now%60000)
 }
 document.addEventListener('visibilitychange',draw)
 return {draw,set(date){const at=Date.parse(date);if(!at)return;const now=at+500-Date.now();if(Math.abs(now-shift)>1500){shift=now;draw()}}}
})()
function draw(){
 document.documentElement.lang=lang
 $('lang').value=lang;sessionStorage.lang=lang;try{localStorage.emaLang=lang}catch{}
 document.querySelectorAll('[data-i]').forEach(n=>n.textContent=t(n.dataset.i));info.scan()
 mention('contact','Pour contacter l’administrateur, écrivez à {nom} dans EVE Online.',administrator);mention('channel','Canal de discussion dans EVE Online : {nom}',channel)
 $('assetFind').placeholder=$('boxFind').placeholder=$('mapFind').title=t('Nom anglais, même incomplet');$('mapFind').placeholder=t('Recherche libre');$('boxName').placeholder=t('Vaisseau ou conteneur')
 mention('aboutContact','Pour une question ou une erreur, écrivez à {nom} dans EVE Online.',administrator)
 mention('aboutChannel','Vous pouvez aussi rejoindre le canal de discussion {nom} dans EVE Online : cherchez ce nom dans les canaux de discussion du jeu.',channel);clock.draw()
 placeAbout()
 $('zoneField').hidden=!profile;if(profile&&document.activeElement!==$('zone'))fillZones($('zone'))
 if(profile&&screen==='news')news.show()
 if(profile&&screen==='feedback')feedback.show()
 $('login').hidden=!!profile||loading||failed;document.title=$('login').hidden?'EMA Cloud · '+t('Espace joueur'):'EVE Market Aggregator'
 $('retry').hidden=!(failed||profile&&!book&&!busy);$('admin').hidden=!profile?.admin;$('profile').hidden=!profile
 switchScreen();drawAccess()
 $('people').tBodies[0].replaceChildren()
 if(!profile)return
 if(jobs)renderJobs()
 options('accounts','Tous les comptes',profile.accounts)
 const visible=profile.accounts.filter(a=>!$('accounts').value||a.id==$('accounts').value)
 peopleChoices('characters',visible)
 renderBook();renderFees()
 if(screen!=='accounts')return
 $('offNote').hidden=!all().some(c=>c.off);$('offNote').textContent=t(offNote)
 const columns=['Personnage','Portefeuille','Achats','Ventes','Stocks','Dernier import','Import',''],body=$('people').tBodies[0],head=$('people').tHead.rows[0];head.replaceChildren()
 for(const [n,name] of columns.entries())node(head,'th',name&&t(name)+(n===1?' · ISK':n===5?' · '+zone.label:'')).className=n>0&&n<5?'num':''
 const kept=new Set(pages.show($('peoplePages'),'people',visible.flatMap(a=>a.characters).filter(c=>!picked.characters||picked.characters.has(c.id)),draw))
 for(const a of visible){
  const people=a.characters.filter(c=>kept.has(c))
  if(!people.length)continue
  const top=node(body,'tr','');top.className='account'
  const title=node(top,'td','');title.colSpan=4;node(title,'b',a.label);node(title,'span',count(a.characters.length)+' '+t(a.characters.length>1?'personnages':'personnage'))
  if(living(a)>3)node(title,'span',t('Un compte EVE contient 3 personnages au plus. Utilisez « Changer de compte » pour corriger.')).className='tooMany'
  const tools=node(top,'td','');tools.colSpan=4;tools.className='tools'
  node(tools,'button',t('Ajouter un personnage'),()=>start({account:a.id}))
  node(tools,'button',t('Renommer'),async()=>{const label=await ask(t('Nom du compte'),{value:a.label});if(label)run(()=>api('rename',{account:a.id,label}))})
  node(tools,'button',t('Effacer les données'),()=>eraseAccount(a)).className='danger'
  for(const c of people){
   const tr=node(body,'tr','');tr.className='pilot'+(c.off?' off':'');let n=0
   const cell=(value,cls='')=>{const td=node(tr,'td',value);td.className=cls;td.dataset.label=columns[n]&&t(columns[n]);n++;return td}
   const name=cell('');node(name,'b',c.name);name.title='#'+c.cid
   if(c.current)node(name,'span',t('connecté')).className='badge'
   cell(c.balance==null?'—':amount(c.balance),'num').title=c.balance==null?'':exact(c.balance)
   for(const [k,cls] of [['buy',' buy'],['sell',' sell'],['assets','']])cell(c.counts?.[k]==null?'—':count(c.counts[k]),'num'+cls)
   const last=cell(c.synced?stamp(c.synced*1000):t('Aucun import'))
   if(c.status)node(last,'span',c.status==='partial'?partialMessage(c).slice(c.name.length+3):t({transfer:'Personnage transféré. Accès suspendu.',revoked:'Autorisation à renouveler',error:'Échec ESI. Dernières données conservées.'}[c.status])).className='state'
   const wanted=node(cell('','auto'),'button',t(c.off?'Désactivé':'Activé'),()=>run(()=>api('auto-character',{id:c.id,on:!!c.off})))
   wanted.className='switch';wanted.setAttribute('role','switch');wanted.setAttribute('aria-checked',String(!c.off));wanted.title=t('Import automatique et « Import des données »');wanted.setAttribute('aria-label',c.name+' · '+wanted.title)
   const own=cell('','tools')
   if(c.status==='revoked')node(own,'button',t('Renouveler'),()=>start({account:a.id}))
   else if(c.status!=='transfer')node(own,'button',t('Importer'),()=>importAll([c]))
   if(roomFor(a).length){const b=node(own,'button',t('Changer de compte'),()=>moveCharacter(a,c));b.className='move';b.setAttribute('aria-label',t('Changer de compte')+' : '+c.name)}
   if(!c.current)node(own,'button',t('Retirer'),async()=>{if(await ask(c.name+'\n\n'+t('Retirer ce personnage et son historique de ce profil ? Cette action est irréversible.')+'\n\n'+t(limits),{danger:true}))run(async()=>{await api('unlink',{id:c.id});await loadBook()})})
  }
 }
 lock()
}
// CCP never says which EVE account a character belongs to: the player puts it right here. A transferred character no longer takes a place.
const living=a=>a.characters.filter(c=>c.status!=='transfer').length
const roomFor=a=>[...profile.accounts.filter(b=>b!==a&&living(b)<3).map(b=>[b.id,b.label]),...(a.characters.length>1?[['new',t('Nouveau compte')]]:[])]
async function moveCharacter(a,c){
 const to=await ask(c.name+'\n\n'+t('Choisissez le compte EVE de ce personnage. Tout son historique est conservé.'),{choices:roomFor(a)});if(!to)return
 await run(async()=>{
  await api('move',{id:c.id,account:to==='new'?null:Number(to)})
  // The account filter could hide the character that has just moved.
  $('accounts').value=''
  const home=profile.accounts.find(b=>b.characters.some(x=>x.id===c.id))
  return t('{personnage} est maintenant dans le compte {compte}.').replace('{personnage}',()=>c.name).replace('{compte}',()=>home.label)
 })
}
const offNote='Import désactivé : les données déjà enregistrées restent affichées. Après environ 30 jours de pause, il manquera une partie de l’historique, car CCP ne redonne pas les données plus anciennes.'
const limits='CCP ne redonne que les 90 derniers jours d’ordres terminés, les 30 derniers jours de frais et environ 30 jours de transactions. Tout ce qui est plus ancien ne pourra pas être réimporté.'
// Erases the data of one account. The account stays linked: the next import reads again what CCP still gives.
function eraseAccount(a){
 const box=$('erase'),ids=new Set(a.characters.map(c=>c.id))
 const dates=[...book?.rows||[],...book?.fees||[]].filter(r=>ids.has(r.character)&&r.date).map(r=>Date.parse(r.date)),first=dates.reduce((v,x)=>x<v?x:v,Infinity)
 $('eraseTitle').textContent=t('Effacer les données du compte')+' : '+a.label
 $('eraseWhat').textContent=t('Seront effacés d’EMA Cloud : ordres, transactions, frais, stocks, soldes et clients. Le compte reste lié et vos autres comptes ne changent pas.')+' '+t('Personnages')+' : '+a.characters.map(c=>c.name).join(', ')+'.'
 $('eraseOldest').hidden=first===Infinity;$('eraseOldest').textContent=first===Infinity?'':t('Votre plus ancienne donnée pour ce compte')+' : '+zone.date(first,{dateStyle:'short'})
 $('eraseSure').checked=false;$('eraseOk').disabled=true;box.returnValue='';box.showModal()
 box.onclose=()=>{if(box.returnValue==='ok'&&$('eraseSure').checked)run(async()=>{await api('erase',{account:a.id,confirm:true});await loadBook();return t('Données effacées.')})}
}
$('eraseSure').onchange=()=>{$('eraseOk').disabled=!$('eraseSure').checked}
$('eraseExport').onclick=async()=>{$('eraseExport').disabled=true;await run(exportData);$('eraseExport').disabled=false}
function clearSession(){
 book=null;jobs=null;clearTimeout(saving);saving=0;readPrefs();stockMap.clear();analysis.clear();finance.clear();worth.clear();review.clear();shelves.clear();feedback.clear();phone.clear();uses.clear();feesSize=10;$('jobs').hidden=true;resetFilters();delete sessionStorage.screen
 history.replaceState(null,'','/');readAddress()
 for(const key of ['lines','itemType','category','itemTypePanel','categoryPanel','counters','tradesDate','tradesEmpty','bars','cash','worth','nextRead','assetBlocks','assetDate','oldest','lastImport','columns','basis','mapBasis','mapDate','mapWarning','assetWarning','placePanel','assetPlacePanel','blocksPanel','hubsPanel','worthShownPanel','worthSpotsPanel','worthShown','worthSpots','hubs','place','assetPlace','blocks','remaining','orderWarning','rivalRead','behind'])$(key).replaceChildren()
 for(const id of ['characters','phoneWho','assetCategory','assetGroup','assetMeta','meta','mapCategory','mapItem','worthCategory','worthGroup','worthMeta','worthPlace','boxCategory','boxPlace','gainCategory'])for(const x of [id,id+'Panel'])$(x).replaceChildren()
 $('assetRows').tFoot.rows[0].replaceChildren()
 for(const id of ['assetRows','trades','people']){$(id).tHead.rows[0].replaceChildren();$(id).tBodies[0].replaceChildren()}
 news.clear();for(const id of ['fees','erase'])if($(id).open)$(id).close()
 profile=null;$('totals').replaceChildren();$('accounts').replaceChildren();document.body.classList.remove('nobody');$('nobody').hidden=true}
const invalid='Réponse CCP non reconnue'
const reasons={account_name:'Nom de compte déjà utilisé.',account_full:'Ce compte a déjà 3 personnages.',link_changed:'Le rattachement a changé. Relancez l’ajout.',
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
 signature:'Échec de la vérification du jeton CCP.',
 pen_refused:'Ce pseudonyme n’est pas accepté. Choisissez-en un autre, de 3 à 20 caractères.',
 pen_taken:'Ce pseudonyme est déjà pris. Choisissez-en un autre.',
 feedback_limit:'Vous avez déjà écrit 5 messages en 24 heures. Réessayez plus tard.',
 feedback_gone:'Ce message n’existe plus.'
}
function attemptKey(state){return 'emaSSO.'+state}
async function api(action,params={}){
 if(demo)return received(await demo(action,params),action)
 let r;try{r=await fetch('/api/ema?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params)})}catch{throw Object.assign(Error('Connexion impossible'),{reason:action+'_network'})}
 clock.set(r.headers.get('Date'))
 if(r.status===403){const had=!!profile;clearSession();throw Object.assign(Error('Session expirée'),{expected:had||action==='profile'})}
 if(r.status===429)throw Object.assign(Error('Trop de demandes. Patientez une minute.'),{expected:true})
 if(!r.ok)throw Object.assign(Error(r.status===400?'Vérifiez les champs':'Connexion impossible'),{reason:action+'_HTTP_'+r.status})
 const d=await r.json()
 if(d.error){
  const key=action==='sync'&&d.error==='invalid_grant'?'Autorisation EVE expirée ou révoquée. Utilisez « Ajouter un personnage » pour la renouveler.':reasons[d.error]?reasons[d.error]:d.error.startsWith('esi_')?'Échec ESI. Dernières données conservées.':d.error.startsWith('storage_')?'Enregistrement du profil impossible. Réessayez.':(/^http_/.test(d.error)?reasons.network:invalid)
  if(profile&&action==='sync'&&d.error==='invalid_grant')for(const c of all())if(c.id===params.id)c.status='revoked'
  throw Object.assign(Error(key),{reason:d.error,expected:['invalid_grant','esi_limited','pen_refused','pen_taken','feedback_limit','feedback_gone'].includes(d.error)})
 }
 return received(d,action)
}
async function received(d,action){
 if(d.accounts){
  lang=d.lang;profile=d;loading=failed=false
  // A choice being saved wins over the answer to an earlier request.
  if(d.prefs&&!saving)readPrefs(d.prefs)
  // During an import the lists stay as they are: the new data comes at the end.
  if(importing&&action==='sync'){if(screen==='accounts')draw();return d}
  if(!book)draw() // the menu does not wait for the orders
  if(!['rename','places','sync','unlink','move','erase','confirm','auto-character'].includes(action))await loadBook()
  draw()
 }
 return d
}
// What the player reads after a failure.
const errorText=e=>(Object.hasOwn(texts[lang],e.message)?t(e.message):t('Une erreur inattendue est survenue. Rechargez la page.'))+(e.expected?'':' ['+(e.reason||'interface')+']')
async function run(fn){
 if(busy)return
 clearTimeout(fading)
 busy=true;$('status').className='';$('status').textContent=t('En cours…')
 $('lang').disabled=$('zone').disabled=true;document.querySelector('section').inert=true
 try{const said=await fn();$('status').textContent=typeof said==='string'?said:''}
 catch(e){
  $('status').className='error'
  $('status').textContent=errorText(e)
 }
 finally{busy=false;$('lang').disabled=$('zone').disabled=false;document.querySelector('section').inert=false;draw()}
 // A success leaves by itself, an error stays until it is closed.
 if(!$('status').className)fading=setTimeout(()=>{if(!$('status').className)$('status').textContent=''},8000)
}
let fading
$('statusClose').onclick=()=>{$('status').textContent='';$('status').className=''}
// Import, one character after another: the server answers once per character, so progress is counted in characters.
let jobs=null,importing=false,ticking,closing
const jobStates={wait:'En attente',run:'Import en cours',updated:'Terminé',current:'Déjà à jour',partial:'Incomplet',failed:'Échec',revoked:'Autorisation à renouveler',pause:'Non importé : CCP demande une pause.'}
// Menus, filters and lists stay usable. What changes data waits for the end.
function lock(){
 document.body.classList.toggle('importing',importing)
 for(const b of document.querySelectorAll('#sync,#phoneSync,#logout,#add,#lang,#zone,#people button,#data button,#access button'))b.disabled=importing
 $('admin').inert=importing
}
function renderJobs(){
 const done=jobs.filter(j=>!['wait','run'].includes(j.state)).length,same=!importing&&jobs.every(j=>j.state==='same')
 $('jobs').hidden=false;$('jobsBar').max=jobs.length;$('jobsBar').value=done
 $('jobsTitle').textContent=same?t('Vos données sont déjà à jour. CCP renouvelle les ordres toutes les 20 minutes.'):(importing?t('Import des données')+' · ':t(jobs.every(fine)?'Import terminé.':'Import terminé, à vérifier.')+' ')+count(done)+' / '+count(jobs.length)
 $('jobsHint').hidden=!importing;$('jobsClose').hidden=importing
 // Nothing new for anyone: one sentence, the names on demand.
 $('jobsList').replaceChildren();$('jobsList').hidden=same&&!jobs.open;$('jobsMore').hidden=!same;$('jobsMore').textContent=t('Détail')+' ('+count(jobs.length)+')';$('jobsMore').setAttribute('aria-expanded',String(!!jobs.open))
 if(jobs.skipped?.length)node($('jobsList'),'li',t('Ignorés, import désactivé')+' : '+jobs.skipped.join(', ')).className='skipped'
 for(const j of jobs){
  const li=node($('jobsList'),'li','');li.className=j.state
  node(li,'b',j.name);node(li,'span',j.state==='same'?j.detail:t(jobStates[j.state])+(j.state==='run'?' · '+count(Math.floor((Date.now()-j.from)/1000))+' s':j.detail?' · '+j.detail:''))
 }
}
const fine=j=>['updated','current','same'].includes(j.state)
$('jobsMore').onclick=()=>{jobs.open=!jobs.open;clearTimeout(closing);renderJobs()}
// skipped: names switched off by the player. keep: a message of the page stays during the import.
async function importAll(people,{skipped=[],keep}={}){
 if(busy||importing||!people.length)return
 jobs=people.map(c=>({id:c.id,name:c.name,state:'wait'}));jobs.skipped=skipped;importing=true;busy=true
 if(keep)clearTimeout(fading);else $('status').textContent=''
 clearTimeout(closing);lock();renderJobs();ticking=setInterval(renderJobs,1000)
 try{
  for(const j of jobs){
   const c=all().find(c=>c.id===j.id)
   if(c?.status==='transfer'){j.state='failed';j.detail=t('Personnage transféré. Accès suspendu.');continue}
   j.state='run';j.from=Date.now();renderJobs()
   const read=c?.ordered?.[0]
   try{
    j.state=(await api('sync',{id:j.id})).state||'updated'
    const now=all().find(c=>c.id===j.id)
    // CCP had nothing newer for the open orders: say when they were read and when it will.
    if(j.state!=='partial'&&read&&now.ordered?.[0]===read&&now.ordered[1]>Date.now()){j.state='same';j.detail=t('Déjà importé à')+' '+hour(read).slice(0,5)+' · '+t('nouveaux ordres possibles à')+' '+hour(now.ordered[1])}
    if(j.state==='partial')j.detail=partialMessage(now).split(' · ').slice(2).join(' · ')
   }catch(e){
    if(!profile)throw e
    if(e.reason==='invalid_grant')j.state='revoked'
    else if(e.reason==='esi_limited'){for(const x of jobs)if(['wait','run'].includes(x.state))x.state='pause';break}
    else{j.state='failed';j.detail=t(e.message)+(e.expected?'':' ['+(e.reason||'interface')+']')}
   }
   renderJobs()
  }
  await loadBook()
 }catch(e){$('status').className='error';$('status').textContent=errorText(e)}
 finally{clearInterval(ticking);importing=busy=false;lock();draw()}
 // Prices of the competitors first: the valuation then finds most of its own already read.
 readRivals().then(worth.refresh)
 if(keep)fading=setTimeout(()=>{if(!$('status').className)$('status').textContent=''},8000)
 if(jobs?.every(fine))closing=setTimeout(closeJobs,10000)
}
function closeJobs(){clearTimeout(closing);jobs=null;$('jobs').hidden=true}
$('jobsClose').onclick=closeJobs
function start(data){run(async()=>{
 const d=await api('start',{lang,...data})
 for(const k of Object.keys(sessionStorage))if(k.startsWith('emaSSO.')&&Number(sessionStorage[k].split(':')[0])<Date.now()-600000)sessionStorage.removeItem(k)
 sessionStorage.setItem(attemptKey(d.state),Date.now()+':'+d.nonce)
 location.assign(d.url)
})}

$('sso').onclick=()=>start({})
$('logout').onclick=()=>run(async()=>{await uses.flush();await api('logout');clearSession()})
// CCP asks which EVE account and character. The new account takes the character's name.
$('add').onclick=()=>start({})
// Every character is tried. One failure never stops the others.
$('sync').onclick=()=>{
 const on=all().filter(c=>!c.off)
 if(!on.length&&all().length)run(async()=>t('L’import est désactivé pour tous vos personnages. Réactivez-le dans « Comptes EVE ».'))
 else importAll(on,{skipped:all().filter(c=>c.off).map(c=>c.name)})
}
$('logoutAll').onclick=()=>run(async()=>{await uses.flush();await api('logout-all');clearSession()})
$('remove').onclick=async()=>{
 if(await ask(t('Supprimer définitivement le profil et tout son historique ? Exportez d’abord vos données si vous souhaitez les garder.'),{danger:true}))run(async()=>{await api('delete',{confirm:true});clearSession();return t('Terminé.')})
}
// One text for the menu and, before the sign-in, for the link at the bottom of the page.
function placeAbout(){
 const home=profile?$('aboutScreen'):$('aboutPlace');if($('aboutText').parentNode!==home)home.append($('aboutText'))
 if(profile&&$('aboutBox').open)$('aboutBox').close()
 $('aboutOpen').hidden=loading
}
$('aboutOpen').onclick=()=>{if(profile){location.hash='about';scrollTo(0,0)}else $('aboutBox').showModal()}
$('aboutClose').onclick=()=>$('aboutBox').close()
$('aboutPrivacy').onclick=()=>$('privacy').click()
$('privacy').onclick=()=>ask(['EMA enregistre le nom, l’identifiant et l’autorisation de lecture de vos personnages, leurs soldes, ordres, transactions, frais de marché et stocks. Aucun mot de passe n’est demandé ni conservé.',
 'Pour chaque transaction, EMA conserve aussi le nom public et la corporation du client ou du vendeur, chiffrés. Vous seul les voyez dans EMA.',
 'Pour les finances, EMA conserve aussi la date, la nature et le montant de vos autres mouvements d’ISK, ainsi que la valeur de vos avoirs à chaque import. Les textes et les noms du journal ne sont pas conservés.',
 'Pour la valorisation, EMA conserve chaque jour les quantités de vos objets et leur prix sur le marché public. Pour lire ces prix, seuls un type d’objet et une région sont demandés à CCP.',
 'La vue en images de « Par rangement » et la recherche libre de la « Carte » chargent les images depuis le serveur de CCP. CCP reçoit alors l’adresse internet de votre appareil et le type des objets affichés, jamais votre nom ni vos quantités.',
 'Ces données servent uniquement à afficher votre suivi commercial. Elles ne sont ni vendues, ni montrées aux autres joueurs.',
 'L’administrateur du site voit le nom des comptes et des personnages, leur corporation, les connexions et la date des mises à jour. Il peut effacer un historique. Ses écrans n’affichent ni ordres, ni prix, ni soldes.',
 'Dans Feedback, tous les joueurs connectés voient vos messages et votre pseudonyme, jamais le nom de vos personnages. Vos messages sont effacés avec votre profil.',
 'Dans Feedback, seuls les totaux des pouces sont affichés : ni les joueurs ni l’administrateur ne voient qui a voté. Vos votes sont effacés avec votre profil.',
 'EMA garde les noms que vous donnez aux structures de joueurs. Vous seul les voyez.',
 'EMA garde aussi le contenu de vos vaisseaux et conteneurs, avec le nom que vous leur donnez dans le jeu. Vous seul le voyez.',
 'EMA garde aussi vos choix d’affichage, comme la langue et le fuseau horaire, et la dernière nouveauté lue.',
 'EMA compte chaque jour les joueurs, les comptes et les personnages, sans aucun nom.',
 'EMA compte aussi les écrans et les fonctions utilisés, en totaux sans nom. Votre profil chiffré garde seulement le jour de votre dernière utilisation de chacun. L’administrateur ne voit pas qui utilise quoi.',
 'Vous pouvez aussi effacer les données d’un seul compte EVE. Une sauvegarde faite auparavant par l’administrateur les contient encore.',
 'Elles sont stockées à Francfort, en Allemagne. L’hébergeur, Vercel, est une société américaine.',
 'Un seul cookie, indispensable à la connexion, est utilisé. Il expire après huit heures.',
 'Un import automatique régulier peut lire vos personnages si vous avez utilisé EMA au cours des 60 derniers jours.',
 'Vous pouvez exporter vos données, retirer un personnage ou supprimer votre compte à tout moment depuis « Comptes EVE ». La suppression retire aussi l’autorisation chez CCP.'].map(t).join('\n\n'),{notice:true})
const whoIs=(r,n)=>n==null?null:book.clients[r.character]?.[n]||null
async function exportData(){
 await loadBook();await finance.load();const {nests}=await api('nests')
 const characters=all().map(({id,cid,name,balance,synced})=>({id,cid,name,balance,synced}))
 const file={format:'ema-export-1',date:new Date().toISOString(),accounts:profile.accounts.map(a=>({label:a.label,characters:a.characters.map(c=>c.cid)})),prefs,places:profile.places||{},characters,
  rows:book.rows.filter(r=>r.mode!=='stock').map(({client,clients,...r})=>({...r,...(client!=null&&whoIs(r,client)?{who:whoIs(r,client)}:{}),...(clients?{clients:clients.map(([n,quantity,guess])=>({who:whoIs(r,n),quantity,estimated:!!guess}))}:{}),item:book.types[r.type]?.[0],place:placeName(r.location)})),fees:book.fees,...(book.ledger?{movements:book.ledger.moves.map(([character,date,kind,amount])=>({character,date,kind,amount})),values:book.ledger.days.map(([character,day,v])=>({character,day,...v}))}:{}),stock:book.rows.filter(r=>r.mode==='stock').map(r=>({character:r.character,type:r.type,item:book.types[r.type]?.[0],location:r.location,quantity:r.total,...(r.copy?{copy:true}:{})})),
  containers:nests.flatMap(([character,boxes,lines])=>boxes.map(([id,type,inside,location,fitted,name])=>({character,id,type,item:book.types[type]?.[0],name,inside:inside||null,location,place:placeName(location),contents:lines.filter(l=>l[2]===id).map(([type,quantity,,fitted,copy])=>({type,item:book.types[type]?.[0],quantity,...(fitted?{fitted:true}:{}),...(copy?{copy:true}:{})}))})))}
 save('ema-export-'+file.date.slice(0,10)+'.json',JSON.stringify(file))
}
$('export').onclick=()=>run(exportData)
// content: a text (JSON) or a file already made.
function save(name,content){
 const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type:'application/json'})),a=document.createElement('a')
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
  // Display choices of the file. An unusable one is ignored.
  if(data.prefs)await api('prefs',{rows:data.prefs.rows,blocks:data.prefs.blocks??null,hubs:data.prefs.hubs??null,zone:data.prefs.zone??null,worthShown:data.prefs.worthShown??null,worthSpots:data.prefs.worthSpots??null,forecast:data.prefs.forecast||(data.prefs.market?'market':'own')}).then(d=>readPrefs(d.prefs)).catch(e=>{if(!profile)throw e})
  if(data.places)await api('places',{places:data.places}).catch(e=>{if(!profile)throw e})
  await loadBook()
  return t('Lignes restaurées')+' : '+count(total)
 })
}
$('accounts').onchange=()=>{firstPages();picked.characters=null;draw()}
$('nobodyReset').onclick=()=>{picked.characters=null;draw()}
$('lang').onchange=e=>{if(profile)run(()=>api('language',{lang:e.target.value}));else{lang=e.target.value;$('status').textContent='';draw()}}
function pickZone(id){setZone(id);savePrefs({zone:id||null});page=tradesPage=0;draw()}
$('zone').onchange=e=>pickZone(e.target.value)
// On a phone the sign-in button comes before the three points.
const narrow=matchMedia('(max-width:740px)'),movePoints=()=>$(narrow.matches?'login':'welcome').append($('points'))
narrow.addEventListener('change',movePoints);movePoints()
draw()
let added=null
run(async()=>{
 if(!callback){
  try{await api('profile')}catch(e){failed=!e.expected;throw e}
  finally{loading=false}
  return
 }
 try{return await signedIn()}finally{loading=false}
}).then(()=>{
 // Only a character never read before: afterwards, importing is up to the player.
 const c=added&&profile&&all().find(c=>c.id===added);if(c&&!c.synced)return importAll([c],{keep:true})
 if(profile)news.offer()
})
async function signedIn(){
 const state=query.get('state')
 const nonce=sessionStorage.getItem(attemptKey(state))?.split(':')[1]
 sessionStorage.removeItem(attemptKey(state))
 if(!state)throw Error(query.get('error')==='access_denied'?reasons.denied:invalid)
 let d,said
 try{
  d=await api('finish',{code:query.get('code'),state,nonce,denied:query.get('error')==='access_denied'})
 }finally{
  if(!profile)await api('profile').catch(()=>{})
 }
 if(d.ticket){
  history.replaceState(null,'','#accounts');readAddress()
  // CCP's page is the confirmation. One question stays: the character already has a profile of its own.
  if(d.external&&!await ask(d.name+' → '+d.label+'\n\n'+t('Ce personnage a déjà un profil. Synchroniser ses données ici sans fusionner les profils ? La connexion avec ce personnage continuera d’ouvrir son profil initial.')))return
  const before=new Set(all().map(c=>c.id))
  const crowded=d.full
  d=await api('confirm',{ticket:d.ticket,syncOnly:!!d.external})
  // The account named is the real one: a character already linked stays where it is.
  const home=profile.accounts.find(a=>a.characters.some(c=>c.id===d.added)),pilot=home?.characters.find(c=>c.id===d.added)
  if(pilot)said=t(crowded?'Le compte {plein} a déjà 3 personnages, le maximum dans EVE Online. {personnage} est dans un nouveau compte : {compte}.':before.has(d.added)?'Autorisation renouvelée : {personnage}, compte {compte}.':'{personnage} est ajouté au compte {compte}.').replace('{personnage}',()=>pilot.name).replace('{plein}',()=>crowded).replace('{compte}',()=>home.label)
 }
 $('accounts').value='';picked.characters=null
 added=d.added||null
 if(!book)await loadBook()
 return said
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
