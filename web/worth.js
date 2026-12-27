// Valuation of the stock, mark to market. The server works the days out (valuation.js); this file shows them and adds what only the page knows: costs, fees, names.
const worth=(()=>{
 const spans=[[7,'7 jours'],[30,'30 jours'],[90,'90 jours'],[0,'Tout']],step=20,day=86400000
 // mode: 0 the Jita price, 1 the local market.
 let span=30,mode=0,data=null,key='',asked='',failed=false,reading=false,tried=false,drawn=0,shown={items:step,gaps:step},order={items:['value',-1],gaps:['total',-1]},opened=0
 const signed=v=>(v>=.5?'+':'')+finance.kit.minus(v),short=v=>analysis.tools.short(v),nameOf=type=>book.types[type]?.[0]||catalogue.types[type]?.[0]||'#'+type
 const cls=v=>v>=.5?'gain':v<=-.5?'loss':'',percent=v=>(v>0?'+':'')+finance.kit.percent(v)
 // Fees and taxes the player usually pays on a sale, over the last 90 days.
 function charges(people){
  const from=Date.now()-90*day,own=r=>people.has(r.character)&&Date.parse(r.date)>=from,sum=(list,of)=>list.reduce((v,x)=>v+of(x),0),value=r=>r.total*r.price
  const paid=kind=>sum(book.fees.filter(f=>f.kind===kind&&own(f)),f=>-f.amount),sold=sum(book.rows.filter(r=>r.mode==='trades'&&!r.buy&&own(r)),value),placed=sum(book.rows.filter(r=>['open','closed'].includes(r.mode)&&own(r)),value)
  const rate=(a,b,most)=>b>0&&a>0?Math.min(most,a/b):0
  return rate(paid('transaction_tax'),sold,.15)+rate(paid('brokers_fee'),placed,.1)
 }
 // Items with the unrealised gain. The cost is the average purchase price of the whole profile, for the quantity whose purchase was seen.
 function items(people){
  const costs=profit.costs(),all=new Map(),keep=1-charges(people)
  for(const r of book.rows)if(r.mode==='stock'&&!r.copy||r.mode==='open'&&!r.buy)all.set(r.type,(all.get(r.type)||0)+(r.mode==='stock'?r.total:r.left))
  return data.types.map(x=>{
   const h=costs.get(x.type),price=x.quantity?x.value[mode]/x.quantity:null,known=x.quantity&&h?.n?Math.min(1,h.n/Math.max(all.get(x.type)||0,x.quantity)):0
   return {type:x.type,name:nameOf(x.type),quantity:x.quantity,before:x.first?.[mode]??null,now:price,value:x.value[mode],price:x.price[mode],moved:x.moved[mode],known,gain:known?known*x.quantity*(price*keep-h.v/h.n):null,exact:x.exact}
  })
 }
 const sorted=(list,[by,way])=>list.sort((a,b)=>{const x=a[by],y=b[by];return (x==null)-(y==null)||(x==null?0:way*(typeof x==='string'?textSort(x,y):x-y))||textSort(a.name,b.name)})
 const trust=n=>n>=6?['Bonne',3]:n>=3?['Moyenne',2]:['Faible',1]
 function pair(id,list,now,pick){
  const box=$(id);box.replaceChildren()
  for(const [value,name] of list){const b=node(box,'button',t(name),()=>{pick(value);renderBook()});b.type='button';b.className='';b.setAttribute('aria-pressed',String(value===now))}
 }
 // Lines over the days, on one scale. series: [[name, colour, values]].
 function chart(id,days,series,label){
  const box=$(id),{put,scale,marks,mark,full}=analysis.tools,room=getComputedStyle(box),width=box.clientWidth-parseFloat(room.paddingLeft)-parseFloat(room.paddingRight);box.replaceChildren();if(!(width>0)||!days.length)return
  const values=series.flatMap(s=>s[2]).filter(v=>v!=null),low=Math.min(...values),high=Math.max(...values),gap=Math.max(high-low,Math.abs(high)*.002,1e-9),ticks=scale(low-(high-low<gap?gap/2:0),high+(high-low<gap?gap/2:0)),height=220,top=12,bottom=26
  const svg=put(box,'svg',{width,height,role:'img','aria-label':label}),names=marks(ticks).map(n=>put(svg,'text',{'text-anchor':'end'},n)),left=Math.ceil(Math.max(...names.map(e=>e.getBBox().width)))+14,right=12
  const at=days.map(d=>Date.parse(d)),first=at[0],long=Math.max(day,at.at(-1)-first),x=i=>at.length>1?left+8+(width-left-right-16)*(at[i]-first)/long:left+(width-left-right)/2,y=v=>top+(ticks.at(-1)-v)/(ticks.at(-1)-ticks[0])*(height-top-bottom)
  ticks.forEach((v,i)=>{put(svg,'line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:Math.abs(v)<1e-9?'#6d88a6':'#1e3047'});names[i].setAttribute('x',left-8);names[i].setAttribute('y',y(v)+4)})
  if(long>200*day){
   // The first day of each month, one month out of several when the room is short.
   const months=days.map((d,i)=>i).filter(i=>i&&days[i].slice(0,7)!==days[i-1].slice(0,7)),step=Math.max(1,Math.ceil(70*long/(30.4*day*(width-left-right-16))))
   months.forEach((i,k)=>{if((months.length-1-k)%step===0&&x(i)+30<width)put(svg,'text',{x:x(i),y:height-8,'text-anchor':'middle'},mark('month',at[i]))})
  }else{
   let last=Infinity
   for(let i=days.length-1;i>=0;i--)if(last-x(i)>=58){last=x(i);put(svg,'text',i===days.length-1?{x:width-4,y:height-8,'text-anchor':'end'}:{x:last,y:height-8,'text-anchor':'middle'},mark('day',at[i]))}
  }
  for(const [,colour,list] of series){
   let d='',pen=false;list.forEach((v,i)=>{if(v==null){pen=false;return}d+=(pen?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);pen=true})
   put(svg,'path',{d,fill:'none',stroke:colour,'stroke-width':2,'stroke-linejoin':'round'})
   const end=list.findLastIndex(v=>v!=null);if(end>=0)put(svg,'circle',{cx:x(end),cy:y(list[end]),r:4,fill:colour,stroke:'#0b1524','stroke-width':1.5})
  }
  // The values of a day, under the pointer or the finger.
  const line=put(svg,'line',{y1:top,y2:height-bottom,stroke:'#7de0fc',opacity:0}),tip=node(box,'div','');tip.className='tip inside';tip.hidden=true
  const show=i=>{
   line.setAttribute('x1',x(i));line.setAttribute('x2',x(i));line.setAttribute('opacity',.6);tip.replaceChildren();node(tip,'b',full('day',at[i]))
   for(const [name,colour,list] of series){const p=node(tip,'p','');node(p,'i','').style.background=colour;node(p,'span',name);node(p,'em',list[i]==null?'—':Math.abs(list[i])<1000?exact(list[i]).replace('-','−'):finance.kit.minus(list[i]))}
   tip.hidden=false;tip.style.left=Math.max(4,Math.min(x(i)+12,width-tip.offsetWidth-4))+'px';tip.style.top=top+'px'
  }
  const hide=()=>{tip.hidden=true;line.setAttribute('opacity',0)}
  svg.onpointermove=svg.onpointerdown=e=>{const p=e.clientX-svg.getBoundingClientRect().left;let best=0;for(let i=1;i<at.length;i++)if(Math.abs(x(i)-p)<Math.abs(x(best)-p))best=i;show(best)}
  svg.onpointerleave=hide
 }
 // A table on a computer, short lines on a phone.
 function table(id,which,columns,list,small){
  const wrap=$(id),short=phone.on(),more=$(id+'More');wrap.replaceChildren()
  sorted(list,order[which])
  if(short){
   const row=node(wrap,'label',t('Trier par')),pick=node(row,'select','');row.className='worthSort';for(const [k,name] of columns)pick.add(new Option(t(name),k));pick.value=order[which][0];pick.onchange=()=>{order[which]=[pick.value,['name','where'].includes(pick.value)?1:-1];render(chosenPeople())}
   for(const x of list.slice(0,shown[which])){const b=node(wrap,'button','',()=>curve(x));b.type='button';b.className='phoneLine';const [detail,value,under,colour]=small(x),a=node(b,'span',''),c=node(b,'span','');node(a,'b',x.name);node(a,'small',detail);node(c,'b',value).className=colour;node(c,'small',under)}
  }else{
   const table=node(wrap,'table',''),head=node(node(table,'thead',''),'tr',''),body=node(table,'tbody','');table.className='ledger'
   for(const [k,name] of columns){
    const th=node(head,'th',''),on=order[which][0]===k;th.scope='col';if(k==='where')th.className='where';if(on)th.setAttribute('aria-sort',order[which][1]===1?'ascending':'descending')
    const b=node(th,'button',t(name)+(on?order[which][1]===1?' ↑':' ↓':''),()=>{order[which]=[k,on?-order[which][1]:['name','where'].includes(k)?1:-1];render(chosenPeople());$(id).querySelector('[aria-sort] button')?.focus()});b.type='button';b.className=''
   }
   for(const x of list.slice(0,shown[which])){
    const tr=node(body,'tr','');if(x.weak)tr.className='weak'
    columns.forEach(([k,,write],i)=>{
     if(!i){const th=node(tr,'th','');th.scope='row';const b=node(th,'button',x.name,()=>curve(x));b.type='button';b.className='link';b.title=t('Historique des prix');return}
     const [text,colour,title]=[].concat(write(x)),td=node(tr,'td',text);td.className=colour||'';if(title)td.title=title
    })
   }
  }
  more.hidden=list.length<=shown[which];more.textContent=t('Afficher plus')+' ('+count(list.length-shown[which])+')';more.onclick=()=>{shown[which]+=step*2;render(chosenPeople())}
 }
 const priceText=v=>v==null?'—':v<1000?exact(v):amount(v),money=v=>v==null?'—':[signed(v),cls(v),exact(v)+' ISK']
 function render(people){
  if(!people)return
  pair('worthSpans',spans,span,x=>{span=x});pair('worthModes',[[0,'Prix de Jita'],[1,'Marché local']],mode,x=>{mode=x})
  const now=span+'|'+[...people.keys()].join();if(now!==key){key=now;data=null;shown={items:step,gaps:step};load(people)}
  const {cards,say,minus}=finance.kit,box=$('worthNote'),end=$('worthEnd');box.replaceChildren();end.replaceChildren();$('worthBody').hidden=!data?.days.length;$('worthCards').replaceChildren()
  if(!data){say(box,[t(failed?'Connexion impossible':'En cours…')]);return}
  if(!data.days.length){say(box,[t('La valorisation commence au prochain import : EMA enregistre alors les quantités et les prix du jour.')]);return}
  const list=items(people),days=data.days,last=days.at(-1),sum=(a,of)=>a.reduce((v,x)=>v+of(x),0),price=sum(days,d=>d.price[mode]),moved=sum(days,d=>d.quantity[mode]),joined=sum(days,d=>d.joined[mode]),held=list.filter(x=>x.quantity),value=last.value[mode]
  const known=value?sum(held,x=>x.value*x.known)/value:0,gain=known?sum(held,x=>x.gain||0):null,since=t('Depuis le')+' '+finance.kit.written(Date.parse(days[0].day)),single=days.length<2
  if(reading)say(box,[t('Lecture des prix du marché en cours…')])
  if(single)say(box,[t('Premier jour mesuré : les effets apparaîtront après l’import d’un autre jour.')])
  cards($('worthCards'),[
   ['Valeur au prix du marché',minus(value),t('Stock et objets en vente')+' · '+finance.kit.written(Date.parse(last.day)),'',value],
   ['Effet des prix',single?'—':signed(price),single?t('Ce que le marché vous a fait gagner ou perdre'):since,single?'':cls(price),single?null:price],
   ['Effet des quantités',single?'—':signed(moved),t('Objets entrés moins objets sortis'),'',single?null:moved],
   ['Gain latent',gain==null?'—':signed(gain),t('Après frais et taxes, coût connu pour {n} du stock').replace('{n}',finance.kit.percent(known)),gain==null?'':cls(gain),gain]])
  // One day alone draws no line.
  for(const id of ['worthChart','effectChart'])$(id).parentElement.hidden=single
  draw()
  table('worthItems','items',[['name','Objet'],['quantity','Quantité',x=>count(x.quantity)],['before','Prix au début',x=>priceText(x.before)],['now','Prix du jour',x=>[priceText(x.now)+(x.now!=null&&!x.exact?' *':''),x.now!=null&&!x.exact?'old':'',x.now!=null&&!x.exact?t('Prix estimé ou ancien'):'']],['value','Valeur',x=>amount(x.value)],['price','Effet des prix',x=>money(x.price)],['moved','Effet des quantités',x=>[signed(x.moved),'',exact(x.moved)+' ISK']],['gain','Gain latent',x=>money(x.gain)]],list,
   x=>['× '+count(x.quantity)+' · '+short(x.value)+' ISK',(x.price>0?'+':'')+short(x.price),t('Effet des prix'),cls(x.price)])
  const gaps=data.gaps.map(g=>({...g,name:nameOf(g.type),where:hubs.find(([id])=>id===g.place)?.[1]||placeName(g.place),gap:g.local/g.jita-1,total:(g.local-g.jita)*g.quantity,weak:g.orders<3})),total=sum(gaps.filter(g=>!g.weak),g=>g.total),sum_=$('gapTotal')
  sum_.replaceChildren(t('Total')+' : ');node(sum_,'b',signed(total)+' ISK').className=cls(total);sum_.append(' · '+t('avant transport, frais et taxes'))
  $('gapEmpty').hidden=gaps.length>0;$('gapTotal').hidden=$('worthGaps').hidden=!gaps.length
  table('worthGaps','gaps',[['name','Objet'],['where','Station',x=>[x.where,'where',placeName(x.place)]],['quantity','Quantité',x=>count(x.quantity)],['local','Prix local',x=>priceText(x.local)],['jita','Prix de Jita',x=>priceText(x.jita)],['gap','Écart',x=>[percent(x.gap),cls(x.gap*100)]],['total','Écart sur le stock',x=>money(x.total)],['orders','Fiabilité',x=>[t(trust(x.orders)[0])+(x.weak?' · '+t('non compté'):''),'',t('Ordres de vente')+' : '+count(x.orders)]]],gaps,
   x=>[x.where+' · '+t('Fiabilité')+' : '+t(trust(x.orders)[0]),percent(x.gap),short(x.total)+' ISK',cls(x.gap*100)])
  const some=(n,text)=>n?t(text)+' : '+count(n):'',ask=(v,text)=>v>=1?t(text)+' : '+amount(v)+' ISK':'',missing=[...people.values()].filter(p=>!data.characters.includes(p.id))
  say(end,[t('Prix retenu : l’ordre de vente le moins cher, dans la station de l’objet et à Jita, lu une fois par jour avec l’import. Sans vendeur sur place, EMA prend le prix de Jita.'),
   [some(data.alone,'Objets sans vendeur sur place'),some(data.strange,'Prix très éloignés de la moyenne de CCP, non retenus'),some(data.late,'Prix pas encore lus, estimés (*)'),some(data.unpriced,'Lignes sans prix')].filter(Boolean).join(' · '),
   ask(joined,'Personnages mesurés pour la première fois pendant la période, hors effets'),ask(data.left,'Petites lignes non suivies une par une, hors total'),missing.length&&t('Pas encore mesuré')+' : '+missing.map(p=>p.name).join(', ')])
 }
 function draw(){
  if(!data?.days.length)return
  const days=data.days.map(d=>d.day);let a=0,b=0
  chart('worthChart',days,[[t('Valeur du stock'),'#7de0fc',data.days.map(d=>d.value[mode])]],t('Valeur du stock'))
  chart('effectChart',days,[[t('Effet des prix'),'#f0b35a',data.days.map(d=>a+=d.price[mode])],[t('Effet des quantités'),'#9b8cff',data.days.map(d=>b+=d.quantity[mode])]],t('Pourquoi elle a changé'))
 }
 const visible=()=>profile&&book&&screen==='valuation'
 async function load(people){
  const mine=book,wanted=key;asked=wanted;failed=false
  try{const got=await api('worth',{days:span,characters:[...people.keys()]});if(book!==mine||key!==wanted)return;data=got}catch{if(key!==wanted)return;failed=true;key='';setTimeout(()=>{if(visible()&&failed)renderBook()},15000);if(visible())render_failed();return}
  if(visible())renderBook()
  // A page closed too early leaves prices to read: once more, no matter the answer.
  if(data?.late&&!tried&&!demo)refresh()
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
  const turn=++opened,box=$('curveBox'),facts=$('curveFacts'),place=x.place??book.rows.filter(r=>r.type===x.type&&(r.mode==='stock'||r.mode==='open'&&!r.buy)).sort((a,b)=>b.total-a.total)[0]?.location
  $('curveTitle').replaceChildren(x.name);$('curveTitle').append(copyButton(x.name));facts.replaceChildren();uses.add('curve')
  const rows=x.place!=null?[['Station',placeName(x.place)],['Quantité',count(x.quantity)],['Prix local',priceText(x.local)+' ISK'],['Prix de Jita',priceText(x.jita)+' ISK'],['Écart sur le stock',signed(x.total)+' ISK'],['Ordres de vente',count(x.orders)]]:
   [['Quantité',count(x.quantity)],['Prix au début',priceText(x.before)+' ISK'],['Prix du jour',priceText(x.now)+' ISK'],['Valeur',amount(x.value)+' ISK'],['Effet des prix',signed(x.price)+' ISK'],['Effet des quantités',signed(x.moved)+' ISK'],['Gain latent',x.gain==null?'—':signed(x.gain)+' ISK']]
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
  $('curveClose').onclick=()=>$('curveBox').close();$('curveBox').onclick=e=>{if(e.target===$('curveBox'))$('curveBox').close()}
  new ResizeObserver(([e])=>{const now=Math.round(e.contentRect.width);if(now&&now!==drawn){drawn=now;if(visible())draw()}}).observe($('worthChart'))
 })
 return {render,refresh,
  // New data in the page: read again at the next display.
  stale(){key='';tried=false},
  state:()=>data,
  clear(){span=30;mode=0;data=null;key='';tried=reading=false;opened++;if($('curveBox').open)$('curveBox').close();for(const id of ['worthCards','worthNote','worthEnd','worthChart','effectChart','worthItems','worthGaps','gapTotal','curveTitle','curveFacts','curveKey','curveChart'])$(id).replaceChildren()}}
})()
