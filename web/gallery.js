// Stock by ship and container, in pictures: the places, then one place, then one ship or container, then one item.
// The lines and their values come from shelves.js: this file only draws them, on a computer and on a phone.
// The pictures come straight from CCP's image server and are never copied here (img-src in vercel.json).
const gallery=(()=>{
 const server='https://images.evetech.net/types/',limits=new Map()
 let on=true,item=null
 try{on=localStorage.emaShelf!=='list'}catch{}
 const set=now=>{on=now;item=null;try{if(on)delete localStorage.emaShelf;else localStorage.emaShelf='list'}catch{}}
 const short=v=>v==null?'—':(Math.abs(v)<1e4?amount(v):analysis.tools.short(v))+' ISK',full=v=>v==null?'':exact(v)+' ISK'
 const sum=list=>{const priced=list.filter(x=>x.value!=null);return priced.length?priced.reduce((v,x)=>v+x.value,0):null}
 const best=list=>[...list].sort((a,b)=>(b.value??-1)-(a.value??-1)||textSort(a.name,b.name)),isBox=x=>x.kind==='box',isShip=x=>x.nature===1,isCrate=x=>!isShip(x)&&(isBox(x)||x.nature>1)
 const same=x=>x.type+(x.copy?'c':''),el=(box,cls,tag='div',text='')=>{const e=node(box,tag,text);e.className=cls;return e}
 const button=(box,cls,text,go,key)=>{const b=node(box,'button',text,go);b.type='button';b.className=cls;if(key)b.dataset.key=key;return b}
 // Picture of a type. scene: the ship in space. What CCP does not have gives way to its icon, then to a drawing.
 function picture(box,x,size,scene){
  const frame=el(box,'pic','span'),img=document.createElement('img'),tries=[...scene?['render']:[],...x.cat===9?[x.copy?'bpc':'bp']:x.cat===34?['relic']:[],'icon']
  img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer'
  const next=()=>{
   const way=tries.shift();frame.classList.toggle('scene',way==='render')
   if(way)img.src=server+x.type+'/'+way+'?size='+(way==='render'?size:64);else{img.remove();frame.classList.add('missing');frame.append(shelves.icon(x.nature||2))}
  }
  img.onerror=next;frame.append(img);next();return frame
 }
 // A tile opened by a click anywhere, with its copy button on top.
 function tile(box,cls,name,open,key){
  const e=el(box,'tile '+cls);button(e,'cover','',open,key).setAttribute('aria-label',name);return e
 }
 function title(box,x,name=x.name){const b=el(box,'name','b',name);if(x.type)b.append(copyButton(isBox(x)?x.label||x.item:x.item));return b}
 function price(box,v){const b=el(box,'worth','span',prices?short(v):'—');b.title=prices?full(v):'';return b}
 // An empty ship or container is a plain line of the stock, sometimes several units: it opens as an item.
 const enter=(x,o)=>()=>isBox(x)?o.go(x.key):o.open(x),on1=x=>!isBox(x)&&item===same(x)?' chosen':''
 const holds=x=>!isBox(x)?'× '+count(x.quantity):x.kids.length||!x.bare?shelves.things(x.kids.length):t('Modules montés masqués')
 function section(box,name,list,draw,key,cls,again){
  if(!list.length)return
  const part=el(box,'shelfPart');node(part,'h3',name+' · '+count(list.length));const grid=el(part,'tiles '+cls),shown=pages.show(node(part,'div',''),key,list,again)
  for(const x of shown)draw(grid,x)
 }
 function ship(box,x,o,found){
  const e=tile(box,'ship'+on1(x),x.name,enter(x,o),x.key);picture(e,x,512,true);el(e,'badge','span',holds(x))
  const text=el(e,'text');title(text,x);price(text,x.value);el(text,'about','small',(x.label?x.item+' · ':'')+x.person);if(found)el(text,'about','small',shelves.trail(x))
 }
 function crate(box,x,o,found){
  const e=tile(box,'crate'+on1(x),x.name,enter(x,o),x.key);picture(e,x,64)
  const text=el(e,'text');title(text,x);price(text,x.value);el(text,'about','small',[x.label&&x.item,holds(x),x.person].filter(Boolean).join(' · '));if(found)el(text,'about','small',shelves.trail(x));else shelves.tag(text,x)
  if(!x.kids.length)return
  const row=el(text,'minis');for(const k of best(x.kids).slice(0,5))picture(row,k,64).title=k.name
  if(x.kids.length>5)node(row,'small','+'+count(x.kids.length-5))
 }
 function thing(box,x,o,found){
  const e=tile(box,'thing'+(item===same(x)?' chosen':''),x.name,()=>o.open(x),x.key);picture(e,x,64);title(e,x)
  el(e,'about','small','× '+count(x.quantity)+(x.copy?' · '+t('Copie de plan'):''));price(e,x.value)
  if(found)el(e,'about','small',shelves.trail(x));if(found||x.up.kind==='place')el(e,'about','small',x.person)
 }
 function lists(box,kids,o,name,found){
  const loose=kids.filter(x=>!isShip(x)&&!isCrate(x))
  section(box,t('Vaisseaux'),best(kids.filter(isShip)),(g,x)=>ship(g,x,o,found),'ships','wide',o.again)
  section(box,t('Conteneurs'),best(kids.filter(isCrate)),(g,x)=>crate(g,x,o,found),'crates','flat',o.again)
  section(box,name,best(loose),(g,x)=>thing(g,x,o,found),'things','small',o.again)
 }
 // Every place, with its two ships worth the most, or its best items when it holds no ship.
 function places(box,list,o){
  const grid=el(box,'tiles places')
  for(const p of pages.show(node(box,'div',''),'boxes',best(list),o.again)){
   const e=tile(grid,'place',p.short,()=>o.go(p.key),p.key),view=el(e,'view'),ships=best(p.kids.filter(isShip)),boxes=p.kids.filter(isCrate).length,loose=p.kids.length-ships.length-boxes,seen=[...new Map(ships.map(x=>[x.type,x]).reverse()).values()].reverse()
   if(seen.length)for(const x of seen.slice(0,2))picture(view,x,512,true);else{view.classList.add('few');for(const x of best(p.kids).slice(0,4))picture(view,x,64)}
   const text=el(e,'text');el(text,'name','b',p.short);if(p.short!==p.name)el(text,'about','small',p.name);price(text,p.value)
   el(text,'about','small',[['Vaisseaux',ships.length],['Conteneurs',boxes],['Hangar',loose]].filter(x=>x[1]).map(([name,n])=>t(name)+' : '+count(n)).join(' · '))
  }
 }
 // One place, ship or container. o.full: the same one with its fitted modules, whatever the switch says.
 function hold(box,x,o){
  const top=el(box,'top '+(x.kind==='place'?'site':isShip(x)?'vessel':'case'))
  if(x.kind==='place'){
   const text=el(top,'text');el(text,'name','h3',x.short);if(x.short!==x.name)el(text,'about','small',x.name);price(top,x.value)
   if(canRename(x.id)){const line=el(text,'named');renameTools(line,x.id,x.name)}
   o.blocks(el(box,'stockBlocks natures'))
   lists(box,x.kids,o,t(x.kids.some(k=>k.nature)?'Hangar, hors conteneur':'Hangar'));return
  }
  picture(top,x,1024,isShip(x));const text=el(top,'text');shelves.tag(text,x);title(text,x);el(text,'about','small',[x.label&&x.item,x.person,x.account].filter(Boolean).join(' · '));price(text,x.value)
  const kids=o.full?.kids||x.kids,fitted=kids.filter(k=>k.fitted)
  if(isShip(x)){
   const facts=el(text,'facts');for(const [name,v] of [['Vaisseau',x.self?x.own:null],['Soute',sum(kids.filter(k=>!k.fitted))],['Modules montés',sum(fitted)]])if(v!=null){const f=node(facts,'span',t(name));node(f,'b',prices?short(v):'—').title=full(v)}
   if(fitted.length){const b=button(box,'switch',t('Modules montés'),()=>{shelves.show(!shelves.shown());o.again()},'fitted');b.setAttribute('role','switch');b.setAttribute('aria-checked',String(shelves.shown()))}
  }
  section(box,t('Modules montés'),best(x.kids.filter(k=>k.fitted)),(g,k)=>thing(g,k,o),'fitted','small',o.again)
  lists(box,x.kids.filter(k=>!k.fitted),o,t(isShip(x)?'Soute':'Objets'))
  if(!x.kids.length)el(box,'none','p',t(fitted.length?shelves.onlyFitted:'Ce rangement est vide.'))
 }
 // What a search found, with where each thing is.
 function results(box,boxes,items,o){lists(box,[...boxes,...items],o,t('Objets'),true)}
 // Everything known of an item: how many in all, and each place that holds some. every: all the lines of the chosen characters.
 const spots=(every,x)=>every.filter(y=>y.type&&same(y)===same(x)).sort((a,b)=>b.quantity-a.quantity)
 function facts(every,x){
  const list=spots(every,x),n=list.reduce((v,y)=>v+y.quantity,0),one=x.copy?null:prices?.[x.type]??null
  return [[t('Quantité'),count(n)],[t('Prix moyen de CCP'),one==null?'—':exact(one)+' ISK'],[t('Valeur totale'),one==null?'—':amount(one*n)+' ISK']]
 }
 function where(box,every,x,go){
  const draw=()=>{
   box.replaceChildren();node(box,'h3',t('Où se trouve cet objet'));const bar=document.createElement('div'),shown=pages.show(bar,'spots',spots(every,x),draw)
   for(const y of shown){const b=button(box,'whereat','',()=>go(y));node(b,'span',shelves.trail(y));node(b,'small','× '+count(y.quantity)+' · '+y.person)}
   box.append(bar)
  }
  pages.first('spots');draw()
 }
 // Ways through the stock on a computer: every place on the left, the ships and containers of the open one below it.
 function side(box,list,here,o){
  const nav=el(box,'ways','nav');nav.setAttribute('aria-label',t('Lieux'));const place=here&&o.path(here)[0]
  const way=(cls,name,v,go,now,key)=>{const b=button(nav,cls,'',go,key);if(now)b.setAttribute('aria-current','true');node(b,'span',name);if(v!==undefined)node(b,'small',prices?short(v):'—').title=full(v);return b}
  const cut=(all,key,draw)=>{const most=limits.get(key)||10;all.slice(0,most).forEach(draw);if(all.length>most)button(nav,'more',t('Afficher plus')+' ('+count(all.length-most)+')',()=>{limits.set(key,most+50);o.again()},'more/'+key)}
  way('spotWay',t('Tous les lieux'),sum(list),()=>o.go(null),!here,'way/')
  cut(best(list),'places',p=>{
   way('spotWay',p.short,p.value,()=>o.go(p.key),here?.key===p.key,'way/'+p.key);if(place?.key!==p.key)return
   cut(best(p.kids.filter(isBox)),p.key,x=>{const b=way('boxWay',x.name,undefined,()=>o.go(x.key),o.path(here)[1]?.key===x.key,'way/'+x.key);b.prepend(picture(b,x,64,isShip(x)))})
  })
 }
 // Always in sight: back to the view seen just before, then the way from every place to here. found: a search is on.
 function trailOf(box,here,o,found){
  if(!here&&!found&&!o.canBack())return
  const nav=el(box,'trail','nav');nav.setAttribute('aria-label',t('Emplacement'));if(phone.on())nav.style.setProperty('--top',$('phoneTop').offsetHeight+'px')
  if(o.canBack()||here||found)button(nav,'secondary goBack','‹ '+t('Retour'),o.back,'back')
  const steps=[[t('Tous les lieux'),null],...found?[[t('Rechercher'),'']]:here?o.path(here).map(x=>[x.short||x.name,x.key]):[]]
  steps.forEach(([name,key],n)=>{if(n===steps.length-1){node(nav,'span',name).setAttribute('aria-current','page');return}button(nav,'link',name,()=>o.go(key),'step/'+key);el(nav,'','i','›').setAttribute('aria-hidden','true')})
 }
 // The whole view on a computer. s: places, here, boxes and items found, every line.
 function show(box,s,o){
  const focus=box.contains(document.activeElement)?document.activeElement.dataset.key:null;box.replaceChildren()
  const open=x=>{o.look(same(x));item=same(x);pages.first('spots');o.again()},all={...o,open},main=document.createElement('div');side(box,s.places,s.here,all);main.className='main';box.append(main)
  trailOf(main,s.here,all,!!s.found)
  if(s.found)results(main,s.found[0],s.found[1],all);else if(s.here)hold(main,s.here,all);else places(main,s.places,all)
  if(s.none)el(main,'none','p',s.none)
  el(main,'credit','p',t('Images du jeu')+' : © CCP hf.')
  const x=item&&s.every.find(y=>y.type&&same(y)===item);if(!x)item=null
  if(x){
   const card=el(box,'peek');card.setAttribute('role','complementary');card.setAttribute('aria-label',x.item);const head=el(card,'upper');picture(head,x,64);const b=el(head,'name','b',x.item);b.append(copyButton(x.item))
   const shut=button(head,'secondary shut','×',o.shut);shut.setAttribute('aria-label',t('Fermer'))
   const dl=node(card,'dl','');for(const [k,v] of facts(s.every,x)){node(dl,'dt',k);node(dl,'dd',v)}
   where(el(card,'spots'),s.every,x,o.reach)
  }
  if(focus)[...box.querySelectorAll('[data-key]')].find(e=>e.dataset.key===focus)?.focus()
 }
 return {picture,on:()=>on,set,trail:trailOf,picked:()=>item,pick(x){item=x||null},show,places,hold,results,facts,where,close(){item=null},clear(){item=null;limits.clear()}}
})()
