// Finances screens: balance sheet with income statement, and cash flow table. Built from the data already in the page and the ledger.
const finance=(()=>{
 const day=86400000,plex=44992,gifts=new Set(['player_donation','player_trading','corporation_account_withdrawal','gm_cash_transfer','inheritance']),most=12
 let people=null,own=null,rows=[],drawn=null,widths=0,opened=true
 // zoom: period chosen on the chart of the cash flow, {from,to}. area: the columns as drawn, for the pointer.
 let zoom=null,area=null,drag=null
 const minus=v=>amount(Math.abs(v)<.5?0:Math.round(v)).replace('-','−'),tools=()=>analysis.tools
 const written=x=>tools().full('day',x),start=x=>Date.parse(x),sum=(list,of)=>list.reduce((v,x)=>v+of(x),0)
 // Every ISK movement of the chosen characters: time, character, line of the tables, amount.
 function gather(){
  rows=[];own=new Map([...people.keys()].map(id=>[id,{id,measures:[],days:[]}]))
  const push=(id,date,line,value)=>{if(people.has(id)&&value)rows.push({id,at:Date.parse(date),line,value})}
  for(const r of book.rows)if(r.mode==='trades'){const v=r.price*r.total*(r.buy?-1:1);push(r.character,r.date,r.type===plex?'plex':r.buy?'buy':'sell',v);if(r.type===plex&&r.buy)push(r.character,r.date,'plexBuy',v)}
  // A fee paid back is an income: the fees shown are the same as on the other screens.
  for(const f of book.fees)push(f.character,f.date,f.amount<0?'fee':'more',f.amount)
  for(const [id,date,kind,value] of book.ledger.moves)push(id,date,kind==='market_escrow'?'held':kind==='own_transfer'?'own':gifts.has(kind)?'gift':value>0?'more':'less',value)
  for(const [id,k,v] of book.ledger.days){const c=own.get(id);if(!c)continue;const at=start(k);if(v.m)c.measures.push({day:at,...v.m});if(v.b!=null)c.days.push({day:at,...v})}
  for(const c of own.values()){c.measures.sort((x,y)=>x.day-y.day);c.days.sort((x,y)=>x.day-y.day)}
 }
 const flows=inside=>{const v={sell:0,buy:0,plex:0,plexBuy:0,fee:0,more:0,less:0,held:0,own:0,gift:0};for(const r of rows)if(inside(r))v[r.line]+=r.value;return v}
 const worth=m=>m.w+m.e+m.o+m.s,goods=m=>m.o+m.s-m.p
 // Result, contributions and what is left unexplained between two valuations of each character.
 function between(pairs){
  const limits=new Map(pairs.map(([id,a,b])=>[id,[a.at,b.at]])),v=flows(r=>{const x=limits.get(r.id);return x&&r.at>x[0]&&r.at<=x[1]})
  v.stock=sum(pairs,([,a,b])=>goods(b)-goods(a));v.trade=v.sell+v.buy+v.stock+v.fee;v.result=v.trade+v.more+v.less
  v.plexAll=v.plex+sum(pairs,([,a,b])=>b.p-a.p);v.given=v.gift+v.plexAll+v.own
  v.gap=sum(pairs,([,a,b])=>worth(b)-worth(a))-v.result-v.given
  return v
 }
 function sheet(from,to){
  const list=[...own.values()].filter(c=>c.measures.length&&c.measures[0].day<to),last=(c,limit)=>c.measures.filter(m=>m.day<limit).at(-1)
  const ends=list.map(c=>({id:c.id,first:c.measures[0],open:last(c,from)||c.measures[0],close:last(c,to)})),total=(key,of)=>sum(ends,e=>of(e[key]))
  const column=key=>({w:total(key,m=>m.w),e:total(key,m=>m.e),o:total(key,m=>m.o),s:total(key,m=>m.s),all:total(key,worth)})
  return {ends,open:column('open'),close:column('close'),capital:total('first',worth),before:between(ends.map(e=>[e.id,e.first,e.open])),during:between(ends.map(e=>[e.id,e.open,e.close])),
   // Before the first valuation of everyone, the opening is that first valuation.
   opened:ends.some(e=>e.open.day<from)?from:Math.min(...ends.map(e=>e.open.at)),closed:Math.max(...ends.map(e=>e.close.at)),unpriced:total('close',m=>m.u),missing:[...people.values()].filter(p=>!ends.some(e=>e.id===p.id))}
 }
 function cards(box,list){
  box.replaceChildren()
  for(const [name,value,detail,cls,full,about] of list){const el=node(box,'div','');if(cls)el.className=cls;const title=node(el,'p',t(name));if(about)title.append(info.point(about));const b=node(el,'b',value);if(full!=null){b.title=exact(full);node(b,'small','ISK')}node(el,'span',detail)}
 }
 // One line of a table: name, explanation, then amounts. Null: nothing to show. about: information point.
 function line(body,name,why,values,cls='',about){
  const tr=node(body,'tr','');tr.className=cls
  const th=node(tr,'th','');th.scope='row';const title=node(th,'b',name);if(about)title.append(info.point(about));if(why)node(th,'small',why)
  for(const v of values){const td=node(tr,'td',v==null?'—':minus(v));if(v!=null){td.title=exact(v);if(Math.round(v)<0)td.className='neg'}}
 }
 function heads(id,names){const row=$(id).tHead.rows[0];row.replaceChildren();row.hidden=!names.length;node(row,'td','');for(const n of names)node(row,'th',n).scope='col';const body=$(id).tBodies[0];body.replaceChildren();return body}
 const percent=v=>new Intl.NumberFormat(localeOf(lang),{style:'percent',maximumFractionDigits:1}).format(v).replace('-','−')
 const say=(box,list,cls='')=>{for(const x of list)if(x)node(box,'p',x).className=cls}
 const names=list=>list.map(p=>p.name).join(', ')
 // List of months, the latest first. The choice is shared by the screens that use it.
 function months(first){
  const pick=$('balanceMonth'),{floor,after,full}=tools(),chosen=pick.value,now=Date.now();pick.replaceChildren();pick.setAttribute('aria-label',t('Période'))
  for(let x=floor('month',first);x<=now;x=after('month',x)){const label=full('month',x);pick.prepend(new Option(label.charAt(0).toLocaleUpperCase(lang)+label.slice(1),x))}
  pick.value=chosen;if(pick.selectedIndex<0)pick.selectedIndex=0
 }
 function renderBalance(){
  const measured=[...own.values()].filter(c=>c.measures.length),box=$('balanceNote'),end=$('balanceEnd'),pick=$('balanceMonth'),{after}=tools();box.replaceChildren();end.replaceChildren()
  $('balanceBody').hidden=pick.hidden=!measured.length;$('balanceCards').replaceChildren()
  if(!measured.length){say(box,[t('Le bilan commence au prochain import : EMA enregistre alors la première valeur de vos avoirs.')]);drawn={balance:null};return}
  months(Math.min(...measured.map(c=>c.measures[0].day)))
  const from=+pick.value,to=after('month',from),s=sheet(from,to),{open:a,close:b,during:v,before:p}=s
  if(!s.ends.length){$('balanceBody').hidden=true;say(box,[t('Aucune valeur enregistrée pour cette période.')]);drawn={balance:null};return}
  const single=s.ends.every(e=>e.open===e.close)
  cards($('balanceCards'),[
   ['Valeur nette',minus(b.all),!single&&a.all?(b.all>=a.all?'+':'')+percent(b.all/a.all-1)+' · '+t('Depuis le').toLocaleLowerCase(lang)+' '+written(s.opened):t('Première mesure'),'',b.all,'worth'],
   ['Résultat de la période',minus(v.result),t('Commerce et autres activités'),v.result<0?'loss':'gain',v.result],
   ['Marge du commerce',v.sell?percent(v.trade/v.sell):'—',t('Résultat du commerce ÷ ventes')],
   ['Disponible tout de suite',b.all?percent(b.w/b.all):'—',t('Portefeuille ÷ total de l’actif'),'',null,'ready']])
  say(box,[single&&t('Première mesure')+' : '+moment(s.closed,eveTime)+'. '+t('Le résultat apparaîtra après les prochains imports.'),t('La valeur nette compte aussi les objets en vente et l’ISK bloqué dans les achats. Elle est donc plus élevée que la « Valeur totale » de la Synthèse.')])
  if(s.missing.length)say(box,[t('Pas encore mesuré')+' : '+names(s.missing)],'warn')
  const dates=[written(s.opened),written(s.closed)],average=t('Prix moyen de CCP')
  let body=heads('assetSide',dates)
  line(body,t('Stock'),average,[a.s,b.s]);line(body,t('Objets en vente'),t('Quantités restantes, prix moyen de CCP'),[a.o,b.o]);line(body,t('ISK bloqué dans les achats'),t('Garantie de vos ordres d’achat'),[a.e,b.e],'','locked');line(body,t('Portefeuille'),t('ISK disponible'),[a.w,b.w]);line(body,t('Total de l’actif'),'',[a.all,b.all],'sum')
  body=heads('sourceSide',dates)
  line(body,t('Capital de départ'),t('Vos avoirs à la première mesure'),[s.capital,s.capital]);line(body,t('Résultats précédents'),t('Accumulés avant la période'),[p.result,p.result]);line(body,t('Résultat de la période'),t('Repris du compte de résultat'),[null,v.result]);line(body,t('Apports et retraits'),t('Dons, échanges et PLEX'),[p.given,p.given+v.given])
  const gaps=[p.gap,p.gap+v.gap];if(gaps.some(x=>Math.abs(x)>=1))line(body,t('Écart non expliqué'),t('Données lues à des heures différentes ou absentes'),gaps,'','gap')
  line(body,t('Total du passif'),'',[a.all,b.all],'sum')
  body=heads('resultRows',[])
  line(body,t('Ventes'),t('Exécutions de la période'),[v.sell]);line(body,t('Achats'),t('Exécutions de la période'),[v.buy]);line(body,t('Variation du stock'),t('Stock et objets en vente, fin moins début'),[v.stock]);line(body,t('Frais et taxes de marché'),t('Prélèvements réels du journal'),[v.fee]);line(body,t('Résultat du commerce'),'',[v.trade],'sum')
  line(body,t('Autres revenus'),t('Missions, primes, contrats'),[v.more]);line(body,t('Autres dépenses'),t('Réparations, assurances, contrats'),[v.less]);line(body,t('Résultat de la période'),'',[v.result],'sum')
  say(end,[t('EMA ne voit pas les objets placés dans un contrat ou une production en cours, ni le coffre PLEX. Le stock est estimé au prix moyen de CCP : sa variation comprend aussi celle des prix.'),s.unpriced&&t('Lignes sans prix')+' : '+count(s.unpriced)])
  drawn={balance:{...s,ends:s.ends.length,missing:s.missing.length}}
 }
 // Wallet at the start of a day, from the journal. Null when that day was never read.
 function wallet(c,at){
  const person=people.get(c.id),known=person.known||[],last=known.at(-1)
  if(!last||person.balance==null)return null
  if(at>=last[1])return person.balance
  const part=known.find(([from,to])=>at>=from&&at<=to);if(!part)return null
  const inside=c.days.filter(d=>d.day>=part[0]&&d.day<=part[1]),before=inside.filter(d=>d.day<at).at(-1),next=inside.find(d=>d.day>=at)
  return before?before.b:next?next.a:part===last?person.balance:null
 }
 // Detail that suits a period, never coarser than the step chosen above the chart.
 function detail(base){
  if(!zoom)return base
  const days=(zoom.to-zoom.from)/day,order=['day','week','month','year'],fit=days<=31?'day':days<=190?'week':days<=800?'month':'year'
  return order[Math.min(order.indexOf(base),order.indexOf(fit))]
 }
 function cash(step){
  const {floor,after}=tools(),now=Date.now(),list=[...own.values()],columns=[]
  if(!rows.length)return columns
  const first=zoom?zoom.from:rows.reduce((v,r)=>Math.min(v,r.at),now),limit=zoom?Math.min(now,zoom.to-1):now,starts=[]
  for(let x=floor(step,first);x<=limit;x=after(step,x))starts.push(x)
  // A zoom cuts its first and last columns at its own limits.
  for(const start of zoom?starts:starts.slice(-most)){
   const from=zoom?Math.max(start,zoom.from):start,to=zoom?Math.min(after(step,start),zoom.to):after(step,start),v=flows(r=>r.at>=from&&r.at<to),ends=[from,Math.min(to,now)].map((at,i)=>{const all=list.map(c=>i&&to>now?people.get(c.id).balance??null:wallet(c,at));return all.some(x=>x==null)?null:sum(all,x=>x)})
   const whole=ends[0]!=null&&ends[1]!=null
   // A purchase paid from the ISK already blocked: depending on the journal it has its own entry or none.
   // In an incomplete period, only the days whose journal was read count: before them, a purchase would be taken twice.
   const read=(id,at)=>(people.get(id).known||[]).some(([a,b],i,all)=>at>=a&&(at<=b||i===all.length-1)),inside=whole?v:flows(r=>r.at>=from&&r.at<to&&read(r.id,r.at))
   const paid=sum(list,c=>sum(c.days.filter(d=>d.day>=from&&d.day<to&&(whole||read(c.id,d.day))),d=>d.o||0))
   v.held=whole||list.some(c=>(people.get(c.id).known||[]).some(([a,b])=>a<to&&b>=from))?inside.held+Math.max(0,-(inside.buy+inside.plexBuy)+paid):null
   v.in=v.sell+v.more;v.out=v.buy+v.fee+v.less;v.other=v.held+v.gift+v.plex+v.own
   columns.push({from,to,open:to>now,begin:ends[0],end:ends[1],whole,...v,gap:whole?ends[1]-ends[0]-v.in-v.out-v.other:null})
  }
  return columns
 }
 function renderCash(){
  const step=detail($('cashStep').value),columns=cash(step),box=$('cashNote'),{full}=tools();box.replaceChildren()
  $('cashBody').hidden=!columns.length;$('cashCards').replaceChildren()
  drawn={cash:columns,step,zoom}
  $('cashReset').hidden=!zoom;$('cashSpan').textContent=zoom?written(zoom.from)+' – '+written(Math.min(zoom.to-1,Date.now())):columns.length>1?t('Glissez sur le graphique pour zoomer sur une période.'):''
  if(!columns.length){say(box,[t('Aucun mouvement enregistré')]);return}
  const whole=columns.filter(c=>c.whole),known=[...people.values()].filter(p=>p.balance!=null),balance=sum(known,p=>p.balance),since=zoom?$('cashSpan').textContent:t('Depuis le')+' '+written(columns[0].from),total=k=>sum(columns,c=>c[k]),change=whole.length?whole.at(-1).end-whole[0].begin:null
  cards($('cashCards'),[
   ['Solde actuel',known.length?minus(balance):'—',t('Portefeuille réel au dernier import'),'',known.length?balance:null],
   ['Encaissé',minus(total('in')),since,'',total('in')],['Dépensé',minus(total('out')),since,'',total('out')],
   ['Évolution du solde',change==null?'—':(change>0?'+':'')+minus(change),whole.length?zoom&&whole.length===columns.length?since:t('Depuis le')+' '+written(whole[0].from):t('Solde de départ inconnu'),change==null?'':change<0?'loss':'gain',change]])
  if(whole.length<columns.length)say(box,[t('Périodes incomplètes : EMA n’en connaît que les ventes, les achats et les frais. Les soldes et les autres mouvements sont enregistrés depuis la première lecture complète du journal.')])
  const body=heads('cashRows',[...columns.map(c=>{const x=full(step,c.from);return x.charAt(0).toLocaleUpperCase(lang)+x.slice(1)+(c.open?' · '+t('en cours'):'')+(c.whole?'':' · '+t('incomplet'))}),t('Total')])
  const put=(name,why,k,cls)=>line(body,t(name),why&&t(why),[...columns.map(c=>c[k]),total(k)],cls),seen=k=>columns.some(c=>Math.abs(c[k]||0)>=1)
  line(body,t('Solde de départ'),'',[...columns.map(c=>c.begin),columns[0].begin],'sum')
  put('Ventes','Exécutions de la période','sell');put('Autres revenus','Missions, primes, contrats','more');put('Total encaissé','','in','sum')
  put('Achats','Exécutions de la période','buy');put('Frais et taxes de marché','Prélèvements réels du journal','fee');put('Autres dépenses','Réparations, assurances, contrats','less');put('Total dépensé','','out','sum')
  put('ISK bloqué dans les achats','Bloqué (−) ou libéré (+)','held');put('Dons et échanges','Avec d’autres joueurs ou une corporation','gift');put('PLEX','Achats et ventes de PLEX','plex')
  if(seen('own'))put('Transferts entre vos personnages','','own')
  put('Total des autres mouvements','','other','sum')
  if(seen('gap'))put('Écart non expliqué','Données lues à des heures différentes ou absentes','gap')
  line(body,t('Solde de fin'),'',[...columns.map(c=>c.end),columns.at(-1).end],'sum')
  chart(columns,step)
  // The latest period first in view.
  const wrap=$('cashRows').parentElement;if(opened){wrap.scrollLeft=wrap.scrollWidth;opened=false}
 }
 // Balance scale: close to its values, or its changes would not show beside a large wallet. From zero when the values are close to it.
 function near(values){
  const least=Math.min(...values),high=Math.max(...values),room=Math.max(high-least,Math.abs(high)*1e-4,1)
  if(least>=0&&least<high/2)return [0,high]
  const middle=(least+high)/2;return [middle-room*.55,middle+room*.55]
 }
 // Scale of the balance on the lines already drawn for the bars: the same number of intervals, in round steps.
 function beside([low,high],count){
  for(let power=10**Math.floor(Math.log10((high-low)/count));;power*=10)for(const m of [1,2,2.5,5]){
   const size=m*power,first=Math.floor(low/size+1e-9)*size
   if(first+size*count>=high)return Array.from({length:count+1},(_,i)=>first+size*i)
  }
 }
 // One chart, two scales: money in and out as bars on the left, the balance as a line on the right.
 function chart(columns,step){
  const box=$('cashChart'),{put,scale,marks,mark,full}=tools(),room=getComputedStyle(box),width=box.clientWidth-parseFloat(room.paddingLeft)-parseFloat(room.paddingRight);box.replaceChildren();area=drag=null;if(!width)return
  const ends=columns.map(c=>c.end).filter(v=>v!=null),flow=columns.flatMap(c=>[c.in,c.out]),bottom=26,svg=put(box,'svg',{width,height:10,role:'img','aria-labelledby':'cashTitle'})
  const ticks=scale(Math.min(0,...flow),Math.max(0,...flow)),others=ends.length?beside(near(ends),ticks.length-1):[]
  const write=(names,cls,anchor)=>names.map(n=>put(svg,'text',{class:cls,'text-anchor':anchor},n)),widest=list=>Math.max(0,...list.map(e=>e.getBBox().width))
  const names=write(marks(ticks),'bars','end'),worths=write(others.length?marks(others):[],'worth','start')
  const left=Math.ceil(Math.max(34,widest(names))+16),right=others.length?Math.ceil(widest(worths)+16):14
  const one=put(svg,'text',{class:'name',x:8},t('Encaissé et dépensé')),two=ends.length?put(svg,'text',{class:'name worth',x:width-8,'text-anchor':'end'},t(others[0]===0?'Solde de fin':'Solde de fin · échelle qui ne part pas de zéro')):null
  // Side by side when there is room, otherwise one above the other.
  const apart=two&&one.getBBox().width+two.getBBox().width+40>width,top=apart?50:32,tall=200,height=top+tall+bottom
  svg.setAttribute('height',height);one.setAttribute('y',apart?34:16);two?.setAttribute('y',16)
  const y=v=>top+(ticks.at(-1)-v)/(ticks.at(-1)-ticks[0])*tall,worth=v=>top+(others.at(-1)-v)/(others.at(-1)-others[0])*tall
  ticks.forEach((v,i)=>{put(svg,'line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:v?'#1e3047':'#6d88a6'});names[i].setAttribute('x',left-8);names[i].setAttribute('y',y(v)+4)})
  worths.forEach((e,i)=>{e.setAttribute('x',width-right+8);e.setAttribute('y',worth(others[i])+4)})
  const w=(width-left-right)/columns.length,bar=Math.min(w*.6,110),x=i=>left+w*(i+.5)
  const every=Math.ceil((['month','year'].includes(step)?64:46)/w),shape={y:top,height:tall}
  // Under the columns: the period being chosen.
  area={left,w,columns,base:$('cashStep').value,mark:put(svg,'rect',{x:0,width:0,...shape,fill:'#7de0fc',opacity:.2,class:'chosen'})}
  columns.forEach((c,i)=>{
   for(const [v,fill,cls] of [[c.in,'#64e3bb','in'],[c.out,'#7db0ff','out']])if(v)put(svg,'rect',{x:x(i)-bar/2,y:Math.min(y(0),y(v))+(v<0?1:0),width:bar,height:Math.max(.8,Math.abs(y(0)-y(v))-1),rx:3,fill,class:cls,...(c.open?{opacity:.62}:{})})
   if((columns.length-1-i)%every===0)put(svg,'text',{x:i===columns.length-1&&w<50?width-right:x(i),y:height-8,'text-anchor':i===columns.length-1&&w<50?'end':'middle'},mark(step,c.from))
  })
  if(ends.length){
   const at=i=>x(i).toFixed(1)+' '+worth(columns[i].end).toFixed(1)
   for(let i=1;i<columns.length;i++)if(columns[i].end!=null&&columns[i-1].end!=null)for(const [stroke,size] of [['#0d1828',5],['#fff',2.2]])put(svg,'path',{d:'M'+at(i-1)+'L'+at(i),fill:'none',stroke,'stroke-width':size,...(columns[i].open?{'stroke-dasharray':'4 4'}:{})})
   columns.forEach((c,i)=>{if(c.end!=null)put(svg,'circle',{cx:x(i),cy:worth(c.end),r:w<14?3:4.5,fill:'#fff',stroke:'#0d1828','stroke-width':1.5})})
  }
  columns.forEach((c,i)=>{
   const zone=put(svg,'rect',{x:left+w*i,width:w,...shape,fill:'transparent'})
   put(zone,'title',{},[full(step,c.from),t('Encaissé')+' : '+minus(c.in),t('Dépensé')+' : '+minus(c.out),t('Solde de fin')+' : '+(c.end==null?'—':minus(c.end))].join('\n'))
  })
 }
 // Drag over the chart: whole columns are taken, then shown in more detail.
 function pointed(e){const x=e.clientX-$('cashChart').querySelector('svg').getBoundingClientRect().left;return Math.max(0,Math.min(area.columns.length-1,Math.floor((x-area.left)/area.w)))}
 function show(){const [a,b]=[drag.a,drag.b].sort((x,y)=>x-y);area.mark.setAttribute('x',area.left+a*area.w);area.mark.setAttribute('width',drag.moved?(b-a+1)*area.w:0);return [a,b]}
 function drop(){if(!drag)return;drag=null;area?.mark.setAttribute('width',0)}
 function choosePeriod(){
  const box=$('cashChart')
  box.onpointerdown=e=>{if(!area||area.columns.length<2||e.button)return;drag={a:pointed(e),b:pointed(e),x:e.clientX,moved:false};box.setPointerCapture(e.pointerId)}
  box.onpointermove=e=>{if(!drag)return;drag.moved||=Math.abs(e.clientX-drag.x)>6;drag.b=pointed(e);show()}
  box.onpointercancel=drop
  box.onpointerup=()=>{
   if(!drag)return
   const [a,b]=show(),{moved}=drag,list=area.columns,before=zoom,step=drawn.step;drop()
   if(!moved)return
   zoom={from:list[a].from,to:list[b].to};uses.add('zoom')
   // Everything taken and nothing more to show: the view stays.
   if(b-a+1===list.length&&detail($('cashStep').value)===step){zoom=before;return}
   opened=true;render(people)
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape')drop()})
  $('cashReset').onclick=()=>{zoom=null;opened=true;render(people)}
 }
 function render(chosen){
  people=chosen
  const waiting=$('financeWait'),ready=!!book.ledger;waiting.hidden=ready
  for(const id of ['balance','treasury','centres','gains','forecast'])$(id).hidden=!ready||screen!==id
  $('balanceMonth').hidden=!['balance','centres'].includes(screen);$('centreBy').hidden=screen!=='centres';$('horizon').hidden=screen!=='forecast';$('gainPeriod').hidden=screen!=='gains';$('cashStep').hidden=screen!=='treasury'
  if(!ready){$('balanceMonth').hidden=true;waiting.textContent=t(book.ledgerFailed?'Connexion impossible':'En cours…');return}
  gather();if(screen==='balance')renderBalance();else if(screen==='treasury')renderCash();else if(screen==='gains')gains.show(people);else profit.show(people)
 }
 async function load(){
  if(book.ledger||book.ledgerAsked)return
  const own=book;own.ledgerAsked=true
  try{
   const all=await api('ledger')
   for(let next=all.next;next!=null;){const part=await api('ledger',{from:next});for(const m of part.moves)all.moves.push(m);next=part.next}
   own.ledger=all
  }catch{own.ledgerFailed=true;setTimeout(()=>{own.ledgerAsked=own.ledgerFailed=false},15000)}
  if(book===own&&profile&&onFinance.includes(screen))renderBook()
 }
 document.addEventListener('DOMContentLoaded',()=>{
  $('balanceMonth').onchange=()=>renderBook();$('cashStep').onchange=()=>{zoom=null;opened=true;render(people)};choosePeriod()
  new ResizeObserver(([e])=>{const now=Math.round(e.contentRect.width);if(now&&now!==widths){widths=now;if(drawn?.cash?.length&&book?.ledger&&screen==='treasury')chart(drawn.cash,drawn.step)}}).observe($('cashChart'))
 })
 return {
  show(chosen){load();render(chosen)},entered(){opened=true;zoom=null},load,
  clear(){people=own=drawn=zoom=area=drag=null;rows=[];profit.clear();gains.clear();for(const id of ['balanceCards','balanceNote','balanceEnd','balanceMonth','cashCards','cashNote','cashChart','cashSpan'])$(id).replaceChildren();for(const id of ['assetSide','sourceSide','resultRows','cashRows']){$(id).tHead.rows[0].replaceChildren();$(id).tBodies[0].replaceChildren()}},
  // For the checks: what is drawn.
  state:()=>drawn,plot:()=>area&&{left:area.left,w:area.w},
  // Shared with the screens of profit.js. total: all the chosen wallets at the start of a day, null when one is unknown.
  kit:{beside,cards,minus,percent,say,heads,line,written,months,total(at){const all=[...own.values()].map(c=>wallet(c,at));return all.some(x=>x==null)?null:sum(all,x=>x)}}
 }
})()
