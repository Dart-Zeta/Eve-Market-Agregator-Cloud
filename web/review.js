// Analysis of the stock per character, at CCP's average price: what each one holds, what is on sale, and how long it would take to sell. No advice.
const review=(()=>{
 const day=86400000
 let who=null
 const views={who:{order:['value',-1]},items:{order:['value',-1]}}
 const sum=(list,of)=>list.reduce((v,x)=>v+of(x),0),lasting=n=>n==null?'—':t('≈ {n} j').replace('{n}',count(Math.max(1,Math.round(n))))
 // One entry per character and item, without blueprint copies. The sales of an item are those of the whole profile over 30 days, shared among its holders by quantity:
 // what one character buys and another one sells counts as sold.
 function study(people){
  const since=Date.now()-30*day,held=new Map(),sold=new Map(),all=new Map()
  for(const r of book.rows){
   if(r.mode==='trades'&&!r.buy&&Date.parse(r.date)>=since)sold.set(r.type,(sold.get(r.type)||0)+r.total)
   const sale=r.mode==='open'&&!r.buy;if(!sale&&!(r.mode==='stock'&&!r.copy))continue
   const n=sale?r.left:r.total,k=r.character+'|'+r.type;if(!n)continue
   held.set(r.type,(held.get(r.type)||0)+n)
   if(!people.has(r.character))continue
   const x=all.get(k)||{who:r.character,type:r.type,name:book.types[r.type]?.[0]||'#'+r.type,cat:book.types[r.type]?.[1]??0,quantity:0,sale:0,places:new Map()}
   x.quantity+=n;if(sale)x.sale+=n;x.places.set(r.location,(x.places.get(r.location)||0)+n);all.set(k,x)
  }
  const lines=[...all.values()]
  for(const x of lines){
   x.price=prices?.[x.type]??null;x.value=x.price==null?null:x.price*x.quantity;x.sold=sold.get(x.type)||0
   x.days=x.sold?held.get(x.type)/x.sold*30:null;x.pace=(x.price||0)*x.sold*x.quantity/held.get(x.type)/30
  }
  return lines
 }
 function total(lines){
  const value=sum(lines,x=>x.value||0),pace=sum(lines,x=>x.pace)
  return {value,sale:sum(lines,x=>(x.price||0)*x.sale),still:sum(lines.filter(x=>!x.sold),x=>x.value||0),days:pace?value/pace:null,items:new Set(lines.map(x=>x.type)).size,places:new Set(lines.flatMap(x=>[...x.places.keys()])).size,unpriced:lines.filter(x=>x.price==null).length}
 }
 // of: [name, amount, place]. open: what a click on a line does, null when it leads nowhere.
 function bars(id,lines,of,open){
  const box=$(id),sums=new Map(),places=new Map(),{percent}=finance.kit;box.replaceChildren()
  for(const [name,v,place] of lines.flatMap(of))if(v){sums.set(name,(sums.get(name)||0)+v);places.set(name,place)}
  let list=[...sums].sort((a,b)=>b[1]-a[1]);const all=sum(list,x=>x[1])
  if(list.length>8)list=[...list.slice(0,7),[t('Autres')+' · '+count(list.length-7),sum(list.slice(7),x=>x[1])]]
  const most=Math.max(...list.map(x=>x[1]))
  for(const [name,v] of list){const row=node(box,'div','');row.className='slice';node(row,'span',name);node(node(row,'i',''),'i','').style.width=Math.max(.6,100*v/most)+'%';node(row,'span',analysis.tools.short(v)+' · '+percent(v/all)).title=exact(v)+' ISK'
   const go=open?.(places.get(name));if(go){row.classList.add('go');const b=node(row,'button','',go);b.type='button';b.className='link';b.title=t('Voir sur la carte');b.setAttribute('aria-label',name+' · '+t('Voir sur la carte'))}
  }
 }
 function render(people){
  if(!people)return
  loadPrices()
  const {cards,say,percent,minus}=finance.kit,note=$('reviewNote'),lines=study(people),short=v=>analysis.tools.short(v);note.replaceChildren();$('reviewEnd').replaceChildren();$('reviewCards').replaceChildren()
  $('reviewBody').hidden=!lines.length||!prices
  if(!lines.length){say(note,[t('Aucun stock enregistré')]);return}
  if(!prices){say(note,[t(asking?'En cours…':'Prix CCP indisponibles pour le moment.')]);return}
  const all=total(lines),part=(a,b)=>b?a/b:0
  const rows=[...people.values()].map(p=>({id:p.id,name:p.name,lines:lines.filter(x=>x.who===p.id)})).filter(x=>x.lines.length).map(x=>{const y=total(x.lines);return {...x,...y,part:part(y.value,all.value),onsale:part(y.sale,y.value)}})
  if(!rows.some(x=>x.id===who))who=rows.reduce((a,b)=>b.value>a.value?b:a).id
  const one=rows.find(x=>x.id===who),again=()=>{if(screen==='review')render(chosenPeople())},pick=id=>{who=id;pages.first('reviewItems');again()}
  cards($('reviewCards'),[
   ['Valeur du stock',minus(all.value),t('Personnages')+' : '+count(rows.length),'',all.value],
   ['En vente',percent(part(all.sale,all.value)),short(all.sale)+' ISK','',null,'onsale'],
   ['Durée d’écoulement',lasting(all.days),t('Au rythme des ventes sur 30 jours'),'',null,'pace'],
   ['Sans vente sur 30 jours',minus(all.still),t('{n} du stock').replace('{n}',percent(part(all.still,all.value))),'',all.still,'still']])
  const share=(td,v)=>{const bar=document.createElement('span');bar.className='portion';node(bar,'i','').style.width=100*v+'%';td.prepend(bar)}
  worth.table('reviewWho',views.who,[['name','Personnage'],['value','Valeur',x=>[short(x.value),'',exact(x.value)+' ISK']],['part','Part du total',x=>[percent(x.part),'','',td=>share(td,x.part)]],['onsale','En vente',x=>[percent(x.onsale),'',exact(x.sale)+' ISK']],['days','Écoulement',x=>lasting(x.days)],['still','Sans vente 30 j',x=>[short(x.still),'',exact(x.still)+' ISK']],['items','Objets',x=>count(x.items)],['places','Lieux',x=>count(x.places)]],rows,
   {again,open:x=>{pick(x.id);if(phone.on())$('reviewOne').scrollIntoView({behavior:'smooth',block:'start'})},on:x=>x.id===who,total:rows.length>1&&{...all,name:t('Total'),part:1,onsale:part(all.sale,all.value)},
    small:x=>[percent(x.part)+' · '+t('En vente')+' '+percent(x.onsale),short(x.value),lasting(x.days),'',x.part]})
  // A few characters as buttons, many of them in a list.
  const box=$('reviewPick'),few=rows.length<=(phone.on()?3:6);box.replaceChildren();box.hidden=rows.length<2;box.className=few?'pair':''
  if(few)for(const x of rows){const b=node(box,'button',x.name,()=>{pick(x.id);$('reviewPick').querySelector('[aria-pressed=true]')?.focus()});b.type='button';b.className='';b.setAttribute('aria-pressed',String(x.id===who))}
  else{const s=node(box,'select','');s.setAttribute('aria-label',t('Personnage'));for(const x of rows)s.add(new Option(x.name,x.id));s.value=who;s.onchange=()=>pick(+s.value)}
  const stored=new Set(book.rows.filter(r=>r.mode==='stock'&&r.character===who).map(r=>r.location))
  $('reviewOne').textContent=t('Principaux objets')+' : '+one.name
  bars('reviewCats',one.lines,x=>[[book.types[x.type]?.[2]||t('Sans catégorie'),x.value]]);bars('reviewPlaces',one.lines,x=>[...x.places].map(([p,n])=>[hubs.find(([id])=>id===p)?.[1]||placeName(p),(x.price||0)*n,p]),
   // The map shows the stock alone: a place where everything is on sale leads nowhere. No place: the line of all the others.
   p=>p&&!stored.has(p)||!stored.size?null:()=>visitMap(who,p))
  worth.table('reviewItems',views.items,[['name','Objet'],['quantity','Quantité',x=>count(x.quantity)],['value','Valeur',x=>x.value==null?'—':[short(x.value),'',exact(x.value)+' ISK']],['part','Part',x=>x.value==null?'—':percent(x.part)],['sale','En vente',x=>count(x.sale)],['sold','Vendus en 30 j',x=>count(x.sold)],['days','Écoulement',x=>lasting(x.days)]],one.lines.map(x=>({...x,part:part(x.value||0,one.value)})),
   {again,copy:true,small:x=>['× '+count(x.quantity)+' · '+t('En vente')+' : '+count(x.sale),x.value==null?'—':short(x.value),x.days==null?t('Aucune vente'):lasting(x.days)]})
  say($('reviewEnd'),[t('Valeur estimée au prix moyen de CCP')+' : '+t('stock et objets en vente, sans les copies de plans.')+(all.unpriced?' '+t('Lignes sans prix')+' : '+count(all.unpriced):''),
   t('Les ventes d’un objet sont celles de tous vos personnages, partagées entre ceux qui le possèdent. Ce qu’un personnage achète et qu’un autre vend compte donc comme vendu.')])
 }
 return {render,study,total,who:()=>who,clear(){who=null;views.who.order=['value',-1];views.items.order=['value',-1];pages.first('reviewItems');for(const id of ['reviewCards','reviewNote','reviewEnd','reviewWho','reviewPick','reviewOne','reviewCats','reviewPlaces','reviewItems'])$(id).replaceChildren()}}
})()
