// Demonstration: the player page itself, answered from this tab. Fictitious or imported data, nothing is sent.
window.emaDemo=(()=>{
 const own={}
 let data,example=true,serial=0
 const names={30000144:'Perimeter',10000002:'The Forge'},buyers=[[101,'Lirka Dhoumel',201,'Dhoumel Logistics'],[102,'Milo Tarn',202,'Tarn Industries'],[103,'Ilya Renn',203,'Northern Haulers'],[104,'Oda Kessler',201,'Dhoumel Logistics'],[105,'Brann Holt',204,'Red Lantern Trade'],[106,'Sefa Lind',202,'Tarn Industries'],[107,'Jorun Vale',205,'Vendrask Harbor'],[108,'Tess Aldmoor',203,'Northern Haulers'],[109,'Nils Ordan',204,'Red Lantern Trade'],[110,'Vera Quill',205,'Vendrask Harbor'],[111,'Emric Sand',206,'Teskil Road'],[112,'Lio Marsk',201,'Dhoumel Logistics']]
 const items=[[34,4.35,1000000],[12005,175000000,4],[626,14500000,12],[44992,6120000,40],[35,12.15,500000],[2456,462000,120]]
 const places=[60003760,60008494,60011866,60004588]
 function profileOf(people){
  const accounts=[]
  for(const [label,name,id,balance] of people){
   let a=accounts.find(a=>a.label===label)
   if(!a)accounts.push(a={id:accounts.length+1,label,characters:[]})
   a.characters.push({id,cid:id,name,balance:balance??null,fresh:0,counts:null,synced:null,failures:[],status:'',current:false})
  }
  return accounts
 }
 function sample(){
  const people=[['Orion','Arisko Vendemar',1,2450000000],['Orion','Novelia Trasken',2,380000000],['Lyra','Solmek Ardvane',3,91000000],['Lyra','Talira Quenvost',4,12500000]],rows=[],fees=[]
  const charge=({character,date,buy,price,total},n)=>{
   fees.push({character,ref:String(30000+n),date,kind:'brokers_fee',amount:-price*total*0.015})
   if(!buy)fees.push({character,ref:String(40000+n),date,kind:'transaction_tax',amount:-price*total*0.034})
  }
  for(let i=0;i<48;i++){
   const [type,p,total]=items[i%6],mode=['open','trades','closed'][Math.floor(i/16)],buy=i%3===0,price=Math.round(p*(buy?100:108+i%7))/100
   const now=Date.now(),midnight=now-now%86400000,k=i%16
   // Five executions today, whatever the hour.
   const date=new Date(mode==='trades'&&k<5?now-(now-midnight)*k/6:now-k*k*7200000).toISOString(),state=['expired','cancelled','expired','expired'][i%4]
   const left=mode==='open'?total-Math.floor(total*(i%5)/6):mode==='trades'||i%4===0?0:i%4===3?total:Math.floor(total/4)
   const row={character:i%4+1,mode,ref:String(7000+i),date,buy,type,location:places[i%4],total,left,price},done=total-left
   if(mode==='trades')row.client=i%3
   else if(done&&i%5)row.clients=i%4===1&&done>1?[[i%3,Math.ceil(done*0.7),1],[(i+1)%3,done-Math.ceil(done*0.7),1]]:[[i%3,done,0]]
   // Latest execution, and the amount when the whole quantity is known.
   if(row.clients)row.exec=[new Date(Math.min(Date.now()-60000,Date.parse(date)+(3+i%7)*5400000)).toISOString(),Math.round(done*price*(i%4===2?99:100))/100]
   rows.push(mode==='open'?{...row,days:90,region:10000002,...(i%5===1?{first:Date.now()-600000}:{})}:mode==='closed'?{...row,state}:row)
   if(mode==='trades')charge(row,i)
  }
  // Ten months of executions for the analysis. Most sales of an item happen in the same place.
  for(let i=0;i<210;i++){
   const n=(i*7+Math.floor(i/7))%6,[type,p,total]=items[n],buy=i%5<2,usual=!buy&&i%4>0,amount=Math.max(1,Math.round(total*(3+i*11%9)*(buy?1.7:1)/10)),price=Math.round(p*(buy?96+i%5:109+i%6))/100
   const row={character:(usual?n:i*3)%4+1,mode:'trades',ref:String(20000+i),date:new Date(Date.now()-(10+i*1.38+i*i%7/6)*86400000).toISOString(),buy,type,location:usual?places[n%4]:[...places,60005686,1035466617946][i*5%11%6],total:amount,left:0,price,...(i%23===5?{}:{client:Math.floor(12*(i*79%97/97)**1.9)})}
   rows.push(row);charge(row,1000+i)
   // The orders behind these sales, and a few that found no buyer.
   if(usual){const end=Date.parse(row.date),begin=end-(2+i*13%31)*86400000,unsold=i%6===5;rows.push({...row,mode:'closed',ref:String(50000+i),date:new Date(begin).toISOString(),days:90,state:unsold?'cancelled':'expired',...(unsold?{type:items[(n+1)%6][0],price:Math.round(items[(n+1)%6][1]*112)/100,total:items[(n+1)%6][2],left:items[(n+1)%6][2],gone:end}:{clients:row.client==null?[]:[[row.client,amount,0]],exec:[row.date,Math.round(amount*price*100)/100]})})}
  }
  const stock=people.flatMap((p,i)=>items.map(([type,,total],n)=>[p[2],type,places[(i+n)%4],Math.ceil(total*(i+1)/5)]).filter((x,n)=>(n+i)%3).concat([[p[2],995,places[i],2+i,1+i],[p[2],[519,2048,3057,17887][i],places[i],3],[p[2],626,[60012526,60005686,60011893,1035466617946][i],2],...(i?[]:[[p[2],12005,1036000009314,1]])]))
  for(const [i,p] of people.entries())for(const [type,n] of [[i?626:28606,1],[i%2?17366:3467,1],[2048,4],[519,i?2:4],[35,60000],[2456,144],[34,250000]]){const line=stock.find(s=>s[0]===p[2]&&s[1]===type&&s[2]===places[i]);if(line)line[3]+=n;else stock.push([p[2],type,places[i],n])}
  data={accounts:profileOf(people),rows,fees,clients:people.flatMap(p=>buyers.map((x,n)=>[p[2],n,...x])),stock}
  books(rows,fees)
  // A player structure whose system was found.
  data.accounts[0].characters[0].areas=[[1036000009314,10000002,30000144]]
  example=true
 }
 // Finances: values of the last 120 days, worked out backwards from today's balance so that every table is exact.
 function books(rows,fees){
  const day=86400000,today=Math.floor(Date.now()/day)*day,first=today-119*day,price=Object.fromEntries([...items,[519,1150000],[2048,620000]].map(([type,p])=>[type,p])),moves=[],days=[]
  const key=x=>new Date(x).toISOString().slice(0,10),others=[['bounty_prizes',18400000],['agent_mission_reward',9200000],['repair_bill',-3100000],['insurance',-6400000]]
  for(const c of data.accounts.flatMap(a=>a.characters)){
   const id=c.id,list=[],value=(type,quantity)=>(price[type]||0)*quantity,mine=rows.filter(r=>r.character===id),open=mine.filter(r=>r.mode==='open')
   for(const r of mine)if(r.mode==='trades')list.push([Date.parse(r.date),r.price*r.total*(r.buy?-1:1),r])
   for(const f of fees)if(f.character===id)list.push([Date.parse(f.date),f.amount])
   for(let n=0;n<26;n++){const [kind,amount]=others[(n+id)%4],at=today-(n*4.6+id/2)*day,v=Math.round(amount*(1+n%5/4));moves.push([id,new Date(at).toISOString(),kind,v]);list.push([at,v])}
   list.sort((x,y)=>y[0]-x[0])
   const held=data.stock.filter(s=>s[0]===id).reduce((v,[,type,,n,copies=0])=>v+value(type,n-copies),0),offers=open.filter(r=>!r.buy).reduce((v,r)=>v+value(r.type,r.left),0),blocked=open.filter(r=>r.buy).reduce((v,r)=>v+r.left*r.price,0)
   // Share of each place in today's stock, orders on sale and buy orders. Kept for the past days, except the stock that follows its total.
   const spots=new Map(),spot=(place,n,v)=>{const x=spots.get(place)||[0,0,0];x[n]+=v;spots.set(place,x)}
   for(const [who,type,place,n,copies=0] of data.stock)if(who===id)spot(place,0,value(type,n-copies))
   for(const r of open)if(r.buy)spot(r.location,2,r.left*r.price);else spot(r.location,1,value(r.type,r.left))
   let wallet=c.balance,stock=held,n=0;const floor=c.balance*.3
   for(let x=today;x>=first;x-=day){
    const end=wallet
    days.push([id,key(x),{b:end,a:0,i:0,o:0,m:{at:x===today?Date.now():x+day-1,w:end,e:blocked,o:offers,s:stock,p:0,u:1,l:[...spots].map(([place,v])=>[place,held?v[0]*stock/held:0,v[1],v[2]])}}])
    for(;n<list.length&&list[n][0]>=x;n++){
     const [at,v,r]=list[n];wallet-=v;if(r)days.at(-1)[2][r.buy?'o':'i']+=v
     if(r&&r.type!==44992)stock+=r.buy?-value(r.type,r.total)*.97:value(r.type,r.total)*.93
     // What a sale brought above the usual balance bought new stock by contract, and a part was given to the corporation.
     if(wallet<floor){const given=Math.ceil(floor-wallet),spent=Math.round(given*.25);wallet+=given;stock-=spent*1.05;moves.push([id,new Date(at+1000).toISOString(),'player_donation',spent-given],[id,new Date(at+1000).toISOString(),'contract_price',-spent])}
    }
    days.at(-1)[2].a=wallet
   }
   c.known=[[first,Date.now()]]
   // A forecast each Monday: about three weeks of the usual sales of the character, on sale at that time.
   for(let at=(Math.floor((today/day+3)/7)*7-3)*day;at>first+30*day;at-=7*day){
    // Orders on sale at that moment.
    const usual=mine.filter(r=>r.mode==='closed'&&!r.buy&&r.days&&Date.parse(r.date)<=at&&(r.gone||Date.parse(r.exec[0]))>at).map(r=>[r.type,r.location,r.left||r.total,r.price,Date.parse(r.date)+90*day,(items.find(x=>x[0]===r.type)?.[2]||20)/4])
    const d=days.find(x=>x[0]===id&&x[1]===key(at));if(d&&usual.length)d[2].f={at,m:2,o:usual}
   }
  }
  data.ledger={moves,days,next:null}
 }
 // Valuation: quantities of each day, worked out backwards from today's stock, and invented prices that move a little every day.
 const wave=(seed,n)=>Math.sin(seed*12.9+n*.21)*.6+Math.sin(seed*7.3+n*.083)*.9+Math.sin(seed*3.1+n*.57)*.25
 const priced=[...items,[519,1150000],[2048,620000]],jitaOf=(type,n)=>{const p=priced.find(x=>x[0]===type)?.[1];return p?Number((p*1.04*(1+.045*wave(type%17+1,-n))).toPrecision(5)):null}
 // Amarr: the same price as the local one for what lies there. A few items have no seller there.
 const amarrOf=(type,n,jita)=>{if(type===44992)return [jita,14,null];const own=type%11+type%7,sellers=[7,11,0,2,14,5][own%6];return [sellers?Number((jita*(1.03+.05*wave(own,-n))).toPrecision(5)):null,sellers,null]}
 function records(ids,span){
  const day=86400000,today=Math.floor(Date.now()/day)*day,out=[],average=Object.fromEntries(priced.map(([type,p])=>[type,p]))
  for(const c of data.accounts.flatMap(a=>a.characters))if(ids.includes(c.id)){
   const held=new Map(),sale=new Map(),add=(map,type,place,n)=>{const k=type+'|'+place;map.set(k,Math.max(0,(map.get(k)||0)+n))},mine=data.rows.filter(r=>r.character===c.id)
   for(const [who,type,place,n,copies=0] of data.stock)if(who===c.id&&average[type])add(held,type,place,n-copies)
   for(const r of mine)if(r.mode==='open'&&!r.buy)add(sale,r.type,r.location,r.left)
   const trades=mine.filter(r=>r.mode==='trades').sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));let t=0
   for(let n=0;n<=(span||119);n++){
    const list=[]
    for(const k of new Set([...held.keys(),...sale.keys()])){
     const [type,place]=k.split('|').map(Number),jita=jitaOf(type,n),far=[1,1.02,1.07,1.18][places.indexOf(place)]??1.25,own=type%5+place%7,sellers=place===places[0]?14:own%9,there=amarrOf(type,n,jita)
     if(jita)list.push([type,place,held.get(k)||0,sale.get(k)||0,average[type],jita,14+type%9,null,...place===places[1]||type===44992?there:[sellers?place===places[0]?jita:Number((jita*(far+.05*wave(own,-n))).toPrecision(5)):null,sellers,null],...there])
    }
    out.push([new Date(today-n*day).toISOString().slice(0,10),c.id,{at:today-n*day,u:1,left:0,l:list}])
    // Half of the trades came from or went to this stock: the rest was handled elsewhere.
    for(;t<trades.length&&Date.parse(trades[t].date)>=today-n*day;t++){const r=trades[t];if(t%2)add(held,r.type,r.location,r.buy?-r.total:Math.ceil(r.total/2))}
   }
  }
  return out.sort((x,y)=>x[0]<y[0]?-1:x[0]>y[0]?1:0)
 }
 // The same stock, put away in a few ships and containers: what they hold is added to the stock when it is made up.
 function nests(){
  const fr=lang==='fr'
  return data.accounts.flatMap(a=>a.characters).map(({id})=>{
   const boxes=[],lines=data.stock.filter(s=>s[0]===id).map(([,type,place,n,copies=0])=>[type,n-copies,place,copies]),at=places[id-1],orca=id===1
   const take=(type,n)=>{lines.find(l=>l[0]===type&&l[2]===at)[1]-=n}
   const box=(type,name,up)=>{const x=1050000000000+id*100+boxes.length;boxes.push([x,type,up,at,0,name]);take(type,1);return x}
   const home=box(orca?28606:626,['Orca Transport','','Vexor PvP',''][id-1],0),small=box(id%2?3467:17366,(fr?['Munitions et drones','À vendre','Réserve transport','Minerais']:['Ammo and drones','To sell','Hauling reserve','Minerals'])[id-1],orca?home:0)
   const put=[[home,1,2048,1],[home,1,519,orca?4:2],[id===4?small:home,0,35,60000],[id===4?small:home,0,2456,24],[small,0,2456,120],[small,0,2048,3],[small,0,34,250000]].map(([x,fitted,type,n])=>{take(type,n);return [type,n,x,fitted,0]})
   return [id,boxes,[...lines.flatMap(([type,n,place,copies])=>[[type,n,place,0,0],[type,copies,place,0,1]]).filter(l=>l[1]),...put]]
  })
 }
 function ingest(entries){
  const known=new Map(),people=new Map(),spots=new Map(),types=new Map()
  for(const [id,[name]] of Object.entries(catalogue.types))known.set(name.toLowerCase(),+id)
  // A new number each time: a name of an earlier file never comes back.
  const own=(map,key,base)=>{if(!map.has(key)){const id=base+ ++serial;map.set(key,id);names[id]=key}return map.get(key)}
  const rows=entries.map((fields,n)=>{
   if(fields.length!==11||fields.some(x=>!x))throw Error()
   const [label,name,mode,date,side,item,,location,q,l,p]=fields,total=Number(q),left=Number(l),price=Number(p),key=JSON.stringify([label,name])
   if(!['open','trades','closed'].includes(mode)||!['buy','sell'].includes(side)||!Number.isFinite(Date.parse(date))||
     !Number.isSafeInteger(total)||!Number.isSafeInteger(left)||total<=0||left<0||left>total||!(price>0)||!Number.isFinite(price*total)||mode==='trades'&&left!==0)throw Error()
   if(!people.has(key))people.set(key,[label,name,people.size+1])
   return {character:people.get(key)[2],mode,ref:String(n+1),date:new Date(date).toISOString(),buy:side==='buy',type:known.get(item.toLowerCase())||own(types,item,80000000),location:own(spots,location,90000000),total,left,price,...(mode==='closed'?{state:'expired'}:{})}
  })
  if(!rows.length)throw Error()
  data={accounts:profileOf(people.values()),rows,fees:[],stock:[],clients:[],ledger:{moves:[],days:[],next:null}}
  example=false
 }
 function show(){
  book=null;resetFilters();$('notice').hidden=true
  run(async()=>{await api('profile');label()})
 }
 const label=()=>{$('preview').textContent=t(example?'Données fictives':'Données importées')}
 sample()
 document.addEventListener('DOMContentLoaded',()=>{
  $('demo').onclick=()=>{sample();show()}
  $('choose').onclick=()=>$('import').click()
  $('import').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{
    if(file.size>2000000)throw Error()
    const lines=(await file.text()).trim().split(/\r?\n/)
    if(lines.shift()!=='account,character,mode,date,side,item,category,location,quantity,remaining,price')throw Error()
    ingest(lines.filter(Boolean).map(l=>l.split(',').map(s=>s.trim())));show()
   }catch{$('notice').hidden=false;$('notice').textContent=t('CSV invalide. Utilisez le modèle (2 Mo maximum).')}
   finally{e.target.value=''}
  }
 })
 // Invented messages of the feedback screen: French for a French page, English for the others.
 const votes={1:[3,1,null],2:[2,0,null],3:[7,1,null],4:[4,0,true],5:[9,0,null]}
 const talk=()=>{
  const fr=lang==='fr',day=n=>Date.now()-n*86400000,official=(id,at,text)=>({id,admin:true,name:null,mine:false,at,text,votes:votes[id]})
  return [
   {id:3,admin:false,name:'Rusty Hauler',mine:true,votes:votes[3],kind:'idea',at:day(1.2),title:fr?'Exporter le Palmarès':'Export the ranking',text:fr?'Pouvoir enregistrer la liste de mes meilleurs clients dans un fichier.':'Being able to save the list of my best clients in a file.',posts:[official(5,day(.4),fr?'Bonne idée, je l’ajoute à la liste des prochaines évolutions.':'Good idea, I am adding it to the list of the next changes.')]},
   {id:2,admin:false,name:'Quiet Drillbit',mine:false,votes:votes[2],kind:'question',at:day(3),title:fr?'Prévision combinée':'Combined forecast',text:fr?'Que veut dire « prudent » exactement ?':'What does “cautious” mean exactly?',posts:[official(4,day(2.7),fr?'Vous avez 9 chances sur 10 de faire au moins aussi bien.':'You have 9 chances out of 10 of doing at least as well.')]},
   {id:1,admin:false,name:'Quenvost Wanderer',mine:false,votes:votes[1],kind:'problem',at:day(6),title:fr?'Carte lente sur mon téléphone':'Slow map on my phone',text:fr?'La carte met plusieurs secondes à s’ouvrir.\nLe reste est rapide.':'The map takes several seconds to open.\nThe rest is fast.',posts:[]}]
 }
 return async(action,params)=>{
  if(action==='language'){lang=params.lang;setTimeout(label)}
  if(action==='profile')setTimeout(label)
  if(['profile','language'].includes(action))return {lang,admin:false,feedback:true,places:own,accounts:data.accounts}
  if(action==='orders')return {rows:data.rows.map(r=>({...r})),next:null,version:''}
  // Three open sell orders out of four are undercut or not, one has no competitor.
  if(action==='extras')return {fees:data.fees,stock:data.stock,next:null,rivals:example?data.rows.filter(r=>r.mode==='open'&&!r.buy).map((r,n)=>[r.character,r.ref,n%4===3?0:Math.round(r.price*[.962,1.013,.9985][n%4]*100)/100,Date.now()-600000]):[]}
  if(action==='nests')return {nests:example?nests():[]}
  if(action==='ledger')return data.ledger
  if(action==='worth')return (await import('/valuation.js')).study(example?records(params.characters,params.days):[],'',{types:params.types,places:params.places})
  if(action==='price-history'){
   const list=k=>Array.from({length:420},(_,i)=>{const n=420-i,p=(jitaOf(params.type,n)||1000)*k*(1+.02*wave(k*9,n*3));return [new Date(Date.now()-(n+1)*86400000).toISOString().slice(0,10),p,p*.98,p*1.02,100]})
   return {curves:[{region:10000002,name:'The Forge',days:list(1)},...(params.place&&params.place!==places[0]?[{region:10000030,name:'Heimatar',days:list(1.15)}]:[])]}
  }
  if(action==='clients')return {clients:data.clients,next:null}
  if(action==='prefs')return {prefs:params}
  if(action==='places'){for(const [x,name] of Object.entries(params.places))if(name)own[x]=name;else delete own[x];return {lang,admin:false,feedback:true,places:own,accounts:data.accounts}}
  if(action==='prices')return {prices:Object.fromEntries([...items,[519,1150000],[2048,620000]].map(([type,price])=>[type,price]))}
  if(action==='market')return {market:params.items.map(({type,place})=>{const volume=(items.find(x=>x[0]===type)?.[2]||20)*1.5,rivals=type%4+1;return {type,place,pace:volume/2/(1+rivals),volume,rivals}})}
  // The same competitors as in the open orders, and a few buyers.
  if(action==='order-prices'){
   const open=data.rows.filter(r=>r.mode==='open'),sales=open.filter(r=>!r.buy),far=[1.02,.91,1.004]
   return {market:params.items.map(([type,place,buy,price])=>{
    const n=(buy?open.filter(r=>r.buy):sales).findIndex(r=>r.type===type&&r.location===place&&r.price===price);if(!example||n<0)return null
    const best=buy?Number((price*far[n%3]).toPrecision(4)):n%4===3?0:n%8===5?Number((price*1.08).toPrecision(4)):Math.round(price*[.962,1.013,.9985][n%4]*100)/100,behind=best&&(buy?best>price:best<price)
    return {best,ahead:behind?12+n*7:0,orders:behind?1+n%3:0,sell:buy?Number((price*1.12).toPrecision(4)):best,open:true,at:Date.now()-60000}})}
  }
  if(action==='feedback-vote'){const v=votes[params.id];votes[params.id]=[v[0]-(v[2]===true)+(params.up===true),v[1]-(v[2]===false)+(params.up===false),params.up];return {}}
  if(action==='feedback-news')return {unread:1}
  if(action==='feedback')return {name:'Rusty Hauler',next:null,topics:talk()}
  if(action==='names')return {names:Object.fromEntries(params.ids.filter(i=>names[i]).map(i=>[i,names[i]]))}
  throw Error('Connexion impossible')
 }
})()
