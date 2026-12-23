// Demonstration: the player page itself, answered from this tab. Fictitious or imported data, nothing is sent.
window.emaDemo=(()=>{
 let data,example=true,serial=0
 const names={30000144:'Perimeter',10000002:'The Forge'},buyers=[[101,'Kara Voss',201,'Voss Logistics'],[102,'Milo Tarn',202,'Tarn Industries'],[103,'Ilya Renn',203,'Northern Haulers']]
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
  const people=[['Orion','Aris',1,2450000000],['Orion','Nova',2,380000000],['Lyra','Sol',3,91000000],['Lyra','Tala',4,12500000]],rows=[],fees=[]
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
   rows.push(mode==='open'?{...row,days:90,...(i%5===1?{first:Date.now()-600000}:{})}:mode==='closed'?{...row,state}:row)
   if(mode==='trades')charge(row,i)
  }
  // Ten months of executions for the analysis.
  for(let i=0;i<210;i++){
   const [type,p,total]=items[(i*7+i%5)%6],buy=i%5<2,amount=Math.max(1,Math.round(total*(3+i*11%9)/10)),price=Math.round(p*(buy?98:109+i%6))/100
   const row={character:i*3%4+1,mode:'trades',ref:String(20000+i),date:new Date(Date.now()-(10+i*1.38+i*i%7/6)*86400000).toISOString(),buy,type,location:[...places,60005686,1035466617946][i*5%11%6],total:amount,left:0,price,client:i%3}
   rows.push(row);charge(row,1000+i)
  }
  data={accounts:profileOf(people),rows,fees,clients:people.flatMap(p=>buyers.map((x,n)=>[p[2],n,...x])),stock:people.flatMap((p,i)=>items.map(([type,,total],n)=>[p[2],type,places[(i+n)%4],Math.ceil(total*(i+1)/5)]).filter((x,n)=>(n+i)%3).concat([[p[2],995,places[i],2+i,1+i],[p[2],[519,2048,3057,17887][i],places[i],3],[p[2],626,[60012526,60005686,60011893,1035466617946][i],2],...(i?[]:[[p[2],12005,1036000009314,1]])]))}
  // A player structure whose system was found.
  data.accounts[0].characters[0].areas=[[1036000009314,10000002,30000144]]
  example=true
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
  data={accounts:profileOf(people.values()),rows,fees:[],stock:[],clients:[]}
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
 return async(action,params)=>{
  if(action==='language'){lang=params.lang;setTimeout(label)}
  if(action==='profile')setTimeout(label)
  if(['profile','language'].includes(action))return {lang,admin:false,accounts:data.accounts}
  if(action==='orders')return {rows:data.rows.map(r=>({...r})),next:null,version:''}
  if(action==='extras')return {fees:data.fees,stock:data.stock,next:null}
  if(action==='clients')return {clients:data.clients,next:null}
  if(action==='prefs')return {prefs:params}
  if(action==='prices')return {prices:Object.fromEntries([...items,[519,1150000],[2048,620000]].map(([type,price])=>[type,price]))}
  if(action==='names')return {names:Object.fromEntries(params.ids.filter(i=>names[i]).map(i=>[i,names[i]]))}
  throw Error('Connexion impossible')
 }
})()
