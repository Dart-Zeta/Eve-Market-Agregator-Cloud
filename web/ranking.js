// Ranking screen: best clients on the left, most sold items on the right. Both come from the player's own sales.
const ranking=(()=>{
 // One line can be chosen: the other block then shows only its sales.
 let by={who:'name',what:'item'},chosen=null,at={who:0,what:0}
 const ways={who:[['name','Par nom'],['corporation','Par corporation']],what:[['item','Objet'],['category','Catégorie'],['seller','Vendeur']]}
 // Titles of the columns: name, detail, number.
 const heads={name:['Client','Corporation','Ventes'],corporation:['Corporation','Clients','Ventes'],item:['Objet','Catégorie','Quantité'],category:['Catégorie','Objets','Ventes'],seller:['Vendeur','Compte','Ventes']}
 const other={who:'what',what:'who'},unknown='?'
 const person=r=>r.clients.people[0]
 // Key of a sale in a block, then its name. A client is known by its CCP number: two people never add up by mistake.
 function keyOf(r,way){
  if(way==='item')return [r.type,r.item]
  if(way==='category')return [r.cat,r.category||t('Sans catégorie')]
  if(way==='seller')return [r.character,r.person]
  const who=person(r)
  if(way==='name')return who?[who.id,who.name]:[unknown,t('Client inconnu')]
  return who?.firm&&who.corporation?[who.firm,who.corporation]:[unknown,t('Corporation inconnue')]
 }
 function groups(sales,block){
  const way=by[block],list=new Map();let total=0
  for(const r of sales){
   const [key,name]=keyOf(r,way);total+=r.value
   if(!list.has(key))list.set(key,{key,name,value:0,sales:0,quantity:0,last:'',inside:new Set(),rows:[]})
   const x=list.get(key);x.value+=r.value;x.sales++;x.quantity+=r.total;x.rows.push(r)
   x.inside.add(way==='corporation'?person(r)?.id:r.type)
   // The corporation shown is that of the latest sale.
   if(r.date>x.last){x.last=r.date;x.detail=way==='name'?person(r)?.corporation||'':way==='item'?r.category:way==='seller'?r.account:''}
  }
  for(const x of list.values()){
   // The unit of a number is written apart: the title of the column says it when there is one.
   x.unit=''
   if(x.key===unknown)x.detail=t('CCP ne donne plus le client de ces ventes')
   else if(['corporation','category'].includes(way)){x.unit=t(heads[way][1])+' : ';x.detail=count(x.inside.size)}
   else if(way==='name'&&x.detail===x.name)x.detail=''
   x.amount=way==='item'?['× ',count(x.quantity)]:[t('Ventes')+' : ',count(x.sales)];x.part=total?x.value/total:0
  }
  const lost=list.get(unknown);list.delete(unknown)
  return {list:[...list.values()].sort((a,b)=>b.value-a.value||textSort(a.name,b.name)),lost,total}
 }
 // A row of the table, or a card of the podium for the first three.
 function line(box,x,block,rank,card){
  const el=node(box,'div',''),b=node(el,'button','',()=>{chosen=chosen?.block===block&&chosen.key===x.key?null:{block,key:x.key,name:x.name};at[other[block]]=0;renderBook();document.querySelector('#'+block+'Lines [data-key="'+x.key+'"]')?.focus()})
  el.className=(card?'podium':'rank')+(x.key===unknown?' lost':'')+(chosen?.block===block&&chosen.key===x.key?' chosen':'');b.type='button';b.className='cover';b.setAttribute('aria-label',x.name);b.dataset.key=x.key;b.setAttribute('aria-pressed',String(chosen?.block===block&&chosen.key===x.key))
  const part=(cls,text,unit)=>{const e=node(el,'span','');e.className=cls;if(unit)node(e,'span',unit).className='unit';e.append(text);return e}
  part('no'+(card?' medal'+rank:''),rank?count(rank):'')
  const who=part('who','');node(who,'span',x.name).className='name';who.title=x.name;if(block==='what'&&by.what==='item')who.append(copyButton(x.name))
  part('detail',x.detail,x.unit).title=x.unit+x.detail
  part('amount',x.amount[1],x.amount[0]);part('value',amount(x.value)).title=exact(x.value)+' ISK';part('pct',finance.kit.percent(x.part))
 }
 function draw(block,sales,any){
  const {list,lost}=groups(sales,block),box=$(block+'Lines'),ways_=$(block+'By'),size=prefs.rows;box.replaceChildren();ways_.replaceChildren()
  for(const [way,name] of ways[block])Object.assign(node(ways_,'button',t(name),()=>{if(by[block]===way)return;by[block]=way;at[block]=0;if(chosen?.block===block)chosen=null;renderBook()}),{type:'button',className:''}).setAttribute('aria-pressed',String(way===by[block]))
  ways_.setAttribute('aria-label',t('Cumuler'))
  at[block]=turn(block,at[block],list.length)
  const from=at[block]*size,shown=list.slice(from,from+size),first=from?[]:shown.splice(0,3)
  if(first.length){const top=node(box,'div','');top.className='podiums';first.forEach((x,i)=>line(top,x,block,i+1,true))}
  if(shown.length||lost){const head=node(box,'div','');head.className='rankHead';for(const [cls,name] of [['no',''],['who',t(heads[by[block]][0])],['detail',t(heads[by[block]][1])],['amount',t(heads[by[block]][2])],['value','ISK'],['pct',t('Part')]])node(head,'span',name).className=cls}
  shown.forEach((x,i)=>line(box,x,block,from+first.length+i+1))
  // Outside the ranking, but always in sight: its amount belongs to the total.
  if(lost)line(box,lost,block,0)
  if(!sales.length)node(box,'p',t(any?'Aucun résultat avec ces filtres':'Aucune vente enregistrée')).className='empty'
  const only=chosen?.block===other[block],tag=$(block+'Only');tag.hidden=!only;tag.replaceChildren()
  if(only){tag.append(t(block==='what'?'Acheté par':'Acheteurs de')+' ');node(tag,'b',chosen.name);const b=node(tag,'button','×',()=>{chosen=null;renderBook()});b.type='button';b.className='secondary';b.title=t('Tout afficher');b.setAttribute('aria-label',t('Tout afficher'))}
 }
 function show(sales,any){
  // The chosen line may have left with a filter or a new import.
  const key=(r,block)=>keyOf(r,by[block])[0]
  if(chosen&&!sales.some(r=>key(r,chosen.block)===chosen.key))chosen=null
  for(const block of ['who','what'])draw(block,chosen?.block===other[block]?sales.filter(r=>key(r,chosen.block)===chosen.key):sales,any)
 }
 document.addEventListener('DOMContentLoaded',()=>{
  for(const block of ['who','what'])for(const [id,step] of [['Prev',-1],['Next',1]])$(block+id).onclick=()=>{at[block]+=step;renderBook()}
 })
 return {show,groups,by,ways,chosen:()=>chosen,first(){at={who:0,what:0}},clear(){chosen=null;at={who:0,what:0};by.who='name';by.what='item';for(const block of ['who','what'])for(const id of ['Lines','Only'])$(block+id).replaceChildren()}}
})()
