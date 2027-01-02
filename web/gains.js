// Profit per item, on what was really sold: sales, less the purchase cost and the fees. No forecast, no open order, no unsold stock.
// Same sales, same costs and same fees as the profit centres (study in profit.js), so both screens give the same total.
const gains=(()=>{
 const day=86400000,plex=44992
 let people=null,state={},view={order:['profit',-1]},seen=null
 const kit=()=>finance.kit,minus=v=>kit().minus(v)
 function from(){
  const x=$('gainPeriod').value,{floor}=analysis.tools
  return x===''?-Infinity:['month','year'].includes(x)?floor(x,Date.now()):Date.now()-x*day
 }
 // sure: what counts, the part of the sales whose purchase was seen. lost: value of the other part. rest: fees of what was not sold, by item.
 function items(start,end){
  const {sales,fees}=profit.study(),inside=x=>x.at>=start&&x.at<end&&people.has(x.id),rows=new Map(),sellers=new Map(),shared=new Map(),rest=new Map(),part=(r,kind,v)=>{r.fee+=v;r.fees[kind]=(r.fees[kind]||0)+v},plus=(map,k,v)=>map.set(k,(map.get(k)||0)+v)
  for(const s of sales)if(inside(s)){
   if(!rows.has(s.type))rows.set(s.type,{type:s.type,all:0,units:0,sure:0,lost:0,cost:0,fee:0,fees:{}})
   if(!sellers.has(s.id))sellers.set(s.id,{all:0,sure:0,types:new Map()})
   const r=rows.get(s.type),p=sellers.get(s.id),sure=s.value*s.known
   r.all+=s.quantity;r.units+=Math.round(s.quantity*s.known);r.sure+=sure;r.lost+=s.value-sure;r.cost+=s.cost;p.all+=s.value;p.sure+=sure;plus(p.types,s.type,sure)
  }
  // As in the profit centres: the fees of a sale with an unknown cost are left out, else the share of the character's period.
  let left=0
  for(const f of fees)if(inside(f)){
   const p=sellers.get(f.id),v=f.amount*(f.known??(p?.all?p.sure/p.all:1));left+=f.amount-v
   if(f.type==null)plus(shared,f.id,v);else if(rows.get(f.type)?.sure>0)part(rows.get(f.type),f.kind,v);else plus(rest,f.type,v)
  }
  // Price changes: CCP does not name the order. They are shared among what the character sold, by value.
  for(const [id,v] of shared){const p=sellers.get(id);if(p?.sure>0)for(const [type,x] of p.types)part(rows.get(type),'shared',v*x/p.sure);else plus(rest,null,v)}
  for(const r of rows.values())r.profit=r.sure>0?r.sure-r.cost+r.fee:null
  return {rows:[...rows.values()],rest,left}
 }
 // A known cost under 1 ISK keeps its decimals: it must not read as nothing paid.
 const paidIn=v=>v>0&&v<1?exact(v):minus(v)
 const cls=v=>v<0?'neg':'',money=v=>v==null?'—':[minus(v),cls(Math.round(v)),exact(v).replace('-','−')+' ISK'],unit=v=>v==null?'—':[Math.abs(v)<100?exact(v).replace('-','−'):minus(v),cls(v),exact(v).replace('-','−')+' ISK']
 const partly=x=>x.profit!=null&&x.lost>.5,approx=x=>partly(x)?'≈\u00a0':''
 const signed=v=>(v>=.005?'+':'')+unit(v)[0],back=x=>x.cost>0?x.profit/x.cost:null,whole=v=>new Intl.NumberFormat(localeOf(lang),{style:'percent',maximumFractionDigits:0,signDisplay:'never'}).format(v),share=v=>(v>=.005?'+':v<=-.005?'−':'')+whole(v),onCost=v=>v==null?'':t('{n} sur l’achat').replace('{n}',share(v))
 const date=at=>zone.date(at,{day:lang==='is'?'2-digit':'numeric',month:lang==='is'?'2-digit':'short',...(Date.now()-at>300*day?{year:'2-digit'}:{})})
 // Where a figure comes from: one window, a view for the item, then one for each figure. The list under it stays as it was.
 function open(type,about='item'){
  seen={type,about};for(const key of ['gainCosts','gainSteps','gainSales','gainOthers'])pages.first(key)
  draw();if(!$('gainBox').open)$('gainBox').showModal();$('gainBox').scrollTop=0;$('gainBack').hidden?$('gainClose').focus():$('gainBack').focus()
 }
 function draw(){
  const box=$('gainView'),x=state.list?.find(i=>i.type===seen.type),{about}=seen,sum=['buy','sell','fee'].includes(about);box.replaceChildren()
  if(about!=='rest'&&!x){$('gainBox').close();return}
  $('gainBack').hidden=!sum;$('gainName').replaceChildren(about==='rest'?t('Frais sans vente'):sum?t({buy:'Prix d’achat moyen',sell:'Prix de vente moyen',fee:'Frais et taxes'}[about])+' · '+x.name:x.name+' ');if(about==='item')$('gainName').append(copyButton(x.name))
  const part=title=>{const e=node(box,'div','');e.className='gainPart';if(title)node(e,'h3',title);return e}
  const top=(text,value,cls='',under='')=>{const e=part();node(e,'p',text);node(e,'b',value).className='top '+cls;if(under)node(e,'p',under).className=cls}
  // One line of a sum. to: the view that explains the figure.
  const row=(e,name,value,to,cls='')=>{const l=node(e,'div','');l.className='gainLine '+cls;node(l,'span',name);if(to){const b=node(l,'button',value,()=>open(x.type,to));b.type='button';b.className='link'}else node(l,'b',value)}
  const step=(e,title,chip,lines,cls='')=>{const l=node(e,'div','');l.className='gainStep '+cls;node(l,'b',title);node(l,'em',chip);for(const v of lines)if(v)node(l,'small',v)}
  // The latest lines, told in the order of time.
  const told=(e,key,list,write)=>{const more=document.createElement('div');for(const v of pages.show(more,key,[...list].reverse(),draw).reverse())write(v);e.append(more)}
  const one=v=>unit(v)[0],isk=v=>one(v)+' ISK',known=x&&x.profit!=null
  if(about==='rest'){
   const {others,waiting}=state;top(t('Frais payés pendant la période pour des objets qui n’ont pas été vendus, ou pour du PLEX.'),minus(waiting)+' ISK','neg')
   const e=part(t('D’où vient ce chiffre')),more=document.createElement('div');for(const [name,v] of pages.show(more,'gainOthers',others,draw))row(e,name,minus(v));e.append(more);return
  }
  if(about==='item'){
   top(t('Bénéfice réalisé')+' · × '+count(x.sold)+' · '+$('gainPeriod').selectedOptions[0].text,known?approx(x)+(x.profit>0?'+':'')+minus(x.profit)+' ISK':t('Achat inconnu'),known?cls(Math.round(x.profit))||'won':'',known?onCost(back(x)):'')
   const e=part(t('Le calcul pour une unité'));row(e,t('Vendu, en moyenne'),one(x.sell/x.sold),'sell')
   if(known){
    row(e,t('Acheté, en moyenne'),'− '+one(x.cost/x.sold),'buy');row(e,t('Frais et taxes'),Math.abs(x.fee)<.005?'0':'− '+one(-x.fee/x.sold),'fee');row(e,t('Gain sur chacun'),signed(x.each),null,'sum '+(cls(x.each)||'won'))
    const ratio=back(x);if(ratio!=null){const p=part(t('Le pourcentage'));row(p,t('Gain sur chacun'),signed(x.each));row(p,t('Prix d’achat moyen'),one(x.cost/x.sold));row(p,one(x.each)+' ÷ '+one(x.cost/x.sold),share(ratio),null,'sum');node(p,'p',t(ratio<0?'Pour 100 ISK mis à l’achat, vous en avez perdu {n}, une fois les frais payés.':'Pour 100 ISK mis à l’achat, vous en avez gagné {n}, une fois les frais payés.').replace('{n}',Math.abs(ratio*100).toLocaleString(localeOf(lang),{maximumFractionDigits:Math.abs(ratio)<.01?2:0,useGrouping:'always'})))}
   }
   node(box,'p',t('Choisissez un chiffre en bleu pour voir d’où il vient.'))
   if(x.lost>.5)node(box,'p',t('Ventes sans achat connu')+' : '+minus(x.lost)+' ISK. '+t('Non comptées dans le bénéfice')+'.')
   return
  }
  const steps=profit.story(x.type),start=from(),mine=steps.filter(s=>!s.r.buy&&s.at>=start&&people.has(s.r.character)),name=id=>all().find(c=>c.id===id)?.name||''
  if(about==='fee'){
   top(t('Les frais de chaque unité vendue, en moyenne.'),isk(-x.fee/x.sold));const e=part(t('D’où vient ce chiffre')),names={transaction_tax:'Taxes de vente',brokers_fee:'Frais pour placer les ordres',shared:'Part des changements de prix'}
   for(const [kind,v] of Object.entries(x.fees).sort((a,b)=>a[1]-b[1]))row(e,t(names[kind]||feeNames[kind]||kind),minus(-v))
   row(e,minus(-x.fee)+' ÷ '+count(x.sold),one(-x.fee/x.sold),null,'sum');node(box,'p',t('Ce sont les montants réels du journal de CCP. CCP ne dit pas quel objet concerne un changement de prix : EMA partage donc ces frais entre les objets vendus par le même personnage.'));return
  }
  if(about==='sell'){
   top(t('Le prix de vente de chaque unité, en moyenne, avant les frais.'),isk(x.sell/x.sold));const e=part(t('D’où vient ce chiffre'));row(e,t('Total des ventes'),minus(x.sell));row(e,t('Vendus'),count(x.sold));row(e,minus(x.sell)+' ÷ '+count(x.sold),one(x.sell/x.sold),null,'sum')
   if(known&&x.lost>.5)node(e,'p',t('Seules les unités dont EMA connaît l’achat sont comptées.'))
   const list=part(t('Vos ventes, une par une'));told(list,'gainSales',mine,s=>{const paid=s.n?s.cost/s.n:null;step(list,date(s.at)+' · × '+count(s.r.total),one(s.r.price),[phone.hubName(s.r.location)+' · '+name(s.r.character),paid==null?t('Achat inconnu'):t('Prix d’achat moyen')+' : '+one(paid)+' · '+t('Gain avant les frais')+' : '+signed(s.r.price-paid),s.n&&s.n<s.r.total&&t('Achat inconnu')+' : × '+count(s.r.total-s.n)],s.n?'':'weak')});return
  }
  // The cost of a sale is the average on that day. Sales that follow each other at the same average make one line.
  top(t('Ce que chaque unité vendue vous avait coûté, en moyenne.'),isk(x.cost/x.sold));const e=part(t('D’où vient ce chiffre')),groups=[]
  for(const s of mine)if(s.n){const paid=s.cost/s.n,g=groups.at(-1);if(g&&Math.abs(g.paid-paid)<=1e-9*paid){g.n+=s.n;g.cost+=s.cost;g.to=s.at}else groups.push({paid,n:s.n,cost:s.cost,at:s.at,to:s.at})}
  told(e,'gainCosts',groups,g=>row(e,[...new Set([date(g.at),date(g.to)])].join(' → ')+' · '+count(g.n)+' × '+one(g.paid),paidIn(g.cost)));row(e,paidIn(x.cost)+' ÷ '+count(x.sold),one(x.cost/x.sold),null,'sum')
  const list=part(t('Comment la moyenne a évolué'));node(list,'p',t('Chaque achat change la moyenne, une vente ne la change pas. Tous vos personnages sont réunis, et les achats d’avant la période comptent aussi.'))
  told(list,'gainSteps',steps,s=>{const {r,was,now}=s,left=t('Il en reste')+' : '+count(now.n),mean=h=>one(h.v/h.n)
   if(r.buy)step(list,date(s.at)+' · '+t('Achat')+' × '+count(r.total),t('Prix moyen')+' : '+mean(now),[t('Prix unitaire')+' : '+one(r.price)+' · '+left,was.n&&Math.abs(was.v/was.n-r.price)>.005&&'('+count(was.n)+' × '+mean(was)+' + '+count(r.total)+' × '+one(r.price)+') ÷ '+count(now.n)])
   else step(list,date(s.at)+' · '+t('Vente')+' × '+count(r.total),s.n?t('Prix moyen')+' : '+one(s.cost/s.n):t('Achat inconnu'),[left,s.n&&s.n<r.total&&t('Achat inconnu')+' : × '+count(r.total-s.n)],'weak')})
 }
 function render(){
  const {cards,say}=kit(),{rows,rest,left}=items(from(),Infinity),types=assetTypes(),typed=plain($('gainFind').value).split(/\s+/).filter(Boolean)
  const all=rows.map(r=>{
   const i=types.get(r.type),none=r.profit==null
   return {...r,name:i?.name||'#'+r.type,cat:i?.cat??0,category:i?.category||'',sold:none?r.all:r.units,sell:none?r.lost:r.sure,...none?{cost:null,fee:null}:{},each:none||!r.units?null:r.profit/r.units,margin:none?null:back(r)}
  })
  const cats=[...new Map(all.map(x=>[x.cat,{id:x.cat,name:x.category}])).values()].sort((a,b)=>textSort(a.name,b.name));choices('gainCategory',cats,cats)
  const fits=(name,cat)=>(!picked.gainCategory||picked.gainCategory.has(cat))&&typed.every(w=>plain(name).includes(w)),list=all.filter(x=>fits(x.name,x.cat)),known=list.filter(x=>x.profit!=null),sum=(of,from=known)=>from.reduce((v,x)=>v+of(x),0)
  const filtered=!!picked.gainCategory||typed.length>0,waiting=[...rest].reduce((v,[type,x])=>{const i=type!=null&&types.get(type);return v+(!filtered||i&&fits(i.name,i.cat)?x:0)},0)
  const fee=sum(x=>x.fee)+waiting,sell=sum(x=>x.sell),total=sum(x=>x.profit)+waiting,cost=sum(x=>x.cost),lost=sum(x=>x.lost,list),best=known.filter(x=>x.profit>0).sort((a,b)=>b.profit-a.profit)[0],losses=known.filter(x=>x.profit<0)
  const others=[...rest].filter(([type,v])=>Math.abs(v)>=.5&&(!filtered||type!=null&&types.get(type)&&fits(types.get(type).name,types.get(type).cat))).map(([type,v])=>[type==null?t('Part des changements de prix'):types.get(type)?.name||'#'+type,v]).sort((a,b)=>a[1]-b[1])
  state={list,total,waiting,lost,left,fee,sell,cost,others}
  cards($('gainCards'),[
   ['Bénéfice réalisé',minus(total),cost>0?onCost(total/cost):'',(total<0?'loss':'gain')+' widest',total,'realised'],
   // The other cards are there only when they have something to say.
   best&&['Meilleur objet',best.name,approx(best)+'+'+minus(best.profit)+' ISK','best'],
   losses.length&&['Vendus à perte',count(losses.length),minus(sum(x=>x.profit,losses))+' ISK','loss'],
   lost>.5&&['Ventes sans achat connu',minus(lost),t('Non comptées dans le bénéfice'),'',lost,'unseen']].filter(Boolean))
  if(sell>0)node($('gainCards').firstChild,'span',t('Vous avez vendu pour {ventes} ISK. Ces objets vous avaient coûté {achats} ISK, et les frais {frais} ISK.').replace('{ventes}',()=>minus(sell)).replace('{achats}',()=>paidIn(cost)).replace('{frais}',()=>minus(-fee)))
  const note=$('gainNote'),end=$('gainEnd');note.replaceChildren();end.replaceChildren()
  say(note,feeGaps(sold(from()),people).map(([x,late])=>x+'. '+t(late?'Avant cette date, les frais manquent et le bénéfice est trop haut.':'Sans frais connus, le bénéfice est trop haut.')),'warn')
  $('gainEmpty').hidden=list.length>0;$('gainEmpty').textContent=t(rows.length?'Aucun résultat avec ces filtres':'Aucune vente sur cette période');$('gainRows').hidden=!list.length
  // On a phone the table has no header: its information points are here.
  const points=$('gainPoints');points.replaceChildren();points.hidden=!phone.on()||!list.length
  for(const [name,key] of [['Coût d’achat','bought'],['Frais et taxes','charged'],['Gain sur l’achat','margin']])node(points,'span',t(name)).append(info.point(key))
  // What has no known purchase stays last, whatever the order.
  const line=(name,under,x)=>({name:t(name),under,sold:null,sell:null,cost:null,each:null,margin:null,...x})
  // A figure of the table opens the view that explains it.
  const link=(v,x,about)=>{const [text,colour,title]=[].concat(v);return text==='—'||x.type==null&&!(x.rest&&about==='fee')?v:['',colour,title,td=>{const b=node(td,'button',text,()=>open(x.type,x.rest?'rest':about));b.type='button';b.className='link'}]}
  worth.table('gainRows',view,[['name','Objet'],['sold','Vendus',x=>x.sold==null?'—':[count(x.sold),'',partly(x)?t('Ventes sans achat connu')+' : '+count(x.all-x.units):'']],['sell','Total des ventes',x=>link(money(x.sell),x,'sell')],['cost','Coût d’achat',x=>link(x.cost==null?'—':[paidIn(x.cost),'',exact(x.cost)+' ISK'],x,'buy'),'bought'],['fee','Frais et taxes',x=>link(money(x.fee==null?null:-x.fee),x,'fee'),'charged'],
   ['profit','Bénéfice',x=>x.profit==null?'—':[approx(x)+minus(x.profit),'gained '+cls(Math.round(x.profit)),exact(x.profit).replace('-','−')+' ISK']],['each','Gain sur chacun',x=>unit(x.each)],['margin','Gain sur l’achat',x=>x.margin==null?'':[share(x.margin),cls(x.margin)],'margin']],list,
   {again:render,copy:true,open:x=>open(x.type),hint:t('Voir le calcul'),last:x=>x.profit==null,tone:x=>x.profit==null?'weak':'plain',under:x=>x.under??[x.category,x.profit==null&&t('Achat inconnu')].filter(Boolean).join(' · '),
    rest:Math.abs(waiting)<.5?null:line('Frais sans vente',t('Objets non vendus pendant la période, ou PLEX'),{rest:true,fee:waiting,profit:waiting}),
    total:line('Total',lost>.5?t('Sans les ventes dont l’achat est inconnu'):'',{sell,cost,fee,profit:total,margin:cost>0?total/cost:null}),
    small:x=>['× '+count(x.sold)+(x.profit==null?'':' · '+t('Gain sur chacun')+' : '+(Math.abs(x.each)<1e4?signed(x.each):(x.each>0?'+':'')+analysis.tools.short(x.each).replace('-','−'))),x.profit==null?'—':approx(x)+minus(x.profit),x.profit==null?t('Achat inconnu'):onCost(x.margin),x.profit<0?'neg':'']})
  if(phone.on()&&Math.abs(waiting)>=.5){const [a,c]=tapLine($('gainRows'),t('Frais sans vente'),()=>open(null,'rest')).querySelectorAll(':scope>span');node(a,'small',t('Objets non vendus pendant la période, ou PLEX'));node(c,'b',minus(waiting)).className=cls(waiting);node(c,'small','ISK')}
  if(list.length)say(end,[t('Ouvrez un objet ou un chiffre pour voir d’où il vient.')])
  if(left<-.5)say(end,[t('Frais des ventes sans achat connu, non comptés')+' : '+minus(-left)+' ISK.'])
  say(end,[t('Le PLEX n’est pas compté.')])
 }
 const sold=start=>book.rows.filter(r=>r.mode==='trades'&&!r.buy&&r.type!==plex&&Date.parse(r.date)>=start)
 document.addEventListener('DOMContentLoaded',()=>{$('gainPeriod').onchange=()=>{pages.first('gainRows');renderBook()}
  const box=$('gainBox');$('gainClose').onclick=()=>box.close();$('gainBack').onclick=()=>open(seen.type);box.onclick=e=>{if(e.target===box)box.close()};box.onclose=()=>$('gainView').replaceChildren()
  addEventListener('hashchange',()=>{if(box.open)box.close()})})
 return {
  open,show(chosen){people=chosen;render()},
  clear(){if($('gainBox').open)$('gainBox').close();people=null;state={};seen=null;view={order:['profit',-1]};$('gainPeriod').value='30';for(const id of ['gainCards','gainNote','gainEnd','gainRows','gainRowsMore','gainPoints'])$(id).replaceChildren()},
  // For the checks: what is drawn.
  state:()=>state}
})()
