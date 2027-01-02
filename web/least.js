// Prices of the game: four significant digits at most, never under 0.01 ISK.
const ticks=(()=>{
 const step=v=>Math.max(.01,10**(Math.floor(Math.log10(v)+1e-12)-3)),clean=v=>Math.max(.01,Math.round(v*100)/100)
 return {
  // First price allowed at or above v, just above it, and just under it. Under a power of ten the step is ten times smaller.
  up:v=>clean(Math.ceil(v/step(v)-1e-7)*step(v)),
  over:v=>clean((Math.floor(v/step(v)+1e-7)+1)*step(v)),
  under(v){const e=step(v*(1-1e-9));return clean((Math.ceil(v/e-1e-7)-1)*e)}
 }
})()
// Lowest price of an open sell order that loses nothing: what the item cost, what was paid to put it on sale, the tax, and one price change.
// Nothing is guessed: without a known purchase there is no minimum, only the reason.
const least=(()=>{
 const day=86400000,basic={tax:.075,broker:.03},change=.5,floor=100
 // Rates really paid over 90 days: by the character, else by the whole profile, else those of the game without any skill.
 // The journal can start later than the orders: only what came after its first fee is compared.
 function read(){
  if(book.least)return book.least
  const first=new Map(),sums=new Map(),all={tax:0,sold:0,broker:0,placed:0},held=new Map(),bought=new Map(),filled=new Map(),plus=(map,k,v)=>map.set(k,(map.get(k)||0)+v)
  for(const f of book.fees){const at=Date.parse(f.date)-day;if(!(first.get(f.character)<=at))first.set(f.character,at)}
  const add=(who,date,kind,v)=>{
   if(!(Date.parse(date)>=Math.max(Date.now()-90*day,first.get(who)??Infinity)))return
   if(!sums.has(who))sums.set(who,{tax:0,sold:0,broker:0,placed:0});sums.get(who)[kind]+=v;all[kind]+=v
  }
  for(const f of book.fees)add(f.character,f.date,f.kind==='transaction_tax'?'tax':'broker',-f.amount)
  for(const r of book.rows){
   if(r.mode==='stock'){if(!r.copy)plus(held,r.type,r.total);continue}
   if(r.mode==='trades'){if(r.buy)plus(bought,r.type,r.total);else add(r.character,r.date,'sold',r.total*r.price);continue}
   add(r.character,r.date,'placed',r.total*r.price)
   if(r.buy)plus(filled,r.type,r.total-r.left);else if(r.mode==='open')plus(held,r.type,r.left)
  }
  const rate=(x,paid,base,most)=>x&&x[paid]>0&&x[base]>0?Math.min(most,x[paid]/x[base]):null
  const rates=own=>{
   const find=(paid,base,most)=>{let v=rate(own,paid,base,most);if(v!=null)return [v,0];v=rate(all,paid,base,most);return v!=null?[v,1]:[basic[paid],2]}
   const [tax,a]=find('tax','sold',.15),[broker,b]=find('broker','placed',.1)
   return {tax,broker,source:Math.max(a,b)}
  }
  const known=new Map()
  // The chosen characters together, for the valuation of the stock.
  const usual=people=>{const own={tax:0,sold:0,broker:0,placed:0};for(const who of people.keys())for(const k in own)own[k]+=sums.get(who)?.[k]||0;return rates(own)}
  return book.least={held,usual,rates:who=>{if(!known.has(who))known.set(who,rates(sums.get(who)));return known.get(who)},
   // Only a purchase made by a buy order carried a broker's fee.
   ordered:type=>bought.get(type)?Math.min(1,(filled.get(type)||0)/bought.get(type)):0}
 }
 // The amounts are per unit. known: share of what is held whose purchase was seen.
 function of(r){
  if(r.buy)return null
  if(r.type===44992)return {why:'Pas de calcul pour le PLEX.'}
  const h=profit.costs().get(r.type);if(!(h?.n>0))return {why:'EMA n’a pas vu l’achat de cet objet.'}
  const {held,rates,ordered}=read(),{tax,broker,source}=rates(r.character),cost=h.v/h.n,fee=cost*broker*ordered(r.type),paid=Math.max(broker*r.price,floor/r.total),base=cost+fee+paid
  // CCP never takes less than 100 ISK for an order or a price change.
  let min=base/(1-tax-broker*change),move=min*broker*change;if(move*r.left<floor){move=floor/r.left;min=(base+move)/(1-tax)}
  min=Math.ceil(min*100-1e-6)/100
  return {min,cost,fee,paid,tax:min*tax,move,rates:{tax,move:move/min},source,known:Math.min(1,h.n/Math.max(held.get(r.type)||0,r.left)),low:r.price<min}
 }
 // Same price for something not on sale yet: the fee of the new order depends on the price asked. margin: part of the purchase to gain above it.
 function fresh(type,who,quantity,margin=0){
  const h=profit.costs().get(type);if(type===44992||!(h?.n>0))return null
  const {rates,ordered}=read(),{tax,broker}=rates(who),cost=h.v/h.n,base=(cost+cost*broker*ordered(type))*(1+margin)
  // The fees depend on the price and have a minimum of their own: each turn comes closer, twenty are more than enough.
  let min=base;for(let n=0;n<20;n++)min=(base+Math.max(broker*min,floor/quantity)+Math.max(broker*change*min,floor/quantity))/(1-tax)
  return {min,cost,tax,broker}
 }
 const partly=x=>x.known<.995,share=v=>new Intl.NumberFormat(localeOf(lang),{style:'percent',maximumFractionDigits:1}).format(v)
 // The sign ≈ when a part of the purchases was not seen.
 const text=x=>x.min==null?'—':(partly(x)?'≈\u00a0':'')+priceOf(x.min)
 // Every line of the calculation, for the title on a computer and the opened order on a phone.
 const lines=x=>x.min==null?[[t('Prix de vente minimum'),t(x.why)]]:[[t('Prix de vente minimum'),(partly(x)?'≈ ':'')+exact(x.min)+' ISK'],[t('Prix d’achat moyen'),exact(x.cost)+' ISK'],[t('Frais de l’achat'),'+ '+exact(x.fee)+' ISK'],[t('Frais déjà payés'),'+ '+exact(x.paid)+' ISK'],
  [t('Taxe de vente')+' ('+share(x.rates.tax)+')','+ '+exact(x.tax)+' ISK'],[t('Un changement de prix')+' ('+share(x.rates.move)+')','+ '+exact(x.move)+' ISK'],
  [t('Origine des taux'),t(['Frais réels de ce personnage sur 90 jours','Frais réels de tous vos personnages sur 90 jours','Taux de base du jeu, faute de frais connus'][x.source])]]
 // Where the competitor stands, for an undercut order.
 const against=(x,rival)=>x?.min==null?'':t(rival<x.min?'Sous le minimum':'Au-dessus du minimum')
 return {of,fresh,rates:who=>read().rates(who),change,floor,usual:people=>read().usual(people),text,lines,against,title:x=>lines(x).map(l=>l.join(' : ')).join('\n')}
})()
