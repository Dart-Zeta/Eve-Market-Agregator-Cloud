// Functions on trial, in the administration only: what to buy again, what to put on sale.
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
const trials=(()=>{
 const day=86400000,plex=44992,jita=60003760,hubs=[[jita,'Jita'],[60008494,'Amarr'],[60011866,'Dodixie'],[60004588,'Rens'],[60005686,'Hek']],most=400
 // way: 1 to buy with an order, one step above the best one, 0 to buy at once from the cheapest seller.
 const usual={target:14,margin:10,hub:jita,way:1}
 let kept={...usual},view='',prices={},nests=[],place='',shown=[]
 try{const x=JSON.parse(localStorage.emaTrials||'{}');for(const k in usual)if(Number.isFinite(x[k]))kept[k]=x[k]}catch{}
 const save=()=>{try{localStorage.emaTrials=JSON.stringify(kept)}catch{}}
 const market=marketReader('admin-market'),seen=market.seen
 const nameOf=type=>book.types[type]?.[0]||typeLine(type)[0],person=id=>all().find(c=>c.id===id)?.name||'',signed=v=>(v>0?'+':v<0?'−':'')+amount(Math.abs(v))
 const percent=v=>v==null?'—':(v>0?'+':v<0?'−':'')+Math.abs(v).toLocaleString(localeOf(lang),{style:'percent',maximumFractionDigits:Math.abs(v)<.1?1:0})
 async function load(){
  const {rows,extras}=await readBook(),data={rows,fees:extras.fees}
  await nameEverything(data);book=data
  prices=(await api('prices')).prices||{};nests=(await api('nests')).nests
 }
 const state=()=>{$('trialState').textContent=market.reading?t('Lecture des prix du marché…'):market.late?t('Certains prix n’ont pas pu être lus. Actualisez dans quelques minutes.'):''}
 const small=(text,...under)=>{const box=document.createElement('span');box.className='duo';box.append(text);for(const x of under.filter(Boolean))node(box,'span',x).className='less';return box}
 const item=(type,...under)=>{const box=small('',...under),b=document.createElement('b'),name=nameOf(type);b.textContent=name;b.append(copyButton(name));box.prepend(b);return box}
 const price=v=>v==null?'—':small(takePrice(v))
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
  choose('trialTarget','Stock voulu',[7,14,30,60].map(n=>[n,n+' '+t('jours')]),kept.target);choose('trialHub','Prix d’achat à',hubs,kept.hub);choose('trialWay','Façon d’acheter',[[1,t('Ordre d’achat')],[0,t('Achat immédiat')]],kept.way);hidden(['trialMargin'])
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
  place=choose('trialPlace','Station',spots,place);choose('trialMargin','Gain voulu',[0,5,10,15,20,30,50].map(n=>[n,n+' %']),kept.margin);hidden(['trialTarget','trialHub','trialWay'])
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
  action('Copier la liste de vente',ready.length,()=>copy(shown.map(x=>[nameOf(x.type),x.quantity,String(Math.round(x.price*100)/100)].join('\t')).join('\n'),count(shown.length)+' '+t('objets')))
  return here.sort((a,b)=>worth(b)-worth(a)).map(ask)
 }

 const screens={restock:{title:'À racheter',draw:restock,order:{by:4,way:1},texts:['EMA regarde ce que vous avez vendu en 30 jours et calcule combien de jours durera ce qui vous reste, en stock et en vente. Il propose la quantité qui manque pour tenir la durée voulue, sans compter deux fois ce que vos ordres d’achat vont apporter. Le gain compare votre prix de vente moyen, après taxe et frais, au prix d’achat du moment.','Exemple : vous vendez 10 unités par jour et il en reste 40. Pour 14 jours de stock, il en faut 140 : EMA propose d’en racheter 100.']},
  selling:{title:'À mettre en vente',draw:selling,order:{by:5,way:-1},texts:['EMA part de votre prix d’achat moyen, ajoute la taxe, les frais et le gain voulu : c’est le prix sous lequel il ne descend pas. Si un concurrent vend plus cher, EMA propose juste sous son prix. S’il vend moins cher, EMA garde votre prix voulu et vous prévient. Les prix ont au plus 4 chiffres significatifs, comme dans le jeu.','Exemple : vous voulez au moins 110 M et le concurrent est à 120 M. EMA propose 119,9 M.']}}
 const note=list=>$('trialNote').replaceChildren(...list.filter(Boolean).map(x=>{const p=document.createElement('p');p.textContent=x;p.className='note';return p}))
 function action(name,on,go){const b=$('trialCopy');b.hidden=handheld;b.textContent=t(name);b.disabled=!on;b.onclick=go}
 function table(columns,list,texts){
  const s=screens[view];$('trialNone').hidden=!!list.length;$('trialNone').textContent=t(market.reading?'Lecture des prix du marché…':'Rien à afficher.')
  grid('trial',columns,list,s.order,texts,(a,b)=>nameOf(a.type).localeCompare(nameOf(b.type),lang),()=>false,draw)
 }
 const draw=()=>screens[view].draw()
 const refresh=()=>{pages.first('trials');const wanted=draw();if(wanted)market.read(wanted.slice(0,most),()=>{state();draw()})}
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
  leave(){market.stop();view=''},
  start(){
   $('trialPlace').onchange=e=>{place=e.target.value;refresh()}
   for(const [id,k] of [['trialTarget','target'],['trialMargin','margin'],['trialHub','hub'],['trialWay','way']])$(id).onchange=e=>{kept[k]=+e.target.value;save();refresh()}
   $('trialFind').oninput=()=>{pages.first('trials');draw()}
   $('trialAgain').onclick=()=>run(async()=>{market.clear();book=null;await load();refresh()})
  }
 }
})()
