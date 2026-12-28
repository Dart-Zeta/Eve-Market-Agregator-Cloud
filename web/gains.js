// Profit per item, on what was really sold: sales, less the purchase cost and the fees. No forecast, no open order, no unsold stock.
// Same sales, same costs and same fees as the profit centres (study in profit.js), so both screens give the same total.
const gains=(()=>{
 const day=86400000,plex=44992
 let people=null,state={},view={order:['profit',-1]}
 const kit=()=>finance.kit,minus=v=>kit().minus(v)
 function from(){
  const x=$('gainPeriod').value,{floor}=analysis.tools
  return x===''?-Infinity:['month','year'].includes(x)?floor(x,Date.now()):Date.now()-x*day
 }
 // sure: what counts, the part of the sales whose purchase was seen. lost: value of the other part. rest: fees of what was not sold, by item.
 function items(start,end){
  const {sales,fees}=profit.study(),inside=x=>x.at>=start&&x.at<end&&people.has(x.id),rows=new Map(),sellers=new Map(),shared=new Map(),rest=new Map(),plus=(map,k,v)=>map.set(k,(map.get(k)||0)+v)
  for(const s of sales)if(inside(s)){
   if(!rows.has(s.type))rows.set(s.type,{type:s.type,all:0,units:0,sure:0,lost:0,cost:0,fee:0})
   if(!sellers.has(s.id))sellers.set(s.id,{all:0,sure:0,types:new Map()})
   const r=rows.get(s.type),p=sellers.get(s.id),sure=s.value*s.known
   r.all+=s.quantity;r.units+=Math.round(s.quantity*s.known);r.sure+=sure;r.lost+=s.value-sure;r.cost+=s.cost;p.all+=s.value;p.sure+=sure;plus(p.types,s.type,sure)
  }
  // As in the profit centres: the fees of a sale with an unknown cost are left out, else the share of the character's period.
  let left=0
  for(const f of fees)if(inside(f)){
   const p=sellers.get(f.id),part=f.known??(p?.all?p.sure/p.all:1),v=f.amount*part;left+=f.amount-v
   if(f.type==null)plus(shared,f.id,v);else if(rows.get(f.type)?.sure>0)rows.get(f.type).fee+=v;else plus(rest,f.type,v)
  }
  // Price changes: CCP does not name the order. They are shared among what the character sold, by value.
  for(const [id,v] of shared){const p=sellers.get(id);if(p?.sure>0)for(const [type,x] of p.types)rows.get(type).fee+=v*x/p.sure;else plus(rest,null,v)}
  for(const r of rows.values())r.profit=r.sure>0?r.sure-r.cost+r.fee:null
  return {rows:[...rows.values()],rest,left}
 }
 const cls=v=>v<0?'neg':'',money=v=>v==null?'—':[minus(v),cls(Math.round(v)),exact(v).replace('-','−')+' ISK'],unit=v=>v==null?'—':[Math.abs(v)<100?exact(v).replace('-','−'):minus(v),cls(v),exact(v).replace('-','−')+' ISK']
 const partly=x=>x.profit!=null&&x.lost>.5,about=x=>partly(x)?'≈\u00a0':''
 function open(x){
  const none=x.profit==null
  phone.detail(x.name,x.category,'',[[t('Bénéfice réalisé'),none?t('Achat inconnu'):about(x)+minus(x.profit)+' ISK'],[t('Vendus'),count(x.sold)],[t('Total des ventes'),minus(x.sell)+' ISK'],
   ...none?[]:[[t('Coût d’achat'),minus(x.cost)+' ISK'],[t('Prix d’achat moyen'),unit(x.cost/x.sold)[0]+' ISK'],[t('Frais et taxes'),minus(-x.fee)+' ISK'],[t('Par unité'),unit(x.each)[0]+' ISK'],[t('Marge'),kit().percent(x.margin)]],
   x.lost>.5&&!none&&[t('Ventes sans achat connu'),minus(x.lost)+' ISK']].filter(Boolean))
 }
 function render(){
  const {cards,percent,say}=kit(),{rows,rest,left}=items(from(),Infinity),types=assetTypes(),typed=plain($('gainFind').value).split(/\s+/).filter(Boolean)
  const all=rows.map(r=>{
   const i=types.get(r.type),none=r.profit==null
   return {...r,name:i?.name||'#'+r.type,cat:i?.cat??0,category:i?.category||'',sold:none?r.all:r.units,sell:none?r.lost:r.sure,...none?{cost:null,fee:null}:{},each:none||!r.units?null:r.profit/r.units,margin:none?null:r.profit/r.sure}
  })
  const cats=[...new Map(all.map(x=>[x.cat,{id:x.cat,name:x.category}])).values()].sort((a,b)=>textSort(a.name,b.name));choices('gainCategory',cats,cats)
  const fits=(name,cat)=>(!picked.gainCategory||picked.gainCategory.has(cat))&&typed.every(w=>plain(name).includes(w)),list=all.filter(x=>fits(x.name,x.cat)),known=list.filter(x=>x.profit!=null),sum=(of,from=known)=>from.reduce((v,x)=>v+of(x),0)
  const filtered=!!picked.gainCategory||typed.length>0,waiting=[...rest].reduce((v,[type,x])=>{const i=type!=null&&types.get(type);return v+(!filtered||i&&fits(i.name,i.cat)?x:0)},0)
  const fee=sum(x=>x.fee)+waiting,sell=sum(x=>x.sell),total=sum(x=>x.profit)+waiting,lost=sum(x=>x.lost,list),best=known.filter(x=>x.profit>0).sort((a,b)=>b.profit-a.profit)[0],losses=known.filter(x=>x.profit<0)
  state={list,total,waiting,lost,left,fee,sell}
  cards($('gainCards'),[
   ['Bénéfice réalisé',minus(total),t('Ventes − coût d’achat − frais'),total<0?'loss':'gain',total,'realised'],
   ['Meilleur objet',best?best.name:'—',best?about(best)+'+'+minus(best.profit)+' ISK':t('Aucun bénéfice sur cette période'),'best'],
   ['Vendus à perte',count(losses.length),losses.length?minus(sum(x=>x.profit,losses))+' ISK':t('Aucun objet'),losses.length?'loss':''],
   ['Ventes sans achat connu',minus(lost),t('Non comptées dans le bénéfice'),'',lost,'unseen']])
  const note=$('gainNote'),end=$('gainEnd');note.replaceChildren();end.replaceChildren()
  say(note,feeGaps(sold(from()),people).map(([x,late])=>x+'. '+t(late?'Avant cette date, les frais manquent et le bénéfice est trop haut.':'Sans frais connus, le bénéfice est trop haut.')),'warn')
  $('gainEmpty').hidden=list.length>0;$('gainEmpty').textContent=t(rows.length?'Aucun résultat avec ces filtres':'Aucune vente sur cette période');$('gainRows').hidden=!list.length
  // On a phone the table has no header: its information points are here.
  const points=$('gainPoints');points.replaceChildren();points.hidden=!phone.on()||!list.length
  for(const [name,key] of [['Coût d’achat','bought'],['Frais et taxes','charged'],['Marge','margin']])node(points,'span',t(name)).append(info.point(key))
  // What has no known purchase stays last, whatever the order.
  const line=(name,under,x)=>({name:t(name),under,sold:null,sell:null,cost:null,each:null,margin:null,...x})
  worth.table('gainRows',view,[['name','Objet'],['sold','Vendus',x=>x.sold==null?'—':[count(x.sold),'',partly(x)?t('Ventes sans achat connu')+' : '+count(x.all-x.units):'']],['sell','Total des ventes',x=>money(x.sell)],['cost','Coût d’achat',x=>money(x.cost),'bought'],['fee','Frais et taxes',x=>money(x.fee==null?null:-x.fee),'charged'],
   ['profit','Bénéfice',x=>x.profit==null?'—':[about(x)+minus(x.profit),'gained '+cls(Math.round(x.profit)),exact(x.profit).replace('-','−')+' ISK']],['each','Par unité',x=>unit(x.each)],['margin','Marge',x=>x.margin==null?'—':[percent(x.margin),cls(x.margin)],'margin']],list,
   {again:render,copy:true,open:phone.on()?open:null,last:x=>x.profit==null,tone:x=>x.profit==null?'weak':'plain',under:x=>x.under??[x.category,x.profit==null&&t('Achat inconnu')].filter(Boolean).join(' · '),
    rest:Math.abs(waiting)<.5?null:line('Autres frais',t('Objets non vendus pendant la période, ou PLEX'),{fee:waiting,profit:waiting}),
    total:line('Total',lost>.5?t('Sans les ventes dont l’achat est inconnu'):'',{sell,cost:sum(x=>x.cost),fee,profit:total,margin:sell?total/sell:null}),
    small:x=>['× '+count(x.sold)+(x.profit==null?'':' · '+t('Marge')+' : '+percent(x.margin)),x.profit==null?'—':about(x)+minus(x.profit),x.profit==null?t('Achat inconnu'):'ISK',x.profit<0?'neg':'']})
  if(phone.on()&&Math.abs(waiting)>=.5)say(end,[t('Autres frais')+' : '+minus(-waiting)+' ISK. '+t('Objets non vendus pendant la période, ou PLEX')+'.'])
  if(left<-.5)say(end,[t('Frais des ventes sans achat connu, non comptés')+' : '+minus(-left)+' ISK.'])
  say(end,[t('Le PLEX n’est pas compté.')])
 }
 const sold=start=>book.rows.filter(r=>r.mode==='trades'&&!r.buy&&r.type!==plex&&Date.parse(r.date)>=start)
 document.addEventListener('DOMContentLoaded',()=>{$('gainPeriod').onchange=()=>{pages.first('gainRows');renderBook()}})
 return {
  show(chosen){people=chosen;render()},
  clear(){people=null;state={};view={order:['profit',-1]};$('gainPeriod').value='30';for(const id of ['gainCards','gainNote','gainEnd','gainRows','gainRowsMore','gainPoints'])$(id).replaceChildren()},
  // For the checks: what is drawn.
  state:()=>state}
})()
