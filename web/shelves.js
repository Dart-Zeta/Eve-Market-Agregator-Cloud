// Stock by ship and container: station, then what holds the items, then the items. The contents come from nest() in lib/esi.js, read when the screen opens.
// Items on sale are not here: they are no longer in the hangars. Values: CCP's average price, as in Mes stocks.
const shelves=(()=>{
 const ship=6,some=10,opened=new Set(),limits=new Map()
 let sort={by:'value',way:-1}
 // One ship or container looked at alone: from a search on a computer, by going inside on a phone (where it can be a place).
 let inside=null
 async function load(){
  if(book.nests||book.nestsAsked)return
  const own=book;own.nestsAsked=true
  try{own.nests=(await api('nests')).nests}catch{own.nestsFailed=true;setTimeout(()=>{own.nestsAsked=own.nestsFailed=false;if(book===own&&screen==='containers')renderBook()},15000)}
  if(book===own&&screen==='containers')renderBook()
 }
 // Nature of what holds things: 1 ship, 2 transport container, 3 station container. 0: anything else. 4 is the hangar itself, in the filter only.
 // The three Audit Log containers that stay in a station share their group with those that travel.
 const natures=['','Vaisseau','Conteneur de transport','Conteneur de station','Hangar, hors conteneur'],fixed=new Set([17366,17367,17368]),carried=new Set([12,340,448,649])
 const natureOf=i=>i.cat===ship?1:fixed.has(i.id)?3:carried.has(i.group)?2:0
 // Block a thing belongs to: that of what stands in the station, so that each thing counts once and the four blocks add up to the total.
 const blockOf=x=>{while(x.up.kind!=='place')x=x.up;return x.nature||4}
 const inKind=x=>!picked.boxKind||picked.boxKind.has(blockOf(x))
 // Fitted modules are hidden at first. They always count in the value of their ship.
 let fittings=false,owned=false
 const show=on=>{fittings=on},own=on=>{owned=on},reset=()=>{fittings=owned=false}
 // Player structures only: a filter of the places, before all the others.
 const chosenPlaces=list=>owned?list.filter(x=>canRename(x.id)):list,anyOwned=list=>list.some(x=>canRename(x.id))
 const drawn=['','M8 1.5 10.5 8.5 14 13 8 11 2 13 5.5 8.5Z','M1.5 4h13v8h-13zM5 4v8M8 4v8M11 4v8','M2 14V6l6-4 6 4v8zM5.5 14V9h5v5']
 function icon(nature){
  const make=name=>document.createElementNS('http://www.w3.org/2000/svg',name),svg=make('svg'),line=make('path')
  svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');line.setAttribute('d',drawn[nature]);svg.append(line);return svg
 }
 function tag(el,x){
  if(!x.nature)return
  const s=node(el,'span','');s.className='nature n'+x.nature;s.append(icon(x.nature),t(natures[x.nature]))
 }
 // The four blocks, always there: a filter with the same clicks as the categories. all: everything held. found: the lines to add up, each one once.
 function blocks(box,all,found,again){
  const held=[1,2,3,4].filter(id=>all.some(p=>p.kids.some(x=>blockOf(x)===id))),now=picked.boxKind
  redraw(box,()=>{for(const id of [1,2,3,4]){
   const b=stockBlock(box,{cls:'k'+id,name:t(natures[id]),list:found.filter(x=>blockOf(x)===id),id,now:!!now,on:held.includes(id)&&(!now||now.has(id)),off:!held.includes(id),title:addKind,ready:!!prices,pick:id=>{picked.boxKind=pickBlock(id,now,held);firstPages();again()}})
   if(drawn[id])b.parentNode.firstChild.prepend(icon(id))
  }})
 }
 const addKind='Cliquez pour n’afficher que ce type de rangement, puis sur d’autres blocs pour les ajouter ou les retirer.'
 // Everything the chosen characters keep. A place or a box holds "kids", and each one knows what holds it (up).
 function tree(people){
  const types=assetTypes(),places=new Map()
  const placeOf=id=>{if(!places.has(id))places.set(id,{kind:'place',key:'p'+id,id,name:placeName(id),short:hubs.find(([x])=>x===id)?.[1]||placeName(id),kids:[]});return places.get(id)}
  const thing=(c,type,quantity,copy,fitted)=>{
   const i=types.get(type)||typeOf(type,typeLine(type)),p=people.get(c),price=copy?null:prices?.[type]??null
   return {type,nature:natureOf(i),name:i.name,item:i.name,cat:i.cat,category:i.category,copy:!!copy,fitted:!!fitted,person:p.name,account:p.account,quantity,own:price==null?null:price*quantity,kids:[]}
  }
  for(const [c,boxes,lines] of book.nests){
   if(!people.has(c))continue
   const mine=new Map(boxes.map(([id,type,,,fitted,label])=>{const x=thing(c,type,1,0,fitted);return [id,{...x,kind:'box',key:'b'+c+'/'+id,label,name:label||x.item}]}))
   const put=(x,home)=>{x.up=home;home.kids.push(x)}
   for(const [id,,up,place] of boxes)put(mine.get(id),mine.get(up)||placeOf(place))
   lines.forEach(([type,quantity,at,fitted,copy],n)=>put({...thing(c,type,quantity,copy,fitted),kind:'item',key:'i'+c+'/'+n},mine.get(at)||placeOf(at)))
  }
  return [...places.values()]
 }
 // What the filters keep. The value of a box is its own and that of its contents; null when nothing in it has a price.
 function keep(x,test){
  const kids=x.kids.map(k=>keep(k,test)).filter(Boolean),self=x.kind!=='place'&&test(x);if(!kids.length&&!self)return null
  const priced=[...kids.map(k=>k.value),self?x.own:null].filter(v=>v!=null),out={...x,kids,self,value:priced.length?priced.reduce((v,y)=>v+y,0):null}
  for(const k of kids)k.up=out
  return out
 }
 // What the list shows of the lines kept. Every ship and container shows, even empty: they are owned too. With a filter of categories (cats),
 // only those that visibly hold something asked for: one is never its own contents, unless its category is the only one asked for.
 // The value of a line is its own, that of the lines it shows and that of its hidden modules.
 function view(x,cats){
  const kids=x.kids.filter(k=>fittings||!k.fitted).map(k=>view(k,cats)).filter(Boolean)
  if(!kids.length&&(x.kind==='place'||cats&&!(x.self&&cats.size===1)&&(x.kind==='box'||x.nature&&x.up.kind==='place')))return null
  const priced=[...kids,...x.kids.filter(k=>k.fitted&&!fittings)].map(k=>k.value).concat(x.self?x.own:null).filter(v=>v!=null),out={...x,kids,bare:kids.length<x.kids.length&&!fittings&&x.kids.some(k=>k.fitted),value:priced.length?priced.reduce((v,y)=>v+y,0):null}
  for(const k of kids)k.up=out
  return out
 }
 const leftOut='Les rangements sans objet à montrer ne sont ni listés ni comptés : le total peut donc différer de « Mes stocks ».'
 const visible=(list,cats)=>list.map(x=>view(x,cats)).filter(Boolean)
 // Only the fitted modules out: for a search by name, or a ship or container looked at alone.
 function bare(x){
  if(fittings)return x
  const kids=x.kids.filter(k=>!k.fitted).map(bare).filter(Boolean);if(!kids.length&&x.kids.length&&!x.self)return null
  const out={...x,kids,bare:x.kids.some(k=>k.fitted)};for(const k of kids)k.up=out
  return out
 }
 const pruned=list=>list.map(bare).filter(Boolean)
 // Said when nothing shows although hidden modules would.
 const onlyFitted='Seulement des modules montés : activez « Modules montés » pour les voir.',hides=(list,test=()=>true)=>!fittings&&all(list).some(x=>x.fitted&&test(x))
 const order=list=>list.sort((a,b)=>{const x=a[sort.by],y=b[sort.by];return (x==null)-(y==null)||(x==null?0:sort.way*(typeof x==='string'?textSort(x,y):x-y))||textSort(a.name,b.name)})
 // Under a place: ships and containers, then what lies loose in the hangar. In a ship: fitted modules, then its holds.
 function under(x){
  const part=(id,name,kids)=>{const priced=kids.filter(k=>k.value!=null);return {kind:'part',key:x.key+'/'+id,name:t(name),kids,up:x,value:priced.length?priced.reduce((v,k)=>v+k.value,0):null}}
  if(x.kind==='place'){const boxes=x.kids.filter(k=>k.kind==='box'),loose=x.kids.filter(k=>k.kind!=='box');return boxes.length&&loose.length?[...order(boxes),part('h','Hangar, hors conteneur',loose)]:order(x.kids)}
  if(x.kind==='box'&&x.cat===ship){const fitted=x.kids.filter(k=>k.fitted),cargo=x.kids.filter(k=>!k.fitted);return [...fitted.length?[part('f','Modules montés',fitted)]:[],...cargo.length?[part('c','Soute',cargo)]:[]]}
  return order(x.kids)
 }
 const all=list=>list.flatMap(x=>[x,...all(x.kids)])
 // Where a thing is: Jita › Orca Transport › hold.
 const chain=b=>[...b.up.kind==='place'?[b.up.short]:chain(b.up),b.name]
 const path=({up,fitted})=>up.kind==='place'?[up.short,t('Hangar')]:[...chain(up),...up.cat===ship?[t(fitted?'Modules montés':'Soute')]:[]]
 const trail=x=>path(x).join(' › '),things=n=>count(n)+' '+t(n>1?'objets':'objet'),worth=x=>x.value==null?'—':amount(x.value)
 const typed=id=>plain($(id).value).split(/\s+/).filter(Boolean),fits=(text,words)=>{const x=plain(text);return words.every(w=>x.includes(w))}
 // A ship or container is found by the name the player gave it, or by its type.
 const boxFits=(x,words)=>x.kind==='box'&&fits((x.label||'')+' '+x.item,words)
 // The word looked for stands out in the name.
 function marked(el,name,words){
  const low=plain(name);if(!words.length||low.length!==name.length){el.append(name);return}
  const on=Array(name.length).fill(false);for(const w of words)for(let at=low.indexOf(w);at>=0;at=low.indexOf(w,at+1))on.fill(true,at,at+w.length)
  for(let n=0;n<name.length;){let m=n;while(m<name.length&&on[m]===on[n])m++;if(on[n])node(el,'mark',name.slice(n,m));else el.append(name.slice(n,m));n=m}
 }
 // Search by name in every line: the ships and containers found, then the items found.
 const search=(list,words)=>[list.filter(x=>boxFits(x,words)),list.filter(x=>x.kind==='item'&&fits(x.item,words))]
 // What is inside a container found is already in its value.
 const alone=([a,b])=>[...a,...b].filter(x=>{for(let up=x.up;up;up=up.up)if(a.includes(up))return false;return true})
 // From the place down to a thing.
 const down=x=>x.up?[...down(x.up),x]:[x]
 // Why there is nothing to show, or null.
 function waiting(){load();return book.nestsFailed?'Connexion impossible':!book.nests?'En cours…':!book.nests.length?book.rows.some(r=>r.mode==='stock')?'Cet écran se remplit au prochain import : EMA lit alors le contenu de vos vaisseaux et conteneurs.':'Aucun stock enregistré':null}
 const missing=people=>[...people.values()].filter(p=>p.stocked&&!book.nests.some(([c])=>c===p.id)).map(p=>p.name).join(', ')
 function render(people){
  loadPrices();const why=waiting(),note=$('boxNote');note.replaceChildren();$('boxBody').hidden=!!why
  if(why){finance.kit.say(note,[t(why)]);return}
  const whole=tree(people),places=chosenPlaces(whole),every=all(whole).filter(x=>x.kind!=='place'),cats=[...new Map(every.map(x=>[x.cat,{id:x.cat,name:x.category}])).values()].sort((a,b)=>textSort(a.name,b.name))
  choices('boxCategory',cats,cats);placeChoices('boxPlace',new Set(whole.map(x=>x.id)))
  assetNotes(people,'boxBasis','boxDate','boxWarning');const late=missing(people);if(late)finance.kit.say(note,[t('Contenu pas encore lu, au prochain import')+' : '+late])
  $('boxBasis').textContent=t(prices?'Valeur estimée au prix moyen de CCP, sans les objets en vente. La valeur d’un vaisseau ou d’un conteneur comprend son contenu.':asking?'En cours…':'Prix CCP indisponibles pour le moment.')
  const pictures=gallery.on();views(pictures);if(pictures)$('boxName').value=''
  const item=typed('boxFind'),box=typed('boxName'),ofCategory=x=>!picked.boxCategory||picked.boxCategory.has(x.cat)
  const list=places.filter(x=>!picked.boxPlace||picked.boxPlace.has(x.id)).map(x=>keep(x,ofCategory)).filter(Boolean),flat=item.length||box.length,sum=a=>a.reduce((v,x)=>v+(x.value||0),0)
  const chosen=list.map(x=>keep(x,x=>ofCategory(x)&&inKind(x))).filter(Boolean),lines=visible(chosen,picked.boxCategory);let rows,root=null,hidden=false,counted=visible(list,picked.boxCategory).flatMap(x=>x.kids)
  if(pictures&&flat){
   rows=search(all(pruned(chosen)),item);hidden=hides(chosen,x=>fits(x.item,item));counted=alone(search(all(pruned(list)),item))
  }else if(flat){
   const within=x=>!!x.up&&(boxFits(x.up,box)||within(x.up))
   // Both names typed: the items kept in the ships and containers found.
   rows=all(item.length?list:pruned(list)).filter(x=>x.kind!=='place'&&(item.length?fits(x.item,item)&&(!box.length||within(x)):boxFits(x,box))).map(x=>({...x,trail:trail(x),size:x.kids.length,value:item.length?x.own:x.value}));inside=null
   if(item.length&&!fittings){hidden=rows.some(x=>x.fitted&&inKind(x));rows=rows.filter(x=>!x.fitted)}
   // A container found inside another one found is not added twice.
   counted=item.length?rows:rows.filter(x=>{for(let up=x.up;up;up=up.up)if(boxFits(up,box))return false;return true});rows=rows.filter(inKind)
  }else{
   root=inside&&(all(lines).find(x=>x.key===inside)||all(pruned(chosen)).find(x=>x.key===inside));if(!root)inside=null
   hidden=hides(chosen);rows=root?[root]:lines
  }
  if(pictures){drawPictures({whole,places,chosen,lines,rows,flat,root,hidden,counted,every,people});return}
  const seen=counted.filter(inKind);blocks($('boxKinds'),places,counted,()=>renderBook());$('boxKinds').classList.add('natures')
  $('boxOwn').setAttribute('aria-checked',String(owned));$('boxOwn').disabled=!owned&&!anyOwned(whole);$('boxFitted').setAttribute('aria-checked',String(fittings))
  if(!fittings&&prices&&!item.length&&every.some(x=>x.fitted))$('boxBasis').textContent+=' '+t('Les modules montés sont masqués, mais comptés dans la valeur des vaisseaux.')
  if(!flat&&prices&&sum(lines)!==sum(chosen))$('boxBasis').textContent+=' '+t(leftOut)
  finance.kit.cards($('boxCards'),flat?[['Total des lignes trouvées',amount(sum(seen)),'','',sum(seen)],item.length?['Quantité',count(rows.reduce((v,x)=>v+x.quantity,0)),'']:['Rangements trouvés',count(rows.length),''],['Lieux',count(new Set(rows.map(x=>x.trail.split(' › ')[0])).size),'']]
   :[['Valeur du stock rangé',amount(sum(lines)),'','',sum(lines),'shelf'],['Lieux',count(lines.length),'']])
  const wrap=$('boxRows'),focus=wrap.contains(document.activeElement)?document.activeElement.dataset.key:null;wrap.replaceChildren()
  const again=()=>render(chosenPeople()),back=$('boxBack');back.hidden=!root;back.textContent='‹ '+t('Tous les lieux')
  $('boxOpen').hidden=$('boxClose').hidden=!!flat
  const columns=!flat?[['name','Nom'],['category','Catégorie'],['person','Personnage'],['quantity','Quantité'],['value','Valeur']]:item.length?[['name','Nom'],['person','Personnage'],['trail','Emplacement'],['quantity','Quantité'],['value','Valeur']]:[['name','Rangement'],['person','Personnage'],['trail','Emplacement'],['size','Objets'],['value','Valeur']]
  if(!columns.some(([k])=>k===sort.by))sort={by:'value',way:-1}
  const shown=order(rows).length?pages.show($('boxPages'),'boxes',rows,again):pages.show($('boxPages'),'boxes',[],again)
  $('boxOpen').onclick=()=>{for(const x of shown)unfold(x);again()};$('boxClose').onclick=()=>{opened.clear();limits.clear();if(root)unfold(root,true);again()}
  if(!rows.length){node(wrap,'p',t(hidden?onlyFitted:every.length?'Aucun résultat avec ces filtres':'Aucun stock enregistré')).className='none';return}
  const table=node(wrap,'table',''),head=node(node(table,'thead',''),'tr',''),body=node(table,'tbody','');table.className='shelf'+(flat?' found':'')
  for(const [k,name] of columns){
   const th=node(head,'th',''),on=sort.by===k,number=['quantity','size','value'].includes(k);th.scope='col';if(number)th.className='num';if(on)th.setAttribute('aria-sort',sort.way===1?'ascending':'descending')
   const b=node(th,'button',t(name)+(k==='value'?' · ISK':'')+(on?sort.way===1?' ↑':' ↓':''),()=>{sort={by:k,way:on?-sort.way:number?-1:1};pages.first('boxes');again()});b.type='button';b.className='';b.dataset.key='sort/'+k
  }
  const cell=(tr,text,label,cls='')=>{const td=node(tr,'td',text);td.className=cls;td.dataset.label=t(label);return td}
  const who=(tr,x)=>{const td=cell(tr,x?.person||'','Personnage');if(x)node(td,'span',x.account)}
  const dot=(el,x)=>{node(el,'i','').className='dot c'+x.cat}
  if(flat)for(const x of shown){
   const tr=node(body,'tr',''),first=node(tr,'th','');first.scope='row';dot(first,x)
   if(item.length){marked(node(first,'b',''),x.name,x.kind==='box'&&x.label?[]:item);if(x.kind==='box'&&x.label)marked(node(first,'small',''),x.item,item);first.append(copyButton(x.item))}
   else{const b=node(first,'button','',()=>{$('boxName').value='';enter(x.key);again()});b.type='button';b.className='link';b.title=t('Voir le contenu');marked(b,x.name,box);if(x.label)marked(node(first,'small',''),x.item,box);first.append(copyButton(x.label||x.item))}
   tag(first,x);if(x.copy)node(first,'span',t('Copie de plan'))
   who(tr,x);cell(tr,x.trail,'Emplacement');cell(tr,count(item.length?x.quantity:x.size),item.length?'Quantité':'Objets','num');cell(tr,worth(x),'Valeur','num').title=x.value==null?'':exact(x.value)+' ISK'
  }else{
   const line=(x,depth,by)=>{
    const tr=node(body,'tr',''),first=node(tr,'th',''),name=node(first,'div','');first.scope='row';tr.className=x.kind;name.className='in';name.style.setProperty('--depth',depth)
    const holds=x.kids.length>0,on=opened.has(x.key)
    if(holds){const b=node(name,'button','',()=>{if(!opened.delete(x.key))opened.add(x.key);again()});b.type='button';b.className='fold';b.dataset.key=x.key;b.setAttribute('aria-expanded',String(on));if(x.cat!=null)dot(b,x);node(b,'b',x.name)}
    else{if(x.cat!=null)dot(name,x);node(name,'b',x.name)}
    if(x.kind==='box'&&x.label)node(name,'small',x.item)
    if(x.type)name.append(copyButton(x.kind==='box'?x.label||x.item:x.item))
    tag(name,x)
    if(holds)node(name,'small','· '+things(x.kids.length))
    if(x.bare)node(name,'small','· '+t('Modules montés masqués'))
    if(x.kind==='place'&&canRename(x.id))renameTools(name,x.id,x.name)
    if(x.copy)node(name,'small',t('Copie de plan'))
    cell(tr,x.category||'','Catégorie')
    // The character is written once: what is inside a ship belongs to the same one.
    who(tr,x.person&&x.person+x.account!==by?x:null)
    cell(tr,x.kind==='item'?count(x.quantity):'','Quantité','num');cell(tr,worth(x),'Valeur','num').title=x.value==null?'':exact(x.value)+' ISK'
    if(!on)return
    const kids=under(x),most=limits.get(x.key)||some,mine=x.person?x.person+x.account:by
    for(const k of kids.slice(0,most))line(k,depth+1,mine)
    if(kids.length>most){const tr=node(body,'tr',''),td=node(tr,'td','');tr.className='rest';td.colSpan=5;const b=node(td,'button',t('Afficher plus')+' ('+count(kids.length-most)+')',()=>{limits.set(x.key,most+50);again()});b.type='button';b.className='secondary';b.style.setProperty('--depth',depth+1);b.dataset.key=x.key+'/more'}
   }
   for(const x of shown)line(x,0,'')
   if(root&&!root.kids.length&&hides(chosen,x=>x.up.key===root.key))node(wrap,'p',t(onlyFitted)).className='none'
  }
  if(focus)[...wrap.querySelectorAll('[data-key]')].find(e=>e.dataset.key===focus)?.focus()
 }
 // List or pictures: what each one needs around it.
 function views(pictures){
  $('boxGallery').hidden=!pictures;for(const id of ['boxRows','boxNameField','boxOpen','boxClose'])$(id).hidden=pictures
  if(pictures){$('boxPages').hidden=$('boxBack').hidden=true;$('boxRows').replaceChildren()}else{$('boxGallery').replaceChildren();for(const id of ['boxCards','boxKinds','boxKindsName'])$(id).hidden=false}
  $('boxFindName').textContent=t(pictures?'Objet, vaisseau ou conteneur':'Nom de l’objet')
  for(const [id,on] of [['boxList',!pictures],['boxPictures',pictures]])$(id).setAttribute('aria-pressed',String(on))
 }
 // The same lines and the same values as the list, drawn by gallery.js.
 function drawPictures({whole,places,chosen,lines,rows,flat,root,hidden,counted,every,people}){
  const again=()=>renderBook(),sum=a=>a.reduce((v,x)=>v+(x.value||0),0),top=!flat&&!root,box=$('boxGallery')
  $('boxOwn').setAttribute('aria-checked',String(owned));$('boxOwn').disabled=!owned&&!anyOwned(whole);$('boxFitted').setAttribute('aria-checked',String(fittings))
  if(!fittings&&prices&&every.some(x=>x.fitted))$('boxBasis').textContent+=' '+t('Les modules montés sont masqués, mais comptés dans la valeur des vaisseaux.')
  if(top&&prices&&sum(lines)!==sum(chosen))$('boxBasis').textContent+=' '+t(leftOut)
  // Inside a place, the blocks are those of the place, drawn with it.
  for(const id of ['boxCards','boxKinds','boxKindsName'])$(id).hidden=!top&&!flat
  if(top||flat){blocks($('boxKinds'),places,counted,again);$('boxKinds').classList.add('natures')}else $('boxKinds').replaceChildren()
  const found=flat?alone(rows):[];finance.kit.cards($('boxCards'),flat?[['Total des lignes trouvées',amount(sum(found)),'','',sum(found)],['Rangements trouvés',count(rows[0].length),''],['Objets trouvés',count(rows[1].length),'']]:[['Valeur du stock rangé',amount(sum(lines)),'','',sum(lines),'shelf'],['Lieux',count(lines.length),'']])
  gallery.show(box,{places:lines,here:root,found:flat?rows:null,every,none:(flat?rows[0].length+rows[1].length:root||lines.length)?'':t(hidden?onlyFitted:every.length?'Aucun résultat avec ces filtres':'Aucun stock enregistré')},{again,path:down,
   full:root&&all(chosen).find(x=>x.key===root.key),go(key){step(key);gallery.close();visitThing(key);again();toTop()},reach(x){step(x.up.key,{item:gallery.picked()});reach(x,chosen);again();toTop()},...ways,
   blocks:row=>{const all=places.filter(x=>x.key===root.key);blocks(row,all,counted.filter(x=>x.up.key===root.key),again)}})
 }
 // Pictures: each view opened is a step of the browser's history, so its back button, the gesture of a phone and « Retour » all lead to the view seen before.
 // A step holds what was open (key), the words searched (find), the item looked at, the height of the page (y) and its rank (n). over: opened only to look at an item.
 const field=()=>$(phone.on()?'phoneFind':'boxFind'),now=()=>history.state?.shelf||{n:0}
 function mark(){history.replaceState({shelf:{...now(),key:inside,find:field().value,item:gallery.picked(),y:scrollY}},'')}
 function step(key,{find='',item=null,over=false}={}){
  key||=null;if(!over&&key===inside&&!field().value)return
  mark();history.pushState({shelf:{key,find,item,over,n:now().n+1}},'')
 }
 // Shows the view of a step again.
 function recall(){
  const s=history.state?.shelf;if(!s||!gallery.on())return false
  inside=s.key||null;field().value=s.find||'';gallery.pick(s.item);pages.first();return true
 }
 const ways={
  canBack:()=>now().n>0,
  back(){
   const typed=field().value
   if(typed&&typed!==now().find||!now().n&&typed)field().value=''
   else if(now().n){history.back();return}
   else inside=down(all(tree(chosenPeople())).find(x=>x.key===inside)||{}).at(-2)?.key||null
   pages.first();renderBook();toTop()
  },
  look(item){if(gallery.picked())return;step(inside,{find:field().value,item,over:true})},
  shut(){if(now().over)history.back();else{gallery.close();mark();renderBook()}}
 }
 addEventListener('popstate',()=>{if(screen!=='containers'||location.hash!=='#containers'||!book||!recall())return;if($('phoneSheet').open)$('phoneSheet').close();renderBook();scrollTo(0,now().y||0)})
 function toTop(){if($('boxGallery').getBoundingClientRect().top<0)$('boxGallery').scrollIntoView()}
 // Goes inside a place, a ship or a container, or back to every place without a key.
 function visitThing(key){$('boxFind').value='';inside=key||null;for(const k of ['ships','crates','things','fitted'])pages.first(k)}
 // Goes where a thing is kept, even when a filter hides it.
 function reach(x,list){
  if(!all(list).some(y=>y.key===x.key)){picked.boxCategory=picked.boxKind=picked.boxPlace=null;owned=false}
  if(x.fitted)fittings=true
  visitThing(x.up.key)
 }
 function unfold(x,once){if(!x.kids.length)return;opened.add(x.key);for(const k of under(x))if(!once||k.kind==='part')unfold(k,once)}
 // A ship or container alone on the screen, already open with its parts.
 function enter(key){inside=key;for(const k of ['','/f','/c'])opened.add(key+k)}
 document.addEventListener('DOMContentLoaded',()=>{$('boxBack').onclick=()=>{inside=null;render(chosenPeople())};for(const [id,on] of [['boxList',false],['boxPictures',true]])$(id).onclick=()=>{gallery.set(on);if(!on&&inside)enter(inside);pages.first();renderBook()};$('boxOwn').onclick=()=>{own(!owned);firstPages();renderBook()};$('boxFitted').onclick=()=>{show(!fittings);firstPages();renderBook()}})
 return {icon,search,alone,reach,step,recall,ways,down,render,inKind,blocks,hides,onlyFitted,show,shown:()=>fittings,own,owned:()=>owned,anyOwned,chosenPlaces,changed:()=>fittings||owned,reset,pruned,tag,natureName:x=>x.nature?t(natures[x.nature]):'',tree,keep,under,all,trail,waiting,missing,things,fits,boxFits,sorted:order,at:()=>inside,go(key){inside=key},clear(){gallery.clear();$('boxGallery').replaceChildren();inside=null;reset();opened.clear();limits.clear();sort={by:'value',way:-1};for(const id of ['boxCards','boxKinds','boxNote','boxRows','boxPages','boxBasis','boxDate','boxWarning'])$(id).replaceChildren()}}
})()
