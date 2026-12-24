// Ranking screen: best clients on the left, most sold items on the right. Both come from the player's own sales.
const ranking=(()=>{
 // One line can be chosen: the other block then shows only its sales.
 let by={who:'name',what:'item'},chosen=null,at={who:0,what:0}
 const ways={who:[['name','Par nom'],['corporation','Par corporation']],what:[['item','Objet'],['category','Catégorie'],['seller','Vendeur']]}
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
   if(x.key===unknown)x.detail=t('CCP ne donne plus le client de ces ventes')
   else if(way==='corporation')x.detail=t('Clients')+' : '+count(x.inside.size)
   else if(way==='category')x.detail=t('Objets')+' : '+count(x.inside.size)
   else if(way==='name'&&x.detail===x.name)x.detail=''
   x.amount=way==='item'?'× '+count(x.quantity):t('Ventes')+' : '+count(x.sales);x.part=total?x.value/total:0
  }
  const lost=list.get(unknown);list.delete(unknown)
  return {list:[...list.values()].sort((a,b)=>b.value-a.value||textSort(a.name,b.name)),lost,total}
 }
 function line(box,x,block,rank,most){
  const b=node(box,'button','',()=>{chosen=chosen?.block===block&&chosen.key===x.key?null:{block,key:x.key,name:x.name};at[other[block]]=0;renderBook();document.querySelector('#'+block+'Lines [data-key="'+x.key+'"]')?.focus()})
  b.type='button';b.className='rank'+(x.key===unknown?' lost':'');b.dataset.key=x.key;b.setAttribute('aria-pressed',String(chosen?.block===block&&chosen.key===x.key))
  node(b,'span',rank).className='no'
  const name=node(b,'span','');name.className='who';node(name,'b',x.name);node(name,'span',x.detail);name.title=[x.name,x.detail].filter(Boolean).join('\n')
  node(b,'span',x.amount).className='amount'
  const value=node(b,'span','');value.className='value';node(value,'b',amount(x.value)).title=exact(x.value)+' ISK';node(value,'span',finance.kit.percent(x.part))
  const bar=node(b,'i','');bar.className='bar';node(bar,'i','').style.width=100*x.value/most+'%'
 }
 function draw(block,sales,any){
  const {list,lost}=groups(sales,block),box=$(block+'Lines'),ways_=$(block+'By'),size=prefs.rows;box.replaceChildren();ways_.replaceChildren()
  for(const [way,name] of ways[block])Object.assign(node(ways_,'button',t(name),()=>{if(by[block]===way)return;by[block]=way;at[block]=0;if(chosen?.block===block)chosen=null;renderBook()}),{type:'button',className:''}).setAttribute('aria-pressed',String(way===by[block]))
  ways_.setAttribute('aria-label',t('Cumuler'))
  at[block]=turn(block,at[block],list.length)
  const most=Math.max(1e-9,list[0]?.value||0,lost?.value||0)
  list.slice(at[block]*size,(at[block]+1)*size).forEach((x,i)=>line(box,x,block,count(at[block]*size+i+1),most))
  // Outside the ranking, but always in sight: its amount belongs to the total.
  if(lost)line(box,lost,block,'',most)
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
