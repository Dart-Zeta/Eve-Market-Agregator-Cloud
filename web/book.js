// Reading and writing the player's own data, shared by the player page and the trial screens of the administration.
// Each page brings its own $, t, lang, node, api, profile and book.
// Public names, in English for every language: local catalogue first, then CCP names, kept in this browser.
let catalogue={types:{},groups:{},metas:{},cats:{},stations:{}},catalogueReady=false,known={}
if(!window.emaDemo)try{known=JSON.parse(localStorage.emaNames||'{}')}catch{}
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
// Every line of the profile: orders, executions and stock, with the fees. Assets use the same table: total is the quantity held.
async function readBook(){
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
 for(const [character,type,location,quantity,copies=0] of extras.stock)for(const [n,copy] of [[quantity-copies,false],[copies,true]])if(n)rows.push({mode:'stock',ref:'',character,date:'',buy:false,type,location,total:n,left:0,price:0,copy})
 return {rows,extras}
}
// Amounts are rounded for display only. A small unit price keeps its decimals, or it would mislead.
const exact=v=>v.toLocaleString(localeOf(lang),{maximumFractionDigits:2,useGrouping:'always'})
const count=v=>v.toLocaleString(localeOf(lang),{useGrouping:'always'})
function amount(v,unit){
 const size=Math.abs(v),digits=unit&&size<10?2:0,show=x=>x.toLocaleString(localeOf(lang),{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:'always'})
 return size&&size<(digits?0.005:0.5)?'< '+show(digits?0.01:1):show(v)
}
// From 10 to 1,000 ISK the cents count too when two prices are compared.
const priceOf=v=>v>=10&&v<1000?exact(v):amount(v,true)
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
// Copies an item name, to paste it in the game's search.
function icon(path){
 const make=name=>document.createElementNS('http://www.w3.org/2000/svg',name),svg=make('svg'),line=make('path')
 svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');line.setAttribute('d',path);svg.append(line);return svg
}
// A phone cannot paste in the game: no copy there, on any screen.
const handheld=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<=600
const sheetIcon='M5.5 5.5h8v8h-8zM3 10.5H2.5v-8h8V3',doneIcon='M3 8.5l3.2 3.2L13 4.8'
function copyButton(name){
 if(handheld)return document.createDocumentFragment()
 const b=document.createElement('button');b.type='button';b.className='copy';b.title=t('Copier le nom');b.setAttribute('aria-label',t('Copier le nom')+' : '+name);b.append(icon(sheetIcon))
 b.onclick=async e=>{
  e.stopPropagation()
  try{await navigator.clipboard.writeText(name)}catch{$('status').className='error';$('status').textContent=t('Copie impossible dans ce navigateur.');return}
  b.classList.add('done');b.replaceChildren(icon(doneIcon));$('said').textContent=t('Nom copié')+' : '+name
  setTimeout(()=>{b.classList.remove('done');b.replaceChildren(icon(sheetIcon));$('said').textContent=''},2000)
 }
 return b
}
// Trades in the order of time, purchases before the sales of the same moment.
const trail=list=>list.map(r=>({r,at:Date.parse(r.date)})).sort((x,y)=>x.at-y.at||y.r.buy-x.r.buy)
// One trade on what is held of an item (h: units, value): the units of a sale whose purchase was seen, and their cost.
function move(h,r){
 if(r.buy){h.n+=r.total;h.v+=r.total*r.price;return null}
 const n=Math.min(h.n,r.total),cost=h.n?h.v*n/h.n:0;h.n-=n;h.v=h.n?h.v-cost:0;return {n,cost}
}
// What CCP's market says of an item in a place, asked through the server. Kept 5 minutes: CCP does not renew it sooner.
// items: [type, place, buy, own price or 0]. rank: the items on screen come first, looked at again before each group of 100. The screen is already usable meanwhile: again() draws it at each step.
function marketReader(action){
 const market=new Map(),keyOf=x=>x.join('|'),me={reading:false,late:false,seen:x=>market.get(keyOf(x)),stop(){turn++;me.reading=false},clear(){me.stop();era++;me.late=false;market.clear()},read}
 let turn=0,era=0
 async function read(wanted,again,rank){
  const mine=++turn,then=era,ask=()=>wanted.filter(x=>!(me.seen(x)?.asked>Date.now()-300000))
  let list=ask();me.reading=list.length>0;me.late=false;if(!list.length){again();return}
  again()
  try{
   for(let round=0,before=Infinity;list.length&&list.length<before&&round<5;round++){
    before=list.length
    while(list.length){
     if(rank)list.sort((a,b)=>rank(b)-rank(a))
     const part=list.splice(0,100),answer=(await api(action,{items:part})).market
     if(then!==era)return
     part.forEach((x,i)=>{if(answer[i])market.set(keyOf(x),{...answer[i],asked:Date.now()})})
     if(mine!==turn)return
     again()
    }
    list=ask()
   }
   me.late=list.length>0
  }catch{me.late=true}
  if(mine!==turn)return
  me.reading=false;again()
 }
 return me
}
// A price to type in the game: the button copies the number alone, with a point for the decimals.
function takePrice(v){
 const b=document.createElement(handheld?'span':'button');b.textContent=exact(v);if(handheld)return b
 const face=()=>b.replaceChildren(exact(v),icon(sheetIcon));face();b.type='button';b.className='secondary take';b.title=t('Copier le prix');b.setAttribute('aria-label',t('Copier le prix')+' : '+exact(v))
 b.onclick=async e=>{
  e.stopPropagation()
  try{await navigator.clipboard.writeText(String(Math.round(v*100)/100))}catch{$('status').className='error';$('status').textContent=t('Copie impossible dans ce navigateur.');return}
  // Same width while the button says that it is done.
  b.style.setProperty('min-width',b.offsetWidth+'px');b.classList.add('done');b.replaceChildren(t('Copié'),icon(doneIcon));$('said').textContent=t('Copié')+' : '+exact(v)
  setTimeout(()=>{b.classList.remove('done');b.style.removeProperty('min-width');face();$('said').textContent=''},2000)
 }
 return b
}
