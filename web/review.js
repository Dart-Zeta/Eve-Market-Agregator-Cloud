// Analysis of the stock per character, at CCP's average price: what each one holds, where, and what is on sale. No advice.
const review=(()=>{
 const day=86400000
 // One item chosen in the list: the blocks above count this item only. The list itself stays complete.
 let item=null
 const views={who:{order:['value',-1]},items:{order:['value',-1]}}
 const sum=(list,of)=>list.reduce((v,x)=>v+of(x),0)
 // One entry per character and item, without blueprint copies. The sales of an item are those of the whole profile over 30 days:
 // what one character buys and another one sells counts as sold.
 function study(people){
  const since=Date.now()-30*day,sold=new Map(),all=new Map()
  for(const r of book.rows){
   if(r.mode==='trades'&&!r.buy&&Date.parse(r.date)>=since)sold.set(r.type,(sold.get(r.type)||0)+r.total)
   const sale=r.mode==='open'&&!r.buy;if(!sale&&!(r.mode==='stock'&&!r.copy))continue
   const n=sale?r.left:r.total,k=r.character+'|'+r.type;if(!n)continue
   if(!people.has(r.character))continue
   const x=all.get(k)||{who:r.character,type:r.type,name:book.types[r.type]?.[0]||'#'+r.type,cat:book.types[r.type]?.[1]??0,quantity:0,sale:0,places:new Map()}
   x.quantity+=n;if(sale)x.sale+=n;x.places.set(r.location,(x.places.get(r.location)||0)+n);all.set(k,x)
  }
  const lines=[...all.values()]
  for(const x of lines){
   x.price=prices?.[x.type]??null;x.value=x.price==null?null:x.price*x.quantity;x.sold=sold.get(x.type)||0
  }
  return lines
 }
 function total(lines){
  return {value:sum(lines,x=>x.value||0),sale:sum(lines,x=>(x.price||0)*x.sale),items:new Set(lines.map(x=>x.type)).size,places:new Set(lines.flatMap(x=>[...x.places.keys()])).size,quantity:sum(lines,x=>x.quantity),unpriced:lines.filter(x=>x.price==null).length}
 }
 // The same item held by several characters makes one line.
 function join(lines){
  const all=new Map()
  for(const x of lines){
   const m=all.get(x.type);if(!m){all.set(x.type,{...x,places:new Map(x.places)});continue}
   m.quantity+=x.quantity;m.sale+=x.sale;if(x.value!=null)m.value+=x.value;for(const [k,n] of x.places)m.places.set(k,(m.places.get(k)||0)+n)
  }
  return [...all.values()]
 }
 // of: [name, amount, place]. open: what a click on a line does, null when it leads nowhere.
 // tone: class that gives the colour of a line, the same as in the blocks of the other screens.
 function bars(id,lines,of,open,tone){
  const box=$(id),sums=new Map(),places=new Map(),{percent}=finance.kit;box.replaceChildren()
  // By place and not by name: two structures may have the same one.
  for(const [name,v,place] of lines.flatMap(of))if(v){const key=place??name;sums.set(key,(sums.get(key)||0)+v);places.set(key,[name,place])}
  let list=[...sums].sort((a,b)=>b[1]-a[1]);const all=sum(list,x=>x[1])
  if(list.length>8)list=[...list.slice(0,7),[t('Autres')+' · '+count(list.length-7),sum(list.slice(7),x=>x[1])]]
  if(!list.length)node(box,'p',t('Aucun résultat avec ces filtres')).className='none'
  const most=Math.max(...list.map(x=>x[1]))
  for(const [key,v] of list){const [name,place]=places.get(key)||[key];const row=node(box,'div','');row.className='slice '+(places.has(key)?tone(key):'');node(row,'span',name);node(node(row,'i',''),'i','').style.width=Math.max(.6,100*v/most)+'%';node(row,'span',analysis.tools.short(v)+' · '+percent(v/all)).title=exact(v)+' ISK'
   const go=open?.(place);if(go){row.classList.add('go');const b=node(row,'button','',go);b.type='button';b.className='link';b.title=t('Voir sur la carte');b.setAttribute('aria-label',name+' · '+t('Voir sur la carte'))}
  }
 }
 // The table compares every character of the account. Its names are buttons, with the same choice as the list of characters at the top of the screen.
 function render(people){
  if(!people)return
  loadPrices()
  const {cards,say,percent,minus}=finance.kit,note=$('reviewNote'),everyone=chosenPeople(true),full=study(everyone),short=v=>analysis.tools.short(v);note.replaceChildren();$('reviewEnd').replaceChildren();$('reviewCards').replaceChildren()
  if(item!=null&&!full.some(x=>x.type===item))item=null
  const each=item==null?full:full.filter(x=>x.type===item),strip=$('reviewItem');strip.replaceChildren();strip.hidden=item==null||!prices
  $('reviewBody').hidden=!each.length||!prices
  if(!each.length){say(note,[t('Aucun stock enregistré')]);return}
  if(!prices){say(note,[t(asking?'En cours…':'Prix CCP indisponibles pour le moment.')]);return}
  const lines=each.filter(x=>people.has(x.who)),all=total(lines),whole=total(each),part=(a,b)=>b?a/b:0,again=()=>{if(screen==='review')render(chosenPeople())}
  const rows=[...everyone.values()].map(p=>({id:p.id,name:p.name,lines:each.filter(x=>x.who===p.id)})).filter(x=>item!=null?full.some(y=>y.who===x.id):x.lines.length).map(x=>{const y=total(x.lines);return {...x,...y,items:item==null?y.items:y.quantity,part:part(y.value,whole.value),onsale:part(y.sale,y.value)}})
  const on=x=>people.has(x.id),chosen=rows.filter(on),some=chosen.length<rows.length,few=some?count(chosen.length)+' / '+count(rows.length):count(rows.length)
  // First press: this one alone. Then one more or one less. The last one removed: all of them. Everything goes through the ids of the table.
  const choose=next=>{picked.characters=next;pages.first('reviewItems');draw()},press=x=>choose(pickBlock(x.id,some?new Set(chosen.map(y=>y.id)):null,rows.map(y=>y.id)))
  $('reviewAll').onclick=()=>choose(null);$('reviewNone').onclick=()=>choose(new Set());$('reviewAll').disabled=!some;$('reviewNone').disabled=!chosen.length
  $('reviewCards').hidden=$('reviewDetail').hidden=!chosen.length;$('reviewEmpty').hidden=chosen.length>0
  // The map shows the stock alone: a place where everything is on sale leads nowhere.
  const stored=new Map();for(const r of book.rows)if(r.mode==='stock'&&everyone.has(r.character)&&(item==null||r.type===item))stored.set(r.character,(stored.get(r.character)||new Set()).add(r.location))
  const toMap=(box,x,text)=>{if(!stored.has(x.id)){box.append(item!=null&&!x.lines.length?'—':text);return}const b=node(box,'button',text,()=>visitMap(x.id,null,item));b.type='button';b.className='link goto';b.title=t('Voir sur la carte');b.setAttribute('aria-label',x.name+' · '+text+' · '+t('Voir sur la carte'))}
  const share=(td,v)=>{const bar=document.createElement('span');bar.className='portion';node(bar,'i','').style.width=100*v+'%';td.prepend(bar)},focus=$('reviewWho').contains(document.activeElement)&&document.activeElement.classList.contains('pick')?document.activeElement.dataset.who:null
  // The colours follow the character and the place, not their rank: they stay the same after a sort or another choice.
  const ids=profile.accounts.flatMap(a=>a.characters.map(c=>c.id)).sort(),known=new Map();for(const x of each)for(const [p,n] of x.places)known.set(p,(known.get(p)||0)+(x.price||0)*n)
  const others=[...known].filter(([p])=>!hubs.some(([id])=>id===p)).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([p])=>p)
  const placeTone=p=>{const h=hubs.findIndex(([id])=>id===p);return h<0?'p'+others.indexOf(p)%4:'h'+h}
  const none=x=>item!=null&&x.lines&&!x.lines.length?'—':null
  worth.table('reviewWho',views.who,[['name','Personnage'],['value','Valeur',x=>none(x)||[short(x.value),'',exact(x.value)+' ISK']],['part','Part du total',x=>none(x)||[percent(x.part),'','',td=>share(td,x.part)]],['onsale','En vente',x=>none(x)||[percent(x.onsale),'',exact(x.sale)+' ISK']],['items',item==null?'Objets':'Quantité',x=>none(x)||count(x.items)],['places','Lieux',x=>x.id==null?count(x.places):['','','',td=>toMap(td,x,count(x.places))]]],rows,
   {again,whole:true,open:press,on,tone:x=>'w'+ids.indexOf(x.id)%8+(x.lines.length?'':' without'),total:rows.length>1&&{...all,items:item==null?all.items:all.quantity,name:t('Total')+(some?' · '+few:''),part:part(all.value,whole.value),onsale:part(all.sale,all.value)},
    aside:(line,x)=>toMap(line,x,count(x.places)+' '+t('lieux')),
    small:x=>none(x)?['','—','','',0]:[percent(x.part)+' · '+t('En vente')+' '+percent(x.onsale),short(x.value),'','',x.part]})
  // The table is drawn again at each press: the focus stays on the same name.
  const names=[...$('reviewWho').querySelectorAll('tbody th .link,.phoneLine .cover')];names.forEach((b,i)=>{b.classList.add('pick');b.dataset.who=rows[i].id;b.setAttribute('aria-pressed',String(on(rows[i])))})
  if(item!=null){node(strip,'span',t('Objet')+' : '+(catalogue.types[item]?.[0]||book.types[item]?.[0]||'#'+item));const b=node(strip,'button',t('Tous les objets'),()=>{item=null;again()});b.type='button';b.className='secondary'}
  if(focus)names.find(b=>b.dataset.who===focus)?.focus()
  if(!chosen.length)return
  cards($('reviewCards'),[
   ['Valeur du stock',minus(all.value),t('Personnages')+' : '+few,'',all.value],
   ['En vente',percent(part(all.sale,all.value)),short(all.sale)+' ISK','',null,'onsale']])
  const held=join(lines),listed=item==null?held:join(full.filter(x=>people.has(x.who))),most=sum(listed,x=>x.value||0),places=new Set(chosen.flatMap(x=>[...stored.get(x.id)||[]]))
  $('reviewOne').textContent=t('Principaux objets')+' : '+(!some&&rows.length>1?t('Tous les personnages'):chosen.length>3?t('Personnages')+' : '+few:chosen.map(x=>x.name).join(', '))
  bars('reviewCats',held,x=>[[categoryName(x.cat),x.value,x.cat]],null,k=>'c'+k);bars('reviewPlaces',held,x=>[...x.places].map(([p,n])=>[hubs.find(([id])=>id===p)?.[1]||placeName(p),(x.price||0)*n,p]),
   // No place: the line of all the others, seen together.
   p=>p&&!places.has(p)||!places.size?null:()=>visitMap(null,p,item),placeTone)
  worth.table('reviewItems',views.items,[['name','Objet'],['quantity','Quantité',x=>count(x.quantity)],['value','Valeur',x=>x.value==null?'—':[short(x.value),'',exact(x.value)+' ISK']],['part','Part',x=>x.value==null?'—':percent(x.part)],['sale','En vente',x=>count(x.sale)],['sold','Vendus en 30 j',x=>count(x.sold)]],listed.map(x=>({...x,part:part(x.value||0,most)})),
   {again,copy:true,open:x=>only(x),on:x=>x.type===item,dot:x=>'c'+x.cat,small:x=>['× '+count(x.quantity)+' · '+t('En vente')+' : '+count(x.sale),x.value==null?'—':short(x.value),t('Vendus en 30 j')+' : '+count(x.sold)]})
  if(phone.on())$('reviewItems').querySelectorAll('.phoneLine').forEach(e=>e.querySelector('.cover').setAttribute('aria-pressed',String(e.classList.contains('chosen'))))
  say($('reviewEnd'),[t('Valeur estimée au prix moyen de CCP')+' : '+t('stock et objets en vente, sans les copies de plans.')+(all.unpriced?' '+t('Lignes sans prix')+' : '+count(all.unpriced):''),
   t('« Vendus en 30 j » compte les ventes de tous vos personnages. Ce qu’un personnage achète et qu’un autre vend compte donc aussi.')])
 }
 // The same item again: all of them. The view goes up to the blocks when they are out of sight.
 function only(x){
  item=item===x.type?null:x.type;render(chosenPeople());const top=$('reviewItem').getBoundingClientRect().top,room=phone.on()?110:10
  ;[...$('reviewItems').querySelectorAll('tbody th .link,.phoneLine .cover')].find(b=>b.getAttribute('aria-pressed')==='true')?.focus({preventScroll:true})
  if(item!=null&&top<room)scrollTo(0,scrollY+top-room)
 }
 return {render,study,total,all(){item=null},clear(){item=null;views.who.order=['value',-1];views.items.order=['value',-1];pages.first('reviewItems');for(const id of ['reviewCards','reviewItem','reviewNote','reviewEnd','reviewWho','reviewOne','reviewCats','reviewPlaces','reviewItems'])$(id).replaceChildren()}}
})()
