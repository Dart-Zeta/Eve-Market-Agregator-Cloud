// Functions on trial, in the administration only: what to buy again, what to put on sale, which orders to change.
// They read the administrator's own profile, never the one of a player, and write nothing: the choices stay in this browser.
let book=null,profile=null
const demo=null,all=()=>profile.accounts.flatMap(a=>a.characters)
// Average purchase price of what is left of each item, as profit.js gives it to the player page.
const profit={costs(){
 if(book.held)return book.held
 const held=new Map()
 for(const {r} of trail(book.rows.filter(r=>r.mode==='trades'&&r.type!==44992))){if(!held.has(r.type))held.set(r.type,{n:0,v:0});move(held.get(r.type),r)}
 return book.held=held
}}
// Prices of the game: four significant digits at most, never under 0.01 ISK.
const ticks=(()=>{
 const step=v=>Math.max(.01,10**(Math.floor(Math.log10(v)+1e-12)-3)),clean=v=>Math.max(.01,Math.round(v*100)/100)
 return {
  // First price allowed at or above v, just above it, and just under it. Under a power of ten the step is ten times smaller.
  up:v=>clean(Math.ceil(v/step(v)-1e-7)*step(v)),
  over:v=>clean((Math.floor(v/step(v)+1e-7)+1)*step(v)),
  under(v){const e=step(v*(1-1e-9));return clean((Math.ceil(v/e-1e-7)-1)*e)}
 }
})()
const trials=(()=>{
 const day=86400000,plex=44992,jita=60003760,hubs=[[jita,'Jita'],[60008494,'Amarr'],[60011866,'Dodixie'],[60004588,'Rens'],[60005686,'Hek']],most=400
 // way: 1 to buy with an order, one step above the best one, 0 to buy at once from the cheapest seller.
 const usual={target:14,margin:10,hub:jita,way:1}
 let kept={...usual},view='',turn=0,reading=false,late=false,prices={},nests=[],place='',shown=[]
 try{const x=JSON.parse(localStorage.emaTrials||'{}');for(const k in usual)if(Number.isFinite(x[k]))kept[k]=x[k]}catch{}
 const save=()=>{try{localStorage.emaTrials=JSON.stringify(kept)}catch{}}
 // What CCP's market says of an item in a place, kept 5 minutes: CCP does not renew it sooner.
 const market=new Map(),keyOf=x=>x.join('|'),seen=x=>market.get(keyOf(x))
 // The short name of a main hub, else the system and the station.
 const spot=x=>hubs.find(([h])=>h===x)?.[1]||placeName(x)
 const nameOf=type=>book.types[type]?.[0]||typeLine(type)[0],person=id=>all().find(c=>c.id===id)?.name||'',signed=v=>(v>0?'+':v<0?'−':'')+amount(Math.abs(v))
 const percent=v=>v==null?'—':(v>0?'+':v<0?'−':'')+Math.abs(v).toLocaleString(localeOf(lang),{style:'percent',maximumFractionDigits:Math.abs(v)<.1?1:0})
 async function load(){
  const {rows,extras}=await readBook(),data={rows,fees:extras.fees}
  await nameEverything(data);book=data
  prices=(await api('prices')).prices||{};nests=(await api('nests')).nests
 }
 // Asks CCP, through the server, for the prices the screen needs: the screen is already usable meanwhile.
 async function read(wanted,again){
  const mine=++turn,ask=()=>wanted.slice(0,most).filter(x=>!(seen(x)?.asked>Date.now()-300000))
  let list=ask();reading=list.length>0;late=false;state()
  try{
   for(let round=0,before=Infinity;list.length&&list.length<before&&round<5;round++){
    before=list.length
    for(let n=0;n<list.length;n+=100){
     const part=list.slice(n,n+100),answer=(await api('admin-market',{items:part})).market
     if(mine!==turn)return
     part.forEach((x,i)=>{if(answer[i])market.set(keyOf(x),{...answer[i],asked:Date.now()})})
     again()
    }
    list=ask()
   }
   late=list.length>0
  }catch{late=true}
  if(mine!==turn)return
  reading=false;state();again()
 }
 const state=()=>{$('trialState').textContent=reading?t('Lecture des prix du marché…'):late?t('Certains prix n’ont pas pu être lus. Actualisez dans quelques minutes.'):''}
 const small=(text,...under)=>{const box=document.createElement('span');box.className='duo';box.append(text);for(const x of under.filter(Boolean))node(box,'span',x).className='less';return box}
 const item=(type,...under)=>{const box=small('',...under),b=document.createElement('b'),name=nameOf(type);b.textContent=name;b.append(copyButton(name));box.prepend(b);return box}
 // A price to type in the game: the button copies the number alone.
 function price(v){
  if(v==null)return '—'
  const box=document.createElement('span'),b=node(box,'button',exact(v));box.className='duo';b.type='button';b.className='secondary take';b.title=t('Copier le prix');b.setAttribute('aria-label',t('Copier le prix')+' : '+exact(v))
  b.onclick=()=>copy(plainNumber(v),exact(v));return box
 }
 const plainNumber=v=>String(Math.round(v*100)/100)
 let quiet=0
 async function copy(text,said){
  try{await navigator.clipboard.writeText(text)}catch{$('status').className='error';$('status').textContent=t('Copie impossible dans ce navigateur.');return}
  clearTimeout(quiet);$('status').className='';$('status').textContent=t('Copié')+' : '+said;quiet=setTimeout(()=>{$('status').textContent=''},4000)
 }
 function cards(list){$('trialCards').replaceChildren();for(const [name,value,cls=''] of list){const box=node($('trialCards'),'div','');node(box,'span',t(name));node(box,'b',value).className=cls}}
 const wordOf=()=>plain($('trialFind').value.trim()),fits=(type,w)=>!w||plain(nameOf(type)).includes(w)
 const plain=x=>x.toLocaleLowerCase(lang).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function choose(id,label,list,value){const el=$(id);el.parentNode.hidden=false;el.parentNode.firstElementChild.textContent=t(label);el.replaceChildren(...list.map(([v,name])=>new Option(name,v)));el.value=value;if(el.selectedIndex<0)el.selectedIndex=0;return el.value}
 const hidden=ids=>{for(const id of ids)$(id).parentNode.hidden=true}
 const placesOf=list=>[...new Set(list)].map(x=>[x,placeName(x)]).sort((a,b)=>a[1].localeCompare(b[1],lang,{numeric:true}))
 const openOrders=()=>book.standing??=ordersOf(book.rows).filter(r=>r.state==='open')

 // Buy again: the pace of the last 30 days, against what is left, on sale and already ordered.
 function restock(){
  const now=Date.now(),trades=book.rows.filter(r=>r.mode==='trades'&&r.type!==plex),began=trades.reduce((v,r)=>Math.min(v,Date.parse(r.date)),now)
  // Few days known: at least a week, or one good day would look like a habit.
  const span=Math.min(30,Math.max(7,(now-began)/day)),recent=trades.filter(r=>!r.buy&&Date.parse(r.date)>=now-30*day)
  place=choose('trialPlace','Lieu de vente',[['',t('Tous les lieux')],...placesOf(recent.map(r=>r.location))],place)
  choose('trialTarget','Stock voulu',[7,14,30,60].map(n=>[n,n+' '+t('jours')]),kept.target);choose('trialHub','Prix d’achat à',hubs,kept.hub);choose('trialWay','Façon d’acheter',[[1,t('Ordre d’achat')],[0,t('Achat immédiat')]],kept.way);hidden(['trialMargin','trialSide'])
  const at=r=>!place||r.location===+place,lots=new Map(),last=new Map(),rates=least.usual(new Map(all().map(c=>[c.id,c])))
  for(const r of trades)if(r.buy&&!(last.get(r.type)?.date>r.date))last.set(r.type,r)
  for(const r of recent)if(at(r)){const x=lots.get(r.type)||{type:r.type,sold:0,value:0,held:0,sale:0,coming:0};x.sold+=r.total;x.value+=r.total*r.price;lots.set(r.type,x)}
  for(const r of book.rows)if(r.mode==='stock'&&!r.copy&&at(r)&&lots.has(r.type))lots.get(r.type).held+=r.total
  for(const r of openOrders())if(at(r)&&lots.has(r.type))lots.get(r.type)[r.buy?'coming':'sale']+=r.left
  const known=[...lots.values()].filter(x=>last.has(x.type)),missing=lots.size-known.length,w=wordOf()
  for(const x of known){
   x.pace=x.sold/span;x.cover=(x.held+x.sale)/x.pace;x.want=Math.max(0,Math.ceil(x.pace*kept.target-x.held-x.sale-x.coming-1e-9));x.last=last.get(x.type).price
   const m=seen(ask(x));x.now=kept.way?m?.best?ticks.over(m.best)*(1+rates.broker):null:m?.sell||null;x.cost=x.now??x.last;x.budget=x.want*x.cost
   x.gain=x.value/x.sold*(1-rates.tax-rates.broker*(1+least.change))/x.cost-1
  }
  function ask(x){return [x.type,kept.hub,true,0]}
  const list=known.filter(x=>x.want&&fits(x.type,w)),good=list.filter(x=>x.gain>0)
  shown=good
  cards([['À racheter',count(list.length)],['Budget',amount(good.reduce((n,x)=>n+x.budget,0))+' ISK'],['Stock de moins de 3 jours',count(list.filter(x=>x.cover<3).length),list.some(x=>x.cover<3)?'low':''],['Rachat à perte',count(list.length-good.length)]])
  note([t('Tous vos personnages ensemble. Ventes des 30 derniers jours. La liste copiée laisse de côté les rachats à perte.'),missing?t('Objets vendus sans achat connu, non affichés')+' : '+count(missing):''])
  table([['Objet',x=>nameOf(x.type),x=>item(x.type,x.coming?t('Déjà commandé')+' : '+count(x.coming):'')],['Vendus par jour',x=>x.pace,x=>x.pace.toLocaleString(localeOf(lang),{maximumFractionDigits:x.pace<10?1:0})],['En stock',x=>x.held,x=>count(x.held)],['En vente',x=>x.sale,x=>count(x.sale)],
   ['Jours de stock',x=>x.cover,x=>cell(x.cover.toLocaleString(localeOf(lang),{maximumFractionDigits:x.cover<10?1:0}),x.cover<3?'low':'')],['À racheter',x=>x.want,x=>count(x.want)],['Prix d’achat',x=>x.cost,x=>small(priceOf(x.cost),x.now==null?t('Dernier achat'):'')],['Budget',x=>x.budget,x=>amount(x.budget)],['Gain estimé',x=>x.gain,x=>cell(percent(x.gain),x.gain<=0?'low':'')]],list,1)
  action('Copier la liste d’achat',good.length,()=>copy(shown.map(x=>nameOf(x.type)+'\t'+x.want).join('\n'),count(shown.length)+' '+t('objets')))
  return known.filter(x=>x.want).sort((a,b)=>b.budget-a.budget).map(ask)
 }
 const cell=(text,cls)=>{const e=document.createElement('span');e.textContent=text;e.className=cls;return e}

 // Put on sale: what lies in a hangar, out of any ship, with a price that keeps the wanted gain.
 function lying(){
  if(book.lying)return book.lying
  const out=new Map(),ship=new Map(),isShip=type=>{if(!ship.has(type))ship.set(type,typeLine(type)[1]===6);return ship.get(type)}
  for(const [who,boxes,lines] of nests){
   const all=new Map(boxes.map(b=>[b[0],b]))
   for(const [type,quantity,holder,fitted,blueprint] of lines){
    if(fitted||blueprint||type===plex)continue
    let at=holder,aboard=false
    for(let n=0;n<10&&all.has(at);n++){const b=all.get(at);aboard||=isShip(b[1]);at=b[2]||b[3]}
    if(aboard)continue
    const k=[who,type,at].join('|');if(!out.has(k))out.set(k,{who,type,place:at,quantity:0});out.get(k).quantity+=quantity
   }
  }
  return book.lying=[...out.values()]
 }
 const worth=x=>x.quantity*(prices[x.type]||0)
 function selling(){
  const every=lying(),values=new Map();for(const x of every)values.set(x.place,(values.get(x.place)||0)+worth(x))
  const spots=[...values].sort((a,b)=>b[1]-a[1]).map(([x])=>[x,placeName(x)])
  place=choose('trialPlace','Station',spots,place);choose('trialMargin','Gain voulu',[0,5,10,15,20,30,50].map(n=>[n,n+' %']),kept.margin);hidden(['trialTarget','trialHub','trialWay','trialSide'])
  const w=wordOf(),here=every.filter(x=>x.place===+place),mine=openOrders().filter(r=>!r.buy&&r.location===+place)
  const ask=x=>[x.type,x.place,false,0]
  for(const x of here){
   const m=seen(ask(x)),f=least.fresh(x.type,x.who,x.quantity,kept.margin/100),floor=f&&ticks.up(f.min),rates=f||least.rates(x.who),own=mine.filter(r=>r.type===x.type).reduce((v,r)=>Math.min(v,r.price),Infinity),fine=v=>!floor||v>=floor
   x.cost=f?.cost??null;x.rival=m?.best||null;x.price=null;x.warn=false
   if(!m)x.why='Prix pas encore lu'
   else if(own<(x.rival||Infinity)&&fine(own)){x.price=own;x.why='Même prix que votre ordre en cours'}
   else if(x.rival&&fine(ticks.under(x.rival))){x.price=ticks.under(x.rival);x.why='Juste sous le concurrent'}
   else if(x.rival){x.price=floor;x.why='Le concurrent vend sous votre prix voulu';x.warn=true}
   else{const average=prices[x.type];x.price=average||floor?Math.max(floor||0,average?ticks.up(average):0):null;x.why=x.price==null?'Aucun prix connu':!m.open?'CCP ne donne pas les prix de cette structure.':'Aucun concurrent dans cette station'}
   x.total=x.price==null?null:x.price*x.quantity
   x.gain=x.price==null||!f?null:x.price*(1-rates.tax-rates.broker)-x.cost;x.part=x.gain==null?null:x.gain/x.cost
  }
  const list=here.filter(x=>fits(x.type,w)),ready=list.filter(x=>x.price!=null);shown=ready
  cards([['À mettre en vente',count(list.length)],['Valeur proposée',amount(ready.reduce((n,x)=>n+x.total,0))+' ISK'],['Gain estimé',signed(ready.reduce((n,x)=>n+(x.gain||0)*x.quantity,0))+' ISK'],['Achat inconnu',count(list.filter(x=>x.cost==null).length)]])
  note([t('Sans le contenu des vaisseaux, les modules montés, les copies de plans ni le PLEX. Le stock est celui du dernier import.'),t('Le format de la liste copiée n’a pas été vérifié dans la fenêtre de vente multiple du jeu. Sinon, copiez les prix un par un.'),here.length>most?t('Prix lus pour les objets de plus grande valeur seulement')+' : '+count(most):''])
  table([['Objet',x=>nameOf(x.type),x=>item(x.type,person(x.who))],['Quantité',x=>x.quantity,x=>count(x.quantity)],['Prix d’achat moyen',x=>x.cost,x=>x.cost==null?'—':priceOf(x.cost)],['Prix concurrent',x=>x.rival,x=>x.rival==null?'—':priceOf(x.rival)],
   ['Prix proposé',x=>x.price,x=>{const box=price(x.price);if(typeof box==='string')return small(box,t(x.why));node(box,'span',t(x.why)).className='less'+(x.warn?' low':'');return box}],['Total',x=>x.total,x=>x.total==null?'—':amount(x.total)],['Gain estimé',x=>x.gain==null?null:x.gain*x.quantity,x=>x.gain==null?'—':small(cell(signed(x.gain*x.quantity),x.gain<0?'low':''),percent(x.part))]],list,1)
  action('Copier la liste de vente',ready.length,()=>copy(shown.map(x=>[nameOf(x.type),x.quantity,plainNumber(x.price)].join('\t')).join('\n'),count(shown.length)+' '+t('objets')))
  return here.sort((a,b)=>worth(b)-worth(a)).map(ask)
 }

 // Orders to change, the largest amount at stake first.
 const kinds={lower:'Baisser le prix',hold:'Ne pas suivre : sous votre prix minimum',up:'Monter le prix',drop:'Ne pas suivre : revente à perte',raise:'Vous pouvez monter le prix',ease:'Vous pouvez baisser le prix',self:'Vos personnages se concurrencent',expire:'Expire bientôt',unread:'Prix pas encore lu',fine:'Rien à faire'},room=.05,soon=5
 function judge(o,mine){
  const m=seen(ask(o)),{tax,broker}=least.rates(o.character),ends=o.days?Date.parse(o.date)+o.days*day:Infinity,x={o,m,stake:o.left*o.price,next:null,min:null,left:ends-Date.now()}
  x.soon=x.left<soon*day
  // Another character of the player asks for the same thing in the same place.
  x.self=mine.filter(r=>r!==o&&r.character!==o.character&&r.type===o.type&&r.buy===o.buy&&(o.type===plex||r.location===o.location))
  const rest=x.self.length?'self':x.soon?'expire':m?'fine':'unread'
  if(!m||!m.open||!m.best)x.kind=rest
  else if(!o.buy){
   x.min=least.of(o)?.min??null
   if(m.best<o.price){x.next=ticks.under(m.best);x.kind=x.min!=null&&x.next<x.min?'hold':'lower'}
   // Under a cheaper order of the same player there is nothing to win by raising this one alone.
   else if(m.best>o.price*(1+room)&&ticks.under(m.best)>o.price){x.next=ticks.under(m.best);x.kind='raise'}
   else x.kind=rest
  }else{
   if(m.best>o.price){x.next=ticks.over(m.best);x.kind=m.sell&&m.sell*(1-tax-broker*(1+least.change))<x.next*(1+broker)?'drop':'up'}
   else if(m.best<o.price*(1-room)&&ticks.over(m.best)<o.price){x.next=ticks.over(m.best);x.kind='ease'}
   else x.kind=rest
  }
  if(['hold','drop'].includes(x.kind))x.next=null
  // CCP: the fee on what the price gains, plus half of the fee of a new order without any skill. Never under 100 ISK.
  x.fee=x.next==null?null:Math.max(least.floor,(Math.max(0,x.next-o.price)+least.change*x.next)*broker*o.left)
  return x
 }
 const ask=o=>[o.type,o.location,o.buy,o.price]
 function queue(){
  const mine=openOrders()
  place=choose('trialPlace','Lieu',[['',t('Tous les lieux')],...placesOf(mine.map(r=>r.location))],place);choose('trialSide','Sens',[['',t('Achats et ventes')],['sell',t('Ventes')],['buy',t('Achats')]],$('trialSide').value);hidden(['trialTarget','trialHub','trialWay','trialMargin'])
  const w=wordOf(),side=$('trialSide').value,judged=mine.filter(o=>(!place||o.location===+place)&&(!side||o.buy===(side==='buy'))&&fits(o.type,w)).map(o=>judge(o,mine)),order=Object.keys(kinds),list=judged.filter(x=>!['fine','unread'].includes(x.kind)),behind=list.filter(x=>['lower','hold','up','drop'].includes(x.kind)),unread=judged.filter(x=>!x.m).length
  shown=list
  cards([['Ordres à traiter',count(list.length)+' / '+count(judged.length)],['Ordres dépassés',count(behind.length),behind.length?'low':''],['ISK en jeu',amount(behind.reduce((n,x)=>n+x.stake,0))+' ISK'],['Prix pas encore lu',count(unread)]])
  note([t('Seuls les ordres d’achat placés dans la même station sont comparés : un ordre d’une autre station peut aussi couvrir la vôtre.'),t('Les ordres sont ceux du dernier import.')])
  table([['Objet',x=>nameOf(x.o.type),x=>item(x.o.type,person(x.o.character)+' · '+spot(x.o.location))],['Sens',x=>t(x.o.buy?'Achat':'Vente'),x=>cell(t(x.o.buy?'Achat':'Vente'),x.o.buy?'buys':'sells')],
   ['À faire',x=>order.indexOf(x.kind),x=>small(cell(t(kinds[x.kind]),['hold','drop'].includes(x.kind)?'low':''),x.kind==='hold'?t('Prix de vente minimum')+' : '+priceOf(x.min):'',x.self.length&&x.kind!=='self'?t(kinds.self):'',x.self.length?[...new Set(x.self.map(r=>person(r.character)))].join(', '):'',x.soon?t('Jours restants')+' : '+count(Math.max(0,Math.floor(x.left/day))):'')],
   ['Votre prix',x=>x.o.price,x=>priceOf(x.o.price)],['Prix concurrent',x=>x.m?.best||null,x=>x.m?.best?priceOf(x.m.best):'—'],['Quantité devant vous',x=>x.m?x.m.ahead:null,x=>x.m?small(count(x.m.ahead),x.m.orders?t('Ordres')+' : '+count(x.m.orders):''):'—'],
   ['Nouveau prix',x=>x.next,x=>price(x.next)],['Frais du changement',x=>x.fee,x=>x.fee==null?'—':amount(x.fee)],['ISK en jeu',x=>x.stake,x=>amount(x.stake)]],list,3)
  $('trialCopy').hidden=true
  return [...mine].sort((a,b)=>b.left*b.price-a.left*a.price).map(ask)
 }

 const screens={restock:{title:'À racheter',draw:restock,order:{by:4,way:1},texts:['EMA regarde ce que vous avez vendu en 30 jours et calcule combien de jours durera ce qui vous reste, en stock et en vente. Il propose la quantité qui manque pour tenir la durée voulue, sans compter deux fois ce que vos ordres d’achat vont apporter. Le gain compare votre prix de vente moyen, après taxe et frais, au prix d’achat du moment.','Exemple : vous vendez 10 unités par jour et il en reste 40. Pour 14 jours de stock, il en faut 140 : EMA propose d’en racheter 100.']},
  selling:{title:'À mettre en vente',draw:selling,order:{by:5,way:-1},texts:['EMA part de votre prix d’achat moyen, ajoute la taxe, les frais et le gain voulu : c’est le prix sous lequel il ne descend pas. Si un concurrent vend plus cher, EMA propose juste sous son prix. S’il vend moins cher, EMA garde votre prix voulu et vous prévient. Les prix ont au plus 4 chiffres significatifs, comme dans le jeu.','Exemple : vous voulez au moins 110 M et le concurrent est à 120 M. EMA propose 119,9 M.']},
  queue:{title:'Ordres à traiter',draw:queue,order:{by:8,way:-1},texts:['EMA compare chacun de vos ordres au meilleur prix des autres joueurs dans la même station et propose quoi faire. Il ne propose jamais de vendre sous votre prix minimum, ni d’acheter plus cher que la revente. Un écart de plus de 5 % en votre faveur est signalé, car vous pouvez gagner plus. Les ordres sans rien à faire ne sont pas affichés.','Exemple : vous vendez à 100 M et un concurrent est à 95 M. EMA propose 94,99 M si votre prix minimum est plus bas, sinon il conseille d’attendre.']}}
 const note=list=>$('trialNote').replaceChildren(...list.filter(Boolean).map(x=>{const p=document.createElement('p');p.textContent=x;p.className='note';return p}))
 function action(name,on,go){const b=$('trialCopy');b.hidden=false;b.textContent=t(name);b.disabled=!on;b.onclick=go}
 function table(columns,list,texts){
  const s=screens[view];$('trialNone').hidden=!!list.length;$('trialNone').textContent=t(reading?'Lecture des prix du marché…':'Rien à afficher.')
  grid('trial',columns,list,s.order,texts,(a,b)=>nameOf(a.type??a.o.type).localeCompare(nameOf(b.type??b.o.type),lang),()=>false,draw)
 }
 const draw=()=>screens[view].draw()
 const refresh=()=>{pages.first('trials');const wanted=draw();if(wanted)read(wanted,draw)}
 return {
  names:Object.keys(screens),title:x=>screens[x].title,
  async show(name,me){
   // The server refuses anybody but an administrator, before anything is read.
   await api('admin-market',{items:[]})
   if(view!==name){view=name;place='';$('trialFind').value='';pages.first('trials')}
   profile=me;if(!book)await load()
   $('trialInfo').onclick=()=>tell([t(screens[name].title),...screens[name].texts.map(t)].join('\n\n'));$('trialInfo').title=t('Explication');$('trialInfo').setAttribute('aria-label',t('Explication')+' : '+t(screens[name].title))
   $('trialFind').placeholder=t('Nom de l’objet');$('trialFind').setAttribute('aria-label',t('Nom de l’objet'))
   refresh()
  },
  leave(){turn++;view=''},
  start(){
   $('trialPlace').onchange=e=>{place=e.target.value;refresh()};$('trialSide').onchange=refresh
   for(const [id,k] of [['trialTarget','target'],['trialMargin','margin'],['trialHub','hub'],['trialWay','way']])$(id).onchange=e=>{kept[k]=+e.target.value;save();refresh()}
   $('trialFind').oninput=()=>{pages.first('trials');draw()}
   $('trialAgain').onclick=()=>run(async()=>{turn++;market.clear();book=null;await load();refresh()})
  }
 }
})()
