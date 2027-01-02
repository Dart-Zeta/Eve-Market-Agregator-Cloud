// Advice on the player's own open orders: each one is compared with the best price of the other players in the same station.
// Nothing is changed in the game and nothing is stored: the prices are asked when the screen opens and stay in this page.
const tips=(()=>{
 const day=86400000,plex=44992,room=.05,soon=5,most=2000
 const market=marketReader('order-prices'),view={order:['stake',-1]},tried=new Map()
 // The most urgent first. fine: nothing to do. unread: no price yet.
 const kinds={lower:'Baisser le prix',hold:'Ne pas suivre : sous votre prix minimum',up:'Monter le prix',drop:'Ne pas suivre : revente à perte',raise:'Vous pouvez monter le prix',ease:'Vous pouvez baisser le prix',self:'Vos personnages se concurrencent',expire:'Expire bientôt',unread:'Prix pas encore lu',fine:'Rien à faire'},order=Object.keys(kinds)
 const points=[['À faire','todo'],['Écart','apart'],['Quantité devant vous','ahead'],['Nouveau prix','newprice'],['Frais du changement','change'],['ISK en jeu','stake']]
 let people=new Map(),list=[],ours=new Set(),going=new Set()
 // What the filters keep, for an order as it is asked: [type, place, buy, price].
 const shows=([type,place,buy])=>(!$('tipSide').value||buy===($('tipSide').value==='buy'))&&(!picked.tipPlace||picked.tipPlace.has(place))&&plain($('tipFind').value).split(/\s+/).every(w=>plain(nameOf(type)).includes(w))
 // An order may have two things to do: one of them is enough for the filter.
 const has=(x,kind)=>x.kind===kind||kind==='self'&&x.self.length>0||kind==='expire'&&x.soon,advised=x=>!picked.tipKind||[...picked.tipKind].some(n=>has(x,order[n]))
 const openOrders=()=>book.standing??=(book.orders??=ordersOf(book.rows)).filter(r=>r.state==='open')
 const ask=o=>[o.type,o.location,o.buy,o.price],nameOf=type=>book.types[type]?.[0]||'#'+type,person=id=>all().find(c=>c.id===id)?.name||''
 function judge(o,mine){
  const m=market.seen(ask(o)),{tax,broker}=least.rates(o.character),ends=o.days?Date.parse(o.date)+o.days*day:Infinity,x={o,m,name:nameOf(o.type),place:o.location,price:o.price,stake:o.left*o.price,next:null,min:null,rival:m?.best||null,ahead:m?m.ahead:null,left:ends-Date.now()}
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
  // Same rule as in the open orders: the rival's price against the player's.
  x.gap=x.rival==null?null:x.rival/o.price-1;x.apart=x.rival==null?null:Math.round((x.rival-o.price)*100)/100;x.behind=x.gap!=null&&(o.buy?x.gap>0:x.gap<0)
  x.wanted=x.next;if(['hold','drop'].includes(x.kind))x.next=null
  // CCP: the fee on what the price gains, plus half of the fee of a new order without any skill. Never under 100 ISK.
  x.fee=x.next==null?null:Math.max(least.floor,(Math.max(0,x.next-o.price)+least.change*x.next)*broker*o.left)
  x.todo=-order.indexOf(x.kind);return x
 }
 const where=o=>phone.hubName(o.location),way=o=>t(o.buy?'Achat':'Vente'),isk=v=>exact(v)+' ISK',days=x=>Math.max(0,Math.floor(x.left/day)),selves=x=>[...new Set(x.self.map(r=>person(r.character)))].join(', ')
 const says={
  lower:'Vous vendez à {prix} et un autre joueur vend à {autre} dans la même station : il vend donc avant vous. À {nouveau}, vous redevenez le moins cher.',
  hold:'Vous vendez à {prix} et un autre joueur vend à {autre}. Pour repasser devant, il faudrait descendre à {nouveau}, sous votre prix minimum de {minimum} : vous vendriez à perte. Mieux vaut garder votre prix.',
  up:'Vous achetez à {prix} et un autre joueur achète à {autre} dans la même station : les vendeurs le servent avant vous. À {nouveau}, vous repassez devant.',
  drop:'Vous achetez à {prix} et un autre joueur achète à {autre}. Pour repasser devant, il faudrait payer {nouveau}. L’objet se vend {vente} dans cette station : une fois les frais payés, la revente se ferait à perte.',
  raise:'Vous êtes le moins cher et le suivant vend à {autre}. Vous pouvez monter à {nouveau} et rester le moins cher.',
  ease:'Vous achetez au meilleur prix et le suivant achète à {autre}. Vous pouvez baisser à {nouveau} et rester devant.'}
 // Why this advice, with the figures of the order: one sentence for each thing to know.
 function why(x){
  const {o}=x,fill=text=>Object.entries({prix:o.price,autre:x.rival,nouveau:x.wanted,minimum:x.min,vente:x.m?.sell}).reduce((s,[k,v])=>v==null?s:s.replace('{'+k+'}',()=>isk(v)),t(text))
  return [says[x.kind]&&fill(says[x.kind]),x.kind==='lower'&&(x.min==null?t('EMA ne connaît pas votre prix d’achat : vérifiez que ce prix vous convient.'):fill('Votre prix minimum est de {minimum} : vous ne vendez pas à perte.')),
   x.fee!=null&&t('Le jeu prendra environ {frais} ISK de frais pour ce changement.').replace('{frais}',()=>amount(x.fee)),
   x.self.length&&t('Un autre de vos personnages a un ordre pour le même objet dans la même station : {noms}. Vos ordres se concurrencent et chacun paie ses frais. Un seul ordre suffit.').replace('{noms}',()=>selves(x)),
   x.soon&&t('Cet ordre se termine bientôt. Jours restants : {n}. Ce qui reste reviendra alors à votre personnage.').replace('{n}',count(days(x)))].filter(Boolean)
 }
 const low=x=>['hold','drop'].includes(x.kind)?'low':''
 // What goes under the advice: the lowest price, the other character, the days left.
 const under=x=>[x.kind==='hold'&&t('Prix de vente minimum')+' : '+priceOf(x.min),x.self.length&&(x.kind==='self'?'':t(kinds.self)+' : ')+selves(x),x.soon&&t('Jours restants')+' : '+count(days(x))].filter(Boolean)
 function draw(){
  const {cards,say}=finance.kit,mine=openOrders(),own=mine.filter(o=>people.has(o.character)),judged=own.map(o=>judge(o,mine)),typed=plain($('tipFind').value).split(/\s+/).filter(Boolean),side=$('tipSide').value
  const fits=x=>(!side||x.o.buy===(side==='buy'))&&typed.every(w=>plain(x.name).includes(w)),near=x=>!picked.tipPlace||picked.tipPlace.has(x.place),block=x=>({place:x.place,value:x.stake,quantity:1}),todo=judged.filter(x=>!['fine','unread'].includes(x.kind)),seen=judged.filter(x=>fits(x)&&near(x))
  const shown=todo.filter(x=>fits(x)&&near(x)),unseen=own.length-judged.filter(x=>x.m).length,choice=order.slice(0,-2).map((k,id)=>({id,name:t(kinds[k])}));choices('tipKind',choice,choice)
  list=shown.filter(advised);placeChoices('tipPlace',new Set(own.map(o=>o.location)))
  drawHubs('tipHubs','tipPlace','tipSpots',judged.map(block),todo.filter(x=>fits(x)&&advised(x)).map(block),'Ordres')
  const behind=list.filter(x=>x.behind),unread=seen.filter(x=>!x.m).length,closed=seen.filter(x=>x.m&&!x.m.open).length,at=judged.reduce((v,x)=>Math.max(v,x.m?.at||0),0),last=Math.max(0,...[...people.values()].map(c=>lastImport(c)||0))
  $('tipGame').textContent=t(handheld?'EMA ne change rien dans le jeu : modifiez votre ordre vous-même dans EVE.':'EMA ne change rien dans le jeu : copiez le nouveau prix, puis modifiez votre ordre vous-même dans EVE.')
  $('tipHow').textContent=t(phone.on()?'Touchez un ordre pour lire l’explication avec ses chiffres.':'Le petit « i » de chaque ligne explique le conseil avec les chiffres de votre ordre.')
  $('tipState').textContent=[last&&t('Dernier import')+' : '+moment(last),market.reading?t('Lecture des prix du marché…')+' '+count(own.length-unseen)+' / '+count(own.length):at&&t('Prix du marché lus')+' : '+moment(at),!market.reading&&market.late&&t('Certains prix n’ont pas pu être lus. Actualisez dans quelques minutes.')].filter(Boolean).join(' · ')
  cards($('tipCards'),[['Ordres à traiter',count(list.length)+' / '+count(seen.length),''],['Ordres dépassés',count(behind.length),'',behind.length?'loss':''],['ISK en jeu',amount(list.reduce((v,x)=>v+x.stake,0)),'','',list.reduce((v,x)=>v+x.stake,0),'stake'],...unread?[['Prix pas encore lu',count(unread),'']]:[]])
  const none=!list.length;$('tipRows').hidden=none;$('tipNone').hidden=!none;$('tipNone').textContent=t(!own.length?'Aucun ordre en cours':!seen.length||shown.length?'Aucun résultat avec ces filtres':unread?market.reading?'Lecture des prix du marché…':'Prix pas encore lu':'Rien à faire : vos ordres sont bien placés.')
  const box=$('tipPoints');box.replaceChildren();box.hidden=!phone.on()||none;for(const [name,key] of points)node(box,'span',t(name)).append(info.point(key))
  worth.table('tipRows',view,[['name','Objet'],
   ['todo','À faire',x=>[t(kinds[x.kind]),'todo '+low(x),'',td=>{td.append(info.own('tip'+x.o.character+'x'+x.o.ref,()=>[t(kinds[x.kind])+' · '+x.name,why(x)]));for(const v of under(x))node(td,'small',v)}],'todo'],
   ['price','Votre prix',x=>[priceOf(x.price),'',isk(x.price)]],['rival','Prix concurrent',x=>x.rival==null?'—':[priceOf(x.rival),'',isk(x.rival)]],
   ['gap','Écart',x=>x.gap==null?'—':[signedPart(x.gap),x.behind?'low':'','',td=>node(td,'small',signedPrice(x.apart)+' ISK')],'apart'],
   ['ahead','Quantité devant vous',x=>x.ahead==null?'—':[count(x.ahead),'','',td=>{if(x.m.orders)node(td,'small',t('Ordres')+' : '+count(x.m.orders))}],'ahead'],
   ['next','Nouveau prix',x=>x.next==null?'—':['','','',td=>td.append(takePrice(x.next))],'newprice'],['fee','Frais du changement',x=>x.fee==null?'—':[amount(x.fee),'',isk(x.fee)],'change'],['stake','ISK en jeu',x=>[amount(x.stake),'',isk(x.stake)],'stake']],list,
   {again:draw,copy:true,open:phone.on()?open:null,under:x=>[way(x.o),person(x.o.character),where(x.o)].join(' · '),
    below:(box,x)=>{node(box,'small',t(kinds[x.kind])).className='todo '+low(x);if(x.self.length&&x.kind!=='self')node(box,'small',t(kinds.self));if(x.soon&&x.kind!=='expire')node(box,'small',t(kinds.expire))},
    small:x=>[[way(x.o),where(x.o),person(x.o.character)].join(' · '),x.next==null?priceOf(x.price):'→ '+priceOf(x.next),x.gap==null?'':signedPart(x.gap),x.behind?'low':'']})
  const end=$('tipEnd');end.replaceChildren()
  say(end,[closed&&t('Ordres sans comparaison, car CCP ne donne pas les prix de ces structures')+' : '+count(closed)+'.',own.length>most&&t('Prix lus pour les ordres de plus grande valeur seulement')+' : '+count(most)+'.',t('Seuls les ordres d’achat placés dans la même station sont comparés : un ordre d’une autre station peut aussi couvrir la vôtre.')])
  renderResets()
 }
 // On a phone, an order opens with its explanation first.
 function open(x){
  const {o}=x
  phone.detail(x.name,way(o),o.buy?'buy':'sell',[[t('À faire'),t(kinds[x.kind])],[t('Pourquoi'),why(x).join('\n')],[t('Nouveau prix'),x.next!=null&&isk(x.next)],[t('Votre prix'),isk(x.price)],[t('Prix concurrent'),x.rival!=null&&isk(x.rival)],[t('Écart'),x.gap!=null&&signedPart(x.gap)+' · '+signedPrice(x.apart)+' ISK'],
   [t('Quantité devant vous'),x.ahead!=null&&count(x.ahead)+(x.m.orders?' · '+t('Ordres')+' : '+count(x.m.orders):'')],[t('Frais du changement'),x.fee!=null&&amount(x.fee)+' ISK'],[t('ISK en jeu'),amount(x.stake)+' ISK'],[t('Prix de vente minimum'),x.min!=null&&isk(x.min)],[t('Lieu'),placeName(o.location)],[t('Personnage'),person(o.character)]])
  const told=$('phoneFacts').querySelectorAll('dt,dd');told[2].className=told[3].className='wide' // the explanation takes the whole width
 }
 // The prices never read, or read more than five minutes ago. What CCP did not answer waits a minute, or the button.
 function read(again){
  const now=Date.now(),all=openOrders().filter(o=>people.has(o.character)).map(o=>({key:ask(o),value:o.left*o.price}));ours=new Set(all.map(x=>x.key.join()))
  // Every order, the largest first; rank puts those on screen before the others, even when a filter changes during the reading.
  const rank=x=>ours.has(x.join())&&shows(x)?1:0,keys=new Set(),wanted=all.sort((a,b)=>rank(b.key)-rank(a.key)||b.value-a.value).map(x=>x.key).filter(x=>!keys.has(x.join())&&keys.add(x.join())).slice(0,most)
  if(market.reading&&wanted.every(x=>going.has(x.join())))return
  // A reading cut short by another choice of characters: what it did not reach can be asked again.
  if(market.reading)for(const x of going)tried.delete(x)
  const due=wanted.filter(x=>!(market.seen(x)?.asked>now-300000)&&(again||!(tried.get(x.join())>now-60000)))
  if(!due.length)return
  going=new Set(wanted.map(x=>x.join()))
  for(const x of wanted)tried.set(x.join(),now)
  market.read(wanted,()=>{if(book&&screen==='tips')draw()},rank)
 }
 document.addEventListener('DOMContentLoaded',()=>{$('tipAgain').onclick=()=>{read(true);draw()}})
 return {render(chosen){people=chosen;draw();read()},
  clear(){market.clear();tried.clear();people=new Map();list=[];ours=new Set();going=new Set();view.order=['stake',-1];for(const id of ['tipCards','tipHubs','tipRows','tipRowsMore','tipPoints','tipEnd','tipState','tipNone','tipSpots','tipSpotsPanel','tipPlace','tipPlacePanel','tipKind','tipKindPanel'])$(id).replaceChildren()},
  // For the checks: what is drawn.
  state:()=>({list,reading:market.reading,late:market.late}),why}
})()
