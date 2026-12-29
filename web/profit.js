// Finances screens built on the executions: profit centres and cash forecast. Shares the tables and the wallet history of finance.js.
const profit=(()=>{
 const day=86400000,plex=44992,ranked=1000,drawn=12
 let orderSort='want',orderDirection=-1
 let people=null,state={},widths={},allPlaces=false
 const kit=()=>finance.kit,tools=()=>analysis.tools,keyOf=(type,place)=>type+'|'+place
 const isHub=x=>hubs.find(([id])=>id===x)
 const placeLabel=x=>x?isHub(x)?.[1]||placeName(x):t('Autres lieux')
 const brief=(text,most)=>text.length>most?text.slice(0,most-1).trimEnd()+'…':text
 function tiedPoint(parent){
  const b=node(parent,'button','i',()=>ask([t('ISK immobilisé'),t('C’est l’argent déjà engagé dans votre commerce, que vous ne pouvez pas dépenser tout de suite. Il additionne :'),['la valeur de votre stock','la valeur de vos objets en vente','l’ISK bloqué dans vos ordres d’achat'].map(x=>'• '+t(x)).join('\n'),t('« Dont ordres en cours » ne compte que les objets en vente et l’ISK de vos ordres d’achat, sans le stock.'),t('Le stock et les objets en vente sont estimés au prix moyen de CCP. L’ISK de votre portefeuille n’est pas compté, car il reste disponible.')].join('\n\n'),{notice:true}))
  b.type='button';b.className='info';b.title=t('Explication');b.setAttribute('aria-label',t('Explication')+' : '+t('ISK immobilisé'))
 }
 // What each sale cost, at the moving average price paid by the whole profile. known: part of the sale whose purchase was seen.
 // Each fee goes to the place of the sale or order made at the same moment by the same character. CCP gives no other link.
 const trail=list=>list.map(r=>({r,at:Date.parse(r.date)})).sort((x,y)=>x.at-y.at||y.r.buy-x.r.buy)
 // One trade on what is held of an item (h: units, value): the units of a sale whose purchase was seen, and their cost.
 function move(h,r){
  if(r.buy){h.n+=r.total;h.v+=r.total*r.price;return null}
  const n=Math.min(h.n,r.total),cost=h.n?h.v*n/h.n:0;h.n-=n;h.v=h.n?h.v-cost:0;return {n,cost}
 }
 // The story of one item: each purchase and sale, with what was held before (was) and after (now).
 function story(type){
  const h={n:0,v:0};return trail(book.rows.filter(r=>r.mode==='trades'&&r.type===type)).map(({r,at})=>{const was={...h},seen=move(h,r);return {r,at,was,now:{...h},...seen}})
 }
 function study(){
  if(book.study)return book.study
  const trades=trail(book.rows.filter(r=>r.mode==='trades')),held=new Map(),sales=[],moments=new Map()
  const mark=(kind,r,at,entry)=>{const k=kind+r.character+'|'+Math.floor(at/1000);if(!moments.has(k))moments.set(k,[]);moments.get(k).push(entry)}
  for(const {r,at} of trades){
   // PLEX is not trade. It is known only to tell its fees from those of the other items.
   if(r.type===plex){if(!r.buy)mark('s',r,at,{type:plex,place:null,value:r.total*r.price});continue}
   const h=held.get(r.type)||{n:0,v:0};held.set(r.type,h)
   const seen=move(h,r);if(!seen)continue
   const {n,cost}=seen,sale={id:r.character,at,type:r.type,quantity:r.total,place:r.location,value:r.total*r.price,known:n/r.total,cost}
   sales.push(sale);mark('s',r,at,sale)
  }
  for(const r of book.rows)if(['open','closed'].includes(r.mode))mark('o',r,Date.parse(r.date),{type:r.type,place:r.type===plex?null:r.location,value:r.total*r.price})
  const fees=[]
  for(const f of book.fees)if(f.amount<0){
   const at=Date.parse(f.date),find=kind=>{for(const shift of [0,1,-1,2,-2]){const x=moments.get(kind+f.character+'|'+(Math.floor(at/1000)+shift));if(x)return x}}
   const match=f.kind==='brokers_fee'?find('o'):find('s')||(f.kind==='transaction_tax'?null:find('o')),all=match?.reduce((v,x)=>v+x.value,0)
   if(!all)fees.push({id:f.character,at,kind:f.kind,place:null,amount:f.amount})
   else for(const x of match)fees.push({id:f.character,at,kind:f.kind,type:x.type,place:x.place,known:x.known,amount:f.amount*x.value/all})
  }
  return book.study={sales,fees,held}
 }
 function centres(by,from,to){
  const {sales,fees}=study(),rows=new Map(),inside=x=>x.at>=from&&x.at<to&&people.has(x.id)
  const own=(id,place)=>by==='character'?id:by==='account'?people.get(id).account:allPlaces||place===null||picked.hubs.has(place)?place:0
  const row=key=>{if(!rows.has(key))rows.set(key,{key,sell:0,unknown:0,cost:0,fee:0,tied:0,busy:0});return rows.get(key)}
  if(by!=='place')for(const [id] of people)row(own(id))
  else if(!allPlaces)for(const x of picked.hubs)row(x)
  const parts=new Map()
  for(const s of sales)if(inside(s)){const r=row(own(s.id,s.place)),lost=s.value*(1-s.known);r.sell+=s.value;r.unknown+=lost;r.cost+=s.cost;const p=parts.get(s.id)||[0,0];p[0]+=s.value-lost;p[1]+=s.value;parts.set(s.id,p)}
  // The fees of a sale with an unknown cost are left out like the sale. Without a sale to tell, the share of the character's month.
  let left=0
  for(const f of fees)if(inside(f)){const p=parts.get(f.id),share=f.known??(p?.[1]?p[0]/p[1]:1);row(own(f.id,f.place)).fee+=f.amount*share;left+=f.amount*(1-share)}
  // Average of the daily values of the period. The first ones, before the values per place, are used only when there is nothing else.
  let measured=0,placed=0
  for(const [id] of people){
   const days=book.ledger.days.filter(([c,k,v])=>c===id&&v.m&&Date.parse(k)>=from&&Date.parse(k)<to).map(x=>x[2].m),fine=days.filter(m=>m.l),used=fine.length?fine:days
   if(used.length)measured++;if(fine.length)placed++
   // busy: the part held by open orders. Before the values per place, PLEX on sale cannot be told from PLEX in stock.
   for(const m of used)if(by!=='place'){const r=row(own(id)),all=m.s+m.o+m.e-m.p;r.tied+=all/used.length;r.busy+=(m.l?m.l.reduce((v,x)=>v+x[2]+x[3],0):Math.min(all,m.o+m.e))/used.length}
    else for(const [place,...v] of m.l||[]){const r=row(own(id,place));r.tied+=(v[0]+v[1]+v[2])/used.length;r.busy+=(v[1]+v[2])/used.length}
  }
  const seen=by==='place'?placed:measured,loose=rows.get(null);rows.delete(null)
  let list=[...rows.values()];for(const r of [...list,...loose?[loose]:[]])r.result=r.sell-r.unknown-r.cost+r.fee
  list.sort((x,y)=>(x.key===0)-(y.key===0)||y.result-x.result||y.tied-x.tied)
  if(list.length>ranked){const kept=list.filter(r=>r.key!==0).sort((x,y)=>Math.abs(y.result)+y.tied-Math.abs(x.result)-x.tied).slice(0,ranked-1),rest={key:0,sell:0,unknown:0,cost:0,fee:0,tied:0,busy:0,result:0};for(const r of list)if(!kept.includes(r))for(const k in rest)if(k!=='key')rest[k]+=r[k];list=[...list.filter(r=>kept.includes(r)),rest]}
  const total={sell:0,unknown:0,cost:0,fee:0,tied:0,busy:0,result:0};for(const r of [...list,...loose?[loose]:[]])for(const k in total)total[k]+=r[k]
  return {by,list,loose,total,left,tied:seen>0,missing:people.size-seen}
 }
 function renderCentres(){
  const {cards,minus,percent,say,heads}=kit(),{floor,after}=tools(),by=$('centreBy').value,sales=study().sales.filter(s=>people.has(s.id)),first=sales.reduce((v,s)=>Math.min(v,s.at),book.ledger.days.filter(([id])=>people.has(id)).reduce((v,x)=>Math.min(v,Date.parse(x[1])),Date.now()))
  kit().months(first)
  const from=+$('balanceMonth').value,c=centres(by,from,after('month',from)),{list,total}=c;state.centres=c
  $('hubBar').hidden=by!=='place';$('hubMain').setAttribute('aria-pressed',String(!allPlaces));$('hubAll').setAttribute('aria-pressed',String(allPlaces));$('hubsField').hidden=allPlaces
  placeChoices('hubs',book.everyPlace??=new Set(book.rows.map(r=>r.location)))
  const title=r=>by==='place'?placeLabel(r.key):by==='character'?people.get(r.key).name:r.key,under=r=>by==='place'?isHub(r.key)?placeName(r.key):'':by==='character'?people.get(r.key).account:count([...people.values()].filter(p=>p.account===r.key).length)+' '+t([...people.values()].filter(p=>p.account===r.key).length>1?'personnages':'personnage')
  const real=list.filter(r=>r.key!==0),known=total.sell-total.unknown,rate=r=>c.tied&&r.tied>0?r.result/r.tied:null
  const best=real.filter(r=>r.result>0&&rate(r)!=null).sort((x,y)=>rate(y)-rate(x))[0],gains=list.reduce((v,r)=>v+Math.max(0,r.result),0),losses=list.reduce((v,r)=>v-Math.min(0,r.result),0),base=Math.max(gains,losses)
  const tiedShare=r=>c.tied&&total.tied?r.tied/total.tied:0,share=r=>base?r.result/base:0
  const watch=real.filter(r=>tiedShare(r)-share(r)>=.1).sort((x,y)=>tiedShare(y)-share(y)-tiedShare(x)+share(x))[0]
  cards($('centreCards'),[
   ['Résultat du commerce',minus(total.result),t('Ventes − coût d’achat − frais'),total.result<0?'loss':'gain',total.result],
   ['Meilleur rendement',best?brief(title(best),26):'—',best?percent(rate(best))+' · '+t('Résultat ÷ ISK immobilisé'):t('Résultat ÷ ISK immobilisé'),'',null,'yield'],
   ['À surveiller',watch?brief(title(watch),26):'—',watch?t('ISK immobilisé')+' : '+percent(tiedShare(watch))+' · '+t('Résultat')+' : '+percent(share(watch)):t('Beaucoup d’ISK immobilisé pour peu de résultat')],
   ['Coût d’achat connu',total.sell?percent(known/total.sell):'—',t('Part des ventes comptée dans le résultat'),'',null,'cost']])
  const note=$('centreNote'),end=$('centreEnd');note.replaceChildren();end.replaceChildren()
  if(total.sell&&known/total.sell<.7)say(note,[t('Une grande partie des ventes a un coût d’achat inconnu. Cette part diminue à mesure que votre historique grandit.')],'warn')
  if(!c.tied)say(note,[t('ISK immobilisé : aucune valeur enregistrée pour cette période. EMA l’enregistre à chaque import.')],'warn')
  else if(c.missing)say(note,[t('ISK immobilisé : certains personnages ne sont pas encore mesurés.')],'warn')
  const body=heads('centreRows',['Ventes','Dont coût inconnu','Coût d’achat','Frais et taxes','Résultat','Marge','ISK immobilisé','Dont ordres en cours','Rendement'].map(x=>t(x))),head=$('centreRows').tHead.rows[0]
  head.cells[0].textContent=t({place:allPlaces?'Station':'Hub',account:'Compte',character:'Personnage'}[by]);tiedPoint(head.cells[7])
  function put(name,why,r,cls='',loose){
   const tr=node(body,'tr',''),th=node(tr,'th','');tr.className=cls;th.scope='row';node(th,'b',name);if(why)node(th,'small',why)
   const sure=r.sell-r.unknown,money=v=>{const td=node(tr,'td',minus(v));td.title=exact(v);if(Math.round(v)<0)td.className='neg'}
   for(const v of [r.sell,-r.unknown,-r.cost])if(loose)node(tr,'td','—');else money(v)
   money(r.fee);money(r.result)
   node(tr,'td',sure>=1&&!loose?percent(r.result/sure):'—')
   for(const v of [r.tied,r.busy])if(c.tied&&!loose)money(v);else node(tr,'td','—')
   node(tr,'td',!loose&&rate(r)!=null?percent(rate(r)):'—')
  }
  for(const r of pages.show($('centrePages'),'centres',list,renderCentres))put(title(r),under(r),r)
  if(c.loose)put(t('Frais non rattachés'),t('Aucune vente ni ordre au même moment'),c.loose,'',true)
  put(t('Total'),'',total,'sum')
  say(end,[t('Les ventes au coût inconnu (objets fabriqués, reçus en butin ou achetés avant le premier import) ne comptent pas dans le résultat, ni leurs frais.')+(c.left<-.5?' '+t('Frais non comptés')+' : '+minus(-c.left)+' ISK.':''),
   t('Chaque vente est comptée là où l’objet est vendu, même s’il a été acheté ailleurs ou par un autre de vos personnages.'),
   t('ISK immobilisé : moyenne des valeurs enregistrées pendant la période.')+' '+t('Le PLEX n’est pas compté.'),
   t('Ce résultat diffère de celui du Bilan, qui compte aussi les changements de prix du stock.')])
  bars(list.slice(0,drawn).map(r=>({name:title(r),tied:tiedShare(r),busy:c.tied&&total.tied?r.busy/total.tied:0,share:share(r)})),list.length)
 }
 function bars(list,all){
  const box=$('centreChart'),{put,scale}=tools(),{percent}=kit(),width=box.clientWidth;box.replaceChildren();$('centreMore').textContent=all>list.length?'+ '+count(all-list.length):'';if(!width||!list.length)return
  const left=Math.min(200,width*.3),right=54,step=46,height=list.length*step+24,ticks=scale(Math.min(0,...list.map(r=>r.share)),Math.max(.1,...list.flatMap(r=>[r.share,r.tied]))),low=ticks[0],high=ticks.at(-1),x=v=>left+(v-low)/(high-low)*(width-left-right)
  const svg=put(box,'svg',{width,height,role:'img','aria-labelledby':'centreTitle'})
  for(const v of ticks){put(svg,'line',{x1:x(v),x2:x(v),y1:2,y2:height-22,stroke:Math.abs(v)<1e-9?'#6d88a6':'#1e3047'});put(svg,'text',{x:x(v),y:height-6,'text-anchor':'middle'},percent(Math.abs(v)<1e-9?0:v))}
  list.forEach((r,i)=>{
   const y=i*step+6;put(svg,'text',{x:left-10,y:y+20,'text-anchor':'end',class:'name'},brief(r.name.split(' - ')[0],Math.floor(left/8)))
   for(const [n,v,fill] of [[0,r.tied,'#476a9e'],[1,r.share,r.share<0?'#ff9f8e':'#64e3bb']]){
    const a=Math.min(x(0),x(v)),b=Math.max(x(0),x(v))
    if(b-a>.3)put(svg,'rect',{x:a,y:y+n*16,width:b-a,height:14,rx:3,fill})
    put(svg,'text',{x:b+6,y:y+n*16+11},percent(Math.abs(v)<.0005?0:v))
    // The part of the open orders, over the bar of the total.
    if(!n&&x(Math.min(r.busy,v))-x(0)>.3)put(svg,'rect',{x:x(0),y,width:x(Math.min(r.busy,v))-x(0),height:14,rx:3,fill:'#7db0ff'})
   }
   put(put(svg,'rect',{x:0,y:y-4,width,height:step-4,fill:'transparent'}),'title',{},r.name+'\n'+t('Part de l’ISK immobilisé')+' : '+percent(r.tied)+'\n'+t('Dont ordres en cours')+' : '+percent(r.busy)+'\n'+t('Part du résultat')+' : '+percent(r.share))
  })
 }
 const sales=()=>book.sold??=book.rows.filter(r=>r.mode==='trades'&&!r.buy).map(r=>({r,at:Date.parse(r.date)})).sort((x,y)=>x.at-y.at),began=()=>book.began??=book.rows.reduce((v,r)=>r.mode==='trades'?Math.min(v,Date.parse(r.date)):v,Infinity)
 // Sales of the 30 days before a moment, per item and place, for the whole profile.
 function paces(at){
  const from=at-30*day,all=sales(),first=began(),out=new Map()
  // Few days known: at least a week, or one good day would look like a habit.
  const span=Math.min(30,Math.max(7,(at-first)/day))
  for(const {r,at:x} of all)if(x>=from&&x<=at){const k=keyOf(r.type,r.location),p=out.get(k)||{n:0,quantity:0,weeks:new Set()};p.n++;p.quantity+=r.total;p.weeks.add(Math.floor((at-x)/day/7));out.set(k,p)}
  for(const p of out.values()){p.pace=p.quantity/span;p.trust=p.n>=10&&p.weeks.size>=3?3:p.n>=3?2:1;p.span=span}
  return out
 }
 // Slowest and best weeks compared with the average one. Under four known weeks, a wide fixed range.
 function range(at){
  const weeks=Math.min(8,Math.floor((at-began())/day/7));if(!(weeks>=4))return {low:.5,high:1.5,fixed:true}
  const sums=Array(weeks).fill(0);for(const {r,at:x} of sales()){const n=Math.floor((at-x)/day/7);if(x<=at&&n<weeks)sums[n]+=r.total*r.price}
  sums.sort((x,y)=>x-y);const mean=sums.reduce((v,x)=>v+x,0)/weeks,some=Math.max(1,Math.round(weeks/4)),of=list=>list.reduce((v,x)=>v+x,0)/some/mean
  return mean?{low:Math.min(.9,Math.max(.2,of(sums.slice(0,some)))),high:Math.max(1.1,Math.min(2,of(sums.slice(-some)))),fixed:false}:{low:.5,high:1.5,fixed:true}
 }
 // Sales tax really paid lately, per character, or that of the profile.
 function taxes(at){
  const paid=new Map(),add=(id,n,v)=>{for(const k of [id,0]){const x=paid.get(k)||[0,0];x[n]+=v;paid.set(k,x)}}
  for(const f of book.fees)if(f.kind==='transaction_tax'){const x=Date.parse(f.date);if(x>at-30*day&&x<=at)add(f.character,0,-f.amount)}
  for(const {r,at:x} of sales())if(x>at-30*day&&x<=at)add(r.character,1,r.total*r.price)
  return id=>{for(const k of [id,0]){const x=paid.get(k);if(x?.[1]&&x[0]>0)return Math.min(.15,x[0]/x[1])}return 0}
 }
 // The other method: the market alone, whatever the player sold. The two are never mixed. CCP's volumes are kept for an hour.
 const liquid=new Map(),missed=new Map(),chunk=20,atOnce=60,pause=61000
 let asked=0,reading=false,again=0
 const wayOf=()=>prefs.forecast,byMarket=()=>wayOf()==='market'
 const fresh=k=>liquid.get(k)?.until>Date.now()
 // Orders grouped by item and place, the largest value first. An order without a region cannot be looked up.
 function wanted(orders){
  const groups=new Map()
  for(const o of orders)if(o.region){
   const k=keyOf(o.type,o.place),g=groups.get(k)||{type:o.type,place:o.place,region:o.region,price:Infinity,own:[],value:0};g.price=Math.min(g.price,o.price);g.own.push(o.ref);g.value+=o.left*o.price;groups.set(k,g)
  }
  return [...groups].sort((x,y)=>y[1].value-x[1].value)
 }
 // CCP limits the number of volumes read each minute: sixty items at a time, then the next ones a minute later.
 async function readMarket(groups){
  const left=groups.filter(([k])=>!fresh(k)),visible=()=>people&&book&&screen==='forecast'&&byMarket();clearTimeout(again)
  if(reading||!left.length)return
  const wait=asked+pause-Date.now();if(wait>0){again=setTimeout(()=>{if(visible())renderBook()},wait);return}
  asked=Date.now();reading=true;const mine=book,list=left.slice(0,atOnce)
  for(let n=0;n<list.length&&book===mine;n+=chunk){
   const part=list.slice(n,n+chunk)
   try{for(const x of (await api('market',{items:part.map(([,{value,...g}])=>({...g,own:g.own.slice(0,400)}))})).market)liquid.set(keyOf(x.type,x.place),{pace:x.pace,until:Date.now()+3600000})}catch{}
   // Three times without an answer: left out for ten minutes.
   for(const [k] of part)if(fresh(k))missed.delete(k);else{const times=(missed.get(k)||0)+1;missed.set(k,times);if(times>2){liquid.set(k,{pace:null,until:Date.now()+600000});missed.delete(k)}}
   if(n+chunk<list.length&&book===mine&&visible())renderBook()
  }
  reading=false
  if(book===mine&&visible())renderBook()
 }
 // Orders for the same item in the same place share one pace, the cheapest first. until: days before the order ends.
 function plan(orders,at,market=byMarket()){
  const pace=market?null:paces(at),tax=taxes(at),groups=new Map()
  for(const o of orders){const k=keyOf(o.type,o.place);if(!groups.has(k))groups.set(k,[]);groups.get(k).push({...o,net:o.price*(1-tax(o.id)),until:o.end?Math.max(0,(o.end-at)/day):Infinity})}
  const out=[]
  for(const [k,list] of groups){
   list.sort((x,y)=>x.price-y.price);const p=pace?.get(k),n=market?orders.now?liquid.get(k)?.pace:list.find(o=>o.market!=null)?.market:p?.pace
   for(const o of list){o.pace=n||0;o.trust=market?o.pace?1:0:p?.trust||0}
   out.push(list)
  }
  function run(factor){
   const lines=[]
   for(const list of out){let start=0;for(const o of list){
    if(!o.pace){lines.push({o,sold:()=>0,most:0});continue}
    const speed=o.pace*factor,begin=Math.min(start,o.until),stop=Math.min(begin+o.left/speed,o.until),most=(stop-begin)*speed
    lines.push({o,begin,stop,speed,most,sold:d=>Math.min(most,Math.max(0,d-begin)*speed)});start=Math.max(start,stop)
   }}
   return lines
  }
  return {run,income:(lines,d,mine)=>lines.reduce((v,l)=>mine.has(l.o.id)?v+l.sold(d)*l.o.net:v,0)}
 }
 const lastRead=()=>{const read=[...people.values()].map(p=>p.synced||0).filter(Boolean);return read.length?Math.max(...read)*1000:memo().readAt??=Date.now()}
 const readAt=p=>p.synced?p.synced*1000:demo?Date.now():0
 const waiting=()=>book.rows.filter(r=>r.mode==='open'&&!r.buy&&r.left>0&&stateOf(r)==='open').map(r=>({id:r.character,ref:r.ref,region:r.region,type:r.type,place:r.location,left:r.left,total:r.total,price:r.price,end:r.days?Date.parse(r.date)+r.days*day:0}))
 // Forecasts recorded each week, compared with what these items really brought.
 function past(way=wayOf()){
  const market=way==='market',key=way+[...people.keys()].join();memo().tries??=new Map();if(memo().tries.has(key))return memo().tries.get(key)
  const weeks=new Map(),done=[]
  for(const [id,,v] of book.ledger.days)if(v.f){const w=Math.floor((v.f.at/day+3)/7);if(!weeks.has(w))weeks.set(w,[]);weeks.get(w).push({id,...v.f})}
  for(const list of [...weeks].sort((x,y)=>y[0]-x[0]).slice(0,10).map(x=>x[1])){
   // For the market, only the orders whose pace was recorded that week.
   if(market&&!list.every(f=>f.m===2))continue
   const mine=list.filter(f=>people.has(f.id)).map(f=>market?{...f,o:f.o.filter(o=>o[5]!=null)}:f);if(!mine.some(f=>f.o.length))continue
   const at=Math.max(...mine.map(f=>f.at)),orders=list.flatMap(f=>f.o.map(([type,place,left,price,end,market])=>({id:f.id,type,place,left,price,end,market}))),tax=taxes(at)
   if(!mine.some(f=>readAt(people.get(f.id))>=at+7*day))continue
   // The whole quantity of an order is not in the weekly record: read on the order itself.
   if(way==='combined')for(const o of orders)o.total=sells().find(x=>x.character===o.id&&x.type===o.type&&x.location===o.place&&x.total>=o.left&&(x.price===o.price||x.was?.some(w=>w[1]===o.price)))?.total
   const played=way==='combined'?chances(orders,at,1,400):null;if(played&&!played.model)continue
   const guess=played?.range,p=guess?null:plan(orders,at,market),lines=p?.run(1)
   for(const days of [7,30]){
    if(!mine.every(f=>readAt(people.get(f.id))>=at+days*day))continue
    let real=0
    for(const f of mine){
     const left=new Map();for(const [type,place,n] of f.o){const k=keyOf(type,place);left.set(k,(left.get(k)||0)+n)}
     for(const {r,at:x} of sales())if(r.character===f.id&&x>at&&x<=at+days*day){const k=keyOf(r.type,r.location),n=Math.min(left.get(k)||0,r.total);if(n){left.set(k,left.get(k)-n);real+=n*r.price*(1-tax(f.id))}}
    }
    done.push({at,days,planned:guess?guess[days].mid:p.income(lines,days,people),real,...guess&&guess[days]})
   }
  }
  done.sort((x,y)=>y.at-x.at||x.days-y.days);memo().tries.set(key,done);return done
 }
 const rhythm=v=>t('{n} par jour').replace('{n}',v.toLocaleString(localeOf(lang),{maximumSignificantDigits:v<10?2:3}))
 const lasting=(key,n)=>t(key).replace('{n}',count(Math.max(1,Math.round(n))))
 const method=['EMA propose trois méthodes, jamais mélangées. Celle que vous choisissez vaut pour tout l’écran, et votre choix est gardé.',
  'Dans tous les cas, EMA part du prix affiché de vos ordres et retire la taxe de vente. Le bouton « Conseil » vous dit laquelle vous convient.',
  'VOS VENTES : ce que vous avez vendu ces 30 derniers jours continue au même rythme, pour chaque objet et chaque lieu. Un objet que vous n’y avez pas vendu est affiché, mais pas compté.',
  'LE MARCHÉ : la moitié du volume échangé chaque jour dans la région, partagée entre vous et les ordres de vente au même prix ou moins chers, au même endroit. Vos propres ventes ne comptent pas.',
  'Exemple : 100 objets échangés par jour et 4 ordres concurrents. 100 ÷ 2 ÷ 5 = environ 10 ventes par jour pour vous.',
  'COMBINÉE : chaque ordre compte selon sa chance d’être vendu. EMA l’apprend sur vos ordres passés, vendus ou non : l’objet, sa catégorie et le temps d’attente. Un objet jamais vendu compte aussi, d’après les objets de la même catégorie.',
  'Exemple : un ordre de 1 milliard qui a 30 % de chances de se vendre compte pour environ 300 millions.',
  'La fourchette de cette méthode vient de tirages au sort (méthode de Monte-Carlo) : EMA joue jusqu’à 2 000 fois les prochains jours et regarde les résultats. Elle s’élargit avec peu de ventes, quelques gros ordres ou des semaines irrégulières.',
  'Limites du marché : EMA ne compare pas votre prix à celui des ventes récentes. Si vous vendez bien plus cher que le marché, le résultat est trop haut. CCP donne les volumes par région, pas par station, et ne dit pas s’ils ont servi des ordres de vente ou d’achat.']
 // What is worked out once for the data shown, and forgotten with it.
 const kept=new WeakMap(),memo=()=>{if(!kept.has(book))kept.set(book,{});return kept.get(book)}
 // Combined method: chances learnt by odds.js, then played many times. Kept with the data, for the same characters and the same moment.
 const sells=()=>memo().sells??=ordersOf(book.rows).filter(r=>!r.buy),categoryOf=type=>book.types[type]?.[1]??0
 // First import of a character: before it, the dates of its orders are not sure.
 function since(id){
  if(!memo().starts){memo().starts=new Map();for(const [c,k,v] of book.ledger?.days||[])if(v.m){const at=Date.parse(k);if(!(memo().starts.get(c)<=at))memo().starts.set(c,at)}}
  return memo().starts.get(id)
 }
 const learnt=at=>{memo().learnt??=new Map();if(!memo().learnt.has(at))memo().learnt.set(at,odds.learn({orders:sells(),trades:book.rows.filter(r=>r.mode==='trades'&&!r.buy),at,since,category:categoryOf}));return memo().learnt.get(at)}
 function chances(orders,at,wide,most){
  const key=[at,wide??'',...people.keys()].join();memo().played??=new Map()
  if(memo().played.has(key))return memo().played.get(key)
  const model=learnt(at),tax=taxes(at),mine=orders.filter(o=>people.has(o.id)).map(o=>({...o,total:o.total||o.left,net:o.price*(1-tax(o.id)),until:o.end?Math.max(0,(o.end-at)/day):odds.longest}))
  const {range,sold}=odds.play(model,mine,{wide,most})
  const lines=mine.map((o,n)=>{
   const k=model?.of(o.type),x=sold[n];o.pace=k?k.chance*o.total:0;o.trust=!k?0:k.sales>=10?3:k.sales>=3?2:1
   return {o,most:x.end,stop:o.pace?o.left/o.pace:Infinity,sold:d=>x[d]}
  })
  const out={model,lines,range};memo().played.set(key,out);return out
 }
 const ways={own:'Vos ventes',market:'Le marché',combined:'Combinée'}
 // What the player's own orders say: the method that was the closest to the real sales, or a first opinion, and three findings at most.
 function advise(){
  const at=lastRead(),all=sells().filter(o=>people.has(o.character)),live=waiting().filter(o=>people.has(o.id)),worth=o=>o.left*o.price,total=live.reduce((v,o)=>v+worth(o),0),{percent}=kit(),fill=(text,x)=>Object.entries(x).reduce((v,[k,y])=>v.replace('{'+k+'}',y),t(text)),out={facts:[]}
  const tries=Object.fromEntries(Object.keys(ways).map(w=>[w,new Map(past(w).filter(x=>x.days===7&&x.real+x.planned>0).map(x=>[x.at,x]))]))
  const miss=(w,weeks)=>weeks.reduce((v,k)=>v+Math.abs(tries[w].get(k).planned-tries[w].get(k).real),0),shared=(...names)=>[...tries[names[0]].keys()].filter(k=>names.every(w=>tries[w].has(k)))
  let names=['own','combined'],weeks=shared(...names);const three=shared('own','combined','market');if(three.length>=3){names=Object.keys(ways);weeks=three}
  if(weeks.length>=3){
   const real=weeks.reduce((v,k)=>v+tries.own.get(k).real,0),gap=w=>miss(w,weeks);out.way=names.sort((x,y)=>gap(x)-gap(y))[0];out.sure=true
   out.why=[fill('Sur vos {n} dernières semaines comparées, c’est la méthode la plus proche de vos ventes réelles.',{n:count(weeks.length)})]
   if(real)out.why.push(t('Écart moyen')+' : '+names.map(w=>t(ways[w])+' '+percent(gap(w)/real)).join(' · '))
  }else{
   const pace=paces(at),covered=total?live.reduce((v,o)=>v+(pace.get(keyOf(o.type,o.place))?.n>=3?worth(o):0),0)/total:0,model=learnt(at);out.sure=false
   out.way=model&&model.sales>=5?covered>=.7?'own':'combined':'market'
   out.why=[out.way==='market'?t('EMA connaît encore trop peu de vos ventes pour s’en servir.'):fill(out.way==='own'?'{part} de la valeur de vos ordres concerne des objets que vous vendez régulièrement au même endroit.':'Seulement {part} de la valeur de vos ordres concerne des objets que vous vendez régulièrement au même endroit. Les autres ne seraient pas ou peu comptés d’après vos seules ventes.',{part:percent(covered)}),
    t('C’est un premier avis. EMA enregistre une prévision par semaine et la comparera à vos ventes réelles : le conseil sera plus sûr après trois semaines.')]
  }
  const begin=o=>Math.min(Date.parse(o.date),...(o.was||[]).map(w=>Date.parse(w[0]))),old=all.filter(o=>o.state==='open'&&o.left===o.total&&at-begin(o)>=30*day),stuck=old.reduce((v,o)=>v+worth(o),0)
  if(old.length&&total)out.facts.push(fill('{n} ordres attendent depuis plus de 30 jours sans aucune vente. Ils représentent {isk} ISK, soit {part} de vos ordres de vente.',{n:count(old.length),isk:tools().short(stuck),part:percent(Math.min(1,stuck/total))}))
  const ended=all.filter(o=>['done','expired','cancelled'].includes(o.state)&&at-Date.parse(o.date)<=90*day),lost=ended.filter(o=>o.left>0)
  if(ended.length>=5)out.facts.push(fill('Sur vos {total} derniers ordres terminés, {n} ont expiré ou ont été annulés avant d’être entièrement vendus.',{total:count(ended.length),n:count(lost.length)}))
  const speed=(learnt(at)?.paces()||[]).map(([c,d])=>[Object.values(book.types).find(x=>x[1]===c)?.[2],d]).filter(x=>x[0]),each=([name,d])=>name+' ('+lasting('≈ {n} j',d)+')'
  if(speed.length>1)out.facts.push(t('Vos ventes les plus rapides')+' : '+each(speed[0])+'. '+t('Les plus lentes')+' : '+each(speed.at(-1))+'.')
  return out
 }
 function showAdvice(){
  const x=state.advice=advise(),box=$('adviceText'),now=wayOf();box.replaceChildren()
  node(box,'h3',t('Méthode conseillée')+' : '+t(ways[x.way]));for(const text of x.why)node(box,'p',text)
  if(x.facts.length){node(box,'h3',t('Ce que montrent vos ordres'));const ul=node(box,'ul','');for(const text of x.facts)node(ul,'li',text)}
  node(box,'p',t('Calculé par EMA avec vos seules données du jeu. Vous restez libre de votre choix.')).className='small'
  $('adviceUse').hidden=now===x.way;$('adviceUse').onclick=()=>{$('adviceBox').close();pickWay(x.way)};$('adviceBox').showModal()
 }
 function pickWay(way){if(wayOf()===way)return;savePrefs({forecast:way});forecastPage=0;renderBook()}
 function renderForecast(){
  const {cards,minus,percent,say,heads,written,line}=kit(),known=[...people.values()].filter(p=>p.balance!=null),at=lastRead(),days=+$('horizon').value
  const all=Object.assign(waiting(),{now:true}),way=wayOf(),market=byMarket(),checks=past()
  let mid,band,width,model
  if(way==='combined'){
   const tried=checks.filter(c=>c.days===7),wide=odds.widen(tried),x=chances(all,at,wide),inside=tried.filter(c=>c.real>=c.mid-(c.mid-c.low)*wide&&c.real<=c.mid+(c.high-c.mid)*wide).length
   mid=x.lines;model=x.model;width={wide,tried:tried.length,inside};band=d=>{const n=Math.floor(d),a=x.range[n],b=x.range[Math.min(odds.longest,n+1)];return Object.fromEntries(['low','mid','high'].map(k=>[k,a[k]+(b[k]-a[k])*(d-n)]))}
  }else{
   const p=plan(all,at);width=market?{low:.4,high:1.8,fixed:false}:range(at);mid=p.run(1);const low=p.run(width.low),high=p.run(width.high);band=d=>({low:p.income(low,d,people),mid:p.income(mid,d,people),high:p.income(high,d,people)})
  }
  const own=mid.filter(l=>people.has(l.o.id)),blind=own.filter(l=>!l.o.pace),balance=known.reduce((v,x)=>v+x.balance,0),{low,mid:want,high}=band(days),about=v=>'≈ '+minus(v)
  state.forecast={at,days,balance,orders:own.length,blind:blind.length,low,mid:want,high,range:width,way}
  const groups=market?wanted(all):[],answered=groups.filter(([k])=>fresh(k)).length;Object.assign(state.forecast,{market,read:answered,asked:groups.length})
  for(const b of $('forecastWays').children)b.setAttribute('aria-pressed',String(b.dataset.way===way))
  $('forecastMethod').textContent=(answered<groups.length?t('Lecture du marché : {n} sur {total} objets').replace('{n}',count(answered)).replace('{total}',count(groups.length)):'')
  const inDays=n=>t('Sous {n} jours').replace('{n}',n)
  cards($('forecastCards'),[
   ['Solde actuel',known.length?minus(balance):'—',t('Portefeuille réel au dernier import'),'',known.length?balance:null],
   ['ISK attendu',about(want),inDays(days)+' · '+minus(low)+' – '+minus(high),'',want],
   ['Solde estimé',known.length?about(balance+want):'—',inDays(days)+' · '+t('Sans nouvel achat ni nouvel ordre'),'',known.length?balance+want:null],
   ['Ordres non comptés',minus(blind.reduce((v,l)=>v+l.o.left*l.o.price,0)),t('Sans rythme de vente connu')+' : '+count(blind.length),'',blind.reduce((v,l)=>v+l.o.left*l.o.price,0)]])
  const note=$('forecastNote');note.replaceChildren();node(note,'b',t('Estimation, pas une promesse.'));note.append(' '+t(way==='combined'?'Chaque ordre compte selon sa chance d’être vendu, apprise sur vos propres ordres. EMA ne connaît ni les prix de vos concurrents, ni les effets d’une guerre ou d’une mise à jour du jeu.':market?'EMA suppose que vos ordres prennent leur part des volumes du marché, sans regarder si votre prix est plus haut que celui des ventes récentes. Si vous vendez bien plus cher que le marché, le résultat est trop haut.':'EMA suppose que vos ordres se vendent au rythme de vos 30 derniers jours, au prix affiché. Un concurrent moins cher ou un changement du marché peut tout modifier.')+(width.fixed?' '+t('Votre historique est encore court : l’écart entre prudent et favorable est fixé à 50 %.'):''))
  const body=heads('outlookRows',[7,30,90].map(n=>t('{n} jours').replace('{n}',n))),put=(name,why,k,cls)=>line(body,t(name),t(why),[7,30,90].map(d=>band(d)[k]),cls,k==='mid'?'range':null),drawn=way==='combined'
  put('Prudent',drawn?'9 chances sur 10 de faire au moins autant':market?'40 % de votre part du marché':'Rythme de vos semaines les plus lentes','low');put('Probable',drawn?'Autant de chances de faire plus que moins':market?'Votre part moyenne du marché':'Rythme moyen de vos ventes','mid','sum');put('Favorable',drawn?'1 chance sur 10 de faire mieux':market?'180 % de votre part du marché':'Rythme de vos meilleures semaines','high')
  // Null: not known for this order. Those lines stay at the end, both ways.
  const item=l=>book.types[l.o.type]?.[0]||'#'+l.o.type,late=l=>l.o.left-l.most>=.5
  const columns={item:['Objet',item],left:['Reste à vendre',l=>l.o.left],value:['Valeur au prix affiché',l=>l.o.left*l.o.price],pace:drawn?['Chance de vente',l=>l.o.pace?l.sold(days)/l.o.left:null]:['Rythme de vente',l=>l.o.pace||null],end:['Tout vendu dans',l=>l.o.pace?late(l)?l.o.until:l.stop:null],want:['ISK attendu',l=>l.o.pace?l.sold(days)*l.o.net:null],trust:['Fiabilité',l=>l.o.trust||null]}
  const rows=heads('forecastRows',[]),head=$('forecastRows').tHead.rows[0];head.replaceChildren();head.hidden=false
  for(const [key,[name]] of Object.entries(columns)){
   const th=node(head,'th',''),on=key===orderSort;th.scope='col';if(on)th.setAttribute('aria-sort',orderDirection===1?'ascending':'descending')
   node(th,'button',t(name)+(on?orderDirection===1?' ↑':' ↓':''),()=>{orderDirection=on?-orderDirection:['item','end'].includes(key)?1:-1;orderSort=key;forecastPage=0;renderBook()}).className=''
   if(key==='pace'&&drawn)th.append(info.point('chance'))
  }
  const of=columns[orderSort][1],worth=l=>l.o.left*l.o.price
  own.sort((x,y)=>{const a=of(x),b=of(y);return (a==null)-(b==null)||(a==null?0:orderDirection*(typeof a==='string'?textSort(a,b):a-b))||worth(y)-worth(x)})
  forecastPage=turn('forecast',forecastPage,own.length);state.order=own.map(l=>of(l))
  for(const l of own.slice(forecastPage*prefs.rows,(forecastPage+1)*prefs.rows)){
   const o=l.o,tr=node(rows,'tr',''),th=node(tr,'th',''),unsold=o.left-l.most;th.scope='row';node(th,'b',item(l)).append(copyButton(item(l)));node(th,'small',placeLabel(o.place)+(people.size>1?' · '+people.get(o.id).name:''))
   node(tr,'td',count(o.left));node(tr,'td',minus(o.left*o.price)).title=exact(o.left*o.price);node(tr,'td',!o.pace?'—':drawn?percent(l.sold(days)/o.left):rhythm(o.pace))
   const when=node(tr,'td','')
   if(!o.pace)when.textContent='—'
   else if(late(l)){node(when,'span',lasting('Expire dans {n} j',o.until)).className='late';node(when,'small',t('Invendus estimés')+' : '+count(Math.round(unsold)))}
   else when.textContent=lasting('≈ {n} j',l.stop)
   node(tr,'td',o.pace?minus(l.sold(days)*o.net):t('Non compté'));node(node(tr,'td',''),'span',t(['Inconnue','Faible','Moyenne','Bonne'][o.trust])).className='trust t'+o.trust
  }
  $('forecastEmpty').hidden=own.length>0;$('forecastEmpty').textContent=t('Aucun ordre de vente en cours.');$('forecastRows').hidden=!own.length
  const table=heads('pastRows',checks.length?['Durée','Prévu','Réel','Écart'].map(x=>t(x)):[]);state.past=checks
  if(checks.length)$('pastRows').tHead.rows[0].cells[0].textContent=t('Prévision du')
  for(const c of checks.slice(0,10)){const tr=node(table,'tr','');node(node(tr,'th',''),'b',written(c.at));node(tr,'td',t('{n} jours').replace('{n}',c.days));const plannedCell=node(tr,'td',minus(c.planned));if(drawn)node(plannedCell,'small',minus(Math.max(0,c.mid-(c.mid-c.low)*width.wide))+' – '+minus(c.mid+(c.high-c.mid)*width.wide));node(tr,'td',minus(c.real));node(tr,'td',c.planned>=1?(c.real>c.planned?'+':'')+percent(c.real/c.planned-1):'—')}
  $('pastEmpty').hidden=checks.length>0;$('pastEmpty').textContent=t('EMA enregistre une prévision par semaine. La première comparaison apparaîtra 7 jours après la première prévision.')
  $('forecastEnd').replaceChildren();say($('forecastEnd'),[t('Taxes de vente déduites. Les futurs achats, les nouveaux ordres et les autres dépenses ne sont pas prévus. L’ISK de vos ordres d’achat a déjà quitté votre portefeuille.')])
  curve(at,days,balance,known.length?['low','mid','high'].map(k=>d=>balance+band(d)[k]):null)
  if(market)readMarket(groups)
 }
 function curve(at,days,balance,lines){
  const box=$('forecastChart'),{put,scale,marks,mark}=tools(),width=box.clientWidth,height=260,right=22,top=22,bottom=26;box.replaceChildren();if(!width||!lines)return
  const back=[];for(let n=30;n>0;n--){const x=Math.floor((at-n*day)/day)*day+day;if(x<at)back.push([x,kit().total(x)])}back.push([at,balance])
  const steps=[...Array(31)].map((_,i)=>days*i/30),[low,mid,high]=lines.map(f=>steps.map(d=>[at+d*day,f(d)])),values=[...back.map(p=>p[1]).filter(v=>v!=null),...low.map(p=>p[1]),...high.map(p=>p[1])]
  const ticks=scale(Math.min(...values),Math.max(...values)),names=marks(ticks),left=Math.max(66,16+7*Math.max(...names.map(n=>n.length))),bottomValue=ticks[0],topValue=ticks.at(-1),from=back[0][0],to=at+days*day
  const x=v=>left+(v-from)/(to-from)*(width-left-right),y=v=>top+(topValue-v)/(topValue-bottomValue)*(height-top-bottom),path=list=>list.map((p,i)=>(i?'L':'M')+x(p[0]).toFixed(1)+' '+y(p[1]).toFixed(1)).join('')
  const svg=put(box,'svg',{width,height,role:'img','aria-labelledby':'forecastTitle'})
  ticks.forEach((v,i)=>{put(svg,'line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:'#1e3047'});put(svg,'text',{x:left-8,y:y(v)+4,'text-anchor':'end'},names[i])})
  for(const [v,anchor] of [[from,'start'],[at,'middle'],[to,'end']])put(svg,'text',{x:x(v),y:height-8,'text-anchor':anchor},mark('day',v))
  put(svg,'path',{d:path(high)+path([...low].reverse()).replace('M','L')+'Z',fill:'#7db0ff',opacity:.22})
  put(svg,'line',{x1:x(at),x2:x(at),y1:top-8,y2:height-bottom,stroke:'#6d88a6','stroke-dasharray':'3 4'})
  put(svg,'text',{x:x(at)-8,y:12,'text-anchor':'end'},t('Réel'));put(svg,'text',{x:x(at)+8,y:12},t('Estimation'))
  let part=[];for(const p of [...back,null]){if(p&&p[1]!=null){part.push(p);continue}if(part.length>1)put(svg,'path',{d:path(part),fill:'none',stroke:'#fff','stroke-width':2.2});part=[]}
  put(svg,'path',{d:path(mid),fill:'none',stroke:'#7db0ff','stroke-width':2.4,'stroke-dasharray':'6 5'})
  for(const [p,fill] of [[mid[0],'#fff'],[mid.at(-1),'#7db0ff']])put(put(svg,'circle',{cx:x(p[0]),cy:y(p[1]),r:4.5,fill,stroke:'#0d1828','stroke-width':1.5}),'title',{},kit().minus(p[1])+' ISK')
 }
 function render(){if(screen==='centres')renderCentres();else renderForecast()}
 document.addEventListener('DOMContentLoaded',()=>{
  for(const id of ['centreBy','horizon'])$(id).onchange=()=>renderBook()
  for(const b of $('forecastWays').children)b.onclick=()=>pickWay(b.dataset.way)
  $('forecastAdvice').onclick=showAdvice;$('adviceClose').onclick=()=>$('adviceBox').close()
  $('forecastHow').onclick=()=>ask(method.map(t).join('\n\n'),{notice:true})
  $('forecastPrev').onclick=()=>{forecastPage--;renderBook()};$('forecastNext').onclick=()=>{forecastPage++;renderBook()}
  for(const [id,x] of [['hubMain',false],['hubAll',true]])$(id).onclick=()=>{allPlaces=x;renderBook()}
  const seen=new ResizeObserver(list=>{for(const e of list){const now=Math.round(e.contentRect.width),id=e.target.id;if(now&&now!==widths[id]){widths[id]=now;if(book?.ledger&&people&&screen===(id==='centreChart'?'centres':'forecast'))render()}}})
  for(const id of ['centreChart','forecastChart'])seen.observe($(id))
 })
 return {
  show(chosen){people=chosen;render();if(screen==='centres'){$('legendInfo').replaceChildren();tiedPoint($('legendInfo'))}},
  clear(){
   people=null;state={};allPlaces=false;if($('adviceBox').open)$('adviceBox').close();$('adviceText').replaceChildren();liquid.clear();missed.clear();clearTimeout(again);asked=0;orderSort='want';orderDirection=-1;$('centreBy').value='place';$('horizon').value='30'
   for(const id of ['centreCards','centreNote','centreEnd','centreChart','centreMore','forecastCards','forecastNote','forecastEnd','forecastChart'])$(id).replaceChildren()
   for(const id of ['centreRows','outlookRows','forecastRows','pastRows']){$(id).tHead.rows[0].replaceChildren();$(id).tBodies[0].replaceChildren()}
  },
  // Average purchase price of what is left, per item: {n: quantity, v: cost}.
  costs:()=>study().held,
  // Sales with their cost, and fees with the item and the place they go to. Shared with gains.js.
  study,story,
  // For the checks: what is drawn.
  state:()=>state
 }
})()
