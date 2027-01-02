// Star map of the Stock menu. Positions and stargates come from CCP's static data (catalogue/map.json), everything is drawn here.
// Loaded before app.js: its helpers (t, count, amount, node, book...) are used when the map is shown, not before.
const stockMap=(()=>{
 const el=id=>document.getElementById(id),canvas=el('mapCanvas'),pen=canvas.getContext('2d'),frame=canvas.parentElement
 const still=matchMedia('(prefers-reduced-motion:reduce)').matches,font='"Segoe UI",Arial,sans-serif'
 let map=null,loading=false,retryAt=0,haze=null,byColour=[],zones=[],byId=new Map()
 // one: name of the only item shown. Its quantity then counts more than its value. framed: the item the view was fitted to.
 let places=[],lost=[],open=null,shown=[],one=null,filtered=false,framed=null
 // aimed: place to open when the map is ready. fitted: the view shows every place of the character, not the whole map.
 let aimed=null,fitted=false,station=null
 // threads: the few items found by their name, each with its number, colour, card and quantity by place. solo: the only one kept, after a click on its card. lit: the one under the pointer.
 // traced: the item chosen in the list of a place. The list stays as it is.
 let traced=null,threads=[],solo=null,lit=null,last=null,hint='',born=0,turning=0
 const web=el('mapThreads'),brush=web.getContext('2d'),// Four can be told apart by everybody. No eight can: from two items on, a number goes with the colour.
  colours=['47,168,216','201,133,0','213,81,129','143,111,224','58,167,109','224,102,47','184,176,58','127,147,168']
 let width=0,height=0,scale=1,x=0,y=0,fit=1,asked=0,flight=0
 // Security colours, from null to high.
 const stops=[[-1,[176,48,72]],[0,[214,88,56]],[.4,[226,180,76]],[.6,[88,199,143]],[1,[74,163,232]]]
 function mix(s){
  let i=0;while(i<3&&s>stops[i+1][0])i++
  const [a,p]=stops[i],[b,q]=stops[i+1],k=Math.min(1,Math.max(0,(s-a)/(b-a)))
  return p.map((v,j)=>Math.round(v+(q[j]-v)*k))
 }
 const colour=(s,alpha=1)=>`rgba(${mix(s)},${alpha})`
 const security=s=>s.toLocaleString(localeOf(lang),{minimumFractionDigits:1,maximumFractionDigits:1})
 // Chrome has no Icelandic formats: short values are written here.
 const units=[[1e12,'bn.'],[1e9,'ma.'],[1e6,'m.'],[1e3,'þ.']],icelandic=v=>{const [size,unit]=units.find(([u])=>v>=u)||[1,''];return (v/size).toLocaleString(localeOf(lang),{maximumFractionDigits:1})+(unit&&' '+unit)}
 const short=v=>lang==='is'?icelandic(v):new Intl.NumberFormat(localeOf(lang),{notation:'compact',maximumFractionDigits:1}).format(v)
 async function load(){
  if(map||loading||Date.now()<retryAt)return
  loading=true
  try{
   const r=await fetch('/catalogue/map.json');if(!r.ok)throw Error()
   const d=await r.json()
   d.systems=d.systems.map(([id,name,x,y,sec,region])=>({id,name,x,y,sec,region:d.regions[region],zone:region}))
   prepare(d);map=d
  }catch{retryAt=Date.now()+15000}
  loading=false;renderBook()
 }
 function prepare(d){
  byId=new Map(d.systems.map(s=>[s.id,s]));for(const s of d.systems)s.next=[];for(const [a,b] of d.gates){d.systems[a].next.push(d.systems[b]);d.systems[b].next.push(d.systems[a])}
  d.span=Math.max(...d.systems.map(s=>s.y))
  const groups=new Map(),sums=d.regions.map(name=>({name,x:0,y:0,n:0}))
  for(const s of d.systems){
   const c=colour(s.sec,.9);if(!groups.has(c))groups.set(c,[]);groups.get(c).push(s)
   const z=sums[s.zone];z.x+=s.x;z.y+=s.y;z.n++
  }
  byColour=[...groups];zones=sums.map(z=>({name:z.name,x:z.x/z.n,y:z.y/z.n,n:z.n})).sort((a,b)=>b.n-a.n)
  // Soft light around the systems: summed as decimals, so that it stays smooth.
  const w=220,h=Math.round(d.span/50)+20,sum=new Float32Array(w*h*4)
  for(const s of d.systems){
   const a=s.x/50+10,b=s.y/50+10,c=mix(s.sec)
   for(let v=Math.max(0,Math.floor(b-14));v<Math.min(h,b+15);v++)for(let u=Math.max(0,Math.floor(a-14));u<Math.min(w,a+15);u++){
    const f=Math.exp(-((u-a)**2+(v-b)**2)/40),n=(v*w+u)*4
    for(let k=0;k<3;k++)sum[n+k]+=c[k]*f
    sum[n+3]+=f
   }
  }
  haze=document.createElement('canvas');haze.width=w;haze.height=h
  const ink=haze.getContext('2d'),image=ink.createImageData(w,h)
  for(let n=0;n<sum.length;n+=4)if(sum[n+3]>.01){
   for(let k=0;k<3;k++)image.data[n+k]=sum[n+k]/sum[n+3]
   image.data[n+3]=95*(1-Math.exp(-sum[n+3]/14))
  }
  ink.putImageData(image,0,0)
 }
 // Jumps by stargate with the game's safer preference (default penalty 50), as CCP counts them: [jumps, systems below 0.5 on the way].
 // Entering a safe system costs 0.9, a low security one e^7.5, a null security one twice that.
 const penalty=Math.exp(7.5),routes=new Map()
 function route(from,to){
  if(!routes.has(from)){
   const cost=s=>s.sec>=.5?.9:s.sec>0?penalty:2*penalty,best=new Map([[byId.get(from),[0,0,0]]]),done=new Set(),wait=new Set(best.keys())
   while(wait.size){
    let now=null;for(const s of wait)if(!now||best.get(s)[0]<best.get(now)[0])now=s
    wait.delete(now);done.add(now);const [paid,jumps,low]=best.get(now)
    for(const s of now.next)if(!done.has(s)&&paid+cost(s)<(best.get(s)?.[0]??Infinity)-1e-9){best.set(s,[paid+cost(s),jumps+1,low+(s.sec<.5)]);wait.add(s)}
   }
   routes.set(from,best)
  }
  return routes.get(from).get(to).slice(1)
 }
 // Name of a place above its items. A player structure can be renamed.
 function heading(box,id,name,shown){
  if(!canRename(id)){if(shown)node(box,'p',name);return}
  const line=node(box,'div','');line.className='named';if(shown)node(line,'p',name)
  renameTools(line,id,name)
 }
 // rows: stock lines of the chosen characters, as in the list.
 // few: the items found by a free search. They get their picture beside the map and lines to every place that holds them.
 function show(rows,item=null,some=false,few=null,note=''){
  last=[rows,item,some,few,note]
  const wide=frame.clientWidth>=700,own=traced!=null&&rows.find(r=>r.type===traced)
  if(few&&!wide)few=null
  if(!few?.some(i=>i.id===solo))solo=null
  if(!own||solo!=null||few&&(few.length===1||!few.some(i=>i.id===traced)))traced=null
  if(traced!=null&&!few&&wide)few=[{id:traced,name:own.item,cat:own.cat}]
  const kept=traced!=null?null:few?.length===1?few[0].id:solo
  if(kept!=null){rows=rows.filter(r=>r.type===kept);item=few.find(i=>i.id===kept).name}
  const aim=few?few.map(i=>i.id).join()+'/'+solo+'/'+traced:item;hint=note
  load()
  if(!map){el('mapSide').replaceChildren();node(el('mapSide'),'p',t(loading?'Chargement de la carte…':'La carte n’a pas pu être chargée. Rechargez la page.'));return}
  one=item;filtered=some;if(aim!==framed&&!keeping)open=null
  const found=new Map()
  for(const r of rows){
   const system=map.systems[map.stations[r.location]]||byId.get(r.location)||byId.get(book.areas?.get(r.location)?.[1]),key=system?'s'+system.id:'l'+r.location
   if(!found.has(key))found.set(key,{key,system,name:system?.name||r.place,value:0,quantity:0,rows:[]})
   const p=found.get(key);p.value+=r.value||0;p.quantity+=r.quantity;p.rows.push(r)
  }
  const all=[...found.values()].sort((a,b)=>weight(b)-weight(a)||textSort(a.name,b.name))
  places=all.filter(p=>p.system);lost=all.filter(p=>!p.system)
  if(!found.has(open))open=null
  station=aimed?aimed.place:station
  if(aimed)open=[...found.values()].find(p=>p.rows.some(r=>r.location===aimed.place))?.key||null
  const spot=aimed&&places.find(p=>p.key===open)
  gather(few,last[0]);side();size();if(aim!==framed||aimed){framed=aim;born=performance.now();aimed=null;if(spot)approach(spot);else surround()}else ask()
 }
 // The item chosen in the list of a place, or none when it is chosen again.
 let keeping=false
 function trace(type,line){
  const box=el('mapSide'),top=box.scrollTop;solo=null;traced=traced===type?null:type;keeping=true;show(...last);keeping=false
  box.scrollTop=top;box.querySelector(`.cover[data-line="${line}"]`)?.focus({preventScroll:true})
 }
 const only=()=>solo??traced
 const weight=p=>one?p.quantity:p.value,said=p=>one?t('Quantité')+' : '+count(p.quantity):money(p.value)+' ISK'
 // One system, close.
 const approach=p=>fly(p.system.x,p.system.y,fit*7)
 // The places found fill the view, with room for their names. Places close together may be seen from closer than one alone.
 function surround(){
  const held=traced==null?places:places.filter(p=>threads.find(i=>i.type===traced)?.spots.has(p.system))
  if(!one&&!fitted&&!threads.length||!held.length){home();return}
  const xs=held.map(p=>p.system.x),ys=held.map(p=>p.system.y),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys)
  // The pictures of the items keep their room on each side.
  const room=threads.length>4?218:196,left=threads.some(i=>i.side<0)?room:0,right=threads.some(i=>i.side>0)?room:0
  const near=Math.max(threads.length?fit*.6:fit,Math.min(fit*(held.length>1?20:7),(width-left-right-(threads.length?64:width<560?90:160))/(b-a||1),(height-(width<560?80:100))/(d-c||1)))
  fly((a+b)/2-(left-right)/2/near,(c+d)/2,near)
 }
 // Cards of the items found: those kept furthest west on the left, so that the lines cross as little as possible.
 function gather(few,rows){
  const boxes=[el('mapLeft'),el('mapRight')],before=document.activeElement?.closest?.('.mapThing')?.dataset.type;for(const b of boxes)b.replaceChildren()
  frame.classList.toggle('threaded',!!few);frame.classList.toggle('dense',few?.length>4);frame.classList.toggle('packed',few?.length>8);lit=null
  if(!few){threads=[];weave();return}
  const where=r=>map.systems[map.stations[r.location]]||byId.get(r.location)||byId.get(book.areas?.get(r.location)?.[1])
  threads=few.map(i=>{
   const own=rows.filter(r=>r.type===i.id),spots=new Map(),priced=own.filter(r=>r.value!=null);let away=0
   for(const r of own){const s=where(r);if(s)spots.set(s,(spots.get(s)||0)+r.quantity);else away+=r.quantity}
   const mean=k=>spots.size?[...spots.keys()].reduce((v,s)=>v+s[k],0)/spots.size:0
   return {type:i.id,cat:i.cat,name:i.name,spots,away,at:mean('x'),down:mean('y'),quantity:own.reduce((v,r)=>v+r.quantity,0),value:priced.length?priced.reduce((v,r)=>v+r.value,0):null}
  })
  const row=[...threads].sort((a,b)=>a.at-b.at),half=Math.ceil(row.length/2);row.forEach((i,n)=>{i.side=n<half?-1:1})
  // Numbered as they are read: the left column from top to bottom, then the right one.
  threads.sort((a,b)=>a.side-b.side||a.down-b.down).forEach((i,n)=>{i.no=n+1;i.ink=colours[n%colours.length]})
  for(const i of threads){
   const card=node(boxes[i.side<0?0:1],'div',''),b=node(card,'button','',()=>{const now=only();traced=null;solo=now===i.type?null:i.type;pages.first('mapPlaces');show(...last)});card.className='mapThing'+(only()!=null&&only()!==i.type?' faded':'');card.dataset.type=i.type;card.style.setProperty('--ink','rgb('+i.ink+')')
   b.type='button';b.className='cover';b.disabled=threads.length===1&&traced==null;b.setAttribute('aria-label',i.name);b.setAttribute('aria-pressed',String(only()===i.type));b.title=b.disabled?'':t(only()===i.type?'Tous les objets':'Ne garder que cet objet')
   gallery.picture(card,{type:i.type,cat:i.cat,nature:i.cat===6?1:0},256,i.cat===6&&threads.length<5);if(threads.length>1)node(card,'i',i.no).className='mapNo';node(card,'b',i.name).append(copyButton(i.name))
   node(card,'span','× '+count(i.quantity)+(prices&&i.value!=null?' · '+short(i.value)+' ISK':''));node(card,'span',t('Lieux')+' : '+count(i.spots.size));if(i.away)node(card,'span',t('Non situés sur la carte')+' : × '+count(i.away))
   card.onpointerenter=()=>{lit=i.type;weave()};card.onpointerleave=()=>{lit=null;weave()};b.onfocus=()=>{lit=i.type;weave()};b.onblur=()=>{lit=null;weave()}
   i.card=card
  }
  // Only once every card is there: the focus draws the lines again.
  if(before)frame.querySelector(`.mapThing[data-type="${before}"] .cover`)?.focus()
  if(!turning&&!still)turning=requestAnimationFrame(turn)
 }
 // The light runs along the lines while the map is in view. Only the lines are drawn again, under the stars and the names.
 function turn(){turning=0;if(!threads.length||!frame.clientWidth)return;weave();turning=requestAnimationFrame(turn)}
 function weave(){
  brush.clearRect(0,0,width,height);if(!threads.length||!width||!map)return
  const now=performance.now(),base=frame.getBoundingClientRect(),many=threads.reduce((v,i)=>v+i.spots.size,0)
  threads.forEach((i,n)=>{
   if(only()!=null&&only()!==i.type)return
   const r=i.card.getBoundingClientRect(),ax=(i.side<0?r.right:r.left)-base.left,ay=r.top+r.height/2-base.top,faint=lit!=null&&lit!==i.type
   ;[...i.spots.keys()].forEach((s,k)=>{
    const bx=s.x*scale+x,by=s.y*scale+y,d=Math.max(70,Math.abs(bx-ax))*.45,p=[[ax,ay],[ax-i.side*d,ay],[bx+i.side*d*.7,by+(n-(threads.length-1)/2)*(threads.length>4?8:14)],[bx,by]]
    let u=still?1:Math.min(1,Math.max(0,(now-born-250-n*140-Math.min(k,20)*35)/800));u=1-(1-u)**3;if(!u)return
    const mid=(a,b,v)=>[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v],along=v=>{const a=mid(p[0],p[1],v),b=mid(p[1],p[2],v),c=mid(p[2],p[3],v),e=mid(a,b,v),f=mid(b,c,v);return [a,e,mid(e,f,v)]}
    const [c1,c2,end]=along(u),force=faint?.12:many>60?.55:.9
    brush.lineCap='round';brush.beginPath();brush.moveTo(ax,ay);brush.bezierCurveTo(...c1,...c2,...end)
    brush.strokeStyle=`rgba(${i.ink},${force*.18})`;brush.lineWidth=many>60?4:7;brush.stroke();brush.strokeStyle=`rgba(${i.ink},${force})`;brush.lineWidth=lit===i.type?2.8:many>60?1.1:1.9;brush.stroke()
    if(u===1){brush.fillStyle=`rgba(${i.ink},${force})`;brush.beginPath();brush.arc(bx,by,4.5,0,7);brush.fill()}
    if(u===1&&!still&&!faint&&many<=60){const g=along((now/3200+k*.37+n*.21)%1)[2];brush.fillStyle=`rgba(${i.ink},.35)`;brush.beginPath();brush.arc(...g,5,0,7);brush.fill();brush.fillStyle='rgba(255,255,255,.95)';brush.beginPath();brush.arc(...g,1.8,0,7);brush.fill()}
   })
  })
 }
 const money=v=>prices?amount(v):'—'
 function side(){
  const box=el('mapSide'),p=[...places,...lost].find(p=>p.key===open);box.replaceChildren()
  if(p){
   node(box,'button','← '+t('Tous les lieux'),()=>{open=null;if(traced!=null){traced=null;show(...last);return}side();if(fitted||threads.length)surround();else home()}).id='mapBack'
   const title=node(box,'h3',p.name+' ')
   if(p.system)node(title,'b',security(p.system.sec)).style.color=colour(p.system.sec)
   node(box,'p',p.system?p.system.region:t('Position non fournie par CCP ou hors de la carte.'))
   if(p.system){
    const list=node(box,'dl','');list.className='jumps';list.title=t('Portails seulement, trajet « plus sûr » du jeu avec ses réglages d’origine. Ponts de saut, trous de ver et systèmes à éviter ne sont pas comptés.')
    node(list,'dt',t('Sauts depuis (trajet le plus sûr)'))
    for(const from of [30002187,30000142]){
     const [jumps,low]=route(from,p.system),line=node(list,'dd',byId.get(from).name+' ');node(line,'b',count(jumps))
     if(low)node(line,'span',t('dont sous 0,5 de sécurité')+' : '+count(low))
    }
   }else for(const place of new Set(p.rows.map(r=>r.location)))node(box,'p',placeTitle(place)).className='code'
   if(one)node(box,'p',t('Quantité')+' : '+count(p.quantity)).className='much'
   node(box,'strong',money(p.value)+' ISK')
   const spots=p.rows.reduce((m,r)=>m.set(r.location,[...(m.get(r.location)||[]),r]),new Map())
   // One list for the whole system, under the name of each station. The station asked for comes first.
   const lines=[...spots].sort((a,b)=>b[1].some(r=>r.location===station)-a[1].some(r=>r.location===station)).flatMap(([place,rows])=>rows.sort((a,b)=>(b.value??-1)-(a.value??-1)||textSort(a.item,b.item)).map(r=>[place,r])),turn=document.createElement('div');let place=null,list
    for(const [n,[at,r]] of pages.show(turn,'mapItems',lines,side).entries()){
     if(at!==place){place=at;heading(box,at,r.place,p.system);list=node(box,'ul','');list.className='mapItems'}
     const li=node(list,'li','')
     if(frame.clientWidth>=700&&(threads.length!==1||traced!=null)){
      const b=node(li,'button','',()=>trace(r.type,n)),on=only()===r.type,ink=threads.find(i=>i.type===r.type)?.ink;b.type='button';b.className='cover';b.dataset.line=n;b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',r.item);b.title=t(on?'Enlever les lignes de cet objet':'Voir tous les lieux de cet objet')
      if(on&&ink){li.className='traced';li.style.setProperty('--ink','rgb('+ink+')')}
     }
     const name=node(li,'b',r.item);name.append(copyButton(r.item))
     node(li,'em',r.value==null?'—':amount(r.value))
     node(li,'span',[r.person,r.copy&&t('Copie de plan')].filter(Boolean).join(' · '));node(li,'span',t('Quantité')+' : '+count(r.quantity))
    }
   box.append(turn);box.scrollTop=0
   return
  }
  if(hint)node(box,'p',hint).className='mapHint'
  const total=places.concat(lost).reduce((v,p)=>v+p.value,0),most=Math.max(1,...places.map(weight)),found=places.length+lost.length
  if(one){
   node(box,'h3',one).append(copyButton(one))
   node(box,'p',t('Quantité')+' : '+count(places.concat(lost).reduce((v,p)=>v+p.quantity,0))+' · '+t('Lieux')+' : '+count(found)).className='much'
  }else node(box,'p',t('Total des assets'))
  node(box,'strong',money(total)+' ISK')
  const line=(parent,p)=>{
   const b=node(parent,'button','',()=>choose(p.key));b.className='mapPlace';b.dataset.key=p.key
   const title=node(b,'b',p.name);if(p.system)for(const i of threads)if(i.spots.has(p.system)&&(only()==null||only()===i.type)){const dot=node(title,'i',threads.length>1?i.no:'');dot.className='mapDot'+(threads.length>1?' mapNo':'');dot.title=i.name;dot.style.setProperty('--ink','rgb('+i.ink+')')}
   node(b,'em',one?count(p.quantity):money(p.value))
   if(p.system){
    const s=node(b,'span','');node(s,'b',security(p.system.sec)).style.color=colour(p.system.sec);s.append(' · '+p.system.region+(one?' · '+money(p.value)+' ISK':''))
    const bar=node(b,'progress','');bar.max=most;bar.value=weight(p);bar.setAttribute('aria-hidden','true')
   }else if(one)node(b,'span',money(p.value)+' ISK')
  }
  // Places first, then those without a position.
  const turn=document.createElement('div'),shown=pages.show(turn,'mapPlaces',[...places,...lost],side),unknown=shown.filter(p=>!p.system)
  for(const p of shown)if(p.system)line(box,p)
  if(!places.length&&!lost.length)node(box,'p',t(filtered?'Aucun résultat avec ces filtres':'Aucun stock enregistré'))
  if(unknown.length){const part=node(box,'div','');part.className='mapLost';node(part,'h3',t('Non situés sur la carte'));for(const p of unknown)line(part,p)}
  box.append(turn)
 }
 function choose(key){
  open=key;pages.first('mapItems');side()
  const p=places.find(p=>p.key===key)
  if(p)approach(p);else ask()
 }
 function size(){
  const w=frame.clientWidth,h=frame.clientHeight;if(!w||!h||!map||w===width&&h===height)return
  const dense=Math.min(2,devicePixelRatio||1),first=!width,cx=(width/2-x)/scale,cy=(height/2-y)/scale,zoomed=scale/fit
  width=w;height=h;canvas.width=w*dense;canvas.height=h*dense;pen.setTransform(dense,0,0,dense,0,0)
  web.width=w*dense;web.height=h*dense;brush.setTransform(dense,0,0,dense,0,0)
  fit=Math.min((w-50)/10000,(h-50)/map.span);scale=first?fit:fit*zoomed
  x=w/2-(first?5000:cx)*scale;y=h/2-(first?map.span/2:cy)*scale
  ask()
 }
 function fly(toX,toY,zoomTo){
  if(!width)return
  const from={scale,x:(width/2-x)/scale,y:(height/2-y)/scale},start=performance.now(),time=still?0:650
  cancelAnimationFrame(flight)
  const step=now=>{
   let u=time?Math.min(1,Math.max(0,(now-start)/time)):1;u=u*u*(3-2*u)
   scale=from.scale*(zoomTo/from.scale)**u
   x=width/2-(from.x+(toX-from.x)*u)*scale;y=height/2-(from.y+(toY-from.y)*u)*scale
   draw();if(u<1)flight=requestAnimationFrame(step)
  }
  flight=requestAnimationFrame(step)
 }
 const home=()=>{if(map)fly(5000,map.span/2,fit)}
 function zoom(by,atX=width/2,atY=height/2){
  const next=Math.min(fit*40,Math.max(fit*.8,scale*by))
  x=atX-(atX-x)*next/scale;y=atY-(atY-y)*next/scale;scale=next;ask()
 }
 const ask=()=>{if(!asked)asked=requestAnimationFrame(()=>{asked=0;draw()})}
 const seen=s=>{const a=s.x*scale+x,b=s.y*scale+y;return a>-40&&b>-40&&a<width+40&&b<height+40}
 function draw(){
  if(!width||!map)return
  if(threads.length)weave()
  const near=scale/fit;pen.clearRect(0,0,width,height)
  const calm=threads.length?.6:1;pen.globalAlpha=Math.max(.4,1-near/12)*calm;pen.imageSmoothingQuality='high'
  pen.drawImage(haze,x-500*scale,y-500*scale,11000*scale,haze.height*50*scale);pen.globalAlpha=1
  el('mapKey').hidden=near>2.2
  // Stargates: inside a constellation, between constellations, between regions.
  const strength=Math.min(.6,.34+near*.03)
  for(const [kind,ink] of ['96,140,190','150,110,150','150,100,205'].entries()){
   pen.beginPath()
   for(const [a,b,k] of map.gates)if(k===kind){
    const p=map.systems[a],q=map.systems[b];if(!seen(p)&&!seen(q))continue
    pen.moveTo(p.x*scale+x,p.y*scale+y);pen.lineTo(q.x*scale+x,q.y*scale+y)
   }
   pen.strokeStyle=`rgba(${ink},${strength*(kind===2?.75:1)})`;pen.lineWidth=Math.min(1.4,.55+near*.05);pen.stroke()
  }
  const dot=Math.min(6,(width<500?.7:1.05)+near*.25)
  pen.globalAlpha=calm
  for(const [ink,list] of byColour){
   pen.fillStyle=ink;pen.beginPath()
   for(const s of list)if(seen(s)){const a=s.x*scale+x,b=s.y*scale+y;pen.moveTo(a+dot,b);pen.arc(a,b,dot,0,7)}
   pen.fill()
  }
  pen.globalAlpha=1
  const most=Math.max(1,...places.map(p=>p.quantity))
  shown=places.map(p=>({p,a:p.system.x*scale+x,b:p.system.y*scale+y,r:(7+(one?14*Math.sqrt(p.quantity/most):Math.min(24,Math.sqrt(p.value/1e9)*9)))*(width<500?.6:1)})).filter(q=>seen(q.p.system))
  pen.globalCompositeOperation='lighter'
  for(const {a,b,r} of shown){
   const light=pen.createRadialGradient(a,b,0,a,b,r*2.6)
   light.addColorStop(0,'rgba(255,226,160,.7)');light.addColorStop(.22,'rgba(255,205,110,.38)');light.addColorStop(1,'rgba(255,190,90,0)')
   pen.fillStyle=light;pen.beginPath();pen.arc(a,b,r*2.6,0,7);pen.fill()
  }
  pen.globalCompositeOperation='source-over'
  for(const {p,a,b,r} of shown){
   pen.fillStyle='#fff8e6';pen.beginPath();pen.arc(a,b,2.6,0,7);pen.fill()
   pen.strokeStyle=p.key===open?'#fff':'rgba(255,227,160,.8)';pen.lineWidth=p.key===open?2.2:1.1;pen.beginPath();pen.arc(a,b,r,0,7);pen.stroke()
  }
  // A name is written only where it covers nothing already written.
  const used=shown.map(({a,b,r})=>[a-r*.7,b-r*.7,a+r*.7,b+r*.7]);if(threads.length){const f=frame.getBoundingClientRect();for(const {card} of threads){const c=card.getBoundingClientRect();used.push([c.left-f.left,c.top-f.top,c.right-f.left,c.bottom-f.top])}}
  pen.textBaseline='middle';pen.lineJoin='round'
  // The numbers of the items a place holds, in rows of four under it, where nothing is written yet.
  if(threads.length>1)for(const {p,a,b,r} of shown){
   const here=threads.filter(i=>i.spots.has(p.system)&&(only()==null||only()===i.type)),rows=Math.ceil(here.length/4),wide=Math.min(4,here.length)*17,top=b+r*.7+4,box=[a-wide/2,top,a+wide/2,top+rows*17]
   if(!here.length||used.some(u=>box[0]<u[2]&&box[2]>u[0]&&box[1]<u[3]&&box[3]>u[1]))continue
   used.push(box);pen.font='700 11px '+font;pen.textAlign='center'
   here.forEach((i,n)=>{const line=Math.floor(n/4),many=Math.min(4,here.length-line*4),u=a+(n%4-(many-1)/2)*17,v=top+line*17+8.5;pen.fillStyle='#050912';pen.beginPath();pen.arc(u,v,8.2,0,7);pen.fill();pen.strokeStyle=`rgb(${i.ink})`;pen.lineWidth=1.8;pen.beginPath();pen.arc(u,v,7.2,0,7);pen.stroke();pen.fillStyle='#fff';pen.fillText(i.no,u,v+.5)})
   pen.textAlign='left'
  }
  const write=(text,left,mid,type,ink)=>{
   pen.font=type+' '+font;const w=pen.measureText(text).width,l=left(w),box=[l-4,mid-9,l+w+4,mid+9]
   if(box[0]<0||box[2]>width||mid<10||mid>height-10||used.some(u=>box[0]<u[2]&&box[2]>u[0]&&box[1]<u[3]&&box[3]>u[1]))return false
   used.push(box);pen.lineWidth=3.5;pen.strokeStyle='rgba(5,9,18,.85)';pen.strokeText(text,l,mid);pen.fillStyle=ink;pen.fillText(text,l,mid)
   return true
  }
  const middle=a=>w=>a-w/2
  for(const {p,a,b,r} of shown){
   const text=p.name+(one?' · '+count(p.quantity):prices?' · '+short(p.value):''),style=['600 13px','#fff1cf']
   write(text,()=>a+r+7,b,...style)||write(text,w=>a-r-7-w,b,...style)||write(text,middle(a),b+r+12,...style)||write(text,middle(a),b-r-12,...style)
  }
  if(near<9)for(const z of zones)write(z.name,middle(z.x*scale+x),z.y*scale+y,`500 ${near<2?12:15}px`,'rgba(168,195,225,.72)')
  if(near>6)for(const s of map.systems)if(seen(s))write(s.name,middle(s.x*scale+x),s.y*scale+y+dot+11,'13px','rgba(200,216,235,.85)')
 }
 const under=([a,b])=>shown.map(q=>({q,d:Math.hypot(q.a-a,q.b-b)-q.r})).filter(q=>q.d<8).sort((p,q)=>p.d-q.d)[0]?.q.p
 const spot=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]},fingers=new Map()
 let moved=0
 canvas.onpointerdown=e=>{cancelAnimationFrame(flight);canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,spot(e));if(fingers.size===1)moved=0}
 canvas.onpointermove=e=>{
  const at=spot(e),was=fingers.get(e.pointerId)
  if(!was){const p=under(at);canvas.classList.toggle('go',!!p);canvas.title=p?p.name+' · '+p.system.region+' · '+said(p):'';return}
  if(fingers.size===2){
   const other=[...fingers].find(([id])=>id!==e.pointerId)[1]
   zoom(Math.hypot(at[0]-other[0],at[1]-other[1])/(Math.hypot(was[0]-other[0],was[1]-other[1])||1),(at[0]+other[0])/2,(at[1]+other[1])/2);moved=99
  }else{x+=at[0]-was[0];y+=at[1]-was[1];moved+=Math.abs(at[0]-was[0])+Math.abs(at[1]-was[1]);ask()}
  fingers.set(e.pointerId,at)
 }
 canvas.onpointerup=canvas.onpointercancel=e=>{
  fingers.delete(e.pointerId)
  if(e.type==='pointerup'&&moved<6){const p=under(spot(e));if(p)choose(p.key)}
 }
 canvas.addEventListener('wheel',e=>{if(!map)return;e.preventDefault();cancelAnimationFrame(flight);zoom(Math.exp(-e.deltaY*.0016),...spot(e))},{passive:false})
 el('mapIn').onclick=()=>zoom(1.7);el('mapOut').onclick=()=>zoom(1/1.7);el('mapAll').onclick=()=>{open=null;fitted=false;side();if(threads.length)surround();else home()}
 new ResizeObserver(()=>{const wide=frame.clientWidth>=700;size();if((last?.[3]||traced!=null)&&frame.clientWidth&&wide!==!!threads.length)show(...last)}).observe(frame)
 return {jumps:(from,to)=>route(from,byId.get(to)),show,
  // Opened from another screen, on a place or on none. Nothing given: back to the usual map.
  aim(place){if(fitted&&place===undefined&&map)home();fitted=place!==undefined;aimed=fitted?{place}:null;if(!fitted)open=station=null;framed=fitted?framed:null},
  clear(){gather(null,[]);solo=traced=last=null;aimed=station=null;fitted=false;places=lost=shown=[];open=one=framed=null;el('mapSide').replaceChildren();canvas.title='';ask()},state:()=>({places:places.map(p=>p.key),lost:lost.map(p=>p.key),open,one,solo,traced,threads:threads.map(i=>({no:i.no,type:i.type,name:i.name,ink:i.ink,side:i.side,quantity:i.quantity,places:i.spots.size,away:i.away})),drawn:brush.getImageData(0,0,web.width,web.height).data.some(v=>v),near:scale/fit,spots:shown.map(q=>[q.p.key,q.a,q.b])})}
})()
