// Valuation of the stock, mark to market. The server works the days out (valuation.js); this file shows them and adds what only the page knows: costs, fees, names.
const worth=(()=>{
 const spans=[[7,'7 jours'],[30,'30 jours'],[90,'90 jours'],[0,'Tout']],day=86400000
 // mode: 0 the Jita price, 1 the local market, 2 the Amarr price. The filters are in picked, as those of Mes stocks. kept: items they keep, null for all.
 // data: everything held by the chosen characters. part: the days of what the filters keep.
 let span=30,mode=0,kept=null,data=null,key='',part={key:'',days:[]},failed=false,reading=false,tried=false,drawn=0,opened=0
 const view={order:['value',-1]},started=()=>part.days.filter(d=>d.value[mode]!=null)
 const signed=v=>(v>=.5?'+':'')+finance.kit.minus(v),short=v=>analysis.tools.short(v)
 const cls=v=>v>=.5?'gain':v<=-.5?'loss':'',percent=v=>(v>0?'+':'')+finance.kit.percent(v)
 // Fees and taxes the player usually pays on a sale, over the last 90 days.
 function charges(people){
  const from=Date.now()-90*day,own=r=>people.has(r.character)&&Date.parse(r.date)>=from,sum=(list,of)=>list.reduce((v,x)=>v+of(x),0),value=r=>r.total*r.price
  const paid=kind=>sum(book.fees.filter(f=>f.kind===kind&&own(f)),f=>-f.amount),sold=sum(book.rows.filter(r=>r.mode==='trades'&&!r.buy&&own(r)),value),placed=sum(book.rows.filter(r=>['open','closed'].includes(r.mode)&&own(r)),value)
  const rate=(a,b,most)=>b>0&&a>0?Math.min(most,a/b):0
  return {tax:rate(paid('transaction_tax'),sold,.15),broker:rate(paid('brokers_fee'),placed,.1)}
 }
 // One line per item and place, with the unrealised gain. The cost is the average purchase price of the whole profile, for the quantity whose purchase was seen,
 // shared among the lines of the item by quantity. The broker's fee of what is on sale is already paid: only the tax is left.
 function items(people){
  const costs=profit.costs(),all=new Map(),mine=new Map(),sale=new Map(),{tax,broker}=charges(people),other=mode===1?1:2,here=x=>x.type+'|'+x.place
  for(const r of book.rows)if(r.mode==='stock'&&!r.copy||r.mode==='open'&&!r.buy)all.set(r.type,(all.get(r.type)||0)+(r.mode==='stock'?r.total:r.left))
  for(const r of book.rows)if(r.mode==='open'&&!r.buy&&people.has(r.character)){const k=r.type+'|'+r.location;sale.set(k,(sale.get(k)||0)+r.left)}
  for(const x of data.lines)mine.set(x.type,(mine.get(x.type)||0)+x.quantity)
  return data.lines.map(x=>{
   const h=costs.get(x.type),price=x.quantity?x.now[mode]:null,known=x.quantity&&h?.n?Math.min(1,h.n/Math.max(all.get(x.type)||0,mine.get(x.type))):0,[jita,far]=[x.market?.[0],x.market?.[other]]
   const spread=x.quantity&&jita&&far?far/jita-1:null
   const listed=x.quantity?Math.min(1,(sale.get(here(x))||0)/x.quantity):0,keep=1-tax-broker*(1-listed),i=typeOf(x.type,book.types[x.type]||typeLine(x.type))
   return {...x,name:i.name,group:i.group,groupName:i.groupName,category:i.category,meta:i.meta||0,metaName:i.meta?i.metaName:t('Sans méta-groupe'),where:hubs.find(([id])=>id===x.place)?.[1]||placeName(x.place),cat:i.cat,before:x.first[mode],now:price,value:x.quantity?x.quantity*(price||0):0,price:x.price[mode],known,
    gain:known&&price!=null?known*x.quantity*(price*keep-h.v/h.n):null,exact:!!x.exact?.[mode],spread,weak:spread!=null&&Math.min(x.orders[0],x.orders[other])<3,gap:spread==null?null:(far-jita)*x.quantity,sellers:x.orders?.[other]??null,sells:x.orders?.[mode]??null,odd:x.orders?.[mode]>0&&x.market[mode]==null}
  })
 }
 const sorted=(list,[by,way],last=()=>false)=>list.sort((a,b)=>{const x=a[by],y=b[by];return last(a)-last(b)||(x==null)-(y==null)||(x==null?0:way*(typeof x==='string'?textSort(x,y):x-y))||textSort(a.name,b.name)})
 function pair(id,list,now,pick){
  const box=$(id);box.replaceChildren()
  for(const [value,name] of list){const b=node(box,'button',t(name),()=>{pick(value);renderBook()});b.type='button';b.className='';b.setAttribute('aria-pressed',String(value===now))}
 }
 // Lines over the days, on the scale of the left. series: [[name, colour, values]]. bars: [name, colour, values], from zero, on a scale of their own on the right.
 function chart(id,days,series,label,bars){
  const box=$(id),{put,scale,marks,mark,full}=analysis.tools,room=getComputedStyle(box),width=box.clientWidth-parseFloat(room.paddingLeft)-parseFloat(room.paddingRight);box.replaceChildren();if(!(width>0)||!days.length)return
  const values=series.flatMap(s=>s[2]).filter(v=>v!=null),low=Math.min(...values),high=Math.max(...values),gap=Math.max(high-low,Math.abs(high)*.002,1e-9),ticks=scale(low-(high-low<gap?gap/2:0),high+(high-low<gap?gap/2:0)),height=220,top=12,bottom=26
  const svg=put(box,'svg',{width,height,role:'img','aria-label':label}),names=marks(ticks).map(n=>put(svg,'text',{'text-anchor':'end'},n)),left=Math.ceil(Math.max(...names.map(e=>e.getBBox().width)))+14,others=bars?finance.kit.beside([Math.min(0,...bars[2]),Math.max(0,...bars[2])||(bars[2].some(v=>v<0)?0:1)],ticks.length-1):[],far=others.length?marks(others).map(n=>put(svg,'text',{class:'far'},n)):[],right=others.length?Math.ceil(Math.max(...far.map(e=>e.getBBox().width)))+14:12
  const at=days.map(d=>Date.parse(d)),first=at[0],long=Math.max(day,at.at(-1)-first),wide=bars?Math.max(1,Math.min(28,(width-left-right)*day/(long+day)*.62)):0,edge=8+wide/2,x=i=>at.length>1?left+edge+(width-left-right-2*edge)*(at[i]-first)/long:left+(width-left-right)/2,y=v=>top+(ticks.at(-1)-v)/(ticks.at(-1)-ticks[0])*(height-top-bottom)
  ticks.forEach((v,i)=>{put(svg,'line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:Math.abs(v)<1e-9?'#6d88a6':'#1e3047'});names[i].setAttribute('x',left-8);names[i].setAttribute('y',y(v)+4)})
  if(bars){
   const low=others[0],top_=others.at(-1),h=v=>top+(top_-v)/(top_-low)*(height-top-bottom)
   far.forEach((e,i)=>{e.setAttribute('x',width-right+8);e.setAttribute('y',h(others[i])+4)})
   put(svg,'line',{x1:left,x2:width-right,y1:h(0),y2:h(0),stroke:'#8a6a3a'})
   bars[2].forEach((v,i)=>{if(v)put(svg,'rect',{x:x(i)-wide/2,y:Math.min(h(0),h(v)),width:wide,height:Math.max(.8,Math.abs(h(0)-h(v))),rx:wide>6?2:0,fill:bars[1],opacity:.72})})
  }
  if(long>200*day){
   // The first day of each month, one month out of several when the room is short.
   const months=days.map((d,i)=>i).filter(i=>i&&days[i].slice(0,7)!==days[i-1].slice(0,7)),step=Math.max(1,Math.ceil(70*long/(30.4*day*(width-left-right-16))))
   months.forEach((i,k)=>{if((months.length-1-k)%step===0&&x(i)+30<width)put(svg,'text',{x:x(i),y:height-8,'text-anchor':'middle'},mark('month',at[i]))})
  }else{
   let last=Infinity
   for(let i=days.length-1;i>=0;i--)if(last-x(i)>=58){last=x(i);put(svg,'text',i===days.length-1&&!bars?{x:width-4,y:height-8,'text-anchor':'end'}:{x:last,y:height-8,'text-anchor':'middle'},mark('day',at[i]))}
  }
  for(const [,colour,list] of series){
   let d='',pen=false;list.forEach((v,i)=>{if(v==null){pen=false;return}d+=(pen?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);pen=true})
   if(bars)put(svg,'path',{d,fill:'none',stroke:'#0b1524','stroke-width':5,'stroke-linejoin':'round',class:'halo'})
   put(svg,'path',{d,fill:'none',stroke:colour,'stroke-width':2,'stroke-linejoin':'round'})
   const end=list.findLastIndex(v=>v!=null);if(end>=0)put(svg,'circle',{cx:x(end),cy:y(list[end]),r:4,fill:colour,stroke:'#0b1524','stroke-width':1.5})
  }
  // The values of a day, under the pointer or the finger.
  const line=put(svg,'line',{y1:top,y2:height-bottom,stroke:'#7de0fc',opacity:0}),tip=node(box,'div','');tip.className='tip inside';tip.hidden=true
  const show=i=>{
   line.setAttribute('x1',x(i));line.setAttribute('x2',x(i));line.setAttribute('opacity',.6);tip.replaceChildren();node(tip,'b',full('day',at[i]))
   for(const [name,colour,list] of [...series,...bars?[bars]:[]]){const p=node(tip,'p','');node(p,'i','').style.background=colour;node(p,'span',name);node(p,'em',list[i]==null?'—':Math.abs(list[i])<1000?exact(list[i]).replace('-','−'):finance.kit.minus(list[i]))}
   tip.hidden=false;tip.style.left=Math.max(4,Math.min(x(i)+12,width-tip.offsetWidth-4))+'px';tip.style.top=top+'px'
  }
  const hide=()=>{tip.hidden=true;line.setAttribute('opacity',0)}
  svg.onpointermove=svg.onpointerdown=e=>{const p=e.clientX-svg.getBoundingClientRect().left;let best=0;for(let i=1;i<at.length;i++)if(Math.abs(x(i)-p)<Math.abs(x(best)-p))best=i;show(best)}
  svg.onpointerleave=hide
 }
 // A table on a computer, short lines on a phone. Shared with the analysis of the stock.
 // columns: [[key, title, x => text or [text, class, title, more to do in the cell], information point]]. how: {again, open, copy, on, hint, rest, total, small, tone, dot, under, last}. rest and total: lines under the list. under: x => small text below the name. last: x => true for what stays at the end. tone and dot: x => class that gives the colour of the line, of the dot before the name.
 function table(id,view,columns,list,how){
  const wrap=$(id),more=$(id+'More'),names=['name','where'],{order}=view,spot=(box,x)=>{const i=document.createElement('i');i.className='dot '+how.dot(x);box.prepend(i)};wrap.replaceChildren()
  sorted(list,order,how.last)
  const turn=(k,way)=>{view.order=[k,way];pages.first(id);how.again()},shown=how.whole?list:pages.show(more,id,list,how.again)
  if(phone.on()){
   const row=node(wrap,'label',t('Trier par')),pick=node(row,'select','');row.className='worthSort';for(const [k,name] of columns)pick.add(new Option(t(name),k));pick.value=order[0];pick.onchange=()=>turn(pick.value,names.includes(pick.value)?1:-1)
   for(const x of shown){
    const [detail,value,under,colour,part]=how.small(x),el=tapLine(wrap,x.name,how.open&&(()=>how.open(x)),how.copy),[a,c]=el.querySelectorAll(':scope>span');if(how.on?.(x))el.classList.add('chosen')
    if(how.tone)el.classList.add(...how.tone(x).split(' '));if(how.dot)spot(a.querySelector('b')||a,x)
    node(a,'small',detail);if(part!=null){const bar=node(a,'i','');bar.className='portion';node(bar,'i','').style.width=100*part+'%'}
    node(c,'b',value);node(c,'small',under).className=colour||'';how.aside?.(node(c,'small',''),x)
   }
  }else{
   const table=node(wrap,'table',''),head=node(node(table,'thead',''),'tr',''),body=node(table,'tbody','');table.className='ledger'
   for(const [k,name,,about] of columns){
    const th=node(head,'th',''),on=order[0]===k;th.scope='col';if(k==='where')th.className='where';if(on)th.setAttribute('aria-sort',order[1]===1?'ascending':'descending')
    const b=node(th,'button',t(name)+(on?order[1]===1?' ↑':' ↓':''),()=>{turn(k,on?-order[1]:names.includes(k)?1:-1);$(id).querySelector('[aria-sort] button')?.focus()});b.type='button';b.className='';if(about)th.append(info.point(about))
   }
   for(const x of [...shown,...[how.rest,how.total].filter(Boolean)]){
    const tr=node(body,'tr',''),end=x===how.total||x===how.rest;if(end)tr.className=x===how.total?'sum':'rest';else tr.className=[how.on?.(x)&&'chosen',how.tone?.(x)].filter(Boolean).join(' ')
    columns.forEach(([k,,write],i)=>{
     if(!i){
      const th=node(tr,'th','');th.scope='row';if(!how.open||end)node(th,'b',x.name);else{const b=node(th,'button',x.name,()=>how.open(x));b.type='button';b.className='link';if(how.hint)b.title=how.hint;if(how.on)b.setAttribute('aria-pressed',String(how.on(x)))}
      if(how.dot&&!end)spot(th,x)
      if(how.copy&&!end)th.append(copyButton(x.name));const under=how.under?.(x);if(under)node(th,'small',under);return
     }
     const [text,colour,title,extra]=[].concat(write(x)),td=node(tr,'td',text);td.className=colour||'';if(title)td.title=title;extra?.(td)
    })
   }
  }
 }
 const priceText=v=>v==null?'—':v<1000?exact(v):amount(v),money=v=>v==null?'—':[signed(v),cls(v),exact(v)+' ISK']
 // What the filters keep, as sent to the server.
 const filtered=()=>!!kept||!!picked.worthPlace,ids=x=>!x?'':x.size?[...x].sort().join():'-',choice=()=>ids(kept)+'|'+ids(picked.worthPlace)
 function render(people){
  if(!people)return
  pair('worthSpans',spans,span,x=>{span=x});pair('worthModes',[[0,'Prix de Jita'],[2,'Prix d’Amarr'],[1,'Marché local']],mode,x=>{mode=x})
  const now=span+'|'+[...people.keys()].join();if(now!==key){key=now;const wait=data?400:0;data=null;part={key:'',days:[]};load(people,wait)}
  const {cards,say,minus}=finance.kit,box=$('worthNote'),end=$('worthEnd');box.replaceChildren();end.replaceChildren();$('worthBody').hidden=$('worthFilters').hidden=$('worthFold').hidden=$('worthBlocks').hidden=$('worthBlocksMore').hidden=$('worthHubs').hidden=true;$('worthCards').replaceChildren()
  if(!data){say(box,[t(failed?'Connexion impossible':'En cours…')]);return}
  if(!data.days.length){say(box,[t('La valorisation commence au prochain import : EMA enregistre alors les quantités et les prix du jour.')]);return}
  if(data.days.at(-1).value[mode]==null){say(box,[t('Les prix d’Amarr commencent au prochain import. EMA ne les lisait pas avant et ne peut pas les retrouver.')]);return}
  // Filters, as in Mes stocks: the category limits the types, the types the meta groups. A block keeps its amount when it is not chosen.
  const every=items(people),held_=new Set(every.map(x=>x.place)),of=(id,x)=>!picked[id]||picked[id].has(x),unique=(list,id,name)=>[...new Map(list.map(x=>[x[id],{id:x[id],name:x[name]}])).values()].sort((a,b)=>textSort(a.name,b.name))
  const inCat=every.filter(x=>of('worthCategory',x.cat)),inGroup=inCat.filter(x=>of('worthGroup',x.group)),typed=plain($('worthFind').value).split(/\s+/).filter(Boolean)
  choices('worthCategory',unique(every,'cat','category'),unique(every,'cat','category'));choices('worthGroup',unique(every,'group','groupName'),unique(inCat,'group','groupName'));choices('worthMeta',unique(every,'meta','metaName'),unique(inGroup,'meta','metaName'));placeChoices('worthPlace',held_)
  const fits=every.filter(x=>of('worthGroup',x.group)&&of('worthMeta',x.meta)&&typed.every(w=>plain(x.name).includes(w))),right=fits.filter(x=>of('worthCategory',x.cat)),near=fits.filter(x=>of('worthPlace',x.place)),list=near.filter(x=>of('worthCategory',x.cat)),cats=everything.worthCategory
  const used=['worthCategory','worthGroup','worthMeta','worthPlace'].filter(id=>picked[id]).length+(typed.length?1:0)
  kept=picked.worthCategory||picked.worthGroup||picked.worthMeta||typed.length?new Set(right.map(x=>x.type)):null
  $('worthFilters').hidden=$('worthFold').hidden=false;$('worthFold').textContent=t('Filtres')+(used?' : '+count(used):'')
  drawCategories('worthBlocks','worthShown',{all:every,found:near.filter(x=>x.quantity),now:picked.worthCategory,pick:id=>{picked.worthCategory=pickBlock(id,picked.worthCategory,cats);firstPages();renderBook()}})
  drawHubs('worthHubs','worthPlace','worthSpots',every,right.filter(x=>x.quantity))
  if(part.key!==choice())loadPart(people)
  $('worthBody').hidden=false
  const days=started(),sum=(a,of)=>a.reduce((v,x)=>v+of(x),0),held=list.filter(x=>x.quantity),value=sum(held,x=>x.value),price=sum(list,x=>x.price),joined=sum(days,d=>d.joined[mode])
  const known=value?sum(held,x=>x.value*x.known)/value:0,gain=known?sum(held,x=>x.gain||0):null,every_=data.days.filter(d=>d.value[mode]!=null),since=t('Depuis le')+' '+finance.kit.written(Date.parse(every_[0].day)),single=every_.length<2
  if(reading)say(box,[t('Lecture des prix du marché en cours…')])
  if(single)say(box,[t('Premier jour mesuré : l’effet des prix apparaîtra après l’import d’un autre jour.')])
  cards($('worthCards'),[
   ['Valeur au prix du marché',minus(value),t('Stock et objets en vente')+' · '+finance.kit.written(Date.parse(data.days.at(-1).day)),'',value],
   ['Effet des prix',single?'—':signed(price),single?t('Ce que le marché vous a fait gagner ou perdre'):since,single?'':cls(price),single?null:price,'effect'],
   ['Gain latent',gain==null?'—':signed(gain),t('Après frais et taxes, coût connu pour {n} du stock').replace('{n}',finance.kit.percent(known)),gain==null?'':cls(gain),gain,'gain']])
  // One day alone draws no line.
  $('worthChart').parentElement.hidden=single
  draw()
  const spread=x=>x.spread==null?['—','',t(x.quantity?'Pas de prix fiable à comparer':'Plus en stock')]:[percent(x.spread),cls(x.spread*100),(x.gap>0?'+':'')+exact(x.gap).replace('-','−')+' ISK · '+t('Ordres de vente')+' : '+count(x.sellers),td=>{if(x.weak)mark(td)}]
  const mark=td=>{const s=node(td,'span',' ⚠\uFE0E');s.className='few';s.title=t('Un ou deux vendeurs seulement : prix peu fiable');s.setAttribute('role','img');s.setAttribute('aria-label',s.title)}
  const star=x=>x.now!=null&&!x.exact
  table('worthItems',view,[['name','Objet'],['where','Station',x=>[x.where,'where',placeName(x.place)]],['quantity','Quantité',x=>count(x.quantity)],['before','Prix au début',x=>priceText(x.before)],['now','Prix du jour',x=>[priceText(x.now)+(star(x)?' *':''),star(x)?'old':'',star(x)?t(mode&&x.sells===0?'Aucun vendeur : prix de Jita':'Prix estimé ou ancien'):'']],['value','Valeur',x=>[amount(x.value),'',exact(x.value)+' ISK']],['spread','Spread',spread,'spread'],['price','Effet des prix',x=>money(x.price)],['gain','Gain latent',x=>money(x.gain)]],list,
   {again:()=>render(chosenPeople()),open:curve,copy:true,hint:t('Historique des prix'),small:x=>[x.where+' · × '+count(x.quantity),short(x.value),t('Spread')+' '+(x.spread==null?'—':percent(x.spread)+(x.weak?' ⚠\uFE0E':'')),x.spread==null?'':cls(x.spread*100)]})
  $('worthNone').hidden=list.length>0
  const gaps=held.filter(x=>x.spread!=null&&!x.weak),total=sum(gaps,x=>x.gap),row=$('gapTotal');row.replaceChildren(t(mode===1?'Marché local par rapport à Jita':'Amarr par rapport à Jita')+' : ')
  node(row,'b',gaps.length?signed(total)+' ISK':'—').className=cls(total);row.append(' · '+t('avant frais et taxes'));row.append(info.point('spread'))
  const some=(n,text)=>n?t(text)+' : '+count(n):'',ask=(v,text)=>v>=1?t(text)+' : '+amount(v)+' ISK':'',missing=[...people.values()].filter(p=>!data.characters.includes(p.id)),how=of=>held.filter(of).length
  say(end,[t('Prix retenu : l’ordre de vente le moins cher, dans la station de l’objet, à Jita ou à Amarr, lu une fois par jour avec l’import. Sans vendeur, EMA prend le prix de Jita.'),
   [mode&&some(how(x=>x.sells===0),mode===1?'Objets sans vendeur sur place, au prix de Jita (*)':'Objets sans vendeur à Amarr, au prix de Jita (*)'),some(how(x=>x.odd),'Prix très éloignés de la moyenne de CCP, non retenus'),some(how(x=>x.sells==null),'Prix pas encore lus, estimés (*)'),!filtered()&&some(data.unpriced,'Lignes sans prix')].filter(Boolean).join(' · '),
   ask(joined,'Personnages mesurés pour la première fois pendant la période, hors effets'),!filtered()&&ask(data.left,'Petites lignes non suivies une par une, hors total'),missing.length&&t('Pas encore mesuré')+' : '+missing.map(p=>p.name).join(', ')])
 }
 function draw(){
  if(!data)return
  const list=started();if(!list.length){$('worthChart').replaceChildren();return}
  const days=list.map(d=>d.day);let a=0
  chart('worthChart',days,[[t('Valeur du stock'),'#7de0fc',list.map(d=>d.value[mode])]],t('Valeur du stock et effet des prix'),[t('Effet des prix'),'#f0b35a',list.map(d=>a+=d.price[mode])])
 }
 const visible=()=>profile&&book&&screen==='valuation'
 // Several characters ticked in a row ask the server once.
 async function load(people,wait){
  const mine=book,wanted=key;failed=false
  if(wait){await new Promise(done=>setTimeout(done,wait));if(book!==mine||key!==wanted)return}
  try{const got=await api('worth',{days:span,characters:[...people.keys()]});if(book!==mine||key!==wanted)return;data=got;part={key:'|',days:got.days}}catch{if(key!==wanted)return;failed=true;key='';setTimeout(()=>{if(visible()&&failed)renderBook()},15000);if(visible())render_failed();return}
  if(visible())renderBook()
  // A page closed too early leaves prices to read: once more, no matter the answer.
  if(data?.late&&!tried&&!demo)refresh()
 }
 // The days of the chosen categories and places are added up by the server. The former curves stay until the answer.
 let asked=''
 async function loadPart(people){
  const mine=data,wanted=choice();if(asked===wanted)return
  if(wanted==='|'){part={key:'|',days:data.days};return}
  if(kept&&!kept.size||picked.worthPlace&&!picked.worthPlace.size){part={key:wanted,days:[]};return}
  asked=wanted;const types=kept&&[...kept],places=picked.worthPlace?[...picked.worthPlace]:null
  let got=null;try{got=await api('worth',{days:span,characters:[...people.keys()],types,places})}catch{}
  if(asked===wanted)asked=''
  if(data!==mine||choice()!==wanted)return
  // Without an answer: no curve rather than a wrong one, and another try at the next change.
  part={key:wanted,days:got?.days||[]};if(visible())renderBook()
 }
 function render_failed(){$('worthNote').replaceChildren();node($('worthNote'),'p',t('Connexion impossible'))}
 // After an import: prices of the day, in the background. Several calls when there is much to read, as long as each one helps.
 async function refresh(){
  if(reading||demo||!profile)return
  reading=tried=true;const mine=profile;if(visible())renderBook()
  try{for(let n=0,before=Infinity;n<5;n++){const {left}=await api('worth-read');if(!left||left>=before)break;before=left}}catch{}
  reading=false
  if(profile===mine){key='';if(visible())renderBook()}
 }
 // Daily prices of an item, as in the game: The Forge, and the region where the item is.
 async function curve(x){
  const turn=++opened,box=$('curveBox'),facts=$('curveFacts'),place=x.place
  $('curveTitle').replaceChildren(x.name);$('curveTitle').append(copyButton(x.name));facts.replaceChildren();uses.add('curve')
  const at=m=>priceText(x.market?.[m]??null)+(x.market?.[m]!=null?' ISK':'')
  const rows=[['Station',placeName(x.place)],['Quantité',count(x.quantity)],['Prix de Jita',at(0)],['Prix d’Amarr',at(2)],['Prix local',at(1)],['Spread',x.spread==null?'—':percent(x.spread)+(x.weak?' ⚠\uFE0E':'')],['Prix au début',priceText(x.before)+' ISK'],['Prix du jour',priceText(x.now)+' ISK'],['Valeur',amount(x.value)+' ISK'],['Effet des prix',signed(x.price)+' ISK'],['Gain latent',x.gain==null?'—':signed(x.gain)+' ISK']]
  for(const [k,v] of rows){node(facts,'dt',t(k));node(facts,'dd',v)}
  $('curveKey').replaceChildren();$('curveChart').replaceChildren();$('curveSaid').textContent=t('En cours…');box.showModal();box.scrollTop=0
  let got;try{got=(await api('price-history',{type:x.type,...place?{place}:{}})).curves}catch{}
  if(turn!==opened||!box.open)return
  const read=(got||[]).filter(c=>c.days?.length),colours=['#7de0fc','#f0b35a'];$('curveSaid').textContent=read.length?t('Prix moyen de chaque jour dans la région, selon CCP, avec un ou deux jours de retard.'):t(got?.every(c=>c.days)?'Aucun échange connu de CCP.':'CCP ne répond pas pour le moment. Réessayez dans une minute.')
  if(!read.length)return
  const days=[...new Set(read.flatMap(c=>c.days.map(d=>d[0])))].sort(),series=read.map((c,n)=>{const of=new Map(c.days.map(d=>[d[0],d[1]]));return [c.name,colours[n],days.map(d=>of.get(d)??null)]})
  // A day without trade leaves no hole: the line goes on to the next one.
  for(const s of series)for(let i=1,first=s[2].findIndex(v=>v!=null);i<days.length;i++)if(i>first&&s[2][i]==null&&s[2].slice(i).some(v=>v!=null))s[2][i]=s[2][i-1]
  for(const [name,colour] of series){const k=node($('curveKey'),'span','');node(k,'i','').style.background=colour;node(k,'span',name)}
  chart('curveChart',days,series,t('Historique des prix'))
 }
 document.addEventListener('DOMContentLoaded',()=>{
  $('worthFold').onclick=()=>$('worthFold').setAttribute('aria-expanded',String($('worthFilters').classList.toggle('open')))
  $('curveClose').onclick=()=>$('curveBox').close();$('curveBox').onclick=e=>{if(e.target===$('curveBox'))$('curveBox').close()}
  new ResizeObserver(([e])=>{const now=Math.round(e.contentRect.width);if(now&&now!==drawn){drawn=now;if(visible())draw()}}).observe($('worthChart'))
 })
 return {render,refresh,table,
  // New data in the page: read again at the next display.
  stale(){key='';tried=false},
  state:()=>data&&{...data,shown:part.days,ready:part.key===choice()},
  clear(){span=30;mode=0;kept=null;data=null;key=asked='';part={key:'',days:[]};view.order=['value',-1];tried=reading=false;opened++;if($('curveBox').open)$('curveBox').close();for(const id of ['worthCards','worthNote','worthEnd','worthChart','worthItems','worthItemsMore','worthBlocks','worthBlocksMore','worthHubs','gapTotal','curveTitle','curveFacts','curveKey','curveChart'])$(id).replaceChildren()}}
})()
