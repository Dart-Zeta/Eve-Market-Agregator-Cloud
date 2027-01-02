// Simplified view for phones: summary, open orders and stock as short lines, the other screens inside the same frame.
// Same data and same amounts as the full view. A computer never gets it, whatever the size of its window.
const phone=(()=>{
 const device=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<=600
 const simple=['summary','open','stock','containers','ranking','more']
 let wanted=true,allDays=null,side='sell',block='who',behind=false,slid=0
 try{wanted=localStorage.emaView!=='full'}catch{}
 const on=()=>device&&wanted&&!!profile,plainName=type=>book.types[type]?.[0]||'#'+type
 const short=v=>Math.abs(v)<1e4?amount(v).replace('-','−'):analysis.tools.short(v),hubName=x=>hubs.find(([id])=>id===x)?.[1]||placeName(x)
 const sum=(list,of)=>list.reduce((v,x)=>v+of(x),0)
 function choose(full){
  wanted=!full;try{if(full)localStorage.emaView='full';else delete localStorage.emaView}catch{}
  if(full&&screen==='more')location.hash='summary';else draw()
  scrollTo(0,0)
 }
 // Hours or days since the last import, in the player's words.
 function since(at){
  const minutes=Math.max(0,Math.round((Date.now()-at)/60000)),[n,unit]=minutes<60?[minutes,'minute']:minutes<2880?[Math.floor(minutes/60),'hour']:[Math.floor(minutes/1440),'day']
  return lang==='is'?moment(at):new Intl.RelativeTimeFormat(localeOf(lang),{numeric:'auto'}).format(-n,unit)
 }
 // Frame of the page: called at each change of screen.
 function frame(){
  const now=on(),short=now&&simple.includes(screen)
  document.body.classList.toggle('phone',now);document.body.classList.toggle('short',short);document.body.classList.toggle('notice',now&&['more','about','news','feedback'].includes(screen))
  $('phoneBack').hidden=!device||wanted||!profile;$('phoneTop').hidden=$('phoneNav').hidden=!now;$('phone').hidden=!short||!book
  if(!now)return
  if(short)for(const id of ['book','assets'])$(id).hidden=true
  $('phoneTitle').textContent=t(screens[screen][1]);if(beta.includes(screen))node($('phoneTitle'),'small',' (Beta)')
  const last=Math.max(0,...all().map(c=>lastImport(c)||0));$('phoneSince').textContent=demo?t('Données fictives'):last?t('Dernier import')+' : '+since(last):t('Aucun import')
  $('phoneNav').setAttribute('aria-label',t('Menu'))
  for(const b of $('phoneNav').querySelectorAll('button'))if(b.dataset.to===(short&&screen!=='ranking'?screen:'more'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 }
 // copy: name of the item to copy, nothing for a client or a category.
 function line(box,name,detail,value,under,cls,open,copy=name){
  const [a,c]=tapLine(box,name,open,copy).querySelectorAll(':scope>span');node(a,'small',detail)
  node(c,'b',value).className=cls||'';const last=node(c,'small',under);return {a,last}
 }
 // Detail of a line, from the bottom of the screen.
 function detail(title,tag,cls,rows){
  const box=$('phoneSheet'),list=$('phoneFacts');$('phoneName').replaceChildren(title+' ');if(tag)node($('phoneName'),'span',tag).className=cls
  list.replaceChildren();for(const [k,v] of rows)if(v!=null&&v!==''&&v!==false){node(list,'dt',k);node(list,'dd',v)}
  $('phoneSpots').replaceChildren();$('phoneCopy').replaceChildren(copyButton(title));node($('phoneCopy'),'span',t('Copier le nom'))
  box.showModal();box.scrollTop=0 // the browser scrolls to the first button, at the bottom
 }
 // First lines, then more on demand: no page numbers on a phone.
 function many(box,list,draw,none,key='phone'){
  if(!list.length){node(box,'p',t(none)).className='none';return}
  const lines=node(box,'div','');lines.className='phoneList';for(const x of pages.show(node(box,'div',''),key,list,renderBook))draw(lines,x)
 }
 function pair(box,choices,now,pick){
  const el=node(box,'div','');el.className='pair';el.setAttribute('role','group')
  for(const [id,name] of choices)Object.assign(node(el,'button',name,()=>{pick(id);pages.first('phone');renderBook()}),{type:'button',className:''}).setAttribute('aria-pressed',String(id===now))
 }
 function figures(box,list){const el=node(box,'div','');el.className='three';for(const [name,v,cls] of list){const x=node(el,'p',t(name)),b=node(x,'b',short(v));b.className=cls;b.title=exact(v)}}
 function warn(box,people){const list=warningsOf(people);if(list.length)node(box,'p',list.join(' · ')).className='warning'}
 function summary(box,people){
  loadPrices()
  const day=startOf('day'),own=(book.trades??=book.rows.filter(r=>r.mode==='trades')).filter(r=>people.has(r.character)),today=own.filter(r=>Date.parse(r.date)>=day),value=r=>r.total*r.price
  const sell=sum(today.filter(r=>!r.buy),value),buy=sum(today.filter(r=>r.buy),value),fees=sum(chosenFees(people,day),f=>-f.amount),net=sell-buy-fees
  const card=node(box,'div','');card.className='phoneCard'
  const top=node(card,'div','');top.className='two'
  const big=(name,v,cls,about)=>{const x=node(top,'p',t(name));if(about)x.append(info.point(about));const b=node(x,'b',v==null?'—':short(v));b.className=cls;if(v!=null)b.title=exact(v)+' ISK'}
  const types=assetTypes(),worth=worthOf(people,book.rows.filter(r=>r.mode==='stock'&&people.has(r.character)).map(r=>assetLine(r,types,people)))
  big('Gain net du jour',net,net<0?'loss':'sell','net');big('Valeur totale',worth.ready?worth.cash+worth.stock:null,'')
  figures(card,[['Ventes',sell,'sell'],['Achats',buy,'buy'],['Frais et taxes',fees,'fee']])
  if(worth.ready)figures(card,[['Portefeuille',worth.cash,''],['Stock',worth.stock,'']])
  node(box,'h3',t('Dernières exécutions'))
  // Same rule as the full view: without a sale today, the whole history until the player picks.
  const whole=allDays??!today.some(r=>!r.buy)
  pair(box,[[false,t('Aujourd’hui')],[true,t('Tout l’historique')]],whole,x=>{allDays=x})
  if(allDays==null&&whole&&own.length)node(box,'p',t('Aucune vente aujourd’hui : tout l’historique est affiché.')).className='phoneTotal'
  const list=(whole?own:today).slice().sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)),date=x=>zone.date(x,{day:'2-digit',month:'2-digit'})
  many(box,list,(lines,r)=>{
   const at=new Date(r.date),name=plainName(r.type),way=t(r.buy?'Achat':'Vente'),person=people.get(r.character)
   line(lines,name,way+' × '+count(r.total)+' · '+hubName(r.location)+' · '+person.name,amount(value(r)),(whole?date(at)+' ':'')+zone.time(at),r.buy?'buy':'sell',()=>{
    const who=clientsOf(r).people[0]
    detail(name,way,r.buy?'buy':'sell',[[t('Date d’exécution'),moment(at)],[t('Quantité'),count(r.total)],[t('Prix unitaire'),exact(r.price)+' ISK'],[t('Total'),amount(value(r))+' ISK'],[t('Lieu'),placeName(r.location)],[t('Personnage'),person.name+' · '+person.account],[t('Client'),who?who.name+(who.corporation&&who.corporation!==who.name?' · '+who.corporation:''):t('Non déterminé')]])
   })
  },whole?'Aucune exécution enregistrée':'Aucune exécution aujourd’hui')
  warn(box,people)
 }
 const found=name=>{const words=plain($('phoneFind').value).split(/\s+/).filter(Boolean),x=plain(name);return words.every(w=>x.includes(w))}
 function orders(box,people){
  // Latest execution first, as in the full view. Orders without one come last.
  const ran=r=>r.exec?Date.parse(r.exec[0]):0,date=x=>zone.date(x,{day:'2-digit',month:'2-digit'})
  const own=(book.orders??=ordersOf(book.rows)).filter(r=>r.state==='open'&&people.has(r.character)),of=x=>own.filter(r=>r.buy===(x==='buy')),value=r=>r.left*r.price
  pair(box,[['sell',t('Ventes')+' '+count(of('sell').length)],['buy',t('Achats')+' '+count(of('buy').length)]],side,x=>{side=x})
  const late=side==='sell'?of('sell').map(r=>[r.ref+'/'+r.character,gapOf(r)]):[],gaps=new Map(late),gap=r=>gaps.get(r.ref+'/'+r.character),lost=late.filter(([,x])=>x.gap<0).length
  if(side==='sell'&&own.length){
   const row=node(box,'div','');row.className='phoneBehind';const b=node(row,'button',t('Dépassés seulement')+' : '+count(lost),()=>{behind=!behind;pages.first('phone');renderBook()});b.type='button';b.className='switch';b.id='phoneBehind';b.setAttribute('role','switch');b.setAttribute('aria-checked',String(behind));b.disabled=!behind&&!lost
   const times=late.map(([,x])=>x.at).filter(Boolean),said=comparing?t('Lecture des prix du marché en cours…'):times.length&&!demo?t('Prix des concurrents lus')+' : '+moment(Math.max(...times)):'';
   // No column title here: the explanation goes with the time of the prices.
   if(said||late.some(([,x])=>x.gap!=null)){const p=node(box,'p',said||t('Prix concurrent'));p.className='phoneTotal';p.append(info.point('behind'))}
   const p=node(box,'p',t('Prix de vente minimum'));p.className='phoneTotal';p.append(info.point('least'))
  }
  const list=of(side).filter(r=>found(plainName(r.type))&&(side==='buy'||!behind||gap(r).gap<0)).sort((a,b)=>ran(b)-ran(a)||Date.parse(b.date)-Date.parse(a.date)),total=node(box,'p',t('Valeur restante')+' : ');total.className='phoneTotal';node(total,'b',short(sum(list,value))+' ISK').className=side
  many(box,list,(lines,r)=>{
   const name=plainName(r.type),person=people.get(r.character),end=r.days?Date.parse(r.date)+r.days*86400000:0,done=1-r.left/r.total,floor=least.of(r)
   const {a,last}=line(lines,name,hubName(r.location)+' · '+person.name,short(value(r)),end?remaining(end):'—','',()=>detail(name,t(r.buy?'Achat':'Vente'),side,[
    [t('Prix unitaire'),exact(r.price)+' ISK'],...gap(r)?[[t('Prix concurrent'),gap(r).gap==null?t(gap(r).why):exact(gap(r).rival)+' ISK · '+signedPart(gap(r).part)],[t('Écart'),gap(r).gap!=null&&signedPrice(gap(r).gap)+' ISK'],[t('Lu le'),gap(r).rival&&moment(gap(r).at)]]:[],...floor?least.lines(floor):[],[t('Restant / Initial'),count(r.left)+' / '+count(r.total)],[t('Valeur restante'),amount(value(r))+' ISK'],[t('Lieu'),placeName(r.location)],[t('Personnage'),person.name+' · '+person.account],[t('Date de l’ordre'),moment(r.date)],[t('Dernière exécution'),r.exec?moment(r.exec[0]):'—'],[t('Temps restant'),end?remaining(end):'—']]))
   if(end&&end-Date.now()<7*86400000)last.className='late'
   if(gap(r)?.gap!=null){const line=node(a,'small',t('Prix concurrent')+' : '+priceOf(gap(r).rival)+' · '+signedPart(gap(r).part));line.className='gap'+(gap(r).gap<0?' behind':'');if(gap(r).gap<0&&floor.min!=null)node(line,'span',' · '+least.against(floor,gap(r).rival)).className=gap(r).rival<floor.min?'':'fine'}
   else if(gap(r)?.alone)node(a,'small',t('Aucun concurrent')).className='gap'
   if(floor)node(a,'small',t('Prix minimum')+' : '+least.text(floor)+(floor.low?' · '+t('Sous le minimum'):'')).className='least'+(floor.low?' low':'')
   if(isNew(r,people))node(a.firstChild,'em',t('Nouveau')).className='new'
   if(r.exec){const at=new Date(r.exec[0]);node(a,'small',t('Dernière exécution')+' : '+date(at)+' '+zone.time(at))}
   const bar=node(a,'i','');bar.className='done '+side;bar.title=t('Exécuté / Initial')+' : '+count(r.total-r.left)+' / '+count(r.total);node(bar,'i','').style.width=100*done+'%'
  },behind&&side==='sell'&&own.length?'Aucun ordre dépassé avec ces filtres':own.length?'Aucun résultat avec ces filtres':'Aucun ordre en cours')
  warn(box,people)
 }
 function stock(box,people){
  loadPrices()
  const types=assetTypes(),lines=book.rows.filter(r=>r.mode==='stock'&&people.has(r.character)).map(r=>assetLine(r,types,people)),cats=new Map(),items=new Map()
  for(const r of lines){
   if(r.value){const c=cats.get(r.cat)||{id:r.cat,name:r.category,value:0};c.value+=r.value;cats.set(r.cat,c)}
   const k=r.type+(r.copy?'c':''),i=items.get(k)||{...r,quantity:0,value:null,parts:[]};i.quantity+=r.quantity;if(r.value!=null)i.value=(i.value||0)+r.value;i.parts.push(r);items.set(k,i)
  }
  const total=sum([...cats.values()],c=>c.value),card=node(box,'div','');card.className='phoneCard'
  const p=node(card,'p',t(prices?'Valeur estimée au prix moyen de CCP':asking?'En cours…':'Prix CCP indisponibles pour le moment.')),b=node(p,'b',prices?short(total)+' ISK':'—');b.title=exact(total)+' ISK'
  const list=[...cats.values()].sort((x,y)=>y.value-x.value),most=list.length>4?[...list.slice(0,3),{id:'x',name:t('Autres catégories'),value:sum(list.slice(3),c=>c.value)}]:list
  if(total){
   const bar=node(card,'div',''),key=node(card,'p','');bar.className='share';key.className='shareKey'
   for(const c of most){const i=node(bar,'i','');i.className='c'+c.id;i.style.flexGrow=c.value/total;const k=node(key,'span','');node(k,'i','').className='c'+c.id;k.append(c.name+' '+new Intl.NumberFormat(localeOf(lang),{style:'percent',maximumFractionDigits:0}).format(c.value/total))}
  }
  const kept=[...items.values()].filter(i=>found(i.item))
  // With a name typed: total of every line found, even those not shown yet.
  if(kept.length&&$('phoneFind').value.trim()){
   const priced=kept.filter(i=>i.value!=null),missing=sum(kept,i=>i.parts.filter(r=>r.value==null).length),line=node(box,'p',t('Total des lignes trouvées')+' : ');line.className='phoneTotal'
   const b=node(line,'b','× '+count(sum(kept,i=>i.quantity))+' · '+(priced.length?short(sum(priced,i=>i.value))+' ISK':'—'));if(priced.length)b.title=exact(sum(priced,i=>i.value))+' ISK'
   if(prices&&missing)line.append(' · '+t('Lignes sans prix')+' : '+count(missing))
  }
  kept.sort((x,y)=>(y.value??-1)-(x.value??-1)||textSort(x.item,y.item))
  const flat=kept.flatMap(i=>i.parts),out=node(box,'button',outName(flat.length));out.type='button';out.id='phoneOut';out.className='secondary wide';out.disabled=!flat.length
  out.onclick=()=>saveSheet(out,()=>exportStock(flat,[],[[t('Rechercher'),$('phoneFind').value.trim()||'—']]))
  many(box,kept,(rows,i)=>{
   const places=new Set(i.parts.map(r=>r.location)),where=places.size>1?count(places.size)+' '+t('lieux'):hubName(i.location)
   line(rows,i.item,'× '+count(i.quantity)+' · '+where,i.value==null?'—':short(i.value),i.copy?t('Copie de plan'):i.category,'',()=>detail(i.item,i.copy?t('Copie de plan'):i.category,'',[
    [t('Quantité'),count(i.quantity)],[t('Prix moyen de CCP'),i.price==null?'—':exact(i.price)+' ISK'],[t('Valeur'),i.value==null?'—':amount(i.value)+' ISK'],...i.parts.sort((x,y)=>y.quantity-x.quantity).map(r=>[r.place,count(r.quantity)+' · '+r.person])]))
  },lines.length?'Aucun résultat avec ces filtres':'Aucun stock enregistré')
  warn(box,people)
 }
 // Stock by ship and container: a tap goes inside, the button on top goes back.
 function boxes(box,people){
  loadPrices();const why=shelves.waiting();if(why){node(box,'p',t(why)).className='none';return}
  const held=shelves.tree(people),tree=shelves.chosenPlaces(held),whole=tree.map(x=>shelves.keep(x,()=>true)).filter(Boolean),chosen=tree.map(x=>shelves.keep(x,shelves.inKind)).filter(Boolean),places=shelves.pruned(chosen),all=shelves.all(places),words=plain($('phoneFind').value).split(/\s+/).filter(Boolean),here=!words.length&&all.find(x=>x.key===shelves.at()),worth=x=>x.value==null?'—':short(x.value)
  if(!here&&!words.length)shelves.go(null)
  const enter=x=>()=>{shelves.go(x.key);$('phoneFind').value='';pages.first();renderBook();scrollTo(0,0)}
  const spot=(el,x)=>{const i=document.createElement('i');i.className='dot c'+x.cat;el.a.querySelector('b').prepend(i)},owner=(el,x)=>{const s=node(el.a,'small',x.person+' · '+x.account);s.className='who'}
  const card=(name,value,about)=>{const el=node(box,'div','');el.className='phoneCard';const p=node(el,'p',name);if(about)p.append(info.point(about));const b=node(p,'b',prices?short(value)+' ISK':'—');b.title=exact(value)+' ISK';return el},sum=list=>list.reduce((v,x)=>v+(x.value||0),0)
  const lineOf=(lines,x,found)=>{
   let el
   if(x.kind==='box')el=line(lines,x.name,(x.label?x.item+' · ':'')+(found?shelves.trail(x):[x.kids.length||!x.bare?shelves.things(x.kids.length):'',x.bare?t('Modules montés masqués'):''].filter(Boolean).join(' · ')),worth(x)+' ›',found?shelves.things(x.kids.length):'','',enter(x),x.label||x.item)
   else el=line(lines,x.name,found?shelves.trail(x):'× '+count(x.quantity),worth(x),found?'× '+count(x.quantity):x.copy?t('Copie de plan'):x.category,'',()=>detail(x.name,x.copy?t('Copie de plan'):x.category,'',[[t('Type de rangement'),shelves.natureName(x)],[t('Quantité'),count(x.quantity)],[t('Valeur'),x.value==null?'—':amount(x.value)+' ISK'],[t('Emplacement'),shelves.trail(x)],[t('Personnage'),x.person+' · '+x.account]]))
   spot(el,x);shelves.tag(el.a,x);if(found||x.up.kind!=='box')owner(el,x)
  }
  // The four blocks and the switch, shared with the full view. The blocks slide sideways: their place is kept.
  const tools=found=>{
   const row=node(box,'div','');row.className='stockBlocks natures';row.setAttribute('role','group');row.setAttribute('aria-label',t('Type de rangement'))
   shelves.blocks(row,tree,found,()=>{const id=document.activeElement?.dataset.cat;slid=row.scrollLeft;renderBook();if(id)$('phoneBody').querySelector('.natures [data-cat="'+id+'"]')?.focus({preventScroll:true})});row.scrollLeft=slid
   const line=node(box,'div',''),flip=(id,name,on,go)=>{const b=node(line,'button',t(name),()=>{slid=row.scrollLeft;go(!on);pages.first();renderBook()});b.type='button';b.className='switch';b.id=id;b.setAttribute('role','switch');b.setAttribute('aria-checked',String(on))};line.className='phoneBehind'
   if(shelves.owned()||shelves.anyOwned(held))flip('phoneOwn','Structures de joueurs',shelves.owned(),shelves.own)
   if(!shelves.all(held).some(x=>x.fitted))return
   flip('phoneFitted','Modules montés',shelves.shown(),shelves.show)
   if(!shelves.shown()&&!words.length)node(box,'p',t('Les modules montés sont masqués, mais comptés dans la valeur des vaisseaux.')).className='phoneTotal'
  }
  // List or pictures, on every step. The pictures are drawn by gallery.js, with the same lines and values.
  pair(box,[['pictures',t('Images')],['list',t('Liste')]],gallery.on()?'pictures':'list',x=>gallery.set(x==='pictures'))
  const view=gallery.on()&&(()=>{const el=document.createElement('div');el.className='gallery';return el})(),every=shelves.all(held).filter(x=>x.kind!=='place')
  const go=key=>{shelves.step(key);shelves.go(key);$('phoneFind').value='';pages.first();renderBook();scrollTo(0,0)},credit=()=>{const p=node(view,'p',t('Images du jeu')+' : © CCP hf.');p.className='credit'}
  const o={again:renderBook,...shelves.ways,path:shelves.down,go,full:here&&shelves.all(chosen).find(x=>x.key===here.key),blocks:row=>shelves.blocks(row,[here],whole.find(x=>x.key===here.key)?.kids||[],()=>{slid=row.scrollLeft;renderBook();const now=$('phoneBody').querySelector('.natures');if(now)now.scrollLeft=slid}),
   open(x){detail(x.item,x.copy?t('Copie de plan'):x.category,'',gallery.facts(every,x));gallery.where($('phoneSpots'),every,x,y=>{$('phoneSheet').close();shelves.step(y.up.key);$('phoneFind').value='';shelves.reach(y,chosen);pages.first();renderBook();scrollTo(0,0)})}}
  if(words.length){
   const every=shelves.all(shelves.pruned(whole)),search=list=>shelves.search(list,words),alone=shelves.alone
   const [boxFound,items]=search(all).map(shelves.sorted),once=alone([boxFound,items]),hidden=shelves.hides(chosen,x=>shelves.fits(x.item,words));card(t('Total des lignes trouvées')+' : '+count(boxFound.length+items.length),sum(once));tools(alone(search(every)))
   if(view&&boxFound.length+items.length){box.append(view);gallery.trail(view,null,o,true);gallery.results(view,boxFound,items,o);credit();return}
   if(boxFound.length){node(box,'h3',t('Rangements trouvés')+' : '+count(boxFound.length));many(box,boxFound,(lines,x)=>lineOf(lines,x,true),'','phoneBoxes')}
   if(items.length){node(box,'h3',t('Objets trouvés')+' : '+count(items.length));many(box,items,(lines,x)=>lineOf(lines,x,true),'','phone')}
   if(!boxFound.length&&!items.length)node(box,'p',t(hidden?shelves.onlyFitted:'Aucun résultat avec ces filtres')).className='none'
   return
  }
  if(here){
   if(view){box.append(view);gallery.trail(view,here,o);gallery.hold(view,here,o);credit();return}
   const up=here.up,back=node(box,'button','‹ '+(up?up.short||up.name:t('Tous les lieux')),()=>{shelves.go(up?.key||null);pages.first();renderBook();scrollTo(0,0)});back.type='button';back.className='link phoneUp'
   const top=node(box,'div','');top.className='phoneCard';node(top,'p',here.kind==='place'?t('Lieu'):[here.label&&here.item,shelves.natureName(here),here.person,here.account].filter(Boolean).join(' · '));const b=node(top,'b',here.short||here.name);if(here.kind==='box')b.append(copyButton(here.label||here.item));if(here.short&&here.short!==here.name)node(top,'p',here.name);node(top,'p',prices?worth(here)+' ISK · '+shelves.things(here.kids.length):'—')
   if(here.kind==='place'&&canRename(here.id)){const line=node(top,'div','');line.className='named';renameTools(line,here.id,here.name)}
   const kids=shelves.under(here),parts=kids.filter(x=>x.kind==='part'),own=kids.filter(x=>x.kind!=='part')
   if(own.length)many(box,own,(lines,x)=>lineOf(lines,x),'','phoneOwn')
   // The holds before the fitted modules: they are what one comes for.
   for(const p of parts.reverse()){node(box,'h3',p.name+' · '+worth(p));many(box,shelves.sorted(p.kids),(lines,x)=>lineOf(lines,x),'','phone'+p.key.slice(-1))}
   if(!here.kids.length&&shelves.hides(chosen,x=>x.up.key===here.key))node(box,'p',t(shelves.onlyFitted)).className='none'
   return
  }
  card(t('Valeur du stock rangé'),sum(places),'shelf');tools(whole.flatMap(x=>x.kids));const late=shelves.missing(people);if(late)node(box,'p',t('Contenu pas encore lu, au prochain import')+' : '+late).className='phoneTotal'
  if(view&&places.length){box.append(view);gallery.trail(view,null,o);gallery.places(view,places,o);credit();warn(box,people);return}
  many(box,shelves.sorted(places),(lines,x)=>{line(lines,x.short,(x.short===x.name?'':x.name+' · ')+shelves.things(x.kids.length),worth(x)+' ›','','',enter(x),null)},picked.boxKind||shelves.owned()?'Aucun résultat avec ces filtres':'Aucun stock enregistré');warn(box,people)
 }
 // Same totals as the full view, one block at a time, on the whole history.
 function ranks(box,people){
  const types=assetTypes(),sales=(book.trades??=book.rows.filter(r=>r.mode==='trades')).filter(r=>!r.buy&&people.has(r.character)).map(r=>{
   const i=types.get(r.type),p=people.get(r.character);return {...r,item:plainName(r.type),cat:i?.cat??0,category:i?.category||'',person:p.name,account:p.account,clients:clientsOf(r),value:r.total*r.price}
  })
  pair(box,[['who',t('Clients')],['what',t('Objets')]],block,x=>{block=x})
  pair(box,ranking.ways[block].map(([way,name])=>[way,t(name)]),ranking.by[block],x=>{ranking.by[block]=x})
  const {list,lost,total}=ranking.groups(sales,block),kept=[...list.map((x,i)=>({...x,rank:i+1})),...(lost?[lost]:[])].filter(x=>found(x.name+' '+x.detail)),percent=finance.kit.percent
  const p=node(box,'p',t('Total des ventes')+' · '+t('Tout l’historique')+' : ');p.className='phoneTotal';node(p,'b',short(total)+' ISK').className='sell'
  const open=x=>{
   const inside=ranking.groups(x.rows,block==='who'?'what':'who'),most=[...inside.list,...(inside.lost?[inside.lost]:[])].slice(0,10)
   detail(x.name,'','',[[t('Total des ventes'),amount(x.value)+' ISK'],[t('Part des ventes'),percent(x.part)],...most.map(y=>[y.name,short(y.value)+' · '+percent(y.part)])])
  }
  // The first three as cards, unless a name is being searched.
  const first=$('phoneFind').value.trim()?[]:kept.splice(0,Math.min(3,list.length))
  if(first.length){
   const top=node(box,'div','');top.className='phonePodium'
   for(const x of first){
    const b=node(top,'div',''),cover=node(b,'button','',()=>open(x));cover.type='button';cover.className='cover';cover.setAttribute('aria-label',x.name)
    for(const [cls,text] of [['no medal'+x.rank,x.rank],['who',x.name],['detail',x.unit+x.detail||' '],['value',short(x.value)],['pct',percent(x.part)]])node(b,'span',text).className=cls
    if(block==='what'&&ranking.by.what==='item')b.append(copyButton(x.name))
   }
  }
  if(kept.length||!first.length)many(box,kept,(lines,x)=>{
   line(lines,(x.rank?x.rank+'. ':'')+x.name,[x.unit+x.detail,x.amount.join('')].filter(Boolean).join(' · '),short(x.value),percent(x.part),'',()=>open(x),block==='what'&&ranking.by.what==='item'&&x.name)
  },sales.length?'Aucun résultat avec ces filtres':'Aucune vente enregistrée')
  warn(box,people)
 }
 function more(box){
  const list=()=>{const el=node(box,'div','');el.className='phoneList';return el},go=(el,to,name)=>{const b=node(el,'button',name||t(screens[to][1]),()=>{location.hash=to});b.type='button';b.className='phoneGo';if(beta.includes(to))node(b,'small',' (Beta)')}
  const first=list();if(!demo)go(first,'accounts');go(first,'all');go(first,'ranking');go(first,'about');go(first,'news');if(feedback.allowed()){go(first,'feedback');first.lastChild.dataset.unread='';feedback.badge()}
  const row=node(first,'label',t('Langue'));row.className='phoneGo';const pick=node(row,'select','');pick.dataset.use='lang';for(const [k,v] of Object.entries(labels))pick.add(new Option(v,k));pick.value=lang;pick.disabled=importing;pick.onchange=()=>{$('lang').value=pick.value;$('lang').onchange({target:$('lang')})}
  const where=node(first,'label',t('Fuseau horaire'));where.className='phoneGo';const clock=node(where,'select','');clock.dataset.use='zone';fillZones(clock);clock.disabled=importing;clock.onchange=()=>pickZone(clock.value)
  node(box,'h3',t('Écrans détaillés'));const second=list();for(const x of ['tips','analysis','review','valuation','map','balance','treasury','centres','gains','forecast'])go(second,x)
  if(profile.admin){const a=node(second,'a',t('Administration'));a.href='/admin.html';a.className='phoneGo'}
  node(box,'button',t('Passer à la vue complète'),()=>choose(true)).className='secondary wide'
  if(!demo){const out=node(box,'button',t('Se déconnecter'),()=>$('logout').click());out.className='secondary wide';out.disabled=importing}
 }
 // One choice for accounts and characters, shared with the detailed screens.
 function people(){
  $('phoneWhoField').hidden=screen==='more';$('phoneFind').hidden=!['open','stock','containers','ranking'].includes(screen);$('phoneFind').placeholder=t('Rechercher');$('phoneFind').setAttribute('aria-label',t('Rechercher'))
  // An account chosen on a detailed screen becomes the choice of its characters: here one list holds everything.
  const one=$('accounts').value;if(one){picked.characters=new Set(chosenPeople().keys());$('accounts').value='';peopleChoices('characters',profile.accounts)}
  peopleChoices('phoneWho',profile.accounts)
 }
 function render(){
  people();const box=$('phoneBody'),chosen=chosenPeople();box.replaceChildren()
    if(screen==='summary')summary(box,chosen);else if(screen==='open')orders(box,chosen);else if(screen==='stock')stock(box,chosen);else if(screen==='containers')boxes(box,chosen);else if(screen==='ranking')ranks(box,chosen);else more(box)
 }
 document.addEventListener('DOMContentLoaded',()=>{
  for(const b of $('phoneNav').querySelectorAll('button'))b.onclick=()=>{location.hash=b.dataset.to}
  $('phoneSync').onclick=()=>$('sync').click();$('phoneBack').onclick=()=>choose(false)
  $('phoneClose').onclick=()=>$('phoneSheet').close()
  // A tap outside the sheet closes it.
  $('phoneSheet').onclick=e=>{if(e.target===$('phoneSheet'))$('phoneSheet').close()}
  let typing;$('phoneFind').oninput=()=>{clearTimeout(typing);typing=setTimeout(()=>{pages.first('phone');renderBook()},180)}
 })
 return {hubName,on,device,frame,render,people,detail,shortScreen:()=>on()&&simple.includes(screen),
  entered(){$('phoneFind').value='';shelves.go(null);if($('phoneSheet').open)$('phoneSheet').close();if(on())scrollTo(0,0)},
  clear(){block='who';allDays=null;side='sell';behind=false;$('phoneFind').value='';$('phoneBody').replaceChildren();$('phoneFacts').replaceChildren();$('phoneName').replaceChildren();$('phoneCopy').replaceChildren();$('phoneSpots').replaceChildren();if($('phoneSheet').open)$('phoneSheet').close()}}
})()
